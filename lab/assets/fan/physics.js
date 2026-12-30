// How fast the fan turns. No three.js. Turning effort of the motor against the drag of the blades, stepped in time.
import { RATIO, TAU, max, min } from './size.js';
// Speeds are chosen so that the high one gives 7 swings a minute, the figure an old maker's booklet states for a 16 inch fan. The rest is ESTIMATE.
export const M = { sync: 1200 / 60 * TAU, top: 0.55, slip: 0.5, inertia: 0.0082, rub: 0.03, volts: [0, 0.47, 0.62, 1] };   // a six-pole motor: field 1200 rpm; share of the mains left behind the choke coil on 0 (off), 3, 2, 1
const pull = (w, u) => { const s = 1 - w / M.sync; return u * u * M.top * 2 / (s / M.slip + M.slip / max(1e-3, s)); };
const HIGH = 7 * RATIO / 60 * TAU; export const DRAG = (pull(HIGH, 1) - M.rub) / HIGH ** 2;
/** Angular acceleration at speed w (rad/s) with the lever on stop n. */
const gain = (w, n) => (pull(w, M.volts[n]) - DRAG * w * w - (w > 0 ? M.rub : 0)) / M.inertia;
/** One small step: returns the new speed. */
export const step = (w, n, dt) => { let k = 1; while (dt / k > 0.004) k++; for (let i = 0; i < k; i++) w = max(0, w + gain(w, n) * dt / k); return n === 0 && w < 0.02 ? 0 : w; };
export const steady = (n) => { let w = 0; for (let i = 0; i < 4000; i++) w = step(w, n, 0.01); return w; };
export const rpm = (w) => w * 60 / TAU, swings = (w) => rpm(w) / RATIO;
/** Speed of the air in front of the blades, m/s: goes with the speed of the blades. ESTIMATE: 5.5 m/s at high speed. */
export const wind = (w) => 5.5 * w / HIGH;
const FPS = 120;
/** Runs a list of [time, stop] and keeps speed and angle 120 times a second. */
export function film(list, time) { const n = Math.ceil(time * FPS), W = new Float64Array(n + 2), A = new Float64Array(n + 2); let w = 0, a = 0; for (let i = 0; i <= n; i++) { W[i] = w; A[i] = a; let s = 0; for (const [t, k] of list) if (t <= i / FPS + 1e-9) s = k; const v = step(w, s, 1 / FPS); a += (w + v) / 2 / FPS; w = v; } W[n + 1] = w; A[n + 1] = a; const at = (L, t) => { const x = max(0, min(n, t * FPS)), i = Math.floor(x), k = x - i; return L[i] + (L[i + 1] - L[i]) * k; }; return { w: (t) => at(W, t), a: (t) => at(A, t), total: A[n], end: (() => { let i = n; while (i > 0 && W[i] === 0) i--; return i / FPS; })() }; }
