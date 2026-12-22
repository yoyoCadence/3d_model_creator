"""霜月璃音 (Shimotsuki Rinne) — an original character built on the shared Muse base.

  blender -b --python-exit-code 1 -P blender/rinne/build_rinne.py -- \
      art/muse/studies/kurumi-v23/Kurumi-v23-Pocket.glb assets/models/rinne/rinne.glb

The Muse Kurumi study (art/muse/studies/kurumi-v23) supplies only the generic base ("母模" in the Muse
docs): skull and jaw with Smile / JawOpen, eyeballs with BrowLift / BrowFocus, eyelids with Blink /
HalfBlink, ears, neck and shoulders, hands, legs, the 19-bone rig and its Idle / Wave / Walk / Blink clips.
Every identity part is rebuilt here: eye colour (no clock dial), brows and lashes, proportions and bust,
hair, headwear, outfit and boots. Kurumi's own hair, bonnet, dress, sleeves and ribbons are dropped.

Colours follow the Muse convention: unlit materials whose look lives in per-corner vertex colours
(lighting baked in), so the model reads the same in any engine.
"""
from __future__ import annotations

import colorsys
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT = Path(argv[0]).resolve(), Path(argv[1]).resolve()

# generic base parts kept from the Muse study (everything else is Kurumi's identity and is removed)
KEEP = {
    "Kurumi": "Shoulders",                                  # neck, shoulders and upper chest skin
    "Sculpted skull and jaw": "Head",
    "Eyes, clock face and facial details": "Eyes",
    "Articulated eyelids": "Eyelids",
    "Ear cartilage": "Ears",
    "Hand L": "Hand L",
    "Hand R": "Hand R",
    "Stocking and boot L": "Leg L",
    "Stocking and boot R": "Leg R",
}
# Kurumi garments used only as measuring tape for the new outfit's form (then deleted)
FORM_REFS = ("Fitted satin corset", "Gathered overskirt", "Waist bow and sewn edge")


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def lin_to_srgb(c):
    c = max(0.0, c)
    return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def hexrgb(h):
    h = h.lstrip("#")
    return [srgb_to_lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)]


def corner_colors(obj):
    me = obj.data
    return me, me.color_attributes["Col"]


# ---------------------------------------------------------------------------------------------------
# 1. import and strip
# ---------------------------------------------------------------------------------------------------
def load():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SRC))
    objs = {}
    for o in list(bpy.context.scene.objects):
        base = o.name.split(".")[0] if o.name.startswith("Articulated eyelids") else o.name
        if o.type == "MESH" and base in KEEP:
            o.name = KEEP[base]
            objs[o.name] = o
        elif o.type == "MESH" and base not in FORM_REFS:
            bpy.data.objects.remove(o, do_unlink=True)
    refs = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.name in FORM_REFS]
    arm = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    return objs, refs, arm


# ---------------------------------------------------------------------------------------------------
# 2. eyes, brows and lashes: her own colours; the clock dial of the study's left eye is removed
# ---------------------------------------------------------------------------------------------------
IRIS_HUE = 0.565          # ice blue (about 203 degrees)
EYE_LINE_Z = 0.8755       # below this, ink faces in an iris disc are the lower lid line, not iris (pre-scale)


def iris_color(r, g, b):
    """Recolour a saturated iris sample (red or gold in the study) to her ice blue, keeping its value
    structure (dark rim, bright lower glow) so the etching and highlights still read."""
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    v2 = 0.18 + 0.82 * v ** 0.9
    s2 = min(0.9, 0.42 + 0.45 * (1 - v) + 0.2 * s)
    h2 = IRIS_HUE + 0.035 * (1 - v)          # deeper, slightly more violet blue in the shadowed top
    return colorsys.hsv_to_rgb(h2, s2, v2)


def iris_discs(me, col, brow_z):
    """Centre and radius (front projection, x/z) of each eye's coloured iris, from the saturated samples."""
    pts = {1: [], -1: []}
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            if co.z > brow_z:
                continue
            r, g, b = (lin_to_srgb(x) for x in col.data[li].color[:3])
            if colorsys.rgb_to_hsv(r, g, b)[1] > 0.35:
                pts[1 if co.x > 0 else -1].append((co.x, co.z))
    discs = {}
    for side, p in pts.items():
        cx = sum(q[0] for q in p) / len(p)
        cz = sum(q[1] for q in p) / len(p)
        d = sorted(math.hypot(q[0] - cx, q[1] - cz) for q in p)
        discs[side] = (cx, cz, d[int(len(d) * 0.97)])
    return discs


def in_disc(discs, x, z, grow=1.0):
    cx, cz, r = discs[1 if x > 0 else -1]
    return math.hypot(x - cx, z - cz) <= r * grow


def mirror_iris(eyes, discs, brow_z):
    """One iris design for both eyes: the study's eyes differ (heterochromia, a dial on one side), so the
    +x iris takes the colours of the -x iris at the same relative spot, sample by sample (nearest corner, KD-tree)."""
    from mathutils.kdtree import KDTree
    me, col = corner_colors(eyes)
    src = [(li, me.vertices[me.loops[li].vertex_index].co.copy()) for p in me.polygons for li in p.loop_indices
           if me.vertices[me.loops[li].vertex_index].co.x < 0]
    kd = KDTree(len(src))
    for i, (li, co) in enumerate(src):
        kd.insert(co, i)
    kd.balance()
    (lx, lz, lr), (rx, rz, rr) = discs[1], discs[-1]
    for poly in me.polygons:
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            if co.x <= 0 or co.z > brow_z or not in_disc(discs, co.x, co.z, 1.02):
                continue
            # same spot relative to the other iris (the two eyes are not exact mirror images)
            q = Vector((rx + (co.x - lx) * rr / lr, co.y, rz + (co.z - lz) * rr / lr))  # translated, not mirrored: highlights on the same side
            _, i, _ = kd.find(q)
            col.data[li].color = col.data[src[i][0]].color[:]


def soften_lips(head):
    """Her mouth: a soft rose instead of the study's deep red."""
    me, col = corner_colors(head)
    for poly in me.polygons:
        z = sum(me.vertices[v].co.z for v in poly.vertices) / len(poly.vertices)
        if z > 0.862:
            continue
        for li in poly.loop_indices:
            c = col.data[li].color
            r, g, b = (lin_to_srgb(x) for x in c[:3])
            h, s, v = colorsys.rgb_to_hsv(r, g, b)
            co = me.vertices[me.loops[li].vertex_index].co
            near_mouth = 0.843 < co.z < 0.859 and abs(co.x) < 0.022 and co.y < -0.06
            if s > 0.38 and (h > 0.9 or h < 0.05):
                nr, ng, nb = colorsys.hsv_to_rgb(0.985, s * 0.42, min(1.0, v * 1.14 + 0.12))   # a hint of lip, mouth closed
                col.data[li].color = (srgb_to_lin(nr), srgb_to_lin(ng), srgb_to_lin(nb), c[3])
            elif near_mouth and v < 0.5:                          # the heavy dark lip line -> a soft rose-brown
                nr, ng, nb = colorsys.hsv_to_rgb(0.99, 0.42, 0.50 + 0.4 * v)
                col.data[li].color = (srgb_to_lin(nr), srgb_to_lin(ng), srgb_to_lin(nb), c[3])


