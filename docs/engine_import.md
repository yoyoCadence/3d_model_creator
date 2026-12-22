# 引擎匯入指南（Unity／Unreal／Godot）

本專案的角色都是 **glTF 2.0 二進位（.glb）**：Y 軸朝上、單位公尺、單一網格＋單一材質（體素角色兩個材質）、
PBR metallic-roughness 貼圖（BaseColor／ORM／Normal／Emissive，視角色而定）、19 根主骨架＋各自的動作。
比較頁檢查台的「⬇ 下載這個模型」會打包原始模型＋LOD＋README（面數、動作長度、命中時間）。

所有 GLB 都通過 Khronos glTF Validator（0 錯誤）。唯一的警告 `NODE_SKINNED_MESH_NON_ROOT`
（蒙皮網格掛在骨架節點下）是 Blender 匯出器的固定輸出，以下三個引擎都能正常讀取。

## 檔案裡有什麼

| 內容 | 在 GLB 裡的樣子 | 引擎端怎麼用 |
|---|---|---|
| 主骨架 | `hips`、`spine`、`chest`、`neck`、`head`、`upper_arm.L/R`…（19 根） | 一般人形骨架，可做 Humanoid／IK 重定向 |
| 動作 | 每個動作一個 animation：Idle／Walk／Run／Jump／Wave／Hit＋各自招式 | 動畫片段；Walk／Run 是原地循環 |
| 命中時間 | `animations[].extras.hit`（秒） | 設成動畫事件（Animation Event／Anim Notify／Method Track） |
| 物理骨鏈 | `spring_<類型><名稱>_<i>`（hair／cloth／skirt／robe／cape），結尾 `_end` | 對應到引擎的 dynamic bone／彈簧骨系統 |
| 碰撞體 | `col_<骨>_<半徑mm>`（球）、`cap_<骨>_<半徑mm>`＋`_end`（膠囊） | 物理骨的碰撞體；半徑寫在名字裡。`cap_in_…` 是長袍裡的腿腳，網頁版只把布往外推，引擎裡當一般膠囊即可 |
| LOD | `<角色>_lod1.glb`、`<角色>_lod2.glb`（同一副骨架、同樣的動作） | LOD 群組 |
| 眨眼 | morph target `Blink`（部分角色） | Blend shape，程式驅動 |
| 臉部遮罩 | 頂點屬性 `_FACEMASK`（動漫／Q版／水墨） | 卡通臉部陰影用；不做卡通渲染可忽略 |

命中時間多數匯入器會丟掉 → 用 `tools/export/clip_events.py` 讀出來：

```bash
python3 tools/export/clip_events.py assets/models/chibi/cocoa.glb --json cocoa.events.json
```

## Unity

- 匯入：安裝 Unity 官方的 **glTFast**（`com.unity.cloud.gltfast`，Apache-2.0），把 .glb 拖進 Assets。
  匯入設定裡選動畫方式（Legacy 或 Mecanim）；要用 Animator 就選 Mecanim。
- 命中事件：在動畫片段加 Animation Event，時間填 `clip_events.py` 的 `hit`。
- 物理骨鏈：`spring_*` 骨鏈可交給免費的 dynamic bone 類元件（例如 UniVRM 的 VRMSpringBone，MIT），
  碰撞體依 `col_*`／`cap_*` 的位置與名字裡的半徑建立。
- LOD：加 **LOD Group**，LOD0/1/2 分別放原始模型與兩個 LOD 的 SkinnedMeshRenderer。
- 材質：PBR 貼圖直接可用；Q版的 clearcoat（`KHR_materials_clearcoat`）在 URP／Built-in 可能被略過。
  卡通／水墨效果是比較頁 viewer 的 shader，不在 GLB 裡 → Unity 要另配卡通 shader（例如 Unity-Chan Toon Shader，免費）。

## Unreal Engine 5

- 匯入：UE5 內建 glTF 匯入（Interchange）可直接匯入 .glb 成 Skeletal Mesh＋Animation Sequences
  （細節依 UE 版本而定，舊版需開 glTF Importer 外掛）。
- 命中事件：在 Animation Sequence 加 **Anim Notify**，時間用 `hit`。
- 物理骨鏈：在 Animation Blueprint 用 **AnimDynamics** 節點（或社群的 Kawaii Physics 外掛）對 `spring_*` 骨鏈做擺動。
- LOD：UE 的骨架網格 LOD 匯入介面以 FBX 為主；可在 Blender 把 `*_lod*.glb` 轉成 FBX 再「Import LOD Level」，
  或直接用 UE 內建的 Skeletal Mesh Reduction 自動產生。
- 座標：UE 是 Z 軸朝上、公分；匯入器會轉換，若尺寸不對檢查 Import Uniform Scale。

