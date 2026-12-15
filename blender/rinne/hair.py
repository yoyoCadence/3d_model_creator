"""璃音's hair (R2): silver-white, straight bangs, cheek-length side locks to the chest, waist-length back
hair, one low braid over the left shoulder with a blue ribbon, a crescent ornament on the right.

Method follows the Muse study (art/muse/studies/kurumi-v13 source: locks.py / hair.py): every lock is a
thick, flattened, tapering clump swept along a smooth path, painted with per-corner colour (strand
threads, a light band across the crown, cool shadow) for unlit rendering. Instead of anchors traced from
a reference sheet, each lock *grows* from a root on the scalp: it starts along the scalp, gravity takes
over toward the tip, and it is pushed out of the head, shoulders and bust (BVH nearest-surface test), so
it drapes over the figure it is built for.

Coordinates: Blender, metres of a 1.0-tall model, front = -Y, her left = +X.
"""
from __future__ import annotations

import math
import random

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HAIR_LIGHT = "#e2e7f1"
HAIR_MID = "#9aa3bf"
HAIR_SHADOW = "#555d80"
RIBBON = "#2f63b8"
KEY = Vector((-0.36, -0.9, 0.63)).normalized()


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hexrgb(h):
    h = h.lstrip("#")
    return [srgb_to_lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)]


def mix(a, b, t):
    return [x + (y - x) * t for x, y in zip(a, b)]


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------------------------------------------
# colliders: the figure the hair lies on
# ---------------------------------------------------------------------------------------------------
class Body:
    def __init__(self, objs):
        dg = bpy.context.evaluated_depsgraph_get()
        self.trees = [BVHTree.FromObject(objs[n], dg) for n in ("Head", "Ears", "Shoulders", "Blouse")]
        self.head = self.trees[0]
        hz = [v.co.z for v in objs["Head"].data.vertices]
        self.top = max(hz)
        self.center = Vector((0.001, -0.012, self.top - 0.058))      # middle of the cranium

    def push_out(self, p, clearance):
        """Move p outside every collider by `clearance` (nearest-surface test, outward normals)."""
        for _ in range(3):
            moved = False
            for tr in self.trees:
                hit = tr.find_nearest(p, 0.08)
                if hit[0] is None:
                    continue
                loc, n = hit[0], hit[1]
                d = (p - loc).dot(n)
                if d < clearance:
                    p = p + n * (clearance - d)
                    moved = True
            if not moved:
                break
        return p

    def normal_at(self, p):
        best = None
        for tr in self.trees:
            hit = tr.find_nearest(p, 0.2)
            if hit[0] is not None and (best is None or hit[3] < best[3]):
                best = hit
        return best[1] if best else (p - self.center).normalized()

    def scalp(self, azim, elev, lift=0.0035):
        """Point on the skull seen from the cranium centre at azimuth (0 = front, + = her left) and
        elevation (degrees), lifted off the skin; with its surface normal."""
        a, e = math.radians(azim), math.radians(elev)
        d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
        hit = self.head.ray_cast(self.center + d * 0.25, -d, 0.3)
        if hit[0] is None:
            return self.center + d * 0.06, d
        return hit[0] + hit[1] * lift, hit[1]


# ---------------------------------------------------------------------------------------------------
# growing a lock
# ---------------------------------------------------------------------------------------------------
def grow(body, root, d0, length, rings=20, gravity=1.0, stiff=0.0, flow=None, clearance=0.004, z_end=None):
    """Path from `root`: starts along d0, bends toward gravity (more toward the tip), optional flow
    field, kept outside the figure. Stops at `length` or when it drops below z_end."""
    step = length / rings
    p, d = root.copy(), d0.normalized()
    path = [p.copy()]
    for i in range(rings):
        u = (i + 1) / rings
        gw = min(0.9, gravity * (0.05 + 0.45 * u) / (1.0 + stiff))
        bias = flow(p, u) if flow else Vector()
        d = (d * (1 - gw) + Vector((0, 0, -1)) * gw + bias * 0.3).normalized()
        q = body.push_out(p + d * step, clearance)
        d = (q - p).normalized()
        p = q
        path.append(p.copy())
        if z_end is not None and p.z < z_end:
            break
    return path


