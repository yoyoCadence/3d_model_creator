"""A40: the legs from the hem of the skirt to the top of the boots as clean tubes, with lace, band, garter strap and bow.

Usage: python legs.py turnaround.png in.glb out.glb [--spec legs.json] [--report r.json] [--atlas a.png]
in.glb is the result of skirt.py. The generated legs have three faults that the drawn directions hide: no view shows the
inner side, so the picture there is smeared from the front and the back; the bows beside the stocking tops are torn
shards; and the thighs carry weights of the hips (they were fused with the skirt), so a walking leg folds at the stocking
top instead of the hip and the knee.
- each leg is a stack of ring tiers (skin, stocking, band, lace) from its outline in the front and the side view;
- the side view colours the outer and the inner side: a leg is the same from both, apart from the bow, which is a mesh of
  its own; the upper edge of the lace follows the drawn scallops;
- strap and bow are ribbons cut out along their drawn outline; the bow is set up from its place in both views;
- weights are written from the skeleton: thigh, then shin, with the change at the knee.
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
from scipy.spatial import Delaunay
from skimage.color import rgb2lab

import refviews
from glbedit import Glb
from rings import blend, clip, fill, quads, surface

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=os.path.join(HERE, 'legs.json'))
ap.add_argument('--width', type=int, default=640, help='texels around a leg')
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--quality', type=int, default=92)
ap.add_argument('--report', default=None)
ap.add_argument('--atlas', default=None, help='also write the texture here')
args = ap.parse_args()

spec = json.load(open(args.spec))
ref, loaded = refviews.load(args.ref, mirror=True)
views = refviews.edges(loaded)  # all columns and rows here count from the edge of the picture
soft = np.stack([ndi.gaussian_filter(ref[..., k], 0.6) for k in range(3)], -1)
lab = rgb2lab(np.clip(soft, 0, 1))
L, a_ = lab[..., 0], lab[..., 1]
fv, sv = views['front'], views['side']
S = fv['bot'] - fv['top']
H, Wd = ref.shape[:2]
UW = args.width
rep = {}

g = Glb(args.src)
prim = g.mesh('A1 projected body')['primitives'][0]
off = np.array([args.dx, 0, args.dz])
attrs = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
BP = attrs['POSITION'].astype(float) + off
BF = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(np.int64)
names = [g.d['nodes'][j]['name'] for j in g.d['skins'][0]['joints']]
fx = {k: refviews.feet_x(loaded, k, BP) for k in views}


def place(front, row, side, left, mirror=spec['mirror']):
    """column of the right leg in the front view, row, column in the side view -> model frame"""
    front = mirror - np.asarray(front, float) if left else np.asarray(front, float)
    x = (front - fv['cx']) / S + fx['front']
    z = -((np.asarray(side, float) - sv['cx']) / S + fx['side'])
    return np.stack(np.broadcast_arrays(x, (fv['bot'] - np.asarray(row, float)) / S, z), -1)


# --- which pixels colour what -------------------------------------------------------------------------------------------
red = a_ > 20
red &= (np.arange(H) > 480)[:, None]
bow = ndi.binary_dilation(red, iterations=2)
near = {k: ndi.binary_dilation(views[k]['sample'], iterations=1) for k in views}


def covered(k):
    """pixels of a view that show a ribbon lying on the tiers (spec 'hide'; in the front view for both legs)"""
    m = Image.new('L', (Wd * 4, H * 4))
    d = ImageDraw.Draw(m)
    for q in spec.get('hide', {}).get('side' if k == 'mside' else k, []):
        q = np.array(q, float)
        for o in [q, np.c_[spec['drawn']['mirror'] - q[:, 0], q[:, 1]]] if k == 'front' else [np.c_[Wd - 1 + s0 - q[:, 0], q[:, 1]] if k == 'mside' else q]:
            d.polygon([tuple(x) for x in o * 4], fill=255)
    return ndi.binary_dilation(np.asarray(m.resize((Wd, H), Image.BOX)) > 60)


s0 = refviews.SEG['side'][0]
hide = {k: covered(k) for k in views}
below = (np.arange(H) > spec.get('boot', H))[:, None]
own = {'skin': (L > 55) & (a_ > 3), 'cloth': (L < 52) & ~bow & ~below, 'band': (L < 24) & ~bow, 'lace': (L < 75) & ~bow, 'boot': np.ones((H, Wd), bool),
       'frill': (L < 45) & (a_ < 9)}


def drawn_top(k, col):
    """the first dark row of the lace in a column; None beside the strap and the bow"""
    x = int(np.clip(col, 0, Wd - 1))
    y = np.arange(478, 494)
    dark = (L[y, x] < 50) & near[k][y, x]
    i = int(dark.argmax())
    if not i or bow[y, x].any():
        return None
    return y[i] + 0.5 - (50 - L[y[i], x]) / max(L[y[i - 1], x] - L[y[i], x], 1)


ORDER = dict(left=['front', 'side', 'back', 'side'], right=['front', 'mside', 'back', 'mside'])
up = 4
big = np.asarray(Image.fromarray((np.clip(ref, 0, 1) * 255).astype(np.uint8)).resize((Wd * up, H * up), Image.LANCZOS)).astype(float) / 255


def colour(px, py):
    return np.stack([ndi.map_coordinates(big[..., k], [py * up - 0.5, px * up - 0.5], order=1, mode='nearest') for k in range(3)], -1)


def pixels(k, P):
    px, py, _ = refviews.to_px(views, k, P.reshape(-1, 3), fx[k])
    return px.reshape(P.shape[:-1]), py.reshape(P.shape[:-1])


def table(rows, at):
    """a table [key, values ...] at the keys `at`, smooth and without overshoot"""
    o = np.array(rows, float)
    return PchipInterpolator(o[:, 0], o[:, 1:], extrapolate=True)(np.clip(at, o[0, 0], o[-1, 0]))


def bent(x, p):
    return np.sign(x) * np.abs(x) ** (2 / p)


def plan(q, th, power=(2, 2), narrow=0, cut=None):
    """columns in the front and in the side view around a section with the edges q = (outer, inner, front, back);
    power of the front and the back half: 2 = ellipse, higher = boxier; narrow 0 .. 1 = how much of the drawn narrowing
    towards the heel (spec 'width') applies; cut = nothing in front of this column of the side view"""
    cf, hf, cs, hs = (q[..., 0] + q[..., 1]) / 2, (q[..., 1] - q[..., 0]) / 2, (q[..., 2] + q[..., 3]) / 2, (q[..., 3] - q[..., 2]) / 2
    pw = np.where(np.cos(th) > 0, power[0], power[1])
    side = cs - hs * bent(np.cos(th), pw)
    out = hf * bent(np.sin(th), pw)
    if cut is not None:
        c = np.clip((cs - cut) / hs, 0, 1)
        out = np.where(side < cut, np.clip(out, *(hf * (1 - c ** power[0]) ** (1 / power[0]) * [[[-1]], [[1]]])), out)
        side = np.maximum(side, cut)
    if 'width' in spec:
        out = out * (1 + narrow * (table(spec['width'], side)[..., 0] - 1))
    return cf - out, side


def ring(t, left):
    """grid of rows x points; th = 0 front, 90 degrees outer side. Returns points and the height 0 .. 1 of the rows"""
    n = t['seg']
    th = np.arange(n) * 2 * np.pi / n
    if 'wall' in t:  # upright between two lines that are drawn in the side view; outline at the top and at the bottom
        v = np.linspace(0, 1, t['wall'] + 1)
        q = np.array(t['outline'], float)
        front, side = plan((q[0] * (1 - v[:, None]) + q[1] * v[:, None])[:, None], th, t['power'], 1)
        y0, y1 = (table(spec[t[k][0]], side)[..., 0] + t[k][1] for k in ('from', 'to'))
        return place(front, y0 * (1 - v[:, None]) + y1 * v[:, None], side, left), v
    o = np.array(t['outline'], float)
    if 'rows' in t:  # [row, step]: from this row on
        rows = np.concatenate([np.arange(a, b, st) for (a, st), (b, _) in zip(t['rows'][:-1], t['rows'][1:])] + [[t['rows'][-1][0]]])
    else:
        rows = np.linspace(o[0, 0], o[-1, 0], max(5, int((o[-1, 0] - o[0, 0]) / 4)) + 1)
    v = (rows - rows[0]) / (rows[-1] - rows[0])

    def at(Y):
        q = PchipInterpolator(o[:, 0], o[:, 1:], extrapolate=True)(Y)
        pw = np.moveaxis(table(t['power'], Y), -1, 0) if 'power' in t else (2, 2)
        narrow = table(t['narrow'], Y)[..., 0] if 'narrow' in t else 0
        if 'waves' in t:  # number, px outwards, px up and down; from nothing at the last row to all at the first
            w, out, up_ = t['waves']
            wave = (0.7 * np.sin(w * th + 0.8 * np.sin(2 * th)) + 0.3 * np.sin((2 * w - 3) * th)) * (1 - v[:, None]) ** 1.5
            q = q + out * wave[..., None] * [-1, 1, -1, 1]
            Y = Y + up_ * np.roll(wave, 2, axis=1)
        front, side = plan(q, th, pw, narrow, t.get('front'))
        if 'dome' in t:  # the toe cap is lower at its sides
            px, c0, c1 = t['dome']
            half = (q[..., 1] - q[..., 0]) / 2
            Y = Y + px * np.clip((c1 - side) / (c1 - c0), 0, 1) * np.abs((front - (q[..., 0] + q[..., 1]) / 2) / half) ** 3
        if 'to' in t:
            Y = np.minimum(Y, table(spec[t['to'][0]], side)[..., 0] + t['to'][1])
        return place(front, Y, side, left)
    Y = np.repeat(rows[:, None], n, 1)
    if t.get('top') == 'lace':  # the drawn scallops, from the views that face the place
        P0 = at(Y)[0]
        num, den = np.zeros(n), np.zeros(n)
        for q, k in enumerate(ORDER['left' if left else 'right']):
            face = np.cos(th - q * np.pi / 2)
            cx = pixels(k, P0)[0]
            for i in np.nonzero(face > 0.35)[0]:
                y = drawn_top(k, cx[i])
                if y is not None:
                    num[i] += y * face[i] ** 6
                    den[i] += face[i] ** 6
        ok = den > 0
        top = np.interp(np.arange(n), np.nonzero(ok)[0], num[ok] / den[ok], period=n)
        top = ndi.gaussian_filter1d(ndi.median_filter(top, 3, mode='wrap'), 0.6, mode='wrap')
        rep['lace top %s' % ('left' if left else 'right')] = [round(float(top.min()), 1), round(float(top.max()), 1), round(float(ok.mean()), 2)]
        Y = top + v[:, None] * (rows[-1] - top)
    P = at(Y)
    if 'rows' in t:  # texels by the length of the surface, not by its height: the top of the foot is nearly level
        v = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1))]
        v /= v[-1]
    return P, v


def strip(t, P, v, left):
    h = t['tex']
    Q = surface(P, v, h, UW)
    ut = (np.arange(UW) + 0.5) / UW * 2 * np.pi
    col, ok = [], []
    for q, k in enumerate(ORDER['left' if left else 'right']):
        px, py = pixels(k, Q)
        px = px + spec.get('drawn', {}).get(k, 0)
        ix, iy = np.clip(px.astype(int), 0, Wd - 1), np.clip(py.astype(int), 0, H - 1)
        good = ((views[k]['sample'] if t['own'] == 'cloth' else near[k]) & own[t['own']])[iy, ix] & (np.cos(ut - q * np.pi / 2) > t.get('facing', 0.2)) & ~hide[k][iy, ix]
        good &= k not in t.get('skip', [])
        good = ndi.binary_opening(good, np.ones((3, 3)))
        ok.append(ndi.binary_erosion(good, np.ones((3, 3)), border_value=1))
        col.append(colour(px, py))
    more = []
    if 'window' in t:  # rows of [row, first and last degree of the seam front - side, first and last of the seam back - side]
        a, b, c, d = table(t['window'], fv['bot'] - Q[:, 0, 1] * S).T
        more = [np.stack([[a, b], [90 - d, 90 - c], [c, d], [90 - b, 90 - a]]).transpose(2, 0, 1)]
    out, known = blend(col, ok, *more)
    rep['seen %s %s' % (t['name'], 'left' if left else 'right')] = round(float(known.mean()), 2)
    if 'plain' in t:  # what a ribbon covers takes the dark tone of its column between these rows
        y = fv['bot'] - Q[..., 1].mean(1) * S
        some = ndi.gaussian_filter1d(np.quantile(out[(y > t['plain'][0]) & (y < t['plain'][1])], 0.35, axis=0), 8, axis=0, mode='wrap')
        w = ndi.gaussian_filter(np.where(known, 1.0, 0), 1.5, mode=('nearest', 'wrap'))[..., None]
        w = np.where(known[..., None], np.clip(2 * w - 1, 0, 1), 0)
        out, known = out * w + some * (1 - w), known | (y > t['plain'][2])[:, None] & (y < t['plain'][3])[:, None]
    out = fill(out, known, t.get('few', 0.4))
    if 'even' in t:  # each view is drawn darker towards its outline: four dark stripes down the leg
        low = ndi.gaussian_filter(out.mean(-1), (12, UW / 30), mode=('nearest', 'wrap'))
        out = out * ((low.mean(1, keepdims=True) / low) ** t['even'])[..., None]
    return out


# --- ribbons ------------------------------------------------------------------------------------------------------------
def sheet(outline, hole=None, step=0.8):
    """triangles of a polygon with a hole: points, faces and the distance of each point from the edge"""
    def even(poly):
        o = np.array(poly + poly[:1], float)
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(o, axis=0).T))]
        q = np.linspace(0, s[-1], int(s[-1] / step) + 1)[:-1]
        return np.stack([np.interp(q, s, o[:, k]) for k in (0, 1)], 1)
    rims = [even(p) for p in (outline, hole) if p]
    B = np.vstack(rims)
    lo, hi = B.min(0) - 1, B.max(0) + 1
    im = Image.new('L', tuple(int(x) for x in (hi - lo) * 16 + 1))
    d = ImageDraw.Draw(im)
    d.polygon([tuple(x) for x in (np.array(outline) - lo) * 16], fill=255)
    if hole:
        d.polygon([tuple(x) for x in (np.array(hole) - lo) * 16], fill=0)
    dist = ndi.distance_transform_edt(np.asarray(im) > 0) / 16

    def depth(Q):
        i = np.clip(((Q - lo) * 16).round().astype(int), 0, np.array(dist.shape)[::-1] - 1)
        return dist[i[:, 1], i[:, 0]]
    G = np.stack(np.meshgrid(np.arange(lo[0], hi[0], step), np.arange(lo[1], hi[1], step)), -1).reshape(-1, 2)
    Q = np.vstack([B, G[depth(G) > 0.45 * step]])
    F = Delaunay(Q).simplices
    F = F[depth(Q[F].mean(1)) > 0.02]
    e = Q[F]
    p1, p2 = e[:, 1] - e[:, 0], e[:, 2] - e[:, 0]
    turn = p1[:, 0] * p2[:, 1] - p1[:, 1] * p2[:, 0]
    F = np.where(turn[:, None] > 0, F[:, ::-1], F)[np.abs(turn) > 1e-6]
    d = depth(Q)
    d[:len(B)] = 0
    return Q, F, d


Z4 = 5


def picture(outline, view, left, want, mirror=spec['mirror'], deep=1e9):
    """the drawn pixels around a polygon, every texel that is not `want` replaced by its nearest neighbour that is; further
    inside than `deep` px every texel counts"""
    o = np.array(outline, float)
    lo, hi = np.floor(o.min(0)) - 1, np.ceil(o.max(0)) + 1
    w, h = ((hi - lo) * Z4).astype(int)
    X, Y = np.meshgrid(lo[0] + (np.arange(w) + 0.5) / Z4, lo[1] + (np.arange(h) + 0.5) / Z4)
    if view == 'front' and left:
        X = mirror - X
    c = colour(X, Y)
    good = want[np.clip(Y.astype(int), 0, H - 1), np.clip(X.astype(int), 0, Wd - 1)]
    m = Image.new('L', (int(w), int(h)))
    ImageDraw.Draw(m).polygon([tuple((q - lo) * Z4) for q in o], fill=255)
    inner = ndi.distance_transform_edt(np.asarray(m) > 0)
    good = (good & (inner > 2)) | ((inner > deep * Z4) & (rgb2lab(c)[..., 0] < 55))
    i = ndi.distance_transform_edt(~good, return_distances=False, return_indices=True)
    return c[i[0], i[1]], lo


def lay(p, left):
    """a ribbon cut out of the front view (the right leg, for both), wrapped around the tier p['on'] at a distance"""
    Q, f, d = sheet(p['outline'], step=1.0)
    im, lo = picture(p['outline'], 'front', False, red & fv['sample'], deep=p['deep'])
    blocks.append(im)
    tex = (len(blocks) - 1, (Q[:, 0] - lo[0]) * Z4, (Q[:, 1] - lo[1]) * Z4)
    Q = Q - [spec['drawn']['shift'], 0]
    t = next(t for t in spec['tiers'] if t['name'] == p['on'])
    puff = p['bulge'] * np.sqrt(1 - (1 - np.clip(d / 3.5, 0, 1)) ** 2)
    base = table(p['off'], Q[:, 1])[:, 0]
    for lift, face in ((base + puff, f), (base - np.minimum(d, 0.8), f[:, ::-1])):
        q = table(t['outline'], Q[:, 1])
        c, hf, hs = (q[:, 0] + q[:, 1]) / 2, (q[:, 1] - q[:, 0]) / 2 + lift, (q[:, 3] - q[:, 2]) / 2 + lift
        side = (q[:, 2] + q[:, 3]) / 2 - hs * np.sqrt(1 - np.clip(np.abs(Q[:, 0] - c) / hf, 0, 0.97) ** 2)
        if 'stop' in p:
            side = np.minimum(side, table(p['stop'], Q[:, 1])[:, 0])
        push(place(Q[:, 0], Q[:, 1], side, left), face, tex, left)


# --- build both legs ----------------------------------------------------------------------------------------------------
V, F, T, blocks = [], [], [], []


def push(P, f, tex, left):
    """tex = (block number, u, v in texels of the block)"""
    e = P[np.asarray(f)]
    f = np.asarray(f)[np.linalg.norm(np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0]), axis=1) > 1e-10]  # flattened ones
    F.append((f[:, ::-1] if left else f) + sum(map(len, V)))
    V.append(P)
    T.append(np.c_[np.full(len(P), tex[0]), tex[1], tex[2]])


for left in (True, False):
    grids = {}
    for t in spec['tiers']:
        P, v = ring(t, left)
        grids[t['name']] = P
        im = strip(t, P, v, left)
        blocks.append(np.concatenate([im[:, -2:], im, im[:, :2]], 1))
        n = P.shape[1]
        uu, vv = np.meshgrid(2 + np.arange(n + 1) / n * UW, v * t['tex'])
        f = quads(len(v), n)[:, ::-1]
        if 'gap' in t:  # open at the front, this many columns to either side
            f = f[np.abs((f % (n + 1)).mean(1) - n / 2) < n / 2 - t['gap']]
        wrapped = P[:, np.r_[np.arange(n), 0]].reshape(-1, 3)
        push(wrapped, f, (len(blocks) - 1, uu.ravel(), vv.ravel()), left)
        if t.get('inside'):  # a loose edge: the same picture on the inner face
            push(wrapped, f[:, ::-1], (len(blocks) - 1, uu.ravel(), vv.ravel()), left)
        for row_, turn in [(t[k], w) for k, w in (('lid', 1), ('cap', -1)) if k in t]:  # close it at this row of the grid, dark
            edge = P[row_][np.r_[np.arange(n), 0]]
            middle = edge * [0, 1, 1] + [edge[:, 0].min() / 2 + edge[:, 0].max() / 2, 0, 0]
            push(np.vstack([edge, middle]), quads(2, n)[:, ::turn], (-1, np.zeros(2 * n + 2), np.zeros(2 * n + 2)), left)
    ribbons = spec.get('on', [])
    for p in ribbons:  # pieces that lie on a tier
        lay(p, left)
    if 'strap' not in spec:
        continue
    # how far out the tiers reach in the middle of the front, by row
    rows = np.arange(436, 510.0)
    out = np.full(len(rows), -9.0)
    for P in grids.values():
        r, z = fv['bot'] - P[:, 0, 1] * S, P[:, 0, 2]
        out = np.maximum(out, np.interp(rows, r, z, left=-9, right=-9))
    out = np.maximum(ndi.gaussian_filter1d(out, 1.5), out)
    p = spec['strap']
    seen = (np.arange(H) > p['from'])[:, None]  # above, the drawing shows the skirt
    Q, f, d = sheet(p['outline'], step=1.2)
    im, lo = picture(p['outline'], 'front', left, (L < 45) & (a_ < 15) & seen, p['mirror'])
    blocks.append(im)
    tex = (len(blocks) - 1, (Q[:, 0] - lo[0]) * Z4, (Q[:, 1] - lo[1]) * Z4)
    z = np.interp(Q[:, 1], rows, out) + (p['off'] * np.clip(d / 0.8, 0, 1) - 0.3) / S
    push(place(Q[:, 0], Q[:, 1], 0, left, p['mirror']) * [1, 1, 0] + z[:, None] * [0, 0, 1], f, tex, left)
    for p in spec['bow']:
        Q, f, d = sheet(p['outline'], p.get('hole'))
        im, lo = picture(p['outline'], p['view'], left, red)
        blocks.append(im)
        tex = (len(blocks) - 1, (Q[:, 0] - lo[0]) * Z4, (Q[:, 1] - lo[1]) * Z4)
        r, c, o = np.array(p['line'], float).T
        other = np.interp(Q[:, 1], r, o) + p['slope'] * (Q[:, 0] - np.interp(Q[:, 1], r, c))
        fr, sd = (Q[:, 0], other) if p['view'] == 'front' else (other, Q[:, 0])
        fr, sd = fr + spec['bow_in'], sd + spec['bow_in']
        away = np.array([p['slope'], -1.0] if p['view'] == 'front' else [-1.0, p['slope']])
        away /= np.hypot(*away)
        lift = p['bulge'] * np.sqrt(1 - (1 - np.clip(d / 1.6, 0, 1)) ** 2)
        for sg, face in ((1, f), (-1, f[:, ::-1])):
            face = face if p['view'] == 'side' else face[:, ::-1]
            push(place(fr + away[0] * sg * lift, Q[:, 1], sd + away[1] * sg * lift, left), face, tex, left)
    k = spec['knot']
    ball = trimesh.creation.icosphere(subdivisions=2)
    b = ball.vertices * k['radius']
    c45 = np.sqrt(0.5)
    im, lo = picture([[k['front'] - 2, k['row'] - 1.5], [k['front'] + 1.5, k['row'] - 1.5], [k['front'] + 1.5, k['row'] + 2], [k['front'] - 2, k['row'] + 2]],
                     'front', left, red)
    blocks.append(im)
    fr, sd = k['front'] + spec['bow_in'] + c45 * (b[:, 0] - b[:, 2]), k['side'] + spec['bow_in'] - c45 * (b[:, 0] + b[:, 2])
    tex = (len(blocks) - 1, np.clip((k['front'] + b[:, 0] * 0.7 - lo[0]) * Z4, 1, im.shape[1] - 1), np.clip((k['row'] - b[:, 1] * 0.7 - lo[1]) * Z4, 1, im.shape[0] - 1))
    push(place(fr, k['row'] - b[:, 1], sd, left), ball.faces, tex, left)

# --- atlas --------------------------------------------------------------------------------------------------------------
AW = 2 * (UW + 4) + 8
x, y, line = 2, 2, 0
order = sorted(range(len(blocks)), key=lambda i: (-(blocks[i].shape[1] > 400), -blocks[i].shape[0], i))
spots = [None] * len(blocks)
for i in order:
    h, w = blocks[i].shape[:2]
    if x + w + 2 > AW:
        x, y, line = 2, y + line + 4, 0
    spots[i] = (x, y)
    x, line = x + w + 4, max(line, h)
AH = int(np.ceil((y + line + 4) / 32) * 32)
atlas = np.tile(np.array([0.13, 0.105, 0.115]), (AH, AW, 1))
for (x, y), im in zip(spots, blocks):
    h, w = im.shape[:2]
    atlas[y - 2:y + h + 2, x:x + w] = im[np.clip(np.arange(-2, h + 2), 0, h - 1)]
    atlas[y:y + h, x - 2:x], atlas[y:y + h, x + w:x + w + 2] = im[:, :1], im[:, -1:]
img = Image.fromarray((np.clip(atlas, 0, 1) * 255).round().astype(np.uint8))
if args.atlas:
    img.save(args.atlas)
jpg = io.BytesIO()
img.save(jpg, 'JPEG', quality=args.quality, subsampling=0)
P, F_, T = np.vstack(V), np.vstack(F), np.vstack(T)
live, F_ = np.unique(F_, return_inverse=True)  # without the points of faces that were left out
P, T, F_ = P[live], T[live], F_.reshape(-1, 3)
UV = (np.array(spots + [(AW - 2, AH - 2)], float)[T[:, 0].astype(int)] + T[:, 1:]) / [AW, AH]  # block -1: the dark corner

# --- weights: from one bone to the next --------------------------------------------------------------------------------------
row = fv['bot'] - P[:, 1] * S
k0, k1 = spec['bend']
s = np.clip((row - k0) / (k1 - k0), 0, 1)
s = s * s * (3 - 2 * s)
s = np.where(s < 1e-3, 0, np.where(s > 0.999, 1, s))
side = np.where(P[:, 0] > (spec['mirror'] / 2 - fv['cx']) / S + fx['front'], 0, 1)
W = np.zeros((len(P), 4))
J = np.zeros((len(P), 4), int)
for q, e in enumerate(('L', 'R')):
    m = side == q
    W[m, 0], W[m, 1] = 1 - s[m], s[m]
    J[m, 0], J[m, 1] = names.index(spec['bones'][0] + e), names.index(spec['bones'][1] + e)
J = np.where(W > 0, J, 0)

# --- cut the old legs ---------------------------------------------------------------------------------------------------
row_b = fv['bot'] - BP[:, 1] * S
legj = [names.index(n) for n in ('hips', 'thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'foot.L', 'foot.R')]
spare = ((np.isin(attrs['JOINTS_0'], legj) * attrs['WEIGHTS_0']).sum(1) < 0.5) | (row_b < 470)
extra = {k: [] for k in attrs}
kept = clip(BF, row_b, spec['cut'], 1, spare, attrs, extra, len(names))
extra = {k: np.concatenate(v or [attrs[k][:0]]) for k, v in extra.items()}
use = np.unique(kept)
body = {k: np.concatenate([v, extra[k].astype(v.dtype)])[use] for k, v in attrs.items()}
body['NORMAL'] /= np.linalg.norm(body['NORMAL'], axis=1, keepdims=True)
for k, v in body.items():
    prim['attributes'][k] = g.add(v, 34962, bounds=k == 'POSITION')
prim['indices'] = g.add(np.searchsorted(use, kept).astype('<u4').ravel(), 34963)
rep['body faces'] = [int(len(BF)), int(len(kept))]

g.add_mesh(spec['name'], P - off, F_, None, J, W, 'A1 projected body', uv=UV, image=jpg.getvalue(), instead=spec.get('instead'))
g.pack()
g.save(args.out)
rep[spec['name']] = dict(vertices=len(P), faces=len(F_), atlas=[AW, AH], jpeg_kb=len(jpg.getvalue()) // 1024)
print('legs', json.dumps(rep))
if args.report:
    json.dump(rep, open(args.report, 'w'), indent=1)