## Godot 4（已實測：Godot 4.4.1 headless，`tools/engine/godot/run.sh`）

- 匯入：.glb 直接放進專案即可（原生 glTF 匯入），動作會變成 AnimationPlayer 的動畫，貼圖自動抽出。
  實測鐵砧、ソラ、可可、方塊魔女、AI 版カイ：19 根主骨架＋全部 `spring_*`／`col_*`／`cap_*` 骨都在，
  每個動作的長度與 `clip_events.py` 一致，可可的 `Blink` blend shape 保留。
- 命中事件：動畫的 `extras.hit` **不會**被匯入（實測），用 `clip_events.py` 的時間在動畫加 **Call Method Track**。
- 物理骨鏈：**SpringBoneSimulator3D**（4.4 起）可直接驅動我們的骨鏈——實測拖動角色時鏈尖甩開 0.24–0.59 m。
  - **最快的做法**：把 `tools/engine/godot/spring_bones_from_names.gd`（下載 zip 的 `godot/` 裡也有）加成角色節點的子節點，
    它在 `_ready`（含編輯器預覽，`@tool`）依骨骼名稱建好全部骨鏈（依 hair／cloth／skirt／robe／cape 套不同的硬度、阻力、重力）
    與碰撞體（`col_*` 球、`cap_*` 膠囊），不寫進場景檔。10 隻角色實測：每隻 2–19 條鏈＋7 個碰撞體，拖動時鏈尖擺動 0.27–0.83 m
  - 為什麼不附 `.tscn`：要把節點加進匯入模型內部得把實例設成「可編輯子節點」，Godot 會把網格、動畫、骨架整份複製進場景檔（每隻約 3 MB）
  - 編輯器裡選骨即可；用腳本設定時要用骨骼索引：`sim.set_root_bone(0, skel.find_bone("spring_cape0_0"))`、
    `sim.set_end_bone(0, skel.find_bone("spring_cape0_end"))`（實測 `set_root_bone_name()` 在腳本建立當下解析不到）
  - 修改器結果只在 `skeleton_updated` 訊號當下可讀（Godot 4.3 起的設計），在其他時間讀骨骼姿勢會是未修改的值
  - 碰撞：依 `col_*`（球）／`cap_*`（膠囊）的位置與名字裡的半徑建立 SpringBoneCollision 節點
- LOD：Godot 4 匯入時會自動產生網格 LOD（預設開啟）；也可用 visibility range 自己切換 `_lod1`／`_lod2`。
- 卡通／水墨渲染：把 `tools/engine/godot/apply_toon.gd`（zip 的 `godot/` 裡也有，旁邊放 `toon.gdshader`、`ink.gdshader`、
  `toon_outline.gdshader`）加成角色的子節點 → 所有 StandardMaterial3D 換成與比較頁相同的 shader：
  - `style = "toon"`：半 Lambert 三階色帶（0.353／0.686／1.0）、fresnel 輪廓光、描邊 0.0035
  - `style = "ink"`：亮度 → 墨色到宣紙、只保留真正的紅（朱紅）、三階（0.235／0.588／1.0）、宣紙顆粒、淡墨陰影底（`wash_floor`，陰影不會全黑）、描邊 0.0065
  - 描邊：反向外殼，依深度放大 → 螢幕上粗細固定（與 three.js OutlineEffect 同單位）
  - 已在 Godot 4.4.1（OpenGL／Xvfb）實際渲染比對：`assets/renders/godot_toon_compare.png`、`godot_ink_compare.png`
  - 自己寫描邊 shader 的陷阱：Godot 渲染到貼圖時 y 翻轉，`PROJECTION_MATRIX[1][1]` 是**負數** → 用它換算線寬要取 `abs()`，
    否則外殼往內縮，薄布料（袖子、傘面）內層的背面會穿到正面變成黑塊臉部 SDF 陰影需要 `_FACEMASK`，而它**沒有**被匯入（實測），
  需要時改用頂點色或第二組 UV 傳遞。
- 無頭模式注意：headless 用的是虛擬渲染器，`Mesh.surface_get_arrays()` 讀回網格會卡住——驗證腳本不要讀頂點資料。

## 常見問題

- **模型太大／太小**：GLB 單位是公尺；鐵砧約 2 m、Q版約 1 m。引擎若以公分為單位會自動乘 100。
- **Walk／Run 原地踏步**：動作是原地循環（in-place），移動由角色控制器負責；比較頁競技場的繞圈就是這樣做的。
  步幅約為「走 1.75、跑 2.48 倍腿長／循環」，可用來對齊移動速度避免腳滑。
- **AI 模型（Hunyuan3D／TripoSR）**：骨架是依姿勢偵測自動生成，權重是自動權重；大幅度動作（舉手過頭）可能有拉扯，
  正式使用前建議在 Blender 裡修權重。
