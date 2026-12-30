// The anchor: both pallet faces are worked out from the swing, so that the wheel creeps back while the pendulum swings on (recoil) and is let go at the same angle on each side.
import { ESC, T3, PEND, TAU, RAD, range } from './size.js';
const { sin, cos, asin, atan2, hypot, min } = Math;
/** r wheel tip radius; let: anchor angle at which a tooth is let go; fall: how far the wheel then drops free; span in teeth. */
export const E = { r: 12.4, let: 3 * RAD, fall: 1.1 * RAD, pitch: TAU / ESC, span: 7.5, z: -20, t: 2, quick: 0.012 }; E.k = (E.pitch / 2 - E.fall) / (2 * E.let);
export const DIR = atan2(PEND.A[1] - T3[1], PEND.A[0] - T3[0]), GAP = hypot(PEND.A[0] - T3[0], PEND.A[1] - T3[1]);   // from the wheel to the anchor
export const TIPS = [DIR + E.span / 2 * E.pitch, DIR - E.span / 2 * E.pitch];                                          // where a tooth stands when it is let go: entry side (left), exit side
/** u swings since the start. phi: the anchor stands turned by -phi (phi > 0 lifts the left arm). w: clockwise angle of the wheel; it gains one pitch a swing. side: the pallet that holds. */
export function swing(u, amp = PEND.amp) {
  const n = Math.floor(u + 0.25), x = u - n, phi = amp * sin(TAU * x), a = asin(E.let / amp) / TAU, P = E.pitch, half = P / 2, q = E.quick;   // x from -1/4 (far left) to 3/4
  if (x < a) return { phi, w: n * P + (x < -0.25 + 0 ? 0 : E.k * (E.let + phi)), side: 0 };
  const b = 0.5 + a; if (x < b) { const w = E.k * (E.let - phi); return { phi, w: n * P + half + (x < a + q ? min(w, 0) - E.fall * (1 - (x - a) / q) : w), side: 1 }; }
  const w = E.k * (E.let + phi); return { phi, w: (n + 1) * P + (x < b + q ? min(w, 0) - E.fall * (1 - (x - b) / q) : w), side: 0 };
}
/** Where on the wheel's circle the held tooth stands, and the same point carried back into the anchor. */
const point = (side, phi) => { const th = side ? TIPS[1] + E.k * (E.let + phi) : TIPS[0] + E.k * (E.let - phi), X = T3[0] + E.r * cos(th) - PEND.A[0], Y = T3[1] + E.r * sin(th) - PEND.A[1]; return [X * cos(phi) - Y * sin(phi), X * sin(phi) + Y * cos(phi)]; };
/** The two pallet faces in the anchor's own frame, from the let-go edge outwards, with a little to spare beyond the widest swing. */
export const face = (side, n = 14, amp = PEND.amp + 1.2 * RAD) => range(n + 1, (i) => { const phi = side ? -E.let + (amp + E.let) * i / n : E.let - (amp + E.let) * i / n; return point(side, phi); });
/** Phase of the scape wheel: a tooth stands on the entry pallet's edge when w = pitch/2 - fall. */
export const TOOTH0 = TIPS[0] + E.pitch / 2 - E.fall;
