# Muse 夥伴作品集

## 茶杯夥伴 v2

以原創三視圖搭配 TripoSR，在 Blender 修整後重新烘焙臉部與服裝材質。角色與茶杯是兩個獨立資產。角色 GLB 可用 Three.js GLTFLoader 載入，驗證過待機、揮手、眨眼與嘴角微笑形變。

- [茶杯夥伴 GLB](../assets/models/muse/tea-companion.glb)
- [茶杯道具 GLB](../assets/models/muse/tea-companion-cup.glb)
- [回讀渲染預覽](../assets/renders/muse/tea-companion.png)

## 時崎狂三 v5 研究起點

[當前任務與 v5 檔案](muse-base/README.md)。v5 仍未通過，以下 v4 保留歷史對照。

## 時崎狂三 v4

以《約會大作戰》的時崎狂三為題的同人造型研究。依三視圖的相對尺度調整臉部輪廓、眼型、瀏海走向與帽沿。頭骨、五官、眼皮、髮束與時鐘刻度是網格，頭部使用材質與頂點色。身體服裝保留內嵌色彩貼圖。

- [研究版 GLB](../assets/models/muse/kurumi-study.glb)
- [同尺度正面與近側面對照](../assets/renders/muse/kurumi-reference-comparison.png)

### 驗收

Khronos glTF Validator 回報零錯誤及零警告。Three.js 驗證 19 骨架與 Idle、Wave、Blink。純側面與 45° 已從匯出的 GLB 回讀檢查。側面參考圖帶有少量轉角，對照圖的 GLB 側面也保留少量轉角。

相似度仍未達參考圖。眼周表情、瀏海與鬢髮的銜接、側面帽飾的布褶仍有可見差距。GLB 約 22 萬三角面，手機 Muse 效能與照明留待實機驗證。

## 時崎狂三遊戲版（A78）

「餘燼遺跡」裡的狂三從[替代製程 A78 的遊戲版](../art/muse/alt/kurumi-a78/README.md)來，換上遊戲自己的動作（待機、走、跑、跳、受擊、揮手、三段射擊）：
[玩家版 GLB](../assets/models/muse/kurumi-game.glb)（120,601 面、7.4 MB、71 根彈簧骨）；對手版（26,255 面）由打包工具從同一份減面。
製程見 `blender/muse_alt.py` 與 [進度第 92 項](PROGRESS.md)。更早的版本（v13–v30）用 `blender/muse_game.py` 從 Pocket GLB 製作。
這是《約會大作戰》時崎狂三的非官方粉絲創作，僅供非營利的個人學習與技術研究，見 [A78 聲明](../art/muse/alt/kurumi-a78/NOTICE.md)。

## 共同匯入方式

把完整 `gltf.scene` 掛到 Three.js 角色容器，再對整個場景建立 AnimationMixer。GLB 內嵌材質。用現有場景容器調整方向與縮放，從 `gltf.animations` 讀取實際 clip 名稱。
