# 進度 / 交接（PROGRESS）

> 每個段落完成 → 更新本檔 → 開 PR → merge。接手者從「下一步」開始。

## 已完成
- [x] 段落 1：專案骨架、角色設定（`config/characters.json`、`docs/character_design.md`）
- [x] 段落 1：**Blender 程序化角色 v1**（兩隻皆完成）
  - Skin modifier 身體 + 原件組裝的盔甲/武器 → 單一 mesh、單一材質
  - 19 骨骼 armature、身體自動權重、配件剛性權重；動畫 `Idle` + `Attack`/`Cast`
  - Smart UV + Cycles 烘焙：BaseColor（含 AO）、ORM、Emissive，GLB 匯出
  - anvil：21,352 tris；verdant：23,932 tris（1024 貼圖）
- [x] 共用 three.js viewer（`site/js/viewer.js`）+ headless 截圖工具（`tools/render/shoot.mjs`）

- [x] 段落 2：研究文件 `docs/research.md`（參考遊戲質感、競技場、打光、建模管線，附來源）
- [x] 段落 2：競技場 `blender/build_arena.py` → `assets/arena/arena.glb`（14.6k tris、10 材質 = 10 draw calls）
  - `site/scene.html` + viewer scene mode：黃昏 / 夜間火盆（4 盞點光源）/ studio；截圖在 `assets/renders/arena/`
- [x] 段落 2：免費 AI 概念圖（本機 CPU）— LCM-Dreamshaper-v7（MIT），每張 ~40 秒
  - 採用：`anvil_lcm_s12.png`、`verdant_lcm_s13.png`（提示詞在 `config/characters.json` 的 `sd_prompt`）
  - 注意：Dreamshaper 對女性角色容易生成暴露服裝，提示詞需寫明 `fully clothed`、`long sleeve tunic`
- [x] 段落 2：TripoSR（MIT，本機 CPU）兩隻完成：anvil 84,492 tris / verdant 67,948 tris，各 25–50 秒
  - torchmcubes 用 PyMCubes shim 取代；輸出需旋轉 180° 才面向 glTF +Z（已寫進腳本）

- [x] 段落 3：Hunyuan3D-2mini 本機 CPU 兩隻完成（raw 29 萬/26 萬面 → 4 萬面，各 ~130 秒，吃 ~12 GB RAM）
  - CPU 版無貼圖 → 我們從概念圖正面投影頂點色（頁面有標註）
  - 需 `apt-get install libopengl0`（pymeshlab 讀 PLY 需要）
- [x] 段落 3：AI 後處理 `blender/postprocess_ai.py`（Hunyuan / TripoSR 各兩隻）：2 萬面、2048 高模→低模烘焙、模板 19 骨、Idle
  - 陷阱：要 `customdata_custom_splitnormals_clear` + `validate()` + `normals_make_consistent`，否則光照出現三角碎斑
- [x] 段落 3：顏色修正 — AI 頂點色是 sRGB，glTF COLOR_0 是線性 → `srgb_u8_to_linear_u8`；
  trimesh 匯出無材質 → three.js 預設為金屬 → `add_default_material`
- [x] 段落 3：Blender 角色貼圖升級到 2048；`render_all.py` 統一截圖（每模型 5 張）；`assets/renders/comparison_studio.png`
- [x] 段落 3：HTML 比較頁 `site/index.html`（競技場打光台、總覽表、工具卡、3D 檢查台、未測試清單）
- 使用者拒絕提供 HF token → TRELLIS.2 / Hunyuan3D-2.1 / SF3D / FLUX 標為未測試

- [x] 段落 4：Shap-E（OpenAI，MIT，文生 3D）兩隻完成：88k / 102k tris，CPU 19 / 11 分鐘；品質最差（只剩輪廓）
  - 權重快取在 `tools/free_ai/shap_e_model_cache/`（~4 GB，已 gitignore — 不要 commit，會讓 push 失敗）

- [x] 段落 5：HTML 比較頁已發布 → https://claude.ai/artifact/6mBLUeDnbfMsJm5KmeanMH（私人，需由擁有者分享）
  - Artifact 不提供 .glb → 模型以 base64 文字 `<name>.glb.b64.txt` 發布，`viewer.js` 的 `loadGLTF()` 先試 .b64.txt 再退回 .glb
  - 重新發布：`python3 -c "..."` 產生 *.b64.txt（見 CLAUDE.md），用同一個 artifact URL 更新

- [x] 段落 6：Blender 角色 v2（`assets/renders/blender_v1_vs_v2.png`）
  - 程序化 bump（布紋、錘紋金屬、皮革、木紋、髮絲）→ 烘焙成 tangent-space 法線貼圖，不增加面數
  - 卡通眼（眼白 + 虹膜 + 高光）、翠羽加嘴巴與披肩（capelet）、鐵砧肩甲鉚釘；金屬度 1.0 → 0.9
  - 匯出前三角化（tangent 需要）＋ 貼圖改 JPEG 90（GLB 從 6 MB 降到 2.7–3.1 MB）
  - 已知小問題：翠羽背面頸部仍有小缺口
  - 陷阱：本機殘留的 `*.glb.b64.txt` 會蓋掉新模型 → `loadGLTF()` 改成先讀 .glb、失敗才讀 .b64.txt

- [x] 段落 7：**日系動漫角色 ×2（原創，Blender 程序化）**：蒼嵐・ソラ（風之弓手）、緋槍・カイ（炎之槍士）
  - `blender/build_anime.py`：NURBS 曲線髮束、大眼貼片（眼白/虹膜/瞳孔/雙高光/眼線/眉）、窄下巴、緞帶/圍巾、弓/長槍
  - 風格設定 `bc.STYLE`：平塗色、AO 只留 12%、不烘法線；`bc.RECIPES` 可由其他模組擴充
  - viewer 卡通渲染：MeshToonMaterial 三階色帶 + OutlineEffect 描邊 + fresnel 輪廓光 + Neutral tone mapping
  - 頁面：四個角色、競技場「角色組」切換、檢查台 PBR／卡通渲染切換、總覽表改成範圍顯示；修正手機寬度溢出

- [x] 段落 8：動漫組 AI 路線（LCM 概念圖 → Hunyuan3D-2mini → Blender 後處理，卡通渲染顯示）
  - 概念圖：`sora_lcm_s23.png`、`kai_lcm_s22.png`；Hunyuan raw 17 萬／22 萬面 → 4 萬 → 2 萬，各約 3.5 分鐘
  - 投影上色改良（4 隻 Hunyuan 模型都受惠）：透明邊緣以最近不透明像素補色、正面 z-buffer 判斷可見性、
    不可見頂點由鄰點擴散上色 → 修正側面黑塊與「第二張臉」；`tools/free_ai/reproject_colors.py` 不需重跑生成
  - 動漫頭髮「天使環」高光（烘進 albedo）；`tools/render/publish_files.py` 自動產生 artifact 檔案清單
  - `tools.json` 的模型可各自指定 `shading: toon`

- [x] 段落 9：比較頁重新發布（第 3 版，同一 URL）：四個角色、七種做法；檔案 68 MB → 分兩批 publish
  （第 1 批：頁面＋資料＋模型＋縮圖 60 MB；第 2 批：16 張概念圖 8 MB）；發布後刪除本機 *.b64.txt

## 進行中 / 下一步
使用者新需求（2026-11-25）：再加 **4 組不同風格、比現有更精緻** 的模型（每種風格 1 個原創角色，每段一個 PR）
1. [x] 段落 10：Q版潮玩公仔風「布丁」（`blender/build_chibi.py`）— 164 零件、64,988 tris、clearcoat、Blink morph（`bc.tag_blink`）
2. [x] 段落 11：科幻機甲硬表面「鐵鷹 MK-II」（`blender/build_mecha.py`）— 192 零件、36k tris；陷阱：`to_mesh()` 會把 material_index 夾到 0，要在 `set_mat` 之後才設定內嵌面材質
3. [x] 段落 12：體素藝術「方塊遊俠」（`blender/build_voxel.py`）— 27,847 體素（2 cm）、22k tris、頂點 AO；陷阱：盒子邊界剛好落在體素中心會因浮點誤差漏掉，邊界要留餘量
4. [x] 段落 13：水墨武俠 NPR「墨白」＋水墨 shader（`blender/build_ink.py`、viewer `setShading('ink')`）— 68 零件、47,776 tris；shader：亮度→三階墨色、只保留真正的紅（smoothstep 0.25–0.4）、宣紙顆粒、粗墨線
5. [x] 段落 14：頁面整合（八個角色、十一種做法、競技場「四種新風格」角色組）→ artifact 第 5 版（89 MB，分兩批 publish）

