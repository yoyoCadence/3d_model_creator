"""璃音's crescent staff (R24): the staff itself, the closed hand that holds it, and the arm that carries it.

- fist():  the right hand is modelled open; the fingers are rolled round the shaft and the thumb laid over it
- build(): turned shaft with a bound grip, a silver socket, and a cut-ice crescent cradling a sapphire
- carry(): the right arm solved (two bones) so that the fist is where a clip wants it and the shaft points
           where it should. Before R24 the staff hung 0.22 body heights beside the hand: it was placed by
           the resting hand while the arm stood in the walk's first frame.
"""
from __future__ import annotations

import math

import bpy
from mathutils import Matrix, Quaternion, Vector

import jewel

GRIP = 0.0048                 # shaft radius inside the fist


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def islands(co, polys):
    par = list(range(len(co)))

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a
    seen = {}
    for i, c in enumerate(co):                                       # (the file splits vertices at colour jumps)
        k = tuple(round(x, 5) for x in c)
        if k in seen:
            par[find(i)] = find(seen[k])
        seen.setdefault(k, i)
    for vs in polys:
        for v in vs[1:]:
            par[find(v)] = find(vs[0])
    out = {}
    for i in range(len(co)):
        out.setdefault(find(i), []).append(i)
    return sorted(out.values(), key=len, reverse=True)


