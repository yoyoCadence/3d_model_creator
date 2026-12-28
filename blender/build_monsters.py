"""The monsters of the game's four scenes, one to a file, all from the toolbox monster_parts.py:

    golem    燼石衛   (build_golem.py)    the ember ruins
    reaper   霜骨鐮衛 (build_reaper.py)   the frozen old city
    imp      熔渣鬼   (build_imp.py)      the magma altar
    fox      狐面靈   (build_fox.py)      the shrine above the clouds

and the lords of the scenes, great beasts built with beast_parts.py besides:

    dragon   熔鱗飛龍 (build_dragon.py)   the magma altar
    tenko    九尾天狐 (build_tenko.py)    the shrine above the clouds
    stag     霜冕鹿王 (build_stag.py)     the old city under the frost moon
    colossus 熔爐巨像 (build_colossus.py) the ember ruins

    blender -b --factory-startup -P blender/build_monsters.py -- --char golem --out assets/models/monsters/golem.glb --tex 2048
    ... --detail 0.45 --tris 20000 --tex 1024                # for a distance
"""
from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_character as bc  # noqa: E402
from build_colossus import recipe_colossus  # noqa: E402
from build_dragon import recipe_dragon  # noqa: E402
from build_fox import recipe_fox  # noqa: E402
from build_golem import recipe_golem  # noqa: E402
from build_imp import recipe_imp  # noqa: E402
from build_reaper import recipe_reaper  # noqa: E402
from build_stag import recipe_stag  # noqa: E402
from build_tenko import recipe_tenko  # noqa: E402

bc.STYLE.update(gradient=(0.90, 1.06), ao_in_albedo=0.55, normal_map=True, coat=0.0, field_normals=True, lossless=True)
bc.RECIPES.update(golem=recipe_golem, reaper=recipe_reaper, imp=recipe_imp, fox=recipe_fox, dragon=recipe_dragon, tenko=recipe_tenko, stag=recipe_stag, colossus=recipe_colossus)

if __name__ == "__main__":
    bc.main()
