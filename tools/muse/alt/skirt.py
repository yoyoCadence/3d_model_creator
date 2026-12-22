"""A39: the whole skirt as clean layers - eight tiers, the front and the back bow, and the thighs under it.

Usage: python skirt.py turnaround.png in.glb out.glb [--spec skirt.json] [--seg 288] [--report r.json] [--atlas a.png]

The generated skirt is one torn sheet: seen from the three drawn directions the projected picture hides that, from 45
degrees it is a heap of shards, and the underside shows skin colour. It is replaced after the texture bake, so nothing
else has to be baked again:
- body faces between the waist and the stocking tops go (arms and legs stay); the thighs are lofted along the outline of
  the old legs, and cuts run exactly along a row, so no hole is left;
- each tier is a ring surface: half width by row from the front view, depth from the side view. Where a hem can be told
  by colour (red skirt on black ruffle, black overskirt on red) it is traced column by column in the three views, and the
  cloth stands out where its hem hangs lower; the other hems get a regular ruffle;
- the texture of a tier is a strip, angle x height. Each texel takes the drawing's pixel at its own place in the view
  that faces it; between two views the seam runs where they differ least (shortest path over the overlap) and the tone
  is levelled across it; what no view shows (behind the bows and the arm) is filled with the best matching piece of the
  same rows;
- the bows are outlines traced in the front and the back view, set as far out as the side view draws them, taut over the
  tiers below, with some thickness.
Weights come from the skirt that was removed, smoothed.
"""
import argparse
import io
import json
import os

import numpy as np
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.interpolate import PchipInterpolator
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import Delaunay, cKDTree
from skimage.color import rgb2lab

import refviews
from glbedit import Glb
from parts import spread

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=os.path.join(HERE, 'skirt.json'))
ap.add_argument('--seg', type=int, default=288)
ap.add_argument('--width', type=int, default=2048, help='texels around')
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--quality', type=int, default=92)
ap.add_argument('--report', default=None)
ap.add_argument('--atlas', default=None, help='also write the texture here')
args = ap.parse_args()

spec = json.load(open(args.spec))
ref, views = refviews.load(args.ref, mirror=True)
soft = np.stack([ndi.gaussian_filter(ref[..., k], 0.6) for k in range(3)], -1)
lab = rgb2lab(np.clip(soft, 0, 1))
fv, sv = views['front'], views['side']
S = fv['bot'] - fv['top']
H, Wd = ref.shape[:2]
WHOLE = dict(front=0, side=90, back=180, mside=270)
rep = {}

g = Glb(args.src)
bmesh = g.mesh('A1 projected body')
prim = bmesh['primitives'][0]
off = np.array([args.dx, 0, args.dz])
BP = np.array(g.view(prim['attributes']['POSITION']), float) + off
BF = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(np.int64)
BJ, BW = np.array(g.view(prim['attributes']['JOINTS_0'])).astype(int), np.array(g.view(prim['attributes']['WEIGHTS_0']), float)
names = [g.d['nodes'][j]['name'] for j in g.d['skins'][0]['joints']]
fx = {k: refviews.feet_x(views, k, BP) for k in views}
mid = spec['mirror'] / 2
x0 = (mid - fv['cx']) / S + fx['front']


def mz(col):
    return -((np.asarray(col, float) - sv['cx']) / (sv['bot'] - sv['top']) + fx['side'])


def place(X, row, Zpx):
    """X px to the character's left, turnaround row, Zpx px towards the front of the skirt axis -> model frame"""
    row = np.asarray(row, float)
    c = np.interp(row, spec['axis']['row'], spec['axis']['side'])
    return np.stack(np.broadcast_arrays(x0 + X / S, (fv['bot'] - row) / S, mz(c - Zpx)), -1)


def ratio(row):
    return np.interp(row, spec['axis']['row'], spec['axis']['ratio'])


def inside(polys, grow=0.0):
    im = Image.new('L', (Wd * 4, H * 4))
    d = ImageDraw.Draw(im)
    for p in polys:
        d.polygon([(4 * x, 4 * y) for x, y in p], fill=255)
    m = np.asarray(im.resize((Wd, H), Image.BOX)) > 127
    return ndi.binary_dilation(m, iterations=int(grow)) if grow else m


# --- what may colour a tier: pixels of the right kind, not behind a bow or the arm --------------------------------------
hide = {k: inside([p['outline'] for p in spec['pieces'] if p['view'] == k], 2) for k in ('front', 'back')}
hide['side'] = inside(spec['hide_side'], 1)
s0, s1 = refviews.SEG['side']
hide['mside'] = np.zeros((H, Wd), bool)
hide['mside'][:, Wd - (s1 - s0):] = hide['side'][:, s0:s1][:, ::-1]
ground = {k: ndi.binary_dilation(views[k]['sample'], iterations=1) & ~hide[k] for k in views}  # 1 px in from the backdrop
L, a_, b_ = lab[..., 0], lab[..., 1], lab[..., 2]
isred, isdark = (a_ > 24) & (L < 62), (a_ < 21) & (L < 50)
own = {'any': L < 54, 'dark': isdark & (b_ < 5), 'red': L < 62, 'over': (L < 62) & (a_ < 34)}

