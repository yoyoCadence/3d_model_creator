// 經典漢堡 — three-view sheet. Drawn before the model; model.js reads every number, outline and seed position from D.
// Azimuth a: x = r cos a, z = r sin a, so 90 degrees is the front (+z). Burger layers are measured from the burger's own axis.
import { defineSheet } from '../../kit/sheet.js';

const TAU = Math.PI * 2, RAD = Math.PI / 180, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const random = (s) => () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export const D = {
  board: { r: 88, h: 14 },
  paper: { half: 71, rot: 17, at: [-3, 3], check: 11 },                    // a square sheet, wider across the corners than the board
  axis: [-14, -5],                                              // the burger stands off-centre and leaves room for the fries
  bunB: { y: 15, h: 16, profile: [[40, 0], [51, 1], [57.5, 4.7], [60, 9.4], [59.5, 13], [57, 16]] },          // [radius, height] from the paper up to the cut
  bunT: { y: 84, h: 42, profile: [[53, 0], [58.5, 1.6], [61.6, 6.5], [62, 12.5], [59.8, 20], [53.5, 28], [43, 34.6], [29, 39.4], [14, 41.6], [0, 42]] },
  lettuce: { y: 32, r: 71, waves: [[6, 1.5, 0], [15, 3.4, 1.3], [27, 3.6, 0.4]] },                       // the edge: [waves round the leaf, height, phase]
  tomato: { y: 34, r: 30.5, t: 5.2, at: [[-6, 28], [-21, -20], [28, -9]] },                                   // three slices, [x, z] from the axis
  patty: [{ y: 41, h: 16, r: 58.5, at: [1.5, 1] }, { y: 59, h: 16, r: 57.5, at: [-1.5, 0.5] }],
  cheese: [{ y: 59.4, half: 52, rot: 12, t: 2.5, at: [2, 1] }, { y: 77.4, half: 52.5, rot: 52, t: 2.5, at: [-1, 1.5] }],
  pickle: { y: 78, r: 17, t: 3.2, at: [[-27, 34], [11, 43], [43, 12], [28, -34], [-42, -8]] },
  onion: { y: 80, t: 3.4, rings: [[5, 25, 33], [-25, 6, 31], [25, -14, 31], [-8, -29, 28], [6, 6, 17]] }, // [x, z, ring radius]
  drips: [[58, 9, 6], [104, 19, 7], [128, 7, 5.5], [200, 15, 7], [262, 9, 6], [330, 13, 6.5]], // sauce: [azimuth, how far it runs down, width]
  // fries: [x, z, y of the middle, direction in degrees from +z, tilt, length, thickness]
  fries: [[61, -18, 19.4, 14, 0, 64, 8.6], [70, 12, 19.2, -9, 0, 58, 8.2], [56, 30, 19.5, -24, 0, 66, 8.8], [38, 60, 19.2, 62, 0, 52, 8.2], [64, 14, 27.6, 32, 3, 62, 8.4], [57, 24, 28.2, -40, -6, 54, 8]],
};

/** Distance from the middle to the edge of a square sheet with rounded corners, in direction a. */
export const square = (a, half, rot, n = 10) => { const c = Math.abs(Math.cos(a - rot * RAD)), s = Math.abs(Math.sin(a - rot * RAD)); return half / (c ** n + s ** n) ** (1 / n); };
/** The lettuce edge: three wavelengths on top of each other, as in a leaf that grew faster at the rim. Returns [radius, height]. */
export const uneven = (a) => a + 0.1 * Math.sin(3 * a + 1) + 0.03 * Math.sin(8 * a); // no two waves are equally long
export const frill = (a) => { const L = D.lettuce, w = uneven(a); return [L.r + 2.4 * Math.sin(5 * a + 0.6), L.y - 1.5 + L.waves.reduce((s, [n, h, p]) => s + h * Math.sin(n * w + p), 0)]; };

