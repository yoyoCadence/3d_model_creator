// 蜂鳥: a male ruby-throated hummingbird waiting in the air in front of a trumpet flower, life size. Millimetres, y = 0 is the table.
// Front view: from the bird's left side (+z); the bill points to -x.
import { defineSheet } from '../../kit/sheet.js';
import { D } from './size.js';
import { Rig, still, placeTip, before, apply, isLeft } from './pose.js';
import { LONG, arm, REACH } from './wing.js';
import { plan, skin, coat } from './plumage.js';
import * as P from './plant.js';
export { D };
const { sin, cos, PI, max, min } = Math, TAU = 2 * PI, seq = (n, f) => Array.from({ length: n }, (_, i) => f(i, n));
const FLAT = { front: ([x, y]) => [x, y], side: ([, y, z]) => [z, y], top: ([x, , z]) => [x, -z] }, DEPTH = { front: ([, , z]) => z, side: ([x]) => -x, top: ([, y]) => y };
const rig = new Rig(), S0 = placeTip(rig, still(), before(D.gap)); apply(rig, S0); rig.root.updateMatrixWorld(true);
/** The resting state, already in its place in front of the flower. */
export const REST = S0;
const put = (joint, p) => rig.point(joint, p).toArray();
const hull = (pts) => { const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (l) => { const h = []; for (const q of l) { while (h.length > 1 && c(h.at(-2), h.at(-1), q) <= 0) h.pop(); h.push(q); } h.pop(); return h; }; return [...half(p), ...half(p.reverse())]; };
const hex = (c) => '#' + c.map((v) => Math.round(255 * min(1, max(0, v)) ** (1 / 2.2)).toString(16).padStart(2, '0')).join('');

// the bird as solid outlines: everything is a list of { depth, draw }
const N = D.neck, xs = [], X0 = D.body[0][0], X1 = D.body.at(-1)[0]; for (let i = 0; i <= 26; i++) xs.push(X0 + (X1 - X0) * i / 26);
const carry = (x) => (x > N.base[0] ? 'Bird' : x > N.mid[0] ? 'Neck' : x > N.head[0] ? 'Nape' : 'Head');
const rings = xs.map((x) => seq(20, (j) => put(carry(x), skin(x, TAU * j / 20, 0.35))));
const feathers = [1, -1].flatMap((s) => LONG.map((f) => { const F = plan(f.from, f.to, f.half, f.o), t = s > 0 ? 'L' : 'R', q = [...seq(9, (i) => F.vane(i / 8, 0)), ...seq(9, (i) => F.vane(1 - i / 8, 1))].map(([x, y, z]) => put(f.joint + t, [x, y, z * s])); return { f, s, q, shaft: [0.02, 0.5, 0.95].map((u) => { const [x, y, z] = F.at(u, 0); return put(f.joint + t, [x, y, z * s]); }) }; }));
const arms = [1, -1].map((s) => { const t = s > 0 ? 'L' : 'R', of = (r) => (r < 3 ? 'Arm' : r < 7.6 ? 'Fore' : 'Hand') + t; return seq(9, (i) => { const r = REACH[0] + (REACH[1] - REACH[0]) * i / 8; return seq(12, (j) => { const [x, y, z] = arm(r, TAU * j / 12, 0.3); return put(of(r), [x, y, z * s]); }); }); });
const mean = (l, v) => l.reduce((a, p) => a + DEPTH[v](p), 0) / l.length;

