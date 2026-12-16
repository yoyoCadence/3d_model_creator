"""A6: cut the hair, twin tails and bonnet out of the A1 mesh (multi-view AI shape, turnaround colours).

Usage: python hair.py a1_full.glb out.glb [--cap] [--colors other_a1.glb] [--min-faces 300] [--max-gap 0.01]
  default   everything above the body piece except skin, face, neck and collar: scalp hair, twin tails, bonnet
  --cap     only the bonnet and scalp (tails below ear height and away from the skull go), so the v30 strand tails
            can stay; the AI tails are thick slabs that widen the silhouette
  --colors  write vertex colours from another projection of the same A1 vertices (leave-one-out tests); the cut
            itself always uses the colours of a1_full

The body piece is the one hybrid.py keeps (largest connected piece below y 0.80). Skin is found by colour; the face
box (front of the skull) goes unless it is red (bonnet frills), so v30's face and crisp forelock show through.
Pieces under --min-faces faces (stray specks) are dropped, and so are pieces further than --max-gap from the main
piece: a tail tip cut off by carve.py, or the dark neck bow, would otherwise float or turn with the head.
Feed the output to bake.py and then hybrid.py --hair.
"""
import argparse

import numpy as np
import trimesh
from scipy.spatial import cKDTree
from skimage.color import rgb2lab

ap = argparse.ArgumentParser()
ap.add_argument('a1')
ap.add_argument('out')
ap.add_argument('--cap', action='store_true')
ap.add_argument('--colors')
ap.add_argument('--min-faces', type=int, default=300)
ap.add_argument('--max-gap', type=float, default=0.01)
ap.add_argument('--body-cut', type=float, default=0.80)
args = ap.parse_args()

m = trimesh.load(args.a1, force='mesh', process=False)
V, F = m.vertices, m.faces
lab = rgb2lab((m.visual.vertex_colors[:, :3] / 255)[None])[0]
L, a, b = lab[:, 0], lab[:, 1], lab[:, 2]

# the body piece (as hybrid.py keeps it) is not hair
low = (V[:, 1] < args.body_cut)[F].all(1)
comp = trimesh.graph.connected_component_labels(trimesh.graph.face_adjacency(F[low]), node_count=low.sum())
rest = np.ones(len(F), bool)
rest[np.nonzero(low)[0][comp == np.argmax(np.bincount(comp))]] = False

N = m.vertex_normals
skin = (L > 58) & (b > 3) & (a < 30)
neck = (V[:, 1] < 0.845) & (np.hypot(V[:, 0], V[:, 2] + 0.0125) < 0.05) & (L > 25)
face = (np.abs(V[:, 0]) < 0.055) & (V[:, 1] > 0.835) & (V[:, 1] < 0.95) & (N[:, 2] > 0) & (V[:, 2] > -0.005)
collar = (V[:, 1] < 0.84) & (np.abs(V[:, 0]) < 0.07) & (V[:, 2] > -0.05) & (L > 25)
drop = skin | (face & ~(a > 25)) | neck | collar
if args.cap:  # keep an ellipsoid around the skull and everything above the bonnet brim
    r = np.linalg.norm((V - [0, 0.905, -0.03]) / [0.10, 0.11, 0.095], axis=1)
    drop |= (V[:, 1] < 0.835) | ((r > 1) & (V[:, 1] < 0.95))

col = m.visual.vertex_colors
if args.colors:
    other = trimesh.load(args.colors, force='mesh', process=False)
    assert len(other.vertices) == len(V) and np.allclose(other.vertices, V), '--colors needs the same A1 vertices'
    col = other.visual.vertex_colors
H = trimesh.Trimesh(V, F[rest & (~drop)[F].all(1)], vertex_colors=col, process=False)
H.remove_unreferenced_vertices()
parts = sorted((p for p in H.split(only_watertight=False) if len(p.faces) >= args.min_faces), key=lambda p: -len(p.faces))
main = cKDTree(parts[0].vertices)
parts = parts[:1] + [p for p in parts[1:] if main.query(p.vertices)[0].min() <= args.max_gap]
H = trimesh.util.concatenate(parts)
print(args.out, len(H.faces), 'faces in', len(parts), 'pieces', [len(p.faces) for p in parts[:6]])
H.export(args.out)