def restyle_eyes(eyes, lids):
    brow_z = 0.8935                       # brows sit above the eye openings
    me, col = corner_colors(eyes)
    discs = iris_discs(me, col, brow_z)
    ink = next(i for i, m in enumerate(me.materials) if m.name.startswith("Fine clock dial ink"))
    # the clock dial: ink faces inside the study's left (+x) iris only (the brow shares the material)
    bm = bmesh.new()
    bm.from_mesh(me)
    dial = []
    for f in bm.faces:
        c = f.calc_center_median()
        if f.material_index == ink and c.x > 0.004 and c.z < brow_z and in_disc(discs, c.x, c.z, 1.03):
            dial.append(f)
    bmesh.ops.delete(bm, geom=dial, context="FACES")
    bm.to_mesh(me)
    bm.free()
    me.update()
    me, col = corner_colors(eyes)
    for poly in me.polygons:
        z = sum(me.vertices[v].co.z for v in poly.vertices) / len(poly.vertices)
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            c = col.data[li].color
            r, g, b = (lin_to_srgb(x) for x in c[:3])
            h, s, v = colorsys.rgb_to_hsv(r, g, b)
            if z > brow_z and v < 0.45:              # brows: soft silver-grey with a cool cast
                nr, ng, nb = colorsys.hsv_to_rgb(0.62, 0.20, 0.40 + 0.25 * v)
            elif s > 0.18 and in_disc(discs, co.x, co.z) and poly.material_index == ink and z < EYE_LINE_Z:
                nr, ng, nb = colorsys.hsv_to_rgb(0.99, 0.38, 0.42 + 0.3 * v)   # the study's red under-lid accent
            elif s > 0.18 and in_disc(discs, co.x, co.z):   # iris (red / gold in the study)
                nr, ng, nb = iris_color(r, g, b)
            else:
                continue
            col.data[li].color = (srgb_to_lin(nr), srgb_to_lin(ng), srgb_to_lin(nb), c[3])
    mirror_iris(eyes, discs, brow_z)
    outlines = {side: eye_outline(eyes.data, side) for side in (1, -1)}
    redraw_creases(eyes, outlines, brow_z)
    paint_eyes(eyes, discs, outlines)
    # lashes: deep slate instead of plum (silver hair, still a dark lash line for a clear eye shape)
    me, col = corner_colors(lids)
    lash = next(i for i, m in enumerate(me.materials) if "lashes" in m.name)
    for poly in me.polygons:
        if poly.material_index != lash:
            continue
        for li in poly.loop_indices:
            c = col.data[li].color
            r, g, b = (lin_to_srgb(x) for x in c[:3])
            h, s, v = colorsys.rgb_to_hsv(r, g, b)
            nr, ng, nb = colorsys.hsv_to_rgb(0.62, 0.32, 0.12 + 0.9 * v)
            col.data[li].color = (srgb_to_lin(nr), srgb_to_lin(ng), srgb_to_lin(nb), c[3])
    for m in me.materials:
        if "lashes" in m.name:
            m.name = "Slate lashes"
    for m in eyes.data.materials:
        if m.name.startswith("Fine clock"):
            m.name = "Iris ink"
        elif m.name.startswith("Authored ocular"):
            m.name = "Ice ocular pigments"


# R9: the eye opening painted from a texture instead of per-corner colours. The study's eye white and iris
# are a ~45 x 40 vertex grid, so highlights and the iris rim read as blocks in a close-up; a painted atlas
# (one square per eye, planar UVs about each iris centre, set before the face warp so it follows the eye)
# gives a clean round iris, a crescent glow, a snow-crystal glint and a crisp lid shadow at any distance.
EYE_TEX = 768          # texels per eye; the atlas holds both eyes side by side
EYE_SPAN = 0.017       # half size of each eye's square in model units (the opening is about 0.029 wide)


def eye_outline(me, side):
    """Upper and lower edges of the eye opening (the white's boundary) as z(x) samples, and its corners."""
    import numpy as np
    ocular = next(i for i, m in enumerate(me.materials) if "ocular" in m.name)
    count = {}
    for p in me.polygons:
        if p.material_index == ocular and (p.center.x > 0) == (side > 0):
            for ek in p.edge_keys:
                count[ek] = count.get(ek, 0) + 1
    vs = {i for ek, n in count.items() if n == 1 for i in ek}
    pts = np.array([(me.vertices[i].co.x, me.vertices[i].co.z) for i in vs])
    xa, xb = pts[:, 0].min(), pts[:, 0].max()
    bins = np.linspace(xa, xb, 41)
    xs, top, bot = [], [], []
    for a, b in zip(bins[:-1], bins[1:]):
        sel = pts[(pts[:, 0] >= a) & (pts[:, 0] <= b)]
        if len(sel):
            xs.append((a + b) / 2)
            top.append(sel[:, 1].max())
            bot.append(sel[:, 1].min())
    ca = pts[pts[:, 0].argmin()]
    cb = pts[pts[:, 0].argmax()]
    xs = [ca[0]] + xs + [cb[0]]
    return dict(x=np.array(xs), top=np.array([ca[1]] + top + [cb[1]]), bot=np.array([ca[1]] + bot + [cb[1]]),
                ocular=ocular)


def redraw_creases(eyes, outlines, brow_z):
    """The study's double-lid crease is a few overlapping strokes that step where they meet; replace it per
    eye with one clean stroke along a smooth curve fitted to the old one, thickest over the iris and tapering
    to both ends. It gets its own material so the brow pass never mistakes it for a brow."""
    import numpy as np
    me = eyes.data
    ink = next(i for i, m in enumerate(me.materials) if m.name.startswith(("Iris ink", "Fine clock")))
    crease_mat = me.materials[ink].copy()
    crease_mat.name = "Eyelid crease ink"
    me.materials.append(crease_mat)
    cidx = len(me.materials) - 1
    bm = bmesh.new()
    bm.from_mesh(me)
    col = bm.loops.layers.float_color.get("Col") or bm.loops.layers.color.get("Col")
    shapes = list(bm.verts.layers.shape.values())
    for side in (1, -1):
        o = outlines[side]
        old = []
        for f in bm.faces:
            c = f.calc_center_median()
            if (f.material_index != ink or (c.x > 0) != (side > 0) or c.z >= brow_z
                    or not (o["x"][0] - 0.001 < c.x < o["x"][-1] + 0.001)):
                continue
            if c.z > np.interp(c.x, o["x"], o["top"]) + 0.0002:
                old.append(f)
        verts = {v for f in old for v in f.verts}
        P = np.array([(v.co.x, v.co.y, v.co.z) for v in verts])
        rgb = np.mean([list(l[col])[:3] for f in old for l in f.loops], axis=0)
        fz = np.polyfit(P[:, 0], P[:, 2], 4)
        fy = np.polyfit(P[:, 0], P[:, 1], 3)
        x0, x1 = P[:, 0].min(), P[:, 0].max()
        inner = x0 if side > 0 else x1           # the end nearer the nose
        bmesh.ops.delete(bm, geom=old, context="FACES")
        n = 48
        rows = []
        for k in range(n + 1):
            t = k / n
            x = x0 + (x1 - x0) * t
            z = float(np.polyval(fz, x))
            y = float(np.polyval(fy, x)) - 0.00012
            dz = float(np.polyval(np.polyder(fz), x))
            nx, nz = -dz, 1.0
            ln = math.hypot(nx, nz)
            u = abs(x - inner) / (x1 - x0)          # 0 at the inner end, 1 at the outer corner
            w = 0.00034 * math.sin(math.pi * min(1.0, 0.04 + 0.96 * u)) ** 0.6 * (0.55 + 0.45 * u)
            row = []
            for s in (-0.5, 0.5):
                v = bm.verts.new((x + nx / ln * w * s, y, z + nz / ln * w * s))
                for sh in shapes:
                    v[sh] = v.co
                row.append(v)
            rows.append(row)
        for a, b in zip(rows[:-1], rows[1:]):
            f = bm.faces.new((a[0], b[0], b[1], a[1]))
            f.material_index = cidx
            for l in f.loops:
                l[col] = (*rgb, 1.0)
    bm.to_mesh(me)
    bm.free()
    me.update()


