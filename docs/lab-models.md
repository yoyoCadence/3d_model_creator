# 資產實驗室：模型清單與分工

做法與規則在 [lab-agent-guide.md](lab-agent-guide.md)。這份只管「做什麼、誰做」。

- 待做 42 件：Duet 26 件，Claude 16 件。使用者要改分工，把整列搬到另一張表即可。
- 已完成 46 件（2026-12-30），列在最後。最新的以 [lab/catalog.json](../lab/catalog.json) 為準。
- **工程儀控**（閥、儀表、泵）由另一個 Claude session 負責，不在這份清單裡。

## 怎麼認領，才不會兩個人做同一件

2026-12-24 有兩個 agent 同時做了音樂盒，所以：

1. 只從自己那張表拿。
2. `main` 上已經有 `lab/assets/<資料夾名稱>/`，就是做完了；別的遠端分支上有，就是有人在做。用這行檢查：
   ```bash
   git fetch -q origin && for b in $(git for-each-ref --format='%(refname)' refs/remotes/origin); do git ls-tree -d --name-only "$b" lab/assets/; done | sort -u
   ```
3. 動工前先推一個只含 `lab/assets/<資料夾名稱>/asset.json` 的 commit，裡面寫好 `name`、`category`、`order`。這就是登記。
4. **做完不用改這份清單**，資料夾出現就算完成。這樣兩邊合併時不會撞在同一行。

`order` 已經替每件排好，照表填，不要自己取號。「要做到什麼」是方向；真實尺寸和數字要自己查，查不到就寫「估計」。

## 待做：Duet

### 入門：零件少、機構單純。先做一件熟悉流程

| 資料夾名稱 | 模型 | 分類 | order | 要做到什麼 | 可以先讀哪件 |
|---|---|---|---|---|---|
| `metronome` | 機械節拍器 | 生活器物 | 50 | 擺錘往上移就變慢：拍速用複擺公式算，刻度的位置也由它決定。發條、擒縱叉、滴答聲 | watch |
| `mokapot` | 摩卡壺 | 生活器物 | 51 | 剖開看蒸汽把水往上推過咖啡粉。水溫、壓力、剩水量由一支 `physics.js` 算，火太大會噴 | psv、pump |
| `umbrella` | 自動傘 | 生活器物 | 52 | 按一下，八組傘骨連桿同時撐開，傘布跟著張緊；收起來不能穿模 | windmill（帆布）、junk |
| `gyroscope` | 陀螺儀 | 玩具與電玩 | 53 | 進動快慢由轉速、重量、力臂算出；越轉越慢，開始點頭，最後倒下 | marble |
| `abacus` | 算盤 | 機械 | 54 | 能自己撥珠，也會示範加減乘。滿五、滿十怎麼進位要看得懂 | calc |
| `fan` | 古董電扇 | 生活器物 | 55 | 三段轉速、搖頭齒輪箱可以打開看；網罩一根一根做 | fresnel、gramophone |
| `praxinoscope` | 鏡面動畫轉盤 | 玩具與電玩 | 56 | 十二格自己畫的動畫，轉夠快才會動起來；鏡子裡的像要照反射位置算 | tlr（光路）、gramophone |
| `flytrap` | 捕蠅草 | 生物 | 57 | 短時間內碰到感覺毛兩次才闔上；葉片由外翻變內凹 | beetle、betta |

### 中等：有一個要先算對的機構

