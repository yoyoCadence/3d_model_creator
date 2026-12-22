"""璃音's own face details (R25): eyes, lashes, lids, brows and skin.

The base head is a closed face; the eyes, lids and lashes are thin shells lying just in front of it. Up to R24
they were the study's shells, recoloured and warped: a lid line falling steeply to the nose (a glare), a
straight cut from the outer corner, blunt strips for brows, and a skin map with tan sides and another
character's fringe shadow. Here

- rebuild_eyes(): white and iris, upper lash line, lower line, double-lid crease and brows drawn from curves on
  the face's own surface, and lids that close along the lower curve (the mesh keeps its keys and actions)
- Skin: a painted map for the head (cylinder about the neck's axis): porcelain with rose shadows, the fringe's
  shadow traced per texel, blush, lid tint, nose and lips; and the same colours for the lids and the neck
"""
from __future__ import annotations

import math

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

X0 = 0.001                       # the face's centre line (the base head is that much off zero)
INNER, OUTER = 0.0096, 0.0360    # the eye's corners, from the centre line
# the eye opening, corner to corner: (u from the inner corner, height)
TOP = [(0, 0.8762), (0.07, 0.8788), (0.18, 0.8816), (0.33, 0.8839), (0.48, 0.8850), (0.64, 0.8848), (0.79, 0.8832), (0.91, 0.8809), (1, 0.8786)]
BOT = [(0, 0.8762), (0.08, 0.8743), (0.20, 0.8722), (0.35, 0.8704), (0.50, 0.8695), (0.65, 0.8695), (0.80, 0.8709), (0.92, 0.8742), (1, 0.8786)]
IRIS = dict(x=0.0222, z=0.8776, r=0.0086)
LASH = "#1b2140"
LASH_SOFT = "#4a4f7c"
LOWER = "#8f6a7c"
CREASE = "#c98f8e"
BROW = "#7c87ad"

LIT, SHADE, DEEP = "#ffe2d6", "#f2c0b9", "#d9999d"     # porcelain, rose shadow, the shadow under the jaw
BLUSH, LIP, LID, SLIT = "#f79f9f", "#e58f92", "#da98a8", "#a04b55"


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def srgb(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))


def lin(c):
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def gam(c):
    return tuple(12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055 for x in c)


def spline(pts):
    """Smooth curve through (u, value) points: monotone-ish cubic Hermite with finite-difference slopes."""
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    d = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(len(xs) - 1)]
    m = [d[0]] + [(d[i - 1] * (xs[i + 1] - xs[i]) + d[i] * (xs[i] - xs[i - 1])) / (xs[i + 1] - xs[i - 1]) for i in range(1, len(d))] + [d[-1]]

    def f(x):
        if x <= xs[0]:
            return ys[0] + m[0] * (x - xs[0])
        if x >= xs[-1]:
            return ys[-1] + m[-1] * (x - xs[-1])
        i = next(k for k in range(len(d)) if x <= xs[k + 1])
        h = xs[i + 1] - xs[i]
        t = (x - xs[i]) / h
        return (ys[i] * (1 + 2 * t) * (1 - t) ** 2 + m[i] * h * t * (1 - t) ** 2
                + ys[i + 1] * t * t * (3 - 2 * t) + m[i + 1] * h * t * t * (t - 1))
    return f


top, bot = spline(TOP), spline(BOT)


def closed(u):
    """Where the lash line comes to rest when the eye is shut: on the lower curve."""
    return bot(u) + 0.0002


def flat_material(m, name=None, image=None):
    """Unlit: vertex colour, times an image if given (the form the exporter writes as KHR_materials_unlit)."""
    if name:
        m.name = name
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    colour = vcol.outputs["Color"]
    if image:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = image
        mx = nt.nodes.new("ShaderNodeMix")
        mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
        mx.inputs["Factor"].default_value = 1.0
        nt.links.new(tex.outputs["Color"], mx.inputs["A"])
        nt.links.new(vcol.outputs["Color"], mx.inputs["B"])
        colour = mx.outputs["Result"]
    emit = nt.nodes.new("ShaderNodeEmission")
    lp = nt.nodes.new("ShaderNodeLightPath")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    ms = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(colour, emit.inputs["Color"])
    nt.links.new(lp.outputs["Is Camera Ray"], ms.inputs["Fac"])
    nt.links.new(tr.outputs["BSDF"], ms.inputs[1])
    nt.links.new(emit.outputs["Emission"], ms.inputs[2])
    nt.links.new(ms.outputs["Shader"], out.inputs["Surface"])
    return m


