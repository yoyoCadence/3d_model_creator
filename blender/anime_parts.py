"""Body, face and hair for the cel-shaded heroes (build_anime.py), shaped with distance fields (sdf.py).

- AnimeHead: a stylised head (large flat eye area, small nose, a chin that runs back into a real jaw line) in one surface
  with the neck and the collarbones; `eyes()` lays painted eyes and brush-stroke lashes on it, `face_sheet()` paints blush,
  nose, lids and mouth
- Figure: a whole body as one field with smooth weights for the shared rig, so that tops, tights and boots are shells
  grown from it and move together
- lock(): a clump of hair with its own strand picture (root shade, streaks, lighter tip, a ring of light)
- open_hand(), aim(): a relaxed hand; two-bone IK for the clips
"""
from __future__ import annotations

import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image, ImageDraw, ImageFilter

import build_character as bc
import ink_parts as ip
import sdf
from sdf import V, blend, carve, cone, egg, grow, mirrored, step, tube


# ---- pictures (linear colour, coverage) ----------------------------------------------------------------------------------------
def lin(h):
    return np.array(bc.hex_rgb(h))


class Picture:
    """A picture for ink_parts.painted(): .rgb (linear) and .a; v runs upward when drawn with fractions."""

    def __init__(self, w, h, colour=None):
        self.w, self.h = w, h
        self.rgb = np.zeros((h, w, 3)) + (0 if colour is None else lin(colour))
        self.a = np.zeros((h, w)) + (0.0 if colour is None else 1.0)

    def lay(self, mask, colour):
        m = np.clip(mask, 0, 1)
        self.rgb = self.rgb * (1 - m[..., None]) + (lin(colour) if isinstance(colour, str) else np.asarray(colour)) * m[..., None]
        self.a = self.a + m * (1 - self.a)

    def grid(self):
        """u (right) and v (up) of every pixel, 0..1."""
        return np.meshgrid((np.arange(self.w) + 0.5) / self.w, 1 - (np.arange(self.h) + 0.5) / self.h)

    def draw(self, fn, colour, blur=0.0, k=3):
        """fn(draw, X, Y): shapes with Pillow on a k-times canvas; X, Y turn fractions (v up) into its pixels."""
        im = Image.new("L", (self.w * k, self.h * k))
        fn(ImageDraw.Draw(im), lambda u: u * self.w * k, lambda v: (1 - v) * self.h * k)
        im = im.resize((self.w, self.h), Image.BOX)
        if blur:
            im = im.filter(ImageFilter.GaussianBlur(blur))
        self.lay(np.asarray(im) / 255.0, colour)


def mixc(a, b, t):
    return a + (b - a) * np.clip(t, 0, 1)[..., None]


# ---- head -------------------------------------------------------------------------------------------------------------------------
class AnimeHead(ip.Head):
    """h: chin to crown, everything in fractions of it from the centre c. m: 0 for her, 1 for him (longer, stronger jaw)."""

    def __init__(self, c, h, neck_base, neck_r, m=0.0, chest=None):
        self.c, self.h, self.fem = V(c), h, 1 - m
        s = lambda *p: tuple(self.c + np.array(p) * h)       # noqa: E731
        r = lambda x: x * h                                  # noqa: E731
        skull = blend(r(0.10),
                      egg(s(0, 0.075, 0.125), (r(0.352), r(0.415), r(0.375))),
                      egg(s(0, -0.120, 0.100), (r(0.305), r(0.265), r(0.330))))
        jaw = blend(r(0.09),
                    egg(s(0, -0.120, -0.120), (r(0.292), r(0.245), r(0.230))),                       # the cheeks, round and high
                    mirrored(egg(s(0.125, -0.180, -0.180), (r(0.155), r(0.145), r(0.165)))),
                    mirrored(egg(s(0.098, -0.185, -0.268), (r(0.124), r(0.125), r(0.125)))),
                    mirrored(cone(s(0.196 + 0.012 * m, 0.035, -0.225 - 0.03 * m), s(0.034 + 0.016 * m, -0.258, -0.375 - 0.030 * m), r(0.080), r(0.050 + 0.010 * m))),
                    egg(s(0, -0.205, -0.275), (r(0.150 + 0.012 * m), r(0.125), r(0.135))),
                    egg(s(0, -0.272, -0.378 - 0.030 * m), (r(0.060 + 0.022 * m), r(0.056), r(0.056))))
        f = blend(r(0.12), skull, jaw)
        # the eyes lie in a shallow hollow under the brow; a flat front there keeps them from sliding round the cheek
        f = carve(f, mirrored(egg(s(0.150, -0.455, -0.045), (r(0.150), r(0.082), r(0.095)), rot=(0, 0, 0.26))), r(0.12))
        nose = blend(r(0.02), tube([(*s(0, -0.350, -0.030), r(0.010)), (*s(0, -0.385, -0.150), r(0.012)), (*s(0, -0.415, -0.215), r(0.013))]),
                     egg(s(0, -0.380, -0.230), (r(0.026), r(0.030), r(0.014))))
        f = blend(r(0.055), f, nose)
        lip = blend(r(0.02), mirrored(cone(s(0, -0.352, -0.302), s(0.036, -0.338, -0.306), r(0.012), r(0.006))),
                    mirrored(cone(s(0, -0.346, -0.331), s(0.026, -0.334, -0.326), r(0.014), r(0.006))))
        f = blend(r(0.045), f, lip)
        nb = V(neck_base)
        top = V(s(0, 0.105, -0.20))
        neck = tube([(*top, neck_r * 1.05), (*(top * 0.45 + nb * 0.55), neck_r * 0.97), (*nb, neck_r * 1.14)])
        self.face = f
        f = blend(r(0.07), f, neck)
        if chest is not None:
            f = blend(r(0.16), f, chest)
        self.field = f
        self.neck_base, self.neck_top, self.neck_r = nb, top, neck_r

    def flat(self, P):
        """(x, z) of points as fractions of h, seen from the front."""
        P = np.asarray(P)
        return (P[:, 0] - self.c[0]) / self.h, (P[:, 2] - self.c[2]) / self.h


