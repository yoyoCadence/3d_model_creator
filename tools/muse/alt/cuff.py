"""A38: the lower sleeve - plain forearm, two cuff ruffles, the lacing as cords, and the wrist inside the cuff.

Usage: python cuff.py turnaround.png fit.glb out.glb --tube             (after sleeve.py --tube, before reproject.py)
       python cuff.py turnaround.png --mask mask.png [--mask-add o.png] (cords and cuff, for reproject.py / bake.py --exclude)
       python cuff.py turnaround.png in.glb out.glb [--spec cuff.json] [--seg 144] [--rows 9] [--report r.json]

Below the elbow the generated sleeve bulges backwards out of the drawn outline, so the side view paints the red bow of
the waist onto it; its cuff is torn, and slivers of the generated wrist stick out of it. The four drawn arms (front and
back view) agree on the outline of the sleeve to 1-2 px, so:
- --tube drops the generated arm from t0 down (hand included: a separate piece there) and lofts the sleeve down to the
  wrist band, width from the front view, depth from the side view; the lower end is closed inside the cuff;
- the ruffles run through three rings (wrist band, middle, hem), each given in the front and the side view;
- the cords are drawn in the side view; every point is moved out to the sleeve along the line of sight, then lifted off
  it, the upper one of a crossing more, which gives the zigzag that the front view shows at the edge of the sleeve;
- the wrist continues the modelled hand up into the cuff, in its own colour.
Colours only from pixels that belong to the part; weights: forearm (the wrist: from the hand to the forearm).
"""
import argparse
import json
import os

import numpy as np
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skimage.color import rgb2lab

import refviews
from glbedit import Glb
from parts import rim, ring_faces, solid, spread, zipper

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src', nargs='?')
ap.add_argument('out', nargs='?')
ap.add_argument('--spec', default=os.path.join(HERE, 'cuff.json'))
ap.add_argument('--sleeve', default=os.path.join(HERE, 'sleeve.json'), help='for the frame and the mirror column')
ap.add_argument('--tube', action='store_true')
ap.add_argument('--mask', default=None)
ap.add_argument('--mask-add', default=None)
ap.add_argument('--seg', type=int, default=144)
ap.add_argument('--rows', type=int, default=9)
ap.add_argument('--thickness', type=float, default=0.8, help='px')
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--report', default=None)
args = ap.parse_args()

spec = json.load(open(args.spec))
upper = json.load(open(args.sleeve))
fr, mirror = upper['frame'], upper['mirror']
ref, views = refviews.load(args.ref, mirror=True)
lab = rgb2lab(np.clip(ref, 0, 1))
fv, sv, bv = views['front'], views['side'], views['back']
S = fv['bot'] - fv['top']
H, Wd = ref.shape[:2]
ax2 = np.array(fr['axis'], float) / np.linalg.norm(fr['axis'])  # down the arm, image coordinates
out2 = np.array([ax2[1], -ax2[0]])  # outwards across the arm

if args.mask:
    k = spec['mask']
    im = Image.new('L', (Wd, H))
    d = ImageDraw.Draw(im)
    b = bv['cx'] + fv['cx']  # front column x of a point is back column b - x
    p = np.array(k['front'], float)
    for x in (p[:, 0], mirror - p[:, 0], b - p[:, 0], b - mirror + p[:, 0]):
        d.polygon(list(zip(x, p[:, 1])), fill=255)
    d.polygon([tuple(q) for q in k['side']], fill=255)
    red = np.zeros((H, Wd), bool)
    for x0, y0, x1, y1 in k['red_side']:
        red[y0:y1, x0:x1] = lab[y0:y1, x0:x1, 1] > k['red_a']
    yy, xx = np.mgrid[:H, :Wd] + 0.5
    t = spec['tube']
    for x in (xx, mirror - xx, b - xx, mirror - b + xx):  # the cords at the edge of the sleeve
        q = np.stack([x - fr['centre'][0], yy - fr['centre'][1]], -1)
        tt, u = q @ ax2, q @ out2
        red |= (tt > t['t0'] - 4) & (tt < t['t'][-1] + 4) & (u > k['red_front_u']) & (u < 20) & (lab[..., 1] > 14)
    m = np.asarray(im) > 0
    m = ndi.binary_dilation(m | red, iterations=1)[:, :Image.open(args.ref).width]
    print('cuff mask', int(m.sum()), 'px')
    if args.mask_add:
        m |= np.asarray(Image.open(args.mask_add).convert('L')) > 127
    Image.fromarray(m.astype(np.uint8) * 255).save(args.mask)
    raise SystemExit

