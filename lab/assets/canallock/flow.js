// Water through the paddles, the push on the gates and how the boat floats. SI units, no three.js here.
import { D, BOAT, CHAMBER, FALL, LEAF, clamp, lerp } from './size.js';
const { sqrt, abs, sign, max, min, sin, cos, asin } = Math;
export const G = 9.81, RHO = 1000, CD = 0.62, AREA = 2 * D.paddle.w * D.paddle.h, FAST = 8;   // two paddles at each end; the page runs 8 times as fast as real water
/** Flow from level a to level b through an opening: m3 a second, minus = the other way. */
export const flow = (a, b, area) => CD * area * sign(a - b) * sqrt(2 * G * abs(a - b));
/** One step of the chamber level h. top, bottom: how far the paddles are open, 0 to 1. Returns the new level and the water that came in and went out. */
export function step(h, top, bottom, dt) { const n = Math.max(1, Math.ceil(dt / 0.05)), d = dt / n; let qi = 0, qo = 0; for (let i = 0; i < n; i++) { const a = flow(D.high, h, AREA * top) * d, b = flow(h, D.low, AREA * bottom) * d; let next = h + (a - b) / CHAMBER; if (bottom <= 0) next = min(next, D.high); if (top <= 0) next = max(next, D.low); next = clamp(next, D.low, D.high); qi += a; qo += b; h = next; } return { h, in: qi, out: qo }; }
/** Level that comes to rest when paddles are open at both ends. */
export const between = (top, bottom) => (top ** 2 * D.high + bottom ** 2 * D.low) / (top ** 2 + bottom ** 2);
/** Seconds to fill or empty with both paddles of one end wide open (the formula for a tank with an opening at its foot). */
export const fillTime = () => 2 * CHAMBER * sqrt(FALL) / (CD * AREA * sqrt(2 * G));

/** Push of the water on one leaf in newtons: a deep, b shallow side, floor under the gate, width of the leaf. */
export const push = (a, b, floor, w) => RHO * G * w * (max(0, a - floor) ** 2 - max(0, b - floor) ** 2) / 2;
export const KEEPER = 450, ARM = D.beam.l - 0.3, STIFF = 500;   // a person leans on the end of the beam with 450 N; hinge and mud take 500 Nm
/** Largest difference of level at which a person can still open the gate. */
export function openable(end) { const floor = end === 'top' ? D.sill : D.bed, w = end === 'top' ? LEAF.top : LEAF.low, deep = end === 'top' ? D.high : D.low; let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (push(deep + (end === 'top' ? 0 : m), deep - (end === 'top' ? m : 0), floor, w) * w / 2 < KEEPER * ARM - STIFF) lo = m; else hi = m; } return lo; }

const LIP = D.sill + 0.018;   // stone and paint under the boat
// ---------------------------------------------------------------- the boat: strips along its length, each lifted by the water it pushes away
const N = 60, L = BOAT.l, FULL = BOAT.draught + BOAT.gunwale;
/** Moment about the edge of the ledge (per metre of width and rho g): water minus weight, when the boat lies on the edge at height sill and leans by a. s0: distance from the edge to the end that is caught. */
function moment(a, h, s0) { let sum = 0; for (let i = 0; i < N; i++) { const s = (i + 0.5) / N * L - s0, d = clamp(h - LIP + sin(a) * s, 0, FULL); sum += d * s * L / N; } return sum - BOAT.draught * L * (L / 2 - s0); }
/** How far the middle shifts so that the same spot of the bottom stays on the edge. */
const slip = (a, r) => r * (cos(a) - 1) + BOAT.draught * sin(a);
/** Boat with its middle at x in water of level h. Returns height of its waterline mark at the middle, lean (radians, + = left end up), and how deep the low end is in the water. */
export function float(x, h) {
  const s0 = D.top + D.sillEnd - (x - L / 2), sunk = h - BOAT.draught; if (s0 <= 0 || sunk >= LIP || x < D.top) return { y: h, a: 0, deep: BOAT.draught, caught: false };
  let lo = 0, hi = 0.4; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (moment(m, h, s0) < 0) lo = m; else hi = m; } const a = (lo + hi) / 2, far = L - s0, r = L / 2 - s0;
  return { y: LIP + BOAT.draught * cos(a) - sin(a) * r, dx: slip(a, r), a, deep: h - LIP + sin(a) * far, caught: true };
}
export const SWAMP = FULL;                                     // the low end deeper than this: water comes over the side
/** Level at which a boat caught at x takes in water. */
export function swampAt(x) { for (let h = D.high; h > D.low; h -= 0.005) if (float(x, h).deep > SWAMP - 0.02) return h; return -1; }
/** Boat full of water: one end on the ledge, the other on the floor. */
export function sunk(x) { const s0 = D.top + D.sillEnd - (x - L / 2), far = L - s0, a = asin((LIP - D.bed - 0.02) / far); return { y: LIP + BOAT.draught * cos(a) - sin(a) * (L / 2 - s0), dx: slip(a, L / 2 - s0), a, deep: 9, caught: true }; }
void lerp;
