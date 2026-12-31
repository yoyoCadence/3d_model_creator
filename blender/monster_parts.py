"""Toolbox for the monsters (build_monsters.py): cut and weathered stones from distance fields, and materials painted texel by texel -
worn edges, moss or snow on what faces up, glowing cracks, soot and dust.

A stone is a field (`stone`, `drum`, or anything built from sdf.py); `piece` meshes it and notes on every vertex how sharp the edge there is
("edge"), how deep the hollow ("pit") and how hot it is ("warmth"); `Paint` reads those notes while the textures are baked.
"""
from __future__ import annotations

import math

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Vector

import build_character as bc
import sdf
from scenery import fbm, noise3


# ---- shapes --------------------------------------------------------------------------------------------------------------------------------
def turned(rot):
    """Rotation matrix (columns: the local axes) from Euler angles in degrees."""
    return np.array(Euler([math.radians(a) for a in rot]).to_matrix())


def smax(a, b, k):
    return -sdf.smin(-a, -b, k)


def planes(N, D, k):
    """What lies behind every one of the planes N (m, 3), D, its edges rounded by k."""
    N, D = np.asarray(N, dtype=float), np.asarray(D, dtype=float)

    def f(P):
        d = P @ N[0] - D[0]
        for n, q in zip(N[1:], D[1:]):
            d = smax(d, P @ n - q, k)
        return d
    return f


def stone(seed, c, half, rot=(0, 0, 0), taper=1.0, chips=9, soft=0.018, rough=0.006, lump=3.2, deep=(0.06, 0.24), bulge=0.0, flats=7):
    """A hewn stone: a box (its top `taper` times as wide as its bottom, a pair: across and front to back) with corners struck off and the
    faces a little out of true. bulge: how far its sides swell."""
    rng, c, h, R = np.random.default_rng(seed), sdf.V(c), np.asarray(half, dtype=float), turned(rot)
    t = np.broadcast_to(np.asarray(taper, dtype=float), 2)
    N, D = [], []
    for a in range(3):
        for s in (-1, 1):
            n = np.zeros(3)
            n[a] = s
            if a < 2:                                        # a leaning side
                n[2] = -(t[a] - 1) * h[a] / (2 * h[2])
            n[(a + 1) % 3] += rng.uniform(-0.06, 0.06)
            q = np.linalg.norm(n)
            N.append(n / q)
            D.append(h[a] / q * ((1 + t[a]) / 2 if a < 2 else 1))
    corners = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], dtype=float)
    small = h.min()
    for k in rng.permutation(8)[:min(chips, 8)]:
        n = corners[k] * rng.uniform(0.35, 1.25, 3)
        n /= np.linalg.norm(n)
        far = corners[k] * h * np.array([1 if corners[k][2] < 0 else t[0], 1 if corners[k][2] < 0 else t[1], 1])
        N.append(n)
        D.append(far @ n - rng.uniform(*deep) * 2 * small)
    for _ in range(max(0, chips - 8)):                       # and flakes off the edges
        a, b = rng.permutation(3)[:2]
        n = rng.normal(0, 0.16, 3)
        n[a], n[b] = rng.choice((-1, 1)), rng.choice((-1, 1)) * rng.uniform(0.6, 1.4)
        n /= np.linalg.norm(n)
        N.append(n)
        D.append(np.abs(h) @ np.abs(n) * rng.uniform(0.86, 0.93))
    for _ in range(flats):                                   # broad shallow blows of the chisel
        n = rng.normal(0, 1, 3)
        n[rng.integers(3)] *= 3.0
        n /= np.linalg.norm(n)
        N.append(n)
        D.append((np.abs(n) @ h) * rng.uniform(0.80, 0.90))
    body, shift = planes(N, D, soft), rng.uniform(0, 50, 3)

    def f(P):
        q = (P - c) @ R
        d = body(q)
        if bulge:
            d = d - bulge * (1 - np.clip((q / h) ** 2, 0, 1)).clip(0).prod(1)
        return d + rough * fbm(q * lump * 2 + shift, 3, seed) + 0.35 * rough * np.abs(fbm(q * lump * 7 + shift, 2, seed + 5))
    f.centre, f.reach = c, np.abs(R) @ (h * np.array([max(1, t[0]), max(1, t[1]), 1])) + soft + rough + bulge
    return f


