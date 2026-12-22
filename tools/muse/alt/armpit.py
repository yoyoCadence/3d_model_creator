"""A53: part the arms from the trunk below the arm pit, where the generated body has a web of skin.

Usage: python armpit.py turnaround.png in.glb out.glb [--spec corset.json] [--skirt skirt.json]

The front and the back view show background between arm and trunk from row 211 on; in the mesh they are one piece down to
row 224. A wedge (two lines in the front view, straight through from front to back) is cut out of the body, and each side
of the cut gets a rounded wall from its front edge to its back edge, coloured like the edges. Dark specks that the baked
picture has on the skin near the arm pits (lace and sleeve seen edge-on) take the colour of the skin around them.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from skimage.color import rgb2lab

import refviews
from glbedit import Glb

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('corset.json')))
ap.add_argument('--skirt', default=str(Path(__file__).with_name('skirt.json')))
args = ap.parse_args()
spec, base = json.load(open(args.spec))['arm pit'], json.load(open(args.skirt))
_, loaded = refviews.load(args.ref)
views = refviews.edges(loaded)
fv = views['front']
S = fv['bot'] - fv['top']
g = Glb(args.src)
OFF = np.array([-0.0028, 0, -0.044])
BODY = 'A1 projected body'
p = g.mesh(BODY)['primitives'][0]
D = {k: np.array(g.view(i)) for k, i in p['attributes'].items()}
F = np.array(g.view(p['indices'])).reshape(-1, 3).astype(int)
fx = refviews.feet_x(loaded, 'front', D['POSITION'].astype(float) + OFF)
x0 = (base['mirror'] / 2 - fv['cx']) / S + fx
nj = int(D['JOINTS_0'].max()) + 1
dense = np.zeros((len(D['POSITION']), nj))
np.add.at(dense, (np.arange(len(dense))[:, None], D['JOINTS_0'].astype(int)), D['WEIGHTS_0'])
# one row per vertex: place (px from the middle, row, z in px), picture coordinates, weights
P = D['POSITION'].astype(float) + OFF
T = np.c_[(P[:, 0] - x0) * S, fv['bot'] - P[:, 1] * S, P[:, 2] * S, D['TEXCOORD_0'], dense]


def cut(poly, f):
    """parts of a polygon where f >= 0 and where it is < 0"""
    d = f(poly)
    yes, no = [], []
    for i in range(len(poly)):
        k = (i + 1) % len(poly)
        (yes if d[i] >= 0 else no).append(poly[i])
        if (d[i] >= 0) != (d[k] >= 0):
            q = poly[i] + (poly[k] - poly[i]) * d[i] / (d[i] - d[k])
            yes.append(q)
            no.append(q)
    return np.array(yes), np.array(no)


faces, tiles = [T[f] for f in F], []
for side in (1, -1):
    (ax, ay), (bx, by) = spec['arm']
    (cx, cy), (dx, dy) = spec['trunk']
    arm = lambda q: (by - ay) * (q[:, 0] * side - ax) - (bx - ax) * (q[:, 1] - ay)  # >= 0: arm side
    trunk = lambda q: (dx - cx) * (q[:, 1] - cy) - (dy - cy) * (q[:, 0] * side - cx)  # >= 0: trunk side
    out, walls = [], {'arm': [], 'trunk': []}
    for t in faces:
        x, y = t[:, 0] * side, t[:, 1]
        if x.max() < 38 or x.min() > 70 or y.max() < ay - 1 or y.min() > by + 6 or y.min() > by:
            out.append(t)
            continue
        a, rest = cut(t, arm)
        if len(a) > 2:
            out.append(a)
        if len(rest) > 2:
            b, web = cut(rest, trunk)
            if len(b) > 2:
                out.append(b)
            if len(web) > 2 and web[:, 1].max() > by - 0.01:  # keep what lies below the wedge
                keep, web = cut(web, lambda q: q[:, 1] - by)
                if len(keep) > 2:
                    out.append(keep)
            if len(web) > 2:
                for name, line in (('arm', arm), ('trunk', trunk)):
                    on = web[np.abs(line(web)) < 1e-6 * S]
                    if len(on) > 1:
                        walls[name].append(on[[np.argmin(on[:, 1]), np.argmax(on[:, 1])]])
    faces = out
    for name, bulge in (('arm', spec['bulge']), ('trunk', 0.8)):
        E = np.array(walls[name])  # segments of the cut
        n = spec['rows']
        r = np.linspace(E[:, 0, 1].min(), E[:, 1, 1].max(), n)
        ends = [[], []]
        for y in r:
            on = E[(E[:, 0, 1] <= y + 1e-6) & (E[:, 1, 1] >= y - 1e-6)]
            k = np.clip((y - on[:, 0, 1]) / np.maximum(on[:, 1, 1] - on[:, 0, 1], 1e-9), 0, 1)[:, None]
            q = on[:, 0] + (on[:, 1] - on[:, 0]) * k
            ends[0].append(q[np.argmax(q[:, 2])])  # outermost in front and at the back; folds inside do not count
            ends[1].append(q[np.argmin(q[:, 2])])
        ends = [np.array(e) for e in ends]
        print(side, name, 'rows %.1f-%.1f' % (r[0], r[-1]), 'front', np.round(ends[0][:, 2]), 'back', np.round(ends[1][:, 2]))
        m = 9
        k = np.linspace(0, 1, m)[None, :, None]
        G = ends[0][:, None] * (1 - k) + ends[1][:, None] * k
        push = bulge * np.sqrt(np.maximum(0, 1 - (2 * k[..., 0] - 1) ** 2)) * np.linspace(0, 1, n)[:, None] ** 0.5
        away = side * (-1 if name == 'arm' else 1)
        G[..., 0] += push * away
        flap = G[:, [0, -1]].copy()  # a rim under the skin on both sides, against cracks
        flap[..., 0] -= 2.5 * away
        flap[..., 2] += [-0.5, 0.5]
        G = np.concatenate([flap[:, :1], G, flap[:, 1:]], 1)
        k, m = np.linspace(0, 1, m + 2)[None, :, None], m + 2
        tiles.append(G[..., :3].copy())
        G[..., 3] = -len(tiles) - k[..., 0] * 0.5  # place in a tile of its own, set below
        G[..., 4] = np.linspace(0, 1, n)[:, None]
        for i in range(n - 1):
            for j in range(m - 1):
                q = np.array([G[i, j], G[i, j + 1], G[i + 1, j + 1], G[i + 1, j]])
                faces.append(q if (name == 'arm') == (side > 0) else q[::-1])

# the picture: which place every texel has on the body, and four free squares for the walls
im = np.asarray(Image.open(io.BytesIO(g.image(BODY))).convert('RGB')).copy()
h, w = im.shape[:2]
used, where = np.zeros((h, w), bool), np.full((h, w, 3), np.nan)
x_lo, x_hi, y_lo, y_hi = spec['skin']
for t in T[F]:
    uv = t[:, 3:5] * [w, h] - 0.5
    lo, hi = np.floor(uv.min(0)).astype(int) - 2, np.ceil(uv.max(0)).astype(int) + 3
    x_, y_ = np.abs(t[:, 0]), t[:, 1]
    mine = (x_ > x_lo - 6).any() and (x_ < x_hi + 6).any() and (y_ > y_lo - 8).any() and (y_ < y_hi + 8).any()
    if (hi - lo).max() > 600:
        continue
    lo, hi = np.maximum(lo, 0), np.minimum(hi, [w, h])
    xx, yy = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1]))
    M = np.array([uv[1] - uv[0], uv[2] - uv[0]]).T
    area = abs(np.linalg.det(M))
    if area < 1e-9:
        used[lo[1]:hi[1], lo[0]:hi[0]] = True
        continue
    k = np.stack([xx - uv[0, 0], yy - uv[0, 1]], -1) @ np.linalg.inv(M).T
    b = np.dstack([1 - k.sum(-1), k])
    on = b.min(-1) > -2.0 / max(1, np.sqrt(area))
    used[yy[on], xx[on]] = True
    if mine:
        on = b.min(-1) > -0.6 / max(1, np.sqrt(area))
        where[yy[on], xx[on]] = b[on] @ t[:, :3]
Q = spec['tile']
free = ndi.minimum_filter((~used).astype(np.uint8), Q + 4, origin=-(Q + 4) // 2 + 1, mode='constant')
spots = []
for _ in tiles:
    r, c = np.unravel_index(np.argmax(free), free.shape)
    assert free[r, c], 'no free place in the picture'
    spots.append((c + 1, r + 1))
    free[max(0, r - Q - 4):r + Q + 4, max(0, c - Q - 4):c + Q + 4] = 0
for t in faces:
    i = (-t[:, 3] - 1).astype(int) if (t[:, 3] <= -1).all() else None
    if i is not None:
        c, r = spots[i[0]]
        t[:, 3] = (c + 1 + (-t[:, 3] - 1 - i[0]) * 2 * (Q - 2)) / w
        t[:, 4] = (r + 1 + t[:, 4] * (Q - 2)) / h

# polygons to triangles, equal rows to one vertex
tri = np.array([[t[0], t[i], t[i + 1]] for t in faces for i in range(1, len(t) - 1)])
flat = tri.reshape(-1, tri.shape[2])
key = np.round(flat[:, :5] * [1e4, 1e4, 1e4, 1e6, 1e6]).astype(np.int64)
_, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
F = back.reshape(-1, 3)
F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 2] != F[:, 0])]
V = flat[first]
pos = np.stack([x0 + V[:, 0] / S, (fv['bot'] - V[:, 1]) / S, V[:, 2] / S], 1) - OFF
at = cKDTree(D['POSITION']).query(pos, distance_upper_bound=1e-6)
old = np.isfinite(at[0])
pos[old] = D['POSITION'][at[1][old]]
n = np.zeros_like(pos)
place = np.unique(np.round(pos * 1e6).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
fn = np.cross(pos[F[:, 1]] - pos[F[:, 0]], pos[F[:, 2]] - pos[F[:, 0]])
sums = np.zeros((place.max() + 1, 3))
np.add.at(sums, place[F].ravel(), np.repeat(fn, 3, axis=0))
W = V[:, 5:]
order = np.argsort(-W, 1, kind='stable')[:, :4]
w4 = np.take_along_axis(W, order, 1)
w4 = np.where(w4 < 1e-3, 0, w4)
new = dict(POSITION=pos.astype('<f4'), NORMAL=sums[place].astype('<f4'), TEXCOORD_0=V[:, 3:5].astype('<f4'),
           JOINTS_0=np.where(w4 > 0, order, 0).astype(D['JOINTS_0'].dtype), WEIGHTS_0=(w4 / w4.sum(1, keepdims=True)).astype('<f4'))
g.put(BODY, new, F)

# --- specks ---------------------------------------------------------------------------------------------------------------
ax_ = np.abs(where[..., 0])
zone = (ax_ > x_lo) & (ax_ < x_hi) & (where[..., 1] > y_lo) & (where[..., 1] < np.interp(ax_, *np.array(spec['skin to']).T))
lab = rgb2lab(im / 255.0)
good_tone = (lab[..., 0] > spec['light']) & (lab[..., 1] > 2)

bad = zone & ndi.binary_dilation(~good_tone & np.isfinite(ax_), iterations=3)
good = np.isfinite(ax_) & ~bad & good_tone & ~zone | zone & ~bad
tree, tone = cKDTree(where[good]), im[good].astype(float)
d, i = tree.query(where[bad], k=48)
wt = 1 / (d + 0.6) ** 2
im[bad] = np.clip((tone[i] * wt[..., None]).sum(1) / wt.sum(1)[:, None], 0, 255).round().astype(np.uint8)
for G, (c, r) in zip(tiles, spots):  # the walls: tone of the skin nearest to them, darker in the middle
    u = (np.arange(Q) - 0.5) / (Q - 2)
    q = ndi.map_coordinates(np.pad(G, ((0, 0), (0, 0), (0, 0))), [*np.broadcast_arrays(np.clip(u, 0, 1)[:, None, None] * (G.shape[0] - 1), np.clip(u, 0, 1)[None, :, None] * (G.shape[1] - 1), np.arange(3)[None, None])], order=1)
    d, i = tree.query(q, k=200)
    wt = 1 / (d + 1.5) ** 2
    skin = (tone[i] * wt[..., None]).sum(2) / wt.sum(2)[..., None]
    im[r:r + Q, c:c + Q] = np.clip(skin * (1 - spec['shade'] * np.sin(np.pi * np.clip(u, 0, 1)) ** 0.7)[None, :, None], 0, 255).round()
buf = io.BytesIO()
Image.fromarray(im).save(buf, 'JPEG', quality=93, subsampling=0)
t = g.d['materials'][g.mesh(BODY)['primitives'][0]['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
image = g.d['images'][g.d['textures'][t]['source']]
g.buf.extend(bytes(-len(g.buf) % 4))
g.d['bufferViews'].append(dict(buffer=0, byteOffset=len(g.buf), byteLength=len(buf.getvalue())))
g.buf.extend(buf.getvalue())
image.update(bufferView=len(g.d['bufferViews']) - 1, mimeType='image/jpeg')
g.pack()
g.save(args.out)
print(args.out, len(V), 'vertices,', len(F), 'faces; texels recoloured:', int(bad.sum()), 'of', int(zone.sum()))
