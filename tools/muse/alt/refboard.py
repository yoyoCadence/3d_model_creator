"""A close-up of the reference above the same close-up of the models, in the frame of springcheck.cjs shots.

Usage: python refboard.py turnaround.png out.jpg scenario.json title subtitle shot=view[:flip],... name=shots_dir ...
view: front, side or back; the frame (y, h; A60: x, z too) comes from the shot in the scenario. flip: a shot of her right side, turned
round to be compared with the drawn left side.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

import refviews

ref, out, scene, title, sub, columns, *rows = sys.argv[1:]
FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
font = lambda size: ImageFont.truetype(FONT, size, index=2)
views = refviews.load(ref)[1]
views = refviews.placed(views) if os.environ.get('REFVIEWS_FEET') else refviews.edges(views)  # A77: the side view was 1.8 px beside
shots = {a['shot']: a for a in json.load(open(scene))['script'] if 'shot' in a}
picture = Image.open(ref).convert('RGB')
CAPTION = dict(front='正面', side='側面（頭轉 20°）', back='背面')
w, h, left = 480, 540, 110
columns = [(c.split('=')[0], *(c.split('=')[1] + ':').split(':')[:2]) for c in columns.split(',')]
board = Image.new('RGB', (left + len(columns) * (w + 10) + 10, 140 + (len(rows) + 1) * (h + 10)), '#201c24')
d = ImageDraw.Draw(board)
d.text((28, 14), title, font=font(34), fill='#fff4e5')
d.text((30, 62), sub, font=font(18), fill='#ecc4af')
for r, name in enumerate(['參考圖'] + [a.split('=', 1)[0] for a in rows]):
    d.text((18, 140 + r * (h + 10) + h // 2 - 14), name, font=font(20), fill='#fff4e5')
for i, (shot, view, flip) in enumerate(columns):
    x = left + i * (w + 10)
    d.text((x, 104), CAPTION[view] + ('，右側反轉' if flip else ''), font=font(18), fill='#fff4e5')
    v, a = views[view], shots[shot]
    size = v['bot'] - v['top']
    half = a['h'] * size
    top, wide = v['bot'] - a['y'] * size - half, half * w / h
    mid = v['cx'] + size * dict(front=a.get('x', 0), back=-a.get('x', 0), side=-a.get('z', 0))[view]
    crop = picture.transform((w, h), Image.Transform.EXTENT, (mid - wide, top, mid + wide, top + 2 * half), Image.Resampling.BICUBIC)
    if top < 0:  # above the picture
        crop.paste(crop.getpixel((w // 2, int(-top / (2 * half) * h) + 6)), (0, 0, w, int(-top / (2 * half) * h) + 1))
    board.paste(crop, (x, 140))
    for r, row in enumerate(rows, 1):
        im = Image.open(row.split('=', 1)[1] + f'/{shot}.png').convert('RGB').resize((w, h), Image.Resampling.LANCZOS)
        board.paste(im.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if flip else im, (x, 140 + r * (h + 10)))
board.save(out, quality=90)
print(out)
