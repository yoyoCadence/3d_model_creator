// The glass of the lens, worked out. No three.js here. Centimetres; the flame is the origin, x along the axis of a panel (outwards), y away from the axis.
// Every prism is a ring about the axis, so one flat section holds the whole of it. Near the axis light is bent (refraction at two faces),
// further out it is turned round inside the glass (total reflection). The faces follow from Snell's law; trace() then sends rays through the finished shapes.
const { sin, cos, tan, asin, atan, atan2, sqrt, hypot, PI, min, max } = Math;
export const RAD = PI / 180;
export const O = {
  n: 1.52, focus: 25,                       // crown glass; distance from the flame to the flat back of the lens
  bull: 5.2, rings: [8, 10.6, 13, 15.2, 17.3, 19.3, 21.2], joint: 0.12, edge: 1.1,   // radius of the bull's eye, outer radii of the bending rings, half a joint of putty, thinnest glass
  turn: { from: 42.6, side: 3.1, gap: 0.28, up: 76.5, down: 61 },                    // turning prisms: first angle, length of the two equal faces, clearance, last angle above and below
  bar: [0.12, 0.86],                         // brass bar between the bending and the turning rings: it lies in the shade between the two
  panels: 6,
};
const R = O.rings, N = O.n;
const inGlass = (t) => asin(sin(t) / N), lerp = (a, b, t) => a + (b - a) * t;
/** Angle at which the light that reaches the point (x, y) inside the glass left the flame. */
const source = (x, y) => { let a = 0, b = atan2(y, O.focus) + 0.01; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (O.focus * tan(m) + (x - O.focus) * tan(inGlass(m)) < y) a = m; else b = m; } return (a + b) / 2; };
/** Lean of the outer face there, so that the light goes on parallel to the axis: n sin(b - t') = sin b. */
const lean = (x, y) => { const t = source(x, y), q = inGlass(t); return sin(t) / (N * cos(q) - 1); };
/** Bending ring between the heights a and b of the flat back (x = focus): { kind, pts }, anticlockwise. Its two sides run along the light, so they cost none; the outer face is a curve of FACE pieces. */
const FACE = 7, side = (y) => tan(inGlass(atan(y / O.focus)));
function bender(a, b, first) {
  const y0 = a + (first ? 0 : O.joint / 2), y1 = b - O.joint / 2, k0 = first ? 0 : side(y0); let x = O.focus + O.edge, y = y1 + O.edge * side(y1); const way = [[x, y]], STEP = 400, h = (y - y0) / STEP;
  while (y > y0 + (x - O.focus) * k0) { const m = lean(x, y); x += lean(x + m * h / 2, y - h / 2) * h; y -= h; way.push([x, y]); }
  return { kind: 'bend', pts: [[O.focus, y0], [O.focus, y1], ...Array.from({ length: FACE + 1 }, (_, i) => way[Math.round(i / FACE * (way.length - 1))])] };
}
/** Turning prism with its corner A at angle t. Classic shape: the light that enters at A runs along the exit face to C, the light that is mirrored at B runs along the entry face to A.
 *  With c the corner angle at A that means n cos c = sin((t - c) / 2). The mirror is a curve of FACE - 2 pieces. */
