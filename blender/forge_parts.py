"""Plate, rivets and badges for the painted-PBR heroes (build_fantasy.py): pieces that go with anime_parts.Figure.

- rope(): a rolled edge or cord along a path;  stud(): a rivet;  edge_rope(): the rolled edge of a plate
- polygon(), relief(): a flat outline raised on any surface (badges)
- bowl(): one plate of a pauldron or a knee cop, polar rows round an axis;  arm_plate(): lames round a limb
- two_bone(): where the elbow goes, for a rig whose arms rest bent
"""
from __future__ import annotations

import math

import bmesh
import numpy as np

import anime_parts as ap
import build_character as bc
import ink_parts as ip


def unit(v):
    v = np.array(v, dtype=float)
    return v / np.linalg.norm(v)


def two_bone(a, c, la, lb, pole):
    """The middle joint of two bones la and lb long from a to c, bent toward `pole`."""
    a, c = np.array(a, dtype=float), np.array(c, dtype=float)
    d = c - a
    n = np.linalg.norm(d)
    d /= n
    k = np.clip((la * la + n * n - lb * lb) / (2 * la * n), -1, 1)
    p = np.array(pole, dtype=float)
    p = unit(p - d * (p @ d))
    return a + d * la * k + p * la * math.sqrt(1 - k * k)


def rope(name, P, r, mat, closed=False, sides=6):
    """A round cord along points P; r: a number, or one for each point."""
    P = np.array(P, dtype=float)
    if closed and np.linalg.norm(P[0] - P[-1]) < 1e-5:
        P = P[:-1]
    if bc.DETAIL < 1 and len(P) > 8:
        i = np.unique(np.linspace(0, len(P) - (0 if closed else 1), ip.fewer(len(P), 8), endpoint=not closed).round().astype(int))
        r = np.asarray(r)[i] if np.ndim(r) else r
        P = P[i]
    sides = ip.fewer(sides, 3)
    r = np.broadcast_to(np.asarray(r, dtype=float), len(P))
    T = np.roll(P, -1, 0) - np.roll(P, 1, 0) if closed else np.gradient(P, axis=0)
    T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-9)
    u = unit(np.cross(T[0], (0.31, 0.17, 0.93) if abs(T[0][2]) < 0.8 else (0.93, 0.31, 0.17)))
    rows = []
    for p, t, q in zip(P, T, r):                             # (the frame is carried along, so the cord does not twist)
        u = unit(u - t * (u @ t))
        v = np.cross(t, u)
        rows.append([p + q * (u * math.cos(2 * math.pi * k / sides) + v * math.sin(2 * math.pi * k / sides)) for k in range(sides)])
    if closed:                                               # join the ends without a turn
        a = np.array(rows[0])
        t = T[0]
        u = unit(u - t * (u @ t))
        k = int(np.argmin([np.linalg.norm(np.array(rows[-1]) - np.roll(a, -s, 0)) for s in range(sides)]))
        rows.append(list(np.roll(a, -k, 0)))
    o = ip.grid_mesh(name, rows, mat, closed=True)
    g, along = 2 * math.pi * np.arange(sides) / sides, np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    if not closed:
        ip.grain(o, np.outer(r, np.cos(g)).ravel(), np.repeat(along, sides), np.outer(r, np.sin(g)).ravel())
    bm = bmesh.new()
    bm.from_mesh(o.data)
    if closed:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    else:
        bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    bc.shade(o, True, 70)
    return o


def stud(name, p, r, mat, n=(0, 0, 1), flat=1.0):
    """The head of a rivet at p that faces n: a dome of radius r, `flat` times as high."""
    k = ip.fewer(12 if r > 0.011 else 9 if r > 0.0065 else 7, 4)
    u, n = np.eye(3)[int(np.argmin(np.abs(n)))], unit(n)
    u = unit(np.cross(n, u))
    v = np.cross(n, u)
    rings = [(1.0, -0.35), (0.90, 0.42), (0.52, 0.84), (0.0, 1.0)] if r > 0.0065 and bc.DETAIL == 1 else [(1.0, -0.3), (0.72, 0.68), (0.0, 1.0)]
    rows = [[np.array(p) + r * (a * (u * math.cos(2 * math.pi * i / k) + v * math.sin(2 * math.pi * i / k)) + n * z * flat) for i in range(k)] for a, z in rings]
    o = ip.grid_mesh(name, rows, mat, closed=True)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(o.data)
    bm.free()
    return ap.facing(o, tuple(np.array(p) - n * 0.4 * r))


# ---- badges ---------------------------------------------------------------------------------------------------------------------------------
def polygon(pts):
    """Signed distance to a closed outline [(x, z), ...]: f(x, z), negative inside."""
    A = np.array(pts, dtype=float)
    B = np.roll(A, -1, 0)

    def f(x, z):
        Q = np.stack([x, z], axis=1)
        best, inside = np.full(len(Q), 1e9), np.zeros(len(Q), bool)
        for a, b in zip(A, B):
            e, w = b - a, Q - a
            t = np.clip(w @ e / (e @ e), 0, 1)
            best = np.minimum(best, ((w - t[:, None] * e) ** 2).sum(1))
            c = (a[1] > Q[:, 1]) != (b[1] > Q[:, 1])
            inside ^= c & (Q[:, 0] < (b[0] - a[0]) * (Q[:, 1] - a[1]) / (b[1] - a[1] if b[1] != a[1] else 1e-9) + a[0])
        return np.where(inside, -1, 1) * np.sqrt(best)
    return f


