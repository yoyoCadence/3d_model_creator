// What the machine works out: where every pin, pulley and strand of cord stands at a moment, where the pen is, and the line it has left on the paper. No three.js in here.
import { D, UNITS, GUIDE, strand, onPaper, WINDOW, lerp } from './size.js'; import { AXLE } from './train.js'; import { PORTS, WAVES, settings } from './tide.js';
const { cos, sin, PI, min, max, floor, abs, hypot } = Math;

// ---- what is set on the machine: throw of each pin (mm) and angle of its disc on the axle. The pen moves twice as far as a pulley, so a throw is half the height on paper.
export const SETS = PORTS.map((p) => settings(p).map((q) => ({ A: q.H * p.scale / 2, phase: q.phase })));
/** Who takes part at each step of the "parts" control: all ten, then built up from the moon alone. */
export const PARTS = [{ zh: '十個全開', on: WAVES.map((w) => w.id) }, { zh: '只有月亮 M2', on: ['M2'] }, { zh: '加上太陽 S2', on: ['M2', 'S2'] }, { zh: '加上全日 K1、O1', on: ['M2', 'S2', 'K1', 'O1'] }];
const share = (id, step) => { const i = floor(step), f = step - i, a = PARTS[i % 4].on.includes(id) ? 1 : 0, b = PARTS[(i + 1) % 4].on.includes(id) ? 1 : 0; return lerp(a, b, f); };
const near = (a, b) => a + ((((b - a) % (2 * PI)) + 3 * PI) % (2 * PI) - PI);                              // the angle b, the short way round from a
/** The setting while the port and parts controls stand at any value, also between two stops. */
export function setting(port = 0, parts = 0) { const n = PORTS.length, i = floor(port), f = port - i, a = SETS[i % n], b = SETS[(i + 1) % n]; return a.map((q, k) => ({ A: lerp(q.A, b[k].A, f) * share(WAVES[k].id, parts), phase: f ? lerp(q.phase, near(q.phase, b[k].phase), f) : q.phase })); }
export const keyOf = (port, parts) => `${port % PORTS.length}|${parts % 4}`;

// ---- the works at t hours after New Year
export const crankAngle = (set, k, t) => AXLE[k] * t - set[k].phase;                                     // right-handed about +z, 0 = up; the discs of the lower row are put on upside down
export const rise = (set, k, t) => set[k].A * cos(crankAngle(set, k, t)) * UNITS[k].s;                    // how far a pulley stands above its mean place
/** Height of the pen above the mean line of the paper: every pulley counts twice, up for the upper row, down for the lower. */
export const pen = (set, t) => { let h = 0; for (let k = 0; k < 10; k++) h += 2 * set[k].A * cos(AXLE[k] * t - set[k].phase); return h; };
const slope = (set, t) => { let h = 0; for (let k = 0; k < 10; k++) h -= 2 * set[k].A * AXLE[k] * sin(AXLE[k] * t - set[k].phase); return h; };
/** Length of the cord from the knot to the pen: half turns over the pulleys and straight strands between them. It has to stay the same. */
export function cordLength(set, t) { let L = 0, y = D.cord.tie; for (let k = 0; k < 10; k++) { const p = UNITS[k].pulley + rise(set, k, t); L += abs(p - y) + PI * D.pulley.r; y = p; } return L + GUIDE.y - y + PI * D.pulley.r + GUIDE.y - (D.paper.mid + pen(set, t)); }
/** How far each pulley has turned (radians, right-handed about +z) since every pulley stood in the middle, from the cord that ran over it. */
export function spin(set, t) { let v = 0; const out = []; for (let k = 0; k <= 10; k++) { const y = k < 10 ? rise(set, k, t) : 0, w = 2 * y - v; out.push((w - v) / 2 / D.pulley.r); v = w; } return out; }

// ---- points along the curve: every high and low water, and two between each pair. Kept for each setting and carried on as far as needed
const book = new Map();
function curve(set, key, until) {
  let b = book.get(key); if (!b) { b = { set, t: [], h: [], last: null, at: 0 }; book.set(key, b); }
  while (b.at < until + 30) { const t1 = b.at + 1; if (slope(set, b.at) * slope(set, t1) <= 0 && t1 > 0) { let lo = b.at, hi = t1; const s = slope(set, lo); for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (s * slope(set, m) > 0) lo = m; else hi = m; } const e = (lo + hi) / 2, p = b.last ?? e - 6.2; if (e - p > 1e-3) for (const f of b.last === null ? [] : [0.25, 0.75]) { const x = lerp(p, e, f); b.t.push(x); b.h.push(pen(set, x)); } b.t.push(e); b.h.push(pen(set, e)); (b.ends ??= []).push(e); b.last = e; } b.at = t1; }
  return b;
}
const find = (a, x) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= x) lo = m + 1; else hi = m; } return lo; };   // first index with a value above x
/** High and low waters of a setting between two moments: [{ t, h, high }]. */
export function waters(set, key, t0, t1) { const b = curve(set, key, t1), i = find(b.ends ?? [], t0), out = []; for (let k = i; k < (b.ends?.length ?? 0) && b.ends[k] <= t1; k++) out.push({ t: b.ends[k], h: pen(set, b.ends[k]), high: pen(set, b.ends[k]) > pen(set, b.ends[k] + 0.5) }); return out; }

// ---- the line. A sheet is a list of runs { t0, t1, set, key }: between two runs the setting was changed while the machine stood still
export const SLOTS = 512, DAYS = 60;
/** All points of the line that are still on the paper at moment t, newest first: [{ i, t, h }]. i counts from the start of the sheet; the last point is the pen itself. */
export function line(runs, t, now) {
  const from = t - WINDOW.all, all = []; let base = 0; const seg = [];
  for (const r of runs) { const b = curve(r.set, r.key, r.t1), i0 = find(b.t, r.t0 + 0.02), i1 = max(i0, find(b.t, r.t1 - 0.02)); seg.push({ r, b, i0, i1, base }); base += i1 - i0 + 2; }
  if (now !== undefined) all.push({ i: base, t, h: now });
  for (let k = seg.length - 1; k >= 0 && all.length < SLOTS - 4; k--) { const { r, b, i0, i1, base: o } = seg[k]; if (r.t1 < from) break; all.push({ i: o + i1 - i0 + 1, t: r.t1, h: pen(r.set, r.t1) }); for (let j = i1 - 1; j >= i0 && b.t[j] >= from; j--) all.push({ i: o + 1 + j - i0, t: b.t[j], h: b.h[j] }); if (r.t0 >= from) all.push({ i: o, t: r.t0, h: pen(r.set, r.t0) }); }
  return all.filter((p) => p.t >= from);
}
export { onPaper }; export const WINDOW_ALL = WINDOW.all;
