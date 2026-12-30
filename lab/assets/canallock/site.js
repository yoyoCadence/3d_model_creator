// The land with the lock in it: brick walls, coping stones, earth cut open at the ends and in front, the tunnel round the upper gate, the cottage and the green things.
import * as K from '../../kit/index.js';
import { D, GATES, TUNNEL, DRAIN, edge, landAt, bedAt, lerp, clamp, smooth, range, RAD, TAU } from './size.js';
const { THREE, merge, xf, box, cyl, grid, flat, extrude, sweep, lathe, tint, soften } = K, { sin, cos, min, max, abs, hypot, PI, floor, round, atan2 } = Math;

const E = { 1: edge(1), [-1]: edge(-1) }, [CX, PX, LX] = [D.cut.x[0], D.cut.x[1], D.cut.x[2]], CZ = D.cut.z, OUT = { 1: D.front, [-1]: D.back };
/** Part of the edge of the canal between x0 and x1, no step longer than d. */
export function clip(side, x0, x1, d = 0.7) {
  const P = E[side], out = []; for (let i = 0; i < P.length - 1; i++) { const [a, za] = P[i], [b, zb] = P[i + 1]; if (b < x0 || a > x1) continue; if (a === b) { if (a >= x0 && a <= x1) { out.push([a, za], [b, zb]); } continue; } const u0 = clamp((x0 - a) / (b - a)), u1 = clamp((x1 - a) / (b - a)), n = max(1, Math.ceil((u1 - u0) * (b - a) / d)); for (let k = 0; k <= n; k++) { const u = lerp(u0, u1, k / n); out.push([lerp(a, b, u), lerp(za, zb, u)]); } }
  return out.filter((p, i) => !i || hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 1e-6);
}
const planar = (g) => { const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv; for (let i = 0; i < p.count; i++) if (abs(n.getY(i)) > 0.5) t.setXY(i, p.getX(i), p.getZ(i)); else t.setXY(i, p.getX(i) + p.getZ(i), p.getY(i)); return g; };
const face = (rows, dir) => { const g = grid(rows), n = g.attributes.normal, p = [0, 0, 0]; for (let i = 0; i < n.count; i++) { p[0] += n.getX(i); p[1] += n.getY(i); p[2] += n.getZ(i); } return p[0] * dir[0] + p[1] * dir[1] + p[2] * dir[2] < 0 ? grid(rows, { flip: true }) : g; };
/** A strip of ground between two lines beside the canal. b: distance from the edge, or a fixed z. */
function band(side, x0, x1, a, b, dy = 0, fixed = false) { const P = clip(side, x0, x1), lim = (z) => side * min(abs(OUT[side]), abs(z)), far = (z) => (fixed ? b : lim(side * max(D.half, abs(z) > D.half + 0.05 && abs(z) < D.hinge + 0.3 ? D.half : abs(z)) + side * b)); return planar(face([P.map(([x, z]) => [x, landAt(x) + dy, z + side * a]), P.map(([x, z]) => [x, landAt(x) + dy, (fixed && side * far(z) < side * (z + side * a) ? z + side * a : far(z))])], [0, 1, 0])); }
const COPE = 0.42, PATH = 2.1;
/** Grass from the outer line of the path to the edge of the block. */
function lawnBand(side, x0, x1, to) { const P = clip(side, x0, x1), z0 = (z) => side * min(abs(to), (abs(z) > D.half + 0.05 && abs(z) < D.hinge + 0.3 ? D.half : abs(z)) + PATH); return planar(face([P.map(([x, z]) => [x, landAt(x), z0(z)]), P.map(([x]) => [x, landAt(x), to])], [0, 1, 0])); }
export const ground = (side, x0, x1, to = OUT[side]) => ({ path: band(side, x0, x1, COPE - 0.02, PATH), grass: lawnBand(side, x0, x1, to) });
/** Coping stones along the edge: each follows the edge and the slope, with the top corners taken off. */
export function coping(side, x0, x1) {
  const P = clip(side, x0, x1, 0.86), nor = (a, b) => { const l = hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l * side, (b[0] - a[0]) / l * side]; }, out = []; let k = 0;
  for (let i = 0; i < P.length - 1; i++) { const jump = (j) => j < 0 || j > P.length - 2 || P[j + 1][0] - P[j][0] < 0.02 || abs(P[j + 1][1] - P[j][1]) > 1.6 * (P[j + 1][0] - P[j][0]); let a = P[i], b = P[i + 1]; if (jump(i)) continue; const n = nor(a, b), m = (j) => { if (jump(j)) return n; const q = nor(P[j], P[j + 1]), s = [n[0] + q[0], n[1] + q[1]], l = hypot(...s), c = (s[0] * n[0] + s[1] * n[1]) / l; return [s[0] / l / c, s[1] / l / c]; }, na = m(i - 1), nb = m(i + 1), L = hypot(b[0] - a[0], b[1] - a[1]), g = 0.009 / L; const at = (u, d) => { const v = lerp(g, 1 - g, u); return [lerp(a[0], b[0], v) + lerp(na[0], nb[0], v) * d, lerp(a[1], b[1], v) + lerp(na[1], nb[1], v) * d]; }, e = 0.014, r = e / L, ring = (dy, q) => [[r * q, e * q], [1 - r * q, e * q], [1 - r * q, COPE - e * q], [r * q, COPE - e * q]].map(([u, d]) => { const [x, z] = at(u, d); return [x, landAt(clamp(x, D.ends[0], D.ends[1])) + dy, z]; }); const c = 0.86 + 0.14 * (((k++) * 7919 % 13) / 13); out.push(tint(planar(K.soften(K.loft([ring(-0.11, 0), ring(0.016, 0), ring(0.03, 1)], { linear: true }), 20)), () => new THREE.Color(c, c * 0.985, c * 0.95))); } return merge(...out);
}
const WET = ['#5d6a4c', '#8b8a72', '#ffffff'].map((c) => new THREE.Color(c));
/** The wall down from the edge: green below the high water, a pale line where it usually stands. */
export function wall(side, x0, x1) {
  const P = clip(side, x0, x1, 1.4), parts = []; for (const [a, b, bed] of [[x0, D.top, 3.1], [D.top, x1, D.bed]]) { const Q = P.filter(([x]) => x >= a - 1e-6 && x <= b + 1e-6); if (Q.length < 2) continue; if (a > x0 && Q[0][0] > a + 1e-6) Q.unshift([a, side * (D.half + (side < 0 ? D.recess : 0.1))]); if (b < x1 && Q[Q.length - 1][0] < b - 1e-6) Q.push([b, side * (D.half + (side < 0 ? D.recess : 0.1))]); let s = 0; const S = Q.map((p, i) => (s += i ? hypot(p[0] - Q[i - 1][0], p[1] - Q[i - 1][1]) : 0)), n = 12; const rows = range(n + 1, (j) => Q.map(([x, z]) => [x, lerp(bed, landAt(x) - 0.1, j / n), z])); const g = face(rows, [0, 0, -side]), t = g.attributes.uv, W = Q.length; for (let j = 0; j <= n; j++) for (let i = 0; i < W; i++) t.setXY(j * W + i, S[i], rows[j][i][1]); parts.push(g); }
  return tint(soften(merge(...parts), 30), ([x, y]) => { const top = x < D.bottom ? D.high : D.low, u = smooth(top + 0.12, top - 0.06, y); return WET[2].clone().lerp(WET[1], u * 0.8).lerp(WET[0], u * smooth(top - 0.2, top - 1.6, y) * 0.75); });
}
/** Upright sheets of earth, darker at the top. */
const soil = (g) => tint(K.boxUV(g, 1), ([x, y]) => { const d = landAt(x) - y; return new THREE.Color('#ffffff').lerp(new THREE.Color('#6d5a45'), smooth(0.45, 0.12, d)).lerp(new THREE.Color('#c9c2b4'), smooth(2.2, 4.2, d) * 0.7); });
const LEVELS = [0, 0.1, 0.22, 0.4, 0.8, 1.6, 2.6, 3.6, 4.4, 5.1];
const curtainX = (x0, x1, z, dir, low = 0) => { const n = max(1, Math.ceil((x1 - x0) / 0.6)), xs = range(n + 1, (i) => lerp(x0, x1, i / n)); return face(LEVELS.map((d) => xs.map((x) => [x, max(low, landAt(x) - d), z])), [0, 0, dir]); };
const curtainZ = (x, z0, z1, dir, low = 0) => face(LEVELS.map((d) => [z0, z1].map((z) => [x, max(low, landAt(x) - d), z])), [dir, 0, 0]);
const LINING = 0.55;
/** Everything that is always there. */
export function land() {
  const ends = [-1, 1].map((e) => { const x = D.ends[(e + 1) / 2], h = landAt(x), bed = bedAt(x); return merge(...[1, -1].map((s) => curtainZ(x, s * (D.pound + LINING), OUT[s], e)), face([[[x, 0, -D.pound - LINING], [x, 0, D.pound + LINING]], [[x, bed - 0.35, -D.pound - LINING], [x, bed - 0.35, D.pound + LINING]]], [e, 0, 0])); });
  const lining = [-1, 1].map((e) => { const x = D.ends[(e + 1) / 2], h = landAt(x), bed = bedAt(x), a = D.pound, b = a + LINING, y = bed - 0.35; return xf(flat([[-b, y], [b, y], [b, h - 0.1], [a, h - 0.1], [a, bed], [-a, bed], [-a, h - 0.1], [-b, h - 0.1]]), { r: [0, 90, 0], p: [x, 0, 0] }); });
  lining.forEach((g, i) => { if (!i) flipAll(g); });
  const front = merge(curtainX(D.ends[0], CX, D.front, 1), curtainX(LX, D.ends[1], D.front, 1), curtainX(D.ends[0], D.ends[1], D.back, -1), face([[[CX, 0, D.front], [LX, 0, D.front]], [[CX, D.pad, D.front], [LX, D.pad, D.front]]], [0, 0, 1]));
  // what shows when the near side is off
  const zc = clip(1, CX, CX + 0.01)[0][1], cuts = merge(curtainZ(CX, CZ, D.front, 1, D.pad), curtainZ(LX, D.half + LINING, D.front, -1, D.pad)), shelf = K.boxUV(xf(flat([[CX, -D.front], [LX, -D.front], [LX, -D.half], [PX, -D.half], [PX, -CZ], [CX, -CZ]]), { r: [-90, 0, 0], p: [0, D.pad, 0] }), 1); void zc;
  const f = (rows, d) => K.boxUV(face(rows, d), 1), q = (x, z0, z1, y0, y1, d) => f([[[x, y0, z0], [x, y0, z1]], [[x, y1, z0], [x, y1, z1]]], [d, 0, 0]);
  const brick = merge(q(PX, D.half, CZ, D.pad, D.coping - 0.1, 1), q(LX, D.half, D.half + LINING, D.pad, D.coping - 0.1, -1), f([[[PX, D.pad, D.half], [LX, D.pad, D.half]], [[PX, D.bed, D.half], [LX, D.bed, D.half]]], [0, 0, 1]), pierFace());
  return { earth: merge(soil(merge(...ends, front, cuts)), tint(shelf, () => '#8c7a64')), lining: merge(...lining.map((g) => K.boxUV(g, 1)), brick) };
}
/** Solid earth inside the skins, seen only where a section cuts it. */
export function core() { const b = (x0, x1, y0, y1, z0, z1) => xf(box(x1 - x0, y1 - y0, z1 - z0), { p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] }), e = 0.03, [L, R] = D.ends, w = D.pound + LINING + e; return K.boxUV(merge(b(L + e, CX - e, e, 2.7, -w + 0.1, w - 0.1), b(CX - e + 0.01, D.top - 0.2, e, 2.7, -w + 0.1, 1.62), b(D.top - 0.17, R - e, e, D.pad - 0.04, -w + 0.1, w - 0.1), b(-9, 9.6, e, D.coping - 0.05, D.back + e, -w), b(12.4, R - e, e, 0.7, w, D.front - e)), 1); }
function flipAll(g) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]; const n = g.attributes.normal; for (let k = 0; k < n.count; k++) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k)); }