row_b = fv['bot'] - BP[:, 1] * S
armj = [i for i, n in enumerate(names) if n.split('.')[0] in ('upper_arm', 'forearm', 'hand', 'shoulder')]
arm = (np.isin(BJ, armj) * BW).sum(1) > 0.5
cut = spec['cut']


def section(row):
    """points every half pixel along the section of the old body at a row"""
    y = (fv['bot'] - row) / S
    tri = BP[BF[(row_b[BF].min(1) <= row) & (row_b[BF].max(1) >= row) & ~arm[BF].any(1)]]
    above = tri[..., 1] > y
    ends = []
    for a, b in ((0, 1), (1, 2), (2, 0)):
        cross = above[:, a] != above[:, b]
        f = ((y - tri[:, a, 1]) / np.where(cross, tri[:, b, 1] - tri[:, a, 1], 1))[:, None]
        ends.append(np.where(cross[:, None], tri[:, a] * (1 - f) + tri[:, b] * f, np.nan))
    e = np.stack(ends, 1)
    e = e[np.isfinite(e[..., 0]).sum(1) == 2]
    e = e[np.isfinite(e[..., 0])].reshape(-1, 2, 3)
    return np.concatenate([e[:, 0] * (1 - f) + e[:, 1] * f for f in np.linspace(0, 1, 9)])


# --- hems ---------------------------------------------------------------------------------------------------------------
N = args.seg
th = np.arange(N) * 2 * np.pi / N  # 0 = front, 90 degrees = the character's left, 180 = back


def patches_for(good, size, ends):
    """for each run of columns not good (a .. b exclusive, may pass the end): the piece of good columns, plain or
    mirrored, whose ends fit best. ends(i, j) = difference of the columns i and j. Yields a, b and the source columns"""
    idx = np.nonzero(good)[0]
    runs = [(idx[r], idx[(r + 1) % len(idx)] + (size if r == len(idx) - 1 else 0))
            for r in np.nonzero(np.diff(np.r_[idx, idx[0] + size]) > 1)[0]]
    long_ = np.r_[good, good, good]
    for a, b in runs:
        n = b - a + 1  # with the good column on either side
        t = np.arange(n)
        best = None
        for m in range(n, min(n, 6) - 1, -4):  # a piece as long as the gap, else a shorter one that is stretched up to 1.6 times
            if n / m > 1.6 and best is not None:
                break
            free = np.convolve(long_, np.ones(m), 'valid')[size:2 * size] > m - 0.5  # columns s .. s + m - 1 are good
            for s_ in np.nonzero(free)[0][::3]:
                for src_ in ((s_ + t * (m - 1) / (n - 1)), (s_ + m - 1 - t * (m - 1) / (n - 1))):
                    j = src_.round().astype(int) % size
                    cost = ends(a, j[0]) + ends(b % size, j[-1]) + 0.05 * (n / m - 1) + (0.02 if src_[0] > src_[-1] else 0)
                    if best is None or cost < best[0]:
                        best = (cost, j)
            if best is not None:
                break
        yield a, b, best[1]


def lowest_dark(k):
    """by column of a view: the first row below the black ruffle"""
    d = (L < 48) & (a_ < 21)
    y0 = 446
    out = np.full(Wd, np.nan)
    for x in np.nonzero(d[y0:y0 + 8].all(0) & ~hide[k][y0:y0 + 40].any(0))[0]:
        out[x] = y0 + np.argmin(d[y0:y0 + 60, x])
    return out


lowest = {k: lowest_dark(k) for k in views}


def trace(kind, halfwidth):
    """row of the hem by angle: lowest red above the black ruffle, lowest dark above the red skirt, or lowest dark"""
    num, den = np.zeros(N), np.zeros(N)
    for k in views:
        a0 = np.radians(WHOLE[k])
        facing = np.cos(th - a0)
        P = place(halfwidth * np.sin(th), np.full(N, 400.0), halfwidth * ratio(400) * np.cos(th))
        cx = refviews.to_px(views, k, P, fx[k])[0]
        rows_k = np.full(N, np.nan)
        for i in np.nonzero(facing > 0.3)[0]:
            x = int(np.clip(cx[i], 0, Wd - 1))
            r, d, ok = isred[:, x], isdark[:, x], ground[k][:, x]
            y = None
            if kind == 'under':
                y = lowest[k][x] if lowest[k][x] < 479.5 else None  # lower than that: the far side, between the legs
            elif kind == 'red':
                y = next((y for y in range(452, 415, -1) if r[y - 4:y].all() and d[y + 2:y + 7].sum() > 3), None)
            else:
                y = next((y for y in range(385, 345, -1) if d[y - 6:y].all() and r[y + 1:y + 5].any()
                          and ok[y - 6:y + 3].all()), None)
            if y is not None:
                rows_k[i] = y
                while kind == 'red' and a_[y, x] > 15 and rows_k[i] < y + 5:  # the darker edge belongs to it
                    y, rows_k[i] = y + 1, y + 1
        for i in np.nonzero(np.isfinite(rows_k))[0]:
            y = np.nanmedian(rows_k[np.arange(i - 4, i + 5) % N]) if kind == 'under' else rows_k[i]  # skip the garter straps
            num[i] += y * facing[i] ** 6  # the views do not agree: the one that faces it decides
            den[i] += facing[i] ** 6
    known = den > 0
    h = np.interp(np.arange(N), np.nonzero(known)[0], (num[known] / den[known]), period=N)
    h = ndi.median_filter(h, 5, mode='wrap')
    low = ndi.gaussian_filter1d(h, N / 14, mode='wrap')
    wavy = h - low
    seen = ndi.binary_opening(np.r_[known, known, known], np.ones(3))[N:2 * N]
    for a, b, j in patches_for(seen, N, lambda i, j: abs(wavy[i] - wavy[j]) / 5):
        if b - a > 6:
            h[np.arange(a, b + 1) % N] = (low[np.arange(a, b + 1) % N] + wavy[j]) if len(j) == b - a + 1 else h[np.arange(a, b + 1) % N]
    return ndi.gaussian_filter1d(h, 1.2, mode='wrap'), float(known.mean())


