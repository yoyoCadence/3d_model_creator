"""Character-select card portraits for site/game.html: each fighter from the hips up, rendered for its card.

usage: THREE_DIR=/path/node_modules/three python3 tools/render/make_cards.py [id ...]      (all: about a minute)
Writes site/img/cards/<id>.jpg (270x360). Framing per figure below: zoom (camera distance), focus (height the camera looks at, share of
the model's), yaw (0 = facing the camera), the clip it stands in and the moment of it (24 fps frames).
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SIZE = (270, 360)
#        model                    shading  zoom focus  yaw
CARDS = {
    "anvil": ("blender/anvil", "pbr", 0.50, 0.72, 16),
    "verdant": ("blender/verdant", "pbr", 0.44, 0.72, 16),
    "sora": ("anime-blender/sora", "toon", 0.42, 0.78, 16),
    "kai": ("anime-blender/kai", "toon", 0.42, 0.66, 16),
    "pudding": ("chibi/pudding", "pbr", 0.62, 0.62, 16),
    "cocoa": ("chibi/cocoa", "pbr", 0.60, 0.60, 16),
    "ironhawk": ("mecha/ironhawk", "pbr", 0.56, 0.72, 28),
    "nightowl": ("mecha/nightowl", "pbr", 0.50, 0.76, 20),
    "cuberanger": ("voxel/cuberanger", "pbr", 0.58, 0.66, 16),
    "witch": ("voxel/witch", "pbr", 0.60, 0.64, 16),
    "mobai": ("ink/mobai", "ink", 0.42, 0.80, 16),
    "qinglian": ("ink/qinglian", "ink", 0.50, 0.66, 8),
    "kurumi": ("muse/kurumi-game", "pbr", 0.42, 0.80, 12),
    "rinne": ("rinne/rinne", "pbr", 0.40, 0.80, 12),
}


def main():
    ids = sys.argv[1:] or list(CARDS)
    out = ROOT / "site/img/cards"
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        jobs = [dict(model=f"assets/models/{m}.glb", out=f"{tmp}/{i}.png", preset="ink" if sh == "ink" else "studio", view="front", w=SIZE[0] * 2, h=SIZE[1] * 2,
                     zoom=zoom, focus=focus, yaw=yaw, shading=sh, clip="Idle", t=0)
                for i in ids for m, sh, zoom, focus, yaw in [CARDS[i]]]
        halves = [jobs[::2], jobs[1::2]]
        runs = []
        for k, part in enumerate(p for p in halves if p):
            Path(f"{tmp}/{k}.json").write_text(json.dumps(part))
            runs.append(subprocess.Popen(["node", str(ROOT / "tools/render/shoot.mjs"), f"{tmp}/{k}.json"], cwd=ROOT, stdout=subprocess.DEVNULL))
        assert not any(r.wait() for r in runs), "a render failed"
        for i in ids:
            Image.open(f"{tmp}/{i}.png").convert("RGB").resize(SIZE, Image.LANCZOS).save(out / f"{i}.jpg", quality=84)
    print(f"{len(ids)} cards in {out}")


if __name__ == "__main__":
    main()
