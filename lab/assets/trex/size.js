// The numbers of the skeleton: every bone as a short list of solids, and where it hangs. No three.js here.
// Units: decimetres (1 = 10 cm). x to the snout, y up, z to the animal's right. The belt it walks on is y = 0.
// Measured: total length 12.3 m, skull 1.394 m (FMNH PR 2081), femur 1.31, tibia 1.14, metatarsal II 0.615 and IV 0.600, sacrum 0.94, ilium 0.53 above the
// hip socket, dorsal spines 0.58 with centrum, pubis 1.36, gastralium 0.90, humerus 0.39. Everything else is an estimate from the usual proportions.
export const { sin, cos, PI, min, max, hypot, abs, sqrt, atan2, acos, floor, round } = Math, TAU = PI * 2, RAD = PI / 180;
export const range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i)), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const table = (T) => (x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) return lerp(T[i - 1][1], T[i][1], (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return T.at(-1)[1]; };
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), mix = (a, b, t) => [0, 1, 2].map((k) => lerp(a[k], b[k], t));
// ---- turning: quaternions [x, y, z, w]
export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
export const turn = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
export const rx = (a) => [sin(a / 2), 0, 0, cos(a / 2)], ry = (a) => [0, sin(a / 2), 0, cos(a / 2)], rz = (a) => [0, 0, sin(a / 2), cos(a / 2)], NOTURN = [0, 0, 0, 1];

// ---- solids: ['c', a, b, r1, r2] a tapered rod, ['e', centre, radii] an egg, ['p', outline, plane, half thickness] a plate on z = p0 + p1 x + p2 y
const c = (a, b, r, s = r) => ['c', a, b, r, s], e = (p, r) => ['e', p, r], p = (o, z, t) => ['p', o, z, t];
export const mirror = (P) => P.map((q) => (q[0] === 'c' ? ['c', [q[1][0], q[1][1], -q[1][2]], [q[2][0], q[2][1], -q[2][2]], q[3], q[4]] : q[0] === 'e' ? ['e', [q[1][0], q[1][1], -q[1][2]], q[2]] : ['p', q[1], q[2].map((v) => -v), q[3]]));
const pair = (P) => [...P, ...mirror(P)];

