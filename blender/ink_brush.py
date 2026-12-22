"""Ink paintings for clothes and paper: brush strokes, lotus leaves and flowers, plum branches (Pillow + numpy).

Every function draws on a Sheet (premultiplied RGBA floats). The finished picture goes on a mesh with ink_parts.painted().
"""
from __future__ import annotations

import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

INK, RED = (0.030, 0.029, 0.031), (0.480, 0.036, 0.028)                       # linear


class Sheet:
    def __init__(self, w, h, seed=1):
        self.w, self.h = w, h
        self.rgb, self.a = np.zeros((h, w, 3)), np.zeros((h, w))
        self.rng = np.random.default_rng(seed)
        self.tooth = self._noise(3)                      # the paper's tooth, for a dry brush
        pool = 0.45 * self._noise(90) + 0.33 * self._noise(34) + 0.22 * self._noise(11)
        self.pool = np.clip((pool - pool.mean()) / pool.std() * 0.22 + 0.5, 0, 1)                  # how a wash settles

    def _noise(self, cell):
        n = self.rng.random((self.h // cell + 3, self.w // cell + 3))
        return np.asarray(Image.fromarray((n * 255).astype("uint8")).resize((self.w, self.h), Image.BICUBIC)) / 255.0

    def lay(self, mask, colour):
        """Ink over what is there. mask: (density 0..1, window) as shape() gives it, or a full-size array."""
        m, win = mask if isinstance(mask, tuple) else (mask, (slice(None), slice(None)))
        m = np.clip(m, 0, 1)
        self.rgb[win] = self.rgb[win] * (1 - m[..., None]) + np.asarray(colour) * m[..., None]
        self.a[win] = self.a[win] + m * (1 - self.a[win])

    def shape(self, poly, blur=0.0):
        """A filled polygon (pixels) as (mask, window)."""
        P = np.asarray(poly, dtype=float)
        pad = int(3 * blur) + 3
        x0, y0 = max(0, int(P[:, 0].min()) - pad), max(0, int(P[:, 1].min()) - pad)
        x1, y1 = min(self.w, int(P[:, 0].max()) + pad + 1), min(self.h, int(P[:, 1].max()) + pad + 1)
        if x1 <= x0 or y1 <= y0:
            return np.zeros((0, 0)), (slice(0, 0), slice(0, 0))
        im = Image.new("L", ((x1 - x0) * 2, (y1 - y0) * 2))
        ImageDraw.Draw(im).polygon([(2 * (x - x0), 2 * (y - y0)) for x, y in P], fill=255)
        im = im.resize((x1 - x0, y1 - y0), Image.BOX)
        if blur:
            im = im.filter(ImageFilter.GaussianBlur(blur))
        return np.asarray(im) / 255.0, (slice(y0, y1), slice(x0, x1))

    def disc(self, x, y, rx, ry=None, blur=0.6):
        return self.shape([(x + rx * math.cos(b), y + (ry or rx) * math.sin(b)) for b in np.linspace(0, 6.28, 20)], blur)

    def stroke(self, pts, widths, colour=INK, density=0.92, dry=0.0):
        """One brush stroke through points; dry: 0 wet .. 1 the paper shows through toward its end."""
        P = spline(pts, 60)
        w = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(widths)), widths)
        t = np.gradient(P, axis=0)
        t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
        n = np.stack([-t[:, 1], t[:, 0]], 1)
        jag = 1 + 0.10 * np.sin(np.arange(len(P)) * 0.9 + self.rng.uniform(0, 6)) * (0.3 + dry)
        L, R = P + n * (w * jag / 2)[:, None], P - n * (w / 2)[:, None]
        m, win = self.shape(np.concatenate([L, R[::-1]]), 0.7)
        m = m * density
        if dry:                                          # it gives out toward the end, in streaks
            yy, xx = np.mgrid[win]
            i = np.argmin((xx[..., None] - P[::4, 0]) ** 2 + (yy[..., None] - P[::4, 1]) ** 2, axis=-1) * 4 / len(P)
            m = m * np.clip(1.15 - 2.2 * dry * np.clip(i - 0.15, 0, 1) * (self.tooth[win] > 0.5 - 0.25 * dry), 0.10, 1)
        self.lay((m, win), colour)


