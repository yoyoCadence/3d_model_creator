// 機械節拍器: a wind-up pyramid metronome. Sizes in size.js, the works in works.js. Millimetres. Front (the scale) = +z, the key on the object's left (+x).
import { defineSheet } from '../../kit/sheet.js';
import { A, D, LEAN, MARKS, POINT, TILT, Z, half, leaned, toWorld } from './size.js';
import { BARREL, E, PLACES, WHEEL } from './works.js';
export { D };
const B = D.body, S = D.strip, X0 = S.x - S.w / 2, X1 = S.x + S.w / 2, H = D.height, F = (x, y, z) => toWorld([x, y, z]), KEY = F(0, BARREL[1], BARREL[2]);
const inner = Z.face - D.cover, back = leaned([0, 80, Z.face])[2];

export default defineSheet({
  id: 'metronome', title: '機械節拍器', sub: '發條推動，四十到二百零八拍；刻度的位置由擺錘的公式與擒縱的模擬算出', unit: 'mm', grid: 20,
  bounds: { x: [-D.base / 2, X1], y: [0, H], z: [leaned([0, D.lower, Z.face])[2] - 0.5, D.base / 2] },
  palette: [
    { key: 'case', name: '桃花心木、亮光漆', hex: '#653019' }, { key: 'deep', name: '木料暗處', hex: '#3f1c10' }, { key: 'brass', name: '黃銅', hex: '#d6a448' }, { key: 'ivory', name: '米白刻度板', hex: '#efe6d0' },
    { key: 'ink', name: '印刷黑', hex: '#2a211b' }, { key: 'steel', name: '彈簧鋼', hex: '#b9bec4' }, { key: 'blue', name: '燒藍螺絲', hex: '#27408f' }, { key: 'pale', name: '淺色木條', hex: '#d3ab70' },
  ],
  notes: ['滑塊往上移，擺得慢：40 拍在最上面，208 拍在最下面', `正面向後傾 ${(TILT * 180 / Math.PI).toFixed(1)} 度，擺桿在同一個斜面裡擺`, `擒縱輪兩排各 ${E.teeth} 齒，錯開半齒，輪流穿過圓盤的缺口`, '前蓋拿下來，靠在背後', '木條塞到腳下，左右兩拍就不一樣長'],
  views: { front, side, top },
});

