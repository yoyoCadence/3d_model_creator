// Three views of the pinball machine. h, v in centimetres; the floor is 0.
import { defineSheet } from '../../kit/sheet.js';
import { D, RAD, range, START, WX, FLIP, BUMP, TAU } from './size.js'; import { topY, Z0 } from './parts.js'; import { BG } from './look.js';
export * from './size.js';
const C = D.cab, H = D.head, box = (k, x0, y0, x1, y1, r, o) => k.rect(x0, y0, x1, y1, o, r), { sin, cos } = Math;
function front(k) {
  for (const s of [-1, 1]) { k.shape([[s * 28.4, 65.4], [s * 23.4, 65.4], [s * 24.6, 4], [s * 28.4, 4]], { f: 'chrome' }); box(k, s * 27.1 - 1.9, 0, s * 27.1 + 1.9, 1, 0.2, { f: 'steel' }); k.line([[s * 27.1, 1], [s * 27.1, 5]], { s: 'steel', t: 1.1 }); box(k, Math.min(s * 28, s * 29.4), 83.6, Math.max(s * 28, s * 29.4), 87.6, 0.3, { f: 'gold' }); }
  box(k, -28, C.y, 28, topY(C.z1), 0.3, { f: 'night' }); box(k, -28, topY(C.z1), 28, topY(Z0), 0.3, { f: 'glass' }); box(k, -28.7, 87.6, 28.7, 91.5, 0.8, { f: 'chrome' }); box(k, -14.3, 54.2, 14.3, 83.8, 1.4, { f: 'night' }); for (const x of [-6, 6]) box(k, x - 3.2, 70, x + 3.2, 78.4, 0.5, { f: 'chrome' }); k.circle(START[0], 79.4, 1.95, { f: 'night' }); k.circle(-20.5, 82, 1.4, { f: 'red' });
  box(k, -26, topY(Z0) - 2, 26, H.y + 1, 0, { f: 'night' }); box(k, -H.w / 2, H.y, H.w / 2, H.y + H.h, 0.4, { f: 'night' }); box(k, -BG.w / 2, BG.y - BG.h / 2, BG.w / 2, BG.y + BG.h / 2, 0.4, { f: 'art' }); for (const x of BG.reelX) box(k, x - 2.3, BG.reelY - 3, x + 2.3, BG.reelY + 2.2, 0, { f: 'cream' }); k.circle(17, 174, 11, { f: 'gold' });
  k.dim([-H.w / 2, H.y + H.h], [H.w / 2, H.y + H.h], '背箱寬 73 cm', 7); k.dim([-28, 50], [28, 50], '機身寬 56 cm', -8); k.dim([H.w / 2, 0], [H.w / 2, 193], '總高 193 cm', -9);
}
function side(k) {   // h = +z
  for (const [z, s] of [[C.z1, 1], [Z0, -1]]) { k.shape([[z + s * 0.4, 66], [z - s * 4.8, 66], [z - s * 3, 4], [z + s * 0.4, 4]], { f: 'chrome' }); box(k, z - s * 0.9 - 1.9, 0, z - s * 0.9 + 1.9, 1, 0.2, { f: 'steel' }); k.line([[z - s * 0.9, 1], [z - s * 0.9, 5]], { s: 'steel', t: 1.1 }); }
  k.shape([[C.z1, C.y], [Z0, C.y], [Z0, topY(Z0)], [C.z1, topY(C.z1)]], { f: 'art' }); k.shape([[C.z1 - 3, topY(C.z1 - 3)], [-43, topY(-43)], [-43, topY(-43) + 0.4], [C.z1 - 3, topY(C.z1 - 3) + 0.4]], { f: 'chrome' }); box(k, 61.2, 87.4, 66.4, 91.4, 0.6, { f: 'chrome' }); k.shape([[Z0 + 0.1, topY(Z0) - 2], [-44, topY(-44) - 2], [-44, H.y + 1], [Z0 + 0.1, H.y + 1]], { f: 'night' }); box(k, -41.5 - H.d, H.y, -41.5, H.y + H.h, 0.3, { f: 'night' }); box(k, -42, 123, -40.9, 190, 0.2, { f: 'chrome' });
  k.shape([[65, 82.8], [65.9, 84], [66, 54], [65, 54]], { f: 'chrome' }); box(k, 64.8, 80.6, 66.2, 83.4, 0.2, { f: 'red' }); k.line([[65, 79.5], [71, 78.9]], { s: 'steel', t: 1.0 }); box(k, 70, 77, 74, 80.9, 1.6, { f: 'night' }); k.circle(57.5, 85.6, 1.9, { f: 'gold' }); k.dim([C.z1, C.y], [Z0, C.y], '機身長 131.5 cm', 10); k.note([-54, 160], [-20, 176], '背箱：計分輪'); k.note([20, 97], [40, 116], `檯面斜 ${D.field.slope}°`);
}
function top(k) {   // v = -z
  box(k, -H.w / 2, 41.5, H.w / 2, 41.5 + H.d, 0.4, { f: 'night' }); box(k, -28, -C.z1, 28, 66.5, 0.4, { f: 'night' }); const Y = (v) => -53 + v * cos(D.field.slope * RAD); box(k, -WX, Y(0), WX, 42, 0.4, { f: 'art' }); box(k, -28.7, -66.4, 28.7, -61.4, 0.8, { f: 'chrome' }); for (const b of BUMP) k.circle(b[0], Y(b[1]), 4.3, { f: 'red' }); for (const f of FLIP) k.line([[f.p[0], Y(f.p[1])], [f.p[0] - f.s * 5.7, Y(f.p[1] - 3.3)]], { s: 'cream', t: 1.6 }); for (const s of [-1, 1]) box(k, Math.min(s * 28, s * 29.4), -59.5, Math.max(s * 28, s * 29.4), -55.5, 0.3, { f: 'gold' }); k.line([[START[0], -65], [START[0], -71]], { s: 'steel', t: 1.0 }); box(k, START[0] - 1.95, -74, START[0] + 1.95, -70, 1.6, { f: 'night' }); for (const s of [-1, 1]) for (const z of [-65.4, 66.9]) box(k, s * 26 - 2.4, z - 0.4, s * 26 + 2.4, z + 0.4, 0, { f: 'chrome' }); box(k, -14.3, -66.3, 14.3, -65, 0, { f: 'chrome' });
  k.dim([-H.w / 2, 66.5], [H.w / 2, 66.5], '73 cm', 6); void range; void TAU; void sin;
}
export default defineSheet({
  id: 'pinball', title: '彈珠台', sub: '月光夜市：擋板、彈射器、計分輪都是真的，球用固定步長算', unit: 'cm', grid: 20,
  bounds: { x: [-36.6, 36.6], y: [0, 193.1], z: [-67, 74] },
  palette: [{ key: 'night', name: '深藍機身', hex: '#1b1a33' }, { key: 'art', name: '彩繪', hex: '#4b2f86' }, { key: 'chrome', name: '鍍鉻', hex: '#cfd6da' }, { key: 'steel', name: '鋼', hex: '#a9afb3' }, { key: 'gold', name: '金黃', hex: '#f6b73c' }, { key: 'red', name: '燈籠紅', hex: '#d8372b' }, { key: 'cream', name: '米白', hex: '#fdf0d0' }, { key: 'glass', name: '玻璃', hex: '#a9c6d0' }],
  notes: ['機身 131.5 × 56 公分，總高 193 公分', '鋼珠直徑 27 公釐，約 80 公克', '檯面斜 6.5 度', '擋板 0.03 秒內轉 54 度'],
  views: { front, side, top },
});
