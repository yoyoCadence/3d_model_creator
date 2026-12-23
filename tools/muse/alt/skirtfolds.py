"""A51: the tiers of the skirt again, fold by fold (the method of A50, closed round the body).

Usage: python skirtfolds.py turnaround.png in.glb out.glb [--spec skirtfolds.json] [--atlas a.png]

A39 made each tier a nearly plain ring with the drawn picture on it: the painted folds and the hem did not belong
together, two pictures met at 45 degrees, and the cloth stood out where its hem hangs lower. In the drawing it is the
other way round, as it has to be for cloth of one length: what swings out hangs higher. Here the hem of a tier is a closed
curve through the points where the drawn hem turns, the cloth hangs from a smooth ring to that hem, and its picture is
painted: light on the folds, stitching, one lace band round the whole skirt.
The bows, the corset, the belt and the petticoat of A43 stay. Weights are those of the tiers that are replaced.

A57 (--spec skirthem.json) puts new tiers in the place of those of A51. Two turns per fold were not enough: the drawing has
wide lobes with narrow creases, and lobes that lie over their neighbour. A tier with "trace" follows the drawn hem point by
point, also where it goes back under itself.

A61 (--spec skirtover.json) is a spec "from" another one with some values changed, and one tier with a new hem.
A66 (--spec waistfront.json): "cast" = the shade of the bows on the cloth below them.
A69 (--spec skirtdrawn.json --ids DIR of tonecheck.py --mesh): "drawn" = the light and dark of the folds taken from the drawing.
A62 (--spec waist.json): the ruffles at the waist traced as well, the belt narrower with the panels that are drawn.
"""
import argparse
import functools
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.spatial import cKDTree
from skimage.color import rgb2lab

import refviews
from glbedit import Glb
from rings import meander, quads

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('skirtfolds.json')))
ap.add_argument('--skirt', default=str(Path(__file__).with_name('skirt.json')))
ap.add_argument('--ids', help='A69: directory of tonecheck.py for this input: tiers with "drawn" take their tones from the drawing')
ap.add_argument('--atlas')
args = ap.parse_args()


def read(path):
    s = json.load(open(path))
    if 'from' in s:  # another spec with other values; "change" = by the name of the tier
        whole = read(Path(path).with_name(s['from']))
        whole['tiers'] = [{**t, **s['change'].get(t['name'], {})} for t in whole['tiers']]
        s = {**whole, **s}
    return s


spec, base = read(args.spec), json.load(open(args.skirt))
_, loaded = refviews.load(args.ref)
views = refviews.edges(loaded)
fv, sv = views['front'], views['side']
S, SS = fv['bot'] - fv['top'], sv['bot'] - sv['top']
g = Glb(args.src)
OFF = np.array([-0.0028, 0, -0.044])
MESH, NEW = spec.get('mesh', 'A39 skirt'), spec.get('name', 'A51 skirt tiers')
body = np.array(g.view(g.mesh(spec.get('body', 'A1 projected body'))['primitives'][0]['attributes']['POSITION']), float) + OFF
fx = {k: refviews.feet_x(loaded, k, body) for k in ('front', 'side')}
MID = base['mirror'] / 2
x0 = (MID - fv['cx']) / S + fx['front']
UW = 4096
axis = lambda row, key: np.interp(row, base['axis']['row'], base['axis'][key])


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


# shapes: angle in degrees (0 front, 90 her left), half width in px, turnaround row
def model(Q):
    """-> mesh frame"""
    a, r, row = np.radians(Q[..., 0]), Q[..., 1], Q[..., 2]
    c = axis(row, 'side') - r * axis(row, 'ratio') * np.cos(a)
    return np.stack([x0 + r * np.sin(a) / S, (fv['bot'] - row) / S, -((c - sv['cx']) / SS + fx['side'])], -1) - OFF


def tier(t):
    """-> function (u 0 .. 1 round the body from the first fold on, v 0 .. 1 from the top to the hem) -> angle, half width,
    row; height in the fold (-1 .. 1)"""
    pr = np.array(t['profile'], float)
    arc = np.r_[0, np.cumsum(np.hypot(*np.diff(pr, axis=0).T))]
    row, wide = (PchipInterpolator(arc / arc[-1], pr[:, k]) for k in (0, 1))
    if 'crumple' in t:
        return crumpled(t, *tier({k: v for k, v in t.items() if k != 'crumple'}))
    if 'trace' in t:
        return traced(t, pr, row, wide), 1
    if 'folds' in t:
        F = np.array(t['folds'], float)  # outward and inward turns by turns: angle, row
    else:  # regular, a little uneven: number, px that the hem goes up and down
        n, lift = t['regular']
        k = np.arange(2 * n)
        a = (k + 0.28 * np.sin(2.4 * k + n)) * 180 / n
        level = np.interp(np.abs((a + 180) % 360 - 180), *np.array(t['hem'], float).T) if 'hem' in t else pr[-1, 0]
        F = np.stack([a, level + np.where(k % 2, 1, -1) * lift * (1 + 0.3 * np.sin(1.7 * k)) + t.get('sag', 0) * np.abs(np.cos(np.radians(a)))], -1)
    n = len(F)
    assert n % 2 == 0 and (np.diff(F[:, 0]) > 0).all(), t['name']
    A, H = np.r_[F[:, 0], F[0, 0] + 360], np.r_[F[:, 1], F[0, 1]]
    O = np.where(np.arange(n + 1) % 2, -t['in'], t['out'])
    # a wide fold is a deep one, but not without end
    gap = np.diff(A)
    size = np.clip((gap + np.roll(gap, 1)) / 2 / np.median(gap), 0.6, 1.25) ** 0.7
    O = O * np.r_[size, size[0]]
    bends = [meander(t['turn'], t['lean']), meander(t['turn'], 1 / t['lean'])]
    root = A[0] + (A - A[0]) * 1.0
    even = np.linspace(A[0], A[0] + 360, n + 1)
    root = root + (even - root) * t.get('even', 0.3)  # at the top the cloth is gathered evenly

    def at(u, v):
        k = u * n
        i = np.clip(k.astype(int), 0, n - 1)
        s = k - i
        x, y = (np.where(i % 2 == 0, bends[0](s)[j], bends[1](s)[j]) for j in (0, 1))
        top = root[i] + (root[i + 1] - root[i]) * s
        hem = A[i] + (A[i + 1] - A[i]) * x
        w = v ** t['gather']
        out, low = O[i] + (O[i + 1] - O[i]) * y, H[i] + (H[i + 1] - H[i]) * y - pr[-1, 0]
        deg = top + (hem - top) * v ** t.get('spread', 1.0)
        if 'only' in t:  # a piece of a tier at her sides: angle, half width; elsewhere it goes in under the others
            mid, half, soft, deep = t['only']
            away = np.clip((np.abs(np.abs((deg + 180) % 360 - 180) - mid) - half) / soft, 0, 1)
            out = out - deep * away / np.maximum(w, 0.05)
        return np.stack([deg, wide(v) + out * w, row(v) + low * v ** 1.5 + t.get('drop', 0) * np.maximum(np.cos(np.radians(deg)), 0)], -1), \
            (1 - 2 * np.where(i % 2 == 0, y, 1 - y)) * w
    return at, n


