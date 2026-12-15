# 時崎狂三 v28

![裙襬與腰結](Kurumi-v28-Details.jpg)

## v28 美術候選版

以 v27 為底，維持 v26 光影和同一套正交鏡頭。先看 Details 的上下兩排，再看 Compare 和 Angles 的全身比例。Close 比較眼周和髮飾，Head 保留 v5 歷史對照。參考圖與模型的姿勢、視角和光源不同。

- 背面腰結加寬、提亮，調整結翼下垂角度，拉長兩條垂帶。Pocket 後腰結的局部水平跨度從 0.14914 變為 0.16348。第一稿的結翼從正面露出，已收窄上緣。正面腰結本身未改。
- 移除裙面中段的密集交叉線，保留下緣兩道滾邊。上層增加 36 個鏤空孔的黑色波浪花邊，直接取用原裙邊位置與變形量。Pocket 新增 1,008 個花邊三角形，整體淨減 3,104 個。
- 依各髮束方向分開髮尾，延長側面雙緞帶，調整下眼緣暖色陰影。臉型和眼睛形狀未改。Pocket 的雙馬尾水平跨度在局部 Y < 0.82 處比 v27 增加約 2.6%。

| 模型 | 三角形 | GLB 位元組 |
|---|---:|---:|
| Pocket | 148,469 | 6,716,920 |
| Mini | 218,038 | 9,630,212 |
| Lite | 389,442 | 16,489,580 |
| HQ | 1,120,156 | 46,285,300 |

四檔正面全身各 40 次繪製，GLB 驗證均零錯誤、零警告。保留節點、骨架與原有四段動作。各版檢查 27 組花邊變形無翻面、48 個滾邊固定點、121 組嘴型。Blender 回讀 Lite 試衣檔和 11 項控制。Studio 檢查設定存讀、舊格式、390px 排版、匯出後驗證。請勿把靜態幾何測試視為完整碰撞檢查。真機效能及遊戲場景未測。

下一輪先比對參考圖的上裙片裁切、後腦與馬尾的銜接和近看時花邊轉折。下眼緣改動較細微。保留候選狀態，待使用者確認。

## 取用與重建

本目錄提供 Pocket、兩個光影模組、對照圖與重建包。完整四檔、Fit.blend、離線 Studio、各鏡頭與測試紀錄在 Kurumi-v28-Muse.zip。延用原有遊戲入口及存檔，請另行測試。授權範圍見下方聲明。

1. 解開 Rebuild。將 v27 Muse 包中的四個 GLB 和 Fit.blend 放入 orig/，沿用原檔名。把 repo 的 art/muse/studies/kurumi-v5/turnaround.png 及 Kurumi-Reference-Comparison.png 分別複製為 ref.png 和 old.png。
2. Linux，Blender 4.3.2，Node 24.24，Python 安裝 numpy 2.3.5、scipy 1.17.0、Pillow 13.0.0、playwright 1.62.0，字型 Noto CJK。執行 npm ci 及 bash run.sh。以 INPUTS.sha256 核對輸入。測試使用 /tmp/chromium 和 SwiftShader。
3. 檢查 out/metrics28.json、surface28.json、trim28.json。SHA256SUMS 對應發布成品，Blender 儲存與跨機渲染可能有差異。
# 非官方粉絲創作聲明 ｜ Unofficial fan work

本目錄中的時崎狂三 3D 模型及其展示素材，為《約會大作戰》（Date A Live）的非官方粉絲創作，僅供非營利的個人學習、技術研究與同好交流。本專案不販售此模型，也不以此模型收費或營利。

原作、角色設計、名稱、商標及其他相關權利均歸各自權利人所有。本作品未獲官方授權、贊助或認可，與原作權利人無隸屬或合作關係。專案的程式碼授權不授予任何第三方角色或原作的使用權。請勿將本模型用於販售、付費內容、廣告或其他商業用途。

如權利人認為相關內容涉及其權益，請透過 [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) 提供相關檔案路徑及權利說明。我們會儘速查核，並視情況修改或移除。請勿在公開留言中提供個人證件或敏感資料。

## English

This unofficial fan-made 3D model of Kurumi Tokisaki from *Date A Live* and its accompanying previews are for noncommercial study, technical research and fan discussion. This project does not sell the model, charge for access or monetize it.

All rights in the original work, character designs, names and trademarks belong to their respective owners. This project is independent and has no official authorization, sponsorship or endorsement. The repository’s code license grants no rights to third-party characters or source material. Please do not use the model for sales, paid content, advertising or other commercial purposes.

Rights holders may contact the maintainers through [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) with the relevant file paths and a description of their concerns. We will review them promptly and modify or remove content as appropriate. Please keep sensitive information out of public posts.

