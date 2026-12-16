"""Comparison boards for the audit: reference vs v30 vs the multi-view AI candidate.

Usage: python boards.py turnaround.png v30_dir cand_dir out_dir label [mask.npy-free]
Render dirs hold the 640x720 shots made by shoot.cjs (full, rear, profilebody, q45, q135, qm45, face, turn, other).
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
REF, V30, CAND, OUT, LABEL = sys.argv[1:6]
OUT = Path(OUT)
OUT.mkdir(parents=True, exist_ok=True)
import evaluate as ev  # noqa: E402  (reuses the verbatim v30 register())
ev.REF = REF

FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'


def font(size):
    return ImageFont.truetype(FONT, size, index=2)  # index 2 = TC


def board(w, h, title, sub):
    im = Image.new('RGB', (w, h), '#201c24')
    d = ImageDraw.Draw(im)
    d.text((28, 16), title, font=font(36), fill='#fff4e5')
    d.text((30, 66), sub, font=font(19), fill='#ecc4af')
    return im, d


# 1. three reference views, registered exactly like the v30 audit (652 px head-to-sole)
s = 0.72
pw, ph = int(424 * s), int(668 * s)
im, d = board(28 + 3 * (pw + 12), 150 + 3 * (ph + 16), '時崎狂三　同一張三視圖・同一套量測',
              f'左：專案參考圖　中：v30（GPT agent，30 輪手寫程式）　右：{LABEL}')
for j, name in enumerate(['參考圖', 'v30', LABEL]):
    d.text((28 + j * (pw + 12), 112), name, font=font(22), fill='#fff4e5')
for i, k in enumerate(['full', 'profilebody', 'rear']):
    for j, src in enumerate(['ref', V30, CAND]):
        a = Image.fromarray(ev.imgs(k, src)).resize((pw, ph), Image.Resampling.LANCZOS)
        im.paste(a, (28 + j * (pw + 12), 146 + i * (ph + 16)))
im.save(OUT / 'Compare.jpg', quality=90)

# 2. unseen angles (no reference exists): v30 above, candidate below
keys = ['q45', 'qm45', 'q135']
cw, chh = 320, 360
im, d = board(28 + 3 * (cw + 10), 150 + 2 * (chh + 40), '未見角度（參考圖沒有的視角）',
              '上：v30　下：' + LABEL + '　·　正交鏡頭 45°、−45°、135°')
for i, src in enumerate([V30, CAND]):
    for j, k in enumerate(keys):
        a = Image.open(f'{src}/{k}.png').convert('RGB').crop((160, 0, 480, 720)).resize((cw, chh))
        im.paste(a, (28 + j * (cw + 10), 120 + i * (chh + 40)))
im.save(OUT / 'Angles.jpg', quality=90)

# 3. head close-ups
keys = ['face', 'turn', 'other']
cw = 360
im, d = board(28 + 3 * (cw + 10), 150 + 2 * (cw * 9 // 8 + 40), '近景（臉部解析度受參考圖限制）',
              '上：v30　下：' + LABEL + '　·　參考圖的臉寬約 60 px，投影貼圖無法比原圖更清楚')
for i, src in enumerate([V30, CAND]):
    for j, k in enumerate(keys):
        a = Image.open(f'{src}/{k}.png').convert('RGB').resize((cw, cw * 9 // 8))
        im.paste(a, (28 + j * (cw + 10), 120 + i * (cw * 9 // 8 + 40)))
im.save(OUT / 'Close.jpg', quality=90)
print('boards in', OUT)
