# tools/muse/alt：替代製程工具

用於 [狂三製程審查](../../../docs/muse-base/audit/kurumi-method-review.md)。所有程式都只讀取 `art/muse/studies/`，不改 GPT agent 的檔案。

| 檔案 | 作用 |
|---|---|
| `run.sh` | 一鍵流程：切圖 → 生形 → 投影 → 渲染 → 評分 |
| `mv_inputs.py` | 從三視圖切出 `front`／`left`／`back` RGBA。用背景差分，只補小洞，保留髮與手臂之間的空隙 |
| `hy_mv_local.py` | Hunyuan3D-2mv turbo，CPU。`diffuse` 和 `decode` 分兩個行程跑，避免 15 GB RAM 不足 |
| `project.py` | 用剪影 IoU 搜尋上軸、朝向與鏡射，再以 z-buffer 判斷可見性，把三視圖投影成頂點色。`PROJ_POWER`、`PROJ_GRAZE`、`PROJ_ERODE` 控制視角權重 |
| `to_glb.py` | 轉成 v30 座標系（腳底 y=0、身高 1、面向 +Z），可選減面 |
| `plain.js`、`shoot.cjs` | 用和 v30 `portrait.js` 相同的正交鏡頭截圖（640×720） |
| `evaluate.py` | 原封不動複製 v30 `audit.py` 的 `register`／`ext`／`mask`，另加全身 IoU、CIELAB 色差、SSIM |
| `boards.py` | 三張比較圖 |
| `consistency.py` | 參考圖正面與鏡射背面的剪影一致性 |

評分要點：v30 的 `outerMAE_upper` 與 `darkIoU_upper` 用這套工具重算後，和它公布的 `contours30.json` 完全相同，所以兩邊的數字可以直接比較。
