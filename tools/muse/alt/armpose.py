"""A18: swing both arms back about the shoulder so the hands sit where the side view of the turnaround has them.

Usage: python armpose.py turnaround.png v30.glb fit.glb v30_out.glb fit_out.glb [--angle DEG] [--weights hybrid.glb]
       [--wdist 0.015] [--smooth 10] [--dx -0.0028] [--dz -0.044] [--report r.json]

Hunyuan3D-2mv put the hands about 2.6 cm in front of where the side view shows them (the v30 hands, placed by
hybrid.py, are in the same place). Silhouette fitting (fit.py) cannot see it, because in the side view the hand lies
inside the skirt outline.
The projection then paints the reference hand onto the skirt behind the generated hand, and the side view paints
skirt onto the generated fingers: the white fragments and dark-streaked fingers at 45 deg and from the side.

- Frames: the v30 file is in its own frame; hybrid.py moves the whole rig by (--dx, 0, --dz) onto the body, and the
  hybrid stores the body in the rig's bind frame. fit.glb and the turnaround registration are in the body frame.
  Everything measured or moved on the body side is converted with that offset (a first version left it out and
  swung 16.4 deg instead of 6.1: the hands went past the reference by as much as they had been in front of it).
- Target: the side view's hand pixels (warm, bright, around where the v30 left hand projects, same rows) give the
  hand's depth z_ref (refviews registration). The far (right) hand is hidden in the side view and gets the same swing.
- Swing: a rotation about the world X axis through each upper_arm joint, by the angle that moves the v30 left palm's
  centroid to z_ref (--angle overrides it, in degrees; positive swings the hands back). The hands stay at the same
  x, so the front and back views are unchanged; they move less than 2 mm in y.
- v30: the upper_arm.L/R rest rotation, the inverse bind matrices of upper_arm, forearm and hand, the vertices,
  normals and morph deltas of every skinned mesh (linear blend: weight on those joints) and the upper_arm rotation keys of every
  animation (same local offset) change, so the skeleton, the meshes and the clips stay consistent.
- fit.glb: the same swing, blended by each vertex's arm weight and smoothed over the mesh. With --weights the weight
  comes from the nearest vertex of a skinned hybrid body (hybrid.py's limb classes keep the skirt next to a hand
  off the hand; vertices more than --wdist from that body, such as the twin tails, stay); without it, from the
  nearest vertex of the v30 body meshes, which also swings hair and skirt that lie next to an arm. Then run the body chain (reproject, bake, hybrid, headcolor,
  neck, springs, hands.py) on fit_out.glb with v30_out.glb in place of the v30 file.
"""
import argparse
import json
import struct

import numpy as np
import scipy.sparse as sp
import trimesh
from scipy.spatial import cKDTree

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('v30')
ap.add_argument('fit')
ap.add_argument('v30_out')
ap.add_argument('fit_out')
ap.add_argument('--angle', type=float, default=None, help='swing in degrees (positive: hands back); default: measured')
ap.add_argument('--smooth', type=int, default=10, help='arm-weight smoothing passes over fit.glb')
ap.add_argument('--palm', default='Tapered palm', help='v30 left hand mesh (target of the side-view measurement)')
ap.add_argument('--weights', help='skinned hybrid GLB (e.g. run.sh step 15 A15) whose "A1 projected body" arm weights '
                                  'fit.glb copies; default: nearest v30 body vertex')
ap.add_argument('--wdist', type=float, default=0.015, help='--weights: fit.glb vertices farther than this from that '
                                                          'body (hair, carved parts) do not move')
ap.add_argument('--dx', type=float, default=-0.0028, help='hybrid.py --dx (the v30 rig sits this far off the body)')
ap.add_argument('--dz', type=float, default=-0.044, help='hybrid.py --dz')
ap.add_argument('--report')
args = ap.parse_args()
OFF = np.array([args.dx, 0, args.dz])  # v30 frame -> body (fit.glb, turnaround) frame, as hybrid.py places the rig

