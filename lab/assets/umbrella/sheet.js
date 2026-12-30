// 自動傘: a straight umbrella with eight ribs that opens at the press of a button, on a stand. Sizes: size.js, the frame: frame.js, the cloth: cloth.js. Millimetres. The crook points to +x.
import { defineSheet } from '../../kit/sheet.js';
import { D, HALF, PI, TAU, cos, sin } from './size.js';
import { OPEN, TABLE, along, curve, lean } from './frame.js';
import { HEM, seam } from './cloth.js';
export { D };
const Y = D.stand.y, c = TABLE.at(-1).c, q = curve(c), gap = TABLE.at(-1).gap, up = (pts) => pts.map(([x, y]) => [x, y + Y]), H = Y + D.ferrule.top, X = seam(c, q, 1)[0], turn = (r, k) => r * cos(HALF + k * 2 * HALF), rows = Array.from({ length: 15 }, (_, i) => seam(c, q, i / 14));
const wide = X * cos(HALF);
/** Hem from rib to rib as [x, y, z], going round. */
const hem = Array.from({ length: 8 * 12 + 1 }, (_, i) => { const k = Math.floor(i / 12) % 8, t = (i % 12) / 12, h = HEM(1 - Math.abs(2 * t - 1)), [r, y] = seam(c, q, h), a = -HALF + k * 2 * HALF, b = a + 2 * HALF; return [r * (cos(a) * (1 - t) + cos(b) * t), y, r * (sin(a) * (1 - t) + sin(b) * t)]; });

export default defineSheet({
  id: 'umbrella', title: '自動傘', sub: '八支傘骨的直傘；按一下，彈簧把傘骨一起撐開', unit: 'mm', grid: 100,
  bounds: { x: [-wide, wide], y: [0, H], z: [-wide, wide] },
  palette: [{ key: 'cloth', name: '外面：深綠傘布', hex: '#1f4a46' }, { key: 'band', name: '米色滾邊', hex: '#e9dcc0' }, { key: 'sky', name: '裡面：夏天的天空', hex: '#8cc6e6' }, { key: 'steel', name: '鋼骨與傘軸', hex: '#c3c8cc' }, { key: 'dark', name: '玻璃纖維、尼龍', hex: '#22262a' }, { key: 'wood', name: '木手把', hex: '#8a5630' }, { key: 'red', name: '按鈕', hex: '#c8412c' }, { key: 'iron', name: '鐵座', hex: '#3a3f44' }],
  notes: ['撐開寬 105 公分，傘骨長 58.5 公分，全長 84 公分', '傘骨會彎：傘布把尖端往內拉，中間就拱起來', '兩個滑套：上面的撐傘骨，下面的撐住支桿', '彈簧繞在傘軸上，收傘時被拉長', '每片傘布對摺，朝同一邊捲起來'],
  views: { front: (p) => { front(p, 0); p.dim([-wide, Y - 260], [wide, Y - 260], '約 970 mm（邊到邊）', 0).dim([wide + 30, Y - 778], [wide + 30, H], '840 mm', -6).note([14, Y - OPEN - gap - 40], [150, 470], '下滑套').note([-12, Y - OPEN], [-170, 520], '上滑套').note([15, Y + D.handle.button - 14], [150, 190], '按鈕').note([9, Y - 60], [230, 900], '彈簧'); }, side: (p) => { front(p, 1); p.note([-52, 90], [-190, 160], '支架'); }, top },
});
/** Seen along an axis: ribs at 22.5° + k·45° to either side. */
function front(p, side) {
  const S = D.stand, b = S.base; p.shape([[-b, 2], [-b + 3, 0], [b - 3, 0], [b, 2], [b, S.h - 5], [b - 5, S.h], [-b + 5, S.h], [-b, S.h - 5]], { f: 'iron' });
  const post = (x) => { p.rect(x - 15, S.h, x + 15, S.h + 4, { f: 'iron' }).rect(x - 7, S.h, x + 7, Y + S.clip + 18, { f: 'iron' }); }; if (side) { post(-52); p.rect(-49, Y + S.clip - 5, -12, Y + S.clip + 5, { f: 'iron' }); } else post(0);
  const h = D.handle; if (side) p.rect(-h.r, Y + h.bend - 46, h.r, Y + h.top - 44, { f: 'wood' }, 12); else { const arc = (r) => Array.from({ length: 13 }, (_, i) => { const a = PI + PI * i / 12; return [h.hook + r * cos(a), Y + h.bend + r * sin(a)]; }); p.shape([[-h.r, Y + h.top - 44], ...arc(h.hook + h.r), [2 * h.hook + h.r + 2, Y + h.bend + 26], [2 * h.hook - h.r + 2, Y + h.bend + 26], ...arc(h.hook - h.r).reverse(), [h.r, Y + h.top - 44]], { f: 'wood' }); p.rect(15, Y + D.handle.button - 21, 20, Y + D.handle.button - 12, { f: 'red' }); }
  p.rect(-h.r - 4, Y + S.clip - 8, h.r + 4, Y + S.clip + 8, { f: 'iron' }).rect(-h.outer, Y + h.top - 45, h.outer, Y + h.top, { f: 'dark' }, 1).rect(-7, Y + h.top, 7, Y, { f: 'steel' });
  // the near edge of the cloth hides the frame above the hem; below it the inside shows
  const line = (k) => rows.map(([r, y]) => [turn(r, k), y + Y]), out = line(0), L = OPEN + gap; p.rect(-15.6, Y - OPEN - 9, 15.6, Y - OPEN + 12, { f: 'dark' }).rect(-9.4, Y - L - 76, 9.4, Y - L, { f: 'dark' }).rect(-15.6, Y - L - 4.4, 15.6, Y - L + 4.4, { f: 'dark' });
  const near = hem.filter(([, , z], i) => i >= 12 && i <= 48 && z > 0).map(([x, y]) => [x, y + Y]); p.shape([...out.slice(0, -1), ...near, ...out.slice(0, -1).reverse().map(([x, y]) => [-x, y])], { f: 'cloth' }); for (const k of [1, 2]) p.line(line(k), { w: 1 }); const at = (s) => { const [r, y] = seam(c, q, s); return [turn(r, 0), y + Y]; }, a = at(0.87), e = at(0.91); p.shape([a, e, [-e[0], e[1]], [-a[0], a[1]]], { f: 'band' });
  p.shape([[-18.5, Y + 4], [18.5, Y + 4], [11, Y + 12], [8, Y + 18], [8.6, Y + 21], [6.6, Y + 26], [5.4, H - 14], [6.6, H - 8], [3, H], [-3, H], [-6.6, H - 8], [-5.4, H - 14], [-6.6, Y + 26], [-8.6, Y + 21], [-8, Y + 18], [-11, Y + 12]], { f: 'dark' });
}
function top(p) {
  const pts = Array.from({ length: 8 }, (_, i) => { const a = HALF + i * TAU / 8; return [X * cos(a), X * sin(a)]; }), k = 0.985; p.shape(hem.slice(0, -1).map(([x, , z]) => [x, z]), { f: 'cloth' }); const ring = (s) => { const r = seam(c, q, s)[0]; return Array.from({ length: 8 }, (_, i) => { const a = HALF + i * TAU / 8; return [r * cos(a), r * sin(a)]; }); }; p.shape(ring(0.91), { f: 'band' }).shape(ring(0.87), { f: 'cloth' }); for (const [x, y] of pts) p.line([[0, 0], [x * k, y * k]], { w: 1 }); p.circle(0, 0, 18.5, { f: 'dark' }).circle(0, 0, 6.6, { f: 'steel' }); void along; void lean;
}