| 資料夾名稱 | 模型 | 分類 | order | 要做到什麼 | 可以先讀哪件 |
|---|---|---|---|---|---|
| `escalator` | 手扶梯 | 建築與載具 | 58 | 踏階在頭尾攤平、在底下折返，剖開看得到整圈；扶手帶和踏階同速 | steam、marble |
| `canallock` | 運河船閘 | 建築與載具 | 59 | 兩邊水位沒有平，閘門就推不開；船跟著水位升降，順序做錯會看到後果 | lt、pump、junk |
| `chariot` | 指南車 | 機械 | 60 | 差動齒輪讓木人永遠指同一方向。走任意彎路後量它偏了幾度 | orrery、sutower |
| `trumpet` | 小號 | 生活器物 | 61 | 三支活塞改變空氣走的路，管長由音高算出；按對組合就吹出那個音 | piano、violin |
| `stirling` | 史特靈熱氣機 | 機械 | 62 | 熱端與冷端的溫差決定轉速，壓力與體積的圖即時畫出來 | steam |
| `bicycle` | 公路單車 | 建築與載具 | 63 | 鏈條一節一節咬合，變速時真的換到另一片齒盤，速比跟著變 | steam、mouse |
| `clawmachine` | 夾娃娃機 | 玩具與電玩 | 64 | 真的能玩：爪子的夾力、娃娃的重量與形狀決定夾不夾得起來 | gacha、arcade |
| `trebuchet` | 配重投石機 | 機械 | 65 | 配重落下、甩索放手的角度用運動方程解；改配重，射程跟著變 | marble、windmill |
| `nautilus` | 鸚鵡螺 | 生物 | 66 | 殼是對數螺線，剖開看得到一格格氣室；噴水倒著游 | octopus |
| `seahorse` | 海馬 | 生物 | 67 | 一圈圈骨板疊成身體，尾巴會捲住海草，背鰭用很快的波浪推進 | betta、octopus |
| `radio` | 真空管收音機 | 生活器物 | 68 | 轉旋鈕帶動可變電容，指針移到對的位置才收得到台；背後打開看燈管 | tlr、piano |
| `spinningwheel` | 紡車 | 生活器物 | 69 | 踩踏板，輪子帶動錠翼，纖維真的被加捻成線再捲上去 | sewing |

### 挑戰：零件多，或要即時模擬

| 資料夾名稱 | 模型 | 分類 | order | 要做到什麼 | 可以先讀哪件 |
|---|---|---|---|---|---|
| `pinball` | 彈珠台 | 玩具與電玩 | 70 | 真的能玩：擋板、彈射器、計分；球的碰撞用固定步長算 | arcade、marble |
| `cuckoo` | 咕咕鐘 | 機械 | 71 | 打點輪數到幾就叫幾聲，兩支風箱一高一低，小鳥跟著點頭 | watch、musicbox、sutower |
| `rotorhead` | 直升機旋翼頭 | 機械 | 72 | 斜盤一推，每片槳葉在一圈裡輪流改變角度；拉動操縱桿看升力往哪邊偏 | fresnel、windmill |
| `towercrane` | 塔式起重機 | 建築與載具 | 73 | 吊得越遠能吊的越輕，超過就擋下來；塔身會自己加高一節 | ferris |
| `heart` | 人的心臟 | 生物 | 74 | 四個瓣膜由兩側壓力差推開關上，不是照時間表；剖開看血往哪裡流 | octopus（距離場）、psv（力平衡） |
| `trex` | 暴龍骨架 | 生物 | 75 | 骨頭一根根做，會走、會低頭；重心要一直落在腳上 | octopus、robot |

## 待做：Claude（分支 `claude/nifty-hopper-azdhcj` 的 session）

| 資料夾名稱 | 模型 | 分類 | order | 要做到什麼 | 可以先讀哪件 |
|---|---|---|---|---|---|
| `tidepredictor` | 潮汐預測機 | 機械 | 76 | 十幾個潮汐成分用滑輪加起來，畫出一整年的潮位 | orrery、calc |
| `differenceengine` | 差分機 | 機械 | 77 | 只靠加法算多項式的表，進位由機構自己傳 | calc |
| `jacquard` | 提花織布機 | 機械 | 78 | 打孔卡決定哪幾根經線抬起，布上的圖案一排排長出來 | sewing、musicbox |
| `projector` | 電影放映機 | 機械 | 79 | 間歇輪一格一格拉片，快門擋住移動的瞬間，牆上放一段自己畫的動畫 | tlr、fresnel |
| `radialengine` | 星型引擎 | 機械 | 80 | 九個汽缸共用一根主連桿，點火順序與凸輪環要對 | steam |
| `seismograph` | 地震儀 | 機械 | 81 | 擺的阻尼與週期算過，搖桌子就畫出那段波形 | watch、gramophone |
| `safe` | 轉盤密碼保險箱 | 生活器物 | 82 | 三片輪盤的缺口對齊才開得了，真的要轉對號碼 | cube、watch |
| `accordion` | 手風琴 | 生活器物 | 83 | 風箱推拉、簧片發聲，鍵盤能彈 | piano |
| `dougong` | 斗拱 | 建築與載具 | 84 | 上百個木件不用釘子互相扣住，能一件件組起來 | temple、bricks |
| `elevator` | 電梯與安全鉗 | 建築與載具 | 85 | 剪斷鋼索，限速器觸發，安全鉗夾住軌道 | psv、ferris |
| `marsrover` | 六輪探測車 | 建築與載具 | 86 | 搖臂懸吊爬過石頭，六個輪子一直著地 | lander、robot |
| `spacetelescope` | 摺疊太空望遠鏡 | 建築與載具 | 87 | 遮陽罩與分塊鏡面照順序展開，每一步都不互撞 | lander、fresnel |
| `biplane` | 雙翼機 | 建築與載具 | 88 | 操縱桿經鋼索帶動舵面，木肋與蒙布可以拆開看 | junk、windmill |
| `karakuri` | 奉茶人偶 | 玩具與電玩 | 89 | 放上茶杯就往前走，拿起來就停，再放回去就轉身 | robot、watch |
| `dragonfly` | 蜻蜓 | 生物 | 90 | 四片翅膀的角度由升力等於體重求出，前後翅可以錯開 | hummingbird |
| `chameleon` | 變色龍 | 生物 | 91 | 舌頭像彈弓射出去，兩眼各看各的，腳夾住樹枝 | octopus、hummingbird |

