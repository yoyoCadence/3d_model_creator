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

--mirror HAIRMASK (A22) also scores "mprofile": the render at yaw -90 (the character's right, which the turnaround
never shows; spring_mirror.json), flipped left-right, against the reference side view. The costume is close to
mirror-symmetric but the twin tails are not, so with mprofile_nohair.png (the same shot with the hair meshes hidden)
it adds "body": dE and SSIM over the figure pixels below the head that are not hair in the reference side (HAIRMASK,
mirrormask.py, registered with the reference). The A22 texture takes this view as an input, so the score says how
close the unseen side is to the mirrored drawing, not how well a held-out view is predicted.
--mirror-tails TAILMASK (A23) with mprofile_notail.png (the tail strands hidden) adds "head": the same over the rows
above 150 (head and headdress), leaving out the reference tails (mirrormask.py --meshes "A20 tail strands").
--face FACEMASK (A24, with --align) adds "face" to the aligned front, side and mirrored-side scores: the mean dE over
the reference face (facemask.py, registered with the reference) and over its skin pixels only (CIELAB L* > 65,
4 < a* < 25, b* > 4 in the reference), with the render's mean Lab there, and over the pixels that pass the skin test
in both images ("both": the colour where the skin overlaps; in the side views the model's hair covers part of the
drawn cheek, which the skin figure counts). The whole face also counts the bangs, eyes and hairline.
A28: every score set also has deltaE_union and deltaE_union_head (rows 0-150): dE over the union of the two figures,
both backgrounds replaced by one grey. deltaE_mean / deltaE_head only count the pixels that are figure in both images,
so geometry added where the drawing has it raises them whenever its colour is not exact; the union versions count
missing and extra figure as well.
--box NAME:VIEW=x0,y0,x1,y1 (A29, with --align, repeatable) adds NAME to that view's aligned scores: the union dE and
the figure IoU inside a box of the 424 x 668 crop (as in springboard.py zoom), for changes too small for the rest.
--camera (A41) adds "camera": the same scores with the render placed by its known camera (spring_mirror.json: 640 x 720,
y 0.5, h 0.55) and by refviews.to_px, the way every part was measured, instead of by the outline of its mask. The mask
of the render lands 0.5 to 1 px lower than the drawing in "aligned" and moves sideways with the outline of the boots, which
costs parts with sharp colours most. Needs REFVIEWS_FEET.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageOps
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
        x = dict(full=350, profilebody=935, rear=1570, mprofile=935)[k]
        return register(Image.open(REF).convert('RGB').crop((x - 290, 0, x + 290, 819)))
    return register(render(folder, k))


def ext(m):
    return np.c_[np.argmax(m, axis=1), m.shape[1] - 1 - np.argmax(m[:, ::-1], axis=1)]
# ---- end verbatim ----


def render(folder, k, suffix=''):
    """A render; mprofile (yaw -90) is flipped left-right so it faces like the reference side view."""
    im = Image.open(f'{folder}/{k}{suffix}.png').convert('RGB')
    return ImageOps.mirror(im) if k == 'mprofile' else im


def register_like(a, b, dx=0, resample=Image.Resampling.LANCZOS):
    """register() of image a (crop window shifted dx px, as aligned() reports) applied to a same-size image b."""
    y, x = np.where(mask(a)); scale = 652 / (y.max() - y.min())
    size = (round(a.width * scale), round(a.height * scale))
    a, b = a.resize(size, Image.Resampling.LANCZOS), b.resize(size, resample)
    cy = round(y.min() * scale) - 7
    im, out = np.array(a.crop((0, cy, a.width, cy + 668))), np.array(b.crop((0, cy, b.width, cy + 668)))
    im[:max(0, -cy)] = im[max(0, -cy)]
    out[:max(0, -cy)] = out[max(0, -cy)]
    cx = round(center(mask(im))) + dx
    return out[:, cx - 212:cx + 212]


def body(ref, im, hair, rows=slice(150, None)):
    """dE and SSIM over the figure pixels (both images) of the rows (default below the head, as deltaE_body) that are
    not hair in the reference."""
    rf = figure(ref, np.median(ref[:, :8].reshape(-1, 3), 0))
    pf = figure(im, (215, 206, 208))
    keep = np.zeros_like(rf)
    keep[rows] = (rf & pf & ~hair)[rows]
    d = np.linalg.norm(rgb2lab(ref / 255.) - rgb2lab(im / 255.), axis=2)[keep]
    g = lambda a, f: np.where(f[..., None], a, 128).mean(2)
    _, smap = structural_similarity(g(ref, rf & ~hair), g(im, pf & ~hair), data_range=255, full=True)
    return dict(px=int(keep.sum()), deltaE=round(float(d.mean()), 2), SSIM=round(float(smap[keep].mean()), 4))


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
    # A28: over the union of the two figures, both backgrounds replaced by one grey, so missing and extra geometry
    # count too. deltaE_mean only counts pixels that are figure in both, so adding the right geometry where the model
    # had none can raise it (its new pixels join the mean with imperfect colours), and removing it can lower it.
    grey = np.array([200, 200, 200])
    du = np.linalg.norm(rgb2lab(np.where(rf[..., None], ref, grey) / 255.)
                        - rgb2lab(np.where(pf[..., None], im, grey) / 255.), axis=2)
    union = rf | pf
    out['deltaE_union'] = round(float(du[union].mean()), 2)
    out['deltaE_union_head'] = round(float(du[h][union[h]].mean()), 2)
    return out


