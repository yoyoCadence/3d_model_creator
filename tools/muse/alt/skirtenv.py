"""A17: pull the generated skirt towards a smooth outer envelope r(theta, y) before projection (radial projection).

Usage: python skirtenv.py fit.glb skinned.glb out.glb [--alpha 1] [--inward] [--cap 0.03] [--report r.json]
  fit.glb      the fitted mesh from fit.py (model frame: height 1, feet at y=0, +Z front)
  skinned.glb  any A4+ hybrid with the "A1 projected body" mesh skinned to the v30 skeleton (e.g. A15): its arm
               weights mark the arm and hand vertices, which are never moved
  out.glb      the same mesh with skirt vertices moved; feed it to reproject.py / bake.py in place of fit.glb

The envelope is a robust per-cell max radius (--pct percentile) on a (theta, y) grid around the skirt axis, smoothed
by a median then a Gaussian (--sig-t, --sig-y cells, wrapping in theta). Only cells clearly outside the legs
(r > --skirt-r) count as skirt, and the hem row is found per theta column. A vertex below --top, at or above the hem,
outside --inner x envelope and within --cap of it moves to r + alpha * w * (r_env - r); --inward only pulls frill tips
in. w fades in below --top over --blend and away from the arms (1-3 cm).

Measured in A17 (docs/muse-base/audit/kurumi-method-review.md §4.15): the full projection (alpha 1, no cap) scores
worse at every view and leave-one-out; --inward or alpha 0.5 with the 3 cm cap is neutral. Not used by run.sh.
"""
import argparse
import json
import struct

import numpy as np
import trimesh
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

ap = argparse.ArgumentParser()
ap.add_argument('fit')
ap.add_argument('skinned')
ap.add_argument('out')
ap.add_argument('--alpha', type=float, default=1.0, help='fraction of the way to the envelope')
ap.add_argument('--inward', action='store_true', help='only pull vertices outside the envelope in')
ap.add_argument('--cap', type=float, default=0.03, help='leave vertices farther than this from the envelope (0 = no cap)')
ap.add_argument('--sig-t', type=float, default=1.5, help='Gaussian sigma in theta cells')
ap.add_argument('--sig-y', type=float, default=1.0, help='Gaussian sigma in y cells')
ap.add_argument('--pct', type=float, default=90.0, help='per-cell radius percentile')
ap.add_argument('--inner', type=float, default=0.7, help='only move vertices outside inner x envelope')
ap.add_argument('--y0', type=float, default=0.38)
ap.add_argument('--y1', type=float, default=0.60)
ap.add_argument('--top', type=float, default=0.565, help='skirt top: nothing above moves')
ap.add_argument('--blend', type=float, default=0.02, help='fade-in below --top')
ap.add_argument('--skirt-r', type=float, default=0.105, help='cells with a larger radius are skirt (legs are smaller)')
ap.add_argument('--axis', default='0.0025,-0.003', help='skirt axis x,z')
ap.add_argument('--cells', default='180,44', help='grid size theta,y')
ap.add_argument('--report')
args = ap.parse_args()

ARM_BONES = ['upper_arm.L', 'forearm.L', 'hand.L', 'upper_arm.R', 'forearm.R', 'hand.R']