// ---- backbone. L length with the disc, R half height of the centrum, H spine above it, S length of the spine along the back, W reach of the side wings
const span = (n, sum, f) => { const w = range(n, (i) => f(i / (n - 1))), s = w.reduce((a, b) => a + b, 0); return w.map((v) => v * sum / s); };
export const NECK = (() => { const L = span(10, 12.6, (t) => 0.82 + 0.3 * sin(PI * t) + 0.06 * t).reverse(); return range(10, (i) => { const t = i / 9; return { id: `C${10 - i}`, L: L[i], R: lerp(0.92, 0.7, t), H: i === 9 ? 0.45 : i === 8 ? 2.3 : lerp(2.6, 1.7, t), S: i === 8 ? 0.95 : 0.55, W: lerp(1.9, 1.1, t), kind: 'neck' }; }); })();   // from the chest to the head: C10 … C1
export const CHEST = (() => { const L = span(13, 20.4, (t) => 1.18 - 0.36 * t); return range(13, (i) => { const t = i / 12; return { id: `D${13 - i}`, L: L[i], R: lerp(1.2, 0.95, t), H: lerp(3.5, 2.6, t), S: lerp(0.85, 0.55, t), W: lerp(2.0, 2.5, t), kind: 'chest' }; }); })();                                // from the hips forward: D13 … D1
export const TAIL = (() => { const L = span(46, 66.2, (t) => 1.05 + 0.18 * sin(PI * min(1, t * 1.7)) - 0.72 * max(0, t - 0.45) / 0.55); return range(46, (i) => { const t = i / 45; return { id: `T${i + 1}`, L: L[i], R: lerp(1.2, 0.18, t ** 0.72), H: max(0.1, 3.3 * (1 - t) ** 2.0), S: lerp(0.62, 0.3, t), W: i < 17 ? lerp(3.4, 0.35, (i / 16) ** 0.8) : 0, kind: 'tail' }; }); })();
export const SAC = { L: 9.6, x: -4.7, y: 2.0, n: 5 };                                              // five vertebrae grown into one, above the hip joint
/** Solids of one vertebra. Its joint is at 0 and it reaches to x = L (neck and chest) or x = -L (tail). */
export function vertebra(v, kind = v.kind) {
  const d = kind === 'tail' ? -1 : 1, { L, R, H, S, W } = v, X = (t) => d * L * t, P = [c([X(0.16), 0, 0], [X(0.84), 0, 0], R * 0.7), e([X(0.14), 0, 0], [L * 0.13, R, R * 0.96]), e([X(0.86), 0, 0], [L * 0.13, R, R * 0.96])];
  if (v.id === 'C1') return [e([X(0.45), 0, 0], [0.42, 0.95, 1.05]), ...pair([c([X(0.4), 0.2, 0.8], [X(0.2), 0.7, 1.1], 0.24)])];
  const top = R + H, th = kind === 'neck' ? 0.3 : kind === 'chest' ? 0.24 : 0.13 + 0.09 * R; if (H > 0.35) P.push(c([X(0.5), R * 0.8, 0], [X(0.5), R + min(0.7, H * 0.5), 0], R * 0.42 + 0.12));
  const lean = kind === 'tail' ? 0.18 * H : kind === 'chest' ? 0.03 * H : 0.02 * H, w0 = S * 0.62, w1 = S * (kind === 'tail' ? 0.5 : 0.74); if (H > 0.35) { const m = X(0.5) - (d < 0 ? 0.1 * L : 0); P.push(p([[m - w0, R * 0.7], [m + w0, R * 0.7], [m + w1 - lean, top], [m - w1 - lean, top]], [0, 0, 0], th)); if (kind !== 'tail') P.push(c([m - w1 * 0.75 - lean, top - 0.18, 0], [m + w1 * 0.75 - lean, top - 0.18, 0], th * 1.45)); }
  if (W) P.push(...pair([c([X(0.5), kind === 'tail' ? 0.35 * R : R + 0.35, 0.3], [X(kind === 'neck' ? 0.6 : 0.42), kind === 'tail' ? 0.3 * R : kind === 'neck' ? R - 0.1 : R + 1.0, W], 0.18 + 0.2 * R, 0.12 + 0.12 * R)]));
  if (H > 0.35 || kind === 'tail') { const y = kind === 'tail' ? R * 0.95 + min(0.5, H * 0.4) : R + 0.55, z = kind === 'neck' ? 0.75 : 0.3 + 0.2 * R, f = kind === 'tail' ? lerp(0.12, 0.45, clamp((1.1 - R) / 0.8)) : 0.1, r = 0.1 + 0.14 * R; P.push(...pair([c([X(0.45), y - 0.1, z * 0.8], [d < 0 ? L * f : L * (1 + f), y, z], r, r * 0.8), c([X(0.55), y, z * 0.7], [d < 0 ? -L * 0.98 : -L * 0.02, y + 0.12, z * 0.75], r * 0.95, r * 0.75)])); }
  if (kind === 'neck' && v.id !== 'C2') P.push(...pair([c([L * 0.55, -0.5 * R, R * 0.8], [L * 0.1, -0.95 * R - 0.2, 1.25], 0.2, 0.17), c([L * 0.1, -0.95 * R - 0.2, 1.25], [-L * 0.75, -1.0 * R - 0.3, 1.1], 0.16, 0.07)]));
  return P;
}
const sacrum = [c([-4.7, 0, 0], [4.7, 0, 0], 0.95, 1.05), ...range(6, (i) => e([-4.7 + i * 1.88, 0, 0], [0.24, 1.18, 1.16])), ...range(5, (i) => p([[-4.55 + i * 1.88, 0.6], [-3.2 + i * 1.88, 0.6], [-3.05 + i * 1.88, 3.7 + 0.45 * sin(PI * (i + 1) / 6)], [-4.6 + i * 1.88, 3.6 + 0.45 * sin(PI * (i + 1) / 6)]], [0, 0, 0], 0.24)), c([-4.4, 3.5, 0], [0, 3.95, 0], 0.3), c([0, 3.95, 0], [4.4, 3.6, 0], 0.3), ...pair(range(5, (i) => c([-3.8 + i * 1.88, 0.4, 0.6], [-4.0 + i * 1.95, 0.8, 1.75], 0.5, 0.5)))];

