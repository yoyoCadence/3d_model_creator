// The two stories of the mill as plain functions of time: a sack of wheat becoming flour, and the day the wind changed.
import { D, RATIO, SPUR, clamp, lerp, smooth, polar, BRAKE } from './size.js'; import * as W from './wind.js';
const { sin, cos, PI, min, max, atan2, hypot, sqrt, floor } = Math, H = D.hoist, F = D.floors, RAD = PI / 180;
export const GROUND = [H.x, 0.03, H.z];
export const start = () => ({ p: GROUND, axis: [1, 0, 0], tip: 0, turn: 0.4, flat: 0 });

// ---- the sails: 8 turns from standstill to standstill, so that the last picture looks like the first
export const T = 54; const RUN = [2.5, 6, 45.5, 49.5], TURNS = 8 * 2 * PI, WMAX = TURNS / ((RUN[3] + RUN[2] - RUN[0] - RUN[1]) / 2);
const ramp = (t, a, b) => { const u = clamp((t - a) / (b - a)); return (b - a) * (u ** 3 - u ** 4 / 2); };                      // integral of smoothstep
export const angle = (t) => WMAX * (ramp(t, RUN[0], RUN[1]) + max(0, min(t, RUN[2]) - RUN[1]) + (RUN[3] - RUN[2]) / 2 - (t < RUN[2] ? (RUN[3] - RUN[2]) / 2 : ramp(RUN[3] + RUN[2] - t, RUN[2], RUN[3])));
// ---- the sack: carried up by the windshaft through the friction wheel
const GEAR = RATIO.king * H.at / H.wheel * H.drum;                                                // metres of rope for one radian of the sails
export const UP = 7, TOP = F.bin + D.bin[1] + 0.1, LIFT = TOP - GROUND[1];
export const LAND = (() => { let t = UP; while (GEAR * (angle(t) - angle(UP)) < LIFT) t += 0.001; return t; })();
const bin = polar(D.stone.az[0] * RAD, D.hopper, 0), away = (() => { const d = [H.x - bin[0], H.z - bin[2]], l = hypot(...d); return d.map((x) => x / l); })(), EDGE = [bin[0] + away[0] * 0.52, TOP + 0.02, bin[2] + away[1] * 0.52], SPOUT = [1.95, F.meal + 0.01, 1.05], HATCH = (y) => [H.x, y, H.z], ASIDE = [H.x + 0.12, F.meal + 0.01, 1.08], OVER = 0.6;
const A = LAND, K = { swing: A + 1.8, tip: A + 3.0, empty: A + 6.0, back: A + 7.6, down: A + 11.4, at: A + 12.6, full: A + 16.4, aside: A + 17.2, hook: A + 18.8, ground: A + 22.6 }; export const KEYS = { ...K, land: LAND };
const mix = (a, b, u) => a.map((v, i) => lerp(v, b[i], u)), ease = (a, b, t) => smooth(a, b, t);
/** Height of the sack's foot, and all the rest about it. */
export function sackAt(t) {
  let p, tip = 0, flat = 0; const turn = 0.4 + 0.25 * sin(t * 0.9) * smooth(UP, UP + 3, t) * smooth(K.ground, K.ground - 3, t);
  if (t < A) p = HATCH(GROUND[1] + GEAR * (angle(max(UP, t)) - angle(UP))); else if (t < K.swing) p = mix(HATCH(TOP), EDGE, ease(A + 0.2, K.swing, t)); else if (t < K.empty) p = EDGE; else if (t < K.back) p = mix(EDGE, HATCH(TOP), ease(K.empty, K.back, t));
  else if (t < K.down) p = HATCH(lerp(TOP, SPOUT[1], ease(K.back, K.down, t))); else if (t < K.at) p = mix(HATCH(SPOUT[1]), SPOUT, ease(K.down, K.at, t)); else if (t < K.full) p = SPOUT; else if (t < K.aside) p = mix(SPOUT, ASIDE, ease(K.full, K.aside, t)); else if (t < K.hook) { const u = ease(K.aside + 0.5, K.hook, t); p = [lerp(ASIDE[0], H.x, u), SPOUT[1] + OVER * ease(K.aside, K.aside + 0.7, t), lerp(ASIDE[2], H.z, u)]; } else p = HATCH(lerp(SPOUT[1] + OVER, GROUND[1], ease(K.hook, K.ground, t)));
  tip = 118 * RAD * ease(K.swing, K.tip, t) * ease(K.empty + 0.5, K.empty - 0.6, t); flat = ease(K.tip - 0.2, K.empty - 0.5, t) * (1 - ease(K.at + 0.5, K.full - 0.2, t));
  return { p, axis: [-away[1], 0, away[0]].map((x) => x), tip, turn, flat };
}
/** How far a sack with its foot at y lifts a trap in the floor f. The leaf rests on the sack wherever it touches first. */
const PROFILE = [[0.27, 0.02], [0.27, 0.3], [0.262, 0.45], [0.24, 0.58], [0.17, 0.7], [0.1, 0.84]], LEAF = H.hatch / 2;
export const lean = (y, f) => { let a = 0; for (const [r, h] of PROFILE) { const u = LEAF - r, v = y + h - f; if (v > 0 && hypot(u, v) < LEAF) a = max(a, atan2(v, u)); } return a; };
export function trapsAt(t) {
  const y = sackAt(t).p[1], f = [F.meal, F.stone, F.bin], hand = [[K.hook - 0.6, K.ground - 1.5], [K.back - 0.9, K.down - 0.9], [K.back - 1.1, K.down - 2.6]], limit = 1.02;
  return f.map((q, i) => { let a = 0; if (t < A + 0.4) { a = min(limit, lean(y, q)); const past = y - q; if (past > 0 && past < 0.8) a = max(a, past < 0.40 ? limit : limit * max(0, 1 - ((past - 0.40) / 0.3) ** 2)); } const [u, v] = hand[i]; return max(a, 1.75 * smooth(u - 0.7, u, t) * smooth(v + 0.7, v, t)); });
}
export function grist(t) {
  const a = angle(t), w = (angle(t + 0.05) - angle(t - 0.05)) / 0.1 / WMAX, s = sackAt(t), L = (y) => (y - GROUND[1]) / H.drum;
  return { a, brake: smooth(1.6, 2.5, t) * smooth(T - 4, T - 5, t), open: smooth(0, 3, t) * smooth(T, T - 3.4, t), door: smooth(0.4, 2, t) * smooth(T - 0.6, T - 2.4, t), feed: smooth(RUN[0] + 0.5, RUN[1], t) * smooth(RUN[3] - 0.5, RUN[2], t), wind: 0.6, wave: t * 5, grip: smooth(UP - 0.5, UP, t) * smooth(A + 0.3, A, t), hoist: L(s.p[1]) + (s.tip ? 0 : 0), traps: trapsAt(t), sack: s, flour: [smooth(K.at, K.at + 0.6, t) * smooth(K.full, K.full - 0.5, t), 0] };
}
export const sounds = [{ t: 0.1, kind: 'slide', gain: 0.4 }, { t: 2, kind: 'clack', gain: 0.5 }, { t: UP, kind: 'ratchet', gain: 0.4 }, ...[F.meal, F.stone, F.bin].flatMap((f) => { let t = UP; while (GEAR * (angle(t) - angle(UP)) + 0.8 < f) t += 0.02; return [{ t, kind: 'click', gain: 0.4 }, { t: t + 1.5, kind: 'thud', gain: 0.5 }]; }), { t: K.tip, kind: 'slide', f: 1.6, gain: 0.35 }, { t: K.down, kind: 'thud', gain: 0.35 }, { t: K.at + 0.5, kind: 'slide', f: 1.4, gain: 0.3 }, { t: K.ground, kind: 'thud', gain: 0.6 }, { t: T - 4.6, kind: 'clack', gain: 0.5 }, { t: T - 0.2, kind: 'thud', gain: 0.4 }].sort((a, b) => a.t - b.t);

