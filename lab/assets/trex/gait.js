// How it stands: every bone's turn from a handful of wishes (where the feet are, how low the head goes), and the weight that goes with every bone.
// The hips are not placed by hand. They are moved until the centre of mass of the living animal hangs exactly where it should, over the feet.
import { sin, cos, PI, min, max, hypot, sqrt, atan2, acos, abs, RAD, TAU, range, lerp, clamp, smooth, add, sub, qmul, qinv, turn, rx, ry, rz, NOTURN, NECK, CHEST, TAIL, SAC, HIP, LEG, TOES, ARM, FINGERS, CURVE, JAW, STRIDE } from './size.js';
const D = PI / 180;
// ---- the tree of bones: name, parent, place in the parent's frame
export const NODES = [], INDEX = {}; const node = (id, parent, at) => { INDEX[id] = NODES.length; NODES.push({ id, parent: parent === null ? -1 : INDEX[parent], at }); return id; };
node('Hip', null, [0, 0, 0]); node('Sac', 'Hip', [0, SAC.y, 0]);
CHEST.forEach((v, i) => node(v.id, i ? CHEST[i - 1].id : 'Sac', [i ? CHEST[i - 1].L : SAC.L + SAC.x + 0.15, 0, 0])); NECK.forEach((v, i) => node(v.id, i ? NECK[i - 1].id : 'D1', [i ? NECK[i - 1].L : CHEST.at(-1).L, 0, 0])); node('Skull', 'C1', [NECK.at(-1).L + 0.3, 0, 0]); node('Jaw', 'Skull', JAW.at);
TAIL.forEach((v, i) => node(v.id, i ? TAIL[i - 1].id : 'Sac', [i ? -TAIL[i - 1].L : SAC.x - 0.15, 0, 0]));
export const SIDES = [['R', 1], ['L', -1]];
for (const [s, k] of SIDES) { node('Femur' + s, 'Hip', [0, 0, HIP * k]); node('Shin' + s, 'Femur' + s, [0, -LEG.femur, LEG.out * k]); node('Foot' + s, 'Shin' + s, [0, -LEG.shin, 0]); node('Ball' + s, 'Foot' + s, [0, -LEG.foot, 0]); for (const T of TOES) T.L.forEach((l, i) => node(`${T.id}${i + 1}${s}`, i ? `${T.id}${i}${s}` : 'Ball' + s, i ? [T.L[i - 1], 0, 0] : [T.at[0], T.at[1], T.at[2] * k])); }
for (const [s, k] of SIDES) { node('Arm' + s, 'D2', [ARM.at[0], ARM.at[1], ARM.at[2] * k]); node('Fore' + s, 'Arm' + s, [0, -ARM.upper, 0]); node('Hand' + s, 'Fore' + s, [0, -ARM.lower, 0]); FINGERS.forEach((f, j) => f.L.forEach((l, i) => node(`F${j + 1}${i + 1}${s}`, i ? `F${j + 1}${i}${s}` : 'Hand' + s, i ? [0, -f.L[i - 1], 0] : [f.at[0], f.at[1], f.at[2] * k]))); }

// ---- weight of the living animal in kilograms, as points fixed to bones. Sums for head, neck, trunk, tail and legs: Hutchinson et al. 2011, the lean model
export const MASS = []; const put = (id, at, kg, kind) => MASS.push({ n: INDEX[id], id, at, kg, kind });
put('Skull', [5.4, -1.2, 0], 300, 'head'); put('Jaw', [5.2, -1.3, 0], 92, 'head'); NECK.forEach((v, i) => put(v.id, [v.L / 2, -1.1, 0], 504 * (0.16 - 0.0133 * i), 'neck'));
{ const w = TAIL.map((v, i) => v.L * (1 - i / 47) ** 2.3), s = w.reduce((a, b) => a + b, 0); TAIL.forEach((v, i) => put(v.id, [-v.L / 2, -0.5 * v.R, 0], 1171 * w[i] / s, 'tail')); }
export const LEGKG = { femur: 643, shin: 203, foot: 62 }; for (const [s, k] of SIDES) { put('Femur' + s, [-0.5, -4.6, 1.3 * k], LEGKG.femur, 'leg'); put('Shin' + s, [-0.5, -4.2, 0], LEGKG.shin, 'leg'); put('Foot' + s, [0, -3.6, 0], LEGKG.foot * 0.6, 'leg'); put('Ball' + s, [1.8, 0, 0], LEGKG.foot * 0.4, 'leg'); put('Arm' + s, [0, -2, 0], 14, 'arm'); }
const TRUNK = 5560, trunk = [...CHEST.map((v, i) => ({ id: v.id, at: [v.L / 2, -5, 0], w: 0.6 + 0.8 * sin(PI * (i + 1) / 14) })), { id: 'Hip', at: [1.5, 0, 0], w: 3 }]; export const WANT = [8.01, -3.55];   // where the centre of mass of the standing animal lies from the hip joint, same paper

