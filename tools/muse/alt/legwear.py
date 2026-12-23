"""A81: stocking tops and boots without projected pictures: lace, laces, eyelets, facing and ruffle are drawn anew.

Usage: python legwear.py turnaround.png in.glb out.glb [--spec legwear.json] [--sheet out.png]
The pictures on the legs (A40) and the boots (A41) were the last ones taken from the drawing pixel by pixel. From the
front they look right; from 45 degrees the lace is a smudge, the boot laces are jagged paint and grey blots lie beside
them, where the front view meets the side view.
- lace: nine scallops round the leg at the drawn places, each with a net, a rim of holes and a flower;
- stocking and band: the soft light and dark of before without its vertical smears, a back seam, a fine knit;
- boot: tongue, facing, piping, seams and eyelets are painted by their distance on the surface; the two laces are cords
  of their own that cross over and under; the leather outside the facing keeps its picture (it came from one view);
- the ruffle gets pleats that are deep enough to be seen, light and dark follow the pleats.
Everything is worked out for the right leg in pixels of the drawing and mirrored for the left one.
"""
import argparse
import io
import json
import os

import numpy as np
import trimesh
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline, LinearNDInterpolator, PchipInterpolator
from scipy.spatial import cKDTree
from skimage.color import rgb2lab

import refviews
from glbedit import Glb

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=os.path.join(HERE, 'legwear.json'))
ap.add_argument('--sheet', default=None, help='also write the two textures here')
ap.add_argument('--dx', type=float, default=-0.0028)
ap.add_argument('--dz', type=float, default=-0.044)
ap.add_argument('--quality', type=int, default=93)
args = ap.parse_args()
spec = json.load(open(args.spec))
g = Glb(args.src)
names = [g.d['nodes'][j]['name'] for j in g.d['skins'][0]['joints']]
_, loaded = refviews.load(args.ref)
views = refviews.edges(loaded)
fv, sv = views['front'], views['side']
S = fv['bot'] - fv['top']
fx = {k: refviews.feet_x(loaded, k, np.zeros((1, 3))) for k in ('front', 'side')}
off = np.array([args.dx, 0, args.dz])
UW = 640


def to_px(P, left, mirror):
    """vertices -> (column in the front view, row, column in the side view) of the right leg"""
    P = P + off
    f = (P[:, 0] - fx['front']) * S + fv['cx']
    return np.c_[mirror - f if left else f, fv['bot'] - P[:, 1] * S, (-P[:, 2] - fx['side']) * S + sv['cx']]


def to_model(X, left, mirror):
    f = mirror - X[:, 0] if left else X[:, 0]
    return np.c_[(f - fv['cx']) / S + fx['front'], (fv['bot'] - X[:, 1]) / S, -((X[:, 2] - sv['cx']) / S + fx['side'])] - off


def step(x, soft=0.12):
    """1 where x is well below 0, 0 where it is well above, soft in between"""
    return np.clip(0.5 - x / (2 * soft), 0, 1)


def mix(a, b, w):
    return a + (np.asarray(b) - a) * w[..., None]


def table(rows, at):
    o = np.array(rows, float)
    return PchipInterpolator(o[:, 0], o[:, 1:], extrapolate=True)(np.clip(at, o[0, 0], o[-1, 0]))


