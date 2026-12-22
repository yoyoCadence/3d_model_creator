# 進度 / 交接（PROGRESS）

> 每個段落完成 → 更新本檔 → 開 PR → merge。接手者從「下一步」開始。

## 已完成

- 狂三替代實驗 A48（Claude）：[kurumi-a48](../art/muse/alt/kurumi-a48/)（成品 `Kurumi-A48-Face.glb`；**輸入是 A46**，先跑 `bangs.py --changes bangs_a48.json` 再跑 `features.py`；網格名稱、骨架、變形目標名稱都不變，`Smile`／`JawOpen` 預設值改成 0）。五官照參考圖重描：眼線、眉毛、閉嘴微笑、眨眼的弧線、虹膜貼圖與膚色。整張臉 ΔE 12.96→10.30、皮膚 7.62→4.65。輪廓 IoU 下降是膚色接近灰背景的誤判。審查 §4.46、run.sh 第 46 步。下一步（A49）：頭飾（A44）用轉 20° 的側面圖重新檢查，處理右側露出的紅布與前荷葉邊缺口；之後是襪口、靴子與裙子緞帶尾的彈簧骨，再來是減面的遊戲版與實測。
- 狂三替代實驗 A47（Claude）：[kurumi-a47](../art/muse/alt/kurumi-a47/)（成品 `Kurumi-A47-Bangs.glb`；網格 `A47 front hair` 取代 `Forelock 00` 與 `A28 face locks` 裡的四束頭髮，後者只剩緞帶尾；骨架數量與名稱不變）。**發現：參考圖側面的頭朝觀眾轉了約 20°**，A28 當成正側面才有髮束懸在臉前。`bangs.py`＋`bangs.json` 照正面圖描 21 束。正面前髮 ΔE 13.95→12.31；左右側面的分數變差約 0.4，因為評分假設正側面（`headturn.py` 可換角度比）。`danglecheck.py --inside` 去掉脖子開口的誤報。審查 §4.45、run.sh 第 45 步。下一步（A48）：臉——眉毛太低太斜、眼睛偏大、嘴巴張開；之後用轉 20° 的側面圖重新檢查頭飾（A44），再來是襪口、靴子與裙子緞帶尾的彈簧骨。
- 狂三替代實驗 A46（Claude）：[kurumi-a46](../art/muse/alt/kurumi-a46/)（成品 `Kurumi-A46-Back.glb`；網格 `A46 back hair` 取代 `A1 hair`，頭髮已沒有生成網格，骨架不變）。後腦原本兩側鋸齒、中央有碎片；`backhair.py`＋`backhair.json` 改成一整片曲面，蓋住的頭皮與頭骨面刪除，後頸露出皮膚。側面後腦 ΔE 10.57→10.07；背面頭部 14.72→16.90，是背面圖的頭偏左約 3 px，平移後比 A45 好。`skincheck.py` 這一步起用 `--box 0,0,640,500`（髮際線下本來就是皮膚）。審查 §4.44、run.sh 第 44 步。下一步（A47）：臉旁髮束顏色不一致（側面有幾束偏棕、偏灰）與臉頰邊緣的深色小點；之後是襪口、靴子與裙子緞帶尾的彈簧骨，以及馬尾與裙子的碰撞。
- 狂三替代實驗 A45（Claude）：[kurumi-a45](../art/muse/alt/kurumi-a45/)（成品 `Kurumi-A45-Tails.glb`；A44 換掉兩條馬尾，新增網格 `A45 tails` 取代 `A20 tail strands`，`A1 hair` 只剩後腦，骨架節點不變）。A20 的馬尾根部破碎、髮束太捲；`tails.py`＋`tails.json` 從髮圈到尾端逐束描線，`--fit` 再把描點微調到三視圖輪廓。參考圖的正面與背面互相矛盾（短馬尾差 12–15 px），模型放在中間。側面馬尾 ΔE 15.6→13.4，正面、背面略差（多 0.3–1.0），全身只差 0.6 以內。右邊蝴蝶結內移 4.5 px 接上頭飾。審查 §4.43、run.sh 第 43 步。下一步（A46）：後腦（`A1 hair` 剩下的部分）重做，去掉兩側鋸齒邊緣與中央小碎片；之後是襪口、靴子與裙子緞帶尾的彈簧骨，以及馬尾與裙子的碰撞。
- 狂三替代實驗 A44（Claude）：[kurumi-a44](../art/muse/alt/kurumi-a44/)（成品 `Kurumi-A44-Headdress.glb`；A43 換掉頭飾，新增網格 `A44 headdress`，其餘網格與骨架不變，`A1 hair` 只剩後腦與馬尾根部）。生成的頭飾在 45° 與俯視是紅黑色塊；`headdress.py`＋`headdress.json` 改成前荷葉邊、綁帶髮帶、後荷葉邊三條布帶，並把太平的後腦頂部收成圓頂。頭飾區域 ΔE 變差（正面 11.78→14.03、左側 10.16→13.32、右側 11.91→13.70、背面 6.10→7.99），全身只差 0.1–0.2，原因寫在 README。`glbedit.py` 新增 `put()`、`image()`；`springs.js` 的鏡頭可以俯視（`up`）。審查 §4.42、run.sh 第 42 步。下一步（A45）：雙馬尾從根部到尾端整條重做（根部破碎、頂部有浮空細絲、髮束太捲），骨架沿用現有的彈簧骨；之後是襪口、靴子與裙子緞帶尾的彈簧骨。
- 狂三替代實驗 A43（Claude）：[kurumi-a43](../art/muse/alt/kurumi-a43/)（成品 `Kurumi-A43-Petticoat.glb`；**輸入是 A41**，`petticoat.py` 之後再跑 `dangle.py --spec dangle_petticoat.json`）。裙底原本是平的黑色蓋子，跳躍時會露出來；改成深色短褲、跟著裙擺動的斜蓋子與兩層襯裡（短褲是自行補上的設計，參考圖看不到）。分數與穿模檢查和 A42 相同。`glbedit.py` 新增 `pieces()`、`grow()`。審查 §4.41、run.sh 第 41 步。下一步（A44）：襪口、靴子與裙子蝴蝶結的緞帶尾彈簧骨，以及雙馬尾與裙子的碰撞。
- 狂三替代實驗 A42（Claude）：[kurumi-a42](../art/muse/alt/kurumi-a42/)（成品 `Kurumi-A42-Swing.glb`；A41 加上裙子的彈簧骨，靜止外形不變，`viewer.js` 不用改）。`dangle.py --spec dangle_skirt.json`：16 條 2 節的骨鏈圍著腰（`robe` 設定），大腿裡放只往外推的膠囊（中心線從腿的網格量，骨頭偏後身高的 4–7 %）。跑步時穿出裙子的腿部頂點 3,601→1、跳躍 6,227→0；分數幾乎不變。`springs.js` 新增遊戲的 Run、Jump 動作，新檢查 `swingcheck.py`。還沒解決：下降與著地時裙子掀得很高，露出黑色蓋子；尚未放進遊戲實測。審查 §4.40、run.sh 第 40 步。下一步（A43）：補襯裙取代黑色蓋子；之後是襪口與靴子緞帶尾的彈簧骨。
- 狂三替代實驗 A41（Claude）：[kurumi-a41](../art/muse/alt/kurumi-a41/)（成品 `Kurumi-A41-Boots.glb`；A40 的靴子換成網格 `A41 boots`，不必重烤，腰部以下已沒有生成網格）。沿用 `legs.py`，規格是 `boots.json`：鞋面、厚底、鞋跟、荷葉邊是環狀面，蝴蝶結是緞帶；內側灰色糊塊與碎片都消失。**修訂**：A39 之後的新網格偏了半個像素（`skirt.py`、`legs.py` 把像素中心的座標當成邊緣），已修正並從 A39 重做 A41 成品；評分新增 `evaluate.py --camera`（用已知鏡頭對位，之後以它為準；`--align` 會低 0.5–1 px）。新尺下 A40 前的靴子 → A41：左側 ΔE 5.70→5.87、正面 7.79→9.31、背面 6.24→8.58（正背面圖的靴子差 1.5–2.6 px，取中間）。第一版說「舊投影貼圖差半個像素、要重烤」是錯的，不用做。審查 §4.39、run.sh 第 37–39 步。下一步（A42）：裙子的彈簧骨。
- 狂三替代實驗 A40（Claude）：[kurumi-a40](../art/muse/alt/kurumi-a40/)（成品 `Kurumi-A40-Legs.glb`；A39 裙襬到靴口的腿換掉，網格 `A40 legs` 取代 `A39 thighs`，不必重烤）。走路時腿在襪口折斷，是因為大腿的權重被轉移成骨盆；`legs.py`＋`legs.json` 改用四層環狀面、立體吊襪帶與蝴蝶結，權重依骨架直接寫，折角、內側糊掉的蕾絲與蝴蝶結碎片都消失。正投影分數變差（腿部 ΔE 正面 5.90→7.05、左側 4.76→6.37、右側 4.87→6.50、背面 5.34→7.22），原因寫在 README。`skirt.py` 的貼圖長條與裁切函式抽到 `rings.py`（A39 重跑檔案相同）。審查 §4.38、run.sh 第 38 步。下一步（A41）：靴子（內側灰色糊塊、蝴蝶結碎片、靴口荷葉邊），同樣用 `rings.py`；之後是裙子的彈簧骨。
- 狂三替代實驗 A39（Claude）：[kurumi-a39](../art/muse/alt/kurumi-a39/)（成品 `Kurumi-A39-Skirt.glb`；A38 的腰與裙子換掉，新增網格 `A39 skirt`、`A39 thighs`，不必重烤身體）。生成的裙子是撕裂的薄片，三視圖投影蓋住了問題，45° 是一堆碎塊；`skirt.py`＋`skirt.json` 改成八層環狀面、前後蝴蝶結與大腿，斜角的碎塊完全消失，走路沒有破洞。正投影的分數變差（裙子 ΔE 正面 7.02→8.54、左側 11.20→13.02、右側 11.80→13.70、背面 7.51→8.37），原因與取捨寫在 README。`glbedit.py` 新增有貼圖的網格與清掉未使用資料的 `pack()`。審查 §4.37、run.sh 第 37 步。下一步（A40）：襪口與襪口的紅色蝴蝶結；之後是裙子的彈簧骨、走路時襪口處的折角。
- 狂三替代實驗 A38（Claude）：[kurumi-a38](../art/muse/alt/kurumi-a38/)（成品 `Kurumi-A38-Cuffs.glb`；A37 的前臂重做，新增網格 `A38 cuffs`、`A38 cords`、`A38 wrists`，身體貼圖重烤）。生成的前臂凸出輪廓，側面圖把腰後紅色蝴蝶結印在袖子上，袖口撕裂、露出皮膚碎片；`cuff.py`＋`cuff.json` 依三視圖重做管子、腕帶、兩層荷葉邊、立體綁帶與手腕，斜角的瑕疵消失。側面輪廓 IoU 0.973／0.964→0.981／0.971；前臂 ΔE 各視圖略差（左側 8.65→10.36），因為原本是直接印上參考圖。共用的網格函式抽到 `parts.py`。審查 §4.36、run.sh 第 36 步。下一步：側面的腰與裙子上層（生成網格的碎塊，45° 最明顯）。
- 狂三替代實驗 A37（Claude）：[kurumi-a37](../art/muse/alt/kurumi-a37/)（成品 `Kurumi-A37-Ribbons.glb`；外形同 A36，只改骨架與權重）。`dangle.py`＋`dangle.json` 為臉旁髮束、側面蝴蝶結、領結、袖口垂帶加 14 條彈簧骨鏈（`lock`／`hair` 預設，遊戲程式不用改），碰撞體半徑由髮束到身體表面的距離算出。靜止形狀差 0.01 px 以內；跑步擺幅最多 32 px；穿模檢查用 `danglecheck.py`。注意：動作檢查的 `springs.bundle.js` 要用現行 `site/js/viewer.js` 重新打包（`run.sh` 第 14 步），A14–A36 的動作圖用的是舊版。審查 §4.35、run.sh 第 35 步。下一步：袖子外側的立體綁帶、裙子的彈簧骨、脖子兩旁的細髮絲、右馬尾髮圈處的小洞、背面緞帶位置。
- 狂三替代實驗 A36（Claude）：[kurumi-a36](../art/muse/alt/kurumi-a36/)（成品 `Kurumi-A36-Sleeves.glb`；A35 的上臂袖口重做，新增網格 `A36 sleeve ruffles`、`A36 sleeve bows`，身體貼圖重烤）。A1 把袖口的荷葉邊、帶子、蝴蝶結融成一團，45° 與背面有灰白撕裂邊；`sleeve.py`＋`sleeve.json` 換成平滑手臂加獨立網格，撕裂邊消失。側面輪廓 IoU 0.909／0.904→0.934／0.938，但側面 ΔE 變差（11.13→12.76、11.36→12.04），因為清楚的緞帶偏 1–2 px。另修好對位漂移：之後的步驟都要設 `REFVIEWS_FEET`（減面前的網格，`run.sh` 第 34 步已設），否則每次重烤零件會移約 0.6 px。審查 §4.34。下一步：袖子外側的立體綁帶、脖子兩旁的細髮絲、右馬尾髮圈處的小洞、髮束與緞帶的彈簧骨、背面緞帶位置。
- 狂三替代實驗 A35（Claude）：[kurumi-a35](../art/muse/alt/kurumi-a35/)（成品 `Kurumi-A35-Bust.glb`；A34 的軀幹正面改了深度，貼圖、蕾絲、肩帶重做）。同一條紋在正面圖的欄位給 x、在側面圖的欄位給深度，`twoview.py`＋`twoview.json` 用 96 個這樣的點把方盒狀的胸部壓回量測位置（平均誤差 7.4 px → 0.1 px）。蕾絲區域 ΔE：正面 7.53→6.97、左 11.36→9.33、右 10.68→9.40、背面 7.97→7.56；45° 重複的紅色條紋消失。`twoview.py --check` 可檢查任何同框架網格的深度（v30：平均 13.4 px，整塊偏前）。審查 §4.33、run.sh 第 33 步。下一步：脖子兩旁的細髮絲、右馬尾髮圈處的小洞、袖口上緣的灰白破邊、髮束與緞帶的彈簧骨、背面緞帶位置。
- 狂三替代實驗 A34（Claude）：[kurumi-a34](../art/muse/alt/kurumi-a34/)（成品 `Kurumi-A34-Lace.glb`；A33 加網格 `A34 bust lace`，身體貼圖重烤）。胸部上緣幾乎水平，蕾絲貼圖被拉成灰白污漬；`lace.py`＋`lace.json` 沿身體一圈做一條立起來的蕾絲，`bake.py --nearest-fill` 把空缺填成最近的皮膚。蕾絲區域 ΔE：正面 8.20→7.53、背面 8.85→7.97；側面變差（左 10.44→11.36、右 9.91→10.68），因為 A1 的胸部太靠前、轉角太方，蕾絲跟著身體走。審查 §4.32、run.sh 第 32 步（`bodychain` 函式可重跑整條身體烘焙鏈）。下一步（A35）：用正面與側面都看得到的條紋修正胸部深度，45° 重複的紅色條紋應該會一起消失；之後是脖子兩旁的細髮絲、右馬尾髮圈處的小洞、髮束與緞帶的彈簧骨、背面緞帶位置。
- 狂三替代實驗 A33（Claude）：[kurumi-a33](../art/muse/alt/kurumi-a33/)（成品 `Kurumi-A33-Choker.glb`；A32 換掉脖子，加網格 `A33 choker`、`A33 choker bow`，身體貼圖重烤）。A9 的脖子沿用 v30 的位置，比參考圖寬 1.5 倍、往前偏 0.018；項圈只是貼圖。`collar.py`＋`collar.json` 照三視圖重做脖子與有上下荷葉邊的項圈，蝴蝶結用 `bow.py --spec collar_bow.json`，下荷葉邊蓋住 y 0.80 的接縫。脖子區域 ΔE：正面 13.08→11.66、左側 17.93→12.45、右側 18.86→12.06、背面 15.66→13.74；肩帶區域四面也都下降。正、背面 IoU 略降（過寬的脖子原本剛好蓋住參考圖的細髮絲）。審查 §4.31、run.sh 第 31 步。下一步：胸部上緣蕾絲的灰白污漬、脖子兩旁的細髮絲、右馬尾髮圈處的小洞、髮束與緞帶的彈簧骨、背面緞帶位置。
- 狂三替代實驗 A32（Claude）：[kurumi-a32](../art/muse/alt/kurumi-a32/)（成品 `Kurumi-A32-Straps.glb`；A31 加網格 `A32 shoulder straps`，身體貼圖重烤）。肩帶原本和肩膀融成一塊、只剩破碎貼圖；`straps.py`＋`straps.json` 把它做成有厚度的獨立網格，兩條邊的 x 取自正面／背面、z 取自側面，身體在下方讓開，肩帶像素不進身體烘焙。肩帶區域 ΔE：正面 10.62→9.64、左側 12.64→12.13、右側 11.61→11.04、背面 8.38→8.01；全身分數幾乎不變。審查 §4.30、run.sh 第 30 步。下一步：領口蕾絲邊做成立體（同時蓋住 y 0.80 的接縫）、胸部上緣蕾絲的灰白污漬、右馬尾髮圈處的小洞、髮束與緞帶的彈簧骨、背面緞帶位置。
- 狂三替代實驗 A31（Claude）：[kurumi-a31](../art/muse/alt/kurumi-a31/)（成品 `Kurumi-A31-Rigid.glb`；形狀與貼圖同 A30，只改頭髮權重）。轉身、起跑時後腦露出膚色頭皮，是兩個改動疊加：A14 的權重在馬尾根部以上用一整節骨頭長過渡，馬尾彈簧帶動整個後腦殼（頭骨權重最低 0.32）；A26 頭往後移 9 mm，空隙不夠（A14–A25 抽測沒有露出，A26–A30 有）。`springs.py --root-rigid` 讓根部以上固定在頭骨；起跑時膚色像素 16,705 → 1，靜態分數不變，不加選項時輸出不變。新增檢查 `skincheck.py`＋`spring_turn.json`（`--max` 可當回歸測試；彈簧骨測試包要用目前的 `site/js/viewer.js` 重新打包）。審查 §4.29、run.sh 第 29 步。**給遊戲端：若日後採用 A 系列，請用 A31 或更新的版本，A26–A30 有這個缺陷。** 下一步：右馬尾髮圈處透出背景的小洞與破邊、肩帶的立體荷葉邊、髮束與緞帶的彈簧骨、背面緞帶位置。
- 狂三替代實驗 A30（Claude）：[kurumi-a30](../art/muse/alt/kurumi-a30/)（成品 `Kurumi-A30-Bow.glb`；身體、臉、手同 A29，改 A1 頭髮並加網格 `A30 bow`）。A1 頭髮是一整片殼，臉旁把側髮、帽簷、蝴蝶結、緞帶融成一塊，三個正投影視圖因為投影上色看起來正確，45° 卻是紅黑碎塊。新增 `redmask.py`（第 98 列以下的紅色都是獨立網格，頭髮烘焙排除）、`hairtrim.py`（融合塊推回側面圖的帽簷前緣，馬尾根部沿正面紅色外緣切開、推到蝴蝶結後面，舊蝴蝶結與碎片切掉）、`bow.py`＋`bow.json`（蝴蝶結依正、側輪廓放樣）、`locks_a30.json`（緞帶從結開始）；`headcolor.py --hair-max-a/-b`、`bake.py --fallback-red-below/--fallback-max-l`、`locks.py --mask-from`（不加新選項時 A28、A29 重建 md5 不變）。**正投影分數略差**（頭部聯集 ΔE 正面 15.43 → 15.71、左側 13.08 → 13.77、右側 15.40 → 15.28、背面 13.27 → 14.02），因為 A29 是把參考圖印在錯的形狀上；45° 明顯改善，以近景圖為準。審查 §4.28、run.sh 第 28 步。**下一步（A31，優先）：轉身時後腦露出一塊膚色頭皮**（A29 也有；用新版 `SpringBones` 跑 Walk＋轉身、yaw 180° 可重現，靜止時看不到）。之後：肩帶的立體荷葉邊、髮束與緞帶的彈簧骨、背面緞帶位置。
- 狂三替代實驗 A29（Claude）：[kurumi-a29](../art/muse/alt/kurumi-a29/)（成品 `Kurumi-A29-Choker.glb`；A28 加一個網格 `A29 choker ribbon`、上胸後推、身體貼圖重烤，頭髮／頭／手做法不變）。A28 胸前的緞帶尾是烤上去的顏色，45° 變成紅色鋸齒，側面胸口比領口突出一截：生成器把緞帶與垂髮融進胸口，A8 剪影擬合又把胸口拉到緞帶上。緞帶用 `locks.py` 描出（`choker.json`；新增 `--name`、`--parent 根,尾`、`--mask/--mask-add`，A28 重建 md5 不變）；新增 `tuck.py`：側面人物扣掉緞帶後的前緣當上限，把上胸推回去；烘焙排除緞帶、A28 髮束與手的像素。`evaluate.py --box` 新增局部分數：上胸聯集 ΔE 正面 9.73 → 9.59、左側 21.90 → 21.89、右側 24.79 → 21.91；整體分數持平（側面外緣 2.19 → 2.26 px），改善主要在三視圖看不到的 45°。審查 §4.27、run.sh 第 27 步。下一步：肩帶的立體荷葉邊、髮束與緞帶的彈簧骨、背面緞帶位置、A1 臉旁的整塊頭髮。
- 狂三替代實驗 A28（Claude）：[kurumi-a28](../art/muse/alt/kurumi-a28/)（成品 `Kurumi-A28-Locks.glb`；A27 加一個網格 `A28 face locks`，其他不變）。參考圖臉兩旁各有兩束垂到頸圈的頭髮、每個蝴蝶結垂下兩條紅緞帶，A1 頭髮在臉旁黏成一團到下巴就停、緞帶只是烤上的顏色；側面眼睛以下的最前緣就是其中一束。新增 `tools/muse/alt/locks.py`（起點在 `locks.json`，共 12 個）：每束在正面、側面從起點逐列追同一段頭髮（L* < 45）或紅色（a* ≥ 18）像素，中心與寬度用 4／3 次多項式擬合（逐列會抖 1–3 px，細髮束扭成波浪），正面給 x、側面給 z，斷面是扁橢圓帶、轉到兩個投影寬度剛好等於追到的寬度，顏色從參考圖投影，綁在頭骨。`evaluate.py` 新增 `deltaE_union(_head)`：兩邊人物聯集上的色差（原本的只算兩邊都是人物的像素，補上正確幾何反而會被扣分）。側面外緣 3.37 → 2.19 px、右側 3.36 → 2.23（A25 是 3.06）；頭部聯集 ΔE 正面 16.12 → 15.53、側面 14.00 → 13.16、右側 16.71 → 15.66，沒參與的背面 13.14 → 13.28（緞帶落在雙馬尾髮量裡）。變體：逐列（分數略好但近景波浪）、只有髮束、只有緞帶。審查 §4.26、run.sh 第 26 步。下一步：髮束與緞帶的彈簧骨、背面也一起描緞帶、A1 臉旁那團髮量、雙馬尾前後配對、手勢與袖口。
- 狂三替代實驗 A27（Claude）：[kurumi-a27](../art/muse/alt/kurumi-a27/)（成品 `Kurumi-A27-FaceProject.glb`；只改臉、眼瞼、耳朵的頂點色，其餘與 A26 相同）。A25 不採用的 `facecolor.py --project`（參考圖各視圖的臉部皮膚平滑後投影到頂點，保留臉上的輕微明暗）在留一一好一壞，當時推測是臉沒對準；A26 對準後重測。重疊皮膚 ΔE 的留一：正面沒參與 4.99 → 4.39、側面沒參與 6.22 → 6.18（A25 是 8.19 → 8.33，方向相反）、右側沒參與 5.58 → 5.66。所有視圖一起用，正面／側面／右側重疊皮膚 4.62／6.35／5.82 → 4.22／6.17／5.55，頭部 ΔE 不變。採用。審查 §4.25、run.sh 第 25 步（含留一變體與 `Kurumi-A27-Face.jpg`）。下一步：臉前與下巴前的細髮絲（可找回 A26 失去的側面外緣）、雙馬尾的前後配對、手勢與袖口幾何。
- 狂三替代實驗 A26（Claude）：[kurumi-a26](../art/muse/alt/kurumi-a26/)（成品 `Kurumi-A26-HeadBack.glb`；只移 v30 的頭部網格，骨架、身體、A1 頭髮、雙馬尾不動）。A2 起 v30 的頭對到 A1 的臉，不是參考圖：對位後的側面評分畫面上，臉前緣前 3–8 px、臉頰後緣前 6–11 px，參考圖的金色眼睛看不到；A1 頭髮在臉頰旁的前緣本來就對。新增 `hybrid.py --head-dz -0.009`（瀏海只移眼睛以下、`--head-dz-taper`；脖子不移、`--head-dz-neck` 才移；`--hair-clearance-deg 5` 防頭頂細縫露膚色；移動後會露到臉前的 A1 頭髮 24 個頂點跟著臉移）。側面臉皮膚 ΔE 26.32 → 13.68、重疊皮膚 8.22 → 6.35、側面頭部 9.96 → 9.12、右側頭部 12.35 → 11.90，正面不變；代價是側面外緣 3.06 → 3.37 px（參考圖臉前垂下的細髮絲模型沒有，A25 是用往前的臉剛好填上）與近景兩處（左前 60° 側髮蓋到外眼角一點、右前 60° 下巴旁露出遠側下顎後的側髮）。變體：−6 mm、瀏海整片移、瀏海不動、脖子也移、2° 判斷範圍；−12 mm 會讓 `springs.py` 的馬尾根部判斷改變（用 v30 頭殼外框），沒有放進製程。不加 `--head-dz` 時輸出逐位元組不變。審查 §4.24、run.sh 第 24 步。下一步：臉前與下巴前的細髮絲、雙馬尾的前後配對、手勢與袖口幾何；臉已對準，可重測逐頂點投影臉色。
- 狂三替代實驗 A25（Claude）：[kurumi-a25](../art/muse/alt/kurumi-a25/)（成品 `Kurumi-A25-HairFill.glb`；只改頭髮貼圖，臉與其他部分同 A24）。A23 起每張頭部近景左眼旁的黃褐色方塊：A23 把臉從頭髮烘焙排除後，那片頭髮貼圖沒有視圖看得到，取 `bake.py` 的備援色（A1 的頂點色），而 A1 投影時那裡取到的是參考圖的眼睛與臉頰。新增 `bake.py --fallback-hair`：偏黃或淺色不紅的來源頂點色（1,075／65,515）沿網格用相鄰頭髮色填回再當備援色；色塊 (30.7, 9.5, 9.3) → (26.9, 9.0, 3.0)（旁邊頭髮 (28.1, 8.5, 1.6)），分數幾乎不動（側面臉 +0.15 是評分循環：模型在參考圖臉頰處是頭髮）。另測 `facecolor.py --project`（參考圖臉色逐頂點投影，保留臉上的輕微明暗）：留一時正面變好（4.98 → 4.39）、側面變差（8.19 → 8.33），不採用；要先對準 v30 臉和參考圖。新增臉部近景鏡頭 `spring_face.json`。不加新選項時輸出逐位元組不變。審查 §4.23、run.sh 第 23 步。下一步：側面髮際線與側髮（形狀與對位）、雙馬尾的前後配對、手勢與袖口幾何。
- 狂三替代實驗 A24（Claude）：[kurumi-a24](../art/muse/alt/kurumi-a24/)（成品 `Kurumi-A24-FaceTone.glb`；只改臉、眼瞼、耳朵的頂點色，其餘與 A23 相同）。v30 的臉不打光，貼圖「Rosewater 18」直接畫了明暗（正面淺、兩側偏紅），側臉是鮭魚色（重疊皮膚 (72, 18, 12)，參考 (82, 8, 7)）。新增 `facecolor.py`：目標色取正、側面參考圖臉部皮膚的平均，逐頂點把 1 cm 高斯的低頻顏色換成目標色，細節留下。評分加 `evaluate.py --face`（臉部遮罩、參考圖皮膚像素、兩邊都是皮膚的重疊皮膚）。重疊皮膚 ΔE：正面 7.79 → 4.62、側面 16.12 → 8.21、右側 14.38 → 7.97；留一（目標色只取一個視圖）時沒參與的視圖一樣進步（側面 8.19、正面 4.98）。查出評分陷阱：人物剪影用「和渲染背景 RGB 距離 > 36」判斷，正確的淺膚色只差 37.8，A24 有 651 個臉部像素被當成背景，正面頭部 ΔE 和 SSIM 因此看似變差；用 A23 的剪影評，正面頭部 11.00 → 10.92、SSIM 持平。試過不採用：`--texture`（放不下的增益移進貼圖，側面再好一點但看不出差別）、σ 2 cm、表情歸零、刪蓋臉的頭髮面、頭髮類膚色 texel 重新上色。`facemask.py --dilate 0` 修正。不加新選項時輸出逐位元組不變。審查 §4.22、run.sh 第 22 步。下一步：參考圖臉上的輕微明暗（逐頂點投影低頻顏色取代單一目標色）、側面髮際線與側髮、雙馬尾的前後配對、手勢與袖口幾何。
- 狂三替代實驗 A23（Claude）：[kurumi-a23](../art/muse/alt/kurumi-a23/)（成品 `Kurumi-A23-MirrorHead.glb`；身體、雙馬尾、手與 A22 相同）。A22 只鏡射身體，右側頭飾仍是紅灰黑糊斑；A23 讓頭髮烘焙、`headcolor.py`、`neck.py` 都加 `mside`。頭髮與頭飾只遮雙馬尾（`mirrormask.py --meshes "A20 tail strands" --both`：側面圖上的雙馬尾，加上它在鏡射視圖中的位置）。生成頭髮和 v30 臉對不準，臉頰旁的頭髮會取到臉，鏡射後右側也有黃眼睛；A21、A22 左耳上方的金黃色塊也是側面圖的眼睛。新增 `facemask.py`（正、側面淺膚色凸包往上延伸到眼睛）給 `bake.py --exclude`。右側頭部 ΔE 21.60 → 13.24、SSIM 0.119 → 0.478（`evaluate.py --mirror-tails`：藏雙馬尾、第 150 列以上）；頭髮貼圖金黃色像素 663 → 215；代價是正面頭部 10.53 → 11.00、背面頭部 8.28 → 8.53。不排除臉的變體分數更好（12.21），但頭髮上有鏡射的臉頰與眼睛：右側評分以鏡射圖當答案，會獎勵這種錯，所以以近景圖為準。另查袖口與手腕的縫（負面）：擬合手的位置在留一的側面反而變差（0.551 → 0.470），縫來自姿勢與形狀。不加新選項時輸出逐位元組不變。審查 §4.21、run.sh 第 21 步。下一步：頭髮與 v30 臉的對位（現在只是遮掉）、雙馬尾的前後配對、手勢與袖口幾何。
- 狂三替代實驗 A22（Claude）：[kurumi-a22](../art/muse/alt/kurumi-a22/)（成品 `Kurumi-A22-Mirror.glb`，只改身體貼圖）。三視圖的側面是角色左側，右半身沒有任何一張圖正對，A21 以前那裡是正、背面斜看拉長的紅黑糊斑。服裝接近左右對稱，`refviews.load(mirror=...)` 把側面參考圖左右翻轉成 yaw −90° 的第四張圖 `mside`（和真側面同權重）；雙馬尾一長一短，`mirrormask.py` 把保留的頭髮投影到側面圖上，鏡射時不取。`reproject.py`／`bake.py` 加 `--views front,side,back,mside --mirror 遮罩`；不加時輸出逐位元組不變（A21 重跑 md5 一致）。`evaluate.py --mirror` 新增右側評分（yaw −90° 渲染翻轉後對參考圖側面；藏頭髮的鏡頭另算身體）。右側身體 ΔE 16.04 → 7.70、SSIM 0.277 → 0.679，和看得到的左側同級；輪廓與側面分數不動；代價是正／背面 ΔE 6.94 → 7.42、6.45 → 6.87，全在角色右側斜看的邊緣。降權重與門檻都落在同一條取捨曲線，採權重 1。鏡射假設先驗證：參考圖正、背面自身的左右鏡像色差 8.05–8.15，鏡射側面和正背面的一致程度與真側面相同。留一驗證不適用（沒有側面可鏡射）。審查 §4.20、run.sh 第 20 步。
- 狂三替代實驗 A21（Claude）：[kurumi-a21](../art/muse/alt/kurumi-a21/)（成品 `Kurumi-A21-Clamp.glb`，和 A20 的網格與貼圖逐位元組相同）。A15–A20 髮圈下的淺灰色碎邊不是保留的生成頭髮（A20 猜錯了）：逐一隱藏網格後，確定是髮束根部的平面封口與第一圈。髮束貼圖 v 從根部 0 到髮尖 1，glTF 取樣器預設 REPEAT，線性過濾與 mipmap 把髮尖（L* 42）混進根部（L* 24）。`springs.py --clamp-tex` 改用 CLAMP_TO_EDGE 後碎邊消失（A19 加夾邊也一樣），背面頭部 ΔE 8.33 → 8.25；根部收成錐形、`--strand-fill`、身體與頭髮貼圖也夾邊都沒有幫助。近景 `spring_tie.json`，`run.sh` 第 19 步。下一步：袖口仍是生成網格、手勢、髮束的前後配對。
- 狂三替代實驗 A20（Claude）：[kurumi-a20](../art/muse/alt/kurumi-a20/)（成品 `Kurumi-A20-Strands.glb`，只改雙馬尾）。A15 的 7 束聯集就是生成外形，長馬尾像一條粗繩；`tools/muse/alt/strands.py`（`springs.py --strands 16,8`）沿用 A15 的中心線、骨鏈、權重與顏色場，換成 16＋8 根收尖的細髮束加芯，位移、半徑、長度用 torch（CPU 約 10 分鐘、固定種子可逐位元組重現）擬合三視圖剪影（馬尾附近、沒被其他部分蓋住的像素，可微分的軟剪影，交叉熵＋Dice）。對位後上半身輪廓 3.92／3.38／3.29 → 3.57／3.40／3.00 px，側面剪影 IoU 0.885 → 0.903、暗部 IoU 0.870 → 0.890，留一側面 IoU 0.884 → 0.901、ΔE 15.82 → 15.80；逐像素 ΔE 持平（背面 6.20 → 6.47），模糊 4 px 後正、側面與留一都比 A19 低：細髮束錯開 1–2 px 會被算兩次錯。根部實心（`--strand-root 6`）、保留 A15 身體前覆蓋（`--strand-prior`）、24＋10 根、再逐點投影（`--strand-recolour`）都不採用。動作 p99 拉伸不變，煞停時根部幾條 1–2 mm 短邊到 2.5 倍。`clumps.py` 拆出 `envelope`／`colour_at`／`Tubes`，A15 輸出逐位元組不變；`run.sh` 第 18 步。下一步：髮圈下保留的生成頭髮淺色切口（顏色問題）、袖口仍是生成網格、手勢。
- 狂三替代實驗 A19（Claude）：[kurumi-a19](../art/muse/alt/kurumi-a19/)（成品 `Kurumi-A19-HandColor.glb`，只改 A18 兩隻手的頂點色）。A18 的 v30 手比參考圖暗、紅得多（a* 約 19 對 8）；`handcolor.py` 取 A18 手部遮罩內參考圖像素的 CIELAB 平均，每隻手亮度平移、a*／b* 以中性為準縮放，保留 v30 的明暗（加差值的版本手背亮處發綠，不採用）。新增 `evaluate.py --hands`（手垂下那幾列、兩邊都是膚色的像素的平均色差）：正／背／側 10.36／12.40／10.84 → 8.46／7.56／6.59，留一側面 16.99 → 10.45；全身色差降 0.06–0.10。`run.sh` 第 17 步。還沒解決：袖口仍是生成網格、手指伸直。審查見 §4.17。
- 狂三替代實驗 A18（Claude）：[kurumi-a18](../art/muse/alt/kurumi-a18/)（成品 `Kurumi-A18-Hands.glb`）把生成的黏手（左手一把黏在裙子上的手指、右手槳狀平板）換成 v30 的手（`hands.py`：刪掉超過手腕的面與袖口裡戳出來的淡色手腕面，複製 v30 兩隻手，同一副骨架）。側面參考圖的手比生成的手往後 2.6 cm（剪影擬合看不到），`armpose.py` 量出後兩臂繞肩膀往後擺 6.1°（v30 骨架、反綁定矩陣、網格、形狀鍵、動畫關鍵影格與擬合後的身體一起改）；`handmask.py` 遮住參考圖上的手，`reproject.py`／`bake.py --exclude` 不從那裡取色，裙子上不再印著參考圖的手。留一側面色差 16.63 → 15.88、IoU 0.844 → 0.860；用來上色的三個角度略差 0.1–0.25（A15 那裡的貼圖本來就是參考圖的像素）；正面輪廓 4.77 → 3.92 px。第一版沒換算 `hybrid.py` 移動 v30 骨架的位移（−0.0028, −0.044），算成 16.4° 擺過頭，比不擺還差；在評分畫面上對照參考圖的手形缺口才發現（`--dx 0 --dz 0` 可重現）。`run.sh` 第 16 步。還沒解決：袖口仍是生成網格、手的顏色偏粉、手指伸直。審查見 §4.16。
- 狂三替代實驗 A17（Claude）：[kurumi-a17](../art/muse/alt/kurumi-a17/) 沒有新模型。①評分程式沿用 v30 的 `register()`，以靴子那幾列的左右邊界中點當裁切中心並四捨五入：側面因此偏 3–4 px（所有模型都是），正、背面在網格改動後會跳 1 px；色差每 px 約變 1。新增 `evaluate.py --align`（±6 px 橫移找剪影 IoU 最高處，只看剪影，預設輸出不變）。對齊後 A 系列側面色差 7.7–8.1（原本 12–13），留一側面 16.6（v30 22.0）；A13 選的種子、A10／A16 的結論不變；A14 對 A15 在用來上色的側面改成 A14 較好（7.65 對 8.09），A15 README 與審查 §4.13 已更正。②裙子幾何：Taubin 平滑與把裙褶拉向平滑外包絡（`skirtenv.py`，全拉／只往內拉／拉一半）走完整條 A15 製程，全拉各角度略差，其他和原本相差最多 0.2，不採用。45° 剩下最明顯的是手指和裙子黏在一起（下一步 A18）。審查見 §4.15。
- 狂三替代實驗 A16（Claude）：[kurumi-a16](../art/muse/alt/kurumi-a16/) 沒有新模型。①A14、A15 的檢查渲染器 `springs.js` 原樣輸出頂點色，但混合模型的 COLOR_0 是線性值，v30 頭部被畫得太暗，後腦還出現假的黑洞；改成和遊戲一樣做色彩管理後，A13 頭部 ΔE 由 13.70 回到 9.82（v30 渲染器 10.40）。`run.sh` 第 14、15 步重跑，GLB 不變，A14／A15 的圖、表與 metrics 已更新，A14 對 A15 的結論不變；另更正 A15「馬尾平均色較接近」一句（參考圖與模型取了不同像素）。②逐面選圖上色（`texsel.py`，`bake.py --select mrf`，Potts MRF＋α-expansion）與遮擋安全帶：看得到的角度身體 ΔE 降約 0.2，留一側面升 0.1，等同 A10 的少混後備色，不採用。45° 剩下的問題在生成網格（裙褶對不上、手和裙子黏在一起）。審查見 §4.14。
- 狂三替代實驗 A15（Claude）：[kurumi-a15](../art/muse/alt/kurumi-a15/) 把 A14 根部以下的雙馬尾（生成網格的細條，近景有洞與色塊，動起來散成細線）依斷面重建成 7 束加一根芯（`tools/muse/alt/clumps.py`，`springs.py --clumps 7`）。中心線按弧長取斷面，外形取投影的最遠距離，顏色取原貼圖中位數加髮束陰影與髮絲紋，骨權重沿弧長在骨節間線性變化；骨鏈與補償同 A14。模擬後輪廓 4.77／3.46／4.40 px（A14 4.66／3.82／3.98）；看得到的角度 ΔE 多 0.2，留一驗證的側面 ΔE 反而較好（13.27 對 13.50）。網格拉伸 p99 由 1.31／1.43／1.40 降到 1.25／1.33／1.31，超過 1.5 倍的邊由 127／408／374 條降到 12／47／42 條，離身體 ≥6.4 cm；頭髮 30k 面變 12k＋8.5k 面，檔案 10.0→9.4 MB。新網格名 `A15 tail clumps`，和頭髮同一副骨架。`run.sh` 第 15 步可重建。審查見 §4.13。（以上分數是 A16 修正渲染器之前的；修正後見 A16 與 kurumi-a15 的 README。）
- 狂三替代實驗 A14（Claude）：[kurumi-a14](../art/muse/alt/kurumi-a14/) 在 A13 的雙馬尾加上彈簧骨（`tools/muse/alt/springs.py`，命名照 `viewer.js` 的 `SpringBones` 慣例，遊戲與比較頁不用改程式就會擺動）。中心線用從髮尾量起的地線距離截面找，長馬尾 3 節、短馬尾 2 節。不補償時重力讓長馬尾垂下 6.4 cm，模擬後輪廓從 4.66／3.82／3.98 退回 10.52／9.23／9.21 px；`--settle` 解出平衡式，模擬後與 A13 完全相同（頂點誤差 ≤0.01 mm），代價是不跑彈簧的檢視器（含 Blender）會看到馬尾翹起最多 8.6 cm。用遊戲自己的彈簧程式跑走路、轉身、奔跑、煞停：會甩、1.5 秒回原形、離身體 ≥5.2 cm、99% 網格邊拉伸 ≤1.43 倍；走路時往後飄是遊戲阻尼的風格（青蓮也一樣）。若要經過 Blender（muse_game.py），`springs.py` 要最後跑。`run.sh` 第 14 步可重建。審查見 §4.12。
- 狂三替代實驗 A13（Claude）：[kurumi-a13](../art/muse/alt/kurumi-a13/) 用種子 1、2、3 重跑 Hunyuan3D-2mv，另把種子 1234 改用 octree 512 解碼，每個形狀都走 A1→A9 同一流程（重跑種子 1234 與 A9 逐位元組相同）。成品輪廓合計 12.57–14.71 px，背、側面全部優於 v30，外觀幾乎一樣：流程對種子穩定。種子間頭部 ΔE 差 1.2，大於 A9 這類小步驟的效果，但 A9 在四個種子上都有效。擬合前的分數挑不出好種子；擬合後 IoU（只用參考圖剪影）挑對最好的種子 1（輪廓 4.68／3.72／4.17），可當初選。octree 512 時間與面數加倍、沒有幫助。`hy_mv_local.py diffuse` 多了種子／步數參數，`run.sh` 第 13 步可重建。審查見 §4.11。
- 狂三替代實驗 A11／A12 檢查（Claude，不改製程）：(1) A1 左馬尾只到肩膀不是缺陷：參考圖正、背面都是長短馬尾，K2 規格也寫「長短馬尾」，v30（右 0.541、左 0.781）與 A8（0.524、0.766）都有還原；把長馬尾鏡射過去，輪廓從 5.03／3.93 變差到 5.92／4.61 以上，不要對稱化。(2) K0 的「側面參考帶轉角」量得到：側面相機放在 86–88° 時三視圖擬合最一致（側面 IoU 0.884，90° 為 0.876），但影響不到 1%，評分維持 90° 以便和 v30 比。數字在 `docs/muse-base/audit/a11-a12-checks.json`，審查 §4.10。
- 狂三替代實驗 A10（Claude，負面結果）：測貼圖混色規則（視圖權重次方 `--power` 1–64、頂點色後備 `--blend` 0.05／0.001），重建方式不變，數字在 `docs/muse-base/audit/a10-blend-metrics.json`。少混後備色讓正、背面身體 ΔE 降 0.35，留一驗證的側面卻升 0.16；權重越陡越糊（後備色接管）。A9 看到的「只用正、背面上色正面反而好 0.5」是同一回事，不是瑕疵。維持現行 power 4、blend 0.05。審查見 §4.9。
- 狂三替代實驗 A9（Claude）：[kurumi-a9](../art/muse/alt/kurumi-a9/) 換掉 A2 起沿用的單色頸帶（照 v30 脖子張開段量尺寸，對位後寬 33–48 px，參考圖頸圈 25–30 px）。`tools/muse/alt/neck.py` 切掉 v30 脖子張開的部分，從 v30 脖子到 A1 身體開口放樣一段曲面，顏色和身體一樣從三視圖投影。頸部區域 ΔE 15.91／17.83／18.69 → 13.06／15.18／17.95（v30 25.80／27.51／24.81），SSIM 正面 0.39 → 0.51；頭部 ΔE 10.39／7.46／15.01（A8 10.96／7.97／15.15），輪廓不變。留一驗證（頸部只用正、背面上色）側面頸部仍從 18.99 降到 18.64。限制：參考圖頸圈只有約 25 px，近看像偏深的高領。審查見 §4.8。
- 狂三替代實驗 A8（Claude）：[kurumi-a8](../art/muse/alt/kurumi-a8/) 先移動頂點，把 A1 的身體與頭髮擬合到三視圖剪影（`tools/muse/alt/fit.py`：每列像素的區間對齊，正、背面移 x，側面移 z，v30 頭殼附近不動），再用 A7 的方法削掉剩下的散髮。上半身輪廓 outerMAE 5.03／3.93／4.38 px（A7 5.69／4.59／5.81，v30 公布 4.46／6.67／6.87）；暗部 IoU 0.848／0.854／0.808；頭部 ΔE 10.96／7.97／15.15；身體 ΔE 6.09／5.70／10.92；全身 SSIM 0.828／0.838／0.797，全部比 A7 好。嚴格留一驗證（只用正、背面）側面沒有改善：擬合只修正看得到的方向。評分對位的坑：參考圖腳底對位和 v30 評分在側面差 5 px，固定靴子會讓側面偏移。審查見 §4.7。下一步需要三視圖以外的資訊（45° 視圖、臉部特寫），或讓頭髮可動。
- 狂三替代實驗 A7（Claude）：[kurumi-a7](../art/muse/alt/kurumi-a7/) 用三視圖剪影削切 A1 的整頭頭髮（`tools/muse/alt/carve.py`）：任一視圖超出剪影 5 px 的面刪掉，頭頂與頭殼不削，再像 A6 一樣綁到 v30 頭上（`hybrid.py --hair-clearance` 讓頭殼不穿出）。上半身輪廓 outerMAE 5.69／4.59／5.81 px：背、側面比 v30 公布的 6.67／6.87 還準，正面比 A5 多 1.3 px。頭部 ΔE 11.25／8.54／16.96，頭部 SSIM 是各版最高；留一驗證側面頭部 ΔE 18.82（A4 為 21.49）。只用正、背面剪影削切時，側面輪廓仍是 14.6 px：剪影只約束自己的視角。審查見 §4.6。下一步：沿雙馬尾中心線加骨鏈讓頭髮會動，或用剪影把身體往內收。
- 狂三替代實驗 A6（Claude）：[kurumi-a6](../art/muse/alt/kurumi-a6/) 從 A1 切出頭髮與頭飾（`tools/muse/alt/hair.py`），烘焙貼圖後綁在 v30 的 `head` 骨上（`hybrid.py --hair`），臉、瀏海與動作保留。頭飾版（A1 頭飾＋v30 雙馬尾重新上色）輪廓只比 A5 多 0.3–0.6 px，正、背面頭部 ΔE 14.47→12.57、12.90→10.50，參考圖沒有的玫瑰消失；全髮版的留一驗證（側面頭部 ΔE 21.49→18.78）證明形狀來自三視圖時顏色才推得到沒看過的角度，但 A1 雙馬尾太厚，輪廓誤差升到 11.8 px。下一步：把雙馬尾擬合成細髮束。另修正比較圖工具把「未見角度」圖壓扁一半的錯誤，A1–A3 的該圖已重新產生。
- 狂三替代實驗 A5（Claude，部分成功）：[kurumi-a5](../art/muse/alt/kurumi-a5/) 保留 v30 頭部網格，只讓頭髮與頭飾從三視圖取色（`tools/muse/alt/headcolor.py`）。用來上色的視角頭部 ΔE 下降 3.3–3.9；但留一驗證（只用正、背面上色、在側面評分）只從 21.49 降到 21.01，因為 v30 的髮束形狀不在參考圖對應的位置上。結論：頭部也要先有正確的幾何，下一步是以 A1 的頭髮體積為目標擬合髮束。GLB 未入庫，約 10 秒可重建。見[審查 §4.4](muse-base/audit/kurumi-method-review.md)。
- 狂三替代樣本 A4（Claude）：[kurumi-a4](../art/muse/alt/kurumi-a4/) 把 A3 的貼圖身體綁上 v30 的 19 骨骨架（`hybrid.py --skin`），Idle、Walk、Wave 現在會帶動整個角色。只取最近點時，手會拿到裙子的臀部權重，揮手時袖子被拉成一片；改用沿表面擴散的肢體分區後就消失了。靜止姿勢與 A3 相同，glTF 驗證 0 錯誤，可逐位元組重建。是否接進遊戲（`muse_game.py`）由負責遊戲的 agent 決定。見[審查 §4.3](muse-base/audit/kurumi-method-review.md)。
- 狂三替代樣本 A3（Claude）：[kurumi-a3](../art/muse/alt/kurumi-a3/) 新增 `tools/muse/alt/bake.py`，用 xatlas 展 UV，再把三視圖逐像素烘焙成貼圖，顏色不再存在頂點上。混合版身體從 15 萬面頂點色換成 4 萬面加 2048 貼圖：正面身體 ΔE 7.86→6.73、SSIM 0.769→0.797，檔案 8.7→7.0 MB；1 萬面的版本也比 15 萬面頂點色好。只用 A1 整體時，4 萬面貼圖版的 ΔE 6.67，和 71.7 萬面完整版的 6.35 同級。glTF 驗證 0 錯誤，可逐位元組重建。下一步：A4 把身體綁上 v30 骨架。見[審查 §4.2](muse-base/audit/kurumi-method-review.md)。
- 狂三替代樣本 A2（Claude）：[kurumi-a2](../art/muse/alt/kurumi-a2/) 把 v30 的頭（骨架、眨眼、髮束）接到 A1 生成的身體上。與 v30 相比，三個視角的色差約減半（正面 ΔE 21.0→10.0）、暗部 IoU 全面提高，外緣誤差稍差（正面 4.46→4.88 px）。修正了 A1 投影把髮間背景抹到肩上的問題（`tools/muse/alt/reproject.py`），並把過寬的脖子換成依參考圖量測的頸帶。glTF 驗證 0 錯誤，可由 `run.sh` 逐位元組重建。下一步：A3 改用 UV 貼圖，A4 轉移骨架權重。見[審查 §4.1](muse-base/audit/kurumi-method-review.md)。
- 狂三製程審查（Claude，與 GPT agent 的 v 系列分開）：[審查報告](muse-base/audit/kurumi-method-review.md)。v30 正面外緣誤差已和參考圖自身正背面不一致（4.40 px）同級；v19 以後無法只靠 repo 重建；三層裙拓樸凍結；加入參考圖沒有的玫瑰與寶石。替代樣本 [A1](../art/muse/alt/kurumi-a1/)：Hunyuan3D-2mv 本機 CPU 多視圖生形＋三視圖投影，約 8 分鐘。參考視角色差 ΔE 由約 21 降到 5–6；沒看過的側面色差 17.8–18.7（v30 21.7），SSIM 0.74（v30 0.76）。近景臉與雙馬尾不如 v30。下一步：v30 頭接 A1 身體、UV 烘焙、骨架轉移。

