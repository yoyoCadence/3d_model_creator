// Sizes of the toy gyroscope, millimetres. No three.js. World: y up, the pedestal stands at the origin. Body: y along the axle from the foot to the top, 0 in the middle of the wheel.
export const { PI, sin, cos, abs, min, max, hypot, sqrt, atan2, acos } = Math, TAU = PI * 2, RAD = PI / 180;
export const D = {
  // the wheel: outline [r, y] of one half, turned round the axle. A heavy rim, a thin web, a hub
  wheel: { r: 28.5, rim: 23.4, w: 6, web: 1.2, hub: 5, hubW: 9, bore: 2.2 },
  axle: { r: 2.2, tip: 32.4, cone: 4.2 },                              // points run in cups at both ends
  equator: { r: 31.6, w: 4.4, t: 1.6 },                                // flat hoop round the wheel: middle radius, width, thickness
  meridian: { r: 34, w: 5, t: 1.8 },                                   // flat hoop through both ends of the axle
  boss: { r: 4.4, in: 29.4, out: 38 },                                 // cup screws in the outer hoop
  foot: { y: -44, r: 2.6, neck: 1.55 },                                // the ball it stands on
  top: { r: 1.9, y: 56 },                                              // pin that takes the extra weights
  weight: { r: 9, h: 6, hole: 2.05, y0: 38.2 },                        // brass collars, stacked from here up
  post: { h: 78, r: 3.7, neck: 3, base: 21, cup: 3.1 },                // height of the ball centre above the floor of the tray
  tray: { r: 118, in: 107, floor: 9, rim: 19, dial: [66, 84] },
  string: { len: 420, r: 0.45, at: 15.5, w: 11 },                      // wound on the axle between hub and cup
  rack: { x: 0, z: 152, w: 118, d: 32, h: 13, pegs: [-38, -14], bobbin: 32 },
};
export const WHEEL = (() => { const w = D.wheel; return [[w.bore, w.hubW / 2], [w.hub, w.hubW / 2], [w.hub + 1, w.web / 2 + 0.6], [w.rim - 0.8, w.web / 2 + 0.2], [w.rim, w.w / 2 - 0.4], [w.rim + 0.4, w.w / 2], [w.r - 0.5, w.w / 2], [w.r, w.w / 2 - 0.5]]; })();
/** Radius of the pedestal at height y above the floor of the tray (0 above it). */
export const POST = [[21, 0], [21, 3], [19, 5], [12, 8], [6.2, 14], [4.6, 22], [3.4, 40], [3, 62], [3, 68], [3.7, 72], [3.7, 78.6]];
export const postAt = (y) => { if (y < 0 || y > POST.at(-1)[1]) return 0; let i = 0; while (i < POST.length - 2 && POST[i + 1][1] <= y) i++; const [a, u] = POST[i], [b, v] = POST[i + 1]; return v === u ? max(a, b) : a + (b - a) * (y - u) / (v - u); };
export const PIVOT = D.tray.floor + D.post.h;                          // height of the ball centre above the table
