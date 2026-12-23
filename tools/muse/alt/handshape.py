"""A60: both hands as one smooth shape each, from the three views of the drawing.

Usage: python handshape.py turnaround.png in.glb out.glb [--spec handshape.json] [--right grip]

The v30 hands (A18) were turned a quarter round the wrist: the drawing has the back of the hand to the side and the thumb
to the front, the model had the back to the front. Here a hand is a distance field: chains of balls along the bones
(joints read from the front view [column, row] and the side view [column]), melted together softly, meshed, thinned out
and put back on the surface. The picture is a ramp fitted to the drawing: its hand pixels against the direction of the
surface and how hidden the place is, so nothing is projected and all sides get the same light.
--right grip (game version): the right hand closed round the flintlock, from "grip" in the spec.
"""
import argparse
import json
from pathlib import Path

import fast_simplification
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import PchipInterpolator
from skimage.measure import marching_cubes

from glbedit import Glb

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('handshape.json')))
ap.add_argument('--right', choices=('open', 'grip'), default='open')
args = ap.parse_args()
spec = json.load(open(args.spec))
NEW = 'A60 hands'
K = 801.0
MID, FEET, SIDE = 351.0, 807.5, 921.0


# --- distance field ---------------------------------------------------------------------------------------------------
def chain(joints, step=0.5):
    """points [x, row, z, radius] -> short pieces of a smooth curve through them"""
    a = np.array(joints, float)
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(a[:, :3], axis=0), axis=1))]
    if len(a) == 2:
        s = np.linspace(0, t[-1], 2)
        return np.c_[[np.interp(s, t, a[:, k]) for k in range(4)]].T
    s = np.linspace(0, t[-1], max(3, int(t[-1] / 2.0)))
    return np.c_[[PchipInterpolator(t, a[:, k])(s) for k in range(4)]].T


def tube(P, c):
    """distance to a chain of balls whose size changes along it"""
    out = np.full(len(P), 1e9)
    for a, b in zip(c[:-1], c[1:]):
        d = b[:3] - a[:3]
        t = np.clip((P - a[:3]) @ d / max(d @ d, 1e-12), 0, 1)
        out = np.minimum(out, np.linalg.norm(P - a[:3] - t[:, None] * d, axis=1) - a[3] - t * (b[3] - a[3]))
    return out


