# 資產實驗室

先畫三視圖，再用程式碼寫出模型，最後拿模型的輪廓回頭對圖。每個資產都把**整個設計過程**留在自己的資料夾裡，讓下一個 agent 能照著做出效果相近、題材不同的模型。

## 怎麼看

| 方法 | 怎麼做 |
|---|---|
| 直接點開（手機也可以） | 已發布的頁面：<https://claude.ai/artifact/KJfdZNQPkyMNsTc1CeEjwj>（私人頁面，用擁有者的 Claude 帳號登入才看得到；要給別人看，在頁面右上角 Share 開啟） |
| 在自己電腦上 | 裝 Node.js 18 以上，在 repo 根目錄跑 `node lab/tools/serve.mjs`，開 <http://localhost:8123/>。不用安裝套件，但要連網（three.js 從 CDN 載入）。直接用檔案總管雙擊 `index.html` 會是空白，瀏覽器不允許 |
| 放進 Blender／Unity／Godot | `lab/assets/<id>/<id>.glb`；引擎不支援壓縮格式時用 `node lab/tools/lab.mjs glb <id> out.glb` |

頁面上可以：拖曳旋轉、滾輪縮放；直接點模型上的零件操作它，或用右邊「操作」的按鈕；「檢視」有對齊三視圖、拆開、剖面、灰模；「零件」說明每一塊怎麼做；下面一排圖是製作步驟，點了模型就回到那一步；再往下是三視圖比對、決策、每輪檢討、心得與程式碼。

- 做法來自 Carplay 專案的程式碼車。差別：那邊後期的三視圖是從程式碼反推畫出來的，只能當插圖；這裡**圖是源頭**，模型讀圖上的數字，再由 `check` 比對輪廓，所以圖和模型會互相抓錯。

## 一個資產的資料夾

```
lab/assets/<id>/
  sheet.js      三視圖。匯出 D（所有尺寸）與預設的 sheet（用 D 畫出來的圖）    ← 先寫這個
  model.js      build({ detail }) → Model。尺寸一律從 D 讀，不要另外抄數字
  asset.json    名稱、構想、決策、每一輪的檢討、給下一個人的心得
  history/      r1.jpg、r2.jpg …：每一輪檢討時的真實截圖（不可事後補做）
  sheet.svg renders/ stats.json <id>.glb     由 `lab.mjs build` 產生，不要手改（GLB 已壓縮；要給引擎用的未壓縮版：`lab.mjs glb <id> out.glb`）
```

每個資產只動自己的資料夾，所以多個 agent 可以同時做。`lab/catalog.json` 由 `lab.mjs index` 產生。

## 流程

1. **構想**：選真實存在的東西，查好真實尺寸。寫下「這個東西讓人一眼認出來的三個特徵」，後面所有取捨都為這三點服務。
2. **三視圖**（`sheet.js`）：`node lab/tools/lab.mjs sheet <id> out.png`，看圖、改圖，改到圖本身就好看、比例正確為止。圖上不對的地方，模型一定也不對。
3. **粗形**：`m.block(...)` 用基本形擺出體量，跑 `check`，三個視圖的 IoU 先到 0.85 左右。
4. **主體**（`step: 'form'`）：決定七成觀感的那一兩塊大曲面。用灰模看（`steps`），不要急著上材質。
5. **零件**（`'part'`）→ **細節**（`'detail'`）→ **材質**。
6. **檢討**：每一輪都截圖存進 `history/`，寫下看到什麼問題、改了什麼。至少三輪。
7. `node lab/tools/lab.mjs build <id>`，全部產物一次生成。

## 指令

```bash
node lab/tools/lab.mjs sheet   <id> out.png          # 畫三視圖
node lab/tools/lab.mjs check   <id> out.png          # 輪廓 IoU（紅：圖有模型沒有；藍：模型有圖沒有）＋ 稽核 ＋ 面數
node lab/tools/lab.mjs views   <id> out.jpg          # 上排圖、下排模型，同比例
node lab/tools/lab.mjs shot    <id> out.jpg '{"az":35,"el":16,"zoom":2,"at":[0,100,0]}'     # 一張；給陣列就拼成一張（最多三欄）
node lab/tools/lab.mjs turn|steps|explode|motion|close <id> out.jpg
node lab/tools/lab.mjs build   <id>                  # 產生資料夾裡所有產物
```
`shot` 的欄位：`az` 方位（0 = 正面，90 = 物體的左側 +x）、`el` 仰角、`zoom`、`at` 看向哪裡（模型單位）、`step`、`clay`（true = 灰模）、`explode` 0..1、`motion`＋`t`、`only`／`hide`（零件名稱陣列）、`backdrop`（paper／slate／night）、`label`。加 `--fast` 省掉環境遮蔽與超取樣，抓問題時用。
需要 `three@0.170.0`（`THREE_DIR`，預設 `/tmp/web/node_modules/three`）、Playwright、中文字型（`apt-get install fonts-noto-cjk`）。

