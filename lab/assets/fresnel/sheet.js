// 菲涅耳燈塔透鏡: six glass panels (optics.js) round an oil lamp, turned by a falling weight (train.js). Every size is in D, O or G.
// Centimetres. y = 0 is the floor, front = +z. Panels stand at 0°, 60°, 120°… from +x, so a rib is in the middle of the front view.
import { defineSheet } from '../../kit/sheet.js';
import { O, HALF, outline, UP, DOWN, TOP, BOTTOM } from './optics.js';
import { G, SHAFT } from './train.js';

export const D = {
  F: 132,                                                     // height of the flame
  plinth: { w: 66, h: 9 }, floor: 9.4, column: { at: 27.6, r: 2.7, y: [9, 75.6] }, top: { w: 68, y: [75.6, 82] },
  track: { r: [16.4, 21.4], y: [82, 84] }, gear: { y: [87.8, 90.4], hole: 12 }, table: { r: 25.4, y: [90.4, 93.2] },
  rib: { t: 1, in: 0.7, out: 0.6 }, edging: 0.35, clear: 0.12, base: { y: [98.4, 100.6] }, crown: { y: [176.3, 178.6] }, cowl: { r: 9.6, y: [178.6, 194] }, finial: 199,
  lamp: { column: 3.4, tank: { r: 8, y: [103, 112] }, burner: { r: 4.4, y: [122, 128.6] }, chimney: { r: 4.1, y: [128.8, 172] } },
  weight: { x: -19, z: -4, r: 5, h: 15, top: 46 }, plates: { z: [-9.4, 8.4], t: 0.7 },
};
const c30 = Math.cos(HALF), up = outline(UP), down = outline(DOWN), prof = (o, k = 1, e = 0) => [...down[o].map(([x, y]) => [x / k + e, D.F - y]).reverse(), ...up[o].map(([x, y]) => [x / k + e, D.F + y])], both = (P) => [...P, ...P.map(([x, y]) => [-x, y]).reverse()];
export const HEX = { base: (down.out.at(-1)[0] + 0.6) / c30, crown: (up.out.at(-1)[0] + 0.8) / c30 };

export default defineSheet({
  id: 'fresnel', title: '菲涅耳燈塔透鏡', sub: '第四等旋轉透鏡，焦距 25 公分：每一圈稜鏡的角度都由折射定律算出', unit: 'cm', grid: 20,
  bounds: { x: [-34, 34], y: [0, D.finial], z: [-34.4, 35.4] },
  palette: [
    { key: 'glass', name: '冕牌玻璃', hex: '#bcdcd0' }, { key: 'brass', name: '黃銅', hex: '#c99a3e' }, { key: 'enamel', name: '墨綠琺瑯鑄鐵', hex: '#23433a' }, { key: 'iron', name: '熟鐵', hex: '#4a4f52' },
    { key: 'flame', name: '火焰', hex: '#ffb04a' }, { key: 'glow', name: '光束', hex: '#fff0c2' }, { key: 'weight', name: '鉛錘', hex: '#6d7074' }, { key: 'tile', name: '石板', hex: '#b9b3a5' }, { key: 'pane', name: '櫃玻璃', hex: '#dfe6e0' },
  ],
  notes: ['中間 8 圈折射，上 7 下 3 圈全反射', '六面透鏡：轉一圈閃六次', '重錘每降 1.26 公分，透鏡轉一圈', '齒輪總比 1：30，滾輪架轉半速', '一面是門，打開可以點燈、剪燈芯'],
  views: { front, side, top },
});

