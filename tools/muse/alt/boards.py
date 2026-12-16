"""Comparison boards for the audit: reference vs v30 vs the multi-view AI candidate.

Usage: python boards.py turnaround.png v30_dir cand_dir out_dir label [label2=dir2 ...]
  extra label=dir pairs add more candidate columns/rows (e.g. the A2 hybrid next to A1).
Render dirs hold the 640x720 shots made by shoot.cjs (full, rear, profilebody, q45, q135, qm45, face, turn, other;
chest and skirt add a fourth board, Detail.jpg).
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
REF, V30, CAND, OUT, LABEL = sys.argv[1:6]
CANDS = [(LABEL, CAND)] + [tuple(a.split('=', 1)) for a in sys.argv[6:]]
NAMES = '、'.join(n for n, _ in CANDS)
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
cols = [('參考圖', 'ref'), ('v30', V30)] + CANDS
im, d = board(28 + len(cols) * (pw + 12), 150 + 3 * (ph + 16), '時崎狂三　同一張三視圖・同一套量測',
              f'左：專案參考圖　次：v30（GPT agent，30 輪手寫程式）　其後：{NAMES}')
for j, (name, _) in enumerate(cols):
    d.text((28 + j * (pw + 12), 112), name, font=font(22), fill='#fff4e5')
for i, k in enumerate(['full', 'profilebody', 'rear']):
    for j, (_, src) in enumerate(cols):
        a = Image.fromarray(ev.imgs(k, src)).resize((pw, ph), Image.Resampling.LANCZOS)
        im.paste(a, (28 + j * (pw + 12), 146 + i * (ph + 16)))
im.save(OUT / 'Compare.jpg', quality=90)

# 2. unseen angles (no reference exists): v30 above, candidate below
keys = ['q45', 'qm45', 'q135']
cw, chh = 240, 540  # the 320x720 crop at 3/4 scale (keeps the aspect)
rows = [('v30', V30)] + CANDS
im, d = board(28 + 3 * (cw + 10), 150 + len(rows) * (chh + 40), '未見角度（參考圖沒有的視角）',
              '由上而下：' + '、'.join(n for n, _ in rows) + '　·　正交鏡頭 45°、−45°、135°')
for i, (_, src) in enumerate(rows):
    for j, k in enumerate(keys):
        a = Image.open(f'{src}/{k}.png').convert('RGB').crop((160, 0, 480, 720)).resize((cw, chh))
        im.paste(a, (28 + j * (cw + 10), 120 + i * (chh + 40)))
im.save(OUT / 'Angles.jpg', quality=90)

# 3. head close-ups
keys = ['face', 'turn', 'other']
cw = 360
im, d = board(28 + 3 * (cw + 10), 150 + len(rows) * (cw * 9 // 8 + 40), '近景（臉部解析度受參考圖限制）',
              '由上而下：' + '、'.join(n for n, _ in rows) + '　·　參考圖的臉寬約 60 px，投影貼圖無法比原圖更清楚')
for i, (_, src) in enumerate(rows):
    for j, k in enumerate(keys):
        a = Image.open(f'{src}/{k}.png').convert('RGB').resize((cw, cw * 9 // 8))
        im.paste(a, (28 + j * (cw + 10), 120 + i * (cw * 9 // 8 + 40)))
im.save(OUT / 'Close.jpg', quality=90)
# 4. surface detail (only when every candidate has chest/skirt shots): vertex colours vs baked texture
keys = ['chest', 'skirt']
if all(Path(f'{src}/{k}.png').exists() for _, src in rows for k in keys):
    cw = 400
    im, d = board(28 + len(rows) * (cw + 10), 150 + 2 * (cw * 9 // 8 + 16), '服裝細節（胸口、裙層）',
                  '由左而右：' + '、'.join(n for n, _ in rows) + '　·　同一鏡頭')
    for j, (name, src) in enumerate(rows):
        d.text((28 + j * (cw + 10), 112), name, font=font(22), fill='#fff4e5')
        for i, k in enumerate(keys):
            a = Image.open(f'{src}/{k}.png').convert('RGB').resize((cw, cw * 9 // 8))
            im.paste(a, (28 + j * (cw + 10), 146 + i * (cw * 9 // 8 + 16)))
    im.save(OUT / 'Detail.jpg', quality=90)
print('boards in', OUT)
