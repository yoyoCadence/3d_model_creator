"""A14: spring-bone chains for the twin tails of the A-series hair, in the rig convention of site/js/viewer.js.

Usage: python springs.py in.glb out.glb [--mesh "A1 hair"] [--skull "Sculpted skull and jaw"] [--parent head]
       [--root 2.0] [--bone 0.16] [--band 0.6] [--preset hair] [--settle] [--report r.json]
       [--clumps K [--clump-rmax 0.06] [--clump-overlap 0.03]
        [--strands NR,NL --strand-ref turnaround.png --strand-reg fit.glb [--strand-iters 500] [--strand-cache f.npz]
         [--strand-prior 0.5] [--strand-recolour front,side,back] [--strand-root 6]]] [--clamp-tex]

The A1 hair is one rigid shell on the head bone. Here each tail gets a chain spring_<preset>Tail<R|L>_0 .. _<n-1>
closed by spring_<preset>Tail<R|L>_end, parented to the head, so the game and the comparison page (viewer.js
SpringBones; the name picks the preset) swing it without any code change:
- tail tips: the lowest hair vertex on each side of the skull centre;
- centreline: geodesic distance g from the tip over the welded hair mesh; its level sets are rings around the tail,
  so the centroids of the vertices in each g band trace the tail. The root is the first band whose centroid comes
  within --root skull half-extents of the skull centre (the ring starts to wrap around the head);
- n = round(centreline length / --bone) bones (at least 2), joints at equal g steps from root to tip, each the
  centroid of the vertices within --band steps of it;
- --root-rigid (A31): head weight 1 down to the root, then a smooth blend over half a bone; without it the weights
  fade over one bone length above the root and the tail springs drag the back of the head along;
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

A15 (--clumps K): each tail below the point where its g bands stop being tail rings (--clump-rmax) is rebuilt as K
clumps (clumps.py) in a new mesh 'A15 tail clumps' on the same skin; the original tail faces below that point
minus --clump-overlap are removed (the overlap hides the joint under the kept root hair). The clump weights use the
same hat functions, with the chain parameter linear in arc length between the joints (clumps.chain_param).

A20 (--strands NR,NL with --clumps): the clumps of each tail (R, L) are replaced by NR / NL thin tapered strands whose
layout is fitted to the turnaround's tail silhouettes in the three views (strands.py), in a mesh 'A20 tail strands';
the cut of the original tail, the chains and the weights are those of --clumps. --strand-reg: the mesh whose feet
register the views (as in reproject/bake). --strand-cache: the fitted layout is read from this .npz when it exists,
else fitted and written there (the leave-one-out run has the same hair geometry and silhouettes). Variants that did
not help (A20 README): --strand-prior W keeps the A15 coverage where the tail lies in front of the body;
--strand-recolour VIEWS projects those turnaround views onto the strand textures; --strand-root N makes the core solid
(the envelope's bounding ellipse) over the first N stations; --strand-fill N (A21) blends the core from the envelope
cross-section itself over the first N stations, without refitting.

A21 (--clamp-tex): the clump/strand texture runs from the roots (v = 0) to the tips (v = 1), and glTF samplers
REPEAT by default, so linear and mipmap filtering mixed the light tip rows into the root caps and first rings: the
light 'frill' at the ties of A15-A20. The texture gets its own CLAMP_TO_EDGE sampler.
"""
import argparse
import io
import json
import struct

import numpy as np
import scipy.sparse as sp
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree

import clumps as clumps_mod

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
ap.add_argument('--root-rigid', action='store_true',
                help='A31: hair above the tail root is rigid on the head (default: it fades out over one bone length)')
ap.add_argument('--clumps', type=int, default=0, help='A15: rebuild each tail below the root as this many clumps')
ap.add_argument('--clump-rmax', type=float, default=0.06, help='clumps start where the tail ring gets this wide')
ap.add_argument('--clump-overlap', type=float, default=0.03, help='geodesic overlap with the kept root hair')
ap.add_argument('--strands', default=None, help='A20: strands per tail (R,L) fitted to --strand-ref')
ap.add_argument('--strand-ref', default=None)
ap.add_argument('--strand-reg', default=None)
ap.add_argument('--strand-iters', type=int, default=500)
ap.add_argument('--strand-cache', default=None)
ap.add_argument('--strand-prior', type=float, default=0, help='A20 variant: keep the A15 coverage over the body')
ap.add_argument('--strand-recolour', default=None, help='A20 variant: views projected onto the strands (front,side,back)')
ap.add_argument('--strand-root', type=int, default=0, help='A20 variant: solid core over this many root stations')
ap.add_argument('--strand-fill', type=int, default=0,
                help='A21: the core takes the envelope cross-section over this many root stations (no refit)')
