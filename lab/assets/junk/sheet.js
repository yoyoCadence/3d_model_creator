// 戎克船 — three-view sheet. The hull is a real table of offsets (型線表): model.js lofts its planks through the same stations.
import { defineSheet } from '../../kit/sheet.js';
import { spline, table, lerp, clamp, range, smooth, superellipse } from '../../kit/geo.js';

export const D = {
  wl: 3.0,                                            // waterline: draft 2.1 m above the keel at y = 0.88
  base: { h: 0.62, a: 14.6, b: 6.6 },                 // wooden stand, half length and half width
  sea: { a: 14.25, b: 6.25, e: 2.5, swell: 0.2 },     // resin block standing on it
  // Table of offsets. Seven long lines run from stern to bow; each station gives half-breadth and height on every line.
  // z is measured at the waterline; rake leans the station (z grows by rake per metre of height): both ends of the ship lean outward.
  lines: ['龍骨', '底板', '舭部', '白漆線', '大㯊', '甲板線', '舷牆頂'],
  stations: [ //  z     rake     half-breadths                                 heights
    [-10.2, -0.387, [0.16, 0.75, 1.30, 1.75, 2.10, 2.28, 2.20], [2.35, 2.95, 3.60, 4.35, 5.20, 6.10, 8.20]],
    [-8.7, -0.28, [0.18, 1.05, 1.95, 2.40, 2.62, 2.70, 2.50], [1.60, 2.30, 3.10, 4.00, 4.80, 5.60, 7.40]],
    [-6.7, -0.12, [0.18, 1.35, 2.50, 2.88, 3.00, 3.02, 2.82], [1.05, 1.65, 2.60, 3.70, 4.35, 4.95, 6.30]],
    [-4.3, 0, [0.18, 1.60, 2.80, 3.10, 3.20, 3.18, 3.00], [0.90, 1.42, 2.40, 3.52, 4.05, 4.45, 5.45]],
    [-1.8, 0, [0.18, 1.70, 2.88, 3.17, 3.25, 3.24, 3.08], [0.88, 1.36, 2.32, 3.46, 3.92, 4.20, 5.02]],
    [0.8, 0, [0.18, 1.70, 2.86, 3.16, 3.25, 3.24, 3.10], [0.88, 1.36, 2.30, 3.45, 3.90, 4.15, 4.92]],
    [3.4, 0, [0.18, 1.55, 2.70, 3.06, 3.18, 3.20, 3.10], [0.90, 1.42, 2.36, 3.50, 3.98, 4.28, 5.08]],
    [5.7, 0.08, [0.18, 1.25, 2.30, 2.76, 2.95, 3.02, 3.02], [1.05, 1.68, 2.60, 3.66, 4.20, 4.62, 5.50]],
    [7.6, 0.25, [0.18, 0.85, 1.65, 2.20, 2.48, 2.64, 2.78], [1.55, 2.25, 3.10, 3.98, 4.60, 5.15, 6.20]],
    [8.85, 0.42, [0.20, 0.55, 1.02, 1.50, 1.85, 2.10, 2.42], [2.35, 3.00, 3.75, 4.45, 5.10, 5.75, 6.95]],
    [9.6, 0.545, [0.30, 0.42, 0.60, 0.84, 1.14, 1.46, 1.98], [3.10, 3.65, 4.25, 4.85, 5.55, 6.30, 7.60]],
  ],
  bowBoard: 0.978, eye: { s: 0.893, w: 5.0, rs: 0.031, rw: 0.4 },            // positions on the hull: s = stern to bow 0..1, w = line number 0..6
  bulkheads: [0.115, 0.205, 0.3, 0.395, 0.49, 0.59, 0.69, 0.785, 0.87],      // watertight compartments (隔艙)
  beam: { y: 7.3, z: 11.75, half: 2.45 },                                    // anchor beam across the bow
  decks: { main: [-3.4, 6.7], fore: [6.7, 11.1], poop: [-11.7, -7.0], foreLift: 0.36, poopY: [6.05, 6.95] },
  hatches: [{ z: 3.9, l: 2.0, w: 2.3 }, { z: -1.35, l: 2.3, w: 2.5 }],
  cabin: { z0: -7.0, z1: -3.5, w: 3.9, floor: 4.3, eave: 6.72, ridge: 7.45, over: 0.5 },
  rudder: { z: -11.22, r: 0.17, top: 8.3, blade: [[-11.0, 1.35], [-11.0, 4.2], [-11.5, 4.62], [-12.75, 4.35], [-13.05, 2.6], [-12.9, 1.12], [-12.2, 0.92], [-11.3, 1.0]] },
  crest: { y0: 8.12, y1: 9.0 },                                              // carved board on top of the stern
  boomkin: { from: [0.15, 7.75, -11.4], to: [0.15, 8.75, -14.0] },
  windlass: { z: 8.55, half: 1.5, r: 0.17 }, anchor: { tail: [-2.62, 7.12, 8.7], crown: [-2.3, 8.42, 12.35], fluke: 1.25, stock: 0.85 },
  lanterns: [[-1.95, 9.05, -12.3], [1.95, 9.05, -12.3]],
  // Sails: battens as [luff z, y, leech z, y], drawn flat along the ship, then swung round the mast by `angle` towards port (+x).
  masts: {
    main: { x: 0, foot: [4.1, 0.95], top: [24.9, 0.6], r: [0.33, 0.15] },
    fore: { x: 0, foot: [5.3, 7.7], top: [17.9, 9.35], r: [0.23, 0.11] },
    mizzen: { x: -1.15, foot: [6.6, -9.35], top: [16.3, -9.7], r: [0.16, 0.08] },
  },
  sails: {
    main: { angle: 24, off: 0.46, camber: 0.62, belly: 0.34, scallop: 0.42, sheet: [2.2, 8.0, -11.25], groups: [[0, 1, 2], [3, 4, 5], [6, 7, 8]],
      battens: [[3.30, 6.70, -6.60, 7.35], [3.35, 8.05, -7.45, 9.35], [3.30, 9.40, -7.95, 11.45], [3.20, 10.75, -8.10, 13.55], [3.05, 12.10, -7.90, 15.60], [2.90, 13.40, -7.30, 17.60], [2.70, 14.65, -6.30, 19.50], [2.50, 15.85, -4.90, 21.20], [2.30, 17.00, -3.20, 22.60], [2.10, 18.00, -1.40, 23.70]] },
    fore: { angle: 27, off: 0.32, camber: 0.42, belly: 0.27, scallop: 0.32, sheet: [2.95, 5.15, 0.6], groups: [[0, 1, 2], [3, 4, 5]],
      battens: [[10.55, 8.45, 4.10, 8.70], [10.75, 9.50, 3.60, 10.25], [10.90, 10.52, 3.55, 11.85], [11.00, 11.50, 3.95, 13.38], [11.05, 12.45, 4.80, 14.78], [11.05, 13.32, 6.00, 15.98], [10.95, 14.10, 7.30, 16.90]] },
    mizzen: { angle: 17, off: 0.22, camber: 0.24, belly: 0.17, scallop: 0.22, sheet: null, groups: [[0, 1, 2], [3, 4]],
      battens: [[-8.35, 9.55, -12.60, 9.78], [-8.35, 10.50, -13.00, 11.20], [-8.40, 11.42, -13.00, 12.60], [-8.50, 12.28, -12.50, 13.82], [-8.65, 13.05, -11.60, 14.85], [-8.80, 13.72, -10.50, 15.55]] },
  },
  pennants: { main: { y: 24.75, len: 4.6, h: 0.75 }, fore: { y: 17.75, len: 2.9, h: 0.5 }, mizzen: { y: 16.15, len: 2.2, h: 0.42 } }, wind: [0.5, -0.866], // where the wind blows to, [x, z]
};
D.sails.mizzen.sheet = D.boomkin.to;

