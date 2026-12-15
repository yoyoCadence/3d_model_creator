# 時崎狂三 v24

[下載 Pocket GLB](Kurumi-v24-Pocket.glb) · [重建工具](Kurumi-v24-Rebuild.zip) · [四種規格數據](metrics24.json) · [裙襬測試](trim24.json) · [表情](Kurumi-v24-Expressions.jpg) · [側背面](Kurumi-v24-Angles.jpg)

非官方、非營利粉絲創作。保留 v23 與遊戲程式。Pocket 6,633,392 bytes，145,429 個三角形，維持 40 次繪製。新增八束髮、十四片外瓣、酒紅花邊與兩側拇指甲。請保留髮絲材質與裙襬形狀鍵。

四款 GLB 和 Studio 匯出通過 glTF Validator。四款各測 121 組表情和 27 組裙襬設定，回讀 Blender 與 Three.js。尚未測試遊戲和實機。

![全身](Kurumi-v24-Full.jpg)

![髮束與玫瑰](Kurumi-v24-Compare.jpg)

![花邊與拇指](Kurumi-v24-Details.jpg)

# v24 髮束、玫瑰頭飾、雙層花邊與拇指甲

將 Kurumi-v23-Muse.zip 解壓到 orig/，同層解開 Kurumi-v24-Rebuild.zip。輸入為 v23 四款原始 GLB 與 Fit.blend。請使用完整 v23 包，單一 Pocket 檔供檢視用，無法重建所有版本。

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

src/optimize.py 保留雙馬尾的長短差，以平滑位移展開髮束，沿八條三次樣條加入漸細髮束。套用既有髮絲材質和頭部骨架。兩側玫瑰各增加七片外瓣，緞帶末端加入摺痕與色階。拇指以手指局部軸線定位，向外投射取樣指面，兩側指甲沿用左右手權重。

第二圈酒紅花邊與 v23 黑色花邊共享 48 個固定點和三組形狀鍵。Pocket 新增髮束 2,688 面、花瓣 896 面、雙手 140 面及花邊 3,072 面。使用原有材質，維持 40 次繪製。請保留髮絲 UV、頂點色、unlit、蒙皮與形狀鍵。

src/parity.py 檢查原始索引、形狀鍵、骨架權重與新增花邊封閉性。src/surface.py 對下半臉測試 121 組表情，並核對花邊固定點。src/trim.py 對腰圍、裙寬及裙襬偏移的 27 組設定檢查固定點與三角形面積。這些測試未涵蓋所有衣料碰撞。馬尾與花邊沒有獨立物理模擬。

Studio 內嵌 Pocket，Fit.blend 使用 Lite。Linux 測試以 fonts.conf 指定 Noto CJK 和 DejaVu。未驗證遊戲轉檔與手機實機效能。需要回退時可直接使用 v23。
# 非官方粉絲創作聲明 ｜ Unofficial fan work

本目錄中的時崎狂三 3D 模型及其展示素材，為《約會大作戰》（Date A Live）的非官方粉絲創作，僅供非營利的個人學習、技術研究與同好交流。本專案不販售此模型，也不以此模型收費或營利。

原作、角色設計、名稱、商標及其他相關權利均歸各自權利人所有。本作品未獲官方授權、贊助或認可，與原作權利人無隸屬或合作關係。專案的程式碼授權不授予任何第三方角色或原作的使用權。請勿將本模型用於販售、付費內容、廣告或其他商業用途。

如權利人認為相關內容涉及其權益，請透過 [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) 提供相關檔案路徑及權利說明。我們會儘速查核，並視情況修改或移除。請勿在公開留言中提供個人證件或敏感資料。

## English

This unofficial fan-made 3D model of Kurumi Tokisaki from *Date A Live* and its accompanying previews are for noncommercial study, technical research and fan discussion. This project does not sell the model, charge for access or monetize it.

All rights in the original work, character designs, names and trademarks belong to their respective owners. This project is independent and has no official authorization, sponsorship or endorsement. The repository’s code license grants no rights to third-party characters or source material. Please do not use the model for sales, paid content, advertising or other commercial purposes.

Rights holders may contact the maintainers through [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) with the relevant file paths and a description of their concerns. We will review them promptly and modify or remove content as appropriate. Please keep sensitive information out of public posts.