/** Point on the top bun's outline: u = 0 at the pole, 1 at the cut. Returns [radius, height above the cut]. */
const P = (() => { const q = D.bunT.profile.slice().reverse(), N = q.length, e = (i) => (i < 0 ? [-q[1][0], q[1][1]] : i >= N ? q[N - 1] : q[i]), out = []; // Catmull-Rom, mirrored at the pole so the top is round
  for (let i = 0; i < N - 1; i++) for (let k = 0; k < 10; k++) { const t = k / 10, [a, b, c, d] = [e(i - 1), e(i), e(i + 1), e(i + 2)]; out.push([0, 1].map((m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t ** 3))); } return [...out, q[N - 1]]; })(), arc = P.reduce((l, p, i) => (i ? [...l, l[i - 1] + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1])] : [0]), []);
export const domeArc = arc[arc.length - 1];
export const dome = (u) => { const s = clamp(u) * domeArc; let i = 1; while (i < P.length - 1 && arc[i] < s) i++; const t = (s - arc[i - 1]) / (arc[i] - arc[i - 1]); return [lerp(P[i - 1][0], P[i][0], t), lerp(P[i - 1][1], P[i][1], t)]; };
/** Sesame: dart throwing with a minimum distance, thinning out towards the side. [u, azimuth, turn, size] */
export const seeds = (() => {
  const r = random(12), out = [], xyz = (u, a) => { const [q, y] = dome(u); return [q * Math.cos(a), y, q * Math.sin(a)]; };
  for (let i = 0; i < 6000 && out.length < 138; i++) { const u = Math.sqrt(r()) * 0.8, a = r() * TAU, keep = 1 - clamp((u - 0.42) / 0.38) ** 1.4, clump = 0.62 + 0.38 * Math.sin(3 * a + 7 * u); if (r() > keep * clump) continue; const p = xyz(u, a), gap = 5.4 + 2.6 * r(); if (out.every((q) => Math.hypot(...q.p.map((v, k) => v - p[k])) > gap)) out.push({ u, a, turn: r() * TAU, size: 0.88 + 0.26 * r(), p }); }
  return out;
})();

