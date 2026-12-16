#!/usr/bin/env bash
# Kurumi A1: multi-view image-to-3D (Hunyuan3D-2mv, CPU) + turnaround projection + v30-identical scoring.
# Requirements (see README.md): .venv with torch/trimesh/scipy/scikit-image/fast-simplification,
# HY3D_DIR = git clone of Tencent/Hunyuan3D-2, WEB_DIR with three@0.180.0 + esbuild, Playwright + Chromium.
set -euo pipefail
REPO=$(cd "$(dirname "$0")/../../.." && pwd)
PY=${PY:-$REPO/.venv/bin/python}
REF=$REPO/art/muse/studies/kurumi-v5/turnaround.png
WORK=${WORK:-${TMPDIR:-/tmp}/kurumi-a1}
HERE=$REPO/tools/muse/alt
mkdir -p "$WORK"
# 1. RGBA views from the turnaround (own background mask, small holes only)
$PY $HERE/mv_inputs.py "$REF" "$WORK"
# 2. shape: diffusion (~5 min) and decoding (~1 min) in separate processes to stay under 15 GB RAM
$PY $HERE/hy_mv_local.py "$HY3D_DIR" diffuse "$WORK" "$WORK/lat.pt" front,left,back
$PY $HERE/hy_mv_local.py "$HY3D_DIR" decode "$WORK/lat.pt" "$WORK/shape.glb" 384
# 3. align to the turnaround and colour by multi-view projection
PROJ_POWER=4 PROJ_GRAZE=0.25 PROJ_ERODE=2 $PY $HERE/project.py "$WORK/shape.glb" "$REF" "$WORK/proj" front,side,back
$PY $HERE/to_glb.py "$WORK/proj/aligned.ply" "$WORK/proj/align.json" "$WORK/Kurumi-A1-MV.glb"
$PY $HERE/to_glb.py "$WORK/proj/aligned.ply" "$WORK/proj/align.json" "$WORK/Kurumi-A1-MV-150k.glb" 150000
# 4. render with the v30 cameras (plain unlit vertex colours) and score with the v30 audit code
(cd "$WEB_DIR" && cp $HERE/plain.js src_plain.js && npx esbuild src_plain.js --bundle --minify --outfile=plain.bundle.js --log-level=warning)
KEYS="full=0,.5,.55 rear=180,.5,.55 profilebody=90,.5,.55 q45=45,.5,.55 q135=135,.5,.55 qm45=-45,.5,.55 face=0,.894,.116 turn=34,.892,.123 other=-38,.88,.14"
node $HERE/shoot.cjs "$WORK/Kurumi-A1-MV.glb" "$WORK/shots" "$WEB_DIR/plain.bundle.js" $KEYS
$PY $HERE/evaluate.py "$REF" "$WORK/eval.json" a1="$WORK/shots"
