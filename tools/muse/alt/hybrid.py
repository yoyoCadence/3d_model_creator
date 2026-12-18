"""A2 hybrid: v30 head (skinned, blink/expression shape keys, strand hair) on the A1 projected body.

Usage: python hybrid.py v30.glb a1_body.(glb|ply) out.glb [--faces 150000] [--cut 0.80] [--dx -0.0028] [--dz -0.044]
       [--neck-y 0.81] [--choker 0.797 0.828] [--choker-rgb 52 30 36] [--skin] [--hair a1_hair.glb [--hair-replaces ...]
       [--hair-clearance 0.002] [--hair-clearance-deg 2]] [--head-dz 0 [--head-dz-taper 'Forelock 00'] [--head-dz-neck]]

- v30 keeps its skeleton, animations and only the head meshes. Its shoulder skin (mesh 0) is clipped to the
  neck column so that the A1 collar and shoulders show. The gem collar and spiked collar (not in the turnaround)
  go with the rest of the v30 body.
- A1 is cut at y < cut; the largest connected piece is the body/outfit (the sheet-like A1 twin tails fall off
  as separate pieces and are dropped). Colours are converted from sRGB to linear (glTF COLOR_0 is linear) and
  the mesh gets an unlit material. Use reproject.py output as a1_body for clean shoulders.
- A1's neck is fused with the side locks, so it is cut below the choker and replaced by a thin band that hugs
  the v30 neck at the turnaround's choker height and colour.
- dx, dz move the v30 head onto the A1 neck. Defaults come from the reference eye centre (x) and the face /
  shoulder depth offset between the two models (z); both models already share height 1 and eye height.
- --head-dz (A26) moves only the v30 head meshes, not the skeleton: with --dz the v30 face sits on the A1 face, but
  the turnaround side view has its eye, mouth, chin and cheek edge 3-11 scorer px further back (only the nose tip
  matches). The forelock moves only below the eyes (its bangs already meet the drawn bangs), the neck column stays
  (neck.py lofts from it), and A1 hair that the old face hid but the moved face does not moves back with it.
"""
import argparse
import json
import struct

import numpy as np
import trimesh
from scipy.spatial import cKDTree

ap = argparse.ArgumentParser()
ap.add_argument('v30')
ap.add_argument('a1')
ap.add_argument('out')
ap.add_argument('--faces', type=int, default=150000)
ap.add_argument('--cut', type=float, default=0.80)
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)  # A1 face z minus v30 face z (A1 sits 0.041-0.047 further back)
ap.add_argument('--neck-y', type=float, default=0.81)
ap.add_argument('--neck-x', type=float, default=0.04)
ap.add_argument('--choker', type=float, nargs=2, default=[0.797, 0.828], metavar=('Y0', 'Y1'),
                help='height of the reference choker band; 0 0 = none (then A1 keeps its own neck up to --cut)')
ap.add_argument('--choker-rgb', type=int, nargs=3, default=[52, 30, 36], help='sRGB colour sampled from the turnaround')
ap.add_argument('--hair', help='bake.py GLB of the A1 hair, twin tails and bonnet: replaces the v30 scalp hair, tails and '
                               'headpiece (the v30 forelock stays) and is bound rigidly to the head joint')
ap.add_argument('--hair-replaces', default='Rounded scalp hair.001,Tail 00,Contoured velvet headpiece.001',
                help='v30 meshes that --hair replaces (comma separated)')
ap.add_argument('--hair-clearance', type=float, default=0,
                help='with --hair: keep the back of the v30 skull this far inside the A1 hair (A7 uses 0.002; 0 = off)')
ap.add_argument('--head-dz', type=float, default=0,
                help='A26: move the kept v30 head meshes this far along z on top of --dz, without the skeleton '
                     '(negative = back), to put the face where the turnaround side view has it (A26 uses -0.009)')
ap.add_argument('--head-dz-taper', default='Forelock 00',
                help='v30 head meshes (comma separated) that --head-dz moves fully only below --head-dz-taper-y Y0 and '
                     'not at all above Y1: the forelock, whose bangs already meet the drawn bangs')
ap.add_argument('--head-dz-taper-y', type=float, nargs=2, default=[0.87, 0.91], metavar=('Y0', 'Y1'))
ap.add_argument('--head-dz-neck', action='store_true',
                help='--head-dz also moves the v30 neck column (neck.py lofts from it, so the nape moves back too)')
ap.add_argument('--hair-clearance-deg', type=float, default=2,
                help='cone (degrees, seen from the head centre) in which a hair surface counts as covering a skull '
                     'vertex (A26 uses 5: with the head moved back the skull also shows through narrow gaps)')
