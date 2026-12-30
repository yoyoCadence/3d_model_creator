// Spring, wheels, escapement and the swing itself, worked out. No three.js here. Millimetres, grams, seconds, radians; a force of 1 mN is 1000 g mm/s2.
//
// The escapement of a Maelzel metronome: the escape wheel turns about x and carries two rows of teeth, half a pitch apart. Its lowest teeth cross the edge of a
// disc that is fixed on the pendulum's axle (z). A tooth lies against the face of the disc and waits. The disc has one notch; the lips of the notch are bent back
// into two slopes. When the swing brings the notch under a row, the tooth slides down the slope and pushes the pendulum on, drops through, and the next tooth,
// of the other row, falls on the face of the disc: that is the tick.
import { MARKS, RAD, TAU, bpm, inertia, restoring } from './size.js';
const { sin, atan2, hypot, abs, sign, sqrt, min, max, PI } = Math;

// ---- the escapement
export const E = {
  teeth: 18, R: 12.5, row: 3, w: 1.4, disc: 11, t: 0.7, dip: 2.6, z: -27,   // teeth in a row, tip radius of the wheel, distance of a row from the middle, width of a tooth, radius and thickness of the disc, how far the tips reach over its edge, where the disc sits on the axle
  dead: 7, slope: 6, drop: 1.05,                                            // degrees of swing before a tooth may leave the dead face; degrees the slope lasts; depth of the slope
};
export const WHEEL = [0, E.R + E.disc - E.dip, E.z], PITCH = TAU / E.teeth, STEP = PITCH / 2;   // centre of the escape wheel in the board frame; one beat turns it by STEP
const low = WHEEL[1] - E.R, outer = E.row + E.w / 2;
/** Direction (from straight up) of the outer corner of a tooth at its lowest: the corner that rides on the disc. */
export const CORNER = atan2(outer, low), DEAD = E.dead * RAD, FREE = (E.dead + E.slope) * RAD;
/** Half opening of the notch, and of notch and slopes together. */
export const NOTCH = CORNER - FREE, LIP = CORNER - DEAD;
/** How deep the face of the disc lies at an angle p from the middle of the notch: 0 on the flat, down the slope, and nothing inside the notch. */
export const depth = (p) => { p = abs(p); return p >= LIP ? 0 : p >= NOTCH ? E.drop * (LIP - p) / (LIP - NOTCH) : Infinity; };
/** How far (mm along z) the waiting tooth of row s (+1 or -1) may move when the pendulum stands at a. */
export const allowed = (a, s) => { const q = a * s; return q <= DEAD ? 0 : q >= FREE ? Infinity : E.drop * (q - DEAD) / (FREE - DEAD); };

// ---- spring and wheels
export const T = { barrel: 80, pinion: 8, m: 0.5, shift: 0.5, at: [-12.6, -18] };        // teeth, module, profile shift; the barrel lies down and back from the escape wheel (y, z)
export const RATIO = T.barrel / T.pinion, CENTRE = (T.barrel + T.pinion) / 2 * T.m, BARREL = (() => { const l = hypot(...T.at); return [0, WHEEL[1] + T.at[0] / l * CENTRE, WHEEL[2] + T.at[1] / l * CENTRE]; })();
export const SPRING = { t: 0.2, b: 6, in: 3.6, out: 17.6, E: 205e6, set: 4, turns: 7 };   // strip; radius of arbor and drum; stiffness in g/(mm s2)/1000; turns it is set up with in the empty drum; turns the key can add
export const COIL = (() => { const s = SPRING, area = PI * (s.out ** 2 - s.in ** 2) / 2, L = area / s.t, r = sqrt(s.out ** 2 - area / PI), q = sqrt(s.in ** 2 + area / PI); return { L, unwound: (s.out - r) / s.t, wound: (q - s.in) / s.t, r, q, rate: s.E * 1000 * s.b * s.t ** 3 / 12 / L * TAU }; })();   // half the room is steel, which gives the most turns
/** Torque of the spring in g mm2/s2 with the key w turns wound, and the push of a tooth on the disc. Below nothing it is nothing. */
export const torque = (w) => COIL.rate * (SPRING.set + w), push = (w) => max(0, w) > 0 ? torque(w) * 0.8 / RATIO / E.R : 0;   // 0.8: what is lost in the wheels (estimate)
export const BEATS = E.teeth * 2 * RATIO;                                   // beats to one turn of the barrel
/** Friction (all estimates, set so that the swing settles between 20 and 30 degrees as it does on the real thing). */
export const LOSS = { face: 0.085, pivot: 1e4, air: 1.6e4 };               // steel on the oiled disc; drag of the pivots (g mm2/s2); drag of the air per rad/s