# --- tiers --------------------------------------------------------------------------------------------------------------
tiers = []
for t in spec['tiers']:
    pr = np.array(t['profile'], float)
    arc = np.r_[0, np.cumsum(np.hypot(*np.diff(pr, axis=0).T))]
    n = max(6, int(arc[-1] / 5))
    q = np.linspace(0, arc[-1], n + 1)
    row, hw = PchipInterpolator(arc, pr[:, 0])(q), PchipInterpolator(arc, pr[:, 1])(q)
    v = q / arc[-1]
    if isinstance(t['hem'], str):
        if t['hem'] == 'lining':  # a little shorter than the ruffle over it
            h, share = ndi.gaussian_filter1d(tiers[-1]['Y'][-1], N / 60, mode='wrap') - 3, 1
        else:
            h, share = trace(t['hem'], pr[-1, 1])
        rep['hem ' + t['name']] = dict(row=[round(float(h.min()), 1), round(float(h.max()), 1)], traced=round(share, 2))
        drop, stand = h - pr[-1, 0], t['pleat'] * (h - ndi.gaussian_filter1d(h, N / 14, mode='wrap'))
    else:
        w = t['waves']
        wave = (0.7 * np.sin(w * th + 0.8 * np.sin(2 * th) + len(tiers)) + 0.3 * np.sin((2 * w - 3) * th)) if w else 0 * th
        drop, stand = t['hem'] - pr[-1, 0] + t.get('wave_row', 0) * np.roll(wave, 2), t.get('wave', 0) * wave
    drop = drop + t.get('sag', 0) * np.abs(np.cos(th))
    ramp = v[:, None] ** 2
    R, Y = hw[:, None] + ramp * stand, row[:, None] + ramp * drop
    P = place(R * np.sin(th), Y, R * ratio(Y) * np.cos(th))
    if t.get('start') == 'body':  # begin on the section of the body that stays
        q = section(cut['top']) - place(0, cut['top'], 0)
        p = P[0] - place(0, row[0], 0)
        away = np.abs((np.arctan2(p[:, 0], p[:, 2])[:, None] - np.arctan2(q[:, 0], q[:, 2]) + np.pi) % (2 * np.pi) - np.pi)
        have, want = np.hypot(q[:, 0], q[:, 2]), np.hypot(p[:, 0], p[:, 2])
        k = np.where(away < np.pi / N * 3, np.abs(have - want[:, None]), 9).argmin(1)
        k = ndi.gaussian_filter1d(have[k] / want, 2, mode='wrap')
        rep['corset / body'] = [round(float(k.min()), 2), round(float(k.max()), 2)]
        e = np.clip((row - cut['top']) / 12, 0, 1)
        k = 1 + (k - 1) * (1 - e * e * (3 - 2 * e))[:, None]
        c = place(0, Y, 0)
        P = c + (P - c) * np.stack([k, 0 * k + 1, k], -1)
    tiers.append(dict(t, v=v, R=R, Y=Y, P=P))


def quads(m, n):
    """faces of a grid of m rows x (n + 1) points, outside out"""
    i, j = np.meshgrid(np.arange(m - 1), np.arange(n), indexing='ij')
    a = (i * (n + 1) + j).ravel()
    return np.concatenate([np.stack([a, a + n + 1, a + n + 2], 1), np.stack([a, a + n + 2, a + 1], 1)])


# --- bows ---------------------------------------------------------------------------------------------------------------
rows = np.arange(270, 480.0)
env = np.max([np.interp(rows, t['Y'].mean(1), t['R'].mean(1), left=0, right=0) for t in tiers], 0)
env = ndi.gaussian_filter1d(env, 5)


shell = [trimesh.Trimesh(np.concatenate([t['P'], t['P'][:, :1]], 1).reshape(-1, 3), quads(len(t['v']), N), process=False) for t in tiers]
floor = {}
for k in ('front', 'back'):  # how far the tiers stand out, by pixel: the bows must stay outside
    z = refviews.zbuffer(views, k, fx[k], shell, (H, Wd), 2)
    on = z > -1
    z = ndi.maximum_filter(np.where(on, z, -1), 9)
    on = z > -1
    soft_z = ndi.gaussian_filter(np.where(on, z, 0), 4) / np.maximum(ndi.gaussian_filter(on.astype(float), 4), 1e-3)
    floor[k] = np.where(on, np.maximum(soft_z, z), -1)