FACE_SPAN = 0.42         # half the width of the face picture, in fractions of h; its middle lies at z = -0.10


def face_uv(head, obj):
    """Lay the front of a head mesh on the face picture (the back takes the empty corner)."""
    P = sdf.points(obj)
    x, z = head.flat(P)
    u, v = 0.5 + x / (2 * FACE_SPAN), 0.5 + (z + 0.10) / (2 * FACE_SPAN)
    off = (P[:, 1] > head.c[1] - 0.02 * head.h) | (u < 0.01) | (u > 0.99) | (v < 0.01) | (v > 0.99)
    ip.paint_at(obj, np.where(off[:, None], 0, np.stack([u, v], axis=1)))
    return obj


def face_sheet(L, n=1024):
    """Blush, the shade of the lids and under the lip, the tip of the nose. L: the look (see eyes()) with colours."""
    p = Picture(n, n)
    U, W = p.grid()
    x, z = (U - 0.5) * 2 * FACE_SPAN, (W - 0.5) * 2 * FACE_SPAN - 0.10
    ax = np.abs(x)
    p.lay(0.62 * L.get("blush_k", 1) * np.exp(-(((ax - 0.205) / 0.075) ** 2 + ((z + 0.205) / 0.045) ** 2) ** 1.0), L["blush"])
    for k in (-1, 0, 1):                                    # three short hatches: the drawn blush of the genre
        d = np.abs((ax - 0.205 - 0.028 * k) - 0.35 * (z + 0.205))
        p.lay(0.42 * L.get("blush_k", 1) * np.clip(1.6 - d / 0.0028, 0, 1) * np.clip(4 - np.abs(z + 0.205) / 0.0055, 0, 1), L["hatch"])
    p.lay(0.55 * np.exp(-((ax - L["x"]) / (0.95 * L["w"])) ** 4 - ((z - L["z"] - 0.95 * L["up"]) / 0.028) ** 2), L["lid"])         # upper lid
    p.lay(0.50 * np.exp(-(x / 0.014) ** 2 - ((z + 0.228) / 0.008) ** 2), L["nose"])                                              # under the nose
    p.lay(0.55 * np.exp(-(x / 0.004) ** 2) * np.exp(-((z + 0.205) / 0.010) ** 2), "#FFFFFF")                                    # and the light on it
    p.lay(0.45 * np.exp(-(x / 0.030) ** 2 - ((z + 0.353) / 0.007) ** 2), L["nose"])                                              # under the lower lip
    return p


EYE_HALF = 0.165         # half of the square each painted eye covers, fractions of h


def paint_eye(p, x0, sx, L):
    """One eye on the picture, in the square starting at pixel column x0: white, iris, pupil, lights, the shade of the lashes."""
    n = p.h
    s = (np.arange(n) + 0.5) / n
    X, Z = np.meshgrid((s - 0.5) * 2 * EYE_HALF, (0.5 - s) * 2 * EYE_HALF)      # from the iris's centre, x to the viewer's right
    a = 2 * EYE_HALF / n
    r = L["iris"]
    rx, rz = 0.93 * r, 1.12 * r
    nx, nz = X / rx, Z / rz
    rho, th = np.hypot(nx, nz), np.arctan2(nz, nx)
    aa = a / r
    cover = lambda d: np.clip(0.5 - d / aa, 0, 1)            # d < 0 inside, in iris units   # noqa: E731
    img = np.zeros((n, n, 3)) + lin("#FBFAFF")
    lay = lambda m, c: img.__setitem__(slice(None), img * (1 - np.clip(m, 0, 1)[..., None]) + (lin(c) if isinstance(c, str) else c) * np.clip(m, 0, 1)[..., None])   # noqa: E731
    top = L["up"] - (0.10 * L["up"])                         # the lid's height above the iris's centre
    lid = np.clip((Z - (top - 0.050) + 0.10 * np.abs(X)) / 0.012, 0, 1)
    lay(0.85 * lid, L["white_shade"])
    # iris: dark above, light below, drawn in bands, with a rim
    g = np.clip(0.5 - nz * 0.5, 0, 1)
    c0, c1, c2 = lin(L["iris_dark"]), lin(L["iris_mid"]), lin(L["iris_light"])
    body = np.where((g < 0.55)[..., None], mixc(c0, c1, step(g, 0.10, 0.55)), mixc(c1, c2, step(g, 0.55, 0.92)))
    lay(cover(rho - 1.0), body)
    rays = 0.5 + 0.5 * np.sin(th * 26 + 1.7 * np.sin(th * 7))
    lay(0.30 * rays * step(rho, 0.42, 0.75) * cover(rho - 0.93) * step(-nz, -0.25, 0.35), c2)
    lay(0.9 * cover(np.abs(rho - 0.945) - 0.065) , c0 * 0.8)                                    # rim
    lay(0.75 * cover(np.hypot(nx / 0.66, (nz + 0.52) / 0.34) - 1.0) * step(-nz, 0.20, 0.55), L["glow"])        # the lit lower half
    lay(cover(np.hypot(nx / 0.36, nz / 0.44) - 1.0), L["pupil"])
    lay(0.55 * cover(np.abs(np.hypot(nx / 0.36, nz / 0.44) - 1.12) - 0.10) * step(-nz, 0.0, 0.3), L["glow"])
    lay(0.55 * step(nz, 0.15, 0.80) * cover(rho - 1.0), lin(L["pupil"]))                         # shade of the upper lid on it
    if not L.get("lights", True):
        p.rgb[:, x0:x0 + n], p.a[:, x0:x0 + n] = img, 1.0
        return
    # lights: a large one up to the viewer's left, a small one opposite; the same side in both eyes
    lay(cover((np.hypot((nx + 0.36) / 0.30, (nz - 0.44) / 0.27) - 1.0) * 0.3), "#FFFFFF")
    lay(cover((np.hypot((nx - 0.40) / 0.13, (nz + 0.42) / 0.13) - 1.0) * 0.13), "#FFFFFF")
    lay(0.8 * cover((np.hypot((nx + 0.02) / 0.085, (nz - 0.62) / 0.085) - 1.0) * 0.085), "#FFFFFF")
    p.rgb[:, x0:x0 + n], p.a[:, x0:x0 + n] = img, 1.0


