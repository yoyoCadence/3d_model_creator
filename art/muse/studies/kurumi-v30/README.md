# 時崎狂三 v30

![三視圖對照](Kurumi-v30-Compare.jpg)

![外緣](Kurumi-v30-Edges.jpg)

## v30 三視圖校準候選

前幾輪交付偏重局部造型、材質及匯出驗證。即使通過翻面、動作與檔案檢查，馬尾仍可能比參考圖偏長或偏寬。這輪從 v29 回到專案 v5 的 turnaround.png，在固定尺度和光影下直接檢查三個方向。Compare 看參考圖、舊版、新版。Edges 看輪廓。Close 看臉部近照，Full 看全身，Head 保留歷代對照。

- 將短馬尾收窄並抬高髮尾，調整長馬尾的中段弧度、末端位置及前後深度。
- 改變後腦分線，收攏頰側髮束，增加 11 條漸細碎髮，保留 v29 的柔光，重算瀏海投影。頭飾採用參考圖的暗紅交叉線。沿用既有玫瑰造型，與原圖仍有差異。
- 未調整五官、身形或衣服。現有臉部輪廓、眼神、袖口和裙面材質仍需另外檢查。後腦上緣及髮束穿插仍須人工檢視。

## 量測方法

三個方向都以頭頂到鞋底高度 652 像素為準，在 424 × 668 畫布上依靴筒範圍水平置中。正交鏡頭取 0°、180°、90°。將 RGB 平均小於 157 的像素作為深色區域，取第 24 至 306 列的最左和最右位置，計算與參考圖的平均絕對差。上半部包含髮絲、肩膀與部分衣袖。敏感度測試採用 135、145、157、170、180 五個門檻，三個方向均下降。sensitivity30.json 的兩個值依序為 v29、v30。

| 外緣平均誤差 | v29 | v30 |
|---|---:|---:|
| 正面 | 12.323 px | 4.456 px |
| 背面 | 10.304 px | 6.671 px |
| 側面 | 10.189 px | 6.866 px |

參考圖同時用於調整和評量。原圖視角、姿態、顏色及抗鋸齒都會影響數字，輪廓誤差無法衡量角色整體還原率。下一輪先鎖定同造型的正臉特寫，固定瞳距與眼線高度，比對眼角、下巴、髮際和臉頰。以斜側面回讀圖檢查是否破壞立體感，再決定是否保留修改。未經使用者確認不升格為母模。

## 驗證

| 模型 | 三角形 | GLB 位元組 |
|---|---:|---:|
| Pocket | 154,717 | 6,908,016 |
| Mini | 226,170 | 9,879,080 |
| Lite | 404,824 | 16,950,504 |
| HQ | 1,146,808 | 47,088,788 |

Pocket 新增 1,232 個三角形。四檔全身各 40 次繪製，保留骨架和既有動作。四檔及 Studio 測試匯出 GLB 零錯誤、零警告。原有髮型三角形無翻面。另檢查嘴型、花邊、Blender Lite 控制、Studio 設定和窄螢幕排版。遊戲及真機效能未驗證。

## 取用與重建

本目錄提供 Pocket、兩個光影模組、對照圖與重建包。完整四檔、Fit.blend、離線 Studio、各鏡頭與測試紀錄在 Kurumi-v30-Muse.zip。延用原有遊戲入口及存檔，請另行測試。授權範圍見下方聲明。

1. 解開 Rebuild。將 v29 Muse 包中的四個 GLB 、Fit.blend、luster.js 和 field.js 放入 orig/，沿用原檔名。把 repo 的 art/muse/studies/kurumi-v5/turnaround.png 及 Kurumi-Reference-Comparison.png 分別複製為 ref.png 和 old.png。
2. Linux，Blender 4.3.2，Node 24.24，Python 安裝 numpy 2.3.5、scipy 1.17.0、Pillow 13.0.0、playwright 1.62.0，字型 Noto CJK。執行 npm ci 及 bash run.sh。以 INPUTS.sha256 核對輸入。測試使用 /tmp/chromium 和 SwiftShader。
3. 檢查 out/metrics30.json、surface30.json、trim30.json、hair30.json、contours30.json 和 sensitivity30.json。SHA256SUMS 對應發布成品，Blender 儲存與跨機渲染可能有差異。
# 非官方粉絲創作聲明 ｜ Unofficial fan work

本目錄中的時崎狂三 3D 模型及其展示素材，為《約會大作戰》（Date A Live）的非官方粉絲創作，僅供非營利的個人學習、技術研究與同好交流。本專案不販售此模型，也不以此模型收費或營利。

原作、角色設計、名稱、商標及其他相關權利均歸各自權利人所有。本作品未獲官方授權、贊助或認可，與原作權利人無隸屬或合作關係。專案的程式碼授權不授予任何第三方角色或原作的使用權。請勿將本模型用於販售、付費內容、廣告或其他商業用途。

如權利人認為相關內容涉及其權益，請透過 [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) 提供相關檔案路徑及權利說明。我們會儘速查核，並視情況修改或移除。請勿在公開留言中提供個人證件或敏感資料。

## English

This unofficial fan-made 3D model of Kurumi Tokisaki from *Date A Live* and its accompanying previews are for noncommercial study, technical research and fan discussion. This project does not sell the model, charge for access or monetize it.

All rights in the original work, character designs, names and trademarks belong to their respective owners. This project is independent and has no official authorization, sponsorship or endorsement. The repository’s code license grants no rights to third-party characters or source material. Please do not use the model for sales, paid content, advertising or other commercial purposes.

Rights holders may contact the maintainers through [GitHub Issues](https://github.com/yoyoCadence/3d_model_creator/issues) with the relevant file paths and a description of their concerns. We will review them promptly and modify or remove content as appropriate. Please keep sensitive information out of public posts.

