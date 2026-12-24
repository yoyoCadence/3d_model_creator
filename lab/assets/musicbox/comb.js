// Tuning of the comb: every tooth is a small steel beam, held at one end. Its length (and for the low notes the lead under its tip) is found so that it rings at its note. SI units inside, millimetres outside.
import { TEETH, hertz } from './score.js';
export const T = { thick: 0.45, wide: 1.2, tip: 0.5, taper: 2.4, longest: 27.5, lead: { from: 0.9, long: 7, wide: 1.0 }, E: 206e9, rho: 7850, leadRho: 11340 };
/** Width of a tooth at distance s from its tip. */
export const width = (s) => s < T.taper ? T.tip + (T.wide - T.tip) * s / T.taper : T.wide;
/** Mass per metre at distance s (mm) from the tip, lead of height h (mm) included. */
export const heavy = (s, h) => (width(s) * T.thick * T.rho + (s > T.lead.from && s < T.lead.from + T.lead.long ? T.lead.wide * h * T.leadRho : 0)) * 1e-6;
/** Lowest frequency of a tooth of free length L with lead of height h: the shape is bent by its own inertia again and again until it repeats itself. */
export function ring(L, h = 0, n = 90) {
  const dx = L / n, sOf = (i) => L - (i + 0.5) * dx; let y = Array.from({ length: n }, (_, i) => ((i + 0.5) / n) ** 2), w2 = 0;
  const mass = y.map((_, i) => heavy(sOf(i), h) * dx * 1e-3), EI = y.map((_, i) => T.E * width(sOf(i)) * T.thick ** 3 / 12 * 1e-12);
  for (let it = 0; it < 14; it++) { const M = Array(n).fill(0); let shear = 0, moment = 0; for (let i = n - 1; i >= 0; i--) { moment += shear * dx * 1e-3; M[i] = moment; shear += mass[i] * y[i]; } let slope = 0, z = 0; const q = []; for (let i = 0; i < n; i++) { slope += M[i] / EI[i] * dx * 1e-3 / 2; z += slope * dx * 1e-3 / 2; q.push(z); slope += M[i] / EI[i] * dx * 1e-3 / 2; z += slope * dx * 1e-3 / 2; } w2 = y.reduce((s, v, i) => s + mass[i] * v * q[i], 0) / q.reduce((s, v, i) => s + mass[i] * v * v, 0); const k = 1 / q.at(-1); y = q.map((v) => v * k); }
  return Math.sqrt(w2) / (2 * Math.PI);
}
const solve = (f, lo, hi) => { for (let i = 0; i < 40; i++) { const q = (lo + hi) / 2; f(q) > 0 ? lo = q : hi = q; } return (lo + hi) / 2; };
/** Per tooth: free length and height of its lead. */
export const TUNED = (() => { const done = new Map(); return TEETH.map((m) => { if (!done.has(m)) { const f = hertz(m); done.set(m, ring(T.longest) > f ? { L: T.longest, lead: solve((h) => ring(T.longest, h) - f, 0, 12) } : { L: solve((L) => ring(L) - f, 6, T.longest), lead: 0 }); } return done.get(m); }); })();
