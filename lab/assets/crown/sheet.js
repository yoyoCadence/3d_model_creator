// 寶石王冠 — three-view sheet. Drawn before the model; model.js reads every number from D.
import { defineSheet } from '../../kit/sheet.js';
import { spline } from '../../kit/geo.js';
import { stone, outline } from './gems.js';

const RAD = Math.PI / 180;
// Heights inside D are the crown's own (0 = the edge of the fur); the crown stands on the cushion at `seat`.
export const D = {
  seat: 52,
  ring: { rx: 91, rz: 96, lean: 0.075 },                                        // outer face of the band's field at y = 0, and how far it leans out per mm of height
  fur: { y0: 0, y1: 26, out: 8, tails: 22, tail: 11 },
  band: { y0: 22, y1: 64, rim: 6.4, proud: 2.2, thick: 3.4, pearl: 4.3 },        // rims carry a pearl row each and stand proud of the field
  // eight big stones on the band (deg from the front, cut, width, height, colour) — different on purpose, the front one rules
  mains: [[0, 'cushion', 25, 21.5, 'sapphire'], [45, 'oval', 21, 16, 'ruby'], [90, 'emerald', 22, 16.5, 'emerald'], [135, 'oval', 20, 16, 'sapphire'], [180, 'cushion', 22, 19, 'ruby'], [225, 'oval', 20, 16, 'sapphire'], [270, 'emerald', 22, 16.5, 'emerald'], [315, 'oval', 21, 16, 'ruby']],
  small: { cabochon: [7.5, 10.5], round: 8.6 },                                  // between them, alternating
  // tall ornament: a flame-lotus. Each petal: centre line [x, y, half width], y from the top of the band
  lotus: {
    centre: [[0, 5, 3.4], [0, 14, 8.6], [0, 26, 12.2], [0, 37, 10.4], [0, 48, 5.4], [0, 61, 0.35]],
    inner: [[4, 7, 2.6], [10.5, 15, 5.2], [16.6, 26, 6], [19.6, 36, 4.4], [20.4, 47, 0.35]],
    outer: [[4, 4.5, 2.4], [12, 7, 4.1], [20.5, 11.5, 4.8], [26.6, 19.5, 3.6], [27.4, 29, 0.35]],
    pear: [13.6, 20.5, 26.5], round: [9.4, 5.6], stones: ['ruby', 'emerald', 'sapphire', 'emerald'],   // pear: w, h, y;  round: diameter, y;  colour of the pear, front first
  },
  // low ornament at the diagonals: a rosette on two curling leaves, with a pearl
  rosette: { y: 22.5, stone: 12.6, petal: [[0, 5, 3.2], [0, 10.5, 6.2], [0, 15.5, 5], [0, 19.6, 0.4]], leaf: [[1.5, 2.2, 1.8], [7, 4.4, 3], [13.6, 5.6, 3.1], [18.6, 9.6, 2.2], [19, 15, 0.35]], pearl: [7, 46] },
  // pointed hoop between them, a pear drop swinging in it
  hoop: { at: 24.6, half: 6.6, top: 27, pearl: 5.2, drop: [6.8, 12.5], pivot: 22 },
  // half arch: [radius at the side, height], from behind the lotus to the dip in the middle
  arch: { line: [[90, 58], [94.5, 84], [96.5, 106], [92.5, 130], [81, 150], [63, 161.5], [44, 161.5], [27, 154], [13, 147.5], [0, 145.5]], w0: 14.5, w1: 8.6, thick: 3.6, pearl: 4 },
  cap: { top: 141, puff: 0.93 },
  orb: { y: 168, r: 15.4, collar: 149 },
  finial: { y0: 182, petal: 17.5, pear: [12.4, 23, 204], pearl: [6, 220] },
  height: 224,
  cushion: { half: 122, corner: 130, seam: 27, top: 60, pitch: 60, cord: 5.4, tassel: [11, 30, 152] },   // tassel: head radius, skirt length, tip reach
};
export const total = D.seat + D.height;