off = np.array([args.dx, 0, args.dz])
if args.tube:
    mesh = trimesh.load(args.src, force='mesh', process=False)
    BP, BF = np.array(mesh.vertices), np.array(mesh.faces)
else:
    g = Glb(args.src)
    prim = g.mesh('A1 projected body')['primitives'][0]
    BP = np.array(g.view(prim['attributes']['POSITION']), float) + off
fx = {k: refviews.feet_x(views, k, BP) for k in ('front', 'side', 'back')}


def mx(px):
    return (np.asarray(px, float) - fv['cx']) / S + fx['front']


def my(row):
    return (fv['bot'] - np.asarray(row, float)) / S


def mz(px):
    return -((np.asarray(px, float) - sv['cx']) / (sv['bot'] - sv['top']) + fx['side'])


C = np.array([mx(fr['centre'][0]), my(fr['centre'][1]), mz(fr['side'])])
A = np.array([ax2[0], -ax2[1], 0])  # model frame, left arm
E = np.array([out2[0], -out2[1], 0])
Z = np.array([0, 0, 1.0])
mirror_x = 2 * mx(mirror / 2)


def flip(P):
    return np.asarray(P) * [-1, 1, 1] + [mirror_x, 0, 0]


def outward(P, F):
    return F[:, ::-1] if trimesh.Trimesh(P, F, process=False).volume < 0 else F


def sections(section0=None):
    """the sleeve: rings of 96 points from t0 to the wrist band; section0: radius per angle of the mesh at t0"""
    t = spec['tube']
    ts = np.arange(t['t0'], t['t'][-1] + 0.01, 1.0)
    th = np.arange(96) * 2 * np.pi / 96
    smooth = {k: ndi.gaussian_filter1d(np.interp(ts, t['t'], np.array(t[k], float)), 1.5, mode='nearest') for k in ('u0', 'u1', 'side0', 'side1')}
    cu, hu = (smooth['u0'] + smooth['u1']) / 2, (smooth['u1'] - smooth['u0']) / 2
    cv, hv = (mz((smooth['side0'] + smooth['side1']) / 2) - C[2]) * S, (smooth['side1'] - smooth['side0']) / 2
    e = 2 / 2.3
    c, s = np.sign(np.cos(th)) * np.abs(np.cos(th)) ** e, np.sign(np.sin(th)) * np.abs(np.sin(th)) ** e
    U, Vv = cu[:, None] + hu[:, None] * c, cv[:, None] + hv[:, None] * s
    if section0 is not None:
        r = section0(cu[0], cv[0], th)
        w = np.clip(1 - (ts - ts[0]) / t['ramp'], 0, 1)[:, None]
        w = w * w * (3 - 2 * w)
        U = U * (1 - w) + (cu[0] + r * np.cos(th)) * w
        Vv = Vv * (1 - w) + (cv[0] + r * np.sin(th)) * w
    T = C + (ts[:, None, None] * A + U[..., None] * E + Vv[..., None] * Z) / S
    return ts, cu, cv, U, Vv, T