def piece(p):
    o = np.array(p['outline'], float)
    o = np.vstack([o, o[:1]])
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(o, axis=0).T))]
    q = np.linspace(0, s[-1], int(s[-1]) + 1)[:-1]
    B = np.stack([np.interp(q, s, o[:, k]) for k in (0, 1)], 1)
    lo, hi = B.min(0), B.max(0)
    G = np.stack(np.meshgrid(np.arange(lo[0], hi[0], 2.0), np.arange(lo[1], hi[1], 2.0)), -1).reshape(-1, 2)
    fine = Image.new('L', tuple(int(x) for x in (hi - lo) * 8 + 16))
    ImageDraw.Draw(fine).polygon([tuple(x) for x in (o[:-1] - lo) * 8 + 8], fill=255)
    dist = ndi.distance_transform_edt(np.asarray(fine) > 0) / 8

    def depth(Q):
        i = np.clip(((Q - lo) * 8 + 8).round().astype(int), 0, np.array(dist.shape)[::-1] - 1)
        return dist[i[:, 1], i[:, 0]]

    G = G[depth(G) > 0.9]
    Q = np.vstack([B, G])
    F = Delaunay(Q).simplices
    F = F[depth(Q[F].mean(1)) > 0.05]
    e = Q[F]
    p1, p2 = e[:, 1] - e[:, 0], e[:, 2] - e[:, 0]
    turn = p1[:, 0] * p2[:, 1] - p1[:, 1] * p2[:, 0]
    F = np.where(turn[:, None] > 0, F[:, ::-1], F)[np.abs(turn) > 1e-6]  # rows run down: this is front side out
    front = p['view'] == 'front'
    sg = 1 if front else -1
    X = Q[:, 0] - mid if front else (views['back']['cx'] + fv['cx'] - Q[:, 0]) - mid
    # how far out: as the side view draws it, following the skirt to the sides, never inside the skirt, and taut from top
    # to bottom over whatever stands out below it
    gx, gy = np.arange(np.floor(X.min()) - 1, X.max() + 2), np.arange(np.floor(lo[1]) - 1, hi[1] + 2)
    GX, GY = np.meshgrid(gx, gy)
    hw = np.interp(GY, rows, env)
    z = hw * ratio(GY) * np.sqrt(1 - np.clip(np.abs(GX) / hw, 0, 0.9) ** 2)
    r_, c_ = np.array(p['side'], float).T
    out = np.abs(np.interp(GY, r_, c_) - np.interp(GY, spec['axis']['row'], spec['axis']['side'])) - p['bulge']
    z = np.maximum(out - 0.8 * (hw * ratio(GY) - z), z)
    px, py, at = refviews.to_px(views, p['view'], place(GX, GY, sg * z).reshape(-1, 3), fx[p['view']])
    fl = floor[p['view']][np.clip((py * 2).astype(int), 0, 2 * H - 1), np.clip((px * 2).astype(int), 0, 2 * Wd - 1)]
    z = z + np.maximum(0, (np.where(fl > -1, fl, at - 1) - at) * S + p.get('off', 1.5)).reshape(z.shape)
    col = GX + mid if front else views['back']['cx'] + fv['cx'] - mid - GX
    into = depth(np.stack([col, GY], -1).reshape(-1, 2)).reshape(z.shape) > 0
    for j in range(len(gx)):
        i = np.nonzero(into[:, j])[0]
        if len(i) > 2:
            h = [i[0]]
            for q in i[1:]:
                while len(h) > 1 and (z[h[-1], j] - z[h[-2], j]) * (q - h[-2]) <= (z[q, j] - z[h[-2], j]) * (h[-1] - h[-2]):
                    h.pop()
                h.append(q)
            z[i, j] = np.interp(i, h, z[h, j])
    z = z[tuple(ndi.distance_transform_edt(~into, return_distances=False, return_indices=True))]
    z = np.maximum(ndi.gaussian_filter(z, 2), z - 1)
    z = ndi.map_coordinates(z, [Q[:, 1] - gy[0], X - gx[0]], order=1, mode='nearest')
    d = depth(Q)
    puff = p['bulge'] * np.sqrt(1 - (1 - np.clip(d / 7, 0, 1)) ** 2)
    n = len(Q)
    P = np.vstack([place(X, Q[:, 1], sg * (z + puff)), place(X, Q[:, 1], sg * (z - np.minimum(1.2, d)))])
    return dict(p, P=P, F=np.vstack([F, F[:, ::-1] + n]), Q=np.vstack([Q, Q]), lo=lo - 3, hi=hi + 3)


pieces = [piece(p) for p in spec['pieces']]

# --- cut the body -------------------------------------------------------------------------------------------------------
attrs = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
extra = {k: [] for k in attrs}


