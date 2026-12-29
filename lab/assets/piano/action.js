// One note of the action, seen from the side; no three.js here. Points are [z, y] in millimetres in the piano's own coordinates (+z = player).
// All angles are turns about x: positive lifts the far (string) side of a part and tips its top towards the player.
// The key, the wippen and the jack follow the finger exactly; the hammer flies: its contacts with jack, lever, string and check are solved every 0.05 ms.
const { sin, cos, hypot, min, max, abs, PI } = Math;
export const rot = (p, c, a) => { const u = p[0] - c[0], v = p[1] - c[1], s = sin(a), k = cos(a); return [c[0] + u * k + v * s, c[1] - u * s + v * k]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];

export const A = {
  bed: 680, string: 872, bass: 9,                                       // top of the key bed; height of the strings where they are hit; the bass lies 9 mm higher
  key: { pivot: [630, 701], front: 850, back: 393, y: [701, 723], dip: 10 / 220, black: 798 },
  capstan: [527, 737],
  wippen: { pivot: [478, 762], heel: 737 },
  jack: { pivot: [552, 757], top: 802.6, w: [553.2, 556.7], toe: [571, 764] },
  button: { z: 566, y: 770.43 },                                          // the let-off button the toe of the jack runs into
  lever: { pivot: [502, 783], top: [[556, 803], [502, 790.8]], drop: { z: 564, y: 811.55 } },   // repetition lever and the screw that stops it
  hammer: { pivot: [566.5, 822], len: 130.5, bore: 50, rest: -0.362, knuckle: [549.5, 812.5], r: 4.5, tail: [427.5, 801] },
  check: { at: -0.108, lean: 0.43, up: 13, down: 9, thick: 9 },              // where the falling hammer is caught; slope of the pad
  damper: { pivot: [330, 745], wire: 376, touch: 402, gap: 3.6 },
};
const K = A.key, H = A.hammer, W = A.wippen.pivot, J = A.jack, L = A.lever;
/** Angle a for which the straight line through p with height y0 (in the part's own rest position, level) passes through q; the part turns about c. */
const levelThrough = (q, c, y0) => { const [u, v] = sub(q, c), d = y0 - c[1]; let a = 0; for (let i = 0; i < 6; i++) a -= (u * sin(a) + v * cos(a) - d) / (u * cos(a) - v * sin(a)); return a; };
/** Same for any line a-b of the part: height above/below the line at the fixed point q is brought to zero. */
const lineThrough = (q, c, p0, p1) => { const n = [-(p1[1] - p0[1]), p1[0] - p0[0]], l = hypot(...n), off = (a) => { const r = rot(q, c, -a); return ((r[0] - p0[0]) * n[0] + (r[1] - p0[1]) * n[1]) / l; }; let a = 0; for (let i = 0; i < 8; i++) { const f = off(a), g = (off(a + 1e-5) - f) / 1e-5; a -= f / g; } return a; };

/** Wippen turn for a key turn. */
export const wippenAt = (key) => levelThrough(rot(A.capstan, K.pivot, key), W, A.wippen.heel);
/** A point of a part riding on the wippen (jack: turn j about its pin), in space. */
export const onWippen = (p, w) => rot(p, W, w);
export const jackPoint = (p, w, j) => onWippen(rot(p, J.pivot, j), w);
export const leverPoint = (p, w, l) => onWippen(rot(p, L.pivot, l), w);
export const knuckleAt = (h) => rot(H.knuckle, H.pivot, h);
/** Jack turn forced by the let-off button (0 while the toe is still below it). */
export const jackAt = (w) => { const q = rot([A.button.z, A.button.y], W, -w); const a = levelThrough(q, J.pivot, J.toe[1]); return max(0, a); };
/** Smallest turn of the lever against the wippen that the drop screw allows (0: it lies on its own stop). */
export const leverStop = (w) => { const q = rot([L.drop.z, L.drop.y], W, -w); return max(0, lineThrough(q, L.pivot, L.top[1], L.top[0])); };
const seg = (p, a, b) => { const d = sub(b, a), t = min(1, max(0, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2))); return hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t); };
/** Gap between the knuckle and the jack (negative inside). */
export const jackGap = (k, w, j) => { const P = [[J.w[0], J.top - 14], [J.w[0] + 0.5, J.top - 0.5], [J.w[0] + 1, J.top], [J.w[1], J.top - 0.3], [J.w[1], J.top - 14]].map((p) => jackPoint(p, w, j)); let g = 1e9; for (let i = 0; i < 4; i++) g = min(g, seg(k, P[i], P[i + 1])); const inside = k[0] > P[0][0] && k[0] < P[4][0] && k[1] < P[2][1] - 0.2; return inside ? -g - H.r : g - H.r; };
/** Lowest hammer turn at which the knuckle rests on the jack. */
export const onJack = (w, j) => { let lo = H.rest - 0.12, hi = 0.12; if (jackGap(knuckleAt(lo), w, j) >= 0) return -9; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (jackGap(knuckleAt(m), w, j) < 0) lo = m; else hi = m; } return hi; };
/** Lowest hammer turn at which the knuckle rests on the lever, and the lever turn at which it touches a given hammer. */
const leverGap = (h, w, l) => { const a = leverPoint(L.top[1], w, l), b = leverPoint(L.top[0], w, l), k = knuckleAt(h), d = sub(b, a); return (d[0] * (k[1] - a[1]) - d[1] * (k[0] - a[0])) / hypot(...d) - H.r; };
export const onLever = (w, l) => { let lo = H.rest - 0.15, hi = 0.15; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (leverGap(m, w, l) < 0) lo = m; else hi = m; } return hi; };
const leverUnder = (h, w) => { let lo = 0, hi = 0.35; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (leverGap(h, w, m) < 0) lo = m; else hi = m; } return hi; };
/** The hammer at rest: its knuckle lies on the lever, the jack stands just under it. */
export const REST = max(onJack(0, 0), onLever(0, 0));
/** The pad of the back check, drawn on the resting key: its face runs through the tail of the hammer at the catching angle when the key is down. */
const catchAt = rot(H.tail, H.pivot, A.check.at); export const checkFace = [A.check.up, -A.check.down].map((d) => rot([catchAt[0] - d * A.check.lean, catchAt[1] + d], K.pivot, -K.dip));
const checkGap = (h, key) => { const [a, b] = checkFace.map((p) => rot(p, K.pivot, key)), q = rot(H.tail, H.pivot, h), d = sub(b, a); return q[1] > a[1] || q[1] < b[1] ? 9 : ((q[0] - a[0]) * -d[1] + (q[1] - a[1]) * d[0]) / hypot(...d); };   // > 0: the tail is on the player's side of the pad
/** Turn of the damper lever, and lift of the damper: from the key's end or the pedal. */
export const damperAt = (key, pedal = 0) => { const D = A.damper, q = rot([D.touch, K.y[1]], K.pivot, key), up = max(0, q[1] - K.y[1] - D.gap) / (q[0] - D.pivot[0]); return max(up, pedal); };
export const damperLift = (turn) => (A.damper.wire - A.damper.pivot[0]) * turn;

