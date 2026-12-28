// The camera's works besides the lens and the shutter: focusing cams, film path, iris wheel, print. World millimetres: +y up, the lenses look along +z.
import { REACH, SURF, STOPS, SPEEDS, travel } from './lens.js';
import { ANGLES } from './shutter.js';
const { sin, cos, PI, sqrt, atan2, asin, hypot, min, max } = Math; export const TAU = 2 * PI, RAD = PI / 180, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Film plane, the two lens axes, the mirror's middle. The ground glass lies exactly as far from the upper lens as the film from the lower one. */
export const FILM = -30, TAKE = 54, VIEW = 96, MIRROR = -2;
const lastGlass = SURF[5].z + FILM; export const SCREEN = VIEW + SURF[5].z - (lastGlass - MIRROR);

/** Focusing: the knob turns two cams on one shaft; each pushes a roller on the front plate. The outline is the inner envelope of the roller, so the travel is exactly even. */
export const CAM = { y: 75, z: 25.7, x: 31.5, wide: 2.4, r0: 3.5, roller: 1.2, turn: 280 * RAD };
const pitch = (q) => { const base = CAM.r0 + CAM.roller; return q <= CAM.turn ? base + REACH * q / CAM.turn : base + REACH * (1 - smooth(CAM.turn, TAU, q)); };
/** Cam outline at rest as [forward, up]; turning it by +q (forward → up) brings the part for travel REACH·q/turn under the roller. */
export const cam = (m = 180) => Array.from({ length: m }, (_, i) => { const q = i / m * TAU, e = 1e-4, P = (a) => [pitch((a + TAU) % TAU) * cos(-a), pitch((a + TAU) % TAU) * sin(-a)], a = P(q - e), b = P(q + e), p = P(q); let nx = b[1] - a[1], ny = a[0] - b[0]; const l = hypot(nx, ny); nx /= l; ny /= l; if (nx * p[0] + ny * p[1] > 0) { nx = -nx; ny = -ny; } return [p[0] + nx * CAM.roller, p[1] + ny * CAM.roller]; });
/** Distances engraved on the knob, metres. */
export const MARKS = [Infinity, 10, 4, 2.5, 2, 1.5, 1.2, 1].map((u) => ({ u, q: CAM.turn * travel(u * 1000) / REACH }));
/** Travel of the front plate at mark v (0 = infinity … 7 = 1 m; anything between is allowed). */
export const extAt = (v) => { const i = Math.min(6, Math.max(0, Math.floor(v))), a = MARKS[i].q, b = MARKS[i + 1].q; return (a + (b - a) * Math.min(1, v - i)) / CAM.turn * REACH; };

/** Film: 12 pictures, one every 63 mm. A roll's radius follows from the length wound on it. */
export const SPOOL = { y: [14.8, 93.2], z: -21, core: 5.6, flange: 10.9, half: 31.6, thick: 0.2, len: 830, pitch: 63 }, GATE = [22.5, 85.5];
export const roll = (len) => sqrt(SPOOL.core ** 2 + len * SPOOL.thick / PI), left = (n) => SPOOL.len - n * SPOOL.pitch, wound = (n) => 60 + n * SPOOL.pitch;
/** The free end between gate and roll (k = 0 supply below, 1 take-up above): angle from straight down (up) towards the lens, and length. */
export const tail = (k, r) => { const s = k ? 1 : -1, dy = (SPOOL.y[k] - GATE[k]) * s, dz = SPOOL.z - FILM, d = hypot(dy, dz); return { a: atan2(dz, dy) - asin(r / d), len: sqrt(d * d - r * r) }; };
/** How far a roll has turned after n pictures. */
export const turned = (k, n) => { let a = 0; const m = 40; for (let i = 0; i < m; i++) { const q = n * (i + 0.5) / m; a += SPOOL.pitch * n / m / roll(k ? wound(q) : left(q)); } return a; };

/** Iris wheel: turns GEAR times as far as a blade; where each f-number must be engraved follows. Speed wheel: ten clicks of 36 degrees, starting at 1/30. */
export const GEAR = 9.6, STOPAT = STOPS.map((N, i) => ({ N, q: (ANGLES[6] - ANGLES[i]) * GEAR })), SPEEDAT = [...SPEEDS.slice(5), ...SPEEDS.slice(0, 5)];
export const stopAt = (v) => { const i = Math.min(5, Math.max(0, Math.floor(v))), a = STOPS[6 - i], b = STOPS[5 - i]; return a * (b / a) ** Math.min(1, v - i); }, /** Angle of the iris blades at click v, from the table (finding it takes 40 ms). */ irisTurn = (v) => { const i = Math.min(5, Math.max(0, Math.floor(v))); return ANGLES[6 - i] + (ANGLES[5 - i] - ANGLES[6 - i]) * Math.min(1, v - i); }, speedAt = (v) => SPEEDAT[((Math.round(v) % 10) + 10) % 10];
export const PRINT = { x: 103, z: 6, w: 74, h: 88, yaw: 18 * RAD, lean: 10 * RAD, foot: 4.5, block: [44, 7.5, 17] };
/** Print coordinates (right, up along the paper, out of the paper) -> world. */
export const onPrint = (a, b, c = 0) => { const y = PRINT.foot + b * cos(PRINT.lean) + c * sin(PRINT.lean), d = -b * sin(PRINT.lean) + c * cos(PRINT.lean); return [PRINT.x + a * cos(PRINT.yaw) + d * sin(PRINT.yaw), y, PRINT.z - a * sin(PRINT.yaw) + d * cos(PRINT.yaw)]; };

/** Rollers at both ends of the film gate: radius, and how far their middle stands in front of the film. */
export const ROLLER = { r: 1.15, z: 1.75 };

/** Stops over (+) or under (-) the right exposure: hazy sun, f/22 at 1/30 is right. */
export const LIGHT = Math.log2(22 * 22 * 30), over = (N, speed) => LIGHT - Math.log2(N * N * speed);
