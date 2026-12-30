// Three views of the seahorse holding a stem of sea grass. h, v in centimetres; the bottom of the sand is 0.
import { defineSheet } from '../../kit/sheet.js';
import { D, N, HIP, HOLD, Q, TAU, chain, range, clamp, plate, rayAt, add, girth, LEN } from './size.js';
import { BLADES, SHOOTS, bladeAt, leafAt, ground } from './scene.js'; import { HEADTILT, headFrame } from './pose.js';
export * from './size.js'; void HEADTILT;
const { sin, cos, PI, max, min } = Math, B = D.base, C = chain(HOLD.hip, HOLD.joints), put = (f, p) => add(f.p, Q.rot(f.q, p));
const envelope = (pts, step = 0.25) => { const L = new Map(); for (const [h, v] of pts) { const k = Math.round(v / step), e = L.get(k); if (!e) L.set(k, [h, h]); else { e[0] = min(e[0], h); e[1] = max(e[1], h); } } const K = [...L.keys()].sort((a, b) => a - b); return [...K.map((k) => [L.get(k)[1], k * step]), ...K.reverse().map((k) => [L.get(k)[0], k * step])]; };
/** Outline of every ring, seen along an axis: a hull of its corner points. */
const hull = (P) => { const s = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (L) => { const o = []; for (const p of L) { while (o.length > 1 && x(o.at(-2), o.at(-1), p) <= 0) o.pop(); o.push(p); } o.pop(); return o; }; return [...half(s), ...half(s.reverse())]; };
const rings = (pick) => range(N, (i) => hull(range(18, (j) => [-1, 1].flatMap((s) => [0, 0.6, 1.1].map((u) => { const p = plate(i, u, j / 17); return pick(put(C.ring[i], [p[0], p[1], p[2] * s])); }))).flat()));
const H = headFrame(C.neck), hp = (p) => put(H, p), HEAD = [[[0.82, 0.6, 0], 0.7], [[0.3, 0.3, 0], 0.62], [[0.0, -0.3, 0], 0.52], [[0.2, 1.0, 0], 0.3], [[0.12, 1.42, 0], 0.2], [[-0.4, 0.3, 0], 0.4], [[1.35, 0.42, 0], 0.36]], fin = [...range(9, (r) => { const o = rayAt(r * 2), f = C.ring[o.ring]; return put(f, o.p); }), ...range(9, (r) => { const o = rayAt(16 - r * 2), f = C.ring[o.ring]; return put(f, add(o.p, [-cos(o.fan), sin(o.fan), 0], o.high)); })];
function scene(k, h) {
  const F = h(1, 0) === 1, R = F ? B.rx : B.rz, O = F ? B.rz : B.rx, crest = range(61, (i) => { const u = (i / 30 - 1) * 0.985, r = Math.sqrt(1 - u * u); let y = 0; for (let j = -20; j <= 20; j++) { const w = j / 20 * r * O; y = max(y, F ? ground(u * R, w) : ground(w, u * R)); } return [u * R, y]; }); k.shape([[-R * 0.92, 0], [R * 0.92, 0], ...crest.reverse()], { f: 'sand' });
  for (const [x, z, s, t] of [[-8.3, -3.9, 1, 0], [6.6, 1.6, 0.7, 140 * PI / 180]]) for (const [a, y, b, r] of [[-0.62, 1.35, 0.15, 0.3], [0.35, 1.8, -0.25, 0.31], [0.95, 0.95, 0.5, 0.26]]) { const X = x + s * (a * cos(t) + b * sin(t)), Z = z + s * (b * cos(t) - a * sin(t)), y0 = ground(x, z) - 0.1; k.line([[h(x + s * a * 0.6, z + s * b * 0.6), y0 + 0.1], [h(X, Z), y0 + y * s]], { s: 'sponge', t: 2 * r * s }); }
}
const leaves = (k, h) => { SHOOTS.forEach(([x, z, , t], i) => { const r = i ? 0.3 * (0.7 + 0.3 * t) : D.stem.r; k.shape([[h(x, z) - r, 1.2], [h(x, z) + r, 1.2], [h(x, z) + r, i ? ground(x, z) + 2.6 * t : D.stem.top], [h(x, z) - r, i ? ground(x, z) + 2.6 * t : D.stem.top]], { f: 'stem' }); }); for (const b of BLADES) { const e = (s) => range(14, (i) => { const p = leafAt(b, i / 13, s); return [h(p[0], p[2]), p[1]]; }); k.shape([...e(-1), ...e(1).reverse()], { f: 'leaf' }); } };
const beast = (k, pick) => { for (const o of rings(pick)) k.shape(o, { f: 'hide' }); for (const [p, r] of HEAD) { const c = pick(hp(p)); k.circle(c[0], c[1], r, { f: 'hide' }); } k.line([pick(hp([1.2, 0.42, 0])), pick(hp([2.95, 0.21, 0]))], { s: 'hide', t: 0.38 }); };
function front(k) { scene(k, (x) => x); leaves(k, (x) => x); const pick = ([x, y]) => [x, y]; k.shape(fin.map(pick), { f: 'fin' }); beast(k, pick); const e = pick(hp([1.02, 0.62, 0])); k.circle(e[0], e[1], 0.29, { f: 'eye' }); const s = C.ring[HIP + 4], pouch = range(20, (i) => { const a = i / 20 * TAU, p = put(s, [0.75 + 0.62 * cos(a), 0.45 + 1.0 * sin(a), 0]); return pick(p); }); k.shape(pouch, { f: 'pouch' }); k.note([C.ring[5].p[0], C.ring[5].p[1]], [-9, 14], '身體 11 環'); k.note([C.ring[HIP + 8].p[0], C.ring[HIP + 8].p[1]], [-9, 5.6], '尾巴 36 環'); k.note(fin[13], [-9, 10.4], '背鰭 17 根鰭條'); }
function side(k) { scene(k, (x, z) => z); leaves(k, (x, z) => z); beast(k, ([, y, z]) => [z, y]); }
function top(k) { k.shape(range(60, (i) => [B.rx * cos(i * TAU / 60), B.rz * sin(i * TAU / 60)]), { f: 'sand' }); for (const b of BLADES) k.curve(range(6, (i) => { const p = bladeAt(b, i / 5); return [p[0], -p[2]]; }), { s: 'leaf', t: 0.5 }); beast(k, ([x, , z]) => [x, -z]); }
void PI; void girth; void LEN;
export default defineSheet({
  id: 'seahorse', title: '海馬', sub: '一圈圈骨板疊成身體，尾巴捲住海草', unit: 'cm', grid: 5,
  bounds: { x: [-10.9, 10.9], y: [0, 18.9], z: [-9.5, 9.5] },
  palette: [{ key: 'hide', name: '骨板與皮膚', hex: '#f0b422' }, { key: 'fin', name: '鰭', hex: '#ffe9ae' }, { key: 'pouch', name: '育兒袋', hex: '#fbe6a2' }, { key: 'eye', name: '眼睛', hex: '#5a2c0c' }, { key: 'leaf', name: '海草葉', hex: '#4f8f2e' }, { key: 'stem', name: '葉鞘', hex: '#8f9a4c' }, { key: 'sand', name: '沙', hex: '#c9b48a' }, { key: 'sponge', name: '海綿', hex: '#c4568a' }],
  notes: ['拉直約 14 公分', '身體 11 環，每環 7 條稜；尾巴 36 環，每環 4 片骨板', '背鰭站在 3 個環上，每秒擺約 38 次', '頭長是吻長的 2.3 倍'],
  views: { front, side, top },
});
