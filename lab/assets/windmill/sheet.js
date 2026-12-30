// Dutch smock mill — the three-view sheet. Every outline is projected from the same functions the model is built from (size.js), sails in their X position.
import { defineSheet } from '../../kit/sheet.js';
import * as Z from './size.js'; import { weather } from './wind.js';
const { D, STAGE, TAIL, BRAKE, SPUR } = Z, { min, max, abs, PI, sin, cos } = Math, H = D.yard.h, RAD = PI / 180;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i, n)), V3 = { front: (p) => [p[0], p[1] + H], side: (p) => [p[2], p[1] + H], top: (p) => [p[0], -p[2]] };
/** Outline of a cloud of points (their convex hull): right for every timber, the cap, a wheel. */
export function hull(pts) { const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (Q) => { const h = []; for (const p of Q) { while (h.length > 1 && x(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }; return [...half(P), ...half(P.reverse())]; }

// ---- one sail, projected
export const cloth = (n = 24) => { const S = D.sail, r = (i) => Z.lerp(S.from, S.to, i / n); return [...range(n + 1, (i) => [r(i), -0.02]), ...range(n + 1, (i) => [r(n - i), -S.wide])]; };
export const boards = range(5, (i) => { const S = D.sail, a = Z.lerp(S.from, S.to, i / 5) + 0.03, b = Z.lerp(S.from, S.to, (i + 1) / 5) - 0.03; return [[a, 0.02], [b, 0.02], [b, S.lead], [a, S.lead]]; });
export const stockAt = (i) => { const f = Z.sailFrame(i), [w, t] = D.sail.stock, R = D.sail.R; return Z.beam(f([0, 0, 0]), f([0, R, 0]), w, t, Z.sub(f([0, 0, 1]), f([0, 0, 0])), { end: 0.55 }); };
const solid = (g, q, B, o) => g.shape(hull(Z.corners(B).map(q)), { f: 'timber', w: 0.7, ...o });
function sail(g, q, i) {
  const f = Z.sailFrame(i), S = D.sail, p = (r, t, n = 0) => q(f(Z.sailPoint(r, t, n)));
  solid(g, q, stockAt(i), { f: 'stock' }); g.shape(cloth().map(([r, t]) => p(r, t, 0.04)), { f: 'cloth', w: 1 });
  for (const r of Z.bars) g.line([p(r, -S.wide), p(r, S.lead)], { s: 'dark', w: 0.5 }); for (const t of [-S.wide, -S.wide * 2 / 3, -S.wide / 3]) g.line(range(13, (k) => p(Z.lerp(S.from, S.to, k / 12), t)), { s: 'dark', w: 0.7 });
  for (const b of boards) g.shape(b.map(([r, t]) => p(r, t, 0.05)), { f: 'green', w: 0.7 });
}
const sails = (g, q, order = [0, 1, 2, 3]) => order.forEach((i) => sail(g, q, i));
// ---- bodies
const body = (g, q, view, f, y0, y1, o) => { const n = 14, side = (y) => { let a = -9, b = 9; for (let k = 0; k < 96; k++) { const [h] = q(f(k * PI / 48, y)); a = max(a, h); b = min(b, h); } return [a, b]; }, Y = range(n, (i) => Z.lerp(y0, y1, i / (n - 1))); g.shape([...Y.map((y) => [side(y)[0], y + H]), ...Y.slice().reverse().map((y) => [side(y)[1], y + H])], o); for (const a of [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5]) { const see = view === 'front' ? cos(a * RAD) > 0 : sin(a * RAD) < 0; if (see) g.line(Y.map((y) => q(f(a * RAD, y))), { w: 0.8 }); } };
const capPts = range(13, (i) => range(17, (k) => Z.cap(Z.lerp(-3.15, 2.75, i / 12), k / 8 - 1))).flat();
const pane = (g, q, f, az, y, w, h, o) => { const e = [cos(az), 0, -sin(az)], c = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([i, j]) => q(Z.add(f(az, y + j * h), e, i * w / 2))); g.shape(c, { f: 'white', w: 0.8, ...o }); return c; };
const windows = (g, q, az) => { pane(g, q, Z.smock, az, 6.75, 0.72, 0.95); pane(g, q, Z.smock, az, 9.35, 0.6, 0.8); };
const stage = (g, q) => { for (const k of ['struts', 'joists']) for (const B of STAGE[k]) solid(g, q, B, { f: 'dark' }); g.shape(hull([...Z.ring(D.stage.y, D.stage.r), ...Z.ring(D.stage.y - D.stage.plank, D.stage.r)].map(q)), { f: 'deck', w: 1 }); };
const rail = (g, q) => { for (const k of ['rails', 'posts']) for (const B of STAGE[k]) solid(g, q, B, { f: 'white', w: 0.4 }); };
const tail = (g, q) => { for (const B of [...TAIL.braces, ...TAIL.pole]) solid(g, q, B, { f: 'timber', w: 0.9 }); winch(g, q); };
export const WINCH = { c: Z.add(D.tail.foot, Z.unit(Z.sub(D.tail.root, D.tail.foot)), 0.62), r: 0.62 };
const winch = (g, q) => { const c = WINCH.c, r = WINCH.r; for (let i = 0; i < 4; i++) { const a = i * PI / 4; g.line([-1, 1].map((s) => q([c[0] + s * r * cos(a), c[1] + s * r * sin(a), c[2] - 0.3])), { t: 0.06, s: 'dark' }); } };
const shaft = (g, q) => { const p = (s, r) => range(12, (i) => { const a = i * PI / 6; return q(Z.add(Z.add(Z.onShaft(s), Z.UPP, r * cos(a)), [1, 0, 0], r * sin(a))); }); g.shape(hull([...p(-1.3, 0.3), ...p(0.44, 0.3)]), { f: 'iron', w: 1 }); };
const baard = (view) => [[-1.5, 15.62], [1.5, 15.62], [1.2, 14.98], [0.5, 15.1], [0, 14.82], [-0.5, 15.1], [-1.2, 14.98]];
const skirt = (g, q) => { const [r, a, b] = D.curb.skirt; g.shape(hull(range(48, (i) => [Z.polar(i * PI / 24, r, a), Z.polar(i * PI / 24, r, b)]).flat().map(q)), { f: 'dark', w: 1 }); };
const yard = (g) => g.rect(-D.yard.r, 0, D.yard.r, H, { f: 'grass', w: 1.2 });

const pts = [...range(4, (i) => { const f = Z.sailFrame(i), S = D.sail; return [...Z.corners(stockAt(i)), ...[S.from, S.to].flatMap((r) => [-S.wide, S.lead].map((t) => f(Z.sailPoint(r, t))))]; }).flat(), ...range(16, (i) => Z.polar(i * PI / 8, D.yard.r, 0))], ext = (k) => [min(...pts.map((p) => p[k])), max(...pts.map((p) => p[k]))], R1 = (x) => Math.round(x * 100) / 100;
const S = D.sail, ftop = R1(ext(1)[1] + H);
export default defineSheet({
  id: 'windmill', title: '荷蘭風車　八角茅草磨坊', sub: `磚座上的八角木架磨坊　·　帆展 ${(S.R * 2).toFixed(1)} m　·　走臺離地 ${D.stage.y} m　·　帽頂高 18.5 m　·　兩盤石磨`, unit: 'm', grid: 2,
  bounds: { x: ext(0).map(R1), y: [0, ftop], z: ext(2).map(R1) },
  palette: [
    { key: 'thatch', name: '茅草', hex: '#8f7a55' }, { key: 'cap', name: '帽頂 新草', hex: '#9c8659' }, { key: 'brick', name: '磚座', hex: '#96513c' }, { key: 'white', name: '白漆', hex: '#e9e5d8' }, { key: 'green', name: '風板 深綠', hex: '#24503f' }, { key: 'cloth', name: '帆布 茜紅褐', hex: '#a2543a' },
    { key: 'stock', name: '帆桿', hex: '#3a332c' }, { key: 'timber', name: '橡木', hex: '#8a6a45' }, { key: 'dark', name: '舊木', hex: '#5a452f' }, { key: 'deck', name: '走臺', hex: '#9b8a70' }, { key: 'iron', name: '鑄鐵', hex: '#3c3f42' }, { key: 'grass', name: '草地', hex: '#6f7f4a' }, { key: 'stone', name: '磨石', hex: '#a9a59a' },
  ],
  notes: [`齒數 ${D.brake.cogs}：${D.wallower.cogs}，再 ${D.spur.cogs}：${D.nut.staves}，帆轉一圈石磨轉 ${Z.RATIO.stone} 圈`, `${D.brake.cogs} 是質數：帆要轉滿 ${D.wallower.cogs} 圈，同一對齒才會再碰面`, '帆面的扭角由風算出來：靠軸的地方斜，越往帆尖越平', '帆軸往後仰 12 度，帆尖才不會打到走臺和茅草裙', '只有帽子轉：走臺上的絞盤拉著尾桿，把帆對準風'],
  views: {
    front(g) {
      const q = V3.front; yard(g); tail(g, q); body(g, q, 'front', Z.brick, 0, D.base.top, { f: 'brick', w: 1.2 }); for (const a of [-45, 45]) pane(g, q, Z.brick, a * RAD, 1.5, 0.8, 1.25);
      stage(g, q); body(g, q, 'front', (a, y) => Z.smock(a, y), D.smock.y0, D.smock.y1, { f: 'thatch', w: 1.3 }); for (const a of [-45, 0, 45]) windows(g, q, a * RAD); rail(g, q);
      skirt(g, q); g.shape(hull(capPts.map(q)), { f: 'cap', w: 1.4 }); g.shape(baard().map(([x, y]) => [x, y + H]), { f: 'white', w: 1 }); shaft(g, q); sails(g, q);
      g.dim([-D.yard.r, 0], [D.yard.r, 0], `草地 ${D.yard.r * 2} m`, -1.1).note(q(Z.sailFrame(0)([0, S.R, 0])), [-4.2, 25.2], `帆展 ${S.R * 2} m`).note([0, 15.3 + H], [-9, 17], '鬍子板').note([4.2, 6.3 + H], [8.4, 9.4], '走臺').note([-3.9, 8.6 + H], [-8.4, 11.2], '茅草牆');
    },
    side(g) {
      const q = V3.side; yard(g); body(g, q, 'side', Z.brick, 0, D.base.top, { f: 'brick', w: 1.2 }); pane(g, q, Z.brick, -PI / 2, 0.02, D.door.w, D.door.h, { f: 'green' }); stage(g, q); body(g, q, 'side', (a, y) => Z.smock(a, y), D.smock.y0, D.smock.y1, { f: 'thatch', w: 1.3 });
      for (const a of [-45, -90, -135]) windows(g, q, a * RAD); rail(g, q); skirt(g, q); g.shape(hull(capPts.map(q)), { f: 'cap', w: 1.4 }); shaft(g, q);
      // what is inside, dashed
      const c = BRAKE.center, e = Z.UPP, r = BRAKE.r, L = (a, b) => g.line([q(a), q(b)], { w: 1, dash: '4 3', s: '#ffffff' }); L(Z.add(c, e, r), Z.add(c, e, -r)); L([0, 14.98, 0], [0, 10.24, 0]); L([0, 14.32, -BRAKE.rw], [0, 14.32, BRAKE.rw]); L([0, D.spur.y, -SPUR.r], [0, D.spur.y, SPUR.r]); for (const k of [35, 145]) { const s = Z.polar(k * RAD, SPUR.a, 0); g.rect(s[2] - D.stone.casing, D.floors.stone + H, s[2] + D.stone.casing, D.floors.stone + D.stone.hood + H, { w: 1, dash: '4 3', s: '#ffffff' }); L([0, D.spur.y, s[2]], [0, 9, s[2]]); }
      tail(g, q); sails(g, q);
      g.dim([D.yard.r, H], [D.yard.r, D.stage.y + H], `走臺 ${D.stage.y} m`, -0.7).dim([-D.yard.r, H], [-D.yard.r, 18.48 + H], '帽頂 18.5 m', 0.9).note(q(c), [-7, 19.6], `煞車輪 ${D.brake.cogs} 齒`).note([0, D.spur.y + H], [-8, 13.6], `大正齒輪 ${D.spur.cogs} 齒`).note([-1.6, 9 + H], [-8, 11.4], '石磨').note(q(Z.add(D.tail.foot, [0, 1.4, 0.6])), [-9.4, 9.4], '尾桿');
    },
    top(g) {
      const q = V3.top; g.circle(0, 0, D.yard.r, { f: 'grass', w: 1.2 }); stage(g, q); g.shape(range(96, (i) => q(Z.smock(i * PI / 48, D.smock.y0))), { f: 'thatch', w: 1.2 }); rail(g, q); tail(g, q); skirt(g, q); g.shape(hull(capPts.map(q)), { f: 'cap', w: 1.4 }); g.line([q([0, 0, -3.15]), q([0, 0, 2.75])], { w: 1.2 }); shaft(g, q); sails(g, q, [2, 1, 3, 0]);
      g.note(q(D.tail.foot), [5, 8], '絞盤').note([0, -6.4], [6.4, -7.6], '帆面後仰 12°');
    },
  },
});