## 已完成

**機械（6）**：留聲機 [`gramophone`](../lab/assets/gramophone/)、打字機 [`typewriter`](../lab/assets/typewriter/)、太陽系儀 [`orrery`](../lab/assets/orrery/)、菲涅耳燈塔透鏡 [`fresnel`](../lab/assets/fresnel/)、雲鶴懷錶 [`watch`](../lab/assets/watch/)、手搖計算機 [`calc`](../lab/assets/calc/)

**生活器物（9）**：小提琴 [`violin`](../lab/assets/violin/)、高筒球鞋 [`sneaker`](../lab/assets/sneaker/)、經典漢堡 [`burger`](../lab/assets/burger/)、寶石王冠 [`crown`](../lab/assets/crown/)、拉扣皮沙發 [`sofa`](../lab/assets/sofa/)、手搖縫紉機 [`sewing`](../lab/assets/sewing/)、雙曲音樂盒 [`musicbox`](../lab/assets/musicbox/)、雙眼相機 [`tlr`](../lab/assets/tlr/)、平台鋼琴 [`piano`](../lab/assets/piano/)

**生物（5）**：獨角仙 [`beetle`](../lab/assets/beetle/)、黑松盆栽 [`bonsai`](../lab/assets/bonsai/)、章魚 [`octopus`](../lab/assets/octopus/)、鬥魚 [`betta`](../lab/assets/betta/)、蜂鳥 [`hummingbird`](../lab/assets/hummingbird/)

**建築與載具（7）**：戎克船 [`junk`](../lab/assets/junk/)、燕尾脊廟門 [`temple`](../lab/assets/temple/)、1C1 水櫃蒸汽機車 [`steam`](../lab/assets/steam/)、登月艇 [`lander`](../lab/assets/lander/)、摩天輪 [`ferris`](../lab/assets/ferris/)、荷蘭風車 [`windmill`](../lab/assets/windmill/)、水運儀象台 [`sutower`](../lab/assets/sutower/)

**玩具與電玩（8）**：積木燈塔 [`bricks`](../lab/assets/bricks/)、扭蛋機 [`gacha`](../lab/assets/gacha/)、電競滑鼠 [`mouse`](../lab/assets/mouse/)、魔術方塊 [`cube`](../lab/assets/cube/)、月夜水亭音樂盒 [`pavilion`](../lab/assets/pavilion/)、發條鐵皮機器人 [`robot`](../lab/assets/robot/)、滾珠軌道 [`marble`](../lab/assets/marble/)、街機 [`arcade`](../lab/assets/arcade/)

**工程儀控（11）**：液位計 [`lt`](../lab/assets/lt/)、科氏力質量流量計 [`cmf`](../lab/assets/cmf/)、彈簧式安全閥 [`psv`](../lab/assets/psv/)、離心泵 [`pump`](../lab/assets/pump/)、差壓／壓力傳送器 [`pt`](../lab/assets/pt/)、溫度傳送器 [`tt`](../lab/assets/tt/)、測溫井 [`tw`](../lab/assets/tw/)、氣動控制閥 [`cv`](../lab/assets/cv/)、氣動開關閥 [`xv`](../lab/assets/xv/)、孔板流量計組 [`fe`](../lab/assets/fe/)、超音波流量計 [`ft`](../lab/assets/ft/)
