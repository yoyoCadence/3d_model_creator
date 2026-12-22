"""璃音's outfit (R3a): bishop sleeves, a stand collar and button placket on the blouse, a navy underbust
corset with silver lacing, a two-layer pleated skirt (navy over a white lace petticoat), and the shared
base legs recoloured (white stockings, navy boots, ice-blue ribbons).

Same conventions as the rest of the build: Blender metres of a 1.0-tall model, front = -Y, her left = +X;
unlit materials with lighting baked into per-corner colour (bake_cel from build_rinne).
"""
from __future__ import annotations

import colorsys
import math

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

import jewel
import ribbon

NAVY, NAVY_DARK, SILVER, SNOW, ICE = "#25335a", "#141d36", "#cfd7e6", "#f3f4f8", "#5aa8e6"


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def lin_to_srgb(c):
    c = max(0.0, c)
    return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def mesh_from(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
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


def ring_mesh(name, rings, closed=True, cap_ends=False):
    """Faces between consecutive rings of equal length (lists of Vectors)."""
    verts, faces = [], []
    n = len(rings[0])
    for r in rings:
        verts.extend(r)
    for j in range(len(rings) - 1):
        for i in range(n if closed else n - 1):
            a, b = j * n + i, j * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    if cap_ends:
        faces.append(tuple(range(n - 1, -1, -1)))
        faces.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    return mesh_from(name, verts, faces)


class Figure:
    """Ray casts against the figure for tailoring (the dress form, shoulders, head)."""

    def __init__(self, objs, names=("Blouse", "Shoulders", "Head")):
        dg = bpy.context.evaluated_depsgraph_get()
        self.trees = [BVHTree.FromObject(objs[n], dg) for n in names if n in objs]

    def radius(self, axis, r):
        rad = 0.0
        for tr in self.trees:
            hit = tr.ray_cast(axis + r * 0.4, -r, 0.4)
            if hit[0] is not None:
                rad = max(rad, (hit[0] - axis).dot(r))
        return rad

    def torso_radius(self, axis, r):
        """R21: the first surface met going out from the axis: the torso, never the arm hanging beside it."""
        hit = self.trees[0].ray_cast(axis, r, 0.4)
        while hit[0] is not None and hit[1].dot(r) <= 0:         # (an inner layer, seen from behind)
            hit = self.trees[0].ray_cast(hit[0] + r * 0.0005, r, 0.4)
        return (hit[0] - axis).dot(r) if hit[0] is not None else None

    def surface(self, p, d):
        """First hit along d from p (or None)."""
        best = None
        for tr in self.trees:
            hit = tr.ray_cast(p, d, 0.5)
            if hit[0] is not None and (best is None or hit[3] < best[3]):
                best = hit
        return best


def drape(zs, rads, slope=0.7):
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


# ---------------------------------------------------------------------------------------------------
# sleeves: shoulder cap to wrist along the bones, a bishop puff on the forearm gathered into a cuff
# ---------------------------------------------------------------------------------------------------
def bone_points(arm, side):
    mw = arm.matrix_world
    b = arm.data.bones
    return [mw @ b[f"upper_arm.{side}"].head_local, mw @ b[f"forearm.{side}"].head_local,
            mw @ b[f"hand.{side}"].head_local]


SLEEVE_SEG = 48
CUFF = (0.900, 0.914, 0.986, 1.0)          # forearm parameter: silver edge, navy band, silver edge


def sleeve(arm, side):
    """R22: a bishop sleeve with irregular gathers into a navy cuff, creases in the bend of the elbow and a
    fluted frill. Returns (object, joints, per-vertex shade 0..1 = how deep in a fold, the cuff's first row)."""
    sh, el, wr = bone_points(arm, side)
    start = sh + (sh - el).normalized() * 0.030 + Vector((-0.020 if side == "L" else 0.020, 0, 0.008))   # cap over the shoulder
    n_up = 22
    ups = [i / n_up for i in range(n_up)]
    los = [CUFF[0] * i / 27 for i in range(27)] + list(CUFF)
    path = [start.lerp(el, u) for u in ups] + [el.lerp(wr, lo) for lo in los]
    seg, total = SLEEVE_SEG, len(path)
    phase = 0.7 if side == "L" else 2.1
    len_up, len_lo = (el - start).length, (wr - el).length
    rings, shade = [], []

    def frame(tan):
        u = tan.cross(Vector((0, -1, 0))).normalized()
        return u, u.cross(tan).normalized()
    for j, c in enumerate(path):
        tan = (path[min(total - 1, j + 1)] - path[max(0, j - 1)]).normalized()
        u, v = frame(tan)
        up, lo = (ups[j], 0.0) if j < n_up else (1.0, los[j - n_up])
        # radius profile: shoulder cap, fitted upper arm, puff over the forearm, gathered at the wrist
        r = 0.031 - 0.006 * smooth(up) if j < n_up else 0.025 + 0.012 * math.sin(math.pi * min(1.0, lo / 0.9)) ** 1.4
        if lo >= CUFF[0]:
            r = 0.0212 - 0.0014 * (lo - 0.9) / 0.1
        gather = smooth((lo - 0.30) / 0.42) if lo < CUFF[0] - 0.001 else 0.0
        bend = (lo * len_lo if j >= n_up else (up - 1) * len_up)               # distance along the arm from the elbow
        crease = math.exp(-(bend / 0.020) ** 2)
        for_ring, for_shade = [], []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            wave = 0.66 * math.cos(9 * a + phase + 0.9 * math.sin(2 * a + phase)) + 0.34 * math.cos(5 * a - 1.3 * phase + 3 * lo)
            inner = smooth((math.sin(a) + 0.15) / 0.8)                         # the bend opens to the front (v = front)
            rib = math.cos(bend / 0.0021 + 1.6 * math.cos(a) + phase)
            fold = 0.0026 * gather * wave + 0.0011 * crease * inner * rib
            for_ring.append(c + (u * math.cos(a) + v * math.sin(a)) * (r + fold))
            for_shade.append(min(1.0, gather * smooth((0.35 - wave) / 0.8) + 0.9 * crease * inner * smooth((0.3 - rib) / 0.7)))
        rings.append(for_ring)
        shade += for_shade
    # a short fluted frill out of the cuff over the back of the hand
    c = path[-1]
    tan = (path[-1] - path[-2]).normalized()
    u, v = frame(tan)
    for t in (0.3, 0.65, 1.0):
        for_ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            flute = math.cos(12 * a)
            r = 0.0195 + 0.0125 * t + 0.0026 * flute * t
            for_ring.append(c + tan * (0.011 * t + 0.0012 * flute * t) + (u * math.cos(a) + v * math.sin(a)) * r)
            shade.append(0.85 * t * smooth((0.2 - flute) / 0.9) + 0.25 * (1 - t))
        rings.append(for_ring)
    ob = ring_mesh(f"Sleeve {side}", rings)
    return ob, (sh, el, wr), shade, n_up + 27


def tuck_under(objs, depth=0.010):
    """R23: draw in what a layer above always hides, so that it cannot come through when she moves: the blouse
    and the sleeves under the capelet (the front of the shoulder showed white as her arm swung back at a run),
    the corset's end under the skirt's waistband. Nothing near an edge of the layer above is moved. Run last:
    the capelet is draped and the colliders are measured on the full shapes."""
    cape = objs["Capelet"]
    co = [cape.matrix_world @ v.co for v in cape.data.vertices]
    tree = BVHTree.FromPolygons(co, [tuple(p.vertices) for p in cape.data.polygons])
    rim = [co[j * CAPE_COLS + k] for j in range(CAPE_ROWS) for k in range(CAPE_COLS)
           if j in (0, CAPE_ROWS - 1) or k in (0, CAPE_COLS - 1)]
    edge = KDTree(len(rim))
    for i, p in enumerate(rim):
        edge.insert(p, i)
    edge.balance()
    moved = {}
    for name in ("Blouse", "Sleeve L", "Sleeve R"):
        ob = objs[name]
        mw, inv = ob.matrix_world, ob.matrix_world.inverted()
        turn = mw.to_3x3()
        new = {}
        for v in ob.data.vertices:
            p, n = mw @ v.co, (turn @ v.normal).normalized()
            if tree.ray_cast(p + n * 0.0002, n, 0.035)[0] is None:
                continue
            w = smooth((edge.find(p)[2] - 0.010) / 0.028)
            if w > 0:
                new[v.index] = inv @ (p - n * depth * w)
        for i, p in new.items():
            ob.data.vertices[i].co = p
        ob.data.update()
        moved[name] = len(new)
    for name in ("Corset", "Corset lacing", "Blouse"):
        for v in objs[name].data.vertices:
            w = 0.008 * smooth((0.6165 - v.co.z) / 0.010)
            if name == "Blouse":                             # and the blouse inside the corset, all the way up it
                w += 0.007 * smooth((0.690 - v.co.z) / 0.020)
            axis = Vector((0.0, -0.022, v.co.z))
            v.co = v.co - (v.co - axis).normalized() * w
        objs[name].data.update()
    # R24: inside the corset the blouse bends exactly as the corset does (its own weights leaned more on the
    # chest: at the top of a jump, her back arched, the blouse came through the front of the corset)
    cor, blo = objs["Corset"], objs["Blouse"]
    kd = KDTree(len(cor.data.vertices))
    for v in cor.data.vertices:
        kd.insert(v.co, v.index)
    kd.balance()
    top = max(v.co.z for v in cor.data.vertices)
    names = {g.index: g.name for g in cor.vertex_groups}
    held = {v.index: {names[g.group]: g.weight for g in v.groups if g.weight > 1e-4} for v in cor.data.vertices}
    own = {g.index: g.name for g in blo.vertex_groups}
    follow = 0
    for v in blo.data.vertices:
        share = smooth((top + 0.004 - v.co.z) / 0.010)
        if share <= 0:
            continue
        near = kd.find_n(v.co, 4)
        reach = sum(1 / (d + 1e-4) for _, _, d in near)
        want = {own[g.group]: g.weight * (1 - share) for g in v.groups}
        for _, i, d in near:
            for n, w in held[i].items():
                want[n] = want.get(n, 0) + w * share / (d + 1e-4) / reach
        for n, w in want.items():
            (blo.vertex_groups.get(n) or blo.vertex_groups.new(name=n)).add([v.index], w, "REPLACE")
        follow += 1
    moved["Blouse inside the corset"] = follow
    print("RINNE tucked under:", moved)


def round_sleeve_head(ob, rows=6):
    """R23: close the sleeve's top into a rounded head. The open tube turned up through the capelet at the
    shoulder when she raised her arm. (Done after the capelet is draped, which should lie on the full sleeve.)"""
    vs = ob.data.vertices
    for j in range(rows):
        ring = [vs[j * SLEEVE_SEG + k] for k in range(SLEEVE_SEG)]
        c = sum((v.co for v in ring), Vector()) / SLEEVE_SEG
        f = math.sqrt(max(0.02, 1 - (1 - j / rows) ** 2))
        for v in ring:
            v.co = c + (v.co - c) * f
    ob.data.update()


def skin_chain(ob, arm, side, joints):
    """Sleeve weights along shoulder -> upper arm -> forearm -> hand with soft joints."""
    sh, el, wr = joints
    names = [f"shoulder.{side}", f"upper_arm.{side}", f"forearm.{side}", f"hand.{side}", "chest"]
    g = {n: ob.vertex_groups.new(name=n) for n in names}
    for v in ob.data.vertices:
        p = v.co
        t_up = (p - sh).dot(el - sh) / (el - sh).length_squared
        t_lo = (p - el).dot(wr - el) / (wr - el).length_squared
        w = {}
        if t_up < 0.15:
            k = smooth((0.15 - t_up) / 0.35)
            w["chest"] = 0.35 * k
            w[f"shoulder.{side}"] = 0.65 * k
            w[f"upper_arm.{side}"] = 1 - k
        elif t_lo < 0:
            k = smooth((t_up - 0.85) / 0.3)
            w[f"upper_arm.{side}"] = 1 - k
            w[f"forearm.{side}"] = k
        elif t_lo < 0.92:
            k = smooth(0.5 - t_lo / 0.3) if t_lo < 0.15 else 0.0
            w[f"upper_arm.{side}"] = k
            w[f"forearm.{side}"] = 1 - k
        else:
            k = smooth((t_lo - 0.92) / 0.12)
            w[f"forearm.{side}"] = 1 - k
            w[f"hand.{side}"] = k
        tot = sum(w.values()) or 1
        for n, x in w.items():
            if x > 1e-4:
                g[n].add([v.index], x / tot, "REPLACE")
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    ob.parent = arm


# ---------------------------------------------------------------------------------------------------
# blouse details: stand collar, centre-front placket with silver buttons
# ---------------------------------------------------------------------------------------------------
def collar(fig):
    """A stand collar round the neck: a band from the blouse neckline up the neck, rolled top edge."""
    seg, rows = 48, 8
    rings = []
    for j in range(rows):
        t = j / (rows - 1)
        z = 0.797 + 0.021 * t                    # R10: top lowered 0.825 -> 0.818 so a neck shows under the chin
        axis = Vector((0.0, -0.010 - 0.006 * t, z))
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            r = Vector((math.sin(a), -math.cos(a), 0))
            rad = max(fig.radius(axis, r), 0.024)
            front_open = 0.0015 * math.exp(-((a - 0) / 0.18) ** 2 if a < math.pi else -((a - 2 * math.pi) / 0.18) ** 2)
            ring.append(axis + r * (rad + 0.0024 + 0.0008 * math.sin(math.pi * t) + front_open))
        rings.append(ring)
    # roll the top edge outward a little
    top = rings[-1]
    axis = Vector((0.0, -0.016, 0.818))
    rings.append([axis + (p - axis) * 1.025 + Vector((0, 0, -0.0015)) for p in top])
    return ring_mesh("Collar", rings)


def placket_and_buttons(fig):
    """The front placket (a narrow raised strip down the centre front over the bust) and silver buttons."""
    zs = [0.790 - i * 0.004 for i in range(26)]
    strip_rows, buttons = [], []
    for z in zs:
        row = []
        for x in (-0.0065, -0.003, 0.0, 0.003, 0.0065):
            hit = fig.surface(Vector((x, -0.4, z)), Vector((0, 1, 0)))
            p = hit[0] if hit else Vector((x, -0.08, z))
            n = hit[1] if hit else Vector((0, -1, 0))
            row.append(p + n * (0.0018 + 0.0006 * (1 - abs(x) / 0.0065)))
        strip_rows.append(row)
    verts, faces = [], []
    for r in strip_rows:
        verts.extend(r)
    for j in range(len(strip_rows) - 1):
        for i in range(4):
            a = j * 5 + i
            faces.append((a, a + 1, a + 6, a + 5))
    placket = mesh_from("Placket", verts, faces)
    bm = bmesh.new()
    for z in (0.782, 0.758, 0.734, 0.712):
        hit = fig.surface(Vector((0, -0.4, z)), Vector((0, 1, 0)))
        if not hit:
            continue
        p, n = hit[0], hit[1]
        geo = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.0032)
        for v in geo["verts"]:
            local = v.co.copy()
            local.y *= 0.45
            v.co = p + n * 0.0032 + local
    me = bpy.data.meshes.new("Buttons")
    bm.to_mesh(me)
    bm.free()
    btn = bpy.data.objects.new("Buttons", me)
    bpy.context.scene.collection.objects.link(btn)
    for poly in me.polygons:
        poly.use_smooth = True
    return placket, btn


