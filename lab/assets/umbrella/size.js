// Sizes of the umbrella, millimetres. No three.js. Frame of the umbrella: y = 0 at the rib pivots in the crown, y up; r = distance from the shaft.
export const { PI, sin, cos, abs, min, max, hypot, sqrt } = Math, TAU = PI * 2, RAD = PI / 180;
export const D = {
  ribs: 8, rib: 585, R: 525, length: 840,                             // rib length, half the open width, overall length
  shaft: { r: 7, top: 12, bottom: -728 }, crown: { r: 11, h: 16 }, ferrule: { top: 62 },
  joint: 275, stretcher: 280, ru: 13,                                 // stretcher pivot on the rib (from the crown), its length, pivot radius on the upper runner
  brace: { at: 98, len: 152 },                                        // short brace: where it holds the stretcher (from the runner), its length to the lower runner
  open: 112, closed: 0.9 * RAD,                                       // upper runner below the crown when open; angle of the ribs when closed
  handle: { top: -655, r: 12, outer: 15.5, hook: 34, bend: -732, button: -676 },
  runner: { up: 12, down: 9, sleeve: 76, r: 11.2, flange: 15.6, tube: 9.4 },   // from the pivot plane; the sleeve of the lower one goes into the handle
  beside: 3.4,                                                         // the stretcher runs beside its rib
  stand: { y: 812, base: 148, h: 16, post: [0, -52], clip: -712 },      // height of the crown above the table
  wire: { rib: 1.75, stretcher: 1.6, brace: 1.4 }, lift: 3.6,         // lift: the cloth lies this far outside the middle of the rib
  cloth: 0.6,                                                         // room for one layer when it is rolled up
};
export const HALF = PI / D.ribs;                                       // half the angle between two ribs
