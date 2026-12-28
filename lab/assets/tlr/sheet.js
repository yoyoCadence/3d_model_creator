// 雙眼相機: a twin-lens reflex for 6 x 6 cm roll film, hood open, with the last print beside it. Sizes are in D, the optics in lens.js, blades in shutter.js, cams and film in works.js. Millimetres.
// y = 0 is the table, the lenses look to the front = +z, the photographer stands behind.
import { defineSheet } from '../../kit/sheet.js';
import { SURF } from './lens.js';
import { FILM, TAKE, VIEW, SCREEN, MIRROR, CAM, SPOOL, PRINT, onPrint } from './works.js';

export const D = {
  body: { x: 39, y: [2, 122], z: [-31, 30], r: 5, wall: 2.2 }, door: { y: [2, 118.4], back: -37, hinge: [119.8, -36] }, plate: { x: 37, y: [22, 120], z: [32, 35.5], r: 6 },
  shutter: { r: 22.6, z: 46 }, barrel: { r: 17.2, z: 62.4 }, wheel: { x: 28, y: 75, r: 8.2, z: 39.6 }, knob: { r: 12.5, x: [-52, -39] }, crank: { len: 24, x: [39, 56], r: 8 },
  hood: { x: 36, z: [-34, 30], y: [122, 128], hinge: { right: 128.7, left: 129.7, front: 130.7, lid: 134.2 }, lid: 64, front: 46, side: [58, 46] }, foot: 2, top: 198.2,
};
const B = D.body, H = D.hood, front3 = SURF[0].z + FILM;
const corners = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => onPrint(a * PRINT.w / 2, b * PRINT.h)), [bw, bh, bd] = PRINT.block, blockAt = (a, d) => [PRINT.x + a * Math.cos(PRINT.yaw) + d * Math.sin(PRINT.yaw), PRINT.z - a * Math.sin(PRINT.yaw) + d * Math.cos(PRINT.yaw)], foot = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, d]) => blockAt(a * bw / 2, d * bd / 2));
const span = (l) => [Math.min(...l), Math.max(...l)];