// ---- the wind veers by 70 degrees; the mill slows, the miller turns the cap after it, and back again
export const TV = 42; const SWING = -70 * RAD, veerAt = (t) => SWING * smooth(7.5, 10, t) * smooth(29.5, 27, t), capAt = (t) => SWING * smooth(15.5, 22, t) * smooth(39, 32.5, t);
const TAB = (() => { const N = 840, s = { a: 0, w: 0 }, out = [0]; for (let i = 1; i <= N; i++) { const t = i / N * TV; for (let k = 0; k < 4; k++) W.step(s, TV / N / 4, { wind: 7, yaw: capAt(t) - veerAt(t), brake: t < 0.8 || t > TV - 2.2 ? 1 : 0, quick: 9 }); out.push(s.a); } const k = max(1, Math.round(out[N] / (2 * PI) / 4)) * 8 * PI / out[N]; return out.map((x) => x * k); })();
export const veerAngle = (t) => { const x = clamp(t / TV) * (TAB.length - 1), i = min(TAB.length - 2, floor(x)); return lerp(TAB[i], TAB[i + 1], x - i); };
export const veer = (t) => ({ a: veerAngle(t), yaw: capAt(t), veer: veerAt(t), brake: smooth(0.2, 0.8, t) * smooth(TV - 1.6, TV - 2.2, t), wind: 0.7, wave: t * 2 * PI * 35 / TV, feed: clamp((veerAngle(t + 0.1) - veerAngle(t - 0.1)) / 0.2 / 1.2) });
export const veerSounds = [{ t: 0.4, kind: 'clack', gain: 0.5 }, ...[...Array(15).keys()].map((i) => ({ t: 15.8 + i * 0.42, kind: 'ratchet', gain: 0.25 })), ...[...Array(15).keys()].map((i) => ({ t: 32.8 + i * 0.42, kind: 'ratchet', gain: 0.25 })), { t: TV - 1.8, kind: 'clack', gain: 0.5 }];