def paint_eye(n, cx, cz, r, o):
    """One eye's square of the atlas (rows bottom to top, sRGB). cx, cz: iris centre; r: iris radius."""
    import numpy as np

    def sst(t):
        t = np.clip(t, 0.0, 1.0)
        return t * t * (3 - 2 * t)

    def mix(a, b, t):
        return a + (np.asarray(b, float) - a) * t[..., None]

    s = (np.arange(n) + 0.5) / n
    X, Z = np.meshgrid((s - 0.5) * 2 * EYE_SPAN, (s - 0.5) * 2 * EYE_SPAN)
    px = 2 * EYE_SPAN / n
    rx, rz = r * 0.97, r * 1.07                        # anime irises are a little taller than wide
    nx, nz = X / rx, Z / rz
    rho = np.hypot(nx, nz)
    th = np.arctan2(nz, nx)
    aa = px / rx                                       # one texel in iris units: the anti-aliasing width
    top = np.interp(X + cx, o["x"], o["top"]) - cz
    bot = np.interp(X + cx, o["x"], o["bot"]) - cz
    # the white: cool, a soft grey toward the corners
    img = np.empty(X.shape + (3,))
    img[:] = (0.975, 0.978, 1.0)
    span = (o["x"][-1] - o["x"][0]) / 2
    mid = (o["x"][-1] + o["x"][0]) / 2 - cx
    edge = sst((np.abs(X - mid) / span - 0.55) / 0.45)
    img = mix(img, (0.86, 0.86, 0.94), 0.6 * edge)
    # iris: deep navy under the lid to bright ice at the bottom
    u = (1 - nz) / 2                                   # 0 top .. 1 bottom
    iris = mix(np.zeros_like(img) + (0.06, 0.14, 0.40), (0.15, 0.40, 0.80), sst(u / 0.55))
    iris = mix(iris, (0.50, 0.84, 1.00), sst((u - 0.55) / 0.40))
    streak = 0.5 + 0.5 * np.sin(th * 42 + 2.2 * np.sin(th * 5))
    fine = 0.5 + 0.5 * np.sin(th * 97 + 1.3 * np.sin(th * 11))
    band = sst((rho - 0.30) / 0.12) * (1 - sst((rho - 0.86) / 0.08))
    iris *= (1 - (0.16 * streak + 0.08 * fine) * band)[..., None]
    iris += ((0.10 * streak * sst((u - 0.45) / 0.3)) * band)[..., None] * np.array([0.5, 0.9, 1.0])
    # a crescent of light in the lower iris (her moon motif), then the dark limbal ring
    c1 = np.hypot(nx / 0.66, (nz + 0.30) / 0.62)
    c2 = np.hypot(nx / 0.70, (nz + 0.06) / 0.60)
    moon = (1 - sst((c1 - 1) / 0.08)) * sst((c2 - 1) / 0.10)
    iris = mix(iris, (0.66, 0.93, 1.0), 0.62 * moon)
    iris = mix(iris, (0.04, 0.09, 0.27), 0.9 * sst((rho - 0.80) / 0.17))
    # pupil: a soft dark oval with a faint lighter collar
    rp = np.hypot(nx / 0.29, (nz - 0.04) / 0.36)
    iris = mix(iris, (0.20, 0.42, 0.72), 0.35 * (1 - sst((rp - 1.0) / 0.5)) * sst((rp - 0.9) / 0.15))
    iris = mix(iris, (0.04, 0.07, 0.20), 1 - sst((rp - 0.92) / 0.12))
    img = mix(img, iris, 1 - sst((rho - 1.0) / aa + 0.5))
    # the upper lid's shadow: a crisp lavender band under the lid line, deeper over the iris
    d = top - Z
    lid = 1 - sst((d - 0.0029) / 0.0007)
    inside = 1 - sst((rho - 1.0) / aa + 0.5)
    tint = mix(np.zeros_like(img) + (0.70, 0.73, 0.92), (0.50, 0.55, 0.82), inside)
    img *= 1 - (1 - tint) * lid[..., None]
    img *= (1 - 0.10 * (1 - sst((Z - bot) / 0.0006)))[..., None]       # a fine line along the lower lid
    # highlights (same side in both eyes: one light), pure white over the lid shadow
    def blob(cx_, cz_, ax, az, ang=0.0):
        ca, sa = math.cos(ang), math.sin(ang)
        qx, qz = nx - cx_, nz - cz_
        ex, ez = (qx * ca + qz * sa) / ax, (-qx * sa + qz * ca) / az
        return 1 - sst((np.hypot(ex, ez) - 1) / (aa / min(ax, az)) + 0.5)
    hi = blob(-0.40, 0.38, 0.27, 0.19, math.radians(-25))
    hi = np.maximum(hi, blob(0.44, -0.40, 0.085, 0.085))
    # a six-pointed snow glint in the upper right of the iris
    gx, gz = nx - 0.38, nz - 0.40
    gr, ga = np.hypot(gx, gz), np.arctan2(gz, gx)
    star = 0.15 * (0.30 + 0.70 * np.abs(np.cos(3 * ga)) ** 4)
    hi = np.maximum(hi, 1 - sst((gr - star) / aa + 0.5))
    img = mix(img, (1.0, 1.0, 1.0), hi * 0.97)
    return np.clip(img, 0, 1)


def paint_eyes(eyes, discs, outlines):
    import numpy as np
    me = eyes.data
    n = EYE_TEX
    atlas = np.ones((n, 2 * n, 4))
    for side in (1, -1):
        cx, cz, r = discs[side]
        atlas[:, (n if side > 0 else 0):(2 * n if side > 0 else n), :3] = paint_eye(n, cx, cz, r, outlines[side])
    im = bpy.data.images.new("Ice eyes", 2 * n, n, alpha=False)
    im.pixels.foreach_set(atlas.astype(np.float32).ravel())
    im.pack()
    ocular = outlines[1]["ocular"]
    uv = me.uv_layers[0].data
    _, col = corner_colors(eyes)
    for p in me.polygons:
        if p.material_index != ocular:
            continue
        side = 1 if p.center.x > 0 else -1
        cx, cz, _ = discs[side]
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            u = 0.5 + (co.x - cx) / (2 * EYE_SPAN)
            uv[li].uv = ((u + (1 if side > 0 else 0)) / 2, 0.5 + (co.z - cz) / (2 * EYE_SPAN))
            col.data[li].color = (1.0, 1.0, 1.0, 1.0)
    m = me.materials[ocular]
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
# 3. adult proportions: a slightly smaller head (about 7 heads tall instead of 6.7)
# ---------------------------------------------------------------------------------------------------
HEAD_SCALE = 0.95
NECK = Vector((0.001, -0.013, 0.834))       # head bone root (rest pose)


def scale_head(objs):
    for name in ("Head", "Eyes", "Eyelids", "Ears"):
        me = objs[name].data
        blocks = me.shape_keys.key_blocks if me.shape_keys else []
        for v in me.vertices:
            v.co = NECK + (v.co - NECK) * HEAD_SCALE
        for kb in blocks:
            for d in kb.data:
                d.co = NECK + (d.co - NECK) * HEAD_SCALE


# ---------------------------------------------------------------------------------------------------
# 3b. her own face: one smooth space warp applied to every head part and every shape key alike (skull,
#     eyeballs, eyelids, ears), so lids, eyes and skin stay registered. Measured on the scaled head:
#     chin z 0.836, mouth 0.850, nose tip 0.860, eye centres x +-0.023 at z 0.878.
# ---------------------------------------------------------------------------------------------------
# R9: a natural adult anime face - a soft oval with full cheeks and a rounded chin (R5's longer, narrower
# V-chin read as alien), and a shorter cranium (the base skull is a long egg: with the hair on top the head
# looked oversized)
FACE = dict(chin_drop=-0.0008, jaw_narrow=-0.06, eye_long=1.05, eye_tall=1.04, eye_tilt=2.0,
            bridge=0.0016, cheek_slim=-0.0016, mouth_calm=0.0010, mouth_narrow=0.30, brow_drop=0.0012,
            chin_round=0.30, cheek_full=0.0010, cranium=0.84, dome=0.88, lower=0.90,
            eye_set=0.0025, nose_tip=0.0018, lip_set=0.0012, jaw_lift=0.006,
            submental=0.008)
EYE_C = (0.0235, -0.072, 0.8783)


