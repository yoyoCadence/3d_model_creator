// Two tunes and the pins that play them. No three.js here. A tune is written as notes and lengths; everything on the cylinder follows from it.
// Lengths are in eighths. Both melodies are in the public domain: the folk song 茉莉花 and Silent Night (F. X. Gruber, 1818); the accompaniments are written for this box.
export const TAU = Math.PI * 2, RAD = Math.PI / 180;
/** One turn of the cylinder plays one tune. lead: silence before the first note; the change of tune needs the last two seconds. Seconds. */
export const P = 46, LEAD = 0.8, OMEGA = TAU / P;
/** The cylinder and its pins. R body, tip: height of the pin's end, r half its thickness, lift: how far a tooth is raised before it drops. Millimetres. */
export const CYL = { R: 14, tip: 15, r: 0.16, low: 3.2, lift: 0.5, x: 31 }, COMB = { N: 36, pitch: 1.6 };

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }; export const midi = (s) => SEMI[s[0]] + 12 * (+s[1] + 1), hertz = (m) => 440 * 2 ** ((m - 69) / 12), name = (m) => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][m % 12] + (Math.floor(m / 12) - 1);
const read = (text) => { let t = 0; const out = []; for (const w of text.replaceAll('|', ' ').trim().split(/\s+/)) { const [n, d] = w.split(':'); out.push({ t, n, d: +d }); t += +d; } return out; };
const verse = 'G5:3 A5:1 G5:2 | E5:6 |', shepherds = 'A5:4 A5:2 | C6:3 B5:1 A5:2 | G5:3 A5:1 G5:2 | E5:6 |';
export const TUNES = [
  { key: 'jasmine', zh: '茉莉花', from: '江蘇民歌', bar: 8, unit: 0.383,
    melody: read('E5:2 E5:1 G5:1 A5:1 C6:1 C6:1 A5:1 | G5:2 G5:1 A5:1 G5:4 | E5:2 E5:1 G5:1 A5:1 C6:1 C6:1 A5:1 | G5:2 G5:1 A5:1 G5:4 | G5:2 G5:2 G5:2 E5:1 G5:1 | A5:2 A5:2 G5:4 | E5:2 D5:1 E5:1 G5:2 E5:1 D5:1 | C5:2 C5:1 D5:1 C5:4 | E5:1 D5:1 C5:1 E5:1 D5:3 E5:1 | G5:2 A5:1 C6:1 G5:4 | D5:2 E5:1 G5:1 D5:1 E5:1 C5:1 A4:1 | G4:4 A4:2 C5:2 | D5:3 E5:1 C5:1 D5:1 C5:1 A4:1 | G4:8'),
    // one chord to half a bar: a broken chord under the melody
    chords: 'C A | C G | C A | C G | C C | F C | A G | F C | A G | F C | G A | C F | G A | c -', pattern: { 4: [[0, 0], [1, 1], [2, 2], [3, 1]] } },
  { key: 'silent', zh: '平安夜', from: '葛魯伯，1818', bar: 6, unit: 0.294,
    melody: read(`${verse} ${verse} D6:4 D6:2 | B5:6 | C6:4 C6:2 | G5:6 | ${shepherds} ${shepherds} D6:4 D6:2 | F6:3 D6:1 B5:2 | C6:6 | E6:6 | C6:2 G5:2 E5:2 | G5:3 F5:1 D5:2 | C5:12`),
    chords: 'C | C | C | C | G | G | C | C | F | F | C | C | F | F | C | C | G | G | C | A | C | G | c | -', pattern: { 6: [[0, 0], [2, 1], [4, 2]] }, held: [[0, 0], [1, 1], [2, 2], [3, 1], [4, 2], [5, 1]] },
];
const CHORD = { C: ['C3', 'G3', 'E4'], A: ['A3', 'E4', 'C4'], G: ['G3', 'D4', 'B3'], F: ['F3', 'C4', 'A3'], c: ['C3', 'G3', 'C4', 'E4', 'G4'] };
/** Every note of a tune: { t seconds, m midi, g loudness, high: belongs to the melody }. */
export function notes(tune) {
  const out = tune.melody.map((q) => ({ t: LEAD + q.t * tune.unit, m: midi(q.n), g: 1, high: true })), len = tune.bar === 8 ? 4 : 6, chords = tune.chords.split(/[\s|]+/);
  chords.forEach((c, i) => { const t0 = i * len, tones = CHORD[c]; if (!tones) return; const steps = c === 'c' ? tones.map((_, k) => [k, k]) : tune.held && tune.melody.some((q) => q.t === t0 && q.d >= len) ? tune.held : tune.pattern[len]; for (const [at, k] of steps) { const m = midi(tones[k]), t = LEAD + (t0 + at) * tune.unit; if (!out.some((o) => o.m === m && Math.abs(o.t - t) < 0.3)) out.push({ t, m, g: at === 0 ? 0.62 : 0.46, high: false }); } });
  return out.sort((a, b) => a.t - b.t || a.m - b.m);
}
export const SCORE = TUNES.map(notes);

