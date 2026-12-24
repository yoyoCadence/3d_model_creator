// The tune and the comb. Brahms, Wiegenlied op. 49 no. 4 (1868); the composer died in 1897, so it is in the public domain everywhere.
// Arrangement for this comb: melody, a broken-chord middle voice and a bass, original key of E flat. No imports: the drawing, the model and the checks all read it.
export const T = 28;               // seconds for one turn of the cylinder = the whole tune
const BEAT = 0.55, START = 0.6;    // a crotchet, and the pick-up note after the cylinder's bare strip

// Melody by bars: [pitch, length in crotchets]. The first line is the pick-up.
const MELODY = `G5 .5, G5 .5
| Bb5 1.5, G5 .5, G5 1 | Bb5 2, G5 .5, Bb5 .5 | Eb6 1, D6 1.5, C6 .5 | C6 1, Bb5 1, F5 .5, G5 .5
| Ab5 1, F5 1, F5 .5, G5 .5 | Ab5 2, F5 .5, Ab5 .5 | D6 .5, C6 .5, Bb5 1, D6 1 | Eb6 2, Eb5 .5, Eb5 .5
| Eb6 2, C6 .5, Ab5 .5 | Bb5 2, G5 .5, Eb5 .5 | Ab5 1, Bb5 1, C6 1 | Bb5 2, Eb5 .5, Eb5 .5
| Eb6 2, C6 .5, Ab5 .5 | Bb5 2, G5 .5, Eb5 .5 | Ab5 1, G5 1, F5 1 | Eb5 3`;
// Accompaniment: one chord per bar as six quavers, '-' is a rest.
const CHORD = { I: 'Eb4 G4 Bb4 G4 Bb4 -', i: 'Eb4 Bb4 G4 Bb4 - -', V: 'Bb3 F4 Ab4 F4 Ab4 -', v: 'Bb3 Ab4 F4 Ab4 - -', IV: 'Ab3 Eb4 Ab4 C5 Ab4 -', end: 'Eb4 Bb4 G5 Bb5 Eb6 -' };
const BARS = 'I i I V v V v I IV I v i IV I V end'.split(' ');
// A second voice under the melody at the cadences: [bar, beat, pitch]
const ALTO = [[3, 0, 'G5'], [7, 1, 'F5'], [8, 0, 'G5'], [9, 0, 'Ab5'], [11, 0, 'F5'], [11, 2, 'Ab5'], [13, 0, 'Ab5'], [15, 1, 'Bb4']];

const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const hz = (p) => { const [, l, b, o] = /^([A-G])(b?)(\d)$/.exec(p); return 440 * 2 ** ((STEP[l] - (b ? 1 : 0) + 12 * (o - 4) - 9) / 12); };

const raw = []; // { b: beat, p: pitch, g: loudness }
{
  let bar = 0; for (const text of MELODY.split('|')) { let b = bar ? 1 + (bar - 1) * 3 : 0; for (const [p, len] of text.trim().split(',').map((x) => x.trim().split(' '))) { raw.push({ b, p, g: 1 }); b += Number(len); } bar++; }
  BARS.forEach((c, i) => CHORD[c].split(' ').forEach((p, k) => { if (p !== '-') raw.push({ b: 1 + i * 3 + k / 2, p, g: k ? 0.4 : 0.6 }); }));
  for (const [bar1, beat, p] of ALTO) raw.push({ b: 1 + (bar1 - 1) * 3 + beat, p, g: 0.55 });
}
raw.sort((x, y) => x.b - y.b || hz(x.p) - hz(y.p));

// A tooth must finish ringing before the next pin touches it, so notes that come back quickly get a second or third tooth of the same pitch.
const REST = 1.7, MOST = 3, bank = new Map();
for (const n of raw) {
  n.t = START + n.b * BEAT; const l = bank.get(n.p) ?? bank.set(n.p, []).get(n.p);
  let best = l.filter((x) => n.t - x.last >= REST).sort((x, y) => x.last - y.last)[0]; if (!best && l.length < MOST) l.push(best = { p: n.p, last: 0 }); best ??= l.slice().sort((x, y) => x.last - y.last)[0]; best.last = n.t; n.own = best;
}
const comb = [...bank.values()].flat().sort((x, y) => hz(x.p) - hz(y.p));
/** Teeth from bass to treble: { p: 'Eb5', f: Hz }. */
export const TEETH = comb.map(({ p }) => ({ p, f: hz(p) }));
/** Every pin: { t: second at which the tooth springs free, tooth: index, f: Hz, g: loudness }. */
export const NOTES = raw.map((n) => ({ t: Math.round(n.t * 1e4) / 1e4, tooth: comb.indexOf(n.own), f: hz(n.p), g: n.g }));
