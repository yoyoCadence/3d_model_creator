// Sizes of the fan, millimetres. No three.js. x to the right, y up from the table, z towards the reader (that is where the wind goes).
// Head frame: 0 where the upright pivot meets the motor shaft; the shaft lies along z.
export const { PI, sin, cos, tan, abs, min, max, hypot, sqrt, floor, round, atan2, acos, exp } = Math, TAU = PI * 2, RAD = PI / 180;
export const D = {
  axis: 266, hinge: 160,                                                   // height of the motor shaft and of the tilting bolt
  guard: { R: 225, wire: 1.5, ring: 2.1, n: 36, badge: 30, mid: 118 },      // cage: outside radius, wires
  blade: { n: 6, R: 203, root: 21, chord: 132, pitch: 23, t: 1.3, z: 84 },  // 16 inch blades
  hub: { r: 27, z0: 70, z1: 98 },
  motor: { R: 60, z0: -42, z1: 28 },
  base: { R: 98, slot: 30, y: 8 },
  stops: [-24, -8, 8, 24],                                                 // where the lever stands: OFF 3 2 1, degrees from the front
  tilt: [-4, 24],                                                          // nose down, nose up
};
/** Gears behind the motor. Worm on the shaft, wheel and pinion on an upright spindle, big gear and crank on a second one. */
export const T = { worm: { r: 6.5, tip: 7.45, root: 5.2, m: 1, z: -84, len: 25 }, wheel: { N: 45, m: 1, w: 9 }, pinion: { N: 12, m: 1.25, y0: -17.5, y1: -8.6 }, spur: { N: 40, m: 1.25, y0: -16.5, y1: -10 } };
export const A = [T.worm.r + T.wheel.N * T.wheel.m / 2, T.worm.z];         // spindle of the worm wheel [x, z]
const reach = (T.pinion.N + T.spur.N) * T.spur.m / 2;
export const B = [0, T.worm.z - sqrt(reach ** 2 - A[0] ** 2)];             // spindle of the crank
export const RATIO = T.wheel.N * T.spur.N / T.pinion.N;                    // turns of the motor for one swing there and back
export const BOX = { x0: -31, x1: 57, z0: B[1] - 31, z1: -54, y0: -21, y1: 15, wall: 2.6 };
// The link sits under the box. It joins the crank pin to a pin that does not turn with the head.
export const LINK = { y: -72, t: 4, disc: 27 };
/** Yaw of the head (radians, + turns to +x) for crank angle a (0: pin towards z) and pin radius rc. F: the pin that stands still, [x, z]. */
export const yaw = (a, rc, F, L) => { const cx = B[0] + rc * sin(a), cz = B[1] + rc * cos(a), d = hypot(cx, cz), rf = hypot(...F), k = (rf * rf + d * d - L * L) / (2 * rf * d), at = atan2(cx, cz) - acos(max(-1, min(1, k))); let y = atan2(F[0], F[1]) - at; y -= TAU * round(y / TAU); return y; };
/** Largest and smallest yaw over one turn of the crank. */
export const span = (rc, F, L) => { let lo = 9, hi = -9; for (let i = 0; i < 360; i++) { const y = yaw(i * RAD, rc, F, L); lo = min(lo, y); hi = max(hi, y); } return [lo, hi]; };
export const F = [30.04, -8.61], ARM = hypot(F[0] - B[0], F[1] - B[1]);    // the still pin and the length of the link: chosen so that the swing is even to both sides
export const PINS = [0, 8.08, 15.62, 22], WIDTHS = [0, 30, 60, 90];        // where the crank pin can be set, and how wide the head then swings (degrees)
/** Crank angle at which the head looks straight ahead with the widest setting, while it swings from left to right. */
export const HOME = (() => { let a = 0; for (let i = 0; i < 720; i++) { const p = i * RAD / 2, q = p + RAD / 2; if (yaw(p, PINS[3], F, ARM) < 0 && yaw(q, PINS[3], F, ARM) >= 0) { let lo = p, hi = q; for (let k = 0; k < 40; k++) { const c = (lo + hi) / 2; if (yaw(c, PINS[3], F, ARM) < 0) lo = c; else hi = c; } a = lo; break; } } return a; })();
/** Side view of the cage: [distance from the shaft, z]. Rear ring, round the outside, over the front, in to the badge. */
export const CAGE = [[146, 49], [172, 52], [198, 58], [215, 68], [222.5, 82], [223.5, 97], [219, 112], [206, 123], [182, 131], [150, 137], [118, 141], [84, 143.5], [54, 144.5], [30, 145]];
const curve = (t) => { const n = CAGE.length - 1, x = max(0, min(n - 1e-9, t * n)), i = floor(x), k = x - i, p = (j) => CAGE[max(0, min(n, j))]; return [0, 1].map((c) => { const a = p(i - 1)[c], b = p(i)[c], d = p(i + 1)[c], e = p(i + 2)[c]; return 0.5 * (2 * b + (d - a) * k + (2 * a - 5 * b + 4 * d - e) * k * k + (3 * b - a - 3 * d + e) * k * k * k); }); };
/** Wire number i of the cage at t = 0 (behind) … 1 (badge): [x, y, z] in the head frame. In front the wires sweep round like the arms of an S. */
export const wire = (i, t) => { const [r, z] = curve(t), k = max(0, min(1, (206 - r) / 176)), front = t > 0.5 ? 1 : 0, a = i / D.guard.n * TAU + front * 0.85 * k * k * (3 - 2 * k); return [r * cos(a), r * sin(a), z]; };
/** Rings of the cage: [radius, z]; inside or outside the wires, so that they touch and are welded there. */
export const RINGS = [[146, 49 - 3.3], [219.4, 82], [215.9, 110.4], [118, 141 - 3.4]];
/** Outline of the base and its column: [radius, height]. */
export const BASE = [[95, 0], [98, 2.5], [98, 12.5], [95.5, 15.6], [90, 18], [81, 21.4], [72, 26], [60, 34.5], [48, 46], [38, 60], [30.5, 76], [25, 94], [22, 112], [21, 128], [21.6, 136], [23.6, 139], [23.6, 142.4], [21, 145]];
/** Chord and pitch (degrees) of a blade at radius r. */
export const chord = (r) => { const R = D.blade.R, k = max(0, min(1, (r - 21) / 125)), c = 26 + (D.blade.chord - 26) * sin(k * PI / 2) ** 1.15; return r < 146 ? c : c * sqrt(max(0, 1 - ((r - 146) / (R - 146)) ** 2.7)); }, pitch = (r) => 34 - 17 * (r - 21) / (D.blade.R - 21);
/** Middle surface of blade 0: r from the middle, v -1 (behind) … 1 (leading edge, towards the motor). The fan turns anticlockwise seen from the front. */
export const blade = (r, v) => { const s = v * chord(r) / 2 + 0.06 * max(0, r - 60), p = pitch(r) * RAD, bow = 0.07 * chord(r) * (1 - v * v), a = (s * cos(p) + bow * sin(p)) / r; return [r * cos(a), r * sin(a), D.blade.z - (s - 0.06 * max(0, r - 60)) * sin(p) - bow * cos(p) + 1.5]; };
/** Ribbons tied to the middle ring: angle round the shaft (degrees), length 132 mm. */
export const RIB = { at: [-138, -114, -46], n: 12, seg: 11, w: 9 };
