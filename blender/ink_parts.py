"""Body and clothes for the ink-wash heroes (build_ink.py), shaped with distance fields (sdf.py).

Everything here is one continuous surface where a person or a garment is: head, neck and collarbones; a jacket with its
wide sleeves; hands with fingers round what they hold. Parts come skinned (their "bone" in a recipe is "skinned").
"""
from __future__ import annotations

import math

import bmesh
import numpy as np
from mathutils import Matrix, Vector

import build_character as bc
import sdf
from sdf import V, ball, blend, carve, cone, egg, grow, mirrored, sheet, smin, step, tube


# ---- head ---------------------------------------------------------------------------------------------------------------
class Head:
    """A head `h` tall (chin to crown) centred on c. Shape parameters are fractions of h, so both heroes share the code.
    fem: 1 for her (small jaw, soft brow), 0 for him."""

    def __init__(self, c, h, neck_base, neck_r, fem=1.0, chest=None):
        self.c, self.h, self.fem = V(c), h, fem
        m = 1 - fem
        s = lambda *p: tuple(self.c + np.array(p) * h)       # noqa: E731
        r = lambda x: x * h                                  # noqa: E731
        skull = blend(r(0.10),
                      egg(s(0, 0.055, 0.135), (r(0.335), r(0.415), r(0.365))),
                      egg(s(0, -0.150, 0.170), (r(0.270), r(0.255 - 0.02 * m), r(0.25))),
                      egg(s(0, -0.075, -0.03), (r(0.285 + 0.01 * m), r(0.315), r(0.37))))
        jaw = blend(r(0.09),
                    mirrored(cone(s(0.185 + 0.010 * m, 0.02, -0.25 - 0.02 * m), s(0.035 + 0.008 * m, -0.29, -0.437 + 0.022 * m), r(0.085), r(0.052 + 0.01 * m))),
                    mirrored(egg(s(0.15, -0.20, -0.165), (r(0.125), r(0.125), r(0.15)))),
                    mirrored(egg(s(0.100, -0.215, -0.290), (r(0.105), r(0.115), r(0.13)))),
                    egg(s(0, -0.26, -0.29), (r(0.14), r(0.10), r(0.14))),
                    egg(s(0, -0.294, -0.408 - 0.012 * m), (r(0.068 + 0.030 * m), r(0.062), r(0.062 + 0.004 * m))))
        nose = blend(r(0.03),
                     tube([(*s(0, -0.362, 0.05), r(0.022)), (*s(0, -0.392, -0.06), r(0.021)), (*s(0, -0.437, -0.158), r(0.027))]),
                     mirrored(egg(s(0.030, -0.398, -0.172), (r(0.024), r(0.040), r(0.021)))),
                     egg(s(0, -0.385, -0.180), (r(0.022), r(0.045), r(0.018))))
        f = blend(r(0.12), skull, jaw)
        # brow and eye sockets: the eyes sit in a shallow hollow, or a face reads as a balloon
        f = carve(f, mirrored(egg(s(0.150, -0.435, 0.005), (r(0.125), r(0.075), r(0.060)), rot=(0, 0, 0.32))), r(0.10))
        f = blend(r(0.05), f, nose)
        # lips: two soft rolls (the line between them is painted, see lips())
        lip = blend(r(0.018),
                    mirrored(cone(s(0.0, -0.366, -0.264), s(0.056, -0.338, -0.273), r(0.019), r(0.007))),
                    mirrored(cone(s(0.0, -0.360, -0.301), s(0.044, -0.340, -0.291), r(0.021), r(0.008))))
        f = blend(r(0.045), f, lip)
        nb = V(neck_base)
        top = V(s(0, 0.10, -0.22))
        neck = tube([(*top, neck_r * 1.04), (*(top * 0.45 + nb * 0.55), neck_r * 0.97), (*nb, neck_r * 1.12)])
        self.face = f
        f = blend(r(0.07), f, neck)
        if chest is not None:
            f = blend(r(0.16), f, chest)
        self.field = f
        self.neck_base, self.neck_top, self.neck_r = nb, top, neck_r

    def at(self, x, z, off=0.0):
        """The face at (x, z), fractions of h from the centre, `off` metres outside the skin."""
        P = np.stack([np.broadcast_to(self.c[0] + np.asarray(x, dtype=float) * self.h, np.shape(z)), np.full(np.shape(z), self.c[1] - 0.75 * self.h),
                      self.c[2] + np.asarray(z, dtype=float) * self.h], axis=-1).reshape(-1, 3)
        Q, _ = sdf.cast(self.field, P, (0, 1, 0), reach=self.h)
        return Q + off * np.array([0, -1.0, 0])

    def skin(self, mat, low, step_mm=4.5, tris=None):
        """The skin mesh, from the crown down to z = low (hidden in the clothes)."""
        c, h = self.c, self.h
        obj = sdf.mesh("head", self.field, (c[0] - 0.75 * h, c[1] - 0.6 * h, low - 0.004), (c[0] + 0.75 * h, c[1] + 0.6 * h, c[2] + 0.56 * h), step_mm / 1000, mat,
                       keep=lambda P: (P[:, 2] > low) & ((P[:, 2] > self.neck_base[2] + 0.05) | (np.abs(P[:, 0]) < 2.1 * self.neck_r)), tris=tris)
        P = sdf.points(obj)
        up = np.clip((P - self.neck_base) @ (self.neck_top - self.neck_base) / ((self.neck_top - self.neck_base) @ (self.neck_top - self.neck_base)), -1, 2)
        front = step(-P[:, 1], -c[1] - 0.05 * h, -c[1] + 0.22 * h)
        jaw = step(P[:, 2], c[2] - (0.50 + 0.08 * front) * h, c[2] - (0.30 + 0.18 * front) * h)        # (all of the chin, its underside too, turns with the head)
        head = np.maximum(jaw, step(up, 0.55, 1.05))
        chest = 1 - step(up, -0.25, 0.35)
        sdf.skin(obj, {"head": head, "neck": (1 - head) * (1 - chest), "chest": (1 - head) * chest})
        face = obj.vertex_groups.new(name="facemask")
        face.add(np.nonzero(jaw > 0.6)[0].tolist(), 1.0, "REPLACE")
        return obj