ap.add_argument('--clamp-tex', action='store_true',
                help='A21: sample the clump/strand texture with CLAMP_TO_EDGE (the default REPEAT blends the tip rows '
                     'into the root caps)')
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
    ct = {np.dtype('<f4'): 5126, np.dtype('<u4'): 5125, np.dtype('<u2'): 5123, np.dtype('u1'): 5121}[arr.dtype]
    acc = dict(bufferView=len(d['bufferViews']) - 1, componentType=ct, count=len(arr),
               type=kind or ('SCALAR' if arr.ndim == 1 else f'VEC{arr.shape[1]}'))
    if kind == 'POSITION':
        acc['type'] = 'VEC3'
        acc['min'], acc['max'] = arr.min(0).tolist(), arr.max(0).tolist()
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


def hat_weights(sv, ch):
    if args.root_rigid:  # head 1 at and above the root, smoothly 0 half a bone below it
        t = min(max(sv / 0.5, 0.0), 1.0)
        h = 1 - t * t * (3 - 2 * t)
        ws = {} if sv >= 0.5 else {hj: h, ch['bones'][0]: 1 - h}
        if ws:
            return [(j, w) for w, j in sorted(((w, j) for j, w in ws.items() if w > 1e-4), reverse=True)]
    ws = {hj: max(0.0, 1 - abs(sv + 0.5))}
    for k in range(ch['n']):
        w = 1.0 if (k == ch['n'] - 1 and sv > ch['n'] - 0.5) else max(0.0, 1 - abs(sv - (k + 0.5)))
        if w > 0:
            ws[ch['bones'][k]] = w
    ws = sorted(((w, j) for j, w in ws.items() if w > 1e-4), reverse=True)[:4]
    tot = sum(w for w, _ in ws)
    return [(j, w / tot) for w, j in ws]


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
        Jt[v], Wt[v] = 0, 0
        for i, (j, w) in enumerate(hat_weights(s[v], ch)):
            Jt[v, i], Wt[v, i] = j, w
        moving[v] = Jt[v, 0] != hj or Wt[v, 0] < 1
dt = 'u1' if len(joints) < 256 else '<u2'


def strand_parts(parts, keep_f):
    """A20: replace each tail's clumps by strands fitted to the turnaround (strands.py)"""
    import os
    import trimesh
    import refviews
    import strands as strands_mod
    ref, views = refviews.load(args.strand_ref)
    fg = strands_mod.figure_mask(ref)
    reg = trimesh.load(args.strand_reg, force='mesh', process=False).vertices
    fxs = {k: refviews.feet_x(views, k, reg) for k in strands_mod.VIEWS}
    Aw, tw = bind[:3, :3], bind[:3, 3]
    W = lambda P: P @ Aw.T + tw
    others = [(W(H), HF[keep_f])]
    for me in d['meshes']:
        if me['name'] == args.mesh:
            continue
        for p in me['primitives']:
            others.append((W(read(p['attributes']['POSITION'])), read(p['indices']).reshape(-1, 3).astype(np.int64)))
    tails = [(W(cl['P']), cl['F']) for _, cl, _ in parts]
    zone, prior = strands_mod.zones(views, fxs, tails, others, fg.shape, with_prior=args.strand_prior > 0)
    envs = [clumps_mod.envelope(Hw, ch['g'], g_top, colw) for ch, _, g_top in parts]
    counts = [int(x) for x in args.strands.split(',')]
    if args.strand_cache and os.path.exists(args.strand_cache):
        z = np.load(args.strand_cache)
        lays = [{k: z[f'{k}{i}'] for k in ('U', 'V', 'r', 'E', 'rc', 'Ec', 'Pq', 'rq')} for i in range(len(parts))]
        hist = 'cache'
    else:
        lays, hist = strands_mod.fit(envs, counts, views, fxs, zone, fg, (Aw, tw),
                                     prior if args.strand_prior > 0 else None, args.strand_prior, iters=args.strand_iters,
                                     root=args.strand_root,
                                     log=lambda h: print('strands', h, flush=True))
        if args.strand_cache:
            np.savez(args.strand_cache, **{f'{k}{i}': lay[k] for i, lay in enumerate(lays) for k in lay})
    sil = {}
    for k in strands_mod.VIEWS:
        old = strands_mod.raster(views, k, fxs[k], tails, fg.shape)
        new = strands_mod.discs(views, k, fxs[k], lays, fg.shape)
        sil[k] = dict(zone_px=int(zone[k].sum()), dice_clumps=strands_mod.dice(old, fg, zone[k]),
                      dice_strands=strands_mod.dice(new, fg, zone[k]))
    report['strands'] = dict(counts=counts, fit=hist, silhouette=sil)
    print('strands: zone Dice with the turnaround (clumps -> strands)',
          {k: (v['dice_clumps'], v['dice_strands']) for k, v in sil.items()})
    out = []
    for (ch, _, g_top), env, lay in zip(parts, envs, lays):
        cl = strands_mod.build(env, lay, root=args.strand_root, fill=args.strand_fill)
        report[ch['tag']]['strands'] = dict(n=len(lay['E']), vertices=len(cl['P']), triangles=len(cl['F']),
                                            ends=np.round(lay['E'], 2).tolist(), core_end=round(float(lay['Ec'][0]), 2))
        print(ch['tag'], 'strands', len(lay['E']), '%d vertices, %d triangles' % (len(cl['P']), len(cl['F'])))
        out.append((ch, cl, g_top))
    if not args.strand_recolour:
        return out
    # the turnaround projected onto the strands (occluded by the rest of the model and by the strands themselves)
    pv = {k: views[k] for k in args.strand_recolour.split(',')}
    occ = [strands_mod._M(*o) for o in others] + [strands_mod._M(W(cl['P']), cl['F']) for _, cl, _ in out]
    Nw = lambda N: N @ Aw.T / np.maximum(np.linalg.norm(N @ Aw.T, axis=1, keepdims=True), 1e-12)
    seen = strands_mod.recolour([cl for _, cl, _ in out], [e['nst'] for e in envs],
                                lambda P, N: refviews.gather(ref, pv, W(P), Nw(N), occ, reg))
    report['strands']['projected'] = dict(views=args.strand_recolour, texels_seen=seen)
    print('strands: texels with a projected colour', seen)
    return out


