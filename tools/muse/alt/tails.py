"""A45: both twin tails, from the tie to the tips, as clumps of hair traced from the drawing. They replace the strands of A20 and
the roots that the generated hair has left.

Usage: python tails.py turnaround.png in.glb out.glb [--spec tails.json] [--atlas a.png]
       python tails.py turnaround.png in.glb - --fit fitted.json    # moves the traced points to the drawn outlines

The gathered part is given by cross-sections (outer and inner edge in the front view, front and back edge in the side
view); below it every clump has its own line to its tip. A clump is a flat tube that starts at the tie, gets wide and
runs out to a point. Its picture comes from the front, back and side views (the side view is used from both sides); what
no view shows is a mirrored copy of what lies next to it on the same clump. The spring bones of A14 stay; the weights are
new and follow the chain in its bind pose.

The front and the back view do not agree: in both pictures the tails hang further to the left than the other view allows
(`turn`: 3.5 px for the long one, 6.5 px for the short one, in each view). The model is half way, and every view is read
where it has the hair. --fit moves the traced points by a few pixels so that the outlines meet those of the three views.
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
from glbedit import Glb
from rings import clip, quads

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('tails.json')))
ap.add_argument('--atlas')
ap.add_argument('--fit')
ap.add_argument('--name', default='A45 tails')
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
args = ap.parse_args()
spec = json.load(open(args.spec))
ref, loaded = refviews.load(args.ref, mirror=True)
views = refviews.edges(loaded)  # columns and rows count from the edge of the picture
fv, sv, bk = views['front'], views['side'], views['back']
g = Glb(args.src)
off = np.array([args.dx, 0, args.dz])
fx = {k: refviews.feet_x(loaded, k, np.array(g.view(g.mesh('A1 projected body')['primitives'][0]['attributes']['POSITION']), float) + off) for k in refviews.ORDER}
S, Ss = fv['bot'] - fv['top'], sv['bot'] - sv['top']
SEG, TW = 12, 48  # faces and texels around a clump


def model(Q):
    """(front column, row, side column) -> model frame"""
    return np.stack([(Q[..., 0] - fv['cx']) / S + fx['front'], (fv['bot'] - Q[..., 1]) / S,
                     -((Q[..., 2] - sv['cx']) / Ss + fx['side'])], -1)


# --- shapes, in pixels ---------------------------------------------------------------------------------------------------

def curve(points, n=None, step=5.0):
    """smooth line through points, evenly spaced; returns the points and the place 0 .. 1 of the given ones"""
    P = np.array(points, float)
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1) ** 0.75)]
    f = CubicSpline(t, P, bc_type='natural')
    fine = np.linspace(0, t[-1], 400)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(f(fine), axis=0), axis=1))]
    n = n or max(4, int(round(s[-1] / step)) + 1)
    return f(np.interp(np.linspace(0, s[-1], n), s, fine)), np.interp(t, fine, s) / s[-1]


def tube(C, a, b, out):
    """rings around the line C: half width a across, b thick; out = direction away from the middle of the tail"""
    T = np.gradient(C, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    N = out - (out * T).sum(1, keepdims=True) * T
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    B = np.cross(T, N)
    th = np.arange(SEG) * 2 * np.pi / SEG
    return C[:, None] + (a[:, None] * np.sin(th))[..., None] * B[:, None] + (b[:, None] * np.cos(th))[..., None] * N[:, None]


def across(st, u, w):
    """points of the gathered part at u, w for every station"""
    st = np.array(st, float)
    return np.stack([st[:, 2] + (st[:, 0] - st[:, 2]) * u, st[:, 3] + (st[:, 1] - st[:, 3]) * u, st[:, 4] + (st[:, 5] - st[:, 4]) * w], -1)


def turned(t, P):
    """to the place half way between the views; the root stays at the headdress"""
    P = np.array(P, float)
    x = np.abs(P[:, 0] - t['stations'][0][0])
    P[:, 0] += t['turn'] * np.clip(x / 30, 0, 1)
    return P


def shapes(t):
    st = t['stations']
    side = np.sign(st[2][0] - st[2][2])  # +1: outwards is to the right of the picture
    end = t['core']['end']
    C = np.vstack([across(st, 0.5, 0.5), [e[:3] for e in end]])
    st_ = np.array(st, float)
    a = np.r_[np.hypot(st_[:, 0] - st_[:, 2], st_[:, 1] - st_[:, 3]) / 2, [0, 0]]
    b = np.r_[(st_[:, 5] - st_[:, 4]) / 2, [0, 0]]
    for i, e in enumerate(end):
        a[len(st) + i], b[len(st) + i] = a[len(st) - 1] * e[3], b[len(st) - 1] * e[3]
    line, at = curve(turned(t, C), step=6)
    v = np.linspace(0, 1, len(line))
    # the side view gives the thickness, so "out" is the depth
    yield 'core', tube(line, PchipInterpolator(at, a)(v) * t['core']['scale'], PchipInterpolator(at, b)(v) * t['core']['scale'],
                       np.tile([0.0, 0, 1], (len(line), 1)))
    for i, c in enumerate(t['clumps']):
        P = np.vstack([across(st, 0.08 + 0.84 * c['u'], 0.08 + 0.84 * c['w'])[:c['from'] + 1], c['path']])
        line, at = curve(turned(t, P))
        v = np.linspace(0, 1, len(line))
        r = PchipInterpolator([0, 0.12, 0.45, 0.7, 0.88, 1], c['r'] * np.array([0.75, 1, 1, 0.9, 0.5, 0.04]))(v)
        o = np.array([side * (c['u'] - 0.5) * 1.6, 0, c['w'] - 0.5]) + [side * 1e-3, 0, 1e-3]
        yield 'clump %d' % i, tube(line, r, r * 0.62, np.tile(o, (len(line), 1)))
    for i, c in enumerate(t['strands']):
        line, _ = curve(turned(t, c['path']), step=2.5)
        v = np.linspace(0, 1, len(line))
        r = PchipInterpolator([0, 0.1, 0.6, 1], c['r'] * np.array([0.6, 1, 1, 0.08]))(v)
        yield 'strand %d' % i, tube(line, r, r, np.tile([side * 1.0, 0, 0.3], (len(line), 1)))


def outline(ring, xy):
    """polygon of a tube in a view: the outermost points of every ring on both sides of the line"""
    Q = ring[..., xy]
    c = Q.mean(1)
    T = np.gradient(c, axis=0)
    N = np.stack([-T[:, 1], T[:, 0]], -1) / np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-6)
    d = ((Q - c[:, None]) * N[:, None]).sum(-1)
    return np.vstack([c + N * d.max(1, keepdims=True), (c + N * d.min(1, keepdims=True))[::-1]])


def fit(spec):
    """moves stations and paths, a few pixels at most, until the outlines of the tails are those of the drawing"""
    lab = rgb2lab(np.clip(ref, 0, 1))
    fg = np.linalg.norm(lab - np.median(lab[:, :8].reshape(-1, 3), 0), axis=-1) > 14
    dark = fg & (lab[..., 0] < 50) & (np.hypot(lab[..., 1], lab[..., 2]) < 16)
    box = dict(front=(110, 480), side=(940, 1125), back=(1430, 1800))
    want, care = {}, {}
    for k, (a, b) in box.items():
        z = refviews.zbuffer(loaded, k, fx[k], others, ref.shape[:2])[::2, ::2]
        free = ~ndi.binary_dilation(np.isfinite(z) & (z > -1e6), iterations=2)
        want[k], care[k] = dark[:400, a:b], (free & (dark | ~fg))[:400, a:b]

    def draw(k, rings):
        out = {}
        for v, (a, b) in box.items():
            w = Image.new('L', (b - a, 400))
            t = spec['tails'][k]['turn']
            R = rings.copy()
            R[..., 0] = {'front': R[..., 0] - t, 'side': R[..., 0], 'back': bk['cx'] - (R[..., 0] - fv['cx']) - t}[v]
            P = outline(R, [2, 1] if v == 'side' else [0, 1]) - [a, 0]
            ImageDraw.Draw(w).polygon([tuple(p) for p in P], fill=1)
            out[v] = np.asarray(w, np.int16)
        return out

    def cost(n):
        return sum(((n[v] > 0) != want[v])[care[v]].sum() for v in box)

    masks = {k: [draw(k, R) for _, R in shapes(t)] for k, t in spec['tails'].items()}
    n = {v: sum(m[v] for ms in masks.values() for m in ms) for v in box}
    print('pixels off:', cost(n))
    start = json.loads(json.dumps(spec))
    for step in (4, 2, 1, 2, 1, 0.5):
        for k, t in spec['tails'].items():
            t0 = start['tails'][k]
            todo = [(t['stations'], t0['stations'], i, j, None) for i in range(1, len(t['stations'])) for j in range(6)]
            todo += [(c['path'], c0['path'], i, j, 1 + m) for m, (c, c0) in enumerate(zip(t['clumps'], t0['clumps']))
                     for i in range(len(c['path'])) for j in range(3)]
            todo += [(c['path'], c0['path'], i, j, 1 + len(t['clumps']) + m) for m, (c, c0) in enumerate(zip(t['strands'], t0['strands']))
                     for i in range(len(c['path'])) for j in range(3)]

            def stray(P, P0, i, j):  # away from the traced place, and out of line with the neighbours
                d = [P[q][j] - P0[q][j] for q in range(len(P))]
                e = [d[q] - d[i] for q in (i - 1, i + 1) if 0 <= q < len(P)]
                return 0.25 * d[i] ** 2 + 1.0 * sum(x * x for x in e)

            for P, P0, i, j, m in todo:
                now = cost(n) + stray(P, P0, i, j)
                for sign in (1, -1):
                    old = P[i][j]
                    P[i][j] = old + sign * step
                    which = range(len(masks[k])) if m is None else [m]
                    rings = [R for q, (_, R) in enumerate(shapes(t)) if q in which]
                    fresh = [draw(k, R) for R in rings]
                    n2 = {v: n[v] + sum(f[v] - masks[k][q][v] for q, f in zip(which, fresh)) for v in box}
                    if cost(n2) + stray(P, P0, i, j) < now - 0.5:
                        n = n2
                        for q, f in zip(which, fresh):
                            masks[k][q] = f
                        break
                    P[i][j] = old
        print('step', step, 'pixels off:', cost(n), flush=True)


others = [trimesh.Trimesh(np.array(g.view(p['attributes']['POSITION']), float) + off, np.array(g.view(p['indices'])).reshape(-1, 3).astype(int), process=False)
          for m in g.d['meshes'] if m['name'] not in ('A1 hair', 'A20 tail strands') for p in m['primitives']]
if args.fit:
    fit(spec)
    json.dump(spec, open(args.fit, 'w'))
    raise SystemExit
parts = [(k, n, model(R)) for k, t in spec['tails'].items() for n, R in shapes(t)]
meshes = []
for k, n, M in parts:
    grid = np.concatenate([M, M[:, :1]], 1)
    f = quads(len(M), SEG)
    m = trimesh.Trimesh(grid.reshape(-1, 3), f, process=False)
    if (m.face_normals * (m.triangles_center - np.repeat(M.mean(1), 2 * SEG, 0)[:len(f)])).sum() < 0:
        m = trimesh.Trimesh(grid.reshape(-1, 3), f[:, ::-1], process=False)
    meshes.append(m)

# --- pictures ------------------------------------------------------------------------------------------------------------
up = 3
H, Wd = ref.shape[:2]
big = np.asarray(Image.fromarray((np.clip(ref, 0, 1) * 255).astype(np.uint8)).resize((Wd * up, H * up), Image.LANCZOS)).astype(float) / 255
lab = rgb2lab(big)
hair = (lab[..., 0] < 48) & (np.hypot(lab[..., 1], lab[..., 2]) < 15)  # not the ground, the skin, the red ribbons
hair = ndi.binary_erosion(hair, iterations=2)
zb = {k: ndi.minimum_filter(refviews.zbuffer(loaded, k, fx[k], others + meshes, (H, Wd)), 3) for k in refviews.ORDER}


def picture(M, m, turn):
    """h x TW texels of a clump, and where a view shows them"""
    length = np.linalg.norm(np.diff(M.mean(1), axis=0), axis=1).sum() * S
    h = int(np.clip(round(length * 2), 16, 900))
    grid = np.concatenate([M, M[:, :1]], 1)
    N = np.array(m.vertex_normals).reshape(grid.shape)
    N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
    ij = np.meshgrid((np.arange(h) + 0.5) / h * (len(M) - 1), (np.arange(TW) + 0.5) / TW * SEG, indexing='ij')
    P, N = (np.stack([ndi.map_coordinates(x[..., k], ij, order=1) for k in range(3)], -1).reshape(-1, 3) for x in (grid, N))
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    col, wt = np.zeros((h * TW, 3)), np.zeros(h * TW)
    for k in refviews.ORDER:
        px, py, z = refviews.to_px(views, k, P, fx[k])
        z_ = zb[k][np.clip((py * 2).astype(int), 0, 2 * H - 1), np.clip((px * 2).astype(int), 0, 2 * Wd - 1)]
        face = N @ refviews.toward(k)
        px = px - (turn if k in ('front', 'back') else 0)
        at = [py * up - 0.5, px * up - 0.5]
        ok = (face > 0.25) & (z > z_ - 0.004) & (ndi.map_coordinates(hair.astype(float), at, order=1) > 0.5)
        w = np.where(ok, np.clip(face, 0, 1) ** 8, 0)
        col += np.stack([ndi.map_coordinates(big[..., c], at, order=1) for c in range(3)], -1) * w[:, None]
        wt += w
    known = wt > 1e-6
    col[known] /= wt[known, None]
    return col.reshape(h, TW, 3), known.reshape(h, TW)


def fill(col, known):
    """gaps: the same row, turned round at the edge of what is seen; rows with little to see: the rows above and below"""
    h = len(col)
    known = ndi.binary_opening(known, np.ones((3, 3)))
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
        turned = (e - dist) % TW
        out[i] = np.where(k[:, None], col[i], np.where(k[turned][:, None], col[i][turned], col[i][e]))
    good = np.nonzero(~few)[0]
    a = np.arange(h)
    lo = good[np.clip(np.searchsorted(good, a, 'right') - 1, 0, len(good) - 1)]
    hi = good[np.clip(np.searchsorted(good, a), 0, len(good) - 1)]
    f = np.where(hi > lo, (a - lo) / np.maximum(hi - lo, 1), 0)[:, None, None]
    mixed = out[lo] * (1 - f) + out[hi] * f
    out = np.where(few[:, None, None], mixed, out)
    # hair runs along the clump: smooth that way, a little where the drawing is seen and a lot where it is made up
    ring = np.concatenate([out] * 3, 1)
    near, far = (ndi.gaussian_filter(ring, q, mode='nearest')[:, TW:2 * TW] for q in ((3, 0, 0), (16, 0.7, 0)))
    w = ndi.gaussian_filter(np.concatenate([(~known).astype(float)] * 3, 1), (10, 1.5), mode='nearest')[:, TW:2 * TW, None]
    w = np.clip(1.6 * w, 0, 1)
    return near * (1 - w) + far * w


tiles = []
for (k, n, M), m in zip(parts, meshes):
    col, known = picture(M, m, spec['tails'][k]['turn'])
    t = fill(col, known)
    tiles.append(t)
    print('%s %-10s %3d rows %4d texels, seen %.2f' % (k, n, len(M), len(col), known.mean()))
some = [t for t in tiles if t is not None]
mean = np.concatenate([t.reshape(-1, 3) for t in some]).mean(0)
tiles = [np.full((16, TW, 3), mean) if t is None else t for t in tiles]
AH = max(len(t) for t in tiles) + 4
AH += -AH % 16
AW = len(tiles) * (TW + 4)
atlas = np.tile(mean, (AH, AW, 1))
UV = []
for i, ((k, n, M), t) in enumerate(zip(parts, tiles)):
    x0 = i * (TW + 4) + 2
    pad = np.pad(np.concatenate([t[:, -2:], t, t[:, :2]], 1), ((2, 2), (0, 0), (0, 0)), 'edge')
    atlas[:len(pad), x0 - 2:x0 + TW + 2] = pad
    u, v = np.meshgrid((x0 + np.arange(SEG + 1) / SEG * TW) / AW, (2 + np.linspace(0, 1, len(M)) * len(t)) / AH)
    UV.append(np.stack([u, v], -1).reshape(-1, 2))
img = Image.fromarray((np.clip(atlas, 0, 1) * 255).round().astype(np.uint8))
if args.atlas:
    img.save(args.atlas)
jpg = io.BytesIO()
img.save(jpg, 'JPEG', quality=92, subsampling=0)

# --- weights -------------------------------------------------------------------------------------------------------------
nodes, skin = g.d['nodes'], g.d['skins'][0]
names = [nodes[j]['name'] for j in skin['joints']]
bind = np.linalg.inv(np.array(g.view(skin['inverseBindMatrices']), float).reshape(-1, 4, 4).transpose(0, 2, 1))
head = names.index('head')
turn = bind[head][:3, :3]  # axes of the head bone
chain = {}
for k in spec['tails']:
    b = [names.index(n) for n in sorted(n for n in names if n.startswith('spring_hairTail%s_' % k) and not n.endswith('end'))]
    tip = next(n for n in nodes if n['name'] == 'spring_hairTail%s_end' % k)
    line = np.vstack([bind[b][:, :3, 3], (bind[b[-1]] @ np.r_[tip['translation'], 1])[:3]]) + off
    chain[k] = b, line
    print('chain', k, [names[i] for i in b], line.round(3).tolist())


def place(k, C):
    """for the middle of every ring the place along the chain: 0 at its start, n at its end, below 0 before it"""
    line = chain[k][1]
    d = np.diff(line, axis=0)
    t = np.clip(((C[:, None] - line[None, :-1]) * d).sum(-1) / (d ** 2).sum(-1), 0, 1)
    dist = np.linalg.norm(C[:, None] - (line[None, :-1] + t[..., None] * d), axis=-1)
    i = dist.argmin(1)
    s = i + t[np.arange(len(C)), i]
    before = (C - line[0]) @ d[0] < 0
    s = np.where(before, 0, s)
    return np.maximum.accumulate(s)


def weigh(k, s):
    """as in springs.py --root-rigid"""
    bones = chain[k][0]
    n = len(bones)
    out = np.zeros(len(names))
    t = min(s / 0.5, 1)
    h = 1 - t * t * (3 - 2 * t)
    if s < 0.5:
        out[head], out[bones[0]] = h, 1 - h
        return out
    for i in range(n):
        out[bones[i]] = 1.0 if i == n - 1 and s > n - 0.5 else max(0.0, 1 - abs(s - (i + 0.5)))
    return out / out.sum()


J, W = [], []
for k, n, M in parts:
    full = np.array([weigh(k, s) for s in place(k, M.mean(1))])
    j = np.argsort(-full, 1, kind='stable')[:, :4]
    w = np.take_along_axis(full, j, 1)
    J.append(np.repeat(np.where(w > 0, j, 0), SEG + 1, 0))
    W.append(np.repeat(w / w.sum(1, keepdims=True), SEG + 1, 0))

# --- the generated roots -------------------------------------------------------------------------------------------------
prim = g.mesh('A1 hair')['primitives'][0]
attrs = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
f = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)
X = attrs['POSITION'].astype(float) + off
x = (X[:, 0] - fx['front']) * S + fv['cx'] - spec['cut']['centre']
row = fv['bot'] - X[:, 1] * S
low = (row < spec['cut']['rows'][0]) | (row > spec['cut']['rows'][1])
# the red of the generated ruffles and bows beside the head
im = Image.open(io.BytesIO(g.image('A1 hair'))).convert('RGB')
uv = np.array(attrs['TEXCOORD_0'], float)[f] % 1
hue = rgb2lab(np.asarray(im)[(uv[..., 1] * (im.height - 1)).astype(int), (uv[..., 0] * (im.width - 1)).astype(int)] / 255.0)[..., 1]
f = f[~((hue.max(1) > 14) & (np.abs(x)[f].max(1) > spec['cut']['red']))]
extra = {k: [] for k in attrs}
keep = clip(f, np.abs(x), spec['cut']['half'], -1, low, attrs, extra, len(names))
new = {k: np.concatenate([v] + [e.astype(v.dtype) for e in extra[k]]) for k, v in attrs.items()}
g.put('A1 hair', new, keep)
print('A1 hair: %d -> %d faces' % (len(f), len(keep)))

# --- a bow that the drawing has further out than the end of the headdress: it moves in with its spring bones -------------
for part, px in spec['bow'].items():
    t = np.array([px / S, 0, 0])
    p = g.mesh('A30 bow')['primitives'][0]
    v = {k: np.array(g.view(i)) for k, i in p['attributes'].items()}
    mine = np.sign(v['POSITION'][:, 0]) == (1 if part == 'L' else -1)
    v['POSITION'] = (v['POSITION'] + mine[:, None] * t).astype('<f4')
    g.put('A30 bow', v, np.array(g.view(p['indices'])).reshape(-1, 3).astype(int))
    ibm = np.array(g.view(skin['inverseBindMatrices'])).astype(float).reshape(-1, 4, 4).transpose(0, 2, 1)
    T = np.eye(4)
    T[:3, 3] = -t
    for i, n in enumerate(names):
        if n.startswith('spring_hairBow' + part):
            ibm[i] = ibm[i] @ T
            if n.endswith('_0'):
                nodes[skin['joints'][i]]['translation'] = (np.array(nodes[skin['joints'][i]]['translation']) + np.linalg.inv(turn) @ t).tolist()
    skin['inverseBindMatrices'] = g.add(ibm.transpose(0, 2, 1).reshape(-1, 16).astype('<f4'), None)

P = np.vstack([m.vertices for m in meshes]) - off
F = np.vstack([m.faces + n for m, n in zip(meshes, np.r_[0, np.cumsum([len(m.vertices) for m in meshes])[:-1]])])
g.add_mesh(args.name, P, F, None, np.vstack(J), np.vstack(W), 'A1 hair', uv=np.vstack(UV), image=jpg.getvalue(), instead='A20 tail strands')
g.pack()
g.save(args.out)
print(args.out, len(P), 'vertices,', len(F), 'faces, atlas', atlas.shape[:2], len(jpg.getvalue()) // 1024, 'KB')