def fist(hand, bone):
    """Close the hand round the shaft. Returns the staff's frame in the hand bone's space (+Y up the shaft)."""
    me = hand.data
    inv = bone.matrix_local.inverted()
    co = [inv @ v.co for v in me.vertices]
    parts = islands(co, [tuple(p.vertices) for p in me.polygons])
    palm, limbs, nails = parts[0], [p for p in parts[1:] if len(p) > 60], [p for p in parts[1:] if len(p) <= 60]  # (a thumb nail has 48 points)

    def ends(ids):
        s = sorted((co[i] for i in ids), key=lambda c: c.y)
        n = max(3, len(s) // 8)
        return sum(s[:n], Vector()) / n, sum(s[-n:], Vector()) / n
    thumb = min(limbs, key=lambda p: ends(p)[0].y)
    fingers = sorted((p for p in limbs if p is not thumb), key=lambda p: ends(p)[0].z)         # index ... little
    roots = [ends(p)[0] for p in fingers]
    Y = Vector((0, 1, 0))
    G = roots[0] - roots[-1]                                         # across the knuckles, toward the index finger
    G = (G - Y * G.dot(Y)).normalized()
    N = (ends(thumb)[1] - ends(thumb)[0])                            # out of the palm (the thumb's side)
    N = (N - Y * N.dot(Y) - G * N.dot(G)).normalized()
    half = 0.0040                                                    # half a finger's thickness
    face = max(co[i].dot(N) for i in palm if 0.034 < co[i].y < 0.046)
    mid = sum(roots, Vector()) / 4
    axis_n = max(face, mid.dot(N) + half) + GRIP - 0.0006
    centre = G * mid.dot(G) + Y * (mid.y - 0.001) + N * axis_n
    new = list(co)
    turn = {}

    def curl(ids, extra):
        """Roll a finger round the shaft: its centre line follows an arc, tighter at the knuckles."""
        r, t = ends(ids)
        u = (t - r).normalized()
        length = max((co[i] - r).dot(u) for i in ids)
        nf = (N - u * N.dot(u)).normalized()
        gf = nf.cross(u) * (1 if nf.cross(u).dot(G) > 0 else -1)
        R = axis_n - r.dot(N)
        total = length / R * 0.96
        steps = 60
        path, ang, lift = [r.copy()], [0.0], set(extra)           # (nails stand a hair off the bent finger, or it shows through)
        for k in range(1, steps + 1):
            q = k / steps
            a = total * (q - 0.035 * math.sin(6 * math.pi * q))
            path.append(path[-1] + (Y * math.cos(a) + N * math.sin(a)) * (length / steps))
            ang.append(a)
        for i in ids + extra:
            o = co[i] - r
            s = o.dot(u)
            q = max(0.0, min(steps - 1e-6, s / length * steps))
            k = int(q)
            a = ang[k] + (ang[k + 1] - ang[k]) * (q - k)
            T, M = Y * math.cos(a) + N * math.sin(a), N * math.cos(a) - Y * math.sin(a)
            w = smooth(s / length / 0.5)                             # closed fingers lie side by side
            new[i] = (path[k].lerp(path[k + 1], q - k) + T * min(0.0, s) + M * (o.dot(nf) - (0.0004 if i in lift else 0.0)) + G * o.dot(gf) * (1 + 0.16 * w)
                      - G * (r - mid).dot(G) * 0.05 * w)
            turn[i] = abs(o.dot(gf)) / half

    def lay_thumb(ids, extra):
        r, t = ends(ids)
        u = (t - r).normalized()
        length = max((co[i] - r).dot(u) for i in ids)
        want = r.dot(N)
        need = axis_n + GRIP + half - want                           # clear of the shaft where it crosses it
        d0 = (N * need * 1.02 + Y * (centre.y - r.y) + G * 0.0095).normalized()
        d1 = (Y * 0.75 - N * 0.66 - G * 0.28).normalized()
        base, axis, bend = u.rotation_difference(d0), d0.cross(d1).normalized(), d0.angle(d1)
        for i in ids + extra:
            o = co[i] - r
            s = o.dot(u)
            side = base @ (o - u * s)
            p, prev = r.copy(), 0.0
            for k in range(1, 25):                                   # walk along the bending centre line
                q = min(s, length * k / 24)
                if q <= prev:
                    break
                p += Quaternion(axis, bend * smooth((q / length - 0.50) / 0.42)) @ d0 * (q - prev)
                prev = q
            if s < 0:
                p = r + d0 * s
            new[i] = p + Quaternion(axis, bend * smooth((s / length - 0.50) / 0.42)) @ side

    owner = {}
    for nail in nails:
        c = sum((co[i] for i in nail), Vector()) / len(nail)
        k = min(range(5), key=lambda f: min((co[i] - c).length for i in (fingers + [thumb])[f]))
        owner.setdefault(k, []).extend(nail)
    for k, ids in enumerate(fingers):
        curl(ids, owner.get(k, []))
    lay_thumb(thumb, owner.get(4, []))
    old = bone.matrix_local
    for v, c in zip(me.vertices, new):
        v.co = old @ c
    me.update()
    # the light, painted again for the hand as it is carried: fingers forward, thumb side up
    rot = old.to_3x3()
    key = (rot @ (Y * 0.9 + G * 0.63 - N * 0.36)).normalized()
    col = me.color_attributes[0]
    base = {}
    for p in me.polygons:
        for li in p.loop_indices:
            base.setdefault(p.material_index, []).append(tuple(col.data[li].color[:3]))
    base = {m: sorted(cs, key=sum)[int(len(cs) * 0.85)] for m, cs in base.items()}
    for p in me.polygons:
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index
            k = smooth((me.vertices[vi].normal.dot(key) + 0.35) / 0.9) * (1 - 0.45 * smooth((turn.get(vi, 0) - 0.55) / 0.5))
            col.data[li].color = tuple(c * (d + (1 - d) * k) for c, d in zip(base[p.material_index], (0.74, 0.50, 0.50))) + (1.0,)
    frame = Matrix((G.cross(Y), G, Y)).transposed().to_4x4()        # X = up the shaft x forward, Y up the shaft, Z forward
    frame.translation = centre
    return frame


def build(arm, bone_name, frame):
    """The staff in its own frame: +Y up the shaft, the crescent in the XY plane (facing forward when carried)."""
    X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
    j = jewel.Jewel(Vector(), X, Y, Z)
    S, NAVY, WHITE = 5, 6, 7
    j.lathe([(-0.2160, 0.0010, S), (-0.2120, 0.0046, S), (-0.2050, 0.0056, S), (-0.2020, 0.0056, NAVY), (-0.1960, 0.0050, NAVY),
             (-0.1900, 0.0056, S), (-0.1870, 0.0056, S), (-0.1840, 0.0040, WHITE),
             (-0.0450, 0.0042, WHITE), (-0.0440, 0.0056, S), (-0.0405, 0.0056, S), (-0.0395, 0.0046, NAVY),
             (0.0395, 0.0046, S), (0.0405, 0.0056, S), (0.0440, 0.0056, S), (0.0450, 0.0041, WHITE),
             (0.1500, 0.0038, WHITE), (0.1510, 0.0050, S), (0.1535, 0.0050, S), (0.1545, 0.0045, NAVY), (0.1665, 0.0045, NAVY),
             (0.1675, 0.0050, S), (0.1700, 0.0050, S), (0.1710, 0.0037, WHITE),
             (0.2290, 0.0036, S), (0.2310, 0.0062, S), (0.2345, 0.0066, S), (0.2365, 0.0054, NAVY), (0.2460, 0.0050, NAVY),
             (0.2480, 0.0072, S), (0.2520, 0.0076, S), (0.2550, 0.0060, S), (0.2640, 0.0040, S), (0.2760, 0.0030, S)], sides=16)
    for y0, y1, r, turns in ((-0.0385, 0.0385, 0.0047, 7), (0.1550, 0.1660, 0.0046, 2)):       # silver cord round the bindings
        n = turns * 14
        j.tube([Vector((math.cos(2 * math.pi * turns * i / n) * r, y0 + (y1 - y0) * i / n, math.sin(2 * math.pi * turns * i / n) * r))
                for i in range(n + 1)], 0.0006, S, sides=4)
    for y0, y1, r, turns in ((0.0470, 0.1490, 0.0040, 2.5), (-0.1820, -0.0470, 0.0041, 3.0)):  # an ice-blue vine inlaid in the shaft
        n = int(turns * 16)
        j.tube([Vector((math.cos(2 * math.pi * turns * i / n) * r, y0 + (y1 - y0) * i / n, math.sin(2 * math.pi * turns * i / n) * r))
                for i in range(n + 1)], 0.0005, 3, sides=4)
    j.crystal(Vector((0, -0.2230, 0)), -Y, X, 0.0170, 0.0046, 3, tail=0.7)
    # the head: the crescent stands on the socket, its horns up and leaning a little to one side
    hy, R, r2, off, lean = 0.3130, 0.0420, 0.0325, 0.0160, 74
    on = j.crescent(R, r2, off, seg=36, at=(0.0, hy), turn=lean, d0=0.0, ridge=0.0072, full=0.0255, both=True, facet=4)
    j.rim(on, R + 0.0006, 0.0, 0.0015, 1, seg=44, sides=6)
    C = Vector((0, hy, 0))
    gem = C + Y * 0.0060
    j.circle(gem.x, gem.y, 0.0118, 0.0, 0.0019, 1, seg=26, sides=6)
    j.gem(gem.x, gem.y, 0.0113, 0.0010, 0.0080, sides=12, both=True)
    for deg in (128, 180, 232):                                      # prongs from the bezel to the crescent
        d = (on(deg, 1.0) - on(deg, 0.0)).normalized()
        j.tube([gem + d * 0.0125, on(deg, R - 0.0150 * (1.0 if deg == 180 else 0.72))], 0.0012, 1, sides=5)
    for deg, ln, w, at in ((112, 0.0170, 0.0042, 0.98), (138, 0.0270, 0.0054, 0.97), (222, 0.0270, 0.0054, 0.97), (248, 0.0170, 0.0042, 0.98)):
        d = (on(deg, 1.0) - on(deg, 0.0)).normalized()               # ice breaking out of the back of the moon
        j.crystal(C + d * R * at, d, Z, ln, w, 3, tail=0.5)
    j.crystal(gem + Y * 0.0215, Y, Z, 0.0165, 0.0040, 3, tail=0.45)   # a splinter hanging over the stone
    for side, drop in ((-1, 0.0150), (1, 0.0150)):                   # two drops under the ice
        a = Vector((side * 0.0074, 0.2500, 0))
        b = a + Vector((side * 0.0060, -drop, 0))
        j.tube([a, a.lerp(b, 0.5) + X * side * 0.0022, b], 0.0007, S, sides=4)
        j.crystal(b - Y * 0.0040, -Y, Z, 0.0080, 0.0028, 3, tail=0.6)
    ob = j.to_mesh("Crescent staff")
    jewel.paint(ob, jewel.SILVERED, Vector((-0.36, 0.63, 0.90)).normalized(), back=Vector((-0.45, 0.55, -0.72)).normalized())
    m = bpy.data.materials.new("Crescent staff")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    o_ = nt.nodes.new("ShaderNodeOutputMaterial")
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    bg = nt.nodes.new("ShaderNodeBackground")
    nt.links.new(vc.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], o_.inputs["Surface"])
    ob.data.materials.append(m)
    bone = arm.data.bones[bone_name]
    ob.parent, ob.parent_type, ob.parent_bone = arm, "BONE", bone_name
    # placed in the bone's own space, whatever pose the arm is in now (a child hangs from the bone's tail: step
    # back to its head, where the frame was measured)
    ob.matrix_parent_inverse = Matrix.Translation((0, -bone.length, 0))
    ob.matrix_basis = frame
    return ob


