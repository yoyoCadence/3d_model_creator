// 手搖計算機: a pinwheel calculator, seven setting levers, eleven-digit result, four-digit turn counter. Sizes are in D, the mechanism in works.js. Millimetres.
// y = 0 is the table, the levers and windows look to the front = +z, the crank is on the right. The rotor axis runs along x.
import { defineSheet } from '../../kit/sheet.js';
import { ROTOR, NUM, X, XC, SET, BELL, polar, RAD } from './works.js';

export const D = {
  base: { x: [-138, 78], y: [2, 13], z: [-62, 64], r: 7 }, cheek: { right: [57.5, 63.5], left: [-128.5, -122.5], r: 43, front: 27.5 }, hood: { r: [41.2, 42.6], from: 116, back: -54 },
  cover: { r: [31, 32.4], lip: 41.4, from: -9, to: 113, x: [-122.2, 57.2], hinge: { r: 41, a: 115 } }, slot: [-3.9, -1.1],
  crank: { arm: 35, x: [63.5, 108], grip: 5.6 }, carriage: { x: [-127.5, 61.5], y: [16.5, 46.5], z: [35.5, 56.8], tilt: 50, plate: 11.4, out: 7 }, wing: { x: [77, -143], r: 9 },
  card: { x: -176, z: 14, w: 58, h: 82, yaw: 16 * RAD, lean: 10 * RAD, foot: 4.5, block: [42, 7.5, 16] }, top: 105,
};
export const onCard = (a, b) => { const c = D.card, z0 = -b * Math.sin(c.lean); return [c.x + a * Math.cos(c.yaw) + z0 * Math.sin(c.yaw), c.foot + b * Math.cos(c.lean), c.z - a * Math.sin(c.yaw) + z0 * Math.cos(c.yaw)]; };
/** Outlines [z, y]: the side cheeks, and the carriage. */
export const cheekShape = (r = D.cheek.r, f = D.cheek.front, b = D.hood.back) => { const p = [[f, 13], [f, 47]]; for (let a = -6; a <= 176; a += 7) { const q = polar(ROTOR, r, a); p.push([q.z, q.y]); } p.push([b, 58], [b, 13]); return p; };
export const slope = (d, t) => [NUM.z + d * Math.cos(D.carriage.tilt * RAD) - t * Math.sin(D.carriage.tilt * RAD), NUM.y + d * Math.sin(D.carriage.tilt * RAD) + t * Math.cos(D.carriage.tilt * RAD)];          // point of the window plate: d out from the wheels' axis, t up the slope
export const carriageShape = () => { const C = D.carriage, up = slope(C.plate + 1.6, 11.5), down = slope(C.plate + 1.6, -12.5); return [[C.z[0], C.y[0]], [C.z[1], C.y[0]], [C.z[1], down[1] - 1], down, up, [C.z[0], C.y[1]], [C.z[0], 38.2], [C.z[0] + 1.6, 36.8], [C.z[0] + 1.6, 33.4], [C.z[0], 32]]; };          // the notch at the back lets the noses of the hammers past
const c = D.card, corners = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => onCard(a * c.w / 2, b * c.h)), [bw, bh, bd] = c.block, foot = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, d]) => [c.x + a * bw / 2 * Math.cos(c.yaw) + d * bd / 2 * Math.sin(c.yaw), c.z - a * bw / 2 * Math.sin(c.yaw) + d * bd / 2 * Math.cos(c.yaw)]), span = (l) => [Math.min(...l), Math.max(...l)];

