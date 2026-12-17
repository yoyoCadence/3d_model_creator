"""Turnaround views shared by reproject.py and bake.py: masks, registration, depth buffers, sampling.

Model frame: the to_glb.py output (feet y=0, height 1, facing +Z). Camera yaw follows three.js: the camera sits at
(sin a, 0, cos a); the turnaround side view is yaw 90 as in the v30 audit.
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

SEG = {'front': (60, 640), 'side': (740, 1180), 'back': (1290, 1860)}
YAW = dict(front=0, side=90, back=180)


def load(path, bg_tol=60, bg_chroma=12, erode=2, exclude=None):
    """Reference image (float RGB 0..1) and per-view registration + sampling masks.

    A pixel is background when it is close to the row background in brightness AND hue. Pale skin is as close to
    the grey backdrop in plain RGB distance (41-66) as noise, but it is warm (R-B ~ +35 vs -5). The mask is not
    hole-filled, so gaps between hair strands stay background.
    exclude: optional mask image (non-zero = never sample, e.g. handmask.py's hand pixels); like the background it
    is taken out before the erosion, so its edge is guarded too. Registration is unchanged.
    """
    ref = np.asarray(Image.open(path).convert('RGB')).astype(np.float32) / 255
    rowbg = np.median(ref[:, :20], 1)
    dist = np.abs(ref - rowbg[:, None, :]).sum(2) * 255
    fg = ndi.binary_opening(dist > 36, iterations=1)
    lab, n = ndi.label(fg)
    fg = np.isin(lab, 1 + np.where(ndi.sum(fg, lab, range(1, n + 1)) > 2000)[0])
    rb = (ref[..., 0] - ref[..., 2]) * 255 - (rowbg[:, 0] - rowbg[:, 2])[:, None] * 255
    bglike = (dist < bg_tol) & (np.abs(rb) < bg_chroma)
    strict = fg & ~bglike
    if exclude is not None:
        strict &= ~(np.asarray(Image.open(exclude).convert('L')) > 127)
    views = {}
    for k, (x0, x1) in SEG.items():
        m = np.zeros_like(fg)
        m[:, x0:x1] = fg[:, x0:x1]
        ys, xs = np.nonzero(m)
        top, bot = ys.min(), ys.max()
        by, bx = np.nonzero(m[bot - 90:bot - 30])
        sm = np.zeros_like(fg)
        sm[:, x0:x1] = strict[:, x0:x1]
        views[k] = dict(top=top, bot=bot, cx=(bx.min() + bx.max()) / 2, sample=ndi.binary_erosion(sm, iterations=erode))
    return ref, views


def project(P, k):
    """x (image right), y (up), depth (larger = nearer) for view k."""
    a = np.radians(YAW[k])
    right = np.array([np.cos(a), 0, -np.sin(a)])
    toward = np.array([np.sin(a), 0, np.cos(a)])
    return P @ right, P[:, 1], P @ toward


def toward(k):
    a = np.radians(YAW[k])
    return np.array([np.sin(a), 0, np.cos(a)])


def feet_x(views, k, P):
    """Horizontal registration: centre of the feet (rows 30..90 px above the sole) goes on the boots centre."""
    v = views[k]
    x, y, _ = project(P, k)
    py = v['bot'] - y * (v['bot'] - v['top'])
    feet = (py > v['bot'] - 90) & (py < v['bot'] - 30)
    return (x[feet].min() + x[feet].max()) / 2


def to_px(views, k, P, fx):
    """Pixel coordinates and depth of points P in view k (fx from feet_x)."""
    v = views[k]
    s = v['bot'] - v['top']
    x, y, z = project(P, k)
    return (x - fx) * s + v['cx'], v['bot'] - y * s, z


def zbuffer(views, k, fx, meshes, shape, ss=2):
    """Painter's z-buffer (far to near, per triangle) of the meshes on an ss-times supersampled canvas."""
    img = Image.new('F', (shape[1] * ss, shape[0] * ss), -1e9)
    dr = ImageDraw.Draw(img)
    T, Z = [], []
    for mesh in meshes:
        px, py, z = to_px(views, k, mesh.vertices, fx)
        T.append(np.stack([px * ss, py * ss], -1)[mesh.faces])
        Z.append(z[mesh.faces].max(1))
    T, Z = np.concatenate(T), np.concatenate(Z)
    for i in np.argsort(Z):
        dr.polygon([tuple(p) for p in T[i]], fill=float(Z[i]))
    return np.asarray(img)


def bilinear(ref, px, py):
    H, W = ref.shape[:2]
    x0 = np.clip(np.floor(px).astype(int), 0, W - 2)
    y0 = np.clip(np.floor(py).astype(int), 0, H - 2)
    fx, fy = (px - x0)[:, None], (py - y0)[:, None]
    return (ref[y0, x0] * (1 - fx) * (1 - fy) + ref[y0, x0 + 1] * fx * (1 - fy)
            + ref[y0 + 1, x0] * (1 - fx) * fy + ref[y0 + 1, x0 + 1] * fx * fy)


def gather(ref, views, P, N, occluders, reg_points, power=4, graze=0.25, ss=2, tol=0.004, report=None):
    """Weighted sum of reference colours over the views in `views` (front/side/back) for points P with normals N.

    A point takes a colour from a view when it is not behind the occluders' depth buffer (minus tol), faces the
    camera more than `graze` (weight facing**power) and lands on a non-background, eroded reference pixel.
    reg_points: vertices used for the horizontal feet registration. Returns (colour sum, weight sum).
    """
    H, W = ref.shape[:2]
    colors = np.zeros((len(P), 3))
    weight = np.zeros(len(P))
    for k in [k for k in ('front', 'side', 'back') if k in views]:
        fx = feet_x(views, k, reg_points)
        px, py, z = to_px(views, k, P, fx)
        zb = zbuffer(views, k, fx, occluders, (H, W), ss)
        ix = np.clip((px * ss).astype(int), 0, zb.shape[1] - 1)
        iy = np.clip((py * ss).astype(int), 0, zb.shape[0] - 1)
        near = ndi.minimum_filter(zb, size=3)  # tolerate rasterisation gaps at the point itself
        vis = z >= near[iy, ix] - tol
        facing = N @ toward(k)
        w = np.where(vis & (facing > graze), np.clip(facing, 0, 1) ** power, 0)
        w *= views[k]['sample'][np.clip(py.astype(int), 0, H - 1), np.clip(px.astype(int), 0, W - 1)]
        colors += bilinear(ref, px, py) * w[:, None]
        weight += w
        if report is not None:
            report[k] = int((w > 0).sum())
    return colors, weight