def eyes(head, M, L):
    """Large painted eyes. L: x, z, w, up, low, tilt, gaze, iris (radius), lash, wing, brow, brow_w ... Returns [(object, bone)]."""
    out = []
    for sx, side in ((-1, "R"), (1, "L")):
        cx, cz, w = L["x"], L["z"], L["w"]
        inner, outer = (cx - w, cz - 0.022), (cx + w, cz + L["tilt"])
        up = ip.line([inner, (cx - 0.80 * w, cz + 0.52 * L["up"]), (cx - 0.38 * w, cz + 0.93 * L["up"]), (cx + 0.12 * w, cz + 1.0 * L["up"]), (cx + 0.62 * w, cz + 0.80 * L["up"] + 0.15 * L["tilt"]),
                      (cx + 0.90 * w, cz + 0.42 * L["up"] + 0.5 * L["tilt"]), outer])
        lo = ip.line([inner, (cx - 0.72 * w, cz - 0.70 * L["low"]), (cx - 0.25 * w, cz - 0.98 * L["low"]), (cx + 0.25 * w, cz - 1.0 * L["low"]), (cx + 0.70 * w, cz - 0.70 * L["low"] + 0.2 * L["tilt"]),
                      (cx + 0.93 * w, cz - 0.20 * L["low"] + 0.6 * L["tilt"]), outer])
        zc = head.c[2] + (cz - 0.55 * L["low"]) * head.h                           # the eye shuts on its lower half
        mir = lambda f: (lambda u: (sx * f(u)[0], f(u)[1]))                        # noqa: E731
        tag = lambda o: (bc.tag_blink(o, side, zc), "head")                        # noqa: E731
        o = ip.decal(f"eye{sx}", head, mir(up), mir(lo), M["eye"], off=0.0007, n=24, m=8)
        o["texel"] = L.get("texel", 5.0)
        x, z = head.flat(sdf.points(o))
        ix, iz = sx * (cx + L["gaze"]), cz + 0.10 * L["up"]
        u, v = 0.5 + (x - ix) / (2 * EYE_HALF), 0.5 + (z - iz) / (2 * EYE_HALF)
        ip.paint_at(o, np.stack([(u + (1 if sx > 0 else 0)) / 2, v], axis=1))
        out.append(tag(o))
        k = L["lash"]
        lash = [up(u) for u in (0.0, 0.10, 0.25, 0.42, 0.60, 0.78, 0.92, 1.0)]
        lash = [(lash[0][0] - 0.004, lash[0][1] - 0.006)] + [(x, z + 0.30 * k) for x, z in lash[1:]] + [(outer[0] + L["wing"], outer[1] + 0.35 * L["wing"])]
        o = ip.stroke(f"lash{sx}", head, [(sx * x, z) for x, z in lash], [0.12 * k, 0.55 * k, 0.85 * k, 1.0 * k, 1.05 * k, 1.2 * k, 1.35 * k, 1.1 * k, 0.04 * k], M["lash"], off=0.0018, n=28)
        out.append(tag(o))
        for (u0, dx, dz, wd) in ((0.93, 0.030, 0.030, 0.55), (0.985, 0.040, 0.006, 0.50))[:L.get("spikes", 2)]:       # two spikes at the outer corner
            q = up(u0)
            out.append(tag(ip.stroke(f"spike{sx}{u0}", head, [(sx * q[0], q[1] + 0.2 * k), (sx * (q[0] + 0.6 * dx), q[1] + 0.2 * k + 0.45 * dz), (sx * (q[0] + dx), q[1] + 0.2 * k + dz)],
                                     [0.95 * k, wd * k, 0.02 * k], M["lash"], off=0.0017, n=8)))
        out.append(tag(ip.stroke(f"lowlash{sx}", head, [(sx * x, z - 0.002) for x, z in (lo(u) for u in (0.42, 0.58, 0.74, 0.88, 1.0))], [0.001, 0.006, 0.010, 0.012, 0.006], M["lash_soft"], off=0.0012)))
        out.append((ip.stroke(f"crease{sx}", head, [(sx * x, z + 0.030 + 0.8 * k) for x, z in (up(u) for u in (0.22, 0.42, 0.62, 0.84))], [0.001, 0.0065, 0.0075, 0.001], M["crease"], off=0.0008), "head"))
        out.append((ip.stroke(f"brow{sx}", head, [(sx * x, z) for x, z in L["brow"]], L["brow_w"], M["brow"], off=0.0010), "head"))
    return out