- 狂三 [v30 三視圖](../art/muse/studies/kurumi-v30/) 固定比例校準雙馬尾，正面上半部外輪廓平均誤差由 12.323 降至 4.456 px。只反映外緣。Pocket 和新版 field.js 已入庫。下一步以固定瞳距對照眼角、下巴和髮際，再以斜側面驗證。待使用者確認。

- 狂三 [v29 髮型](../art/muse/studies/kurumi-v29/) 重塑後髮、瀏海及髮圈，調整髮絲柔光。同步取用 Pocket、luster.js 和 field.js。四檔通過驗證。下一步核對後腦上緣、頭頂分線與近景細髮，待使用者確認。

- 狂三 [v28 模型](../art/muse/studies/kurumi-v28/) 更新後腰結、鏤空裙邊、側髮緞帶與下眼緣。Pocket 已入庫，四檔通過驗證。下一步檢查上裙片裁切、後腦與馬尾銜接，待使用者確認美術方向。

- 狂三 [v27 模型](../art/muse/studies/kurumi-v27/) 收窄雙馬尾、重塑腰結和三層裙襬、調整紅黑色。Pocket 已入庫，沿用 v26 光影。四檔通過驗證。下一步處理背面腰結、上層裙片黑邊和交叉線密度，待使用者確認。

