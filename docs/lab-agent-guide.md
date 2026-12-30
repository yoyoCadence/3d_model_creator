# 資產實驗室：接手做模型的指南

給任何一個要在這個 repo 加模型的 agent。做什麼、誰做，看 [lab-models.md](lab-models.md)；工具與 API 看 [lab/README.md](../lab/README.md)。這份講的是**怎麼做到同樣的品質**，以及怎麼合併才不會互相干擾。

要交給新 agent 的提示詞在最後一節，整段貼過去就能開工。

## 1. 環境

需要：能執行指令、Node.js 22.15 以上、能開無頭 Chromium、能推送到這個 repo。少一樣就先停下來告訴使用者缺什麼，不要改成「沒跑檢查就交」。

整個 repo 約 3.4 GB，做模型只需要約 0.3 GB，所以只取用得到的資料夾：

```bash
git clone --filter=blob:none --sparse https://github.com/yoyoCadence/3d_model_creator.git && cd 3d_model_creator && git sparse-checkout set lab docs tools/lab
```
```bash
mkdir -p /tmp/web && cd /tmp/web && npm i three@0.170.0 @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp
```
```bash
apt-get install -y fonts-noto-cjk
```

工具用 `require('playwright')` 找瀏覽器。環境沒有預裝時（這兩行我沒有在乾淨的機器上試過）：

```bash
cd /tmp/web && npm i playwright && npx playwright install --with-deps chromium
```
```bash
export NODE_PATH=/tmp/web/node_modules
```

動工前先用現成的模型確認環境沒問題。應該看到三個 IoU（0.966、0.951、0.998）、`audit clean`，以及 `accepted`：

```bash
node lab/tools/lab.mjs check windmill /tmp/check.png
```
```bash
node tools/lab/accept.mjs windmill
```

## 2. 先看懂標準在哪裡

開工前讀這幾件的 `model.js`、`check.mjs`、`asset.json`，並打開 `renders/hero.jpg`、`renders/close.jpg` 看圖：

| 看什麼 | 哪一件 |
|---|---|
| 尺寸、受力、零件、動作分檔的寫法；會自己跑的模擬 | [windmill](../lab/assets/windmill/) |
| 做錯順序會看到真的後果 | [pump](../lab/assets/pump/)、[psv](../lab/assets/psv/) |
| 生物：先算出物理答案，再套到骨架上 | [hummingbird](../lab/assets/hummingbird/) |
| 真的能玩 | [arcade](../lab/assets/arcade/)、[cube](../lab/assets/cube/) |
| 分工清單上寫的「可以先讀哪件」 | 同類題材的起點 |

這些模型好看又可信，靠的是同一個順序：**先算對，再畫圖，再建模，再用程式量，最後用眼睛挑毛病。**

## 3. 一件模型的流程

每一步的產物都放在 `lab/assets/<id>/`。

1. **查資料**：真實尺寸、零件數、運作順序。記下來源；只看到搜尋摘要就寫「只看過摘要」，查不到就寫「估計」。寫下讓人一眼認出它的三個特徵。
2. **尺寸與物理**（`size.js`、`<機構>.js`）：不含 three.js，Node 直接能跑。齒數、連桿位置、受力、時序先算對。累積狀態只有一個 `step()`，手動操作、動作、截圖、檢查都呼叫它。
3. **三視圖**（`sheet.js`）：呼叫同一批尺寸函式去畫。改到圖本身就好看、比例正確。
4. **粗形**：`check` 的三個 IoU 先到 0.85。
5. **主體 → 零件 → 細節 → 材質**：用灰模看形狀，對了才上材質。所有會動的東西由一個 `apply(state)` 擺位置，動作和控制鈕都改同一份狀態。
6. **先用 Node 量，再截圖**：`accept.mjs` 幾秒就知道有沒有壞數字、動作接不接得上。不要靠截圖找這種錯。
7. **寫 `check.mjs`**：量**完成的網格**，不要重算同一條公式。至少量：齒有沒有互咬、會動的零件在**整段路上**有沒有撞到東西、狀態數字是否合理。範例是 `windmill/check.mjs`，全部跑完幾秒。
8. **至少三輪檢討**：每輪從六個以上的角度截圖（含打開、剖開、動作中途），真的看，寫下毛病，修掉。截圖存成 `history/r1.jpg`、`r2.jpg`……
9. **`asset.json`**：構想、決策、每輪檢討、心得、可重複使用的做法、鏡頭。文字裡的數字要從程式量出來，不要憑印象寫。
10. **建置與頁面**：`lab.mjs build`、`page_check.mjs`，再用 `play_check.mjs` 在真的頁面上操作一遍。改了程式就要重新 build。

