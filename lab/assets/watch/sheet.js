// 懷錶: an open-face pocket watch on an arched stand. Every size is in D (case, stand), S (escape.js) or G (train.js). Millimetres.
// y = 0 is the underside of the stand, front (the dial) = +z. The movement is built as seen from the back: its x runs to the world's -x, its z to the world's -z.
import { defineSheet } from '../../kit/sheet.js';
import { AT } from './train.js';

export const D = {
  at: { y: 47.5, z: 1.75 },                                                 // centre of the watch; world z of the dial side of the main plate
  plate: 21.3, dial: { r: 20.9, sub: 5.5, z: -1.5 }, case: { r: 25.1, z: [-1.3, 6.4] }, bezel: 24.3, lid: { r: 24.3, top: 9.2 }, glass: -4.5,
  pendant: { r: 3, y: [24.4, 28.2] }, crown: { r: 3.9, y: [28.6, 33.2] }, bow: { w: 8.4, h: 7.6, y: 33.6, r: 1.25 },
  base: { w: 88, d: 58, h: 10, r: 27 }, arch: { x: 34, y: 62, r: 1.45 }, top: 101,
  hand: { hour: 10.6, minute: 17.4, second: 4.7 },
};
const Y = D.at.y, X = (p) => -p[0];

export default defineSheet({
  id: 'watch', title: '機械懷錶', sub: '每小時一萬八千擺，槓桿式擒縱；輪齒怎麼推寶石由接觸計算決定', unit: 'mm', grid: 10,
  bounds: { x: [-44, 44], y: [0, D.top], z: [-29, 29] },
  palette: [
    { key: 'gold', name: '黃金殼', hex: '#d3a64a' }, { key: 'enamel', name: '白琺瑯面', hex: '#f4efe2' }, { key: 'ink', name: '羅馬數字', hex: '#1d1c1e' }, { key: 'blue', name: '燒藍鋼', hex: '#27408f' },
    { key: 'nickel', name: '洋銀夾板', hex: '#cfcabd' }, { key: 'brass', name: '黃銅輪', hex: '#c79a46' }, { key: 'ruby', name: '紅寶石', hex: '#c2274b' }, { key: 'walnut', name: '胡桃木', hex: '#54331f' }, { key: 'iron', name: '黑鐵', hex: '#33363a' },
  ],
  notes: ['擺輪每秒來回 2.5 次，每次讓擒縱輪走一齒', '發條盒 78／12、80／10、75／10、80／8', '秒針一分鐘、分針一小時、時針十二小時', '後蓋在左側開，看得到整個機芯', '夾板可以拿掉，慢動作看擒縱'],
  views: { front, side, top },
});

