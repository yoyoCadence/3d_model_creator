"""Scenery for the game's levels: cut stone and masonry, fluted columns, sculpted rocks and cliffs, cloth, trees, iron.

A Stage collects pieces as plain arrays, one heap per material, and turns each heap into one mesh (one draw call):
    st = Stage({"stone": dict(tex="stone", color="#9E8C74", tile=1.7), ...}, ground=height)
    st.add("stone", *block(rng, (0.5, 0.3, 0.2)), at=(x, y, z), yaw=0.3, tone=0.9)
    st.build(ao=2.0)

  * surface detail: a grey seamless texture + normal map per material (blender/textures, made by
    tools/scene/detail_textures.py), laid on by box projection in the frame of each piece, shifted at random from piece to piece
  * colour: the material's colour x the vertex colour (attribute "Col"): the piece's own tone, dirt creeping up from
    the ground, and ambient occlusion shot against the whole stage - so stones sit in the ground instead of on it

Shapes return (V, F) or (V, F, tone per vertex): V (n, 3) metres, F lists of vertex numbers (any polygon).
"""
from __future__ import annotations

import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from build_character import hex_rgb, link

TEXTURES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "textures")
LEVELS = {"stone": 0.74, "rock": 0.72, "strata": 0.70, "sand": 0.76, "snow": 0.93, "bark": 0.70, "timber": 0.68, "cinder": 0.70}      # grey of each detail texture (sRGB)
lin = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4                            # noqa: E731


def rgb(c):
    return np.array(hex_rgb(c)) if isinstance(c, str) else np.array(c, dtype=float)


