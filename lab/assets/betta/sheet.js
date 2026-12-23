// 鬥魚 — three-view sheet. Holds every number (D) and the few curves both the drawing and the model are made from.
// Fish space: x = to the fish's left, y = up from the body axis, s = distance back from the lips. place() puts it in the scene.
import { defineSheet } from '../../kit/sheet.js';
import { table, noise, lerp, clamp, smooth, range, TAU, RAD } from '../../kit/geo.js';

export const D = {
  stone: { a: 31, b: 21, h: 6.5, z: 5 },                     // oval slab: half length, half width, height, centre
  pose: { y: 60, z: 27.5, pitch: 9, pivot: 17 },           // the rod holds the body at s = pivot; nose up 9 degrees
  bend: [[-3, 3.4], [8, 1.1], [17, 0], [28, -1], [38, -0.8], [48, 1], [62, 4.6], [80, 9], [98, 12.5]], // body line from above: [s, x]
  // rings of the body: [q, upper outline s, y, lower outline s, y, half width, how far the sides lag behind]. The mouth is a tilted ring, so it looks up.
  body: [
    [-2.6, 3.2, 1.1, 2.9, 0.9, 0.5, 0.6], [-1.2, 1.7, 1.35, 1.35, 1.0, 1.0, 0.9], [-0.5, 0.8, 1.5, 0.42, 1.1, 1.22, 1.1],
    [0, 0.62, 1.88, 0.05, 0.7, 1.45, 1.2], [0.6, 0.92, 2.25, 0.3, 0.2, 1.68, 1.1], [1.2, 1.55, 2.42, 0.95, -0.4, 1.76, 0.8], [2, 2.45, 2.9, 1.8, -1.35, 2.12, 0.4],
    [3.4, 3.8, 3.4, 3.2, -2.45, 2.65, 0.1], [5.6, 5.8, 4.05, 5.5, -3.7, 3.2, 0], [8.6, 8.6, 4.8, 8.6, -4.95, 3.7, 0], [12, 12, 5.5, 12, -5.85, 4.0, 0], [17, 17, 6.05, 17, -6.45, 4.05, 0],
    [24, 24, 6.15, 24, -6.5, 3.75, 0], [31, 31, 5.5, 31, -5.7, 3.1, 0], [38, 38, 4.5, 38, -4.6, 2.3, 0], [44, 44, 3.8, 44, -3.8, 1.6, 0], [48, 48, 3.6, 48, -3.6, 1.1, 0], [51, 51, 3.3, 51, -3.3, 0.75, 0], [53.4, 53.4, 2.5, 53.4, -2.5, 0.5, 0], [55, 55, 1.5, 55, -1.5, 0.36, 0], [55.8, 55.8, 0.4, 55.8, -0.4, 0.22, 0],
  ],
  eye: { s: 6.0, y: 1.25, r: 1.8 },
  gill: { q0: 8.3, q1: 14.6, a0: -66, a1: 46, flare: 27 },   // gill cover: hinge, rear edge, from belly to back (degrees), how far it stands open
  scales: { from: 10.2, to: 54.6, around: 22, pitch: 0.8 },   // rows round the body; pitch = step along the body / scale height
  // fins. root: [v, s, y]; ray: [v, direction (0 back, 90 up), length]; lean: [v, sideways drift of the edge]
  // fold: waves across the fin, depth at the edge, how far folds tuck under each other, growth power, seed
  fins: {
    tail: { zh: '尾鰭', rays: 15, splits: [0.24, 0.5, 0.76], hinge: 0, fan: 0.45, curl: [[0, -22], [0.2, -6], [0.5, 0], [0.8, 8], [1, 24]], root: [[0, 46, 3.2], [0.25, 47.4, 2.1], [0.5, 47.9, 0], [0.75, 47.4, -2.1], [1, 46, -3.2]],
      ray: [[0, 104, 25], [0.05, 95, 34.5], [0.13, 79, 40.5], [0.3, 44, 43.5], [0.5, 0, 45], [0.7, -44, 44], [0.87, -79, 41.5], [0.95, -95, 35.5], [1, -104, 26]], lean: [[0, -7], [0.3, -4], [0.5, 0], [0.75, 4], [1, 7]], fold: { n: 5.4, a: 6.3, tuck: 0.68, grow: 1.7, seed: 11 } },
    dorsal: { zh: '背鰭', rays: 11, splits: [0.34, 0.68], hinge: 27, fan: 0.12, curl: [[0, -16], [1, -12]], root: [[0, 21.5, 5.4], [0.5, 31, 4.9], [1, 40.5, 3.5]],
      ray: [[0, 92, 11], [0.12, 86, 19], [0.35, 72, 29], [0.65, 55, 36], [0.86, 40, 36.5], [0.95, 32, 34.5], [1, 27, 31.5]], lean: [[0, -1], [0.5, 1.5], [1, 5]], fold: { n: 2.8, a: 5, tuck: 0.55, grow: 1.8, seed: 23 } },
    anal: { zh: '臀鰭', rays: 17, splits: [0.34, 0.68], hinge: -37, fan: 0.1, curl: [[0, 14], [1, 14]], root: [[0, 15.5, -5.7], [0.4, 27, -5.6], [0.75, 37.5, -4.1], [1, 45.5, -3.2]],
      ray: [[0, -97, 10], [0.1, -91, 18], [0.35, -77, 29], [0.65, -60, 37], [0.86, -47, 40.5], [0.95, -41, 38], [1, -37, 33.5]], lean: [[0, 1], [0.5, -1.5], [1, -5]], fold: { n: 4.1, a: 5.2, tuck: 0.58, grow: 1.7, seed: 37 } },
    // paired fins lie in their own plane: at = [x, y, s] of the root, back / up = the plane's two directions in fish space
    pelvic: { zh: '腹鰭', pair: true, rays: 4, splits: [0.45], hinge: -80, fan: 0.1, curl: [[0, 26], [1, 20]], at: [1.3, -5.3, 12.4], back: [0.3, 0, 0.95], up: [-0.22, 0.97, 0.07], root: [[0, 0, 0], [1, 2.2, 0]],
      ray: [[0, -88, 30.5], [0.35, -86, 30], [0.7, -83.5, 27.5], [1, -81, 23]], lean: [[0, 1.2], [1, -1.2]], fold: { n: 1.1, a: 1.3, tuck: 0.2, grow: 1.2, seed: 5 } },
    pectoral: { zh: '胸鰭', pair: true, rays: 9, splits: [0.5], hinge: 0, fan: 0.3, curl: [[0, 6], [1, -6]], at: [3.9, -1.1, 15.4], back: [0.66, -0.05, 0.75], up: [0.1, 0.98, -0.12], root: [[0, 0, 1.5], [1, 0.3, -1.5]],
      ray: [[0, 36, 8.5], [0.35, 8, 11.5], [0.7, -26, 11.5], [1, -58, 8]], lean: [[0, 0.8], [0.5, -0.4], [1, 0.8]], fold: { n: 1.6, a: 0.8, tuck: 0.2, grow: 1.6, seed: 51 } },
  },
  rod: { r: 0.8, foot: [-6.5, 6.5, 23], hold: 17.6 },          // clear rod: stands on the stone, meets the belly on the fish's right
  // leaves: [foot x, foot z, heading (0 = +z, 90 = +x), stem height, length, width, tilt up at the base]
  leaves: [[4, 30, 28, 9, 19, 9.5, 30], [1, 31, -48, 11, 17, 8.4, 20], [7, 24, 78, 5, 17, 9, 24], [-1, 28, 200, 6, 13, 6.6, 34], [6, 28, -4, 13, 13.5, 6.4, 40]],
};