- 狂三 [v26 動漫光影](../art/muse/studies/kurumi-v26/) 已驗證分割與三組滑桿。遊戲接入需要 luster.js 和 field.js。下一步確認轉檔後髮絲 UV、髮影位置與真機耗時。

- 狂三 [v25 光影與即時對照](../art/muse/studies/kurumi-v25/) 沿用 v24 GLB，分割畫面已驗證。遊戲接入需 luster.js。下一步檢查轉檔後材質名稱和實機效能。

- 狂三 [v24 Pocket 和全身對照](../art/muse/studies/kurumi-v24/) 已回讀，新增髮束、玫瑰外瓣、拇指甲及第二層花邊。下一步檢查揮手與轉身時髮尾、袖口的間距及手機效能。

- 狂三 [v23 Pocket 和近照](../art/muse/studies/kurumi-v23/) 已回讀，新增下半臉法線與裙襬錨點檢查。下一步檢查轉檔後虹膜和蕾絲、極端裙寬自交與手機效能。

- 狂三 [v22 Pocket 與提花](../art/muse/studies/kurumi-v22/) 四款已回讀，Pocket 揮手最大拉伸倍率降至 1.544。保留遊戲端 v21。下一步檢查轉檔後的提花 UV、不同肩寬下的袖口及實機幀率。

- 狂三 [v21 Pocket 與後髮分線](../art/muse/studies/kurumi-v21/) 四尺寸已回讀，繪製由 57 降至 40，材質索引有變。遊戲端與實機待驗。
- 狂三 [v20 Pocket 與髮束重建](../art/muse/studies/kurumi-v20/) 已回讀，保留 v19，遊戲端整合和實機待驗。
- 狂三 v19 的 [Pocket GLB](../art/muse/studies/kurumi-v19/Kurumi-v19-Pocket.glb) 已補上。[非官方粉絲創作、非營利聲明](../art/muse/studies/kurumi-v19/README.md)。
- 狂三 v19 已回測五項表情控制及窄體型揮手側腰，待上眼瞼、髮束及實機驗收。[回讀與重建](muse-base/runs/kurumi-v19.md)。
- [x] 加入 Muse 作品集。茶杯夥伴 v2 收錄完成資產，時崎狂三 v4 收錄參考圖對照與相似度限制。見 [Muse 夥伴作品集](muse_companions.md)。
- [x] 段落 1：專案骨架、角色設定（`config/characters.json`、`docs/character_design.md`）
- [x] 段落 1：**Blender 程序化角色 v1**（兩隻皆完成）
  - Skin modifier 身體 + 原件組裝的盔甲/武器 → 單一 mesh、單一材質
  - 19 骨骼 armature、身體自動權重、配件剛性權重；動畫 `Idle` + `Attack`/`Cast`
  - Smart UV + Cycles 烘焙：BaseColor（含 AO）、ORM、Emissive，GLB 匯出
  - anvil：21,352 tris；verdant：23,932 tris（1024 貼圖）
- [x] 共用 three.js viewer（`site/js/viewer.js`）+ headless 截圖工具（`tools/render/shoot.mjs`）

- [x] 段落 2：研究文件 `docs/research.md`（參考遊戲質感、競技場、打光、建模管線，附來源）
- [x] 段落 2：競技場 `blender/build_arena.py` → `assets/arena/arena.glb`（14.6k tris、10 材質 = 10 draw calls）
  - `site/scene.html` + viewer scene mode：黃昏 / 夜間火盆（4 盞點光源）/ studio；截圖在 `assets/renders/arena/`
- [x] 段落 2：免費 AI 概念圖（本機 CPU）— LCM-Dreamshaper-v7（MIT），每張 ~40 秒
  - 採用：`anvil_lcm_s12.png`、`verdant_lcm_s13.png`（提示詞在 `config/characters.json` 的 `sd_prompt`）
  - 注意：Dreamshaper 對女性角色容易生成暴露服裝，提示詞需寫明 `fully clothed`、`long sleeve tunic`
- [x] 段落 2：TripoSR（MIT，本機 CPU）兩隻完成：anvil 84,492 tris / verdant 67,948 tris，各 25–50 秒
  - torchmcubes 用 PyMCubes shim 取代；輸出需旋轉 180° 才面向 glTF +Z（已寫進腳本）

- [x] 段落 3：Hunyuan3D-2mini 本機 CPU 兩隻完成（raw 29 萬/26 萬面 → 4 萬面，各 ~130 秒，吃 ~12 GB RAM）
  - CPU 版無貼圖 → 我們從概念圖正面投影頂點色（頁面有標註）
  - 需 `apt-get install libopengl0`（pymeshlab 讀 PLY 需要）
- [x] 段落 3：AI 後處理 `blender/postprocess_ai.py`（Hunyuan / TripoSR 各兩隻）：2 萬面、2048 高模→低模烘焙、模板 19 骨、Idle
  - 陷阱：要 `customdata_custom_splitnormals_clear` + `validate()` + `normals_make_consistent`，否則光照出現三角碎斑
- [x] 段落 3：顏色修正 — AI 頂點色是 sRGB，glTF COLOR_0 是線性 → `srgb_u8_to_linear_u8`；
  trimesh 匯出無材質 → three.js 預設為金屬 → `add_default_material`
- [x] 段落 3：Blender 角色貼圖升級到 2048；`render_all.py` 統一截圖（每模型 5 張）；`assets/renders/comparison_studio.png`
- [x] 段落 3：HTML 比較頁 `site/index.html`（競技場打光台、總覽表、工具卡、3D 檢查台、未測試清單）
- 使用者拒絕提供 HF token → TRELLIS.2 / Hunyuan3D-2.1 / SF3D / FLUX 標為未測試

- [x] 段落 4：Shap-E（OpenAI，MIT，文生 3D）兩隻完成：88k / 102k tris，CPU 19 / 11 分鐘；品質最差（只剩輪廓）
  - 權重快取在 `tools/free_ai/shap_e_model_cache/`（~4 GB，已 gitignore — 不要 commit，會讓 push 失敗）

- [x] 段落 5：HTML 比較頁已發布 → https://claude.ai/artifact/6mBLUeDnbfMsJm5KmeanMH（私人，需由擁有者分享）
  - Artifact 不提供 .glb → 模型以 base64 文字 `<name>.glb.b64.txt` 發布，`viewer.js` 的 `loadGLTF()` 先試 .b64.txt 再退回 .glb
  - 重新發布：`python3 -c "..."` 產生 *.b64.txt（見 CLAUDE.md），用同一個 artifact URL 更新

- [x] 段落 6：Blender 角色 v2（`assets/renders/blender_v1_vs_v2.png`）
  - 程序化 bump（布紋、錘紋金屬、皮革、木紋、髮絲）→ 烘焙成 tangent-space 法線貼圖，不增加面數
  - 卡通眼（眼白 + 虹膜 + 高光）、翠羽加嘴巴與披肩（capelet）、鐵砧肩甲鉚釘；金屬度 1.0 → 0.9
  - 匯出前三角化（tangent 需要）＋ 貼圖改 JPEG 90（GLB 從 6 MB 降到 2.7–3.1 MB）
  - 已知小問題：翠羽背面頸部仍有小缺口
  - 陷阱：本機殘留的 `*.glb.b64.txt` 會蓋掉新模型 → `loadGLTF()` 改成先讀 .glb、失敗才讀 .b64.txt

- [x] 段落 7：**日系動漫角色 ×2（原創，Blender 程序化）**：蒼嵐・ソラ（風之弓手）、緋槍・カイ（炎之槍士）
  - `blender/build_anime.py`：NURBS 曲線髮束、大眼貼片（眼白/虹膜/瞳孔/雙高光/眼線/眉）、窄下巴、緞帶/圍巾、弓/長槍
  - 風格設定 `bc.STYLE`：平塗色、AO 只留 12%、不烘法線；`bc.RECIPES` 可由其他模組擴充
  - viewer 卡通渲染：MeshToonMaterial 三階色帶 + OutlineEffect 描邊 + fresnel 輪廓光 + Neutral tone mapping
  - 頁面：四個角色、競技場「角色組」切換、檢查台 PBR／卡通渲染切換、總覽表改成範圍顯示；修正手機寬度溢出

- [x] 段落 8：動漫組 AI 路線（LCM 概念圖 → Hunyuan3D-2mini → Blender 後處理，卡通渲染顯示）
  - 概念圖：`sora_lcm_s23.png`、`kai_lcm_s22.png`；Hunyuan raw 17 萬／22 萬面 → 4 萬 → 2 萬，各約 3.5 分鐘
  - 投影上色改良（4 隻 Hunyuan 模型都受惠）：透明邊緣以最近不透明像素補色、正面 z-buffer 判斷可見性、
    不可見頂點由鄰點擴散上色 → 修正側面黑塊與「第二張臉」；`tools/free_ai/reproject_colors.py` 不需重跑生成
  - 動漫頭髮「天使環」高光（烘進 albedo）；`tools/render/publish_files.py` 自動產生 artifact 檔案清單
  - `tools.json` 的模型可各自指定 `shading: toon`

- [x] 段落 9：比較頁重新發布（第 3 版，同一 URL）：四個角色、七種做法；檔案 68 MB → 分兩批 publish
  （第 1 批：頁面＋資料＋模型＋縮圖 60 MB；第 2 批：16 張概念圖 8 MB）；發布後刪除本機 *.b64.txt

## 進行中 / 下一步
- 狂三 v18 已加入兩種嘴型控制與立體蕾絲，修整馬尾根部。已測四版、表情與可編輯輸出。待側腰暗斑、後髮、眉眼與實機驗收。[回讀與重建](muse-base/runs/kurumi-v18-expression.md)。
- 狂三 v17 完成臉部、肩頸、服裝材質與立體配件修整。待髮束、動態接合、手機與美術驗收。[同鏡頭比較與重建](muse-base/runs/kurumi-v17-atelier.md)。
- 狂三 v16 加入六軸變形、試衣網格與步行測試。待新服裝、穿模、美術和手機驗證。[製程與回讀](muse-base/runs/kurumi-v16-fit.md)。
- 狂三 v15 重建上身連續皮膚及肩帶。待側緣、動態肩峰、手機和美術驗收。[對照與重建](muse-base/runs/kurumi-v15-body.md)。
- 狂三 v14 完成固定幾何的材質比較與四級回讀。待美術與手機實測。[對照和重建](muse-base/runs/kurumi-v14-cel.md)。
- 狂三 v13 調整臉部、側髮與雙緞帶。固定側視 10 個高度皆能分辨兩條緞帶。待整體美術及手機實測。[v13 對照、建置和量測](muse-base/runs/kurumi-v13-face-profile.md)。
- 狂三 v12 延續使用者選定的 B 版，完成眼瞼、髮流和腿靴精修，提供精細與 Lite 兩種建置。待美術驗收及 Muse 真機測試。[製作方法、渲染對照及模型歸因限制](muse-base/runs/kurumi-v12-b-study.md)。
- 狂三 v11 同時做 A 版五官修整和 B 版臉型、髮型重建。建議以 B 繼續，尚待使用者驗收。[對照、重建材料與回讀紀錄](muse-base/runs/kurumi-v11-head-rebuild.md)。
- 狂三 v10 對照動畫 IV 設定與兩組多角度原型照片，重塑頭飾、瀏海與虹膜高光。候選仍有正面表情和外側髮束差距，尚待驗收。[v10 對照、參考來源及離線重建](muse-base/runs/kurumi-v10-external-reference.md)。

- 狂三 v9 重校側臉深度、虹膜與膚色。v8 已撤回驗收判定，v9 仍待確認。[v9 同尺度對照、數據與離線重建](muse-base/runs/kurumi-v9-reference-fit.md)。

- Muse 狂三 v8 完成技術回讀，臉部相似度被使用者退件。[比較圖、離線建置和測試](muse-base/runs/kurumi-v8-face.md)。

- Muse 狂三 v7 已重建衣裝，保留 v6 頭部候選。待精修袖口交界、手靴與側髮並提交完整美術驗收。[對照、離線工作檔重建與測試](muse-base/runs/kurumi-v7-outfit.md)。

- Muse 狂三 v6 頭部已實作，待美術審查。[造型、重建、驗證與剩餘問題](muse-base/runs/kurumi-v6-head.md)。後續比較立體衣裝。

**Muse（2026-12-12）**　[執行順序已修訂](muse-base/README.md)。K0 備料完成，下一步 K1 無髮頭部與神情。狂三 v5 未通過。完成 K1–K4、取得完整成品驗收後，才提煉與重跑製程，再用未見過的圖片驗證。先前 PR #67 的 A–H 分工與雙角色預檢封存。

使用者新需求（2026-11-25）：再加 **4 組不同風格、比現有更精緻** 的模型（每種風格 1 個原創角色，每段一個 PR）
1. [x] 段落 10：Q版潮玩公仔風「布丁」（`blender/build_chibi.py`）— 164 零件、64,988 tris、clearcoat、Blink morph（`bc.tag_blink`）
2. [x] 段落 11：科幻機甲硬表面「鐵鷹 MK-II」（`blender/build_mecha.py`）— 192 零件、36k tris；陷阱：`to_mesh()` 會把 material_index 夾到 0，要在 `set_mat` 之後才設定內嵌面材質
3. [x] 段落 12：體素藝術「方塊遊俠」（`blender/build_voxel.py`）— 27,847 體素（2 cm）、22k tris、頂點 AO；陷阱：盒子邊界剛好落在體素中心會因浮點誤差漏掉，邊界要留餘量
4. [x] 段落 13：水墨武俠 NPR「墨白」＋水墨 shader（`blender/build_ink.py`、viewer `setShading('ink')`）— 68 零件、47,776 tris；shader：亮度→三階墨色、只保留真正的紅（smoothstep 0.25–0.4）、宣紙顆粒、粗墨線
5. [x] 段落 14：頁面整合（八個角色、十一種做法、競技場「四種新風格」角色組）→ artifact 第 5 版（89 MB，分兩批 publish）

6. [x] 段落 15：AI 模型骨架改用姿勢偵測 — `tools/free_ai/pose_keypoints.py`（ViTPose，平均信心 0.89–0.96）→
   `postprocess_ai.py --pose`：2D 關節投到 3D（深度取周圍頂點截面中心），低信心點回退模板；新增 ArmsUp 測試動作
   對照圖 `assets/renders/rig_template_vs_pose.png`（模板骨架抬手會扭曲，姿勢偵測後手臂與武器正確跟隨）

使用者新需求（2026-11-25）：**每種風格 2 個角色**＋**基本動作要能看出效果**
7. [x] 段落 16：共用動作庫＋Q版第二角色「可可」
   - `build_character.py`：`BASE_CLIPS` = Walk(24f 循環)/Run(16f)/Jump(40f，含蹲、起跳、滯空收腿、落地緩衝)/Wave/Hit；
     `with_base_clips(actions)` 讓每個配方自動帶上，角色專屬動作（Attack/Cast/Twirl/Slash…）照舊保留
   - **手臂軸向修正**：A 字站姿（Q版、AI 模型）手臂的 roll-0 座標是斜的 → 大角度擺臂會穿過身體。
     做法：手臂骨 `align_roll(+Y)`，並在 `key_rot()` 把手臂旋轉以「世界軸」重新表達（以靜止姿勢共軛、改用四元數），
     動作只要依「手臂自然下垂」來寫，任何站姿都正確
   - Wave 依「手臂長／頭長」自動調整：Q版頭大手短，高舉會把手藏進頭裡 → 改成側舉
   - 可可（`build_chibi.py` 的 `recipe_cocoa`）：118 零件、46,612 tris；臉部抽成 `chibi_head_face()` 與布丁共用
   - 時間單位：`render.html?clip=Jump&t=0.83` 的 t 是**秒**（24 fps），不是比例

接下來（每項一個 PR）：
8. [x] 段落 17：機甲第二角色「夜梟 RX-9」（`build_mecha.py` 的 `recipe_nightowl`）— 198 零件、44,504 tris
   - 貓頭鷹頭盔（雙光學鏡＋臉盤環＋耳羽）、V 形胸甲、折疊羽翼刃（每側 5 片）、破邊斗篷 `cloak()`、爪足 `talon()`、長狙擊槍
   - 專屬動作 Snipe：蹲低→舉槍瞄準→後座力→收槍；`oriented(dir, hint)` 讓薄片零件的薄軸朝指定方向
   - 陷阱：`make_mat(edge=…)` 的曲率高光用 SCREEN 混色，pointiness 是逐頂點 → 大平面整片變亮，深色塗裝會褪成灰；深色要把 edge 降到 ≤0.07
   - 鐵鷹同步重建（帶共用動作），Aim 角度依新手臂軸向調整
9. [x] 段落 18：體素第二角色「方塊魔女」— `build_voxel.py` 改成多角色（`CHARS` 表、`--char cuberanger|witch`、每角色 joints/palette/design/clips/發光色）
   - 32,505 體素、29,592 tris：彎尖帽（金星點、紅帶＋金扣）、喇叭袖、交叉綁帶馬甲、鋸齒裙襬＋金星、條紋襪、尖翹靴、斗篷高領、
     長髮＋紅緞帶、掃帚、螢光綠藥水（自發光）、肩上黑貓；專屬動作 Cast（舉藥水搖晃）
   - 技巧：**裙子下半部依 x 正負分給左右大腿骨** → 走路時腿不會穿出硬裙（遊戲常用作法）
