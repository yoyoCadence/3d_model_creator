"""璃音's hair (R2b, commercial-quality pass): silver-white, a full straight fringe in a few large shaped
clumps, face-framing locks to the chest, waist-length back hair, one low braid over the left shoulder
with a blue ribbon, an ice-crystal crescent ornament on the right.

How it is built (anime game-hair practice, Muse-style per-corner colour):
1. A *volume shell* - the hair mass as one closed-looking surface: a cap lifted off the skull (crown
   volume, thinner at the hairline) that continues into a curtain down the back. Nothing behind the
   clumps can show through, and the silhouette is clean. It carries the darker inner tone.
2. *Clumps* on the shell - wide lens-section locks (thick middle, thin edges, a slight wrap), smooth
   pointed tips that curl inward, some split into two points. Every clump grows from a root: it leaves
   along the scalp, lifts to the shell, gravity takes over toward the tip, and it is pushed out of the
   head, shoulders, bust and shell (BVH nearest-surface test).
3. *Paint* (unlit, baked): cool cel shadow with a crisp terminator, ambient occlusion, clump edges and
   undersides in shade, a serrated angel-ring highlight across the crown, lighter cooler tips, and a
   fine strand texture (UV: across / along each clump) multiplied with the vertex colour.

Coordinates: Blender, metres of a 1.0-tall model, front = -Y, her left = +X.
"""
from __future__ import annotations

import math
import random

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import ribbon

PAL = dict(high="#ffffff", light="#e5eaf4", mid="#b4bcd3", shadow="#7c85a7", deep="#4d5578")
RIBBON = "#2f63b8"
KEY = Vector((-0.36, -0.9, 0.63)).normalized()
# R19: a cool light from behind and above. With the key alone the whole back sat in one flat shadow tone,
# and a third-person game shows her from behind most of the time.
BACK_KEY = Vector((-0.45, 0.72, 0.55)).normalized()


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


def sph(azim, elev):
    a, e = math.radians(azim), math.radians(elev)
    return Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))


# ---------------------------------------------------------------------------------------------------
# the figure the hair lies on
# ---------------------------------------------------------------------------------------------------
class Body:
    def __init__(self, objs):
        dg = bpy.context.evaluated_depsgraph_get()
        names = ("Head", "Ears", "Shoulders", "Blouse", "Collar", "Sleeve L", "Sleeve R", "Capelet")
        self.trees = [BVHTree.FromObject(objs[n], dg) for n in names if n in objs]
        self.face = []      # (eyes and lids are not colliders: pushing locks off them crumples the fringe)
        self.head = self.trees[0]
        self.top = max(v.co.z for v in objs["Head"].data.vertices)
        self.center = Vector((0.001, -0.012, self.top - 0.058))      # middle of the cranium
        self.extra = []                                             # the hair shell, once built

    def colliders(self, shell=True):
        return self.trees + self.face + (self.extra if shell else [])

    def push_out(self, p, clearance, shell=True, shell_clear=0.0018, axis=False):
        """Push p to at least `clearance` outside every collider. axis=True: a nearest face whose normal
        points at the head-and-neck axis is an inner face of the open skull (under the jaw) and is read
        flipped - otherwise a point beside the jaw can be thrown through the neck to the other side."""
        for _ in range(3):
            moved = False
            for tr in self.colliders(shell):
                c = shell_clear if tr in self.extra else clearance
                hit = tr.find_nearest(p, 0.08)
                if hit[0] is None:
                    continue
                loc, n = hit[0], hit[1]
                if axis and n.dot(loc - Vector((0.001, -0.02, loc.z))) < 0:
                    n = -n
                d = (p - loc).dot(n)
                if d < c:
                    p = p + n * (c - d)
                    moved = True
            if not moved:
                break
        return p

    def normal_at(self, p, shell=True):
        best = None
        for tr in self.colliders(shell):
            hit = tr.find_nearest(p, 0.2)
            if hit[0] is not None and (best is None or hit[3] < best[3]):
                best = hit
        return best[1] if best else (p - self.center).normalized()

    def scalp(self, azim, elev, lift=0.0):
        d = sph(azim, elev)
        hit = self.head.ray_cast(self.center + d * 0.25, -d, 0.3)
        if hit[0] is None:
            return self.center + d * 0.06, d
        return hit[0] + hit[1] * lift, hit[1]


def tangent_down(azim, elev):
    """Unit vector along the scalp toward lower elevation at the same azimuth."""
    a, e = math.radians(azim), math.radians(elev)
    return Vector((math.sin(a) * math.sin(e), -math.cos(a) * math.sin(e), -math.cos(e)))


def HAIRLINE(a):
    """Elevation (deg, seen from the cranium centre) of the hairline at azimuth a: high over the forehead
    (the fringe covers it), down in front of the ears (sideburns) and to the ear tops at the sides, the nape
    at the back."""
    a = abs(((a + 180) % 360) - 180)
    side = smooth((a - 62) / 14) * (1 - smooth((a - 125) / 30))     # only behind the eyes (outer corners ~40 deg)
    # R13: behind the ear the hairline wraps down round the ear to the nape (it stopped at the ear's top
    # line there, so a bald patch of skull showed between the side locks and the back hair)
    nape = smooth((a - 108) / 14)
    return 44 - 36 * smooth((a - 35) / 60) - 34 * smooth((a - 110) / 50) - 45 * side - 20 * nape


# crown volume: how far the hair mass stands off the skull (thick on top and at the back, thin at the
# hairline so the fringe still sits close to the forehead)
def volume(azim, elev):
    a = abs(((azim + 180) % 360) - 180)
    crown = smooth((elev - 5) / 55)
    back = smooth((a - 60) / 80)
    return 0.0035 + 0.006 * crown + 0.0015 * back * smooth((elev + 10) / 40)


# ---------------------------------------------------------------------------------------------------
# growing a lock
# ---------------------------------------------------------------------------------------------------
def grow(body, root, d0, length, rings=30, gravity=1.0, stiff=0.0, flow=None, clearance=None,
         z_end=None, curl=0.0, shell=True):
    """Path from `root`: starts along d0, gravity takes over toward the tip, optional flow field, kept
    outside the figure (clearance may vary along the lock), tip curled inward by `curl`."""
    step = length / rings
    clearance = clearance or (lambda u: 0.004)
    p, d = root.copy(), d0.normalized()
    path = [p.copy()]
    for i in range(rings):
        u = (i + 1) / rings
        gw = min(0.9, gravity * (0.05 + 0.45 * u) / (1.0 + stiff))
        bias = flow(p, u) if flow else Vector()
        d = (d * (1 - gw) + Vector((0, 0, -1)) * gw + bias * 0.3).normalized()
        if curl and u > 0.72:
            d = (d - body.normal_at(p, shell) * curl * (u - 0.72) / 0.28).normalized()
        q = body.push_out(p + d * step, clearance(u), shell)
        d = (q - p).normalized()
        p = q
        path.append(p.copy())
        if z_end is not None and p.z < z_end:
            break
    return path