def box(ref, im, xy):
    """union dE and figure IoU inside one box of the crop"""
    x0, y0, x1, y1 = xy
    rf = figure(ref, np.median(ref[:, :8].reshape(-1, 3), 0))[y0:y1, x0:x1]
    pf = figure(im, (215, 206, 208))[y0:y1, x0:x1]
    lab = [rgb2lab(np.where(f[..., None], a[y0:y1, x0:x1], (200, 200, 200)) / 255.) for a, f in ((ref, rf), (im, pf))]
    u = rf | pf
    return dict(px=int(u.sum()), deltaE_union=round(float(np.linalg.norm(lab[0] - lab[1], axis=2)[u].mean()), 2),
                figureIoU=round(float((rf & pf).sum() / u.sum()), 4))


def skin(im):
    f = im.astype(np.float64) / 255
    return (f @ [0.299, 0.587, 0.114] > 0.55) & (f[..., 0] - f[..., 2] > 0.04)


def hands(ref, im, rows=(260, 420)):
    both = skin(ref) & skin(im)
    both[:rows[0]] = both[rows[1]:] = False
    d = np.linalg.norm(rgb2lab(ref / 255.) - rgb2lab(im / 255.), axis=2)[both]
    return dict(px=int(both.sum()), deltaE=round(float(d.mean()), 2) if len(d) else None)


def face(ref, im, fm):
    """dE over the reference face mask fm, and over its skin pixels; the render's mean Lab on those skin pixels."""
    lr, li = rgb2lab(ref / 255.), rgb2lab(im / 255.)
    d = np.linalg.norm(lr - li, axis=2)
    test = lambda x: (x[..., 0] > 65) & (x[..., 1] > 4) & (x[..., 1] < 25) & (x[..., 2] > 4)
    sk = fm & test(lr)
    both = sk & test(li)
    return dict(px=int(fm.sum()), deltaE=round(float(d[fm].mean()), 2), skin_px=int(sk.sum()),
                skin_deltaE=round(float(d[sk].mean()), 2), skin_lab=li[sk].mean(0).round(1).tolist(),
                ref_skin_lab=lr[sk].mean(0).round(1).tolist(), both_px=int(both.sum()),
                both_deltaE=round(float(d[both].mean()), 2) if both.any() else None,
                both_lab=li[both].mean(0).round(1).tolist() if both.any() else None,
                ref_both_lab=lr[both].mean(0).round(1).tolist() if both.any() else None)


def aligned(ref, a, rx=6, ry=0):
    """register() as above, then the whole-pixel shift of the crop window that maximises dark-mask IoU with ref.
    a: a render (PIL image, e.g. render()) or the path of one."""
    if isinstance(a, str):
        a = Image.open(a).convert('RGB')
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


def by_camera(a, k, views, y0=0.5, h=0.55):
    """the 424 x 668 crop of a render as the reference crop shows the same place of the model: no search, no mask"""
    import refviews
    side = dict(full='front', rear='back').get(k, 'side')
    x = dict(full=350, profilebody=935, rear=1570, mprofile=935)[k]
    crop = Image.open(REF).convert('RGB').crop((x - 290, 0, x + 290, 819))
    ys = np.where(mask(crop))[0]  # register() of the reference: crop px = drawing px * s - c
    s = 652 / (ys.max() - ys.min())
    small = crop.resize((round(crop.width * s), round(crop.height * s)), Image.Resampling.LANCZOS)
    cy = round(ys.min() * s) - 7
    cx = round(center(mask(small.crop((0, cy, small.width, cy + 668))))) - 212
    m = a.height / (2 * h)  # render px per unit
    fx = refviews.feet_x(views, side, np.zeros((1, 3)))
    # two points of the model, in the render and in the drawing
    P = np.array([[0, 0.0, 0], [0.1, 1.0, -0.1]])
    px, py, _ = refviews.to_px(refviews.edges(views), side, P, fx)
    u = {'front': P[:, 0], 'back': -P[:, 0], 'side': -P[:, 2]}[side] * m + a.width / 2
    v = a.height / 2 - (P[:, 1] - y0) * m
    X, Y = (px - x + 290) * s - cx, py * s - cy
    kx, ky = np.diff(u)[0] / np.diff(X)[0], np.diff(v)[0] / np.diff(Y)[0]
    return np.array(a.transform((424, 668), Image.Transform.AFFINE, (kx, 0, u[0] - kx * X[0], 0, ky, v[0] - ky * Y[0]),
                                Image.Resampling.BICUBIC, fillcolor=(215, 206, 208)))