if args.tube:
    t = spec['tube']
    keep = np.ones(len(BF), bool)
    add_v, add_f, n0 = [], [], len(BP)
    for left in (True, False):
        q = ((BP if left else flip(BP)) - C) * S
        tt, u, v = q @ A, q @ E, q[:, 2]
        near = (tt > t['t0'] - 6) & (np.hypot(u + 10, v) < t['reach'])
        below = near & (tt > t['t0'])
        f = BF[below[BF].all(1)]
        lb = connected_components(coo_matrix((np.ones(2 * len(f)), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])),
                                             (len(BP),) * 2), directed=False)[1]
        arm = lb == np.argmax(np.bincount(lb[f[:, 0]]))  # sleeve, cuff and generated hand
        assert abs(np.median(u[arm & (tt < t['t0'] + 5)]) + 8) < 12, 'that is not the arm'

        def section0(cu, cv, th):
            tri = np.stack([tt, u, v], 1)[BF[near[BF].all(1)]]
            w0 = t['t0']
            tri = tri[(tri[..., 0].min(1) <= w0) & (tri[..., 0].max(1) >= w0) & (np.abs(tri[..., 1].mean(1) - cu) < 25)]
            pts = []
            for a, b in ((0, 1), (1, 2), (2, 0)):
                x = tri[(tri[:, a, 0] - w0) * (tri[:, b, 0] - w0) <= 0]
                x = x[x[:, a, 0] != x[:, b, 0]]
                k = ((w0 - x[:, a, 0]) / (x[:, b, 0] - x[:, a, 0]))[:, None]
                pts.append(x[:, a, 1:] * (1 - k) + x[:, b, 1:] * k)
            pts = np.vstack(pts) - [cu, cv]
            ang, rad = np.arctan2(pts[:, 1], pts[:, 0]), np.hypot(*pts.T)
            i = np.argsort(ang)
            return np.interp((th + np.pi) % (2 * np.pi) - np.pi, ang[i], rad[i], period=2 * np.pi)

        ts, cu, cv, U, Vv, T = sections(section0)
        m = len(ts)
        T = np.vstack([T.reshape(-1, 3), T[-1].mean(0)])  # last: the closed end inside the cuff
        k = np.arange(96) + 96 * (m - 1)
        F = np.vstack([ring_faces(96, m), np.stack([k, np.roll(k, -1), np.full(96, 96 * m)], 1)])
        F = F if (np.cross(T[F[0, 1]] - T[F[0, 0]], T[F[0, 2]] - T[F[0, 0]]) @ (T[F[0, 0]] - T[:96].mean(0))) > 0 else F[:, ::-1]
        drop = arm[BF].any(1)
        keep &= ~drop
        touch = np.zeros(len(BP), bool)
        touch[BF[drop]] = True
        loop = rim(BF[~drop], touch & near)
        c = np.array([cu[0], cv[0]])
        Z_ = zipper(loop, np.stack([u, v], 1)[loop] - c, np.arange(96) + n0, np.stack([U[0], Vv[0]], 1) - c)
        if not left:
            T, F = flip(T), F[:, ::-1]
        allv = np.vstack([BP] + add_v + [T])
        cen = C + (ts[0] * A + cu[0] * E + cv[0] * Z) / S
        n = np.cross(allv[Z_[:, 1]] - allv[Z_[:, 0]], allv[Z_[:, 2]] - allv[Z_[:, 0]])
        if (n * (allv[Z_].mean(1) - (cen if left else flip(cen)))).sum() < 0:
            Z_ = Z_[:, ::-1]
        add_v.append(T)
        add_f += [Z_, F + n0]
        n0 += len(T)
        print('arm', 'L' if left else 'R', int(drop.sum()), 'faces replaced by', len(F), 'rim', len(loop), 'points')
    V, F = np.vstack([BP] + add_v), np.vstack([BF[keep]] + add_f)
    col = np.asarray(mesh.visual.vertex_colors)
    col = np.vstack([col, col[cKDTree(BP).query(np.vstack(add_v))[1]]])
    used = np.unique(F)
    new = np.full(len(V), -1)
    new[used] = np.arange(len(used))
    trimesh.Trimesh(V[used], new[F], vertex_colors=col[used], process=False).export(args.out)
    raise SystemExit

# --- ruffles ------------------------------------------------------------------------------------------------------------
th = np.arange(args.seg) * 2 * np.pi / args.seg  # 0 = outer side, 90 degrees = front, 180 = towards the body


def ring(r):
    a, x, y = np.array(r['front'], float).T
    a = np.radians(np.r_[a, 360 - a[-2:0:-1], 360])  # the same behind
    xy = [CubicSpline(a, np.r_[c, c[-2:0:-1], c[0]], bc_type='periodic')(th) if len(c) > 3 else
          (c[0] + c[-1]) / 2 + (c[0] - c[-1]) / 2 * np.cos(th) + (c[1] - (c[0] + c[-1]) / 2) * np.sin(th) ** 2 for c in (x, y)]
    c, h = r['side']
    return np.stack([mx(xy[0]), my(xy[1]), mz(c) + h / S * np.sin(th)], 1)