def fewer(n, least=2):
    """How many steps to take where the full model takes n (see build_character --detail)."""
    return n if bc.DETAIL >= 1 else max(least, round(n * bc.DETAIL))


def thin_out(P, *more, least=5):
    """Fewer points along a path (and whatever runs beside it) for a coarser model."""
    P = np.asarray(P, dtype=float)
    i = np.unique(np.linspace(0, len(P) - 1, fewer(len(P), min(least, len(P)))).round().astype(int))
    out = [P[i]]
    for m in more:
        m = np.asarray(m, dtype=float)
        out.append(m[i] if m.ndim and len(m) == len(P) else m)
    return out if more else out[0]


def grid_mesh(name, rows, mat, closed=False):
    """rows: equal-length lists of points -> a quad sheet."""
    bm = bmesh.new()
    vs = [[bm.verts.new(Vector(p)) for p in row] for row in rows]
    n = len(vs[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    obj = bc.mesh_from_bmesh(name, bm)
    bc.set_mat(obj, mat)
    bc.shade(obj, True, 180)
    if bc.STYLE.get("own_uv"):
        lay_flat(obj, np.array([[tuple(p) for p in row] for row in rows], dtype=float), closed)
    return obj


def lay_flat(obj, G, closed):
    """The grid's own place on the texture, in metres, one piece (corner attribute "own_uv", see bc.own_uvs): a strip, or a disc when it is a
    closed ring round a small hole."""
    m, n = G.shape[:2]
    down = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=2).mean(1))])
    around = np.linalg.norm(np.diff(np.concatenate([G, G[:, :1]], axis=1), axis=1), axis=2)
    r = around.sum(1) / (2 * math.pi)
    vert, col = np.empty(len(obj.data.loops), int), None
    obj.data.loops.foreach_get("vertex_index", vert)
    row, col = vert // n, vert % n
    if closed and min(r[0], r[-1]) < 0.35 * r.max() and down[-1] < 1.8 * r.max():
        s = (down if r[0] < r[-1] else down[-1] - down) + min(r[0], r[-1])
        a = 2 * math.pi * col / n
        u, v = s[row] * np.cos(a), s[row] * np.sin(a)
    else:
        if closed:                                       # the seam: the first column is the last one's neighbour too
            start = np.empty(len(obj.data.polygons), int)
            obj.data.polygons.foreach_get("loop_start", start)
            q = col.reshape(-1, 4)
            q[(q.max(1) == n - 1)[:, None] & (q == 0)] = n
            col = q.ravel()
        along = np.concatenate([[0], np.cumsum(around.mean(0))])
        u, v = along[col], down[row]
    obj.data.attributes.new("own_uv", "FLOAT_VECTOR", "CORNER").data.foreach_set("vector", np.stack([u, v, np.ones(len(u))], axis=1).ravel())


def decal(name, head, upper, lower, mat, off=0.0006, n=16, m=4, thick=None):
    """A painted patch on the face between two curves upper(u), lower(u) -> (x, z), u in 0..1, fractions of the head's height."""
    rows = []
    n, m = fewer(n, 5), fewer(m, 2 if thick is not None else 1)
    for j in range(m + 1):
        k = j / m
        q = [(np.array(upper(i / n)) * (1 - k) + np.array(lower(i / n)) * k) for i in range(n + 1)]
        x, z = np.array([a[0] for a in q]), np.array([a[1] for a in q])
        P = head.at(x, z, off)
        if thick is not None:                            # a little body in the middle: lids, lips
            P[:, 1] -= thick * math.sin(math.pi * k) * np.sqrt(np.clip(np.sin(np.pi * np.arange(n + 1) / n), 0, 1))
        rows.append(P)
    obj = grid_mesh(name, rows, mat)
    obj["texel"] = 1.6
    if sum(q.normal.y * q.area for q in obj.data.polygons) > 0:                       # face the viewer
        obj.data.flip_normals()
    return obj


def line(pts):
    """Smooth curve through (x, z) points: u in 0..1 -> (x, z)."""
    P = np.array(pts, dtype=float)
    P = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])

    def f(u):
        s = min(max(u, 0.0), 1.0) * (len(P) - 3)
        i = min(int(s), len(P) - 4)
        t = s - i
        a, b, c, d = P[i:i + 4]
        return tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return f


def stroke(name, head, pts, widths, mat, off=0.0008, n=16):
    """A brush stroke on the face along (x, z) points, its width in fractions of h running through `widths`."""
    f, w = line(pts), line([(i, x) for i, x in enumerate(widths)])

    def side(u, k):
        a, b = np.array(f(max(0, u - 0.02))), np.array(f(min(1, u + 0.02)))
        t = (b - a) / max(np.linalg.norm(b - a), 1e-9)
        return tuple(np.array(f(u)) + k * w(u)[1] / 2 * np.array([-t[1], t[0]]))
    return decal(name, head, lambda u: side(u, 1), lambda u: side(u, -1), mat, off=off, n=n, m=2, thick=0.0006)


