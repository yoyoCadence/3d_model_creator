// Sizes of the praxinoscope, millimetres. No three.js. The drum turns about y; x to the right, z towards the reader, table at 0.
export const { PI, sin, cos, tan, abs, min, max, hypot, sqrt, floor, round, atan2, asin, acos } = Math, TAU = PI * 2, RAD = PI / 180;
export const N = 12;                                                       // pictures, and mirrors
export const D = {
  drum: { r: 107.5, wall: 2, y0: 116, floor: 118, top: 180 },               // tin drum, open at the top
  strip: { len: 659, w: 54, t: 0.4 },                                      // a paper strip, 12 pictures
  mirror: { y0: 119, y1: 198.5, t: 1.6 },                                  // looking glasses round a core
  base: { r: 88, x: 152, r2: 46, y0: 5, y1: 19 },
  pulley: { r: 24, y0: 100, y1: 110 }, wheel: { r: 36, x: 152, arm: 26 },    // belt from the crank wheel to the drum
  belt: 105, lamp: { dish: 234, candle: 292, shade0: 314, shade1: 374, r0: 60, r1: 24, rod: 58, top: 398 },
  park: { x: -236, y: 5 },                                                 // tray for the other strip
};
export const RS = D.strip.len / TAU;                                       // radius of the strip when it stands in the drum
export const A = RS / 2;                                                   // distance of the mirrors from the middle: half of that, so every picture appears right in the middle
export const FACE = 2 * A * tan(PI / N);                                   // width of one mirror
export const Y0 = D.drum.floor + 0.3;                                      // foot of the strip
export const RATIO = D.wheel.r / D.pulley.r;                               // turns of the drum for one turn of the crank
/** Where the reader's eye is meant to be: degrees above the drum. */
export const EYE = 32;
/** Angle of picture (and mirror) k round the drum, from z towards x. The pictures run against the way the drum turns. */
export const angle = (k) => -k * TAU / N;
/** The belt: straight runs along two tangents and round both wheels. s: 0 … 1 → [x, z]. */
export const BELT = (() => { const r1 = D.pulley.r + 2, r2 = D.wheel.r + 2, d = D.wheel.x, b = asin((r2 - r1) / d), run = sqrt(d * d - (r2 - r1) ** 2), a1 = PI - 2 * b, a2 = PI + 2 * b, L = 2 * run + r1 * a1 + r2 * a2; return { r1, r2, d, b, run, a1, a2, L, at(s) { let q = ((s % 1) + 1) % 1 * L; const c = cos(b), n = sin(b); if (q < run) { const k = q / run; return [r1 * -n + (d + r2 * -n - r1 * -n) * k, -(r1 * c + (r2 * c - r1 * c) * k)]; } q -= run; if (q < r2 * a2) { const a = -PI / 2 - b + q / r2; return [d + r2 * cos(a), r2 * sin(a)]; } q -= r2 * a2; if (q < run) { const k = q / run; return [d - r2 * n + (r2 * n - r1 * n - d) * k + 0 * k, r2 * c + (r1 * c - r2 * c) * k]; } q -= run; const a = PI / 2 + b + q / r1; return [r1 * cos(a), r1 * sin(a)]; } }; })();
