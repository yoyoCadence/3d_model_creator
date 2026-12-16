"""Align an image-to-3D mesh to the turnaround and colour it by multi-view projection.

Usage: [PROJ_POWER=4 PROJ_GRAZE=0.25 PROJ_ERODE=2] python project.py mesh.glb turnaround.png out_dir [views]
  views: comma list of front,side,back used for colouring (default all three).
Outputs: out_dir/aligned.ply (vertex colours), out_dir/align.json
"""
import json
import sys
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image
from scipy import ndimage as ndi
import scipy.sparse as sp

mesh_path, ref_path, out = sys.argv[1], sys.argv[2], Path(sys.argv[3])
use = (sys.argv[4] if len(sys.argv) > 4 else 'front,side,back').split(',')
import os
POWER = float(os.environ.get('PROJ_POWER', 2))    # facing**POWER view weight
GRAZE = float(os.environ.get('PROJ_GRAZE', 0))    # ignore views with facing below this
ERODE = int(os.environ.get('PROJ_ERODE', 0))      # erode reference masks (px) before sampling
out.mkdir(parents=True, exist_ok=True)

# ---------- reference views: per-view image crop, silhouette, scale ----------
ref = np.asarray(Image.open(ref_path).convert('RGB')).astype(np.float32) / 255
H = ref.shape[0]
rowbg = np.median(ref[:, :20], 1)
fg = np.abs(ref - rowbg[:, None, :]).sum(2) > 36 / 255
fg = ndi.binary_opening(fg, iterations=1)
lab, n = ndi.label(fg)
sizes = ndi.sum(fg, lab, range(1, n + 1))
fg = np.isin(lab, 1 + np.where(sizes > 2000)[0])
holes, nh = ndi.label(~fg)
hs = ndi.sum(np.ones_like(fg), holes, range(1, nh + 1))
fg |= np.isin(holes, 1 + np.where(hs < 300)[0])
SEG = {'front': (60, 640), 'side': (740, 1180), 'back': (1290, 1860)}
views = {}
for k, (x0, x1) in SEG.items():
    m = np.zeros_like(fg)
    m[:, x0:x1] = fg[:, x0:x1]
    ys, xs = np.nonzero(m)
    top, bot = ys.min(), ys.max()
    # horizontal anchor: centre of the boots (rows 90..30 px above the sole), as in the v30 audit
    by, bx = np.nonzero(m[bot - 90:bot - 30])
    views[k] = dict(mask=m, top=top, bot=bot, cx=(bx.min() + bx.max()) / 2)

# ---------- mesh: find up axis and facing by silhouette agreement ----------
mesh = trimesh.load(mesh_path, force='mesh')
V = mesh.vertices.copy()
ext = V.max(0) - V.min(0)
up = int(np.argmax(ext))


def rot_to_yup(V, up):
    if up == 1:
        return V
    if up == 2:
        return V[:, [0, 2, 1]] * [1, 1, -1]
    return V[:, [1, 0, 2]] * [-1, 1, 1]


V = rot_to_yup(V, up)


def ortho(V, yaw):
    """Camera looks along -Z after rotating the model by yaw (degrees) about +Y. Returns x(right), y(up), depth(toward camera)."""
    a = np.radians(yaw)
    x = V[:, 0] * np.cos(a) + V[:, 2] * np.sin(a)
    z = -V[:, 0] * np.sin(a) + V[:, 2] * np.cos(a)
    return x, V[:, 1], z


def to_pixels(x, y, view, ymin, ymax):
    s = (view['bot'] - view['top']) / (ymax - ymin)
    py = view['bot'] - (y - ymin) * s
    return x * s, py, s


def silhouette(V, F, yaw, view):
    x, y, z = ortho(V, yaw)
    ymin, ymax = y.min(), y.max()
    px, py, s = to_pixels(x, y, view, ymin, ymax)
    # feet centre for horizontal registration
    feet = (py > view['bot'] - 90) & (py < view['bot'] - 30)
    px = px - (px[feet].min() + px[feet].max()) / 2 + view['cx']
    img = Image.new('L', (ref.shape[1], H), 0)
    from PIL import ImageDraw
    d = ImageDraw.Draw(img)
    tri = np.stack([px, py], 1)[F]
    for t in tri:
        d.polygon([tuple(p) for p in t], fill=255)
    return np.asarray(img) > 0, px, py, z