// ---------------------------------------------------------------- shape functions (the model imports these)
const bendX = table(D.bend), ringAt = table(D.body);
/** Fish space [x, y, s] -> scene [x, y, z]: bent along the body line, nosed up, lifted onto the rod. */
export function place([x, y, s]) {
  const P = D.pose, k = (bendX(s + 0.5) - bendX(s - 0.5)), c = 1 / Math.hypot(1, k), z0 = P.pivot - s + x * k * c, X = bendX(s) + x * c, a = P.pitch * RAD;
  return [X, P.y + y * Math.cos(a) + z0 * Math.sin(a), P.z + z0 * Math.cos(a) - y * Math.sin(a)];
}
/** Skin of the body: q runs from inside the mouth to the tail root, a is the angle round it (0 = the fish's left, 90 = back). */
export function skin(q, a) {
  const [st, yt, sb, yb, w, lag] = ringAt(q), c = Math.cos(a), k = Math.sin(a), n = 1 - 0.1 * smooth(16, 44, q) * k * k; // the rear half is keeled
  return [w * c * n, lerp(yb, yt, (k + 1) / 2) - 0.3 * lag * c * c, lerp(sb, st, (k + 1) / 2) + lag * c * c];
}
/** Angle round the body at a share of its girth, 0..1: keeps scales the same size on flank and back. */
export function girth(q, share) {
  const [, yt, , yb, w] = ringAt(q), h = (yt - yb) / 2, N = 90; let L = [0];
  for (let i = 1; i <= N; i++) { const a = (i - 0.5) / N * Math.PI / 2; L.push(L[i - 1] + Math.hypot(w * Math.sin(a), h * Math.cos(a))); }
  const t = ((share % 1) + 1) % 1 * 4, k = Math.floor(t), f = k % 2 ? 1 - (t - k) : t - k, d = f * L[N]; let i = 1; while (i < N && L[i] < d) i++;
  const a = (i - 1 + (d - L[i - 1]) / (L[i] - L[i - 1])) / N * Math.PI / 2; return k % 2 ? (k + 1) * Math.PI / 2 - a : k * Math.PI / 2 + a;
}
/** Where the scales sit: [q, share of girth, length, height], small at both ends because the girth is. */
export const lattice = (() => {
  const S = D.scales, out = []; let q = S.from, col = 0;
  while (q < S.to) { const [, yt, , yb, w] = ringAt(q), h = (yt - yb) / 2, round = Math.PI * (3 * (w + h) - Math.sqrt((3 * w + h) * (w + 3 * h))), high = round / S.around; for (let i = 0; i < S.around; i++) out.push([q, (i + (col % 2) / 2) / S.around, high * S.pitch, high]); q += high * S.pitch; col++; }
  return out;
})();

