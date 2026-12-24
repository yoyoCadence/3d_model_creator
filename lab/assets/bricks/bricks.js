// The part library: T('brick 2x4') returns everything the lab needs to know about a kind of brick — its shape in the grid (for the
// checks), where its studs and sockets are, its points for the physics, and its geometry (hollow, with tubes, bevelled).
//
// Names are "kind DxL": D = depth along z, L = length along x, in studs, before turning. Heights: brick 3 plates, plate 1, tile 1 (no studs).
//   brick plate tile DxL · slope 2xL (45 degrees, falls towards +z) · corner 2x2 · ridge 2xL · cheese 1xL · arch 1x4 · fence 1x4
//   round dot coin 1x1 2x2 4x4 (brick, plate, tile) · cone 1x1 2x2 · arc R start count h (a piece of a ring, see RING) · flare R0 R1 h
//   gallery · rail · pane · roof · window 1x2 · door 1x2 · arcwin 3 · bow 4x3 · bow 2x2 · keel 2x2 · ball 2x2 · turn 2x2 · lens · gull · tuft · flag · wave 1x2
// Own frame of a brick: x and z centred on its footprint (rings: on the ring's centre), y = 0 at its underside, millimetres.
import * as K from '../../kit/index.js';
import { D } from './sheet.js';
const { THREE, TAU, range, xf } = K, S = D.sys, P = S.p, H = S.plate, G = S.gap, B = S.bevel;
export const MM = { x: P, y: H };

// ------------------------------------------------------------------ a small mesh writer: flat faces, rounded edges
class Soup {
  constructor() { this.p = []; this.n = []; }
  tri(a, b, c, na, nb = na, nc = na) { this.p.push(...a, ...b, ...c); this.n.push(...na, ...nb, ...nc); }
  quad(a, b, c, d, na, nb = na, nc = na, nd = na) { this.tri(a, b, c, na, nb, nc); this.tri(a, c, d, na, nc, nd); }
  poly(pts, n) { for (let i = 1; i < pts.length - 1; i++) this.tri(pts[0], pts[i], pts[i + 1], n); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.p.length / 3 * 2), 2)); return g; }
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

/** The face of plane i after all the others have cut it, corners counter-clockwise from outside; tag = the plane beyond the edge that starts there. */
function face(planes, i, shrink = 0) {
  const [nx, ny, nz, d] = planes[i], n = [nx, ny, nz], u = unit(cross(Math.abs(ny) < 0.9 ? [0, 1, 0] : [1, 0, 0], n)), v = cross(n, u), at = (a, b) => [0, 1, 2].map((k) => n[k] * d + u[k] * a + v[k] * b), W = 400;
  let poly = [[-W, -W], [W, -W], [W, W], [-W, W]].map(([a, b]) => ({ p: at(a, b), tag: -1 }));
  planes.forEach((q, j) => {
    if (j === i || !poly.length) return; const c = dot(n, q); if (c > 0.9999) return; if (c < -0.9999) return;
    const lim = q[3] - shrink * Math.sqrt(1 - c * c), out = [];
    poly.forEach((A, k) => { const C = poly[(k + 1) % poly.length], a = dot(A.p, q) - lim, b = dot(C.p, q) - lim, hit = () => A.p.map((x, m) => x + (C.p[m] - x) * a / (a - b)); if (a <= 1e-9) { out.push(A); if (b > 1e-9 && a < -1e-9) out.push({ p: hit(), tag: j }); else if (b > 1e-9) out[out.length - 1] = { p: A.p, tag: j }; } else if (b < -1e-9) out.push({ p: hit(), tag: A.tag }); });
    poly = out;
  });
  return poly;
}
/** Convex solid from half-spaces [nx, ny, nz, d] (n·p <= d) with rounded edges. Plane 0 must be the underside; hollow: open below, walls of thickness t. */
function convex(s, planes, { b = B, hollow = false, t = S.wall, roof = 1.2 } = {}) {
  const N = planes.length, F = range(N, (i) => face(planes, i, b)), raw = range(N, (i) => face(planes, i)), corners = new Map();
  F.forEach((f, i) => {
    if (f.length < 3) return; if (i || !hollow) s.poly(f.map((q) => q.p), planes[i].slice(0, 3));
    f.forEach((q, k) => { // edge strip to the neighbour, once per pair
      if (q.tag <= i || q.tag < 0) return; const g = F[q.tag], m = g.findIndex((r) => r.tag === i); if (m < 0) return;
      const a = q.p, c = f[(k + 1) % f.length].p, e = g[m].p, h = g[(m + 1) % g.length].p, ni = planes[i].slice(0, 3), nj = planes[q.tag].slice(0, 3); s.quad(c, a, h, e, ni, ni, nj, nj);
    });
    raw[i].forEach((q, k) => { const L = raw[i].length, prev = raw[i][(k + L - 1) % L].tag, m = f.findIndex((r, x) => r.tag === q.tag && f[(x + f.length - 1) % f.length].tag === prev); if (m < 0) return; const key = q.p.map((x) => Math.round(x * 50)).join(); if (!corners.has(key)) corners.set(key, []); corners.get(key).push({ p: f[m].p, n: planes[i].slice(0, 3) }); });
  });
  for (const l of corners.values()) { if (l.length < 3) continue; const n = unit([0, 1, 2].map((k) => l.reduce((x, q) => x + q.n[k], 0))), u = unit(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n)), v = cross(n, u); l.sort((a, c) => Math.atan2(dot(a.n, v), dot(a.n, u)) - Math.atan2(dot(c.n, v), dot(c.n, u))); for (let i = 1; i < l.length - 1; i++) s.tri(l[0].p, l[i].p, l[i + 1].p, l[0].n, l[i].n, l[i + 1].n); }
  if (hollow) {
    const inner = planes.map(([x, y, z, d], i) => [x, y, z, i ? d - (y > 0.95 ? roof : t) : d]), rim = face(inner, 0), out = F[0], down = [0, -1, 0];
    out.forEach((q, k) => { const m = rim.findIndex((r) => r.tag === q.tag); if (m < 0) return; s.quad(q.p, out[(k + 1) % out.length].p, rim[(m + 1) % rim.length].p, rim[m].p, down); });
    for (let i = 1; i < N; i++) { const f = face(inner, i); if (f.length > 2) s.poly(f.map((q) => q.p).reverse(), planes[i].slice(0, 3).map((x) => -x)); }
  }
  return raw.flatMap((f) => f.map((q) => q.p)); // the true corners, for the physics
}
const boxPlanes = (w, h, d, y = 0, cx = 0, cz = 0) => [[0, -1, 0, -y], [0, 1, 0, y + h], [1, 0, 0, cx + w / 2], [-1, 0, 0, w / 2 - cx], [0, 0, 1, cz + d / 2], [0, 0, -1, d / 2 - cz]];