# ---------------------------------------------------------------------------------------------------
# underbust corset and the skirt
# ---------------------------------------------------------------------------------------------------
def body_ring(fig, z, seg, lift):
    axis = Vector((0.0, -0.022, z))
    out = []
    for k in range(seg):
        a = 2 * math.pi * k / seg
        r = Vector((math.sin(a), -math.cos(a), 0))
        rad = fig.radius(axis, r)
        if abs(math.cos(a)) < 0.62:                              # the flanks, where the upper arm is in the way
            rad = min(rad, fig.torso_radius(axis, r) or rad)
        out.append(axis + r * (rad + lift))
    return out


CORSET_SEG, CORSET_PANELS = 96, 12


def corset(fig):
    seg = CORSET_SEG
    zs = [0.598 + i * 0.004 for i in range(26)]                  # hip line to just under the bust
    rings = []
    for z in zs:
        t = (z - zs[0]) / (zs[-1] - zs[0])
        rings.append(body_ring(fig, z, seg, 0.0032 + 0.0008 * math.sin(math.pi * t)))
    # the top edge dips at the centre front (a sweetheart curve under the bust)
    ob = ring_mesh("Corset", rings)
    return ob, zs


def lacing(fig, zs):
    """Silver cords criss-crossing a centre-front gap (thin tubes) through eyelets, tied in a bow at the top."""
    bm = bmesh.new()
    _, dark = ribbon.layers(bm)

    def rod(c, d, r0, r1, sides):
        geo = bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=r0, radius2=r1, depth=d.length)
        q = d.to_track_quat("Z", "Y")
        for v in geo["verts"]:
            v.co = c + q @ v.co
            v[dark] = 1.0
    pts = []
    for i, z in enumerate(zs[2:-7:2]):                         # (up to where the bust starts to push it out)
        for x in (-0.0055, 0.0055):
            hit = fig.surface(Vector((x, -0.4, z)), Vector((0, 1, 0)))
            if hit:
                pts.append((i, x, hit[0] + hit[1] * 0.0052))
                rod(hit[0] + hit[1] * 0.0046, hit[1] * 0.0012, 0.0019, 0.0014, 10)
    by_row = {}
    for i, x, p in pts:
        by_row.setdefault(i, {})[x] = p
    rows = sorted(by_row)
    for i0, i1 in zip(rows, rows[1:]):
        a, b = by_row[i0], by_row[i1]
        for (x0, x1) in ((-0.0055, 0.0055), (0.0055, -0.0055)):
            if x0 in a and x1 in b:
                p0, p1 = a[x0], b[x1]
                rod((p0 + p1) / 2, p1 - p0, 0.0007, 0.0007, 6)
    top, below = (sum(by_row[r].values(), Vector()) / len(by_row[r]) for r in rows[-1:-3:-1])
    up = (top - below).normalized()
    out = Vector((1, 0, 0)).cross(up).normalized()
    ribbon.bow(bm, top + out * 0.0015 + up * 0.001, Vector((1, 0, 0)), up, out, size=0.62, tails=0.75)
    return ribbon.to_mesh(bm, "Corset lacing")


