[v20 Pocket GLB](./Kurumi-v20-Pocket.glb) · [v19 對照](./Kurumi-v20-Compare.jpg) · [重建包](./Kurumi-v20-Rebuild.zip) · [驗證數據](./metrics20.json) · [校驗碼](./SHA256SUMS)

# 非官方粉絲創作聲明 ｜ Unofficial fan work

本目錄中的時崎狂三 3D 模型及其展示素材，為《約會大作戰》（Date A Live）的非官方粉絲創作，僅供非營利的個人學習、技術研究與同好交流。本專案不販售此模型，也不以此模型收費或營利。

原作、角色設計、名稱、商標及其他相關權利均歸各自權利人所有。本作品未獲官方授權、贊助或認可，與原作權利人無隸屬或合作關係。專案的程式碼授權不授予任何第三方角色或原作的使用權。請勿將本模型用於販售、付費內容、廣告或其他商業用途。

如權利人認為相關內容涉及其權益，請透過 [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) 提供相關檔案路徑及權利說明。我們會儘速查核，並視情況修改或移除。請勿在公開留言中提供個人證件或敏感資料。

## English

This unofficial fan-made 3D model of Kurumi Tokisaki from *Date A Live* and its accompanying previews are for noncommercial study, technical research and fan discussion. This project does not sell the model, charge for access or monetize it.

All rights in the original work, character designs, names and trademarks belong to their respective owners. This project is independent and has no official authorization, sponsorship or endorsement. The repository’s code license grants no rights to third-party characters or source material. Please do not use the model for sales, paid content, advertising or other commercial purposes.

Rights holders may contact the maintainers through [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) with the relevant file paths and a description of their concerns. We will review them promptly and modify or remove content as appropriate. Please keep sensitive information out of public posts.

## 交接

保留頭髮與臉部兩張 PNG、頂點色與 KHR_materials_unlit。四段動作及身形控制沿用 v19，未更動遊戲端載入或場景。Pocket 共 135,561 面、6,966,356 bytes、57 次繪製。最終建置與回測 71 秒，不含開發時間。若匯入端預期只有一張貼圖，可先用 [v19 Pocket](../kurumi-v19/Kurumi-v19-Pocket.glb) 比較。未驗證遊戲端降面後的 UV 接縫。

# v20 髮束重建

將 Kurumi-v19-Muse.zip 解壓到 orig/，同層解開 Kurumi-v20-Rebuild.zip。輸入為 v19 四款原始 GLB、Fit.blend 和 shots 的正面與斜側面。請使用完整 v19 包，單一 Pocket 檔供檢視用，無法重建所有版本。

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

src/hair.py 從 v19 HQ 抽取 42 束前側髮和 25 束尾髮及側髮，以各束截面序號和弧向位置定義 UV。低面數版本由同一束的座標及法線找五個鄰近樣本，週期座標用圓平均，跨接縫三角形複製頂點。亂數種子 20261215。512 × 256 灰階髮絲圖以 RGB PNG 寫入材質 13，保留原有頂點色與 unlit。以三次樣條加 19 條前側及 30 條尾部細髮。初版馬尾根部有鋸齒感，改採高斯平滑、縮小半徑及移除六組過密的雙線。髮絲跟隨頭部骨架，沒有獨立物理模擬。無手動改模。

原始 GLB 及網頁匯出皆以 glTF Validator 2.0.0-dev.3.10 檢查。固定鏡頭由 Three.js 0.180.0 和 Chromium 133 SwiftShader 讀取。保留原版四段動作與表情，核對動作資料、眨眼與服裝、重開 Blender 檔並檢查 11 項控制。手機檢查使用模擬視窗。未實測手機 GPU 或 Muse 遊戲整合。需要回退時使用 v19。
