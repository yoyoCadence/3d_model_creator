// Three views of the praxinoscope. Sizes in size.js.
import { defineSheet } from '../../kit/sheet.js';
import { A, BELT, D, N, PI, RS, TAU, angle, cos, sin } from './size.js';
const B = D.base, L = D.lamp, P = D.park, R = D.drum.r, X0 = P.x - 110, X1 = B.x + B.r2;
/** Column that carries the drum: [radius, height]. */
export const COLUMN = [[34, B.y1], [34, 22], [30, 25], [22, 28], [19, 33], [21, 40], [26, 50], [27, 60], [22, 72], [16, 80], [15, 86], [19, 90], [19, 97]];
export const POST = [[20, B.y1], [20, 22], [16, 25], [11, 30], [10, 40], [13, 56], [13, 66], [9, 78], [8.5, 90], [12, 94], [12, 97]];
export default defineSheet({
  id: 'praxinoscope', title: '鏡面動畫轉盤', sub: '十二格圖畫、十二面鏡子，轉起來像會停在正中央', unit: 'mm', grid: 50,
  bounds: { x: [X0, X1], y: [0, L.top], z: [-110, 110] },
  palette: [{ key: 'tin', name: '綠色琺瑯鐵皮', hex: '#2f5d50' }, { key: 'wood', name: '桃花心木', hex: '#7a4326' }, { key: 'brass', name: '黃銅', hex: '#d0a044' }, { key: 'paper', name: '紙圖帶與燈罩', hex: '#efe4cc' }, { key: 'glass', name: '鏡子', hex: '#b9c6cc' }, { key: 'belt', name: '皮帶', hex: '#5a3a24' }],
  notes: ['圖帶長 659、寬 54 公釐，分成 12 格', '鏡子到中心的距離剛好是圖帶半徑的一半，所以像會出現在正中央', '搖桿轉一圈，轉盤轉一圈半', '點上蠟燭可以照亮圖帶'],
  views: { front, side, top },
});
const both = (p, prof, f, x = 0) => p.shape([...prof.map(([r, y]) => [x + r, y]), ...prof.slice().reverse().map(([r, y]) => [x - r, y])], { f });
function lamp(p) { p.rect(-5, 198, 5, L.dish - 6, { f: 'brass' }).rect(-24, L.dish - 6, 24, L.dish, { f: 'brass' }, 2).rect(-8, L.dish, 8, L.candle, { f: 'paper' }).shape([[-L.r0, L.shade0], [L.r0, L.shade0], [L.r1, L.shade1], [-L.r1, L.shade1]], { f: 'tin' }).rect(-3.2, L.shade1, 3.2, L.top, { f: 'brass' }); }
function drum(p) { const m = A / cos(PI / N); p.rect(-m - 2.5, 197, m + 2.5, 202, { f: 'tin' }).rect(-m, D.mirror.y0, m, D.mirror.y1, { f: 'glass' }).rect(-R - 0.8, D.drum.top - 1.2, R + 0.8, D.drum.top + 1.5, { f: 'brass' }).rect(-R, D.drum.y0, R, D.drum.top, { f: 'tin' }); p.rect(-26, 98, 26, 112, { f: 'wood' }).rect(-20, 97, 20, D.drum.y0, { f: 'brass' }); }
function feet(p, xs) { for (const x of xs) p.rect(x - 7, 0, x + 7, B.y0, { f: 'belt' }); }
function tray(p, x) { p.rect(x - 110, 0, x + 110, 6, { f: 'tin' }, 1).rect(x - RS - 0.4, P.y, x + RS + 0.4, P.y + D.strip.w, { f: 'paper' }); }
function front(p) {
  lamp(p); drum(p); p.rect(L.rod - 1.5 - 44, L.dish - 4, L.rod - 41, L.shade1 + 4, { f: 'brass' }); both(p, COLUMN, 'wood'); both(p, POST, 'wood', B.x); p.rect(-B.r, B.y0, B.x + B.r2, B.y1, { f: 'wood' }, 3); feet(p, [-60, 30, B.x + 20]); p.rect(0, D.belt - 2.2, B.x, D.belt + 2.2, { f: 'belt' }).rect(B.x - 38, 99, B.x + 38, 111, { f: 'wood' }, 2).rect(B.x - 8, 97, B.x + 8, 118, { f: 'brass' }); both(p, [[3, 111], [3, 119], [7, 121], [8, 133], [7, 141], [3, 143]], 'wood', B.x + D.wheel.arm);
  tray(p, P.x); p.dim([-R, 0], [R, 0], `${2 * R} mm`, -26).dim([X1, 0], [X1, L.top], `${L.top} mm`, -14).note([0, 190], [130, 260], '十二面鏡子').note([90, 150], [150, 220], '圖帶立在裡面').note([P.x, 40], [P.x + 30, 120], '另一條圖帶');
}
function side(p) { lamp(p); drum(p); both(p, COLUMN, 'wood'); p.rect(-B.r, B.y0, B.r, B.y1, { f: 'wood' }, 3); feet(p, [-52, 52, 0]); p.rect(-38, 99, 38, 111, { f: 'wood' }, 2); tray(p, 0); p.note([0, L.shade1], [90, L.top], '燈罩'); }
function top(p) {
  const y = (z) => -z, hull = []; { const d = B.x, c = (B.r - B.r2) / d, t = Math.acos(c); for (let i = 0; i <= 40; i++) { const a = t + (TAU - 2 * t) * i / 40; hull.push([B.r * cos(a), B.r * sin(a)]); } for (let i = 0; i <= 20; i++) { const a = -t + 2 * t * i / 20; hull.push([d + B.r2 * cos(a), B.r2 * sin(a)]); } } p.shape(hull, { f: 'wood' }); p.line(Array.from({ length: 81 }, (_, i) => { const [x, z] = BELT.at(i / 80); return [x, y(z)]; }), { s: 'belt', t: 4 }).circle(B.x, 0, 38, { f: 'wood' }).circle(B.x + D.wheel.arm, 0, 8, { f: 'wood' });
  p.circle(P.x, 0, 110, { f: 'tin' }).circle(P.x, 0, RS, { f: 'paper' }).circle(P.x, 0, RS - 2, { f: 'tin' }).circle(0, 0, R + 0.8, { f: 'brass' }).circle(0, 0, RS, { f: 'paper' }).circle(0, 0, RS - 2, { f: 'tin' }); const c = A / cos(PI / N) + 2.5; p.shape(Array.from({ length: N }, (_, k) => { const a = angle(k) + PI / N; return [c * sin(a), y(c * cos(a))]; }), { f: 'glass' }).circle(0, 0, L.r0, { f: 'tin' }).circle(0, 0, L.r1, { f: 'brass' });
  p.note([B.x, 0], [150, 90], '搖桿').note([0, 70], [-20, 130], '鏡子');
}