class Part:
    """one mesh with its texture: pieces, read by the place of their picture"""

    def __init__(self, name):
        self.name = name
        self.prim = g.mesh(name)['primitives'][0]
        self.A = {k: np.array(g.view(i)) for k, i in self.prim['attributes'].items()}
        self.F = np.array(g.view(self.prim['indices'])).reshape(-1, 3).astype(np.int64)
        self.piece = g.pieces(name)
        tex = g.d['materials'][self.prim['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
        self.image = g.d['images'][g.d['textures'][tex]['source']]
        bv = g.d['bufferViews'][self.image['bufferView']]
        im = Image.open(io.BytesIO(bytes(g.buf[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]))).convert('RGB')
        self.T = np.asarray(im).astype(float) / 255
        self.size = np.array(im.size)
        self.uv = self.A['TEXCOORD_0'] * self.size
        self.gone = np.zeros(len(self.uv), bool)
        self.more = []

    def find(self, x0, y0, x1, y1):
        """the vertices of the pieces whose picture lies in this box, piece by piece"""
        o = []
        for i in range(self.piece.max() + 1):
            m = self.piece == i
            lo, hi = self.uv[m].min(0), self.uv[m].max(0)
            if lo[0] >= x0 and lo[1] >= y0 and hi[0] <= x1 and hi[1] <= y1:
                o.append(np.nonzero(m)[0])
        return o

    def add(self, P, F, uv, J, W):
        N = np.array(trimesh.Trimesh(P, F, process=False).vertex_normals)
        self.more.append((dict(POSITION=P, NORMAL=N, TEXCOORD_0=uv / self.size, JOINTS_0=J, WEIGHTS_0=W), F))

    def close(self):
        n = len(self.gone)
        add, faces = {k: [] for k in self.A}, []
        for a, f in self.more:
            faces.append(f + n)
            n += len(a['POSITION'])
            for k in add:
                add[k].append(a[k])
        g.grow(self.name, self.gone, {k: np.concatenate(v) for k, v in add.items()}, np.concatenate(faces))
        b = io.BytesIO()
        im = Image.fromarray((np.clip(self.T, 0, 1) * 255).round().astype(np.uint8))
        im.save(b, 'JPEG', quality=args.quality, subsampling=0)
        g.buf.extend(bytes(-len(g.buf) % 4))
        g.d['bufferViews'].append(dict(buffer=0, byteOffset=len(g.buf), byteLength=len(b.getvalue())))
        g.buf.extend(b.getvalue())
        self.image['bufferView'] = len(g.d['bufferViews']) - 1
        return im


def grid(cols, rows):
    """two triangles per cell of rows x cols points"""
    i = (np.arange(rows - 1)[:, None] * cols + np.arange(cols - 1)).ravel()
    return np.r_[np.c_[i, i + cols, i + 1], np.c_[i + 1, i + cols, i + cols + 1]]


def outward(P, F, middle):
    """faces turned so that they look away from the axis of the leg"""
    e = P[F]
    n = np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0])
    away = e.mean(1) - middle
    away[:, 1] = 0
    return F if (n * away).sum() > 0 else F[:, ::-1]


# --- stockings ----------------------------------------------------------------------------------------------------------
legs = Part('A40 legs')
MIRROR = 699.8
c = spec['lace']
ink, skin = np.array([0.125, 0.10, 0.108]), np.array([0.515, 0.405, 0.38])
lace_px = 171.5  # px round the leg
LW, LH, LX, LY = 1288, 84, 4, 520  # the two old pictures side by side become one for both legs
u = (np.arange(LW) + 0.5) / LW * UW
cells = np.array(c['cells'], float)
U = np.where(u > cells[-1, 1], u - UW, u)
k = np.searchsorted(cells[:, 1], U)
lo, hi, peak, flower = cells[k].T
s = (U - (lo + hi) / 2) / ((hi - lo) / 2)
half = (hi - lo) / 2 / UW * lace_px


def lace_top(u):
    """row of the upper edge: a flat arch per cell with five small lobes"""
    u = np.where(u > cells[-1, 1], u - UW, u)
    q = cells[np.clip(np.searchsorted(cells[:, 1], u), 0, len(cells) - 1)]
    s = (u - (q[:, 0] + q[:, 1]) / 2) / ((q[:, 1] - q[:, 0]) / 2)
    arch = np.clip(1 - np.abs(s) ** 2.3, 0, 1) ** 0.75
    return c['cusp'] + (q[:, 2] - c['cusp']) * arch - 0.45 * arch * (np.abs(np.cos(2.5 * np.pi * s)) - 0.6)


top = lace_top(u)
v = (np.arange(LH) + 0.5)[:, None] / LH
d = v * (c['foot'] - top)            # px below the edge
b = c['foot'] - top - d              # px above the band
x = s * half                         # px from the middle of the cell
tall = c['foot'] - top.min()
arch_w, arch_h = np.maximum(half - 0.9, 2), 9.6
inner = (((np.abs(x) / arch_w) ** 3 + (b / arch_h) ** 3) ** (1 / 3) - 1) * np.minimum(arch_w, arch_h)  # < 0: under the inner arch
thread = 0.16 * np.ones((LH, LW))
net = 1.25
for a in (0.5, -0.5):                # the net
    w = ((x * 0.8 + a * 2 * b * 0.8) / net) % 1
    thread = np.maximum(thread, 0.42 * step(np.abs(w - 0.5) * net - 0.16, 0.12))
rim = step(-inner)                   # outside the arch: cloth with holes
hole = np.zeros_like(thread)
for r_, gap_, big in ((1.8, 1.9, 0.62), (3.75, 2.4, 0.88)):
    n = np.maximum(np.round(2 * half / gap_), 1)
    p = 2 * half / n
    w = (x + half) % p - p / 2
    hole = np.maximum(hole, step(np.hypot(w, (d - r_) * 1.0) - big, 0.2) * (inner > big * 0.5))
