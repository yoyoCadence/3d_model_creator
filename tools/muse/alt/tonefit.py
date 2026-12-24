"""A70: bring the light and dark of painted parts to the drawing, part by part, without touching their shape.

Usage: python tonefit.py turnaround.png in.glb out.glb --ids DIR --spec tonefit.json [--show DIR]
DIR = the directory of `tonecheck.py --fit` for a copy of the input with the clips of headpose.py.

For every view (front, back, the side view, and the side view mirrored for the other side; in both the head is turned as drawn)
the lightness of the drawing minus that of the model is taken where both show the same kind of cloth (red, black, skin) and the
model shows the mesh, smoothed over `blur` px. Every texel finds its place in the views by where the settled cloth hangs, and
gets the difference of the views that see it from the front. What no view sees follows its neighbours along the mesh and fades
out. Colours keep to the relation of lightness and hue that the picture of the part already has.
Spec: {"meshes": {name: {"blur": px, "turn": degrees where the side takes over, "much": 0 .. 1, "kinds": ["red", "black"],
"smooth": [u, v] texels over which the change of hair and ribbons is evened out along the strands, "limit": L}}}

A71 (tonefine.json): detail finer than two px. The drawing has 1.5 to 4 times as much of it as the model (tonecheck.py, "fine"),
but laid on from the drawing it smears wherever the folds are not at the same place. So only its strength is taken:
"crisp": {"black": gain, "red": gain} = more of the part's own detail finer than "over" px, not within "seam" px of another
colour; "strands": {"long": px, "widths": [[px, L], ..]} = fine light hairs down the picture, evenly wide on the clump;
"grow": [u, v] = more texels first; "most_fine" = most change in L; "soft" (whole spec) = px by which both pictures are evened
before they are compared; "before": pieces that come back from the version before (--before), "much": 0 = nothing else.

A78: "placed": true (whole spec) = the drawing where the parts were placed by (refviews.placed; needs REFVIEWS_FEET). Before that the
side view was read 1.8 px beside, and so were the pictures made from it.
"""
import argparse
import io
import json
from multiprocessing import get_context
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import splu
from skimage.color import lab2rgb, rgb2lab

import refviews
from drawntone import flat
from glbedit import Glb

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--ids', required=True)
ap.add_argument('--spec', default=str(Path(__file__).with_name('tonefit.json')))
ap.add_argument('--before', help='the version before, for the pieces that the spec wants back')
ap.add_argument('--show', help='directory for the pictures before and after')
args = ap.parse_args()
spec = json.load(open(args.spec))
g = Glb(args.src)
names = [m['name'] for m in g.d['meshes']]
_, views = refviews.load(args.ref)
views = refviews.placed(views) if spec.get('placed') else refviews.edges(views)
ref = Image.open(args.ref).convert('RGB')
folder = Path(args.ids)
dumps = json.loads((folder / 'colour' / 'springcheck.json').read_text())['dumps']
KIND = dict(black=0, red=1, skin=2)
SHOTS = dict(front=('front', 'stand'), back=('back', 'stand'), side=('side', 'stand side'), mside=('side', 'stand mside'))


def kind(a):
    c, light = np.hypot(a[..., 1], a[..., 2]), a[..., 0]
    return np.where((c > 22) & (light < 62), 1, np.where((light > 62) & (a[..., 1] > 2), 2, np.where(light < 50, 0, 3)))


# --- the views: drawing and model on the same grid of screen pixels ------------------------------------------------------
class View:
    pass


