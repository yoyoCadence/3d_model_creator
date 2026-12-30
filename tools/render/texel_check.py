#!/usr/bin/env python3
"""How well a model uses its texture: how much of the page is painted on, how much of that by two surfaces at once (each then shows the
other's shadows), and how sharp it is, in pixels per centimetre of the figure scaled to 1.75 m: the whole of it, and its head.
    python3 tools/render/texel_check.py assets/models/chibi/pudding.glb ...        (plain GLB, not the packed ones; needs numpy and pillow)"""
import io
import json
import struct
import sys

import numpy as np
from PIL import Image

KIND = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def read(path):
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    doc, blob = json.loads(b[20:20 + n]), b[28 + n:]

    def get(i):
        a = doc["accessors"][i]
        v, t, w = doc["bufferViews"][a["bufferView"]], np.dtype(KIND[a["componentType"]]), WIDE[a["type"]]
        o, step = v.get("byteOffset", 0) + a.get("byteOffset", 0), v.get("byteStride") or t.itemsize * w
        raw = np.frombuffer(blob, np.uint8, step * (a["count"] - 1) + t.itemsize * w, o)
        x = np.lib.stride_tricks.as_strided(raw, (a["count"], t.itemsize * w), (step, 1)).copy().view(t).reshape(-1, w).astype(np.float64)
        return x / np.iinfo(t).max if a.get("normalized") else x
    return doc, blob, get


def cover(uv, size):
    """How many triangles lie over each pixel's middle. uv: (faces, 3, 2)"""
    hits = np.zeros((size, size), np.uint16)
    t = uv * size - 0.5
    area = (t[:, 1, 0] - t[:, 0, 0]) * (t[:, 2, 1] - t[:, 0, 1]) - (t[:, 1, 1] - t[:, 0, 1]) * (t[:, 2, 0] - t[:, 0, 0])
    lo, hi = np.clip(np.ceil(t.min(1)).astype(int), 0, size - 1), np.clip(np.floor(t.max(1)).astype(int), 0, size - 1)
    for (a, b, c), d, (x0, y0), (x1, y1) in zip(t, area, lo, hi):
        if abs(d) < 1e-9 or x1 < x0 or y1 < y0:
            continue
        X, Y = np.arange(x0, x1 + 1)[None], np.arange(y0, y1 + 1)[:, None]
        u = ((b[0] - X) * (c[1] - Y) - (b[1] - Y) * (c[0] - X)) / d
        v = ((c[0] - X) * (a[1] - Y) - (c[1] - Y) * (a[0] - X)) / d
        hits[y0:y1 + 1, x0:x1 + 1] += (u > 1e-6) & (v > 1e-6) & (u + v < 1 - 1e-6)
    return hits


def main():
    print(f"{'model':34}{'page':>6}{'painted':>9}{'twice':>7}{'px/cm':>7}{'head':>7}   MB of pictures")
    for path in sys.argv[1:]:
        doc, blob, get = read(path)
        by, tall = {}, [np.inf, -np.inf]
        for mesh in doc["meshes"]:
            for p in mesh["primitives"]:
                P = get(p["attributes"]["POSITION"])
                tall = [min(tall[0], P[:, 1].min()), max(tall[1], P[:, 1].max())]
                t = doc["materials"][p.get("material", 0)].get("pbrMetallicRoughness", {}).get("baseColorTexture")
                if t is None or "TEXCOORD_0" not in p["attributes"]:
                    continue
                i = get(p["indices"]).astype(int).reshape(-1, 3)
                by.setdefault(doc["textures"][t["index"]]["source"], []).append((P[i], get(p["attributes"]["TEXCOORD_0"])[i]))
        pics = sum(doc["bufferViews"][m["bufferView"]]["byteLength"] for m in doc.get("images", []))
        for src, parts in by.items():
            P, uv = (np.concatenate(x) for x in zip(*parts))
            v = doc["bufferViews"][doc["images"][src]["bufferView"]]
            size = Image.open(io.BytesIO(blob[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]])).size[0]
            hits = cover(uv, size)
            real = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) / 2
            e, f = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
            flat = np.abs(e[:, 0] * f[:, 1] - e[:, 1] * f[:, 0]) / 2 * size * size
            unit = 175 / (tall[1] - tall[0])                                       # model units -> cm of a 1.75 m figure
            sharp = lambda k: np.sqrt(flat[k].sum() / max(real[k].sum(), 1e-12)) / unit  # noqa: E731
            top = P[:, :, 1].mean(1) > tall[0] + 0.80 * (tall[1] - tall[0])
            name = "/".join(path.split("/")[-2:]).replace(".glb", "")
            print(f"{name:34}{size:>6}{(hits > 0).mean() * 100:>8.0f}%{(hits > 1).sum() / max((hits > 0).sum(), 1) * 100:>6.0f}%"
                  f"{sharp(slice(None)):>7.1f}{sharp(top) if top.any() else 0:>7.1f}   {pics / 1e6:.2f}")


if __name__ == "__main__":
    main()
