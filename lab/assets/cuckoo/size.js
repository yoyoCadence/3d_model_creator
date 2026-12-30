// Cuckoo clock: sizes, wheels, levers and the rules of striking. No three.js here. 1 = one millimetre; x right, y up, z towards the viewer; the hand shaft is the origin. HANG lifts all of it above the floor.
export const TAU = Math.PI * 2, RAD = Math.PI / 180, range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i)), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const { sin, cos, asin, acos, atan2, hypot, PI, floor, sqrt, abs, min, max } = Math; export const frac = (x) => x - floor(x + 1e-9);
export const HANG = 434;
/** Where two circles meet; s picks the side. */
export function meet(a, ra, b, rb, s) { const dx = b[0] - a[0], dy = b[1] - a[1], d = hypot(dx, dy), u = (ra * ra - rb * rb + d * d) / (2 * d), h = sqrt(max(0, ra * ra - u * u)); return [a[0] + (dx * u - s * dy * h) / d, a[1] + (dy * u + s * dx * h) / d]; }
// ---------------------------------------------------------------- the movement: plates, wheels, arbors
export const PLATE = { x: 34, y0: -39, y1: 34, z0: -26, z1: 10, t: 1.5 };
export const PEND = { vph: 8400, L: 191, amp: 6 * RAD, z: -42, A: [0, 31] };                     // 191 mm from the hanger to the middle of the bob
export const PERIOD = 7200 / PEND.vph, G = 9.81, LEQ = G * (PERIOD / TAU) ** 2 * 1000;          // the simple pendulum that beats as fast
export const T1 = [13, -20], S1 = [-15.5, -19];
const dist = (Na, Nb, m) => (Na + Nb) * m / 2, d12 = dist(100, 8, 0.4), M3 = 0.34, d23 = dist(96, 8, M3);
export const T2 = meet(T1, d12, [0, 0], d12, -1), T3 = meet(T2, d23, PEND.A, 18.6, 1);
const from = (p, d, a) => [p[0] + d * cos(a * RAD), p[1] + d * sin(a * RAD)];
export const S2 = from(S1, dist(64, 8, 0.6), 90), S3 = from(S2, dist(48, 8, 0.45), 101), S4 = from(S3, dist(32, 8, 0.5), 78), CW = [0, S1[1] + sqrt(dist(90, 8, 0.45) ** 2 - S1[0] ** 2)];
/** Every toothed wheel: arbor, teeth, module, middle in z, thickness. */
export const WHEEL = {
  t1: { p: T1, N: 100, m: 0.4, z: 3, t: 1.6 }, p2: { p: T2, N: 8, m: 0.4, z: 9.5, t: 15.4 }, t2: { p: T2, N: 96, m: M3, z: -9, t: 1.3 }, p3: { p: T3, N: 8, m: M3, z: -9, t: 3.6 }, cen: { p: [0, 0], N: 100, m: 0.4, z: 15.6, t: 1.2 },
  s1: { p: S1, N: 64, m: 0.6, z: -12, t: 1.6 }, q2: { p: S2, N: 8, m: 0.6, z: -12, t: 4 }, s2: { p: S2, N: 48, m: 0.45, z: 3, t: 1.4 }, q3: { p: S3, N: 8, m: 0.45, z: 3, t: 3.6 }, s3: { p: S3, N: 32, m: 0.5, z: -8, t: 1.3 }, q4: { p: S4, N: 8, m: 0.5, z: -8, t: 3.6 },
  qc: { p: S1, N: 8, m: 0.45, z: -30, t: 3.4 }, cw: { p: CW, N: 90, m: 0.45, z: -30, t: 1.4 },
  can: { p: [0, 0], N: 12, m: 0.5, z: 18.6, t: 2.6 }, min: { p: from([0, 0], 12, -128), N: 36, m: 0.5, z: 18.4, t: 1.2 }, mpi: { p: from([0, 0], 12, -128), N: 10, m: 0.48, z: 21, t: 3 }, hour: { p: [0, 0], N: 40, m: 0.48, z: 21, t: 1.3 },
};
/** Which drives which. */
export const MESH = [['t1', 'p2'], ['p2', 'cen'], ['t2', 'p3'], ['s1', 'q2'], ['s2', 'q3'], ['s3', 'q4'], ['qc', 'cw'], ['can', 'min'], ['mpi', 'hour']];
/** Angle of one tooth of each wheel when everything is at rest: a tooth always faces a gap. Wheels on one arbor may differ. */
export const PHASE = (() => { const F = Object.fromEntries(Object.keys(WHEEL).map((k) => [k, 0])); for (const [a, b] of MESH) { const A = WHEEL[a], B = WHEEL[b], al = atan2(B.p[1] - A.p[1], B.p[0] - A.p[0]), pa = TAU / A.N, f = frac((F[a] - al) / pa); F[b] = al + PI + (0.5 - f) * TAU / B.N; } return F; })();
/** Going train per tooth of the scape wheel (28 teeth, clockwise): angles, + is anticlockwise seen from the front. */
export const ESC = 28; export const going = (n) => { const e = -n * TAU / ESC, t2 = -e * 8 / 96, t1 = -t2 * 8 / 100; return { t3: e, t2, t1, hand: t1 }; };
/** Hours shown per tooth of the scape wheel. */
export const HOURS = 1 / (ESC * 12 * 12.5);
/** Striking train for s calls struck. */
export const striking = (s) => ({ s1: s * TAU / 8, s2: -s * TAU, s3: s * TAU * 6, s4: -s * TAU * 24, cw: -s * TAU / 90 });
// ---------------------------------------------------------------- chains and weights
export const CHAIN = { pitch: 5.08, wire: 0.85, w: 4.2, N: 14, z: -19 }; CHAIN.R = CHAIN.pitch * CHAIN.N / TAU;   // 14 links once round the chain wheel
export const DROP = { going: TAU * CHAIN.R, strike: TAU * CHAIN.R / 8 };          // millimetres per hour, per call
export const WEIGHT = { g: 275, L: 92, r: 15.5, goT: -180, goS: -172, free: -236, up: 100, down: 118 };   // where the hooks and the free ends are at rest, and how far the weights may rise and sink
// ---------------------------------------------------------------- the count wheel: 1 call at half past, h calls at h
export const CALLS = range(12, (i) => [i + 1, 1]).flat(), STOPS = CALLS.reduce((a, c) => [...a, a.at(-1) + c], [0]).slice(1);   // hour 1, half past 1, hour 2 … 90 in all
export const COUNT = { R: 17.5, deep: 5.4, lo: -0.3, hi: 0.55 }; const STOPSET = new Set(STOPS.map((s) => s % 90));
/** Is there a slot of the count wheel under the finger after c calls (any number of rounds)? */
export const slot = (c) => { const x = ((c % 90) + 90) % 90; for (const k of [floor(x), floor(x) + 1]) if (STOPSET.has(k % 90) && x - k >= COUNT.lo && x - k <= COUNT.hi) return true; return false; };
/** Calls struck, counted from the hour of one, when the clock has last struck the half hour h2 (2 = one o'clock, 3 = half past one …). */
export const countAt = (h2) => STOPS[(((h2 - 2) % 24) + 24) % 24];
export const callsFor = (h2) => (h2 % 2 ? 1 : ((h2 / 2 + 11) % 12) + 1);
// ---------------------------------------------------------------- the locking lever K: one finger in the cam of S2, one in the count wheel, one arm to the bird
export const LOCK = { p: [-31, 12], full: 10 * RAD, ledge: 0.22, ramp: [0.16, 0.34], off: 0.93, wall: 0.03, warn: 0.1, tip: 0.6, tip2: 0.3, rTop: 7, rCount: COUNT.R };
{ const d = hypot(S2[0] - LOCK.p[0], S2[1] - LOCK.p[1]); LOCK.cam = sqrt(d * d - LOCK.rTop ** 2); const at = (c, r, L) => meet(LOCK.p, L, c, r, 1); const c = CW, D = hypot(c[0] - LOCK.p[0], c[1] - LOCK.p[1]); LOCK.cnt = sqrt(D * D - LOCK.rCount ** 2); const a = at(S2, LOCK.rTop + LOCK.tip, LOCK.cam), b = at(c, LOCK.rCount + LOCK.tip2, LOCK.cnt); LOCK.a1 = atan2(a[1] - LOCK.p[1], a[0] - LOCK.p[0]); LOCK.b1 = atan2(b[1] - LOCK.p[1], b[0] - LOCK.p[0]); }   // directions of the two fingers with the lever fully up
/** The end of a finger with the lever at q (0 locked, 1 up). */
export const fingerCam = (q) => { const a = LOCK.a1 - (1 - q) * LOCK.full; return [LOCK.p[0] + LOCK.cam * cos(a), LOCK.p[1] + LOCK.cam * sin(a)]; };
export const fingerCount = (q) => { const a = LOCK.b1 - (1 - q) * LOCK.full; return [LOCK.p[0] + LOCK.cnt * cos(a), LOCK.p[1] + LOCK.cnt * sin(a)]; };
/** How high the cam holds the lever; f = part of a turn since locking. */
export const camLift = (f) => (f < LOCK.wall ? 0 : f < LOCK.off ? LOCK.ledge + (1 - LOCK.ledge) * smooth(...LOCK.ramp, f) : 0);
// ---------------------------------------------------------------- the lifting lever W: a snail on the hand shaft raises it twice an hour, then lets it fall
export const LIFT = { p: [-30, 1.5], full: 8 * RAD, r0: 5, r1: 9.2, from: 0.3, to: 0.93, tip: 0.6, clear: 0.27 };
{ const d = hypot(...LIFT.p); LIFT.L = sqrt(d * d - 7.2 ** 2); }
const liftTip = (w) => LIFT.a0 + w * LIFT.full; { const e = meet(LIFT.p, LIFT.L, [0, 0], LIFT.r0 + LIFT.tip, 1); LIFT.a0 = atan2(e[1] - LIFT.p[1], e[0] - LIFT.p[0]); }
export const liftEnd = (w) => [LIFT.p[0] + LIFT.L * cos(liftTip(w)), LIFT.p[1] + LIFT.L * sin(liftTip(w))];
/** h = part of the half hour gone. */
export const liftAt = (h) => clamp((h - LIFT.from) / (LIFT.to - LIFT.from));
/** What the lifting lever does to the locking lever: it touches late, so that the warning stop is in place first. */
export const pushUp = (w) => max(0, (w - 0.62) / 0.38) * LIFT.clear;
export const WARN = { r: 5.6, pin: 0.5 };   // the pin on wheel S3 and the stop on the lifting lever
{ let u = [-0.46, 0.89]; for (let i = 0; i < 40; i++) { const q = [S3[0] - WARN.r * u[0], S3[1] - WARN.r * u[1]], d = [q[0] - LIFT.p[0], q[1] - LIFT.p[1]], l = hypot(...d); u = [-d[1] / l, d[0] / l]; WARN.at = q; WARN.u = u; } }
// ---------------------------------------------------------------- eight pins on wheel S1 lift three levers on one arbor
export const PINS = { n: 8, r: 11.5, w: 0.7 }, LEVER = { p: [-32.5, -10], t: 0.8, hi: { z: -8, x: -61, toe: [[2, -1.06], [8.75, -4.65]], s: -1 }, lo: { z: -2, x: 57, toe: [[32.6, -11.8], [27.4, -11.8]], s: 1 }, gong: { z: -5, toe: [[2, 0.1], [8.6, 0.45]], s: -1 } };
const segd = (p, a, b) => { const u = [b[0] - a[0], b[1] - a[1]], k = clamp(((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2)); return hypot(p[0] - a[0] - k * u[0], p[1] - a[1] - k * u[1]); };
/** The smallest turn of a lever that leaves room for the pins, for a pin wheel turned by a. */
export function toeAngle(L, a) {
  const s = PINS.w + LEVER.t, P = range(PINS.n, (i) => { const b = PINS.a0 + a + i * TAU / PINS.n; return [S1[0] + PINS.r * cos(b) - LEVER.p[0], S1[1] + PINS.r * sin(b) - LEVER.p[1]]; });
  const free = (r) => { const c = cos(L.s * r), d = sin(L.s * r), t = L.toe.map(([x, y]) => [x * c - y * d, x * d + y * c]); return P.every((p) => segd(p, ...t) >= s - 1e-9); }; if (free(0)) return 0;
  let r = 0; const st = 0.1 * RAD; while (!free(r) && r < 0.8) r += st; let lo = r - st, hi = r; for (let i = 0; i < 20; i++) { const k = (lo + hi) / 2; if (free(k)) hi = k; else lo = k; } return hi;
}
PINS.a0 = 0.1293; const NTAB = 180, TAB = {}; const table = (n) => (TAB[n] ??= range(NTAB + 1, (i) => toeAngle(LEVER[n], i / NTAB * TAU / PINS.n)));
/** Turn of a lever (radians) over one call, f from 0 to 1. */
export const lever = (n, f) => { const t = table(n), x = frac(f) * NTAB, i = min(NTAB - 1, floor(x)), a = t[i], b = t[i + 1]; return abs(a - b) > 0.06 ? a : a + (b - a) * (x - i); };

// ---------------------------------------------------------------- bellows, whistles, gong, bird
export const BELL = { w: 33, L: 50, x: 57.5, base: 60, shut: 9, z0: -58, z1: -8, m: 0.024, flue: 0.42 };          // one-day clocks use 40 x 60 or 33 x 50; hinge at the back
export const PIPE = { w: 23, d: 27, H: 120, y0: -60, wall: 3.2, zc: -32.5, hi: 988, lo: 831, end: 8 };              // stopped wooden whistles; the depth of the stopper sets the note
/** Inside length of a stopped whistle for a note: a quarter of the wave, less the end. */
export const stopped = (f) => 343000 / (4 * f) - PIPE.end;
/** How far the front edge of a bellows is lifted when its lever has turned by r. */
export const armOf = (n) => abs(LEVER[n].x - LEVER.p[0]); export const lifted = (n, r) => armOf(n) * sin(r);
export const FULL = { hi: lifted('hi', max(...table('hi'))), lo: lifted('lo', max(...table('lo'))), gong: max(...table('gong')) };
/** Seconds a bellows needs to fall: its weight presses the air out through the flue of the whistle. */
export const fallTime = (n) => { const A = BELL.w * BELL.L * 1e-6, V = A * FULL[n] / 2000, p = BELL.m * G / 2 / A * 1.0, v = sqrt(2 * p / 1.2); return V / (0.6 * v * (PIPE.w - 2 * PIPE.wall) * BELL.flue * 1e-6); };
/** The bird stands on an arm that turns about an upright rod. The locking lever has an arm 40 mm high; a link takes its push to a crank on that rod. */
export const BIRD = { p: [-52.5, 13], R: 60, y: 92, swing: 28.9 * RAD, up: 40, z: 20.2, linkY: 52 };
{ const d = BIRD.up * sin(LOCK.full); BIRD.crank = d / (2 * sin(BIRD.swing)); BIRD.link = LOCK.p[0] - d / 2 - BIRD.p[0]; }
/** Top of the lever's arm; it stands upright when locked. */
export const armTop = (q) => [LOCK.p[0] - BIRD.up * sin(q * LOCK.full), LOCK.p[1] + BIRD.up * cos(q * LOCK.full)];
/** Direction of the bird's arm seen from above (0 = to the right, + = towards the door) for the lever at q. */
export function birdAt(q) { const x = armTop(q)[0] - BIRD.p[0]; let a = 0; for (let i = 0; i < 12; i++) { const e = hypot(x + BIRD.crank * sin(a), BIRD.crank * cos(a) - BIRD.crank) - BIRD.link, h = 1e-5, e2 = hypot(x + BIRD.crank * sin(a + h), BIRD.crank * cos(a + h) - BIRD.crank) - BIRD.link; a = clamp(a - e * h / (e2 - e), -1.2, 1.2); } return a; }
export const BIRDS = [birdAt(0), birdAt(1)];
/** 0 inside, 1 at the door. */
export const birdOut = (q) => clamp((birdAt(q) - BIRDS[0]) / (BIRDS[1] - BIRDS[0]));
/** The two leaves of the door hang on loose loops of wire: they stay shut until the bird is a third of the way. */
export const doorAt = (b) => 100 * RAD * smooth(0.24, 0.62, b);