// ---- one state, one step
/** a, w: angle and speed of the pendulum (positive = towards +x). beats: teeth let through, the next one is of row beats even: + , odd: -. s: how far the waiting tooth has come (mm). v: its speed while it falls. wound: turns of the key left. */
export const start = (o = {}) => ({ a: 0, w: 0, beats: 0, s: 0, v: 0, wound: 5, t: 0, gap: 0, last: null, ticks: [], amp: 0, ...o });
const HALF = STEP * E.R, INERT = 3;                                         // INERT: mass of wheel and barrel as felt at the tip of a tooth, g (estimate)
/** Moves the works on by dt (at most 1/1000 s). x: place of the slider; tilt: angle at which the rod would hang still; hold: a hand has the rod at this angle. Returns the tick that fell, or null. */
export function step(q, dt, { x, tilt = 0, hold = null }) {
  if (hold !== null) { q.w = 0; q.a = hold; }
  const F = push(q.wound), side = q.beats % 2 ? -1 : 1, room = allowed(q.a, side); let tick = null, M = -restoring(x) * sin(q.a - tilt) - LOSS.air * q.w;
  const J = inertia(x), quiet = LOSS.pivot + (q.s <= room && room === 0 ? LOSS.face * F * low : 0);
  if (F > 0 && room > 0 && room < Infinity && q.s + (q.v + F / INERT * dt) * dt >= room) { const k = E.drop / (FREE - DEAD); M += side * F * k * (1 - LOSS.face * low / k * sign(q.w * side)); q.s = room; q.v = max(0, k * q.w * side); }   // the tooth rides on the slope: virtual work
  else if (F > 0 && (q.s > 0 || room > 0)) { q.v += F / INERT * dt; q.s = min(q.s + q.v * dt, room, HALF); }
  if (room === 0 && q.s > 0 && q.s <= E.drop) { q.s = 0; q.v = 0; }        // the swing came back before the tooth was through: it is lifted out again
  if (q.s >= HALF - 1e-9) { tick = { t: q.t, side, hit: q.v, gap: q.last === null ? 0 : q.t - q.last }; q.last = q.t; q.beats++; q.s = 0; q.v = 0; q.wound = max(0, q.wound - 1 / BEATS); }
  if (hold !== null) { q.t += dt; return tick; }
  // dry friction can stop the pendulum but never start it
  const dw = M / J * dt, f = quiet / J * dt; let w = q.w + dw; if (abs(w) <= f && abs(q.w) < 0.02 && abs(M) <= quiet) w = 0; else w -= min(abs(w), f) * sign(w);
  if (q.w * w < 0 || (w === 0 && q.w !== 0)) q.amp = abs(q.a); q.w = w; q.a += w * dt; q.t += dt; return tick;
}
/** Runs until the swing is steady; returns beats a minute, the largest swing to either side, and the mean time of the beats that fall on the left and on the right. */
export function settle(x, { wound = SPRING.turns / 2, tilt = 0, a = 24 * RAD, time = 24, dt = 1 / 1000 } = {}) {
  const q = start({ a, wound }), all = []; let hi = 0, lo = 0; for (let t = 0; t < time; t += dt) { const k = step(q, dt, { x, tilt }); if (k) all.push(k); if (t > time * 0.6) { hi = max(hi, q.a); lo = min(lo, q.a); } }
  const L = all.filter((k) => k.t > time * 0.6), n = (L.length - 1) & ~1; if (n < 4) return { bpm: 0, hi, lo, stopped: all.at(-1)?.t ?? 0 };
  const run = L.slice(-n - 1), mean = (s) => { const g = run.slice(1).filter((k) => k.side === s); return g.reduce((u, k) => u + k.gap, 0) / g.length; };
  return { bpm: 60 * n / (run[n].t - run[0].t), hi, lo, right: mean(1), left: mean(-1), hit: run[n].hit };
}
/** The push of the escapement comes after the middle of the swing and holds it up a little, so a running metronome is slower than the free pendulum of size.js.
 *  SLOW: that factor at a few places of the slider, taken from the simulation with the spring half wound; the scale is cut with it. */
const SPOTS = [24, 36, 50, 66, 82, 96, 108, 118, 127], SLOW = SPOTS.map((x) => settle(x, { time: x > 90 ? 26 : 14 }).bpm / bpm(x));
export const slow = (x) => { let i = 0; while (i < SPOTS.length - 2 && x > SPOTS[i + 1]) i++; const [a, b, c] = i ? [i - 1, i, i + 1] : [0, 1, 2], p = SPOTS, f = SLOW; return f[a] * (x - p[b]) * (x - p[c]) / (p[a] - p[b]) / (p[a] - p[c]) + f[b] * (x - p[a]) * (x - p[c]) / (p[b] - p[a]) / (p[b] - p[c]) + f[c] * (x - p[a]) * (x - p[b]) / (p[c] - p[a]) / (p[c] - p[b]); };
/** Where the middle of the slider has to sit for a tempo, and the tempo for a place. */
export const tempo = (x) => bpm(x) * slow(x), place = (beat) => { let a = 5, b = 131; for (let i = 0; i < 48; i++) { const m = (a + b) / 2; if (tempo(m) > beat) a = m; else b = m; } return (a + b) / 2; };
export const PLACES = MARKS.map(place);
/** Angle of the escape wheel (about +x) and of the barrel, from the state. */
export const wheelAngle = (q) => (q.beats + q.s / HALF) * STEP, barrelAngle = (q) => -wheelAngle(q) / RATIO;
export { HALF, low as LOW };
