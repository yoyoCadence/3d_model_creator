"""The leaves of the cloud garden: blender/textures/foliage.png (1024 x 512, see-through). Left half: four sprays of cherry blossom.
Right half: four tufts of pine needles. blender/build_sky.py lays them on cards. Drawn here from nothing, so there is no licence to mind.

Usage: python3 tools/scene/foliage.py
"""
import math
import os
import random

import numpy as np
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "blender", "textures", "foliage.png")
N, S = 256, 4                                                # a tile, and how many times larger it is drawn


def mix(a, b, t):
    return tuple(int(round(x + (y - x) * t)) for x, y in zip(a, b))


def flower(d, rng, x, y, r, tone, turn, squash, lean):
    """Five notched petals, each a shade apart, a darker heart, stamens."""
    pale, pink, deep = (255, 241, 244), (248, 188, 207), (206, 92, 132)
    c, s = math.cos(lean), math.sin(lean)

    def put(u, v):                                           # seen a little from the side
        v *= squash
        return x + u * c - v * s, y + u * s + v * c
    for k in range(5):
        a, w = turn + 2 * math.pi * k / 5, 0.62 * r
        ax, ay = math.cos(a), math.sin(a)
        rim = []
        for i in range(17):
            t = i / 16 * 2 - 1
            q = math.sqrt(max(0, 1 - abs(t) ** 2.6))
            out = 0.30 * r + 0.70 * r * q - (0.17 * r * max(0, 1 - abs(t) * 5.0))
            rim.append(put(ax * out - ay * w * t, ay * out + ax * w * t))
        body = mix(mix(pale, pink, min(1, max(0, tone + rng.uniform(-0.16, 0.16)))), (182, 96, 130), max(0, tone - 0.75) * 1.4)
        d.polygon([put(0, 0)] + rim, fill=(*body, 255))
        d.line(rim, fill=(*mix(body, deep, 0.20), 255), width=max(1, int(r * 0.045)))
        for t in (-0.32, 0.0, 0.32):                         # veins, darker to the heart
            d.line([put(ax * 0.10 * r - ay * w * t * 0.2, ay * 0.10 * r + ax * w * t * 0.2), put(ax * 0.56 * r - ay * w * t, ay * 0.56 * r + ax * w * t)], fill=(*mix(body, deep, 0.22), 255), width=max(1, int(r * 0.05)))
    h = 0.11 * r
    d.ellipse([x - h, y - h * squash, x + h, y + h * squash], fill=(*mix(deep, body, 0.35), 255))
    for k in range(9):
        a, l = turn + 0.3 + 2 * math.pi * k / 9, r * rng.uniform(0.28, 0.42)
        p = put(math.cos(a) * l, math.sin(a) * l)
        d.line([put(0, 0), p], fill=(236, 150, 172, 255), width=max(1, int(r * 0.03)))
        q = r * 0.040
        d.ellipse([p[0] - q, p[1] - q, p[0] + q, p[1] + q], fill=(250, 226, 170, 255))


