# 3d_model_creator

遊戲用 3D 角色開發：用**免費工具**做出兩個角色，並比較各工具的效果。

## 資產實驗室

先畫三視圖，再用程式碼寫成的精細模型：玩具、工程儀控（閥、傳送器）、機械、生物、建築與載具、生活器物。每一件都留著設計過程，很多可以親手操作。

- **直接看**：<https://claude.ai/artifact/KJfdZNQPkyMNsTc1CeEjwj>（私人頁面，用擁有者的 Claude 帳號登入）
- **在自己電腦上看**：裝 Node.js 18 以上，在 repo 根目錄跑下面這行，再開 <http://localhost:8123/>

```bash
node lab/tools/serve.mjs
```

做法、指令與怎麼新增一件：[lab/README.md](lab/README.md)

## Muse 夥伴作品集

時崎狂三為非官方、非營利粉絲創作。[中英文聲明與 v30 三視圖](art/muse/studies/kurumi-v30/) · [v29 髮型](art/muse/studies/kurumi-v29/) · [v28 模型](art/muse/studies/kurumi-v28/) · [v27 模型](art/muse/studies/kurumi-v27/) · [v26 動漫光影](art/muse/studies/kurumi-v26/) · [v25 光影](art/muse/studies/kurumi-v25/) · [v24 模型](art/muse/studies/kurumi-v24/) · [v23 模型](art/muse/studies/kurumi-v23/) · [v22 模型](art/muse/studies/kurumi-v22/) · [v21 模型](art/muse/studies/kurumi-v21/) · [v20 模型](art/muse/studies/kurumi-v20/) · [v19 Pocket](art/muse/studies/kurumi-v19/Kurumi-v19-Pocket.glb)

**當前任務**　[先精修狂三 v5，再由通過版提煉新圖製程](docs/muse-base/README.md) · [v5 原件與參考圖](art/muse/studies/kurumi-v5/)（未通過）

| 作品 | 狀態 | 資產 |
|---|---|---|
| 茶杯夥伴 v2 | 可匯入的原創角色 | [角色 GLB](assets/models/muse/tea-companion.glb) · [茶杯 GLB](assets/models/muse/tea-companion-cup.glb) · [預覽](assets/renders/muse/tea-companion.png) |
| 時崎狂三 v4 | 角色相似度研究，同人建模 | [研究版 GLB](assets/models/muse/kurumi-study.glb) · [參考圖對照](assets/renders/muse/kurumi-reference-comparison.png) |

[製程、驗收與目前限制](docs/muse_companions.md)

![Blender 程序化角色](assets/renders/blender/turnaround_studio.png)

| 角色 | 定位 | 檔案 |
|---|---|---|
| 鐵砧・布蘭（anvil） | 重裝先鋒 | `assets/models/blender/anvil.glb` |
| 翠羽・萊拉（verdant） | 秘法遊俠 | `assets/models/blender/verdant.glb` |

