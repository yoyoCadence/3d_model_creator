"""Smooth organic shapes from signed distance fields (numpy only - Blender's Python has no scikit-image).

A field is a function of an (N, 3) array returning N distances (< 0 inside). Fields are blended with `blend()`, so a
neck runs into a jaw and a sleeve into a shoulder without the ball-and-tube joints that ellipsoid parts leave, and
`mesh()` turns one into an even quad mesh lying exactly on the surface (surface nets + projection).
"""
from __future__ import annotations

import bmesh
import bpy
import numpy as np

import build_character as bc


# ---- shapes -----------------------------------------------------------------------------------------------------------
def V(p):
    return np.asarray(tuple(p), dtype=float)


def ball(c, r):
    c = V(c)
    return lambda P: np.linalg.norm(P - c, axis=1) - r


def egg(c, r, rot=None):
    """Ellipsoid; rot: Euler angles or a 3x3 matrix turning its axes."""
    from mathutils import Euler
    c, r = V(c), V(r)
    M = None if rot is None else np.array(Euler(rot).to_matrix() if len(rot) == 3 and np.ndim(rot) == 1 else rot)

    def f(P):
        q = P - c
        if M is not None:
            q = q @ M                                    # world -> local (M's columns are the local axes)
        k0 = np.linalg.norm(q / r, axis=1)
        k1 = np.linalg.norm(q / (r * r), axis=1)
        return np.where(k1 < 1e-9, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9))
    return f


def cone(a, b, ra, rb):
    """Capsule whose radius runs from ra to rb."""
    a, b = V(a), V(b)
    ab = b - a

    def f(P):
        t = np.clip((P - a) @ ab / max(ab @ ab, 1e-12), 0, 1)
        return np.linalg.norm(P - (a + t[:, None] * ab), axis=1) - (ra + (rb - ra) * t)
    return f


def tube(pts):
    """Capsules through [(x, y, z, radius), ...]."""
    cs = [cone(p[:3], q[:3], p[3], q[3]) for p, q in zip(pts, pts[1:])]
    return lambda P: np.min([c(P) for c in cs], axis=0)


def sheet(a, b, c, r):
    """A flat triangle r thick to either side; r: a number or a function of P."""
    a, b, c = V(a), V(b), V(c)
    ba, cb, ac = b - a, c - b, a - c
    n = np.cross(ba, ac)

    def f(P):
        pa, pb, pc = P - a, P - b, P - c
        def edge(p, e):
            t = np.clip(p @ e / (e @ e), 0, 1)
            q = e * t[:, None] - p
            return (q * q).sum(1)
        inside = (np.sign(pa @ np.cross(ba, n)) + np.sign(pb @ np.cross(cb, n)) + np.sign(pc @ np.cross(ac, n))) >= 2
        d2 = np.where(inside, (pa @ n) ** 2 / (n @ n), np.minimum(np.minimum(edge(pa, ba), edge(pb, cb)), edge(pc, ac)))
        return np.sqrt(d2) - (r(P) if callable(r) else r)
    return f


# ---- combining ----------------------------------------------------------------------------------------------------------
def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


def blend(k, *fields):
    def f(P):
        d = fields[0](P)
        for g in fields[1:]:
            d = smin(d, g(P), k)
        return d
    return f


def carve(f, g, k):
    """f with g taken out of it, the edge rounded by k."""
    return lambda P: -smin(-f(P), g(P), k)


def mirrored(f):
    """Both sides of a shape given on the x > 0 side."""
    def g(P):
        Q = P.copy()
        Q[:, 0] = np.abs(Q[:, 0])
        return f(Q)
    return g


def grow(f, r):
    return lambda P: f(P) - (r(P) if callable(r) else r)


# ---- measuring ----------------------------------------------------------------------------------------------------------
def gradient(f, P, e=5e-4):
    return np.stack([(f(P + d) - f(P - d)) / (2 * e) for d in np.eye(3) * e], axis=1)


def normals(f, P):
    g = gradient(f, P)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


def snap(f, P, off=0.0, steps=6, most=0.02):
    """Points moved along the gradient onto the surface `off` outside f."""
    P = np.array(P, dtype=float)
    for _ in range(steps):
        g = gradient(f, P)
        s = (f(P) - off) / np.maximum((g * g).sum(1), 0.05)
        P -= np.clip(s, -most, most)[:, None] * g
    return P


