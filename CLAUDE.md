# CLAUDE.md — 給接手的 agent

本 repo 目標：用**免費工具**開發遊戲用 3D 角色（兩個角色：`anvil` 鐵砧・布蘭、`verdant` 翠羽・萊拉），
比較各工具效果，並用 HTML 頁面（`site/`）呈現「每個模型用什麼做的、效果如何」。

## Muse 任務優先順序

先讀 [當前製作任務](docs/muse-base/README.md)。狂三 v5 從 K1 開始，經 K4 使用者接受完整成品後才規格化。原 A–H 任務、雙角色與換裝計畫暫停。既有作品均不可作為目標精細度。

## 工作規則（使用者指定）
- **每完成一個段落就開 PR 並 merge 到 `main`**，然後繼續下一段；不必詢問使用者，除非真的必要。
- 開發分支：用該 session 指定的 `claude/...` 分支（每個 session 不同；merge 後從最新 `main` 繼續）。
- 進度與下一步一律更新在 `docs/PROGRESS.md`，讓任何 agent 能接手。
- 使用者**沒有 Tripo 付費會員**，不要再要 Tripo API key；用免費替代方案。
- 文件用繁體中文；程式碼註解英文即可。

## 環境安裝（雲端容器每次是新的）
```bash
apt-get install -y blender python3-numpy          # Blender 4.0.2（Ubuntu 套件，無 OIDN、Eevee 無法 headless）
python3 -m venv .venv && .venv/bin/pip install gradio_client trimesh pillow numpy   # 雲端 Space 用
.venv/bin/pip install torch torchvision einops omegaconf "transformers<5" huggingface_hub scikit-image pymcubes  # 本機 AI（CPU）
cd /tmp/web && npm i three@0.170.0                 # 截圖用（THREE_DIR=/tmp/web/node_modules/three）
```
網路是白名單制：Hugging Face、PyTorch、Steam、Poly Haven、Sketchfab 等已加入環境設定。
`download.pytorch.org` 會轉址到 `download-r2.pytorch.org`（未開放）→ torch 改從 PyPI 裝。

