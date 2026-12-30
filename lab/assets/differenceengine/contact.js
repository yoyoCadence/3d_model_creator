// How the parts of the carry push each other, solved from their outlines: foot on nib, nose in the tooth gap, finger on the lever. Made for a column whose digits rise with +rotation.y; the others are its mirror image.
// Frame (u, w): the wheel's middle is the origin, w points to the back. Degrees and millimetres. No three.js here.
import { D, RAD, STEP, ease, past } from './size.js';
const { sin, cos, hypot, max, min, atan2 } = Math;
const rot = ([x, y], a) => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a)], about = (p, c, a) => { const q = rot([p[0] - c[0], p[1] - c[1]], a); return [q[0] + c[0], q[1] + c[1]]; };
export const P = [0, D.lever.p], Q = D.carry.q, TOOTH = [0.31, 0.13];

// ---- the pawl: a chain of round pieces from its pivot to the nose, [u, w, radius], as it lies when the lever is home
export const PIVOT = [20, 60.5];
export const PAWL = [[...PIVOT, 4], [13.6, 60, 2.7], [8, 57.2, 2.1], [4.6, 53.8, 1.5], [3.35, 50.8, 1.1], [3.25, 49.15, 0.9]];
const dense = PAWL.slice(1).flatMap((q, i) => { const p = PAWL[i]; return Array.from({ length: 5 }, (_, k) => p.map((v, j) => v + (q[j] - v) * (k + 1) / 5)); });
const segment = ([px, py], [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))); return hypot(px - ax - t * dx, py - ay - t * dy); };
/** Outline of tooth number k of a wheel turned by `turn` teeth: root, tip, tip, root. */
export const tooth = (k, turn = 0) => [[D.wheel.rf, -TOOTH[0]], [D.wheel.ra, -TOOTH[1]], [D.wheel.ra, TOOTH[1]], [D.wheel.rf, TOOTH[0]]].map(([r, f]) => { const a = (90 + (k + turn + f) * STEP) * RAD; return [r * cos(a), r * sin(a)]; });
const outside = (c, t) => { let d = 1e9, inn = true; for (let i = 0; i < 4; i++) { const a = t[i], b = t[(i + 1) % 4]; d = min(d, segment(c, a, b)); if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) inn = false; } return inn ? -d : d; };
/** Room between the pawl and the teeth: lever turned by swing (degrees, the way it pushes), pawl opened by open, wheel advanced by turn teeth. */
export function room(swing, open, turn) { let d = 1e9; const f = turn - Math.round(turn); for (const c of dense) { const o = about(about(c, PIVOT, -open * RAD), P, -swing * RAD); for (let k = -3; k <= 3; k++) d = min(d, outside(o, tooth(k, f)) - c[2]); } return d; }
const least = (fn, hi) => { if (fn(0) >= 0) return 0; let a = 0, b = 0; while (b < hi && fn(b) < 0) { a = b; b += 0.25; } for (let i = 0; i < 24; i++) { const m = (a + b) / 2; fn(m) >= 0 ? b = m : a = m; } return b; };
const table = (n, a, b, fn) => { const v = Array.from({ length: n + 1 }, (_, i) => fn(a + (b - a) * i / n)); return (x) => { const u = max(0, min(1, (x - a) / (b - a))) * n, i = min(n - 1, Math.floor(u)); return v[i] + (v[i + 1] - v[i]) * (u - i); }; };
/** Teeth the wheel has been pushed on when the lever stands at swing: followed along the way, so that the nose stays in its own gap. */
const PUSH = (() => { const out = []; let t = 0; for (let s = 0; s < 22; s += 0.1) { let k = 0; while (room(s, 0, t) < 0 && k++ < 400) t += 0.0025; if (k) { let a = t - 0.0025, b = t; for (let i = 0; i < 16; i++) { const m = (a + b) / 2; room(s, 0, m) >= 0 ? b = m : a = m; } t = b; } out.push(t); if (t > 1.1) break; } return out; })();
const pushTable = (s) => { const u = max(0, min(PUSH.length - 1.001, s / 0.1)), i = Math.floor(u); return PUSH[i] + (PUSH[i + 1] - PUSH[i]) * (u - i); };
/** Swing that moves the wheel by exactly one tooth. */
export const SWING = (() => { let a = 6, b = 20; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; pushTable(m) >= 1 ? b = m : a = m; } return b; })();
/** Pawl opening while the wheel runs on under it (lever home), by the fraction of a tooth; and while the lever goes home over a standing wheel. */
export const rideWheel = table(80, 0, 1, (f) => least((o) => room(0, o, f), 40)), rideLever = table(80, 0, SWING, (s) => least((o) => room(s, o, 1), 40));