export default defineSheet({
  id: 'calc', title: '手搖計算機', sub: '撥好數字、搖一圈就加一次；滿十進一，全靠一支會側滑的銷', unit: 'mm', grid: 20,
  bounds: { x: [span(corners.map((q) => q[0]))[0], D.crank.x[1]], y: [0, D.top], z: [D.base.z[0], 69] },
  palette: [
    { key: 'lacquer', name: '墨綠烤漆', hex: '#1f3a31' }, { key: 'nickel', name: '霧面鍍鎳', hex: '#c9ccc8' }, { key: 'brass', name: '黃銅', hex: '#c39a4a' }, { key: 'steel', name: '鋼', hex: '#7f868d' },
    { key: 'ivory', name: '數字輪', hex: '#f1ead9' }, { key: 'copper', name: '進位銷', hex: '#c8623a' }, { key: 'wood', name: '桃花心木', hex: '#6d3a26' }, { key: 'paper', name: '題目卡', hex: '#f3ead8' }, { key: 'ink', name: '墨線', hex: '#17181a' },
  ],
  notes: ['撥桿往前撥幾格，轉子上就伸出幾支銷', '搖一圈：伸出的銷把數字輪推過同樣的格數', '數字輪由 9 到 0 時，凸角推動小鎚，下一位的進位銷被擠進齒輪平面，多推一格', '滑架往右移一格，就是乘以十', '搖幾圈就是乘多少，左邊的窗口會數圈數'],
  views: { front, side, top },
});
function card(p, view) { const q = view === 'front' ? (v) => [v[0], v[1]] : view === 'side' ? (v) => [v[2], v[1]] : (v) => [v[0], -v[2]]; if (view === 'top') { p.shape(foot.map(([x, z]) => [x, -z]), { f: 'wood' }).shape(corners.map(q), { f: 'paper' }); return; } const [a, b] = span(foot.map((f) => f[view === 'front' ? 0 : 1])); p.shape(corners.map(q), { f: 'paper' }).rect(a, 0, b, bh, { f: 'wood' }); }
const B = D.base, K = D.cheek, C = D.carriage, cu = carriageShape();
function front(p) {
  card(p, 'front'); for (const x of [B.x[0] + 12, B.x[1] - 12]) p.rect(x - 6, 0, x + 6, 2.5, { f: 'ink' }); p.rect(B.x[0], B.y[0], B.x[1], B.y[1], { f: 'wood' }, 2);
  p.rect(K.left[0], 13, K.right[1], 100, { f: 'lacquer' }).rect(K.left[0], 60, K.left[1], D.top, { f: 'lacquer' }, 1.5).rect(K.right[0], 60, K.right[1], D.top, { f: 'lacquer' }, 1.5).rect(K.left[1], 53, K.right[0], 99, { f: 'nickel' }); for (let j = 0; j < SET; j++) p.rect(X(j) + D.slot[0], 56, X(j) + D.slot[1], 97, { f: 'ink' });
  p.rect(D.crank.x[0], ROTOR.y - 9, D.crank.x[0] + 6.5, ROTOR.y + 9, { f: 'nickel' }).rect(D.crank.x[0] + 6.5, ROTOR.y - D.crank.arm - 6, D.crank.x[0] + 11, ROTOR.y + 6, { f: 'nickel' }, 2).rect(D.crank.x[0] + 11, ROTOR.y - D.crank.arm - D.crank.grip, D.crank.x[1], ROTOR.y - D.crank.arm + D.crank.grip, { f: 'wood' }, 3);
  p.rect(C.x[0], C.y[0], C.x[1], C.y[1], { f: 'nickel' }, 1.5); for (let j = 0; j < 11; j++) p.rect(X(j) - 5.8, 33.5, X(j) - 1.2, 40.5, { f: 'ivory', w: 0.5 }); for (let j = 0; j < 4; j++) p.rect(XC(j) - 5.8, 33.5, XC(j) - 1.2, 40.5, { f: 'ivory', w: 0.5 }); p.circle(BELL, 37, 8.5, { f: 'brass' });
  p.rect(C.x[1], NUM.y - 2, 71, NUM.y + 2, { f: 'nickel' }).rect(70, NUM.y - D.wing.r, D.wing.x[0], NUM.y + D.wing.r, { f: 'nickel' }, 2).rect(-137, NUM.y - 2, C.x[0], NUM.y + 2, { f: 'nickel' }).rect(D.wing.x[1], NUM.y - D.wing.r, -136, NUM.y + D.wing.r, { f: 'nickel' }, 2);
  p.dim([B.x[0], 0], [B.x[1], 0], '216 mm', -14).dim([-138, 0], [-138, D.top], '105 mm', -58).note([X(3), 86], [30, 122], '七根撥桿，一格一個數字').note([BELL, 40], [-60, 122], '結果超出位數會響鈴').note([90, ROTOR.y - 35], [96, 90], '搖柄');
}
function side(p) {
  card(p, 'side'); for (const z of [B.z[0] + 10, B.z[1] - 10]) p.rect(z - 6, 0, z + 6, 2.5, { f: 'ink' }); p.rect(B.z[0], B.y[0], B.z[1], B.y[1], { f: 'wood' }, 2); for (const [a, b] of [[41, 44], [60, 62.4]]) p.rect(a, 13, b, 15.6, { f: 'nickel' }); p.shape(cheekShape(), { f: 'lacquer' }).circle(NUM.z, NUM.y, NUM.drum, { f: 'ivory' }).shape(cu, { f: 'nickel' }); { const q = Array.from({ length: 13 }, (_, i) => { const a = i * 15 * RAD; return slope(D.carriage.plate + 1.6 + 5.6 * Math.sin(a), 8.5 * Math.cos(a)); }); p.shape(q, { f: 'brass' }).rect(C.z[1], 21.2, 64, 24.8, { f: 'brass' }).rect(63.4, 18.8, 69, 27.2, { f: 'brass' }, 2); } p.circle(ROTOR.z, ROTOR.y, 9, { f: 'nickel' });
  for (const r of [ROTOR.tip, ROTOR.lever]) p.circle(ROTOR.z, ROTOR.y, r, { s: 'nickel', w: 0.4, dash: [2, 2] }); p.circle(NUM.z, NUM.y, D.wing.r, { f: 'nickel' });
  p.dim([B.z[0], 0], [B.z[1], 0], '126 mm', -14).note([ROTOR.z + 20, ROTOR.y + 20], [40, 118], '轉子半徑 28.3').note([50, 36], [70, 80], '滑架：移位、歸零');
}
function top(p) {
  card(p, 'top'); p.rect(B.x[0], -B.z[1], B.x[1], -B.z[0], { f: 'wood' }, B.r); p.rect(K.left[0], -K.front - 3.4, K.right[1], 55, { f: 'lacquer' }, 3).rect(K.left[1], -29, K.right[0], 28, { f: 'nickel' }); for (let j = 0; j < SET; j++) p.rect(X(j) + D.slot[0], -26, X(j) + D.slot[1], 26, { f: 'ink' });
  p.rect(D.crank.x[0], -ROTOR.z - 9, D.crank.x[0] + 6.5, -ROTOR.z + 9, { f: 'nickel' }).rect(D.crank.x[0] + 6.5, -ROTOR.z - 6, D.crank.x[0] + 11, -ROTOR.z + 6, { f: 'nickel' }).rect(D.crank.x[0] + 11, -ROTOR.z - D.crank.grip, D.crank.x[1], -ROTOR.z + D.crank.grip, { f: 'wood' }, 3);
  p.rect(C.x[0], -C.z[1], C.x[1], -C.z[0], { f: 'nickel' }, 1.5).rect(C.x[1], -NUM.z - 2, 71, -NUM.z + 2, { f: 'nickel' }).rect(70, -NUM.z - 2, D.wing.x[0], -NUM.z + 2, { f: 'nickel' }).rect(-137, -NUM.z - 2, C.x[0], -NUM.z + 2, { f: 'nickel' }).rect(D.wing.x[1], -NUM.z - 2, -136, -NUM.z + 2, { f: 'nickel' }).circle(BELL, -47, 8.5, { f: 'brass' }).rect(BELL - 1.8, -64, BELL + 1.8, -C.z[1], { f: 'brass' }).rect(BELL - 4.2, -69, BELL + 4.2, -63.4, { f: 'brass' }, 2);
}