- 設計說明：[docs/character_design.md](docs/character_design.md)
- 進度與交接：[docs/PROGRESS.md](docs/PROGRESS.md)
- 給 agent 的說明：[CLAUDE.md](CLAUDE.md)
- **可玩原型「餘燼遺跡」**：`site/game.html`（three.js 第三人稱動作；14 個角色都能操控，WASD／跳躍／招式，五張場景（黃昏的餘燼遺跡、下雪月夜的霜月古城（結冰水窪會打滑）、熔岩環繞的熔淵祭壇（掉進去會燒傷彈起，也能把對手打下去）、浮在雲上的雲海神苑（踩風眼騰空，掉出島緣會被風送回來）、海底的沉珠海宮（符文發亮時離開水道，暗流會把人沖走，對手也一樣），選角畫面切換），三波對手＋兩種首領（巨型機甲：跳躍重擊、飛彈齊射；巫后：法球星環、毒沼、瞬移；都會半血暴怒）、三段連擊、爆發必殺技、無敵閃避、可打破的陶罐與掉落物、可打翻的火盆（火堆燒對手）、選角畫面、三種難度、無盡模式（每 5 波一隻首領，比誰撐得久）、設定頁（鏡頭靈敏度／反轉、震動、音量）、畫面外對手指示箭頭、主流按鍵配置（WASD＋滑鼠轉視角、左鍵攻擊、右鍵／Shift 閃避、Q 爆發），14 名可操作角色（含 Muse 時崎狂三 A81 非官方粉絲創作，與原創法師霜月璃音），每個角色都有連擊／蓄力／下落／衝刺攻擊與專屬 E 技能（地裂、箭雨、光束掃射、毒沼…12 種），精英對手（會用技能，帶護盾／狂暴／堅甲特性），合成音效、個人紀錄，手機有觸控搖桿）
  - 三波對手：每張場景自己的怪物（遺跡的燼石衛、古城的霜骨鐮衛、熔淵的熔渣鬼、神苑的狐面靈、海宮的螺甲蟹衛（正面有盾，要用重擊打破），各有三招、弱點和倒下的方式；第三波由牠們的精英帶隊，多一招獨門招式）＋其他角色（LOD 版，AI 會追擊、遠程角色會拉開距離射擊）、血條、hit-stop、勝利／倒下結算

  ![遊戲操控](assets/renders/game/controller.png)
  ![戰鬥](assets/renders/game/combat.png)
  ![選角](assets/renders/game/select.png)
  ![閃避](assets/renders/game/dodge.png)
  ![首領戰](assets/renders/game/boss.png)
  ![打破陶罐](assets/renders/game/props.png)
  ![首領飛彈齊射](assets/renders/game/barrage.png)
  ![打翻火盆](assets/renders/game/brazier.png)
  ![會倒的石柱](assets/renders/game/pillars.jpg)
  ![熔岩泉與大硨磲](assets/renders/game/traps.jpg)
  ![會破的冰面與梵鐘](assets/renders/game/ice_bells.jpg)
  ![練習場：稻草教頭](assets/renders/game/training.jpg)
  ![特寫鏡頭](assets/renders/game/director.jpg)
  ![每波之間三選一的祝福](assets/renders/game/boons.jpg)
  ![爆發](assets/renders/game/burst.png)
  ![難度選擇](assets/renders/game/difficulty.png)
  ![無盡模式](assets/renders/game/endless.png)
  ![遠征模式：五張場景、八場首領連戰](assets/renders/game/voyage.jpg)
  ![怪物圖鑑：每一招都會示範](assets/renders/game/codex.jpg)
  ![設定](assets/renders/game/settings.png)
  ![畫面外對手箭頭](assets/renders/game/offscreen.png)
  ![蓄力攻擊](assets/renders/game/heavy.png)
  ![12 種 E 技能](assets/renders/game/skills.png)
  ![精英對手](assets/renders/game/elites.png)
  ![首領巫后](assets/renders/game/witch.png)
  ![場景怪物](assets/renders/monsters/monsters.jpg)
  ![怪物的精英：炎冠石將、霜冕死王、熔渣鬼王、緋面狐姬、珠冠蟹王](assets/renders/monsters/chiefs.jpg)
  ![精英的獨門招式](assets/renders/game/chiefs.jpg)
  ![沉珠海宮的蟹衛與蟹王：旋螺、破盾、突刺、珠沫](assets/renders/game/crabs.jpg)
  ![熔淵祭壇的首領熔鱗飛龍](assets/renders/game/dragon_boss.jpg)
  ![第五張場景：沉珠海宮](assets/renders/game/deep_level.jpg)
  ![雲海神苑的首領九尾天狐](assets/renders/game/tenko_boss.jpg)
  ![霜月古城的首領霜冕鹿王](assets/renders/game/stag_boss.jpg)
  ![餘燼遺跡的首領熔爐巨像](assets/renders/game/colossus_boss.jpg)
  ![沉珠海宮的首領碧環海魔](assets/renders/game/kraken_boss.jpg)
  ![時崎狂三（Muse 研究版）施放刻々帝・七之彈](assets/renders/game/kurumi.png)