HEAD = {'Curved crimson eye', 'Sculpted skull and jaw', 'Outer ear', 'Articulated eyelids', 'Rounded scalp hair.001',
        'Forelock 00', 'Tail 00', 'Contoured velvet headpiece.001', 'geometry_0'}

raw = open(args.v30, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
bl = struct.unpack('<I', raw[20 + jl:24 + jl])[0]
buf = bytearray(raw[28 + jl:28 + jl + bl])


def view(i):
    """(dtype, ncomp, byte offset, stride) of accessor i."""
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']])
    nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    return dt, nc, bv.get('byteOffset', 0) + a.get('byteOffset', 0), bv.get('byteStride', 0) or dt.itemsize * nc


def read(i):
    a = d['accessors'][i]
    dt, nc, off, stride = view(i)
    x = np.array(np.lib.stride_tricks.as_strided(np.frombuffer(bytes(buf), dt, offset=off), (a['count'], nc),
                                                 (stride, dt.itemsize))).astype(np.float64)
    if a.get('normalized'):
        x /= {5121: 255, 5123: 65535}[a['componentType']]
    return x


def write(i, x):
    """Overwrite float accessor i in place (same count and layout)."""
    a = d['accessors'][i]
    dt, nc, off, stride = view(i)
    assert dt == np.dtype('<f4')
    x = np.asarray(x, '<f4').reshape(a['count'], nc)
    for r in range(a['count']):
        buf[off + r * stride:off + r * stride + nc * 4] = x[r].tobytes()
    if 'min' in a:
        a['min'], a['max'] = x.min(0).tolist(), x.max(0).tolist()


def qmat(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def matq(m):
    w = np.sqrt(max(0.0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2
    x = np.sqrt(max(0.0, 1 + m[0, 0] - m[1, 1] - m[2, 2])) / 2
    y = np.sqrt(max(0.0, 1 - m[0, 0] + m[1, 1] - m[2, 2])) / 2
    z = np.sqrt(max(0.0, 1 - m[0, 0] - m[1, 1] + m[2, 2])) / 2
    x = np.copysign(x, m[2, 1] - m[1, 2])
    y = np.copysign(y, m[0, 2] - m[2, 0])
    z = np.copysign(z, m[1, 0] - m[0, 1])
    q = np.array([x, y, z, w])
    return q / np.linalg.norm(q)


parent = {c: i for i, n in enumerate(d['nodes']) for c in n.get('children', [])}


def local(i):
    n = d['nodes'][i]
    if 'matrix' in n:
        return np.array(n['matrix']).reshape(4, 4).T
    m = np.eye(4)
    m[:3, :3] = qmat(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1]))
    m[:3, 3] = n.get('translation', [0, 0, 0])
    return m


def world(i):
    m = local(i)
    while i in parent:
        i = parent[i]
        m = local(i) @ m
    return m


skin = d['skins'][0]
jidx = {d['nodes'][j]['name']: j for j in skin['joints']}
jorder = [d['nodes'][j]['name'] for j in skin['joints']]
ibm = read(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)


def subtree(i):
    out = [i]
    for c in d['nodes'][i].get('children', []):
        out += subtree(c)
    return out


def rot_x(deg):
    a = np.radians(deg)
    return np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])


def swing(P, pivot, deg):
    return (P - pivot) @ rot_x(deg).T + pivot


# 1. measure: depth of the left hand in the side view
ref, views = refviews.load(args.ref)
fitm = trimesh.load(args.fit, force='mesh', process=False)
fx = refviews.feet_x(views, 'side', fitm.vertices)
palm = [m for m in d['meshes'] if m['name'] == args.palm][0]
PP = np.concatenate([read(p['attributes']['POSITION']) for p in palm['primitives']])
px, py, _ = refviews.to_px(views, 'side', PP + OFF, fx)
lum, warm = ref.mean(2), ref[..., 0] - ref[..., 2]
y0, y1 = int(py.min()), int(py.max()) + 1
x0, x1 = int(px.min()) - 80, int(px.max()) + 80
ys, xs = np.nonzero((lum[y0:y1, x0:x1] > 0.55) & (warm[y0:y1, x0:x1] > 0.04))
s = views['side']['bot'] - views['side']['top']
hand_px = float(np.median(xs + x0))
z_ref = -((hand_px - views['side']['cx']) / s + fx)  # inverse of refviews.to_px for the side view (x = -z)
z_ref_v30 = z_ref - OFF[2]  # the same depth in the v30 frame, where the swing is solved
pivot = {k: np.linalg.inv(ibm[jorder.index('upper_arm.' + k)])[:3, 3] for k in 'LR'}
c = PP.mean(0)
if args.angle is None:
    grid = np.linspace(-45, 45, 9001)
    zs = np.array([swing(c[None], pivot['L'], a)[0, 2] for a in grid])
    angle = float(grid[np.argmin(np.abs(zs - z_ref_v30))])
