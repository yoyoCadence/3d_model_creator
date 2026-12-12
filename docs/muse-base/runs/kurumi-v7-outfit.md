# 狂三 v7　衣裝候選

以 [v6 頭部候選](kurumi-v6-head.md) 為基線。本輪重做胸衣、肩帶、袖管與袖口、腰結和分層裙，使用原 19 骨架。仍在精修，完整美術與手機實機均待驗收。

- [原圖、v6、v7 對照](../../../art/muse/studies/kurumi-v7/Kurumi-v7-Comparison.png)
- [揮手第 16 幀回讀](../../../art/muse/studies/kurumi-v7/outfit-wave.png)
- [離線重建原碼與輸入](../../../art/muse/studies/kurumi-v7/Kurumi-v7-Rebuild.zip) 內含 REBUILD.md、原始參考、基礎網格與生成腳本。先用 Blender 4.3.2 執行文件內命令，可獲得完整 .blend 和 GLB。
- [Khronos glTF 驗證](../../../art/muse/studies/kurumi-v7/validator.json) 回報零錯誤、零警告。674,065 三角面和 54 draw calls。研究用 GLB 雜湊為 `e6e1c3dfdbb94a39b32fdf37a50a231d93245585fe25296d12efe9dc467805cd`。
- [衣裝動作驗證](../../../art/muse/studies/kurumi-v7/cloth-motion.json) 在 Three.js 0.180.0 檢查 GLB。取樣左袖最大位移約 0.289 個模型單位。待機、揮手、眨眼可播放，閉眼與張開的形變數值通過。從 ZIP 解壓重建後，共同動作和衣裝測試輸出一致。Blender 的匯出檔位元組雜湊有差異。
- 先用舊包覆製作裁片，再獨立重建三層裙。第一版在正面露出舊貼圖領口、背面露出肩帶下的皮膚、腰帶穿入裙層，修法分別是重畫底色、改從外向內取肩面、把配件定位由掃描改到新裙曲面。袖管最後刪除被覆蓋的掃描層並平滑取樣半徑。細節與重現命令見 ZIP 內的說明。

揮手近景的上臂交界還有暗帶及袖口接縫。手指、襪口與靴子仍是舊掃描。側髮的髮束尖端與帽飾厚度也留待精修。照片只證明指定視角和取樣姿勢，未涵蓋所有動作。高精資產留作修模工作檔，造型確定後再做手機減面與實機測試。仍以通過的完整作品為後續製程規格來源。