def crumpled(t, at, n):
    """irregular dents: px, how many round the skirt, how many from the top to the hem, from v on"""
    px, count, down, start = t['crumple']
    r = np.random.default_rng(62)
    waves = [(round(count * a), down * b, *r.uniform(0, 2 * np.pi, 2)) for a, b in ((1, 0.35), (0.62, 1), (1.37, 0.8), (0.4, 1.6), (0.83, 1.3))]

    def bent(u, v):
        Q, height = at(u, v)
        dent = sum(np.sin(2 * np.pi * k * u + p + 1.3 * np.sin(2 * np.pi * m * v + q)) for k, m, p, q in waves) / 2.2
        return Q + np.stack([0 * u, px * dent, 0.35 * px * np.roll(dent, 1, 0) * v], -1) * np.clip((v - start) / 0.3, 0, 1)[..., None], height + 0.25 * dent
    return bent, n


def pleat(u, count):
    """A68: uneven small folds round the skirt, -1 .. 1"""
    k = 2 * np.pi * count * u
    return np.sin(k + 1.5 * np.sin(2 * np.pi * 7 * u) + 1.1 * np.sin(2 * np.pi * 17 * u + 2)) * (0.75 + 0.25 * np.sin(2 * np.pi * 11 * u + 1))


def traced(t, pr, row, wide):
    """the same function for a hem that is drawn point by point: trace = {view: [[column, row, px outwards], ...]} in the
    order of the angle; the side view also stands for her right side. Without the third number: the higher, the further out"""
    pts = {}
    for view, q in t['trace'].items():
        if view == 'turn':  # in place of the side view: angle, row, px outwards
            pts['side'] = np.array(q, float)[:, [0, 2, 1]]
            continue
        q = np.array([(*p, t['swing'] * (t['level'][view] - p[1]))[:3] for p in q], float)
        r = pr[-1, 1] + q[:, 2]
        if view == 'side':
            a = np.degrees(np.arccos((axis(q[:, 1], 'side') - q[:, 0]) / (r * axis(q[:, 1], 'ratio'))))
        else:
            a = np.degrees(np.arcsin((q[:, 0] - (MID if view == 'front' else spec['back'])) / r)) + (180 if view == 'back' else 0)
        pts[view] = np.c_[a, q[:, 2], q[:, 1]]
    none = np.zeros((0, 3))  # "turn" alone: from the front to the back, her right side is the same
    P = np.vstack([pts.get('front', none), pts['side'], pts.get('back', none), pts['side'][::-1] * [-1, 1, 1] + [360, 0, 0]])
    step = np.diff(np.vstack([P, P[:1] + [360, 0, 0]]), axis=0) * [np.radians(pr[-1, 1]), 1, 1]
    s = np.r_[0, np.cumsum(np.linalg.norm(step, axis=1))]
    s /= s[-1]
    P[:, 0] -= 360 * s[:-1]
    hem = CubicSpline(s, np.vstack([P, P[:1]]), bc_type='periodic')
    grid = np.arange(2048) / 2048  # at the top the cloth is gathered evenly: the angle without its folds
    root = ndi.gaussian_filter1d(hem(grid)[:, 0], t.get('root', 0.02) * 2048, mode='wrap')
    most = np.abs(P[:, 1]).max()
    if 'tall' in t:  # another profile where the cloth stands up; the hem says which: `profile` at its last row, `tall` at its own
        tall = np.array(t['tall'], float)
        arc = np.r_[0, np.cumsum(np.hypot(*np.diff(tall, axis=0).T))]
        row2, wide2 = (PchipInterpolator(arc / arc[-1], tall[:, k]) for k in (0, 1))

    def at(u, v):
        d, out, low = np.moveaxis(hem(u), -1, 0)
        if 'pleats' in t:  # small folds of the frill, where the hem hangs low: number round the skirt, px, from v, row
            count, px, start, row0 = t['pleats']
            wave = (pleat(u, count) if 'gathers' in t else np.sin(2 * np.pi * count * u + 0.9 * np.sin(2 * np.pi * 7 * u))) * np.clip((low - row0) / 6, 0, 1)
            out, low = out + px * wave * np.clip((v - start) / (1 - start), 0, 1), low - 0.6 * px * wave
        top, w = np.interp(u, grid, root, period=1), v ** t['gather']
        deg = top + (d - top) * v ** t.get('spread', 1.0) + 360 * u
        if 'tall' in t:
            k = np.clip((low - pr[-1, 0]) / (tall[-1, 0] - pr[-1, 0]), 0, 1)
            end = pr[-1, 0] + k * (tall[-1, 0] - pr[-1, 0])
            return np.stack([deg, wide(v) + k * (wide2(v) - wide(v)) + out * w, row(v) + k * (row2(v) - row(v)) + (low - end) * v ** 1.5], -1), out / most * w
        return np.stack([deg, wide(v) + out * w, row(v) + (low - pr[-1, 0]) * v ** 1.5
                         + t.get('drop', 0) * np.maximum(np.cos(np.radians(deg)), 0)], -1), out / most * w
    return at