def face_warp(p):
    F = FACE
    x, y, z = p
    front = smoothstep((-0.03 - y) / 0.03)
    q = Vector(p)
    # lower face: jaw a little wider and rounder, the chin tip blunted (a soft oval, not a V)
    low = smoothstep((0.857 - z) / 0.022) * front
    q.z -= F["chin_drop"] * low
    q.x -= x * F["jaw_narrow"] * low
    tip = math.exp(-(x / 0.010) ** 2 - ((z - 0.837) / 0.006) ** 2) * front
    q.x += x * F["chin_round"] * tip
    # fuller cheeks: the cheek pads pushed out and a little forward
    pad = math.exp(-((abs(x) - 0.030) / 0.012) ** 2 - ((z - 0.857) / 0.010) ** 2) * front
    q.x += math.copysign(F["cheek_full"], x) * pad
    q.y -= F["cheek_full"] * 0.8 * pad
    # a shorter cranium: the back of the skull pulled in toward the face (the hair is built on it afterwards)
    back = smoothstep((y - 0.000) / 0.03) * smoothstep((z - 0.850) / 0.03)
    q.y = q.y + (q.y * F["cranium"] - q.y) * back
    # a lower dome: the skull above the brows compressed, so the eyes sit nearer the middle of the head
    if z > 0.893:
        q.z = 0.893 + (q.z - 0.893) * (1 + (F["dome"] - 1) * smoothstep((z - 0.893) / 0.02))
    # eyes: longer and slightly narrower, outer corners lifted
    for side in (1, -1):
        c = Vector((EYE_C[0] * side, EYE_C[1], EYE_C[2]))
        d = Vector(p) - c
        r = math.hypot(d.x / 0.020, d.z / 0.014)
        w = (1 - smoothstep((r - 0.6) / 0.6)) * front
        if w <= 0:
            continue
        a = math.radians(F["eye_tilt"]) * side
        sx, sz = d.x * F["eye_long"], d.z * F["eye_tall"]
        tx, tz = sx * math.cos(a) - sz * math.sin(a), sx * math.sin(a) + sz * math.cos(a)
        q.x += (tx - d.x) * w
        q.z += (tz - d.z) * w
    # R10 profile: the eyes set back under the brow (they sat on the silhouette, level with the bridge),
    # a small defined nose tip, the lips a little behind it
    for side in (1, -1):
        q.y += F["eye_set"] * math.exp(-((x - EYE_C[0] * side) / 0.013) ** 2 - ((z - EYE_C[2]) / 0.011) ** 2) * front
    q.y -= F["nose_tip"] * math.exp(-(x / 0.0045) ** 2 - ((z - 0.861) / 0.0045) ** 2) * front
    q.y += F["lip_set"] * math.exp(-(x / 0.013) ** 2 - ((z - 0.851) / 0.005) ** 2) * front
    # a steeper jawline: the underside behind the chin lifted toward the ear (it ran almost level back to
    # the neck, a long shelf in profile)
    q.z += F["jaw_lift"] * smoothstep((y + 0.064) / 0.045) * (1 - smoothstep((z - 0.842) / 0.014))
    # R11: the soft tissue under the chin between the jaw halves hangs below the jawline and runs back and
    # slightly down to the throat (it rose to meet the neck at a right angle); the jaw's sides keep rising
    # toward the ear, so a jawline edge reads above it
    q.z -= (F["submental"] * smoothstep((y + 0.064) / 0.024) * math.exp(-(x / 0.012) ** 2)
            * (1 - smoothstep((z - 0.838) / 0.008)) * (1 - smoothstep((y + 0.030) / 0.012)))
    # a shorter lower face: everything below the nose tip drawn up toward it (the base's long jaw)
    if z < 0.862:
        q.z -= (0.862 - z) * (1 - F["lower"]) * front
    # a slightly higher nose bridge, slimmer cheeks
    bridge = smoothstep((z - 0.857) / 0.006) * (1 - smoothstep((z - 0.874) / 0.008))
    q.y -= F["bridge"] * math.exp(-(x / 0.006) ** 2) * bridge * front
    cheek = smoothstep((z - 0.843) / 0.008) * (1 - smoothstep((z - 0.866) / 0.008))
    q.x -= math.copysign(F["cheek_slim"], x) * smoothstep((abs(x) - 0.025) / 0.02) * cheek * front
    # a smaller mouth (the base's is wide), the brows a little lower and closer to the eyes
    dm = math.hypot(x / 0.016, (z - 0.8505) / 0.006)
    q.x -= x * F["mouth_narrow"] * (1 - smoothstep((dm - 0.5) / 0.7)) * front
    brow = smoothstep((z - 0.8885) / 0.003) * (1 - smoothstep((z - 0.900) / 0.004)) * smoothstep((abs(x) - 0.004) / 0.006)
    q.z -= F["brow_drop"] * brow * front
    # a calm mouth: the corners eased down a little (the base's mouth curves into a grin)
    for side in (1, -1):
        dc = math.hypot((x - 0.0115 * side) / 0.0055, (z - 0.8505) / 0.0035)
        q.z -= F["mouth_calm"] * (1 - smoothstep((dc - 0.4) / 0.8)) * front
    return q


