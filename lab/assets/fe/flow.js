// The flow picture for each plate: where a streamline runs and how long a particle needs. Everything follows from three shapes,
// the pipe, the opening and the vena contracta, blended along x; the speed comes from continuity (area x speed = constant).
import * as K from '../../kit/index.js';
import { D } from './sheet.js';
const { lerp, clamp, smooth } = K;

export const CONTRACT = 0.64, VC_AT = 0.55 * D.pipe.id;     // jet area / opening area, and distance of the narrowest section behind the plate
const R0 = D.pipe.id / 2 * 0.985, r1 = D.inner / 2, X0 = -246, X1 = 246;
const mixP = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];

/** Point [z, y] of plate k's opening for a point (a, b) of the unit disc. */
function through(k, a, b) {
  const o = D.bores[k]; if (o.kind !== 'seg') { const r = o.d / 2 * 0.97; return [a * r, b * r + (o.kind === 'ecc' ? o.d / 2 - r1 : 0)]; }
  const y = -r1 + 1 + (o.h - 2) * (b + 1) / 2, w = Math.sqrt(Math.max(0, (r1 - 1) ** 2 - y * y)), c = Math.sqrt(Math.max(1e-4, 1 - b * b)); return [a / c * w * 0.97, y];
}
/** The same at the vena contracta: a free jet shrinks from all sides, one that runs along the pipe wall only from the open side. */
function contracted(k, a, b) {
  const o = D.bores[k], s = Math.sqrt(CONTRACT), [z, y] = through(k, a, b); if (o.kind === 'con') return [z * s, y * s];
  return o.kind === 'ecc' ? [z * s, -r1 + (y + r1) * s] : [z * 0.96, -r1 + (y + r1) * CONTRACT / 0.96];
}
export function streamPoint(k, a, b, x) {
  const pipe = [a * R0, b * R0], open = through(k, a, b), t = D.plate.t / 2; let p;
  if (x <= -t) p = mixP(pipe, open, Math.exp((x + t) / 20)); else { p = mixP(open, contracted(k, a, b), 1 - Math.exp(-(x + t) / 15)); p = mixP(p, pipe, 0.9 * smooth(VC_AT, 430, x)); }
  return [x, p[1], p[0]];
}
/** Speed against the speed in the pipe. */
export function speed(k, x) { const m = D.bores[k].beta, t = D.plate.t / 2, vc = m * Math.sqrt(CONTRACT); const s = x <= -t ? lerp(1, m, Math.exp((x + t) / 20)) : lerp(lerp(m, vc, 1 - Math.exp(-(x + t) / 15)), 1, 0.9 * smooth(VC_AT, 430, x)); return 1 / (s * s); }
/** phase 0..1 -> x, so that a particle spends the right time everywhere. */
export function clock(k) { const N = 400, T = [0]; for (let i = 1; i <= N; i++) T.push(T[i - 1] + 1 / speed(k, lerp(X0, X1, (i - 0.5) / N))); return (p) => { const t = p * T[N]; let lo = 0, hi = N; while (hi - lo > 1) { const m = (lo + hi) >> 1; T[m] <= t ? lo = m : hi = m; } return lerp(X0, X1, (lo + (t - T[lo]) / (T[hi] - T[lo])) / N); }; }
export const RANGE = [X0, X1];
/** Dead water behind the plate, above the jet: centre [x, y] and half axes of the slow eddy. */
export function eddy(k, side) { const top = contracted(k, 0, side)[1], wall = side * R0; return { x: 46, y: (top + wall) / 2, a: 34, b: Math.abs(wall - top) * 0.36, dir: side }; }
export const hasEddy = (k, side) => side > 0 || D.bores[k].kind === 'con';

/** Differential pressure in kPa at flow q (0..1 of the design flow). Proportional to q squared, and to (1 - beta^4) / beta^4. */
const con = (b) => (1 - b ** 4) / b ** 4, FACTOR = { con: 1, ecc: 0.94, seg: 0.92 };
export const dp = (k, q) => 25 * q * q * con(D.bores[k].beta) / con(0.6) * FACTOR[D.bores[k].kind];
export { clamp };
