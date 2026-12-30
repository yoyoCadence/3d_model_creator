// Valve radio: sizes and radio sums. No three.js here. Centimetres; x to the right, y up, z towards the listener. Frequencies in kHz, capacities in pF.
const { sin, cos, tan, PI, hypot, max, min, abs, sqrt, atan2, acos, log, exp } = Math;
export const TAU = PI * 2, RAD = PI / 180, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i, n));
export const D = {
  box: { x: 21, y0: 1.0, y1: 27, z0: -11, z1: 11, wall: 0.9, left: 9, right: 4.5 }, // half width, bottom, top, back, front, corner radii of the top
  pan: { x0: -19.6, x1: 19.4, y0: 2.3, y1: 6.6, z0: -9.6, z1: 7.8 },
  speaker: { p: [-10.4, 15.6], r: 8.0 }, cloth: { x: -10.4, y: 15.0, w: 17.6, h: 19 }, dial: { x0: 2.0, x1: 19.0, y0: 12.4, y1: 20.8, from: 3.0, to: 18.0 }, eye: { p: [10.5, 23.5], r: 1.6, long: 10.1 },
  knobs: { y: 4.4, r: 1.75, Volume: 4.0, Tone: 10.5, Tune: 17.0 },
  gang: { x: 9.2, y: 9.6, z0: 1.4, z1: 7.0, R: 2.6, hub: 0.7, plates: 14, gap: 0.025, sheet: 0.035 }, cordZ: 8.7, shaft: 0.5, wheel: 0.62, runY: 20.9,
  tubes: { // kind, x, z, bulb radius, height over the pan with base
    Mixer: { zh: '變頻管', kind: '6A8', x: 15.6, z: -1.6, r: 1.98, h: 10.2, cap: true }, IF: { zh: '中頻放大管', kind: '6K7', x: 10.0, z: -6.4, r: 1.98, h: 10.2, cap: true }, Audio: { zh: '檢波與電壓放大管', kind: '6Q7', x: 1.8, z: -6.4, r: 1.98, h: 10.2, cap: true }, Power: { zh: '功率放大管', kind: '6F6', x: -3.4, z: -6.4, r: 2.3, h: 10.6 }, Rect: { zh: '整流管', kind: '5Y3', x: -8.6, z: -6.4, r: 2.3, h: 10.6 } },
  cans: [[14.4, -6.5, 1.6, 7.6], [5.9, -6.5, 1.6, 7.6]], iron: { x: -15.2, z: -5.0, w: 6.6, d: 7.0, h: 7.2 }, lytic: [-9.4, -1.6, 1.55, 7.0],
};
export const TRAVEL = D.dial.to - D.dial.from, DRUM = TRAVEL / PI; // half a turn of the drum moves the pointer over the whole dial
export const TURNS = TRAVEL / (TAU * D.shaft);
// ---- the tuned circuits
export const F = { lo: 530, hi: 1620, IF: 455, step: 9 };
/** Frequency at dial position p = 0 … 1: every centimetre multiplies it by the same number. */
export const freq = (p) => F.lo * (F.hi / F.lo) ** p, posOf = (f) => log(f / F.lo) / log(F.hi / F.lo);
export const GANG = { min: 15, max: 415 };
const RATIO = (F.hi / F.lo) ** 2;
/** Trimmer that makes the span of the gang fit the span of the band, and the coil that goes with it (µH). */
export const TRIM = (GANG.max - RATIO * GANG.min) / (RATIO - 1), COIL = 1e18 / ((TAU * F.lo) ** 2 * (GANG.max + TRIM)) * 1e-6;
/** Capacity of one gang when its plates are pushed in by m = 0 … 1. */
export const capAt = (m) => (GANG.max + TRIM) * RATIO ** (m - 1) - TRIM;
/** Outline of a rotor plate: radius at angle a (0 … π) behind the edge that goes in first, so that the capacity follows the law above. */
export const plateR = (a) => sqrt(D.gang.hub ** 2 + (D.gang.R ** 2 - D.gang.hub ** 2) * RATIO ** (a / PI - 1));
/** Capacity worked out from the plates themselves: overlap, gap and number of plates. */
export const capFromPlates = (m) => { const n = 400; let A = 0; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * PI; if (a < m * PI) A += (plateR(a) ** 2 - D.gang.hub ** 2) / 2 * PI / n; } return 0.08854 * A * D.gang.plates * 2 / D.gang.gap; };
/** Oscillator: the same gang, a padder in series, its own coil and trimmer, made to fit at three places of the dial. */
export const OSC = (() => {
  const at = [600, 1000, 1450], C = at.map((f) => capAt(1 - posOf(f))), want = at.map((f) => f + F.IF), sum = (Cp, T) => C.map((c) => 1 / (1 / Cp + 1 / (c + T))), miss = (Cp, T) => { const S = sum(Cp, T), k = S.map((s, i) => s * want[i] ** 2); return [k[0] / k[1] - 1, k[2] / k[1] - 1]; }; let x = [450, 45]; for (let i = 0; i < 60; i++) { const e = miss(...x), h = 0.01, a = miss(x[0] + h, x[1]), b = miss(x[0], x[1] + h), J = [(a[0] - e[0]) / h, (b[0] - e[0]) / h, (a[1] - e[1]) / h, (b[1] - e[1]) / h], d = J[0] * J[3] - J[1] * J[2]; x = [x[0] - (J[3] * e[0] - J[1] * e[1]) / d, x[1] - (J[0] * e[1] - J[2] * e[0]) / d]; }
  const [Cp, T] = x, L = 1e18 / ((TAU * want[1]) ** 2 * sum(Cp, T)[1]) * 1e-6; return { Cp, T, L, f: (p) => { const c = capAt(1 - p), s = 1 / (1 / Cp + 1 / (c + T)); return 1e3 * 1e3 / (TAU * sqrt(L * s)); } };
})();
/** The station that the set really takes in at p is set by the oscillator. */
export const heard = (p) => OSC.f(p) - F.IF;
/** How much of a signal gets through the intermediate stages when it is d kHz off: 3 dB down at 2.2, 60 dB down at 39 (measured on a set of this kind). */
export const pass = (d) => 1 / sqrt(1 + (abs(d) / 2.2) ** 4.81);
/** The coil in front: wide, keeps the image away. */
export const front = (f, f0, Qf = 70) => 1 / sqrt(1 + (Qf * (f / f0 - f0 / f)) ** 2);
/** Made-up stations on the 9 kHz grid. dB: strength at the aerial over 1 µV. */
export const STATIONS = [{ f: 621, zh: '海風', db: 62 }, { f: 801, zh: '稻香', db: 54 }, { f: 1008, zh: '山城', db: 66 }, { f: 1206, zh: '星光', db: 50 }, { f: 1458, zh: '夜貓', db: 58 }];
/** What comes in at p: the best station, its strength after the filters (dB), eye volts, shadow of the eye (degrees), loudness and hiss 0 … 1. */
export function receive(p) {
  const f = heard(p), f0 = freq(p); let best = 0, level = -99; STATIONS.forEach((s, i) => { const l = s.db + 20 * log(pass(s.f - f) * front(s.f, f0)) / Math.LN10; if (l > level) { level = l; best = i; } }); const s = STATIONS[best], V = -8 * clamp((level - 18) / 50), shadow = 90 * clamp(1 + V / 7.6), loud = smooth(8, 30, level), hiss = 0.35 * (1 - smooth(14, 46, level)); return { f, i: best, level, V, shadow, loud, hiss, off: s.f - f };
}
/** Heating up: glow of the cathodes and readiness of the set, t in real seconds. */
export const glow = (t) => 1 - exp(-t / 6), ready = (t) => smooth(9, 17, t);
// ---- the cord: drum → left wheel → along the dial → right wheel → down to the spindle, 2 turns → back under the drum
const G = D.gang, W = D.wheel, tang = ([x, y, r], [u, v, s], side) => { const d = hypot(u - x, v - y), a = atan2(v - y, u - x), k = side * acos(clamp((r - s) / d, -1, 1)); return [[x + r * cos(a + k), y + r * sin(a + k)], [u + s * cos(a + k), v + s * sin(a + k)]]; };
export const WHEELS = { drum: [G.x, G.y, DRUM], left: [2.5, D.runY, W], right: [19.0, D.runY, W], spindle: [D.knobs.Tune, D.knobs.y, D.shaft] };
export const CORD = (() => {
  const { drum, left, right, spindle } = WHEELS, ab = tang(drum, left, 1), bc = tang(left, right, 1), cd = tang(right, spindle, 1), da = tang(spindle, drum, 1), arc = ([x, y, r], p, q, more = 0) => { let a = atan2(p[1] - y, p[0] - x), b = atan2(q[1] - y, q[0] - x); while (b > a) b -= TAU; b -= more * TAU; const n = max(4, Math.ceil((a - b) / 0.12)); return { pts: range(n + 1, (i) => { const t = lerp(a, b, i / n); return [x + r * cos(t), y + r * sin(t), more ? (i / n - 0.5) * 0.22 * more : 0]; }), turn: a - b }; };
  const D1 = arc(drum, da[1], ab[0], 1), L = arc(left, ab[1], bc[0]), R = arc(right, bc[1], cd[0]), S = arc(spindle, cd[1], da[0], 2), z = (P) => P.map(([x, y, k = 0]) => [x, y, D.cordZ + k]); const pts = [...z(D1.pts), ...z(L.pts), ...z(R.pts), ...z(S.pts)]; let len = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; len += hypot(...a.map((v, k) => v - b[k])); } return { pts, len, wraps: { drum: D1.turn, spindle: S.turn } };
})();
/** Outline of the cabinet, counter-clockwise from the lower left corner, shrunk by k. */
export const shape = (k = 0, seg = 14) => { const { x, y0, y1, left, right } = D.box, o = [[-x + k, y0 + k], [x - k, y0 + k]]; for (let i = 0; i <= seg; i++) { const a = i / seg * PI / 2; o.push([x - right + (right - k) * cos(a), y1 - right + (right - k) * sin(a)]); } for (let i = 0; i <= seg; i++) { const a = PI / 2 + i / seg * PI / 2; o.push([-x + left + (left - k) * cos(a), y1 - left + (left - k) * sin(a)]); } return o; };
void sin; void tan;
