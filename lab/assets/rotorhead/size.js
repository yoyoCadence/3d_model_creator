// Articulated four-blade rotor head on a teaching stand: sizes and the linkage from the hands to the blades. No three.js here. 1 = one centimetre.
// The pilot stands at +z and looks towards -z (ahead). Azimuth psi: 0 behind, 90 degrees right, 180 ahead, anticlockwise from above: x = r sin psi, z = r cos psi.
export const TAU = Math.PI * 2, RAD = Math.PI / 180, range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i)), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const { sin, cos, asin, atan2, hypot, sqrt, abs, PI } = Math;
/** The whole rotor (OH-6A): the blades on the stand are cut at CUT. */
export const ROTOR = { R: 401.3, chord: 17.1, n: 4, rpm: 483, weight: 1090, twist: -8 * RAD, cut: 96 }; ROTOR.omega = ROTOR.rpm / 60 * TAU;
/** Heights and radii of the head. flap, lag: hinge radii; horn: the pitch link takes hold on the flapping axis, HORN ahead of the blade. */
export const HEAD = { y: 124, flap: 14, lag: 20.5, grip0: 23, grip1: 37, horn: 15, root: 31, droop: -3 * RAD, low: -11 * RAD };
export const PLATE = { y: 84, ball: 6.6, rod: 19.5, stud: hypot(HEAD.horn, HEAD.flap), lead: atan2(HEAD.horn, HEAD.flap), drop: 1.6, rise: 2.0 };   // rods reach the still ring 'drop' below the middle of the ball, links leave the turning ring 'rise' above it
export const STAND = { top: 14, R: 108, col: 40, tube: 5, tubeTop: 97, mast: 3.2 };
/** Phase lag of the flapping: a little under 90 degrees because the hinge is out from the middle. The two rods are set round by that much, so that the disc goes where the stick goes. */
export const NU2 = 1 + 1.5 * HEAD.flap / ROTOR.R / (1 - HEAD.flap / ROTOR.R), LOCK = 5.5, LAG = atan2(LOCK / 8, NU2 - 1);
export const ROD_A = 2 * PI - LAG + PLATE.lead, ROD_B = ROD_A + PI / 2;                     // azimuths: A rises for stick ahead, B sinks for stick right
const onPlate = (a) => [PLATE.rod * sin(a), PLATE.rod * cos(a)]; export const PA = onPlate(ROD_A), PB = onPlate(ROD_B);
// ---------------------------------------------------------------- the linkage at rest, h = 0
export const CAR = { y: 60, pin: 46, inA: 8, outA: 6, inB: 8, outB: 7 };                      // the carriage slides on the tube with the ball, both cranks and the two pins of the fork
export const CRANK_A = { z: PA[1] - CAR.outA, x: PA[0], xin: 26 }, CRANK_B = { x: PB[0] - CAR.outB, z: PB[1], zin: PB[1] + 7 };
export const STICK = { p: [26, 60, 112], low: 9.5, up: 9, arm: 9.5, zArm: PB[1] + 7, fore: 13 * RAD, side: 10 * RAD, H: 44 };
export const FORK = { y: CAR.pin, z: 24, out: 24, in: 16, x: -26, half: 4.05 * RAD }, LEVER = { p: [-26, 61.5, 118], arm: 4.5, L: 38, rest: -6 * RAD };
FORK.travel = 2 * FORK.out * sin(FORK.half); FORK.y = CAR.pin + FORK.out * sin(FORK.half);
/** Root of f near x by Newton, with a numeric slope. */
export function solve(f, x, n = 12) { for (let i = 0; i < n; i++) { const e = f(x), d = (f(x + 1e-5) - e) / 1e-5; if (abs(e) < 1e-11) break; x -= e / d; } return x; }
const len = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Height of the carriage for the collective, 0 to 1. */
export const lift = (c) => FORK.out * (sin(lerp(-FORK.half, FORK.half, c)) + sin(FORK.half)); export const forkAngle = (c) => lerp(-FORK.half, FORK.half, c);
export const forkEnd = (c) => { const f = forkAngle(c); return [FORK.x, FORK.y + FORK.in * cos(f), FORK.z + FORK.in * sin(f)]; };                                  // the arm that points up goes back when the pins rise
export const leverEnd = (k) => [LEVER.p[0], LEVER.p[1] + LEVER.arm * cos(k), LEVER.p[2] + LEVER.arm * sin(k)];
export const ROD_C = len(forkEnd(0), leverEnd(0)); export const leverAngle = (c) => solve((k) => len(forkEnd(c), leverEnd(k)) - ROD_C, 0.3 * c);
/** The end of the stick under its joint; f > 0 pushed ahead, s > 0 to the right. */
export const stickLow = (f, s) => { const y = -STICK.low * cos(f), z = STICK.low * sin(f); return [STICK.p[0] + y * sin(s), STICK.p[1] + y * cos(s), STICK.p[2] + z]; };
export const tubeEnd = (s) => [STICK.p[0] + STICK.arm * sin(s), STICK.p[1] + STICK.arm * cos(s), STICK.zArm];
export const crankAIn = (a, h) => [CRANK_A.xin, CAR.y + h - CAR.inA * cos(a), CRANK_A.z + CAR.inA * sin(a)], crankAOut = (a, h) => [PA[0], CAR.y + h + CAR.outA * sin(a), CRANK_A.z + CAR.outA * cos(a)];
export const crankBIn = (b, h) => [CRANK_B.x + CAR.inB * sin(b), CAR.y + h + CAR.inB * cos(b), CRANK_B.zin], crankBOut = (b, h) => [CRANK_B.x + CAR.outB * cos(b), CAR.y + h - CAR.outB * sin(b), PB[1]];
const MID = lift(0.5); export const RA = len(stickLow(0, 0), crankAIn(0, MID)), RB = len(tubeEnd(0), crankBIn(0, MID));
// ---------------------------------------------------------------- the plate: a point of a ring that is tilted by (tx, tz) about the ball
/** u: how much the ring rises towards +x, v: towards +z (tangents). Returns the unit normal. */
const normal = (u, v) => { const l = hypot(u, 1, v); return [-u / l, 1 / l, -v / l]; };
/** Turns a vector by the shortest turn that takes straight up to n. */
export function lean(n, p) { const c = n[1], ax = n[2], az = -n[0], k = 1 / (1 + c), d = ax * p[0] + az * p[2]; return [p[0] * c + (-az * p[1]) + ax * d * k, p[1] * c + (az * p[0] - ax * p[2]), p[2] * c + ax * p[1] + az * d * k]; }
export const RODV = PLATE.y - PLATE.drop - CAR.y;                                             // both upright rods
/** All of the linkage for collective c (0 to 1), stick f and s (-1 to 1). */
export function linkage(c, f, s, guess) {
  const h = lift(c), sf = f * STICK.fore, ss = s * STICK.side, a = solve((x) => len(stickLow(sf, ss), crankAIn(x, h)) - RA, sf), b = solve((x) => len(tubeEnd(ss), crankBIn(x, h)) - RB, ss), oa = crankAOut(a, h), ob = crankBOut(b, h), yb = PLATE.y + h;
  let u = guess?.u ?? 0, v = guess?.v ?? 0; const at = (p, n) => { const q = lean(n, [p[0], -PLATE.drop, p[1]]); return [q[0], q[1] + yb, q[2]]; }, err = (U, W) => { const n = normal(U, W); return [len(at(PA, n), oa) - RODV, len(at(PB, n), ob) - RODV]; };
  for (let i = 0; i < 10; i++) { const e = err(u, v), d = 1e-5, eu = err(u + d, v), ev = err(u, v + d), A = (eu[0] - e[0]) / d, B = (ev[0] - e[0]) / d, C = (eu[1] - e[1]) / d, D = (ev[1] - e[1]) / d, q = A * D - B * C; u -= (e[0] * D - B * e[1]) / q; v -= (A * e[1] - C * e[0]) / q; if (hypot(...e) < 1e-10) break; }
  const n = normal(u, v); return { c, h, sf, ss, a, b, oa, ob, yb, n, u, v, pa: at(PA, n), pb: at(PB, n), k: leverAngle(c), fork: forkAngle(c) };
}
// ---------------------------------------------------------------- from the turning ring to a blade
/** Where the link of the blade at psi leaves the ring. */
export function stud(K, psi) { const a = psi + PLATE.lead, q = lean(K.n, [PLATE.stud * sin(a), PLATE.rise, PLATE.stud * cos(a)]); return [q[0], q[1] + K.yb, q[2]]; }
/** The end of the pitch horn for blade pitch t; it lies on the flapping axis, so flapping does not move it. */
export function horn(psi, t) { const r = HEAD.flap, l = HEAD.horn * cos(t), y = HEAD.y + HEAD.horn * sin(t); return [r * sin(psi) + l * cos(psi), y, r * cos(psi) - l * sin(psi)]; }
export const FLAT = 1 * RAD;                                                                 // blade pitch (at three quarters of the radius) with the collective down
export const LINK = (() => { const K = linkage(0, 0, 0); return len(stud(K, 0), horn(0, FLAT)); })();
export const pitchOf = (K, psi, t0 = 0.1) => solve((t) => len(stud(K, psi), horn(psi, t)) - LINK, t0);
// ---------------------------------------------------------------- floor: a disc with a tongue for the hands
export const FLOOR = { tongue: 47, z1: 142 };
export function floorOutline(o = 0) { const R = STAND.R + o, w = FLOOR.tongue + o, z = FLOOR.z1 + o, c = 8, a = asin(w / R), arc = (x, y, t0) => range(6, (i) => { const t = t0 - i / 5 * PI / 2; return [x + c * cos(t), y + c * sin(t)]; }); return [...range(89, (i) => { const t = a + (TAU - 2 * a) * i / 88; return [R * sin(t), R * cos(t)]; }), ...arc(-w + c, z - c, PI), ...arc(w - c, z - c, PI / 2)]; }
void sqrt;