ap.add_argument('--skin', action='store_true',
                help='bind the A1 body and the choker band to the v30 skeleton (weights from the nearest v30 body surface)')
ap.add_argument('--skin-k', type=int, default=8, help='v30 vertices blended per body vertex')
ap.add_argument('--skin-smooth', type=int, default=10, help='weight smoothing passes over the body surface')
args = ap.parse_args()

HEAD = {'Curved crimson eye', 'Sculpted skull and jaw', 'Outer ear', 'Articulated eyelids', 'Rounded scalp hair.001',
        'Forelock 00', 'Tail 00', 'Contoured velvet headpiece.001'}
NECK = 'geometry_0'  # v30 'Continuous shoulder porcelain': keep only the neck column

raw = open(args.v30, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
bl = struct.unpack('<I', raw[20 + jl:24 + jl])[0]
buf = bytearray(raw[28 + jl:28 + jl + bl])


def read(i):
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
    nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride')
    if stride and stride != np.dtype(dt).itemsize * nc:
        raise ValueError('interleaved buffers are not supported')
    return np.frombuffer(bytes(buf), dt, a['count'] * nc, off).reshape(a['count'], nc)


def add(arr, kind, target=None, normalized=False):
    buf.extend(bytes(-len(buf) % 4))
    view = dict(buffer=0, byteOffset=len(buf), byteLength=arr.nbytes)
    if target:
        view['target'] = target
    buf.extend(arr.tobytes())
    d['bufferViews'].append(view)
    code = {np.dtype('<f4'): 5126, np.dtype('<u4'): 5125, np.dtype('<u2'): 5123, np.dtype('u1'): 5121}[arr.dtype]
    acc = dict(bufferView=len(d['bufferViews']) - 1, componentType=code, count=len(arr),
               type='SCALAR' if arr.ndim == 1 else f'VEC{arr.shape[1]}')
    if normalized:
        acc['normalized'] = True
    if kind == 'POSITION':
        acc.update(min=arr.min(0).tolist(), max=arr.max(0).tolist())
    d['accessors'].append(acc)
    return len(d['accessors']) - 1


# 0. skin weight source: every skinned v30 mesh except hair, eyes and ears (strands hang next to the arms)
NO_WEIGHT_SOURCE = {'Curved crimson eye', 'Outer ear', 'Articulated eyelids', 'Rounded scalp hair.001', 'Forelock 00',
                    'Tail 00', 'Contoured velvet headpiece.001'}
src_p, src_j, src_w = [], [], []
for node in d['nodes']:
    if 'mesh' in node and node.get('skin') == 0 and d['meshes'][node['mesh']]['name'] not in NO_WEIGHT_SOURCE:
        for p in d['meshes'][node['mesh']]['primitives']:
            at = p['attributes']
            if 'JOINTS_0' in at and 'WEIGHTS_0' in at:
                src_p.append(read(at['POSITION']).astype(np.float64))
                src_j.append(read(at['JOINTS_0']).astype(np.int64))
                src_w.append(read(at['WEIGHTS_0']).astype(np.float64))

# 1. v30: keep head meshes, clip the shoulder skin to the neck column
if args.hair:
    HEAD = HEAD - set(args.hair_replaces.split(','))
moved = {}
skull_moved = []  # (before, after) bind positions of the v30 skull, for the A1 hair carried along below


def head_shift(p, taper):
    """--head-dz on one primitive (an accessor shared by several primitives is moved once)."""
    i = p['attributes']['POSITION']
    if i not in moved:
        P = read(i).astype(np.float64)
        w = np.ones(len(P))
        if taper:
            y0, y1 = args.head_dz_taper_y
            t = np.clip((y1 - P[:, 1]) / (y1 - y0), 0, 1)
            w = t * t * (3 - 2 * t)
        moved[i] = add((P + np.c_[0 * w, 0 * w, args.head_dz * w]).astype('<f4'), 'POSITION', 34962)
    p['attributes']['POSITION'] = moved[i]
    return i, moved[i]


for node in d['nodes']:
    if 'mesh' not in node:
        continue
    name = d['meshes'][node['mesh']]['name']
    if args.head_dz and (name in HEAD or (name == NECK and args.head_dz_neck)):
        for p in d['meshes'][node['mesh']]['primitives']:
            i, j = head_shift(p, name in args.head_dz_taper.split(','))
            if name == 'Sculpted skull and jaw':
                skull_moved.append((read(i).astype(np.float64), read(j).astype(np.float64)))
    if name == NECK:
        for p in d['meshes'][node['mesh']]['primitives']:
            P = read(p['attributes']['POSITION'])
            F = read(p['indices']).reshape(-1, 3).astype(np.uint32)
            keep = ((P[F, 1].min(1) > args.neck_y) & (np.abs(P[F, 0]).max(1) < args.neck_x))
            neck_pos = P
            p['indices'] = add(F[keep].ravel().astype('<u4'), 'indices', 34963)
    elif name not in HEAD:
        del node['mesh']
        node.pop('skin', None)
# move the whole v30 scene (skeleton + skinned head) onto the A1 neck
# (skinned meshes follow their joints, so only the roots that are not skinned meshes need the offset; empty roots,
# whose meshes were removed above, are dropped)
scene = d['scenes'][d.get('scene', 0)]
joints = {j for sk in d.get('skins', []) for j in sk['joints']}
scene['nodes'] = [r for r in scene['nodes'] if any(k in d['nodes'][r] for k in ('mesh', 'children', 'camera')) or r in joints]
for r in scene['nodes']:
    if 'skin' in d['nodes'][r]:
        d['nodes'][r].pop('translation', None)
        continue
    t = d['nodes'][r].get('translation', [0, 0, 0])
    if 'matrix' in d['nodes'][r]:
        raise ValueError('matrix roots not supported')
    d['nodes'][r]['translation'] = [t[0] + args.dx, t[1], t[2] + args.dz]

# 2. A1 body below the cut, largest piece, decimated, linear colours
#    (or, for a bake.py GLB with a texture, the baked body as is: it was cut and decimated there)
def glb_texture_body(path):
    raw_ = open(path, 'rb').read()
    if raw_[:4] != b'glTF':
        return None
    n_ = struct.unpack('<I', raw_[12:16])[0]
    g = json.loads(raw_[20:20 + n_])
    if not g.get('images'):
        return None
    b_ = raw_[28 + n_:]

    def rd(i):
        a = g['accessors'][i]
        bv = g['bufferViews'][a['bufferView']]
        dt = {5126: '<f4', 5125: '<u4'}[a['componentType']]
        nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        return np.frombuffer(b_, dt, a['count'] * nc, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], nc)
    pr = g['meshes'][0]['primitives'][0]
    ib = g['bufferViews'][g['images'][0]['bufferView']]
    return dict(pos=rd(pr['attributes']['POSITION']).astype('<f4'), nrm=rd(pr['attributes']['NORMAL']).astype('<f4'),
                uv=rd(pr['attributes']['TEXCOORD_0']).astype('<f4'), idx=rd(pr['indices']).astype('<u4').ravel(),
                image=bytes(b_[ib['byteOffset']:ib['byteOffset'] + ib['byteLength']]), mime=g['images'][0]['mimeType'])


