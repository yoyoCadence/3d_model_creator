"""Ring tiers with a picture strip each (angle x height): shared by skirt.py (A39) and legs.py (A40); folds: skirtfolds.py (A51).

A tier is a grid of rows x points around. Its picture is assembled from the views of the reference: every view colours the
part that faces it, the seam between two views runs where they differ least, and what no view shows is filled from the
rest of the same tier.
"""
import numpy as np
from scipy import ndimage as ndi


def quads(m, n):
    """faces of a grid of m rows x (n + 1) points, outside out"""
    i, j = np.meshgrid(np.arange(m - 1), np.arange(n), indexing='ij')
    a = (i * (n + 1) + j).ravel()
    return np.concatenate([np.stack([a, a + n + 1, a + n + 2], 1), np.stack([a, a + n + 2, a + 1], 1)])


def meander(turn, lean):
    """half a fold as cloth lies: its direction swings evenly to `turn` degrees and back. Beyond 90 it hangs over.
    -> functions s -> share of the way along the hem and across it; lean > 1: the bend comes late (a wide start)"""
    t = np.linspace(0, 1, 401)
    a = np.radians(turn) * np.sin(np.pi * t ** lean)
    x, y = (np.r_[0, np.cumsum((f(a)[1:] + f(a)[:-1]) / 2)] for f in (np.cos, np.sin))
    return lambda s: (np.interp(s, t, x / x[-1]), np.interp(s, t, y / y[-1]))


def patches_for(good, size, ends):
    """for each run of columns not good (a .. b exclusive, may pass the end): the piece of good columns, plain or
    mirrored, whose ends fit best. ends(i, j) = difference of the columns i and j. Yields a, b and the source columns"""
    idx = np.nonzero(good)[0]
    runs = [(idx[r], idx[(r + 1) % len(idx)] + (size if r == len(idx) - 1 else 0))
            for r in np.nonzero(np.diff(np.r_[idx, idx[0] + size]) > 1)[0]]
    long_ = np.r_[good, good, good]
    for a, b in runs:
        n = b - a + 1  # with the good column on either side
        t = np.arange(n)
        best = None
        for m in range(n, min(n, 6) - 1, -4):  # a piece as long as the gap, else a shorter one that is stretched up to 1.6 times
            if n / m > 1.6 and best is not None:
                break
            free = np.convolve(long_, np.ones(m), 'valid')[size:2 * size] > m - 0.5  # columns s .. s + m - 1 are good
            for s_ in np.nonzero(free)[0][::3]:
                for src_ in ((s_ + t * (m - 1) / (n - 1)), (s_ + m - 1 - t * (m - 1) / (n - 1))):
                    j = src_.round().astype(int) % size
                    cost = ends(a, j[0]) + ends(b % size, j[-1]) + 0.05 * (n / m - 1) + (0.02 if src_[0] > src_[-1] else 0)
                    if best is None or cost < best[0]:
                        best = (cost, j)
            if best is not None:
                break
        yield a, b, best[1]


def seam(cost, a_ok, b_ok, lo, hi):
    """for every row the texel between lo and hi (one pair, or one per row) where view a ends and b begins: shortest path
    over the difference"""
    los, his, j = np.broadcast_to(lo, len(cost)), np.broadcast_to(hi, len(cost)), np.arange(cost.shape[1])
    lo, hi = int(los.min()), int(his.max())
    c = cost[:, lo:hi] + 100.0 * ((j < los[:, None]) | (j >= his[:, None]))[:, lo:hi]
    bad = np.cumsum((~a_ok & b_ok)[:, lo:hi], 1) + np.cumsum((~b_ok & a_ok)[:, lo:hi][:, ::-1], 1)[:, ::-1]
    c = c + 0.15 * bad
    acc = c.copy()
    for i in range(1, len(c)):
        acc[i] += ndi.minimum_filter1d(acc[i - 1], 5, mode='constant', cval=1e9)
    j = np.empty(len(c), int)
    j[-1] = acc[-1].argmin()
    for i in range(len(c) - 2, -1, -1):
        a = max(0, j[i + 1] - 2)
        j[i] = a + acc[i, a:j[i + 1] + 3].argmin()
    return j + lo


