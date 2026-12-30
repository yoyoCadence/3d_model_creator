// The frame: ribs that bend, two runners, a long spring above them. One number moves it all: u, how far the upper runner stands below the crown. No three.js.
import { D, HALF, PI, RAD, abs, cos, hypot, max, min, sin, sqrt } from './size.js';
const N = 24, S = Array.from({ length: N + 1 }, (_, i) => i / N);
const P = (x) => { const t = 2 * x - 1; return [1, t, 1.5 * t * t - 0.5, 2.5 * t ** 3 - 1.5 * t]; }, dP = (x) => { const t = 2 * x - 1; return [0, 2, 6 * t, 15 * t * t - 3]; }, PM = Array.from({ length: N }, (_, i) => P((i + 0.5) / N)), DM = Array.from({ length: N }, (_, i) => dP((i + 0.5) / N)), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
/** Points of a rib whose tangent leans c·P away from straight down: [r, y] at N + 1 stations. */
export const curve = (c) => { let r = D.crown.r, y = 0; const o = [[r, y]], h = D.rib / N; for (let i = 0; i < N; i++) { const a = dot(c, PM[i]); r += h * sin(a); y -= h * cos(a); o.push([r, y]); } return o; };
export const lean = (c, s) => dot(c, P(s));
export const along = (q, s) => { const x = min(N - 1e-6, max(0, s * N)), i = x | 0, f = x - i; return [q[i][0] + (q[i + 1][0] - q[i][0]) * f, q[i][1] + (q[i + 1][1] - q[i][1]) * f]; };
const JOINT = D.joint / D.rib, P0 = P(0), LIP = 1.83;                   // the cap over the crown stops a rib that leans up more than this (105°)
/** Least squares: bend as little as possible while the stretcher reaches, the cloth holds the tip in and (if tipY is given) the wind holds the tip at a height. */
function solve(c, u, tight, tipY = null, R = D.R) {
  const res = (c) => { const q = curve(c), a = along(q, JOINT), e = DM.map((d) => dot(c, d) * 0.02), t = q[N]; e.push((hypot(a[0] - D.ru, a[1] + u) - D.stretcher) * 3); if (tight) e.push((t[0] - R) * 3); e.push(max(0, dot(c, P0) - LIP) * 30); if (tipY !== null) e.push((t[1] - tipY) * 3); return e; };
  for (let k = 0; k < 30; k++) { const r0 = res(c), J = c.map((_, j) => { const d = c.slice(); d[j] += 1e-5; return res(d).map((v, i) => (v - r0[i]) / 1e-5); }), A = J.map((a) => J.map((b) => dot(a, b))), b = J.map((a) => -dot(a, r0)); for (let i = 0; i < 4; i++) A[i][i] *= 1 + 1e-9; const M = A.map((row, i) => [...row, b[i]]); for (let i = 0; i < 4; i++) { let p = i; for (let j = i; j < 4; j++) if (abs(M[j][i]) > abs(M[p][i])) p = j; [M[i], M[p]] = [M[p], M[i]]; for (let j = 0; j < 4; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let l = i; l < 5; l++) M[j][l] -= f * M[i][l]; } } const d = M.map((row, i) => row[4] / row[i]), s = min(1, 0.35 / max(...d.map(abs))); c = c.map((v, i) => v + d[i] * s); if (max(...d.map(abs)) < 1e-9) break; } return c;
}
export const bend = (c) => DM.reduce((s, d) => s + dot(c, d) ** 2, 0) / N;   // ∫ (turn per length)², per unit rib
/** Lower runner below the upper one when the stretcher leans like this. */
function gap(c, u) { const a = along(curve(c), JOINT), k = D.brace.at / D.stretcher, x = (a[0] - D.ru) * k, y = (a[1] + u) * k; return sqrt(D.brace.len ** 2 - x * x) - y; }
const u0 = (() => { const r = D.crown.r + D.joint * sin(D.closed); return D.joint * cos(D.closed) + sqrt(D.stretcher ** 2 - (r - D.ru) ** 2); })();
export const CLOSED = u0, OPEN = D.open, M = 90;
/** Table over u from closed to open. */
export const TABLE = (() => { const t = []; let c = [D.closed, 0, 0, 0]; for (let i = 0; i <= M; i++) { const u = u0 + (OPEN - u0) * (i / M); let d = solve(c.slice(0, 1).concat([0, 0, 0]), u, false); if (curve(d)[N][0] > D.R) d = solve(c, u, true); c = d; t.push({ u, c: d.slice(), gap: gap(d, u), bend: bend(d) }); } return t; })();
export function at(u) { const x = min(M - 1e-6, max(0, (u - u0) / (OPEN - u0) * M)), i = x | 0, f = x - i, a = TABLE[i], b = TABLE[i + 1], q = (k) => a[k] + (b[k] - a[k]) * f; return { u, c: a.c.map((v, j) => v + (b.c[j] - v) * f), gap: q('gap'), bend: q('bend') }; }
/** Blown inside out: w = 0 as it should be, 1 = the tips stand up. The runners stay where they are; the cloth gives a little on the way (REACH). */
const SPAN = 40, GIVE = 14, PUSH = 0.2, OVER = 0.74;
export const BLOWN = (() => { const y0 = curve(TABLE[M].c)[N][1], y1 = 190, h = (i) => y0 + (y1 - y0) * i / SPAN, R = (i) => D.R + GIVE * sin(PI * i / SPAN), up = [], down = []; let c = TABLE[M].c; for (let i = 0; i <= SPAN; i++) { c = solve(c, OPEN, true, h(i), R(i)); up.push(c); } c = solve([1.45, 0.45, 0, 0], OPEN, true, y1, D.R); for (let i = SPAN; i >= 0; i--) { c = solve(c, OPEN, true, h(i), R(i)); down[i] = c; } return up.map((q, i) => (bend(q) <= bend(down[i]) ? q : down[i])); })();
/** 0 = as it should be … 0.25 the wind pushes in … 0.6 it has snapped over … 1 it stands inside out and holds by itself. */
export const blown = (w) => { const v = w < 0.25 ? PUSH * w / 0.25 : w > 0.6 ? OVER + (0.9 - OVER) * (w - 0.6) / 0.4 : PUSH + (OVER - PUSH) * (w - 0.25) / 0.35, x = min(SPAN - 1e-3, v * SPAN), i = x | 0; return BLOWN[i].map((q, j) => q + (BLOWN[i + 1][j] - q) * (x - i)); };
void HALF; void PI; void RAD; void S;