def eyes(head, M, look):
    """Almond eyes. look: dict of shape numbers (see QINGLIAN_EYES in build_ink.py). Returns [(object, bone)].
    Materials that add to them when there: iris_rim (a dark edge), iris_lit (the light round the pupil), eye_shade (the lid's shadow on the white), brow."""
    out, L = [], look
    for sx, side in ((-1, "R"), (1, "L")):
        cx, cz, w = L["x"], L["z"], L["w"]
        up = line([(cx - w, cz - 0.010), (cx - 0.55 * w, cz + 0.62 * L["up"]), (cx + 0.05 * w, cz + L["up"]), (cx + 0.62 * w, cz + 0.72 * L["up"] + 0.3 * L["tilt"]), (cx + w, cz + L["tilt"])])
        lo = line([(cx - w, cz - 0.010), (cx - 0.5 * w, cz - 0.75 * L["low"]), (cx + 0.1 * w, cz - L["low"]), (cx + 0.65 * w, cz - 0.62 * L["low"] + 0.4 * L["tilt"]), (cx + w, cz + L["tilt"])])
        zc = head.c[2] + (cz - 0.3 * L["low"]) * head.h
        mir = lambda f: (lambda u: (sx * f(u)[0], f(u)[1]))                        # noqa: E731
        tag = lambda o: (bc.tag_blink(o, side, zc), "head")                        # noqa: E731
        out.append(tag(decal(f"eye_white{sx}", head, mir(up), mir(lo), M["eye_white"], off=0.0006)))
        # iris: a disc cut off by the lids
        ix, iz, ir = cx + L["gaze"], cz + 0.10 * L["up"], L["iris"]

        def disc(r, k, dx=0.0, dz=0.0, lids=True):
            def f(u):
                a = math.pi * u
                x, z = ix + dx - r * math.cos(a), iz + dz + k * r * 1.08 * math.sin(a)
                if lids:
                    t = min(max((x - (cx - w)) / (2 * w), 0), 1)
                    ub = min((i / 40 for i in range(41)), key=lambda v: abs(up(v)[0] - x)); lb = min((i / 40 for i in range(41)), key=lambda v: abs(lo(v)[0] - x))
                    z = min(max(z, lo(lb)[1]), up(ub)[1])
                    del t
                return x, z
            return f
        if "eye_shade" in M:
            out.append(tag(decal(f"eye_shade{sx}", head, mir(up), mir(lambda u: (up(u)[0], max(lo(u)[1], up(u)[1] - 0.034 * math.sin(math.pi * (0.08 + 0.84 * u))))), M["eye_shade"], off=0.0009, n=20, m=2)))
        if "iris_rim" in M:
            out.append(tag(decal(f"iris_rim{sx}", head, mir(disc(ir, 1)), mir(disc(ir, -1)), M["iris_rim"], off=0.0010, n=24)))
            out.append(tag(decal(f"iris{sx}", head, mir(disc(ir * 0.86, 1)), mir(disc(ir * 0.86, -1)), M["iris"], off=0.0012, n=24)))
            out.append(tag(decal(f"iris_lit{sx}", head, mir(disc(ir * 0.70, 0.35, dz=-0.12 * ir)), mir(disc(ir * 0.70, -1, dz=-0.02 * ir)), M["iris_lit"], off=0.0014, n=20)))
        else:
            out.append(tag(decal(f"iris{sx}", head, mir(disc(ir, 1)), mir(disc(ir, -1)), M["iris"], off=0.0011, n=24)))
        out.append(tag(decal(f"pupil{sx}", head, mir(disc(ir * 0.52, 1)), mir(disc(ir * 0.52, -1)), M["ink"], off=0.0017 if "iris_rim" in M else 0.0015)))
        out.append(tag(decal(f"glint{sx}", head, lambda u, r=ir * 0.24: (sx * ix - 0.30 * ir - r * math.cos(math.pi * u), iz + 0.42 * ir + r * math.sin(math.pi * u)),
                             lambda u, r=ir * 0.24: (sx * ix - 0.30 * ir - r * math.cos(math.pi * u), iz + 0.42 * ir - r * math.sin(math.pi * u)), M["eye_white"], off=0.0020, n=8, m=2)))
        # upper lashes: a brush stroke, thin at the nose, thick and flicked past the outer corner
        lash = [up(u) for u in (0.0, 0.2, 0.42, 0.65, 0.85, 1.0)]
        lash += [(lash[-1][0] + L["wing"], lash[-1][1] + 0.62 * L["wing"])]
        lash = [(x, z + 0.004) for x, z in lash]
        k = L["lash"]
        out.append(tag(stroke(f"lash{sx}", head, [(sx * x, z) for x, z in lash], [0.25 * k, 0.65 * k, 0.95 * k, 1.1 * k, 1.15 * k, 0.8 * k, 0.05 * k], M["ink"], off=0.0017)))
        out.append(tag(stroke(f"lowlid{sx}", head, [(sx * x, z - 0.002) for x, z in (lo(u) for u in (0.45, 0.65, 0.85, 1.0))], [0.001, 0.006, 0.008, 0.004], M["wash"], off=0.0012)))
        # fold of the lid
        out.append((stroke(f"fold{sx}", head, [(sx * x, z + 0.028 + 0.010 * u) for u, (x, z) in ((u, up(u)) for u in (0.15, 0.4, 0.65, 0.9))], [0.001, 0.0055, 0.0065, 0.001], M["fold"], off=0.0008), "head"))
        if "shadow" in L:                                # red at the outer corner, the opera and tomb-painting make-up
            q = [up(u) for u in (0.55, 0.75, 0.9, 1.0)]
            tip = (q[-1][0] + 1.25 * L["wing"], q[-1][1] + 1.0 * L["wing"])
            out.append((decal(f"rouge{sx}", head, mir(line([(q[0][0] - 0.02, q[0][1] + 0.013), (q[1][0], q[1][1] + 0.028), (q[2][0], q[2][1] + 0.034), tip])),
                              mir(line([(q[0][0] - 0.02, q[0][1] + 0.012), (q[1][0], q[1][1] + 0.008), (q[2][0], q[2][1] + 0.004), tip])), M[L["shadow"]], off=0.0009, n=10, m=2), "head"))
        out.append((stroke(f"brow{sx}", head, [(sx * x, z) for x, z in L["brow"]], L["brow_w"], M.get("brow", M["ink"]), off=0.0009), "head"))
    return out


def lips(head, mat, dark, w=0.066, up=0.017, low=0.022, z=-0.284, smile=0.004):
    """Painted lips on the modelled ones: a bow above, a full curve below, and the line where they meet."""
    c = [(-w, z + smile), (-0.45 * w, z - 0.001), (0, z + 0.002), (0.45 * w, z - 0.001), (w, z + smile)]
    a = line([(-w, z + smile), (-0.6 * w, z + 0.75 * up), (-0.22 * w, z + 1.12 * up), (0, z + 0.85 * up), (0.22 * w, z + 1.12 * up), (0.6 * w, z + 0.75 * up), (w, z + smile)])
    b = line([(-w, z + smile), (-0.62 * w, z - 0.72 * low), (-0.25 * w, z - 1.08 * low), (0.25 * w, z - 1.08 * low), (0.62 * w, z - 0.72 * low), (w, z + smile)])
    return [(decal("lips", head, a, b, mat, off=0.0006, n=20, m=6), "head"),
            (stroke("lip_line", head, c, [0.002, 0.006, 0.0075, 0.006, 0.002], dark, off=0.0011, n=16), "head")]


