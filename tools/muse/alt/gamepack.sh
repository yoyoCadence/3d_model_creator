#!/usr/bin/env bash
# A56: thin a model of gamebuild.py, pack it with the game's own packer, and set up a copy of the game that uses it.
#   PACK_DIR=<dir with node_modules of tools/pack/pack_game.mjs> gamepack.sh in.glb out_dir [error, default 0.0003]
# Nothing in the repo is written. out_dir gets
#   game.glb    the thinned model, plain GLB: what would go to assets/models/muse/kurumi-game.glb
#   tree/       site/, tools/ and assets/game/ of the repo, with this model as "kurumi": tree/assets/game/muse/kurumi-game.glb
#               (the player's) and kurumi-game_lod1.glb (the opponents'), made by the unchanged packer from game.glb.
#               gameshot.mjs, tree/tools/render/game_check.mjs and perf_check.mjs run on it
# error: how far the surface may move when thinned, in heights of the body. The thinning is the packer's (it bends the
# body in four poses), run from a copy of the script with this error and without its compression and its
# filling of the gaps in textures (which leaves PNG); the packer does both later.
set -euo pipefail
SRC=$(realpath "$1"); OUT=$(realpath -m "$2"); ERR=${3:-0.0003}
REPO=$(realpath "$(dirname "$0")/../../.."); T="$OUT/tree"
mkdir -p "$T/assets/models/muse" "$T/assets/game/muse" "$T/tools" "$OUT/thin/tools/pack" "$OUT/thin/site/js/game" "$OUT/thin/assets/models/muse"
cp -r "$REPO/site" "$T/"; cp -r "$REPO/tools/render" "$REPO/tools/pack" "$T/tools/"
for d in "$REPO"/assets/game/*; do [ "$(basename "$d")" = muse ] || ln -sfn "$d" "$T/assets/game/$(basename "$d")"; done

cp "$REPO/site/js/game/main.js" "$OUT/thin/site/js/game/"; cp "$SRC" "$OUT/thin/assets/models/muse/kurumi-game.glb"
sed -e "s/'kurumi-game': { err: [0-9.]* }/'kurumi-game': { err: $ERR }/" -e '/F.textureCompress(/d' -e '/F.reorder(/d' -e 's/^ *F.quantize(.*$/  );/' \
    -e '/doc.createExtension(/d' -e 's/await fillGaps(doc)/""/' "$REPO/tools/pack/pack_game.mjs" > "$OUT/thin/tools/pack/thin.mjs"
[ "$(grep -c "'kurumi-game': { err: $ERR }" "$OUT/thin/tools/pack/thin.mjs")" = 1 ] || { echo "pack_game.mjs has changed: no error to set" >&2; exit 1; }
node "$OUT/thin/tools/pack/thin.mjs" kurumi-game
mv "$OUT/thin/assets/game/muse/kurumi-game.glb" "$OUT/game.glb"; rm -r "$OUT/thin"

cp "$OUT/game.glb" "$T/assets/models/muse/kurumi-game.glb"
node "$T/tools/pack/pack_game.mjs" kurumi-game &
node "$T/tools/pack/pack_game.mjs" kurumi-game_lod1 &
wait
ls -l "$OUT/game.glb" "$T"/assets/game/muse/
