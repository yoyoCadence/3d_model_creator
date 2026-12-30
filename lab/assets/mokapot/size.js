// Sizes of the moka pot, the burner and the cup, millimetres. No three.js. The pot has its own frame: y = 0 under its foot, spout towards -x, handle towards +x. Cut plane: z = 0.
export const { PI, sin, cos, abs, min, max, hypot, sqrt } = Math, TAU = PI * 2, RAD = PI / 180;
export const D = {
  facets: 10, height: 160, foot: 45,                                  // foot: half the width over the flats
  stove: { w: 172, y0: 7, y1: 46, r: 24, bowl: 63, burner: 23, head: 54, top: 64, knob: [0, 26.5, 86], knobR: 13 },
  cup: { at: [-150, 0, 0], r: 32, h: 50, y0: 5.5, saucer: 50 },
  board: { at: [-152, 0, -80], w: 116, h: 62, y0: 40, base: [92, 13, 34], r: 25, dx: 28.5, sweep: 135 * RAD, temp: [0, 150], bar: [0, 3.5] },   // two dials: water temperature and pressure
  thread: { pitch: 3, turns: 2.25, y0: 54.6, male: [32.2, 33.5], female: [34.1, 32.75] },
  valve: { y: 37, r: 4, ball: 2.3, bore: 1.7, lift: 1.5 },
  slot: { y0: 109, y1: 115, half: 1.75, up: 52 * RAD },               // the two windows of the column, and how steeply they throw
};
/** Closed outlines [radius, y, facet share], turned about the axis. Outer points are measured to the flats. */
const f = (r, y) => [r, y, 1], o = (r, y) => [r, y, 0];
export const AX = 0.02;
export const BOILER = [o(AX, 1), o(37, 1), f(40.6, 0.1), f(42.8, 0), f(44.2, 0.8), f(44.9, 2.4), f(45, 5), f(44.2, 14), f(41.4, 32), f(39.2, 44.5), f(38.5, 48), f(37.6, 50.2), f(36.2, 51.6), o(33.4, 52.2), o(32.2, 52.8), o(32.2, 65.2), o(31.6, 66), o(29.8, 66), o(29.2, 65.4), o(29.2, 54), o(30, 51.4), o(32.4, 48.6), o(34.4, 45.6), o(36.2, 40), o(41, 9), o(40.4, 5.6), o(38, 3.6), o(35, 3), o(AX, 3)];
export const FUNNEL = [o(27.9, 45), o(28.2, 64.8), o(28.6, 65.6), o(28.95, 66.02), o(32.3, 66.02), o(32.3, 66.98), o(28, 66.98), o(27.2, 66.2), o(27, 45.4), o(25.2, 44.3), o(7.4, 34.9), o(5.1, 33.4), o(4.5, 31.4), o(4.5, 6.5), o(5.4, 6.5), o(5.4, 31), o(6, 32.6), o(8, 34), o(26, 43.6)];
export const GASKET = [o(25.4, 67), o(32.4, 67), o(32.6, 67.3), o(32.6, 70.1), o(32.4, 70.38), o(25.4, 70.38), o(25, 70), o(25, 67.4)];
export const TOP = [f(37.5, 53.2), f(38.3, 54), f(38.5, 56), f(38.1, 63), f(36.9, 71), f(36.7, 75), f(37.3, 81), f(39.4, 92), f(43.4, 109), f(46.4, 122.6), f(47, 125.6), f(46.9, 127), f(46.2, 127.8), f(45, 127.8), o(44.3, 126.8), o(43.8, 124), o(40.8, 110), o(37, 93.4), o(34.6, 82.6), o(33, 78.6), o(30.4, 76.6), o(27, 76), o(13, 76.6), o(9.6, 78.4), o(9, 80), o(3.5, 80), o(4.4, 78.4), o(7.2, 76.6), o(23.6, 73.4), o(25.2, 72.6), o(25.6, 71.2), o(29, 71.2), o(29, 70.4), o(34, 70.4), o(34.1, 69.8), o(34.1, 54.4), o(34.9, 53.2)];
export const COLUMN = { low: [o(9, 80), o(8, 88), o(6.9, 100), o(6.2, 109), o(3.2, 109), o(3.4, 88), o(3.5, 80)], mid: [o(6.2, 109), o(5.9, 115), o(3.1, 115), o(3.2, 109)], cap: [o(5.9, 115), o(5.9, 117), o(5.3, 118.8), o(3.4, 120), o(AX, 120.4), o(AX, 117.8), o(2.4, 117.4), o(3.1, 115)] };
export const PLATE = { r: 28.4, y: 70.4, t: 0.78 }, SIEVE = { r: 27, y: 45, t: 0.8 }, BED = { r: 26.95, y0: 45.8, y1: 66.4 };
/** The spout: how much further out the rim runs at angle a (0 = +x) and height y. */
export const spout = (a, y) => { let d = abs(((a - PI) % TAU + TAU + PI) % TAU - PI) / (25 * RAD); if (d >= 1) return 0; const h = max(0, (y - 98) / 29.8); return 13.5 * h ** 1.7 * (1 - d) ** 1.35 * (1 + 0.35 * d); };
/** Middle line and half thickness of the wooden grip and of the ear of the cup (x, y), used by the drawing and by the model. */
export const GRIP = { path: [[47, 114, 0], [58, 117.6, 0], [71, 117, 0], [81.5, 109, 0], [86, 96, 0], [85.5, 82, 0], [82, 68, 0]], from: 61, half: (t) => 4.7 * (0.94 + 0.12 * sin(t * PI) + 0.1 * t) }, EAR = [[32, 41.4, 0], [35, 43.6, 0], [42, 40, 0], [44, 32.4, 0], [40, 24.4, 0], [31, 19, 0], [26, 17.6, 0]];
/** Radius to the flats -> radius at angle a; share 0 = round. A flat faces +x and -x. */
export const facet = (a, share = 1) => { if (!share) return 1; const w = TAU / D.facets, q = abs(((a + w / 2) % w + w) % w - w / 2); return 1 + share * (1 / cos(min(q, w / 2 - 0.9 * RAD)) - 1); };
/** Radius of a closed outline's inside (or any run of its points) at height y. */
const run = (pts) => (y) => { const p = pts[0][1] < pts.at(-1)[1] ? pts : pts.slice().reverse(); if (y <= p[0][1]) return p[0][0]; for (let i = 1; i < p.length; i++) if (y <= p[i][1]) { const [a, b] = [p[i - 1], p[i]]; return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] || 1); } return p.at(-1)[0]; };
export const inBoiler = run(BOILER.slice(18).filter(([r]) => r > 1)), inTop = run(TOP.slice(14, 22)), funnelOut = run([...FUNNEL.slice(14, 18).filter(([, y]) => y >= 6.5), FUNNEL[18], FUNNEL[0], FUNNEL[1]].sort((a, b) => a[1] - b[1])), columnOut = run([[13, 76.6], [9.6, 78.4], [9, 80], ...COLUMN.low.slice(1, 4), COLUMN.mid[1]]);
const sum = (fn, a, b, n = 400) => { let s = 0; for (let i = 0; i < n; i++) s += fn(a + (b - a) * (i + 0.5) / n); return s * (b - a) / n / 1000; };   // mm³ -> ml
export const STEM = 6.5, RIM = 66, FLOOR = 76;
const water = (y) => PI * (inBoiler(y) ** 2 - (y > STEM ? funnelOut(y) ** 2 : 0)), cupful = (y) => PI * (inTop(y) ** 2 - columnOut(y) ** 2);
/** Volume (ml) below height y, as a table that can be read both ways. */
const table = (fn, y0, y1, n = 240) => { const t = [[y0, 0]]; for (let i = 1; i <= n; i++) { const a = y0 + (y1 - y0) * (i - 1) / n, b = y0 + (y1 - y0) * i / n; t.push([b, t.at(-1)[1] + sum(fn, a, b, 8)]); } const look = (k, x) => { if (x <= t[0][k]) return t[0][1 - k]; let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m][k] <= x) lo = m; else hi = m; } const [a, b] = [t[lo], t[hi]]; return a[1 - k] + (b[1 - k] - a[1 - k]) * min(1, (x - a[k]) / (b[k] - a[k])); }; return { ml: (y) => look(0, y), y: (v) => look(1, v), all: t[n][1] }; };
export const TANK = table(water, 3, 65.9), JUG = table(cupful, FLOOR, 127);
export const VOL = { tank: TANK.all, fill: 130, below: TANK.ml(STEM), stem: PI * 4.5 ** 2 * 25 / 1000, cone: sum((y) => PI * run(FUNNEL.slice(8, 13))(y) ** 2, 31.4, 45.4), bed: PI * BED.r ** 2 * (BED.y1 - BED.y0) / 1000, dome: 6.5, column: sum(() => PI * 3.3 ** 2, 80, 109) };
/** Inside of the cup. */
export const cupIn = (y) => { const c = D.cup, u = min(1, max(0, (y - c.y0 - 3) / (c.h - c.y0 - 3))); return 17 + (c.r - 2.2 - 17) * u ** 0.48; };
export const CUP = table((y) => PI * cupIn(y) ** 2, D.cup.y0 + 3, D.cup.h);
/** Where the spout lets go, in the frame of the pot. */
export const LIP = [-(46.4 + spout(PI, 127.8)), 127.6];
/** Coffee (ml) that stays in the top when the pot is tilted by t (radians) towards the spout: what lies under a level plane through the lip. */
export const KEEPS = (() => { const n = 36, T = [], pts = []; for (let y = FLOOR + 1; y < 127.5; y += 2) for (let x = -58; x < 46; x += 2) for (let z = 1; z < 46; z += 2) { const r = hypot(x, z), a = Math.atan2(z, x); if (r < inTop(y) + spout(a, y) && r > columnOut(y)) pts.push([x - LIP[0], y - LIP[1]]); } for (let i = 0; i <= n; i++) { const t = i / n * 100 * RAD, s = sin(t), c = cos(t); let k = 0; for (const [x, y] of pts) if (x * s + y * c < 0) k++; T.push([t, k * 16 / 1000]); } return T; })();
/** Tilt at which v ml are left. */
export const tiltFor = (v) => { for (let i = 1; i < KEEPS.length; i++) if (KEEPS[i][1] <= v) { const [a, b] = [KEEPS[i - 1], KEEPS[i]]; return a[0] + (b[0] - a[0]) * (a[1] - v) / max(1e-6, a[1] - b[1]); } return KEEPS.at(-1)[0]; };
