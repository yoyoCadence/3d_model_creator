# 狂三 v19　｜　眉眼與服裝

[眉眼對照](../../../art/muse/studies/kurumi-v19/Kurumi-v19-Eyes.jpg) · [穿模修正](../../../art/muse/studies/kurumi-v19/Kurumi-v19-Compare.jpg) · [四個表情](../../../art/muse/studies/kurumi-v19/Kurumi-v19-Expressions.jpg) · [重建包](../../../art/muse/studies/kurumi-v19/Kurumi-v19-Rebuild.zip) · [數據及輸入輸出雜湊](../../../art/muse/studies/kurumi-v19/) · [v18](kurumi-v18-expression.md)

2026-12-14。主要變因為眉眼控制。同嘴型截圖比較兩版。服裝另以相同負向體型、相同揮手姿勢回讀。製作、修正與本地測試約 5 分鐘，未計入人工美術驗收。四版均維持 57 次繪製，glTF 驗證無錯誤與警告，121 組嘴型局部取樣各版均無投影翻轉。重開 Blender 測試 11 項控制。離線匯出及設定回讀通過。軟體渲染以 390 × 397 畫布各測一次，Pocket 7.3 FPS，Lite 3.4 FPS。此測試無法推算實機效能。後續檢查驚訝時上眼瞼幅度、獨立髮束及小屋長時間表現。

# v19 重建與驗證

將 v18 Muse 包解壓至 orig/，再於其同層展開 v19 Rebuild.zip。Linux x64、Node 24、Blender 4.3.2、Noto CJK、Python 3。全程以程式調整原模型，無額外手修。

```sh
set -eu
sha256sum -c INPUTS.sha256
python3 -m pip install numpy scipy Pillow playwright
npm ci --ignore-scripts
node -e "require('@sparticuz/chromium').executablePath().then(console.log)"
bash run.sh
python3 src/boards.py
python3 src/bench.py
```

- src/v19.py 對眉毛加入 BrowLift、BrowFocus，僅處理眉毛材質中 y > 0.893 的頂點。src/app.js 讓半閉眼與既有眨眼共用眼皮，避免疊加超出 1。原有四段動作資料不變。
- Pocket 在六個身形值全部 −1，Wave 0.62 秒、−49° 時，兩點先擊中內襯。用徑向向量與法線分辨內層，在 y = 0.646 附近向內縮最多 0.002。頸圈 y = 0.819 處放寬最多 4.7%。用 src/ray.mjs 比較修正前後的命中順序。結果僅適用指定姿勢和取樣點。
- 後髮使用鄰接平滑及弧形高光；預覽器的額外髮絲高光取決於視角，沒有新增髮絲骨架。檔案保留 v18 拓樸。重建時須保留來源網格順序。
- 驗證以 Three.js 0.180.0、Chromium 133 SwiftShader、glTF Validator 2.0.0-dev.3.10 完成。src/cage.py 從 v18 Blender 讀取試衣網格，再由 src/edit.py 重建控制器。回退版本為 v18。
# 狂三 v19　｜　表情與服裝

用桌面瀏覽器開啟 Kurumi-v19-Studio.html。內含 Pocket，需 WebGL 2。iOS 檔案預覽若無法執行網頁，可先看 Eyes 和 Compare 對照圖。滑鼠滾輪或雙指縮放，左右拖曳旋轉。切換表情預設後，還可以手動調整各滑桿。展開身形與服裝可調六項比例。可讀取 v17、v18 和新版 JSON。網頁匯出為帶當前權重的 Pocket GLB。

|預設|Smile|JawOpen|BrowLift|BrowFocus|HalfBlink|
|---|---:|---:|---:|---:|---:|
|平靜|0|0|0|0.05|0.02|
|微笑|0.87|0.06|0.18|0.24|0.12|
|開懷|1|0.63|0.42|0|0.77|
|驚訝|0.05|0.92|1|0|0|

四組預設是預覽器同時設定五個值，單獨改動嘴型不會自動改眉眼。原始 GLB 預設眼皮全開，Studio 微笑有輕微瞇眼。選取 Blender 骨架自訂屬性可調 11 項控制器，眼皮另在 eyelid 網格形狀鍵，播放 Blink 時由動作驅動。Fit.blend 使用 Lite 網格。隱藏試衣層請勿與主要模型同時匯出。

## 給 Muse 的說明

保留舊版、現有房間及存檔，先用 Pocket GLB 建測試入口。保留 unlit、頂點色、貼圖、原始權重、骨架及 Idle、Blink、Wave、Walk。依 morphTargetDictionary 名稱調整所有同名位置。上表五項皆為 0～1。身形 Shoulders、Frame、Waist、Calf、Cuff、Skirt 為 −1～1。若直接播放 Blink 動作，可能覆蓋預設的瞇眼值。要維持瞇眼，參照 src/app.js 在 mixer 更新後合成眼皮權重，兩個眨眼權重總和不可大於 1。柔光、髮絲光澤和衣料回彈屬預覽器效果。

按「全身」「步行」「測幀率」，保持視窗在前景，等待約 11 秒。第 1 秒暖機，後 10 秒以瀏覽器畫面更新間隔計算平均 FPS 和第 95 百分位幀時間。對比時應固定裝置、畫布解析度與鏡頭。此測試不等同小屋場景效能。尚未驗證真機或長時間記憶體。此角色為相似度研究，尚未取得商用授權。
