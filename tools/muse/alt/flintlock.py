"""A60: the flintlock for the game version, built round the closed hand of handshape.json (used by gamebuild.py --gun).

All in px of the turnaround in the frame of the right hand: a along the hand (the barrel), b towards the palm, c to the
little finger (down the grip). flintlock.json: sweeps = [material, middle b, exponent of the outline, [a, c, half width
in b, half height], ...]; a sweep is a rounded band along that path. barrel: [a, radius] round the axis (b, c), bore =
[radius, depth]. plates: flat ovals on a side, [material, a, c, half length, half height, b of its face, thickness].
"""
import json
from pathlib import Path

import numpy as np
from scipy.interpolate import PchipInterpolator

SPEC = Path(__file__).with_name('flintlock.json')


def rows(points, step):
    p = np.array(points, float)
    t = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]
    s = np.unique(np.r_[t, np.linspace(0, t[-1], max(2, int(t[-1] / step)))]) if len(p) > 2 else t
    return PchipInterpolator(t, p)(s) if len(p) > 2 else p


def skin(R, closed=(True, True)):
    """rings [n, m, 3] -> vertices, faces; ends closed with a point in the middle"""
    n, m = R.shape[:2]
    P, F = [R.reshape(-1, 3)], []
    i, j = (v.ravel() for v in np.meshgrid(np.arange(n - 1), np.arange(m), indexing='ij'))
    k = (j + 1) % m
    F += [np.c_[i * m + j, (i + 1) * m + j, (i + 1) * m + k], np.c_[i * m + j, (i + 1) * m + k, i * m + k]]
    at = n * m
    for end, on in zip((0, n - 1), closed):
        if on:  # own vertices: a sharp edge
            P += [R[end], R[end].mean(0, keepdims=True)]
            a = np.arange(m)
            f = np.c_[at + a, at + (a + 1) % m, np.full(m, at + m)]
            F.append(f if end == 0 else f[:, ::-1])
            at += m + 1
    return np.vstack(P), np.vstack(F)


def sweep(points, b, power, around, step):
    r = rows(points, step)
    d = np.gradient(r[:, :2], axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    side = np.c_[-d[:, 1], d[:, 0]]
    t = np.arange(around) * 2 * np.pi / around
    u, v = (np.sign(f(t)) * np.abs(f(t)) ** (2 / power) for f in (np.cos, np.sin))
    mid = r[:, None, :2] + side[:, None] * (r[:, 3, None] * v)[..., None]
    return skin(np.stack([mid[..., 0], b + r[:, 2, None] * u, mid[..., 1]], -1))


def barrel(s, around):
    r = np.array(s['line'], float)
    R, D = s['bore']
    r = np.vstack([r, [r[-1, 0], R], [r[-1, 0] - D, R * 0.9]])
    t = np.arange(around) * 2 * np.pi / around
    b, c = s['axis']
    return skin(np.stack([np.repeat(r[:, :1], around, 1), b + r[:, 1:] * np.cos(t), c + r[:, 1:] * np.sin(t)], -1))


def plate(a, c, long, high, b, thick):
    t = np.arange(20) * 2 * np.pi / 20
    ring = lambda k, h: np.stack([a + long * k * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** 0.9, np.full(20, h), c + high * k * np.sin(t)], -1)
    return skin(np.stack([ring(1, b), ring(1, b + thick * 0.6), ring(1 - 0.35 / high, b + thick), ring(1e-3, b + thick)]), (False, False))


def parts(path=SPEC):
    """{material: (positions a b c, normals, faces)}"""
    s = json.load(open(path))
    made = [(m, sweep(p, b, k, s['around'], s['step'])) for m, b, k, *p in s['sweeps']]
    made += [('steel', barrel(s['barrel'], s['around']))]
    made += [(m, plate(*q)) for m, *q in s['plates']]
    out = {}
    for m, (P, F) in made:
        area = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
        # which way round: the volume tells
        if ((P[F[:, 0]] - P.mean(0)) * area).sum() < 0:
            F, area = F[:, ::-1], -area
        N = np.zeros_like(P)
        for k in range(3):
            np.add.at(N, F[:, k], area)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        a = out.setdefault(m, [[], [], [], 0])
        a[0].append(P), a[1].append(N), a[2].append(F + a[3])
        a[3] += len(P)
    return {m: (np.vstack(a[0]), np.vstack(a[1]), np.vstack(a[2])) for m, a in out.items()}
