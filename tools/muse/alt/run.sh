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
# 5. A2: v30 head (skeleton, blink, strand hair) on the A1 body. The body is recoloured with the A1 hair as occluder
#    and a hue-aware background test, then gets a choker band at the reference height (see art/muse/alt/kurumi-a2).
V30=$REPO/art/muse/studies/kurumi-v30/Kurumi-v30-Pocket.glb
$PY $HERE/reproject.py "$REF" "$WORK/Kurumi-A1-MV.glb" "$V30" "$WORK/a2_body.ply"
$PY $HERE/hybrid.py "$V30" "$WORK/a2_body.ply" "$WORK/Kurumi-A2-Hybrid.glb"
if [ -n "${V30_BUNDLE:-}" ]; then  # esbuild bundle of v30 portrait.js + luster.js + field.js (kurumi-a1/README.md)
  node $HERE/shoot.cjs "$WORK/Kurumi-A2-Hybrid.glb" "$WORK/shots_a2" "$V30_BUNDLE" $KEYS
  $PY $HERE/evaluate.py "$REF" "$WORK/eval_a2.json" a2="$WORK/shots_a2"
fi
# 6. A3: bake the turnaround into a UV texture on a 40k-face body (and on the whole A1 for the AI-only path)
$PY $HERE/bake.py "$REF" "$WORK/Kurumi-A1-MV.glb" "$WORK/a2_body.ply" "$WORK/a3_body40k.glb" --cut 0.80 --faces 40000
$PY $HERE/hybrid.py "$V30" "$WORK/a3_body40k.glb" "$WORK/Kurumi-A3-Hybrid.glb"
$PY $HERE/bake.py "$REF" "$WORK/Kurumi-A1-MV.glb" "$WORK/Kurumi-A1-MV.glb" "$WORK/Kurumi-A3-Full40k.glb" --faces 40000
node $HERE/shoot.cjs "$WORK/Kurumi-A3-Full40k.glb" "$WORK/shots_a3full" "$WEB_DIR/plain.bundle.js" $KEYS
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a3full.json" a3full="$WORK/shots_a3full"
if [ -n "${V30_BUNDLE:-}" ]; then
  node $HERE/shoot.cjs "$WORK/Kurumi-A3-Hybrid.glb" "$WORK/shots_a3" "$V30_BUNDLE" $KEYS chest=0,.76,.2 skirt=30,.55,.2
  $PY $HERE/evaluate.py "$REF" "$WORK/eval_a3.json" a3="$WORK/shots_a3"
fi
# 7. A4: the same hybrid with the body and choker bound to the v30 skeleton (Idle/Walk/Wave move the whole figure)
$PY $HERE/hybrid.py "$V30" "$WORK/a3_body40k.glb" "$WORK/Kurumi-A4-Rigged.glb" --skin
K="rest=0,.5,.55 walkA=0,.5,.55@Walk:0.29 walkB=90,.5,.55@Walk:0.29 walkC=45,.5,.55@Walk:0.87 wave=0,.5,.55@Wave:0.9 waveq=45,.5,.55@Wave:1.3 idle=0,.5,.55@Idle:1.5"
node $HERE/shoot.cjs "$WORK/Kurumi-A4-Rigged.glb" "$WORK/poses_a4" "$WEB_DIR/plain.bundle.js" $K
node $HERE/shoot.cjs "$V30" "$WORK/poses_v30" "$WEB_DIR/plain.bundle.js" $K
$PY $HERE/poseboard.py "$WORK/Kurumi-A4-Poses.jpg" v30="$WORK/poses_v30" A4="$WORK/poses_a4"
# 8. A5: recolour the v30 hair and headpiece from the turnaround (and a leave-one-out version: front+back only)
$PY $HERE/headcolor.py "$REF" "$WORK/Kurumi-A4-Rigged.glb" "$WORK/Kurumi-A5.glb"
$PY $HERE/headcolor.py "$REF" "$WORK/Kurumi-A4-Rigged.glb" "$WORK/Kurumi-A5-front-back.glb" --views front,back
# 9. A6: the A1 bonnet and scalp (turnaround shape, no roses) bound to the v30 head; the v30 strand tails and forelock
#    stay and are recoloured. Variant: the whole A1 hair with its tails. Leave-one-out: colours from front+back only.
KEEP="Rounded scalp hair.001,Contoured velvet headpiece.001"
PROJ_POWER=4 PROJ_GRAZE=0.25 PROJ_ERODE=2 $PY $HERE/project.py "$WORK/shape.glb" "$REF" "$WORK/proj_fb" front,back
$PY $HERE/to_glb.py "$WORK/proj_fb/aligned.ply" "$WORK/proj_fb/align.json" "$WORK/a1_fb.glb"
for FB in "" _fb; do
  if [ -z "$FB" ]; then COL=(); VIEWS=front,side,back; else COL=(--colors "$WORK/a1_fb.glb"); VIEWS=front,back; fi
  $PY $HERE/hair.py "$WORK/Kurumi-A1-MV.glb" "$WORK/a6_cap$FB.glb" --cap ${COL[@]+"${COL[@]}"}
  $PY $HERE/bake.py "$REF" "$WORK/Kurumi-A1-MV.glb" "$WORK/a6_cap$FB.glb" "$WORK/a6_cap15k$FB.glb" --faces 15000 --name "A1 hair" --views $VIEWS
  $PY $HERE/hybrid.py "$V30" "$WORK/a3_body40k.glb" "$WORK/a6_pre$FB.glb" --skin --hair "$WORK/a6_cap15k$FB.glb" --hair-replaces "$KEEP"
  $PY $HERE/headcolor.py "$REF" "$WORK/a6_pre$FB.glb" "$WORK/Kurumi-A6-Bonnet$FB.glb" --parts hair --views $VIEWS
  $PY $HERE/hair.py "$WORK/Kurumi-A1-MV.glb" "$WORK/a6_hair$FB.glb" ${COL[@]+"${COL[@]}"}
  $PY $HERE/bake.py "$REF" "$WORK/Kurumi-A1-MV.glb" "$WORK/a6_hair$FB.glb" "$WORK/a6_hair30k$FB.glb" --faces 30000 --name "A1 hair" --views $VIEWS
  $PY $HERE/hybrid.py "$V30" "$WORK/a3_body40k.glb" "$WORK/Kurumi-A6-FullHair$FB.glb" --skin --hair "$WORK/a6_hair30k$FB.glb"
done
node $HERE/shoot.cjs "$WORK/Kurumi-A6-Bonnet.glb" "$WORK/poses_a6" "$WEB_DIR/plain.bundle.js" $K
$PY $HERE/poseboard.py "$WORK/Kurumi-A6-Poses.jpg" v30="$WORK/poses_v30" A4="$WORK/poses_a4" A6="$WORK/poses_a6"
# 10. A7: the whole A1 hair carved to the turnaround visual hull (faces more than 5 px outside the figure in any view
#     go; the crown above y 0.97 and the skull stay). The v30 scalp cap stays under it and, like the skull, is pulled
#     2 mm inside the A1 hair. Leave-one-out: same carve, colours from front+back only.
$PY $HERE/carve.py "$REF" "$WORK/Kurumi-A1-MV.glb" "$WORK/Kurumi-A1-MV.glb" "$WORK/a7_a1c.glb" --tol 5 --below 0.97 --keep-head
$PY $HERE/carve.py "$REF" "$WORK/Kurumi-A1-MV.glb" "$WORK/a1_fb.glb" "$WORK/a7_a1c_fb.glb" --tol 5 --below 0.97 --keep-head
for FB in "" _fb; do
  if [ -z "$FB" ]; then COL=(); VIEWS=front,side,back; else COL=(--colors "$WORK/a7_a1c_fb.glb"); VIEWS=front,back; fi
  $PY $HERE/hair.py "$WORK/a7_a1c.glb" "$WORK/a7_hair$FB.glb" ${COL[@]+"${COL[@]}"}
  $PY $HERE/bake.py "$REF" "$WORK/a7_a1c.glb" "$WORK/a7_hair$FB.glb" "$WORK/a7_hair30k$FB.glb" --faces 30000 --name "A1 hair" --views $VIEWS
  $PY $HERE/hybrid.py "$V30" "$WORK/a3_body40k.glb" "$WORK/a7_pre$FB.glb" --skin --hair "$WORK/a7_hair30k$FB.glb" \
    --hair-replaces "Tail 00,Contoured velvet headpiece.001" --hair-clearance 0.002
  $PY $HERE/headcolor.py "$REF" "$WORK/a7_pre$FB.glb" "$WORK/Kurumi-A7-Carved$FB.glb" --parts hair --views $VIEWS
done
node $HERE/shoot.cjs "$WORK/Kurumi-A7-Carved.glb" "$WORK/poses_a7" "$WEB_DIR/plain.bundle.js" $K
$PY $HERE/poseboard.py "$WORK/Kurumi-A7-Poses.jpg" v30="$WORK/poses_v30" A4="$WORK/poses_a4" A7="$WORK/poses_a7"
if [ -n "${V30_BUNDLE:-}" ]; then
  node $HERE/shoot.cjs "$WORK/Kurumi-A7-Carved.glb" "$WORK/shots_a7" "$V30_BUNDLE" $KEYS
  node $HERE/shoot.cjs "$WORK/Kurumi-A7-Carved_fb.glb" "$WORK/shots_a7_fb" "$V30_BUNDLE" full=0,.5,.55 rear=180,.5,.55 profilebody=90,.5,.55
  $PY $HERE/evaluate.py "$REF" "$WORK/eval_a7.json" A7="$WORK/shots_a7" A7_front_back="$WORK/shots_a7_fb"
  $PY $HERE/outline.py "$REF" "$WORK/Kurumi-A7-Outline.jpg" "A7 削切=$WORK/shots_a7"
fi
# 11. A8: deform the A1 (body and hair) onto the turnaround silhouettes before cutting: per image row, each run of the
#     model outline is mapped onto the reference span (x from front/back, z from the side); the head stays for the
#     v30 skull. The rest of the hull is then carved as in A7. Leave-one-out: same geometry, colours from front+back.
REP="Tail 00,Contoured velvet headpiece.001"
for FB in "" _fb; do
  if [ -z "$FB" ]; then SRC="$WORK/Kurumi-A1-MV.glb"; else SRC="$WORK/a1_fb.glb"; fi
  $PY $HERE/fit.py "$REF" "$WORK/Kurumi-A1-MV.glb" "$SRC" "$WORK/a8_fit$FB.glb" --keep-head 1.25,1.6
  $PY $HERE/carve.py "$REF" "$WORK/Kurumi-A1-MV.glb" "$WORK/a8_fit$FB.glb" "$WORK/a8_fitc$FB.glb" --tol 5 --below 0.97 --keep-head
done
$PY $HERE/reproject.py "$REF" "$WORK/a8_fit.glb" "$V30" "$WORK/a8_body.ply"
$PY $HERE/bake.py "$REF" "$WORK/a8_fit.glb" "$WORK/a8_body.ply" "$WORK/a8_body40k.glb" --cut 0.80 --faces 40000
for FB in "" _fb; do
  if [ -z "$FB" ]; then COL=(); VIEWS=front,side,back; else COL=(--colors "$WORK/a8_fitc_fb.glb"); VIEWS=front,back; fi
  $PY $HERE/hair.py "$WORK/a8_fitc.glb" "$WORK/a8_hair$FB.glb" --max-gap 0.005 ${COL[@]+"${COL[@]}"}
  $PY $HERE/bake.py "$REF" "$WORK/a8_fitc.glb" "$WORK/a8_hair$FB.glb" "$WORK/a8_hair30k$FB.glb" --faces 30000 --name "A1 hair" --views $VIEWS
  $PY $HERE/hybrid.py "$V30" "$WORK/a8_body40k.glb" "$WORK/a8_pre$FB.glb" --skin --hair "$WORK/a8_hair30k$FB.glb" \
    --hair-replaces "$REP" --hair-clearance 0.002
  $PY $HERE/headcolor.py "$REF" "$WORK/a8_pre$FB.glb" "$WORK/Kurumi-A8-Fitted$FB.glb" --parts hair --views $VIEWS
done
node $HERE/shoot.cjs "$WORK/Kurumi-A8-Fitted.glb" "$WORK/poses_a8" "$WEB_DIR/plain.bundle.js" $K
$PY $HERE/poseboard.py "$WORK/Kurumi-A8-Poses.jpg" v30="$WORK/poses_v30" A7="$WORK/poses_a7" A8="$WORK/poses_a8"
if [ -n "${V30_BUNDLE:-}" ]; then
  node $HERE/shoot.cjs "$WORK/Kurumi-A8-Fitted.glb" "$WORK/shots_a8" "$V30_BUNDLE" $KEYS
  node $HERE/shoot.cjs "$WORK/Kurumi-A8-Fitted_fb.glb" "$WORK/shots_a8_fb" "$V30_BUNDLE" full=0,.5,.55 rear=180,.5,.55 profilebody=90,.5,.55
  $PY $HERE/evaluate.py "$REF" "$WORK/eval_a8.json" A7="$WORK/shots_a7" A8="$WORK/shots_a8" A8_front_back="$WORK/shots_a8_fb"
  $PY $HERE/outline.py "$REF" "$WORK/Kurumi-A8-Outline.jpg" "A7 削切=$WORK/shots_a7" "A8 擬合＋削切=$WORK/shots_a8"
fi
# 12. A9: the flat choker band of hybrid.py (one colour, sized on the flaring v30 neck) becomes a lofted neck from the
#     v30 neck column down to the open top of the A1 body, coloured from the turnaround like the body. Leave-one-out:
#     the neck coloured from front+back only, on the A8 leave-one-out model.
$PY $HERE/neck.py "$REF" "$WORK/Kurumi-A8-Fitted.glb" "$WORK/Kurumi-A9-Neck.glb"
$PY $HERE/neck.py "$REF" "$WORK/Kurumi-A8-Fitted_fb.glb" "$WORK/Kurumi-A9-Neck_fb.glb" --views front,back
node $HERE/shoot.cjs "$WORK/Kurumi-A9-Neck.glb" "$WORK/poses_a9" "$WEB_DIR/plain.bundle.js" $K
$PY $HERE/poseboard.py "$WORK/Kurumi-A9-Poses.jpg" v30="$WORK/poses_v30" A8="$WORK/poses_a8" A9="$WORK/poses_a9"
if [ -n "${V30_BUNDLE:-}" ]; then
  node $HERE/shoot.cjs "$V30" "$WORK/shots_v30" "$V30_BUNDLE" $KEYS
  node $HERE/shoot.cjs "$WORK/Kurumi-A9-Neck.glb" "$WORK/shots_a9" "$V30_BUNDLE" $KEYS
  node $HERE/shoot.cjs "$WORK/Kurumi-A9-Neck_fb.glb" "$WORK/shots_a9_fb" "$V30_BUNDLE" full=0,.5,.55 rear=180,.5,.55 profilebody=90,.5,.55
  $PY $HERE/evaluate.py "$REF" "$WORK/eval_a9.json" A8="$WORK/shots_a8" A9="$WORK/shots_a9" A9_front_back="$WORK/shots_a9_fb"
  $PY $HERE/neckboard.py "$REF" "$WORK/Kurumi-A9-Neck.jpg" "$WORK/neck_a9.json" v30="$WORK/shots_v30" A8="$WORK/shots_a8" "A9 頸部=$WORK/shots_a9"
  $PY $HERE/neckboard.py "$REF" "$WORK/Kurumi-A9-Neck-LOO.jpg" "$WORK/neck_a9_fb.json" A8_front_back="$WORK/shots_a8_fb" A9_front_back="$WORK/shots_a9_fb"
  $PY $HERE/boards.py "$REF" "$WORK/shots_v30" "$WORK/shots_a8" "$WORK/boards_a9" A8 "A9 頸部=$WORK/shots_a9"
fi
# 13. A13: the generation seed. The same diffusion with seeds 1, 2 and 3 next to the A1's 1234; every shape gets the
#     step 3 projection and one fit.py pass. The seed with the highest fit.py IoU sum (front+side+back, measured on
#     the reference silhouettes only, not by the scorer) then goes through steps 11-12 unchanged. On the reference CPU
#     seed 1 wins (2.702; 1234: 2.665, 2: 2.691, 3: 2.694) and the result is art/muse/alt/kurumi-a13.
mkdir -p "$WORK/seed1234"
cp "$WORK/Kurumi-A1-MV.glb" "$WORK/seed1234/a1.glb"
cp "$WORK/a1_fb.glb" "$WORK/seed1234/a1_fb.glb"
for SEED in 1234 1 2 3; do
  D=$WORK/seed$SEED; mkdir -p "$D"
  if [ "$SEED" != 1234 ]; then
    $PY $HERE/hy_mv_local.py "$HY3D_DIR" diffuse "$WORK" "$D/lat.pt" front,left,back $SEED
    $PY $HERE/hy_mv_local.py "$HY3D_DIR" decode "$D/lat.pt" "$D/shape.glb" 384
    PROJ_POWER=4 PROJ_GRAZE=0.25 PROJ_ERODE=2 $PY $HERE/project.py "$D/shape.glb" "$REF" "$D/proj" front,side,back
    $PY $HERE/to_glb.py "$D/proj/aligned.ply" "$D/proj/align.json" "$D/a1.glb"
    PROJ_POWER=4 PROJ_GRAZE=0.25 PROJ_ERODE=2 $PY $HERE/project.py "$D/shape.glb" "$REF" "$D/proj_fb" front,back
    $PY $HERE/to_glb.py "$D/proj_fb/aligned.ply" "$D/proj_fb/align.json" "$D/a1_fb.glb"
  fi
  $PY $HERE/fit.py "$REF" "$D/a1.glb" "$D/a1.glb" "$D/fit.glb" --keep-head 1.25,1.6 --report "$D/fit.json"
done
BEST=$($PY -c "import json,sys; print(max(sys.argv[2:], key=lambda s: sum(v['iou'] for v in json.load(open(sys.argv[1] + '/seed' + s + '/fit.json'))['final'].values())))" "$WORK" 1234 1 2 3)
D=$WORK/seed$BEST
$PY $HERE/fit.py "$REF" "$D/a1.glb" "$D/a1_fb.glb" "$D/fit_fb.glb" --keep-head 1.25,1.6
for FB in "" _fb; do
  $PY $HERE/carve.py "$REF" "$D/a1.glb" "$D/fit$FB.glb" "$D/fitc$FB.glb" --tol 5 --below 0.97 --keep-head
done
$PY $HERE/reproject.py "$REF" "$D/fit.glb" "$V30" "$D/body.ply"
$PY $HERE/bake.py "$REF" "$D/fit.glb" "$D/body.ply" "$D/body40k.glb" --cut 0.80 --faces 40000
for FB in "" _fb; do
  if [ -z "$FB" ]; then COL=(); VIEWS=front,side,back; else COL=(--colors "$D/fitc_fb.glb"); VIEWS=front,back; fi
  $PY $HERE/hair.py "$D/fitc.glb" "$D/hair$FB.glb" --max-gap 0.005 ${COL[@]+"${COL[@]}"}
  $PY $HERE/bake.py "$REF" "$D/fitc.glb" "$D/hair$FB.glb" "$D/hair30k$FB.glb" --faces 30000 --name "A1 hair" --views $VIEWS
  $PY $HERE/hybrid.py "$V30" "$D/body40k.glb" "$D/pre$FB.glb" --skin --hair "$D/hair30k$FB.glb" \
    --hair-replaces "$REP" --hair-clearance 0.002
  $PY $HERE/headcolor.py "$REF" "$D/pre$FB.glb" "$D/a8$FB.glb" --parts hair --views $VIEWS
  $PY $HERE/neck.py "$REF" "$D/a8$FB.glb" "$WORK/Kurumi-A13-Seed$FB.glb" --views $VIEWS
done
node $HERE/shoot.cjs "$WORK/Kurumi-A13-Seed.glb" "$WORK/poses_a13" "$WEB_DIR/plain.bundle.js" $K
$PY $HERE/poseboard.py "$WORK/Kurumi-A13-Poses.jpg" v30="$WORK/poses_v30" A9="$WORK/poses_a9" A13="$WORK/poses_a13"
if [ -n "${V30_BUNDLE:-}" ]; then
  node $HERE/shoot.cjs "$WORK/Kurumi-A13-Seed.glb" "$WORK/shots_a13" "$V30_BUNDLE" $KEYS
  node $HERE/shoot.cjs "$WORK/Kurumi-A13-Seed_fb.glb" "$WORK/shots_a13_fb" "$V30_BUNDLE" full=0,.5,.55 rear=180,.5,.55 profilebody=90,.5,.55
  $PY $HERE/evaluate.py "$REF" "$WORK/eval_a13.json" A9="$WORK/shots_a9" A13="$WORK/shots_a13" A9_front_back="$WORK/shots_a9_fb" A13_front_back="$WORK/shots_a13_fb"
  $PY $HERE/outline.py "$REF" "$WORK/Kurumi-A13-Outline.jpg" A9="$WORK/shots_a9" A13="$WORK/shots_a13"
  $PY $HERE/boards.py "$REF" "$WORK/shots_v30" "$WORK/shots_a9" "$WORK/boards_a13" A9 "A13 種子 $BEST=$WORK/shots_a13"
fi
# 14. A14: spring-bone chains for the twin tails in the viewer.js convention (spring_hairTail<R|L>_<i>), so the game
#     and the comparison page swing them without code changes. --settle lifts the rest pose so that the simulated tails
#     settle as modelled (a renderer without springs shows them lifted). Checked with the game's own SpringBones in
#     headless Chromium (springs.js + springcheck.cjs): settled pose, a walk/turn/run/halt script, boards.
$PY $HERE/springs.py "$WORK/Kurumi-A13-Seed.glb" "$WORK/Kurumi-A14-Springs.glb" --settle --report "$WORK/springs_a14.json"
$PY $HERE/springs.py "$WORK/Kurumi-A13-Seed.glb" "$WORK/a14_nosettle.glb"
cp $HERE/springs.js "$WEB_DIR/src_springs.js"
cp "$REPO/site/js/viewer.js" "$WEB_DIR/viewer.js"
(cd "$WEB_DIR" && npx esbuild src_springs.js --bundle --minify --outfile=springs.bundle.js --log-level=warning)
SB=$WEB_DIR/springs.bundle.js
node $HERE/springcheck.cjs "$WORK/Kurumi-A13-Seed.glb" "$WORK/a14_sc_a13" "$SB" $HERE/spring_static.json
node $HERE/springcheck.cjs "$WORK/Kurumi-A14-Springs.glb" "$WORK/a14_sc_static" "$SB" $HERE/spring_static.json
node $HERE/springcheck.cjs "$WORK/Kurumi-A14-Springs.glb" "$WORK/a14_sc_settled" "$SB" $HERE/spring_settled.json
node $HERE/springcheck.cjs "$WORK/a14_nosettle.glb" "$WORK/a14_sc_nosettle" "$SB" $HERE/spring_settled.json
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a14.json" A13="$WORK/a14_sc_a13" "A14 settle 靜態=$WORK/a14_sc_static" \
  "A14 settle 模擬=$WORK/a14_sc_settled" "不補償 模擬=$WORK/a14_sc_nosettle"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A14-Settle.jpg" settle "A13（無彈簧）=$WORK/a14_sc_a13" \
  "不補償・模擬=$WORK/a14_sc_nosettle" "A14・靜態=$WORK/a14_sc_static" "A14・模擬=$WORK/a14_sc_settled"
node $HERE/springcheck.cjs "$WORK/Kurumi-A14-Springs.glb" "$WORK/a14_check" "$SB" $HERE/spring_check.json
$PY $HERE/springstats.py "$WORK/Kurumi-A14-Springs.glb" "$WORK/a14_check" > "$WORK/springstats_a14.json"
node $HERE/springcheck.cjs "$WORK/Kurumi-A14-Springs.glb" "$WORK/a14_motion" "$SB" $HERE/spring_board.json
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A14-Motion.jpg" motion "$WORK/a14_motion" m0="Idle 2 秒" m1="走路 1 秒" \
  m2="邊走邊轉身" m3="停下 0.25 秒" m4="奔跑 1 秒" m5="煞停 0.3 秒" m6="再過 1.5 秒"
# 15. A15: the twin tails below the root are rebuilt as clumps (clumps.py via springs.py --clumps 7): centreline from
#     the geodesic bands, resampled by arc length; per-station envelope of the tail (strands that join only near the
#     root included); 7 overlapping elliptic clumps around it plus a core, pointed ends; colour = band median of the
#     baked texture with lock shading and fine streaks. Same chains and settle as A14; clump weights linear in arc
#     length between the joints. Leave-one-out: the same on the front+back-coloured A13.
$PY $HERE/springs.py "$WORK/Kurumi-A13-Seed.glb" "$WORK/Kurumi-A15-Clumps.glb" --settle --clumps 7 --report "$WORK/springs_a15.json"
$PY $HERE/springs.py "$WORK/Kurumi-A13-Seed_fb.glb" "$WORK/a14_fb.glb" --settle
$PY $HERE/springs.py "$WORK/Kurumi-A13-Seed_fb.glb" "$WORK/a15_fb.glb" --settle --clumps 7
node $HERE/springcheck.cjs "$WORK/Kurumi-A15-Clumps.glb" "$WORK/a15_sc_settled" "$SB" $HERE/spring_settled.json
node $HERE/springcheck.cjs "$WORK/a14_fb.glb" "$WORK/a14_sc_fb" "$SB" $HERE/spring_settled.json
node $HERE/springcheck.cjs "$WORK/a15_fb.glb" "$WORK/a15_sc_fb" "$SB" $HERE/spring_settled.json
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a15.json" A14="$WORK/a14_sc_settled" A15="$WORK/a15_sc_settled" \
  A14_front_back="$WORK/a14_sc_fb" A15_front_back="$WORK/a15_sc_fb"
node $HERE/springcheck.cjs "$WORK/Kurumi-A15-Clumps.glb" "$WORK/a15_check" "$SB" $HERE/spring_check.json "A15 tail clumps"
$PY $HERE/springstats.py "$WORK/Kurumi-A15-Clumps.glb" "$WORK/a15_check" --mesh "A1 hair,A15 tail clumps" --min-edge 0.001 > "$WORK/springstats_a15.json"
for M in A14-Springs A15-Clumps; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/close_$M" "$SB" $HERE/spring_close.json
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/motion_$M" "$SB" $HERE/spring_motion.json
done
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A15-Tails.jpg" settle A14="$WORK/a14_sc_settled" A15="$WORK/a15_sc_settled" \
  --title=雙馬尾改成髮束：和參考圖對照 --sub="SpringBones 跑 5 秒後　·　A14 細條，A15 七束＋芯"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A15-Close.jpg" grid 雙馬尾改成髮束：近景 \
  "SpringBones 跑 5 秒後　·　A14＝生成網格的細條，A15＝依斷面重建的 7 束＋芯" \
  "tfront=正面,tside=側面,tback=背面,tq=右後 45°,tql=左後" A14="$WORK/close_A14-Springs" A15="$WORK/close_A15-Clumps"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A15-Motion.jpg" grid 雙馬尾改成髮束：動作中 \
  "同一段動作腳本（遊戲的 SpringBones，每秒 60 步）　·　鏡頭跟著角色轉" \
  "c1_side=走路 1 秒・側面,c2_side=邊走邊轉身・側面,c2_back=邊走邊轉身・背面,c4_side=奔跑 1 秒・側面,c4_back=奔跑 1 秒・背面,c5_side=煞停・側面" \
  A14="$WORK/motion_A14-Springs" A15="$WORK/motion_A15-Clumps"
# 16. A18: the hands. The generated hands are a fan of fingers fused into the skirt and a paddle; the v30 hands
#     (five fingers, nails, skinned to the same joints) replace them (hands.py). The side view has the hands 2.6 cm
#     further back than the generated body (and the v30 rig on it): armpose.py swings both arms back about the
#     shoulder by the measured angle (6.1 deg on the reference CPU), in the v30 file and in the fitted body alike.
#     handmask.py masks the turnaround's hand pixels so the body bake does not paint the reference hands onto the
#     skirt. Leave-one-out: body, hair, head and neck coloured from front+back only (the A15 leave-one-out above
#     keeps the all-view body; eval_a18 compares A18 with the same strict leave-one-out of A15).
$PY $HERE/armpose.py "$REF" "$V30" "$D/fit.glb" "$WORK/a18_v30.glb" "$WORK/a18_fit.glb" \
  --weights "$WORK/Kurumi-A15-Clumps.glb" --report "$WORK/armpose_a18.json"
$PY $HERE/handmask.py "$REF" "$WORK/a18_v30.glb" "$WORK/a18_fit.glb" "$WORK/a18_handmask.png"
for RUN in a15s:"$D/fit.glb":"$V30":0 a18:"$WORK/a18_fit.glb":"$WORK/a18_v30.glb":1; do
  IFS=: read -r N FIT RIG HANDS <<< "$RUN"
  for FB in "" _fb; do
    if [ -z "$FB" ]; then VIEWS=front,side,back; else VIEWS=front,back; fi
    [ "$N$FB" = a15s ] && continue  # the main A15 is Kurumi-A15-Clumps.glb
    if [ "$HANDS" = 1 ]; then EX=(--exclude "$WORK/a18_handmask.png"); else EX=(); fi
    $PY $HERE/reproject.py "$REF" "$FIT" "$RIG" "$WORK/${N}_body$FB.ply" --views $VIEWS ${EX[@]+"${EX[@]}"}
    $PY $HERE/bake.py "$REF" "$FIT" "$WORK/${N}_body$FB.ply" "$WORK/${N}_body40k$FB.glb" --cut 0.80 --faces 40000 \
      --views $VIEWS ${EX[@]+"${EX[@]}"}
    $PY $HERE/hybrid.py "$RIG" "$WORK/${N}_body40k$FB.glb" "$WORK/${N}_pre$FB.glb" --skin --hair "$D/hair30k$FB.glb" \
      --hair-replaces "$REP" --hair-clearance 0.002
    $PY $HERE/headcolor.py "$REF" "$WORK/${N}_pre$FB.glb" "$WORK/${N}_a8$FB.glb" --parts hair --views $VIEWS
    $PY $HERE/neck.py "$REF" "$WORK/${N}_a8$FB.glb" "$WORK/${N}_a13$FB.glb" --views $VIEWS
    $PY $HERE/springs.py "$WORK/${N}_a13$FB.glb" "$WORK/${N}_a15$FB.glb" --settle --clumps 7
  done
