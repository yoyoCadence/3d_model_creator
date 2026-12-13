# 狂三 v18　｜　可調嘴型與髮飾

[同鏡頭 v17 / v18](../../../art/muse/studies/kurumi-v18/Kurumi-v18-Compare.jpg) · [四個嘴型](../../../art/muse/studies/kurumi-v18/Kurumi-v18-Expressions.jpg) · [側面和後腦](../../../art/muse/studies/kurumi-v18/Kurumi-v18-Angles.jpg) · [重建程式](../../../art/muse/studies/kurumi-v18/Kurumi-v18-Rebuild.zip) · [量測](../../../art/muse/studies/kurumi-v18/metrics18.json) · [輸入 SHA](../../../art/muse/studies/kurumi-v18/INPUTS.sha256) · [輸出 SHA](../../../art/muse/studies/kurumi-v18/SHA256SUMS) · [上一版](kurumi-v17-atelier.md)

本次主要變因為臉部網格與形狀鍵。表情圖使用同一個 Pocket 模型和鏡頭，只切換 Smile 和 JawOpen。新舊對照另有髮飾與領圈差異。v17 的笑容以貼圖固定，v18 可調嘴角和開口。下輪檢查眉眼協調、側腰在窄身形揮手時出現的暗斑及後髮烘焙高光。未進行使用者美術驗收。保留 v17 作為回滾點。

|版本|三角面|檔案 MB|
|---|---:|---:|
|Pocket|127,761|6.35|
|Mini|195,166|8.95|
|Lite|352,423|15.92|
|HQ|1,119,928|48.50|

四版均為 57 次繪製。Pocket 比 v17 多 6,842 面，約多 0.37 MB。重新正規化後解決 Lite 兩個和 HQ 一個法線長度錯誤。第一輪嘴周皮膚投影測試各版最多 1–5 個三角形變號，固定唇緣並修正鄰點後，四版各 121 組取樣未再出現。glTF 驗證四版及網頁匯出樣本均為 0 錯誤和 0 警告。核對動作樣本、肩帶閉合、31 次揮手取樣、49 次步行取樣、九個 Blender 控制器、v17 設定匯入、v18 設定及 GLB 回讀。最終一次 run.sh 用時約 92 秒，含軟體渲染與測試，不含開發和人工檢視時間。無額外手修模型步驟。手機只檢查 390 × 844 模擬畫面。

# v18 版本重建

從 v17 原始交付包解壓縮到 orig/，四個 Kurumi-v17-*.glb、out17/cage.json 和 pocket17/face.png 要位於該目錄內，使用下方清單核對。解開 v18 Rebuild.zip 後於其根目錄執行。沿用 v17 的拓樸與骨架順序，請勿先經模型編輯器另存。環境為 Linux x64、Blender 4.3.2、Node 24、Python 3 和 Noto CJK 字型。

```sh
set -eu
sha256sum -c INPUTS.sha256
python3 -m pip install numpy scipy Pillow playwright
npm ci --ignore-scripts
node -e "require('@sparticuz/chromium').executablePath().then(console.log)"
bash run.sh
python3 src/boards.py
```

驗證器和預覽器使用 gltf-validator 2.0.0-dev.3.10、Three.js 0.180.0、esbuild 0.25.5 及 Chromium 133。輸出在 out/，原始鏡頭截圖在 shots 系列資料夾，預覽器畫面在 review/。重建時需讓 Chromium 可於 /tmp/chromium 執行。不同平台可能產生不同雜湊。

## 做法

- src/refine.py 在綁定姿勢的頭部局部座標 y = 0.85144 切開唇線，保留共用嘴角，用十排曲面構成口內深度。src/portrait.py 重新計算皮膚圖，去除固定笑容。兩個獨立位置變形控制上唇、下唇和下顎。
- 固定唇緣後局部修正接近共線的三角形。src/facecheck.py 對兩個權重各取 11 點，比較嘴角區前側皮膚三角形的 XY 投影有向面積，口內曲面不納入。src/geometry.py 比較原版動作樣本和肩帶厚度。這些測試只檢查各自定義的區域。
- 馬尾外層兩束的根部沿 y 軸最多下移 0.0102，對鄰接點做兩次平滑，後腦降低局部色差。以參數曲線重新生成 24 組雙層頸圈花邊與兩組髮飾垂墜，併入原材質。
- 試衣骨架沿用 v17。src/edit.py 匯入 Lite 後建立九個形狀控制器。src/verify.py 重開檔案，將每個控制設為 0.6 並核對實際形狀鍵。src/test.py 檢查桌面、手機尺寸、表情、體型、JSON 與 GLB 匯出。
# 時崎狂三 v18　｜　Muse 模型與表情

建議先用電腦瀏覽器開啟 Kurumi-v18-Studio.html，內含 Pocket 模型。需 WebGL 2，下載後離線可用。iOS 檔案預覽可能不執行網頁程式，可先看 Expressions 和 Compare 圖。

1. 選「靜止」和「正面」檢查嘴角，切換四個表情，再從「斜側」與「側面」檢查上下唇。
2. 拖曳旋轉，滾輪或雙指縮放，雙擊回到該鏡頭原倍率。換「全身」檢查步行與揮手。
3. 打開「身形與服裝」可調六軸。儲存設定會下載 JSON，載入 v17 設定時使用新版預設微笑。匯出 GLB 會寫入當前嘴型和比例，保留四段動作，不會烘入預覽器的額外柔光與袖口回彈。
4. 在 Blender 開啟 Fit.blend，選取骨架，在「物件屬性」的自訂屬性調整 Smile、JawOpen、六軸與 HemDrift。材質預覽請用 Standard 色彩轉換。此檔以 Lite 回匯，隱藏的試衣網格單獨保留。不要連同展示模型一起匯出。

## 給 Muse 的匯入說明

保留目前小屋、存檔及切回舊版的入口，先用附上的 Pocket GLB 測試。以 Three.js GLTFLoader 載入，保留 KHR_materials_unlit、sRGB、臉部貼圖、頂點色、骨架、預設權重和所有 morph。不要再套額外色調映射。保留原有的 Idle、Blink、Wave、Walk，Walk 是原地步行。依每個 mesh 的 morphTargetDictionary 名稱尋找索引。讀取時以檔案內的權重為準，匯出版本可能已更改。Smile 與 JawOpen 作用於頭部，範圍 0 至 1。六項身形 Shoulders、Frame、Waist、Calf、Cuff、Skirt 範圍 −1 至 1，要同步所有同名網格。保留 Blink、HalfBlink 與 HemDrift。先測全身與特寫，再記錄實際裝置、載入時間、記憶體與持續幀率。

|嘴型預設|Smile|JawOpen|
|---|---:|---:|
|平靜|0|0|
|微笑|0.87|0.06|
|開懷|1|0.63|
|驚訝|0.05|0.92|

這四個預設只改變嘴型，沒有眉眼聯動、音訊辨識或自動對嘴。口內採分層著色曲面，沒有獨立牙齒與舌頭骨架。肩帶閉合不代表所有服裝在每個動作和極端體型都不會相交。最窄體型揮手的側腰可見小暗斑。後髮仍有烘焙高光。尚未在 Muse 小屋或實機長時間測試。角色相似度研究用，未取得商用授權。