function stud(s, x, z, y, q, r = S.stud, h = S.studH, b = 0.24) {
  const c = range(q, (i) => [Math.cos(i / q * TAU), Math.sin(i / q * TAU)]), at = ([a, e], k, yy) => [x + a * k, y + yy, z + e * k], up = [0, 1, 0];
  c.forEach((a, i) => { const e = c[(i + 1) % q], na = [a[0], 0, a[1]], ne = [e[0], 0, e[1]]; s.quad(at(e, r, 0), at(a, r, 0), at(a, r, h - b), at(e, r, h - b), ne, na, na, ne); s.quad(at(e, r, h - b), at(a, r, h - b), at(a, r - b, h), at(e, r - b, h), ne, na, up, up); });
  s.poly(c.map((a) => at(a, r - b, h)).reverse(), up);
}
/** Tube (or solid pin when ri = 0) hanging under the roof of a brick. */
function tube(s, x, z, y1, q, ro = S.tubeO, ri = S.tubeI, y0 = 0) {
  const c = range(q, (i) => [Math.cos(i / q * TAU), Math.sin(i / q * TAU)]), at = ([a, e], k, y) => [x + a * k, y, z + e * k], dn = [0, -1, 0];
  c.forEach((a, i) => { const e = c[(i + 1) % q], na = [a[0], 0, a[1]], ne = [e[0], 0, e[1]], m = (v) => v.map((k) => -k); s.quad(at(e, ro, y0), at(a, ro, y0), at(a, ro, y1), at(e, ro, y1), ne, na, na, ne); if (ri) { s.quad(at(a, ri, y0), at(e, ri, y0), at(e, ri, y1), at(a, ri, y1), m(na), m(ne), m(ne), m(na)); s.quad(at(a, ro, y0), at(e, ro, y0), at(e, ri, y0), at(a, ri, y0), dn); } });
  if (!ri) s.poly(c.map((a) => at(a, ro, y0)), dn);
}
/** Piece of a ring: outer and inner radius below (o0, i0) and above (o1, i1) in mm, angles a0..a1, hollow below unless solid. */
function sector(s, { o0, i0, o1 = o0, i1 = i0, a0, a1, y0 = 0, h, q, solid = false, t = S.wall, roof = 1.2, b = B, gap = G }) {
  const mix = (a, c, y) => a + (c - a) * y / h, tan = (r, g, a, e) => { const R = Math.max(0.01, r), k = Math.min(0.99, g / R); return [R * Math.sqrt(1 - k * k), g * e, a]; }; // r', tangential shift, end angle
  const put = ([r, g, a], y) => [r * Math.cos(a) - g * Math.sin(a), y + y0, r * Math.sin(a) + g * Math.cos(a)];
  // columns of the wall: outer arc, end, inner arc back, end. Each: position at inset e and height y, and its normal
  const side = (R, sgn, g, e, y, k) => { const r = R - sgn * e, lo = a0 + Math.asin(Math.min(0.9, (g + (k === null ? 0 : 0)) / Math.max(0.6, R))), hi = a1 - Math.asin(Math.min(0.9, g / Math.max(0.6, R))), a = lo + (hi - lo) * k / q; return [[r * Math.cos(a), y + y0, r * Math.sin(a)], [Math.cos(a), Math.sin(a)]]; };
  const slopeO = (o0 - o1) / h, slopeI = (i0 - i1) / h, cols = [];
  for (let k = 0; k <= q; k++) cols.push((e, y) => { const [p, c] = side(mix(o0, o1, y) - G, 1, gap + b, e, y, k); return { p, n: unit([c[0], slopeO, c[1]]) }; });
  for (const w of [0, 1]) cols.push((e, y) => { const r = w ? mix(i0, i1, y) + G + b : mix(o0, o1, y) - G - b; return { p: put(tan(r, gap + e, a1, -1), y), n: [-Math.sin(a1), 0, Math.cos(a1)] }; });
  for (let k = q; k >= 0; k--) cols.push((e, y) => { const [p, c] = side(mix(i0, i1, y) + G, -1, gap + b, e, y, k); return { p, n: unit([-c[0], -slopeI, -c[1]]) }; });
  for (const w of [1, 0]) cols.push((e, y) => { const r = w ? mix(i0, i1, y) + G + b : mix(o0, o1, y) - G - b; return { p: put(tan(r, gap + e, a0, 1), y), n: [Math.sin(a0), 0, -Math.cos(a0)] }; });
  const M = cols.length, rows = [[b, 0], [0, b], [0, h - b], [b, h]].map(([e, y], i) => cols.map((f) => { const c = f(e, y); if (i === 0) c.n = [0, -1, 0]; if (i === 3) c.n = [0, 1, 0]; return c; }));
  for (let r = 0; r < 3; r++) for (let k = 0; k < M; k++) { const a = rows[r][k], c = rows[r][(k + 1) % M], d = rows[r + 1][(k + 1) % M], e = rows[r + 1][k]; s.quad(c.p, a.p, e.p, d.p, c.n, a.n, e.n, d.n); }
  const lid = (row, up) => { for (let k = 0; k < q; k++) { const a = row[k].p, c = row[k + 1].p, d = row[2 * q + 2 - k].p, e = row[2 * q + 3 - k].p; if (up) s.quad(c, a, e, d, [0, 1, 0]); else s.quad(a, c, d, e, [0, -1, 0]); } };
  lid(rows[3], true); if (solid) { lid(rows[0], false); return; }
  const top = h - roof, ring = (y) => [...range(q + 1, (k) => side(mix(o0, o1, y) - G, 1, gap + t, t, y, k)), ...range(q + 1, (k) => side(mix(i0, i1, y) + G, -1, gap + t, t, y, q - k))].map(([p]) => p), lo = ring(0), hi = ring(top), L = lo.length;
  const out = rows[0].map((c) => c.p), idx = [...range(q + 1), ...range(q + 1, (k) => q + 3 + k)];
  for (let k = 0; k < L; k++) { const m = (k + 1) % L; s.quad(out[idx[k]], out[idx[m]], lo[m], lo[k], [0, -1, 0]); const e = [lo[m][0] - lo[k][0], 0, lo[m][2] - lo[k][2]], n = unit([-e[2], 0, e[0]]); const w = k < q ? [lo[k], lo[m]].map((p) => unit([-p[0], 0, -p[2]])) : k > q && k < 2 * q + 1 ? [lo[k], lo[m]].map((p) => unit([p[0], 0, p[2]])) : [n, n]; s.quad(lo[k], lo[m], hi[m], hi[k], w[0], w[1], w[1], w[0]); }
  for (let k = 0; k < q; k++) s.quad(hi[k], hi[k + 1], hi[2 * q - k], hi[2 * q + 1 - k], [0, -1, 0]);
}