def step(x, a, b):
    t = np.clip((np.asarray(x, dtype=float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ----------------------------------------------------------------------------------------
# noise (numpy, any number of points at once)
# ----------------------------------------------------------------------------------------

def _hash(I, seed):
    h = (I[..., 0].astype(np.int64) * 374761393 + I[..., 1].astype(np.int64) * 668265263 + I[..., 2].astype(np.int64) * 2147483647 + int(seed) * 1274126177) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65535.0


def noise3(P, seed=0):
    """Value noise 0..1 at P (n, 3)."""
    P = np.asarray(P, dtype=float)
    I = np.floor(P)
    f = P - I
    f = f * f * (3 - 2 * f)
    out = 0
    for k in range(8):
        o = np.array([k & 1, k >> 1 & 1, k >> 2 & 1])
        w = np.prod(np.where(o, f, 1 - f), axis=-1)
        out = out + w * _hash(I + o, seed)
    return out


def fbm(P, octaves=4, seed=0, gain=0.5):
    """Fractal noise, about -1..1."""
    s, a, n, P = 0, 1.0, 0.0, np.asarray(P, dtype=float)
    for k in range(octaves):
        s = s + a * (2 * noise3(P * 2.03 ** k + 17.3 * k, seed + k) - 1)
        n += a
        a *= gain
    return s / n


# ----------------------------------------------------------------------------------------
# shapes
# ----------------------------------------------------------------------------------------

def _arrays(bm):
    bm.verts.index_update()
    V = np.array([v.co for v in bm.verts])
    F = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return V, F


def block(rng, half, bevel=0.022, chips=1, rough=0.004, taper=1.0):
    """A cut stone: corners knocked off (chips of them), edges worn round, faces a little off true."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    hx, hy, hz = half
    for v in bm.verts:
        k = taper if v.co.z > 0 else 1.0
        v.co = Vector((v.co.x * hx * k, v.co.y * hy * k, v.co.z * hz))
    m = min(half)
    for _ in range(chips):
        s = Vector((rng.choice((-1, 1)), rng.choice((-1, 1)), 1 if rng.random() < 0.75 else -1))
        n = Vector((s.x * rng.uniform(0.35, 1.3), s.y * rng.uniform(0.35, 1.3), s.z * rng.uniform(0.35, 1.3))).normalized()
        d = max(v.co.dot(n) for v in bm.verts) - rng.uniform(0.12, 0.45) * m
        r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=n * d, plane_no=n, clear_outer=True)
        cut = [e for e in r["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        if len(cut) > 2:
            bmesh.ops.contextual_create(bm, geom=cut)
    b = min(bevel, 0.35 * m)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=1, affect="EDGES", clamp_overlap=True, profile=0.5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    V, F = _arrays(bm)
    V += (noise3(V * 7 + rng.random() * 90, 3)[:, None] * 2 - 1) * rough * np.sign(V)
    return V, F


def prism(outline, z0, z1, bevel=0.015, lift=None):
    """A slab over an outline (k, 2), counter-clockwise, its upper edge worn round. No underside. lift: heights added per corner."""
    P = np.asarray(outline, dtype=float)
    k = len(P)
    e = np.roll(P, -1, 0) - P
    e /= np.maximum(np.linalg.norm(e, axis=1, keepdims=True), 1e-9)
    n = np.stack([-e[:, 1], e[:, 0]], axis=1)                # inward for a counter-clockwise outline
    m = n + np.roll(n, 1, 0)
    m /= np.maximum((m * n).sum(1, keepdims=True), 0.35)     # (mitre)
    top = P + m * bevel
    lift = np.zeros(k) if lift is None else np.asarray(lift)
    V = np.concatenate([np.c_[P, np.full(k, z0)], np.c_[P, z1 - bevel + lift], np.c_[top, z1 + lift]])
    F = [[i, (i + 1) % k, k + (i + 1) % k, k + i] for i in range(k)] + [[k + i, k + (i + 1) % k, 2 * k + (i + 1) % k, 2 * k + i] for i in range(k)]
    F.append([2 * k + i for i in range(k)])
    return V, F


def sector(r0, r1, a0, a1, n=3):
    """Outline of a piece of a ring, counter-clockwise."""
    A = np.linspace(a0, a1, n + 1)
    inner = [(0.0, 0.0)] if r0 <= 1e-6 else [(r0 * math.cos(a), r0 * math.sin(a)) for a in A[::-1]]
    return np.array([(r1 * math.cos(a), r1 * math.sin(a)) for a in A] + inner)


def split(outline, p, d, gap=0.006):
    """Break an outline along a line through p in direction d: the pieces, gap apart."""
    P, d = np.asarray(outline, dtype=float), np.asarray(d, dtype=float) / np.linalg.norm(d)
    n, out = np.array([-d[1], d[0]]), []
    for s in (1, -1):
        h = ((P - p) @ n) * s - gap
        Q = []
        for i in range(len(P)):
            j = (i + 1) % len(P)
            if h[i] >= 0:
                Q.append(P[i])
            if (h[i] >= 0) != (h[j] >= 0):
                t = h[i] / (h[i] - h[j])
                Q.append(P[i] + (P[j] - P[i]) * t)
        if len(Q) > 2:
            out.append(np.array(Q))
    return out


def clip(outline, p, n):
    """The part of an outline on the far side of p, looking along n."""
    P = np.asarray(outline, dtype=float)
    h, Q = (P - p) @ np.asarray(n, dtype=float), []
    for i in range(len(P)):
        j = (i + 1) % len(P)
        if h[i] >= 0:
            Q.append(P[i])
        if (h[i] >= 0) != (h[j] >= 0):
            Q.append(P[i] + (P[j] - P[i]) * h[i] / (h[i] - h[j]))
    return np.array(Q)


def paving(points, box, gap=0.03):
    """Crazy paving: the Voronoi cells of the points (k, 2) in the box (x0, y0, x1, y1), gap between them."""
    x0, y0, x1, y1 = box
    out = []
    for i, c in enumerate(points):
        Q = np.array([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], dtype=float)
        for j in np.argsort(((points - c) ** 2).sum(1))[1:14]:
            d = points[j] - c
            ln = math.hypot(*d)
            Q = clip(Q, c + d * (0.5 - 0.5 * gap / ln), -d / ln)
            if len(Q) < 3:
                break
        # drop corners closer than a few centimetres
        keep = [k for k in range(len(Q)) if math.hypot(*(Q[k] - Q[k - 1])) > 0.05] if len(Q) else []
        if len(keep) > 2:
            out.append(Q[keep])
    return out


def ribbon(P, w, h=0.012):
    """A stroke along the points P (k, 2) in the x-z plane, thin at its ends, standing h out of it toward -y. One point: a lozenge."""
    P = np.asarray(P, dtype=float)
    if len(P) == 1:
        ring = P[0] + np.array([(0.95 * w, 0), (0, 0.95 * w), (-0.95 * w, 0), (0, -0.95 * w)])
    else:
        run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        d = np.gradient(P, axis=0)
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        k = 0.5 * w * (0.45 + 0.75 * np.sin(np.pi * np.clip(run / run[-1], 0.10, 0.92)) ** 0.7)
        n = np.c_[-d[:, 1], d[:, 0]] * k[:, None]
        ring = np.concatenate([P + n, (P - n)[::-1]])
    m = len(ring)
    V = np.concatenate([np.c_[ring[:, 0], np.full(m, -h), ring[:, 1]], np.c_[ring[:, 0], np.full(m, 0.004), ring[:, 1]]])
    F = [[i, m + i, m + (i + 1) % m, (i + 1) % m] for i in range(m)]
    F += [[0, 1, 2, 3]] if len(P) == 1 else [[i, i + 1, m - 2 - i, m - 1 - i] for i in range(m // 2 - 1)]
    a = V[F[-1]]                                             # (outward is -y)
    if np.cross(a[1] - a[0], a[2] - a[0])[1] > 0:
        F = [q[::-1] for q in F]
    return V, F


def lathe(profile, seg=24, wave=None):
    """Turn a profile [(r, z)] round z. wave(angle, r, z) -> radius, for flutes and dents. Open at both ends."""
    A = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    V = []
    for r, z in profile:
        rr = np.full(seg, float(r)) if wave is None else wave(A, r, z)
        V.append(np.c_[rr * np.cos(A), rr * np.sin(A), np.full(seg, z)])
    F = [[j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i] for j in range(len(profile) - 1) for i in range(seg)]
    return np.concatenate(V), F


def cap(V, F, seg, last=True, bump=0.0):
    """Close the last (or first) ring of a lathe with a fan."""
    n = len(V)
    ring = list(range(n - seg, n)) if last else list(range(seg))[::-1]
    c = V[ring].mean(0) + (0, 0, bump)
    return np.concatenate([V, [c]]), F + [[ring[i], ring[(i + 1) % seg], n] for i in range(seg)]


def shaft(rng, h, r0=0.42, r1=0.36, flutes=16, drums=3, broken=False):
    """A fluted column shaft built of drums, each a touch out of line with the next; broken: the top is a rough fracture."""
    seg, V, F = flutes * 3, [], []
    cuts = np.linspace(0, h, drums + 1)
    for k in range(drums):
        z0, z1 = cuts[k], cuts[k + 1]
        top = broken and k == drums - 1
        levels = [z0 + 0.004, z0 + 0.022] + ([z0 + (z1 - z0) * t for t in (0.4, 0.75)] + [z1] if top else [z1 - 0.022, z1 - 0.004])
        prof = [((r0 + (r1 - r0) * q / h) - (0.016 if i in (0, len(levels) - 1) and not top else 0), q) for i, q in enumerate(levels)]
        turn, dents = rng.uniform(-0.05, 0.05), rng.randrange(1000)

        def wave(A, r, zz, dents=dents):
            flute = np.where(np.arange(len(A)) % 3 == 0, 0.0, 1.0)        # sharp arris, two valleys
            worn = noise3(np.c_[np.cos(A) * 1.6, np.sin(A) * 1.6, np.full(len(A), zz * 1.1)], dents)
            return r - 0.030 * flute * (1 - 0.8 * step(worn, 0.62, 0.90)) - 0.016 * (flute == 0) * step(worn, 0.40, 0.70) - 0.030 * step(worn, 0.72, 0.95)
        v, f = lathe(prof, seg, wave)
        if top:                                              # the fracture: a slanting, ragged end
            a = rng.uniform(0, 6.28)
            e = v[-seg:]
            e[:, 2] += 0.55 * (e[:, 0] * math.cos(a) + e[:, 1] * math.sin(a)) + 0.16 * fbm(e * 5 + dents, 3, 5)
            e[:, :2] *= 0.93
            v, f = cap(v, f, seg, bump=-0.10)
        c, q = math.cos(turn), math.sin(turn)
        v[:, :2] = np.c_[v[:, 0] * c - v[:, 1] * q, v[:, 0] * q + v[:, 1] * c] + (rng.uniform(-0.008, 0.008), rng.uniform(-0.008, 0.008))
        f = [[i + len(V) for i in q] for q in f] if len(V) else f
        V = np.concatenate([V, v]) if len(V) else v
        F = F + f
    return V, F


def rock(rng, size, detail=3, planes=15, rough=0.05, strata=0.0):
    """A boulder: a convex lump of worn flat faces, roughened. size: half extents."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1.0)
    D, F = _arrays(bm)
    N = np.array([[rng.gauss(0, 1) for _ in range(3)] for _ in range(planes)])
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    d = np.array([rng.uniform(0.66, 1.0) for _ in range(planes)])
    p = 14.0
    r = ((np.maximum(D @ N.T, 0) / d) ** p).sum(1) ** (-1 / p)
    r = np.minimum(r, 1.25)
    s = rng.randrange(9999)
    V = D * r[:, None]
    V *= (1 + rough * fbm(V * 2.2 + s, 4, s) + rough * 0.5 * fbm(V * 7 + s, 2, s + 9))[:, None]
    if strata:
        q = V[:, 2] * 5.0 + 0.6 * fbm(V * 1.3 + s, 2, s)
        V[:, :2] *= (1 + strata * (np.abs((q % 1) - 0.5) * 2 - 0.5))[:, None]
    return V * np.array(size), F


def crag(rng, r, h, seg=30, planes=8, lean=0.0):
    """A standing cliff of layered rock: r about its radius, h its height. Ledges and overhangs between beds, cracks running up."""
    A = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    a = np.array([2 * np.pi * (i + rng.uniform(-0.35, 0.35)) / planes for i in range(planes)])
    d = np.array([rng.uniform(0.75, 1.05) for _ in range(planes)])
    sect = ((np.maximum(np.cos(A[:, None] - a), 0) / d) ** 9).sum(1) ** (-1 / 9)
    for _ in range(4):                                       # cracks from foot to crown
        c, w = rng.uniform(0, 6.28), rng.uniform(0.07, 0.13)
        sect -= rng.uniform(0.06, 0.16) * np.exp(-((np.angle(np.exp(1j * (A - c)))) / w) ** 2)
    zs, z = [0.0], 0.0
    while z < h - 0.3:
        z += rng.uniform(0.45, 1.25) * (0.7 + h / 12)
        zs.append(min(z, h))
    V, s, k0 = [], rng.randrange(9999), 1.0
    for i in range(len(zs) - 1):
        z0, z1, t = zs[i], zs[i + 1], zs[i] / h
        k0 = (1.06 - 0.34 * t ** 1.5) * rng.uniform(0.93, 1.05)
        b = min(0.10, 0.2 * (z1 - z0))
        for z, k in ((z0 + 0.02, k0 - 0.035), (z0 + b, k0 + 0.01), ((z0 + z1) / 2, k0), (z1 - b, k0 - 0.005), (z1 - 0.01, k0 - 0.045)):
            rr = r * k * sect
            P = np.c_[rr * np.cos(A) + lean * z, rr * np.sin(A), np.full(seg, z)]
            j = 1 + 0.10 * fbm(P * 0.55 + s, 3, s) + 0.035 * fbm(P * 2.4 + s, 2, s + 3)
            P[:, :2] *= j[:, None]
            P[:, 2] += 0.10 * fbm(P * 0.8 + s, 2, s + 5) * (z > 0.1)
            V.append(P)
    F = [[j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i] for j in range(len(V) - 1) for i in range(seg)]
    V = np.concatenate(V)
    return cap(V, F, seg, bump=0.25)


def canyon(rng, radius, tall, n=330, bed=(0.9, 2.3), pillar=3.6):
    """The inside of a ring of cliffs: radius(a) of its foot, tall(a) its height. Upright buttresses with cracks between them, cut
    across by beds of rock that stand out or fall back; a flat, broken top."""
    A = np.linspace(-np.pi, np.pi, n + 1)
    R = np.array([radius(a) for a in A])
    c, a = [], -np.pi
    while a < np.pi - 0.6 * pillar / R.mean():
        c.append(a)
        a += rng.uniform(0.6, 1.5) * pillar / R.mean()
    c = np.array(c)
    ends = np.r_[c, np.pi]
    k = np.clip(np.searchsorted(ends, A, side="right") - 1, 0, len(c) - 1)
    u = np.clip((A - c[k]) / (ends[k + 1] - c[k]), 0, 1) * 2 - 1
    face = 1 - np.abs(u) ** 5                                # a buttress: flat, falling off into the crack
    out = np.array([rng.uniform(0.0, 2.0) for _ in c])[k]
    H = np.array([tall(a) * (1 + rng.uniform(-0.20, 0.16)) for a in 0.5 * (c + ends[1:])])[k]      # (each buttress breaks off level: a stepped skyline)
    H = np.maximum(H - 0.8 * (1 - face) + 0.5 * fbm(np.c_[np.cos(A), np.sin(A), 0 * A] * 40, 2, 3), 0.6)
    zs, z = [-1.2], 0.0
    while z < H.max():
        zs.append(z)
        z += rng.uniform(*bed)
    zs.append(z)
    rows, s, last = [], rng.randrange(9999), None
    for i in range(len(zs) - 1):
        z0, z1 = zs[i], zs[i + 1]
        back = np.array([rng.uniform(-0.40, 0.40) for _ in c])[k] * 0.6 + rng.uniform(-0.35, 0.35)
        b, cut = 0.10 * (z1 - z0), np.array([rng.choice((0.03, 0.10, 0.18, 0.26)) for _ in c])[k] * rng.uniform(0.5, 1.0)
        for z, lip in ((z0 + 0.02, cut), (z0 + b, 0.0), ((z0 + z1) / 2, -0.05), (z1 - b, 0.02)):
            rows.append((np.full(n + 1, z), back + lip))
    rows += [(np.full(n + 1, 1e3), np.full(n + 1, q)) for q in (0.8, 2.4, 5.5)]     # the top, running back
    V = []
    for z, back in rows:
        e = np.c_[np.cos(A) * R, np.sin(A) * R, np.minimum(z, H)]
        over = np.maximum(np.minimum(z, 1e3) - H, 0)
        zz = np.minimum(z, H) + (0.35 * fbm(e * (0.35, 0.35, 0.1) + s, 2, s) + 1.5 * fbm(e * (0.07, 0.07, 0.0) + s, 2, s + 1)) * (z > 0)
        r = R - out - 0.9 * face + back + 0.13 * np.maximum(zz, 0) + 0.55 * fbm(e * 0.45 + s, 3, s + 2) + 0.14 * fbm(e * 1.9 + s, 2, s + 6)
        if len(V):                                           # past the crest: stay on it, then run back over the top
            r = np.where(over > 0, last + (back if z[0] >= 1e3 else 0), r)
        last = r if z[0] < 1e3 else last
        zz = np.where(z >= 1e3, zz + 0.25 * fbm(e * 1.1 + back[:, None], 2, s + 8), zz)
        P = np.c_[r * np.cos(A), r * np.sin(A), zz]
        P[-1] = P[0]
        V.append(P)
    m = n + 1
    F = [[j * m + i + 1, j * m + i, (j + 1) * m + i, (j + 1) * m + i + 1] for j in range(len(rows) - 1) for i in range(n)]
    V = np.concatenate(V)
    F = [q for q in F if np.linalg.norm(np.cross(V[q[2]] - V[q[0]], V[q[3]] - V[q[1]])) > 0.004]
    return V, F


def tube(P, r, sides=6, seed=0, rough=0.0, tip=True):
    """A limb along the points P with radii r."""
    P = np.asarray(P, dtype=float)
    r = np.broadcast_to(np.asarray(r, dtype=float), (len(P),))
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    u = np.cross(T[0], (0.3, 0.9, 0.2))
    u /= np.linalg.norm(u)
    V = []
    A = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    for i in range(len(P)):
        u = u - T[i] * (u @ T[i])
        u /= np.linalg.norm(u)
        w = np.cross(T[i], u)
        k = 1 + rough * (2 * noise3(np.c_[np.cos(A) * 1.4, np.sin(A) * 1.4, np.full(sides, i * 0.7)] + seed, seed) - 1)
        V.append(P[i] + (r[i] * k)[:, None] * (np.cos(A)[:, None] * u + np.sin(A)[:, None] * w))
    F = [[j * sides + i, j * sides + (i + 1) % sides, (j + 1) * sides + (i + 1) % sides, (j + 1) * sides + i] for j in range(len(P) - 1) for i in range(sides)]
    V = np.concatenate(V)
    return cap(V, F, sides) if tip else (V, F)


def merge(*pieces):
    """Several (V, F) as one."""
    V, F, n = [], [], 0
    for v, f in pieces:
        V.append(v)
        F += [[i + n for i in q] for q in f]
        n += len(v)
    return np.concatenate(V), F


def dead_tree(rng, h, top=(0.0, 0.0)):
    """A bare tree of height h: a leaning, knuckled trunk on its roots, forked limbs."""
    out, s = [], rng.randrange(999)
    q = np.linspace(0, 1, 8)
    T = np.c_[top[0] * q + 0.13 * np.sin(q * 5 + s) * q, top[1] * q + 0.13 * np.cos(q * 4 + s) * q, h * q - 0.15]
    R = 0.30 * (1 - 0.72 * q) + 0.16 * np.exp(-q * 14)
    out.append(tube(T, R, 9, s, 0.20))
    for k in range(5):                                       # roots
        a = 2 * np.pi * (k + rng.uniform(-0.2, 0.2)) / 5
        d, n = np.array([math.cos(a), math.sin(a), 0]), rng.uniform(0.75, 1.15)
        out.append(tube([d * 0.12 + (0, 0, 0.42), d * 0.34 + (0, 0, 0.13), d * 0.62 * n + (0, 0, -0.01), d * 0.95 * n + (0, 0, -0.16)], [0.13, 0.11, 0.075, 0.03], 6, k, 0.15))

    def limb(p, d, ln, r, depth):
        n = 5 if depth < 2 else 4
        P, v = [p], np.array(d, dtype=float)
        for i in range(n):
            v = v + np.array([rng.gauss(0, 0.20), rng.gauss(0, 0.20), rng.gauss(0.10, 0.16)])
            v /= np.linalg.norm(v)
            P.append(P[-1] + v * ln / n)
        out.append(tube(P, np.linspace(r, r * (0.35 if depth < 2 else 0.12), n + 1), (5, 4, 3)[depth], rng.randrange(99), 0.12))
        if depth < 2:
            for k in range(2 + (depth == 0)):
                i = rng.randint(2, n)
                w = v * 0.55 + np.array([rng.gauss(0, 0.65), rng.gauss(0, 0.65), rng.uniform(0.0, 0.6)])
                limb(P[i], w / np.linalg.norm(w), ln * rng.uniform(0.45, 0.68), r * 0.50, depth + 1)
    for k in range(6):
        t = 0.40 + 0.60 * (k + rng.random()) / 6
        a = 2.4 * k + rng.uniform(-0.5, 0.5)
        p = np.array([np.interp(t, q, T[:, i]) for i in range(3)])
        limb(p, np.array([math.cos(a), math.sin(a), rng.uniform(0.35, 1.0)]) / 1.3, h * rng.uniform(0.32, 0.50) * (1.25 - 0.5 * t), 0.105 * (1.35 - t), 0)
    return merge(*out)


def pine(rng, h, tiers=9):
    """A snow-laden pine without its trunk: whorls of drooping boughs, combs of needles with snow lying along their backs.
    Returns V, F, snow per vertex (0 needles .. 1 snow)."""
    V, F, S = [], [], []
    for k in range(tiers):
        t = k / (tiers - 1)
        z, ln, m = h * (0.17 + 0.77 * t), 0.36 * h * (1 - t) ** 0.8 + 0.10, 10 - int(4 * t)
        for i in range(m):
            a = 2 * np.pi * (i + 0.5 * (k % 2) + rng.uniform(-0.16, 0.16)) / m
            d, s = np.array([math.cos(a), math.sin(a), 0]), np.array([-math.sin(a), math.cos(a), 0])
            L, w, droop = ln * rng.uniform(0.80, 1.12), 0.15 * ln + 0.05, rng.uniform(0.40, 0.62)
            spine = lambda u: d * L * u + np.array((0, 0, z + 0.10 * L * u - droop * L * u * u))       # noqa: E731
            U, n = np.linspace(0, 1, 8), len(V)
            for j, u in enumerate(U):                        # the needles: teeth either side, hanging
                p, wide = spine(u), w * (1 - u) ** 0.55 * min(1, 0.35 + 2.6 * u) * (1.0 if j % 2 else 0.50)
                back = d * 0.07 * L * (j % 2)
                V += [p, p + s * wide - (0, 0, 0.42 * wide) + back, p - s * wide - (0, 0, 0.42 * wide) + back]
                S += [0.10, 0.22 if j % 2 else 0.0, 0.22 if j % 2 else 0.0]
            for j in range(len(U) - 1):
                b = n + 3 * j
                F += [[b, b + 3, b + 4, b + 1], [b, b + 2, b + 5, b + 3]]
            if rng.random() < 0.90:                          # the snow on its back
                n, u0, u1 = len(V), rng.uniform(0.05, 0.25), rng.uniform(0.72, 0.95)
                for u in np.linspace(u0, u1, 4):
                    p, wide = spine(u) + (0, 0, 0.012), 0.58 * w * (1 - u) ** 0.5
                    fat = 0.055 * (0.4 + ln) if u0 < u < u1 else 0.0
                    V += [p + (0, 0, fat), p + s * wide * rng.uniform(0.7, 1.1) - (0, 0, 0.30 * wide), p - s * wide * rng.uniform(0.7, 1.1) - (0, 0, 0.30 * wide)]
                    S += [1.0, 0.9, 0.9]
                for j in range(3):
                    b = n + 3 * j
                    F += [[b, b + 3, b + 4, b + 1], [b, b + 2, b + 5, b + 3]]
    V, S = np.array(V), np.array(S)
    c, f = lathe([(0.06, h * 0.935), (0.03, h * 0.975), (0.004, h * 1.005)], 6)
    F += [[i + len(V) for i in q] for q in f]
    return np.concatenate([V, c]), F, np.concatenate([S, np.full(len(c), 0.8)])


def cloth(w, h, nx=14, nz=18, waves=2.5, depth=0.05, seed=0, tear=0.10):
    """A banner hanging in the plane y = 0 from z = 0 down, its hem torn. Returns V, F, UV (0..1, v up)."""
    U, T = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, nz + 1))
    x = (U - 0.5) * w * (1 - 0.05 * T)
    fold = np.sin(U * 2 * np.pi * waves + 0.7 * np.sin(T * 3 + seed)) * (0.25 + 0.75 * T) + 0.35 * np.sin(U * 9 + T * 5 + seed)
    ragged = tear * h * (noise3(np.c_[U.ravel() * 9, np.zeros(U.size), np.zeros(U.size)], seed + 4).reshape(U.shape) - 0.3) * step(T, 0.8, 1.0)
    V = np.stack([x, depth * fold, -h * T + ragged], axis=2).reshape(-1, 3)
    F = [[j * (nx + 1) + i, (j + 1) * (nx + 1) + i, (j + 1) * (nx + 1) + i + 1, j * (nx + 1) + i + 1] for j in range(nz) for i in range(nx)]
    return V, F, np.stack([U, 1 - T], axis=2).reshape(-1, 2)


def _arc(cx, cz, rx, rz, a0, a1, n=8):
    return [(cx + rx * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + rz * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


# the script of the altar: strokes in a box of -0.5 .. 0.5 each way (a stroke of one point is a dot)
GLYPHS = [
    [[(0.0, -0.5), (0.0, 0.5)], [(0.0, 0.20), (0.16, 0.30), (0.34, 0.50)], [(0.0, -0.10), (-0.16, 0.0), (-0.34, 0.20)], [(0.22, -0.28)]],                      # a branch in flower
    [_arc(0, 0.02, 0.40, 0.42, -240, 60, 12), [(0.0, 0.02)], [(-0.20, -0.5), (0.20, -0.5)]],                                                                   # a sun over the ground
    [[(-0.36, 0.42), (0.0, 0.06), (0.36, 0.42)], [(-0.36, 0.08), (0.0, -0.28), (0.36, 0.08)], [(0.0, 0.40)], [(0.0, -0.50)]],                                    # wings
    [[(0.0, 0.52), (0.20, 0.16), (0.30, -0.14), (0.16, -0.42), (-0.14, -0.44), (-0.32, -0.20), (-0.22, 0.10), (-0.04, 0.22)], [(0.0, -0.20), (0.02, 0.0)]],      # a flame
    [_arc(0, -0.16, 0.42, 0.52, 25, 155, 8), _arc(0, 0.16, 0.42, 0.52, -155, -25, 8), [(0.0, 0.0)], [(0.0, 0.40), (0.0, 0.54)], [(0.0, -0.40), (0.0, -0.54)]],    # an eye
    [[(0.24, 0.50), (-0.06, 0.40), (-0.22, 0.20), (0.0, 0.0), (0.22, -0.20), (0.06, -0.40), (-0.24, -0.50)], [(0.24, 0.12)], [(-0.24, -0.12)]],                   # a snake between two stones
    [[(-0.38, -0.46), (0.0, 0.46), (0.38, -0.46)], [(-0.12, -0.46), (0.0, -0.14), (0.12, -0.46)], [(-0.36, 0.36), (-0.24, 0.22)], [(0.36, 0.36), (0.24, 0.22)]],     # the mountain
    [_arc(-0.10, 0.0, 0.34, 0.46, 70, 290, 10), [(0.02, 0.50), (0.02, -0.50)], [(0.02, 0.10), (0.36, 0.24)], [(0.02, -0.14), (0.36, -0.14)]],                       # a drawn bow
]


# ----------------------------------------------------------------------------------------
# the stage
# ----------------------------------------------------------------------------------------

class Stage:
    """mats: name -> dict(color, tex=None, tile=metres per repeat, rough, metal, bump, emit, angle=smoothing angle, two_sided, image=path)."""

    def __init__(self, mats, ground=None, dirt="#6E5640", snow=None):
        """snow: how thick it lies (m) on whatever faces up in materials marked snow=True; it is a skin of its own, in material "snow"."""
        self.mats, self.ground, self.heaps = mats, ground, {k: [] for k in mats}
        self.snow = snow
        self.dirt = rgb(dirt)
        self.rng = np.random.default_rng(4)

    def add(self, mat, V, F, at=(0, 0, 0), yaw=0.0, rot=None, scale=1.0, tone=1.0, soil=0.0, uv=None, shade=True, spread=0.05, snow=1.0, bury=True):
        """tone: brightness, or a colour multiplier (3,), or one per vertex (n,) / (n, 3). soil: how high dirt creeps up it (m).
        shade: whether it darkens what is round it (an inlay lying on a slab must not: one dark corner tints the whole slab).
        snow: how much of it stays lying (paths are trodden, floors swept). bury: leave out what lies under the ground."""
        V = np.asarray(V, dtype=float) * scale
        t = np.asarray(tone, dtype=float)
        C = np.ones((len(V), 3)) * (t[:, None] if t.ndim == 1 and len(t) == len(V) and len(V) != 3 else t)
        w = self.rng.uniform(-spread, spread)
        C = C * (1 + w + np.array([0.6, 0.0, -0.6]) * self.rng.uniform(-spread, spread) * 0.6)
        R = np.array(Matrix.Rotation(yaw, 3, "Z") if rot is None else rot)
        self.heaps[mat].append(dict(V=V @ R.T + np.asarray(at, dtype=float), L=V, F=F, C=C, soil=soil, uv=uv, shift=self.rng.uniform(0, 1, 2), shade=shade, bury=bury))
        if self.snow and self.mats[mat].get("snow") and self.rng.random() < snow:
            self._settle(self.heaps[mat][-1])

    def _settle(self, h):
        """Snow on a piece: its upward faces again, lifted; where they turn down the skin sinks into the stone."""
        V, N = h["V"], np.zeros_like(h["V"])
        for q in h["F"]:
            P = V[q]
            N[q] += np.cross(P[1] - P[0], P[2] - P[0]) if len(q) == 3 else np.cross(P[2] - P[0], P[3] - P[1])
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        w = step(N[:, 2] + 0.18 * fbm(V * 1.1, 2, 31), 0.50, 0.82)
        size = min(1.0, 0.35 + 1.2 * float(np.sqrt(max(np.ptp(V[:, 0]) * np.ptp(V[:, 1]), 0))))
        keep = [q for q in h["F"] if w[q].max() > 0.3 and sum(w[q]) > 0.25 * len(q)]
        if not keep:
            return
        used = sorted({i for q in keep for i in q})
        at = {i: k for k, i in enumerate(used)}
        U = V[used] + np.c_[N[used, :2] * 0.012 * w[used, None], w[used] * self.snow * size * (0.75 + 0.5 * noise3(V[used] * 2.3, 32)) - 0.012]
        self.heaps["snow"].append(dict(V=U, L=U, F=[[at[i] for i in q] for q in keep], C=np.ones((len(U), 3)), soil=0.0, uv=None, shift=self.rng.uniform(0, 1, 2), shade=False))

    def _uv(self, h, tile, grain=False):
        """Box projection in the piece's own frame, per corner. grain: the texture's grain (v) runs along the piece's longest side."""
        out, g = [], int(np.argmax(np.ptp(h["L"], axis=0))) if grain else None
        for q in h["F"]:
            P = h["L"][q]
            n = np.abs(np.cross(P[1] - P[0], P[2] - P[0]) if len(q) == 3 else np.cross(P[2] - P[0], P[3] - P[1]))
            a = int(np.argmax(n * (1.0, 1.0, 1.05)))
            if grain and a != g:
                out.append(P[:, (3 - a - g, g)] / tile + h["shift"])
                continue
            out.append((P[:, (1, 2)] if a == 0 else P[:, (0, 2)] if a == 1 else P[:, (0, 1)]) / tile + h["shift"])
        return np.concatenate(out)

    def material(self, name):
        c = self.mats[name]
        if name in bpy.data.materials:                       # (an earlier stage of the same file made it)
            return bpy.data.materials[name]
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        m.use_backface_culling = not c.get("two_sided", False)
        nt, b = m.node_tree, m.node_tree.nodes["Principled BSDF"]
        col = rgb(c.get("color", "#FFFFFF"))
        b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = c.get("rough", 0.9), c.get("metal", 0.0)
        if c.get("emit"):
            b.inputs["Emission Color"].default_value, b.inputs["Emission Strength"].default_value = (*col, 1), c["emit"]

        def image(path, data=False):
            n = nt.nodes.new("ShaderNodeTexImage")
            n.image = bpy.data.images.load(path, check_existing=True)
            if data:
                n.image.colorspace_settings.name = "Non-Color"
            return n
        path = c.get("image") or (c.get("tex") and not c.get("bare") and f"{TEXTURES}/{c['tex']}_d.jpg")     # (bare: only the bumps of the texture)
        if path:
            level = 1.0 if c.get("image") else lin(LEVELS[c["tex"]])
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
            mix.inputs[0].default_value = 1.0
            mix.inputs[7].default_value = (*np.minimum(col / level, 1.0), 1)
            nt.links.new(image(path).outputs["Color"], mix.inputs[6])
            nt.links.new(mix.outputs[2], b.inputs["Base Color"])
        else:
            b.inputs["Base Color"].default_value = (*col, 1)
        if c.get("tex"):
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = c.get("bump", 1.0)
            nt.links.new(image(f"{TEXTURES}/{c['tex']}_n.jpg", True).outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
        return m

    def _bury(self, heap, deep=0.03):
        """Leave out the faces that lie wholly under the ground."""
        for h in heap:
            V = h["V"]
            if V[:, 2].min() > 3 or len(V) > 4000 or not h.get("bury", True):
                continue
            under = V[:, 2] < np.array([self.ground(x, y) for x, y in V[:, :2]]) - deep
            if under.any():
                keep = [k for k, q in enumerate(h["F"]) if not all(under[i] for i in q)]
                h["F"] = [h["F"][k] for k in keep]
        heap[:] = [h for h in heap if h["F"]]

    def _shut_in(self, tree, me, reach=0.13, rays=14):
        """Faces with something close in front of them whichever way they look (the joints of masonry)."""
        g = np.random.default_rng(2)
        D = g.normal(size=(rays, 3))
        D /= np.linalg.norm(D, axis=1, keepdims=True)
        out = []
        for p in me.polygons:
            n, c = np.array(p.normal), np.array(p.center)
            o = Vector(c + n * 0.004)
            for d in D:
                w = d + n * 1.03
                w = Vector(w / math.sqrt(w @ w))
                hit = tree.ray_cast(o, w, reach)
                if hit[3] is None or hit[1].dot(w) > 0:      # free, or struck from behind: a bent face's middle lies under its skin
                    break
            else:
                out.append(p.index)
        return out

    def build(self, prefix="level_", ao=2.2, rays=20, dark=0.42, skip=()):
        """One mesh per material. ao: how far a surface looks for others that shade it (m); dark: how dark it gets shut in."""
        objs, shades = [], {}
        for name, heap in self.heaps.items():
            if not heap:
                continue
            c, n, V, F, C, S, UV, casts = self.mats[name], 0, [], [], [], [], [], []
            if self.ground is not None and name != "ground":
                self._bury(heap)
            for h in heap:
                V.append(h["V"])
                F += [[i + n for i in q] for q in h["F"]]
                C.append(h["C"])
                S.append(np.full(len(h["V"]), h["soil"]))
                UV.append(self._uv(h, c.get("tile", 1.5), c.get("grain", False)) if h["uv"] is None else np.asarray(h["uv"])[np.concatenate(h["F"]).astype(int)])
                casts += [h["shade"]] * len(h["F"])
                n += len(h["V"])
            me = bpy.data.meshes.new(prefix + name)
            me.from_pydata(np.concatenate(V).tolist(), [], F)
            me.materials.append(self.material(name))
            me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate(UV).astype(np.float32).ravel())
            me.update()
            o = link(bpy.data.objects.new(prefix + name, me))
            me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), dtype=bool))
            me.use_auto_smooth, me.auto_smooth_angle = True, math.radians(c.get("angle", 38))
            objs.append((o, name, np.concatenate(V), np.concatenate(C), np.concatenate(S)))
            shades[name] = casts
        tree = None
        if ao:
            allV, allF, n = [], [], 0
            for o, name, V, C, S in objs:
                if name in skip:
                    continue
                allV.append(V)
                allF += [[i + n for i in p.vertices] for p, c in zip(o.data.polygons, shades[name]) if c]
                n += len(V)
            tree = BVHTree.FromPolygons(np.concatenate(allV).tolist(), allF)
            for o, name, V, *_ in objs:                      # what the joints of the masonry hide goes
                if self.mats[name].get("cull"):
                    gone = self._shut_in(BVHTree.FromPolygons(V.tolist(), [list(p.vertices) for p in o.data.polygons]), o.data)
                    bm = bmesh.new()
                    bm.from_mesh(o.data)
                    bm.faces.ensure_lookup_table()
                    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in gone], context="FACES_ONLY")
                    bm.to_mesh(o.data)
                    bm.free()
        g = np.random.default_rng(1)
        D = g.normal(size=(rays, 3))
        D /= np.linalg.norm(D, axis=1, keepdims=True)
        for o, name, V, C, S in objs:
            me = o.data
            if tree and name not in skip and not self.mats[name].get("emit"):
                N = np.empty(len(V) * 3)
                me.vertices.foreach_get("normal", N)
                N = N.reshape(-1, 3)
                occ = np.zeros(len(V))
                for i in range(len(V)):
                    n_ = N[i]
                    p = Vector(V[i] + n_ * 0.012)
                    s = 0.0
                    for d in D:
                        w = d + n_ * 1.03                    # (cosine-weighted about the normal)
                        w = w / math.sqrt(w @ w)
                        hit = tree.ray_cast(p, Vector(w), ao)[3]
                        if hit is not None:
                            s += 1 - (hit / ao) ** 1.5
                    occ[i] = s / rays
                k = 1 - (1 - dark) * np.clip(occ * 1.25, 0, 1)
                C = C * k[:, None]
            if self.ground is not None and S.max() > 0:      # dirt from the ground up, ragged
                z = V[:, 2] - np.array([self.ground(x, y) for x, y in V[:, :2]])
                d = np.where(S > 0, 1 - step(z + 0.35 * S * fbm(V * 1.7, 2, 8), 0.0, np.maximum(S, 1e-3)), 0.0)
                base = rgb(self.mats[name].get("color", "#FFFFFF"))
                want = np.clip(self.dirt / np.maximum(base, 0.02), 0, 1.0)
                C = C * (1 - 0.75 * d[:, None]) + C.mean(1, keepdims=True) * want * 0.75 * d[:, None]
            col = me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
            idx = np.empty(len(me.loops), dtype=np.int64)
            me.loops.foreach_get("vertex_index", idx)
            col.data.foreach_set("color", np.c_[np.clip(C, 0, 1), np.ones(len(C))][idx].astype(np.float32).ravel())
            me.color_attributes.active_color = col
        return [o for o, *_ in objs]
