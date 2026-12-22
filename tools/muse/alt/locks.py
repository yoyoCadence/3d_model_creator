"""A28: hanging hair locks and ribbon tails traced from the turnaround, added to a hybrid GLB.

Usage: python locks.py turnaround.png in.glb out.glb [--spec locks.json] [--only NAME,..] [--sides L,R]
       [--degree 4] [--degree-width 3] [--seg 10] [--step 2] [--colour project|run] [--report r.json] [--debug d.png]
       [--name 'A28 face locks'] [--parent head | --parent neck,chest] [--mask m.png --mask-grow 2 --mask-add h.png]
       [--export l.ply]

The drawing frames the face with dark locks that hang from the temples past the jaw to the choker, and with the two
red ribbon tails of each tail bow. The A-series hair has neither: the A1 hair is a generated shell whose locks are
fused into one mass that stops at the chin, and the ribbons are only its baked colour. In the side view the drawn
front edge below the eye is one of these locks (A26 lost 0.3 px of outer error there).
Each entry of the spec (locks.json) is one lock or ribbon tail, built on both sides of the head:
- class: 'hair' (CIELAB L* < 45, a* < 18) or 'red' (a* >= 18, L* < 62) pixels of the turnaround;
- front: per side, a seed (row, x) in the front view and the rows to search; side: a seed in the side view (the
  character's left) and its rows. The character's right uses the same side track (the costume is close to mirror-
  symmetric, as A22 assumes). Only the seeds are chosen by hand; the shape comes from the drawing;
- per view, a tracker follows the run of class pixels row by row from the seed, up and down: the run that contains
  the last centre or comes within --jump px of it (+1 px per missed row), at most --gap missed rows; runs wider than
  --max-width are cut to that width around the last centre. The centres and widths are fitted by polynomials in the
  row (--degree, --degree-width, lower for short tracks): per-row tracks wobble by 1-3 px, which reads as a wavy
  ribbon on a thin lock (--degree 0 keeps them, Gaussian-smoothed by --smooth);
- the lock runs over the union of the two tracks' rows, plus root_extend rows straight up into the hair; where one
  view has no track (hidden behind the face or the side hair) its coordinate and width are held from the nearest
  tracked row. Centreline and widths are smoothed over --smooth-shape rings;
- section 'strip' (default): a flat elliptic strip, thickness `thick` px, turned about the centreline so that its two
  projections have the tracked widths exactly, the outer edge further back (the lock lies along the side of the
  face); 'ellipse': front width along x, side width along z. front_scale / side_scale scale the widths (two locks
  that overlap in the front view), width_max caps them; the strip tapers to a point over the last `taper` of its
  length and from a quarter width over the first root_taper;
- colour (--colour project): per vertex, the class pixels of the drawing around its projection in the front and
  side views (normalised convolution, --sigma), weighted by facing^2, plus the ring's median colour at --prior;
  'run': the median only. Unlit, like the rest of the model;
- skin: weight 1 on the head bone (the locks end at the choker, the ribbons hang from the head); --parent A,B blends
  from bone A at the root to bone B at the tip (A29: the choker ribbon tails, from the neck to the chest they lie on);
- slope_width (spec, A29): a run cuts a slanted strand obliquely, so its width is the strand's width / cos(slope);
  with this key the tracked widths are multiplied by cos(atan(d centre / d row)) of the fitted track.
Everything else in the file is unchanged; the locks are one new mesh (--name, default 'A28 face locks') with its
own material, so the tool can run twice on one file with different specs.
--debug writes the tracks (centre green or blue, edges yellow) over the head of the front and side views.
--mask writes the tracked runs of both views, grown by --mask-grow px (rows from --mask-from down), as a turnaround-sized mask: the pixels the new
mesh now carries, for refviews.load(exclude=) of the body bake (A29: the ribbon tails are no longer painted on the
chest). --export writes the new mesh in the model frame as a PLY (tuck.py: make room for it in the body).
"""
import argparse
import json
import struct

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from skimage.color import rgb2lab

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('glb')
ap.add_argument('out')
ap.add_argument('--spec', default=None, help='lock spec JSON (default: locks.json next to this script)')
ap.add_argument('--only', default=None, help='comma-separated spec names to build')
ap.add_argument('--sides', default='L,R')
ap.add_argument('--seg', type=int, default=10, help='vertices around each cross-section')
ap.add_argument('--step', type=int, default=2, help='turnaround rows per ring')
ap.add_argument('--jump', type=float, default=3)
ap.add_argument('--gap', type=int, default=6)
ap.add_argument('--max-width', type=int, default=24)
ap.add_argument('--degree', type=int, default=4, help='polynomial degree of the track centres (0: Gaussian --smooth)')
ap.add_argument('--degree-width', type=int, default=3, help='polynomial degree of the track widths')
ap.add_argument('--smooth', type=float, default=2.0, help='Gaussian smoothing of the tracks, rows (--degree 0)')
ap.add_argument('--smooth-shape', type=float, default=1.5, help='Gaussian smoothing of centreline and radii, rings')
ap.add_argument('--colour', default='project', choices=['project', 'run'],
                help="'run': one colour per ring; 'project': per vertex from the drawing (see above)")