## 4. 品質標準

**程式能量的**：`node tools/lab/accept.mjs <id>` 要顯示 `accepted`，沒有任何 `FAIL`。`look` 是提醒，要嘛修掉，要嘛在 `asset.json` 的 `decisions` 或 `lessons` 說明理由。`accept.mjs` 與 README 的門檻不能為了通過而改。

**要用眼睛看的**，合併前逐項回答：

- 縮到卡片大小，還認得出是什麼嗎？
- 近看有沒有三層尺度：大形、中等的線腳與接縫、小的鉚釘與紋理？
- 零件之間看得出怎麼固定嗎？有沒有浮在空中或互相穿過？
- 木紋、布紋、磚縫的大小和方向，和真實尺寸對得上嗎？
- 不同材質並排時分得出來嗎？有沒有哪一塊反光太強或整塊死黑？
- 打開或剖開後，裡面的主角看得到嗎？
- 把自己的 `close.jpg` 和上表任兩件的並排看，哪裡比較差？寫下最差的三點，修完再合併。

**想做得更好**，把力氣放在這三處：機構由物理算出來而不是照時間表擺；使用者做錯順序時有真的後果；多一輪專門改近景。零件數和三角形數不是目標。

## 5. 最容易出的錯

這些都真的發生過，README 的「做過的人留下的經驗」有更多。

| 症狀 | 原因與做法 |
|---|---|
| 按過控制鈕之後，動作播不出來 | 值是 0 的控制仍會被呼叫，蓋掉動作的狀態。讓控制**疊加**在動作的狀態上（例：`max(動作要的, 控制給的)`） |
| 門關著、開著都沒事，中途撞到 | 檢查整段路，不要只看兩端 |
| 齒輪看起來咬得很準，量了互相切進去 | 齒側往尖端收，用程式逐齒量 |
| 活門、蓋子、繩子穿過推它的東西 | 角度從推它的東西算出來，不要另寫一條時間表 |
| 看不出因果 | 先讓觀眾看到後果（慢下來），隔一下再開始補救（轉過去） |
| 圓柱上的布紋變成一圈圈橫紋 | 車削的貼圖座標被拉長，重排 UV |
| 箍、環陷進多邊形的桶身 | 半徑要用角的位置算：`r / cos(π/n)` |
| 開啟太慢 | 慢速雜訊只畫一次重複用；圓角用在看得到的地方 |
| `K.merge` 出錯 | 它只攤平一層陣列；巢狀的先 `.flat(9)` |
| 法線貼圖沒作用 | `K.normals()` 回傳畫布，要再包一層 `K.texture()` |

## 6. 分支、PR、合併

一件模型一條分支、一個 PR。

1. 從最新的 `main` 開分支，名稱 `lab/<id>`。執行環境指定了分支名就用指定的。
2. 認領：照 [lab-models.md](lab-models.md) 先查有沒有人在做，再推一個只含 `asset.json` 的 commit。
3. 只能動這些：`lab/assets/<自己的 id>/`、`lab/catalog.json`（由 `build` 或 `index` 產生）、`docs/PROGRESS.md` 的「## 已完成」最上面加**一行**。其他檔案一律不改，包括 `lab/kit`、`lab/tools`、`lab/ui`、別人的資產、遊戲與角色檔案。共用工具有錯，就在自己的資料夾裡繞過去，並寫進 PR 說明。
4. 合併前先併入 `main`。兩邊同時加了模型，`catalog.json` 可能衝突；它是產生出來的檔案，重建即可：
   ```bash
   git fetch origin main && git merge origin/main
   ```
   ```bash
   git checkout --theirs lab/catalog.json && node lab/tools/lab.mjs index
   ```
   `docs/PROGRESS.md` 衝突時兩邊的行都留下，只刪掉衝突記號。然後 `git add` 並 commit。