- 匯入遊戲引擎：[docs/engine_import.md](docs/engine_import.md)（Unity／Unreal／Godot）
  - Godot 4.4 已實測：骨架、動作、物理骨鏈、卡通渲染（`tools/engine/godot/`，對照圖 `assets/renders/godot_toon_compare.png`）

## 日系動漫角色（原創，卡通渲染）

| 角色 | 定位 | 檔案 |
|---|---|---|
| 蒼嵐・ソラ（sora） | 風之弓手 | `assets/models/anime-blender/sora.glb` |
| 緋槍・カイ（kai） | 炎之槍士 | `assets/models/anime-blender/kai.glb` |

![ソラ](assets/renders/anime-blender/sora_studio_three_quarter.png) ![カイ](assets/renders/anime-blender/kai_studio_three_quarter.png)

程序化建模（`blender/build_anime.py`）：距離場一體的身體與衣物、畫出來的眼睛與髮絲、天使環髮光、百褶裙與長襬；
卡通渲染在即時 shader 端完成（三階色帶＋描邊＋輪廓光，見 `site/js/viewer.js` 的 `setShading('toon')`）。
技術筆記見 `docs/research.md` §5。

## 四種新風格（更精緻的程序化角色）

![四種風格](assets/renders/comparison_styles.png)

| 風格 | 角色（原創） | 腳本 | 重點 |
|---|---|---|---|
| Q版潮玩公仔 | 布丁、可可 | `blender/build_chibi.py` | 9.3／9.0 萬面、一體成形大頭、甜點服裝（草莓、馬卡龍、糖霜、餅乾盾）、裙與披風彈簧骨、眨眼 morph |
| 科幻機甲硬表面 | 鐵鷹 MK-II、夜梟 RX-9 | `blender/build_mecha.py` | 421／437 零件、8.2／9.5 萬面、倒角裝甲＋內嵌面板、液壓桿、握槍的分節手指、鳥翼與羽毛翅膀、編號與隊徽、布尾彈簧骨 |
| 體素藝術 | 方塊遊俠、方塊魔女 | `blender/build_voxel.py` | 8.4／7.9 萬體素（1.5 cm，9.3k／33.9k 面）；每個零件自己的體素格、圖集烘倒角法線與金屬發光、提燈／斗篷／雙辮物理、魔女騎掃帚衝浪、LOD |
| 場景怪物 | 燼石衛、霜骨鐮衛、熔渣鬼、狐面靈、螺甲蟹衛 | `blender/build_monsters.py` | 距離場雕塑：風化石塊與熔火裂縫、骷髏與冰鐮、黑曜石爪的小鬼、白狐面具與三條毛尾、背著海螺拿三叉戟的寄居蟹；3.6–7.2 萬面、單一材質、遠景版、每隻三招 |
| 場景首領 | 熔鱗飛龍、九尾天狐、霜冕鹿王、熔爐巨像、碧環海魔 | `blender/build_monsters.py --char dragon\|tenko\|stag\|colossus\|kraken` | 四足飛龍：距離場身體＋三層鱗片（玄武岩鱗、稜鱗、黑曜石刃）、發光腹甲、五片翼膜、反向運動學動作；10 萬面、48 骨、13 個動作，遊戲裡七招。天狐：一束束有方向的毛片、九條各有彈簧骨的尾巴、注連繩與紙垂；14 萬面、12 個動作，遊戲裡八招。鹿王：會發光的冰晶鹿角、鬃毛、月輪披掛；13 個動作，遊戲裡九招。巨像：一塊塊砌成的石磚身體、會開的鐵門爐膛、太陽王石像的頭 |
| 水墨武俠 NPR | 墨白、青蓮 | `blender/build_ink.py` | 廣袖長袍／齊胸襦裙＋油紙傘、即時水墨 shader（墨色三階＋宣紙＋墨線） |

### 動作（所有角色共用動作庫＋各自招式）

![跑步與招式](assets/renders/stage_actions.png)

