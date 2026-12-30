"""Hard surfaces for the mechs (build_mecha.py): bevelled armour lofted through cut-cornered sections, with recessed panels, engraved seams and
painted markings; louvres, nozzles, pistons, lenses, cables; a jointed fist round a handle.

Everything is built in its own frame - x to the machine's left, y backward, z up - and set in place with At(). A part with bevels carries
obj["hard"]: finish() gives it the normals of its large faces, so flats stay flat and only the bevels catch the light.
"""
from __future__ import annotations

import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

import build_character as bc
import chibi_parts as cp
import forge_parts as fp
import ink_parts as ip

LINE = {}                                                    # the dark of engraved seams: LINE["mat"], set by the recipe


# ---- frames and sections ---------------------------------------------------------------------------------------------------------------------
def At(o, z=(0, 0, 1), front=(0, -1, 0)):
    """Matrix of a frame at o whose z runs along `z` and whose -y looks toward `front`."""
    z, front = Vector(z).normalized(), Vector(front)
    y = -(front - z * z.dot(front)).normalized()
    M = Matrix((y.cross(z), y, z)).transposed().to_4x4()
    M.translation = Vector(o)
    return M


def Mv(x=0.0, y=0.0, z=0.0):
    return Matrix.Translation((x, y, z))


def Turn(x=0.0, y=0.0, z=0.0):
    """Degrees about the axes of a frame: M @ Turn(...)."""
    return Matrix.Rotation(math.radians(z), 4, "Z") @ Matrix.Rotation(math.radians(y), 4, "Y") @ Matrix.Rotation(math.radians(x), 4, "X")


def cut(w, f, b, cf=0.02, cb=None):
    """Eight points: half width w, from y = f (front) to y = b (back), its corners cut by cf in front and cb behind; each a number or (x, y)."""
    cb = cf if cb is None else cb
    (fx, fy), (bx, by) = ((c, c) if np.isscalar(c) else c for c in (cf, cb))
    return [(-w + fx, f), (w - fx, f), (w, f + fy), (w, b - by), (w - bx, b), (-w + bx, b), (-w, b - by), (-w, f + fy)]


def sym(right):
    """A section from its right half, front to back: (0, y) once in front (and behind) gives a ridge there."""
    left = [(-x, y) for x, y in right if x > 1e-9][::-1]
    return [p for p in right if p[0] > 1e-9 or p is right[0]] + ([right[-1]] if right[-1][0] <= 1e-9 and len(right) > 1 else []) + left


