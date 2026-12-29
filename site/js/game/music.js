// The score: every instrument is synthesised here once (no sound files to download or license) and then played like
// a sampler, so a phone only mixes buffers. Five original pieces - one for each arena and one for the bosses - are written
// down below as chords and tunes; which instruments join in follows the fight (see MOODS).
//
//   tuneUp();  const music = new Music(ctx);  await music.build();
//   music.scene('frost'); music.mood('fight'); music.muffle(0.4);   // changes fall on the beat
//   music.start(); music.setVolume(0.6);                            // a timer keeps ~0.4 s scheduled ahead

const TAU = Math.PI * 2, SR = 44100;

// ---- synthesis -----------------------------------------------------------------------------------------------
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** Inverse FFT in place (n a power of two). */
function ifft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = TAU / len, cw = Math.cos(a), sw = Math.sin(a), h = len >> 1;
    for (let i = 0; i < n; i += len) {
      let wr = 1, wi = 0;
      for (let k = i; k < i + h; k++) {
        const q = k + h, xr = re[q] * wr - im[q] * wi, xi = re[q] * wi + im[q] * wr;
        re[q] = re[k] - xr; im[q] = im[k] - xi;
        re[k] += xr; im[k] += xi;
        const t = wr * cw - wi * sw;
        wi = wr * sw + wi * cw; wr = t;
      }
    }
  }
}

/** A sustained ensemble that loops without a seam: each partial is a hump of noise in the spectrum (after Nasca's PADsynth).
 *  amp(h, f): how loud partial h at f Hz is; cents: how wide the players spread. One transform gives both ears. */
function ensemble(midi, amp, cents, size = 1 << 16) {
  const f0 = hz(midi), re = new Float32Array(size), im = new Float32Array(size);
  for (let h = 1; h * f0 < 11000; h++) {
    const f = h * f0, a = amp(h, f);
    if (a < 1e-3) continue;
    const mid = f * size / SR, sd = Math.max(0.6, (2 ** (cents / 1200) - 1) * mid * 0.5), lo = Math.max(1, Math.floor(mid - 3 * sd)), hi = Math.min(size / 2 - 1, Math.ceil(mid + 3 * sd));
    const e = a / Math.sqrt(sd * 1.7725);                    // (as loud however wide)
    for (let k = lo; k <= hi; k++) {
      const m = e * Math.exp(-((k - mid) ** 2) / (2 * sd * sd)), p = rnd() * TAU, q = rnd() * TAU;
      const ar = m * Math.cos(p), ai = m * Math.sin(p), br = m * Math.cos(q), bi = m * Math.sin(q);
      re[k] += ar - bi; im[k] += ai + br;
      re[size - k] += ar + bi; im[size - k] += br - ai;
    }
  }
  ifft(re, im);
  const buf = new AudioBuffer({ numberOfChannels: 2, length: size, sampleRate: SR });
  [re, im].forEach((x, c) => {
    let s = 0;
    for (let i = 0; i < size; i++) s += x[i] * x[i];
    const g = 0.18 / Math.sqrt(s / size), d = buf.getChannelData(c);
    for (let i = 0; i < size; i++) d[i] = x[i] * g;
  });
  return { buf, midi, loop: true };
}

/** One-shot built sample by sample: fn(t, i) -> value. */
function shot(midi, dur, fn, level = 0.8) {
  const n = Math.floor(dur * SR), buf = new AudioBuffer({ length: n, sampleRate: SR }), d = buf.getChannelData(0);
  let top = 1e-6;
  for (let i = 0; i < n; i++) { d[i] = fn(i / SR, i); top = Math.max(top, Math.abs(d[i])); }
  const fade = Math.min(n, 400);
  for (let i = 0; i < n; i++) d[i] *= level / top * (i > n - fade ? (n - i) / fade : 1);
  return { buf, midi, loop: false };
}

/** Metal: partials [Hz, how loud, how fast they die] that ring on, each two multiplications a sample. */
function ringing(partials, phase = 0) {
  const P = partials.filter(([f]) => f < 15000).map(([f, a, d]) => {
    const w = TAU * f / SR, r = Math.exp(-d / SR), p = phase * rnd();
    return { k1: 2 * r * Math.cos(w), k2: -r * r, y1: a * Math.sin(p - w) / r, y2: a * Math.sin(p - 2 * w) / (r * r) };
  });
  return () => {
    let s = 0;
    for (const o of P) { const y = o.k1 * o.y1 + o.k2 * o.y2; o.y2 = o.y1; o.y1 = y; s += y; }
    return s;
  };
}