def ear(head, sx, mat):
    h, c = head.h, Vector(head.c)
    s = lambda x, y, z: c + Vector((x * sx, y, z)) * h                              # noqa: E731
    f = blend(0.02 * h, egg(s(0.318, 0.075, -0.045), (0.028 * h, 0.072 * h, 0.120 * h), rot=(-0.18, 0, 0.30 * sx)),
              egg(s(0.305, 0.05, -0.135), (0.022 * h, 0.040 * h, 0.045 * h)))
    f = carve(f, egg(s(0.352, 0.055, -0.040), (0.020 * h, 0.040 * h, 0.075 * h), rot=(-0.18, 0, 0.30 * sx)), 0.02 * h)
    q = s(0.318, 0.06, -0.06)
    return (sdf.mesh(f"ear{sx}", f, q - Vector((1, 1, 1)) * 0.17 * h, q + Vector((1, 1, 1)) * 0.17 * h, 0.014 * h, mat, rounds=6, tris=360), "head")


# ---- jacket with wide sleeves -----------------------------------------------------------------------------------------------
def skin_points(obj):
    """Where the vertices of a cloth take their weights from: those of its inner wall from their twin on the outer one, so
    that the two never pass through each other however far the cloth swings."""
    P = sdf.points(obj)
    n = obj.get("wall", 0)
    if n and len(P) >= 2 * n:
        P[n:2 * n] = P[:n]
    return P


