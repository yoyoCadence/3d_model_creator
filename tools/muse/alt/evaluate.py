"""Score candidate renders against the turnaround with the v30 audit code (register/ext/mask copied verbatim)
plus full-figure and colour metrics.

Usage: python evaluate.py turnaround.png out.json [--align [--hands]] name=render_dir [name=render_dir ...]
Each render_dir holds full.png, rear.png, profilebody.png (640x720 ortho, as in v30 photos.py).

--align (A17) also scores each view after shifting the v30 crop window sideways by the whole-pixel offset dx
(within +-6 px) that maximises the dark-mask IoU with the reference; the result goes under "aligned" next to the
default scores, which stay unchanged. The v30 register() centres the crop on the extent of the boot rows and rounds
it, so a mesh change can move the crop by 1 px, and on the A-series side view it is 3-4 px off; dE moves about 1 per
pixel there. Alignment uses the silhouette only, never colour. Only x is searched: the vertical placement comes from
the head-to-sole extent, and there the IoU is flat (1e-4 per px) while dE still moves by 1 per px.

--hands (A19, with --align) adds "hands" to the aligned scores: the mean dE over the pixels of rows 260-420 (the hands
hang there; the face and the thighs do not) that are skin-like (bright and warm) in both the reference and the render,
with the pixel count. It measures the colour of the hands where they overlap the drawn ones, not their shape.
"""
import json
import sys

import numpy as np
from PIL import Image
from skimage.color import rgb2lab
from skimage.metrics import structural_similarity

REF = sys.argv[1] if __name__ == '__main__' else None


# ---- verbatim from v30 src/audit.py ----
def mask(im): return np.asarray(im).mean(2) < 157


def center(m):
    y, x = np.where(m[554:617]); return (x.min() + x.max()) * .5


def register(a):
    y, x = np.where(mask(a)); scale = 652 / (y.max() - y.min())
    a = a.resize((round(a.width * scale), round(a.height * scale)), Image.Resampling.LANCZOS)
    cy = round(y.min() * scale) - 7; im = np.array(a.crop((0, cy, a.width, cy + 668))); im[:max(0, -cy)] = im[max(0, -cy)]
    cx = round(center(mask(im))); return im[:, cx - 212:cx + 212]


def imgs(k, folder):
    if folder == 'ref':
        x = dict(full=350, profilebody=935, rear=1570)[k]
        return register(Image.open(REF).convert('RGB').crop((x - 290, 0, x + 290, 819)))
    return register(Image.open(folder + '/' + k + '.png').convert('RGB'))


def ext(m):
    return np.c_[np.argmax(m, axis=1), m.shape[1] - 1 - np.argmax(m[:, ::-1], axis=1)]
# ---- end verbatim ----


def figure(im, bg):
    return np.abs(im.astype(int) - np.array(bg)).sum(2) > 36


def scores(ref, im):
    out = {}
    region = slice(24, 307)
    r, p = mask(ref)[region], mask(im)[region]
    out['outerMAE_upper'] = round(float(abs(ext(r) - ext(p)).mean()), 3)
    out['darkIoU_upper'] = round(float((r & p).sum() / (r | p).sum()), 4)
    r, p = mask(ref), mask(im)
    out['darkIoU_full'] = round(float((r & p).sum() / (r | p).sum()), 4)
    rf = figure(ref, np.median(ref[:, :8].reshape(-1, 3), 0))
    pf = figure(im, (215, 206, 208))
    out['figureIoU_full'] = round(float((rf & pf).sum() / (rf | pf).sum()), 4)
    both = rf & pf
    lab_r, lab_p = rgb2lab(ref / 255.), rgb2lab(im / 255.)
    out['deltaE_mean'] = round(float(np.linalg.norm(lab_r - lab_p, axis=2)[both].mean()), 2)
    # SSIM on grey with both backgrounds replaced by the same flat grey
    g = lambda a, f: np.where(f[..., None], a, 128).mean(2)
    out['SSIM'] = round(float(structural_similarity(g(ref, rf), g(im, pf), data_range=255)), 4)
    # head region only (rows 0..150 of the 668 canvas)
    h = slice(0, 150)
    out['SSIM_head'] = round(float(structural_similarity(g(ref, rf)[h], g(im, pf)[h], data_range=255)), 4)
    out['deltaE_head'] = round(float(np.linalg.norm(lab_r - lab_p, axis=2)[h][both[h]].mean()), 2)
    # body below the head (rows 150..), where the A2/A3 body texture lives
    b = slice(150, None)
    out['SSIM_body'] = round(float(structural_similarity(g(ref, rf)[b], g(im, pf)[b], data_range=255)), 4)
    out['deltaE_body'] = round(float(np.linalg.norm(lab_r - lab_p, axis=2)[b][both[b]].mean()), 2)
    return out


def skin(im):
    f = im.astype(np.float64) / 255
    return (f @ [0.299, 0.587, 0.114] > 0.55) & (f[..., 0] - f[..., 2] > 0.04)


def hands(ref, im, rows=(260, 420)):
    both = skin(ref) & skin(im)
    both[:rows[0]] = both[rows[1]:] = False
    d = np.linalg.norm(rgb2lab(ref / 255.) - rgb2lab(im / 255.), axis=2)[both]
    return dict(px=int(both.sum()), deltaE=round(float(d.mean()), 2) if len(d) else None)


def aligned(ref, path, rx=6, ry=0):
    """register() as above, then the whole-pixel shift of the crop window that maximises dark-mask IoU with ref."""
    a = Image.open(path).convert('RGB')
    y, x = np.where(mask(a)); scale = 652 / (y.max() - y.min())
    a = a.resize((round(a.width * scale), round(a.height * scale)), Image.Resampling.LANCZOS)
    big = np.array(a)
    cy0 = round(y.min() * scale) - 7

    def rows(cy):
        im = big[max(0, cy):cy + 668]
        if cy < 0:
            im = np.concatenate([np.repeat(im[:1], -cy, 0), im])
        return im

    cx0 = round(center(mask(rows(cy0))))
    rm = mask(ref)
    best = None
    shifts = sorted(((dx, dy) for dx in range(-rx, rx + 1) for dy in range(-ry, ry + 1)), key=lambda s: abs(s[0]) + abs(s[1]))
    for dx, dy in shifts:
        im = rows(cy0 + dy)[:, cx0 + dx - 212:cx0 + dx + 212]
        pm = mask(im)
        iou = (rm & pm).sum() / (rm | pm).sum()
        if best is None or iou > best[0]:
            best = (iou, dx, dy, im)
    return best[3], [best[1], best[2]]


if __name__ == '__main__':
    ALIGN = '--align' in sys.argv
    HANDS = '--hands' in sys.argv
    result = {}
    for arg in [a for a in sys.argv[3:] if a not in ('--align', '--hands')]:
        name, folder = arg.split('=')
        result[name] = {}
        for k in ('full', 'rear', 'profilebody'):
            ref, im = imgs(k, 'ref'), imgs(k, folder)
            result[name][k] = scores(ref, im)
            Image.fromarray(np.hstack([ref, im])).save(f'{folder}/registered_{k}.png')
            if ALIGN:
                im, shift = aligned(ref, f'{folder}/{k}.png')
                result[name][k]['aligned'] = dict(scores(ref, im), shift=shift)
                if HANDS:
                    result[name][k]['aligned']['hands'] = hands(ref, im)
        print(name, json.dumps(result[name]))
    json.dump(result, open(sys.argv[2], 'w'), indent=1)