if __name__ == '__main__':
    ALIGN = '--align' in sys.argv
    HANDS = '--hands' in sys.argv
    args = sys.argv[3:]
    HAIR = None
    if '--mirror' in args:
        i = args.index('--mirror')
        crop = (935 - 290, 0, 935 + 290, 819)
        HAIR = register_like(Image.open(REF).convert('RGB').crop(crop), Image.open(args[i + 1]).convert('L').crop(crop),
                             resample=Image.Resampling.BILINEAR) > 127
        del args[i:i + 2]
    TAILS = None
    if '--mirror-tails' in args:
        i = args.index('--mirror-tails')
        crop = (935 - 290, 0, 935 + 290, 819)
        TAILS = register_like(Image.open(REF).convert('RGB').crop(crop), Image.open(args[i + 1]).convert('L').crop(crop),
                              resample=Image.Resampling.BILINEAR) > 127
        del args[i:i + 2]
    FACE = {}
    if '--face' in args:
        i = args.index('--face')
        for k, cx in (('full', 350), ('profilebody', 935), ('mprofile', 935)):
            crop = (cx - 290, 0, cx + 290, 819)
            FACE[k] = register_like(Image.open(REF).convert('RGB').crop(crop),
                                    Image.open(args[i + 1]).convert('L').crop(crop),
                                    resample=Image.Resampling.BILINEAR) > 127
        del args[i:i + 2]
    BOXES = []
    while '--box' in args:
        i = args.index('--box')
        key, xy = args[i + 1].split('=')
        BOXES.append((*key.split(':'), [int(t) for t in xy.split(',')]))
        del args[i:i + 2]
    CAMERA = '--camera' in args
    if CAMERA:
        import refviews
        VIEWS = refviews.load(REF)[1]
    result = {}
    for arg in [a for a in args if a not in ('--align', '--hands', '--camera')]:
        name, folder = arg.split('=')
        result[name] = {}
        for k in ('full', 'rear', 'profilebody') + (('mprofile',) if HAIR is not None else ()):
            ref, im = imgs(k, 'ref'), imgs(k, folder)
            result[name][k] = scores(ref, im)
            Image.fromarray(np.hstack([ref, im])).save(f'{folder}/registered_{k}.png')
            if ALIGN:
                im, shift = aligned(ref, render(folder, k))
                result[name][k]['aligned'] = dict(scores(ref, im), shift=shift)
                if HANDS:
                    result[name][k]['aligned']['hands'] = hands(ref, im)
                for bname, view, xy in BOXES:
                    if view == k:
                        result[name][k]['aligned'][bname] = box(ref, im, xy)
                if k in FACE:
                    result[name][k]['aligned']['face'] = face(ref, im, FACE[k])
            if CAMERA:
                im = by_camera(render(folder, k), k, VIEWS)
                result[name][k]['camera'] = scores(ref, im)
                for bname, view, xy in BOXES:
                    if view == k:
                        result[name][k]['camera'][bname] = box(ref, im, xy)
            if k == 'mprofile' and os.path.exists(f'{folder}/mprofile_nohair.png'):
                # the hair-hidden shot, cropped with the full shot's registration (and alignment shift)
                full, nohair = render(folder, k), render(folder, k, '_nohair')
                result[name][k]['body'] = body(ref, register_like(full, nohair), HAIR)
                if ALIGN:
                    dx = result[name][k]['aligned']['shift'][0]
                    result[name][k]['aligned']['body'] = body(ref, register_like(full, nohair, dx), HAIR)
            if k == 'mprofile' and TAILS is not None and os.path.exists(f'{folder}/mprofile_notail.png'):
                full, notail = render(folder, k), render(folder, k, '_notail')
                result[name][k]['head'] = body(ref, register_like(full, notail), TAILS, slice(0, 150))
                if ALIGN:
                    dx = result[name][k]['aligned']['shift'][0]
                    result[name][k]['aligned']['head'] = body(ref, register_like(full, notail, dx), TAILS, slice(0, 150))
        print(name, json.dumps(result[name]))
    json.dump(result, open(sys.argv[2], 'w'), indent=1)
