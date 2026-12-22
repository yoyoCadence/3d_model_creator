"""璃音's neckline (R26): the capelet's yoke, the stand collar and the turned-down collar over it.

The capelet used to begin at one fixed height, wherever the shoulders happened to be there: from 0.034 to 0.077
off the neck's axis, a ragged hole through which the blouse's shoulders showed as a flat grey patch with bright
tips (they flashed white at the shoulder as she ran). Now its top rows run up to the neck, and a white collar
with a navy line lies over them.

All profiles are (radius, height) about AXIS for an angle a (0 = front, counted toward her left).
"""
from __future__ import annotations

import math

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

AXIS = (0.0, -0.020)
TOP = 0.8195                     # the stand's top edge
YOKE = 7                         # the capelet rows that make the yoke
YOKE_TOP = 0.8165
COLS, ROWS = 112, 14
OPEN, SPREAD = 0.055, 0.25       # half-angle between the collar's front edges at the fold; how far they part below
LIFT = 0.0028                    # above the capelet
DROP = ((0.0, 0.0290), (0.35, 0.0250), (0.75, 0.0225), (1.5, 0.0240), (math.pi, 0.0270))     # length by angle from the front
NAVY_LINE, SILVER_LINE = (0.0017, 0.0033), (0.0043, 0.0049)                                  # distances from the edge


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def ray(a):
    return Vector((math.sin(a), -math.cos(a), 0))


def at(a, r, z):
    return Vector((AXIS[0], AXIS[1], z)) + ray(a) * r


class Neck:
    """Radius of the neck just above the collar, smoothed round."""

    def __init__(self, shoulders):
        tree = BVHTree.FromObject(shoulders, bpy.context.evaluated_depsgraph_get())
        raw = []
        for i in range(72):
            a = 2 * math.pi * i / 72
            hit = tree.ray_cast(at(a, 0.12, 0.819), -ray(a), 0.12)
            raw.append(0.12 - hit[3] if hit[0] is not None else 0.024)
        self.r = [max(raw[(i + k) % 72] for k in range(-1, 2)) for i in range(72)]
        self.r = [sum(self.r[(i + k) % 72] for k in range(-3, 4)) / 7 for i in range(72)]

    def __call__(self, a):
        x = (a / (2 * math.pi) * 72) % 72
        i = int(x)
        return self.r[i] + (self.r[(i + 1) % 72] - self.r[i]) * (x - i)


def stand(neck, ring_mesh, seg=64):
    rings = []
    for t in (0.0, 0.35, 0.7, 0.92, 1.0):
        rings.append([at(2 * math.pi * k / seg, neck(2 * math.pi * k / seg) + 0.0016 + 0.0008 * t, 0.8075 + (TOP - 0.8075) * t) for k in range(seg)])
    return ring_mesh("Collar", rings)


def yoke(cols, neck, trees):
    """The first YOKE rows of the capelet, from the neck over the shoulder to the rest of it; the rows they run
    into are evened out round the figure first (where a column's ray met the arm instead of the shoulder its
    radius jumped, and the shoulder line had notches). cols: the capelet's columns, changed in place."""
    import numpy as np
    n, m = len(cols), YOKE + 6
    P = np.array([[tuple(p) for p in col[:m]] for col in cols])               # columns, rows, xyz
    ang = np.unwrap(np.arctan2(P[..., 0] - AXIS[0], -(P[..., 1] - AXIS[1])), axis=0)
    rad = np.hypot(P[..., 0] - AXIS[0], P[..., 1] - AXIS[1])

    def widest(a, w):
        return np.max([np.take(a, np.clip(np.arange(n) + k, 0, n - 1), axis=0) for k in range(-w, w + 1)], axis=0)

    def blur(a, s):
        k = np.exp(-(np.arange(-3 * s, 3 * s + 1) / s) ** 2 / 2)
        k /= k.sum()
        ends = lambda c: np.concatenate([2 * c[0] - c[3 * s:0:-1], c, 2 * c[-1] - c[-2:-3 * s - 2:-1]])
        return np.apply_along_axis(lambda c: np.convolve(ends(c), k, "valid"), 0, a)
    even = blur(widest(rad, 5), 5)
    front = np.array([smooth((min(a, 2 * math.pi - a) - 0.40) / 0.45) for a in ang[:, YOKE] % (2 * math.pi)])
    even = rad + (even - rad) * front[:, None]                  # (not at the front edges: the opening keeps its V)
    for j in range(YOKE, m):
        keep = smooth((j - YOKE) / (m - YOKE))
        rad[:, j] += (even[:, j] - rad[:, j]) * (1 - keep)
    r1, z1 = rad[:, YOKE], P[:, YOKE, 2]
    r0 = blur(np.array([neck(a) for a in ang[:, YOKE]]), 3) + 0.0045
    rc, zc = r0 + (r1 - r0) * 0.58, YOKE_TOP - 0.0035
    lift = np.zeros((n, YOKE))
    for j in range(YOKE):
        t = j / YOKE
        rad[:, j] = (1 - t) ** 2 * r0 + 2 * t * (1 - t) * rc + t * t * r1
        P[:, j, 2] = (1 - t) ** 2 * YOKE_TOP + 2 * t * (1 - t) * zc + t * t * z1
        ang[:, j] = ang[:, YOKE]
        for k in range(n):
            p = at(ang[k, j], rad[k, j], 0.9)
            for tr in trees:
                hit = tr.ray_cast(p, Vector((0, 0, -1)), 0.12)
                if hit[0] is not None and hit[0].z < 0.83:
                    lift[k, j] = max(lift[k, j], hit[0].z + 0.0030 - P[k, j, 2])
    P[:, :YOKE, 2] += blur(widest(lift, 6), 5)
    for k in range(n):
        for j in range(m):
            cols[k][j] = at(ang[k, j], rad[k, j], P[k, j, 2])