## 座標與視圖

+y 向上，**正面朝 +z**，物體的左側是 +x，單位由 sheet 的 `unit` 決定（mm／cm／m），底部放在 y = 0。

| 視圖 | 相機 | h（向右） | v（向上） |
|---|---|---|---|
| front | +z | x | y |
| side | −x | z（正面朝右） | y |
| top | +y | x | −z（正面朝下） |
| top，`topAlong: 'z'`（長條物體，配 `layout: 'long'`） | +y | z | x |

`sheet.js` 的筆：`shape`（直邊封閉）`blob`（平滑封閉）`line` `curve` `path` `rect` `circle` `ellipse` `mirror` `at`（區域座標）`dim`（尺寸線）`note`（引線註記）。樣式 `{ f: 填色, s: 線色, w: 線寬px, t: 真實粗細（繩、桿、樹枝）, sil: false（不算輪廓） }`；顏色可寫 palette 的 key。有填色或有 `t` 的圖形都算進輪廓。

## 工具箱（`lab/kit/`，用法在每個函式上方的註解）

| 做法 | 函式 | 適合 |
|---|---|---|
| 放樣 | `loft`、`surface`、`grid`、`table`（讀圖上的站位表，不過衝）、`spline` | 船殼、琴身、鞋、花瓣 |
| 帶厚度的面 | `shell` | 帆、葉、布、碗 |
| 車削／線腳 | `lathe`、`mould`（沿任意輪廓的車削）、`cyl` | 旋轉體、底座、箱體 |
| 擠出 | `extrude`、`flat`、`roundPoly`、`rrect` | 板件、齒輪、招牌 |
| 掃掠 | `sweep`（變徑、任意截面、封閉、扭轉） | 管、繩、鬚、枝、縫線 |
| 距離場 | `sdf.*`、`sdfMesh`；`castMesh`（保留銳邊） | 軟的、融在一起的、不規則的；鑄件 |
| 陣列 | `instances`（一次繪製）、`mat4`、`aim` | 瓦、鱗、葉、鉚釘、按鍵 |
| 貼著表面 | `frameAt`、`hit`（射線找落點） | 縫線、裝飾、吸盤 |
| 變形 | `warp`、`tint`（頂點色）、`xf`、`noise` | 起伏、漸層、做舊 |
| 骨架 | `skinned(geometry, material, 關節點列)` | 觸手、尾巴、鰭 |
| 貼圖 | `texture`、`pixels`、`canvas`、`bump`、`normals`、`wood`、`height.*` | 全部程式畫，不用圖檔 |
| 材質 | `mat.*` | MeshPhysicalMaterial 的薄包裝 |

`m.part(name, { zh, step, tech, explode, note, at }, ...objects)` 登記零件；`tech` 寫這塊怎麼做的，頁面會顯示。`m.motion(name, { zh, period, loop }, fn)` 登記動作，**只能動節點或骨頭的位移／旋轉／縮放**，才能烘成 GLB 動畫；`fn(0)` 要等於 `fn(period)`。

剖面檢視：頁面與 `shot` 都能切開模型（`"section":{"axis":"x","at":0}`，切掉 + 側，`flip` 反向），在 `asset.json` 寫 `shots.section` 就會產生剖面圖。要切得乾淨：零件是**封閉實體**、內孔是真的（`lathe` 走完外側再走內側），面與面之間留 0.1～0.2 mm 不要重合；軸、螺栓、球在 `m.part` 加 `whole: true` 就不剖（製圖慣例）。

範例：[`assets/gramophone/`](assets/gramophone/)（放樣、車削、掃掠、線腳、貼圖、兩個動作，全部用到）。

## 硬性規則

- 只用程式碼。不下載模型或圖片，不用 `Math.random`（用 `rng(seed)`），不寫自訂 shader（匯不出去）。
- 原創或泛用造型。不放真實品牌、商標、受保護的角色。
- 預設精細度 5～25 萬個三角形，GLB 不超過 8 MB；`detail` 要真的能降面（段數都經過 `m.n()`）。
- 尺寸只存在 `D` 一處。改設計就改 `D`，圖和模型一起變。
- `check` 的稽核要乾淨，三個視圖 IoU ≥ 0.90（細桿、樹葉、索具為主的可以低一點，但要在 `lessons` 說明原因）。**IoU 只證明模型照圖做，不證明好看**；好不好看靠截圖自己看。
- `history/` 是真實過程。沒看過的圖不要寫進檢討。