def mouth(head, M, w=0.048, z=-0.316, smile=0.012):
    """A small smiling mouth: the line, a touch thicker in the middle, and a breath of colour on the lower lip."""
    return [(ip.stroke("mouth", head, [(-w, z + smile), (-0.55 * w, z + 0.18 * smile), (0, z), (0.55 * w, z + 0.18 * smile), (w, z + smile)], [0.002, 0.007, 0.0085, 0.007, 0.002], M["mouth"], off=0.0010), "head"),
            (ip.stroke("lip", head, [(-0.42 * w, z - 0.016), (0, z - 0.020), (0.42 * w, z - 0.016)], [0.001, 0.009, 0.001], M["lip"], off=0.0007, n=10), "head")]


def ear(head, sx, mat):
    h, c = head.h, Vector(head.c)
    s = lambda x, y, z: c + Vector((x * sx, y, z)) * h                              # noqa: E731
    f = blend(0.02 * h, egg(s(0.335, 0.075, -0.075), (0.026 * h, 0.066 * h, 0.105 * h), rot=(-0.18, 0, 0.30 * sx)), egg(s(0.318, 0.05, -0.155), (0.022 * h, 0.036 * h, 0.040 * h)))
    f = carve(f, egg(s(0.366, 0.055, -0.070), (0.020 * h, 0.038 * h, 0.066 * h), rot=(-0.18, 0, 0.30 * sx)), 0.02 * h)
    q = s(0.335, 0.06, -0.09)
    return (sdf.mesh(f"ear{sx}", f, q - Vector((1, 1, 1)) * 0.16 * h, q + Vector((1, 1, 1)) * 0.16 * h, 0.014 * h, mat, rounds=6, tris=300), "head")


# ---- hair -------------------------------------------------------------------------------------------------------------------------
STRANDS = 4              # kinds of lock painted side by side on the strand picture
RING_V = 0.66            # where along a lock (1 root .. 0 tip) the ring of light lies on the picture


def strand_sheet(dark, light, tip, ring=None, seed=5, w=1024, h=1024):
    """Locks of hair to lay on lock(): fine dark and light streaks, the edges in shade, a tip in another tone, a ring of light."""
    p, rng = Picture(w, h), np.random.default_rng(seed)
    U, W = p.grid()
    k = np.floor(U * STRANDS)
    x = (U * STRANDS - k) * 2 - 1                            # -1 .. 1 across one lock
    fan = x / np.maximum(0.25, np.interp(W, [0, 0.5, 1], [0.30, 1.0, 0.75]))                      # the streaks run together at the tip
    jag = np.zeros_like(x)
    for f in (7, 13, 23):
        jag += np.sin(fan * f + rng.uniform(0, 6, STRANDS)[k.astype(int)]) / 3
    p.lay(0.95 * step(1 - W + 0.10 * jag, 0.60, 0.93), tip)
    p.lay(0.55 * step(W + 0.04 * jag, 0.86, 1.0), dark)
    p.lay(0.60 * np.clip((np.abs(x) - 0.80) / 0.10, 0, 1) * step(W, 0.06, 0.22), dark)
    for i in range(STRANDS):                                 # streaks
        for _ in range(9):
            c, wd = rng.uniform(-0.78, 0.78), rng.uniform(0.018, 0.040)
            a, b = sorted(rng.uniform(0.0, 1.0, 2))
            if b - a < 0.3:
                continue
            m = np.clip(1.5 - np.abs(fan - c - 0.05 * np.sin(W * 5 + i)) / wd, 0, 1) * step(W, a, a + 0.12) * (1 - step(W, b - 0.12, b)) * (k == i)
            p.lay(0.55 * m, dark if rng.random() < 0.65 else light)
    if ring:
        tooth = RING_V + 0.030 * jag
        half = 0.030 + 0.022 * np.sin(fan * 17 + rng.uniform(0, 6, STRANDS)[k.astype(int)])
        band = np.clip(1 - (np.abs(W - tooth) - half) / 0.008, 0, 1) * np.clip((0.86 - np.abs(x)) / 0.12, 0, 1)
        p.lay(0.75 * band, ring)
    p.a[-1, 0] = 0
    return p


def lock(name, P, out, width, thick, mat, kind=0, ring_z=None, across=6, span=(0.60, 0.005)):
    """ink_parts.clump with its strand picture; ring_z: the height at which the ring of light crosses it (None: no ring; it then takes the part
    `span` of the picture, root to tip)."""
    P, out = ip.thin_out(P, out)
    n, m = len(P), ip.fewer(across, 2)
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    arc /= arc[-1]
    hit = np.nonzero((P[:-1, 2] >= ring_z) & (P[1:, 2] < ring_z))[0] if ring_z is not None else []
    if len(hit):
        i = hit[0]
        a = arc[i] + (arc[i + 1] - arc[i]) * (P[i, 2] - ring_z) / max(P[i, 2] - P[i + 1, 2], 1e-9)
        v = np.interp(arc, [0, min(max(a, 0.05), 0.95), 1], [0.995, RING_V, 0.005])
    else:
        v = np.interp(arc, [0, 1], span)                   # below the ring
    was = ip.fewer, ip.thin_out
    ip.fewer, ip.thin_out = (lambda k, least=2: k), (lambda P, *more, least=5: [P, *more] if more else P)
    try:
        obj = ip.clump(name, P, out, width, thick, mat, across=m)
    finally:
        ip.fewer, ip.thin_out = was
    ring_n = len(obj.data.vertices) // n
    j = np.arange(len(obj.data.vertices)) % ring_n
    u = np.where(j <= m, j / m, 1 - (j - m) / (ring_n - m))
    kk = kind % STRANDS
    w = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, np.size(width)), np.ravel(width))
    ip.paint_at(obj, np.stack([(kk + 0.04 + 0.92 * u) / STRANDS, np.repeat(v, ring_n)[: len(u)]], axis=1), np.repeat(w, ring_n)[: len(u)])
    return obj