## 免費工具清單（本機 CPU、不需帳號）
| 工具 | 腳本 | 備註 |
|---|---|---|
| Blender 程序化 | `blender/build_fantasy.py`（鐵砧在 `build_anvil.py`、翠羽在 `build_verdant.py`；甲片、鉚釘、包邊在 `forge_parts.py`） | 骨架／烘焙／匯出的共用管線在 `build_character.py`；`STYLE` 的 `field_normals`（金屬法線）、`own_uv`（布件自帶 UV）、`drop_covered`（遠景版不破洞）；大片布料用 `bump="wool"`（`cloth` 的織紋遠看會起條紋）；LOD 用 `--detail 0.45 --tris 20000 --tex 1024 --color 2048` 直接重建 |
| LCM-Dreamshaper（概念圖） | `tools/free_ai/lcm_concept_local.py` | ~40 秒/張 |
| TripoSR | `tools/free_ai/triposr_local.py` | 需 `TRIPOSR_DIR`（git clone VAST-AI-Research/TripoSR） |
| Hunyuan3D-2mini | `tools/free_ai/hunyuan3d_local.py` | 需 `HY3D_DIR`（git clone Tencent/Hunyuan3D-2）；吃 ~12 GB RAM |
| Shap-E（文生 3D） | `tools/free_ai/shap_e_local.py` | `pip install git+https://github.com/openai/shap-e` |
| AI 模型後處理 | `blender/postprocess_ai.py` | 減面 + UV + 高模→低模烘焙 + 骨架（`--pose` 用 ViTPose 關節） |
| 姿勢偵測 | `tools/free_ai/pose_keypoints.py` | ViTPose（Apache-2.0）→ `<char>_pose.json` |
| 動漫角色（程序化） | `blender/build_anime.py`（蒼嵐在 `build_sora.py`、緋槍在 `build_kai.py`，共用工具 `anime_parts.py`） | `--char sora|kai`；卡通渲染在 viewer（`setShading('toon')`），描邊在 `site/js/outline.js`；LOD 用 `--detail 0.45 --tris 20000 --tex 1024 --color 2048` 直接重建 |
| glTF 驗證 | `tools/render/validate_gltf.mjs` | Khronos glTF Validator；`VALIDATOR_DIR=/tmp/web`（先 `npm i gltf-validator@2.0.0-dev.3.10`），結果寫進 `tools.json` |
| 遊戲場景 | `blender/build_level.py`（工具箱 `scenery.py`） | `--out assets/level/level.glb`（＋ `level.json` 高度圖／碰撞／平台／出生點／`flames`／`grass`）；`--theme frost --out assets/level/frost.glb` 是第二張「霜月古城」（同地形／碰撞，換材質配色＋積雪＋雪松＋冰晶，`theme` 寫進 JSON）；`--fast` 跳過環境陰影。細節貼圖與旗幟圖案由 `tools/scene/*.py` 產生 → `blender/textures/` |
| 可破壞物與火盆 | `blender/build_props.py` | `--out assets/level/props.glb`，所有場景共用；打包名稱 `props` |
| 第三張場景 | `blender/build_magma.py` | `--out assets/level/magma.glb`（＋ JSON）；「熔淵祭壇」，自己的地形、橋、熔岩（`theme.lava`），也用 `scenery.py`；碰撞位置寫死在檔頭常數表；熔岩映在岩石上的光在 `site/js/game/glow.js`；改完跑 `level_check.mjs` 三種模式 |
| 第四張場景 | `blender/build_sky.py` | `--out assets/level/sky.glb`（＋ JSON，約 1 分鐘；`--fast` 30 秒、沒有環境陰影）；「雲海神苑」：浮在雲上的神社庭園，四座小島＋橋＋風石。`theme.lava.kind: "cloud"`＝掉進雲海（`brink` 以下算懸空）、`vents`＝風眼、`theme.open`＝島緣沒有牆。碰撞與形狀都由檔頭的 `bank_*`／`height()` 算出。櫻花松葉卡片貼圖 `tools/scene/foliage.py`。面片很多的一體零件要 `st.add(…, bury=False)`，否則「地面以下」會被刪掉 |
| 第五張場景 | `blender/build_deep.py` | `--out assets/level/deep.glb`（＋ JSON，約 1.5 分鐘；`--fast` 1 分鐘、沒有環境陰影）；「沉珠海宮」：海底宮殿。零件工具借用 `build_sky.py`（`inlay`、`curl`、`sweep`…）；`theme.sea`＝水下光影（`site/js/game/sea.js`：水光網、珍珠光、光柱、魚群、水母、魟魚、氣泡、海帶擺動），`theme.tide`＝暗流（`site/js/game/tide.js`，參數 `TIDE`）；`braziers` 自訂火盆位置，`theme.fire.cold`＝藍火。海帶等軟物經 `WEED` 收成一個網格（uv.y＝可彎長度的平方根）；會游的東西是 `life_*` 網格，遊戲用實例化複製。`scenery.py` 的材質選項：`bare`＝只用貼圖的凹凸、`grain`＝木紋沿最長邊。改完跑 `level_check.mjs tide deep`、`chase`、`story` |
| LOD | `blender/make_lod.py` | `--tris 15000 --tex 1024`；硬表面加 `--planar 12 --smooth 35 --min-ratio 0.15` |
| Muse 狂三遊戲版 | `blender/muse_alt.py`（＋`muse_moves.py` 狂三與璃音的全部身體動作） | 目前用替代製程的 `art/muse/alt/kurumi-a81/Kurumi-A81-Game.glb`；新版：`blender -b --factory-startup --python-exit-code 1 -P blender/muse_alt.py -- <新的 -Game.glb> assets/models/muse/kurumi-game.glb` → 打包 → `robe_check.py`、`combo_check.mjs`、`game_check.mjs` → `make_cards.py kurumi`。GPT 的 v 系列改用 `blender/muse_game.py`（＋`flintlock.py`）。非官方粉絲創作，僅限非營利研究（見該目錄 NOTICE） |
| 原創女角 霜月璃音 | `blender/rinne/build_rinne.py`（＋`hair.py`、`outfit.py`、`collar.py` 翻領與斗篷上緣、`face.py` 眼睛／眉／嘴／皮膚貼圖、`springs.py` 彈簧骨、`jewel.py` 寶石零件）→ 母檔；`game.py`（＋`staff.py` 法杖與持杖手臂）→ 遊戲版，改動作後跑 `check_staff.py` | 共用 Muse 母模（狂三 v23 Pocket 的通用零件）＋原創眼／髮／服裝，分輪製作，見 `art/original/rinne/README.md`；已是遊戲第 14 位角色 |
| 有機造型工具 | `blender/sdf.py`、`blender/ink_parts.py`、`blender/ink_brush.py` | 距離場建模（一體的頭頸、上衣＋廣袖、手指）、褶裙／披帛、程式畫的水墨圖案；用法看 `build_ink.py` 的 `recipe_qinglian`、`recipe_mobai`。零件自帶權重時骨頭名寫 `"skinned"`；`obj["texel"]` 分配貼圖解析度；LOD 用 `--detail 0.45 --tris 20000 --tex 1024 --color 2048` 直接重建 |
| Q 版公仔（程序化） | `blender/build_chibi.py`（布丁在 `build_pudding.py`、可可在 `build_cocoa.py`，共用工具 `chibi_parts.py`） | `--char pudding|cocoa`；甜點零件（草莓、馬卡龍、擠花、糖霜、蝴蝶結）都在 `chibi_parts.py`；LOD 用 `--detail 0.45 --tris 20000 --tex 1024 --color 2048` 直接重建；受擊動作用 `cp.hit_keys`（大頭後仰要小） |
| 機甲（程序化） | `blender/build_mecha.py`（鐵鷹在 `build_ironhawk.py`、夜梟在 `build_nightowl.py`，硬表面工具 `mecha_parts.py`） | `--char ironhawk|nightowl`；LOD1 用 `--detail 0.45 --tex 1024 --color 2048`（**不要** `--tris`，會壓壞編號）、LOD2 用 `--detail 0.22 --tris 14000 --tex 512 --color 1024` |
| 體素（程序化） | `blender/build_voxel.py`（遊俠在 `build_cuberanger.py`、魔女在 `build_witch.py`，體素工具 `voxel_parts.py`） | `--char cuberanger|witch`；遠景版加 `--lod`；每個零件一個 `Part`（自己的體素格與方向），五官用 `sprite()` 像素圖；圖集滿了就把角色的 `texels` 調小 |
| 場景怪物（程序化） | `blender/build_monsters.py`（燼石衛 `build_golem.py`、霜骨鐮衛 `build_reaper.py`、熔渣鬼 `build_imp.py`、狐面靈 `build_fox.py`、螺甲蟹衛 `build_crab.py`（海螺＝`Conch` 螺線公式：`lift(圈角, 腰圍角)` 給殼上的點與法線，裝飾都沿它排），共用工具 `monster_parts.py`：石塊、裂火、冰晶、破布、毛簇） | `--char golem|reaper|imp|fox|crab --out assets/models/monsters/<id>.glb --color 4096`；遠景版（遊戲用）`--detail 0.45 --tris 20000 --tex 1024 --color 2048`。細部質感：`monster_parts.py` 的 `finish()` 依材質種類自動加（石頭顆粒與細裂、金屬刮痕與暗斑、布的經緯），甲殼與皮用 `pores()`。圖鑑縮圖 `tools/render/make_thumbs.py`（先跑 `render_all.py --char <id>`）。遊戲行為（招式、弱點、倒下）在 `site/js/game/monsters.js`，腦袋是 `ai.js` 的 `MonsterBrain`；改完打包 → `tools/render/monster_check.mjs <輸出夾> <場景>`。頂點記號不能叫 `heat`（Cycles 的保留名稱，永遠讀到 0） |
| 怪物的精英（程序化） | 同上 `blender/build_monsters.py`（炎冠石將 `build_golem_elite.py`、霜冕死王 `build_reaper_elite.py`、熔渣鬼王 `build_imp_elite.py`、緋面狐姬 `build_fox_elite.py`、珠冠蟹王 `build_crab_elite.py`；沿用原怪物的骨架與動作，材質色盤用各檔的 `LOOK`／`mats(**look)`，尖刺與刀刃 `monster_parts.py` 的 `blade`／`spike`） | `--char golem_elite|reaper_elite|imp_elite|fox_elite|crab_elite`；完整 `--color 4096`；遊戲版 `--detail 0.6 --tris 28000 --tex 2048 --color 4096`（緋面狐姬 `--tris 40000`）→ 只打包 `<id>_lod1`。遊戲行為 `site/js/game/elites.js`（`CHIEFS[場景]`；獨門招式寫成 `play` 產生器，由 `lordkit.js` 的 `perform` 執行；`f.warning`＝閃紅預警、`f.open`＞1＝弱點、`f.loose`＝武器離手也有弧光；`ward`／`warded`＝舉著的盾：正面輕擊只剩 1/4、重擊破盾，main.js `_damage`）；改完跑 `monster_check.mjs <輸出夾> <場景> [角色] chief` |
| 場景首領（程序化巨獸） | 同上 `blender/build_monsters.py`（熔鱗飛龍 `build_dragon.py`、九尾天狐 `build_tenko.py`、霜冕鹿王 `build_stag.py`、熔爐巨像 `build_colossus.py`、碧環海魔 `build_kraken.py`（腕足每條 10 節骨頭，姿勢寫成曲線經過的四個點；另建 `--char tentacle`＝單一條靜態腕足，給 `tentacles.js` 用）；共用工具 `beast_parts.py`：額外關節 `rig`、反向運動學姿勢 `Pose`、關鍵姿勢 `film`、四足 `legs`／`gait`、毛束 `lock`、貼面筆觸 `brush`） | `--char dragon|tenko|stag|colossus|kraken`；完整 `--color 4096`；遊戲版 `--detail 0.6 --tris 40000 --tex 2048 --color 4096`（各約 8 分鐘，兩個並行；腕足 `tentacle` 用 `--detail 0.6 --tex 1024 --color 2048`）→ 只打包 `<id>_lod1`。環境變數 `ONLY=head` 只建頭。遊戲行為：規格與腦袋 `site/js/game/lords.js`（`LORDS[場景]`）、招式零件 `lordkit.js`、每隻一檔（`dragon.js`、`tenko.js`、`stag.js`、`colossus.js`、`kraken.js`；冰刺與極光在 `ice.js`；腕足破土、漩渦、墨暗在 `tentacles.js`；規格寫 `needs: [glb…]`＝招式要用的其他模型，會一起預先下載；`seaborn`＝暗流沖不動；`me.open` ＞ 1 時受到的傷害乘上它＝弱點）；改完跑 `boss_check.mjs lord <場景> ["" 或輸出夾] [角色] [招式,招式]` |
| 練習場的稻草教頭（程序化） | 同上 `blender/build_monsters.py`（`build_dummy.py`） | `--char dummy --tris 28000 --tex 1024 --color 4096 --out assets/models/monsters/dummy.glb`（約 6 分鐘）→ 打包 `dummy`。規格、十課與傷害統計在 `site/js/game/training.js`（`LESSONS`、`TRAIN`、`DUMMY`；`game.runMode === 'train'`；模式只在 main.js 的 `this.train` 掛鉤）；改完跑 `train_check.mjs <輸出夾\|""> <場景> [角色]`（可並行）、`train_check.mjs page` 與 `phone`（單獨跑） |
| 水墨（程序化） | `blender/build_ink.py` | `--char mobai|qinglian` |