// ---- turns
/** Neck drawn back into a tighter S before it shoots forward, degrees. */
const TUCK = [34, 30, 20, 6, -10, -22, -30, -34, -30, -18];
/** P: { hip: [x, y, z], pitch, yaw, roll, feet: [{ x, y, z, lean, peel, curl }, …] right and left, bow 0..1, look, sway, wave, jaw, arm, tail } -> local turns, world places */
export function pose(P) {
  const q = NODES.map(() => NOTURN), set = (id, r) => { q[INDEX[id]] = r; }, bow = P.bow ?? 0, look = P.look ?? 0, sway = P.sway ?? 0, lift = P.lift ?? 0, rise = P.rise ?? 0, back = P.pitch ?? 0;
  set('Hip', qmul(qmul(ry(P.yaw ?? 0), rx(P.roll ?? 0)), rz(back)));
  set('Sac', rz(CURVE.sac * D)); let a = CURVE.sac; CHEST.forEach((v, i) => { const w = CURVE.chest[i] - 5 * bow * smooth(2, 12, i); set(v.id, qmul(ry(-(P.yaw ?? 0) / 13 + look * 0.012), rz((w - a) * D))); a = w; });
  NECK.forEach((v, i) => { const t = i / 9, w = lerp(CURVE.neck[i], [-14, -30, -42, -49, -52, -52, -50, -47, -44, -42][i], bow) + (P.nod ?? 0) * lerp(1, 0.2, t) + (P.tuck ?? 0) * TUCK[i]; set(v.id, qmul(ry(look * lerp(0.05, 0.11, sin(PI * t)) + sway * 0.05 * cos(PI * t)), rz((w - a) * D))); a = w; });
  set('Skull', qmul(ry(look * 0.12), qmul(rx((P.tilt ?? 0)), rz((lerp(CURVE.head, -33, bow) + (P.nod ?? 0) * 0.1 - a) * D - back)))); set('Jaw', rz(-(P.jaw ?? 0) * 34 * D));
  let b = CURVE.sac; TAIL.forEach((v, i) => { const t = i / 45, w = CURVE.tail[i] - (P.droop ?? 0) * 9 * t + lift * 7 * sin(PI * min(1, t * 1.4)) + rise * 14 * smooth(0, 12, i), ph = sway * 0.032 + (P.wave ?? 0) * 0.05 * (0.4 + t) + (P.lash ?? 0) * 0.06 * cos(3 * t); set(v.id, qmul(ry(ph), rz((b - w) * -D + (i ? 0 : -back)))); b = w; });
  for (const [k, [s, m]] of SIDES.entries()) leg(q, P, P.feet[k], s, m);
  for (const [s, m] of SIDES) { const g = P.arm ?? 0, w = (P.swing ?? 0) * m; set('Arm' + s, qmul(rx(m * -0.12), rz(0.55 + 0.25 * w - 0.3 * g))); set('Fore' + s, rz(1.25 - 0.5 * g + 0.15 * w)); set('Hand' + s, qmul(rz(-0.25), ry(m * -0.2))); FINGERS.forEach((f, j) => f.L.forEach((l, i) => set(`F${j + 1}${i + 1}${s}`, i ? rz(-0.42 + 0.3 * g) : qmul(rx(f.yaw * m * D), rz(-0.2))))); }
  return q;
}
/** Hip socket, ball of the foot and the lean of the long foot bones are known: the knee follows (two circles), the whole leg turned in towards the middle line. */
function leg(q, P, f, s, m) {
  const H = q[0], hip = add(P.hip, turn(H, [0, 0, HIP * m])), d = turn(qinv(H), sub([f.x, f.y + LEG.ball, f.z], hip)), dz = d[2] * m, R2 = d[1] * d[1] + dz * dz, y = -sqrt(max(1, R2 - LEG.out ** 2)), al = atan2(dz, -d[1]) - atan2(LEG.out, -y), th = f.lean, ax = d[0] - LEG.foot * sin(th), ay = y + LEG.foot * cos(th), r = min(LEG.femur + LEG.shin - 0.05, hypot(ax, ay));
  const base = atan2(ax, -ay), A = acos(clamp((LEG.femur ** 2 + r * r - LEG.shin ** 2) / (2 * LEG.femur * r), -1, 1)), fem = base + A, kx = LEG.femur * sin(fem), ky = -LEG.femur * cos(fem), k = r / hypot(ax, ay), shin = atan2(ax * k - kx, -(ay * k - ky)), foot = th, tw = rx(-al * m);
  q[INDEX['Femur' + s]] = qmul(tw, rz(fem)); q[INDEX['Shin' + s]] = rz(shin - fem); q[INDEX['Foot' + s]] = rz(foot - shin); f.short = hypot(ax, ay) - (LEG.femur + LEG.shin);
  const W = qmul(qmul(H, tw), rz(foot)); q[INDEX['Ball' + s]] = qmul(qinv(W), qmul(ry(-4 * D * m), rz(-(f.peel ?? 0))));                 // the ball stays level however the leg leans; peel tips it forward over the toes
  for (const T of TOES) T.L.forEach((l, i) => { const n = T.L.length, last = i === n - 1; q[INDEX[`${T.id}${i + 1}${s}`]] = i ? rz((f.peel ?? 0) * (last ? 0 : i === 1 ? 0.62 : 0.38 / max(1, n - 3)) + (last ? (f.peel ?? 0) * 0 : 0) - (f.curl ?? 0) * 0.5 - ARCH[T.id][i]) : qmul(ry(-T.yaw * D * m), rz(-(f.curl ?? 0) * 0.25 - ARCH[T.id][0])); });
}
/** Resting bend of the toe joints (radians, down): the bones come down from the ball to the ground. */
export const ARCH = Object.fromEntries(TOES.map((T) => [T.id, T.L.map((l, i) => (i === 0 ? 0.17 : i === 1 ? 0.02 : -0.05))]));
for (const T of TOES) { const A = ARCH[T.id], n = T.L.length, r = T.r * (1 - 0.07 * (n - 1)); let y = 0, a = 0; for (let k = 0, lo = 0, hi = 0.4; k < 30; k++) { A[0] = (lo + hi) / 2; y = LEG.ball + T.at[1]; a = 0; for (let i = 0; i < n - 1; i++) { a += A[i]; y -= T.L[i] * sin(a); } if (y > r + 0.01) lo = A[0]; else hi = A[0]; } A[n - 1] = 0; for (let k = 0, lo = -0.9, hi = 0.9; k < 30; k++) { const m = (lo + hi) / 2, t = a + m; if (y - T.L[n - 1] * 0.98 * sin(t) - r * 0.62 * cos(t) - r * 0.16 > 0.01) lo = m; else hi = m; A[n - 1] = m; } }     // the tip of the claw just touches
export const places = (P, q) => { const W = [], R = []; NODES.forEach((n, i) => { if (n.parent < 0) { W[i] = P.hip.slice(); R[i] = q[i]; } else { W[i] = add(W[n.parent], turn(R[n.parent], n.at)); R[i] = qmul(R[n.parent], q[i]); } }); return { W, R }; };
/** Centre of mass. off: { tail: true } leaves a group out; extra: [{ at, kg }] in the world. */
export function centre(w, { off = null, extra = [], M = MASS } = {}) { let k = 0, s = [0, 0, 0]; for (const m of M) { if (off && off[m.kind]) continue; const p = add(w.W[m.n], turn(w.R[m.n], m.at)); s = add(s, p, m.kg); k += m.kg; } for (const m of extra) { s = add(s, m.at, m.kg); k += m.kg; } return { p: s.map((v) => v / k), kg: k }; }
/** Lowest point of the toes of one foot. */
const lowest = (w, s) => { let y = 9; for (const T of TOES) T.L.forEach((l, i) => { const n = INDEX[`${T.id}${i + 1}${s}`], r = T.r * (1 - 0.07 * i); y = min(y, w.W[n][1] - r); if (i === T.L.length - 1) y = min(y, add(w.W[n], turn(w.R[n], [l * 0.98, -r * 0.62, 0]))[1] - r * 0.16, add(w.W[n], turn(w.R[n], [l * 0.5, -0.1, 0]))[1] - r * 0.62); }); return y; };
/** Moves the hips until the centre of mass hangs over [cx, cz]. */
export function balance(P, cx, cz, o) { let q, w, c; for (let i = 0; i < 4; i++) { q = pose(P); w = places(P, q); c = centre(w, o); P.hip = [P.hip[0] + cx - c.p[0], P.hip[1], P.hip[2] + cz - c.p[2]]; if (i === 1) SIDES.forEach(([s], k) => { if (!P.feet[k].down) P.feet[k].y += max(0, 0.12 - lowest(w, s)); }); } q = pose(P); w = places(P, q); return { P, q, ...w, c: centre(w, o) }; }