function pedestal(p, legs, rolls) {
  const C = D.column, P = D.plinth, T = D.top; p.rect(-P.w / 2, 0, P.w / 2, P.h, { f: 'enamel' }, 1).line([[-P.w / 2, 3.4], [P.w / 2, 3.4]], { w: 1 }).rect(-C.at, C.y[0], C.at, C.y[1], { f: 'pane' }).rect(-C.at + 2.6, C.y[0], C.at - 2.6, C.y[0] + 1, { f: 'tile' });
  for (const s of [-1, 1]) p.rect(s * C.at - 2, C.y[0], s * C.at + 2, C.y[1], { f: 'enamel' }, 1).rect(s * C.at - 2.9, C.y[0], s * C.at + 2.9, 11, { f: 'enamel' }, 0.5).rect(s * C.at - 2.9, 73.6, s * C.at + 2.9, C.y[1], { f: 'enamel' }, 0.5).rect(s * C.at - 3.3, 40, s * C.at + 3.3, 43, { f: 'brass' }, 1);
  p.rect(-T.w / 2, T.y[0] + 4.8, T.w / 2, T.y[1], { f: 'enamel' }, 0.6).rect(-T.w / 2 + 1.2, T.y[0], T.w / 2 - 1.2, T.y[0] + 4.8, { f: 'enamel' }).rect(-D.lamp.column, T.y[1], D.lamp.column, D.base.y[0], { f: 'brass' }).rect(-D.track.r[1], D.track.y[0], D.track.r[1], D.track.y[1], { f: 'iron' }).rect(-22.1, 85.2, 22.1, 86.6, { f: 'iron' });
  for (const [x, k] of rolls) p.ellipse(x, D.track.y[1] + G.roller.r, G.roller.r * k + 1.1 * (1 - k), G.roller.r, { f: 'brass' });
  p.rect(-24.4, D.gear.y[0], 24.4, D.gear.y[1], { f: 'brass' }).rect(-D.table.r, D.table.y[0], D.table.r, D.table.y[1], { f: 'enamel' }, 1); for (const x of legs) p.rect(x - 0.9, D.table.y[1], x + 0.9, D.base.y[0], { f: 'brass' });
}
function lens(p, k) {   // k: 1 = panel edge on, cos 30° = rib edge on
  const O2 = both(prof('out', k, 0.6 / k)); p.shape(O2, { f: 'glass' }).rect(-HEX.base * c30 / k, D.base.y[0], HEX.base * c30 / k, D.base.y[1], { f: 'brass' }).rect(-HEX.crown * c30 / k, D.crown.y[0], HEX.crown * c30 / k, D.crown.y[1], { f: 'brass' });
  const [a, b] = D.cowl.y, r = D.cowl.r; p.rect(-r, a, r, a + 0.9, { f: 'brass' }); for (const x of [-8.7, -7.5, -4.35, 0, 4.35, 7.5, 8.7]) p.rect(x - 0.5, a + 0.9, x + 0.5, 183, { f: 'brass' }); p.rect(-r - 0.5, 183, r + 0.5, 184.4, { f: 'brass' }, 0.4);
  p.path([['M', 0.4 - r, 184.4], ['C', -r, 190, -4.5, 192.8, -2.6, 193.6], ['L', 2.6, 193.6], ['C', 4.5, 192.8, r, 190, r - 0.4, 184.4], ['Z']], { f: 'brass' }).rect(-1.2, 193.6, 1.2, 196, { f: 'brass' }).circle(0, D.finial - 1.9, 1.75, { f: 'brass' });
}
function front(p) {
  pedestal(p, [-17.3, 0, 17.3], [[-19, 0], [-13.4, 0.7], [0, 1], [13.4, 0.7], [19, 0]]); lens(p, 1);
  // two panels turned 30° away: their rings look like ellipses
  for (const s of [-1, 1]) { for (const r of [O.bull, ...O.rings.slice(0, 3)]) p.ellipse(s * 14.4, D.F, r * 0.5, r, { s: 'enamel', t: 0.18 }); }
  p.rect(-0.7, D.base.y[1], 0.7, D.crown.y[0], { f: 'brass' }).circle(0, D.F, 2.2, { f: 'flame' });
  p.circle(...G.a1, 12, { f: 'brass' }).circle(...G.a2, 12, { s: 'brass', t: 1.2 }).circle(...G.a3, 5.4, { f: 'brass' }).rect(D.weight.x - D.weight.r, D.weight.top - D.weight.h, D.weight.x + D.weight.r, D.weight.top, { f: 'weight' }, 1).rect(-11.7, 41.4, -4.3, 42.6, { f: 'iron' }).circle(-11, 42, 1.5, { f: 'enamel' }).rect(SHAFT[0] - 0.8, G.a3[1], SHAFT[0] + 0.8, 90.4, { f: 'iron' });
  p.dim([-34, 0], [-34, D.F], '火焰 132', 10).dim([-D.plinth.w / 2, 0], [D.plinth.w / 2, 0], '66 cm', -9).note([20, D.F + 34], [44, D.F + 44], '全反射稜鏡').note([24, D.F + 12], [44, D.F + 16], '折射稜鏡').note([14.4, D.F], [44, D.F - 8], '牛眼').note([22, 89], [46, 96], '齒圈 120 齒').note([D.weight.x, 38], [-46, 30], '重錘').note([-5, 42], [46, 40], '機芯');
}
function side(p) {
  pedestal(p, [-20, -10, 10, 20], [[-19, 0], [-13.4, 0.7], [0, 1], [13.4, 0.7], [19, 0]]); lens(p, c30); for (const r of [O.bull, ...O.rings.slice(0, 4)]) p.circle(0, D.F, r, { s: 'enamel', t: 0.2 }); const f = up.out.map(([x, y]) => [x * Math.tan(HALF), D.F + y]), g = down.out.map(([x, y]) => [x * Math.tan(HALF), D.F - y]); for (const s of [-1, 1]) p.line([...g.map(([a, b]) => [s * a, b]).reverse(), ...f.map(([a, b]) => [s * a, b])], { s: 'brass', t: 1.2 });
  p.circle(0, D.F, 1.2, { f: 'flame' }).dim([-D.plinth.w / 2, 0], [D.plinth.w / 2, 0], '66 cm', -9).dim([34, D.F - BOTTOM], [34, D.F + TOP], '玻璃 75', -8);
}
function top(p) {
  const P = D.plinth, T = D.top, hex = (r) => Array.from({ length: 6 }, (_, i) => [r * Math.cos(HALF + i * Math.PI / 3), r * Math.sin(HALF + i * Math.PI / 3)]), rb = (up.out[1][0]) / c30 + 0.6;
  p.rect(-T.w / 2, -T.w / 2, T.w / 2, T.w / 2, { f: 'enamel' }, 1).circle(SHAFT[0], -SHAFT[1], 4.4, { f: 'brass' }).circle(0, 0, D.table.r, { f: 'enamel' }).shape(hex(rb), { f: 'glass' }).shape(hex((up.out[3][0] + 1) / c30), { s: 'brass', t: 0.4 }).shape(hex(HEX.crown), { f: 'brass' }).circle(0, 0, D.cowl.r, { f: 'brass' }).circle(0, 0, 2.2, { f: 'brass' });
  for (let i = 0; i < 6; i++) { const a = HALF + i * Math.PI / 3; p.line([[HEX.crown * Math.cos(a), HEX.crown * Math.sin(a)], [rb * Math.cos(a), rb * Math.sin(a)]], { s: 'brass', t: 1 }); }
  p.note([SHAFT[0], -SHAFT[1]], [44, -40], '立軸小齒輪 20 齒'); void P;
}