| 動作 | 說明 |
|---|---|
| Idle / Walk / Run / Jump / Wave / Hit | `blender/build_character.py` 的 `BASE_CLIPS`，每個程序化角色與 AI 後處理模型自動帶上 |
| 招式 | 鐵砧 Attack、翠羽 Cast、ソラ Shoot、カイ Thrust、布丁 Twirl、可可 Slash、鐵鷹 Aim、夜梟 Snipe、遊俠 Swing、魔女 Cast、墨白 Slash、青蓮 Dance |

競技場選「走路／跑步」時，整組角色會沿場地繞圈（依腿長調整步頻，腳不打滑）：

![繞圈移動](assets/renders/stage_locomotion.png)

選「對打」時同組角色兩兩面對面輪流出招。命中時間是**每個招式各自標註**的（類似引擎的 anim notify），
命中瞬間加上格鬥遊戲常用的 hit-stop（雙方凍結 0.08 秒）、受擊閃白、沿攻擊方向擊退再走回原位：

![對打命中](assets/renders/stage_spar_impact.png)

| 招式 | 命中影格（24 fps） | 依據 |
|---|---|---|
| 鐵砧 Attack | 21 | 錘子由上往下掃過正前方（25 格已到身後） |
| 翠羽 Cast／魔女 Cast | 18／20 | 法術放出後數格 |
| ソラ Shoot | 24 | 22 格放箭＋飛行 |
| カイ Thrust | 15 | 長槍完全伸直 |
| 布丁 Twirl | 20 | 魔杖轉到最高點 |
| 可可 Slash／墨白 Slash／遊俠 Swing | 19／16／15 | 刀刃往下劃過正前方 |
| 鐵鷹 Aim／夜梟 Snipe | 23／28 | 開槍（後座力那一格） |
| 青蓮 Dance | 21 | 轉身四分之一圈時廣袖掃過正前方 |

招式函式用 `@bc.hit(影格)` 標註 → 建置時寫進 GLB 的 `animations[].extras.hit`（秒），LOD 也會複製；
viewer 讀進 `clip.userData.hit`。影格是逐格看 filmstrip 判讀的，不是看關鍵影格數字（之前統一 45%：鐵砧還在舉錘、ソラ 還沒放箭就判定命中）。

遠程招式（弓、狙擊、光束、法術）會射出投射物，飛到對方才命中：

![投射物](assets/renders/stage_projectiles.png)

互動頁的競技場可以直接錄 5 秒影片（WebM）或 4 秒 GIF 下載；命中時命中點會閃光照亮周圍。

### 次級動態（spring bones）

![有無物理對照](assets/renders/spring_bones_compare.png)

披風、裙襬、長髮、飄帶掛在骨鏈上，由 viewer 即時模擬（慣性＋回復力＋重力＋腿部膠囊碰撞），
任何動作都會帶動布料；`render.html?springs=0` 可關閉做對照。實作見 `blender/build_character.py`（`spring()`、
`radial_springs()`、`spring_weights()`）與 `site/js/viewer.js`（`SpringBones`）。

（以下兩段是第一代體素角色的做法與圖片；現在的版本見 `blender/voxel_parts.py`。）

體素魔女的斗篷與長髮也掛上骨鏈。體素原本是「每個體素剛性綁一根骨」，直接綁鏈骨彎曲時方塊之間會裂開；做法：
斗篷／長髮的體素改用**頂點位置**算權重（相鄰體素共用的角點權重完全相同 → 不會裂）、這些面不做 greedy 合併（大面無法彎曲）、
與身體之間保留封閉面（斗篷掀起時看到的是身體表面，不是破洞）；長髮貼在斗篷上，兩者共用同一組鏈 → 不會互穿。
驗證：所有鏈骨各彎 35° 時，可變形區內 1,828 組重合頂點的最大間隙 = 0.0000 mm。

![體素魔女斗篷物理](assets/renders/voxel_witch_springs.png)