10. [x] 段落 19：水墨第二角色「青蓮」（`build_ink.py` 的 `recipe_qinglian`）— 143 零件、54,800 tris
   - 齊胸襦裙（內外兩層＋前開衩）、紅腰帶＋長垂帶、披帛（背後垂掛＋兩肘垂下）、廣袖、高髻＋玉簪＋蓮花步搖、花鈿、玉耳墜
   - `umbrella()` 油紙傘（交替傘面、16 傘骨＋撐骨、紅傘緣、傘穗）、`lotus()` 兩層花瓣紅蓮
   - 專屬動作 Dance（張袖旋身一圈）；`bc.wave_keys(arm, side="L")` 可改用左手揮（右手撐傘）
   - 墨白同步重建（帶共用動作）
11. [x] 段落 20：全部角色重建（翠羽、ソラ、カイ＋AI 後處理 6 隻 `--pose`）都帶共用動作；頁面：
    - 競技場新增「動作」切換（待機/走/跑/跳/揮手/受擊/招式），`viewer.playCastClip()` 交叉淡入；「招式」= 各角色非共用的動作
    - 角色組：奇幻、動漫、Q版、機甲、體素、水墨（各兩隻）＋「四種新風格 全員」八人金字塔站位；每組可設 `cam: [目標高度, 距離]`
    - 競技場畫面改成撐滿右側面板高度（手機仍 16:10）；標題/介紹改為十二個角色
    - 新圖：`assets/renders/comparison_styles.png`（八人）、`assets/renders/stage_actions.png`（跑步＋招式）
12. [x] 段落 21：artifact 第 9 版（同一 URL）：72 個檔案、114.5 MB → 分三批 publish（模型 54 MB／模型＋概念圖 58 MB／縮圖 2 MB），發布後刪除本機 *.b64.txt

使用者（2026-11-25）：「繼續下一步、不要停」→ 依建議清單往下做
13. [x] 段落 22：**次級動態（spring bones）**— 披風、裙襬、長髮、飄帶在走/跑/跳時依物理甩動
    - Blender：`bc.spring(name, pts, parent)`／`bc.radial_springs(...)` 註冊骨鏈；零件的骨名寫 `"spring:a,b"` →
      `spring_weights()`：取最近兩條鏈（距離平方反比）＋沿鏈的帽形權重，鏈根以上留在父骨。鏈骨 `spring_<類型><id>_<i>`，
      結尾 `_end`（不變形）；類型前綴 = viewer 預設（hair／cloth／skirt）
    - 碰撞體：軀幹球 `col_<骨>_<半徑mm>`、四肢膠囊 `cap_<骨>_<半徑mm>`＋`_end`，半徑取自身體半徑 R × `bc.COLLIDER`（機甲放大）
    - 身體自動權重時暫時關閉鏈骨 deform（避免身體被鏈骨拉走）
    - viewer：`SpringBones`（VRM 式 verlet：慣性×(1−drag)＋回復力＋重力，長度約束、碰撞推出），60 Hz 固定步長；
      `viewer.seek(t)` 讓截圖也能模擬到指定時間；`render.html?springs=0` 可關閉做前後對照
    - 套用：青蓮（裙 12×4 鏈、髮、腰帶、披帛）、墨白（長袍、馬尾、髮帶、圍巾、腰帶）、夜梟（斗篷 5 鏈）、可可（披風）、
      布丁（雙馬尾、三層裙）、翠羽（斗篷、裙）、鐵砧（前後戰袍）、ソラ（髮帶、裙、圍巾）、カイ（馬尾、長外套下襬、腰帶）
    - 經驗：裙子 8 條鏈太稀、球形碰撞擋不住 → 12×4 鏈＋腿部膠囊碰撞後才不穿模
    - 未做：體素魔女（每個體素剛性綁骨，彎曲會裂開）

14. [x] 段落 23：**LOD（細節層級）**— `blender/make_lod.py`：10 個程序化角色各出 LOD1（15k 面＋1024 貼圖）、LOD2（6k 面＋512 貼圖）
    - 匯入 GLB 時 `merge_vertices=True`（否則 UV 接縫把模型拆成上千塊、接縫變成減面邊界）
    - **逐零件減面**：≤64 面的小零件不動（細杖、珠子不會被塌掉）、大零件共用剩餘預算（二分搜尋比例）但至少保留 8%（機甲 15%），
      預算仍不夠時從最小零件（< 身高 2%）開始捨棄
    - 機甲（硬表面）先做**平面溶解** `--planar 12` 再塌縮；減面後清除自訂法線改用自動平滑（否則出現黑色污斑）
    - 骨架、動作、物理骨鏈全部保留（LOD 一樣有 spring bones）；Blink morph 在 LOD 移除
    - 結果：一般角色 LOD2 ≈ 6k；機甲 LOD2 ≈ 9.4k–10k（零件太多，誠實標示）；檔案 0.8–1.3 MB
    - 頁面：檢查台新增 LOD0/1/2 切換（`tools.json` 的 `lods`），骨骼顯示「19 ＋ N 物理」；對照圖 `assets/renders/lod_compare.png`

15. [x] 段落 24：**動漫臉部陰影（SDF 式，程序化）**— 卡通渲染下臉部不再有法線造成的碎斑
    - Blender：`bc.tag_face(head)`（`anime_head()`、`chibi_head_face()` 自動標記）→ 合併後轉成 `_FACEMASK` 頂點屬性，
      匯出 `export_attributes=True`（LOD 也保留）
    - viewer：`makeFaceRig()` 載入時（靜止姿勢）記下臉中心、頭骨座標系、臉寬高；卡通 shader 對臉部用
      「光線繞頭的角度 φ」算分界：`edge = cos φ·1.1 + 0.22y² − 0.08y`，遠側臉頰超過分界就進陰影，
      再把法線換成「朝光／背光＋一點朝前」的合成法線 → 正好落在色帶的亮或暗一階；臉部不加輪廓光
    - 主光 = 會投影子的平行光（只看強度會挑到逆光輪廓光）
    - 對照圖 `assets/renders/face_shadow_compare.png`；套用 ソラ、カイ、布丁、可可、墨白、青蓮（＋各自 LOD）

16. [x] 段落 25：卡通渲染臉部不接收投影（瀏海的陰影貼圖不再弄髒 SDF 分界）— shader 內把
    `lights_fragment_begin` 的 `receiveShadow` 條件加上 `vFaceMask < 0.5`
17. [x] 段落 26：**體素 greedy meshing** — `build_voxel.build_mesh(greedy=True)`：每個方向、每一層，
    同色＋同骨＋四角 AO 相同的相鄰面合併成大矩形；AO 有漸層的面保留單格（明暗不變）；色彩抖動改成每塊合併面一個值
    - 遊俠 22,432 → 9,694 tris（−57%）、魔女 29,592 → 17,776（−40%，條紋／星點限制合併）；`--no-greedy` 可對照
    - 對照圖 `assets/renders/voxel_greedy_compare.png`

18. [x] 段落 27：頁面縮圖（`site/thumb.jpg`，`<link rel="artifact-thumbnail">`）＋**競技場移動**：
    選「走路／跑步」時整組角色沿競技場繞圈（`viewer._startLoco()`／`_updateLoco()`）
    - 速度：每個角色的自然速度 = 步幅（走 1.75、跑 2.48 倍腿長／循環）÷ 動作長度；全員共用中位數速度與同一角速度（不會互相超車），
      各自的動畫 timeScale 補償步頻（Q版腿短 → 踏得更快，腳不打滑）；腿長從 thighL／shinL／footL 骨骼量
    - 繞圈半徑 = clamp(0.25n + 1.0, 1.4, 2.2) m；進出圈 0.8 秒平滑過渡；切換其他動作時走回原位
    - 實際移動讓 spring bones 的拖曳更明顯；截圖 `assets/renders/stage_locomotion.png`

19. [x] 段落 28：**對打**（競技場動作「對打（輪流出招＋受擊）」）— `viewer._startSpar()`／`_updateSpar()`
    - 依腿長排序兩兩配對（八人時正好同風格互打），一組時置中、多組時兩欄網格（大組後排）；面對面側向鏡頭，距離 = 0.9×兩人腿長和＋0.35 m
    - 攻擊方播自己的招式（LoopOnce），受擊方在招式 45% 時播 Hit；結束 0.5 秒後攻守交換；各組錯開起始時間
    - `_castPlay(i, clip, once)` 共用交叉淡入；截圖 `assets/renders/stage_spar.png`

使用者（2026-11-27）：「看 agent.md 和 task.md 繼續完成待辦」（repo 裡沒有這兩個檔 → 以 CLAUDE.md＋本檔為準）

20. [x] 段落 29：**對打手感** — 每個招式各自標註命中時間＋hit-stop＋閃白＋擊退
    - Blender：招式函式加 `@bc.hit(影格)`（`build_character.hit()`）→ 建置後 `set_clip_extras()` 直接改寫 GLB 的 JSON chunk，
      寫入 `animations[].extras.hit`（秒 = 影格 / 24，glTF 時間從第 1 格 = 0.042 秒起算）；`make_lod.py` 用 `get_clip_extras()` 從原模型複製
      - 不用 Blender 的 `export_extras`：它會連所有自訂屬性一起輸出，而 glTF 匯入器會丟掉動作的 extras → LOD 會遺失
    - 命中影格用 filmstrip 逐格（每 2 格）判讀，見 README 表格。教訓：看關鍵影格數字會猜錯
      （鐵砧 18→26 是下揮，但錘子在 21 已掃過正前方、25 已到身後）；舊版統一 45% 時鐵砧還在舉錘、ソラ 還沒放箭
    - 鐵鷹 Aim 原本只有舉槍、沒有開槍 → 加一次後座力（23 格開槍、27 格回穩），對手的受擊才有理由
    - viewer：`loadGLTF()` → `withClipExtras()` 把 extras 放進 `clip.userData`（GLTFLoader 不處理動畫 extras）；
      對打狀態機改用**動作時間**判定（hit-stop 暫停時不會提早觸發），沒有標註的動作仍退回 45%
    - 命中特效（`SPAR` 常數）：hit-stop 0.08 秒（雙方 mixer.timeScale = 0）；受擊者閃白（`withFlash()` 在打光後混白，
      PBR／卡通／水墨材質都有效、描邊保持深色）；沿攻擊方向擊退 0.1＋0.18×腿長 m（0.14 秒推出 → 停 0.3 秒 → 0.55 秒回位）
    - 陷阱：混白是在 tone mapping 前的**線性**空間 → 0.55 看起來已是全白剪影；改成命中當格 0.5、0.22 秒內二次衰減
    - 全部程序化角色＋LOD 重建：位元組差異 < 1%、烘焙貼圖 PNG 完全相同（Cycles 烘焙是決定性的）→ git 增量小
    - `site/scene.html` 新增 `cast=`／`clip=`／`t=`／`shading=`，可截任一角色組任一動作的畫面；截圖 `assets/renders/stage_spar_impact.png`

21. [x] 段落 30：**體素魔女斗篷＋長髮物理**（`build_voxel.py`）
    - `Grid.group`：0 = 剛性（每個體素綁一根骨，照舊）、1 = 掛在 `Grid.springs[1]` 的鏈上。魔女：背後（y ≥ 0.105）、斗篷根部以下（z ≤ 0.94）、
      斗篷／長髮／髮帶顏色的體素 → 5 條 `cape0..4` 鏈（父骨 chest，沿斗篷 A 字外擴）
    - 不裂開的關鍵：可變形體素用 `bc.spring_weights(obj, chains, verts=...)` **依頂點位置**算權重 → 相鄰體素重合的角點權重相同；
      這些面**不做 greedy 合併**（合併的大面只有四個角，無法彎曲，還會在 T 形接點裂開）
    - 不同 group 之間的面不剔除 → 每組都是封閉殼，斗篷掀起或頭髮分開時看到的是另一組的表面，不是空心的破洞
    - 長髮貼在斗篷上 → 兩者共用同一組鏈（各自用一組會互相穿插）
    - 新 viewer 預設 `cape`（stiffness 3.0、gravity 0.45）：`cloth`（1.0／1.1）會讓外側鏈從 16° 垂到 ~7°，A 字下襬變窄；
      `cape` 平衡在 ~14°，待機輪廓與原設計幾乎相同
    - 碰撞體：`CHARS["witch"]["radii"]` → 軀幹三顆球＋腿部膠囊（`build_armature(J, R)`）
    - 驗證（`crackcheck`：所有鏈骨各彎 35°）：可變形區內 1,828 組重合頂點最大間隙 0.0000 mm；與剛性身體交界 382 組會分開（預期，靠封閉殼遮住）
    - 面數 17,776 → 21,184（+19%，可變形面保持單格）；遊俠輸出位元組完全不變；對照圖 `assets/renders/voxel_witch_springs.png`

22. [x] 段落 31：修正對打中切換角色組的錯誤（`loadCast()` 下載期間畫面迴圈用舊配對讀已清空的 `castActions`）
23. [x] 段落 32：**遠程招式投射物**（`RANGED` 表，依動作名稱）：Shoot 弓箭（7 m/s）、Snipe 綠色曳光（14 m/s）、
    Aim 青色光束（10 m/s）、Cast 綠色光球（3.2 m/s）；標註的 `hit` 影格當作**出手**，從攻擊方 `handR` 飛到受擊方 `chest`，
    抵達時才觸發受擊＋擊退＋閃白；每次命中加火花（44 顆加色粒子，0.45 秒）。截圖 `assets/renders/stage_projectiles.png`

Artifact 發布狀態（2026-12-02）：
- 段落 22–30 已由另一個 session（可存取 artifact 的帳號）陸續發布：第 10–16 版；段落 29–31 的模型／viewer 在第 17–18 版上線，
  本段在第 19 版。前述「讀不到 artifact」是那個 session 的帳號權限問題，不代表沒有上線
- 只重傳變動的檔案（`git diff --name-only <上次發布的 commit> HEAD`），每批 ≤ 58 MB

24. [x] 段落 33：**命中爆光＋動作錄影**
    - 命中爆光：每個場景只建一盞可重用的 `PointLight`（強度 0 待命），命中時移到命中點、設成投射物顏色（近戰暖黃），
      強度 9 → 0.25 秒二次衰減。不要每次 new 一盞燈：燈光數量改變會讓所有材質重新編譯，打鬥中會卡
    - 錄影：競技場面板「● 錄 5 秒影片（WebM）」→ `canvas.captureStream(30)`＋`MediaRecorder`（vp9 → vp8 → webm）6 Mbps；
      在 claude.ai 內用 `downloads` 能力 `save({filename, data: blob})`（觀看者確認後存檔；發布時 `capabilities: {downloads: true}`），
      一般瀏覽器退回 `<a download>`；檔名 `arena-<角色組>-<動作>.webm`
    - 驗證：headless Chromium 下載得到有效 WebM（EBML 檔頭 1a45dfa3），用 `<video>` 解碼抽格確認畫面是對打過程；
      claude.ai 內的存檔確認框無法在本機測試

25. [x] 段落 34：**對打運鏡** — `viewer._startCine()`／`_updateCine()`／`_endCine()`（只在可互動的舞台；`scene.html` 截圖不受影響）
    - 距離依視角 30° 與畫面比例同時框住高度（最高角色 ×0.62）與寬度（對打組範圍＋0.7 m），×1.2 留白，
      但**不超過舞台原本的距離**：桌機舞台畫面接近正方形，只看寬度會算出 14 m → 鏡頭跑到競技場牆外
    - 環繞：±0.5 rad、週期約 29 秒；人多（距離被上限擋住）時不環繞 —— 鏡頭在柱圈外，一橫移就被柱子擋住
    - 命中震動 0.22 秒；拖曳畫面即交還控制權；切換其他動作時回到舞台原鏡頭（運鏡用自己的注視點，不改 `this.target`）
    - 起點在第一格才記錄：切換角色組時頁面會在載入後重設舞台鏡頭，若在 `_startCine` 當下記錄會從舊位置跳過來

26. [x] 段落 35：**錄影加 GIF**（競技場兩顆按鈕：「錄 5 秒（WebM）」「錄 4 秒（GIF）」）
    - GIF：`canvas.captureStream` → `<video>` → 12 fps 抽格縮到 480 px 寬 → 先全部抓完再編碼（邊抓邊編碼會讓錄影卡頓）；
      編碼器 `gifenc@1.0.3`（MIT，jsdelivr 動態 `import()`，按下才載入），每幀各自 256 色調色盤
    - 每幀延遲用**實際抓幀間隔**、錄滿 4 秒實際時間就停 → 慢裝置幀數變少但播放速度正確（無頭 swiftshader 只有 ~1.5 fps：5 幀／3.5 秒）
    - 正常 3D 卡下約 48 幀、2–3 MB；本機測試把 gifenc 的 CDN 請求導到 `/tmp/web/node_modules/gifenc`（`npm i gifenc@1.0.3`）

27. [x] 段落 36：**導演模式鏡頭**（多組對打時）— 取代人多時的靜止全景
    - `_startCine` 在「距離被上限擋住」且有 2 組以上時，替每組算一個鏡位（框住兩人、距離 ≤ 6.5 m 在柱圈內）；
      後排組（中心 z 小於全體中心）拉高仰角 0.42、距離 ×1.15，從前排頭上看過去
    - 切換：某組開始出招時 `_cineCut(組)`，距上次切換 ≥ 2.6 秒才切；鏡頭用指數平滑跟隨（約 0.6 秒），保留命中震動
    - 截圖 `assets/renders/stage_director.png`（Q版 → 水墨 → 體素 → 機甲）

28. [x] 段落 37：**glTF 驗證**（Khronos glTF Validator，Apache-2.0）— `tools/render/validate_gltf.mjs`
    - 用法：`(cd /tmp/web && npm i gltf-validator@2.0.0-dev.3.10) && VALIDATOR_DIR=/tmp/web node tools/render/validate_gltf.mjs`
      → 每個模型與 LOD 的 `validation: {errors, warnings, codes}` 寫進 `tools.json`；檢查台顯示「glTF 驗證」一列
    - 找到的錯誤：鐵鷹 47、夜梟 17 個 `ACCESSOR_VECTOR3_NON_UNIT`（切線長度 0：硬表面切角上 UV 退化的三角形）
      → `bc.fix_glb_tangents(path)`：直接改 GLB 的 BIN chunk，把壞切線換成與法線正交的單位向量（w=+1）；
      `build_character.main()` 與 `make_lod.py` 匯出後都會自動執行
    - LOD 原本不帶切線（validator 警告「需引擎自行產生」）→ 有法線貼圖的材質才 `export_tangents=True`
    - 保留的警告：`NODE_SKINNED_MESH_NON_ROOT`（蒙皮網格掛在骨架節點下）——Blender glTF 匯出器的固定輸出，Unity／Unreal／Godot／three.js 都能讀；
      頁面上會註明

    - 結果：46 個 GLB（12 程序化＋6 AI 後處理＋其餘 AI 原始＋20 LOD）**0 錯誤**，38 個警告全是上述匯出慣例
29. [x] 段落 38：**檢查台下載模型**（「⬇ 下載這個模型（zip：GLB＋LOD）」）
    - `fflate@0.8.2`（MIT，jsdelivr 動態載入）`zipSync`，GLB 不再壓縮（level 0，本身已壓縮）；附 README.txt（面數、骨架、貼圖、授權、物理骨說明）
    - `viewer.fetchGLB(url)`：先抓 .glb，失敗改抓 .b64.txt 解碼（artifact 不提供 .glb）；claude.ai 內經 `downloads` 能力存檔
    - 布丁 zip 8.8 MB（原始 5.8 MB＋LOD 1.9／1.1 MB）

30. [x] 段落 39：下載與錄影細節
    - 下載 zip 的 README.txt 列出每個動作的長度與命中時間（`clip.userData.hit`）→ 引擎端可直接設動畫事件
    - GIF「小檔」：360 px、10 fps、**全片共用調色盤**（取 0／33／66／99% 四幀合併量化；gifenc 第一幀帶 palette 成為全域色表，
      之後的幀不帶 palette 就沿用）→ 約為一般 GIF 的三分之一大小，代價是色帶

31. [x] 段落 40：**AI 模型 LOD** — Hunyuan3D／TripoSR 後處理 6 隻各出 LOD1（1 萬面＋1024）、LOD2（5 千面＋512），每個約 5 秒
    - AI 網格是 1–2 個連續零件，逐零件減面等同整體減面；細節在烘焙貼圖上，5 千面外觀與 2 萬面幾乎相同（程序化角色的小零件多，降面較吃力）
    - 驗證 58 個 GLB：0 錯誤

32. [x] 段落 41：**引擎匯入指南** — `docs/engine_import.md`（Unity glTFast／UE5 Interchange／Godot 4 原生匯入：
    命中事件、物理骨鏈與碰撞體命名、LOD 群組、材質與卡通 shader、常見問題）＋比較頁「匯入 Unity／Unreal／Godot」區段
    - `tools/export/clip_events.py`：直接讀 GLB JSON chunk 列出每個動作長度與 `extras.hit`（多數匯入器會丟掉動畫 extras），`--json` 輸出

33. [x] 段落 42：**Godot 4.4.1 實測匯入**（`tools/engine/godot/run.sh`：官方 release＋SHA512 校驗，headless）
    - 5 隻（鐵砧、ソラ、可可、魔女、AI カイ）：19 主骨＋物理骨／碰撞骨都在、動作長度與 `clip_events.py` 一致、Blink 保留
    - 被丟掉的：動畫 `extras.hit`、`_FACEMASK` 自訂屬性 → 指南改成實測結論
    - `SpringBoneSimulator3D` 驅動我們的骨鏈：拖動時鏈尖甩開 0.24–0.59 m（`check_springs.gd`）
    - 陷阱：腳本裡 `set_root_bone_name()` 解析不到 → 用 `set_root_bone(0, skel.find_bone(...))`；修改器結果只在 `skeleton_updated`
      當下可讀；headless 的 `surface_get_arrays()` 會卡住

34. [x] 段落 43：**Godot 彈簧骨一鍵設定** — `tools/engine/godot/spring_bones_from_names.gd`（`@tool`，掛在匯入的角色底下）
    - 執行時依骨骼名稱建 `SpringBoneSimulator3D`：每條 `spring_*_0 → spring_*_end` 一個設定（hair／cloth／skirt／cape 不同參數），
      `col_*` → 球、`cap_*` → 膠囊（長度取 `_end` 骨的 rest 位置、沿 +Y 置中）；節點不設 owner → 不寫進場景檔
    - 放棄 `.tscn` 範本：`set_editable_instance()` 會把網格／動畫／骨架整份存進場景（每隻 ~3 MB）
    - 陷阱：`SceneTree._initialize()` 加入的節點要等一個 `process_frame` 才會跑 `_ready`
    - `check_helper.gd`：10 隻角色每隻 2–19 條鏈＋7 碰撞體，拖動時鏈尖擺動 0.27–0.83 m；`run.sh` 一併執行
    - 比較頁下載 zip 附 `godot/spring_bones_from_names.gd`（artifact 以 `engine/spring_bones_from_names.gd` 提供），README 說明用法