def smoothstep(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def thicken_brows(eyes):
    """The brows are thin strips on the eye mesh (the 'Iris ink' faces above the eyes): thicken each about
    its own centre line, most at the inner end, tapering to the tail; the brow shape keys keep their motion
    (each key = transformed basis + its own offset)."""
    me = eyes.data
    ink = next(i for i, m in enumerate(me.materials) if m.name.startswith(("Iris ink", "Fine clock")))
    brow = {v for p in me.polygons if p.material_index == ink and p.center.z > EYE_C[2] + 0.0085 for v in p.vertices}
    import numpy as np
    fits = {}
    for side in (1, -1):                       # a smooth centre line per brow: a cubic z(x) fitted to all its verts
        pts = np.array([(me.vertices[i].co.x, me.vertices[i].co.z) for i in brow if me.vertices[i].co.x * side > 0])
        fits[side] = np.polyfit(pts[:, 0], pts[:, 1], 3)

    def thick(co):
        c = float(np.polyval(fits[1 if co.x > 0 else -1], co.x))
        k = 1.05 + 0.45 * (1 - smoothstep((abs(co.x) - 0.010) / 0.026))
        calm = 0.0016 * (1 - smoothstep((abs(co.x) - 0.008) / 0.014))   # inner ends up: gentle, not a frown
        return Vector((co.x, co.y, c + (co.z - c) * k + calm))
    basis = {i: me.vertices[i].co.copy() for i in brow}
    if me.shape_keys:
        for kb in me.shape_keys.key_blocks:
            for i in brow:
                kb.data[i].co = thick(basis[i]) + (kb.data[i].co - basis[i])
    for i in brow:
        me.vertices[i].co = thick(basis[i])
    me.update()
    print("RINNE brows thickened:", len(brow), "verts")


# R11: the jawline. In profile (photograph and plate) the jaw's lower border runs as one straight line from
# the chin up to the angle of the jaw just below and in front of the ear lobe (~30 deg in an anime face);
# below it the neck, in the jaw's shadow. Hers ran back level from mid-jaw, 0.015 below the ear lobe, so a
# flat ledge of cheek hung over the neck. The pass measures the jaw's lower edge on the sides and squashes
# the band above it (up to the cheek) so the edge lies on that line; the soft tissue under the chin
# (midline) is left to the submental shaping in face_warp.
JAW_CHIN = (-0.072, 0.829)      # (y, z) of the chin's lowest point
JAW_ANGLE = (-0.012, 0.861)     # angle of the jaw, below and in front of the ear lobe (lobe at z 0.867)
JAW_TOP = 0.874                 # the band above the edge that is squashed ends here (cheek)


def jaw_target(y):
    (y0, z0), (y1, z1) = JAW_CHIN, JAW_ANGLE
    t = max(0.0, min(1.0, (y - y0) / (y1 - y0)))
    return z0 + (z1 - z0) * t


def define_jawline(objs):
    import numpy as np
    me = objs["Head"].data
    bins = np.linspace(-0.075, 0.012, 30)
    edge = []
    for a, b in zip(bins[:-1], bins[1:]):
        zs = [v.co.z for v in me.vertices if a <= v.co.y < b and 0.022 < abs(v.co.x) < 0.05 and v.co.z < 0.87]
        edge.append(min(zs) if zs else 0.86)
    ys = (bins[:-1] + bins[1:]) / 2
    edge = np.convolve(np.pad(edge, 2, mode="edge"), np.ones(5) / 5, mode="valid")   # smooth the measured edge

    def f(co):
        side = smoothstep((abs(co.x) - 0.010) / 0.014)
        if side <= 0 or co.y < -0.078 or co.y > 0.03 or co.z > JAW_TOP:
            return co
        zc = float(np.interp(co.y, ys, edge))
        zt = jaw_target(co.y) if co.y < JAW_ANGLE[0] else JAW_ANGLE[1] + (co.y - JAW_ANGLE[0]) * 0.25
        zt = max(zt, zc)                                   # only ever lift the edge
        back = 1 - smoothstep((co.y - 0.008) / 0.015)      # fades out behind the ear
        if co.z <= zc:
            nz = co.z + (zt - zc)
        else:
            nz = JAW_TOP - (JAW_TOP - co.z) * (JAW_TOP - zt) / max(1e-6, JAW_TOP - zc)
        # (R11 also drew the head in toward the neck behind the jaw's angle; that cut a groove there -
        #  R14 fills the space from the neck's side instead, see build_neck)
        return Vector((co.x, co.y, co.z + (nz - co.z) * side * back))
    if me.shape_keys:
        for kb in me.shape_keys.key_blocks:
            for d in kb.data:
                d.co = f(d.co)
    for v in me.vertices:
        v.co = f(v.co)
    me.update()


# R13: her own mouth. The study's mouth is Kurumi's asymmetric smirk: the slit sits 0.002 to her left of the
# face's centre line and on that side steps down 0.0008 and trails off in a tail. Hers is a small symmetric
# smile: the slit's centre line is measured (its dark faces), then the mouth area is moved onto a gentle
# arc centred on the face, corners up a touch. Per-vertex offsets from the basis, added to every shape key
# (Smile / JawOpen keep their own motion).
MOUTH = dict(centre=0.001, half=0.0068, lift=0.00045)


def reshape_mouth(objs):
    import numpy as np
    me = objs["Head"].data
    col = me.color_attributes["Col"]
    dark = set()
    for p in me.polygons:
        c = p.center
        if abs(c.x) < 0.02 and 0.843 < c.z < 0.86 and c.y < -0.07:
            v = min(lin_to_srgb(sum(col.data[li].color[k] for li in p.loop_indices) / len(p.loop_indices)) for k in range(3))
            if v < 0.72:
                dark.update(p.vertices)
    P = np.array([(me.vertices[i].co.x, me.vertices[i].co.z) for i in dark])
    x0, x1 = P[:, 0].min(), P[:, 0].max()
    mid, half = (x0 + x1) / 2, (x1 - x0) / 2
    bx = np.linspace(x0, x1, 13)
    bz = [float(np.mean(P[np.abs(P[:, 0] - a) < 0.0009][:, 1])) for a in bx]
    xc, hw, lift = MOUTH["centre"], MOUTH["half"], MOUTH["lift"]
    z_mid = float(np.interp(xc + (mid - xc), bx, bz))
    offsets = {}
    for v in me.vertices:
        x, y, z = v.co
        if y > -0.065 or abs(x - mid) > half + 0.012:
            continue
        zc = float(np.interp(x, bx, bz))
        w = (1 - smoothstep((abs(x - mid) - half - 0.002) / 0.006)) * math.exp(-((z - zc) / 0.0035) ** 2)
        if w < 1e-4:
            continue
        nx = xc + (x - mid) * hw / half
        u = max(-1.0, min(1.0, (nx - xc) / hw))
        nz = z_mid + lift * u * u + (z - zc)               # keep each vertex's offset from the line
        offsets[v.index] = Vector(((nx - x) * w, 0.0, (nz - z) * w))
    if me.shape_keys:
        for kb in me.shape_keys.key_blocks:
            for i, o in offsets.items():
                kb.data[i].co += o
    for i, o in offsets.items():
        me.vertices[i].co += o
    me.update()
    print("RINNE mouth: slit x %.4f..%.4f -> centred %.4f +- %.4f, %d verts moved" % (x0, x1, xc, hw, len(offsets)))


def reshape_face(objs):
    for name in ("Head", "Eyes", "Eyelids", "Ears"):
        me = objs[name].data
        if me.shape_keys:
            for kb in me.shape_keys.key_blocks:
                for d in kb.data:
                    d.co = face_warp(d.co)
        for v in me.vertices:
            v.co = face_warp(v.co)
        me.update()


# ---------------------------------------------------------------------------------------------------
# 4. the dress form: an hourglass torso lofted from superellipse sections, bust lobes about three times
#    the study's volume. It is the base layer of her blouse (R3 tailors collar, buttons and sleeves on it).
# ---------------------------------------------------------------------------------------------------
# station: z, half width, front (y), back (y)   (Blender: front = -Y, model 1.0 tall)
# Proportion standard (user, 2026-12-15): Rias Gremory's figures as fan databases list them - 172 cm,
# B99 / W58 / H90 - taken as ratios to height (0.576 / 0.337 / 0.523). The form is tuned so the tape
# measures (convex-hull perimeter of a ring) hit those ratios: see measure_form().
STATIONS = [
    (0.500, 0.098, -0.056, 0.058), (0.550, 0.099, -0.060, 0.057), (0.600, 0.082, -0.060, 0.038),
    (0.640, 0.0625, -0.060, 0.020), (0.680, 0.069, -0.064, 0.012), (0.720, 0.080, -0.068, 0.012),
    (0.755, 0.082, -0.066, 0.012), (0.785, 0.078, -0.060, 0.009), (0.805, 0.055, -0.052, 0.002),
    (0.818, 0.032, -0.044, -0.004),
]
BUST = dict(x=0.046, z=0.722, depth=0.074, sx=0.052, up=0.060, down=0.050, bridge=0.6)
PROPORTION = dict(height=0.973, bust=0.576, waist=0.337, hip=0.523)   # targets (ratio to body height)
# command-line override for trying shapes: ... -- <src> <out> --bust depth=0.04,sx=0.038
if "--bust" in argv:
    BUST.update({k: float(v) for k, v in (kv.split("=") for kv in argv[argv.index("--bust") + 1].split(","))})


def station(z):
    for a, b in zip(STATIONS, STATIONS[1:]):
        if a[0] <= z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            t = t * t * (3 - 2 * t)
            return [a[i] + (b[i] - a[i]) * t for i in (1, 2, 3)]
    return list((STATIONS[0] if z < STATIONS[0][0] else STATIONS[-1])[1:])


def bust_bump(x, z):
    """Forward fullness of the bust at (x, z): an ellipsoid cap per side (round, not conical), a short soft
    tail past its rim so the blouse eases back into the torso, and fabric bridging between the two sides."""
    B = BUST
    dz = z - B["z"]
    rz = B["up"] if dz > 0 else B["down"]
    ax = abs(x)
    dx = 0.0 if ax < B["x"] else ax - B["x"]
    r2 = (dx / B["sx"]) ** 2 + (dz / rz) ** 2
    cap = max(0.0, 1 - r2) ** 0.62
    tail = 0.18 * math.exp(-((math.sqrt(r2) - 1) / 0.28) ** 2) if r2 > 1 else 0.18 + 0.82 * cap
    g = max(cap, tail)
    if ax < B["x"]:                       # between the two sides the blouse spans across
        g *= B["bridge"] + (1 - B["bridge"]) * (ax / B["x"]) ** 2
    return B["depth"] * g


def form_mesh(name, inflate=0.0, rows=None, segs=72):
    rows = rows or [0.50 + i * 0.004 for i in range(80)]
    bm = bmesh.new()
    rings = []
    for z in rows:
        w, f, k = station(z)
        cy, dy_f, dy_b = (f + k) / 2, (k - f) / 2, (k - f) / 2
        ring = []
        for i in range(segs):
            a = 2 * math.pi * i / segs                    # 0 = front (-Y), counter-clockwise seen from above
            ca, sa = math.cos(a), math.sin(a)
            e = 2.2                                       # superellipse exponent: a rounded torso
            x = (w + inflate) * math.copysign(abs(sa) ** (2 / e), sa)
            y = cy - (dy_f + inflate) * math.copysign(abs(ca) ** (2 / e), ca)
            if ca > 0:                                    # front half: bust
                y -= bust_bump(x, z) * min(1.0, ca * 1.6)
                x += math.copysign(bust_bump(x, z) * 0.22 * abs(sa), x)
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for i in range(segs):
            bm.faces.new((r0[i], r0[(i + 1) % segs], r1[(i + 1) % segs], r1[i]))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def hull_perimeter(pts):
    pts = sorted(set(pts))

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0:
            up.pop()
        up.append(p)
    h = lo[:-1] + up[:-1]
    return sum(math.dist(h[i], h[(i + 1) % len(h)]) for i in range(len(h)))


def measure_form(ob):
    """Tape measures of the form as ratios to body height (a tape spans the hollows: convex hull)."""
    rings = {}
    for v in ob.data.vertices:
        rings.setdefault(round(v.co.z, 4), []).append((v.co.x, v.co.y))
    per = {z: hull_perimeter(p) / PROPORTION["height"] for z, p in rings.items()}
    pick = lambda lo, hi, f: f((r, z) for z, r in per.items() if lo <= z <= hi)
    out = {"bust": pick(0.69, 0.76, max), "waist": pick(0.61, 0.68, min), "hip": pick(0.50, 0.60, max)}
    print("RINNE tape", {k: f"{r:.3f} (target {PROPORTION[k]}) @z{z:.3f}" for k, (r, z) in out.items()})
    return out


# ---------------------------------------------------------------------------------------------------
# skinning for new parts: distance-weighted bone segments (top three, normalised), parented to the rig
# ---------------------------------------------------------------------------------------------------
def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (a + ab * t - p).length


def skin(ob, arm, bones, power=4.0, top=3):
    mw = arm.matrix_world
    segs = {n: (mw @ arm.data.bones[n].head_local, mw @ arm.data.bones[n].tail_local) for n in bones}
    groups = {n: ob.vertex_groups.new(name=n) for n in bones}
    for v in ob.data.vertices:
        d = sorted(((seg_dist(v.co, *segs[n]) + 1e-4) ** -power, n) for n in bones)[-top:]
        tot = sum(w for w, _ in d)
        for w, n in d:
            groups[n].add([v.index], w / tot, "REPLACE")
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    ob.parent = arm


# ---------------------------------------------------------------------------------------------------
# baked cel light for new parts (Muse look: unlit + per-corner colour). Key light from the front left
# above (the study's light field), cool shadow side, soft terminator, a little ambient occlusion.
# ---------------------------------------------------------------------------------------------------
KEY = Vector((-0.36, -0.9, 0.63)).normalized()
BACK_KEY = Vector((-0.45, 0.72, 0.55)).normalized()


def hemisphere(n, k=10):
    """k fixed directions around normal n (cosine-ish spread), deterministic."""
    t = n.orthogonal().normalized()
    u = n.cross(t)
    out = []
    for i in range(k):
        a = 2 * math.pi * (i + 0.5) / k
        r = 0.75 if i % 2 else 0.45
        out.append((n * math.sqrt(1 - r * r) + (t * math.cos(a) + u * math.sin(a)) * r).normalized())
    return out


def bake_cel(ob, base, shadow_tint=(0.68, 0.71, 0.86), occluders=(), ao_reach=0.06, ao_floor=0.62, back=0.0):
    """Per-corner colour = base x two-tone key light (soft terminator) x ambient occlusion."""
    from mathutils.bvhtree import BVHTree
    me = ob.data
    if "Col" not in me.color_attributes:
        me.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    col = me.color_attributes["Col"]
    dg = bpy.context.evaluated_depsgraph_get()
    trees = [BVHTree.FromObject(o, dg) for o in (ob, *occluders)]
    base = hexrgb(base) if isinstance(base, str) else base
    vert_light = {}
    for v in me.vertices:
        n = v.normal
        p = v.co + n * 0.0015
        free = 0
        dirs = hemisphere(n)
        for d in dirs:
            if all(tr.ray_cast(p, d, ao_reach)[0] is None for tr in trees):
                free += 1
        ao = ao_floor + (1 - ao_floor) * free / len(dirs)
        shadowed = any(tr.ray_cast(p, KEY, 0.3)[0] is not None for tr in trees)
        lam = n.dot(KEY)
        t = max(0.0, min(1.0, (lam + 0.02) / 0.22))
        t = t * t * (3 - 2 * t) * (0.25 if shadowed else 1.0)
        if back:                                    # the hair's cool light from behind, so the back has form too
            b = max(0.0, min(1.0, (n.dot(BACK_KEY) + 0.05) / 0.8))
            hid = any(tr.ray_cast(p, BACK_KEY, 0.3)[0] is not None for tr in trees)
            t = max(t, back * b * b * (3 - 2 * b) * (0.4 if hid else 1.0))
        vert_light[v.index] = (t, ao, n.z)
    for poly in me.polygons:
        for li in poly.loop_indices:
            t, ao, nz = vert_light[me.loops[li].vertex_index]
            up = 0.94 + 0.06 * max(0.0, nz)
            c = [base[i] * (shadow_tint[i] + (1 - shadow_tint[i]) * t) * ao * up for i in range(3)]
            col.data[li].color = (*c, 1.0)


def unlit(name, ob):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    emit = nt.nodes.new("ShaderNodeBackground")      # the glTF exporter writes Background as KHR_materials_unlit
    nt.links.new(attr.outputs["Color"], emit.inputs["Color"])
    nt.links.new(emit.outputs["Background"], out.inputs["Surface"])
    ob.data.materials.append(m)
    return m


# ---------------------------------------------------------------------------------------------------
# export
# ---------------------------------------------------------------------------------------------------
def export(objs, arm):
    # shape-key clips left active by the glTF import (Blink) go onto NLA tracks, or the NLA export drops them
    for ob in objs.values():
        sk = ob.data.shape_keys
        ad = sk.animation_data if sk else None
        if ad and ad.action and not ad.nla_tracks:
            t = ad.nla_tracks.new()
            t.name = ad.action.name.split("_")[0]
            t.strips.new(t.name, int(ad.action.frame_range[0]), ad.action)
            ad.action = None
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in list(objs.values()) + [arm]:
        o.select_set(True)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", use_selection=True,
                              export_animations=True, export_animation_mode="NLA_TRACKS", export_morph=True)


