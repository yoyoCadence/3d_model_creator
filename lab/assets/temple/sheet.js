// 燕尾脊廟門 — three-view sheet. The roof, the ridge and the dragon's path are functions here; model.js imports the same functions,
// so the drawing and the building cannot disagree.
import { defineSheet } from '../../kit/sheet.js';

const { sin, cos, abs, min, max, hypot, PI } = Math, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i, n));

export const D = {
  court: { x: 6.4, z0: -4.0, z1: 6.0, y: 0.1 },                              // paved yard the whole thing stands on
  plinth: { x: 5.72, z0: -3.2, z1: 3.3, y: 0.62 }, steps: { x: 1.7, n: 3, run: 0.32 },
  columns: { x: [1.95, 4.72], z: 2.6, r: 0.23, base: 0.3 },                  // inner pair carries the dragons
  // the bay grid: everything between columns (beam, brackets, lanterns, wall, window) is generated from one row of this table
  bays: [
    { id: 'L', x0: -4.72, x1: -1.95, beam: [3.36, 3.74], sets: 2, roof: 'side' },
    { id: 'M', x0: -1.95, x1: 1.95, beam: [3.86, 4.3], sets: 3, roof: 'mid' },
    { id: 'R', x0: 1.95, x1: 4.72, beam: [3.36, 3.74], sets: 2, roof: 'side' },
  ],
  wall: { front: 0.9, back: -2.75, x: 5.0, t: 0.36, end: 2.3, dado: 1.0 },   // door wall, back wall, gable walls (inner face, thickness, front end)
  door: { w: 2.0, h: 2.62, sill: 0.16, jamb: 0.2 }, octagon: { x: 3.36, y: 2.3, r: 0.56 }, rose: { z: -0.35, y: 2.62, r: 0.52 },
  drum: { x: 1.32, z: 1.42, r: 0.36, t: 0.24 }, board: { w: 1.7, h: 0.62, y: 4.56, z: 3.02 },
  posts: { z: 3.18, drop: 0.62 },                                            // hanging lotus posts
  lanterns: [{ x: 1.3, y: 3.2, r: 0.33 }, { x: 2.72, y: 2.98, r: 0.23 }, { x: 3.94, y: 2.98, r: 0.23 }],
  lion: { x: 3.42, z: 4.55, ped: [0.6, 0.44, 0.84], h: 0.98 }, burner: { z: 5.12, r: 0.44, h: 1.2 },
  // roofs. eave/rise: height of the tile bed at the eave and up to the ridge at the low point; run: ridge to eave; bend: sag of the slope;
  // lift: how much the outer end rises at the [ridge, eave]; c: x where the lift starts; power: how late it comes
  roofs: {
    mid: { x0: -2.32, x1: 2.32, c: 0, half: 2.32, eave: 4.98, rise: 1.86, run: 3.7, bend: 0.46, lift: [0.28, 0.36], power: 2.2, courses: 17 },
    side: { x0: 1.98, x1: 5.75, c: 1.98, half: 3.77, eave: 4.3, rise: 1.74, run: 3.55, bend: 0.46, lift: [0.52, 0.5], power: 2.2, courses: 14 },
  },
  tile: { r: 0.075, len: 0.33 },
  // ridges. y0: top at the low point, up: extra height at the tip, tip: x of the swallowtail's point, edge: where the body ends
  ridges: {
    mid: { from: 0, edge: 2.32, tip: 3.12, y0: 7.42, up: 1.08, power: 3.1, w: 0.2 },
    side: { from: 2.1, edge: 5.75, tip: 6.4, y0: 6.55, up: 1.12, power: 3.1, w: 0.18 },
  },
  fork: { at: 0.3, spread: 0.34 },                                           // the tail splits here (0 = roof edge, 1 = tip) and opens to ± spread in z
  dragon: { turns: 2.6, R: 0.335, y0: 1.2, y1: 3.32, r: 0.1, head: [0.06, 1.86, 0.62] },
};

/** THE roof: height of the tile bed at (x, z). s runs 0 at the ridge to 1 at the eave; it sags down the slope and lifts towards the ends. */
export function roofY(r, x, z) {
  const s = abs(z) / r.run, g = clamp((abs(x) - r.c) / r.half, 0, 1.2) ** r.power;
  return r.eave + r.rise * (1 - s - r.bend * s * (1 - s)) + lerp(r.lift[0], r.lift[1], s) * g;
}
/** Top and underside of the ridge at x, one curve from the low point to the tip of the tail. */
export function ridgeTop(q, x) { return q.y0 + q.up * clamp((abs(x) - q.from) / (q.tip - q.from)) ** q.power; }
export function ridgeBottom(q, r, x) {
  const a = abs(x), e = roofY(r, min(a, q.edge), 0); if (a <= q.edge) return e;
  return lerp(e, ridgeTop(q, a) - 0.1, 1 - (1 - clamp((a - q.edge) / (q.tip - q.edge) / 0.62)) ** 2.6);
}
/** Half distance between the two prongs, v = 0 at the roof edge, 1 at the tip. */
export const fork = (v) => D.fork.spread * clamp((v - D.fork.at) / (1 - D.fork.at)) ** 1.5;
/** Centre line of the column dragon, u = 0 at the neck, 1 at the tail tip; local to the column, mirrored by k = -1. */
export function dragonAt(u, k = 1) {
  const G = D.dragon, neck = [[6, 0.56, 1.7], [9, 0.55, 1.5], [6, 0.5, 1.29], [-16, 0.43, 1.12], [-52, 0.37, 1.07], [-95, G.R, G.y0]], n = 0.24;
  let a, R, y;
  if (u < n) { const t = u / n * (neck.length - 1), i = min(neck.length - 2, Math.floor(t)), f = t - i, p = (j) => neck[clamp(j, 0, neck.length - 1)], cr = (c) => { const [A, B, C, E] = [p(i - 1)[c], p(i)[c], p(i + 1)[c], i + 2 < neck.length ? p(i + 2)[c] : [-138, G.R, G.y0 + 0.1][c]]; return 0.5 * (2 * B + (C - A) * f + (2 * A - 5 * B + 4 * C - E) * f * f + (3 * B - A - 3 * C + E) * f ** 3); }; [a, R, y] = [cr(0), cr(1), cr(2)]; }
  else { const t = (u - n) / (1 - n); a = -95 - 360 * G.turns * t; R = G.R - 0.05 * t; y = lerp(G.y0, G.y1, t); }
  return [k * R * sin(a * PI / 180), y, R * cos(a * PI / 180)];
}
export const dragonR = (u) => D.dragon.r * (0.86 + 0.14 * clamp(u / 0.2)) * (1 - clamp((u - 0.45) / 0.55) ** 1.6 * 0.82);
/** x of every tile course on a roof. */
export const courses = (r) => { const w = (r.x1 - r.x0 - 0.28) / (r.courses - 1); return range(r.courses, (i) => r.x0 + 0.14 + w * i); };

