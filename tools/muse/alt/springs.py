"""A14: spring-bone chains for the twin tails of the A-series hair, in the rig convention of site/js/viewer.js.

Usage: python springs.py in.glb out.glb [--mesh "A1 hair"] [--skull "Sculpted skull and jaw"] [--parent head]
       [--root 2.0] [--bone 0.16] [--band 0.6] [--preset hair] [--settle] [--report r.json]

The A1 hair is one rigid shell on the head bone. Here each tail gets a chain spring_<preset>Tail<R|L>_0 .. _<n-1>
closed by spring_<preset>Tail<R|L>_end, parented to the head, so the game and the comparison page (viewer.js
SpringBones; the name picks the preset) swing it without any code change:
- tail tips: the lowest hair vertex on each side of the skull centre;
- centreline: geodesic distance g from the tip over the welded hair mesh; its level sets are rings around the tail,
  so the centroids of the vertices in each g band trace the tail. The root is the first band whose centroid comes
  within --root skull half-extents of the skull centre (the ring starts to wrap around the head);
- n = round(centreline length / --bone) bones (at least 2), joints at equal g steps from root to tip, each the
  centroid of the vertices within --band steps of it;
- weights: chain parameter s = (g_root - g) / step (0 at the root, n at the tip), hat functions per bone with the
  head as bone -1, as blender/build_character.py spring_weights; vertices above the root (s <= -1) stay on the head,
  so the bonnet, crown and side locks do not move. Each loose piece off the welded mesh moves as one, at the median
  g of the mesh vertices nearest to it (per-vertex nearest neighbours can lie on different strands and tear it);
- viewer.js settles each bone at normalize(stiffness * rest direction - gravity * y), so without --settle the
  simulated tails droop toward the vertical (the long tail's tip by 3-12 cm on the 1 m model, more with more bones).
  --settle lifts the rest directions so that the settled chain is the modelled one, and binds the mesh in that
  settled pose: simulated, the tails hang as modelled; a renderer without springs (or Blender, which takes the
  bind pose as rest) shows them lifted by the reported static_lift.
Chain bones have no animation channels; the other bones, meshes and clips are unchanged.
"""
import argparse
import json
import struct

import numpy as np
import scipy.sparse as sp
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree

ap = argparse.ArgumentParser()
ap.add_argument('glb')
ap.add_argument('out')
ap.add_argument('--mesh', default='A1 hair')
ap.add_argument('--skull', default='Sculpted skull and jaw')
ap.add_argument('--parent', default='head')
ap.add_argument('--root', type=float, default=2.0, help='root where the ring centroid is this close to the skull')
ap.add_argument('--bone', type=float, default=0.16, help='target bone length (model units, 1 = full height)')
ap.add_argument('--band', type=float, default=0.6, help='joint = centroid of vertices within this many steps')
ap.add_argument('--preset', default='hair', help='viewer.js spring preset (bone name prefix)')
ap.add_argument('--settle', action='store_true', help='lift the rest pose so the chains settle as modelled')
ap.add_argument('--report', default=None)
args = ap.parse_args()

raw = open(args.glb, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
bl = struct.unpack('<I', raw[20 + jl:24 + jl])[0]
buf = bytearray(raw[28 + jl:28 + jl + bl])


def read(i):
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
    nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    x = np.frombuffer(bytes(buf), dt, a['count'] * nc, bv.get('byteOffset', 0) + a.get('byteOffset', 0))
    x = x.reshape(a['count'], nc).astype(np.float64)
    if a.get('normalized'):
        x /= {5121: 255, 5123: 65535}[a['componentType']]
    return x


def add(arr, target=None, kind=None):
    buf.extend(bytes(-len(buf) % 4))
    bv = dict(buffer=0, byteOffset=len(buf), byteLength=arr.nbytes)
    if target:
        bv['target'] = target
    d['bufferViews'].append(bv)
    buf.extend(arr.tobytes())
    ct = {np.dtype('<f4'): 5126, np.dtype('<u2'): 5123, np.dtype('u1'): 5121}[arr.dtype]
    acc = dict(bufferView=len(d['bufferViews']) - 1, componentType=ct, count=len(arr),
               type=kind or ('SCALAR' if arr.ndim == 1 else f'VEC{arr.shape[1]}'))
    d['accessors'].append(acc)
    return len(d['accessors']) - 1


def quat_mat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def local(n):
    M = np.eye(4)
    if 'matrix' in n:
        return np.array(n['matrix']).reshape(4, 4).T
    M[:3, :3] = quat_mat(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1]))[None]
    M[:3, 3] = n.get('translation', [0, 0, 0])
    return M