// ---- ribs: middle line of the shaft in the frame of its vertebra; [x, y, z, half width along the body, half thickness]
const RL = [0.5, 0.66, 0.8, 0.93, 1.0, 1.03, 1.03, 1.0, 0.94, 0.85, 0.72, 0.56, 0.38], RW = [0.56, 0.7, 0.84, 0.95, 1.02, 1.05, 1.05, 1.03, 0.98, 0.92, 0.84, 0.74, 0.62];
export const ribOf = (n) => { const l = RL[n - 1], w = RW[n - 1], back = lerp(0.3, 1.0, (n - 1) / 12); return [[0.35, 0.25, 0.95, 0.2, 0.2], [0.3, 0.75, 1.9, 0.26, 0.2], [0.1, 1.05, 3.0 * lerp(0.9, 1, w), 0.34, 0.24], [-0.5 * back, 0.0, 4.6 * w, 0.4, 0.23], [-1.3 * back, -2.6 * l, 5.75 * w, 0.42, 0.21], [-2.0 * back, -6.0 * l, 6.0 * w, 0.4, 0.2], [-2.2 * back, -9.2 * l, 5.2 * w, 0.36, 0.2], [-1.9 * back, -12.4 * l, 3.3 * w + 0.3, 0.3, 0.18]]; };
/** Belly ribs: [row] -> points in the frame of the hips. Each row is two long bones that cross in the middle and a thin one on either side. */
export const BELLY = range(14, (i) => { const t = i / 13, x = lerp(21.5, 9.4, t), y = lerp(-8.4, -10.9, sin(t * PI / 2)) - 0.5 * sin(PI * t), w = lerp(3.0, 3.9, sin(PI * min(1, t * 1.15))) * (t > 0.8 ? lerp(1, 0.72, (t - 0.8) * 5) : 1); return { x, y, w }; });
export const bellyPath = (r, k) => (k ? [[r.x - 0.7, r.y + 0.65, r.w * 0.62], [r.x - 1.3, r.y + 1.7, r.w * 1.1], [r.x - 1.9, r.y + 3.3, r.w * 1.42]] : [[r.x + 0.55, r.y - 0.05, -0.55], [r.x, r.y, 0.4], [r.x - 0.6, r.y + 0.4, r.w * 0.55], [r.x - 1.2, r.y + 1.35, r.w * 1.0]]);

// ---- hips, right side; origin in the right hip socket's height on the middle line
export const HIP = 2.7;                                                                            // half the distance between the two hip joints
const iliumP = [[8.0, 3.2], [8.3, 1.2], [7.3, 0.4], [5.6, 1.5], [3.4, 1.25], [2.3, -0.4], [1.5, -1.2], [0.9, -0.2], [0, 1.0], [-1.1, 0.4], [-1.7, -0.7], [-2.6, -0.1], [-3.4, 1.2], [-6.8, 1.4], [-7.4, 2.4], [-6.9, 4.2], [-4.4, 5.1], [0, 5.35], [4.2, 5.1], [6.8, 4.5]];
export const ilium = [p(iliumP, [2.62, 0, -0.2], 0.3), c([1.75, -0.7, 2.7], [1.6, 0.8, 2.75], 0.62, 0.5), c([-1.95, -0.4, 2.7], [-1.7, 0.9, 2.75], 0.6, 0.5), c([-1.4, 1.35, 2.85], [1.4, 1.35, 2.85], 0.5), c([0, 1.6, 2.6], [0.4, 4.4, 1.85], 0.36, 0.2)];
export const pubis = [c([1.9, -1.2, 2.6], [3.0, -4.6, 1.5], 0.75, 0.52), c([3.0, -4.6, 1.5], [4.6, -9.6, 0.62], 0.52, 0.5), c([4.6, -9.6, 0.62], [5.2, -12.2, 0.45], 0.5, 0.62), c([1.0, -12.6, 0.4], [5.2, -12.4, 0.42], 0.42, 0.72), c([5.2, -12.4, 0.42], [8.0, -11.7, 0.4], 0.72, 0.5), p([[2.8, -5], [3.6, -4.6], [4.9, -9.6], [4.2, -9.6]], [0.6, 0, 0], 0.5)];
export const ischium = [c([-1.9, -1.0, 2.6], [-3.4, -3.4, 1.6], 0.68, 0.45), c([-3.4, -3.4, 1.6], [-6.6, -7.6, 0.6], 0.45, 0.34), c([-6.6, -7.6, 0.6], [-8.6, -10.2, 0.32], 0.34, 0.4), p([[-2.6, -2.2], [-1.7, -2.2], [-2.6, -4.4], [-3.6, -4.2]], [2.1, 0.1, 0.12], 0.22)];

