"""Neck/choker check: the registered turnaround next to candidate renders, cropped around the neck, with the colour
error of the choker region (the evaluate.py registration, so numbers compare with its head/body scores).

Usage: python neckboard.py turnaround.png out.jpg out.json name=render_dir [name=render_dir ...]
Each render_dir holds full.png, rear.png, profilebody.png from shoot.cjs (640x720 ortho).
The scored region is registered rows 110-146 (chin shadow to collarbone, choker in the middle), 120 px wide
around the neck column; the crop shown is wider for context and the region is outlined.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from skimage.color import rgb2lab
from skimage.metrics import structural_similarity

sys.path.insert(0, str(Path(__file__).parent))
import evaluate as ev  # noqa: E402  (same register() as the scores)

FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
VIEWS = [('full', '正面'), ('rear', '背面'), ('profilebody', '側面')]
REGION = dict(full=(110, 146, 152, 272), rear=(110, 146, 152, 272), profilebody=(110, 146, 140, 260))
CROP = (60, 200)  # registered rows shown; columns: the region widened by 50 px each side


def font(size):
    return ImageFont.truetype(FONT, size, index=2)  # index 2 = TC


def neck_scores(ref, im, k):
    r0, r1, c0, c1 = REGION[k]
    a, b = ref[r0:r1, c0:c1], im[r0:r1, c0:c1]
    de = np.linalg.norm(rgb2lab(a / 255.) - rgb2lab(b / 255.), axis=2).mean()
    s = structural_similarity(a.mean(2), b.mean(2).astype(float), data_range=255)
    return dict(deltaE=round(float(de), 2), SSIM=round(float(s), 3))


def main():
    ev.REF, out, js = sys.argv[1:4]
    cands = [tuple(a.split('=', 1)) for a in sys.argv[4:]]
    cols = [('參考圖', 'ref')] + cands
    z = 2
    cw, ch = (120 + 100) * z, (CROP[1] - CROP[0]) * z
    W, H = 150 + len(cols) * (cw + 10), 150 + len(VIEWS) * (ch + 44)
    board = Image.new('RGB', (W, H), '#201c24')
    d = ImageDraw.Draw(board)
    d.text((28, 16), '頸部／頸圈（同一套對位）', font=font(36), fill='#fff4e5')
    d.text((30, 66), '框內＝計分區（對位後第 110–146 列、頸柱 120 px 寬）　數字：該區 ΔE／SSIM（越低／越高越好）',
           font=font(19), fill='#ecc4af')
    for j, (name, _) in enumerate(cols):
        d.text((150 + j * (cw + 10), 112), name, font=font(22), fill='#fff4e5')
    result = {}
    for i, (k, label) in enumerate(VIEWS):
        y = 150 + i * (ch + 44)
        d.text((28, y + ch // 2 - 14), label, font=font(24), fill='#fff4e5')
        ref = ev.imgs(k, 'ref')
        r0, r1, c0, c1 = REGION[k]
        for j, (name, src) in enumerate(cols):
            im = ref if src == 'ref' else ev.imgs(k, src)
            crop = Image.fromarray(im[CROP[0]:CROP[1], c0 - 50:c1 + 50]).resize((cw, ch), Image.Resampling.LANCZOS)
            x = 150 + j * (cw + 10)
            board.paste(crop, (x, y))
            d.rectangle((x + 50 * z, y + (r0 - CROP[0]) * z, x + (50 + c1 - c0) * z, y + (r1 - CROP[0]) * z),
                        outline='#7fd0ff', width=2)
            if src != 'ref':
                s = neck_scores(ref, im, k)
                result.setdefault(name, {})[k] = s
                d.text((x + 4, y + ch + 6), f'ΔE {s["deltaE"]:.2f}　SSIM {s["SSIM"]:.3f}', font=font(18),
                       fill='#ecc4af')
    board.save(out, quality=90)
    Path(js).write_text(json.dumps(result, indent=1, ensure_ascii=False) + '\n')
    for name, v in result.items():
        print(name, json.dumps(v))


if __name__ == '__main__':
    main()