def clip(F, row, keep):
    """cut the faces that cross a row; keep = -1 above it, 1 below. The new corners are blends of the old"""
    inside_ = (row_b[F] - row) * keep > 0
    cross = inside_.any(1) & ~inside_.all(1) & ~arm[F].any(1)
    out = [F[~cross & (inside_.all(1) | arm[F].any(1))]]
    n0 = len(BP) + sum(map(len, extra['POSITION']))
    new = []

    def corner(a, b):
        f = (row - row_b[a]) / (row_b[b] - row_b[a])
        new.append((a, b, f))
        return n0 + len(new) - 1
    more = []
    for tri, ins in zip(F[cross], inside_[cross]):
        i = int(np.argmax(ins)) if ins.sum() == 1 else int(np.argmin(ins))
        a, b, c = tri[i], tri[(i + 1) % 3], tri[(i + 2) % 3]
        ab, ac = corner(a, b), corner(a, c)
        more += [[a, ab, ac]] if ins.sum() == 1 else [[ab, b, c], [ab, c, ac]]
    if new:
        a, b, f = (np.array(x) for x in zip(*new))
        f = f[:, None]
        for k, v in attrs.items():
            if k.startswith('JOINTS'):
                continue
            if k.startswith('WEIGHTS'):
                full = np.zeros((len(a), len(names)))
                for src_, w in ((a, 1 - f), (b, f)):
                    for q in range(4):
                        np.add.at(full, (np.arange(len(a)), BJ[src_, q]), (BW[src_, q:q + 1] * w)[:, 0])
                j = np.argsort(-full, 1)[:, :4]
                w = np.take_along_axis(full, j, 1)
                extra['JOINTS_0'].append(np.where(w > 0, j, 0))
                extra[k].append(w / w.sum(1, keepdims=True))
            else:
                extra[k].append(v[a] * (1 - f) + v[b] * f)
        out.append(np.array(more))
    return np.vstack(out)


upper = row_b[BF].min(1) < cut['top'] + 60
kept = np.vstack([clip(BF[upper], cut['top'], -1), clip(BF[~upper], cut['bottom'], 1)])
extra = {k: np.concatenate(v) for k, v in extra.items()}
row_all = np.r_[row_b, fv['bot'] - (extra['POSITION'][:, 1] + off[1]) * S]
arm_all = np.r_[arm, np.zeros(len(extra['POSITION']), bool)]
pos_all = np.vstack([BP, extra['POSITION'] + off])
# loose shards of the old skirt above and below the cut: small pieces that touch it (the UV atlas splits vertices: weld)
weld = np.unique(np.round(pos_all, 6), axis=0, return_inverse=True)[1].ravel()
Fw = weld[kept]
lb = connected_components(coo_matrix((np.ones(2 * len(Fw)), (np.r_[Fw[:, 0], Fw[:, 1]], np.r_[Fw[:, 1], Fw[:, 2]])),
                                     (weld.max() + 1,) * 2), directed=False)[1][Fw[:, 0]]
near = (row_all[kept] > cut['top'] - 25).all(1) & (row_all[kept] < cut['bottom'] + 25).all(1) & ~arm_all[kept].any(1)
kept = kept[~((np.bincount(lb)[lb] < 400) & near)]
old = np.setdiff1d(np.arange(len(BP)), np.unique(kept))
src = old[(np.isin(BJ[old], [names.index(n) for n in ('hips', 'spine', 'thigh.L', 'thigh.R')]) * BW[old]).sum(1) > 0.7]
rep['body faces'] = [int(len(BF)), int(len(kept))]
use = np.unique(kept)
body = {k: np.concatenate([v, extra[k].astype(v.dtype)])[use] for k, v in attrs.items()}
body['NORMAL'] /= np.linalg.norm(body['NORMAL'], axis=1, keepdims=True)
kept = np.searchsorted(use, kept)


def weights(P, grid=None):
    """from the removed skirt, over the joints of the hips and thighs; grid = (rows, points around) to smooth over"""
    use = [names.index(n) for n in ('hips', 'spine', 'thigh.L', 'thigh.R')]
    dense = np.stack([(BW[src] * (BJ[src] == j)).sum(1) for j in use], 1)
    dist, i = cKDTree(BP[src]).query(P, k=24)
    w = 1 / (dist + 0.004) ** 2
    out = (dense[i] * w[..., None]).sum(1) / w.sum(1)[:, None]
    if grid:
        out = ndi.gaussian_filter(out.reshape(*grid, 4), (1, grid[1] / 40, 0), mode=('nearest', 'wrap', 'nearest')).reshape(-1, 4)
    out = np.where(out < 1e-4, 0, out)
    return np.where(out > 0, use, 0), out / out.sum(1, keepdims=True)


# --- texture ------------------------------------------------------------------------------------------------------------
UW = args.width
up = 4
big = np.asarray(Image.fromarray((np.clip(ref, 0, 1) * 255).astype(np.uint8)).resize((Wd * up, H * up), Image.LANCZOS)).astype(float) / 255


def colour(px, py):
    return np.stack([ndi.map_coordinates(big[..., k], [py * up - 0.5, px * up - 0.5], order=1, mode='nearest') for k in range(3)], -1)