/** The rays of a fin as a tree: each twig = { from, to, v(u), level }. A ray forks at every split and its twigs spread evenly. */
export function rays(f) {
  const jit = noise(f.fold.seed + 3), out = [], S = f.splits, spread = (u, a, b) => { const t = clamp((u - a) / (b - a)); return 1 - (1 - t) ** 2; };
  for (let i = 0; i < f.rays; i++) {
    const c = (i + 0.5) / f.rays, at = S.map((s, k) => s + 0.07 * jit(i * 3.7, k * 5.1)), grow = (level, v, from, id) => {
      const to = level < S.length ? at[level] : 1; out.push({ from, to, v, level, ray: i, id }); if (level === S.length) return;
      const end = level + 1 < S.length ? at[level + 1] + 0.1 : 1; for (const k of [-1, 1]) grow(level + 1, (u) => v(u) + k * spread(u, to, end) / f.rays / 2 ** (level + 2), to, id + (k > 0 ? 1 : 0));
    };
    grow(0, () => c, 0, '');
  }
  return out;
}
const wave = noise(8), cache = new Map();
const tables = (f) => { if (!cache.has(f)) cache.set(f, { root: table(f.root), ray: table(f.ray), lean: table(f.lean), curl: table(f.curl), n: f.rays * 2 ** f.splits.length }); return cache.get(f); };
/** A fin without its folds: u from root to edge, v across it. out: sideways push, side = -1: right-hand fin of a pair, open < 1: fan partly closed. */
export function finFlat(f, u, v, out = 0, side = 1, open = 1) {
  const T = tables(f), [s0, y0] = T.root(v), [d0, len] = T.ray(v), dir = f.hinge + (d0 - f.hinge) * open, N = 12; let s = s0, y = y0;
  for (let i = 0; i < N; i++) { const w = (i + 0.5) / N * u, a = (dir * (1 - f.fan * (1 - w) ** 2) + T.curl(v) * (w - 0.4)) * RAD; s += Math.cos(a) * len * u / N; y += Math.sin(a) * len * u / N; }
  const x = T.lean(v) * u ** 1.6 + out; if (!f.pair) return place([x, y, s]);
  const B = f.back, U = f.up, W = [B[1] * U[2] - B[2] * U[1], B[2] * U[0] - B[0] * U[2], B[0] * U[1] - B[1] * U[0]], p = [0, 1, 2].map((k) => f.at[k] + s * B[k] + y * U[k] - x * W[k]); return place([p[0] * side, p[1], p[2]]);
}
/** The real, folded fin. Folds are a curtain: sideways sine plus a tuck along the edge, both growing outward; the edge is notched between ray tips. */
export function fin(f, u, v, side = 1) {
  const F = f.fold, T = tables(f), sd = F.seed + (side < 0 ? 40 : 0), ph = TAU * (F.n * v + 0.55 * wave(v * F.n * 0.55, sd) + 0.16 * u), g = u ** F.grow, big = F.a * (0.8 + 0.85 * wave(v * F.n * 0.8, sd + 9)) * g;
  const small = 0.2 * F.a * u ** 4 * Math.sin(TAU * (F.n * 3.1 * v + wave(v * 7, sd + 5))), t = v * T.n, tip = Math.abs(t - Math.floor(t) - 0.5) * 2, whole = v * f.rays, gap = Math.abs(whole - Math.floor(whole) - 0.5) * 2;
  const v2 = clamp(v - F.tuck * smooth(0, 0.1, v) * smooth(1, 0.9, v) * u * u * Math.sin(2 * ph) / (TAU * F.n) * (0.75 + 0.6 * wave(v * 5, sd + 2))), reach = 1 - 0.016 * tip ** 3 - 0.02 * gap ** 6 * (1 + wave(v * f.rays, sd + 3)) + 0.05 * wave(v * F.n * 1.7, sd + 7) + 0.03 * wave(v * f.rays * 0.9, sd + 1);
  return finFlat(f, u * lerp(1, reach, u ** 3), v2, big * Math.sin(ph) + small, side);
}
/** Gill cover, standing open about its front edge. u: hinge to rear, v: belly to back. grow > 1 reaches past the plate (the red membrane under it). */
export function gill(u, v, side = 1, grow = 1, height = 0.3) {
  const G = D.gill, off = lerp(-0.2, height, smooth(0, 0.35, u)), m = 2 * v - 1, q = G.q0 + (G.q1 - G.q0) * grow * u * (1 - 0.5 * Math.abs(m) ** 2.3), a = lerp(G.a0, G.a1, v) * RAD, [x, y, s] = skin(q, a), open = Math.tan(G.flare * RAD) * (q - G.q0) * (1 - 0.35 * m * m);
  return place([side * (x + (off + open) * Math.max(0.35, Math.cos(a))), y + off * Math.sin(a), s]);
}
/** Leaf surface: u from stem to tip, v across. */
export function leaf([x, z, head, stem, len, wid, tilt], u, v) {
  const b = Math.sin(Math.PI * clamp(0.04 + 0.96 * u) ** 0.78) ** 0.72 * wid / 2, m = 2 * v - 1, r = len * u, h = head * RAD, up = tilt * RAD, y = D.stone.h + stem + r * Math.sin(up) - len * 0.42 * u * u + b * 0.42 * m * m - 0.25 * Math.sin(u * 17 + m * 2) * m * m, out = 2.4 + r * Math.cos(up) * (1 - 0.16 * u);
  return [x + Math.sin(h) * out + Math.cos(h) * b * m, y, z + Math.cos(h) * out - Math.sin(h) * b * m];
}
export const stem = ([x, z, head, h]) => { const a = head * RAD; return [[x, D.stone.h - 0.4, z], [x + Math.sin(a) * 0.3, D.stone.h + h * 0.55, z + Math.cos(a) * 0.3], [x + Math.sin(a) * 2.5, D.stone.h + h + 0.1, z + Math.cos(a) * 2.5]]; };
/** Centre line of the rod, foot to belly. */
export const rodLine = (() => { const [x, y, z] = D.rod.foot, e = place([-2.5, -4.9, D.rod.hold]); return [[x, y - 1, z], [x - 0.6, y + 12, z + 0.8], [lerp(x, e[0], 0.45), lerp(y, e[1], 0.66), lerp(z, e[2], 0.7)], e]; })();
export const stoneRim = (k = 1, N = 72) => { const n = noise(4), S = D.stone; return range(N, (i) => { const a = TAU * i / N, r = k * (1 + 0.035 * n(Math.cos(a) * 1.3, Math.sin(a) * 1.3)); return [Math.cos(a) * S.b * r, S.z + Math.sin(a) * S.a * r]; }); };