# ---- carrying -------------------------------------------------------------------------------------------
# where the fist is and where the staff's head points, in the resting body's space (front = -Y, her right = -X)
IDLE = ((-0.190, -0.125, 0.622), (-0.15, -0.12, 1.0))
WALK = ((-0.194, -0.115, 0.618), (-0.15, -0.22, 1.0))
RUN = ((-0.208, -0.055, 0.590), (-0.10, -0.66, 0.74))
JUMP = ((-0.236, -0.085, 0.650), (0.05, -0.46, 0.88))        # (the butt swung out, clear of the flying skirt)
CAST = ((1, *IDLE), (6, (-0.200, -0.130, 0.775), (-0.20, 0.24, 0.95)), (9, (-0.175, -0.175, 0.775), (-0.05, -0.22, 0.97)),
        (12, (-0.140, -0.218, 0.728), (0.02, -0.66, 0.75)), (15, (-0.142, -0.214, 0.722), (0.02, -0.68, 0.73)),
        (20, (-0.170, -0.165, 0.670), (-0.05, -0.36, 0.93)), (28, *IDLE))
# the second and third strike: swept round from her left (the chest turns through it), and brought down from overhead
SWEEP = ((1, *IDLE), (5, (-0.105, -0.190, 0.790), (0.52, 0.05, 0.85)), (8, (-0.060, -0.200, 0.835), (0.78, 0.12, 0.62)), (11, (-0.095, -0.245, 0.800), (0.48, -0.74, 0.47)),
         (13, (-0.145, -0.245, 0.770), (0.14, -0.93, 0.34)), (16, (-0.205, -0.200, 0.750), (-0.10, -0.91, 0.40)), (21, (-0.210, -0.170, 0.720), (-0.14, -0.62, 0.77)), (31, *IDLE))
