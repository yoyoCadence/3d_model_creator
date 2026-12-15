# 時崎狂三 v29

![三欄對照](Kurumi-v29-Compare.jpg)

## v29 美術候選版

以 v28 為底。Compare 左欄為 v28，中欄更換幾何、頂點色和瀏海投影圖，右欄只換髮絲光影。Roots 比較左右斜後方，Light 檢查兩種光向，Full 對照側面和全身，Head 保留 v5 歷史回顧。

- 每側九束髮流共用連續曲面。使用原頭型的角度和高度插值半徑，往兩側髮根收束。首次試作的獨立髮片露出底色，改為左右兩片並對齊中線。加上兩個酒紅髮圈，沿用頭部關節及既有材質。
- 收窄並抬高中央瀏海，重算方向和瀏海投影。細長三角形先校正朝向再逐檔檢查。臉型、五官、身體及衣服維持 v28。
- 柔光降低集中白斑和紫色反光，以沿髮絲方向的反射配合主光。使用 Three.js 時同時採用本版 luster.js 與 field.js，預設模式為 4。GLB 自帶造型和頂點色，單獨開啟不包含這個著色器。

| 模型 | 三角形 | GLB 位元組 |
|---|---:|---:|
| Pocket | 153,485 | 6,868,940 |
| Mini | 224,674 | 9,832,088 |
| Lite | 402,294 | 16,871,964 |
| HQ | 1,142,188 | 46,947,024 |

Pocket 增加 5,016 個三角形。四檔全身各 40 次繪製，GLB 驗證均零錯誤、零警告。瀏海無翻面，後髮左右中線間距為零，髮圈無開放邊。後髮覆層為開放曲面，與底層重疊，並非封閉實體。保留四段既有動作與骨架。另測試嘴型、裙襬、Blender Lite 控制、Studio 預覽與設定存讀、390px 排版和 GLB 匯出。

後腦上緣仍可看出髮流交界，兩側高光略對稱。下一輪可調整頭頂分線與近景細髮。尚未驗證遊戲場景、全角度穿插和真機效能。待使用者確認美術方向。
## 取用與重建

本目錄提供 Pocket、兩個光影模組、對照圖與重建包。完整四檔、Fit.blend、離線 Studio、各鏡頭與測試紀錄在 Kurumi-v29-Muse.zip。延用原有遊戲入口及存檔，請另行測試。授權範圍見下方聲明。

1. 解開 Rebuild。將 v28 Muse 包中的四個 GLB 、Fit.blend、luster.js 和 field.js 放入 orig/，沿用原檔名。把 repo 的 art/muse/studies/kurumi-v5/turnaround.png 及 Kurumi-Reference-Comparison.png 分別複製為 ref.png 和 old.png。
2. Linux，Blender 4.3.2，Node 24.24，Python 安裝 numpy 2.3.5、scipy 1.17.0、Pillow 13.0.0、playwright 1.62.0，字型 Noto CJK。執行 npm ci 及 bash run.sh。以 INPUTS.sha256 核對輸入。測試使用 /tmp/chromium 和 SwiftShader。
3. 檢查 out/metrics29.json、surface29.json、trim29.json、hair29.json。SHA256SUMS 對應發布成品，Blender 儲存與跨機渲染可能有差異。
# 非官方粉絲創作聲明 ｜ Unofficial fan work

本目錄中的時崎狂三 3D 模型及其展示素材，為《約會大作戰》（Date A Live）的非官方粉絲創作，僅供非營利的個人學習、技術研究與同好交流。本專案不販售此模型，也不以此模型收費或營利。

原作、角色設計、名稱、商標及其他相關權利均歸各自權利人所有。本作品未獲官方授權、贊助或認可，與原作權利人無隸屬或合作關係。專案的程式碼授權不授予任何第三方角色或原作的使用權。請勿將本模型用於販售、付費內容、廣告或其他商業用途。

如權利人認為相關內容涉及其權益，請透過 [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) 提供相關檔案路徑及權利說明。我們會儘速查核，並視情況修改或移除。請勿在公開留言中提供個人證件或敏感資料。

## English

This unofficial fan-made 3D model of Kurumi Tokisaki from *Date A Live* and its accompanying previews are for noncommercial study, technical research and fan discussion. This project does not sell the model, charge for access or monetize it.

All rights in the original work, character designs, names and trademarks belong to their respective owners. This project is independent and has no official authorization, sponsorship or endorsement. The repository’s code license grants no rights to third-party characters or source material. Please do not use the model for sales, paid content, advertising or other commercial purposes.

Rights holders may contact the maintainers through [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) with the relevant file paths and a description of their concerns. We will review them promptly and modify or remove content as appropriate. Please keep sensitive information out of public posts.