def drum(seed, a, b, r, flutes=14, deep=0.014, chips=4, soft=0.012, rough=0.004, r1=None):
    """A length of a fluted column from a to b, its rims chipped."""
    rng, a, b = np.random.default_rng(seed), sdf.V(a), sdf.V(b)
    L = np.linalg.norm(b - a)
    w = (b - a) / L
    u = np.cross(w, (0.0, 0.0, 1.0) if abs(w[2]) < 0.8 else (0.0, 1.0, 0.0))
    u /= np.linalg.norm(u)
    v = np.cross(w, u)
    cut = []
    for k in range(chips):
        g, e = rng.uniform(0, 2 * math.pi), rng.choice((-1, 1))
        n = math.cos(g) * u + math.sin(g) * v + e * rng.uniform(0.5, 1.3) * w
        n /= np.linalg.norm(n)
        rim = a + (L if e > 0 else 0) * w + r * (math.cos(g) * u + math.sin(g) * v)
        cut.append((n, rim @ n - rng.uniform(0.10, 0.26) * r))
    r1 = r1 or r

    def f(P):
        q = P - a
        z, x, y = q @ w, q @ u, q @ v
        g = np.arctan2(y, x)
        R = r + (r1 - r) * np.clip(z / L, 0, 1)
        side = np.hypot(x, y) - R + deep * np.abs(np.sin(g * flutes / 2)) ** 1.5
        d = smax(smax(side, z - L, soft), -z, soft)
        for n, far in cut:
            d = smax(d, P @ n - far, soft * 1.5)
        return d + rough * fbm(P * 9 + seed, 3, seed)
    f.centre, f.reach = (a + b) / 2, np.abs(w) * L / 2 + r * 1.05 + soft
    return f


def groove(line, width, deep):
    """Take a rounded channel along line(P) = 0 out of a stone: field -> field."""
    def cut(f):
        def g(P):
            d = np.abs(line(P)) / width
            return f(P) + deep * np.clip(1 - d * d, 0, 1)
        g.centre, g.reach = f.centre, f.reach
        return g
    return cut


def within(f, g, k=0.01):
    """f with g taken out of it, keeping f's bounds."""
    h = sdf.carve(f, g, k)
    h.centre, h.reach = f.centre, f.reach
    return h


def join(k, *fs):
    h = sdf.blend(k, *fs)
    lo, hi = np.min([f.centre - f.reach for f in fs], axis=0), np.max([f.centre + f.reach for f in fs], axis=0)
    h.centre, h.reach = (lo + hi) / 2, (hi - lo) / 2 + k / 3
    return h


def note(obj, name, values):
    """A number for every vertex, read by the materials as an attribute. (Not every name will do: "heat" is one of Cycles' own and always reads 0.)"""
    a = obj.data.attributes.get(name) or obj.data.attributes.new(name, "FLOAT", "POINT")
    a.data.foreach_set("value", np.broadcast_to(np.asarray(values, dtype=np.float32), len(obj.data.vertices)))
    return obj