F = mesh.faces
# subsample faces for the orientation search (speed)
Fs = F[np.random.default_rng(0).choice(len(F), min(len(F), 60000), replace=False)]
best = None
for flip in (1, -1):
  for mirror in (1, -1):
    Vt = V * [flip * mirror, 1, flip]  # 180 deg turn, optional left-right mirror
    for base in (0, 90, 180, 270):
        score = 0
        for k, off in (('front', 0), ('side', -90), ('back', 180)):  # camera dir (-sin a, 0, cos a): side camera at +x sees the left side
            sil, *_ = silhouette(Vt, Fs, base + off, views[k])
            m = views[k]['mask']
            score += (sil & m).sum() / (sil | m).sum()
        if best is None or score > best[0]:
            best = (score, flip, base, mirror)
    if True:
        pass
print('orientation search', best)
_, flip, base, mirror = best
V = V * [flip * mirror, 1, flip]
if mirror < 0:
    mesh.faces = mesh.faces[:, ::-1]  # keep outward winding after mirroring
    F = mesh.faces
mesh.vertices = V
YAW = {'front': base, 'side': base - 90, 'back': base + 180}
print('yaws', YAW)

# ---------- full-resolution silhouettes and IoU ----------
report = {}
proj = {}
for k in ('front', 'side', 'back'):
    sil, px, py, z = silhouette(V, F, YAW[k], views[k])
    m = views[k]['mask']
    report[k] = round(float((sil & m).sum() / (sil | m).sum()), 4)
    proj[k] = (px, py, z, sil)
print('silhouette IoU', report)

# ---------- visibility by z-buffer splatting (2x supersampled) ----------
N = mesh.vertex_normals
colors = np.zeros((len(V), 3))
weight = np.zeros(len(V))
for k in use:
    px, py, z, _ = proj[k]
    ss = 2
    W2, H2 = ref.shape[1] * ss, H * ss
    ix = np.clip((px * ss).astype(int), 0, W2 - 1)
    iy = np.clip((py * ss).astype(int), 0, H2 - 1)
    zbuf = np.full((H2, W2), -np.inf)
    np.maximum.at(zbuf, (iy, ix), z)
    zbuf = ndi.maximum_filter(zbuf, size=5)
    span = V[:, 1].max() - V[:, 1].min()
    vis = z >= zbuf[iy, ix] - 0.006 * span
    a = np.radians(YAW[k])
    view_dir = np.array([-np.sin(a), 0, np.cos(a)])  # direction towards camera in model space
    facing = N @ view_dir
    # sharp view preference: grazing samples carry background-blended, stretched pixels
    w = np.where(vis & (facing > GRAZE), np.clip(facing, 0, 1) ** POWER, 0)
    # inside the (eroded) reference silhouette only: anti-aliased rims mix in the grey background
    ixr = np.clip(px.astype(int), 0, ref.shape[1] - 1)
    iyr = np.clip(py.astype(int), 0, H - 1)
    inside = ndi.binary_erosion(views[k]['mask'], iterations=ERODE)[iyr, ixr] if ERODE else views[k]['mask'][iyr, ixr]
    w = w * inside
    # bilinear sample
    x0 = np.clip(np.floor(px).astype(int), 0, ref.shape[1] - 2)
    y0 = np.clip(np.floor(py).astype(int), 0, H - 2)
    fx, fy = (px - x0)[:, None], (py - y0)[:, None]
    c = (ref[y0, x0] * (1 - fx) * (1 - fy) + ref[y0, x0 + 1] * fx * (1 - fy)
         + ref[y0 + 1, x0] * (1 - fx) * fy + ref[y0 + 1, x0 + 1] * fx * fy)
    colors += c * w[:, None]
    weight += w
known = weight > 1e-4
col = np.where(known[:, None], colors / np.maximum(weight, 1e-9)[:, None], 0)
# diffuse into unseen vertices along mesh edges
e = mesh.edges_unique
A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(V), len(V))).tocsr()
k_ = known.astype(float)
acc = col * k_[:, None]
for _ in range(200):
    an = A @ acc
    kn = A @ k_
    fill = (~known) & (kn > 0)
    acc[fill] = an[fill] / kn[fill, None]
    k_[fill] = 1
    known = known | fill
    if fill.sum() == 0:
        break
print('vertices coloured directly %.3f, filled %.3f' % ((weight > 1e-4).mean(), known.mean()))
mesh.visual = trimesh.visual.ColorVisuals(mesh, vertex_colors=(np.clip(acc, 0, 1) * 255).astype(np.uint8))
mesh.export(out / 'aligned.ply')
json.dump(dict(yaw=YAW, silhouetteIoU=report, used=use, flip=flip, mirror=mirror, up=up, base=base), open(out / 'align.json', 'w'), indent=1)