// ---- hind leg, right side. Femur hangs from the hip, shin from the knee, foot from the ankle, toes from the ball of the foot
export const LEG = { femur: 13.1, shin: 11.95, foot: 6.7, out: 1.7, ball: 1.05 };
const F = LEG.femur, T = LEG.shin, M = LEG.foot;
export const femur = [e([0, 0, 0], [1.05, 1.0, 0.95]), c([0, -0.05, 0.3], [0, -0.3, 2.0], 0.78, 0.85), c([-0.15, 0.25, 2.1], [0, -1.6, 2.2], 0.72, 0.8), c([0.75, -0.3, 2.3], [0.55, -2.1, 2.2], 0.36, 0.42), c([0, -1.2, 2.1], [0.5, -6.2, 1.95], 0.9, 0.84), c([0.5, -6.2, 1.95], [0.1, -11.6, 1.75], 0.84, 0.98), c([-0.55, -4.4, 1.5], [-0.25, -6.0, 1.5], 0.34, 0.3), c([-0.1, -11.7, 1.0], [-0.45, -12.55, 0.95], 0.85, 1.0), c([-0.1, -11.7, 2.4], [-0.5, -12.5, 2.5], 0.82, 0.95), c([0.45, -11.9, 1.1], [0.55, -12.6, 1.1], 0.55, 0.6), c([0.45, -11.9, 2.35], [0.5, -12.6, 2.35], 0.5, 0.58)];
export const tibia = [c([-0.2, -0.75, -0.55], [-0.1, -1.4, -0.4], 0.85, 0.75), c([-0.3, -0.7, 0.55], [-0.1, -1.5, 0.3], 0.62, 0.6), c([0.2, -0.6, 0.1], [1.55, -0.95, 0.35], 0.55, 0.42), c([1.55, -0.95, 0.35], [0.95, -3.0, 0.1], 0.42, 0.3), c([0, -1.3, -0.1], [0.15, -6, -0.1], 0.88, 0.62), c([0.15, -6, -0.1], [0, -T + 1.6, 0], 0.62, 0.68), c([0, -T + 1.5, -0.7], [0, -T + 1.0, -0.8], 0.55, 0.62), c([0, -T + 1.5, 0.6], [0, -T + 1.0, 0.75], 0.5, 0.58), c([0.05, -T + 0.6, -0.85], [0.05, -T + 0.6, 0.95], 0.72, 0.68), c([0.5, -T + 1.0, 0.1], [0.55, -T + 2.7, 0.15], 0.34, 0.14)];
export const fibula = [c([-0.35, -0.85, 1.45], [0, -2.2, 1.4], 0.55, 0.42), c([0, -2.2, 1.4], [0.25, -6.5, 1.1], 0.4, 0.24), c([0.25, -6.5, 1.1], [0.1, -T + 1.55, 1.15], 0.22, 0.3), c([-0.6, -0.65, 1.45], [0.2, -0.65, 1.45], 0.4)];
export const META = [
  [c([0, -0.62, -0.72], [0.05, -2.6, -0.62], 0.55, 0.46), c([0.05, -2.6, -0.62], [0.1, -M + 0.55, -1.2], 0.46, 0.5), c([-0.05, -M + 0.25, -1.45], [-0.05, -M + 0.25, -0.98], 0.56)],
  [c([0.12, -0.62, 0], [0.1, -2.8, 0], 0.34, 0.3), c([0.1, -2.8, 0], [0.3, -M + 0.8, 0], 0.36, 0.62), c([0.22, -M + 0.1, -0.36], [0.22, -M + 0.1, 0.36], 0.66)],
  [c([0, -0.62, 0.75], [0.05, -2.6, 0.62], 0.52, 0.44), c([0.05, -2.6, 0.62], [0.05, -M + 0.65, 1.2], 0.44, 0.48), c([-0.08, -M + 0.35, 0.98], [-0.08, -M + 0.35, 1.45], 0.54)]];
