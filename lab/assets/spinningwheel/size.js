// Saxony spinning wheel, 1 = one centimetre. No three.js here: sizes, the treadle linkage, the drive band, and the sums of twist and winding on.
// x: along the bench (wheel on the right), y: up, z: towards the spinner. Wheel, flyer and bobbin all turn about z.
export const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i)), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const { sin, cos, atan2, hypot, PI, sqrt, asin, acos, floor, max, min, abs } = Math;

export const D = {
  hub: [14, 63], wheel: { R: 28, groove: 27, rimIn: 23.6, z: 2.3, tracks: [0.85, -0.85] },   // 56 cm wheel, two grooves
  bench: { x0: -39, x1: 32, y: 36, slope: 0.115, w: 9, t: 4.2 },                              // half width, thickness; higher at the flyer
  post: { z: 6.6, r: 1.55 }, crank: { r: 3.2, z: -11.4 }, foot: { py: 8.4, pz: 14.4, L: 27.4, x: 14, board: 1 },
  flyer: { x: -31, y: 69, tip: 24.5, front: 21.2, eye: 18.2, crotch: 15.2, arm0: 14.4, arm1: 1.5, R: 6.6, back: -5.4, hole: 0.5, tube: 0.95, shaft: 0.42 },
  bobbin: { z0: 1.7, z1: 13.2, core: 1.35, flange: 4.4, whorl: 1.93, wz: 0.62 }, whorl: { r: [3.6, 2.7], z: [-0.62, -1.98] },   // 54 cm : 7.2, 5.4 and 3.86 cm
  cord: 0.13, yarn: 0.2, hooks: 10, layers: 5, pack: 0.36,
};
/** Height of the bench top at x. */
export const benchY = (x) => D.bench.y - D.bench.slope * (x + 4);
export const RATIO = D.whorl.r.map((r) => D.wheel.groove / r), LEAD = D.wheel.groove / D.bobbin.whorl;   // 7.5, 10 and 14 to one

// ---------------------------------------------------------------- treadle: crank pin over the footman to the far end of the board
/** Crank angle a (0 = straight up, clockwise seen from the spinner) → pin, end of the board, tilt of the board. */
export const crankPin = (a) => [D.hub[0] + D.crank.r * sin(a), D.hub[1] + D.crank.r * cos(a), D.crank.z];
export const boardEnd = (f) => [D.foot.x, D.foot.py + D.foot.L * sin(f), D.foot.pz - D.foot.L * cos(f)];
export const ROD = (() => { const p = crankPin(PI / 2), q = boardEnd(0); return hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); })();
export function treadle(a) { const p = crankPin(a); let lo = -0.35, hi = 0.35; const g = (f) => { const q = boardEnd(f); return hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) - ROD; }; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (g(m) > 0) lo = m; else hi = m; } return (lo + hi) / 2; }

// ---------------------------------------------------------------- band: one cord, twice round the wheel, once round each small pulley
/** Straight runs between the wheel (R at hub) and a small pulley r at c, both turning the same way: [on the wheel, on the pulley] above and below, with contact angles. */
export function tangents(c, r) {
  const dx = c[0] - D.hub[0], dy = c[1] - D.hub[1], L = hypot(dx, dy), b = atan2(dy, dx), k = acos((D.wheel.groove - r) / L), out = {};
  for (const [n, s] of [['up', -1], ['down', 1]]) { const a = b + s * k; out[n] = { a, w: [D.hub[0] + D.wheel.groove * cos(a), D.hub[1] + D.wheel.groove * sin(a)], p: [c[0] + r * cos(a), c[1] + r * sin(a)] }; }
  return out;
}
export const bandLength = (c, r) => { const t = tangents(c, r), run = hypot(t.up.w[0] - t.up.p[0], t.up.w[1] - t.up.p[1]), wrapP = abs(t.up.a - t.down.a), wrapW = TAU - wrapP; return 2 * run + D.wheel.groove * wrapW + r * wrapP; };
const FL = [D.flyer.x, D.flyer.y], whole = (dx, g) => { const c = [FL[0] + dx, FL[1] - dx * D.bench.slope]; return bandLength(c, D.whorl.r[g]) + bandLength(c, D.bobbin.whorl); };
/** The cord does not stretch: on the smaller groove the whole head has to move away from the wheel by this much (along the bench). */
export const HEAD = [0, (() => { const L = whole(0, 0); let a = -4, b = 0; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (whole(m, 1) > L) a = m; else b = m; } return (a + b) / 2; })()];
export const CORD = whole(0, 0);