def tree_of(ob):
    me = ob.data
    return BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])


class Surface:
    """y of the face at (x, z), seen from the front, with the shells' distance in front of it."""

    def __init__(self, head):
        self.tree = tree_of(head)

    def face(self, x, z):
        hit = self.tree.ray_cast(Vector((x, -0.3, z)), Vector((0, 1, 0)))
        return hit[0].y if hit[0] is not None else -0.03

    def eye(self, x, z):
        """The eyeball's shell: up to 1.4 mm (of a 1.66 m figure: 2.3) proud of the socket in the middle."""
        u = (abs(x - X0) - INNER) / (OUTER - INNER)
        t, b = top(min(1, max(0, u))), bot(min(1, max(0, u)))
        v = (z - b) / max(1e-5, t - b)
        dome = max(0.0, 4 * v * (1 - v)) * smooth(u / 0.25) * smooth((1 - u) / 0.25)
        return self.face(x, z) - 0.0004 - 0.0012 * dome


class Shell:
    """Quads added to a shape-keyed mesh: every vertex carries its place in every key."""

    def __init__(self, ob, keys):
        self.ob, self.me = ob, ob.data
        self.bm = bmesh.new()
        self.bm.from_mesh(self.me)
        bmesh.ops.delete(self.bm, geom=self.bm.verts[:], context="VERTS")
        self.byte = self.me.color_attributes["Col"].data_type == "BYTE_COLOR"      # bmesh hands those out raw, in sRGB
        self.col = (self.bm.loops.layers.color if self.byte else self.bm.loops.layers.float_color)["Col"]
        self.uv = self.bm.loops.layers.uv.verify()
        self.deform = self.bm.verts.layers.deform.verify()
        self.shapes = {k: self.bm.verts.layers.shape.get(k) for k in keys}
        self.basis = self.bm.verts.layers.shape.get("Basis")
        self.head = next(g.index for g in ob.vertex_groups if g.name.lower() == "head")

    def vert(self, p, **keys):
        v = self.bm.verts.new(p)
        v[self.deform][self.head] = 1.0
        if self.basis:
            v[self.basis] = p
        for k, lay in self.shapes.items():
            if lay:
                v[lay] = keys.get(k, p)
        return v

    def quad(self, vs, mat, colours, uvs=None):
        a, b, c = vs[0].co, vs[1].co, vs[2].co
        if (b - a).cross(c - a).y > 0:                              # every shell faces forward
            vs, colours = vs[::-1], colours[::-1]
            uvs = uvs[::-1] if uvs else None
        f = self.bm.faces.new(vs)
        f.material_index = mat
        f.smooth = True
        for i, l in enumerate(f.loops):
            l[self.col] = (*(gam(colours[i]) if self.byte else colours[i]), 1.0)
            if uvs:
                l[self.uv].uv = uvs[i]

    def grid(self, rows, mat, colours, uvs=None):
        for i, (A, B) in enumerate(zip(rows, rows[1:])):
            for k in range(len(A) - 1):
                self.quad([A[k], A[k + 1], B[k + 1], B[k]], mat, [colours[i][k], colours[i][k + 1], colours[i + 1][k + 1], colours[i + 1][k]],
                          [uvs[i][k], uvs[i][k + 1], uvs[i + 1][k + 1], uvs[i + 1][k]] if uvs else None)

    def done(self):
        self.bm.to_mesh(self.me)
        self.bm.free()
        self.me.update()