def resample(path, n):
    """n points evenly spaced along a polyline (Catmull-Rom between the samples)."""
    seg = [0.0]
    for a, b in zip(path, path[1:]):
        seg.append(seg[-1] + (b - a).length)
    total = seg[-1]
    out = []
    j = 0
    for i in range(n):
        s = total * i / (n - 1)
        while j < len(seg) - 2 and seg[j + 1] < s:
            j += 1
        t = (s - seg[j]) / max(1e-9, seg[j + 1] - seg[j])
        p0, p1, p2, p3 = path[max(0, j - 1)], path[j], path[j + 1], path[min(len(path) - 1, j + 2)]
        t2, t3 = t * t, t * t * t
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    return out


# ---------------------------------------------------------------------------------------------------
# sweeping a clump: flattened, slightly crescent cross-section, pointed tip, threads in the colour
# ---------------------------------------------------------------------------------------------------
class Sheet:
    """Accumulates clumps into one mesh (verts, faces, per-vertex strand data for painting)."""

    def __init__(self, name):
        self.name, self.verts, self.faces, self.data = name, [], [], []

    def clump(self, body, path, width, thick, seg=10, rings=18, index=0, taper=2.2, root_pinch=0.75,
              bend=0.35, twist=0.0, outward=None):
        pts = resample(path, rings)
        base = len(self.verts)
        for j, c in enumerate(pts):
            s = j / (rings - 1)
            tan = (pts[min(rings - 1, j + 1)] - pts[max(0, j - 1)]).normalized()
            out = outward(c) if outward else body.normal_at(c)
            out = (out - tan * out.dot(tan)).normalized()
            lat = tan.cross(out).normalized()
            if twist:
                a = twist * math.sin(math.pi * s)
                lat, out = lat * math.cos(a) + out * math.sin(a), out * math.cos(a) - lat * math.sin(a)
            w = width * (root_pinch + (1 - root_pinch) * smooth(s / 0.18)) * max(0.02, 1 - s ** taper)
            t = thick * max(0.25, 1 - 0.6 * s)
            for k in range(seg):
                a = 2 * math.pi * k / seg
                u, f = math.sin(a), math.cos(a)
                thread = math.sin(17 * u + s * 2.2 + index) + 0.58 * math.sin(32 * u - s * 2.4 + index * 3)
                edge = 1 + 0.03 * thread
                p = c + lat * (u * w * edge) + out * (f * t - bend * w * (1 - u * u) * 0.5 + bend * w * 0.25)
                self.verts.append(p)
                self.data.append((s, u, f, thread, index))
            if j:
                for k in range(seg):
                    a0 = base + (j - 1) * seg + k
                    b0 = base + (j - 1) * seg + (k + 1) % seg
                    self.faces.append((a0, b0, b0 + seg, a0 + seg))
        self.faces.append(tuple(reversed(range(base, base + seg))))
        self.faces.append(tuple(range(base + (rings - 1) * seg, base + rings * seg)))

    def mesh(self):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([tuple(v) for v in self.verts], [], self.faces)
        me.update()
        for p in me.polygons:
            p.use_smooth = True
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.scene.collection.objects.link(ob)
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        me.update()
        return ob


# ---------------------------------------------------------------------------------------------------
# the hairstyle
# ---------------------------------------------------------------------------------------------------
def tangent_down(azim, elev):
    """Unit vector along the scalp toward lower elevation at the same azimuth."""
    a, e = math.radians(azim), math.radians(elev)
    return Vector((math.sin(a) * math.sin(e), -math.cos(a) * math.sin(e), -math.cos(e)))


def bangs(body, sheet, rnd):
    """Straight-cut fringe: 11 broad clumps from the front of the crown over the forehead, ending just
    above the eyes in the middle and a little lower toward the temples, with thin wisps between them."""
    n = 11
    for i in range(n):
        t = (i + 0.5) / n * 2 - 1                         # -1 (her right) .. 1 (her left)
        azim = t * 64 + rnd.uniform(-2, 2)
        root, _ = body.scalp(azim, 60 - 10 * abs(t))
        end_z = 0.8985 - 0.012 * t * t + rnd.choice((-0.004, 0.0, 0.003))
        d0 = tangent_down(azim, 60)
        fwd = lambda p, u: Vector((0, -0.6, 0)) * (1 - u)
        path = grow(body, root, d0, 0.12, rings=30, gravity=0.7, flow=fwd, clearance=0.0045, z_end=end_z)
        sheet.clump(body, path, width=0.019 + 0.003 * (1 - abs(t)), thick=0.0030, seg=10, rings=16,
                    index=i, taper=2.2, bend=0.45, twist=0.2 * t)
    for i in range(n - 1):                                # wisps in the gaps
        t = (i + 1) / n * 2 - 1
        azim = t * 64
        root, _ = body.scalp(azim, 57 - 10 * abs(t))
        end_z = 0.9005 - 0.012 * t * t + rnd.uniform(-0.002, 0.004)
        fwd = lambda p, u: Vector((0, -0.6, 0)) * (1 - u)
        path = grow(body, root, tangent_down(azim, 57), 0.12, rings=30, gravity=0.7, flow=fwd,
                    clearance=0.0058, z_end=end_z)
        sheet.clump(body, path, width=0.008, thick=0.0018, seg=8, rings=14, index=11 + i, taper=1.6, bend=0.3)