def spline(pts, n):
    P = np.array(pts, dtype=float)
    P = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]])
    out = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        t = np.linspace(0, 1, max(4, n // (len(P) - 3)), endpoint=False)[:, None]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.concatenate(out + [P[-2:-1]])


def leaf(s, x, y, r, squash=0.42, tilt=0.0, density=0.75):
    """A lotus leaf seen from the side: a pool of ink with veins and a torn, darker rim."""
    a = np.linspace(0, 2 * math.pi, 90, endpoint=False)
    rim = r * (1 + 0.05 * np.sin(5 * a + s.rng.uniform(0, 6)) + 0.035 * np.sin(11 * a + s.rng.uniform(0, 6)))
    px, py = rim * np.cos(a), rim * np.sin(a) * squash
    c, q = math.cos(tilt), math.sin(tilt)
    X, Y = x + px * c - py * q, y + px * q + py * c
    m, win = s.shape(np.stack([X, Y], 1), r * 0.02)
    yy, xx = np.mgrid[win]
    u, v = (xx - x) * c + (yy - y) * q, (-(xx - x) * q + (yy - y) * c) / squash
    d = np.hypot(u, v) / r
    tone = density * (0.30 + 1.05 * (s.pool[win] - 0.35)) + 0.42 * np.clip((d - 0.62) / 0.36, 0, 1) ** 1.6 + 0.25 * np.clip(1 - d / 0.35, 0, 1)
    s.lay((m * np.clip(tone, 0.06, 0.92), win), INK)
    for k in range(9):
        b = 2 * math.pi * k / 9 + 0.2
        ex, ey = r * 0.86 * math.cos(b), r * 0.86 * math.sin(b) * squash
        s.stroke([(x, y), (x + (ex * c - ey * q) * 0.5, y + (ex * q + ey * c) * 0.5 - r * 0.02), (x + ex * c - ey * q, y + ex * q + ey * c)], [r * 0.026, r * 0.015, 1.0], INK, 0.8)


def flower(s, x, y, r, up=-math.pi / 2, open_=1.0):
    """A lotus from the side: outer petals low and wide, inner ones upright; red runs in from the tips."""
    def petal(ang, ln, wd):
        d = np.array([math.cos(ang), math.sin(ang)])
        n = np.array([-d[1], d[0]])
        o = np.array([x, y])
        pts = [o, o + d * ln * 0.35 + n * wd * 0.8, o + d * ln * 0.72 + n * wd * 0.72, o + d * ln, o + d * ln * 0.72 - n * wd * 0.72, o + d * ln * 0.35 - n * wd * 0.8, o]
        P = spline(pts, 60)
        m, win = s.shape(P, 0.6)
        s.lay((m, win), (0.86, 0.82, 0.76))              # paper white inside
        yy, xx = np.mgrid[win]
        along = ((xx - o[0]) * d[0] + (yy - o[1]) * d[1]) / ln
        s.lay((m * np.clip((along - 0.25) / 0.45, 0, 1) * (0.95 + 0.5 * (s.pool[win] - 0.5)), win), RED)
        s.stroke(P[: len(P) // 2 + 2], [1.0, r * 0.045, r * 0.035], INK, 0.9)
        s.stroke(P[len(P) // 2:], [r * 0.035, r * 0.05, 1.0], INK, 0.9)
    for a, ln, wd in ((-1.30, 0.95, 0.20), (1.30, 0.95, 0.20), (-0.88, 1.05, 0.23), (0.88, 1.05, 0.23), (-0.46, 1.08, 0.24), (0.46, 1.08, 0.24), (-0.16, 1.0, 0.22), (0.2, 0.96, 0.22)):
        petal(up + a * open_, r * ln, r * wd)


def stem(s, x0, y0, x1, y1, w, sway=0.0):
    mx, my = (x0 + x1) / 2 + sway, (y0 + y1) / 2
    s.stroke([(x0, y0), (mx, my), (x1, y1)], [w, w * 0.8, w * 0.9], INK, 0.8, dry=0.25)
    for t in np.linspace(0.12, 0.9, 9):                  # its little thorns
        px, py = (1 - t) ** 2 * x0 + 2 * t * (1 - t) * mx + t * t * x1, (1 - t) ** 2 * y0 + 2 * t * (1 - t) * my + t * t * y1
        m, win = s.shape([(px + w * 0.9, py), (px, py - w * 0.4), (px - w * 0.9, py + w * 0.2), (px, py + w * 0.5)])
        s.lay((m * 0.7, win), INK)


def lotus_pond(w=2048, h=768, seed=5):
    """A long strip for a skirt: two stands of lotus with open paper between them. Its lower edge is the waterline."""
    s = Sheet(w, h, seed)
    r = s.rng
    for cx, k in ((0.245 * w, 1.0), (0.70 * w, 0.86)):
        stems = [(-150, 330, 26), (-20, 500, -30), (96, 390, 24), (206, 268, -14), (-262, 214, 10)]
        for dx, up, sway in stems:
            stem(s, cx + dx * 0.55 * k, h, cx + dx * k, h - up * k, 6.5 * k, sway * k)
        leaf(s, cx - 150 * k, h - 332 * k, 118 * k, 0.40, -0.12)
        leaf(s, cx + 206 * k, h - 262 * k, 134 * k, 0.36, 0.15, 0.62)
        leaf(s, cx - 270 * k, h - 196 * k, 92 * k, 0.34, 0.05, 0.50)
        flower(s, cx - 20 * k, h - 494 * k, 98 * k)
        flower(s, cx + 96 * k, h - 384 * k, 60 * k, -math.pi / 2 + 0.25, 0.42)                         # a bud
        for _ in range(9):                               # reeds
            x = cx + r.uniform(-330, 330) * k
            ln, lean = r.uniform(150, 380) * k, r.uniform(-70, 70) * k
            s.stroke([(x, h), (x + lean * 0.35, h - ln * 0.6), (x + lean, h - ln)], [6 * k, 4 * k, 0.6], INK, r.uniform(0.35, 0.75), dry=0.5)
        for _ in range(16):
            x, y, q = cx + r.uniform(-300, 300) * k, h - r.uniform(40, 520) * k, r.uniform(1.5, 4.5) * k
            m, win = s.disc(x, y, q)
            s.lay((m * 0.55, win), INK)
    return s


def plum_branch(n=1024, seed=3):
    """A round picture for an umbrella: one plum branch across, blossoms in red, a ring of wash toward the rim."""
    s = Sheet(n, n, seed)
    r = s.rng
    yy, xx = np.mgrid[0:n, 0:n]
    d = np.hypot(xx - n / 2, yy - n / 2) / (n / 2)
    s.lay(np.clip((d - 0.70) / 0.30, 0, 1) ** 1.3 * (0.62 + 1.3 * (s.pool - 0.5)), INK)
    s.lay(np.clip(1 - np.abs(d - 0.66) / 0.006, 0, 1) * 0.75, RED)
    k = n / 1024
    main = [(110, 700), (260, 610), (360, 640), (500, 520), (640, 470), (760, 350), (880, 300)]
    s.stroke([(x * k, y * k) for x, y in main], [46 * k, 42 * k, 32 * k, 28 * k, 20 * k, 13 * k, 4 * k], INK, 0.97, dry=0.38)
    twigs = [[(330, 630), (400, 740), (520, 800), (600, 880)], [(500, 520), (520, 400), (470, 290), (500, 190)], [(640, 470), (730, 540), (840, 560), (930, 620)], [(420, 590), (330, 480), (230, 440)], [(760, 350), (740, 250), (790, 160)]]
    for t in twigs:
        s.stroke([(x * k, y * k) for x, y in t], [18 * k, 13 * k, 9 * k, 3 * k], INK, 0.95, dry=0.25)

    def blossom(x, y, q, full=True):
        a0 = r.uniform(0, 6.28)
        for i in range(5 if full else 3):
            a = a0 + 2 * math.pi * i / 5
            c = (x + 0.62 * q * math.cos(a), y + 0.62 * q * math.sin(a))
            m, win = s.shape([(c[0] + 0.56 * q * math.cos(b) * (1 + 0.06 * math.sin(3 * b)), c[1] + 0.56 * q * math.sin(b)) for b in np.linspace(0, 6.28, 26)], 0.8)
            s.lay((m * (0.90 + 0.5 * (s.pool[win] - 0.5)), win), RED)
        for i in range(9):
            a = 2 * math.pi * i / 9
            s.stroke([(x, y), (x + 0.42 * q * math.cos(a), y + 0.42 * q * math.sin(a))], [1.2, 2.0 * k], INK, 0.9)
    for t in [main] + twigs:
        P = spline([(x * k, y * k) for x, y in t], 60)
        for f in np.linspace(0.30, 0.97, 4) + r.uniform(-0.05, 0.03, 4):
            p = P[int(f * (len(P) - 1))]
            blossom(p[0] + r.uniform(-16, 16) * k, p[1] + r.uniform(-16, 16) * k, r.uniform(24, 42) * k, r.random() > 0.2)
    for _ in range(14):                                  # petals let go
        a, q = r.uniform(0, 6.28), r.uniform(4, 8) * k
        x, y = n / 2 + r.uniform(0.1, 0.55) * n * math.cos(a), n / 2 + r.uniform(0.1, 0.55) * n * math.sin(a)
        m, win = s.disc(x, y, q * 1.5, q)
        s.lay((m * 0.85, win), RED)
    s.a[d > 0.995] = 0
    return s


def bamboo_leaf(s, x, y, ang, ln, density):
    d = np.array([math.cos(ang), math.sin(ang)])
    n = np.array([-d[1], d[0]]) * s.rng.uniform(-0.10, 0.10) * ln
    a = np.array([x, y])
    s.stroke([a, a + d * ln * 0.45 + n, a + d * ln], [ln * 0.03, ln * 0.13, ln * 0.115, ln * 0.06, 0.8], INK, density, dry=0.25)


def bamboo_stalk(s, x, y0, top, w, lean, density):
    """One stalk from y0 up to `top`: joints with a gap between them, twigs at the upper ones. Returns the joints."""
    n, y, out = max(4, round((y0 - top) / (w * 5.6))), y0, []
    for i in range(n):
        ln = (y0 - top) / n * (0.86 + 0.028 * i)
        x1, y1 = x + lean * ln * (1 + 0.05 * i), y - ln
        k = w * (1 - 0.35 * i / n)
        s.stroke([(x, y - 0.03 * ln), ((x + x1) / 2 + 0.02 * k, (y + y1) / 2), (x1, y1 + 0.03 * ln)], [k * 1.12, k * 0.92, k * 0.90, k * 1.10], INK, density, dry=0.35)
        s.stroke([(x1 - 0.62 * k, y1 + 0.012 * ln), (x1, y1 + 0.03 * ln), (x1 + 0.62 * k, y1 + 0.010 * ln)], [k * 0.12, k * 0.20, k * 0.12], INK, min(1, density * 1.25))
        out.append((x1, y1, k))
        x, y = x1, y1
    return out


def seal(s, x, y, size, text=""):
    """The painter's red seal: a worn square, the characters left white."""
    n = int(size * 4)
    im = Image.new("L", (n, n))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((n * 0.04, n * 0.03, n * 0.96, n * 0.97), n * 0.08, fill=255)
    d.rectangle((n * 0.12, n * 0.11, n * 0.88, n * 0.89), outline=0, width=max(1, n // 30))
    try:
        f = ImageFont.truetype("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc", int(n * 0.36))
        for i, ch in enumerate(text):
            d.text((n * 0.5, n * (0.31 + 0.38 * i)), ch, font=f, fill=0, anchor="mm", stroke_width=max(1, n // 90), stroke_fill=0)
    except (OSError, ImportError):                       # (no such font here: the seal stays plain)
        pass
    m = np.asarray(im.resize((int(size), int(size)), Image.LANCZOS)) / 255.0
    win = (slice(int(y), int(y) + m.shape[0]), slice(int(x), int(x) + m.shape[1]))
    s.lay((m * np.clip(0.96 + 0.45 * (s.pool[win] - 0.5), 0.82, 1), win), RED)


def bamboo_grove(w=2048, h=1024, seed=11):
    """A long strip for a robe: ink bamboo in two stands, pale stalks in the mist behind the dark ones."""
    s = Sheet(w, h, seed)
    r = s.rng
    for cx, k, sealed in ((0.15 * w, 0.80, False), (0.83 * w, 0.72, False), (0.49 * w, 1.0, True)):           # (the middle of the strip is his back)
        for dx, top, wd, lean, dens in ((-190, 0.40, 15, 0.06, 0.22), (170, 0.30, 17, -0.05, 0.25), (-60, 0.12, 24, 0.05, 0.82), (62, 0.36, 19, 0.10, 0.60)):
            joints = bamboo_stalk(s, cx + dx * k, h + 10, h * (1 - k) + top * h * k, wd * k, lean, dens)
            for i, (x, y, q) in enumerate(joints):
                if y > h * 0.80 or i < len(joints) - 5:
                    continue
                side = 1 if i % 2 else -1
                tip = (x + side * r.uniform(60, 120) * k, y - r.uniform(20, 60) * k)
                s.stroke([(x, y), ((x + tip[0]) / 2, (y + tip[1]) / 2 - 8 * k), tip], [q * 0.22, q * 0.16, q * 0.10], INK, dens)
                for base in (tip, ((x + tip[0]) / 2, (y + tip[1]) / 2 - 8 * k)):                     # leaves hang in threes and fours
                    for a in r.permutation([0.35, 0.80, 1.25, 1.75, 2.3])[: r.integers(3, 5)]:
                        bamboo_leaf(s, *base, a + r.uniform(-0.12, 0.12), r.uniform(80, 140) * k, min(0.95, dens * r.uniform(0.85, 1.2)))
        for _ in range(9):
            bamboo_leaf(s, cx + r.uniform(-230, 230) * k, h - r.uniform(20, 90) * k, r.uniform(0.6, 2.5), r.uniform(50, 80) * k, 0.45)
        if sealed:
            seal(s, cx + 225 * k, h * 0.33, 96, "墨白")
    return s


if __name__ == "__main__":                               # python3 blender/ink_brush.py out.png : look at them
    import sys
    for i, s in enumerate((lotus_pond(), plum_branch(), bamboo_grove())):
        im = s.rgb * s.a[..., None] + np.array((0.86, 0.84, 0.78)) * (1 - s.a[..., None])
        Image.fromarray((np.clip(im, 0, 1) ** (1 / 2.2) * 255).astype("uint8")).save(sys.argv[1].replace(".png", f"{i}.png"))
