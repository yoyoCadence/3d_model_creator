"""The two painted-PBR heroes, built procedurally in Blender with the shared rig/bake/export pipeline (build_character.py).

The recipes live in build_anvil.py (鐵砧・布蘭) and build_verdant.py (翠羽・萊拉); armour, rivets and badges in forge_parts.py, everything
that lies on the body in anime_parts.py / ink_parts.py / sdf.py.

Usage: blender -b --factory-startup -P blender/build_fantasy.py -- --char anvil --out assets/models/blender/anvil.glb --color 4096
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import build_character as bc  # noqa: E402

bc.STYLE.update(field_normals=True, own_uv=True, drop_covered=True)

from build_anvil import recipe_anvil  # noqa: E402
from build_verdant import recipe_verdant  # noqa: E402

bc.RECIPES.update(anvil=recipe_anvil, verdant=recipe_verdant)

if __name__ == "__main__":
    bc.main()