def faces(obj, N):
    """The normals a piece is shaded by (see bc.true_normals)."""
    a = obj.data.attributes.get("field_normal") or obj.data.attributes.new("field_normal", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", (N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)).astype(np.float32).ravel())
    return obj


def piece(name, f, mat, tris=900, step=0.011, heat=0.0, box=None, wear=0.012, rounds=2, keep=None):
    """A field as a mesh with its notes. heat: a number, or a function of the vertices' places."""
    lo, hi = box or (f.centre - f.reach - step, f.centre + f.reach + step)
    step = step if bc.DETAIL > 0.6 else step * 1.35
    o = sdf.mesh(name, f, lo, hi, step, mat, tris=tris, rounds=rounds, keep=keep)
    P = sdf.points(o)
    N = sdf.normals(f, P)
    note(o, "edge", np.clip((f(P - N * wear) + wear) / wear * 1.3, 0, 1))
    note(o, "pit", np.clip((wear - f(P + N * wear)) / wear * 1.6, 0, 1))
    note(o, "warmth", heat(P) if callable(heat) else heat)
    return o


# ---- splinters -----------------------------------------------------------------------------------------------------------------------------------------------
def crystal(rng, a, way, L, r, mat, cold=0.0):
    """A hexagonal splinter (ice, obsidian): broad below the tip, one face of the tip larger than the rest. "warmth" runs from root to tip."""
    w = np.array(way, dtype=float)
    w /= np.linalg.norm(w)
    u = np.cross(w, (0.31, 0.93, 0.17) if abs(w[2]) > 0.8 else (0, 0, 1.0))
    u /= np.linalg.norm(u)
    v = np.cross(w, u)
    n, g0 = 6, rng.uniform(0, 1)
    tip = np.array(a) + w * L + (u * rng.uniform(-0.3, 0.3) + v * rng.uniform(-0.3, 0.3)) * r
    rows = []
    for t, k in ((0.0, 0.72), (rng.uniform(0.55, 0.70), 1.0)):
        rows.append([np.array(a) + w * (L * t * (1 + 0.10 * math.sin(3 * i + g0 * 9) * (t > 0))) + (u * math.cos(g0 + 2 * math.pi * i / n) + v * math.sin(g0 + 2 * math.pi * i / n)) * r * k * (0.85 + 0.3 * ((i * 7 + int(g0 * 10)) % 3) / 2) for i in range(n)])
    P = [tuple(p) for row in rows for p in row] + [tuple(tip)]
    F = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [(n + i, n + (i + 1) % n, 2 * n) for i in range(n)]
    me = bpy.data.meshes.new("splinter")
    me.from_pydata(P, [], F)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bc.DETAIL > 0.6:
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2], offset=min(0.0022, r * 0.12), segments=1, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(me)
    bm.free()
    o = bc.link(bpy.data.objects.new("splinter", me))
    bc.set_mat(o, mat)
    bc.shade(o, True, 25)
    Q = sdf.points(o)
    note(o, "warmth", np.clip(cold + (1 - cold) * ((Q - a) @ w) / L, 0, 1))
    return o


def growth(rng, mat, c, way, n, L, r, spread=0.75, cold=0.0):
    """A cluster of splinters growing out of c along `way`: the middle ones long, the outer ones short and leaning."""
    w = np.array(way, dtype=float) / np.linalg.norm(way)
    out = []
    for k in range(n):
        e = rng.normal(0, 1, 3)
        e -= w * (e @ w)
        e /= np.linalg.norm(e)
        q = (k / max(1, n - 1)) ** 0.8
        out.append(crystal(rng, np.array(c) + e * r * 1.5 * q, w + e * spread * q, L * (1 - 0.62 * q) * rng.uniform(0.85, 1.15), r * (1 - 0.35 * q), mat, cold))
    return out


# ---- metal -----------------------------------------------------------------------------------------------------------------------------------
def blade(name, P, wide, thick, face, mat, n=16):
    """A flat blade along the curve P, a low ridge down either side (rays, crowns, feathers). wide, thick: a number or stops along it (half of each);
    face: which way its flat side looks. "warmth" runs from root to tip."""
    import ink_parts as ip
    n = ip.fewer(n, 5)
    P = np.array(ip.smooth([tuple(p) for p in P], n), dtype=float)
    t = np.linspace(0, 1, n + 1)
    w, h = (np.interp(t, np.linspace(0, 1, len(v)), v) if np.ndim(v) else np.full(n + 1, float(v)) for v in (wide, thick))
    D = np.gradient(P, axis=0)
    D /= np.linalg.norm(D, axis=1, keepdims=True)
    f = np.array(face, dtype=float)
    f = f - D * (D @ f)[:, None]
    f /= np.linalg.norm(f, axis=1, keepdims=True)
    s = np.cross(D, f)
    rows = [[p + a * w_, p + b * h_, p - a * w_, p - b * h_] for p, a, b, w_, h_ in zip(P, s, f, np.maximum(w, 4e-4), np.maximum(h, 3e-4))]
    o = ip.grid_mesh(name, rows, mat, closed=True)
    note(o, "warmth", np.repeat(t, 4)[:len(o.data.vertices)])
    note(o, "edge", np.tile((1.0, 0.0, 1.0, 0.0), n + 1)[:len(o.data.vertices)])
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    bc.shade(o, True, 24)
    return o