使用者**拒絕提供** Tripo key 與 HF token → 雲端 HF Spaces（TRELLIS.2 等）不要再要，頁面上標為「未測試」。

## 常用指令
```bash
# 程序化角色（Blender，免費、可控、含骨架+動畫+烘焙貼圖）
blender -b --factory-startup -P blender/build_fantasy.py -- --char anvil --out assets/models/blender/anvil.glb --color 4096
# 角色三個版本的貼圖：完整 --color 4096｜LOD1 --tex 1024 --color 2048｜LOD2 --tex 512 --color 1024（--color＝底色圖，--tex＝其餘；一次最多兩個一起建，每個約 4 GB）
# 截圖（three.js + headless Chromium，與 HTML 頁面同一套打光）
THREE_DIR=/tmp/web/node_modules/three node tools/render/shoot.mjs jobs.json
# 統一截圖（讀 site/data/tools.json，每個模型 5 張）＋ 頁面預覽
THREE_DIR=/tmp/web/node_modules/three python3 tools/render/render_all.py
THREE_DIR=/tmp/web/node_modules/three node tools/render/preview_page.mjs /tmp/out
```
遊戲（第三人稱動作原型）：`site/game.html` ＋ `site/js/game/`（level／actor／player／camera／fx／flames／grass／ai／boss／props／braziers／director／sfx／main），共用 `site/js/viewer.js`。
遊戲只讀 `assets/game/**`（打包過的模型與場景，體積約 1/4）：**重建角色或場景後要再打包**，改完用 `perf_check.mjs` 看三角形與繪製次數：
```bash
(cd /tmp/web && npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp)
PACK_DIR=/tmp/web node tools/pack/pack_game.mjs [名字 …]      # 不給名字 = 全部，約 20 秒
THREE_DIR=/tmp/web/node_modules/three node tools/render/perf_check.mjs magma rinne kurumi,rinne,qinglian,mobai
```
已發布為**另一個** artifact：https://claude.ai/artifact/N97KhyWFhbVv6y3ykHWzUm（更新時傳這個 `url`）；檔案路徑與 repo 相同
（`js/…`、`assets/game/…`，GLB 用 `.glb.b64.txt`；玩家用原模型、對手用 `_lod1`）。對手 AI 在 `site/js/game/ai.js`（`Brain`／首領 `BossBrain`：跳躍重擊與飛彈齊射輪替、半血暴怒；第二首領 `WitchBrain` 巫后：星環、毒沼、瞬移，`WITCH` 在 main.js；新招掃射光束／推進衝撞／六芒星陣／追魂法球在 `boss.js`，改完跑 `tools/render/boss_check.mjs <mecha|witch|lord> [場景]`；熔淵祭壇有自己的首領，見 `lords.js`），只產生輸入、和玩家共用控制器；場景 `LEVELS`（`game.setLevel(id)`，天空／燈光／霧／雪花／冰面 `ice` 來自 level JSON 的 `theme`，`_look()`；冰面打滑 `Level.onIce` ＋ player.js `ICE`），波次設定 `WAVES`（第 4 波首領；`mob` 是場景怪物佔的名額，`MONSTERS` 在 `monsters.js`；`chief`＝由怪物的精英帶隊，佔一個精英名額）、無盡模式 `endlessWave(k)`、遠征模式 `VOYAGE`（八場首領戰走完五張場景，頁面上的數字由它算出；換場 `_travel`；`game.runMode`＝`story|endless|voyage`，一律經 `game.waveAt(k)`；改完跑 `voyage_check.mjs run` 與 `page`、`fuzz_check.mjs voyage <種子>`）與難度 `DIFFS`（`game.diff`，開局時固定）在 `main.js`。
熔岩泉（熔淵）與大硨磲（海宮）在 `site/js/game/traps.js`（位置 `SPOTS`、數值 `CLAM`／`GEYSER`；傷害 main.js `_traps`），模型 `blender/build_traps.py`（`--char clam --detail 0.42`／`--char geyser`，`--char bell --detail 0.7`，都加 `--tex 1024 --color 2048 --out assets/level/<id>.glb`，不要 `--tris`）→ 打包 `clam geyser bell` → `tools/render/trap_check.mjs <輸出夾> <deep|magma|frost|sky> [角色]`。會破的冰面（霜月，`thinice.js`，數值 `THIN`；破洞＝`level.holes`）與梵鐘（雲海，`bell.js`，`BELL`）繼承同一個 `Traps` 類別，main.js 的 `trapsOf` 決定場景用哪一種。
會倒的石柱在 `site/js/game/pillars.js`（餘燼、霜月、熔淵；位置寫在 `KIND`，傷害與時間在 `PILLAR`；從場景網格切出來，重建場景時柱子不要移位）；改完跑 `tools/render/pillar_check.mjs <輸出夾> <ember|frost|magma> [角色]`。
波次之間的「祝福」三選一在 `site/js/game/boons.js`（表格 `BOONS`；main.js 算傷害時問 `this.boons`；加新的只要加一列＋在用到的地方問一次，標題字型的字也要加進 game.html 的 `Noto+Serif+TC&text=`；沒有頁面操作時隨機選一張，`game.askBoon` 可強制）；改完跑 `tools/render/boon_check.mjs <rules|page|phone> [圖片夾]`（page 要單獨跑）。
特寫鏡頭在 `site/js/game/director.js`（`FILM`＝時間；首領登場／最後一擊／爆發／勝負；只在 `game.running` 時介入，無頭測試要 `game.director.force = true`；加首領時補 `LATIN` 副題，名字的字加進 game.html 的標題字型 `text=`）；改完跑 `tools/render/film_check.mjs <輸出夾|""> <場景> [mecha|witch|lord] [角色] [寬x高]` 與 `film_check.mjs page [輸出夾]`（page 單獨跑，約三分鐘）。
怪物圖鑑在 `site/js/game/codex.js`（`CODEX`：每隻的文字與招式表；加怪物、首領或招式時要一起補，縮圖 `site/img/codex/<key>.jpg`）；改完跑 `tools/render/codex_check.mjs <ui|頁,頁> [圖片夾] [寬x高]`。
熔岩場景：`lava.js`（著色器）、`glow.js`（熔岩照亮岩石、銘文明滅）、`nav.js`（對手走橋的尋路，只在 `level.lavaY !== null` 時建立）、`LAVA`（傷害，main.js）、`Level.isLava/isDry/drySpot`。雲海場景共用同一套（`Level.hazard` 是 `lava` 或 `cloud`，傷害 `CLOUD`），雲、水、葉、積雲的著色器與風眼 `Vents` 在 `clouds.js`，風眼與穿雲在 main.js `_wind`（`GUST`、`Player.launch`）。海底場景（`deep`）的光影在 `sea.js`（`seaLit` 會改寫所有受光材質，陸地場景 `uSea.w`＝0 不起作用）、暗流在 `tide.js`（main.js `_tide`／`_swept`）。改操作、介面或戰鬥流程後跑 `tools/render/ui_check.mjs` 與 `tools/render/fuzz_check.mjs <場景> <種子>`（亂按機器人，可並行）。場景或 AI 改動後跑 `tools/render/level_check.mjs <story|chase|lava|tide> [ember|frost|magma|sky|deep] [角色]`（各約一分鐘，可並行，有錯回傳 1）。
形狀檢查：`render.html?...&debug=clay`（灰色標準材質，不看頂點色，凹凸一目了然）。
物理檢查：彈簧骨**一定要在移動中量**：`tools/render/spring_probe.mjs probe.json`（遊戲比例＋世界位移，量擺角／截圖／輸出頂點）；角色進遊戲後跑 `tools/render/game_check.mjs <輸出夾> <id>…`（跑、轉、閃、跳、攻擊、技能，有錯回傳 1）。碰撞體名稱用 `col_soft…`／`cap_soft…` 就不會在靜止時推到布，可以做胖一點（布的鏈間距比手臂寬時必要）。長袍長裙裡的腿腳用 `cap_in_…`（只往外推、整條布鏈一起解；配方 `bc.COLLIDER.update(inside=True, …)`；範例見 `build_ink.py`；掛在裙外的飄帶用 `bc.COLLIDER["extra"]` 加只對它有效的碰撞體）；改完跑 `python3 tools/render/robe_check.py <glb> --clips Run:5.2,Walk:1.4,Idle:0,Jump:0`。名稱含 `_only<鏈名>`（可疊加，如 `cap_softArmL_onlycapelet_onlylock_40`）就只對那些鏈有效；比對的是鏈名**開頭**，`_onlycapeB` 就涵蓋所有 `capeB…`。骨頭名上限 63 字元，太長會被切掉尾端的半徑而失效（建置時會報錯）。
無頭測試：`window.__game.step(1/60, {x, y, sprint, jump, attack, dodge, ult})` 固定步進後 `__game.render()` 再截圖（`__ready` 為 true 時選角畫面已出現；
`__game.newRun()` 開局、`reset()` 回選角狀態）。玩家設定（鏡頭靈敏度／反轉／自動跟隨／震動、音量、畫質 `QUALITY`／`setQuality`）在 game.html 的 `prefs`（`ember.prefs`）。
按鍵（`Input`，main.js）：WASD、滑鼠轉視角（pointer lock，artifact iframe 允許）、左鍵攻擊、右鍵／Shift 閃避（按住 Shift 衝刺）、空白跳、Q 爆發；J／K／L 給只用鍵盤的人。F／中鍵鎖定對手（`setLock`／`_lockStep`／`LOCK`，main.js；鏡頭 `cam.focus`，招式一律打向 `game.lock`；左右甩＝換目標；觸控點對手或按「鎖定」）。遊戲手把在 `site/js/game/gamepad.js`（`Pad` 讀取、`PadMenu` 走選單；按鍵名稱依廠牌），`Input.device` 決定畫面上寫哪一套按鍵；改完跑 `tools/render/pad_check.mjs`。轉向參數 `TURN`（player.js）。玩家的重擊（蓄力 `windup`→`charged`、空中 `plunge`、閃避後 `dash`）在 `HEAVY`（player.js）與 `HEAVY_HIT`（main.js），AI 不會用。E 技能（12 種，每角色一個）在 `site/js/game/skills.js`（`SKILLS`；共用工具 `skillArea`／`later`／`zone` 等在 main.js）。精英對手（`ELITE`／`ELITE_TRAITS`，main.js；波次的 `elites`）也用同一套技能。音效 `site/js/game/sfx.js`（各音效音量 `TRIM`）與配樂 `site/js/game/music.js`（曲子 `SONGS`、情緒 `MOODS`，由 game.html 的 `score()` 每格決定）全部 WebAudio 合成，改完跑 `tools/render/music_check.mjs`；選角卡片圖 `THREE_DIR=… python3 tools/render/make_cards.py [id …]` → `site/img/cards/`（每人取景寫在 `CARDS`）。
HTML 比較頁：`site/index.html`（artifact 片段，無 doctype）＋ `site/js/viewer.js` ＋ `site/data/tools.json`。展示台用遊戲的遺跡（`assets/game/level/{level,props}.glb`、`level.json`，火焰與火盆在 `site/js/ruins.js`）；改頁面或 viewer 後跑 `tools/render/compare_check.mjs`（要先在 `/tmp/web` 裝 `gifenc@1.0.3 fflate@0.8.2`）。
已發布：https://claude.ai/artifact/6mBLUeDnbfMsJm5KmeanMH（更新時傳這個 `url`，不要另開新的）。
比較頁一個版本最多 256 MiB → 放**打包過**的模型：`PACK_DIR=/tmp/web node tools/pack/pack_game.mjs --page [名字 …]` → `assets/web/models/**`（不進 git），以 `assets/models/…` 的路徑上傳（下載時 `site/js/plain_glb.js` 會還原成標準 glTF；改了跑 `tools/render/plain_check.mjs`）。
Artifact 不提供 `.glb` → 模型以 base64 文字檔（`x.glb.b64.txt`）上傳。**兩個線上頁面都用 `tools/publish/`**：先把 artifact 伺服器 `list_files` 的回答存成 `list.json`，
```bash
python3 tools/publish/online.py game|page /tmp/up/game list.json     # 只列出和線上不同的檔案，切成每份 60 MiB 以下的 part1.json…（＝publish_files 的 files），也算出整頁大小（上限 256 MiB）
THREE_DIR=/tmp/web/node_modules/three node tools/publish/online_check.mjs game|page /tmp/up/game   # 只用「線上會有的檔案」實際載入一次；可並行
```
兩頁的封面圖不同：遊戲 `site/thumb.jpg`、比較頁 `site/thumb_page.jpg`（線上都叫 `thumb.jpg`）。