function turner(A, L) {
  const t = atan2(A[1], A[0]); let a = 90 * RAD, b = 150 * RAD; for (let i = 0; i < 50; i++) { const c = (a + b) / 2; if (N * cos(c) > sin((t - c) / 2)) a = c; else b = c; }
  const k = (PI + a - t) / 2, e = t + k, B = [A[0] + L * cos(e), A[1] + L * sin(e)], out = e - PI, nu = e - PI / 2, ray = (s) => { const p = [lerp(A[0], B[0], s), lerp(A[1], B[1], s)]; return { p, a: nu + asin(sin(atan2(p[1], p[0]) - nu) / N) }; };
  let M = B; const way = [B], STEP = 200; for (let i = STEP - 1; i >= 0; i--) { const m = (ray((i + 0.5) / STEP).a + out) / 2, r = ray(i / STEP), d = [cos(r.a), sin(r.a)], g = [cos(m), sin(m)], w = [r.p[0] - M[0], r.p[1] - M[1]], u = (w[0] * d[1] - w[1] * d[0]) / (g[0] * d[1] - g[1] * d[0]); M = [M[0] + g[0] * u, M[1] + g[1] * u]; way.push(M); }
  const Q = FACE - 2; return { kind: 'turn', t, pts: [A, ...Array.from({ length: Q + 1 }, (_, i) => way[Math.round((Q - i) / Q * STEP)])] };   // A, C … B
}
const low = (p) => p.pts[0], tip = (p) => p.pts[1], heel = (p) => p.pts.at(-1);
function stack(last) {
  const out = [], T = O.turn; let ang = T.from * RAD, y = 0; for (const p of bends) for (const q of p.pts) y = max(y, q[1]); y += O.bar[1] + 0.12;
  for (let i = 0; i < 20; i++) { const p = turner([y / tan(ang), y], T.side), B = heel(p); if (atan2(B[1], B[0]) > last * RAD) break; out.push(p); y = tip(p)[1] + T.gap; ang = atan2(B[1], B[0]) + 0.004; }
  return out;
}
const bends = [bender(0, O.bull, true), ...R.map((b, i) => bender(i ? R[i - 1] : O.bull, b))];
/** Height of the bar above the axis: from, to. */
export const BAR = O.bar.map((v) => v + max(...bends.flatMap((p) => p.pts.map((q) => q[1]))));
/** One half of a panel: from the axis upwards (up) or downwards (mirrored by the user). */
export const UP = [...bends, ...stack(O.turn.up)], DOWN = [...bends, ...stack(O.turn.down)];
export const HALF = PI / O.panels;           // a panel reaches this far to either side
export const TOP = max(...UP.flatMap((p) => p.pts.map((q) => q[1]))), BOTTOM = max(...DOWN.flatMap((p) => p.pts.map((q) => q[1])));
/** Inner and outer outline of the glass over the height, for frames and drawings. */
export const outline = (set) => { const t = set.filter((p) => p.kind === 'turn'), out = [[O.focus + 4, 0], [O.focus + 4.1, 12], [O.focus + 4, R.at(-1) - 1], [O.focus + 2.6, BAR[1]], ...t.map(tip)], inn = [[O.focus, 0], [O.focus, R.at(-1)], [O.focus - 0.6, BAR[1]], ...t.map(heel)]; return { out, inn }; };

// ---- rays
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
/** First edge of a section that a ray from p along d meets, further than eps. */
function hit(pts, p, d, eps = 1e-6) { let best = null; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], e = [b[0] - a[0], b[1] - a[1]], k = cross(d, e); if (Math.abs(k) < 1e-12) continue; const w = [a[0] - p[0], a[1] - p[1]], t = cross(w, e) / k, u = cross(w, d) / k; if (t > eps && u >= 0 && u <= 1 && (!best || t < best.t)) best = { t, i, e }; } return best; }
/** Snell's law in the plane; null when the light is reflected totally. */
function bend(d, e, ratio) { const l = hypot(...e); let nn = [e[1] / l, -e[0] / l], c = d[0] * nn[0] + d[1] * nn[1]; if (c < 0) { nn = [-nn[0], -nn[1]]; c = -c; } const s2 = ratio * ratio * (1 - c * c); if (s2 > 1) return null; const k = sqrt(1 - s2) - ratio * c; return [d[0] * ratio + nn[0] * k, d[1] * ratio + nn[1] * k]; }
const mirror = (d, e) => { const l = hypot(...e), n = [e[1] / l, -e[0] / l], c = d[0] * n[0] + d[1] * n[1]; return [d[0] - 2 * c * n[0], d[1] - 2 * c * n[1]]; };
/** A ray that leaves the point from at angle a. Returns its corners, its last direction and the prism it went through (or null when it slips through a joint). */
export function trace(a, set = UP, from = [0, 0]) {
  let p = from, d = [cos(a), sin(a)], inside = null, used = null; const path = [p], kinds = [];
  for (let step = 0; step < 12; step++) {
    let best = null; for (const s of inside ? [inside] : set) { const h = hit(s.pts, p, d); if (h && (!best || h.t < best.t)) best = { ...h, s }; } if (!best) break;
    p = [p[0] + d[0] * best.t, p[1] + d[1] * best.t]; path.push(p); used ??= best.s;
    const q = bend(d, best.e, inside ? N : 1 / N); if (q) { d = q; inside = inside ? null : best.s; kinds.push('through'); } else { d = mirror(d, best.e); kinds.push('mirror'); } }
  return { path, dir: d, angle: atan2(d[1], d[0]), prism: used, kinds };
}