/** A plucked string (Karplus and Strong). soft: how much the finger rounds it; t60: seconds until it is gone. */
function pluck(midi, t60, soft = 0.55, dur = 2.4) {
  const dull = Math.min(0.5, 190 / hz(midi)), ring = 10 ** (-3 / (hz(midi) * t60));     // (short strings lose their brilliance once a turn: less each time)
  const period = SR / hz(midi) - dull, n = Math.floor(period), frac = period - n, line = new Float32Array(n + 1);
  let s = 0;
  for (let i = 0; i <= n; i++) { s += (1 - soft) * ((rnd() * 2 - 1) - s); line[i] = s; }
  let mean = 0;
  for (const v of line) mean += v / (n + 1);
  for (let i = 0; i <= n; i++) line[i] -= mean;
  let p = 0, last = 0;
  return shot(midi, dur, () => {
    const a = line[p], b = line[(p + 1) % (n + 1)], v = a + (b - a) * (1 - frac);
    line[p] = ring * ((1 - dull) * v + dull * last);
    last = v;
    p = (p + 1) % (n + 1);
    return v;
  }, 0.7);
}

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const bump = (f, at, w) => Math.exp(-(((f - at) / w) ** 2));

const noiseLP = (k) => { let s = 0; return () => (s += k * ((rnd() * 2 - 1) - s)); };

/** The whole band: name -> [samples], one of them between two yields. */
function* band() {
  const I = {}, add = (k, x) => { (I[k] ??= []).push(x); return I; };
  const strings = (h, f) => (1 / h ** 1.05) * (0.45 + bump(f, 480, 260) + 0.8 * bump(f, 1100, 500) + 0.35 * bump(f, 2700, 900)) * (f > 5200 ? 0.35 : 1);
  const ah = (h, f) => (1 / h ** 0.7) * (0.10 + 1.2 * bump(f, 720, 170) + 0.7 * bump(f, 1180, 190) + 0.20 * bump(f, 2700, 350) + (h === 1 ? 0.5 : 0));
  const horn = (h, f) => (1 / h ** 0.55) * (f < 420 ? 0.8 : 1) * Math.exp(-((Math.max(0, f - 700) / 1500) ** 1.2));
  const wood = (h) => [0, 1, 0.42, 0.20, 0.09, 0.05, 0.03][h] || 0;
  for (const m of [40, 50, 60, 70, 80]) yield add('strings', ensemble(m, strings, 34));
  for (const m of [50, 60, 70]) yield add('choir', ensemble(m, ah, 46));
  for (const m of [38, 48, 58, 68]) yield add('brass', ensemble(m, horn, 15));
  for (const m of [68, 80]) yield add('flute', ensemble(m, wood, 9));
  for (const m of [38, 45, 52, 59, 66, 73, 80, 87]) yield add('harp', pluck(m, 5 - 0.035 * m, 0.5));
  for (const m of [45, 52, 59, 66, 73]) yield add('lute', pluck(m, 1.5, 0.25, 1.4));
  for (const m of [66, 78, 90]) {
    const y = ringing([[1, 1, 1.5], [2.0, 0.55, 2.4], [3.01, 0.32, 3.6], [4.17, 0.18, 5.5], [5.43, 0.12, 8], [8.2, 0.06, 16]].map(([r, a, d]) => [hz(m) * r, a, d]));
    yield add('bell', shot(m, 2.6, (t) => y() * Math.min(1, t * 700), 0.55));
  }

  // ---- drums and metal
  const skin = (f0, f1, fall, decay, dur, click, modes) => {
    let ph = 0;
    const nz = noiseLP(0.16);
    return shot(0, dur, (t) => {
      ph += TAU * (f1 + (f0 - f1) * Math.exp(-t * fall)) / SR;
      let s = Math.sin(ph) * Math.exp(-t * decay) + click * nz() * Math.exp(-t * 48);
      for (const [r, a, d] of modes) s += a * Math.sin(ph * r) * Math.exp(-t * d);
      return s;
    }, 0.95);
  };
  yield add('taiko', skin(116, 60, 18, 5.6, 1.0, 3.4, [[1.59, 0.45, 9], [2.14, 0.26, 14], [2.92, 0.14, 20]]));
  yield add('tom', skin(178, 112, 24, 9.0, 0.6, 3.2, [[1.59, 0.45, 14], [2.30, 0.26, 20]]));
  { const y = ringing([[820, 1, 60], [1730, 0.7, 60]]); yield add('rim', shot(0, 0.12, (t) => y() + (rnd() - 0.5) * Math.exp(-t * 130), 0.6)); }
  { let a = 0; yield add('shaker', shot(0, 0.10, (t) => { const n = rnd() * 2 - 1, v = n - a; a = n; return v * Math.min(1, t * 90) * Math.exp(-t * 42); }, 0.5)); }
  { const y = ringing([5230, 5870, 6410, 7090, 7820, 8630, 9410].map((f) => [f * (0.99 + 0.02 * rnd()), 1, 0]), TAU);
    yield add('sleigh', shot(0, 0.30, (t) => y() * (Math.exp(-t * 26) + 0.55 * Math.exp(-Math.abs(t - 0.045) * 60)) * (0.6 + 0.4 * rnd()), 0.5)); }
  { const y = ringing([[1130, 1, 5], [2170, 0.8, 6], [3290, 0.7, 8], [4410, 0.5, 11], [5870, 0.4, 16], [540, 0.4, 14]]);
    yield add('anvil', shot(0, 1.5, (t) => y() + (rnd() - 0.5) * 2 * Math.exp(-t * 160), 0.6)); }
  { const y = ringing(Array.from({ length: 24 }, (_, i) => [310 * 1.18 ** i * (0.95 + 0.1 * rnd()), 0.11, 0.8 + 0.09 * i]), TAU); let a = 0;
    yield add('crash', shot(0, 3.0, (t) => { const n = rnd() * 2 - 1, v = n - 0.6 * a; a = n; return (0.75 * v * Math.exp(-t * 2.2) + y()) * Math.min(1, t * 400); }, 0.6)); }
  { let a = 0; yield add('swell', shot(0, 2.2, (t) => { const n = rnd() * 2 - 1, v = n - 0.7 * a; a = n; return v * (t / 2.0) ** 2.6 * (t > 2 ? Math.exp(-(t - 2) * 26) : 1); }, 0.5)); }
  { const y = ringing([[62, 1, 0.7], [93, 0.7, 0.9], [131, 0.6, 1.1], [187, 0.5, 1.3], [263, 0.35, 1.6], [371, 0.25, 2.1], [523, 0.16, 2.8]]);
    yield add('gong', shot(0, 4.0, (t) => y() * Math.min(1, t * 90), 0.8)); }
  // what the arenas themselves sound like: a loop of soft noise that the filters below turn to wind, or to rock grinding far down
  const n = SR * 5, x = 4000, buf = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: SR });
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c), raw = new Float32Array(n + x), nz = noiseLP(0.35);
    for (let i = 0; i < n + x; i++) raw[i] = nz();
    for (let i = 0; i < n; i++) d[i] = i < x ? raw[i] * Math.sqrt(i / x) + raw[n + i] * Math.sqrt(1 - i / x) : raw[i];
    yield I;
  }
  yield add('air', { buf, midi: 0, loop: true });
  return I;
}