6. [x] 段落 15：AI 模型骨架改用姿勢偵測 — `tools/free_ai/pose_keypoints.py`（ViTPose，平均信心 0.89–0.96）→
   `postprocess_ai.py --pose`：2D 關節投到 3D（深度取周圍頂點截面中心），低信心點回退模板；新增 ArmsUp 測試動作
   對照圖 `assets/renders/rig_template_vs_pose.png`（模板骨架抬手會扭曲，姿勢偵測後手臂與武器正確跟隨）

使用者新需求（2026-11-25）：**每種風格 2 個角色**＋**基本動作要能看出效果**
7. [x] 段落 16：共用動作庫＋Q版第二角色「可可」
   - `build_character.py`：`BASE_CLIPS` = Walk(24f 循環)/Run(16f)/Jump(40f，含蹲、起跳、滯空收腿、落地緩衝)/Wave/Hit；
     `with_base_clips(actions)` 讓每個配方自動帶上，角色專屬動作（Attack/Cast/Twirl/Slash…）照舊保留
   - **手臂軸向修正**：A 字站姿（Q版、AI 模型）手臂的 roll-0 座標是斜的 → 大角度擺臂會穿過身體。
     做法：手臂骨 `align_roll(+Y)`，並在 `key_rot()` 把手臂旋轉以「世界軸」重新表達（以靜止姿勢共軛、改用四元數），
     動作只要依「手臂自然下垂」來寫，任何站姿都正確
   - Wave 依「手臂長／頭長」自動調整：Q版頭大手短，高舉會把手藏進頭裡 → 改成側舉
   - 可可（`build_chibi.py` 的 `recipe_cocoa`）：118 零件、46,612 tris；臉部抽成 `chibi_head_face()` 與布丁共用
   - 時間單位：`render.html?clip=Jump&t=0.83` 的 t 是**秒**（24 fps），不是比例

接下來（每項一個 PR）：
8. [x] 段落 17：機甲第二角色「夜梟 RX-9」（`build_mecha.py` 的 `recipe_nightowl`）— 198 零件、44,504 tris
   - 貓頭鷹頭盔（雙光學鏡＋臉盤環＋耳羽）、V 形胸甲、折疊羽翼刃（每側 5 片）、破邊斗篷 `cloak()`、爪足 `talon()`、長狙擊槍
   - 專屬動作 Snipe：蹲低→舉槍瞄準→後座力→收槍；`oriented(dir, hint)` 讓薄片零件的薄軸朝指定方向
   - 陷阱：`make_mat(edge=…)` 的曲率高光用 SCREEN 混色，pointiness 是逐頂點 → 大平面整片變亮，深色塗裝會褪成灰；深色要把 edge 降到 ≤0.07
   - 鐵鷹同步重建（帶共用動作），Aim 角度依新手臂軸向調整
9. [x] 段落 18：體素第二角色「方塊魔女」— `build_voxel.py` 改成多角色（`CHARS` 表、`--char cuberanger|witch`、每角色 joints/palette/design/clips/發光色）
   - 32,505 體素、29,592 tris：彎尖帽（金星點、紅帶＋金扣）、喇叭袖、交叉綁帶馬甲、鋸齒裙襬＋金星、條紋襪、尖翹靴、斗篷高領、
     長髮＋紅緞帶、掃帚、螢光綠藥水（自發光）、肩上黑貓；專屬動作 Cast（舉藥水搖晃）
   - 技巧：**裙子下半部依 x 正負分給左右大腿骨** → 走路時腿不會穿出硬裙（遊戲常用作法）
10. [x] 段落 19：水墨第二角色「青蓮」（`build_ink.py` 的 `recipe_qinglian`）— 143 零件、54,800 tris
   - 齊胸襦裙（內外兩層＋前開衩）、紅腰帶＋長垂帶、披帛（背後垂掛＋兩肘垂下）、廣袖、高髻＋玉簪＋蓮花步搖、花鈿、玉耳墜
   - `umbrella()` 油紙傘（交替傘面、16 傘骨＋撐骨、紅傘緣、傘穗）、`lotus()` 兩層花瓣紅蓮
   - 專屬動作 Dance（張袖旋身一圈）；`bc.wave_keys(arm, side="L")` 可改用左手揮（右手撐傘）
   - 墨白同步重建（帶共用動作）
11. [x] 段落 20：全部角色重建（翠羽、ソラ、カイ＋AI 後處理 6 隻 `--pose`）都帶共用動作；頁面：
    - 競技場新增「動作」切換（待機/走/跑/跳/揮手/受擊/招式），`viewer.playCastClip()` 交叉淡入；「招式」= 各角色非共用的動作
    - 角色組：奇幻、動漫、Q版、機甲、體素、水墨（各兩隻）＋「四種新風格 全員」八人金字塔站位；每組可設 `cam: [目標高度, 距離]`
    - 競技場畫面改成撐滿右側面板高度（手機仍 16:10）；標題/介紹改為十二個角色
    - 新圖：`assets/renders/comparison_styles.png`（八人）、`assets/renders/stage_actions.png`（跑步＋招式）
12. [x] 段落 21：artifact 第 9 版（同一 URL）：72 個檔案、114.5 MB → 分三批 publish（模型 54 MB／模型＋概念圖 58 MB／縮圖 2 MB），發布後刪除本機 *.b64.txt

使用者（2026-11-25）：「繼續下一步、不要停」→ 依建議清單往下做
13. [x] 段落 22：**次級動態（spring bones）**— 披風、裙襬、長髮、飄帶在走/跑/跳時依物理甩動
    - Blender：`bc.spring(name, pts, parent)`／`bc.radial_springs(...)` 註冊骨鏈；零件的骨名寫 `"spring:a,b"` →
      `spring_weights()`：取最近兩條鏈（距離平方反比）＋沿鏈的帽形權重，鏈根以上留在父骨。鏈骨 `spring_<類型><id>_<i>`，
      結尾 `_end`（不變形）；類型前綴 = viewer 預設（hair／cloth／skirt）
    - 碰撞體：軀幹球 `col_<骨>_<半徑mm>`、四肢膠囊 `cap_<骨>_<半徑mm>`＋`_end`，半徑取自身體半徑 R × `bc.COLLIDER`（機甲放大）
    - 身體自動權重時暫時關閉鏈骨 deform（避免身體被鏈骨拉走）
    - viewer：`SpringBones`（VRM 式 verlet：慣性×(1−drag)＋回復力＋重力，長度約束、碰撞推出），60 Hz 固定步長；
      `viewer.seek(t)` 讓截圖也能模擬到指定時間；`render.html?springs=0` 可關閉做前後對照
    - 套用：青蓮（裙 12×4 鏈、髮、腰帶、披帛）、墨白（長袍、馬尾、髮帶、圍巾、腰帶）、夜梟（斗篷 5 鏈）、可可（披風）、
      布丁（雙馬尾、三層裙）、翠羽（斗篷、裙）、鐵砧（前後戰袍）、ソラ（髮帶、裙、圍巾）、カイ（馬尾、長外套下襬、腰帶）
    - 經驗：裙子 8 條鏈太稀、球形碰撞擋不住 → 12×4 鏈＋腿部膠囊碰撞後才不穿模
    - 未做：體素魔女（每個體素剛性綁骨，彎曲會裂開）

14. [x] 段落 23：**LOD（細節層級）**— `blender/make_lod.py`：10 個程序化角色各出 LOD1（15k 面＋1024 貼圖）、LOD2（6k 面＋512 貼圖）
    - 匯入 GLB 時 `merge_vertices=True`（否則 UV 接縫把模型拆成上千塊、接縫變成減面邊界）
    - **逐零件減面**：≤64 面的小零件不動（細杖、珠子不會被塌掉）、大零件共用剩餘預算（二分搜尋比例）但至少保留 8%（機甲 15%），
      預算仍不夠時從最小零件（< 身高 2%）開始捨棄
    - 機甲（硬表面）先做**平面溶解** `--planar 12` 再塌縮；減面後清除自訂法線改用自動平滑（否則出現黑色污斑）
    - 骨架、動作、物理骨鏈全部保留（LOD 一樣有 spring bones）；Blink morph 在 LOD 移除
    - 結果：一般角色 LOD2 ≈ 6k；機甲 LOD2 ≈ 9.4k–10k（零件太多，誠實標示）；檔案 0.8–1.3 MB
    - 頁面：檢查台新增 LOD0/1/2 切換（`tools.json` 的 `lods`），骨骼顯示「19 ＋ N 物理」；對照圖 `assets/renders/lod_compare.png`