thread = np.maximum(thread, rim * (1 - 0.86 * hole))
thread = np.maximum(thread, step(np.abs(inner) - 0.5, 0.2))
bead = np.hypot(half - np.abs(x), (b % 2.7) - 1.35) - 0.95   # beads where two cells meet
thread = np.maximum(thread, step(bead, 0.2) * (b < 10))
rows_ = np.where(flower > 0, 5.2, 0.5)
r = np.hypot(x, b - rows_)
t_ = np.arctan2(b - rows_, x)
petal = r - (1.9 + 0.75 * np.abs(np.cos(3 * t_)))
petal = np.where(flower > 0, petal, r - 1.7)
thread = np.maximum(thread, step(petal, 0.2) * (1 - 0.55 * step(np.abs(r - 1.05) - 0.14, 0.14) * (flower > 0)))
for side in (-1, 1):                 # a sprig on either side of the flower
    bx, by = x - side * (0.5 * arch_w), b - 1.6
    leaf = np.hypot(bx * 0.75 + side * by * 0.55, (by * 0.75 - side * bx * 0.55) * 2.2) - 1.35
    thread = np.maximum(thread, 0.85 * step(leaf, 0.2))
thread = np.maximum(thread, step(b - 0.5 - 0.6 * np.abs(np.sin(np.pi * (x + half) / 1.9)), 0.2))
base = skin * (0.93 + 0.12 * v)[..., None]
legs.T[LY:LY + LH, LX:LX + LW] = mix(base, ink, thread)
legs.T[LY:LY + LH, LX - 4:LX], legs.T[LY:LY + LH, LX + LW:LX + LW + 4] = legs.T[LY:LY + LH, LX + LW - 4:LX + LW], legs.T[LY:LY + LH, LX:LX + 4]

for left, X0 in ((True, 0), (False, 648)):
    old, = legs.find(X0, 519, X0 + 648, 604)
    n = len(old) // 6
    G = to_px(legs.A['POSITION'][old], left, MIRROR).reshape(6, n, 3)
    cols = c['columns']
    uc = np.arange(cols + 1) / cols * UW
    at = CubicSpline(np.linspace(0, UW, n), np.concatenate([G[:, :-1], G[:, :1]], 1), axis=1, bc_type='periodic')(uc)
    # rows of the new grid: on the same flared surface, from the new edge down
    vv = np.linspace(0, 1, 7)
    Y = lace_top(uc % UW) + vv[:, None] * (c['foot'] - lace_top(uc % UW))
    X = np.empty((7, cols + 1, 3))
    for i in range(cols + 1):
        X[:, i] = np.c_[np.interp(Y[:, i], at[:, i, 1], at[:, i, 0]), Y[:, i], np.interp(Y[:, i], at[:, i, 1], at[:, i, 2])]
        # above the old edge: go on along the flare
        up = np.maximum(at[0, i, 1] - Y[:, i], 0)[:, None]
        X[:, i] += up * (at[0, i] - at[1, i]) / max(at[1, i, 1] - at[0, i, 1], 1e-6) * [1, 0, 1]
    P = to_model(X.reshape(-1, 3), left, MIRROR)
    f = outward(P, grid(cols + 1, 7), P.mean(0))
    uv = np.c_[np.tile(LX + uc / UW * LW, 7), np.repeat(LY + vv * LH, cols + 1)]
    J = np.zeros((len(P), 4), int)
    J[:, 0] = names.index('thigh.L' if left else 'thigh.R')
    legs.add(P, f, uv, J, np.tile([1.0, 0, 0, 0], (len(P), 1)))
    legs.gone[old] = True

# the tube: soft, without the smears, knit lines and a seam at the back; the band: satin
rows = np.arange(416)[:, None]
ux = np.arange(UW)[None]


def stocking(own, other):
    """the shading of a leg: its own, helped by the other's where a smear differs from both"""
    small = [t.reshape(104, 4, 80, 8, 3).mean((1, 3)) for t in (own, other)]
    small = [ndi.median_filter(np.pad(t, ((0, 0), (8, 8), (0, 0)), 'wrap'), (7, 5, 1), mode='nearest') for t in small]
    soft = ndi.gaussian_filter(0.75 * small[0] + 0.25 * small[1], (2.5, 1.6, 0), mode='nearest')
    soft = np.stack([ndi.zoom(soft[..., q], (4, 8), order=1, mode='nearest', grid_mode=True)[:, 64:-64] for q in range(3)], -1)
    return soft * weave


weave = ((1 - 0.35 * np.exp(-rows / 9.0)) * (1 + 0.010 * np.sin(2 * np.pi * ux / 4.0) + 0.006 * np.sin(2 * np.pi * rows / 3.0))
         * (1 - 0.30 * np.exp(-((ux - UW / 2) / 1.5) ** 2) + 0.10 * np.exp(-((ux - UW / 2 - 3.5) / 1.5) ** 2)))[..., None]