def spike(name, a, way, L, r, mat, sides=4, turn=0.0, waist=0.0):
    """A pyramid (or a cone of many sides) standing on a."""
    a, w = np.array(a, dtype=float), np.array(way, dtype=float) / np.linalg.norm(way)
    u = np.cross(w, (0.0, 0.0, 1.0) if abs(w[2]) < 0.8 else (0.0, 1.0, 0.0))
    u /= np.linalg.norm(u)
    v = np.cross(w, u)
    ring = lambda k, h: [tuple(a + w * h + (u * math.cos(turn + 2 * math.pi * i / sides) + v * math.sin(turn + 2 * math.pi * i / sides)) * r * k) for i in range(sides)]          # noqa: E731
    rows = [ring(1.0, -0.15 * r), ring(1.0, 0.0), ring(0.55 - waist, 0.45 * L)]
    V_ = [p for row in rows for p in row] + [tuple(a + w * L)]
    F = [(j * sides + i, j * sides + (i + 1) % sides, (j + 1) * sides + (i + 1) % sides, (j + 1) * sides + i) for j in range(2) for i in range(sides)]
    F += [(2 * sides + i, 2 * sides + (i + 1) % sides, 3 * sides) for i in range(sides)] + [tuple(range(sides))[::-1]]
    me = bpy.data.meshes.new(name)
    me.from_pydata(V_, [], F)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bc.DETAIL > 0.6:
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2], offset=r * 0.07, segments=1, affect="EDGES", clamp_overlap=True)
    bm.to_mesh(me)
    bm.free()
    o = bc.link(bpy.data.objects.new(name, me))
    bc.set_mat(o, mat)
    bc.shade(o, True, 28)
    note(o, "edge", 0.35)
    return o


def drop(parts, *names):
    """The parts without those whose names begin with one of `names` (they leave the scene too)."""
    out = []
    for o, b in parts:
        if o.name.startswith(names):
            bpy.data.objects.remove(o)
        else:
            out.append((o, b))
    return out


# ---- torn cloth ------------------------------------------------------------------------------------------------------------------------------------
def ragged(name, point, cols, rows, mat, lining, tears, wall=0.006, depth=0.30, seed=3, closed=False):
    """A hanging cloth: point(u, t) -> place, u across 0..1, t down 0..1; its hem torn into tongues. tears: how many."""
    import ink_parts as ip
    rng = np.random.default_rng(seed)
    cols, rows = ip.fewer(cols, 9), ip.fewer(rows, 7)
    cut = np.array([rng.uniform(0.25, 1.0) for _ in range(tears + 1)])
    grid, wet = [], []
    for j in range(rows + 1):
        t = j / rows
        row = []
        for i in range(cols + (0 if closed else 1)):
            u = i / cols
            x = u * tears
            k = int(min(tears - 1, math.floor(x)))
            saw = 1 - abs(2 * (x - k) - 1)                    # 0 between two tongues, 1 in the middle of one
            left = 1 - depth * (0.35 + 0.65 * cut[k]) * (1 - saw ** 0.65)
            row.append(tuple(point(u, t * left)))
            wet.append(t ** 1.6)
        grid.append(row)
    o = ip.grid_mesh(name, grid, mat, closed=closed)
    o.data.materials.append(lining)
    m = bc.solidify(o, wall)
    m.offset, m.material_offset, m.material_offset_rim = -1, 1, 0
    bc.apply_modifiers(o)
    note(o, "warmth", np.resize(np.array(wet, dtype=np.float32), len(o.data.vertices)))
    bc.shade(o, True, 60)
    o["cloth"] = True
    return o