## 真的能動

標準：**機構照真的方式運作**，不是擺姿勢。齒輪有正確齒比，鎖扣先放開才能打開，球照重力走，狀態會停在使用者留下的樣子。

| 寫法 | 用途 |
|---|---|
| `m.motion(name, { zh, period, loop, trigger, runs, sounds, hint }, (t, run) => …)` | 一段會自己跑完的過程。`trigger: 'Knob'` 讓使用者直接點那個零件啟動；`runs: 6` 讓每次結果不同（扭蛋）；`loop: false` 會停在最後的樣子 |
| `m.control(name, { zh, part, kind, time, when, why, sound, sound2, names }, (v, values) => …)` | 用手操作、狀態會留著的零件。`toggle` 開關、`press` 按住、`step` 一格一格轉（滾輪）、`slide` 推拉。`when`／`why` 是互鎖（先開蓋才能換配重） |
| `m.play({ zh, keys }, (dt, { keys, pressed, values }) => …)` | 要一直自己跑的東西（螢幕上的遊戲、模擬）。只在頁面裡，不進 GLB |

- 模型裡的小螢幕在手機上看不清。`play` 的 tick 回傳 `{ kind: 'tell', text: '狀態\n讀數', tone: 'ok'|'warn'|'bad' }`，頁面就用正常字級寫在畫面左上角（範例：`lt`）
- `fn(0)` 一定是靜止姿勢。`control` 可以改自己材質的 `emissiveIntensity`（燈、LED），頁面看得到，GLB 不會有。
- 要跑物理的（彈珠、落下的扭蛋、散落的積木）：在 `build()` 裡用固定步長、固定亂數種子先算好軌跡存成表，動作只查表，這樣可以倒帶、可以匯出、每次都一樣。
- `asset.json` 寫 `"open": { "motion": "Build", "t": 0 }`，頁面會停在那個動作的開頭等人按（例：散落一桌的積木）。
- 聲音在 `kit/sound.js`，全部合成：`click clack snap ratchet coin pop thud slide whirr beep note`。
- 截圖：`"motion":"Get","t":3,"run":2`、`"set":{"Lid":1}`、`"live":2,"keys":["ArrowRight"]`；`motion` 指令會把每個控制與動作都拍一輪；個別鏡頭寫在 `shots.motion`、`shots.control.<名稱>`。按鈕與開關第一次按下時頁面會飛到那個鏡頭；按壓型（`press`）預設不飛（遊戲機按鈕會把畫面帶走），要的話加 `"go": true`。
- 長動作讓鏡頭跟著走：`asset.json` 頂層寫 `"cues":{"Turn":[{"t":0,…鏡頭},{"t":3,…}]}`，到那一秒就滑過去；使用者一拖動畫面就停止跟拍（範例：`gacha`）。用鍵盤玩的東西寫 `shots.live`，第一次按鍵鏡頭就靠過去（範例：`typewriter`）。
- **做完一定要在真的頁面上玩一遍**：`node lab/tools/play_check.mjs <id> out.jpg '[{"press":"投進去"},{"until":"…"},{"shot":"…"}]'`，步驟寫法在檔頭。只在 Node 裡跑規則，看不出鏡頭、按鈕字樣和點不點得到的問題。

## 分類

`asset.json` 的 `category` 六選一：`玩具與電玩`、`工程儀控`、`機械`、`生物`、`建築與載具`、`生活器物`。頁面依分類排列，`order` 決定分類內的順序。

## 工程儀控

閥件與儀表用 `K.eng`（`kit/eng.js`）：`flange`（ASME B16.5 150／300 磅，真的內孔與螺孔）、`bolting`、`pipe`、`thread`、`hexNut`、`hexBolt`、`capScrew`、`tubing`、`tubeFitting`、`cableGland`、`conduitPlug`、`nameplate`、`transmitterHead`（雙艙傳送器表頭，含螢幕）。不要各自重做法蘭。

`asset.json` 多一段 `engineering`，頁面會顯示成規格表與 P&ID 符號：
```jsonc
"engineering": {
 "code": "CV", "tag": "FCV-101",             // code：PT TT TW CV XV FE FT LT CMF（科氏） PSV P（泵），決定 P&ID 符號
 "reference": "Emerson Fisher easy-e ED＋667 同級（外形參考，非原廠圖）",
 "specs": [["口徑／等級", "NPS 4，Class 300 RF"], ["失效位置", "FC"]],
 "dims": [{ "name": "面對面", "value": "368 mm", "basis": "標準", "source": "ISA-75.08.01" }],   // basis：標準｜查證｜估計
 "standards": ["ASME B16.5"], "notes": ["選型或安裝時要注意的事"]
}
```
`basis` 要誠實：查不到就寫「估計」。這些模型用於展示、教學、配置示意；**不能當製造或採購圖**。品牌只在 `reference` 提到，模型上不放商標。

