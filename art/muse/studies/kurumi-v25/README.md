# 時崎狂三 v25

[光影模組](luster.js) · [Pocket GLB](Kurumi-v25-Pocket.glb) · [重建工具](Kurumi-v25-Rebuild.zip) · [四種規格](metrics25.json) · [像素測試](split-proof.json) · [正背面](Kurumi-v25-Portrait.jpg) · [金線與全身](Kurumi-v25-Details.jpg)

非官方、非營利粉絲創作。沿用 v24 原始模型，新增可移植的 Three.js 光影模組和 Studio 對照控制。未改動遊戲。四款模型回讀與 GLB 匯出通過驗證，分割畫面在固定測試鏡頭下與兩個獨立渲染逐像素吻合。尚未實測手機效能。

![斜側面與衣料](Kurumi-v25-Compare.jpg)

![光源方向](Kurumi-v25-Direction.jpg)

# v25 材質光影與接入方式

這一版更新 Three.js 預覽器與可重用的 WebGL 著色器。四份 GLB 及 Lite 的 Fit.blend 和 v24 逐位元相同，檔名為套件版本。原始模型和 Studio 匯出的 GLB 都保留 unlit。只替換遊戲 GLB 不會帶入此效果。

## 查看對照

用 WebGL 2 瀏覽器開啟 Kurumi-v25-Studio.html，按「左右比較」，拖曳白線或調整分割位置。左邊是 v24 柔光，右邊是 v25。方向與強度只影響新版。雙擊分割線可置中。儲存設定會記錄光影選項，舊版設定會套用 v25 預設。建議先用斜側鏡頭看頭髮和金線，再切全身看裙襬。

## Three.js 0.180.0

將 luster.js 放進專案。GLTFLoader 載入原版 Pocket 後，在首次渲染之前執行一次。

```js
import { luster } from './luster.js'
const fx = luster(gltf.scene)
fx.enabled.value = 2
fx.direction.value = -0.58
fx.strength.value = 1
fx.split.value = -1
```

enabled 為 0 時使用原始材質，1 為 v24，2 為 v25。direction 為 −1 至 1，strength 為 0 至 1.5。split 是從左側算起的繪圖緩衝區像素座標，負值關閉。光源跟隨鏡頭，效果使用法線、局部位置、頂點色與原貼圖。頭飾金線及頸飾以色彩遮罩區分。已合併材質或重新命名的遊戲版本需先比對材質名稱、頂點色和 UV。模組以 WebGLRenderer 的 onBeforeCompile 注入程式，需保留原始材質與名稱。未在遊戲、手機 GPU 或其他渲染引擎驗證。

## 重建

將 v24 完整包解壓到 orig/，在同層解開 v25 Rebuild 包。Linux x64 需 Node、Python 3、Noto CJK 和 DejaVu 字型。

```sh
python3 -m pip install numpy Pillow playwright
npm ci --ignore-scripts
node -e "require('@sparticuz/chromium').executablePath().then(console.log)"
bash run.sh
```

src/proof.py 以相同角度、靜止姿勢與設定讀取 v24 和 v25 的畫布，避開介面文字，比對舊模式與原版像素，並逐像素核對分割模式兩側。src/metrics.py 比對模型 SHA-256，並核對全身實際繪製次數。40 次繪製無法推算手機幀率，著色器每個像素的計算量有增加。
# 非官方粉絲創作聲明 ｜ Unofficial fan work

本目錄中的時崎狂三 3D 模型及其展示素材，為《約會大作戰》（Date A Live）的非官方粉絲創作，僅供非營利的個人學習、技術研究與同好交流。本專案不販售此模型，也不以此模型收費或營利。

原作、角色設計、名稱、商標及其他相關權利均歸各自權利人所有。本作品未獲官方授權、贊助或認可，與原作權利人無隸屬或合作關係。專案的程式碼授權不授予任何第三方角色或原作的使用權。請勿將本模型用於販售、付費內容、廣告或其他商業用途。

如權利人認為相關內容涉及其權益，請透過 [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) 提供相關檔案路徑及權利說明。我們會儘速查核，並視情況修改或移除。請勿在公開留言中提供個人證件或敏感資料。

## English

This unofficial fan-made 3D model of Kurumi Tokisaki from *Date A Live* and its accompanying previews are for noncommercial study, technical research and fan discussion. This project does not sell the model, charge for access or monetize it.

All rights in the original work, character designs, names and trademarks belong to their respective owners. This project is independent and has no official authorization, sponsorship or endorsement. The repository’s code license grants no rights to third-party characters or source material. Please do not use the model for sales, paid content, advertising or other commercial purposes.

Rights holders may contact the maintainers through [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) with the relevant file paths and a description of their concerns. We will review them promptly and modify or remove content as appropriate. Please keep sensitive information out of public posts.

