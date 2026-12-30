// Sizes of the plant in millimetres, and the shape of a trap in every state between open and sealed. No three.js here.
import { TAU, RAD, lerp, clamp, smooth, range } from '../../kit/geo.js';
export { TAU, RAD, lerp, clamp, smooth, range };
const { sin, cos, abs, hypot, PI, max, min } = Math;

export const D = {
  saucer: { r: 53, h: 11, wall: 2.2, floor: 2.4, water: 6.2 },
  pot: { y0: 2.4, y1: 64, r0: 27.5, r1: 36, rim: { y: 50.5, r: 40.5, r0: 38.6 }, wall: 3.6, hole: 6 },
  soil: { y: 57, dome: 4 },
  bulb: { r: 8.5, y0: 38, y1: 57.5 },
  tag: { w: 17, h: 58, t: 1, x: -25, z: 1, y: 34 },
};

// ---------------------------------------------------------------- a trap, for one lobe, side +1 or -1
// Along the midrib runs s (0 at the stalk, 1 at the tip); from the midrib to the edge runs w (0 to 1). Everything is measured on the inner face.
export const TRAP = { rib: 30, lobe: 20, fan: 64, bow: 26, teeth: 17, tooth: 7.6, hinge: 0.55, thick: [1.15, 0.55], hairs: [[0.32, 0.42], [0.68, 0.42], [0.5, 0.64]], hair: 2 };
/** s from an even parameter q: the ends of the midrib get more lines, so that the rounded corners come out smooth. */
export const along = (q) => (1 - cos(PI * clamp(q))) / 2;
/** How far the lobe reaches at s, as a part of its largest width. */
export const reach = (s) => max(0.035, (1 - min(1, abs(2 * s - 1)) ** 2.7) ** 0.5);
export const thick = (s, w) => lerp(...TRAP.thick, w ** 0.7) * lerp(0.6, 1, min(1, reach(s) * 2));

// A line from midrib to edge is an arc: it leaves the midrib leaning out by `lean`, turns by `turn` on its way, and by `lip` in its last quarter.
// open: the lobe bends outwards (inner face bulging) · cage: it bends inwards, edges 2 to 3 mm apart, teeth crossed · sealed: the edges lie flat on each other
export const OPEN = { lean: 17, turn: 42, lip: 0, tooth: -4 }, CAGE = { turn: -88, lip: 0, tooth: 2 }, SEAL = { turn: -112, lip: 57, tooth: 24 };
const STEPS = 28, G = range(STEPS + 1, (i) => smooth(0.7, 1, i / STEPS));
const across = (a, n = STEPS) => { let x = 0; for (let i = 0; i < n; i++) { const w = (i + 0.5) / STEPS; x += sin((a.lean + a.turn * w + a.lip * (G[i] + G[i + 1]) / 2) * RAD); } return x / STEPS; };
/** The lean that brings the edge to x = goal (as a part of the width). */
const leanFor = (a, goal) => { let lo = 0, hi = 100; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (across({ ...a, lean: m }) < goal) lo = m; else hi = m; } return (lo + hi) / 2; };
CAGE.lean = leanFor(CAGE, 0.06);
const tilt = (s) => (s - 0.5) * TRAP.fan * RAD, hinge = (s) => max(0.16, TRAP.hinge * reach(s));
const sealLean = (() => { const n = 60, t = range(n + 1, (i) => { const s = i / n; return leanFor(SEAL, (0.08 - hinge(s)) / (TRAP.lobe * reach(s) * cos(tilt(s)))); }); return (s) => { const x = clamp(s) * n, i = min(n - 1, Math.floor(x)); return lerp(t[i], t[i + 1], x - i); }; })();
/** state: 0 open, 1 cage, 2 sealed; anything between. */
export function bend(state, s) {
  const c = clamp(state), k = clamp(state - 1), mix = (n) => lerp(lerp(OPEN[n], CAGE[n], c), SEAL[n], k);
  return { lean: lerp(lerp(OPEN.lean, CAGE.lean, c), sealLean(s), k), turn: mix('turn'), lip: mix('lip'), tooth: mix('tooth') };
}
/** Midrib: a gentle bow, hollow side up. [along, up] and its slope. */
export const rib = (s) => { const b = TRAP.bow * RAD, R = TRAP.rib / b, a = (s - 0.5) * b, a0 = -0.5 * b; return { a: R * (sin(a) - sin(a0)), u: -R * (cos(a) - cos(a0)), slope: a }; };
/** The line across the lobe at s: a function of w that gives [out, up] and the angle there, as parts of the width. */
export function line(state, s) {
  const b = bend(state, s), X = [0], U = [0]; for (let i = 0; i < STEPS; i++) { const w = (i + 0.5) / STEPS, t = (b.lean + b.turn * w + b.lip * (G[i] + G[i + 1]) / 2) * RAD; X.push(X[i] + sin(t) / STEPS); U.push(U[i] + cos(t) / STEPS); }
  return Object.assign((w) => { const f = clamp(w) * STEPS, i = min(STEPS - 1, Math.floor(f)), k = f - i; return [lerp(X[i], X[i + 1], k), lerp(U[i], U[i + 1], k), (b.lean + b.turn * w + b.lip * smooth(0.7, 1, w)) * RAD]; }, { b });
}
/** Point of the inner face in the trap's own frame: x across, y up (the way it opens), z along the midrib. */
export function point(state, s, w, side = 1, l = line(state, s), scale = 1) {
  const r = rib(s), [x, u] = l(w), L = TRAP.lobe * reach(s), t = tilt(s), c = cos(t), k = sin(t), cs = cos(r.slope), sn = sin(r.slope), up = c * u * L, on = k * w * L * 0.9;
  return [side * (hinge(s) + c * x * L) * scale, (r.u + up * cs + on * sn) * scale, (r.a - up * sn + on * cs) * scale];
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], unit = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export { sub, unit, cross };
/** Point and directions there: out = from midrib to edge, on = along the edge, face = away from the inner face (towards the prey). */
export function frame(state, s, w, side = 1, scale = 1) {
  const e = 0.012, s0 = clamp(s - e, 0.001, 0.999), s1 = clamp(s + e, 0.001, 0.999), p = point(state, s, w, side, undefined, scale), on = unit(sub(point(state, s1, w, side), point(state, s0, w, side))), w0 = max(0, w - e), w1 = min(1, w + e), l = line(state, s), o0 = unit(sub(point(state, s, w1, side, l), point(state, s, w0, side, l)));
  const face = unit(cross(o0, on).map((v) => v * -side)), out = unit(cross(on, face).map((v) => v * -side)); return { p, out, on, face };
}
/** Where the teeth stand: even steps along the edge; the two lobes are half a step apart so that they cross like fingers. */
export const TEETH = (() => { const n = 400, l = range(n + 1, (i) => point(0, along(i / n), 1)), S = [0]; for (let i = 1; i <= n; i++) S.push(S[i - 1] + hypot(...sub(l[i], l[i - 1]))); const q = (f) => { const d = f * S[n]; let i = 1; while (S[i] < d) i++; return (i - 1 + (d - S[i - 1]) / (S[i] - S[i - 1])) / n; }, a = 0.075, step = (1 - 2 * a) / TRAP.teeth; return { edge: S[n], step: step * S[n], at: [1, -1].map((side) => range(TRAP.teeth, (i) => { const f = a + step * (i + (side > 0 ? 0.25 : 0.75)); return { q: q(f), len: TRAP.tooth * lerp(0.55, 1, smooth(0, 0.3, min(f, 1 - f))) }; })) }; })();

