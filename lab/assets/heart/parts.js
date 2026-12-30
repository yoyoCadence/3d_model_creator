import * as K from '../../kit/index.js';
import * as S from './size.js';
import { weights, FRAME } from './beat.js';
import { nets, split, triangles, cap, geometry } from './mesher.js';
import { LEAFS, STRINGS, FR, NU, V, shut, control, world, wall } from './valves.js';
import { skinColour, cutColour, leafColour } from './look.js';
const { THREE, merge, box, cyl, xf, sweep, lathe, range, lerp, clamp, TAU, RAD } = { ...K }, { sin, cos, hypot, max, min, abs, PI } = Math;
export const BOX = [[-75.9, 80], [-78, 108], [-62, 54]];
/** Paint and bone weights for any geometry that rides on the heart. */
export function ride(g, colour = null, line = null) {
  const P = g.attributes.position, n = P.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), col = colour ? new Float32Array(n * 3) : null; for (let i = 0; i < n; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), c0 = line ? line.reduce((b, p) => { const d = hypot(p[0] - x, p[1] - y, p[2] - z); return d < b[0] ? [d, p] : b; }, [1e9, null])[1] : [x, y, z], w = weights(...c0); w.forEach(([b, q], k) => { si[4 * i + k] = b; sw[4 * i + k] = q; }); if (col) { const c = colour(x, y, z); col[3 * i] = clamp(c.r); col[3 * i + 1] = clamp(c.g); col[3 * i + 2] = clamp(c.b); } }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
