# 時崎狂三 v21

[下載 Pocket GLB](Kurumi-v21-Pocket.glb) · [重建工具](Kurumi-v21-Rebuild.zip) · [四種規格數據](metrics21.json) · [表情](Kurumi-v21-Expressions.jpg) · [側背面](Kurumi-v21-Angles.jpg)

保留 v20 與遊戲程式。Pocket 由 6,966,356 降為 6,068,788 bytes，135,561 個三角形不變，繪製由 57 降為 40。髮流沿後腦分線往左右髮根集中。請用節點與形狀鍵名稱，材質索引已變更。

四款 GLB 與 Studio 匯出通過 glTF Validator。逐項核對幾何、權重、形狀鍵和原始動作，回讀 Blender 及 Three.js，檢查表情、肩帶及步態。未驗證實機與遊戲效能。

![v20 與 v21 同角度比較](Kurumi-v21-Compare.jpg)

# v21 後髮與繪製優化

將 Kurumi-v20-Muse.zip 解壓到 orig/，同層解開 Kurumi-v21-Rebuild.zip。輸入為 v20 四款原始 GLB、Fit.blend 和 shots 的背面與斜側面。請使用完整 v20 包，單一 Pocket 檔供檢視用，無法重建所有版本。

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

src/optimize.py 依頭部局部位置建立頭髮 UV。後腦中線兩側的紋理朝各自髮根收束，使用原本髮束圖和頂點色，不另加材質或圖片。髮絲跟隨頭部骨架，沒有獨立物理模擬。

每個網格內合併著色方式一致的材質群組，保留頂點色、法線與形狀鍵。純 0 和 1 的權重改用正規化的無號位元組，混合權重保持浮點。索引上限允許時使用 16 位元。相同的屬性資料共用 accessor。繪製次數為驗證器統計，實際場景的可見性及額外渲染通道會影響數字。材質和子網格索引有變，請依節點與形狀鍵名稱操作。
原始 GLB 及網頁匯出皆以 glTF Validator 2.0.0-dev.3.10 檢查。固定鏡頭由 Three.js 0.180.0 和 Chromium 133 SwiftShader 讀取。保留原版四段動作與表情，核對動作資料、眨眼與服裝、重開 Blender 檔並檢查 11 項控制。手機檢查使用模擬視窗。未實測手機 GPU 或 Muse 遊戲整合。需要回退時使用 v20。
# 非官方粉絲創作聲明 ｜ Unofficial fan work

本目錄中的時崎狂三 3D 模型及其展示素材，為《約會大作戰》（Date A Live）的非官方粉絲創作，僅供非營利的個人學習、技術研究與同好交流。本專案不販售此模型，也不以此模型收費或營利。

原作、角色設計、名稱、商標及其他相關權利均歸各自權利人所有。本作品未獲官方授權、贊助或認可，與原作權利人無隸屬或合作關係。專案的程式碼授權不授予任何第三方角色或原作的使用權。請勿將本模型用於販售、付費內容、廣告或其他商業用途。

如權利人認為相關內容涉及其權益，請透過 [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) 提供相關檔案路徑及權利說明。我們會儘速查核，並視情況修改或移除。請勿在公開留言中提供個人證件或敏感資料。

## English

This unofficial fan-made 3D model of Kurumi Tokisaki from *Date A Live* and its accompanying previews are for noncommercial study, technical research and fan discussion. This project does not sell the model, charge for access or monetize it.

All rights in the original work, character designs, names and trademarks belong to their respective owners. This project is independent and has no official authorization, sponsorship or endorsement. The repository’s code license grants no rights to third-party characters or source material. Please do not use the model for sales, paid content, advertising or other commercial purposes.

Rights holders may contact the maintainers through [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) with the relevant file paths and a description of their concerns. We will review them promptly and modify or remove content as appropriate. Please keep sensitive information out of public posts.

