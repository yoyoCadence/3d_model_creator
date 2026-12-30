// Sizes of the trebuchet, in metres. x is where the stone goes, y up from the turf, z across the machine.
// Known: ratio of the arms 1 : 5.5, sling 5 m, stones of 15, 25 and 47 kg, box of 2 to 4 t, 168 m as the farthest shot, engine of about 12 t, ash arm,
// beech frame, hornbeam axles (reports on the machine at Nykøbing Falster, 1989). Treadwheels as on the machine at Warwick. Everything else is an estimate.
const { sin, cos, PI, cbrt, hypot, max, min } = Math;
export const TAU = PI * 2, RAD = PI / 180, range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i)), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const LONG = 6.6, SHORT = LONG / 5.5, AXLE = 5.3, TIP0 = 0.62;
export const D = {
  long: LONG, short: SHORT, axle: AXLE, hang: 1.55, boxGyr: 0.55, trough: 0.45, cocked: -(PI - Math.asin((AXLE - TIP0) / LONG)), ash: 690,
  beam: { w: (x) => (x < 0 ? 0.29 : lerp(0.29, 0.16, x / LONG)), h: (x) => (x < 0 ? 0.36 : lerp(0.36, 0.18, x / LONG)), back: 0.3 },
  rub: 0.12, axleR: 0.11, pinR: 0.06, plank: 0.3, air: 60, rho: 1.225, cd: 0.47, hook: 0.5, prong: 0.17, pouch: 2.2,
  stoneR: (kg) => cbrt(kg / 2300 * 3 / 4 / PI),
  frame: { z: 1.05, foot: 2.45, back: -6.9, front: 3.1, sill: 0.26, side: 2.55 }, box: { x: 1.1, y: 1.25, z: 1.42 }, drum: { x: -6.3, y: 1.78, r: 0.17, wheel: 1.62, z0: 1.3, z1: 2.16 }, ring: 5.35,
  turf: { x0: -8.3, x1: 5.6, z0: -3.1, z1: 4.9, h: 0.3 }, strip: { x0: -4.55, x1: 5.15, z: 4.02, w: 1.15, zero: -4.05, top: 0.2, k: 1 / 40, far: 350 },
};
/** What a visitor may choose. */
export const MASS = [2000, 2500, 3000, 3500, 1500], STONES = [15, 25, 47], SLINGS = [5, 6, 4], HOOKS = [0.5, 0.65, 0.8, 0.2, 0.35], WALLS = [160, 200, 240, 280, 120], WALL = { h: 14, t: 9 };
/** A point of the beam: s metres from the axle along the long arm, h above its middle line. */
export const onBeam = (th, s, h = 0) => [s * cos(th) + h * sin(th), D.axle + s * sin(th) - h * cos(th)];
/** From metres of the field to the place on the little range. */
export const onStrip = (x, y = 0) => [D.strip.zero + x * D.strip.k, D.strip.top + y * D.strip.k];
export const dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1], (a[2] ?? 0) - (b[2] ?? 0));
