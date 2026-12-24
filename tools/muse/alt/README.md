# tools/muse/alt：替代製程工具

用於 [狂三製程審查](../../../docs/muse-base/audit/kurumi-method-review.md)。所有程式都只讀取 `art/muse/studies/`，不改 GPT agent 的檔案。

| 檔案 | 作用 |
|---|---|
| `run.sh` | 一鍵流程：切圖 → 生形 → 投影 → 渲染 → 評分 → A2 混合 → A3 貼圖烘焙 → A4 綁骨與動作檢查 → A5 頭部重新上色 → A6 換上 A1 的頭飾與頭髮 → A7 用剪影削切 A1 頭髮 → A8 先把 A1 擬合到剪影再削切 → A9 頸部改成放樣曲面並投影上色 → A13 換種子生成，依擬合後 IoU 挑一個走 A8–A9 → A14 雙馬尾加彈簧骨並檢查動作 → A15 雙馬尾依斷面重建成髮束 → A18 換成 v30 的手並依側面參考圖擺臂 → A19 手改成參考圖的膚色 → A20 雙馬尾改成擬合三視圖剪影的細髮束 → A21 髮束貼圖改成夾邊取樣 → A22 右半身用鏡射的側面參考圖上色 → A23 右側的頭髮與頭飾也用鏡射上色、頭髮烘焙排除臉部 → A24 臉部膚色改成參考圖的臉色 → A25 頭髮烘焙的備援色只用頭髮色（另測逐頂點投影臉色）→ A26 v30 的頭往後對準參考圖側臉 → A27 臉色改用逐頂點投影 → A28 臉旁垂下的髮束與緞帶 → A29 領結的緞帶尾、上胸推回側面輪廓後重烤 → A30 臉旁融合塊推回帽簷、側面蝴蝶結放樣 → A31 馬尾根部以上固定在頭骨 → A32 立體肩帶 → A33 重做脖子與立體項圈 → A34 立體的胸前蕾絲 → A35 修正胸部深度 → A36 立體的袖口荷葉邊與蝴蝶結 → A37 髮束與緞帶的彈簧骨 → A38 前臂、綁帶與袖口（設定 `V30_BUNDLE` 時也渲染並評分混合版） |
| `mv_inputs.py` | 從三視圖切出 `front`／`left`／`back` RGBA。用背景差分，只補小洞，保留髮與手臂之間的空隙 |
| `hy_mv_local.py` | Hunyuan3D-2mv turbo，CPU。`diffuse` 和 `decode` 分兩個行程跑，避免 15 GB RAM 不足。`diffuse` 後面可加種子與步數（預設 1234、5 步） |
| `project.py` | 用剪影 IoU 搜尋上軸、朝向與鏡射，再以 z-buffer 判斷可見性，把三視圖投影成頂點色。`PROJ_POWER`、`PROJ_GRAZE`、`PROJ_ERODE` 控制視角權重 |
| `to_glb.py` | 轉成 v30 座標系（腳底 y=0、身高 1、面向 +Z），可選減面 |
| `plain.js`、`shoot.cjs` | 用和 v30 `portrait.js` 相同的正交鏡頭截圖（640×720）；`plain.js` 不打光，頂點色或貼圖的數值直接輸出。鍵值後加 `@動畫:秒` 可凍結動畫影格（需要 `plain.js`） |
| `poseboard.py` | 動作檢查圖：多個模型的同一組動畫影格 |
| `evaluate.py` | 原封不動複製 v30 `audit.py` 的 `register`／`ext`／`mask`，另加全身 IoU、CIELAB 色差、SSIM，並分頭部與身體計算。`--align`（A17）另把裁切框在 ±6 px 內橫移到深色遮罩 IoU 最高處再評一次，寫在 `aligned`；v30 的對位在側面偏 3–4 px，預設輸出不變。`--hands`（A19）另算手部色差：第 260–420 列兩邊都是膚色的像素；`--mirror 遮罩`（A22）另評 `mprofile`：yaw −90° 的渲染左右翻轉後對參考圖側面，有 `mprofile_nohair.png` 時另算 `body`（藏頭髮的鏡頭、參考圖頭髮遮罩外、第 150 列以下）；`--mirror-tails 遮罩`（A23，`mirrormask.py --meshes "A20 tail strands"`）有 `mprofile_notail.png` 時另算 `head`（藏雙馬尾的鏡頭、參考圖雙馬尾遮罩外、第 150 列以上）；`--face 遮罩`（A24，`facemask.py`）另算 `face`：遮罩內色差、參考圖皮膚像素的色差與平均色、兩邊都是皮膚的「重疊皮膚」色差與平均色。注意：人物剪影用「和渲染背景 (215, 206, 208) 的 RGB 距離 > 36」判斷，參考圖的膚色只差 37.8，淺色的臉會被當成背景（A24）。A28 起每組分數另有 `deltaE_union`、`deltaE_union_head`：在兩邊人物的聯集上算色差（背景都換成同一個灰），缺的、多的幾何都算；原本的色差只算兩邊都是人物的像素，新加的正確幾何只要顏色不完全對就會拉高它 `--box 名稱:視角=x0,y0,x1,y1`（A29）加上裁切框內一小塊的聯集色差與 IoU。`--camera`（A41）用已知的鏡頭位置對位，寫在 `camera`：`aligned` 用外框對位，模型會低 0.5–1 px，輪廓改變時左右也會跳，之後以 `camera` 為準；需要 `REFVIEWS_FEET` |
| `refviews.py` | 三視圖共用工具：背景與取樣遮罩、腳底對位、逐三角形深度、雙線性取樣、三視角加權取色（`reproject.py` 和 `bake.py` 共用）。`load(mirror=遮罩)`（A22）另加 yaw −90° 的鏡射側面 `mside`：側面那段左右翻轉接在畫布右邊，遮罩內的像素不取。環境變數 `REFVIEWS_FEET`（A36）指定減面前的網格做腳底對位，零件就不會隨每次減面移動。座標慣例：`load()` 的 `top`／`bot`／`cx` 以像素中心為整數；要用像素邊緣的座標（裁切、放大、描邊）時先過 `edges()`（A41），不要自己加減 0.5 |
| `reproject.py` | A2 用：重新投影 A1 身體的顏色。可見性用整個 A1（含雙馬尾）的逐三角形 z-buffer；背景判斷同時看亮度與色相（淺膚色和灰背景的 RGB 距離只有 41–66，但膚色偏暖）。`--views` 可做留一驗證；`--exclude 遮罩.png`（A18）不從遮罩內的像素取色；`--views front,side,back,mside --mirror 遮罩.png`（A22）加上鏡射的側面，`--mirror-gain` 是它的權重倍數（測過，維持 1） |
| `hybrid.py` | A2／A3／A4 用（身體可為頂點色或 `bake.py` 的貼圖 GLB）：保留 v30 頭部（骨架、眨眼、髮束）與 A1 身體，換上參考圖高度與顏色的頸圈，清掉未用物件。`--skin` 會從 v30 身體轉移權重，以沿表面擴散的肢體分區避免手和裙子互相拉扯。`--hair` 放進 A1 頭髮（`hair.py`＋`bake.py` 的貼圖 GLB，整塊綁在 `head` 骨），取代 `--hair-replaces` 列出的 v30 網格。`--hair-clearance` 把穿出 A1 頭髮的 v30 頭殼與頭皮髮往內收（A7 用 2 mm；`--hair-clearance-deg` 是判斷頭髮蓋住頭殼的錐角，預設 2°，A26 用 5°）。`--head-dz`（A26，用 −0.009）只把 v30 的頭部網格沿 z 移動、骨架不動，讓側臉對到參考圖：`--head-dz-taper` 列的網格（預設瀏海）只在 `--head-dz-taper-y` 以下移動，`--head-dz-neck` 才連脖子一起移，原本躲在臉後、移動後會露出來的 A1 頭髮跟著臉移。輸出通過 Khronos glTF Validator |
| `bake.py` | A3：減面、xatlas 展 UV，並把三視圖逐貼圖像素烘焙進 JPEG 貼圖；三個視角都看不到的像素，用已補好的頂點色內插。`--views` 可只用部分視角（留一驗證）；`--blend` 是頂點色後備的權重，`--power` 是視圖權重的次方（A10 測過，維持預設）。`--select mrf` 改成每個面只選一張圖（`texsel.py`），`--guard` 是遮擋邊緣的安全帶（A16 測過，都不採用）；`--report` 輸出取色比例；`--exclude 遮罩.png`（A18）、`--mirror`／`--mirror-gain`（A22）同 `reproject.py`；`--fallback-hair`（A25，頭髮用）先把偏黃或淺色不紅的來源頂點色沿網格用相鄰的頭髮色填回，再當看不到的像素的備援色。需要 `pip install xatlas` |
| `texsel.py` | A16：逐面選圖。每張圖分開取色（可加遮擋安全帶），用 Potts MRF 加 α-expansion 讓每個面選一張圖或後備色，接縫有成本；需要 `pip install PyMaxflow` |
| `skirtenv.py` | A17：把擬合後網格的裙子沿半徑拉向平滑外包絡（每格半徑的 90 百分位再平滑；`--inward` 只拉回褶尖、`--alpha` 移動比例、`--cap` 距離上限），手臂由混合模型的骨權重排除。測過不採用，不在 `run.sh` 裡 |
| `hands.py` | A18：把混合模型的生成手換成 v30 的手（`Tapered palm`、`.001`，同一副骨架，骨頭按名稱對應）。刪掉超過手腕、以 hand 骨為主的面（`--cut`、`--rule`、`--weight`），袖口裡烘焙顏色像皮膚的生成手腕（`--pale`、`--pale-t`）與小碎塊（`--crumbs`）；`--report` 輸出面數 |
| `armpose.py` | A18：依側面參考圖上手的深度，兩隻手臂繞肩膀往後擺（或用 `--angle` 指定）。v30 檔的骨架、反綁定矩陣、綁骨網格、形狀鍵與動畫關鍵影格一起改；`fit.glb` 依 `--weights` 混合模型的手臂權重跟著擺。`--dx`／`--dz` 是 `hybrid.py` 把 v30 骨架移到身體上的位移，量測與身體端都要換算（`0 0` 會重現沒換算時擺過頭的結果） |
| `handcolor.py` | A19：v30 的手改成參考圖手部像素（`handmask.py` 遮罩）的 CIELAB 平均色：亮度平移、a*／b* 以中性為準縮放（`--chroma shift` 改成加差值，亮處會偏綠），保留 v30 的明暗；`--views` 可留一 |
| `mirrormask.py` | A22：保留的生成頭髮投影到側面參考圖（側面的對位），填滿、外擴、再沿相連的深色像素長出髮尖，給 `reproject.py`／`bake.py` 的 `--mirror`：鏡射側面不取這些像素（雙馬尾不對稱）。A23：`--meshes` 只投影成品 GLB 裡的指定網格（蒙皮網格加回骨架位移，例如只投影雙馬尾），`--both` 另加這些網格在鏡射視圖中的位置（換算回側面圖），給頭髮烘焙與 `headcolor.py` |
| `hidemesh.py` | A22：複製 GLB 並拿掉指定網格的節點（不再渲染），給 `evaluate.py --mirror` 的藏頭髮鏡頭 `mprofile_nohair` |
| `facemask.py` | A23：在正面與側面參考圖找出臉（頭部高度的淺膚色像素，每塊取凸包、往上延伸到瀏海下的眼睛、外擴），給頭髮烘焙的 `bake.py --exclude`：臉頰旁的頭髮不再取到皮膚與眼睛（真實視圖與鏡射視圖都排除）；A24 起也給 `facecolor.py` 與 `evaluate.py --face`。`--dilate 0` 不外擴（之前會擴到整張圖） |
| `facecolor.py` | A24：v30 的臉、眼瞼、耳朵改成參考圖臉部皮膚的平均色（`--views` 可留一）：逐頂點的最終顏色（貼圖 × COLOR_0）取附近類皮膚頂點的高斯平均（`--sigma`，預設 1 cm）當低頻，COLOR_0 乘上目標色 ÷ 低頻，細節留下。COLOR_0 不超過 1，貼圖太紅的頭殼兩側會補不到；`--texture` 把放不下的部分在 UV 空間插值後乘進貼圖。`--project`（A25）改成逐頂點的目標色：每個視圖（`--project-views`，預設正面、側面、鏡射側面）的臉部皮膚做正規化卷積後投影到頂點（`refviews.gather`），再加上權重 `--prior` 的平均色；A25 時臉沒對準、留一有好有壞，A26 對準後重測，A27 採用。`--report` 寫目標色、到頂的頂點數與投影覆蓋的頂點數 |
| `handmask.py` | A18：擺好的 v30 手投影到三張參考圖，取附近並相連的膚色像素當遮罩，給 `reproject.py`／`bake.py` 的 `--exclude` |
| `swaptex.py` | A16：把另一個 GLB 的第一張圖換進成品 GLB 的同名圖片（例如重新烘焙的 `A3 body`），用來在成品上比較上色規則 |
| `headcolor.py` | A5：保留 v30 頭部網格，只讓頭髮與頭飾從三視圖取色（依部位篩選像素；頭髮的頂點色以參考色除以髮絲貼圖計算，保留紋路）。`--views` 可做留一驗證；`--views front,side,back,mside --mirror 遮罩`（A23）加上鏡射側面 |
| `hair.py` | A6：從 A1 切出頭髮、雙馬尾與頭飾（去掉身體、膚色、臉、脖子與領口）；`--cap` 只留頭飾與頭頂，`--colors` 換用另一次投影的顏色（留一驗證）；離主髮超過 `--max-gap`（1 cm）的碎塊會丟掉 |
| `carve.py` | A7：用三視圖剪影削切網格。面的中心在任一視圖超出人物剪影 `--tol` px 就刪掉；`--below` 以上的頭頂與 `--keep-head` 的頭殼範圍不削（避免評分對位跑掉、頭皮開洞） |
| `fit.py` | A8：移動頂點，把網格的輪廓擬合到三視圖剪影。每個視圖、每列像素，模型的每段區間以一次線性函數對齊到它重疊的參考區間（正、背面移 x，側面移 z，高度不變），位移沿網格平滑後重複數輪。`--keep-head` 讓 v30 頭殼附近不動 |
| `neck.py` | A9：換掉 `hybrid.py` 的單色頸帶。切掉 v30 脖子張開的部分，從 v30 脖子到 A1 身體開口放樣一段曲面（半徑以 (1−t)^`--flare` 混合，大部分高度維持脖子粗細），顏色用 `refviews.gather` 從三視圖投影，看不到的地方沿網格擴散；`--views front,back` 做留一驗證；`--views front,side,back,mside --mirror 遮罩`（A23）加上鏡射側面 |
| `neckboard.py` | 頸部特寫比較圖＋頸部區域分數（對位後第 110–146 列、頸柱附近 120 px 寬的 ΔE／SSIM），輸出 JSON |
| `locks.py`／`locks.json` | A28：臉旁垂下的髮束與緞帶。每一束在正面、側面各給一個起點（`locks.json`，共 12 個），從起點逐列追參考圖的頭髮像素（L* < 45）或紅色像素（a* ≥ 18）的同一段，中心與寬度用多項式擬合（`--degree 4`、`--degree-width 3`；`--degree 0` 保留逐列），正面給 x、側面給 z（角色右側沿用左側的側面）；斷面是扁的橢圓帶，轉到兩個投影寬度剛好等於追到的寬度，外緣朝後；顏色從參考圖投影；綁在頭骨上，存成新網格 `A28 face locks`。`--only` 只做部分，`--debug` 輸出追蹤圖 A29：`--name`、`--parent 根,尾`（兩根骨頭沿長度漸變）、`--mask`（輸出追到的像素，供烘焙排除；`--mask-add` 併入其他遮罩）、起點檔 `choker.json`（領結的緞帶尾）。A30：`--mask-from 列`、每項的 `root`（從蝴蝶結的結開始）、起點檔 `locks_a30.json` |
| `tuck.py` | A29：把上胸推回側面參考圖的前緣。側面人物扣掉 `--exclude` 的像素（獨立成網格的緞帶），每列第一段夠寬的人物像素的左端就是身體的上限；超出的頂點推回去，兩側略彎，邊緣沿網格平滑。輸出要重新投影與烘焙 |
| `redmask.py` | A30：指定列範圍內的紅色布料像素遮罩（a* ≥ 14、L* < 62，外擴 2 px；`--add` 併入其他遮罩）。頭髮烘焙時用來排除已做成獨立網格的緞帶 |
| `hairtrim.py` | A30：修整 A1 頭髮臉旁的融合塊，輸入是 `springs.py` 之後、`locks.py` 之前的 GLB。側面圖上帽簷＋蝴蝶結的紅色前緣是上限，超出的部分推回去（`--push-to` 列以上；以下切掉）；馬尾根部沿正面紅色外緣切開、推到蝴蝶結後面；`--bow` 切掉舊蝴蝶結；緞帶與領口的碎片切掉。切口沿線切開三角形，UV 與權重內插 |
| `bow.py`／`bow.json` | A30：側面蝴蝶結（結、前後兩瓣，左右各一）。輪廓寫在 `bow.json`（正面、側面像素座標），逐列用超橢圓放樣，兩個投影的輪廓都吻合；頂點色從正、側、背、鏡射側面投影，只取蝴蝶結自己的像素；綁在頭骨，網格名 `A30 bow` |
| `springs.py` | A14：在雙馬尾加彈簧骨鏈（`spring_<預設>Tail<R\|L>_<i>`，`viewer.js` 的慣例）。中心線取自從髮尾量起的地線距離截面，權重沿骨鏈漸變；`--settle` 解出重力平衡，讓模擬靜止時仍是模型的形狀（不跑彈簧的檢視器會看到馬尾翹起，量在 `static_lift`）。`--clumps 7`（A15）把根部以下的馬尾換成 `clumps.py` 的髮束，放在新網格 `A15 tail clumps`；再加 `--strands 16,8 --strand-ref 參考圖 --strand-reg 擬合網格`（A20）改成 `strands.py` 的細髮束，網格名 `A20 tail strands`；`--clamp-tex`（A21）讓髮束貼圖用 CLAMP_TO_EDGE 取樣（預設 REPEAT 會把髮尖的淺色混進根部封口） |
| `clumps.py` | A15：依馬尾斷面重建髮束。中心線按弧長取斷面，每個斷面取投影的最遠距離當外形，7 束等弧長排列加一根芯，尖端長短不一；顏色取原貼圖每格的中位數，加上髮束陰影與髮絲紋；骨權重沿弧長在骨節之間線性變化（`chain_param`）。外形、顏色場與管狀網格分成 `envelope`、`colour_at`、`Tubes`，`strands.py` 共用 |
| `strands.py` | A20：由 `springs.py --strands 16,8` 呼叫。沿用 A15 的中心線、骨權重與顏色場，每條馬尾改成 16／8 根收尖的細髮束加一根芯；排列用 torch 在 CPU 上擬合三視圖剪影（馬尾附近、沒被模型其他部分蓋住的像素；交叉熵＋Dice，邊緣寬度由 4 px 漸收到 0.8 px），兩條馬尾一起擬合，固定種子可逐位元組重現，約 10 分鐘。`--strand-cache` 存取擬合結果（留一版本沿用）；`--strand-root`、`--strand-fill`、`--strand-prior`、`--strand-recolour` 是測過不採用的變體 |
| `skincheck.py`／`spring_turn.json` | A31：轉身與起跑時，數後腦露出的膚色像素；`--max N` 超過就回傳 1，可當回歸檢查 |
| `straps.py`／`straps.json`／`spring_straps.json` | A32：肩帶與荷葉邊做成獨立網格（邊緣從三視圖量），`--mask` 輸出身體烘焙要排除的像素；`--passes 3`（A33）重複量測並讓開，去掉戳出肩帶的碎片 |
| `collar.py`／`collar.json`／`collar_bow.json`／`choker_a33.json`／`spring_collar.json`／`spring_upper.json` | A33：脖子照三視圖重做，項圈（上下荷葉邊與帶子）做成獨立網格；`--mask` 輸出身體烘焙要排除的像素。`collar_bow.json` 給 `bow.py` 做項圈的蝴蝶結，`choker_a33.json` 給 `locks.py` 做緞帶尾。要在 `straps.py` 之前跑 |
| `lace.py`／`lace.json`／`spring_lace.json`／`spring_bodice.json` | A34：馬甲上緣的蕾絲做成一圈獨立網格，`--mask` 輸出身體烘焙要排除的像素。要在 `straps.py` 之前跑。`bake.py --nearest-fill` 負責填空缺 |
| `twoview.py`／`twoview.json` | A35：用正面與側面都看得到的特徵修正軀幹正面的深度；`--check` 只量誤差不改檔案，`--sections` 畫修正前後的水平剖面。之後的 `bake.py` 要加 `--fill-blend`，`lace.py` 要加 `--hem`、`--turn`，`straps.py` 要加 `--sink`（指令見 `run.sh` 第 33 步） |
| `sleeve.py`／`sleeve.json`／`spring_sleeve.json` | A36：上臂袖口。`--tube` 把融在一起的那段手臂換成平滑管子（在 `bake.py` 之前跑），`--mask` 輸出身體烘焙要排除的像素，不加模式則在 `straps.py` 之後加上荷葉邊、帶子與蝴蝶結。`bake.py` 另加 `--fill-box`、`--fill-line`、`--fill-cloth`，分開填皮膚與布料（指令見 `run.sh` 第 34 步） |
| `dangle.py`／`dangle.json`／`danglecheck.py`／`spring_dangle.json`／`spring_ribbons.json` | A37：為垂下的零件（臉旁髮束、各處緞帶尾）加彈簧骨鏈與碰撞體，靜止形狀不變。新的垂帶只要在 `dangle.json` 加一行。`danglecheck.py` 量動作中的擺幅與穿模深度，`--ref` 給不會動的版本當基準 |
| `cuff.py`／`cuff.json`／`spring_cuff.json` | A38：前臂與袖口。`--tube` 接在 `sleeve.py --tube` 之後，把手肘以下換成平滑管子；`--mask` 輸出綁帶與袖口的像素；不加模式則在 `sleeve.py` 之後加上腕帶、兩層荷葉邊、立體綁帶與手腕，荷葉邊會自動避開手。`spring_cuff.json` 是前臂的十個近景 |
| `skirt.py`／`skirt.json`／`spring_skirt.json` | A39：腰與裙子。直接改成品 GLB（不必重烤）：刪掉生成的裙子，加上八層環狀面、前後蝴蝶結與大腿。`skirt.json` 開頭的 `comment` 說明每個欄位；`--atlas` 輸出貼圖、`--report` 輸出下緣追蹤與貼圖覆蓋率。`spring_skirt.json` 是八個方向加八個走路時刻的截圖 |
| `legs.py`／`legs.json`／`spring_legs.json` | A40：裙襬到靴口的腿。直接改成品 GLB：四層環狀面、吊襪帶、襪口蝴蝶結，權重依骨架直接寫。`legs.json` 開頭的 `comment` 說明欄位。`spring_legs.json` 是八個方向的近景加八個走路時刻 |
| `boots.json`／`spring_boots.json` | A41：靴子，`legs.py --spec boots.json`。`comment` 說明多出來的欄位。`spring_boots.json` 是靴口與腳各八個方向的近景加八個走路時刻 |
| `dangle_skirt.json`／`spring_swing.json` | A42：裙子的骨鏈，`dangle.py --spec dangle_skirt.json`（`comment` 說明 `hoops` 與 `limbs`）。`spring_swing.json` 是走、跑、急轉、跳共 20 個時刻；跑與跳的動作寫在 `springs.js`（GLB 沒有），步進多了 `vy`（起跳速度） |
| `swingcheck.py` | A42：每個時刻裙襬升高多少、有多少腿部頂點跑到裙子外面 |
| `petticoat.py`／`dangle_petticoat.json`／`spring_under.json` | A43：裙底的短褲、斜蓋子與襯裡，換掉 A39 的平面蓋子；在 `dangle.py` 之前跑。`spring_under.json` 是跑、跳時的裙底近景 |
| `headdress.py`／`headdress.json`／`spring_headdress.json` | A44：頭飾的三條布帶（線的座標在 JSON），移除生成的頭飾並把後腦頂部收成圓頂；輸入是有彈簧骨的成品。`spring_headdress.json` 是頭部 9 個角度，含俯視（`up`） |
| `tails.py`／`tails.json`／`spring_tails.json` | A45：兩條馬尾從髮圈到尾端，逐束描線建成收尖的扁管（描點在 JSON，座標是三視圖像素）；取代 `strands.py` 的成品與生成的根部，彈簧骨沿用、權重重算。`--fit out.json` 把描點微調到三視圖的輪廓（約 2 分鐘），平常重建不必跑。`spring_tails.json` 是 7 個靜止角度與 6 個動作 |
| `backhair.py`／`backhair.json`／`spring_back.json` | A46：後腦的一整片曲面（外框照背面圖、深度照側面圖），取代生成頭髮的最後一塊；刪掉蓋住的頭皮與頭骨面，髮際線以下露出皮膚。`spread` 是綁帶圖案沿表面攤開的比例。`spring_back.json` 是後方 7 個角度，含上方與下方 |
| `bangs.py`／`bangs.json`／`spring_bangs.json` | A47：前髮與臉旁的髮束，在正面圖上描中線與寬度，深度取自繞著額頭的弧面；側面圖以轉 20° 的角度讀取（`turn`、`shift`）。`--trace` 畫出描線，`--rigid` 全部綁在頭上（量擺動用）。A37 的 `LockLB/LF/RB/RF` 鏈移到新髮束 |
| `headturn.py`／`spring_headturn.json` | A47：模型從 55–100° 看時，臉與髮束和參考圖側面差多少；`--board` 輸出對照圖 |
| `features.py`／`features.json`／`bangs_a48.json`／`spring_face48.json` | A48：眼、眉、嘴、下巴、虹膜貼圖與膚色照正面圖重做，保留頂點排列與變形目標。`--paint 資料夾` 輸出畫出的貼圖。`bangs_a48.json` 是 `bangs.py --changes` 用的修改（只列要改的髮束） |
| `headpose.py`／`spring_turned.json` | A49：替模型加兩段定格動畫 `TurnL`、`TurnR`（頭轉 20°），側面照這個姿勢拍才能和參考圖比。只供評分，不放進成品 |
| `headside.py`／`spring_sideboard.json`／`spring_headside.json` | A49：馬尾、蝴蝶結與緞帶、頭飾、後腦的深度，從轉了頭的側面圖換算回來。骨鏈一起移動。後者是頭部 8 個角度的檢查鏡頭 |
| `chains.py` | `bangs.py`、`headside.py` 共用：給定垂下後的形狀，算出彈簧骨的靜止姿勢與綁定矩陣 |
| `bows.py`／`bows.json`／`spring_bows.json` | A52：腰部的蝴蝶結。`net` 是控制點網 `[離中線 px, 列, 側面圖的欄]`，只寫她左邊，右邊自動鏡射；`trim` 是沿布邊的黑色皺褶（`way` 是布面座標的路徑）；`pleats` 是結附近的皺褶。`--atlas` 輸出貼圖並列出各片的尺寸 |
| `armpit.py` | A53：切開生成身體黏在一起的手臂與軀幹（`corset.json` 的 `arm pit`：兩條線之間的楔形），補上有圓邊的皮膚，腋下的深色斑點換成最近的膚色 |
| `corset.py`／`corset.json`／`spring_corset.json`／`spring_corsetmove.json` | A53：馬甲與領口蕾絲。`lines` 是分片線（正面 px、側面欄、背面 px，依列排列），`neck`／`lobes` 是領口與蕾絲花瓣，`bend` 是臀到胸的權重漸變範圍；`--atlas` 輸出貼圖；`--piping` 是背面紅色滾邊開始的角度與淡入寬度（A55 用 `78,28`） |
| `armweights.py` | A54：重算胸到上臂的骨架權重。`armsleeve.json` 的 `shoulder`：肩帶以內固定跟胸、袖口以下固定跟上臂，中間解曲面上的調和函數 |
| `armsleeve.py`／`armsleeve.json`／`spring_arm.json`／`spring_armmove.json` | A54：整條袖子。座標是沿手臂往下的 t、往外的 u、往前的 w（px），只寫她的左手，右手鏡射；`flounces` 是四層荷葉邊，`cords` 是綁繩（側面圖的欄、列、離布的高度），`bend` 是上臂到前臂的權重範圍；`--atlas` 輸出貼圖 |
| `bust.py`／`bust.json` | A55：脖子、肩膀、胸口、背與上臂的皮膚，做成一整片平滑曲面，顏色只取自皮膚像素，權重一起解（不再需要 `armweights.py`）。第二個參數是切馬甲之前的身體。`top`、`arm`、`pit` 是肩膀、手臂、腋下縫的輪廓；`sink` 是皮膚退到馬甲內側的 px |
| `yoke.py`／`yoke.json`／`spring_yoke.json`／`spring_yokemove.json` | A55：項圈（帶子、兩層荷葉邊、蝴蝶結）與肩帶。貼著 `bust.py` 的皮膚走，權重取自皮膚；蝴蝶結尾沿用舊零件的彈簧骨。`--atlas` 輸出貼圖 |
| `gamebuild.py` | A56：做出遊戲要的 GLB。加入現役遊戲版的動作與槍、貼圖併成一張、反算色調曲線（`--tone 曝光,亮度`）、布料只畫正面、把重合的外層與裡層推開（`--apart`） |
| `game_v21.glb` | 遊戲舊版狂三（v21）的骨架、動作與槍，沒有身體網格，`gamebuild.py` 的動作來源。`assets/models/muse/kurumi-game.glb` 從段落 121 起就是 A 系列本身（`blender/muse_alt.py`），不能再拿來當來源 |
| `gamepack.sh` | A56：用遊戲的打包程式減面並打包，放進遊戲的一份複本（`tree/`）。需要 `PACK_DIR`；不寫入 repo |
| `gameshot.mjs`／`game_moves.json`／`game_ref.json` | A56：在遊戲裡操作角色並拍近照，可選玩家版或對手版與場景。需要 `THREE_DIR` |
| `sidecheck.mjs` | A56：只畫正面時，每個網格會露出多少破洞（要用 `gamebuild.py` 的輸出，減面後網格已併成一個；`tree` 要是真的複本，不能用連結） |
| `skirtfolds.py`／`skirtfolds.json`／`spring_skirtfolds.json` | A51：裙子各層。`folds` 是下擺轉折點（角度、列），瓣與谷輪流；`regular` 是規則的荷葉邊。`out`、`in` 是凹凸的 px，`turn`、`lean`、`gather` 同 `headband.json`；`over` 是壓在外面的蝴蝶結。`dark`、`hidden` 調整明暗的對應。`--atlas` 輸出貼圖 |
| `skirthem.json` | A57：`skirtfolds.py --spec skirthem.json`，換掉 A51 的各層。`trace` 是逐點描的下擺（視圖、欄、列，可加往外的 px；欄可以往回走）；`swing`、`level` 決定沒寫深度的點往外多少；`only` 讓一層只出現在兩側；`lace.petals` 是花瓣狀的蕾絲 |
| `skinwash.py` | A57：去掉大腿皮膚貼圖上的直條，保留上下與繞腿的明暗 |
| `dangle_legbows.json`／`legbowcheck.py`／`spring_legbows.json` | A58：襪口與靴子緞帶尾的彈簧骨，`dangle.py --spec dangle_legbows.json`。`holder` 是在腿骨與緞帶之間多隔一節骨頭，否則 viewer 會把緞帶當成裙子推開。`legbowcheck.py` 比對沒有彈簧骨的版本，量擺幅與陷入深度 |
| `backpaint.py`／`backpaint.json`／`spring_crown.json` | A58：後腦的貼圖直接畫在攤平的曲面上（形狀仍是 `backhair.py` 的）。`cords` 是紅繩、`ties` 是髮束從中線到髮圈的走向、`tufts` 是頸後短髮；單位是背面圖的 px。`--atlas` 輸出貼圖 |
| `sidebow.py`／`sidebow.json`／`spring_sidebow.json` | A59：頭側蝴蝶結。`loops` 是布圈的控制點網（側面圖的欄、列，加上往外的 px），`tails` 是緞帶尾，`hair` 把馬尾推到界線後面。緞帶尾沿用舊緞帶的彈簧骨權重。`danglecheck.py` 可直接讀 `spring_sidebow.json` 的輸出 |
| `handshape.py`／`handshape.json` | A60：雙手。關節座標是［正面圖的欄、列、側面圖的欄、半徑］，用距離場融成一體。`--right grip` 輸出握槍的右手（`grip`，座標是［沿手、朝掌心、朝小指、半徑］，從手腕關節算起）。`read` 是配膚色公式時讀參考圖的範圍 |
| `flintlock.py`／`flintlock.json`／`game_hand.json` | A60：遊戲版的燧發槍，座標系和 `grip` 相同，改握法時兩邊要一起調；`gamebuild.py --gun flintlock.json` 使用。`game_hand.json` 給 `gameshot.mjs`，`at` 讓鏡頭對準骨頭 |
| `skirtover.json`／`cuffhem.json`／`spring_hems.json` | A61：給 `skirtfolds.py --spec` 與 `armsleeve.py --spec`。`from` 引用另一份規格，`change` 只寫要改的層。裙子的 `trace.turn` 是［角度、列、往外 px］，取代側面圖；袖口的 `trace` 是［角度、沿手臂往下、往外 px］；`within` 讓紅色那層留在黑色那層裡面。`spring_hems.json` 是兩處的取景 |
| `waist.json`／`spring_waist.json` | A62：給 `skirtfolds.py --spec`，引用 `skirtover.json`。`tall`＝布料豎起處的另一條剖面，`crumple`＝不規則的皺，`panels`＝腰帶的板子［起角度、迄角度、紅或蕾絲］，`slope`＝離開外層後每 px 可以外擴多少。`spring_waist.json` 是取景 |
| `widthcheck.py` | 正面逐列量身體寬度和參考圖差多少 px（不含手臂與頭髮） |
| `hairpaint.py`／`hairpaint.json`／`spring_hair.json` | A63：重畫瀏海、臉側髮束與雙馬尾的貼圖，髮絲沿著髮束走，只從舊貼圖取緩慢的明暗。`moves`＝某一束往外或往內幾 px，`slim`＝變細的倍數，`root`＝髮圈處統一的深色。`spring_hair.json` 是取景 |
| `hairstat.py` | 正面圖頭髮的亮度分布與髮絲對比，參考圖和模型比較 |
| `headband.py`／`headband.json`／`spring_headband.json` | A50：頭飾。`folds` 是荷葉邊每個轉折點（根部角度、正面圖的欄與列、深度），`turn` 是布料擺動的角度（超過 90 會翻折），`lean` 讓瓣寬谷窄，`deep` 放大起伏。`--atlas` 輸出貼圖。鏡頭檔含頭轉 20° 的側面，要用 `headpose.py` 的模型 |
| `headfold.json`（`headband.py --spec`） | A64：頭飾兩排荷葉邊沿著畫逐點描。`trace` 是邊緣的欄、列、深度，`round` 是求中間線時抹平的範圍，`crease` 是根部的細褶（深淺、長度），`foot` 是後片往下收的範圍與力道，`tone` 是後排正反面的明暗，`turning` 是光線轉到側面的角度，`hairline` 是頭皮裁到哪一列。其餘數值用 `from` 沿用 `headband.json` |
| `edgestat.py` | 正面圖頭飾前緣荷葉邊的下緣，逐欄和參考圖比較 |
| `yokelace.json`（`yoke.py --spec`）／`headlace.json`（`headband.py --spec`） | A65：項圈、肩帶與頭飾黑邊的蕾絲。`lace`／`trim`：`lobes` 是瓣數，`deep` 是瓣間縮短的比例，`hang` 是瓣往下垂的 px（負值往上立），`round` 是瓣的形狀，`border`、`rim`、`thread`、`holes`、`net` 是粗邊的寬度與各部分的深淺，`eyelet`、`mesh` 是孔距與網格大小。畫法在 `rings.py` 的 `scallop`、`lacework` |
| `bowlace.json`（`bows.py --spec`）／`waistfront.json`（`skirtfolds.py --spec`） | A66：腰部蝴蝶結的黑邊、結底下的荷葉邊、蝴蝶結在裙上的影子。`trims` 依零件名稱：`width` 是寬度，`band` 是壓褶前的平滑黑帶 px，`pleats` 是壓褶的強度，`dim`／`most` 是壓暗；沿途的位置都用 0～1 的比例。`cast` 是影子的深淺與往下的 px，前後分開。先跑裙子，再跑蝴蝶結 |
| `sleeveruffle.json`（`armsleeve.py --spec`） | A67：袖子的荷葉邊改成杯形、綁帶下的布板鼓起、蝴蝶結的圈離開荷葉邊、緞帶兩面明暗拉近。`uneven`、`ragged` 是褶的不規則程度，`puff` 是布板沿手臂各處鼓起的 px，`loops off` 是圈與荷葉邊的距離 |
| `skirtshade.json`（`skirtfolds.py --spec`） | A68：每層下緣正下方的接觸陰影（`contact` = 多強、幾 px、遠處多強、幾 px），紅線以下的抓褶（`gathers` = 褶谷多暗、紅線下多暗、紅線離下緣幾 px；褶數用 `pleats` 的第一個數），明暗對齊參考圖 |
| `tonecheck.py` | A69：全身每個部位（或每一片）和參考圖的明度、明暗幅度、色彩、相關係數與色差，依可改善的量排序；`--mesh` 另存該部位落定後的頂點位置 |
| `skirtdrawn.json`（`skirtfolds.py --spec … --ids 目錄`） | A69：裙褶的明暗取自參考圖（`drawn` = 平滑幾 px、從幾度起改用側面圖、交接多快），細網蕾絲（`lace.holes` = 孔距、孔半徑）；目錄是 `tonecheck.py --mesh` 對輸入模型的輸出 |
| `bowdrawn.json`（`bows.py --spec … --ids 目錄`）、`drawntone.py` | A70：腰部蝴蝶結的明暗取自參考圖；`drawntone.py` 是 `skirtfolds.py` 與 `bows.py` 共用的取樣程式。目錄是 `tonecheck.py --mesh "A66 bows" --by piece` 對輸入模型的輸出 |
| `tonefit.py`、`tonefit.json` | A70：通用版，任何有貼圖的部位都能用。把「參考圖減模型」的明度差加回貼圖，形狀不變；`smooth` = 沿髮絲或布紋平滑幾個貼圖像素、`limit` = 最大變化量。先用 `headpose.py` 加轉頭動作，再跑 `tonecheck.py --fit` 產生輸入目錄 |
| `tonefine.json`（`tonefit.py --spec … --before 前一版`） | A71：小於 2 px 的細節。`crisp` = 放大零件自己的細褶、`strands` = 沿髮絲加亮絲、`grow` = 貼圖先放大、`before` = 哪幾片換回前一版的貼圖。`tonecheck.py` 的 `fine` 欄是細節量，可看出還差多少 |
| `tailroot.py`、`tailroot.json`、`tonetie.json` | A72：雙馬尾的髮束在蝴蝶結後方收成一把再散開，加綁髮的緞帶圈，後側緞帶環轉向背面；`tonetie.json` 是改形狀後再取一次明暗的規格 |
| `headrear.py`、`headrear.json`、`backpanel.json`、`tonerear.json` | A73：從背面看的頭飾。後方荷葉邊的末段繞過馬尾根部垂到綁結，根部畫上黑色滾邊；`backpaint.py --spec backpanel.json --again` 只重畫後片的布與紅繩，頭髮不動 |
| `nape.py`、`browshade.py`、`framecheck.py` | A74：臉的四周與後頸。`nape.py` 換掉後髮下緣的三角形、加上沿下顎輪廓的髮束、重畫後髮下方的髮絲、調整脖子與左下顎；`browshade.py` 依瀏海遮住的視野把陰影畫進臉的貼圖；`framecheck.py` 量額頭、臉、下顎旁、後頸和參考圖的色差 |
| `wisps.py` | A75：瀏海的細髮。依 `wisps.json` 移動髮束的左右邊緣，並用參考圖正面的座標加上細髮束 |
| `placecheck.py`、`skirtlining.json`、`tonelining.json` | A76：`placecheck.py` 列出每個部位在各視角和參考圖差幾 px；另兩個是裙子襯裡、蕾絲高度與深影的設定（`skirtfolds.py`、`tonefit.py`） |
| `place.py`、`place.json` | A77：把指定的部位平移幾 px 到參考圖的位置，形狀與貼圖不變。`refviews.placed()` 是側面比對的正確基準（舊的差 1.8 px），`placecheck.py` 與 `refboard.py` 已改用，`tonecheck.py` 要加 `--placed` |
| `skirtplaced.json`、`toneplaced.json` | A78：用正確基準重取側面的明暗，前者給裙子（`skirtfolds.py`），後者給其他 10 個部位（`tonefit.py`） |
| `faceprofile.py`、`faceprofile.json`、`strandplace.json`、`profilecheck.py`、`spring_profile.json` | A79：把臉的側面輪廓（鼻子、嘴唇）對到側面圖，只往前推、正面不變；檢查側面的臉和參考圖差多少 |
| `viewer/` | A80：對照頁（原圖、v30、A81 同一個鏡頭；分割、疊影、閃爍、動作、拆部位），用法見該目錄 README |
| `legwear.py`、`legwear.json`、`tonelegs.json`、`laceshift.py`、`spring_legwear.json` | A81：襪口蕾絲、襪子、靴面、綁帶、荷葉邊重畫（綁帶是真的繩子）；`laceshift.py` 逐段量綁帶和參考圖差幾 px |
| `refboard.py` | A50：參考圖與模型在同一個近景範圍的對照圖，取景讀自鏡頭檔 |
| `rings.py` | `skirt.py`、`legs.py` 共用：環狀面的貼圖長條（三視圖取樣、接縫、補空缺）與沿一列裁切網格；`meander()` 是 A51、A54 的褶線 |
| `parts.py` | `sleeve.py`、`cuff.py` 共用的網格函式：環狀面、薄殼、邊界、縫合、顏色擴散 |
| `glbedit.py` | 讀寫 GLB、加入有權重與頂點色（或貼圖，`add_texture`＋`uv`）的網格，`instead=` 取代既有網格，`drop(名稱)` 移除整個網格，`pack()` 清掉沒用到的資料（`textures=True` 連沒用到的貼圖一起清）；新工具請用它，不要再複製舊腳本裡的同一段 |
| `springs.js`／`springcheck.cjs` | 在無頭 Chromium 用遊戲自己的 `SpringBones` 跑動作腳本（`spring_*.json`：走路、轉身、奔跑、煞停；`spring_close.json` 近景、`spring_motion.json` 動作近景、`spring_views.json` 裙子與頭部的 0／45／90／135／180° 近景、`spring_hands.json` 兩隻手的近景、`spring_tie.json` 兩條馬尾根部的近景、`spring_mirror.json` 三視圖加右側 yaw −90°／−45°／−135°、`spring_anim.json` Wave／Walk／Idle），輸出截圖、骨位置與頂點；截圖可用 `x`、`z` 把鏡頭對準偏離中軸的地方（角色座標）；第 5 個參數可多傾印幾個網格（如 `A15 tail clumps`）。`springs.js` 和遊戲一樣做色彩管理（A16 起）：混合模型的 COLOR_0 是線性值，`plain.js` 那種原樣輸出會畫得太暗。`spring_head.json`（A23）是頭部左右 45°／90°／135° 近景，A24 也用它比臉；`spring_face.json`（A25）是臉部近景：正面、左前 60°、左側、右前 60°；`spring_bust.json`、`spring_chest.json`（A29 上胸近景）（A28）是頭到胸口：正面、左前 45°、左側、右前 45° |
| `springstats.py` | 從 `springcheck.cjs` 的輸出算馬尾尾端位移、網格拉伸、馬尾與身體的最近距離；`--mesh` 可用逗號列出多個頭髮網格，`--min-edge` 略過靜止時過短的邊 |
| `springboard.py` | A14／A15 比較圖：`settle`（靜止時，各狀態的三視圖）、`motion`（動作影格）、`grid`（每列一個模型、每欄一張截圖）、`zoom`（A18：對位後的評分畫面局部放大，綠線是參考圖的深色遮罩輪廓；畫面 `mprofile` 會先左右翻轉，A22）；`--title=`、`--sub=` 換標題 |
| `outline.py` | 剪影疊圖：灰＝重疊、藍＝只有參考圖有、紅＝只有模型有，並標出 `outerMAE_upper` 的計算範圍 |
| `boards.py` | 比較圖；後面加 `名稱=目錄` 可多放幾個候選；有 `chest`、`skirt` 截圖時另出細節圖 |
| `consistency.py` | 參考圖正面與鏡射背面的剪影一致性 |

評分要點：v30 的 `outerMAE_upper` 與 `darkIoU_upper` 用這套工具重算後，和它公布的 `contours30.json` 完全相同，所以兩邊的數字可以直接比較。
