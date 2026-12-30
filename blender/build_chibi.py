"""Chibi designer-toy style (Q版潮玩公仔風): two and a half heads tall, glossy vinyl, everything made of sweets.

布丁 Pudding, a dessert magical girl, lives in build_pudding.py; 可可 Cocoa, a chocolate knight boy, in build_cocoa.py. What they share -
the round head in one surface, painted eyes, short hands, cream, strawberries, bows - is in chibi_parts.py. The clearcoat in the material
(STYLE["coat"]) is what makes them read as toys.

Usage: blender -b --factory-startup -P blender/build_chibi.py -- --char pudding --out assets/models/chibi/pudding.glb
LODs are built anew with fewer steps: --detail 0.45 --tris 20000 --tex 1024 --color 2048
"""
from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import build_character as bc  # noqa: E402

bc.STYLE.update(gradient=(0.94, 1.04), ao_in_albedo=0.22, normal_map=False, coat=0.3, field_normals=True, own_uv=True, lossless=True)

from build_cocoa import recipe_cocoa  # noqa: E402
from build_pudding import recipe_pudding  # noqa: E402

bc.RECIPES.update(pudding=recipe_pudding, cocoa=recipe_cocoa)

if __name__ == "__main__":
    bc.main()
