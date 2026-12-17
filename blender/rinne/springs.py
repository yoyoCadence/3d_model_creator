"""R16: secondary motion for 霜月璃音 - spring-bone chains for the braid, the back hair, the side locks
and the pleated skirt, with colliders, in the naming viewer.js SpringBones reads:

  spring_<preset><Name>_<i> ... spring_<preset><Name>_end   (preset: hair / skirt / cape / cloth)
  col_<name>_<radius mm>                                    sphere collider
  cap_<name>_<radius mm> + cap_<name>_end                   capsule collider

Chains are placed on the parts themselves (the median of each part's vertices in a narrow azimuth
wedge at each height), the parts are re-skinned to them the way build_character.spring_weights does
(two nearest chains by inverse distance, a hat function per bone along the chain, the part's own
weights above the chain's root, blended over half a bone), and colliders are measured on the body
(rays against the dress form) so that nothing is pushed at rest.
"""
from __future__ import annotations

import math

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def azimuth(p, cy=-0.02):
    """Degrees round the body axis: 0 = front, 90 = her left, 180 = back."""
    return math.degrees(math.atan2(p.x, -(p.y - cy))) % 360


def column(obs, az, zs, width=5.0, below=None):
    """Median point of the parts' vertices in an azimuth wedge, at each height in zs (None where empty)."""
    pts = []
    for ob in obs:
        mw = ob.matrix_world
        for v in ob.data.vertices:
            p = mw @ v.co
            d = abs((azimuth(p) - az + 180) % 360 - 180)
            if d < width and (below is None or p.z < below):
                pts.append(p)
    out = []
    for z in zs:
        sel = sorted((p for p in pts if abs(p.z - z) < 0.012), key=lambda p: (p - Vector((0, -0.02, p.z))).length)
        out.append(sel[len(sel) // 2] if sel else None)
    return out


def lowest(obs, az, width=5.0):
    zs = [(ob.matrix_world @ v.co).z for ob in obs for v in ob.data.vertices
          if abs((azimuth(ob.matrix_world @ v.co) - az + 180) % 360 - 180) < width]
    return min(zs) if zs else None


def chain_points(obs, az, z_top, bones, width=5.0):
    z_bot = lowest(obs, az, width)
    if z_bot is None or z_bot > z_top - 0.04:
        return None
    zs = [z_top + (z_bot + 0.008 - z_top) * i / bones for i in range(bones + 1)]
    pts = column(obs, az, zs, width)
    if any(p is None for p in pts):
        return None
    return pts


def chain_param(p, pts):
    """(distance to the polyline, parameter s: bone index + fraction; < 0 above the root)."""
    best = (1e9, 0.0)
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        ab = b - a
        t = (p - a).dot(ab) / max(1e-12, ab.length_squared)
        tc = max(0.0, min(1.0, t))
        d = (p - (a + ab * tc)).length
        if d < best[0]:
            best = (d, i + (t if (i == 0 and t < 0) else tc))
    return best


def reskin(ob, chains, blend=0.5):
    """Move the part's weight onto the chains below their roots (its own weights stay above)."""
    me = ob.data
    names = [c["name"] for c in chains]
    groups = {g.name: g for g in ob.vertex_groups}
    for c in chains:
        for k in range(len(c["pts"]) - 1):
            n = f"spring_{c['name']}_{k}"
            if n not in groups:
                groups[n] = ob.vertex_groups.new(name=n)
    idx = {g.index: g.name for g in ob.vertex_groups}
    mw = ob.matrix_world
    moved = 0
    for v in me.vertices:
        p = mw @ v.co
        cand = sorted(((*chain_param(p, c["pts"]), c) for c in chains), key=lambda x: x[0])[:2]
        if len(cand) == 2:
            w1, w2 = (cand[1][0] + 1e-6) ** 2, (cand[0][0] + 1e-6) ** 2
            cw = [w1 / (w1 + w2), w2 / (w1 + w2)]
        else:
            cw = [1.0]
        spring = {}
        on = 0.0
        for (d, s, c), wc in zip(cand, cw):
            nb = len(c["pts"]) - 1
            if s <= 0:
                continue
            f = smooth(s / blend)                               # eases in below the root
            hat = {}
            for k in range(nb):
                hat[k] = 1.0 if (k == nb - 1 and s > nb - 0.5) else max(0.0, 1 - abs(s - (k + 0.5)))
                if k == 0 and s < 0.5:
                    hat[k] = 1.0
            tot = sum(hat.values()) or 1.0
            for k, w in hat.items():
                if w > 0:
                    n = f"spring_{c['name']}_{k}"
                    spring[n] = spring.get(n, 0.0) + w / tot * f * wc
            on += f * wc
        if on <= 1e-4:
            continue
        own = {idx[g.group]: g.weight for g in v.groups if not idx[g.group].startswith("spring_")}
        tot = sum(own.values()) or 1.0
        for n, w in own.items():
            groups[n].add([v.index], w / tot * (1 - on), "REPLACE")
        for n, w in spring.items():
            groups[n].add([v.index], w, "REPLACE")
        moved += 1
    return moved


def add_chain(eb, name, pts, parent):
    prev = eb[parent]
    for i in range(len(pts) - 1):
        b = eb.new(f"spring_{name}_{i}")
        b.head, b.tail = pts[i], pts[i + 1]
        b.parent = prev
        b.use_connect = i > 0
        prev = b
    b = eb.new(f"spring_{name}_end")
    b.head = pts[-1]
    b.tail = pts[-1] + (pts[-1] - pts[-2]).normalized() * 0.02
    b.parent = prev
    b.use_connect = True


def add_sphere(eb, name, c, r, parent):
    b = eb.new(f"col_{name}_{int(round(r * 1000))}")
    b.head, b.tail = c, c + Vector((0, 0, 0.02))
    b.parent = eb[parent]


def add_capsule(eb, name, a, b_, r, parent):
    b = eb.new(f"cap_{name}_{int(round(r * 1000))}")
    b.head, b.tail, b.parent = a, b_, eb[parent]
    e = eb.new(f"cap_{name}_end")
    e.head, e.tail, e.parent = b_, b_ + (b_ - a).normalized() * 0.02, b


def body_depth(form, z, direction, x=0.0):
    """Distance from the body axis to the dress form's surface along a horizontal direction."""
    tree = BVHTree.FromObject(form, bpy.context.evaluated_depsgraph_get())
    o = Vector((x, -0.01, z))
    hit = tree.ray_cast(o + direction * 0.4, -direction, 0.4)
    return (hit[0] - o).dot(direction) if hit[0] is not None else 0.08


def build(objs, arm, hair_mod):
    """Add the chains and colliders to arm and re-skin the hair and skirt parts. Returns a summary."""
    chains = []
    # the braid: from where it starts to hang (front of the shoulder) to its tip
    path = hair_mod.BRAID_PATH
    if path:
        start = min(range(len(path)), key=lambda i: (path[i] - hair_mod.BRAID_FREE_FROM).length)
        free = path[start:]
        seg = [0.0]
        for a, b in zip(free, free[1:]):
            seg.append(seg[-1] + (b - a).length)
        pts = []
        for k in range(7):
            s = seg[-1] * k / 6
            i = max(0, min(len(free) - 2, next((j for j in range(len(seg) - 1) if seg[j + 1] >= s), len(seg) - 2)))
            t = (s - seg[i]) / max(1e-9, seg[i + 1] - seg[i])
            pts.append(free[i].lerp(free[i + 1], t))
        chains.append(dict(name="hairBraid", pts=pts, parent="chest", parts=["Braid", "Braid ribbon"]))
    # the back hair: seven chains across the back, from the shoulder blades to the hem
    back_parts = [objs[n] for n in ("Hair mass", "Back hair upper", "Back hair mid") if n in objs]
    for k, az in enumerate((122, 142, 162, 180, 198, 218, 238)):
        pts = chain_points(back_parts, az, 0.785, 4, width=6.0)
        if pts:
            chains.append(dict(name=f"hairBack{k}", pts=pts, parent="chest", parts=["Hair mass", "Back hair upper", "Back hair mid"]))
    # the side locks
    for side, part, az in (("R", "Side locks R", 280), ("L", "Side locks L", 80)):
        if part in objs:
            pts = chain_points([objs[part]], az, 0.818, 3, width=14.0)
            if pts:
                chains.append(dict(name=f"hairLock{side}", pts=pts, parent="neck", parts=[part]))
    # the skirt: ten chains round the hips, from below the corset to the hem (the petticoat rides along)
    skirt_parts = [objs[n] for n in ("Skirt", "Petticoat") if n in objs]
    for k in range(10):
        az = k * 36.0
        pts = chain_points([objs["Skirt"]], az, 0.600, 3, width=6.0)
        if pts:
            chains.append(dict(name=f"skirt{k}", pts=pts, parent="hips", parts=["Skirt", "Petticoat"]))
    # colliders, measured on the dress form so the hair and skirt rest clear of them
    form = objs["Blouse"]
    bpy.context.view_layer.objects.active = arm
    for o in bpy.context.selected_objects:
        o.select_set(False)
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.data.edit_bones
    for c in chains:
        add_chain(eb, c["name"], c["pts"], c["parent"])
    back = Vector((0, 1, 0))
    for name, z, parent in (("backU", 0.725, "chest"), ("backL", 0.650, "spine")):
        d = body_depth(form, z, back)                       # body axis -> back surface
        r = max(0.03, d - 0.012)
        add_sphere(eb, name, Vector((0.001, -0.01 + d - r - 0.004, z)), r, parent)
    for side in (1, -1):                                    # the bust (keeps the braid on it)
        x = 0.046 * side
        d = body_depth(form, 0.722, Vector((0, -1, 0)), x=x)
        r = 0.045
        add_sphere(eb, f"bust{'L' if side > 0 else 'R'}", Vector((x, -0.01 - d + r + 0.006, 0.722)), r, "chest")
    add_sphere(eb, "hips", Vector((0.001, 0.004, 0.560)), 0.060, "hips")
    for s in ("L", "R"):                                    # thighs push the skirt as she strides
        th = eb[f"thigh.{s}"]
        a = th.head.copy()
        b = th.head.lerp(th.tail, 0.55)
        add_capsule(eb, f"thigh{s}", a, b, 0.040, f"thigh.{s}")
    bpy.ops.object.mode_set(mode="OBJECT")
    for b in arm.data.bones:
        if b.name.startswith(("col_", "cap_")) or (b.name.startswith("spring_") and b.name.endswith("_end")):
            b.use_deform = False
    moved = {}
    for name in sorted({p for c in chains for p in c["parts"]}):
        if name in objs:
            moved[name] = reskin(objs[name], [c for c in chains if name in c["parts"]])
    print("RINNE springs:", len(chains), "chains,", sum(len(c["pts"]) - 1 for c in chains), "bones;",
          "re-skinned", moved)
    return chains