shots = {}
for shot, (view, dump) in SHOTS.items():
    s, v = View(), views[view]
    size = v['bot'] - v['top']
    colour, ids = (Image.open(folder / d / f'{shot}.png').convert('RGB') for d in ('colour', 'ids'))
    W, H = colour.size
    s.k = H / (1.04 * size)  # screen px per px of the drawing
    top, wide = v['bot'] - 1.02 * size, W / s.k / 2
    draw = ref.transform((W, H), Image.Transform.EXTENT, (v['cx'] - wide, top, v['cx'] + wide, top + 1.04 * size), Image.Resampling.BICUBIC)
    draw = np.asarray(draw)[:, ::-1] if shot == 'mside' else np.asarray(draw)
    s.draw, s.mine = (ndi.gaussian_filter(rgb2lab(np.asarray(a) / 255.), (spec.get('soft', 0.4) * s.k, spec.get('soft', 0.4) * s.k, 0)) for a in (draw, colour))
    code = np.asarray(ids).astype(int)
    exact = (np.abs((code - 8) % [12, 16, 16]) < 1).all(-1)
    s.mesh = np.where(exact, (code[..., 0] - 8) // 12, -1)
    s.dump, s.W, s.H, s.scale = dumps[dump], W, H, H / 1.04
    s.same = np.where(kind(s.draw) == kind(s.mine), kind(s.mine), -1)
    shots[shot] = s


def screen(shot, P):
    """-> column, row, how near, for places of the standing model"""
    s = shots[shot]
    x, near = {'front': (P[..., 0], P[..., 2]), 'back': (-P[..., 0], -P[..., 2]), 'side': (-P[..., 2], P[..., 0]), 'mside': (P[..., 2], -P[..., 0])}[shot]
    return s.W / 2 + x * s.scale, s.H - (P[..., 1] + 0.02) * s.scale, near


def texels(uv, F, W, H):
    """face and barycentric coordinates of every texel of a picture; -1 where there is none"""
    face, bary = np.full((H, W), -1), np.zeros((H, W, 3), np.float32)
    T = uv[F] * [W, H] - 0.5
    lo, hi = np.maximum(np.floor(T.min(1) - 0.3).astype(int), 0), np.minimum(np.ceil(T.max(1) + 0.3).astype(int), [W - 1, H - 1])
    d = (T[:, 1, 0] - T[:, 0, 0]) * (T[:, 2, 1] - T[:, 0, 1]) - (T[:, 2, 0] - T[:, 0, 0]) * (T[:, 1, 1] - T[:, 0, 1])
    size = (hi - lo + 1).max(1)
    for n in np.unique(size):  # all triangles with the same box at once
        i = np.where((size == n) & (np.abs(d) > 1e-9))[0]
        if n < 1 or not len(i):
            continue
        for part in np.array_split(i, len(i) * n * n // 4_000_000 + 1):
            y, x = np.mgrid[:n, :n]
            X, Y = lo[part, 0][:, None, None] + x, lo[part, 1][:, None, None] + y
            a, b, c = (T[part, j][:, None, None] for j in range(3))
            w1 = ((X - a[..., 0]) * (c[..., 1] - a[..., 1]) - (c[..., 0] - a[..., 0]) * (Y - a[..., 1])) / d[part][:, None, None]
            w2 = ((b[..., 0] - a[..., 0]) * (Y - a[..., 1]) - (X - a[..., 0]) * (b[..., 1] - a[..., 1])) / d[part][:, None, None]
            w = np.stack([1 - w1 - w2, w1, w2], -1)
            ok = (w > -0.02).all(-1) & (X < W) & (Y < H)
            face[Y[ok], X[ok]] = np.broadcast_to(part[:, None, None], ok.shape)[ok]
            bary[Y[ok], X[ok]] = w[ok]
    return face, bary


def fine_detail(k, light, ids, own, have, P, F, uv):
    """what the drawing has more of between the lines that both show; no place of the drawing is used, only how strong it is"""
    H, W = light.shape
    kd = np.full((H, W), -1)
    kd[have] = own
    grid = np.zeros((H, W))
    rng = np.random.default_rng(k.get('seed', 1))
    T, E = uv[F] * [W, H], P[F] * 801
    a, b, c, d = T[:, 1, 0] - T[:, 0, 0], T[:, 1, 1] - T[:, 0, 1], T[:, 2, 0] - T[:, 0, 0], T[:, 2, 1] - T[:, 0, 1]
    det = np.where(np.abs(a * d - b * c) < 1e-9, np.nan, a * d - b * c)[:, None]
    e1, e2 = E[:, 1] - E[:, 0], E[:, 2] - E[:, 0]
    along = np.stack([np.linalg.norm((d[:, None] * e1 - b[:, None] * e2) / det, axis=1), np.linalg.norm((a[:, None] * e2 - c[:, None] * e1) / det, axis=1)], 1)
    mid = np.clip(T.mean(1).astype(int), 0, [W - 1, H - 1])
    of = ids[mid[:, 1], mid[:, 0]]  # piece of every face
    for i, box in enumerate(ndi.find_objects(ids + 1)):
        if box is None:
            continue
        step = np.nanmedian(along[of == i], axis=0) if (of == i).any() else np.nanmedian(along, axis=0)  # px per texel in u, v
        m = ids[box] == i
        add = np.zeros(m.shape)
        if 'crisp' in k:
            s = np.clip(k.get('over', 2) / step[::-1], 0.5, 60)
            for c in np.unique(kd[box][m]):
                q = m & (kd[box] == c)
                even = ndi.gaussian_filter(light[box] * q, s, mode='constant') / np.maximum(ndi.gaussian_filter(1.0 * q, s, mode='constant'), 1e-6)
                gain = k['crisp'].get('black red skin'.split()[c], 1) if c < 3 else 1
                other = m & ~q
                if other.any():  # not at the border with another colour: a seam would fray
                    gain = 1 + (gain - 1) * np.clip(ndi.distance_transform_edt(~other, sampling=step[::-1]) / k.get('seam', 1) - 0.5, 0, 1)
                add += np.where(q, (gain - 1) * (light[box] - even), 0)
        if 'strands' in k:  # across: hairs of these widths; along: they fade in and out
            z, wide = k['strands'], m.shape[1]
            q = of == i
            at = np.clip((T.mean(1)[q, 0] - box[1].start).astype(int), 0, wide - 1)
            some = np.array([np.nanmedian(along[q, 0][at == x]) if (at == x).any() else np.nan for x in range(wide)])
            if np.isnan(some).all():  # A78: a wisp too small in the picture to carry hairs
                grid[box] += np.where(m, k.get('most_fine', 8) * np.tanh(add / k.get('most_fine', 8)), 0)
                continue
            x = np.arange(wide)
            some = np.interp(x, x[~np.isnan(some)], some[~np.isnan(some)])
            place = np.r_[0, np.cumsum(some)][:-1]  # px around the clump: the picture is not evenly stretched
            size = int(np.ceil(place[-1] + some[-1])) * 5  # five samples per px
            for width, amp in z['widths']:
                n = ndi.gaussian_filter1d(ndi.gaussian_filter1d(rng.standard_normal((m.shape[0], size)), z['long'] / step[1], axis=0), width * 5 / 2.355, axis=1, mode='wrap')
                n = np.exp(z.get('light', 0.6) * n / n.std())  # light hairs on a darker ground
                n = ndi.map_coordinates((n - n.mean()) / n.std(), np.meshgrid(np.arange(m.shape[0]), place * 5, indexing='ij'), order=1, mode='grid-wrap')
                add += np.where(m, amp * n, 0)
        lim = k.get('most_fine', 8)
        grid[box] += np.where(m, lim * np.tanh(add / lim), 0)
    return grid[have]


def fit(name, k):
    prim = g.mesh(name)['primitives'][0]
    F = np.array(g.view(prim['indices'])).reshape(-1, 3).astype(int)
    uv = np.array(g.view(prim['attributes']['TEXCOORD_0']), float)
    img = Image.open(io.BytesIO(g.image(name))).convert('RGB')
    if 'grow' in k:  # room for finer lines
        img = img.resize([int(a * b) for a, b in zip(img.size, k['grow'])], Image.Resampling.BICUBIC)
    img = np.asarray(img) / 255.
    H, W = img.shape[:2]
    if 'before' in k:  # pieces that were better in the version before
        old = np.asarray(Image.open(io.BytesIO(Glb(args.before).image(name))).convert('RGB').resize((W, H))) / 255.
    lab = rgb2lab(img)
    face, bary = texels(uv, F, W, H)
    have = face >= 0
    f, w = F[face[have]], bary[have]
    px = lambda V: np.einsum('nk...,nk->n...', V[f], w)
    own = kind(ndi.gaussian_filter(lab, (1, 1, 0)))[have]
    kinds = [KIND[c] for c in k.get('kinds', ['red', 'black'])]
    turn = np.radians(k.get('turn', 50))
    even = (flat(np.cos(turn)) / flat(np.sin(turn))) ** 6
    if k.get('much') == 0:  # only the fine detail
        k = dict(k, **{'not': list(shots)})
    total, weight, seen = np.zeros(len(f)), np.zeros(len(f)), np.zeros(len(f))
    for shot, s in shots.items():
        if shot in k.get('not', []):
            continue
        V = np.reshape(s.dump[name], (-1, 3))
        n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        N = np.zeros_like(V)
        np.add.at(N, F.ravel(), np.repeat(n, 3, 0))
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        looks = {'front': N[:, 2], 'back': -N[:, 2], 'side': N[:, 0], 'mside': -N[:, 0]}[shot]
        x, y, near = screen(shot, px(V))
        nx, ny = np.clip((x / 2).astype(int), 0, s.W // 2), np.clip((y / 2).astype(int), 0, s.H // 2)
        deep = np.full((s.H // 2 + 1, s.W // 2 + 1), -9.0)
        np.maximum.at(deep, (ny, nx), near)
        open_ = deep[ny, nx] - near < k.get('deep', 2.5) / 801
        mask = ndi.binary_erosion(s.mesh == names.index(name), iterations=int(round(k.get('in', 0.8) * s.k)))
        facing = np.clip(px(looks), 0, 1)
        for c in kinds:
            ok = 1.0 * (mask & (s.same == c))
            sigma = k.get('blur', 1.0) * s.k
            much = ndi.gaussian_filter(ok, sigma)
            diff = ndi.gaussian_filter((s.draw[..., 0] - s.mine[..., 0]) * ok, sigma) / np.maximum(much, 1e-3)
            i = np.where((own == c) & open_ & (facing > 0.25))[0]
            a = ndi.map_coordinates(much, [y[i] - 0.5, x[i] - 0.5], order=1)
            b = ndi.map_coordinates(diff, [y[i] - 0.5, x[i] - 0.5], order=1)
            here = np.clip((a - 0.15) / 0.35, 0, 1) * np.clip((facing[i] - 0.25) / 0.2, 0, 1)
            q = here * (flat(facing[i]) ** 6 * (even if 'side' in shot else 1) + 1e-9)
            total[i] += q * b
            weight[i] += q
            seen[i] = np.maximum(seen[i], here)
    c = np.where(weight > 0, total / np.maximum(weight, 1e-30), 0)
    # what is not seen: along the mesh from what is, fading out (corners at the same place are one)
    P = np.array(g.view(prim['attributes']['POSITION']), float)
    _, same = np.unique(np.round(P * 20000).astype(int), axis=0, return_inverse=True)
    same = same.ravel()
    n = same.max() + 1
    out = np.zeros(len(f))
    for kd in kinds:  # each colour by itself
        m = own == kd
        if not m.any():
            continue
        sums = lambda x: np.bincount(same[f[m]].ravel(), (x[m][:, None] * w[m]).ravel(), n)
        a, b = sums(seen), sums(seen * c)
        size = np.maximum(sums(np.ones(len(f))), 1e-6)
        E = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]
        E = same[E]
        long = np.linalg.norm(P[np.r_[F[:, 0], F[:, 1], F[:, 2]]] - P[np.r_[F[:, 1], F[:, 2], F[:, 0]]], axis=1) * 801
        A = coo_matrix((1 / np.maximum(long, 0.3) ** 2, (E[:, 0], E[:, 1])), (n, n)).tocsr()
        A = A + A.T
        L = diags(np.asarray(A.sum(1)).ravel()) - A
        fade = 1 / k.get('fade', 12) ** 2  # px
        x = splu((L + diags(3 * a / size + fade)).tocsc()).solve(3 * b / size)
        out[m] = (seen * c + (1 - seen) * (x[same[f]] * w).sum(1))[m]
    out = np.clip(out * k.get('much', 1), -k.get('limit', 14), k.get('limit', 14))
    E = np.r_[F[:, [0, 1]], F[:, [1, 2]]]
    _, piece = connected_components(coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), (len(P), len(P))), directed=False)
    ids = np.full((H, W), -1)
    ids[have] = piece[f[:, 0]]
    if 'before' in k:
        m = np.isin(ids, k['before'])
        lab[m] = rgb2lab(old)[m]
    if 'smooth' in k:  # along the strands: texels across (u) and down (v) the picture, every piece by itself
        grid = np.zeros((2, H, W))
        grid[0][have], grid[1][have] = out, 1
        for i, box in enumerate(ndi.find_objects(ids + 1)):
            if box is None:
                continue
            m = ids[box] == i
            a, b = (ndi.gaussian_filter(x[box] * m, k['smooth'][::-1], mode='constant') for x in grid)
            grid[0][box][m] = (a / np.maximum(b, 1e-6))[m]
        out = grid[0][have]
    fine = 'crisp' in k or 'strands' in k  # detail finer than two px: more of the part's own, or fine hairs
    if fine:
        out += fine_detail(k, lab[..., 0], ids, own, have, P, F, uv)
    # colours: hue by lightness as in the picture of the part
    new = lab[have].copy()
    for kd in kinds:
        m = own == kd
        if m.sum() < 50:
            continue
        l = lab[have][m]
        e = np.quantile(l[:, 0], np.linspace(0, 1, 13))
        mid = np.array([l[(l[:, 0] >= a) & (l[:, 0] <= b)].mean(0) for a, b in zip(e[:-1], e[1:])])
        mid = mid[np.r_[True, np.diff(mid[:, 0]) > 0.2]]
        want = np.clip(l[:, 0] + out[m], min(6, e[0]), max(e[-1], k.get('most', 0)) + 6 * fine)
        keep = np.clip(1 - np.maximum(0, l[:, 0] - want) / 8, 0, 1)  # much darker: the hue of the dark tones, none of its own
        for j in (1, 2):
            to, was = np.interp(want, mid[:, 0], mid[:, j]), np.interp(l[:, 0], mid[:, 0], mid[:, j])
            if fine:
                new[np.where(m)[0], j] = to + (l[:, j] - was) * keep
            else:
                new[np.where(m)[0], j] += to - was
        new[np.where(m)[0], 0] = want
    pic = lab.copy()
    pic[have] = new
    near = ndi.distance_transform_edt(~have, return_distances=True, return_indices=True)
    pad = ~have & (near[0] < 4)
    pic[pad] = pic[tuple(near[1][:, pad])]
    pic = Image.fromarray((np.clip(lab2rgb(pic), 0, 1) * 255).round().astype(np.uint8))
    if args.show:
        Path(args.show).mkdir(exist_ok=True)
        Image.fromarray(np.vstack([(img * 255).astype(np.uint8), np.asarray(pic)])).save(Path(args.show) / (name.replace(' ', '_') + '.png'))
    b = io.BytesIO()
    pic.save(b, 'JPEG', quality=k.get('quality', 92), subsampling=0)
    return b.getvalue(), f'{name}: {W} x {H}, seen {seen.mean():.2f} of the texels, change {np.abs(out).mean():.1f} L, {len(b.getvalue()) // 1024} KB'


with get_context('fork').Pool(4) as pool:
    done = pool.starmap(fit, spec['meshes'].items(), chunksize=1)
for name, (jpeg, said) in zip(spec['meshes'], done):
    tex = g.d['materials'][g.mesh(name)['primitives'][0]['material']]['pbrMetallicRoughness']['baseColorTexture']
    old = g.d['textures'][tex['index']].get('sampler')
    tex['index'] = g.add_texture(name, jpeg)
    if old is not None:
        g.d['textures'][tex['index']]['sampler'] = old
    print(said)
g.pack(textures=True)
g.save(args.out)