def resample(path, n):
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
# meshes: clumps (lens section) and the shell (grid)
# ---------------------------------------------------------------------------------------------------
class Sheet:
    """Accumulates clumps into one mesh; keeps per-vertex strand data and UVs for painting."""

    def __init__(self, name, layer=1.0):
        self.name, self.layer = name, layer
        self.verts, self.faces, self.data, self.uv = [], [], [], []

    def clump(self, body, path, width, thick, seg=12, rings=24, index=0, tip=0.5, tip_pow=1.6,
              root_pinch=0.55, wrap=0.35, twist=0.0, outward=None, fork=0.0, shell=True, atlas=None):
        """A lens-section lock: full width until `tip` (fraction of length), then a smooth point.
        `fork` > 0 splits the last part of the lock into two points (a notch along the middle)."""
        pts = resample(path, rings)
        base = len(self.verts)
        for j, c in enumerate(pts):
            s = j / (rings - 1)
            tan = (pts[min(rings - 1, j + 1)] - pts[max(0, j - 1)]).normalized()
            out = outward(c) if outward else body.normal_at(c, shell)
            out = (out - tan * out.dot(tan)).normalized()
            lat = tan.cross(out).normalized()
            if twist:
                a = twist * math.sin(math.pi * s)
                lat, out = lat * math.cos(a) + out * math.sin(a), out * math.cos(a) - lat * math.sin(a)
            taper = 1.0 if s < tip else max(0.015, 1 - ((s - tip) / (1 - tip)) ** tip_pow)
            ramp = root_pinch + (1 - root_pinch) * smooth(s / 0.12)
            w = width * ramp * taper
            t = thick * ramp * max(0.3, taper ** 0.7)
            notch = fork * smooth((s - 0.55) / 0.25)
            for k in range(seg):
                a = 2 * math.pi * k / seg
                u, f = math.sin(a), math.cos(a)
                lens = f * t * (1 - 0.55 * u * u)                    # thick middle, thin edges
                wrapz = -wrap * w * u * u * 0.5                      # edges hug the shape below
                v_notch = -notch * t * 1.6 * math.exp(-(u / 0.22) ** 2) if f > 0 else 0.0
                spread = 1 + notch * 0.35 * (1 if abs(u) > 0.2 else 0)
                p = c + lat * (u * w * spread) + out * (lens + wrapz + v_notch + w * wrap * 0.18)
                self.verts.append(p)
                self.data.append((s, u, f, index))
                self.uv.append((k / seg, s) if atlas is None else      # both faces use the strip, edge to edge
                               (atlas[0] + (atlas[1] - atlas[0]) * (0.5 + 0.5 * u), 1 - s))
            if j:
                for k in range(seg):
                    a0 = base + (j - 1) * seg + k
                    b0 = base + (j - 1) * seg + (k + 1) % seg
                    self.faces.append((a0, b0, b0 + seg, a0 + seg))
        self.faces.append(tuple(reversed(range(base, base + seg))))
        self.faces.append(tuple(range(base + (rings - 1) * seg, base + rings * seg)))

    def mesh(self):
        return make_mesh(self.name, self.verts, self.faces, self.uv)