/** Door guardian as flat paper-cut shapes, metres from the middle of the door leaf's sill, facing +x. The sheet draws it and model.js paints it on the doors. */
export const GUARD = (() => {
  const L = [], add = (k, p, o) => L.push({ k, p, ...o }), two = (k, p, o) => { for (const s of [-1, 1]) add(k, p.map(([x, y]) => [x * s, y]), o); };
  two('shape', [[0.1, 1.55], [0.27, 2.16], [0.44, 1.98], [0.3, 1.72]], { f: 'jade', s: 'gold', w: 1 }); two('shape', [[0.14, 1.5], [0.44, 1.9], [0.45, 1.62], [0.26, 1.46]], { f: 'pink', s: 'gold', w: 1 });          // pennants
  two('curve', [[0.2, 1.52], [0.4, 1.34], [0.34, 1.02], [0.43, 0.7], [0.35, 0.42], [0.42, 0.16]], { s: 'jade', w: 4 });                                                                                                   // ribbons
  add('circle', [[0, 2.0]], { r: 0.25, f: '#5c1412', s: 'gold', w: 1.6 });
  add('line', [[0.36, 0.1], [0.36, 2.12]], { s: 'gold', w: 2.6 }); add('blob', [[0.36, 2.1], [0.26, 2.2], [0.3, 2.4], [0.36, 2.48], [0.38, 2.3], [0.46, 2.22]], { f: 'cream', s: 'gold', w: 1 });                          // halberd
  two('blob', [[0.05, 0.2], [0.07, 0.06], [0.25, 0.05], [0.24, 0.12], [0.18, 0.26]], { f: 'ink', s: 'gold', w: 0.8 });
  add('blob', [[-0.17, 1.2], [-0.27, 0.8], [-0.33, 0.3], [-0.16, 0.2], [0, 0.26], [0.16, 0.2], [0.33, 0.3], [0.27, 0.8], [0.17, 1.2]], { f: 'field', s: 'gold', w: 1.2 });                                             // robe
  two('blob', [[0.07, 1.12], [0.21, 1.1], [0.27, 0.74], [0.18, 0.6], [0.09, 0.72]], { f: 'jade', s: 'gold', w: 1 }); two('line', [[0.1, 0.96], [0.235, 0.94]], { s: 'gold', w: 0.8 }); two('line', [[0.1, 0.82], [0.25, 0.8]], { s: 'gold', w: 0.8 });
  add('shape', [[-0.075, 1.12], [-0.1, 0.44], [0, 0.32], [0.1, 0.44], [0.075, 1.12]], { f: 'red', s: 'gold', w: 1.2 }); add('circle', [[0, 0.66]], { r: 0.05, f: 'gold' });
  add('blob', [[-0.2, 1.56], [-0.2, 1.24], [-0.12, 1.1], [0.12, 1.1], [0.2, 1.24], [0.2, 1.56], [0, 1.68]], { f: 'red', s: 'gold', w: 1.2 }); two('circle', [[0.085, 1.42]], { r: 0.07, f: 'gold' }); two('circle', [[0.085, 1.42]], { r: 0.04, f: 'cream', s: 'gold', w: 0.6 });
  add('blob', [[-0.2, 1.5], [-0.34, 1.36], [-0.28, 1.2], [-0.1, 1.2], [-0.12, 1.3], [-0.16, 1.4]], { f: 'field', s: 'gold', w: 1 }); add('blob', [[0.18, 1.52], [0.3, 1.52], [0.38, 1.38], [0.36, 1.28], [0.27, 1.34], [0.18, 1.4]], { f: 'field', s: 'gold', w: 1 });
  add('circle', [[0.36, 1.34]], { r: 0.045, f: '#e3b78c', s: 'ink', w: 0.6 }); add('circle', [[-0.09, 1.23]], { r: 0.042, f: '#e3b78c', s: 'ink', w: 0.6 });
  two('blob', [[0.12, 1.6], [0.22, 1.64], [0.31, 1.54], [0.27, 1.44], [0.18, 1.48]], { f: 'gold', s: 'ink', w: 0.7 }); add('shape', [[-0.2, 1.2], [0.2, 1.2], [0.19, 1.11], [-0.19, 1.11]], { f: 'gold', s: 'ink', w: 0.7 }); add('circle', [[0, 1.15]], { r: 0.075, f: 'gold', s: 'ink', w: 0.8 });
  add('blob', [[-0.12, 2.06], [-0.13, 1.92], [-0.07, 1.8], [0.05, 1.79], [0.12, 1.9], [0.12, 2.06]], { f: '#e3b78c', s: 'ink', w: 0.8 });
  add('shape', [[-0.13, 1.95], [-0.07, 1.86], [0.03, 1.84], [0.12, 1.94], [0.1, 1.72], [0.05, 1.56], [0.01, 1.7], [-0.04, 1.54], [-0.07, 1.7], [-0.12, 1.62]], { f: 'ink', s: 'none' });                                            // beard
  add('line', [[-0.08, 2.03], [-0.015, 1.99]], { s: 'ink', w: 2 }); add('line', [[0.04, 1.99], [0.105, 2.03]], { s: 'ink', w: 2 }); add('circle', [[-0.04, 1.965]], { r: 0.012, f: 'ink' }); add('circle', [[0.065, 1.965]], { r: 0.012, f: 'ink' }); add('line', [[0, 1.86], [0.035, 1.86]], { s: 'lantern', w: 1.6 });
  add('blob', [[-0.17, 1.98], [-0.15, 2.14], [0, 2.26], [0.15, 2.14], [0.17, 1.98], [0.1, 2.05], [0, 2.07], [-0.1, 2.05]], { f: 'gold', s: 'ink', w: 0.8 }); two('blob', [[0.15, 2.04], [0.24, 2.12], [0.27, 2.0], [0.2, 1.9]], { f: 'gold', s: 'ink', w: 0.7 }); add('circle', [[0, 2.3]], { r: 0.045, f: 'lantern', s: 'ink', w: 0.6 }); add('circle', [[0, 2.14]], { r: 0.03, f: 'jade', s: 'ink', w: 0.5 });
  return L;
})();

// ------------------------------------------------------------------ drawing helpers
const { roofs: RF, ridges: RG } = D, xs = (a, b, n = 24) => range(n + 1, (i) => lerp(a, b, i / n));
const hair = { s: '#5b2a17', w: 0.6, sil: false }, thin = { w: 0.8, sil: false };

