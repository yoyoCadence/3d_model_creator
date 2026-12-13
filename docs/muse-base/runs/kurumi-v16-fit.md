# v16｜連續體型控制與試衣網格

[實際滑桿比較](../../../art/muse/studies/kurumi-v16/Kurumi-v16-Fit.jpg) · [試衣網格](../../../art/muse/studies/kurumi-v16/Kurumi-v16-Cage.png) · [重建包](../../../art/muse/studies/kurumi-v16/Kurumi-v16-Rebuild.zip) · [輸入版本](kurumi-v15-body.md)

從 v15 四款 GLB 依 BUILD16.md 重建。允許同一角色改比例，尚未泛化到其他角色。服裝與模型使用相同空間函數生成肩寬、軀幹寬度、腰圍、小腿圍、袖口、裙襬的 morph targets。權重 -1 到 1，依 mesh 名稱表索引，避免修改眼皮。預覽器可存取 JSON、匯出保留 morph 預設的 GLB。已驗證 Chromium 載入、極值與原設定渲染、步行和揮手、匯出模型格式。

Lite 回匯 Blender 檔另加頸至腕、踝的 2485 點、2424 四邊形試衣網格。五個接合環，128 條邊界邊。衣裝展示沿用 v15 外層。重開 Blender 後將骨架七個控制值各設為 0.6，所有同名 shape keys 均跟隨。尚未用第二套衣服測試。

Walk 時長 1.16 秒，原地循環。鞋底檢查 49 個時間點，四版支撐腳最低點高度波動各低於 0.000004 模型單位，起迄高度相同。此項不測水平滑動。裙襬延遲只在 HTML 內由阻尼公式驅動 HemDrift。四版驗證器皆無警告及錯誤，保留 19 骨與三個原動作。Pocket 5.09 MB、Mini 7.62 MB、Lite 13.82 MB、HQ 45.77 MB。

下一步要檢查極端比例與手臂接觸、水平滑步、手機效能和不同匯入器的負權重。另用一套衣服驗證可重用性。未通過整體美術驗收。
