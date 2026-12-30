// Sizes of the abacus, millimetres. No three.js. It lies flat: x to the right (units on the right), y up, z towards the reader. 0 in the middle of the frame, on the table.
export const { PI, sin, cos, abs, min, max, hypot, sqrt, floor, round, tan, atan2 } = Math, TAU = PI * 2, RAD = PI / 180;
export const D = {
  rods: 13, pitch: 14.2, upper: 1, lower: 4,
  frame: { w: 206, d: 70, h: 17.4, low: 14.5, side: 9.2, rail: 8.5, y0: 1.2 },   // outside; top of the ends, top of the rails and beam (low, so that a finger reaches the outermost bead); width of ends and rails; four small feet
  bead: { r: 6.7, t: 6.6, hub: 2.7, hole: 1.35, edge: 0.7 },             // the double cone: radius, thickness along the rod, radius of the flat round the hole
  rod: { r: 1.12, y: 10.2 },
  beam: { d: 6, y0: 4.6, dots: 3 },                                      // the bar between five and ones; a dot on every third rod
  play: 7,                                                               // how far a bead travels
  reel: { r: 7.6, w: 10.4, z: 52, y: 8.8, cover: 0.85 },                    // number wheels in front, one for each rod
  board: { w: 156, h: 41, z: -58, tilt: -16, y: 6.4 },                   // the card behind that says what is going on
  sheet: { x: -36, z: 97, w: 132, d: 52 },                               // the table of partners lying in front
  pencil: { x: 66, z: 94, len: 74, r: 3.6, turn: 24 },
  pick: { r: 1.75, len: 46, x: [90, 98.5], z: -55 },                     // two sticks: the blue one is the first finger, the red one the thumb
};
const F = D.frame, B = D.bead;
export const ZT = -F.d / 2 + F.rail, ZB = F.d / 2 - F.rail;              // inside faces of the far and the near rail
export const BEAM = [ZT + B.t + D.play, ZT + B.t + D.play + D.beam.d];   // far and near face of the beam: 5 beads + 2 × play + beam fill the inside
export const rodX = (i) => ((D.rods - 1) / 2 - i) * D.pitch;             // rod 0: units, on the right
/** z of a bead. The upper one: k = 0 away from the beam, 1 pressed on it. A lower one (n = 0 nearest the beam): k = 0 down, 1 up. */
export const upperZ = (k) => ZT + B.t / 2 + D.play * k, lowerZ = (n, k) => BEAM[1] + B.t * (n + 0.5) + D.play * (1 - k);
/** Outline of one half of a bead: [distance from the rod, distance from its middle plane]. */
export const HALF = (() => { const h = B.t / 2, g = B.edge / 2; return [[B.hole, h - 0.3], [B.hole + 0.3, h], [B.hub, h], [B.hub + 0.35, h - 0.16], [B.r - 0.5, g + 0.5], [B.r - 0.12, g + 0.12], [B.r, 0]]; })();
/** Where the ball at the end of a stick sits when it pushes a bead: this high over the rod, and this far from the middle of the bead (0.03 mm of air). */
export const GRIP = (() => { const y = 6.2, off = (z) => HALF.slice(1).reduce((m, [r1, z1], i) => { const [r0, z0] = HALF[i], dr = r1 - r0, dz = z1 - z0, t = max(0, min(1, ((y - r0) * dr + (z - z0) * dz) / (dr * dr + dz * dz))); return min(m, hypot(y - r0 - dr * t, z - z0 - dz * t)); }, 99); let a = 0.5, b = 6; for (let i = 0; i < 40; i++) { const z = (a + b) / 2; if (off(z) < D.pick.r + 0.03) a = z; else b = z; } return { y, z: b }; })();