def clear(T, H, gap):
    """moves the columns of the ruffle T (rows x points) that come closer than gap px to the hand H (points) outwards,
    away from the line through the hand, evenly around"""
    c = H.mean(0)
    d = np.linalg.svd(H - c, full_matrices=False)[2][0]
    d *= -np.sign(d[1])  # towards the fingers
    x = np.cross(d, Z)
    x /= np.linalg.norm(x)
    y = np.cross(d, x)
    polar = [np.stack([np.arctan2((q - c) @ y, (q - c) @ x), np.hypot((q - c) @ y, (q - c) @ x) * S, (q - c) @ d * S], -1)
             for q in (T, H)]
    t, h = polar
    need = np.zeros(T.shape[:2])
    for i in range(len(T) // 3, len(T)):  # above that the wrist is well inside
        near = np.abs(h[None, :, 2] - t[i, :, None, 2]) < 3
        near &= np.abs((h[None, :, 0] - t[i, :, None, 0] + np.pi) % (2 * np.pi) - np.pi) < 0.25
        need[i] = np.where(near, h[None, :, 1], -99).max(1) + gap - t[i, :, 1]
    need = ndi.gaussian_filter1d(ndi.maximum_filter1d(np.clip(need.max(0), 0, None), T.shape[1] // 12, mode='wrap'), T.shape[1] / 36, mode='wrap')
    a = t[..., 0]
    ramp = np.clip(np.linspace(0, 3, len(T)), 0, 1)[:, None, None]
    return T + ramp * need[None, :, None] * (np.cos(a)[..., None] * x + np.sin(a)[..., None] * y) / S, need.max()


def ruffle(k, hand):
    """thin closed solid through the three rings, with pleats that grow towards the hem, clear of the hand"""
    R = [ring(r) for r in k['rings']]
    v = np.linspace(0, 1, args.rows)[:, None, None]
    T = R[0] * (2 * (v - .5) * (v - 1)) + R[1] * (-4 * v * (v - 1)) + R[2] * (2 * v * (v - .5))
    out_ = R[2] - R[2].mean(0)
    out_ /= np.linalg.norm(out_, axis=1, keepdims=True)
    down = R[2] - R[1]
    down /= np.linalg.norm(down, axis=1, keepdims=True)
    n = k['waves']
    wave = 0.7 * np.sin(n * th + 0.9 * np.sin(2 * th)) + 0.3 * np.sin((2 * n - 3) * th + 1)
    if 'folds' in k:  # the wrist band is a cloth wound around the wrist
        m, depth = k['folds']
        T = T + out_[None] * depth * np.abs(np.sin(m * np.pi * (v + 0.06 * np.sin(2 * th)[None, :, None]))) / S
    T = T + (out_ * (k['pleat'] * wave)[:, None] + down * (k['hem_wave'] * np.roll(wave, 3))[:, None])[None] * v ** 1.6 / S
    if 'clear' in k:
        T, moved = clear(T, hand, k['clear'])
        rep.setdefault('moved off the hand, px', []).append(round(float(moved), 1))
    P, F = solid(T, args.thickness / S)
    return P, outward(P, F), T.shape[0] * T.shape[1]


# --- cords --------------------------------------------------------------------------------------------------------------
def cords(V, F):
    """each cord a flat elliptical tube on the outer side of the sleeve; V, F: the body, as the drawn left arm"""
    q = (V - C) * S
    F = F[((q @ A > 15) & (q @ A < 125) & (np.abs(q @ E) < 45) & (np.abs(q[:, 2]) < 30))[F].all(1)]
    a, e1, e2 = V[F[:, 0]], V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]
    N = np.cross(e1, e2)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    k = spec['cords']
    parts = []
    for line, width in [(x, k['width']) for x in k['lines']] + [(x, k['bars']['width']) for x in k['bars']['lines']]:
        p = np.array(line, float)
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p[:, :2], axis=0), axis=1))]
        q = np.linspace(0, s[-1], max(8, int(s[-1] / 0.8)))
        c = np.stack([np.interp(q, s, x) for x in p.T], 1)
        c = ndi.gaussian_filter1d(c, 1.5, axis=0, mode='nearest')
        z, y = mz(c[:, 0]), my(c[:, 1])
        # where the line of sight (along x) meets the outer side of the sleeve
        det = e1[:, 1] * e2[:, 2] - e1[:, 2] * e2[:, 1]
        dy, dz = y[:, None] - a[:, 1], z[:, None] - a[:, 2]
        with np.errstate(all='ignore'):
            b1, b2 = (dy * e2[:, 2] - dz * e2[:, 1]) / det, (e1[:, 1] * dz - e1[:, 2] * dy) / det
        hit = (b1 >= -1e-6) & (b2 >= -1e-6) & (b1 + b2 <= 1 + 1e-6)
        x = np.where(hit, a[:, 0] + b1 * e1[:, 0] + b2 * e2[:, 0], -9)
        i = x.argmax(1)
        P = np.stack([x[np.arange(len(q)), i], y, z], 1)
        assert (P[:, 0] > -8).all(), 'a cord leaves the sleeve'
        n = ndi.gaussian_filter1d(N[i], 3, axis=0, mode='nearest')
        t = np.gradient(P, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        n -= (n * t).sum(1, keepdims=True) * t
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        w = np.cross(t, n)
        P = P + n * c[:, 2:] / S
        fi = np.arange(10) * 2 * np.pi / 10
        end = np.clip(np.minimum(q, q[-1] - q) / 1.2, 0.35, 1)[:, None, None]  # rounded ends
        G_ = P[:, None] + end * (width * np.cos(fi)[None, :, None] * w[:, None] + k['thick'] * np.sin(fi)[None, :, None] * n[:, None]) / S
        m = len(q)
        T = np.vstack([G_.reshape(-1, 3), P[:1], P[-1:]])
        j = np.arange(10)
        f = np.vstack([ring_faces(10, m), np.stack([(j + 1) % 10, j, np.full(10, 10 * m)], 1),
                       np.stack([j, (j + 1) % 10, np.full(10, 10 * m + 1)], 1) + np.array([1, 1, 0]) * 10 * (m - 1)])
        parts.append((T, outward(T, f)))
    return parts


# --- wrist --------------------------------------------------------------------------------------------------------------
def wrist(left):
    """tube from the cut end of the hand up into the cuff; positions in the model frame of the drawn left / right arm"""
    p = g.mesh('Tapered palm' if left else 'Tapered palm.001')['primitives'][0]
    a = p['attributes']
    P = np.array(g.view(a['POSITION']), float) + off
    col = np.array(g.view(a['COLOR_0']), float)[:, :3]
    if g.d['accessors'][a['COLOR_0']].get('normalized'):
        col /= {5121: 255, 5123: 65535}[g.d['accessors'][a['COLOR_0']]['componentType']]
    J, W = np.array(g.view(a['JOINTS_0'])), np.array(g.view(a['WEIGHTS_0']), float)
    q = ((P if left else flip(P)) - C) @ A * S
    top = q < q.min() + 3
    c0 = P[top].mean(0)
    up = C + (spec['tube']['t'][-1] * A + spec['tube']['u0'][-1] / 2 * E + spec['tube']['u1'][-1] / 2 * E) / S
    up[2] = mz((spec['tube']['side0'][-1] + spec['tube']['side1'][-1]) / 2)
    up = up if left else flip(up)
    d = up - c0
    d *= min(1, spec['wrist']['up'] / S / np.linalg.norm(d))
    dirn = d / np.linalg.norm(d)
    x = np.cross(dirn, Z)
    x /= np.linalg.norm(x)
    y = np.cross(dirn, x)
    r = P[top] - c0
    ang, rad = np.arctan2(r @ y, r @ x), np.hypot(r @ y, r @ x)
    fi = np.arange(24) * 2 * np.pi / 24
    R = np.array([np.percentile(rad[np.abs((ang - f + np.pi) % (2 * np.pi) - np.pi) < 0.4], 90) for f in fi])
    R = ndi.gaussian_filter1d(R, 1, mode='wrap') * spec['wrist']['shrink']
    ss = np.r_[-6, np.linspace(-1, np.linalg.norm(d) * S, 5)] / S / np.linalg.norm(d)
    slim = np.r_[0.8, np.ones(5)]  # the lowest ring ends inside the hand
    T = np.stack([c0 + d * s + f * R[:, None] * (np.cos(fi)[:, None] * x + np.sin(fi)[:, None] * y) for s, f in zip(ss, slim)])
    T = np.vstack([T.reshape(-1, 3), c0 + d])
    k = np.arange(24) + 24 * 5
    F = np.vstack([ring_faces(24, 6), np.stack([k, np.roll(k, -1), np.full(24, 24 * 6)], 1)])
    n = np.cross(T[F[0, 1]] - T[F[0, 0]], T[F[0, 2]] - T[F[0, 0]])
    F = F if n @ (T[F[0, 0]] - c0) > 0 else F[:, ::-1]
    joint = np.zeros(256)
    np.add.at(joint, J[top].ravel(), W[top].ravel())
    i = np.argsort(-joint)[:4]
    i[joint[i] == 0] = 0
    lin = np.array([col[top][np.argsort(np.abs((ang - f + np.pi) % (2 * np.pi) - np.pi))[:12]].mean(0) for f in fi])
    srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)
    srgb = np.vstack([np.tile(srgb, (6, 1)), srgb.mean(0)])
    return T, F, srgb, np.tile(i, (len(T), 1)), np.tile(joint[i] / joint[i].sum(), (len(T), 1))


