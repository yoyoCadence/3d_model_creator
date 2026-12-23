"""時崎狂三's flintlock pistol: a walnut stock with a brass butt, an octagonal barrel running out round, the lock on the right with a clock face for its plate.

Its own frame is the one staff.fist() gives for a shaft in the closed hand: origin in the middle of the fist, +Y up the grip (the thumb's side), +Z the way
the fingers point (the barrel), +X her left as she aims. Units: the figure is 1 m tall. Two materials with vertex colours, so two draw calls.
"""
from __future__ import annotations

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

STEEL, DARK, BRASS = (0.42, 0.42, 0.47), (0.020, 0.018, 0.022), (0.86, 0.56, 0.20)
LOW = 0.0070                                                 # how far the lock comes down over the fist (the table below has the fist's middle at LOW)
WALNUT, RED = (0.135, 0.036, 0.020), (0.55, 0.012, 0.030)


class Gun:
    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new("Col")

    def paint(self, faces, colour, metal, smooth=True):
        for f in faces:
            f.material_index, f.smooth = (0 if metal else 1), smooth
            for lp in f.loops:
                lp[self.col] = (*colour, 1.0)

    def sweep(self, pts, radii, colour, metal=True, n=12, side=(1, 0, 0), flat=0.0, square=1.0, smooth=True):
        """A body along pts; radii: one per point, or (across, up). square < 1: boxier than an ellipse."""
        pts, side = [Vector(p) for p in pts], Vector(side)
        rows = []
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            a = (side - t * side.dot(t)).normalized()
            b = t.cross(a)
            r = radii[i] if isinstance(radii[i], tuple) else (radii[i], radii[i])
            row = []
            for k in range(n):
                q = 2 * math.pi * (k + flat) / n
                c, s = math.cos(q), math.sin(q)
                c, s = (math.copysign(abs(v) ** square, v) for v in (c, s))
                row.append(self.bm.verts.new(p + a * r[0] * c + b * r[1] * s))
            rows.append(row)
        faces = [self.bm.faces.new((u[k], u[(k + 1) % n], v[(k + 1) % n], v[k])) for u, v in zip(rows, rows[1:]) for k in range(n)]
        self.paint(faces, colour, metal, smooth)
        self.paint([self.bm.faces.new(rows[0][::-1]), self.bm.faces.new(rows[-1])], colour, metal, False)
        return rows

    def ring(self, at, way, r, thick, colour, n=16, m=6):
        at, way = Vector(at), Vector(way).normalized()
        a = way.orthogonal().normalized()
        b = way.cross(a)
        rows = [[self.bm.verts.new(at + (a * math.cos(u) + b * math.sin(u)) * (r + thick * math.cos(v)) + way * thick * math.sin(v))
                 for v in (2 * math.pi * j / m for j in range(m))] for u in (2 * math.pi * i / n for i in range(n))]
        self.paint([self.bm.faces.new((rows[i][j], rows[(i + 1) % n][j], rows[(i + 1) % n][(j + 1) % m], rows[i][(j + 1) % m])) for i in range(n) for j in range(m)], colour, True)

    def ball(self, at, size, colour, metal=True, turn=0.0):
        made = bmesh.ops.create_uvsphere(self.bm, u_segments=12, v_segments=8, radius=1)["verts"]
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(Vector(at)) @ Matrix.Rotation(turn, 4, "X") @ Matrix.Diagonal((*size, 1)), verts=made)
        self.paint({f for v in made for f in v.link_faces}, colour, metal)

    def slab(self, outline, x0, x1, colour, bevel=0.0008):
        """A plate cut to an outline (z, y), between two x."""
        lo = [self.bm.verts.new((x0, y, z)) for z, y in outline]
        cz, cy = sum(p[0] for p in outline) / len(outline), sum(p[1] for p in outline) / len(outline)
        k = 1 - bevel / max(math.dist(p, (cz, cy)) for p in outline) * 1.6
        hi = [self.bm.verts.new((x1, cy + (y - cy) * k, cz + (z - cz) * k)) for z, y in outline]
        n = len(outline)
        faces = [self.bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i])) for i in range(n)] + [self.bm.faces.new(hi), self.bm.faces.new(lo[::-1])]
        self.paint(faces, colour, True, False)


