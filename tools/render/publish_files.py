"""What the comparison page's artifact is made of: prints [{"as": served path, "path": file here}, ...] for the upload.

Artifact hosting does not serve .glb, so every model goes up as base64 text (<name>.glb.b64.txt); site/js/viewer.js falls back to
that copy when the .glb is not served. The models are the packed ones (one version may hold 256 MiB):

  PACK_DIR=/tmp/web node tools/pack/pack_game.mjs --page          # assets/models/** -> assets/web/models/** (not in git)
  python3 tools/render/publish_files.py [part of a path ...] > files.json   # only what matches; nothing = everything

index.html is not in the list: it needs the document wrapped round site/index.html first. The base64 copies are not in git.
"""
from __future__ import annotations

import base64
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STAGE = ["assets/game/level/level.glb", "assets/game/level/props.glb"]  # the stage (site/js/ruins.js), packed for the game


def main() -> None:
    data = json.loads((ROOT / "site/data/tools.json").read_text(encoding="utf-8"))
    files = {"data/tools.json": "site/data/tools.json", "thumb.jpg": "site/thumb.jpg", "assets/game/level/level.json": "assets/game/level/level.json"}
    for js in ("viewer", "outline", "plain_glb", "ruins", "game/flames"):
        files[f"js/{js}.js"] = f"site/js/{js}.js"
    for f in sorted((ROOT / "site/engine").glob("*")):
        files[f"engine/{f.name}"] = f"site/engine/{f.name}"
    models = {glb: glb for glb in STAGE}
    for tool in data["tools"]:
        for m in tool["models"].values():
            for glb in [m["glb"], *(lod["glb"] for lod in m.get("lods", []))]:
                models[glb] = glb.replace("assets/models/", "assets/web/models/")
            if m.get("renders", {}).get("studio_three_quarter"):
                files[m["renders"]["studio_three_quarter"]] = m["renders"]["studio_three_quarter"]
    for c in data.get("concepts", []):
        files[c["src"]] = c["src"]
    want = sys.argv[1:]
    keep = lambda served: not want or any(w in served for w in want)  # noqa: E731
    missing = [src for glb, src in models.items() if keep(glb) and not (ROOT / src).exists()]
    if missing:
        sys.exit("not packed yet (pack_game.mjs --page): " + ", ".join(missing))
    for glb, src in models.items():
        if keep(glb):
            text = ROOT / (src + ".b64.txt")
            text.write_text(base64.b64encode((ROOT / src).read_bytes()).decode())
            files[glb + ".b64.txt"] = src + ".b64.txt"
    out = [{"as": a, "path": str(ROOT / p)} for a, p in files.items() if keep(a)]
    sizes = [Path(f["path"]).stat().st_size for f in out]
    print(json.dumps(out, ensure_ascii=False))
    print(f"{len(out)} files, {sum(sizes) / 2**20:.1f} MiB, largest {max(sizes, default=0) / 2**20:.1f} MiB", file=sys.stderr)


if __name__ == "__main__":
    main()
