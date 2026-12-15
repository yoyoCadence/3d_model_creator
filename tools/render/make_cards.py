"""Character-select card thumbnails for site/game.html.

Crops each character's studio three-quarter render (made by render_all.py) to a 3:4 portrait
and writes site/img/cards/<id>.jpg (180x240, ~7 KB each).

usage: python3 tools/render/make_cards.py
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
CHARS = [
    "blender/anvil", "blender/verdant", "anime-blender/sora", "anime-blender/kai",
    "chibi/pudding", "chibi/cocoa", "mecha/ironhawk", "mecha/nightowl",
    "voxel/cuberanger", "voxel/witch", "ink/mobai", "ink/qinglian",
    "muse/kurumi-game=kurumi",  # render name = game id when they differ
    "rinne/rinne=rinne",
]
CROP = (75, 30, 405, 470)  # from the 480x600 studio render: the figure, head to feet
SIZE = (180, 240)


def main():
    out = ROOT / "site/img/cards"
    out.mkdir(parents=True, exist_ok=True)
    for c in CHARS:
        c, _, card = c.partition("=")
        tool, name = c.split("/")
        im = Image.open(ROOT / f"assets/renders/{tool}/{name}_studio_three_quarter.png").convert("RGB")
        im.crop(CROP).resize(SIZE, Image.LANCZOS).save(out / f"{card or name}.jpg", quality=80)
        print(out / f"{card or name}.jpg")


if __name__ == "__main__":
    main()
