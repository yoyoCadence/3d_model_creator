"""Cut-ice jewellery for 璃音 (R22, a module since R24): the crescent, faceted stones in a bezel, crystal
shards, chains and turned metal, shared by her hair ornament, the capelet's clasp and the staff.

Shapes are drawn in the plane (lat, up) with depth along n. Every face carries a part number; paint() turns
parts into colours: cut parts get one light per face (facets), the parts in `round_` are shaded smoothly.
"""
from __future__ import annotations

import math

import bmesh
import bpy
from mathutils import Vector

# part -> colour: 1 rim, 2 light ice, 3 deep ice, 4 sapphire, 5 chain / turned silver, 6 navy, 7 white shaft
SILVERED = {1: "#c3cde2", 2: "#a3def8", 3: "#3a8fe0", 4: "#1b3fae", 5: "#b4c0da", 6: "#25335a", 7: "#eef2fa"}
# worn against white cloth silver disappears: a blue rim and darker chains (the hair ornament's scheme)
ON_WHITE = {**SILVERED, 1: "#4468bd", 2: "#8fd2f6", 3: "#2f86dc", 5: "#7e95ca"}

KEY = Vector((-0.36, -0.9, 0.63)).normalized()


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def linear(hexcol):
    c = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


class Jewel:
    def __init__(self, root, lat, up, n):
        self.root, self.lat, self.up, self.n = root, lat, up, n
        self.bm = bmesh.new()
        self.part = self.bm.faces.layers.int.new("part")
        self.tone = self.bm.faces.layers.int.new("tone")             # per facet: percent brighter or darker

    def P(self, x, y, d=0.0):
        return self.root + self.lat * x + self.up * y + self.n * d

    def face(self, vs, p, tone=0):
        f = self.bm.faces.new(vs)
        f[self.part] = p
        f[self.tone] = tone

    def crescent(self, R, r2, off, seg=22, at=(0.0, 0.0), turn=0.0, d0=0.0012, ridge=0.0052, full=0.0115, both=False, facet=3):
        """A crescent opening toward +lat (turned by `turn` degrees): two arcs and a raised ridge between them,
        on the back as well when it is seen from both sides."""
        ct, st = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        new = self.bm.verts.new

        def Q(p, d):
            return self.P(at[0] + p.x * ct - p.y * st, at[1] + p.x * st + p.y * ct, d)
        # both arcs end where they cross, so the horns run out to points
        cross = (R * R - r2 * r2 + off * off) / (2 * off)
        tip = math.sqrt(R * R - cross * cross)
        a0, b0 = math.atan2(tip, cross), math.atan2(tip, cross - off)
        self.horn = math.degrees(a0)
        rows = []
        for i in range(seg + 1):
            a, b = a0 + (2 * math.pi - 2 * a0) * i / seg, b0 + (2 * math.pi - 2 * b0) * i / seg
            po = Vector((math.cos(a) * R, math.sin(a) * R))
            pi_ = Vector((off + math.cos(b) * r2, math.sin(b) * r2))
            wave = abs((i / facet) % 2 - 1) * 2 - 1                  # the ridge zigzags: large flat facets
            mid = po.lerp(pi_, 0.43 + 0.15 * wave)
            high = d0 + ridge * min(1.0, (po - pi_).length / full) * (1.0 - 0.12 * wave)
            if both:
                rows.append([new(Q(po, 0)), new(Q(mid, high)), new(Q(pi_, 0)), new(Q(mid, -high))])
            else:
                rows.append([new(Q(po, d0)), new(Q(mid, high)), new(Q(pi_, d0)), new(Q(mid, -d0))])
        for i, (A, B) in enumerate(zip(rows, rows[1:])):
            for k, p in enumerate((2, 3, 3, 2)):
                self.face((A[k], B[k], B[(k + 1) % 4], A[(k + 1) % 4]), p, (9, -8, 3, -11)[(i // facet + k) % 4])
        return lambda deg, r, d=0.0: Q(Vector((math.cos(math.radians(deg)) * r, math.sin(math.radians(deg)) * r)), d)

    def rim(self, on_arc, r, d, rad, p, seg=30, sides=5):
        """A wire round the outer arc, thinning to nothing at the horns."""
        a = [self.horn + (360 - 2 * self.horn) * i / seg for i in range(seg + 1)]
        self.tube([on_arc(x, r, d) for x in a], [rad * (0.15 + 0.85 * smooth(min(i, seg - i) / (seg * 0.16))) for i in range(seg + 1)], p, sides)

    def tube(self, pts, rad, p, sides=5):
        rings = []
        for i, c in enumerate(pts):
            t = (pts[min(len(pts) - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
            s = t.cross(self.n if abs(t.dot(self.n)) < 0.9 else self.up).normalized()
            q = s.cross(t)
            rings.append([self.bm.verts.new(c + (s * math.cos(2 * math.pi * k / sides) + q * math.sin(2 * math.pi * k / sides)) * (rad[i] if isinstance(rad, list) else rad))
                          for k in range(sides)])
        for A, B in zip(rings, rings[1:]):
            for k in range(sides):
                self.face((A[k], A[(k + 1) % sides], B[(k + 1) % sides], B[k]), p)

    def circle(self, x, y, r, d, rad, p, seg=18, sides=5):
        self.tube([self.P(x + math.cos(a) * r, y + math.sin(a) * r, d) for a in (2 * math.pi * i / seg for i in range(seg + 1))], rad, p, sides)

    def crystal(self, c, axis, side, length, width, p, tail=0.35):
        """A six-sided crystal along axis: a long point one way, a short one the other."""
        side = (side - axis * side.dot(axis)).normalized()
        other = axis.cross(side)
        new = self.bm.verts.new
        belt = [new(c + (side * math.cos(math.pi * k / 3) + other * math.sin(math.pi * k / 3)) * width) for k in range(6)]
        a, b = new(c + axis * length), new(c - axis * length * tail)
        for k in range(6):
            self.face((belt[k], belt[(k + 1) % 6], a), p if k % 2 else 2)
            self.face((belt[(k + 1) % 6], belt[k], b), p if k % 2 else 2)

    def gem(self, x, y, r, d0, high, sides=10, both=False):
        """A faceted round stone: a girdle, a sloping crown and a flat table (on both faces if asked)."""
        new = self.bm.verts.new
        for way in ((1, -1) if both else (1,)):
            for i in range(sides):
                a0, a1 = 2 * math.pi * i / sides, 2 * math.pi * (i + 1) / sides
                ring = [[new(self.P(x + math.cos(a) * q, y + math.sin(a) * q, d * way)) for a in (a0, a1)]
                        for q, d in ((r, d0), (r * 0.69, d0 + high * 0.85))]
                self.face((ring[0][0], ring[0][1], ring[1][1], ring[1][0]), 4)
                self.face((ring[1][0], ring[1][1], new(self.P(x, y, (d0 + high) * way))), 3)

    def lathe(self, profile, sides=14):
        """Turned round the `up` axis: profile = [(height, radius, part of the stretch above)]."""
        rings = [[self.bm.verts.new(self.P(math.cos(2 * math.pi * k / sides) * r, y, math.sin(2 * math.pi * k / sides) * r)) for k in range(sides)]
                 for y, r, _ in profile]
        for (A, B), (_, _, p) in zip(zip(rings, rings[1:]), profile):
            for k in range(sides):
                self.face((A[k], A[(k + 1) % sides], B[(k + 1) % sides], B[k]), p)
        self.face(rings[0][::-1], profile[0][2])
        self.face(rings[-1], profile[-1][2])

    def to_mesh(self, name):
        me = bpy.data.meshes.new(name)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        self.bm.to_mesh(me)
        self.bm.free()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def paint(ob, colours, key, back=None, round_=(5, 6, 7)):
    """back: a second light for things also seen from behind."""
    me = ob.data
    if "Col" not in me.color_attributes:
        me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    col = me.color_attributes["Col"]
    part, tone = me.attributes["part"], me.attributes["tone"]
    colours = {p: linear(c) for p, c in colours.items()}
    for poly in me.polygons:
        p = part.data[poly.index].value
        poly.use_smooth = p in round_
        gain = 1 + tone.data[poly.index].value / 100
        for li in poly.loop_indices:
            n = me.vertices[me.loops[li].vertex_index].normal if p in round_ else poly.normal
            lit = n.dot(key)
            if back is not None:
                lit = max(lit, n.dot(back) * 0.9)
            if p == 5 and 5 in round_:                               # turned metal: a dark band between two lights
                k = 0.46 + 0.62 * smooth((lit - 0.25) / 0.60) + 0.30 * smooth((-lit - 0.05) / 0.5)
                glint = 0.75 * smooth((lit - 0.86) / 0.10)
            else:
                k = 0.50 + 0.52 * smooth((lit + 0.25) / 1.0)
                glint = 0.0 if p in (6, 7) else 0.45 * smooth((lit - 0.90) / 0.08)
            col.data[li].color = tuple(min(1.0, (b * k + (1 - min(1.0, b * k)) * glint) * gain) for b in colours[p]) + (1.0,)
    me.attributes.remove(me.attributes["part"])
    me.attributes.remove(me.attributes["tone"])
