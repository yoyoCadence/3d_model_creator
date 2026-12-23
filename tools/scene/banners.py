"""The cloth of the levels' banners: blender/textures/banner_{ember,grove,moon,frost}.png (320 x 800), drawn from scratch.

Usage: python3 tools/scene/banners.py
"""
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "blender", "textures")
W, H, K = 320, 800, 3
CX, CY = W / 2, 0.40 * H


def flame(cx, cy, s, bend=0.10):
    t = np.linspace(0, 1, 24)
    w = 0.30 * np.sin(np.pi * t ** 0.60) * (1 - 0.35 * t)
    x = bend * np.sin(t * 5.5) * t
    L = [(cx + s * (a - b), cy - s * (c - 0.42)) for a, b, c in zip(x, w, t)]
    R = [(cx + s * (a + b), cy - s * (c - 0.42)) for a, b, c in zip(x, w, t)]
    return L + R[::-1]


def polar(cx, cy, pts):
    return [(cx + r * math.sin(a), cy - r * math.cos(a)) for r, a in pts]


class Sheet:
    def __init__(self, field, ink):
        self.im = Image.new("RGB", (W * K, H * K), field)
        self.d = ImageDraw.Draw(self.im)
        self.field, self.ink = field, ink

    def poly(self, P, c=None):
        self.d.polygon([(x * K, y * K) for x, y in P], fill=c or self.ink)

    def line(self, P, w, c=None):
        P = [(x * K, y * K) for x, y in P]
        self.d.line(P, fill=c or self.ink, width=round(w * K), joint="curve")
        for x, y in (P[0], P[-1]):
            self.d.ellipse([x - w * K / 2, y - w * K / 2, x + w * K / 2, y + w * K / 2], fill=c or self.ink)

    def ring(self, r, w, c=None):
        self.d.ellipse([(CX - r) * K, (CY - r) * K, (CX + r) * K, (CY + r) * K], outline=c or self.ink, width=round(w * K))


def ember(s):
    s.ring(66, 5)
    for k in range(16):
        a, ln = 2 * math.pi * k / 16, 122 if k % 2 == 0 else 100
        s.poly(polar(CX, CY, [(76, a - 0.075), (92, a - 0.06 + 0.05), (ln, a + 0.05), (92, a + 0.085 + 0.05), (76, a + 0.075)]))
    s.poly(flame(CX, CY + 4, 104))
    s.poly(flame(CX + 2, CY + 22, 56, 0.14), s.field)
    s.poly(flame(CX + 2, CY + 30, 28, 0.14))


def grove(s):
    s.ring(112, 5)
    t = np.linspace(0, 1, 30)
    w = 58 * np.sin(np.pi * t ** 0.72) ** 0.9
    s.poly([(CX - a, CY + 92 - 184 * q) for a, q in zip(w, t)] + [(CX + a, CY + 92 - 184 * q) for a, q in zip(w, t)][::-1])
    s.line([(CX, CY + 118), (CX, CY - 74)], 5, s.field)
    for i in range(6):
        y = CY + 62 - 24 * i
        r = 50 * math.sin(math.pi * ((CY + 92 - y) / 184) ** 0.72) ** 0.9 * 0.92
        for sx in (-1, 1):
            s.line([(CX, y), (CX + sx * 0.55 * r, y - 0.42 * r), (CX + sx * r, y - 0.60 * r)], 3.4, s.field)
    for sx in (-1, 1):                                       # two sprigs under the ring
        for i in range(4):
            a = math.pi - sx * (0.30 + 0.24 * i)
            x, y = CX + 128 * math.sin(a), CY - 128 * math.cos(a)
            s.poly([(x + 13 * math.sin(a + q) * k, y - 13 * math.cos(a + q) * k) for q, k in ((0, 1.2), (1.0, 0.55), (2.6, 0.8), (math.pi, 1.0), (-2.6, 0.8), (-1.0, 0.55))])


def moon(s):
    s.ring(116, 4)
    a = np.linspace(-0.62 * math.pi, 0.62 * math.pi, 40)
    out = [(CX - 82 * math.cos(q) + 6, CY - 82 * math.sin(q)) for q in a]
    b = np.linspace(0.62 * math.pi, -0.62 * math.pi, 40)
    x0 = 82 * math.cos(0.62 * math.pi)
    y0 = 82 * math.sin(0.62 * math.pi)
    r = 78.0
    dx = math.sqrt(max(r * r - y0 * y0, 0))
    c = np.linspace(math.asin(min(1, y0 / r)), -math.asin(min(1, y0 / r)), 40)
    del b
    s.poly(out + [(CX + 6 - x0 + dx - r * math.cos(q), CY - r * math.sin(q) * -1) for q in c])
    for x, y, k in ((30, -6, 27), (62, -44, 12), (64, 38, 14)):
        s.poly([(CX + x + k * m * math.sin(q), CY + y - k * m * math.cos(q)) for q, m in ((math.pi * i / 4, 1.0 if i % 2 == 0 else 0.26) for i in range(8))])


def frost(s):
    s.ring(118, 4)
    for k in range(6):
        a = math.pi * k / 3
        u, v = (math.sin(a), -math.cos(a)), (math.cos(a), math.sin(a))
        at = lambda r, q=0.0: (CX + u[0] * r + v[0] * q, CY + u[1] * r + v[1] * q)      # noqa: E731
        s.line([at(0), at(96)], 7)
        for r, b in ((34, 20), (56, 30), (78, 17)):
            for q in (-1, 1):
                s.line([at(r), at(r + 0.62 * b, q * b)], 5)
        s.poly([at(108), at(98, 7), at(88), at(98, -7)])


def finish(s, name, seed):
    d, ink = s.d, s.ink
    for x in (14, 24):                                       # woven borders
        w = 5 if x == 14 else 1.8
        for q in (x, W - x):
            d.line([(q * K, 0), (q * K, H * K)], fill=ink, width=round(w * K))
    for y in (26, 640, 652, 724):
        d.line([(24 * K, y * K), ((W - 24) * K, y * K)], fill=ink, width=round((4 if y in (26, 652) else 1.8) * K))
    for i in range(7):                                       # a band of lozenges
        x = 24 + (W - 48) * (i + 0.5) / 7
        s.poly([(x, 660), (x + 15, 688), (x, 716), (x - 15, 688)])
        s.poly([(x, 674), (x + 7.5, 688), (x, 702), (x - 7.5, 688)], s.field)
    a = np.asarray(s.im.resize((W, H), Image.LANCZOS), dtype=float) / 255
    g = np.random.default_rng(seed)
    big = np.asarray(Image.fromarray((g.random((18, 8)) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(14)), dtype=float) / 255
    weave = 1 + 0.055 * (np.indices((H, W)).sum(0) % 2 - 0.5) + 0.05 * (g.random((H, W)) - 0.5)
    y = np.linspace(0, 1, H)[:, None]
    fade = (0.90 + 0.30 * (big - 0.5)) * (1 - 0.30 * np.clip(y - 0.72, 0, 1) / 0.28)      # bleached in patches, dirty toward the hem
    a = np.clip(a * (weave * fade)[..., None], 0, 1)
    Image.fromarray((a * 255).round().astype(np.uint8)).save(f"{OUT}/banner_{name}.png")


for name, field, ink, draw in (("ember", "#8E2426", "#E0B452", ember), ("grove", "#1C5B4B", "#D9B85C", grove), ("moon", "#27427E", "#D5DEEC", moon), ("frost", "#4C6C96", "#E4ECF6", frost)):
    sheet = Sheet(field, ink)
    draw(sheet)
    finish(sheet, name, len(name) * 7)
    print(name)