// ---------------------------------------------------------------- placing things round the crown
/** Point on the crown: turn (deg, 0 = front, 90 = object's left), height, distance outward from the field of the band. */
export const place = (deg, y, out = 0) => { const a = deg * RAD, f = D.ring.lean * y + out; return [Math.sin(a) * (D.ring.rx + f), y, Math.cos(a) * (D.ring.rz + f)]; };
const R0 = (D.ring.rx + D.ring.rz) / 2;
/** Millimetres along the band -> degrees. */
export const degrees = (mm) => mm / (R0 + D.ring.lean * 60) / RAD;
/** Outline of a petal from its centre line; also used for the metal of the model. */
export function petal(line, n = 14, grow = 0) {
  const s = spline(line), L = [], R = []; for (let i = 0; i <= n; i++) { const t = i / n, p = s(t), a = s(Math.max(0, t - 0.02)), b = s(Math.min(1, t + 0.02)), l = Math.hypot(b[0] - a[0], b[1] - a[1]), w = Math.max(0.2, p[2]) + grow; L.push([p[0] - (b[1] - a[1]) / l * w, p[1] + (b[0] - a[0]) / l * w]); R.push([p[0] + (b[1] - a[1]) / l * w, p[1] - (b[0] - a[0]) / l * w]); } return [...L, ...R.reverse()];
}
const flip = (pts) => pts.map(([x, y]) => [-x, y]);

const GEM = { sapphire: ['#2348b5', '#0f2670', '#6f95ee'], ruby: ['#c01535', '#730a1e', '#f0697d'], emerald: ['#12895a', '#085033', '#66d2a4'], diamond: ['#dfe8f0', '#8fa1b3', '#ffffff'] };
/** A stone in plan with its true facets. map: local mm -> view. */
function gem(g, map, cut, w, h, colour, halo = 0) {
  const [f, line, lit] = GEM[colour];
  if (halo) { g.shape(outline(cut, w, h, halo).map(map), { f: 'gold', w: 1 }); const ring = outline(cut, w, h, halo * 0.52, cut === 'emerald' ? 8 : Math.round((w + h) * 1.57 / 2.9)); if (cut !== 'emerald') for (const p of ring) g.circle(...map(p), 0.95, { f: 'diamond', w: 0.5, sil: false }); else ring.forEach((p, i) => { const q = ring[(i + 1) % 8], n = Math.max(1, Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]) / 2.8)); for (let k = 0; k < n; k++) g.circle(...map([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]), 0.95, { f: 'diamond', w: 0.5, sil: false }); }); }
  g.shape(outline(cut, w, h, 0.5).map(map), { f, s: line, w: 1.2 });
  stone(cut, w, h).filter((q) => q.n[2] > 0.05).forEach((q, i) => g.shape(q.poly.map(map), { f: q.part === 'table' ? f : (q.n[0] * -0.5 + q.n[1] * 0.8 > 0.15 ? lit : i % 3 ? f : line), s: line, w: 0.45, sil: false }));
}

