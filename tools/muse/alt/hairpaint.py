"""A63: the pictures of the hair clumps (bangs.py, tails.py) painted anew: clean strands that run from the root to the tip.

Usage: python hairpaint.py in.glb out.glb [--spec hairpaint.json] [--atlas prefix]

Those pictures were read from the drawing texel by texel. Where a clump is not exactly where the drawing has it, the lines
cross it at an angle, and what no view shows is a mirrored copy, so there are blotches and kinks. Only the slow change of
the lightness and of the warmth from the root to the tip is kept from them. On top come, as in the drawing: soft
strands with a thin dark line between them, dark edges where a clump lies against the next, a darker side towards the head.
The weights and the order of the clumps stay, and so do the shapes but for a few px: the locks beside the face used to
come out through the sweep above them (`moves`), and the thick middle of a tail through the clumps around it (`slim`).
The tiles are packed closer and get new texture coordinates.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.color import lab2rgb, rgb2lab

from glbedit import Glb

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('hairpaint.json')))
ap.add_argument('--atlas', help='also save the pictures as <prefix><n>.png')
args = ap.parse_args()
spec = json.load(open(args.spec))
g = Glb(args.src)
PX = 801  # pixels of the drawing per body height, the unit of the widths below


def smooth(x, q):
    return ndi.gaussian_filter1d(x, q, mode='nearest')


def slow(tile, c):
    """lightness and warmth from the root to the tip, from the side of the clump that the drawing shows best"""
    lab = rgb2lab(tile)
    w = tile.shape[1]
    out = np.r_[0:w // 4, w - w // 4:w]
    L, a = (np.median(lab[:, out, k], 1) for k in (0, 1))
    q = max(2.0, len(L) * c['keep'])
    t = np.arange(len(L)) / len(L)
    ok = t < c['tip']  # the last rows hold the ground of the drawing: they take the colour above them
    last = max(1, int(ok.sum()))
    L, a = (np.where(ok, x, np.median(x[max(0, last - int(q) - 1):last])) for x in (L, a))
    L = c['lift'] + np.median(L) + c['contrast'] * (smooth(L, q) - np.median(L))
    return L.clip(*c['light']), smooth(a, 2 * q).clip(*c['warm'])


def strands(h, w, n, depth, width, satin, tone, rng):
    """h x w, lightness: n strands next to each other, each with its own tone, lighter in the middle, dark lines between"""
    def drift(q):  # changes slowly along the strand, about -1 .. 1
        x = np.stack([smooth(rng.normal(size=2 * h), h * q)[h // 2:h // 2 + h] for _ in range(n)], 1)
        return x / max(x.std(), 1e-9)
    u = (np.arange(w) + 0.5) / w
    gap = rng.uniform(0.45, 1.55, n)
    X = np.cumsum(gap) / gap.sum() + rng.uniform() + 0.12 / n * drift(0.16).clip(-1.5, 1.5)
    lines, tones = np.clip(0.65 + 0.45 * drift(0.13), 0, 1.3), tone * drift(0.2).clip(-1.6, 1.6)
    ahead = (u[None, :, None] - X[:, None]) % 1  # from the line before
    k = ahead.argmin(2)
    row = np.arange(h)[:, None]
    lo = np.take_along_axis(ahead, k[..., None], 2)[..., 0]
    hi = (X[row, (k + 1) % n] - u) % 1
    s = lo / np.maximum(lo + hi, 1e-9)
    L = tones[row, k] * np.minimum(1, 5 * np.minimum(s, 1 - s)) + satin * (np.sin(np.pi * s) - 0.64)
    near = np.minimum(ahead, 1 - ahead)
    return L - depth * (np.exp(-(near / width[:, None, None]) ** 2) * lines[:, None]).max(2)


def paint(low, warm, round_px, length, h, w, c, rng):
    """h x w texels; u = 0 faces outwards, 0.25 and 0.75 are the edges, 0.5 is the side towards the head"""
    t = (np.arange(h) + 0.5) / h
    u = (np.arange(w) + 0.5) / w
    low, warm, size = (np.interp(t, np.linspace(0, 1, len(x)), x) for x in (low, warm, round_px))
    wide = np.percentile(size, 80)
    L = np.zeros((h, w))
    for px, depth, width, satin, tone in c['strands']:  # from the wide locks to the single hairs
        L += strands(h, w, max(3, int(round(wide / px))), depth, np.maximum(width / np.maximum(size, 1), 0.7 / w), satin, tone, rng)
    edge = np.minimum(np.abs(u - 0.25), np.abs(u - 0.75))
    L -= c['edge'] * np.exp(-(edge / 0.06) ** 2)
    inner = np.clip((np.abs((u + 0.5) % 1 - 0.5) - 0.25) / 0.12, 0, 1)
    L -= c['inner'] * inner * inner * (3 - 2 * inner)
    if 'root' in c:  # at the tie the clumps run through each other: there all of them have one tone
        px, light, rest = c['root']
        f = np.exp(-(t * length / px) ** 2)[:, None]
        L = (low[:, None] + L) * (1 - f) + (light + rest * L) * f
    else:
        L = low[:, None] + L
    L = np.clip(L, *c['clip'])
    a = np.interp(L, *np.array(spec['hue'])[:, [0, 1]].T) + (warm - np.interp(low, *np.array(spec['hue'])[:, [0, 1]].T))[:, None]
    b = np.interp(L, *np.array(spec['hue'])[:, [0, 2]].T)
    return lab2rgb(np.stack([L, a, b], -1))


for m, (name, c) in enumerate(spec['meshes'].items()):
    prim = g.mesh(name)['primitives'][0]
    P, uv = (np.array(g.view(prim['attributes'][k]), float) for k in ('POSITION', 'TEXCOORD_0'))
    old = np.asarray(Image.open(io.BytesIO(g.image(name))).convert('RGB')) / 255.
    H, W = old.shape[:2]
    piece = g.pieces(name)
    ring = c['segments'] + 1
    tiles = []
    for i in range(piece.max() + 1):
        at = np.nonzero(piece == i)[0]
        assert len(at) % ring == 0 and (np.diff(at) == 1).all(), 'not a clump'
        x0, x1 = uv[at, 0].min() * W, uv[at, 0].max() * W
        y0, y1 = uv[at, 1].min() * H, uv[at, 1].max() * H
        tile = old[int(round(y0)):int(round(y1)), int(round(x0)):int(round(x1))]
        Q = P[at].reshape(-1, ring, 3) * PX
        for px, r0, r1 in c.get('moves', {}).get(str(i), []):  # out of the head (+) or into it, from row r0 on to all of it at r1
            C = Q[:, :-1].mean(1)
            N = Q[:, 0] - C  # u = 0 faces outwards
            N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
            f = np.clip((spec['feet'] - C[:, 1] - r0) / (r1 - r0), 0, 1)
            Q = Q + (N * (px * f * f * (3 - 2 * f))[:, None])[:, None]
        C = Q[:, :-1].mean(1, keepdims=True)
        Q = C + (Q - C) * c.get('slim', {}).get(str(i), 1)
        P[at] = Q.reshape(-1, 3) / PX
        size = np.linalg.norm(np.diff(Q, axis=1), axis=2).sum(1)  # px around
        length = np.linalg.norm(np.diff(Q[:, :-1].mean(1), axis=0), axis=1).sum()
        cc = {**c, **c.get('pieces', {}).get(str(i), {})}
        low, warm = slow(tile, cc)
        h = int(np.clip(round(length * c['texels']), 24, 1000))
        rng = np.random.default_rng(spec['seed'] + 100 * m + i)
        tiles.append((at, paint(low, warm, size, length, h, c['around'], cc, rng)))
    # shelves: the longest tiles first
    A, cols = c['around'] + 4, c['columns']
    order = sorted(range(len(tiles)), key=lambda i: -len(tiles[i][1]))
    spot, y = {}, 0
    top = np.zeros(cols, int)
    for i in order:
        k = int(top.argmin())
        spot[i] = k * A, int(top[k])
        top[k] += len(tiles[i][1]) + 4
    AH, AW = int(top.max() + -top.max() % 16), cols * A
    mean = np.concatenate([t.reshape(-1, 3) for _, t in tiles]).mean(0)
    atlas = np.tile(mean, (AH, AW, 1))
    new = uv.copy()
    for i, (at, t) in enumerate(tiles):
        x, y = spot[i]
        pad = np.pad(np.concatenate([t[:, -2:], t, t[:, :2]], 1), ((2, 2), (0, 0), (0, 0)), 'edge')
        atlas[y:y + len(pad), x:x + A] = pad
        r = len(at) // ring
        U, V = np.meshgrid((x + 2 + np.arange(ring) / (ring - 1) * c['around']) / AW, (y + 2 + np.linspace(0, 1, r) * len(t)) / AH)
        new[at] = np.stack([U, V], -1).reshape(-1, 2)
    img = Image.fromarray((np.clip(atlas, 0, 1) * 255).round().astype(np.uint8))
    if args.atlas:
        img.save('%s%d.png' % (args.atlas, m))
    jpg = io.BytesIO()
    img.save(jpg, 'JPEG', quality=93, subsampling=0)
    if 'moves' in c or 'slim' in c:
        prim['attributes']['POSITION'] = g.add(P.astype('<f4'), 34962, True)
    prim['attributes']['TEXCOORD_0'] = g.add(new.astype('<f4'), 34962)
    tex = g.add_texture(name, jpg.getvalue())
    g.d['textures'][tex]['sampler'] = g.d['textures'][g.d['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']['index']].get('sampler', 0)
    g.d['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']['index'] = tex
    print('%s: %d clumps, picture %d x %d (was %d x %d), %d KB' % (name, len(tiles), AW, AH, W, H, len(jpg.getvalue()) // 1024))
g.pack(textures=True)
g.save(args.out)
