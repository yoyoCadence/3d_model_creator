// Seahorse: sizes, rings, joints and the push of the fin. No three.js here. Centimetres; x is the way the animal faces, y is up.
// Counted on Hippocampus kuda: 11 rings on the trunk, 36 on the tail, 17 rays in the fin of the back over 2 trunk rings and 1 tail ring, head 2.3 snouts long.
const { sin, cos, tan, PI, hypot, max, min, abs, sqrt, atan2, acos } = Math;
export const TAU = PI * 2, RAD = PI / 180, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i, n));
export const D = { trunk: 11, tail: 36, rays: 17, snout: 1.36, head: 3.13, stem: { r: 0.4, top: 7.4 }, base: { x: 0, rx: 10.6, rz: 9.2, h: 1.7 }, lap: 7.2, fin: { hz: 37.6, high: 1.25, swing: 21, waves: 1.6, slow: 30 }, strike: { ms: 5, up: 30 } };
// ---- quaternions as [x, y, z, w]
export const Q = {
  one: [0, 0, 0, 1], mul: ([a, b, c, d], [e, f, g, h]) => [d * e + a * h + b * g - c * f, d * f - a * g + b * h + c * e, d * g + a * f - b * e + c * h, d * h - a * e - b * f - c * g], inv: ([a, b, c, d]) => [-a, -b, -c, d],
  axis: ([x, y, z], a) => { const s = sin(a / 2); return [x * s, y * s, z * s, cos(a / 2)]; }, x: (a) => [sin(a / 2), 0, 0, cos(a / 2)], y: (a) => [0, sin(a / 2), 0, cos(a / 2)], z: (a) => [0, 0, sin(a / 2), cos(a / 2)],
  rot: ([x, y, z, w], [a, b, c]) => { const u = 2 * (y * c - z * b), v = 2 * (z * a - x * c), t = 2 * (x * b - y * a); return [a + w * u + y * t - z * v, b + w * v + z * u - x * t, c + w * t + x * v - y * u]; },
  slerp: (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d = abs(d); let u = 1 - t, v = t; if (d < 0.9995) { const th = acos(d); u = sin(u * th) / sin(th); v = sin(t * th) / sin(th); } const q = a.map((x, i) => x * u + b[i] * v * s), l = hypot(...q); return q.map((x) => x / l); },
  angle: ([, , , w]) => 2 * acos(min(1, abs(w))),
  /** Turns the axes onto x, y, z, which stand square to each other. */
  frame: (X, Y, Z) => { const t = X[0] + Y[1] + Z[2]; let q; if (t > 0) { const s = sqrt(t + 1) * 2; q = [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; } else if (X[0] > Y[1] && X[0] > Z[2]) { const s = sqrt(1 + X[0] - Y[1] - Z[2]) * 2; q = [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; } else if (Y[1] > Z[2]) { const s = sqrt(1 + Y[1] - X[0] - Z[2]) * 2; q = [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; } else { const s = sqrt(1 + Z[2] - X[0] - Y[1]) * 2; q = [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s]; } return q; },
};
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), unit = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); }, cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];
export { add, dot, unit, cross };
const tab = (P) => (x) => { let i = 0; while (i < P.length - 2 && x > P[i + 1][0]) i++; const p = (j) => P[clamp(j, 0, P.length - 1)][1], t = clamp((x - P[i][0]) / (P[i + 1][0] - P[i][0])), a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2); return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); };
// ---- rings. Trunk rings 0 (neck) … 10 (hip), then tail rings 11 … 46. Half depth a, half width b, how far the middle lies in front of the spine
export const N = D.trunk + D.tail, HIP = D.trunk;
const deepT = tab([[0, 0.47], [2, 0.62], [4, 0.86], [6, 1.1], [8, 1.2], [10, 0.92], [11, 0.68], [13, 0.52], [16, 0.44], [22, 0.345], [30, 0.235], [40, 0.125], [47, 0.06]]), wideT = tab([[0, 0.43], [2, 0.52], [4, 0.66], [6, 0.76], [8, 0.73], [10, 0.6], [11, 0.52], [13, 0.45], [16, 0.4], [22, 0.32], [30, 0.22], [40, 0.12], [47, 0.058]]), foreT = tab([[0, 0], [2, 0.05], [4, 0.2], [7, 0.44], [9, 0.36], [11, 0.08], [13, 0], [47, 0]]);
export const LEN = range(N, (i) => (i < HIP ? lerp(0.35, 0.39, sin(i / 10 * PI)) : lerp(0.34, 0.13, ((i - HIP) / (D.tail - 1)) ** 0.8)));
/** Depth, width and offset at s, in rings from the neck. */
export const girth = (s) => ({ a: deepT(s), b: wideT(s), x: foreT(s) });
/** Corners of a ring over one flank, from back to belly, as parts of a and b: 4 on the trunk (7 ridges in all, the keel is shared), 2 on the tail. */
export const corners = (i) => (i < HIP ? [[-0.93, 0.42], [-0.12, 1], [0.72, 0.66], [1.02, 0]] : i < HIP + 2 ? [[-0.95, 0.7], [0, 1.02], [0.92, 0.8]] : [[-0.96, 0.9], [0.96, 0.9]]);
const LINES = new Map();
/** Outline of a ring over one flank at w = 0 (middle of the back) … 1 (middle of the belly): x, z as parts of a and b, and how near a ridge it is. */
export function flank(i, w) {
  const key = i < HIP ? 0 : i < HIP + 2 ? 1 : 2; if (!LINES.has(key)) { const c = corners(i), P = [[c[0][0] * 0.96, 0], ...c, ...(c.at(-1)[1] ? [[c.at(-1)[0] * 0.98, 0]] : [])], L = [0]; for (let k = 1; k < P.length; k++) L.push(L[k - 1] + hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])); LINES.set(key, { P, L, open: !!c.at(-1)[1] }); }
  const { P, L, open } = LINES.get(key), s = clamp(w) * L.at(-1); let k = 0; while (k < P.length - 2 && s > L[k + 1]) k++; const t = (s - L[k]) / (L[k + 1] - L[k]), from = k > 0, to = k < P.length - 2 || !open, dent = 4 * t * (1 - t) * 0.13 * (from && to ? 1 : 0.4), x = lerp(P[k][0], P[k + 1][0], t), z = lerp(P[k][1], P[k + 1][1], t), l = hypot(x, z) || 1;
  const near = min(from ? s - L[k] : 9, to ? L[k + 1] - s : 9); return { x: x * (1 - dent), z: z * (1 - dent), near, k: t < 0.5 && from ? k - 1 : min(k, P.length - (open ? 3 : 2)), l };
}
/** Where ridges sit in w, for a ring. */
export const ridgeW = (i) => { flank(i, 0); const { L, P, open } = LINES.get(i < HIP ? 0 : i < HIP + 2 ? 1 : 2); return L.slice(1, open ? P.length - 1 : P.length).map((s) => s / L.at(-1)); };
/** How far a ring runs up under the one above, in ring lengths: more at the hip, where the body bends most. */
export const under = (i) => 0.26 + 0.2 * smooth(8, 10.5, i) * smooth(17, 13, i);
/** Point of the armour in the frame of ring i. u = 0 at its upper edge, 1 at the lower; it runs under the ring above and over the ring below. */
export function plate(i, u, w, lift = 0) {
  const g = girth(i + u), f = flank(i, w), ridge = smooth(0.2, 0, f.near), rib = smooth(0.62, 0.0, abs(u - 0.6)), big = i % 3 === 1 ? 1.35 : 1, wart = ridge * smooth(0.42, 0, abs(u - 0.6)) * 0.13 * big, k = 0.905 + 0.055 * smooth(-0.3, 0.35, u) + 0.025 * rib + 0.03 * ridge + wart + lift, h = LEN[i];
  return [g.x + g.a * f.x * k, i < HIP ? h * (1 - u) : -h * u, g.b * f.z * k];
}
// ---- joints. Ring 10 stands on the hip; joint i of the trunk turns ring i on ring i + 1, joint i of the tail turns ring i on ring i − 1
const LEAN = [30, 22, 13, 3, -5, -11, -13, -11, -6, 0]; // degrees between trunk rings, neck first; plus = bends forward
export const trunkJoints = range(HIP - 1, (i) => Q.z(-LEAN[i] * 0.55 * RAD));
/** Free tail: a coil in the middle plane, tighter towards the tip. */
export const freeTail = range(D.tail, (k) => Q.z(lerp(-1, 17.5, (k / 35) ** 0.9) * RAD));
export const slackTail = range(D.tail, (k) => Q.z((k < 8 ? -4 : 5) * RAD));
/** All frames from the hip: { ring: [{ p, q }], neck }. */
export function chain(root, tail, trunk = trunkJoints) {
  const ring = Array(N); let p = root.p, q = root.q; for (let i = HIP - 1; i >= 0; i--) { if (i < HIP - 1) q = Q.mul(q, trunk[i]); ring[i] = { p, q }; p = add(p, Q.rot(q, [0, LEN[i], 0])); } const neck = { p, q }; p = root.p; q = root.q; for (let k = 0; k < D.tail; k++) { q = Q.mul(q, tail[k]); ring[HIP + k] = { p, q }; p = add(p, Q.rot(q, [0, -LEN[HIP + k], 0])); } return { ring, neck, tip: p };
}
/** The grip: from the hip down to the stem of the sea grass and round it, belly side in. */
export const HOLD = (() => {
  const hip = { p: [-2.75, 8.55, 0], q: Q.z(-9 * RAD) }, S = [0]; for (let k = 0; k < D.tail; k++) S.push(S[k] + LEN[HIP + k]); const total = S.at(-1), start = 128 * RAD, y0 = 6.35, reach = 3.5, radius = (s) => { let k = 0; while (k < D.tail - 1 && S[k + 1] < s) k++; return D.stem.r + girth(HIP + k + (s - S[k]) / LEN[HIP + k]).a * 0.985 + 0.015; };
  // helix, walked in small steps
  const H = []; { let a = start, y = y0; const ds = 0.01; for (let s = reach; s <= total + 0.5; s += ds) { const r = radius(min(s, total)), drop = 0.15; H.push([r * cos(a), y, r * sin(a)]); a -= ds * sqrt(1 - drop * drop) / r; y -= ds * drop; } }
  const T1 = unit(add(H[3], H[0], -1)), T0 = Q.rot(Q.mul(hip.q, Q.z(-3 * RAD)), [0, -1, 0]), bez = (k0, k1) => { const A = hip.p, B = add(A, T0, k0), E = H[0], C = add(E, T1, -k1); return range(401, (i) => { const t = i / 400, u = 1 - t; return [0, 1, 2].map((j) => u ** 3 * A[j] + 3 * u * u * t * B[j] + 3 * u * t * t * C[j] + t ** 3 * E[j]); }); }, long = (P) => { let l = 0; for (let i = 1; i < P.length; i++) l += hypot(...add(P[i], P[i - 1], -1)); return l; };
  let lo = 0.3, hi = 3; for (let i = 0; i < 40; i++) { const k = (lo + hi) / 2; if (long(bez(k, k * 0.8)) < reach) lo = k; else hi = k; } const line = [...bez(lo, lo * 0.8), ...H.slice(1)], cum = [0]; for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + hypot(...add(line[i], line[i - 1], -1)));
  // step ring by ring: chords of the true length
  let at = 0, p = hip.p, q = hip.q; const joints = []; for (let k = 0; k < D.tail; k++) { while (at < line.length - 2 && hypot(...add(line[at], p, -1)) < LEN[HIP + k]) at++; const Y = unit(add(p, line[at], -1)), mid = add(p, line[at]).map((v) => v / 2), into = smooth(0.35, 0.95, S[k] / reach), want = add([1 - into, 0.0, 0], unit([-mid[0], 0, -mid[2]]), into), X = unit(add(want, Y, -dot(want, Y))), Z = cross(X, Y), n = Q.frame(X, Y, Z); joints.push(Q.mul(Q.inv(q), n)); q = n; p = add(p, Y, -LEN[HIP + k]); }
  return { hip, joints, reach, total, length: long(line.slice(0, 401)) };
})();
/** Tail between the grip (hold = 1), hanging loose, and its own coil (hold = 0): the tip lets go first. curl: how far the free tail is rolled up. */
export const tailAt = (hold, curl = 1) => range(D.tail, (k) => { const f = k / 35, w = smooth(0, 1, clamp((hold - 0.5) * 2 * 1.9 - 0.9 * f)), c = curl * smooth(0.5, 0, hold); return w > 0 ? Q.slerp(slackTail[k], HOLD.joints[k], w) : Q.slerp(slackTail[k], freeTail[k], c); });
/** Holds ring `fixed` where it is and lets the body sway above it. */
export function sway(joints, trunk, fixed = 15) { const c = chain(HOLD.hip, HOLD.joints), d = chain(HOLD.hip, joints, trunk), a = c.ring[HIP + fixed], b = d.ring[HIP + fixed], q = Q.mul(a.q, Q.inv(b.q)), p = add(a.p, Q.rot(q, add(HOLD.hip.p, b.p, -1))); return { p, q: Q.mul(q, HOLD.hip.q) }; }
// ---- the fin of the back
/** Root of ray r (0 at the top) in the frame of the ring it stands on. */
export const rayAt = (r) => { const s = 9.12 + r / (D.rays - 1) * 2.62, i = Math.floor(s), u = s - i, p = plate(i, u, 0); return { ring: i, p: [p[0] - 0.0, p[1], 0], fan: lerp(38, -40, r / (D.rays - 1)) * RAD, high: D.fin.high * (0.72 + 0.28 * sin(PI * clamp(0.1 + 0.85 * r / 16))) }; };
export const flap = (r, phase, amp = 1) => D.fin.swing * RAD * amp * (0.45 + 0.55 * smooth(0, 5, r)) * sin(phase - r / (D.rays - 1) * D.fin.waves * TAU);
/** Push of the fin by the slender-fin rule (added water × sideways speed²) against the drag of the body. */
export const SWIM = (() => {
  const rho = 1.026, L = 1.75, n = 100, h = D.fin.high, w = TAU * D.fin.hz, c = D.fin.hz * L / D.fin.waves; let v2 = 0; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = h * t * sin(D.fin.swing * RAD); v2 += (a * w) ** 2 / 2 / n; }
  const added = rho * PI / 4 * h * h * 0.5, thrust = (U) => added * v2 / 2 * 0.62 * (1 - (U / c) ** 2); let area = 3.4; for (let i = 0; i < N; i++) { const g = girth(i + 0.5); if (i < HIP + 12) area += 2 * g.b * LEN[i]; } const drag = (U) => 0.5 * rho * 1.0 * area * U * U; let lo = 0, hi = 40; for (let i = 0; i < 50; i++) { const U = (lo + hi) / 2; if (thrust(U) > drag(U)) lo = U; else hi = U; }
  let vol = 2.9; for (let i = 0; i < N; i++) { const g = girth(i + 0.5); vol += 3.0 * g.a * g.b * LEN[i]; } return { thrust, drag, speed: lo, wave: c, area, mass: vol * 1.04, still: thrust(0) };
})();
/** Head flick: angle of the head (0 … 1) at x = 0 … 1 of the strike, slung up and stopped. */
export const flick = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - (1 - x) ** 2.6);
export const tall = (() => { let l = 0; for (const v of LEN) l += v; return { body: l, all: l + 1.75 }; })();
void tan; void atan2;