## 常見的「看起來像玩具」原因

| 看到什麼 | 原因 | 改法 |
|---|---|---|
| 像積木 | 零件都是方塊和圓柱 | 主體用放樣或線腳，截面沿長度變化 |
| 塑膠感 | 整塊同一個粗糙度 | 加 `bump`、頂點色漸層、不同材質並置 |
| 邊緣假 | 稜邊完全銳利 | `bevel`、`mould` 的小斜面；稜邊的高光是真實感的來源 |
| 飄 | 零件之間沒有接合 | 補接環、螺絲、插槽、接觸處的厚度 |
| 空 | 大面積沒有第二層尺度 | 每個大面加一層中尺度（線腳、縫、筋），再加一層小尺度（鉚釘、紋理） |
| 髒亂 | 細節平均撒滿 | 細節集中在一到兩個焦點，其他地方留白 |

## 做過的人留下的經驗

**形體**
- 有外殼的東西（甲蟲、鎧甲、車殼）：先做一整張完整曲面，再用座標裁成片，每片邊緣往內捲一點點。接縫比任何線條或貼圖都清楚。例：`beetle/plates.js`
- 疊在一起的東西不要手動擺高度：留一張高度場，每一層先讀、再寫回去，接觸、下陷、垂掛會自己出來。例：`burger/layers.js`
- 要銳利的折痕，讓網格線對齊花紋，不是加密網格。例：`sofa` 的 `tuftGrid`
- 長而對稱的殼體用「縱線 × 站位」的表。例：`junk` 的 `hull()`
- 多支分岔的軟體：主體用距離場，細長的肢用放樣，兩邊共用同一個皮膚顏色函式，接縫就看不出來。例：`octopus`
- 樹、珊瑚、血管：骨架手畫，細枝用規則長。圖和模型呼叫同一個產生函式。例：`bonsai/grow.js`
- 會自己變化的機器（液位、壓力、轉速）：先寫一個不含 three.js 的 `physics.js`，累積狀態只有一個 `step()`；手動、動作、截圖、`check.mjs` 都呼叫它，操作順序錯了自然得到真的後果。例：`lt`、`psv`、`pump`
- 遲滯（起跳與回座、開與關）不要寫兩個門檻，寫力平衡；反覆跳、顫振會自己出現。例：`psv/physics.js`
- 有轉向的機器只定義一個旋轉角，渦殼、葉片、水流、箭頭都從它推出來。例：`pump`
- `check.mjs` 要量完成的網格，不要重算同一條公式。`pump` 因此抓到水量假設錯一倍、拆檢時切進泵殼 8 mm
- 衝壓鈑金：網格線沿著折線走，法線用公式算，不要從網格平均。例：`cmf/case.js`
- 鑄件（圓角要軟、加工面要銳利）：距離場 ＋ `K.castMesh`（每格放在切平面的交點上）。流道只寫一次：先從鑄件扣掉，再縮一點當流體，剖面就不會漏縫。例：`cv/cast.js`、`pt/parts.js`
- 圓柱側面開孔不必布林運算：孔緣到矩形放樣成一片，孔壁沿用同一組角度。例：`fe/machine.js` 的 `drum`、`holeWall`
- 公螺紋和母螺紋用同一個螺旋函式切，剖面與旋開的動作才會一致。例：`tt/parts.js`
- 圖、孔、零件、光束都從同一張路徑表產生。例：`ft` 的 `D.paths`
- 一堆會互相接觸的零件：設計規則先寫成程式檢查（不重疊、有支撐、全部連通），通過才開始畫。例：`bricks/plan.js`

**材質**
- 顏色和深淺從同一個函式算（木紋、肉縫、樹皮），只有濕的地方才亮。比調任何材質參數都有用
- 皺褶裡出現灰亮是天空反射；同一張圖同時當 `aoMap` 和 `clearcoatMap` 就會消失
- 直立的鏡面小平面會照到深色地板；法線往上偏 0.35–0.45，寶石才會閃，不必用 `transmission`
- 逐像素雜訊很慢：先算 360–420 px 再放大，肉眼看不出差別。建模時間目標 5 秒內