// ---------------------------------------------------------------- how fast it opens
/** ESTIMATES: spring, masses, stiffness of the glass-fibre ribs, drag of the cloth. SI units inside. */
export const E = { spring: { rate: 0.1, pull: 15, short: 85 }, rib: 0.028, cloth: 0.11, runners: 0.035, stiff: 0.16, drag: 0.62, rub: 2.2 };   // N/mm, N when the umbrella stands open, mm; kg; N·m² of one rib; N·s²/m² on the tips together; N
export const pull = (u) => E.spring.pull + E.spring.rate * (u - OPEN);   // N, the long coil round the shaft draws the upper runner towards the crown
const tipOf = (u) => curve(at(u).c)[N], massAt = (u) => { const d = 0.5, a = curve(at(u + d).c), b = curve(at(u - d).c); let s = 0; for (let i = 0; i <= N; i++) s += ((a[i][0] - b[i][0]) ** 2 + (a[i][1] - b[i][1]) ** 2) * (E.rib * D.ribs + E.cloth * 2 * i / N) / (N + 1); return s + E.runners * (1 + (1 + (at(u + d).gap - at(u - d).gap)) ** 2) / 2; };   // kg carried by the upper runner
/** Energy (J) stored in spring, bent ribs and height. */
export const energy = (u) => { const q = at(u), c = curve(q.c); return (E.spring.pull + pull(u)) / 2 * (u - OPEN) / 1000 + D.ribs * E.stiff / 2 * q.bend / (D.rib / 1000) + 9.81 * (c.reduce((s, p, i) => s + p[1] * (E.rib * D.ribs + E.cloth * 2 * i / N), 0) / (N + 1) - E.runners * u) / 1000; };
export const force = (u) => { const a = min(u + 0.6, u0 - 0.01), b = max(u - 0.6, OPEN + 0.01); return (energy(a) - energy(b)) / (a - b) * 1000; };   // N on the runner, + = opens
/** Release: list of [seconds, u]. It strikes the stop and bounces a little. */
export function release(dt = 1e-3) { let u = u0 - 0.7, v = 0, t = 0; const o = [[0, u0]]; while (t < 1.4) { const m = massAt(min(max(u, OPEN + 1), u0 - 1)), tip = (() => { const a = tipOf(min(u + 0.5, u0)), b = tipOf(max(u - 0.5, OPEN)); return hypot(a[0] - b[0], a[1] - b[1]); })(), f = force(u) - E.drag * tip ** 3 * v * abs(v) * Math.sign(1) - (v > 1e-6 ? E.rub : 0); v += f / m * dt; u -= v * 1000 * dt; if (u < OPEN) { u = OPEN; v = v > 0.12 ? -0.16 * v : 0; } t += dt; o.push([t, u]); } return o; }