FALL = ((1, *IDLE), (5, (-0.190, -0.150, 0.690), (-0.12, -0.25, 0.96)), (9, (-0.165, -0.090, 0.930), (-0.12, 0.30, 0.95)), (13, (-0.150, -0.060, 0.968), (-0.08, 0.72, 0.69)),
        (16, (-0.150, -0.060, 0.968), (-0.06, 0.84, 0.54)), (18, (-0.150, -0.190, 0.915), (0.0, -0.30, 0.95)), (20, (-0.165, -0.240, 0.735), (0.05, -0.90, 0.43)), (22, (-0.170, -0.235, 0.690), (0.05, -0.99, -0.06)),
        (28, (-0.170, -0.235, 0.692), (0.05, -0.99, -0.02)), (34, (-0.188, -0.175, 0.655), (-0.06, -0.45, 0.89)), (43, *IDLE))
STRIKES = {"Frost": CAST, "Combo2": SWEEP, "Combo3": FALL}
ELBOW_OUT = Vector((-0.90, 0.30, 0.10))
SWAY = {"Walk": 0.22, "Run": 0.32}       # share of the free arm's swing the staff arm takes, the other way


def carry(arm, name, action, frame):
    """Key the right arm through a clip so that the fist and the shaft follow the targets above."""
    P, B = arm.pose.bones, arm.data.bones
    U, F, H, sh = "upper_arm.R", "forearm.R", "hand.R", "shoulder.R"
    rest = {n: B[n].matrix_local for n in (U, F, H, sh, "chest")}
    f0, f1 = (int(round(v)) for v in action.frame_range)
    frames = list(range(f0, f1 + 1))
    sc = bpy.context.scene
    arm.animation_data.action = action
    chest_rest = rest["chest"].inverted()
    free = []
    for f in frames:
        sc.frame_set(f)
        free.append(((P["chest"].matrix @ chest_rest).inverted() @ P["hand.L"].matrix.translation).y)
    mean = (min(free) + max(free)) / 2
    keys = []
    prev = {}
    for f, fy in zip(frames, free):
        sc.frame_set(f)
        body = P["chest"].matrix @ chest_rest
        way = STRIKES.get(name)
        if way:
            a, b = next(((a, b) for a, b in zip(way, way[1:]) if a[0] <= f <= b[0]), (way[-1], way[-1]))
            t = smooth((f - a[0]) / max(1, b[0] - a[0]))
            grip, aim = (Vector(a[k]).lerp(Vector(b[k]), t) for k in (1, 2))
        else:
            grip, aim = (Vector(v) for v in {"Walk": WALK, "Run": RUN, "Jump": JUMP}.get(name, IDLE))
            sway = -(fy - mean) * SWAY.get(name, 0.0)
            grip += Vector((0, sway, -abs(sway) * 0.2))
            if name == "Jump":                                      # start and land in the carrying pose
                t = smooth((f - f0) / 8) * smooth((f1 - f) / 8)
                grip, aim = Vector(IDLE[0]).lerp(grip, t), Vector(IDLE[1]).lerp(aim, t)
        grip, aim = body @ grip, (body.to_3x3() @ aim).normalized()
        U0 = P[sh].matrix @ rest[sh].inverted() @ rest[U]
        S = U0.translation.copy()
        la, lb = (rest[F].translation - rest[U].translation).length, (rest[H].translation - rest[F].translation).length
        # the elbow: down and back; out to the side while the staff is thrust forward, so that the forearm comes
        # to the shaft from the side and the wrist can stay nearly straight
        out = smooth((f - 1) / 5) * smooth((way[-1][0] - f) / 8) if way else 0.0
        pole = body.to_3x3() @ Vector((-0.45, 0.62, -0.50)).lerp(ELBOW_OUT, out)
        g_h, y_h = frame.col[1].to_3d(), frame.col[2].to_3d()       # the shaft and the fingers in the hand's space
        fore = (grip - S).normalized()
        for _ in range(6):
            fwd = (fore - aim * fore.dot(aim)).normalized()          # knuckles in line with the forearm, as far as the shaft allows
            R = Matrix((aim.cross(fwd), aim, fwd)).transposed() @ Matrix((g_h.cross(y_h), g_h, y_h))
            W = grip - R @ frame.translation
            line = W - S
            d = min(line.length, (la + lb) * 0.995)
            line.normalize()
            x = (la * la - lb * lb + d * d) / (2 * d)
            out = (pole - line * pole.dot(line)).normalized()
            E = S + line * x + out * math.sqrt(max(0.0, la * la - x * x))
            W = S + line * d
            fore = (W - E).normalized()

        def at(p, q, m):
            r = (q @ m.to_quaternion()).to_matrix().to_4x4()
            r.translation = p
            return r
        F00 = U0 @ rest[U].inverted() @ rest[F]
        MU0 = at(S, (F00.translation - S).rotation_difference(E - S), U0)

        def lower(MU):
            F0 = MU @ rest[U].inverted() @ rest[F]
            H00 = F0 @ rest[F].inverted() @ rest[H]
            MF = at(E, (H00.translation - E).rotation_difference(W - E), F0)
            H0 = MF @ rest[F].inverted() @ rest[H]
            need = R.to_quaternion() @ H0.to_quaternion().inverted()  # the turn the hand still needs
            return F0, MF, 2 * math.atan2(Vector((need.x, need.y, need.z)).dot(fore), need.w)
        F0, MF, tw = lower(MU0)
        near = prev.get("twist", 0.0)
        tw = near + (tw - near + math.pi) % (2 * math.pi) - math.pi  # (no jump to the other way round between frames)
        prev["twist"] = tw
        # all of the turn goes into the forearm: at the wrist it wrung the cuff, and the capelet rides partly on
        # the upper arm (turning that folded its hem)
        MU = MU0
        MF = at(E, Quaternion(fore, tw), MF)
        H0 = MF @ rest[F].inverted() @ rest[H]
        qs = {U: (U0.inverted() @ MU).to_quaternion(), F: (F0.inverted() @ MF).to_quaternion(),
              H: H0.to_quaternion().inverted() @ R.to_quaternion()}
        for n, q in qs.items():
            if n in prev and prev[n].dot(q) < 0:
                q.negate()
            prev[n] = q.copy()
        keys.append((f, qs, math.degrees(fore.angle((R @ y_h))), math.degrees(tw)))
    for n in (U, F, H):
        path = f'pose.bones["{n}"].'
        for c in [c for c in action.fcurves if c.data_path in (path + "rotation_quaternion", path + "rotation_euler", path + "location")]:
            action.fcurves.remove(c)
        P[n].rotation_mode = "QUATERNION"
        P[n].location = (0, 0, 0)
        for i in range(4):
            c = action.fcurves.new(path + "rotation_quaternion", index=i, action_group=n)
            c.keyframe_points.add(len(keys))
            for k, (f, qs, *_rest) in zip(c.keyframe_points, keys):
                k.co = (f, qs[n][i])
                k.interpolation = "LINEAR"
            c.update()
    print(f"RINNE_CARRY {name}: wrist bend up to {max(k[2] for k in keys):.0f} deg, forearm twist {min(k[3] for k in keys):.0f}..{max(k[3] for k in keys):.0f} deg")