// ---------------------------------------------------------------- the tunnel, cut in half by the front of the pier
const LINE = K.spline(TUNNEL.map(([x, y]) => [x, y, 0])).points(44).map((p) => [p.x ?? p[0], p.y ?? p[1]]), R = D.culvert.r, SX = D.culvert.x, SW = 0.055;
const off = (r) => LINE.map((p, i) => { const a = LINE[max(0, i - 1)], b = LINE[min(LINE.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - (b[1] - a[1]) / l * r, p[1] + (b[0] - a[0]) / l * r]; });
export const tunnelLine = LINE;
const capEnd = (i, s) => { const p = LINE[i], q = LINE[i ? i - 1 : 1], a = atan2(p[1] - q[1], p[0] - q[0]); return range(9, (k) => [p[0] + cos(a + s * (PI / 2 - PI * (k + 1) / 10)) * R, p[1] + sin(a + s * (PI / 2 - PI * (k + 1) / 10)) * R]); };
function outline(slot) { const top = off(R), low = off(-R), y = top.find(([x]) => x > SX)[1], T = slot ? [...top.filter(([x]) => x < SX - SW), [SX - SW, y], [SX - SW, D.coping - 0.03], [SX + SW, D.coping - 0.03], [SX + SW, y], ...top.filter(([x]) => x > SX + SW)] : top; return [...T, ...capEnd(LINE.length - 1, 1), ...low.reverse(), ...capEnd(0, 1)]; }
function pierFace() { return K.boxUV(xf(flat([[CX, D.pad], [PX, D.pad], [PX, D.coping - 0.03], [CX, D.coping - 0.03]], [outline(true)]), { p: [0, 0, CZ] }), 1); }
/** The hollow behind the cut, and the arched mouths in the canal walls on both sides. */
export function tunnel() {
  const n = 9, rows = LINE.map((p, i) => { const a = LINE[max(0, i - 1)], b = LINE[min(LINE.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]), N = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; return range(n, (k) => { const t = PI * k / (n - 1); return [p[0] + N[0] * R * cos(t), p[1] + N[1] * R * cos(t), CZ - R * sin(t) * 0.95]; }); }), trough = grid(rows), nn = trough.attributes.normal; let s = 0; for (let i = 0; i < nn.count; i++) s += nn.getZ(i); if (s < 0) flipAll(trough);
  const ends = [0, LINE.length - 1].map((i) => { const c = capEnd(i, 1), p = LINE[i]; return face(range(6, (k) => c.map(([x, y]) => { const t = PI / 2 * k / 5; return [p[0] + (x - p[0]) * cos(t), p[1] + (y - p[1]) * cos(t), CZ - R * 0.95 * sin(t)]; })), [i ? -1 : 1, 0, 0.3]); });
  const slot = merge(...[[-1, 1], [1, -1]].map(([k, d]) => face([[[SX + k * SW, 3.9, CZ], [SX + k * SW, 3.9, CZ - 0.26]], [[SX + k * SW, D.coping - 0.03, CZ], [SX + k * SW, D.coping - 0.03, CZ - 0.26]]], [d, 0, 0])), face([[[SX - SW, 3.9, CZ - 0.26], [SX + SW, 3.9, CZ - 0.26]], [[SX - SW, D.coping - 0.03, CZ - 0.26], [SX + SW, D.coping - 0.03, CZ - 0.26]]], [0, 0, 1]));
  const mouth = (x, y, z, d) => { const w = 0.3, a = [[-w, -0.3], [w, -0.3], [w, 0.12], ...range(9, (i) => [w * cos(PI * (i + 1) / 10), 0.12 + w * sin(PI * (i + 1) / 10)]), [-w, 0.12]], ring = extrude(a.map(([u, v]) => [u * 1.36, v * 1.24 + (v < 0 ? 0.02 : 0)]), 0.05, { holes: [a] }), dark = flat(a); return { ring: xf(ring, { p: [x, y, z + d * 0.02], r: [0, d > 0 ? 0 : 180, 0] }), dark: xf(dark, { p: [x, y, z + d * 0.008], r: [0, d > 0 ? 0 : 180, 0] }) }; };
  const zIn = (side, x) => { const c = clip(side, x - 0.01, x + 0.01)[0]; return c[1]; }, m = [mouth(-9.6, 3.62, zIn(-1, -9.6), 1), mouth(-9.6, 3.62, zIn(1, -9.6), -1)];
  return { trough: K.boxUV(merge(trough, ...ends, slot), 1), rings: merge(...m.map((x) => x.ring)), dark: merge(...m.map((x) => x.dark)) };
}
/** Water that fills the tunnel, as a sheet just inside the cut. */
export const tunnelWater = () => xf(flat(outline(false)), { p: [0, 0, CZ - 0.02] });
export const TUNNEL_LENGTH = LINE.reduce((s, p, i) => s + (i ? hypot(p[0] - LINE[i - 1][0], p[1] - LINE[i - 1][1]) : 0), 0);
export function alongTunnel(u) { let s = clamp(u) * TUNNEL_LENGTH; for (let i = 1; i < LINE.length; i++) { const a = LINE[i - 1], b = LINE[i], l = hypot(b[0] - a[0], b[1] - a[1]); if (s <= l || i === LINE.length - 1) { const k = clamp(s / l); return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), atan2(b[1] - a[1], b[0] - a[0])]; } s -= l; } return [0, 0, 0]; }