band = np.array([0.185, 0.162, 0.168]) * np.ones((48, UW, 3))
vb = (np.arange(48) + 0.5)[:, None] / 48
band *= (0.86 + 0.34 * np.exp(-((vb - 0.38) / 0.2) ** 2) - 0.5 * np.exp(-(vb / 0.09) ** 2) - 0.5 * np.exp(-((1 - vb) / 0.09) ** 2)
         + 0.10 * np.cos(2 * np.pi * ux / UW * 2 + 0.6) + 0.03 * np.sin(2 * np.pi * ux / 6.4))[..., None]
own = [legs.T[2:418, X0:X0 + UW].copy() for X0 in (4, 652)]
for k, X0 in enumerate((4, 652)):
    legs.T[2:418, X0:X0 + UW] = stocking(own[k], own[1 - k])
    legs.T[606:654, X0:X0 + UW] = band
    for y0, y1 in ((2, 418), (606, 654)):
        legs.T[y0:y1, X0 - 2:X0], legs.T[y0:y1, X0 + UW:X0 + UW + 2] = legs.T[y0:y1, X0 + UW - 2:X0 + UW], legs.T[y0:y1, X0:X0 + 2]


def ribbon(part, ids, fine):
    """a satin ribbon: the light and dark of its picture without specks, the outline a little darker"""
    f = part.F[np.isin(part.F[:, 0], ids)]
    lo, hi = np.floor(part.uv[ids].min(0)).astype(int) - 3, np.ceil(part.uv[ids].max(0)).astype(int) + 4
    m = Image.new('L', tuple(int(q) for q in (hi - lo) * 2))
    d = ImageDraw.Draw(m)
    for t in part.uv[f]:
        d.polygon([tuple(q) for q in (t - lo) * 2], fill=255)
    m = np.asarray(m.resize(tuple(int(q) for q in hi - lo), Image.BOX)) / 255
    T = part.T[lo[1]:hi[1], lo[0]:hi[0]]
    lab = rgb2lab(np.clip(T, 0, 1))
    deep = ndi.distance_transform_edt(m > 0.5)
    good = (deep > 3) & (lab[..., 1] > 24)
    if good.sum() < 30:
        good = (m > 0.5) & (lab[..., 1] > 15)
    i, j = ndi.distance_transform_edt(~good, return_distances=False, return_indices=True)
    clean = np.stack([ndi.gaussian_filter(ndi.median_filter(T[i, j, q], 7), fine) for q in range(3)], -1)
    edge = np.where(m > 0.5, deep, 0)
    part.T[lo[1]:hi[1], lo[0]:hi[0]] = clean * (1 - 0.28 * np.exp(-(edge / 1.6) ** 2))[..., None]


for box in ((98, 656, 358, 824), (358, 656, 632, 764)):
    done = []
    for ids in legs.find(*box):
        key = tuple(legs.uv[ids].min(0).round(1))
        if key not in done:         # both faces of a ribbon use one picture
            done.append(key)
            ribbon(legs, ids, 2.2)
for left, X0, X1 in ((True, 0, 49), (False, 49, 98)):   # the garter strap with its clasp
    ids, = legs.find(X0, 656, X1, 1010)
    x = to_px(legs.A['POSITION'][ids], left, 701.2)
    M = np.c_[legs.uv[ids], np.ones(len(ids))]
    fit = np.linalg.lstsq(M, x[:, :2], rcond=None)[0]
    ty, tx = np.mgrid[659:1003, X0:X1]
    q = np.stack([tx + 0.5, ty + 0.5, np.ones(tx.shape)], -1) @ fit
    mx = (x[:, 0].min() + x[:, 0].max()) / 2
    away, r_ = np.abs(q[..., 0] - mx), q[..., 1]
    T = np.array([0.205, 0.174, 0.182]) * (0.80 + 0.34 * np.exp(-((away - 0.5) / 1.0) ** 2))[..., None] * (1 - 0.35 * step(np.abs(away - 1.9) - 0.12, 0.2))[..., None]
    ring_ = np.hypot(away / 2.5, (r_ - 502.0) / 3.4)
    T = mix(T, np.array([0.13, 0.11, 0.118]), step(ring_ - 1, 0.08))
    T = mix(T, np.array([0.36, 0.315, 0.325]) * (1.1 - 0.12 * (r_ - 500))[..., None], step(np.abs(ring_ - 0.78) - 0.13, 0.06))
    T = T * (1 - 0.30 * np.exp(-((r_ - 497.6) / 0.8) ** 2))[..., None]
    legs.T[659:1003, X0:X1] = T