# --- both arms ----------------------------------------------------------------------------------------------------------
RULE = dict(cloth=lambda q: (q[..., 0] < 58) & (q[..., 1] < 12),
            red=lambda q: (q[..., 1] > 24) & (q[..., 0] < 46) & (q[..., 0] > 18),
            cord=lambda q: (q[..., 1] > 32) & (q[..., 0] > 30))
own = {k: f(lab) for k, f in RULE.items()}
own['cloth'] = ndi.binary_erosion(own['cloth'])
rep = {}
names = [g.d['nodes'][j]['name'] for j in g.d['skins'][0]['joints']]
Fb = np.array(g.view(prim['indices'])).reshape(-1, 3)
out = {'A38 cuffs': [], 'A38 cords': [], 'A38 wrists': []}
for left in (True, False):
    wr = wrist(left)
    p = g.mesh('Tapered palm' if left else 'Tapered palm.001')['primitives'][0]
    hv, hf = np.array(g.view(p['attributes']['POSITION']), float) + off, np.array(g.view(p['indices'])).reshape(-1, 3)
    H = np.vstack([trimesh.sample.sample_surface(trimesh.Trimesh(v, f, process=False), 4000, seed=1)[0] for v, f in ((hv, hf), wr[:2])])
    H = H if left else flip(H)
    q = (H - C) @ A * S
    H = H[(q > spec['tube']['t'][-1] - 5) & (q < spec['tube']['t'][-1] + 45)]  # the part inside and just below the cuff
    parts = [('A38 cuffs', k['kind'], *ruffle(k, H), k.get('inside')) for k in spec['ruffles'].values()]
    parts += [('A38 cords', 'cord', P, F, len(P), None) for P, F in cords(BP if left else flip(BP), Fb if left else Fb[:, ::-1])]
    meshes = [trimesh.Trimesh(P if left else flip(P), F if left else F[:, ::-1], process=False) for _, _, P, F, _, _ in parts]
    j = names.index('forearm.L' if left else 'forearm.R')
    for i, ((name, kind, P, F, n, inside), m) in enumerate(zip(parts, meshes)):
        vv = {k: dict(views[k], sample=own[kind] & views[k]['sample']) for k in views}
        c, w = refviews.gather(ref, vv, m.vertices, np.asarray(m.vertex_normals), meshes, BP, 2, graze=0.1)
        c = c / np.maximum(w, 1e-9)[:, None]
        known = (w > 1e-4) & RULE[kind](rgb2lab(np.clip(c, 0, 1)[None])[0])  # not blended with a neighbour
        rep['%s %d %s' % ('L' if left else 'R', i, kind)] = round(float(known.mean()), 2)
        c = spread(c, known, m.edges_unique)
        if inside is not None:
            c[n:] = inside
        J, W = np.zeros((len(P), 4), int), np.zeros((len(P), 4))
        J[:, 0], W[:, 0] = j, 1
        out[name].append((m.vertices, np.array(m.faces), np.clip(c, 0, 1), J, W))
    out['A38 wrists'].append(wr)
for name, os_ in out.items():
    n0, F = 0, []
    for o in os_:
        F.append(o[1] + n0)
        n0 += len(o[0])
    P, Cc, J, W = (np.vstack([o[k] for o in os_]) for k in (0, 2, 3, 4))
    g.add_mesh(name, P - off, np.vstack(F), Cc, J, W, 'A1 projected body')
    rep[name] = dict(vertices=len(P), faces=int(sum(len(f) for f in F)))
g.save(args.out)
print('cuff', json.dumps(rep))
if args.report:
    json.dump(rep, open(args.report, 'w'), indent=1)