def side_locks(body, sheet, rnd):
    """Face-framing locks from the temples, in front of the ears, down onto the chest."""
    k = 0
    for side in (-1, 1):
        for j, (az, el, ln, w) in enumerate(((84, 34, 0.21, 0.022), (72, 44, 0.18, 0.019), (95, 27, 0.23, 0.024))):
            root, _ = body.scalp(side * az, el)
            d0 = tangent_down(side * az, el)
            fwd = lambda p, u, s=side: Vector((s * 0.06, -0.55 * smooth(u / 0.5), 0)) * (0.3 + u)
            path = grow(body, root, d0, ln, rings=34, gravity=1.0, flow=fwd, clearance=0.005)
            sheet.clump(body, path, width=w, thick=0.0032, seg=10, rings=22, index=20 + k, taper=2.0,
                        bend=0.35, twist=0.3 * side)
            k += 1


def back_hair(body, sheet, rnd):
    """Waist-length back hair: two layers of clumps over the back of the head and down the back."""
    k = 0
    for layer, (el0, el1, count, ln, w, th, cl) in enumerate(((22, 52, 16, 0.44, 0.030, 0.0042, 0.006),
                                                              (40, 72, 14, 0.42, 0.027, 0.0038, 0.011))):
        for i in range(count):
            t = (i + 0.5) / count
            azim = 100 + 160 * t + rnd.uniform(-3, 3)
            el = el0 + (el1 - el0) * rnd.random()
            root, _ = body.scalp(azim, el)
            d0 = tangent_down(azim, el)
            spread = math.sin(math.radians(azim))            # outward a little toward the sides
            flow = lambda p, u, sp=spread: Vector((sp * 0.12 * u, 0.10 * u, 0))
            length = ln * rnd.uniform(0.93, 1.05) * (1 - 0.25 * abs(math.cos(math.radians(azim - 180))) ** 3 * 0)
            path = grow(body, root, d0, length, rings=36, gravity=1.0, flow=flow, clearance=cl)
            sheet.clump(body, path, width=w * rnd.uniform(0.9, 1.1), thick=th, seg=10, rings=24, index=40 + k,
                        taper=1.8, bend=0.3, twist=rnd.uniform(-0.3, 0.3))
            k += 1


def braid(body, sheet, ribbon_sheet):
    """One low braid behind her left ear, over the left shoulder and down the front, tied with a ribbon
    and ending in a short tuft."""
    ctrl = [Vector(p) for p in ((0.046, 0.030, 0.872), (0.060, 0.010, 0.835), (0.074, -0.030, 0.800),
                                (0.076, -0.085, 0.770), (0.072, -0.135, 0.730), (0.068, -0.145, 0.690),
                                (0.066, -0.128, 0.650))]
    centre = []
    for p in resample(ctrl, 60):
        centre.append(body.push_out(p, 0.013))
    centre = resample(centre, 80)
    n = len(centre)
    for strand in range(3):
        path = []
        for j, c in enumerate(centre):
            s = j / (n - 1)
            tan = (centre[min(n - 1, j + 1)] - centre[max(0, j - 1)]).normalized()
            out = body.normal_at(c)
            out = (out - tan * out.dot(tan)).normalized()
            lat = tan.cross(out).normalized()
            ph = s * 2 * math.pi * 7 + strand * 2 * math.pi / 3
            r = 0.0062 * (1 - 0.25 * s)
            path.append(c + lat * (math.sin(ph) * r) + out * (math.sin(2 * ph) * r * 0.45))
        sheet.clump(body, path, width=0.0105, thick=0.0058, seg=10, rings=110, index=70 + strand, taper=8,
                    root_pinch=0.6, bend=0.15)
    # the tuft below the tie and the ribbon bow
    end = centre[-1]
    tan = (centre[-1] - centre[-4]).normalized()
    for i, off in enumerate((-0.004, 0.0, 0.004)):
        lat = tan.cross(Vector((0, -1, 0))).normalized()
        tuft = [end + lat * off * s + tan * 0.035 * s + Vector((off * 0.6 * s, 0, 0)) for s in (0, 0.33, 0.66, 1.0)]
        sheet.clump(body, tuft, width=0.0085, thick=0.004, seg=10, rings=10, index=80 + i, taper=1.6, root_pinch=1.0)
    bow(ribbon_sheet, body, end + tan * 0.004, tan)


