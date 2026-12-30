// Sizes and motion of the south-pointing chariot. Centimetres; x forward, y up, z to the right-hand side of the driver. No three.js here.
// One chi of the Song is taken as 31 cm. Road wheels, the wheels fixed to them and the small level wheels follow the Song shi (6, 2.4 and 1.2 chi; 24 and 12 teeth).
import { TAU, RAD, lerp, clamp, smooth, range } from '../../kit/geo.js';
export { TAU, RAD, lerp, clamp, smooth, range };
const { sin, cos, hypot, atan2, PI, sqrt, abs, max, min, floor } = Math;
export const CHI = 31;
export const D = {
  R: 3 * CHI, track: 6 * CHI,                    // road wheel; the track must equal its diameter
  RV: 1.2 * CHI, NV: 24, RL: 0.6 * CHI, NL: 12,  // peg wheel on the road wheel; lantern (small level wheel)
  RC: 1.2 * CHI, NC: 24,                         // the two level wheels in the middle
  RF: 20, NF: 20, RP: 15, NP: 15,                // pegs on their faces; planets
  yB: 109, yP: 129.5, yA: 150, disc: 4,          // heights: lower wheel, planets, upper wheel
  stave: 2.2, peg: 2.0, face: 1.0, pstave: 1.25, slack: 0.6,
  shaft: 0.15 * CHI, top: 300,                   // the shaft in the middle: 3 cun thick; the figure stands on its end
  deck: [165, 169], body: { x: 108, z: 72 }, box: { x: 70, z: 52, y: [169, 246] }, eave: { x: 98, z: 80, y: 248 }, roof: 288,
  pole: { x: 268, y: 104, bar: 62 },
  ground: { a: 600, b: 480, h: 14, e: 4, c: [-100, -172] },
};
export const ZL = D.RC + D.RL, ZV = D.RC + 2 * D.RL;   // where the lanterns stand, and the plane where the pegs of the road wheels push them
export const PITCH = TAU * D.RC / D.NC, FPITCH = TAU * D.RF / D.NF;

// ---------------------------------------------------------------- the gears, from how far the two road wheels have turned (radians, + = forwards)
/** Every angle in the machine. Level wheels: + = to the left, seen from above. phi is how far the figure turns against the chariot. */
export function gears(l, r) {
  const lanL = -l * D.RV / D.RL, lanR = r * D.RV / D.RL; // pushed at their outer side, so they turn opposite ways
  const a = -lanL * D.RL / D.RC, b = -lanR * D.RL / D.RC, phi = (a + b) / 2, planet = (a - b) / 2 * D.RF / D.RP; return { l, r, lanL, lanR, a, b, phi, planet };
}