# ---- armour ------------------------------------------------------------------------------------------------------------------------------------
def hull(name, secs, mat, M=None, bevel=0.007, panels=(), seams=(), seg=2, sharp=18, wall=None):
    """Armour through `secs`: [(z, points[, dz/dy[, dz/dx]])], from the bottom up, all with as many points.

    panels: dicts - at: [(i, j)] faces between sections i and i + 1 on the side from point j to j + 1, or "top" / "bottom"; edge: the margin left
    round it; depth: how far it lies back (< 0: stands out); mat: what it is made of.
    seams: (point, normal[, which(centre, normal)[, width[, depth]]]) - where a plane cuts the armour a groove is engraved.
    """
    fine = bc.DETAIL > 0.6
    seg = seg if fine else 1
    if not fine and bevel < 0.0055:                          # (from afar only the big plates need one; made so, nothing has to be reduced)
        bevel = 0.0
    mats = [mat]

    def slot(m):
        if m is None:
            return 0
        if m not in mats:
            mats.append(m)
        return mats.index(m)
    bm = bmesh.new()
    tag, wear = bm.faces.layers.int.new("tag"), bm.faces.layers.float.new("wear")
    rows = []
    for s in secs:
        z, pts, sy, sx = (*s, 0.0, 0.0)[:4]
        rows.append([bm.verts.new((x, y, z + sy * y + sx * x)) for x, y in pts])
    n, ids = len(rows[0]), {}
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        for j in range(n):
            f = bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
            ids[i, j] = len(ids) + 1
            f[tag] = ids[i, j]
    for key, vs in (("bottom", rows[0][::-1]), ("top", rows[-1])):
        ids[key] = len(ids) + 1
        bm.faces.new(vs)[tag] = ids[key]
    if bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.normal_update()
    edges = [e for e in bm.edges if e.is_manifold and e.calc_face_angle(0) > math.radians(sharp)]
    if bevel > 0 and edges:
        r = bmesh.ops.bevel(bm, geom=edges, offset=bevel, offset_type="OFFSET", segments=seg, profile=0.5, affect="EDGES", clamp_overlap=True, material=-1)
        for f in r["faces"]:
            f[tag], f[wear] = 0, 1.0
    for p in panels:
        want = [ids[k] for k in ([p["at"]] if isinstance(p["at"], str) else p["at"])]
        fs = [f for f in bm.faces if f[tag] in want]
        if not fs:
            continue
        d, k = p.get("depth", 0.006), slot(p.get("mat"))
        bmesh.ops.inset_region(bm, faces=fs, thickness=p.get("edge", 0.012), depth=0.0, use_even_offset=True, use_boundary=True)
        r = bmesh.ops.inset_region(bm, faces=fs, thickness=max(0.0015, 0.35 * abs(d)), depth=-d, use_even_offset=True, use_boundary=True)
        for f in r["faces"]:
            f[wear], f[tag] = 0.6 if d < 0 else 0.0, 0
            if d > 0 and "mat" in LINE:
                f.material_index = slot(LINE["mat"])
        for f in fs:
            f.material_index, f[tag] = k, 0
    if fine:
        for s in seams:
            co, no, which, w, d = (*s, None, 0.0045, 0.0035)[:5] if len(s) < 5 else s
            w, d = w or 0.0045, d or 0.0035
            no = Vector(no).normalized()
            bm.normal_update()
            mid = []
            for o in (-0.5 * w, 0.5 * w, 0.0):
                fs = [f for f in bm.faces if which is None or which(f.calc_center_median(), f.normal)]
                geom = list({v for f in fs for v in f.verts}) + list({e for f in fs for e in f.edges}) + fs
                r = bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=Vector(co) + no * o, plane_no=no)
                if o == 0.0:
                    mid = [v for v in r["geom_cut"] if isinstance(v, bmesh.types.BMVert)]
            bm.normal_update()
            dark = slot(LINE.get("mat"))
            push = [(v, sum((f.normal * f.calc_area() for f in v.link_faces), Vector()).normalized()) for v in mid]
            for v, q in push:
                q = (q - no * q.dot(no)).normalized()
                v.co -= q * d
                for f in v.link_faces:
                    if all(abs((u.co - Vector(co)).dot(no)) < 0.51 * w + 1e-5 for u in f.verts):
                        f.material_index, f[wear] = dark, 0.0
    bm.faces.layers.int.remove(tag)
    obj = bc.mesh_from_bmesh(name, bm)
    for m in mats:                                           # (Mesh.materials.clear() would set every face back to the first)
        obj.data.materials.append(m)
    if wall:
        bc.solidify(obj, wall).offset = -1
        bc.apply_modifiers(obj)
    bc.shade(obj, True, 30)
    obj["hard"] = bevel > 0                                  # (without one its faces stay flat of themselves)
    if M is not None:
        obj.data.transform(M)
    return obj


def plate(name, outline, thick, mat, M=None, bow=0.0, bevel=0.004, **k):
    """A flat piece cut to `outline` [(x, z)], counter-clockwise as seen from the front (-y): its face at y = 0, its back at `thick`."""
    P = [(x, z) for x, z in outline]
    o = hull(name, [(-thick, P), (0.0, P)], mat, None, bevel, **k)
    o.data.transform(Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))))      # its z (outward) becomes -y
    if bow:
        for v in o.data.vertices:
            v.co.y += bow * v.co.x ** 2
    if M is not None:
        o.data.transform(M)
    return o


def finish(parts):
    """Normals weighted by the size of the faces, for everything made by hull() (kept as "field_normal", see build_character.true_normals)."""
    for o, _ in parts:
        if not o.get("hard"):
            continue
        me = o.data
        n, F = len(me.vertices), len(me.polygons)
        fn, area, tot = np.empty(F * 3), np.empty(F), np.empty(F, dtype=int)
        me.polygons.foreach_get("normal", fn)
        me.polygons.foreach_get("area", area)
        me.polygons.foreach_get("loop_total", tot)
        vi = np.empty(len(me.loops), dtype=int)
        me.loops.foreach_get("vertex_index", vi)
        w = np.repeat(fn.reshape(-1, 3) * area[:, None], tot, axis=0)
        N = np.zeros((n, 3))
        np.add.at(N, vi, w)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        a = me.attributes.get("field_normal") or me.attributes.new("field_normal", "FLOAT_VECTOR", "POINT")
        a.data.foreach_set("vector", N.astype(np.float32).ravel())
    return parts