// ---------------------------------------------------------------- one elevation, seen from any side
// h(p) and depth(p) turn a crown point into the view; from: the side the viewer stands on, in degrees
function elevation(g, h, from) {
  const C = D.cushion, Y = D.seat, up = (p) => [h(p), p[1] + Y], front = (a) => Math.cos((a - from) * RAD), side = Math.cos(from * RAD) > 0.5 ? D.ring.rx : D.ring.rz, B = D.band;
  const arc = (y, out, n = 48) => Array.from({ length: n + 1 }, (_, i) => up(place(from - 90 + 180 * i / n, y, out)));
  const strip = (y0, y1, o0, o1, st) => g.shape([...arc(y0, o0), ...arc(y1, o1).reverse()], st);
  // cushion: a pinched pillow, tufted
  const H = C.half, T = C.top; for (const k of [-1, 1]) { g.shape([[k * 122, 13], [k * 132, 18], [k * C.tassel[2], 13], [k * (C.tassel[2] + 2), 1], [k * 138, 0], [k * 124, 5]], { f: 'gold', w: 1.2 }); for (let i = 0; i < 6; i++) g.line([[k * 134, 15 - i * 2.4], [k * 151, 11.5 - i * 2.1]], { s: 'recess', w: 0.7 }); g.circle(k * 129, 12, 8.6, { f: 'gold' }); }
  g.path([['M', -C.corner, C.seam], ['C', -H - 1, T * 0.72, -H + 16, T, -H + 48, T], ['L', H - 48, T], ['C', H - 16, T, H + 1, T * 0.72, C.corner, C.seam], ['C', H + 1, 9, H - 14, 0, H - 40, 0], ['L', -H + 40, 0], ['C', -H + 14, 0, -H - 1, 9, -C.corner, C.seam], ['Z']], { f: 'blue', w: 2 });
  for (const [c, a, b] of [[-90, -108, -62], [-30, -60, 0], [30, 0, 60], [90, 62, 108]]) { g.curve([[a, T - (Math.abs(a) > 100 ? 13 : 2)], [(a + c) / 2, T - 13], [c, T - 16], [(c + b) / 2, T - 13], [b, T - (Math.abs(b) > 100 ? 13 : 2)]], { s: 'blueLit', w: 1.3 }); g.curve([[c, T - 16], [c * 1.03, T - 24], [c * 1.04, C.seam + 3]], { s: 'blueLit', w: 1 }); g.circle(c, T - 16, 2.6, { f: 'gold', w: 0.8 }); }
  for (let i = -9; i <= 9; i++) g.line([[i * 12.6, C.seam - 3], [i * 12.2, C.seam - 10]], { s: 'blueLit', w: 0.7 });
  g.curve([[-C.corner, C.seam], [-60, C.seam - 1.5], [0, C.seam - 2], [60, C.seam - 1.5], [C.corner, C.seam]], { f: 'gold', s: 'gold', t: C.cord }); for (let x = -124; x < 126; x += 5) g.line([[x, C.seam - 4], [x + 3, C.seam + 1.5]], { s: 'recess', w: 0.7 });
  // ornaments on the far side first, then the cap, then what stands in front of it
  const items = []; [0, 90, 180, 270].forEach((a, i) => items.push([a, lotus, i])); [45, 135, 225, 315].forEach((a) => items.push([a, rosette])); for (const a of [0, 90, 180, 270]) for (const k of [-1, 1]) items.push([a + k * D.hoop.at, hoop], [a + k * (90 - D.hoop.at) , null]);
  const at = (a, y0 = B.y1) => ([x, y]) => up(place(a + degrees(x), y0 + y, 1.5));
  function lotus(a, i) { const m = at(a), L = D.lotus, z = front(a) > 0 ? 1 : 0; if (Math.abs(front(a)) < 0.1) { g.blob([[-2.4, 0], [-2.6, 26], [-0.6, 60], [0.6, 61], [2.6, 26], [3.4, 6], [2.4, 0]].map(([o, y]) => up(place(a, B.y1 + y, 1.5 + o))), { f: 'gold', w: 1.4 }); g.blob([[2, 17], [5.6, 24], [5.4, 30], [2, 38]].map(([o, y]) => up(place(a, B.y1 + y, 1.5 + o))), { f: L.stones[i], w: 1, sil: false }); return; } for (const p of [L.outer, L.inner]) for (const q of [petal(p), flip(petal(p))]) g.blob(q.map(m), { f: 'gold', w: 1.4 }); for (const p of [L.outer, L.inner]) for (const k of [-1, 1]) for (let t = 0.25; t < 0.86; t += 0.12) { const s = spline(p)(t); g.circle(...m([k * s[0], s[1]]), s[2] * 0.36, { f: 'diamond', w: 0.5, sil: false }); } g.blob(petal(L.centre).map(m), { f: 'gold', w: 1.6 }); if (!z) return; gem(g, ([x, y]) => m([x, y + L.pear[2]]), 'pear', L.pear[0], L.pear[1], L.stones[i], 2.6); gem(g, ([x, y]) => m([x, y + L.round[1]]), 'round', L.round[0], L.round[0], 'diamond', 0); for (let k = 0; k < 4; k++) g.circle(...m([0, 41.5 + k * 3.4]), 1.35 - k * 0.22, { f: 'diamond', w: 0.5, sil: false }); }
  function rosette(a) { const m = at(a), S = D.rosette; for (const q of [petal(S.leaf), flip(petal(S.leaf))]) g.blob(q.map(m), { f: 'gold', w: 1.2 }); for (let k = 0; k < 4; k++) { const c = Math.cos(k * 90 * RAD), s = Math.sin(k * 90 * RAD), q = petal(S.petal).map(([x, y]) => [x * c - y * s, x * s + y * c + S.y]); g.blob(q.map(m), { f: 'gold', w: 1.3 }); const v = [-12.4 * s, 12.4 * c + S.y]; g.circle(...m(v), 1.9, { f: 'diamond', w: 0.5, sil: false }); } g.circle(...m([0, S.pearl[1]]), S.pearl[0] / 2, { f: 'pearl', w: 1 }); if (front(a) > 0) gem(g, ([x, y]) => m([x, y + S.y]), 'round', S.stone, S.stone, 'diamond', 1.6); }
  function hoop(a) { const m = at(a), S = D.hoop, k = S.half; g.curve([[-k, 0], [-k * 1.12, 9], [-k * 0.75, 18], [0, S.top], [k * 0.75, 18], [k * 1.12, 9], [k, 0]].map(m), { f: 'gold', s: 'gold', t: 1.9 }); g.circle(...m([0, S.top + 3]), S.pearl / 2, { f: 'pearl', w: 1 }); if (front(a) > 0) gem(g, ([x, y]) => m([x, y + S.pivot - 2 - S.drop[1] / 2]), 'pear', S.drop[0], S.drop[1], 'diamond', 0); }
  const draw = (list) => list.filter((q) => q[1]).sort((p, q) => front(p[0]) - front(q[0])).forEach(([a, fn, i]) => fn(a, i));
  draw(items.filter(([a]) => front(a) < -0.05));
  // the cap: two puffs seen between the arches
  const k = side / D.ring.rx, puff = [[0, D.cap.top], [14, 145], [34, 148.5], [56, 143.5], [74, 127], [84, 104], [87, 80], [87, 62]].map(([x, y]) => [x * k, y + Y]);
  g.blob([...puff, ...puff.slice().reverse().map(([x, y]) => [-x, y])], { f: 'velvet', w: 1.6 });
  g.mirror(() => { for (const [a, b, c] of [[10, 20, 26], [20, 38, 48], [30, 56, 68]]) g.curve([[4, 141 + Y], [a, 136 + Y], [b * k, 112 + Y], [c * k, 74 + Y]], { s: 'velvetLit', w: 1.2 }); });
  // arches: two in profile, one end on
  const A = D.arch, prof = A.line.map(([r, y]) => [r * k, y + Y]); g.mirror(() => { g.curve(prof, { f: 'gold', s: 'gold', t: A.thick + 1.6 }); g.curve(prof.map(([x, y]) => [x + 0.6, y + 2]), { s: 'recess', w: 0.8 }); const s = spline(prof); for (let i = 0; i <= 40; i++) g.circle(...s(0.1 + i / 40 * 0.86), A.pearl / 2, { f: 'pearl', w: 0.7 }); });
  const end = Array.from({ length: 19 }, (_, i) => { const t = 0.1 + i / 18 * 0.55; return [A.w0 + (A.w1 - A.w0) * t, spline(A.line)(t)[1] + Y]; }); g.shape([...end.map(([w, y]) => [w / 2, y]), ...end.slice().reverse().map(([w, y]) => [-w / 2, y])], { f: 'gold', w: 1.6 });
  for (let i = 0; i < 26; i++) { const t = i / 25, y = 70 + 92 * Math.sin(t * Math.PI / 2) + Y, w = (A.w0 + (A.w1 - A.w0) * (0.1 + t * 0.5)) / 2 + 0.6; for (const q of [-1, 1]) g.circle(q * w, y, A.pearl / 2, { f: 'pearl', w: 0.7 }); if (i % 2 === 0) g.circle(0, y, 1.9, { f: 'diamond', w: 0.6, sil: false }); }
  // fur, band, stones
  const F = D.fur; g.blob([...arc(F.y0 + 1, F.out - 3, 26), ...arc(F.y0 + 9, F.out + 1, 2).slice(2), ...arc(F.y1, F.out - 3, 26).reverse(), ...arc(F.y0 + 9, F.out + 1, 2).slice(0, 1)], { f: 'fur', w: 1.6 });
  for (let i = 0; i < 90; i++) { const a = from - 84 + 168 * ((i * 0.618) % 1), y = 3 + 17 * ((i * 0.7549 + 0.3 * (i % 3)) % 1); g.line([up(place(a, y + 4, F.out)), up(place(a + 0.8, y, F.out))], { s: '#cfc6b4', w: 0.9 }); }
  for (let row = 0; row < 2; row++) for (let i = 0; i < F.tails; i++) { const a = (i + row / 2) / F.tails * 360; if (front(a) < 0.12) continue; const y = 20 - row * 9; g.blob([[-1.1, 0], [-1.7, -5], [0, -F.tail + 1], [1.7, -5], [1.1, 0]].map(([x, v]) => up(place(a + degrees(x), y + v, F.out))), { f: 'tail', w: 0.6 }); }
  strip(B.y0 + B.rim, B.y1 - B.rim, 0, 0, { f: 'satin', w: 1.2 }); strip(B.y0, B.y0 + B.rim, B.proud, B.proud, { f: 'gold', w: 1.4 }); strip(B.y1 - B.rim, B.y1, B.proud, B.proud, { f: 'gold', w: 1.4 });
  const np = 124; for (const y of [B.y0 + B.rim / 2, B.y1 - B.rim / 2]) for (let i = 0; i < np; i++) { const a = i / np * 360; if (front(a) > 0.04) g.circle(...up(place(a, y, B.proud + 1)), B.pearl / 2, { f: 'pearl', w: 0.7 }); }
  const mid = (B.y0 + B.y1) / 2; for (let i = 0; i < 8; i++) for (const q of [-1, 1]) { const a = i * 45, m = at(a, mid); if (front(a + q * 11) < 0.1) continue; g.curve([[15, -7], [21, -9], [26, -4], [24, 1], [20.5, -1]].map(([x, y]) => m([q * x, y])), { s: 'recess', w: 1.6 }); g.curve([[15, 7], [21, 9], [26, 4], [24, -1], [20.5, 1]].map(([x, y]) => m([q * x, y])), { s: 'recess', w: 1.6 }); }
  for (let i = 0; i < 8; i++) { const a = i * 45 + 22.5, m = at(a, mid); if (front(a) < 0.1) continue; if (i % 2) gem(g, m, 'round', D.small.round, D.small.round, 'diamond', 1.6); else { g.ellipse(...m([0, 0]), (D.small.cabochon[0] / 2 + 1.4) * front(a), D.small.cabochon[1] / 2 + 1.4, { f: 'gold', w: 1 }); g.ellipse(...m([0, 0]), D.small.cabochon[0] / 2 * front(a), D.small.cabochon[1] / 2, { f: 'opal', w: 1 }); g.ellipse(...m([-1, 2]), 0.9, 1.5, { f: '#ffffff', s: 'none', sil: false }); } }
  D.mains.filter(([a]) => front(a) > 0.1).forEach(([a, cut, w, hh, c]) => gem(g, at(a, mid), cut, w, hh, c, 3));
  draw(items.filter(([a]) => front(a) >= -0.05));
  // orb and finial
  const O = D.orb, N = D.finial; g.shape([[-11, 146], [11, 146], [9, 150], [6, 152.5], [6, 155], [-6, 155], [-6, 152.5], [-9, 150]].map(([x, y]) => [x, y + Y]), { f: 'gold' }); g.circle(0, O.y + Y, O.r, { f: 'enamel', w: 1.8 });
  for (const q of [-1, 1]) g.curve([[q * 3, O.y + 6 + Y], [q * 8, O.y + 9 + Y], [q * 11, O.y + 6 + Y], [q * 8, O.y + 4 + Y]], { s: 'gold', w: 1.4 }).curve([[q * 3, O.y - 6 + Y], [q * 8, O.y - 9 + Y], [q * 11, O.y - 6 + Y], [q * 8, O.y - 4 + Y]], { s: 'gold', w: 1.4 });
  g.rect(-O.r - 0.7, O.y - 2.4 + Y, O.r + 0.7, O.y + 2.4 + Y, { f: 'gold', w: 1 }, 1); g.rect(-2.2, O.y + Y, 2.2, O.y + O.r + 0.6 + Y, { f: 'gold', w: 1 }, 1); for (let i = -4; i <= 4; i++) g.circle(Math.sin(i * 21 * RAD) * (O.r + 0.4), O.y + Y, 1.3, { f: 'diamond', w: 0.5, sil: false });
  const drop = (q) => [q[0], q[1] + N.pear[2] + Y]; g.shape(outline('pear', N.pear[0], N.pear[1]).map(drop), { f: 'ruby', w: 1.4 }); stone('briolette', N.pear[0], N.pear[1]).filter((f) => f.n[2] > 0).forEach((f, i) => g.shape(f.poly.map(drop), { f: i % 3 ? 'ruby' : '#ef6c80', s: '#730a1e', w: 0.5, sil: false }));
  for (const [x, y, w] of [[-9.6, 199, 1], [9.6, 199, 1], [0, 200, 1]]) g.blob([[x * 0.2 - 3.6, N.y0], [x * 0.75 - 3.8, N.y0 + 8], [x, y], [x * 0.75 + 3.8, N.y0 + 8], [x * 0.2 + 3.6, N.y0]].map(([a, b]) => [a, b + Y]), { f: 'gold', w: 1.2 }); g.circle(0, N.pearl[1] + Y, N.pearl[0] / 2, { f: 'pearl', w: 1 });
}

