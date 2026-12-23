"""A74: the shadow of the bangs on the forehead and the upper lids.

The drawing is dark there (L* 60-66 where the model had 81), while everything below the lashes already agrees. How much hair
hangs over a place is computed: the share of its view, weighted with the cosine, that the front hair hides. The shade goes
into the picture of the face (the lids use the same one), from the lash line upwards, and a little beside the lock on her left cheek.

Usage: python browshade.py in.glb out.glb [--spec browshade.json] [--cover cover.npz]
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image
from scipy import ndimage as ndi
from scipy.interpolate import LinearNDInterpolator

from glbedit import Glb, linear

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--spec', default=str(Path(__file__).with_name('browshade.json')))
ap.add_argument('--cover', help='also write the places and their share of hair')
args = ap.parse_args()
spec = json.load(open(args.spec))
g = Glb(args.src)
ease = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

prim = g.mesh(spec['hair'])['primitives'][0]
hair = trimesh.Trimesh(np.array(g.view(prim['attributes']['POSITION'])), np.array(g.view(prim['indices'])).reshape(-1, 3), process=False)
dots = trimesh.sample.sample_surface(hair, spec['dots'], seed=74)[0].astype(np.float32)

prim = g.mesh(spec['skin'])['primitives'][0]
P, N, UV = (np.array(g.view(prim['attributes'][k])).astype(float) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0'))
look = g.d['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']
bv = g.d['bufferViews'][g.d['images'][g.d['textures'][look['index']]['source']]['bufferView']]
img = np.asarray(Image.open(io.BytesIO(bytes(g.buf[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]))).convert('RGB')).astype(float)
H, W = img.shape[:2]

# --- places: a coarse grid of the picture on the face -------------------------------------------------------------------------
k = spec['grid']
front = (P[:, 2] > spec['front'][0] - 0.01) & (P[:, 1] > spec['cheek']['y'][0] - 0.015)
gy, gx = np.mgrid[k / 2:H:k, k / 2:W:k]
spot = np.stack([gx / W, gy / H], -1).reshape(-1, 2)
where, facing = (LinearNDInterpolator(UV[front], a[front])(spot) for a in (P, N))
ok = np.isfinite(where).all(1)
ramp = np.zeros(len(spot))
ramp[ok] = ease((where[ok, 1] - spec['from'][0]) / (spec['from'][1] - spec['from'][0])) * ease((where[ok, 2] - spec['front'][0]) / (spec['front'][1] - spec['front'][0]))
side = np.zeros(len(spot))  # the cheek beside the lock on her left
c = spec['cheek']
side[ok] = c['share'] * ease((where[ok, 0] - c['x'][0]) / (c['x'][1] - c['x'][0])) * ease((where[ok, 1] - c['y'][0]) / (c['y'][1] - c['y'][0]))
on = np.flatnonzero(ramp > 0)
cover = np.zeros(len(spot))
B = spec['bins']
cy, cx = (np.mgrid[:B, :B] + 0.5) * 2 / B - 1
disc = (cx ** 2 + cy ** 2 < 1).ravel()
for i in range(0, len(on), 64):  # hidden bins of the disc on which every place sees the half space, equal areas = equal light
    j = on[i:i + 64]
    n = unit(facing[j])
    s = unit(np.cross(n, [0, 1.0, 0]))
    d = dots[None] - where[j, None]
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    a, b, up = (np.einsum('pdc,pc->pd', d, v) for v in (s, np.cross(s, n), n))
    cell = ((b + 1) * B / 2).astype(int).clip(0, B - 1) * B + ((a + 1) * B / 2).astype(int).clip(0, B - 1)
    seen = np.zeros((len(j), B * B), bool)
    seen[np.arange(len(j))[:, None], np.where(up > 0, cell, 0)] = True  # bin 0 is outside of the disc
    cover[j] = (seen & disc).sum(1) / disc.sum()
if args.cover:
    np.savez(args.cover, where=where[on], cover=cover[on], ramp=ramp[on])

# --- shade --------------------------------------------------------------------------------------------------------------------
lo, hi = spec['cover']
dark = (ramp * (spec['base'] + (1 - spec['base']) * np.clip((cover - lo) / (hi - lo), 0, 1.2)))
dark = np.maximum(dark, side).reshape(gy.shape)
dark = ndi.gaussian_filter(dark, spec['blur'] / k)
yy, xx = np.mgrid[:H, :W] + 0.5
dark = ndi.map_coordinates(dark, [yy / k - 0.5, xx / k - 0.5], order=1, mode='nearest').clip(0, None)
light = linear(img / 255) * np.array(spec['tint']) ** dark[..., None]
img = np.where(light <= 0.0031308, light * 12.92, 1.055 * np.maximum(light, 1e-9) ** (1 / 2.4) - 0.055) * 255
jpg = io.BytesIO()
Image.fromarray(img.round().clip(0, 255).astype(np.uint8)).save(jpg, 'JPEG', quality=94, subsampling=0)
old = look['index']
new = g.add_texture(spec['skin'], jpg.getvalue())
for m in g.d['materials']:  # the lids too
    t = m.get('pbrMetallicRoughness', {}).get('baseColorTexture')
    if t and t['index'] == old:
        t['index'] = new
g.pack(textures=True)
g.save(args.out)
c = cover[on][ramp[on] > 0.9]
print(args.out, len(on), 'places, hidden by hair: %.2f of the view (10 %%: %.2f, 90 %%: %.2f), picture %d KB' % (np.median(c), *np.percentile(c, [10, 90]), len(jpg.getvalue()) // 1024))