15. [x] 段落 24：**動漫臉部陰影（SDF 式，程序化）**— 卡通渲染下臉部不再有法線造成的碎斑
    - Blender：`bc.tag_face(head)`（`anime_head()`、`chibi_head_face()` 自動標記）→ 合併後轉成 `_FACEMASK` 頂點屬性，
      匯出 `export_attributes=True`（LOD 也保留）
    - viewer：`makeFaceRig()` 載入時（靜止姿勢）記下臉中心、頭骨座標系、臉寬高；卡通 shader 對臉部用
      「光線繞頭的角度 φ」算分界：`edge = cos φ·1.1 + 0.22y² − 0.08y`，遠側臉頰超過分界就進陰影，
      再把法線換成「朝光／背光＋一點朝前」的合成法線 → 正好落在色帶的亮或暗一階；臉部不加輪廓光
    - 主光 = 會投影子的平行光（只看強度會挑到逆光輪廓光）
    - 對照圖 `assets/renders/face_shadow_compare.png`；套用 ソラ、カイ、布丁、可可、墨白、青蓮（＋各自 LOD）

16. [x] 段落 25：卡通渲染臉部不接收投影（瀏海的陰影貼圖不再弄髒 SDF 分界）— shader 內把
    `lights_fragment_begin` 的 `receiveShadow` 條件加上 `vFaceMask < 0.5`
17. [x] 段落 26：**體素 greedy meshing** — `build_voxel.build_mesh(greedy=True)`：每個方向、每一層，
    同色＋同骨＋四角 AO 相同的相鄰面合併成大矩形；AO 有漸層的面保留單格（明暗不變）；色彩抖動改成每塊合併面一個值
    - 遊俠 22,432 → 9,694 tris（−57%）、魔女 29,592 → 17,776（−40%，條紋／星點限制合併）；`--no-greedy` 可對照
    - 對照圖 `assets/renders/voxel_greedy_compare.png`

18. [x] 段落 27：頁面縮圖（`site/thumb.jpg`，`<link rel="artifact-thumbnail">`）＋**競技場移動**：
    選「走路／跑步」時整組角色沿競技場繞圈（`viewer._startLoco()`／`_updateLoco()`）
    - 速度：每個角色的自然速度 = 步幅（走 1.75、跑 2.48 倍腿長／循環）÷ 動作長度；全員共用中位數速度與同一角速度（不會互相超車），
      各自的動畫 timeScale 補償步頻（Q版腿短 → 踏得更快，腳不打滑）；腿長從 thighL／shinL／footL 骨骼量
    - 繞圈半徑 = clamp(0.25n + 1.0, 1.4, 2.2) m；進出圈 0.8 秒平滑過渡；切換其他動作時走回原位
    - 實際移動讓 spring bones 的拖曳更明顯；截圖 `assets/renders/stage_locomotion.png`

19. [x] 段落 28：**對打**（競技場動作「對打（輪流出招＋受擊）」）— `viewer._startSpar()`／`_updateSpar()`
    - 依腿長排序兩兩配對（八人時正好同風格互打），一組時置中、多組時兩欄網格（大組後排）；面對面側向鏡頭，距離 = 0.9×兩人腿長和＋0.35 m
    - 攻擊方播自己的招式（LoopOnce），受擊方在招式 45% 時播 Hit；結束 0.5 秒後攻守交換；各組錯開起始時間
    - `_castPlay(i, clip, once)` 共用交叉淡入；截圖 `assets/renders/stage_spar.png`

使用者（2026-11-27）：「看 agent.md 和 task.md 繼續完成待辦」（repo 裡沒有這兩個檔 → 以 CLAUDE.md＋本檔為準）

20. [x] 段落 29：**對打手感** — 每個招式各自標註命中時間＋hit-stop＋閃白＋擊退
    - Blender：招式函式加 `@bc.hit(影格)`（`build_character.hit()`）→ 建置後 `set_clip_extras()` 直接改寫 GLB 的 JSON chunk，
      寫入 `animations[].extras.hit`（秒 = 影格 / 24，glTF 時間從第 1 格 = 0.042 秒起算）；`make_lod.py` 用 `get_clip_extras()` 從原模型複製
      - 不用 Blender 的 `export_extras`：它會連所有自訂屬性一起輸出，而 glTF 匯入器會丟掉動作的 extras → LOD 會遺失
    - 命中影格用 filmstrip 逐格（每 2 格）判讀，見 README 表格。教訓：看關鍵影格數字會猜錯
      （鐵砧 18→26 是下揮，但錘子在 21 已掃過正前方、25 已到身後）；舊版統一 45% 時鐵砧還在舉錘、ソラ 還沒放箭
    - 鐵鷹 Aim 原本只有舉槍、沒有開槍 → 加一次後座力（23 格開槍、27 格回穩），對手的受擊才有理由
    - viewer：`loadGLTF()` → `withClipExtras()` 把 extras 放進 `clip.userData`（GLTFLoader 不處理動畫 extras）；
      對打狀態機改用**動作時間**判定（hit-stop 暫停時不會提早觸發），沒有標註的動作仍退回 45%
    - 命中特效（`SPAR` 常數）：hit-stop 0.08 秒（雙方 mixer.timeScale = 0）；受擊者閃白（`withFlash()` 在打光後混白，
      PBR／卡通／水墨材質都有效、描邊保持深色）；沿攻擊方向擊退 0.1＋0.18×腿長 m（0.14 秒推出 → 停 0.3 秒 → 0.55 秒回位）
    - 陷阱：混白是在 tone mapping 前的**線性**空間 → 0.55 看起來已是全白剪影；改成命中當格 0.5、0.22 秒內二次衰減
    - 全部程序化角色＋LOD 重建：位元組差異 < 1%、烘焙貼圖 PNG 完全相同（Cycles 烘焙是決定性的）→ git 增量小
    - `site/scene.html` 新增 `cast=`／`clip=`／`t=`／`shading=`，可截任一角色組任一動作的畫面；截圖 `assets/renders/stage_spar_impact.png`

21. [x] 段落 30：**體素魔女斗篷＋長髮物理**（`build_voxel.py`）
    - `Grid.group`：0 = 剛性（每個體素綁一根骨，照舊）、1 = 掛在 `Grid.springs[1]` 的鏈上。魔女：背後（y ≥ 0.105）、斗篷根部以下（z ≤ 0.94）、
      斗篷／長髮／髮帶顏色的體素 → 5 條 `cape0..4` 鏈（父骨 chest，沿斗篷 A 字外擴）
    - 不裂開的關鍵：可變形體素用 `bc.spring_weights(obj, chains, verts=...)` **依頂點位置**算權重 → 相鄰體素重合的角點權重相同；
      這些面**不做 greedy 合併**（合併的大面只有四個角，無法彎曲，還會在 T 形接點裂開）
    - 不同 group 之間的面不剔除 → 每組都是封閉殼，斗篷掀起或頭髮分開時看到的是另一組的表面，不是空心的破洞
    - 長髮貼在斗篷上 → 兩者共用同一組鏈（各自用一組會互相穿插）
    - 新 viewer 預設 `cape`（stiffness 3.0、gravity 0.45）：`cloth`（1.0／1.1）會讓外側鏈從 16° 垂到 ~7°，A 字下襬變窄；
      `cape` 平衡在 ~14°，待機輪廓與原設計幾乎相同
    - 碰撞體：`CHARS["witch"]["radii"]` → 軀幹三顆球＋腿部膠囊（`build_armature(J, R)`）
    - 驗證（`crackcheck`：所有鏈骨各彎 35°）：可變形區內 1,828 組重合頂點最大間隙 0.0000 mm；與剛性身體交界 382 組會分開（預期，靠封閉殼遮住）
    - 面數 17,776 → 21,184（+19%，可變形面保持單格）；遊俠輸出位元組完全不變；對照圖 `assets/renders/voxel_witch_springs.png`

22. [x] 段落 31：修正對打中切換角色組的錯誤（`loadCast()` 下載期間畫面迴圈用舊配對讀已清空的 `castActions`）
23. [x] 段落 32：**遠程招式投射物**（`RANGED` 表，依動作名稱）：Shoot 弓箭（7 m/s）、Snipe 綠色曳光（14 m/s）、
    Aim 青色光束（10 m/s）、Cast 綠色光球（3.2 m/s）；標註的 `hit` 影格當作**出手**，從攻擊方 `handR` 飛到受擊方 `chest`，
    抵達時才觸發受擊＋擊退＋閃白；每次命中加火花（44 顆加色粒子，0.45 秒）。截圖 `assets/renders/stage_projectiles.png`

Artifact 發布狀態（2026-12-02）：
- 段落 22–30 已由另一個 session（可存取 artifact 的帳號）陸續發布：第 10–16 版；段落 29–31 的模型／viewer 在第 17–18 版上線，
  本段在第 19 版。前述「讀不到 artifact」是那個 session 的帳號權限問題，不代表沒有上線
