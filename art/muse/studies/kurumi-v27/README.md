# 時崎狂三 v27

![同高對照](Kurumi-v27-Compare.jpg)

## v27 美術候選版

沿用 v26 光影，依 v5 資料夾的三視圖調整模型。先看 Compare 的正面，再用 Details 和 Angles 檢查近景與背影。Head 為歷史對照。兩版 Pocket 由 Three.js 同光向、同正交鏡頭讀回。參考圖依身高對齊，姿勢及視角有差異。

- 收窄雙馬尾下段，調整兩側弧線與厚度。Pocket 在模型局部 Y < 0.82 的雙馬尾合計水平跨度由 0.48219 降至 0.42085。仍可看見整束髮尾偏厚。
- 放寬腰結約 15%，重新收褶並加上三圈立體裙邊。Pocket 增加 6,144 個三角形，正面全身仍為 40 次繪製。這些裙邊是開放式布面，沿原裙襬插值三組變形量。
- 壓低服裝紅色亮度、減少髮色與深色布料的紫調。光影程式維持 v26，Studio 內 v25 與 v26 按鈕只切換光影。

| 模型 | 三角形 | GLB 位元組 |
|---|---:|---:|
| Pocket | 151,573 | 6,962,100 |
| Mini | 221,538 | 9,899,048 |
| Lite | 399,383 | 17,101,372 |
| HQ | 1,179,148 | 49,333,912 |

四檔驗證均零錯誤、零警告。節點、骨架與四段原有動作資料相同。各版測試 27 組裙襬變形無新增褶邊翻面、48 個滾邊固定點、121 組嘴型。Blender 回讀 Lite 試衣檔，測試 11 項控制。Studio 通過設定存讀、舊格式、390px 排版、匯出後驗證。尚未驗證所有布料交疊、真機效能或遊戲場景。

下一輪優先處理背面腰結偏小、上層裙片缺少黑邊與裙面交叉線過密。頭部仍需核對側面髮飾和下眼瞼。保留為候選，等使用者確認美術方向。

## 取用與重建

本目錄提供 Pocket、兩個光影模組、對照圖與重建包。完整四檔、Fit.blend、離線 Studio、各鏡頭與測試紀錄在 Kurumi-v27-Muse.zip。延用原有遊戲入口及存檔，請另行測試。授權範圍見下方聲明。

1. 解開 Rebuild。將 v26 Muse 包中的四個 GLB 和 Fit.blend 放入 orig/，沿用原檔名。把 repo 的 art/muse/studies/kurumi-v5/turnaround.png 及 Kurumi-Reference-Comparison.png 分別複製為 ref.png 和 old.png。
2. Linux，Blender 4.3.2，Node 24.24，Python 安裝 numpy 2.3.5、scipy 1.17.0、Pillow 13.0.0、playwright 1.62.0，字型 Noto CJK。執行 npm ci 及 bash run.sh。以 INPUTS.sha256 核對輸入。測試使用 /tmp/chromium 和 SwiftShader。
3. 檢查 out/metrics27.json、surface27.json、trim27.json。SHA256SUMS 對應發布成品，Blender 儲存與跨機渲染可能有差異。
# 非官方粉絲創作聲明 ｜ Unofficial fan work

本目錄中的時崎狂三 3D 模型及其展示素材，為《約會大作戰》（Date A Live）的非官方粉絲創作，僅供非營利的個人學習、技術研究與同好交流。本專案不販售此模型，也不以此模型收費或營利。

原作、角色設計、名稱、商標及其他相關權利均歸各自權利人所有。本作品未獲官方授權、贊助或認可，與原作權利人無隸屬或合作關係。專案的程式碼授權不授予任何第三方角色或原作的使用權。請勿將本模型用於販售、付費內容、廣告或其他商業用途。

如權利人認為相關內容涉及其權益，請透過 [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) 提供相關檔案路徑及權利說明。我們會儘速查核，並視情況修改或移除。請勿在公開留言中提供個人證件或敏感資料。

## English

This unofficial fan-made 3D model of Kurumi Tokisaki from *Date A Live* and its accompanying previews are for noncommercial study, technical research and fan discussion. This project does not sell the model, charge for access or monetize it.

All rights in the original work, character designs, names and trademarks belong to their respective owners. This project is independent and has no official authorization, sponsorship or endorsement. The repository’s code license grants no rights to third-party characters or source material. Please do not use the model for sales, paid content, advertising or other commercial purposes.

Rights holders may contact the maintainers through [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) with the relevant file paths and a description of their concerns. We will review them promptly and modify or remove content as appropriate. Please keep sensitive information out of public posts.