class Jacket:
    """Upper garment: chest, sloping shoulders and wide sleeves as one surface, whatever pose the rig's arms rest in.

    J: the rig's joints. body: field of the torso under the cloth. sleeve: dict(r=(shoulder, elbow, wrist), past: how far
    the cuff reaches beyond the wrist, drop: length of the hanging cuff, back: the same at the elbow (part of drop),
    start: where on the upper arm the bag begins (0..1), thick: half its thickness at the arm, hang: how far below the
    forearm the cloth passes from the arm to its own bones)."""

    def __init__(self, J, body, sleeve):
        self.J, self.S, self.arms, self.body = J, sleeve, {}, body
        bags = []
        for s, sx in (("L", 1), ("R", -1)):
            sh, el, wr = (Vector(J[f"{j}.{s}"]) for j in ("shoulder", "elbow", "wrist"))
            d = (wr - el).normalized()
            h = Vector((d.x, d.y, 0)).normalized()       # the way the forearm points, on the ground
            m = Vector((h.y, -h.x, 0))                   # across the hanging sheet
            cuff = wr + d * sleeve["past"]
            low = cuff - h * 0.20 * sleeve["drop"] - Vector((0, 0, sleeve["drop"]))                 # the hanging corner
            top = sh.lerp(el, sleeve["start"])
            inner = el - h * 0.01 - Vector((0, 0, sleeve["back"] * sleeve["drop"]))
            r0, r1, r2 = sleeve["r"]
            arm = tube([(*(sh + Vector((-0.014 * sx, 0, -0.008))), r0), (*sh.lerp(el, 0.5), (r0 + r1) * 0.5), (*el, r1), (*(cuff + d * 0.05), r2)])
            out = d * 0.05 - Vector((0, 0, 0.0))         # past the cuff, cut off square afterwards
            zt, zl, H, N, E = max(top.z, cuff.z), low.z, np.array(h), np.array(m), np.array(el)

            def depth(P, zt=zt, zl=zl):
                return np.clip((zt - P[:, 2]) / (zt - zl), 0, 1)

            def thick(P, depth=depth, r=sleeve["thick"]):                    # the bag of cloth is thinner toward its lower edge
                return r * (1 - 0.50 * depth(P))

            def folded(f, depth=depth, H=H, N=N, E=E):
                """Folds fall from the forearm and deepen toward the hem: the whole sheet waves, front and back alike."""
                def g(P):
                    k = step(depth(P), 0.10, 1.0)
                    u = (P - E) @ H / 0.024 - 1.1 * k
                    return f(P + (k * (0.013 * np.sin(u) + 0.004 * np.sin(2.3 * u + 1)))[:, None] * N)
                return g
            bag = folded(blend(0.03, sheet(top, cuff + out, low + out, thick), sheet(top, low + out, inner, thick)))
            whole = blend(0.03, arm, bag)
            bags.append(whole)
            e = (low - cuff).normalized()
            n = e.cross(m).normalized()                  # the cuff's plane holds its upper and its lower corner
            if n.dot(d) < 0:
                n = -n
            self.arms[s] = dict(sh=sh, el=el, wr=wr, cuff=cuff, low=low, inner=inner, n=n, arm=arm, whole=whole, sx=sx, d=d, h=h, m=m)
        f = blend(0.055, body, *bags)
        self.field = lambda P: f(P) - self._creases(P)

    def _creases(self, P):
        """Pull lines from the armpit over the chest and back, and rings gathered inside the elbow."""
        out = np.zeros(len(P))
        for a in self.arms.values():
            pit = np.array(a["sh"]) + np.array([-0.020 * a["sx"], 0, -0.070])
            q = P - pit
            r = np.linalg.norm(q * (1, 0.6, 1), axis=1)
            ang = np.arctan2(q[:, 2], -q[:, 0] * a["sx"])
            out += 0.0020 * np.maximum(np.sin(ang * 7 + 0.6), -0.3) * np.exp(-((r - 0.060) / 0.030) ** 2)
            e = P - np.array(a["el"])
            t = e @ np.array((a["wr"] - a["sh"]).normalized())
            out += 0.0020 * np.sin(t / 0.0075) * np.exp(-(t / 0.036) ** 2) * step(-np.linalg.norm(e, axis=1), -0.09, -0.045) * step(-P[:, 1], -0.02, 0.02)
        return out

    def build(self, name, mat, rim, waist, opening, step_mm=8.0, tris=None, wall=0.004):
        """waist: the cloth ends at this height; opening(P): the neck hole; both raw edges lie under other cloth."""
        A = list(self.arms.values())
        pts = np.array([tuple(a[k]) for a in A for k in ("sh", "el", "cuff", "low", "inner")])
        lo, hi = pts.min(0) - (0.09, 0.11, 0.06), pts.max(0) + (0.09, 0.11, 0.12)
        lo[1], hi[1] = min(lo[1], -0.18), max(hi[1], 0.18)
        obj = sdf.mesh(name, self.field, lo, hi, step_mm / 1000, mat,
                       keep=lambda P: ((P[:, 2] > waist) | (np.min([a["whole"](P) for a in A], axis=0) < self.body(P))) & ~opening(P), tris=tris)
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        for a in A:                                      # the cuffs, cut straight
            c, r = a["cuff"], (a["cuff"] - a["low"]).length + 0.12
            fs = [f for f in bm.faces if (f.calc_center_median() - c).dot(a["h"]) > -0.10 and abs((f.calc_center_median() - c).dot(a["m"])) < 0.09
                  and (f.calc_center_median() - c).length < r]
            geom = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
            bmesh.ops.bisect_plane(bm, geom=geom, plane_co=a["cuff"], plane_no=a["n"], clear_outer=True)
        bm.to_mesh(obj.data)
        bm.free()
        bc.solidify(obj, wall, rim_mat_offset=1)
        obj.data.materials.append(rim)
        obj.modifiers["solid"].offset = -1
        obj["wall"] = len(obj.data.vertices)
        bc.apply_modifiers(obj)
        bc.shade(obj, True, 60)
        obj["cloth"] = True
        return obj

    def chains(self, preset="sleeve", n=4):
        """Two chains a sleeve: the cuff's hanging edge and the middle of the bag."""
        self.chain_names = {}
        for s, a in self.arms.items():
            top, mid = a["el"].lerp(a["cuff"], 0.95), a["el"].lerp(a["cuff"], 0.40)
            end = a["low"].lerp(a["inner"], 0.62)
            bc.spring(f"{preset}Cuff{s}", [top.lerp(a["low"], i / n) for i in range(n + 1)], f"forearm.{s}")
            bc.spring(f"{preset}Bag{s}", [mid.lerp(end, i / n) for i in range(n + 1)], f"forearm.{s}")
            self.chain_names[s] = (f"{preset}Cuff{s}", f"{preset}Bag{s}")
        return self.chain_names

    def weights(self, P, low=None):
        """{bone: weight} for cloth points of this jacket (also for what lies on it: collar, sash)."""
        W = {"chest": np.ones(len(P))}
        if low is not None:                              # the hem follows the spine
            k = step(-P[:, 2], -low[0], -low[1])
            W = {"chest": 1 - k, "spine": k}
        for s, a in self.arms.items():
            sh, el, cuff, H = (np.array(a[k]) for k in ("sh", "el", "cuff", "h"))
            ua, fa = el - sh, cuff - el
            t = (P - sh) @ ua / (ua @ ua)                # along the upper arm
            on_arm = step(self.body(P) - a["whole"](P), -0.030, 0.035) * (P[:, 0] * a["sx"] > 0)
            w = np.maximum(step(t, -0.22, 0.34), step((P - el) @ H, -0.02, 0.02)) * on_arm
            shoulder = step(t, -0.75, -0.1) * on_arm * (1 - w) * 0.6
            bis = fa / np.linalg.norm(fa) + ua / np.linalg.norm(ua)
            fore = step((P - el) @ bis / np.linalg.norm(bis), -0.035, 0.035) * w
            for k in W:
                W[k] = W[k] * (1 - w - shoulder)
            W[f"shoulder.{s}"], W[f"upper_arm.{s}"], W[f"forearm.{s}"] = shoulder, w - fore, fore
            if hasattr(self, "chain_names"):             # what hangs below the forearm goes to the chains
                along = (P - el) @ H / max((cuff - el) @ H, 1e-6)
                depth = el[2] + np.clip(along, -0.3, 1.2) * (cuff[2] - el[2]) - P[:, 2]
                hang = step(depth, *self.S.get("hang", (0.035, 0.095))) * step((P - el) @ H, -0.09, -0.02) * on_arm
                across = step(along, 0.38, 0.95)
                for name, share in zip(self.chain_names[s], (across, 1 - across)):
                    pts = bc.SPRINGS[name]["pts"]
                    n = len(pts) - 1
                    u = np.clip(depth / (pts[0].z - pts[-1].z), 0, 0.9999) * n
                    for i in range(n):
                        hat = np.clip(1 - np.abs(u - (i + 0.5)), 0, 1)
                        hat = np.where(u < 0.5, 1.0, hat) if i == 0 else hat
                        hat = np.where(u > n - 0.5, 1.0, hat) if i == n - 1 else hat
                        W[f"spring_{name}_{i}"] = hang * share * hat
                for b in (f"forearm.{s}", f"upper_arm.{s}"):
                    W[b] = W[b] * (1 - hang)
        return W


# ---- strips of cloth ----------------------------------------------------------------------------------------------------------
def strip(name, P, side, width, mat, thick=0.003, rim=None, across=2, crown=0.0, up=None):
    """A ribbon along points P, `side` its cross direction at each (array); crown: how far its middle stands up, along `up`."""
    P, side = thin_out(P, side)
    across = fewer(across, 1)
    side = np.broadcast_to(side, P.shape) / np.maximum(np.linalg.norm(np.broadcast_to(side, P.shape), axis=1, keepdims=True), 1e-9)
    w = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, np.size(width)), np.ravel(width)) if np.size(width) > 1 else np.full(len(P), float(width))
    rows = []
    for j in range(across + 1):
        k = j / across - 0.5
        q = P + side * (w * k)[:, None]
        if crown:
            q = q + np.asarray(up) * crown * (1 - 4 * k * k)
        rows.append(q)
    obj = grid_mesh(name, rows, mat)
    if rim is not None:
        obj.data.materials.append(rim)
    bc.solidify(obj, thick, rim_mat_offset=1 if rim is not None else None)
    bc.apply_modifiers(obj)
    obj["cloth"] = True
    bc.shade(obj, True, 50)
    return obj