def mirror(parts):
    """The same for the other side: x turned round, bones .L -> .R (and the reverse)."""
    out = []
    swap = lambda s: s[:-2] + {".L": ".R", ".R": ".L"}[s[-2:]] if s[-2:] in (".L", ".R") else s       # noqa: E731
    for o, bone in parts:
        me = o.data.copy()
        me.transform(Matrix.Diagonal((-1, 1, 1, 1)))
        me.flip_normals()
        q = bc.link(bpy.data.objects.new(swap(o.name) if swap(o.name) != o.name else o.name + "_m", me))
        for k in ("hard", "texel"):
            if k in o:
                q[k] = o[k]
        if bone == "skinned":
            q.vertex_groups.clear()                          # (the copied mesh brings the names of its own side along)
            for g in o.vertex_groups:
                q.vertex_groups.new(name=swap(g.name))
            for v in o.data.vertices:
                for g in v.groups:
                    q.vertex_groups[g.group].add([v.index], g.weight, "REPLACE")
        out.append((q, swap(bone)))
    return out


def mark(obj, mat, centre, right, up, size, which=None, slot=0):
    """Lay a picture (a material that went through ink_parts.painted) flat on the faces of `obj` that look its way: centre, the ways of its
    right and up as they are seen, and its (width, height)."""
    me = obj.data
    c, r, u = Vector(centre), Vector(right).normalized(), Vector(up)
    u = (u - r * u.dot(r)).normalized()
    n = r.cross(u)
    if mat.name not in me.materials:
        me.materials.append(mat)
    k = me.materials.find(mat.name)
    at = me.attributes.get("paint") or me.attributes.new("paint", "FLOAT_VECTOR", "POINT")
    for f in me.polygons:
        if f.material_index == slot and f.normal.dot(n) > 0.80 and (which is None or which(f.center)):
            q = [(me.vertices[i].co - c) for i in f.vertices]
            U, W = [p.dot(r) / size[0] for p in q], [p.dot(u) / size[1] for p in q]
            if max(U) < -0.5 or min(U) > 0.5 or max(W) < -0.5 or min(W) > 0.5:
                continue
            f.material_index = k
            for i, a, b in zip(f.vertices, U, W):
                at.data[i].vector = (a + 0.5, b + 0.5, 0.0)
    obj["texel"] = max(1.5, obj.get("texel", 1.0))           # (lettering wants to be sharp)
    return obj


def worn(mat, colour="#C9CDD2", amount=0.55, scale=55.0):
    """Paint worn off the bevels here and there (face attribute "wear"): a dull rub, and chips with a sharp edge down to the metal, dark primer round them."""
    nt = mat.node_tree
    nodes, links = nt.nodes, nt.links
    ch = bc.CHANNELS[mat.name]
    at, tc, ns = nodes.new("ShaderNodeAttribute"), nodes.new("ShaderNodeTexCoord"), nodes.new("ShaderNodeTexNoise")
    at.attribute_name = "wear"
    ns.inputs["Scale"].default_value, ns.inputs["Detail"].default_value, ns.inputs["Roughness"].default_value = scale, 6.0, 0.62
    links.new(tc.outputs["Object"], ns.inputs["Vector"])

    def layer(lo, hi, k, tone):
        """Mix `tone` in, `k` strong, where the noise passes from lo to hi."""
        mr, m, mix = nodes.new("ShaderNodeMapRange"), nodes.new("ShaderNodeMath"), nodes.new("ShaderNodeMix")
        for name, v in zip(("From Min", "From Max", "To Min", "To Max"), (lo, hi, 0.0, k)):
            mr.inputs[name].default_value = v
        links.new(ns.outputs["Fac"], mr.inputs["Value"])
        m.operation, mix.data_type = "MULTIPLY", "RGBA"
        links.new(at.outputs["Fac"], m.inputs[0])
        links.new(mr.outputs["Result"], m.inputs[1])
        links.new(m.outputs[0], mix.inputs[0])
        links.new(ch["color"], mix.inputs[6])
        mix.inputs[7].default_value = (*bc.hex_rgb(tone), 1)
        ch["color"] = mix.outputs[2]
    layer(0.42, 0.62, 0.45 * amount, colour)
    layer(0.560, 0.572, 0.35, "#23262B")
    layer(0.588, 0.600, min(1.0, 0.35 + amount), colour)
    links.new(ch["color"], nodes["Principled BSDF"].inputs["Base Color"])
    return mat