**動作**
- 所有會動的零件用一個 `pose(參數)` 函式決定位置。動作結束一定回到原位，手動控制可以疊加
- 凹陷只把骨頭往下移，亮面不會變，看起來像沒動；外圈的骨頭要跟著斜
- 兩端都會動的繩子：做一條單位長度的繩，每一刻對準兩端再拉長
- 每個控制單獨檢查一次：後翅穿過闔上的鞘翅就是這樣抓到的
- 有物理的動作先算成表再播，拖時間軸才會對。模擬的物件要在還在滑動時就導向目標，不要最後才硬拉過去。例：`gacha`、`bricks/fall.js`
- 第 k+1 次一定從第 k 次結束的樣子開始；用程式比對節點位置，不要用眼睛
- 動作和控制都改同一份狀態、呼叫同一個 `apply(state)`；值是 0 的控制不要寫入姿勢，會和播放中的動作打架。例：`fe`、`mouse`
- 起始角度已經在 `rotation` 裡的東西可以直接 `+=`；歸位會還原你寫下的角度（以前從四元數還原，超過 90° 的會反著轉）
- 工程類最後一輪用「現場檢查」的角度看：牙數夠不夠、扳手進不進得去、順序錯了擋不擋。例：`tt` 因此多了兩牙

**工具的坑**
- `orient()` 翻面時會一起把法線反過來；自己寫的法線要在它之後才設
- `lathe` 的輪廓要由下往上寫，反過來整件會內外顛倒而且沒有警告
- `sdfMesh` 的貼圖座標全是 0，要先套 `K.boxUV`；凹凸很大的面用 `boxUV` 加法線貼圖會出現指紋狀的線
- `castMesh`：壁厚小於約 1.7 格會破洞而且沒有警告；加工面落在格子中間也會。大件可用較快的 `pump/mesher.js`，對齊格線的做法在 `psv/cast.js` 的 `fit()`
- 頁面每一格都會呼叫 `model.reset()`：計時、警告、模擬狀態不能在那裡清掉。不循環的動作播完會停在最後一格，要由 `play` 接手
- 看到奇怪的線：先用 `only` 單獨畫那個零件，再決定怎麼修；不要直接猜
- GLB 的動作每秒取樣 20 格；東西跑得快（一格走超過自己的大小）就寫 `m.motion(…, { fps: 60 })`，不然會切角（滾珠的環圈）
- 會撞、會滾、會飛的東西先算好路徑，再放支架，每根支架用程式量離路徑多遠
- 走路先固定支撐腳，再從腳往上推身體，腳才不會滑（鐵皮機器人）；量法是逐格取靴子的世界座標
- 暫停要存成時間偏移量，姿勢和聲音都減掉它，放開才會從同一個音接著走（水亭音樂盒）
- 可拆的東西先印出每個散件的落地範圍、確認不重疊，再做組裝動畫（電玩機台）
- 頁面看不到模型時會暫停；`live` 裡條件改變時，頁面會自己更新按鈕，不必另外戳它
- 自己寫的網格先算有號體積：負的就是內外翻了，看起來會像髒污或穿模（球鞋的鞋帶底面全黑就是這樣）
- `K.sweep` 沒給 `seg` 會重新取樣成約 6 倍的點，面數會突然暴增
- 開窗、剖面之前先確認主視角看得到裡面的主角；讀數牌放在它說明的東西旁邊
- 俯視的重疊率常被底座撐高，不代表主體對了，要看正面和側面

## asset.json

```jsonc
{
 "name": "留聲機", "en": "Morning-glory gramophone", "category": "機械", "kind": "古董機械", "order": 1,
 "backdrop": "slate",                       // paper 適合深色物體，slate 通用，night 適合玻璃、金屬、發光
 "tagline": "一句話說它特別在哪裡", "technique": "最核心的做法（卡片上的標籤）",
 "brief": "做什麼、為什麼選它、真實尺寸的依據",
 "features": ["讓人一眼認出來的三個特徵"],
 "decisions": [{ "q": "遇到的抉擇", "a": "選了什麼、為什麼" }],
 "rounds": [{ "title": "第一輪", "image": "history/r1.jpg", "found": ["看到的問題"], "fixed": ["怎麼改"] }],
 "lessons": ["換一個題材也用得上的心得，具體到數字或函式"],
 "reuse": [{ "want": "想做什麼變體或同類物件", "how": "改 D 的哪個數字、換掉哪個函式" }],
 "shots": { "hero": { "az": 32, "el": 14 }, "close": [{ "az": 40, "el": 34, "zoom": 2.6, "at": [30, 200, 40] }], "explode": {}, "motion": {} }
}
```
`score` 由沒參與製作的人評，不要自己打分數。
