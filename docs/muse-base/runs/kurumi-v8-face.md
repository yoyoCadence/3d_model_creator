# 狂三 v8｜臉部修整紀錄（已退件）

使用者回饋臉部與參考差距太大。原臉部自審通過的判定已撤回。現行候選見 [v9 紀錄](kurumi-v9-reference-fit.md)。

以 [v7 衣裝候選](kurumi-v7-outfit.md) 為基線。本輪保留 v7 衣裝與原 19 骨架，調整實體臉部、髮束與表情。

- [原圖、v7、v8 同尺度對照](../../../art/muse/studies/kurumi-v8/Kurumi-v8-Face-Comparison.png)
- [右斜面 GLB 回讀](../../../art/muse/studies/kurumi-v8/face-right.png)
- [半眨眼 GLB 回讀](../../../art/muse/studies/kurumi-v8/half-blink.png)
- [離線重建原碼、輸入與操作](../../../art/muse/studies/kurumi-v8/Kurumi-v8-Rebuild.zip)

## 候選選擇

用同一套相機與光源檢查正面、左右斜面、近側面與眨眼。v8 的側面輪廓與上眼皮形成可讀的深度，嘴角連續、瞳色辨識清楚。試過獨立唇線和只靠唇形，前者有斷筆，後者有類似白線的亮面。最終用小幅曲面起伏和連續的頂點色收束嘴角。側髮縮小遮擋並埋入髮根。最後比較更硬的虹膜和眉形，保留較接近參考的柔和表情。

原本眼皮和睫毛從開到關直接插值，半途穿進眼球。新增半閉的目標形變，並用不同的睫毛角度控制半閉與全閉。回讀合眼、半閉及側面，確認指定取樣幀的眼線仍可見。這項技術通過留作歷史紀錄。相似度已退件。近側面的帽飾及少數髮束仍有風格差異。手、靴和袖口的細修屬 v7 衣裝待辦。

## 重建與技術結果

Blender 4.3.2 乾淨解壓後可重建完整 GLB 與可編輯檔。重建的 Three.js 動作與衣裝取樣輸出一致。輸出的 GLB 位元組雜湊不同。正式檔 SHA-256 為 `5dbec76c9be1c6a066c03d51acf0477520c64a64fbf338990f866501ead7a624`。

- [Khronos glTF 驗證](../../../art/muse/studies/kurumi-v8/validator.json) 回報零錯誤及零警告。719,309 三角面、56 draw calls，GLB 約 26 MiB。
- [Three.js 驗證](../../../art/muse/studies/kurumi-v8/three.json) 以 0.180.0 讀入完整骨架，驗證待機、揮手、眨眼與半閉雙眼。另在 31 個時間點確認混合權重均在 0–1 之間。v7 衣裝動作基線可回歸。
- 已用高精版檢查近景效果。手機 Muse 仍需減面與實機驗收。尚未用其他圖片驗證製程的泛化性。
