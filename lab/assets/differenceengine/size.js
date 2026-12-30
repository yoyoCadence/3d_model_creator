// Every size of the difference engine, in millimetres, and the times of one calculation. No three.js here.
// x runs along the machine (printer at the left, crank at the right), y up, +z to the reader. A column is drawn in (u, w): u = x, w = -z, so w points to the back and an angle that grows is a positive rotation.y.
export const RAD = Math.PI / 180, TAU = Math.PI * 2;
const { sin, cos, min, max } = Math; export const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
export const N = 8, COLS = ['T', 'D1', 'D2', 'D3'], NAMES = ['表值', '一階差', '二階差', '三階差'];
/** One tooth in degrees: 40 teeth, so four times 0 to 9 round a wheel and one tooth to a digit. */
export const STEP = 9;
export const D = {
  all: { x0: -470, x1: 962, z0: -170, z1: 122, h: 922 },
  pitch: 48, z0: 308, x: [0, 200, 400, 600], sx: [-100, 100, 300, 500],
  wheel: { n: 40, m: 2.5, r: 50, ra: 52.3, rf: 47.2, y0: -4, y1: 4, drum: 44, wall: 41, top: 18, nib: 4, hub: 15, bore: 10.2 },
  axle: { r: 7, up: 8, fr: 34, fy: [9, 15], f0: 9.08, nib: [30, 41.5, 1.8], ny: [8, 16], fw: 2 },
  sector: { r: 50, up: 8, left: [-3, 3], right: [-11, 3], front: [-3, 17], hub: 14, axle: 6 },
  lever: { p: 86, up: 10, warn: 4.3, gap: 0.4 },
  carry: { q: [-40, 122], step: 23.5, ramp: 18, nose: 2.6, y: [37, 41] },
  lock: { a: -31.5, L: 40, tip: 48.1, out: 6, arm: 27 },
  // slide bars under the columns: each cam (8 thick, bottom at y) moves a bar below it and a bar above it
  bed: { y0: 40, plate: [270, 278], lane: [19, 27], lane2: [35, 43], t: 5, pinion: { n: 16, m: 2 }, level: { turn: 74, lock: 98, press: 122, axle: 146, stack: 176, sector: 212 } },
  cam: { x: 762, r: 9, base: 66, roller: 6, t: 8 },
  crank: { y: 281, r: 110, x: 902, big: 60, small: 15, m: 2.5 }, top: { plate: [698, 706], shaft: 740, big: 40, small: 20, m: 2 },
  post: { u: 44, w: 66, r: 6 }, plate: { x0: -170, x1: 874, z0: -152, z1: 72 }, comb: [-166, 50, 150, 350, 550, 656], cheek: [-364, -156], base: { y0: 16, y1: 40 }, strip: { x: -19.5, w: 17, z: [60, 63], frame: [8, 4.8, 18.2], open: [3.7, 6, 16.6] },
  rack: { z: 50, y: [7, 27], bar: 5 }, rod: { x: -190, step: 20, z: 37.5, r: 2.6, n: 10 }, type: { y: 752, r: 9.4, h: 10 }, paper: { w: 172, z: 26.8, row: 12, top: 880, roll: 26 }, platen: { y: 716, z: 0, arm: 36, travel: 3.62, rod: [-383, -24], push: 2.6, bell: [-369, 134, 15, 14] }, roller: { y: 770, r: 24 / Math.PI, star: 14, arm: 1.3, hold: -31.5 }, card: { x: 395, y: 64, z: 92, w: 250, h: 31 }, throttle: { x: 838, z: 92 },
};
export const Z = (i) => D.z0 + i * D.pitch;
/** Which way the digits of a column rise: the first, third … column are mirror images, because a sector turns its two wheels opposite to itself. */
export const SIDE = [-1, 1, -1, 1];