/** The near side that can be lifted off. */
export function nearSide() {
  const a = band(1, PX, LX, COPE - 0.02, PATH), g = lawnBand(1, PX, LX, D.front), xs = [CX, PX], strip = (z0, z1) => K.boxUV(face([[[CX, D.coping, z0], [PX, D.coping, z0]], [[CX, D.coping, z1], [PX, D.coping, z1]]], [0, 1, 0]), 1), zp = D.half + PATH; void xs;
  const back = merge(face([[[CX, D.pad, CZ], [PX, D.pad, CZ]], [[CX, D.coping, CZ], [PX, D.coping, CZ]]], [0, 0, -1]), curtainZ(CX, CZ, D.front, -1, D.pad), curtainZ(PX, D.half + LINING, CZ, -1, D.pad), curtainZ(LX, D.half + LINING, D.front, 1, D.pad), xf(flat([[CX, D.front], [LX, D.front], [LX, D.half], [PX, D.half], [PX, CZ], [CX, CZ]].reverse()), { r: [90, 0, 0], p: [0, D.pad, 0] }));
  return { path: merge(a, strip(CZ, zp)), grass: merge(g, strip(zp, D.front)), earth: soil(merge(curtainX(CX, LX, D.front, 1, D.pad), back)), wall: merge(wall(1, PX, LX)), cope: coping(1, PX, LX) };
}

