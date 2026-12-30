// A hammerhead tower crane with a 30 m jib on a building site: sizes and the frames made of bars. No three.js here. Metres, tonnes; heights are above the ground of the site.
// The jib points along +x at rest, the building stands behind it (-z), the yard in front (+z). Slewing by th turns the jib from +x towards -z.
export const TAU = Math.PI * 2, RAD = Math.PI / 180, range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i)), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const { max, min, abs, floor, round, hypot } = Math;
export const G0 = 0.8;                                                                     // thickness of the ground the site stands on
export const SITE = { x: [-13.4, 31.4], z: [-15.4, 13.4] }, FOOT = { w: 4.4, h: 0.5 };
/** One piece of the mast. The mast stands on the foundation, N pieces high. */
export const MAST = { w: 1.6, h: 2.5, n: 8, y0: FOOT.h, r: 0.075 }; MAST.top = MAST.y0 + MAST.n * MAST.h;
/** Everything above the mast, measured from its top: the piece that does not turn, the slewing ring, the piece that turns, the tower head, both arms. */
export const HEAD = { seat: 0.8, ring: 1.0, deck: 1.8, jib: 2.0, jibTop: 3.15, top: 7.9, w: 1.5 };
export const JIB = { x0: 0.85, x1: 30.6, bay: 1.4, half: 0.62, tie: [10.65, 23.25], R: [2.7, 29.4] }; JIB.n = round((JIB.x1 - JIB.x0) / JIB.bay);
export const TAIL = { x0: -0.85, x1: -11.2, half: 0.72, tie: -8.6, winch: -5.9, blocks: [-10.75, -9.35], slab: { n: 5, t: 0.2, w: 1.24, h: 1.95 } };
export const CAGE = { w: 2.3, open: 2.75, low: 6.2, deck: 3.45, stepOut: 0.85, ram: 2.9, ramLen: 1.9, pawl: 3.55, beam: 0.15, feed: 3.05, rx: -1.3 }, LUG = { y: 0.2, step: 1.25 };
// ---------------------------------------------------------------- weights, tonnes
export const LOADS = {
  bricks: { zh: '一盤磚', t: 1.6, at: [7.2, 5.4], h: 1.25, sling: 1.5, foot: [0.62, 0.55] },
  rebar: { zh: '一捆鋼筋', t: 2.0, at: [15.4, 5.2], h: 0.62, sling: 2.0, foot: [3, 0.35] },
  bucket: { zh: '混凝土桶', t: 2.6, at: [19.0, 6.4], h: 2.15, sling: 0.5, foot: [0.75, 0.75] },
  panel: { zh: '預鑄牆板', t: 4.2, at: [8.6, 9.1], h: 2.75, sling: 1.5, foot: [1.9, 0.2] },
  piece: { zh: '塔身標準節', t: 0.9, at: [4.4, 0], h: MAST.h, sling: 0.5, foot: [0.85, 0.85] },
};
export const TROLLEY = 0.35, MOMENT = 60.9, PIVOT = 1, MAXLOAD = 5;                           // hook and trolley, tonne metres about the front of the head, tonnes
/** What may hang at radius R. The maker's chart: 5 t to 12.3 m, 0.9 t at 50 m; this curve goes through both. */
export const capacity = (R) => min(MAXLOAD, MOMENT / (R - PIVOT) - TROLLEY), moment = (Q, R) => (Q + TROLLEY) * (R - PIVOT), reach = (Q) => (Q > MAXLOAD ? 0 : min(JIB.R[1], MOMENT / (Q + TROLLEY) + PIVOT)), usage = (Q, R) => max(moment(Q, R) / MOMENT, Q / MAXLOAD);
/** Weights and middles of the top, for the balance over the mast. */
export const DEAD = [['jib', 3.1, 13], ['head and ties', 2.2, 0.6], ['tail deck', 2.0, -5.6], ['winch', 1.3, TAIL.winch], ['blocks', 5 * 1.16, (TAIL.blocks[0] + TAIL.blocks[1]) / 2], ['cab', 0.6, 1.3]], deadMoment = DEAD.reduce((a, [, w, x]) => a + w * x, 0);
/** Moment on the mast, forward positive. Empty the crane leans back, loaded it leans forward. */
export const balance = (Q, R) => deadMoment + (Q + TROLLEY) * R, balanceAt = (Q, extra = 0) => (-deadMoment - extra) / (Q + TROLLEY);
// ---------------------------------------------------------------- the building: footprint, floors
export const HOUSE = { x: [9, 27], z: [-13.4, -4.6], floor: 3.3, n: 3, slab: 0.26, cols: [[9.6, 15.2, 20.8, 26.4], [-12.8, -9, -5.2]] }; HOUSE.top = HOUSE.floor * HOUSE.n;
/** Things that stand on the top floor: from, to, height. */
export const ONTOP = [[[22.0, 24.6], [-7.9, -6.6], 0.62], [[20.45, 21.15], [-9.35, -8.65], 2.75], [[24.4, 25.6], [-11.9, -10.7], 0.55], [[16.4, 19.6], [-12.4, -11.2], 0.4]];
export const under = (x, z, p = 0) => { if (!(x > HOUSE.x[0] - p && x < HOUSE.x[1] + p && z > HOUSE.z[0] - p && z < HOUSE.z[1] + p)) return 0; let h = 0; for (const [a, b, t] of ONTOP) if (x > a[0] - p && x < a[1] + p && z > b[0] - p && z < b[1] + p) h = Math.max(h, t); return HOUSE.top + h; };
export const BOARD = { p: [-7.6, 4.3, 10.4], w: 9.4, h: 5.6, plot: { x: -3.7, y: -1.75, w: 7.6, h: 3.4 } }, plotX = (R) => BOARD.plot.x + BOARD.plot.w * R / 32, plotY = (Q) => BOARD.plot.y + BOARD.plot.h * Q / 5.6;
// ---------------------------------------------------------------- frames of bars: [from, to, radius, kind]
const S4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
/** One piece of the mast from y = 0 up: corner posts, rings, a zigzag on each side; the lugs for climbing sit on the two posts at the back. */
export function mastBars() { const w = MAST.w / 2, h = MAST.h, L = []; for (const [x, z] of S4) L.push([[x * w, 0.02, z * w], [x * w, h - 0.02, z * w], MAST.r, 'post']); for (const y of [0.12, h / 2, h - 0.12]) for (const i of range(4)) { const a = S4[i], b = S4[(i + 1) % 4]; L.push([[a[0] * w, y, a[1] * w], [b[0] * w, y, b[1] * w], 0.04, 'ring']); } for (const i of range(4)) { const a = S4[i], b = S4[(i + 1) % 4]; L.push([[a[0] * w, 0.12, a[1] * w], [b[0] * w, h / 2, b[1] * w], 0.035, 'lace'], [[b[0] * w, h / 2, b[1] * w], [a[0] * w, h - 0.12, a[1] * w], 0.035, 'lace']); } return L; }
/** Jib: two chords below, that the trolley runs on, one above. y from the mast top. */
export function jibBars() {
  const L = [], n = JIB.n, X = (i) => lerp(JIB.x0, JIB.x1, i / n), y0 = HEAD.jib, y1 = HEAD.jibTop, h = JIB.half, topAt = (i) => (i <= 0 ? lerp(y0, y1, 0.35) : i >= n - 1 ? lerp(y0, y1, i >= n ? 0.3 : 0.75) : y1); for (const s of [-1, 1]) L.push([[X(0), y0, s * h], [X(n), y0, s * h], 0.07, 'chord']); for (const i of range(n)) { const a = X(i), b = X(i + 1), m = (a + b) / 2; if (i) L.push([[a, topAt(i), 0], [b, topAt(i + 1), 0], 0.06, 'chord']); for (const s of [-1, 1]) L.push([[a, y0, s * h], [i ? a + 0.0001 : b, topAt(i || 1), 0], 0.028, 'lace'], [[b, y0, s * h], [i ? a : b, topAt(i || 1), 0], 0.028, 'lace']); L.push([[a, y0, -h], [a, y0, h], 0.03, 'lace'], [[a, y0, i % 2 ? -h : h], [b, y0, i % 2 ? h : -h], 0.024, 'lace']); void m; }
  L.push([[X(n), y0, -h], [X(n), y0, h], 0.05, 'chord'], [[X(n), y0, -h], [X(n), topAt(n), 0], 0.035, 'lace'], [[X(n), y0, h], [X(n), topAt(n), 0], 0.035, 'lace']); return L;
}
/** Tower head: four legs that meet at the top, leaning a little backwards. */
export function headBars() { const w = HEAD.w / 2, y0 = HEAD.deck, y1 = HEAD.top - 0.35, tx = -0.35, L = [], leg = ([x, z], k) => [lerp(x * w, tx + x * 0.14, k), lerp(y0, y1, k), lerp(z * w, z * 0.14, k)], K = [0, 0.2, 0.4, 0.59, 0.77, 0.92]; for (const c of S4) L.push([leg(c, 0), leg(c, 1), 0.075, 'post']); K.forEach((k, j) => { for (const i of range(4)) { const a = S4[i], b = S4[(i + 1) % 4]; if (j) L.push([leg(a, k), leg(b, k), 0.035, 'ring']); if (j < K.length - 1) L.push([leg(j % 2 ? b : a, k), leg(j % 2 ? a : b, K[j + 1]), 0.03, 'lace']); } }); return L; }
export const PEAK = [-0.35, HEAD.top], TIES = [[[PEAK[0] + 0.1, HEAD.top - 0.1], [JIB.tie[0], HEAD.jibTop + 0.1]], [[PEAK[0] + 0.1, HEAD.top + 0.02], [JIB.tie[1], HEAD.jibTop + 0.1]], [[PEAK[0] - 0.1, HEAD.top - 0.05], [TAIL.tie, HEAD.jib + 0.2]]];
/** Tail: two beams with cross pieces and a hand rail. */
export function tailBars() { const L = [], { x0, x1, half: h } = TAIL, y = HEAD.jib, n = 9, X = (i) => lerp(x0, x1, i / n); for (const s of [-1, 1]) { L.push([[x0, y, s * h], [x1, y, s * h], 0.11, 'chord']); for (const i of range(n + 1)) L.push([[X(i), y, s * h], [X(i), y + 1.1, s * h], 0.022, 'rail']); for (const q of [0.55, 1.1]) L.push([[x0, y + q, s * h], [x1, y + q, s * h], 0.022, 'rail']); } for (const i of range(n + 1)) L.push([[X(i), y, -h], [X(i), y, h], 0.05, 'chord']); for (const q of [0.55, 1.1]) L.push([[x1, y + q, -h], [x1, y + q, h], 0.022, 'rail']); return L; }
/** Climbing cage round the top of the mast. y from the mast top, downwards. The side towards the jib (+x) is open above. */
export function cageBars() { const w = CAGE.w / 2, L = [], ys = [-CAGE.low, -5.1, -4.15, -CAGE.open - 0.35], up = [-CAGE.open - 0.35, -1.45, -0.12]; for (const [x, z] of S4) L.push([[x * w, -CAGE.low, z * w], [x * w, 0, z * w], 0.075, 'post']); for (const y of ys) for (const i of range(4)) { const a = S4[i], b = S4[(i + 1) % 4]; L.push([[a[0] * w, y, a[1] * w], [b[0] * w, y, b[1] * w], 0.05, 'ring']); } for (const j of range(3)) for (const i of range(4)) { const a = S4[i], b = S4[(i + 1) % 4], q = (i + j) % 2; L.push([[(q ? a : b)[0] * w, ys[j], (q ? a : b)[1] * w], [(q ? b : a)[0] * w, ys[j + 1], (q ? b : a)[1] * w], 0.035, 'lace']); } for (const j of range(2)) for (const i of range(4)) { const a = S4[i], b = S4[(i + 1) % 4]; if (a[0] + b[0] > 1) continue; const q = (i + j) % 2; L.push([[a[0] * w, up[j + 1], a[1] * w], [b[0] * w, up[j + 1], b[1] * w], 0.045, 'ring'], [[(q ? a : b)[0] * w, up[j], (q ? a : b)[1] * w], [(q ? b : a)[0] * w, up[j + 1], (q ? b : a)[1] * w], 0.032, 'lace']); } return L; }
void abs; void floor; void hypot;