def bow(sheet, body, at, tan):
    """A small ribbon bow: two loops and two tails, flat bands."""
    out = body.normal_at(at)
    out = (out - tan * out.dot(tan)).normalized()
    lat = tan.cross(out).normalized()
    for side in (-1, 1):
        loop = [at + lat * side * 0.017 * math.sin(math.pi * s) * 1.0 - tan * 0.010 * math.sin(2 * math.pi * s) * side * 0 +
                out * 0.004 * math.sin(math.pi * s) + tan * (0.006 * (1 - math.cos(2 * math.pi * s))) * -1 for s in
                [i / 8 for i in range(9)]]
        sheet.clump(body, loop, width=0.0075, thick=0.0012, seg=8, rings=14, index=90, taper=50, root_pinch=1.0,
                    bend=0.1, outward=lambda c, o=out: o)
        tail = [at + lat * side * 0.004 * s + tan * 0.03 * s for s in (0, 0.5, 1.0)]
        sheet.clump(body, tail, width=0.0065, thick=0.0011, seg=8, rings=8, index=91, taper=40, root_pinch=1.0,
                    bend=0.1, outward=lambda c, o=out: o)


def scalp_cap(body):
    """Hair cap over the skull above the hairline (fills between the roots)."""
    bm = bmesh.new()
    rows, cols = 16, 48
    grid = []
    for r in range(rows):
        el = 90 - r * (110 / (rows - 1))                     # crown down to below the ears at the back
        ring = []
        for c in range(cols):
            az = 360 * c / cols
            a = ((az + 180) % 360) - 180                     # -180..180, 0 = front
            hairline = 46 - 40 * smooth((abs(a) - 30) / 70) - 22 * smooth((abs(a) - 110) / 60)
            p, n = body.scalp(a, el, lift=0.0025)
            ring.append((bm.verts.new(p), el >= hairline))
        grid.append(ring)
    for r in range(rows - 1):
        for c in range(cols):
            q = [grid[r][c], grid[r][(c + 1) % cols], grid[r + 1][(c + 1) % cols], grid[r + 1][c]]
            if all(k for _, k in q):
                bm.faces.new([v for v, _ in q])
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    me = bpy.data.meshes.new("Hair cap")
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new("Hair cap", me)
    bpy.context.scene.collection.objects.link(ob)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return ob


def on_hair(body, hair_objs, azim, elev, lift=0.0025):
    """Outer surface of the finished hair seen from the cranium centre (for things worn on the hair)."""
    a, e = math.radians(azim), math.radians(elev)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    dg = bpy.context.evaluated_depsgraph_get()
    best = None
    for o in hair_objs:
        hit = BVHTree.FromObject(o, dg).ray_cast(body.center + d * 0.3, -d, 0.3)
        if hit[0] is not None and (best is None or hit[3] < best[3]):
            best = hit
    if best is None:
        return body.scalp(azim, elev, lift=0.02)
    n = best[1] if best[1].dot(d) > 0 else -best[1]
    return best[0] + n * lift, n


