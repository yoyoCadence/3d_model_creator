"""A14 motion statistics from a springcheck.cjs run of spring_check.json.

Usage: python springstats.py model.glb springcheck_dir [--mesh "A1 hair[,A15 tail clumps]"] [--body "A1 projected body"]
(several hair meshes, comma-separated, are taken together; each must be in the dumps)

- tail tips: displacement of each chain's _end bone from the settled Idle pose (bones 't0') at the end of the walk
  ('w*'), run ('r*'), the largest during the turn ('t*') and the halt ('q*'), and after the last Idle ('s*');
- edge stretch: hair edge lengths in each dump vs the settled Idle dump ('idle'), p99 / max / edges over 1.5x
  (edges shorter than --min-edge at rest are skipped: tiny edges give large ratios for sub-millimetre moves);
- body contact: smallest distance from a tail vertex (over half its weight on spring_ bones) to a body vertex.
Prints JSON.
"""
import argparse
import json
import struct

import numpy as np
from scipy.spatial import cKDTree

ap = argparse.ArgumentParser()
ap.add_argument('glb')
ap.add_argument('run')
ap.add_argument('--mesh', default='A1 hair')
ap.add_argument('--body', default='A1 projected body')
ap.add_argument('--min-edge', type=float, default=1e-4, help='skip edges shorter than this at rest (model units)')
args = ap.parse_args()

raw = open(args.glb, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]
d = json.loads(raw[20:20 + jl])
buf = raw[28 + jl:]


def read(i):
    a = d['accessors'][i]
    bv = d['bufferViews'][a['bufferView']]
    dt = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]
    nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    x = np.frombuffer(buf, dt, a['count'] * nc, bv.get('byteOffset', 0) + a.get('byteOffset', 0))
    return x.reshape(a['count'], nc).astype(np.float64)


names = [d['nodes'][j]['name'] for j in d['skins'][0]['joints']]
meshes = args.mesh.split(',')
F, J, W, off = [], [], [], 0
for mn in meshes:
    p = [m for m in d['meshes'] if m['name'] == mn][0]['primitives'][0]
    F.append(read(p['indices']).reshape(-1, 3).astype(int) + off)
    J.append(read(p['attributes']['JOINTS_0']).astype(int))
    W.append(read(p['attributes']['WEIGHTS_0']))
    off += len(J[-1])
F, J, W = np.vstack(F), np.vstack(J), np.vstack(W)
tail = sum(W[:, i] * np.array([names[j].startswith('spring_') for j in J[:, i]]) for i in range(4)) > 0.5
E = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0)

res = json.load(open(f'{args.run}/springcheck.json'))
B, D = res['bones'], res['dumps']
out = dict(tips={}, edge_stretch={}, min_tail_body_distance={})
for e in [k for k in B['t0'] if k.endswith('_end')]:
    t0 = np.array(B['t0'][e])
    seq = lambda pre: [np.array(B[k][e]) for k in B if k.startswith(pre) and k != 't0']
    dist = lambda q: round(float(np.linalg.norm(q - t0)), 3)
    w, t, s, r, q = seq('w'), seq('t'), seq('s'), seq('r'), seq('q')
    out['tips'][e] = dict(walk_end=dist(w[-1]), walk_rise=round(float(w[-1][1] - t0[1]), 3),
                          turn_max=max(map(dist, t)), run_end=dist(r[-1]), run_rise=round(float(r[-1][1] - t0[1]), 3),
                          halt_max=max(map(dist, q)), after_idle=round(float(np.linalg.norm(s[-1] - t0)), 4))
hair = lambda dump: np.vstack([np.array(dump[mn]).reshape(-1, 3) for mn in meshes])
H0 = hair(D['idle'])
L0 = np.linalg.norm(H0[E[:, 0]] - H0[E[:, 1]], axis=1)
ok = L0 > args.min_edge
for k, dump in D.items():
    H = hair(dump)
    body = np.array(dump[args.body]).reshape(-1, 3)
    out['min_tail_body_distance'][k] = round(float(cKDTree(body).query(H[tail])[0].min()), 4)
    if k != 'idle':
        r = np.linalg.norm(H[E[:, 0]] - H[E[:, 1]], axis=1)[ok] / L0[ok]
        out['edge_stretch'][k] = dict(p99=round(float(np.percentile(r, 99)), 3), max=round(float(r.max()), 2),
                                      over_1_5x=int((r > 1.5).sum()))
out['tail_vertices'] = int(tail.sum())
print(json.dumps(out, indent=1))