const B = 154;
export default defineSheet({
  id: 'crown', title: '寶石王冠', sub: '原創設計：焰蓮王冠　·　冠高 224 mm　·　冠圈外徑 189 × 199 mm（略橢圓）　·　連絨墊 308 × 308 × 276 mm', unit: 'mm', grid: 20, layout: 'tall',
  bounds: { x: [-B, B], y: [0, total], z: [-B, B] },
  palette: [
    { key: 'gold', name: '拋光金', hex: '#e3b04b' }, { key: 'satin', name: '緞面金（鏨刻底）', hex: '#c0923a' }, { key: 'recess', name: '凹處暗金', hex: '#7c5a1f' }, { key: 'velvet', name: '帽裡 緋紅絲絨', hex: '#8a1430' }, { key: 'velvetLit', name: '絲絨受光', hex: '#c2486a' },
    { key: 'blue', name: '襯墊 午夜藍絲絨', hex: '#1d2c5e' }, { key: 'blueLit', name: '襯墊受光', hex: '#4d63a8' }, { key: 'sapphire', name: '藍寶石', hex: '#2348b5' }, { key: 'ruby', name: '紅寶石', hex: '#c01535' }, { key: 'emerald', name: '祖母綠', hex: '#12895a' }, { key: 'diamond', name: '鑽石', hex: '#dfe8f0' },
    { key: 'pearl', name: '珍珠', hex: '#f4ecdf' }, { key: 'opal', name: '蛋面月光石', hex: '#9fc4dc' }, { key: 'fur', name: '白貂毛', hex: '#f3efe4' }, { key: 'tail', name: '貂尾', hex: '#231f22' }, { key: 'enamel', name: '寶珠琺瑯', hex: '#1a2f7a' },
  ],
  notes: ['三個特徵：冠圈上高低相間的焰蓮、四道半拱在寶珠下交會、會閃的彩色切面寶石', '切面照刻面角度切：冠部 34.5°、星面 22°、亭部 40.7°', '拱在中央下凹 16 mm，寶珠坐在凹處', '正面主石最大，八顆主石顏色輪替，不做完全對稱', '拋光只給邊與鑲口；底面用緞面加鏨刻，凹處壓暗'],
  views: {
    front(g) {
      elevation(g, (p) => p[0], 0); const Y = D.seat, S = D.band;
      g.dim([-B, 0], [-B, total], '276', 16).dim([B, Y], [B, total], '冠高 224', -20).dim([-place(90, 0, D.fur.out)[0], 0], [place(90, 0, D.fur.out)[0], 0], '毛邊 Ø 199', -30).dim([-B, 0], [B, 0], '308', -56);
      g.note([10, Y + 172], [62, Y + 206], '琺瑯寶珠').note([4, Y + 208], [48, Y + 222], '梨形紅寶石').note([-60 * 1, Y + 162], [-96, Y + 196], '半拱最高點 161').note([-92, Y + 14], [-128, Y + 60], '貂毛邊').note([90, Y + 43], [122, Y + 62], '冠圈高 42').note([-46, D.cushion.top - 14], [-126, 74], '拉扣');
    },
    side(g) { elevation(g, (p) => p[2], 270); const Y = D.seat; g.dim([-D.ring.rz - 10, 0], [D.ring.rz + 10, 0], '毛邊 Ø 209', -30).note([106 * 0.97, Y + 88], [128, Y + 122], '焰蓮高 61').note([-70, Y + 126], [-124, Y + 150], '絲絨在兩拱之間鼓起').note([-141, 8], [-140, 62], '流蘇'); },
    top(g) {
      const C = D.cushion, K = C.corner, H = C.half, up = (p) => [p[0], -p[2]], ring = (y, out, n = 96) => Array.from({ length: n }, (_, i) => up(place(i / n * 360, y, out)));
      for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const e = C.tassel[2] / K; g.shape([[a * (K - 6), b * (K - 14)], [a * K * 1.03, b * K * 0.98], [a * (C.tassel[2] + 1), b * (C.tassel[2] - 13)], [a * C.tassel[2] * 0.985, b * C.tassel[2] * 0.985], [a * (C.tassel[2] - 13), b * (C.tassel[2] + 1)], [a * K * 0.98, b * K * 1.03], [a * (K - 14), b * (K - 6)]], { f: 'gold', w: 1.2 }); g.circle(a * K, b * K, 8.6, { f: 'gold' }); for (let i = -2; i <= 2; i++) g.line([[a * (K + 6 + i), b * (K + 6 - i)], [a * (C.tassel[2] - 5 + i * 3), b * (C.tassel[2] - 5 - i * 3)]], { s: 'recess', w: 0.7 }); }
      const edge = []; for (const q of [0, 1, 2, 3]) { const c = Math.cos(q * 90 * RAD), s = Math.sin(q * 90 * RAD); for (const [x, y] of [[-K, -K], [-66, -H - 1.5], [0, -H], [66, -H - 1.5]]) edge.push([x * c - y * s, x * s + y * c]); } g.blob(edge, { f: 'gold', w: 1.6 }); g.blob(edge.map(([x, y]) => [x * 0.965, y * 0.965]), { f: 'blue', w: 1.4 });
      const P = C.pitch; for (const [x, y] of [[90, 90], [90, 30], [90, -30], [30, 90], [30, -90], [90, -90]]) for (const q of [1, -1]) { for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const a = [q * x + dx * P / 2, q * y + dy * P / 2]; if (Math.max(Math.abs(a[0]), Math.abs(a[1])) < 122) g.line([[q * x, q * y], a], { s: 'blueLit', w: 1.1 }); } g.circle(q * x, q * y, 3.2, { f: 'gold', w: 1 }); }
      g.shape(ring(8, D.fur.out), { f: 'fur', w: 1.6 }); for (let i = 0; i < D.fur.tails; i++) g.line([up(place(i / D.fur.tails * 360, 20, D.fur.out - 3)), up(place(i / D.fur.tails * 360, 10, D.fur.out))], { s: 'tail', w: 3 });
      g.shape(ring(D.band.y1, D.band.proud), { f: 'gold', w: 1.6 }); for (let i = 0; i < 124; i++) g.circle(...up(place(i / 124 * 360, 61, D.band.proud + 1)), D.band.pearl / 2, { f: 'pearl', w: 0.6 }); g.shape(ring(D.band.y1, -D.band.thick), { f: 'velvet', w: 1.4, sil: false });
      // four puffs of the cap with their gathers
      for (let q = 0; q < 4; q++) { const a0 = q * 90 + 45, lobe = [[5, 0], [30, 30], [70, 38], [88, 22], [90, 0], [88, -22], [70, -38], [30, -30]].map(([r, d]) => up(place(a0 + d * 1.05, 0, 0)).map((v) => v * r / 94)); g.blob(lobe, { f: 'velvet', s: '#5c0b1e', w: 1.2, sil: false }); for (const d of [-24, -12, 0, 12, 24]) g.curve([10, 40, 82].map((r, i) => up(place(a0 + d * (0.7 + i * 0.25), 0)).map((v) => v * r / 94)), { s: 'velvetLit', w: 1 }); }
      const wedge = (a, half, out) => g.blob([[-half, 0.5], [-half * 0.6, out * 0.7], [0, out], [half * 0.6, out * 0.7], [half, 0.5], [0, -2.5]].map(([x, o]) => up(place(a + degrees(x), D.band.y1, 1 + o))), { f: 'gold', w: 1.2 });
      for (const a of [0, 90, 180, 270]) { wedge(a, D.lotus.outer[4][0], 6); for (const k of [-1, 1]) { g.circle(...up(place(a + k * D.hoop.at, 94, 1)), D.hoop.pearl / 2, { f: 'pearl', w: 0.8 }); } } for (const a of [45, 135, 225, 315]) { wedge(a, 19, 5); g.circle(...up(place(a, 110, 2)), D.rosette.pearl[0] / 2, { f: 'pearl', w: 0.8 }); }
      const A = D.arch; for (const a of [180, 90, 270, 0]) { const c = Math.cos(a * RAD), s = Math.sin(a * RAD), k = a % 180 ? 1 : D.ring.rz / D.ring.rx, m = (w, r) => [s * r * k + c * w, -c * r * k + s * w]; g.shape([[A.w1 / 2, 8], [A.w0 / 2, 96], [-A.w0 / 2, 96], [-A.w1 / 2, 8]].map(([w, r]) => m(w, r)), { f: 'gold', w: 1.4 }); for (let i = 0; i < 21; i++) { const r = 14 + i * 4.1, w = A.w1 / 2 + (A.w0 - A.w1) / 2 * (r / 96) + 0.4; for (const q of [-1, 1]) g.circle(...m(q * w, r), A.pearl / 2, { f: 'pearl', w: 0.6 }); if (i % 1 === 0) g.circle(...m(0, r), 1.7, { f: 'diamond', w: 0.5, sil: false }); } }
      g.circle(0, 0, D.orb.r + 0.7, { f: 'gold' }); g.circle(0, 0, D.orb.r - 0.8, { f: 'enamel' }); for (let q = 0; q < 4; q++) { const a = q * 90 * RAD, c = Math.cos(a), s = Math.sin(a); g.blob([[-4, 2], [-4.4, 6], [0, 10.6], [4.4, 6], [4, 2]].map(([x, y]) => [x * c - y * s, x * s + y * c]), { f: 'gold', w: 1 }); } g.circle(0, 0, D.finial.pear[0] / 2, { f: 'ruby' }); g.circle(0, 0, D.finial.pearl[0] / 2, { f: 'pearl' });
      g.note([90, 90], [120, 170], '拉扣，菱格間距 60').dim([-B, -B], [B, -B], '308', -26).note([-60, -60], [-120, -168], '帽裡四瓣，收向中央');
    },
  },
});
