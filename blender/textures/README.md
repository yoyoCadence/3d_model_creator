# 場景的細節貼圖

- `stone` `rock` `strata` `sand` `snow` `timber` `bark` `cinder` 的 `_d.jpg`（灰階細節）與 `_n.jpg`（法線）：
  來自 [Poly Haven](https://polyhaven.com) 的掃描，**CC0**（可自由使用，不必標示來源）。
  原始素材：`sandstone_cracks`、`rock_face_03`、`cliff_side`、`gravelly_sand`、`snow_02`、`rough_wood`、`pine_bark`、`rock_ground`。
  處理方式（去色、統一亮度、512 px）見 `tools/scene/detail_textures.py`，執行它會重新下載並重做。
- `banner_*.png`：自己畫的旗面，`tools/scene/banners.py`。
- `foliage.png`：自己畫的櫻花（左半）與松針（右半）卡片，`tools/scene/foliage.py`。