/** Runs the mechanism. finger(t): dip of the key 0..1, seconds. Returns rows { t, key, wip, jack, lever, ham, damp } and the moments of the blows. */
export function run(finger, seconds, { dt = 5e-5, every = 0.001, start = null } = {}) {
  const FALL = 9810 / H.len * 0.96, LIFT = 48, BOUNCE = 0.42, rows = [], blows = [], events = []; let h = start?.ham ?? REST, v = 0, j = start?.jack ?? 0, l = 0, under = start?.under ?? true, held = false, next = 0, floor0 = h, k0 = null, wip = 0, touch = 0;
  for (let i = 0; i <= Math.round(seconds / dt); i++) {
    const t = i * dt, key = K.dip * finger(t); if (key !== k0) wip = wippenAt(key);
    const force = jackAt(wip), stop = leverStop(wip); k0 = key;
    if (under) { j = force; } else { let want = max(force, j - 30 * dt); while (want < j && jackGap(knuckleAt(h), wip, want) < 0) want += 2e-4; j = max(want, force); if (j <= force + 1e-6 && force < 0.004) { under = true; events.push({ t, what: 'back' }); } }
    // the hammer: free flight, then every contact in turn
    let a = -FALL; const soft = leverGap(h, wip, stop) < 0; if (soft && !held) a = LIFT - max(0, v) * 25; v += a * dt; let nh = h + v * dt;
    const seat = under ? onJack(wip, j) : -9; if (under && seat <= onLever(wip, stop) + 1e-5 && j > 0.03) { under = false; events.push({ t, what: 'off', ham: h }); }
    let low = max(H.rest, under ? seat : -9); if (!soft && !held) low = max(low, -9);
    if (nh < low) { v = max(v, min((low - floor0) / dt, 60)); nh = low; } floor0 = low;
    if (!under && !held) { const deep = onLever(wip, 0.3); if (nh < deep) { nh = deep; v = max(0, v); } }
    if (nh > 0 && v > 0) { if (t - touch > 0.002) { blows.push({ t, v: v * H.len / 1000 }); events.push({ t, what: 'hit' }); } touch = t; nh = 0; v *= -BOUNCE; }
    if (held) { if (checkGap(h, key) > 0.12) { held = false; events.push({ t, what: 'free' }); } } else if (v < 0 && checkGap(nh, key) <= 0 && key > K.dip * 0.5) { held = true; events.push({ t, what: 'held', ham: nh }); }
    if (held) { nh = h; v = 0; while (checkGap(nh, key) < -0.02 && nh < 0) nh += 1e-4; }
    if (!held && v > 0 && soft && leverGap(nh, wip, stop) >= 0 && !under && nh < -0.006) { nh = min(nh, onLever(wip, stop)); v = 0; }   // the spring brings the lever up to its screw and no further
    h = nh; l = leverGap(h, wip, stop) < 0 ? leverUnder(h, wip) : stop;
    if (t >= next - 1e-9) { rows.push({ t, key, wip, jack: j, lever: l, ham: h, damp: damperAt(key) }); next += every; }
  }
  return { rows, blows, events };
}
const ease = (x) => { x = min(1, max(0, x)); return x * x * (3 - 2 * x); };
/** A normal touch: down in 55 ms, held, and let go in 90 ms. */
export const DOWN = 0.048, UP = 0.09;
export const press = (t) => ease(t / DOWN * 0.98 + 0.02 * (t > 0));
/** The finger leaves the key. */
export const letGo = (t) => 1 - ease(t / UP);
/** The slow film: one full blow, the key half up, a second blow from there, and let go. */
export const FILM = { long: 0.62, finger: (t) => t < 0.02 ? 0 : t < 0.2 ? ease((t - 0.02) / DOWN) : t < 0.27 ? 1 - 0.52 * ease((t - 0.2) / 0.05) : t < 0.42 ? 0.48 + 0.52 * ease((t - 0.285) / 0.04) : 1 - ease((t - 0.42) / UP) };