// ------------------------------------------------------------------ the shapes the drawing and the model share
const N = D.stations.length, RAD = Math.PI / 180;
const lineCurves = D.lines.map((_, i) => spline(D.stations.map(([z, rake, b, h]) => [b[i], h[i], z + rake * (h[i] - D.wl)])));
const sections = new Map();
/** One cross-section: girth-wise interpolation through the seven lines without overshoot. */
function section(s) {
  const key = Math.round(s * 1e6); let f = sections.get(key); if (f) return f;
  const P = lineCurves.map((c) => c(s)), G = [0]; for (let i = 1; i < P.length; i++) G.push(G[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const t = table(P.map((p, i) => [G[i], ...p])); f = (w) => { const i = Math.min(P.length - 2, Math.max(0, Math.floor(w))); return t(lerp(G[i], G[i + 1], w - i)); };
  if (sections.size > 6000) sections.clear(); sections.set(key, f); return f;
}
/** The port half of the hull: s 0..1 from stern to bow, w 0..6 = line number (keel to rail) -> [x, y, z]. */
export const hull = (s, w) => section(clamp(s))(w);
/** Where line w passes the length position z: returns s. */
export function atZ(w, z) { let a = 0, b = 1; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (hull(m, w)[2] < z) a = m; else b = m; } return (a + b) / 2; }

/** Turns a point about a mast by `deg`, sails swing with it. */
export function swing(mast, [x, y, z], deg) {
  const M = D.masts[mast], o = [M.x, M.foot[0], M.foot[1]], k = [0, M.top[0] - M.foot[0], M.top[1] - M.foot[1]], L = Math.hypot(...k); k[1] /= L; k[2] /= L;
  const a = deg * RAD, c = Math.cos(a), s = Math.sin(a), v = [x - o[0], y - o[1], z - o[2]], d = k[1] * v[1] + k[2] * v[2], q = [k[1] * v[2] - k[2] * v[1], k[2] * v[0], -k[1] * v[0]];
  return [0, 1, 2].map((i) => o[i] + v[i] * c + q[i] * s + k[i] * d * (1 - c));
}
const uneven = (i) => 0.5 + 0.5 * Math.sin(i * 2.7 + 1.3); // no two panels hang alike
/** A point of a sail: u 0..1 luff to leech, b = batten number (fractions lie on the cloth between two battens), off = metres to leeward. */
export function sailPoint(name, u, b, off = 0, deg = null) {
  const S = D.sails[name], B = S.battens, i = Math.min(B.length - 2, Math.floor(b)), v = b - i, pull = Math.sin(Math.PI * v) ** 0.85;
  const [lz, ly, tz, ty] = B[i].map((q, k) => lerp(q, B[i + 1][k], v)), chord = Math.hypot(tz - lz, ty - ly), dir = [(tz - lz) / chord, (ty - ly) / chord];
  const u0 = S.scallop * 0.35 * pull / chord, u1 = 1 - S.scallop * (0.75 + 0.5 * uneven(i)) * pull / chord, q = lerp(u0, u1, u); // both edges are cut hollow between the battens
  const camber = S.camber * Math.sin(Math.PI * clamp(u) ** 0.8) * (0.55 + 0.45 * Math.sin(Math.PI * (b + 0.6) / (B.length + 0.4)));
  const belly = S.belly * (0.75 + 0.5 * uneven(i + 4)) * pull * (0.35 + 0.65 * Math.sin(Math.PI * clamp(u * 0.86 + 0.1))), sag = -0.1 * S.belly * pull * Math.sin(Math.PI * u);
  return swing(name, [D.masts[name].x + S.off + camber + belly + off, ly + dir[1] * chord * q + sag, lz + dir[0] * chord * q], deg ?? -S.angle);
}
/** Crow's feet: for each group of battens the leech ends, the euphroe where they meet, and the deck block. */
export function crowsFeet(name) {
  const S = D.sails[name];
  return S.groups.map((g) => { const ends = g.map((b) => sailPoint(name, 1, b)), c = [0, 1, 2].map((k) => ends.reduce((s, p) => s + p[k], 0) / ends.length), L = Math.hypot(...c.map((v, k) => S.sheet[k] - v)), r = Math.min(0.42, 2.6 / L); return { ends, euphroe: c.map((v, k) => lerp(v, S.sheet[k], r)), deck: S.sheet }; });
}
/** Where the green of the bow begins on line w (3..5): the paint edge is a plank edge. */
export const bowEdge = (w) => lerp(0.99, 0.80, smooth(0, 1, (w - 3) / 2));
export const mastAt = (name, y) => { const M = D.masts[name], t = (y - M.foot[0]) / (M.top[0] - M.foot[0]); return [M.x, y, lerp(M.foot[1], M.top[1], t)]; };
export const deckY = (z) => { const K = D.decks; return z > K.fore[0] ? hull(atZ(5, z), 5)[1] + K.foreLift : z < K.main[0] - 3.5 ? lerp(K.poopY[1], K.poopY[0], clamp((z - K.poop[0]) / (K.poop[1] - K.poop[0]))) : hull(atZ(5, z), 5)[1]; };

// ------------------------------------------------------------------ drawing
const S = range(61, (i) => i / 60), band = (a, b, pick, from = 0, to = 1) => { const q = S.map((s) => lerp(from, to, s)); return [...q.map((s) => pick(hull(s, a))), ...q.slice().reverse().map((s) => pick(hull(s, b)))]; };
const sea = superellipse(D.sea.a, D.sea.b, D.sea.e, 72), stand = (k) => superellipse(D.base.a + k, D.base.b + k, D.sea.e, 72);
const wave = (h, k = 1.3) => D.wl + D.sea.swell * 0.55 * Math.sin(h * k);
const eye = (k, n = 28) => range(n, (i) => { const a = i / n * Math.PI * 2, e = D.eye; return hull(e.s + e.rs * k * Math.cos(a), e.w + e.rw * k * Math.sin(a)); });
const bowLine = (P, k = 0) => range(17, (i) => { const w = 3 + i / 8; return P(hull(Math.min(1, bowEdge(w) + k), w)); });
const bowGreen = (P) => [...range(20, (i) => P(hull(0.8 + 0.2 * i / 19, 6))), ...range(12, (i) => P(hull(1, 6 - 3 * i / 11))), ...bowLine(P)];
const THIN = { w: 0.7, o: 0.55 };

/** A sail with its panels, seams and battens, through any projection. */
function drawSail(g, name, P, { seams = true, back = false } = {}) {
  const Q = D.sails[name], n = Q.battens.length;
  for (let i = 0; i < n - 1; i++) {
    const v = range(9, (k) => i + k / 8), out = [...range(7, (k) => sailPoint(name, k / 6, i)), ...v.map((b) => sailPoint(name, 1, b)), ...range(7, (k) => sailPoint(name, 1 - k / 6, i + 1)), ...v.slice().reverse().map((b) => sailPoint(name, 0, b))];
    g.shape(out.map(P), { f: i % 2 ? 'sail' : 'sail2', w: 0.8 });
    if (seams) for (let k = 1; k < 12; k++) g.line(range(5, (q) => P(sailPoint(name, k / 12, i + 0.05 + q * 0.225))), { s: '#6d2c1a', w: 0.6, o: 0.5 });
  }
  for (let i = 0; i < n; i++) { const yard = i === 0 || i === n - 1; g.curve(range(9, (k) => P(sailPoint(name, -0.02 + 1.04 * k / 8, i, back ? 0.1 : -0.1))), { s: yard ? 'dark' : 'bamboo', t: yard ? 0.22 : 0.13 }); }
}
function drawSheets(g, name, P) { for (const c of crowsFeet(name)) { for (const e of c.ends) g.line([P(e), P(c.euphroe)], { s: 'rope', t: 0.05 }); g.line([P(c.euphroe), P(c.deck)], { s: 'rope', t: 0.06 }); g.circle(...P(c.euphroe), 0.13, { f: 'dark', w: 0.8 }); } }
function drawMast(g, name, P) { const M = D.masts[name], a = P(mastAt(name, M.foot[0])), b = P(mastAt(name, M.top[0])), w = [M.r[0], M.r[1]]; g.shape([[a[0] - w[0], a[1]], [a[0] + w[0], a[1]], [b[0] + w[1], b[1]], [b[0] - w[1], b[1]]], { f: 'mast' }); for (const t of [0.06, 0.3, 0.55, 0.8]) { const h = lerp(a[0], b[0], t), v = lerp(a[1], b[1], t), r = lerp(w[0], w[1], t) + 0.03; g.rect(h - r, v, h + r, v + 0.12, { f: 'dark', w: 0.6 }); } g.circle(b[0], b[1] + 0.12, 0.17, { f: 'red', w: 1 }); }
/** Pennant on a mast top, streaming with the wind. dir = its projected direction. */
function drawPennant(g, name, P) { const F = D.pennants[name], o = mastAt(name, F.y), pt = (t, v) => { const wob = 0.22 * Math.sin(t * 7 + 0.5) * t; return P([o[0] + D.wind[0] * F.len * t + wob * 0.866, o[1] - 0.25 * t * t * F.len * 0.3 + v * F.h * (1 - 0.55 * t) + wob * 0.4, o[2] + D.wind[1] * F.len * t + wob * 0.5]); }; const q = range(11, (i) => i / 10); g.shape([...q.map((t) => pt(t, 0.5)), pt(0.84, 0), ...q.slice().reverse().map((t) => pt(t, -0.5))], { f: 'red', w: 1 }); g.line(q.slice(0, 9).map((t) => pt(t, 0)), { s: 'gold', w: 1.8 }); }
/** The sea block and its stand, across a width of 2 * half. */
function drawSea(g, half, standHalf, k) { const h = range(41, (i) => -half + 2 * half * i / 40); g.shape([[-half, D.base.h], ...h.map((x) => [x, wave(x, k)]), [half, D.base.h]], { f: 'sea', o: 0.62, w: 1.6 }); g.line(h.map((x) => [x, wave(x, k) - 0.16]), { s: '#e9f6f2', w: 2.4, o: 0.75 }); g.rect(-standHalf, 0, standHalf, 0.36, { f: 'stand' }, 0.12); g.rect(-standHalf + 0.18, 0.36, standHalf - 0.18, D.base.h, { f: 'stand' }, 0.06); g.line([[-standHalf + 0.18, 0.4], [standHalf - 0.18, 0.4]], { s: 'gold', w: 1.6 }); }
/** The wooden anchor (碇): shank, two arms swept back from the crown, stock lashed across just behind them. */
export function anchorPoints() {
  const { tail: a, crown: c, fluke, stock } = D.anchor, L = Math.hypot(...a.map((v, k) => c[k] - v)), d = a.map((v, k) => (c[k] - v) / L), n = [0, d[2], -d[1]], back = (k, s) => c.map((v, i) => v - d[i] * fluke * k * 0.8 + n[i] * s * fluke * k * 0.62);
  const m = c.map((v, k) => v - d[k] * 1.55); return { shank: [a, c], arms: [-1, 1].map((s) => [c, back(0.55, s * 1.12), back(1, s)]), stock: [[m[0] - stock, m[1], m[2]], [m[0] + stock, m[1], m[2]]] };
}
function drawAnchor(g, P) { const A = anchorPoints(); g.line(A.stock.map(P), { s: 'mast', t: 0.15 }); g.line(A.shank.map(P), { s: 'plank', t: 0.2 }); for (const a of A.arms) { g.curve(a.map(P), { s: 'plank', t: 0.17 }); g.line([P(a[1].map((v, k) => lerp(v, a[2][k], 0.5))), P(a[2])], { s: 'dark', t: 0.17 }); } }
function lantern(g, h, v) { g.line([[h, v - 0.95], [h, v - 0.3]], { s: 'dark', t: 0.09 }); g.ellipse(h, v, 0.3, 0.36, { f: 'red', w: 1 }); g.ellipse(h, v, 0.13, 0.36, { s: 'gold', w: 1 }); g.rect(h - 0.17, v + 0.3, h + 0.17, v + 0.42, { f: 'gold', w: 0.8 }); g.rect(h - 0.17, v - 0.42, h + 0.17, v - 0.3, { f: 'gold', w: 0.8 }); }
const diamond = (h, v, a, b) => [[h - a, v], [h, v - b], [h + a, v], [h, v + b]];
/** Rows of diamond holes in the rudder: [z, y]. */
export const rudderHoles = range(5, (j) => range(3, (i) => [-11.62 - i * 0.42 - (j % 2 ? 0.2 : 0), 1.72 + j * 0.56])).flat();

const outline = (P) => [...range(25, (i) => P(hull(0, i / 4))), ...S.map((s) => P(hull(s, 6))), ...range(25, (i) => P(hull(1, 6 - i / 4))), ...S.slice().reverse().map((s) => P(hull(s, 0)))];

export default defineSheet({
  id: 'junk', title: '臺灣海峽戎克船', sub: '十九世紀後期的三桅貿易帆船　·　船長 24.3 m　·　船寬 6.5 m　·　吃水 2.1 m　·　主桅頂離水面 22 m　·　連木座陳列', unit: 'm', grid: 2, layout: 'long', topAlong: 'z',
  bounds: { x: [-6.6, 6.6], y: [0, 25.2], z: [-14.6, 14.6] },
  palette: [
    { key: 'sail', name: '帆布 薯榔染', hex: '#a34a2c' }, { key: 'sail2', name: '帆布 受日曬', hex: '#b5603d' }, { key: 'bamboo', name: '帆竹', hex: '#c9a468' }, { key: 'plank', name: '船殼 桐油木', hex: '#80532f' }, { key: 'white', name: '船底 蠣灰白', hex: '#e9e3d4' },
    { key: 'green', name: '舷牆與船頭 綠', hex: '#2f6e5a' }, { key: 'red', name: '壓條與龍目邊 朱', hex: '#b8372b' }, { key: 'gold', name: '描金', hex: '#d9a441' }, { key: 'dark', name: '大㯊與鐵件', hex: '#2f231c' }, { key: 'sea', name: '海水 透明樹脂', hex: '#2f9294' }, { key: 'mast', name: '桅杆 福杉', hex: '#a9794a' }, { key: 'deck', name: '甲板', hex: '#b08a5b' }, { key: 'rope', name: '棕索', hex: '#8f7a55' }, { key: 'stand', name: '木座', hex: '#4a2d1d' },
  ],
  notes: ['帆像扇子：帆竹由下往上越來越陡，後緣每格都內凹，而且凹得不一樣', '船尾高而平、船頭寬而鈍，兩側畫龍目', '舷弧要彎：船中舷牆頂 4.9 m，船頭 7.6 m，船尾 8.2 m', '船中斷面上緣內收，船頭斷面上緣外張（前視圖水面下畫出站線）', '帆往左舷擺出 24°，桅杆在帆的上風側', '每根帆竹後端都有繚繩，三條一組匯到木眼板', '色塊的邊界就是船板的接縫，不靠貼圖畫線'],
  views: {
    side(g) {
      const P = ([, y, z]) => [z, y], R = D.rudder;
      drawPennant(g, 'mizzen', P); drawPennant(g, 'fore', P); drawPennant(g, 'main', P);
      // rudder and boomkin behind the hull
      g.line([P(D.boomkin.from), P(D.boomkin.to)], { s: 'mast', t: 0.18 }); g.rect(R.z - R.r, 1, R.z + R.r, 6.2, { f: 'dark' }); g.blob(R.blade, { f: 'plank', w: 1.6 }); for (const [h, v] of rudderHoles) g.shape(diamond(h, v, 0.1, 0.16), { f: '#f4f3ee', w: 0.8, sil: false }); for (const v of [1.35, 2.55, 3.7]) g.line([[-11.02, v], [-12.85, v + 0.05]], { s: 'dark', w: 2.4 });
      for (const s of ['main', 'fore', 'mizzen']) { drawSail(g, s, P); drawSheets(g, s, P); }
      drawMast(g, 'mizzen', P); drawMast(g, 'main', P); drawMast(g, 'fore', P);
      for (const m of ['main', 'fore', 'mizzen']) for (let b = 1; b < D.sails[m].battens.length - 1; b++) { const t = clamp(0.24), p = P(sailPoint(m, t, b, -0.2)); const q = mastAt(m, p[1]); g.ellipse(q[2], p[1], 0.36 * (m === 'main' ? 1.15 : 0.85), 0.1, { s: 'rope', w: 1.6 }); }
      g.line([P(mastAt('main', 23.8)), P([-1.8, 7.0, 9.6])], { s: 'rope', t: 0.05 }); g.line([P(mastAt('main', 21.5)), P([-3.0, 5.1, 2.4])], { s: 'rope', t: 0.05 }); g.line([P(mastAt('main', 21.5)), P([-3.0, 5.0, -2.2])], { s: 'rope', t: 0.05 });
      // hull: bands between the lines of the table
      g.shape(outline(P), { f: 'plank', w: 2.2 }); g.shape(band(0, 3, P), { f: 'white', w: 1 }); g.shape(band(5, 6, P, 0, 0.86), { f: 'green', w: 0.8 });
      g.shape(bowGreen(P), { f: 'green', w: 1 }); g.curve(bowLine(P), { s: 'white', w: 5 }); g.curve(bowLine(P, 0.006), { s: 'red', w: 3 });
      for (const s of D.bulkheads) g.line(range(9, (i) => P(hull(s, i * 0.625))), { s: '#1d2733', w: 0.9, o: 0.5, dash: '5 4' });
      for (const w of [0.55, 1, 1.35, 1.7, 2, 2.35, 2.7, 3.5, 4.5, 5.33, 5.66]) g.line(S.map((s) => P(hull(s, w))), THIN);
      g.line(S.map((s) => P(hull(s, 4))), { s: 'dark', w: 5.5 }); g.line(S.map((s) => P(hull(s, 5))), { s: 'white', w: 3 }); g.line(S.map((s) => P(hull(s, 3))), { s: 'red', w: 2 }); g.line(S.map((s) => P(hull(s, 6))), { s: 'red', t: 0.16 });
      g.blob(eye(1.28).map(P), { f: 'red', w: 1 }); g.blob(eye(1).map(P), { f: 'white', w: 1.4 }); { const e = hull(D.eye.s + 0.005, D.eye.w - 0.05); g.circle(e[2], e[1], 0.24, { f: 'dark', w: 1 }); g.circle(e[2] + 0.08, e[1] + 0.09, 0.06, { f: 'white', s: 'none' }); }
      g.circle(D.beam.z, D.beam.y, 0.2, { f: 'dark' });
      // stern crest, poop rail, cabin
      g.shape([P(hull(0, 6)), [-12.35, D.crest.y1 - 0.25], [-12.15, D.crest.y1 - 0.2], P(hull(0.03, 6))], { f: 'red' });
      const rail = range(9, (i) => { const p = hull(0.012 + 0.2 * i / 8, 6); return [p[2], p[1]]; }); for (const [h, v] of rail) g.line([[h, v], [h, v + 0.52]], { s: 'red', t: 0.09 }); g.curve(rail.map(([h, v]) => [h, v + 0.55]), { s: 'red', t: 0.12 }); g.curve(rail.map(([h, v]) => [h, v + 0.3]), { s: 'white', t: 0.06 });
      const C = D.cabin, wallY = (z) => hull(atZ(6, z), 6)[1]; g.shape([[C.z0 + 0.2, wallY(C.z0 + 0.2)], [C.z1, wallY(C.z1)], [C.z1, C.eave], [C.z0 + 0.2, C.eave]], { f: 'plank' }); for (let i = 0; i < 3; i++) { const h = C.z1 - 0.85 - i * 0.95; g.rect(h - 0.32, 6.12, h + 0.32, 6.6, { f: 'dark', w: 1 }); for (const k of [-0.16, 0, 0.16]) g.line([[h + k, 6.12], [h + k, 6.6]], { s: 'gold', w: 0.9 }); }
      g.shape([[C.z0 - 0.1, C.eave], [C.z0 - C.over, C.eave + 0.22], [C.z0 - C.over + 0.1, C.ridge + 0.16], [C.z0 + 0.6, C.ridge], [C.z1 - 0.4, C.ridge], [C.z1 + C.over - 0.1, C.ridge + 0.16], [C.z1 + C.over, C.eave + 0.22], [C.z1, C.eave]], { f: 'dark' }); for (let i = 1; i < 9; i++) { const h = lerp(C.z0 - 0.3, C.z1 + 0.3, i / 9); g.line([[h, C.eave + 0.08], [h, C.ridge - 0.02]], { s: '#7a5a3e', w: 1 }); }
      for (const l of D.lanterns.slice(0, 1)) lantern(g, l[2], l[1]);
      drawAnchor(g, P);
      drawSea(g, D.sea.a, D.base.a, 1.25);
      g.dim([hull(0, 6)[2], 0], [hull(1, 6)[2], 0], '船長 24.3 m', -1.95).dim([-D.base.a, 0], [D.base.a, 0], '木座 29.2 m', -1).dim([14.6, D.wl], [14.6, 25.0], '水面上 22 m', -0.1).note(P(sailPoint('mizzen', 0.6, 4.5)), [-11.4, 17.6], '尾帆').note(P(crowsFeet('main')[1].euphroe), [-11.4, 19.6], '繚繩：每根帆竹一條').note(P(sailPoint('main', 1, 5.5)), [-11.4, 21.6], '後緣內凹').note(P(sailPoint('main', 0, 6.5)), [5.6, 21.2], '前緣幾乎直').note(P(hull(D.eye.s, D.eye.w)), [13.2, 11.4], '龍目').note(P(D.anchor.crown), [13.6, 9.6], '木碇').note([-12.2, 2.3], [-13.4, 5.6], '菱孔舵').note(P(hull(0.5, 6)), [1.8, 1.7], '舷弧最低處').note(P(hull(D.bulkheads[3], 2.4)), [-5.2, 1.3], '水密隔艙');
    },
    front(g) {
      const P = ([x, y]) => [x, y], M = ([x, y]) => [-x, y], both = (fn) => { fn(P); fn(M); };
      drawPennant(g, 'mizzen', P); drawSail(g, 'mizzen', P, { back: true }); drawMast(g, 'mizzen', P); 
      // stern rising behind
      both((Q) => g.shape([[0, 7.6], ...S.map((s) => Q(hull(0.5 * (1 - s), 6))).slice(20), Q(hull(0, 6)), Q([1.6, D.crest.y1 - 0.35, 0]), Q([0, D.crest.y1, 0])], { f: 'green', w: 1 })); for (const l of D.lanterns) lantern(g, l[0], l[1]);
      { const C = D.cabin, h = C.w / 2; g.shape([[-h, 5], [h, 5], [h, C.eave], [-h, C.eave]], { f: 'plank' }); g.rect(-0.5, 5, 0.5, 6.6, { f: 'red' }); g.path([['M', -h - 0.4, C.eave + 0.05], ['Q', 0, C.ridge * 2 - C.eave + 0.05, h + 0.4, C.eave + 0.05], ['L', h + 0.4, C.eave - 0.12], ['Q', 0, C.ridge * 2 - C.eave - 0.35, -h - 0.4, C.eave - 0.12], ['Z']], { f: 'dark' }); }
      drawSheets(g, 'main', P); drawPennant(g, 'main', P); drawSail(g, 'main', P, { back: true }); drawMast(g, 'main', P);
      g.line([[0, 23.8], [-1.8, 7.0]], { s: 'rope', t: 0.05 }); g.line([[0, 21.5], [-3.0, 5.1]], { s: 'rope', t: 0.05 });
      drawSheets(g, 'fore', P); drawPennant(g, 'fore', P); drawSail(g, 'fore', P, { back: true }); drawMast(g, 'fore', P);
      // hull: the after body, then the bands of the fore body over it
      both((Q) => { g.shape([...range(25, (i) => Q(hull(0.45, i / 4))), [0, 4.9], [0, 0.88]], { f: 'plank', w: 2 }); });
      both((Q) => { const T = (a, b, f, from = 0.42) => g.shape(band(a, b, Q, from, 1), { f, w: 0.8 }); T(0, 3, 'white'); T(3, 5, 'plank'); T(5, 6, 'green'); g.shape(bowGreen(Q), { f: 'green', w: 1 }); g.curve(bowLine(Q), { s: 'white', w: 4.5 }); g.curve(bowLine(Q, 0.006), { s: 'red', w: 2.6 });
        for (const w of [1, 2, 2.5]) g.line(S.slice(25).map((s) => Q(hull(s, w))), THIN); g.line(S.slice(25).map((s) => Q(hull(s, 4))), { s: 'dark', w: 5 }); g.line(S.slice(25).map((s) => Q(hull(s, 5))), { s: 'white', w: 2.6 }); g.line(S.slice(25).map((s) => Q(hull(s, 6))), { s: 'red', t: 0.15 });
        g.blob(eye(1.28).map(Q), { f: 'red', w: 1 }); g.blob(eye(1).map(Q), { f: 'white', w: 1 }); g.blob(range(20, (i) => { const a = i / 20 * Math.PI * 2; return Q(hull(D.eye.s + 0.005 + 0.012 * Math.cos(a), D.eye.w - 0.05 + 0.24 * Math.sin(a))); }), { f: 'dark', w: 1 });
        for (const s of [0.5, 0.6, 0.7, 0.8, 0.88, 0.94]) g.line(range(13, (i) => Q(hull(s, i / 4))), { s: '#1d2733', w: 0.8, o: 0.6 }); });
      // bow board
      const q = D.bowBoard, half = range(13, (i) => hull(q, 6 * i / 12)); g.shape([...half.map(P), ...half.slice().reverse().map(M)], { f: 'red', w: 1.8 }); g.shape([...half.slice(8).map(([x, y]) => [x - 0.06, y]), ...half.slice(8).reverse().map(([x, y]) => [-x + 0.06, y])], { f: 'green', w: 1 }); g.shape([...half.slice(0, 5).map(P), ...half.slice(0, 5).reverse().map(M)], { f: 'white', w: 1 });
      g.circle(0, 5.75, 0.42, { f: 'gold', w: 1.2 }); g.circle(0, 5.75, 0.27, { f: 'red', w: 1 }); for (const k of [-1, 1]) g.curve([[k * 0.2, 6.6], [k * 0.55, 6.85], [k * 0.9, 6.62], [k * 0.7, 6.45]], { s: 'white', w: 2 });
      g.rect(-D.beam.half, D.beam.y - 0.17, D.beam.half, D.beam.y + 0.17, { f: 'dark' }, 0.08);
      drawAnchor(g, P);
      drawSea(g, D.sea.b, D.base.b, 2.1);
      g.dim([-3.25, 0], [3.25, 0], '船寬 6.5 m', -1).dim([-D.base.b, 0], [D.base.b, 0], '13.2 m', -1.95).dim([-5.4, 0.88], [-5.4, D.wl], '吃水 2.1', 0).note([-1.6, 6.9], [-4.4, 10], '船頭外張').note([-3.1, 4.9], [-5.6, 6.2], '上緣內收').note([3.3, 13.8], [4.6, 18.4], '帆擺出 24°');
    },
    back(g) {
      const P = ([x, y]) => [-x, y], M = ([x, y]) => [x, y], both = (fn) => { fn(P); fn(M); };
      drawPennant(g, 'fore', P); drawSail(g, 'fore', P); drawMast(g, 'fore', P); drawPennant(g, 'main', P); drawMast(g, 'main', P); drawSail(g, 'main', P);
      both((Q) => { g.shape([...range(25, (i) => Q(hull(0.45, i / 4))), [0, 4.9], [0, 0.88]], { f: 'plank', w: 2 }); g.shape(band(0, 3, Q, 0, 0.5), { f: 'white', w: 0.8 }); g.shape(band(3, 5, Q, 0, 0.5), { f: 'plank', w: 0.8 }); g.shape(band(5, 6, Q, 0, 0.5), { f: 'green', w: 0.8 }); for (const w of [1, 2, 2.5]) g.line(S.slice(0, 35).map((s) => Q(hull(s, w))), THIN); g.line(S.slice(0, 32).map((s) => Q(hull(s, 4))), { s: 'dark', w: 5 }); g.line(S.slice(0, 32).map((s) => Q(hull(s, 6))), { s: 'red', t: 0.15 }); for (const s of [0.06, 0.14, 0.22, 0.32]) g.line(range(13, (i) => Q(hull(s, i / 4))), { s: '#1d2733', w: 0.8, o: 0.6 }); });
      drawSheets(g, 'main', P); drawMast(g, 'mizzen', P); drawSail(g, 'mizzen', P); drawSheets(g, 'mizzen', P); drawPennant(g, 'mizzen', P);
      // stern panel
      const half = range(25, (i) => hull(0, i / 4)), sub = (a, b, k = 0) => { const r = half.filter((_, i) => i >= a * 4 && i <= b * 4); return [...r.map(([x, y]) => [x - k, y]), ...r.slice().reverse().map(([x, y]) => [k - x, y])]; };
      g.shape(sub(0, 6), { f: 'red', w: 2 }); g.shape(sub(0, 4.2, 0.1), { f: 'plank' }); g.shape(sub(4.4, 6, 0.14), { f: 'white', w: 1 });
      g.shape([[-2.2, 8.1], [2.2, 8.1], [2.25, 8.55], [1.7, 8.5], [1.3, 8.8], [0.6, 8.78], [0, D.crest.y1], [-0.6, 8.78], [-1.3, 8.8], [-1.7, 8.5], [-2.25, 8.55]], { f: 'green', w: 1.8 }); g.circle(0, 8.45, 0.22, { f: 'gold', w: 1 }); for (const k of [-1, 1]) for (const c of [0.65, 1.25]) g.curve([[k * (c - 0.25), 8.35], [k * c, 8.6], [k * (c + 0.25), 8.4], [k * (c + 0.05), 8.3]], { s: 'white', w: 2 });
      phoenix(g, 0, 6.95, 1.0);
      const R = D.rudder; g.rect(-0.17, 1, 0.17, 5.35, { f: 'dark' }); g.rect(-0.12, 1, 0.12, 4.5, { f: 'plank' });
      for (const l of D.lanterns) lantern(g, -l[0], l[1]); g.circle(-0.15, 8.2, 0.12, { f: 'mast' });
      drawSea(g, D.sea.b, D.base.b, 2.1); g.note([1.5, 7.2], [3.6, 10.2], '鳳凰與海浪').note(P(sailPoint('mizzen', 0.3, 3.5)), [3.6, 15.6], '尾桅偏右舷').dim([-2.2, 5.6], [2.2, 5.6], '4.4 m', 0);
    },
    top(g) {
      const P = ([x, , z]) => [z, x], M = ([x, , z]) => [z, -x];
      g.shape(stand(0), { f: 'stand', w: 1.8 }); g.shape(sea, { f: 'sea', w: 1.4 });
      for (const k of [0.55, 0.95, 1.4]) for (const Q of [P, M]) g.curve(range(24, (i) => { const s = i / 23, p = hull(s, 3); return Q([p[0] + k * (0.5 + 0.7 * Math.abs(s - 0.5)) + 0.12 * Math.sin(i * 1.9 + k), 0, p[2] - k * 0.4]); }), { s: '#e9f6f2', w: 2.6 - k, o: 0.8 }); // foam and wash
      g.shape(D.rudder.blade.slice(0, 5).flatMap(([z]) => [[z, 0.12]]).concat([[-13.05, -0.12], [-11, -0.12]]), { f: 'plank' });
      g.shape([...S.map((s) => P(hull(s, 6))), ...S.slice().reverse().map((s) => M(hull(s, 6)))], { f: 'green', w: 2.4 }); const inn = (s) => { const [x, y, z] = hull(s, 6); return [x - 0.2, y, z]; }; g.shape([...S.slice(1, -2).map((s) => P(inn(s))), ...S.slice(1, -2).reverse().map((s) => M(inn(s)))], { f: 'deck', w: 1 });
      for (let i = -9; i <= 9; i++) g.line(S.slice(2, -3).map((s) => { const [x, , z] = inn(s); return [z, x * i / 10]; }), { s: '#5a3d22', w: 0.7, o: 0.6 });
      for (const Q of [P, M]) g.line(S.map((s) => Q(hull(s, 6))), { s: 'red', t: 0.2 });
      for (const h of D.hatches) { g.rect(h.z - h.l / 2, -h.w / 2, h.z + h.l / 2, h.w / 2, { f: 'plank', w: 1.8 }); for (let i = 1; i < 6; i++) g.line([[h.z - h.l / 2, -h.w / 2 + h.w * i / 6], [h.z + h.l / 2, -h.w / 2 + h.w * i / 6]], { w: 0.9 }); }
      const C = D.cabin; g.rect(C.z0 - C.over, -C.w / 2 - 0.4, C.z1 + C.over, C.w / 2 + 0.4, { f: 'dark', w: 1.8 }, 0.12); for (let i = 1; i < 9; i++) { const h = lerp(C.z0 - C.over, C.z1 + C.over, i / 9); g.line([[h, -C.w / 2 - 0.4], [h, C.w / 2 + 0.4]], { s: '#7a5a3e', w: 1.2 }); } g.line([[C.z0 - C.over, 0], [C.z1 + C.over, 0]], { s: 'red', w: 4 });
      g.rect(D.windlass.z - 0.17, -D.windlass.half, D.windlass.z + 0.17, D.windlass.half, { f: 'dark' }, 0.05); g.rect(D.beam.z - 0.17, -D.beam.half, D.beam.z + 0.17, D.beam.half, { f: 'dark' }, 0.05); drawAnchor(g, P);
      for (const [z, x] of [[1.9, -2.2], [1.3, -2.25], [6.1, 1.9]]) { g.circle(z, x, 0.36, { f: 'plank' }); g.circle(z, x, 0.24, { w: 1 }); }
      g.line([[D.boomkin.from[2], 0.15], [D.boomkin.to[2], 0.15]], { s: 'mast', t: 0.18 });
      for (const s of ['fore', 'mizzen', 'main']) { drawSheets(g, s, P); drawSail(g, s, P, { seams: false, back: true }); const m = D.masts[s]; g.circle(m.foot[1], m.x, m.r[0], { f: 'mast' }); g.line([[m.foot[1], m.x], [m.top[1], m.x]], { s: 'mast', t: m.r[1] * 2 }); drawPennant(g, s, P); }
      for (const l of D.lanterns) g.circle(l[2], l[0], 0.3, { f: 'red' });
      g.dim([-D.base.a, -D.base.b], [D.base.a, -D.base.b], '29.2 m', -0.9).note([-1.35, -0.6], [-2.4, -5.4], '貨艙口').note([8.55, -1.2], [8.9, -5.5], '起碇絞車').note([-5.2, -1.4], [-7.6, -5.4], '尾樓艙');
    },
  },
});

/** The stern emblem, simplified for the drawing; the model paints the full version on a canvas. */
function phoenix(g, h, v, k) {
  const at = (pts) => pts.map(([a, b]) => [h + a * k, v + b * k]);
  for (let i = 0; i < 5; i++) g.curve(at([[0.1, -0.1], [0.5 + i * 0.16, -0.35 + i * 0.06], [1.2 + i * 0.08, -0.25 + i * 0.2], [1.45, 0.1 + i * 0.17]]), { s: i % 2 ? 'green' : 'red', w: 2.6 });
  g.blob(at([[-0.15, 0.1], [-0.75, 0.75], [-1.45, 0.72], [-1.1, 0.35], [-1.3, 0.1], [-0.8, 0.02], [-0.7, -0.2], [-0.2, -0.15]]), { f: 'gold', w: 1.2 }); g.blob(at([[0.05, 0.15], [0.2, 0.8], [0.75, 0.95], [0.65, 0.55], [0.85, 0.35], [0.45, 0.2], [0.25, -0.05]]), { f: 'gold', w: 1.2 });
  g.blob(at([[-0.25, 0.05], [0.05, 0.25], [0.3, -0.05], [0.1, -0.3], [-0.2, -0.2]]), { f: 'red', w: 1.2 }); g.curve(at([[-0.15, 0.1], [-0.35, 0.35], [-0.22, 0.6], [-0.35, 0.72]]), { s: 'red', w: 5 }); g.circle(h - 0.35 * k, v + 0.72 * k, 0.1 * k, { f: 'red', w: 1 }); g.line(at([[-0.43, 0.72], [-0.6, 0.66]]), { s: 'gold', w: 3 });
  for (let i = -4; i <= 4; i++) g.curve([[i * 0.42 - 0.21, v - 0.85 * k], [i * 0.42, v - 0.62 * k], [i * 0.42 + 0.21, v - 0.85 * k]], { s: 'sea', w: 2.4 });
}