tb = glb_texture_body(args.a1)
d.setdefault('extensionsUsed', [])
if 'KHR_materials_unlit' not in d['extensionsUsed']:
    d['extensionsUsed'].append('KHR_materials_unlit')
if tb is not None:
    print('baked body', len(tb['idx']) // 3, 'faces, texture', len(tb['image']) // 1024, 'KB')
    buf.extend(bytes(-len(buf) % 4))
    d['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=len(tb['image'])))
    buf.extend(tb['image'])
    d.setdefault('images', []).append(dict(bufferView=len(d['bufferViews']) - 1, mimeType=tb['mime'], name='A3 body'))
    d.setdefault('samplers', []).append(dict(magFilter=9729, minFilter=9987))
    d.setdefault('textures', []).append(dict(source=len(d['images']) - 1, sampler=len(d['samplers']) - 1))
    prim = dict(attributes=dict(POSITION=add(tb['pos'], 'POSITION', 34962), NORMAL=add(tb['nrm'], 'NORMAL', 34962),
                                TEXCOORD_0=add(tb['uv'], 'TEXCOORD_0', 34962)),
                indices=add(tb['idx'], 'indices', 34963), material=len(d['materials']))
    d['materials'].append(dict(name='A3 baked body', extensions=dict(KHR_materials_unlit={}),
                               pbrMetallicRoughness=dict(baseColorTexture=dict(index=len(d['textures']) - 1),
                                                         metallicFactor=0, roughnessFactor=1)))
    band_material = len(d['materials'])
    d['materials'].append(dict(name='Choker band', extensions=dict(KHR_materials_unlit={}),
                               pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=1)))
else:
    m = trimesh.load(args.a1, force='mesh', process=False)
    V, F = m.vertices, m.faces
    keepf = (V[:, 1] < args.cut)[F].all(1)
    sub = trimesh.Trimesh(V, F[keepf], vertex_colors=m.visual.vertex_colors, process=False)
    sub.remove_unreferenced_vertices()
    parts = sorted(sub.split(only_watertight=False), key=lambda p: -len(p.faces))
    body = parts[0]
    print('A1 pieces below cut', [len(p.faces) for p in parts[:6]], '-> keep', len(body.faces))
    col = body.visual.vertex_colors[:, :3].astype(np.float64) / 255
    if args.faces and len(body.faces) > args.faces:
        import fast_simplification
        Vd, Fd = fast_simplification.simplify(body.vertices.astype(np.float32), body.faces, target_count=args.faces)
        col = col[cKDTree(body.vertices).query(Vd)[1]]
        body = trimesh.Trimesh(Vd, Fd, process=False)
    # drop degenerate faces left by decimation (they give zero-length normals, a glTF validation error)
    good = body.nondegenerate_faces(height=1e-9)
    body.update_faces(good)
    used_v = np.unique(body.faces)
    remap_v = np.full(len(body.vertices), -1)
    remap_v[used_v] = np.arange(len(used_v))
    col = col[used_v]
    body = trimesh.Trimesh(body.vertices[used_v], remap_v[body.faces], process=False)
    lin = np.where(col <= 0.04045, col / 12.92, ((col + 0.055) / 1.055) ** 2.4)
    pos = body.vertices.astype('<f4')
    nrm = body.vertex_normals.astype(np.float64)
    bad = np.linalg.norm(nrm, axis=1) < 0.5
    nrm[bad] = [0, 1, 0]
    nrm = (nrm / np.linalg.norm(nrm, axis=1, keepdims=True)).astype('<f4')
    idx = body.faces.astype('<u4').ravel()
    prim = dict(attributes=dict(POSITION=add(pos, 'POSITION', 34962), NORMAL=add(nrm, 'NORMAL', 34962),
                                COLOR_0=add(np.c_[lin, np.ones(len(lin))].astype('<f4'), 'COLOR_0', 34962)),
                indices=add(idx, 'indices', 34963), material=len(d['materials']))
    d['materials'].append(dict(name='A1 projected body', extensions=dict(KHR_materials_unlit={}),
                               pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1], metallicFactor=0, roughnessFactor=1)))
    band_material = prim['material']