occl = shell + [trimesh.Trimesh(p['P'], p['F'], process=False) for p in pieces]
zb = {k: ndi.minimum_filter(refviews.zbuffer(views, k, fx[k], occl, (H, Wd), 2), 3) for k in views}
ut = (np.arange(UW) + 0.5) / UW * 2 * np.pi


def seam(cost, a_ok, b_ok, lo, hi):
    """for every row the texel between lo and hi where view a ends and b begins: shortest path over the difference"""
    c = cost[:, lo:hi].copy()
    bad = np.cumsum((~a_ok & b_ok)[:, lo:hi], 1) + np.cumsum((~b_ok & a_ok)[:, lo:hi][:, ::-1], 1)[:, ::-1]
    c = c + 0.15 * bad
    acc = c.copy()
    for i in range(1, len(c)):
        acc[i] += ndi.minimum_filter1d(acc[i - 1], 5, mode='constant', cval=1e9)
    j = np.empty(len(c), int)
    j[-1] = acc[-1].argmin()
    for i in range(len(c) - 2, -1, -1):
        a = max(0, j[i + 1] - 2)
        j[i] = a + acc[i, a:j[i + 1] + 3].argmin()
    return j + lo


def fill(img, known, few=0.4):
    """columns that are mostly seen: gaps from above and below (the pleats run down); other columns as a whole from a
    piece of the tier that is seen, so that every pleat stays in one piece"""
    live = known.mean(1) > 0.1
    good = known[live].mean(0) > few
    good = ndi.binary_opening(np.r_[good, good, good], np.ones(9))[UW:2 * UW]
    out = img.copy()
    rows_ = np.arange(len(img))
    for u in np.nonzero(good)[0]:
        k = np.nonzero(known[:, u])[0]
        out[:, u] = img[k[np.abs(rows_[:, None] - k).argmin(1)], u]
    share = ndi.gaussian_filter1d(good.astype(float), 2, mode='wrap')
    blur = ndi.gaussian_filter1d(out * good[None, :, None], 2, axis=1, mode='wrap') / np.maximum(share, 1e-3)[None, :, None]
    out = np.where((~known & good)[..., None], blur, out)
    base = out.copy()
    for a, b, j in patches_for(good, UW, lambda i, j: np.abs(base[live, i] - base[live, j]).mean()):
        new = base[:, j]
        t = np.arange(len(j))
        w0, w1 = np.clip(1 - t / 10, 0, 1)[None, :, None], np.clip(1 - t[::-1] / 10, 0, 1)[None, :, None]
        new = new * (1 - w0) * (1 - w1) + base[:, [a % UW]] * w0 + base[:, [b % UW]] * w1 * (1 - w0)
        out[:, (a + t[1:-1]) % UW] = new[:, 1:-1]
    return out