// ---------------------------------------------------------------- floors
const ring = (x0, x1) => [...clip(-1, x0, x1), ...clip(1, x0, x1).reverse()];
const level = (P, y) => { const g = xf(flat(P.map(([x, z]) => [x, -z])), { r: [-90, 0, 0], p: [0, y, 0] }), n = g.attributes.normal; if (n.getY(0) < 0) flipAll(g); return K.boxUV(g, 1); };
export function floors() {
  const X = D.top + D.sillEnd, r = 0.18, sec = [[D.top - 0.14, 3.05], [D.top - 0.14, D.sill], [X - r, D.sill], ...range(5, (i) => [X - r + r * sin(PI / 2 * (i + 1) / 5), D.sill - r + r * cos(PI / 2 * (i + 1) / 5)]), ...range(8, (i) => { const u = (i + 1) / 8; return [X - 0.28 * sin(PI * u), lerp(D.sill - r, D.bed, u)]; }), [D.top - 0.14, D.bed]];
  const R = DRAIN, notch = (P) => { const i = P.findIndex(([, y], k) => k > 6 && y < R.y + R.h), j = P.findIndex(([, y], k) => k > 6 && y < R.y - R.h), xAt = (y) => X - 0.28 * sin(PI * (D.sill - r - y) / (D.sill - r - D.bed)); return [...P.slice(0, i), [xAt(R.y + R.h), R.y + R.h], [R.x, R.y + R.h], [R.x, R.y - R.h], [xAt(R.y - R.h), R.y - R.h], ...P.slice(j)]; }, W = D.half - 0.002, slab = (P, a, b) => xf(extrude(P, b - a, { crease: 40 }), { p: [0, 0, (a + b) / 2] }), z0 = R.z - R.w;
  const ledge = merge(slab(sec, -z0, z0), slab(notch(sec), z0, W), slab(notch(sec), -W, -z0)), line = xf(box(0.07, 0.012, 2 * D.half - 0.02), { p: [X - 0.22, D.sill + 0.006, 0] });
  // the step the lower gates lean on
  const g = GATES.far, tip = [g.x - sin(D.mitre * RAD) * D.hinge / cos(D.mitre * RAD), 0], dx = 0.13, bar = extrude([[g.x + dx, D.hinge], [tip[0] + dx, 0], [g.x + dx, -D.hinge], [g.x + dx + 0.3, -D.hinge], [tip[0] + dx + 0.3, 0], [g.x + dx + 0.3, D.hinge]].map(([x, z]) => [x, -z]), 0.24, {}); xf(bar, { r: [-90, 0, 0], p: [0, D.bed + 0.12, 0] });
  return { bed: merge(level(ring(D.ends[0], D.top - 0.14), 3.1), level(ring(X - 0.3, D.ends[1]), D.bed)), stone: K.boxUV(merge(ledge, bar), 1.2), line };
}
/** Surface of the water between two places; the lower gates close it with a point. */
export function surfaces() {
  const g = GATES.far, V = [[g.x, -D.hinge], [g.x - sin(D.mitre * RAD) * D.hinge / cos(D.mitre * RAD), 0], [g.x, D.hinge]];
  return { up: level(ring(D.ends[0], D.top), 0), lock: level([...clip(-1, D.top, g.x), ...V, ...clip(1, D.top, g.x).reverse()], 0), down: level([V[2], V[1], V[0], ...clip(-1, g.x, D.ends[1]), ...clip(1, g.x, D.ends[1]).reverse()], 0) };
}