def shade(at, h, sign):
    """light on a tier, texel by texel, about 0 dark .. 1 bright; sign -1: seen from inside. The light turns with the
    angle, as every view of the turnaround has it: from the upper left of whoever looks"""
    u, v = np.meshgrid((np.arange(UW) + 0.5) / UW, (np.arange(h) + 0.5) / h)
    e = 4e-4
    Q, height = at(u, v)
    n = unit(np.cross(model(at(u, np.minimum(v + 0.01, 1))[0]) - model(at(u, np.maximum(v - 0.01, 0))[0]),
                      model(at((u + e) % 1, v)[0]) - model(at((u - e) % 1, v)[0])))
    a = np.radians(Q[..., 0])
    ahead, left = np.stack([np.sin(a), 0 * a, np.cos(a)], -1), np.stack([-np.cos(a), 0 * a, np.sin(a)], -1)
    light = unit(0.75 * ahead + [0, 0.5, 0] + 0.3 * left)
    s = 0.5 + 0.5 * sign * (n * light).sum(-1) + sign * spec['shadow'] * height
    s = ndi.gaussian_filter1d(s, 5, axis=1, mode='wrap')
    return u, v, s


def rank(s, hidden=0.0):
    """0 .. 1 by the share of the tier that is darker: with the stops of the drawing it gets the drawing's own tones.
    hidden: share of the height that is under another tier and does not count"""
    q = np.linspace(0, 1, 201)
    return np.interp(s, np.quantile(s[int(hidden * len(s)):], q) + q * 1e-6, q)


def ramp(x, stops):
    p, c = [s[0] for s in stops], np.array([s[1] for s in stops], float)
    return np.stack([np.interp(x, p, c[:, k]) for k in range(3)], -1)


def over(img, colour, w):
    return img + (np.array(colour, float) - img) * np.clip(w, 0, 1)[..., None]


def cloth_px(at, h, v0):
    """px along the cloth at the height v0 by texel column, and the whole length; px from the hem by texel"""
    q = model(at(np.linspace(0, 1, UW + 1), np.full(UW + 1, v0))[0]) * S
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    u, v = np.meshgrid((np.arange(0, UW, 8) + 0.5) / UW, np.linspace(0, 1, 33))
    d = np.linalg.norm(np.diff(model(at(u, v)[0]) * S, axis=0), axis=-1)
    down = np.vstack([np.zeros(d.shape[1]), np.cumsum(d, 0)])
    down = np.stack([np.interp((np.arange(h) + 0.5) / h, v[:, 0], c) for c in down.T], 1)
    long = d.sum(0)
    fine = lambda a: np.stack([np.interp(np.arange(UW), np.arange(0, UW, 8) + 4, r, period=UW) for r in a])
    return (s[1:] + s[:-1]) / 2, s[-1], fine(long - down)


def lace(img, s, whole, y, spec_):
    """a lace band: s px along, y px down from its middle; outlined scallops, a net with holes, a solid line in the middle"""
    n = round(whole / spec_['every'])
    p = s * n / whole  # scallops
    wave = lambda f, a: np.abs(np.sin(np.pi * (p * f + a)))
    low = spec_['low'] * (0.62 + 0.38 * (1 - wave(1, 0)) ** 0.8) + 0.9 * wave(5, 0)
    high = spec_['high'] * (0.62 + 0.38 * (1 - wave(1, 0.5)) ** 0.8) + 0.7 * wave(5, 0)
    edge = np.where(y > 0, low - y, high + y)
    inside = np.clip(edge / 0.5, 0, 1)
    w = whole / n
    q = (p % 1) * w - w / 2
    # threads: two crossing nets and an oval flower in every scallop
    a, b = p * w / 4.5 + y / 5, p * w / 4.5 - y / 5
    net = np.minimum(np.abs((a + 0.5) % 1 - 0.5), np.abs((b + 0.5) % 1 - 0.5)) * 4
    flower = np.abs(np.hypot(((q + w / 2) % w - w / 2) / 1.15, y - 0.5 * spec_['low']) - 0.24 * spec_['low'])
    dots = np.hypot((q + w / 2) % w - w / 2, y - 0.5 * spec_['low'])
    if 'holes' in spec_:
        deep = spec_.get('scallop', 0.38)
        low, high = (spec_[n_] * (1 - deep + deep * (1 - wave(1, a_)) ** 0.8) + b_ * wave(5, 0) for n_, a_, b_ in (('low', 0, 0.9), ('high', 0.5, 0.7)))
        edge = np.where(y > 0, low - y, high + y)
        inside = np.clip(edge / 0.5, 0, 1)
        # A69: a fine net: round holes in rings about the root of every scallop [apart, radius], thin outline, a cord
        gap, big = spec_['holes']
        far = np.hypot(q, y)
        ring = np.maximum(np.round(far / gap), 1)
        count = np.maximum(np.round(np.pi * ring * 0.93), 2)
        turn = np.arctan2(np.abs(y), q) / np.pi * count + 0.5 * (ring % 2)
        off = np.hypot(far - ring * gap, (turn % 1 - 0.5) * np.pi / count * far * 0.94)
        size = big * (1 + 0.3 * np.sin(2.4 * ring + 1.7 * np.floor(turn)))
        cord = spec_.get('cord', 1.9)
        hole = np.clip((size - off) / 0.7 + 0.5, 0, 1) * np.clip((edge - spec_.get('rim', 1.2)) / 0.6, 0, 1) * np.clip((np.abs(y) - cord - 0.4) / 0.6, 0, 1)
        img = over(img, img * spec_.get('ground', [1.04, 1.04, 0.98]), inside)
        img = over(img, spec_.get('thread', (55, 43, 50)), inside * (1 - hole) * spec_.get('dense', 0.9))
        img = over(img, (45, 38, 41), np.clip((cord - np.abs(y)) / 0.6 + 0.5, 0, 1))
        return over(img, (82, 72, 74), 0.6 * np.clip(1.2 - np.abs(y + 0.35 * cord) / 0.7, 0, 1) * (0.6 + 0.4 * np.sin(2 * np.pi * s / 1.9)))
    if 'petals' in spec_:  # holes like petals round the root of every scallop, below and above the line
        far, turn = np.hypot(q, y), np.arctan2(np.abs(y), q)
        hole = 0
        for count, side, reach in ((spec_['petals'], y > 0, low), (spec_['petals'] - 2, y < 0, high)):
            k = turn / np.pi * count
            across = np.abs(k % 1 - 0.5) * np.pi / count * far
            for a0, a1, fat in ((0.24, 0.52, 0.62), (0.6, 0.86, 0.5)):
                k_ = (k + (0.5 if a0 > 0.5 else 0)) % 1
                across = np.abs(k_ - 0.5) * np.pi / count * far
                middle, half = (a0 + a1) / 2 * reach, (a1 - a0) / 2 * reach
                petal = 1 - np.hypot((far - middle) / half, across / np.maximum(fat * np.pi / count * far * 0.62, 0.3))
                hole = np.maximum(hole, np.clip(petal * 2.2, 0, 1) * side)
        thread = np.maximum.reduce([0.93 * (1 - hole), np.clip(1.9 - edge / 0.9, 0, 1), np.clip(2.6 - np.abs(y) / 1.0, 0, 1)])
        img = over(img, img * [0.8, 0.72, 0.74], inside)
        img = over(img, (46, 33, 37), inside * thread)
        return over(img, (74, 60, 64), 0.5 * np.clip(1.3 - np.abs(np.abs(y) - 1.2) / 0.35, 0, 1))
    thread = np.maximum.reduce([np.clip(1.7 - net / 0.6, 0, 0.92), np.clip(1.8 - flower / 0.7, 0, 1), np.clip(1.9 - edge / 0.9, 0, 1),
                                np.clip(1.6 - dots / 0.9, 0, 1), np.clip(2.6 - np.abs(y) / 1.0, 0, 1)])
    img = over(img, img * [0.8, 0.72, 0.74], inside)
    img = over(img, (46, 33, 37), inside * thread)
    return over(img, (74, 60, 64), 0.5 * np.clip(1.3 - np.abs(np.abs(y) - 1.2) / 0.35, 0, 1))


