"""Score candidate renders against the turnaround with the v30 audit code (register/ext/mask copied verbatim)
plus full-figure and colour metrics.

Usage: python evaluate.py turnaround.png out.json name=render_dir [name=render_dir ...]
Each render_dir holds full.png, rear.png, profilebody.png (640x720 ortho, as in v30 photos.py).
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


if __name__ == '__main__':
    result = {}
    for arg in sys.argv[3:]:
        name, folder = arg.split('=')
        result[name] = {}
        for k in ('full', 'rear', 'profilebody'):
            ref, im = imgs(k, 'ref'), imgs(k, folder)
            result[name][k] = scores(ref, im)
            Image.fromarray(np.hstack([ref, im])).save(f'{folder}/registered_{k}.png')
        print(name, json.dumps(result[name]))
    json.dump(result, open(sys.argv[2], 'w'), indent=1)
