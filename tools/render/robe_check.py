"""Do the legs stay inside a long robe, and the loose ribbons outside it? Measured while the character moves.

Usage: THREE_DIR=/path/node_modules/three python3 tools/render/robe_check.py assets/models/ink/mobai.glb
           [--clips Run:5.2,Walk:1.4,Idle:0,Jump:0,Slash:0]     clip:speed in m/s
Prints per clip: share of the leg surface outside the robe (mean and worst frame), and share of every ribbon chain
(sash, scarf ... : all spring chains hanging free in front of or behind the robe) covered by it. Needs Blender (BVH).
How it works: spring_probe.mjs steps the viewer's physics and dumps the skinned vertices; from every leg vertex a ray
goes in towards the robe's axis (cloth on the way = the leg is outside), from every ribbon vertex one goes out (any
cloth on the way, whichever way it faces = the ribbon is under the robe).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import struct
import subprocess
import sys
import tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
ROBE = r"^spring_(robe|skirt)(Hem)?\d"    # the robe's own chains are numbered; ribbons have names (robeScarf, clothSashL)
RIBBON = r"^spring_\w*(Scarf|Pibo|Sash|Ribbon)"
LEG = r"^(thigh|shin|foot)"


def read(glb):
    import numpy as np
    b = open(glb, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    doc, data = json.loads(b[20:20 + n]), b[28 + n:]

    def acc(i):
        a = doc["accessors"][i]
        v = doc["bufferViews"][a["bufferView"]]
        kind = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[a["componentType"]]
        size = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        at, wide = v.get("byteOffset", 0) + a.get("byteOffset", 0), size * kind().itemsize
        step = v.get("byteStride", wide)                       # (some files interleave their attributes)
        raw = np.frombuffer(data, np.uint8, step * (a["count"] - 1) + wide, at)
        return np.lib.stride_tricks.as_strided(raw, (a["count"], wide), (step, 1)).copy().view(kind)

    names = [doc["nodes"][j]["name"] for j in doc["skins"][0]["joints"]]
    robe = np.array([bool(re.search(ROBE, n)) for n in names])
    # the mesh most of the robe is in (a body may come as several: face, eyes ...), by the name three.js gives it
    best = None
    for n in doc["nodes"]:
        if "mesh" not in n or "skin" not in n:
            continue
        prims = [p["attributes"] for p in doc["meshes"][n["mesh"]]["primitives"]]
        many = [n["name"]] if len(prims) == 1 else [doc["meshes"][n["mesh"]]["name"] + (f"_{i}" if i else "") for i in range(len(prims))]
        for p, name in zip(prims, many):
            much = (robe[acc(p["JOINTS_0"])] * acc(p["WEIGHTS_0"]).astype(float)).sum() if "JOINTS_0" in p else 0
            if best is None or much > best[0]:
                best = much, p, name
    _, p, mesh = best
    joints, weights = acc(p["JOINTS_0"]), acc(p["WEIGHTS_0"]).astype(float)
    return names, joints, weights / weights.sum(1, keepdims=True), acc(p["POSITION"]), mesh


def measure(glb, prefix, clips):
    import numpy as np
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    names, joints, weights, rest, mesh = read(glb)
    flat = mesh.replace(" ", "_")                              # (as spring_probe.mjs writes its files)
    share = lambda rx: (np.array([bool(re.search(rx, s)) for s in names])[joints] * weights).sum(1)
    robe, leg = share(ROBE), np.where((share(LEG) > 0.6) & (share(ROBE) < 0.01))[0][::3]
    key = {}
    par = np.array([key.setdefault(k, i) for i, k in enumerate(map(tuple, np.round(rest * 1e4).astype(int)))])

    def find(i):
        while par[i] != i:
            par[i] = par[par[i]]
            i = par[i]
        return i

    first = np.fromfile(f"{prefix}_{clips[0]}_{flat}.idx", np.uint32).reshape(-1, 3)
    for t in first:
        a, b, c = map(find, t)
        par[b] = a
        par[find(c)] = a
    root = np.array([find(i) for i in range(len(rest))])
    wide = [r for r in set(root[robe > 0.5]) if np.ptp(rest[root == r][:, 0]) > 0.3]      # the robe's layers, not ribbons on it
    cloth = np.isin(root, wide)
    free = np.where((share(RIBBON) > 0.5) | ((robe > 0.5) & ~cloth))[0][::4]
    for clip in clips:
        frames = np.fromfile(f"{prefix}_{clip}_{flat}.f32", np.float32).reshape(-1, len(rest), 3)
        tris = np.fromfile(f"{prefix}_{clip}_{flat}.idx", np.uint32).reshape(-1, 3)
        tris = [tuple(map(int, t)) for t in tris[cloth[tris].all(1)]]
        legs, ribbons = [], []
        for v in frames:
            tree = BVHTree.FromPolygons([tuple(p) for p in v], tris)
            c = v[cloth]

            def covered(ids, inward):
                hit = seen = 0
                for i in ids:
                    p = v[i]
                    ring = c[np.abs(c[:, 1] - p[1]) < 0.045]
                    if len(ring) < 40:
                        continue
                    seen += 1
                    mid = (ring.max(0) + ring.min(0)) / 2
                    d = Vector((mid[0] - p[0], 0, mid[2] - p[2]))
                    dist = d.length
                    if dist < 1e-4:
                        hit += not inward
                        continue
                    d /= dist
                    q = tree.ray_cast(Vector(p), d if inward else -d, dist if inward else 0.6)
                    hit += q[0] is not None and q[3] > 0.0015 and (not inward or q[1].dot(d) < 0)
                return 100 * hit / max(1, seen)

            legs.append(covered(leg, True))
            ribbons.append(covered(free, False))
        print(f"ROBE {clip:6s} legs outside: mean {np.mean(legs):5.1f}%  worst {max(legs):5.1f}%"
              f"   ribbons covered: mean {np.mean(ribbons):5.1f}%  worst {max(ribbons):5.1f}%", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("glb")
    ap.add_argument("--clips", default="Run:5.2,Walk:1.4,Idle:0,Jump:0")
    args = ap.parse_args()
    clips = [(c.split(":")[0], float(c.split(":")[1])) for c in args.clips.split(",")]
    glb = os.path.relpath(os.path.abspath(args.glb), ROOT)
    mesh = read(os.path.join(ROOT, glb))[4]
    with tempfile.TemporaryDirectory() as tmp:
        jobs = []
        for clip, speed in clips:                    # one browser and one Blender per clip, side by side
            conf = {"model": glb, "scale": 1.0, "size": [64, 64], "runs": [{
                "name": clip, "clip": clip, "speed": speed, "sec": 1.9, "from": 0.7 if speed else 0.0, "every": 5,
                "dump": f"{tmp}/d_{clip}", "meshes": [mesh]}]}
            json.dump(conf, open(f"{tmp}/{clip}.json", "w"))
            cmd = (f"node tools/render/spring_probe.mjs {tmp}/{clip}.json > {tmp}/{clip}.log 2>&1 && "
                   f"blender -b --factory-startup --python-exit-code 1 -P tools/render/robe_check.py -- {glb} {tmp}/d {clip}")
            jobs.append((clip, subprocess.Popen(cmd, shell=True, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)))
        bad = 0
        for clip, job in jobs:
            out = job.communicate()[0]
            lines = [s for s in out.splitlines() if s.startswith("ROBE")]
            print("\n".join(lines) if lines else f"FAILED {clip}\n{out[-800:]}")
            bad += not lines
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    if "bpy" in sys.modules or "--" in sys.argv:
        a = sys.argv[sys.argv.index("--") + 1:]
        measure(os.path.join(ROOT, a[0]), a[1], a[2:])
    else:
        main()
