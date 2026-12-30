// Every size of the machine in millimetres: +x to the right, +y up from the floor, +z towards the clerk; the front of the iron plate is z = 0. No three.js in here.
import { WAVES } from './tide.js';
const { sin, cos, atan2, acos, hypot, sqrt, PI } = Math; export const TAU = PI * 2, RAD = PI / 180;

export const D = {
  all: { w: 1000, h: 1820, d: 770 },                              // the machine of 1872 in the museum: 1820 x 1000 x 770
  foot: { r: 34, h: 34 }, board: { y0: 34, y1: 78, d: 770 }, plinth: { y0: 78, y1: 236, w: 944, d: 470, z: -45 },
  side: { x: 455, t: 24, z0: -214, z1: 14, y0: 236, y1: 1662 },   // cast-iron end frames
  plate: { x: 443, y0: 244, y1: 1660, t: 8, niche: { x0: 152, y1: 716, r: 26 }, slots: { x0: -404, x1: 332, up: [1222, 1288], down: [1092, 1158] } },
  crown: { y0: 1662, y1: 1706, top: 1820 },
  pitch: 72, x0: -396, mid: 1190, reach: 175, hang: 185, cord: { z: 58, r: 1.2, top: 1602, tie: 758 },
  crank: { r: 50, max: 44, ring: [53, 64] }, yoke: { z: 18, half: 56, h: 24, guide: 78, rod: 3.6 }, pulley: { r: 36, w: 11 },
  layer: [-20, -34, -48], wheel: 6, back: { z: -56, t: 8, h: 26 }, line: -108.6, bevel: { n: 20, r: 19 },
  drum: { r: 118, y0: 292, y1: 648, turn: 60, wheel: 120, m: 1.25, wormR: 8, gear: 266 }, paper: { y0: 306, y1: 634, mid: 470 }, pen: { az: 55 * RAD, gap: 27, days: 1 },
  roll: { r: 24, dx: 66, dz: -160 }, dial: { x: -10, hour: 398, year: 590, r: 80 }, hand: { x: -300, y: 480, r: 126, z: 66 }, drive: { x: -300, y: 298, w: 150 }, post: -418,
};
/** The eleven places where the cord hangs straight down, then the pen: strand 0 is tied, 1 to 10 go up and down between the pulleys, 11 carries the pen. */
export const strand = (j) => D.x0 + D.pitch * j;
/** Middle of a constituent: x, height of its crank axle, mean height of its pulley, and which way is "more tide" (up for the upper row, down for the lower). */
export const UNITS = WAVES.map((w, i) => { const s = w.low ? -1 : 1; return { ...w, x: strand(i) + D.pitch / 2, s, y: D.mid + s * D.reach, pulley: D.mid + s * (D.reach + D.hang) }; });
export const GUIDE = { x: strand(10) + D.pitch / 2, y: D.cord.top };
const reach = D.drum.r + D.pen.gap;
export const DRUM = { x: strand(11) - reach * sin(D.pen.az), z: D.cord.z - reach * cos(D.pen.az) };

// ---- the paper: from the full roll (right, behind) round the drum to the empty roll (left, behind). az: 0 is the front of the drum, + towards the right.
const tangent = (side) => {                                        // where the paper touches the drum when it comes from the slit of a roll
  const q = [side * (D.roll.dx + D.roll.r * 0.72), D.roll.dz + D.roll.r * 0.7], d = hypot(...q), a = atan2(q[0], q[1]), az = a - side * acos(D.drum.r / d) ; return { az, q, p: [D.drum.r * sin(az), D.drum.r * cos(az)], len: sqrt(d * d - D.drum.r ** 2) };
};
export const SHEET = { left: tangent(-1), right: tangent(1) };
export const PER_HOUR = TAU / (D.drum.turn * 24), MM_DAY = PER_HOUR * 24 * D.drum.r;   // turn of the drum in an hour, and the paper that passes in a day
/** Where a mark is that was drawn `ago` hours before now (negative: paper still to come), in the frame of the drum's axis: [x, z, azimuth of the paper's face], or null once it is inside a roll. */
export function onPaper(ago, lift = 0) {
  const az = D.pen.az - ago * PER_HOUR, L = SHEET.left, R = SHEET.right, r = D.drum.r + lift;
  if (az >= L.az && az <= R.az) return [r * sin(az), r * cos(az), az];
  const e = az < L.az ? L : R, u = (az < L.az ? L.az - az : az - R.az) * D.drum.r / e.len; if (u > 0.94) return null;
  return [e.p[0] + (e.q[0] - e.p[0]) * u + lift * sin(e.az), e.p[1] + (e.q[1] - e.p[1]) * u + lift * cos(e.az), e.az];
}
export const WINDOW = { drum: (D.pen.az - SHEET.left.az) / PER_HOUR, all: (D.pen.az - SHEET.left.az + SHEET.left.len * 0.94 / D.drum.r) / PER_HOUR };   // hours until a mark leaves the drum, and until it is gone

// ---- wheelwork: a on the arbor drives b, c on the same stud drives d on the crank axle; p is the distance arbor to stud. Found by trying all tooth numbers that fit (see check.mjs).
export const TRAIN = { M2: [37, 43, 64, 57, 70], S2: [47, 47, 75, 75, 68], N2: [38, 55, 59, 43, 83], K1: [36, 60, 61, 73, 74], O1: [31, 58, 60, 69, 72], K2: [51, 82, 79, 49, 88], L2: [35, 62, 68, 39, 84], P1: [53, 74, 55, 79, 81], M4: [62, 71, 104, 47, 86], MS4: [61, 57, 79, 43, 85] };
export const FULL = 176.5;                                         // arbor to stud plus stud to crank axle; a little more than the straight line, so the stud stands to one side
export const turns = (id) => { const [a, b, c, d] = TRAIN[id]; return a * c / (b * d); };   // of the crank for one turn of the long shaft
/** Third corner of a triangle over the points A and B, at p from A and q from B, on the given side. */
export const corner = (A, B, p, q, side = 1) => { const dx = B[0] - A[0], dy = B[1] - A[1], d = hypot(dx, dy), y = (d * d + p * p - q * q) / (2 * d), x = side * sqrt(Math.max(0, p * p - y * y)); return [A[0] + dx * y / d + dy * x / d, A[1] + dy * y / d - dx * x / d]; };
export const lerp = (a, b, t) => a + (b - a) * t;
