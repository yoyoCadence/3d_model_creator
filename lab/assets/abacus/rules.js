// How sums are done with beads. A rod is [five, ones]: five 0-1, ones 0-4. Nothing here knows about three.js.
import { D, max, min, floor } from './size.js';
export const N = D.rods, blank = () => Array.from({ length: N }, () => [0, 0]), digit = ([f, o]) => f * 5 + o, value = (s) => s.reduce((a, r, i) => a + digit(r) * 10 ** i, 0), put = (v, at = 0, s = blank()) => { for (let i = at; i < N && v > 0; i++) { const d = v % 10; s[i] = [d >= 5 ? 1 : 0, d % 5]; v = floor(v / 10); } return s; };
/**
 * Add d (−9 … 9) on a rod with as few pushes as a trained hand uses. Pushes: { rod, five: ±1 } or { rod, ones: ±n }.
 * straight · five: "5 and take back" · ten: "take the rest to ten away, one more on the left" · lend: the same backwards
 */
export function add(s, rod, d) {
  const [f, o] = s[rod], a = f * 5 + o, out = []; if (!d) return out; const push = (p) => { out.push(p); const r = s[p.rod]; s[p.rod] = [r[0] + (p.five ?? 0), r[1] + (p.ones ?? 0)]; const q = s[p.rod]; if (q[0] < 0 || q[0] > 1 || q[1] < 0 || q[1] > 4) throw new Error(`bad push on rod ${p.rod}`); };
  if (d > 0 && a + d <= 9) { const n = d % 5, h = d >= 5 ? 1 : 0; if (o + n <= 4 && f + h <= 1) { if (n) push({ rod, ones: n, why: 'straight' }); if (h) push({ rod, five: 1, why: 'straight' }); } else { push({ rod, five: 1, why: 'five' }); push({ rod, ones: d - 5, why: 'five' }); } return out; }   // the second case needs d < 5: five down, 5 − d back
  if (d < 0 && a + d >= 0) { const e = -d, n = e % 5, h = e >= 5 ? 1 : 0; if (o >= n && f >= h) { if (h) push({ rod, five: -1, why: 'straight' }); if (n) push({ rod, ones: -n, why: 'straight' }); } else { push({ rod, ones: 5 - e, why: 'five' }); push({ rod, five: -1, why: 'five' }); } return out; }
  if (d > 0) { for (const p of add(s, rod, d - 10)) out.push({ ...p, why: 'ten' }); for (const p of add(s, rod + 1, 1)) out.push({ ...p, why: p.why === 'straight' ? 'carry' : p.why }); return out; }
  for (const p of add(s, rod + 1, -1)) out.push({ ...p, why: p.why === 'straight' ? 'borrow' : p.why }); for (const p of add(s, rod, d + 10)) out.push({ ...p, why: 'lend' }); return out;
}
/** Which stick does it: ones go up with the thumb, everything else is the first finger's. */
export const finger = (p) => (p.ones > 0 ? 'thumb' : 'index');

// ---------------------------------------------------------------- a sum as a timetable
const PUSH = 0.42, GAP = 0.3, REST = 1.0;
/** steps: [{ say, add: [rod, d] } | { say, wait }]. Returns { from, plays: [{ t0, t1, before, after, push }], says: [[t, line]], end, last }. */
export function plan(steps, from = blank(), t = 0.8, pace = 1) { let s = from.map((r) => r.slice()); const plays = [], says = []; for (const q of steps) { if (q.say !== undefined) says.push([t, q.say]); if (q.wait) { t += q.wait; continue; } t += (q.read ?? 0.9) * pace; const list = add(s.map((r) => r.slice()), ...q.add); for (const push of list) { const before = s, after = s.map((r) => r.slice()), r = after[push.rod]; after[push.rod] = [r[0] + (push.five ?? 0), r[1] + (push.ones ?? 0)]; plays.push({ t0: t, t1: t + PUSH, before, after, push }); s = after; t += PUSH + GAP * pace; } t += (q.rest ?? 0.35) * pace; } return { from, plays, says, end: t + REST, last: s }; }
const ease = (x) => { x = max(0, min(1, x)); return x * x * (3 - 2 * x); };
/** A rod with its lower beads one by one (0 down … 1 up): beads pushed together move together. */
export const spread = ([f, o]) => [f, Array.isArray(o) ? o : [0, 1, 2, 3].map((n) => max(0, min(1, o - n)))];
const mix = (a, b, k) => { const [f, o] = spread(a), [g, q] = spread(b); return [f + (g - f) * k, o.map((v, n) => v + (q[n] - v) * k)]; };
/** Rods scaled towards 0. */
export const fade = (r, k) => mix([0, 0], r, k);
/** Rods at time t: numbers in between while beads are moving. */
export function at(film, t) { let s = film.from; for (const p of film.plays) { if (t < p.t0) break; if (t >= p.t1) { s = p.after; continue; } const k = ease((t - p.t0) / (p.t1 - p.t0)); return p.before.map((r, i) => (i === p.push.rod ? mix(r, p.after[i], k) : r)); } return s; }
/** Rods for an amount while one rod (rod) goes from v to v + 1, k 0 … 1: first this rod, then the carries to its left, one after another. */
export function counting(total, rod, k) { const a = put(total), b = put(total + 10 ** rod); if (k <= 0) return a; if (k >= 1) return b; let top = rod; for (let i = rod; i < N; i++) if (a[i][0] !== b[i][0] || a[i][1] !== b[i][1]) top = i; const n = top - rod + 1; return a.map((r, i) => { if (i < rod || i > top) return r; const x = ease(k * n - (i - rod)); return mix(r, b[i], x); }); }