- 只重傳變動的檔案（`git diff --name-only <上次發布的 commit> HEAD`），每批 ≤ 58 MB

24. [x] 段落 33：**命中爆光＋動作錄影**
    - 命中爆光：每個場景只建一盞可重用的 `PointLight`（強度 0 待命），命中時移到命中點、設成投射物顏色（近戰暖黃），
      強度 9 → 0.25 秒二次衰減。不要每次 new 一盞燈：燈光數量改變會讓所有材質重新編譯，打鬥中會卡
    - 錄影：競技場面板「● 錄 5 秒影片（WebM）」→ `canvas.captureStream(30)`＋`MediaRecorder`（vp9 → vp8 → webm）6 Mbps；
      在 claude.ai 內用 `downloads` 能力 `save({filename, data: blob})`（觀看者確認後存檔；發布時 `capabilities: {downloads: true}`），
      一般瀏覽器退回 `<a download>`；檔名 `arena-<角色組>-<動作>.webm`
    - 驗證：headless Chromium 下載得到有效 WebM（EBML 檔頭 1a45dfa3），用 `<video>` 解碼抽格確認畫面是對打過程；
      claude.ai 內的存檔確認框無法在本機測試

25. [x] 段落 34：**對打運鏡** — `viewer._startCine()`／`_updateCine()`／`_endCine()`（只在可互動的舞台；`scene.html` 截圖不受影響）
    - 距離依視角 30° 與畫面比例同時框住高度（最高角色 ×0.62）與寬度（對打組範圍＋0.7 m），×1.2 留白，
      但**不超過舞台原本的距離**：桌機舞台畫面接近正方形，只看寬度會算出 14 m → 鏡頭跑到競技場牆外
    - 環繞：±0.5 rad、週期約 29 秒；人多（距離被上限擋住）時不環繞 —— 鏡頭在柱圈外，一橫移就被柱子擋住
    - 命中震動 0.22 秒；拖曳畫面即交還控制權；切換其他動作時回到舞台原鏡頭（運鏡用自己的注視點，不改 `this.target`）
    - 起點在第一格才記錄：切換角色組時頁面會在載入後重設舞台鏡頭，若在 `_startCine` 當下記錄會從舊位置跳過來

26. [x] 段落 35：**錄影加 GIF**（競技場兩顆按鈕：「錄 5 秒（WebM）」「錄 4 秒（GIF）」）
    - GIF：`canvas.captureStream` → `<video>` → 12 fps 抽格縮到 480 px 寬 → 先全部抓完再編碼（邊抓邊編碼會讓錄影卡頓）；
      編碼器 `gifenc@1.0.3`（MIT，jsdelivr 動態 `import()`，按下才載入），每幀各自 256 色調色盤
    - 每幀延遲用**實際抓幀間隔**、錄滿 4 秒實際時間就停 → 慢裝置幀數變少但播放速度正確（無頭 swiftshader 只有 ~1.5 fps：5 幀／3.5 秒）
    - 正常 3D 卡下約 48 幀、2–3 MB；本機測試把 gifenc 的 CDN 請求導到 `/tmp/web/node_modules/gifenc`（`npm i gifenc@1.0.3`）

27. [x] 段落 36：**導演模式鏡頭**（多組對打時）— 取代人多時的靜止全景
    - `_startCine` 在「距離被上限擋住」且有 2 組以上時，替每組算一個鏡位（框住兩人、距離 ≤ 6.5 m 在柱圈內）；
      後排組（中心 z 小於全體中心）拉高仰角 0.42、距離 ×1.15，從前排頭上看過去
    - 切換：某組開始出招時 `_cineCut(組)`，距上次切換 ≥ 2.6 秒才切；鏡頭用指數平滑跟隨（約 0.6 秒），保留命中震動
    - 截圖 `assets/renders/stage_director.png`（Q版 → 水墨 → 體素 → 機甲）

28. [x] 段落 37：**glTF 驗證**（Khronos glTF Validator，Apache-2.0）— `tools/render/validate_gltf.mjs`
    - 用法：`(cd /tmp/web && npm i gltf-validator@2.0.0-dev.3.10) && VALIDATOR_DIR=/tmp/web node tools/render/validate_gltf.mjs`
      → 每個模型與 LOD 的 `validation: {errors, warnings, codes}` 寫進 `tools.json`；檢查台顯示「glTF 驗證」一列
    - 找到的錯誤：鐵鷹 47、夜梟 17 個 `ACCESSOR_VECTOR3_NON_UNIT`（切線長度 0：硬表面切角上 UV 退化的三角形）
      → `bc.fix_glb_tangents(path)`：直接改 GLB 的 BIN chunk，把壞切線換成與法線正交的單位向量（w=+1）；
      `build_character.main()` 與 `make_lod.py` 匯出後都會自動執行
    - LOD 原本不帶切線（validator 警告「需引擎自行產生」）→ 有法線貼圖的材質才 `export_tangents=True`
    - 保留的警告：`NODE_SKINNED_MESH_NON_ROOT`（蒙皮網格掛在骨架節點下）——Blender glTF 匯出器的固定輸出，Unity／Unreal／Godot／three.js 都能讀；
      頁面上會註明

    - 結果：46 個 GLB（12 程序化＋6 AI 後處理＋其餘 AI 原始＋20 LOD）**0 錯誤**，38 個警告全是上述匯出慣例
29. [x] 段落 38：**檢查台下載模型**（「⬇ 下載這個模型（zip：GLB＋LOD）」）
    - `fflate@0.8.2`（MIT，jsdelivr 動態載入）`zipSync`，GLB 不再壓縮（level 0，本身已壓縮）；附 README.txt（面數、骨架、貼圖、授權、物理骨說明）
    - `viewer.fetchGLB(url)`：先抓 .glb，失敗改抓 .b64.txt 解碼（artifact 不提供 .glb）；claude.ai 內經 `downloads` 能力存檔
    - 布丁 zip 8.8 MB（原始 5.8 MB＋LOD 1.9／1.1 MB）

30. [x] 段落 39：下載與錄影細節
    - 下載 zip 的 README.txt 列出每個動作的長度與命中時間（`clip.userData.hit`）→ 引擎端可直接設動畫事件
    - GIF「小檔」：360 px、10 fps、**全片共用調色盤**（取 0／33／66／99% 四幀合併量化；gifenc 第一幀帶 palette 成為全域色表，
      之後的幀不帶 palette 就沿用）→ 約為一般 GIF 的三分之一大小，代價是色帶

31. [x] 段落 40：**AI 模型 LOD** — Hunyuan3D／TripoSR 後處理 6 隻各出 LOD1（1 萬面＋1024）、LOD2（5 千面＋512），每個約 5 秒
    - AI 網格是 1–2 個連續零件，逐零件減面等同整體減面；細節在烘焙貼圖上，5 千面外觀與 2 萬面幾乎相同（程序化角色的小零件多，降面較吃力）
    - 驗證 58 個 GLB：0 錯誤

32. [x] 段落 41：**引擎匯入指南** — `docs/engine_import.md`（Unity glTFast／UE5 Interchange／Godot 4 原生匯入：
    命中事件、物理骨鏈與碰撞體命名、LOD 群組、材質與卡通 shader、常見問題）＋比較頁「匯入 Unity／Unreal／Godot」區段
    - `tools/export/clip_events.py`：直接讀 GLB JSON chunk 列出每個動作長度與 `extras.hit`（多數匯入器會丟掉動畫 extras），`--json` 輸出

33. [x] 段落 42：**Godot 4.4.1 實測匯入**（`tools/engine/godot/run.sh`：官方 release＋SHA512 校驗，headless）
    - 5 隻（鐵砧、ソラ、可可、魔女、AI カイ）：19 主骨＋物理骨／碰撞骨都在、動作長度與 `clip_events.py` 一致、Blink 保留
    - 被丟掉的：動畫 `extras.hit`、`_FACEMASK` 自訂屬性 → 指南改成實測結論
    - `SpringBoneSimulator3D` 驅動我們的骨鏈：拖動時鏈尖甩開 0.24–0.59 m（`check_springs.gd`）
    - 陷阱：腳本裡 `set_root_bone_name()` 解析不到 → 用 `set_root_bone(0, skel.find_bone(...))`；修改器結果只在 `skeleton_updated`
      當下可讀；headless 的 `surface_get_arrays()` 會卡住