def fuller_thighs(objs, gain=0.14, calf=0.10):
    """The base legs are a slim teen's under an adult hourglass hip: widen each thigh radially (about the
    leg's own axis at that height), full at the top, nothing from the knee down; shape keys follow."""
    for name in ("Leg L", "Leg R"):
        me = objs[name].data
        band = {}
        for v in me.vertices:
            band.setdefault(round(v.co.z, 2), []).append(v.co)
        axis = {k: (sum(p.x for p in ps) / len(ps), sum(p.y for p in ps) / len(ps)) for k, ps in band.items()}

        def widen(co):
            k = smoothstep((co.z - 0.30) / 0.13)
            lower = calf * smoothstep((co.z - 0.07) / 0.05)             # shin and calf (and the boot shaft)
            if co.z < 0.07:
                return co
            ax, ay = axis.get(round(co.z, 2), (co.x, co.y))
            f = 1 + lower + (gain - lower) * k if k > 0 else 1 + lower
            return Vector((ax + (co.x - ax) * f, ay + (co.y - ay) * f, co.z))
        if me.shape_keys:
            for kb in me.shape_keys.key_blocks:
                for d in kb.data:
                    d.co = widen(d.co)
        for v in me.vertices:
            v.co = widen(v.co)
        me.update()


FACE_KEY = Vector((-0.45, -0.75, 0.50)).normalized()


def densify_face(head, cuts=2):
    """The shared base's face is decimated (large triangles): painted shadow shapes would blur away. A flat
    subdivision of the front of the face (shape unchanged; shape keys, UVs, colours and weights are all
    interpolated by BMesh) gives them the resolution to read crisply."""
    me = head.data
    bm = bmesh.new()
    bm.from_mesh(me)
    faces = [f for f in bm.faces if (c := f.calc_center_median()).y < -0.035 and 0.826 < c.z < 0.925]
    edges = list({e for f in faces for e in f.edges})
    bmesh.ops.subdivide_edges(bm, edges=edges, cuts=cuts, use_grid_fill=True, smooth=0.0)
    bm.to_mesh(me)
    bm.free()
    me.update()


