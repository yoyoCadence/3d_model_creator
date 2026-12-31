"""The monsters of the game's scenes, one to a file, all from the toolbox monster_parts.py:

    golem    燼石衛   (build_golem.py)    the ember ruins
    reaper   霜骨鐮衛 (build_reaper.py)   the frozen old city
    imp      熔渣鬼   (build_imp.py)      the magma altar
    fox      狐面靈   (build_fox.py)      the shrine above the clouds
    crab     螺甲蟹衛 (build_crab.py)     the drowned palace

each kind's chief, on the same bones with a move of its own besides (the game: site/js/game/elites.js):

    golem_elite   炎冠石將 (build_golem_elite.py)     Rite   hauls the ground up
    reaper_elite  霜冕死王 (build_reaper_elite.py)    Hurl   lets the scythe go
    imp_elite     熔渣鬼王 (build_imp_elite.py)       Dive   up on its wings and down
    fox_elite     緋面狐姬 (build_fox_elite.py)       Seal   the ring of paper charms
    crab_elite    珠冠蟹王 (build_crab_elite.py)      Spin   goes indoors and spins

and the lords of the scenes, great beasts built with beast_parts.py besides:

    dragon   熔鱗飛龍 (build_dragon.py)   the magma altar
    tenko    九尾天狐 (build_tenko.py)    the shrine above the clouds
    stag     霜冕鹿王 (build_stag.py)     the old city under the frost moon
    colossus 熔爐巨像 (build_colossus.py) the ember ruins
    kraken   碧環海魔 (build_kraken.py)   the drowned palace (and `tentacle`, one arm of it alone)

and the partner of the training ground:

    dummy    稻草教頭 (build_dummy.py)    straw, rope and a round bottom: it always comes back up

    blender -b --factory-startup -P blender/build_monsters.py -- --char golem --out assets/models/monsters/golem.glb --tex 2048
    ... --detail 0.45 --tris 20000 --tex 1024                # for a distance (a chief: 0.6, 28000, 2048 - the game shows only this one)
"""
from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_character as bc  # noqa: E402
import monster_parts  # noqa: E402
from build_colossus import recipe_colossus  # noqa: E402
from build_crab import recipe_crab  # noqa: E402
from build_crab_elite import recipe_crab_elite  # noqa: E402
from build_dragon import recipe_dragon  # noqa: E402
from build_dummy import recipe_dummy  # noqa: E402
from build_fox import recipe_fox  # noqa: E402
from build_fox_elite import recipe_fox_elite  # noqa: E402
from build_golem import recipe_golem  # noqa: E402
from build_golem_elite import recipe_golem_elite  # noqa: E402
from build_imp import recipe_imp  # noqa: E402
from build_imp_elite import recipe_imp_elite  # noqa: E402
from build_kraken import recipe_kraken, recipe_tentacle  # noqa: E402
from build_reaper import recipe_reaper  # noqa: E402
from build_reaper_elite import recipe_reaper_elite  # noqa: E402
from build_stag import recipe_stag  # noqa: E402
from build_tenko import recipe_tenko  # noqa: E402

bc.STYLE.update(gradient=(0.90, 1.06), ao_in_albedo=0.55, normal_map=True, coat=0.0, field_normals=True, lossless=True, finish=monster_parts.finish)
bc.RECIPES.update(dummy=recipe_dummy, golem=recipe_golem, golem_elite=recipe_golem_elite, reaper=recipe_reaper, reaper_elite=recipe_reaper_elite, imp=recipe_imp, imp_elite=recipe_imp_elite, fox=recipe_fox, fox_elite=recipe_fox_elite, crab=recipe_crab, crab_elite=recipe_crab_elite, dragon=recipe_dragon, tenko=recipe_tenko, stag=recipe_stag, colossus=recipe_colossus, kraken=recipe_kraken, tentacle=recipe_tentacle)

if __name__ == "__main__":
    bc.main()
