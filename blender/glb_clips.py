"""Put animation clips from one GLB into others with the same rig, by bone name - no Blender import, nothing else in the file changes.

A character's moves are key tables next to its recipe; its meshes and baked textures take minutes. With this a new move takes seconds:

    blender -b --factory-startup -P blender/build_fantasy.py -- --char anvil --clips Combo2,Combo3 --out assets/models/blender/anvil.glb,assets/models/blender/anvil_lod1.glb

builds the parts roughly (they place the weapon's bones), the armature and the moves, and grafts the named clips into the files given.
"""
from __future__ import annotations

import json
import struct

SIZE = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def read(path):
    b = open(path, "rb").read()
    n = struct.unpack_from("<I", b, 12)[0]
    m = struct.unpack_from("<I", b, 20 + n)[0]
    return json.loads(b[20:20 + n]), b[28 + n:28 + n + m]


def write(path, doc, blob):
    doc["buffers"] = [{"byteLength": len(blob)}]
    js = json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode()
    js += b" " * (-len(js) % 4)
    blob = bytes(blob) + b"\0" * (-len(blob) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(blob), 0x004E4942) + blob)


def data(doc, blob, i):
    a = doc["accessors"][i]
    v = doc["bufferViews"][a["bufferView"]]
    at = v.get("byteOffset", 0) + a.get("byteOffset", 0)
    assert "byteStride" not in v or v["byteStride"] == SIZE[a["componentType"]] * WIDTH[a["type"]]
    return blob[at:at + a["count"] * SIZE[a["componentType"]] * WIDTH[a["type"]]]


def drop(doc, blob, names):
    """Take clips out, with the accessors and buffer views only they used."""
    doc["animations"] = [a for a in doc.get("animations", []) if a["name"] not in names]
    used = {s[k] for a in doc["animations"] for s in a["samplers"] for k in ("input", "output")}
    for m in doc.get("meshes", []):
        for p in m["primitives"]:
            used |= {*p["attributes"].values(), *([p["indices"]] if "indices" in p else []), *(i for t in p.get("targets", []) for i in t.values())}
    used |= {s["inverseBindMatrices"] for s in doc.get("skins", []) if "inverseBindMatrices" in s}
    keep = sorted(used)
    acc = {old: new for new, old in enumerate(keep)}
    views = sorted({doc["accessors"][i]["bufferView"] for i in keep if "bufferView" in doc["accessors"][i]} | {im["bufferView"] for im in doc.get("images", []) if "bufferView" in im}
                   | {doc["accessors"][i]["sparse"][k]["bufferView"] for i in keep if "sparse" in doc["accessors"][i] for k in ("indices", "values")})
    out, view = bytearray(), {}
    made = []
    for new, old in enumerate(views):
        v = dict(doc["bufferViews"][old])
        at = v.get("byteOffset", 0)
        out += b"\0" * (-len(out) % 4)
        v["byteOffset"] = len(out)
        out += blob[at:at + v["byteLength"]]
        made.append(v)
        view[old] = new
    doc["accessors"] = [doc["accessors"][i] for i in keep]
    doc["bufferViews"] = made
    for a in doc["accessors"]:
        if "bufferView" in a:
            a["bufferView"] = view[a["bufferView"]]
        for k in ("indices", "values"):
            if "sparse" in a:
                a["sparse"][k]["bufferView"] = view[a["sparse"][k]["bufferView"]]
    for im in doc.get("images", []):
        if "bufferView" in im:
            im["bufferView"] = view[im["bufferView"]]
    for a in doc["animations"]:
        for s in a["samplers"]:
            s["input"], s["output"] = acc[s["input"]], acc[s["output"]]
    for m in doc.get("meshes", []):
        for p in m["primitives"]:
            p["attributes"] = {k: acc[i] for k, i in p["attributes"].items()}
            if "indices" in p:
                p["indices"] = acc[p["indices"]]
            for t in p.get("targets", []):
                t.update({k: acc[i] for k, i in t.items()})
    for s in doc.get("skins", []):
        if "inverseBindMatrices" in s:
            s["inverseBindMatrices"] = acc[s["inverseBindMatrices"]]
    return out


def graft(src, dst, names):
    """The clips `names` of src into dst (in place of any it has by those names). Returns how many tracks went over."""
    S, sb = read(src)
    D, db = read(dst)
    out = drop(D, db, set(names))
    node = {n.get("name"): i for i, n in enumerate(D["nodes"])}
    clips = {a["name"]: a for a in S["animations"]}
    total = 0
    for name in names:
        a = clips[name]
        have = {}

        def bring(i):
            if i not in have:
                raw = data(S, sb, i)
                out.extend(b"\0" * (-len(out) % 4))
                D["bufferViews"].append({"buffer": 0, "byteOffset": len(out), "byteLength": len(raw)})
                out.extend(raw)
                D["accessors"].append({k: v for k, v in S["accessors"][i].items() if k not in ("bufferView", "byteOffset")} | {"bufferView": len(D["bufferViews"]) - 1})
                have[i] = len(D["accessors"]) - 1
            return have[i]

        samplers, channels = [], []
        for c in a["channels"]:
            bone = S["nodes"][c["target"]["node"]].get("name")
            if bone not in node:
                continue
            s = a["samplers"][c["sampler"]]
            samplers.append({**s, "input": bring(s["input"]), "output": bring(s["output"])})
            channels.append({"sampler": len(samplers) - 1, "target": {"node": node[bone], "path": c["target"]["path"]}})
        D["animations"].append({"name": name, "samplers": samplers, "channels": channels, **({"extras": a["extras"]} if "extras" in a else {})})
        total += len(channels)
    D["animations"].sort(key=lambda a: a["name"])
    write(dst, D, out)
    return total