# ---- paint ---------------------------------------------------------------------------------------------------------------------------------
class Paint:
    """Layers over a material of make_mat. Masks are sockets worked out per texel; `lay` puts a colour over what is there, `glow` lights it."""

    def __init__(self, mat):
        self.mat, self.nt, self.ch = mat, mat.node_tree, bc.CHANNELS[mat.name]
        self.tc = self.node("TexCoord").outputs["Object"]

    def node(self, kind, **inputs):
        n = self.nt.nodes.new("ShaderNode" + kind)
        for k, v in inputs.items():
            self.put(n.inputs[k.replace("_", " ")], v)
        return n

    def put(self, socket, v):
        if hasattr(v, "links"):
            self.nt.links.new(v, socket)
        else:
            socket.default_value = v

    def math(self, op, *v, clamp=False):
        n = self.node("Math")
        n.operation, n.use_clamp = op, clamp
        for i, x in enumerate(v):
            self.put(n.inputs[i], x)
        return n.outputs[0]

    def mul(self, a, b):
        return self.math("MULTIPLY", a, b)

    def add(self, a, b):
        return self.math("ADD", a, b)

    def inv(self, a):
        return self.math("SUBTRACT", 1.0, a)

    def step(self, x, a, b):
        """0 below a, 1 above b (either way round), smooth between."""
        n = self.node("MapRange")
        n.interpolation_type = "SMOOTHSTEP"
        lo, hi, t0, t1 = (a, b, 0.0, 1.0) if a < b else (b, a, 1.0, 0.0)
        for k, v in zip(("Value", "From Min", "From Max", "To Min", "To Max"), (x, lo, hi, t0, t1)):
            self.put(n.inputs[k], v)
        return n.outputs["Result"]

    def attr(self, name):
        n = self.node("Attribute")
        n.attribute_name = name
        return n.outputs["Fac"]

    def stretch(self, scale):
        n = self.node("Mapping")
        n.inputs["Scale"].default_value = scale
        self.put(n.inputs["Vector"], self.tc)
        return n.outputs["Vector"]

    def noise(self, scale, detail=4.0, rough=0.6, at=None):
        return self.node("TexNoise", Vector=at or self.tc, Scale=scale, Detail=detail, Roughness=rough).outputs["Fac"]

    def cracks(self, scale, warp=0.10, at=None):
        """Distance to the nearest line of a net of cracks (0 on it)."""
        w = self.node("TexNoise", Vector=self.tc, Scale=scale * 1.6, Detail=3.0)
        c = self.node("VectorMath")
        c.operation = "SUBTRACT"
        self.put(c.inputs[0], w.outputs["Color"])
        c.inputs[1].default_value = (0.5, 0.5, 0.5)
        s = self.node("VectorMath")
        s.operation = "SCALE"
        self.put(s.inputs[0], c.outputs[0])
        s.inputs["Scale"].default_value = warp * 2
        v = self.node("VectorMath")
        v.operation = "ADD"
        self.put(v.inputs[0], at or self.tc)
        self.put(v.inputs[1], s.outputs[0])
        n = self.node("TexVoronoi", Vector=v.outputs[0], Scale=scale)
        n.feature = "DISTANCE_TO_EDGE"
        return n.outputs["Distance"]

    def up(self):
        """How far a texel faces up, -1..1 (as the figure stands in the rest pose)."""
        sep = self.node("SeparateXYZ")
        self.put(sep.inputs[0], self.node("NewGeometry").outputs["Normal"])
        return sep.outputs["Z"]

    def height(self):
        sep = self.node("SeparateXYZ")
        self.put(sep.inputs[0], self.tc)
        return sep.outputs["Z"]

    def _mix(self, k, a, b, blend="MIX"):
        n = self.node("Mix")
        n.data_type, n.blend_type, n.clamp_factor = "RGBA", blend, True
        self.put(n.inputs[0], k)
        self.put(n.inputs[6], a)
        self.put(n.inputs[7], (*bc.hex_rgb(b), 1) if isinstance(b, str) else b)
        return n.outputs[2]

    def lay(self, k, colour, rough=None, blend="MIX"):
        self.ch["color"] = self._mix(k, self.ch["color"], colour, blend)
        self.nt.links.new(self.ch["color"], self.nt.nodes["Principled BSDF"].inputs["Base Color"])
        if rough is not None:
            now = self.ch.get("rough_socket") or (self.ch["rough"],) * 3 + (1,)
            self.ch["rough_socket"] = self._mix(k, now, (rough,) * 3 + (1,))
        return self

    def glow(self, k, colour, strength=1.0, dark=True):
        """k: how strongly it shines; the paint underneath goes dark there (it would wash the light out)."""
        n = self.node("VectorMath")
        n.operation = "SCALE"
        n.inputs[0].default_value = [c * strength for c in bc.hex_rgb(colour)] if isinstance(colour, str) else (0, 0, 0)
        if not isinstance(colour, str):
            self.put(n.inputs[0], colour)
        self.put(n.inputs["Scale"], k)
        light, old = n.outputs[0], self.ch.get("emit_socket")
        if old:
            a = self.node("VectorMath")
            a.operation = "MAXIMUM"
            self.put(a.inputs[0], old)
            self.put(a.inputs[1], light)
            light = a.outputs[0]
        self.ch["emit_socket"] = light
        if dark:
            self.lay(k, "#1A0F0A")
        return self

    def relief(self, h, strength=0.6, depth=0.01):
        """A height worked out per texel, on top of whatever bump there is."""
        bsdf = self.nt.nodes["Principled BSDF"]
        n = self.node("Bump", Strength=strength, Distance=depth, Height=h)
        if bsdf.inputs["Normal"].links:
            self.put(n.inputs["Normal"], bsdf.inputs["Normal"].links[0].from_socket)
        self.nt.links.new(n.outputs["Normal"], bsdf.inputs["Normal"])
        return self

    def capsules(self, lines, front=0.0, axes=("X", "Z"), soft=0.0015):
        """A mask: tapering strokes [(x0, z0, x1, z1, r0, r1), ...] on what lies before y = front, as sharp as the texture allows."""
        sep = self.node("SeparateXYZ")
        self.put(sep.inputs[0], self.tc)
        x, z, best = sep.outputs[axes[0]], sep.outputs[axes[1]], None
        for x0, z0, x1, z1, r0, r1 in lines:
            dx, dz = x1 - x0, z1 - z0
            px, pz = self.math("SUBTRACT", x, x0), self.math("SUBTRACT", z, z0)
            t = self.math("DIVIDE", self.add(self.mul(px, dx), self.mul(pz, dz)), max(dx * dx + dz * dz, 1e-9), clamp=True)
            ex, ez = self.math("SUBTRACT", px, self.mul(t, dx)), self.math("SUBTRACT", pz, self.mul(t, dz))
            d = self.math("SUBTRACT", self.math("SQRT", self.add(self.mul(ex, ex), self.mul(ez, ez))), self.add(r0, self.mul(t, r1 - r0)))
            best = d if best is None else self.math("MINIMUM", best, d)
        return self.mul(self.step(best, soft, -soft), self.math("LESS_THAN", sep.outputs["Y"], front))

    def ramp(self, x, *stops):
        """Colours along x: (place, hex), ..."""
        n = self.node("ValToRGB")
        self.put(n.inputs["Fac"], x)
        el = n.color_ramp.elements
        while len(el) < len(stops):
            el.new(0.5)
        for e, (at, c) in zip(el, stops):
            e.position, e.color = at, (*bc.hex_rgb(c), 1)
        return n.outputs["Color"]