let tuned = null;
/** Synthesise the band (once), one sample between two pauses. Needs no sound yet, so it can run while the page loads. */
export function tuneUp(pause = () => new Promise((r) => setTimeout(r, 0))) {
  return (tuned ??= (async () => {
    for (const it = band(); ;) {
      const { value, done } = it.next();
      if (done) return value;
      await pause();
    }
  })());
}

/** The hall: noise dying away, its highs first. */
function hall(ctx, dur = 2.6) {
  const n = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let s = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n, k = 0.55 * (1 - t) ** 2 + 0.05;
      s += k * ((rnd() * 2 - 1) - s);
      d[i] = s * Math.exp(-5.2 * t) * Math.min(1, i / (0.012 * ctx.sampleRate));
    }
    for (const [ms, g] of [[11, 0.5], [19, 0.36], [31, 0.30], [43, 0.22]]) d[Math.floor((ms + 5 * c) * ctx.sampleRate / 1000)] += g * 0.4;
  }
  return buf;
}

// ---- the pieces ------------------------------------------------------------------------------------------------
// chords: one a bar. lead: bar by bar, "midi:steps" with steps in sixteenths ("-" rests). ost: the strings' figure under a fight,
// sixteenth by sixteenth, as steps up the chord ("." rests). drums: sixteenths, 0..9 how hard.
const N = { C: 0, 'C#': 1, Db: 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
const T = { '': [0, 4, 7], m: [0, 3, 7], sus: [0, 5, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11] };

export const SONGS = {
  // embers of a ruin at dusk: a wooden flute over a harp
  ember: {
    tonic: 2, bpm: 84, chords: 'Dm Dm Bb C Dm F Gm A',
    lead: ['74:6 76:2 77:6 76:2', '74:4 72:4 69:8', '70:6 72:2 74:4 77:4', '76:12 72:4', '74:6 76:2 77:4 81:4', '79:4 77:4 76:2 77:2 72:4', '74:4 70:4 67:4 70:4', '69:8 73:8'],
    under: ['62:16', '57:12 60:4', '58:10 57:6', '55:16', '62:10 60:6', '57:16', '58:8 62:8', '61:8 57:8'],
    voice: 'flute', arp: 'harp', arpAt: [0, 2, 4, 5, 6, 5, 4, 2], horn: 'brass',
    ost: '0.0204030.020403', drums: { taiko: '9.....6...8.....', tom: '...4..5.4..5..6.', shaker: '2131213121312131', rim: '................' },
  },
  // moon over frozen stone: bells and voices
  frost: {
    tonic: 6, bpm: 72, chords: 'F#m D A E F#m D Bm C#',
    lead: ['73:4 78:4 81:8', '80:4 78:4 74:8', '76:4 81:4 85:8', '83:6 81:2 80:8', '78:4 81:4 85:4 83:4', '81:6 80:2 78:8', '74:4 78:4 83:8', '80:8 77:8'],
    under: ['61:16', '62:10 57:6', '61:16', '59:16', '61:8 66:8', '66:10 64:6', '62:16', '61:8 56:8'],
    voice: 'bell', arp: 'bell', arpAt: [6, null, 4, null, 5, null, 3, null], horn: 'choir',
    ost: '0.2.4.2.3.2.4.2.', drums: { taiko: '9.......7.....4.', tom: '....6.......6.5.', sleigh: '5.3.4.3.5.3.4.3.', rim: '..........3.....' },
  },
  // the forge under the mountain: low horns, struck iron
  magma: {
    tonic: 0, bpm: 92, chords: 'Cm Cm Db Cm Ab Bbm Db G',
    lead: ['60:6 61:2 63:8', '63:4 61:4 58:2 60:6', '65:6 63:2 61:8', '60:12 55:4', '63:6 65:2 68:8', '67:4 65:4 61:8', '65:4 61:4 56:8', '59:8 62:8'],
    under: ['48:16', '48:8 46:8', '49:16', '48:12 43:4', '51:16', '53:8 49:8', '49:8 53:8', '50:8 47:8'],
    voice: 'brass', arp: 'lute', arpAt: [0, 0, 3, 0, 4, 0, 3, 1], horn: 'brass',
    ost: '0.00302.0.003040', drums: { taiko: '9..5..7.8..5..6.', tom: '..5......55....5', anvil: '....6.......7...', shaker: '1.2.1.2.1.2.1.2.' },
  },
  // a shrine above the clouds: a flute and a plucked koto on the five notes G A B D E, small bells in the fight
  sky: {
    tonic: 7, bpm: 96, chords: 'G D Em C G Bm C Dsus',
    lead: ['74:4 79:6 81:2 79:4', '81:6 79:2 74:8', '76:4 79:4 83:6 81:2', '79:8 76:4 74:4', '71:4 74:4 79:6 76:2', '74:12 71:4', '76:4 79:4 81:4 79:4', '81:12 74:4'],
    under: ['62:8 59:8', '57:10 62:6', '64:16', '60:8 64:8', '62:16', '59:10 62:6', '60:8 64:8', '62:8 57:8'],
    voice: 'flute', arp: 'harp', arpAt: [0, 3, 4, 5, null, 6, 5, 3], horn: 'brass',
    ost: '0.2.03.20.2.4.3.', drums: { taiko: '9...5.7.8.....65', tom: '....4......5..4.', rim: '..3...3...4...3.', sleigh: '5.......4.......' },
  },
  // a drowned palace: voices and a harp that rolls like the swell, wide open chords
  deep: {
    tonic: 3, bpm: 76, chords: 'Ebmaj7 Cm7 Abmaj7 Bbsus Ebmaj7 Gm7 Abmaj7 Bb',
    lead: ['67:6 70:2 74:8', '75:4 74:4 70:8', '72:6 75:2 79:8', '77:8 75:4 70:4', '79:6 77:2 74:4 70:4', '77:4 74:4 70:8', '72:4 75:4 77:4 75:4', '74:12 70:4'],
    under: ['58:16', '60:10 58:6', '60:8 63:8', '58:8 63:8', '62:8 58:8', '58:16', '60:8 56:8', '58:8 62:8'],
    voice: 'choir', arp: 'harp', arpAt: [0, 3, 5, 6, 7, 6, 5, 3], horn: 'brass',
    ost: '0.2.0.3.4.3.2.3.', drums: { taiko: '9.....7...6...5.', tom: '...5..4...5...65', sleigh: '4.......3.......', rim: '......2.......3.' },
  },
  // whoever waits in the last wave
  boss: {
    tonic: 2, bpm: 138, chords: 'Dm Dm Bb C Gm Dm Eb A',
    lead: ['62:3 62:3 65:2 69:8', '70:3 69:3 67:2 65:8', '70:3 70:3 74:2 77:8', '76:4 72:4 67:8', '70:3 74:3 79:2 77:4 74:4', '77:6 76:2 74:8', '75:4 79:4 82:8', '81:6 79:2 76:4 73:4'],
    under: ['50:8 53:8', '50:8 57:8', '58:8 53:8', '55:8 60:8', '58:16', '57:16', '58:8 63:8', '61:8 64:8'],
    voice: 'brass', arp: 'lute', arpAt: [0, 0, 0, 0, 0, 0, 0, 0], horn: 'brass',
    ost: '0.02030.20304.32', drums: { taiko: '9..6..8.7..6..8.', tom: '....8.......8.56', shaker: '3232323232323232', rim: '..4...4...4...4.' },
  },
};

// How loud each part is (0..1). A piece is played in rounds of eight bars; "rounds" says who has the tune in each of four.
const MOODS = {
  title: { pad: 0.75, bass: 0.55, arp: 0.80, lead: 0.85, under: 0.45, ost: 0, drums: 0, choir: 0.35, rounds: ['lead', 'both', 'lead', 'under'] },
  calm: { pad: 0.70, bass: 0.50, arp: 0.75, lead: 0.62, under: 0.45, ost: 0, drums: 0, choir: 0, rounds: ['', 'lead', 'under', 'both'] },
  fight: { pad: 0.45, bass: 0.62, arp: 0.50, lead: 0.80, under: 0.62, ost: 0.95, drums: 0.60, choir: 0, rounds: ['', 'lead', 'under', 'both'] },
  boss: { pad: 0.30, bass: 0.60, arp: 0, lead: 0.92, under: 0.62, ost: 0.88, drums: 0.58, choir: 0.62, rounds: ['', 'lead', 'under', 'both'] },
  won: { pad: 0.80, bass: 0.60, arp: 0.80, lead: 0.75, under: 0.5, ost: 0, drums: 0, choir: 0.55, rounds: ['lead', 'both'] },
  lost: { pad: 0.55, bass: 0.35, arp: 0, lead: 0, under: 0.60, ost: 0, drums: 0, choir: 0, rounds: ['under'] },
};
const PARTS = { pad: [0.30, 0.55], choir: [0.34, 0.7], bass: [0.55, 0.12], arp: [0.95, 0.34], lead: [0.42, 0.5], under: [0.40, 0.35], ost: [0.42, 0.22], drums: [0.78, 0.20], hits: [0.62, 0.5] };       // [level, how much of it goes to the hall]

const chord = (s) => { const m = /^([A-G][#b]?)(.*)$/.exec(s), r = N[m[1]]; return { root: r, notes: (T[m[2]] || T['']).map((x) => (r + x) % 12) }; };
const near = (pc, at) => at + ((((pc - at) % 12) + 18) % 12) - 6;     // that pitch class, in the octave nearest to `at`
const line = (s) => { let at = 0; return s.split(' ').map((w) => { const [m, n] = w.split(':'), e = { at, midi: m === '-' ? null : +m, len: +(n || 1) }; at += e.len; return e; }); };
for (const S of Object.values(SONGS)) {
  S.bars = S.chords.split(' ').map(chord);
  S.leads = S.lead.map(line);
  S.unders = S.under.map(line);
}

const MOST = 80;                                             // notes at once

export class Music {
  constructor(ctx, out = ctx.destination) {
    this.ctx = ctx;
    const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.vol = g(0);
    this.veil = ctx.createBiquadFilter();                    // pulled down when the game is paused or he is nearly dead
    this.veil.type = 'lowpass';
    this.veil.frequency.value = 18000;
    this.veil.Q.value = 0.4;
    const lim = (this.lim = ctx.createDynamicsCompressor());
    this.out = out;
    lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.004; lim.release.value = 0.22;
    this.veil.connect(this.vol).connect(lim).connect(out);
    this.wet = ctx.createConvolver();
    this.wetGain = g(0.9);
    this.wet.connect(this.wetGain).connect(this.veil);
    this.parts = {};
    for (const [k, [level, send]] of Object.entries(PARTS)) {
      const p = (this.parts[k] = { level, in: g(0), send: g(send) });
      p.in.connect(this.veil);
      p.in.connect(p.send).connect(this.wet);
    }
    this.parts.hits.in.gain.value = PARTS.hits[0];
    this.air = g(0);
    this.air.connect(this.vol);
    this.song = 'ember';
    this.state = null;
    this.place = 'ember';
    this.volume = 0.7;
    this.rage = 0;
    this.ready = false;
    this.next = 0;                                           // when the next sixteenth falls
    this.step = 0;
    this.ends = [];                                          // when each note now sounding will be over
  }

  async build() {
    this.wet.buffer = hall(this.ctx);
    this.I = await tuneUp();
    this.ready = true;
    this._place(this.ctx.currentTime);
    this._turn();
  }

  /** 0..1; at 0 nothing is played at all. */
  setVolume(v, t = this.ctx.currentTime) {
    this.volume = v;
    this.vol.gain.setTargetAtTime(0.4 * v, t, v ? 0.08 : 0.15);          // (well under the blows)
    if (this.live && v) this.start(); else this.rest();
  }

  /** Without the hall: a third less work. */
  light(on) {
    if (this.dry === on) return;
    this.dry = on;
    if (on) this.wetGain.disconnect(); else this.wetGain.connect(this.veil);
  }

  // ---- what the game asks for
  /** The arena he stands in: its piece and its air. */
  scene(id, t) {
    if (this.place === id || !SONGS[id]) return;
    this.place = id;
    if (this.ready) this._place(t ?? this.ctx.currentTime);
    this._turn(t);
  }

  mood(m, t) {
    if (this.asked === m) return;                            // (the page asks every frame; a fanfare ends by itself)
    this.asked = m;
    this._enter(m, t);
  }

  _enter(m, t) {
    if (this.state === m) return;
    const was = this.state;
    this.state = m;
    if (m !== 'boss') this.rage = 0;
    this._turn(t, was);
  }

  /** The boss below half: a tone up, and everyone in. */
  enrage() { this.rage = 1; }

  /** 0: clear .. 1: heard through a wall. */
  muffle(k, t = this.ctx.currentTime) {
    if (this.dull === k) return;
    this.dull = k;
    this.veil.frequency.setTargetAtTime(18000 * (420 / 18000) ** k, t, 0.18);
  }

  _turn(t, was) {
    if (!this.ready || !this.state) return;
    t = t ?? Math.max(this.ctx.currentTime, this.next);
    const song = this.state === 'boss' ? 'boss' : this.place, M = MOODS[this.state];
    if (song !== this.song || this.state === 'won' || this.state === 'lost' || was === 'won' || was === 'lost' || !was) {
      this.song = song;                                      // another piece: from its first bar
      this.step = 0;
      this.next = Math.max(this.next, t + 0.06);
      this.lastPad = null;
    } else if (this.state === 'fight' && was === 'calm') {
      this.step = Math.ceil(this.step / 16) * 16 % 512;      // (the drums come in with a bar)
    }
    for (const [k, p] of Object.entries(this.parts)) {
      if (k === 'hits') continue;
      const to = p.level * (M[k] || 0), g = p.in.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(to, t, to > 0.02 ? 0.12 : 0.5);
    }
    if (this.state === 'fight') this.play('hits', 'taiko', 0, t + 0.06, 0, 0.8);
    if (this.state === 'boss') { this.play('hits', 'gong', 0, t + 0.06, 0, 1); this.play('hits', 'crash', 0, t + 0.06, 0, 0.55); }
    if (this.state === 'won') { this.play('hits', 'crash', 0, t + 0.06, 0, 0.5); this.play('hits', 'taiko', 0, t + 0.06, 0, 0.7); }
    if (this.state === 'lost') this.play('hits', 'gong', 0, t + 0.06, 0, 0.8);
    if (was === 'fight' && this.state === 'calm') this.play('hits', 'swell', 0, t, 0, 0.35);
  }

  /** The arena's own air: wind, high wind, the mountain's rumble, or the weight of the sea. */
  _place(t) {
    for (const n of this.airNodes || []) { try { n.stop(t + 1.5); } catch { /* never started */ } }
    const c = this.ctx, A = { ember: [420, 0.8, 0.050, 0.30, 0.10], frost: [760, 2.6, 0.070, 0.42, 0.13], magma: [95, 0.7, 0.24, 0.20, 0.07], sky: [900, 1.1, 0.062, 0.50, 0.09], deep: [230, 1.4, 0.15, 0.45, 0.06] }[this.place] || [420, 0.8, 0.05, 0.3, 0.1];
    this.airNodes = [];
    for (let k = 0; k < 2; k++) {
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), a = c.createGain(), b = c.createGain();
      s.buffer = this.I.air[0].buf;
      s.loop = true;
      s.playbackRate.value = 0.9 + 0.17 * k;
      f.type = this.place === 'magma' || this.place === 'deep' ? 'lowpass' : 'bandpass';
      f.frequency.value = A[0] * (1 + 0.55 * k);
      f.frequency.automationRate = 'k-rate';
      f.Q.value = A[1];
      const level = A[2] * (k ? 0.6 : 1);
      g.gain.value = 0;
      g.gain.setTargetAtTime(level, t, 1.2);
      o.frequency.value = A[4] * (1 + 0.37 * k);
      a.gain.value = level * 0.55;
      b.gain.value = f.frequency.value * A[3];
      o.connect(a).connect(g.gain);
      o.connect(b).connect(f.frequency);
      s.connect(f).connect(g).connect(this.air);
      s.start(t, k * 1.7);
      o.start(t);
      this.airNodes.push(s, o);
    }
    this.air.gain.setTargetAtTime(1, t, 0.5);
  }

  // ---- playing
  /** One note. dur 0: let it ring. lp: [from, to] Hz of a filter opening, for brass. */
  play(part, inst, midi, t, dur, vel = 1, { attack = 0.004, release = 0.12, lp = null, vib = 0, pan = 0 } = {}) {
    const c = this.ctx, set = this.I[inst];
    if (!set || this.ends.length > MOST) return;
    let s = set[0];
    for (const q of set) if (Math.abs(q.midi - midi) < Math.abs(s.midi - midi)) s = q;
    const src = c.createBufferSource(), g = c.createGain(), rate = midi ? 2 ** ((midi - s.midi) / 12) : 1;
    src.buffer = s.buf;
    src.loop = s.loop;
    src.playbackRate.value = rate;
    let end = t + s.buf.duration / rate;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + attack);
    if (dur) {
      const off = Math.max(t + attack, t + dur);
      g.gain.setValueAtTime(vel, off);
      g.gain.setTargetAtTime(0, off, release / 3);
      end = s.loop ? off + release * 2 : Math.min(end, off + release * 2);
    }
    let n = src;
    if (lp) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.automationRate = 'k-rate';                 // (coefficients once a block, not once a sample)
      f.Q.value = 0.6;
      f.frequency.setValueAtTime(lp[0], t);
      f.frequency.linearRampToValueAtTime(lp[1], t + Math.min(0.18, attack * 2 + 0.05));
      if (dur > 0.4) f.frequency.linearRampToValueAtTime(lp[0] + 0.55 * (lp[1] - lp[0]), t + dur);
      n = n.connect(f);
    }
    if (vib && dur > 0.35) {
      const o = c.createOscillator(), a = c.createGain();
      o.frequency.value = 5.1;
      a.gain.setValueAtTime(0, t);
      a.gain.linearRampToValueAtTime(rate * vib, t + Math.min(dur, 0.7));
      o.connect(a).connect(src.playbackRate);
      o.start(t);
      o.stop(end);
    }
    n = n.connect(g);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; n = n.connect(p); }
    n.connect(this.parts[part].in);
    src.start(t, s.loop ? rnd() * s.buf.duration : 0);
    src.stop(end);
    this.ends.push(end);
  }

  /** Everything that falls on sixteenth `n` of the piece, at time t. */
  _step(n, t) {
    const S = SONGS[this.song], M = MOODS[this.state], six = 60 / S.bpm / 4, bar = Math.floor(n / 16), at = n % 16, inRound = bar % S.bars.length, round = Math.floor(bar / S.bars.length);
    const up = this.rage ? 2 : 0;
    this.ends = this.ends.filter((e) => e > t);
    let C = S.bars[inRound];
    if (this.state === 'won') { const r = (S.tonic + [8, 10, 0, 0][Math.min(bar, 3)]) % 12; C = { root: r, notes: [r, (r + 4) % 12, (r + 7) % 12] }; }
    if (up) C = { root: (C.root + up) % 12, notes: C.notes.map((x) => (x + up) % 12) };
    const long = six * 16, tune = M.rounds[round % M.rounds.length], hum = () => (rnd() - 0.5) * 0.012, v = (x) => x * (0.92 + 0.16 * rnd());
    const loud = (k) => (M[k] || 0) > 0;

    if (at === 0) {
      // chords: each voice goes to the nearest note of the next one
      const from = this.lastPad || [50, 57, 62, 65];
      const pad = from.map((x, i) => near(i === 0 ? C.root : C.notes[(i + (i === 3 ? 0 : 0)) % C.notes.length], Math.max(48 + 4 * i, Math.min(58 + 5 * i, x))));
      this.lastPad = pad;
      if (loud('pad')) pad.forEach((m, i) => this.play('pad', 'strings', m, t, long * 0.98, 0.55, { attack: this.state === 'boss' ? 0.15 : 0.55, release: 0.9, pan: (i - 1.5) * 0.3 }));
      if (loud('choir')) pad.slice(1).forEach((m, i) => this.play('choir', 'choir', near(m % 12, 64 + 3 * i), t, long * 0.96, 0.5, { attack: 0.5, release: 0.9, pan: (1 - i) * 0.4 }));
      const low = near(C.root, 38);
      if (loud('bass') && !M.ost) this.play('bass', 'strings', low, t, long * 0.95, 0.75, { attack: 0.25, release: 0.7 });
    }
    // harp, lute or bells: the chord opened out
    if (loud('arp') && at % 2 === 0) {
      const k = S.arpAt[at / 2], still = this.state === 'calm' && round % 2 === 0 && bar % 2 === 1 && at > 8;
      if (k != null && !still) {
        const L = C.notes.length, base = S.arp === 'bell' ? 66 : S.arp === 'lute' ? 48 : 50;
        const m = near(C.root, base) + ((C.notes[k % L] - C.root + 12) % 12) + 12 * Math.floor(k / L);
        this.play('arp', S.arp, m, t + Math.abs(hum()), 0, v(at === 0 ? 0.62 : at % 8 === 0 ? 0.52 : 0.40), { pan: ((k % 5) - 2) * 0.14 });
      }
    }
    // the tune, and the line under it
    const war = this.state === 'fight' || this.state === 'boss';
    const sing = (part, inst, L, shift, vel) => {
      for (const e of L) {
        if (e.at !== at || e.midi == null) continue;
        const d = e.len * six, m = e.midi + shift + up;
        if (inst === 'bell') { this.play(part, 'bell', m, t, 0, 0.75 * vel); this.play(part, 'bell', m - 12, t, 0, 0.30 * vel); }
        else if (inst === 'flute') this.play(part, 'flute', m, t + 0.01, d * 0.93, 0.80 * vel, { attack: 0.07, release: 0.16, vib: 0.006 });
        else if (inst === 'brass') { this.play(part, 'brass', m, t, d * 0.90, (war ? 0.95 : 0.55) * vel, { attack: 0.05, release: 0.18, lp: [500, 2600] }); if (war) this.play(part, 'brass', m - 12, t, d * 0.90, 0.6 * vel, { attack: 0.05, release: 0.18, lp: [350, 1500] }); }
        else if (inst === 'choir') this.play(part, 'choir', m - 12, t, d * 0.96, 0.95 * vel, { attack: 0.12, release: 0.35 });
        else this.play(part, inst, m, t, d * 0.97, 0.9 * vel, { attack: 0.12, release: 0.3, vib: 0.004 });
      }
    };
    if (this.state !== 'won') {
      if (loud('lead') && (tune === 'lead' || tune === 'both')) sing('lead', war && S.voice !== 'brass' ? S.horn : S.voice, S.leads[inRound], war && S.voice === 'flute' ? -12 : 0, 1);
      if (loud('lead') && war && tune === 'both' && S.voice !== 'brass') sing('lead', S.voice, S.leads[inRound], 0, 0.55);
      if (loud('under') && (tune === 'under' || tune === 'both')) sing('under', 'strings', S.unders[inRound], 0, 1);
    } else if (at === 0 && bar < 4) {                        // three chords up to the major, and rest there
      const top = near(S.tonic, 73) + [3, 5, 7, 4][bar];
      this.play('lead', 'brass', top, t, bar < 3 ? long * 0.9 : long * 1.6, 0.9, { attack: 0.05, release: 0.8, lp: [600, 2800] });
      this.play('lead', 'brass', top - 12, t, bar < 3 ? long * 0.9 : long * 1.6, 0.6, { attack: 0.05, release: 0.8, lp: [500, 1800] });
      if (bar === 2) { this.play('hits', 'crash', 0, t, 0, 0.5); this.play('hits', 'taiko', 0, t, 0, 0.8); }
    }
    // under a fight: the strings' figure, low pulses, drums with a fill at the end of each round
    if (loud('ost')) {
      const k = S.ost[at];
      if (k !== '.') {
        const L = C.notes.length, m = near(C.root, 50) + ((C.notes[k % L] - C.root + 12) % 12) + 12 * Math.floor(k / L);
        this.play('ost', 'strings', m, t, six * 0.55, v(at % 4 === 0 ? 1 : 0.68), { attack: 0.012, release: 0.10, lp: [900, 3600] });
        if (this.state === 'boss') this.play('ost', 'strings', m + 12, t, six * 0.5, v(at % 4 === 0 ? 0.55 : 0.36), { attack: 0.012, release: 0.10, lp: [900, 4200] });
      }
      if (at % 8 === 0 || (this.state === 'boss' && at % 4 === 0) || at === 6) this.play('bass', 'strings', near(C.root, 38), t, six * (at % 8 === 0 ? 2.6 : 1.3), v(0.95), { attack: 0.015, release: 0.16, lp: [300, 1100] });
    }
    if (loud('drums')) {
      const fill = inRound === 7 && at >= 8;
      for (const [k, row] of Object.entries(S.drums)) {
        const x = row[at];
        if (x === '.' || (fill && k !== 'shaker')) continue;
        const soft = k === 'shaker' ? 0.55 : k === 'anvil' ? 0.55 : k === 'sleigh' ? 0.5 : 1;
        this.play('drums', k, 0, t + (k === 'shaker' ? hum() * 0.4 : 0), 0, v(+x / 9) * soft, { pan: { tom: -0.25, rim: 0.3, shaker: 0.4, sleigh: 0.35, anvil: 0.2 }[k] || 0 });
      }
      if (fill) this.play('drums', at % 4 === 0 || at === 15 ? 'taiko' : 'tom', 0, t, 0, 0.45 + 0.5 * (at - 8) / 7, { pan: (at % 3 - 1) * 0.35 });
      if (inRound === 6 && at === 0) this.play('drums', 'swell', 0, t + long * 2 - 2.0 > t ? t + long * 2 - 2.0 : t, 0, 0.42);
      if (inRound === 0 && at === 0 && n > 0) this.play('drums', 'crash', 0, t, 0, 0.45);
    }
  }

  /** Schedule everything up to time `until`. */
  schedule(until) {
    if (!this.ready || !this.state) return;
    if (this.next < this.ctx.currentTime - 0.3) this.next = this.ctx.currentTime + 0.05;      // (the page slept)
    while (this.next < until) {
      this._step(this.step, this.next);
      this.next += 60 / SONGS[this.song].bpm / 4;
      this.step++;
      if (this.state === 'won' && this.step >= 16 * 6) { this.next += 1.5; this._enter('title', this.next); }          // the fanfare over: the arena's tune
    }
  }

  /** From here on a timer keeps the next notes coming (not when rendering offline). */
  start() {
    this.live = true;
    if (this.timer || !this.volume) return;
    this.lim.connect(this.out);
    this.timer = setInterval(() => this.schedule(this.ctx.currentTime + 0.4), 90);
  }

  rest() {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
    setTimeout(() => { if (!this.timer) this.lim.disconnect(); }, 1200);
  }
}