function plinth(p, w = D.base / 2) { const o = [[0, 5], [0, 11.2], [-1.3, 12.1], [-1.4, 13], [-1.9, 14.2], [-4.6, 15.9], [-5.8, 17.2], [-7, 18]]; p.shape([...o.map(([a, y]) => [w + a, y]), ...o.slice().reverse().map(([a, y]) => [-w - a, y])], { f: 'case' }).line([[-w + 1.4, 12.6], [w - 1.4, 12.6]], { w: 0.8 }); for (const s of [-1, 1]) p.rect(s * D.feet.at - 7.4, 0, s * D.feet.at + 7.4, 5, { f: 'brass' }, 2); }
function cap(p) { const a = B.a1, o = [[0, 205], [0.8, 205.7], [2.9, 207.6], [3.2, 208], [3.2, 210.2], [1.5, 211.4], [-3, 213.1], [-8, 214.6], [-14, 216.4], [-14.2, 217]]; p.shape([...o.map(([k, y]) => [a + k, y]), ...o.slice().reverse().map(([k, y]) => [-a - k, y])], { f: 'case' }).shape([[-4, 216.8], [4, 216.8], [2, 218], [2.6, 219], [1.2, 220], [-1.2, 220], [-2.6, 219], [-2, 218]], { f: 'brass' }); }
function front(p) {
  const y = (v) => F(0, v, 0)[1], R = D.rod, Sl = D.slider, s = PLACES.at(-1), low = F(0, D.lower, Z.face)[1];
  p.rect(X0, 0, X1, S.h, { f: 'pale' }); plinth(p); p.shape([[-B.a0, B.y0], [B.a0, B.y0], [B.a1, B.y1], [-B.a1, B.y1]], { f: 'case' }); cap(p);
  const w = (v, k) => half(F(0, v, Z.board)[1]) - B.wall + k; p.shape([[-w(18, 0), low], [w(18, 0), low], [w(140, 0), 204.6], [-w(140, 0), 204.6]], { f: 'deep' });
  const c = D.scale; p.shape([[-c.a0, y(c.y0) - 1], [c.a0, y(c.y0) - 1], [c.a1, y(c.y1) - 1], [-c.a1, y(c.y1) - 1]], { f: 'ivory' });
  MARKS.forEach((b, i) => { const v = y(PLACES[i] + POINT) - 1.1, k = i % 2 ? 1 : -1; p.line([[k * 2.2, v], [k * (i % 4 > 1 ? 7 : 4.4), v]], { w: 0.7 }); });
  p.rect(-R.w / 2, low, R.w / 2, y(R.up), { f: 'steel' }).shape([[-Sl.foot / 2, y(s - POINT)], [Sl.foot / 2, y(s - POINT)], [Sl.top / 2, y(s + POINT)], [-Sl.top / 2, y(s + POINT)]], { f: 'brass' });
  p.shape([[-half(low) + 6.6, low - 6.8], [half(low) - 6.6, low - 6.8], [half(25) - 7, 25], [-half(25) + 7, 25]], { s: 'brass', w: 1.6 }).rect(-25, F(0, -29, 0)[1] - 0, 25, F(0, -7, 0)[1], { f: 'brass' }, 2.5);
  p.rect(half(KEY[1]), KEY[1] - 3.3, 59.6, KEY[1] + 3.3, { f: 'brass' }).blob([[56.4, KEY[1]], [51.5, KEY[1] + 3], [50.7, KEY[1] + 9], [54, KEY[1] + 14], [61, KEY[1] + 14], [64.2, KEY[1] + 9], [61.5, KEY[1] + 2.5], [61.5, KEY[1] - 2.5], [64.2, KEY[1] - 9], [61, KEY[1] - 14], [54, KEY[1] - 14], [50.7, KEY[1] - 9], [51.5, KEY[1] - 3]], { f: 'brass' });
  const a = 24 * Math.PI / 180, q = (r, k) => [k * r * Math.sin(a), y(r * Math.cos(a))]; for (const k of [-1, 1]) p.line([q(20, k), q(R.up, k)], { w: 0.9, dash: '7 5', o: 0.6 });
  p.dim([-D.base / 2, 0], [D.base / 2, 0], '117 mm', -9).dim([-D.base / 2, 0], [-D.base / 2, H], '220 mm', 9).note([-6, y(PLACES[0] + POINT)], [-46, 196], '40 拍').note([-8, y(s)], [-47, 118], '滑塊').note([60, KEY[1] + 8], [70, KEY[1] + 40], '發條鑰匙').note([X1 - 3, 5], [76, 24], '木條');
}
function side(p) {
  // seen from -x: h = z
  const q = (y, z) => { const w = F(0, y, z); return [w[2], w[1]]; }, L = (y, z) => { const w = leaned([0, y, z]); return [w[2], w[1]]; }, y1 = D.rod.up + 2;
  p.shape([L(18.3, inner), L(18.3, Z.face), L(y1, Z.face), L(y1, inner)], { f: 'case' }).shape([L(18.3, Z.board + 0.3), L(18.3, inner), L(y1, inner), L(y1, Z.board + 0.3)], { f: 'deep' }).shape([L(100, Z.face), L(100, Z.face + 7.8), L(108, Z.face + 7.8), L(108, Z.face)], { f: 'brass' });
  p.rect(-S.l / 2, 0, S.l / 2, S.h, { f: 'pale' }); plinth(p);
  const low = q(D.lower, Z.face), t = q(D.rod.up + 3.6, Z.board); p.shape([[-half(B.y0), B.y0], [half(B.y0), B.y0], low, q(D.lower, Z.board), [t[0], B.y1], [-half(B.y1), B.y1]], { f: 'case' }).shape([[-half(25) + 7, 25], [half(25) - 11, 25], q(D.lower - 8, inner - 8), q(D.lower - 1, Z.board - 7), [t[0] - 6.6, 198], [-half(198) + 7, 198]], { s: 'brass', w: 1.6 });
  p.shape([q(-30, -0.35), q(-30, 0.35), q(D.rod.up, 0.35), q(D.rod.up, -0.35)], { f: 'steel' }); const s = PLACES.at(-1); p.shape([q(s - POINT, 0.4), q(s - POINT, 3.6), q(s + POINT, 3.6), q(s + POINT, 0.4)], { f: 'brass' }); cap(p);
  p.circle(KEY[2], KEY[1], 3.3, { s: 'brass', w: 1, dash: '3 3' }).circle(A[2] + (WHEEL[2] * Math.cos(TILT) - WHEEL[1] * Math.sin(TILT)), A[1] + WHEEL[1] * Math.cos(TILT) + WHEEL[2] * Math.sin(TILT), E.R, { s: 'brass', w: 1, dash: '3 3' }).circle(KEY[2], KEY[1], 20.4, { s: 'brass', w: 1, dash: '3 3' });
  p.note([back + 1, 70], [-96, 96], '前蓋靠在背後').note([KEY[2], KEY[1] - 20], [-92, 40], '發條盒 80 齒').note(q(60, 0), [66, 130], '擺桿');
}
function top(p) {
  // v = -z
  const q = (y, z) => -leaned([0, y, z])[2], w = (y) => half(F(0, y, Z.face)[1]), hw = D.base / 2, y1 = D.rod.up + 2; p.shape([[-w(18.3), q(18.3, Z.face)], [w(18.3), q(18.3, Z.face)], [w(18.3), q(18.3, Z.board)], [w(y1), q(y1, Z.board)], [-w(y1), q(y1, Z.board)], [-w(18.3), q(18.3, Z.board)]], { f: 'case' }).shape([[-4.2, q(104, Z.face + 7.8)], [4.2, q(104, Z.face + 7.8)], [4.2, q(104, Z.face)], [-4.2, q(104, Z.face)]], { f: 'brass' });
  p.rect(X0, -S.l / 2, X1, S.l / 2, { f: 'pale' }).rect(-hw, -hw, hw, hw, { f: 'case' }, 1.4).rect(-B.a0, -B.a0, B.a0, B.a0, { f: 'case' }); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) p.line([[a * B.a0, b * B.a0], [a * B.a1, b * B.a1]], { w: 1 }); p.rect(-B.a1 - 3.2, -B.a1 - 3.2, B.a1 + 3.2, B.a1 + 3.2, { f: 'case' }).circle(0, 0, 4, { f: 'brass' });
  p.rect(half(KEY[1]), -KEY[2] - 3.2, 64.2, -KEY[2] + 3.2, { f: 'brass' }, 1).line([[-10, -A[2]], [10, -A[2]]], { w: 1.2 }); void LEAN;
}