// ---------------------------------------------------------------- drawing
const C = { teal: '#1fb4c4', cobalt: '#2456c9', navy: '#182046', violet: '#4a2391', crimson: '#c51846', rose: '#f58ba0', gold: '#e2b445', stone: '#2b2f36', leaf: '#3f7d4b', glass: '#bfdfe6' };
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], clamp(t))), css = (c, k = 1) => '#' + c.map((v) => Math.round(clamp(v * k, 0, 255)).toString(16).padStart(2, '0')).join('');
const [VIOLET, CRIMSON, ROSE, TEAL, COBALT, NAVY] = ['violet', 'crimson', 'rose', 'teal', 'cobalt', 'navy'].map((k) => hex(C[k]));
const finColour = (u) => (u < 0.5 ? mix(VIOLET, CRIMSON, u / 0.5) : mix(CRIMSON, ROSE, ((u - 0.5) / 0.5) ** 2.2));
const FLAT = { side: ([, y, z]) => [z, y], front: ([x, y]) => [x, y], top: ([x, , z]) => [z, x] }, NEAR = { side: (p) => -p[0], front: (p) => p[2], top: (p) => p[1] };

function drawFin(g, view, f, { strips = f.rays * 3, bands = 8, sides = [1], pale = 0 } = {}) {
  const P = FLAT[view], near = NEAR[view];
  for (const sd of sides) {
    const at = range(bands + 1, (j) => range(strips + 1, (i) => fin(f, j / bands, i / strips, sd))), cells = [];
    for (let i = 0; i < strips; i++) g.shape([...at.map((r) => P(r[i])), ...at.map((r) => P(r[i + 1])).reverse()], { f: css(finColour(0.6)), s: 'none' }); // the silhouette
    for (let j = 0; j < bands; j++) for (let i = 0; i < strips; i++) { const q = [at[j][i], at[j + 1][i], at[j + 1][i + 1], at[j][i + 1]], tilt = (at[j + 1][i + 1][0] - at[j + 1][i][0]) / (Math.hypot(...at[j + 1][i + 1].map((v, k) => v - at[j + 1][i][k])) || 1); cells.push([near(q[0]) + near(q[2]), q, css(mix(finColour((j + 0.5) / bands), [255, 236, 240], pale), 1 - 0.36 * tilt)]); }
    for (const [, q, c] of cells.sort((a, b) => a[0] - b[0])) g.shape(q.map(P), { f: c, s: c, w: 0.8, sil: false });
    for (const t of rays(f)) { const n = view === 'side' ? 5 : 4; g.line(range(n, (i) => { const u = lerp(t.from, t.to, i / (n - 1)); return P(fin(f, u, t.v(u), sd)); }), { s: css(mix(COBALT, hex('#5e0a26'), t.level / 2)), w: 1.3 - t.level * 0.33, o: 0.75, sil: false }); }
    g.line(range(strips * 2 + 1, (i) => P(fin(f, 1, i / strips / 2, sd))), { s: '#6d0f2c', w: 1.1, sil: false });
  }
}
function outline(view, qs) { // silhouette of the lofted body: extreme points of every ring
  const P = FLAT[view], hi = [], lo = []; for (const q of qs) { const r = range(48, (i) => P(place(skin(q, TAU * i / 48)))); if (view === 'front') hi.push(...r); else { hi.push(r.reduce((a, b) => (b[1] > a[1] ? b : a))); lo.push(r.reduce((a, b) => (b[1] < a[1] ? b : a))); } }
  return [...hi, ...lo.reverse()];
}
function drawBody(g, view) {
  const P = FLAT[view], qs = [...range(12, (i) => i * 0.8), ...range(24, (i) => 9.6 + i * 2), 55.2, 55.8], see = { side: Math.PI, front: null, top: Math.PI / 2 }[view];
  if (view === 'front') { for (const q of [44, 36, 28, 20, 14, 10, 7, 4.5, 2.5, 1]) g.shape(range(48, (i) => P(place(skin(q, TAU * i / 48)))), { f: css(mix(COBALT, NAVY, 1 - q / 40)), w: 0.8 }); }
  else {
    g.shape(outline(view, qs), { f: 'cobalt', w: 1.8 });
    g.shape([...range(9, (i) => P(place(skin(i * 1.15, see + 1.45)))), ...range(9, (i) => P(place(skin(9.2 - i * 1.15, see - 1.45))))], { f: 'navy', s: 'none', sil: false });
    for (const [q, share, len] of lattice) { // every scale, drawn as the curve of its free edge
      const a = girth(q, share); if (Math.cos(a - see) < 0.12 || (view === 'side' && q < 13)) continue; const w = 0.5 / D.scales.around, e = (k, d) => P(place(skin(Math.min(55.7, q + len * d), girth(q, share + w * k))));
      g.path([['M', ...e(-1, 0.25)], ['C', ...e(-0.9, 1.15), ...e(0.9, 1.15), ...e(1, 0.25)], ['Z']], { f: css(mix(TEAL, VIOLET, smooth(26, 52, q) * 0.75), 0.8 + 0.3 * Math.cos(a - see - 0.5)), s: 'navy', w: 0.7, sil: false });
    }
  }
}
function drawHead(g, view) {
  const P = FLAT[view], E = D.eye, sides = view === 'side' ? [-1] : [1, -1];
  for (const sd of sides) {
    const plate = (grow, off, n = 14) => [...range(n + 1, (i) => P(gill(i / n, 0, sd, grow, off))), ...range(n + 1, (i) => P(gill(1, i / n, sd, grow, off))), ...range(n + 1, (i) => P(gill(1 - i / n, 1, sd, grow, off)))];
    g.shape(plate(1.24, 0.1), { f: '#7d1231', w: 1 }); g.shape(plate(1, 0.3), { f: 'teal', s: 'navy', w: 1.3 });
    if (view === 'side') for (const u of [0.45, 0.72]) g.curve(range(9, (i) => P(gill(u, 0.1 + 0.8 * i / 8, sd))), { s: 'navy', w: 0.9 });
    const c = P(place([sd * 3.05, E.y, E.s])), k = view === 'side' ? 1 : 0.42, [rh, rv] = view === 'front' ? [E.r * k, E.r] : view === 'top' ? [E.r, E.r * k] : [E.r, E.r];
    g.ellipse(...c, rh * 1.18, rv * 1.18, { f: 'navy', w: 1 }).ellipse(...c, rh, rv, { f: 'gold', w: 1 }).ellipse(...c, rh * 0.56, rv * 0.56, { f: '#0b0d12', s: 'none' }); if (view === 'side') g.circle(c[0] + 0.5, c[1] + 0.6, 0.3, { f: '#ffffff', s: 'none' });
  }
  const lip = (q) => range(view === 'side' ? 13 : 25, (i) => P(place(skin(q, view === 'side' ? Math.PI / 2 + Math.PI * i / 12 : TAU * i / 24))));
  if (view === 'side') { g.curve(lip(1.2), { s: '#0d1330', w: 1.2 }); const m = P(place(skin(1.1, Math.PI + 0.1))), t = P(place(skin(-0.2, Math.PI / 2 + 0.9))); g.curve([t, [(t[0] + m[0]) / 2 - 0.3, (t[1] + m[1]) / 2], m], { s: '#05070f', w: 2 }); }
  if (view === 'front') g.shape(lip(0.3), { f: 'cobalt', s: 'navy', w: 1.2 }).shape(lip(-0.5), { f: '#3b0a1c', w: 1 });
}
function drawStand(g, view) {
  const P = FLAT[view], S = D.stone, foot = stoneRim(), h = foot.map(([x, z]) => (view === 'front' ? x : z)), [a, b] = [Math.min(...h), Math.max(...h)];
  if (view === 'top') g.blob(foot.map(([x, z]) => [z, x]), { f: 'stone', w: 1.8 }).blob(stoneRim(0.93).map(([x, z]) => [z, x]), { s: '#565e69', w: 1, sil: false });
  else { // sawn and polished on top, split by hand round the side
    g.shape([[a + 1.6, 0], [b - 1.6, 0], [b - 0.4, 1.2], [b, S.h - 1.6], [b - 0.9, S.h], [a + 0.9, S.h], [a, S.h - 1.6], [a + 0.4, 1.2]], { f: 'stone', w: 1.8 }).line([[a + 0.1, S.h - 1.5], [b - 0.1, S.h - 1.5]], { s: '#7b8591', w: 1 });
    const n = noise(12); for (let i = 1; i < 15; i++) { const h = lerp(a, b, i / 15) + n(i * 0.7) * 2; g.line([[h, S.h - 1.6], [h + n(i * 0.73, 3.4) * 2.4, S.h * 0.42], [h + n(i * 0.73, 7.6) * 4, 0.6]], { s: '#454c56', w: 0.9 }); }
  }
}
function drawLeaves(g, view) {
  const P = FLAT[view], near = NEAR[view];
  for (const L of [...D.leaves].sort((p, q) => near(leaf(p, 0.5, 0.5)) - near(leaf(q, 0.5, 0.5)))) {
    g.curve(stem(L).map(P), { s: '#2f5f39', t: 1.1 }); const ring = [...range(17, (i) => P(leaf(L, i / 16, 0))), ...range(17, (i) => P(leaf(L, 1 - i / 16, 1)))], mid = range(17, (i) => P(leaf(L, i / 16, 0.5)));
    g.shape([...ring.slice(0, 17), ...mid.slice().reverse()], { f: '#4d9058', w: 1 }).shape([...mid, ...ring.slice(17)], { f: 'leaf', w: 1 }); g.curve(mid, { s: '#a9cf9a', w: 1.1 });
    for (const u of [0.2, 0.36, 0.52, 0.68]) for (const k of [0.06, 0.94]) g.curve([P(leaf(L, u, 0.5)), P(leaf(L, u + 0.1, (0.5 + k) / 2)), P(leaf(L, u + 0.16, k))], { s: '#a9cf9a', w: 0.6 });
  }
}
const drawRod = (g, view) => g.curve(rodLine.map(FLAT[view]), { s: 'glass', t: D.rod.r * 2, o: 0.9 }).circle(...FLAT[view]([D.rod.foot[0], D.stone.h + 0.6, D.rod.foot[2]]), 1.7, { f: 'gold', w: 1 });