def fill(img, known, few=0.4):
    """columns that are mostly seen: gaps from above and below (the pleats run down); other columns as a whole from a
    piece of the tier that is seen, so that every pleat stays in one piece"""
    UW = img.shape[1]
    live = known.mean(1) > 0.1
    good = known[live].mean(0) > few
    good = ndi.binary_opening(np.r_[good, good, good], np.ones(9))[UW:2 * UW]
    out = img.copy()
    rows_ = np.arange(len(img))
    for u in np.nonzero(good)[0]:
        k = np.nonzero(known[:, u])[0]
        out[:, u] = img[k[np.abs(rows_[:, None] - k).argmin(1)], u]
    share = ndi.gaussian_filter1d(good.astype(float), 2, mode='wrap')
    blur = ndi.gaussian_filter1d(out * good[None, :, None], 2, axis=1, mode='wrap') / np.maximum(share, 1e-3)[None, :, None]
    out = np.where((~known & good)[..., None], blur, out)
    base = out.copy()
    for a, b, j in patches_for(good, UW, lambda i, j: np.abs(base[live, i] - base[live, j]).mean()):
        new = base[:, j]
        t = np.arange(len(j))
        w0, w1 = np.clip(1 - t / 10, 0, 1)[None, :, None], np.clip(1 - t[::-1] / 10, 0, 1)[None, :, None]
        new = new * (1 - w0) * (1 - w1) + base[:, [a % UW]] * w0 + base[:, [b % UW]] * w1 * (1 - w0)
        out[:, (a + t[1:-1]) % UW] = new[:, 1:-1]
    return out


