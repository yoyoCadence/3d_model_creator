// The six cams under the crank and the bars they push. A cam moves two bars: one with its roller on the left, one reaching round the shaft with its roller on the right, so the same cam works the odd columns and, half a turn later, the even ones. No three.js here.
import { D, BARS, RAD, U, giverTime } from './size.js';
const { cos, sin, min } = Math, L = D.bed.level, T = D.bed.t;
/** Turn of the cam shaft (rotation.y, degrees) at the time t; the crank goes four times as fast. Turned clockwise, seen from the crank end. */
export const camTurn = (t) => -360 * t / U, crankTurn = (t) => -1440 * t / U;
/** Outline of a cam, [x, w] round the shaft with the machine at t = 0: from the shaft outwards as far as no position of the roller reaches. Points only where the outline bends: none is further than tol from it. */
export function outline(id, tol = 0.02) {
  const b = BARS[id], R = D.cam.roller, K = 1000, n = 1440, at = Array.from({ length: K }, (_, i) => D.cam.base + b.push(giverTime(1, U * i / K))), p = Array.from({ length: n }, (_, i) => { const a = Math.PI * 2 * i / n, k0 = Math.round((a / Math.PI / 2 - 0.5) * K); let r = 1e9; for (let k = k0 - 22; k <= k0 + 22; k++) { const q = at[((k % K) + K) % K], d = a - Math.PI - Math.PI * 2 * k / K, s = q * sin(d); if (s > -R && s < R) r = min(r, q * cos(d) - Math.sqrt(R * R - s * s)); } return [r * cos(a), r * sin(a)]; });
  const keep = new Set([0, n / 2]), cut = (i, j) => { const [ax, ay] = p[i], [bx, by] = p[j % n], l = Math.hypot(bx - ax, by - ay); let w = tol, m = -1; for (let k = i + 1; k < j; k++) { const d = Math.abs((bx - ax) * (p[k][1] - ay) - (by - ay) * (p[k][0] - ax)) / l; if (d > w) { w = d; m = k; } } if (m >= 0) { keep.add(m); cut(i, m); cut(m, j); } }; cut(0, n / 2); cut(n / 2, n); return [...keep].sort((a, b) => a - b).map((k) => p[k]);
}
/** Push of a bar (mm, away from the shaft). near: the bar of the odd columns. */
export const push = (id, near, t) => BARS[id].push(giverTime(near ? 1 : 0, t));
/** x a bar has moved: the near one goes left, the far one right. */
export const shift = (id, near, t) => (near ? -1 : 1) * push(id, near, t);
/** Height of the underside of a bar. */
export const barY = (id, near) => (near ? L[id] - 1 - T : L[id] + D.cam.t + 1);
export const all = Object.keys(L).flatMap((id) => (id === 'press' ? [true] : [true, false]).map((near) => ({ id, near, y: barY(id, near) })));
