// What the plant remembers. One touch leaves a trace that fades; a second one in time adds to it and passes the limit. No three.js here.
// Two touches close the trap, about five in all start the digestion (Böhm and others, 2016). The window is given as 15-20 s there and as 30 s elsewhere: 20 s is used here.
import { clamp, smooth, lerp } from '../../kit/geo.js';
export const WINDOW = 20, LIMIT = 1.5, FEED = 5, FADE = WINDOW / Math.LN2;   // a trace of 1 has fallen to 0.5 after WINDOW seconds
export const fresh = () => ({ trace: 0, n: 0, shut: false, fed: false });
export const fade = (m, dt) => ({ ...m, trace: m.trace * Math.exp(-dt / FADE) });
export function touch(m) { const trace = m.trace + 1, shut = m.shut || trace >= LIMIT, n = m.shut || m.trace >= LIMIT - 1 ? m.n + 1 : 1; return { trace, n, shut, fed: m.fed || (shut && n >= FEED) }; }
/** Seconds left in which one more touch closes it. */
export const left = (m) => (m.trace > LIMIT - 1 ? FADE * Math.log(m.trace / (LIMIT - 1)) : 0);

/** From the closing touch on: 0 open, 1 cage. A wait, a slow start, the snap itself in a tenth of a second, a slow end. */
export const SNAP = { wait: 0.4, creep: 0.3, snap: 0.1, settle: 0.7 };
export function snap(t) {
  const a = SNAP.wait, b = a + SNAP.creep, c = b + SNAP.snap, x = clamp((t - b) / SNAP.snap);
  return 0.1 * smooth(a, b + SNAP.snap * 0.3, t) + 0.78 * lerp(x * x, x, 0.35) + 0.12 * smooth(c - SNAP.snap * 0.4, c + SNAP.settle, t);
}
