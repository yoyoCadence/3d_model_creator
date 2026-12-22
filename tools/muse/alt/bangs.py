"""A47: the hair in front and beside the face as clumps traced from the drawing. They replace the strands of the v30 head
('Forelock 00') and the locks of A28.

Usage: python bangs.py turnaround.png in.glb out.glb [--spec bangs.json] [--changes bangs_a48.json] [--atlas a.png] [--trace t.png] [--rigid]

Every clump is traced in the front view: a line with a half width. The depth comes from an envelope around the forehead.
The head in the drawn side view is turned towards the viewer by about 20 degrees (`turn`): the far lock, which seems to
hang in front of the mouth there, is the one beside the other cheek. So the side view is read at that angle, and the locks
hang beside the face on both sides. The picture of a clump comes from the front view and, on her left, from the side view.
The chains LockLB/LF/RB/RF of dangle.py stay and move to the new locks.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline, PchipInterpolator
from skimage.color import rgb2lab

import refviews
from glbedit import Glb, linear
from rings import quads

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('bangs.json')))
ap.add_argument('--atlas')
ap.add_argument('--trace')
ap.add_argument('--rigid', action='store_true', help='everything on the head bone, to measure the swing against')
ap.add_argument('--name', default='A47 front hair')
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--changes', help='{clump: {key: value}} on top of the spec')
args = ap.parse_args()
spec = json.load(open(args.spec))
for name, change in (json.load(open(args.changes)) if args.changes else {}).items():
    next(c for c in spec['clumps'] if c['name'] == name).update(change)
ref, loaded = refviews.load(args.ref)
g = Glb(args.src)
off = np.array([args.dx, 0, args.dz])
body = np.array(g.view(g.mesh('A1 projected body')['primitives'][0]['attributes']['POSITION']), float) + off
fx = {k: refviews.feet_x(loaded, k, body) for k in ('front', 'side')}
views = refviews.edges(loaded)
fv, sv = views['front'], views['side']
S, Ss = fv['bot'] - fv['top'], sv['bot'] - sv['top']
psi = np.radians(spec['turn'])
# the drawn side view of the head as a view of its own: column = shift + cos * column in a true side view + sin * (x - at)
refviews.YAW['head'] = 90 - spec['turn']
for v in (loaded, views):
    v['head'] = dict(v['side'])
at_x = (spec['at'] - fv['cx']) / S + fx['front']
fx['head'] = at_x * np.sin(psi) + np.cos(psi) * (fx['side'] - (sv['cx'] / Ss)) + (sv['cx'] - spec['shift']) / Ss
SEG, TW = 12, 64  # faces and texels around a clump


def by_row(table):
    t = np.array(table, float)
    f = CubicSpline(t[:, 0], t[:, 1], bc_type='natural') if len(t) > 4 else PchipInterpolator(t[:, 0], t[:, 1])
    return lambda y: f(np.clip(y, t[0, 0], t[-1, 0]))


front, bulge = by_row(spec['front']), by_row(spec['bulge'])


def envelope(x, y):
    return front(y) + bulge(y) * (x - spec['at']) ** 2


def outward(x, y):
    """(x, row, column), unit"""
    d = 0.5
    n = np.stack([(envelope(x + d, y) - envelope(x - d, y)) / (2 * d), (envelope(x, y + d) - envelope(x, y - d)) / (2 * d), -np.ones_like(x)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def model(Q):
    """(front column, row, column in a true side view) -> model frame"""
    return np.stack([(Q[..., 0] - fv['cx']) / S + fx['front'], (fv['bot'] - Q[..., 1]) / S, -((Q[..., 2] - sv['cx']) / Ss + fx['side'])], -1)


def shape(c, step=3.0):
    """rings of a clump: across it lies along the envelope and is as wide as traced in the front view"""
    P = np.array([p[:3] for p in c['path']], float)
    t = np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T) ** 0.75)]
    line, wide = CubicSpline(t, P[:, :2], bc_type='natural'), PchipInterpolator(t, P[:, 2])
    fine = np.linspace(0, t[-1], 600)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(line(fine), axis=0).T))]
    n = int(round(s[-1] / step)) + 1
    u = np.interp(np.linspace(0, s[-1], n), s, fine)
    xy, r = line(u), wide(u)
    env = envelope(P[:, 0], P[:, 1])
    leave = PchipInterpolator(t, [p[3] - e if len(p) > 3 else 0 for p, e in zip(c['path'], env)])(u)
    flat = c.get('flat')  # beside the head: faces sideways, the half width is that of the side view
    N = np.tile(np.array([np.sign(P[0, 0] - spec['at']) * 0.97, 0, -0.24]), (n, 1)) if flat else outward(xy[:, 0], xy[:, 1])
    C = np.c_[xy, envelope(xy[:, 0], xy[:, 1]) + leave] + N * c['up']
    T = np.gradient(C, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    N -= (N * T).sum(1, keepdims=True) * T
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    B = np.cross(T, N)
    t2 = np.gradient(C[:, :2], axis=0)
    t2 /= np.linalg.norm(t2, axis=1, keepdims=True)
    seen = np.abs(B[:, 0] * t2[:, 1] - B[:, 1] * t2[:, 0])
    a = r if flat else r / np.maximum(seen, 0.5)
    b = np.minimum(r * spec['thick'], 2.4)
    th = np.arange(SEG) * 2 * np.pi / SEG
    return C[:, None] + (a[:, None] * np.sin(th))[..., None] * B[:, None] + (b[:, None] * np.cos(th))[..., None] * N[:, None]


rings = [shape(c) for c in spec['clumps']]
if args.trace:  # the traced clumps over the front view, and over the side view at the angle of the head
    z = 8
    canvas = Image.fromarray((np.clip(ref, 0, 1) * 255).astype(np.uint8))
    out = Image.new('RGB', (2 * 140 * z, 160 * z))
    for i, (x0, k) in enumerate(((279, 'front'), (860, 'head'))):
        im = canvas.crop((x0, 25, x0 + 140, 185)).resize((140 * z, 160 * z), Image.LANCZOS).point(lambda v: min(255, int(v * 1.6)))
        dr = ImageDraw.Draw(im)
        for j, R in enumerate(rings):
            px, py, _ = refviews.to_px(views, k, model(R).reshape(-1, 3), fx[k])
            Q = np.stack([px - x0, py - 25], -1).reshape(*R.shape[:2], 2) * z
            c = Q.mean(1)
            T = np.gradient(c, axis=0)
            n = np.stack([-T[:, 1], T[:, 0]], -1) / np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-6)
            d = ((Q - c[:, None]) * n[:, None]).sum(-1)
            col = [(255, 60, 60), (60, 255, 60), (80, 160, 255), (255, 220, 0), (255, 0, 255), (0, 255, 255)][j % 6]
            for side in (d.max(1), d.min(1)):
                dr.line([tuple(p) for p in c + n * side[:, None]], fill=col, width=2)
        out.paste(im, (i * 140 * z, 0))
    out.save(args.trace)

meshes = []
for R in rings:
    M = model(R)
    grid = np.concatenate([M, M[:, :1]], 1)
    f = quads(len(M), SEG)
    m = trimesh.Trimesh(grid.reshape(-1, 3), f, process=False)
    if (m.face_normals * (m.triangles_center - np.repeat(M.mean(1), 2 * SEG, 0)[:len(f)])).sum() < 0:
        m = trimesh.Trimesh(grid.reshape(-1, 3), f[:, ::-1], process=False)
    meshes.append(m)

# --- pictures ------------------------------------------------------------------------------------------------------------
gone = spec['gone']
others = [trimesh.Trimesh(np.array(g.view(p['attributes']['POSITION']), float) + off, np.array(g.view(p['indices'])).reshape(-1, 3).astype(int), process=False)
          for m in g.d['meshes'] if m['name'] not in gone for p in m['primitives']]
up = 4
H, Wd = ref.shape[:2]
big = np.asarray(Image.fromarray((np.clip(ref, 0, 1) * 255).astype(np.uint8)).resize((Wd * up, H * up), Image.LANCZOS)).astype(float) / 255
lab = rgb2lab(big[:200 * up])
hair = (lab[..., 0] < 47) & (np.hypot(lab[..., 1], lab[..., 2]) < 14)  # not the ground, the skin, the red ribbons
hair = ndi.binary_erosion(hair, iterations=3)
zb = {k: ndi.minimum_filter(refviews.zbuffer(loaded, k, fx[k], others + meshes, (H, Wd)), 3) for k in ('front', 'head')}


def picture(M, m, use):
    """h x TW texels of a clump, and where a view shows them"""
    h = int(np.clip(round(np.linalg.norm(np.diff(M.mean(1), axis=0), axis=1).sum() * S * 2.5), 16, 900))
    grid = np.concatenate([M, M[:, :1]], 1)
    N = np.array(m.vertex_normals).reshape(grid.shape)
    N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
    ij = np.meshgrid((np.arange(h) + 0.5) / h * (len(M) - 1), (np.arange(TW) + 0.5) / TW * SEG, indexing='ij')
    P, N = (np.stack([ndi.map_coordinates(x[..., k], ij, order=1) for k in range(3)], -1).reshape(-1, 3) for x in (grid, N))
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    col, wt = np.zeros((h * TW, 3)), np.zeros(h * TW)
    for k in use:
        px, py, z = refviews.to_px(views, k, P, fx[k])
        z_ = zb[k][np.clip((py * 2).astype(int), 0, 2 * H - 1), np.clip((px * 2).astype(int), 0, 2 * Wd - 1)]
        face = N @ refviews.toward(k)
        at = [py * up - 0.5, px * up - 0.5]
        ok = (face > 0.2) & (z > z_ - 0.0035) & (ndi.map_coordinates(hair.astype(float), at, order=1) > 0.5)
        w = np.where(ok, np.clip(face, 0, 1) ** 12, 0)
        col += np.stack([ndi.map_coordinates(big[..., c], at, order=1) for c in range(3)], -1) * w[:, None]
        wt += w
    known = wt > 1e-9
    col[known] /= wt[known, None]
    return col.reshape(h, TW, 3), known.reshape(h, TW)


def fill(col, known):
    """gaps: the same row, turned round at the edge of what is seen; rows with little to see: the rows above and below"""
    h = len(col)
    known = ndi.binary_erosion(ndi.binary_opening(known, np.ones((3, 3))), np.ones((3, 3)), border_value=1)
    few = known.sum(1) < 5
    if few.all():
        return None
    out = col.copy()
    x = np.arange(TW)
    for i in np.nonzero(~few)[0]:
        k = known[i]
        if k.all():
            continue
        s = np.nonzero(k)[0]
        d = (x[:, None] - s[None] + TW // 2) % TW - TW // 2
        j = np.abs(d).argmin(1)
        e, dist = s[j], d[x, j]
        back = (e - dist) % TW
        out[i] = np.where(k[:, None], col[i], np.where(k[back][:, None], col[i][back], col[i][e]))
    good = np.nonzero(~few)[0]
    a = np.arange(h)
    lo = good[np.clip(np.searchsorted(good, a, 'right') - 1, 0, len(good) - 1)]
    hi = good[np.clip(np.searchsorted(good, a), 0, len(good) - 1)]
    f = np.where(hi > lo, (a - lo) / np.maximum(hi - lo, 1), 0)[:, None, None]
    out = np.where(few[:, None, None], out[lo] * (1 - f) + out[hi] * f, out)
    # hair runs along the clump: smooth that way, a little where the drawing is seen and a lot where it is made up
    ring = np.concatenate([out] * 3, 1)
    near, far = (ndi.gaussian_filter(ring, q, mode='nearest')[:, TW:2 * TW] for q in ((1.5, 0, 0), (22, 0.5, 0)))
    w = ndi.gaussian_filter(np.concatenate([(~known).astype(float)] * 3, 1), (6, 1.2), mode='nearest')[:, TW:2 * TW, None]
    w = np.clip(1.6 * w, 0, 1)
    return near * (1 - w) + far * w


tiles = []
for c, m in zip(spec['clumps'], meshes):
    M = np.array(m.vertices).reshape(-1, SEG + 1, 3)[:, :-1]
    col, known = picture(M, m, ('front', 'head') if c['path'][-1][0] > spec['at'] + 10 else ('front',))
    tiles.append(fill(col, known))
    print('%-11s %3d rings %4d texels, seen %.2f' % (c['name'], len(M), len(col), known.mean()))
at = {c['name']: i for i, c in enumerate(spec['clumps'])}
for i, c in enumerate(spec['clumps']):  # hardly seen in any view: the picture of another clump
    if 'like' in c:
        t = tiles[at[c['like']]]
        n = len(tiles[i]) if tiles[i] is not None else len(t)
        tiles[i] = ndi.zoom(t, (n / len(t), 1, 1), order=1)[:, ::-1]
mean = np.concatenate([t.reshape(-1, 3) for t in tiles if t is not None]).mean(0)
tiles = [np.full((16, TW, 3), mean) if t is None else t for t in tiles]
AH = max(len(t) for t in tiles) + 4
AH += -AH % 16
AW = len(tiles) * (TW + 4)
atlas = np.tile(mean, (AH, AW, 1))
UV = []
for i, (m, t) in enumerate(zip(meshes, tiles)):
    x0 = i * (TW + 4) + 2
    pad = np.pad(np.concatenate([t[:, -2:], t, t[:, :2]], 1), ((2, 2), (0, 0), (0, 0)), 'edge')
    atlas[:len(pad), x0 - 2:x0 + TW + 2] = pad
    n = len(m.vertices) // (SEG + 1)
    u, v = np.meshgrid((x0 + np.arange(SEG + 1) / SEG * TW) / AW, (2 + np.linspace(0, 1, n) * len(t)) / AH)
    UV.append(np.stack([u, v], -1).reshape(-1, 2))
img = Image.fromarray((np.clip(atlas, 0, 1) * 255).round().astype(np.uint8))
if args.atlas:
    img.save(args.atlas)
jpg = io.BytesIO()
img.save(jpg, 'JPEG', quality=93, subsampling=0)

# --- spring bones: the chains of the old locks move to the new ones --------------------------------------------------------
nodes, skin = g.d['nodes'], g.d['skins'][0]
names = [nodes[j]['name'] for j in skin['joints']]
ibm = np.array(g.view(skin['inverseBindMatrices']), float).reshape(-1, 4, 4).transpose(0, 2, 1)
bind = np.linalg.inv(ibm)
head = names.index('head')
turn = bind[head][:3, :3]  # axes of the head bone, which the chains share
STIFFNESS, GRAVITY = 2.4, 0.5  # the preset `lock` of viewer.js


def shortest(a, b):
    """the smallest rotation from the unit vector a to b"""
    v = np.cross(a, b)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + a @ b)


chains = {}
for name in dict.fromkeys(c['chain'] for c in spec['clumps'] if 'chain' in c):
    mine = [(c, R) for c, R in zip(spec['clumps'], rings) if c.get('chain') == name]
    lo = max(R[-1, :, 1].mean() for _, R in mine)
    rows = np.linspace(mine[0][0]['from'], lo, 3)
    mid = [np.stack([np.interp(rows, R[:, :, 1].mean(1), R[:, :, k].mean(1)) for k in (0, 2)], -1) for _, R in mine]
    mid = np.mean(mid, 0)
    J = model(np.c_[mid[:, 0], rows, mid[:, 1]]) - off
    bones = [i for i, n in enumerate(names) if n.startswith('spring_lock%s_' % name) and not n.endswith('end')]
    assert len(bones) == 2, name
    tip = next(n for n in nodes if n['name'] == 'spring_lock%s_end' % name)
    # as in dangle.py: the rest direction is the one from which gravity pulls the bone to where the lock is drawn
    Q, t = turn, turn.T @ (J[0] - bind[head][:3, 3])
    for k, i in enumerate(bones):
        nodes[skin['joints'][i]]['translation'] = t.tolist()
        u = J[k + 1] - J[k]
        size = np.linalg.norm(u)
        u = u / size
        lam = -GRAVITY * u[1] + np.sqrt(STIFFNESS ** 2 - GRAVITY ** 2 * (1 - u[1] ** 2))
        rest = (lam * u + [0, GRAVITY, 0]) / STIFFNESS
        t = Q.T @ rest * size
        Q = shortest(rest, u) @ Q
        T = np.eye(4)
        T[:3, :3], T[:3, 3] = Q, J[k]
        ibm[i] = np.linalg.inv(T)
    tip['translation'] = t.tolist()
    chains[name] = bones, rows
    print('chain', name, J.round(4).tolist())
skin['inverseBindMatrices'] = g.add(ibm.transpose(0, 2, 1).reshape(-1, 16).astype('<f4'), None)

J, W = [], []
for c, m in zip(spec['clumps'], meshes):
    row = fv['bot'] - np.array(m.vertices)[:, 1] * S
    row = np.repeat(row.reshape(-1, SEG + 1).mean(1), SEG + 1)
    j, w = np.zeros((len(row), 4), int), np.zeros((len(row), 4))
    j[:, 0], w[:, 0] = head, 1
    if 'chain' in c and not args.rigid:
        (b0, b1), rows = chains[c['chain']]
        s = np.maximum((row - rows[0]) / (rows[1] - rows[0]), 0)  # 0 at the root, 2 at the end
        t = np.clip(s / 0.5, 0, 1)
        h = 1 - t * t * (3 - 2 * t)
        q = np.clip(s - 0.5, 0, 1)
        j[:, :3] = head, b0, b1
        w[:, :3] = np.stack([h, (1 - h) * (1 - q), (1 - h) * q], -1)
        j = np.where(w > 0, j, 0)
    J.append(j)
    W.append(w)

# --- what goes, and the scalp, which shows between the clumps: dark as the drawn shadow in the hair --------------------------
prim = g.mesh('A28 face locks')['primitives'][0]
v = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
piece = g.pieces('A28 face locks')
f = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)
g.put('A28 face locks', v, f[piece[f[:, 0]] >= spec['locks']])
P = np.vstack([m.vertices for m in meshes]) - off
F = np.vstack([m.faces + n for m, n in zip(meshes, np.r_[0, np.cumsum([len(m.vertices) for m in meshes])[:-1]])])
g.add_mesh(args.name, P, F, None, np.vstack(J), np.vstack(W), 'Forelock 00', uv=np.vstack(UV), image=jpg.getvalue(), instead='Forelock 00')
scalp = g.mesh('Rounded scalp hair.001')['primitives'][0]
mat = dict(g.d['materials'][scalp['material']])
mat['name'] = 'A47 scalp'
mat['pbrMetallicRoughness'] = {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 1}
g.d['materials'].append(mat)
scalp['material'] = len(g.d['materials']) - 1
del scalp['attributes']['TEXCOORD_0']
v = {k: np.array(g.view(i)) for k, i in scalp['attributes'].items()}
full = 1 if v['COLOR_0'].dtype.kind == 'f' else np.iinfo(v['COLOR_0'].dtype).max
v['COLOR_0'][:, :3] = linear(np.array(spec['scalp']) / 255) * full
g.put('Rounded scalp hair.001', v, np.array(g.view(scalp['indices'])).reshape(-1, 3).astype(int))
g.pack()
g.save(args.out)
print(args.out, len(P), 'vertices,', len(F), 'faces, atlas', atlas.shape[:2], len(jpg.getvalue()) // 1024, 'KB')