function stand(p, side) {
  const B = D.base, A = D.arch, w = (side ? B.d : B.w) / 2; const E = [[-0.8, 0], [0, 0.8], [0, 3], [-0.7, 3.8], [-0.9, 5], [-2.2, 6.6], [-2.4, 7.4], [-2, 8], [-2, 9.2], [-2.9, 10]]; p.shape([...E.map(([x, y]) => [w + x, y]), ...[...E].reverse().map(([x, y]) => [-w - x, y])], { f: 'walnut' }).line([[-w + 2.4, 7.4], [w - 2.4, 7.4]], { w: 1 });
  if (side) { p.rect(-A.r, B.h, A.r, A.y + A.x + A.r, { f: 'iron' }).rect(-3.2, B.h, 3.2, B.h + 2.2, { f: 'gold' }, 0.6).circle(0, D.top - 2.2, 2.2, { f: 'gold' }); return; }
  const arc = Array.from({ length: 41 }, (_, i) => [A.x * Math.cos(i / 40 * Math.PI), A.y + A.x * Math.sin(i / 40 * Math.PI)]); p.line([[A.x, B.h], ...arc, [-A.x, B.h]], { s: 'iron', t: A.r * 2 }); for (const s of [-1, 1]) p.rect(s * A.x - 3.2, B.h, s * A.x + 3.2, B.h + 2.2, { f: 'gold' }, 0.6);
  p.circle(0, D.top - 2.2, 2.2, { f: 'gold' }).line([[0, A.y + A.x - 1], [0, Y + D.bow.y + D.bow.h - 2.6]], { s: 'iron', t: 1.8 });
}
function front(p) {
  stand(p, false); const c = D.crown, b = D.bow, d = D.dial;
  p.line(Array.from({ length: 61 }, (_, i) => { const a = -0.62 + i / 60 * (Math.PI + 1.24); return [b.w * Math.cos(a), Y + b.y + b.h * Math.sin(a)]; }), { s: 'gold', t: b.r * 2 });
  p.rect(-D.pendant.r, Y + D.pendant.y[0] - 1, D.pendant.r, Y + D.pendant.y[1], { f: 'gold' }).rect(-c.r, Y + c.y[0], c.r, Y + c.y[1], { f: 'gold' }, 1).circle(0, Y, D.case.r, { f: 'gold' }).circle(0, Y, d.r - 0.4, { f: 'enamel' }).circle(0, Y, 18.6, { t: 0.16 }).circle(0, Y, 17.7, { t: 0.16 }).circle(0, Y - 9, d.sub, { t: 0.2 });
  for (let i = 0; i < 12; i++) { if (i === 6) continue; const a = i / 12 * 2 * Math.PI, u = [Math.sin(a), Math.cos(a)]; p.line([[u[0] * 12.6, Y + u[1] * 12.6], [u[0] * 16.8, Y + u[1] * 16.8]], { s: 'ink', t: 1.1 }); }
  const hand = (deg, l, t, o = 0) => { const a = deg * Math.PI / 180; p.line([[0, Y + o], [l * Math.sin(a), Y + o + l * Math.cos(a)]], { s: 'blue', t }); }; hand(304.8, D.hand.hour, 1.1); hand(57.6, D.hand.minute, 0.8); hand(216, D.hand.second, 0.35, -9); p.circle(0, Y, 1.2, { f: 'blue' });
  p.dim([-D.case.r, Y - 25], [D.case.r, Y - 25], '50 mm', -5).dim([44, 0], [44, D.top], '101 mm', -8).note([14, Y + 12], [48, Y + 26], '白琺瑯、羅馬數字').note([3, Y - 11], [48, Y - 14], '小秒針').note([3.6, Y + 31], [48, Y + 44], '龍頭：上發條、撥針').note([-30, 5], [-58, 16], '胡桃木座');
}
function side(p) {
  stand(p, true); const z = (l) => D.at.z - l, C = D.case, b = D.bow, S = [[C.z[0], D.bezel], [-3.4, 22.6], [-3.9, 14], [D.glass, 0]], L = [[C.z[1], D.lid.r], [7.6, 24], [8.4, 22], [9, 14], [D.lid.top, 0]], mid = [[-1.3, 23.9], [0.6, 25], [2.6, 25.1], [4.8, 24.9], [6.4, 23.9]];
  const h = (P) => [...P.map(([l, r]) => [z(l), Y + r]), ...[...P].reverse().map(([l, r]) => [z(l), Y - r])]; p.rect(z(2.8) - b.r, Y + 27, z(2.8) + b.r, Y + b.y + b.h + b.r, { f: 'gold' }, 1).rect(z(2.8) - D.pendant.r, Y + 23, z(2.8) + D.pendant.r, Y + D.pendant.y[1], { f: 'gold' }).rect(z(2.8) - D.crown.r, Y + D.crown.y[0], z(2.8) + D.crown.r, Y + D.crown.y[1], { f: 'gold' }, 1);
  p.shape(h(S), { f: 'enamel' }).shape(h(L), { f: 'gold' }).shape(h(mid), { f: 'gold' }).dim([z(D.glass), Y - 26], [z(D.lid.top), Y - 26], '13.7', 5).note([z(9), Y + 8], [-30, Y + 20], '後蓋');
}
function top(p) { const B = D.base, o = []; const r = B.r; for (const [cx, cz, a0] of [[B.w / 2 - r, B.d / 2 - r, 0], [-B.w / 2 + r, B.d / 2 - r, 90], [-B.w / 2 + r, -B.d / 2 + r, 180], [B.w / 2 - r, -B.d / 2 + r, 270]]) for (let i = 0; i <= 12; i++) { const a = (a0 + i * 7.5) * Math.PI / 180; o.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); }
  p.shape(o, { f: 'walnut' }).rect(-D.case.r, -D.at.z - D.lid.top * -1 - 0, D.case.r, -(D.at.z - D.glass), { f: 'gold' }, 1).rect(-D.arch.x - 1.4, -1.4, D.arch.x + 1.4, 1.4, { f: 'iron' }).circle(0, 0, 2.2, { f: 'gold' }); void X; void AT; }
