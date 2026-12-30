// Swimming by jets, worked out in small steps. cm, g, s (dynes). No three.js here.
// Water goes out through the funnel for about half of each cycle and comes back in beside the head for the other half. The jet leaves below the
// middle of the body, so every push also tips the shell; the gas chambers sit above the living chamber and swing it back like a pendulum.
import { D, R, TAU, RAD, SOMA, clamp, lerp, smooth, volume } from './size.js';
const { sin, cos, PI, hypot, max, min, exp, abs, sqrt } = Math;
/** Volumes, weights and levers, from the shell of size.js. */
export const BODY = (() => { const living = volume(-D.living, 0), gas = volume(-14.5, -D.living), wall = 0.13 * (living + gas) * 0.62, out = living + gas + wall, mass = out * 1.026; return { living, gas, wall, out, mass, added: 0.5 * out * 1.026, area: PI * 4.45 * 6.1 * 0.8, cd: 0.48, meta: 0.55, inertia: mass * 6.2 * 6.2 * 0.62 }; })();
export const JET = { quiet: { period: 60 / 35, stroke: 11, jet: 0.45 }, swim: { period: 1.0, stroke: 34, jet: 0.5 }, dash: { period: 0.8, stroke: 46, jet: 0.42 }, hole: 1.35, rho: 1.026, lever: 5.2, inlet: 4 };
/** Share of the stroke still inside at phase f (0 … 1), and how fast it leaves. */
export const fill = (f, on) => (f < on ? 0.5 + 0.5 * cos(PI * f / on) : 0.5 - 0.5 * cos(PI * (f - on) / (1 - on)));
const flow = (f, on, V, T) => (f < on ? V * PI / (2 * on * T) * sin(PI * f / on) : -V * PI / (2 * (1 - on) * T) * sin(PI * (f - on) / (1 - on)));
/** One swimmer on a line. aim: +1 funnel forward (goes shell first), −1 funnel bent back (goes head first). */
export function createSwimmer(kind = 'quiet') {
  const s = { t: 0, f: 0.9999, x: 0, v: 0, p: 0, w: 0, u: 0, kind, next: kind, in: 1, aim: 1, power: 0 };
  s.step = (h) => {
    let J = JET[s.kind]; s.f += h / J.period; if (s.f >= 1) { s.f -= 1; s.kind = s.next; J = JET[s.kind]; } const q = flow(s.f, J.jet, J.stroke, J.period), out = q > 0; s.u = out ? q / JET.hole : 0; s.q = q; s.in = fill(s.f, J.jet);
    const slack = s.kind === 'quiet' ? 0.12 : 1, thrust = out ? JET.rho * q * s.u * slack : -JET.rho * q * (q / (JET.hole * JET.inlet)) * 0.5 * slack, drag = 0.5 * JET.rho * BODY.cd * BODY.area * s.v * abs(s.v) + 6 * s.v, F = -thrust * cos(16 * RAD) * s.aim; s.thrust = thrust; s.power = out ? 0.5 * JET.rho * q * s.u * s.u : 0;
    s.v += (F - drag) / (BODY.mass + BODY.added) * h; s.x += s.v * h; const g = 981, back = -(BODY.mass * g * BODY.meta) * sin(s.p); s.w += (back + thrust * JET.lever * 0.55 * s.aim - 5200 * s.w - 900 * s.w * abs(s.w)) / BODY.inertia * h; s.p += s.w * h; s.t += h; return s;
  };
  return s;
}
/** A steady lap: n strokes that end as they began, as pictures (fps). Returns { pics, dist, v }. */
export function lap(kind, n, fps = 60) { const s = createSwimmer(kind); s.f = 0; const T = JET[kind].period, h = 1 / 960; for (let i = 0; i < 40 * T / h; i++) s.step(h); s.f = 0; const x0 = s.x, pics = [], N = Math.round(n * T * fps); for (let i = 0; i <= N; i++) { pics.push({ x: s.x - x0, v: s.v, p: s.p, u: s.u, in: s.in }); if (i < N) for (let k = 0; k < Math.round(1 / fps / h); k++) s.step(h); } return { pics, dist: s.x - x0, v: (s.x - x0) / (n * T), T: n * T }; }
void R; void TAU; void SOMA; void clamp; void lerp; void smooth; void hypot; void max; void min; void exp; void sqrt;
