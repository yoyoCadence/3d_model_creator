"""A19: recolour the v30 hands of an A18 GLB to the skin of the turnaround's hands.

Usage: python handcolor.py turnaround.png handmask.png in.glb out.glb [--views front,side,back]
       [--meshes 'Tapered palm,Tapered palm.001'] [--chroma scale] [--contrast 0] [--report r.json]

The v30 hands keep their own unlit vertex colours, which are darker and much redder than the hands in the turnaround
(CIELAB a* about 19 against 8). The hand pixels of the turnaround (handmask.py) give the target: their mean colour
in CIELAB over the chosen views (each pixel belongs to the view whose centre is nearest). Every hand mesh is moved so
that the area-weighted mean of its first primitive (the skin) lands on that target: lightness by a shift, a* and b* by
a scale about neutral (--chroma shift adds the difference instead, which tips the near-neutral highlights green). The
nails get the same change. The v30 shading inside a hand stays (--contrast 1 scales the lightness spread to the
turnaround's instead). Colours are not projected per vertex: the v30 fingers are not where the drawn fingers are, and a
projection would put skirt colours on them.
"""
import argparse
import json
import struct

import numpy as np
from PIL import Image
from skimage.color import lab2rgb, rgb2lab

import refviews

ap = argparse.ArgumentParser()
ap.add_argument('ref')
ap.add_argument('mask')
ap.add_argument('glb')
ap.add_argument('out')
ap.add_argument('--views', default='front,side,back')
ap.add_argument('--meshes', default='Tapered palm,Tapered palm.001')
ap.add_argument('--contrast', type=float, default=0, help='0: keep the v30 lightness spread; 1: match the turnaround')
ap.add_argument('--chroma', choices=('scale', 'shift'), default='scale',
                help='a*, b*: scale about neutral (highlights stay neutral) or shift (can tip them past neutral)')
ap.add_argument('--report')
args = ap.parse_args()

# 1. target: the turnaround's hand pixels
ref, views = refviews.load(args.ref)
mask = np.asarray(Image.open(args.mask).convert('L')) > 127
xs = np.arange(mask.shape[1])
use = np.zeros_like(mask)
for k in args.views.split(','):
    near = np.ones(len(xs), bool)
    for o, v in views.items():
        if o != k:
            near &= np.abs(xs - views[k]['cx']) < np.abs(xs - v['cx'])
    use |= mask & near[None, :]
lab = rgb2lab(np.clip(ref, 0, 1))[use]
target, target_sd = lab.mean(0), lab.std(0)

# 2. the hand meshes
raw = open(args.glb, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
bl = struct.unpack('<I', raw[20 + jl:24 + jl])[0]
buf = bytearray(raw[28 + jl:28 + jl + bl])
CT = {5126: np.dtype('<f4'), 5125: np.dtype('<u4'), 5123: np.dtype('<u2'), 5121: np.dtype('u1')}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def layout(i):
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt, nc = CT[a['componentType']], NC[a['type']]
    return a, dt, nc, bv.get('byteOffset', 0) + a.get('byteOffset', 0), bv.get('byteStride', 0) or dt.itemsize * nc


def read(i):
    a, dt, nc, off, st = layout(i)
    x = np.array(np.lib.stride_tricks.as_strided(np.frombuffer(bytes(buf), dt, offset=off), (a['count'], nc),
                                                 (st, dt.itemsize))).astype(np.float64)
    if a.get('normalized'):
        x /= {5121: 255, 5123: 65535}[a['componentType']]
    return x


def write(i, x):
    a, dt, nc, off, st = layout(i)
    if a.get('normalized'):
        x = np.round(np.clip(x, 0, 1) * {5121: 255, 5123: 65535}[a['componentType']])
    x = np.asarray(x).astype(dt).reshape(a['count'], nc)
    for r in range(a['count']):
        buf[off + r * st:off + r * st + nc * dt.itemsize] = x[r].tobytes()


def to_lab(lin):
    srgb = np.where(lin <= 0.0031308, 12.92 * lin, 1.055 * np.clip(lin, 0, None) ** (1 / 2.4) - 0.055)
    return rgb2lab(np.clip(srgb, 0, 1)[None])[0]


def to_lin(lab):
    srgb = lab2rgb(lab[None])[0]
    return np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)


target, target_sd = target.astype(np.float64), target_sd.astype(np.float64)
rep = dict(target_lab=target.round(2).tolist(), target_sd=target_sd.round(2).tolist(), pixels=int(use.sum()),
           views=args.views, meshes={})
for name in args.meshes.split(','):
    me = [m for m in d['meshes'] if m['name'] == name][0]
    skin = me['primitives'][0]
    P = read(skin['attributes']['POSITION'])
    F = read(skin['indices']).astype(int).reshape(-1, 3)
    A = np.linalg.norm(np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]), axis=1) / 2
    w = np.zeros(len(P))
    np.add.at(w, F.ravel(), np.repeat(A / 3, 3))
    L0 = to_lab(read(skin['attributes']['COLOR_0'])[:, :3])
    mu = (L0 * w[:, None]).sum(0) / w.sum()
    sd = np.sqrt((((L0 - mu) ** 2) * w[:, None]).sum(0) / w.sum())
    k = 1 + args.contrast * (target_sd[0] / max(sd[0], 1e-6) - 1)
    for p in me['primitives']:
        C = read(p['attributes']['COLOR_0'])
        L = to_lab(C[:, :3])
        L[:, 0] = target[0] + (L[:, 0] - mu[0]) * k
        if args.chroma == 'scale':
            L[:, 1:] *= target[1:] / mu[1:]
        else:
            L[:, 1:] += target[1:] - mu[1:]
        C[:, :3] = to_lin(L)
        write(p['attributes']['COLOR_0'], C)
    rep['meshes'][name] = dict(before_lab=mu.round(2).tolist(), before_sd=sd.round(2).tolist(), lightness_scale=round(k, 3))
    print('%s: Lab %s -> %s' % (name, mu.round(1).tolist(), np.round(target.astype(float), 1).tolist()))

js = json.dumps(d, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
with open(args.out, 'wb') as fh:
    fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
    fh.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
    fh.write(struct.pack('<II', len(buf), 0x004E4942) + bytes(buf))
if args.report:
    json.dump(rep, open(args.report, 'w'), indent=1)
print(args.out)