done
for FB in "" _fb; do
  $PY $HERE/hands.py "$WORK/a18_a15$FB.glb" "$WORK/a18_v30.glb" "$WORK/Kurumi-A18-Hands$FB.glb" --report "$WORK/hands_a18$FB.json"
  node $HERE/springcheck.cjs "$WORK/Kurumi-A18-Hands$FB.glb" "$WORK/a18_sc$FB" "$SB" $HERE/spring_settled.json
done
node $HERE/springcheck.cjs "$WORK/a15s_a15_fb.glb" "$WORK/a15s_sc_fb" "$SB" $HERE/spring_settled.json
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a18.json" --align A15="$WORK/a15_sc_settled" A18="$WORK/a18_sc" \
  A15_front_back="$WORK/a15s_sc_fb" A18_front_back="$WORK/a18_sc_fb"
for M in A15-Clumps A18-Hands; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/hands_$M" "$SB" $HERE/spring_hands.json
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/views_$M" "$SB" $HERE/spring_views.json
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/anim_$M" "$SB" $HERE/spring_anim.json
done
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A18-Side.jpg" zoom 手的前後位置：側面對照 \
  "對位後的評分畫面（evaluate.py --align）　·　綠線＝參考圖深色遮罩的輪廓" profilebody 120,220,330,410 \
  A15="$WORK/a15_sc_settled" A18="$WORK/a18_sc"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A18-Hands.jpg" grid 手：換成 v30 的手 "SpringBones 跑 5 秒後的近景" \
  "L0=左手 正面,L45=左手 45°,L90=左手 側面,L135=左手 後 45°,R0=右手 正面,R-45=右手 45°,R-90=右手 側面" \
  A15="$WORK/hands_A15-Clumps" A18="$WORK/hands_A18-Hands"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A18-Skirt.jpg" grid 手旁邊的裙子 "spring_views.json 的裙子近景" \
  "s0=0°,s45=45°,s90=90°,s135=135°,s180=180°" A15="$WORK/views_A15-Clumps" A18="$WORK/views_A18-Hands"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A18-Motion.jpg" grid 動作：手跟著 v30 的動畫走 "spring_anim.json" \
  "wave0=Wave 正面,wave45=Wave 45°,walk0=Walk 正面,walk90=Walk 側面,idle45=Idle 45°" \
  A15="$WORK/anim_A15-Clumps" A18="$WORK/anim_A18-Hands"
# 17. A19: the v30 hands take the skin colour of the turnaround's hands (handcolor.py: CIELAB mean of the step 16 mask
#     pixels; lightness shifted, a*/b* scaled about neutral, the v30 shading kept). Leave-one-out: target from the
#     front and back only. Scores add the hand-region dE (evaluate.py --hands).
$PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "$WORK/Kurumi-A18-Hands.glb" "$WORK/Kurumi-A19-HandColor.glb" \
  --report "$WORK/handcolor_a19.json"
$PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "$WORK/Kurumi-A18-Hands_fb.glb" "$WORK/Kurumi-A19-HandColor_fb.glb" \
  --views front,back --report "$WORK/handcolor_a19_fb.json"
for FB in "" _fb; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-A19-HandColor$FB.glb" "$WORK/a19_sc$FB" "$SB" $HERE/spring_settled.json
done
node $HERE/springcheck.cjs "$WORK/Kurumi-A19-HandColor.glb" "$WORK/hands_A19-HandColor" "$SB" $HERE/spring_hands.json
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a19.json" --align --hands A15="$WORK/a15_sc_settled" A18="$WORK/a18_sc" \
  A19="$WORK/a19_sc" A15_front_back="$WORK/a15s_sc_fb" A18_front_back="$WORK/a18_sc_fb" A19_front_back="$WORK/a19_sc_fb"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A19-Hands.jpg" grid 手的顏色：v30 的手改成參考圖的膚色 "SpringBones 跑 5 秒後的近景" \
  "L0=左手 正面,L45=左手 45°,L90=左手 側面,L135=左手 後 45°,R0=右手 正面,R-45=右手 45°,R-90=右手 側面" \
  A18="$WORK/hands_A18-Hands" A19="$WORK/hands_A19-HandColor"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A19-Side.jpg" zoom 側面：和參考圖的手對照 "對位後的評分畫面" profilebody \
  120,250,330,400 A18="$WORK/a18_sc" A19="$WORK/a19_sc"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A19-Front.jpg" zoom 正面：和參考圖的手對照 "對位後的評分畫面" full \
  300,250,410,370 A18="$WORK/a18_sc" A19="$WORK/a19_sc"
# 18. A20: the twin tails as thin strands fitted to the turnaround (springs.py --strands 16,8, strands.py). The A15
#     clumps' union is the generated envelope, so the long tail reads as one rope; the turnaround has a fan of locks
#     with background between them and pointed ends at different heights. Each tail keeps the A15 centreline, chains,
#     weights and colour field; 16 (long tail) and 8 (short tail) tapered strands plus a core are fitted together
#     (torch, CPU, about 10 minutes) to the reference figure mask near the tails in the three views, where no other
#     part of the model covers it. The leave-one-out run reuses the fitted layout (same hair geometry and silhouettes;
#     only the colours differ). Hands and hand colour as in steps 16-17.
rm -f "$WORK/a20_strands.npz"
for FB in "" _fb; do
  if [ -z "$FB" ]; then HV=(); else HV=(--views front,back); fi
  $PY $HERE/springs.py "$WORK/a18_a13$FB.glb" "$WORK/a20_a15$FB.glb" --settle --clumps 7 --strands 16,8 \
    --strand-ref "$REF" --strand-reg "$WORK/a18_fit.glb" --strand-cache "$WORK/a20_strands.npz" \
    --report "$WORK/springs_a20$FB.json"
  $PY $HERE/hands.py "$WORK/a20_a15$FB.glb" "$WORK/a18_v30.glb" "$WORK/a20_a18$FB.glb"
  $PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "$WORK/a20_a18$FB.glb" "$WORK/Kurumi-A20-Strands$FB.glb" \
    ${HV[@]+"${HV[@]}"}
  node $HERE/springcheck.cjs "$WORK/Kurumi-A20-Strands$FB.glb" "$WORK/a20_sc$FB" "$SB" $HERE/spring_settled.json
done
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a20.json" --align --hands A19="$WORK/a19_sc" A20="$WORK/a20_sc" \
  A19_front_back="$WORK/a19_sc_fb" A20_front_back="$WORK/a20_sc_fb"
for M in A19-HandColor A20-Strands; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/close_$M" "$SB" $HERE/spring_close.json
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/motion_$M" "$SB" $HERE/spring_motion.json
done
node $HERE/springcheck.cjs "$WORK/Kurumi-A19-HandColor.glb" "$WORK/a19_check" "$SB" $HERE/spring_check.json "A15 tail clumps"
node $HERE/springcheck.cjs "$WORK/Kurumi-A20-Strands.glb" "$WORK/a20_check" "$SB" $HERE/spring_check.json "A20 tail strands"
$PY $HERE/springstats.py "$WORK/Kurumi-A19-HandColor.glb" "$WORK/a19_check" --mesh "A1 hair,A15 tail clumps" --min-edge 0.001 > "$WORK/springstats_a19.json"
$PY $HERE/springstats.py "$WORK/Kurumi-A20-Strands.glb" "$WORK/a20_check" --mesh "A1 hair,A20 tail strands" --min-edge 0.001 > "$WORK/springstats_a20.json"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A20-Tails.jpg" settle A19="$WORK/a19_sc" A20="$WORK/a20_sc" \
  --title=雙馬尾改成擬合參考圖的細髮束 --sub="SpringBones 跑 5 秒後　·　A19＝A15 的 7 束＋芯，A20＝擬合三視圖剪影的 16＋8 束＋芯"
for V in "full 0,40,175,330 正面" "rear 250,40,424,330 背面" "profilebody 230,20,424,330 側面"; do
  read -r K BOX NAME <<< "$V"
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A20-Fit-$K.jpg" zoom "長馬尾：$NAME" "對位後的評分畫面　·　綠線＝參考圖的暗部輪廓" \
    $K $BOX A19="$WORK/a19_sc" A20="$WORK/a20_sc"
done
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A20-Close.jpg" grid 雙馬尾：近景 \
  "SpringBones 跑 5 秒後　·　A19＝A15 的髮束，A20＝擬合參考圖的細髮束" \
  "tfront=正面,tside=側面,tback=背面,tq=右後 45°,tql=左後" A19="$WORK/close_A19-HandColor" A20="$WORK/close_A20-Strands"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A20-Motion.jpg" grid 雙馬尾：動作中 \
  "同一段動作腳本（遊戲的 SpringBones，每秒 60 步）　·　鏡頭跟著角色轉" \
  "c1_side=走路 1 秒・側面,c2_side=邊走邊轉身・側面,c2_back=邊走邊轉身・背面,c4_side=奔跑 1 秒・側面,c4_back=奔跑 1 秒・背面,c5_side=煞停・側面" \
  A19="$WORK/motion_A19-HandColor" A20="$WORK/motion_A20-Strands"
