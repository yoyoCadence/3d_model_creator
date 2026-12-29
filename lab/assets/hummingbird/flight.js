// How the wings have to move so that the bird really hangs in the air.
// The wing is cut into strips. Each strip feels lift and drag from its own speed and its own pitch (coefficients measured on flapping wing models by
// Dickinson, Lehmann and Sane, 1999). Three numbers are then solved, not chosen: how wide the wings swing, how flat they are held on the way back, and how
// far the plane of the stroke leans, so that over one beat the lift equals the weight, nothing pushes the bird forward or back, and the forward stroke
// carries 70 % of the weight, as particle images of hovering hummingbirds show (66 to 75 %).
import { D, chord } from './size.js';
const { PI, sin, cos, tanh, abs, max, min, hypot } = Math, RAD = PI / 180, A = D.air;
export const CL = (a) => 0.225 + 1.58 * sin((2.13 * a - 7.2) * RAD), CD = (a) => 1.92 - 1.55 * cos((2.04 * a - 9.82) * RAD);
const N = 24, STRIPS = Array.from({ length: N }, (_, i) => { const r = 1 + (D.wing.tip - 1) * (i + 0.5) / N, [f, b] = chord(r); return { r: r / 1000, c: (b - f) / 1000, dr: (D.wing.tip - 1) / N / 1000 }; });
export const AREA = STRIPS.reduce((s, q) => s + q.c * q.dr, 0) * 1e6, WEIGHT = D.mass * 9.81e-3;       // mm2 of one wing; newton

/** Position of the wing in the beat, u from 0 to 1: swing (degrees, forward positive), its rate, pitch of the chord and rise out of the plane. */
export function wingAt(u, K) {
  const w = 2 * PI * u, c = cos(w), half = K.swing / 2;                                                 // u = 0: furthest back; the forward stroke lasts until u = 0.5
  const near = (v) => tanh((v - Math.round(v)) / (A.flip / 4)), turn = 0.5 * (near(u - 0.5) + 1), back = u < 0.25 || u > 0.75 ? 1 - 0.5 * (near(u) + 1) : turn;   // 0 going forward, 1 coming back
  return { swing: K.mid - half * c, rate: half * RAD * sin(w) * 2 * PI * D.beat, pitch: A.down + (180 - K.up - A.down) * back, back, rise: A.lift * 0.5 * cos(2 * w) };
}
/** Forces on both wings at one moment, newton: up, ahead (towards the bill), and the power in watt. */
export function force(u, K) {
  const q = wingAt(u, K), s = Math.sign(q.rate) || 1, a = s > 0 ? q.pitch : 180 - q.pitch, k = s > 0 ? 1 : A.camber; let L = 0, F = 0;
  for (const e of STRIPS) { const v = q.rate * e.r, p = 0.5 * A.rho * v * v * e.c * e.dr * 2; L += p * CL(a) * k; F += p * CD(a); }
  const ahead = cos(q.swing * RAD), t = K.lean * RAD;                                                   // only the part along the bird's own direction counts
  const along = -s * F * ahead; return { up: L * cos(t) + along * -sin(t), ahead: along * cos(t) + L * sin(t), power: STRIPS.reduce((w, e) => w + 0.5 * A.rho * abs(q.rate * e.r) ** 3 * e.c * e.dr * 2 * CD(a), 0), lift: L, drag: F, forward: s > 0 };
}
export function mean(K, n = 400) { const o = { up: 0, ahead: 0, power: 0, first: 0 }; for (let i = 0; i < n; i++) { const f = force((i + 0.5) / n, K); o.up += f.up / n; o.ahead += f.ahead / n; o.power += f.power / n; if (f.forward) o.first += f.up / n; } o.share = o.first / o.up; return o; }
/** Three nested halvings: the lean makes the push vanish, the pitch on the way back sets the share, the swing lifts the weight. */
export function solve(mid = -8) {
  const K = { mid, swing: 120, up: 30, lean: 0 }, halve = (key, a, b, f) => { for (let i = 0; i < 26; i++) { K[key] = (a + b) / 2; if (f() > 0) b = K[key]; else a = K[key]; } };
  for (let round = 0; round < 6; round++) { halve('lean', -30, 30, () => mean(K, 120).ahead); halve('up', 8, 44, () => A.share - mean(K, 120).share); halve('swing', 60, 178, () => mean(K, 120).up - WEIGHT); }
  return K;
}
export const BEAT = solve();
