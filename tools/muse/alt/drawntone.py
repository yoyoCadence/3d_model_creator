"""A69/A70: the light and dark of painted cloth taken from the drawing (used by skirtfolds.py and bows.py with --ids).

The directory is the one of `tonecheck.py --mesh NAME` for the model whose cloth is painted again: ids/ says which piece of the
model a pixel of each view shows, colour/springcheck.json where the cloth hangs once the springs rest. Only the lightness is
taken, only where a view shows that piece and the drawing has cloth of the same colour there; the caller paints it with the
colours of its cloth.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.color import rgb2lab

GREY = [0.299, 0.587, 0.114]


class Drawing:
    def __init__(self, ref, views, folder, glb, mesh):
        self.views, self.folder, self.mesh = views, Path(folder), mesh
        self.number = next(i for i, m in enumerate(glb.d['meshes']) if m['name'] == mesh)
        self.piece = glb.pieces(mesh)
        self.lab = lab = rgb2lab(np.asarray(Image.open(ref).convert('RGB')) / 255.)
        self.code = {}
        for view in ('front', 'side', 'back'):
            w = views[view]
            size, im = w['bot'] - w['top'], Image.open(self.folder / 'ids' / f'{view}.png').convert('RGB')
            k = im.size[1] / (1.04 * size)
            x, y = (np.arange(lab.shape[1]) + 0.5 - w['cx']) * k + im.size[0] / 2, (np.arange(lab.shape[0]) + 0.5 - w['bot'] + 1.02 * size) * k
            c = np.asarray(im).astype(int)[np.clip(y, 0, im.size[1] - 1).astype(int)][:, np.clip(x, 0, im.size[0] - 1).astype(int)]
            c[:, (x < 0) | (x >= im.size[0])] = 0
            exact = (np.abs((c - 8) % [12, 16, 16]) < 1).all(-1)
            self.code[view] = np.where(exact, (c[..., 0] - 8) // 12 * 256 + (c[..., 1] - 8) // 16 + 16 * ((c[..., 2] - 8) // 16), -1)
        self.dump = np.reshape(json.loads((self.folder / 'colour' / 'springcheck.json').read_text())['dumps']['stand'][mesh], (-1, 3))

    def stand(self, piece, rows):
        """where a piece hangs while she stands: rows x columns of its net x 3 (feet at 0, height 1)"""
        return self.dump[self.piece == piece].reshape(rows, -1, 3)

    def cloth(self, colour, least=24):
        """least = colourfulness from which on it is red (less: also the deep shade of the red cloth)"""
        c = np.hypot(self.lab[..., 1], self.lab[..., 2])
        return (c > least) & (self.lab[..., 0] < 60) if colour == 'red' else (c < 16) & (self.lab[..., 0] < 52)

    def tones(self, view, piece, colour, shrink=1, least=24):
        """lightness of the drawing where the view shows the piece and cloth of its colour, times the mask; the mask"""
        m = ndi.binary_erosion(self.code[view] == self.number * 256 + piece, iterations=shrink)
        m &= ndi.binary_erosion(self.cloth(colour, least), np.ones((2, 2)))
        return ndi.gaussian_filter(self.lab[..., 0] * m, 0.45), ndi.gaussian_filter(1.0 * m, 0.45)

    def at(self, view, piece, colour, X, Y, Z, shrink=1, least=24):
        """lightness at places of the standing model, and how well the drawing shows them (0 .. 1). view: front, back, side or
        other side (the side view, mirrored)"""
        view = view.split()[-1]
        w = self.views[view]
        L, m = self.tones(view, piece, colour, shrink, least)
        across = {'front': X, 'back': -X, 'side': -Z}[view]
        spot = [w['bot'] - Y * (w['bot'] - w['top']) - 0.5, w['cx'] + across * (w['bot'] - w['top']) - 0.5]
        w = ndi.map_coordinates(m, spot, order=1)
        s = ndi.map_coordinates(L, spot, order=1) / np.maximum(w, 0.05)
        return s, np.where(w > 0.3, w, 0)


flat = lambda face: np.clip((face - 0.25) / 0.75, 0, 1)


def mix(seen, turn=45, sharp=12):
    """seen = [(view, lightness, how well shown, how much the cloth faces the viewer), ...]; from `turn` degrees on the side view
    counts more than the front (or back) view -> lightness, 0 .. 1 where there is one"""
    turn = np.radians(turn)
    even = (flat(np.cos(turn)) / flat(np.sin(turn))) ** sharp
    total, weight, have = 0, 0, 0
    for view, s, w, face in seen:
        w = w * np.clip((face - 0.25) / 0.1, 0, 1)
        have = np.maximum(have, w)
        w = w * flat(face) ** sharp * (even if 'side' in view else 1)
        total, weight = total + w * s, weight + w
    return np.where(weight > 0, total / np.maximum(weight, 1e-30), 0), have


def retone(img, colours, s, have, blur, fine=0.3, own=None):
    """a painted picture with the tones s where there are some (have): blur(x, k) = smoothing along the cloth, k times as far;
    fine = how much of the painted fine creases stays; own = 0 .. 1 where the painted folds stay, only lighter or darker.
    Elsewhere the painted folds, as light as their surroundings. colours = [(position, rgb), ...] of the cloth"""
    c = np.array([s_[1] for s_ in colours], float)
    grey, tone = c @ GREY, rgb2lab(c[None] / 255.)[0, :, 0]
    mine = np.interp(ndi.gaussian_filter(img, (0.5, 0.5, 0)) @ GREY, grey, tone)
    diff, left, out = (s - mine) * have, 1.0, 0
    own = 0 if own is None else own
    for grow, trust in ((1, 0.5), (2.5, 0.35), (7, 0.2), (25, 0.02)):  # from the closest pixels, then from further and further away
        b = blur(have, grow)
        k = left * np.clip(b / trust, 0, 1) * (1 - own if grow < 5 else 1)
        if grow == 1:
            low = blur(mine * have, grow) / np.maximum(b, 1e-6)
            fresh = blur(s * have, grow) / np.maximum(b, 1e-6) + fine * (mine - low) - mine
        else:
            fresh = blur(diff, grow) / np.maximum(b, 1e-6)
        out, left = out + k * fresh, left - k
    want = np.clip(mine + out, tone[0], tone[-1])
    return np.stack([np.interp(want, tone, c[:, j]) for j in range(3)], -1)