def make_mesh(name, verts, faces, uv=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    if uv:
        layer = me.uv_layers.new(name="UVMap")
        for poly in me.polygons:
            us = [uv[me.loops[li].vertex_index] for li in poly.loop_indices]
            hi = max(u for u, _ in us)
            for li, (u, v) in zip(poly.loop_indices, us):     # a face across the seam wraps on, not back
                layer.data[li].uv = (u + 1 if hi - u > 0.5 else u, v)
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.update()
    return ob


MASS_HEM = 0.585                         # the longest tip of the hair mass (centre back)


def shell(body, rnd):
    """The hair mass: a cap lifted off the skull (crown volume) continuing into a curtain down the back
    to the waist, with a jagged hem. Returns (object, per-vertex data)."""
    cols, cap_rows = 160, 18                                 # R19: 72 columns cut the hem like paper
    clump = 360 / 32
    top_z = body.scalp(0, 88)[0].z + volume(0, 88)

    def strand_uv(a, z):
        return ((a + 180 + clump / 2) / 360, 1 - max(0.0, min(1.0, (top_z - z) / (top_z - MASS_HEM))))

    verts, uv, data, grid = [], [], [], []
    hairline = HAIRLINE
    for r in range(cap_rows):
        row = []
        for c in range(cols):
            a = -180 + 360 * c / cols
            t = r / (cap_rows - 1)
            el = 88 - t * (88 - hairline(a))
            p, n = body.scalp(a, el)
            p = p + n * volume(a, el)
            row.append(len(verts))
            verts.append(p)
            uv.append(strand_uv(a, p.z))
            data.append((t * 0.3, 0.0, 1.0, c))
        grid.append(row)
    # the curtain: a smooth surface hanging down the back from the cap's lower edge. Each column hangs
    # straight below the widest point of the figure above it (hair drapes, it does not follow the waist
    # in), with a gentle V hem (longest at the centre back).
    back = [c for c in range(cols) if abs(-180 + 360 * c / cols) >= 100]
    curtain_rows = 30
    cur = {}
    figure = body.trees
    for c in back:
        a = -180 + 360 * c / cols
        rel = 180 - abs(a)                                   # 0 at the centre back
        top = verts[grid[-1][c]]
        k_clump = round((a % 360 - 180) / clump)
        a0 = 180 + k_clump * clump                           # a clump hangs down the centre back
        t_cl = min(1.0, abs((a % 360) - a0) / (clump / 2))
        k_clump += 7
        z_end = MASS_HEM + 0.055 * smooth(rel / 80) + 0.035 * t_cl ** 1.6
        col_pts = []
        rowdat = []
        for j in range(1, curtain_rows):
            s = j / (curtain_rows - 1)
            z = top.z + (z_end - top.z) * s
            # the curtain narrows toward the hem: side columns swing in behind the shoulders
            a_eff = a + (math.copysign(180, a) - a) * 0.22 * smooth(s / 0.6)
            r = Vector((math.sin(math.radians(a_eff)), -math.cos(math.radians(a_eff)), 0))
            axis = Vector((0.0, -0.02, z))
            rad = 0.0
            for tr in figure:
                hit = tr.ray_cast(axis + r * 0.35, -r, 0.35)
                if hit[0] is not None:
                    rad = max(rad, (hit[0] - axis).dot(r))
            rowdat.append((s, z, r, axis, rad))
        env = drape([d[1] for d in rowdat], [d[4] for d in rowdat])
        for (s, z, r, axis, rad), widest in zip(rowdat, env):
            clear = 0.010 + 0.010 * smooth((0.80 - z) / 0.2)
            bulge = (0.0035 + 0.0025 * (k_clump % 2)) * (1 - t_cl * t_cl) * smooth(s / 0.3)
            hang = axis + r * (widest + clear + bulge)
            blend = smooth(s / 0.18)                         # ease out of the cap's lower edge
            p = outside(figure, top.lerp(hang, blend), axis, 0.004 + 0.004 * blend) if blend < 1 else hang
            col_pts.append(p)
        cur[c] = []
        for j, p in enumerate(col_pts, 1):
            cur[c].append(len(verts))
            verts.append(p)
            sv = j / (curtain_rows - 1)
            uv.append(strand_uv(a, p.z))
            data.append((0.3 + 0.7 * sv, math.copysign(t_cl, (a % 360) - a0) * smooth(sv / 0.3), 1.0, 500 + k_clump))
    faces = []
    for r in range(cap_rows - 1):
        for c in range(cols):
            faces.append((grid[r][c], grid[r][(c + 1) % cols], grid[r + 1][(c + 1) % cols], grid[r + 1][c]))
    for c in back:
        c2 = (c + 1) % cols
        if c2 not in cur:
            continue
        a_col = [grid[-1][c]] + cur[c]
        b_col = [grid[-1][c2]] + cur[c2]
        for j in range(curtain_rows - 1):
            faces.append((a_col[j], b_col[j], b_col[j + 1], a_col[j + 1]))
    ob = make_mesh("Hair mass", verts, faces, uv)
    return ob, data


def outside(trees, p, axis, clear=0.004):
    """R20: the stretch between the scalp and the hanging part is a straight blend and cut through the round
    back of the head: move p straight out of whatever it is inside."""
    d = Vector((p.x - axis.x, p.y - axis.y, 0))
    far = d.length
    if far < 1e-6:
        return p
    d /= far
    at = Vector((axis.x, axis.y, p.z))
    for tr in trees:
        hit = tr.ray_cast(at + d * 0.35, -d, 0.35)
        if hit[0] is not None:
            far = max(far, (hit[0] - at).dot(d) + clear)
    return at + d * far


def clear_nape(objs, clear=0.005):
    """The final neck is made after the hair (its colours need the hair's shadows) and is wider at the nape
    than the skull above it: the hair mass ran inside it there and a pink patch showed behind the ear."""
    tree = BVHTree.FromObject(objs["Neck"], bpy.context.evaluated_depsgraph_get())
    me = objs["Hair mass"].data
    near = {}
    for v in me.vertices:
        if 0.79 < v.co.z < 0.90 and abs(math.degrees(math.atan2(v.co.x, -(v.co.y + 0.02)))) >= 102:
            near[v.index] = []
    for e in me.edges:
        a, b = e.vertices
        if a in near:
            near[a].append(b)
        if b in near:
            near[b].append(a)

    def out(co):
        return outside([tree], co, Vector((0.0, -0.02, co.z)), clear)

    start = {i: me.vertices[i].co.copy() for i in near}
    pos = {i: out(co.copy()) for i, co in start.items()}
    moved = {i for i in near if (pos[i] - start[i]).length > 1e-6}
    soft = set(moved)                                        # smooth the pushed patch into what is round it
    for _ in range(4):
        soft |= {k for i in soft for k in near[i] if k in near}
    uses = {}
    for poly in me.polygons:
        for k in poly.edge_keys:
            uses[k] = uses.get(k, 0) + 1
    soft -= {i for k, c in uses.items() if c == 1 for i in k}      # the sheet's own edge stays where it is
    for _ in range(14):
        pos.update({i: out(pos[i].lerp(sum((pos.get(k, me.vertices[k].co) for k in near[i]), Vector()) / len(near[i]), 0.5))
                    for i in soft})
    for i in soft | moved:
        me.vertices[i].co = pos[i]
    me.update()
    print("RINNE nape: moved", len(moved), "hair vertices off the neck, smoothed", len(soft))


def drape(zs, rads, slope=0.7):
    """Radius envelope of hanging hair: never inside the figure, never moving back in below its widest
    point, and easing outward *before* anything wider lower down (no sudden steps)."""
    n = len(zs)
    env = []
    for i in range(n):
        e = rads[i]
        for j in range(i + 1, n):
            e = max(e, rads[j] - slope * abs(zs[i] - zs[j]))
        env.append(e)
    for i in range(1, n):
        env[i] = max(env[i], env[i - 1])
    return env


def layer_sheet(body, name, a_min, a_max, el_top, hem, clumps, lift, idx0, rows=26, cols=97, tip_depth=0.045,
                swing_to=180.0, swing=0.32, atlas=None, clear_tips=0.0):
    """An outer layer of the back hair: from the crown, hanging over the shell's curtain, its hem cut
    into pointed clumps (the stepped, layered look of anime back hair)."""
    verts, uv, data, grid = [], [], [], []
    figure = body.trees + body.extra
    for c in range(cols):
        a = a_min + (a_max - a_min) * c / (cols - 1)          # degrees, 180 = centre back
        rel = abs(180 - a)
        k = min(clumps - 1, int((a - a_min) / (a_max - a_min) * clumps))
        a0 = a_min + (k + 0.5) * (a_max - a_min) / clumps
        tc = min(1.0, abs(a - a0) / ((a_max - a_min) / clumps / 2))
        z_end = hem(rel) + tip_depth * tc ** 0.8
        top = root_on_shell(body, a, el_top, sink=0.0)
        col = []
        rowdat = []
        for j in range(rows):
            sv = j / (rows - 1)
            z = top.z + (z_end - top.z) * sv
            a_eff = a + (swing_to - a) * swing * smooth(sv / 0.5)
            r = Vector((math.sin(math.radians(a_eff)), -math.cos(math.radians(a_eff)), 0))
            # R17: the axis eases from the head's centre to the body's (it switched at z 0.84, shifting
            # the whole sheet 0.008 there: the step the side locks showed at the jaw)
            axis = Vector((0.0, -0.012 - 0.008 * smooth((0.86 - z) / 0.04), z))
            rad = 0.0
            for tr in figure:
                hit = tr.ray_cast(axis + r * 0.35, -r, 0.35)
                if hit[0] is not None:
                    rad = max(rad, (hit[0] - axis).dot(r))
            rowdat.append((sv, z, r, axis, rad))
        env = drape([d[1] for d in rowdat], [d[4] for d in rowdat])
        # R17: the hang radius smoothed down the column (no kinks where the figure widens at the collar
        # and capelet); a smoothed value is never let below what keeps the sheet clear of the figure
        rr = [env[j] + lift for j in range(rows)]
        for _ in range(6):
            rr = [rr[0]] + [max(rr[j] if j == 0 else env[j] + lift * 0.7, (rr[j - 1] + 2 * rr[j] + rr[j + 1]) / 4)
                            for j in range(1, rows - 1)] + [rr[-1]]
        for j, (sv, z, r, axis, rad) in enumerate(rowdat):
            bulge = (0.0042 + 0.002 * (k % 2)) * (1 - tc * tc) * smooth(sv / 0.25)   # continuous at clump edges
            hang = axis + r * (rr[j] + bulge + clear_tips * smooth((0.830 - z) / 0.05))
            p = top.lerp(hang, smooth(sv / 0.2))
            col.append(len(verts))
            verts.append(p)
            uv.append((c / (cols - 1) * 5, sv) if atlas is None else
                      (atlas[0] + (atlas[1] - atlas[0]) * c / (cols - 1), 1 - sv))
            data.append((sv, math.copysign(tc, a - a0) * smooth(sv / 0.25), 1.0, idx0 + k))
        grid.append(col)
    faces = [(grid[c][j], grid[c + 1][j], grid[c + 1][j + 1], grid[c][j + 1]) for c in range(cols - 1) for j in range(rows - 1)]
    return make_mesh(name, verts, faces, uv), data


# ---------------------------------------------------------------------------------------------------
# the hairstyle (clumps over the shell)
# ---------------------------------------------------------------------------------------------------
def root_on_shell(body, azim, elev, sink=0.0025):
    p, n = body.scalp(azim, elev)
    return p + n * (volume(azim, elev) - sink)


def crown(body, sheet, rnd):
    """Large clumps over the top and back of the head, flowing from the crown whorl down the back."""
    k = 0
    for i in range(12):
        a = 112 + 136 * (i + 0.5) / 12 + rnd.uniform(-3, 3)
        el = rnd.uniform(52, 70)
        root = root_on_shell(body, a, el)
        length = rnd.uniform(0.26, 0.32)
        flow = lambda p, u, a=a: Vector((math.sin(math.radians(a)) * 0.10 * u, 0.12 * u, 0))
        path = grow(body, root, tangent_down(a, el), length, rings=44, gravity=1.0, flow=flow,
                    clearance=lambda u: 0.006, curl=0.5)
        sheet.clump(body, path, width=rnd.uniform(0.036, 0.046), thick=0.0062, seg=12, rings=34, index=k,
                    tip=0.55, wrap=0.4, twist=rnd.uniform(-0.25, 0.25), fork=0.6 if k % 4 == 1 else 0.0)
        k += 1


def scalp_at_z(body, azim, z, lift):
    """Point on the skull at azimuth `azim` whose height is z (bisection over elevation), lifted."""
    lo, hi = -30.0, 85.0
    for _ in range(24):
        mid = (lo + hi) / 2
        p, _ = body.scalp(azim, mid)
        lo, hi = (mid, hi) if p.z < z else (lo, mid)
    p, n = body.scalp(azim, (lo + hi) / 2)
    return p + n * lift


def bang_path(body, a, el, z_end, lift_mid=0.0055, lean=0.0):
    """A fringe lock that follows the forehead: crown root -> over the hairline -> down the forehead ->
    tip just above the brows, a fixed small distance off the skin (no brim)."""
    root = root_on_shell(body, a, el, sink=0.003)
    ctrl = [root]
    for e in (el - 12, el - 24):
        p, n = body.scalp(a, e)
        ctrl.append(p + n * (volume(a, e) + 0.002))
    zs = [ctrl[-1].z - (ctrl[-1].z - z_end) * t for t in (0.35, 0.7, 1.0)]
    for i, z in enumerate(zs):
        ctrl.append(scalp_at_z(body, a * (1 + 0.06 * (i + 1) * smooth((abs(a) - 10) / 30)) + lean * ((i + 1) / 3) ** 1.5, z,
                               lift_mid - 0.0008 * i))
    pts = resample(ctrl, 40)
    # never inside the skull: project each point radially (from the cranium centre) onto the outer surface
    # plus a lift - a nearest-surface push fails for points deep inside (it can find the inside of an eye
    # socket and leave the lock behind the face, showing through the gaps round the eyes)
    out = []
    for i, p in enumerate(pts):
        d = (p - body.center).normalized()
        hit = body.head.ray_cast(body.center + d * 0.3, -d, 0.3)
        lift = 0.0035 + 0.0025 * (1 - i / (len(pts) - 1))
        if hit[0] is not None and (p - body.center).length < (hit[0] - body.center).length + lift:
            p = hit[0] + d * lift
        out.append(p)
    return out


# R20: clumps of different widths, some split, their tips leaning (ten equal round petals looked like a cut-out)
BANG_CLUMPS = [  # centre azimuth, half width (deg), tip height (clear of the lids), lean of the tip (deg), notch depth
    (-57, 9, 0.8755, 2.0, 0.026), (-44, 5, 0.8900, 3.5, 0.015), (-33, 7, 0.8925, 3.0, 0.022), (-20, 7, 0.8950, 3.5, 0.019),
    (-9, 4, 0.9000, 2.5, 0.013), (1, 7, 0.8940, -1.5, 0.022), (12, 4, 0.8995, -3.0, 0.013), (23, 8, 0.8935, -3.5, 0.022),
    (35, 5, 0.8945, -3.0, 0.016), (45, 6, 0.8875, -2.5, 0.019), (58, 8, 0.8750, -2.0, 0.026)]
FRONT = dict(bangs=(0.0, 0.55), right=(0.55, 0.70), left=(0.70, 0.85), braid=(0.85, 1.0))   # u ranges in the front texture
BANG_RING = 0.42                                             # where the ring of light sits on the bangs (v)


def interp(x, xs, ys):
    if x <= xs[0]:
        return ys[0]
    for a, b, ya, yb in zip(xs, xs[1:], ys, ys[1:]):
        if x <= b:
            return ya + (yb - ya) * (x - a) / (b - a)
    return ys[-1]


def fringe(body, rnd):
    """The fringe as one continuous sheet following the forehead, its hem cut into pointed clumps
    (notches between them); clump index and position across the clump are kept for the crease shading."""
    cols, rows = 185, 30
    n = len(BANG_CLUMPS)
    mids = [c[0] for c in BANG_CLUMPS]
    cuts = [-65.0]
    for (a0, h0, *_), (a1, h1, *_) in zip(BANG_CLUMPS, BANG_CLUMPS[1:]):
        cuts.append(a0 + (a1 - a0) * h0 / (h0 + h1))
    cuts.append(65.0)
    knots = sorted([(c, float(i)) for i, c in enumerate(cuts)] + [(m, i + 0.5) for i, m in enumerate(mids)])
    ring_z = root_on_shell(body, 180, 62, sink=0.0).z - 0.050
    verts, uv, data, grid = [], [], [], []
    for c in range(cols):
        a = -64 + 128 * c / (cols - 1)
        q = interp(a, [k[0] for k in knots], [k[1] for k in knots])          # clump number + place across it
        i = min(n - 1, int(q))
        _, hw, tip, _, depth = BANG_CLUMPS[i]
        t = (q - i) * 2 - 1
        z_end = tip + depth * (0.55 * abs(t) + 0.45 * abs(t) ** 2.2)
        lean = interp(a, mids, [b[3] for b in BANG_CLUMPS])
        path = resample(bang_path(body, a, 70 - 6 * smooth(abs(a) / 64), z_end, lean=lean), rows)
        high = ring_z + 0.017 * (1 - (a / 64) ** 2)                          # an arc, highest in the middle
        sr = next((j - (high - p.z) / max(1e-6, path[j - 1].z - p.z) for j, p in enumerate(path) if j and p.z < high),
                  rows / 2) / (rows - 1)
        col = []
        for j, p in enumerate(path):
            s = j / (rows - 1)
            # a shallow swell across each clump, so neighbours part instead of lying flat
            up = (p - body.center).normalized() * (0.0026 * (1 - t * t) * smooth((s - 0.25) / 0.4) * (hw / 7))
            col.append(len(verts))
            verts.append(p + up)
            v = interp(s, [0.0, sr, 1.0], [0.0, BANG_RING, 1.0])
            uv.append((FRONT["bangs"][0] + (FRONT["bangs"][1] - FRONT["bangs"][0]) * q / n, 1 - v))
            data.append((s, t, 1.0, 100 + i))
        grid.append(col)
    faces = [(grid[c][j], grid[c + 1][j], grid[c + 1][j + 1], grid[c][j + 1]) for c in range(cols - 1) for j in range(rows - 1)]
    return make_mesh("Bangs", verts, faces, uv), data


def bangs(body, sheet, rnd):
    """The fringe: eight designed clumps from the front of the crown, a centre parting-less straight cut
    ending just above the eyes, longer side bangs sweeping toward the cheeks, plus a few fine accents."""
    # (azimuth, root elevation, end z, width, fork)
    design = [(-6, 66, 0.8985, 0.026, 0.0), (7, 66, 0.8975, 0.025, 0.5), (-19, 62, 0.8970, 0.024, 0.0),
              (20, 62, 0.8960, 0.024, 0.0), (-33, 58, 0.8930, 0.023, 0.5), (34, 58, 0.8920, 0.023, 0.0),
              (-48, 52, 0.8840, 0.022, 0.0), (49, 52, 0.8830, 0.022, 0.4)]
    for i, (a, el, z_end, w, fork) in enumerate(design):
        side = 1 if a > 0 else -1
        path = bang_path(body, a, el, z_end)
        sheet.clump(body, path, width=w, thick=0.0042, seg=12, rings=22, index=100 + i, tip=0.45, tip_pow=1.4,
                    wrap=0.45, twist=0.12 * side, fork=fork)
    for i, (a, el, z_end) in enumerate(((0, 64, 0.9005), (-27, 60, 0.8975), (27, 60, 0.8965), (-41, 56, 0.891))):
        path = bang_path(body, a, el, z_end, lift_mid=0.0075)
        sheet.clump(body, path, width=0.0095, thick=0.0024, seg=10, rings=18, index=120 + i, tip=0.35, wrap=0.3)


def side_locks(body, rnd):
    """Face-framing locks in front of the ears, built like the back layers: hanging from the widest
    point of the figure (so they drape over the shoulders and bust instead of crumpling), swinging toward
    the front as they fall, the hem cut into three pointed tips. Her right reaches the chest; her left
    stops at the collarbone so the braid reads clearly."""
    right = layer_sheet(body, "Side locks R", 262, 298, 44, lambda rel: 0.745 + 0.026 * smooth((rel - 98) / 16), 3, 0.0055, 210, rows=34, cols=37,
                        tip_depth=0.035, swing_to=335, swing=0.35, atlas=FRONT["right"], clear_tips=0.011)
    left = layer_sheet(body, "Side locks L", 62, 98, 44, lambda rel: 0.805, 3, 0.0055, 220, rows=28, cols=37,
                       tip_depth=0.025, swing_to=25, swing=0.35, atlas=FRONT["left"], clear_tips=0.007)
    return [right, left]


BRAID_PATH, BRAID_FREE_FROM = [], None


def drape_rope(body, path, n=56, steps=260, radius=0.0135, length=0.69, lane_x=0.056):
    """R15: let the braid hang. The hand-placed path held it out as a stiff rod over the shoulder, its end
    floating in front of the bust. A small position-based rope: the root (behind the ear) and the next
    point are pinned, every other point falls under gravity, keeps its length, resists sharp bends, and
    is pushed out of the body (capelet, bust, sleeves...) with friction, so it lies over the shoulder,
    follows the chest and hangs straight down from the front of the bust."""
    pts = resample(path, n)
    total = sum((b - a).length for a, b in zip(pts, pts[1:]))
    L = total * length / (n - 1)        # hanging straight it would reach the skirt: ends at the waist
    # the part from behind the ear over the top of the shoulder is held as designed (with the root behind
    # the ear the whole braid would otherwise slide back off the shoulder); it hangs free from the front
    # of the shoulder on
    pin = next((i for i, p in enumerate(pts) if p.y < -0.070), 2) + 1
    global BRAID_FREE_FROM
    BRAID_FREE_FROM = pts[pin].copy()                 # where the braid starts to hang (springs.py)
    prev = [p.copy() for p in pts]
    g = Vector((0, 0, -0.00035))
    for _ in range(steps):
        for i in range(pin, n):
            v = (pts[i] - prev[i]) * 0.94
            prev[i] = pts[i].copy()
            pts[i] = pts[i] + v + g
            pts[i].x += (lane_x - pts[i].x) * 0.03     # it lies on the front of the bust, not off its side
        for _ in range(4):
            for i in range(pin - 1, n - 1):                     # keep segment length
                a, b = pts[i], pts[i + 1]
                d = b - a
                ln = d.length or 1e-9
                corr = d * ((ln - L) / ln)
                if i < pin:
                    pts[i + 1] = b - corr
                else:
                    pts[i] = a + corr * 0.5
                    pts[i + 1] = b - corr * 0.5
            for i in range(pin, n - 1):                         # braids are stiff: no sharp bends
                pts[i] = pts[i].lerp((pts[i - 1] + pts[i + 1]) * 0.5, 0.12)
        for i in range(pin, n):                                 # collide, with friction
            q = body.push_out(pts[i], radius, axis=True, shell=False)
            if (q - pts[i]).length > 1e-7:
                prev[i] = prev[i].lerp(q, 0.85)
                pts[i] = q
    return pts


def braid(body, sheet):
    """One low braid behind her left ear, over the left shoulder and down the front, ending in a
    tuft. Returns where to tie the ribbon: (point, direction of the braid, outward)."""
    # over the shoulder close to the neck (across the collarbone), so it hangs down the front of the chest
    ctrl = [Vector(p) for p in ((0.050, 0.034, 0.874), (0.062, 0.012, 0.838), (0.068, -0.028, 0.804),
                                (0.062, -0.078, 0.778), (0.056, -0.132, 0.738), (0.054, -0.150, 0.692),
                                (0.054, -0.136, 0.648))]
    # (R19: clear of the body only - it comes out from under the back hair, which used to throw it sideways)
    centre = [body.push_out(p, 0.014, axis=True, shell=False) for p in resample(ctrl, 60)]
    for _ in range(3):                         # smooth out kinks from the push, then make sure it is outside
        for _ in range(8):
            centre = [centre[0]] + [(centre[i - 1] + centre[i] * 2 + centre[i + 1]) / 4 for i in range(1, len(centre) - 1)] + [centre[-1]]
        centre = [body.push_out(p, 0.0135, axis=True, shell=False) for p in centre]
    centre = resample(drape_rope(body, centre), 90)
    # R21: the stretch over the shoulder was left with a hump and a sideways loop by the pushes (the capelet's
    # folds made it worse): relax it, keeping a slightly smaller distance from the cloth
    over = min(range(90), key=lambda i: (centre[i] - BRAID_FREE_FROM).length) + 8
    for _ in range(6):
        for _ in range(14):
            centre = [centre[0]] + [(centre[i - 1] + centre[i] * 2 + centre[i + 1]) / 4 if i < over else centre[i] for i in range(1, 89)] + [centre[-1]]
        centre = [body.push_out(p, 0.0112, axis=True, shell=False) if i < over else p for i, p in enumerate(centre)]
    for _ in range(4):
        centre = [centre[0]] + [(centre[i - 1] + centre[i] * 2 + centre[i + 1]) / 4 if i < over + 4 else centre[i] for i in range(1, 89)] + [centre[-1]]
    # and the whole rope once more, so the relaxed part runs on into the hanging part without a corner
    for _ in range(3):
        for _ in range(10):
            centre = [centre[0]] + [(centre[i - 1] + centre[i] * 2 + centre[i + 1]) / 4 for i in range(1, 89)] + [centre[-1]]
        centre = [body.push_out(p, 0.0105, axis=True, shell=False) for p in centre]
    for _ in range(3):
        centre = [centre[0]] + [(centre[i - 1] + centre[i] * 2 + centre[i + 1]) / 4 for i in range(1, 89)] + [centre[-1]]
    centre = resample(centre, 90)
    global BRAID_PATH
    BRAID_PATH = [p.copy() for p in centre]           # the braid's centre line (springs.py)
    import os
    if os.environ.get("RINNE_DEBUG"):
        print("BRAID", [tuple(round(c, 3) for c in p) for p in centre[::6]])
    n = len(centre)
    # R19: one smooth frame along the braid. Each strand used to take its direction from the body under it
    # (jumping at every fold) and was wider than the braid itself, which read as crumpled paper.
    tans = [(centre[min(n - 1, j + 1)] - centre[max(0, j - 1)]).normalized() for j in range(n)]
    # (R22: "out" is away from the middle of the chest, which turns slowly all along the path; the cloth's own
    # normals flip at the capelet's hem and wrung the braid there)
    outs = [(c - Vector((0.0, 0.01, 0.74))).normalized() for c in centre]
    outs = [(o - t * o.dot(t)).normalized() for o, t in zip(outs, tans)]
    total = sum((b - a).length for a, b in zip(centre, centre[1:]))
    turns = total / 0.056                                  # a lobe every 0.019 on each side

    def frame_out(p):
        return outs[min(range(n), key=lambda j: (centre[j] - p).length_squared)]

    fine = 170
    for strand in range(3):
        path = []
        for m in range(fine):
            s = m / (fine - 1)
            j = min(n - 2, int(s * (n - 1)))
            t = s * (n - 1) - j
            c, out, tan = centre[j].lerp(centre[j + 1], t), outs[j].lerp(outs[j + 1], t), tans[j].lerp(tans[j + 1], t)
            lat = tan.cross(out).normalized()
            ph = s * 2 * math.pi * turns + strand * 2 * math.pi / 3
            slim = (1 - 0.28 * s) * (1 - 0.45 * smooth((s - 0.93) / 0.07))        # drawn together under the ribbon
            path.append(c + lat * (math.sin(ph) * 0.0082 * slim) + out * (math.sin(2 * ph) * 0.0042 * slim))
        sheet.clump(body, path, width=0.0088, thick=0.0066, seg=12, rings=fine, index=300 + strand, tip=0.955,
                    tip_pow=2.0, root_pinch=0.7, wrap=0.0, outward=frame_out, atlas=FRONT["braid"])
    end = centre[-1]
    tan = (centre[-1] - centre[-4]).normalized()
    out = Vector((0, -1, 0)) - tan * -tan.y
    out.normalize()
    lat = tan.cross(out).normalized()
    # R23: the tuft is a brush of pointed locks round the braid's axis (it was three flat boards)
    for i in range(11):
        a = 2 * math.pi * (i + 0.5) / 8 if i < 8 else 2 * math.pi * (i - 8) / 3
        belly, long = (0.0082, 0.044 + 0.006 * math.sin(2.7 * i + 1)) if i < 8 else (0.0032, 0.053)
        rad = lat * math.cos(a) + out * math.sin(a)
        path = [end - tan * 0.004 + tan * long * s + rad * (0.0030 + (belly - 0.0030) * math.sin(math.pi * min(1.0, s / 0.92)) ** 0.8 * (1 - 0.35 * s)
                                                           + 0.0022 * max(0.0, s - 0.75) / 0.25 * math.sin(3.1 * i)) for s in (q / 10 for q in range(11))]
        sheet.clump(body, path, width=0.0056, thick=0.0030, seg=10, rings=14, index=310 + i, tip=0.42, tip_pow=1.5, root_pinch=0.6,
                    wrap=0.25, outward=lambda c, r=rad: r, atlas=FRONT["braid"])
    return end, tan, out


def braid_ribbon(tie):
    """Ice-blue silk with a silver hem, wound round the braid's end and tied in front."""
    end, tan, out = tie
    bm = bmesh.new()
    lat = tan.cross(out).normalized()
    ribbon.wrap_band(bm, end - tan * 0.001, tan, -out, 0.0098, 0.0058)
    ribbon.bow(bm, end - tan * 0.001 + out * 0.0100, lat, -tan, out, size=1.05)
    ob = ribbon.to_mesh(bm, "Braid ribbon")
    ribbon.paint(ob, hexrgb(RIBBON), hexrgb("#cfd7e6"), KEY)
    return ob


def on_hair(body, hair_objs, azim, elev, lift=0.0025):
    """Outer surface of the finished hair seen from the cranium centre (for things worn on the hair)."""
    d = sph(azim, elev)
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


ORNAMENT = {1: "#3c5fb4", 2: "#79c6f4", 3: "#2f86dc", 4: "#1b3fae", 5: "#5f78b4"}   # part -> colour (see crescent)


def crescent(body, hair_objs):
    """Her hair ornament (R22): a cut-ice crescent with a raised ridge and a silver rim, a blue stone in a
    bezel, three crystal shards behind it and three ice drops on fine chains. It sits further forward and is
    turned toward the front (it was a flat plate at her temple, seen edge-on from the front)."""
    root, n = on_hair(body, hair_objs, -50, 38, lift=0.0035)
    n = (n + Vector((0.10, -0.42, -0.05))).normalized()
    lat = n.cross(Vector((0, 0, 1))).normalized()
    up = lat.cross(n).normalized()
    bm = bmesh.new()
    part = bm.faces.layers.int.new("part")

    def P(x, y, d):
        return root + lat * x + up * y + n * d

    def face(vs, p):
        f = bm.faces.new(vs)
        f[part] = p
    seg = 22
    R, r2, off = 0.0205, 0.0160, 0.0078
    rows = []
    for i in range(seg + 1):
        a, b = math.radians(58 + 244 * i / seg), math.radians(75 + 210 * i / seg)
        po = Vector((math.cos(a) * R, math.sin(a) * R))
        pi_ = Vector((off + math.cos(b) * r2, math.sin(b) * r2))
        mid = po.lerp(pi_, 0.42)
        thick = min(1.0, (po - pi_).length / 0.0115)
        rows.append([bm.verts.new(P(po.x, po.y, 0.0012)), bm.verts.new(P(mid.x, mid.y, 0.0012 + 0.0052 * thick)),
                     bm.verts.new(P(pi_.x, pi_.y, 0.0012)), bm.verts.new(P(mid.x, mid.y, -0.0012))])
    for i, (A, B) in enumerate(zip(rows, rows[1:])):
        face((A[0], B[0], B[1], A[1]), 2)
        face((A[1], B[1], B[2], A[2]), 3)
        face((A[2], B[2], B[3], A[3]), 3)
        face((A[3], B[3], B[0], A[0]), 2)

    def tube(pts, rad, p, sides=5):
        rings = []
        for i, c in enumerate(pts):
            t = (pts[min(len(pts) - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
            s = t.cross(n if abs(t.dot(n)) < 0.9 else up).normalized()
            q = s.cross(t)
            rings.append([bm.verts.new(c + (s * math.cos(2 * math.pi * k / sides) + q * math.sin(2 * math.pi * k / sides)) * rad) for k in range(sides)])
        for A, B in zip(rings, rings[1:]):
            for k in range(sides):
                face((A[k], A[(k + 1) % sides], B[(k + 1) % sides], B[k]), p)

    def crystal(c, axis, side, length, width, p, tail=0.35):
        """A six-sided crystal along axis: a long point one way, a short one the other."""
        side = (side - axis * side.dot(axis)).normalized()
        other = axis.cross(side)
        belt = [bm.verts.new(c + (side * math.cos(math.pi * k / 3) + other * math.sin(math.pi * k / 3)) * width) for k in range(6)]
        a, b = bm.verts.new(c + axis * length), bm.verts.new(c - axis * length * tail)
        for k in range(6):
            face((belt[k], belt[(k + 1) % 6], a), p if k % 2 else 2)
            face((belt[(k + 1) % 6], belt[k], b), p if k % 2 else 2)
    tube([P(math.cos(a) * (R + 0.0004), math.sin(a) * (R + 0.0004), 0.0012) for a in (math.radians(58 + 244 * i / 28) for i in range(29))], 0.0009, 1)
    for ang, ln in ((142, 0.0130), (172, 0.0165), (204, 0.0125)):             # shards fanning out behind the arc
        d = lat * math.cos(math.radians(ang)) + up * math.sin(math.radians(ang))
        crystal(root + d * 0.0185 - n * 0.0004, d, n, ln, 0.0026, 3, tail=0.5)
    gem_at = Vector((-0.0008, 0.0))
    tube([P(gem_at.x + math.cos(a) * 0.0056, gem_at.y + math.sin(a) * 0.0056, 0.0030) for a in (2 * math.pi * i / 18 for i in range(19))], 0.0010, 1)
    for i in range(10):                                                       # the stone: a faceted cabochon
        a0, a1 = 2 * math.pi * i / 10, 2 * math.pi * (i + 1) / 10
        ring = [[bm.verts.new(P(gem_at.x + math.cos(a) * q, gem_at.y + math.sin(a) * q, d)) for a in (a0, a1)]
                for q, d in ((0.0052, 0.0030), (0.0036, 0.0062))]
        face((ring[0][0], ring[0][1], ring[1][1], ring[1][0]), 4)
        face((ring[1][0], ring[1][1], bm.verts.new(P(gem_at.x, gem_at.y, 0.0068))), 3)
    # drops hanging over the hair from the lower horn: each point laid on the hair's own surface
    for az, drop, size in ((-55.5, 9.0, 0.8), (-50.5, 13.5, 1.0), (-45.5, 9.5, 0.8)):
        horn = P(math.cos(math.radians(250 + (az + 50) * 5)) * R, math.sin(math.radians(250 + (az + 50) * 5)) * R, 0.0012)
        chain = [horn]
        for i in range(1, 5):
            chain.append(on_hair(body, hair_objs, az, 21.5 - drop * i / 4, lift=0.0032)[0])
        tube(chain, 0.0006, 5, sides=4)
        end, out_n = on_hair(body, hair_objs, az, 21.5 - drop - 3.2, lift=0.0042)
        crystal(end, (end - chain[-1]).normalized(), out_n, 0.0080 * size, 0.0030 * size, 3, tail=0.55)
    me = bpy.data.meshes.new("Crescent ornament")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("Crescent ornament", me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


# ---------------------------------------------------------------------------------------------------
# painting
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


def tri(x):
    """Triangle wave 0..1..0 with period 1."""
    x = x % 1.0
    return 1 - abs(2 * x - 1)


def paint_hair(ob, body, data, occluders, ring_z, inner=False):
    me = ob.data
    if "Col" not in me.color_attributes:
        me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    col = me.color_attributes["Col"]
    dg = bpy.context.evaluated_depsgraph_get()
    trees = body.trees + [BVHTree.FromObject(o, dg) for o in occluders]
    H, L, M, S, D = (hexrgb(PAL[k]) for k in ("high", "light", "mid", "shadow", "deep"))
    rnd = random.Random(7)
    band_shift = {}
    vc = {}
    for v in me.vertices:
        n = v.normal
        p = v.co + n * 0.0012
        free = sum(1 for d in hemisphere(n) if all(tr.ray_cast(p, d, 0.03)[0] is None for tr in trees))
        ao = 0.40 + 0.60 * free / 8
        shadowed = any(tr.ray_cast(p, KEY, 0.25)[0] is not None for tr in trees)
        lit = smooth((n.dot(KEY) + 0.02) / 0.16) * (0.2 if shadowed else 1.0)
        behind = smooth((n.dot(BACK_KEY) + 0.05) / 0.75)
        if behind > 0 and any(tr.ray_cast(p, BACK_KEY, 0.25)[0] is not None for tr in trees):
            behind *= 0.35
        s, u, f, idx = data[v.index]
        if ob.name in PAINTED:                              # colour comes from back_texture(): light only here
            k = max(lit, 0.84 * behind) * (0.55 + 0.45 * ao)
            c = mix(hexrgb("#a3abcd"), (1.0, 1.0, 1.0), k)
            shade = 0.72 + 0.28 * smooth((ao - 0.4) / 0.45)
            vc[v.index] = [x * shade for x in c]
            continue
        lit = max(lit, 0.72 * behind)
        if inner and idx >= 500:                            # the back curtain: painted like clumps
            inner_v = False
        else:
            inner_v = inner
        if inner_v:                                         # the shell cap: the hair mass seen between clumps
            c = mix(D, S, smooth(ao * 1.1 - 0.1) * (0.4 + 0.6 * lit))
        else:
            c = mix(mix(D, S, ao), mix(M, L, 0.25 + 0.75 * ao), lit)
            # clump volume: edges and underside fall into shade
            c = mix(c, mix(S, D, 0.35), min(0.7, 0.38 * abs(u) ** 2.4 + (0.22 if f < -0.3 else 0.0)))
            if idx >= 100:                                  # sheets: a dark crease where two clumps meet
                c = mix(c, D, 0.55 * smooth((abs(u) - 0.80) / 0.2))
            # roots sit in the shadow of the mass, tips catch a cool light
            c = mix(c, S, 0.25 * (1 - smooth(s / 0.25)))
            c = mix(c, [x * 1.04 for x in L], 0.18 * smooth((s - 0.7) / 0.3) * lit)
            # serrated angel ring across the crown (each clump's band at its own height, spiky edges)
            if idx not in band_shift:
                band_shift[idx] = rnd.uniform(-0.004, 0.004)
            dz = v.co.z - (ring_z + band_shift[idx])
            spike = 0.0035 + 0.006 * tri(u * 1.5 + idx * 0.37)
            band = max(0.0, 1 - abs(dz) / spike) * max(0.0, n.dot(Vector((0, -0.55, 0.83)).normalized())) * lit
            c = mix(c, H, min(1.0, band * 1.3))
        vc[v.index] = [c[0] * 0.985, c[1] * 0.995, min(1.0, c[2] * 1.03)]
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
    me = ob.data
    if "Col" not in me.color_attributes:
        me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    col = me.color_attributes["Col"]
    part = me.attributes["part"]
    for poly in me.polygons:                                # cut facets: one light per face, with a glint
        n, base = poly.normal, hexrgb(ORNAMENT[part.data[poly.index].value])
        t = smooth((n.dot(KEY) + 0.25) / 1.0)
        k = 0.50 + 0.52 * t
        glint = 0.45 * smooth((n.dot(KEY) - 0.90) / 0.08)
        for li in poly.loop_indices:
            col.data[li].color = tuple(min(1.0, b * k + (1 - b * k) * glint) for b in base) + (1.0,)
    me.attributes.remove(part)


# ---------------------------------------------------------------------------------------------------
# material: unlit, vertex colour x fine strand texture (the importer's unlit node layout, so the glTF
# exporter writes KHR_materials_unlit with a base colour texture and COLOR_0)
# ---------------------------------------------------------------------------------------------------
_TEX = None


def strand_texture():
    global _TEX
    if _TEX:
        return _TEX
    import numpy as np
    w, h = 256, 512
    rnd = np.random.default_rng(1215)
    x = np.arange(w)[None, :] / w
    y = np.arange(h)[:, None] / h
    img = np.ones((h, w))
    for _ in range(46):                                    # fine filaments running along the lock
        cx, amp, ph = rnd.random(), rnd.uniform(0.002, 0.01), rnd.uniform(0, 6.3)
        width, depth = rnd.uniform(0.003, 0.010), rnd.uniform(0.02, 0.06)
        centre = cx + amp * np.sin(y * 6.3 * 2 + ph)
        d = np.minimum(np.abs(x - centre), 1 - np.abs(x - centre))
        img -= depth * np.exp(-(d / width) ** 2)
    img = np.clip(img + 0.03, 0.88, 1.0)
    rgba = np.stack([img, img, img * 1.0, np.ones_like(img)], axis=-1).astype(np.float32)
    im = bpy.data.images.new("Silver filament", w, h, alpha=False)
    im.pixels.foreach_set(rgba.ravel())
    im.pack()
    _TEX = im
    return im


PAINTED = {"Back hair upper": "back", "Back hair mid": "back", "Hair mass": "mass", "Bangs": "front",
           "Side locks R": "front", "Side locks L": "front", "Braid": "front"}
_STRANDS = {}


def strands(rnd, W, H, clumps, ring=None, base=0.70, locks=5, sheen=True):
    """Hair painted strand by strand on a strip of `clumps` pointed clumps (x across, y root to tip): locks
    with a lit and a shaded side, fine hairs that gather toward each tip, a serrated ring of light at
    y = ring, cooler toward the ends. Returns (tone 0..1, coolness 0..1)."""
    import numpy as np

    def sm(t):
        t = np.clip(t, 0, 1)
        return t * t * (3 - 2 * t)

    x = (np.arange(W) + 0.5) / W * clumps
    y = ((np.arange(H) + 0.5) / H)[:, None]
    tone = np.zeros((H, W))
    for k in range(clumps):
        cols = np.where((x >= k) & (x < k + 1))[0]
        tc = ((x[cols] - k) * 2 - 1)[None, :]
        gather = 1 - 0.55 * sm((y - 0.55) / 0.45) ** 1.5
        q = tc / gather                                      # strands run toward the tip's point
        t = np.full((H, len(cols)), base) + rnd.uniform(-0.035, 0.035)
        edges = np.sort(np.concatenate([[-1.0], np.linspace(-1, 1, locks + 1)[1:-1] + rnd.uniform(-0.12, 0.12, locks - 1), [1.0]]))
        jag = np.zeros_like(t)
        for a, b in zip(edges, edges[1:]):                   # locks: each its own tone, and a dark seam
            inside = (q >= a) & (q < b)
            t += inside * rnd.uniform(-0.05, 0.05)
            jag += inside * rnd.uniform(-1, 1)
            reach = rnd.uniform(0.05, 0.35)
            seam = np.exp(-((q - a) / 0.030) ** 2) * sm((y - reach) / 0.2)
            t -= 0.17 * seam
            t += 0.07 * np.exp(-((q - a - 0.07) / 0.045) ** 2) * sm((y - reach) / 0.2)   # its lit edge
        t -= 0.13 * sm((q + 0.10 * jag - 0.30) / 0.10)       # the side turned from the light
        for _ in range(22):                                  # fine hairs, each fading in and out
            c, w = rnd.uniform(-1, 1), rnd.uniform(0.010, 0.026)
            y0, y1 = sorted(rnd.uniform(0.0, 1.05, 2))
            bow = rnd.uniform(-0.05, 0.05) * np.sin(y * 3.1 + rnd.uniform(0, 6))
            on = sm((y - y0) / 0.10) * sm((y1 + 0.12 - y) / 0.10)
            t += rnd.choice([-0.10, -0.08, 0.07, 0.09]) * np.exp(-((q - c - bow) / w) ** 2) * on
        t -= 0.26 * sm((np.abs(tc) - 0.84) / 0.16) * sm((y - 0.05) / 0.2)     # where two clumps meet
        if sheen:
            t += 0.05 * np.exp(-((y - 0.52) / 0.10) ** 2)    # soft sheen on the shoulder blades
        if ring:
            mid, size = ring
            n = 9
            cell = np.clip(((tc[0] + 1) / 2 * n).astype(int), 0, n - 1)
            frac = np.abs(((tc[0] + 1) / 2 * n) % 1 * 2 - 1)
            up, dn = rnd.uniform(0.35, 1.0, n)[cell] * size, rnd.uniform(0.45, 1.4, n)[cell] * size
            c = mid + rnd.uniform(-0.16, 0.16) * size + 0.2 * size * tc[0] ** 2
            top, bot = c - up * (1 - frac), c + dn * (1 - frac)
            band = sm((y - top[None, :]) / 0.006 + 0.5) * sm((bot[None, :] - y) / 0.006 + 0.5)
            t = t + band * (0.99 - t) * 0.92
        tone[:, cols] = t
    return tone, np.broadcast_to(sm((y - 0.74) / 0.26), tone.shape)


def strand_image(kind, ring_z=None, top_z=None, sheet_top=None):
    """"back": the two outer sheets side by side (upper 9 clumps with the ring, mid 11); "mass": the hair
    underneath, 32 clumps right round the head, its ring at the same height; "front": the bangs, both side
    locks and a braid strand (u ranges in FRONT)."""
    if kind in _STRANDS:
        return _STRANDS[kind]
    import tempfile
    import numpy as np
    if kind == "back":
        rnd = np.random.default_rng(1908)
        halves = [strands(rnd, 1024, 1024, 9, ring=((sheet_top - ring_z) / (sheet_top - 0.735), 0.050)),
                  strands(rnd, 1024, 1024, 11)]
        tone, cool = (np.concatenate([h[i] for h in halves], axis=1) for i in (0, 1))
    elif kind == "front":
        rnd = np.random.default_rng(1910)
        W, n = 2048, len(BANG_CLUMPS)
        px = {k: round((b - a) * W) for k, (a, b) in FRONT.items()}
        px["braid"] = W - sum(px[k] for k in ("bangs", "right", "left"))
        parts = [strands(rnd, px["bangs"], 1024, n, ring=(BANG_RING, 0.050), base=0.78, locks=4, sheen=False),
                 strands(rnd, px["right"], 1024, 3, base=0.76), strands(rnd, px["left"], 1024, 3, base=0.76),
                 strands(rnd, px["braid"], 1024, 1, base=0.76, locks=9, sheen=False)]
        tone, cool = (np.concatenate([p[i] for p in parts], axis=1) for i in (0, 1))
    else:
        span = top_z - MASS_HEM
        tone, cool = strands(np.random.default_rng(1909), 2048, 1024, 32, ring=((top_z - ring_z) / span, 0.0125 / span))
    stops = np.array([0.0, 0.36, 0.62, 0.84, 1.0])
    pal = np.array([[int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)] for c in ("#505a83", "#8a94ba", "#bcc6e0", "#e6ebf6", "#ffffff")])
    rgb = np.stack([np.interp(np.clip(tone, 0, 1), stops, pal[:, i]) for i in range(3)], axis=-1)
    ice = np.array([0.66, 0.78, 0.97])
    cool = cool[..., None]
    rgb = rgb * (1 - 0.42 * cool) + rgb * ice * 0.42 * cool + 0.02 * cool
    rgba = np.concatenate([np.clip(rgb, 0, 1), np.ones(tone.shape + (1,))], axis=-1)[::-1].astype(np.float32)
    im = bpy.data.images.new(f"Hair strands {kind}", rgba.shape[1], rgba.shape[0], alpha=False)
    im.pixels.foreach_set(rgba.ravel())
    im.filepath_raw = f"{tempfile.mkdtemp()}/hair_{kind}.jpg"   # a JPEG: a quarter of the PNG's size
    im.file_format = "JPEG"
    im.save()
    im.pack()
    _STRANDS[kind] = im
    return im


def hair_material(name, textured=True, image=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    emit = nt.nodes.new("ShaderNodeEmission")
    lp = nt.nodes.new("ShaderNodeLightPath")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    ms = nt.nodes.new("ShaderNodeMixShader")
    if textured:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = image or strand_texture()
        mx = nt.nodes.new("ShaderNodeMix")
        mx.data_type = "RGBA"
        mx.blend_type = "MULTIPLY"
        mx.inputs["Factor"].default_value = 1.0
        nt.links.new(tex.outputs["Color"], mx.inputs["A"])
        nt.links.new(vcol.outputs["Color"], mx.inputs["B"])
        nt.links.new(mx.outputs["Result"], emit.inputs["Color"])
    else:
        nt.links.new(vcol.outputs["Color"], emit.inputs["Color"])
    nt.links.new(lp.outputs["Is Camera Ray"], ms.inputs["Fac"])
    nt.links.new(tr.outputs["BSDF"], ms.inputs[1])
    nt.links.new(emit.outputs["Emission"], ms.inputs[2])
    nt.links.new(ms.outputs["Shader"], out.inputs["Surface"])
    return m


# ---------------------------------------------------------------------------------------------------
# skinning: head above the neck, the torso below (long hair follows the body, not the head turn)
# ---------------------------------------------------------------------------------------------------
def skin_hair(ob, arm):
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
    mass, mass_data = shell(body, rnd)
    dg = bpy.context.evaluated_depsgraph_get()
    body.extra = [BVHTree.FromObject(mass, dg)]
    # two outer layers over the back: a short crown layer and a mid layer, each with its own pointed hem
    upper, upper_d = layer_sheet(body, "Back hair upper", 128, 232, 62, lambda rel: 0.735 + 0.02 * smooth(rel / 68),
                                 9, 0.0045, 600, rows=24, tip_depth=0.040, atlas=(0.0, 0.5))
    body.extra.append(BVHTree.FromObject(upper, bpy.context.evaluated_depsgraph_get()))
    mid, mid_d = layer_sheet(body, "Back hair mid", 120, 240, 46, lambda rel: 0.655 + 0.03 * smooth(rel / 76),
                             11, 0.0030, 650, rows=28, tip_depth=0.045, atlas=(0.5, 1.0))
    fringe_ob, fringe_data = fringe(body, rnd)
    side_sheets = side_locks(body, rnd)
    br = Sheet("Braid")
    tie = braid(body, br)
    parts = {"Hair mass": (mass, mass_data, False), "Bangs": (fringe_ob, fringe_data, False)}
    for ob, data in side_sheets:
        parts[ob.name] = (ob, data, False)
    parts["Back hair upper"] = (upper, upper_d, False)
    parts["Back hair mid"] = (mid, mid_d, False)
    parts[br.name] = (br.mesh(), br.data, False)
    objs_only = [o for o, _, _ in parts.values()]
    ring_z = body.top - 0.024
    crown_ring = root_on_shell(body, 180, 62, sink=0.0).z - 0.050   # the ring of light on the back of the head
    mats = {False: hair_material("Silver hair"), True: hair_material("Silver hair mass")}
    out = {}
    for name, (ob, data, inner) in parts.items():
        paint_hair(ob, body, data, [o for o in objs_only if o is not ob], ring_z, inner=inner)
        kind = PAINTED.get(name)
        if kind and kind not in mats:
            mats[kind] = hair_material(f"Silver hair {kind}", image=strand_image(
                kind, ring_z=crown_ring, top_z=body.scalp(0, 88)[0].z + volume(0, 88), sheet_top=root_on_shell(body, 180, 62, sink=0.0).z))
        ob.data.materials.append(mats[kind or inner])
        skin_hair(ob, arm)
        out[name] = ob
    bow = braid_ribbon(tie)
    unlit("Ice blue ribbon", bow)
    skin_hair(bow, arm)
    out["Braid ribbon"] = bow
    orn = crescent(body, [o for o in objs_only if o is not mass])
    paint_ornament(orn)
    unlit("Ice crescent", orn)
    skin_hair(orn, arm)
    out["Crescent ornament"] = orn
    return out
