"""A47: at which angle does the head of a model look most like the head in the drawn side view?

Usage: python headturn.py turnaround.png NAME=DIR ... [--out r.json] [--board b.jpg]     # DIR: shots of spring_headturn.json

The shots are placed by their camera as in evaluate.py --camera and moved sideways by up to 16 px, since a turned head does
not say where its middle is. Scores over the face and the locks, below the bow: the headdress (A44) was made for a true side view.
"""
import json
import sys

import numpy as np
from PIL import Image, ImageDraw

import evaluate
import refviews

args = sys.argv[1:]
out = args.pop(args.index('--out') + 1) if '--out' in args else None
board = args.pop(args.index('--board') + 1) if '--board' in args else None
args = [a for a in args if a not in ('--out', '--board')]
evaluate.REF = args[0]
views = refviews.load(args[0])[1]
ref = evaluate.imgs('profilebody', 'ref')
BOX = (168, 72, 232, 146)
result = {}
ZOOM, SEEN = 4, (155, 0, 265, 160)  # of the board
rows = []


def tile(a, label):
    x0, y0, x1, y1 = SEEN
    t = Image.fromarray(a[y0:y1, x0:x1]).resize(((x1 - x0) * ZOOM, (y1 - y0) * ZOOM), Image.LANCZOS)
    ImageDraw.Draw(t).text((8, 6), label, fill=(20, 20, 20), font_size=24)
    return t


for name, folder in (a.split('=', 1) for a in args[1:]):
    rows.append([tile(ref, 'drawing')])
    for yaw in range(100, 50, -5):
        im = evaluate.by_camera(evaluate.render(folder, 'y%d' % yaw), 'profilebody', views)
        best = min(((s := evaluate.box(ref, np.roll(im, dx, 1), BOX))['deltaE_union'], dx, s['figureIoU']) for dx in range(-16, 17))
        result.setdefault(name, {})[yaw] = dict(deltaE=best[0], shift=best[1], figureIoU=best[2])
        if yaw in (90, 80, 70, 60):
            rows[-1].append(tile(np.roll(im, best[1], 1), '%s %d deg' % (name, yaw)))
    print(name, ' '.join('%d°:%.2f/%.3f(%+d)' % (y, r['deltaE'], r['figureIoU'], r['shift']) for y, r in result[name].items()))
if board:
    w, h = rows[0][0].size
    sheet = Image.new('RGB', (w * len(rows[0]), h * len(rows)))
    for j, r in enumerate(rows):
        for i, t in enumerate(r):
            sheet.paste(t, (i * w, j * h))
    sheet.save(board, quality=90)
if out:
    json.dump(result, open(out, 'w'), indent=1)