prims_a1 = [prim]
if args.choker[1] > args.choker[0]:
    # A1's neck stub is fused with the side locks (much wider than a neck), so it is cut away and replaced by a thin
    # band hugging the v30 neck at the height and colour of the reference choker.
    y0, y1 = args.choker
    ring_v, ring_n = [], []
    th = np.linspace(0, 2 * np.pi, 97)[:-1]
    for y in np.linspace(y0, y1, 6):
        # v30's neck flares into the shoulders below its clip height: size the band on the neck column there
        ys = max(y, args.neck_y)
        sel = neck_pos[(np.abs(neck_pos[:, 1] - ys) < 0.003) & (np.abs(neck_pos[:, 0]) < args.neck_x)]
        cx, cz = (sel[:, 0].max() + sel[:, 0].min()) / 2, (sel[:, 2].max() + sel[:, 2].min()) / 2
        rx, rz = (sel[:, 0].max() - sel[:, 0].min()) / 2 + 0.0025, (sel[:, 2].max() - sel[:, 2].min()) / 2 + 0.0025
        ring_v.append(np.c_[cx + rx * np.sin(th) + args.dx, np.full_like(th, y), cz + rz * np.cos(th) + args.dz])
        ring_n.append(np.c_[np.sin(th) / rx, np.zeros_like(th), np.cos(th) / rz])
    bv_ = np.vstack(ring_v).astype('<f4')
    bn_ = np.vstack(ring_n)
    bn_ = (bn_ / np.linalg.norm(bn_, axis=1, keepdims=True)).astype('<f4')
    n = len(th)
    q = [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i) for r in range(5) for i in range(n)]
    bf = np.array([(a, b, c) for a, b, c, e in q] + [(a, c, e) for a, b, c, e in q], '<u4').ravel()  # outward CCW
    c = np.array(args.choker_rgb) / 255
    cl = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    prims_a1.append(dict(attributes=dict(POSITION=add(bv_, 'POSITION', 34962), NORMAL=add(bn_, 'NORMAL', 34962),
                                         COLOR_0=add(np.tile(np.r_[cl, 1], (len(bv_), 1)).astype('<f4'), 'COLOR_0', 34962)),
                         indices=add(bf, 'indices', 34963), material=band_material))