export default defineSheet({
  id: 'tlr', title: '雙眼相機', sub: '上面的鏡頭取景、下面的鏡頭拍照；對焦、光圈、快門都算到照片裡', unit: 'mm', grid: 20,
  bounds: { x: [D.knob.x[0], span(corners.map((c) => c[0]))[1]], y: [0, D.top], z: [D.door.back, front3 + 1.8] },
  palette: [
    { key: 'leather', name: '黑色皮革', hex: '#1f2022' }, { key: 'paint', name: '黑色烤漆', hex: '#2b2d31' }, { key: 'chrome', name: '鍍鉻', hex: '#c6cbd0' }, { key: 'glass', name: '鍍膜鏡片', hex: '#7e93c9' },
    { key: 'steel', name: '葉片鋼', hex: '#6d747c' }, { key: 'paper', name: '相紙', hex: '#f3ead8' }, { key: 'wood', name: '核桃木', hex: '#6b4630' }, { key: 'ink', name: '墨線', hex: '#17181a' },
  ],
  notes: ['兩顆鏡頭一起前後移動，毛玻璃清楚，底片就清楚', '上層光線經 45 度鏡子反射，毛玻璃上左右相反', '對焦旋鈕轉 280 度，前板推出 6.65 公釐', '五片快門葉片、十片光圈葉片，外形由計算求出', '相片會因對焦、光圈、快門不同而改變'],
  views: { front, side, top },
});
function stand(p, view) { const q = view === 'front' ? (c) => [c[0], c[1]] : view === 'side' ? (c) => [c[2], c[1]] : (c) => [c[0], -c[2]]; if (view === 'top') { p.shape(foot.map(([x, z]) => [x, -z]), { f: 'wood' }).shape(corners.map(q), { f: 'paper' }); return; } const [a, b] = span(foot.map((f) => f[view === 'front' ? 0 : 1])); p.shape(corners.map(q), { f: 'paper' }).rect(a, 0, b, bh, { f: 'wood' }); }
function front(p) {
  stand(p, 'front'); p.rect(-H.x, H.y[1], H.x, D.top, { f: 'paint' }, 3); p.rect(-31, H.y[1], 31, H.hinge.front + H.front, { f: 'paint' }, 2).rect(-H.x, H.y[0], H.x, H.y[1] + 1, { f: 'chrome' }, 1);
  p.rect(-B.x, B.y[0], B.x, B.y[1], { f: 'leather' }, 2); for (const s of [-1, 1]) p.rect(s * 30 - 4, 0, s * 30 + 4, 2.5, { f: 'chrome' });
  p.rect(D.knob.x[0], CAM.y - D.knob.r, -B.x, CAM.y + D.knob.r, { f: 'chrome' }, 1.5).rect(B.x, SPOOL.y[1] - D.crank.r, B.x + 4.5, SPOOL.y[1] + D.crank.r, { f: 'chrome' }, 1).rect(B.x + 4.5, SPOOL.y[1] - D.crank.len - 4, B.x + 8, SPOOL.y[1] + 5, { f: 'chrome' }, 1).rect(B.x + 8, SPOOL.y[1] - D.crank.len - 3.4, D.crank.x[1], SPOOL.y[1] - D.crank.len + 3.4, { f: 'paint' }, 2);
  p.rect(-D.plate.x, D.plate.y[0], D.plate.x, D.plate.y[1], { f: 'paint' }, D.plate.r); p.circle(0, TAKE, D.shutter.r, { f: 'chrome' }); for (const y of [TAKE, VIEW]) p.circle(0, y, D.barrel.r, { f: 'paint' }).circle(0, y, 13, { f: 'glass' });
  for (const s of [-1, 1]) p.circle(s * D.wheel.x, D.wheel.y, D.wheel.r, { f: 'chrome' }); p.circle(31, 29, 3.4, { f: 'chrome' });
  p.dim([-B.x, 0], [B.x, 0], '78 mm', -10).dim([-54, 0], [-54, D.top], '198 mm', 14).note([0, VIEW], [-84, 112], '取景鏡頭').note([0, TAKE], [-84, 40], '拍照鏡頭與快門').note([-46, 78], [-84, 76], '對焦旋鈕').note([48, 80], [70, 130], '過片搖桿');
}
function side(p) {
  stand(p, 'side'); p.rect(H.z[0] - 1.5, H.y[1], H.z[0] + 2.5, D.top, { f: 'paint' }).shape([[-30, H.y[1]], [27, H.y[1]], [29, H.hinge.front + H.front], [26, H.hinge.front + H.side[1]], [-30, H.hinge.right + H.side[0]]], { f: 'paint' }).rect(H.z[0], H.y[0], H.z[1], H.y[1] + 1, { f: 'chrome' }, 1);
  p.rect(D.door.back, D.door.y[0], B.z[0], D.door.y[1], { f: 'leather' }, 2).rect(B.z[0], B.y[0], B.z[1], B.y[1], { f: 'leather' }, 1); for (const z of [-25, 22]) p.rect(z - 4, 0, z + 4, 2.5, { f: 'chrome' });
  p.rect(B.z[1], D.plate.y[0] + 12, D.plate.z[0], D.plate.y[1] - 6, { f: 'steel' }).rect(D.plate.z[0], D.plate.y[0], D.plate.z[1], D.plate.y[1], { f: 'paint' }, 1).rect(D.plate.z[1], TAKE - D.shutter.r, D.shutter.z, TAKE + D.shutter.r, { f: 'chrome' }, 1); for (const y of [TAKE, VIEW]) p.rect(D.plate.z[1], y - D.barrel.r, D.barrel.z, y + D.barrel.r, { f: 'paint' }, 1);
  p.circle(CAM.z, CAM.y, D.knob.r, { f: 'chrome' }); p.rect(D.plate.z[1], D.wheel.y - D.wheel.r, D.wheel.z, D.wheel.y + D.wheel.r, { f: 'chrome' }).rect(D.plate.z[1], 25.6, 41, 32.4, { f: 'chrome' });
  p.line([[FILM, TAKE - 28], [FILM, TAKE + 28]], { s: 'paper', w: 2 }).line([[13, VIEW - 15], [-28.5, VIEW + 26.5]], { s: 'glass', w: 2 }).line([[-30, SCREEN], [26, SCREEN]], { s: 'paper', w: 2 }); for (const y of SPOOL.y) p.circle(SPOOL.z, y, SPOOL.flange, { s: 'paper', w: 1, dash: true });
  p.dim([D.door.back, 0], [front3 + 1.8, 0], '99 mm', -10).note([MIRROR, VIEW], [-70, 100], '45° 反光鏡').note([FILM, 40], [-70, 44], '底片').note([0, SCREEN], [-70, 150], '毛玻璃');
}
function top(p) {
  const z = (v) => -v; stand(p, 'top'); p.rect(-B.x, z(B.z[1]), B.x, z(D.door.back), { f: 'leather' }, B.r).rect(-D.plate.x, z(D.plate.z[1]), D.plate.x, z(D.plate.z[0]), { f: 'paint' }, 1).rect(-19, z(D.plate.z[0]), 19, z(B.z[1]), { f: 'steel' });
  p.rect(-D.shutter.r, z(D.shutter.z), D.shutter.r, z(D.plate.z[1]), { f: 'chrome' }, 1).rect(-D.barrel.r, z(D.barrel.z), D.barrel.r, z(D.plate.z[1]), { f: 'paint' }, 1); for (const s of [-1, 1]) p.rect(s * D.wheel.x - D.wheel.r, z(D.wheel.z), s * D.wheel.x + D.wheel.r, z(D.plate.z[1]), { f: 'chrome' }); p.rect(27.6, z(41), 34.4, z(D.plate.z[1]), { f: 'chrome' });
  p.rect(D.knob.x[0], z(CAM.z + D.knob.r), D.knob.x[1], z(CAM.z - D.knob.r), { f: 'chrome' }, 1.5).rect(B.x, z(SPOOL.z + D.crank.r), B.x + 4.5, z(SPOOL.z - D.crank.r), { f: 'chrome' }, 1).rect(B.x + 4.5, z(SPOOL.z + 4), B.x + 8, z(SPOOL.z - 4), { f: 'chrome' }).rect(B.x + 8, z(SPOOL.z + 3.4), D.crank.x[1], z(SPOOL.z - 3.4), { f: 'paint' }, 1);
  p.rect(-H.x, z(H.z[1]), H.x, z(H.z[0] - 1.5), { f: 'paint' }, 1).rect(-28, z(26), 28, z(-30), { f: 'glass' }).note([0, 2], [-84, 30], '毛玻璃：從上面看').note([110, 0], [120, 44], '洗出來的照片');
}
