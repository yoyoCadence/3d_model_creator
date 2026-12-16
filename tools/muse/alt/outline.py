"""Outline board: reference vs candidate silhouettes with the v30 audit registration (dark-pixel mask).

Usage: python outline.py turnaround.png out.jpg label=render_dir [label=render_dir ...]
Grey = both dark, blue = only the reference, red = only the candidate. The green lines bound the rows that
outerMAE_upper measures (24..307 of the 668-px registered canvas); its value is printed under each panel.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
import evaluate as ev  # noqa: E402

REF, OUT = sys.argv[1], sys.argv[2]
CANDS = [tuple(a.split('=', 1)) for a in sys.argv[3:]]
ev.REF = REF
FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
font = lambda size: ImageFont.truetype(FONT, size, index=2)  # noqa: E731

VIEWS = [('full', '正面'), ('profilebody', '側面'), ('rear', '背面')]
s = 0.6
pw, ph = int(424 * s), int(668 * s)
W = 150 + len(VIEWS) * (pw + 12)
H = 120 + len(CANDS) * (ph + 50)
im = Image.new('RGB', (W, H), '#201c24')
d = ImageDraw.Draw(im)
d.text((28, 16), '輪廓比對（v30 評分用的暗部遮罩）', font=font(34), fill='#fff4e5')
d.text((30, 62), '灰：兩者都有　藍：只有參考圖　紅：只有模型　·　綠線之間為 outerMAE_upper 的量測列', font=font(18),
       fill='#ecc4af')
for j, (_, name) in enumerate(VIEWS):
    d.text((150 + j * (pw + 12), 92), name, font=font(20), fill='#fff4e5')
for i, (label, src) in enumerate(CANDS):
    y0 = 120 + i * (ph + 50)
    lines = ['']
    for ch in label:  # wrap by character (CJK has no spaces) to fit the 112 px label column
        if d.textlength(lines[-1] + ch, font=font(22)) > 112:
            lines.append('')
        lines[-1] += ch
    for n, line in enumerate(lines):
        d.text((28, y0 + ph // 2 - 14 * len(lines) + 28 * n), line, font=font(22), fill='#fff4e5')
    for j, (k, _) in enumerate(VIEWS):
        r, p = ev.mask(ev.imgs(k, 'ref')), ev.mask(ev.imgs(k, src))
        o = np.full(r.shape + (3,), 255, np.uint8)
        o[r & p] = (90, 90, 90)
        o[r & ~p] = (40, 90, 230)
        o[~r & p] = (230, 60, 40)
        o[[24, 307]] = (0, 170, 0)
        mae = abs(ev.ext(r[24:307]) - ev.ext(p[24:307])).mean()
        x0 = 150 + j * (pw + 12)
        im.paste(Image.fromarray(o).resize((pw, ph), Image.Resampling.LANCZOS), (x0, y0))
        d.text((x0 + 4, y0 + ph + 4), 'outerMAE %.2f px' % mae, font=font(17), fill='#ecc4af')
im.save(OUT, quality=90)
print(OUT, im.size)