parent_of = {c: i for i, n in enumerate(d['nodes']) for c in n.get('children', [])}


def world(i):
    M = local(d['nodes'][i])
    while i in parent_of:
        i = parent_of[i]
        M = local(d['nodes'][i]) @ M
    return M


assert not any(n.get('name', '').startswith('spring_') for n in d['nodes']), 'the input already has spring bones'
skin = d['skins'][0]
joints = skin['joints']
names = [d['nodes'][j]['name'] for j in joints]
ibm = read(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
hj = names.index(args.parent)
head = joints[hj]
G_head = world(head)
bind = G_head @ ibm[hj]  # mesh space -> world at rest (the same for every joint)
mesh = {}
for me in d['meshes']:
    p = me['primitives'][0]
    mesh[me['name']] = (p, read(p['attributes']['POSITION']), read(p['indices']).reshape(-1, 3).astype(np.int64))
prim, H, HF = mesh[args.mesh]
K = mesh[args.skull][1]
c, a = (K.min(0) + K.max(0)) / 2, (K.max(0) - K.min(0)) / 2

# welded vertex graph (UV seams split the baked mesh)
_, inv = np.unique(np.round(H / 1e-6).astype(np.int64), axis=0, return_inverse=True)
inv = inv.ravel()
nw = inv.max() + 1
Hw = np.zeros((nw, 3))
Hw[inv] = H
E = np.unique(np.sort(inv[np.r_[HF[:, [0, 1]], HF[:, [1, 2]], HF[:, [2, 0]]]], 1), axis=0)
E = E[E[:, 0] != E[:, 1]]
G = sp.coo_matrix((np.linalg.norm(Hw[E[:, 0]] - Hw[E[:, 1]], axis=1), (E[:, 0], E[:, 1])), shape=(nw, nw)).tocsr()
piece = connected_components(G, directed=False)[1]

chains, report = [], {}
for tag, side in (('R', -1), ('L', 1)):  # character right = -x (glTF front = +z)
    cand = np.where(np.sign(Hw[:, 0] - c[0]) == side)[0]
    tip = cand[np.argmin(Hw[cand, 1])]
    g = dijkstra(G, directed=False, indices=tip)
    off_mesh = ~np.isfinite(g)  # loose pieces: each moves as one, at the median g of the mesh vertices nearest to it
    if off_mesh.any():
        near = g[~off_mesh][cKDTree(Hw[~off_mesh]).query(Hw[off_mesh])[1]]
        for pc in np.unique(piece[off_mesh]):
            g[off_mesh & (piece == pc)] = np.median(near[piece[off_mesh] == pc])
    width = 0.015
    g_root = None
    for k in range(1, 200):
        s = (g >= k * width) & (g < (k + 1) * width)
        if s.any() and np.linalg.norm((Hw[s].mean(0) - c) / a) < args.root:
            g_root = k * width
            break
    assert g_root, 'no tail root found on side ' + tag
    # centreline length from coarse ring centroids, then n bones at equal g steps
    ring = [Hw[(g >= x - width / 2) & (g < x + width / 2)].mean(0) for x in np.arange(0, g_root + 1e-9, width)]
    length = float(np.linalg.norm(np.diff(ring, axis=0), axis=1).sum())
    n = max(2, int(round(length / args.bone)))
    step = g_root / n
    pts = []
    for k in range(n + 1):  # k = 0 at the root, n at the tip
        x = g_root - k * step
        s = np.abs(g - x) < args.band * step
        if k == n:
            s = g < args.band * step
        pts.append(Hw[s].mean(0))
    pts = np.array(pts)
    chains.append(dict(tag=tag, g=g, g_root=g_root, step=step, n=n, pts=pts))
    report[tag] = dict(tip=Hw[tip].round(4).tolist(), root_y=round(float(pts[0, 1]), 4), length=round(length, 4),
                       bones=n, joints=pts.round(4).tolist())
    print(tag, 'tip', Hw[tip].round(3), 'root', pts[0].round(3), 'length %.3f' % length, 'bones', n)

# --- nodes: chain bones ---
# viewer.js SpringBones settles every bone at u = normalize(stiffness * dir - gravity * y) (dir = its rest direction in
# the parent's settled frame), so the modelled tail droops toward the vertical, more with every bone of the chain.
# With --settle the rest directions are lifted so that the settled chain is the modelled one, and the mesh is bound
# to the settled pose: the simulated tail hangs as modelled, a renderer without springs shows it lifted.
PRESETS = dict(hair=(2.4, 0.5), cloth=(1.0, 1.1), skirt=(3.6, 0.4), cape=(3.0, 0.45))  # (stiffness, gravity)
Rw = G_head[:3, :3] / np.linalg.norm(G_head[:3, :3], axis=0)
to_world = lambda p: bind[:3, :3] @ p + bind[:3, 3]
new_joints, settled = [], {}


def turn(a, b):
    """minimal rotation taking unit vector a to b (THREE.Quaternion.setFromUnitVectors)"""
    v, c = np.cross(a, b), float(a @ b)
    if np.linalg.norm(v) < 1e-12:
        return np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def new_node(name, parent, translation):
    d['nodes'].append(dict(name=name, translation=[float(x) for x in translation]))
    idx = len(d['nodes']) - 1
    d['nodes'][parent].setdefault('children', []).append(idx)
    parent_of[idx] = parent
    new_joints.append(idx)
    return idx


kst, grav = PRESETS.get(args.preset, PRESETS['cloth'])
up = np.array([0, 1.0, 0])
for ch in chains:
    W = np.array([to_world(p) for p in ch['pts']])
    prev, Q = head, Rw  # Q: parent's world rotation in the settled pose (the head is not simulated)
    t = Rw.T @ (W[0] - G_head[:3, 3])
    ch['bones'], lift = [], [W[0]]
    for k in range(ch['n'] + 1):
        name = f"spring_{args.preset}Tail{ch['tag']}_{k if k < ch['n'] else 'end'}"
        prev = new_node(name, prev, t)
        if k == ch['n']:
            settled[prev] = (Q, W[k])
            break
        ch['bones'].append(len(joints) + len(new_joints) - 1)
        seg = W[k + 1] - W[k]
        L = np.linalg.norm(seg)
        u = seg / L
        if args.settle:  # rest direction whose equilibrium under gravity is u
            lam = -grav * (u @ up) + np.sqrt(kst ** 2 - grav ** 2 * (1 - (u @ up) ** 2))
            dirw = (lam * u + grav * up) / kst
        else:
            dirw = u
        axis = Q.T @ dirw  # bone frame = parent's settled frame (no local rest rotation)
        Qk = Q @ turn(axis, Q.T @ u)
        settled[prev] = (Qk, W[k])
        t = axis * L  # next joint, in this bone's frame
        lift.append(lift[-1] + Rw @ t)
        Q = Qk
    ch['lift'] = float(np.linalg.norm(np.array(lift) - W, axis=1).max())
    report[ch['tag']]['static_lift'] = round(ch['lift'], 4)
    print(ch['tag'], 'static rest pose lifted by up to %.4f' % ch['lift'])
# skin: new joints and their inverse bind matrices (IBM = inv(world rest) @ bind)
for idx in new_joints:
    Gn = world(idx)
    if idx in settled:  # chain bones are bound in the settled pose
        Gn = np.eye(4)
        Gn[:3, :3], Gn[:3, 3] = settled[idx]
    joints.append(idx)
    ibm = np.concatenate([ibm, (np.linalg.inv(Gn) @ bind)[None]])
skin['inverseBindMatrices'] = add(ibm.transpose(0, 2, 1).reshape(-1, 16).astype('<f4'), None, 'MAT4')

# weights on the hair: head as bone -1, hats per chain bone (spring_weights in blender/build_character.py)
Wt = np.zeros((nw, 4))
Jt = np.zeros((nw, 4), int)
Jt[:, 0] = hj
Wt[:, 0] = 1
best = np.full(nw, -1e9)
moving = np.zeros(nw, bool)
for ch in chains:
    s = (ch['g_root'] - ch['g']) / ch['step']
    s[~np.isfinite(s)] = -1e9
    use = (s > -1) & (s > best)
    best[use] = s[use]
    for v in np.where(use)[0]:
        sv = s[v]
        ws = {hj: max(0.0, 1 - abs(sv + 0.5))}
        for k in range(ch['n']):
            w = 1.0 if (k == ch['n'] - 1 and sv > ch['n'] - 0.5) else max(0.0, 1 - abs(sv - (k + 0.5)))
            if w > 0:
                ws[ch['bones'][k]] = w
        ws = sorted(((w, j) for j, w in ws.items() if w > 1e-4), reverse=True)[:4]
        tot = sum(w for w, _ in ws)
        Jt[v], Wt[v] = 0, 0
        for i, (w, j) in enumerate(ws):
            Jt[v, i], Wt[v, i] = j, w / tot
        moving[v] = Jt[v, 0] != hj or Wt[v, 0] < 1
dt = 'u1' if len(joints) < 256 else '<u2'
prim['attributes']['JOINTS_0'] = add(Jt[inv].astype(dt), 34962)
prim['attributes']['WEIGHTS_0'] = add(Wt[inv].astype('<f4'), 34962)
report['moving_vertices'] = int(moving[inv].sum())
report['hair_vertices'] = len(H)
print('hair vertices on the chains %d of %d; joints %d -> %d' % (moving[inv].sum(), len(H), len(joints) - len(new_joints),
                                                                  len(joints)))

# drop unused accessors / buffer views and rewrite the buffer compactly (as neck.py)
used_acc = sorted({v for me in d['meshes'] for p in me['primitives'] for v in
                   list(p['attributes'].values()) + [p['indices']] + [x for t in p.get('targets', []) for x in t.values()]}
                  | {s['inverseBindMatrices'] for s in d.get('skins', []) if 'inverseBindMatrices' in s}
                  | {x for an in d.get('animations', []) for s in an['samplers'] for x in (s['input'], s['output'])})
am = {o: n for n, o in enumerate(used_acc)}
d['accessors'] = [d['accessors'][i] for i in used_acc]
for me in d['meshes']:
    for p in me['primitives']:
        p['attributes'] = {k: am[v] for k, v in p['attributes'].items()}
        p['indices'] = am[p['indices']]
        if 'targets' in p:
            p['targets'] = [{k: am[v] for k, v in t.items()} for t in p['targets']]
for s in d.get('skins', []):
    if 'inverseBindMatrices' in s:
        s['inverseBindMatrices'] = am[s['inverseBindMatrices']]
for an in d.get('animations', []):
    for s in an['samplers']:
        s['input'], s['output'] = am[s['input']], am[s['output']]
used_bv = sorted({a['bufferView'] for a in d['accessors']} | {im['bufferView'] for im in d.get('images', [])})
out = bytearray()
bmap = {}
for i in used_bv:
    v = d['bufferViews'][i]
    out.extend(bytes(-len(out) % 4))
    chunk = buf[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    v['byteOffset'] = len(out)
    out.extend(chunk)
    bmap[i] = len(bmap)
d['bufferViews'] = [d['bufferViews'][i] for i in used_bv]
for a in d['accessors']:
    a['bufferView'] = bmap[a['bufferView']]
for im in d.get('images', []):
    im['bufferView'] = bmap[im['bufferView']]
out.extend(bytes(-len(out) % 4))
d['buffers'] = [dict(byteLength=len(out))]
js = json.dumps(d, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
with open(args.out, 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out)))
    fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    fh.write(struct.pack('<II', len(out), 0x004E4942) + bytes(out))
if args.report:
    json.dump(report, open(args.report, 'w'), indent=1)
print(args.out)
