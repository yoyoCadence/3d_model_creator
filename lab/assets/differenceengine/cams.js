// The six cams under the crank and the bars they push. A cam moves two bars: one with its roller on the left, one reaching round the shaft with its roller on the right, so the same cam works the odd columns and, half a turn later, the even ones. No three.js here.
import { D, BARS, RAD, U, giverTime } from './size.js';
const { cos, sin, hypot, max, min } = Math, L = D.bed.level, T = D.bed.t;
/** Turn of the cam shaft (rotation.y, degrees) at the time t; the crank goes four times as fast. Turned clockwise, seen from the crank end. */
export const camTurn = (t) => -360 * t / U, crankTurn = (t) => -1440 * t / U;
/** Outline of a cam, [x, w] round the shaft with the machine at t = 0: the roller's path moved in by the roller. */
export function outline(id, n = 240) { const b = BARS[id], path = Array.from({ length: n }, (_, i) => { const t = U * i / n, r = D.cam.base + b.push(giverTime(1, t)), a = (180 - camTurn(t)) * RAD; return [r * cos(a), r * sin(a)]; }); return path.map((p, i) => { const a = path[(i + n - 1) % n], c = path[(i + 1) % n], t = [c[0] - a[0], c[1] - a[1]], l = hypot(...t), k = t[1] * p[0] - t[0] * p[1] > 0 ? 1 : -1; return [p[0] - k * t[1] / l * D.cam.roller, p[1] + k * t[0] / l * D.cam.roller]; }); }
/** Push of a bar (mm, away from the shaft). near: the bar of the odd columns. */
export const push = (id, near, t) => BARS[id].push(giverTime(near ? 1 : 0, t));
/** x a bar has moved: the near one goes left, the far one right. */
export const shift = (id, near, t) => (near ? -1 : 1) * push(id, near, t);
/** Height of the underside of a bar. */
export const barY = (id, near) => (near ? L[id] - 1 - T : L[id] + D.cam.t + 1);
export const all = Object.keys(L).flatMap((id) => (id === 'press' ? [true] : [true, false]).map((near) => ({ id, near, y: barY(id, near) })));
export { max, min };