35. [x] 段落 44：**Godot 卡通渲染**＋**Godot 實際出圖**
    - `toon.gdshader`（`light()` 半 Lambert 三階、陰影壓到最低階、fresnel 輪廓光）＋`toon_outline.gdshader`（cull_front 反向外殼，
      依 view 深度放大 → 螢幕上固定粗細）＋`apply_toon.gd`（`@tool`，把 StandardMaterial3D 換成 ShaderMaterial、貼圖照抄）
    - 出圖：`xvfb-run godot --audio-driver Dummy --rendering-driver opengl3 --resolution 480x600 --script res://render_shot.gd`
      （Mesa llvmpipe，OpenGL 4.5）；`run.sh` 有 xvfb 時一併出 PBR／卡通兩張；對照圖 `assets/renders/godot_toon_compare.png`
    - 陷阱：**`@tool` 腳本的型別推斷錯誤（`var x := 回傳 Variant 的呼叫`）在 `--script` 模式下不報錯而是卡死** → 型別寫明；
      用 `DisplayServer.window_set_size()` 改解析度會讓相機比例不一致 → 用 `--resolution`
    - 下載 zip 的 `godot/` 附四個檔（spring／toon 兩支腳本＋兩個 shader），README 說明

36. [x] 段落 45：**Godot 水墨 shader**＋**描邊修正**
    - `ink.gdshader`：亮度 → 墨色／宣紙、只保留真正的紅、三階 0.235／0.588／1.0、宣紙顆粒、`wash_floor` 0.35 自發光（陰影是淡墨不是黑）；
      `apply_toon.gd` 加 `style = "toon" | "ink"`（ink 預設描邊 0.0065、近黑色）；GLB 材質是雙面 → 兩個 shader 都 `cull_disabled`
    - **描邊 bug（段落 44 也受影響）**：Godot 渲染到貼圖時 y 翻轉，`PROJECTION_MATRIX[1][1] < 0` → 線寬換算是負的、外殼往內縮，
      薄布料內層的背面穿到正面 → 袖子／傘面整片黑。修正：`abs()`，並改成移動模型空間的 `VERTEX`（不直接寫 `POSITION`）
    - 排查過程：關掉描邊 → 黑塊消失（確定是描邊層）；試深度偏移兩個方向都怪 → 推論出是推的方向相反
    - 對照圖 `assets/renders/godot_ink_compare.png`（網頁水墨 vs Godot 匯入 vs Godot 水墨）

## 遊戲原型（使用者 2026-12-03：「接著做背景，嘗試做一款真正的遊戲，有基本的操作可以做」）
方向：網頁 3D 第三人稱競技場動作遊戲（three.js，與比較頁共用 viewer 的載入／彈簧骨／命中標註），另開一個 artifact。

37. [x] 段落 46：**遊戲場景「餘燼遺跡」**— `blender/build_level.py` → `assets/level/level.glb`（13 draw call、35,846 tris、1.75 MB）＋`level.json`
    - 中央沿用 `build_arena.py` 的競技場；64×64 m 高度場（廣場平坦、外圍沙丘、邊緣升高成懸崖）；四條石板路＋火把；
      北：殘破城門（倒塌的門楣可跳上）、東：有台階的石台（可跳上）、西：L 形斷牆、南：枯樹林＋巨石、外圍 40 顆懸崖巨石、遠山剪影
    - `level.json`（three.js 座標）：`heightmap`（65×65、1 m 間距）、`colliders`（圓柱／旋轉方塊，65 個）、`platforms`（可站上去的頂面，53 個：
      競技場地板、矮牆、石台、台階、倒塌門楣）、`bounds_r` 25、出生點
    - 陷阱：Blender 顏色屬性是**線性**值 → 設計用的 sRGB 色碼要先 `hex_rgb()` 轉換，否則地面整片偏白
    - 截圖 `assets/renders/level/`

38. [x] 段落 47：**玩家操控**— `site/game.html` ＋ `site/js/game/`（另開 artifact，見 CLAUDE.md）
    - `level.js`：高度場雙線性取樣；角色＝垂直膠囊（XZ 圓＋高度）；圓柱／旋轉方塊推出；平台頂面低於「腳＋0.36 m」就能直接走上去，
      更高的平台當牆；`bounds_r` 限制範圍；`solidAt()` 給鏡頭碰撞用
    - `actor.js`：12 個角色共用；材質依風格（動漫 toon＋SDF 臉影、水墨 ink、其他 PBR），沿用比較頁 viewer 的實作（已抽成 `toonMaterial()`／`inkMaterial()` 匯出）
      - 動畫控制器：所有動作 timeScale 0、時間由程式推進；各層權重和恆為 1（不會混到綁定姿勢）
      - 移動混合空間：Idle → Walk → Run 依實際速度混合，Walk／Run **共用相位**（兩個循環左腳同相）→ 加減速不會換腳；步頻＝速度÷步幅（`LOCO` × 腿長）
      - 遊戲速度：慢走 ≥1.3、跑 = 自然跑速 ×1.55（3.8–6.2 m/s）、衝刺 ×1.4；Q 版短腿靠加快步頻跟上
    - `player.js`：鏡頭相對移動、加速／煞車、空中控制、轉向；跳躍 v0 7.2 m/s、重力 22 → 約 1.2 m（跳得上矮牆和倒下的門楣）；
      **Jump 動畫的空中姿勢由垂直速度決定**（起跳 f13 → 頂點 f19 → 下落 f26），落地接著播 f28→f40，有輸入就提早取消；
      走出平台邊緣自動進入下落；招式＝角色的招牌動作，加速到「按下後約 0.42 秒命中」，命中影格（`extras.hit`）觸發特效，
      收招後段可被移動／跳躍取消；E 揮手
    - `camera.js`：繞角色環繞（拖曳／滑鼠鎖定）、滾輪／雙指縮放、跑步時慢慢轉到背後、沿視線往外探測遇到柱子／牆／地形就拉近
    - `fx.js`：火花、命中閃光、遠程招式的箭／光束／法球（比較頁的 2.2 倍速，逐步檢查不穿牆）
    - 畫面：天空球（天頂藍→地平線暖橘＋太陽光暈）、霧色＝地平線色、太陽陰影框跟著玩家並對齊貼圖像素、競技場四個火盆點光源
    - 操作：WASD／方向鍵、Shift 衝刺、C 切換慢走、空白鍵跳、J／左鍵招式、E 揮手；觸控：左半邊浮動搖桿、右半邊轉鏡頭、按鈕（跳／招式／衝刺）
    - 修場景：東側石台的台階原本以石台最高角為基準 → 第一階離地 0.67 m 走不上去；改成從台階腳下的地面量起、每階 ≤0.3 m（`build_level.py`）
    - 測試：無頭 Chromium 固定 1/60 秒步進＋腳本輸入（`window.__game.step(dt, input)`），檢查跑速、跳高 1.12 m、落地、招式、爬台階、
      撞柱不穿透、走出石台邊緣下落；截圖 `assets/renders/game/controller.png`
    - 陷阱：`OutlineEffect` 的預設粗細／顏色存在閉包裡，改屬性無效 → 換角色時重建；本機測試伺服器沒有發布時的 `[hidden]` 樣式 → 頁面自己加

    - **已發布（遊戲 artifact）**：https://claude.ai/artifact/N97KhyWFhbVv6y3ykHWzUm（更新時傳這個 `url`；比較頁是另一個）
39. [x] 段落 48：**敵人與戰鬥**
    - 對手和玩家用**同一個**控制器（`player.js`）；`ai.js` 的 `Brain` 只產生「搖桿＋按鍵」輸入（鏡頭 yaw 0）→ 走、跳、出招、受擊都共用
      - 近戰：靠近到攻擊距離就出招；遠程（Shoot／Snipe／Aim／Cast）：保持 5–11 m、側移、視線沒被擋才開火；彼此保持距離；卡牆就繞一下
      - 同時最多 2 個對手出招；對手出招前搖較長（命中前 0.68 秒，玩家 0.42 秒）→ 看得到蓄力、閃得開
      - 遠程對手蓄力時有一條紅色瞄準線、子彈 7–8.5 m/s（測試時 12–30 m/s 太快，機器人完全躲不掉）
    - 命中判定在招式的 `extras.hit` 影格：近戰＝距離（半徑＋0.5×身高，0.7–1.3 m）＋正前方 ±70°（布丁 Twirl、青蓮 Dance 是 360°）＋高度差（跳起來可躲）；
      遠程＝投射物逐步檢查身體膠囊；玩家招式會**自動瞄準**搖桿／面向附近的對手
    - 受擊：扣血、火花＋閃光、白閃、雙方 hit-stop 0.075 秒、擊退、播 Hit（打斷還沒命中的招式）；玩家受擊鏡頭震動＋0.9 秒無敵
    - 倒地：Hit 後往後倒（根節點 YXZ 旋轉）、躺著、沉入地面後移除
    - 波次：2／3／4 名對手（HP 80／100／120、速度 0.7–0.82×），從四個出生點中離玩家最遠的幾個**跳進場**；每波之間回 35 HP；
      對手隨機抽（不含玩家自己的角色），用 **LOD1** 模型（同骨架同動作、約 1/3 下載量），下一波在戰鬥中預先下載；同角色多隻用 `SkeletonUtils.clone`、材質每隻各自一份（白閃不會互相影響）
    - HUD：玩家血條、波次／剩餘對手、對手頭上血條、跳出的傷害數字、波次橫幅、勝利／倒下結算（擊倒數、受到傷害、用時）＋再玩一次
    - 描邊：改成一個 `OutlineEffect`，粗細／顏色寫在每個材質的 `outlineParameters` → 卡通、水墨、PBR 角色可以同場
    - 鏡頭：外圍懸崖巨石沒有碰撞體 → `solidAt()` 把 `bounds_r + 2.5` 以外當成實心；火把等細柱不擋鏡頭
    - 打光：加一盞柔和環境光（卡通／水墨材質吃不到環境貼圖，深色衣服在牆影裡會變全黑）
    - 平衡測試：無頭機器人（追最近的對手、在距離內出招、看到蓄力就後退、看到子彈就側閃）跑完整局：
      鐵砧**勝利**（9 擊倒、受 120 傷害、109 秒）；翠羽打到最後 1 名；カイ 第三波倒下 → 人類玩家應可過關但有挑戰
    - 截圖 `assets/renders/game/combat.png`

40. [x] 段落 49：**選角畫面、音效、暫停**
    - 選角畫面：12 張角色卡（`site/img/cards/<id>.jpg`，180×240，由 `tools/render/make_cards.py` 從 studio 截圖裁切，共 108 KB）＋
      風格・攻擊方式標籤（近戰／遠程／迴旋）；點卡片就載入該角色（顯示下載量），下方顯示招式名稱；記住上次選的角色（localStorage）
    - 流程：選角 → 開始戰鬥 → 暫停（Esc、離開滑鼠鎖定、右上「暫停」）→ 繼續／重新開始／中途換角色（血量與波次保留）→ 結算 → 再玩一次／換角色
      - `Game.reset()`：清掉對手與飛行中的投射物、玩家回出生點滿血（回選角畫面用）；`newRun()` = `reset()` + 第一波
      - `start()` 加世代計數：同一影格內 `stop()` 再 `start()` 不會跑出兩個迴圈（之前會變兩倍速）
      - 結算後換角色：舊角色是倒地狀態也不會把「死亡」帶給新角色（只有對戰中換角色才保留血量）
    - 音效 `site/js/game/sfx.js`：全部用 WebAudio 合成（不用下載、沒有授權問題）——揮擊（濾波白噪音）、命中（高頻爆裂＋低頻悶擊）、
      受傷、擊倒、跳躍、落地、射擊（箭／法球／光束三種）、波次號角、勝利／倒下的四音旋律、按鈕聲；DynamicsCompressor 防止同時多聲爆音
      - 第一次點擊才建立 AudioContext（瀏覽器規定）；依與玩家的距離衰減；對手的聲音較小；遠程招式不播揮擊聲
      - M 鍵／右上按鈕靜音（記在 localStorage）
    - 平衡：每波遠程對手上限 1／1／2（兩個遠程一起風箏時，近戰角色第二波就撐不住）；機器人鐵砧打到第三波最後 1 名
    - 手機：選角卡片 4 欄、窄螢幕波次標籤移到左上血條下方、卡片可捲動且開啟時捲回頂端
    - 測試：無頭 Chromium（桌面 1100×680、iPhone 13）走完 選角 → 換角色 → 開始 → Esc 暫停 → 繼續 → 靜音 → 倒下 → 結算 → 換角色 → 新一局
    - 截圖 `assets/renders/game/select.png`

41. [x] 段落 50：**閃避衝刺、輸入緩衝、個人紀錄**
    - 閃避（Q／滑鼠右鍵／觸控「閃」）：往搖桿方向低身衝刺 0.3 秒約 2.7 m（速度 13 m/s 二次遞減），沒按方向就往後跳、保持面向；冷卻 0.8 秒
      - 姿勢沿用 Jump 片段 f9 的蹲低＋手往後擺，加上以腳為支點前傾 0.3 rad（後跳後仰 0.12）；揚起塵土（`fx.sparks(..., { dust: true })`：不發光、慢、有阻力）
      - **衝刺期間整段無敵**：近戰命中判定直接略過、投射物穿過身體（`Game._evade()` 每次閃避記一次「閃避」→ 浮字＋清脆音效＋結算統計）
      - 對手的瞄準在命中影格才決定 → 太早閃會被重新瞄準打中，要看準蓄力尾段
    - 輸入緩衝：攻擊／跳躍／閃避提早按（閃避中、落地、收招）會保留 0.2 秒，一能動就觸發；玩家的自動瞄準改成「真正出招時」才計算（`Player.aim`）
    - 對手 AI：遠程對手被近身且玩家正在出招時，40% 機率往後側閃開（之後 5–8 秒不再閃）；**2.2 m 內不開槍**（近身是近戰角色的回報）
    - 個人紀錄（localStorage `ember.best`，只存在這個瀏覽器）：通關以用時比、沒通關以波次→擊倒數比；結算顯示「新紀錄！」、選角卡片標「通關」、選角資訊顯示最佳紀錄
    - 結算多一格「閃避成功」；觸控按鈕改成 跳／閃／衝刺 三顆小鈕＋大招式鈕，閃避冷卻中按鈕變淡
    - 測試（`dodge_check`）：衝刺 2.74 m／0.317 秒、後跳 2.79 m 面向不變、閃避中按攻擊會在結束後出招；
      站著被打 −10、命中前 0.05 秒閃避 → 「閃避」無傷、提早 0.3 秒閃避 → 離開攻擊範圍無傷、迎著子彈衝過去 → 穿過無傷
    - 平衡（機器人會用閃避）：一開始機器人追著會閃的遠程對手繞場邊 60 秒、被近距離連射 → 加上「2.2 m 內不開槍」並降低閃避頻率後，
      鐵砧與カイ 兩局都在 120 秒測試時限內打到第三波（カイ 剩最後 1 名 18 HP）
    - 截圖 `assets/renders/game/dodge.png`

42. [x] 段落 51：**首領戰**（第 4 波）
    - 首領＝放大 1.75 倍的機甲（鐵鷹 MK-II；玩家選鐵鷹時換成夜梟），用 LOD1 模型、4.07 m 高、HP 560
      - `Actor.load(spec, progress, url, scale)`：縮放後再量身高／腿長／半徑 → 步幅、速度、攻擊距離、碰撞膠囊都跟著變大
      - **霸體**（`Player.armor`）：會扣血、閃白、hit-stop，但不會被打出硬直
    - `ai.js` `BossBrain`：走到中距離繞圈、光束（16 傷害、命中前 0.8 秒蓄力＋瞄準線），每 5–7.5 秒**跳躍重擊**：
      - `Player.slam(x, z)`：蹲低 0.75 秒（落點出現閃爍的紅圈 `fx.target()`）→ 拋物線跳過去（vy 9.5、約 0.86 秒）→ 落地觸發 `onLand`
      - 落地：正下方 26 傷害；**衝擊波環**（`fx.shockwave()`）0.7 秒擴散到 7 m，環掃過玩家時 18 傷害——**跳起來**或**閃避**就能躲（算「閃避成功」）；站在石台上不會被打到
      - 玩家站在腳邊（貼身輸出）→ 0.5 秒內原地踩踏，逼玩家閃
    - 首領半血時召喚 2 名近戰部下（HP 60），部下下載中不算清場
    - HUD：「首領戰」標籤、上方大血條（名字＋紅色長條）、首領出場橫幅＋低沉號角、增援橫幅；蓄力和落地有專屬音效（伺服嗡鳴、低頻爆炸）
    - 測試（`boss_check`）：直接跳到首領波，腳本控制重擊：站著 −18、跳過 → 閃避、閃避 → 閃避；落點誤差 < 0.1 m；霸體不硬直；半血召喚 → 全滅 → 勝利
    - 機器人（會跳衝擊波、會離開紅圈）用鐵砧**打通全部 4 波**：12 擊倒、受 156 傷害、閃避 18 次、210 秒
    - 截圖 `assets/renders/game/boss.png`（左：蓄力紅圈，右：衝擊波）

43. [x] 段落 52：**可破壞物件、掉落物、三段連擊**
    - `site/js/game/props.js`：14 個陶罐／木箱（three.js 現做：陶罐是 LatheGeometry＋深色腰帶，木箱是方塊＋兩道箍；不用下載）
      - 擺放：固定亂數種子 → 每局相同；在柱子／牆邊 0.55–1.05 m、平地、離出生點和對手落點 3.2 m 以上、彼此間隔 1.8 m
      - 每個物件登記一個圓柱碰撞體到 `level.colliders`（打破時移除）；開局重置、每波開始把打破的補回來
      - 玩家的近戰（同一套距離＋±70° 判定）和遠程子彈都能打破；碎片 `fx.debris()`：材質碎塊會翻滾、落地反彈、淡出
    - 掉落（40% 補血、20% 燃燒）：光球跳出來落在旁邊、上下浮動，玩家 2.4 m 內會被吸過去，20 秒後閃爍消失
      - 補血（綠）＋20 HP；燃燒（橘）8 秒：傷害 ×1.5、出招加快（前搖 ×0.8），身上冒火星，血條下方有計時條
      - 光球核心用不透明顏色（只用加法混色在亮沙地上會變成白色）＋外層光暈
    - 三段連擊：上一招可取消後 0.45 秒內再按 → 連段 1→2→3，第 3 下是**重擊**（前搖再快 15%、傷害 ×1.6、擊飛、hit-stop 加長、大字傷害＋低沉音效）
      - 近戰出招會往自動瞄準的目標**踏步**（最多 1.2 m，0.16 秒）；一般命中的擊退縮短（3.5 → 2），連段才接得上
      - 連擊數（中間沒被打、每下間隔 < 2.5 秒）顯示在右側，10 連以上發光；結算顯示最高連擊
    - AI：卡在矮牆（< 1 m）就跳過去、空中繼續朝目標；其他障礙換邊繞（之前遇過對手和機器人隔著競技場矮牆互卡 100 秒）
    - 首領：玩家貼身時的原地踩踏改成至少間隔 2.6 秒（加上踏步後近戰角色一直貼身，首領每 2 秒就踩一次）
    - 測試（`props_check`）：14 個物件（4 木箱）、打破 → 碎片＋掉落、補血 50→70、燃燒 8 秒；
      連段 `1 2 3! 1 2 3!`、傷害 `34 34 54!`、燃燒時 `51 51 82!`；子彈也能打破
    - 機器人整局：カイ **通關**（105 秒、12 擊倒、最高 9 連擊）；鐵砧在首領剩 98/560 時倒下 → 前三波變快、首領仍有挑戰
    - 截圖 `assets/renders/game/props.png`

44. [x] 段落 53：**首領專屬招式：飛彈齊射＋暴怒第二階段**
    - 飛彈齊射（`Game.bossBarrage()`）：首領舉手（`Wave` 動作，新狀態 `channel` 原地 1.2 秒），肩上射出一排光彈；
      地上出現 5 個紅圈（第 1 個在玩家腳下，其餘在周圍 2–6.5 m、彼此間隔 ≥ 1.9 m、跳過懸空處），
      每個紅圈內部的圓盤逐漸填滿＝倒數，1.25 秒起每隔 0.17 秒落下一顆（最後 0.45 秒看得到砲彈從天而降，`fx.fall()`）
      - 爆炸：半徑 1.5 m、14 傷害；走出紅圈或閃避（算「閃避」）都能躲；圈內的陶罐／木箱一起炸碎（`props.blast()`）
      - 招式輪替：第一招是跳躍重擊，之後重擊／齊射交替；玩家貼在腳下（< 半徑＋2.2 m）時重擊改成原地踩踏
      - 貼身的近戰玩家也會遇到齊射：首領舉手的 1.2 秒可以白打，但第一顆落在腳下 → 必須離開（之前只判斷距離，近戰角色永遠看不到齊射）
    - 暴怒（血量 ≤ 50%，和召喚部下同時）：橫幅「暴怒」＋低吼音效、首領血條變紅發光並加註「暴怒」
      - 移動 ×1.25、光束前搖 ×0.85；招式冷卻 5–7.5 → 3.5–5 秒（從最後一跳落地前起算）
      - 跳躍重擊落地後 0.3 秒內**再跳一次**追向玩家（前搖 0.45 秒；腳下原地踩踏不追跳，否則貼身近戰每 3 秒吃兩道衝擊波）；齊射變 8 顆
      - 外觀：`Actor.tint`（新的 `withTint()` 著色器掛勾，在打光後混入顏色，排在受擊閃白之前）→ 全身紅色脈動＋身上冒紅色火星；
        同一個掛勾也讓燃燒中的玩家微微發橘光
    - 首領倒下時空中還沒落地的砲彈直接消失；新音效：發射（連續發射聲＋上升嘶聲）、爆炸、暴怒低吼
    - 測試（`barrage_check`）：站著 −14、走出紅圈 0、爆炸前一刻閃避 → 閃避；紅圈內的陶罐被炸碎；
      暴怒後 speedScale 0.8 → 1.0、tint 0.22、跳兩次（charge 0.00 → slam 1.57 → charge 1.88 → slam 3.17）
    - 機器人只打首領（`BOSS_ONLY=1`）：カイ 2/2、鐵砧 1/1 通關（每場 3–5 次齊射、0 次被砲彈打中）；ソラ（遠程機器人）被光束＋衝擊波磨死
      - 調整過程：一開始暴怒時光束冷卻縮短＋原地踩踏也追跳 → カイ 0/2；改回原本光束冷卻、踩踏不追跳後通關
    - 截圖 `assets/renders/game/barrage.png`（左：齊射紅圈與落下的砲彈；右：暴怒）