def belt(img, s, whole, y, high):
    """red and black panels with red piping: s px along, y px up from the lower edge"""
    n = round(whole / 34)
    q = s * n / whole % 1 * whole / n
    red, black = COLOURS['red'][4][1], (36, 28, 31)
    box = lambda a, b: np.minimum(np.minimum(q - a, b - q), np.minimum(y - 4.5, high - 4.5 - y))
    img = over(img, (112, 38, 50), (0.9 + box(1.5, 11.5)) * 1.0)
    img = over(img, red, 0.9 * (box(1.5, 11.5) - 0.9) / 1.6)
    img = over(img, (104, 34, 46), 1.5 - np.abs(box(14.5, 32)) / 0.6)
    d = np.minimum(np.abs((q - 23.2) * 0.9 - (y - high / 2)), np.abs((q - 23.2) * 0.9 + (y - high / 2))) / 1.35
    img = over(over(img, black, np.clip(1.6 - d / 0.8, 0, 1) * (box(14.5, 32) > 0)), (150, 52, 68), np.clip(1.3 - d / 0.5, 0, 1) * (box(14.5, 32) > 0))
    for a in (2.2, high - 2.2):
        img = over(over(img, black, 1.8 - np.abs(y - a) / 0.8), (164, 56, 72), 1.4 - np.abs(y - a) / 0.55)
    return img


def panels(img, deg, y, high, spec_):
    """A62, the belt as drawn: red panels and panels of black lace with red piping by their place round the body.
    deg: angle, about a px; y px up from the lower edge; spec_ = [[from, to, "red" or "lace"], ...] from the front to the back"""
    a = np.abs((deg + 180) % 360 - 180)
    red, pipe = COLOURS['red'][4][1], (158, 54, 69)
    for a0, a1, kind in [q for q in spec_ if q[2] != 'black']:
        w, h = (a1 - a0) / 2, high / 2 - 2.4  # box with round corners
        x, z = np.abs(a - (a0 + a1) / 2) - w + 2.5, np.abs(y - high / 2 - 0.6) - h + 2.5
        d = 2.5 - np.hypot(np.maximum(x, 0), np.maximum(z, 0)) - np.minimum(np.maximum(x, z), 0)
        if kind == 'red':
            img = over(img, (96, 32, 43), (d + 0.8) / 0.8)
            img = over(img, np.array(red) * (0.8 + 0.22 * np.clip(y / high, 0, 1) - 0.12 * np.abs(a - (a0 + a1) / 2) / w)[..., None], d / 1.5)
        elif kind == 'net':  # A68: plain black lace
            net = np.minimum(np.abs(((a + y) / 2.2) % 1 - 0.5), np.abs(((a - y) / 2.2) % 1 - 0.5)) * 2.2
            img = over(img, (50, 41, 45), d / 0.6)
            img = over(img, (70, 59, 64), 0.6 * np.clip(1.3 - net / 0.35, 0, 1) * (d > 0))
            bone = np.abs((a - a0) / (a1 - a0) * 4 % 1 - 0.5) * (a1 - a0) / 4
            img = over(img, (104, 90, 94), 0.3 * np.clip(1.4 - bone / 0.35, 0, 1) * (d > 1))
            img = over(over(img, (60, 24, 31), 1.7 - np.abs(d) / 0.7), pipe, 1.3 - np.abs(d) / 0.55)
        else:
            net = np.minimum(np.abs(((a + y) / 2.6) % 1 - 0.5), np.abs(((a - y) / 2.6) % 1 - 0.5)) * 2.6
            img = over(img, (52, 42, 46), d / 0.6)
            img = over(img, (86, 73, 78), 0.55 * np.clip(1.3 - net / 0.35, 0, 1) * (d > 0))
            bone = np.abs((a - a0) / (a1 - a0) * 4 % 1 - 0.5) * (a1 - a0) / 4
            img = over(img, (112, 98, 102), 0.6 * np.clip(1.4 - bone / 0.35, 0, 1) * (d > 1))
            img = over(img, (60, 24, 31), 1.9 - np.abs(d) / 0.8)
            img = over(img, pipe, 1.6 - np.abs(d) / 0.7)
    img = over(img, (60, 24, 31), 1.9 - np.abs(y - 1.6) / 0.95)
    img = over(img, pipe, 1.6 - np.abs(y - 1.6) / 0.85)
    for a0, a1, kind in spec_:  # A66: black cloth in the place of the belt, where only a gap of the bow shows it
        if kind == 'black':
            img = over(img, (34, 25, 28), np.broadcast_to(np.minimum(a - a0, a1 - a) / 2 + 1, y.shape))
    return img