def sharpen_hair(parts, front=("fringe", "wisp", "side", "cheek"), k=1.6, rest=1.15):
    """More of the texture for hair, most of all for the locks round the face: a strand is a millimetre wide."""
    for o, _ in parts:
        o["texel"] = k if o.name.startswith(front) else rest


# ---- ribbons and pleats ---------------------------------------------------------------------------------------------------------------
def tape(name, P, side, width, mat, thick=0.0025, rim=None, across=4, end=0.0, uv=None, crown=0.0, up=None):
    """A ribbon along P; end > 0: a swallow tail cut that deep, < 0: a point; uv: ((u0, v0), (u1, v1)) on the picture."""
    P, side = ip.thin_out(np.asarray(P, float), np.broadcast_to(np.asarray(side, float), np.shape(P)).copy())
    m = max(2, ip.fewer(across, 2))
    side = side / np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)
    w = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, np.size(width)), np.ravel(width)) if np.size(width) > 1 else np.full(len(P), float(width))
    t = P[-1] - P[-2]
    t /= np.linalg.norm(t)
    rows, pics = [], []
    for i in range(len(P)):
        row = []
        for j in range(m + 1):
            k = 2 * j / m - 1
            q = P[i] + side[i] * w[i] / 2 * k
            if crown:
                q = q + np.asarray(up if np.ndim(up) == 1 else up[i]) * crown * (1 - k * k)
            if i == len(P) - 1 and end:
                q = q + t * (end * abs(k) if end > 0 else -end * (1 - abs(k)))
            row.append(q)
            pics.append((0.5 + 0.5 * k, 1 - i / (len(P) - 1)))
        rows.append(row)
    obj = ip.grid_mesh(name, rows, mat)
    if uv:
        a, b = np.array(uv[0]), np.array(uv[1])
        ip.paint_at(obj, a + np.array(pics) * (b - a), np.repeat(w, m + 1))
    if rim is not None:
        obj.data.materials.append(rim)
    if bc.DETAIL == 1 or end or rim is not None:         # (a coarser model has its laces and bands without a back)
        bc.solidify(obj, thick, rim_mat_offset=1 if rim is not None else None)
        bc.apply_modifiers(obj)
    obj["cloth"] = True
    bc.shade(obj, True, 50)
    return obj


def pleated(name, mat, rim, z_top, r_top, z_ref, r_ref, hem, yscale=0.85, pleats=22, amp=0.012, opening=0.0, flare=0.85, rows=10, under=None, clear=0.005, wall=0.003,
            centre=(0.0, 0.0), spread=None, start=-90.0):
    """A skirt in knife pleats round the hips. hem(d): where it ends, d = degrees from the front (0 .. 180); r_ref: its radius at z_ref;
    opening: half its open angle in front, degrees (spread: the same at the hem); start: where a closed one has its seam. Painted: u round it from the opening, v from hem to top."""
    prof = [(0.0, 0.0), (0.30, 0.45), (0.62, 0.86), (0.84, 1.0), (0.95, 0.25)] if bc.DETAIL > 0.6 else [(0.0, 0.0), (0.45, 0.65), (0.84, 1.0)]
    rows = ip.fewer(rows, 4)
    o0 = math.radians(opening)
    cols = [((i + p) / pleats, d) for i in range(pleats) for p, d in prof] + [(1.0, 0.0)]
    grid, pics = [], []
    for j in range(rows + 1):
        k = j / rows
        o = o0 + (math.radians(spread) - o0) * k ** 1.2 if spread is not None else o0
        row = []
        for u, d in cols:
            a = math.radians(start) + o + (2 * math.pi - 2 * o) * u
            deg = abs(math.degrees(math.atan2(math.cos(a), -math.sin(a))))
            z = z_top + (hem(deg) - z_top) * k
            q = max(0.0, (z_top - z) / (z_top - z_ref))
            r = r_top + (r_ref - r_top) * q ** flare + amp * (d - 0.5) * min(1.0, 0.25 + 1.1 * q)
            row.append((centre[0] + r * math.cos(a), centre[1] + r * math.sin(a) * yscale, z))
            pics.append((u, 1 - k))
        grid.append(row)
    grid = np.array(grid)
    if under is not None:
        for j in range(rows + 1):
            grid[j] = ip.push_out(under, grid[j], clear)
    obj = ip.grid_mesh(name, grid, mat)
    ip.paint_at(obj, np.array(pics) * 0.998 + 0.001, ip.widths(grid))
    c = max(obj.data.polygons, key=lambda f: f.center.y)
    if c.normal.y < 0:
        obj.data.flip_normals()
    obj.data.materials.append(rim)
    bc.solidify(obj, wall, rim_mat_offset=1).offset = -1
    bc.apply_modifiers(obj)
    bc.shade(obj, True, 40)
    obj["cloth"] = True
    return obj


