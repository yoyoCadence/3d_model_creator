"""Mechs: 鐵鷹 MK-II (build_ironhawk.py) and 夜梟 RX-9 (build_nightowl.py), both from the toolbox mecha_parts.py.

    blender -b --factory-startup -P blender/build_mecha.py -- --char ironhawk|nightowl --out assets/models/mecha/ironhawk.glb --color 4096
    ... --detail 0.45 --tex 1024 --color 2048                   # for a distance
"""
from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_character as bc  # noqa: E402
from build_ironhawk import recipe_ironhawk  # noqa: E402
from build_nightowl import recipe_nightowl  # noqa: E402

# painted armour over bare metal: no normal map (the bevels, panels and seams are in the mesh), a clear coat over the paint
bc.STYLE.update(gradient=(0.95, 1.03), ao_in_albedo=0.45, normal_map=False, coat=0.35, field_normals=True, own_uv=True, lossless=True)
bc.RECIPES.update(ironhawk=recipe_ironhawk, nightowl=recipe_nightowl)

if __name__ == "__main__":
    bc.main()