if not args.clumps:
    prim['attributes']['JOINTS_0'] = add(Jt[inv].astype(dt), 34962)
    prim['attributes']['WEIGHTS_0'] = add(Wt[inv].astype('<f4'), 34962)
else:
    # A15: each tail below g_top is rebuilt as clumps (clumps.py); the original tail faces below the overlap go
    from PIL import Image
    mat = d['materials'][prim['material']]
    tex = d['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]
    iv = d['bufferViews'][d['images'][tex['source']]['bufferView']]
    img = np.asarray(Image.open(io.BytesIO(bytes(buf[iv.get('byteOffset', 0):iv.get('byteOffset', 0) + iv['byteLength']])))
                     .convert('RGB')) / 255
    UVh = read(prim['attributes']['TEXCOORD_0'])
    ih, iw = img.shape[:2]
    colw = np.zeros((nw, 3))
    colw[inv] = img[np.clip((UVh[:, 1] % 1) * ih, 0, ih - 1).astype(int), np.clip((UVh[:, 0] % 1) * iw, 0, iw - 1).astype(int)]
    removed = np.zeros(nw, bool)
    parts = []
    for ch in chains:
        g_top = clumps_mod.top(Hw, ch['g'], ch['g_root'], args.clump_rmax)
        cl = clumps_mod.build(Hw, ch['g'], g_top, colw, K=args.clumps)
        cut = g_top - args.clump_overlap
        removed |= (ch['g'] < cut) | (cl['member'] & (cl['g_station'] < cut))
        parts.append((ch, cl, g_top))
        report[ch['tag']]['clumps'] = dict(g_top=round(g_top, 4), g_cut=round(cut, 4), vertices=len(cl['P']),
                                           triangles=len(cl['F']), stations=len(cl['stations']['g']))
        print(ch['tag'], 'clumps from g %.3f (root %.3f), cut below %.3f: %d vertices, %d triangles'
              % (g_top, ch['g_root'], cut, len(cl['P']), len(cl['F'])))
    # kept hair: faces with at least one vertex outside the removed tail; detached pieces left over from the tail
    # (mostly on the chains, not on the head) go too, or they float beside the clumps
    keep_f = ~removed[inv[HF]].all(1)
    on_chain = 1 - (Wt * (Jt == hj)).sum(1)
    ek = inv[HF[keep_f]]
    ek = np.r_[ek[:, [0, 1]], ek[:, [1, 2]], ek[:, [2, 0]]]
    lab = connected_components(sp.coo_matrix((np.ones(len(ek)), (ek[:, 0], ek[:, 1])), shape=(nw, nw)), directed=False)[1]
    used = np.unique(inv[HF[keep_f]])
    big = np.bincount(lab[used]).argmax()
    stray = [c for c in np.unique(lab[used]) if c != big and on_chain[used[lab[used] == c]].mean() > 0.5]
    keep_f &= ~np.isin(lab[inv[HF[:, 0]]], stray)
    report['clump_stray_pieces'] = len(stray)
    kv = np.unique(HF[keep_f])
    remap = np.full(len(H), -1)
    remap[kv] = np.arange(len(kv))
    for k, acc in list(prim['attributes'].items()):
        if k in ('JOINTS_0', 'WEIGHTS_0'):
            continue
        a_ = read(acc)[kv]
        prim['attributes'][k] = add(a_.astype('<f4'), 34962, 'POSITION' if k == 'POSITION' else None)
    prim['attributes']['JOINTS_0'] = add(Jt[inv][kv].astype(dt), 34962)
    prim['attributes']['WEIGHTS_0'] = add(Wt[inv][kv].astype('<f4'), 34962)
    prim['indices'] = add(remap[HF[keep_f]].astype('<u4').ravel(), 34963)
    report['clump_removed_vertices'] = int(len(H) - len(kv))
    # clumps: one primitive of the hair mesh, its own small texture
    P_, N_, UV_, F_, J_, W_, tiles = [], [], [], [], [], [], []
    TAILS = 'A15 tail clumps'
    if args.strands:
        TAILS = 'A20 tail strands'
        parts = strand_parts(parts, keep_f)
    for ch, cl, _ in parts:
        sv = clumps_mod.chain_param(cl['A'], cl['stations'], ch['pts'])
        report[ch['tag']]['clumps']['weights'] = 'arc' if sv is not None else 'geodesic'
        if sv is None:  # joints out of order along the clump centreline: fall back to the geodesic parameter
            sv = (ch['g_root'] - cl['G']) / ch['step']
        Jc = np.zeros((len(sv), 4), int)
        Wc = np.zeros((len(sv), 4))
        for v, x in enumerate(sv):
            for i, (j, w) in enumerate(hat_weights(x, ch)):
                Jc[v, i], Wc[v, i] = j, w
        F_.append(cl['F'] + sum(len(p) for p in P_))
        P_.append(cl['P'])
        N_.append(cl['N'])
        UV_.append(cl['UV'])
        J_.append(Jc)
        W_.append(Wc)
        tiles.append(cl['tex'])
    # tiles side by side: rescale each part's u into its own column block
    widths = [t.shape[1] for t in tiles]
    x0 = np.cumsum([0] + widths)
    hmax = max(t.shape[0] for t in tiles)
    atlas = np.zeros((hmax, x0[-1], 3), np.uint8)
    for i, t in enumerate(tiles):
        atlas[:, x0[i]:x0[i + 1]] = np.asarray(Image.fromarray(t).resize((t.shape[1], hmax), Image.BILINEAR))
        UV_[i] = np.c_[(x0[i] + UV_[i][:, 0] * widths[i]) / x0[-1], UV_[i][:, 1]]
    png = io.BytesIO()
    Image.fromarray(atlas).save(png, 'PNG', optimize=True)
    buf.extend(bytes(-len(buf) % 4))
    d['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=len(png.getvalue())))
    buf.extend(png.getvalue())
    d['images'].append(dict(name=TAILS, mimeType='image/png', bufferView=len(d['bufferViews']) - 1))
    t2 = dict(source=len(d['images']) - 1)
    if 'sampler' in tex:
        t2['sampler'] = tex['sampler']
    if args.clamp_tex:  # v = 0 at the roots, 1 at the tips: REPEAT filters the two into each other
        smp = dict(d['samplers'][tex['sampler']]) if 'sampler' in tex else dict(magFilter=9729, minFilter=9987)
        smp.update(wrapS=33071, wrapT=33071)
        d.setdefault('samplers', []).append(smp)
        t2['sampler'] = len(d['samplers']) - 1
    d['textures'].append(t2)
    m2 = json.loads(json.dumps(mat))
    m2['name'] = TAILS
    m2['pbrMetallicRoughness']['baseColorTexture'] = dict(index=len(d['textures']) - 1)
    d['materials'].append(m2)
    cp = dict(attributes=dict(POSITION=add(np.vstack(P_).astype('<f4'), 34962, 'POSITION'),
                              NORMAL=add(np.vstack(N_).astype('<f4'), 34962),
                              TEXCOORD_0=add(np.vstack(UV_).astype('<f4'), 34962),
                              JOINTS_0=add(np.vstack(J_).astype(dt), 34962),
                              WEIGHTS_0=add(np.vstack(W_).astype('<f4'), 34962)),
              indices=add(np.vstack(F_).astype('<u4').ravel(), 34963), material=len(d['materials']) - 1)
    if 'mode' in prim:
        cp['mode'] = prim['mode']
    # its own mesh and node next to the hair node, on the same skin
    d['meshes'].append(dict(name=TAILS, primitives=[cp]))
    mi = next(i for i, me in enumerate(d['meshes']) if me['name'] == args.mesh)
    hn = next(i for i, n in enumerate(d['nodes']) if n.get('mesh') == mi)
    d['nodes'].append(dict(name=TAILS, mesh=len(d['meshes']) - 1, skin=d['nodes'][hn]['skin']))
    if hn in parent_of:
        d['nodes'][parent_of[hn]]['children'].append(len(d['nodes']) - 1)
    else:
        next(sc for sc in d['scenes'] if hn in sc['nodes'])['nodes'].append(len(d['nodes']) - 1)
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