def drawn(t, at, u, v, up, img):
    """A69: the tones of the drawing on the cloth, where one of its views shows this tier (args.ids: tonecheck.py --mesh for
    this input, which piece a pixel of the model shows and where the cloth hangs once the springs rest); smoothed along the
    folds. Elsewhere the computed ones, as light as their surroundings"""
    k = t['drawn']
    q = at(u, v)[0]
    a = np.radians(q[..., 0])
    px = 2 * np.pi * np.median(q[..., 1]) / UW, np.median(up[0]) / len(up)  # px per texel, along and down
    X, Y, Z = stand(t, u, v)
    flat = lambda face: np.clip((face - 0.25) / 0.75, 0, 1)
    turn = np.radians(k.get('turn', 45))  # from here on the side view counts more than the front view
    even = (flat(np.cos(turn)) / flat(np.sin(turn))) ** k.get('sharp', 12)
    total, weight, have = 0, 0, 0
    free = np.ones_like(up)
    if 'lace' in t:
        free = 1.0 * ((up < t['lace']['up'] - t['lace']['low'] - 1.5) | (up > t['lace']['up'] + t['lace']['high'] + 1.5))
    for view, across, face in (('front', X, np.cos(a)), ('back', -X, -np.cos(a)), ('side', -Z, np.sin(a)), ('other side', -Z, -np.sin(a))):
        w = views[view.split()[-1]]
        L, m = tones(view.split()[-1], t)
        spot = [w['bot'] - Y * (w['bot'] - w['top']) - 0.5, w['cx'] + across * (w['bot'] - w['top']) - 0.5]
        w = ndi.map_coordinates(m, spot, order=1)
        s = ndi.map_coordinates(L, spot, order=1) / np.maximum(w, 0.05)
        w = np.where(w > 0.3, w, 0) * np.clip((face - 0.25) / 0.1, 0, 1) * free
        have = np.maximum(have, w)
        w = w * flat(face) ** k.get('sharp', 12) * (even if 'side' in view else 1)
        total, weight = total + w * s, weight + w
    s = np.where(weight > 0, total / np.maximum(weight, 1e-30), 0)
    mine = np.interp(ndi.gaussian_filter(img, (0.5, 0.5, 0)) @ [0.299, 0.587, 0.114], GREY[t['colour']], TONE[t['colour']])
    blur = lambda x, du, dv: ndi.gaussian_filter1d(ndi.gaussian_filter1d(x, du / px[0], axis=1, mode='wrap'), dv / px[1], axis=0, mode='nearest')
    diff, left, out = (s - mine) * have, 1.0, 0
    off = np.degrees(np.arcsin(np.abs(np.sin(a)))) - k.get('turn', 45)
    trust_here = 1 - k.get('own', 0.8) * np.exp(-(off / k.get('seam', 12)) ** 2)  # between two views: the folds of the model
    du, dv = k.get('blur', [0.7, 2.5])
    for grow, trust in ((1, 0.5), (2.5, 0.35), (7, 0.2), (25, 0.02)):  # from the closest pixels, then from further and further away
        b = blur(have, du * grow, dv * grow)
        c = left * np.clip(b / trust, 0, 1) * (trust_here if grow < 5 else 1)
        low_ = blur(mine * have, du * grow, dv * grow) / np.maximum(b, 1e-6) if grow == 1 else 0
        fresh = blur(s * have, du * grow, dv * grow) / np.maximum(b, 1e-6) + k.get('fine', 0.3) * (mine - low_) - mine if grow == 1 \
            else blur(diff, du * grow, dv * grow) / np.maximum(b, 1e-6)
        out, left = out + c * fresh, left - c
    tone = np.clip(mine + out, TONE[t['colour']][0], TONE[t['colour']][-1])
    c = np.array([s_[1] for s_ in COLOURS[t['colour']]], float)
    return np.stack([np.interp(tone, TONE[t['colour']], c[:, j]) for j in range(3)], -1)


def stand(t, u, v):
    """where the cloth of the old tier hangs while she stands (the grid of a tier is the same as long as its shape is)"""
    dump = json.loads((Path(args.ids) / 'colour' / 'springcheck.json').read_text())['dumps']['stand'][MESH]
    P = np.reshape(dump, (-1, 3))[piece == t['old'][0]].reshape(t['rows'] + 1, -1, 3)
    return [ndi.map_coordinates(P[..., j], [v * t['rows'], u * (P.shape[1] - 1)], order=1, mode='nearest') for j in range(3)]