def spray(seed):
    rng, m = random.Random(seed), N * S
    im = Image.new("RGBA", (m, m), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    twig = (104, 66, 62, 255)
    for _ in range(4):
        a = rng.uniform(0, 6.28)
        p = [(m / 2, m / 2)]
        for _ in range(4):
            a += rng.uniform(-0.4, 0.4)
            p.append((p[-1][0] + math.cos(a) * m * 0.10, p[-1][1] + math.sin(a) * m * 0.10))
        d.line(p, fill=twig, width=int(m * 0.012), joint="curve")
    spots = []
    for layer, (n, spread, tone, size) in enumerate(((34, 0.44, 1.05, 0.066), (30, 0.42, 0.62, 0.068), (26, 0.36, 0.22, 0.070))):
        k = 0
        for _ in range(900):
            if k >= n:
                break
            a, q = rng.uniform(0, 6.28), math.sqrt(rng.random()) * spread * (0.80 + 0.20 * math.sin(3 * rng.random() + seed))
            x, y = 0.5 + q * math.cos(a), 0.5 + q * math.sin(a)
            r = size * rng.uniform(0.85, 1.15)
            if any(l == layer and math.hypot(x - u, y - v) < 1.15 * r for u, v, l in spots) or max(abs(x - 0.5), abs(y - 0.5)) + r > 0.49:
                continue
            spots.append((x, y, layer))
            flower(d, rng, x * m, y * m, r * m, tone, rng.uniform(0, 6.28), rng.uniform(0.62, 1.0), rng.uniform(0, 3.14))
            k += 1
        for _ in range(7):                                   # buds
            a, q = rng.uniform(0, 6.28), rng.uniform(0.25, 0.45)
            x, y, r = (0.5 + q * math.cos(a)) * m, (0.5 + q * math.sin(a)) * m, 0.016 * m
            d.ellipse([x - r, y - r, x + r, y + r], fill=(228, 118, 156, 255))
    return im


def tuft(seed):
    """Needles in pairs from the ends of a few twigs, dark below, lit above."""
    rng, m = random.Random(seed), N * S
    im = Image.new("RGBA", (m, m), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    dark, mid, lit = (30, 62, 46), (66, 112, 66), (148, 178, 92)
    for layer, (n, spread, t0) in enumerate(((9, 0.31, 0.0), (8, 0.30, 0.45), (6, 0.25, 0.85))):
        for _ in range(n):
            a, q = rng.uniform(0, 6.28), math.sqrt(rng.random()) * spread
            x, y, up = (0.5 + q * math.cos(a)) * m, (0.5 + q * math.sin(a)) * m, rng.uniform(-0.5, 0.5)
            for k in range(34):
                b = 2 * math.pi * k / 34 + rng.uniform(-0.09, 0.09)
                l = m * rng.uniform(0.13, 0.205)
                t = min(1, max(0, t0 + rng.uniform(-0.2, 0.2) - 0.18 * math.sin(b)))
                c = mix(dark, mid, t * 2) if t < 0.5 else mix(mid, lit, t * 2 - 1)
                e = (x + math.cos(b) * l, y + math.sin(b) * l * 0.92 + up)
                c0 = mix(c, dark, 0.45)
                h = ((x + e[0]) / 2, (y + e[1]) / 2)
                d.line([(x, y), h], fill=(*c0, 255), width=int(m * 0.0110))
                d.line([h, e], fill=(*c, 255), width=int(m * 0.0085))
            r = 0.011 * m
            d.ellipse([x - r, y - r, x + r, y + r], fill=(122, 86, 52, 255))
    return im


def blur(a, sigma):
    f = [np.exp(-2 * (np.pi * sigma * np.fft.fftfreq(n)) ** 2) for n in a.shape[:2]]
    return np.real(np.fft.ifft2(np.fft.fft2(a, axes=(0, 1)) * (f[0][:, None] * f[1][None])[..., None], axes=(0, 1)))


def bleed(a):
    """Colour carried out under the see-through part: no dark seams where the picture is shrunk."""
    rgb, k = a[..., :3].astype(np.float64), a[..., 3:].astype(np.float64) / 255
    out, w = rgb * k, k.copy()
    for s in (2, 6, 18, 60):
        p, q = blur(rgb * k, s), np.maximum(blur(k, s), 0)
        g = np.clip(q * 50, 0, 1) * np.clip(1 - w, 0, 1)
        out += p / np.maximum(q, 1e-5) * g
        w += g
    a = a.copy()
    a[..., :3] = np.clip(out / np.maximum(w, 1e-5), 0, 255)
    return a


sheet = np.zeros((2 * N, 4 * N, 4), np.uint8)
for i in range(4):
    for half, draw in ((0, spray), (2 * N, tuft)):
        t = draw(11 + 7 * i).resize((N, N), Image.LANCZOS)
        y, x = (i // 2) * N, half + (i % 2) * N
        sheet[y:y + N, x:x + N] = np.asarray(t)
for half in (0, 2 * N):
    sheet[:, half:half + 2 * N] = bleed(sheet[:, half:half + 2 * N])
Image.fromarray(sheet).save(OUT, optimize=True)
print(OUT, os.path.getsize(OUT) // 1024, "KB; covered", (sheet[..., 3] > 128).mean(0).reshape(4, -1).mean(1).round(2))