三視圖比對台（`tools/compare/`）：任何設定圖 × 任何 GLB，自動切圖、認方向、對位、量重疊與色差、指出最差的地方；用法與測試看 [README](tools/compare/README.md)。改完跑 `node tools/compare/check.mjs`。

資產實驗室（`lab/`，和角色／遊戲無關，獨立的一套）：先畫三視圖（`sheet.js` 的 `D` 是唯一尺寸來源）→ 用 three.js 程式碼建模（`model.js`）→ 輪廓比對與稽核 → 至少三輪檢討。做新資產前先讀 `lab/README.md`，挑一件做法相近的當起點。 待做的模型與分工在 `docs/lab-models.md`，流程、驗收與合併規則在 `docs/lab-agent-guide.md`；做完跑 `node tools/lab/accept.mjs <id>`。
```bash
node lab/tools/serve.mjs                                    # 本機看頁面：http://localhost:8123
node lab/tools/lab.mjs check|shot|motion|build <id>         # THREE_DIR=/tmp/web/node_modules/three；build 還要 PACK_DIR=/tmp/web
node lab/tools/page_check.mjs <輸出夾> [id …]                # 頁面檢查（改 lab/ui 之後跑）
node lab/tools/lab.mjs publish <輸出夾>                      # 打包成少量檔案，再上傳
```
已發布：https://claude.ai/artifact/KJfdZNQPkyMNsTc1CeEjwj（更新時用同一個 artifact：每件的 `*.js`、`pack.json`、`renders/film.jpg` ＋ `catalog.json`，不要另開新的）。