/** The three pieces of the heart, cut faces apart from the skin: { back, core, lid } each { skin, face }. */
export function pieces(cell) {
  // outside and inside are two separate skins, so a thin wall can never fall between two grid points
  const turned = (T) => T.map(([a, b, c]) => [a, c, b].map((v) => [v[0], v[1], v[2], -v[3], -v[4], -v[5]])), out = split(triangles(nets(S.outer, BOX, cell)), (...p) => -S.hollow(...p))[0], inn = turned(split(triangles(nets(S.hollow, BOX, cell)), S.outer)[0]), IN = new Set(inn); void IN;
  const all = [...out, ...inn], [low, top] = split(all, (x, y) => y - S.TOP), [back, front] = split(low, (x, y, z) => (S.behind(x, y, z) < 0.3 ? -1 : z - S.core(x, y))), [core, lid] = split(front, (x, y, z) => z - S.lid(x, y));
  const fine = cell * 1.15, X = BOX[0], Y = [BOX[1][0], S.TOP], on = (h) => (x, y) => [x, y, h(x, y)], thick = (x, y) => S.lid(x, y) - S.core(x, y), h = (x, y, z) => S.heart(x, y, z) + 0.2, m = max;
  const c1 = (dir, f) => cap(on(S.core), (x, y, z) => m(h(x, y, z), y - S.TOP, 0.3 - S.behind(x, y, z), f(x, y)), X, Y, fine, dir), c2 = (dir) => cap(on(S.lid), (x, y, z) => m(h(x, y, z), 0.05 - thick(x, y)), X, Y, fine, dir), roof = (dir, f) => cap((a, b) => [a, S.TOP, b], (x, y, z) => m(h(x, y, z), f(x, y, z)), X, BOX[2], fine, dir);
  const L = { back: [[...back, ...top], [...c1(1, () => -1), ...roof(1, (x, y, z) => S.core(x, y) - z)]], core: [core, [...c1(-1, (x, y) => 0.05 - thick(x, y)), ...c2(1), ...roof(-1, (x, y, z) => m(S.core(x, y) - z, z - S.lid(x, y)))]], lid: [lid, [...c1(-1, (x, y) => thick(x, y) - 0.05), ...c2(-1), ...roof(-1, (x, y, z) => S.lid(x, y) - z)]] };
  // crumbs that the cut would leave loose stay with the piece behind them
  for (const [k, to] of [['lid', 'core'], ['core', 'back']]) { const root = new Map(), find = (a) => { let r = a; while (root.get(r) !== r) r = root.get(r); while (root.get(a) !== r) { const n = root.get(a); root.set(a, r); a = n; } return r; }, key = (v) => `${Math.round(v[0] * 2)},${Math.round(v[1] * 2)},${Math.round(v[2] * 2)}`, T = [...L[k][0], ...L[k][1]], ids = T.map((t) => t.map(key)); for (const t of ids) { for (const q of t) if (!root.has(q)) root.set(q, q); const a = find(t[0]); root.set(find(t[1]), a); root.set(find(t[2]), find(a)); } const size = new Map(); for (const t of ids) { const r = find(t[0]); size.set(r, (size.get(r) ?? 0) + 1); } const big = (t) => size.get(find(key(t[0]))) > T.length * 0.04; L[to] = L[to].map((l, i) => [...l, ...L[k][i].filter((t) => !big(t))]); L[k] = L[k].map((l) => l.filter(big)); }
  return Object.fromEntries(Object.entries(L).map(([k, [a, b]]) => [k, { skin: ride(K.boxUV(geometry(a), 40), skinColour), face: ride(K.boxUV(geometry(b), 40), cutColour) }]));
}
/** Coronary arteries and veins, cut where the pieces part. */
export function roads() {
  const out = { back: { artery: [], vein: [] }, core: { artery: [], vein: [] }, lid: { artery: [], vein: [] } };
  for (const r of Object.values(S.ROADS)) { const L = r.p.map((p, i) => ({ p: S.land(S.outer, p, lerp(r.a, r.b, i / (r.p.length - 1)) * 0.35), r: lerp(r.a, r.b, i / (r.p.length - 1)) })), fine = []; for (let i = 0; i + 1 < L.length; i++) for (let k = 0; k < 3; k++) fine.push({ p: S.mid(L[i].p, L[i + 1].p, k / 3), r: lerp(L[i].r, L[i + 1].r, k / 3) }); fine.push(L.at(-1)); let run = [], who = null; const flush = () => { if (run.length > 2) { const n = run.length, R = run.map((q) => q.r); out[who][r.kind].push(sweep(run.map((q) => q.p), { r: (t) => { const u = t * (n - 1), i = min(n - 2, Math.floor(u)); return lerp(R[i], R[i + 1], u - i); }, ring: 10, seg: n - 1 })); } }; const own = fine.map((q) => S.pieceOf(...q.p)); for (let pass = 0; pass < 3; pass++) for (let i = 0; i < own.length;) { let j = i; while (j < own.length && own[j] === own[i]) j++; if (j - i < 6 && j - i < own.length) { const w = own[j] ?? own[i - 1]; for (let k = i; k < j; k++) own[k] = w; } i = j; } for (const [n, q] of fine.entries()) { const k = own[n]; if (k !== who) { if (run.length) { run.push(q); flush(); } run = run.length ? [run.at(-1)] : []; who = k; } run.push(q); } flush(); }
  return Object.fromEntries(Object.entries(out).map(([k, o]) => [k, Object.fromEntries(Object.entries(o).filter(([, l]) => l.length).map(([q, l]) => [q, ride(merge(...l))]))]));
}
// ---- valves
const NV = 4, COLS_ = 26, ROWS = 10;
/** Skin of one leaflet, bound to its closed control points. bones: NU x 3 moving points (rows 1 to 3) and one still one. */
export function leaflet(L) {
  const vv = V[L.kind], T = L.kind === 'flap' ? 0.55 : 0.34, P = (u, v) => new THREE.Vector3(...world(L, shut(L, u, v))), pts = range(COLS_ + 1, (i) => range(ROWS + 1, (j) => { const u = clamp(i / COLS_, 0.012, 0.988), v = j / ROWS, e = 0.012, a = P(u, v), du = P(min(0.99, u + e), v).sub(P(max(0.01, u - e), v)), dv = P(u, min(1, v + e)).sub(P(u, max(0, v - e))), n = du.cross(dv).normalize(); return { a, n, u, v }; }));
  const pos = [], nor = [], col = [], si = [], sw = [], idx = [], id = (s, i, j) => s * (COLS_ + 1) * (ROWS + 1) + i * (ROWS + 1) + j; for (const s of [1, -1]) for (const r of pts) for (const q of r) { const t = T * (0.5 + 0.5 * (1 - (q.v * 2 - 1) ** 6)); pos.push(q.a.x + q.n.x * t * s, q.a.y + q.n.y * t * s, q.a.z + q.n.z * t * s); nor.push(q.n.x * s, q.n.y * s, q.n.z * s); const c = leafColour(q.v, q.u); col.push(c.r, c.g, c.b); const x = clamp(q.u * (NU - 1), 0, NU - 1), i = min(NU - 2, Math.floor(x)), a = x - i; let k = 0; while (k < NV - 2 && q.v > vv[k + 1]) k++; const b = clamp((q.v - vv[k]) / (vv[k + 1] - vv[k])), B = (c0, r0) => (r0 === 0 ? 0 : 1 + c0 * 3 + r0 - 1); si.push(B(i, k), B(i + 1, k), B(i, k + 1), B(i + 1, k + 1)); sw.push((1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b); }
  for (const s of [0, 1]) for (let i = 0; i < COLS_; i++) for (let j = 0; j < ROWS; j++) { const a = id(s, i, j), b = id(s, i + 1, j), c = id(s, i + 1, j + 1), d = id(s, i, j + 1); s ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); } for (let i = 0; i < COLS_; i++) { const a = id(0, i, ROWS), b = id(0, i + 1, ROWS), c = id(1, i + 1, ROWS), d = id(1, i, ROWS); idx.push(a, b, c, a, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 !== 2), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx); return g;
}
/** The stiff ring a valve hangs in; for the two outlets it is a crown with three posts. */
export function annulus(k) { const L = LEAFS.filter((l) => l.k === k), P = L.flatMap((l) => range(24, (i) => world(l, shut(l, i / 24, 0)))); return sweep(P, { r: k === 'mit' || k === 'tri' ? 1.05 : 0.55, ring: 8, closed: true, seg: P.length }); }
export const string = () => { const g = cyl(0.32, 1, { seg: 6 }); return g; };
export { STRINGS, LEAFS, FR, control, world, wall };
// ---- a red cell, 5 mm across: about 700 times life size
export const cell = () => lathe([[0, -0.42], [0.9, -0.5], [1.7, -0.86], [2.3, -0.62], [2.5, 0], [2.3, 0.62], [1.7, 0.86], [0.9, 0.5], [0, 0.42]], { seg: 18, crease: 80 });
// ---- the wiring: laid on the cut face of the septum and the wall of the right atrium
export const WIRE = { sa: [-42, 44, -20], av: [-17, 5, -2], his: [-10, -4, 4] };
const onCut = (P) => P.map(([x, y]) => [x, y, S.core(x, y) + 0.3]);
export const wires = () => { const A = [[-42, 42, -26], [-52, 26, -28], [-46, 8, -30], [-30, 4, -20], [-18, 5, -6], [-12, 1, 0]].map((p) => S.land((x, y, z) => S.cav.ra(x, y, z), p, -0.2)); return { atr: A, stem: onCut([[-12, 1], [-7, -8], [-2, -16]]), left: onCut([[-2, -16], [5, -21], [13, -33], [23, -46], [32, -55], [42, -60]]), right: onCut([[-2, -16], [0, -24], [7, -36], [17, -48], [27, -57], [30, -62]]) }; };
// ---- the stand
export function stand() {
  const D = S.STAND, k = D.desk, c = cos(k.tilt * RAD), s = sin(k.tilt * RAD), y1 = D.y0 + D.h, lo = S.DESK.at(0, -k.len / 2 - 1.6, -0.9), hi = S.DESK.at(0, k.len / 2 + 1.6, -0.9), wedge = K.extrude([[-lo[2], y1 - 2], [-lo[2], lo[1]], [-hi[2], hi[1]], [-(hi[2] - 6), hi[1]], [-(hi[2] - 6), y1 - 2]], k.w + 4, { bevel: 1, bevelSeg: 2 });
  xf(wedge, { r: [0, 90, 0], p: [4, 0, 0] }); const foot = K.box(D.w, D.h, D.d, 4, 4).translate(4, D.y0 + D.h / 2, D.z + 8), trim = K.box(D.w + 0.8, 1.3, D.d + 0.8, 0.5, 2).translate(4, y1 - 4.6, D.z + 8), [rx, rz] = D.rod, top = S.land(S.outer, [rx, -50, rz], 0);
  const face = K.flat([[-k.w / 2, -k.len / 2], [k.w / 2, -k.len / 2], [k.w / 2, k.len / 2], [-k.w / 2, k.len / 2]]), P = face.attributes.position, U = face.attributes.uv, N = face.attributes.normal; for (let i = 0; i < P.count; i++) { const u = P.getX(i), v = P.getY(i); U.setXY(i, u / k.w + 0.5, v / k.len + 0.5); P.setXYZ(i, ...S.DESK.at(u, v, 0.9)); N.setXYZ(i, 0, c, s); }
  return { foot: K.boxUV(foot, 60), wedge: K.boxUV(wedge, 60), trim, face, rod: merge(cyl(3.2, top[1] - y1 + 6, { seg: 24 }).translate(rx, y1, rz), xf(lathe([[0, 0], [13, 0], [13, 2.4], [6, 5], [4.4, 11], [0, 11]], { seg: 40 }), { p: [rx, y1, rz] })), cup: xf(lathe([[0, -3], [4.6, -3], [7.5, 0], [10, 4.5], [9.4, 5], [6.6, 1.2], [0, 0]], { seg: 36 }), { p: [rx, top[1] - 1.8, rz] }), frame: merge(...[[0, k.len / 2 + 0.6, k.w + 4, 1.6], [0, -k.len / 2 - 0.6, k.w + 4, 1.6], [-k.w / 2 - 1.2, 0, 1.6, k.len + 1], [k.w / 2 + 1.2, 0, 1.6, k.len + 1]].map(([u, v, a, b]) => xf(box(a, b, 1.6, 0.3, 1), { r: [-(90 - k.tilt), 0, 0], p: S.DESK.at(u, v, 1.1) }))) };
}
void FRAME; void TAU; void PI; void hypot; void abs;