// ---- walking. One stride takes STEP seconds; a foot is on the ground for DUTY of it, so there are always one or two feet down
export const DUTY = 0.78, PERIOD = 3.03, GAUGE = 2.1, HIPY = 27.7, AHEAD = 6.1, CX = 8;                // the pace is the tail's own swing, 0.66 steps a second (van Bijlert et al. 2021)
/** One foot at phase u (0 = it lands). x runs back with the belt while it is down. */
export function foot(u, m, k = 1) {
  u = ((u % 1) + 1) % 1; const land = CX + AHEAD, z = GAUGE * m, off = 0.14;
  if (u < DUTY) { const p = smooth(DUTY - off, DUTY, u) * 0.75, L = 2.0; return { x: land - STRIDE * u + 0 * L, y: 0, z, lean: 0, peel: p, down: true, u, t: u / DUTY }; }
  const t = (u - DUTY) / (1 - DUTY), h = t * t * t * (10 - 15 * t + 6 * t * t), v = -STRIDE * (1 - DUTY), herm = (2 * t ** 3 - 3 * t * t + 1) * (land - STRIDE * DUTY) + (t ** 3 - 2 * t * t + t) * v + (-2 * t ** 3 + 3 * t * t) * land + (t ** 3 - t * t) * v; void h;
  return { x: herm, y: 3.6 * sin(PI * t) ** 1.5 * k, z: z + 0.7 * m * sin(PI * t), lean: 0, peel: 0.75 * smooth(0.55, 0, t), curl: 1.15 * sin(PI * clamp(t * 1.05)) ** 1.2, down: false, u, t };
}
const LEAN = (f) => (f.down ? lerp(0.74, 0.22, smooth(0, 1, f.t)) + 0 : lerp(0.22, 0.74, smooth(0, 0.9, f.t)) + 0.55 * sin(PI * f.t));
const ball0 = (f) => { if (f.peel > 0) { const r = 3.2; f.x += r * (1 - cos(f.peel)); f.y += r * sin(f.peel); } f.lean = LEAN(f); return f; };
/** The whole animal at phase u of the stride. */
export function walk(u, { bow = 0, look = 0, jaw = 0, off = null, hipy = HIPY } = {}) {
  const a = TAU * u, R = ball0(foot(u, 1)), L = ball0(foot(u + 0.5, -1)), mid = (DUTY - 0.5) / 2 + 0.25, sideways = 1.1 * cos(a - TAU * mid);        // the right foot carries alone around u = mid
  const P = { hip: [0, hipy + 0.35 * cos(2 * (a - TAU * mid)), 0], pitch: 0.012 * sin(2 * a), yaw: 0.055 * cos(a), roll: 0.02 * cos(a - TAU * mid), feet: [R, L], bow, look, jaw, sway: 0.9 * cos(a + 0.4), wave: 0.8 * sin(a - 0.6), lift: 0.22 * cos(2 * a + 0.7), nod: 2.2 * sin(2 * a), swing: 0.4 * sin(a) };
  return balance(P, CX, sideways, off ? { off } : undefined);
}
// the trunk's own weight is spread so that the standing animal balances where the paper has it
{ const P = { hip: [0, HIPY, 0], feet: [ball0(foot(0.3, 1)), ball0(foot(0.42, -1))] }, w = places(P, pose(P)), w0 = trunk.map((t) => add(w.W[INDEX[t.id]], turn(w.R[INDEX[t.id]], t.at))), rest = centre(w), tot = rest.kg + TRUNK, need = [WANT[0] + 0, HIPY + WANT[1]].map((v, k) => (v * tot - rest.p[k] * rest.kg) / TRUNK); const s = trunk.reduce((a, t) => a + t.w, 0), x0 = trunk.reduce((a, t, i) => a + t.w * w0[i][0], 0) / s, v2 = trunk.reduce((a, t, i) => a + t.w * (w0[i][0] - x0) ** 2, 0) / s, g = (need[0] - x0) / v2; const W = trunk.map((t, i) => t.w * (1 + g * (w0[i][0] - x0))), S = W.reduce((a, b) => a + b, 0), y0 = W.reduce((a, q, i) => a + q * w0[i][1], 0) / S; trunk.forEach((t, i) => { const at = add(w0[i], [0, need[1] - y0, 0]), l = turn(qinv(w.R[INDEX[t.id]]), sub(at, w.W[INDEX[t.id]])); put(t.id, l, TRUNK * W[i] / S, 'trunk'); }); }
export const LIVE = centre(places({ hip: [0, HIPY, 0] }, pose({ hip: [0, HIPY, 0], feet: [ball0(foot(0.3, 1)), ball0(foot(0.42, -1))] })));