# ---- sheets, turned pieces ---------------------------------------------------------------------------------------------------------------
def lined(obj, wall, inner, rim, plate=False):
    """Give a single sheet a lining in another colour and a trim along its edges. plate: armour, whose lining a coarser model can do without."""
    obj.data.materials.append(inner)
    obj.data.materials.append(rim)
    m = bc.solidify(obj, wall, rim_mat_offset=2)
    m.material_offset, m.offset = 1, -1
    n = len(obj.data.vertices)
    bc.apply_modifiers(obj)
    obj["wall"], obj["cloth"] = n, True
    bc.shade(obj, True, 50)
    if plate:
        if bc.DETAIL < 1:                                    # (it would come through the face once that has few vertices)
            unline(obj, n)
        del obj["wall"], obj["cloth"]
    return obj


def facing(obj, centre):
    """Turn a sheet so that its faces look away from a point (or from an axis: give (x, y))."""
    c = np.array(centre)
    s = 0.0
    for f in obj.data.polygons:
        s += float(np.array(f.normal)[: len(c)] @ (np.array(f.center)[: len(c)] - c)) * f.area
    if s < 0:
        obj.data.flip_normals()
    return obj


def lathe(name, prof, at, mat, n=None):
    """A turned piece round the shaft: [(z, radius), ...]."""
    n = n or ip.fewer(16, 8)
    rows = [[(at.x + r * math.cos(2 * math.pi * i / n), at.y + r * math.sin(2 * math.pi * i / n), at.z + z) for i in range(n)] for z, r in prof]
    o = facing(ip.grid_mesh(name, rows, mat, closed=True), (at.x, at.y))
    bc.shade(o, True, 40)
    return o


# ---- the body -----------------------------------------------------------------------------------------------------------------------
class Figure:
    """A body as fields (torso, one arm and one leg a side) and the weights of whatever lies on it, for the shared rig J."""

    def __init__(self, J, torso, arm, leg, k=0.035):
        """arm(s, sx), leg(s, sx) -> field of that limb."""
        self.J, self.torso = J, torso
        self.arms = {s: arm(s, sx) for s, sx in (("L", 1), ("R", -1))}
        self.legs = {s: leg(s, sx) for s, sx in (("L", 1), ("R", -1))}
        self.lower = blend(k, torso, *self.legs.values())
        self.field = blend(k, torso, *self.arms.values(), *self.legs.values())

    def weights(self, P, hand=True):
        J, z = self.J, P[:, 2]
        hs, sc = step(z, J["spine"][2] - 0.055, J["spine"][2] + 0.055), step(z, J["chest"][2] - 0.055, J["chest"][2] + 0.055)
        W = {"hips": 1 - hs, "spine": hs * (1 - sc), "chest": sc}
        for s, sx in (("L", 1), ("R", -1)):
            sh, el, wr = (np.array(J[f"{j}.{s}"]) for j in ("shoulder", "elbow", "wrist"))
            ua, fa = el - sh, wr - el
            fd = fa / np.linalg.norm(fa)
            t = (P - sh) @ ua / (ua @ ua)
            on = step(self.torso(P) - self.arms[s](P), -0.022, 0.030) * (P[:, 0] * sx > 0.0)
            w = np.maximum(step(t, -0.18, 0.36), step((P - el) @ fd, -0.02, 0.02)) * on
            shoulder = step(t, -0.75, -0.05) * on * (1 - w) * 0.6
            bis = fd + ua / np.linalg.norm(ua)
            fore = step((P - el) @ bis / np.linalg.norm(bis), -0.032, 0.032) * w
            end = step((P - wr) @ fd, -0.014, 0.014) * fore if hand else 0 * fore
            for k in W:
                W[k] = W[k] * (1 - w - shoulder)
            W[f"shoulder.{s}"], W[f"upper_arm.{s}"], W[f"forearm.{s}"], W[f"hand.{s}"] = shoulder, w - fore, fore - end, end
        off = 1 - sum(W[f"{b}.{s}"] for b in ("shoulder", "upper_arm", "forearm", "hand") for s in "LR")
        for s, sx in (("L", 1), ("R", -1)):
            hip, kn, an = (np.array(J[f"{j}.{s}"]) for j in ("hip", "knee", "ankle"))
            side = step(P[:, 0] * sx, -0.014, 0.014)
            leg = step(-z, -(hip[2] + 0.045), -(hip[2] - 0.095)) * side * np.clip(off, 0, 1)
            up, lo = (kn - hip) / np.linalg.norm(kn - hip), (an - kn) / np.linalg.norm(an - kn)
            bis = up + lo
            shin = step((P - kn) @ bis / np.linalg.norm(bis), -0.045, 0.045) * leg
            foot = step((P - an) @ lo, -0.022, 0.030) * shin
            for k in ("hips", "spine", "chest"):
                W[k] = W[k] * (1 - leg)
            W[f"thigh.{s}"], W[f"shin.{s}"], W[f"foot.{s}"] = leg - shin, shin - foot, foot
        return W

    def shell(self, name, field, box, mat, keep=None, step_mm=5.0, tris=None, wall=0.0, rim=None, rounds=4, hand=True):
        """A piece of clothing (or skin) as the surface of `field`, skinned. wall: a thickness for one with open edges."""
        if tris and bc.DETAIL < 1:                       # (levels of detail: clothes give up more than faces and hands)
            tris = int(tris * (0.72 if bc.DETAIL > 0.3 else 0.66))
        obj = sdf.mesh(name, field, *box, step_mm / 1000, mat, keep=keep, tris=tris, rounds=rounds)
        edge = near_edge(obj, 2) if wall and bc.DETAIL == 1 else None
        if wall:
            if rim is not None:
                obj.data.materials.append(rim)
            bc.solidify(obj, wall, rim_mat_offset=1 if rim is not None else None).offset = -1
            n = len(obj.data.vertices)
            bc.apply_modifiers(obj)
            obj["wall"] = n
            bc.shade(obj, True, 60)
        self.skin(obj, hand)
        if wall:
            unline(obj, n, edge)
            del obj["wall"]
        return obj

    def skin(self, obj, hand=True):
        sdf.skin(obj, self.weights(ip.skin_points(obj), hand))
        return obj


