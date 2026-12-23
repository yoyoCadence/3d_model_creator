"""Surface detail for the levels' stone, rock, ground and bark: blender/textures/<name>_{d,n}.jpg (512 px, seamless).

The scans are Poly Haven's (https://polyhaven.com, CC0: free for any use, no credit asked - given all the same in
blender/textures/README.md). Their own colour is taken out (each is divided by its blurred self and set to one level of grey, a
little of the hue stays), so that a level's palette lives in its vertex colours and one texture serves sandstone, basalt and ice-blue.

Usage: python3 tools/scene/detail_textures.py [names]    # downloads the 1k scans once into /tmp/polyhaven
"""
import json
import os
import sys
import urllib.request

import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "blender", "textures")
CACHE = "/tmp/polyhaven"
# name: (asset, level of grey, contrast, hue kept, strength of the relief)
SETS = {
    "stone": ("sandstone_cracks", 0.74, 1.25, 0.35, 1.25),
    "rock": ("rock_face_03", 0.72, 1.00, 0.45, 1.2),
    "strata": ("cliff_side", 0.70, 0.75, 0.35, 1.1),
    "sand": ("gravelly_sand", 0.76, 1.30, 0.40, 1.4),
    "snow": ("snow_02", 0.93, 0.22, 0.30, 1.2),
    "cinder": ("rock_ground", 0.70, 0.95, 0.40, 1.5),
    "timber": ("rough_wood", 0.68, 0.95, 0.40, 1.2),
    "bark": ("pine_bark", 0.70, 0.90, 0.40, 1.2),
}


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "asset-fetch/1.0"}), timeout=60).read()


def scan(asset, kind):
    p = f"{CACHE}/{asset}_{kind}.jpg"
    if not os.path.exists(p):
        os.makedirs(CACHE, exist_ok=True)
        files = json.loads(get(f"https://api.polyhaven.com/files/{asset}"))
        with open(p, "wb") as f:
            f.write(get(files[kind]["1k"]["jpg"]["url"]))
    return np.asarray(Image.open(p).convert("RGB").resize((512, 512), Image.LANCZOS), dtype=np.float64) / 255


def blur(a, sigma):
    """Gaussian that wraps round the edges (the result stays seamless)."""
    f = [np.exp(-2 * (np.pi * sigma * np.fft.fftfreq(n)) ** 2) for n in a.shape[:2]]
    return np.real(np.fft.ifft2(np.fft.fft2(a, axes=(0, 1)) * (f[0][:, None] * f[1][None])[..., None], axes=(0, 1)))


only = sys.argv[1:]
for name, (asset, level, contrast, hue, relief) in SETS.items():
    if only and name not in only:
        continue
    a = scan(asset, "Diffuse")
    lum = a @ [0.30, 0.59, 0.11]
    r = lum / blur(lum[..., None], 60)[..., 0]
    tint = a / np.maximum(lum, 0.02)[..., None]
    tint = 1 + hue * (tint / tint.mean((0, 1)) - 1)
    d = level * (1 + contrast * (r - 1))[..., None] * tint
    d *= level / d.mean()
    Image.fromarray((np.clip(d, 0.04, 1) * 255).round().astype(np.uint8)).save(f"{OUT}/{name}_d.jpg", quality=88)
    n = scan(asset, "nor_gl") * 2 - 1
    n[..., :2] = (n[..., :2] - n[..., :2].mean((0, 1))) * relief
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(((n * 0.5 + 0.5) * 255).round().astype(np.uint8)).save(f"{OUT}/{name}_n.jpg", quality=88)
    print(name, asset, "mean", d.mean().round(3), "spread", np.percentile(d.mean(2), [2, 50, 98]).round(2))