手臂動作以「自然下垂」撰寫，`key_rot()` 依骨架靜止姿勢換成世界軸 → A 字站姿的 Q版與 AI 模型也正確；
揮手會依「手臂長／頭長」自動調整（Q版頭大手短 → 側舉）。互動頁的競技場可切換「動作」。

### 動漫臉部陰影（SDF 式）

![臉部陰影對照](assets/renders/face_shadow_compare.png)

卡通渲染時臉部改用「頭部座標＋光線角度」決定明暗分界（類似原神的 SDF 臉部陰影，但完全程序化、不用手繪貼圖），
光線轉動時一條乾淨的分界線掃過臉，不會出現法線造成的碎斑。

### 角色貼圖

![貼圖重做前後](assets/renders/game/textures.jpg)

十位程序化角色（體素與兩位 Muse 系角色本來就夠清楚）的貼圖重新烘焙過，靠近看不再有鋸齒：

- 底色圖 4096，先以兩倍大小烘焙再縮小，所以圖案邊緣與不同材質的交界都是平滑的；其他圖（粗糙度、法線、發光）維持 2048
- 每一塊 UV 重新緊密排版（`blender/uv_pack.py`）：蒼嵐的貼圖從用掉 41% 變成 60%，每公分的像素從 5.5 變成 13.5
- 畫在越來越窄的髮束、披風上的線條改用投影座標，直線不會再變成鋸齒
- 手機與低畫質只載入 2048，記憶體不增加；電腦上每位主角的下載量和以前差不多

怪物、精英與場景首領也用同一套重新烘焙（上排原本、下排現在）：石縫裡的火光原本是斷掉的光點，現在是連續的裂縫。

![怪物貼圖重做前後](assets/renders/game/monster_textures.jpg)
![首領貼圖重做前後](assets/renders/game/lord_textures.jpg)

### 體素 greedy meshing

![greedy meshing](assets/renders/voxel_greedy_compare.png)

### 品質檢查與下載

所有 GLB 都用 Khronos glTF Validator 檢查（`tools/render/validate_gltf.mjs`）：**0 錯誤**；
唯一的警告是 Blender 匯出器把蒙皮網格掛在骨架節點下（各大引擎都能讀）。互動頁的檢查台可直接下載
「GLB＋LOD＋README」zip。

### LOD（手機／遠景）

![LOD 對照](assets/renders/lod_compare.png)

`blender/make_lod.py` 逐零件減面（小零件保留、硬表面先平面溶解），每個角色有 LOD1（1.5 萬面）與 LOD2（約 6 千面），
骨架、動作、物理骨鏈都保留。

## 免費工具比較（全部本機 CPU、$0、不需帳號）

![比較](assets/renders/comparison_studio.png)

| 做法 | 類型 | 面數 | 貼圖 | 骨架 | 每隻耗時 |
|---|---|---|---|---|---|
| Blender + Python | 程序化建模 | 21k / 24k | 2048 烘焙 PBR | 19 骨 + 動畫 | 48–89 秒（建置） |
| Hunyuan3D-2mini + Blender 後處理 | AI + 自動後處理 | 20k | 2048 烘焙 | 19 骨 + Idle | ~2 分鐘 |
| Hunyuan3D-2mini | 圖 → 3D | 40k | 頂點色（投影） | 無 | ~2 分鐘 |
| TripoSR + Blender 後處理 | AI + 自動後處理 | 20k | 2048 烘焙 | 19 骨 + Idle | < 1 分鐘 |
| TripoSR | 圖 → 3D | 68k–84k | 頂點色 | 無 | 25–50 秒 |
| Shap-E（OpenAI） | 文 → 3D | 88k–102k | 頂點色 | 無 | 11–19 分鐘 |

概念圖：LCM-Dreamshaper-v7（本機 CPU，~40 秒/張）。互動比較頁：`site/index.html`（已發布為 claude.ai artifact，見 `docs/PROGRESS.md`）。
未測試（需帳號）：TRELLIS.2、Hunyuan3D-2.1、Stable Fast 3D、FLUX.1（需免費 HF token）、Tripo API（付費）。
