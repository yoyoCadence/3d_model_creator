// What happens when: five journeys written as keys, run once through the water sums, then read back at any moment. No three.js here.
import { D, WAIT, LEAF, GATES, gateTurn, onLeaf, landAt, clamp, lerp, smooth, range } from './size.js';
import { step, float, openable, FAST } from './flow.js';
const { sin, cos, abs, atan2, min, max, hypot, PI } = Math;
export const track = (keys) => (t) => { let i = 0; while (i < keys.length - 1 && t >= keys[i + 1][0]) i++; const a = keys[i], b = keys[i + 1]; return b ? lerp(a[1], b[1], smooth(a[0], b[0], t)) : a[1]; };
export const REST = { x: WAIT.low, way: -1, h: D.low, pt: 0, pb: 0, gt: 0, gb: 1, shake: 0 };

// ---------------------------------------------------------------- the people. top looks after the upper gate, far and near after one lower leaf each
const BEAM = -2.85, LEAN = 0.52, PULL = { open: 0.24, try: 0.42, shut: -0.16, wind: 0 };
/** Standing at the beam of a gate, always on the land side of it, facing it: push to open, pull to shut. */
function pusher(g, k) { const a = gateTurn(g, k), s = Math.sign(g.open - g.shut), p = onLeaf(g, k, BEAM), v = [cos(a) * BEAM * s, -sin(a) * BEAM * s], n = hypot(...v); return { x: p[0] - v[0] / n * LEAN, z: p[1] - v[1] / n * LEAN, yaw: atan2(v[0], v[1]) }; }
export const STAND = { top: { x: D.culvert.x, z: -D.culvert.far - 0.68, yaw: 0 }, far: { x: 7.1, z: -0.7, y: 5.18, yaw: -1.9 }, near: { x: 7.1, z: 0.7, y: 5.18, yaw: -1.24 } };
const WHO = { top: GATES.top, far: GATES.far, near: GATES.near };
/** jobs: [from, to, 'open' | 'shut' | 'wind' | 'try'], in order. In between they walk to the next one. */
function people(name, jobs, q, t) {
  const g = WHO[name], k = name === 'top' ? q.gt : q.gb, wind = name === 'top' ? q.pt : q.pb, spot = (j) => (j[2] === 'wind' ? STAND[name] : pusher(g, j[2] === 'try' ? k : t < j[0] ? (j[2] === 'open' ? 0 : 1) : t > j[1] ? (j[2] === 'open' ? 1 : 0) : k));
  let i = 0; while (i < jobs.length - 1 && t > jobs[i][1]) i++; const j = jobs[i], prev = jobs[i - 1], here = spot(j); let p = here, walk = 0; const up = (a) => a.y ?? landAt(a.x);
  if (t < j[0] && prev) { const a = spot(prev), d = hypot(here.x - a.x, here.z - a.z), u = smooth(prev[1], min(j[0], prev[1] + max(0.6, d / 2.2)), t); if (d > 0.05) { const mid = u > 0.02 && u < 0.98, yaw = atan2(here.x - a.x, here.z - a.z); p = { x: lerp(a.x, here.x, u), z: lerp(a.z, here.z, u), y: lerp(up(a), up(here), smooth(0.2, 0.8, up(a) > up(here) + 0.05 ? u * 2 : up(here) > up(a) + 0.05 ? u * 2 - 1 : u)), yaw: mid ? yaw : u < 0.5 ? a.yaw : here.yaw }; walk = mid ? d * u / 0.42 : 0; } }
  const busy = t >= j[0] && t <= j[1]; const push = busy && j[2] !== 'wind' ? smooth(j[0], j[0] + 0.2, t) * smooth(j[1], j[1] - 0.15, t) : 0; return { ...p, y: up(p), walk, stride: walk ? 1 : 0, lean: push * PULL[j[2]], arms: push, wind: busy && j[2] === 'wind' ? wind * 5 + 0.001 : 0 };
}

