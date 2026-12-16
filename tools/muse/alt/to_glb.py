"""PLY (projected vertex colours) -> GLB in the v30 frame: feet at y=0, height 1, facing +Z, optional decimation.
Usage: python to_glb.py aligned.ply align.json out.glb [target_faces]"""
import json, sys
import numpy as np
import trimesh
m = trimesh.load(sys.argv[1], process=False)
a = json.load(open(sys.argv[2]))
V = m.vertices.copy()
yaw = np.radians(a['yaw']['front'])
# rotate so that the model's front faces +Z (camera at +Z for yaw 0)
c, s = np.cos(yaw), np.sin(yaw)
V = np.c_[V[:, 0] * c + V[:, 2] * s, V[:, 1], -V[:, 0] * s + V[:, 2] * c]
V[:, 1] -= V[:, 1].min()
V /= V[:, 1].max()
feet = V[:, 1] < 0.08
V[:, 0] -= (V[feet, 0].min() + V[feet, 0].max()) / 2
V[:, 2] -= np.median(V[feet, 2])
m.vertices = V
if len(sys.argv) > 4:
    import fast_simplification
    col = m.visual.vertex_colors
    Vd, Fd, coll = fast_simplification.simplify(V.astype(np.float32), m.faces, target_count=int(sys.argv[4]), return_collapses=True)
    # map colours by nearest original vertex
    from scipy.spatial import cKDTree
    idx = cKDTree(V).query(Vd)[1]
    m = trimesh.Trimesh(Vd, Fd, vertex_colors=col[idx], process=False)
m.export(sys.argv[3])
print(sys.argv[3], len(m.faces))