/** Toes: where they start round the ball of the foot, how far they splay (degrees, plus = to the outside), and the length of each bone. */
export const TOES = [{ id: 'II', at: [0.15, 0, -1.2], yaw: -17, L: [2.05, 1.5, 1.6], r: 0.56 }, { id: 'III', at: [0.35, 0, 0], yaw: 0, L: [2.0, 1.5, 1.15, 1.55], r: 0.62 }, { id: 'IV', at: [0.1, 0, 1.2], yaw: 17, L: [1.45, 1.05, 0.78, 0.62, 1.35], r: 0.54 }];
export const toeBone = (L, r, claw) => (claw ? [c([0.1, 0.02, 0], [L * 0.45, 0.02, 0], r * 0.82, r * 0.62), c([L * 0.45, 0.02, 0], [L * 0.98, -r * 0.62, 0], r * 0.62, r * 0.16), e([0.12, 0, 0], [r * 0.5, r * 0.9, r * 0.95])] : [e([0.16, 0, 0], [r * 0.52, r * 1.0, r * 1.16]), c([0.15, 0, 0], [L - 0.2, -0.03, 0], r * 0.72, r * 0.62), c([L - 0.24, -0.02, -r * 0.42], [L - 0.24, -0.02, r * 0.42], r * 0.74)]);
export const spur = [c([-0.5, -M + 2.3, -1.15], [-0.75, -M + 1.3, -1.5], 0.24, 0.3), c([-0.75, -M + 1.25, -1.5], [-0.55, -M + 0.35, -1.75], 0.24, 0.2), c([-0.5, -M + 0.3, -1.78], [-0.1, -M - 0.35, -1.85], 0.2, 0.05)];           // the small first toe

// ---- shoulder and arm, right side, in the frame of the second chest vertebra
export const ARM = { at: [1.6, -8.4, 4.0], upper: 3.9, lower: 2.2, hand: 1.0 };
export const scapula = [c([1.5, -7.6, 3.9], [0.0, -5.4, 5.35], 0.75, 0.44), c([0.0, -5.4, 5.35], [-3.4, -1.6, 6.15], 0.44, 0.36), c([-3.4, -1.6, 6.15], [-5.4, 0.6, 5.5], 0.38, 0.55), c([1.7, -7.6, 3.7], [2.8, -8.0, 2.7], 0.75, 0.6), c([1.8, -8.4, 3.3], [1.8, -9.6, 2.2], 0.6, 0.55), c([2.6, -8.3, 2.7], [2.2, -9.4, 1.7], 0.5, 0.45), c([1.35, -7.4, 4.1], [1.0, -8.3, 4.05], 0.42, 0.38)];
export const wish = [...pair([c([3.4, -7.5, 2.2], [3.7, -8.7, 1.0], 0.2, 0.22), c([3.7, -8.7, 1.0], [3.7, -9.2, 0], 0.22, 0.26)])];
const U = ARM.upper; export const humerus = [e([0, 0, 0], [0.55, 0.42, 0.48]), c([0, -0.1, 0], [0.12, -U * 0.5, 0.05], 0.42, 0.3), c([0.12, -U * 0.5, 0.05], [0, -U + 0.3, 0], 0.3, 0.36), c([0.35, -0.6, 0.1], [0.42, -1.3, 0.15], 0.26, 0.2), c([0, -U + 0.18, -0.24], [0, -U + 0.18, 0.24], 0.34)];
export const forearm = [c([-0.12, 0.25, 0.12], [-0.05, -1.95, 0.2], 0.27, 0.2), c([0.22, -0.1, -0.2], [0.2, -1.8, -0.2], 0.2, 0.18), c([0.05, -2.0, -0.2], [0.05, -2.0, 0.22], 0.24)];
export const FINGERS = [{ at: [0.15, -0.95, -0.24], L: [1.0, 0.85], yaw: -8 }, { at: [0.0, -0.98, 0.24], L: [0.8, 0.8, 0.85], yaw: 8 }], palm = [c([0.05, -0.12, -0.18], [0.15, -0.8, -0.24], 0.17, 0.19), c([0, -0.12, 0.18], [0, -0.82, 0.24], 0.17, 0.19), c([-0.1, -0.2, 0.36], [-0.12, -0.6, 0.4], 0.07)];
export const fingerBone = (L, claw) => (claw ? [c([0, -0.06, 0], [0.02, -L * 0.45, 0], 0.17, 0.12), c([0.02, -L * 0.45, 0], [-0.22, -L, 0], 0.12, 0.03)] : [c([0, -0.1, 0], [0, -L + 0.12, 0], 0.16, 0.14), c([0, -L + 0.12, -0.07], [0, -L + 0.12, 0.07], 0.15)]);

