// What the piano plays by itself: notes as [start, length, key, loudness], seconds. No three.js here.
import { noteOf, strings, NOTES } from './scale.js';
const E = 0.232 / 1;                                                                                        // one sixteenth of Für Elise
/** One hand, bar by bar: 'E5' is a sixteenth, 'A4:3' lasts three, '.' rests. held: notes ring until the next change of `hold`. */
const hand = (bars, unit, start, loud, legato = 1) => { const out = []; let t = start; for (const w of bars.join(' ').split(/\s+/)) { const [a, l] = w.split(':'), d = (l ? +l : 1) * unit; if (a !== '.') for (const k of a.split('+')) out.push([t, d * legato, noteOf(k), loud]); t += d; } return out; };

// Beethoven, Bagatelle in A minor "Für Elise", WoO 59 (written 1810): the theme, the short middle part and the theme again
const theme = ['E5 D#5 E5 B4 D5 C5', 'A4:2 . C4 E4 A4', 'B4:2 . E4 G#4 B4', 'C5:2 . E4 E5 D#5', 'E5 D#5 E5 B4 D5 C5', 'A4:2 . C4 E4 A4', 'B4:2 . E4 C5 B4'];
const under = ['.:6', 'A2 E3 A3 .:3', 'E2 E3 G#3 .:3', 'A2 E3 A3 .:3', '.:6', 'A2 E3 A3 .:3', 'E2 E3 G#3 .:3'];
const right = ['E5 D#5', ...theme, 'A4:2 . B4 C5 D5', 'E5:3 G4 F5 E5', 'D5:3 F4 E5 D5', 'C5:3 E4 D5 C5', 'B4:2 . E4 E5 .', '. E5 E6 . . D#5', 'E5 . . D#5 E5 D#5', ...theme, 'A4:8'];
const left = ['.:2', ...under, 'A2 E3 A3 .:3', 'C3 G3 C4 .:3', 'G2 G3 B3 .:3', 'A2 E3 A3 .:3', 'E2 E3 E4 . . E4', 'E5 . . D#5 E5 .', '. D#5 E5 . . .', ...under, 'A2 E3 A3:6'];
const bagatelle = [...hand(right, E, 0.35, 0.8), ...hand(left, E, 0.35, 0.6, 2.2)];

// "Ah! vous dirai-je, maman", the French tune (about 1740) known as 小星星, with a plain left hand
const Q = 0.6, tune = (a) => a.split(' ').join(' ').split(/\s+/);
const star = [...hand(['C5 C5 G5 G5 A5 A5 G5:2', 'F5 F5 E5 E5 D5 D5 C5:2', 'G5 G5 F5 F5 E5 E5 D5:2', 'G5 G5 F5 F5 E5 E5 D5:2', 'C5 C5 G5 G5 A5 A5 G5:2', 'F5 F5 E5 E5 D5 D5 C5:3'], Q, 0.35, 0.8, 0.94),
  ...hand(['C3 C4 E4 C4 F4 C4 E4 C4', 'D4 B3 C4 A3 F3 G3 C3:2', 'E4 C4 D4 B3 C4 G3 B3 G3', 'E4 C4 D4 B3 C4 G3 B3 G3', 'C3 C4 E4 C4 F4 C4 E4 C4', 'D4 B3 C4 A3 F3 G3 C3+E3+G3:3'], Q, 0.35, 0.55, 0.96)];
/** The same key cannot go down again before it has come up a little: shorten a note that is struck again. */
const clean = (list) => { const s = list.map((q) => [...q]).sort((a, b) => a[0] - b[0] || a[2] - b[2]), out = []; for (const q of s) { const same = out.filter((p) => p[2] === q[2]).at(-1); if (same && abs(same[0] - q[0]) < 1e-6) { same[1] = Math.max(same[1], q[1]); continue; } if (same) same[1] = Math.min(same[1], q[0] - same[0] - 0.075); out.push(q); } return out; };
const { abs, round } = Math;
/** The sustaining pedal: down with every broken chord of the left hand, up before the next. */
const pedal = left.flatMap((b, i) => /^[A-G]\d .*\.:3$|:6$/.test(b) && i > 1 ? [[0.35 + E * (2 + 6 * (i - 1)) + 0.09, 0.35 + E * (2 + 6 * i) - (b.endsWith(':6') && b[0] !== '.' ? 0 : 0.1)]] : []).filter((_, i) => i >= 0);
export const PIECES = [{ zh: '給愛麗絲', list: clean(bagatelle), pedal }, { zh: '小星星', list: clean(star), pedal: [] }];
export const LONG = 33.6;
/** All 88 keys in turn, up and never back. */
export const SCALE = { long: 9.6, list: Array.from({ length: NOTES }, (_, i) => [0.2 + i * 0.1, 0.16, i + 1, 0.7]) };

/** Sound of a piano string out of the page's plucked note: the first partials together, then the ground tone renewed in step with itself, so that it dies away slowly. */
export function ring(n, t, loud = 0.7, long = 1) {
  const { f } = strings[n - 1], out = [], low = Math.max(0, (52 - n) / 52), g = 0.62 * loud * (1 - 0.35 * Math.max(0, (n - 40) / 48));
  for (const [k, a] of [[1, 1 - 0.55 * low], [2, 0.42 + 0.25 * low], [3, 0.2 + 0.3 * low], [4, 0.06 + 0.25 * low]]) if (f * k < 7000) out.push({ t, kind: 'note', f: f * k * Math.sqrt(1 + 0.0004 * k * k), gain: g * a });
  const steps = n > 70 ? 0 : long > 0.45 ? 3 : 1; for (let i = 1; i <= steps; i++) { const w = round(f * 0.21 * i) / f; out.push({ t: t + w, kind: 'note', f, gain: g * 0.42 * 0.62 ** (i - 1) * (1 - 0.5 * low) }); if (low > 0.2) out.push({ t: t + w, kind: 'note', f: 2 * f, gain: g * 0.34 * 0.62 ** (i - 1) }); }
  return out;
}