def strip(t):
    h = t['tex']
    vv = np.interp((np.arange(h) + 0.5) / h, t['v'], np.arange(len(t['v'])))
    grid = np.concatenate([t['P'], t['P'][:, :1]], 1)
    ij = np.meshgrid(vv, ut / (2 * np.pi) * N, indexing='ij')
    P = np.stack([ndi.map_coordinates(grid[..., k], ij, order=1) for k in range(3)], -1)
    frac = np.broadcast_to(((np.arange(h) + 0.5) / h)[:, None], (h, UW))
    col, ok = {}, {}
    for k in views:
        px, py, z = refviews.to_px(views, k, P.reshape(-1, 3), fx[k])
        ix, iy = np.clip(px.astype(int), 0, Wd - 1), np.clip(py.astype(int), 0, H - 1)
        m = ground[k] & own[t['own']]
        if t['own'] == 'any':  # greys may be the backdrop shining through at an outline: keep the full distance
            m &= views[k]['sample']
        good = m[iy, ix] & (z >= zb[k][np.clip((py * 2).astype(int), 0, 2 * H - 1), np.clip((px * 2).astype(int), 0, 2 * Wd - 1)] - 0.006)
        good = good.reshape(h, UW)
        if t['own'] == 'red':  # not the black ruffle at the hem, nor the overskirt's at the top
            good &= isred[iy, ix].reshape(h, UW) | ((frac > 0.3) & (frac < 0.86))
        elif t['own'] == 'over':  # not the red skirt at the hem
            good &= (a_[iy, ix] < 15).reshape(h, UW) | (frac < 0.74)
        good &= np.cos(ut - np.radians(WHOLE[k])) > 0.2
        ok[k] = ndi.binary_erosion(ndi.binary_opening(good, np.ones((3, 3))), np.ones((5, 3)), border_value=1)
        col[k] = colour(px, py).reshape(h, UW, 3)
    seq = ['front', 'side', 'back', 'mside']
    out, known = np.zeros((h, UW, 3)), np.zeros((h, UW), bool)
    cuts = []
    for n, k in enumerate(seq):
        b = seq[(n + 1) % 4]
        diff = ndi.gaussian_filter(np.abs(col[k] - col[b]).sum(-1), 1)
        shift = n * UW // 4
        roll = [np.roll(x, -shift, 1) for x in (diff, ok[k], ok[b])]
        cut_ = seam(*roll, int(UW * 26 / 360), int(UW * 64 / 360)) + shift
        cuts.append(cut_)
        # level the two sides: what is left of a difference in tone runs out over 14 degrees on either side
        near = (cut_[:, None] + np.arange(-6, 7)) % UW
        i = np.arange(h)[:, None]
        both = (ok[k] & ok[b])[i, near]
        gap = ((col[k] - col[b])[i, near] * both[..., None]).sum(1)
        w = ndi.gaussian_filter1d(both.sum(1).astype(float), 4)
        gap = ndi.gaussian_filter1d(gap, 4, axis=0) / np.maximum(w, 1)[:, None]
        rel = (np.arange(UW)[None] - cut_[:, None] + UW // 2) % UW - UW // 2
        ramp = np.clip(1 - np.abs(rel) / (UW * 14 / 360), 0, 1)[..., None] * gap[:, None] / 2
        col[k], col[b] = col[k] - ramp, col[b] + ramp
    for n, k in enumerate(seq):
        d0, d1 = cuts[n - 1] - (UW if n == 0 else 0), cuts[n]
        x = np.arange(UW)[None]
        c = n * UW // 4
        rel = (x - c + UW // 2) % UW - UW // 2
        w = np.clip(np.minimum(rel - (d0 - c)[:, None], (d1 - c)[:, None] - rel) / 8 + 0.5, 0, 1) * ok[k]
        out += col[k] * w[..., None]
        known |= w > 0.02
        col[k] = w
    tot = sum(col[k] for k in seq)
    out = out / np.maximum(tot, 1e-6)[..., None]
    rep['seen ' + t['name']] = round(float(known.mean()), 2)
    return fill(out, known, t.get('few', 0.4))


strips = []
for t in tiers:
    if 'shade' in t:  # the lining: the ruffle over it, darker
        i = np.linspace(len(strips[-1]) // 2, len(strips[-1]) - 1, t['tex']).round().astype(int)
        strips.append(np.roll(strips[-1][i], UW // 37, 1) * t['shade'])
    else:
        strips.append(strip(t))
height = sum(len(s) + 4 for s in strips)
patches, x, y, line = [], 4, height + 4, 0
Z4 = 4
for p in pieces:
    w, h = (np.ceil(p['hi'] - p['lo']) * Z4).astype(int)
    if x + w + 4 > UW:
        x, y, line = 4, y + line + 4, 0
    X, Y = np.meshgrid(p['lo'][0] + (np.arange(w) + 0.5) / Z4, p['lo'][1] + (np.arange(h) + 0.5) / Z4)
    im = colour(X, Y)
    m = Image.new('L', (int(w), int(h)))
    ImageDraw.Draw(m).polygon([tuple((np.array(q) - p['lo']) * Z4) for q in p['outline']], fill=255)
    m = ndi.binary_erosion(np.asarray(m) > 0, iterations=3)
    near_ = ndi.distance_transform_edt(~m, return_distances=False, return_indices=True)
    patches.append((x, y, im[near_[0], near_[1]]))
    p['at'] = (x, y)
    x, line = x + w + 4, max(line, h)
AH = int(np.ceil((y + line + 4) / 64) * 64)
atlas = np.tile(np.array([0.13, 0.105, 0.115]), (AH, UW, 1))
y = 0
for t, s in zip(tiers, strips):
    atlas[y:y + 2], atlas[y + 2 + len(s):y + 4 + len(s)] = s[0], s[-1]
    atlas[y + 2:y + 2 + len(s)] = s
    t['at'] = y + 2
    y += len(s) + 4
for x, y, im in patches:
    atlas[y:y + im.shape[0], x:x + im.shape[1]] = im
img = Image.fromarray((np.clip(atlas, 0, 1) * 255).round().astype(np.uint8))
if args.atlas:
    img.save(args.atlas)
jpg = io.BytesIO()
img.save(jpg, 'JPEG', quality=args.quality, subsampling=0)

# --- meshes -------------------------------------------------------------------------------------------------------------
V, F, UV, J, W = [], [], [], [], []


def push(P, f, uv, jw):
    F.append(np.asarray(f) + sum(map(len, V)))
    V.append(P)
    UV.append(uv)
    J.append(jw[0])
    W.append(jw[1])


uu = np.arange(N + 1) / N
for t in tiers:
    m = len(t['v'])
    j, w = weights(t['P'].reshape(-1, 3), (m, N))
    wrap = np.r_[np.arange(N), 0]
    uv = np.stack([np.tile(uu, (m, 1)), np.repeat(((t['at'] + t['v'] * t['tex']) / AH)[:, None], N + 1, 1)], -1)
    push(t['P'][:, wrap].reshape(-1, 3), quads(m, N), uv.reshape(-1, 2),
         (j.reshape(m, N, 4)[:, wrap].reshape(-1, 4), w.reshape(m, N, 4)[:, wrap].reshape(-1, 4)))
# dark ceiling between the inner tier and the thighs
t = tiers[-1]
ring = np.stack([place(r * np.sin(th), np.full(N, y), r * ratio(y) * np.cos(th)) for r, y in ((t['R'][0].mean(), 440), (90, 436), (4, 434))])
push(ring[:, np.r_[np.arange(N), 0]].reshape(-1, 3), quads(3, N), np.full((3 * (N + 1), 2), [2 / UW, (AH - 2) / AH]),
     tuple(a.reshape(3, N, 4)[:, np.r_[np.arange(N), 0]].reshape(-1, 4) for a in weights(ring.reshape(-1, 3), (3, N))))
# the dark inside of the skirt that the drawings show between the legs
w, y0_, y1_ = spec['between']
X, Y = np.meshgrid(np.linspace(-w, w, 9), np.linspace(y0_, y1_, 9))
P = place(X, Y, spec['between_z'] + 0 * X).reshape(-1, 3)
push(P, quads(9, 8), np.full((81, 2), [2 / UW, (AH - 2) / AH]), weights(P))
for p in pieces:
    uv = ((p['Q'] - p['lo']) * Z4 + np.array(p['at'])) / [UW, AH]
    push(p['P'], p['F'], uv, weights(p['P']))
P, F_ = np.vstack(V), np.vstack(F)

# --- thighs -------------------------------------------------------------------------------------------------------------
# the generated legs are clean tubes up to the crotch, only their colour is not: follow the outline row by row upwards
TV, TF, TJ, TW = [], [], [], []
M = 96
fi = np.arange(M) * 2 * np.pi / M
rows_t = np.arange(cut['bottom'] + 2, cut['thigh_top'] - 1, -1.0)


for sign in (1, -1):
    ring, r = [], None
    for row in rows_t:
        q = section(row)
        if r is None:  # the shards of the skirt around are farther out
            first = section(row + 8)
            first = first[(first[:, 0] - x0) * sign > 0]
            c = (first.min(0) + first.max(0)) / 2
            q = q[np.hypot(q[:, 0] - c[0], q[:, 2] - c[2]) * S < 36]
        ang, rad = np.arctan2(q[:, 0] - c[0], q[:, 2] - c[2]), np.hypot(q[:, 0] - c[0], q[:, 2] - c[2]) * S
        away = np.abs((ang[None] - fi[:, None] + np.pi) % (2 * np.pi) - np.pi)
        if r is None:
            r = rad[away.argmin(1)]
        gap = np.where(away < np.pi / M * 1.5, np.abs(rad[None] - r[:, None]), 99)
        k = gap.argmin(1)
        r = np.where(gap.min(1) < 2.5, rad[k], r)
        r = ndi.gaussian_filter1d(r, 1, mode='wrap')
        out = np.stack([np.sin(fi), 0 * fi, np.cos(fi)], 1)
        ring.append(c * [1, 0, 1] + [0, (fv['bot'] - row) / S, 0]
                    + (r / S - 0.2 / S * (row > cut['bottom']))[:, None] * out)
        move = 0.5 * (ring[-1].min(0) + ring[-1].max(0)) - c  # keep to the middle of the leg
        new = c + move * [1, 0, 1]
        p = ring[-1] - new
        o = np.argsort(np.arctan2(p[:, 0], p[:, 2]))
        r = np.interp(fi, np.arctan2(p[:, 0], p[:, 2])[o] % (2 * np.pi), np.hypot(p[:, 0], p[:, 2])[o] * S, period=2 * np.pi)
        c = new
    T = np.stack(ring)
    f = quads(len(T), M)[:, ::-1]
    f = (f // (M + 1)) * M + (f % (M + 1)) % M
    TF.append(f + sum(map(len, TV)))
    TV.append(T.reshape(-1, 3))
    i = cKDTree(BP).query(TV[-1])[1]
    TJ.append(BJ[i])
    TW.append(BW[i])
TV, TF = np.vstack(TV), np.vstack(TF)
tm = trimesh.Trimesh(TV, TF, process=False)
yy = np.arange(H)[:, None]
vv = {k: dict(views[k], sample=views[k]['sample'] & ~isred & (yy > np.nan_to_num(lowest[k], nan=cut['bottom']) + 1)) for k in views}
c, w = refviews.gather(ref, vv, TV, np.asarray(tm.vertex_normals), occl + [tm], BP, 3, graze=0.15)
c = c / np.maximum(w, 1e-9)[:, None]
row_t = fv['bot'] - TV[:, 1] * S
c = np.clip(spread(c, (w > 1e-4) & (row_t > 460), tm.edges_unique), 0, 1)

for k, v in body.items():
    prim['attributes'][k] = g.add(v, 34962, bounds=k == 'POSITION')
prim['indices'] = g.add(kept.astype('<u4').ravel(), 34963)
g.add_mesh('A39 thighs', TV - off, TF, c, np.vstack(TJ), np.vstack(TW), 'A1 projected body')
g.add_mesh('A39 skirt', P - off, F_, None, np.vstack(J), np.vstack(W), 'A1 projected body', uv=np.vstack(UV), image=jpg.getvalue())
g.pack()
g.save(args.out)
rep['A39 skirt'] = dict(vertices=len(P), faces=len(F_), atlas=[UW, AH], jpeg_kb=len(jpg.getvalue()) // 1024)
print('skirt', json.dumps(rep))
if args.report:
    json.dump(rep, open(args.report, 'w'), indent=1)