def unline(obj, n, edge=None):
    """Nobody sees the lining behind the first rings along the edges. n: vertices of the outer face; edge: which of them keep theirs (near_edge; None: none do)."""
    bm = bmesh.new(); bm.from_mesh(obj.data); bm.verts.ensure_lookup_table()
    gone = [f for f in bm.faces if all(v.index >= n and (edge is None or not edge[v.index - n]) for v in f.verts)]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    bm.to_mesh(obj.data); bm.free()


def near_edge(obj, rings):
    """Which vertices lie within so many rings of an open edge."""
    bm = bmesh.new(); bm.from_mesh(obj.data); bm.verts.ensure_lookup_table()
    ok = {v for v in bm.verts if v.is_boundary}
    for _ in range(rings):
        ok |= {e.other_vert(v) for v in list(ok) for e in v.link_edges}
    out = np.zeros(len(bm.verts), bool)
    out[[v.index for v in ok]] = True
    bm.free()
    return out


def ring_path(field, axis_z, tilt=lambda a: 0.0, centre=(0.0, 0.0), n=72, start=-math.pi / 2, reach=0.4):
    """Points round the body at a height, where rays from outside meet `field`; tilt(a): what is added to the height at angle a."""
    a = start + np.linspace(0, 2 * math.pi, n + 1)
    z = axis_z + np.array([tilt(x) for x in a])
    out = []
    for x, h in zip(a, z):
        d = np.array([math.cos(x), math.sin(x), 0.0])
        out.append(sdf.cast(field, [np.array([*centre, h]) + d * reach], -d, reach=reach)[0][0])
    return np.array(out)


def beside(field, path, off):
    """A path running `off` to one side of another on the surface (the piping along a strap)."""
    P = sdf.snap(field, path, 0.0, steps=8)
    side = np.cross(np.gradient(P, axis=0), sdf.normals(field, P))
    return P + off * side / np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9)


def round_limb(field, a, b, t, n=36, out=0.12):
    """A closed loop round a limb running a -> b, at fraction t."""
    a, b = V(a), V(b)
    d = (b - a) / np.linalg.norm(b - a)
    x = np.cross(d, (0, 1, 0.01))
    x /= np.linalg.norm(x)
    y = np.cross(d, x)
    c = a + (b - a) * t
    return np.array([sdf.cast(field, [c + out * (x * math.cos(g) + y * math.sin(g))], -(x * math.cos(g) + y * math.sin(g)), reach=out)[0][0] for g in np.linspace(0, 2 * math.pi, n + 1)])


# ---- hands ---------------------------------------------------------------------------------------------------------------------------
def open_hand(name, wrist, d, thumb, palm, mat, k=1.0, curl=1.0, step_mm=3.0, tris=1500):
    """A relaxed open hand from the wrist along d; thumb: the way to the thumb's side, palm: the way the palm faces."""
    w, d = V(wrist), V(d) / np.linalg.norm(V(d))
    l = V(thumb) - d * (V(thumb) @ d)
    l /= np.linalg.norm(l)
    n = V(palm) - d * (V(palm) @ d) - l * (V(palm) @ l)
    n /= np.linalg.norm(n)
    p = lambda along, across, down: w + (d * along + l * across + n * down) * k       # noqa: E731
    fingers = []
    for i, (long, r) in enumerate(((0.96, 0.0074), (1.06, 0.0076), (1.0, 0.0073), (0.80, 0.0064))):
        across = (1.5 - i) * 0.0125
        q, g, path = p(0.052 - 0.0022 * abs(i - 1.2), across, -0.001), 0.10 + 0.07 * i * curl, []
        path.append((*q, r * k * 1.04))
        for seg, bend, th in ((0.0225, 0.20, 1.0), (0.0165, 0.34, 0.92), (0.0125, 0.26, 0.74)):
            g += bend * curl
            q = q + (d * math.cos(g) + n * math.sin(g) + l * (0.05 * (1.5 - i))) * seg * long * k
            path.append((*q, r * th * k))
        fingers.append(tube(path))
    body = blend(0.010 * k, cone(w - d * 0.028 * k, p(0.006, 0, 0), 0.0195 * k, 0.0185 * k), cone(p(0.012, 0.010, 0), p(0.050, 0.0165, -0.001), 0.0120 * k, 0.0088 * k),
                 cone(p(0.012, 0, 0.001), p(0.050, 0.002, -0.001), 0.0130 * k, 0.0092 * k), cone(p(0.012, -0.010, 0), p(0.046, -0.0165, 0), 0.0115 * k, 0.0082 * k))
    thumb_ = tube([(*p(0.010, 0.014, 0.003), 0.0118 * k), (*p(0.030, 0.026, 0.008), 0.0098 * k), (*p(0.047, 0.032, 0.013), 0.0080 * k), (*p(0.062, 0.032, 0.017), 0.0062 * k)])
    palm_ = blend(0.012 * k, body, thumb_)
    f = lambda P: sdf.smin(palm_(P), np.min([g(P) for g in fingers], axis=0), 0.007 * k)       # noqa: E731
    lo, hi = np.minimum(w, w + d * 0.12 * k) - 0.05 * k, np.maximum(w, w + d * 0.12 * k) + 0.05 * k
    return sdf.mesh(name, f, lo, hi, step_mm / 1000, mat, tris=tris, rounds=3)


