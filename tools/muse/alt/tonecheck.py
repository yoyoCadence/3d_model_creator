"""A69: how light and how colourful is every part of the model, compared with the drawing at the same place?

Every loose piece of every mesh gets its own flat colour (ids.glb), so that a render says which piece a pixel shows. The
pixels of a piece are then compared with the drawing's pixels at the same place: a pixel counts when the piece reaches at
least `--in` px around it and both pictures show the same kind of cloth there (red, black, skin). Pieces with fewer than
`--least` px in all views are left out, `--by mesh` puts the pieces of a mesh together.

Usage: python tonecheck.py turnaround.png model.glb workdir springs.bundle.js [--by mesh|piece] [--mesh "A41 boots"] [--csv out.csv]
Table: part, view, kind, px; L = median lightness (drawing, model), spread = L between 10 % and 90 % (drawing, model), a, b (drawing,
model), fine = standard deviation of L in detail finer than two px (drawing, model), score = px x difference in lightness: what a
correction could win. The head of the drawn side view is turned: give the output of headpose.py and --turn (without it the parts on
the head are compared at the wrong places in the side view).
"""
import argparse
import csv
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.color import rgb2lab

import refviews
from glbedit import Glb, linear

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('src')
ap.add_argument('work')
ap.add_argument('bundle')
ap.add_argument('--by', default='mesh', choices=['mesh', 'piece'])
ap.add_argument('--mesh')
ap.add_argument('--in', dest='inner', type=float, default=1.5)
ap.add_argument('--least', type=int, default=150)
ap.add_argument('--turn', action='store_true', help='play the clip TurnL of headpose.py for the side view: its head is turned by 20 degrees')
ap.add_argument('--fit', action='store_true', help='for tonefit.py: --turn, the side from the right too, and where every textured mesh hangs')
ap.add_argument('--placed', action='store_true', help='A77: the views as the parts were placed (refviews.placed); without it the side view is 1.8 px beside')
ap.add_argument('--csv')
args = ap.parse_args()
args.turn |= args.fit
work = Path(args.work)
work.mkdir(parents=True, exist_ok=True)