def band(name, field, path, width, mat, lift=0.003, thick=0.003, across=4, rim=None, closed=False):
    """A strip lying on `field` along a path of points near the surface: collars, sashes. width, lift: a number, or one
    for each point (lift: the end of a collar crosses over its beginning)."""
    path, lift = thin_out([tuple(p) for p in path], lift, least=9)
    across = fewer(across, 2)
    P = sdf.snap(field, path, lift, steps=10)
    n = sdf.normals(field, P)
    t = np.gradient(P, axis=0)
    if closed:
        t[0] = t[-1] = P[1] - P[-2]
    side = np.cross(t, n)
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    w = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, np.size(width)), np.ravel(width)) if np.size(width) > 1 else np.full(len(P), float(width))
    rows = []
    for j in range(across + 1):
        k = j / across - 0.5
        rows.append(sdf.snap(field, P + side * (w * k)[:, None], lift + 0.5 * thick * (1 - (2 * k) ** 4), steps=6))
    obj = grid_mesh(name, rows, mat)
    c = obj.data.polygons[len(obj.data.polygons) // 2]
    if np.array(c.normal) @ sdf.normals(field, np.array([tuple(c.center)]))[0] < 0:
        obj.data.flip_normals()
    if rim is not None:
        obj.data.materials.append(rim)
    if bc.DETAIL < 1 and rim is None:                    # a coarser model: the outer face alone, at its full height
        for v in obj.data.vertices:
            v.co += v.normal * thick
    else:
        bc.solidify(obj, thick, rim_mat_offset=1 if rim is not None else None).offset = 1
        bc.apply_modifiers(obj)
    obj["cloth"] = True
    bc.shade(obj, True, 50)
    return obj


# ---- hands ----------------------------------------------------------------------------------------------------------------------
def fist(name, wrist, centre, axis, sx, mat, r=0.013, size=1.0, step_mm=3.2, tris=1200):
    """A hand closed round a shaft: centre and axis (toward the thumb) of the shaft, r its radius. sx: 1 left, -1 right."""
    w, c, a = Vector(wrist), Vector(centre), Vector(axis).normalized()
    u = (w - c) - a * (w - c).dot(a)
    u.normalize()                                        # from the shaft to the palm
    v = a.cross(u) * (-sx)                               # the way the fingers set off round it
    k = size

    def at(deg, rad, along):
        g = math.radians(deg)
        return c + (u * math.cos(g) + v * math.sin(g)) * rad + a * along
    f, metas = [], []
    for i, (long, thin) in enumerate(((1.0, 1.0), (1.06, 1.02), (1.0, 0.98), (0.86, 0.88))):         # index .. little finger
        o = (1.5 - i) * 0.0158 * k
        knuckle = at(38, r + 0.0175 * k, o * 1.06)
        pr = 0.0078 * k * thin
        path = [(*knuckle, pr * 1.12)] + [(*at(38 + (g - 38) * long, r + rad * k, o), pr * q) for g, rad, q in ((78, 0.0125, 1.05), (125, 0.0085, 1.0), (175, 0.0075, 0.93), (222, 0.0078, 0.84))]
        f.append(tube(path))
        metas.append(cone(w.lerp(at(0, r + 0.02 * k, o), 0.35), knuckle, 0.0105 * k, 0.0098 * k))
    palm = blend(0.012 * k, cone(w + (w - c).normalized() * 0.03, w, 0.0215 * k, 0.0200 * k), *metas, egg(at(-18, r + 0.0165 * k, 0.004), (0.017 * k, 0.017 * k, 0.026 * k)))
    base = w.lerp(at(-40, r + 0.022 * k, 0.026 * k), 0.45)
    thumb = tube([(*base, 0.0135 * k), (*at(-62, r + 0.0165 * k, 0.030 * k), 0.0108 * k), (*at(-112, r + 0.0105 * k, 0.033 * k), 0.0092 * k), (*at(-158, r + 0.0115 * k, 0.031 * k), 0.0076 * k)])
    field = blend(0.010 * k, palm, thumb)
    fingers = lambda P: np.min([g(P) for g in f], axis=0)                            # noqa: E731
    full = lambda P: smin(field(P), fingers(P), 0.006 * k)                           # noqa: E731
    lo, hi = np.minimum(np.array(w), np.array(c)) - 0.062 * k, np.maximum(np.array(w), np.array(c)) + 0.062 * k
    return sdf.mesh(name, full, lo, hi, step_mm / 1000, mat, tris=tris, rounds=3)


# ---- hair -----------------------------------------------------------------------------------------------------------------------
def grain(obj, across, along, deep=0.0):
    """Which way the hair of a lock runs, for bc.add_bump("strand"): metres across it and along it at each vertex."""
    z = (sum(ord(c) * (i + 1) for i, c in enumerate(obj.name)) % 97) * 0.37                      # (every lock its own pattern)
    at = obj.data.attributes.new("grain", "FLOAT_VECTOR", "POINT")
    at.data.foreach_set("vector", np.stack([across, np.asarray(along) * 0.045, np.zeros(len(across)) + z + deep], axis=1).astype(np.float32).ravel())
    return obj


def clump(name, P, out, width, thick, mat, across=6):
    """A lock of hair along points P: lens-shaped, `out` (one per point) facing away from the head; width and thick: numbers or
    lists along it. It ends in a point."""
    P, out = thin_out(P, out)
    n, across = len(P), fewer(across, 2)
    w = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, np.size(width)), np.ravel(width)) if np.size(width) > 1 else np.full(n, float(width))
    h = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, np.size(thick)), np.ravel(thick)) if np.size(thick) > 1 else np.full(n, float(thick))
    t = np.gradient(P, axis=0)
    t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
    out = out - (out * t).sum(1, keepdims=True) * t
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
    side = np.cross(t, out)
    rows = []
    m = across + 2                                       # the front is ridged, the back a flat arc
    for i in range(n):
        ring = []
        for j in range(across + 1):
            k = 2 * j / across - 1
            ring.append(P[i] + side[i] * w[i] / 2 * k + out[i] * h[i] * ((1 - k * k) ** 0.5 * (0.86 + 0.14 * math.cos(3 * math.pi * k))))
        for j in range(1, m - across + 1):
            k = 1 - 2 * j / (m - across + 1)
            ring.append(P[i] + side[i] * w[i] / 2 * k * 0.8 - out[i] * h[i] * 0.35)
        rows.append(ring)
    obj = grid_mesh(name, rows, mat, closed=True)
    k = np.concatenate([np.linspace(-1, 1, across + 1), [0.8 - 1.6 * j / (m - across + 1) for j in range(1, m - across + 1)]])
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    grain(obj, (w[:, None] / 2 * k).ravel(), np.repeat(along, len(k)))
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.contextual_create(bm, geom=[e for e in bm.edges if e.is_boundary])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bm.calc_volume(signed=True) < 0:                  # (it guesses wrong for a lock bent like a bow)
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    bc.shade(obj, True, 180)
    return obj