# --- boots --------------------------------------------------------------------------------------------------------------
boots = Part('A41 boots')
MIRROR = 700.3
c = spec['boot']
mid = c['middle']
H = 800
old = [boots.find(X0, 0, X0 + 648, 804)[0] for X0 in (648, 0)]
G = to_px(boots.A['POSITION'][old[0]], False, MIRROR).reshape(-1, 97, 3)
row_v = boots.uv[old[0], 1].reshape(-1, 97)[:, 0] - 2
names_foot = names.index('foot.R')
W0, J0 = boots.A['WEIGHTS_0'][old[0]], boots.A['JOINTS_0'][old[0]]
foot = np.where(J0 == names_foot, W0, 0).sum(1)
theta = np.linspace(0, 2 * np.pi, 97)
yy = (np.arange(H) + 0.5)
gu = (np.arange(UW) + 0.5) / UW * 96
gv = np.interp(yy, row_v, np.arange(len(row_v)))
X = np.stack([ndi.map_coordinates(G[..., q], np.meshgrid(gv, gu, indexing='ij'), order=1, mode='nearest') for q in range(3)], -1)
th = (np.arange(UW) + 0.5) / UW * 2 * np.pi
front = np.cos(theta) > -0.02
flat = np.broadcast_to(front, G.shape[:2]).ravel()
FV = G.reshape(-1, 3)[flat]
e0, e1 = np.gradient(G, axis=0), np.gradient(G, axis=1)
Nn = np.cross(e0, e1)
Nn *= np.sign((Nn * (G - G.mean(1, keepdims=True)) * [1, 0, 1]).sum(-1, keepdims=True))
Nn /= np.maximum(np.linalg.norm(Nn, axis=-1, keepdims=True), 1e-9)
ok = (row_v[:, None] < 760) & np.broadcast_to(front, G.shape[:2])
on_front = LinearNDInterpolator(G[ok][:, :2], np.c_[G[ok][:, 2], Nn[ok], foot.reshape(G.shape[:2])[ok]])


def sample(line, n=0.25, corner=None):
    """even points along a smooth line through the given ones; corner = px: straight lines with corners this round"""
    o = np.array(line, float)
    t = np.r_[0, np.cumsum(np.hypot(*np.diff(o, axis=0).T))]
    at = np.linspace(0, t[-1], max(int(t[-1] / n), 2))
    if corner is None:
        return PchipInterpolator(t, o)(at)
    return ndi.gaussian_filter1d(np.stack([np.interp(at, t, o[:, k]) for k in (0, 1)], 1), corner / (at[1] - at[0]), axis=0, mode='nearest')


def lifted(q):
    """points (column, row) of the front view on the boot: position, normal, weight of the foot"""
    a = on_front(q[:, 0], q[:, 1])
    good = ~np.isnan(a[:, 0])
    a = a[ndi.distance_transform_edt(~good, return_distances=False, return_indices=True)[0]]
    return np.c_[q[:, 0], q[:, 1], a[:, 0]], a[:, 1:4] / np.linalg.norm(a[:, 1:4], axis=1, keepdims=True), a[:, 4]


def far(points, limit=8):
    """distance of every texel of the upper from these points, px on the surface (straight)"""
    return cKDTree(points).query(X.reshape(-1, 3), distance_upper_bound=limit)[0].clip(max=limit).reshape(H, UW)


flip = lambda q: np.c_[2 * mid - q[:, 0], q[:, 1]]
opening = sample(c['opening'])
cord = sample(c['cord'], corner=1.0)
bar = sample(c['bar'])


def lean(q, left):
    """the drawn laces of the two boots are no mirror images: how far each stands beside the middle, by rows"""
    a = np.array(c['lean']['left' if left else 'right'], float)
    return np.interp(q, a[:, 0], a[:, 1])


def leaned(q, left):
    return np.c_[q[:, 0] + lean(q[:, 1], left), q[:, 1]]


# the outer seam of the facing: where the surface has the drawn column of the side view, on either side of the boot
seam_s = np.interp(X[..., 1], *np.array(sample(c['seam'])).T[::-1])
seam_row = (X[..., 1] < c['seam'][-1][1]) & (X[..., 1] > c['ring'][0] + 0.8)
out_side = np.cos(th)[None] * np.ones((H, 1))
D_seam = np.where(seam_row & (out_side > 0), np.abs(X[..., 2] - seam_s), 9)
D_seam = np.minimum(D_seam / np.maximum(np.abs(np.sin(th))[None], 0.45), 9)
in_seam = (X[..., 2] < seam_s) & (out_side > 0) & (X[..., 1] < c['seam'][-1][1])
red = np.array([0.55, 0.235, 0.27])

