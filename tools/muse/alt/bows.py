"""A52: the bows at the waist, front and back, as cloth: loops that go round, tails that fold over, pleated black trim.

Usage: python bows.py turnaround.png in.glb out.glb [--spec bows.json] [--skirt skirt.json] [--atlas a.png]

A39 cut the bows out of the drawing: flat outlines with the drawn picture on them. From the front they look right; from
45 degrees the loops are flakes, the picture is blurred and its outlines are ragged. Here every part is a net of points
[px from the middle, turnaround row, side column], read from the front (or back) view and the side view, with a smooth
surface through it. A loop is one band out to the end, round and back; a tail of the back bow is folded like a Z. The
black trim is a strip along the edge of the net that goes up and down in small pleats. The picture is painted: light on
the folds and shade from what lies in front, in the tones of the drawing.
Weights are those of the pieces that are replaced.
A66 (--spec bowlace.json, a spec "from" bows.json): replaces the bows of a finished model ("mesh"). The trim is as drawn: a dark
seam, a smooth band, small pressed pleats and an even outer edge, with a lobe where the tail has its corner.
A70 (--spec bowdrawn.json --ids DIR of tonecheck.py --mesh): "drawn" = the light and dark of the folds taken from the drawing.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import PchipInterpolator
from scipy.spatial import cKDTree

import refviews
from drawntone import Drawing, mix, retone
from glbedit import Glb
from rings import quads

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('bows.json')))
ap.add_argument('--skirt', default=str(Path(__file__).with_name('skirt.json')))
ap.add_argument('--ids', help='A70: directory of tonecheck.py --mesh for this input: the spec\'s "drawn" parts take their tones from the drawing')
ap.add_argument('--atlas')
args = ap.parse_args()
spec, base = json.load(open(args.spec)), json.load(open(args.skirt))


def read(spec):
    if 'from' not in spec:
        return spec  # else another spec with other values; "trims" = by the name of the part
    whole = read(json.load(open(Path(args.spec).with_name(spec['from']))))
    whole['parts'] = [{**p, 'trim': spec.get('trims', {}).get(p['name'], p.get('trim', []))} for p in whole['parts']]
    return {**whole, **spec}


spec = read(spec)
_, loaded = refviews.load(args.ref)
views = refviews.edges(loaded)
fv, sv, bv = (views[k] for k in ('front', 'side', 'back'))
S, SS = fv['bot'] - fv['top'], sv['bot'] - sv['top']
g = Glb(args.src)
OFF = np.array([-0.0028, 0, -0.044])
body = np.array(g.view(g.mesh(spec.get('body', 'A1 projected body'))['primitives'][0]['attributes']['POSITION']), float) + OFF
fx = {k: refviews.feet_x(loaded, k, body) for k in ('front', 'side')}
MID = base['mirror'] / 2
x0 = (MID - fv['cx']) / S + fx['front']
SKIRT, TIERS, NEW = 'A39 skirt', spec.get('tiers', 'A51 skirt tiers'), spec.get('name', 'A52 bows')
OLD = spec.get('mesh', SKIRT)  # bows that go, or the skirt they are a part of
TEX = spec['texels']


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# px frame: x towards her left from the mirror line, y up (minus the row), z forward (minus the side column)
def model(P):
    """-> mesh frame"""
    return np.stack([x0 + P[..., 0] / S, (fv['bot'] + P[..., 1]) / S, (P[..., 2] + sv['cx']) / SS - fx['side']], -1) - OFF


def px(V):
    V = V + OFF
    return np.stack([(V[..., 0] - x0) * S, V[..., 1] * S - fv['bot'], (V[..., 2] + fx['side']) * SS - sv['cx']], -1)


def surface(p, side):
    """smooth surface through the net of a part -> function (u, v) -> px frame; sizes in px; knots of u.
    side: 1 = her left"""
    N = np.array(p['net'], float)  # lines x points x [out from the middle, row, side column]
    if p['view'] == 'front':
        mid = np.interp(N[..., 1], *np.array(spec['middle']['front'], float).T) - MID
    else:
        mid = bv['cx'] + fv['cx'] - MID - np.interp(N[..., 1], *np.array(spec['middle']['back'], float).T)
    N = np.stack([mid + side * N[..., 0], -N[..., 1], -N[..., 2]], -1)
    du, dv = (np.linalg.norm(np.diff(N, axis=k), axis=-1).mean(1 - k) for k in (1, 0))
    ku, kv = (np.r_[0, np.cumsum(np.maximum(d, 0.3))] for d in (du, dv))
    wide, high = ku[-1], kv[-1]
    ku, kv = ku / wide, kv / high
    iu, iv = np.linspace(0, 1, 257), np.linspace(0, 1, 129)
    G = PchipInterpolator(kv, PchipInterpolator(ku, N, axis=1)(iu), axis=0)(iv)
    for q in p.get('pleats', []):  # gathers: along = 'u' run with u (loops: from the knot out), else with v
        n = unit(np.cross(np.gradient(G, axis=1), -np.gradient(G, axis=0)))
        U, V = np.meshgrid(iu, iv)
        a, b = (V, U) if q['along'] == 'u' else (U, V)
        far = np.minimum(np.abs(b - q['at']), 1)
        G = G + n * (q['px'] * np.sin(2 * np.pi * (q['n'] * a + q.get('phase', 0) + 0.15 * np.sin(7 * a))) * np.exp(-(far / q['fade']) ** 2)
                     * np.sin(np.pi * np.clip(a, 0, 1)) ** 0.5)[..., None]

    def at(u, v):
        return np.stack([ndi.map_coordinates(G[..., k], [np.clip(v, 0, 1) * 128, np.clip(u, 0, 1) * 256], order=1) for k in range(3)], -1)
    return at, wide, high, ku, kv


def normals(at, u, v, e=0.012):
    lo = lambda a: np.clip(a - e, 0, 1)
    hi = lambda a: np.clip(a + e, 0, 1)
    return unit(np.cross(at(u, lo(v)) - at(u, hi(v)), at(lo(u), v) - at(hi(u), v)))


def trim(t, at, wide, high, flip, rng):
    """black strip along a way through (u, v) corners on the edge of the net -> grid of points, picture coordinates"""
    way = np.array(t['way'], float)
    seg = np.linalg.norm(np.diff(way * [wide, high], axis=0), axis=1)
    s = np.r_[0, np.cumsum(seg)]
    fine = np.linspace(0, s[-1], int(s[-1] * 4) + 1)
    uv = np.stack([np.interp(fine, s, way[:, k]) for k in (0, 1)], 1)
    P = at(uv[:, 0], uv[:, 1])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = max(8, int(s[-1] / t.get('step', 0.55)))
    q = np.linspace(0, s[-1], n + 1)
    uv = np.stack([np.interp(q, s, uv[:, k]) for k in (0, 1)], 1)
    P = at(uv[:, 0], uv[:, 1])
    N = normals(at, uv[:, 0], uv[:, 1])
    centre = uv + (np.clip(uv, 0.06, 0.94) - uv)
    out = P - at(centre[:, 0], centre[:, 1])
    T = unit(np.gradient(P, axis=0))
    out = unit(out - (out * T).sum(-1, keepdims=True) * T * 0.8)
    sm = t.get('round', 2.0) / (q[1] + 1e-9)
    out, N = (unit(ndi.gaussian_filter1d(a, sm, axis=0, mode='nearest')) for a in (out, N))
    w = np.interp(q / q[-1], *np.array(t['width'], float).T)
    n = max(2, round(q[-1] / t.get('every', 3.4)))
    a = q / q[-1] * n
    a = a + 0.22 * np.sin(1.7 * a + 5 * rng.random()) + 0.12 * np.sin(4.1 * a)
    wave = np.sin(2 * np.pi * a)
    k = np.linspace(0, 1, 5)[:, None]
    much = t.get('wave', 0.9) * np.minimum(w / 4, 1)
    if 'band' in t:  # A66: flat, with a dark seam and pressed pleats that are painted; the outer edge is nearly even
        N = N * (-1 if flip else 1)  # outwards on both sides of the body
        a = q / q[-1] * n
        a = a + 0.3 * np.sin(1.7 * a + 5 * rng.random()) + 0.13 * np.sin(4.1 * a)
        much = np.interp(q / q[-1], *np.array(t['pleats'], float).T)
        k = np.linspace(0, 1, 5)[:, None]
        w = w + t['ripple'] * much * (np.abs(np.sin(np.pi * a)) ** 0.5 - 0.7)
        up = 0.55 + k * (t.get('stand', 0.2) + t['wave'] * much * np.sin(np.pi * a) * np.sin(0.7 * a + 1))
        Q = P[None] + out[None] * (k * w - 0.7 * (1 - k))[..., None] + N[None] * up[..., None]
        f = np.cross(np.gradient(Q, axis=1), -np.gradient(Q, axis=0))
        return Q, a, w, q[-1], N, bool((f * N).sum(-1).mean() < 0)
    # it begins a little inside the edge, so that no crack shows
    Q = P[None] + out[None] * (k * w * (1 + 0.1 * np.cos(4 * np.pi * a) * k) - 0.7 * (1 - k))[..., None] + N[None] * (k ** 0.8 * much * wave + t.get('lift', 0.25))[..., None]
    f = np.cross(np.gradient(Q, axis=1), -np.gradient(Q, axis=0))  # which side of the strip is the outer one
    return Q, a, w, q[-1], unit(N * (-1 if flip else 1)), bool((f * N).sum(-1).mean() * (-1 if flip else 1) > 0)


def ramp(x, stops):
    p, c = [s[0] for s in stops], np.array([s[1:] for s in stops], float)
    return np.stack([np.interp(x, p, c[:, k]) for k in range(3)], -1)


def over(img, colour, w):
    return img + (np.array(colour, float) - img) * np.clip(w, 0, 1)[..., None]


def light(n, view):
    """0 .. 1 from the upper left of whoever looks at the bow"""
    s = 1 if view == 'front' else -1
    return 0.5 + 0.5 * (n * unit(np.array([-0.42 * s, 0.5, 0.75 * s]))).sum(-1)


# --- geometry -----------------------------------------------------------------------------------------------------------
prim = g.mesh(OLD)['primitives'][0]
piece = g.pieces(OLD)
drawing = Drawing(args.ref, views, args.ids, g, OLD) if args.ids else None
old = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
idx = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)
Z = 2  # cells per px
X0, Y0, NX, NY = -80, -400, 160, 130


def deepest(meshes, sg):
    """how far out (px) things reach, seen from the front (sg 1) or the back (-1): grid by y and x"""
    m = np.full((NY * Z, NX * Z), -999.0)
    for P, F in meshes:
        for w in np.random.default_rng(1).dirichlet((1, 1, 1), 14):
            Q = (P[F] * w[:, None]).sum(1)
            i, j = ((Q[:, 1] - Y0) * Z).astype(int), ((Q[:, 0] - X0) * Z).astype(int)
            ok = (i >= 0) & (i < NY * Z) & (j >= 0) & (j < NX * Z)
            np.maximum.at(m, (i[ok], j[ok]), sg * Q[ok, 2])
    return m


def look(m, P, dx=0.0, dy=0.0):
    return ndi.map_coordinates(m, [(P[..., 1] + dy - Y0) * Z - 0.5, (P[..., 0] + dx - X0) * Z - 0.5], order=1, mode='nearest')


tm = g.mesh(TIERS)['primitives'][0]
tiers = [(px(np.array(g.view(tm['attributes']['POSITION']), float)), np.array(g.view(tm['indices'])).reshape(-1, 3).astype(int))]
if OLD == SKIRT:
    keep = ~np.isin(piece[idx[:, 0]], spec['drop'])
    tiers.append((px(old['POSITION'].astype(float)), idx[keep]))
else:
    q = g.mesh(SKIRT)['primitives'][0]
    tiers.append((px(np.array(g.view(q['attributes']['POSITION']), float)), np.array(g.view(q['indices'])).reshape(-1, 3).astype(int)))
floor = {k: ndi.maximum_filter(deepest(tiers, sg), 3) for k, sg in (('front', 1), ('back', -1))}

rng = np.random.default_rng(52)
parts = []
for p in spec['parts']:
    for side in (1, -1) if p.get('mirror', True) else (1,):
        at, wide, high, ku, kv = surface(p, side)
        sg = 1 if p['view'] == 'front' else -1
        nu, nv = max(4, int(wide / p.get('cell', 1.6))), max(4, int(high / p.get('cell', 1.6)))
        u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1))
        # nothing goes into the skirt: moved out, evenly over the neighbourhood
        need = np.zeros((129, 257))
        if p.get('free') is None:
            U, V = np.meshgrid(np.linspace(0, 1, 257), np.linspace(0, 1, 129))
            Q = at(U, V)
            need = np.maximum(look(floor[p['view']], Q) + p.get('off', 1.2) - sg * Q[..., 2], 0)
            need = np.where(need > 60, 0, need)
            need = ndi.gaussian_filter(ndi.maximum_filter(need, 9, mode='nearest'), 5, mode='nearest')

        def put(u, v, at=at, need=need, sg=sg):
            P = at(u, v)
            P[..., 2] += sg * ndi.map_coordinates(need, [np.clip(v, 0, 1) * 128, np.clip(u, 0, 1) * 256], order=1)
            return P
        flip = side * sg < 0
        if args.atlas:
            print(p['name'], side, 'px %.0f x %.0f' % (wide, high), 'moved out up to %.1f px' % need.max())
        parts.append(dict(p=p, side=side, at=put, wide=wide, high=high, P=put(u, v), u=u, v=v, flip=flip, kind='cloth'))
        for t in p.get('trim', []):
            Q, a, w, long, n, back = trim(t, put, wide, high, flip, rng)
            low = np.maximum(look(floor[p['view']], Q) + 0.8 - sg * Q[..., 2], 0)  # over the skirt, too
            low = np.where(low > 12, 0, low)
            Q[..., 2] += sg * ndi.gaussian_filter(ndi.maximum_filter(low, (5, 7), mode='nearest'), (1.5, 3), mode='nearest')
            parts.append(dict(p=p, side=side, P=Q, a=a, w=w, long=long, n=n, flip=back, kind='trim', t=t))

# --- shade: what lies in front of a place, blurred ----------------------------------------------------------------------
faces = lambda P: quads(P.shape[0], P.shape[1] - 1)
near = {}
for k, sg in (('front', 1), ('back', -1)):
    m = deepest([(q['P'].reshape(-1, 3), faces(q['P'])) for q in parts if q['p']['view'] == k], sg)
    near[k] = ndi.maximum_filter(m, 3)


def dark(P, view):
    """0 open .. 1 deep under other parts"""
    sg = 1 if view == 'front' else -1
    m = near[view]
    d = 0
    t = np.linspace(0, 1, 12)
    for a, w in zip(t, (1.3 - t) / (1.3 - t).sum()):  # towards the light
        d = d + w * np.clip((look(m, P, -5 * a * sg, 8 * a) - sg * P[..., 2] - 1.0) / 4, 0, 1)
    return ndi.gaussian_filter(d, 3)


def pressed(t, a, k, wide, share):
    """A66, light on a trim: dark seam, smooth band with a light line at its end, flat pleats with dark gaps between them"""
    band, much = (np.interp(share, *np.array(t[n], float).T)[None] for n in ('band', 'pleats'))
    up = (k * wide - 0.7 * (1 - k)) if len(k) else k  # px from the edge of the cloth
    one, r = a % 1, np.random.default_rng(66)
    tone = r.uniform(-1, 1, int(a.max()) + 3)[np.floor(a - a.min()).astype(int)]
    gap = np.exp(-(np.minimum(one, 1 - one) / 0.11) ** 2)
    fold = 0.1 * tone + 0.16 * np.cos(2 * np.pi * (one - 0.32)) - 0.4 * gap
    in_ = np.clip((up - band) / 0.5, 0, 1)
    s = 0.42 - np.interp(share, *np.array(t.get('dim', [[0, 0]]), float).T)[None] + 0.05 * np.sin(2.3 * a)[None] + much * in_ * (fold[None] + 0.1)
    s = s - 0.45 * np.clip((t.get('seam', 0.8) - up) / 0.35, 0, 1)
    s = s + 0.22 * np.exp(-((up - band) / 0.32) ** 2) * (band > 0.3)
    return s - 0.22 * np.exp(-((up - band - 0.8) / 0.4) ** 2) * much


def drawn(i, q, img):
    """A70: the tones of the drawing on the cloth of a part, smoothed along its folds (drawntone.py)"""
    p = q['p']
    k = {**spec['drawn'], **spec['drawn'].get('parts', {}).get(p['name'], {})}
    u, v = q['uv_px']
    P = drawing.stand(2 * i, q['P'].shape[0])
    X, Y, D = (ndi.map_coordinates(P[..., j], [v * (P.shape[0] - 1), u * (P.shape[1] - 1)], order=1, mode='nearest') for j in range(3))
    n = normals(q['at'], u, v) * (-1 if q['flip'] else 1)
    seen = []
    for view, across, near_, face in ((p['view'], X, D if p['view'] == 'front' else -D, n[..., 2] * (1 if p['view'] == 'front' else -1)),
                                      ('side', D, X, n[..., 0]), ('other side', D, -X, -n[..., 0])):
        s, w = drawing.at(view, 2 * i, 'red', X, Y, D, k.get('in', 1))
        b, a = ((c - c.min()).ravel() * S / 0.7 for c in (Y, across))  # what of the part itself lies in front of a place
        b, a = b.astype(int) + 1, a.astype(int) + 1
        m = np.full((b.max() + 2, a.max() + 2), -9.0)
        np.maximum.at(m, (b, a), near_.ravel())
        m = ndi.maximum_filter(m, 3)[b, a].reshape(X.shape)
        seen.append((view, s, w * ((m - near_) * S < k.get('deep', 3)), face))
    s, have = mix(seen, k.get('turn', 50), k.get('sharp', 12))
    ku, kv = k.get('blur', [0.7, 2.5])
    blur = lambda x, n_: ndi.gaussian_filter(x, (kv * n_ * TEX, ku * n_ * TEX), mode='nearest')
    return retone(img, [(c[0], c[1:]) for c in spec['colours'][p['colour']]], s, have, blur, k.get('fine', 0.3))


tiles, groups = [], {}
for i, q in enumerate(parts):
    p = q['p']
    if q['kind'] == 'cloth':
        h, w = max(8, int(q['high'] * TEX)), max(8, int(q['wide'] * TEX))
        u, v = np.meshgrid((np.arange(w) + 0.5) / w, (np.arange(h) + 0.5) / h)
        P = q['at'](u, v)
        n = normals(q['at'], u, v) * (-1 if q['flip'] else 1)
        s = ndi.gaussian_filter(light(n, p['view']), 2) - spec['shadow'] * dark(P, p['view'])
        q['uv_px'] = (u, v)
        q['back'] = np.clip(1.4 * light(-n, p['view']) - 0.2 - 0.3 * dark(P, p['view']), 0, 1)
        sg = 1 if p['view'] == 'front' else -1
        seen = (look(near[p['view']], P) - sg * P[..., 2] < 1.5) & (n[..., 2] * sg > 0.1)
    else:
        w = min(2000, max(8, int(q['long'] * TEX)))
        h = max(6, int(np.max(q['w']) * TEX))
        a = np.interp((np.arange(w) + 0.5) / w, np.linspace(0, 1, len(q['a'])), q['a'])
        k = ((np.arange(h) + 0.5) / h)[:, None]
        wave = np.sin(2 * np.pi * a)[None]
        slope = np.cos(2 * np.pi * a)[None]
        s = 0.5 + k ** 0.6 * (0.22 * wave - 0.2 * slope) - 0.35 * np.exp(-k / 0.12)
        if 'band' in q['t']:
            share = (np.arange(w) + 0.5) / w
            s = pressed(q['t'], a, k, np.interp(share, np.linspace(0, 1, len(q['w'])), q['w']), share)
        mid = q['P'][2]
        seen = np.ones(s.shape, bool)
        s = s - 0.4 * spec['shadow'] * np.interp((np.arange(w) + 0.5) / w, np.linspace(0, 1, len(mid)), dark(mid, p['view']))[None]
    q['s'] = s
    q['seen'] = seen
    groups.setdefault((p['colour'] if q['kind'] == 'cloth' else 'trim', p['view']), []).append(i)
for (c, _), l in groups.items():  # tones by the share of all parts of one colour that is darker, of what is seen
    s = np.concatenate([parts[i]['s'][parts[i]['seen']][::3] for i in l])
    e = np.linspace(0, 1, 201)
    lev = np.quantile(s, e) + e * 1e-6
    for i in l:
        q = parts[i]
        img = ramp(np.interp(q['s'], lev, e) * q.get('t', {}).get('most', 1), spec['colours'][c])
        if q['kind'] == 'cloth':
            if drawing:
                img = drawn(i, q, img)
            u, v = q['uv_px']
            for edge, wide, colour, much in q['p'].get('lines', []):
                d = {'u0': u * q['wide'], 'u1': (1 - u) * q['wide'], 'v0': v * q['high'], 'v1': (1 - v) * q['high']}[edge]
                img = over(img, colour, much * np.clip(1.5 - np.abs(d - wide) / wide, 0, 1))
        else:
            k = ((np.arange(len(img)) + 0.5) / len(img))[:, None]
            img = over(img, (122, 104, 110), np.broadcast_to(q['t'].get('rim', 0.45) * np.clip((k - 0.86) / 0.08, 0, 1), img.shape[:2]))
            if 'band' in q['t']:  # the side away from the light
                dull = ramp(0.45 * np.interp(q['s'], lev, e), spec['colours']['black'])
                tiles.append((-i - 1, over(dull, (112, 96, 102), np.broadcast_to(0.7 * np.clip((k - 0.84) / 0.08, 0, 1), img.shape[:2]))))
        tiles.append((i, img))
        if q['kind'] == 'cloth':
            inner = spec['colours'][q['p'].get('inside', 'red inside')]
            r = q['back'][::3, ::3]
            tiles.append((-i - 1, ramp(r, inner)))

# --- atlas --------------------------------------------------------------------------------------------------------------
AW, x, y, line, place = spec['atlas'], 0, 0, 0, {}
for k, im in sorted(tiles, key=lambda t: -len(t[1])):
    h, w = im.shape[0] + 4, im.shape[1] + 4
    if x + w > AW:
        x, y, line = 0, y + line, 0
    place[k] = (x + 2, y + 2, im)
    x, line = x + w, max(line, h)
AH = y + line + -(y + line) % 16
atlas = np.tile(np.array([90.0, 40, 50]), (AH, AW, 1))
for x, y, im in place.values():
    atlas[y - 2:y + im.shape[0] + 2, x - 2:x + im.shape[1] + 2] = np.pad(im, ((2, 2), (2, 2), (0, 0)), 'edge')
img = Image.fromarray(np.clip(atlas, 0, 255).round().astype(np.uint8))
if args.atlas:
    img.save(args.atlas)
jpg = io.BytesIO()
img.save(jpg, 'JPEG', quality=92, subsampling=0)

# --- mesh and weights ---------------------------------------------------------------------------------------------------
joints = sorted(set(old['JOINTS_0'].ravel()))
dense = np.stack([(old['WEIGHTS_0'] * (old['JOINTS_0'] == j)).sum(1) for j in joints], 1)
was = px(old['POSITION'].astype(float))
V, F, UV, J, W = [], [], [], [], []


def push(q, P, key, flip):
    m, n = P.shape[:2]
    x, y, im = place[key]
    if q['kind'] == 'cloth':
        u, v = q['u'], q['v']
    else:
        u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, m))
    f = quads(m, n - 1)
    F.append((f[:, ::-1] if flip else f) + sum(map(len, V)))
    V.append(model(P).reshape(-1, 3))
    UV.append(np.stack([(x + u * im.shape[1]) / AW, (y + v * im.shape[0]) / AH], -1).reshape(-1, 2))
    src = np.isin(piece, q['p']['old'] if OLD == SKIRT else [2 * abs(key + (key < 0)), 2 * abs(key + (key < 0)) + 1])
    d, i = cKDTree(was[src]).query(P.reshape(-1, 3), k=8)
    w = 1 / (d + 1.0) ** 2
    w = (dense[src][i] * w[..., None]).sum(1) / w.sum(1)[:, None]
    top = np.argsort(-w, 1, kind='stable')[:, :4]
    w = np.take_along_axis(w, top, 1)
    w = np.where(w < 1e-4, 0, w)
    J.append(np.where(w > 0, np.array(joints)[top], 0))
    W.append(w / w.sum(1, keepdims=True))


for i, q in enumerate(parts):
    push(q, q['P'], i, q['flip'])
    if q['kind'] == 'cloth':
        n = normals(q['at'], q['u'], q['v']) * (-1 if q['flip'] else 1)
        push(q, q['P'] - 0.45 * n, -i - 1, not q['flip'])
    else:
        push(q, q['P'] - 0.25 * q['n'][None], -i - 1 if 'band' in q['t'] else i, not q['flip'])
V, F, UV, J, W = (np.vstack(a) for a in (V, F, UV, J, W))

if OLD == SKIRT:
    gone = np.isin(piece, spec['drop'])
    g.grow(OLD, gone, {k: v[:0] for k, v in old.items()}, np.zeros((0, 3), int))
else:
    assert piece.max() + 1 == 2 * len(parts), 'the weights come part by part from the old bows'
    gone = np.ones(len(piece), bool)
g.add_mesh(NEW, V, F, None, J, W, OLD, uv=UV, image=jpg.getvalue())
if OLD != SKIRT:
    g.drop(OLD)
g.pack(**({} if OLD == SKIRT else dict(textures=True)))
g.save(args.out)
print(args.out, len(V), 'vertices,', len(F), 'faces, atlas', atlas.shape[:2], len(jpg.getvalue()) // 1024, 'KB; kept of the old mesh', int((~gone).sum()), 'vertices')