def weathered(mat, light, dark, moss=None, soot=None, most=1.0):
    """The coat every stone gets: blotches, pale worn edges, dirt in the hollows, dust toward the feet; moss (a colour) on what faces up."""
    p = Paint(mat)
    p.lay(p.mul(p.step(p.noise(3.4, 5), 0.42, 0.68), 0.45), dark)
    p.lay(p.mul(p.step(p.noise(5.1, 4, at=p.stretch((1, 1, 3.2))), 0.52, 0.72), 0.35), light)
    p.lay(p.mul(p.step(p.add(p.attr("edge"), p.mul(p.noise(26, 4), 0.6)), 0.44, 0.72), 0.85), light)
    p.lay(p.mul(p.step(p.attr("pit"), 0.05, 0.55), 0.80), dark)
    p.lay(p.mul(p.step(p.add(p.height(), p.mul(p.noise(6, 5), 0.3)), 0.75, 0.15), 0.55), dark)
    if soot:
        p.lay(p.mul(p.attr("warmth"), 0.85), soot)
    if moss:
        k = p.step(p.add(p.up(), p.mul(p.noise(6.0, 7, 0.72), 2.2)), 1.95, 2.25)
        p.lay(p.mul(k, most), moss[0], 0.95)
        p.lay(p.mul(p.mul(k, p.step(p.noise(34, 3), 0.45, 0.62)), most), moss[1])
    return p


