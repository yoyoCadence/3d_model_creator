// Three views of the claw machine. h, v in mm.
import { defineSheet } from '../../kit/sheet.js';
import { D, HEAP, TOYS, RAD, range } from './size.js';
import { REST } from './heap.js';
export * from './size.js';
const { sin, cos } = Math, W2 = D.w / 2, D2 = D.d / 2, Y = D.floorY, C = D.claw, HOME = [-234, 234];
const balls = REST.flatMap((r, i) => TOYS[HEAP[i]].s.map((s) => { const [x, y, z, w] = r.slice(3), t = [2 * (y * s[2] - z * s[1]), 2 * (z * s[0] - x * s[2]), 2 * (x * s[1] - y * s[0])], v = [s[0] + w * t[0] + y * t[2] - z * t[1], s[1] + w * t[1] + z * t[0] - x * t[2], s[2] + w * t[2] + x * t[1] - y * t[0]]; return [r[0] + v[0], r[1] + v[1] + Y, r[2] + v[2], s[3], i]; }));
function claw(k, x, y, dirs) { k.rect(x - 46, y + 62, x + 46, y + 118, { f: 'steel' }); k.rect(x - 36, y - 2, x + 36, y + 64, { f: 'steel' }); for (const d of dirs) k.curve([[x + d * C.pivot, y], [x + d * (C.pivot + C.knee[0]), y + C.knee[1]], [x + d * (C.pivot + C.tip[0]), y + C.tip[1]]], { s: 'steel', t: 9 }); }
function common(k, a) {
  k.rect(-a + 20, 40, a - 20, 70, { f: 'dark' }); for (const s of [-1, 1]) k.rect(s * (a - 60) - 32, 0, s * (a - 60) + 32, 40, { f: 'dark' }); k.rect(-a, 70, a, Y - 30, { f: 'teal' }); k.rect(-a, Y - 30, a, Y, { f: 'cream' }); k.rect(-a, D.glassTop, a, D.h - 24, { f: 'teal' }); k.rect(-a + 30, D.h - 24, a - 30, D.h, { f: 'cream' }); k.rect(-a + 2, Y, a - 2, D.glassTop, { f: 'glass' }); for (const s of [-1, 1]) k.rect(s > 0 ? a - 36 : -a + 2, Y, s > 0 ? a - 2 : -a + 36, D.glassTop, { f: 'steel' });
}
function front(k) {
  k.rect(-380, 0, 380, 7, { f: 'dark' }); common(k, W2); for (const b of balls) k.circle(b[0], b[1], b[3], { f: ['coral', 'yellow', 'teal', 'cream'][b[4] % 4] }); claw(k, HOME[0], Y + D.pulley - D.rest - C.head, [-0.87, 0.87]); k.line([[HOME[0], Y + D.pulley - D.rest], [HOME[0], D.glassTop]], { s: 'dark', t: 5 }); k.rect(-W2 + 35, D.glassTop + 38, W2 - 35, D.glassTop + 238, { f: 'yellow' }); k.text?.(0, D.glassTop + 138, '夾夾樂', 90);
  k.rect(-W2 + 8, 742, W2 - 8, 860, { f: 'coral' }); k.circle(-110, 925, 19, { f: 'coral' }); k.line([[-110, 850], [-110, 920]], { s: 'steel', t: 10 }); k.rect(-346, 153, -122, 432, { f: 'yellow' }); k.rect(-339, 175, -129, 410, { f: 'dark' }); k.rect(40, 190, 340, 610, { f: 'cream' }); k.dim([-W2, 0], [W2, 0], '寬 800', -60); k.dim([W2, 0], [W2, D.h], '高 1900', -120); k.note([-234, 300], [600, 230], '取物口'); k.note([190, 400], [600, 420], '錢箱門');
}
function side(k) {
  k.rect(D2 + 40, 0, D2 + 370, 7, { f: 'dark' }); common(k, D2); for (const b of balls) k.circle(b[2], b[1], b[3], { f: ['coral', 'yellow', 'teal', 'cream'][b[4] % 4] }); claw(k, HOME[1], Y + D.pulley - D.rest - C.head, [1, -0.5]); k.line([[HOME[1], Y + D.pulley - D.rest], [HOME[1], D.glassTop]], { s: 'dark', t: 5 }); k.shape([[D2 - 4, 742], [D2 + 58, 762], [D2 + 128, 806], [D2 + 130, 822], [D2 + 4, 860], [D2 - 4, 860]], { f: 'coral' }); { const a = Math.atan2(38, 126), p = [D2 + 67, 841], q = [sin(a), cos(a)]; k.line([p, [p[0] + q[0] * 82, p[1] + q[1] * 82]], { s: 'steel', t: 10 }); k.circle(p[0] + q[0] * 82, p[1] + q[1] * 82, 19, { f: 'coral' }); k.line([p, [p[0] + q[0] * 20, p[1] + q[1] * 20]], { s: 'coral', t: 60 }); } k.rect(D2 - 2, D.glassTop + 38, D2 + 15, D.glassTop + 238, { f: 'yellow' }); k.rect(D2 - 1, 153, D2 + 11, 432, { f: 'yellow' }); k.dim([-D2, 0], [D2, 0], '深 860', -60);
}
function top(k) {
  k.rect(-380, -D2 - 370, 380, -D2 - 40, { f: 'dark' }); k.rect(-W2 + 8, -D2 - 130, W2 - 8, -D2 + 4, { f: 'coral' }); k.rect(-W2, -D2, W2, D2, { f: 'teal' }); k.rect(-W2 + 30, -D2 + 30, W2 - 30, D2 - 30, { f: 'cream' }); for (const [x, r] of [[-110, 36], [90, 44]]) k.circle(x, -D2 - 70, r, { f: 'dark' });
}
void cos; void RAD; void range;
export default defineSheet({
  id: 'clawmachine', title: '夾娃娃機', sub: '夾力、重量、形狀決定夾不夾得起來', unit: 'mm', grid: 100,
  bounds: { x: [-W2 - 5.5, W2 + 5.5], y: [0, D.h], z: [-D2 - 5.5, D2 + 370] },
  palette: [{ key: 'teal', name: '藍綠烤漆', hex: '#1d7f86' }, { key: 'coral', name: '珊瑚紅', hex: '#e4574f' }, { key: 'cream', name: '米白', hex: '#f6ead2' }, { key: 'yellow', name: '招牌黃', hex: '#f5bf3f' }, { key: 'steel', name: '鋁與鉻', hex: '#cdd1d4' }, { key: 'dark', name: '橡膠、深色件', hex: '#2a2d33' }, { key: 'glass', name: '玻璃', hex: '#dcecef' }],
  notes: ['機台 80 × 86 × 190 公分', '娃娃 16 隻，六種', '爪子張開約 24 公分，三支一起動', '出口在左前角，擋板高 19 公分'],
  views: { front, side, top },
});