for X0 in (4, 652):
    left = X0 == 4
    T = boots.T[2:2 + H, X0:X0 + UW].copy()
    here = lambda q: lifted(leaned(q, left))[0]
    toe = sample(c['toe'], 0.05)
    toe = toe[lifted(toe)[0][:, 2] < c['seam'][-1][0] + 0.6]      # as far as the corner of the facing
    toe[:, 0] += lean(toe[:, 1], left) * np.clip(1 - ((toe[:, 0] - mid) / 15) ** 2, 0, 1)
    D_open = far(np.vstack([here(q) for q in (opening, flip(opening))]))
    D_cord = far(np.vstack([here(q) for q in (cord, flip(cord), bar)]))
    D_toe = far(lifted(toe)[0])
    beside = np.abs(X[..., 0] - mid - lean(X[..., 1], left))
    toe_row = np.interp(X[..., 0], toe[:, 0], toe[:, 1])
    above_toe = X[..., 1] < toe_row
    o_col = np.interp(X[..., 1], opening[:, 1], opening[:, 0])
    in_tongue = (beside < mid - o_col) & above_toe & (out_side > 0)
    facing = in_seam & above_toe & ~in_tongue
    # beside the seam, above the ankle: what the ribbon and the edge of the side view left there -> the tone further back
    r_ = X[..., 1]
    bad = (np.cos(th)[None] > np.where(r_ < 700, 0.10, 0.42)) & (r_ < 716) & (r_ > 649.5)
    bad |= (in_seam & above_toe) | ((D_seam < 2.2) & (r_ > 700)) | (D_toe < 3)
    none = bad | ((D_seam < 5) & (r_ > 700)) | ndi.binary_dilation(rgb2lab(np.clip(T, 0, 1))[..., 1] > 8.5, iterations=3)      # nor the old red lines
    idx = ndi.distance_transform_edt(np.pad(none, ((0, 0), (UW // 2, UW // 2)), 'wrap'), sampling=(4, 1), return_distances=False, return_indices=True)[:, :, UW // 2:-UW // 2]
    filled = T[np.clip(idx[0], 0, H - 1), (idx[1] - UW // 2) % UW]
    filled = np.stack([ndi.gaussian_filter(filled[..., q], (14, 12), mode=('nearest', 'wrap')) for q in range(3)], -1)
    w = ndi.gaussian_filter(bad.astype(float), (1.5, 5), mode=('nearest', 'wrap'))
    T = np.where(bad[..., None], filled, T * (1 - w[..., None]) + filled * w[..., None])
    # facing: smooth leather, a little darker towards the opening
    lum = 0.92 + 0.10 * np.clip(D_open / 5, 0, 1)
    face = filled * (0.82 * lum * (1 + 0.16 * np.exp(-((D_open - 4.2) / 1.6) ** 2)))[..., None]
    T = mix(T, face, facing.astype(float))
    # tongue: light in the middle of each gap, dark under the laces and along the edge
    x_ = beside / np.maximum(mid - o_col, 1)
    glow = np.exp(-(x_ / 0.55) ** 2)
    tongue = np.array([0.205, 0.180, 0.192]) * (0.82 + 0.55 * glow)[..., None]
    tongue = tongue * (1 - 0.55 * np.exp(-(D_open / 1.8) ** 2))[..., None]
    T = mix(T, tongue, in_tongue.astype(float))
    under = (in_tongue | facing) & (r_ > 664)
    T = T * (1 - 0.62 * np.where(under, np.exp(-(np.maximum(D_cord - 0.7, 0) / 1.5) ** 2), 0))[..., None]
    # collar: a plain band, red piping below it, shadow under the piping
    ring, wide = c['ring']
    band = (r_ < ring) & ~in_tongue
    dark = np.array([0.175, 0.152, 0.160]) * (0.85 + 0.55 * np.exp(-((r_ - 643.0) / 1.3) ** 2))[..., None]
    T = mix(T, dark, step(r_ - ring, 0.15) * band)
    D_ring = np.where(in_tongue, 9, np.abs(r_ - ring))
    D_top = np.where(in_tongue, np.abs(r_ - c['tongue']), 9)
    T = T * (1 - 0.45 * np.where(in_tongue, 0, np.exp(-((r_ - ring - wide - 0.9) / 0.9) ** 2)))[..., None]
    T = mix(T, tongue * 0.6, (in_tongue & (r_ < c['tongue'])).astype(float))
    # red lines: [distance, half width, strength]
    for D, half_, power in ((D_ring, wide, 1), (np.where(above_toe | (D_toe < 3), D_open, 9), 0.55, 0.9), (np.where(above_toe, D_seam, 9), 0.42, 0.62), (D_toe, 0.75, 0.95), (D_top, 0.6, 0.9)):
        T = T * (1 - 0.35 * power * np.exp(-(np.maximum(D - half_, 0) / 0.7) ** 2))[..., None]
        T = mix(T, red * (1.12 - 0.42 * np.clip(D / half_, 0, 1) ** 2)[..., None], power * step(D - half_, 0.16))
    # eyelets
    for row in c['eyelets']:
        a = np.interp(row, opening[:, 1], opening[:, 0]) - c['out']
        for q in (np.array([[a, row]]), np.array([[2 * mid - a, row]])):
            p, n_, _ = lifted(leaned(q, left))
            v3 = X - p[0]
            D = np.linalg.norm(v3, axis=-1)
            near = D < 3
            shine = 0.80 - 0.40 * np.clip(v3[..., 1] / 1.4, -1, 1)
            T = np.where(near[..., None], T * (1 - 0.5 * np.exp(-(np.maximum(D - 1.35, 0) / 0.6) ** 2))[..., None], T)
            T = mix(T, np.array([0.70, 0.55, 0.52]) * shine[..., None], step(np.abs(D - 0.98) - 0.42, 0.14) * near)
            T = mix(T, np.array([0.07, 0.05, 0.055]), step(D - 0.60, 0.14) * near)
    boots.T[2:2 + H, X0:X0 + UW] = T
    boots.T[2:2 + H, X0 - 2:X0], boots.T[2:2 + H, X0 + UW:X0 + UW + 2] = T[:, -2:], T[:, :2]

done = []
for ids in boots.find(0, 1136, 970, 1310):   # the bow
    key = tuple(boots.uv[ids].min(0).round(1))
    if key not in done:
        done.append(key)
        ribbon(boots, ids, 2.0)

# the laces: tubes with a picture of their own in the dark corner of the texture
CX, CY, CW, CH = 980, 1160, 256, 32
a = (np.arange(CH) + 0.5) / CH * 2 * np.pi          # 0 = away from the boot
l = np.arange(CW)
shade = 0.50 + 0.62 * np.clip(np.cos(a - 0.35), 0, 1) ** 0.9
twist = 0.07 * np.sin(2 * np.pi * (l[None] / 16 + a[:, None] / (2 * np.pi)))
rope = np.array([0.60, 0.25, 0.293]) * (shade[:, None] * (1 + twist))[..., None]
boots.T[CY - 2:CY + CH + 2, CX - 2:CX + CW + 2] = np.pad(rope, ((2, 2), (2, 2), (0, 0)), 'wrap')
R, SIDES = c['radius'], 8


def tube(line, lift, left):
    """a cord along points (column, row) of the front view, this far above the boot"""
    X_, N_, foot_ = lifted(line)
    N_ = ndi.gaussian_filter1d(N_, 3, axis=0, mode='nearest')
    N_ /= np.linalg.norm(N_, axis=1, keepdims=True)
    C = ndi.gaussian_filter1d(X_ + N_ * lift[:, None], 1.5, axis=0, mode='nearest')
    d_ = np.gradient(C, axis=0)
    d_ /= np.linalg.norm(d_, axis=1, keepdims=True)
    B = np.cross(d_, N_)
    B /= np.linalg.norm(B, axis=1, keepdims=True)
    N2 = np.cross(B, d_)
    ang = np.arange(SIDES + 1) / SIDES * 2 * np.pi
    P = C[:, None] + R * (np.cos(ang)[None, :, None] * N2[:, None] + np.sin(ang)[None, :, None] * B[:, None])
    n = len(C)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    # the picture repeats: cut the cord where it starts again
    uv = np.stack([np.repeat((run * 5 % 1)[:, None], SIDES + 1, 1), np.repeat(ang[None] / (2 * np.pi), n, 0)], -1)
    uv[..., 0] = np.abs((run[:, None] * 5 / CW) % 2 - 1)        # there and back
    P = to_model(P.reshape(-1, 3), left, MIRROR)
    F = grid(SIDES + 1, n)
    mid_ = np.repeat(to_model(C, left, MIRROR), SIDES + 1, 0)
    e = P[F]
    if (np.cross(e[:, 1] - e[:, 0], e[:, 2] - e[:, 0]) * (e.mean(1) - mid_[F].mean(1))).sum() < 0:
        F = F[:, ::-1]
    q = 'L' if left else 'R'
    J, W = np.zeros((len(P), 4), int), np.zeros((len(P), 4))
    f_ = np.repeat(np.clip(foot_, 0, 1), SIDES + 1)
    f_ = np.where(f_ < 1e-3, 0, np.where(f_ > 0.999, 1, f_))
    J[:, 0], J[:, 1] = names.index('shin.' + q), names.index('foot.' + q)
    W[:, 0], W[:, 1] = 1 - f_, f_
    boots.add(P, F, uv.reshape(-1, 2) * [CW, CH] + [CX, CY], np.where(W > 0, J, 0), W)


line = sample(c['cord'], 0.9, 1.0)
cross = [i for i, p in enumerate(c['cord']) if abs(p[0] - mid) < 0.01]
for left in (True, False):
    for q in (0, 1):
        lift = np.full(len(line), 0.45)
        for n, i in enumerate(cross):
            on = (n in c['over']) != bool(q)
            lift += (1.45 if on else 0.0) * np.exp(-((line[:, 1] - c['cord'][i][1]) / 2.0) ** 2)
        tube(leaned(flip(line) if q else line, left), lift, left)
    line_ = leaned(sample(c['bar'], 1.1), left)
    tube(line_, np.full(len(line_), 0.5), left)

# the ruffle: deep pleats, one picture for the outside (left half) and one for the inside (right half)
c = spec['ruffle']
RH = 88
cols = c['columns']


def pleat(t):
    """-1 in the fold .. 1 on the ridge, and its slope; no two pleats alike"""
    ph = c['waves'] * t + 0.7 * np.sin(2 * t + 0.4) + 0.45 * np.sin(5 * t)
    h = 2 * np.abs(np.cos(ph / 2)) ** 0.75 - 1
    return h, np.sin(ph), 1 + 0.25 * np.sin(3 * t + 1) + 0.15 * np.sin(7 * t)


gap = np.radians(c['gap'])
tc = np.linspace(gap, 2 * np.pi - gap, cols + 1)
vv = np.linspace(0, 1, 9)
o = np.array(c['outline'])
q = table(c['outline'], o[0, 0] + vv * (o[-1, 0] - o[0, 0]))[:, None]
h, slope, much = pleat(tc)
fade = (0.12 + 0.88 * (1 - vv[:, None]) ** 1.1)
end = np.clip(np.minimum(tc - gap, 2 * np.pi - gap - tc) / 0.12, 0, 1)
away = c['out'] * much * h * fade * (0.35 + 0.65 * end)
cf, hf, cs, hs = (q[..., 0] + q[..., 1]) / 2, (q[..., 1] - q[..., 0]) / 2, (q[..., 2] + q[..., 3]) / 2, (q[..., 3] - q[..., 2]) / 2
Xr = np.stack([cf - (hf + away) * np.sin(tc), o[0, 0] + vv[:, None] * (o[-1, 0] - o[0, 0]) - c['up'] * h * much * (1 - vv[:, None]) ** 2, cs - (hs + away) * np.cos(tc)], -1)
tp = gap + (np.arange(UW) + 0.5) / UW * (2 * np.pi - 2 * gap)
h, slope, much = pleat(tp)
v = (np.arange(RH) + 0.5)[:, None] / RH
deep = 1 - 0.55 * v
tone = 0.62 + 0.42 * h * deep + 0.16 * slope * deep
tone = tone * (0.80 + 0.30 * np.sin(np.pi * np.clip(v * 1.15, 0, 1))) - 0.10 * np.exp(-((1 - v) / 0.12) ** 2)
fine = 0.05 * np.sin(c['waves'] * 3 * tp + 2 * np.sin(4 * tp)) * v
cloth = np.array([0.262, 0.232, 0.242]) * np.clip(tone + fine, 0.22, 2)[..., None]
cloth = mix(cloth, np.array([0.40, 0.355, 0.365]) * (0.8 + 0.25 * h)[None, :, None], step(v - 0.045, 0.02) * 0.8)
cloth = cloth * (1 - 0.35 * np.exp(-((v - 0.10) / 0.035) ** 2))[..., None]
inside = np.array([0.150, 0.130, 0.137]) * np.clip(0.75 - 0.35 * h, 0.3, 1.2)[None, :, None] * (1.1 - 0.7 * v)[..., None]
for X0, im in ((4, cloth), (652, inside)):
    boots.T[1046:1046 + RH, X0:X0 + UW] = im
    boots.T[1046:1046 + RH, X0 - 2:X0], boots.T[1046:1046 + RH, X0 + UW:X0 + UW + 2] = im[:, :1], im[:, -1:]
for left, X0 in ((True, 0), (False, 648)):
    two = boots.find(X0, 1040, X0 + 648, 1138)
    assert len(two) == 2, len(two)
    for i in two:
        boots.gone[i] = True
    P = to_model(Xr.reshape(-1, 3), left, MIRROR)
    f = outward(P, grid(cols + 1, len(vv)), P.mean(0))
    J = np.zeros((len(P), 4), int)
    J[:, 0] = names.index('shin.L' if left else 'shin.R')
    W = np.tile([1.0, 0, 0, 0], (len(P), 1))
    uv = np.c_[np.tile(np.linspace(0, UW, cols + 1), len(vv)), np.repeat(1046 + vv * RH, cols + 1)]
    boots.add(P, f, uv + [4, 0], J, W)
    boots.add(P.copy(), f[:, ::-1], uv + [652, 0], J, W)

a, b = legs.close(), boots.close()
if args.sheet:
    o = Image.new('RGB', (a.width + b.width, max(a.height, b.height)))
    o.paste(a, (0, 0))
    o.paste(b, (a.width, 0))
    o.save(args.sheet)
g.pack()
g.save(args.out)
print('legwear', {p.name: [int((~p.gone).sum() + sum(len(x[0]['POSITION']) for x in p.more)), int((~p.gone[p.F[:, 0]]).sum() + sum(len(x[1]) for x in p.more))] for p in (legs, boots)})
