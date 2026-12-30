// The six cams under the crank and the bars they push. A cam moves two bars: one with its roller on the left, one reaching round the shaft with its roller on the right, so the same cam works the odd columns and, half a turn later, the even ones. No three.js here.
import { D, BARS, RAD, U, giverTime } from './size.js';
const { cos, sin, min } = Math, L = D.bed.level, T = D.bed.t;
/** Turn of the cam shaft (rotation.y, degrees) at the time t; the crank goes four times as fast. Turned clockwise, seen from the crank end. */
export const camTurn = (t) => -360 * t / U, crankTurn = (t) => -1440 * t / U;
/** Outline of a cam, [x, w] round the shaft with the machine at t = 0: from the shaft outwards as far as no position of the roller reaches. */
export function outline(id, n = 240) { const b = BARS[id], R = D.cam.roller, at = Array.from({ length: 1000 }, (_, i) => { const t = U * i / 1000; return [D.cam.base + b.push(giverTime(1, t)), (180 - camTurn(t)) * RAD]; }); return Array.from({ length: n }, (_, i) => { const a = Math.PI * 2 * i / n; let r = 1e9; for (const [q, p] of at) { const s = q * sin(a - p); if (cos(a - p) > 0 && s > -R && s < R) r = min(r, q * cos(a - p) - Math.sqrt(R * R - s * s)); } return [r * cos(a), r * sin(a)]; }); }
/** Push of a bar (mm, away from the shaft). near: the bar of the odd columns. */
export const push = (id, near, t) => BARS[id].push(giverTime(near ? 1 : 0, t));
/** x a bar has moved: the near one goes left, the far one right. */
export const shift = (id, near, t) => (near ? -1 : 1) * push(id, near, t);
/** Height of the underside of a bar. */
export const barY = (id, near) => (near ? L[id] - 1 - T : L[id] + D.cam.t + 1);
export const all = Object.keys(L).flatMap((id) => (id === 'press' ? [true] : [true, false]).map((near) => ({ id, near, y: barY(id, near) })));
