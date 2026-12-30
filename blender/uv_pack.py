"""Lays the islands of a texture out as close as their true outlines allow (plain numpy; used by build_character.share_texels).

Every island is turned so that the box round it is smallest and drawn on a coarse grid. The big ones go first, each in whichever of four
directions it comes to lie lowest; the many small ones, as boxes, then fill the holes left between them.
The scale is the largest at which everything still finds a place."""
import math

import numpy as np


def _turn(p, q, w, h):
    """Points of a drawing w wide and h high, after q quarter turns of it (as np.rot90(mask, -q) turns the cells, rows counted upward)."""
    x, y = p[..., 0], p[..., 1]
    return np.stack([(x, y), (h - y, x), (w - x, h - y), (y, w - x)][q], -1)


def _straight(T, isle, n):
    """Turns each island to its smallest box (steps of 3 degrees; one that lies straight already stays as it is), then to lie at 0, 0."""
    best, angle = np.full(n, np.inf), np.zeros(n)
    for a in range(0, 90, 3):
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        q = T @ np.array([[c, s], [-s, c]])
        lo, hi = np.full((n, 2), np.inf), np.full((n, 2), -np.inf)
        for k in range(3):
            np.minimum.at(lo, isle, q[:, k])
            np.maximum.at(hi, isle, q[:, k])
        box = (hi - lo).prod(1) * (1.0 if a == 0 else 1.03)
        k = box < best
        best[k], angle[k] = box[k], math.radians(a)
    c, s = np.cos(angle)[isle][:, None], np.sin(angle)[isle][:, None]
    T = np.stack([T[..., 0] * c - T[..., 1] * s, T[..., 0] * s + T[..., 1] * c], -1)
    lo, hi = np.full((n, 2), np.inf), np.full((n, 2), -np.inf)
    for k in range(3):
        np.minimum.at(lo, isle, T[:, k])
        np.maximum.at(hi, isle, T[:, k])
    return T - lo[isle][:, None], hi - lo


def _draw(T, faces, scale, gap):
    """The cells an island touches, with `gap` cells of space round it. -> bool (h, w); the island lies at `gap` in it."""
    t = T[faces] * scale + gap
    size = np.ceil(t.max((0, 1)) + gap).astype(int)
    out = np.zeros((max(size[1], 1), max(size[0], 1)), bool)
    long = np.sqrt(((t - np.roll(t, 1, axis=1)) ** 2).sum(-1)).max(1)
    steps = np.ceil(long / 0.5).astype(int) + 1
    for m in np.unique(steps):
        i, j = np.meshgrid(np.arange(m + 1), np.arange(m + 1), indexing="ij")
        k = i + j <= m
        w = np.stack([i[k], j[k], m - i[k] - j[k]], 1) / m
        p = np.einsum("pk,fkc->fpc", w, t[steps == m]).reshape(-1, 2)
        for dx, dy in ((-gap, -gap), (gap, -gap), (-gap, gap), (gap, gap), (0, 0)):
            x = np.clip((p[:, 0] + dx).astype(int), 0, out.shape[1] - 1)
            y = np.clip((p[:, 1] + dy).astype(int), 0, out.shape[0] - 1)
            out[y, x] = True
    return out