// ------------------------------------------------------------------ ring patterns: which grid cells carry a stud in one quarter (sorted by angle), wall
export const RING = { 2: { inner: 1.15, cells: [[1.5, 0.5], [0.5, 1.5]] }, 3: { inner: 1.7, cells: [[2.5, 0.5], [1.5, 1.5], [0.5, 2.5]] }, 4: { inner: 2.6, cells: [[3.5, 0.5], [2.5, 1.5], [2.5, 2.5], [1.5, 2.5], [0.5, 3.5]] } };
const ringCell = (R, i) => { const c = RING[R].cells, n = c.length, t = Math.floor(i / n), [x, z] = c[((i % n) + n) % n]; return [[x, z], [-z, x], [-x, -z], [z, -x]][((t % 4) + 4) % 4]; };
/** Angle of the joint before stud i of a ring. */
const ringCut = (R, i) => { const n = RING[R].cells.length, a = (k) => { const c = RING[R].cells[((k % n) + n) % n]; return Math.atan2(c[1], c[0]) + Math.floor(k / n) * TAU / 4; }; return (a(i - 1) + a(i)) / 2; };

// ------------------------------------------------------------------ the kinds
const rect = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
const cells = (L, d) => range(L * d, (i) => [i % L - L / 2 + 0.5, Math.floor(i / L) - d / 2 + 0.5]);
const disc = (r, n = 16) => range(n, (i) => [r * Math.cos((i + 0.5) / n * TAU), r * Math.sin((i + 0.5) / n * TAU)]);
const wedge = (r1, r0, a0, a1, y0, y1, n = 6) => range(n, (i) => { const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n; return { poly: [[r1 * Math.cos(a), r1 * Math.sin(a)], [r1 * Math.cos(b), r1 * Math.sin(b)], [r0 * Math.cos(b), r0 * Math.sin(b)], [r0 * Math.cos(a), r0 * Math.sin(a)]], y0, y1 }; });
const rim = (r, y, n = 10) => range(n, (i) => [r * Math.cos(i / n * TAU), y, r * Math.sin(i / n * TAU)]);

