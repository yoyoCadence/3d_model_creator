"""Turnaround views shared by reproject.py and bake.py: masks, registration, depth buffers, sampling.

Model frame: the to_glb.py output (feet y=0, height 1, facing +Z). Camera yaw follows three.js: the camera sits at
(sin a, 0, cos a); the turnaround side view is yaw 90 as in the v30 audit.

A22: load(mirror=...) adds a virtual view 'mside' at yaw -90 (the character's right, which the turnaround never shows):
the side segment flipped left-right and appended to the right of the canvas. The costume is close to mirror-symmetric,
the twin tails are not (A11), so mirror= takes a mask (mirrormask.py) of side-view pixels that mside must not sample.
"""
import functools
import os

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

SEG = {'front': (60, 640), 'side': (740, 1180), 'back': (1290, 1860)}
YAW = dict(front=0, side=90, back=180, mside=-90)
ORDER = ('front', 'side', 'back', 'mside')


def load(path, bg_tol=60, bg_chroma=12, erode=2, exclude=None, mirror=None, mirror_gain=1.0):
    """Reference image (float RGB 0..1) and per-view registration + sampling masks.

    A pixel is background when it is close to the row background in brightness AND hue. Pale skin is as close to
    the grey backdrop in plain RGB distance (41-66) as noise, but it is warm (R-B ~ +35 vs -5). The mask is not
    hole-filled, so gaps between hair strands stay background.
    exclude: optional mask image (non-zero = never sample, e.g. handmask.py's hand pixels); like the background it
    is taken out before the erosion, so its edge is guarded too. Registration is unchanged.
    mirror: None (no 'mside' view, canvas as loaded), True, or a mask image in canvas coordinates whose side-segment
    pixels (non-zero) the mirrored view does not sample (the twin tails); the returned canvas is then wider.
    mirror_gain scales the mside weights (gather; A22 keeps 1, as the real side view).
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
    seg = dict(SEG)
    if mirror is not None:
        x0, x1 = SEG['side']
        W = ref.shape[1]
        flip = lambda a: np.concatenate([a, a[:, x0:x1][:, ::-1]], 1)
        mstrict = strict.copy()
        if mirror is not True:
            mstrict &= ~(np.asarray(Image.open(mirror).convert('L')) > 127)
        ref, fg = flip(ref), flip(fg)
        strict = np.concatenate([strict, mstrict[:, x0:x1][:, ::-1]], 1)
        seg['mside'] = (W, W + x1 - x0)
    views = {}
    for k, (x0, x1) in seg.items():
        m = np.zeros_like(fg)
        m[:, x0:x1] = fg[:, x0:x1]
        ys, xs = np.nonzero(m)
        top, bot = ys.min(), ys.max()
        by, bx = np.nonzero(m[bot - 90:bot - 30])
        sm = np.zeros_like(fg)
        sm[:, x0:x1] = strict[:, x0:x1]
        views[k] = dict(top=top, bot=bot, cx=(bx.min() + bx.max()) / 2, sample=ndi.binary_erosion(sm, iterations=erode))
    if mirror is not None:
        views['mside']['gain'] = mirror_gain
    return ref, views


def edges(views):
    """The views for coordinates that count from the edge of the picture. load() registers by pixel numbers, so in to_px
    and bilinear pixel i has its middle at i; in a crop, a zoom with a grid or an outline between two pixels it is at
    i + 0.5. Use the views as loaded for feet_x, zbuffer and gather."""
    return {k: dict(v, **{q: v[q] + 0.5 for q in ('top', 'bot', 'cx')}) for k, v in views.items()}


def placed(views):
    """A77: edges(views) with cx = the column where the origin of the model is (to_px: cx - feet_x), for comparing a whole picture of
    the model with the drawing. In the side view that is 1.8 px beside the middle of the boots."""
    return {k: dict(v, cx=v['cx'] - feet_x(views, k, np.zeros((1, 3))) * (v['bot'] - v['top'])) for k, v in edges(views).items()}


def project(P, k):
    """x (image right), y (up), depth (larger = nearer) for view k."""
    a = np.radians(YAW[k])
    right = np.array([np.cos(a), 0, -np.sin(a)])
    toward = np.array([np.sin(a), 0, np.cos(a)])
    return P @ right, P[:, 1], P @ toward


def toward(k):
    a = np.radians(YAW[k])
    return np.array([np.sin(a), 0, np.cos(a)])


@functools.lru_cache
def _feet(path):
    import trimesh
    return np.array(trimesh.load(path, force='mesh', process=False).vertices)


def feet_x(views, k, P):
    """Horizontal registration: centre of the feet (rows 30..90 px above the sole) goes on the boots centre.

    A36: with the environment variable REFVIEWS_FEET (a mesh in the model frame, the fitted mesh before decimation) the
    feet of that mesh count, not those of P. The extent of a decimated foot depends on one vertex: a change to the arms
    moved it by 0.6 px, and every part that is placed by the drawing moved with it.
    """
    if os.environ.get('REFVIEWS_FEET'):
        P = _feet(os.environ['REFVIEWS_FEET'])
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
    """Weighted sum of reference colours over the views in `views` (front/side/back/mside) for points P with normals N.

    A point takes a colour from a view when it is not behind the occluders' depth buffer (minus tol), faces the
    camera more than `graze` (weight facing**power) and lands on a non-background, eroded reference pixel.
    reg_points: vertices used for the horizontal feet registration. Returns (colour sum, weight sum).
    """
    H, W = ref.shape[:2]
    colors = np.zeros((len(P), 3))
    weight = np.zeros(len(P))
    for k in [k for k in ORDER if k in views]:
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
        if 'gain' in views[k]:
            w = w * views[k]['gain']
        colors += bilinear(ref, px, py) * w[:, None]
        weight += w
        if report is not None:
            report[k] = int((w > 0).sum())
    return colors, weight
