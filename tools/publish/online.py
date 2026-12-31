"""The two pages online (artifacts), kept in step with the repo: which files they are made of, and what has changed.

Artifact hosting serves no .glb, so every model goes up as base64 text (<name>.glb.b64.txt; site/js/viewer.js falls back to
it). index.html needs a document wrapped round the page. One version of a page may hold 256 MiB, one upload 64 MiB.

  python3 tools/publish/online.py game|page <out folder> [list.json] [--only part,part]

  game: site/game.html, what it loads from assets/game/** (repacked? pack_game.mjs first)
  page: site/index.html and its models from assets/web/models/** (PACK_DIR=/tmp/web node tools/pack/pack_game.mjs --page; not in git)
  list.json: the answer of the artifact server's list_files, saved as it came. With it only what differs is sent; without, all.

Writes <out>/index.html, <out>/held.json (every path the page will then hold: for online_check.mjs) and <out>/part1.json, part2.json ...:
each a `files` argument for publish_files, [{"as": served path, "path": file here}, ...]. Says what is gone from the repo, too.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MIB = 2 ** 20
PART, WHOLE = 60 * MIB, 256 * MIB
HEAD = ('<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover">'
        '<style>:root{color-scheme:light;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
        'html{scroll-padding-top:env(safe-area-inset-top,0px)}body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif;background:#fff;color:#000}'
        'img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}</style></head><body>\n')


def game() -> tuple[dict, dict]:
    files = {f"js/{n}.js": f"site/js/{n}.js" for n in ("viewer", "outline")}
    files["thumb.jpg"] = "site/thumb.jpg"
    for pattern in ("js/game/*.js", "img/cards/*.jpg", "img/codex/*.jpg"):
        for f in sorted((ROOT / "site").glob(pattern)):
            files[str(f.relative_to(ROOT / "site"))] = str(f.relative_to(ROOT))
    for f in sorted((ROOT / "assets/game/level").glob("*.json")):
        files[str(f.relative_to(ROOT))] = str(f.relative_to(ROOT))
    glbs = [str(f.relative_to(ROOT)) for f in sorted((ROOT / "assets/game").glob("*/*.glb"))]
    return files, {g: g for g in glbs}


def page() -> tuple[dict, dict]:
    data = json.loads((ROOT / "site/data/tools.json").read_text(encoding="utf-8"))
    files = {"data/tools.json": "site/data/tools.json", "thumb.jpg": "site/thumb_page.jpg", "assets/game/level/level.json": "assets/game/level/level.json"}
    for js in ("viewer", "outline", "plain_glb", "ruins", "game/flames"):
        files[f"js/{js}.js"] = f"site/js/{js}.js"
    for f in sorted((ROOT / "site/engine").glob("*")):
        files[f"engine/{f.name}"] = f"site/engine/{f.name}"
    glbs = {g: g for g in ("assets/game/level/level.glb", "assets/game/level/props.glb")}   # the stage (site/js/ruins.js)
    for tool in data["tools"]:
        for m in tool["models"].values():
            for glb in [m["glb"], *(lod["glb"] for lod in m.get("lods", []))]:
                glbs[glb] = glb.replace("assets/models/", "assets/web/models/")
            if m.get("renders", {}).get("studio_three_quarter"):
                files[m["renders"]["studio_three_quarter"]] = m["renders"]["studio_three_quarter"]
    for c in data.get("concepts", []):
        files[c["src"]] = c["src"]
    return files, glbs


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("which", choices=("game", "page"))
    ap.add_argument("out", type=Path)
    ap.add_argument("listing", nargs="?", type=Path)
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    a.out.mkdir(parents=True, exist_ok=True)
    files, glbs = game() if a.which == "game" else page()
    missing = [src for src in [*files.values(), *glbs.values()] if not (ROOT / src).exists()]
    if missing:
        sys.exit("not here (packed yet?): " + ", ".join(missing))
    for glb, src in glbs.items():
        text = ROOT / (src + ".b64.txt")
        text.write_text(base64.b64encode((ROOT / src).read_bytes()).decode())
        files[glb + ".b64.txt"] = src + ".b64.txt"
    html = a.out / "index.html"
    html.write_text(HEAD + (ROOT / ("site/game.html" if a.which == "game" else "site/index.html")).read_text(encoding="utf-8") + "\n</body></html>", encoding="utf-8")
    local = {served: ROOT / src for served, src in files.items()} | {"index.html": html}

    live = {}
    if a.listing:
        text = a.listing.read_text(encoding="utf-8")
        live = {f["path"]: f for f in json.loads(text[text.index("{"):text.rindex("}") + 1])["files"]}
    size = {p: f.stat().st_size for p, f in local.items()}
    only = [w for w in re.split(r"[, ]+", a.only) if w]
    send = [p for p, f in local.items() if (not only or any(w in p for w in only))
            and (p not in live or live[p].get("sha256") != hashlib.sha256(f.read_bytes()).hexdigest())]
    held = {p: f.get("size", 0) for p, f in live.items()} | {p: size[p] for p in send}
    (a.out / "held.json").write_text(json.dumps(sorted(held)))
    for old in a.out.glob("part*.json"):
        old.unlink()
    parts: list[list[str]] = []
    for p in sorted(send, key=lambda p: -size[p]):   # (first fit, the big ones first)
        for part in parts:
            if len(part) < 250 and sum(size[q] for q in part) + size[p] <= PART:
                part.append(p)
                break
        else:
            parts.append([p])
    for i, part in enumerate(parts, 1):
        (a.out / f"part{i}.json").write_text(json.dumps([{"as": p, "path": str(local[p])} for p in sorted(part)], ensure_ascii=False, indent=1))
        print(f"part{i}.json: {len(part)} files, {sum(size[p] for p in part) / MIB:.1f} MiB")
    for p in sorted(send):
        print("  ", "changed" if p in live else "new    ", p, size[p])
    gone = sorted(set(live) - set(local))
    if gone:
        print("online but not part of the page any more (publish_files: remove):", ", ".join(gone))
    total = sum(held.values())
    print(f"{len(send)} files to send; the page then holds {len(held)} files, {total / MIB:.1f} of {WHOLE // MIB} MiB")
    if total > WHOLE:
        sys.exit("too much for one version")


if __name__ == "__main__":
    main()
