"""A14/A15 boards for the spring-bone tails.

Usage: python springboard.py turnaround.png out.jpg settle label=render_dir [label=render_dir ...]
         reference + one column per render dir (full, profilebody, rear from springcheck.cjs), registered as boards.py
       python springboard.py turnaround.png out.jpg motion render_dir key=caption [key=caption ...]
         one column per moment of a springcheck.cjs motion script: <key>_side.png above <key>_back.png
       python springboard.py turnaround.png out.jpg grid title subtitle key=caption[,key=caption ...] label=dir ...
         one row per render dir, one column per shot <key>.png (springcheck.cjs shots, e.g. close-ups)
       python springboard.py turnaround.png out.jpg zoom title subtitle view x0,y0,x1,y1 label=dir ...
         (A18) the reference and each render dir's <view>.png, registered and aligned as evaluate.py --align, cropped
         to the box (registered 424x668 frame) at 2x; green = the reference's dark-mask outline; view mprofile
         (A22, yaw -90) is flipped and set beside the reference side view, as evaluate.py --mirror scores it
settle and motion take optional --title=... and --sub=... (default: the A14 captions)
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
import evaluate as ev  # noqa: E402

# optional --title=... / --sub=... (settle and motion boards) anywhere after the mode
OPT = {a.split('=', 1)[0][2:]: a.split('=', 1)[1] for a in sys.argv if a.startswith(('--title=', '--sub='))}
sys.argv = [a for a in sys.argv if not a.startswith(('--title=', '--sub='))]
REF, OUT, MODE = sys.argv[1:4]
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


if MODE == 'settle':
    cols = [('參考圖', 'ref')] + [tuple(a.split('=', 1)) for a in sys.argv[4:]]
    s = 0.62
    pw, ph = int(424 * s), int(668 * s)
    im, d = board(28 + len(cols) * (pw + 12), 150 + 3 * (ph + 16), OPT.get('title', '雙馬尾加上彈簧骨：靜止時的樣子'),
                  OPT.get('sub', '同一套對位與鏡頭　·　「模擬」＝遊戲與比較頁的 SpringBones 跑 5 秒後；「靜態」＝不跑彈簧的檢視器'))
    for j, (name, _) in enumerate(cols):
        d.text((28 + j * (pw + 12), 112), name, font=font(20), fill='#fff4e5')
    for i, k in enumerate(['full', 'profilebody', 'rear']):
        for j, (_, src) in enumerate(cols):
            a = Image.fromarray(ev.imgs(k, src)).resize((pw, ph), Image.Resampling.LANCZOS)
            im.paste(a, (28 + j * (pw + 12), 146 + i * (ph + 16)))
elif MODE == 'grid':
    title, sub = sys.argv[4:6]
    keys = [kc.split('=', 1) for kc in sys.argv[6].split(',')]
    rows = [a.split('=', 1) for a in sys.argv[7:]]
    cw, chh = 300, 338
    lw = 150
    im, d = board(28 + lw + len(keys) * (cw + 10), 150 + len(rows) * (chh + 12), title, sub)
    for j, (k, cap) in enumerate(keys):
        d.text((28 + lw + j * (cw + 10), 112), cap, font=font(19), fill='#fff4e5')
    for i, (name, src) in enumerate(rows):
        d.text((28, 146 + i * (chh + 12) + chh // 2 - 14), name, font=font(20), fill='#fff4e5')
        for j, (k, _) in enumerate(keys):
            a = Image.open(f'{src}/{k}.png').convert('RGB').resize((cw, chh), Image.Resampling.LANCZOS)
            im.paste(a, (28 + lw + j * (cw + 10), 146 + i * (chh + 12)))
elif MODE == 'zoom':
    title, sub, view, box = sys.argv[4:8]
    x0, y0, x1, y1 = map(int, box.split(','))
    cols = [('參考圖', 'ref')] + [tuple(a.split('=', 1)) for a in sys.argv[8:]]
    ref = ev.imgs(view, 'ref')
    rm = ev.mask(ref)
    edge = (rm ^ np.roll(rm, 1, 0)) | (rm ^ np.roll(rm, 1, 1))
    pw, ph = 2 * (x1 - x0), 2 * (y1 - y0)
    im, d = board(28 + len(cols) * (pw + 12), 160 + ph, title, sub)
    for j, (name, src) in enumerate(cols):
        a = ref.copy() if src == 'ref' else ev.aligned(ref, ev.render(src, view))[0].copy()
        if src != 'ref':
            a[edge] = (0, 230, 90)
        d.text((28 + j * (pw + 12), 112), name, font=font(20), fill='#fff4e5')
        im.paste(Image.fromarray(a[y0:y1, x0:x1]).resize((pw, ph), Image.Resampling.LANCZOS), (28 + j * (pw + 12), 146))
else:
    src = sys.argv[4]
    keys = [a.split('=', 1) for a in sys.argv[5:]]
    cw, chh = 300, 343
    im, d = board(28 + len(keys) * (cw + 10), 160 + 2 * (chh + 12), OPT.get('title', '雙馬尾加上彈簧骨：動作中'),
                  OPT.get('sub', '上：側面　下：背面（鏡頭跟著角色轉）　·　遊戲的 SpringBones（hair 預設），每秒 60 步'))
    for j, (k, cap) in enumerate(keys):
        d.text((28 + j * (cw + 10), 112), cap, font=font(19), fill='#fff4e5')
        for i, v in enumerate(['side', 'back']):
            a = Image.open(f'{src}/{k}_{v}.png').convert('RGB').crop((40, 0, 600, 640)).resize((cw, chh))
            im.paste(a, (28 + j * (cw + 10), 146 + i * (chh + 12)))
im.save(OUT, quality=90)
print(OUT)