/** kind(a, b, …) -> { h: plates, L, d: studs of the bounding box, studs, sockets, solids, points (mm), make(q) -> geometry or { colour key: geometry } } */
const KINDS = {
  block(d, L, h, { studs = true, flat = false } = {}) {
    const w = L * P - 2 * G, e = d * P - 2 * G, y = h * H;
    return { h, L, d, sockets: cells(L, d), studs: studs ? cells(L, d) : [], make(q) {
      const s = new Soup(); convex(s, boxPlanes(w, y, e), { hollow: true, roof: h > 1 ? 1.4 : 1 }); const top = y - (h > 1 ? 1.4 : 1);
      if (d > 1 && L > 1) for (let i = 1; i < L; i++) for (let k = 1; k < d; k++) tube(s, (i - L / 2) * P, (k - d / 2) * P, top, q(12)); else for (let i = 1; i < Math.max(L, d); i++) tube(s, L > 1 ? (i - L / 2) * P : 0, d > 1 ? (i - d / 2) * P : 0, top, q(8), 1.55, 0);
      if (studs) for (const [x, z] of cells(L, d)) stud(s, x * P, z * P, y, flat ? q(12) : q(14)); if (!studs) convex(s, boxPlanes(w - 0.5, 0.5, e - 0.5, 0.02), { b: 0.05 }); return s.geo();
    } };
  },
  brick: (d, L) => KINDS.block(d, L, 3), plate: (d, L) => KINDS.block(d, L, 1), tile: (d, L) => KINDS.block(d, L, 1, { studs: false }),
  /** The sea: a thick plate without tubes, like a real base plate. */
  base(d, L) { return { h: 1, L, d, sockets: [], studs: cells(L, d), make(q) { const s = new Soup(); convex(s, boxPlanes(L * P - 0.2, H, d * P - 0.2), { hollow: true, roof: 1.8 }); for (const [x, z] of cells(L, d)) stud(s, x * P, z * P, H, q(12), S.stud, S.studH, 0.3); return s.geo(); } }; },
  /** Faceted top on a hollow block: planes(y) gives the extra half-spaces. */
  facet(d, L, h, planes, studs, tubeTop = 4.4) {
    const w = L * P - 2 * G, e = d * P - 2 * G, all = [...boxPlanes(w, h * H, e), ...planes];
    return { h, L, d, sockets: cells(L, d), studs, planes: all, make(q) { const s = new Soup(); convex(s, all, { hollow: true, roof: 1.4 }); if (d > 1 && L > 1) for (let i = 1; i < L; i++) for (let k = 1; k < d; k++) tube(s, (i - L / 2) * P, (k - d / 2) * P, tubeTop, q(12)); else for (let i = 1; i < L; i++) tube(s, (i - L / 2) * P, 0, 2.6, q(8), 1.55, 0); for (const [x, z] of studs) stud(s, x * P, z * P, h * H, q(14)); return s.geo(); } };
  },
  slope: (d, L) => KINDS.facet(d, L, 3, [fall([0, 1], (d / 2 - 1) * P, 3 * H, d / 2 * P - G, 1.6)], cells(L, d).filter(([, z]) => z < 0)),
  corner: (d, L) => KINDS.facet(d, L, 3, [fall([0, 1], 0, 3 * H, P - G, 1.6), fall([1, 0], 0, 3 * H, P - G, 1.6)], [[-0.5, -0.5]]),
  ridge: (d, L) => KINDS.facet(d, L, 3, [fall([0, 1], 0.4, 3 * H, P - G, 1.6), fall([0, -1], 0.4, 3 * H, P - G, 1.6)], [], 4),
  cheese: (d, L) => KINDS.facet(d, L, 2, [fall([0, 1], -P / 2 + 1.3, 2 * H, P / 2 - G, 1.4)], []),
  round(d, L, h = 3, studs = true) {
    const r = L * P / 2 - G, y = h * H, c = L === 1 ? [[0, 0]] : cells(L, L).filter(([x, z]) => Math.hypot(x, z) + 0.29 <= L / 2);
    return { h, L, d: L, sockets: c, relief: true, solids: [{ poly: disc(L / 2), y0: 0, y1: h }], studs: studs ? c : [], points: [...rim(r, 0), ...rim(r, y)], make(q) {
      const top = y - 1.1, s = new Soup(), body = K.lathe([[0, top], [r - S.wall, top], [r - S.wall, 0], [r - B, 0], [r, B], [r, y - B], [r - B, y], [0, y]], { seg: q(L === 1 ? 20 : L === 2 ? 28 : 44) });
      if (L === 2) tube(s, 0, 0, top, q(12)); if (L > 2) for (const [x, z] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) tube(s, x * P, z * P, top, q(12));
      for (const [x, z] of studs ? c : []) stud(s, x * P, z * P, y, q(14)); return s.p.length ? K.merge(body, s.geo()) : body;
    } };
  },
  dot: (d, L) => KINDS.round(d, L, 1), coin: (d, L) => KINDS.round(d, L, 1, false),
  cone(d, L, h = L === 1 ? 3 : 3) {
    const r = L * P / 2 - G, y = h * H, t = L === 1 ? 2.9 : P / 2 - G;
    return { h, L, d: L, sockets: L === 1 ? [[0, 0]] : cells(2, 2), relief: true, solids: [{ poly: disc(L / 2), y0: 0, y1: h }], studs: [[0, 0]], points: [...rim(r, 0), ...rim(t, y, 6)], make(q) { const s = new Soup(); stud(s, 0, 0, y, q(14)); if (L > 1) tube(s, 0, 0, y * 0.55, q(12), 3, 2.3); return K.merge(K.lathe([[0, y - 1.6], [t - 1.5, y - 1.6], [r - 1.4, 1.4], [r - 1.4, 0], [r - B, 0], [r, B], [r, 1.2], [t, y - B], [t - B, y], [0, y]], { seg: q(L === 1 ? 20 : 28), crease: 40 }), s.geo()); } };
  },
  arc(R, start, count, h) { return ringPart(R, R, start, count, h); },
  flare(R0, R1, h, start = 0) { return ringPart(R0, R1, start, RING[R0].cells.length, h); },
  /** Quarter of the gallery floor: studs only where the railing and the lantern stand, a smooth walk between them. */
  gallery() {
    const r = D.tower.gallery.r * P, studs = [[3.5, 0.5], [2.5, 2.5], [0.5, 3.5], [1.5, 0.5], [0.5, 1.5], [0.5, 0.5]];
    return { h: 1, box: [2.2, 2.2, 4.4, 4.4], sockets: [...RING[4].cells, [0.5, 0.5]], relief: true, solids: wedge(D.tower.gallery.r, 0.05, 0, TAU / 4, 0, 1, 8), studs, points: arcPoints(r, 0.5, 0, TAU / 4, 0, H), make(q) { const s = new Soup(); sector(s, { o0: r, i0: 3, a0: 0, a1: TAU / 4, h: H, q: q(16), roof: 1 }); for (const [x, z] of [[1, 1], [2, 1], [1, 2], [2, 2]]) tube(s, x * P, z * P, H - 1, q(12)); for (const [x, z] of studs) stud(s, x * P, z * P, H, q(14)); return s.geo(); } };
  },
  rail() { // three feet on the gallery's studs, posts, two rails: one moulding
    const r = D.tower.gallery.rail * P, hh = D.tower.gallery.railH, feet = [[3.5, 0.5], [2.5, 2.5], [0.5, 3.5]], w = 0.02;
    return { h: hh / H, box: [2.05, 2.05, 3.8, 3.8], sockets: feet, studs: [], solids: [...feet.map(([x, z]) => ({ poly: disc(0.42, 8).map(([a, b]) => [a + x, b + z]), y0: 0, y1: 1 }))], points: arcPoints(r + 2, r - 2, 0, TAU / 4, 0, hh), make(q) {
      const line = (y, t) => K.sweep(range(13, (i) => { const a = w + (TAU / 4 - 2 * w) * i / 12; return [r * Math.cos(a), y, r * Math.sin(a)]; }), { r: t, raw: true, seg: 13, ring: q(8) }), g = [line(hh - 0.9, 0.95), line(hh * 0.52, 0.65), xf(line(1, 1), {})];
      for (const [x, z] of feet) g.push(xf(K.lathe([[0, 2.2], [2.45, 2.2], [2.45, 0], [3.3, 0], [3.3, 2.2], [2.7, 2.8], [0, 2.8]], { seg: q(18) }), { p: [x * P, 0, z * P] }));
      for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU / 4; g.push(xf(K.cyl(0.8, hh - 1, { seg: q(8), open: true }), { p: [r * Math.cos(a), 0.4, r * Math.sin(a)] })); } return K.merge(...g);
    } };
  },
  /** Quarter of the glazed lantern: a dark frame with clear glass in it. */
  pane() {
    const h = D.tower.glass.h, y = h * H, R = RING[2], o = 2 * P, i = R.inner * P;
    return { h, box: [1.02, 1.02, 2.04, 2.04], sockets: R.cells, studs: R.cells, solids: wedge(2, 1.35, 0, TAU / 4, 0, h), points: arcPoints(o, i, 0, TAU / 4, 0, y), make(q) {
      const s = new Soup(), n = q(10); sector(s, { o0: o, i0: i, a0: 0, a1: TAU / 4, h: H, q: n, roof: 0.9 }); sector(s, { o0: o, i0: i, a0: 0, a1: TAU / 4, y0: y - 2.6, h: 2.6, q: n, solid: true }); for (const [x, z] of R.cells) stud(s, x * P, z * P, y, q(14));
      for (const [a0, a1] of [[0, 0.11], [TAU / 8 - 0.05, TAU / 8 + 0.05], [TAU / 4 - 0.11, TAU / 4]]) sector(s, { o0: o - 0.2, i0: o - 2.2, a0, a1, y0: H - 0.2, h: y - H - 2.2, q: 2, solid: true, b: 0.2 }); for (const k of [0.36, 0.68]) sector(s, { o0: o - 0.4, i0: o - 1.9, a0: 0.02, a1: TAU / 4 - 0.02, y0: y * k, h: 1.1, q: n, solid: true, b: 0.2 });
      const g = new Soup(); sector(g, { o0: o - 0.7, i0: o - 1.7, a0: 0.05, a1: TAU / 4 - 0.05, y0: H - 0.4, h: y - H - 2, q: n, solid: true, b: 0.05 }); return { own: s.geo(), clear: g.geo() };
    } };
  },
  roof() { // the bell-shaped lantern roof, eaves wider than the plate it stands on
    const { h, r } = D.tower.roof, R = r * P, y = h * H, line = K.spline([[R, 1.6], [R * 0.74, 4.2], [R * 0.52, 9.6], [P + 0.1, y - 0.3]]);
    return { h, L: 5.5, d: 5.5, sockets: KINDS.round(4, 4).sockets, relief: true, solids: [{ poly: disc(2, 12), y0: 0, y1: h }], studs: cells(2, 2), points: [...rim(R, 0, 12), ...rim(P, y)], make(q) {
      const s = new Soup(); for (const [x, z] of cells(2, 2)) stud(s, x * P, z * P, y, q(14)); for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) tube(s, x * P, z * P, 6.5, q(12));
      const ribs = K.merge(...range(8, (i) => { const a = (i + 0.5) / 8 * TAU; return K.sweep(range(9, (k) => { const [rr, yy] = line(0.02 + 0.95 * k / 8); return [(rr - 0.1) * Math.cos(a), yy + 0.15, (rr - 0.1) * Math.sin(a)]; }), { r: 0.75, raw: true, seg: 9, ring: q(6) }); }));
      return K.merge(K.lathe([[0, 7], [9, 7], [14.5, 2.6], [17.4, 2.4], [17.4, 0], [R - 0.4, 0], [R, 0.4], [R, 1.4], ...line.points(10).map(([a, b]) => [a, b]), [P - 0.2, y], [0, y]], { seg: q(48), crease: 40 }), ribs, s.geo());
    } };
  },
  /** Curved window: a double-height piece of the ring with an opening, a dark frame and glass. */
  arcwin(R, start, h = 6) {
    const p = ringPart(R, R, start, 2, h), o = R * P, i = RING[R].inner * P, a0 = ringCut(R, start), a1 = ringCut(R, start + 2), y = h * H, j = 0.17;
    return { ...p, make(q) {
      const s = new Soup(), k = q(8); sector(s, { o0: o, i0: i, a0, a1, h: 5.4, q: k }); sector(s, { o0: o, i0: i, a0, a1, y0: y - 4.4, h: 4.4, q: k, solid: true }); for (const [u, v, g0, g1] of [[a0, a0 + j, 0, 1], [a1 - j, a1, 1, 0]]) sector(s, { o0: o, i0: i, a0: u, a1: v, y0: 5.2, h: y - 9.4, q: 3, solid: true, b: 0.05 });
      for (const [x, z] of p.studs) stud(s, x * P, z * P, y, q(14)); const f = new Soup(), w = { q: k, solid: true, b: 0.18, gap: 0 }, A = a0 + j - 0.02, Z = a1 - j + 0.02;
      sector(f, { ...w, o0: o + 0.9, i0: o - 3, a0: A, a1: Z, y0: 4.9, h: 1.5 }); sector(f, { ...w, o0: o + 0.9, i0: o - 3, a0: A, a1: Z, y0: y - 5.4, h: 1.5 }); for (const c of [A, (A + Z) / 2 - 0.03, Z - 0.06]) sector(f, { ...w, q: 2, o0: o + 0.6, i0: o - 2.8, a0: c, a1: c + 0.06, y0: 5.6, h: y - 10.4 });
      const g = new Soup(); sector(g, { ...w, o0: o - 0.9, i0: o - 1.9, a0: A, a1: Z, y0: 6, h: y - 11, b: 0.05 }); return { own: s.geo(), rock: f.geo(), clear: g.geo() };
    } };
  },
  arch(d, L) { // one brick high, opening two studs wide
    const w = L * P - 2 * G, e = d * P - 2 * G, y = 3 * H, r = 2 * P / 2;
    return { h: 3, L, d, sockets: cells(L, d).filter(([x]) => Math.abs(x) > 1), studs: cells(L, d), solids: [...[-1, 1].map((k) => ({ poly: rect(1, d).map(([x, z]) => [x + k * (L / 2 - 0.5), z]), y0: 0, y1: 3 })), { poly: rect(L, d), y0: 2.1, y1: 3 }], make(q) {
      const n = q(12), half = range(n + 1, (i) => { const a = Math.PI * i / n; return [r * Math.cos(a), 6.6 * Math.sin(a)]; }), pts = [[w / 2, 0], [w / 2, y], [-w / 2, y], [-w / 2, 0], ...half.reverse()], body = K.extrude(pts, e, { bevel: B, bevelSeg: 1 }), s = new Soup(); for (const [x, z] of cells(L, d)) stud(s, x * P, z * P, y, q(14)); return K.merge(body, s.geo());
    } };
  },
  fence() { const s4 = cells(4, 1); return { h: 3, L: 4, d: 1, sockets: s4, studs: [], solids: [{ poly: rect(4, 0.5), y0: 0, y1: 3 }], make(q) { const s = new Soup(); convex(s, boxPlanes(4 * P - 2 * G, H, P - 2 * G), { hollow: true, roof: 1 }); for (let i = 0; i < 7; i++) { const x = (i - 3) * 4.35; convex(s, [...boxPlanes(2.5, 3 * H - 3 + (i % 2) * 1.6, 1.8, 3, x), fallBoth(x, 3 * H + (i % 2) * 1.6)].slice(0, 6).concat(fallBoth(x, 3 * H - 0.2 + (i % 2) * 1.6)), { b: 0.2 }); } convex(s, boxPlanes(4 * P - 2, 1.5, 1.1, 5.4, 0, -1.2), { b: 0.2 }); return s.geo(); } }; },
  window(d, L, h = 6) { // two studs wide, two bricks high
    const w = L * P - 2 * G, e = P - 2 * G, y = h * H, st = cells(L, 1); return { h, L, d: 1, sockets: st, studs: st, make(q) {
      const s = new Soup(); convex(s, boxPlanes(w, 2.6, e), { hollow: true, roof: 0.7 }); convex(s, boxPlanes(w, 2.2, e, y - 2.2)); for (const k of [-1, 1]) convex(s, boxPlanes(1.8, y - 4.4, e - 0.3, 2.3, k * (w / 2 - 0.9)), { b: 0.1 }); convex(s, boxPlanes(1.3, y - 4.4, 1.6, 2.3, 0, 1.6), { b: 0.2 }); convex(s, boxPlanes(w - 3, 1.3, 1.6, y * 0.54, 0, 1.6), { b: 0.2 }); convex(s, boxPlanes(w + 0.1, 1, 1.6, 2.2, 0, e / 2 + 0.2), { b: 0.3 });
      for (const [x, z] of st) stud(s, x * P, z * P, y, q(14)); const g = new Soup(); convex(g, boxPlanes(w - 3.2, y - 4.4, 0.8, 2.3, 0, 1.4), { b: 0.05 }); return { own: s.geo(), clear: g.geo() };
    } };
  },
  /** Frame with a leaf that turns on its left edge; the leaf is a separate node (see LEAF). */
  door(d, L, h = 9) {
    const w = L * P - 2 * G, e = P - 2 * G, y = h * H, st = cells(L, 1); return { h, L, d: 1, sockets: st, studs: st, make(q) {
      const s = new Soup(); convex(s, boxPlanes(w, 3.4, e), { hollow: true, roof: 0.9, t: 1.2 }); convex(s, boxPlanes(w, 2.2, e, y - 2.2)); for (const k of [-1, 1]) convex(s, boxPlanes(1.6, y - 5.4, e, 3.3, k * (w / 2 - 0.8)), { b: 0.15 }); for (const [x, z] of st) stud(s, x * P, z * P, y, q(14)); return s.geo();
    } };
  },
  bow(d, L, h = d === 4 ? 4 : 1) { // pointed prow, falls away to the keel; points to +x
    const w = d * P / 2 - G, tip = L * P / 2 - G, back = -L * P / 2 + G, y = h * H, plan = (z) => tip - (tip - back - (d === 4 ? P * 0.9 : P * 0.7)) * Math.abs(z / w) ** 2.1;
    const c = cells(L, d).filter(([x, z]) => x * P + 3.4 < plan((Math.abs(z) + 0.4) * P)); return { h, L, d, sockets: c, relief: true, studs: c, solids: [{ poly: [[-L / 2, -d / 2], [L / 2 - (d === 4 ? 2.1 : 1.3), -d / 2], [L / 2 - 0.9, -d / 4], [L / 2, 0], [L / 2 - 0.9, d / 4], [L / 2 - (d === 4 ? 2.1 : 1.3), d / 2], [-L / 2, d / 2]], y0: 0, y1: h }], points: [[back, 0, -w], [back, 0, w], [back, y, -w], [back, y, w], [tip, y, 0], [tip - 3, 0, 0]], make(q) {
      const n = q(10), out = [[back, -w], ...range(2 * n + 1, (i) => { const z = w * (i / n - 1); return [plan(z), z]; }), [back, w]], rake = (yy) => (d === 4 ? 3 : 1) * Math.max(0, 1 - yy / y) ** 1.6;
      const body = K.mould(out, [[-1.4, y - 1.4], [-1.4, 0], [-B, 0], [0, B], [0, y - B], [-B, y]], { crease: 30 }); K.warp(body, ([x, yy, z]) => [x > back + 3 ? x - rake(yy) * (x - back) / (tip - back) : x, yy, z], 38); const s = new Soup(); for (const [x, z] of c) stud(s, x * P, z * P, y, q(14)); return K.merge(body, s.geo());
    } };
  },
  /** Half of a ball joint: sits on the sea, carries the boat. */
  ball() { const base = KINDS.round(2, 2, 1, false); return { ...base, studs: [], joint: 'ball', make(q) { return K.merge(base.make(q), xf(K.cyl(2, 1.6, { seg: q(16) }), { p: [0, H - 0.1, 0] }), xf(K.ball(2.6, q(20)), { p: [0, H + 1.9, 0] })); } }; },
  keel(d = 2, L = 6) { // the boat's bottom: one long plate with a pointed nose and the cup for the ball
    const x = L * P / 2 - G, z = P - G, c = 0.7071, nose = [1, -1].map((k) => [c, 0, k * c, c * (x - 0.6 * P) + c * z]), planes = [...boxPlanes(2 * x, H, 2 * z), ...nose], st = cells(L, d).filter(([a]) => a < L / 2 - 1);
    return { h: 1, L, d, grip: 'ball', sockets: [], studs: st, solids: [{ poly: [[-L / 2, -1], [L / 2 - 0.7, -1], [L / 2, -0.3], [L / 2, 0.3], [L / 2 - 0.7, 1], [-L / 2, 1]], y0: 0, y1: 1 }], planes, make(q) { const s = new Soup(); convex(s, planes, { hollow: true, roof: 0.6 }); tube(s, 0, 0, H - 0.5, q(20), 4, 2.75); for (const k of [-2, -1, 1, 2]) tube(s, k * P, 0, H - 0.5, q(12)); for (const [a, e] of st) stud(s, a * P, e * P, H, q(14)); return s.geo(); } };
  },
  /** Turntable: a pin that the lens spins on. */
  turn() { const base = KINDS.round(2, 2, 1, false); return { ...base, joint: 'pin', make(q) { return K.merge(base.make(q), xf(K.lathe([[0, 0], [5.4, 0], [5.4, 0.5], [2.3, 0.5], [2.3, 4.4], [1.9, 4.8], [0, 4.8]], { seg: q(24) }), { p: [0, H - 0.05, 0] })); } }; },
  lens() { // a small Fresnel lens: ribbed barrel, a bull's-eye front and back, a dark cap and foot
    const y = 6.6 * H; return { h: 6.6, L: 2, d: 2, grip: 'pin', sockets: [], studs: [], solids: [{ poly: disc(1, 12), y0: 0.2, y1: 6.6 }], points: [...rim(7.4, 0), ...rim(7.4, y)], make(q) {
      const ribs = range(15, (i) => [5.9 + (i % 2 ? 0.55 : 0), 2.6 + i * (y - 5.6) / 14]), body = K.lathe([[0, 2.4], [5.9, 2.4], ...ribs, [5.9, y - 2.8], [0, y - 2.8]], { seg: q(28), crease: 20 });
      const eye = K.lathe([[0, 0], [6.3, 0], [6.3, 1], [5.4, 1.5], [5.3, 1], [4.2, 1.9], [4.1, 1.3], [2.8, 2.3], [2.7, 1.8], [1.4, 2.7], [0, 2.9]], { seg: q(28), crease: 25 }), foot = K.lathe([[0, 5.2], [2.5, 5.2], [2.5, 0.6], [7.2, 0.6], [7.4, 0.8], [7.4, 2.2], [7, 2.6], [0, 2.6]], { seg: q(28) }), cap = xf(K.lathe([[0, 0], [7.2, 0], [7.4, 0.3], [7.4, 1.5], [6.6, 2.2], [3, 3], [0, 3]], { seg: q(28) }), { p: [0, y - 3, 0] });
      const f = [0, 1].map((k) => xf(eye.clone(), { r: [90, k * 180, 0] })).map((g, k) => xf(g, { p: [0, y / 2, (k ? -1 : 1) * 4.6] })), bars = [-1, 1].map((k) => xf(K.box(0.9, y - 4, 2, 0.2, 1), { p: [k * 6.5, y / 2, 0] })); return { own: K.merge(foot, cap, ...bars), lamp: K.merge(body, ...f) };
    } };
  },
  finial() { return { h: 2.4, L: 1, d: 1, sockets: [[0, 0]], studs: [], solids: [{ poly: disc(0.5, 10), y0: 0, y1: 2.4 }], points: [...rim(2.6, 0), ...rim(3.9, 4.6), [0, 8.9, 0]], make(q) { return K.merge(K.lathe([[0, 1.9], [2.42, 1.9], [2.42, 0], [3.2, 0], [3.3, 1], [2.4, 1.6], ...range(9, (i) => { const a = -0.95 + i * (Math.PI / 2 + 0.95) / 8; return [3.9 * Math.cos(a), 4.6 + 3.9 * Math.sin(a)]; })], { seg: q(24), crease: 40 }), xf(K.cyl(0.6, 1.2, { seg: q(10), bevel: 0.2 }), { p: [0, 7.8, 0] })); } }; },
  gull() { // one moulding on a single stud: body, folded wings, beak
    return { h: 4.4, L: 1, d: 1, sockets: [[0, 0]], studs: [], solids: [{ poly: disc(0.45, 8), y0: 0, y1: 4.4 }], points: [...rim(2.8, 0, 6), [0, 7, -9], [0, 14, 4], [3, 8, 0], [-3, 8, 0]], make(q) {
      const ell = (z, y, rx, ry, n = 14) => range(q(n), (i) => { const a = i / q(n) * TAU; return [rx * Math.cos(a), y + ry * Math.sin(a), z]; }), body = K.loft([ell(-10, 8.2, 0.25, 0.2), ell(-7, 7.9, 1.3, 1), ell(-3, 7.2, 3, 2.7), ell(0.5, 7.2, 3.4, 3.4), ell(3.4, 8.8, 2.6, 3), ell(4.8, 11, 2, 2.2), ell(6, 12, 1.9, 1.9), ell(7.4, 12, 0.7, 0.7)], { n: q(24) });
      const wing = [-1, 1].map((k) => K.loft([[-9.6, 8.7, 0.2, 0.3], [-6, 8.5, 0.6, 1.4], [-1, 8.4, 0.9, 2.3], [2.4, 8.4, 0.5, 1.7], [3.6, 8.8, 0.1, 0.3]].map(([z, y, a, b]) => range(q(10), (i) => { const t = i / q(10) * TAU, c = 1 - Math.abs(z + 1) / 13; return [k * (3.2 * c + a * Math.cos(t)), y + b * Math.sin(t), z]; })), { n: q(16) }));
      const foot = K.lathe([[0, 1.9], [2.42, 1.9], [2.42, 0], [3.2, 0], [3.2, 1.8], [2.4, 2.4], [0.9, 2.8], [0.8, 5], [0, 5]], { seg: q(16) }), beak = xf(K.lathe([[0.75, 0], [0.55, 1.6], [0, 3]], { seg: q(10) }), { r: [100, 0, 0], p: [0, 11.8, 7.2] }), eyes = [-1, 1].map((k) => xf(K.ball(0.38, 8), { p: [k * 1.65, 12.5, 6.3] })); return { own: body, stone: K.merge(...wing), yellow: K.merge(beak, foot), rock: K.merge(...eyes) };
    } };
  },
  tuft() { return { h: 3.4, L: 1, d: 1, sockets: [[0, 0]], studs: [], solids: [{ poly: disc(0.42, 8), y0: 0, y1: 1 }], points: [...rim(3, 0, 6), [3.4, 10, 0], [-3.4, 9, 0], [0, 10, 3.4], [0, 9, -3.4]], make(q) { const blades = range(7, (i) => { const a = i / 7 * TAU, r = i % 2 ? 3.3 : 2.5, h = 8 + (i * 5 % 4) * 1.1; return K.sweep([[Math.cos(a) * 1.4, 1.8, Math.sin(a) * 1.4], [Math.cos(a) * 1.9, h * 0.6, Math.sin(a) * 1.9], [Math.cos(a) * r, h, Math.sin(a) * r]], { r: (t) => 0.95 * (1 - t * 0.75), seg: q(6), ring: q(6) }); }); return K.merge(K.lathe([[0, 1.9], [2.42, 1.9], [2.42, 0], [3.3, 0], [3.3, 1.7], [2.6, 2.5], [0, 2.5]], { seg: q(16) }), ...blades); } }; },
  flag() { const y = 10 * H; return { h: 10, L: 1, d: 1, sockets: [[0, 0]], studs: [], solids: [{ poly: disc(0.42, 8), y0: 0, y1: 10 }], points: [...rim(3, 0, 6), [0, y, 0], [-12, y, 0]], make(q) { return { wood: K.merge(K.lathe([[0, 1.9], [2.42, 1.9], [2.42, 0], [3.3, 0], [3.3, 1.6], [1.5, 3], [1.4, y - 1], [0.9, y], [0, y]], { seg: q(14) })), own: xf(K.extrude([[-1, y - 1.4], [-12.6, y - 6.4], [-1, y - 12]], 1, { bevel: 0.25, bevelSeg: 1 }), {}) }; } }; },
  /** Curling wave crest on two studs. */
  wave() { return { h: 2.6, L: 2, d: 1, sockets: cells(2, 1), studs: [], solids: [{ poly: rect(2, 1), y0: 0, y1: 1 }], points: [[-7.9, 0, -3.9], [7.9, 0, -3.9], [-7.9, 0, 3.9], [7.9, 0, 3.9], [-6, 8.2, 0], [6, 8.2, 0]], make(q) { const s = new Soup(); convex(s, boxPlanes(2 * P - 2 * G, H, P - 2 * G), { hollow: true, roof: 0.9 }); const crest = K.extrude(K.spline([[-3.7, 2.6], [-2.6, 5.2], [0.6, 8], [3.6, 7.2], [4, 5.4], [2.7, 6], [1.4, 5], [1.6, 3.2], [3.6, 2.6]]).points(q(22)), 2 * P - 1.4, { bevel: 0.4, bevelSeg: 1, crease: 40 }); return K.merge(s.geo(), xf(crest, { r: [0, -90, 0] })); } }; },
};
/** Sloping half-space falling along dir ([x, z]) from (a, ya) to (b, yb). */
function fall([dx, dz], a, ya, b, yb) { const n = unit([dx * (ya - yb), b - a, dz * (ya - yb)]); return [...n, n[0] * dx * a + n[2] * dz * a + n[1] * ya]; }
const fallBoth = (x, y) => [1, -1].map((k) => { const n = unit([k, 1.1, 0]); return [...n, n[0] * x + n[1] * y]; });
const arcPoints = (r1, r0, a0, a1, y0, y1) => [y0, y1].flatMap((y) => [...range(6, (i) => { const a = a0 + (a1 - a0) * i / 5; return [r1 * Math.cos(a), y, r1 * Math.sin(a)]; }), ...[a0, a1].map((a) => [r0 * Math.cos(a), y, r0 * Math.sin(a)])]);
/** One piece of a ring that carries `count` studs from stud `start` on; R0 below, R1 above (a flare when they differ). */
function ringPart(R0, R1, start, count, h) {
  const a0 = ringCut(R0, start), a1 = ringCut(R0, start + count), i0 = RING[R0].inner, i1 = RING[R1].inner, n = RING[R0].cells.length, sock = range(count, (i) => ringCell(R0, start + i)), tops = R0 === R1 ? sock : range(count / n * RING[R1].cells.length, (i) => ringCell(R1, start / n * RING[R1].cells.length + i)), big = Math.max(R0, R1);
  const solids = R0 === R1 ? wedge(R0, i0, a0, a1, 0, h) : range(3, (k) => { const f = (k + 0.5) / 3, m = (a, b) => a + (b - a) * f; return wedge(m(R0, R1), m(i0, i1), a0, a1, h * k / 3, h * (k + 1) / 3); }).flat();
  return { h, sockets: sock, studs: tops, relief: true, solids, points: [...arcPoints(R0 * P, i0 * P, a0, a1, 0, 0), ...arcPoints(R1 * P, i1 * P, a0, a1, h * H, h * H)], arc: [big, Math.min(i0, i1), a0, a1], make(q) {
    const s = new Soup(); sector(s, { o0: R0 * P, i0: i0 * P, o1: R1 * P, i1: i1 * P, a0, a1, h: h * H, q: q(Math.max(4, Math.round((a1 - a0) / TAU * 72))), roof: 1.4 });
    for (let i = 1; i < count; i++) { const [p, r] = [sock[i - 1], sock[i]], x = (p[0] + r[0]) / 2 * P, z = (p[1] + r[1]) / 2 * P; tube(s, x, z, h * H * (R0 === R1 ? 1 : 0.4) - 1.2, q(8), 1.5, 0); } for (const [x, z] of tops) stud(s, x * P, z * P, h * H, q(14)); return s.geo();
  } };
}