def bend(pts, n=4):
    """Catmull-Rom through the points."""
    P = [Vector(p) for p in pts]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for k in range(n):
            t = k / n
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-2]]


def build(arm, frame, bone="hand.R"):
    g = Gun()
    # stock: fore-end, wrist, grip through the fist, butt:  y, z, half width, half height
    S = [(0.0325, 0.124, 0.0036, 0.0030), (0.0325, 0.090, 0.0047, 0.0042), (0.0320, 0.054, 0.0055, 0.0052), (0.0305, 0.028, 0.0062, 0.0072), (0.0235, 0.0085, 0.0058, 0.0072), (0.0130, 0.0005, 0.0050, 0.0058),
         (0.0000, -0.0010, 0.0049, 0.0054), (-0.0110, -0.0040, 0.0054, 0.0062), (-0.0200, -0.0100, 0.0068, 0.0078), (-0.0260, -0.0150, 0.0066, 0.0076)]
    line, wide = bend([(0, y, z) for y, z, *_ in S]), bend([(a, b, 0) for *_, a, b in S])
    g.sweep(line, [(w.x, w.y) for w in wide], WALNUT, metal=False, n=14, square=0.86)
    g.ball((0, -0.0285, -0.0170), (0.0084, 0.0070, 0.0098), BRASS, turn=0.55)
    g.ball((0, -0.0347, -0.0218), (0.0030, 0.0024, 0.0032), RED, metal=False, turn=0.55)
    g.ring((0, -0.0222, -0.0119), (0, 0.77, 0.64), 0.0068, 0.0012, BRASS)
    # barrel: eight flats to a turned ring, round from there
    y = 0.0405
    g.sweep([(0, y, z) for z in (0.0100, 0.0560)], [0.0064, 0.0058], STEEL, n=8, flat=0.5, smooth=False)
    g.sweep([(0, y, z) for z in (0.0560, 0.1000, 0.1540)], [0.0052, 0.0046, 0.0043], STEEL, n=16)
    g.sweep([(0, y, z) for z in (0.0060, 0.0100)], [0.0040, 0.0066], BRASS, n=12)
    for z, r in ((0.0565, 0.0055), (0.1010, 0.0046)):
        g.ring((0, y, z), (0, 0, 1), r, 0.0011, BRASS)
    g.sweep([(0, y, z) for z in (0.1480, 0.1510, 0.1560, 0.1575)], [0.0046, 0.0058, 0.0060, 0.0054], BRASS, n=16)
    g.sweep([(0, y, z) for z in (0.1500, 0.1577)], [0.0034, 0.0034], DARK, n=12)
    g.sweep([(0, y + 0.0040, 0.1420), (0, y + 0.0074, 0.1440), (0, y + 0.0040, 0.1475)], [(0.0007, 0.0006)] * 3, BRASS, n=6)
    # ramrod in its pipes
    g.sweep([(0, 0.0278, z) for z in (0.0620, 0.1360)], [0.0014, 0.0014], WALNUT, metal=False, n=8)
    g.ball((0, 0.0278, 0.1370), (0.0021, 0.0021, 0.0026), BRASS)
    for z in (0.0840, 0.1180):
        g.ring((0, 0.0278, z), (0, 0, 1), 0.0019, 0.0009, BRASS, n=10, m=5)
    for z in (0.0720, 0.1220):                               # bands that hold the barrel to the wood
        g.sweep([(0, 0.0360, z - 0.0018), (0, 0.0360, z + 0.0018)], [(0.0058, 0.0092)] * 2, BRASS, n=14)
    # the lock on her right: plate, a clock's face on it, cock with its flint, pan and frizzen
    g.slab([(0.0060, 0.0300), (0.0100, 0.0370), (0.0400, 0.0380), (0.0480, 0.0345), (0.0400, 0.0290), (0.0180, 0.0255)], -0.0048, -0.0074, STEEL)
    g.slab([(0.0060, 0.0300), (0.0100, 0.0365), (0.0320, 0.0365), (0.0400, 0.0335), (0.0320, 0.0290), (0.0180, 0.0265)], 0.0048, 0.0070, BRASS)
    g.ring((-0.0076, 0.0318, 0.0255), (1, 0, 0), 0.0044, 0.0008, BRASS, n=18, m=5)
    for a, ln in ((0.0, 0.0034), (2.2, 0.0026)):
        g.sweep([(-0.0078, 0.0318, 0.0255), (-0.0078, 0.0318 + ln * math.cos(a), 0.0255 + ln * math.sin(a))], [0.0005, 0.0003], BRASS, n=5)
    g.ball((-0.0078, 0.0318, 0.0255), (0.0009, 0.0011, 0.0011), RED, metal=False)
    x = -0.0082
    g.sweep(bend([(x, 0.0345, 0.0130), (x, 0.0420, 0.0075), (x, 0.0500, 0.0095), (x + 0.002, 0.0535, 0.0160)]), [(0.0013, 0.0024 - 0.0008 * k / 12) for k in range(13)], STEEL, n=8)
    g.ball((x, 0.0345, 0.0130), (0.0020, 0.0030, 0.0030), BRASS)
    g.sweep([(x + 0.0025, 0.0530, 0.0140), (x + 0.0030, 0.0532, 0.0215)], [(0.0024, 0.0019), (0.0022, 0.0009)], DARK, n=6, smooth=False)
    g.sweep(bend([(x + 0.002, 0.0400, 0.0330), (x + 0.002, 0.0470, 0.0325), (x + 0.002, 0.0535, 0.0290)]), [(0.0028, 0.0010)] * 9, STEEL, n=6)
    g.ball((x + 0.0015, 0.0385, 0.0300), (0.0030, 0.0020, 0.0052), BRASS)
    # guard and trigger
    g.sweep(bend([(0, 0.0215, 0.0145), (0, 0.0130, 0.0185), (0, 0.0100, 0.0270), (0, 0.0150, 0.0365), (0, 0.0265, 0.0420), (0, 0.0275, 0.0520)]), [(0.0024, 0.0009)] * 21, BRASS, n=8)
    g.sweep(bend([(0, 0.0250, 0.0250), (0, 0.0190, 0.0262), (0, 0.0145, 0.0240)]), [(0.0011, 0.0010)] * 9, STEEL, n=6)
    bmesh.ops.translate(g.bm, vec=(0, -LOW, 0), verts=g.bm.verts)
    me = bpy.data.meshes.new("Flintlock")
    for name, metal, rough in (("Flintlock metal", 0.92, 0.33), ("Flintlock walnut", 0.0, 0.42)):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b, vc = m.node_tree.nodes["Principled BSDF"], m.node_tree.nodes.new("ShaderNodeVertexColor")
        vc.layer_name = "Col"
        m.node_tree.links.new(vc.outputs["Color"], b.inputs["Base Color"])
        b.inputs["Metallic"].default_value, b.inputs["Roughness"].default_value = metal, rough
        me.materials.append(m)
    bmesh.ops.recalc_face_normals(g.bm, faces=g.bm.faces)
    g.bm.to_mesh(me)
    g.bm.free()
    me.color_attributes.active_color_index = me.color_attributes.render_color_index = 0                      # (the exporter takes the render one)
    ob = bpy.data.objects.new("Flintlock", me)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent, ob.parent_type, ob.parent_bone = arm, "BONE", bone
    ob.matrix_parent_inverse = Matrix.Translation((0, -arm.data.bones[bone].length, 0))   # (a child hangs from the bone's tail)
    ob.matrix_basis = frame
    return ob
