"""The two voxel figures (方塊遊俠 cuberanger, 方塊魔女 witch), each designed in its own file with the toolkit in voxel_parts.py.

blender -b --factory-startup -P blender/build_voxel.py -- --char witch --out assets/models/voxel/witch.glb
    --lod   the lighter one for a crowd: cloth cut more coarsely, a quarter of the texture (out: ..._lod1.glb)
    --clips Combo2,Combo3   put just these moves into the finished files (seconds)
"""
import argparse
import importlib
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import voxel_parts as vx  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--char", required=True, choices=["cuberanger", "witch"])
ap.add_argument("--out", required=True)
ap.add_argument("--lod", action="store_true")
ap.add_argument("--clips", default="", help="only these moves, comma-separated, into the finished files named by --out (comma-separated)")
args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
spec = importlib.import_module(f"build_{args.char}").SPEC
if args.lod:
    vx.STEP, vx.GUTTER = 4, 1
    spec.update(size=1024, texels=spec["lod_texels"])
vx.export(args.char, spec, args.out, lod=args.lod, only=args.clips.split(",") if args.clips else None)