else:
    angle = args.angle
deg = angle  # rot_x by a positive angle turns -y (down) towards -z (back)
rep = dict(side_hand_px=hand_px, side_hand_pixels=int(len(xs)), z_ref=float(z_ref), offset=OFF.tolist(),
           palm_centroid=(c + OFF).tolist(), angle_deg=angle, palm_after=(swing(c[None], pivot['L'], deg)[0] + OFF).tolist())
print('side view hand at px %.1f (%d px) -> z %.4f; v30 palm centroid z %.4f (body frame); swing %.2f deg' %
      (hand_px, len(xs), z_ref, c[2] + OFF[2], angle))

# weight sources for fit.glb: v30 body vertices (not head, hair or bonnet) in the rest pose, before the swing
srcP, srcW = [], {k: [] for k in 'LR'}
for nd in d['nodes']:
    if 'mesh' not in nd or 'skin' not in nd or d['meshes'][nd['mesh']]['name'] in HEAD:
        continue
    for p in d['meshes'][nd['mesh']]['primitives']:
        J = read(p['attributes']['JOINTS_0']).astype(int)
        Wt = read(p['attributes']['WEIGHTS_0'])
        srcP.append(read(p['attributes']['POSITION']))
        for k in 'LR':
            srcW[k].append((Wt * np.isin(J, [jorder.index(d['nodes'][j]['name'])
                                             for j in subtree(jidx['upper_arm.' + k]) if j in skin['joints']])).sum(1))

# 2. v30: skeleton, inverse bind matrices, skinned meshes, animation keys
moved = {}
for k in 'LR':
    ua = jidx['upper_arm.' + k]
    sub = [j for j in subtree(ua) if j in skin['joints']]
    moved[k] = sub
    W = world(ua)
    assert np.allclose(W[:3, 3], pivot[k], atol=1e-4), 'bind pose differs from the rest pose'
    Rp = world(parent[ua])[:3, :3]
    Rp /= np.linalg.norm(Rp, axis=0)
    off = Rp.T @ rot_x(deg) @ Rp  # the same swing as a local offset in the parent frame
    n = d['nodes'][ua]
    n['rotation'] = matq(off @ qmat(n.get('rotation', [0, 0, 0, 1]))).tolist()
    T = np.eye(4)
    T[:3, :3] = rot_x(deg)
    T[:3, 3] = pivot[k] - rot_x(deg) @ pivot[k]
    for j in sub:
        r = jorder.index(d['nodes'][j]['name'])
        ibm[r] = ibm[r] @ np.linalg.inv(T)
    for an in d.get('animations', []):
        for ch in an['channels']:
            if ch['target']['node'] == ua and ch['target']['path'] == 'rotation':
                smp = an['samplers'][ch['sampler']]
                q = read(smp['output'])
                write(smp['output'], [matq(off @ qmat(x)) for x in q])