// ---- skull. Origin: the ball that sits on the first neck vertebra
export const SKULL = {
  side: [[-0.35, 2.75], [-0.6, 1.4], [-0.3, -1.6], [-0.75, -4.5], [0.4, -4.75], [2.4, -4.2], [4.6, -3.5], [6.0, -3.8], [8.6, -4.55], [10.6, -4.25], [12.4, -3.25], [13.4, -2.75], [13.95, -2.2], [13.95, -1.2], [13.55, -0.1], [12.6, 0.75], [10.6, 1.55], [8.4, 2.1], [6.6, 2.55], [5.5, 3.2], [4.8, 3.15], [3.7, 2.75], [2.8, 3.05], [1.2, 2.55]],
  wide: table([[-0.7, 3.5], [0.4, 4.05], [2.2, 4.35], [3.4, 4.2], [4.6, 3.55], [5.8, 2.75], [7.2, 2.25], [9, 2.0], [11, 1.75], [12.4, 1.5], [13.3, 1.05], [13.9, 0.45]]),
  bottom: table([[-0.8, -4.6], [2.4, -4.2], [4.6, -3.5], [6, -3.8], [8.6, -4.55], [10.6, -4.25], [12.4, -3.25], [13.4, -2.75], [14, -2.2]]),
  // openings in the side wall: [x, y, rx, ry, tilt in degrees]
  holes: [[12.35, -0.55, 0.95, 0.46, -22], [9.75, -1.35, 0.48, 0.42, 0], [7.55, -1.25, 1.35, 1.35, 0], [6.75, -0.35, 0.92, 1.15, 12], [4.2, 1.2, 0.86, 0.9, 0], [3.85, -0.6, 0.5, 1.6, -12], [1.75, 0.75, 0.72, 0.85, 0], [1.35, -2.3, 0.95, 1.15, 0]],
  top: [[1.35, 1.55, 1.0, 0.98]], th: 0.42 };
export const JAW = { at: [-0.35, -4.75, 0], shut: 0, side: [[-0.95, -0.2], [-0.5, 0.35], [0.4, 0.1], [1.2, 0.75], [3.0, 1.0], [4.8, 0.6], [6.6, -0.05], [9.2, -0.45], [11.4, 0.0], [12.9, 0.85], [13.6, 1.1], [13.85, 0.65], [13.35, -0.25], [12.2, -1.15], [9.5, -1.95], [6.4, -2.4], [3.2, -2.75], [1.0, -2.2], [-0.5, -1.3]],
  wide: table([[-1, 3.35], [0.4, 3.45], [2.5, 3.5], [4.4, 2.95], [6.2, 1.98], [8, 1.55], [10.4, 1.2], [12.2, 0.72], [13.1, 0.4], [13.9, 0.02]]), th: 0.34, hole: [3.7, -0.75, 0.5, 0.34], line: table([[4.8, 0.6], [6.6, -0.05], [9.2, -0.45], [11.4, 0], [12.9, 0.85], [13.6, 1.1]]) };