def crescent(body, hair_objs):
    """Her hair ornament: an ice-crystal crescent moon with a deep blue stone, on the right side."""
    root, n = on_hair(body, hair_objs, -84, 26, lift=0.008)   # worn on the side hair, above her right ear
    bm = bmesh.new()
    seg = 28
    ring_out, ring_in = [], []
    for i in range(seg + 1):
        a = math.radians(60 + 240 * i / seg)              # outer arc, thick middle at 180 deg
        ro = 0.019
        ri_c = Vector((0.0075, 0))
        ri = 0.0155
        po = Vector((math.cos(a) * ro, math.sin(a) * ro))
        # inner arc of the crescent (an offset circle), clamped to stay inside the outer one
        b = math.radians(75 + 210 * i / seg)
        pi_ = ri_c + Vector((math.cos(b) * ri, math.sin(b) * ri))
        ring_out.append(po)
        ring_in.append(pi_)
    lat = n.cross(Vector((0, 0, 1))).normalized()
    up = lat.cross(n).normalized()
    layers = []
    for depth in (0.0, 0.0028):
        lay = []
        for po, pi_ in zip(ring_out, ring_in):
            for q in (po, pi_):
                lay.append(bm.verts.new(root + n * depth + (lat * q.x + up * q.y) * 1.0))
        layers.append(lay)
    for L in layers:
        for i in range(seg):
            bm.faces.new((L[2 * i], L[2 * i + 2], L[2 * i + 3], L[2 * i + 1]))
    for i in range(seg):
        for a_, b_ in ((2 * i, 2 * i + 2), (2 * i + 3, 2 * i + 1)):
            bm.faces.new((layers[0][a_], layers[0][b_], layers[1][b_], layers[1][a_]))
    gem = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.0042)
    for v in gem["verts"]:
        v.co = root + n * 0.005 + lat * -0.006 + v.co
    me = bpy.data.meshes.new("Crescent ornament")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("Crescent ornament", me)
    bpy.context.scene.collection.objects.link(ob)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    return ob


# ---------------------------------------------------------------------------------------------------
# painting (unlit, baked): cool cel shadow, AO, a light band across the crown, strand threads
# ---------------------------------------------------------------------------------------------------
def hemisphere(n, k=8):
    t = n.orthogonal().normalized()
    u = n.cross(t)
    out = []
    for i in range(k):
        a = 2 * math.pi * (i + 0.5) / k
        r = 0.75 if i % 2 else 0.45
        out.append((n * math.sqrt(1 - r * r) + (t * math.cos(a) + u * math.sin(a)) * r).normalized())
    return out


def paint_hair(ob, body, data, occluders, ring_z, light=HAIR_LIGHT, mid=HAIR_MID, dark=HAIR_SHADOW):
    me = ob.data
    if "Col" not in me.color_attributes:
        me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    col = me.color_attributes["Col"]
    dg = bpy.context.evaluated_depsgraph_get()
    trees = body.trees + [BVHTree.FromObject(o, dg) for o in occluders]
    L, M, D = hexrgb(light), hexrgb(mid), hexrgb(dark)
    vc = {}
    for v in me.vertices:
        n = v.normal
        p = v.co + n * 0.0012
        free = sum(1 for d in hemisphere(n) if all(tr.ray_cast(p, d, 0.035)[0] is None for tr in trees))
        ao = 0.35 + 0.65 * free / 8
        shadowed = any(tr.ray_cast(p, KEY, 0.25)[0] is not None for tr in trees)
        lam = n.dot(KEY)
        lit = smooth((lam + 0.02) / 0.26) * (0.25 if shadowed else 1.0)
        s, u, f, thread, idx = data[v.index] if v.index < len(data) else (0, 0, 1, 0, 0)
        shade_col = mix(D, M, ao * 0.75)
        lit_col = mix(M, L, 0.15 + 0.85 * ao)
        c = mix(shade_col, lit_col, lit)
        # clump separation: the sides and underside of each clump fall into shade
        edge = 1 - 0.30 * abs(u) ** 2 - (0.18 if f < -0.2 else 0)
        # along the clump: roots sit in the shadow of the mass, the middle catches light, tips cool off
        along = 0.80 + 0.20 * smooth(s / 0.35) - 0.06 * smooth((s - 0.7) / 0.3)
        val = edge * along * (1 + 0.07 * thread + 0.03 * math.sin(idx * 1.71))
        # the light band ("angel ring") across the crown, broken up by the threads, only where lit
        facing = max(0.0, n.dot(Vector((0, -0.6, 0.8)).normalized()))
        band = math.exp(-((v.co.z - ring_z) / 0.008) ** 2) * facing * lit * max(0.0, 0.55 + 0.45 * thread)
        c = [min(1.0, x * val * (1 - 0.6 * band) + 0.95 * band) for x in c]
        c = [c[0] * 0.98, c[1] * 0.99, c[2] * 1.04]           # a cool cast
        vc[v.index] = c
    for poly in me.polygons:
        for li in poly.loop_indices:
            col.data[li].color = (*vc[me.loops[li].vertex_index], 1.0)