// ---- what a foot stands on: the outline of ball and toes on the ground (while the heel peels only the front of the toes is left)
export function sole(w, s, f) { const m = s === 'R' ? 1 : -1, B = w.W[INDEX['Ball' + s]], out = []; if (!f.peel) out.push([B[0] - 0.75, B[2] - 0.9], [B[0] - 0.75, B[2] + 0.9], [B[0] + 0.2, B[2] - 1.75], [B[0] + 0.2, B[2] + 1.75]); for (const T of TOES) { const n = T.L.length, a = w.W[INDEX[`${T.id}${n}${s}`]], b = add(a, turn(w.R[INDEX[`${T.id}${n}${s}`]], [T.L[n - 1] * 0.55, 0, 0])); out.push([b[0], b[2] - 0.2], [b[0], b[2] + 0.2]); if (f.peel) { const c = w.W[INDEX[`${T.id}${n - 1}${s}`]]; out.push([c[0], c[2] - 0.45], [c[0], c[2] + 0.45]); } } void m; return out; }
export function hull(Q) { const q = Q.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (L) => { const h = []; for (const p of L) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; }; return [...half(q), ...half(q.reverse())]; }
/** How far a point lies inside an outline (minus: outside). */
export const inside = (H, p) => { let m = 1e9; H.forEach((a, i) => { const b = H[(i + 1) % H.length], dx = b[0] - a[0], dy = b[1] - a[1]; m = min(m, (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / (hypot(dx, dy) || 1)); }); return m; };
export const stood = (r) => hull(SIDES.flatMap(([s], k) => (r.P.feet[k].down ? sole(r, s, r.P.feet[k]) : [])));
void abs;