function roofFront(g, r) { // front slope as seen head-on
  const X = xs(r.x0, r.x1), top = X.map((x) => [x, roofY(r, x, 0)]), eave = X.map((x) => [x, roofY(r, x, r.run) - 0.12]);
  g.shape([...eave, ...top.reverse()], { f: 'tile', w: 1.2 });
  for (const s of range(12, (i) => (i + 1) / 13)) g.line(X.map((x) => [x, roofY(r, x, s * r.run)]), { ...hair, o: 0.55 });
  for (const x of courses(r)) { g.line([[x - 0.045, roofY(r, x, 0)], [x - 0.045, roofY(r, x, r.run)]], hair).line([[x + 0.045, roofY(r, x, 0)], [x + 0.045, roofY(r, x, r.run)]], hair); }
  const c = courses(r), p = c[1] - c[0]; c.slice(1).forEach((x) => { const y = roofY(r, x - p / 2, r.run); g.shape([[x - p + 0.05, y], [x - 0.05, y], [x - p / 2, y - 0.15]], { f: 'tileLight', w: 0.6 }); });
  for (const x of c) { const y = roofY(r, x, r.run) + 0.01; g.circle(x, y, 0.075, { f: 'tile', w: 0.8 }).circle(x, y, 0.035, { f: 'tileLight', s: 'none', sil: false }); }
}
function ridgeFront(g, q, r, side) { // side: 0 = both ways from the middle, 1 = to the right only
  const lo = side ? q.from : -q.tip, X = xs(lo, q.tip, 60), top = X.map((x) => [x, ridgeTop(q, x)]), bot = X.map((x) => [x, ridgeBottom(q, r, x)]);
  g.shape([...top, ...bot.slice().reverse()], { f: 'cream', w: 1.3 });
  const B = xs(side ? q.from + 0.08 : -q.edge + 0.06, q.edge - 0.06, 40); // cut-porcelain field between the two mouldings
  g.shape([...B.map((x) => [x, ridgeTop(q, x) - 0.12]), ...B.slice().reverse().map((x) => [x, ridgeBottom(q, r, x) + 0.11])], { f: 'field', w: 0.8, sil: false });
  g.curve(X.map((x) => [x, ridgeTop(q, x) - 0.06]), { s: 'gold', w: 1.4 });
  const span = q.edge - 0.35 - (side ? q.from + 0.4 : 0), n = side ? 5 : 3, at = side ? range(n, (i) => q.from + 0.4 + span * i / (n - 1)) : range(7, (i) => (i - 3) * span / 3);
  at.forEach((x, i) => { const y = (ridgeTop(q, x) + ridgeBottom(q, r, x)) / 2, R = (ridgeTop(q, x) - ridgeBottom(q, r, x) - 0.24) * 0.46, c = ['pink', 'gold', 'cream'][i % 3]; for (const k of [-1, 1]) g.blob([[x + k * R, y], [x + k * R * 1.7, y + R * 0.6], [x + k * R * 2.4, y + 0.02], [x + k * R * 1.7, y - R * 0.6]], { f: 'jade', w: 0.6, sil: false }); flower(g, x, y, R, c); });
}
const flower = (g, x, y, R, c) => { g.shape(range(40, (i) => { const a = i / 40 * 2 * PI, k = R * (0.86 + 0.16 * cos(a * 8)); return [x + k * cos(a), y + k * sin(a)]; }), { f: c, w: 0.8, sil: false }); g.shape(range(30, (i) => { const a = i / 30 * 2 * PI, k = R * (0.52 + 0.1 * cos(a * 6)); return [x + k * cos(a), y + k * sin(a)]; }), { f: c, w: 0.6, sil: false }); g.circle(x, y, R * 0.2, { f: 'gold', w: 0.6, sil: false }); };
const tube = (g, P, R, col) => { const up = [], dn = []; P.forEach((p, i) => { const a = P[max(0, i - 1)], b = P[min(P.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; up.push([p[0] + nx * R[i], p[1] + ny * R[i]]); dn.push([p[0] - nx * R[i], p[1] - ny * R[i]]); }); g.shape([...up, ...dn.reverse()], { f: col, w: 1 }); return up; };

/** Dragon head in its own frame, looking to the right, about 1 long. */
const dragonHead = (g, h, v, scale, flip) => g.at(h, v, { scale, flip }, () => {
  g.path([['M', -0.2, 0.1], ['C', -0.5, 0.35, -0.7, 0.4, -0.9, 0.7], ['C', -0.6, 0.62, -0.35, 0.55, -0.05, 0.28], ['Z']], { f: 'gold', w: 0.8 }); // horn
  g.blob([[-0.32, -0.3], [-0.62, -0.1], [-0.42, 0.02], [-0.6, 0.24], [-0.28, 0.2], [-0.1, 0.32], [0.16, 0.25], [0.3, 0.12], [0.56, 0.16], [0.66, 0.02], [0.46, -0.06], [0.2, -0.08], [0.42, -0.2], [0.36, -0.34], [0.05, -0.34]], { f: 'stoneLight', w: 1.1 });
  g.circle(0.12, 0.13, 0.055, { f: 'ink', w: 0.6, sil: false }).circle(0.56, 0.09, 0.025, { f: 'ink', s: 'none', sil: false }); g.curve([[0.62, 0.03], [0.82, 0.12], [0.98, -0.06]], { w: 1 }).curve([[0.2, -0.08], [0.0, -0.06], [-0.1, -0.12]], thin); g.shape([[0.1, -0.34], [0.0, -0.58], [-0.12, -0.32]], { f: 'gold', w: 0.6 });
});
function dragonFront(g, cx, k) { // strands behind the shaft are drawn first, those in front last
  const N = 220, P = range(N, (i) => [...dragonAt(i / (N - 1), k), dragonR(i / (N - 1))]), runs = []; let cur = null;
  P.forEach((p) => { const f = p[2] > 0; if (!cur || cur.f !== f) { cur = { f, p: cur ? [cur.p[cur.p.length - 1]] : [] }; runs.push(cur); } cur.p.push(p); });
  const draw = (f) => runs.filter((r) => r.f === f).reverse().forEach((r) => { const up = tube(g, r.p.map((p) => [cx + p[0], p[1]]), r.p.map((p) => p[3]), 'stoneLight'); if (f) { r.p.forEach((p, i) => { if (i % 4 === 2) g.circle(cx + p[0], p[1], p[3] * 0.5, { w: 0.5, sil: false }); }); up.forEach((p, i) => { if (i % 4 === 1 && i < up.length - 2) { const q = up[i + 2]; g.shape([p, q, [(p[0] + q[0]) / 2 + (up[i][0] - r.p[i][0] - cx) * 0.7, (p[1] + q[1]) / 2 + (up[i][1] - r.p[i][1]) * 0.7]], { f: 'jade', w: 0.5 }); } }); } });
  return { back: () => draw(false), front: () => { draw(true); dragonHead(g, cx + k * D.dragon.head[0], D.dragon.head[1], 0.42, k > 0); } };
}
const guardian = (g) => { for (const q of GUARD) { const o = { s: q.s ?? 'none', w: (q.w ?? 1) * 0.62, sil: false, ...(q.f ? { f: q.f } : {}) }; q.k === 'circle' ? g.circle(...q.p[0], q.r, o) : g[q.k](q.p, o); } };
const lotus = (g, x, y0, y1, r) => { g.shape([[x - r * 0.5, y1], [x + r * 0.5, y1], [x + r * 0.45, y0 + 0.2], [x - r * 0.45, y0 + 0.2]], { f: 'red', w: 0.9 }); g.rect(x - r * 0.7, y0 + 0.2, x + r * 0.7, y0 + 0.25, { f: 'gold', w: 0.7 }); g.shape([[x - r * 0.6, y0 + 0.2], [x + r * 0.6, y0 + 0.2], [x + r, y0 + 0.12], [x + r * 0.5, y0 + 0.04], [x, y0], [x - r * 0.5, y0 + 0.04], [x - r, y0 + 0.12]], { f: 'pink', w: 0.8 }); for (const k of [-0.35, 0, 0.35]) g.line([[x + r * k, y0 + 0.19], [x + r * k * 1.4, y0 + 0.05]], { w: 0.6 }); };
const lantern = (g, x, y, r, hang) => { g.line([[x, hang], [x, y + r]], { s: 'gold', w: 1.4 }); g.line([[x, y - r * 0.9], [x, y - r * 2]], { s: 'gold', t: r * 0.22 }); g.ellipse(x, y, r, r * 0.86, { f: 'lantern', w: 1.1 }); for (const k of [0.3, 0.62, 0.88]) for (const s of [-1, 1]) g.curve([[x, y + r * 0.84], [x + s * r * k, y], [x, y - r * 0.84]], { s: 'red', w: 0.7 }); for (const s of [-1, 1]) g.rect(x - r * 0.42, y + s * r * 0.78 - 0.02, x + r * 0.42, y + s * r * 0.95, { f: 'gold', w: 0.8 }); };
const octa = (x, y, r) => range(8, (i) => [x + r * cos((i + 0.5) * PI / 4), y + r * sin((i + 0.5) * PI / 4)]);
function brackets(g, x, y0, y1, w) { // one bracket set seen from the front: three widening tiers
  const h = (y1 - y0) / 3; for (let i = 0; i < 3; i++) { const y = y0 + h * i, W = w * (0.42 + 0.29 * i); g.path([['M', x - W, y + h], ['L', x + W, y + h], ['L', x + W, y + h * 0.72], ['Q', x + W * 0.8, y + h * 0.3, x + W * 0.35, y + h * 0.3], ['L', x - W * 0.35, y + h * 0.3], ['Q', x - W * 0.8, y + h * 0.3, x - W, y + h * 0.72], ['Z']], { f: i % 2 ? 'ink' : 'red', w: 0.8 }); for (const k of i ? [-1, 0, 1] : [0]) g.shape([[x + k * W * 0.86 - 0.05, y], [x + k * W * 0.86 + 0.05, y], [x + k * W * 0.86 + 0.075, y + h * 0.34], [x + k * W * 0.86 - 0.075, y + h * 0.34]], { f: 'gold', w: 0.6 }); }
}
const joints = (g, x0, x1, y0, y1, dx, dy, o) => { for (let y = y0 + dy, i = 0; y < y1 - 1e-3; y += dy, i++) g.line([[x0, y], [x1, y]], o); for (let y = y0, i = 0; y < y1 - 1e-3; y += dy, i++) for (let x = x0 + dx * (i % 2 ? 0.5 : 1); x < x1 - 1e-3; x += dx) g.line([[x, y], [x, min(y1, y + dy)]], o); };

export default defineSheet({
  id: 'temple', title: '燕尾脊廟門　三川殿', sub: '閩南式廟宇前殿　·　三開間　·　脊尾高 8.5 m　·　屋面寬 11.5 m、深 7.4 m', unit: 'm', grid: 1, layout: 'tall',
  bounds: { x: [-6.4, 6.4], y: [0, 8.5], z: [-4.0, 6.0] },
  palette: [
    { key: 'tile', name: '筒瓦 橘紅釉', hex: '#c8552a' }, { key: 'tileLight', name: '瓦當、滴水', hex: '#de7a42' }, { key: 'cream', name: '脊線 灰泥白', hex: '#ece2c8' }, { key: 'field', name: '脊堵 底色', hex: '#1f5e6b' },
    { key: 'pink', name: '剪黏 牡丹', hex: '#d9617a' }, { key: 'jade', name: '剪黏 枝葉', hex: '#3f8f63' }, { key: 'gold', name: '安金', hex: '#d3a03c' }, { key: 'red', name: '木作 暗紅', hex: '#7d1f1c' }, { key: 'ink', name: '木作 黑', hex: '#26211f' },
    { key: 'lantern', name: '燈籠', hex: '#d3281f' }, { key: 'brick', name: '紅磚牆', hex: '#a8503a' }, { key: 'stone', name: '花崗石', hex: '#bdb6a8' }, { key: 'stoneLight', name: '龍柱 青斗石', hex: '#a9b3a2' }, { key: 'dark', name: '石柱 深灰', hex: '#6d736d' },
  ],
  notes: ['屋面只有一個函式 y = f(x, z)：順坡下凹、兩端起翹，瓦、簷、脊、山牆全部由它取點', '中港屋頂抬高約 70 公分，正脊斷成三段，是為三川脊', '脊尾超出屋簷後一分為二，前後張開，尖端全圖最高', '開間表一列生成一間：樑、斗栱、吊筒、燈籠、牆', '顏色集中在脊上；牆身只用暗紅、黑、石色', '第二焦點是中央一對龍柱：龍身繞柱兩圈半，龍首在前'],
  views: {
    front(g) {
      const P = D.plinth, C = D.court, W = D.wall, O = D.door, K = D.columns;
      g.rect(-C.x, 0, C.x, C.y, { f: 'stone' }); g.rect(-P.x, C.y, P.x, P.y, { f: 'stone', w: 1.4 }); g.rect(-P.x - 0.06, P.y - 0.13, P.x + 0.06, P.y, { f: 'stone', w: 1 }, 0.03);
      g.mirror(() => { for (const x of [2.2, 3.35, 4.5]) g.rect(x, 0.2, x + 1.0, 0.45, { s: 'dark', w: 0.9, sil: false }, 0.05).curve([[x + 0.15, 0.27], [x + 0.35, 0.39], [x + 0.5, 0.29], [x + 0.65, 0.39], [x + 0.85, 0.27]], { s: 'dark', w: 0.8 }); });
      // walls and porch, inside to outside
      g.rect(-W.x, P.y, W.x, 5.0, { f: 'ink', w: 0.8 }); g.rect(-1.95, P.y, 1.95, 4.0, { f: 'red', w: 0.8 });
      g.mirror(() => {
        g.rect(1.95, P.y, W.x, 3.5, { f: 'brick', w: 0.9 }); joints(g, 2.1, W.x, P.y + W.dado, 3.4, 0.3, 0.12, { s: '#7c3626', w: 0.4 }); g.rect(1.95, P.y, W.x, P.y + W.dado, { f: 'stone', w: 1 }); g.rect(2.3, P.y + 0.14, W.x - 0.35, P.y + W.dado - 0.12, { s: 'dark', w: 0.8 }, 0.05);
        g.shape(octa(D.octagon.x, D.octagon.y, D.octagon.r + 0.12), { f: 'stone', w: 1.2 }).shape(octa(D.octagon.x, D.octagon.y, D.octagon.r - 0.02), { f: 'ink', w: 1 }); for (let i = -2; i <= 2; i++) { const h = min(D.octagon.r * 0.92, D.octagon.r * 1.32 - abs(i) * 0.2) - 0.02; g.line([[D.octagon.x + i * 0.2, D.octagon.y - h], [D.octagon.x + i * 0.2, D.octagon.y + h]], { s: 'jade', t: 0.075 }); }
        g.rect(W.x, P.y, W.x + W.t, 4.45, { f: 'brick', w: 1.2 }); g.rect(W.x, P.y, W.x + W.t, P.y + W.dado, { f: 'stone', w: 1 }); g.rect(W.x - 0.04, 3.7, W.x + W.t + 0.04, 3.95, { f: 'field', w: 0.9 }); g.shape([[W.x - 0.02, 3.95], [W.x + W.t + 0.02, 3.95], [W.x + W.t + 0.26, 4.5], [W.x - 0.02, 4.5]], { f: 'cream', w: 0.9 });
        // door jamb, leaf, drum stone
        g.rect(O.w / 2, P.y, O.w / 2 + O.jamb, P.y + O.sill + O.h + 0.2, { f: 'stone', w: 1 }); g.rect(0, P.y + O.sill, O.w / 2, P.y + O.sill + O.h, { f: 'red', w: 1.2 }); g.rect(0.07, P.y + O.sill + 0.1, O.w / 2 - 0.07, P.y + O.sill + O.h - 0.1, { s: 'gold', w: 1.2 });
        g.at(O.w / 4, P.y + O.sill + 0.06, { flip: true }, () => guardian(g)); g.circle(0.12, P.y + 1.35, 0.06, { f: 'gold', w: 0.8 });
        const u = D.drum; g.rect(u.x - 0.17, P.y, u.x + 0.17, P.y + 0.3, { f: 'stone', w: 1 }); g.rect(u.x - u.t / 2, P.y + 0.28, u.x + u.t / 2, P.y + 0.28 + u.r * 2, { f: 'stoneLight', w: 1 }, 0.08); for (const k of [-1, 1]) for (const y of range(6, (i) => P.y + 0.36 + i * 0.12)) g.circle(u.x + k * u.t * 0.36, y, 0.014, { f: 'dark', s: 'none', sil: false });
      });
      g.rect(-O.w / 2 - O.jamb, P.y + O.sill + O.h, O.w / 2 + O.jamb, P.y + O.sill + O.h + 0.2, { f: 'stone', w: 1 }); g.rect(-O.w / 2, P.y, O.w / 2, P.y + O.sill, { f: 'stone', w: 1 }); for (const x of [-0.42, 0.42]) g.circle(x, P.y + O.sill + O.h + 0.1, 0.085, { f: 'gold', w: 0.9 });
      // steps
      range(D.steps.n - 1, (i) => g.rect(-D.steps.x, C.y, D.steps.x, C.y + (P.y - C.y) * (D.steps.n - 1 - i) / D.steps.n, { f: 'stone', w: 1 })); g.mirror(() => g.rect(D.steps.x, C.y, D.steps.x + 0.24, P.y - 0.02, { f: 'stone', w: 1 }, 0.04));
      // columns, dragons
      for (const k of [-1, 1]) {
        const x = k * K.x[0], o = k * K.x[1], q = dragonFront(g, x, k); q.back();
        for (const [cx, top] of [[x, 4.02], [o, 3.5]]) { g.rect(cx - K.r, P.y + K.base, cx + K.r, top, { f: 'dark', w: 1.2 }); g.path([['M', cx - 0.3, P.y], ['L', cx + 0.3, P.y], ['L', cx + 0.3, P.y + 0.1], ['Q', cx + 0.42, P.y + 0.2, cx + 0.27, P.y + K.base], ['L', cx - 0.27, P.y + K.base], ['Q', cx - 0.42, P.y + 0.2, cx - 0.3, P.y + 0.1], ['Z']], { f: 'stone', w: 1.1 }); }
        q.front(); g.rect(o - 0.15, 1.5, o + 0.15, 3.1, { f: 'ink', s: 'gold', w: 1.2 }); range(4, (i) => g.rect(o - 0.08, 2.74 - i * 0.37, o + 0.08, 2.94 - i * 0.37, { f: 'gold', s: 'none', sil: false }, 0.03));
      }
      // one pass per bay
      for (const b of D.bays) {
        const m = (b.x0 + b.x1) / 2, [y0, y1] = b.beam, r = RF[b.roof], u = roofY(r, abs(m), K.z) - 0.16;
        g.rect(b.x0 - 0.12, y0, b.x1 + 0.12, y1, { f: 'red', w: 1.2 }, 0.09); g.rect(b.x0 + 0.5, y0 + 0.08, b.x1 - 0.5, y1 - 0.08, { f: 'field', s: 'gold', w: 1, sil: false }, 0.08); g.curve(range(17, (i) => [lerp(b.x0 + 0.7, b.x1 - 0.7, i / 16), (y0 + y1) / 2 + 0.05 * sin(i * 1.6)]), { s: 'gold', w: 1 });
        for (const [x, k] of [[b.x0, 1], [b.x1, -1]]) g.path([['M', x + k * 0.2, y0], ['L', x + k * 0.85, y0], ['C', x + k * 0.75, y0 - 0.14, x + k * 0.55, y0 - 0.1, x + k * 0.5, y0 - 0.22], ['C', x + k * 0.42, y0 - 0.36, x + k * 0.26, y0 - 0.34, x + k * 0.2, y0 - 0.52], ['Z']], { f: 'gold', w: 0.9 });
        for (let i = 0; i < b.sets; i++) brackets(g, lerp(b.x0, b.x1, (i + 1) / (b.sets + 1)), y1, u, 0.34);
      }
      for (const k of [-1, 1]) { brackets(g, k * K.x[0], 4.3, 5.2, 0.34); brackets(g, k * K.x[1], 3.74, 4.6, 0.3); }
      // roofs, low to high
      g.mirror(() => { roofFront(g, RF.side); const r = RF.side, V = range(12, (i) => i / 11 * r.run * 0.93); g.shape([...V.map((z) => [r.x1 + 0.03, roofY(r, r.x1, z) + 0.2]), ...V.slice().reverse().map((z) => [r.x1 - 0.2, roofY(r, r.x1, z)])], { f: 'cream', w: 1 }); g.rect(r.x1 - 0.24, roofY(r, r.x1, r.run) - 0.16, r.x1 + 0.03, roofY(r, r.x1, r.run) + 0.34, { f: 'cream', w: 1 }, 0.05); flower(g, r.x1 - 0.1, roofY(r, r.x1, r.run) + 0.14, 0.11, 'pink'); ridgeFront(g, RG.side, r, 1); });
      roofFront(g, RF.mid); g.mirror(() => { const r = RF.mid; g.shape([[r.x1 - 0.2, roofY(r, r.x1, 0)], [r.x1 + 0.03, roofY(r, r.x1, 0) + 0.2], [r.x1 + 0.03, roofY(r, r.x1, r.run) + 0.18], [r.x1 - 0.2, roofY(r, r.x1, r.run)]], { f: 'cream', w: 1 }); g.rect(r.x1 - 0.24, roofY(r, r.x1, r.run) - 0.16, r.x1 + 0.03, roofY(r, r.x1, r.run) + 0.34, { f: 'cream', w: 1 }, 0.05); flower(g, r.x1 - 0.1, roofY(r, r.x1, r.run) + 0.14, 0.11, 'gold'); });
      ridgeFront(g, RG.mid, RF.mid, 0);
      // pearl and its two dragons on the middle ridge
      const py = RG.mid.y0; g.mirror((_, k) => { const T = range(26, (i) => { const u = i / 25; return [0.62 + u * 1.12, py + 0.13 + 0.12 * sin(u * 9 + 0.6) + 0.12 * u]; }); tube(g, T, T.map((_, i) => 0.065 * (1 - (i / 25) ** 2 * 0.8)), 'jade'); g.circle(0, 0, 0, {}); }); dragonHead(g, 0.46, py + 0.36, 0.34, true); dragonHead(g, -0.46, py + 0.36, 0.34, false);
      g.shape([[-0.16, py - 0.02], [0.16, py - 0.02], [0.09, py + 0.14], [-0.09, py + 0.14]], { f: 'gold', w: 0.8 }); g.shape([[0, py + 0.72], [0.09, py + 0.5], [0.19, py + 0.36], [0.17, py + 0.2], [0, py + 0.12], [-0.17, py + 0.2], [-0.19, py + 0.36], [-0.09, py + 0.5]], { f: 'gold', w: 0.8 }); g.circle(0, py + 0.29, 0.13, { f: 'lantern', w: 1 });
      // things that hang in front
      for (const k of [-1, 1]) { lotus(g, k * K.x[0], 5.05 - 0.95, 5.0, 0.15); lotus(g, k * K.x[1], 4.4 - 0.95, 4.35, 0.14); }
      const B = D.board; g.rect(-B.w / 2, B.y - B.h / 2, B.w / 2, B.y + B.h / 2, { f: 'gold', w: 1.2 }, 0.05).rect(-B.w / 2 + 0.09, B.y - B.h / 2 + 0.09, B.w / 2 - 0.09, B.y + B.h / 2 - 0.09, { f: 'ink', w: 0.8, sil: false }); range(4, (i) => g.rect(-0.6 + i * 0.33, B.y - 0.12, -0.39 + i * 0.33, B.y + 0.12, { f: 'gold', s: 'none', sil: false }, 0.03));
      for (const L of D.lanterns) for (const k of [-1, 1]) lantern(g, k * L.x, L.y, L.r, L.x < 1.9 ? 3.86 : 3.36);
      // lions and burner on the yard
      for (const k of [-1, 1]) g.at(k * D.lion.x, C.y, { flip: k < 0 }, () => lionFront(g)); burner(g, 0);
      g.dim([-6.4, 0], [6.4, 0], '院埕 12.8', -0.55).dim([-6.4, 0], [-6.4, 8.5], '脊尾 8.5', 0.42).dim([-1.95, 0], [1.95, 0], '明間 3.9', -1.0).dim([1.95, 0], [4.72, 0], '次間 2.77', -1.0);
      g.note([2.95, 8.22], [3.9, 8.45], '燕尾：一分為二').note([-4.0, 5.3], [-5.0, 8.0], '橘紅筒瓦，兩端起翹').note([0.1, 7.75], [0.9, 8.75], '雙龍搶珠');
    },
    side(g) {
      const P = D.plinth, C = D.court, W = D.wall, K = D.columns, S = RF.side, M = RF.mid, Z = (r, n = 40) => range(n + 1, (i) => lerp(-r.run, r.run, i / n));
      g.rect(C.z0, 0, C.z1, C.y, { f: 'stone' }); g.shape([[P.z1, C.y], ...range(D.steps.n - 1, (i) => { const y = C.y + (P.y - C.y) * (D.steps.n - 1 - i) / D.steps.n, z = P.z1 + D.steps.run * (i + 1); return [[z - D.steps.run, y], [z, y]]; }).flat(), [P.z1 + D.steps.run * 2, C.y]], { f: 'stone', w: 1 }); g.shape([[P.z1, C.y], [P.z1, P.y - 0.02], [P.z1 + 0.1, P.y - 0.02], [P.z1 + 0.74, C.y + 0.16], [P.z1 + 0.74, C.y]], { f: 'stone', w: 1 });
      g.rect(P.z0, C.y, P.z1, P.y, { f: 'stone', w: 1.4 }); g.rect(P.z0 - 0.06, P.y - 0.13, P.z1 + 0.06, P.y, { f: 'stone', w: 1 }, 0.03); for (let z = P.z0 + 0.2; z < P.z1 - 1; z += 1.28) g.rect(z, 0.2, z + 1.08, 0.45, { s: 'dark', w: 0.9 }, 0.05);
      // the dragon column stands behind the outer one: its coils show front and back
      { const N = 160, Q = range(N, (i) => { const p = dragonAt(i / (N - 1), -1); return [K.z + p[2], p[1], dragonR(i / (N - 1))]; }); for (let i = 0; i < N - 1; i += 13) { const q = Q.slice(i, i + 14); tube(g, q, q.map((p) => p[2]), 'stoneLight'); } for (let i = 3; i < N; i += 4) g.circle(Q[i][0], Q[i][1], Q[i][2] * 0.5, { w: 0.5, sil: false }); dragonHead(g, K.z + D.dragon.head[2] + 0.02, D.dragon.head[1], 0.36, false); }
      // the eave sags towards the middle, so its low part shows under the near corner
      for (const k of [-1, 1]) g.shape([...range(8, (i) => lerp(2.2, S.run, i / 7)).map((z) => [k * z, roofY(S, S.x0, z) - 0.2]), ...range(8, (i) => lerp(S.run, 2.2, i / 7)).map((z) => [k * z, roofY(S, S.x1, z) - 0.05])], { f: 'red', w: 1 });
      // under the front eave: column, bracket arms stepping out, hanging post
      g.rect(K.z - K.r, P.y + K.base, K.z + K.r, 3.8, { f: 'dark', w: 1.2 }); g.path([['M', K.z - 0.3, P.y], ['L', K.z + 0.3, P.y], ['L', K.z + 0.3, P.y + 0.1], ['Q', K.z + 0.42, P.y + 0.2, K.z + 0.27, P.y + K.base], ['L', K.z - 0.27, P.y + K.base], ['Q', K.z - 0.42, P.y + 0.2, K.z - 0.3, P.y + 0.1], ['Z']], { f: 'stone', w: 1.1 });
      g.rect(K.z - 0.14, 3.36, K.z + 0.14, 3.74, { f: 'red', w: 1 }, 0.05); g.shape([[K.z - 0.3, 4.75], [K.z - 0.2, 3.74], [K.z + 0.2, 3.74], [K.z + 0.42, 3.98], [K.z + 0.62, 4.2], [K.z + 0.75, 4.55]], { f: 'red', w: 1 }); for (const [z, y] of [[0.22, 3.86], [0.42, 4.08], [0.6, 4.3]]) g.rect(K.z + z - 0.06, y, K.z + z + 0.06, y + 0.1, { f: 'gold', w: 0.7 }); lotus(g, D.posts.z, 3.45, 4.5, 0.14); lotus(g, D.posts.z, 4.1, 5.0, 0.15);
      lantern(g, 2.9, D.lanterns[0].y, D.lanterns[0].r, 3.86); lantern(g, 2.9, D.lanterns[1].y, D.lanterns[1].r, 3.4);
      // gable wall: its top edge is the roof function
      const w0 = W.back - 0.1, w1 = W.end, T = range(41, (i) => { const z = lerp(w0, w1, i / 40); return [z, roofY(S, S.x1, z) - 0.1]; });
      g.shape([[w0, P.y], [w1, P.y], ...T.slice().reverse()], { f: 'brick', w: 1.4 }); joints(g, w0, w1, P.y + W.dado, 4.6, 0.34, 0.13, { s: '#7c3626', w: 0.4 }); g.rect(w0 - 0.03, P.y, w1 + 0.03, P.y + W.dado, { f: 'stone', w: 1 }); joints(g, w0, w1, P.y, P.y + W.dado, 0.95, 0.5, { s: 'dark', w: 0.6 });
      for (const [d, f] of [[0.44, 'field'], [0.24, 'cream'], [0.12, 'red']]) g.shape([...T.map(([z, y]) => [z, y - d]), ...T.slice().reverse().map(([z, y]) => [z, y - d + 0.16])], { f, w: 0.8 });
      g.blob([[-0.62, 5.72], [0, 5.92], [0.62, 5.72], [0.42, 5.4], [0.16, 5.32], [0, 4.98], [-0.16, 5.32], [-0.42, 5.4]], { f: 'cream', w: 1.1 }).blob([[-0.36, 5.68], [0, 5.78], [0.36, 5.68], [0.2, 5.5], [0, 5.24], [-0.2, 5.5]], { f: 'field', w: 0.8 }); flower(g, 0, 5.6, 0.11, 'gold');
      const Q = D.rose; g.circle(Q.z, Q.y, Q.r + 0.13, { f: 'stone', w: 1.2 }).circle(Q.z, Q.y, Q.r, { f: 'ink', w: 1 }); for (let i = -3; i <= 3; i++) { const h = Math.sqrt(max(0, Q.r ** 2 - (i * 0.145) ** 2)); g.line([[Q.z + i * 0.145, Q.y - h], [Q.z + i * 0.145, Q.y + h]], { s: 'jade', w: 2.2 }).line([[Q.z - h, Q.y + i * 0.145], [Q.z + h, Q.y + i * 0.145]], { s: 'jade', w: 2.2 }); } g.circle(Q.z, Q.y, 0.2, { f: 'jade', w: 1 });
      // roofs in profile: middle one behind, then the side one
      const slab = (r, x, up, dn, f) => g.shape([...Z(r).map((z) => [z, roofY(r, x, z) + up]), ...Z(r).reverse().map((z) => [z, roofY(r, x, z) - dn])], { f, w: 1.2 });
      g.shape([...Z(M).map((z) => [z, roofY(M, M.x1, z) - 0.05]), ...Z(S).reverse().map((z) => [z, roofY(S, S.x1, z)])], { f: 'field', w: 1 }); slab(M, M.x1, 0.03, 0.16, 'tile'); g.shape([...Z(M).slice(1, -1).map((z) => [z, roofY(M, M.x1, z) + 0.21]), ...Z(M).slice(1, -1).reverse().map((z) => [z, roofY(M, M.x1, z) + 0.02])], { f: 'cream', w: 1 });
      slab(S, S.x1, 0.03, 0.16, 'tile'); g.shape([...Z(S).slice(1, -1).map((z) => [z, roofY(S, S.x1, z) + 0.21]), ...Z(S).slice(1, -1).reverse().map((z) => [z, roofY(S, S.x1, z) + 0.02])], { f: 'cream', w: 1 }); g.curve(Z(S).slice(1, -1).map((z) => [z, roofY(S, S.x1, z) + 0.12]), { s: 'field', w: 2 });
      for (const [r, c] of [[M, 'gold'], [S, 'pink']]) for (const k of [-1, 1]) { const y = roofY(r, r.x1, r.run); g.rect(k * (r.run - 0.42), y + 0.06, k * (r.run + 0.02), y + 0.36, { f: 'cream', w: 1 }, 0.05); flower(g, k * (r.run - 0.2), y + 0.2, 0.12, c); g.curve(range(26, (i) => { const t = i / 25, q = 0.15 * (1 - t * 0.8), a = PI + t * 9.2; return [k * (r.run - 0.18 + q * cos(a)), y + 0.52 + q * sin(a)]; }), { s: 'gold', t: 0.035 }); g.circle(k * (r.run + 0.02), y + 0.01, 0.075, { f: 'tile', w: 0.8 }); }
      // ridges end-on with the swallowtail opened front and back
      for (const [q, r] of [[RG.mid, M], [RG.side, S]]) {
        const e = q.edge, y0 = roofY(r, e, 0) + 0.02, y1 = ridgeTop(q, e), V = range(20, (i) => i / 19), X = (v) => lerp(e, q.tip, v);
        for (const k of [-1, 1]) g.shape([...V.map((v) => [k * (fork(v) + 0.14 * (1 - v)), ridgeTop(q, X(v))]), ...V.slice().reverse().map((v) => [k * max(0, fork(v) - 0.02), ridgeTop(q, X(v)) - 0.1 * (1 - v)])], { f: 'cream', w: 1.2 });
        g.rect(-0.16, y0, 0.16, y0 + 0.12, { f: 'cream', w: 1 }).rect(-q.w / 2, y0 + 0.1, q.w / 2, y1 - 0.08, { f: 'field', w: 1 }).rect(-0.16, y1 - 0.12, 0.16, y1 + 0.02, { f: 'cream', w: 1 }, 0.03);
      }
      g.at(D.lion.z, C.y, {}, () => lionSide(g)); burner(g, D.burner.z, true);
      g.dim([-S.run, 0], [S.run, 0], '出簷 7.1', -0.55).dim([W.back, 0], [K.z, 0], '前後柱距 5.35', -1.0).note([0.3, 8.42], [1.4, 8.3], '叉口前後張開').note([2.6, 5.02], [4.2, 6.1], '順坡下凹').note([-0.85, 2.85], [-3.5, 3.9], '圓窗').note([D.posts.z + 0.1, 3.55], [4.3, 3.4], '吊筒');
    },
    top(g) {
      const C = D.court, P = D.plinth;
      g.rect(-C.x, -C.z1, C.x, -C.z0, { f: 'stone', w: 1.4 }); joints(g, -C.x, C.x, -C.z1, -C.z0, 0.92, 0.6, { s: '#8f897c', w: 0.6 }); g.rect(-P.x, -P.z1, P.x, -P.z0, { f: 'stone', w: 1.2 });
      range(D.steps.n - 1, (i) => g.rect(-D.steps.x, -P.z1 - D.steps.run * (i + 1), D.steps.x, -P.z1 - D.steps.run * i, { f: 'stone', w: 1 })); g.mirror(() => g.rect(D.steps.x, -P.z1 - 0.74, D.steps.x + 0.24, -P.z1, { f: 'stone', w: 1 }));
      const roof = (r) => { g.rect(r.x0, -r.run - 0.03, r.x1, r.run + 0.03, { f: 'tile', w: 1.2 }); for (const x of courses(r)) g.line([[x - 0.05, -r.run], [x - 0.05, r.run]], hair).line([[x + 0.05, -r.run], [x + 0.05, r.run]], hair); for (let i = 1; i < 13; i++) for (const k of [-1, 1]) g.line([[r.x0, k * r.run * i / 13], [r.x1, k * r.run * i / 13]], { ...hair, o: 0.5 }); };
      const verge = (r, x) => { for (const k of [-1, 1]) { g.rect(x - 0.23, 0, x + 0.02, k * r.run * 0.95, { f: 'cream', w: 1 }).line([[x - 0.1, 0], [x - 0.1, k * r.run * 0.85]], { s: 'field', w: 2 }); flower(g, x - 0.1, k * (r.run - 0.2), 0.15, 'pink'); } };
      const tail = (q) => { const V = range(20, (i) => i / 19); for (const k of [-1, 1]) g.shape([...V.map((v) => [lerp(q.edge, q.tip, v), k * (fork(v) + 0.14 * (1 - v))]), ...V.slice().reverse().map((v) => [lerp(q.edge, q.tip, v), k * max(0, fork(v) - 0.03)])], { f: 'cream', w: 1.1 }); };
      g.mirror(() => { roof(RF.side); verge(RF.side, RF.side.x1); g.rect(RG.side.from, -0.15, RG.side.edge, 0.15, { f: 'cream', w: 1.2 }).line([[RG.side.from, 0], [RG.side.edge, 0]], { s: 'field', w: 3 }); tail(RG.side); });
      roof(RF.mid); g.mirror(() => { verge(RF.mid, RF.mid.x1); tail(RG.mid); }); g.rect(-RG.mid.edge, -0.15, RG.mid.edge, 0.15, { f: 'cream', w: 1.2 }); g.mirror(() => g.curve(range(16, (i) => [0.4 + i * 0.09, 0.07 * sin(i * 1.1)]), { s: 'jade', t: 0.1 })); g.circle(0, 0, 0.14, { f: 'lantern', w: 1 });
      const L = D.lion; g.mirror(() => { g.rect(L.x - L.ped[0] / 2, -L.z - L.ped[2] / 2, L.x + L.ped[0] / 2, -L.z + L.ped[2] / 2, { f: 'stone', w: 1.2 }, 0.03); g.blob([[L.x, -L.z + 0.34], [L.x + 0.2, -L.z + 0.2], [L.x + 0.19, -L.z - 0.1], [L.x + 0.12, -L.z - 0.36], [L.x - 0.12, -L.z - 0.36], [L.x - 0.19, -L.z - 0.1], [L.x - 0.2, -L.z + 0.2]], { f: 'stoneLight', w: 1 }).circle(L.x, -L.z - 0.1, 0.19, { f: 'stoneLight', w: 1 }).circle(L.x, -L.z - 0.1, 0.1, { w: 0.7 }); });
      const B = D.burner; g.circle(0, -B.z, B.r, { f: 'gold', w: 1.3 }).circle(0, -B.z, B.r - 0.07, { f: 'ink', w: 1 }); g.mirror(() => g.rect(B.r - 0.06, -B.z - 0.06, B.r + 0.12, -B.z + 0.06, { f: 'gold', w: 1 }, 0.03));
      g.dim([-5.75, 3.7], [5.75, 3.7], '屋面 11.5', 0.55).dim([6.4, -6.0], [6.4, 4.0], '10.0', -0.45).note([0.5, -5.1], [2.2, -6.5], '香爐').note([-3.42, -4.8], [-5.2, -6.5], '石獅');
    },
  },
});

function lionFront(g) {
  const [w, h] = D.lion.ped, y = h; g.rect(-w / 2, 0, w / 2, h, { f: 'stone', w: 1.1 }).rect(-w / 2 - 0.03, h - 0.09, w / 2 + 0.03, h, { f: 'stone', w: 1 }, 0.02).rect(-w / 2 - 0.03, 0, w / 2 + 0.03, 0.09, { f: 'stone', w: 1 }, 0.02).rect(-w / 2 + 0.08, 0.14, w / 2 - 0.08, h - 0.14, { s: 'dark', w: 0.8 }, 0.03);
  g.blob([[-0.24, y], [-0.26, y + 0.24], [-0.16, y + 0.46], [0.16, y + 0.46], [0.26, y + 0.24], [0.24, y]], { f: 'stoneLight', w: 1.1 }); for (const k of [-1, 1]) g.blob([[k * 0.06, y], [k * 0.07, y + 0.34], [k * 0.19, y + 0.36], [k * 0.2, y]], { f: 'stoneLight', w: 0.9 }); g.circle(-0.12, y + 0.1, 0.1, { f: 'stone', w: 1 });
  g.shape(range(48, (i) => { const a = i / 48 * 2 * PI, k = 0.25 + 0.018 * cos(a * 12); return [k * cos(a), y + 0.68 + k * 1.05 * sin(a)]; }), { f: 'stoneLight', w: 1.1 }); g.blob([[-0.16, y + 0.56], [-0.17, y + 0.74], [0, y + 0.82], [0.17, y + 0.74], [0.16, y + 0.56], [0, y + 0.48]], { f: 'stoneLight', w: 1 });
  for (const k of [-1, 1]) g.circle(k * 0.08, y + 0.71, 0.032, { f: 'ink', w: 0.6, sil: false }).curve([[k * 0.03, y + 0.76], [k * 0.09, y + 0.79], [k * 0.15, y + 0.75]], { w: 1.2 }); g.blob([[-0.05, y + 0.64], [0, y + 0.67], [0.05, y + 0.64], [0, y + 0.61]], { f: 'ink', w: 0.6, sil: false }).blob([[-0.1, y + 0.58], [0, y + 0.59], [0.1, y + 0.58], [0, y + 0.51]], { f: 'lantern', w: 0.8, sil: false });
}
function lionSide(g) {
  const [, h, d] = D.lion.ped, y = h; g.rect(-d / 2, 0, d / 2, h, { f: 'stone', w: 1.1 }).rect(-d / 2 - 0.03, h - 0.09, d / 2 + 0.03, h, { f: 'stone', w: 1 }, 0.02).rect(-d / 2 - 0.03, 0, d / 2 + 0.03, 0.09, { f: 'stone', w: 1 }, 0.02).rect(-d / 2 + 0.1, 0.14, d / 2 - 0.1, h - 0.14, { s: 'dark', w: 0.8 }, 0.03);
  g.blob([[-0.34, y + 0.1], [-0.42, y + 0.34], [-0.34, y + 0.56], [-0.26, y + 0.4], [-0.24, y + 0.2]], { f: 'stoneLight', w: 1 }); g.blob([[-0.34, y], [-0.33, y + 0.24], [-0.2, y + 0.4], [-0.06, y + 0.56], [0.16, y + 0.5], [0.22, y + 0.3], [0.1, y + 0.14], [0.12, y]], { f: 'stoneLight', w: 1.1 }); g.blob([[-0.3, y], [-0.32, y + 0.18], [-0.16, y + 0.32], [0.0, y + 0.16], [0.08, y]], { f: 'stoneLight', w: 0.9 }); g.blob([[0.1, y], [0.08, y + 0.36], [0.2, y + 0.38], [0.23, y + 0.08], [0.34, y + 0.06], [0.34, y]], { f: 'stoneLight', w: 1 });
  g.shape(range(48, (i) => { const a = i / 48 * 2 * PI, k = 0.24 + 0.018 * cos(a * 12); return [0.02 + k * cos(a), y + 0.7 + k * 1.05 * sin(a)]; }), { f: 'stoneLight', w: 1.1 }); g.blob([[0.06, y + 0.86], [0.2, y + 0.87], [0.27, y + 0.8], [0.29, y + 0.74], [0.38, y + 0.735], [0.41, y + 0.67], [0.39, y + 0.61], [0.3, y + 0.6], [0.22, y + 0.585], [0.3, y + 0.545], [0.36, y + 0.54], [0.36, y + 0.48], [0.26, y + 0.44], [0.08, y + 0.5]], { f: 'stoneLight', w: 1.1 }).curve([[0.12, y + 0.8], [0.21, y + 0.83], [0.27, y + 0.79]], { w: 1.8 }).blob([[0.37, y + 0.73], [0.41, y + 0.7], [0.38, y + 0.67]], { f: 'ink', w: 0.6, sil: false }).curve([[0.1, y + 0.64], [0.16, y + 0.56], [0.12, y + 0.48]], { w: 0.9 }); g.circle(0.21, y + 0.755, 0.03, { f: 'ink', w: 0.6, sil: false });
}
function burner(g, h, side = false) {
  const { r, h: H } = D.burner, y = D.court.y; g.at(h, y, {}, () => {
    const leg = (k, w) => g.curve([[k * r * 0.72, 0.36], [k * r * 0.9, 0.26], [k * r * 0.76, 0.1], [k * r * 0.86, 0.02]], { f: 'gold', s: 'gold', t: w });
    if (side) { leg(-1, 0.1); leg(0.5, 0.1); g.rect(-0.05, 0.8, 0.05, H + 0.02, { f: 'gold', w: 1 }, 0.03); }
    else for (const k of [-1, 1]) { leg(k, 0.1); g.path([['M', k * r * 0.86, 0.78], ['C', k * r * 1.45, 0.8, k * r * 1.42, 1.06, k * r * 1.18, H + 0.02], ['L', k * r * 1.0, H], ['C', k * r * 1.2, 1.0, k * r * 1.15, 0.9, k * r * 0.86, 0.88], ['Z']], { f: 'gold', w: 1 }); }
    g.path([['M', -r * 0.5, 0.26], ['C', -r * 1.05, 0.3, -r * 1.1, 0.66, -r * 0.84, 0.74], ['L', -r, 0.84], ['L', -r, 0.92], ['L', r, 0.92], ['L', r, 0.84], ['L', r * 0.84, 0.74], ['C', r * 1.1, 0.66, r * 1.05, 0.3, r * 0.5, 0.26], ['Z']], { f: 'gold', w: 1.2 }); g.circle(0, 0.52, 0.12, { f: 'field', w: 0.9, sil: false }); g.curve([[-r * 0.8, 0.46], [-r * 0.5, 0.58], [-0.18, 0.48]], { w: 1 }).curve([[r * 0.8, 0.46], [r * 0.5, 0.58], [0.18, 0.48]], { w: 1 });
    for (const [x, t] of [[-0.05, 0.02], [0, 0], [0.05, -0.02]]) g.line([[x, 0.92], [x - t, H + 0.06]], { s: 'lantern', t: 0.012 });
  });
}
