#!/bin/bash
# Headless Godot 4.4 import check. Usage: GODOT=/path/to/Godot_v4.4.1-stable_linux.x86_64 tools/engine/godot/run.sh
# Download: https://github.com/godotengine/godot/releases/tag/4.4.1-stable (verify with SHA512-SUMS.txt)
set -e
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
WORK=${WORK:-$(mktemp -d)}
mkdir -p "$WORK/models"
cp "$ROOT/tools/engine/godot/project.godot" "$ROOT"/tools/engine/godot/*.gd "$ROOT"/tools/engine/godot/*.gdshader "$WORK/"
cp "$ROOT/assets/models/blender/anvil.glb" "$ROOT/assets/models/anime-blender/sora.glb" "$ROOT/assets/models/chibi/cocoa.glb" \
   "$ROOT/assets/models/voxel/witch.glb" "$WORK/models/"
cp "$ROOT/assets/models/hunyuan3d-blender/kai.glb" "$WORK/models/kai_ai.glb"
cd "$WORK"
"$GODOT" --headless --import --path . >/dev/null 2>&1 || true
"$GODOT" --headless --path . --script res://check_import.gd 2>&1 | grep -v '^Godot Engine' | grep -v '^$'
"$GODOT" --headless --path . --script res://check_springs.gd 2>&1 | grep -v '^Godot Engine' | grep -v '^$'
"$GODOT" --headless --path . --script res://check_helper.gd 2>&1 | grep -v '^Godot Engine' | grep -v '^$'
# optional: real renders (OpenGL via Xvfb) of the imported model and of the toon conversion
if command -v xvfb-run >/dev/null; then
  for mode in pbr toon; do
    xvfb-run -a "$GODOT" --audio-driver Dummy --rendering-driver opengl3 --resolution 480x600 --path . \
      --script res://render_shot.gd -- sora.glb "$WORK/sora_$mode.png" $mode 2>&1 | grep -E '^saved|ERROR' || true
  done
  echo "renders: $WORK/sora_pbr.png $WORK/sora_toon.png"
fi