// ---------------------------------------------------------------- small things on the lockside
/** Raised bricks on the ground in the sweep of each beam, to push your feet against. */
export function kicks() { const out = []; for (const g of Object.values(GATES)) { const back = g.z < 0 ? -1 : 1; for (let i = 0; i <= 5; i++) { const a = lerp(g.shut, g.open, (i + 0.3) / 6), p = [g.x - sin(a) * 2.8, g.z - cos(a) * 2.8]; if (g.z > 0 && p[0] < LX + 0.3) continue; if (abs(p[1]) < D.hinge + 0.75) continue; out.push(xf(box(0.09, 0.09, 1.3, 0.015, 1), { r: [0, a / RAD, 0], p: [p[0], landAt(p[0]) + 0.035, p[1]] })); } void back; } return merge(...out); }
export function bollards(near) { const post = () => lathe([[0.0, 0], [0.1, 0], [0.1, 0.03], [0.075, 0.07], [0.07, 0.36], [0.1, 0.42], [0.1, 0.47], [0.06, 0.52], [0, 0.53]], { seg: 18 }); return near ? [[-2.4, 1.78], [2.6, 1.78]].map(([x, z]) => xf(post(), { p: [x, D.coping, z] })) : [[-2.4, -1.78], [2.6, -1.78], [-15.2, -4.25], [16.9, -4.25], [16.9, 4.25], [-15.2, 4.25]].map(([x, z]) => xf(post(), { p: [x, landAt(x), z] })); }
/** White line and board that mark where the ledge ends. */
export const cillMark = (near) => { const X = D.top + D.sillEnd, z = near ? D.half + 0.22 : -D.half - 0.22; return xf(box(0.08, 0.012, 0.4), { p: [X, D.coping + 0.042, z] }); };
export function steps() { const out = []; for (let i = 0; i < 14; i++) { const x = lerp(D.ramp[0] + 0.2, D.ramp[1] - 0.2, i / 13), h = landAt(x); out.push(xf(box(0.3, 0.16, 0.95, 0.015, 1), { p: [x, h - 0.0, 4.55] })); } return planar(merge(...out)); }