34. [x] 段落 43：**Godot 彈簧骨一鍵設定** — `tools/engine/godot/spring_bones_from_names.gd`（`@tool`，掛在匯入的角色底下）
    - 執行時依骨骼名稱建 `SpringBoneSimulator3D`：每條 `spring_*_0 → spring_*_end` 一個設定（hair／cloth／skirt／cape 不同參數），
      `col_*` → 球、`cap_*` → 膠囊（長度取 `_end` 骨的 rest 位置、沿 +Y 置中）；節點不設 owner → 不寫進場景檔
    - 放棄 `.tscn` 範本：`set_editable_instance()` 會把網格／動畫／骨架整份存進場景（每隻 ~3 MB）
    - 陷阱：`SceneTree._initialize()` 加入的節點要等一個 `process_frame` 才會跑 `_ready`
    - `check_helper.gd`：10 隻角色每隻 2–19 條鏈＋7 碰撞體，拖動時鏈尖擺動 0.27–0.83 m；`run.sh` 一併執行
    - 比較頁下載 zip 附 `godot/spring_bones_from_names.gd`（artifact 以 `engine/spring_bones_from_names.gd` 提供），README 說明用法

35. [x] 段落 44：**Godot 卡通渲染**＋**Godot 實際出圖**
    - `toon.gdshader`（`light()` 半 Lambert 三階、陰影壓到最低階、fresnel 輪廓光）＋`toon_outline.gdshader`（cull_front 反向外殼，
      依 view 深度放大 → 螢幕上固定粗細）＋`apply_toon.gd`（`@tool`，把 StandardMaterial3D 換成 ShaderMaterial、貼圖照抄）
    - 出圖：`xvfb-run godot --audio-driver Dummy --rendering-driver opengl3 --resolution 480x600 --script res://render_shot.gd`
      （Mesa llvmpipe，OpenGL 4.5）；`run.sh` 有 xvfb 時一併出 PBR／卡通兩張；對照圖 `assets/renders/godot_toon_compare.png`
    - 陷阱：**`@tool` 腳本的型別推斷錯誤（`var x := 回傳 Variant 的呼叫`）在 `--script` 模式下不報錯而是卡死** → 型別寫明；
      用 `DisplayServer.window_set_size()` 改解析度會讓相機比例不一致 → 用 `--resolution`
    - 下載 zip 的 `godot/` 附四個檔（spring／toon 兩支腳本＋兩個 shader），README 說明

36. [x] 段落 45：**Godot 水墨 shader**＋**描邊修正**
    - `ink.gdshader`：亮度 → 墨色／宣紙、只保留真正的紅、三階 0.235／0.588／1.0、宣紙顆粒、`wash_floor` 0.35 自發光（陰影是淡墨不是黑）；
      `apply_toon.gd` 加 `style = "toon" | "ink"`（ink 預設描邊 0.0065、近黑色）；GLB 材質是雙面 → 兩個 shader 都 `cull_disabled`
    - **描邊 bug（段落 44 也受影響）**：Godot 渲染到貼圖時 y 翻轉，`PROJECTION_MATRIX[1][1] < 0` → 線寬換算是負的、外殼往內縮，
      薄布料內層的背面穿到正面 → 袖子／傘面整片黑。修正：`abs()`，並改成移動模型空間的 `VERTEX`（不直接寫 `POSITION`）
    - 排查過程：關掉描邊 → 黑塊消失（確定是描邊層）；試深度偏移兩個方向都怪 → 推論出是推的方向相反
    - 對照圖 `assets/renders/godot_ink_compare.png`（網頁水墨 vs Godot 匯入 vs Godot 水墨）

## 遊戲原型（使用者 2026-12-03：「接著做背景，嘗試做一款真正的遊戲，有基本的操作可以做」）
方向：網頁 3D 第三人稱競技場動作遊戲（three.js，與比較頁共用 viewer 的載入／彈簧骨／命中標註），另開一個 artifact。

37. [x] 段落 46：**遊戲場景「餘燼遺跡」**— `blender/build_level.py` → `assets/level/level.glb`（13 draw call、35,846 tris、1.75 MB）＋`level.json`
    - 中央沿用 `build_arena.py` 的競技場；64×64 m 高度場（廣場平坦、外圍沙丘、邊緣升高成懸崖）；四條石板路＋火把；
      北：殘破城門（倒塌的門楣可跳上）、東：有台階的石台（可跳上）、西：L 形斷牆、南：枯樹林＋巨石、外圍 40 顆懸崖巨石、遠山剪影
    - `level.json`（three.js 座標）：`heightmap`（65×65、1 m 間距）、`colliders`（圓柱／旋轉方塊，65 個）、`platforms`（可站上去的頂面，53 個：
      競技場地板、矮牆、石台、台階、倒塌門楣）、`bounds_r` 25、出生點
    - 陷阱：Blender 顏色屬性是**線性**值 → 設計用的 sRGB 色碼要先 `hex_rgb()` 轉換，否則地面整片偏白
    - 截圖 `assets/renders/level/`

38. [x] 段落 47：**玩家操控**— `site/game.html` ＋ `site/js/game/`（另開 artifact，見 CLAUDE.md）
    - `level.js`：高度場雙線性取樣；角色＝垂直膠囊（XZ 圓＋高度）；圓柱／旋轉方塊推出；平台頂面低於「腳＋0.36 m」就能直接走上去，
      更高的平台當牆；`bounds_r` 限制範圍；`solidAt()` 給鏡頭碰撞用
    - `actor.js`：12 個角色共用；材質依風格（動漫 toon＋SDF 臉影、水墨 ink、其他 PBR），沿用比較頁 viewer 的實作（已抽成 `toonMaterial()`／`inkMaterial()` 匯出）
      - 動畫控制器：所有動作 timeScale 0、時間由程式推進；各層權重和恆為 1（不會混到綁定姿勢）
      - 移動混合空間：Idle → Walk → Run 依實際速度混合，Walk／Run **共用相位**（兩個循環左腳同相）→ 加減速不會換腳；步頻＝速度÷步幅（`LOCO` × 腿長）
      - 遊戲速度：慢走 ≥1.3、跑 = 自然跑速 ×1.55（3.8–6.2 m/s）、衝刺 ×1.4；Q 版短腿靠加快步頻跟上
    - `player.js`：鏡頭相對移動、加速／煞車、空中控制、轉向；跳躍 v0 7.2 m/s、重力 22 → 約 1.2 m（跳得上矮牆和倒下的門楣）；
      **Jump 動畫的空中姿勢由垂直速度決定**（起跳 f13 → 頂點 f19 → 下落 f26），落地接著播 f28→f40，有輸入就提早取消；
      走出平台邊緣自動進入下落；招式＝角色的招牌動作，加速到「按下後約 0.42 秒命中」，命中影格（`extras.hit`）觸發特效，
      收招後段可被移動／跳躍取消；E 揮手
    - `camera.js`：繞角色環繞（拖曳／滑鼠鎖定）、滾輪／雙指縮放、跑步時慢慢轉到背後、沿視線往外探測遇到柱子／牆／地形就拉近
    - `fx.js`：火花、命中閃光、遠程招式的箭／光束／法球（比較頁的 2.2 倍速，逐步檢查不穿牆）
    - 畫面：天空球（天頂藍→地平線暖橘＋太陽光暈）、霧色＝地平線色、太陽陰影框跟著玩家並對齊貼圖像素、競技場四個火盆點光源
    - 操作：WASD／方向鍵、Shift 衝刺、C 切換慢走、空白鍵跳、J／左鍵招式、E 揮手；觸控：左半邊浮動搖桿、右半邊轉鏡頭、按鈕（跳／招式／衝刺）
    - 修場景：東側石台的台階原本以石台最高角為基準 → 第一階離地 0.67 m 走不上去；改成從台階腳下的地面量起、每階 ≤0.3 m（`build_level.py`）
    - 測試：無頭 Chromium 固定 1/60 秒步進＋腳本輸入（`window.__game.step(dt, input)`），檢查跑速、跳高 1.12 m、落地、招式、爬台階、
      撞柱不穿透、走出石台邊緣下落；截圖 `assets/renders/game/controller.png`
    - 陷阱：`OutlineEffect` 的預設粗細／顏色存在閉包裡，改屬性無效 → 換角色時重建；本機測試伺服器沒有發布時的 `[hidden]` 樣式 → 頁面自己加

    - **已發布（遊戲 artifact）**：https://claude.ai/artifact/N97KhyWFhbVv6y3ykHWzUm（更新時傳這個 `url`；比較頁是另一個）