def smooth(pts, n):
    """n + 1 rows evenly along a Catmull-Rom curve through pts (any number of columns; spacing by the first three)."""
    P = np.array([tuple(p) for p in pts], dtype=float)
    P = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for t in np.linspace(0, 1, 24, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out = np.array(out + [P[-2]])
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out[:, :3], axis=0), axis=1))])
    s = np.linspace(0, L[-1], n + 1)
    return np.stack([np.interp(s, L, out[:, k]) for k in range(out.shape[1])], axis=1)


def push_out(field, P, off):
    """Points that are nearer than off to the surface (or inside) moved out to it."""
    P = np.array(P, dtype=float)
    near = field(P) < off
    if near.any():
        P[near] = sdf.snap(field, P[near], off, steps=8)
    return P


# ---- skirts -----------------------------------------------------------------------------------------------------------------------
class Skirt:
    """A layer of a pleated wrap skirt hanging as a cone; opening(k): half its open angle in front, degrees, k = 0 waist .. 1 hem."""

    def __init__(self, z_top, z_bot, r_top, r_bot, yscale=0.85, pleats=24, amp=0.010, off=0.0, opening=None, fold_z=None):
        self.a = (z_top, z_bot, r_top, r_bot, yscale, pleats, amp, off)
        self.opening, self.fold_z = opening, z_bot if fold_z is None else fold_z
        self.pleats = pleats

    def point(self, a, z, off=0.0):
        z_top, z_bot, r0, r1, ys, n, amp, base = self.a
        k = (z_top - z) / (z_top - self.fold_z)
        kk = min(1.0, max(0.0, k))
        r = r0 + (r1 - r0) * (z_top - z) / (z_top - z_bot) + base
        w = a * n
        soft = abs(math.sin(w / 2 + 0.35 * math.sin(a * 5))) ** 0.8 - 0.62                        # round ridges, narrow valleys
        r += amp * soft * (0.35 + 0.9 * kk) + 0.012 * math.sin(a * 7 + 1.3) * kk ** 1.6 + off
        return Vector((r * math.cos(a), r * math.sin(a) * ys, z))

    def field(self, P):
        """Distance to the cone the pleats lie on (roughly)."""
        z_top, z_bot, r0, r1, ys, *_ , amp, base = self.a
        r = r0 + (r1 - r0) * np.clip((z_top - P[:, 2]) / (z_top - z_bot), -0.05, 1) + base + 0.3 * amp
        return np.maximum((np.hypot(P[:, 0], P[:, 1] / ys) - r) * 0.92, P[:, 2] - z_top)

    def build(self, name, mat, rim, cols=150, rows=18, under=None, wall=0.004, hidden=None):
        """under: a field the top must stay outside of; hidden: (degrees from the front, height) covered by another layer."""
        z_top, z_bot = self.a[:2]
        k = min(1.0, bc.DETAIL / 0.4)
        cols, rows = fewer(cols, round(3 * self.pleats * k)), fewer(rows, max(5, round(9 * k)))
        grid = []
        for j in range(rows + 1):
            k = j / rows
            z = z_top + (z_bot - z_top) * k
            o = math.radians(self.opening(k)) if self.opening else 0.0
            line = []
            for i in range(cols + (1 if self.opening else 0)):
                a = -math.pi / 2 + o + (2 * math.pi - 2 * o) * i / cols
                p = self.point(a, z)
                p.z += 0.008 * math.cos(a * 7) * k ** 2
                line.append(p)
            grid.append(line)
        if under is not None:
            for j in range(rows + 1):
                if grid[j][0].z > z_top - 0.22:
                    grid[j] = [Vector(q) for q in push_out(under, [tuple(p) for p in grid[j]], 0.006)]
        obj = grid_mesh(name, grid, mat, closed=not self.opening)
        if hidden:
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            def off(f):
                c = f.calc_center_median()
                return abs(math.degrees(math.atan2(c.x, -c.y)))
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if off(f) > hidden[0] and f.calc_center_median().z > hidden[1]], context="FACES")
            bm.to_mesh(obj.data)
            bm.free()
        c = max(obj.data.polygons, key=lambda q: q.center.y)
        if c.normal.y < 0:
            obj.data.flip_normals()
        obj.data.materials.append(rim)
        bc.solidify(obj, wall, rim_mat_offset=1).offset = -1
        bc.apply_modifiers(obj)
        bc.shade(obj, True, 60)
        obj["cloth"] = True
        return obj


# ---- ink wash ---------------------------------------------------------------------------------------------------------------------
def wash(obj, values):
    """How deep the hem has been dipped in ink at each vertex (0..1): read by materials that went through dip()."""
    a = obj.data.attributes.get("wash") or obj.data.attributes.new("wash", "FLOAT", "POINT")
    a.data.foreach_set("value", np.asarray(values, dtype=np.float32))
    return obj