# ---- machinery ---------------------------------------------------------------------------------------------------------------------------------
def rod(name, a, b, r, mat, n=16, chamfer=0.25):
    """A round bar with chamfered ends."""
    a, b = Vector(a), Vector(b)
    L, c = (b - a).length, chamfer * r
    if bc.DETAIL < 0.6:
        return cp.turned(name, [(0, 0.02 * r), (0, r), (L, r), (L, 0.02 * r)], a, mat, tuple(b - a), n=n, sharp=30)
    return cp.turned(name, [(0, 0.02 * r), (0, r - c), (c, r), (L - c, r), (L, r - c), (L, 0.02 * r)], a, mat, tuple(b - a), n=n, sharp=30)


def hinge(name, c, axis, r, w, M, cap="chrome", n=26):
    """A drum on its axle with a cap let into each end; w: half its width."""
    c, x = Vector(c), Vector(axis).normalized()
    prof = [(-w, 0.50 * r), (-w, 0.82 * r), (-0.86 * w, r), (-0.12 * w, r), (-0.09 * w, 0.93 * r), (0.09 * w, 0.93 * r), (0.12 * w, r), (0.86 * w, r), (w, 0.82 * r), (w, 0.50 * r)]
    if bc.DETAIL < 0.6:
        prof = [(-w, 0.50 * r), (-w, 0.86 * r), (-0.88 * w, r), (0.88 * w, r), (w, 0.86 * r), (w, 0.50 * r)]
    out = [cp.turned(name, prof, c, M["frame"], tuple(x), n=n, sharp=28)]
    for s in (-1, 1):
        if bc.DETAIL < 0.6:
            out.append(cp.turned(f"{name}_cap{s}", [(0.94 * w, 0.54 * r), (1.02 * w, 0.02 * r)], c, M[cap], tuple(x * s), n=n, sharp=30))
            continue
        out.append(cp.turned(f"{name}_cap{s}", [(0.92 * w, 0.52 * r), (0.90 * w, 0.44 * r), (0.98 * w, 0.40 * r), (1.05 * w, 0.30 * r), (1.05 * w, 0.02 * r)], c, M[cap], tuple(x * s), n=max(8, n // 2), sharp=30))
    return out


def piston(name, a, b, r, M, sleeve=0.55, n=14):
    """Cylinder, polished rod, an eye at each end."""
    a, b = Vector(a), Vector(b)
    d, L = (b - a).normalized(), (b - a).length
    k = sleeve * L
    out = [cp.turned(name, [(0.0, 0.3 * r), (0.0, 0.85 * r), (0.1 * r, r), (k - 0.9 * r, r), (k - 0.85 * r, 1.18 * r), (k, 1.18 * r), (k + 0.05 * r, 0.6 * r)], a, M["frame"], tuple(d), n=n, sharp=30),
           cp.turned(name + "_rod", [(k - 0.5 * r, 0.56 * r), (L, 0.56 * r)], a, M["chrome"], tuple(d), n=n - 4)]
    side = d.cross(Vector((0, 1, 0.1)) if abs(d.y) < 0.8 else Vector((1, 0, 0))).normalized()
    for p in (a, b) if bc.DETAIL > 0.6 else ():
        out.append(rod(f"{name}_eye{0 if p is a else 1}", p - side * 1.15 * r, p + side * 1.15 * r, 1.05 * r, M["frame"], n=n - 2))
    return out


def nozzle(name, at, axis, r, L, M, bell="frame", glow="glow", ribs=16, n=36):
    """A thruster: throat, ribbed bell, scorched inside, the burner's light far down in it."""
    n = ip.fewer(n, 12)
    rib = lambda a, i: 0.030 * r * (math.cos(ribs * a) > 0.2) if i in (5, 6) else 0.0     # noqa: E731
    prof = [(-0.10 * L, 0.45 * r), (0.0, 0.62 * r), (0.10 * L, 0.66 * r), (0.13 * L, 0.56 * r), (0.24 * L, 0.60 * r), (0.30 * L, 0.70 * r), (0.90 * L, 0.99 * r), (0.93 * L, 1.05 * r), (L, 1.05 * r), (L, 0.94 * r)]
    d = Vector(axis).normalized()
    out = [cp.turned(name, prof, at, M[bell], tuple(d), n=max(n, 2 * ribs) if bc.DETAIL > 0.6 else n, wave=rib if bc.DETAIL > 0.6 else None, sharp=26),
           cp.turned(name + "_in", [(L, 0.945 * r), (0.55 * L, 0.70 * r), (0.32 * L, 0.52 * r), (0.32 * L, 0.02 * r)], at, M["dark"], tuple(d), n=n, sharp=40)]
    cp_ = cp.turned(name + "_fire", [(0.34 * L, 0.40 * r), (0.38 * L, 0.34 * r), (0.38 * L, 0.02 * r)], at, M[glow], tuple(d), n=max(10, n // 2), sharp=40)
    for o in out[1:]:                                        # (an inside: the light comes from where it opens to)
        face_to(o, Vector(at) + d * 3 * L)
    return out + [cp_]


def face_to(obj, p):
    """Turn a piece's faces so that they look toward the point p."""
    p = Vector(p)
    if sum((p - f.center).dot(f.normal) * f.area for f in obj.data.polygons) < 0:
        obj.data.flip_normals()
    return obj


def lens(name, at, axis, r, M, glow="glow", rim="frame", n=28, depth=0.5):
    """An eye of the machine: a stepped rim, dark glass, a lit iris."""
    d = Vector(axis).normalized()
    h = depth * r
    return [cp.turned(name, [(-h, 0.90 * r), (-h, 1.18 * r), (0.55 * h, 1.18 * r), (0.75 * h, 1.10 * r), (0.75 * h, 0.96 * r), (0.35 * h, 0.90 * r), (0.35 * h, 0.80 * r)], at, M[rim], tuple(d), n=n, sharp=26),
            cp.turned(name + "_glass", [(0.20 * h, 0.90 * r), (0.45 * h, 0.72 * r), (0.60 * h, 0.52 * r)], at, M["glass"], tuple(d), n=n, sharp=60),
            cp.turned(name + "_iris", [(0.54 * h, 0.56 * r), (0.70 * h, 0.48 * r), (0.80 * h, 0.28 * r), (0.84 * h, 0.02 * r)], at, M[glow], tuple(d), n=n, sharp=60)]


def louvre(name, M4, w, h, n, M, mat="frame", slat=None, depth=0.018, tilt=38):
    """A vent looking toward -y of its frame: a surround with dark behind it and n slats; w, h: half sizes."""
    P = [(-w, -h), (w, -h), (w, h), (-w, h)]
    out = [plate(name, P, depth + 0.004, M[mat], M4, bevel=0.003, seg=1, panels=[dict(at="top", edge=0.16 * min(w, h) + 0.002, depth=depth, mat=M["dark"])])]
    m = 0.16 * min(w, h) + 0.004
    for k in range(n):
        z = -h + m + (2 * h - 2 * m) * (k + 0.5) / n
        t = (h - m) / n
        S = M4 @ Mv(0, 0.42 * depth, z) @ Turn(x=-tilt)
        q = 0.62 * depth
        out.append(hull(f"{name}_s{k}", [(-0.16 * t, [(-w + m, -q), (w - m, -q), (w - m, q), (-w + m, q)]), (0.16 * t, [(-w + m, -q), (w - m, -q), (w - m, q), (-w + m, q)])], M[slat or mat], S, bevel=0.0))
    return out


def bolts(name, obj, points, way, r, mat, n=8):
    """Bolt heads seated on `obj`: each is dropped from a point along `way` until it meets the surface, and stands square to it."""
    if bc.DETAIL < 0.6:
        return []
    from mathutils.bvhtree import BVHTree
    me = obj.data
    tree = BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(f.vertices) for f in me.polygons])
    out, way = [], Vector(way).normalized()
    for k, p in enumerate(points):
        q, nrm, _, _ = tree.ray_cast(Vector(p), way)
        if q is None:
            continue
        nrm = nrm if nrm.dot(way) < 0 else -nrm
        out.append(cp.turned(f"{name}{k}", [(-0.3 * r, r), (0.38 * r, r), (0.55 * r, 0.80 * r), (0.55 * r, 0.42 * r), (0.30 * r, 0.36 * r), (0.30 * r, 0.02 * r)], q, mat, tuple(nrm), n=n, sharp=30))
    return out


def lit(name, obj, points, way, w, mat, steps=6, lift=0.0012):
    """A strip of light let into `obj`: the line through `points` is dropped along `way` onto the surface. w: its width."""
    from mathutils.bvhtree import BVHTree
    me = obj.data
    tree = BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(f.vertices) for f in me.polygons])
    P, way, on = [Vector(p) for p in points], Vector(way).normalized(), []
    steps = ip.fewer(steps, 2)
    for a, b in zip(P, P[1:]):
        for k in range(steps + (b is P[-1])):
            q, n, _, _ = tree.ray_cast(a.lerp(b, k / steps), way)
            if q is not None:
                on.append((q, n if n.dot(way) < 0 else -n))
    if len(on) < 2:
        return []
    bm, rows = bmesh.new(), []
    for i, (q, n) in enumerate(on):
        d = (on[min(i + 1, len(on) - 1)][0] - on[max(i - 1, 0)][0]).normalized()
        x = d.cross(n).normalized() * 0.5 * w
        rows.append([bm.verts.new(q + x - n * 0.002), bm.verts.new(q + x * 0.8 + n * lift), bm.verts.new(q - x * 0.8 + n * lift), bm.verts.new(q - x - n * 0.002)])
    for a, b in zip(rows, rows[1:]):
        for j in range(3):
            bm.faces.new((a[j], b[j], b[j + 1], a[j + 1]))
    bm.normal_update()
    if sum(f.normal.dot(way) * f.calc_area() for f in bm.faces) > 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    o = bc.mesh_from_bmesh(name, bm)
    o.data.materials.append(mat)
    bc.shade(o, True, 30)
    return [o]


def rows(M4, xs, zs, y=-0.3):
    """Points of a frame, a grid of them out in front of it: what bolts() drops from."""
    return [M4 @ Vector((x, y, z)) for x in xs for z in zs]


def cable(name, pts, r, mat, n=24, sides=8, ribs=0):
    """A hose along a smooth line through pts; ribs: how many rings it is wound with."""
    P = ip.smooth(pts, n if not ribs else max(n, 2 * ribs))
    rr = r if not ribs or bc.DETAIL < 0.6 else np.where(np.arange(len(P)) % 2, r, 0.78 * r)
    return fp.rope(name, P, rr, mat, sides=sides)


def bellows(name, a, b, r, mat, folds=5, n=30, squash=1.0):
    """A folded rubber sleeve from a to b."""
    a, b = Vector(a), Vector(b)
    L = (b - a).length
    folds = folds if bc.DETAIL > 0.6 else max(3, folds // 2)
    prof = []
    for k in range(folds):
        prof += [(L * (k + 0.10) / folds, 0.86 * r), (L * (k + 0.38) / folds, r), (L * (k + 0.62) / folds, r), (L * (k + 0.90) / folds, 0.86 * r)]
    o = cp.turned(name, prof, (0, 0, 0), mat, (0, 0, 1), n=n, sharp=60)
    if squash != 1.0:
        for v in o.data.vertices:
            v.co.y *= squash
    o.data.transform(At(a, b - a))
    return o


def share(obj, a, b, lo, hi):
    """Weights running from bone a (at height lo and below) to bone b (at hi and above)."""
    ga, gb = obj.vertex_groups.new(name=a), obj.vertex_groups.new(name=b)
    for v in obj.data.vertices:
        t = min(1.0, max(0.0, (v.co.z - lo) / (hi - lo)))
        t = t * t * (3 - 2 * t)
        ga.add([v.index], 1 - t, "REPLACE")
        gb.add([v.index], t, "REPLACE")
    return obj


# ---- hands ---------------------------------------------------------------------------------------------------------------------------------------
def fist(name, wrist, c, u, sx, M, r=0.024, size=1.0, shell="white", joint="frame"):
    """A machine's hand closed round a handle of radius r that runs along u (the thumb's side) through c; sx: 1 his left, -1 his right."""
    w, c, u = Vector(wrist), Vector(c), Vector(u).normalized()
    p = w - c
    p = (p - u * p.dot(u)).normalized()                      # toward the wrist
    f, l = -p, u.cross(p) * -sx                              # onward, and out to the back of the hand
    t, pitch = 0.0270 * size, 0.0310 * size
    R = (r + 0.52 * t) / 0.80
    at = lambda a, h: c + (f * math.sin(math.radians(a)) + l * math.cos(math.radians(a))) * R + u * h      # noqa: E731
    out = []

    def phalanx(nm, a, b, wide, thick, mat, away, taper=0.88):
        d = b - a
        L = d.length
        q = [(-0.10 * L, cut(0.5 * wide, -0.5 * thick, 0.5 * thick, 0.22 * thick)), (0.86 * L, cut(0.5 * wide * taper, -0.5 * thick, 0.42 * thick, 0.22 * thick)), (1.06 * L, cut(0.5 * wide * taper * 0.86, -0.36 * thick, 0.34 * thick, 0.16 * thick))]
        return hull(nm, q, mat, At(a, d, away), bevel=0.0022, seg=1)
    turns = (32, 104, 172, 236)
    for k in range(4):
        h = (k - 1.5) * -pitch
        P = [at(a, h) for a in turns]
        slim = 0.94 if k == 3 else 1.0
        for i, (a, b) in enumerate(zip(P, P[1:])):
            mid = (a + b) / 2 - c - u * h
            out.append(phalanx(f"{name}_f{k}{i}", a, b, 0.88 * pitch * slim, t * (1.0 - 0.07 * i), M[shell] if i < 2 else M[joint], mid))
        for i in (0, 1, 2) if bc.DETAIL > 0.6 else (0,):
            out.append(rod(f"{name}_k{k}{i}", P[i] - u * 0.47 * pitch * slim, P[i] + u * 0.47 * pitch * slim, 0.50 * t, M[joint], n=10))
    # palm: from the wrist to the knuckles, a guard on its back
    K = at(turns[0], 0.0)
    a = w + f * 0.012 * size
    d = K - a
    L = d.length
    out.append(hull(f"{name}_palm", [(0.0, cut(0.036 * size, -0.026 * size, 0.026 * size, 0.012 * size)), (0.35 * L, cut(0.058 * size, -0.024 * size, 0.024 * size, 0.010 * size)), (0.96 * L, cut(0.063 * size, -0.019 * size, 0.020 * size, 0.008 * size))],
                    M[joint], At(a, d, l) @ Turn(z=0), bevel=0.003))
    G = At(a + l * 0.022 * size, d, l)
    out.append(hull(f"{name}_guard", [(0.10 * L, cut(0.040 * size, -0.014 * size, 0.008 * size, 0.010 * size)), (0.55 * L, cut(0.060 * size, -0.018 * size, 0.008 * size, 0.012 * size)), (1.02 * L, cut(0.058 * size, -0.010 * size, 0.008 * size, 0.008 * size))],
                    M[shell], G, bevel=0.003, seams=[((0, 0, 0.62 * L), (0, 0, 1), lambda q, n: n.y < -0.6)]))
    # thumb, over the first finger
    h = 2.05 * pitch
    T = [c + p * 1.15 * R + l * 0.25 * R + u * (h - 0.35 * pitch), c + p * 0.62 * R - l * 0.98 * R + u * h, c + f * 0.40 * R - l * 1.02 * R + u * (h - 0.10 * pitch), c + f * 0.95 * R - l * 0.35 * R + u * (h - 0.25 * pitch)]
    for i, (a, b) in enumerate(zip(T, T[1:])):
        mid = (a + b) / 2 - c
        out.append(phalanx(f"{name}_t{i}", a, b, 1.02 * pitch, t, M[shell] if i != 2 else M[joint], mid - u * mid.dot(u)))
        out.append(rod(f"{name}_tk{i}", a - u * 0.50 * pitch, a + u * 0.50 * pitch, 0.52 * t, M[joint], n=10))
    return out


# ---- pictures ------------------------------------------------------------------------------------------------------------------------------------
def words(p, text, x, y, h, colour, font="DejaVuSans-Bold", spread=0.0, lean=0.0):
    """Lettering on an anime_parts.Picture: centred at (x, y), h high (fractions of its height)."""
    from PIL import Image, ImageDraw, ImageFont
    W, H = p.w * 2, p.h * 2
    ft = ImageFont.truetype(f"/usr/share/fonts/truetype/dejavu/{font}.ttf", max(8, int(h * H * 1.34)))
    im = Image.new("L", (W, H))
    d = ImageDraw.Draw(im)
    gap = spread * h * H
    wide = sum(d.textlength(c, font=ft) + gap for c in text) - gap
    q = x * W - wide / 2
    for c in text:
        d.text((q, (1 - y) * H), c, fill=255, font=ft, anchor="lm")
        q += d.textlength(c, font=ft) + gap
    if lean:
        im = im.transform((W, H), Image.AFFINE, (1, lean, -lean * (1 - y) * H, 0, 1, 0), Image.BILINEAR)
    p.lay(np.asarray(im.resize((p.w, p.h), Image.BOX)) / 255.0, colour)


def stripes(p, box, colours, pitch=0.16, lean=1.0):
    """Hazard stripes in box = (u0, v0, u1, v1)."""
    U, W = p.grid()
    inside = (U > box[0]) & (U < box[2]) & (W > box[1]) & (W < box[3])
    k = p.w / p.h
    s = ((U * k + lean * W) / pitch) % 1.0
    p.lay(inside * 1.0, colours[0])
    e = 0.5 - np.abs(s - 0.5)
    p.lay(inside * np.clip((e - 0.25) * p.h * pitch * 0.7 + 0.5, 0, 1), colours[1])


# ---- poses ---------------------------------------------------------------------------------------------------------------------------------------
def level(arm, side, rest, f, point, way, up, pole, frame="chest"):
    """A hand on a weapon that is to point along `way`, its top toward `up`. rest: (wrist, grip, the grip's axis, the way the barrel points), all as
    built; point, way, up and pole as seen from `frame` in the rest pose, or in the world (None)."""
    import anime_parts as ap
    wrist, grip, axis, bore = rest
    point, way, up, pole = Vector(point), Vector(way).normalized(), Vector(up), Vector(pole)
    bpy.context.scene.frame_set(f)
    if frame:
        T = arm.pose.bones[frame].matrix.to_3x3() @ arm.data.bones[frame].matrix_local.to_3x3().inverted()
        way, up, pole, point = T @ way, T @ up, T @ pole, ap.on(arm, frame, f, point)
    R = ap.frame_of(way, up) @ ap.frame_of(bore, axis).inverted()
    ap.reach(arm, side, f, point + R @ (wrist - grip), wrist, pole)
    ap.turn(arm, f"hand.{side}", f, R)


def stand(arm, J, f, drop=0.0, fwd=0.0, feet=None, apart=0.0):
    """Hips `drop` lower and `fwd` forward with the feet where they stand. feet: side -> (back, up, degrees the heel is raised) from there."""
    P = arm.pose.bones
    bc.key_loc(P["hips"], f, (0, -drop, fwd))
    way = lambda a, b: math.atan2(b[0] - a[0], a[1] - b[1])                          # noqa: E731  (0: straight down, < 0: forward)
    for s, sx in (("L", 1), ("R", -1)):
        hp, kn, an = ((Vector(J[f"{k}.{s}"])[1], Vector(J[f"{k}.{s}"])[2]) for k in ("hip", "knee", "ankle"))
        dy, dz, pitch = (feet or {}).get(s, (0, 0, 0))
        a, b = (hp[0] - fwd, hp[1] - drop), (an[0] + dy, an[1] + dz)
        l1, l2, d = math.dist(hp, kn), math.dist(kn, an), math.dist(a, b)
        d = min(d, 0.999 * (l1 + l2))
        t1 = way(a, b) - math.acos(max(-1.0, min(1.0, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))))
        t2 = way((a[0] + l1 * math.sin(t1), a[1] - l1 * math.cos(t1)), b)
        th, sh = math.degrees(t1 - way(hp, kn)), math.degrees(t2 - way(kn, an))
        bc.key_rot(P[f"thigh.{s}"], f, x=th, z=-apart * sx)
        bc.key_rot(P[f"shin.{s}"], f, x=sh - th)
        bc.key_rot(P[f"foot.{s}"], f, x=pitch - sh, z=apart * sx)


def wings(arm, f, lift, sweep=0.0, bone="wing"):
    """Both wings raised out to the sides by `lift` degrees and drawn back by `sweep`, as seen from the chest."""
    import anime_parts as ap
    bpy.context.scene.frame_set(f)
    T = arm.pose.bones["chest"].matrix.to_3x3() @ arm.data.bones["chest"].matrix_local.to_3x3().inverted()
    for s, sx in (("L", 1), ("R", -1)):
        ap.turn(arm, f"{bone}.{s}", f, T @ (Turn(z=sweep * sx) @ Turn(y=-lift * sx)).to_3x3())