// ---------------------------------------------------------------- a road, followed by the middle of the axle
/** Smooth closed curve through points, as a table of length, place and heading. */
export function road(pts, closed = true) {
  const n = pts.length, at = (i) => pts[((i % n) + n) % n], cr = (i, t) => { const p = closed ? [at(i - 1), at(i), at(i + 1), at(i + 2)] : [at(max(0, i - 1)), at(i), at(min(n - 1, i + 1)), at(min(n - 1, i + 2))]; return [0, 1].map((k) => 0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * t + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t ** 3)); };
  const M = n > 60 ? 4 : 60, raw = []; for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < M; k++) raw.push(cr(i, k / M)); raw.push(closed ? [...raw[0]] : [...pts[n - 1]]);
  // walk along it in even steps, smoothing the heading a little so that the wheels never jerk
  let s = 0; const S = raw.map((p, i) => (s += i ? hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) : 0)), L = s, N = Math.ceil(L / 2), place = (u) => { let i = 1; while (i < S.length - 1 && S[i] < u) i++; const k = (u - S[i - 1]) / (S[i] - S[i - 1] || 1); return [lerp(raw[i - 1][0], raw[i][0], k), lerp(raw[i - 1][1], raw[i][1], k)]; };
  const P = range(N + 1, (i) => place(L * i / N)); let last = 0; const head = range(N + 1, (i) => { const a = closed ? P[(i + N - 1) % N] : P[max(0, i - 1)], b = closed ? P[(i + 1) % N] : P[min(N, i + 1)]; let h = atan2(-(b[1] - a[1]), b[0] - a[0]); while (h - last > PI) h -= TAU; while (h - last < -PI) h += TAU; last = h; return h; });
  const get = (A, u) => { const x = clamp(u / L) * N, i = min(N - 1, floor(x)); return A[i].length ? [lerp(A[i][0], A[i + 1][0], x - i), lerp(A[i][1], A[i + 1][1], x - i)] : lerp(A[i], A[i + 1], x - i); };
  return { L, at: (u) => { const [x, z] = get(P, u); return { x, z, psi: get(head, u) }; }, turn: head[N] - head[0] };
}
/** A bean-shaped round: starts at the middle of the world going forwards (+x), always comes back to the same spot, bends left, right and left again. */
const bean = (th) => { const r = 1 + 0.2 * cos(2 * th) - 0.13 * cos(3 * th + 0.35) ; return [252 * r * cos(th), -205 * r * sin(th)]; };
export const ROADS = (() => { const n = 240; let best = 0, low = 9; for (let i = 0; i < 4000; i++) { const t = PI * (1.25 + 0.5 * i / 4000), a = bean(t), b = bean(t + 1e-3), h = abs(atan2(-(b[1] - a[1]), b[0] - a[0])); if (h < low) { low = h; best = t; } } const o = bean(best); return { Loop: road(range(n, (i) => { const p = bean(best + TAU * i / n); return [p[0] - o[0], p[1] - o[1]]; })), mid: [-o[0], -o[1]] }; })();
/** What the wheels do on the way: distance of each wheel is that of the middle, plus or minus half the track times the turn. eR: the right wheel is smaller by this part. */
export function drive(s, psi, eR = 0) { const half = D.track / 2, l = (s - half * psi) / D.R, r = (s + half * psi) / (D.R * (1 - eR)); return gears(l, r); }
/** Error of the figure: where it points against where it pointed at the start. */
export const error = (psi, g) => psi + g.phi;

// ---------------------------------------------------------------- the shape of a cog that a round stave rolls off without a jerk
/** Outline of a level wheel with N cogs for staves of radius rho on a lantern of radius rl; pitch radius R, wheel body inside R - root. */
export function cogs(R, N, rl, rho, tip, root, slack) {
  const tooth = TAU / N, flank = []; for (let i = 0; i <= 14; i++) { const t = i / 14 * 0.55, a = t * rl / R, C = R + rl, p = [C * cos(a) - rl * cos(a + t), C * sin(a) - rl * sin(a + t)], q = 1e-3, a2 = (t + q) * rl / R, p2 = [C * cos(a2) - rl * cos(a2 + t + q), C * sin(a2) - rl * sin(a2 + t + q)], l = hypot(p2[0] - p[0], p2[1] - p[1]) || 1, n = [-(p2[1] - p[1]) / l, (p2[0] - p[0]) / l]; flank.push([p[0] + n[0] * (rho + slack), p[1] + n[1] * (rho + slack)]); }
  const pol = flank.map(([x, y]) => [hypot(x, y), abs(atan2(y, x))]).sort((u, v) => u[0] - v[0]), half = (r) => { let i = 1; while (i < pol.length - 1 && pol[i][0] < r) i++; const [r0, a0] = pol[i - 1], [r1, a1] = pol[i]; return tooth / 2 - lerp(a0, a1, clamp((r - r0) / (r1 - r0 || 1), 0, 1)); };
  const out = []; for (let k = 0; k < N; k++) { const c = (k + 0.5) * tooth, w0 = half(R); const side = [[R - root, w0 * 1.02], [R - rho * 0.4, w0], ...range(4, (i) => { const r = lerp(R, R + tip, (i + 1) / 4); return [r, max(0.012, half(r))]; })]; for (const [r, w] of side) out.push([r * cos(c - w), r * sin(c - w)]); for (const [r, w] of side.slice().reverse()) out.push([r * cos(c + w), r * sin(c + w)]); } return out;
}
void sqrt; void RAD; void smooth;
