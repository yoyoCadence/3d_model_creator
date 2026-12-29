// The strings of the piano, worked out from physics; no three.js here. Millimetres, newtons, hertz.
// Plan coordinates [x, z]: the player sits at +z and looks to -z, so the bass is at -x and the tail at -z.
// A string of mass m per metre and length L sounds f when its tension is (2 L f)^2 m. Lengths are chosen (they shape the case); wire and winding follow from the pull wanted.
const { sin, cos, PI, sqrt, round, abs, min, max } = Math, RAD = PI / 180;
/** Straight lines between stations. */
export const along = (rows) => (x) => { let i = 0; while (i < rows.length - 2 && x > rows[i + 1][0]) i++; const [a, p] = rows[i], [b, q] = rows[i + 1]; return p + (q - p) * min(1, max(0, (x - a) / (b - a))); };
const soft = (rows) => { const f = along(rows), w = (rows.at(-1)[0] - rows[0][0]) / rows.length * 0.5; return (x) => { let s = 0; for (let i = -4; i <= 4; i++) { const y = x + w * i / 4; s += y < rows[0][0] ? 2 * f(rows[0][0]) - f(2 * rows[0][0] - y) : y > rows.at(-1)[0] ? 2 * f(rows.at(-1)[0]) - f(2 * rows.at(-1)[0] - y) : f(y); } return s / 9; }; };