// ---------------------------------------------------------------- the four lessons
export const LESSONS = {
  count: { title: '從 1 數到 12', from: 0, steps: [...[1, 2, 3, 4].map((n) => ({ say: n === 1 ? '下面的珠子一顆算 1，往上推' : `${n}`, add: [0, 1], read: n === 1 ? 1.4 : 0.3, rest: 0.1 })), { say: '滿五：上珠算 5，撥下來；四顆下珠退回去', add: [0, 1], read: 1.3, rest: 0.9 }, ...[6, 7, 8, 9].map((n) => ({ say: `5 加 ${n - 5}，就是 ${n}`, add: [0, 1], read: 0.3, rest: 0.1 })), { say: '滿十：這一檔全部退回，左邊一檔加 1', add: [0, 1], read: 1.4, rest: 1 }, { say: '左邊一顆代表 10，這就是 11', add: [0, 1], read: 0.5, rest: 0.2 }, { say: '12', add: [0, 1], read: 0.3, rest: 0.6 }] },
  plus: { title: '48 + 37', from: 48, steps: [{ say: '先擺好 48，從高位開始加', wait: 1.6 }, { say: '十位 4 加 3：下珠不夠，下五去二', add: [1, 3], read: 1.5, rest: 1 }, { say: '個位 8 加 7：超過十，去三進一', add: [0, 7], read: 1.6, rest: 0.8 }, { say: '答案 85', wait: 1.6 }] },
  minus: { title: '85 − 37', from: 85, steps: [{ say: '先擺好 85，從高位開始減', wait: 1.6 }, { say: '十位 8 減 3：直接退三顆', add: [1, -3], read: 1.3, rest: 0.8 }, { say: '個位 5 減 7：不夠，向十位借一，還三', add: [0, -7], read: 1.7, rest: 0.9 }, { say: '答案 48', wait: 1.6 }] },
  times: { title: '24 × 13', from: 0, keep: [[13, 11], [24, 8]], steps: [{ say: '左邊擺 13 和 24 當提醒，答案放右邊', wait: 2 }, { say: '20 × 10 = 200，百位加 2', add: [2, 2], read: 1.4 }, { say: '20 × 3 = 60，十位加 6', add: [1, 6], read: 1.4 }, { say: '4 × 10 = 40，十位加 4：滿十進一', add: [1, 4], read: 1.6, rest: 0.7 }, { say: '4 × 3 = 12，先加十位的 1', add: [1, 1], read: 1.4 }, { say: '再加個位的 2', add: [0, 2], read: 0.9 }, { say: '答案 312', wait: 1.8 }] },
};
export const film = (name) => { const q = LESSONS[name], s = put(q.from); for (const [v, r] of q.keep ?? []) put(v, r, s); return { ...plan(q.steps, s), title: q.title }; };

// ---------------------------------------------------------------- clearing it: tip it up, let the beads fall, lay it down, sweep the fives away
/** ESTIMATE: wood on bamboo starts to slide at about 14°. */
export const SLIP = 0.25;
export const TILT = (t) => { const up = ease((t - 0.5) / 0.9), dn = ease((t - 2.1) / 0.8); return 58 * (up - dn); };   // degrees, the far edge lifted
/** How far the beads have slid (mm) at time t, from the tilt alone. */
export const slid = (() => { const o = [0]; let v = 0, s = 0; const dt = 1 / 500; for (let t = 0; t < 3; t += dt) { const a = TILT(t) * Math.PI / 180, pull = 9810 * (Math.sin(a) - SLIP * Math.cos(a)); v = max(0, v + pull * dt); s = min(D.play, s + v * dt); if (s >= D.play) v = 0; o.push(s); } return (t) => o[min(o.length - 1, max(0, Math.round(t / dt)))]; })();