const F = D.fins, both = { sides: [1, -1] };
export default defineSheet({
  id: 'betta', title: '半月鬥魚', sub: '暹羅鬥魚展鰭雕像　·　體長 48 mm　·　連鰭全長 93 mm　·　含石座高 95 mm', unit: 'mm', grid: 10, layout: 'long', topAlong: 'z',
  bounds: { x: [-21.5, 21.5], y: [0, 95], z: [-48, 45] },
  palette: [
    { key: 'teal', name: '鱗片 電光藍綠', hex: C.teal }, { key: 'cobalt', name: '鱗片暗面 鈷藍', hex: C.cobalt }, { key: 'navy', name: '頭部 深靛', hex: C.navy }, { key: 'violet', name: '鰭根 藍紫', hex: C.violet }, { key: 'crimson', name: '鰭身 緋紅', hex: C.crimson },
    { key: 'rose', name: '鰭緣 透光粉', hex: C.rose }, { key: 'gold', name: '虹膜與銅座', hex: C.gold }, { key: 'stone', name: '底座 黑石', hex: C.stone }, { key: 'leaf', name: '水榕葉', hex: C.leaf }, { key: 'glass', name: '透明支桿', hex: C.glass },
  ],
  notes: ['尾鰭展開超過 180°，十五條主鰭條各分三次叉', '鰭的皺褶從根部的零長到邊緣最深，邊緣互相疊住', '背鰭、臀鰭沿著身體一整段長出來，不是從一點長出來', '身體只佔畫面三分之一，細長、嘴朝上，鰓蓋張開示威', '鱗片繞身 22 列，頭尾小、中段大，後緣微微翹起'],
  views: {
    side(g) {
      drawStand(g, 'side'); drawLeaves(g, 'side'); drawFin(g, 'side', F.pelvic, { sides: [1] }); drawFin(g, 'side', F.dorsal); drawFin(g, 'side', F.anal); drawFin(g, 'side', F.tail);
      drawBody(g, 'side'); drawHead(g, 'side'); drawRod(g, 'side'); drawFin(g, 'side', F.pelvic, { sides: [-1] }); drawFin(g, 'side', F.pectoral, { sides: [-1], pale: 0.55, bands: 4 });
      g.dim([-48, 0], [45, 0], '連鰭 93', -5).dim([45, 0], [45, 95], '高 95', -8).dim(FLAT.side(place([0, 7, 47])), FLAT.side(place([0, 7, 0])), '體長 48', 26);
      g.note(FLAT.side(place([0, 0.8, 0.4])), [33, 82], '上翹的嘴').note(FLAT.side(gill(0.8, 0.8, -1)), [30, 90], '鰓蓋張開 27°').note(FLAT.side(fin(F.pelvic, 0.8, 0.3, -1)), [36, 40], '腹鰭 30');
    },
    front(g) {
      drawStand(g, 'front'); drawFin(g, 'front', F.tail, { bands: 4 }); drawFin(g, 'front', F.anal, { bands: 4 }); drawFin(g, 'front', F.dorsal, { bands: 4 }); drawRod(g, 'front'); drawFin(g, 'front', F.pectoral, { ...both, pale: 0.55, bands: 4 }); drawBody(g, 'front'); drawFin(g, 'front', F.pelvic, both); drawHead(g, 'front'); drawLeaves(g, 'front');
      g.dim([-D.stone.b, 0], [D.stone.b, 0], '42', -5).note(FLAT.front(fin(F.tail, 0.96, 0.03)), [14, 97], '上下葉往兩側飄').note(FLAT.front(fin(F.pectoral, 0.9, 0.5, 1)), [19, 74], '胸鰭');
    },
    top(g) {
      drawStand(g, 'top'); drawLeaves(g, 'top'); drawFin(g, 'top', F.anal, { bands: 4 }); drawFin(g, 'top', F.pelvic, both); drawFin(g, 'top', F.tail, { bands: 4 }); drawFin(g, 'top', F.pectoral, { ...both, pale: 0.55, bands: 4 }); drawBody(g, 'top'); drawHead(g, 'top'); drawFin(g, 'top', F.dorsal, { bands: 4 });
      g.dim([D.stone.z - D.stone.a, -D.stone.b], [D.stone.z + D.stone.a, -D.stone.b], '62', -5).note(FLAT.top(place([0, 5, 30])), [-14, 19], '身體是一條 S 線');
    },
  },
});