// ---------------------------------------------------------------- yarn
export const LEN = { near: 10, far: 46 };                    // yarn between orifice and hand, cm
export const DRAW = LEN.far - LEN.near;
/** Angle of the fibres on the outside of a yarn with n turns per cm. */
export const twistAngle = (n) => Math.atan(TAU * D.yarn * n) / RAD;
export const layerR = (k) => D.bobbin.core + D.yarn + k * D.pack, WRAPS = 3;       // three wraps under every hook
export const ZONES = range(D.hooks, (i) => D.bobbin.z1 - 0.55 - (i + 0.5) * (D.bobbin.z1 - D.bobbin.z0 - 1.1) / D.hooks);
export const zoneLen = (k) => WRAPS * TAU * layerR(k), CAPACITY = range(D.layers, (k) => D.hooks * zoneLen(k)).reduce((a, b) => a + b, 0);
/** How far the bobbin has been filled: s cm wound on → layer, hook, part of that hook. */
export function filled(s) { let left = clamp(s, 0, CAPACITY - 1e-6); for (let k = 0; k < D.layers; k++) { const z = zoneLen(k); if (left < z * D.hooks) { const i = floor(left / z); return { layer: k, hook: k % 2 ? D.hooks - 1 - i : i, n: k * D.hooks + i, part: left / z - i }; } left -= z * D.hooks; } return { layer: D.layers - 1, hook: 0, n: D.layers * D.hooks - 1, part: 1 }; }
export const at = (k, i) => (k % 2 ? D.hooks - 1 - i : i);

/** One draw and one winding on, with the wheel at an even speed. w turns of the wheel, ratio g, draw cm drafted; `hold` part of the time the yarn is held.
 *  Returns length, turns of twist and extra turns of the bobbin at u = 0…1; the twist left in the short end is the same at both ends. */
export function cycle({ w = 2, g = 0, draw = DRAW, hold = 0.62, r = layerR(1), near = LEN.near }) {
  const N = 400, L = (u) => (u < hold ? near + draw * smooth(0, 1, lerp(0.0, 1, u / hold)) : near + draw * (1 - smooth(0, 1, (u - hold) / (1 - hold)))), rate = w * RATIO[g];
  let T0 = 4; let out = null; for (let pass = 0; pass < 60; pass++) { let T = T0; out = [[L(0), T]]; for (let i = 1; i <= N; i++) { const a = L((i - 1) / N), b = L(i / N); T += rate / N; if (b < a) T -= T / a * (a - b); out.push([b, T]); } T0 = T; }
  const wound = (u) => (u < hold ? 0 : (near + draw - L(u))), turns = draw / (TAU * r);
  return { L, turns, spun: rate / draw, at: (u) => { const x = clamp(u) * N, i = min(N - 1, floor(x)), f = x - i; return { L: lerp(out[i][0], out[i + 1][0], f), T: lerp(out[i][1], out[i + 1][1], f), extra: wound(u) / (TAU * r), wound: wound(u) }; } };
}
/** What the yarn does at n turns per cm. */
export const FEEL = { weak: 0.16, low: 0.3, high: 0.62, snarl: 0.95 };
export const feel = (n) => (n < FEEL.weak ? 'break' : n < FEEL.low ? 'soft' : n <= FEEL.high ? 'good' : n < FEEL.snarl ? 'hard' : 'snarl');