def mixc(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def rebuild_eyes(objs, paint_eye, tex, span):
    """paint_eye(n, cx, cz, r, outline) draws one eye's square (build_rinne.py)."""
    import numpy as np
    eyes, lids = objs["Eyes"], objs["Eyelids"]
    surf = Surface(objs["Head"])
    width = OUTER - INNER

    def X(side, u):
        return X0 + side * (INNER + width * u)
    # --- the painted atlas, on the new outlines
    us = np.linspace(0, 1, 81)
    atlas = np.ones((tex, 2 * tex, 4), np.float32)
    for side in (1, -1):
        xs = np.array([X(side, u) for u in us])
        o = np.argsort(xs)
        outline = dict(x=xs[o], top=np.array([top(u) for u in us])[o], bot=np.array([bot(u) for u in us])[o])
        half = slice(tex, 2 * tex) if side > 0 else slice(0, tex)
        atlas[:, half, :3] = paint_eye(tex, X0 + side * IRIS["x"], IRIS["z"], IRIS["r"], outline)
    im = bpy.data.images.new("Ice eyes", 2 * tex, tex, alpha=False)
    im.pixels.foreach_set(atlas.ravel())
    im.pack()
    me = eyes.data
    ink = next(i for i, m in enumerate(me.materials) if "ink" in m.name)
    ocular = next(i for i, m in enumerate(me.materials) if "ocular" in m.name)
    flat_material(me.materials[ocular], "Ice ocular pigments", im)
    flat_material(me.materials[ink], "Iris ink")
    # --- white and iris
    s = Shell(eyes, ("BrowLift", "BrowFocus"))
    white = (1.0, 1.0, 1.0)
    for side in (1, -1):
        cx = X0 + side * IRIS["x"]
        rows, uvs = [], []
        for r in range(23):
            v = r / 22
            row, uv = [], []
            for k in range(49):
                u = 0.5 - 0.5 * math.cos(math.pi * k / 48)
                x, z = X(side, u), bot(u) + (top(u) - bot(u)) * v
                row.append(s.vert(Vector((x, surf.eye(x, z), z))))
                uv.append(((0.5 + (x - cx) / (2 * span) + (1 if side > 0 else 0)) / 2, 0.5 + (z - IRIS["z"]) / (2 * span)))
            rows.append(row)
            uvs.append(uv)
        s.grid(rows, ocular, [[white] * 49] * 23, uvs)

    def ribbon(sh, side, centre, w, mat, colour, lift, key=None, n=48, u0=0.0, u1=1.0, up=0.5):
        """A stroke along z = centre(u), w(u) wide (`up`: the share above the line)."""
        rows, cols = [], []
        for part in (-(1 - up), 0.0, up):
            row, cs = [], []
            for k in range(n + 1):
                t = k / n
                u = u0 + (u1 - u0) * t
                e = 0.004
                dx, dz = X(side, u + e) - X(side, u - e), centre(u + e) - centre(u - e)
                ln = math.hypot(dx, dz)
                nx, nz = -dz / ln * side, abs(dx) / ln
                x, z = X(side, u) + nx * w(t) * part, centre(u) + nz * w(t) * part
                p = Vector((x, surf.eye(x, z) - lift, z))
                row.append(sh.vert(p, **(key(p, u, w(t) * part) if key else {})))
                cs.append(colour(t))
            rows.append(row)
            cols.append(cs)
        sh.grid(rows, mat, cols)
    # --- the lower line (soft, darker toward the outer corner), the crease, the brows
    lower, soft, crease, brow = (lin(srgb(c)) for c in (LOWER, LASH_SOFT, CREASE, BROW))
    skin = lin(srgb(LIT))
    for side in (1, -1):
        ribbon(s, side, lambda u: bot(u) - 0.00005, lambda t: 0.00016 + 0.00052 * smooth((t - 0.25) / 0.6) * (1 - 0.4 * smooth((t - 0.9) / 0.1)),
               ink, lambda t: mixc(mixc(skin, lower, 0.75), soft, smooth((t - 0.35) / 0.5)), 0.0002, u0=0.05, u1=1.0, up=0.35)
        for u, ln, ang in ((0.76, 0.0017, -52), (0.86, 0.0021, -38), (0.94, 0.0019, -22)):         # lower lashes
            spike(s, surf, X(side, u), bot(u) - 0.0002, side, ang, ln, 0.00034, ink, soft, 0.0003, curve=-22)
        ribbon(s, side, lambda u: top(u) + 0.0034 * smooth((u + 0.02) / 0.22) ** 0.6 * (1 - 0.30 * smooth((u - 0.55) / 0.45)),
               lambda t: 0.00042 * smooth(t / 0.25) * smooth((1 - t) / 0.30), ink, lambda t: crease, 0.0001, u0=0.10, u1=1.03)
        arch = spline([(-0.06, 0.8951), (0.10, 0.8961), (0.35, 0.8973), (0.60, 0.8978), (0.85, 0.8967), (1.10, 0.8940)])

        def brow_keys(p, u, off):
            inner = 1 - smooth((u - 0.0) / 0.6)
            return {"BrowLift": p + Vector((0, 0.0002, 0.0020)), "BrowFocus": p + Vector((-side * 0.0008 * inner, 0, -0.0022 * inner))}
        ribbon(s, side, arch, lambda t: 0.00185 * min(1.0, t / 0.10) ** 0.5 * (0.72 + 0.28 * smooth(t / 0.35)) * (1 - smooth((t - 0.32) / 0.70)) ** 0.8 + 0.00003,
               ink, lambda t: mixc(brow, skin, 0.30 * (1 - smooth(t / 0.18)) + 0.10 * smooth((t - 0.6) / 0.4)), 0.0003, key=brow_keys, u0=-0.05, u1=1.08)
    s.done()
    # --- the lids: skin folded away behind the lash line, drawn down over the eye when it shuts; and the lashes
    me = lids.data
    pig = next(i for i, m in enumerate(me.materials) if "pigment" in m.name)
    lash = next(i for i, m in enumerate(me.materials) if "ashes" in m.name)
    flat_material(me.materials[pig])
    flat_material(me.materials[lash], "Slate lashes")
    s = Shell(lids, ("Blink", "HalfBlink"))
    dark, tint = lin(srgb(LASH)), lin(srgb("#3c4478"))

    def w_top(t):                                                    # the lash line: fine at the nose, full over the outer third
        return (0.00045 + 0.00165 * smooth((t - 0.05) / 0.60)) * (0.15 + 0.85 * smooth(t / 0.10)) - 0.0008 * smooth((t - 0.82) / 0.18)

    def shut(p, u, off, share=1.0):
        z = p.z + (closed(u) - top(u)) * share
        return Vector((p.x, min(p.y, surf.eye(p.x, z) - 0.0012), z))

    def lash_key(p, u, off):
        uu = min(1.0, max(0.0, u))
        thin = -off * 0.25
        return {"Blink": shut(p, uu, off) + Vector((0, 0, thin)), "HalfBlink": shut(p, uu, off, 0.5)}
    for side in (1, -1):
        rows = []
        R = 8
        for r in range(R + 1):
            v = r / R
            row = []
            for k in range(49):
                u = k / 48
                x = X(side, u)
                z = top(u) - 0.0001 + v * 0.6 * w_top(u)
                p = Vector((x, surf.eye(x, z) - 0.0005, z))

                def lid(share):
                    zc = z + (closed(u) - top(u)) * share * (1 - v)
                    return Vector((x, surf.eye(x, zc) - 0.0007, zc))
                row.append(s.vert(p, Blink=lid(1.0), HalfBlink=lid(0.5)))
            rows.append(row)
        s.grid(rows, pig, [[skin] * 49] * (R + 1))
        # past the outer corner the line runs on into a small wing
        end = spline(TOP + [(1.045, 0.87795), (1.10, 0.8784)])
        ribbon(s, side, end, lambda t: w_top(min(1.0, t * 1.10)) * (1 - smooth((t - 0.90) / 0.10) ** 1.2) + 0.00003, lash,
               lambda t: mixc(tint, dark, smooth(t / 0.35)), 0.0010, key=lash_key, n=60, u0=0.0, u1=1.10, up=0.68)
        for u, ln, ang, wide in ((0.80, 0.0046, 30, 0.0016), (0.90, 0.0064, 16, 0.0019), (0.99, 0.0072, 2, 0.0019)):
            spike(s, surf, X(side, u), top(u) + 0.0004, side, ang, ln, wide, lash, dark, 0.0011, curve=38, n=8,
                  key=lambda p, u=u: {"Blink": flip(p, X(side, u), top(u), closed(u), surf), "HalfBlink": p + Vector((0, 0, (closed(u) - top(u)) * 0.5))})
    s.done()
    print("RINNE eyes: %.4f wide, %.4f tall, corners rise %.1f deg" % (width, max(top(u) - bot(u) for u in us),
                                                                         math.degrees(math.atan2(TOP[-1][1] - TOP[0][1], width))))


def flip(p, x, z0, z1, surf):
    """An outer lash when the eye is shut: carried down with the lid and turned to point down and out."""
    dx, dz = p.x - x, p.z - z0
    q = Vector((x + dx, 0, z1 - dz * 0.55))
    q.y = min(surf.face(q.x, q.z) - 0.0012, p.y + 0.004)
    return q


def spike(sh, surf, x, z, side, ang, ln, wide, mat, colour, lift, curve=0.0, key=None, n=5):
    """One lash: a tapering stroke that curves as it leaves the lid."""
    left, right = [], []
    a = math.radians(ang)
    px, pz = x, z
    for i in range(n + 1):
        t = i / n
        dx, dz = side * math.cos(a), math.sin(a)
        w = wide * (1 - t) ** 0.85 / 2 + 0.00001
        for lst, sg in ((left, 1), (right, -1)):
            qx, qz = px - dz * w * sg, pz + dx * w * sg
            p = Vector((qx, surf.face(qx, qz) - 0.0006 - lift, qz))
            lst.append(sh.vert(p, **(key(p) if key else {})))
        px, pz = px + dx * ln / n, pz + dz * ln / n
        a += math.radians(curve) / n * (1 if ang > 0 else -1)
    sh.grid([left, right], mat, [[colour] * (n + 1)] * 2)


# the expression she stands with. The study was saved with Smile at 0.87 (Kurumi's smirk, twice as strong on
# her left) and the brows drawn together (BrowFocus 0.24): every round up to R24 wore them
REST = {"Smile": 0.30, "JawOpen": 0.0, "BrowLift": 0.0, "BrowFocus": 0.0}


def own_expression(objs):
    """Smile and JawOpen made the same on both sides, and every key set to her own resting value."""
    from mathutils.kdtree import KDTree
    keys = objs["Head"].data.shape_keys.key_blocks
    base = [d.co.copy() for d in keys["Basis"].data]
    kd = KDTree(len(base))
    for i, p in enumerate(base):
        kd.insert(p, i)
    kd.balance()
    pair = [kd.find(Vector((2 * X0 - p.x, p.y, p.z)))[1] for p in base]
    flip_x = Vector((-1, 1, 1))
    for name in ("Smile", "JawOpen"):
        move = [d.co - b for d, b in zip(keys[name].data, base)]
        for i, b in enumerate(base):
            keys[name].data[i].co = b + (move[i] + move[pair[i]] * flip_x) / 2
    for ob in (objs["Head"], objs["Eyes"]):
        for kb in ob.data.shape_keys.key_blocks:
            if kb.name in REST:
                kb.value = REST[kb.name]


MOUTH = {}                       # z of the line at the centre, its rise and half width (set by level_mouth)


def level_mouth(head, xc, half=0.0080, rise=0.0011):
    """The mouth made level and symmetric: the line through its coloured faces (slit and lips) is measured
    corner to corner, and the whole mouth moved onto z = rise * u^2, `half` wide each side of the centre.
    (R13 did this for the slit's middle only: the lips run a third further out, and kept their tilt.)
    Moves every shape key alike."""
    import numpy as np
    me = head.data
    col = me.color_attributes["Col"].data
    part = {me.loops[li].vertex_index for p in me.polygons for li in p.loop_indices
            if col[li].color[1] < 0.50 * col[li].color[0] and col[li].color[1] < 0.42
            and abs(p.center.x - xc) < 0.013 and 0.843 < p.center.z < 0.858 and p.center.y < -0.062}
    for it in range(3):
        P = np.array([(me.vertices[i].co.x, me.vertices[i].co.z) for i in part])
        x0, x1 = np.percentile(P[:, 0], 0.5), np.percentile(P[:, 0], 99.5)
        mid, h = (x0 + x1) / 2, (x1 - x0) / 2
        U = (P[:, 0] - mid) / h
        a, b, c, d = np.polyfit(U, P[:, 1], 3)[::-1]
        print("RINNE mouth: centre %.4f, half %.4f, right corner above the left by %.4f" % (mid, h, 2 * (b + d)))
        move = {}
        for v in me.vertices:
            x, y, z = v.co
            u = (x - mid) / h
            if y > -0.055 or abs(u) > 2.0:
                continue
            q = max(-1.1, min(1.1, u))
            line = a + b * q + c * q * q + d * q ** 3
            w = (1 - smooth((abs(u) - 1.1) / 0.8)) * math.exp(-(max(0.0, abs(z - line) - 0.0016) / 0.0030) ** 2)
            move[v.index] = Vector(((xc + q * half - (mid + q * h)) * w, 0, (a + rise * q * q - line) * w))
        for data in ([kb.data for kb in me.shape_keys.key_blocks] if me.shape_keys else []) + [me.vertices]:
            for i, m in move.items():
                data[i].co += m
    me.update()
    MOUTH.update(z=a, rise=rise, half=half)


# ---- skin -----------------------------------------------------------------------------------------------
class Skin:
    """The head's painted map: azimuth about the neck's axis (0 = front, + = her left) by height."""
    AZ, Z0, Z1 = 112.0, 0.822, 0.936
    W, H = 2048, 1024
    AXIS = (X0, -0.012)

    def __init__(self, objs, key):
        import numpy as np
        self.np = np
        self.key = Vector(key).normalized()
        head = objs["Head"]
        self.head = head
        self.tree = tree_of(head)
        names = [n for n in objs if n.startswith(("Bangs", "Side locks", "Hair mass"))]
        dg = bpy.context.evaluated_depsgraph_get()
        verts, faces = [], []
        for n in names:
            me = objs[n].evaluated_get(dg).to_mesh()
            base = len(verts)
            verts.extend(objs[n].matrix_world @ v.co for v in me.vertices)
            faces.extend(tuple(base + i for i in p.vertices) for p in me.polygons)
            objs[n].evaluated_get(dg).to_mesh_clear()
        self.hair = BVHTree.FromPolygons(verts, faces)
        self.paint()

    def uv(self, p):
        az = math.degrees(math.atan2(p.x - self.AXIS[0], -(p.y - self.AXIS[1])))
        return (0.5 + max(-self.AZ, min(self.AZ, az)) / (2 * self.AZ) * 0.998,
                max(0.002, min(0.998, (p.z - self.Z0) / (self.Z1 - self.Z0))))

    def paint(self):
        np = self.np
        w, h = self.W // 2, self.H // 2                              # light at half size, features at full size
        az = np.radians((np.arange(w) + 0.5) / w * 2 * self.AZ - self.AZ)
        zz = self.Z0 + (np.arange(h) + 0.5) / h * (self.Z1 - self.Z0)
        form, cast = np.ones((h, w)), np.zeros((h, w))
        P = np.zeros((h, w, 3))
        up = Vector((-0.18, -0.52, 0.83)).normalized()               # toward the light that throws the fringe's shadow
        mid = Vector((self.AXIS[0], self.AXIS[1], 0.880))
        for i in range(w):
            d = Vector((math.sin(az[i]), -math.cos(az[i]), 0))
            for j in range(h):
                o = Vector((self.AXIS[0], self.AXIS[1], zz[j]))
                hit = self.tree.ray_cast(o + d * 0.2, -d, 0.2)
                if hit[0] is None:
                    p, n = o + d * 0.05, d
                else:
                    p, n = hit[0], hit[1]
                P[j, i] = p
                soft = (n * 0.30 + (p - mid).normalized() * 0.70).normalized()   # an egg's light, not every dimple's
                form[j, i] = soft.dot(self.key)
                if zz[j] > 0.845:
                    q = p + n * 0.0008
                    near = self.hair.ray_cast(q, up, 0.022)[3]
                    if near is not None:
                        cast[j, i] = 1 - 0.55 * smooth((near - 0.004) / 0.018)

        def blur(a, r):
            k = np.exp(-(np.arange(-3 * r, 3 * r + 1) / r) ** 2 / 2)
            k /= k.sum()
            a = np.apply_along_axis(lambda m: np.convolve(np.pad(m, 3 * r, mode="edge"), k, "valid"), 0, a)
            return np.apply_along_axis(lambda m: np.convolve(np.pad(m, 3 * r, mode="edge"), k, "valid"), 1, a)
        form, cast = blur(form, 4), blur(cast, 2)

        def big(a):                                                  # to full size, bilinear
            ys, xs = (np.arange(self.H) + 0.5) / 2 - 0.5, (np.arange(self.W) + 0.5) / 2 - 0.5
            y0, x0 = np.clip(np.floor(ys).astype(int), 0, h - 2), np.clip(np.floor(xs).astype(int), 0, w - 2)
            fy, fx = np.clip(ys - y0, 0, 1)[:, None], np.clip(xs - x0, 0, 1)[None, :]
            if a.ndim == 3:
                fy, fx = fy[..., None], fx[..., None]
            A = a[y0][:, x0] * (1 - fx) + a[y0][:, x0 + 1] * fx
            B = a[y0 + 1][:, x0] * (1 - fx) + a[y0 + 1][:, x0 + 1] * fx
            return A * (1 - fy) + B * fy
        form, cast, P = big(form), big(cast), big(P)
        Xa, Z = (P[..., 0] - X0), P[..., 2]
        S = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))
        G = lambda x, z, sx, sz: np.exp(-((Xa - x) / sx) ** 2 - ((Z - z) / sz) ** 2)

        def mix(img, c, t):
            return img + (np.array(srgb(c)) - img) * np.clip(t, 0, 1)[..., None]
        img = np.empty((self.H, self.W, 3))
        img[:] = srgb(LIT)
        turned = 1 - S((form - 0.02) / 0.42)                          # the cheek and temple turning from the light
        img = mix(img, SHADE, 0.72 * turned)
        # blush, wide and low under the outer half of the eyes, and a breath of it on the nose and chin
        for sd in (1, -1):
            img = mix(img, BLUSH, 0.58 * G(sd * 0.0265, 0.8630, 0.0085, 0.0044))
        img = mix(img, BLUSH, 0.16 * G(0, 0.8625, 0.0050, 0.0040) + 0.10 * G(0, 0.8370, 0.0070, 0.0040))
        # a tint on the lids, strongest at the lash line, and a trace under the outer corner
        u = (np.abs(Xa) - INNER) / (OUTER - INNER)
        uc = np.clip(u, 0, 1)
        us = np.linspace(0, 1, 101)
        T = np.interp(uc, us, [top(q) for q in us])
        B = np.interp(uc, us, [bot(q) for q in us])
        inside = S((u + 0.12) / 0.25) * (1 - S((u - 0.95) / 0.22))
        img = mix(img, LID, 0.55 * inside * np.exp(-(np.maximum(0, Z - T) / 0.0034) ** 2 - (np.maximum(0, T - Z) / 0.0020) ** 2) * (0.35 + 0.65 * S(u / 0.7)))
        img = mix(img, LID, 0.30 * inside * S((u - 0.40) / 0.4) * np.exp(-(np.maximum(0, B - Z) / 0.0016) ** 2 - (np.maximum(0, Z - B) / 0.0016) ** 2))
        # the nose: a light on its tip, a small shadow under it on the side away from the light
        img = mix(img, DEEP, 0.55 * G(0.0011, 0.8556, 0.0019, 0.0008) + 0.20 * G(0.0024, 0.8590, 0.0018, 0.0026))
        img = mix(img, "#ffffff", 0.75 * G(-0.0006, 0.8622, 0.0010, 0.0013))
        # the lower lip's roundness: a soft shade below it, a light on it
        img = mix(img, SHADE, 0.24 * G(0, 0.8447, 0.0034, 0.0009))
        # the mouth (R26: painted; the modelled slit and lip had the mesh's steps along every edge)
        q = Xa / MOUTH["half"]
        m = np.clip(1 - q * q, 0, 1)
        line = MOUTH["z"] + MOUTH["rise"] * q * q
        ends = S((1.02 - np.abs(q)) / 0.05)
        cov = lambda lo, hi, a, b: S((Z - lo) / a + 0.5) * S((hi - Z) / b + 0.5) * ends
        img = mix(img, LIP, 0.30 * cov(line, line + 0.0011 * m ** 0.7 * (1 - 0.22 * np.exp(-(q / 0.13) ** 2)), 0.0002, 0.0007))
        img = mix(img, LIP, 0.78 * cov(line - 0.0022 * m ** 0.85, line, 0.0006, 0.0002))
        img = mix(img, "#fff4f0", 0.60 * G(-0.0009, MOUTH["z"] - 0.00115, 0.0014, 0.00032))
        half = 0.00005 + 0.00013 * m ** 0.6
        img = mix(img, SLIT, 0.95 * cov(line - half, line + half, 0.00016, 0.00016))
        # cast shadow of the fringe and the side locks: one clear tone
        img = mix(img, SHADE, 0.90 * cast)
        img = mix(img, DEEP, 0.18 * cast * turned)
        self.img = np.clip(img, 0, 1)
        white = 24                                                   # a clean corner for the parts under the hair
        self.img[-white:, :white] = 1.0
        self.white = ((white / 2) / self.W, 1 - (white / 2) / self.H)
        a = np.ones((self.H, self.W, 4), np.float32)
        a[..., :3] = self.img
        self.image = bpy.data.images.new("Rinne skin", self.W, self.H, alpha=False)
        self.image.pixels.foreach_set(a.ravel())
        self.image.pack()

    def at(self, p):
        """The painted colour at a point of the face (linear)."""
        u, v = self.uv(p)
        return lin(self.img[min(self.H - 1, int(v * self.H)), min(self.W - 1, int(u * self.W))])

    def dress_head(self, hairline, scalp):
        """Head UVs, colours and material. What is left to the vertex colours: the scalp under the hair, the
        shadow under the jaw (the map cannot hold a downward face) and the mouth, whose slit is modelled."""
        head, me = self.head, self.head.data
        col = me.color_attributes["Col"].data
        uv = me.uv_layers[0].data
        centre = Vector((X0, -0.012, max(v.co.z for v in me.vertices) - 0.058))
        under, hidden = {}, set()
        for v in me.vertices:
            d = v.co - centre
            az = math.degrees(math.atan2(d.x, -d.y))
            el = math.degrees(math.asin(max(-1.0, min(1.0, d.z / max(d.length, 1e-6)))))
            if el > hairline(az) - 2 and d.length > 0.045:
                hidden.add(v.index)
            under[v.index] = smooth((-v.normal.z - 0.42) / 0.36) if v.co.z < 0.868 else 0.0
        ring = [[] for _ in me.vertices]                             # the shadow's edge smoothed over the mesh
        for e in me.edges:
            ring[e.vertices[0]].append(e.vertices[1])
            ring[e.vertices[1]].append(e.vertices[0])
        for _ in range(14):
            under = {i: 0.4 * k + 0.6 * sum(under[j] for j in ring[i]) / max(1, len(ring[i])) for i, k in under.items()}
        deep = lin(srgb(DEEP))
        inside = {v.index for v in me.vertices if abs(v.co.x - X0) < 0.0105 and abs(v.co.z - MOUTH["z"]) < 0.0045 and v.co.y < -0.050
                  and self.tree.ray_cast(v.co + Vector((0, -0.0003, 0)), Vector((0, -1, 0)), 0.04)[0] is not None}
        for poly in me.polygons:
            away = all(i in hidden for i in poly.vertices)
            for li in poly.loop_indices:
                v = me.vertices[me.loops[li].vertex_index]
                if away:
                    uv[li].uv = self.white
                    col[li].color = (*scalp, 1.0)
                    continue
                uv[li].uv = self.uv(v.co)
                if v.index in inside:                                # behind the lips
                    skin = self.at(v.co)
                    col[li].color = (*(min(1.0, a / max(0.05, b)) for a, b in zip(lin(srgb(SLIT)), skin)), 1.0)
                    continue
                skin = self.at(v.co)                                 # shaded TO the shadow colour, not by it: the
                c = tuple(min(1.0, s / a) for s, a in zip(mixc(skin, deep, under[v.index]), skin))   # map may be in shade already
                if v.index in hidden:
                    c = scalp
                col[li].color = (*c, 1.0)
        m = me.materials[0].copy()
        me.materials[0] = flat_material(m, "Rinne porcelain", self.image)
        print("RINNE skin: map", self.W, "x", self.H, "vertices behind the lips", len(inside))

    def dress_lids(self, lids):
        me = lids.data
        pig = next(i for i, m in enumerate(me.materials) if "pigment" in m.name)
        col = me.color_attributes["Col"].data
        shut = me.shape_keys.key_blocks["Blink"].data
        tint, skin = lin(srgb(LID)), lin(srgb(LIT))
        for p in me.polygons:
            if p.material_index != pig:
                continue
            for li in p.loop_indices:
                i = me.loops[li].vertex_index
                u = min(1, max(0, (abs(me.vertices[i].co.x - X0) - INNER) / (OUTER - INNER)))
                z = shut[i].co.z
                low = 1 - smooth((z - closed(u)) / max(1e-4, (top(u) - closed(u)) * 0.8))
                col[li].color = (*mixc(skin, tint, 0.12 + 0.34 * low), 1.0)

    def neck_colour(self, light, jaw):
        """light: 1 lit .. 0 turned away; jaw: 0 .. 1 in the head's shadow."""
        lit, shade, deep = (lin(srgb(c)) for c in (LIT, SHADE, DEEP))
        return mixc(mixc(shade, lit, light), mixc(deep, shade, 0.35 * light), jaw)