// ---------------------------------------------------------------- drawing helpers
// a view is where the camera stands: h(x, z) runs to the right, d(x, z) towards the eye, a0 is the azimuth at the right-hand edge
const FRONT = { h: (x) => x, d: (x, z) => z, a0: 0 }, SIDE = { h: (x, z) => z, d: (x) => -x, a0: 90 };
const hull = (pts) => { const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l) => { const o = []; for (const q of l) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (q[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (q[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(q); } o.pop(); return o; }; return [...half(p), ...half(p.reverse())]; };
const fryBox = ([x, z, y, dir, tilt, L, w]) => { const s = Math.sin(dir * RAD), c = Math.cos(dir * RAD), t = Math.tan(tilt * RAD); return (i, j, k) => [x + s * i * L / 2 + c * j * w / 2, y + t * i * L / 2 + k * w / 2, z + c * i * L / 2 - s * j * w / 2]; };
/** The near half of a round thing between two heights: lo and hi are heights by azimuth, r the radius (rHi: radius of the upper edge). */
function belt(g, V, r, lo, hi, style, n = 120, rHi = r) {
  const c = V.h(...D.axis), A = range(n + 1, (i) => (V.a0 + 180 * i / n) * RAD), at = (f, q) => A.map((a, i) => [c + q(a) * Math.cos(Math.PI * i / n), f(a)]);
  g.shape([...at(hi, rHi), ...at(lo, r).reverse()], style);
}

function fries(g, V, top = false) {
  for (const f of D.fries) { const B = fryBox(f), pr = ([x, y, z]) => (top ? [x, -z] : [V.h(x, z), y]), all = [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => pr(B(i, j, k)))));
    g.shape(hull(all), { f: 'fry' }); g.shape([[-0.94, -0.6], [0.94, -0.6], [0.94, 0.6], [-0.94, 0.6]].map(([i, j]) => pr(B(i, j, 1))), { f: 'fryLight', s: 'none', sil: false }); if (top) g.line([pr(B(-0.8, 0.2, 1)), pr(B(0.7, 0.1, 1))], { s: 'fry', w: 1.2 }); }
}
function board(g, V) {
  const B = D.board, c = V === FRONT ? 1 : 2; g.rect(-B.r, 0, B.r, B.h, { f: 'board' }, 4); g.line([[-B.r + 1, B.h - 3.4], [B.r - 1, B.h - 3.4]], { s: 'boardDark', w: 1 });
  for (let i = 0; i < 5; i++) g.curve([[-B.r + 3, 2 + i * 1.9], [-40, 2.4 + i * 1.8 + (i * c) % 2 * 0.6], [20, 1.8 + i * 2], [B.r - 3, 2.2 + i * 1.9]], { s: 'boardDark', w: 0.7, o: 0.55 });
  // the paper: its corners hang over the edge
  const Q = D.paper, half = range(121, (i) => (V.a0 + 180 * i / 120) * RAD).map((a) => { const r = square(a, Q.half, Q.rot, 24), x = Q.at[0] + r * Math.cos(a), z = Q.at[1] + r * Math.sin(a), d = Math.hypot(x, z), over = Math.max(0, d - B.r), k = Math.min(1, (B.r + over * 0.62) / d); return [V.h(x, z) * k, B.h + 0.5 - over * 0.72]; });
  g.shape([...half.map(([h]) => [h, B.h + 1.3]), ...half.slice().reverse()], { f: 'paper', w: 1.1 });
}
function patty(g, V, k) {
  const Q = D.patty[k], rough = (a, s) => 0.9 * Math.sin(19 * a + s) + 0.6 * Math.sin(37 * a + 2 * s) + 0.4 * Math.sin(71 * a + s), r = random(31 + k + V.a0), c = V.h(...D.axis);
  belt(g, V, (a) => Q.r + rough(a, k), (a) => Q.y + 0.7 * rough(a, 2 + k), (a) => Q.y + Q.h + 0.5 * rough(a, 5 + k), { f: 'patty', w: 1.8 });
  for (let i = 0; i < 120; i++) { const t = Math.asin(2 * r() - 1), h = c + Q.r * 0.97 * Math.sin(t), y = Q.y + 1.6 + (Q.h - 3.2) * r(), w = (0.8 + 1.6 * r()) * Math.max(0.3, Math.cos(t)), q = 0.5 + 1.0 * r(); g.blob([[h - w, y], [h - w * 0.2, y + q], [h + w, y + q * 0.3], [h + w * 0.3, y - q]], { f: r() < 0.62 ? 'char' : 'pattyLight', s: 'none', sil: false }); }
}
function cheese(g, V, k) {
  const C = D.cheese[k], edge = D.patty[k].r - 1.5, reach = (a) => square(a, C.half, C.rot), over = (a) => Math.max(0, reach(a) - edge);
  const r = (a) => Math.min(reach(a), edge + 1.5 + 1.2 * clamp(over(a) / 3)), low = (a) => C.y - C.t * 0.55 - over(a) * 1.42 + 0.35 * Math.sin(17 * a);
  belt(g, V, r, low, () => C.y + C.t * 0.4, { f: 'cheese', w: 1.6 });
  belt(g, V, (a) => r(a) * 0.985, (a) => lerp(low(a), C.y, 0.45) , () => C.y + C.t * 0.1, { f: 'cheeseLight', s: 'none', sil: false });
}
function lettuce(g, V) {
  const L = D.lettuce, c = V.h(...D.axis);
  const tuck = () => 57; // the leaf disappears under the tomato here
  for (const [k, q] of [[1, 0], [-1, 1]]) g.blob([[56, 35.4], [63, 36.2], [69, 34.6], [71.5, 31.5 - q], [69.5, 28], [66.5, 29 + q], [63.5, 25.6], [60, 27.5], [55, 27]].map(([r, y]) => [c + k * r, y]), { f: k > 0 ? 'leafDark' : 'leaf' }); // the lobes seen edge on
  belt(g, V, (a) => frill(a + 0.2)[0] - 3, (a) => frill(a + 0.2)[1] - 1.5, () => L.y + 3, { f: 'leafDark' }, 260, tuck);
  belt(g, V, (a) => frill(a)[0], (a) => frill(a)[1] - 1.6, () => L.y + 2.4, { f: 'leaf', w: 1.6 }, 300, tuck);
  belt(g, V, (a) => frill(a)[0] - 0.4, (a) => frill(a)[1] - 1.2, (a) => frill(a)[1] + 0.5, { f: 'leafLight', s: 'none', sil: false }, 300);
  for (let i = 1; i < 34; i++) { const t = Math.PI * i / 34, a = V.a0 * RAD + t, [r, y] = frill(a); g.line([[c + 56 * Math.cos(t), L.y + 1.4], [c + r * Math.cos(t + 0.02), y]], { s: 'leafDark', w: i % 3 ? 0.7 : 1.2 }); }
}
function slab(g, V, [x, z], R, y0, y1, style, core) { const h = V.h(...D.axis) + V.h(x, z); g.rect(h - R, y0, h + R, y1, style, (y1 - y0) * 0.42); if (core) g.rect(h - R + 1.8, y0 + (y1 - y0) * 0.32, h + R - 1.8, y1 - (y1 - y0) * 0.3, { f: core, s: 'none', sil: false }, 0.8); }
const byDepth = (V, list) => list.slice().sort((p, q) => V.d(p[0], p[1]) - V.d(q[0], q[1]));