def shade_layer(ob):
    """Multiply the baked colour by the bow's own shade."""
    me = ob.data
    col, dark = me.color_attributes["Col"], me.attributes["shade"]
    shade = [d.value for d in dark.data]
    for loop in me.loops:
        scale_corner(col, loop.index, shade[loop.vertex_index])
    for name in ("part", "shade"):
        me.attributes.remove(me.attributes[name])


PLEAT_COLS = 8
SKIRT_TRIM = (0.0085, 0.0070, 0.0045)      # heights above the hem: a fine silver line, navy, a silver band
LACE_LOBES, LACE_BAND = 48, 0.030          # scallops round the petticoat, height of the lace texture


def skirt(fig, name, z_top, z_hem, flare, pleats, pleat_depth, lift, rows=26, scallop=0.0, trim=()):
    """A pleated skirt: hugs the figure at the waist, drapes over the hips (never moving back in),
    flares toward the hem; knife pleats grow deeper toward the hem; optional scalloped (lace) hem.
    R22: whole columns per pleat with a steep fold edge (they fell between columns and the edges wandered),
    and rows on the trim's own edges."""
    where = (0.0, 0.16, 0.32, 0.48, 0.64, 0.79, 0.91, 0.975) if not scallop else [i / PLEAT_COLS for i in range(PLEAT_COLS)]
    low = z_hem + (trim[0] if trim else 0.0)
    main = rows - len(trim)
    zs = [z_top + (low - z_top) * j / (main - 1) for j in range(main)] + [z_hem + t for t in trim[1:]] + ([z_hem] if trim else [])
    cols = []
    for k in range(pleats * PLEAT_COLS):
        saw = where[k % PLEAT_COLS]
        a = 2 * math.pi * (k // PLEAT_COLS + saw) / pleats
        r = Vector((math.sin(a), -math.cos(a), 0))
        rads = [fig.radius(Vector((0.0, -0.022, z)), r) for z in zs]
        env = drape(zs, rads, slope=1.2)
        col = []
        for j, z in enumerate(zs):
            t = (z_top - z) / (z_top - z_hem)
            deep = 0.25 + 0.75 * smooth(t / 0.6)
            if scallop:                                                      # soft ruffles, two scallops to a wave
                pleat = pleat_depth * deep * math.cos(a * pleats / 2)
                z += scallop * lace_edge(saw) * smooth((t - 0.8) / 0.2)
            else:
                pleat = pleat_depth * deep * (saw - 0.5)
            col.append(Vector((0.0, -0.022, z)) + r * (env[j] + lift + flare * smooth(t) ** 1.2 + pleat))
        cols.append(col)
    return ring_mesh(name, [[c[j] for c in cols] for j in range(len(zs))])


def lace_edge(x):
    """Height (0..1) of the scalloped edge across one scallop, x = 0..1: round lobes meeting in points."""
    return 1 - math.sin(math.pi * x) ** 0.55


def cells(ob, seg):
    """(face, row, column, [(loop, row of the corner, column of the corner)]) of a closed ring mesh; the
    columns run on past the seam."""
    me = ob.data
    for poly in me.polygons:
        at = [divmod(me.loops[li].vertex_index, seg) for li in poly.loop_indices]
        if max(k for _, k in at) - min(k for _, k in at) > seg / 2:
            at = [(j, k + seg if k < seg / 2 else k) for j, k in at]
        yield poly, min(j for j, _ in at), min(k for _, k in at), [(li, j, k) for li, (j, k) in zip(poly.loop_indices, at)]


def scale_corner(col, li, f):
    c = col.data[li].color
    f = f if isinstance(f, (tuple, list)) else (f, f, f)
    col.data[li].color = tuple(min(1.0, c[i] * f[i]) for i in range(3)) + (c[3],)


def paint_faces(ob, seg, base_hex, pick):
    """Whole faces in another cloth colour (crisp edges), keeping the baked light. pick(row, column) -> hex."""
    col = ob.data.color_attributes["Col"]
    base = [srgb_to_lin(int(base_hex[i:i + 2], 16) / 255) for i in (1, 3, 5)]
    for _, row, k, corners in cells(ob, seg):
        new = pick(row, k)
        if new:
            to = [srgb_to_lin(int(new[i:i + 2], 16) / 255) for i in (1, 3, 5)]
            for li, _, _ in corners:
                light = sum(col.data[li].color[:3]) / sum(base)
                col.data[li].color = tuple(min(1.0, t * light) for t in to) + (1.0,)


def shade_corset(ob):
    """Boned panels: a raised, lit channel at every seam, each panel rounding away from its middle."""
    col = ob.data.color_attributes["Col"]
    n = CORSET_SEG // CORSET_PANELS
    for _, row, k, corners in cells(ob, CORSET_SEG):
        at = k % n
        for li, j, kk in corners:
            if at in (0, n - 1):
                f = 2.1 if at == n - 1 else 1.55                             # channel: lit side, shaded side
            else:
                x = (kk - (k - at) - 1) / (n - 2)
                f = 0.95 + 0.65 * math.sin(math.pi * x)
            scale_corner(col, li, f * 1.12)


def shade_folds(ob, shade, deep=(0.56, 0.62, 0.84)):
    """White cloth: folds sink into a cool shade."""
    me = ob.data
    col = me.color_attributes["Col"]
    for loop in me.loops:
        w = shade[loop.vertex_index]
        if w > 0:
            scale_corner(col, loop.index, [1 + (d - 1) * w for d in deep])


def petticoat_lace(ob, seg, z_hem, scallop):
    """The petticoat's lace edge as a texture, one scallop repeated round the hem: a corded border, a row of
    eyelets following it, a snow crystal of holes in each scallop and a ribbon run through the top."""
    import numpy as np
    me = ob.data
    uv = me.uv_layers.new(name="UVMap") if not me.uv_layers else me.uv_layers[0]
    for _, row, k, corners in cells(ob, seg):
        for li, j, kk in corners:
            z = me.vertices[me.loops[li].vertex_index].co.z
            uv.data[li].uv = (kk / PLEAT_COLS, 0.01 + 0.98 * min(1.0, max(0.0, (z - z_hem) / LACE_BAND)))
    W, H = 256, 384
    wide = 2 * math.pi * 0.172 / LACE_LOBES                                  # one scallop in model units
    X, Y = np.meshgrid((np.arange(W) + 0.5) / W, (np.arange(H) + 0.5) / H * LACE_BAND)
    px = LACE_BAND / H * 1.4

    def on(d):                                                               # antialiased: 1 where d < 0
        t = np.clip(0.5 - d / px, 0, 1)
        return t * t * (3 - 2 * t)
    lift = Y - scallop * (1 - np.sin(np.pi * X) ** 0.55)                     # height above the scalloped edge
    cx = (X - 0.5) * wide
    hole = np.zeros_like(X)
    for i in range(7):                                                       # eyelets along the border
        t = (i + 0.5) / 7
        ex, ey = (t - 0.5) * wide, 0.0036 + scallop * (1 - math.sin(math.pi * t) ** 0.55) * 0.86
        hole = np.maximum(hole, on(np.hypot(cx - ex, Y - ey) - 0.00062))
    r, ang = np.hypot(cx, Y - 0.0098), np.arctan2(Y - 0.0098, cx)
    for i in range(6):                                                       # six petals round a stitched hub
        t = math.pi / 6 + i * math.pi / 3
        px_, py_ = cx - 0.0026 * math.cos(t), Y - 0.0098 - 0.0026 * math.sin(t)
        al, ac = px_ * math.cos(t) + py_ * math.sin(t), -px_ * math.sin(t) + py_ * math.cos(t)
        hole = np.maximum(hole, on((np.hypot(al / 1.7, ac) - 0.00072)))
    for sx in (-0.5, 0.5):                                                   # a diamond where two scallops meet
        hole = np.maximum(hole, on((np.abs(cx - sx * wide) / 0.8 + np.abs(Y - 0.0125) / 1.4 - 0.0011) * 0.8))
    cord = on(np.abs(lift - 0.0011) - 0.00035) + on(np.abs(Y - 0.0158) - 0.00030)
    ribbon = on(np.abs(Y - 0.0182) - 0.0015)
    slot = ribbon * on(np.abs(np.abs(X - 0.5) - 0.25) * wide - 0.0011)       # the ribbon dives under the lace
    rgb = np.ones((H, W, 3))
    for mask, tone in ((cord, (0.80, 0.84, 0.93)), (hole, (0.47, 0.52, 0.70)), (ribbon, (0.44, 0.68, 0.92)), (slot, (1.0, 1.0, 1.0))):
        m = np.clip(mask, 0, 1)[..., None]
        rgb = rgb * (1 - m) + np.array(tone) * m
    im = bpy.data.images.new("Petticoat lace", W, H, alpha=False)
    im.pixels.foreach_set(np.concatenate([rgb, np.ones((H, W, 1))], axis=-1).astype(np.float32).ravel())
    im.pack()
    textured_unlit(ob.data.materials[0], im)


# ---------------------------------------------------------------------------------------------------
# the capelet: navy, draped over the shoulders and sleeves from the collar base, open at the centre
# front, a folded hem; silver embroidery painted along the hem and the front edges after the bake
# ---------------------------------------------------------------------------------------------------
CAPE_COLS, CAPE_ROWS = 168, 30
CAPE_OPEN = 0.20        # half-angle of the front opening (radians)


def _folds():
    """R21: the capelet's folds: (angle, half width, strength, start), irregular, soft over the bust where the
    cloth is held out and deepest at the sides and back."""
    import random
    rnd = random.Random(2104)
    out, a = [], CAPE_OPEN + 0.10
    while a < 2 * math.pi - CAPE_OPEN - 0.08:
        hw = rnd.uniform(0.075, 0.135)
        taut = smooth((math.cos(a) - 0.1) / 0.5)
        start = rnd.uniform(0.10, 0.42)
        if 0.7 < a < 2.4:                                        # the braid lies on this shoulder
            start = 0.68
        out.append((a, hw, rnd.uniform(0.65, 1.0) * (1 - 0.85 * taut), max(start, 0.5 * taut)))
        a += hw * rnd.uniform(1.75, 2.5)
    return out


def cape_fold(a, t):
    """Height (0..1) and sideways slope (-1..1) of the folds at angle a, t = 0 neck .. 1 hem."""
    h = d = 0.0
    for c, hw, k, start in _FOLDS:
        x = (a - c) / hw
        if abs(x) < 1:
            g = k * smooth((t - start) / (1.02 - start))
            h += g * math.cos(math.pi / 2 * x) ** 2
            d += -g * math.sin(math.pi * x)
    return h, d


_FOLDS = _folds()


def capelet(fig):
    cols, rows = CAPE_COLS, CAPE_ROWS
    a0, a1 = CAPE_OPEN, 2 * math.pi - CAPE_OPEN
    colsets = []
    for k in range(cols):
        a = a0 + (a1 - a0) * k / (cols - 1)
        r = Vector((math.sin(a), -math.cos(a), 0))
        front = math.cos(a)                                   # 1 at the front, -1 at the back
        hem = 0.700 + 0.042 * smooth(front)                    # rests on the upper bust in front
        top_axis = Vector((0.0, -0.014, 0.812))
        top_r = fig.radius(top_axis, r) + 0.0045
        zs = [0.812 + (hem - 0.812) * smooth(j / (rows - 1)) ** 0.85 for j in range(rows)]
        rads = [fig.radius(Vector((0.0, -0.02 if z < 0.80 else -0.014, z)), r) for z in zs]
        env = drape(zs, rads, slope=0.9)
        col = []
        for j, z in enumerate(zs):
            t = j / (rows - 1)
            ripple = 0.0068 * cape_fold(a, t)[0]
            rr = max(env[j] + 0.0055 + 0.010 * smooth(t) ** 1.5 + ripple, top_r if j == 0 else 0)
            col.append(Vector((0.0, -0.02 if z < 0.80 else -0.014, z)) + r * rr)
        colsets.append(col)
    rings = [[colsets[k][j] for k in range(cols)] for j in range(rows)]
    # folded hem: a short return on the inside so the edge reads as cloth with thickness
    last = rings[-1]
    axis = Vector((0.0, -0.02, last[0].z))
    rings.append([p + (axis - Vector((0, 0, p.z - axis.z)) - p).normalized() * 0.0022 + Vector((0, 0, 0.0005)) for p in last])
    rings.append([p + Vector((0, 0, 0.0022)) for p in rings[-1]])
    return ring_mesh("Capelet", rings, closed=False)


def clasp(fig, cape):
    """R24: the capelet's fastening: a small cut-ice crescent with a sapphire at the throat (the ornament's
    sister), and two fine chains running to a stud on each edge of the capelet. (It was a flat plate, half
    of it buried in the collar.)"""
    z = 0.7955
    ys = [hit[0].y for x in (-0.010, -0.005, 0.0, 0.005, 0.010) for dz in (-0.010, 0.0, 0.010)
          for hit in [fig.surface(Vector((x, -0.4, z + dz)), Vector((0, 1, 0)))] if hit]
    lat, up, n = Vector((1, 0, 0)), Vector((0, 0.26, 1)).normalized(), Vector((0, -1, 0.26)).normalized()
    j = jewel.Jewel(Vector((0.0, min(ys) - 0.0010, z)), lat, up, n)
    R = 0.0112
    on_arc = j.crescent(R, 0.0087, 0.0043, seg=20, turn=90, d0=0.0008, ridge=0.0030, full=0.0062)
    j.rim(on_arc, R + 0.0002, 0.0008, 0.00062, 1, seg=26)
    j.circle(0.0, 0.0010, 0.0040, 0.0020, 0.00075, 1, seg=16)
    j.gem(0.0, 0.0010, 0.0037, 0.0020, 0.0026)
    j.crystal(j.P(0, -R - 0.0030, 0.0010), -up, n, 0.0062, 0.0020, 3, tail=0.6)
    grid = [cape.data.vertices[r * CAPE_COLS + k].co.copy() for r in range(CAPE_ROWS) for k in range(CAPE_COLS)]
    for side, k in ((1, 5), (-1, CAPE_COLS - 6)):
        r = min(range(CAPE_ROWS), key=lambda q: abs(grid[q * CAPE_COLS + k].z - (z - 0.004)))
        at = grid[r * CAPE_COLS + k]
        out = Vector((at.x, at.y + 0.022, 0)).normalized()
        stud = jewel.Jewel(at + out * 0.0012, up.cross(out).normalized(), up, out)
        stud.bm.free()
        stud.bm, stud.part, stud.tone = j.bm, j.part, j.tone                    # draw into the same mesh
        stud.circle(0, 0, 0.0022, 0.0004, 0.0007, 1, seg=12)
        stud.gem(0, 0, 0.0020, 0.0004, 0.0016, sides=8)
        for sag, start in ((0.0030, 200), (0.0075, 225)):    # one short chain, one hanging lower
            a = on_arc(start - 90 if side < 0 else 90 - start, R, 0.0010)
            b = at + out * 0.0022
            pts = []
            for i in range(11):
                t = i / 10
                p = a.lerp(b, t) - Vector((0, 0, 4 * sag * t * (1 - t)))
                hit = fig.surface(Vector((p.x, -0.4, p.z)), Vector((0, 1, 0)))
                if hit:
                    p.y = min(p.y, hit[0].y - 0.0014)
                pts.append(p)
            j.tube(pts, 0.00055, 5, sides=5)
    return j.to_mesh("Cape clasp")


def piping(name, ring_pts, radius=0.0011, seg=6):
    """A thin tube following a closed ring of points (corset edges)."""
    n = len(ring_pts)
    rings = []
    for i in range(seg):
        pass
    tube = []
    for i, c in enumerate(ring_pts):
        tan = (ring_pts[(i + 1) % n] - ring_pts[i - 1]).normalized()
        u = tan.cross(Vector((0, 0, 1))).normalized()
        v = tan.cross(u).normalized()
        tube.append([c + (u * math.cos(2 * math.pi * k / seg) + v * math.sin(2 * math.pi * k / seg)) * radius for k in range(seg)])
    verts, faces = [], []
    for r in tube:
        verts.extend(r)
    for i in range(n):
        for k in range(seg):
            a, b = i * seg + k, i * seg + (k + 1) % seg
            c, d = ((i + 1) % n) * seg + (k + 1) % seg, ((i + 1) % n) * seg + k
            faces.append((a, b, c, d))
    return mesh_from(name, verts, faces)


def paint_trim(ob, base_hex, trim_hex, pick, pattern=None):
    """Repaint corners chosen by pick(vertex co) with the trim colour, keeping the baked light (the ratio
    of the baked colour to the base colour)."""
    me = ob.data
    col = me.color_attributes["Col"]
    base = [srgb_to_lin(int(base_hex[i:i + 2], 16) / 255) for i in (1, 3, 5)]
    trim = [srgb_to_lin(int(trim_hex[i:i + 2], 16) / 255) for i in (1, 3, 5)]
    lb = sum(base) / 3
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            w = pick(co)
            if w <= 0:
                continue
            if pattern:
                w *= pattern(co)
            c = col.data[li].color
            light = (sum(c[:3]) / 3) / lb
            t = [min(1.0, x * light) for x in trim]
            col.data[li].color = (c[0] + (t[0] - c[0]) * w, c[1] + (t[1] - c[1]) * w, c[2] + (t[2] - c[2]) * w, c[3])


# ---------------------------------------------------------------------------------------------------
# R15: the capelet's border as embroidery in a texture. Painted per corner on the 168 x 30 drape the
# snow-crystal teeth came out as ragged white blocks. Now: UVs from the drape's own grid (u along the hem
# from one front edge round the back to the other, v = height above the hem), a 4096 x 256 band painted in
# model units (silver binding, a fine line, a row of six-armed snow crystals with small diamonds between,
# a fine top line, silver front edges) on navy; the corners keep only the baked light (baked colour /
# base colour), multiplied with the texture by the unlit material.
# ---------------------------------------------------------------------------------------------------
CAPE_HEAD = 1.6            # the texture's navy is this much brighter than the cloth: head room for lit folds
CAPE_BAND = 0.020          # model units of height the texture's v spans above the hem
CAPE_MOTIFS = 30


def cape_embroidery(ob):
    import numpy as np
    me = ob.data
    cols = CAPE_COLS
    nverts = len(me.vertices)
    rows = nverts // cols
    hem_ring = [me.vertices[(rows - 3) * cols + k].co for k in range(cols)]
    C = sum((b - a).length for a, b in zip(hem_ring, hem_ring[1:]))       # hem length (model units)

    def hem_at(a):
        return 0.700 + 0.042 * smooth(math.cos(a))
    uv = me.uv_layers.new(name="UVMap") if not me.uv_layers else me.uv_layers[0]
    col = me.color_attributes["Col"]
    base = [srgb_to_lin(int(NAVY[i:i + 2], 16) / 255) * CAPE_HEAD for i in (1, 3, 5)]
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            j, k = divmod(vi, cols)
            co = me.vertices[vi].co
            a = CAPE_OPEN + (2 * math.pi - 2 * CAPE_OPEN) * k / (cols - 1)
            v = 0.0 if j >= rows - 2 else (co.z - hem_at(a)) / CAPE_BAND
            uv.data[li].uv = (k / (cols - 1), 0.01 + 0.98 * min(1.0, max(0.0, v)))
            c = col.data[li].color
            h, d = cape_fold(a, min(1.0, j / (rows - 3)))
            # lit flank, shaded flank with a fairly crisp edge, a dark valley between two folds
            f = 1 + 0.75 * smooth((-d - 0.08) / 0.45) - 0.55 * smooth((d - 0.08) / 0.45)
            f = f * (0.88 + 0.20 * min(1.0, h)) if j < rows - 2 else 0.8
            col.data[li].color = tuple(min(1.0, c[i] / base[i] * f) for i in range(3)) + (c[3],)
    W, H = 4096, 256
    X = (np.arange(W) + 0.5) / W * C
    Y = (np.arange(H) + 0.5) / H * CAPE_BAND
    X, Y = np.meshgrid(X, Y)
    px = max(C / W, CAPE_BAND / H)

    def ss(t):
        t = np.clip(t, 0.0, 1.0)
        return t * t * (3 - 2 * t)

    def band(y0, y1):
        return ss((Y - y0) / px + 0.5) * (1 - ss((Y - y1) / px + 0.5))
    m = band(-1, 0.0018) + band(0.0030, 0.0036) + band(0.0142, 0.0148)
    P = C / CAPE_MOTIFS
    lx = np.mod(X, P) - P / 2
    ly = Y - 0.0089
    r = np.hypot(lx, ly)
    ang = np.arctan2(ly, lx)
    d = np.min([np.abs(r * np.sin(ang - t)) for t in (0.0, math.pi / 3, 2 * math.pi / 3)], axis=0)
    arms = (1 - ss((d - 0.00026) / px + 0.5)) * (1 - ss((r - 0.0036) / px + 0.5))
    tips = np.zeros_like(r)                                     # small side branches near each arm's end
    for t in np.arange(6) * math.pi / 3:
        cx, cy = 0.0023 * math.cos(t), 0.0023 * math.sin(t)
        for b in (t + math.pi / 4, t - math.pi / 4):
            bx, by = cx + 0.0008 * math.cos(b), cy + 0.0008 * math.sin(b)
            # distance to the segment (cx, cy) -> (bx, by)
            vx, vy = bx - cx, by - cy
            tt = np.clip(((lx - cx) * vx + (ly - cy) * vy) / (vx * vx + vy * vy), 0, 1)
            dd = np.hypot(lx - cx - tt * vx, ly - cy - tt * vy)
            tips = np.maximum(tips, 1 - ss((dd - 0.00022) / px + 0.5))
    hub = 1 - ss((r - 0.0006) / px + 0.5)
    dx = np.mod(X + P / 2, P) - P / 2
    diamond = 1 - ss((np.abs(dx) / 0.0011 + np.abs(ly) / 0.0016 - 1) * 0.0011 / px + 0.5)
    edge = 1 - ss((np.minimum(X, C - X) - 0.0028) / px + 0.5)
    m = np.clip(m + arms + tips + hub + diamond + edge, 0, 1)
    navy = np.array([int(NAVY[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    silver = np.array([int(SILVER[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    navy_hi = np.array([min(1.0, lin_to_srgb(srgb_to_lin(c) * CAPE_HEAD)) for c in navy])
    silver = np.array([min(1.0, lin_to_srgb(srgb_to_lin(c) * CAPE_HEAD / 1.15)) for c in silver])
    rgb = navy_hi + (silver - navy_hi) * m[..., None]
    im = bpy.data.images.new("Capelet embroidery", W, H, alpha=False)
    im.pixels.foreach_set(np.concatenate([rgb, np.ones((H, W, 1))], axis=-1).astype(np.float32).ravel())
    im.pack()
    textured_unlit(ob.data.materials[0], im)


def lin_to_srgb(c):
    c = max(0.0, c)
    return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def shade_pleats(ob, low, high, rows):
    """R21: knife pleats painted into the baked light: each pleat dark where it tucks under its neighbour and
    lit toward its folded edge, stronger toward the hem. The riser between two pleats is in shade."""
    col = ob.data.color_attributes["Col"]
    for _, row, k, corners in cells(ob, 28 * PLEAT_COLS):
        riser = k % PLEAT_COLS == PLEAT_COLS - 1
        for li, j, kk in corners:
            x = 0.0 if riser else (kk - k + k % PLEAT_COLS) / (PLEAT_COLS - 1)
            f = low + (high - low) * x ** 1.3
            scale_corner(col, li, 1 + (f - 1) * (0.35 + 0.65 * smooth(j / (rows - 1) / 0.5)))


def textured_unlit(m, im):
    """Rebuild an unlit material as image x vertex colour (the importer's own unlit layout, which the
    glTF exporter writes back as KHR_materials_unlit with a base colour texture)."""
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = im
    mx = nt.nodes.new("ShaderNodeMix")
    mx.data_type = "RGBA"
    mx.blend_type = "MULTIPLY"
    mx.inputs["Factor"].default_value = 1.0
    emit = nt.nodes.new("ShaderNodeEmission")
    lp = nt.nodes.new("ShaderNodeLightPath")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    ms = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(tex.outputs["Color"], mx.inputs["A"])
    nt.links.new(vcol.outputs["Color"], mx.inputs["B"])
    nt.links.new(mx.outputs["Result"], emit.inputs["Color"])
    nt.links.new(lp.outputs["Is Camera Ray"], ms.inputs["Fac"])
    nt.links.new(tr.outputs["BSDF"], ms.inputs[1])
    nt.links.new(emit.outputs["Emission"], ms.inputs[2])
    nt.links.new(ms.outputs["Shader"], out.inputs["Surface"])


# ---------------------------------------------------------------------------------------------------
# the base legs, recoloured: white stockings, navy boots, ice-blue ribbons, silver lace
# ---------------------------------------------------------------------------------------------------
def recolor_legs(legs):
    """Material roles are read for both legs before anything is renamed (the legs share materials).
    In the base mesh the boot shaft and the stocking share one material, so they are split by height:
    below the top of the boot facing it is boot leather."""
    roles = {}
    for ob in legs:
        for m in ob.data.materials:
            base = m.name.split(".")[0]
            roles[m.name] = ("skin" if base.startswith("Porcelain") else "hose" if base.startswith("Smoke")
                             else "facing" if base.startswith("Black satin") else "sole")
    for ob in legs:
        me = ob.data
        col = me.color_attributes["Col"]
        names = [roles[m.name] for m in me.materials]
        # (the facing material also covers the lace band at the stocking top: only count it below the knee)
        boot_top = max((me.vertices[v].co.z for p in me.polygons if names[p.material_index] == "facing"
                        for v in p.vertices if me.vertices[v].co.z < 0.36), default=0.25)
        for poly in me.polygons:
            role = names[poly.material_index]
            if role == "skin":
                continue
            face_role = role
            for li in poly.loop_indices:
                role = face_role
                if role == "hose" and me.vertices[me.loops[li].vertex_index].co.z < boot_top + 0.004:
                    role = "facing"                               # per corner: a clean line at the cuff
                c = col.data[li].color
                r, g, b = (lin_to_srgb(x) for x in c[:3])
                h, s, v = colorsys.rgb_to_hsv(r, g, b)
                if s > 0.35 and (h > 0.9 or h < 0.06):          # the study's red ribbons and laces
                    nr, ng, nb = colorsys.hsv_to_rgb(0.57, 0.62, min(1.0, 0.45 + 0.7 * v))
                elif role == "hose":                              # hosiery -> white stockings
                    nr, ng, nb = colorsys.hsv_to_rgb(0.62, 0.06, min(1.0, 0.62 + 0.9 * v))
                elif role == "facing":                            # boots -> navy leather
                    nr, ng, nb = colorsys.hsv_to_rgb(0.62, 0.55, 0.12 + 0.9 * v)
                else:                                             # soles
                    nr, ng, nb = colorsys.hsv_to_rgb(0.62, 0.35, 0.08 + 0.6 * v)
                col.data[li].color = (srgb_to_lin(nr), srgb_to_lin(ng), srgb_to_lin(nb), c[3])
    rename = {"Smoke hosiery": "Snow stockings", "Black satin facing": "Navy boot leather", "Stacked outsole": "Navy sole"}
    for ob in legs:
        for m in ob.data.materials:
            base = m.name.split(".")[0]
            if base in rename:
                m.name = rename[base]


def build(objs, arm, kit):
    """Every outfit part; returns {name: object}. kit: skin, bake_cel, unlit from build_rinne."""
    skin, bake_cel, unlit = kit["skin"], kit["bake_cel"], kit["unlit"]
    fig = Figure(objs)
    out = {}
    recolor_legs([objs["Leg L"], objs["Leg R"]])
    # corset first (the skirt and lacing sit on it)
    cor, zs = corset(fig)
    out["Corset"] = cor
    fig_c = Figure({**objs, "Corset": cor}, ("Blouse", "Corset", "Shoulders"))
    lace = lacing(fig, zs)
    out["Corset lacing"] = lace
    # (the petticoat stays inside the skirt's deepest folds: it used to spike through at every pleat)
    under = skirt(fig_c, "Petticoat", 0.560, 0.4265, 0.0425, LACE_LOBES, 0.0016, 0.0035, rows=12, scallop=0.0055)
    over = skirt(fig_c, "Skirt", 0.618, 0.448, 0.046, 28, 0.0075, 0.0085, rows=27, trim=SKIRT_TRIM)
    out["Petticoat"], out["Skirt"] = under, over
    col = collar(fig)
    placket, buttons = placket_and_buttons(fig)
    out["Collar"], out["Placket"], out["Buttons"] = col, placket, buttons
    sleeves = {}
    for side in ("L", "R"):
        sl, joints, shade, cuff_row = sleeve(arm, side)
        sleeves[side] = (sl, joints, shade, cuff_row)
        out[sl.name] = sl
    # the capelet drapes over blouse, collar and sleeves
    fig_cape = Figure({**objs, **out}, ("Blouse", "Collar", "Sleeve L", "Sleeve R"))
    out["Capelet"] = capelet(fig_cape)
    out["Cape clasp"] = clasp(Figure({**objs, **out}, ("Blouse", "Collar", "Placket", "Capelet")), out["Capelet"])
    for sl, *_ in sleeves.values():
        round_sleeve_head(sl)
    out["Corset piping"] = piping("Corset piping", body_ring(fig, zs[-1] + 0.001, 96, 0.0044))
    occl = [objs["Head"], objs["Shoulders"], objs["Blouse"]] + list(out.values())
    paint = {
        "Corset": (NAVY, (0.55, 0.58, 0.72)), "Corset lacing": (SILVER, (0.7, 0.72, 0.82)),
        "Petticoat": (SNOW, (0.70, 0.73, 0.86)), "Skirt": (NAVY, (0.55, 0.58, 0.72)),
        "Collar": (SNOW, (0.70, 0.73, 0.86)), "Placket": (SNOW, (0.72, 0.75, 0.88)),
        "Buttons": (SILVER, (0.6, 0.63, 0.75)), "Sleeve L": (SNOW, (0.70, 0.73, 0.86)),
        "Sleeve R": (SNOW, (0.70, 0.73, 0.86)), "Capelet": (NAVY, (0.52, 0.55, 0.70)),
        "Corset piping": (SILVER, (0.65, 0.68, 0.8)),
    }
    for name, ob in out.items():
        if name == "Cape clasp":
            jewel.paint(ob, jewel.ON_WHITE, jewel.KEY)
        else:
            base, tint = paint[name]
            bake_cel(ob, base, shadow_tint=tint, occluders=[o for o in occl if o is not ob], back=0.75)
        unlit({"Corset": "Navy corset", "Skirt": "Navy pleats", "Petticoat": "Snow petticoat",
               "Collar": "Snow collar", "Placket": "Snow placket", "Buttons": "Silver buttons",
               "Corset lacing": "Silver lacing", "Capelet": "Navy capelet", "Cape clasp": "Ice clasp",
               "Corset piping": "Silver piping"}.get(name, "Snow sleeve"), ob)
    shade_pleats(out["Skirt"], 0.62, 1.75, 27)
    shade_corset(out["Corset"])
    shade_layer(out["Corset lacing"])
    petticoat_lace(out["Petticoat"], LACE_LOBES * PLEAT_COLS, 0.4265, 0.0055)
    # trims painted over the bake, face by face: the skirt's silver band and line, the sleeve cuffs
    paint_faces(out["Skirt"], 28 * PLEAT_COLS, NAVY, lambda row, k: SILVER if row in (25, 23) else None)
    for side, (sl, _, shade, cuff_row) in sleeves.items():
        shade_folds(sl, shade)
        paint_faces(sl, SLEEVE_SEG, SNOW, lambda row, k: {cuff_row: SILVER, cuff_row + 1: NAVY, cuff_row + 2: SILVER}.get(row))
    cape_embroidery(out["Capelet"])
    for name, ob in out.items():
        if name.startswith("Sleeve"):
            side = name[-1]
            skin_chain(ob, arm, side, sleeves[side][1])
        elif name in ("Skirt", "Petticoat"):
            skin(ob, arm, ["hips", "spine", "thigh.L", "thigh.R"], power=3.0)
        else:
            bones = (["hips", "spine", "chest", "neck", "head"] if name == "Collar" else
                     ["chest", "neck", "shoulder.L", "shoulder.R", "upper_arm.L", "upper_arm.R"] if name == "Capelet" else
                     ["chest", "neck"] if name == "Cape clasp" else ["hips", "spine", "chest"])
            skin(ob, arm, bones)
    return out