export const NOTES = 88, STEEL = 7850, COPPER = 8960, STRIKE = 436;                    // STRIKE: z of the line on which all hammers hit
export const freq = (n) => 440 * 2 ** ((n - 49) / 12);
const NAMES = ['A', 'A#', 'B', 'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#'];
export const nameOf = (n) => NAMES[(n - 1) % 12] + Math.floor((n + 8) / 12);
export const isBlack = (n) => NAMES[(n - 1) % 12].length > 1;
/** 'C#5' -> 53. */
export const noteOf = (s) => { const [, a, o] = s.match(/^([A-G]#?)(\d)$/), k = NAMES.indexOf(a); return k + 1 + 12 * (k > 2 ? o - 1 : +o); };

// sections of the iron plate: a strut stands in every gap
export const SECTIONS = [[1, 26], [27, 50], [51, 68], [69, 88]], BASS = 26, LAST_DAMPER = 68;
const GAP = [0, 48, 60, 72], PITCH = 13.25; export const sectionOf = (n) => SECTIONS.findIndex(([, b]) => n <= b);
export const hammerX = (n) => -612.4 + (n - 1) * PITCH + GAP[sectionOf(n)];
export const unisons = (n) => n <= 10 ? 1 : n <= BASS ? 2 : 3;
const angle = (n) => n <= BASS ? along([[1, 12.5], [26, 19.5]])(n) : soft([[27, -11], [40, -6.5], [52, -3], [70, 0], [88, 1.5]])(n);
/** Where the hammer hits, as a part of the length. */
const ratio = soft([[1, 0.122], [27, 0.12], [49, 0.118], [64, 0.1], [76, 0.08], [88, 0.062]]);
/** Speaking length: 52 mm at the top, times 1.88 for every octave down, held back in the tenor so that the piano stays 1.8 m long. */
const speaking = (n) => { if (n <= BASS) return along([[1, 1285], [26, 960]])(n); const o = (88 - n) / 12, free = 52 * 1.88 ** o; return free * (1 - 0.165 * max(0, (46 - n) / 19) ** 1.6); };
const tail = (n) => n <= BASS ? along([[1, 105], [26, 82]])(n) : soft([[27, 120], [50, 78], [70, 56], [88, 44]])(n);

const WIRE = Array.from({ length: 20 }, (_, i) => 0.775 + i * 0.025);                                     // music wire comes in steps of 0.025 mm
/** Breaking stress of music wire, N/mm2: thin wire is stronger. */
export const breaking = (d) => 2620 - 620 * (d - 0.775);
const steel = (d) => STEEL * PI / 4 * d * d * 1e-6;                                                         // kg per metre
export const strings = Array.from({ length: NOTES }, (_, i) => {
  const n = i + 1, f = freq(n), L = speaking(n), v = 2 * L / 1000 * f, a = angle(n) * RAD, d = [sin(a), -cos(a)], wound = n <= BASS; let core, over = 0, mass;
  if (wound) { const want = n <= 10 ? along([[1, 980], [10, 900]])(n) : along([[11, 760], [26, 690]])(n); core = round(along(n <= 10 ? [[1, 1.4], [10, 1.2]] : [[11, 1.1], [26, 0.95]])(n) / 0.025) * 0.025; const need = want / v ** 2 - steel(core); over = round((sqrt((core * 1e-3) ** 2 + need / (COPPER * (PI / 4) ** 2)) * 1e3 - core) / 2 / 0.05) * 0.05; const D = core + 2 * over; mass = steel(core) + COPPER * (PI / 4) ** 2 * (D * D - core * core) * 1e-6; }
  else { const want = soft([[27, 640], [50, 700], [88, 700]])(n), d0 = sqrt(want / v ** 2 / (STEEL * PI / 4)) * 1e3; core = WIRE.reduce((b, w) => abs(w - d0) < abs(b - d0) ? w : b); mass = steel(core); }
  const T = v * v * mass, x = hammerX(n), r = ratio(n), at = (s) => [x + d[0] * s, STRIKE + d[1] * s];    // s: along the string from the hammer towards the tail
  return { n, name: nameOf(n), f, L, wound, core, over, outer: core + 2 * over, tension: T, load: T / (PI / 4 * core * core * breaking(core)), count: unisons(n), gap: unisons(n) === 3 ? 4.1 : 5.6, angle: a, dir: d, r, x, at, front: at(-L * r), bridge: at(L * (1 - r)), hitch: at(L * (1 - r) + tail(n)), black: isBlack(n) };
});
export const total = strings.reduce((s, q) => s + q.tension * q.count, 0);
/** Side offset of string k of a note. */
export const side = (q, k) => (k - (q.count - 1) / 2) * q.gap;

// the case in plan: a straight spine at the bass side, the tail, and the bent side that follows the ends of the strings
const curve = (p, q = 16) => { const out = []; for (let i = 1; i < p.length - 2; i++) for (let k = 0; k < q; k++) { const t = k / q, [a, b, c, d] = [p[i - 1], p[i], p[i + 1], p[i + 2]]; out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))); } out.push(p.at(-2)); return out; };
export const CASE = { half: 740, front: 880, tail: -900, wall: 46 };
/** Outside of the rim from the front of the bass arm, round the tail, to the front of the treble arm. */
export const rimLine = [[-740, 880], ...curve([[-740, -520], [-740, -660], [-722, -766], [-662, -852], [-566, -893], [-450, -900], [-330, -893], [-210, -852], [-104, -768], [-12, -640], [76, -500], [170, -362], [284, -232], [414, -118], [542, -14], [650, 102], [716, 232], [740, 372], [740, 500]], 5), [740, 880]];
/** The rim line moved inward by d. */
export const inset = (d, line = rimLine) => line.map((p, i) => { const a = line[max(0, i - 1)], b = line[min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - (b[1] - a[1]) / l * d, p[1] + (b[0] - a[0]) / l * d]; });

// the keyboard: 52 white keys of 23.56 mm; the tails between the black keys are all nearly equally wide, so the black keys stand a little off the cracks
export const KEYS = { half: 612.5, white: 1225 / 52 };
export const keys = (() => { const w = KEYS.white, out = []; let k = 0; for (let n = 1; n <= NOTES; n++) { const i = (n + 8) % 12, low = i < 5, group = low ? 0 : 5, parts = low ? 5 : 7, span = (low ? 3 : 4) * w, first = -KEYS.half + (Math.floor((n + 8) / 12) * 7 - 5) * w + (low ? 0 : 3 * w), t0 = first + (i - group) * span / parts, t1 = t0 + span / parts, black = isBlack(n); const x0 = -KEYS.half + k * w, x1 = x0 + w; out.push(black ? { n, black, x: (t0 + t1) / 2, tail: [t0, t1] } : { n, black, x: (max(t0, x0) + min(t1, x1)) / 2, front: [x0, x1], tail: [n === 1 ? x0 : t0, n === NOTES ? x1 : t1] }); if (!black) k++; } return out; })();