def paint_flat(ob, hexcol, light_mul=1.0):
    me = ob.data
    if "Col" not in me.color_attributes:
        me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    col = me.color_attributes["Col"]
    base = hexrgb(hexcol)
    for poly in me.polygons:
        for li in poly.loop_indices:
            n = me.vertices[me.loops[li].vertex_index].normal
            t = smooth((n.dot(KEY) + 0.05) / 0.3)
            k = (0.62 + 0.38 * t) * light_mul
            col.data[li].color = (base[0] * k, base[1] * k, base[2] * k * 1.04, 1.0)


def paint_ornament(ob):
    """Ice-crystal crescent (bright rim light, cool shadow) and the deep blue stone (last 162 verts)."""
    me = ob.data
    if "Col" not in me.color_attributes:
        me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    col = me.color_attributes["Col"]
    silver, stone = hexrgb("#8fd0f5"), hexrgb("#2f6fd0")   # ice-crystal crescent (reads against silver hair)
    gem_start = len(me.vertices) - 162
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            n = me.vertices[vi].normal
            t = smooth((n.dot(KEY) + 0.05) / 0.3)
            base = stone if vi >= gem_start else silver
            k = 0.55 + 0.45 * t + (0.25 if t > 0.9 else 0)
            col.data[li].color = (min(1, base[0] * k), min(1, base[1] * k), min(1, base[2] * k), 1.0)


# ---------------------------------------------------------------------------------------------------
# skinning: head above the neck, the torso below (long hair follows the body, not the head turn)
# ---------------------------------------------------------------------------------------------------
def skin_hair(ob, arm, front_follow_chest=False):
    groups = {n: ob.vertex_groups.new(name=n) for n in ("head", "neck", "chest", "spine")}
    for v in ob.data.vertices:
        z = v.co.z
        h = smooth((z - 0.80) / 0.07)
        w = {"head": h}
        rest = 1 - h
        if rest > 0:
            c = smooth((z - 0.68) / 0.08)
            w["neck"] = rest * 0.25 * c
            w["chest"] = rest * (0.75 * c + 0.6 * (1 - c))
            w["spine"] = rest * 0.4 * (1 - c)
        tot = sum(w.values())
        for k, x in w.items():
            if x > 1e-4:
                groups[k].add([v.index], x / tot, "REPLACE")
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    ob.parent = arm


def build(objs, arm, unlit):
    """Make every hair part; returns {name: object}."""
    rnd = random.Random(20261215)
    body = Body(objs)
    parts = {}
    cap = scalp_cap(body)
    front = Sheet("Bangs")
    bangs(body, front, rnd)
    sides = Sheet("Side locks")
    side_locks(body, sides, rnd)
    back = Sheet("Back hair")
    back_hair(body, back, rnd)
    br = Sheet("Braid")
    rib = Sheet("Braid ribbon")
    braid(body, br, rib)
    meshes = {"Hair cap": (cap, None), "Bangs": (front.mesh(), front.data), "Side locks": (sides.mesh(), sides.data),
              "Back hair": (back.mesh(), back.data), "Braid": (br.mesh(), br.data)}
    ribbon = rib.mesh()
    hair_objs = [o for o, _ in meshes.values()]
    orn = crescent(body, [o for o in hair_objs if o.name != "Hair cap"])
    ring_z = body.top - 0.030
    for name, (ob, data) in meshes.items():
        others = [o for o in hair_objs if o is not ob]
        if name == "Hair cap":
            paint_flat(ob, HAIR_MID, 0.95)
        else:
            paint_hair(ob, body, data, others, ring_z)
        unlit("Silver hair" if name != "Hair cap" else "Silver hair shade", ob)
        skin_hair(ob, arm)
        parts[name] = ob
    paint_flat(ribbon, RIBBON)
    unlit("Ice blue ribbon", ribbon)
    skin_hair(ribbon, arm)
    parts["Braid ribbon"] = ribbon
    paint_ornament(orn)
    unlit("Ice crescent", orn)
    skin_hair(orn, arm)
    parts["Crescent ornament"] = orn
    return parts
