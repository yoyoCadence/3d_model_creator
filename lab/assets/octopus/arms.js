// Arm geometry shared by the drawing and the model, so both read the same pose.
// An arm is a centre line (points in D, then an optional spiral), a taper, and a frame that says where the suckers face.
import { spline, even, lerp, clamp, smooth, pathLength, range } from '../../kit/geo.js';

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mixv = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const flatten = (v, n) => unit(add(v, n, -dot(v, n))); // v made perpendicular to n
const turn = (v, axis, a) => { const c = Math.cos(a), s = Math.sin(a), k = dot(axis, v) * (1 - c), x = cross(axis, v); return [0, 1, 2].map((i) => v[i] * c + x[i] * s + axis[i] * k); };

const SAMPLES = 320;

/** Tangents and sucker directions along a polyline. The frame is carried without twist, which is what a relaxed muscle does. */
function frames(P, oral) {
  const T = P.map((_, i) => unit(sub(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)])));
  const O = [flatten(oral, T[0])];
  for (let i = 1; i < P.length; i++) O.push(flatten(O[i - 1], T[i]));
  return { T, O };
}

export function makeArm(spec, D) {
  const a = spec.az * Math.PI / 180, C = D.crown, out = [Math.sin(a), 0, Math.cos(a)];
  const start = add([C.x, C.y + 0.4, C.z], out, C.ring * 0.35), root = add([C.x, C.y, C.z], out, C.ring);
  const wrap = spec.wrap ? range(Math.round(Math.abs(spec.wrap.a1 - spec.wrap.a0) / 24) + 1, (i, n) => { const w = spec.wrap, u = i / (n - 1), q = lerp(w.a0, w.a1, u) * Math.PI / 180, R = w.r + 0.68 * lerp(1.5, 0.75, u); return [w.x + Math.cos(q) * R, lerp(w.y0, w.y1, smooth(0, 1, u)), w.z + Math.sin(q) * R]; }) : []; // a helix round something held, one arm thickness off its surface
  let line = spline([start, root, ...spec.p, ...wrap, ...(spec.q ?? [])]).points(300); line = even(line, Math.max(12, Math.round(pathLength(line) / 1.4)));
  if (spec.coil) { // logarithmic spiral that leaves the end of the line smoothly
    const { turns, r0, r1, curl = 1, tilt = 0, lift = 0 } = spec.coil, f = frames(line, [0, -1, 0]), e = line[line.length - 1], t = f.T[line.length - 1];
    const inward = turn(f.O[line.length - 1], t, tilt * Math.PI / 180).map((v) => v * curl), axis = cross(t, inward), c = add(e, inward, r0), K = Math.round(turns * 14);
    for (let i = 1; i <= K; i++) { const u = i / K, q = u * turns * Math.PI * 2, r = r0 * (r1 / r0) ** u; line.push(add(add(add(c, inward, -Math.cos(q) * r), t, Math.sin(q) * r), axis, lift * u)); }
  }
  const fine = spline(line).points(1400), P = even(fine, SAMPLES + 1), len = pathLength(fine), F = frames(P, [0, -1, 0]);
  const roll = spec.roll ? (t) => { const R = spec.roll; let i = 0; while (i < R.length - 2 && t > R[i + 1][0]) i++; return lerp(R[i][1], R[i + 1][1], smooth(R[i][0], R[i + 1][0], t)); } : () => 0;
  const O = F.O.map((o, i) => {
    const t = i / SAMPLES; let v = turn(o, F.T[i], roll(t) * Math.PI / 180);
    if (spec.grip) { const G = spec.grip, w = smooth(G.from, G.to, t) * (1 - smooth(G.off ?? 2, (G.off ?? 2) + 0.12, t)); if (w > 0) v = mixv(v, flatten([G.x - P[i][0], 0, G.z - P[i][2]], F.T[i]), w); } // suckers turn to face what they hold
    return flatten(v, F.T[i]);
  });
  const S = F.T.map((t, i) => cross(t, O[i]));
  const at = (A) => (t) => { const x = clamp(t) * SAMPLES, i = Math.min(SAMPLES - 1, Math.floor(x)); return mixv(A[i], A[i + 1], x - i); };
  const thick = (spec.k ?? 1), r = (t) => thick * (D.arm.tip + (D.arm.root - D.arm.tip) * (1 - clamp(t)) ** D.arm.taper);
  return { ...spec, len, P, out, C: at(P), T: at(F.T), O: at(O), S: at(S), r, samples: SAMPLES,
    /** Nearest place on the first part of the arm: { d, t }. */
    near(p, tMax = 1) { let b = Infinity, k = 0; const M = Math.round(tMax * SAMPLES); for (let i = 0; i <= M; i += 3) { const q = P[i], d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (d < b) { b = d; k = i; } } return { d: Math.sqrt(b), t: k / SAMPLES }; } };
}

/** How far the flat sucker side has formed: the root is round because it melts into the body. */
export const flatness = (arm, t) => smooth(5, 11, t * arm.len);
/** Cross-section of an arm in units of its radius: [along S, along O]. a = 0 on the side, 90 degrees on the sucker side. */
export function section(a, f) {
  let x = Math.cos(a), y = Math.sin(a);
  if (y > 0) { y *= 1 - 0.34 * f; y -= 0.07 * f * Math.exp(-((x / 0.22) ** 2)); } else y *= 1 - 0.04 * f;
  return [x * (1 + 0.06 * f * (1 - Math.abs(y))), y];
}
/** Two alternating rows of suckers, each smaller than the last: [{ t, side, R }]. */
export function suckers(arm, D) {
  const S = D.sucker, list = []; let s = S.start, side = 1;
  while (s < arm.len) { const t = s / arm.len, r = arm.r(t), grow = 0.55 + 0.45 * smooth(S.start - 1, S.start + 7, s), R = S.size * r * grow; if (R < S.min) break; list.push({ t, side, R }); side = -side; s += R * S.pitch; }
  return list;
}
/** Web between two neighbouring arms: point at fraction s across and at arc length q (cm) out from the crown. */
export function webPoint(A, B, s, q, D) {
  const a = A.C(q / A.len), b = B.C(q / B.len), sag = 4 * s * (1 - s) * smooth(0, 6, q); return add(mixv(a, b, s), [0, -D.web.sag * sag, 0]);
}
/** The free edge of the web hangs back between the arms. */
export const webEdge = (s, D) => lerp(D.web.mid, D.web.edge, Math.abs(2 * s - 1) ** 2.2);
export const ringPairs = (arms) => { const order = arms.slice().sort((a, b) => a.az - b.az); return order.map((a, i) => [a, order[(i + 1) % order.length]]); };
export { range, lerp, clamp, smooth };