export function cottage() {
  const w = 5.4, d = 2.5, h = 2.05, x0 = 1.2, z0 = -7.0, y = D.coping, rise = 0.95, arc = (o) => { const W = d / 2 + o, r = (W * W + rise * rise) / (2 * rise), a = Math.asin(W / r); return range(15, (i) => { const t = lerp(a, -a, i / 14); return [r * sin(t), rise - r + r * cos(t)]; }); };
  const gable = extrude([[-d / 2, 0], [d / 2, 0], [d / 2, h], ...arc(0).map(([u, v]) => [u, h + v]).slice(1, -1), [-d / 2, h]], w, { crease: 30 }), body = K.boxUV(xf(gable, { r: [0, 90, 0], p: [x0, y, z0] }), 1);
  const A = arc(0.2), B = A.map(([u, v]) => { const l = hypot(u, v + 2); return [u + u / l * 0.1, v + 0.1]; }), roof = xf(extrude([...A.map(([u, v]) => [u, h + v + 0.012]), ...B.reverse().map(([u, v]) => [u, h + v + 0.012])], w + 0.4, { crease: 30 }), { r: [0, 90, 0], p: [x0, y, z0] });
  const zf = z0 + d / 2, frame = (cx, cy, W, H, bars) => merge(xf(extrude([[-W / 2 - 0.07, -H / 2 - 0.07], [W / 2 + 0.07, -H / 2 - 0.07], [W / 2 + 0.07, H / 2 + 0.07], [-W / 2 - 0.07, H / 2 + 0.07]], 0.07, { holes: [[[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]]] }), { p: [cx, cy, zf + 0.03] }), ...range(bars, (i) => xf(box(0.03, H, 0.03), { p: [cx - W / 2 + W * (i + 1) / (bars + 1), cy, zf + 0.025] })), xf(box(W, 0.03, 0.03), { p: [cx, cy, zf + 0.025] }));
  const wx = [x0 - 1.65, x0 + 1.65], pane = (cx, cy, W, H) => xf(box(W, H, 0.012), { p: [cx, cy, zf + 0.012] }), chim = merge(xf(box(0.52, 1.25, 0.62), { p: [x0 + w / 2 - 0.32, y + h + 1.15, z0] }), xf(box(0.62, 0.1, 0.72), { p: [x0 + w / 2 - 0.32, y + h + 1.7, z0] }));
  const door = xf(box(0.86, 1.78, 0.05, 0.01, 1), { p: [x0, y + 0.92, zf + 0.03] }), planks = range(4, (i) => xf(box(0.012, 1.7, 0.012), { p: [x0 - 0.26 + i * 0.172, y + 0.92, zf + 0.056] }));
  return { body, brick: K.boxUV(chim, 1), roof, white: merge(...wx.map((x) => frame(x, y + 1.18, 0.82, 0.9, 2)), xf(extrude([[-0.5, 0], [0.5, 0], [0.5, 1.92], [-0.5, 1.92]], 0.06, { holes: [[[-0.43, 0], [0.43, 0], [0.43, 1.84], [-0.43, 1.84]]] }), { p: [x0, y, zf + 0.025] })), glass: merge(...wx.map((x) => pane(x, y + 1.18, 0.82, 0.9))), door: merge(door), dark: merge(...planks, xf(K.ball(0.03, 8), { p: [x0 + 0.33, y + 0.9, zf + 0.08] })), pots: merge(...[-0.13, 0.13].map((z) => xf(cyl(0.085, 0.34, { r2: 0.07, seg: 14 }), { p: [x0 + w / 2 - 0.32, y + h + 1.75, z0 + z] }))), step: xf(box(1.1, 0.1, 0.4, 0.02, 1), { p: [x0, y + 0.05, zf + 0.22] }), boxes: merge(...wx.map((x) => xf(box(0.92, 0.17, 0.2, 0.01, 1), { p: [x, y + 0.6, zf + 0.12] }))), wx, zf, y };
}
/** A tree: trunk with boughs, and matrices for its leaves. */
export function tree(x, z, H, seed, spread = 1) {
  const r = K.rng(seed), y = landAt(x), top = [x + 0.15, y + H * 0.62, z], bark = [sweep([[x, y - 0.1, z], [x + 0.05, y + H * 0.2, z], top], { r: (t) => lerp(0.17, 0.08, t) * H / 5 + (t < 0.1 ? (0.1 - t) * 0.9 : 0), ring: 10, seg: 12 })], blobs = [];
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + r(), h = H * (0.42 + 0.44 * i / 9), l = spread * H * 0.27 * (1.15 - i / 13), e = [x + cos(a) * l, y + h + H * 0.1, z + sin(a) * l]; bark.push(sweep([[x + 0.08, y + h * 0.72, z], [lerp(x, e[0], 0.5), y + h * 0.94, lerp(z, e[2], 0.5)], e], { r: (t) => lerp(0.055, 0.02, t) * H / 5, ring: 6, seg: 6 })); blobs.push([e, H * (0.17 + r() * 0.05)]); } blobs.push([[x, y + H * 0.93, z], H * 0.16]);
  const leaves = []; for (const [c, R] of blobs) for (let i = 0; i < 150; i++) { const u = r() * 2 - 1, a = r() * TAU, k = sqrt3(r()) * 0.35 + 0.65, s = Math.sqrt(1 - u * u), n = [s * cos(a), u, s * sin(a)]; leaves.push({ p: [c[0] + n[0] * R * k * 1.12, c[1] + n[1] * R * k * 0.86, c[2] + n[2] * R * k * 1.12], n: [n[0] + r() - 0.5, n[1] + 0.5 + r() * 0.5, n[2] + r() - 0.5], s: (0.62 + r() * 0.45) * H / 5, k: r(), sun: u }); } return { bark: merge(...bark), leaves };
}
const sqrt3 = (x) => x ** (1 / 3);
export const leaf = () => { const g = grid([[[0, 0, 0], [0, 0, 0]], [[-0.075, 0.02, 0.08], [0.075, 0.02, 0.08]], [[-0.06, 0.012, 0.17], [0.06, 0.012, 0.17]], [[0, -0.01, 0.25], [0, -0.01, 0.25]]]); return g; };
/** Blades of grass, a tuft of five. */
export const tuft = () => merge(...range(5, (i) => { const a = i * 1.26 + 0.3, l = 0.13 + (i % 3) * 0.045, c = cos(a), s = sin(a); return grid([[[-s * 0.014, 0, c * 0.014], [s * 0.014, 0, -c * 0.014]], [[c * 0.03 - s * 0.009, l * 0.6, s * 0.03 + c * 0.009], [c * 0.03 + s * 0.009, l * 0.6, s * 0.03 - c * 0.009]], [[c * 0.08, l, s * 0.08], [c * 0.08, l, s * 0.08]]]); }));
/** Places on the grass, away from the paths, the beams and the cottage. near: 0 the land that stays, 1 the part that comes off. */
export function lawn(count, seed, near) { const r = K.rng(seed), out = []; let guard = 0; while (out.length < count && guard++ < count * 40) { const side = near ? 1 : r() < 0.62 ? -1 : 1, x = lerp(D.ends[0] + 0.1, D.ends[1] - 0.1, r()), e = abs(clip(side, x, x + 0.001)[0]?.[1] ?? D.pound), z = side * lerp(e + PATH + 0.05, abs(OUT[side]) - 0.08, r()); if (abs(z) > abs(OUT[side]) - 0.05 || abs(z) < e + PATH) continue; const cut = side > 0 && x > CX - 0.05 && x < LX + 0.05; if (near ? !cut || (x < PX && z < CZ) : cut) continue; if (z < -5.5 && x > -1.8 && x < 4.3) continue; if (side > 0 && x > D.ramp[0] && x < D.ramp[1] && z > 4.0) continue; out.push([x, landAt(x), z, r(), r()]); } return out; }
/** Reeds at the edge of the wide water. */
export function reeds(seed) { const r = K.rng(seed), out = []; for (const [x0, x1, side] of [[-18.6, -16.4, -1], [16.0, 18.7, -1], [-18.7, -17, 1], [16.6, 18.6, 1]]) for (let i = 0; i < 26; i++) { const x = lerp(x0, x1, r()), y = x < 0 ? D.high : D.low; out.push([x, y - 0.3, side * (D.pound - 0.08 - r() * 0.34), r(), r()]); } return out; }
export const reed = () => merge(...range(3, (i) => { const a = i * 2.1, c = cos(a), s = sin(a), l = 0.95 + 0.14 * i; return grid([[[-s * 0.02, 0, c * 0.02], [s * 0.02, 0, -c * 0.02]], [[c * 0.04 - s * 0.017, l * 0.6, s * 0.04 + c * 0.017], [c * 0.04 + s * 0.017, l * 0.6, s * 0.04 - c * 0.017]], [[c * 0.17, l, s * 0.17], [c * 0.17, l, s * 0.17]]]); }));
/** A clipped hedge behind the cottage, a bench and a water butt beside it. */
export function yard() {
  const hedge = [[-9.6, -2.6], [5.2, 10.2]].map(([a, b], j) => { const n = K.noise(5 + j), g = box(b - a, 1.05, 0.62, 0.16, 4), cut = grid(range(41, (i) => { const x = lerp(a, b, i / 40), e = smooth(0, 0.35, min(x - a, b - x)) ** 0.5; return range(17, (k) => { const t = PI * (k / 16), c = cos(t), s = sin(t), u = abs(c) ** 0.45 * Math.sign(c) * 0.32 * lerp(0.35, 1, e), v = s ** 0.4 * 1.02 * lerp(0.75, 1, e), q = n(x * 3.1, u * 6, v * 3.1) * 0.07; return [x + (i === 0 || i === 40 ? 0 : 0), D.coping - 0.02 + v + q * (k && k < 16 ? 1 : 0), -8.12 + u + q * 0.6]; }); })); void g; const e = [0, 40].map((i) => { const p = cut.attributes.position, r = range(17, (k) => [p.getX(i * 17 + k), p.getY(i * 17 + k), p.getZ(i * 17 + k)]); return K.fan(r, i === 0); }); if (cut.attributes.normal.getY(20 * 17 + 8) < 0) flipAll(cut); return [cut, ...e]; });
  const bx = -3.2, bz = -5.55, seat = merge(...[0, 1, 2].map((i) => xf(box(1.5, 0.035, 0.11, 0.008, 1), { p: [bx, D.coping + 0.44, bz - 0.13 + i * 0.13] })), ...[0, 1].map((i) => xf(box(1.5, 0.1, 0.03, 0.008, 1), { p: [bx, D.coping + 0.64 + i * 0.16, bz - 0.24 - i * 0.03] }))), legs = merge(...[-0.62, 0.62].flatMap((x) => [xf(box(0.05, 0.44, 0.05), { p: [bx + x, D.coping + 0.22, bz + 0.13] }), xf(box(0.05, 0.9, 0.05), { r: [-4, 0, 0], p: [bx + x, D.coping + 0.43, bz - 0.22] }), xf(box(0.045, 0.045, 0.4), { p: [bx + x, D.coping + 0.4, bz - 0.04] })]));
  const butt = xf(lathe([[0, 0], [0.24, 0], [0.29, 0.2], [0.305, 0.42], [0.29, 0.64], [0.25, 0.84], [0.225, 0.84], [0.225, 0.78], [0, 0.78]], { seg: 24, crease: 40 }), { p: [4.35, D.coping, -6.05] }), hoops = merge(...[0.12, 0.3, 0.54, 0.72].map((y) => xf(cyl(lerp(0.312, 0.285, abs(y - 0.42) / 0.42) - (y < 0.2 || y > 0.7 ? 0.008 : 0), 0.035, { seg: 24, open: true }), { p: [4.35, D.coping + y - 0.017, -6.05] })));
  return { hedge: merge(...hedge.flat()), wood: K.boxUV(merge(seat, legs), 1), butt: K.boxUV(butt, 1), hoops };
}
/** A duck on the water, bill towards +x. */
export function duck() {
  const body = K.loft(range(9, (i) => { const u = i / 8, x = lerp(-0.2, 0.17, u), r = 0.088 * sin(PI * lerp(0.06, 0.95, u)) ** 0.7; return range(12, (k) => { const a = TAU * k / 12; return [x, 0.035 + sin(a) * r * 0.8 + 0.055 * smooth(0.3, 0, u), cos(a) * r]; }); }), { n: 14 }), neck = sweep([[0.12, 0.06, 0], [0.165, 0.13, 0], [0.165, 0.18, 0]], { r: (t) => lerp(0.05, 0.034, t), ring: 9, seg: 8 }), ringN = sweep([[0.163, 0.112, 0], [0.166, 0.124, 0]], { r: 0.046, ring: 12, raw: true }), head = xf(K.ball(1, 12), { s: [0.052, 0.043, 0.04], p: [0.175, 0.205, 0] }), bill = xf(box(0.06, 0.014, 0.034, 0.006, 1), { p: [0.243, 0.194, 0] }), wing = merge(...[1, -1].map((k) => xf(K.ball(1, 10), { s: [0.13, 0.05, 0.02], p: [-0.03, 0.065, k * 0.075], r: [k * 12, 0, 6] })));
  return { body, green: merge(neck, head), white: ringN, bill, wing };
}
void floor; void round;