39. [x] 段落 48：**敵人與戰鬥**
    - 對手和玩家用**同一個**控制器（`player.js`）；`ai.js` 的 `Brain` 只產生「搖桿＋按鍵」輸入（鏡頭 yaw 0）→ 走、跳、出招、受擊都共用
      - 近戰：靠近到攻擊距離就出招；遠程（Shoot／Snipe／Aim／Cast）：保持 5–11 m、側移、視線沒被擋才開火；彼此保持距離；卡牆就繞一下
      - 同時最多 2 個對手出招；對手出招前搖較長（命中前 0.68 秒，玩家 0.42 秒）→ 看得到蓄力、閃得開
      - 遠程對手蓄力時有一條紅色瞄準線、子彈 7–8.5 m/s（測試時 12–30 m/s 太快，機器人完全躲不掉）
    - 命中判定在招式的 `extras.hit` 影格：近戰＝距離（半徑＋0.5×身高，0.7–1.3 m）＋正前方 ±70°（布丁 Twirl、青蓮 Dance 是 360°）＋高度差（跳起來可躲）；
      遠程＝投射物逐步檢查身體膠囊；玩家招式會**自動瞄準**搖桿／面向附近的對手
    - 受擊：扣血、火花＋閃光、白閃、雙方 hit-stop 0.075 秒、擊退、播 Hit（打斷還沒命中的招式）；玩家受擊鏡頭震動＋0.9 秒無敵
    - 倒地：Hit 後往後倒（根節點 YXZ 旋轉）、躺著、沉入地面後移除
    - 波次：2／3／4 名對手（HP 80／100／120、速度 0.7–0.82×），從四個出生點中離玩家最遠的幾個**跳進場**；每波之間回 35 HP；
      對手隨機抽（不含玩家自己的角色），用 **LOD1** 模型（同骨架同動作、約 1/3 下載量），下一波在戰鬥中預先下載；同角色多隻用 `SkeletonUtils.clone`、材質每隻各自一份（白閃不會互相影響）
    - HUD：玩家血條、波次／剩餘對手、對手頭上血條、跳出的傷害數字、波次橫幅、勝利／倒下結算（擊倒數、受到傷害、用時）＋再玩一次
    - 描邊：改成一個 `OutlineEffect`，粗細／顏色寫在每個材質的 `outlineParameters` → 卡通、水墨、PBR 角色可以同場
    - 鏡頭：外圍懸崖巨石沒有碰撞體 → `solidAt()` 把 `bounds_r + 2.5` 以外當成實心；火把等細柱不擋鏡頭
    - 打光：加一盞柔和環境光（卡通／水墨材質吃不到環境貼圖，深色衣服在牆影裡會變全黑）
    - 平衡測試：無頭機器人（追最近的對手、在距離內出招、看到蓄力就後退、看到子彈就側閃）跑完整局：
      鐵砧**勝利**（9 擊倒、受 120 傷害、109 秒）；翠羽打到最後 1 名；カイ 第三波倒下 → 人類玩家應可過關但有挑戰
    - 截圖 `assets/renders/game/combat.png`

40. [x] 段落 49：**選角畫面、音效、暫停**
    - 選角畫面：12 張角色卡（`site/img/cards/<id>.jpg`，180×240，由 `tools/render/make_cards.py` 從 studio 截圖裁切，共 108 KB）＋
      風格・攻擊方式標籤（近戰／遠程／迴旋）；點卡片就載入該角色（顯示下載量），下方顯示招式名稱；記住上次選的角色（localStorage）
    - 流程：選角 → 開始戰鬥 → 暫停（Esc、離開滑鼠鎖定、右上「暫停」）→ 繼續／重新開始／中途換角色（血量與波次保留）→ 結算 → 再玩一次／換角色
      - `Game.reset()`：清掉對手與飛行中的投射物、玩家回出生點滿血（回選角畫面用）；`newRun()` = `reset()` + 第一波
      - `start()` 加世代計數：同一影格內 `stop()` 再 `start()` 不會跑出兩個迴圈（之前會變兩倍速）
      - 結算後換角色：舊角色是倒地狀態也不會把「死亡」帶給新角色（只有對戰中換角色才保留血量）
    - 音效 `site/js/game/sfx.js`：全部用 WebAudio 合成（不用下載、沒有授權問題）——揮擊（濾波白噪音）、命中（高頻爆裂＋低頻悶擊）、
      受傷、擊倒、跳躍、落地、射擊（箭／法球／光束三種）、波次號角、勝利／倒下的四音旋律、按鈕聲；DynamicsCompressor 防止同時多聲爆音
      - 第一次點擊才建立 AudioContext（瀏覽器規定）；依與玩家的距離衰減；對手的聲音較小；遠程招式不播揮擊聲
      - M 鍵／右上按鈕靜音（記在 localStorage）
    - 平衡：每波遠程對手上限 1／1／2（兩個遠程一起風箏時，近戰角色第二波就撐不住）；機器人鐵砧打到第三波最後 1 名
    - 手機：選角卡片 4 欄、窄螢幕波次標籤移到左上血條下方、卡片可捲動且開啟時捲回頂端
    - 測試：無頭 Chromium（桌面 1100×680、iPhone 13）走完 選角 → 換角色 → 開始 → Esc 暫停 → 繼續 → 靜音 → 倒下 → 結算 → 換角色 → 新一局
    - 截圖 `assets/renders/game/select.png`

41. [x] 段落 50：**閃避衝刺、輸入緩衝、個人紀錄**
    - 閃避（Q／滑鼠右鍵／觸控「閃」）：往搖桿方向低身衝刺 0.3 秒約 2.7 m（速度 13 m/s 二次遞減），沒按方向就往後跳、保持面向；冷卻 0.8 秒
      - 姿勢沿用 Jump 片段 f9 的蹲低＋手往後擺，加上以腳為支點前傾 0.3 rad（後跳後仰 0.12）；揚起塵土（`fx.sparks(..., { dust: true })`：不發光、慢、有阻力）
      - **衝刺期間整段無敵**：近戰命中判定直接略過、投射物穿過身體（`Game._evade()` 每次閃避記一次「閃避」→ 浮字＋清脆音效＋結算統計）
      - 對手的瞄準在命中影格才決定 → 太早閃會被重新瞄準打中，要看準蓄力尾段
    - 輸入緩衝：攻擊／跳躍／閃避提早按（閃避中、落地、收招）會保留 0.2 秒，一能動就觸發；玩家的自動瞄準改成「真正出招時」才計算（`Player.aim`）
    - 對手 AI：遠程對手被近身且玩家正在出招時，40% 機率往後側閃開（之後 5–8 秒不再閃）；**2.2 m 內不開槍**（近身是近戰角色的回報）
    - 個人紀錄（localStorage `ember.best`，只存在這個瀏覽器）：通關以用時比、沒通關以波次→擊倒數比；結算顯示「新紀錄！」、選角卡片標「通關」、選角資訊顯示最佳紀錄
    - 結算多一格「閃避成功」；觸控按鈕改成 跳／閃／衝刺 三顆小鈕＋大招式鈕，閃避冷卻中按鈕變淡
    - 測試（`dodge_check`）：衝刺 2.74 m／0.317 秒、後跳 2.79 m 面向不變、閃避中按攻擊會在結束後出招；
      站著被打 −10、命中前 0.05 秒閃避 → 「閃避」無傷、提早 0.3 秒閃避 → 離開攻擊範圍無傷、迎著子彈衝過去 → 穿過無傷
    - 平衡（機器人會用閃避）：一開始機器人追著會閃的遠程對手繞場邊 60 秒、被近距離連射 → 加上「2.2 m 內不開槍」並降低閃避頻率後，
      鐵砧與カイ 兩局都在 120 秒測試時限內打到第三波（カイ 剩最後 1 名 18 HP）
    - 截圖 `assets/renders/game/dodge.png`

42. [x] 段落 51：**首領戰**（第 4 波）
    - 首領＝放大 1.75 倍的機甲（鐵鷹 MK-II；玩家選鐵鷹時換成夜梟），用 LOD1 模型、4.07 m 高、HP 560
      - `Actor.load(spec, progress, url, scale)`：縮放後再量身高／腿長／半徑 → 步幅、速度、攻擊距離、碰撞膠囊都跟著變大
      - **霸體**（`Player.armor`）：會扣血、閃白、hit-stop，但不會被打出硬直
    - `ai.js` `BossBrain`：走到中距離繞圈、光束（16 傷害、命中前 0.8 秒蓄力＋瞄準線），每 5–7.5 秒**跳躍重擊**：
      - `Player.slam(x, z)`：蹲低 0.75 秒（落點出現閃爍的紅圈 `fx.target()`）→ 拋物線跳過去（vy 9.5、約 0.86 秒）→ 落地觸發 `onLand`
      - 落地：正下方 26 傷害；**衝擊波環**（`fx.shockwave()`）0.7 秒擴散到 7 m，環掃過玩家時 18 傷害——**跳起來**或**閃避**就能躲（算「閃避成功」）；站在石台上不會被打到
      - 玩家站在腳邊（貼身輸出）→ 0.5 秒內原地踩踏，逼玩家閃
    - 首領半血時召喚 2 名近戰部下（HP 60），部下下載中不算清場
    - HUD：「首領戰」標籤、上方大血條（名字＋紅色長條）、首領出場橫幅＋低沉號角、增援橫幅；蓄力和落地有專屬音效（伺服嗡鳴、低頻爆炸）
    - 測試（`boss_check`）：直接跳到首領波，腳本控制重擊：站著 −18、跳過 → 閃避、閃避 → 閃避；落點誤差 < 0.1 m；霸體不硬直；半血召喚 → 全滅 → 勝利
    - 機器人（會跳衝擊波、會離開紅圈）用鐵砧**打通全部 4 波**：12 擊倒、受 156 傷害、閃避 18 次、210 秒
    - 截圖 `assets/renders/game/boss.png`（左：蓄力紅圈，右：衝擊波）

