// Sizes of the lock in metres. x along the canal: the upper water is on the left (-x), y up, z across (the visitor stands at +z). No three.js here.
import { TAU, RAD, lerp, clamp, smooth, range } from '../../kit/geo.js';
export { TAU, RAD, lerp, clamp, smooth, range };
const { sin, cos, PI, hypot, max, min } = Math;

export const D = {
  half: 1.07,                                  // half the width of the chamber: 7 feet
  top: -6.75, bottom: 6.75,                    // hinges of the upper gate and of the lower pair
  bed: 1.0, low: 2.3, high: 4.7, sill: 3.42, sillEnd: 1.1, pad: 0.9,   // floor below, lower and upper water, ledge under the upper gate and how far it sticks out, foundation
  coping: 5.1, path: 2.85, ramp: [10.9, 15.4], // lockside above, bank below, where the bank runs down
  ends: [-19, 19], back: -8.6, front: 5.2,     // the block of land that is shown
  pound: 3.4, neck: [-12.6, -10.1, 9.8, 12.8], // half width of the canal above and below; where it narrows and widens
  recess: 0.34, hinge: 1.19, mitre: 20,        // pockets for open gates; hinges behind the wall line; angle of the lower gates
  leaf: 0.2, beam: { l: 3.3, h: 0.32, w: 0.3, y: 5.84 },
  paddle: { w: 0.5, h: 0.5, lift: 0.56 },
  cut: { x: [-10.4, -6.45, 5.1], z: 2.0 },        // the near side is taken off here
  culvert: { r: 0.3, x: -7.95, z: 1.8, far: 2.08 },      // tunnel round the upper gate; its paddle
};
export const FALL = D.high - D.low, CHAMBER = 2 * D.half * (D.bottom - D.top) + 2.2;   // plan area of the water between the gates, pockets included (m2)
export const LEAF = { top: 2 * D.hinge - 0.05, low: D.hinge / cos(D.mitre * RAD) };

// ---------------------------------------------------------------- the edge of the water, seen from above. side +1 near, -1 far. Corners are pairs of points with the same x.
const swing = (x, a, b, u, v) => lerp(u, v, smooth(a, b, x));
export function edge(side) {
  const [a, b, c, d] = D.neck, h = D.half, r = h + D.recess, P = [[D.ends[0], D.pound], [-16, D.pound]]; for (let i = 0; i <= 14; i++) { const x = lerp(a, b, i / 14); P.push([x, swing(x, a, b, D.pound, h)]); }
  if (side < 0) P.push([-9.25, h], [-9.25, r], [D.top + 0.14, r], [D.top + 0.14, h]); else P.push([-8.4, h], [-8.4, h + 0.1], [D.top + 0.14, h + 0.1], [D.top + 0.14, h]);
  P.push([0, h], [5.1, h], [5.3, h], [5.3, r], [D.bottom + 0.2, r], [D.bottom + 0.2, h]); for (let i = 0; i <= 14; i++) { const x = lerp(c, d, i / 14); P.push([x, swing(x, c, d, h, D.pound)]); } P.push([15, D.pound], [D.ends[1], D.pound]); return P.map(([x, z]) => [x, z * side]);
}
export const landAt = (x) => lerp(D.coping, D.path, smooth(D.ramp[0], D.ramp[1], x));
export const bedAt = (x) => (x < D.top ? 3.1 : x < D.top + D.sillEnd ? D.sill : D.bed);

// ---------------------------------------------------------------- the tunnel in the wall round the upper gate, as x y; the paddle stands across it
export const TUNNEL = [[-9.6, 3.62], [-9.0, 3.62], [-8.4, 3.62], [-7.9, 3.62], [-7.55, 3.5], [-7.28, 3.15], [-7.18, 2.65], [-7.15, 2.15], [-7.06, 1.74], [-6.9, 1.55]];
export const DRAIN = { y: 1.55, h: 0.3, x: -6.62, z: 0.8, w: 0.27 };   // where the two tunnels come out: in the face of the ledge, half height, back end, middle and half width

// ---------------------------------------------------------------- the boat, drawn with its middle at x = 0, bow to -x, waterline at y = 0
export const BOAT = { l: 9.14, b: 1.005, draught: 0.56, gunwale: 0.44, roof: 1.4, bow: 1.9, swim: 1.6, cabin: [1.95, 7.75] };
/** Half width of the hull at u (0 bow, 1 stern) and height t (0 bottom, 1 gunwale). */
export function hull(u, t) { const x = u * BOAT.l, e = lerp(1.35, 0.8, t), bow = x < BOAT.bow * e ? (1 - (1 - x / (BOAT.bow * e)) ** 2.1) ** 0.72 : 1, y = lerp(-BOAT.draught, BOAT.gunwale, t), s = BOAT.l - x, sw = y < 0.02 ? 1 : 0, st = sw ? (s < BOAT.swim ? max(0.04, 1 - (1 - s / BOAT.swim) ** 1.8) : 1) : s < 0.72 ? Math.sqrt(max(0, 1 - ((0.72 - s) / 0.72) ** 2)) * 0.98 + 0.02 : 1; return BOAT.b * min(bow, st) * lerp(0.95, 1, min(1, t * 2.4)); }
/** Height of the gunwale line: it rises towards the bow. */
export const sheer = (u) => BOAT.gunwale + 0.34 * clamp(1 - u / 0.3) ** 1.7 + 0.05 * clamp((u - 0.9) / 0.1);
export const WAIT = { low: 13.9, lock: 0.75, back: -1.75, high: -14.05 };   // where the middle of the boat lies: below, in the chamber, too far back in the chamber, above

// ---------------------------------------------------------------- gates. a leaf is drawn along +z from its hinge; turn = angle about y
export const GATES = {
  top: { x: D.top, z: -D.hinge, l: LEAF.top, y0: D.sill + 0.02, shut: 0, open: -90 * RAD, dir: 1 },
  far: { x: D.bottom, z: -D.hinge, l: LEAF.low, y0: D.bed + 0.02, shut: -D.mitre * RAD, open: -90 * RAD, dir: 1 },
  near: { x: D.bottom, z: D.hinge, l: LEAF.low, y0: D.bed + 0.02, shut: PI + D.mitre * RAD, open: PI + 90 * RAD, dir: -1 },
};
export const gateTurn = (g, k) => lerp(g.shut, g.open, k);
/** Tip of a leaf (or, with r < 0, a point on its balance beam). */
export const onLeaf = (g, k, r) => { const a = gateTurn(g, k); return [g.x + sin(a) * r, g.z + cos(a) * r]; };
void TAU; void hypot; void range;