def cast(f, P, d, reach=0.4, steps=60):
    """Points where rays from P along d (one for all, or one each) meet the surface (unmoved where they miss)."""
    P, d = np.array(P, dtype=float), np.asarray(d, dtype=float)
    d = d / np.linalg.norm(d, axis=-1, keepdims=True)
    t = np.zeros(len(P))
    for _ in range(steps):
        t = np.clip(t + 0.8 * f(P + t[:, None] * d), 0, reach)
    hit = np.abs(f(P + t[:, None] * d)) < 1e-3
    return P + np.where(hit, t, 0)[:, None] * d, hit


# ---- meshing ------------------------------------------------------------------------------------------------------------
def nets(f, lo, hi, h):
    """Surface nets: (vertices, quads) of f = 0 inside the box lo..hi at grid step h."""
    ax = [np.arange(a, b + h, h) for a, b in zip(lo, hi)]
    n = [len(a) for a in ax]
    G = np.stack(np.meshgrid(*ax, indexing="ij"), axis=-1).reshape(-1, 3)
    val = np.concatenate([f(G[i:i + 200000]) for i in range(0, len(G), 200000)]).reshape(n)
    s = val < 0
    acc, cnt = np.zeros((*[m - 1 for m in n], 3)), np.zeros([m - 1 for m in n])
    for a in range(3):                                   # every grid edge that crosses the surface, seen by its 4 cells
        u, v = [i for i in range(3) if i != a]
        A, B = np.take(val, range(n[a] - 1), axis=a), np.take(val, range(1, n[a]), axis=a)
        cross = (A < 0) != (B < 0)
        idx = np.argwhere(cross)
        t = (A[cross] / (A[cross] - B[cross]))
        p = np.stack([ax[i][idx[:, i]] for i in range(3)], axis=1)
        p[:, a] += t * h
        for du in (0, 1):
            for dv in (0, 1):
                c = idx.copy()
                c[:, u] -= du
                c[:, v] -= dv
                ok = (c >= 0).all(1) & (c[:, u] < n[u] - 1) & (c[:, v] < n[v] - 1)
                np.add.at(acc, tuple(c[ok].T), p[ok])
                np.add.at(cnt, tuple(c[ok].T), 1)
    used = cnt > 0
    ids = np.full(used.shape, -1)
    ids[used] = np.arange(used.sum())
    verts = acc[used] / cnt[used][:, None]
    quads = []
    for a in range(3):
        u, v = [(1, 2), (2, 0), (0, 1)][a]
        A, B = np.take(s, range(n[a] - 1), axis=a), np.take(s, range(1, n[a]), axis=a)
        for inside_first in (True, False):
            idx = np.argwhere(A & ~B if inside_first else ~A & B)
            idx = idx[(idx[:, u] > 0) & (idx[:, v] > 0) & (idx[:, u] < n[u] - 1) & (idx[:, v] < n[v] - 1)]
            ring = []
            for du, dv in ((1, 1), (0, 1), (0, 0), (1, 0)):
                c = idx.copy()
                c[:, u] -= du
                c[:, v] -= dv
                ring.append(ids[tuple(c.T)])
            q = np.stack(ring, axis=1)
            quads.append(q if inside_first else q[:, ::-1])
    quads = np.concatenate(quads)
    return verts, quads[(quads >= 0).all(1)]


def relax(f, verts, faces, rounds=4):
    """Even out the mesh along the surface: Laplacian steps, each brought back onto f = 0."""
    e = np.concatenate([faces[:, [i, (i + 1) % faces.shape[1]]] for i in range(faces.shape[1])])
    e = np.concatenate([e, e[:, ::-1]])
    for _ in range(rounds):
        acc, cnt = np.zeros_like(verts), np.zeros(len(verts))
        np.add.at(acc, e[:, 0], verts[e[:, 1]])
        np.add.at(cnt, e[:, 0], 1)
        verts = snap(f, 0.4 * verts + 0.6 * acc / np.maximum(cnt, 1)[:, None], steps=2)
    return verts