## 結構
- `config/characters.json` — 角色設定（配色、形狀語言、AI 提示詞）
- `blender/` — Blender 程序化建模/烘焙/匯出腳本
- `tools/free_ai/` — 免費 AI 工具管線（HF Spaces、TripoSR、Hunyuan3D 本機 CPU）
- `tools/render/` — 統一截圖工具
- `site/` — HTML 比較頁（`site/js/viewer.js` 是共用 three.js viewer，含打光預設）
- `assets/models/<tool>/<char>.glb`、`assets/renders/<tool>/`、`results/runs.json`（每次生成的耗時/面數紀錄）

## 動作
所有配方經 `bc.with_base_clips()` 自動帶 Idle/Walk/Run/Jump/Wave/Hit；手臂動作以「手臂自然下垂」撰寫，
`key_rot()` 會依骨架靜止姿勢換成世界軸（A 字站姿也正確）。`render.html?clip=Walk&t=0.5` 的 t 單位是秒。
每位角色有三擊：招式（自己的名字）、`Combo2`、`Combo3`（遊戲的連段；蓄力與下落用第三擊、閃避後用第二擊）。**只改動作不必重建**：配方腳本加 `--clips Combo2,Combo3 --out a.glb,b.glb`（可列任何動作名），
新動作會接進現有 GLB（`blender/glb_clips.py`）。整圈旋身用 `bc.spin(arm, f0, f1, 圈數)`。一根骨頭只能有一種旋轉模式：匯入的四元數動作不要和 `key_rot` 混用（會無聲失效）。改完跑 `tools/render/combo_check.mjs <輸出夾> <id>…`。
武器揮擊弧光在 `site/js/game/trail.js`（`WEAPON`：武器骨頭與刃的起訖點；依尖端速度自動出現）。
招式函式加 `@bc.hit(影格)` 標註命中時間 → 建置時寫進 GLB `animations[].extras.hit`（`set_clip_extras()`），viewer 對打用它觸發受擊。