/** Teeth: one for every pitch that is played, more where a note comes back before its tooth is quiet again. Low notes on the left. */
export const REST = 0.62;
export const TEETH = (() => {
  const need = new Map(); for (const s of SCORE) { const by = new Map(); for (const q of s) by.set(q.m, [...(by.get(q.m) ?? []), q.t]); for (const [m, T] of by) { let k = 1; for (let i = 0; i < T.length; i++) k = Math.max(k, T.filter((t) => t >= T[i] && t < T[i] + REST - 1e-9).length); need.set(m, Math.max(need.get(m) ?? 1, k)); } }
  const use = (m) => SCORE.flat().filter((q) => q.m === m).length / need.get(m); while ([...need.values()].reduce((a, b) => a + b, 0) < COMB.N) { const m = [...need.keys()].sort((a, b) => use(b) - use(a))[0]; need.set(m, need.get(m) + 1); }
  return [...need].sort((a, b) => a[0] - b[0]).flatMap(([m, k]) => Array(k).fill(m));
})();
export const toothX = (k) => (k - (TEETH.length - 1) / 2) * COMB.pitch;

/** Angle of a pin, measured at the cylinder from +z (the comb) towards +y, at which it touches its tooth and at which it lets go. The pin's end is ground so that it stands upright as it lets go. */
const top = (a) => [CYL.tip * Math.cos(a) - CYL.r * Math.sin(a), CYL.tip * Math.sin(a) + CYL.r * Math.cos(a)], when = (y) => { let lo = 0, hi = 1; for (let i = 0; i < 60; i++) { const q = (lo + hi) / 2; top(q)[1] < y ? lo = q : hi = q; } return lo; };
export const TOUCH = when(CYL.low), LETGO = when(CYL.low + CYL.lift), REACH = top(LETGO)[0];      // REACH: distance of the comb's tips from the axis
/** The pins: { tune, k tooth, a angle on the cylinder, t moment it lets go, g }. A tooth is taken in turn with its twins. */
export const PINS = SCORE.flatMap((s, tune) => { const last = TEETH.map(() => -9); return s.map((q) => { let k = -1; TEETH.forEach((m, i) => { if (m === q.m && (k < 0 || last[i] < last[k])) k = i; }); last[k] = q.t; return { tune, k, a: LETGO - OMEGA * q.t, t: q.t, g: q.g }; }); });
/** Raised height of tooth k at moment t of a tune: pushed up by a pin, or ringing after it (slowed down so that it can be seen). */
const OWN = TEETH.map((_, k) => TUNES.map((_, tune) => PINS.filter((p) => p.k === k && p.tune === tune).map((p) => p.t)));
export function raised(k, tune, t) {
  let ring = 0; for (const T of OWN[k][tune]) { const a = LETGO - OMEGA * (T - t); if (t <= T) { if (a > TOUCH) return top(a)[1] - CYL.low; break; } const s = t - T; if (s < 2) ring = CYL.lift * 0.7 * Math.exp(-s / 0.3) * Math.cos(TAU * 9 * s); } return ring;
}
/** What the box plays: for the page's loudspeaker. */
export const sounds = (tune) => PINS.filter((p) => p.tune === tune).map((p) => ({ t: p.t, kind: 'note', f: hertz(TEETH[p.k]), gain: 0.7 * p.g }));