def sunburst(p, c, r0, r1, n=12, width=0.012, short=0.75, ring=None, front=0.0):
    """A mask: n rays (every other one shorter) round c on what lies before y = front, and a ring; worked out from the place itself, so it
    stays sharp however coarse the mesh is."""
    sep = p.node("SeparateXYZ")
    p.put(sep.inputs[0], p.tc)
    x, y, z = p.math("SUBTRACT", sep.outputs["X"], c[0]), sep.outputs["Y"], p.math("SUBTRACT", sep.outputs["Z"], c[2])
    r = p.math("SQRT", p.add(p.mul(x, x), p.mul(z, z)))
    turn = p.mul(p.math("ARCTAN2", x, z), n / (2 * math.pi))                # (0 straight up)
    off = p.mul(p.mul(p.math("PINGPONG", turn, 0.5), 2 * math.pi / n), r)  # metres to the nearest ray
    odd = p.math("GREATER_THAN", p.math("PINGPONG", turn, 1.0), 0.5)
    far = p.math("SUBTRACT", r1, p.mul(odd, (r1 - r0) * (1 - short)))
    taper = p.mul(width / 2, p.step(r, r1 * 1.05, r0 * 0.8))
    k = p.mul(p.step(p.math("SUBTRACT", off, taper), 0.0015, -0.0015), p.mul(p.step(r, r0 - 0.002, r0 + 0.002), p.step(p.math("SUBTRACT", far, r), -0.002, 0.004)))
    for q in ring or ():
        k = p.math("MAXIMUM", k, p.step(p.math("ABSOLUTE", p.math("SUBTRACT", r, q)), width * 0.5, width * 0.28))
    return p.mul(k, p.math("LESS_THAN", y, front))


def embers(p, scale=7.0, width=0.05, where=None, warp=0.10, hot="#FF7A1E", core="#FFD27A"):
    """Cracks lit from inside where the stone is hot ("warmth"; or a mask of one's own)."""
    d, heat = p.cracks(scale, warp), where or p.attr("warmth")
    w = p.mul(heat, width)
    line = p.step(p.math("DIVIDE", d, p.math("MAXIMUM", w, 1e-4)), 1.0, 0.35)
    k = p.mul(line, p.step(heat, 0.04, 0.30))
    halo = p.mul(p.step(p.math("DIVIDE", d, p.math("MAXIMUM", w, 1e-4)), 3.4, 0.6), p.step(heat, 0.10, 0.6))
    p.lay(p.mul(halo, 0.55), "#6B2A12")
    p.glow(p.mul(halo, 0.20), hot, dark=False)
    p.glow(k, p.ramp(p.math("DIVIDE", d, p.math("MAXIMUM", w, 1e-4)), (0.0, core), (0.55, hot), (1.0, "#8A2A08")))
    return p


def pores(p, scale=95.0, dark="#1C1012", light="#FFF0DC", most=1.0):
    """The finest coat of a living hide or shell: pits as if pricked with a needle, crowded in some places, and pale flecks between them."""
    v = p.node("TexVoronoi", Vector=p.tc, Scale=scale)
    pick = p.node("SeparateColor")
    p.put(pick.inputs[0], v.outputs["Color"])
    size = p.add(0.10, p.mul(pick.outputs[0], 0.26))
    dots = p.mul(p.step(p.math("DIVIDE", v.outputs["Distance"], size), 1.0, 0.55), p.step(p.add(pick.outputs[1], p.mul(p.noise(6.0, 4), 1.2)), 0.92, 1.12))
    p.lay(p.mul(dots, 0.46 * most), dark)
    p.lay(p.mul(p.step(p.noise(scale * 1.25, 2, 0.6), 0.61, 0.72), 0.30 * most), light, blend="SOFT_LIGHT")