def shade_face(objs, hair):
    """Commercial anime face light on top of the base's colour: the hair's shadow on the forehead and
    temples, the jaw's shadow on the neck, occlusion in the creases (warm shadow tint); and the scalp above
    the hairline painted the hair's shade, so no skin can ever show between the locks."""
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get()
    hair_names = [n for n in objs if n.startswith(("Bangs", "Side locks", "Back hair", "Hair mass", "Braid"))]
    trees = [BVHTree.FromObject(objs[n], dg) for n in hair_names] + [BVHTree.FromObject(objs["Head"], dg)]
    centre = Vector((0.001, -0.012, max(v.co.z for v in objs["Head"].data.vertices) - 0.058))
    shade = [0.80, 0.60, 0.67]                                     # warm rose shadow (anime skin shade)
    bang_tree = BVHTree.FromObject(objs["Bangs"], dg) if "Bangs" in objs else None
    scalp = hexrgb("#7c85a7")
    for name in ("Head", "Ears"):
        me = objs[name].data
        col = me.color_attributes["Col"]
        fac = {}
        for v in me.vertices:
            n, p = v.normal, v.co + v.normal * 0.0008
            d = p - centre
            az = math.degrees(math.atan2(d.x, -d.y))
            el = math.degrees(math.asin(max(-1.0, min(1.0, d.z / max(d.length, 1e-6)))))
            if name == "Head" and el > hair.HAIRLINE(az) - 2 and d.length > 0.045:
                fac[v.index] = None                                # under the hair
                continue
            if name == "Ears":
                fac[v.index] = 0.78                                 # ears sit in the hair's shade
                continue
            co = v.co
            f = 1.0
            # (a) the fringe's shadow: a soft band under the hem (ray up and slightly forward to the bangs)
            hit = bang_tree.ray_cast(p, Vector((0, -0.45, 0.89)).normalized(), 0.016) if bang_tree else (None,)
            if hit[0] is not None:
                f *= 0.56 + 0.44 * smoothstep((hit[3] - 0.002) / 0.014)   # R13: deeper in the fringe's notches
            # (b) under the jaw: the downward-facing jaw and the neck below it in the head's shadow (by
            #     normal, not height: the shortened lower face put the visible jawline below the old cut)
            if co.z < 0.866:
                # (only under the jaw in front: behind the ramus the head now narrows into the neck)
                down = smoothstep((-n.z - 0.50) / 0.30) * (1 - smoothstep((co.y + 0.012) / 0.012))
                neck = (1 - smoothstep((co.z - 0.833) / 0.004)) * smoothstep((co.y + 0.058) / 0.010)
                f *= 1 - 0.40 * max(down, neck)
            # (c) gentle form shading on the side of the face away from the light
            lam = n.dot(FACE_KEY)
            f *= 0.80 + 0.20 * smoothstep((lam + 0.15) / 0.5)
            # (d) the nose's shadow on its far side and under the tip
            if co.y < -0.072:                                       # soft, on the far side and under the tip
                side_sh = math.exp(-((co.x - 0.0032) / 0.0035) ** 2 - ((co.z - 0.8605) / 0.0055) ** 2)
                under = math.exp(-(co.x / 0.0045) ** 2 - ((co.z - 0.8550) / 0.0022) ** 2)
                f *= 1 - 0.18 * max(side_sh, under)
            # (e) a little depth at the inner corners of the eye sockets
            for side in (1, -1):
                d = math.hypot((co.x - 0.010 * side) / 0.006, (co.z - 0.883) / 0.006)
                f *= 1 - 0.10 * (1 - smoothstep(d))
            fac[v.index] = f
        for poly in me.polygons:
            for li in poly.loop_indices:
                f = fac[me.loops[li].vertex_index]
                c = col.data[li].color
                if f is None:
                    col.data[li].color = (*scalp, c[3])
                    continue
                t = max(0.0, min(1.0, (f - 0.55) / 0.45))                # 0.55 and below: full shadow tone
                col.data[li].color = tuple(c[i] * (shade[i] + (1 - shade[i]) * t) for i in range(3)) + (c[3],)


# R11 (user: the area behind the chin is wrong; study real people). Measured on a profile plate of the head
# and neck (Gray's Anatomy fig. 1193) and a photograph of a woman's jaw and neck, in head heights H (crown to
# chin; hers is 0.134): from the chin the under-jaw line runs back about 0.20 H and slightly DOWN to the
# throat, which turns into the front of the neck at a cervicomental angle of about 118 deg (clinical ideal
# 105-120 deg, young Japanese women ~119 deg); the throat sits ~0.25 H behind the chin's front, the neck's
# centre below the ear. Hers rose going back and met a neck standing right behind the chin at 90 deg.
NECK_SHIFT = 0.009      # the neck column moved back (toward the ear)
NECK_NAPE = 0.004       # its back thickened toward the skull base, behind the ear
NECK_SLIM = 0.14        # narrower side to side (it read as a pillar under her softer jaw)
NECK_FLARE = 0.012      # the upper back widening into the skull base (sternocleidomastoid to the mastoid)


def shape_neck(objs):
    """Reshape the base's neck before the outfit and hair are fitted to it (collar, hair colliders): moved
    back under the ear, the nape filled out behind, slimmer; the shoulders below the collar are untouched."""
    me = objs["Shoulders"].data

    def f(co):
        k = smoothstep((co.z - 0.796) / 0.016)
        nape = smoothstep((co.y + 0.030) / 0.015) * smoothstep((co.z - 0.815) / 0.025)
        # behind the jaw the neck does not end under a flat ledge: it widens upward into the skull base
        # (the sternocleidomastoid running up to behind the ear), the throat in front stays slim
        flare = NECK_FLARE * smoothstep((co.z - 0.828) / 0.026) * smoothstep((co.y + 0.044) / 0.016)
        x = 0.001 + (co.x - 0.001) * (1 - NECK_SLIM * k)
        return Vector((x + math.copysign(flare, x - 0.001), co.y + NECK_SHIFT * k + NECK_NAPE * nape, co.z))
    if me.shape_keys:
        for kb in me.shape_keys.key_blocks:
            for d in kb.data:
                d.co = f(d.co)
    for v in me.vertices:
        v.co = f(v.co)
    me.update()


NECK_AXIS = (0.001, -0.021)     # (x, y) of the neck column
NECK_BASE = 0.806               # bottom ring, inside the collar
NECK_SAMPLE_TOP = 0.834         # the fitted (collar) cross-section is sampled up to here
NECK_FILLET = 0.006             # radius of the round where the neck turns into the underside of the head
NECK_NAPE_RISE = 0.026          # R14: back of the neck deepened toward the skull base at the top
NECK_SIDE_FILL = 0.009          # R14: sides behind the jaw filled out toward the ear


