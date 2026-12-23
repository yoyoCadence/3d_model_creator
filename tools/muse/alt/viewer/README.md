# 狂三模型對照頁

已發布（私人）：https://claude.ai/artifact/Ttq5V8cVJDyeY59jqCNHPh ，更新時用同一個 artifact（slug `d9ca2a87-e007-4860-bbd3-500a1fa312dc`），不要另開新的。

一頁看原圖、舊版 v30、新版 A81：拖分割線、疊影或閃爍比較，可轉視角、放大部位、播動作、看線框、逐一隱藏部位。三者共用同一個正投影鏡頭，尺寸以身高為單位，所以疊起來的差距就是真的差距。

```bash
PACK_DIR=/tmp/web node tools/muse/alt/viewer/build.mjs <輸出夾> [新版.glb 舊版.glb]
```

輸出夾裡的檔案以相同路徑上傳。模型只壓縮，三角形一個不少。`viewer.js`、`outline.js` 從 `site/js/` 複製，頁面只用其中的彈簧骨與解碼。

換新版本時要改三處：`build.mjs` 的預設檔案、`app.js` 的 `NAMES`／`PARTS`（部位的網格名稱）／`SCORES`（分數由 run.sh 第 78、79 步量出），以及 `index.html` 的文字。
