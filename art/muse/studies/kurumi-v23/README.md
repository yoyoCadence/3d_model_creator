# 時崎狂三 v23

[下載 Pocket GLB](Kurumi-v23-Pocket.glb) · [重建工具](Kurumi-v23-Rebuild.zip) · [四種規格數據](metrics23.json) · [表面測試](surface23.json) · [表情](Kurumi-v23-Expressions.jpg) · [側背面](Kurumi-v23-Angles.jpg)

非官方、非營利粉絲創作。保留 v22 與遊戲程式。Pocket 6,368,876 bytes，138,633 個三角形，維持 40 次繪製。新增虹膜 UV 與 48 段弧形花邊。轉檔時請保留眼部材質貼圖與裙襬形狀鍵。

四款 GLB 和 Studio 匯出通過 glTF Validator。左嘴角局部變形已修正，四款各測 121 組表情，核對下半臉法線、裙邊錨點與原動作取樣，並回讀 Blender 與 Three.js。尚未測試遊戲和實機。

![側臉與眼睛](Kurumi-v23-Compare.jpg)

![裙襬與指尖](Kurumi-v23-Details.jpg)

# v23 側臉、虹膜、裙襬與指尖

將 Kurumi-v22-Muse.zip 解壓到 orig/，同層解開 Kurumi-v23-Rebuild.zip。輸入為 v22 四款原始 GLB 與 Fit.blend。請使用完整 v22 包，單一 Pocket 檔供檢視用，無法重建所有版本。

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

src/optimize.py 以連續曲面位移調整鼻尖、唇線和下巴，並用局部變換重算法線。Lite 的左嘴角有狹長三角形，局部縮小變形以保持大笑時的表面方向。眼睛沿用原指針與刻度，新增 512 × 512 放射紋理、亮邊與反光。雙手調整指節色、指甲弧度與甲面色階。四指沿用原指甲網格，沒有新增拇指甲或手指骨骼。

沿下襬選取 48 個錨點，用封閉管狀網格繞成弧形花邊，共用刺繡材質。對相鄰錨點的腰圍、裙寬及裙襬形狀鍵做線性插值。Pocket 增加 3,072 個三角形。花邊不含獨立布料模擬。

src/surface.py 對四款各測試 11 × 11 組 Smile 與 JawOpen，將下半臉三角形的法線和 v22 同姿勢逐一比對。另核對每個錨點的中心與三組形狀鍵位移。src/parity.py 檢查原始索引、形狀鍵、蒙皮與花邊封閉性。這些檢查未涵蓋所有自交或衣料碰撞。

Linux 重建使用 fonts.conf 限定 Noto CJK 和 DejaVu。Studio 採用 Pocket，Fit.blend 採用 Lite，匯入時保留 unlit、頂點色和眼睛 UV。需回退時使用 v22。未測試實機 GPU 或遊戲轉檔。
# 非官方粉絲創作聲明 ｜ Unofficial fan work

本目錄中的時崎狂三 3D 模型及其展示素材，為《約會大作戰》（Date A Live）的非官方粉絲創作，僅供非營利的個人學習、技術研究與同好交流。本專案不販售此模型，也不以此模型收費或營利。

原作、角色設計、名稱、商標及其他相關權利均歸各自權利人所有。本作品未獲官方授權、贊助或認可，與原作權利人無隸屬或合作關係。專案的程式碼授權不授予任何第三方角色或原作的使用權。請勿將本模型用於販售、付費內容、廣告或其他商業用途。

如權利人認為相關內容涉及其權益，請透過 [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) 提供相關檔案路徑及權利說明。我們會儘速查核，並視情況修改或移除。請勿在公開留言中提供個人證件或敏感資料。

## English

This unofficial fan-made 3D model of Kurumi Tokisaki from *Date A Live* and its accompanying previews are for noncommercial study, technical research and fan discussion. This project does not sell the model, charge for access or monetize it.

All rights in the original work, character designs, names and trademarks belong to their respective owners. This project is independent and has no official authorization, sponsorship or endorsement. The repository’s code license grants no rights to third-party characters or source material. Please do not use the model for sales, paid content, advertising or other commercial purposes.

Rights holders may contact the maintainers through [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) with the relevant file paths and a description of their concerns. We will review them promptly and modify or remove content as appropriate. Please keep sensitive information out of public posts.