ap.add_argument('--sigma', type=float, default=1.0, help='project: smoothing of the class pixels, px')
ap.add_argument('--prior', type=float, default=0.15, help='project: weight of the ring colour')
ap.add_argument('--min-cover', type=float, default=0.3)
ap.add_argument('--dx', type=float, default=-0.0028, help='rig offset of the skinned meshes (hybrid.py)')
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--parent', default='head', help='joint, or ROOT,TIP joints blended along each lock')
ap.add_argument('--name', default='A28 face locks', help='name of the new mesh, node and material')
ap.add_argument('--mask', default=None, help='write the tracked pixels (both views) to this mask PNG')
ap.add_argument('--mask-grow', type=int, default=2, help='--mask: dilation, px')
ap.add_argument('--mask-from', type=int, default=0, help='--mask: only rows from here down (A30: below the bow)')
ap.add_argument('--mask-add', default=None, help='--mask: also the non-zero pixels of this mask (handmask.py)')
ap.add_argument('--export', default=None, help='write the new mesh (model frame) to this PLY')
ap.add_argument('--report', default=None)
ap.add_argument('--debug', default=None, help='write the tracks over the turnaround to this image')
args = ap.parse_args()
spec = json.load(open(args.spec or __file__.rsplit('/', 1)[0] + '/locks.json'))['locks']
if args.only:
    spec = [s for s in spec if s['name'] in args.only.split(',')]

# --- turnaround classes ---
ref, views = refviews.load(args.ref)
lab = rgb2lab(np.clip(ref, 0, 1))
L, A = lab[..., 0], lab[..., 1]
CLASSES = dict(hair=(L < 45) & (A < 18), red=(A >= 18) & (L < 62))
lin_ref = np.where(ref <= 0.04045, ref / 12.92, ((ref + 0.055) / 1.055) ** 2.4)
low = {}
for _k, _m in CLASSES.items():  # normalised convolution of each class's colours (--colour project)
    _m = _m.astype(np.float64)
    low[_k] = (np.stack([gaussian_filter(lin_ref[..., c] * _m, args.sigma) for c in range(3)], -1),
               gaussian_filter(_m, args.sigma))


def runs(row):
    m = np.r_[0, row.astype(np.int8), 0]
    e = np.diff(m)
    return list(zip(np.where(e == 1)[0], np.where(e == -1)[0]))  # [start, end)


def track(mask, seed, rows):
    """{row: (centre, width, start, end)} of the run followed from seed (row, x) up and down within rows"""
    out = {}
    for step, stop in ((1, rows[1]), (-1, rows[0])):
        cx, miss, y = float(seed[1]), 0, seed[0]
        while (y <= stop) if step > 0 else (y >= stop):
            best = None
            for s, e in runs(mask[y]):
                dist = 0 if s <= cx < e else min(abs(cx - s), abs(cx - (e - 1)))
                if dist <= args.jump + miss and (best is None or dist < best[0]):
                    best = (dist, s, e)
            if best:
                _, s, e = best
                if e - s > args.max_width:
                    s = int(max(s, round(cx - args.max_width / 2)))
                    e = min(e, s + args.max_width)
                out[y] = ((s + e - 1) / 2, e - s, s, e)
                cx, miss = out[y][0], 0
            else:
                miss += 1
                if miss > args.gap:
                    break
            y += step
    return out


