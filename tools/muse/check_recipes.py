"""Check the v1 pilot pair before asset production. No Blender required."""
import argparse
import copy
import json
from pathlib import Path
import re

DEFAULT = Path(__file__).resolve().parents[2] / "config/muse/recipes.json"


def require(condition, label):
    if not condition:
        raise ValueError(label)


def fields(obj, keys, label):
    require(isinstance(obj, dict) and set(obj) == set(keys.split()), label + " expected " + keys)


def validate(data):
    fields(data, "base characters", "root")
    require(data["base"] == "muse-human-v1", "base version")
    pair = data["characters"]
    require(isinstance(pair, list) and len(pair) == 2, "pilot needs two characters")
    for i, c in enumerate(pair):
        label = f"characters[{i}]"
        fields(c, "id shape modules palette", label)
        fields(c["shape"], "jaw eyeTilt cheek", label + ".shape")
        fields(c["modules"], "eyes hair outfit", label + ".modules")
        fields(c["palette"], "iris hair cloth", label + ".palette")
        for key, val in [("id", c["id"]), *c["modules"].items()]:
            require(isinstance(val, str) and re.fullmatch("[a-z][a-z0-9_]{0,39}", val),
                    label + "." + key + " invalid identifier")
        for key, val in c["shape"].items():
            require(type(val) in (float, int) and -1 <= val <= 1, label + "." + key + " outside [-1,1]")
        for key, val in c["palette"].items():
            require(isinstance(val, str) and re.fullmatch("#[0-9a-fA-F]{6}", val), label + ".palette." + key)
    a, b = pair
    for key in ("id", "shape"):
        require(a[key] != b[key], "pilot must vary " + key)
    for slot in a["modules"]:
        require(a["modules"][slot] != b["modules"][slot], "pilot must vary " + slot)


def test(original):
    changes = [("base", "v0"), ("characters", []), ("characters.0.id", original["characters"][1]["id"]),
               ("characters.0.shape.jaw", True), ("characters.0.shape.cheek", 1.1),
               ("characters.0.modules.hair", "../x"), ("characters.0.palette.iris", "red"),
               ("characters.0.modules", original["characters"][1]["modules"]), ("extra", 4)]
    for path, value in changes:
        case = copy.deepcopy(original)
        obj = case
        *parts, last = path.split(".")
        for part in parts:
            obj = obj[int(part)] if isinstance(obj, list) else obj[part]
        obj[last] = value
        try:
            validate(case)
        except ValueError:
            continue
        raise AssertionError("accepted invalid " + path)
    print(f"PASS {len(changes)} negative cases")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path, default=DEFAULT, nargs="?")
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()
    try:
        recipes = json.loads(args.file.read_text(encoding="utf-8"))
        validate(recipes)
        print("PASS pilot recipe structure only")
        if args.self_test:
            test(recipes)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