function drawBird(g, v) {
  const f = FLAT[v], all = [], add = (l, draw, k = 0) => all.push([mean(l, v) + k, draw]);
  for (const { f: w, q, shaft } of feathers) add(q, () => { g.blob(q.map(f), { f: w.kind === 'middle' ? 'back' : 'wing', w: 0.8 }); g.curve(shaft.map(f), { s: 'line', w: 0.6 }); });
  for (const a of arms) add(a[3], () => { for (let i = 0; i < 8; i++) g.shape(hull([...a[i], ...a[i + 1]].map(f)), { f: 'back', s: 'none' }); }, 1);
  const inside = rings.flat(); add(inside, () => {
    const bill = [0, 0.5, 1].map((u) => put('Head', [D.bill.base[0] - D.bill.length * u, D.bill.base[1], 0])); g.line(bill.slice(0, 2).map(f), { t: 2.0, s: 'bill' }).line(bill.map(f), { t: 1.3, s: 'bill' });
    for (let i = 0; i < 26; i++) g.shape(hull([...rings[i], ...rings[i + 1]].map(f)), { f: 'back', s: 'none' });
    for (let i = 0; i < 26; i++) for (let j = 0; j < 20; j++) { const q = [rings[i][j], rings[i + 1][j], rings[i + 1][(j + 1) % 20], rings[i][(j + 1) % 20]], [a, b, c] = q.map(f), side = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (side >= 0) continue; g.shape(q.map(f), { f: hex(coat((xs[i] + xs[i + 1]) / 2, TAU * (j + 0.5) / 20).color), s: 'none', sil: false }); }
    for (const s of v === 'front' ? [1] : [1, -1]) { const [x, y, z] = D.head.eye, p = f(put('Head', [x, y, z * s])); if (v !== 'top') g.circle(...p, D.head.eyeR * (v === 'side' ? 0.8 : 1), { f: 'bill' }); }
  });
  all.sort((a, b) => a[0] - b[0]).forEach(([, d]) => d());
}
const tubeLine = (g, v, p, n, c, k = 1) => { const f = FLAT[v]; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; g.line([p.at(a), p.at(b)].map(f), { t: 2 * p.r((a + b) / 2) * k, s: c }); } };
function drawFlower(g, v, q) {
  const f = FLAT[v], ring = (at, u, k = 40) => seq(k, (j) => f(q.put(at(u, TAU * j / k)))), hulls = (at, us, c) => { for (let i = 1; i < us.length; i++) g.shape(hull([...ring(at, us[i - 1]), ...ring(at, us[i])]), { f: c, s: 'none' }); };
  if (q.kind === 'bud') hulls(P.bud, seq(13, (i) => i / 12), 'flower');
  else { hulls(P.corolla, seq(11, (i) => 0.7 * i / 10), 'flower'); const us = [0.7, 0.8, 0.9, 1].map((u) => ring(P.corolla, u, 60)); for (let i = 0; i < 3; i++) for (let j = 0; j < 60; j++) { const k = (j + 1) % 60; g.shape([us[i][j], us[i + 1][j], us[i + 1][k], us[i][k]], { f: 'lobes', s: 'none' }); } g.shape(us[3], { w: 0.9 }); g.shape(ring(P.corolla, 0.72), { f: 'throat', w: 0.6, sil: false }); }
  if (q.kind === 'fallen') return;
  hulls(P.calyx, seq(6, (i) => i * 0.15), 'calyx');
}
function drawPlant(g, v) {
  const f = FLAT[v], B = D.base, [bx, bz] = B.at; if (v === 'top') g.circle(bx, -bz, B.r, { f: 'base' }); else { const h = v === 'front' ? bx : bz; g.shape([...P.BASE.map(([r, y]) => [h + r, y]), ...[...P.BASE].reverse().map(([r, y]) => [h - r, y])], { f: 'base' }); const k = seq(31, (i) => -1 + i / 15), top = (t) => { let y = 0; for (const o of k) if (o * o + t * t <= 1) y = max(y, P.ground(...(v === 'front' ? [bx + t * (B.r - 5), bz + o * (B.r - 5)] : [bx + o * (B.r - 5), bz + t * (B.r - 5)]))); return y || B.h - 0.7; }; g.shape([...k.map((t) => [h + t * (B.r - 5), top(t)]), [h + B.r - 5, B.h - 0.8], [h - B.r + 5, B.h - 0.8]], { f: 'moss', w: 0.8 }); }
  if (v === 'top') g.circle(bx, -bz, B.r - 6, { f: 'moss', w: 0.8 });
  tubeLine(g, v, P.twig, 24, 'bark'); tubeLine(g, v, P.branch, 20, 'bark'); tubeLine(g, v, P.vine, 60, 'calyx');
  const all = []; for (const l of P.LEAVES) { all.push([mean([l.mid.at(0.5)], v) - 6, () => tubeLine(g, v, l.mid, 14, 'calyx')]); for (const q of l.lets) { const line = [...seq(10, (i) => P.leafAt(q, i / 9, 1, 0, false)), ...seq(10, (i) => P.leafAt(q, 1 - i / 9, -1, 0, false))]; all.push([mean(line, v), () => { g.shape(line.map(f), { f: 'leaf', w: 0.8 }); g.curve([0, 0.5, 1].map((u) => f(P.leafAt(q, u, 0))), { s: 'vein', w: 0.7 }); }]); } }
  all.push([mean([P.FALLEN.put([0, 30, 0])], v), () => drawFlower(g, v, P.FALLEN)]); P.FLOWERS.forEach((q, i) => all.push([mean([q.put([0, 30, 0])], v), () => { tubeLine(g, v, P.stalks[i], 8, 'calyx'); drawFlower(g, v, q); }]));
  all.sort((a, b) => a[0] - b[0]).forEach(([, d]) => d());
}
const F = FLAT.front, tip = put('Head', [D.bill.base[0] - D.bill.length, D.bill.base[1], 0]), end = put('T5L', [D.tail.root[0] + 25, D.tail.root[1], 14]);
export default defineSheet({
  id: 'hummingbird', title: '蜂鳥', sub: '紅喉北蜂鳥（雄）懸停在凌霄花前　·　實物大小　·　喙尖到尾端約 84 mm', unit: 'mm', grid: 20, layout: 'tall',
  bounds: { x: [-174, 78], y: [0, 190], z: [-66, 58] },
  palette: [
    { key: 'back', name: '背羽 金屬綠', hex: '#2f8c4e' }, { key: 'ruby', name: '喉 紅寶石', hex: '#c4122f' }, { key: 'pale', name: '胸腹 灰白', hex: '#dcd8cb' }, { key: 'wing', name: '飛羽 黑褐帶紫', hex: '#4b444c' }, { key: 'bill', name: '喙與眼 黑', hex: '#17171a' }, { key: 'line', name: '羽軸', hex: '#a59c98' },
    { key: 'flower', name: '花冠 橘紅', hex: '#e0592a' }, { key: 'lobes', name: '花瓣 朱紅', hex: '#d63a1e' }, { key: 'throat', name: '花喉 橙黃', hex: '#f0a04a' }, { key: 'calyx', name: '花萼與莖 綠褐', hex: '#8d8a45' }, { key: 'leaf', name: '葉', hex: '#4f8a3f' }, { key: 'vein', name: '葉脈', hex: '#a9c27a' }, { key: 'bark', name: '枝幹', hex: '#77604c' }, { key: 'moss', name: '苔', hex: '#6f8a3c' }, { key: 'base', name: '底座 胡桃木', hex: '#5a3826' },
  ],
  notes: [`懸停時身體斜 ${D.hover.pitch}°，頸子把喙帶回花的方向`, `翅膀長 ${D.wing.tip} mm，初級飛羽 10 根、次級 6 根，每根一支關節`, `翅膀前後擺 ${S0.K.swing.toFixed(0)}°，由「升力＝體重」算出來`, `花冠長 ${D.flower.corolla} mm，花蜜在最底；喙只有 ${D.bill.length} mm，剩下的路靠舌頭`, '左半身羽衣可以拿下來，裡面是胸肌、骨骼與繞過頭骨的舌骨'],
  views: {
    front(g) {
      drawPlant(g, 'front'); drawBird(g, 'front');
      g.dim(F(tip), F(end), `喙尖到尾端 ${Math.hypot(tip[0] - end[0], tip[1] - end[1]).toFixed(0)}`, 52).dim([D.base.at[0] - D.base.r, 0], [D.base.at[0] + D.base.r, 0], `底座 ${D.base.r * 2}`, -8).dim(F(P.FLOWERS[0].put([0, 0, 0])), F(P.FLOWERS[0].put([0, D.flower.corolla, 0])), `花冠 ${D.flower.corolla}`, -24);
      g.note(F(put('Head', [-24, -2, 5])), [-10, 78], '喉羽會變色').note(F(D.perch.at), [62, 34], '停棲的細枝');
    },
    side(g) { drawBird(g, 'side'); drawPlant(g, 'side'); g.note(FLAT.side(put('P10L', [D.shoulder[0] + 0.9, 3.6, 49.1])), [46, 128], '翅膀正要往前揮'); },
    top(g) { drawPlant(g, 'top'); drawBird(g, 'top'); g.note([D.perch.at[0], -D.perch.at[2]], [40, -44], '枝子往前彎，鳥才能側對著人停'); },
  },
});