def relief(name, field, outline, flat, box, mat, lift=0.004, soft=0.0015, step_mm=2.2, tris=900):
    """An outline standing `lift` proud of `field`. outline: f(x, z) in metres (see polygon); flat(P) -> (x, z) of points; box: (lo, hi)."""
    def f(P):
        a, b = field(P) - lift, outline(*flat(P))
        return np.maximum(a, b) + soft * np.exp(-np.abs(a - b) / soft)
    return ap.sdf.mesh(name, f, *box, step_mm / 1000, mat, keep=lambda P: field(P) > 0.12 * lift, tris=tris, rounds=2)


# ---- plates ---------------------------------------------------------------------------------------------------------------------------------
def bowl(name, c, axes, radii, reach, mat, inner, rim, n=44, m=12, wall=0.005, raised=None, first=0.10):
    """A plate as part of an ellipsoid round c. axes: (out, a, b) unit vectors; radii: along each; reach(g): how far from `out` it goes, in
    radians, at the angle g from a toward b; raised(t, g): what is added outward at t = 0 in the middle .. 1 on the edge.
    Returns (object, the points of its edge)."""
    out, a, b = (np.array(x, dtype=float) for x in axes)
    n, m = ip.fewer(n, 14), ip.fewer(m, 4)
    rows = []
    for j in range(m + 1):
        t = first + (1 - first) * j / m
        row = []
        for i in range(n):
            g = 2 * math.pi * i / n
            th = reach(g) * t
            d = out * radii[0] * math.cos(th) + (a * radii[1] * math.cos(g) + b * radii[2] * math.sin(g)) * math.sin(th)
            row.append(np.array(c) + d * (1 + (raised(t, g) / np.linalg.norm(d) if raised else 0.0)))
        rows.append(row)
    o = ap.facing(ip.grid_mesh(name, rows, mat, closed=True), tuple(c))
    ap.lined(o, wall, inner, rim, plate=True)
    bc.shade(o, True, 45)
    return o, np.array(rows[-1] + rows[-1][:1])


def arm_plate(name, sh, d, out, s0, s1, r0, r1, dip, mat, inner, rim, spread=115, m=4, n=30, wall=0.0045, ridge=0.06):
    """A lame round a limb that runs from sh along d, its open side away from `out`; s0 .. s1 along the limb, r0 .. r1 out from it; its lower
    edge comes down by `dip` in the middle. Returns (object, the points of that edge)."""
    sh, d = np.array(sh, dtype=float), unit(d)
    out = unit(np.array(out) - d * (np.array(out) @ d))
    y = np.cross(d, out)
    n, m = ip.fewer(n, 12), ip.fewer(m, 2)
    rows = []
    for j in range(m + 1):
        k = j / m
        row = []
        for i in range(n + 1):
            g = 2 * i / n - 1
            a = math.radians(spread * g)
            q = s0 + (s1 - s0 + dip * max(0.0, 1 - abs(g) / 0.9) ** 1.25) * k
            r = (r0 + (r1 - r0) * k ** 1.2) * (1 + ridge * math.exp(-(g / 0.06) ** 2) * min(1.0, 0.3 + 1.2 * k))
            row.append(sh + d * q + out * r * math.cos(a) + y * r * math.sin(a))
        rows.append(row)
    o = ap.facing(ip.grid_mesh(name, rows, mat), tuple(sh + d * 0.5 * (s0 + s1)))
    ap.lined(o, wall, inner, rim, plate=True)
    bc.shade(o, True, 45)
    return o, np.array(rows[-1])


def complexion(head, obj, mat, spots, lines=(), n=1024):
    """Colour in a face: soft spots (x, z, half width, half height, colour, strength), both sides where x > 0, and fine lines
    ([(x, z), ...], width, colour, softness), all in fractions of the head's height as seen from the front."""
    p = ap.Picture(n, n)
    U, W = p.grid()
    x, z = (U - 0.5) * 1.4, (W - 0.5) * 1.4
    for cx, cz, a, b, colour, k in spots:
        for sx in ((-1, 1) if cx > 0 else (1,)):
            p.lay(k * np.exp(-((x - sx * cx) / a) ** 2 - ((z - cz) / b) ** 2), colour)
    for pts, width, colour, soft in lines:
        p.draw(lambda d, X, Y: d.line([(X(0.5 + a / 1.4), Y(0.5 + b / 1.4)) for a, b in pts], fill=255, width=max(1, int(width / 1.4 * abs(X(1) - X(0)))), joint="curve"), colour, blur=soft)
    p.a[-1, 0] = 0
    ip.painted([mat], p)
    P = (ap.sdf.points(obj) - head.c) / head.h / 1.4
    ip.paint_at(obj, np.clip(np.stack([0.5 + P[:, 0], 0.5 + P[:, 2]], axis=1), 0.002, 0.998))
    return obj


def shares(obj, **bones):
    """Skin a whole piece to a few bones in fixed shares: shares(o, chest=0.6, neck=0.4); L / R: upper_arm_L=..."""
    n = len(obj.data.vertices)
    ap.sdf.skin(obj, {(k[:-2] + "." + k[-1] if k[-2:] in ("_L", "_R") else k): np.full(n, v) for k, v in bones.items()})
    return obj