5. 再跑一次 `accept.mjs`，推送，開 PR，用 merge commit 合併。不要 force push，不要刪別人的分支，也不要動別人的 PR。
6. 沒有合併權限就把 PR 留著，告訴使用者。
7. 每合併一件，從最新的 `main` 開新分支做下一件。

PR 說明寫：做了什麼、能操作什麼、量到的數字、跑過哪些檢查、哪些是估計。

線上的實驗室頁面由另一個 session 發布，做模型的人不用管，回報時說「線上頁還沒更新」。

## 7. 誠實

- 沒跑的檢查寫「沒跑」，失敗的附上訊息。
- 檢討圖是過程中真的截的，不要事後補。
- 不替自己打分數（`score`）。
- 不下載模型或圖片，不放真實品牌與受保護的角色。
- repo 是公開的：不要把使用者的姓名、信箱或任何金鑰寫進檔案、commit 或 PR。

## 8. 交給新 agent 的提示詞

````text
你要在 GitHub repo https://github.com/yoyoCadence/3d_model_creator 的「資產實驗室」繼續做 3D 模型。
全部用程式碼產生（three.js），機構要真的能動，品質要和現有的一樣好或更好。使用者用繁體中文，文件與回報都用繁體中文，程式碼註解用英文。

【先讀】依序讀完再動手：
1. docs/lab-agent-guide.md：環境安裝、流程、品質標準、合併規則。這份是你的主要依據。
2. docs/lab-models.md：分工清單與認領方式。你只做「待做：Duet」那張表。
3. lab/README.md：工具箱與硬性規則。
4. lab/assets/windmill/ 與清單上「可以先讀哪件」的程式與圖片，看懂標準在哪裡。
CLAUDE.md 開頭的 Muse／狂三與遊戲是別人的工作，不要碰。

【開工前】照指南第 1 節裝環境，用 windmill 跑一次 check 與 accept。跑不起來就停下來告訴我缺什麼，不要跳過檢查硬做。

【每一件的做法】
1. 照清單順序拿下一件，先確認沒有人在做，再推一個只含 asset.json 的 commit 當作登記。
2. 查真實尺寸與運作方式。先寫不含 three.js 的尺寸與物理檔，算對了再畫三視圖，再建模。
3. 寫 check.mjs 量完成的網格：齒輪咬合、整段動作有沒有互撞、數字合不合理。
4. 至少三輪檢討。每輪截六個以上的角度，真的看圖，寫下毛病並修掉，截圖存進 history/。
5. 合併前把自己的近景和 windmill、pump 或 hummingbird 並排比，寫下最差的三點，修完才算完成。
6. node tools/lab/accept.mjs <id> 必須顯示 accepted；build、page_check、play_check 都要跑過。不可以為了通過而降低門檻或改檢查程式。

【分支與合併】
- 一件一條分支（lab/<id>；環境有指定分支名就用指定的），從最新的 main 開。
- 只能動自己的 lab/assets/<id>/、lab/catalog.json，以及 docs/PROGRESS.md 最上面加一行。共用工具、別人的模型、遊戲與角色檔案都不要改。
- 完成後自己開 PR，並用 merge commit 合併到 main，不用問我。衝突照指南第 6 節處理。不要 force push，不要動別人的分支或 PR。
- 合併後從最新的 main 開新分支，接著做下一件，直到我喊停或額度用完。額度快用完時，把半成品推到自己的分支，並在 PR 或回報中寫清楚做到哪裡。

【誠實】沒跑的檢查要說沒跑；估計的尺寸寫「估計」；不要替自己打分數；不用真實品牌；不要把我的個人資料或金鑰寫進 repo。

【每件完成後回報】PR 連結、能操作什麼、檢查結果、哪些是估計、已知缺點。各一兩句就好。

先回報你讀到的重點、環境測試結果，以及你要做的第一件，然後直接開始，不用等我確認。
````