def blend(col, ok, window=((26, 64),) * 4):
    """four pictures of the whole strip (lists: seen from 0, 90, 180 and 270 degrees) and where they hold -> picture, known.
    The pictures are levelled in place. window: where each seam may run, in degrees after the middle of its first picture
    (4 x 2, or rows x 4 x 2)"""
    h, UW = ok[0].shape
    out, known = np.zeros((h, UW, 3)), np.zeros((h, UW), bool)
    cuts, share = [], []
    window = (UW * np.asarray(window, float) / 360).astype(int)
    for n in range(4):
        b = (n + 1) % 4
        diff = ndi.gaussian_filter(np.abs(col[n] - col[b]).sum(-1), 1)
        shift = n * UW // 4
        roll = [np.roll(x, -shift, 1) for x in (diff, ok[n], ok[b])]
        cut_ = seam(*roll, window[..., n, 0], window[..., n, 1]) + shift
        cuts.append(cut_)
        # level the two sides: what is left of a difference in tone runs out over 14 degrees on either side
        near = (cut_[:, None] + np.arange(-6, 7)) % UW
        i = np.arange(h)[:, None]
        both = (ok[n] & ok[b])[i, near]
        gap = ((col[n] - col[b])[i, near] * both[..., None]).sum(1)
        w = ndi.gaussian_filter1d(both.sum(1).astype(float), 4)
        gap = ndi.gaussian_filter1d(gap, 4, axis=0) / np.maximum(w, 1)[:, None]
        rel = (np.arange(UW)[None] - cut_[:, None] + UW // 2) % UW - UW // 2
        ramp = np.clip(1 - np.abs(rel) / (UW * 14 / 360), 0, 1)[..., None] * gap[:, None] / 2
        col[n], col[b] = col[n] - ramp, col[b] + ramp
    for n in range(4):
        d0, d1 = cuts[n - 1] - (UW if n == 0 else 0), cuts[n]
        x = np.arange(UW)[None]
        c = n * UW // 4
        rel = (x - c + UW // 2) % UW - UW // 2
        w = np.clip(np.minimum(rel - (d0 - c)[:, None], (d1 - c)[:, None] - rel) / 8 + 0.5, 0, 1) * ok[n]
        out += col[n] * w[..., None]
        known |= w > 0.02
        share.append(w)
    return out / np.maximum(sum(share), 1e-6)[..., None], known


def surface(P, v, h, UW):
    """points of a grid P (rows x around, v = height 0 .. 1 of each row) at the centres of h x UW texels"""
    n = P.shape[1]
    vv = np.interp((np.arange(h) + 0.5) / h, v, np.arange(len(v)))
    grid = np.concatenate([P, P[:, :1]], 1)
    ij = np.meshgrid(vv, (np.arange(UW) + 0.5) / UW * n, indexing='ij')
    return np.stack([ndi.map_coordinates(grid[..., k], ij, order=1) for k in range(3)], -1)


def scallop(t, power=0.55):
    """round lobes: 1 in the middle of each whole t, 0 half way between two"""
    return np.abs(np.cos(np.pi * np.asarray(t, float))) ** power


def lacework(img, x, up, q, dark, light):
    """A65: black lace painted on cloth. x = px along the edge, up = px from the (scalloped) edge; q = strength of the rim, the
    threads, the row of eyelets and the net, border = px that the rim is wide, eyelet = px from one hole to the next, mesh = px of
    the net's meshes"""
    over = lambda img, c, w: img + (np.asarray(c, float) - img) * np.clip(w, 0, 1)[..., None]
    line = lambda at, wide: np.clip(1.4 - np.abs(up - at) / wide, 0, 1)
    e, m, up = q['eyelet'], q['mesh'], up - q['border'] + 1
    a, b = (np.abs((x + s * up * 1.15) / m % 1 - 0.5) * 2 for s in (1, -1))  # 1 on the threads, 0 in the holes
    inside = np.clip(up - (e + 1.6), 0, 1) * np.clip((q['high'] - up) / q['high'] * 2.5, 0, 1)
    img = over(img, dark, q['net'] * inside * np.clip(1.5 - 1.6 * np.maximum(a, b), 0, 1))
    img = over(img, light, 0.45 * q['net'] * inside * np.clip((np.maximum(a, b) - 0.75) * 5, 0, 1))
    hole = np.hypot((x / e % 1 - 0.5) * e, up - (1.5 + e / 2))
    img = over(img, dark, q['holes'] * np.clip((0.36 * e - hole) / 0.2, 0, 1))
    for at in (1.35, 1.75 + e):
        img = over(img, light, q['thread'] * line(at, 0.28))
    return over(img, dark, q['rim'] * np.clip((1.1 - up) / 0.3, 0, 1))


def clip(F, rows, row, keep, spare, attrs, extra, joints):
    """cut the faces that cross a row (rows = row of each vertex, spare = vertices that no cut touches); keep = -1 above
    it, 1 below. The new corners are blends of the old: their attributes are appended to the lists in extra"""
    inside_ = (rows[F] - row) * keep > 0
    cross = inside_.any(1) & ~inside_.all(1) & ~spare[F].any(1)
    out = [F[~cross & (inside_.all(1) | spare[F].any(1))]]
    n0 = len(rows) + sum(map(len, extra['POSITION']))
    new = []

    def corner(a, b):
        f = (row - rows[a]) / (rows[b] - rows[a])
        new.append((a, b, f))
        return n0 + len(new) - 1
    more = []
    for tri, ins in zip(F[cross], inside_[cross]):
        i = int(np.argmax(ins)) if ins.sum() == 1 else int(np.argmin(ins))
        a, b, c = tri[i], tri[(i + 1) % 3], tri[(i + 2) % 3]
        ab, ac = corner(a, b), corner(a, c)
        more += [[a, ab, ac]] if ins.sum() == 1 else [[ab, b, c], [ab, c, ac]]
    if new:
        a, b, f = (np.array(x) for x in zip(*new))
        f = f[:, None]
        BJ, BW = attrs['JOINTS_0'].astype(int), attrs['WEIGHTS_0'].astype(float)
        for k, v in attrs.items():
            if k.startswith('JOINTS'):
                continue
            if k.startswith('WEIGHTS'):
                full = np.zeros((len(a), joints))
                for src_, w in ((a, 1 - f), (b, f)):
                    for q in range(4):
                        np.add.at(full, (np.arange(len(a)), BJ[src_, q]), (BW[src_, q:q + 1] * w)[:, 0])
                j = np.argsort(-full, 1)[:, :4]
                w = np.take_along_axis(full, j, 1)
                extra['JOINTS_0'].append(np.where(w > 0, j, 0))
                extra[k].append(w / w.sum(1, keepdims=True))
            else:
                extra[k].append(v[a] * (1 - f) + v[b] * f)
        out.append(np.array(more))
    return np.vstack(out)
