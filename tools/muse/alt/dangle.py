"""A37: spring bones for the parts that hang free: the locks beside the face, the ribbon tails of the hair bows, of the
choker and of the sleeve bows. They were rigid on the head, chest or arm; only the twin tails had springs (A14).

Usage: python dangle.py in.glb out.glb [--spec dangle.json] [--report r.json]

Every chain takes one or more loose pieces of a mesh (by index, in the order of their first vertex) and hangs
spring_<preset><name>_0 .. _<n-1>, _end on a rig bone; viewer.js SpringBones picks the preset from the name, so neither
the game nor the comparison page needs a change. The pieces all hang down, so the chain is parametrised by height: the
joints are the centroids of the piece at equal steps from its top (or from `root`) to its lowest point.
- Rest pose: as springs.py --settle. SpringBones settles a bone at normalize(stiffness * rest direction - gravity * y);
  the rest directions are chosen so that this is the modelled shape, and the mesh is bound to the settled pose.
- Weights: the old weights down to the root, a smooth blend over the first half bone, then linear from bone to bone.
- Colliders: capsules along the bones, named for the chains they concern (_only<preset><name>), so the twin tails keep
  the motion that A14-A31 checked. The radius is not a guess: it is the distance of the chain from the axis, less the
  free gap between the chain and the surface of the listed meshes, so nothing is pushed at rest and a swing stops at
  the surface. Chains whose radii differ by at most `merge` mm share a capsule (with the smaller radius). viewer.js has
  soft colliders for the same purpose, but they take the clearance from the lifted rest pose, not the settled one.
Only the weights and joints of the hanging pieces change, in place; no vertex moves.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree

from glbedit import Glb

# (stiffness, gravity) of the viewer.js presets in use
PRESETS = dict(hair=(2.4, 0.5), lock=(2.4, 0.5), cloth=(1.0, 1.1), capelet=(4.2, 0.35))

ap = argparse.ArgumentParser()
ap.add_argument('glb')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('dangle.json')))
ap.add_argument('--report')
args = ap.parse_args()
spec = json.load(open(args.spec))
g = Glb(args.glb)
d = g.d
nodes, skin = d['nodes'], d['skins'][0]
parent_of = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}


def rot(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def world(i):
    M = np.eye(4)
    while i is not None:
        n = nodes[i]
        assert 'matrix' not in n
        L = np.eye(4)
        L[:3, :3] = rot(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1]))[None]
        L[:3, 3] = n.get('translation', [0, 0, 0])
        M = L @ M
        i = parent_of.get(i)
    return M


def turn(a, b):
    """minimal rotation taking unit vector a to b (THREE.Quaternion.setFromUnitVectors)"""
    v, c = np.cross(a, b), float(a @ b)
    if np.linalg.norm(v) < 1e-12:
        return np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


a = d['accessors'][skin['inverseBindMatrices']]
bv = d['bufferViews'][a['bufferView']]
ibm = np.frombuffer(bytes(g.buf), '<f4', a['count'] * 16, bv.get('byteOffset', 0) + a.get('byteOffset', 0))
ibm = ibm.reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)
joints = skin['joints']
slot = {nodes[j]['name']: k for k, j in enumerate(joints)}
hj = slot['head']
bind = world(joints[hj]) @ ibm[hj]  # mesh space -> world at rest, the same for every rig joint
assert np.allclose(bind[:3, :3], np.eye(3), atol=1e-4), 'mesh space is expected to be the rest world, shifted'
print('mesh space -> world', bind[:3, 3].round(5))
new = []  # (node, world matrix it is bound in)


def add_node(name, parent, translation, bound):
    assert all(n.get('name') != name for n in nodes), 'the input already has ' + name
    nodes.append(dict(name=name, translation=[float(x) for x in translation]))
    i = len(nodes) - 1
    nodes[parent].setdefault('children', []).append(i)
    parent_of[i] = parent
    new.append((i, bound))
    return i


def frame(R, t):
    M = np.eye(4)
    M[:3, :3], M[:3, 3] = R, t
    return M


pieces = {}


def piece(mesh, ks):
    """vertex mask of loose pieces of a mesh"""
    if mesh not in pieces:
        p = g.mesh(mesh)['primitives'][0]
        n = d['accessors'][p['attributes']['POSITION']]['count']
        F = np.array(g.view(p['indices'])).reshape(-1, 3).astype(int)
        E = np.r_[F[:, [0, 1]], F[:, [1, 2]]]
        pieces[mesh] = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (n, n)), directed=False)[1]
    return np.isin(pieces[mesh], ks)


up = np.array([0, 1.0, 0])
report = {}
for ch in spec['chains']:
    kst, grav = PRESETS[ch['preset']]
    prim = g.mesh(ch['mesh'])['primitives'][0]['attributes']
    sel = np.where(piece(ch['mesh'], ch['pieces']))[0]
    P = np.array(g.view(prim['POSITION']), float)[sel]
    n, top, low = ch['bones'], ch.get('root', P[:, 1].max()), P[:, 1].min()
    ys = np.linspace(top, low, n + 1)
    half = (top - low) / n * 0.25
    C = []
    for k, y in enumerate(ys):
        c = P[np.abs(P[:, 1] - y) < half].mean(0)
        C.append([c[0], y, c[2]])
    C = np.array(C) + bind[:3, 3]  # world
    pn = joints[slot[ch['parent']]]
    G = world(pn)
    Q, t, prev, bones, lift = G[:3, :3], G[:3, :3].T @ (C[0] - G[:3, 3]), pn, [], [C[0]]
    Rw = Q
    for k in range(n + 1):
        name = f"spring_{ch['preset']}{ch['name']}_{k if k < n else 'end'}"
        if k == n:
            add_node(name, prev, t, frame(Q, C[k]))
            break
        seg = C[k + 1] - C[k]
        L = np.linalg.norm(seg)
        u = seg / L
        # rest direction whose equilibrium under gravity is u
        lam = -grav * (u @ up) + np.sqrt(kst ** 2 - grav ** 2 * (1 - (u @ up) ** 2))
        axis = Q.T @ ((lam * u + grav * up) / kst)  # in the frame of the settled parent; no local rest rotation
        Qk = Q @ turn(axis, Q.T @ u)
        prev = add_node(name, prev, t, frame(Qk, C[k]))
        bones.append(len(joints) + len(new) - 1)
        t = axis * L
        lift.append(lift[-1] + Rw @ t)
        Q = Qk
    s = np.clip((top - P[:, 1]) / (top - low) * n, 0, n)
    J, W = g.view(prim['JOINTS_0'], g.buf), g.view(prim['WEIGHTS_0'], g.buf)
    for i, v in enumerate(sel):
        h = min(s[i] / 0.5, 1.0)
        h = h * h * (3 - 2 * h)  # share of the chain
        w = {}
        for j, x in zip(J[v], W[v]):
            w[int(j)] = w.get(int(j), 0) + float(x) * (1 - h)
        q = np.clip(s[i] - 0.5, 0, n - 1)
        b = min(int(q), n - 1)
        for j, x in ((b, 1 - (q - b)), (b + 1, q - b)):
            if x * h > 0:
                w[bones[j]] = w.get(bones[j], 0) + x * h
        w = sorted(((x, j) for j, x in w.items() if x > 1e-4), reverse=True)[:4]
        tot = sum(x for x, _ in w)
        J[v], W[v] = 0, 0
        for c, (x, j) in enumerate(w):
            J[v, c], W[v, c] = j, x / tot
    del J, W
    off = float(np.linalg.norm(np.array(lift) - C, axis=1).max())
    report[ch['name']] = dict(preset=ch['preset'], bones=n, length=round(float(np.linalg.norm(np.diff(C, axis=0), axis=1).sum()), 4),
                              joints=C.round(4).tolist(), static_lift=round(off, 4))
    print('%-10s %-5s %d bones, length %.3f, lifted at rest by up to %.4f' % (ch['name'], ch['preset'], n, report[ch['name']]['length'], off))



def segment(p, a, b):
    t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    return float(np.linalg.norm(p - a - t * (b - a)))


surf = {}
for c in spec['colliders']:
    pn = joints[slot[c['bone']]]
    G = world(pn)
    A, B = np.array(c['a'], float) + bind[:3, 3], np.array(c['b'], float) + bind[:3, 3]
    for m in c['surface']:
        if m not in surf:
            surf[m] = cKDTree(np.vstack([np.array(g.view(p['attributes']['POSITION']), float) for p in g.mesh(m)['primitives']])
                              + bind[:3, 3])
    rad = []
    for ch in spec['chains']:
        full = ch['preset'] + ch['name']
        if not any(full.startswith(o) for o in c['only']):
            continue
        r = []
        for q in np.array(report[ch['name']]['joints'])[1:]:
            gap = min(surf[m].query(q)[0] for m in c['surface'])
            r.append(segment(q, A, B) - max(0, gap - spec['skin'] / 1000))
        rad.append((int(np.floor(min(r) * 1000 - spec['hit'] - 0.5)), full))
    rad.sort()
    groups = []
    for r, full in rad:
        if groups and r - groups[-1][0] <= spec['merge']:
            groups[-1][1].append(full)
        else:
            groups.append((r, [full]))
    for k, (r, fulls) in enumerate(groups):
        assert r > 0, (c['name'], fulls, 'too close to the axis: move the capsule')
        base = f"cap_{c['name']}{k}" + ''.join('_only' + f for f in fulls)
        i = add_node(f'{base}_{r}', pn, G[:3, :3].T @ (A - G[:3, 3]), frame(G[:3, :3], A))
        add_node(f'{base}_end', i, G[:3, :3].T @ (B - A), frame(G[:3, :3], B))
        report.setdefault('colliders', {})[base] = r
        print('collider', base, r)
for i, M in new:
    joints.append(i)
    ibm = np.concatenate([ibm, (np.linalg.inv(M) @ bind)[None]])
assert len(joints) < 256
g.buf.extend(bytes(-len(g.buf) % 4))
raw = ibm.transpose(0, 2, 1).reshape(-1, 16).astype('<f4')
d['bufferViews'].append(dict(buffer=0, byteOffset=len(g.buf), byteLength=raw.nbytes))
g.buf.extend(raw.tobytes())
d['accessors'][skin['inverseBindMatrices']] = dict(bufferView=len(d['bufferViews']) - 1, componentType=5126, count=len(raw), type='MAT4')
g.save(args.out)
if args.report:
    json.dump(report, open(args.report, 'w'), indent=1)
print(args.out, len(new), 'new joints,', len(joints), 'in all')
