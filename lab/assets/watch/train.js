// The going train, the motion work under the dial and the winding work. No three.js here. Millimetres; the movement is seen from the back: x right, y up (towards the crown), z towards the viewer.
// z = 0 is the dial side of the main plate. Everything follows from one number, the swings of the balance.
import { S, TAU, RAD, P as LEVER, B as BAL, at } from './escape.js';
const { hypot, atan2, sqrt, cos, sin, PI } = Math;
export const G = {   // teeth, module, layer [from, to]
  barrel: { N: 78, m: 0.23, z: [1.6, 2.05] }, centreP: { N: 12, m: 0.23, z: [1.5, 2.15] }, centre: { N: 80, m: 0.155, z: [3.8, 4.05] }, thirdP: { N: 10, m: 0.155, z: [3.65, 4.2] },
  third: { N: 75, m: 0.14, z: [2.3, 2.55] }, fourthP: { N: 10, m: 0.14, z: [2.1, 2.75] }, fourth: { N: 80, m: 0.115, z: [3.0, 3.25] }, escapeP: { N: 8, m: 0.115, z: [2.85, 3.4] },
  cannon: { N: 12, m: 0.15, z: [-0.5, -0.1] }, minute: { N: 36, m: 0.15, z: [-0.42, -0.18] }, minuteP: { N: 10, m: 0.144, z: [-0.95, -0.42] }, hour: { N: 40, m: 0.144, z: [-0.85, -0.6] },
  ratchet: { N: 46, m: 0.2, z: [5.65, 6.0] }, crownW: { N: 30, m: 0.2, z: [5.65, 6.0] }, contrate: { N: 30, r: 3, z: [3.95, 4.4] }, stemP: { N: 12, r: 1.2, z: 2.86 },
};
const far = (a, b) => (G[a].N + G[b].N) * G[a].m / 2;
/** Centre at distance a from p and b from q; side picks one of the two. */
const meet = (p, a, q, b, side) => { const d = hypot(q[0] - p[0], q[1] - p[1]), u = (a * a - b * b + d * d) / (2 * d), h = sqrt(a * a - u * u) * side, e = [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; return [p[0] + e[0] * u - e[1] * h, p[1] + e[1] * u + e[0] * h]; };
const C = [0, 0], F = [0, -9], T = meet(C, far('centre', 'thirdP'), F, far('third', 'fourthP'), 1), E = (() => { const a = 160 * RAD, d = far('fourth', 'escapeP'); return [F[0] + d * cos(a), F[1] + d * sin(a)]; })();
/** The escapement's own frame (escape.js) stands at E, turned by LEAN. */
export const LEAN = 40 * RAD; export const place = ([x, y]) => [E[0] + x * cos(LEAN) - y * sin(LEAN), E[1] + x * sin(LEAN) + y * cos(LEAN)];
const A = (() => { const a = 65 * RAD, d = far('barrel', 'centreP'); return [d * cos(a), d * sin(a)]; })(), W = [0, A[1] + sqrt(far('ratchet', 'crownW') ** 2 - A[0] ** 2)], M = [far('cannon', 'minute') * cos(35 * RAD), far('cannon', 'minute') * sin(35 * RAD)];
export const AT = { barrel: A, centre: C, third: T, fourth: F, escape: E, lever: place(LEVER), balance: place(BAL), crownW: W, ratchet: A, minute: M };
/** Outline of a wheel or pinion, a tooth at angle 0; slim teeth as in watches. */
export const teeth = (N, m) => { const r = N * m / 2, p = TAU / N, few = N < 16, ra = r + (few ? 0.8 : 1.05) * m, rf = r - (few ? 1.25 : 1.1) * m, w = few ? 0.2 : 0.235; return Array.from({ length: N }, (_, i) => [[rf, -w - 0.05], [r, -w], [ra, -w * 0.42], [ra, w * 0.42], [r, w], [rf, w + 0.05]].map(([q, f]) => [q * cos((i + f) * p), q * sin((i + f) * p)])).flat(); };
/** Angle at which wheel b must stand so that a gap of it takes a tooth of wheel a. */
export const mesh = (Na, a0, ca, Nb, cb) => { const th = atan2(cb[1] - ca[1], cb[0] - ca[0]); return th + PI + TAU / Nb * (0.5 - Na * (a0 - th) / TAU); };
const on = (a, b, pa, pb, a0 = 0) => mesh(G[a].N, a0, AT[pa], G[b].N, AT[pb]);
/** Standing angle of every wheel at the start: pairs mesh one after the other from the barrel down. */
export const STAND = { barrel: 0, centreP: on('barrel', 'centreP', 'barrel', 'centre'), centre: 0, thirdP: on('centre', 'thirdP', 'centre', 'third'), third: 0, fourthP: on('third', 'fourthP', 'third', 'fourth'), fourth: 0, escapeP: on('fourth', 'escapeP', 'fourth', 'escape'), cannon: 0, minute: on('cannon', 'minute', 'centre', 'minute'), minuteP: 0, hour: on('minuteP', 'hour', 'minute', 'centre'), ratchet: 0, crownW: on('ratchet', 'crownW', 'ratchet', 'crownW') };
export const START = { h: 10, min: 9, s: 36 };                                                          // the time it shows when it is let go
export const REST = at(0).wheel;
/** All angles after x swings (0.4 s each), the hands moved on by `set` minutes. Positive = anticlockwise seen from the back = clockwise on the dial. */
export function pose(x, set = 0) {
  const e = at(x), wheel = e.wheel - REST, fourth = -wheel * G.escapeP.N / G.fourth.N, third = -fourth * G.fourthP.N / G.third.N, centre = -third * G.thirdP.N / G.centre.N, barrel = -centre * G.centreP.N / G.barrel.N, cannon = centre + set * TAU / 60, minute = -cannon * G.cannon.N / G.minute.N, hour = -minute * G.minuteP.N / G.hour.N;
  return { balance: e.beta, lever: e.lever, escape: wheel, fourth, third, centre, barrel, cannon, minute, hour, seconds: fourth + START.s / 60 * TAU, minutes: cannon + (START.min + START.s / 60) / 60 * TAU, hours: hour + (START.h + START.min / 60 + START.s / 3600) / 12 * TAU };
}
/** Winding: turns of the crown -> crown wheel and ratchet. Setting: turns of the crown -> minutes. */
export const wind = (turns) => { const w = -turns * TAU * G.stemP.N / G.contrate.N; return { stem: turns * TAU, crownW: w, ratchet: -w * G.crownW.N / G.ratchet.N }; };
export const SWING = 2 * S.beat; export { LEVER, BAL };