def _try(T, groups, size, order, scale, G, margin, big):
    """Lays everything out on a page of G x G cells. scale: cells per unit; margin: cells round an island. -> [(quarter turn, x, y, width and height
    of its drawing before the turn)] or None."""
    page, at = np.zeros((G, G), bool), [None] * len(order)
    F, freq = np.zeros((G, G // 2 + 1), complex), False
    for nth, i in enumerate(order):
        w, h = size[i] * scale + 2 * margin
        if min(w, h) > G or max(w, h) > G:
            return None
        if nth < big and min(w, h) > 2.2:
            mask = _draw(T, groups[i], scale, margin)
            if not freq:
                F, freq = np.fft.rfft2(page.astype(np.float32)), True
            best = None
            for q in range(4):
                m = np.rot90(mask, -q) if q else mask                       # (rows go up the page: a turn of the drawing is one the other way)
                H, W = m.shape
                if H > G or W > G:
                    continue
                M = np.conj(np.fft.rfft2(m.astype(np.float32), (G, G)))
                hit = np.fft.irfft2(F * M, (G, G))[:G - H + 1, :G - W + 1]
                free = hit < 0.5
                if not free.any():
                    continue
                y = np.arange(G - H + 1)[:, None] + H
                cost = np.where(free, y + 0.02 * np.arange(G - W + 1)[None], np.inf)
                low = cost.min()
                y0, x0 = np.unravel_index(cost.argmin(), cost.shape)
                key = (low + 0.35 * H, q)
                if best is None or key < best[0]:
                    best = key, q, x0, y0, m
            if best is None:
                return None
            _, q, x0, y0, m = best
            page[y0:y0 + m.shape[0], x0:x0 + m.shape[1]] |= m
            freq = False
            at[nth] = q, x0, y0, mask.shape[1], mask.shape[0]
        else:
            # a small one, as a box, into the first hole that takes it
            W, H = int(math.ceil(w)), int(math.ceil(h))
            S = np.zeros((G + 1, G + 1), np.int32)
            S[1:, 1:] = page.cumsum(0, dtype=np.int32).cumsum(1)
            best = None
            for q, (a, b) in enumerate(((W, H), (H, W)) if W != H else ((W, H),)):
                free = S[b:, a:] - S[:-b, a:] - S[b:, :-a] + S[:-b, :-a] == 0
                k = int(free.argmax())
                y0, x0 = divmod(k, free.shape[1])
                if free[y0, x0] and (best is None or y0 + b < best[0]):
                    best = y0 + b, q, x0, y0, a, b
            if best is None:
                return None
            _, q, x0, y0, a, b = best
            page[y0:y0 + b, x0:x0 + a] = True
            at[nth] = q, x0, y0, W, H
    return at


def pack(T, isle, margin, log=print):
    """T: (faces, 3, 2) uv; isle: island number by face; margin: space round an island as a fraction of the page. -> the new uv"""
    isle = np.unique(isle, return_inverse=True)[1]
    n = isle.max() + 1
    T, size = _straight(np.asarray(T, float), isle, n)
    by = np.argsort(isle, kind="stable")
    groups = np.split(by, np.cumsum(np.bincount(isle))[:-1])
    e, f = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
    area = np.bincount(isle, weights=np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]) / 2)
    order = np.argsort(-size.max(1) * np.sqrt(size.prod(1)))
    box = size.prod(1)[order]
    big = int(np.searchsorted(np.cumsum(box) / box.sum(), 0.92)) + 1         # (these get their true outlines)

    def search(G, a, b, turns):
        """Between a scale that fits and one that does not (page widths per unit)."""
        found = None
        for _ in range(turns):
            k = (a + b) / 2
            at = _try(T, groups, size, order, k * G, G, margin * G, big)
            if at:
                a, found = k, (k, G, at)
            else:
                b = k
        return a, found
    full = 1 / math.sqrt(area.sum())                                          # (as if nothing were wasted)
    k, found = search(256, 0.3 * full, full, 6)
    lo = k
    for grow in (1.10, 1.07, 1.045, 1.025, 1.01, 1.0, 0.98, 0.95):            # (a finer grid wastes less round each island)
        at = _try(T, groups, size, order, k * grow * 512, 512, margin * 512, big)
        if at:
            found, lo = (k * grow, 512, at), k * grow
            break
    k, G, at = found
    out = np.empty_like(T)
    for i, (q, x, y, w, h) in zip(order, at):
        out[groups[i]] = (_turn(T[groups[i]] * k * G + margin * G, q, w, h) + [x, y]) / G
    log(f"  islands: {n}, {big} by their outline; {area.sum() * k * k * 100:.0f} % of the page painted")
    return out