# 19. A21: the tail texture runs from the roots (v = 0) to the tips (v = 1) and glTF samplers REPEAT by default, so
#     linear and mipmap filtering mixed the light tip rows into the root caps: the light frill at the ties of
#     A15-A20. springs.py --clamp-tex gives the clump/strand texture a CLAMP_TO_EDGE sampler; the meshes and the
#     textures are the same bytes (A20's fitted layout is reused from step 18's cache). A19 with the sampler is
#     rebuilt too, to show the frill was the sampler there as well.
for FB in "" _fb; do
  if [ -z "$FB" ]; then HV=(); else HV=(--views front,back); fi
  for RUN in a21:"--strands 16,8 --strand-ref $REF --strand-reg $WORK/a18_fit.glb --strand-cache $WORK/a20_strands.npz" a19c:""; do
    N=${RUN%%:*}; X=${RUN#*:}
    $PY $HERE/springs.py "$WORK/a18_a13$FB.glb" "$WORK/${N}_a15$FB.glb" --settle --clumps 7 $X --clamp-tex
    $PY $HERE/hands.py "$WORK/${N}_a15$FB.glb" "$WORK/a18_v30.glb" "$WORK/${N}_a18$FB.glb"
    $PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "$WORK/${N}_a18$FB.glb" "$WORK/${N}_hc$FB.glb" ${HV[@]+"${HV[@]}"}
  done
  cp "$WORK/a21_hc$FB.glb" "$WORK/Kurumi-A21-Clamp$FB.glb"
  node $HERE/springcheck.cjs "$WORK/Kurumi-A21-Clamp$FB.glb" "$WORK/a21_sc$FB" "$SB" $HERE/spring_settled.json
  node $HERE/springcheck.cjs "$WORK/a19c_hc$FB.glb" "$WORK/a19c_sc$FB" "$SB" $HERE/spring_settled.json
done
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a21.json" --align --hands A19="$WORK/a19_sc" A19_clamp="$WORK/a19c_sc" \
  A20="$WORK/a20_sc" A21="$WORK/a21_sc" A19_front_back="$WORK/a19_sc_fb" A19_clamp_front_back="$WORK/a19c_sc_fb" \
  A20_front_back="$WORK/a20_sc_fb" A21_front_back="$WORK/a21_sc_fb"
for M in A19-HandColor:Kurumi-A19-HandColor A19c:a19c_hc A20-Strands:Kurumi-A20-Strands A21-Clamp:Kurumi-A21-Clamp; do
  node $HERE/springcheck.cjs "$WORK/${M#*:}.glb" "$WORK/tie_${M%%:*}" "$SB" $HERE/spring_tie.json
done
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A21-Tie.jpg" grid 馬尾根部：取樣改成夾邊 \
  "SpringBones 跑 5 秒後　·　只改髮束貼圖的取樣方式（REPEAT → CLAMP_TO_EDGE），網格與貼圖不變" \
  "rback=長馬尾・背面,rq=長馬尾・右後 45°,rside=長馬尾・側面,lback=短馬尾・背面,lq=短馬尾・左後 45°" \
  A19="$WORK/tie_A19-HandColor" "A19＋夾邊=$WORK/tie_A19c" A20="$WORK/tie_A20-Strands" A21="$WORK/tie_A21-Clamp"
# 20. A22: the turnaround never shows the character's right side, so the body texture there was front and back pixels
#     at grazing angles (smeared skirt tiers, the stocking ribbon on the thigh). The costume is close to
#     mirror-symmetric, so the side view flipped left-right is a fourth view 'mside' at yaw -90 (refviews.load
#     mirror=), at the same weight as the real side; the hair projected into the side view is masked out of it
#     (mirrormask.py: the twin tails are uneven, A11). Only the body texture changes: hair, head and neck colours and
#     the tails (step 19's cached layout and clamped sampler) are as in A21. There is no leave-one-out run: without
#     the side view there is nothing to mirror. Scores add the right side (evaluate.py --mirror: the yaw -90 render
#     flipped against the reference side; "body" with the hair hidden and the reference hair masked).
$PY $HERE/mirrormask.py "$REF" "$D/hair30k.glb" "$WORK/a18_fit.glb" "$WORK/a22_mirrormask.png"
EX=(--exclude "$WORK/a18_handmask.png" --mirror "$WORK/a22_mirrormask.png")
$PY $HERE/reproject.py "$REF" "$WORK/a18_fit.glb" "$WORK/a18_v30.glb" "$WORK/a22_body.ply" --views front,side,back,mside \
  "${EX[@]}"
$PY $HERE/bake.py "$REF" "$WORK/a18_fit.glb" "$WORK/a22_body.ply" "$WORK/a22_body40k.glb" --cut 0.80 --faces 40000 \
  --views front,side,back,mside "${EX[@]}"
$PY $HERE/hybrid.py "$WORK/a18_v30.glb" "$WORK/a22_body40k.glb" "$WORK/a22_pre.glb" --skin --hair "$D/hair30k.glb" \
  --hair-replaces "$REP" --hair-clearance 0.002
$PY $HERE/headcolor.py "$REF" "$WORK/a22_pre.glb" "$WORK/a22_a8.glb" --parts hair
$PY $HERE/neck.py "$REF" "$WORK/a22_a8.glb" "$WORK/a22_a13.glb"
$PY $HERE/springs.py "$WORK/a22_a13.glb" "$WORK/a22_a15.glb" --settle --clumps 7 --strands 16,8 --strand-ref "$REF" \
  --strand-reg "$WORK/a18_fit.glb" --strand-cache "$WORK/a20_strands.npz" --clamp-tex
$PY $HERE/hands.py "$WORK/a22_a15.glb" "$WORK/a18_v30.glb" "$WORK/a22_a18.glb"
$PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "$WORK/a22_a18.glb" "$WORK/Kurumi-A22-Mirror.glb"
for M in A21-Clamp A22-Mirror; do
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/nohair_$M.glb" "A1 hair,A20 tail strands,Rounded scalp hair.001,Forelock 00"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/mirror_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/nohair_$M.glb" "$WORK/mirror_nohair_$M" "$SB" $HERE/spring_mirror.json
  cp "$WORK/mirror_nohair_$M/mprofile.png" "$WORK/mirror_$M/mprofile_nohair.png"
done
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a22.json" --align --hands --mirror "$WORK/a22_mirrormask.png" \
  A21="$WORK/mirror_A21-Clamp" A22="$WORK/mirror_A22-Mirror"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A22-Right.jpg" zoom 右側：用鏡射的側面參考圖上色 \
  "左＝參考圖的側面（左半身）；A21、A22＝右半身（yaw −90°）左右翻轉後對位　·　綠線＝參考圖的暗部輪廓" mprofile \
  100,150,330,560 A21="$WORK/mirror_A21-Clamp" A22="$WORK/mirror_A22-Mirror"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A22-Turn.jpg" grid 參考圖看不到的右半身 \
  "SpringBones 跑 5 秒後　·　A22 只改身體貼圖：右半身多了鏡射的側面參考圖" \
  "r45=右前 45°,mprofile=右側,r135=右後 45°" A21="$WORK/mirror_A21-Clamp" A22="$WORK/mirror_A22-Mirror"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A22-Front.jpg" zoom 代價：正面的右側邊緣 \
  "對位後的評分畫面　·　正面斜看的右側裙層改由鏡射側面上色，和正面參考圖的細節錯開" full 10,120,190,400 \
  A21="$WORK/mirror_A21-Clamp" A22="$WORK/mirror_A22-Mirror"
# 21. A23: the head hair and headdress take the mirrored side view too (step 20 coloured only the body there). The
#     twin tails are uneven, so mside skips only the tails (mirrormask.py --meshes "A20 tail strands" --both: where
#     the tails land in the side view and in its mirror image); the rest of the hair and the headdress are close to
#     mirror-symmetric. The generated hair and the v30 face do not line up, so hair beside the cheek lands on face
#     pixels; mirrored, the right side took the cheek and the yellow eye, and the real side view already left a gold
#     patch above the left ear. facemask.py masks the face (front and side views) out of the hair bake (bake.py
#     --exclude; refviews.load flips the exclusion with the side view). headcolor.py (the v30 scalp and forelock) takes
#     mside with the tail mask, neck.py with step 20's hair mask. Body, tails and hands are as in A22. Scores add the
#     right side of the head (evaluate.py --mirror-tails: rows above the shoulders with the tail strands hidden).
$PY $HERE/facemask.py "$REF" "$WORK/a23_facemask.png"
$PY $HERE/mirrormask.py "$REF" "$WORK/Kurumi-A22-Mirror.glb" "$WORK/a18_fit.glb" "$WORK/a23_tailmask.png" \
  --meshes "A20 tail strands" --both
M4=(--views front,side,back,mside)
$PY $HERE/bake.py "$REF" "$D/fitc.glb" "$D/hair.glb" "$WORK/a23_hair30k.glb" --faces 30000 --name "A1 hair" "${M4[@]}" \
  --mirror "$WORK/a23_tailmask.png" --exclude "$WORK/a23_facemask.png"
$PY $HERE/hybrid.py "$WORK/a18_v30.glb" "$WORK/a22_body40k.glb" "$WORK/a23_pre.glb" --skin --hair "$WORK/a23_hair30k.glb" \
  --hair-replaces "$REP" --hair-clearance 0.002
$PY $HERE/headcolor.py "$REF" "$WORK/a23_pre.glb" "$WORK/a23_a8.glb" --parts hair "${M4[@]}" --mirror "$WORK/a23_tailmask.png"
$PY $HERE/neck.py "$REF" "$WORK/a23_a8.glb" "$WORK/a23_a13.glb" "${M4[@]}" --mirror "$WORK/a22_mirrormask.png"
$PY $HERE/springs.py "$WORK/a23_a13.glb" "$WORK/a23_a15.glb" --settle --clumps 7 --strands 16,8 --strand-ref "$REF" \
  --strand-reg "$WORK/a18_fit.glb" --strand-cache "$WORK/a20_strands.npz" --clamp-tex
$PY $HERE/hands.py "$WORK/a23_a15.glb" "$WORK/a18_v30.glb" "$WORK/a23_a18.glb"
$PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "$WORK/a23_a18.glb" "$WORK/Kurumi-A23-MirrorHead.glb"
for M in A22-Mirror A23-MirrorHead; do
  if [ "$M" = A23-MirrorHead ]; then
    $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/nohair_$M.glb" "A1 hair,A20 tail strands,Rounded scalp hair.001,Forelock 00"
    node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/mirror_$M" "$SB" $HERE/spring_mirror.json
    node $HERE/springcheck.cjs "$WORK/nohair_$M.glb" "$WORK/mirror_nohair_$M" "$SB" $HERE/spring_mirror.json
    cp "$WORK/mirror_nohair_$M/mprofile.png" "$WORK/mirror_$M/mprofile_nohair.png"
  fi
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/notail_$M.glb" "A20 tail strands"
  node $HERE/springcheck.cjs "$WORK/notail_$M.glb" "$WORK/mirror_notail_$M" "$SB" $HERE/spring_mirror.json
  cp "$WORK/mirror_notail_$M/mprofile.png" "$WORK/mirror_$M/mprofile_notail.png"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/head_$M" "$SB" $HERE/spring_head.json
done
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a23.json" --align --hands --mirror "$WORK/a22_mirrormask.png" \
  --mirror-tails "$WORK/a23_tailmask.png" A22="$WORK/mirror_A22-Mirror" A23="$WORK/mirror_A23-MirrorHead"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A23-Right.jpg" zoom 右側頭部：頭髮與頭飾也用鏡射的側面上色 \
  "左＝參考圖的側面（左半身）；A22、A23＝右半身（yaw −90°）左右翻轉後對位　·　綠線＝參考圖的暗部輪廓" mprofile \
  110,0,330,190 A22="$WORK/mirror_A22-Mirror" A23="$WORK/mirror_A23-MirrorHead"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A23-Head.jpg" grid 頭部近景：看得到與看不到的一側 \
  "SpringBones 跑 5 秒後　·　A23 的頭髮烘焙加上鏡射側面（不取雙馬尾）並排除臉部像素" \
  "h45=左前 45°,h90=左側,hm45=右前 45°,hm90=右側,hm135=右後 45°" A22="$WORK/head_A22-Mirror" \
  A23="$WORK/head_A23-MirrorHead"
# 22. A24: the v30 face is unlit (base texture x COLOR_0) and its texture paints a light falloff: a pale front strip,
#     redder and darker sides, so the profile cheek is salmon where the drawing is pale (CIELAB about (72, 18, 12)
#     against (82, 8, 7)) and the front is warmer (a* 12 against 8). facecolor.py takes the mean colour of the
#     turnaround's face skin (step 21's face mask; front and side views) and scales COLOR_0 of the skull, eyelids and
#     ears so that each vertex's low-frequency colour (Gaussian, 1 cm, over skin-like vertices) becomes it; brows,
#     lash line and mouth stay. Everything else is A23. Leave-one-out: the target from the front only or the side only
#     (the other view held out). Variant: --texture also moves the gain COLOR_0 cannot hold (it stays within [0, 1];
#     the texture's sides are too red) into the skull texture. Scores add the face (evaluate.py --face: the face mask,
#     its skin pixels, and the pixels that are skin in both the reference and the render).
$PY $HERE/facecolor.py "$REF" "$WORK/a23_facemask.png" "$WORK/Kurumi-A23-MirrorHead.glb" "$WORK/Kurumi-A24-FaceTone.glb" \
  --report "$WORK/a24_facecolor.json"
for V in front side; do
  $PY $HERE/facecolor.py "$REF" "$WORK/a23_facemask.png" "$WORK/Kurumi-A23-MirrorHead.glb" \
    "$WORK/Kurumi-A24-FaceTone-$V.glb" --views $V --report "$WORK/a24_facecolor_$V.json"
done
$PY $HERE/facecolor.py "$REF" "$WORK/a23_facemask.png" "$WORK/Kurumi-A23-MirrorHead.glb" \
  "$WORK/Kurumi-A24-FaceTone-tex.glb" --texture --report "$WORK/a24_facecolor_tex.json"
for M in A24-FaceTone A24-FaceTone-front A24-FaceTone-side A24-FaceTone-tex; do
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/nohair_$M.glb" "A1 hair,A20 tail strands,Rounded scalp hair.001,Forelock 00"
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/notail_$M.glb" "A20 tail strands"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/mirror_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/nohair_$M.glb" "$WORK/mirror_nohair_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/notail_$M.glb" "$WORK/mirror_notail_$M" "$SB" $HERE/spring_mirror.json
  cp "$WORK/mirror_nohair_$M/mprofile.png" "$WORK/mirror_$M/mprofile_nohair.png"
  cp "$WORK/mirror_notail_$M/mprofile.png" "$WORK/mirror_$M/mprofile_notail.png"
done
node $HERE/springcheck.cjs "$WORK/Kurumi-A24-FaceTone.glb" "$WORK/head_A24-FaceTone" "$SB" $HERE/spring_head.json
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a24.json" --align --hands --mirror "$WORK/a22_mirrormask.png" \
  --mirror-tails "$WORK/a23_tailmask.png" --face "$WORK/a23_facemask.png" A23="$WORK/mirror_A23-MirrorHead" \
  A24="$WORK/mirror_A24-FaceTone" A24front="$WORK/mirror_A24-FaceTone-front" A24side="$WORK/mirror_A24-FaceTone-side" \
  A24tex="$WORK/mirror_A24-FaceTone-tex"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A24-Face.jpg" zoom 臉部膚色：取參考圖的臉色 \
  "對位後的評分畫面　·　A24 用參考圖臉部皮膚的平均色取代 v30 貼圖畫好的明暗" full \
  150,30,280,160 A23="$WORK/mirror_A23-MirrorHead" A24="$WORK/mirror_A24-FaceTone"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A24-Side.jpg" zoom 側臉：鮭魚色的臉頰 \
  "左＝參考圖的側面；A23、A24＝左側（yaw 90°）對位後　·　綠線＝參考圖的暗部輪廓" profilebody \
  100,10,280,170 A23="$WORK/mirror_A23-MirrorHead" A24="$WORK/mirror_A24-FaceTone"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A24-Head.jpg" grid 頭部近景：臉部膚色 \
  "SpringBones 跑 5 秒後　·　A24 只改臉、眼瞼與耳朵的頂點色" \
  "h45=左前 45°,h90=左側,hm45=右前 45°,hm90=右側" A23="$WORK/head_A23-MirrorHead" A24="$WORK/head_A24-FaceTone"
# 23. A25: two follow-ups on the face. (a) The hair texels the face mask (step 21) takes out are seen by no view, so
#     they took bake.py's fallback, the A1 projected vertex colour, which there was the eye and cheek of the drawing:
#     an ochre block beside the left eye in every close-up. bake.py --fallback-hair refills the source colours that
#     are not hair (yellowish, or pale and not red) along the mesh before they serve as the fallback; the rest of the
#     chain is step 21-22 unchanged. (b) facecolor.py --project: per-vertex targets, the drawing's face skin smoothed
#     per view and projected (front, side, mirrored side), instead of one mean; with leave-one-out runs. Close-ups:
#     spring_face.json (front, 60 and 90 degrees left, 60 right).
$PY $HERE/bake.py "$REF" "$D/fitc.glb" "$D/hair.glb" "$WORK/a25_hair30k.glb" --faces 30000 --name "A1 hair" "${M4[@]}" \
  --mirror "$WORK/a23_tailmask.png" --exclude "$WORK/a23_facemask.png" --fallback-hair
$PY $HERE/hybrid.py "$WORK/a18_v30.glb" "$WORK/a22_body40k.glb" "$WORK/a25_pre.glb" --skin --hair "$WORK/a25_hair30k.glb" \
  --hair-replaces "$REP" --hair-clearance 0.002
$PY $HERE/headcolor.py "$REF" "$WORK/a25_pre.glb" "$WORK/a25_a8.glb" --parts hair "${M4[@]}" --mirror "$WORK/a23_tailmask.png"
$PY $HERE/neck.py "$REF" "$WORK/a25_a8.glb" "$WORK/a25_a13.glb" "${M4[@]}" --mirror "$WORK/a22_mirrormask.png"
$PY $HERE/springs.py "$WORK/a25_a13.glb" "$WORK/a25_a15.glb" --settle --clumps 7 --strands 16,8 --strand-ref "$REF" \
  --strand-reg "$WORK/a18_fit.glb" --strand-cache "$WORK/a20_strands.npz" --clamp-tex
$PY $HERE/hands.py "$WORK/a25_a15.glb" "$WORK/a18_v30.glb" "$WORK/a25_a18.glb"
$PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "$WORK/a25_a18.glb" "$WORK/a25_a19.glb"
FC=("$REF" "$WORK/a23_facemask.png" "$WORK/a25_a19.glb")
$PY $HERE/facecolor.py "${FC[@]}" "$WORK/Kurumi-A25-HairFill.glb" --report "$WORK/a25_facecolor.json"
$PY $HERE/facecolor.py "${FC[@]}" "$WORK/Kurumi-A25-Project.glb" --project --report "$WORK/a25_project.json"
$PY $HERE/facecolor.py "${FC[@]}" "$WORK/Kurumi-A25-Project-front.glb" --project --project-views front --views front \
  --report "$WORK/a25_project_front.json"
$PY $HERE/facecolor.py "${FC[@]}" "$WORK/Kurumi-A25-Project-side.glb" --project --project-views side,mside --views side \
  --report "$WORK/a25_project_side.json"
for M in A25-HairFill A25-Project A25-Project-front A25-Project-side; do
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/nohair_$M.glb" "A1 hair,A20 tail strands,Rounded scalp hair.001,Forelock 00"
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/notail_$M.glb" "A20 tail strands"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/mirror_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/nohair_$M.glb" "$WORK/mirror_nohair_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/notail_$M.glb" "$WORK/mirror_notail_$M" "$SB" $HERE/spring_mirror.json
  cp "$WORK/mirror_nohair_$M/mprofile.png" "$WORK/mirror_$M/mprofile_nohair.png"
  cp "$WORK/mirror_notail_$M/mprofile.png" "$WORK/mirror_$M/mprofile_notail.png"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/face_$M" "$SB" $HERE/spring_face.json
done
node $HERE/springcheck.cjs "$WORK/Kurumi-A24-FaceTone.glb" "$WORK/face_A24-FaceTone" "$SB" $HERE/spring_face.json
node $HERE/springcheck.cjs "$WORK/Kurumi-A25-HairFill.glb" "$WORK/head_A25-HairFill" "$SB" $HERE/spring_head.json
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a25.json" --align --hands --mirror "$WORK/a22_mirrormask.png" \
  --mirror-tails "$WORK/a23_tailmask.png" --face "$WORK/a23_facemask.png" A24="$WORK/mirror_A24-FaceTone" \
  A25="$WORK/mirror_A25-HairFill" proj="$WORK/mirror_A25-Project" projfront="$WORK/mirror_A25-Project-front" \
  projside="$WORK/mirror_A25-Project-side"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A25-Hair.jpg" grid 眼睛旁的黃褐色塊 \
  "SpringBones 跑 5 秒後　·　A25：看不到的頭髮貼圖不再取眼睛與臉頰色" \
  "c60=左前 60°,c90=左側" A24="$WORK/face_A24-FaceTone" A25="$WORK/face_A25-HairFill"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A25-Project.jpg" grid 逐頂點投影參考圖的臉色 \
  "A25＝單一平均色；投影＝正面、側面、鏡射側面；只投影正面／側面＝留一" \
  "c0=正面,c60=左前 60°,c90=左側,cm60=右前 60°" A25="$WORK/face_A25-HairFill" 投影="$WORK/face_A25-Project" \
  只投影正面="$WORK/face_A25-Project-front" 只投影側面="$WORK/face_A25-Project-side"
# 24. A26: the v30 head is registered to the A1 face (hybrid.py --dz), but in the side view the drawn eye, mouth, chin
#     and cheek edge are 4-8 scorer px further back than the v30 face (only the nose tip matches), while the A1 hair
#     front already meets the drawing. hybrid.py --head-dz moves the v30 head meshes back without the skeleton; the
#     forelock moves only below the eyes (its bangs meet the drawn bangs), the neck column stays (neck.py lofts from
#     it; moving it shows the nape), A1 hair the old face hid moves with the face, and the hair-clearance cone widens
#     to 5 degrees (the skull showed through narrow gaps at the crown). Rest of the chain as step 23. Variants:
#     -6 mm, no forelock taper, forelock kept, neck moved, 2-degree cone. (-12 mm moves springs.py's tail-root
#     ellipsoid, the v30 skull's bounding box, and the left tail no longer fits the cached A20 strands.)
a26() {  # a26 NAME hybrid-options...
  local N=$1; shift
  $PY $HERE/hybrid.py "$WORK/a18_v30.glb" "$WORK/a22_body40k.glb" "$WORK/a26_${N}_pre.glb" --skin --hair "$WORK/a25_hair30k.glb" \
    --hair-replaces "$REP" --hair-clearance 0.002 "$@"
  $PY $HERE/headcolor.py "$REF" "$WORK/a26_${N}_pre.glb" "$WORK/a26_${N}_a8.glb" --parts hair "${M4[@]}" --mirror "$WORK/a23_tailmask.png"
  $PY $HERE/neck.py "$REF" "$WORK/a26_${N}_a8.glb" "$WORK/a26_${N}_a13.glb" "${M4[@]}" --mirror "$WORK/a22_mirrormask.png"
  $PY $HERE/springs.py "$WORK/a26_${N}_a13.glb" "$WORK/a26_${N}_a15.glb" --settle --clumps 7 --strands 16,8 --strand-ref "$REF" \
    --strand-reg "$WORK/a18_fit.glb" --strand-cache "$WORK/a20_strands.npz" --clamp-tex
  $PY $HERE/hands.py "$WORK/a26_${N}_a15.glb" "$WORK/a18_v30.glb" "$WORK/a26_${N}_a18.glb"
  $PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "$WORK/a26_${N}_a18.glb" "$WORK/a26_${N}_a19.glb"
  $PY $HERE/facecolor.py "$REF" "$WORK/a23_facemask.png" "$WORK/a26_${N}_a19.glb" "$WORK/Kurumi-A26-$N.glb" \
    --report "$WORK/a26_${N}_facecolor.json"
  local M=A26-$N
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/nohair_$M.glb" "A1 hair,A20 tail strands,Rounded scalp hair.001,Forelock 00"
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/notail_$M.glb" "A20 tail strands"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/mirror_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/nohair_$M.glb" "$WORK/mirror_nohair_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/notail_$M.glb" "$WORK/mirror_notail_$M" "$SB" $HERE/spring_mirror.json
  cp "$WORK/mirror_nohair_$M/mprofile.png" "$WORK/mirror_$M/mprofile_nohair.png"
  cp "$WORK/mirror_notail_$M/mprofile.png" "$WORK/mirror_$M/mprofile_notail.png"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/face_$M" "$SB" $HERE/spring_face.json
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/head_$M" "$SB" $HERE/spring_head.json
}
a26 HeadBack --head-dz -0.009 --hair-clearance-deg 5
a26 6mm --head-dz -0.006 --hair-clearance-deg 5
a26 NoTaper --head-dz -0.009 --hair-clearance-deg 5 --head-dz-taper ""
a26 KeepFore --head-dz -0.009 --hair-clearance-deg 5 --head-dz-taper-y 0.70 0.71
a26 Neck --head-dz -0.009 --hair-clearance-deg 5 --head-dz-neck
a26 Cone2 --head-dz -0.009
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a26.json" --align --hands --mirror "$WORK/a22_mirrormask.png" \
  --mirror-tails "$WORK/a23_tailmask.png" --face "$WORK/a23_facemask.png" A25="$WORK/mirror_A25-HairFill" \
  A26="$WORK/mirror_A26-HeadBack" 6mm="$WORK/mirror_A26-6mm" notaper="$WORK/mirror_A26-NoTaper" \
  keepfore="$WORK/mirror_A26-KeepFore" neck="$WORK/mirror_A26-Neck" cone2="$WORK/mirror_A26-Cone2"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A26-Side.jpg" zoom 側臉的前後位置 \
  "左＝參考圖的側面；A25、A26＝左側對位後；A26 頭往後 9 mm" profilebody \
  150,50,250,160 A25="$WORK/mirror_A25-HairFill" A26="$WORK/mirror_A26-HeadBack"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A26-RightSide.jpg" zoom 右側臉的前後位置 \
  "左＝參考圖的側面；A25、A26＝右側（yaw -90°）鏡射後對位" mprofile \
  150,50,250,160 A25="$WORK/mirror_A25-HairFill" A26="$WORK/mirror_A26-HeadBack"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A26-Variants.jpg" zoom 頭往後移的做法 \
  "A26＝-9 mm、瀏海眼睛以上不動、脖子不動；6mm；瀏海全移；瀏海不動；脖子也移" profilebody \
  150,50,250,160 A25="$WORK/mirror_A25-HairFill" A26="$WORK/mirror_A26-HeadBack" 6mm="$WORK/mirror_A26-6mm" \
  瀏海全移="$WORK/mirror_A26-NoTaper" 瀏海不動="$WORK/mirror_A26-KeepFore" 脖子也移="$WORK/mirror_A26-Neck"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A26-Face.jpg" grid "頭往後 9 mm 的近景" \
  "SpringBones 跑 5 秒後　·　c60 外眼角被 A1 側髮蓋到一點；cm60 下巴右邊露出遠側的 A1 側髮" \
  "c0=正面,c60=左前 60°,c90=左側,cm60=右前 60°" A25="$WORK/face_A25-HairFill" A26="$WORK/face_A26-HeadBack"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A26-Head.jpg" grid "頭部近景：頭往後 9 mm" \
  "SpringBones 跑 5 秒後" \
  "h45=左前 45°,h90=左側,hm45=右前 45°,hm90=右側" A25="$WORK/head_A25-HairFill" A26="$WORK/head_A26-HeadBack"
# 25. A27: step 23's per-vertex projected face target (facecolor.py --project) again, on the aligned A26 face. A25 left
#     it out because one held-out direction got worse while the face sat 3-11 px off the drawing; now both are better
#     or level. Leave-one-out against the single mean target (the A24 runs, here on A26).
FC=("$REF" "$WORK/a23_facemask.png" "$WORK/a26_HeadBack_a19.glb")
$PY $HERE/facecolor.py "${FC[@]}" "$WORK/Kurumi-A27-FaceProject.glb" --project --report "$WORK/a27_project.json"
$PY $HERE/facecolor.py "${FC[@]}" "$WORK/Kurumi-A27-Project-front.glb" --project --project-views front --views front \
  --report "$WORK/a27_project_front.json"
$PY $HERE/facecolor.py "${FC[@]}" "$WORK/Kurumi-A27-Project-side.glb" --project --project-views side,mside --views side \
  --report "$WORK/a27_project_side.json"
$PY $HERE/facecolor.py "${FC[@]}" "$WORK/Kurumi-A27-Mean-front.glb" --views front --report "$WORK/a27_mean_front.json"
$PY $HERE/facecolor.py "${FC[@]}" "$WORK/Kurumi-A27-Mean-side.glb" --views side --report "$WORK/a27_mean_side.json"
for M in A27-FaceProject A27-Project-front A27-Project-side A27-Mean-front A27-Mean-side; do
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/nohair_$M.glb" "A1 hair,A20 tail strands,Rounded scalp hair.001,Forelock 00"
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/notail_$M.glb" "A20 tail strands"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/mirror_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/nohair_$M.glb" "$WORK/mirror_nohair_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/notail_$M.glb" "$WORK/mirror_notail_$M" "$SB" $HERE/spring_mirror.json
  cp "$WORK/mirror_nohair_$M/mprofile.png" "$WORK/mirror_$M/mprofile_nohair.png"
  cp "$WORK/mirror_notail_$M/mprofile.png" "$WORK/mirror_$M/mprofile_notail.png"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/face_$M" "$SB" $HERE/spring_face.json
done
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a27.json" --align --hands --mirror "$WORK/a22_mirrormask.png" \
  --mirror-tails "$WORK/a23_tailmask.png" --face "$WORK/a23_facemask.png" A26="$WORK/mirror_A26-HeadBack" \
  A27="$WORK/mirror_A27-FaceProject" projfront="$WORK/mirror_A27-Project-front" projside="$WORK/mirror_A27-Project-side" \
  meanfront="$WORK/mirror_A27-Mean-front" meanside="$WORK/mirror_A27-Mean-side"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A27-Face.jpg" grid "臉色：單一平均色 vs 逐頂點投影" \
  "A26＝單一平均色；A27＝投影正面、側面、鏡射側面；下兩列＝留一" \
  "c0=正面,c60=左前 60°,c90=左側,cm60=右前 60°" A26="$WORK/face_A26-HeadBack" A27="$WORK/face_A27-FaceProject" \
  只投影正面="$WORK/face_A27-Project-front" 只投影側面="$WORK/face_A27-Project-side"
# 26. A28: the locks and ribbon tails that hang beside the face (locks.py; seeds in locks.json). The drawn side view's
#     front edge below the eye is a hair lock that hangs past the chin to the choker, and the front view frames the
#     face with two such locks per side and with two red ribbon tails per bow; the A1 hair stops at the chin and has
#     the ribbons only as baked colour. Per lock and view, the run of hair or red pixels is followed row by row from
#     a seed and fitted by low-order polynomials; the lock is a flat strip whose two projections have the tracked
#     widths, coloured from the drawing, on the head bone. Variants: per-row tracks (no polynomial), locks only,
#     ribbons only. evaluate.py now also reports dE over the union of the figures (deltaE_union*): the both-figure
#     dE counts new geometry only with its colour error, not the silhouette it fixes.
a28() {  # a28 NAME locks-options...
  local N=$1; shift
  $PY $HERE/locks.py "$REF" "$WORK/Kurumi-A27-FaceProject.glb" "$WORK/Kurumi-A28-$N.glb" --report "$WORK/a28_$N.json" "$@"
  local M=A28-$N
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/nohair_$M.glb" \
    "A1 hair,A20 tail strands,Rounded scalp hair.001,Forelock 00,A28 face locks"
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/notail_$M.glb" "A20 tail strands"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/mirror_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/nohair_$M.glb" "$WORK/mirror_nohair_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/notail_$M.glb" "$WORK/mirror_notail_$M" "$SB" $HERE/spring_mirror.json
  cp "$WORK/mirror_nohair_$M/mprofile.png" "$WORK/mirror_$M/mprofile_nohair.png"
  cp "$WORK/mirror_notail_$M/mprofile.png" "$WORK/mirror_$M/mprofile_notail.png"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/face_$M" "$SB" $HERE/spring_face.json
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/bust_$M" "$SB" $HERE/spring_bust.json
}
a28 Locks --debug "$WORK/Kurumi-A28-Tracks.jpg"
a28 PerRow --degree 0
a28 LocksOnly --only "side lock,front lock"
a28 RibbonsOnly --only "ribbon tail a,ribbon tail b"
node $HERE/springcheck.cjs "$WORK/Kurumi-A27-FaceProject.glb" "$WORK/bust_A27-FaceProject" "$SB" $HERE/spring_bust.json
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a28.json" --align --hands --mirror "$WORK/a22_mirrormask.png" \
  --mirror-tails "$WORK/a23_tailmask.png" --face "$WORK/a23_facemask.png" A27="$WORK/mirror_A27-FaceProject" \
  A28="$WORK/mirror_A28-Locks" perrow="$WORK/mirror_A28-PerRow" locksonly="$WORK/mirror_A28-LocksOnly" \
  ribbonsonly="$WORK/mirror_A28-RibbonsOnly"
zoom28() {  # zoom28 NAME VIEW TITLE SUBTITLE BOX
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A28-$1.jpg" zoom "臉旁垂下的髮束與緞帶：$3" "$4" $2 $5 \
    A27="$WORK/mirror_A27-FaceProject" A28="$WORK/mirror_A28-Locks"
}
zoom28 Side profilebody 左側 "左＝參考圖的側面；A27、A28＝左側對位後" 140,40,260,175
zoom28 RightSide mprofile 右側 "左＝參考圖的側面；A27、A28＝右側（yaw -90°）鏡射後對位" 140,40,260,175
zoom28 Front full 正面 "左＝參考圖；A27、A28＝正面對位後" 90,20,334,190
zoom28 Back rear 背面 "左＝參考圖；A27、A28＝背面對位後（髮束與緞帶不從背面取形狀）" 90,20,334,190
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A28-Bust.jpg" grid "臉旁的髮束與緞帶" \
  "SpringBones 跑 5 秒後　·　逐列＝不做多項式擬合" "b0=正面,b45=左前 45°,b90=左側,bm45=右前 45°" \
  A27="$WORK/bust_A27-FaceProject" A28="$WORK/bust_A28-Locks" 逐列="$WORK/bust_A28-PerRow"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A28-Face.jpg" grid "臉旁的髮束：近景" "SpringBones 跑 5 秒後" \
  "c0=正面,c60=左前 60°,c90=左側,cm60=右前 60°" A27="$WORK/face_A27-FaceProject" A28="$WORK/face_A28-Locks"
# 27. A29: the two red tails of the choker bow. In the A28 model they are paint on the chest (a red zigzag at 45
#     degrees). locks.py traces them like the A28 locks (choker.json; weights from the neck bone at the bow to the
#     chest bone at the tip). In the side view they are the front of the figure: the generator fused them, and hair,
#     into the upper chest, so the traced tails lie inside the body. tuck.py pushes the chest back to the drawn front
#     edge without the ribbon's pixels, and the body is baked again without the pixels that are separate meshes now
#     (locks.py --mask: the tails, the A28 locks, and the hand mask of step 16). Rest of the chain as steps 24-26.
#     Variants: the A28 locks' pixels kept in the bake; no tuck (the tails disappear in the chest). evaluate.py --box:
#     the union dE of the upper chest alone, which the whole-figure scores hardly see.
CH=(--spec $HERE/choker.json --name "A29 choker ribbon" --parent neck,chest)
$PY $HERE/locks.py "$REF" "$WORK/Kurumi-A28-Locks.glb" "$WORK/a29_trace.glb" "${CH[@]}" --mask "$WORK/a29_ribbonmask.png"
$PY $HERE/locks.py "$REF" "$WORK/Kurumi-A28-Locks.glb" "$WORK/a29_trace.glb" "${CH[@]}" --mask "$WORK/a29_mask_tails.png" \
  --mask-add "$WORK/a18_handmask.png"
$PY $HERE/locks.py "$REF" "$WORK/Kurumi-A27-FaceProject.glb" "$WORK/a29_trace.glb" --mask "$WORK/a29_mask.png" \
  --mask-add "$WORK/a29_mask_tails.png"
$PY $HERE/tuck.py "$REF" "$WORK/a18_fit.glb" "$WORK/a29_fit.glb" --exclude "$WORK/a29_ribbonmask.png" \
  --report "$WORK/a29_tuck.json"
a29() {  # a29 NAME FIT MASK
  local N=$1 FIT=$2 EX=(--exclude "$3" --mirror "$WORK/a22_mirrormask.png") P="$WORK/a29_$1"
  $PY $HERE/reproject.py "$REF" "$FIT" "$WORK/a18_v30.glb" "${P}_body.ply" "${M4[@]}" "${EX[@]}"
  $PY $HERE/bake.py "$REF" "$FIT" "${P}_body.ply" "${P}_body40k.glb" --cut 0.80 --faces 40000 "${M4[@]}" "${EX[@]}"
  $PY $HERE/hybrid.py "$WORK/a18_v30.glb" "${P}_body40k.glb" "${P}_pre.glb" --skin --hair "$WORK/a25_hair30k.glb" \
    --hair-replaces "$REP" --hair-clearance 0.002 --head-dz -0.009 --hair-clearance-deg 5
  $PY $HERE/headcolor.py "$REF" "${P}_pre.glb" "${P}_a8.glb" --parts hair "${M4[@]}" --mirror "$WORK/a23_tailmask.png"
  $PY $HERE/neck.py "$REF" "${P}_a8.glb" "${P}_a13.glb" "${M4[@]}" --mirror "$WORK/a22_mirrormask.png"
  $PY $HERE/springs.py "${P}_a13.glb" "${P}_a15.glb" --settle --clumps 7 --strands 16,8 --strand-ref "$REF" \
    --strand-reg "$WORK/a18_fit.glb" --strand-cache "$WORK/a20_strands.npz" --clamp-tex
  $PY $HERE/hands.py "${P}_a15.glb" "$WORK/a18_v30.glb" "${P}_a18.glb"
  $PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "${P}_a18.glb" "${P}_a19.glb"
  $PY $HERE/facecolor.py "$REF" "$WORK/a23_facemask.png" "${P}_a19.glb" "${P}_a27.glb" --project --report "${P}_face.json"
  $PY $HERE/locks.py "$REF" "${P}_a27.glb" "${P}_a28.glb"
  local M=A29-$N
  $PY $HERE/locks.py "$REF" "${P}_a28.glb" "$WORK/Kurumi-$M.glb" "${CH[@]}" --report "${P}.json"
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/nohair_$M.glb" \
    "A1 hair,A20 tail strands,Rounded scalp hair.001,Forelock 00,A28 face locks"
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/notail_$M.glb" "A20 tail strands"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/mirror_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/nohair_$M.glb" "$WORK/mirror_nohair_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/notail_$M.glb" "$WORK/mirror_notail_$M" "$SB" $HERE/spring_mirror.json
  cp "$WORK/mirror_nohair_$M/mprofile.png" "$WORK/mirror_$M/mprofile_nohair.png"
  cp "$WORK/mirror_notail_$M/mprofile.png" "$WORK/mirror_$M/mprofile_notail.png"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/chest_$M" "$SB" $HERE/spring_chest.json
}
a29 Choker "$WORK/a29_fit.glb" "$WORK/a29_mask.png"
a29 LocksInBake "$WORK/a29_fit.glb" "$WORK/a29_mask_tails.png"
a29 NoTuck "$WORK/a18_fit.glb" "$WORK/a29_mask.png"
node $HERE/springcheck.cjs "$WORK/Kurumi-A28-Locks.glb" "$WORK/chest_A28-Locks" "$SB" $HERE/spring_chest.json
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a29.json" --align --hands --mirror "$WORK/a22_mirrormask.png" \
  --mirror-tails "$WORK/a23_tailmask.png" --face "$WORK/a23_facemask.png" --box chest:full=176,136,248,160 \
  --box chest:profilebody=178,136,212,160 --box chest:mprofile=178,136,212,160 A28="$WORK/mirror_A28-Locks" \
  A29="$WORK/mirror_A29-Choker" locksinbake="$WORK/mirror_A29-LocksInBake" notuck="$WORK/mirror_A29-NoTuck"
zoom29() {  # zoom29 NAME VIEW TITLE SUBTITLE
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A29-$1.jpg" zoom "領結的緞帶尾：$3" "$4" $2 150,105,274,190 \
    A28="$WORK/mirror_A28-Locks" A29="$WORK/mirror_A29-Choker"
}
zoom29 Side profilebody 左側 "左＝參考圖的側面；A28、A29＝左側對位後"
zoom29 RightSide mprofile 右側 "左＝參考圖的側面；A28、A29＝右側（yaw -90°）鏡射後對位"
zoom29 Front full 正面 "左＝參考圖；A28、A29＝正面對位後"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A29-Chest.jpg" grid "領結緞帶與上胸：近景" \
  "SpringBones 跑 5 秒後　·　不後推＝同樣重烤、加上緞帶，但胸口不後推：緞帶埋在胸裡" \
  "k0=正面,k45=左前 45°,k90=左側,km45=右前 45°" A28="$WORK/chest_A28-Locks" A29="$WORK/chest_A29-Choker" \
  不後推="$WORK/chest_A29-NoTuck"
# 28. A30: the lump beside the face. The A1 hair is one shell: side hair, bonnet frill, bow and ribbon tails are fused,
#     and at 45 degrees that is a torn red and black patch over the v30 hair. (a) The hair is baked again without the
#     pixels of the separate meshes (redmask.py: from row 98, below the bow, everything red is one), with red and
#     backdrop-grey source colours refilled; the v30 hair rejects red and skin-shade pixels (the lump hid those).
#     (b) hairtrim.py pushes what is in front of the drawn frill back to it (the front view cannot see that), splits the
#     twin-tail roots off and moves them behind the bow, and cuts the fused bow, tails and collar scraps away. (c) bow.py
#     lofts the two bows from their side, front and back outlines (bow.json); the ribbon tails now start at the knot
#     (locks_a30.json). Body, face, hands: the A29 files. Variants: the bake alone (Recolour); cutting instead of pushing (Cut).
$PY $HERE/redmask.py "$REF" "$WORK/a30_ribbons.png" --rows 98,157
$PY $HERE/locks.py "$REF" "$WORK/Kurumi-A27-FaceProject.glb" "$WORK/a30_trace.glb" --only "side lock,front lock" \
  --mask "$WORK/a30_lockmask.png" --mask-add "$WORK/a23_facemask.png"
$PY $HERE/redmask.py "$REF" "$WORK/a30_mask.png" --rows 98,330 --add "$WORK/a30_lockmask.png"
P="$WORK/a30"
$PY $HERE/bake.py "$REF" "$D/fitc.glb" "$D/hair.glb" "${P}_hair30k.glb" --faces 30000 --name "A1 hair" "${M4[@]}" \
  --mirror "$WORK/a23_tailmask.png" --exclude "$WORK/a30_mask.png" --fallback-hair --fallback-red-below 0.888 --fallback-max-l 42
$PY $HERE/hybrid.py "$WORK/a18_v30.glb" "$WORK/a29_Choker_body40k.glb" "${P}_pre.glb" --skin --hair "${P}_hair30k.glb" \
  --hair-replaces "$REP" --hair-clearance 0.002 --head-dz -0.009 --hair-clearance-deg 5
$PY $HERE/headcolor.py "$REF" "${P}_pre.glb" "${P}_a8.glb" --parts hair "${M4[@]}" --mirror "$WORK/a23_tailmask.png" \
  --hair-max-a 14 --hair-max-b 10
$PY $HERE/neck.py "$REF" "${P}_a8.glb" "${P}_a13.glb" "${M4[@]}" --mirror "$WORK/a22_mirrormask.png"
$PY $HERE/springs.py "${P}_a13.glb" "${P}_a15.glb" --settle --clumps 7 --strands 16,8 --strand-ref "$REF" \
  --strand-reg "$WORK/a18_fit.glb" --strand-cache "$WORK/a20_strands.npz" --clamp-tex
$PY $HERE/hands.py "${P}_a15.glb" "$WORK/a18_v30.glb" "${P}_a18.glb"
$PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "${P}_a18.glb" "${P}_a19.glb"
$PY $HERE/facecolor.py "$REF" "$WORK/a23_facemask.png" "${P}_a19.glb" "${P}_a27.glb" --project --report "${P}_face.json"
cp "${P}_a27.glb" "${P}_Recolour_b.glb"
$PY $HERE/hairtrim.py "$REF" "${P}_a27.glb" "${P}_Bow_t.glb" --ribbons "$WORK/a30_ribbons.png" --bow $HERE/bow.json --report "${P}_trim.json"
$PY $HERE/hairtrim.py "$REF" "${P}_a27.glb" "${P}_Cut_t.glb" --ribbons "$WORK/a30_ribbons.png" --bow $HERE/bow.json --push-to 0
for N in Bow Cut; do $PY $HERE/bow.py "$REF" "${P}_${N}_t.glb" "${P}_${N}_b.glb"; done
a30() {  # a30 NAME LOCKS: locks, choker ribbon, renders for the scores and the boards
  local M=A30-$1
  $PY $HERE/locks.py "$REF" "${P}_$1_b.glb" "${P}_$1_l.glb" --spec $HERE/$2 > /dev/null
  $PY $HERE/locks.py "$REF" "${P}_$1_l.glb" "$WORK/Kurumi-$M.glb" "${CH[@]}" > /dev/null
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/nohair_$M.glb" \
    "A1 hair,A20 tail strands,Rounded scalp hair.001,Forelock 00,A28 face locks"
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$M.glb" "$WORK/notail_$M.glb" "A20 tail strands"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/mirror_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/nohair_$M.glb" "$WORK/mirror_nohair_$M" "$SB" $HERE/spring_mirror.json
  node $HERE/springcheck.cjs "$WORK/notail_$M.glb" "$WORK/mirror_notail_$M" "$SB" $HERE/spring_mirror.json
  cp "$WORK/mirror_nohair_$M/mprofile.png" "$WORK/mirror_$M/mprofile_nohair.png"
  cp "$WORK/mirror_notail_$M/mprofile.png" "$WORK/mirror_$M/mprofile_notail.png"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/bow_$M" "$SB" $HERE/spring_bow.json
}
a30 Bow locks_a30.json & J1=$!; a30 Cut locks_a30.json & J2=$!; a30 Recolour locks.json & J3=$!
wait $J1; wait $J2; wait $J3
node $HERE/springcheck.cjs "$WORK/Kurumi-A29-Choker.glb" "$WORK/bow_A29-Choker" "$SB" $HERE/spring_bow.json
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a30.json" --align --hands --mirror "$WORK/a22_mirrormask.png" \
  --mirror-tails "$WORK/a23_tailmask.png" --face "$WORK/a23_facemask.png" --box ear:full=140,48,284,132 \
  --box ear:profilebody=196,48,266,136 --box ear:mprofile=196,48,266,136 --box ear:rear=140,48,284,132 \
  A29="$WORK/mirror_A29-Choker" A30="$WORK/mirror_A30-Bow" cut="$WORK/mirror_A30-Cut" recolour="$WORK/mirror_A30-Recolour"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A30-Head.jpg" grid "臉旁的融合塊" \
  "SpringBones 跑 5 秒後　·　直接切＝融合塊切掉而不是推回帽簷" \
  "h0=正面,h45=左前 45°,h90=左側,hm45=右前 45°" A29="$WORK/bow_A29-Choker" A30="$WORK/bow_A30-Bow" 直接切="$WORK/bow_A30-Cut"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A30-Bow.jpg" grid "側面蝴蝶結：近景" "SpringBones 跑 5 秒後" \
  "q0=正面,q45=左前 45°,q90=左側,qm45=右前 45°" A29="$WORK/bow_A29-Choker" A30="$WORK/bow_A30-Bow"
zoom30() {  # zoom30 NAME VIEW TITLE SUBTITLE BOX
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A30-$1.jpg" zoom "頭飾、蝴蝶結與側髮：$3" "$4" $2 $5 \
    A29="$WORK/mirror_A29-Choker" A30="$WORK/mirror_A30-Bow"
}
zoom30 Side profilebody 左側 "左＝參考圖的側面；A29、A30＝左側對位後" 140,20,280,150
zoom30 Front full 正面 "左＝參考圖；A29、A30＝正面對位後" 110,10,314,150
zoom30 Back rear 背面 "左＝參考圖；A29、A30＝背面對位後" 110,10,314,150
# 29. A31: bare scalp at the back of the head while turning or starting to run. The A14 weights fade from the head to
#     the first tail bone over one whole bone length above the tail root (0.16), so the right tail's spring moves the
#     back of the head and the bonnet (down to 0.32 head weight); since A26 moved the v30 head 9 mm back, the scalp
#     under it shows (A14-A25 do not have it). springs.py
#     --root-rigid: rigid on the head down to the root, then a blend over half a bone. The steps after springs.py are
#     those of step 28. skincheck.py counts skin pixels at the back of the head in a turn / run-off scenario
#     (spring_turn.json); --max makes it a regression check. SB must be bundled from the current site/js/viewer.js.
P="$WORK/a31"
$PY $HERE/springs.py "$WORK/a30_a13.glb" "${P}_a15.glb" --settle --clumps 7 --strands 16,8 --strand-ref "$REF" \
  --strand-reg "$WORK/a18_fit.glb" --strand-cache "$WORK/a20_strands.npz" --clamp-tex --root-rigid
$PY $HERE/hands.py "${P}_a15.glb" "$WORK/a18_v30.glb" "${P}_a18.glb"
$PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "${P}_a18.glb" "${P}_a19.glb"
$PY $HERE/facecolor.py "$REF" "$WORK/a23_facemask.png" "${P}_a19.glb" "${P}_a27.glb" --project --report "${P}_face.json"
$PY $HERE/hairtrim.py "$REF" "${P}_a27.glb" "${P}_t.glb" --ribbons "$WORK/a30_ribbons.png" --bow $HERE/bow.json
$PY $HERE/bow.py "$REF" "${P}_t.glb" "${P}_b.glb"
$PY $HERE/locks.py "$REF" "${P}_b.glb" "${P}_l.glb" --spec $HERE/locks_a30.json > /dev/null
$PY $HERE/locks.py "$REF" "${P}_l.glb" "$WORK/Kurumi-A31-Rigid.glb" "${CH[@]}" > /dev/null
for M in A30-Bow A31-Rigid; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/turn_$M" "$SB" $HERE/spring_turn.json
done
$PY $HERE/skincheck.py A30="$WORK/turn_A30-Bow"
$PY $HERE/skincheck.py A31="$WORK/turn_A31-Rigid" --max 50
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A31-Turn.jpg" grid "轉身與起跑時的後腦" "Walk 動作＋彈簧骨" \
  "t0=走路,t2=轉身 0.2 秒,t3=反向轉身,t5=起跑 0.4 秒,t6=停下" A30="$WORK/turn_A30-Bow" A31="$WORK/turn_A31-Rigid"
# 30. A32: the shoulder straps. They are drawn as a narrow band with a standing lace ruffle; in A1 they are fused with the
#     shoulder: flat paint with torn edges, invisible from the side. (a) straps.py --mask: the drawn strap pixels (and
#     hair strands on the chest) stay out of the body bake, which paints skin there. The chain after the bake is that of
#     steps 28 and 29. (b) straps.py builds band and ruffle as their own closed mesh: both edges are 3-D curves from the
#     drawing (x from the front and back rows, z from the side view), and the body gives way below it. Variants: the old
#     paint kept (Paint); the strap laid on the A1 surface instead of the body giving way (OnBody).
$PY $HERE/straps.py "$REF" "$WORK/Kurumi-A31-Rigid.glb" --mask "$WORK/a32_mask.png" --mask-add "$WORK/a29_mask.png"
P="$WORK/a32"; EX=(--exclude "$WORK/a32_mask.png" --mirror "$WORK/a22_mirrormask.png")
$PY $HERE/reproject.py "$REF" "$WORK/a29_fit.glb" "$WORK/a18_v30.glb" "${P}_body.ply" "${M4[@]}" "${EX[@]}"
$PY $HERE/bake.py "$REF" "$WORK/a29_fit.glb" "${P}_body.ply" "${P}_body40k.glb" --cut 0.80 --faces 40000 "${M4[@]}" "${EX[@]}"
$PY $HERE/hybrid.py "$WORK/a18_v30.glb" "${P}_body40k.glb" "${P}_pre.glb" --skin --hair "$WORK/a30_hair30k.glb" \
  --hair-replaces "$REP" --hair-clearance 0.002 --head-dz -0.009 --hair-clearance-deg 5
$PY $HERE/headcolor.py "$REF" "${P}_pre.glb" "${P}_a8.glb" --parts hair "${M4[@]}" --mirror "$WORK/a23_tailmask.png" \
  --hair-max-a 14 --hair-max-b 10
$PY $HERE/neck.py "$REF" "${P}_a8.glb" "${P}_a13.glb" "${M4[@]}" --mirror "$WORK/a22_mirrormask.png"
$PY $HERE/springs.py "${P}_a13.glb" "${P}_a15.glb" --settle --clumps 7 --strands 16,8 --strand-ref "$REF" \
  --strand-reg "$WORK/a18_fit.glb" --strand-cache "$WORK/a20_strands.npz" --clamp-tex --root-rigid
$PY $HERE/hands.py "${P}_a15.glb" "$WORK/a18_v30.glb" "${P}_a18.glb"
$PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "${P}_a18.glb" "${P}_a19.glb"
$PY $HERE/facecolor.py "$REF" "$WORK/a23_facemask.png" "${P}_a19.glb" "${P}_a27.glb" --project --report "${P}_face.json"
$PY $HERE/hairtrim.py "$REF" "${P}_a27.glb" "${P}_t.glb" --ribbons "$WORK/a30_ribbons.png" --bow $HERE/bow.json
$PY $HERE/bow.py "$REF" "${P}_t.glb" "${P}_b.glb"
$PY $HERE/locks.py "$REF" "${P}_b.glb" "${P}_l.glb" --spec $HERE/locks_a30.json > /dev/null
$PY $HERE/locks.py "$REF" "${P}_l.glb" "${P}_c.glb" "${CH[@]}" > /dev/null
$PY $HERE/straps.py "$REF" "${P}_c.glb" "$WORK/Kurumi-A32-Straps.glb" --report "${P}_straps.json"
$PY $HERE/straps.py "$REF" "$WORK/Kurumi-A31-Rigid.glb" "$WORK/Kurumi-A32-Paint.glb"
$PY $HERE/straps.py "$REF" "${P}_c.glb" "$WORK/Kurumi-A32-OnBody.glb" --max-tuck 0
a32() {  # a32 MODEL: renders for the scores and the boards
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$1.glb" "$WORK/nohair_$1.glb" \
    "A1 hair,A46 back hair,A20 tail strands,A45 tails,Rounded scalp hair.001,Forelock 00,A47 front hair,A28 face locks,A30 bow,A59 side bows"
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$1.glb" "$WORK/notail_$1.glb" "A20 tail strands,A45 tails"
  local J=()  # four small browsers side by side
  node $HERE/springcheck.cjs "$WORK/Kurumi-$1.glb" "$WORK/mirror_$1" "$SB" $HERE/spring_mirror.json & J+=($!)
  node $HERE/springcheck.cjs "$WORK/nohair_$1.glb" "$WORK/mirror_nohair_$1" "$SB" $HERE/spring_mirror.json & J+=($!)
  node $HERE/springcheck.cjs "$WORK/notail_$1.glb" "$WORK/mirror_notail_$1" "$SB" $HERE/spring_mirror.json & J+=($!)
  node $HERE/springcheck.cjs "$WORK/nohair_$1.glb" "$WORK/straps_$1" "$SB" $HERE/spring_straps.json & J+=($!)
  for j in "${J[@]}"; do wait "$j"; done
  cp "$WORK/mirror_nohair_$1/mprofile.png" "$WORK/mirror_$1/mprofile_nohair.png"
  cp "$WORK/mirror_notail_$1/mprofile.png" "$WORK/mirror_$1/mprofile_notail.png"
}
a32 A31-Rigid & J1=$!; a32 A32-Straps & J2=$!; wait $J1; wait $J2
a32 A32-Paint & J1=$!; a32 A32-OnBody & J2=$!; wait $J1; wait $J2
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a32.json" --align --hands --mirror "$WORK/a22_mirrormask.png" \
  --mirror-tails "$WORK/a23_tailmask.png" --face "$WORK/a23_facemask.png" --box strap:full=170,128,254,164 \
  --box strap:rear=168,132,250,182 --box strap:profilebody=200,134,258,180 --box strap:mprofile=200,134,258,180 \
  A31="$WORK/mirror_A31-Rigid" A32="$WORK/mirror_A32-Straps" paint="$WORK/mirror_A32-Paint" onbody="$WORK/mirror_A32-OnBody"
node $HERE/springcheck.cjs "$WORK/Kurumi-A32-Straps.glb" "$WORK/turn_A32-Straps" "$SB" $HERE/spring_turn.json
$PY $HERE/skincheck.py A32="$WORK/turn_A32-Straps" --max 50
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A32-Straps.jpg" grid "肩帶的荷葉邊（頭髮隱藏）" \
  "SpringBones 跑 5 秒後　·　舊貼圖＝加了肩帶，但身體烘焙沒有排除肩帶像素　·　貼面＝肩帶疊在身體表面上，身體不讓開" \
  "s0=正面,s45=左前 45°,s90=左側,s135=左後 45°,s180=背面,sm45=右前 45°" A31="$WORK/straps_A31-Rigid" \
  A32="$WORK/straps_A32-Straps" 舊貼圖="$WORK/straps_A32-Paint" 貼面="$WORK/straps_A32-OnBody"
zoom32() {  # zoom32 NAME VIEW TITLE BOX
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A32-$1.jpg" zoom "肩帶：$3" "左＝參考圖；A31、A32＝對位後" $2 $4 \
    A31="$WORK/mirror_A31-Rigid" A32="$WORK/mirror_A32-Straps"
}
zoom32 Front full 正面 150,105,274,190; zoom32 Side profilebody 左側 160,105,284,190; zoom32 Back rear 背面 150,105,274,190
# 31. A33: neck and choker. neck.py (step 9) lofts from the v30 neck: 1.5 times as wide as drawn, 0.018 too far forward,
#     flared into the shoulders, with hair painted on its sides. (a) The choker's lower ruffle stays out of the body bake
#     too (collar.py --mask). (b) collar.py replaces loft and v30 neck by a skin column at the drawn place and builds the
#     choker (two ruffles, band) as a closed mesh; bow.py adds its bow (collar_bow.json), the ribbon tails start below
#     it (choker_a33.json). (c) The straps as in step 30, tucking three times (--passes: the body faces are large).
$PY $HERE/collar.py "$REF" "$WORK/Kurumi-A32-Straps.glb" --mask "$WORK/a33_mask.png" --mask-add "$WORK/a32_mask.png"
P="$WORK/a33"; EX=(--exclude "$WORK/a33_mask.png" --mirror "$WORK/a22_mirrormask.png")
$PY $HERE/reproject.py "$REF" "$WORK/a29_fit.glb" "$WORK/a18_v30.glb" "${P}_body.ply" "${M4[@]}" "${EX[@]}"
$PY $HERE/bake.py "$REF" "$WORK/a29_fit.glb" "${P}_body.ply" "${P}_body40k.glb" --cut 0.80 --faces 40000 "${M4[@]}" "${EX[@]}"
$PY $HERE/hybrid.py "$WORK/a18_v30.glb" "${P}_body40k.glb" "${P}_pre.glb" --skin --hair "$WORK/a30_hair30k.glb" \
  --hair-replaces "$REP" --hair-clearance 0.002 --head-dz -0.009 --hair-clearance-deg 5
$PY $HERE/headcolor.py "$REF" "${P}_pre.glb" "${P}_a8.glb" --parts hair "${M4[@]}" --mirror "$WORK/a23_tailmask.png" \
  --hair-max-a 14 --hair-max-b 10
$PY $HERE/neck.py "$REF" "${P}_a8.glb" "${P}_a13.glb" "${M4[@]}" --mirror "$WORK/a22_mirrormask.png"
$PY $HERE/springs.py "${P}_a13.glb" "${P}_a15.glb" --settle --clumps 7 --strands 16,8 --strand-ref "$REF" \
  --strand-reg "$WORK/a18_fit.glb" --strand-cache "$WORK/a20_strands.npz" --clamp-tex --root-rigid
$PY $HERE/hands.py "${P}_a15.glb" "$WORK/a18_v30.glb" "${P}_a18.glb"
$PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "${P}_a18.glb" "${P}_a19.glb"
$PY $HERE/facecolor.py "$REF" "$WORK/a23_facemask.png" "${P}_a19.glb" "${P}_a27.glb" --project --report "${P}_face.json"
$PY $HERE/hairtrim.py "$REF" "${P}_a27.glb" "${P}_t.glb" --ribbons "$WORK/a30_ribbons.png" --bow $HERE/bow.json
$PY $HERE/bow.py "$REF" "${P}_t.glb" "${P}_b.glb"
$PY $HERE/locks.py "$REF" "${P}_b.glb" "${P}_l.glb" --spec $HERE/locks_a30.json > /dev/null
$PY $HERE/locks.py "$REF" "${P}_l.glb" "${P}_c.glb" --spec $HERE/choker_a33.json --name "A29 choker ribbon" \
  --parent neck,chest > /dev/null
$PY $HERE/collar.py "$REF" "${P}_c.glb" "${P}_n.glb" --report "${P}_collar.json"
$PY $HERE/bow.py "$REF" "${P}_n.glb" "${P}_nb.glb" --spec $HERE/collar_bow.json --parent neck
$PY $HERE/straps.py "$REF" "${P}_nb.glb" "$WORK/Kurumi-A33-Choker.glb" --passes 3 --report "${P}_straps.json"
a32 A33-Choker & J1=$!
for M in A32-Straps A33-Choker; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$M.glb" "$WORK/upper_$M" "$SB" $HERE/spring_upper.json
done
wait $J1
for M in A32-Straps A33-Choker; do
  node $HERE/springcheck.cjs "$WORK/nohair_$M.glb" "$WORK/collar_$M" "$SB" $HERE/spring_collar.json
done
$PY $HERE/evaluate.py "$REF" "$WORK/eval_a33.json" --align --hands --mirror "$WORK/a22_mirrormask.png" \
  --mirror-tails "$WORK/a23_tailmask.png" --face "$WORK/a23_facemask.png" --box neck:full=184,110,242,146 \
  --box neck:rear=184,110,242,146 --box neck:profilebody=198,110,250,148 --box neck:mprofile=198,110,250,148 \
  --box strap:full=170,128,254,164 --box strap:rear=168,132,250,182 --box strap:profilebody=200,134,258,180 \
  --box strap:mprofile=200,134,258,180 A32="$WORK/mirror_A32-Straps" A33="$WORK/mirror_A33-Choker"
node $HERE/springcheck.cjs "$WORK/Kurumi-A33-Choker.glb" "$WORK/turn_A33-Choker" "$SB" $HERE/spring_turn.json
$PY $HERE/skincheck.py A33="$WORK/turn_A33-Choker" --max 50
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A33-Choker.jpg" grid "脖子與項圈（頭髮隱藏）" "SpringBones 跑 5 秒後" \
  "n0=正面,n45=左前 45°,n90=左側,n135=左後 45°,n180=背面,nm45=右前 45°" A32="$WORK/collar_A32-Straps" A33="$WORK/collar_A33-Choker"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A33-Upper.jpg" grid "上半身" "SpringBones 跑 5 秒後" \
  "u0=正面,u45=左前 45°,u90=左側,u135=左後 45°,u180=背面,um45=右前 45°" A32="$WORK/upper_A32-Straps" A33="$WORK/upper_A33-Choker"
zoom33() {  # zoom33 NAME VIEW TITLE BOX
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A33-$1.jpg" zoom "脖子與項圈：$3" "左＝參考圖；A32、A33＝對位後" $2 $4 \
    A32="$WORK/mirror_A32-Straps" A33="$WORK/mirror_A33-Choker"
}
zoom33 Front full 正面 150,85,274,170; zoom33 Side profilebody 左側 160,85,284,170; zoom33 Back rear 背面 150,85,274,170
# 32. A34: the lace along the top of the corset. The top of the bust is nearly level, so the front view smears 8 px of lace
#     over 20 px of depth and the side view adds the chest seen edge-on: grey-white patches. (a) The lace stays out of the
#     body bake (lace.py --mask); texels that lose their view take the nearest seen skin (bake.py --nearest-fill), because
#     the vertex-colour fallback runs along the large A1 triangles and leaves dark fingers. (b) lace.py builds the lace as
#     a closed ring from the drawn seam and scallops.
bodychain() {  # bodychain PREFIX MASK FIT [bake options]: body bake, head, tails, hands, face, bows, choker (steps 28-31)
  local P="$1" EX=(--exclude "$2" --mirror "$WORK/a22_mirrormask.png") FIT="$3"; shift 3
  $PY $HERE/reproject.py "$REF" "$FIT" "$WORK/a18_v30.glb" "${P}_body.ply" "${M4[@]}" "${EX[@]}"
  $PY $HERE/bake.py "$REF" "$FIT" "${P}_body.ply" "${P}_body40k.glb" --cut 0.80 --faces 40000 "${M4[@]}" "${EX[@]}" "$@"
  $PY $HERE/hybrid.py "$WORK/a18_v30.glb" "${P}_body40k.glb" "${P}_pre.glb" --skin --hair "$WORK/a30_hair30k.glb" \
    --hair-replaces "$REP" --hair-clearance 0.002 --head-dz -0.009 --hair-clearance-deg 5
  $PY $HERE/headcolor.py "$REF" "${P}_pre.glb" "${P}_a8.glb" --parts hair "${M4[@]}" --mirror "$WORK/a23_tailmask.png" \
    --hair-max-a 14 --hair-max-b 10
  $PY $HERE/neck.py "$REF" "${P}_a8.glb" "${P}_a13.glb" "${M4[@]}" --mirror "$WORK/a22_mirrormask.png"
  $PY $HERE/springs.py "${P}_a13.glb" "${P}_a15.glb" --settle --clumps 7 --strands 16,8 --strand-ref "$REF" \
    --strand-reg "$WORK/a18_fit.glb" --strand-cache "$WORK/a20_strands.npz" --clamp-tex --root-rigid
  $PY $HERE/hands.py "${P}_a15.glb" "$WORK/a18_v30.glb" "${P}_a18.glb"
  $PY $HERE/handcolor.py "$REF" "$WORK/a18_handmask.png" "${P}_a18.glb" "${P}_a19.glb"
  $PY $HERE/facecolor.py "$REF" "$WORK/a23_facemask.png" "${P}_a19.glb" "${P}_a27.glb" --project --report "${P}_face.json"
  $PY $HERE/hairtrim.py "$REF" "${P}_a27.glb" "${P}_t.glb" --ribbons "$WORK/a30_ribbons.png" --bow $HERE/bow.json
  $PY $HERE/bow.py "$REF" "${P}_t.glb" "${P}_b.glb"
  $PY $HERE/locks.py "$REF" "${P}_b.glb" "${P}_l.glb" --spec $HERE/locks_a30.json > /dev/null
  $PY $HERE/locks.py "$REF" "${P}_l.glb" "${P}_c.glb" --spec $HERE/choker_a33.json --name "A29 choker ribbon" \
    --parent neck,chest > /dev/null
  $PY $HERE/collar.py "$REF" "${P}_c.glb" "${P}_n.glb"
  $PY $HERE/bow.py "$REF" "${P}_n.glb" "${P}_nb.glb" --spec $HERE/collar_bow.json --parent neck
}
$PY $HERE/lace.py "$REF" "$WORK/a33_nb.glb" --mask "$WORK/a34_mask.png" --mask-add "$WORK/a33_mask.png"
bodychain "$WORK/a34" "$WORK/a34_mask.png" "$WORK/a29_fit.glb" --nearest-fill 0.715 0.80 0.066
$PY $HERE/lace.py "$REF" "$WORK/a34_nb.glb" "$WORK/a34_lace.glb" --report "$WORK/a34_lace.json"
$PY $HERE/straps.py "$REF" "$WORK/a34_lace.glb" "$WORK/Kurumi-A34-Lace.glb" --passes 3
a32 A34-Lace
views34() {  # views34 MODEL: bust and bodice, hair hidden
  node $HERE/springcheck.cjs "$WORK/nohair_$1.glb" "$WORK/lace_$1" "$SB" $HERE/spring_lace.json &
  node $HERE/springcheck.cjs "$WORK/nohair_$1.glb" "$WORK/bodice_$1" "$SB" $HERE/spring_bodice.json; wait $!
}
views34 A33-Choker; views34 A34-Lace
eval34() {  # eval34 OUT NAME=DIR ...: scores with boxes for lace, straps and neck
  local O="$1"; shift
  $PY $HERE/evaluate.py "$REF" "$O" --align --hands --mirror "$WORK/a22_mirrormask.png" \
    --mirror-tails "$WORK/a23_tailmask.png" --face "$WORK/a23_facemask.png" --box neck:full=184,110,242,146 \
    --box neck:rear=184,110,242,146 --box neck:profilebody=198,110,250,148 --box neck:mprofile=198,110,250,148 \
    --box strap:full=170,128,254,164 --box strap:rear=168,132,250,182 --box strap:profilebody=200,134,258,180 \
    --box strap:mprofile=200,134,258,180 --box lace:full=172,154,252,184 --box lace:rear=172,172,252,192 \
    --box lace:profilebody=168,152,216,192 --box lace:mprofile=168,152,216,192 "$@"
}
eval34 "$WORK/eval_a34.json" A33="$WORK/mirror_A33-Choker" A34="$WORK/mirror_A34-Lace"
node $HERE/springcheck.cjs "$WORK/Kurumi-A34-Lace.glb" "$WORK/turn_A34-Lace" "$SB" $HERE/spring_turn.json
$PY $HERE/skincheck.py A34="$WORK/turn_A34-Lace" --max 50
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A34-Lace.jpg" grid "胸前蕾絲（頭髮隱藏）" "SpringBones 跑 5 秒後" \
  "l0=正面,l45=左前 45°,l90=左側,lm45=右前 45°,lm90=右側,l180=背面" A33="$WORK/lace_A33-Choker" A34="$WORK/lace_A34-Lace"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A34-Bodice.jpg" grid "上身（頭髮隱藏）" "SpringBones 跑 5 秒後" \
  "b0=正面,b45=左前 45°,b90=左側,b135=左後 45°,b180=背面,bm45=右前 45°" A33="$WORK/bodice_A33-Choker" A34="$WORK/bodice_A34-Lace"
# 33. A35: the depth of the bust. The silhouette fit sees only outlines, so the generated bust stayed a box: stripes that
#     the front and the side view both show disagree by 7 px on average (up to 24). twoview.py moves the front of the torso
#     back to where both views put them and smooths the fused lace ridge away; then the chain of step 32 again. bake.py
#     --fill-blend: hardly any vertex colour on slopes. lace.py --turn: the front tables now hold up to column 904.
$PY $HERE/twoview.py "$REF" "$WORK/a29_fit.glb" "$WORK/a35_fit.glb" --report "$WORK/a35_depth.json" \
  --sections "$WORK/Kurumi-A35-Sections.png"
bodychain "$WORK/a35" "$WORK/a34_mask.png" "$WORK/a35_fit.glb" --nearest-fill 0.715 0.80 0.066 --fill-blend 0.002
$PY $HERE/lace.py "$REF" "$WORK/a35_nb.glb" "$WORK/a35_lace.glb" --hem 0.001 --turn 904 914 --overlap 0.002
$PY $HERE/straps.py "$REF" "$WORK/a35_lace.glb" "$WORK/Kurumi-A35-Bust.glb" --passes 3 --sink 6
a32 A35-Bust
views34 A35-Bust
eval34 "$WORK/eval_a35.json" A33="$WORK/mirror_A33-Choker" A34="$WORK/mirror_A34-Lace" A35="$WORK/mirror_A35-Bust"
node $HERE/springcheck.cjs "$WORK/Kurumi-A35-Bust.glb" "$WORK/turn_A35-Bust" "$SB" $HERE/spring_turn.json
$PY $HERE/skincheck.py A35="$WORK/turn_A35-Bust" --max 50
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A35-Lace.jpg" grid "胸前（頭髮隱藏）" "SpringBones 跑 5 秒後" \
  "l0=正面,l45=左前 45°,l90=左側,lm45=右前 45°,lm90=右側,l180=背面" A34="$WORK/lace_A34-Lace" A35="$WORK/lace_A35-Bust"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A35-Bodice.jpg" grid "上身（頭髮隱藏）" "SpringBones 跑 5 秒後" \
  "b0=正面,b45=左前 45°,b90=左側,b135=左後 45°,b180=背面,bm45=右前 45°" A34="$WORK/bodice_A34-Lace" A35="$WORK/bodice_A35-Bust"
# 34. A36: the sleeves. The generated mesh fuses ruffle, red band and bow of each upper arm into one torn lump. sleeve.py
#     --tube replaces that stretch of the arm by a plain loft, --mask keeps the pixels of the parts out of the bake, and the
#     last call adds two ruffles, a band and a bow with open loops per arm, each from its outlines in two views. bake.py:
#     --fill-box fills the arms too, --fill-line keeps skin above the band and cloth below it, --fill-cloth keeps skin off
#     the side of the bodice under the lace.
#     REFVIEWS_FEET: from here on the feet of the fitted mesh register the views, not those of each decimated body.
export REFVIEWS_FEET="$WORK/a35_fit.glb"
$PY $HERE/sleeve.py "$REF" "$WORK/a35_fit.glb" "$WORK/a36_fit.glb" --tube
$PY $HERE/sleeve.py "$REF" --mask "$WORK/a36_mask.png" --mask-add "$WORK/a34_mask.png"
bodychain "$WORK/a36" "$WORK/a36_mask.png" "$WORK/a36_fit.glb" --nearest-fill 0.715 0.80 0.066 --fill-blend 0.002 \
  --fill-box 0.664 0.76 0.066 0.16 --fill-line 0.0961 0.7189 0.61 -0.79 --fill-cloth 0.728 0.0605
$PY $HERE/lace.py "$REF" "$WORK/a36_nb.glb" "$WORK/a36_lace.glb" --hem 0.001 --turn 904 914 --overlap 0.002
$PY $HERE/straps.py "$REF" "$WORK/a36_lace.glb" "$WORK/a36_straps.glb" --passes 3 --sink 6
$PY $HERE/sleeve.py "$REF" "$WORK/a36_straps.glb" "$WORK/Kurumi-A36-Sleeves.glb" --report "$WORK/a36_sleeve.json"
a32 A36-Sleeves
for m in A35-Bust A36-Sleeves; do
  node $HERE/springcheck.cjs "$WORK/nohair_$m.glb" "$WORK/sleeve_$m" "$SB" $HERE/spring_sleeve.json
done
eval34 "$WORK/eval_a36.json" A34="$WORK/mirror_A34-Lace" A35="$WORK/mirror_A35-Bust" A36="$WORK/mirror_A36-Sleeves" \
  --box armL:full=256,170,311,223 --box armR:full=117,170,171,223 --box armL:rear=117,170,175,223 \
  --box armR:rear=256,170,311,223 --box armL:profilebody=198,170,244,223 --box armR:mprofile=198,170,244,223
node $HERE/springcheck.cjs "$WORK/Kurumi-A36-Sleeves.glb" "$WORK/turn_A36-Sleeves" "$SB" $HERE/spring_turn.json
$PY $HERE/skincheck.py A36="$WORK/turn_A36-Sleeves" --max 50
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A36-Sleeves.jpg" grid "上身與袖口（頭髮隱藏）" "SpringBones 跑 5 秒後" \
  "a0=正面,a45=左前 45°,a90=左側,a135=左後 45°,a180=背面,a225=右後 45°,a270=右側,a315=右前 45°" \
  A35="$WORK/sleeve_A35-Bust" A36="$WORK/sleeve_A36-Sleeves"
zoom36() {
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A36-$1.jpg" zoom "袖口：$3" "左＝參考圖；A35、A36＝對位後" $2 $4 \
    A35="$WORK/mirror_A35-Bust" A36="$WORK/mirror_A36-Sleeves"
}
zoom36 Side profilebody 左側 160,160,284,245; zoom36 Front full 正面左臂 220,160,344,245; zoom36 Back rear 背面 84,160,208,245
# 35. A37: spring bones for the locks beside the face and the ribbon tails (hair bows, choker, sleeve bows), which were
#     rigid. dangle.py hangs 14 chains on the head, chest and upper arms (dangle.json); only weights and joints change, and
#     the settled shape is the modelled one, so the scores of A36 stand. danglecheck.py measures swing and how deep the
#     parts dip into the body in a walk / run / halt / turn / wave script at game scale. $SB must hold the current
#     site/js/viewer.js (step 14 copies it).
$PY $HERE/dangle.py "$WORK/Kurumi-A36-Sleeves.glb" "$WORK/Kurumi-A37-Ribbons.glb" --report "$WORK/a37_dangle.json"
for m in A36-Sleeves A37-Ribbons; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/dangle_$m" "$SB" $HERE/spring_dangle.json &
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/ribbons_$m" "$SB" $HERE/spring_ribbons.json; wait $!
done
$PY $HERE/danglecheck.py "$WORK/Kurumi-A37-Ribbons.glb" A36="$WORK/dangle_A36-Sleeves" A37="$WORK/dangle_A37-Ribbons" \
  --ref "$WORK/dangle_A36-Sleeves" --report "$WORK/dangle_a37.json"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A37-Ribbons.jpg" grid "髮束與緞帶的彈簧骨" \
  "遊戲的 SpringBones，角色高 1.66 m；走 1.4 m/s、跑 5.2 m/s、轉身 600°/s" \
  "walk=走路,run=跑步,runq=跑步 40°,turn=急轉,walkarm=走路：左袖,runarm=跑步：右袖,wave1=揮手 0.4 秒,wave2=揮手 0.75 秒" \
  A36="$WORK/ribbons_A36-Sleeves" A37="$WORK/ribbons_A37-Ribbons"
node $HERE/springcheck.cjs "$WORK/Kurumi-A37-Ribbons.glb" "$WORK/turn_A37-Ribbons" "$SB" $HERE/spring_turn.json
$PY $HERE/skincheck.py A37="$WORK/turn_A37-Ribbons" --max 50
# 36. A38: the lower sleeves. Below the elbow the generated arm bulges out of the drawn outline (the side view prints the
#     red bow of the waist on it), the cuff is torn and slivers of the generated wrist show. cuff.py --tube lofts the sleeve
#     down to the wrist from its outline in the front and the side view (on top of A36's tube) and drops the generated hand,
#     --mask adds the lacing and the cuff to the pixels kept out of the bake, and the last call adds the wrist band, the
#     dark and the red ruffle, eight cords per arm that lie on the sleeve, and the wrist inside the cuff.
$PY $HERE/cuff.py "$REF" "$WORK/a36_fit.glb" "$WORK/a38_fit.glb" --tube
$PY $HERE/cuff.py "$REF" --mask "$WORK/a38_mask.png" --mask-add "$WORK/a36_mask.png"
bodychain "$WORK/a38" "$WORK/a38_mask.png" "$WORK/a38_fit.glb" --nearest-fill 0.715 0.80 0.066 --fill-blend 0.002 \
  --fill-box 0.664 0.76 0.066 0.16 --fill-line 0.0961 0.7189 0.61 -0.79 --fill-cloth 0.728 0.0605
$PY $HERE/lace.py "$REF" "$WORK/a38_nb.glb" "$WORK/a38_lace.glb" --hem 0.001 --turn 904 914 --overlap 0.002
$PY $HERE/straps.py "$REF" "$WORK/a38_lace.glb" "$WORK/a38_straps.glb" --passes 3 --sink 6
$PY $HERE/sleeve.py "$REF" "$WORK/a38_straps.glb" "$WORK/a38_sleeve.glb"
$PY $HERE/cuff.py "$REF" "$WORK/a38_sleeve.glb" "$WORK/a38_cuff.glb" --report "$WORK/a38_cuff.json"
$PY $HERE/dangle.py "$WORK/a38_cuff.glb" "$WORK/Kurumi-A38-Cuffs.glb"
a32 A37-Ribbons; a32 A38-Cuffs
eval34 "$WORK/eval_a38.json" A36="$WORK/mirror_A36-Sleeves" A37="$WORK/mirror_A37-Ribbons" A38="$WORK/mirror_A38-Cuffs" \
  --box foreL:full=285,209,362,306 --box foreR:full=62,209,139,306 --box foreL:rear=68,209,143,306 \
  --box foreR:rear=281,209,356,306 --box foreL:profilebody=190,209,256,306 --box foreR:mprofile=190,209,256,306
for m in A37-Ribbons A38-Cuffs; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/cuff_$m" "$SB" $HERE/spring_cuff.json &
done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A38-Cuffs.glb" "$WORK/dangle_A38-Cuffs" "$SB" $HERE/spring_dangle.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A38-Cuffs.glb" "$WORK/turn_A38-Cuffs" "$SB" $HERE/spring_turn.json; wait
$PY $HERE/danglecheck.py "$WORK/Kurumi-A38-Cuffs.glb" A38="$WORK/dangle_A38-Cuffs" --ref "$WORK/dangle_A36-Sleeves"
$PY $HERE/skincheck.py A38="$WORK/turn_A38-Cuffs" --max 50
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A38-Cuffs.jpg" grid "前臂、綁帶與袖口" "SpringBones 跑 5 秒後" \
  "L0=左臂正面,L45=左臂 45°,L90=左側,L135=左後 45°,L180=左臂背面,R0=右臂正面,R-90=右側,R-135=右後 45°" \
  A37="$WORK/cuff_A37-Ribbons" A38="$WORK/cuff_A38-Cuffs"
zoom38() {
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A38-$1.jpg" zoom "前臂：$3" "左＝參考圖；A37、A38＝對位後" $2 $4 \
    A37="$WORK/mirror_A37-Ribbons" A38="$WORK/mirror_A38-Cuffs"
}
zoom38 Side profilebody 左側 160,190,284,306; zoom38 Front full 正面左臂 250,190,374,306; zoom38 Back rear 背面左臂 50,190,174,306

# 37. A39: waist and skirt. The generated skirt is one torn sheet: the projected picture hides that from the front, the side
#     and the back, but from 45 degrees it is a heap of shards. skirt.py removes it from the finished GLB (no new bake) and
#     builds eight ring tiers, the two bows and the thighs from skirt.json. Hems that differ in colour are traced in the
#     three views, each tier gets its own strip of texture from the reference, seams run where two views agree best.
$PY $HERE/skirt.py "$REF" "$WORK/Kurumi-A38-Cuffs.glb" "$WORK/Kurumi-A39-Skirt.glb" --report "$WORK/a39_skirt.json"
a32 A39-Skirt
eval34 "$WORK/eval_a39.json" A37="$WORK/mirror_A37-Ribbons" A38="$WORK/mirror_A38-Cuffs" A39="$WORK/mirror_A39-Skirt" \
  --box skirt:full=90,217,334,394 --box skirt:rear=90,217,334,394 --box skirt:profilebody=112,217,326,394 \
  --box skirt:mprofile=112,217,326,394 --box waist:full=140,217,284,268 --box waist:rear=140,217,284,268 \
  --box waist:profilebody=140,217,276,268 --box waist:mprofile=140,217,276,268
for m in A38-Cuffs A39-Skirt; do
  node $HERE/springcheck.cjs "$WORK/nohair_$m.glb" "$WORK/skirt_$m" "$SB" $HERE/spring_skirt.json &
done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A39-Skirt.glb" "$WORK/dangle_A39-Skirt" "$SB" $HERE/spring_dangle.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A39-Skirt.glb" "$WORK/turn_A39-Skirt" "$SB" $HERE/spring_turn.json; wait
$PY $HERE/danglecheck.py "$WORK/Kurumi-A39-Skirt.glb" A39="$WORK/dangle_A39-Skirt" --ref "$WORK/dangle_A36-Sleeves"
$PY $HERE/skincheck.py A39="$WORK/turn_A39-Skirt" --max 50
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A39-Skirt.jpg" grid "腰與裙子" "隱藏頭髮，SpringBones 跑 5 秒後" \
  "a0=正面,a45=45°,a90=左側,a135=左後 45°,a180=背面,a225=右後 45°,a270=右側,a315=右前 45°" \
  A38="$WORK/skirt_A38-Cuffs" A39="$WORK/skirt_A39-Skirt"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A39-Walk.jpg" grid "走路時的裙子" "隱藏頭髮，Walk 每隔 0.25 秒" \
  "w1=正面,w2=45°,w3=左側,w4=背面,w5=正面,w6=右前 45°,w7=右側,w8=左後 45°" \
  A38="$WORK/skirt_A38-Cuffs" A39="$WORK/skirt_A39-Skirt"
zoom39() {
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A39-$1.jpg" zoom "裙子：$3" "左＝參考圖；A38、A39＝對位後" $2 $4 \
    A38="$WORK/mirror_A38-Cuffs" A39="$WORK/mirror_A39-Skirt"
}
zoom39 Side profilebody 左側 100,205,340,405; zoom39 Front full 正面 82,205,342,405; zoom39 Back rear 背面 82,205,342,405

# 38. A40: the legs from the hem to the boots. No drawing shows the inner side of a leg, so the lace ended half way round;
#     the bows beside the stocking tops were shards; the thighs carried weights of the hips and folded at the stocking top
#     when walking. legs.py replaces A39's thighs and the old legs above the boots by ring tiers (the side view colours the
#     inner side too), ribbons for the garter straps and the bows, and weights thigh -> shin with the change at the knee.
$PY $HERE/legs.py "$REF" "$WORK/Kurumi-A39-Skirt.glb" "$WORK/Kurumi-A40-Legs.glb" --report "$WORK/a40_legs.json"
a32 A40-Legs
eval34 "$WORK/eval_a40.json" A38="$WORK/mirror_A38-Cuffs" A39="$WORK/mirror_A39-Skirt" A40="$WORK/mirror_A40-Legs" \
  --box legs:full=140,392,284,520 --box legs:rear=140,392,284,520 --box legs:profilebody=170,392,270,520 \
  --box legs:mprofile=170,392,270,520 --box tops:full=140,392,284,440 --box tops:rear=140,392,284,440 \
  --box tops:profilebody=170,392,270,440 --box tops:mprofile=170,392,270,440 &
E=$!
for m in A39-Skirt A40-Legs; do
  node $HERE/springcheck.cjs "$WORK/nohair_$m.glb" "$WORK/legs_$m" "$SB" $HERE/spring_legs.json &
done; wait $E; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A40-Legs.glb" "$WORK/dangle_A40-Legs" "$SB" $HERE/spring_dangle.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A40-Legs.glb" "$WORK/turn_A40-Legs" "$SB" $HERE/spring_turn.json; wait
$PY $HERE/danglecheck.py "$WORK/Kurumi-A40-Legs.glb" A40="$WORK/dangle_A40-Legs" --ref "$WORK/dangle_A36-Sleeves"
$PY $HERE/skincheck.py A40="$WORK/turn_A40-Legs" --max 50
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A40-Legs.jpg" grid "襪口、吊襪帶與蝴蝶結" "隱藏頭髮，SpringBones 跑 5 秒後" \
  "a0=正面,a45=45°,a90=左側,a135=左後 45°,a180=背面,a225=右後 45°,a270=右側,a315=右前 45°" \
  A39="$WORK/legs_A39-Skirt" A40="$WORK/legs_A40-Legs"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A40-Walk.jpg" grid "走路時的腿" "隱藏頭髮，Walk 每隔 0.25 秒" \
  "w1=正面,w2=45°,w3=左側,w4=背面,w5=正面,w6=右前 45°,w7=右側,w8=左後 45°" \
  A39="$WORK/legs_A39-Skirt" A40="$WORK/legs_A40-Legs"
zoom40() {
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A40-$1.jpg" zoom "腿：$3" "左＝參考圖；A39、A40＝對位後" $2 $4 \
    A39="$WORK/mirror_A39-Skirt" A40="$WORK/mirror_A40-Legs"
}
zoom40 Side profilebody 左側 140,380,300,525; zoom40 Front full 正面 132,380,292,525; zoom40 Back rear 背面 132,380,292,525

# 39. A41: the boots. Their inner side was a grey smear, the bows shards, the ruffle cut flat. legs.py again, with boots.json:
#     upper, sole, heel and ruffle as ring tiers, the bow as ribbons on the upper; the old body ends above the boots.
#     --camera scores with the known camera instead of the outline of the figure (see evaluate.py).
$PY $HERE/legs.py "$REF" "$WORK/Kurumi-A40-Legs.glb" "$WORK/Kurumi-A41-Boots.glb" --spec $HERE/boots.json --report "$WORK/a41_boots.json"
a32 A41-Boots
eval34 "$WORK/eval_a41.json" A38="$WORK/mirror_A38-Cuffs" A39="$WORK/mirror_A39-Skirt" A40="$WORK/mirror_A40-Legs" \
  A41="$WORK/mirror_A41-Boots" --camera --box legs:full=140,392,284,520 --box legs:rear=140,392,284,520 \
  --box legs:profilebody=170,392,270,520 --box legs:mprofile=170,392,270,520 --box boots:full=140,505,284,664 \
  --box boots:rear=140,505,284,664 --box boots:profilebody=150,505,275,664 --box boots:mprofile=150,505,275,664 &
E=$!
for m in A40-Legs A41-Boots; do
  node $HERE/springcheck.cjs "$WORK/nohair_$m.glb" "$WORK/boots_$m" "$SB" $HERE/spring_boots.json &
done; wait $E; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A41-Boots.glb" "$WORK/dangle_A41-Boots" "$SB" $HERE/spring_dangle.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A41-Boots.glb" "$WORK/turn_A41-Boots" "$SB" $HERE/spring_turn.json; wait
$PY $HERE/danglecheck.py "$WORK/Kurumi-A41-Boots.glb" A41="$WORK/dangle_A41-Boots" --ref "$WORK/dangle_A36-Sleeves"
$PY $HERE/skincheck.py A41="$WORK/turn_A41-Boots" --max 50
grid41() {
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A41-$1.jpg" grid "$2" "$3" "$4" A40="$WORK/boots_A40-Legs" A41="$WORK/boots_A41-Boots"
}
T="隱藏頭髮，SpringBones 跑 5 秒後"
grid41 Boots "靴口、蝴蝶結與鞋帶" "$T" "a0=正面,a45=45°,a90=左側,a135=左後 45°,a180=背面,a225=右後 45°,a270=右側,a315=右前 45°"
grid41 Feet "鞋面、厚底與鞋跟" "$T" "b0=正面,b45=45°,b90=左側,b135=左後 45°,b180=背面,b225=右後 45°,b270=右側,b315=右前 45°"
grid41 Walk "走路時的靴子" "隱藏頭髮，Walk 每隔 0.25 秒" \
  "w1=正面,w2=45°,w3=左側,w4=背面,w5=正面,w6=右前 45°,w7=右側,w8=左後 45°"
zoom41() {
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A41-$1.jpg" zoom "靴子：$3" "左＝參考圖；A40、A41＝對位後" $2 $4 \
    A40="$WORK/mirror_A40-Legs" A41="$WORK/mirror_A41-Boots"
}
zoom41 Side profilebody 左側 140,505,300,665; zoom41 Front full 正面 132,505,292,665; zoom41 Back rear 背面 132,505,292,665
# 40. A42: spring bones for the skirt, which was one rigid piece on the hips: legs came right through it in a run or a jump.
#     dangle.py --spec dangle_skirt.json hangs 16 chains of two bones round the hips (viewer.js preset `robe`), with a
#     capsule in each thigh (cap_in_) that pushes them outward. springs.js now also has the game's Run and Jump.
#     swingcheck.py counts the leg vertices outside the skirt at 20 moments; the settled shape is that of A41.
$PY $HERE/dangle.py "$WORK/Kurumi-A41-Boots.glb" "$WORK/Kurumi-A42-Swing.glb" --spec $HERE/dangle_skirt.json --report "$WORK/a42_dangle.json"
for m in A41-Boots A42-Swing; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/swing_$m" "$SB" $HERE/spring_swing.json &
done; wait
a32 A42-Swing
$PY $HERE/swingcheck.py A41="$WORK/Kurumi-A41-Boots.glb=$WORK/swing_A41-Boots" A42="$WORK/Kurumi-A42-Swing.glb=$WORK/swing_A42-Swing" \
  --report "$WORK/swing_a42.json" &
eval34 "$WORK/eval_a42.json" A38="$WORK/mirror_A38-Cuffs" A41="$WORK/mirror_A41-Boots" A42="$WORK/mirror_A42-Swing" --camera; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A42-Swing.glb" "$WORK/dangle_A42-Swing" "$SB" $HERE/spring_dangle.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A42-Swing.glb" "$WORK/turn_A42-Swing" "$SB" $HERE/spring_turn.json; wait
$PY $HERE/danglecheck.py "$WORK/Kurumi-A42-Swing.glb" A42="$WORK/dangle_A42-Swing" --ref "$WORK/dangle_A36-Sleeves"
$PY $HERE/skincheck.py A42="$WORK/turn_A42-Swing" --max 50
grid42() {
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A42-$1.jpg" grid "$2" "$3" "$4" A41="$WORK/swing_A41-Boots" A42="$WORK/swing_A42-Swing"
}
T="遊戲的 SpringBones 與跑、跳動作，角色高 1.66 m"
grid42 Run "走路、跑步、急轉時的裙子" "$T；走 1.4 m/s、跑 5.2 m/s、轉身 600°/s" \
  "walk_q=走路,walk_s=走路 側面,walk_b=走路 背面,run_q=跑步,run_s=跑步 側面,run_b=跑步 背面,turn_q=急轉,turn_b=急轉 背面"
grid42 Jump "跳躍時的裙子" "$T" "top_q=上升,fall_q=下降,land_q=著地,crouch_q=蹲下緩衝"
# 41. A43: what is under the skirt. In a jump (A42) the flat lid of A39 stayed behind as a black slab. petticoat.py puts dark
#     shorts, a steep lid that follows the hem, and a dark inside of two tiers in its place, before the spring bones of step 40.
$PY $HERE/petticoat.py "$WORK/Kurumi-A41-Boots.glb" "$WORK/a43_petticoat.glb"
$PY $HERE/dangle.py "$WORK/a43_petticoat.glb" "$WORK/Kurumi-A43-Petticoat.glb" --spec $HERE/dangle_petticoat.json --report "$WORK/a43_dangle.json"
a32 A43-Petticoat
for m in A42-Swing A43-Petticoat; do
  node $HERE/springcheck.cjs "$WORK/nohair_$m.glb" "$WORK/under_$m" "$SB" $HERE/spring_under.json &
done
node $HERE/springcheck.cjs "$WORK/Kurumi-A43-Petticoat.glb" "$WORK/swing_A43-Petticoat" "$SB" $HERE/spring_swing.json; wait
$PY $HERE/swingcheck.py A43="$WORK/Kurumi-A43-Petticoat.glb=$WORK/swing_A43-Petticoat" --report "$WORK/swing_a43.json" &
eval34 "$WORK/eval_a43.json" A38="$WORK/mirror_A38-Cuffs" A42="$WORK/mirror_A42-Swing" A43="$WORK/mirror_A43-Petticoat" --camera; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A43-Petticoat.glb" "$WORK/dangle_A43-Petticoat" "$SB" $HERE/spring_dangle.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A43-Petticoat.glb" "$WORK/turn_A43-Petticoat" "$SB" $HERE/spring_turn.json; wait
$PY $HERE/danglecheck.py "$WORK/Kurumi-A43-Petticoat.glb" A43="$WORK/dangle_A43-Petticoat" --ref "$WORK/dangle_A36-Sleeves"
$PY $HERE/skincheck.py A43="$WORK/turn_A43-Petticoat" --max 50
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A43-Under.jpg" grid "跳躍與跑步時的裙底" \
  "隱藏頭髮，遊戲的 SpringBones 與跑、跳動作，角色高 1.66 m" \
  "idle=站立,run=跑步,runb=跑步 背面,top=上升,fall=下降,fall90=下降 側面,fall180=下降 背面,land=著地" \
  A42="$WORK/under_A42-Swing" A43="$WORK/under_A43-Petticoat"
# 42. A44: the headdress. In the generated hair it is one lumpy sheet that only reads from straight ahead. headdress.py builds
#     the front ruffle, the laced band and the rear ruffle between lines that are read off the three views, and takes the
#     flat top of the generated back of the head down to a dome. springs.js can look down from above ("up").
$PY $HERE/headdress.py "$REF" "$WORK/Kurumi-A43-Petticoat.glb" "$WORK/Kurumi-A44-Headdress.glb"
a32 A44-Headdress
for m in A43-Petticoat A44-Headdress; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/head_$m" "$SB" $HERE/spring_headdress.json &
done; wait
HB=(--box head:full=158,12,258,68 --box head:rear=162,12,256,68 --box head:profilebody=180,12,256,68 --box head:mprofile=180,12,256,68)
eval34 "$WORK/eval_a44.json" "${HB[@]}" A38="$WORK/mirror_A38-Cuffs" A43="$WORK/mirror_A43-Petticoat" A44="$WORK/mirror_A44-Headdress" --camera
node $HERE/springcheck.cjs "$WORK/Kurumi-A44-Headdress.glb" "$WORK/dangle_A44-Headdress" "$SB" $HERE/spring_dangle.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A44-Headdress.glb" "$WORK/turn_A44-Headdress" "$SB" $HERE/spring_turn.json; wait
$PY $HERE/danglecheck.py "$WORK/Kurumi-A44-Headdress.glb" A44="$WORK/dangle_A44-Headdress" --ref "$WORK/dangle_A36-Sleeves"
$PY $HERE/skincheck.py A44="$WORK/turn_A44-Headdress" --max 50
grid44() {
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A44-$1.jpg" grid "$2" "A43＝生成的頭飾；A44＝三條布帶" "$3" \
    A43="$WORK/head_A43-Petticoat" A44="$WORK/head_A44-Headdress"
}
grid44 Front "頭飾：正面與側面" "h0=正面,h45=左前 45°,h315=右前 45°,h90=左側,up20=從上方"
grid44 Back "頭飾：背面" "h135=左後 45°,h180=背面,h225=右後 45°,up160=背面 從上方"
# 43. A45: the twin tails, from the tie to the tips. tails.py makes 22 clumps from lines traced in the front and the side view
#     (tails.json) in place of the strands of A20 and of what the generated hair had left at the roots, with new weights
#     on the spring bones of A14. The right bow moves 4.5 px in, to the end of the headdress.
#     tails.json is already fitted; to do it again (2 minutes): tails.py "$REF" in.glb - --fit fitted.json
$PY $HERE/tails.py "$REF" "$WORK/Kurumi-A44-Headdress.glb" "$WORK/Kurumi-A45-Tails.glb"
a32 A45-Tails
for m in A44-Headdress A45-Tails; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/tails_$m" "$SB" $HERE/spring_tails.json &
done; wait
TB=(--box tailR:full=40,20,165,310 --box tailR:rear=258,20,378,310 --box tails:profilebody=252,20,350,310
  --box tails:mprofile=252,20,350,310 --box tailL:full=254,45,300,165 --box tailL:rear=124,45,170,165)
eval34 "$WORK/eval_a45.json" "${TB[@]}" A38="$WORK/mirror_A38-Cuffs" A44="$WORK/mirror_A44-Headdress" A45="$WORK/mirror_A45-Tails" --camera
node $HERE/springcheck.cjs "$WORK/Kurumi-A45-Tails.glb" "$WORK/dangle_A45-Tails" "$SB" $HERE/spring_dangle.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A45-Tails.glb" "$WORK/turn_A45-Tails" "$SB" $HERE/spring_turn.json; wait
$PY $HERE/danglecheck.py "$WORK/Kurumi-A45-Tails.glb" A45="$WORK/dangle_A45-Tails" --ref "$WORK/dangle_A36-Sleeves"
$PY $HERE/skincheck.py A45="$WORK/turn_A45-Tails" --max 50
grid45() {
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A45-$1.jpg" grid "$2" "$3" "$4" \
    A44="$WORK/tails_A44-Headdress" A45="$WORK/tails_A45-Tails"
}
grid45 Still "雙馬尾" "A44＝擬合剪影的髮束加生成的根部；A45＝從髮圈到尾端逐束描線" \
  "s0=正面,s45=左前 45°,s90=左側,s135=左後 45°,s180=背面,s225=右後 45°,s315=右前 45°"
grid45 Motion "雙馬尾的動作" "遊戲的 SpringBones 與跑、跳動作，角色高 1.66 m" \
  "walk=走路,run_s=跑步 側面,run_f=跑步 斜前,halt=急停,turn=急轉,fall=下降"
# 44. A46: the hair on the back of the head as one smooth sheet (backhair.py) in place of the last piece of the generated
#     hair; the scalp that it covers goes, and below the hairline there is skin.
$PY $HERE/backhair.py "$REF" "$WORK/Kurumi-A45-Tails.glb" "$WORK/Kurumi-A46-Back.glb"
a32 A46-Back
eval34 "$WORK/eval_a46.json" A38="$WORK/mirror_A38-Cuffs" A45="$WORK/mirror_A45-Tails" A46="$WORK/mirror_A46-Back" --camera \
  --box head:rear=150,14,270,125 --box headR:profilebody=220,14,300,125
for m in A45-Tails A46-Back; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/back_$m" "$SB" $HERE/spring_back.json &
done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A46-Back.glb" "$WORK/dangle_A46-Back" "$SB" $HERE/spring_dangle.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A46-Back.glb" "$WORK/turn_A46-Back" "$SB" $HERE/spring_turn.json; wait
$PY $HERE/danglecheck.py "$WORK/Kurumi-A46-Back.glb" A46="$WORK/dangle_A46-Back" --ref "$WORK/dangle_A36-Sleeves"
# the skin below the hairline is meant to show now: only down to row 500 of the shots
$PY $HERE/skincheck.py A46="$WORK/turn_A46-Back" --max 50 --box 0,0,640,500
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A46-Back.jpg" grid "後腦" "A45＝生成網格剩下的部分；A46＝一整片平順的曲面" \
  "b110=左後 20°,b145=左後 55°,b180=背面,b215=右後 55°,b250=右後 20°,up=後上方,low=後下方" \
  A45="$WORK/back_A45-Tails" A46="$WORK/back_A46-Back"
# 45. A47: the hair in front and beside the face as traced clumps (bangs.py; bangs.json) in place of the strands of the v30
#     head and the A28 locks. The head in the drawn side view is turned by about 20 degrees: the far lock seems to hang in
#     front of the mouth. So the scores of the true side view get worse; headturn.py compares at other angles.
$PY $HERE/bangs.py "$REF" "$WORK/Kurumi-A46-Back.glb" "$WORK/Kurumi-A47-Bangs.glb"
a32 A47-Bangs
eval34 "$WORK/eval_a47.json" A38="$WORK/mirror_A38-Cuffs" A46="$WORK/mirror_A46-Back" A47="$WORK/mirror_A47-Bangs" --camera \
  --box hair:full=150,40,274,150
for m in A46-Back A47-Bangs; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/headturn_$m" "$SB" $HERE/spring_headturn.json &
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/bangs_$m" "$SB" $HERE/spring_bangs.json &
done; wait
$PY $HERE/headturn.py "$REF" A46="$WORK/headturn_A46-Back" A47="$WORK/headturn_A47-Bangs" --out "$WORK/a47_headturn.json" \
  --board "$WORK/Kurumi-A47-SideAngle.jpg"
$PY $HERE/bangs.py "$REF" "$WORK/Kurumi-A46-Back.glb" "$WORK/Kurumi-A47-Rigid.glb" --rigid
for m in A47-Bangs A47-Rigid; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/dangle_$m" "$SB" $HERE/spring_dangle.json "A47 front hair" &
done
node $HERE/springcheck.cjs "$WORK/Kurumi-A47-Bangs.glb" "$WORK/turn_A47-Bangs" "$SB" $HERE/spring_turn.json; wait
$PY $HERE/danglecheck.py "$WORK/Kurumi-A47-Bangs.glb" A47="$WORK/dangle_A47-Bangs" --ref "$WORK/dangle_A47-Rigid" --inside
$PY $HERE/skincheck.py A47="$WORK/turn_A47-Bangs" --max 50 --box 0,0,640,500
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A47-Bangs.jpg" grid "前髮與臉旁的髮束" "A46＝v30 的前髮與 A28 的髮束；A47＝照參考圖描的髮束" \
  "f0=正面,f45=左前 45°,f70=左前 70°（參考圖側面的角度）,f90=左側,f315=右前 45°,run=跑步,turn=轉身" \
  A46="$WORK/bangs_A46-Back" A47="$WORK/bangs_A47-Bangs"

# 46. A48: the features of the face as drawn (features.py; features.json): eye outlines, lashes, lids with their blink, brows,
#     the closed smile, chin, iris pictures and skin. Five clumps of step 45 are a little too wide over the eyes: bangs_a48.json.
$PY $HERE/bangs.py "$REF" "$WORK/Kurumi-A46-Back.glb" "$WORK/a48_bangs.glb" --changes $HERE/bangs_a48.json
$PY $HERE/features.py "$REF" "$WORK/a48_bangs.glb" "$WORK/Kurumi-A48-Face.glb" --paint "$WORK/a48_paint"
a32 A48-Face
eval34 "$WORK/eval_a48.json" A38="$WORK/mirror_A38-Cuffs" A47="$WORK/mirror_A47-Bangs" A48="$WORK/mirror_A48-Face" --camera \
  --box hair:full=150,40,274,150 --box features:full=184,65,240,104
for m in A47-Bangs A48-Face; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/face48_$m" "$SB" $HERE/spring_face48.json &
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/headturn_$m" "$SB" $HERE/spring_headturn.json &
done; wait
$PY $HERE/headturn.py "$REF" A47="$WORK/headturn_A47-Bangs" A48="$WORK/headturn_A48-Face" --out "$WORK/a48_headturn.json"
node $HERE/springcheck.cjs "$WORK/Kurumi-A48-Face.glb" "$WORK/turn_A48-Face" "$SB" $HERE/spring_turn.json
$PY $HERE/skincheck.py A48="$WORK/turn_A48-Face" --max 50 --box 0,0,640,500
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A48-Face.jpg" grid "五官" "A47＝v30 的五官；A48＝照參考圖描的眼、眉、嘴與膚色" \
  "f0=正面,half=半眨眼,shut=閉眼,f45=左前 45°,f70=左前 70°,f315=右前 45°,bust=半身" \
  A47="$WORK/face48_A47-Bangs" A48="$WORK/face48_A48-Face"

# 47. A49: the side view is compared with the head turned as in the drawing (headpose.py adds clips that hold the pose), and
#     what the earlier steps placed by that view as if it were square goes to its true depth (headside.py): twin tails, hair
#     bows with their ribbons, headdress, back of the head. The chains of the twin tails get a new rest pose (chains.py).
turned() {  # turned MODEL: renders with the head turned by 20 degrees at the sides -> $WORK/turned_MODEL
  $PY $HERE/headpose.py "$WORK/Kurumi-$1.glb" "$WORK/turned_$1.glb"
  mkdir -p "$WORK/turned_$1"
  cp "$WORK/mirror_$1/"*.png "$WORK/turned_$1/"
  node $HERE/springcheck.cjs "$WORK/turned_$1.glb" "$WORK/turned_$1" "$SB" $HERE/spring_turned.json
}
$PY $HERE/headside.py "$REF" "$WORK/Kurumi-A48-Face.glb" "$WORK/Kurumi-A49-Sides.glb"
a32 A49-Sides
turned A48-Face & J1=$!; turned A49-Sides & J2=$!; wait $J1; wait $J2
for t in mirror turned; do  # the old side view and the one with the turned head
  eval34 "$WORK/eval_a49_$t.json" A38="$WORK/mirror_A38-Cuffs" A48="$WORK/${t}_A48-Face" A49="$WORK/${t}_A49-Sides" --camera \
    --box hat:full=130,0,294,80 --box hat:profilebody=120,0,300,80 --box hat:mprofile=120,0,300,80 --box hat:rear=130,0,294,80 &
done; wait
for m in A48-Face A49-Sides; do
  node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/sides_$m" "$SB" $HERE/spring_sideboard.json &
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/dangle_$m" "$SB" $HERE/spring_dangle.json "A47 front hair,A45 tails" &
done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A49-Sides.glb" "$WORK/turn_A49-Sides" "$SB" $HERE/spring_turn.json &
for m in A48-Face A49-Sides; do $PY $HERE/danglecheck.py "$WORK/Kurumi-$m.glb" ${m%%-*}="$WORK/dangle_$m" --inside & done; wait
$PY $HERE/skincheck.py A49="$WORK/turn_A49-Sides" --max 50 --box 0,0,640,500
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A49-Sides.jpg" grid "頭部兩側的深度" \
  "A48＝把參考圖側面當成正側面；A49＝換算 20° 的轉頭　·　前兩欄的頭和參考圖一樣轉 20°" \
  "turned=左側（轉頭）,turnedr=右側（轉頭）,f45=左前 45°,f135=左後 45°,f180=背面,f225=右後 45°,run=跑步" \
  A48="$WORK/sides_A48-Face" A49="$WORK/sides_A49-Sides"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A49-Reference.jpg" zoom "和參考圖側面比較（頭轉 20°）" "左＝參考圖；A48、A49＝右側，左右反轉" \
  mprofile 100,0,424,330 A48="$WORK/turned_A48-Face" A49="$WORK/turned_A49-Sides"

# 48. A50: the headdress of step 41 again (headband.py; headband.json): the edges of both ruffles as curves through the drawn
#     folds, cloth hanging over between them, a black lace, the laced band; the picture is painted instead of projected.
$PY $HERE/headband.py "$REF" "$WORK/Kurumi-A49-Sides.glb" "$WORK/Kurumi-A50-Headdress.glb"
a32 A50-Headdress
turned A50-Headdress
eval34 "$WORK/eval_a50.json" A38="$WORK/mirror_A38-Cuffs" A49="$WORK/turned_A49-Sides" A50="$WORK/turned_A50-Headdress" --camera \
  --box hat:full=130,0,294,80 --box hat:profilebody=120,0,300,80 --box hat:mprofile=120,0,300,80 --box hat:rear=130,0,294,80
for m in A49-Sides A50-Headdress; do
  node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/headband_$m" "$SB" $HERE/spring_headband.json &
done
node $HERE/springcheck.cjs "$WORK/Kurumi-A50-Headdress.glb" "$WORK/turn_A50-Headdress" "$SB" $HERE/spring_turn.json; wait
$PY $HERE/skincheck.py A50="$WORK/turn_A50-Headdress" --max 50 --box 0,0,640,500
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A50-Headdress.jpg" grid "頭飾" "A49＝平面長條貼參考圖；A50＝逐褶描線的布料，貼圖重畫" \
  "front=正面,side=左側（轉頭）,q45=左前 45°,q315=右前 45°,q135=左後 45°,back=背面,top=斜上方" \
  A49="$WORK/headband_A49-Sides" A50="$WORK/headband_A50-Headdress"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A50-Reference.jpg" $HERE/spring_headband.json "頭飾和參考圖比較" \
  "同一個取景範圍" front=front,side=side,mside=side:flip,back=back A50="$WORK/headband_A50-Headdress"

# 49. A51: the tiers of the skirt again (skirtfolds.py; skirtfolds.json), as the headdress in step 48: closed hems through the
#     drawn folds, painted cloth and lace, each tier kept inside the one over it. What swings out hangs higher (A39 had it the
#     other way round). The corset, the bows and the petticoat of A43 stay; springs as before, thicker capsules in the thighs.
$PY $HERE/skirtfolds.py "$REF" "$WORK/Kurumi-A50-Headdress.glb" "$WORK/Kurumi-A51-Skirt.glb"
a32 A51-Skirt
turned A51-Skirt &
for m in A50-Headdress A51-Skirt; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/skirt_$m" "$SB" $HERE/spring_skirtfolds.json &
done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A50-Headdress.glb" "$WORK/swing_A50-Headdress" "$SB" $HERE/spring_swing.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A51-Skirt.glb" "$WORK/swing_A51-Skirt" "$SB" $HERE/spring_swing.json "A51 skirt tiers" &
node $HERE/springcheck.cjs "$WORK/Kurumi-A51-Skirt.glb" "$WORK/turn_A51-Skirt" "$SB" $HERE/spring_turn.json; wait
eval34 "$WORK/eval_a51.json" A38="$WORK/mirror_A38-Cuffs" A50="$WORK/turned_A50-Headdress" A51="$WORK/turned_A51-Skirt" --camera \
  --box skirt:full=90,210,334,390 --box skirt:profilebody=90,210,334,390 --box skirt:mprofile=90,210,334,390 --box skirt:rear=90,210,334,390
$PY $HERE/swingcheck.py A50="$WORK/Kurumi-A50-Headdress.glb=$WORK/swing_A50-Headdress" A51="$WORK/Kurumi-A51-Skirt.glb=$WORK/swing_A51-Skirt" \
  --report "$WORK/swing_a51.json"
$PY $HERE/skincheck.py A51="$WORK/turn_A51-Skirt" --max 50 --box 0,0,640,500
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A51-Skirt.jpg" grid "裙子" "A50＝平滑的環貼參考圖；A51＝逐褶描線的布料，貼圖重畫" \
  "q45=左前 45°,q315=右前 45°,q135=左後 45°,mside=右側,high=斜上方,low=斜下方" \
  A50="$WORK/skirt_A50-Headdress" A51="$WORK/skirt_A51-Skirt"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A51-Swing.jpg" grid "走路、跑步、跳躍時的裙子" "遊戲的 SpringBones 與跑、跳動作，角色高 1.66 m" \
  "walk_q=走路,run_q=跑步,run_s=跑步 側面,run_b=跑步 背面,turn_b=急轉 背面,top_q=上升,fall_q=下降,crouch_q=蹲下緩衝" \
  A50="$WORK/swing_A50-Headdress" A51="$WORK/swing_A51-Skirt"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A51-Reference.jpg" $HERE/spring_skirtfolds.json "裙子和參考圖比較" "同一個取景範圍" \
  front=front,side=side,mside=side:flip,back=back A50="$WORK/skirt_A50-Headdress" A51="$WORK/skirt_A51-Skirt"

# 50. A52: the waist bows as cloth (bows.py; bows.json): nets of points read from two views; loops that go round, tails that
#     fold over, pleated trim, painted light and shade. They replace the cut-out pictures of A39; weights from those.
$PY $HERE/bows.py "$REF" "$WORK/Kurumi-A51-Skirt.glb" "$WORK/Kurumi-A52-Bows.glb"
a32 A52-Bows
turned A52-Bows &
for m in A51-Skirt A52-Bows; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/bow_$m" "$SB" $HERE/spring_bows.json &
done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A52-Bows.glb" "$WORK/swing_A52-Bows" "$SB" $HERE/spring_swing.json "A51 skirt tiers,A52 bows" &
node $HERE/springcheck.cjs "$WORK/Kurumi-A52-Bows.glb" "$WORK/turn_A52-Bows" "$SB" $HERE/spring_turn.json; wait
eval34 "$WORK/eval_a52.json" A38="$WORK/mirror_A38-Cuffs" A51="$WORK/turned_A51-Skirt" A52="$WORK/turned_A52-Bows" --camera \
  --box bows:full=140,222,284,312 --box bows:profilebody=140,222,284,312 --box bows:mprofile=140,222,284,312 --box bows:rear=140,222,284,312
$PY $HERE/swingcheck.py A51="$WORK/Kurumi-A51-Skirt.glb=$WORK/swing_A51-Skirt" A52="$WORK/Kurumi-A52-Bows.glb=$WORK/swing_A52-Bows" \
  --report "$WORK/swing_a52.json"
$PY $HERE/skincheck.py A52="$WORK/turn_A52-Bows" --max 50 --box 0,0,640,500
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A52-Bows.jpg" grid "腰部的蝴蝶結" "A51＝剪下來的參考圖；A52＝控制網布片，圈有前後兩片，貼圖重畫" \
  "q45=左前 45°,q315=右前 45°,low=前方斜下,q135=左後 45°,q225=右後 45°,bhigh=後方斜上" \
  A51="$WORK/bow_A51-Skirt" A52="$WORK/bow_A52-Bows"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A52-Swing.jpg" grid "走路、跑步、跳躍時的蝴蝶結" "遊戲的 SpringBones 與跑、跳動作，角色高 1.66 m" \
  "walk_q=走路,run_q=跑步,run_s=跑步 側面,run_b=跑步 背面,turn_b=急轉 背面,top_q=上升,fall_q=下降,crouch_q=蹲下緩衝" \
  A51="$WORK/swing_A51-Skirt" A52="$WORK/swing_A52-Bows"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A52-Reference.jpg" $HERE/spring_bows.json "腰部的蝴蝶結和參考圖比較" "同一個取景範圍" \
  front=front,side=side,mside=side:flip,back=back A51="$WORK/bow_A51-Skirt" A52="$WORK/bow_A52-Bows"
# 51. A53: the corset (corset.py; corset.json): one ring from the neckline to the waist instead of the projected body above
#     row 272 and a ring of A39 below it: panels, seams and piping as drawn lines on the surface, lacing and bow as cords, the
#     neckline lace (A34) redone on it. Before that armpit.py parts arm and trunk, which the generated body has as one.
$PY $HERE/armpit.py "$REF" "$WORK/Kurumi-A52-Bows.glb" "$WORK/a53_armpit.glb"
$PY $HERE/corset.py "$REF" "$WORK/a53_armpit.glb" "$WORK/Kurumi-A53-Corset.glb"
a32 A53-Corset
turned A53-Corset &
for m in A52-Bows A53-Corset; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/corset_$m" "$SB" $HERE/spring_corset.json &
done; wait
for m in A52-Bows A53-Corset; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/corsetmove_$m" "$SB" $HERE/spring_corsetmove.json &
done
node $HERE/springcheck.cjs "$WORK/Kurumi-A53-Corset.glb" "$WORK/turn_A53-Corset" "$SB" $HERE/spring_turn.json; wait
eval34 "$WORK/eval_a53.json" A38="$WORK/mirror_A38-Cuffs" A52="$WORK/turned_A52-Bows" A53="$WORK/turned_A53-Corset" --camera \
  --box corset:full=147,150,277,236 --box corset:profilebody=147,150,277,236 --box corset:mprofile=147,150,277,236 --box corset:rear=147,150,277,236
$PY $HERE/skincheck.py A53="$WORK/turn_A53-Corset" --max 50 --box 0,0,640,500
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A53-Corset.jpg" grid "馬甲" "A52＝投影貼圖；A53＝一整圈曲面，分片線從圖面讀出，綁繩與蕾絲是立體的" \
  "q45=左前 45°,q315=右前 45°,pit=腋下,q135=左後 45°,q225=右後 45°,bhigh=後方斜上" \
  A52="$WORK/corset_A52-Bows" A53="$WORK/corset_A53-Corset"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A53-Motion.jpg" grid "跑步與舉手時的馬甲" "遊戲的 SpringBones 與動作" \
  "run_f=跑步,run_b=跑步 背面,wave_f=舉手,wave_b=舉手 背面,wave_s=舉手 側面" \
  A52="$WORK/corsetmove_A52-Bows" A53="$WORK/corsetmove_A53-Corset"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A53-Reference.jpg" $HERE/spring_corset.json "馬甲和參考圖比較" "同一個取景範圍" \
  front=front,side=side,mside=side:flip,back=back A52="$WORK/corset_A52-Bows" A53="$WORK/corset_A53-Corset"

# 52. A54: the sleeves (armsleeve.py; armsleeve.json): tube with a laced slit, four ruffles, band, bow, as one mesh instead of
#     the four of A36 and A38 and the arm of the body below them. Before that armweights.py solves the weights of the shoulders.
$PY $HERE/armweights.py "$REF" "$WORK/Kurumi-A53-Corset.glb" "$WORK/a54_weights.glb"
$PY $HERE/armsleeve.py "$REF" "$WORK/a54_weights.glb" "$WORK/Kurumi-A54-Sleeves.glb"
a32 A54-Sleeves
turned A54-Sleeves &
for m in A53-Corset A54-Sleeves; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/arm_$m" "$SB" $HERE/spring_arm.json &
done; wait
for m in A53-Corset A54-Sleeves; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/armmove_$m" "$SB" $HERE/spring_armmove.json &
done
node $HERE/springcheck.cjs "$WORK/Kurumi-A54-Sleeves.glb" "$WORK/turn_A54-Sleeves" "$SB" $HERE/spring_turn.json; wait
eval34 "$WORK/eval_a54.json" A38="$WORK/mirror_A38-Cuffs" A53="$WORK/turned_A53-Corset" A54="$WORK/turned_A54-Sleeves" --camera \
  --box sleeve:full=256,164,356,295 --box sleeve:profilebody=204,164,263,300 --box sleeve:mprofile=161,164,220,300 --box sleeve:rear=68,164,168,295
$PY $HERE/skincheck.py A54="$WORK/turn_A54-Sleeves" --max 50 --box 0,0,640,500
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A54-Sleeves.jpg" grid "袖子" "A53＝投影貼圖；A54＝整條袖子重做，布的明暗取自參考圖" \
  "q45=左前 45°,q315=右前 45°,q135=左後 45°,q225=右後 45°,high=斜上,bhigh=後方斜上" \
  A53="$WORK/arm_A53-Corset" A54="$WORK/arm_A54-Sleeves"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A54-Motion.jpg" grid "動作中的袖子" "遊戲的 SpringBones 與動作" \
  "run1=跑步,run2=跑步 0.18 秒後,run2b=背面,wave_f=舉手,wave_b=舉手 背面,jump=跳躍" \
  A53="$WORK/armmove_A53-Corset" A54="$WORK/armmove_A54-Sleeves"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A54-Reference.jpg" $HERE/spring_arm.json "袖子和參考圖比較" "同一個取景範圍" \
  front=front,side=side,mside=side:flip,back=back A53="$WORK/arm_A53-Corset" A54="$WORK/arm_A54-Sleeves"

# 53. A55: skin of neck, shoulders, chest, back and upper arms as one smooth surface (bust.py; bust.json) instead of the rest
#     of the generated body and the old neck, then choker and shoulder straps (yoke.py; yoke.json) instead of the projected
#     meshes of A29, A32 and A33. Starts from the body before the corset: the corset is made again because the red piping of
#     its back now fades out under the arm, the sleeves because they sit on it. bust.py solves the weights of the shoulders
#     itself, so armweights.py is not needed.
$PY $HERE/corset.py "$REF" "$WORK/a53_armpit.glb" "$WORK/a55_corset.glb" --piping 78,28
$PY $HERE/armsleeve.py "$REF" "$WORK/a55_corset.glb" "$WORK/a55_sleeves.glb"
$PY $HERE/bust.py "$REF" "$WORK/a53_armpit.glb" "$WORK/a55_sleeves.glb" "$WORK/a55_skin.glb"
$PY $HERE/yoke.py "$REF" "$WORK/a55_skin.glb" "$WORK/Kurumi-A55-Yoke.glb"
a32 A55-Yoke
turned A55-Yoke &
for m in A54-Sleeves A55-Yoke; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/yoke_$m" "$SB" $HERE/spring_yoke.json &
done; wait
for m in A54-Sleeves A55-Yoke; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/yokemove_$m" "$SB" $HERE/spring_yokemove.json &
done
node $HERE/springcheck.cjs "$WORK/Kurumi-A55-Yoke.glb" "$WORK/turn_A55-Yoke" "$SB" $HERE/spring_turn.json; wait
eval34 "$WORK/eval_a55.json" A38="$WORK/mirror_A38-Cuffs" A54="$WORK/turned_A54-Sleeves" A55="$WORK/turned_A55-Yoke" --camera \
  --box yoke:full=152,114,272,202 --box yoke:profilebody=174,120,250,212 --box yoke:mprofile=174,120,250,212 --box yoke:rear=152,114,272,212
$PY $HERE/skincheck.py A55="$WORK/turn_A55-Yoke" --max 50 --box 0,0,640,500
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A55-Yoke.jpg" grid "項圈、肩帶與肩膀" "A54＝投影貼圖與生成的皮膚；A55＝皮膚重做成一整片，項圈與肩帶重畫" \
  "q45=左前 45°,q315=右前 45°,q135=左後 45°,q225=右後 45°,high=斜上,bhigh=後方斜上" \
  A54="$WORK/yoke_A54-Sleeves" A55="$WORK/yoke_A55-Yoke"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A55-Motion.jpg" grid "動作中的肩膀" "遊戲的 SpringBones 與動作" \
  "run1=跑步,run2=跑步 0.18 秒後,run2b=背面,wave_f=舉手,wave_b=舉手 背面,jump=跳躍" \
  A54="$WORK/yokemove_A54-Sleeves" A55="$WORK/yokemove_A55-Yoke"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A55-Reference.jpg" $HERE/spring_yoke.json "項圈、肩帶與肩膀和參考圖比較" "同一個取景範圍" \
  front=front,side=side,mside=side:flip,back=back A54="$WORK/yoke_A54-Sleeves" A55="$WORK/yoke_A55-Yoke"

# 54. A56: the game version, tried in a copy of the game (the repo's site/ and assets/game/ are only read). Needs THREE_DIR
#     (three@0.170.0) and PACK_DIR (node_modules of tools/pack/pack_game.mjs). gamebuild.py adds the game's clips and pistol,
#     one atlas, colours that survive the tone curve; gamepack.sh thins it and packs it with the game's packer.
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/gamebuild.py "$WORK/Kurumi-A55-Yoke.glb" "$HERE/game_v21.glb" "$WORK/a56_full.glb"
  bash $HERE/gamepack.sh "$WORK/a56_full.glb" "$WORK/a56"        # game.glb = Kurumi-A56-Game.glb
  T=$WORK/a56/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a56_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for s in game_moves game_ref; do
    node $HERE/gameshot.mjs "$T" "$WORK/${s}_new" $HERE/$s.json & node $HERE/gameshot.mjs "$REPO" "$WORK/${s}_old" $HERE/$s.json & wait
  done
  node $HERE/gameshot.mjs "$T" "$WORK/game_moves_lod" $HERE/game_moves.json kurumi lod
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A56-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線；現役＝Muse v21" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" \
    現役="$WORK/game_moves_old" A56玩家="$WORK/game_moves_new" A56對手="$WORK/game_moves_lod"
  $PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A56-Reference.jpg" $HERE/game_ref.json "遊戲畫面和參考圖比較" "同一個取景範圍" \
    front=front,back=back,face=front,bust=front,skirt=back 現役="$WORK/game_ref_old" A56="$WORK/game_ref_new"
fi

# 55. A57: the skirt once more (skirtfolds.py --spec skirthem.json): the drawn hem followed point by point instead of two turns
#     per fold, wider waves in the frills of the waist, upright frills behind the belt, lace with holes like petals.
#     skinwash.py takes the streaks out of the thighs. Then the game version as in step 54.
$PY $HERE/skirtfolds.py "$REF" "$WORK/Kurumi-A55-Yoke.glb" "$WORK/a57_skirt.glb" --spec $HERE/skirthem.json
$PY $HERE/skinwash.py "$WORK/a57_skirt.glb" "$WORK/Kurumi-A57-Skirt.glb"
a32 A57-Skirt
turned A57-Skirt &
for m in A55-Yoke A57-Skirt; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/skirt_$m" "$SB" $HERE/spring_skirtfolds.json &
done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A55-Yoke.glb" "$WORK/swing_A55-Yoke" "$SB" $HERE/spring_swing.json "A51 skirt tiers,A52 bows" &
node $HERE/springcheck.cjs "$WORK/Kurumi-A57-Skirt.glb" "$WORK/swing_A57-Skirt" "$SB" $HERE/spring_swing.json "A57 skirt tiers,A52 bows" &
node $HERE/springcheck.cjs "$WORK/Kurumi-A57-Skirt.glb" "$WORK/turn_A57-Skirt" "$SB" $HERE/spring_turn.json; wait
eval34 "$WORK/eval_a57.json" A38="$WORK/mirror_A38-Cuffs" A55="$WORK/turned_A55-Yoke" A57="$WORK/turned_A57-Skirt" --camera \
  --box skirt:full=90,210,334,390 --box skirt:profilebody=90,210,334,390 --box skirt:mprofile=90,210,334,390 --box skirt:rear=90,210,334,390
$PY $HERE/swingcheck.py A55="$WORK/Kurumi-A55-Yoke.glb=$WORK/swing_A55-Yoke" A57="$WORK/Kurumi-A57-Skirt.glb=$WORK/swing_A57-Skirt" \
  --report "$WORK/swing_a57.json"
$PY $HERE/skincheck.py A57="$WORK/turn_A57-Skirt" --max 50 --box 0,0,640,500
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A57-Skirt.jpg" grid "裙子" "A55＝每褶兩個轉折點；A57＝照參考圖的下襬逐點描線" \
  "q45=左前 45°,q315=右前 45°,q135=左後 45°,mside=右側,high=斜上方,low=斜下方" \
  A55="$WORK/skirt_A55-Yoke" A57="$WORK/skirt_A57-Skirt"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A57-Swing.jpg" grid "走路、跑步、跳躍時的裙子" "遊戲的 SpringBones 與跑、跳動作，角色高 1.66 m" \
  "walk_q=走路,run_q=跑步,run_s=跑步 側面,run_b=跑步 背面,turn_b=急轉 背面,top_q=上升,fall_q=下降,crouch_q=蹲下緩衝" \
  A55="$WORK/swing_A55-Yoke" A57="$WORK/swing_A57-Skirt"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A57-Reference.jpg" $HERE/spring_skirtfolds.json "裙子和參考圖比較" "同一個取景範圍" \
  front=front,side=side,mside=side:flip,back=back A55="$WORK/skirt_A55-Yoke" A57="$WORK/skirt_A57-Skirt"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/gamebuild.py "$WORK/Kurumi-A57-Skirt.glb" "$HERE/game_v21.glb" "$WORK/a57_full.glb"
  bash $HERE/gamepack.sh "$WORK/a57_full.glb" "$WORK/a57"        # game.glb = Kurumi-A57-Game.glb
  T=$WORK/a57/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a57_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  node $HERE/gameshot.mjs "$T" "$WORK/game_moves_a57" $HERE/game_moves.json
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A57-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線；現役＝Muse v21" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" \
    現役="$WORK/game_moves_old" A56="$WORK/game_moves_new" A57="$WORK/game_moves_a57"
fi

# 56. A58: springs for the ribbon tails on stockings and boots (dangle_legbows.json), and the back of the head painted on its
#     surface (backpaint.py) instead of the projected back view. Then the game version as in step 54.
$PY $HERE/dangle.py "$WORK/Kurumi-A57-Skirt.glb" "$WORK/a58_legbows.glb" --spec $HERE/dangle_legbows.json
$PY $HERE/backpaint.py "$REF" "$WORK/a58_legbows.glb" "$WORK/Kurumi-A58-Back.glb"
a32 A58-Back
turned A58-Back
for m in A57-Skirt A58-Back; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/legs_${m%%-*}" "$SB" $HERE/spring_legbows.json &
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/crown_${m%%-*}" "$SB" $HERE/spring_crown.json &
done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A58-Back.glb" "$WORK/turn_A58-Back" "$SB" $HERE/spring_turn.json
eval34 "$WORK/eval_a58.json" A57="$WORK/turned_A57-Skirt" A58="$WORK/turned_A58-Back" --camera \
  --box backhead:rear=170,28,255,120 --box backhead:profilebody=170,28,300,120
$PY $HERE/legbowcheck.py "$WORK/Kurumi-A58-Back.glb" "$WORK/legs_A58" "$WORK/legs_A57" --report "$WORK/legbows_a58.json"
$PY $HERE/skincheck.py A58="$WORK/turn_A58-Back" --max 50 --box 0,0,640,500
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A58-Back.jpg" grid "後腦" "A57＝把背面圖投影到曲面；A58＝在曲面上直接畫" \
  "back=背面,q135=左後 45°,q225=右後 45°,side=左側,mside=右側" A57="$WORK/crown_A57" A58="$WORK/crown_A58"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A58-Ribbons.jpg" grid "襪口與靴子的緞帶尾" \
  "遊戲的 SpringBones 與走、跑、跳動作，角色高 1.66 m；A57 的緞帶尾固定在腿上" \
  "idle_q=站立,walk2_q=走路,run4_q=跑步,run4_s=跑步 側面,run7_q=跑步,fall_q=下降" A57="$WORK/legs_A57" A58="$WORK/legs_A58"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/gamebuild.py "$WORK/Kurumi-A58-Back.glb" "$HERE/game_v21.glb" "$WORK/a58_full.glb"
  bash $HERE/gamepack.sh "$WORK/a58_full.glb" "$WORK/a58"        # game.glb = Kurumi-A58-Game.glb
  T=$WORK/a58/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a58_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  node $HERE/gameshot.mjs "$T" "$WORK/game_moves_a58" $HERE/game_moves.json
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A58-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A57="$WORK/game_moves_a57" A58="$WORK/game_moves_a58"
fi

# 57. A59: the bows at the sides of the head as cloth (sidebow.py): loops that go round, a gathered knot, new ribbon tails; the
#     twin tails make room for the rear loop. Then the game version as in step 54.
$PY $HERE/sidebow.py "$WORK/Kurumi-A58-Back.glb" "$WORK/Kurumi-A59-Bows.glb"
a32 A59-Bows
turned A59-Bows
for m in A58-Back A59-Bows; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/bow_${m%%-*}" "$SB" $HERE/spring_bow.json &
  x="A59 side bows,A45 tails"; [ $m = A58-Back ] && x="A28 face locks,A45 tails"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/sidebow_${m%%-*}" "$SB" $HERE/spring_sidebow.json "$x" &
done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A59-Bows.glb" "$WORK/turn_A59-Bows" "$SB" $HERE/spring_turn.json
eval34 "$WORK/eval_a59.json" A58="$WORK/turned_A58-Back" A59="$WORK/turned_A59-Bows" --camera \
  --box bows:full=150,40,275,130 --box bows:rear=150,40,275,130 --box bows:profilebody=170,60,270,130 --box bows:mprofile=170,60,270,130
for m in A58-Back A59-Bows; do $PY $HERE/danglecheck.py "$WORK/Kurumi-$m.glb" ${m%%-*}="$WORK/sidebow_${m%%-*}" --inside & done; wait
$PY $HERE/skincheck.py A59="$WORK/turn_A59-Bows" --max 50 --box 0,0,640,500
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A59-Bows.jpg" grid "頭側蝴蝶結" "A58＝A30 的氣球形布圈與投影顏色；A59＝布圈、打摺的結、緞帶尾重做" \
  "h0=正面,h45=左前 45°,h90=左側,hm45=右前 45°,q45=近看" A58="$WORK/bow_A58" A59="$WORK/bow_A59"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A59-Swing.jpg" grid "動作中" "遊戲的 SpringBones 與走、跑、跳動作，角色高 1.66 m" \
  "idle_q=站立,walk2_q=走路,run4_q=跑步,run4_s=跑步 側面,run4_b=跑步 背面,fall_q=下降" A58="$WORK/sidebow_A58" A59="$WORK/sidebow_A59"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/gamebuild.py "$WORK/Kurumi-A59-Bows.glb" "$HERE/game_v21.glb" "$WORK/a59_full.glb"
  bash $HERE/gamepack.sh "$WORK/a59_full.glb" "$WORK/a59"        # game.glb = Kurumi-A59-Game.glb
  T=$WORK/a59/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a59_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  node $HERE/gameshot.mjs "$T" "$WORK/game_moves_a59" $HERE/game_moves.json
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A59-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A58="$WORK/game_moves_a58" A59="$WORK/game_moves_a59"
fi

# 58. A60: both hands from the three views as one distance field each (handshape.py); for the game version the right hand
#     closed round a new flintlock (handshape.py --right grip, gamebuild.py --gun).
$PY $HERE/handshape.py "$REF" "$WORK/Kurumi-A59-Bows.glb" "$WORK/Kurumi-A60-Hands.glb"
a32 A60-Hands
turned A60-Hands
for m in A59-Bows A60-Hands; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/hand_${m%%-*}" "$SB" $HERE/spring_hands.json &
done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A60-Hands.glb" "$WORK/turn_A60-Hands" "$SB" $HERE/spring_turn.json
eval34 "$WORK/eval_a60.json" A59="$WORK/turned_A59-Bows" A60="$WORK/turned_A60-Hands" --camera
$PY $HERE/skincheck.py A60="$WORK/turn_A60-Hands" --max 50 --box 0,0,640,500
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A60-Hands.jpg" $HERE/spring_hands.json "手" \
  "參考圖正面、側面、背面的同一個位置；A59＝v30 的手（轉錯約 90°），A60＝照三視圖重做" \
  "L0=front,L90=side,L180=back,R0=front" A59="$WORK/hand_A59" A60="$WORK/hand_A60"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/handshape.py "$REF" "$WORK/Kurumi-A59-Bows.glb" "$WORK/a60_grip.glb" --right grip
  $PY $HERE/gamebuild.py "$WORK/a60_grip.glb" "$HERE/game_v21.glb" "$WORK/a60_full.glb" --gun $HERE/flintlock.json
  bash $HERE/gamepack.sh "$WORK/a60_full.glb" "$WORK/a60"        # game.glb = Kurumi-A60-Game.glb
  T=$WORK/a60/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a60_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 59 60; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_hand_a$k" $HERE/game_hand.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A60-Grip.jpg" grid "遊戲裡的手與燧發槍" \
    "A59＝張開的手，槍柄從手背穿出來；A60＝握住槍的手與重做的槍" \
    "idle=站立,idle_f=站立 前,idle_b=站立 背,run=跑步,fire=開槍 右側,fire_l=開槍 左側" A59="$WORK/game_hand_a59" A60="$WORK/game_hand_a60"
fi

# 59. A61: the black over tier with the low, flaring folds of the front and the back view (skirtfolds.py --spec skirtover.json),
#     the cuffs along their drawn edges (armsleeve.py --spec cuffhem.json).
a61() {  # a61 IN OUT
  $PY $HERE/skirtfolds.py "$REF" "$1" "$WORK/a61_skirt.glb" --spec $HERE/skirtover.json
  $PY $HERE/armsleeve.py "$REF" "$WORK/a61_skirt.glb" "$2" --spec $HERE/cuffhem.json
}
a61 "$WORK/Kurumi-A60-Hands.glb" "$WORK/Kurumi-A61-Hems.glb"
a32 A61-Hems
turned A61-Hems
for m in A60-Hands A61-Hems; do
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/hems_${m%%-*}" "$SB" $HERE/spring_hems.json &
  t="A57 skirt tiers"; [ $m = A61-Hems ] && t="A61 skirt tiers"
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/swing_$m" "$SB" $HERE/spring_swing.json "$t,A52 bows" &
done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A61-Hems.glb" "$WORK/turn_A61-Hems" "$SB" $HERE/spring_turn.json
eval34 "$WORK/eval_a61.json" A60="$WORK/turned_A60-Hands" A61="$WORK/turned_A61-Hems" --camera
$PY $HERE/swingcheck.py A60="$WORK/Kurumi-A60-Hands.glb=$WORK/swing_A60-Hands" A61="$WORK/Kurumi-A61-Hems.glb=$WORK/swing_A61-Hems"
$PY $HERE/skincheck.py A61="$WORK/turn_A61-Hems" --max 50 --box 0,0,640,500
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A61-Reference.jpg" $HERE/spring_hems.json "裙子上層與袖口和參考圖比較" \
  "同一個取景範圍；黑色上層補上兩側低垂外翻的褶邊，袖口照畫的邊緣重做，內側改成黑色" \
  "f=front,s=side,cf=front,cs=side,cb=back" A60="$WORK/hems_A60" A61="$WORK/hems_A61"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A61-Turn.jpg" grid "裙子轉一圈" \
  "A60＝正面沒有外翻的褶邊，左右後 45° 有一塊突兀地垂下來；A61＝四角與兩側都有低垂的褶" \
  "L0=正面,L45=45°,L90=側面,L135=135°,L180=背面,L315=右 45°" A60="$WORK/hems_A60" A61="$WORK/hems_A61"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  a61 "$WORK/a60_grip.glb" "$WORK/a61_grip.glb"
  $PY $HERE/gamebuild.py "$WORK/a61_grip.glb" "$HERE/game_v21.glb" "$WORK/a61_full.glb" --gun $HERE/flintlock.json
  bash $HERE/gamepack.sh "$WORK/a61_full.glb" "$WORK/a61"        # game.glb = Kurumi-A61-Game.glb
  T=$WORK/a61/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a61_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 60 61; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A61-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A60="$WORK/game_moves_a60" A61="$WORK/game_moves_a61"
fi

# 60. A62: the ruffles at the waist and the belt as drawn (skirtfolds.py --spec waist.json); widthcheck.py counts the width.
$PY $HERE/skirtfolds.py "$REF" "$WORK/Kurumi-A61-Hems.glb" "$WORK/Kurumi-A62-Waist.glb" --spec $HERE/waist.json
a32 A62-Waist
turned A62-Waist
$PY $HERE/widthcheck.py "$REF" A61="$WORK/Kurumi-A61-Hems.glb" A62="$WORK/Kurumi-A62-Waist.glb"
for m in A61-Hems A62-Waist; do node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/waist_${m%%-*}" "$SB" $HERE/spring_waist.json & done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A62-Waist.glb" "$WORK/swing_A62-Waist" "$SB" $HERE/spring_swing.json "A62 skirt tiers,A52 bows"
node $HERE/springcheck.cjs "$WORK/Kurumi-A62-Waist.glb" "$WORK/turn_A62-Waist" "$SB" $HERE/spring_turn.json
eval34 "$WORK/eval_a62.json" A61="$WORK/turned_A61-Hems" A62="$WORK/turned_A62-Waist" --camera
$PY $HERE/swingcheck.py A61="$WORK/Kurumi-A61-Hems.glb=$WORK/swing_A61-Hems" A62="$WORK/Kurumi-A62-Waist.glb=$WORK/swing_A62-Waist"
$PY $HERE/skincheck.py A62="$WORK/turn_A62-Waist" --max 50 --box 0,0,640,500
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A62-Reference.jpg" $HERE/spring_waist.json "腰部和參考圖比較" \
  "同一個取景範圍；上緣荷葉邊前垂後立、腰帶收窄並換成畫裡的紅板與蕾絲板、下方荷葉邊照畫的邊緣" \
  "f=front,fr=front,s=side,b=back" A61="$WORK/waist_A61" A62="$WORK/waist_A62"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A62-Turn.jpg" grid "腰部轉一圈" "A61＝規則的方塊狀褶；A62＝照參考圖描的褶" \
  "L0=正面,L45=45°,L90=側面,L135=135°,L180=背面,L315=右 45°" A61="$WORK/waist_A61" A62="$WORK/waist_A62"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/skirtfolds.py "$REF" "$WORK/a61_grip.glb" "$WORK/a62_grip.glb" --spec $HERE/waist.json
  $PY $HERE/gamebuild.py "$WORK/a62_grip.glb" "$HERE/game_v21.glb" "$WORK/a62_full.glb" --gun $HERE/flintlock.json
  bash $HERE/gamepack.sh "$WORK/a62_full.glb" "$WORK/a62"        # game.glb = Kurumi-A62-Game.glb
  T=$WORK/a62/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a62_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 61 62; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A62-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A61="$WORK/game_moves_a61" A62="$WORK/game_moves_a62"
fi

# 61. A63: clean painted strands for the front hair and the tails (hairpaint.py); hairstat.py compares them with the drawing.
$PY $HERE/hairpaint.py "$WORK/Kurumi-A62-Waist.glb" "$WORK/Kurumi-A63-Hair.glb"
a32 A63-Hair
turned A63-Hair
for m in A62-Waist A63-Hair; do node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/hair_${m%%-*}" "$SB" $HERE/spring_hair.json & done; wait
$PY $HERE/hairstat.py "$REF" $HERE/spring_hair.json A62="$WORK/hair_A62" A63="$WORK/hair_A63"
node $HERE/springcheck.cjs "$WORK/Kurumi-A63-Hair.glb" "$WORK/turn_A63-Hair" "$SB" $HERE/spring_turn.json
eval34 "$WORK/eval_a63.json" A62="$WORK/turned_A62-Waist" A63="$WORK/turned_A63-Hair" --camera
$PY $HERE/skincheck.py A63="$WORK/turn_A63-Hair" --max 50 --box 0,0,640,500
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A63-Reference.jpg" $HERE/spring_hair.json "頭髮和參考圖比較" \
  "同一個取景範圍；髮絲改成沿髮束方向畫，底色的明暗仍取自參考圖" "f=front,t=front,b=back" A62="$WORK/hair_A62" A63="$WORK/hair_A63"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A63-Turn.jpg" grid "頭髮轉一圈" "A62＝投影的斑塊，髮束根部穿出瀏海；A63＝乾淨的髮絲" \
  "L0=正面,L45=45°,L90=側面,L135=135°,L225=右後 45°,L315=右 45°" A62="$WORK/hair_A62" A63="$WORK/hair_A63"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/hairpaint.py "$WORK/a62_grip.glb" "$WORK/a63_grip.glb"
  $PY $HERE/gamebuild.py "$WORK/a63_grip.glb" "$HERE/game_v21.glb" "$WORK/a63_full.glb" --gun $HERE/flintlock.json
  bash $HERE/gamepack.sh "$WORK/a63_full.glb" "$WORK/a63"        # game.glb = Kurumi-A63-Game.glb
  T=$WORK/a63/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a63_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 62 63; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A63-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A62="$WORK/game_moves_a62" A63="$WORK/game_moves_a63"
fi

# 62. A64: both ruffles of the headdress traced along the drawn edge (headband.py --spec headfold.json); edgestat.py measures it.
# The two halves of the checks (model, game) do not depend on each other and can run side by side.
$PY $HERE/headband.py "$REF" "$WORK/Kurumi-A63-Hair.glb" "$WORK/Kurumi-A64-Ruffle.glb" --spec $HERE/headfold.json
a32 A64-Ruffle
turned A64-Ruffle
for m in A63-Hair A64-Ruffle; do node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/headfold_${m%%-*}" "$SB" $HERE/spring_headband.json & done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A64-Ruffle.glb" "$WORK/hair_A64" "$SB" $HERE/spring_hair.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A64-Ruffle.glb" "$WORK/turn_A64-Ruffle" "$SB" $HERE/spring_turn.json & wait
$PY $HERE/edgestat.py "$REF" $HERE/spring_hair.json A63="$WORK/hair_A63" A64="$WORK/hair_A64"
eval34 "$WORK/eval_a64.json" A63="$WORK/turned_A63-Hair" A64="$WORK/turned_A64-Ruffle" --camera
$PY $HERE/skincheck.py A64="$WORK/turn_A64-Ruffle" --max 50 --box 0,0,640,500
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A64-Reference.jpg" $HERE/spring_headband.json "頭飾和參考圖比較" \
  "同一個取景範圍；兩排荷葉邊沿著畫的邊線逐點描，會翻折、往外側倒" "front=front,side=side,mside=side:flip,back=back" \
  A63="$WORK/headfold_A63" A64="$WORK/headfold_A64"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A64-Turn.jpg" grid "頭飾轉一圈" "A63＝方塊狀的褶；A64＝圓的深褶，後排的明暗修正，細褶從根部放射" \
  "front=正面,q45=45°,q70=70°,q135=135°,q225=右後 45°,q315=右 45°" A63="$WORK/headfold_A63" A64="$WORK/headfold_A64"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/headband.py "$REF" "$WORK/a63_grip.glb" "$WORK/a64_grip.glb" --spec $HERE/headfold.json
  $PY $HERE/gamebuild.py "$WORK/a64_grip.glb" "$HERE/game_v21.glb" "$WORK/a64_full.glb" --gun $HERE/flintlock.json
  bash $HERE/gamepack.sh "$WORK/a64_full.glb" "$WORK/a64"        # game.glb = Kurumi-A64-Game.glb
  T=$WORK/a64/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a64_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 63 64; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A64-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A63="$WORK/game_moves_a63" A64="$WORK/game_moves_a64"
fi

# 63. A65: lace with scalloped edges for the choker, the shoulder straps (yoke.py --spec yokelace.json) and the black trim of the
#     headdress (headband.py --spec headlace.json); the tails of the choker's bow hang in front of the ruffle.
$PY $HERE/yoke.py "$REF" "$WORK/Kurumi-A64-Ruffle.glb" "$WORK/a65_yoke.glb" --spec $HERE/yokelace.json
$PY $HERE/headband.py "$REF" "$WORK/a65_yoke.glb" "$WORK/Kurumi-A65-Lace.glb" --spec $HERE/headlace.json
a32 A65-Lace
turned A65-Lace
for m in A64-Ruffle A65-Lace; do
  $PY $HERE/hidemesh.py "$WORK/Kurumi-$m.glb" "$WORK/yoke_nohair_${m%%-*}.glb" "A45 tails,A47 front hair,A59 side bows"
  node $HERE/springcheck.cjs "$WORK/yoke_nohair_${m%%-*}.glb" "$WORK/yoke_${m%%-*}" "$SB" $HERE/spring_yoke.json &
  node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/yokemove_${m%%-*}" "$SB" $HERE/spring_yokemove.json &
done; wait
node $HERE/springcheck.cjs "$WORK/turned_A65-Lace.glb" "$WORK/headfold_A65" "$SB" $HERE/spring_headband.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A65-Lace.glb" "$WORK/turn_A65-Lace" "$SB" $HERE/spring_turn.json & wait
eval34 "$WORK/eval_a65.json" A64="$WORK/turned_A64-Ruffle" A65="$WORK/turned_A65-Lace" --camera
$PY $HERE/skincheck.py A65="$WORK/turn_A65-Lace" --max 50 --box 0,0,640,500
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A65-Reference.jpg" $HERE/spring_yoke.json "項圈和參考圖比較" \
  "同一個取景範圍（模型不顯示頭髮與頭側蝴蝶結）；緞面瓣改成扇形邊的蕾絲" "front=front,side=side,back=back" A64="$WORK/yoke_A64" A65="$WORK/yoke_A65"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A65-Headdress.jpg" $HERE/spring_headband.json "頭飾的黑色蕾絲" "同一個取景範圍" \
  "front=front,side=side,mside=side:flip" A64="$WORK/headfold_A64" A65="$WORK/headfold_A65"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A65-Motion.jpg" grid "項圈與肩帶在動作中" "跑步、揮手、跳躍" \
  "run1=跑步,run2=跑步 2,run2b=跑步 背面,wave_f=揮手,wave_b=揮手 背面,jump=跳躍" A64="$WORK/yokemove_A64" A65="$WORK/yokemove_A65"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/yoke.py "$REF" "$WORK/a64_grip.glb" "$WORK/a65_gripyoke.glb" --spec $HERE/yokelace.json
  $PY $HERE/headband.py "$REF" "$WORK/a65_gripyoke.glb" "$WORK/a65_grip.glb" --spec $HERE/headlace.json
  $PY $HERE/gamebuild.py "$WORK/a65_grip.glb" "$HERE/game_v21.glb" "$WORK/a65_full.glb" --gun $HERE/flintlock.json
  bash $HERE/gamepack.sh "$WORK/a65_full.glb" "$WORK/a65"        # game.glb = Kurumi-A65-Game.glb
  T=$WORK/a65/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a65_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 64 65; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A65-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A64="$WORK/game_moves_a64" A65="$WORK/game_moves_a65"
fi

# 64. A66: the waist bows' black trim as drawn (bows.py --spec bowlace.json) and the front of the skirt under them with the shade of
#     the bows (skirtfolds.py --spec waistfront.json; run first, the bows are laid on the new skirt).
a66() { $PY $HERE/skirtfolds.py "$REF" "$1" "$WORK/a66_skirt.glb" --spec $HERE/waistfront.json
  $PY $HERE/bows.py "$REF" "$WORK/a66_skirt.glb" "$2" --spec $HERE/bowlace.json; }
a66 "$WORK/Kurumi-A65-Lace.glb" "$WORK/Kurumi-A66-Bow.glb"
a32 A66-Bow
turned A66-Bow
for m in A65-Lace A66-Bow; do node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/waistbow_${m%%-*}" "$SB" $HERE/spring_waistbow.json & done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A66-Bow.glb" "$WORK/turn_A66-Bow" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A66-Bow.glb" "$WORK/swing_A66-Bow" "$SB" $HERE/spring_swing.json "A66 skirt tiers,A66 bows" & wait
eval34 "$WORK/eval_a66.json" A65="$WORK/turned_A65-Lace" A66="$WORK/turned_A66-Bow" --camera
$PY $HERE/skincheck.py A66="$WORK/turn_A66-Bow" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A66="$WORK/Kurumi-A66-Bow.glb=$WORK/swing_A66-Bow"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A66-Reference.jpg" $HERE/spring_waistbow.json "腰部蝴蝶結和參考圖比較" \
  "同一個取景範圍；中間是結的放大圖" "front=front,knot=front,back=back" A65="$WORK/waistbow_A65" A66="$WORK/waistbow_A66"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A66-Motion.jpg" grid "蝴蝶結在 45° 與動作中" "站立、跑步、跳躍" \
  "q45=站立 45°,qm45=站立 -45°,run1=跑步,run2=跑步 2,run2b=跑步 背面,jump=跳躍" A65="$WORK/waistbow_A65" A66="$WORK/waistbow_A66"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  a66 "$WORK/a65_grip.glb" "$WORK/a66_grip.glb"
  $PY $HERE/gamebuild.py "$WORK/a66_grip.glb" "$HERE/game_v21.glb" "$WORK/a66_full.glb" --gun $HERE/flintlock.json
  bash $HERE/gamepack.sh "$WORK/a66_full.glb" "$WORK/a66"        # game.glb = Kurumi-A66-Game.glb
  T=$WORK/a66/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a66_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 65 66; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A66-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A65="$WORK/game_moves_a65" A66="$WORK/game_moves_a66"
fi

# 65. A67: the ruffles of the sleeves as cups, the panel under the lacing, the loops of the bow (armsleeve.py --spec sleeveruffle.json).
$PY $HERE/armsleeve.py "$REF" "$WORK/Kurumi-A66-Bow.glb" "$WORK/Kurumi-A67-Sleeves.glb" --spec $HERE/sleeveruffle.json
a32 A67-Sleeves
turned A67-Sleeves
for m in A66-Bow A67-Sleeves; do node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/sleeveruffle_${m%%-*}" "$SB" $HERE/spring_sleeveruffle.json & done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A67-Sleeves.glb" "$WORK/turn_A67-Sleeves" "$SB" $HERE/spring_turn.json
eval34 "$WORK/eval_a67.json" A66="$WORK/turned_A66-Bow" A67="$WORK/turned_A67-Sleeves" --camera
$PY $HERE/skincheck.py A67="$WORK/turn_A67-Sleeves" --max 50 --box 0,0,640,500
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A67-Reference.jpg" $HERE/spring_sleeveruffle.json "袖子和參考圖比較" "同一個取景範圍" \
  "front=front,right=front,back=back,side=side" A66="$WORK/sleeveruffle_A66" A67="$WORK/sleeveruffle_A67"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A67-Motion.jpg" grid "袖子在 45° 與動作中" "站立、跑步、揮手、跳躍" \
  "q45=站立 45°,q135=站立 135°,run1=跑步,run2=跑步 2,wave_f=揮手,jump=跳躍" A66="$WORK/sleeveruffle_A66" A67="$WORK/sleeveruffle_A67"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/armsleeve.py "$REF" "$WORK/a66_grip.glb" "$WORK/a67_grip.glb" --spec $HERE/sleeveruffle.json
  $PY $HERE/gamebuild.py "$WORK/a67_grip.glb" "$HERE/game_v21.glb" "$WORK/a67_full.glb" --gun $HERE/flintlock.json
  bash $HERE/gamepack.sh "$WORK/a67_full.glb" "$WORK/a67"        # game.glb = Kurumi-A67-Game.glb
  T=$WORK/a67/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a67_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 66 67; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A67-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A66="$WORK/game_moves_a66" A67="$WORK/game_moves_a67"
fi

# 66. A68: shade close below the hem of every tier, the strip below the red line gathered, tones as drawn (skirtfolds.py --spec skirtshade.json).
$PY $HERE/skirtfolds.py "$REF" "$WORK/Kurumi-A67-Sleeves.glb" "$WORK/Kurumi-A68-Skirt.glb" --spec $HERE/skirtshade.json
a32 A68-Skirt
turned A68-Skirt
for m in A67-Sleeves A68-Skirt; do node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/skirtshade_${m%%-*}" "$SB" $HERE/spring_skirtshade.json & done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A68-Skirt.glb" "$WORK/turn_A68-Skirt" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A68-Skirt.glb" "$WORK/swing_A68-Skirt" "$SB" $HERE/spring_swing.json "A68 skirt tiers,A66 bows" & wait
eval34 "$WORK/eval_a68.json" A67="$WORK/turned_A67-Sleeves" A68="$WORK/turned_A68-Skirt" --camera
$PY $HERE/skincheck.py A68="$WORK/turn_A68-Skirt" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A68="$WORK/Kurumi-A68-Skirt.glb=$WORK/swing_A68-Skirt"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A68-Reference.jpg" $HERE/spring_skirtshade.json "裙子和參考圖比較" "同一個取景範圍" \
  "front=front,back=back,side=side" A67="$WORK/skirtshade_A67" A68="$WORK/skirtshade_A68"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A68-Motion.jpg" grid "裙子在 45° 與動作中" "站立、跑步、走路、跳躍" \
  "q45=站立 45°,q135=站立 135°,run1=跑步,run2=跑步 2,walk=走路,jump=跳躍" A67="$WORK/skirtshade_A67" A68="$WORK/skirtshade_A68"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/skirtfolds.py "$REF" "$WORK/a67_grip.glb" "$WORK/a68_grip.glb" --spec $HERE/skirtshade.json
  $PY $HERE/gamebuild.py "$WORK/a68_grip.glb" "$HERE/game_v21.glb" "$WORK/a68_full.glb" --gun $HERE/flintlock.json
  bash $HERE/gamepack.sh "$WORK/a68_full.glb" "$WORK/a68"        # game.glb = Kurumi-A68-Game.glb
  T=$WORK/a68/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a68_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 67 68; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A68-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A67="$WORK/game_moves_a67" A68="$WORK/game_moves_a68"
fi

# 67. A69: how light every part is compared with the drawing (tonecheck.py); the folds of the skirt with the tones of the drawing,
#     red skirt with a fine lace (skirtfolds.py --spec skirtdrawn.json --ids = where the cloth of the input hangs, what hides it).
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A68-Skirt.glb" "$WORK/tones_a68" "$SB" --mesh "A68 skirt tiers"
a69() { $PY $HERE/skirtfolds.py "$REF" "$1" "$2" --spec $HERE/skirtdrawn.json --ids "$WORK/tones_a68"; }
a69 "$WORK/Kurumi-A68-Skirt.glb" "$WORK/Kurumi-A69-Tones.glb"
a32 A69-Tones
turned A69-Tones
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A69-Tones.glb" "$WORK/tones_a69" "$SB" --csv "$WORK/tones-a69.csv"
node $HERE/springcheck.cjs "$WORK/turned_A69-Tones.glb" "$WORK/skirtshade_A69" "$SB" $HERE/spring_skirtshade.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A69-Tones.glb" "$WORK/turn_A69-Tones" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A69-Tones.glb" "$WORK/swing_A69-Tones" "$SB" $HERE/spring_swing.json "A69 skirt tiers,A66 bows" & wait
eval34 "$WORK/eval_a69.json" A68="$WORK/turned_A68-Skirt" A69="$WORK/turned_A69-Tones" --camera
$PY $HERE/skincheck.py A69="$WORK/turn_A69-Tones" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A69="$WORK/Kurumi-A69-Tones.glb=$WORK/swing_A69-Tones"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A69-Reference.jpg" $HERE/spring_skirtshade.json "裙子和參考圖比較" "同一個取景範圍" \
  "front=front,back=back,side=side" A68="$WORK/skirtshade_A68" A69="$WORK/skirtshade_A69"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A69-Motion.jpg" grid "裙子在 45° 與動作中" "站立、跑步、走路、跳躍" \
  "q45=站立 45°,q135=站立 135°,run1=跑步,run2=跑步 2,walk=走路,jump=跳躍" A68="$WORK/skirtshade_A68" A69="$WORK/skirtshade_A69"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  a69 "$WORK/a68_grip.glb" "$WORK/a69_grip.glb"
  $PY $HERE/gamebuild.py "$WORK/a69_grip.glb" "$HERE/game_v21.glb" "$WORK/a69_full.glb" --gun $HERE/flintlock.json
  bash $HERE/gamepack.sh "$WORK/a69_full.glb" "$WORK/a69"        # game.glb = Kurumi-A69-Game.glb
  T=$WORK/a69/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a69_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 68 69; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A69-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A68="$WORK/game_moves_a68" A69="$WORK/game_moves_a69"
fi

# 68. A70: the waist bows with the tones of the drawing (bows.py --spec bowdrawn.json --ids), then nine other parts: the difference in
#     lightness between drawing and model, evened out, added to their pictures (tonefit.py; --ids = tonecheck.py --fit of the input).
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A69-Tones.glb" "$WORK/tones_a69_bows" "$SB" --mesh "A66 bows" --by piece
a70_bows() { $PY $HERE/bows.py "$REF" "$1" "$2" --spec $HERE/bowdrawn.json --ids "$WORK/tones_a69_bows"; }
a70_bows "$WORK/Kurumi-A69-Tones.glb" "$WORK/a70_bows.glb"
$PY $HERE/headpose.py "$WORK/a70_bows.glb" "$WORK/a70_bows_turned.glb"
$PY $HERE/tonecheck.py "$REF" "$WORK/a70_bows_turned.glb" "$WORK/a70_fit" "$SB" --fit
$PY $HERE/tonefit.py "$REF" "$WORK/a70_bows.glb" "$WORK/Kurumi-A70-Shades.glb" --ids "$WORK/a70_fit"
a32 A70-Shades
turned A70-Shades
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A70-Shades.glb" "$WORK/tones_a70" "$SB" --turn --csv "$WORK/tones-a70.csv"
for m in A69-Tones A70-Shades; do node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/shades_${m%%-*}" "$SB" $HERE/spring_shades.json & done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A70-Shades.glb" "$WORK/turn_A70-Shades" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A70-Shades.glb" "$WORK/swing_A70-Shades" "$SB" $HERE/spring_swing.json "A69 skirt tiers,A70 bows" & wait
eval34 "$WORK/eval_a70.json" A69="$WORK/turned_A69-Tones" A70="$WORK/turned_A70-Shades" --camera
$PY $HERE/skincheck.py A70="$WORK/turn_A70-Shades" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A70="$WORK/Kurumi-A70-Shades.glb=$WORK/swing_A70-Shades"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A70-Reference.jpg" $HERE/spring_shades.json "全身明暗和參考圖比較" "同一個取景範圍" \
  "front=front,back=back,side=side" A69="$WORK/shades_A69" A70="$WORK/shades_A70"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A70-Motion.jpg" grid "在 45° 與動作中" "站立、跑步、跳躍" \
  "q45=站立 45°,q135=站立 135°,qm45=站立 -45°,run1=跑步,run2=跑步 2,jump=跳躍" A69="$WORK/shades_A69" A70="$WORK/shades_A70"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  a70_bows "$WORK/a69_grip.glb" "$WORK/a70_bows_grip.glb"
  $PY $HERE/tonefit.py "$REF" "$WORK/a70_bows_grip.glb" "$WORK/a70_grip.glb" --ids "$WORK/a70_fit"
  $PY $HERE/gamebuild.py "$WORK/a70_grip.glb" "$HERE/game_v21.glb" "$WORK/a70_full.glb" --gun $HERE/flintlock.json
  bash $HERE/gamepack.sh "$WORK/a70_full.glb" "$WORK/a70"        # game.glb = Kurumi-A70-Game.glb
  T=$WORK/a70/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a70_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 69 70; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A70-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A69="$WORK/game_moves_a69" A70="$WORK/game_moves_a70"
fi
# 69. A71: detail finer than two px (folds, seams, hairs) as strong as in the drawing (tonefit.py --spec tonefine.json); the tails with
#     the light and dark of the drawing along their strands; the flat shoulder straps back from A69.
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A70-Shades.glb" "$WORK/a71_fit" "$SB" --fit
a71() { $PY $HERE/tonefit.py "$REF" "$1" "$2" --ids "$WORK/a71_fit" --spec $HERE/tonefine.json --before "$WORK/Kurumi-A69-Tones.glb"; }
a71 "$WORK/Kurumi-A70-Shades.glb" "$WORK/Kurumi-A71-Fine.glb"
a32 A71-Fine
turned A71-Fine
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A71-Fine.glb" "$WORK/tones_a71" "$SB" --turn --csv "$WORK/tones-a71.csv"
for m in A70-Shades A71-Fine; do node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/fine_${m%%-*}" "$SB" $HERE/spring_shades.json & done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A71-Fine.glb" "$WORK/turn_A71-Fine" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A71-Fine.glb" "$WORK/swing_A71-Fine" "$SB" $HERE/spring_swing.json "A69 skirt tiers,A70 bows" & wait
eval34 "$WORK/eval_a71.json" A70="$WORK/turned_A70-Shades" A71="$WORK/turned_A71-Fine" --camera
$PY $HERE/skincheck.py A71="$WORK/turn_A71-Fine" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A71="$WORK/Kurumi-A71-Fine.glb=$WORK/swing_A71-Fine"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A71-Reference.jpg" $HERE/spring_shades.json "細節和參考圖比較" "同一個取景範圍" \
  "front=front,back=back,side=side" A70="$WORK/fine_A70" A71="$WORK/fine_A71"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A71-Motion.jpg" grid "在 45° 與動作中" "站立、跑步、跳躍" \
  "q45=站立 45°,q135=站立 135°,qm45=站立 -45°,run1=跑步,run2=跑步 2,jump=跳躍" A70="$WORK/fine_A70" A71="$WORK/fine_A71"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  a71 "$WORK/a70_grip.glb" "$WORK/a71_grip.glb"
  $PY $HERE/gamebuild.py "$WORK/a71_grip.glb" "$HERE/game_v21.glb" "$WORK/a71_full.glb" --gun $HERE/flintlock.json
  for k in 70 71; do bash $HERE/gamepack.sh "$WORK/a${k}_full.glb" "$WORK/a$k"; done        # a71/game.glb = Kurumi-A71-Game.glb; both with the game of now
  T=$WORK/a71/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a71_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 70 71; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A71-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,run1=跑步,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A70="$WORK/game_moves_a70" A71="$WORK/game_moves_a71"
fi
# 70. A72: the tails start gathered in a tie behind the hair bow, whose back loops show from behind (tailroot.py); then the tones of
#     both once more on the new shape (tonefit.py --spec tonetie.json).
$PY $HERE/tailroot.py "$WORK/Kurumi-A71-Fine.glb" "$WORK/a72_shape.glb"
$PY $HERE/headpose.py "$WORK/a72_shape.glb" "$WORK/turned_a72_shape.glb"
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_a72_shape.glb" "$WORK/a72_fit" "$SB" --fit
$PY $HERE/tonefit.py "$REF" "$WORK/a72_shape.glb" "$WORK/Kurumi-A72-Tie.glb" --ids "$WORK/a72_fit" --spec $HERE/tonetie.json
a32 A72-Tie
turned A72-Tie
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A72-Tie.glb" "$WORK/tones_a72" "$SB" --turn --csv "$WORK/tones-a72.csv"
for m in A71-Fine A72-Tie; do node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/tie_${m%%-*}" "$SB" $HERE/spring_tailroot.json & done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A72-Tie.glb" "$WORK/turn_A72-Tie" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A72-Tie.glb" "$WORK/swing_A72-Tie" "$SB" $HERE/spring_swing.json "A69 skirt tiers,A70 bows" & wait
eval34 "$WORK/eval_a72.json" A71="$WORK/turned_A71-Fine" A72="$WORK/turned_A72-Tie" --camera
$PY $HERE/skincheck.py A72="$WORK/turn_A72-Tie" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A72="$WORK/Kurumi-A72-Tie.glb=$WORK/swing_A72-Tie"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A72-Reference.jpg" $HERE/spring_tailroot.json "馬尾根部與頭側蝴蝶結" "同一個取景範圍" \
  "front=front,back=back,side=side" A71="$WORK/tie_A71" A72="$WORK/tie_A72"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A72-Motion.jpg" grid "從後面看與動作中" "站立、跑步、跳躍" \
  "b135=站立 135°,b225=站立 225°,r300=站立 300°,run1=跑步,run2=跑步 2,jump=跳躍" A71="$WORK/tie_A71" A72="$WORK/tie_A72"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/tailroot.py "$WORK/a71_grip.glb" "$WORK/a72_grip0.glb"
  $PY $HERE/tonefit.py "$REF" "$WORK/a72_grip0.glb" "$WORK/a72_grip.glb" --ids "$WORK/a72_fit" --spec $HERE/tonetie.json
  $PY $HERE/gamebuild.py "$WORK/a72_grip.glb" "$HERE/game_v21.glb" "$WORK/a72_full.glb" --gun $HERE/flintlock.json
  for k in 71 72; do bash $HERE/gamepack.sh "$WORK/a${k}_full.glb" "$WORK/a$k"; done        # a72/game.glb = Kurumi-A72-Game.glb; both with the game of now
  T=$WORK/a72/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a72_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 71 72; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A72-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,back=背面,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A71="$WORK/game_moves_a71" A72="$WORK/game_moves_a72"
fi
# 71. A73: the headdress from behind: thinner, darker cords on the back panel (backpaint.py --again), the red ruffle around the tied
#     hair down to the bow and the black roll along its root (headrear.py), then the tones (tonefit.py --spec tonerear.json).
rear() { $PY $HERE/backpaint.py "$REF" "$1" "$2.panel.glb" --spec $HERE/backpanel.json --again; $PY $HERE/headrear.py "$2.panel.glb" "$2"; }
rear "$WORK/Kurumi-A72-Tie.glb" "$WORK/a73_shape.glb"
$PY $HERE/headpose.py "$WORK/a73_shape.glb" "$WORK/turned_a73_shape.glb"
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_a73_shape.glb" "$WORK/a73_fit" "$SB" --fit
$PY $HERE/tonefit.py "$REF" "$WORK/a73_shape.glb" "$WORK/Kurumi-A73-Rear.glb" --ids "$WORK/a73_fit" --spec $HERE/tonerear.json
a32 A73-Rear
turned A73-Rear
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A73-Rear.glb" "$WORK/tones_a73" "$SB" --turn --csv "$WORK/tones-a73.csv"
for m in A72-Tie A73-Rear; do node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/rear_${m%%-*}" "$SB" $HERE/spring_headrear.json & done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A73-Rear.glb" "$WORK/turn_A73-Rear" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A73-Rear.glb" "$WORK/swing_A73-Rear" "$SB" $HERE/spring_swing.json "A69 skirt tiers,A70 bows" & wait
eval34 "$WORK/eval_a73.json" A72="$WORK/turned_A72-Tie" A73="$WORK/turned_A73-Rear" --camera
$PY $HERE/skincheck.py A73="$WORK/turn_A73-Rear" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A73="$WORK/Kurumi-A73-Rear.glb=$WORK/swing_A73-Rear"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A73-Reference.jpg" $HERE/spring_headrear.json "從背面看的頭飾" "同一個取景範圍" \
  "back=back,side=side,front=front" A72="$WORK/rear_A72" A73="$WORK/rear_A73"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A73-Motion.jpg" grid "從後面看與動作中" "站立、跑步、跳躍" \
  "b150=站立 150°,b210=站立 210°,b120=站立 120°,run1=跑步,run2=跑步 2,jump=跳躍" A72="$WORK/rear_A72" A73="$WORK/rear_A73"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  rear "$WORK/a72_grip.glb" "$WORK/a73_grip0.glb"
  $PY $HERE/tonefit.py "$REF" "$WORK/a73_grip0.glb" "$WORK/a73_grip.glb" --ids "$WORK/a73_fit" --spec $HERE/tonerear.json
  $PY $HERE/gamebuild.py "$WORK/a73_grip.glb" "$HERE/game_v21.glb" "$WORK/a73_full.glb" --gun $HERE/flintlock.json
  for k in 72 73; do bash $HERE/gamepack.sh "$WORK/a${k}_full.glb" "$WORK/a$k"; done        # a73/game.glb = Kurumi-A73-Game.glb; both with the game of now
  T=$WORK/a73/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a73_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 72 73; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A73-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,back=背面,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A72="$WORK/game_moves_a72" A73="$WORK/game_moves_a73"
fi
# 72. A74: around the face and the nape: small locks at the edge of the back hair and along the jaw, neck, jaw (nape.py), then the
#     shadow of the bangs on the forehead (browshade.py). framecheck.py compares these places with the drawing.
frame() { $PY $HERE/nape.py "$1" "$2.nape.glb"; $PY $HERE/browshade.py "$2.nape.glb" "$2"; }
frame "$WORK/Kurumi-A73-Rear.glb" "$WORK/Kurumi-A74-Frame.glb"
a32 A74-Frame
turned A74-Frame
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A74-Frame.glb" "$WORK/tones_a74" "$SB" --turn --csv "$WORK/tones-a74.csv"
for m in A73-Rear A74-Frame; do node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/frame_${m%%-*}" "$SB" $HERE/spring_frame.json & done; wait
$PY $HERE/framecheck.py "$REF" A73="$WORK/frame_A73" A74="$WORK/frame_A74"
node $HERE/springcheck.cjs "$WORK/Kurumi-A74-Frame.glb" "$WORK/turn_A74-Frame" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A74-Frame.glb" "$WORK/swing_A74-Frame" "$SB" $HERE/spring_swing.json "A69 skirt tiers,A70 bows" & wait
eval34 "$WORK/eval_a74.json" A73="$WORK/turned_A73-Rear" A74="$WORK/turned_A74-Frame" --camera
$PY $HERE/skincheck.py A74="$WORK/turn_A74-Frame" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A74="$WORK/Kurumi-A74-Frame.glb=$WORK/swing_A74-Frame"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A74-Reference.jpg" $HERE/spring_frame.json "臉的四周與後頸" "同一個取景範圍" \
  "front=front,back=back" A73="$WORK/frame_A73" A74="$WORK/frame_A74"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A74-Motion.jpg" grid "各角度與動作中" "站立、眨眼、跑步" \
  "f35=左前 35°,f325=右前 35°,b150=背後 150°,blink=眨眼,run1=跑步,run2=跑步 背後" A73="$WORK/frame_A73" A74="$WORK/frame_A74"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  frame "$WORK/a73_grip.glb" "$WORK/a74_grip.glb"
  $PY $HERE/gamebuild.py "$WORK/a74_grip.glb" "$HERE/game_v21.glb" "$WORK/a74_full.glb" --gun $HERE/flintlock.json
  for k in 73 74; do bash $HERE/gamepack.sh "$WORK/a${k}_full.glb" "$WORK/a$k"; done        # a74/game.glb = Kurumi-A74-Game.glb; both with the game of now
  T=$WORK/a74/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a74_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 73 74; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A74-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,back=背面,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A73="$WORK/game_moves_a73" A74="$WORK/game_moves_a74"
fi
# 73. A75: thin locks of the bangs and the edges of the clumps where the drawing has them (wisps.py)
$PY $HERE/wisps.py "$WORK/Kurumi-A74-Frame.glb" "$WORK/Kurumi-A75-Wisps.glb"
a32 A75-Wisps
turned A75-Wisps
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A75-Wisps.glb" "$WORK/tones_a75" "$SB" --turn --csv "$WORK/tones-a75.csv"
node $HERE/springcheck.cjs "$WORK/turned_A75-Wisps.glb" "$WORK/frame_A75" "$SB" $HERE/spring_frame.json
$PY $HERE/framecheck.py "$REF" A74="$WORK/frame_A74" A75="$WORK/frame_A75"
node $HERE/springcheck.cjs "$WORK/Kurumi-A75-Wisps.glb" "$WORK/turn_A75-Wisps" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A75-Wisps.glb" "$WORK/swing_A75-Wisps" "$SB" $HERE/spring_swing.json "A69 skirt tiers,A70 bows" & wait
eval34 "$WORK/eval_a75.json" A74="$WORK/turned_A74-Frame" A75="$WORK/turned_A75-Wisps" --camera
$PY $HERE/skincheck.py A75="$WORK/turn_A75-Wisps" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A75="$WORK/Kurumi-A75-Wisps.glb=$WORK/swing_A75-Wisps"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A75-Reference.jpg" $HERE/spring_frame.json "瀏海的細髮與臉的輪廓" "同一個取景範圍" \
  "front=front,back=back" A74="$WORK/frame_A74" A75="$WORK/frame_A75"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A75-Motion.jpg" grid "各角度與動作中" "站立、眨眼、跑步" \
  "f35=左前 35°,f325=右前 35°,b150=背後 150°,blink=眨眼,run1=跑步,run2=跑步 背後" A74="$WORK/frame_A74" A75="$WORK/frame_A75"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/wisps.py "$WORK/a74_grip.glb" "$WORK/a75_grip.glb"
  $PY $HERE/gamebuild.py "$WORK/a75_grip.glb" "$HERE/game_v21.glb" "$WORK/a75_full.glb" --gun $HERE/flintlock.json
  for k in 74 75; do bash $HERE/gamepack.sh "$WORK/a${k}_full.glb" "$WORK/a$k"; done        # a75/game.glb = Kurumi-A75-Game.glb; both with the game of now
  T=$WORK/a75/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a75_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 74 75; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A75-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,back=背面,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A74="$WORK/game_moves_a74" A75="$WORK/game_moves_a75"
fi

# 74. A76: the skirt's lining shows on the far side only, the lace at the height of the drawing by angle, the deep shade below the
#     black over tier (skirtfolds.py --spec skirtlining.json); then the fine creases of A71 once more (tonefit.py)
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A75-Wisps.glb" "$WORK/tones_a75m" "$SB" --mesh "A69 skirt tiers"
a76() { $PY $HERE/skirtfolds.py "$REF" "$1" "$2" --spec $HERE/skirtlining.json --ids "$WORK/tones_a75m"; }
a76 "$WORK/Kurumi-A75-Wisps.glb" "$WORK/a76_shape.glb"
$PY $HERE/headpose.py "$WORK/a76_shape.glb" "$WORK/a76_turned.glb"
$PY $HERE/tonecheck.py "$REF" "$WORK/a76_turned.glb" "$WORK/a76_fit" "$SB" --fit
$PY $HERE/tonefit.py "$REF" "$WORK/a76_shape.glb" "$WORK/Kurumi-A76-Lining.glb" --ids "$WORK/a76_fit" --spec $HERE/tonelining.json
a32 A76-Lining
turned A76-Lining
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A76-Lining.glb" "$WORK/tones_a76" "$SB" --turn --csv "$WORK/tones-a76.csv"
$PY $HERE/placecheck.py "$REF" "$WORK/tones_a76"
for m in A75-Wisps A76-Lining; do node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/skirtshade_${m%%-*}" "$SB" $HERE/spring_skirtshade.json & done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A76-Lining.glb" "$WORK/turn_A76-Lining" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A76-Lining.glb" "$WORK/swing_A76-Lining" "$SB" $HERE/spring_swing.json "A76 skirt tiers,A70 bows" & wait
eval34 "$WORK/eval_a76.json" A75="$WORK/turned_A75-Wisps" A76="$WORK/turned_A76-Lining" --camera
$PY $HERE/skincheck.py A76="$WORK/turn_A76-Lining" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A76="$WORK/Kurumi-A76-Lining.glb=$WORK/swing_A76-Lining"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A76-Reference.jpg" $HERE/spring_skirtshade.json "裙子和參考圖比較" "同一個取景範圍" \
  "front=front,back=back,side=side" A75="$WORK/skirtshade_A75" A76="$WORK/skirtshade_A76"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A76-Motion.jpg" grid "裙子在 45° 與動作中" "站立、跑步、走路、跳躍" \
  "q45=站立 45°,q135=站立 135°,run1=跑步,run2=跑步 2,walk=走路,jump=跳躍" A75="$WORK/skirtshade_A75" A76="$WORK/skirtshade_A76"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  a76 "$WORK/a75_grip.glb" "$WORK/a76_grip0.glb"
  $PY $HERE/tonefit.py "$REF" "$WORK/a76_grip0.glb" "$WORK/a76_grip.glb" --ids "$WORK/a76_fit" --spec $HERE/tonelining.json
  $PY $HERE/gamebuild.py "$WORK/a76_grip.glb" "$HERE/game_v21.glb" "$WORK/a76_full.glb" --gun $HERE/flintlock.json
  for k in 75 76; do bash $HERE/gamepack.sh "$WORK/a${k}_full.glb" "$WORK/a$k"; done        # a76/game.glb = Kurumi-A76-Game.glb; both with the game of now
  T=$WORK/a76/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a76_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 75 76; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A76-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,back=背面,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A75="$WORK/game_moves_a75" A76="$WORK/game_moves_a76"
fi

# 75. A77: parts a few px to where the drawing has them (place.py). How far: tonecheck.py --by piece, then placecheck.py --by piece
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A76-Lining.glb" "$WORK/tones_a76p" "$SB" --turn --by piece
$PY $HERE/placecheck.py "$REF" "$WORK/tones_a76p" --by piece --reach 8
$PY $HERE/place.py "$WORK/Kurumi-A76-Lining.glb" "$WORK/Kurumi-A77-Place.glb"
a32 A77-Place
turned A77-Place
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A77-Place.glb" "$WORK/tones_a77" "$SB" --turn --csv "$WORK/tones-a77.csv"
for k in 76 77; do $PY $HERE/placecheck.py "$REF" "$WORK/tones_a$k"; done
for m in A76-Lining A77-Place; do
  node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/frame_${m%%-*}" "$SB" $HERE/spring_frame.json
  node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/place_${m%%-*}" "$SB" $HERE/spring_place.json
done
$PY $HERE/framecheck.py "$REF" A76="$WORK/frame_A76" A77="$WORK/frame_A77"
node $HERE/springcheck.cjs "$WORK/Kurumi-A77-Place.glb" "$WORK/turn_A77-Place" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A77-Place.glb" "$WORK/swing_A77-Place" "$SB" $HERE/spring_swing.json "A76 skirt tiers,A70 bows" & wait
eval34 "$WORK/eval_a77.json" A76="$WORK/turned_A76-Lining" A77="$WORK/turned_A77-Place" --camera
$PY $HERE/skincheck.py A77="$WORK/turn_A77-Place" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A77="$WORK/Kurumi-A77-Place.glb=$WORK/swing_A77-Place"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A77-Reference.jpg" $HERE/spring_place.json "部位的位置和參考圖比較" "同一個取景範圍" \
  "headf=front,heads=side,handf=front,hands=side,legs=front" A76="$WORK/place_A76" A77="$WORK/place_A77"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A77-Motion.jpg" grid "其他角度與動作中" "站立、跑步" \
  "h35=頭 35°,h215=頭 215°,q45=腰 45°,leg40=腿 −40°,run1=跑步,run2=跑步 背面" A76="$WORK/place_A76" A77="$WORK/place_A77"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/place.py "$WORK/a76_grip.glb" "$WORK/a77_grip.glb" --without "right hand"
  $PY $HERE/gamebuild.py "$WORK/a77_grip.glb" "$HERE/game_v21.glb" "$WORK/a77_full.glb" --gun $HERE/flintlock.json
  for k in 76 77; do bash $HERE/gamepack.sh "$WORK/a${k}_full.glb" "$WORK/a$k"; done        # a77/game.glb = Kurumi-A77-Game.glb; both with the game of now
  T=$WORK/a77/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a77_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 76 77; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A77-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,back=背面,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A76="$WORK/game_moves_a76" A77="$WORK/game_moves_a77"
fi

# 76. A78: the tones taken from the side drawing were read 1.8 px beside (A77): steps 74 and 75 once more with the skirt painted from the
#     right place (skirtplaced.json), then ten other parts (tonefit.py --spec toneplaced.json). The shapes are those of A77.
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A77-Place.glb" "$WORK/a78_fit" "$SB" --fit --placed
a78() { # in, out, options of place.py
  local I=$1 O=$2 T="$WORK/a78_$(basename "$2" .glb)"; shift 2
  $PY $HERE/skirtfolds.py "$REF" "$I" "$T-1.glb" --spec $HERE/skirtplaced.json --ids "$WORK/tones_a75m"
  $PY $HERE/tonefit.py "$REF" "$T-1.glb" "$T-2.glb" --ids "$WORK/a76_fit" --spec $HERE/tonelining.json
  $PY $HERE/place.py "$T-2.glb" "$T-3.glb" "$@"
  $PY $HERE/tonefit.py "$REF" "$T-3.glb" "$O" --ids "$WORK/a78_fit" --spec $HERE/toneplaced.json
}
a78 "$WORK/Kurumi-A75-Wisps.glb" "$WORK/Kurumi-A78-Aligned.glb"
a32 A78-Aligned
turned A78-Aligned
$PY $HERE/tonecheck.py "$REF" "$WORK/turned_A78-Aligned.glb" "$WORK/tones_a78" "$SB" --turn --csv "$WORK/tones-a78.csv"
$PY $HERE/placecheck.py "$REF" "$WORK/tones_a78"
for m in A77-Place A78-Aligned; do node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/shades_${m%%-*}" "$SB" $HERE/spring_shades.json & done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A78-Aligned.glb" "$WORK/turn_A78-Aligned" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A78-Aligned.glb" "$WORK/swing_A78-Aligned" "$SB" $HERE/spring_swing.json "A76 skirt tiers,A70 bows" & wait
eval34 "$WORK/eval_a78.json" A77="$WORK/turned_A77-Place" A78="$WORK/turned_A78-Aligned" --camera
$PY $HERE/skincheck.py A78="$WORK/turn_A78-Aligned" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A78="$WORK/Kurumi-A78-Aligned.glb=$WORK/swing_A78-Aligned"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A78-Reference.jpg" $HERE/spring_shades.json "明暗和參考圖比較" "同一個取景範圍" \
  "front=front,back=back,side=side" A77="$WORK/shades_A77" A78="$WORK/shades_A78"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A78-Motion.jpg" grid "在 45° 與動作中" "站立、跑步、跳躍" \
  "q45=站立 45°,q135=站立 135°,qm45=站立 -45°,run1=跑步,run2=跑步 2,jump=跳躍" A77="$WORK/shades_A77" A78="$WORK/shades_A78"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  a78 "$WORK/a75_grip.glb" "$WORK/a78_grip.glb" --without "right hand"
  $PY $HERE/gamebuild.py "$WORK/a78_grip.glb" "$HERE/game_v21.glb" "$WORK/a78_full.glb" --gun $HERE/flintlock.json
  for k in 77 78; do bash $HERE/gamepack.sh "$WORK/a${k}_full.glb" "$WORK/a$k"; done        # a78/game.glb = Kurumi-A78-Game.glb; both with the game of now
  T=$WORK/a78/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a78_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 77 78; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A78-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,back=背面,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A77="$WORK/game_moves_a77" A78="$WORK/game_moves_a78"
fi

# 77. A79: the profile of the face (nose, bridge, lips) from the side drawing, only along z; two locks below the chin 3 px forwards
a79() { # in, out
  local T="$WORK/a79_$(basename "$2" .glb)"
  $PY $HERE/faceprofile.py "$1" "$T-1.glb"
  $PY $HERE/place.py "$T-1.glb" "$2" --spec $HERE/strandplace.json
}
a79 "$WORK/Kurumi-A78-Aligned.glb" "$WORK/Kurumi-A79-Profile.glb"
a32 A79-Profile
turned A79-Profile
for m in A78-Aligned A79-Profile; do node $HERE/springcheck.cjs "$WORK/turned_$m.glb" "$WORK/profile_${m%%-*}" "$SB" $HERE/spring_profile.json & done; wait
$PY $HERE/profilecheck.py "$REF" A78="$WORK/profile_A78" A79="$WORK/profile_A79"
node $HERE/springcheck.cjs "$WORK/Kurumi-A79-Profile.glb" "$WORK/turn_A79-Profile" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A79-Profile.glb" "$WORK/swing_A79-Profile" "$SB" $HERE/spring_swing.json "A76 skirt tiers,A70 bows" & wait
eval34 "$WORK/eval_a79.json" A78="$WORK/turned_A78-Aligned" A79="$WORK/turned_A79-Profile" --camera
$PY $HERE/skincheck.py A79="$WORK/turn_A79-Profile" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A79="$WORK/Kurumi-A79-Profile.glb=$WORK/swing_A79-Profile"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A79-Reference.jpg" $HERE/spring_profile.json "側面的臉和參考圖比較" "同一個取景範圍" \
  "side=side,front=front" A78="$WORK/profile_A78" A79="$WORK/profile_A79"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A79-Motion.jpg" grid "其他角度與動作中" "站立、眨眼、跑步" \
  "q30=30°,q45=45°,qm45=-45°,q90=90°,qm90=-90°,shut=眨眼,run=跑步" A78="$WORK/profile_A78" A79="$WORK/profile_A79"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  a79 "$WORK/a78_grip.glb" "$WORK/a79_grip.glb"
  $PY $HERE/gamebuild.py "$WORK/a79_grip.glb" "$HERE/game_v21.glb" "$WORK/a79_full.glb" --gun $HERE/flintlock.json
  for k in 78 79; do bash $HERE/gamepack.sh "$WORK/a${k}_full.glb" "$WORK/a$k"; done        # a79/game.glb = Kurumi-A79-Game.glb; both with the game of now
  T=$WORK/a79/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a79_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  for k in 78 79; do node $HERE/gameshot.mjs "$WORK/a$k/tree" "$WORK/game_moves_a$k" $HERE/game_moves.json & done; wait
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A79-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,back=背面,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A78="$WORK/game_moves_a78" A79="$WORK/game_moves_a79"
fi

# 78. A80: the old model (v30) by the same ruler, for the comparison page (viewer/). No new model.
cp "$REPO/art/muse/studies/kurumi-v30/Kurumi-v30-Pocket.glb" "$WORK/Kurumi-v30.glb"
$PY $HERE/hidemesh.py "$WORK/Kurumi-v30.glb" "$WORK/nohair_v30.glb" "Rounded scalp hair.001,Forelock 00,Tail 00"
$PY $HERE/hidemesh.py "$WORK/Kurumi-v30.glb" "$WORK/notail_v30.glb" "Tail 00"
for j in "Kurumi-v30 mirror_v30 mirror" "nohair_v30 mirror_nohair_v30 mirror" "notail_v30 mirror_notail_v30 mirror" "nohair_v30 straps_v30 straps"; do
  read -r m o s <<< "$j"; node $HERE/springcheck.cjs "$WORK/$m.glb" "$WORK/$o" "$SB" "$HERE/spring_$s.json" & done; wait
cp "$WORK/mirror_nohair_v30/mprofile.png" "$WORK/mirror_v30/mprofile_nohair.png"
cp "$WORK/mirror_notail_v30/mprofile.png" "$WORK/mirror_v30/mprofile_notail.png"
turned v30
eval34 "$WORK/eval_a80.json" v30="$WORK/mirror_v30" v30turned="$WORK/turned_v30" A79="$WORK/turned_A79-Profile" --camera   # the page: "camera" scores
if [ -n "${PACK_DIR:-}" ]; then node $HERE/viewer/build.mjs "$WORK/viewer"; fi

# 79. A81: stocking lace, boot front, laces (as cords) and ruffles drawn anew, then the wide light and dark of the drawing on them
$PY $HERE/legwear.py "$REF" "$WORK/Kurumi-A79-Profile.glb" "$WORK/a81_painted.glb"
$PY $HERE/headpose.py "$WORK/a81_painted.glb" "$WORK/a81_turned.glb"
$PY $HERE/tonecheck.py "$REF" "$WORK/a81_turned.glb" "$WORK/a81_fit" "$SB" --fit --placed
$PY $HERE/tonefit.py "$REF" "$WORK/a81_painted.glb" "$WORK/Kurumi-A81-Legwear.glb" --ids "$WORK/a81_fit" --spec $HERE/tonelegs.json
a32 A81-Legwear
turned A81-Legwear
for m in A79-Profile A81-Legwear; do node $HERE/springcheck.cjs "$WORK/Kurumi-$m.glb" "$WORK/legwear_${m%%-*}" "$SB" $HERE/spring_legwear.json & done; wait
for m in A79 A81; do $PY $HERE/laceshift.py "$REF" "$WORK/legwear_$m" & done; wait
node $HERE/springcheck.cjs "$WORK/Kurumi-A81-Legwear.glb" "$WORK/turn_A81-Legwear" "$SB" $HERE/spring_turn.json &
node $HERE/springcheck.cjs "$WORK/Kurumi-A81-Legwear.glb" "$WORK/swing_A81-Legwear" "$SB" $HERE/spring_swing.json "A76 skirt tiers,A70 bows" & wait
eval34 "$WORK/eval_a81.json" A79="$WORK/turned_A79-Profile" A81="$WORK/turned_A81-Legwear" --camera
$PY $HERE/skincheck.py A81="$WORK/turn_A81-Legwear" --max 50 --box 0,0,640,500
$PY $HERE/swingcheck.py A81="$WORK/Kurumi-A81-Legwear.glb=$WORK/swing_A81-Legwear"
$PY $HERE/refboard.py "$REF" "$WORK/Kurumi-A81-Reference.jpg" $HERE/spring_legwear.json "靴子與襪口和參考圖比較" "同一個取景範圍" \
  "front=front,side=side,back=back,lace0=front,lace90=side" A79="$WORK/legwear_A79" A81="$WORK/legwear_A81"
$PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A81-Motion.jpg" grid "其他角度與動作中" "站立、跑步" \
  "q45=45°,qm45=-45°,q135=135°,lace45=襪口 45°,lacem45=襪口 -45°,run=跑步" A79="$WORK/legwear_A79" A81="$WORK/legwear_A81"
if [ -n "${THREE_DIR:-}" ] && [ -n "${PACK_DIR:-}" ]; then
  $PY $HERE/legwear.py "$REF" "$WORK/a79_grip.glb" "$WORK/a81_grip0.glb"
  $PY $HERE/tonefit.py "$REF" "$WORK/a81_grip0.glb" "$WORK/a81_grip.glb" --ids "$WORK/a81_fit" --spec $HERE/tonelegs.json
  $PY $HERE/gamebuild.py "$WORK/a81_grip.glb" "$HERE/game_v21.glb" "$WORK/a81_full.glb" --gun $HERE/flintlock.json
  bash $HERE/gamepack.sh "$WORK/a81_full.glb" "$WORK/a81"        # a81/game.glb = Kurumi-A81-Game.glb
  T=$WORK/a81/tree
  node "$T/tools/render/game_check.mjs" "$WORK/a81_check" kurumi
  node "$T/tools/render/perf_check.mjs" magma kurumi kurumi,rinne,qinglian,mobai
  node $HERE/gameshot.mjs "$T" "$WORK/game_moves_a81" $HERE/game_moves.json
  $PY $HERE/springboard.py "$REF" "$WORK/Kurumi-A81-Moves.jpg" grid "在遊戲裡" "遊戲自己的操作、動作、彈簧骨與光線" \
    "idle=站立,back=背面,run3=跑步 背面,turn=轉身,jump1=跳躍,shot2=開槍" A79="$WORK/game_moves_a79" A81="$WORK/game_moves_a81"
  node $HERE/viewer/build.mjs "$WORK/viewer"
fi