def melt(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


class Hand:
    def __init__(self, s):
        self.palm = [chain(c) for c in s['palm']]
        self.fingers = [chain(c) for c in s['fingers']]
        self.k = s['melt']
        self.tips = np.array([c[-1] for c in s['fingers']], float)[:, :3]

    def __call__(self, P):
        kp, kf, kj = self.k
        palm = None
        for c in self.palm:
            d = tube(P, c)
            palm = d if palm is None else melt(palm, d, kp)
        hand = None
        for c in self.fingers:
            d = melt(tube(P, c), palm, kj)
            hand = d if hand is None else melt(hand, d, kf)
        return hand

    def normal(self, P, e=0.15):
        n = np.stack([self(P + np.eye(3)[k] * e) - self(P - np.eye(3)[k] * e) for k in range(3)], 1)
        return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

    def mesh(self, step, faces):
        every = np.vstack(self.palm + self.fingers)
        lo = (every[:, :3] - every[:, 3:]).min(0) - 3
        n = np.ceil(((every[:, :3] + every[:, 3:]).max(0) + 3 - lo) / step).astype(int)
        few = np.stack(np.meshgrid(*[np.arange(k // 4 + 2) for k in n], indexing='ij'), -1)
        V = self(few.reshape(-1, 3) * step * 4 + lo).reshape(few.shape[:3])
        V = ndi.map_coordinates(V, np.indices(n) / 4, order=1)
        near = np.nonzero(np.abs(V) < 3 * step)  # only there exactly
        V[near] = self(np.stack(near, 1) * step + lo)
        P, F, _, _ = marching_cubes(V, 0, spacing=(step,) * 3)
        P += lo
        P, F = fast_simplification.simplify(P.astype(np.float32), F.astype(np.int32), target_count=faces, agg=8)
        P = P.astype(float)
        for _ in range(3):  # back on the surface
            P -= self.normal(P) * self(P)[:, None]
        n = self.normal(P)
        if (np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]) * n[F[:, 0]]).sum() < 0:
            F = F[:, ::-1]
        return P, F.astype(int), n


def hidden(h, P, n):
    """0 in the open .. 1 between surfaces"""
    out = np.zeros(len(P))
    for d, w in ((1.2, 0.2), (3, 0.3), (6, 0.3), (10, 0.2)):
        out += w * np.clip(1 - h(P + n * d) / d, 0, 1)
    return out


# --- colours ----------------------------------------------------------------------------------------------------------
def features(h, P, row):
    n, ao = h.normal(P), hidden(h, P, h.normal(P))
    x, y, z = n.T
    tip = np.exp(-np.linalg.norm(P[:, None] - h.tips, axis=2).min(1) / 6)
    cuff = np.clip((spec['cuff'][1] - row) / (spec['cuff'][1] - spec['cuff'][0]), 0, 1)
    return np.c_[np.ones(len(n)), x, y, z, x * x, y * y, x * y, x * z, y * z, ao, ao * ao, cuff, tip]


def fit(h):
    """drawing colours against direction and hiddenness, from the pixels where front, back and side view see the hand"""
    ref = np.asarray(Image.open(args.ref).convert('RGB'), float) / 255
    s = spec['read']
    rows, out, col = np.arange(*s['rows'], 0.5), [], []
    grow = lambda r: s['side'][0] + (r - s['side'][0]) * s['side'][1]
    for view, sign in (('front', -1), ('back', 1), ('side', -1)):
        a = np.arange(*(s['cols side'] if view == 'side' else s['cols front']), 0.5)
        R, A = (v.ravel() for v in np.meshgrid(rows, a, indexing='ij'))
        depth = np.full(len(R), -60.0)
        base = {'front': 890, 'back': 1010, 'side': 600}[view]
        way = {'front': 1, 'back': -1, 'side': -1}[view]
        for _ in range(60):  # walk along the line of sight
            P = np.c_[A, R, base + way * (depth + 60)] if view != 'side' else np.c_[base + way * (depth + 60), R, A]
            depth += np.minimum(h(P), 6)
        hit = np.abs(h(P)) < 0.05
        P, R, A = P[hit], R[hit], A[hit]
        n = h.normal(P)
        face = {'front': -n[:, 2], 'back': n[:, 2], 'side': n[:, 0]}[view]
        c = {'front': A, 'back': 1573.4 - (A - MID), 'side': A + s['shift']}[view]
        r = grow(R) if view == 'side' else R
        rgb = np.stack([ndi.map_coordinates(ref[..., k], [r - 0.5, c - 0.5], order=1) for k in range(3)], 1)
        skin = (rgb[:, 0] > 0.52) & (rgb[:, 0] - rgb[:, 2] > 0.05) & (rgb[:, 0] - rgb[:, 2] < 0.32) & (rgb[:, 1] > 0.4) & (face > 0.35)
        out.append(features(h, P, P[:, 1])[skin])
        col.append(rgb[skin])
        print(f'{view}: {hit.sum()} points of the hand, {skin.sum()} read')
    X, Y = np.vstack(out), np.vstack(col)
    w = np.ones(len(X))
    for _ in range(8):  # strands, edges and cloth count less
        B = np.linalg.solve((X * w[:, None]).T @ X + np.eye(X.shape[1]) * 1e-3 * len(X), (X * w[:, None]).T @ Y)
        e = np.linalg.norm(X @ B - Y, axis=1)
        w = 1 / (1 + (e / 0.07) ** 2)
    print(f'colour fit: mean error {np.average(e, weights=w):.3f}')
    return B


def paint(h, P, B, row):
    return np.clip(features(h, P, row) @ B, spec['dark'], 1)


def nails(h, s, B, start):
    """a thin shell on the end of every finger; its rim lies in the skin"""
    m = spec['nail']
    r, a = np.r_[0, 0.45, 0.8, 1.0], np.arange(m['around']) * 2 * np.pi / m['around']
    U = np.vstack([[0, 0]] + [np.c_[np.cos(a), np.sin(a)] * q for q in r[1:]])
    rim = np.r_[0, np.repeat(r[1:], len(a))]
    F = [[0, 1 + k, 1 + (k + 1) % len(a)] for k in range(len(a))]
    for q in range(2):
        i, j = 1 + q * len(a), 1 + (q + 1) * len(a)
        F += [f for k in range(len(a)) for l in [(k + 1) % len(a)] for f in ([i + k, j + k, j + l], [i + k, j + l, i + l])]
    P, C, FF = [], [], []
    for c, up in zip(s['fingers'], s['nails']):
        c = np.array(c, float)
        tip, way = c[-1, :3], c[-1, :3] - c[-2, :3]
        way /= np.linalg.norm(way)
        up = np.array(up, float) - way * (np.array(up, float) @ way)
        up /= np.linalg.norm(up)
        across = np.cross(way, up)
        size = c[-1, 3] / 1.4
        u = np.sign(U) * np.abs(U) ** 0.86  # a rounded box
        turn = u[:, 1] * m['wide']
        ray = up * np.cos(turn)[:, None] + across * np.sin(turn)[:, None]
        Q = tip + way * ((u[:, 0] * m['long'] - m['back']) * size)[:, None]
        for _ in range(12):
            Q = Q - ray * h(Q)[:, None]
        out = np.interp(rim, [0, 0.8, 1], [m['high'], m['high'] * 0.8, -0.08])
        col = paint(h, Q, B, Q[:, 1])
        P.append(Q + ray * out[:, None])
        shine = np.clip(1 - np.abs(turn + 0.35) / 0.35, 0, 1) * (rim < 0.95) * m['shine']
        C.append(np.clip(col * m['tint'] * np.where(rim > 0.9, m['edge'], 1)[:, None] + shine[:, None], 0, 1))
        f = np.array(F) + start + len(U) * len(FF)
        FF.append(f if np.cross(P[-1][1] - P[-1][0], P[-1][2] - P[-1][0]) @ up > 0 else f[:, ::-1])
    return np.vstack(P), np.vstack(C), np.vstack(FF)


# --- put together -----------------------------------------------------------------------------------------------------
g = Glb(args.src)
rig = next(n for n in g.d['nodes'] if n.get('name') == 'Kurumi Rig')
back = np.array(rig.get('translation', [0, 0, 0]))
names = [g.d['nodes'][j]['name'] for j in g.d['skins'][0]['joints']]
model = lambda Q, s: np.c_[s * (Q[:, 0] - MID) / K, (FEET - Q[:, 1]) / K, (SIDE - Q[:, 2]) / K] - [0, 0, back[2]]
def grip():
    """the closed hand: the palm of the open one, fingers from "grip" [along the hand, towards the palm, to the little
    finger, radius] px from the hand joint, the frame that flintlock.py uses too"""
    f, s = spec['frame'], spec['grip']
    A = np.array([f['along'], f['palm'], f['back']], float)
    put = lambda c: [list(np.array(p[:3]) @ A + f['joint']) + [p[3]] for p in c]
    return dict(palm=[c for c in spec['open']['palm'][:s['palm kept']]] + [put(c) for c in s['palm']],
                fingers=[put(c) for c in s['fingers']], nails=[np.array(u, float) @ A for u in s['nails']], melt=s['melt'])


def build(s, B):
    h = Hand(s)
    Q, F, _ = h.mesh(spec['step'], spec['faces'])
    P2, C2, F2 = nails(h, s, B, len(Q))
    return np.vstack([Q, P2]), np.vstack([F, F2]), np.vstack([paint(h, Q, B, Q[:, 1]), C2])


B = fit(Hand(spec['open']))
both = {1: build(spec['open'], B)}
both[-1] = both[1] if args.right == 'open' else build(grip(), B)
ax = np.array(spec['wrist']['axis'], float)
lo, hi = spec['wrist']['blend']
VP, VF, VC, VJ, VW = [], [], [], [], []
for s, side in ((1, 'L'), (-1, 'R')):
    Q, F, C = both[s]
    w = np.clip(((Q - spec['wrist']['joint']) @ ax / np.linalg.norm(ax) - lo) / (hi - lo), 0, 1)
    w = w * w * (3 - 2 * w)
    VF.append((F if s > 0 else F[:, ::-1]) + sum(len(v) for v in VP))
    VP.append(model(Q, s))
    VC.append(C)
    VW.append(np.c_[w, 1 - w, 0 * w, 0 * w])
    VJ.append(np.where(VW[-1] > 0, [names.index('hand.' + side), names.index('forearm.' + side), 0, 0], 0))
VF = np.vstack(VF)
g.add_mesh(NEW, np.vstack(VP), VF, np.vstack(VC), np.vstack(VJ), np.vstack(VW), 'A54 sleeves')
for m in spec['drop']:
    g.drop(m)
g.pack()
g.save(args.out)
print(args.out, sum(len(v) for v in VP), 'vertices,', len(VF), 'faces')