def smooth_track(t, slope=False):
    ys = np.array(sorted(t))
    c = np.array([t[y][0] for y in ys])
    w = np.array([t[y][1] for y in ys], float)
    rows = np.arange(ys[0], ys[-1] + 1)
    if args.degree:  # a lock is a smooth curve: low-order polynomials in the row, not the per-row jitter
        P = np.polynomial.Polynomial
        dc = min(args.degree, max(1, len(ys) // 12))
        dw = min(args.degree_width, max(1, len(ys) // 12))
        c, w = P.fit(ys, c, dc)(rows), P.fit(ys, w, dw)(rows)
    else:
        c, w = np.interp(rows, ys, c), np.interp(rows, ys, w)
        c, w = gaussian_filter1d(c, args.smooth, mode='nearest'), gaussian_filter1d(w, args.smooth * 1.5, mode='nearest')
    if slope:  # the run is a horizontal cut through a slanted strand
        w = w * np.cos(np.arctan(np.gradient(c)))
    return rows, c, w


def run_colour(t, mask):
    """median linear colour of the class pixels of each tracked run"""
    return {y: np.median(lin_ref[y, s:e][mask[y, s:e]], 0) for y, (_, _, s, e) in t.items() if mask[y, s:e].any()}


# --- the GLB ---
raw = open(args.glb, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
bl = struct.unpack('<I', raw[20 + jl:24 + jl])[0]
buf = bytearray(raw[28 + jl:28 + jl + bl])


def read(i):
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
    nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    st = bv.get('byteStride', 0) or np.dtype(dt).itemsize * nc
    x = np.lib.stride_tricks.as_strided(np.frombuffer(bytes(buf), dt, offset=bv.get('byteOffset', 0) + a.get(
        'byteOffset', 0)), (a['count'], nc), (st, np.dtype(dt).itemsize))
    return np.array(x).astype(np.float64)


def add(arr, target, kind=None):
    buf.extend(bytes(-len(buf) % 4))
    d['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=arr.nbytes, target=target))
    buf.extend(arr.tobytes())
    ct = {np.dtype('<f4'): 5126, np.dtype('<u4'): 5125, np.dtype('u1'): 5121, np.dtype('<u2'): 5123}[arr.dtype]
    acc = dict(bufferView=len(d['bufferViews']) - 1, componentType=ct, count=len(arr),
               type='SCALAR' if arr.ndim == 1 else f'VEC{arr.shape[1]}')
    if kind == 'POSITION':
        acc['min'], acc['max'] = arr.min(0).tolist(), arr.max(0).tolist()
    d['accessors'].append(acc)
    return len(d['accessors']) - 1


assert not any(me['name'] == args.name for me in d['meshes']), 'the input already has ' + args.name
off = np.array([args.dx, 0, args.dz])
skinned = {n['mesh'] for n in d['nodes'] if 'mesh' in n and 'skin' in n}
body = next(read(me['primitives'][0]['attributes']['POSITION']) + (off if mi in skinned else 0)
            for mi, me in enumerate(d['meshes']) if me['name'] == 'A1 projected body')
fx = {k: refviews.feet_x(views, k, body) for k in ('front', 'side')}


def to_model(k, px, py):
    """turnaround pixel (px, py) of view k -> (horizontal model coordinate along the view's right axis, y)"""
    v = views[k]
    s = v['bot'] - v['top']
    return (px - v['cx']) / s + fx[k], (v['bot'] - py) / s


# --- build ---
dbg = Image.fromarray((ref * 255).astype(np.uint8)) if args.debug else None
dd = ImageDraw.Draw(dbg) if dbg else None
P_all, F_all, C_all, U_all, report = [], [], [], [], {}
tracked = np.zeros(ref.shape[:2], bool)  # --mask


def mark(t):
    for y, (_, _, s0, e0) in t.items():
        tracked[y, s0:e0] = True


sides = args.sides.split(',')
for lk in spec:
    mask = CLASSES[lk['class']]
    st = track(mask, lk['side']['seed'], lk['side']['rows'])
    assert st, 'no side track for ' + lk['name']
    s_rows, s_c, s_w = smooth_track(st, lk.get('slope_width', False))
    mark(st)
    s_col = run_colour(st, mask)
    for side in sides:
        ft = track(mask, lk['front'][side]['seed'], lk['front'][side]['rows'])
        assert ft, f"no front track for {lk['name']} {side}"
        f_rows, f_c, f_w = smooth_track(ft, lk.get('slope_width', False))
        mark(ft)
        f_col = run_colour(ft, mask)
        r0, r1 = min(f_rows[0], s_rows[0]), max(f_rows[-1], s_rows[-1])
        if 'root' in lk:  # A30: from this point (the knot of the bow) to the first tracked row
            (rs, rsw), (rf, rfw) = [(lk['root'][k], lk['root'].get('width', 4)) for k in ('side', side)]
            s_rows, s_c, s_w = np.r_[rs[1], s_rows], np.r_[rs[0], s_c], np.r_[rsw, s_w]
            f_rows, f_c, f_w = np.r_[rf[1], f_rows], np.r_[rf[0], f_c], np.r_[rfw, f_w]
            r0 = min(r0, rs[1], rf[1])
        r0 -= lk.get('root_extend', 0)  # held straight up from the first tracked row, into the hair
        rows = np.arange(r0, r1 + 1, args.step)
        if rows[-1] != r1:
            rows = np.r_[rows, r1]
        xpx = np.interp(rows, f_rows, f_c)
        zpx = np.interp(rows, s_rows, s_c)
        wx = np.interp(rows, f_rows, f_w) * lk.get('front_scale', 1)
        wz = np.interp(rows, s_rows, s_w) * lk.get('side_scale', 1)
        wmax = lk.get('width_max', 14)
        wx, wz = np.clip(wx, 1, wmax), np.clip(wz, 1, wmax)
        x, y = to_model('front', xpx, rows)
        zv, _ = to_model('side', zpx, rows)
        z = -zv  # side view (yaw 90): image right = -z
        C = np.c_[x, y, z]
        s = views['front']['bot'] - views['front']['top']
        n = len(rows)
        i = np.arange(n)
        taper = np.clip((n - 1 - i) / max(1, lk.get('taper', 0.15) * (n - 1)), 0, 1) ** 0.7
        rt = lk.get('root_taper', 0)
        if rt:
            u = np.clip(i / max(1, rt * (n - 1)), 0, 1)
            taper = taper * (0.25 + 0.75 * u * u * (3 - 2 * u))
        # colour per ring: the views' run colours at that row, nearest tracked row where none
        cols = []
        for r in rows:
            c = [t[r] for t in (f_col, s_col) if r in t]
            cols.append(np.mean(c, 0) if c else None)
        known = [j for j, c in enumerate(cols) if c is not None]
        for j in range(n):
            if cols[j] is None:
                cols[j] = cols[min(known, key=lambda k: abs(k - j))]
        cols = np.array(cols)
        if args.smooth_shape:
            C = gaussian_filter1d(C, args.smooth_shape, axis=0, mode='nearest')
            wx = gaussian_filter1d(wx, args.smooth_shape, mode='nearest')
            wz = gaussian_filter1d(wz, args.smooth_shape, mode='nearest')
        T = np.gradient(C, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True)
        sgn = 1.0 if side == 'L' else -1.0
        if lk.get('section', 'strip') == 'strip':
            # a flat elliptic strip (semi-axes A along u, B = thick / 2 along v) turned by phi from the x axis, the
            # outer edge further back (the lock lies along the side of the face). A and phi are solved so that its
            # two projections have the tracked half-widths hx, hz exactly:
            # hx^2 = A^2 cos^2 + B^2 sin^2, hz^2 = A^2 sin^2 + B^2 cos^2.
            hx, hz = wx / 2, wz / 2
            B = np.minimum(lk.get('thick', 3.0) / 2, 0.9 * np.minimum(hx, hz))
            A = np.sqrt(hx ** 2 + hz ** 2 - B ** 2)
            phi = np.arccos(np.sqrt(np.clip((hx ** 2 - B ** 2) / np.maximum(A ** 2 - B ** 2, 1e-9), 0, 1)))
            ua = np.c_[sgn * np.cos(phi), np.zeros(n), -np.sin(phi)]
            va = np.c_[sgn * np.sin(phi), np.zeros(n), np.cos(phi)]
            ra, rb = A / s * taper + 1e-4, B / s * taper + 1e-4
        else:  # ellipse: front width along x, side width along z
            ua, va = np.tile([1.0, 0, 0], (n, 1)), np.tile([0, 0, 1.0], (n, 1))
            ra, rb = wx / 2 / s * taper + 1e-4, wz / 2 / s * taper + 1e-4
        ex = ua - (ua * T).sum(1, keepdims=True) * T
        ex /= np.linalg.norm(ex, axis=1, keepdims=True)
        ez = np.cross(T, ex)
        ez *= np.sign((ez * va).sum(1, keepdims=True) + 1e-9)
        ang = np.linspace(0, 2 * np.pi, args.seg, endpoint=False)
        ring = (C[:, None] + ra[:, None, None] * np.cos(ang)[None, :, None] * ex[:, None]
                + rb[:, None, None] * np.sin(ang)[None, :, None] * ez[:, None])
        nrm = (np.cos(ang)[None, :, None] * ex[:, None] / ra[:, None, None]
               + np.sin(ang)[None, :, None] * ez[:, None] / rb[:, None, None]).reshape(-1, 3)
        nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
        base = sum(len(p) for p in P_all)
        P = ring.reshape(-1, 3)
        vcol = np.repeat(cols, args.seg, 0)
        if args.colour == 'project':
            # per vertex: the drawing's class pixels around the vertex's projection, weighted by facing
            acc, wsum = vcol * args.prior, np.full(len(P), args.prior)
            for k, dirn in (('front', np.array([0, 0, 1.0])), ('side', np.array([1.0 if side == 'L' else -1.0, 0, 0]))):
                lowc, cover = low[lk['class']]
                px, py, _ = refviews.to_px(views, k, P, fx[k])
                cv = refviews.bilinear(cover[..., None], px, py)[:, 0]
                c = refviews.bilinear(lowc, px, py) / np.maximum(cv, 1e-6)[:, None]
                w = np.clip(nrm @ dirn, 0, 1) ** 2 * (cv > args.min_cover)
                acc += c * w[:, None]
                wsum += w
            vcol = acc / wsum[:, None]
        F = []
        for i in range(n - 1):
            for j in range(args.seg):
                a, b = i * args.seg + j, i * args.seg + (j + 1) % args.seg
                F += [(a, a + args.seg, b), (b, a + args.seg, b + args.seg)]
        top = len(P)  # cap the root
        P = np.vstack([P, C[:1]])
        F += [(top, (j + 1) % args.seg, j) for j in range(args.seg)]
        P_all.append(P)
        F_all.append(np.array(F) + base)
        C_all.append(np.vstack([vcol, cols[:1]]))
        U_all.append(np.r_[np.repeat(np.arange(n) / max(1, n - 1), args.seg), 0.0])  # 0 at the root, 1 at the tip
        key = f"{lk['name']} {side}"
        report[key] = dict(rows=[int(r0), int(r1)], front_rows=[int(f_rows[0]), int(f_rows[-1])],
                           side_rows=[int(s_rows[0]), int(s_rows[-1])], root=C[0].round(4).tolist(),
                           tip=C[-1].round(4).tolist(), width_mm=[round(float(wx.max() / s * 1000), 1),
                                                                  round(float(wz.max() / s * 1000), 1)])
        print(key, report[key])
        if dd:
            colr = (0, 255, 0) if lk['class'] == 'hair' else (0, 200, 255)
            for (k, rr, cc, ww) in (('front', f_rows, f_c, f_w), ('side', s_rows, s_c, s_w)):
                for r, c, w in zip(rr, cc, ww):
                    dd.point((c, r), fill=colr)
                    dd.point((c - w / 2, r), fill=(255, 255, 0))
                    dd.point((c + w / 2, r), fill=(255, 255, 0))
if dbg:  # the head of the front and side views, 3x
    crops = [dbg.crop((250, 60, 460, 230)), dbg.crop((860, 60, 1010, 230))]
    out = Image.new('RGB', (sum(c.width for c in crops) * 3, 170 * 3), 'white')
    xo = 0
    for c in crops:
        out.paste(c.resize((c.width * 3, c.height * 3), Image.NEAREST), (xo, 0))
        xo += c.width * 3
    out.save(args.debug, quality=92)

P = np.vstack(P_all)
F = np.vstack(F_all)
col = np.clip(np.vstack(C_all), 0, 1)
# vertex normals (area-weighted)
fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
N = np.zeros_like(P)
for k in range(3):
    np.add.at(N, F[:, k], fn)
N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)

skin = d['skins'][0]
names = [d['nodes'][j]['name'] for j in skin['joints']]
J = np.zeros((len(P), 4), 'u1')
W = np.zeros((len(P), 4), '<f4')
bones = args.parent.split(',')
J[:, 0] = names.index(bones[0])
W[:, 0] = 1
if len(bones) > 1:  # root bone -> tip bone along each lock
    u = np.concatenate(U_all)
    J[:, 1] = names.index(bones[1])
    W[:, 1] = u * u * (3 - 2 * u)
    W[:, 0] = 1 - W[:, 1]
    J[W == 0] = 0  # glTF: unused influences name joint 0
d['materials'].append({'name': args.name, 'doubleSided': True, 'extensions': {'KHR_materials_unlit': {}},
                       'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0,
                                                'roughnessFactor': 1}})
prim = dict(attributes=dict(POSITION=add((P - off).astype('<f4'), 34962, 'POSITION'), NORMAL=add(N.astype('<f4'), 34962),
                            COLOR_0=add(np.c_[col, np.ones(len(P))].astype('<f4'), 34962),
                            JOINTS_0=add(J, 34962), WEIGHTS_0=add(W, 34962)),
            indices=add(F.astype('<u4').ravel(), 34963), material=len(d['materials']) - 1)
d['meshes'].append(dict(name=args.name, primitives=[prim]))
hair_node = next(i for i, n in enumerate(d['nodes']) if n.get('mesh') is not None
                 and d['meshes'][n['mesh']]['name'] == 'A1 hair')
d['nodes'].append(dict(name=args.name, mesh=len(d['meshes']) - 1, skin=d['nodes'][hair_node].get('skin', 0)))
new = len(d['nodes']) - 1
parent = next((i for i, n in enumerate(d['nodes']) if hair_node in n.get('children', [])), None)
if parent is not None:
    d['nodes'][parent]['children'].append(new)
else:
    d['scenes'][d.get('scene', 0)]['nodes'].append(new)
print('%s: %d vertices, %d faces' % (args.name, len(P), len(F)))

buf.extend(bytes(-len(buf) % 4))
d['buffers'] = [dict(byteLength=len(buf))]
js = json.dumps(d, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
with open(args.out, 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    fh.write(struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
if args.report:
    json.dump(report, open(args.report, 'w'), indent=1)
if args.export:
    import trimesh
    trimesh.Trimesh(P, F, process=False).export(args.export)
if args.mask:
    from scipy.ndimage import binary_dilation
    m = binary_dilation(tracked, iterations=args.mask_grow) if args.mask_grow else tracked
    m[:args.mask_from] = False
    if args.mask_add:
        m |= np.asarray(Image.open(args.mask_add).convert('L')) > 127
    Image.fromarray((m * 255).astype(np.uint8)).save(args.mask)
    print('mask: %d px -> %s' % (m.sum(), args.mask))
print(args.out)