45. [x] 段落 54：**場景互動：可打翻的火盆**（`site/js/game/braziers.js`）
    - 關卡 GLB 依材質合併，四個火盆沒辦法單獨移動 → 載入時把火盆位置（半徑 6.2 m、45°＋k·90°）附近、2 m 以下的
      iron／brass／fire 三角形從 index 裡剔除，再用 three.js 照 `build_arena.py` 的尺寸重做（三腳架、半橢球火盆、黃銅邊、兩層火焰）
    - 打翻：玩家近戰、子彈（判定半徑多 0.12 m，因為子彈從右手出發、偏離中線約 0.55 m）、首領砲彈爆炸
      - 繞著前腳（往外 0.3 m）倒下 0.5 秒（像棍子一樣加速）＋落地小彈跳；碰撞體移除
      - 往外打的會被競技場矮牆擋住、往旁邊滾 → 火一定落在場地地板上（不然會整片埋進牆裡）
    - 火堆：倒下處前方 1.45 m、半徑 1.5 m、燒 7 秒（最後 1.5 秒火焰縮小、焦痕再留 2 秒）
      - 每 0.4 秒對站在裡面的**對手** 6 傷害（無硬直、無 hit-stop，首領也會燒、會觸發暴怒）；**不會燒到玩家**
      - 火盆原本的閃爍點光源移到火堆上（不新增光源 → 不會重新編譯材質），火滅時熄掉
      - 對手 AI 會繞開火堆（被擊退或引誘進去才會燒）；首領不閃
    - 每波開始火盆扶正、重新點燃；新局全部重置；新音效：打翻（金屬聲＋炭火噴出）、燃燒滋滋聲
    - 測試（`brazier_check`）：近戰打翻 0.4 秒倒地、0.9 秒起火、碰撞體移除；火中對手 1 秒 −12、玩家 0；
      近戰 AI 最近只到火堆中心 1.79 m（半徑 1.5）；子彈與砲彈都能打翻；燒完熄燈、下一波全部扶正
    - 修正：近戰往上的判定改成至少 0.8 m（原本是身高 ×0.6）→ Q 版角色（身高 ~1 m）打不到站在 0.7 m 矮牆上的對手，
      機器人可可跟牆上的カイ僵持 200 秒
    - 機器人整局：カイ通關（138 秒，打翻 2 個火盆）；可可修正後打到首領（修正前卡在第 2 波）
    - 截圖 `assets/renders/game/brazier.png`

46. [x] 段落 55：**爆發（量表必殺技）**
    - 量表 0–100：命中 +8、重擊 +12、擊倒 +6、被打 +傷害 ×0.6（越被壓著打越快滿 → 翻盤手段）；爆發自己的命中不回量表
    - 滿了按 **E**（觸控：新的「爆」按鈕，外圈是填充進度，滿了變金色閃爍）→ 蹲 0.2 秒、原地跳起（vy 7.5）、落地放出金色衝擊波
      - 半徑 4.5 m 內所有對手 70 傷害（燃燒中 ×1.5）＋擊飛；首領也吃傷害（不會被擊退）；正在閃避的對手算閃過
      - 範圍內陶罐／木箱碎裂、火盆翻倒；從按下到落地後一點點都無敵（1.3 秒）
      - 沿用首領跳躍重擊的 `Player.slam()`（加了 `vy` 參數）＋ `onLand`，不需要新動作
    - 表情動作（揮手）從 E 改到 G；鍵位說明、選角畫面操作說明都加上爆發
    - HUD：血條下方的爆發條（滿了顯示「爆發 E」並閃爍）、「爆發就緒」浮字＋音效、落地「爆發！」＋低音爆炸和弦
    - 手機版：左上標題板多了一列 → 波次牌／首領血條改成依標題板實際高度往下排（CSS 變數 `--brand-h`，HUD 每幀量測），不再互相蓋住
    - 測試（`burst_check`）：命中一次 +8；未滿按鍵無效；滿了觸發 `ready`；蹲→跳→落地→移動，0.87 秒落地，全程無敵；
      範圍內兩名對手各 −70
    - 機器人（量表滿且 4.2 m 內有 2 名對手或首領就放）整局：カイ 109 秒、ソラ 75 秒、鐵砧 104 秒 **全部通關**（各用 1–3 次）
    - 截圖 `assets/renders/game/burst.png`（左：衝擊波＋就緒的量表；右：手機觸控按鈕）

47. [x] 段落 56：**難度選擇（簡單／普通／困難）**
    - `DIFFS`（`main.js`）：開局時固定（`game.diff` → `game.RD`），中途暫停不能改（暫停卡片隱藏難度列，「重新開始」才套用）

      | | 對手血量 | 玩家受傷 | 對手前搖 | 攻擊間隔 | 波間補血 | 每波人數 |
      |---|---|---|---|---|---|---|
      | 簡單 | ×0.75 | ×0.7 | ×1.2 | ×1.3 | +50 | 2／3／4 |
      | 普通 | ×1 | ×1 | ×1 | ×1 | +35 | 2／3／4 |
      | 困難 | ×1.25 | ×1.25 | ×0.9 | ×0.8 | +25 | 2／4／5 |

      - 首領與召喚的部下也套用血量倍率；所有打到玩家的傷害（光束、重擊、衝擊波、砲彈）都乘玩家受傷倍率；首領招式冷卻也乘攻擊間隔
    - 選角卡片：「開始戰鬥」左邊的三段選擇（記在 `ember.diff`）；個人紀錄依難度分開（普通沿用舊的 key，其他是 `角色@hard`），
      角色卡「通關」標記、選角說明列、結算文字都顯示目前難度
    - 修正：每波遠程對手上限原本寫 `k + 1 < WAVES.length`，加了首領波之後第 3 波也只剩 1 名 → 改成以一般波數計算（1／1／2）
    - 機器人整局：普通 カイ／ソラ／鐵砧 全部通關（段落 55）；簡單 可可通關只受 17 傷害；
      困難 カイ打到第 3 波、鐵砧第 2 波、ソラ打到首領後倒下（第一版困難＝第 1 波就 3 人、傷害 ×1.35 → 機器人第 1 波就倒，調降）
    - 截圖 `assets/renders/game/difficulty.png`

48. [x] 段落 57：**無盡模式**
    - 選角卡片多一列「模式：關卡／無盡」（記在 `ember.mode`，開局時固定 → `game.runMode` → `game.endless`；暫停時隱藏）
    - 波次由 `endlessWave(k)`（`main.js`）產生，關卡模式仍用 `WAVES`；遊戲內一律經 `game.waveAt(k)`／`game.waveTotal`（無盡＝`Infinity`，不會「通關」）

      | 波 | 人數 | 血量 | 速度 | 遠程上限 | 對手傷害 |
      |---|---|---|---|---|---|
      | 1–3 | 2 | 80→100 | 0.70→0.74 | 1 | 10 |
      | 4、6 | 3 | 110、130 | | 1→2 | 10 |
      | 7–9 | 4 | 140→160 | →0.86 | 2 | 10 |
      | 11–12 | 5 | 180、190 | →0.92 | 3 | 10 |
      | 13 起 | 6 | 200 | 0.95 | 3 | 每波 +8%（11、12、13…） |

      - 每 5 波是首領：鐵鷹／夜梟輪流（玩家本身是機甲就換另一台），血量 560 起每次 +30%（560、728、896…），半血照樣暴怒＋召喚
      - 難度倍率照樣套用（困難每波多 1 人）；波間補血、陶罐木箱補回、火盆重新點燃都和關卡模式相同
    - 紀錄：無盡另存（`角色@endless`、`角色@hard@endless`），比「撐到第幾波 → 擊倒數」；角色卡角標顯示最佳波數（關卡模式仍是「通關」）
    - HUD：波次牌「無盡 · 第 n 波（首領戰）· 對手 x」、橫幅「第 n 波」；結算「【無盡・普通】你撐到第 n 波，擊倒 k 名對手」
    - **修正首領卡牆**：玩家跑到外圈廢墟（距離 > 16 m、中間隔著環形矮牆）時，首領會一直頂著牆走、完全不出招（沒有尋路）
      → 新增「追擊跳躍」：太遠時跳向玩家、落在玩家前方 5 m（最多 13 m 一跳，照樣有落點標記與衝擊波）。
      實測玩家停在牆外 28 m：1.7 秒起跳、第二跳就到身邊開始正常出招
    - **遠程對手不再無限風箏**：原本近戰英雄貼身時遠程對手每次揮擊都退一步，可以把人沿外圈廢墟拖著跑（實測 ソラ 34.8 秒、揮空 19 次才抓到）
      → 被貼身追 2.5 秒後會「喘氣」站定 1.2 秒（`Brain.pressT`）；同樣測試（`kite_check`，ソラ／萊拉／魔女各兩輪）最慢 12.4 秒抓到
    - 機器人整局（普通）：鐵砧第 5 波（首領剩 26 血）、可可第 6 波、カイ第 9 波、ソラ第 11 波（打倒第 10 波的夜梟）
      （測試機器人追擊時加上衝刺，原本追不到拉開距離的遠程對手）
    - 截圖 `assets/renders/game/endless.png`

49. [x] 段落 58：**設定頁**
    - 選角／暫停卡片的「設定」按鈕 → 卡片換成設定頁（Esc 或「完成」回到原本的卡片；「恢復預設」一鍵還原）
      - 鏡頭靈敏度 ×0.4–2.0（滑鼠、觸控拖曳都套用）、上下反轉、鏡頭自動轉回背後（跑動時慢慢轉到角色後方，可關）、
        畫面震動（可關，給容易暈的人）、音量 0–100%（和「音效／靜音」開關分開）
      - 記在 `ember.prefs`（JSON），載入完成後套用；`FollowCam` 新增 `sens`／`invertY`／`follow`／`shakeScale`，`Sfx.setVolume()`
    - 測試（`ui58`，桌面 1100×680 與 iPhone 13）：預設拖曳 yaw −0.18／pitch +0.105 → 反轉＋×2 後 −0.36／−0.21；
      重新整理後設定仍在；暫停卡片進出設定後仍是暫停狀態；選角卡片在 680 高仍不需捲動
    - 截圖 `assets/renders/game/settings.png`

50. [x] 段落 59：**畫面外對手指示箭頭**
    - 不在畫面內（或在鏡頭後方）的對手，在畫面中央的橢圓（寬 80%、高 72%）上顯示一個指向它的小三角
      - 方位以「玩家為中心、隨鏡頭轉」的地面角度計算：上＝前方、左右＝兩側、下＝背後（第一版用鏡頭空間 3D 方向，
        鏡頭往下俯視時「在鏡頭旁、畫面下方外」的對手會被算成前方 → 改成地面角度）
      - 越近越不透明（0.4–1）；對手正在出招／蓄力／召喚時箭頭放大閃動（「背後有人要打你了」）
      - 首領：較大的深紅箭頭＋金邊（純金色在沙地上幾乎看不見）
      - 在畫面內的對手不顯示箭頭（頭上已有血條）；`prefers-reduced-motion` 時不閃動、改成固定放大
    - 注意：箭頭 class 原本叫 `boss`，和首領血條 `.boss`（fixed 定位、寬度）撞名 → 改 `big`
    - 測試（`edge_check`，桌面＋iPhone 13）：左方 −95°、背後 175°、右方 82°、前方（畫面內）無箭頭、首領背後蓄力 −167° 閃動
    - 截圖 `assets/renders/game/offscreen.png`（上：左方與背後的對手；下：背後蓄力中的首領）

51. [x] 段落 60：**操作手感改版（主流按鍵、滑鼠、轉向、流暢度）**（使用者回饋：鍵盤操作不順、轉向不順、希望滑鼠可控、手機也要能玩）
    - 先確認：artifact 檢視器的 iframe 有 `allow-pointer-lock`（用探針頁在真實檢視器裡實測 `requestPointerLock` 成功）→ 滑鼠鎖定轉視角可用，按「開始戰鬥」就會鎖定
    - 按鍵改成主流動作遊戲（原神類）配置：

      | 動作 | 鍵盤＋滑鼠 | 只用鍵盤 | 手機 |
      |---|---|---|---|
      | 移動 | WASD／方向鍵 | 同左 | 左半邊拖曳 |
      | 轉視角 | 移動滑鼠（鎖定）、滾輪縮放 | — | 右半邊拖曳、雙指縮放 |
      | 攻擊 | 滑鼠左鍵（連點三段） | J | 招式 |
      | 閃避 | 滑鼠右鍵／點一下 Shift | L | 閃 |
      | 衝刺 | 按住 Shift | 同左 | 衝刺（切換） |
      | 跳躍 | 空白鍵 | K | 跳 |
      | 爆發 | Q（E 也可以） | 同左 | 爆 |

      - 原本 Q＝閃避、E＝爆發 → Q 改成爆發（原神的元素爆發鍵），閃避改到右鍵／Shift
      - 輸入多了 `hold`（攻擊鍵仍按著：J、左鍵、觸控「招式」）→ 下一段蓄力攻擊用
    - 轉向：原本每幀以指數趨近（180° 轉身第一幀就轉 40°，看起來像瞬間扭過去）→ 改成有上限的角速度（`TURN`：約 750°/秒，小角度仍平滑收尾），
      180° 轉身每幀最多 12°、約 0.3 秒轉完；攻擊自動瞄準也改成 0.1 秒內快速轉過去（`faceTo`），不再瞬間轉向
    - 急轉時稍微減速（全反向 80%），避免全速側滑；第一版減到 35%，機器人躲首領重擊變慢、三場全輸 → 調輕
    - 鏡頭：滑鼠鎖定時不再自動轉回背後（原本會和滑鼠搶鏡頭）；沒鎖定時只有「往前跑」才慢慢跟到背後，
      側移（A／D）不再讓鏡頭跟著轉、角色繞圈
    - 流暢度：連續 3 秒低於約 45 fps 就把畫面像素密度降 0.25（最低 0.75，不會再升回去以免來回跳）；設定頁可關「自動降低解析度」
    - 測試（`feel_check`）：按鍵對應、Shift 點按＝閃避＋按住＝衝刺、J 按住＝hold；180° 轉身每幀 ≤12.4°；
      側移 3 秒鏡頭 0° 不動、往前右跑鏡頭跟到背後、滑鼠鎖定時不動；30 fps 時像素密度 1 → 0.75
    - 手機（`touch60`）：招式按下／按住／放開、閃、跳、左側搖桿、右側拖曳轉鏡頭都正常
    - 機器人整局（普通，三角色）：新舊操作受到的總傷害相近（394 vs 414），勝負互有（首領戰隨機性大）

52. [x] 段落 61：**每個角色多三種攻擊方式**（使用者：每個角色都應該有更多攻擊方式；先做全角色共用的，下一段做各角色專屬 E 技能）

    | 攻擊 | 怎麼按 | 近戰角色 | 遠程角色 | 傷害 |
    |---|---|---|---|---|
    | 普通連擊 | 連點左鍵／J／招式 | 三段，第三段重擊 | 同左 | 34（第三段 ×1.6） |
    | **蓄力攻擊** | 按住攻擊鍵：先出一般攻擊，繼續按住進入蓄力（金光、手上火花），0.65 秒「蓄滿」，放開出招 | 360° 橫掃＋觸及 +1 m＋衝擊環 | 大型高速箭／彈，**貫穿**整條線上的對手（只被牆擋） | ×2.2（75） |
    | **下落重擊** | 空中按攻擊 | 直直衝下，落地 2.4 m 衝擊波 | 同左 | ×1.6（54） |
    | **衝刺攻擊** | 閃避結束 0.3 秒內按攻擊 | 突進最多 2.4 m 的快速重擊 | 三發扇形射擊（每發 ×0.9，近距離可以全中） | ×1.5（51） |

    - `player.js`：`HEAVY` 參數；新狀態 `windup`（定格在招式動作 45% 的姿勢，可以轉向、閃避取消蓄力）與 `plunge`（下落中，落地時 `onLand(f, false, true)`，
      再從命中影格播完招式）；`_attack(yaw, aim, kind)` 的 `kind` = `charged`／`dash`／`plunge`（重擊不算進三段連擊）
    - `main.js`：`HEAVY_HIT`（倍率、追加距離）、`_blow(att, kind)`、`_plungeHit()`、`_struck()`（貫穿彈打碎陶罐／翻倒火盆後繼續飛）；
      `fx.shoot` 的 `spec.scale` 放大蓄力彈
    - 只有玩家角色有，AI 對手不會用（不影響難度）；觸控「招式」按住＝蓄力、空中按＝下落、閃完按＝衝刺
    - 音效：蓄滿（雙聲叮）、重擊放出（低沉呼嘯）、下落（下滑哨音）；浮字「蓄滿」
    - 測試（`heavy_check`，對手凍結、血量 1000）：鐵砧 蓄力前後兩名各 75、太早放開只是一般 34、下落 1.6 m 內 54／4 m 外 0、
      閃避後突進 51（不閃避同距離打不到）；ソラ 蓄力彈貫穿 5 m 與 9 m 兩名各 75、旁邊的不受傷、衝刺三發扇形
    - 機器人整局（會自動在閃避後出衝刺攻擊）：カイ、ソラ都通關
    - 截圖 `assets/renders/game/heavy.png`（左：蓄力金光；右：放開橫掃）

53. [x] 段落 62：**各角色專屬 E 技能**（`site/js/game/skills.js`）

    | 角色 | 技能 | 冷卻 | 效果 |
    |---|---|---|---|
    | 鐵砧・布蘭 | 地裂 | 7 s | 前方連續四道地面爆裂（每名對手一次 38） |
    | 翠羽・萊拉 | 森林祝福 | 11 s | 自己回 25 血；3.6 m 內對手被藤蔓纏住 2.2 秒（18） |
    | 蒼嵐・ソラ | 箭雨 | 8 s | 目標處 2.4 m 範圍降下 11 支箭（每支 16） |
    | 緋槍・カイ | 烈焰突進 | 6 s | 無敵突進約 6 m，貫穿路上所有對手（44） |
    | 布丁 | 甜點旋風 | 10 s | 旋轉 2 秒、可移動，每 0.25 秒打周圍（12） |
    | 可可 | 巧克力護盾 | 11 s | 護盾吸收 45 傷害 4 秒，破掉或到時爆開（3 m，35） |
    | 鐵鷹 MK-II | 光束掃射 | 9 s | 11 m 光束橫掃前方 70°（40，被牆擋） |
    | 夜梟 RX-9 | 震撼彈 | 8 s | 拋擲手榴彈，2.6 m 爆炸（40）＋暈眩 1.6 秒 |
    | 方塊遊俠 | 方塊轟炸 | 9 s | 三塊方塊砸向最近的三名對手（各 45，金色落點預告） |
    | 方塊魔女 | 毒沼 | 10 s | 毒藥瓶落地成 2.5 m 毒池 4.5 秒（每 0.5 秒 7＋減速） |
    | 墨白 | 墨劍氣 | 6 s | 月牙劍氣飛 14 m，貫穿整條線（52） |
    | 青蓮 | 蓮傘護體 | 9 s | 旋傘震開 3.2 m 內對手（30），之後 2.2 秒擋下所有射向她的子彈 |

    - 按 **E**（觸控「技」按鈕）；只用角色原有動作（自己的招式或揮手 `Wave`）＋特效，不需重建模型；效果在動作的命中影格觸發
    - 施放中為 `skill` 狀態：被打仍會扣血但不會被打斷（霸體）；カイ 突進用 `skillVel` 帶著走、布丁旋風可移動（`skillMobile`）
    - `main.js` 共用工具：`skillArea`（範圍傷害，`soft`＝不硬直的小跳數）、`skillHit`、`skillTarget`、`later`（延遲效果）、`zone`（持續效果）、`shieldUp`；
      對手狀態 `stunT`（暈眩／纏繞：不動）與 `slowT`（減速一半），首領暈眩只吃 35%；技能傷害不加爆發量表
    - HUD：爆發條下方多一條青色技能條（冷卻中顯示秒數、好了顯示技能名＋E）；觸控「技」按鈕外圈顯示冷卻；施放時角色上方浮出技能名；
      選角說明列多了「技能「…」」
    - 修正：效果裡再產生持續效果（藥瓶落地生成毒池）時會被吃掉 → `zones` 改成每幀收集到新陣列
    - 修正（舊 bug）：換角色後下一局第一波可能出現玩家自己的角色（上一局預選的對手沒清掉）→ `reset()` 清掉 `nextSpecs`
    - 測試（`skill_check`、`guard_check`，對手凍結）：12 個技能各自打出預期傷害／暈眩／減速；可可護盾吸收 30＋15、第二下透 15 後爆開打 35；
      青蓮護體時射來的箭被擋（血量不變），沒護體時 −10
    - 機器人整局（不會用技能，回歸測試）：鐵砧、カイ 都通關
    - 截圖 `assets/renders/game/skills.png`（12 個技能施放中，依上表順序）

54. [x] 段落 63：**精英對手**
    - 從第 2 波起每波有精英（關卡：第 2、3 波各 1 名；簡單沒有、困難各 2 名；無盡：第 2 波起 1 名，每 5 波多 1 名，最多 3）
    - 精英：體型 ×1.15、血量 ×1.8、紫色地圈、金框血條上寫「精英・特性」；**會用自己角色的 E 技能**（skills.js 同一套，`range`／`self`／`heal` 給 AI 判斷）
      - 傷害只有玩家版的 0.3 倍（地裂 11、墨劍氣 16）；施放動作放慢到 0.75 倍、冷卻 ×1.4；起手到生效至少 0.45 秒，期間身上閃紅光、頭上浮出「技能名！」；
        落點預告改紅色（玩家的是金色）；暈眩／減速不會作用在玩家身上
    - 特性三選一（`ELITE_TRAITS`）：
      - 護盾：一層藍色護罩先吸收 60 傷害（隨難度血量倍率）
      - 狂暴：移動 ×1.25、攻擊間隔 ×0.65、身上紅光
      - 堅甲：一般攻擊打不出硬直，只有重擊（蓄力、衝刺、連擊第三段、技能）會（`Player.guard`）
    - 擊倒精英：掉一顆光球（補血 60%／燃燒 40%）＋爆發量表 +18，浮字「精英擊倒」；結算多記 `stats.elites`
    - 修正：遠程對手和英雄隔著環形矮牆時互相打不到、對手原地不動 → 遠程對手沒有射線 1.5 秒就朝英雄前進（會跳過矮牆）找射線
    - 測試（`elite_check`）：鐵砧（護盾）一般攻擊只打掉護盾 34、重擊打穿；ソラ（狂暴）速度 0.95；方塊遊俠（堅甲）一般攻擊不硬直、重擊硬直；
      精英 2–5 秒內施放技能；擊倒後掉落＋量表
    - 機器人整局（普通）：カイ、鐵砧通關（各擊倒 2 名精英）；ソラ、萊拉打完精英波、在首領戰倒下（進首領戰時血量都是滿的，和沒有精英時一樣）
    - 截圖 `assets/renders/game/elites.png`（左：護盾精英鐵鷹施放光束掃射前的紅光；右：狂暴精英墨白）

55. [x] 段落 64：**第二隻首領：巫后（巨大的方塊魔女）**（`WitchBrain`，ai.js；`WITCH`、`witchRing`／`witchBlink`／`witchPools`，main.js）
    - 和機甲首領（跳躍重擊、近身打）相反：**保持距離的施法者**，體型 ×1.6、血量為機甲的 0.82 倍（普通 459）、身上淡紫光
    - 招式：

      | 招式 | 內容 | 怎麼躲 |
      |---|---|---|
      | 魔彈 | 一般攻擊（12），只在 3 m 外施放 | 側移 |
      | 星環 | 蓄力 0.8 秒後向四面八方射出 14 顆慢速法球（膝蓋高度，各 12） | 站在兩顆之間的空隙、跳過去、朝她閃避穿過 |
      | 毒沼 | 在玩家身邊標 3 個紅圈，0.9 秒後變成毒池 3.5 秒（每 0.5 秒 5） | 走出紅圈 |
      | 瞬移 | 被貼身約 1 秒就消失，出現在玩家另一側 6.5–9 m；平常也偶爾瞬移 | 再追上去 |
      | 暴怒（半血） | 星環變兩圈（第二圈錯開半格）、施法更快、召喚兩名部下 | — |

    - 首領選擇：關卡模式每局隨機（機甲／巫后各半）；無盡模式輪流（第 5 波機甲、第 10 波巫后、第 15 波另一台機甲…）；玩家本身是方塊魔女時一律機甲
    - 首領血條與登場橫幅顯示「巫后」／「巫后・方塊魔女」；瞬移音效
    - 平衡：第一版機器人 3/9 勝（毒池 6/4 秒、魔彈 14、貼身也射）→ 毒池 5/3.5 秒、魔彈 12、貼身不射（改用瞬移）→ カイ、墨白勝，鐵砧差 27 血（和機甲首領差不多）
    - 測試（`witch_check`）：星環站著 −12、站空隙 0、跳過 0、朝她閃避 0；毒池站著 3 秒 −30（舊數值）、走開 0；貼身 4 秒內瞬移到 7 m 外；暴怒雙環
    - 截圖 `assets/renders/game/witch.png`（星環擴散＋三個毒池）