# ---- posing (for the clips) ----------------------------------------------------------------------------------------------------------
def _key(pb, frame, q):
    act = pb.id_data.animation_data.action
    key = (act.name if act else "", pb.name)
    prev = bc._last_quat.get(key)
    if prev is not None and prev.dot(q) < 0:
        q.negate()
    bc._last_quat[key] = q.copy()
    pb.rotation_mode, pb.rotation_quaternion = "QUATERNION", q
    pb.keyframe_insert("rotation_quaternion", frame=frame)


def turn(arm, bone, frame, R):
    """Key a bone so that it stands turned by R (3x3, world axes) from how it rests, whatever its parents do."""
    import bpy
    bpy.context.scene.frame_set(frame)                       # (its parents are already keyed there)
    pb = arm.pose.bones[bone]
    want = R @ pb.bone.matrix_local.to_3x3()
    base = pb.bone.matrix_local.to_3x3()
    if pb.parent:
        base = pb.parent.matrix.to_3x3() @ (pb.parent.bone.matrix_local.to_3x3().inverted() @ base)
    _key(pb, frame, (base.inverted() @ want).to_quaternion())


def on(arm, bone, frame, p):
    """Where a point of the rest pose is once `bone` has moved it."""
    import bpy
    bpy.context.scene.frame_set(frame)
    return arm.pose.bones[bone].matrix @ (arm.data.bones[bone].matrix_local.inverted() @ Vector(p))


def frame_of(a, b):
    """Rotation whose first column is a and whose second is b made square to it."""
    a, b = Vector(a).normalized(), Vector(b)
    b = (b - a * a.dot(b)).normalized()
    return Matrix((a, b, a.cross(b))).transposed()


def reach(arm, side, frame, target, tip, pole):
    """Two-bone IK: the point `tip` (rest pose, world) of the forearm, or of the hand on it, comes to `target`; the elbow toward `pole`."""
    import bpy
    bpy.context.scene.frame_set(frame)
    P, B = arm.pose.bones, arm.data.bones
    up, fo = f"upper_arm.{side}", f"forearm.{side}"
    S, target = P[up].head.copy(), Vector(target)
    el0, tip = B[fo].head_local, Vector(tip)
    l1, l2 = (el0 - B[up].head_local).length, (tip - el0).length
    v = target - S
    d = min(v.length, 0.999 * (l1 + l2))
    v.normalize()
    pole = Vector(pole) - v * v.dot(Vector(pole))
    pole.normalize()
    x = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    E = S + v * x + pole * math.sqrt(max(l1 * l1 - x * x, 0.0))
    T = S + v * d

    def frame3(a, b):                                        # an orthonormal frame from the bone's way and the elbow's side
        a, b = a.normalized(), b - a.normalized() * b.dot(a.normalized())
        b.normalize()
        return Matrix((a, b, a.cross(b))).transposed()
    a0, f0 = el0 - B[up].head_local, tip - el0
    bend0 = (a0.normalized() - f0.normalized())              # the elbow's side in the rest pose
    turn(arm, up, frame, frame3(E - S, pole) @ frame3(a0, bend0).inverted())
    turn(arm, fo, frame, frame3(T - E, pole) @ frame3(f0, bend0).inverted())
    return T


def take(arm, side, hand, f, point, up, pole, frame=None, roll=0.0):
    """A closed hand on a shaft that runs along `up` through `point`, the wrist in line with the forearm. hand: (wrist, middle of the grip, the way
    the thumb points), all at rest. frame: a bone point, up and pole are given in (as they stand in the rest pose)."""
    wrist, grip, rest = hand
    point, up, pole = Vector(point), Vector(up).normalized(), Vector(pole)
    if frame:
        bpy.context.scene.frame_set(f)
        T = arm.pose.bones[frame].matrix.to_3x3() @ arm.data.bones[frame].matrix_local.to_3x3().inverted()
        up, pole, point = T @ up, T @ pole, on(arm, frame, f, point)
    bpy.context.scene.frame_set(f)
    elbow, w0 = arm.pose.bones[f"upper_arm.{side}"].head.copy(), wrist - grip
    for _ in range(4):
        R = Matrix.Rotation(math.radians(roll), 3, up) @ frame_of(up, elbow - point) @ frame_of(rest, w0).inverted()
        reach(arm, side, f, point + R @ w0, wrist, pole)
        bpy.context.scene.frame_set(f)
        elbow = arm.pose.bones[f"forearm.{side}"].head.copy()
    turn(arm, f"hand.{side}", f, R)


def slide(arm, bone, f, by):
    """A shaft run through the hand that holds it, `by` along its own bone (which points up the shaft)."""
    b = arm.pose.bones[bone]
    b.location = (0, by, 0)
    b.keyframe_insert("location", frame=f)


def along(arm, bone, f, grip, up, by):
    """A point of a shaft, measured from where it is held in the rest pose, and the way it runs there."""
    a, b = on(arm, bone, f, grip + up * by), on(arm, bone, f, grip + up * (by + 0.1))
    return a, (b - a).normalized()