43. [x] 段落 52：**可破壞物件、掉落物、三段連擊**
    - `site/js/game/props.js`：14 個陶罐／木箱（three.js 現做：陶罐是 LatheGeometry＋深色腰帶，木箱是方塊＋兩道箍；不用下載）
      - 擺放：固定亂數種子 → 每局相同；在柱子／牆邊 0.55–1.05 m、平地、離出生點和對手落點 3.2 m 以上、彼此間隔 1.8 m
      - 每個物件登記一個圓柱碰撞體到 `level.colliders`（打破時移除）；開局重置、每波開始把打破的補回來
      - 玩家的近戰（同一套距離＋±70° 判定）和遠程子彈都能打破；碎片 `fx.debris()`：材質碎塊會翻滾、落地反彈、淡出
    - 掉落（40% 補血、20% 燃燒）：光球跳出來落在旁邊、上下浮動，玩家 2.4 m 內會被吸過去，20 秒後閃爍消失
      - 補血（綠）＋20 HP；燃燒（橘）8 秒：傷害 ×1.5、出招加快（前搖 ×0.8），身上冒火星，血條下方有計時條
      - 光球核心用不透明顏色（只用加法混色在亮沙地上會變成白色）＋外層光暈
    - 三段連擊：上一招可取消後 0.45 秒內再按 → 連段 1→2→3，第 3 下是**重擊**（前搖再快 15%、傷害 ×1.6、擊飛、hit-stop 加長、大字傷害＋低沉音效）
      - 近戰出招會往自動瞄準的目標**踏步**（最多 1.2 m，0.16 秒）；一般命中的擊退縮短（3.5 → 2），連段才接得上
      - 連擊數（中間沒被打、每下間隔 < 2.5 秒）顯示在右側，10 連以上發光；結算顯示最高連擊
    - AI：卡在矮牆（< 1 m）就跳過去、空中繼續朝目標；其他障礙換邊繞（之前遇過對手和機器人隔著競技場矮牆互卡 100 秒）
    - 首領：玩家貼身時的原地踩踏改成至少間隔 2.6 秒（加上踏步後近戰角色一直貼身，首領每 2 秒就踩一次）
    - 測試（`props_check`）：14 個物件（4 木箱）、打破 → 碎片＋掉落、補血 50→70、燃燒 8 秒；
      連段 `1 2 3! 1 2 3!`、傷害 `34 34 54!`、燃燒時 `51 51 82!`；子彈也能打破
    - 機器人整局：カイ **通關**（105 秒、12 擊倒、最高 9 連擊）；鐵砧在首領剩 98/560 時倒下 → 前三波變快、首領仍有挑戰
    - 截圖 `assets/renders/game/props.png`

44. [x] 段落 53：**首領專屬招式：飛彈齊射＋暴怒第二階段**
    - 飛彈齊射（`Game.bossBarrage()`）：首領舉手（`Wave` 動作，新狀態 `channel` 原地 1.2 秒），肩上射出一排光彈；
      地上出現 5 個紅圈（第 1 個在玩家腳下，其餘在周圍 2–6.5 m、彼此間隔 ≥ 1.9 m、跳過懸空處），
      每個紅圈內部的圓盤逐漸填滿＝倒數，1.25 秒起每隔 0.17 秒落下一顆（最後 0.45 秒看得到砲彈從天而降，`fx.fall()`）
      - 爆炸：半徑 1.5 m、14 傷害；走出紅圈或閃避（算「閃避」）都能躲；圈內的陶罐／木箱一起炸碎（`props.blast()`）
      - 招式輪替：第一招是跳躍重擊，之後重擊／齊射交替；玩家貼在腳下（< 半徑＋2.2 m）時重擊改成原地踩踏
      - 貼身的近戰玩家也會遇到齊射：首領舉手的 1.2 秒可以白打，但第一顆落在腳下 → 必須離開（之前只判斷距離，近戰角色永遠看不到齊射）
    - 暴怒（血量 ≤ 50%，和召喚部下同時）：橫幅「暴怒」＋低吼音效、首領血條變紅發光並加註「暴怒」
      - 移動 ×1.25、光束前搖 ×0.85；招式冷卻 5–7.5 → 3.5–5 秒（從最後一跳落地前起算）
      - 跳躍重擊落地後 0.3 秒內**再跳一次**追向玩家（前搖 0.45 秒；腳下原地踩踏不追跳，否則貼身近戰每 3 秒吃兩道衝擊波）；齊射變 8 顆
      - 外觀：`Actor.tint`（新的 `withTint()` 著色器掛勾，在打光後混入顏色，排在受擊閃白之前）→ 全身紅色脈動＋身上冒紅色火星；
        同一個掛勾也讓燃燒中的玩家微微發橘光
    - 首領倒下時空中還沒落地的砲彈直接消失；新音效：發射（連續發射聲＋上升嘶聲）、爆炸、暴怒低吼
    - 測試（`barrage_check`）：站著 −14、走出紅圈 0、爆炸前一刻閃避 → 閃避；紅圈內的陶罐被炸碎；
      暴怒後 speedScale 0.8 → 1.0、tint 0.22、跳兩次（charge 0.00 → slam 1.57 → charge 1.88 → slam 3.17）
    - 機器人只打首領（`BOSS_ONLY=1`）：カイ 2/2、鐵砧 1/1 通關（每場 3–5 次齊射、0 次被砲彈打中）；ソラ（遠程機器人）被光束＋衝擊波磨死
      - 調整過程：一開始暴怒時光束冷卻縮短＋原地踩踏也追跳 → カイ 0/2；改回原本光束冷卻、踩踏不追跳後通關
    - 截圖 `assets/renders/game/barrage.png`（左：齊射紅圈與落下的砲彈；右：暴怒）

45. [x] 段落 54：**場景互動：可打翻的火盆**（`site/js/game/braziers.js`）
    - 關卡 GLB 依材質合併，四個火盆沒辦法單獨移動 → 載入時把火盆位置（半徑 6.2 m、45°＋k·90°）附近、2 m 以下的
      iron／brass／fire 三角形從 index 裡剔除，再用 three.js 照 `build_arena.py` 的尺寸重做（三腳架、半橢球火盆、黃銅邊、兩層火焰）
    - 打翻：玩家近戰、子彈（判定半徑多 0.12 m，因為子彈從右手出發、偏離中線約 0.55 m）、首領砲彈爆炸
      - 繞著前腳（往外 0.3 m）倒下 0.5 秒（像棍子一樣加速）＋落地小彈跳；碰撞體移除
      - 往外打的會被競技場矮牆擋住、往旁邊滾 → 火一定落在場地地板上（不然會整片埋進牆裡）
    - 火堆：倒下處前方 1.45 m、半徑 1.5 m、燒 7 秒（最後 1.5 秒火焰縮小、焦痕再留 2 秒）
      - 每 0.4 秒對站在裡面的**對手** 6 傷害（無硬直、無 hit-stop，首領也會燒、會觸發暴怒）；**不會燒到玩家**
      - 火盆原本的閃爍點光源移到火堆上（不新增光源 → 不會重新編譯材質），火滅時熄掉
      - 對手 AI 會繞開火堆（被擊退或引誘進去才會燒）；首領不閃
    - 每波開始火盆扶正、重新點燃；新局全部重置；新音效：打翻（金屬聲＋炭火噴出）、燃燒滋滋聲
    - 測試（`brazier_check`）：近戰打翻 0.4 秒倒地、0.9 秒起火、碰撞體移除；火中對手 1 秒 −12、玩家 0；
      近戰 AI 最近只到火堆中心 1.79 m（半徑 1.5）；子彈與砲彈都能打翻；燒完熄燈、下一波全部扶正
    - 修正：近戰往上的判定改成至少 0.8 m（原本是身高 ×0.6）→ Q 版角色（身高 ~1 m）打不到站在 0.7 m 矮牆上的對手，
      機器人可可跟牆上的カイ僵持 200 秒
    - 機器人整局：カイ通關（138 秒，打翻 2 個火盆）；可可修正後打到首領（修正前卡在第 2 波）
    - 截圖 `assets/renders/game/brazier.png`