def build_neck(objs, arm):
    """R12 (user: the neck joint looks wrong, like parts put together). The base neck was a separate tube
    pushed up into the closed skull: a hard crease where they crossed, and where R11 raised the jaw the
    tube's cut top showed under the head. Rebuilt here as one surface that ends ON the head: every column
    rises from the fitted cross-section (the shaped base neck, which collar and hair were fitted to) to the
    underside of the head right above it and rounds out into it with a quarter-circle fillet (tangent to
    the underside, no crease). Its colour runs from the base neck's skin up into the head's own colour at
    the seam, with the jaw's shadow on the throat; skinned head at the seam -> neck -> chest."""
    from mathutils.bvhtree import BVHTree
    sh = objs.pop("Shoulders")
    head = objs["Head"]

    def tree(ob):
        me = ob.data
        return BVHTree.FromPolygons([v.co for v in me.vertices], [p.vertices for p in me.polygons])
    sh_tree, head_tree = tree(sh), tree(head)

    def colour_at(ob, tr, p):
        hit = tr.find_nearest(p)
        me = ob.data
        col = me.color_attributes["Col"].data
        poly = me.polygons[hit[2]]
        return [sum(col[li].color[k] for li in poly.loop_indices) / len(poly.loop_indices) for k in range(3)]

    cx, cy = NECK_AXIS
    up = Vector((0, 0, 1))

    def radius(d, z):
        o = Vector((cx, cy, min(z, NECK_SAMPLE_TOP)))
        hit = sh_tree.ray_cast(o + d * 0.12, -d, 0.12)
        r = (hit[0] - o).dot(d) if hit[0] is not None else 0.022
        # R14: above the collar the neck's back rises up and back into the base of the skull (trapezius)
        # and its sides behind the jaw fill out up to the ear (sternocleidomastoid): the study's column
        # stood under the face with the big cranium overhanging it, a hollow ring under the skull
        up = smoothstep((z - 0.817) / 0.040)
        return r + up * (NECK_NAPE_RISE * smoothstep((d.y + 0.15) / 1.15) + NECK_SIDE_FILL * abs(d.x) * smoothstep((d.y + 0.35) / 0.6))

    def underside(d, r):
        """Height of the head's underside straight above the column point at radius r (first hit upward)."""
        p = Vector((cx, cy, 0.78)) + d * r
        hit = head_tree.ray_cast(p, up, 0.2)
        return (hit[0].z, hit[0]) if hit[0] is not None else (NECK_SAMPLE_TOP + 0.03, p + up * 0.084)

    M, K = 64, 24
    columns = []
    for m in range(M):
        th = 2 * math.pi * m / M
        d = Vector((math.sin(th), -math.cos(th), 0))
        H, seam = underside(d, radius(d, NECK_SAMPLE_TOP))
        for _ in range(2):
            H, seam = underside(d, radius(d, H))
        R = min(NECK_FILLET, max(0.0015, (H - NECK_BASE) * 0.35))
        col = []
        for i in range(K + 2):
            if i <= K:
                u = i / K
                z = NECK_BASE + (H - NECK_BASE) * (1 - (1 - u) ** 1.6)     # rings crowd toward the fillet
            else:
                z = H + 0.003                                           # one ring tucked inside the head
            r = radius(d, min(z, H))
            dist = H - z
            if dist < R:                                                # quarter-circle round into the head
                t = max(0.0, R - dist)
                r += R - math.sqrt(max(0.0, R * R - t * t)) if dist >= 0 else R
            q = Vector((cx, cy, z)) + d * r
            # where the head's surface is steep (sides, skull base) the round would poke out through it:
            # keep every point near the seam just inside the head
            if dist < R + 0.004:
                near = head_tree.find_nearest(q, 0.01)
                if near[0] is not None and (q - near[0]).dot(near[1]) > -0.0004:
                    q = near[0] - near[1] * 0.0004
            col.append((q, z, H, R))
        columns.append((d, seam, col))
    me = bpy.data.meshes.new("Neck")
    verts, faces = [], []
    for m, (d, seam, col) in enumerate(columns):
        verts.extend(c[0] for c in col)
    n = K + 2
    for m in range(M):
        a, b = m * n, ((m + 1) % M) * n
        for i in range(n - 1):
            faces.append((a + i, b + i, b + i + 1, a + i + 1))
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    uv = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            uv.data[li].uv = ((vi // n) / M, (vi % n) / (n - 1))
    me.materials.append(sh.data.materials[0])
    for m_ in me.materials:
        m_.name = "Neck porcelain"
    ob = bpy.data.objects.new("Neck", me)
    bpy.context.scene.collection.objects.link(ob)
    # colours: the face's own lit skin (the base neck's was a pinker porcelain and read as another
    # material), the jaw's cast shadow from the key light as a cel shape on the throat, the side away from
    # the light a little darker, and the head's own colour at the seam
    shade = [0.80, 0.60, 0.67]
    skin_lit = colour_at(head, head_tree, Vector((0.0, -0.09, 0.838)))          # front of the chin
    scalp = hexrgb("#7c85a7")                                                   # as shade_face paints it
    # the shadow's lower edge follows the seam height smoothed round the neck (no saw-tooth per column)
    Hs = [c[2][0][2] for c in columns]
    Hs = [sum(Hs[(m + k) % M] for k in range(-3, 4)) / 7 for m in range(M)]
    colour = []
    for m, (d, seam, col) in enumerate(columns):
        top = colour_at(head, head_tree, seam)
        for p, z, H, R in col:
            H_edge = Hs[m]
            nrm = d                                                     # column normal (outward)
            # the anime neck shadow: a band hanging from the jawline, narrow on the throat, wider at the
            # sides and on the side away from the key light (her right is lit), soft-edged by a vertex
            edge = min(H_edge - 0.006, 0.8165 + 0.013 * (1 - max(0.0, -d.y)) - 0.004 * max(0.0, d.x))
            band = smoothstep((z - edge) / 0.0028)
            f = 1 - 0.50 * band
            f *= 0.88 + 0.12 * smoothstep((nrm.dot(FACE_KEY) + 0.15) / 0.5)
            t = max(0.0, min(1.0, (f - 0.55) / 0.45))
            shaded = [skin_lit[k] * (shade[k] + (1 - shade[k]) * t) for k in range(3)]
            blend = smoothstep((z - (H - R - 0.012)) / (R + 0.012))
            c = [shaded[k] + (top[k] - shaded[k]) * blend for k in range(3)]
            # the nape, under the long hair: hair shade, so a glimpse between locks reads as hair
            nape = smoothstep((d.y - 0.60) / 0.30) * smoothstep((z - 0.826) / 0.012)
            colour.append([c[k] + (scalp[k] - c[k]) * nape for k in range(3)])
    attr = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    for poly in me.polygons:
        for li in poly.loop_indices:
            attr.data[li].color = (*colour[me.loops[li].vertex_index], 1.0)
    # skinning: the seam moves with the head, the column with the neck, the base with the chest
    groups = {k: ob.vertex_groups.new(name=k) for k in ("head", "neck", "chest")}
    for m, (d, seam, col) in enumerate(columns):
        for i, (p, z, H, R) in enumerate(col):
            wh = smoothstep((z - (H - 0.020)) / 0.018)
            wc = (1 - smoothstep((z - NECK_BASE) / 0.012)) * (1 - wh)
            wn = 1 - wh - wc
            for k, w in (("head", wh), ("neck", wn), ("chest", wc)):
                if w > 1e-4:
                    groups[k].add([m * n + i], w, "REPLACE")
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    ob.parent = arm
    bpy.data.objects.remove(sh, do_unlink=True)
    objs["Neck"] = ob


def rename_rig(arm):
    arm.name = "Rinne Rig"
    arm.data.name = "Rinne Rig"


def main():
    objs, refs, arm = load()
    arm.data.pose_position = "REST"          # build and bake against the rest shape, not frame 0 of a clip
    restyle_eyes(objs["Eyes"], objs["Eyelids"])
    soften_lips(objs["Head"])
    scale_head(objs)
    reshape_face(objs)
    define_jawline(objs)
    reshape_mouth(objs)
    shape_neck(objs)
    thicken_brows(objs["Eyes"])
    blouse = form_mesh("Blouse")
    measure_form(blouse)
    skin(blouse, arm, ["hips", "spine", "chest", "neck", "shoulder.L", "shoulder.R"])
    unlit("Snow blouse", blouse)
    bake_cel(blouse, "#f3f4f8", occluders=[objs["Shoulders"], objs["Head"]])
    objs["Blouse"] = blouse
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import hair
    import outfit
    fuller_thighs(objs)
    objs.update(outfit.build(objs, arm, {"skin": skin, "bake_cel": bake_cel, "unlit": unlit}))
    objs.update(hair.build(objs, arm, unlit))
    densify_face(objs["Head"], cuts=1)
    shade_face(objs, hair)
    build_neck(objs, arm)
    hair.clear_nape(objs)
    import springs
    springs.build(objs, arm, hair)
    outfit.tuck_under(objs)
    arm.data.pose_position = "POSE"
    rename_rig(arm)
    export(objs, arm)
    print("RINNE", OUT, sum(len(o.data.polygons) for o in objs.values()), "faces")


main()