body_node = dict(name='A1 projected body')
if args.skin:
    # Weights: inverse-distance blend of the k nearest v30 body vertices (bind pose, moved by dx/dz like the rig),
    # then smoothed over the welded body surface so UV seams and AI/v30 shape differences do not tear.
    # Positions become bind-pose positions: the skeleton root carries the dx/dz offset.
    import scipy.sparse as sp
    SP, SJ, SW = np.vstack(src_p), np.vstack(src_j), np.vstack(src_w)
    nj = len(d['skins'][0]['joints'])
    off = np.array([args.dx, 0, args.dz])
    # Limb classes keep a sleeve or hand that hangs next to the skirt from taking the skirt's hip weights (and the
    # skirt from taking hand weights): each body vertex goes to the class of its nearest bone segment and only
    # blends source vertices whose dominant joint that class allows.
    jn = [d['nodes'][j].get('name', '') for j in d['skins'][0]['joints']]
    ibm = read(d['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).astype(np.float64)
    JP = {n: np.linalg.inv(m.T)[:3, 3] for n, m in zip(jn, ibm)}
    J = {n: i for i, n in enumerate(jn)}
    segs, classes = [], {}
    if all(k in J for k in ('hips', 'spine', 'chest', 'neck', 'head')):
        allj = set(range(nj))
        for sd in ('L', 'R'):
            fa, ha = J[f'forearm.{sd}'], J[f'hand.{sd}']
            classes[f'uarm.{sd}'] = {J['spine'], J['chest'], J['neck'], J[f'shoulder.{sd}'], J[f'upper_arm.{sd}'], fa}
            classes[f'farm.{sd}'] = {J[f'upper_arm.{sd}'], fa, ha}
            hand_tip = JP[f'hand.{sd}'] + 0.7 * (JP[f'hand.{sd}'] - JP[f'forearm.{sd}'])
            segs += [(f'uarm.{sd}', JP[f'shoulder.{sd}'], JP[f'upper_arm.{sd}']),
                     (f'uarm.{sd}', JP[f'upper_arm.{sd}'], JP[f'forearm.{sd}']),
                     (f'farm.{sd}', JP[f'forearm.{sd}'], JP[f'hand.{sd}']), (f'farm.{sd}', JP[f'hand.{sd}'], hand_tip),
                     ('leg', JP['hips'], JP[f'thigh.{sd}']), ('leg', JP[f'thigh.{sd}'], JP[f'shin.{sd}']),
                     ('leg', JP[f'shin.{sd}'], JP[f'foot.{sd}']), ('leg', JP[f'foot.{sd}'], JP[f'foot.{sd}'] + [0, -0.07, 0.06])]
        arm_j = {J[f'{b}.{sd}'] for b in ('upper_arm', 'forearm', 'hand') for sd in 'LR'}
        classes['torso'] = allj - {J[f'{b}.{sd}'] for b in ('forearm', 'hand') for sd in 'LR'}
        classes['leg'] = allj - arm_j
        segs += [('torso', JP['hips'], JP['spine']), ('torso', JP['spine'], JP['chest']),
                 ('torso', JP['chest'], JP['neck']), ('torso', JP['neck'], JP['head']),
                 ('torso', JP['head'], JP['head'] + [0, 0.15, 0])]
    cnames = sorted(classes)
    adjacent = {(a, b) for a in cnames for b in cnames if a == b or {a, b} in (
        {'torso', 'uarm.L'}, {'torso', 'uarm.R'}, {'uarm.L', 'farm.L'}, {'uarm.R', 'farm.R'}, {'torso', 'leg'})}
    src_dom = SJ[np.arange(len(SJ)), np.argmax(SW, 1)]

    SEED_R = {'torso': 0.09, 'leg': 0.06, 'uarm.L': 0.045, 'uarm.R': 0.045, 'farm.L': 0.03, 'farm.R': 0.03}

    def seg_class(Q, edges):
        """Limb class per vertex: seeds lie close to a bone segment; labels then spread along the surface
        (Dijkstra by edge length), so a hand that only hangs near the skirt does not claim the skirt."""
        if not segs:
            return np.zeros(len(Q), int)
        best = np.full(len(Q), np.inf)
        cls = np.zeros(len(Q), int)
        for name, a, b in segs:
            ab = b - a
            t = np.clip(((Q - a) @ ab) / max(ab @ ab, 1e-12), 0, 1)
            dd = np.linalg.norm(Q - (a + t[:, None] * ab), axis=1)
            better = dd < best
            best[better] = dd[better]
            cls[better] = cnames.index(name)
        seed = best < np.array([SEED_R.get(n, 0.05) for n in cnames])[cls]
        from scipy.sparse.csgraph import dijkstra
        ln = np.linalg.norm(Q[edges[:, 0]] - Q[edges[:, 1]], axis=1) + 1e-9
        G = sp.coo_matrix((np.r_[ln, ln], (np.r_[edges[:, 0], edges[:, 1]], np.r_[edges[:, 1], edges[:, 0]])),
                          shape=(len(Q), len(Q))).tocsr()
        _, _, src = dijkstra(G, directed=False, indices=np.nonzero(seed)[0], min_only=True, return_predecessors=True)
        reached = src >= 0
        out = cls.copy()  # unreached pieces keep the nearest-segment class
        out[reached] = cls[src[reached]]
        print('limb classes: seeds %d, reached %.3f' % (seed.sum(), reached.mean()),
              {n: int((out == i).sum()) for i, n in enumerate(cnames)})
        return out

    for pr in prims_a1:
        P = read(pr['attributes']['POSITION']).astype(np.float64) - off
        tri = read(pr['indices']).reshape(-1, 3).astype(np.int64)
        uq, inv = np.unique(np.round(P, 6), axis=0, return_inverse=True)
        inv = inv.ravel()
        e = inv[tri][:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2)
        e = e[e[:, 0] != e[:, 1]]
        cls = seg_class(uq, e)
        Wj = np.zeros((len(uq), nj))
        for ci in np.unique(cls):
            allow = np.ones(nj, bool) if not classes else np.isin(np.arange(nj), list(classes[cnames[ci]]))
            ok = allow[src_dom]
            tree = cKDTree(SP[ok])
            sel = np.nonzero(cls == ci)[0]
            dist, idx = tree.query(uq[sel], k=args.skin_k)
            w = 1 / (dist + 1e-4) ** 2
            w /= w.sum(1, keepdims=True)
            rows = np.repeat(sel, args.skin_k * 4)
            np.add.at(Wj, (rows, SJ[ok][idx].ravel()), (SW[ok][idx] * w[..., None]).ravel())
            Wj[sel] *= allow  # a blended neighbour may still carry a joint the class does not allow
        if classes:  # smooth only between the same or neighbouring limb classes
            e = e[[(cnames[a], cnames[b]) in adjacent for a, b in zip(cls[e[:, 0]], cls[e[:, 1]])]]
        A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])),
                          shape=(len(uq), len(uq))).tocsr()
        deg = np.asarray(A.sum(1)).ravel()
        has = deg > 0
        for _ in range(args.skin_smooth):
            Wn = A @ Wj
            Wj[has] = 0.5 * Wj[has] + 0.5 * Wn[has] / deg[has, None]
        top = np.argsort(-Wj, axis=1)[:, :4]
        tw = np.take_along_axis(Wj, top, 1)
        tw /= tw.sum(1, keepdims=True)
        top[tw <= 0] = 0  # unused slots: joint 0 with weight 0 (glTF validator convention)
        pr['attributes']['POSITION'] = add(P.astype('<f4'), 'POSITION', 34962)
        pr['attributes']['JOINTS_0'] = add(top[inv].astype('u1'), 'JOINTS_0', 34962)
        pr['attributes']['WEIGHTS_0'] = add(tw[inv].astype('<f4'), 'WEIGHTS_0', 34962)
        print('skinned primitive', len(P), 'vertices; dominant joints',
              np.bincount(top[:, 0], minlength=nj).tolist())
    body_node['skin'] = 0