function buns(g, V) {
  const c = V.h(...D.axis), T = D.bunT, y0 = T.y, out = (k) => range(61, (i) => dome(1 - i / 60)).filter(([, y]) => y >= k);
  const band = (k, wob, f, inset = 0) => { const R = out(k), low = range(31, (i) => { const t = -1 + 2 * i / 30, r = R[0][0] - inset; return [c + t * r, y0 + k + wob * Math.sin(t * 9 + k) + wob * 0.6 * Math.sin(t * 23 + 2 * k)]; }); g.shape([...R.map(([r, y]) => [c + r - inset * clamp(y / 8), y0 + y - inset * 0.3]), ...R.slice().reverse().map(([r, y]) => [c - r + inset * clamp(y / 8), y0 + y - inset * 0.3]), ...low], { f, s: 'none', sil: false }); };
  g.shape([...out(-1).map(([r, y]) => [c + r, y0 + y]), ...out(-1).reverse().map(([r, y]) => [c - r, y0 + y])], { f: 'crustPale', w: 2.2 });
  band(5, 0.9, 'crustGold', 0.5); band(13.5, 1.3, 'crust', 0.6); band(24, 1.4, 'crustDark', 1); 
  g.blob([[c + 14, y0 + 37], [c + 32, y0 + 34.6], [c + 44, y0 + 28], [c + 47, y0 + 22], [c + 38, y0 + 27], [c + 24, y0 + 33]], { f: '#e8a765', s: 'none', sil: false, o: 0.6 });
  g.line([...out(-1).map(([r, y]) => [c + r, y0 + y]), ...out(-1).reverse().map(([r, y]) => [c - r, y0 + y]), [c + 53, y0]], { w: 2.2 });
  for (const s of seeds) { const [x, y, z] = s.p; if (V.d(x, z) < 0) continue; const q = dome(s.u)[0], h = c + V.h(x, z), sq = Math.sqrt(Math.max(0.12, 1 - (V.h(x, z) / 62.5) ** 2)); g.ellipse(h, y0 + y + 0.3, (1.05 + 0.75 * Math.abs(Math.cos(s.turn))) * s.size * lerp(0.6, 1, sq), (1.05 + 0.75 * Math.abs(Math.sin(s.turn))) * s.size * lerp(1, 0.55, clamp(y / 42)), { f: 'seed', s: '#8a5a24', w: 0.8, sil: q > 0 && y > 38 }, 0); }
}
function bottomBun(g, V) {
  const c = V.h(...D.axis), B = D.bunB, R = B.profile, side = (s) => R.map(([r, y]) => [c + s * r, B.y + y]);
  g.shape([...side(1), ...side(-1).reverse()], { f: 'crust', w: 2 }); g.shape([...side(1).slice(2), ...side(-1).slice(2).reverse()].map(([h, y]) => [h - Math.sign(h - c) * 0.7, y]), { f: 'crustGold', s: 'none', sil: false }); g.shape([...side(1).slice(4), ...side(-1).slice(4).reverse()].map(([h, y]) => [h - Math.sign(h - c) * 0.7, y]), { f: 'crustPale', s: 'none', sil: false });
}
function drips(g, V) {
  const c = V.h(...D.axis), y = D.bunT.y + 0.6; for (const [az, len, w] of D.drips) { const t = az - V.a0; if (t < 4 || t > 176) continue; const h = c + 60 * Math.cos(t * RAD), k = w / 2 * lerp(0.55, 1, Math.sin(t * RAD)); g.blob([[h - k * 2.4, y], [h - k * 0.95, y - len * 0.25], [h - k * 0.8, y - len * 0.65], [h - k, y - len * 0.9], [h, y - len], [h + k, y - len * 0.88], [h + k * 0.8, y - len * 0.6], [h + k, y - len * 0.22], [h + k * 2.6, y]], { f: 'sauce', w: 1.2 }); g.line([[h - k * 0.3, y - len * 0.35], [h - k * 0.35, y - len * 0.8]], { s: '#fff3dc', w: 1.6 }); }
}