// ---------------------------------------------------------------- leaves. az: which way it grows, 0 = towards the viewer; rise: slope at the ground, tip: slope at the trap (degrees); size: of the trap
export const LEAVES = [
  { az: 9, len: 62, rise: 66, tip: -20, wide: 8.4, size: 1, state: 0, hero: true },
  { az: -58, len: 60, rise: 50, tip: 6, wide: 8, size: 0.86, state: 0.0 },
  { az: 84, len: 58, rise: 52, tip: -4, wide: 7.6, size: 0.84, state: 1.96, fed: true },
  { az: 136, len: 64, rise: 64, tip: 22, wide: 7.4, size: 0.8, state: 0.25 },
  { az: 196, len: 74, rise: 74, tip: 30, wide: 7.2, size: 0.9, state: 0 },
  { az: -116, len: 52, rise: 38, tip: -14, wide: 6.6, size: 0.66, state: 0.7, old: true },
  { az: 48, len: 40, rise: 40, tip: 4, wide: 5.6, size: 0.5, state: 0.05 },
  { az: -24, len: 38, rise: 36, tip: 0, wide: 5.4, size: 0.46, state: 0 },
  { az: 160, len: 17, rise: 80, tip: 66, wide: 2, size: 0.3, state: 1.99, young: true },
  { az: 290, len: 12, rise: 84, tip: 76, wide: 1.6, size: 0.22, state: 1.99, young: true },
];
const START = 3.2, BASE = 58.5;
/** Point q (0 to 1) of a leaf stalk: place, heading, up side, across. */
export function stalk(L, q) {
  const e = lerp(L.rise, L.tip, q) * RAD, r0 = L.rise * RAD, k = (L.tip - L.rise) * RAD / L.len, d = q * L.len, out = START + (abs(k) < 1e-6 ? d * cos(e) : (sin(e) - sin(r0)) / k), y = BASE + (abs(k) < 1e-6 ? d * sin(e) : -(cos(e) - cos(r0)) / k), a = L.az * RAD, h = [sin(a), 0, cos(a)];
  return { p: [h[0] * out, y, h[2] * out], on: [h[0] * cos(e), sin(e), h[2] * cos(e)], up: [-h[0] * sin(e), cos(e), -h[2] * sin(e)], side: [cos(a), 0, -sin(a)] };
}
/** Half the width of the winged stalk: narrow at the ground, heart-shaped before the trap, a bare neck at the very end. */
export const wing = (L, q) => { const k = L.wide; return 1.15 + (k - 1.15) * clamp(q < 0.74 ? 0.2 + 0.8 * smooth(0, 0.74, q) ** 1.15 : 1 - ((q - 0.74) / 0.2) ** 2.4); };
/** Trap frame -> plant frame. */
export const seat = (L) => stalk(L, 1);
export const inPlant = (L, p) => { const f = seat(L); return [0, 1, 2].map((i) => f.p[i] + f.side[i] * p[0] * L.size + f.up[i] * p[1] * L.size + f.on[i] * p[2] * L.size); };

// ---------------------------------------------------------------- the fly and the ant
export const FLY = { len: 7, w: 2.4, stand: 1.15 }, ANT = { len: 3.4, stand: 0.55 };
