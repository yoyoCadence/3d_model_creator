# 狂三 v17｜臉部、肩頸和服裝細節

[同鏡頭比較](../../../art/muse/studies/kurumi-v17/Kurumi-v17-Compare.jpg) · [斜面與背面](../../../art/muse/studies/kurumi-v17/Kurumi-v17-Angles.jpg) · [重建包](../../../art/muse/studies/kurumi-v17/Kurumi-v17-Rebuild.zip) · [量測](../../../art/muse/studies/kurumi-v17/metrics17.json) · [v16 輸入](kurumi-v16-fit.md)

保留紅黑洋裝。調整下顎、鼻尖、唇面、鎖骨和肩背，另建玫瑰、領飾、寶石和肩帶內襯。HTML 加入視角相關柔光與袖口回彈。

|版別|三角面|MB|
|---|---:|---:|
|HQ|1,116,688|47.78|
|Lite|345,948|15.37|
|Mini|188,290|8.52|
|Pocket|120,919|5.98|

四版均為 57 次全身繪製，glTF 驗證零錯誤、警告和資訊。geometry.py 核對骨架和四段動作取樣，確認肩帶兩部分開邊為零，測量肩寬與軀幹寬度九組參數下的內外層對應點距離。已重開 Blender 檔檢查控制器及驗證預覽器匯出的 GLB。

後續檢查馬尾根部折角、後髮高光、抬手時肩峰和束身衣側緣。未驗證自由換裝、全動作碰撞或真機效能。維持美術候選。

# v17 重建
先準備 v16 原始交付的四款 GLB，依序放在 out16/HQ.glb、out16/Lite.glb、out16/Mini.glb、out16/Pocket.glb。也可用 repo 的 v16 重建包取得。此版本依賴原網格編號與骨架排列，請勿任意重排。使用 Linux x64，g++，Blender 4.3.2、Node 24、Python 3 與 Noto Sans CJK。

```sh
set -eu
python3 -m pip install numpy scipy Pillow playwright
npm install --prefix tools --ignore-scripts three@0.180.0 gltf-validator@2.0.0-dev.3.10 @sparticuz/chromium@133.0.0 esbuild@0.25.5
node -e "require('./tools/node_modules/@sparticuz/chromium').executablePath().then(console.log)"
bash all17.sh
python3 v17/geometry.py
```

run17.sh 建置與檢查四個 GLB 及 Blender 檔，preview17.sh 產出單檔預覽。photos17.sh 用固定鏡頭在 Chromium 讀取原始 GLB，不套用預覽器的附加柔光。實際繪製使用 Three.js r180 和 SwiftShader。輸出在 out17 和 export17。視執行平台而定，重新建置可能產生不同雜湊。

## 美術流程
atelier.py 的 sculpt 在模型座標對臉頰、鼻尖、下巴、嘴角、肩線、鎖骨、背溝和束身衣加上局部位移，重算法線。paint 按頭部 UV 座標建立 2048 × 1024 膚色與唇色圖。微笑結合唇面起伏及著色，沒有可開閉的口腔。light.cpp 從 HQ 綁定姿勢投射十個方向深度，對低階網格按同一 primitive 的座標及法線找五個近鄰，內插遮蔽、主光和部分頂點法線。此法沒有切線空間法線圖或真正的次表面散射。

裝飾由參數化花瓣、花托、螺旋狀邊線、領飾和寶石構成，合併到原材質。肩帶建立內襯及側壁，同步複製權重與滑桿位移。geometry.py 核對 v16 與 v17 的四段動作樣本、肩帶開邊及兩軸九種組合的內外層頂點距離。距離檢查不能排除所有相交。v17/luster.js 和 app.js 負責瀏覽器柔光及衣料慣性。v17/build.py 僅供 cage.py 匯入舊版變形函式。