/** The door's leaf: hinge at x = 0, hangs towards +x, underside at LEAF[1] above the frame's. */
export const LEAF = [-P + G + 1.8, 3.65, 0.6];
export function leaf(q) { const w = 2 * P - 2 * G - 3.6, y = 9 * H - 6.1, s = new Soup(); convex(s, boxPlanes(w, y, 1.6, 0, w / 2), { b: 0.25 }); for (let i = 0; i < 4; i++) convex(s, boxPlanes(w / 4 - 0.35, y - 1.2, 0.5, 0.6, w / 8 + i * w / 4, 1), { b: 0.18 }); for (const k of [0.2, 0.78]) convex(s, boxPlanes(w - 2, 1.5, 0.7, y * k, w / 2 - 0.6, 1.5), { b: 0.2 }); return { wood: s.geo(), yellow: K.merge(xf(K.ball(0.95, q(12)), { p: [w - 1.6, y * 0.48, 2.3] }), xf(K.ball(0.95, q(12)), { p: [w - 1.6, y * 0.48, -1.5] })) }; }

// ------------------------------------------------------------------ registry
const made = new Map();
export function T(name) {
  let t = made.get(name); if (t) return t; const [kind, ...rest] = name.split(' '), args = rest.flatMap((a) => (/^\d+x\d+$/.test(a) ? a.split('x').map(Number) : [Number(a)])); if (!KINDS[kind]) throw new Error(`no such brick: ${name}`);
  t = { name, kind, ...KINDS[kind](...args) }; const full = [{ poly: rect(t.L ?? 1, t.d ?? 1), y0: 0, y1: t.h }]; t.solids ??= full;
  if (!t.points) { const w = t.L * P / 2 - G, d = t.d * P / 2 - G, y = t.h * H; t.points = t.planes ? uniq(convex(new Soup(), t.planes)) : [0, y].flatMap((yy) => [[-w, yy, -d], [w, yy, -d], [w, yy, d], [-w, yy, d]]); }
  // what it stands on upside down: the tops of the outermost studs
  t.tips = t.studs.flatMap(([x, z]) => [[-1.8, 0], [1.8, 0], [0, -1.8], [0, 1.8]].map(([a, b]) => [x * P + a, t.h * H + S.studH, z * P + b]));
  const lo = [Infinity, 0, Infinity], hi = [-Infinity, 0, -Infinity]; for (const p of t.points) for (const k of [0, 1, 2]) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } if (t.studs.length) hi[1] = Math.max(hi[1], t.h * H + S.studH); t.lo = lo; t.hi = hi;
  made.set(name, t); return t;
}
const uniq = (l) => { const m = new Map(); for (const p of l) m.set(p.map((v) => Math.round(v * 20)).join(), p); return [...m.values()]; };
/** Geometry by colour key ('own' = the colour of the brick), shared by every brick of that type. q scales segment counts. */
export function geometry(name, q) { const g = T(name).make(q), out = g.isBufferGeometry ? { own: g } : g; for (const k of Object.keys(out)) out[k] = K.boxUV(out[k], 46); return out; }
/** Quarter turns: x and z of a point of the brick after turning r times. */
export const turn = ([x, z], r) => [[x, z], [z, -x], [-x, -z], [-z, x]][((r % 4) + 4) % 4];