// ---------------------------------------------------------------- the journeys
const IN = 4, SH = 1.6, W = 1;
const JOURNEY = {
  Up: { end: 22, way: -1, h0: D.low, x: [[0, WAIT.low], [IN, WAIT.lock], [17.6, WAIT.lock], [21.6, WAIT.high]], gb: [[IN + 0.2, 1], [IN + 0.2 + SH, 0]], pt: [[6.2, 0], [6.2 + W, 1], [17.5, 1], [18.3, 0]], gt: [[15.6, 0], [17.4, 1]],
    top: [[6.2, 7.2, 'wind'], [15.6, 17.4, 'open']], low: [[IN + 0.2, IN + 0.2 + SH, 'shut'], [22, 23, 'shut']] },
  Down: { end: 22, way: 1, h0: D.high, x: [[0, WAIT.high], [IN, WAIT.lock], [17.6, WAIT.lock], [21.6, WAIT.low]], gt: [[IN + 0.2, 1], [IN + 0.2 + SH, 0]], pb: [[6.2, 0], [6.2 + W, 1], [17.5, 1], [18.3, 0]], gb: [[0, 0], [15.6, 0], [17.4, 1]],
    top: [[IN + 0.2, IN + 0.2 + SH, 'shut'], [22, 23, 'shut']], low: [[6.2, 7.2, 'wind'], [15.6, 17.4, 'open']] },
  Push: { end: 17, way: -1, h0: D.low, x: [[0, WAIT.lock]], gb: [[0, 0]], pt: [[0.4, 0], [1.4, 1]], gt: [[13.2, 0], [15, 1]], shake: [[4.2, 5], [5.6, 6.4], [7, 7.8]],
    top: [[0.4, 1.4, 'wind'], [4.2, 5, 'try'], [5.6, 6.4, 'try'], [7, 7.8, 'try'], [13.2, 15, 'open']], low: [[30, 31, 'wind']] },
  Both: { end: 20, way: -1, h0: D.low, x: [[0, WAIT.lock]], gb: [[0, 0]], pt: [[0.4, 0], [1.4, 1]], pb: [[2.4, 0], [3.4, 1], [10.6, 1], [11.6, 0]], gt: [[0, 0]],
    top: [[0.4, 1.4, 'wind'], [30, 31, 'wind']], low: [[2.4, 3.4, 'wind'], [10.6, 11.6, 'wind'], [30, 31, 'wind']] },
  Ledge: { end: 18, way: 1, h0: D.high, x: [[0, WAIT.back], [15, WAIT.back], [16.8, WAIT.lock]], gb: [[0, 0]], gt: [[0, 0]], pb: [[0.6, 0], [1.6, 1], [3.9, 1], [4.5, 0]], pt: [[6.6, 0], [7.6, 1], [15.6, 1], [16.4, 0]],
    top: [[6.6, 7.6, 'wind'], [15.6, 16.4, 'wind']], low: [[0.6, 1.6, 'wind'], [3.9, 4.5, 'wind'], [30, 31, 'wind']] },
};
const DT = 1 / 30;
export const journeys = Object.fromEntries(Object.entries(JOURNEY).map(([name, j]) => {
  const f = { x: track(j.x), gt: track(j.gt ?? [[0, 0]]), gb: track(j.gb ?? [[0, 1]]), pt: track(j.pt ?? [[0, 0]]), pb: track(j.pb ?? [[0, 0]]) }, n = Math.ceil(j.end / DT) + 1, H = [], R = [], VI = [], VO = []; let h = j.h0, vi = 0, vo = 0;
  for (let i = 0; i < n; i++) { const t = i * DT; H.push(h); const was = h; if (f.gt(t) > 0) h = D.high; else if (f.gb(t) > 0) h = D.low; else { const s = step(h, f.pt(t), f.pb(t), DT * FAST); h = s.h; vi += s.in; vo += s.out; } VI.push(vi); VO.push(vo); R.push((h - was) / DT); }
  const read = (A, t) => { const u = clamp(t / DT, 0, n - 1.001), i = Math.floor(u); return lerp(A[i], A[i + 1], u - i); };
  const shake = (t) => (j.shake ?? []).reduce((s, [a, b]) => s + (t > a && t < b ? sin((t - a) / (b - a) * PI) * (0.6 + 0.4 * sin(t * 34)) : 0), 0);
  return [name, { end: j.end, keys: j, at(t) { const q = { x: f.x(t), way: j.way, h: read(H, t), pt: f.pt(t), pb: f.pb(t), gt: f.gt(t), gb: f.gb(t), shake: shake(t), rate: read(R, t), vin: read(VI, t), vout: read(VO, t), t }; Object.assign(q, { boat: float(q.x, q.h) }); q.people = { top: people('top', j.top, q, t), far: people('far', j.low, q, t), near: people('near', j.low, q, t) }; return q; } }];
}));
/** The three when nothing is asked of them. */
export const idle = (q, act = {}) => ({ top: person('top', q, act.top), far: person('far', q, act.low), near: person('near', q, act.low) });
function person(name, q, act) { const g = WHO[name], k = name === 'top' ? q.gt : q.gb, wind = name === 'top' ? q.pt : q.pb, p = act?.kind === 'wind' || (name === 'top' && !act) ? STAND[name] : pusher(g, k); return { ...p, y: p.y ?? landAt(p.x), walk: 0, stride: 0, lean: act && act.kind !== 'wind' ? PULL[act.kind] : 0, arms: act && act.kind !== 'wind' ? 1 : 0, wind: act?.kind === 'wind' ? wind * 5 + 0.001 : 0 }; }
void openable; void range; void abs; void min; void max; void LEAF;