def dip(mat, colour, bleed=0.55, scale=9.0):
    """Let a material run into ink where its mesh's `wash` rises, with the uneven edge of water on paper."""
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    ch = bc.CHANNELS[mat.name]
    at = nodes.new("ShaderNodeAttribute")
    at.attribute_name = "wash"
    tc = nodes.new("ShaderNodeTexCoord")
    ns = nodes.new("ShaderNodeTexNoise")
    ns.inputs["Scale"].default_value, ns.inputs["Detail"].default_value = scale, 5.0
    stretch = nodes.new("ShaderNodeMapping")
    stretch.inputs["Scale"].default_value = (1.0, 1.0, 0.30)               # it runs up the threads
    links.new(tc.outputs["Object"], stretch.inputs["Vector"])
    links.new(stretch.outputs["Vector"], ns.inputs["Vector"])
    centre = nodes.new("ShaderNodeMath")
    centre.operation, centre.inputs[1].default_value, centre.inputs[2].default_value = "MULTIPLY_ADD", 2 * bleed, -bleed
    links.new(ns.outputs["Fac"], centre.inputs[0])
    gate = nodes.new("ShaderNodeMath")                                        # no ink where there is none (noise * wash)
    gate.operation = "MULTIPLY_ADD"
    links.new(centre.outputs[0], gate.inputs[0])
    links.new(at.outputs["Fac"], gate.inputs[1])
    links.new(at.outputs["Fac"], gate.inputs[2])
    mix = nodes.new("ShaderNodeMix")
    mix.data_type, mix.clamp_factor = "RGBA", True
    links.new(gate.outputs[0], mix.inputs[0])
    links.new(ch["color"], mix.inputs[6])
    mix.inputs[7].default_value = (*bc.hex_rgb(colour), 1)
    ch["color"] = mix.outputs[2]
    links.new(mix.outputs[2], nodes["Principled BSDF"].inputs["Base Color"])
    return mat


def still(arm, side):
    """Forget what a shared clip does with one arm (before keying what it does instead)."""
    act = arm.animation_data.action
    for c in list(act.fcurves):
        if any(f'"{b}.{side}"' in c.data_path for b in ("shoulder", "upper_arm", "forearm", "hand")):
            act.fcurves.remove(c)


def widths(rows):
    """How wide the row of each grid_mesh vertex is: `wide` for paint_at."""
    G = np.asarray(rows, dtype=float)
    return np.repeat(np.linalg.norm(np.diff(G, axis=1), axis=2).sum(1), G.shape[1])


def paint_at(obj, uv, wide=None):
    """Where on the picture each vertex lies (u right, v up, 0..1); see painted(). wide: for a grid that narrows, the width of the vertex's row;
    without it the two triangles of a tapering quad squeeze the picture differently, and lines down it come out as zigzags."""
    a = obj.data.attributes.get("paint") or obj.data.attributes.new("paint", "FLOAT_VECTOR", "POINT")
    v = np.zeros((len(obj.data.vertices), 3), dtype=np.float32)
    v[:, :2] = uv
    if wide is not None:                                 # u times the width, and the width: both run evenly over the quad, and so does their quotient
        w = np.asarray(wide, float)
        v[:, 2] = np.maximum(w / w.max(), 1e-3)
        v[:, 0] *= v[:, 2]
    a.data.foreach_set("vector", v.ravel())
    return obj


def painted(mats, sheet, strength=1.0):
    """Lay an ink_brush.Sheet over materials, by the `paint` attribute (0, 0: no picture there, so keep that corner empty)."""
    import bpy
    h, w = sheet.a.shape
    px = np.concatenate([sheet.rgb, sheet.a[..., None]], axis=2)[::-1].astype(np.float32)
    px[:3, :3] = 0
    img = bpy.data.images.new("ink_painting", w, h, alpha=True, float_buffer=True)
    img.colorspace_settings.name, img.alpha_mode = "Non-Color", "CHANNEL_PACKED"
    img.pixels.foreach_set(px.ravel())
    img.pack()
    for mat in mats:
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        ch = bc.CHANNELS[mat.name]
        at = nodes.new("ShaderNodeAttribute")
        at.attribute_name = "paint"
        tex = nodes.new("ShaderNodeTexImage")
        tex.image, tex.extension, tex.interpolation = img, "CLIP", "Cubic"
        sep, com = nodes.new("ShaderNodeSeparateXYZ"), nodes.new("ShaderNodeCombineXYZ")
        links.new(at.outputs["Vector"], sep.inputs[0])
        none, wide, u = (nodes.new("ShaderNodeMath") for _ in range(3))                         # u = x / (z or 1), see paint_at
        none.operation, wide.operation, u.operation = "LESS_THAN", "ADD", "DIVIDE"
        none.inputs[1].default_value = 1e-6
        links.new(sep.outputs[2], none.inputs[0])
        links.new(sep.outputs[2], wide.inputs[0])
        links.new(none.outputs[0], wide.inputs[1])
        links.new(sep.outputs[0], u.inputs[0])
        links.new(wide.outputs[0], u.inputs[1])
        links.new(u.outputs[0], com.inputs[0])
        links.new(sep.outputs[1], com.inputs[1])
        links.new(com.outputs[0], tex.inputs["Vector"])
        # what is painted counts as much as it covers already (Sheet.lay), so it is added to what shows through; mixed in by its cover once more, every
        # soft edge and every thin wash would come out dirty
        through = nodes.new("ShaderNodeMath")
        through.operation, through.inputs[1].default_value, through.inputs[2].default_value = "MULTIPLY_ADD", -strength, 1.0
        links.new(tex.outputs["Alpha"], through.inputs[0])
        under, over, both = (nodes.new("ShaderNodeVectorMath") for _ in range(3))
        under.operation, over.operation, both.operation = "SCALE", "SCALE", "ADD"
        links.new(ch["color"], under.inputs[0])
        links.new(through.outputs[0], under.inputs["Scale"])
        links.new(tex.outputs["Color"], over.inputs[0])
        over.inputs["Scale"].default_value = strength
        links.new(under.outputs[0], both.inputs[0])
        links.new(over.outputs[0], both.inputs[1])
        ch["color"] = both.outputs[0]
        links.new(both.outputs[0], nodes["Principled BSDF"].inputs["Base Color"])
