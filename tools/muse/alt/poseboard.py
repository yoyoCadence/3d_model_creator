"""Animation check board: the same clip frames for several models (rows), shot by shoot.cjs with plain.js poses.

Usage: python poseboard.py out.jpg label=render_dir [label=render_dir ...]
Each render dir holds rest/walkA/walkB/walkC/wave/waveq/idle.png, e.g. from
  node shoot.cjs model.glb dir plain.bundle.js rest=0,.5,.55 walkA=0,.5,.55@Walk:0.29 walkB=90,.5,.55@Walk:0.29 \
    walkC=45,.5,.55@Walk:0.87 wave=0,.5,.55@Wave:0.9 waveq=45,.5,.55@Wave:1.3 idle=0,.5,.55@Idle:1.5
"""
import sys

from PIL import Image, ImageDraw, ImageFont

FONT = '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
KEYS = [('rest', '靜止'), ('walkA', 'Walk 0.29 s 正面'), ('walkB', 'Walk 0.29 s 側面'), ('walkC', 'Walk 0.87 s 45°'),
        ('wave', 'Wave 0.9 s 正面'), ('waveq', 'Wave 1.3 s 45°'), ('idle', 'Idle 1.5 s')]


def font(size):
    return ImageFont.truetype(FONT, size, index=2)


out, rows = sys.argv[1], [tuple(a.split('=', 1)) for a in sys.argv[2:]]
cw, ch = 220, 396
W, H = 150 + len(KEYS) * (cw + 8), 150 + len(rows) * (ch + 12)
im = Image.new('RGB', (W, H), '#201c24')
d = ImageDraw.Draw(im)
d.text((28, 16), '動作檢查（同一段動畫、同一影格）', font=font(36), fill='#fff4e5')
d.text((30, 66), '不打光的頂點色／貼圖渲染，只用來看變形，不比顏色', font=font(19), fill='#ecc4af')
for j, (_, name) in enumerate(KEYS):
    d.text((150 + j * (cw + 8), 112), name, font=font(17), fill='#fff4e5')
for i, (label, src) in enumerate(rows):
    y = 140 + i * (ch + 12)
    d.text((24, y + ch // 2 - 14), label, font=font(24), fill='#fff4e5')
    for j, (k, _) in enumerate(KEYS):
        a = Image.open(f'{src}/{k}.png').convert('RGB').crop((100, 0, 540, 720)).resize((cw, ch))
        im.paste(a, (150 + j * (cw + 8), y))
im.save(out, quality=90)
print(out)