# --- a copy of the model with one flat colour per piece ------------------------------------------------------------------
g = Glb(args.src)
textured = {m['name']: list(m['primitives'][0]['attributes']) for m in g.d['meshes']}
names = []
for i, m in enumerate(g.d['meshes']):
    piece = g.pieces(m['name']) if len(m['primitives']) == 1 else None
    for k, p in enumerate(m['primitives']):
        n = g.d['accessors'][p['attributes']['POSITION']]['count']
        q = piece if piece is not None else np.full(n, k)
        q = np.minimum(q, 255)
        code = np.stack([np.full(n, 12 * i + 8), (q % 16) * 16 + 8, (q // 16) * 16 + 8], 1)
        p['attributes']['COLOR_0'] = g.add(np.c_[linear(code / 255), np.ones(n)].astype('<f4'), 34962)
        p['attributes'].pop('TEXCOORD_0', None)
    names.append(m['name'])
for m in g.d['materials']:
    m.get('pbrMetallicRoughness', {}).pop('baseColorTexture', None)
g.save(work / 'ids.glb')
VIEW = dict(front=0, side=90, back=180)
script = [dict(reset=True), dict(step=3)] + [dict(shot=v, yaw=a, y=0.5, h=0.52) for v, a in VIEW.items()] + [dict(dump='stand', meshes=[args.mesh])] * (args.mesh in names)
if args.turn:
    assert any(a.get('name') == 'TurnL' for a in g.d['animations']), 'the model has no clip TurnL: headpose.py'
    script = [a for a in script if a.get('shot') != 'side'] + [dict(play='TurnL'), dict(step=3), dict(shot='side', yaw=90, y=0.5, h=0.52)]
    script += [dict(dump='stand side', meshes=[args.mesh])] * (args.mesh in names)
if args.fit:
    drawn = [m['name'] for m in g.d['meshes'] if len(m['primitives']) == 1 and 'TEXCOORD_0' in textured.get(m['name'], ())]
    script = [a for a in script if 'dump' not in a]
    script.insert(4, dict(dump='stand', meshes=drawn))
    script += [dict(dump='stand side', meshes=drawn), dict(play='TurnR'), dict(step=3), dict(shot='mside', yaw=-90, y=0.5, h=0.52),
               dict(dump='stand mside', meshes=drawn)]
(work / 'shots.json').write_text(json.dumps(dict(scale=1, sharp=3, script=script)))
here = Path(__file__).parent
jobs = [subprocess.Popen(['node', here / 'springcheck.cjs', src, work / d, args.bundle, work / 'shots.json'], stdout=subprocess.DEVNULL)
        for src, d in ((args.src, 'colour'), (work / 'ids.glb', 'ids'))]
assert not any(j.wait() for j in jobs)

# --- compare -------------------------------------------------------------------------------------------------------------
_, views = refviews.load(args.ref)
views = refviews.placed(views) if args.placed else refviews.edges(views)
ref = Image.open(args.ref).convert('RGB')
rows = {}
for view in VIEW:
    v = views[view]
    size = v['bot'] - v['top']
    load = lambda d: Image.open(work / d / f'{view}.png').convert('RGB')
    W, H = load('ids').size
    k = H / (1.04 * size)  # screen px per px of the drawing
    top, wide = v['bot'] - 1.02 * size, W / k / 2
    draw = np.asarray(ref.transform((W, H), Image.Transform.EXTENT, (v['cx'] - wide, top, v['cx'] + wide, top + 1.04 * size), Image.Resampling.BICUBIC))
    draw, mine = (ndi.gaussian_filter(rgb2lab(np.asarray(a) / 255.), (0.5 * k, 0.5 * k, 0)) for a in (draw, load('colour')))
    code = np.asarray(load('ids')).astype(int)
    exact = (np.abs((code - 8) % [12, 16, 16]) < 1).all(-1)
    i, q = (code[..., 0] - 8) // 12, (code[..., 1] - 8) // 16 + 16 * ((code[..., 2] - 8) // 16)
    part = np.where(exact & (i < len(names)), i * 256 + (q if args.by == 'piece' else 0), -1)
    whole = part * (part >= 0) - (part < 0)
    r = int(round(args.inner * k)) * 2 + 1
    safe = (ndi.maximum_filter(whole, r) == ndi.minimum_filter(whole, r)) & (part >= 0)

    def kind(a):
        c, warm = np.hypot(a[..., 1], a[..., 2]), a[..., 0]
        return np.where((c > 22) & (warm < 62), 1, np.where((warm > 62) & (a[..., 1] > 2), 2, np.where(warm < 50, 0, 3)))
    A, B = kind(draw), kind(mine)
    step = max(1, int(k))  # one sample per px of the drawing
    grid = np.zeros_like(safe)
    grid[::step, ::step] = True
    for p in np.unique(part[safe]):
        name = names[p // 256] + (f' #{p % 256}' if args.by == 'piece' else '')
        if args.mesh and not name.startswith(args.mesh):
            continue
        here_ = safe & grid & (part == p)
        box = tuple(slice(max(0, s.start - 9 * step), s.stop + 9 * step) for s in ndi.find_objects(here_.astype(int))[0]) if here_.any() else None
        for c, colour in enumerate(('black', 'red', 'skin')):
            m = here_ & (B == c)
            ok = m & (A == c)
            if ok.sum() < 40:
                continue
            a, b = draw[ok], mine[ok]
            fine = []  # what is left when the light and dark over more than two px are taken away
            for picture, K in ((draw, A), (mine, B)):
                own = (part[box] == p) & (K[box] == c)
                even = ndi.gaussian_filter(picture[box][..., 0] * own, 2 * k) / np.maximum(ndi.gaussian_filter(1.0 * own, 2 * k), 1e-6)
                fine.append((picture[box][..., 0] - even)[ok[box]].std())
            rows[name, colour, view] = (int(ok.sum()), ok.sum() / m.sum(), *(f(x[:, 0]) for f in (np.median, lambda y: np.ptp(np.percentile(y, [10, 90]))) for x in (a, b)),
                                        *(np.median(x[:, j]) for j in (1, 2) for x in (a, b)),
                                        np.corrcoef(a[:, 0], b[:, 0])[0, 1], np.linalg.norm(a - b, axis=1).mean(), *fine)
total = {}
for (n, c, v), r in rows.items():
    total[n, c] = total.get((n, c), 0) + r[0]
score = {k: sum(r[0] * abs(r[3] - r[2]) for (n, c, v), r in rows.items() if (n, c) == k) for k in total}
print(f"{'part':34s}{'kind':6s}{'view':6s}{'px':>6s} same |  L draw  mine  diff | spread draw mine |  a draw mine |  b draw mine | corr  dE | fine draw mine | score")
for n, c in sorted(total, key=lambda k: -score[k]):
    if total[n, c] < args.least:
        continue
    for v in VIEW:
        if (n, c, v) in rows:
            x = rows[n, c, v]
            print(f'{n[:33]:34s}{c:6s}{v:6s}{x[0]:6d} {x[1]:4.2f} | {x[2]:6.1f}{x[3]:6.1f}{x[3] - x[2]:+6.1f} | {x[4]:9.1f}{x[5]:6.1f} |{x[6]:6.1f}{x[7]:6.1f}  |{x[8]:6.1f}{x[9]:6.1f}  |{x[10]:5.2f}{x[11]:5.1f} | {x[12]:9.1f}{x[13]:5.1f} |{x[0] * abs(x[3] - x[2]):7.0f}')
if args.csv:
    with open(args.csv, 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['part', 'kind', 'view', 'px', 'same', 'L_drawing', 'L_model', 'spread_drawing', 'spread_model', 'a_drawing', 'a_model', 'b_drawing', 'b_model', 'corr', 'dE', 'fine_drawing', 'fine_model'])
        w.writerows([n, c, v, x[0], *(round(float(y), 3) for y in x[1:])] for (n, c, v), x in rows.items())