def finish(mats):
    """The last, finest coat, for pictures that can show it: grain and hairlines in stone, scratches and tarnish on metal, threads in cloth.
    What a surface is made of is read from the way it was set up in make_mat."""
    for mat in mats:
        ch = bc.CHANNELS.get(mat.name)
        if not ch or mat.get("finished"):
            continue
        mat["finished"], bump, p = True, ch.get("bump"), Paint(mat)
        if ch["metal"] > 0.5:
            worn = p.step(p.noise(7.0, 4), 0.42, 0.66)                          # (in patches: where a hand or a blade goes)
            for along in ((240, 240, 14), (16, 210, 190)):
                k = p.mul(p.step(p.noise(1.0, 2, 0.5, at=p.stretch(along)), 0.655, 0.70), worn)
                p.lay(p.mul(k, 0.42), "#FFF3DC", min(1.0, ch["rough"] + 0.14), "SCREEN" if ch["rough"] > 0.45 else "MIX")
            p.lay(p.mul(p.step(p.noise(58, 4, 0.7), 0.56, 0.72), 0.34), "#2A2019", min(1.0, ch["rough"] + 0.30))
            p.lay(p.mul(p.step(p.attr("pit"), 0.10, 0.75), 0.45), "#231A16", 0.75)
        elif bump == "stone":
            p.lay(p.mul(p.step(p.noise(85, 3, 0.7), 0.54, 0.68), 0.34), "#2C2320", blend="MULTIPLY")
            p.lay(p.mul(p.step(p.noise(120, 2, 0.6), 0.60, 0.72), 0.30), "#FFF4DF", blend="SOFT_LIGHT")
            d = p.cracks(9.0, 0.16)                                            # hairlines, here and there
            p.lay(p.mul(p.mul(p.step(d, 0.018, 0.003), p.step(p.noise(3.1, 3), 0.50, 0.62)), 0.60), "#2A211D")
        elif bump in ("wool", "cloth"):
            for across in ((330, 330, 26), (30, 30, 420)):                      # warp and weft
                p.lay(p.mul(p.step(p.noise(1.0, 1, 0.5, at=p.stretch(across)), 0.50, 0.30), 0.26), "#6E6876", blend="MULTIPLY")
            p.lay(p.mul(p.step(p.noise(46, 3), 0.60, 0.74), 0.16), "#FFF6EA", blend="SOFT_LIGHT")


# ---- skinning --------------------------------------------------------------------------------------------------------------------------------
def bend(obj, chain, soft=0.05):
    """Skin a limb that runs through joints [(bone, start point), ..., (None, end)]: each bone along its own stretch, blended `soft` metres to
    either side of a joint."""
    P = sdf.points(obj)
    pts = [np.array(p, dtype=float) for _, p in chain]
    names = [b for b, _ in chain[:-1]]
    near = []
    for a, b in zip(pts, pts[1:]):
        ab = b - a
        t = np.clip((P - a) @ ab / (ab @ ab), 0, 1)
        near.append(np.linalg.norm(P - (a + t[:, None] * ab), axis=1))
    near = np.array(near)
    w = np.exp(-(near - near.min(0)) / soft * 2.2)
    return sdf.skin(obj, {n: v for n, v in zip(names, w)})


def mirrored(parts):
    """The other side of rigid or skinned left-hand parts."""
    import mecha_parts as mp
    out = mp.mirror(parts)
    for o, _ in out:
        a = o.data.attributes.get("field_normal")
        if a:
            N = np.empty(len(o.data.vertices) * 3, dtype=np.float32)
            a.data.foreach_get("vector", N)
            N[::3] *= -1
            a.data.foreach_set("vector", N)
    return out