def hem(f, verts, quads, rounds=14):
    """Cutting whole faces away leaves an edge of steps: even it out along its length, staying on the surface."""
    e = np.sort(np.concatenate([quads[:, [k, (k + 1) % 4]] for k in range(4)]), axis=1)
    e, n = np.unique(e, axis=0, return_counts=True)
    e = e[n == 1]
    if not len(e):
        return verts
    verts = verts.copy()
    ids = np.unique(e)
    for _ in range(rounds):
        s, c = np.zeros_like(verts), np.zeros(len(verts))
        for a, b in ((0, 1), (1, 0)):
            np.add.at(s, e[:, a], verts[e[:, b]])
            np.add.at(c, e[:, a], 1)
        verts[ids] = 0.4 * verts[ids] + 0.6 * s[ids] / c[ids, None]
        verts[ids] = snap(f, verts[ids], 0.0, steps=2)
    # the rings behind it follow, or the moved edge would lie across them
    q = np.concatenate([quads[:, [k, (k + 1) % 4]] for k in range(4)])
    q = np.concatenate([q, q[:, ::-1]])
    near = np.zeros(len(verts), bool)
    near[ids] = True
    for _ in range(4):
        near[q[near[q[:, 0]], 1]] = True
    near[ids] = False
    for _ in range(10):
        s, c = np.zeros_like(verts), np.zeros(len(verts))
        np.add.at(s, q[:, 0], verts[q[:, 1]])
        np.add.at(c, q[:, 0], 1)
        i = near & (c > 0)
        verts[i] = snap(f, 0.4 * verts[i] + 0.6 * s[i] / c[i, None], steps=1)
    return verts


def mesh(name, f, lo, hi, h, mat, keep=None, tris=None, rounds=4):
    """f = 0 as a smooth-shaded object. keep(P) -> bool: the part of the surface to keep (openings: whole faces go).
    tris: reduce to about so many triangles."""
    tris = tris and round(tris * bc.DETAIL)
    verts, quads = nets(f, lo, hi, h)
    verts = relax(f, verts, quads, rounds)
    if keep is not None:
        quads = quads[keep(verts[quads].mean(1))]
        verts = hem(f, verts, quads)
    used, inv = np.unique(quads, return_inverse=True)
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts[used].tolist(), [], inv.reshape(-1, 4).tolist())
    me.update()
    obj = bc.link(bpy.data.objects.new(name, me))
    bc.set_mat(obj, mat)
    if tris and tris < 2 * len(quads):
        m = obj.modifiers.new("dec", "DECIMATE")
        m.ratio = tris / (2 * len(quads))
        bc.apply_modifiers(obj)
        no_fins(obj)
    bc.shade(obj, True, 180)
    if bc.STYLE.get("field_normals"):                    # (see bc.true_normals)
        obj.data.attributes.new("field_normal", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", normals(f, points(obj)).ravel())
    return obj


def no_fins(obj):
    """Thin places can be reduced to two faces back to back on the same corners. One of the two left alone (as validate() does) sends
    Blender's shading normals round in circles for ever: take both away."""
    me = obj.data
    at = {}
    for p in me.polygons:
        at.setdefault(tuple(sorted(p.vertices)), []).append(p.index)
    twice = [i for f in at.values() if len(f) > 1 for i in f]
    if twice:
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in twice], context="FACES")
        bm.to_mesh(me)
        bm.free()


def points(obj):
    P = np.empty(len(obj.data.vertices) * 3)
    obj.data.vertices.foreach_get("co", P)
    return P.reshape(-1, 3)


def skin(obj, weights):
    """weights: {bone: array of N}; normalised, tiny ones dropped. Give such a part the bone name "skinned"."""
    names = list(weights)
    W = np.stack([np.broadcast_to(weights[n], len(obj.data.vertices)) for n in names], axis=1).astype(float)
    W[W < 0.01] = 0
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    for k, n in enumerate(names):
        g = obj.vertex_groups.get(n) or obj.vertex_groups.new(name=n)
        for i in np.nonzero(W[:, k])[0]:
            g.add([int(i)], float(W[i, k]), "REPLACE")
    return obj


def step(x, a, b):
    """Smoothstep from 0 at a to 1 at b."""
    t = np.clip((np.asarray(x, dtype=float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
