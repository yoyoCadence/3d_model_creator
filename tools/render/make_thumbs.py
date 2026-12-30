"""The bestiary's thumbnails (site/img/codex/<id>.jpg), cut from the comparison page's renders.

    python3 tools/render/make_thumbs.py [id ...]        # after render_all.py --char <id>

CROP: left, top and width of the square, in pixels of the 480 x 600 render "studio_three_quarter".
(mecha.jpg and witch.jpg, the two older bosses, are not made here.)
"""
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
CROP = {
    "golem": (94, 71, 292), "reaper": (96, 60, 288), "imp": (71, 101, 338), "fox": (96, 66, 288), "crab": (105, 183, 288),
    "golem_elite": (149, 98, 242), "reaper_elite": (169, 74, 192), "imp_elite": (170, 150, 220), "fox_elite": (180, 70, 170), "crab_elite": (99, 143, 300),
    "dragon": (255, 150, 226), "tenko": (87, 121, 306), "stag": (110, 51, 260), "colossus": (69, 71, 340), "kraken": (136, 151, 198),
}
LORDS = {"dragon", "tenko", "stag", "colossus", "kraken"}

for name in sys.argv[1:] or CROP:
    im = Image.open(ROOT / f"assets/renders/{'lords' if name in LORDS else 'monsters'}/{name}_studio_three_quarter.png").convert("RGB")
    x, y, w = (v * im.width / 480 for v in CROP[name])
    w = min(w, im.width - x)
    out = ROOT / f"site/img/codex/{name}.jpg"
    im.resize((132, 132), Image.LANCZOS, box=(x, y, x + w, y + w)).save(out, quality=88)
    print(out.relative_to(ROOT), out.stat().st_size)
