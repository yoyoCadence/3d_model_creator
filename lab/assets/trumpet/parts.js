// Meshes of the trumpet, in millimetres where they belong. Tubes run along the lines of size.js, so a length measured on a mesh is the length of the air.
import * as K from '../../kit/index.js';
import { D, Y, VX, PASS, PORTS, LEG, LOOP, KNUCKLE, TAIL, XE, BOW, loop, lead, bell, pipe, length, L0, ADD, need, range, lerp, clamp, smooth, TAU, RAD } from './size.js';
const { merge, xf, lathe, sweep, ball, box, cyl, torus, extrude, rrect, THREE } = K, { sin, cos, sqrt, asin, hypot, PI, abs, max, min } = Math;
const RT = D.bore + D.wall, RS = RT + 0.68;                                    // outside of a tube, and of the sleeve that slides over it

/** Tube along a polyline; r a number or r(s), s in mm from the start. */
export function tube(P, r, ring = 22, caps = false) { const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + hypot(...P[i].map((v, k) => v - P[i - 1][k]))); return sweep(P, { raw: true, ring, caps, r: typeof r === 'function' ? (t) => r(S[Math.round(t * (P.length - 1))]) : r }); }
/** Piece of a polyline between s0 and s1. */
export function cut(P, s0, s1) { const out = []; let s = 0; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = hypot(...b.map((v, k) => v - a[k])); if (l < 1e-9) continue; const at = (q) => a.map((v, k) => lerp(v, b[k], (q - s) / l)); if (s + l > s0 && s < s1) { if (!out.length) out.push(at(max(s, s0))); out.push(at(min(s + l, s1))); } s += l; } return out; }
const ringOn = (r, w, t, seg = 30) => lathe([[r, -w / 2], [r + t * 0.75, -w / 2], [r + t, -w / 4], [r + t, w / 4], [r + t * 0.75, w / 2], [r, w / 2]], { seg });
/** A turned piece whose axis is laid along x, y or z. */
const along = (g, d, p) => xf(g, { r: d === 'x' ? [0, 0, -90] : d === 'z' ? [90, 0, 0] : [0, 0, 0], p });

