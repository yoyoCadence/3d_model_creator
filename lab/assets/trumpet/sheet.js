// Three views of the trumpet on its stand, from the same lines as the model. h, v in mm.
import { defineSheet } from '../../kit/sheet.js';
import { D, Y, VX, XE, TAIL, LOOP, LEG, lead, bell, pipe, length, range } from './size.js';
export * from './size.js';
const B = D.base, BR = { s: 'brass' }, RT = D.bore + 0.45, DZ = { y0: 22, y1: 62, z0: 130, z1: 64 };
const PJ = { front: (p) => [p[0], p[1]], side: (p) => [p[2], p[1]], top: (p) => [p[0], -p[2]] };
const pipes = (k, f) => { const J = PJ[f], T = (P, t, s = 'brass') => k.line(P.map(J), { s, t }); T(lead(), 2 * RT + 0.8); LOOP.forEach((P) => T(P, 2 * RT + 1)); T(TAIL.slice(0, -40), 2 * RT + 1); };
const valves = (k, f) => { const at = f === 'side' ? [0] : VX; for (const x of at) { k.rect(x - 10, Y + D.seat - 7, x + 10, Y + D.crown + 3, { f: 'nickel' }); k.rect(x - 11.4, Y + D.crown - 6, x + 11.4, Y + D.crown + 1, { f: 'nickel' }); k.rect(x - 11.4, Y + D.seat - 3, x + 11.4, Y + D.seat + 4, { f: 'nickel' }); k.rect(x - 2.2, Y + D.crown, x + 2.2, Y + D.button, { f: 'nickel' }); k.rect(x - 8.2, Y + D.button + 1.4, x + 8.2, Y + D.button + 5, { f: 'pearl' }); } };
const flare = (c, sg) => { const S = range(40, (i) => 230 * (1 - i / 39) ** 1.7); return [...S.map((s) => [XE - s, c + bell(s) + 0.5]), ...S.slice().reverse().map((s) => [XE - s, c - bell(s) - 0.5])].map(([x, y]) => [x, sg * y]); };
const mouth = (c) => [[0, 8], [0, 12.4], [2.7, 13.6], [7, 12.4], [10.5, 12.3], [15, 11.5], [20, 9.6], [25, 7.3], [31, 5.8], [34, 6.6], [40, 5], [63, 5], [63, 7.6], [97, 7]].flatMap(([x, r]) => [[D.rim + x, c + r]]).concat([[97, 7], [63, 7.6], [63, 5], [40, 5], [34, 6.6], [31, 5.8], [25, 7.3], [20, 9.6], [15, 11.5], [10.5, 12.3], [7, 12.4], [2.7, 13.6], [0, 12.4], [0, 8]].map(([x, r]) => [D.rim + x, c - r]));
const base = (k, a, b) => { k.shape([[a, 0], [a, 7], [a + 2.4, 11], [a + 4, 15], [a + 9, B.h], [b - 9, B.h], [b - 4, 15], [b - 2.4, 11], [b, 7], [b, 0]], { f: 'wood' }); };
function front(k) {
  base(k, ...B.x); for (const [x] of [[142], [-158]]) { k.rect(x - 3.6, B.h, x + 3.6, Y - 8, { f: 'nickel' }); k.rect(x - 5, Y - 9, x + 5, Y + 6, { f: 'nickel' }); }
  k.rect(-244, B.h, 244, DZ.y1 + 1, { f: 'paper' }); pipes(k, 'front'); valves(k, 'front'); k.shape(flare(D.top, 1), { f: 'brass' }); k.shape(mouth(D.top), { f: 'silver' }); for (const x of [-88, 94]) k.rect(x - 2.4, D.top - 4, x + 2.4, D.top + 4, { f: 'nickel' }); k.line([[-126, Y + 12], [-126, D.top - 5]], { s: 'nickel', t: 3.6 }); k.line([[49, D.top + 6], [51, D.top + 13], [59, D.top + 20], [69, D.top + 19.5], [74, D.top + 12.5]], { s: 'nickel', t: 3.4 });
  k.dim([D.rim, 0], [XE, 0], '全長 ' + Math.round(XE - D.rim), -30); k.dim([XE + 14, D.top - D.bellR], [XE + 14, D.top + D.bellR], '口徑 123', -20); k.note([-60, D.top + 40], [-190, 262], '管子拉直是 1480'); k.note([VX[0], Y + D.button + 5], [60, 262], '活塞往下走 16.5');
}
function side(k) {
  k.shape([[B.z[0], 0], [B.z[0], 7], [B.z[0] + 4, 15], [B.z[0] + 9, B.h], [DZ.z1, B.h], [DZ.z1, DZ.y1 + 1], [DZ.z1 + 3, DZ.y1], [DZ.z0 + 3, DZ.y0], [B.z[1] - 5, B.h], [B.z[1] - 4, 15], [B.z[1], 7], [B.z[1], 0]], { f: 'wood' }); k.rect(-3.6, B.h, 3.6, Y - 6, { f: 'nickel' }); k.rect(-13, B.h, 13, B.h + 3, { f: 'nickel' });
  k.circle(D.bellZ, D.top, D.bellR + 1, { f: 'brass' }); pipes(k, 'side'); valves(k, 'side'); k.circle(D.leadZ, D.top, 13.6, { f: 'silver' }); k.line([[D.leadZ + 1, D.top + 5], [D.leadZ + 4, D.top + 20]], { s: 'nickel', t: 3.6 });
}
function top(k) {
  k.shape([[B.x[0], -B.z[0]], [B.x[1], -B.z[0]], [B.x[1], -B.z[1]], [B.x[0], -B.z[1]]], { f: 'wood' }); k.rect(-244, -DZ.z0 - 3, 244, -DZ.z1, { f: 'paper' }); pipes(k, 'top'); for (const x of VX) { k.circle(x, 0, 11.4, { f: 'nickel' }); k.circle(x, 0, 7.4, { f: 'pearl' }); } k.shape(flare(D.bellZ, -1), { f: 'brass' }); k.shape(mouth(-D.leadZ), { f: 'silver' }); for (const x of [-88, 94]) k.rect(x - 1.8, -D.leadZ, x + 1.8, -D.bellZ, { f: 'nickel' });
}
void pipe; void length; void LEG;
export default defineSheet({
  id: 'trumpet', title: '小號', sub: '按活塞，空氣就多繞一段路', unit: 'mm', grid: 50, layout: 'long',
  bounds: { x: [D.rim, B.x[1]], y: [-2.4, D.top + D.bellR + 1.25], z: [B.z[0], B.z[1]] },
  palette: [{ key: 'brass', name: '上漆黃銅', hex: '#d9a441' }, { key: 'nickel', name: '白銅', hex: '#b9bcbb' }, { key: 'silver', name: '鍍銀吹嘴', hex: '#d5d9dc' }, { key: 'pearl', name: '珠母按鈕', hex: '#efece2' }, { key: 'wood', name: '胡桃木座', hex: '#5f3a23' }, { key: 'paper', name: '音高看板', hex: '#f0e6cd' }],
  notes: ['管長＝聲速 ÷（2 × 降 B 的頻率）＝1480 公釐', '第一、二、三活塞多 181、88、280 公釐', '口徑 123、管內徑 11.65，照市售規格', '其他外形尺寸是估計'],
  views: { front, side, top },
});