function stack(g, V) { // back to front, bottom to top
  bottomBun(g, V); const T = D.tomato, K = D.pickle, O = D.onion;
  belt(g, V, () => 56, () => T.y, () => D.bunT.y + 1, { f: 'char', s: 'none' }); // the dark between the layers
  for (const p of byDepth(V, T.at)) slab(g, V, p, T.r, T.y + 1, T.y + 1 + T.t, { f: 'tomato' }, 'tomatoFlesh');
  lettuce(g, V); patty(g, V, 0); cheese(g, V, 0); patty(g, V, 1); cheese(g, V, 1);
  for (const p of byDepth(V, O.rings)) slab(g, V, p, p[2], O.y, O.y + O.t, { f: 'onionIn', s: 'onion', w: 2 });
  for (const p of byDepth(V, K.at)) slab(g, V, p, K.r, K.y, K.y + K.t, { f: 'pickle' }, 'pickleIn');
  drips(g, V); buns(g, V);
}

const [ax, az] = D.axis, B = D.board;
const sheet = defineSheet({
  id: 'burger', title: '經典漢堡', sub: '雙層牛肉起司堡　·　漢堡 Ø 124 × 高 111 mm　·　連木盤全高 126 mm　·　木盤 Ø 176 mm', unit: 'mm', grid: 20, layout: 'tall',
  bounds: { x: [-93, 93], y: [0, 127], z: [-93, 93] },
  palette: [
    { key: 'crustDark', name: '麵包頂 深焦糖', hex: '#a3541c' }, { key: 'crust', name: '麵包 金褐', hex: '#c9782c' }, { key: 'crustGold', name: '麵包側 淺金', hex: '#e3a653' }, { key: 'crustPale', name: '麵包腰 奶黃', hex: '#f2d49a' },
    { key: 'seed', name: '白芝麻', hex: '#f8ebc8' }, { key: 'patty', name: '牛肉排', hex: '#6a3a1e' }, { key: 'char', name: '焦痕與裂縫', hex: '#33190c' }, { key: 'cheese', name: '切達起司', hex: '#f3a01e' }, { key: 'tomato', name: '番茄皮', hex: '#c42c1c' },
    { key: 'leaf', name: '生菜', hex: '#86b53a' }, { key: 'onion', name: '紫洋蔥', hex: '#8a2e60' }, { key: 'pickle', name: '醃黃瓜', hex: '#6f7f2a' }, { key: 'sauce', name: '蒜味美乃滋', hex: '#f3dfae' }, { key: 'fry', name: '薯條', hex: '#dd9a34' }, { key: 'board', name: '相思木盤', hex: '#93602f' },
  ],
  notes: ['第一眼：圓頂亮面麵包、垂下的起司角、波浪生菜邊', '由下往上：麵包、醬、生菜、番茄、肉、起司、肉、起司、黃瓜、洋蔥、醬、麵包', '每一層都壓著下一層，沒有一層是平的，也沒有正圓', '兩片起司錯開 40°，八個角輪流垂在肉的外側', '芝麻頂密側疏，間距至少 5 mm，方向各自不同', '薯條是配角：矮、靠邊，不搶漢堡'],
  views: {
    front(g) {
      board(g, FRONT); stack(g, FRONT); fries(g, FRONT);
      g.dim([ax - 62, D.bunT.y + 12], [ax + 62, D.bunT.y + 12], '上層麵包 Ø 124', 39).dim([-93, 0], [-93, 126], '126', 14).dim([-B.r, 0], [B.r, 0], '木盤 Ø 176', -12);
      g.note([ax + 45, D.bunT.y + 31], [62, 116], '蛋液亮面').note([ax + 57, D.cheese[1].y - 4], [66, 70], '起司角垂下 15').note([ax + 70, D.lettuce.y - 2], [72, 46], '生菜波浪邊');
    },
    side(g) {
      board(g, SIDE); fries(g, SIDE); stack(g, SIDE);
      const row = (y, h, v, s) => g.note([az + h, y], [84, v], s);
      row(D.bunT.y + 16, 60, 116, '麵包蓋'); row(82, 53, 101, '洋蔥'); row(79, 56, 91, '醃黃瓜'); row(75, 58, 81, '起司'); row(66, 57, 70, '牛肉排'); row(39, 57, 53, '番茄'); row(31, 71, 42, '生菜'); row(24, 60, 26, '麵包底');
      g.dim([az - 80, D.bunB.y], [az - 80, 126], '漢堡 111', 8).dim([-B.r, 0], [B.r, 0], '176', -12);
    },
    top(g) {
      g.circle(0, 0, B.r, { f: 'board', w: 2 }); g.circle(0, 0, B.r - 5, { s: 'boardDark', w: 1.2 });
      for (let i = -8; i <= 8; i++) { const y = i * 10 + 3, w = Math.sqrt(Math.max(0, (B.r - 6) ** 2 - y * y)); if (w > 12) g.curve([[-w, y], [-w * 0.4, y + 1.4 * Math.sin(i * 2)], [w * 0.3, y - 1.6 * Math.cos(i)], [w, y + 0.6]], { s: 'boardDark', w: i % 4 ? 0.7 : 1.4, o: 0.7 }); }
      const Q = D.paper, edge = range(160, (i) => { const a = TAU * i / 160, r = square(a, Q.half, Q.rot, 24) + 0.5 * Math.sin(a * 29) + 0.4 * Math.sin(a * 13), x = Q.at[0] + r * Math.cos(a), z = Q.at[1] + r * Math.sin(a), d = Math.hypot(x, z), k = Math.min(1, (B.r + (d - B.r) * 0.62) / d); return [x * k, -z * k]; });
      g.shape(edge, { f: 'paper', w: 1.6 }); // red check, printed square to the sheet
      for (let q = -6; q <= 6; q++) for (const flip of [0, 1]) { const run = range(80, (i) => [q * Q.check, -Q.half + 1 + i * (2 * Q.half - 2) / 79]).map(([u, v]) => (flip ? [v, u] : [u, v])).map(([u, v]) => [Q.at[0] + u * Math.cos(Q.rot * RAD) - v * Math.sin(Q.rot * RAD), -(Q.at[1] + u * Math.sin(Q.rot * RAD) + v * Math.cos(Q.rot * RAD))]).filter((p) => Math.hypot(...p) < B.r + 1); if (run.length > 2 && Math.abs(q * Q.check) < Q.half - 2) g.line(run, { s: 'check', w: 5, o: 0.42 }); } const r = random(5); for (let i = 0; i < 26; i++) { const a = r() * TAU, q = 52 + 26 * r(), x = q * Math.cos(a), y = q * Math.sin(a), t = r() * TAU, l = 5 + 5 * r(), far = Math.hypot(x + l * Math.cos(t) + 5 * Math.cos(t + 1.2), y + l * Math.sin(t) + 5 * Math.sin(t + 1.2)); if (far > 70) continue; g.line([[x, y], [x + l * Math.cos(t), y + l * Math.sin(t)], [x + l * Math.cos(t) + 5 * Math.cos(t + 1.2), y + l * Math.sin(t) + 5 * Math.sin(t + 1.2)]], { s: 'paperDark', w: 1 }); }
      fries(g, null, true);
      const cx = ax, cy = -az, ring = (f, n = 260) => range(n, (i) => { const a = TAU * i / n, q = f(a); return [cx + q * Math.cos(a), cy - q * Math.sin(a)]; });
      g.shape(ring((a) => frill(a)[0]), { f: 'leaf', w: 1.6 }); for (let i = 0; i < 62; i++) { const a = TAU * i / 62; g.line([[cx + 58 * Math.cos(a), cy - 58 * Math.sin(a)], [cx + (frill(a)[0] - 0.8) * Math.cos(a + 0.03), cy - (frill(a)[0] - 0.8) * Math.sin(a + 0.03)]], { s: i % 2 ? 'leafLight' : 'leafDark', w: i % 4 ? 1 : 1.7 }); }
      for (const k of [0, 1]) g.shape(ring((a) => Math.min(square(a, D.cheese[k].half, D.cheese[k].rot), 64.5)), { f: 'cheese', w: 1.2 });
      for (const [x, z, q] of D.onion.rings.slice(0, 4)) g.circle(cx + x, cy - z, q, { f: 'onionIn', s: 'onion', w: 2.2 });
      g.shape(ring((a) => 62 + 0.5 * Math.sin(3 * a + 1)), { f: 'crustPale', w: 2.2 }); g.shape(ring((a) => 60.4 + 0.6 * Math.sin(7 * a)), { f: 'crustGold', s: 'none', sil: false }); g.shape(ring((a) => 55 + 1.1 * Math.sin(5 * a) + 0.6 * Math.sin(17 * a)), { f: 'crust', s: 'none', sil: false }); g.shape(ring((a) => 42 + 1.6 * Math.sin(4 * a + 2) + 0.8 * Math.sin(19 * a)), { f: 'crustDark', s: 'none', sil: false });
      g.blob([[cx + 10, cy - 30], [cx + 26, cy - 24], [cx + 36, cy - 10], [cx + 30, cy - 9], [cx + 20, cy - 19], [cx + 8, cy - 25]], { f: '#e8a765', s: 'none', sil: false, o: 0.6 });
      for (const s of seeds) { const [x, , z] = s.p, q = Math.sqrt(1 - Math.min(0.85, (Math.hypot(x, z) / 64) ** 2)); g.at(cx + x, cy - z, { rot: -s.a / RAD }, (h) => h.ellipse(0, 0, 1.75 * s.size * lerp(1, q, Math.abs(Math.cos(s.turn))), 1.15 * s.size, { f: 'seed', s: '#8a5a24', w: 0.8, sil: false }, s.turn / RAD)); }
      g.dim([cx - 71, cy], [cx + 71, cy], '生菜 Ø 142', -112).note([72, -20], [86, -62], '薯條 8 × 8 × 60').note([56, -76], [72, -88], '紙角垂出盤緣');
    },
  },
});
// shades that support the palette but need no swatch
Object.assign(sheet.colors, { pattyLight: '#96592f', cheeseLight: '#fbc04a', tomatoFlesh: '#e2604a', leafDark: '#4f7f22', leafLight: '#bcd96c', onionIn: '#f0dbe6', pickleIn: '#aab356', fryLight: '#f1c264', boardDark: '#5e3a1b', check: '#c4503a', paper: '#efe5cf', paperDark: '#c9b992' });
export default sheet;
