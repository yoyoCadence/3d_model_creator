# 時崎狂三 v22

[下載 Pocket GLB](Kurumi-v22-Pocket.glb) · [重建工具](Kurumi-v22-Rebuild.zip) · [四種規格數據](metrics22.json) · [表情](Kurumi-v22-Expressions.jpg) · [側背面](Kurumi-v22-Angles.jpg)

非官方、非營利粉絲創作。保留 v21 和遊戲檔案。Pocket 為 6,153,204 bytes，維持 135,561 個三角形及 40 次繪製。既有揮手動作的身體網格最大拉伸倍率由 1.797 降至 1.544。布料新增紋理，轉檔時請保留 UV 與重複取樣。

四款 GLB 與 Studio 匯出均通過 glTF Validator。已核對原始頂點位置、形狀鍵、動作取樣、嘴型、肩帶及步態，回讀 Blender 與 Three.js。未測試實機與遊戲整合。

![臉部和服裝](Kurumi-v22-Compare.jpg)

![揮手肩線](Kurumi-v22-Shoulders.jpg)

# v22 肩線、臉部光影與四瓣提花

將 Kurumi-v21-Muse.zip 解壓到 orig/，同層解開 Kurumi-v22-Rebuild.zip。輸入為 v21 四款原始 GLB、Fit.blend 和 shots 的正面和 review 的三張揮手圖。請使用完整 v21 包，單一 Pocket 檔供檢視用，無法重建所有版本。

Linux x64、Python 3、Node 24、Blender 4.3.2、Noto CJK 字型。

```sh
set -eu
sha256sum -c INPUTS.sha256
python3 -m pip install numpy scipy Pillow playwright
npm ci --ignore-scripts
node -e "require('@sparticuz/chromium').executablePath().then(console.log)"
bash run.sh
python3 src/boards.py
```

src/optimize.py 透過頂點色調整眼下、兩頰、鼻側及下唇陰影，依髮束法線與空間位置分段加亮。臉型與髮束輪廓沿用 v21。衣身紅色嵌片與三層裙身共用一張 256 × 256 的四瓣提花圖。裙身按腰軸建立環向 UV，接縫複製頂點並保留法線、骨架與形狀鍵。匯入時保留頂點色、貼圖重複取樣及 unlit，請用名稱尋找控制器，材質索引與裙身頂點數有變。

肩部採用平滑權重曲線，中央混合係數為 0.85，兩端漸退。用 v21 原始 Wave 的 31 個取樣時間，比對整個身體網格的邊長與起始姿勢。Pocket 最高拉伸倍率從 1.797 降為 1.544，最短邊長比例從 0.489 改善至 0.640。各取樣時間的第 99 百分位最高值從 1.517 降為 1.394。這項測試沒有涵蓋所有服裝碰撞。

src/parity.py 逐三角形核對四種精度的原始位置、法線、形狀鍵及權重總和。src/geometry.py 比對節點和動作取樣並檢查肩帶。重建時維持 BLEND 環境變數未設定。
原始 GLB 及網頁匯出皆以 glTF Validator 2.0.0-dev.3.10 檢查。固定鏡頭由 Three.js 0.180.0 和 Chromium 133 SwiftShader 讀取。保留原版四段動作與表情，核對動作資料、眨眼與服裝、重開 Blender 檔並檢查 11 項控制。手機檢查使用模擬視窗。未實測手機 GPU 或 Muse 遊戲整合。需要回退時使用 v21。

預覽器以固定長度的位元組陣列讀取內嵌模型。此環境使用 Chromium 133 的預設字型設定時，僅載入頁面排版就會中斷。建置腳本以 fonts.conf 限定測試字型為 Noto CJK 和 DejaVu。這項設定只供 Linux 自動測試使用，開啟離線 HTML 時仍採讀者裝置的字型。
# 非官方粉絲創作聲明 ｜ Unofficial fan work

本目錄中的時崎狂三 3D 模型及其展示素材，為《約會大作戰》（Date A Live）的非官方粉絲創作，僅供非營利的個人學習、技術研究與同好交流。本專案不販售此模型，也不以此模型收費或營利。

原作、角色設計、名稱、商標及其他相關權利均歸各自權利人所有。本作品未獲官方授權、贊助或認可，與原作權利人無隸屬或合作關係。專案的程式碼授權不授予任何第三方角色或原作的使用權。請勿將本模型用於販售、付費內容、廣告或其他商業用途。

如權利人認為相關內容涉及其權益，請透過 [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) 提供相關檔案路徑及權利說明。我們會儘速查核，並視情況修改或移除。請勿在公開留言中提供個人證件或敏感資料。

## English

This unofficial fan-made 3D model of Kurumi Tokisaki from *Date A Live* and its accompanying previews are for noncommercial study, technical research and fan discussion. This project does not sell the model, charge for access or monetize it.

All rights in the original work, character designs, names and trademarks belong to their respective owners. This project is independent and has no official authorization, sponsorship or endorsement. The repository’s code license grants no rights to third-party characters or source material. Please do not use the model for sales, paid content, advertising or other commercial purposes.

Rights holders may contact the maintainers through [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) with the relevant file paths and a description of their concerns. We will review them promptly and modify or remove content as appropriate. Please keep sensitive information out of public posts.