// ---- the finger on the carry axle: a cam that presses the lever's nose away from the axle, then lets it go
const F = [P[0], P[1] + 30]; export const NOSE = F, reach = (swing) => { const f = about(F, P, -swing * RAD); return hypot(f[0] - Q[0], f[1] - Q[1]); };
/** Direction from the carry axle to a nose at home, degrees: the finger's first touch stands here. */
export const TOUCH = atan2(F[1] - Q[1], F[0] - Q[0]) / RAD, lean = (swing) => { const f = about(F, P, -swing * RAD); return atan2(f[1] - Q[1], f[0] - Q[0]) / RAD - TOUCH; };
export const R1 = reach(SWING), TIP = R1 - D.carry.nose;
const nose = (s) => { const r = reach(s), q = lean(s) * RAD; return [r * cos(q), r * sin(q)]; };   // seen from the axle, angles from first touch
/** Outline of a finger, axle at the origin, first touch at angle 0 and the ramp running back from there: [angle in degrees, radius]. The nose rides on it, so it is the nose's path moved in by the nose. */
export const FINGER = (() => { const path = Array.from({ length: 25 }, (_, i) => { const a = D.carry.ramp * i / 24; return rot(nose(SWING * ease(a / D.carry.ramp)), -a * RAD); }); return path.map((p, i) => { const a = path[max(0, i - 1)], b = path[min(24, i + 1)], t = [b[0] - a[0], b[1] - a[1]], l = hypot(...t), n = [t[1] / l, -t[0] / l], s = n[0] * p[0] + n[1] * p[1] > 0 ? -1 : 1; const q = [p[0] + n[0] * s * D.carry.nose, p[1] + n[1] * s * D.carry.nose]; return [atan2(q[1], q[0]) / RAD, hypot(...q)]; }); })();
/** Behind the ramp the nose rolls over the corner of the finger and then drops home. FREE: degrees from first touch at which nothing holds it any more. */
const over = (a) => { const [q, r] = FINGER[24], c = [r * cos((a + q) * RAD), r * sin((a + q) * RAD)]; for (let s = SWING; s >= 0; s -= 0.02) { const n = nose(s); if (hypot(n[0] - c[0], n[1] - c[1]) < D.carry.nose - 0.002) return min(SWING, s + 0.02); } return 0; };
export const FREE = (() => { let a = D.carry.ramp; while (over(a) > 0) a += 0.02; return a; })(); const DROP = 1.6, roll = table(60, D.carry.ramp, FREE - 0.02, over), last = over(FREE - 0.02);
/** Lever swing when the axle has gone `a` degrees past first touch. */
export const swingOf = (a) => (a <= 0 ? 0 : a < D.carry.ramp ? SWING * ease(a / D.carry.ramp) : a < FREE - 0.02 ? roll(a) : last * max(0, 1 - ((a - FREE + 0.02) / DROP) ** 2));
export const pushed = (i, g) => swingOf(past(i, g));
/** The part of one tooth that the wheel above has gone, for lever i. */
export const advance = (i, g) => { const a = past(i, g); return a <= 0 ? 0 : a >= D.carry.ramp ? 1 : pushTable(SWING * ease(a / D.carry.ramp)); };
/** 1 while the lever is warned; the slope behind each finger presses it down again. */
export const RESET = [23.5, 31]; export const resetLift = (i, g) => { const a = past(i, g); return 1 - max(0, min(1, (a - RESET[0]) / (RESET[1] - RESET[0]))); };

// ---- the foot on the nib, angles seen from the foot at radius 42.5
export const NIB = { ramp: 5.4, flat: 0.54, foot: 0.81, free: 0.72 };
/** 0 to 1: how far a wheel on its way from 9 to 0 has lifted the lever (p in digits). At the top the catch takes over. */
export const warnLift = (p) => { const u = p - 9; if (u <= 0) return 0; if (u >= 1) return 1; const h = D.wheel.nib * max(0, min(1, (u * STEP - NIB.free) / NIB.ramp)), y = max(0, h - D.lever.gap) / D.lever.warn, top = (NIB.free + NIB.ramp) / STEP; return u < top ? y : y + (1 - y) * min(1, (u - top) / 0.08); };
