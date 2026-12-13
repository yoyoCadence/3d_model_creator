# 狂三 v14｜固定幾何的日系材質實驗

[渲染對照](../../../art/muse/studies/kurumi-v14/Kurumi-v14-Style.jpg) · [四級比較](../../../art/muse/studies/kurumi-v14/Kurumi-v14-LOD.jpg) · [數據](../../../art/muse/studies/kurumi-v14/metrics.json) · [重建包](../../../art/muse/studies/kurumi-v14/Kurumi-v14-Rebuild.zip) · [v13 基準](kurumi-v13-face-profile.md)

## 結論
沿用 B 版。固定鏡頭與幾何，v13 的灰暗臉部、眼睛對比和髮束高光可明顯改善。烘焙材質已取得大部分效果。即時墨線在側面下巴更清楚，正面差距小。髮束規律、帽褶輪廓和嘴角仍需美術驗收。這次可歸因於整套材質與顯示流程，未分離每一道效果，亦未控制比較生成模型。

## 重現
先依重建包 REBUILD.md 準備 v13。skin.py 重建面部色圖，light.cpp 提供遮蔽資訊，bake.py 寫入分區色階、眼睛及髮絲反光。HQ 與 Lite 分別使用 v13 原版及原 Lite，各自烘焙前後檢查幾何與骨架資料雜湊。Mini 和 Pocket 先從 Blender 副本以 lod.py 減面，Pocket 另降虹膜格點密度。全部保留 19 骨、Idle、Wave、Blink，驗證器零警告及錯誤，通過手掌 45 次採樣和服裝測試。

Three r180、Chromium 133 SwiftShader 正交鏡頭 540 × 760。以 KHR_materials_unlit 和 sRGB 顯示，關閉額外色調映射。陰影隨表面移動，光源改變時無法重算。選配 ink.js 用獨立正交場景和深度緩衝，需另處理小屋合成。

|版本|三角面|MB|正面臉部 MAE|全身縮圖 MAE|
|---|---:|---:|---:|---:|
|HQ|1077377|39.12|0|0|
|Lite|300273|14.08|2.723|1.870|
|Mini|169729|9.68|4.181|3.684|
|Pocket|107156|7.61|5.614|5.052|

以 HQ 為準，取正面 360 × 400 裁切及 142 × 200 縮圖。排除雙方皆近背景的區域，計算 RGB 平均絕對誤差，尺度 0–255。此值不能保證局部輪廓或動態品質。全身繪製呼叫各 57 次，墨線版 58 次。小屋先測 Pocket 和 Lite，固定手機、場景和解析度，記錄冷啟動、記憶體和五分鐘幀時間 P95。若受繪製呼叫限制，優先合批。未驗證真機、商用授權或美術通過。
