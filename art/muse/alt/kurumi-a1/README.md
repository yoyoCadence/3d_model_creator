# 狂三 A1：多視圖生成＋三視圖投影

不是 GPT agent 的 v 系列。這是審查用的替代製程樣本，說明見 [製程審查](../../../../docs/muse-base/audit/kurumi-method-review.md)。非官方、非營利粉絲創作，聲明見 [NOTICE.md](NOTICE.md)。

![同一張三視圖、同一套量測](Kurumi-A1-Compare.jpg)

## 檔案

| 檔案 | 內容 |
|---|---|
| `Kurumi-A1-MV-150k.glb` | 150,000 三角形，頂點色（未套 sRGB 轉換，請用無光照、關閉色彩管理的材質觀看），3.0 MB。沒有骨架、UV 和動作 |
| `Kurumi-A1-Compare.jpg` | 參考圖、v30、A1，以 v30 的 `register()` 對齊到 652 px |
| `Kurumi-A1-Angles.jpg` | 45°、−45°、135° 這三個參考圖沒有的角度 |
| `Kurumi-A1-Close.jpg` | 臉部近景 |
| `Consistency.png`、`consistency.json` | 參考圖正面與鏡射背面的剪影差（紅＝只在正面，藍＝只在背面） |
| `metrics-a1.json` | v30、A1、兩種留一驗證的全部分數與耗時 |

完整 71.7 萬三角形版本約 19 MB，沒有入庫，重跑即可取得。比較圖使用完整版，150k 版的分數也列在 `metrics-a1.json`。

## 重建

全部在 4 核 CPU、15 GB RAM 上執行，不需要 GPU 或任何帳號 token，約 8 分鐘。

```bash
git clone --depth 1 https://github.com/Tencent/Hunyuan3D-2 /tmp/hy3d
python3 -m venv .venv
.venv/bin/pip install torch torchvision einops omegaconf "transformers<5" huggingface_hub diffusers accelerate \
  trimesh scipy scikit-image pillow fast-simplification pymeshlab opencv-python-headless
mkdir -p /tmp/web && (cd /tmp/web && npm init -y >/dev/null && npm i three@0.180.0 esbuild@0.25.5)
HY3D_DIR=/tmp/hy3d WEB_DIR=/tmp/web NODE_PATH=/opt/node-tools/node_modules bash tools/muse/alt/run.sh
```

`NODE_PATH` 指向已安裝 Playwright 的位置，`shoot.cjs` 會用到。第一次執行會從 Hugging Face 下載約 5.3 GB 權重（`tencent/Hunyuan3D-2mv` 的 `hunyuan3d-dit-v2-mv-turbo`，以及 `tencent/Hunyuan3D-2` 的 turbo VAE）。輸出在 `/tmp/kurumi-a1`。

v30 的對照圖用它自己的光影模組渲染：先從 `kurumi-v30/Kurumi-v30-Rebuild.zip` 取出 `src/portrait.js`，和同目錄的 `luster.js`、`field.js` 一起用 esbuild 打包，再交給 `shoot.cjs`。產生看板：

```bash
.venv/bin/python tools/muse/alt/boards.py art/muse/studies/kurumi-v5/turnaround.png <v30 渲染目錄> <A1 渲染目錄> <輸出目錄> "AI 多視圖＋投影"
```

## 授權

形狀模型是 Tencent Hunyuan3D-2mv，適用 Tencent Hunyuan Community License。該授權不適用於歐盟、英國和南韓。角色權利屬原權利人，本樣本只供非營利研究。
