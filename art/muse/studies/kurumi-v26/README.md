# 時崎狂三 v26

[光影模組](luster.js) · [距離場](field.js) · [Pocket GLB](Kurumi-v26-Pocket.glb) · [重建工具](Kurumi-v26-Rebuild.zip) · [四種規格](metrics26.json) · [像素測試](split-proof.json) · [衣料與背面](Kurumi-v26-Portrait.jpg) · [金線與全身](Kurumi-v26-Details.jpg)

非官方、非營利粉絲創作。沿用 v25 模型，更新 Three.js 模組及 Studio 預覽。四款全身繪製均為 40 次。固定鏡頭下 v25 模式與舊版逐像素一致，分割及三個光影控制均已驗證。尚未驗證遊戲與實機。

![正面與斜側](Kurumi-v26-Compare.jpg)

![光源方向](Kurumi-v26-Direction.jpg)

# v26 動漫光影

## 比較方式

開啟 Kurumi-v26-Studio.html，選「左右比較」。拖動白線或分割滑桿，左側是 v25、右側是 v26。主光方向和光影強度會同時作用於兩側。輪廓粗細、瀏海投影和髮絲反光只調整新版。按「暫停」可鎖定姿勢與表情。從正面看眉眼附近的投影，轉至斜側檢查髮束反光，再切全身比較衣褶。若偏好柔和的輪廓，可將粗細調到 50%。儲存設定會記錄滑桿與模式。

## 材質

四份 GLB 和 Fit.blend 均沿用 v25 並核對 SHA-256。Studio 使用 Pocket，Blender 開啟的是 Lite。匯出 GLB 保留原始 unlit 材質及調整後的形狀鍵權重，新增光影由 WebGL 渲染器提供。

- 臉部使用雙通道 256 × 256 有號距離場。綠色通道控制側光在眉弓、臉頰和下巴的明暗邊界。紅色通道由 HQ 前髮的幾何投影生成，依頭部座標下的光向偏移。這是局部近似，無法精確模擬側逆光或髮束獨立擺動時的遮蔽。
- 髮絲以 UV 與視空間位置的導數估計切線，依切線與半角向量的夾角調整反光。原版的高光仍保留，滑桿只控制新增部分。
- 布料和髮束使用三段明暗。輪廓線由表面朝向及其螢幕導數產生，向模型內側加深，不改外部透明輪廓。滑桿為相對強度，實際寬度隨曲率而變。

## Three.js 0.180.0 接入

將 luster.js 和 field.js 放在同一個目錄，使用提供 three 模組的打包工具。GLTFLoader 讀入模型後、初次渲染前，對同一角色安裝一次。

```js
import { luster } from './luster.js'
const fx = luster(gltf.scene)
fx.enabled.value = 2
fx.direction.value = -0.58
fx.strength.value = 1
fx.ink.value = 1.1
fx.bangs.value = 1
fx.aniso.value = 1
fx.split.value = -1
```

enabled 為 0、1、2 時分別使用原始、v25、v26。split 以繪圖緩衝區像素計算左側寬度，負值關閉。角色卸載時呼叫 fx.dispose() 釋放距離場紋理，另依專案方式釋放材質及幾何。依賴 Three.js WebGLRenderer 的 onBeforeCompile、原始材質名稱、頂點色、局部位置、骨架和 UV。遊戲轉檔後需要核對這些條件。本次未修改遊戲。

## 重建與檢驗

將 v25 完整包解壓到 orig/，同層解開 v26 Rebuild。Linux x64 需 Node、Python 3、Noto CJK 與 DejaVu。

```sh
python3 -m pip install numpy scipy Pillow playwright
npm ci --ignore-scripts
node -e "require('@sparticuz/chromium').executablePath().then(console.log)"
bash run.sh
```

src/proof.py 比對固定斜側姿勢的舊版畫面及左右分割。src/toggles.py 檢查三個控制項的獨立效果與強度歸零。src/metrics.py 核對四種精度的模型與全身繪製次數。測試使用 Chromium SwiftShader 和手機尺寸模擬，尚未測試實機 GPU 或遊戲效能。
# 非官方粉絲創作聲明 ｜ Unofficial fan work

本目錄中的時崎狂三 3D 模型及其展示素材，為《約會大作戰》（Date A Live）的非官方粉絲創作，僅供非營利的個人學習、技術研究與同好交流。本專案不販售此模型，也不以此模型收費或營利。

原作、角色設計、名稱、商標及其他相關權利均歸各自權利人所有。本作品未獲官方授權、贊助或認可，與原作權利人無隸屬或合作關係。專案的程式碼授權不授予任何第三方角色或原作的使用權。請勿將本模型用於販售、付費內容、廣告或其他商業用途。

如權利人認為相關內容涉及其權益，請透過 [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) 提供相關檔案路徑及權利說明。我們會儘速查核，並視情況修改或移除。請勿在公開留言中提供個人證件或敏感資料。

## English

This unofficial fan-made 3D model of Kurumi Tokisaki from *Date A Live* and its accompanying previews are for noncommercial study, technical research and fan discussion. This project does not sell the model, charge for access or monetize it.

All rights in the original work, character designs, names and trademarks belong to their respective owners. This project is independent and has no official authorization, sponsorship or endorsement. The repository’s code license grants no rights to third-party characters or source material. Please do not use the model for sales, paid content, advertising or other commercial purposes.

Rights holders may contact the maintainers through [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) with the relevant file paths and a description of their concerns. We will review them promptly and modify or remove content as appropriate. Please keep sensitive information out of public posts.

