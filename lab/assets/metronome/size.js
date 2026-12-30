// Sizes and masses of the metronome. No three.js here. Millimetres, grams, radians.
// The case is a pyramid. Everything that swings or turns lives in the frame of the front board (F): it leans back with the front face by TILT, its origin is
// where the pendulum's axle crosses the plane of the rod, y runs up the board, z out of it towards the player. The key is on the object's left (+x).
export const RAD = Math.PI / 180, TAU = 2 * Math.PI;
const { cos, sin, atan, PI, sqrt } = Math;

export const D = {
  height: 220, base: 117,                                                   // over all, and the square it stands on (published for a common pyramid model: 117 x 220 x 117)
  feet: { h: 5, r: 7.5, at: 44 }, plinth: { y: 5, h: 13 },                  // bun feet, moulded plinth
  body: { y0: 18, y1: 205, a0: 51.5, a1: 19.2, wall: 5 },                   // half widths of the pyramid at its foot and under the cap; thickness of the boards
  cap: { y: 205, h: 15 },
  recess: 17.5, cover: 4, board: 5.5,                                       // depth of the pit in front of the scale board (square to the face), thickness of cover and board
  axle: { y: 66, r: 1.5 }, lower: 18,                                       // height of the axle; how far up the board (from the axle) the fixed lower front reaches
  rod: { up: 138, down: 30, w: 3.6, t: 0.7 },
  bob: { L: 33, r: 12.5, t: 8.2, rho: 10.6e-3 },                            // fixed weight below the axle: lead in a brass shell
  slider: { m: 9, h: 17, top: 21, foot: 14, t: 3.1, clip: 1.1 },            // sliding weight, wider at the top; its upper edge is the pointer
  scale: { a0: 19, a1: 13.4, y0: 25, y1: 134.5 },                             // the printed plate: half widths, from and to (up the board)
  strip: { w: 11, h: 6, l: 104, x: 69 },                                    // a strip of wood lying ready beside the case; pushed under two feet it makes the table uneven
};
export const SLOPE = (D.body.a0 - D.body.a1) / (D.body.y1 - D.body.y0), TILT = atan(SLOPE);
/** Half width of the pyramid at height y (its outer faces). */
export const half = (y) => D.body.a0 - SLOPE * (y - D.body.y0);
/** The board's face lies recess behind the front; the rod hangs in the middle of what is left when the cover is on. */
export const Z = { board: -(D.recess - D.cover) / 2, face: (D.recess - D.cover) / 2 + D.cover, back: -(D.recess - D.cover) / 2 - D.board };
/** Origin of the board frame in the world, and the way from one to the other. */
export const A = (() => { const y = D.axle.y; return [0, y, half(y) - Z.face / cos(TILT)]; })();
export const toWorld = ([x, y, z]) => [x, A[1] + y * cos(TILT) + z * sin(TILT), A[2] - y * sin(TILT) + z * cos(TILT)];
export const toBoard = ([x, y, z]) => { const u = y - A[1], v = z - A[2]; return [x, u * cos(TILT) - v * sin(TILT), u * sin(TILT) + v * cos(TILT)]; };

// ---- the pendulum: a rod with a fixed weight below the axle and a sliding one above it
export const G = 9810, GRAVITY = G * cos(TILT);                             // the plane it swings in leans back, so only this much of the weight pulls it home
const R = D.rod, B = D.bob, S = D.slider, STEEL = 7.85e-3, line = R.w * R.t * STEEL;
export const MASS = {
  bob: PI * B.r * B.r * B.t * B.rho, rod: line * (R.up + R.down), slider: S.m,
  /** Moment of the weights about the axle without the slider, positive = hangs downwards (g mm), and their inertia (g mm2). */
  hang: 0, inertia: 0, own: S.m * (S.h ** 2 + ((S.top + S.foot) / 2) ** 2) / 12,
};
MASS.hang = MASS.bob * B.L - line * (R.up ** 2 - R.down ** 2) / 2;
MASS.inertia = MASS.bob * (B.L ** 2 + B.r ** 2 / 2) + line * (R.up ** 3 + R.down ** 3) / 3 + 900;   // 900: axle, hub and pallet disc (estimate)
/** Compound pendulum with the middle of the slider x above the axle: moment of inertia, and restoring moment per sin(angle). */
export const inertia = (x) => MASS.inertia + MASS.own + S.m * x * x, restoring = (x) => GRAVITY * (MASS.hang - S.m * x);
/** Seconds for a swing there and back at the given amplitude (series of the exact pendulum integral). */
export const period = (x, amp = 0) => { const k = sin(amp / 2) ** 2; return TAU * sqrt(inertia(x) / restoring(x)) * (1 + k / 4 + 9 * k * k / 64 + 25 * k ** 3 / 256); };
export const bpm = (x, amp = 0) => 120 / period(x, amp);                    // two beats to a period
/** The marks every such metronome carries. Where they sit on the scale follows from the swing: PLACES in works.js. */
export const MARKS = [40, 42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 63, 66, 69, 72, 76, 80, 84, 88, 92, 96, 100, 104, 108, 112, 116, 120, 126, 132, 138, 144, 152, 160, 168, 176, 184, 192, 200, 208];
export const POINT = D.slider.h / 2;                                       // a mark is read at the upper edge of the slider
export const TERMS = [['Largo', 40, 60], ['Larghetto', 60, 66], ['Adagio', 66, 76], ['Andante', 76, 108], ['Moderato', 108, 120], ['Allegro', 120, 168], ['Presto', 168, 208]];

// ---- things that stand beside the case, in the world
/** The cover leans on the back wall, face outwards. up: direction of its height, out: of its face, at: where its origin (the axle, were it closed) lies. */
export const LEAN = (() => { const cheek = Z.board + 0.3, y0 = D.lower + 0.3, z0 = -D.base / 2 - 2.6, L = D.rod.up + 2 - y0; let a = 0.2; for (let i = 0; i < 40; i++) a = atan((-half(L * cos(a)) - 0.4 - z0) / (L * cos(a))); const c = cos(a), s = sin(a); return { a, up: [0, c, s], out: [0, s, -c], at: [0, -y0 * c - cheek * s, z0 - y0 * s + cheek * c] }; })();
export const leaned = ([x, y, z]) => [-x, LEAN.at[1] + y * LEAN.up[1] + z * LEAN.out[1], LEAN.at[2] + y * LEAN.up[2] + z * LEAN.out[2]];
/** With the strip under the feet on the left (+x) the case turns about the outer edge of the other two by this much. */
export const TIP = { x: -D.feet.at - 5.2, a: Math.asin(D.strip.h / (2 * D.feet.at)) };