// ---------------------------------------------------------------- one calculation = 50 parts of a turn of the cam shaft, as Babbage divided it
/** T0: where a calculation begins and ends. Every sector is clear and every finger lifted then, so this is where the wheels may be set by hand. */
export const U = 50, H = 25, T0 = -2.1;
/** Smooth start and stop (harmonic), the motion the cams are cut to. */
export const ease = (u) => 0.5 - 0.5 * cos(Math.PI * clamp(u));
const ramp = (g, [a, b]) => ease((g - a) / (b - a)); export const mod = (x, m) => ((x % m) + m) % m;
export const EV = { engage: [-2.05, 1.35], drop: [-2.05, 1.35], give: [1.4, 8], shift: [8.05, 9.85], back: [10.2, 16.5], clear: [16.6, 19.4], lockIn: [17.2, 19.6], lockOut: [23.6, 26.2], up: [-2, 1.2], down: [23, 26.2], press: [33.05, 35.2], slip: [33.66, 34.05], feed: [34.5, 37.3], ink: 34.125, carry: 9.95 };
/** Columns with an odd number give in the first half, the others in the second: both follow the same cams, half a turn apart. g = 0 … 50 is the giver's own time. */
export const giverTime = (c, t) => mod(t - (c % 2 ? 0 : H), U);
const early = (g) => (g > 40 ? g - U : g);
export const F0 = D.axle.f0;
/** Place of the zeroing fingers, in digits: from just above 9 down to 0 and back. The sector's own finger stands at F0 - finger. */
export const finger = (g) => (g < 9 ? F0 * (1 - ramp(g, EV.give)) : F0 * ramp(g, EV.back));
/** 1 = lifted clear of the wheels, 0 = among their pegs. */
export const axleLift = (g) => { const e = early(g); return e < 5 ? 1 - ramp(e, EV.drop) : ramp(e, EV.shift); };
/** 0 = in both wheels, 1 = only in the giver, 2 = clear. */
export const sectorLift = (g) => { const e = early(g); return e < 5 ? 2 * (1 - ramp(e, EV.engage)) : e < 13 ? ramp(e, EV.shift) : 1 + ramp(e, EV.clear); };
export const lockIn = (g) => (g < 21 ? ramp(g, EV.lockIn) : 1 - ramp(g, EV.lockOut));
export const stackLift = (g) => { const e = early(g); return e < 12 ? ramp(e, EV.up) : 1 - ramp(e, EV.down); };
export const press = (t) => sin(clamp((t - EV.press[0]) / (EV.press[1] - EV.press[0])) * Math.PI) ** 2;
/** The paper wants to run up all the time (there is a spring in the case above). A star with four arms on its roller holds it: the press lets go of one arm, a second pin catches the star SLIP of a line further on, and when the press goes back the star runs on until its next arm is caught. */
export const SLIP = 40 / 90, feed = (t) => SLIP * ramp(t, EV.slip) + (1 - SLIP) * ramp(t, EV.feed);
/** Turn of a carry axle, degrees, twice round in a calculation; zero when finger 0 touches in the first half. */
export const carryTurn = (t) => (t - EV.carry) * 720 / U;
/** How far finger i is past its first touch, in the half that is running. */
export const past = (i, g) => (g - EV.carry) * 720 / U - i * D.carry.step;
/** What the six cams do to their bars, as a push of the roller in mm for the giver's time g. */
export const BARS = {
  turn: { push: (g) => (1 - finger(g) / F0) * F0 * STEP * RAD * 16, max: F0 * STEP * RAD * 16 }, lock: { push: (g) => 5 * (1 - lockIn(g)), max: 5 }, press: { push: (g) => D.platen.push * press(g), max: D.platen.push },
  axle: { push: (g) => D.axle.up * axleLift(g), max: D.axle.up }, stack: { push: (g) => D.lever.up * stackLift(g), max: D.lever.up }, sector: { push: (g) => D.sector.up * sectorLift(g), max: 2 * D.sector.up },
};
