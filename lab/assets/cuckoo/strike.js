// The clock as a machine: hand shaft, warning, locking, count wheel, bellows, bird. Steps of a millisecond; no three.js, no list of times.
import { STOPS, LOCK, WARN, DROP, WEIGHT, FULL, frac, clamp, camLift, slot, liftAt, pushUp, lever, lifted, fallTime, countAt, callsFor } from './size.js';
const { floor, min, max, sign, abs, round } = Math; void WARN;
export const H = 0.001;
/** Work the falling weight gives to one call, joules; about half is lost in the teeth. */
export const WORK = WEIGHT.g / 1000 * 9.81 * DROP.strike / 1000 * 0.5;
/** The fan holds the pace. DRAG is set so that a call takes about a second and a half; the real figure was not found. */
const MASS = 0.0009, DRAG = 0.0205, LIFTWORK = { hi: 0.024 * 9.81 * 0.5, lo: 0.024 * 9.81 * 0.5 };
/** h2 = half hours shown by the hands, any real number (20 = ten o'clock); half hours that are whole numbers are struck. */
export function createClock(h2 = 20.3, { mute = false } = {}) {
  const FALL = { hi: fallTime('hi'), lo: fallTime('lo') }, c0 = countAt(floor(h2));
  const s = { h2, c: c0, v: 0, q: 0, w: liftAt(frac(h2)), hi: 0, lo: 0, gong: 0, mute, power: true, run: 0, struck: 0, last: 0, events: [], t: 0, state: 'locked', trip: 0 };
  if (s.w > 0.99) { /* started just before the hour: let it warn first */ }
  s.step = (dh2 = 0) => {
    s.t += H; s.h2 += dh2; const f = frac(s.h2), w = liftAt(f); s.w = w >= s.w ? w : max(w, s.w - H / 0.05);                                     // up along the snail, down by its own weight
    const p = frac(s.c), push = max(pushUp(s.w), s.trip), want = max(camLift(p), slot(s.c) ? 0 : 0.96, push); s.q = want >= s.q ? min(want, s.q + H / 0.012) : max(want, s.q - H / 0.06); s.trip = max(0, s.trip - H / 0.25);
    // held by the lever in the notch, or by the pin of S3 against the warning stop
    const atNotch = p < 0.004 && s.q < LOCK.ledge * 0.97, warned = s.w > 0.45 && abs(p - LOCK.warn) < 0.004 && s.trip < 0.01;
    if (atNotch || warned) { if (s.v) s.events.push({ kind: atNotch ? 'lock' : 'warn', n: s.run }); if (atNotch) { s.c = round(s.c); if (s.run) { s.last = s.run; s.run = 0; } } s.v = 0; s.state = atNotch ? 'locked' : 'warned'; }
    else if (!s.power) { s.v = 0; s.state = 'down'; }
    else {
      if (!s.v) { s.events.push({ kind: 'go', from: s.state }); } s.state = 'runs'; const d = 0.002, load = s.mute ? 0 : ['hi', 'lo'].reduce((a, n) => a + LIFTWORK[n] * max(0, (lifted(n, lever(n, p + d)) - lifted(n, lever(n, p))) / 1000 / d), 0);
      s.v = max(0.05, s.v + (WORK - load - DRAG * s.v * s.v) / MASS * H); const c1 = s.c + s.v * H; if (floor(c1 + 1e-9) > floor(s.c + 1e-9)) { s.run++; s.struck++; } s.c = c1;
    }
    for (const n of ['hi', 'lo']) { const to = s.mute ? 0 : lifted(n, lever(n, frac(s.c))) / FULL[n]; if (to >= s.hi && n === 'hi') { s.hi = to; s.fh = 0; } else if (n === 'lo' && to >= s.lo) { s.lo = to; s.fl = 0; } else { const k = n === 'hi' ? 'fh' : 'fl'; if (!s[k] && s[n] > 0.5) { s[k] = 1; s.events.push({ kind: n === 'hi' ? 'cuck' : 'oo' }); } s[n] = max(to, s[n] - H / FALL[n]); } }
    { const to = lever('gong', frac(s.c)) / FULL.gong; if (to >= s.gong) { s.gong = to; s.fg = 0; } else { s.gong = max(to, s.gong - H / 0.05); if (!s.fg && s.gong <= to + 1e-9) { s.fg = 1; s.events.push({ kind: 'gong' }); } } }
  };
  /** Lets the striking train go once more without the hands: the count wheel then runs ahead. */
  s.let = () => { if (s.state === 'locked') s.trip = 0.5; };
  s.right = () => callsFor(floor(s.h2 + 1e-6)); void sign; void clamp; void STOPS;
  return s;
}