# arm weights from the skinned hybrid body
raw = open(args.skinned, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
buf = raw[28 + jl:]


def read(i):
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
    nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = bv.get('byteStride', 0) or np.dtype(dt).itemsize * nc
    x = np.lib.stride_tricks.as_strided(np.frombuffer(buf, dt, offset=off), (a['count'], nc),
                                        (stride, np.dtype(dt).itemsize)).astype(np.float64)
    if a.get('normalized'):
        x /= {5121: 255, 5123: 65535}[a['componentType']]
    return x


names = np.array([d['nodes'][j]['name'] for j in d['skins'][0]['joints']])
pr = [m for m in d['meshes'] if m['name'] == 'A1 projected body'][0]['primitives'][0]
PB = read(pr['attributes']['POSITION'])
JB = read(pr['attributes']['JOINTS_0']).astype(int)
WB = read(pr['attributes']['WEIGHTS_0'])
armw = sum(WB[:, k] * np.isin(names[JB[:, k]], ARM_BONES) for k in range(4))

m = trimesh.load(args.fit, force='mesh', process=False)
V = m.vertices.copy()
dist, near = cKDTree(PB).query(V)
arm = (armw[near] > 0.3) & (dist < 0.03)

cx, cz = map(float, args.axis.split(','))
NT, NY = map(int, args.cells.split(','))
th = np.arctan2(V[:, 0] - cx, V[:, 2] - cz)
r = np.hypot(V[:, 0] - cx, V[:, 2] - cz)
ft = (th + np.pi) / (2 * np.pi) * NT - 0.5
fy = (V[:, 1] - args.y0) / (args.y1 - args.y0) * NY - 0.5
it = np.round(ft).astype(int) % NT
iy = np.round(fy).astype(int)
ok = (iy >= 0) & (iy < NY) & ~arm & (dist < 0.03)

# robust max radius per cell
R = np.full((NY, NT), np.nan)
cells = iy[ok] * NT + it[ok]
order = np.argsort(cells)
cs, rs = cells[order], r[ok][order]
starts = np.r_[0, np.nonzero(np.diff(cs))[0] + 1]
for s, e in zip(starts, np.r_[starts[1:], len(cs)]):
    R.flat[cs[s]] = np.percentile(rs[s:e], args.pct)

# skirt cells and the hem row per theta column
skirt = R > args.skirt_r
hem = np.full(NT, NY)
for t in range(NT):
    rows = np.nonzero(skirt[:, t])[0]
    hem[t] = rows.min() if len(rows) else NY
hem = np.round(ndi.median_filter(hem.astype(float), 5, mode='wrap')).astype(int)

# fill holes by nearest, remove spikes, smooth (wrap in theta)
Rf = np.where(skirt, R, np.nan)
idx = ndi.distance_transform_edt(np.isnan(Rf), return_distances=False, return_indices=True)
Rf = Rf[tuple(idx)]
Rf = ndi.median_filter(np.pad(Rf, ((0, 0), (4, 4)), mode='wrap'), size=(3, 5), mode='nearest')[:, 4:-4]
Rf = ndi.gaussian_filter(Rf, (args.sig_y, args.sig_t), mode=('nearest', 'wrap'))


def lookup(A, ft, fy):
    t0 = np.floor(ft).astype(int)
    y0 = np.clip(np.floor(fy).astype(int), 0, NY - 2)
    a = ft - t0
    c = np.clip(fy - y0, 0, 1)
    t0 %= NT
    t1 = (t0 + 1) % NT
    return A[y0, t0] * (1 - a) * (1 - c) + A[y0, t1] * a * (1 - c) + A[y0 + 1, t0] * (1 - a) * c + A[y0 + 1, t1] * a * c


renv = lookup(Rf, ft, np.clip(fy, 0, NY - 1))
w = np.clip((args.top - V[:, 1]) / args.blend, 0, 1)
cand = ~arm & (fy >= hem[it] - 0.5) & (V[:, 1] < args.top) & (V[:, 1] > args.y0) & (r > args.inner * renv)
if args.cap > 0:
    cand &= np.abs(renv - r) < args.cap
w = np.where(cand, w, 0)
da = cKDTree(V[arm]).query(V)[0] if arm.any() else np.ones(len(V))
w *= np.clip((da - 0.01) / 0.02, 0, 1)
dr = renv - r
if args.inward:
    dr = np.minimum(dr, 0)
rn = r + args.alpha * w * dr
V[:, 0] = cx + np.sin(th) * rn
V[:, 2] = cz + np.cos(th) * rn
moved = np.abs(rn - r)
rep = dict(moved=int((moved > 1e-4).sum()), candidates=int(cand.sum()), arm=int(arm.sum()),
           mean_move=float(moved[cand].mean()) if cand.any() else 0.0,
           p95_move=float(np.percentile(moved[cand], 95)) if cand.any() else 0.0, max_move=float(moved.max()))
print('moved %(moved)d vertices (candidates %(candidates)d, arm %(arm)d): mean %(mean_move).4f p95 %(p95_move).4f '
      'max %(max_move).4f' % rep)
m.vertices = V
m.export(args.out)
if args.report:
    json.dump(dict(rep, args=vars(args)), open(args.report, 'w'), indent=1)