## 角色貼圖
底色先用兩倍大小烘焙再縮小（反鋸齒），UV 緊密排版。畫在漸窄布條上的圖案要給寬度：`ip.paint_at(obj, uv, wide=ip.widths(rows))`，否則直線會變鋸齒。
頭髮、臉要更清楚就設 `obj["texel"]`（`ap.sharpen_hair` 會把前面的髮束放大）。`--pictures <夾>` 另存圖檔（平常只在 GLB 裡）。手機與低畫質只載入 2048（`viewer.js` 的 `LIMITS.texture`）；卡通與水墨角色在遊戲包裡的 ORM 縮成 512（`pack_game.mjs` 的 `FLAT`）。
改完跑 `texel_check.py <glb>…` 與 `node tools/render/texture_check.mjs <id>…`（電腦／手機各載入多大的圖）。

## 已知陷阱
- Blender：設定 `obj.scale/location` 後要 `view_layer.update()` 才能用 `matrix_world`。
- Blender 4.0 Ubuntu 版沒有 OIDN → `scene.cycles.use_denoising = False`，否則 bake 全黑。
- 貼圖上莫名的灰斑／硬邊陰影＝UV 重疊（前片外側和後片內側共用一塊）→ `split_folds()` 會拆開，`share_texels()` 一律重新排版（`uv_pack.py`）；用 `tools/render/texel_check.py` 量排版是否重疊、每公分幾個像素；減面後碎掉或變方的圓形零件設 `obj["least"]`。
- 無頭截圖（SwiftShader＋多重取樣）在網格邊會有規律小黑點，是軟體繪圖器的假象，不是模型破洞。
- HF ZeroGPU 匿名額度很快用完（`exceeded your ZeroGPU runs limit`）→ 需要免費 HF token。