def drop(d):
    for (x0, y0), (x1, y1) in zip(DROP, DROP[1:]):
        if d <= x1:
            return y0 + (y1 - y0) * smooth((d - x0) / (x1 - x0))
    return DROP[-1][1]


def wings(cape, cape_cols, cape_open, neck, mesh_from):
    """The turned-down collar: folded at the stand's top, lying on the capelet, two points in front."""
    import numpy as np
    co = [v.co for v in cape.data.vertices]
    prof = []                                                    # the capelet's own columns as (r, z)
    for k in range(cape_cols):
        prof.append([(math.hypot(co[j * cape_cols + k].x - AXIS[0], co[j * cape_cols + k].y - AXIS[1]), co[j * cape_cols + k].z) for j in range(16)])

    def under(a):
        x = (a - cape_open) / (2 * math.pi - 2 * cape_open) * (cape_cols - 1)
        x = max(0.0, min(cape_cols - 1.0001, x))
        k = int(x)
        return [(p[0] + (q[0] - p[0]) * (x - k), p[1] + (q[1] - p[1]) * (x - k)) for p, q in zip(prof[k], prof[k + 1])]

    def path(a, lift):
        """From the fold down over the capelet, `lift` above it."""
        r, base = neck(a), under(a)
        pts = [(r + 0.0024, TOP - 0.0006), (r + 0.0032, TOP + 0.0007), (r + 0.0044, TOP + 0.0006)]
        for i, (x, z) in enumerate(base):
            (x0, z0), (x1, z1) = base[max(0, i - 1)], base[min(len(base) - 1, i + 1)]
            ln = math.hypot(x1 - x0, z1 - z0)
            p = (x - (z1 - z0) / ln * lift, z + (x1 - x0) / ln * lift)
            if p[0] > pts[-1][0] + 0.0004 and p[1] < pts[-1][1]:
                pts.append(p)
        return pts

    def along(pts, s):
        for p, q in zip(pts, pts[1:]):
            ln = math.hypot(q[0] - p[0], q[1] - p[1])
            if s <= ln:
                return p[0] + (q[0] - p[0]) * s / ln, p[1] + (q[1] - p[1]) * s / ln
            s -= ln
        return pts[-1]
    grid, size = [], []
    for c in range(COLS):
        a = OPEN + (2 * math.pi - 2 * OPEN) * c / (COLS - 1)
        side = 1 if a < math.pi else -1
        d = min(a, 2 * math.pi - a)
        L = drop(d)
        col = []
        for i in range(ROWS):
            t = i / (ROWS - 1)
            b = a + side * SPREAD * t * math.exp(-(d / 0.55) ** 2)
            col.append((b, *along(path(b, LIFT + 0.0006 * t), L * t)))
        grid.append(col)
        size.append(L)
    # even out the profile round the neck (a point more or less in one column's path made a step in the trim)
    prof3 = np.array(grid)                                       # columns, rows, (angle, r, z)
    k = np.exp(-(np.arange(-9, 10) / 3.0) ** 2 / 2)
    k /= k.sum()
    even = np.apply_along_axis(lambda c: np.convolve(np.concatenate([2 * c[0] - c[9:0:-1], c, 2 * c[-1] - c[-2:-11:-1]]), k, "valid"), 0, prof3[..., 1:])
    d = np.minimum(prof3[:, 0, 0], 2 * math.pi - prof3[:, 0, 0])
    w = np.array([smooth((x - 0.30) / 0.30) for x in d])[:, None, None]             # (not at the two points in front)
    prof3[..., 1:] += (even - prof3[..., 1:]) * w
    grid = [[at(*p) for p in col] for col in prof3]

    def inner(c, i):                                             # the edge turned under, down to the capelet
        a = math.atan2(grid[c][i].x - AXIS[0], -(grid[c][i].y - AXIS[1])) % (2 * math.pi)
        r, z = along(path(a, 0.0005), size[c] * i / (ROWS - 1))
        return at(a, r, z)
    cols = [[inner(0, i) for i in range(ROWS)]] + grid + [[inner(COLS - 1, i) for i in range(ROWS)]]
    index = [0] + list(range(COLS)) + [COLS - 1]
    cols = [col + [inner(c, ROWS - 1)] for c, col in zip(index, cols)]
    n = ROWS + 1
    verts = [p for col in cols for p in col]
    faces = [(c * n + i, (c + 1) * n + i, (c + 1) * n + i + 1, c * n + i + 1) for c in range(len(cols) - 1) for i in range(n - 1)]
    ob = mesh_from("Collar wings", verts, faces)
    me = ob.data
    if sum(p.normal.z * p.area for p in me.polygons) < 0:
        me.flip_normals()
    uv = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li in poly.loop_indices:
            c, i = divmod(me.loops[li].vertex_index, n)
            uv.data[li].uv = (0.002 + 0.996 * index[c] / (COLS - 1), 0.004 + 0.992 * (1 - min(1.0, i / (ROWS - 1))))
    return ob, (grid, size)