/** Cylinder wall with round holes in it: strips between upright lines, each strip left out where a hole is. holes: { a degrees, h, r } */
export function pierced(R, y0, y1, holes, { inside = false, seg = 64 } = {}) {
  const H = holes.map((h) => ({ ...h, a: h.a * RAD, w: asin(h.r / R) })), U = new Set(range(seg, (i) => i * TAU / seg)); for (const h of H) for (const i of range(15)) U.add(((h.a - h.w * cos(PI * i / 14)) % TAU + TAU) % TAU);
  const u = [...U].sort((a, b) => a - b).filter((x, i, A) => !i || x - A[i - 1] > 1e-6); u.push(u[0] + TAU); const pos = [], nor = [], uv = [], idx = [], off = (h, x) => { let d = x - h.a; d = ((d + PI) % TAU + TAU) % TAU - PI; return d; }, dy = (h, x) => sqrt(max(0, h.r ** 2 - (R * sin(off(h, x))) ** 2));
  for (let i = 1; i < u.length; i++) { const a = u[i - 1], b = u[i], m = (a + b) / 2, on = H.filter((h) => abs(off(h, m)) < h.w).sort((p, q) => p.h - q.h); let lo = [y0, y0]; const quad = (l, h) => { const n = pos.length / 3; for (const [x, y] of [[a, l[0]], [b, l[1]], [b, h[1]], [a, h[0]]]) { pos.push(R * cos(x), y, -R * sin(x)); const k = inside ? -1 : 1; nor.push(k * cos(x), 0, -k * sin(x)); uv.push(x / TAU * 4, y / 40); } idx.push(...(inside ? [n, n + 2, n + 1, n, n + 3, n + 2] : [n, n + 1, n + 2, n, n + 2, n + 3])); }; for (const h of on) { quad(lo, [h.h - dy(h, a), h.h - dy(h, b)]); lo = [h.h + dy(h, a), h.h + dy(h, b)]; } quad(lo, [y1, y1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** A passage through the piston: ends lie on the round wall, the middle is squeezed a little, as in a real one. */
export function passage(P, ring = 24) {
  const N = P.length, S = [0]; for (let i = 1; i < N; i++) S.push(S[i - 1] + hypot(...P[i].map((v, k) => v - P[i - 1][k]))); const L = S[N - 1], rows = [];
  for (let i = 0; i < N; i++) { const end = i === 0 || i === N - 1; if (!end && (S[i] < 4.4 || L - S[i] < 4.4)) continue; const a = P[max(0, i - 1)], b = P[min(N - 1, i + 1)]; let T = b.map((v, k) => v - a[k]); if (i === 0) T = [-P[0][0], 0, -P[0][2]]; if (i === N - 1) T = [P[i][0], 0, P[i][2]]; const l = hypot(...T); T = T.map((v) => v / l); let X = [-T[0] * T[1], 1 - T[1] * T[1], -T[2] * T[1]]; const lx = hypot(...X); X = X.map((v) => v / lx); const Z = [T[1] * X[2] - T[2] * X[1], T[2] * X[0] - T[0] * X[2], T[0] * X[1] - T[1] * X[0]], r = D.port - 0.5 * sin(PI * S[i] / L);
    rows.push(range(ring, (j) => { const q = j * TAU / ring, u = r * cos(q), w = r * sin(q), p = P[i].map((v, k) => v + X[k] * u + Z[k] * w); if (end) { const e = hypot(P[i][0], P[i][2]), n = [P[i][0] / e, P[i][2] / e], d = sqrt(D.piston ** 2 - w * w); return [n[0] * d + Z[0] * w, p[1], n[1] * d + Z[2] * w]; } const e = hypot(p[0], p[2]), f = min(1, (D.piston - 0.3) / e); return [p[0] * f, p[1], p[2] * f]; })); }
  return K.grid(rows, { closeV: true, flip: true });
}

export function piston() {
  const R = D.piston, [b0, b1] = D.body, holes = Object.values(PORTS).flat().map(([a, h]) => ({ a, h, r: D.port })), top = D.barrel;
  const wall = merge(pierced(R, b0, b1, holes), lathe([[0, b0], [R - 0.7, b0], [R, b0 + 0.01]], { seg: 48 }), lathe([[R, b1], [R - 0.8, b1 + 0.4], [3.4, b1 + 0.4]], { seg: 48 }));
  // the spring barrel above it: two staves left of a tube, so that the guide can stand still between them
  const stave = (s) => { const A = 58 * RAD, pts = [...range(13, (i) => { const a = lerp(-A, A, i / 12); return [R * cos(a), R * sin(a)]; }), ...range(13, (i) => { const a = lerp(A, -A, i / 12); return [(R - 1) * cos(a), (R - 1) * sin(a)]; })]; return xf(extrude(pts, top - b1 - 0.5, { center: false }), { r: [-90, 0, s > 0 ? 0 : 180], p: [0, b1 + 0.45, 0] }); };
  const lid = lathe([[0, top - 0.6], [R - 0.05, top - 0.6], [R - 0.05, top + 1.2], [R - 1.2, top + 2], [0, top + 2]], { seg: 48 }), marks = merge(...[0.18, 0.5, 0.82].map((q) => xf(torus(R - 0.12, 0.14, { seg: 48, ring: 6 }), { r: [90, 0, 0], p: [0, lerp(b0, b0 + 2.4, q), 0] })));
  const stem = lathe([[0, top + 2], [3.4, top + 2], [3.4, top + 5], [2.2, top + 6], [2.2, D.button], [0, D.button]], { seg: 24 }), felt = lathe([[2.3, top + 2.05], [6.4, top + 2.05], [6.6, top + 3.2], [6.4, top + 4.4], [2.3, top + 4.4]], { seg: 32 }), b = D.button;
  const button = lathe([[2.2, b - 1.4], [3.2, b - 1.2], [3.8, b + 0.4], [7.4, b + 1.4], [8.3, b + 2.2], [8.5, b + 3.4], [8.2, b + 4.4], [7.1, b + 4.7]], { seg: 40 }), pearl = lathe([[7.12, b + 4.62], [6.9, b + 4.9], [4, b + 5.3], [0, b + 5.45]], { seg: 40 }), pad = lathe([[2.3, b - 3.4], [5.6, b - 3.4], [5.7, b - 2.4], [5.6, b - 1.5], [2.3, b - 1.5]], { seg: 32 });
  return { wall, open: passage(PASS.open), down: merge(passage(PASS.low), passage(PASS.high)), stave: merge(stave(1), stave(-1)), lid, marks, stem, felt, button, pearl, pad };
}
/** The guide stands still in the casing; the spring stands on it and lifts the lid of the barrel. Drawn from 0 to 1 in height, stretched by the model. */
export const GUIDE = 62.6;
export const guide = () => merge(extrude2(rrect(16.6, 5.2, 1.2), 1.6), xf(cyl(4.2, 1.6, { seg: 28 }), { p: [0, 0.02, 0] })), spring = (n = 7) => sweep(range(n * 16 + 1, (i) => { const a = i / 16 * TAU, k = i / (n * 16), e = min(1, k * n, (1 - k) * n); return [4.6 * cos(a), k, 4.6 * sin(a)].map((v, j) => (j === 1 ? lerp(k < 0.5 ? 0.02 : 0.98, v, e) : v)); }), { raw: true, r: 0.42, ring: 6 });
const extrude2 = (o, h) => xf(extrude(o, h, { center: false, bevel: 0.2, bevelSeg: 1 }), { r: [-90, 90, 0] });

/** Casing: wall with the four ports, and the mouldings on it. */
export function casing() {
  const [ri, ro] = D.casing, y0 = D.seat, y1 = D.crown, holes = [[0, 0], [180, D.step], [90, D.legs[0]], [90, D.legs[1]]].map(([a, h]) => ({ a, h, r: D.bore }));
  const wall = merge(pierced(ro, y0, y1, holes), pierced(ri, y0, y1, holes, { inside: true }), lathe([[ri, y1], [ro, y1]], { seg: 64 }), lathe([[ro, y0], [ri, y0]], { seg: 64 }));
  const ringAt = (y, w, t) => xf(ringOn(ro - 0.05, w, t, 48), { p: [0, y, 0] }), trim = merge(ringAt(y1 - 9, 3, 0.9), ringAt(y1 - 13, 1.2, 0.5), ringAt(36, 2, 0.6), ringAt(y0 + 13, 2, 0.6), ringAt(y0 + 9, 1.2, 0.5));
  const knurl = (y, h) => { const n = 54; return merge(...range(n, (i) => { const a = i * TAU / n; return xf(box(0.5, h, 0.62), { r: [0, -a / RAD, 0], p: [(ro + 1.45) * cos(a), y + h / 2, (ro + 1.45) * sin(a)] }); })); };
  const topCap = merge(lathe([[ro - 0.1, y1 - 6], [ro + 1.4, y1 - 6], [ro + 1.4, y1 + 1], [ro + 0.6, y1 + 1.8], [8.2, y1 + 3], [6, y1 + 3.6], [4.4, y1 + 5.6], [2.7, y1 + 5.8], [2.7, y1 + 1.2], [8, y1 + 0.3]], { seg: 48 }), knurl(y1 - 5.2, 5.4));
  const lowCap = merge(lathe([[0, y0 - 7.4], [2.2, y0 - 7.4], [2.9, y0 - 5.6], [6, y0 - 4.8], [ro + 0.6, y0 - 3.2], [ro + 1.4, y0 - 2.2], [ro + 1.4, y0 + 4], [ro - 0.1, y0 + 4]], { seg: 48 }), lathe([[ri, y0 - 0.4], [0, y0 - 1]], { seg: 48 }), knurl(y0 - 1.6, 5));
  return { wall, trim, topCap, lowCap };
}
export const knuckles = () => merge(...KNUCKLE.map(([a, b]) => tube([[a[0] - 1, a[1], 0], [b[0] + 1, b[1], 0]], RT)));

// ---- slides. fixed: the legs that belong to the casing; moving: sleeves, bend and what is soldered on
export function slide(k) {
  const P = LOOP[k], L = length(P), s0 = (L - 2 * LEG[k] - PI * D.bend) / 2, from = D.casing[1] - D.piston - 0.7, legEnd = s0 + LEG[k], start = s0 + (k === 1 ? 1.5 : 9), dir = k === 1 ? 'z' : 'x', sg = k === 0 ? -1 : 1;
  const mid = (s) => { const q = cut(P, s, s + 0.01)[0]; return q; }, ends = [start, L - start], fer = (s, w = 3.2, t = 0.75) => along(ringOn(RS - 0.05, w, t), dir, mid(s));
  const fixed = merge(tube(cut(P, from, legEnd - 3), RT), tube(cut(P, L - legEnd + 3, L - from), RT)), stock = merge(...(k === 1 ? [s0 - 0.2, L - s0 + 0.2] : [s0 + 2, L - s0 - 2]).map((s) => along(ringOn(RT - 0.05, 2.4, 0.8), dir, mid(s)))), silver = null;
  const sleeve = merge(tube(cut(P, start, legEnd), RS), tube(cut(P, L - legEnd, L - start), RS)), crook = tube(cut(P, legEnd - 0.5, L - legEnd + 0.5), RT + 0.12, 24), rims = merge(...ends.map((s) => fer(s + (s < L / 2 ? 1.6 : -1.6))), ...[legEnd, L - legEnd].map((s) => fer(s, 3.6, 0.85)));
  const extra = [], a = mid(legEnd), b = mid(L - legEnd); void silver;
  if (k !== 1) { const x = lerp(mid(start)[0], a[0], k === 2 ? 0.55 : 0.6), post = cyl(1.7, b[1] - a[1] - 2 * RS + 0.6, { seg: 16 }); extra.push(xf(post, { p: [x, a[1] + RS - 0.3, a[2]] }), xf(ball(2.5, 14), { p: [x, (a[1] + b[1]) / 2, a[2]] })); }
  if (k === 2) { const x = lerp(mid(start)[0], a[0], 0.34), y = b[1] + RS + 9.4; extra.push(xf(torus(9.6, 1.35, { seg: 44, ring: 12 }), { r: [0, 90, 0], p: [x, y, a[2]] }), xf(cyl(3, 2, { r2: 1.6, seg: 18 }), { p: [x, b[1] + RS - 0.5, a[2]] })); }   // ring for the third finger
  if (k === 0) { const x = lerp(mid(start)[0], a[0], 0.45), y = b[1] + RS; extra.push(xf(sweep(range(21, (i) => { const q = PI * (0.02 + 0.96 * i / 20); return [x, y + 11 - 10.6 * sin(q), a[2] - 10.6 * cos(q)]; }), { raw: true, r: 1.35, ring: 10, squash: 1 }), {}), xf(ball(1.9, 12), { p: [x, y + 10.8, a[2] - 10.6] }), xf(ball(1.9, 12), { p: [x, y + 10.8, a[2] + 10.6] })); }   // saddle for the thumb
  if (k === 1) { const p = P[Math.floor(P.length / 2)]; extra.push(xf(lathe([[1.6, 0], [1.3, 1.6], [2.6, 3.4], [2.9, 5], [2, 6.4], [0, 6.8]], { seg: 20 }), { r: [90, 0, 0], p: [p[0], p[1], p[2] + RT - 0.3] })); }   // a small knob to pull it by
  void sg; return { fixed, stock, sleeve, crook, rims, extra: extra.length ? merge(...extra) : null };
}
/** Water key: a lever with a cork over a hole, on a saddle, with a spring. At p, opening down. */
function waterKey(p, d = 1) { return { brass: merge(xf(box(20 * 1, 1.4, 3.4, 0.6, 2), { p: [p[0] + d * 6, p[1] + 5.2, p[2]] }), xf(cyl(1.3, 7, { seg: 14 }), { r: [90, 0, 0], p: [p[0] + d * 5, p[1] + 4, p[2] - 3.5] }), xf(box(2, 5, 6, 0.4, 2), { p: [p[0] + d * 5, p[1] + 1.8, p[2]] }), xf(cyl(3.4, 2.6, { r2: 3, seg: 22 }), { p: [p[0] - d * 2.5, p[1] + 3.2, p[2]] }), xf(ball(2.6, 14), { p: [p[0] + d * 15.6, p[1] + 5.6, p[2]], s: [1.2, 0.5, 1] }), xf(cyl(2.6, 2.4, { seg: 20 }), { p: [p[0] - d * 2.5, p[1] - 0.8, p[2]] })), cork: xf(cyl(2.9, 1.5, { seg: 20 }), { p: [p[0] - d * 2.5, p[1] + 1.7, p[2]] }) }; }

// ---- the main tube
export function mouthpiece() {
  const x = D.rim, out = [[8.25, 0], [9.6, -0.7], [12.2, -0.2], [13.4, 1.1], [13.6, 2.7], [13, 4.6], [12.4, 7], [12.3, 10.5], [11.5, 15], [9.6, 20], [7.3, 25], [6, 29], [5.7, 31.5], [6.5, 33], [6.6, 34.4], [5.7, 36], [4.9, 40], [4.6, 47], [4.85, 60], [5.1, 72], [5.3, 87]], inn = [[8.25, 0], [7.9, 1.2], [7.7, 3], [7, 6.4], [5.4, 9.6], [3.2, 11.4], [1.95, 12.8], [1.83, 15.6], [2.2, 24], [3.2, 50], [4.25, 87]];
  return { body: along(merge(lathe(K.even(K.spline(out.map((p) => [...p, 0])).points(160), 70).map(([a, b]) => [a, b]), { seg: 64, crease: 60 }), lathe(K.even(K.spline(inn.map((p) => [...p, 0])).points(120), 44).map(([a, b]) => [a, b]).reverse(), { seg: 64, crease: 60 }), lathe([[5.3, 87], [4.25, 87]], { seg: 40 })), 'x', [x, D.top, D.leadZ]) };
}
export const MAINCUT = 50;                                                         // the tuning slide goes this far into the fixed tubes
export function leadpipe() {
  const P = lead(), x0 = D.rim + 63, sA = x0 - D.rim, sB = D.xf - D.rim, sleeveUp = tube([[D.xf - MAINCUT, D.top, D.leadZ], [D.xf - 4, D.top, D.leadZ]], RS), low = [[D.xf - 4, Y, 0], [D.xf - MAINCUT, Y, 0]], T = length(P);
  const body = merge(tube(cut(P, sA + 14, sB - MAINCUT + 2), (s) => pipe(x0 + 14 + s) + D.wall + 0.15), sleeveUp, tube(low, RS), tube(cut(P, T - (D.xf - MAINCUT - VX[2] - 8.5) - 2, T - 0.8), RT));
  const px = (x, w = 3.2, t = 0.8, r = RS) => along(ringOn(r - 0.05, w, t), 'x', [x, D.top, D.leadZ]), lo = (x, w = 3.2, t = 0.8, r = RS) => along(ringOn(r - 0.05, w, t), 'x', [x, Y, 0]);
  const receiver = along(lathe([[5.6, 0], [7.4, 0], [7.8, 1], [7.8, 5], [7.1, 6.4], [6.8, 24], [7.4, 25.4], [7.4, 28.6], [6.5, 30], [5.2, 34]], { seg: 40 }), 'x', [x0, D.top, D.leadZ]);
  const rims = merge(receiver, px(D.xf - 5.6, 3.6, 0.9), px(D.xf - MAINCUT + 1, 4, 0.9), lo(D.xf - 5.6, 3.6, 0.9), lo(D.xf - MAINCUT + 1, 4, 0.9), along(ringOn(RT - 0.05, 2.4, 0.9), 'x', [VX[2] + D.casing[1] + 2.4, Y, 0]));
  // finger hook: up from the pipe, over and down again
  const hx = 62, hook = merge(sweep([[hx - 13, D.top + 5, D.leadZ + 1], [hx - 11, D.top + 13, D.leadZ + 3], [hx - 3, D.top + 20, D.leadZ + 4], [hx + 7, D.top + 19.5, D.leadZ + 4], [hx + 12, D.top + 12.5, D.leadZ + 4]], { r: (t) => 1.9 - 0.3 * t, ring: 12, seg: 36 }), xf(ball(2.1, 14), { p: [hx + 12, D.top + 12.2, D.leadZ + 4] }), xf(box(12, 1.4, 6, 0.6, 2), { p: [hx - 13, D.top + 6.4, D.leadZ] }));
  return { body, rims: merge(rims, hook) };
}
export function tuning() {
  const P = lead(), sB = D.xf - D.rim, bow = PI * BOW.tuning, ins = MAINCUT - 4, legs = merge(tube(cut(P, sB - ins, sB + 0.5), RT), tube(cut(P, sB + bow - 0.5, sB + bow + ins), RT)), crook = tube(cut(P, sB, sB + bow), RT + 0.35, 26), at = (s) => cut(P, s, s + 0.01)[0];
  const rims = merge(along(ringOn(RT, 4, 1.2), 'x', at(sB + 1.6)), along(ringOn(RT, 4, 1.2), 'x', at(sB + bow - 1.6))), a = at(sB + bow * 0.2), b = at(sB + bow * 0.8), brace = merge(sweep([[a, b, 0], [a, b, 1]].map(([p, q, e]) => { const l = hypot(...q.map((v, k) => v - p[k])), f = (RT + 0.3) / l; return p.map((v, k) => lerp(v, q[k], e ? 1 - f : f)); }), { raw: true, r: 1.7, ring: 14 }), xf(ball(2.7, 16), { p: a.map((v, k) => (v + b[k]) / 2) }), ...[a, b].map((p, i) => { const d = b.map((v, k) => (v - a[k]) * (i ? -1 : 1)), l = hypot(...d); return lathe([[0, RT + 0.2], [3.4, RT + 0.1], [3.2, RT + 1.8], [1.7, RT + 3.6]], { seg: 20 }).applyMatrix4(K.mat4({ y: d.map((v) => v / l), p })); }));
  const w = at(sB + bow * 0.93), key = waterKey([w[0] + 1, w[1] - 6, w[2]], 1), down = (g) => g.applyMatrix4(new THREE.Matrix4().makeTranslation(w[0], w[1] - 6, w[2]).multiply(new THREE.Matrix4().makeRotationX(PI)).multiply(new THREE.Matrix4().makeTranslation(-w[0], -(w[1] - 6), -w[2])));
  return { legs, crook, rims: merge(rims, brace, down(key.brass)), cork: down(key.cork) };
}
export const FLARE = 96;
export function horn() {
  const T = length(TAIL), P = cut(TAIL, 0.8, T - FLARE + 0.5), body = tube(P, (s) => bell(T - s - 0.8) + D.wall, 30), prof = range(44, (i) => FLARE * (1 - (i / 43)) ** 1.6);
  const flare = along(merge(lathe(prof.map((s) => [bell(s) + D.wall, FLARE - s]), { seg: 84 }), lathe(prof.slice().reverse().map((s) => [bell(s), FLARE - s - 0.3]), { seg: 84 })), 'x', [XE - FLARE, D.top, D.bellZ]), wire = xf(torus(D.bellR + 0.2, 1.05, { seg: 96, ring: 12 }), { r: [0, 90, 0], p: [XE - 0.5, D.top, D.bellZ] });
  const at = (s) => cut(TAIL, s, s + 0.01)[0], bow0 = -VX[0] * 0 + (VX[0] - D.piston - D.xb), rims = merge(along(ringOn(RT - 0.05, 2.4, 0.9), 'x', [VX[0] - D.casing[1] - 2.4, Y + D.step, 0]), along(ringOn(RT + 0.05, 5, 0.9), 'x', at(bow0 - 6)), along(ringOn(bell(T - bow0 - PI * BOW.bell - 6) + D.wall, 5, 0.9), 'x', at(bow0 + PI * BOW.bell + 6)));
  return { body, flare, wire, rims };
}
export const plate = () => { const g = xf(box(118, 22, 1.2, 0.5, 2), { p: [-95, 40, DESK.z1 - 3.4] }), t = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) t.setXY(i, 0.5 - (p.getX(i) + 95) / 118, (p.getY(i) - 29) / 22); return g; };   // on the back of the desk
/** Engraving on the bell: a stem with curled leaves, drawn flat (a along the bell, b round it, mm) and laid on the flare. */
export function engraving() {
  const curves = [], spiral = (a, b, r, q0, turns, dir) => range(34, (i) => { const t = i / 33, q = q0 + dir * t * turns * TAU, k = r * (1 - 0.86 * t); return [a + k * cos(q), b + k * sin(q)]; }), stem = (a) => 5.2 * sin(a / 24);
  curves.push(range(60, (i) => { const a = i * 1.55; return [a, stem(a)]; })); for (const i of range(7)) { const a = 5 + i * 12.4, up = i % 2 ? -1 : 1, b = stem(a) + up * 5.4; curves.push(spiral(a + 1.5, b, 4.6 - 0.25 * i, up > 0 ? -PI / 2 : PI / 2, 1.5, up)); for (const k of [0, 1, 2]) curves.push(range(10, (j) => { const t = j / 9, w = up * (6 + 1.7 * k) * sin(PI * t * 0.5); return [a + 5 + k * 2.2 + 4 * t, stem(a + 5) - w * 0.62 - up * k * 0.8 * t]; })); }
  curves.push(range(26, (i) => [-3 + 1.9 * cos(i * TAU / 25), stem(0) + 1.9 * sin(i * TAU / 25)]));
  const lay = (th, s0, k) => curves.map((c) => sweep(c.map(([a, b]) => { const s = s0 + a * k, r = bell(s) + D.wall + 0.05, q = th + b * k / r; return [XE - s, D.top + r * sin(q), D.bellZ + r * cos(q)]; }), { raw: true, r: 0.24, ring: 5 })); return merge(...lay(PI * 0.93, 30, 1), ...lay(PI * 0.33, 34, 0.8));
}
/** Braces between leadpipe and bell, and between the two bows. */
export function braces() {
  const y = D.top, T = length(TAIL), post = (x) => { const r = bell(XE - x) + D.wall, a = D.bellZ + r - 0.4, b = D.leadZ - pipe(x) - 0.3; return merge(xf(cyl(1.8, b - a, { seg: 16 }), { r: [90, 0, 0], p: [x, y, a] }), xf(ball(2.8, 16), { p: [x, y, (a + b) / 2] }), xf(lathe([[4.4, 0], [4.2, 1], [2.4, 2.2], [1.8, 4]], { seg: 22 }), { r: [90, 0, 0], p: [x, y, a - 0.2] }), xf(lathe([[4.4, 0], [4.2, 1], [2.4, 2.2], [1.8, 4]], { seg: 22 }), { r: [-90, 0, 0], p: [x, y, b + 0.2] })); };
  void T; const x = -126, a = Y + D.step + RT - 0.4, r = bell(XE - x) + D.wall, q = [[x, a, -0.4], [x, y - r + 0.6, D.bellZ + 0.6]], up = sweep(q, { raw: true, r: 1.8, ring: 14 });
  return merge(post(-88), post(94), up, xf(ball(2.8, 16), { p: q[0].map((v, k) => (v + q[1][k]) / 2) }));
}

// ---- what it stands on
export const DESK = { z0: 130, y0: 22, z1: 64, y1: 62, x0: -240, x1: 240 };
const slope = Math.atan2(DESK.y1 - DESK.y0, DESK.z0 - DESK.z1); export const DESKL = hypot(DESK.y1 - DESK.y0, DESK.z0 - DESK.z1), TILT = slope;
/** A point on the desk: u along x, v up the slope, h above it. */
export const onDesk = (u, v, h = 0) => [u, DESK.y0 + v * sin(slope) + h * cos(slope), DESK.z0 - v * cos(slope) + h * sin(slope)];
export function base() {
  const [x0, x1] = D.base.x, [z0, z1] = D.base.z, h = D.base.h, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, board = xf(K.mould(rrect(x1 - x0, z1 - z0, 9, 6), [[0, 0], [0, 7], [-1.4, 8], [-1.4, 9.4], [-2.4, 11], [-3.4, 14], [-6.4, 17], [-9, h]], {}), { p: [cx, 0, cz] });
  const w = DESK, body = xf(extrude([[-w.z0 - 3, h - 0.5], [-w.z1 + 3, h - 0.5], [-w.z1 + 3, w.y1 + 1.4], [-w.z1 + 0.2, w.y1 + 1.4], [-w.z1 + 0.2, w.y1 - 0.6], [-w.z0, w.y0 - 0.6], [-w.z0 - 3, w.y0 - 2]], w.x1 - w.x0 + 8, { bevel: 0.8, bevelSeg: 2 }), { r: [0, 90, 0], p: [0, 0, 0] });
  const lip = xf(box(w.x1 - w.x0 + 8, 3, 4, 1, 3), { p: [0, w.y0 - 0.4, w.z0 + 1.6] });
  return { board, desk: merge(body, lip), foot: merge(...[-1, 1].flatMap((a) => [-1, 1].map((b) => xf(cyl(9, 2.6, { seg: 24 }), { p: [cx + a * (x1 - x0 - 40) / 2, -2.4, cz + b * (z1 - z0 - 40) / 2] })))) };
}
export function posts() {
  const one = (x, y, r) => { const b = D.base.h, top = y - r; const fork = range(25, (i) => { const a = PI * (1 + 0.06) - PI * 1.12 * 0 + (i / 24) * PI * 0.88; return [x, y + (r + 2.6) * sin(a + 0.0), (r + 2.6) * cos(a)]; }); return { brass: merge(xf(lathe([[0, b - 0.2], [13, b - 0.2], [13, b + 1.6], [11.5, b + 2.8], [6, b + 4], [4, b + 7], [3.4, b + 12], [3.4, top - 12], [4.6, top - 9], [4.6, top - 6.5], [3.4, top - 5], [3.2, top - 3]], { seg: 32 }), { p: [x, 0, 0] }), sweep(fork, { raw: true, ring: 14, r: 1, up: [1, 0, 0], shape: () => rrect(9, 3.4, 1, 3) })), felt: sweep(fork.map(([a, p, q]) => { const e = (r + 0.62) / (r + 2.6); return [a, y + (p - y) * e, q * e]; }), { raw: true, ring: 8, up: [1, 0, 0], shape: () => rrect(9.6, 1, 0.3, 2) }) }; };
  const A = one(142, Y, RS), B = one(-158, Y + D.step, RT); return { brass: merge(A.brass, B.brass), felt: merge(A.felt, B.felt) };
}
// ---- things on the desk
export const RULER = { x: -222, v: 5, h: 9 }, STAFF = { x: -150, v0: 0, base: 32.6, step: 2.5 }, DIAL = { x: 180, v: 28, r: 35 };
export const staffV = (step) => STAFF.base + step * STAFF.step;
export const barLen = (mm) => mm / D.scale, bar = () => xf(box(1, 1.6, RULER.h, 0, 1), { p: [0.5, 0, 0] }), head = () => xf(ball(1, 22), { s: [3.4, 1.1, 2.35], r: [0, 22, 0] }), sharp = () => merge(...[-1, 1].map((k) => xf(box(0.55, 0.7, 9), { p: [k * 1.15, 0, -k * 0.4] })), ...[-1, 1].map((k) => xf(box(5, 0.7, 1.1), { r: [0, 14, 0], p: [0, 0, k * 1.7] })));
export const needle = () => merge(xf(extrude([[-1.1, 0], [-0.35, DIAL.r - 6], [0.35, DIAL.r - 6], [1.1, 0]], 0.8), { r: [-90, 0, 0] }), xf(cyl(3, 1.8, { seg: 24 }), { p: [0, -0.6, 0] })), pip = () => cyl(3, 1, { seg: 26, bevel: 0.3 });
export const wave = () => xf(torus(1, 0.012, { seg: 72, ring: 8 }), { r: [0, 90, 0] }), bead = () => ball(3.1, 14);
export { L0, ADD, need, clamp, smooth, box, loop, RT, RS };