56. [x] 段落 65：**時崎狂三（Muse 研究版）加入遊戲，第 13 位可操作角色**
    - 來源：另一位 agent 的 Muse 狂三。當時 v14–v19 的成品 GLB 尚未進 repo（後續已補 v19 Pocket）（各版重建包只有補丁腳本，依賴未提交的 `Kurumi-v18-*.glb` 等），
      repo 內能完整重建的最新版是 **v13**（`art/muse/studies/kurumi-v13/Kurumi-v13-Rebuild.zip` 內含原始碼、三視圖與基本身體）
    - 重建：Ubuntu 的 Blender 4.0.2 即可（原紀錄為 4.3.2），40 秒得到精細版 1,077,377 面、Lite 300,274 面，與原紀錄一致；外觀與 v13 對照圖相符
    - 遊戲版 `blender/muse_game.py`（從 v13 工作檔 `Kurumi-Editable.blend` 產出，不改寫工作檔）：
      - 減面沿用 Muse v14 Pocket 的各部位比例（臉、眼、有形狀鍵的網格保留，42 片瀏海先合併，虹膜格點減半）→ 玩家版 107,289 面 5.1 MB；
        對手版再降一級、貼圖 1024 → 61,050 面 3.2 MB（皆 JPEG 貼圖，原本 PNG 但沒用到透明）
      - 骨架本來就是本 repo 的 19 骨命名、正面 −Y → 直接套 `build_character.py` 的 Walk／Run／Jump／Hit；保留她自己的 Idle／Wave／Blink（眨眼形狀鍵）
      - 新招式 `Pistol`（命中影格 12）：單手舉起古式短槍瞄準、後座力；右手骨上加一把低面數燧發槍（鋼管＋金環＋木握把）
      - 模型本身 1 m 高，遊戲用 ROSTER `scale: 1.58`（`Actor` 支援 `spec.scale`）
    - 遊戲：招式「古式短槍」（遠程，`RANGED.Pistol` 金色子彈）；E 技能 **刻々帝・七之彈**（金色慢速子彈貫穿整條線，30 傷害，被打中的對手時間停止 2.5 秒、腳下出現時鐘環）；
      也會以對手（含精英）身分出現；選角畫面改 7 欄（13 名角色在 1100×680 仍不需捲動）；選角卡片 `site/img/cards/kurumi.jpg`
    - 修正：`Actor` 把第一個非共用動作當招式 → 狂三的 `Blink` 會被誤認，改成排除 `Blink`
    - 測試（`kurumi_check`）：載入 2.3 秒、身高 1.58 m、招式 `Pistol`、眨眼網格 2；一般射擊 34、蓄力 75、七之彈貫穿兩名各 30 並暫停；
      當對手時能射擊；機器人用狂三整局兩場都通關
    - **授權**：這是《約會大作戰》角色的同人相似度研究（Muse 文件已註明尚未取得商用授權），只放在這個私人原型裡，不可作為商用預設
    - 重現：
      ```bash
      mkdir k13 && cd k13 && unzip -q ../art/muse/studies/kurumi-v13/Kurumi-v13-Rebuild.zip
      blender -b -t 4 --python-exit-code 1 -P source/finish.py -- source/inputs master
      blender -b master/Kurumi-Editable.blend --python-exit-code 1 -P ../blender/muse_game.py -- source ../assets/models/muse/kurumi-game.glb player
      blender -b master/Kurumi-Editable.blend --python-exit-code 1 -P ../blender/muse_game.py -- source ../assets/models/muse/kurumi-game_lod1.glb lod1
      ```
    - 未做：v14 的日系材質烘焙（`bake.py`，需要編譯 `light.cpp`）與 v15–v19 的身形、表情改動
    - **v19 接手準備（段落 66）**：`muse_game.py` 也能直接吃成品 GLB（使用者會把 v19 模型提交進 repo）：
      ```bash
      blender -b -P blender/muse_game.py -- <Kurumi-v19-Pocket.glb> assets/models/muse/kurumi-game.glb player
      blender -b -P blender/muse_game.py -- <Kurumi-v19-Pocket.glb> assets/models/muse/kurumi-game_lod1.glb lod1
      python3 tools/render/make_cards.py   # 先用 shoot.mjs 重拍 assets/renders/muse/kurumi-game_studio_three_quarter.png
      ```
      - player 不再減面（Pocket 已減過），lod1 對沒有形狀鍵、超過 550 面的網格減半；GLB 已有的同名動作（v16 起自帶 Walk）保留不覆蓋；
        匯入後留在 active 的形狀鍵動作（Blink、表情）推進 NLA，避免匯出時遺失；材質有透明時保留原貼圖格式（不強制 JPEG）
      - 已用 v13 Lite GLB 驗證：glTF 匯入後骨頭靜止軸向和工作檔完全相同（Blender 顯示的是相對父骨的軸），走／跑／舉槍／受擊姿勢和工作檔版一致，8 個動作與 Pistol 命中影格都在
      - 待 v19 進來後要再確認：v19 用 KHR_materials_unlit（無光照材質），遊戲的受擊閃白、染色 shader 掛勾要在 MeshBasicMaterial 上實測

57. [x] 段落 67：**第二張場景「霜月古城」**（下雪的月夜；`LEVELS`／`setLevel`／`_look`，main.js；`build_level.py --theme frost`）
    - 場景：`blender/build_level.py` 加 `THEMES`（`ember` 原本的黃昏遺跡／`frost` 霜月古城）；`--theme frost` 換整套配色
      （雪地＋壓實的雪路、霜藍石材、銀色飾邊、藍色旗幟、深灰藍的崖壁）、南側枯樹換成積雪松樹、崖邊加發光冰晶 →
      `assets/level/frost.glb`（1.84 MB、16 draw calls、38,088 面）
    - **玩法幾何完全相同**：高度圖、碰撞、平台、出生點和 `level.json` 一模一樣（松樹仍抽同樣的亂數，碰撞不會偏），所以 AI、首領、道具都不用改
    - 外觀資料寫在 level JSON 的 `theme`（天空三色＋月亮、月光方向／顏色、補光、霧、曝光、`snow`）；遊戲 `_look()` 套用，沒有 `theme` 時用 `LOOK`（原本的黃昏）
    - 霧拉近（10–52 m）：月夜要讓崖外整片雪地淡進夜空，否則地平線會有一條亮帶（射線檢查確認是 40 m 外的雪地）
    - 雪花：900 顆圓形粒子、一個 draw call，在鏡頭附近 34×14×34 m 的世界座標盒子裡循環（跟著鏡頭換格，不會整片跟著移動）
    - 選角畫面多一列「場景：遺跡／古城」，切換時重新載入場景、陶罐與火盆重建，選擇記在 `ember.level`；暫停時隱藏；選角資訊列顯示場景名
    - `Props`／`Braziers` 加 `dispose()`；`Level` 讀 `theme`
    - 測試（`level_check`）：遺跡 → 古城 → 遺跡切換後霧／月光／雪、道具 14、火盆 4、碰撞 79 都正確；重新整理記得古城；
      選角卡片 1100×680 不需捲動；手機（iPhone 13）場景列放得下；機器人用カイ在古城整局通關（無錯誤）
    - 截圖 `assets/renders/game/frost.png`
    - 重現：`blender -b --factory-startup -P blender/build_level.py -- --out assets/level/frost.glb --theme frost`

58. [x] 段落 68：**霜月古城的結冰水窪（會打滑）**（`theme.ice`、`Level.onIce`、`ICE`，player.js）
    - 7 片冰面：競技場地板 3 片（避開出生點與火盆）、四條通道外 4 片；位置寫在 frost 的 `theme.ice`（`[x, z, r]`）
    - 外觀：遊戲裡產生的不規則圓片，貼著地面高度（地板或地形），淡藍、高光澤、白色裂紋、邊緣結霜（canvas 貼圖，一個共用材質）
    - 手感：踩在冰上時，速度追趕率 起步 9→2.4、煞車 13→1.2、出招站定 16→3、被擊退 5→1.3；閃避後半段減速較少（滑出去）。
      實測：一般地面跑步放開 0.28 m 停下，冰上 1.47 m；冰上滑行時腳下噴冰屑
    - 對手共用同一個控制器 → 一樣會滑（追過頭、被打飛滑更遠）
    - 介面：第一波橫幅加「小心結冰的水窪」；場景按鈕的提示文字說明場景特色；勝利橫幅依場景（遺跡重歸平靜／古城重歸寧靜）
    - 測試（`ice_check`）：冰面 7 片；`onIce` 在冰上 true、冰上方 1 m（跳起）false、旁邊 false、通道外 true；機器人：鐵砧通關、カイ輸巫后（差 7 血）

59. [x] 段落 69：**狂三換成 Muse v19**（使用者提交 `art/muse/studies/kurumi-v19/Kurumi-v19-Pocket.glb`，#86）
    - `muse_game.py` 吃 GLB 模式：玩家版不減面 127,893 面 6.9 MB；v19 自帶的 Walk 保留，加上 Run／Jump／Hit／Pistol 與燧發槍
    - 對手版（lod1）原本只能 6.1 MB／10.6 萬面：v19 多數網格帶「身形滑桿」形狀鍵（Shoulders／Frame／Waist／Skirt／Cuff／Calf…），
      有形狀鍵的網格不能減面。實際只有眼皮的 Blink 被動作驅動 → lod1 先把**沒有動作驅動的形狀鍵**以目前數值烘進網格再減面
      （頭飾 0.3、其他 0.45；眼睛與眼皮不動）→ **73,065 面、3.6 MB**，外觀和玩家版幾乎一樣
    - v19 是無光照材質（KHR_materials_unlit → MeshBasicMaterial）：受擊閃白、染色 shader 掛勾一樣能用（MeshBasic 也有 `outgoingLight`／`opaque_fragment`）；
      在霜月古城的夜色裡也不會過亮（深色服裝）
    - 選角資訊列加「非官方粉絲作品」，滑鼠移上去顯示完整聲明（`noteLong`，ROSTER）
    - 測試（`kurumi_check`）：載入 2.3 秒、身高 1.58、招式 Pistol、眨眼網格 2；一般 34、蓄力 75、七之彈貫穿兩名各 30 並停住；當精英對手會射擊；
      選角卡片 1100×680 仍不需捲動；工作室截圖與卡片圖重拍
    - 重現：
      ```bash
      blender -b -P blender/muse_game.py -- art/muse/studies/kurumi-v19/Kurumi-v19-Pocket.glb assets/models/muse/kurumi-game.glb player
      blender -b -P blender/muse_game.py -- art/muse/studies/kurumi-v19/Kurumi-v19-Pocket.glb assets/models/muse/kurumi-game_lod1.glb lod1
      ```
    - **同段再換 v20**（#88，髮絲紋理與細髮輪廓，形狀鍵／動作沿用 v19）：同樣兩行指令換成 `kurumi-v20/Kurumi-v20-Pocket.glb` →
      玩家版 135,693 面 7.3 MB、對手版 76,575 面 3.85 MB（頭髮、臉兩張貼圖都轉 JPEG）。v20 說明提到「未驗證遊戲端降面後的 UV 接縫」：
      近拍比對玩家版與原檔完全相同；對手版袖口與後腦有少數暗點（減面後的 UV／頂點色），以對手的畫面大小看不出來。`kurumi_check` 重跑全部通過
    - **再換 v21**（#91，後腦分線、同材質合併）：`muse_game.py` 不用改，指令換成 `kurumi-v21/Kurumi-v21-Pocket.glb` →
      玩家版 135,693 面 7.3 MB、對手版 76,575 面 3.8 MB；繪製單元 60 → 43（v21 合併了同著色的材質）。
      v21 原檔用 8 位元權重／16 位元索引壓到 5.9 MB，Blender 重新匯出會變回一般格式，所以遊戲版仍是 7.3 MB。
      後腦近拍：玩家版、對手版都保留分線；`kurumi_check` 全部通過（射擊 34、蓄力 75、七之彈貫穿 2 名各 30、當精英對手會射擊、選角卡片不需捲動）

60. [x] 段落 70：**原創女角「霜月璃音」R1**（使用者：比照 Muse 狂三的做法與精細度做原創女角；選 A 霜月法師、共用 Muse 母模、胸部約三倍）
    - 設定、色票、分輪計畫與限制：[art/original/rinne/README.md](../art/original/rinne/README.md)；概念圖由本機 LCM 生成（FLUX Space 匿名額度用完）
    - `blender/rinne/build_rinne.py`：從狂三 v23 Pocket 只留通用母模（頭骨、眼、眼皮、耳、頸肩、手、腿、骨架、動作），
      眼睛改冰藍（移除時鐘刻度、兩眼同款虹膜）、眉改銀灰、睫毛改深石板色、唇色改柔和玫瑰色、頭部 95%（約 7 頭身、成年比例），
      沙漏人台（超橢圓截面放樣）＋胸型約母模三倍體積（`BUST`），新零件以 `bake_cel()` 烘焙光影進頂點色（無光照材質，和 Muse 一致）
    - 產出：`art/original/rinne/r1/Rinne-r1.glb`（57,620 面）、`Rinne-r1-Board.jpg`
    - 重現：`blender -b --python-exit-code 1 -P blender/rinne/build_rinne.py -- art/muse/studies/kurumi-v23/Kurumi-v23-Pocket.glb art/original/rinne/r1/Rinne-r1.glb`
    - 下一輪：R2 頭髮 → R3 服裝 → R4 烘焙／LOD／進遊戲 → R5 臉型重塑與驗收
    - **R1b（段落 71）**：使用者要求胸型照《惡魔高校 D×D》莉雅絲的比例（粉絲資料庫 172 cm、B99／W58／H90，相對身高 0.576／0.337／0.523）。
      胸型改成橢球頂蓋（圓、不尖），`measure_form()` 以環的凸包周長量三圍：胸 0.576、腰 0.341、臀 0.525；比例板 `art/original/rinne/r1/Rinne-r1-Proportions.jpg`。只取比例，長相與配色維持原創
    - **R2 頭髮（段落 72）**：`blender/rinne/hair.py`（`build_rinne.py` 呼叫）。齊瀏海、鬢髮、及腰後髮、左肩三股側辮＋藍緞帶、冰晶新月髮飾；
      髮束從頭皮生長、受重力、以 BVH 推離頭肩胸；逐角上色（冷影、AO、髮束側邊、天使光環、髮絲紋）。產出 `art/original/rinne/r2/Rinne-r2.glb`（73,120 面）與對照板。
      修過的問題：生長方向正負號錯（頭髮往上炸開）、重力太弱、白髮對比不足（暗部改 `#555d80`）、髮飾埋進頭髮（改成對頭髮外表面射線定位）、新月形狀內外弧方向相反
    - **R2b（段落 73）**：使用者要求以商業品質為標準重做頭髮。`hair.py` 改成：髮量外殼（頭頂蓬度＋後髮簾，無縫）、整片瀏海（沿額頭、髮尾剪尖角、髮束摺線）、
      後髮簾 14 束尖尾（從最寬處垂下）、頭頂中長層次髮束、杏仁截面髮束＋內彎髮尾＋分叉；頂點色 × 細髮絲貼圖（匯入器的無光照節點結構，匯出帶 baseColorTexture）。
      產出 `art/original/rinne/r2b/`（GLB、對照板、R2 比較）。試錯：逐欄生長的後髮簾撞肩皺成一團 → 改成從背部最寬處垂下的參數曲面；
      瀏海用生長法會像帽簷 → 改成沿額頭的設計路徑，再改成整片髮片。仍待改：瀏海尖角偏圓、左側一處摺痕、側面輪廓與鬢髮／側辮一帶、後髮分束
    - **R2c（段落 74）**：使用者：不用一直問，目標是商業品質，持續完善。瀏海 V 形尖角、摺痕修正；鬢髮與後髮改成懸垂髮片 `layer_sheet()`＋`drape()`（預先外擴、不起階）、
      後髮上中兩層尖尾、髮束暗摺線。試錯：生長出來的頭頂髮束會亂翹 → 拿掉；鬢髮用導引線插值會鼓成帆 → 改懸垂；髮束前後錯位造成階梯 → 改成在髮束邊緣歸零。
      產出 `art/original/rinne/r2c/`。下一步 R3 服裝
    - **R3a（段落 75）**：`blender/rinne/outfit.py`：泡泡袖、立領、銀釦門襟、藏青腰封＋綁帶、藏青百褶裙＋白蕾絲襯裙、腿改色（白襪藏青靴冰藍緞帶）。
      修過：兩條腿共用材質、改名後第二條腿認不出 → 先記角色再改名；長襪與靴筒同材質 → 依高度逐角分；肩膀露出母模皮膚 → 袖山延伸、裸肩不匯出。
      產出 `art/original/rinne/r3a/`。下一步 R3b：兜帽短斗篷（銀刺繡、新月扣）、腰封滾邊、布料皺褶、裙襬銀線
    - **R3b（段落 76）**：短斗篷（銀雪晶齒紋刺繡、前緣銀邊、內折邊）、新月扣、腰封滾邊、裙襬銀線；頭髮以斗篷為碰撞體；側辮中心線平滑。
      兜帽被長髮蓋住所以不做。產出 `art/original/rinne/r3b/`。下一步 R4：遊戲版（新月法杖、施法動作、LOD、加入遊戲）
    - **R4（段落 77）**：`blender/rinne/game.py` → `assets/models/rinne/rinne.glb`／`rinne_lod1.glb`；招式 `Frost`、新月法杖（試了四種掛法：沿手指方向待機時指地，
      改成橫在拳中、待機與移動時手肘前彎讓法杖直立、施法時高舉）；遊戲第 14 位角色「霜月璃音」：`RANGED.Frost`、技能「霜月・冰華綻放」、選角卡片。
      重現：`blender -b --python-exit-code 1 -P blender/rinne/game.py -- art/original/rinne/Rinne.glb assets/models/rinne/rinne.glb player`（`lod1` 同理）
    - **R5（段落 78）**：`reshape_face()`：頭部所有零件與形狀鍵套同一個空間變形（下臉加長、下巴收窄、眼睛加長＋外眼角上揚、鼻樑、臉頰、嘴角放鬆），
      眨眼仍正確；對手版 74,819 面；臉型對照 `art/original/rinne/r5/Rinne-r5-Face.jpg`；遊戲版與卡片已更新。下一步：等使用者驗收，或繼續表情預設
    - **R6（段落 79）**：使用者：頭、臉不夠精緻、不像人類。修：太陽穴露頭皮（`HAIRLINE()` 在眼睛後方降到耳朵＋頭皮塗髮色）、瀏海從眼窩透出（瀏海點改徑向投影到頭骨外）、
      立領變矮、嘴縮窄＋唇線變柔、眉毛壓低加深、大腿加粗、臉部頭髮投影＋AO。撤回：眼睛加入頭髮碰撞（鬢髮被推到臉前）。對照 `art/original/rinne/r6/`。
      下一步：臉部手繪式光影色塊、嘴眉細節、腿與上身比例
    - **R7（段落 80）**：臉部光影看得見了：`densify_face()` 臉部前方細分一次（形狀鍵／UV／權重內插），`shade_face()` 畫瀏海鋸齒陰影、下顎陰影、背光側臉頰、柔和鼻影、內眼角；
      唇線一律變柔、眉色加深、小腿加粗。對照 `art/original/rinne/r7/`。遊戲版、卡片已更新，`rinne_check` 通過
    - **R8（段落 81）**：`thicken_brows()` 眉毛沿擬合中心線加粗（內粗尾細、形狀鍵動作量不變）；遊戲描邊可每角色設定（ROSTER `outline`），璃音深藏青、眼部不描
    - **R9（段落 82）**：使用者：臉型不太行。撤回 V 下巴、下巴鈍化、蘋果肌、鼻尖以下上收 10%、後腦收 16%、頭頂壓低 12%、眼睛放大、嘴縮窄；
      瀏海改 10 束葉片形到眉毛；眉毛變細變柔；**眼睛改手繪貼圖**（`paint_eyes()`：漸層虹膜、月牙亮光、雪花高光、依眼縫算的上瞼陰影）；
      雙眼皮線重畫成一條平滑線（`redraw_creases()`）；唇色更淡；下顎陰影改依法線。對照 `art/original/rinne/r9/Rinne-r9-Face.jpg`；遊戲版、卡片已更新，`rinne_check` 通過。
      下一步：頭髮與裙子的彈簧骨（側辮、後髮、裙、斗篷），或表情預設
    - **R10（段落 83）**：使用者：從側面看臉型不對、不像人類。原因是**沒有脖子**（R3a 刪肩膀網格時連脖子一起刪，側面下巴底面直接斜進立領、下面是空的）。
      `keep_neck()` 保留母模脖子（只刪肩胸、上段收細、下顎陰影）；`FACE` 加 `eye_set`／`nose_tip`／`lip_set`／`jaw_lift`（眼睛往後收、鼻尖、嘴唇退後、下顎線變斜）；
      立領上緣降到 0.818；新月扣改從領子表面取深度；側辮推離加 `axis=True`（不再被頭部內側面推到脖子前面）。對照 `art/original/rinne/r10/Rinne-r10-Profile.jpg`；遊戲版、卡片已更新，`rinne_check` 通過
    - **R11（段落 84）**：使用者：下巴後面不太對，要參考人類圖片。用 Gray's Anatomy 圖 1193 側面輪廓＋女性頸部照片＋臨床頸頦角（105–120°）量測：
      下巴底下改成往後微微往下到喉部（`submental`）、`define_jawline()` 下顎線斜向耳垂前下方並把下顎角後方收進脖子、`shape_neck()` 脖子往後移到耳下（建服裝前做，立領跟著貼合）。
      `site/render.html` 加 `window.__viewer`（無頭探測用）。對照 `art/original/rinne/r11/Rinne-r11-JawNeck.jpg`；遊戲版、卡片已更新，`rinne_check` 通過
    - **R12（段落 85）**：使用者：脖子接合不對、正面下巴怪、像組合的。`build_neck()` 取代母模插入式圓管：每個角度往上延伸到頭部底面並以圓角相切接上
      （頂端藏進頭內、權重頭→頸→胸）；膚色改用臉部亮面、接縫漸變成頭部顏色、沿下顎線的動畫式脖子陰影帶；下巴底下下垂改小改窄，正面恢復 V 形下巴。
      對照 `art/original/rinne/r12/Rinne-r12-Joint.jpg`；遊戲版、卡片已更新，`rinne_check` 通過
    - **R13（段落 86）**：繼續修臉。`reshape_mouth()`：母模嘴是不對稱壞笑（偏左 0.002、左半段下折拖尾），改成以臉中線為中心的對稱微笑（偏移量加到所有形狀鍵）；
      瀏海缺口下額頭陰影加深；`HAIRLINE` 耳後往下包到後頸、新脖子後側漸變髮色。對照 `art/original/rinne/r13/Rinne-r13-Mouth.jpg`；遊戲版、卡片已更新，`rinne_check` 通過
    - **R14（段落 87）**：使用者：側面下巴後側凹進去。黏土模式（`site/js/viewer.js` 新增 `debug=clay`）確認：R11 的往內收做出凹溝＋細脖子在大後腦下整圈內縮。
      拿掉往內收；`build_neck()` 立領以上後側往後上加深（接後腦底部）、耳下側面補滿；接縫頂點限制在頭表面內（無凸緣）；後頸髮色只留正後方。
      對照 `art/original/rinne/r14/Rinne-r14-Neck.jpg`；遊戲版、卡片已更新，`rinne_check` 通過
    - **R15（段落 88）**：使用者：先修其他部位。側辮改 `drape_rope()`（肩前以後受重力下垂＋碰撞摩擦＋抗彎，搭肩沿胸前垂到腰下，不再懸空）；
      斗篷下擺刺繡改貼圖 `cape_embroidery()`（網格格子給 UV，銀滾邊＋雪花＋菱形，頂點色只留明暗）。對照 `art/original/rinne/r15/Rinne-r15-Braid-Cape.jpg`；遊戲版、卡片已更新，`rinne_check` 通過。
    - **R16（段落 89）**：頭髮與裙子物理。`blender/rinne/springs.py`：19 條彈簧骨鏈（辮子、後髮 ×7、右鬢、裙 ×10，襯裙共用）＋碰撞體（上下背、雙胸、臀、雙大腿膠囊），
      鏈放在部件頂點中位數上、權重照 `spring_weights` 的做法；遊戲 Actor 自動模擬。對照 `art/original/rinne/r16/Rinne-r16-Springs.jpg`；遊戲版、卡片已更新，`rinne_check` 通過。
      下一步候選：斗篷彈簧骨（需避免穿胸）、後髮髮絲紋理
    - **R17（段落 90）**：鬢髮過肩的折線。`layer_sheet()` 中心軸在 z 0.84 跳 0.008 → 改成平滑漸變，懸垂半徑沿縱列平滑（不縮進身形）；鬢髮與後髮在下巴高度的台階消失。
      對照 `art/original/rinne/r17/Rinne-r17-SideLocks.jpg`；遊戲版、卡片已更新，`rinne_check` 通過。下一步候選：斗篷彈簧骨、後髮髮絲紋理