write(skin['inverseBindMatrices'], ibm.transpose(0, 2, 1).reshape(-1, 16))
sub_rows = {k: [jorder.index(d['nodes'][j]['name']) for j in moved[k]] for k in 'LR'}
nmoved = 0
for nd in d['nodes']:
    if 'mesh' not in nd or 'skin' not in nd:
        continue
    for p in d['meshes'][nd['mesh']]['primitives']:
        P = read(p['attributes']['POSITION'])
        J = read(p['attributes']['JOINTS_0']).astype(int)
        Wt = read(p['attributes']['WEIGHTS_0'])
        Pn, Nn = P.copy(), read(p['attributes']['NORMAL']) if 'NORMAL' in p['attributes'] else None
        for k in 'LR':
            w = (Wt * np.isin(J, sub_rows[k])).sum(1)
            if not (w > 0).any():
                continue
            Pn += w[:, None] * (swing(P, pivot[k], deg) - P)
            for t in p.get('targets', []):  # morph deltas live in the bind frame: rotate them with the vertex
                for key in [x for x in ('POSITION', 'NORMAL') if x in t]:
                    D = read(t[key])
                    write(t[key], D + w[:, None] * (D @ rot_x(deg).T - D))
            if Nn is not None:
                Nn += w[:, None] * (Nn @ rot_x(deg).T - Nn)
            nmoved += int((w > 0).sum())
        if (Pn != P).any():
            write(p['attributes']['POSITION'], Pn)
            if Nn is not None:
                write(p['attributes']['NORMAL'], Nn / np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-12))
rep['v30_vertices_moved'] = nmoved
js = json.dumps(d, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
with open(args.v30_out, 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    fh.write(struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))

# 3. fit.glb: the same swing, weighted by the arm weight of the nearest v30 body vertex
srcP = np.concatenate(srcP) + OFF
V = fitm.vertices.copy()
if args.weights:
    # arm weights of the hybrid's body (hybrid.py limb classes keep the skirt off the hands), by nearest vertex
    rw = open(args.weights, 'rb').read()
    wl = struct.unpack('<I', rw[12:16])[0]
    dw = json.loads(rw[20:20 + wl])
    bw = rw[28 + wl:]

    def readw(i):
        a = dw['accessors'][i]
        bv = dw['bufferViews'][a['bufferView']]
        dt = np.dtype({5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']])
        nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        return np.frombuffer(bw, dt, a['count'] * nc, bv.get('byteOffset', 0) + a.get('byteOffset', 0)
                             ).reshape(-1, nc).astype(np.float64)

    wn = [dw['nodes'][j]['name'] for j in dw['skins'][0]['joints']]
    pr = [m for m in dw['meshes'] if m['name'] == 'A1 projected body'][0]['primitives'][0]
    srcP = readw(pr['attributes']['POSITION']) + OFF  # hybrid.py stores the body in the rig's bind frame
    J = readw(pr['attributes']['JOINTS_0']).astype(int)
    Wt = readw(pr['attributes']['WEIGHTS_0'])
    srcW = {k: [(Wt * np.isin(J, [wn.index(b + '.' + k) for b in ('upper_arm', 'forearm', 'hand')])).sum(1)]
            for k in 'LR'}
dist, nn = cKDTree(srcP).query(V)
F = fitm.faces
A = sp.coo_matrix((np.ones(len(F) * 6), (np.r_[F[:, 0], F[:, 1], F[:, 2], F[:, 1], F[:, 2], F[:, 0]],
                                         np.r_[F[:, 1], F[:, 2], F[:, 0], F[:, 0], F[:, 1], F[:, 2]])),
                  shape=(len(V), len(V))).tocsr()
A.data[:] = 1
A = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
Vn = V.copy()
for k in 'LR':
    w = np.concatenate(srcW[k])[nn]
    if args.weights:
        w[dist > args.wdist] = 0
    for _ in range(args.smooth):
        w = 0.5 * w + 0.5 * (A @ w)
    Vn += w[:, None] * (swing(V, pivot[k] + OFF, deg) - V)
    rep['fit_vertices_' + k] = int((w > 0.01).sum())
move = np.linalg.norm(Vn - V, axis=1)
rep['fit_max_move'] = float(move.max())
fitm.vertices = Vn
fitm.export(args.fit_out)
print('fit.glb: %d + %d arm vertices, max move %.4f' % (rep['fit_vertices_L'], rep['fit_vertices_R'], move.max()))
if args.report:
    json.dump(rep, open(args.report, 'w'), indent=1)