def trim_image(shape, navy, silver):
    """The collar's cloth: white with a navy and a fine silver line, both at a true distance from its edge."""
    import numpy as np
    grid, size = shape
    W, H = 2048, 128
    G = np.array([[tuple(p) for p in col] for col in grid])                   # cols, rows, xyz
    step = np.linalg.norm(np.diff(G, axis=0), axis=2)
    run = np.vstack([np.zeros((1, ROWS)), np.cumsum(step, axis=0)])
    front = np.minimum(run, run[-1] - run)
    c = np.clip(((np.arange(W) + 0.5) / W - 0.002) / 0.996, 0, 1) * (COLS - 1)
    t = np.clip(1 - ((np.arange(H) + 0.5) / H - 0.004) / 0.992, 0, 1) * (ROWS - 1)
    c0, t0 = np.minimum(c.astype(int), COLS - 2), np.minimum(t.astype(int), ROWS - 2)
    fc, ft = (c - c0)[None, :], (t - t0)[:, None]
    F = front.T
    D1 = (F[t0][:, c0] * (1 - fc) + F[t0][:, c0 + 1] * fc) * (1 - ft) + (F[t0 + 1][:, c0] * (1 - fc) + F[t0 + 1][:, c0 + 1] * fc) * ft
    L = np.interp(c, np.arange(COLS), size)[None, :]
    D = np.minimum(D1, L * (1 - t[:, None] / (ROWS - 1)))
    img = np.ones((H, W, 3))
    for (a, b), hexc in ((NAVY_LINE, navy), (SILVER_LINE, silver)):
        m = np.clip((D - a) / 0.0002 + 0.5, 0, 1) * np.clip((b - D) / 0.0002 + 0.5, 0, 1)
        img += (np.array([int(hexc[k:k + 2], 16) / 255 for k in (1, 3, 5)]) - img) * m[..., None]
    a = np.ones((H, W, 4), np.float32)
    a[..., :3] = img
    im = bpy.data.images.new("Collar trim", W, H, alpha=False)
    im.pixels.foreach_set(a.ravel())
    im.pack()
    return im


def ride(ob, cape):
    """The turned-down collar moves with the cloth under it; at the fold, with the stand."""
    kd = KDTree(len(cape.data.vertices))
    for v in cape.data.vertices:
        kd.insert(v.co, v.index)
    kd.balance()
    names = {g.index: g.name for g in cape.vertex_groups}
    own = {g.index: g.name for g in ob.vertex_groups}
    for i, v in enumerate(ob.data.vertices):
        t = smooth((i % (ROWS + 1)) / (ROWS - 1) / 0.45)
        want = {own[g.group]: g.weight * (1 - t) for g in v.groups}
        near = kd.find_n(v.co, 4)
        reach = sum(1 / (d + 1e-4) for _, _, d in near)
        for _, j, d in near:
            for g in cape.data.vertices[j].groups:
                want[names[g.group]] = want.get(names[g.group], 0) + g.weight * t / (d + 1e-4) / reach
        for n, w in want.items():
            if w > 1e-4 or n in own.values():
                (ob.vertex_groups.get(n) or ob.vertex_groups.new(name=n)).add([v.index], w, "REPLACE")
