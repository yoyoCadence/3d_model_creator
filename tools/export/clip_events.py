"""List every animation clip of a GLB with its length and hit time, for wiring engine animation events.

The Blender builds store the moment an attack lands in `animations[].extras.hit` (seconds), but most glTF
importers drop animation extras. This reads them straight from the GLB's JSON chunk (no dependencies).

Usage: python3 tools/export/clip_events.py assets/models/chibi/cocoa.glb [more.glb ...] [--json out.json]
"""
from __future__ import annotations

import json
import struct
import sys


def clip_events(path: str) -> list[dict]:
    with open(path, "rb") as f:
        data = f.read()
    n = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + n])
    out = []
    for a in doc.get("animations", []):
        # clip length = latest keyframe time over all of the clip's input accessors
        length = max(doc["accessors"][s["input"]]["max"][0] for s in a["samplers"])
        out.append({"clip": a["name"], "seconds": round(length, 4), "hit": (a.get("extras") or {}).get("hit")})
    return out


def main() -> None:
    args = sys.argv[1:]
    dst = None
    if "--json" in args:
        i = args.index("--json")
        dst = args[i + 1]
        del args[i:i + 2]
    result = {p: clip_events(p) for p in args}
    if dst:
        with open(dst, "w") as f:
            json.dump(result, f, indent=2)
    for p, clips in result.items():
        print(p)
        for c in clips:
            print(f"  {c['clip']:<8} {c['seconds']:6.2f} s" + (f"   hit {c['hit']:.3f} s" if c["hit"] is not None else ""))


if __name__ == "__main__":
    main()