d['meshes'].append(dict(name='A1 projected body', primitives=prims_a1))
body_node['mesh'] = len(d['meshes']) - 1
d['nodes'].append(body_node)
scene['nodes'].append(len(d['nodes']) - 1)
if args.hair:
    hb = glb_texture_body(args.hair)
    jn = [d['nodes'][j].get('name', '') for j in d['skins'][0]['joints']]
    hj = jn.index('head')
    buf.extend(bytes(-len(buf) % 4))
    d['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=len(hb['image'])))
    buf.extend(hb['image'])
    d.setdefault('images', []).append(dict(bufferView=len(d['bufferViews']) - 1, mimeType=hb['mime'], name='A1 hair'))
    d.setdefault('samplers', []).append(dict(magFilter=9729, minFilter=9987))
    d.setdefault('textures', []).append(dict(source=len(d['images']) - 1, sampler=len(d['samplers']) - 1))
    d['materials'].append(dict(name='A1 hair', doubleSided=True, extensions=dict(KHR_materials_unlit={}),
                               pbrMetallicRoughness=dict(baseColorTexture=dict(index=len(d['textures']) - 1),
                                                         metallicFactor=0, roughnessFactor=1)))
    if skull_moved:
        # --head-dz: A1 hair that the old face hid (behind its front surface) but that is in front of the moved face
        # moves back with it (a lock under the chin). Face front = highest skull z per 4 mm cell in x, y, carried
        # three cells (12 mm) down below the jaw.
        hq = hb['pos'] - np.array([args.dx, 0, args.dz])
        cell = lambda Q: np.floor(Q[:, :2] / 0.004).astype(np.int64)
        lo = min(cell(K).min() for pair in skull_moved for K in pair) - 1
        shape = max(cell(K).max() for pair in skull_moved for K in pair) - lo + 2
        fronts = []
        for k in range(2):
            K = np.concatenate([pair[k] for pair in skull_moved])
            c = cell(K) - lo
            grid = np.full((shape, shape), -np.inf)
            np.maximum.at(grid, (c[:, 0], c[:, 1]), K[:, 2])
            for _ in range(3):
                down = np.isinf(grid[:, :-1]) & ~np.isinf(grid[:, 1:])
                grid[:, :-1][down] = grid[:, 1:][down]
            fronts.append(grid)
        c = cell(hq) - lo
        ok = (c >= 0).all(1) & (c < shape).all(1)
        f0 = np.full(len(hq), -np.inf)
        f1 = np.full(len(hq), np.inf)
        f0[ok], f1[ok] = fronts[0][c[ok, 0], c[ok, 1]], fronts[1][c[ok, 0], c[ok, 1]]
        carry = ok & (hq[:, 2] > f1) & (hq[:, 2] <= f0 + 0.001)
        hb['pos'] = hb['pos'].copy()
        hb['pos'][carry, 2] += args.head_dz
        print('A1 hair vertices carried back with the face', int(carry.sum()))
    nv = len(hb['pos'])
    hp = dict(attributes=dict(POSITION=add((hb['pos'] - np.array([args.dx, 0, args.dz], '<f4')).astype('<f4'), 'POSITION', 34962),
                              NORMAL=add(hb['nrm'], 'NORMAL', 34962), TEXCOORD_0=add(hb['uv'], 'TEXCOORD_0', 34962),
                              JOINTS_0=add(np.tile(np.array([hj, 0, 0, 0], 'u1'), (nv, 1)), 'JOINTS_0', 34962),
                              WEIGHTS_0=add(np.tile(np.array([1, 0, 0, 0], '<f4'), (nv, 1)), 'WEIGHTS_0', 34962)),
              indices=add(hb['idx'], 'indices', 34963), material=len(d['materials']) - 1)
    d['meshes'].append(dict(name='A1 hair', primitives=[hp]))
    d['nodes'].append(dict(name='A1 hair', mesh=len(d['meshes']) - 1, skin=0))
    print('A1 hair', len(hb['idx']) // 3, 'faces on joint', hj)
    scene['nodes'].append(len(d['nodes']) - 1)
    # The v30 cranium (and the v30 scalp cap, when kept as an under-layer) is a little fuller than the A1 scalp in
    # places, so it pokes through the hair. Look from the head centre: where hair lies within --hair-clearance-deg
    # of a vertex, the vertex must stay --hair-clearance inside the nearest (inner) hair surface. Only the back and
    # top of the head (behind the centre, above the ears).
    if args.hair_clearance > 0:
        c = np.array([-args.dx, 0.905, -0.03 - args.dz])  # hair.py's head centre (0, .905, -.03), in bind space
        hq = hb['pos'] - np.array([args.dx, 0, args.dz])
        hq = np.r_[hq, hq[hb['idx'].reshape(-1, 3)].mean(1)] - c
        rq = np.linalg.norm(hq, axis=1)
        tree = cKDTree(hq / rq[:, None])
        for node in d['nodes']:
            if 'mesh' not in node or d['meshes'][node['mesh']]['name'] not in ('Sculpted skull and jaw',
                                                                               'Rounded scalp hair.001'):
                continue
            for p in d['meshes'][node['mesh']]['primitives']:
                P = read(p['attributes']['POSITION']).copy()
                v = P - c
                r = np.linalg.norm(v, axis=1)
                back = (v[:, 2] < 0) & (P[:, 1] > 0.86)
                hits = tree.query_ball_point(v[back] / r[back, None], 2 * np.sin(np.radians(args.hair_clearance_deg / 2)))
                inner = np.array([rq[h].min() if h else np.inf for h in hits])
                lim = inner - args.hair_clearance
                idx = np.nonzero(back)[0][r[back] > lim]
                P[idx] = c + v[idx] / r[idx, None] * lim[r[back] > lim][:, None]
                p['attributes']['POSITION'] = add(P.astype('<f4'), 'POSITION', 34962)
                print(d['meshes'][node['mesh']]['name'], 'vertices pulled inside the hair', len(idx), 'max %.4f' % (r[idx] - np.linalg.norm(P[idx] - c, axis=1)).max()
                      if len(idx) else '')

# 3. prune everything the kept nodes no longer reference
def remap_list(items, used):
    used = sorted(used)
    return [items[i] for i in used], {o: n for n, o in enumerate(used)}


reach, stack = set(), list(scene['nodes'])
while stack:
    i = stack.pop()
    if i not in reach:
        reach.add(i)
        stack.extend(d['nodes'][i].get('children', []))
d['nodes'], nm = remap_list(d['nodes'], reach | joints)
scene['nodes'] = [nm[i] for i in scene['nodes']]
for n in d['nodes']:
    if 'children' in n:
        n['children'] = [nm[c] for c in n['children']]
for sk in d.get('skins', []):
    sk['joints'] = [nm[j] for j in sk['joints']]
    if 'skeleton' in sk:
        sk['skeleton'] = nm[sk['skeleton']]
for an in d.get('animations', []):
    an['channels'] = [c for c in an['channels'] if c['target'].get('node') in nm]
    for c in an['channels']:
        c['target']['node'] = nm[c['target']['node']]


d['meshes'], mm = remap_list(d['meshes'], {n['mesh'] for n in d['nodes'] if 'mesh' in n})
for n in d['nodes']:
    if 'mesh' in n:
        n['mesh'] = mm[n['mesh']]
prims = [p for me in d['meshes'] for p in me['primitives']]
d['materials'], matm = remap_list(d['materials'], {p['material'] for p in prims if 'material' in p})
for p in prims:
    if 'material' in p:
        p['material'] = matm[p['material']]


def tex_refs(o, fn):
    """Apply fn to every textureInfo index (objects stored under keys ending in 'Texture')."""
    if isinstance(o, dict):
        for k, v in o.items():
            if k.endswith('Texture') and isinstance(v, dict) and 'index' in v:
                v['index'] = fn(v['index'])
            tex_refs(v, fn)
    elif isinstance(o, list):
        for v in o:
            tex_refs(v, fn)


used_tex = set()
tex_refs(d['materials'], lambda i: used_tex.add(i) or i)
if 'textures' in d:
    d['textures'], tm = remap_list(d['textures'], used_tex)
    tex_refs(d['materials'], lambda i: tm[i])
    d['images'], im_ = remap_list(d.get('images', []), {t['source'] for t in d['textures']})
    for t in d['textures']:
        t['source'] = im_[t['source']]
acc_used = set()
for p in prims:
    acc_used |= set(p['attributes'].values())
    if 'indices' in p:
        acc_used.add(p['indices'])
    for t in p.get('targets', []):
        acc_used |= set(t.values())
for sk in d.get('skins', []):
    if 'inverseBindMatrices' in sk:
        acc_used.add(sk['inverseBindMatrices'])
for an in d.get('animations', []):
    for sm in an['samplers']:
        acc_used |= {sm['input'], sm['output']}
d['accessors'], am = remap_list(d['accessors'], acc_used)
for p in prims:
    p['attributes'] = {k: am[v] for k, v in p['attributes'].items()}
    if 'indices' in p:
        p['indices'] = am[p['indices']]
    if 'targets' in p:
        p['targets'] = [{k: am[v] for k, v in t.items()} for t in p['targets']]
for sk in d.get('skins', []):
    if 'inverseBindMatrices' in sk:
        sk['inverseBindMatrices'] = am[sk['inverseBindMatrices']]
for an in d.get('animations', []):
    for sm in an['samplers']:
        sm['input'], sm['output'] = am[sm['input']], am[sm['output']]
used = sorted({a['bufferView'] for a in d['accessors'] if 'bufferView' in a} |
              {im['bufferView'] for im in d.get('images', []) if 'bufferView' in im})
out = bytearray()
remap = {}
for i in used:
    v = d['bufferViews'][i]
    out.extend(bytes(-len(out) % 4))
    chunk = buf[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    v['byteOffset'] = len(out)
    out.extend(chunk)
    remap[i] = len(remap)
d['bufferViews'] = [d['bufferViews'][i] for i in used]
for a in d['accessors']:
    if 'bufferView' in a:
        a['bufferView'] = remap[a['bufferView']]
for im in d.get('images', []):
    if 'bufferView' in im:
        im['bufferView'] = remap[im['bufferView']]
d['buffers'] = [dict(byteLength=len(out))]
d['asset']['generator'] = 'Kurumi A2 hybrid (v30 head + A1 projected body)'
js = json.dumps(d, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
out.extend(bytes(-len(out) % 4))
with open(args.out, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    f.write(struct.pack('<II', len(out), 0x004E4942) + bytes(out))
print(args.out, 'A1 faces', d['accessors'][prim['indices']]['count'] // 3)