const big = (i, n) => 0.62 + 0.38 * sin(PI * clamp((i + 0.6) / n));
/** Teeth: [root x, y, z, length, radius, lean forward], right side. */
export const TEETH = {
  up: [...range(12, (i) => { const x = lerp(12.35, 5.9, i / 11), k = [0.72, 0.95, 1.08, 1.15, 1.08, 1.12, 0.95, 0.98, 0.8, 0.74, 0.6, 0.5][i]; return [x, SKULL.bottom(x) + 0.22, SKULL.wide(x) - 0.16, 1.42 * k, 0.27 * (0.7 + 0.3 * k), -0.12]; }), ...range(4, (i) => { const x = [12.95, 13.3, 13.52, 13.62][i], z = [1.05, 0.82, 0.5, 0.17][i]; return [x, SKULL.bottom(x) + 0.2, z, 0.82, 0.17, -0.1]; })],
  low: range(13, (i) => { const x = lerp(13.3, 5.4, i / 12), k = [0.5, 0.85, 1.0, 1.05, 1.0, 0.98, 0.95, 0.9, 0.85, 0.78, 0.7, 0.6, 0.5][i]; return [x, JAW.line(x) - 0.2, max(0.24, JAW.wide(x) - 0.05), 1.18 * k, 0.235 * (0.7 + 0.3 * k), -0.1]; }) }; void big;

// ---- chevrons: little yokes under the tail that kept the blood vessels safe
export const chevron = (i) => { const l = max(0.35, 4.4 * (1 - i / 38) ** 1.35), s = 0.09 + 0.13 * TAIL[i].R; return [...pair([c([0, -TAIL[i].R + 0.16, 0.3 * TAIL[i].R + 0.12], [-0.18 * l, -TAIL[i].R - 0.35 * l, 0.02], s, s)]), c([-0.18 * l, -TAIL[i].R - 0.35 * l, 0], [-0.5 * l, -TAIL[i].R - l, 0], s * 1.15, s * 0.9)]; }, CHEVRONS = [2, 38];

// ---- resting curve of the backbone: pitch of every bone against the level, degrees, plus = snout up
export const CURVE = { sac: 3, chest: range(13, (i) => 3 + 9 * smooth(0, 9, i) + 5 * smooth(8, 12, i)), neck: [27, 40, 52, 60, 63, 61, 54, 44, 32, 20], head: -6, tail: range(46, (i) => 4 + 6.5 * smooth(0, 7, i) - 9.5 * smooth(8, 26, i) - 6 * smooth(26, 45, i)) };
export { sacrum };

// ---- the museum floor: a belt of slats in a platform
export const STRIDE = 22, BASE = { x: [-36, 52], z: 17, h: 7 }, BELT = { x0: -5.2, w: 14, r: 1.8, pitch: 1, t: 0.4, len: STRIDE * 3 }, SLATS = BELT.len / BELT.pitch;       // three strides turn the belt once round
/** Road of the belt: s runs along it from the back roller over the top. -> [x, y, angle] of the outside of a slat. */
export const belt = (s) => { const { x0: A, r } = BELT, half = BELT.len / 2 - PI * r, w = ((s % BELT.len) + BELT.len) % BELT.len, B = A + half; if (w < half) return [A + w, 0, 0]; if (w < half + PI * r) { const q = (w - half) / r; return [B + r * sin(q), -r + r * cos(q), -q]; } if (w < 2 * half + PI * r) return [B - (w - half - PI * r), -2 * r, -PI]; const q = (w - 2 * half - PI * r) / r; return [A - r * sin(q), -r - r * cos(q), -PI - q]; };
export const BELTEND = BELT.x0 + BELT.len / 2 - PI * BELT.r;
export const PITCHR = BELT.len / (TAU * 6);                                                        // the slats bend at half their thickness: six turns of a roller to one of the belt