@functools.lru_cache(None)
def pictures():
    lab = rgb2lab(np.asarray(Image.open(args.ref).convert('RGB')) / 255.)
    code = {}
    for view in ('front', 'side', 'back'):
        w = views[view]
        size, im = w['bot'] - w['top'], Image.open(Path(args.ids) / 'ids' / f'{view}.png').convert('RGB')
        k = im.size[1] / (1.04 * size)
        x, y = (np.arange(lab.shape[1]) + 0.5 - w['cx']) * k + im.size[0] / 2, (np.arange(lab.shape[0]) + 0.5 - w['bot'] + 1.02 * size) * k
        c = np.asarray(im).astype(int)[np.clip(y, 0, im.size[1] - 1).astype(int)][:, np.clip(x, 0, im.size[0] - 1).astype(int)]
        c[:, (x < 0) | (x >= im.size[0])] = 0
        exact = (np.abs((c - 8) % [12, 16, 16]) < 1).all(-1)
        code[view] = np.where(exact, (c[..., 0] - 8) // 12 * 256 + (c[..., 1] - 8) // 16 + 16 * ((c[..., 2] - 8) // 16), -1)
    return lab, code


def cloth(t):
    lab, _ = pictures()
    c = np.hypot(lab[..., 1], lab[..., 2])
    return (c > 24) & (lab[..., 0] < 60) if t['colour'] == 'red' else (c < 16) & (lab[..., 0] < 52)


def tones(view, t):
    """lightness of the drawing where the view shows this tier and cloth of its colour, times the mask; the mask"""
    lab, code = pictures()
    mesh = next(i for i, m in enumerate(g.d['meshes']) if m['name'] == MESH)
    m = code[view] == mesh * 256 + t['old'][0]
    m = ndi.binary_erosion(m, iterations=t['drawn'].get('in', 1))
    m &= ndi.binary_erosion(cloth(t), np.ones((2, 2)))
    return ndi.gaussian_filter(lab[..., 0] * m, 0.45), ndi.gaussian_filter(1.0 * m, 0.45)


AN, R0, RN, SOFT = 720, 270, 220, 2.5  # half degrees; rows; px
COLOURS = {k: [(s[0], s[1:]) for s in v] for k, v in spec['colours'].items()}
TONE = {k: rgb2lab(np.array([[c for _, c in v]]) / 255.)[0, :, 0] for k, v in COLOURS.items()}
GREY = {k: np.array([c for _, c in v]) @ [0.299, 0.587, 0.114] for k, v in COLOURS.items()}
rng = np.random.default_rng(51)


def paint(t, at, h):
    u, v, s = shade(at, h, 1)
    # creases where the cloth is gathered, dying away downwards
    f, (low, high) = np.fft.rfftfreq(UW, 1 / UW), t.get('creases', (20, 90))  # how many round the skirt
    crease = np.fft.irfft(np.fft.rfft(rng.normal(size=UW)) * (f > low) * np.exp(-(f / high) ** 2), UW)
    s = s + t.get('crease', 0.07) * crease / crease.std() * (1 - v) ** 0.7
    s = s - t.get('under', 0.3) * np.exp(-v / t.get('under_v', 0.12))  # shade of the tier above
    if 'beside' in t:  # shade beside and under a lobe that stands further out: how much, reach in degrees, px that count full
        much, reach, full = t['beside']
        q = at(u, v)[0]
        i = np.clip(np.round((q[..., 2] - R0) * 2).astype(int), 0, 2 * RN - 1), np.round(q[..., 0] * 2).astype(int) % AN
        far = np.zeros((2 * RN, AN))
        np.maximum.at(far, i, q[..., 1])
        far = ndi.grey_closing(far, (5, 3), mode=('nearest', 'wrap'))
        far = ndi.gaussian_filter(np.maximum(ndi.maximum_filter1d(far, int(reach * 4) | 1, axis=1, mode='wrap'), far), (2, reach), mode=('nearest', 'wrap'))
        s = s - much * ndi.gaussian_filter(np.clip((far[i] - q[..., 1] - 1) / full, 0, 1), (1, 4), mode=('nearest', 'wrap'))
    img = ramp(rank(s, t.get('hidden', 0)) ** t.get('dark', 1) * t.get('most', 1), COLOURS[t['colour']])
    along, whole, up = cloth_px(at, h, t.get('at', 0.8))
    low = at(np.arange(UW) / UW + 0.5 / UW, np.ones(UW))[0][:, 2]
    if args.ids and t.get('drawn'):
        img = shaded(t, at, u, v, up, low, img)
        img = drawn(t, at, u, v, up, img)
    return trimmed(t, at, u, v, along, whole, up, low, img)


def trimmed(t, at, u, v, along, whole, up, low, img):
    """lines, belt and lace; without a drawing to take the tones from (A69) then the shades"""
    for px, wide, colour, much, *more in t.get('lines', []):  # more: row, share: where the hem hangs lower, the line stays up
        px = px + more[1] * np.maximum(low - more[0], 0) if more else px
        img = over(img, colour, much * (1.5 - np.abs(up - px) / wide))
    if t.get('belt'):
        img = belt(img, along[None], whole, up, up[0] + 0.5)
    if 'panels' in t:
        img = panels(img, at(u, v)[0][..., 0], up, up[0] + 0.5, t['panels'])
    if 'lace' in t:
        k = t['lace']
        img = lace(img, along[None], whole, k['up'] - up, k)
    return img if args.ids and t.get('drawn') else shaded(t, at, u, v, up, low, img)


def shaded(t, at, u, v, up, low, img):
    if 'gathers' in t:  # A68: the strip below the red line is gathered there: how dark the valleys, how dark below the line, px from the hem to the line
        much, top, high = t['gathers']
        count, line = t['pleats'][0], high + 0.6 * np.maximum(low - 366, 0)
        fine = 0.5 - 0.5 * np.sin(2 * np.pi * count * 2.3 * u + 2.1 * np.sin(2 * np.pi * count / 4.1 * u))
        near = np.clip(up / line, 0, 1) * np.clip((line - up) / 1.2, 0, 1)
        img = over(img, img * [0.34, 0.3, 0.32], much * np.clip(0.35 - 0.8 * pleat(u, count), 0, 1) * near ** 0.5)
        img = over(img, img * [0.34, 0.3, 0.32], top * (fine * near ** 3 + 0.8 * np.exp(-((line - up - 1.5) / 1.6) ** 2) * (up < line)))
    if 'contact' in t:  # A68: shade close below the hem of the tiers above, along its waves: how much, px, how much of it further down, px
        much, reach, far, wide = t['contact']
        q = at(u, v)[0]
        gap = ndi.distance_transform_edt(~np.pad(seen, ((0, 0), (AN // 4, AN // 4)), 'wrap'))[:, AN // 4:-AN // 4]
        gap = np.where(np.maximum.accumulate(seen, 0), gap, 99)  # only below a hem
        w = np.maximum(much * np.exp(-(gap / reach) ** 1.5), far * np.exp(-(gap / wide) ** 1.5))
        w = ndi.gaussian_filter(w, (0.8, 1.2), mode=('nearest', 'wrap'))
        i = np.clip(q[..., 2] - R0, 0, RN - 1), q[..., 0] * 2 % AN
        img = over(img, img * [0.2, 0.15, 0.17], ndi.map_coordinates(w, i, order=1, mode='grid-wrap'))
    if 'cast' in spec:  # A66: shade of the bows on the cloth under and below them
        q = at(u, v)[0]
        i = np.clip(q[..., 2] - R0, 0, RN - 1), q[..., 0] * 2 % AN
        img = over(img, img * [0.3, 0.25, 0.28], ndi.map_coordinates(shadow, i, order=1, mode='grid-wrap'))
    return img


# --- what lies over a tier: by angle and row, the least half width of the bows and the tiers outside it -----------------
prim = g.mesh(MESH)['primitives'][0]
piece = g.pieces(MESH)
old = {k: np.array(g.view(i)) for k, i in prim['attributes'].items()}
cover = np.full((RN, AN), 999.0)
seen = np.zeros((RN, AN), bool)  # A68: where the tiers above hang, by row and angle


def polar(P):
    """mesh frame -> angle, half width, row"""
    P = P + OFF
    row = fv['bot'] - P[..., 1] * S
    x = (P[..., 0] - x0) * S
    z = (axis(row, 'side') - (sv['cx'] - (P[..., 2] + fx['side']) * SS)) / axis(row, 'ratio')
    return np.stack([np.degrees(np.arctan2(x, z)), np.hypot(x, z), row], -1)


def lay(Q):
    """put points over what comes next"""
    i, j = np.round(Q[..., 2] - R0).astype(int).ravel(), np.round(Q[..., 0] * 2).astype(int).ravel() % AN
    ok = (i >= 0) & (i < RN)
    m = np.full((RN, AN), 999.0)
    np.minimum.at(m, (i[ok], j[ok]), Q[..., 1].ravel()[ok])
    cover[:] = np.minimum(cover, ndi.minimum_filter(m, 3, mode=('nearest', 'wrap')))


def ease(slope):
    """the least half width with its surroundings: it grows by `slope` px per px away from a cover"""
    cone = -slope * np.hypot(*np.mgrid[-1:2, -1:2] * np.array([1, 1.25])[:, None, None])
    m = np.pad(cover, ((1, 1), (0, 0)), constant_values=999)
    for _ in range(50):
        m = ndi.grey_erosion(m, structure=cone, mode='wrap')
        m[[0, -1]] = 999
    m = np.minimum(m[1:-1], 200)  # no steps where a fold of the tier outside ends
    return ndi.gaussian_filter(np.minimum(m, ndi.gaussian_filter(m, 5, mode=('nearest', 'wrap'))), 1.5, mode=('nearest', 'wrap'))


def under(Q, room):
    """keep points inside what covers them, easing in around it; the layers of a fold stay in their order"""
    lim = ndi.map_coordinates(eased, [np.clip(Q[..., 2] - R0, 0, RN - 1), Q[..., 0] * 2 % AN], order=1, mode='grid-wrap') - room
    x = Q[..., 1] - lim
    return np.stack([Q[..., 0], np.where(x > -SOFT, lim - SOFT ** 2 / (np.maximum(x, -SOFT) + 2 * SOFT), Q[..., 1]), Q[..., 2]], -1)


idx = np.array(g.view(prim['indices'])).reshape(-1, 3)
for k, limit in spec.get('tuck', {}).items():  # corset and belt end inside the ruffle between them
    m = piece == int(k)
    Q = polar(old['POSITION'][m].astype(float))
    Q[:, 1] = np.minimum(Q[:, 1], np.interp(Q[:, 2], *np.array(limit, float).T, left=999))
    old['POSITION'][m] = model(Q)
if 'over' in spec:
    outer = [old['POSITION'][idx[piece[idx[:, 0]] == k]] for k in spec['over']]
else:  # whole meshes
    prims = [g.mesh(m)['primitives'][0] for m in spec['over_mesh']]
    outer = [np.array(g.view(q['attributes']['POSITION']))[np.array(g.view(q['indices'])).reshape(-1, 3)] for q in prims]
for f in outer:  # corners and middles of the faces
    f = f.astype(float)
    lay(polar(np.concatenate([f.reshape(-1, 3), f.mean(1), *(0.5 * (f[:, a] + f[:, b]) for a, b in ((0, 1), (1, 2), (2, 0)))])))

if 'cast' in spec:
    ahead = 0.5 + 0.5 * np.clip(3 * np.cos(np.radians(np.arange(AN) / 2)), -1, 1)
    much, reach = (a * ahead + b * (1 - ahead) for a, b in zip(spec['cast']['front'], spec['cast']['back']))
    shadow = np.zeros((RN, AN))
    for k in range(int(3 * reach.max())):
        shadow[k:] = np.maximum(shadow[k:], (cover < 900)[:RN - k] * much * np.exp(-(k / reach) ** 2))
    shadow = ndi.gaussian_filter(shadow, (1.5, 2), mode=('nearest', 'wrap'))

tiles, parts = [], []
for t in spec['tiers']:
    at, n = tier(t)
    room, eased = t.get('room', 1.5), ease(t.get('slope', spec['slope']))
    h = t['tex']
    tiles.append((t['name'], paint(t, at, h)))
    m = t.get('columns', n * t.get('steps', 0))
    u, v = np.meshgrid(np.linspace(0, 1, m + 1), np.linspace(0, 1, t['rows'] + 1))
    parts.append((t['name'], under(at(np.where(u == 1, 0, u), v)[0], room), u, v, False, t))
    # inside
    u, v, s = shade(at, 24, -1)
    if 'inside_crease' in t:  # small pleats and a dark root on the side that shows where the cloth stands up: how much, how many
        much, many = t['inside_crease']
        wave = np.sin(2 * np.pi * many * u[:1] + 2.2 * np.sin(2 * np.pi * many / 5.3 * u[:1]) + 1.7 * np.sin(2 * np.pi * many / 2.9 * u[:1]))
        s = s + much * wave * np.clip(1.3 - v, 0, 1) - 0.35 * np.exp(-np.maximum(v - t['inside_from'], 0) / 0.2)
    dull = ramp(rank(s) * t.get('inside_most', 1), COLOURS[t.get('inside', 'inside')])
    if 'rim' in t:  # the edge of the cloth catches light: colour, how much
        dull = over(dull, t['rim'][0], t['rim'][1] * np.clip((v - 0.93) / 0.03, 0, 1))
    tiles.append((t['name'] + ' inside', dull))
    m = t['columns'] // 2 if 'columns' in t else n * max(4, t['steps'] // 2)
    u, v = np.meshgrid(np.linspace(0, 1, m + 1), np.linspace(t.get('inside_from', 0.4), 1, 4))
    parts.append((t['name'] + ' inside', under(at(np.where(u == 1, 0, u), v)[0], room) - np.array([0, 0.4, 0]), u, v, True, t))
    if t.get('casts', True):
        q = under(at(*np.meshgrid(np.arange(UW) / UW, np.linspace(0, 1, 120)))[0], room)
        seen[np.clip(np.round(q[..., 2] - R0).astype(int), 0, RN - 1), np.round(q[..., 0] * 2).astype(int) % AN] = True
        seen = ndi.binary_closing(np.pad(seen, ((0, 0), (4, 4)), 'wrap'), np.ones((3, 3)))[:, 4:-4] | seen
    if t.get('covers', True):
        lay(under(at(*np.meshgrid(np.arange(UW) / UW, np.linspace(0, 1, 120)))[0], room))

# --- atlas --------------------------------------------------------------------------------------------------------------
AH = sum(len(t) + 4 for _, t in tiles)
AH += -AH % 16
atlas, place, y = np.zeros((AH, UW, 3)), {}, 2
for n, t in tiles:
    atlas[y - 2:y + len(t) + 2] = np.pad(t, ((2, 2), (0, 0), (0, 0)), 'edge')
    place[n] = (y, len(t))
    y += len(t) + 4
img = Image.fromarray(np.clip(atlas, 0, 255).round().astype(np.uint8))
if args.atlas:
    img.save(args.atlas)
jpg = io.BytesIO()
img.save(jpg, 'JPEG', quality=90)

# --- weights of the tiers that go ---------------------------------------------------------------------------------------
joints = sorted(set(old['JOINTS_0'].ravel()))
dense = np.stack([(old['WEIGHTS_0'] * (old['JOINTS_0'] == j)).sum(1) for j in joints], 1)
centre = model(np.array([[0, 0, 400.0]]))[0]


def flat(P):
    """unrolled: px round the skirt and down (stretched: what is at one height moves together)"""
    a = np.arctan2(P[..., 0] - centre[0], (P[..., 2] - centre[2]) / 0.86)
    return np.stack([np.sin(a) * 140, np.cos(a) * 140, P[..., 1] * S * 2], -1)


V, F, UV, J, W = [], [], [], [], []
for name, Q, u, v, flip, t in parts:
    P = model(Q).reshape(-1, 3)
    f = quads(Q.shape[0], Q.shape[1] - 1)
    F.append((f[:, ::-1] if flip else f) + sum(map(len, V)))
    V.append(P)
    y0, h = place[name]
    UV.append(np.stack([u, (y0 + v * h) / AH], -1).reshape(-1, 2))
    src = np.isin(piece, t['old'])
    d, i = cKDTree(flat(old['POSITION'][src].astype(float))).query(flat(P), k=8)
    w = 1 / (d + 1.0) ** 2
    w = (dense[src][i] * w[..., None]).sum(1) / w.sum(1)[:, None]
    top = np.argsort(-w, 1, kind='stable')[:, :4]
    w = np.take_along_axis(w, top, 1)
    w = np.where(w < 1e-4, 0, w)
    J.append(np.where(w > 0, np.array(joints)[top], 0))
    W.append(w / w.sum(1, keepdims=True))
V, F, UV, J, W = (np.vstack(a) for a in (V, F, UV, J, W))

# --- the rest of the old mesh, without the pictures that are not used any more ------------------------------------------
if 'drop' in spec:
    gone = np.isin(piece, spec['drop'])
    used = old['TEXCOORD_0'][~gone]
    im = np.asarray(Image.open(io.BytesIO(g.image(MESH))).convert('RGB')).copy()
    rows = np.zeros(len(im), bool)
    for k in np.unique(piece[~gone]):
        r = old['TEXCOORD_0'][piece == k][:, 1] * len(im)
        rows[max(0, int(r.min()) - 4):int(r.max()) + 5] = True
    im[~rows] = im[rows].mean(0)
    pale = ndi.binary_dilation(im.min(-1) > 140, iterations=2) & rows[:, None]  # backdrop at the outlines of the bows
    im = im[tuple(ndi.distance_transform_edt(pale, return_distances=False, return_indices=True))]
    p = g.view(prim['attributes']['POSITION'], g.buf)
    p[:] = old['POSITION']
    del p
    b = io.BytesIO()
    Image.fromarray(im).save(b, 'JPEG', quality=93, subsampling=0)
    g.grow(MESH, gone, {k: v[:0] for k, v in old.items()}, np.zeros((0, 3), int))
    tex = g.d['materials'][g.mesh(MESH)['primitives'][0]['material']]['pbrMetallicRoughness']['baseColorTexture']
    tex['index'] = g.add_texture(MESH, b.getvalue())
    kept = f'kept of the old mesh {int((~gone).sum())} vertices, {len(b.getvalue()) // 1024} KB'
g.add_mesh(NEW, V, F, None, J, W, MESH, uv=UV, image=jpg.getvalue())
if 'drop' not in spec:
    g.drop(MESH)
    kept = MESH + ' is gone'
# the folds come nearer to the legs than the old tiers: the capsules in the thighs (radius at the end of the name) grow
for node in g.d['nodes']:
    head, _, tail = node.get('name', '').rpartition('_')
    if head.startswith('cap_in_Thigh') and tail.isdigit():
        node['name'] = f"{head}_{int(tail) + spec.get('legs', 0)}"
g.pack(textures='drop' not in spec)
g.save(args.out)
print(args.out, len(V), 'vertices,', len(F), 'faces, atlas', atlas.shape[:2], len(jpg.getvalue()) // 1024, 'KB;', kept)