46. [x] 段落 55：**爆發（量表必殺技）**
    - 量表 0–100：命中 +8、重擊 +12、擊倒 +6、被打 +傷害 ×0.6（越被壓著打越快滿 → 翻盤手段）；爆發自己的命中不回量表
    - 滿了按 **E**（觸控：新的「爆」按鈕，外圈是填充進度，滿了變金色閃爍）→ 蹲 0.2 秒、原地跳起（vy 7.5）、落地放出金色衝擊波
      - 半徑 4.5 m 內所有對手 70 傷害（燃燒中 ×1.5）＋擊飛；首領也吃傷害（不會被擊退）；正在閃避的對手算閃過
      - 範圍內陶罐／木箱碎裂、火盆翻倒；從按下到落地後一點點都無敵（1.3 秒）
      - 沿用首領跳躍重擊的 `Player.slam()`（加了 `vy` 參數）＋ `onLand`，不需要新動作
    - 表情動作（揮手）從 E 改到 G；鍵位說明、選角畫面操作說明都加上爆發
    - HUD：血條下方的爆發條（滿了顯示「爆發 E」並閃爍）、「爆發就緒」浮字＋音效、落地「爆發！」＋低音爆炸和弦
    - 手機版：左上標題板多了一列 → 波次牌／首領血條改成依標題板實際高度往下排（CSS 變數 `--brand-h`，HUD 每幀量測），不再互相蓋住
    - 測試（`burst_check`）：命中一次 +8；未滿按鍵無效；滿了觸發 `ready`；蹲→跳→落地→移動，0.87 秒落地，全程無敵；
      範圍內兩名對手各 −70
    - 機器人（量表滿且 4.2 m 內有 2 名對手或首領就放）整局：カイ 109 秒、ソラ 75 秒、鐵砧 104 秒 **全部通關**（各用 1–3 次）
    - 截圖 `assets/renders/game/burst.png`（左：衝擊波＋就緒的量表；右：手機觸控按鈕）

47. [x] 段落 56：**難度選擇（簡單／普通／困難）**
    - `DIFFS`（`main.js`）：開局時固定（`game.diff` → `game.RD`），中途暫停不能改（暫停卡片隱藏難度列，「重新開始」才套用）

      | | 對手血量 | 玩家受傷 | 對手前搖 | 攻擊間隔 | 波間補血 | 每波人數 |
      |---|---|---|---|---|---|---|
      | 簡單 | ×0.75 | ×0.7 | ×1.2 | ×1.3 | +50 | 2／3／4 |
      | 普通 | ×1 | ×1 | ×1 | ×1 | +35 | 2／3／4 |
      | 困難 | ×1.25 | ×1.25 | ×0.9 | ×0.8 | +25 | 2／4／5 |

      - 首領與召喚的部下也套用血量倍率；所有打到玩家的傷害（光束、重擊、衝擊波、砲彈）都乘玩家受傷倍率；首領招式冷卻也乘攻擊間隔
    - 選角卡片：「開始戰鬥」左邊的三段選擇（記在 `ember.diff`）；個人紀錄依難度分開（普通沿用舊的 key，其他是 `角色@hard`），
      角色卡「通關」標記、選角說明列、結算文字都顯示目前難度
    - 修正：每波遠程對手上限原本寫 `k + 1 < WAVES.length`，加了首領波之後第 3 波也只剩 1 名 → 改成以一般波數計算（1／1／2）
    - 機器人整局：普通 カイ／ソラ／鐵砧 全部通關（段落 55）；簡單 可可通關只受 17 傷害；
      困難 カイ打到第 3 波、鐵砧第 2 波、ソラ打到首領後倒下（第一版困難＝第 1 波就 3 人、傷害 ×1.35 → 機器人第 1 波就倒，調降）
    - 截圖 `assets/renders/game/difficulty.png`

48. [x] 段落 57：**無盡模式**
    - 選角卡片多一列「模式：關卡／無盡」（記在 `ember.mode`，開局時固定 → `game.runMode` → `game.endless`；暫停時隱藏）
    - 波次由 `endlessWave(k)`（`main.js`）產生，關卡模式仍用 `WAVES`；遊戲內一律經 `game.waveAt(k)`／`game.waveTotal`（無盡＝`Infinity`，不會「通關」）

      | 波 | 人數 | 血量 | 速度 | 遠程上限 | 對手傷害 |
      |---|---|---|---|---|---|
      | 1–3 | 2 | 80→100 | 0.70→0.74 | 1 | 10 |
      | 4、6 | 3 | 110、130 | | 1→2 | 10 |
      | 7–9 | 4 | 140→160 | →0.86 | 2 | 10 |
      | 11–12 | 5 | 180、190 | →0.92 | 3 | 10 |
      | 13 起 | 6 | 200 | 0.95 | 3 | 每波 +8%（11、12、13…） |

      - 每 5 波是首領：鐵鷹／夜梟輪流（玩家本身是機甲就換另一台），血量 560 起每次 +30%（560、728、896…），半血照樣暴怒＋召喚
      - 難度倍率照樣套用（困難每波多 1 人）；波間補血、陶罐木箱補回、火盆重新點燃都和關卡模式相同
    - 紀錄：無盡另存（`角色@endless`、`角色@hard@endless`），比「撐到第幾波 → 擊倒數」；角色卡角標顯示最佳波數（關卡模式仍是「通關」）
    - HUD：波次牌「無盡 · 第 n 波（首領戰）· 對手 x」、橫幅「第 n 波」；結算「【無盡・普通】你撐到第 n 波，擊倒 k 名對手」
    - **修正首領卡牆**：玩家跑到外圈廢墟（距離 > 16 m、中間隔著環形矮牆）時，首領會一直頂著牆走、完全不出招（沒有尋路）
      → 新增「追擊跳躍」：太遠時跳向玩家、落在玩家前方 5 m（最多 13 m 一跳，照樣有落點標記與衝擊波）。
      實測玩家停在牆外 28 m：1.7 秒起跳、第二跳就到身邊開始正常出招
    - **遠程對手不再無限風箏**：原本近戰英雄貼身時遠程對手每次揮擊都退一步，可以把人沿外圈廢墟拖著跑（實測 ソラ 34.8 秒、揮空 19 次才抓到）
      → 被貼身追 2.5 秒後會「喘氣」站定 1.2 秒（`Brain.pressT`）；同樣測試（`kite_check`，ソラ／萊拉／魔女各兩輪）最慢 12.4 秒抓到
    - 機器人整局（普通）：鐵砧第 5 波（首領剩 26 血）、可可第 6 波、カイ第 9 波、ソラ第 11 波（打倒第 10 波的夜梟）
      （測試機器人追擊時加上衝刺，原本追不到拉開距離的遠程對手）
    - 截圖 `assets/renders/game/endless.png`

49. [x] 段落 58：**設定頁**
    - 選角／暫停卡片的「設定」按鈕 → 卡片換成設定頁（Esc 或「完成」回到原本的卡片；「恢復預設」一鍵還原）
      - 鏡頭靈敏度 ×0.4–2.0（滑鼠、觸控拖曳都套用）、上下反轉、鏡頭自動轉回背後（跑動時慢慢轉到角色後方，可關）、
        畫面震動（可關，給容易暈的人）、音量 0–100%（和「音效／靜音」開關分開）
      - 記在 `ember.prefs`（JSON），載入完成後套用；`FollowCam` 新增 `sens`／`invertY`／`follow`／`shakeScale`，`Sfx.setVolume()`
    - 測試（`ui58`，桌面 1100×680 與 iPhone 13）：預設拖曳 yaw −0.18／pitch +0.105 → 反轉＋×2 後 −0.36／−0.21；
      重新整理後設定仍在；暫停卡片進出設定後仍是暫停狀態；選角卡片在 680 高仍不需捲動
    - 截圖 `assets/renders/game/settings.png`

待辦（下一步建議）：
- 之後可做：更多場景互動（會倒的柱子：環形牆就在柱子間，倒下會穿模或卡住，要先重建場景把柱子做成分段）、
  角色各自的第二招（需重建 GLB 動作）
- Unity 端同等的一鍵設定（需 Unity 授權環境，容器內無法實測）


## 決策紀錄
- 使用者無 Tripo 會員 → 全部改免費工具（2026-11-18）
- 預覽渲染用 three.js（接近遊戲引擎即時效果），Cycles 只用於烘焙