61. [x] 段落 91：**彈簧骨在遊戲裡移動時的修正**（全部有布料／頭髮物理的角色）
    - 問題：`SpringBones` 在世界座標模擬，角色本身的位移全被當成風。骨節只有幾公分長時，走路 1.4 m/s 就壓過回彈力十倍：裙子、辮子往後飛平
      （璃音走路 88°、蒼空跑步 92°、布丁 97°、萊拉 88°）。以前只在原地播動畫檢查，所以沒發現
    - 修正（`site/js/viewer.js`）：`_carry()` 先把尾端跟著根節點的平移＋旋轉帶走，只留一部分速度（隨速度增加，上限為預設的 `wind`＝全速時每節飄角的正切，與骨長無關）；
      碰撞體半徑乘上骨頭的世界縮放（璃音 1.0 高的模型在遊戲放大 1.66 倍，碰撞體以前沒跟著放大）
    - 結果（跑步 5.2 m/s 的 p95）：裙子 98°→24°（璃音）、88°→18°（蒼空）、96°→11°（布丁）、79°→25°（萊拉）；急停、轉彎仍會甩，停下 2 秒內回到原位
    - 工具：`tools/render/spring_probe.mjs`（以遊戲比例與速度移動、量各鏈擺角、可輸出變形後頂點）、`tools/render/game_check.mjs <輸出夾> <id>…`（真實遊戲裡跑／轉／閃／跳／攻擊／技能＋截圖）
    - 對照：`docs/img/springs-moving.jpg`
62. [x] 段落 92：**璃音 R18：斗篷物理**（使用者指定）
    - `blender/rinne/springs.py`：21 條 `spring_capelet*` 鏈；前片改跟胸（以前跟著上臂，跑步時胸部戳破斗篷）
    - `site/js/viewer.js`：soft 碰撞體（名稱 `soft` 開頭，不會推過靜止距離）、每節角度上限 `limit`、新預設 `capelet`；碰撞間距 `hit` 也隨模型縮放
    - 斗篷陷進身體：跑步 6.0% → 0.5%、跳躍 8.0% → 2.5%；數字與未解決的小地方見 `art/original/rinne/README.md` R18
    - 14 位角色全部跑過 `game_check.mjs`；其他有物理的角色用 `spring_probe.mjs` 回歸過
    - 對照 `art/original/rinne/r18/Rinne-r18-Capelet.jpg`；遊戲版、對手版、卡片已更新。下一步候選：後髮髮絲層次、辮子近肩處的皺折
63. [x] 段落 93：**璃音 R19：後髮髮絲層次＋辮子重做**
    - `blender/rinne/hair.py`：後上方背光 `BACK_KEY`；`strands()`／`strand_image()` 逐綹畫髮絲貼圖（光環、亮暗面、冰藍髮尾）；底層髮幕 72 → 160 欄；
      辮子改平滑座標框＋真正三股交錯，並從後髮底下穿出
    - `blender/rinne/game.py`：對手版的脖子與領子不減面（以前裡層會戳出來）
    - 對照 `art/original/rinne/r19/Rinne-r19-BackHair.jpg`；遊戲版、對手版、卡片已更新，`game_check.mjs` 與 glTF 驗證通過
    - 下一步候選：前髮／鬢髮也換成逐綹貼圖（目前與後髮的細節有落差）、耳後露出的後頸、布料（斗篷／裙子）的皺褶與質感
64. [x] 段落 94：**璃音 R20：瀏海重畫、前髮髮絲、後頸**
    - `blender/rinne/hair.py`：`BANG_CLUMPS` 改為 11 束不等寬尖束；`front` 貼圖給瀏海／鬢髮／辮子；`clear_nape()` 在 `build_neck` 之後把埋進脖子的髮幕推出
    - `blender/rinne/game.py`：對手版的髮絲貼圖縮半
    - 對照 `art/original/rinne/r20/Rinne-r20-FrontHair.jpg`；遊戲版、對手版、卡片已更新，`game_check.mjs`、glTF 驗證通過
    - 下一步候選：布料（斗篷／裙子／襯衫）的皺褶與質感、髮飾正面角度、鬢髮頂端接合
65. [x] 段落 95：**璃音 R21：布料皺褶、束腰與斗篷收尾**（使用者再次提到斗篷物理，順著把 R18 留下的小問題收掉）
    - `blender/rinne/outfit.py`：斗篷不規則直褶 `cape_fold()`、裙褶明暗 `shade_pleats()`、束腰只量軀幹 `torso_radius()`（以前腋下伸出一片硬板）
    - `blender/rinne/build_rinne.py`：`bake_cel(back=)` 布料背光；`blender/rinne/hair.py`：鬢髮下段離斗篷更遠、辮子過肩段放鬆
    - 鬢髮沉進斗篷：跑 3.5% → 0.2%、走 2.6% → 0.5%。對照 `art/original/rinne/r21/Rinne-r21-Cloth.jpg`；遊戲版、對手版、卡片已更新，驗證通過
    - 下一步候選：裙襬蕾絲缺口、髮飾正面角度、襯衫袖子皺褶、對手版斗篷銀線（減面時保留下擺）

66. [x] 段落 96：**璃音 R22：蕾絲、髮飾與袖子**（使用者：「繼續修璃音細節」）
    - `blender/rinne/outfit.py`：蕾絲貼圖 `petticoat_lace()`、每褶固定 8 欄的 `skirt()`、整面上色的滾邊 `paint_faces()`、抽皺袖子 `sleeve()`、束腰骨架線 `shade_corset()`
    - `blender/rinne/hair.py`：切面冰晶髮飾 `crescent()`（轉向正面）、辮子基準方向改用胸口中心
    - `blender/rinne/game.py`：對手版保留滾邊不減面，減面比例只算其餘部分（一開始沒這樣算，斗篷肩部整片破掉）
    - 對照 `art/original/rinne/r22/Rinne-r22-Details.jpg`；遊戲版、對手版、卡片已更新，驗證與遊戲檢查通過
    - 下一步候選：辮尾與蝴蝶結、束腰綁帶最上排、舉手／跳躍時肩前穿插

67. [x] 段落 97：**璃音 R23：辮尾、蝴蝶結與動起來的穿插**
    - **`site/js/viewer.js` 修正彈簧骨錯誤**：彎曲超過上限時骨頭會彈回靜止方向並甩出整條鏈（`next.copy(dir)` 先執行，旋轉軸變成零）。影響所有角色，14 位都重跑過 `game_check.mjs`
    - 碰撞體名稱加 `_only<鏈名>` 只對該鏈有效（可疊加）；新參數組 `braid`、`lock`（`hold` 在碰撞後再守一次上限）
    - 新檔 `blender/rinne/ribbon.py`（蝴蝶結，可重用）；`outfit.py` 的 `tuck_under()` 把永遠被蓋住的衣服往內收
    - 對照 `art/original/rinne/r23/Rinne-r23-Braid.jpg`；遊戲版、對手版、卡片已更新
    - 下一步候選：杖頭彎月做細（目前是平板）、領口斗篷扣、臉部細節；墨白跑步時腳穿出袍子（舊有問題）

68. [x] 段落 98：**璃音 R24：法杖、握杖的手與斗篷扣**（使用者：「先修杖頭和斗篷扣」）
    - 發現並修正：法杖從 R4 起離手 0.22 個身高（綁定時手臂不在靜止姿勢），一直飄在空中
    - 新檔 `blender/rinne/jewel.py`（髮飾／斗篷扣／法杖共用的切面寶石零件）、`blender/rinne/staff.py`（法杖 `build()`、握拳 `fist()`、逐格解算右手 `carry()`）、`blender/rinne/check_staff.py`（手有沒有握住、有沒有穿模，有問題回傳 1）
    - 束腰內的襯衫改跟束腰同權重（跳躍時會穿出來）；選角圖卡改拍待機動作
    - 說明與對照圖見 `art/original/rinne/README.md` 的 R24

69. [x] 段落 99：**璃音 R25：臉部細節**（使用者：「先修臉部細節」）
    - 發現並修正：母模的 `Smile` 0.87（左右不對稱）與 `BrowFocus` 0.24 一直留在靜止姿勢，璃音從 R1 起都帶著狂三的歪嘴笑和皺眉
    - 新檔 `blender/rinne/face.py`：依曲線重建眼睛／睫毛／眼皮／眉毛（`rebuild_eyes()`）、對稱表情鍵與靜止表情（`own_expression()`）、嘴擺正（`level_mouth()`）、手繪皮膚貼圖（`Skin`）；`build_rinne.py` 移除對應的舊步驟
    - 說明與對照圖見 `art/original/rinne/README.md` 的 R25

70. [x] 段落 100：**璃音 R26：小瑕疵收尾**（使用者：「修璃音剩下的小瑕疵」）
    - 耳後髒斑、肩前白點、嘴唇鋸齒、施法手腕（60 → 35 度）四項都修好
    - 新檔 `blender/rinne/collar.py`：斗篷上緣改從脖子鋪下肩膀，加白色翻領與深藍滾邊；辮子改用 `hair.Body.lay()` 貼著衣服垂放
    - 說明與對照圖見 `art/original/rinne/README.md` 的 R26

71. [x] 段落 101：**墨白：腿不再穿出長袍**
    - 量法：遊戲比例、真的往前移動，看露在袍外的腿面比例（改前 → 改後）：跑 50.6 → 1.8 %、邊跑邊轉 51.5 → 1.8 %、步行 41.7 → 0.4 %、跳 14.8 → 4.9 %、站立與出劍 6.9 → 0 %
    - 原因：內袍半徑只有外袍的 2/3，兩層跟著同一組布鏈動，腿推開外袍時必定先穿過內袍；腿的碰撞體只往最近的一側推，跑步時腿一格就跨到布的另一邊；腳掌沒有碰撞體
    - viewer 新增 `cap_in_…` 碰撞體（「永遠在布裡面」的腿和腳）：只把布往外推；`_wrap()` 把整條布鏈當繩子一起解，後踢時整片後擺會掀起來。只有名稱帶 `_in_` 的模型會用到（青蓮新舊 viewer 的物理結果逐點相同）
    - `build_ink.py`：袍子改 16 條鏈 × 5 節、前開口改直邊、內袍改成貼著外袍的襯裡；布料類型 `robe`（比 `skirt` 重、每節彎得少）；跑步改成劍斜拖在身後（原本劍身會插進袍子）
    - `bc.COLLIDER` 新參數 `inside`／`foot`／`shin`，其他長袍角色要用時在配方裡 `bc.COLLIDER.update(inside=True, …)` 即可；Godot 腳本加了 `robe`
    - 對照圖 `assets/renders/ink/mobai_robe_before_after.jpg`
    - 仍存在：跳躍落地的一瞬間前擺會掀起露出小腿；背後的白飄帶會插進掀起的後擺；劍鞘和後擺也可能重疊

72. [x] 段落 102：**青蓮：長裙、腰帶、髮型與傘**
    - 露在裙外的腿面比例（改前 → 改後，平均）：跑 33.8 → 0.0 %、邊跑邊轉 33.5 → 0.0 %、步行 29.1 → 0 %、跳 1.3 → 2.6 %（落地時前擺掀起）、待機與舞傘 0 %
    - viewer `cap_in_…`：靠近正前／正後的布鏈改成（幾乎）直直往前後推。原本沿放射方向推，推得越遠、腿兩側的布鏈就越往外滑開，腿從中間穿出。墨白同樣受惠：跑 1.8 → 1.6 %、步行 0.4 → 0.1 %，跳 4.9 → 6.0 %
    - 裙子：16 條鏈 × 5 節（類型 `robe`）；內外兩層用同一組褶子（原本褶數不同，互相穿插出鋸齒），內裙被外裙蓋住的部分挖掉（`robe_cone(hidden=…)`）；裙襬收高到離地 11 cm
    - 紅腰帶的兩條長尾原本埋在裙子裡，改成鋪在裙面上、跟著裙子的布鏈動；披帛改平滑曲線，並用只對它有效的碰撞體（`bc.COLLIDER["extra"]`）擋在裙外
    - 頭髮：往外伸的尖刺改成中分、貼著頭繞過太陽穴收到耳後；側髮與後髮的平切管口收細
    - 傘：原本待機時傘緣切過額頭（約 900 個三角面相交），改成往外往後傾，走跑時右手穩住；八個動作都不碰頭髮
    - 檢查：glTF 0 錯誤、`game_check.mjs`（青蓮、墨白、璃音）通過；對照圖 `assets/renders/ink/qinglian_skirt_before_after.jpg`
    - 仍存在：揮手（Wave）時約 14 % 的披帛在裙面內（原本記為 8 %，那時的量法漏算「布的內側面」，段落 103 更正）

73. [x] 段落 103：**墨白：腰帶、飄帶、馬尾與髮型**
    - 黑腰帶長尾被袍子蓋住的比例（改前 → 改後，平均）：待機 87 → 0 %、步行 79 → 0 %、跑 54 → 1.4 %、出劍 89 → 0 %、跳 37 → 18 %。改成鋪在袍面上、跟著袍子的布鏈動
    - 白飄帶：待機 42 → 0 %、步行 27 → 0.6 %、跑 14 → 3.6 %、出劍 44 → 0 %、跳 32 → 0 %。改從斗笠下方垂出、面朝後、加黑邊，並用只對它有效的碰撞體擋在袍外
    - 馬尾原本在每個動作都穿過背上的斗笠、尾端從下面冒出來：改成搭在斗笠外，斗笠用一顆大圓頂當碰撞體（`cap_softHat_onlyhairTail_onlyrobeRibbon`）；馬尾和髮帶現在六個動作都不碰斗笠
    - 頭髮：外伸的尖刺改成中分貼頭，和青蓮共用 `comb_from_parting()`（青蓮重建後頂點位置不變）；左右各加一點鬢邊散髮
    - 新工具 `tools/render/robe_check.py`：量「腿有沒有露在袍外、飄帶有沒有埋在袍裡」，約 10 秒
    - 腿的數字不變（跑 1.6 %、步行 0 %、跳 5.9 %）；glTF 0 錯誤、`game_check.mjs mobai` 通過；對照圖 `assets/renders/ink/mobai_sash_before_after.jpg`
    - 仍存在：跳躍落地時袍子前擺掀起，腰帶會短暫被摺到裡面

74. [x] 段落 104：**第三張場景「熔淵祭壇」**（全新地形，不是換色）
    - 模型：`blender/build_magma.py` → `assets/level/magma.glb`（76,181 面、18 draw calls、3.7 MB；壓縮後下載約 1.3 MB）＋ `magma.json`（高度圖、66 個碰撞體、14 個平台、`theme.lava`）。約 17 秒
    - 地形：中央祭壇島被熔岩環繞，四座橋（西橋斷了一半，只剩一側窄道，也可以跳過去），兩道熔岩瀑布注入，河上有踏腳石；北有被鎖鏈拴住的巨劍與火山，東有巨大頭盔遺骸，西有柱廊與拱門，南有焦樹與黑曜石
    - 熔岩 `site/js/game/lava.js`：流動的著色器（依流向圖流動、岸邊較熱、瀑布往下沖）；材質名 `lava…` 自動換上。天空有灰雲、空氣有餘燼（`theme.air: "embers"`）
    - 玩法：掉進去燒傷並彈回上一個站穩的乾地（主角 14、對手 45、首領 30，`LAVA`，main.js）；把對手打下去是好招。對手自己走路時停在岸邊，被打飛、被同伴擠到、閃避或出招才會掉下去
    - 尋路 `site/js/game/nav.js`（只有有熔岩的場景才建）：0.5 m 格、每 0.3 秒從主角往外算距離（約 3 ms），對手會走橋；`guard()` 修正 AI 的輸入
    - 新工具 `tools/render/level_check.mjs <story|chase|lava> [場景] [角色]`：機器人通關、對手走不走得到、掉進熔岩出不出得來，每項約一分鐘、有錯回傳 1
    - 測試抓到並修好的問題：距離表用 32 位元浮點，一半的格子被誤判過期（對手找不到路）；安全點判斷錯誤，主角可能在同一點無限彈；矮橋欄被當成台階，對手沿橋欄滑進熔岩
    - 結果：對手 120 趟走位全部走到、0 次自己掉進去；主角從 321 個熔岩位置都在 1 次彈跳內上岸；三張場景都能打到通關；`game_check.mjs` 通過；glTF 0 錯誤 0 警告
    - 截圖 `assets/renders/game/magma.jpg`
    - 可再改進：石碑符文目前由直線拼成，有幾個看起來像拉丁字母 H、T

75. [x] 段落 105：**璃音：跑步時肩後的齒狀缺口（R27）**
    - 手臂往後擺時斗篷被頂起、穿過後髮。`blender/rinne/springs.py` 在上臂加了只對後髮有效的膠囊碰撞體，頭髮改披在斗篷外；最差的一格從 6.2 % 降到 0.7 % 以下
    - 對照圖 `art/original/rinne/r27/Rinne-r27-before-after.jpg`；glTF 0 錯誤、`game_check.mjs rinne`、`check_staff.py` 通過

76. [x] 段落 106：**青蓮：整個人重做**（使用者：「修青蓮和璃音小瑕疵」；小瑕疵都來自「用球和管子拼」的舊做法，所以重建）
    - 新工具（之後的角色都能用）：
      - `blender/sdf.py`：距離場建模（numpy），`blend()` 把頭、下巴、脖子、胸口融成一張皮，`mesh()` 轉成均勻網格；開口邊緣自動撫平
      - `blender/ink_parts.py`：`Head`（頭＋五官貼片）、`Jacket`（一整件上衣＋廣袖，任何手臂姿勢都行）、`fist`（有手指、握住東西的手）、`clump`（髮束）、`Skirt`（褶裙）、`band`／`strip`（衣領、腰帶、披帛）、`wash`／`dip`（下擺染墨）、`painted`（把畫貼到布上）
      - `blender/ink_brush.py`：用程式畫的水墨畫：裙上墨荷、傘面紅梅（`python3 blender/ink_brush.py /tmp/x.png` 可單獨看）
    - 青蓮：新的臉（丹鳳眼、花鈿、眼尾胭脂）、半束長髮＋紅髮帶、連身的上衣與廣袖、交領、有手指的手、雙層褶裙（下擺染墨＋墨荷）、一條完整的披帛；右手靜止姿勢就是撐傘
    - 動作：跳躍時左手像翅膀打開（舉過頭時袖子會蓋住臉）；走、跑、揮手、受擊、舞傘都改成配合撐傘
    - 布料（`viewer.js`，所有角色共用）：身體在原地轉（舞傘）或跳起時，布跟著身體走。以前轉身會把裙子扭碎；現在會甩開成圓。新的彈簧種類 `sleeve`、`scarf`
    - 貼圖：`build_character.py` 自己排 UV（`pack()`），利用率 13 % → 41 %，同樣 2048 清楚約一倍；零件可用 `obj["texel"] = 1.5` 要更多解析度。過小的 UV 島不再烤出黑點（`tidy_uv()`）。**目前只有青蓮用到**：配方裡任何零件設了 `texel` 就會啟用
    - LOD 改為直接用較粗的參數重建：`build_ink.py -- --char qinglian --out …_lod1.glb --tex 1024 --detail 0.45 --tris 20000`（LOD2：`--tex 512 --detail 0.22 --tris 9000`）。事後減面會讓薄布內外兩層穿出黑縫。`mobai` 與其他角色仍用 `make_lod.py`
    - 數字：87,404 面、7.6 MB；LOD1 20,481 面、LOD2 12,893 面。`robe_check`：腿穿出裙子 跑 0.1 %、走／站／跳／揮手 0 %；披帛被裙子蓋住 0 %（舊版揮手 14 %）。glTF 0 錯誤、`game_check.mjs` 通過（青蓮、璃音、墨白、狂三、魔女、翠羽）
    - 遊戲：`stands: 1.7`（main.js 的角色表）＝身高只算到頭，舉高的傘不算被打中的範圍
    - 對照圖 `assets/renders/ink/qinglian_rebuild_before_after.jpg`

待辦（下一步建議）：
- 墨白用同一套工具重做（`recipe_mobai` 還是舊做法）；跳躍落地時腰帶會短暫被摺進袍子
- 其他角色也可啟用新的 UV 排法：貼圖可減半大小而清晰度不變（下載量）
- 更多首領招式；第四張場景可仿 `build_magma.py`（全新地形）或 `build_level.py` 的 `THEMES`（換色）
- 之後可做：更多場景互動（會倒的柱子：環形牆就在柱子間，倒下會穿模或卡住，要先重建場景把柱子做成分段）、
  角色各自的第二招（需重建 GLB 動作）
- Unity 端同等的一鍵設定（需 Unity 授權環境，容器內無法實測）


## 決策紀錄
- 使用者無 Tripo 會員 → 全部改免費工具（2026-11-18）
- 預覽渲染用 three.js（接近遊戲引擎即時效果），Cycles 只用於烘焙
