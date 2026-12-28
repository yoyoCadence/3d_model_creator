// Pressed tin: a shell drawn from stations, cut open, beaded and rolled at the edges. Also gears, tabs and hollow tubes.
import * as K from '../../kit/index.js';
const { TAU, range, clamp, merge, xf } = K;

/** A pressed form: rows [y, half width, half depth, squareness] bottom to top. Evenly spaced along the profile, so a print wraps without stretching. */
export function form(rows) {
  const L = [0]; for (let i = 1; i < rows.length; i++) L.push(L[i - 1] + Math.hypot(rows[i][0] - rows[i - 1][0], rows[i][1] - rows[i - 1][1]));
  const len = L[L.length - 1], at = K.table(rows.map((r, i) => [L[i], ...r])), y0 = rows[0][0], cache = new Map(), seen = new Map();
  const tAt = (y) => { const k = Math.round(y * 1e4); let t = seen.get(k); if (t === undefined) seen.set(k, t = find(y)); return t; }, find = (y) => { let a = 0, b = len; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (at(m)[0] < y) a = m; else b = m; } return (a + b) / 2 / len; };
  /** Quarter lengths of the ring at t: s (mm from the middle of the front) -> [x, z]. */
  const ring = (t) => {
    const key = Math.round(t * 4e4); if (cache.has(key)) return cache.get(key); const [y, a, b, e] = at(key / 4e4 * len), n = 56, P = range(n + 1, (i) => { const q = i / n * Math.PI / 2; return [a * Math.sin(q) ** (2 / e), b * Math.cos(q) ** (2 / e)]; }), D = [0]; for (let i = 1; i <= n; i++) D.push(D[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const Q = D[n], f = (s) => { let u = Math.abs(s); const back = u > Q; if (back) u = Math.max(0, 2 * Q - u); let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (D[m] <= u) lo = m; else hi = m; } const k = D[hi] > D[lo] ? (u - D[lo]) / (D[hi] - D[lo]) : 0, x = P[lo][0] + (P[hi][0] - P[lo][0]) * k, z = P[lo][1] + (P[hi][1] - P[lo][1]) * k; return [s < 0 ? -x : x, back ? -z : z]; }; const o = { y, a, b, e, quarter: Q, f }; cache.set(key, o); return o;
  };
  /** Point on the form. s: mm along the ring from the middle of the front (or of the back, with back = true), counted on the ring at height yRef. */
  const point = (s, y) => { const g = ring(tAt(y)), [x, z] = g.f(s); return [x, y, z]; };
  const normal = (s, y) => { const e = 0.35, a = point(s - e, y), b = point(s + e, y), c = point(s, y - e), d = point(s, y + e), u = b.map((v, k) => v - a[k]), v = d.map((q, k) => q - c[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return n.map((q) => q / l); };
  /** Point lifted h mm off the form. */
  const off = (s, y, h) => { const p = point(s, y), n = normal(s, y); return p.map((v, k) => v + n[k] * h); };
  /** s on the front where x has a given value. */
  const sAt = (x, y) => { let a = 0, b = ring(tAt(y)).quarter; const w = Math.abs(x); for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (point(m, y)[0] < w) a = m; else b = m; } return Math.sign(x) * (a + b) / 2; };
  return { rows, len, at, tAt, ring, point, normal, off, sAt, y0 };
}

/**
 * Half a form as a solid sheet of tin: front (z > 0) or back. ns, nt: grid; t: thickness; emboss(s, y) in mm; holes: [[s0, s1, y0, y1]] (grid lines
 * are pulled onto their edges); lap: how far the sheet runs past the seam. uv: u across the half from its right-hand edge as printed, v up.
 */
export function half(F, { back = false, ns = 60, nt = 50, t = 0.6, emboss = null, holes = [], lap = 0, rowsAt = [], colsAt = [] } = {}) {
  const snap = (list, marks) => { for (const m of marks) { let k = 0; list.forEach((v, i) => { if (Math.abs(v - m) < Math.abs(list[k] - m)) k = i; }); if (k > 0 && k < list.length - 1) list[k] = m; } return list; };
  const extra = (list, more) => { const out = list.filter((v, i) => i === 0 || i === list.length - 1 || !more.some((x) => Math.abs(x - v) < 0.004)); return [...out, ...more].sort((a, b) => a - b); }; // finer rows where a bead needs them
  const q = F.ring(F.tAt(holes[0] ? (holes[0][2] + holes[0][3]) / 2 : 90)).quarter, U = snap(extra(range(ns + 1, (i) => -1 + 2 * i / ns), colsAt.map((x) => x / q)), holes.flatMap((h) => [h[0] / q, h[1] / q])), T = snap(extra(range(nt + 1, (i) => i / nt), rowsAt.map((y) => F.tAt(y))), holes.flatMap((h) => [F.tAt(h[2]), F.tAt(h[3])]));
  const cut = (i, j) => holes.some((h) => { const s = (U[i] + U[i + 1]) / 2 * q, y = (T[j] + T[j + 1]) / 2; return s > h[0] && s < h[1] && y > F.tAt(h[2]) && y < F.tAt(h[3]); });
  const P = T.map((tt) => { const g = F.ring(tt); return U.map((u) => { const [x, z] = g.f(u * (g.quarter + lap)); return back ? [-x, g.y, -z] : [x, g.y, z]; }); }), H = T.length, W = U.length;
  const nor = P.map((row, j) => row.map((_, i) => { const a = P[j][Math.max(0, i - 1)], b = P[j][Math.min(W - 1, i + 1)], c = P[Math.max(0, j - 1)][i], d = P[Math.min(H - 1, j + 1)][i], u = b.map((v, k) => v - a[k]), v = d.map((z, k) => z - c[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return n.map((z) => z / l); }));
  const O = P.map((row, j) => row.map((p, i) => { const g = F.ring(T[j]), h = emboss ? emboss(U[i] * g.quarter, g.y) : 0; return p.map((v, k) => v + nor[j][i][k] * h); })), I = O.map((row, j) => row.map((p, i) => p.map((v, k) => v - nor[j][i][k] * t)));
  return sheetSolid(O, I, U.map((u) => (u + 1) / 2), T, cut);
}
/** Two skins and every edge between them, leaving out the cut cells. rows[j][i], j up, i along. */
export function sheetSolid(O, I, us, vs, cut = () => false) {
  const H = O.length, W = O[0].length, sub = (skin, flip) => { const g = K.grid(skin, { flip, uv: (a, b) => [us[Math.round(b * (W - 1))], vs[Math.round(a * (H - 1))]] }), idx = []; const src = g.index.array; for (let j = 0, c = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++, c += 6) if (!cut(i, j)) idx.push(...src.slice(c, c + 6)); g.setIndex(idx); return g; };
  const parts = [sub(O, true), sub(I, false)], pos = [], open = (i, j) => i < 0 || j < 0 || i >= W - 1 || j >= H - 1 || cut(i, j);
  const wall = (a, b, c, d) => pos.push(a, b, c, a, c, d);
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { if (cut(i, j)) continue; const A = [O[j][i], O[j][i + 1], O[j + 1][i + 1], O[j + 1][i]], B = [I[j][i], I[j][i + 1], I[j + 1][i + 1], I[j + 1][i]]; [[i, j - 1], [i + 1, j], [i, j + 1], [i - 1, j]].forEach(([x, y], k) => { if (open(x, y)) { const n = (k + 1) % 4; wall(A[k], B[k], B[n], A[n]); } }); }
  if (pos.length) { const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute(pos.flat(), 3)); g.computeVertexNormals(); const uv = new Float32Array(pos.length * 2).fill(0.002); g.setAttribute('uv', new K.THREE.BufferAttribute(uv, 2)); parts.push(g); }
  return merge(...parts);
}
/** Bead or rolled edge along a line of points. */
export const roll = (pts, r = 0.9, { closed = false, seg = null, ring = 8 } = {}) => K.sweep(pts, { r, closed, raw: true, seg: seg ?? pts.length, ring });

/** Hollow tube with rolled ends along a path; r(t) is the outer radius. */
export function tube(path, r, wall, { seg = 90, ring = 28, ends = [0.7, 0.7] } = {}) {
  const outer = K.sweep(path, { r, seg, ring, caps: false }), inner = K.sweep(path, { r: (t) => r(t) - wall, seg, ring, caps: false }), i = inner.index.array, n = inner.attributes.normal.array; for (let q = 0; q < i.length; q += 3) [i[q + 1], i[q + 2]] = [i[q + 2], i[q + 1]]; for (let q = 0; q < n.length; q++) n[q] = -n[q];
  const p = outer.attributes.position, W = ring + 1, line = (k, src) => range(ring, (j) => { const a = k * W + j; return [src.getX(a), src.getY(a), src.getZ(a)]; }), mid = (a, b) => a.map((v, j) => v.map((x, c) => (x + b[j][c]) / 2)), rows = p.count / W;
  return { skin: merge(outer, inner), beads: ends[0] || ends[1] ? merge(...[0, rows - 1].map((k, e) => ends[e] ? roll(mid(line(k, p), line(k, inner.attributes.position)), ends[e], { closed: true, ring: 8 }) : null).filter(Boolean)) : null, end: (k) => line(k ? rows - 1 : 0, p) };
}

// ---------------------------------------------------------------- gears
/** Involute outline, 20 degree pressure angle. phase: angle of the middle of the first tooth. */
export function gearPts(z, m, { phase = 0, play = 0.05, tip = 1, root = 1.2, fl = 4 } = {}) {
  const rp = z * m / 2, rb = rp * Math.cos(20 * K.RAD), ra = rp + m * tip, rf = rp - m * root, inv = (r) => { const q = Math.sqrt(Math.max(0, (r / rb) ** 2 - 1)); return q - Math.atan(q); }, halfAt = (r) => Math.max(0.12 * m / r, Math.PI / 2 / z - play / rp + inv(rp) - inv(Math.max(r, rb)));
  const rs = [rf, ...range(fl, (i) => K.lerp(Math.max(rb, rf + 0.05), ra, i / (fl - 1)))], out = []; for (let k = 0; k < z; k++) { const c = phase + TAU * k / z; for (const r of rs) out.push([r * Math.cos(c - halfAt(r)), r * Math.sin(c - halfAt(r))]); for (const r of rs.slice().reverse()) out.push([r * Math.cos(c + halfAt(r)), r * Math.sin(c + halfAt(r))]); }
  return out;
}
/** Phase that makes gear 2 mesh with gear 1 (phase p1); beta: direction from centre 1 to centre 2. */
export const meshPhase = (z1, p1, z2, beta) => beta + Math.PI - TAU / z2 * (0.5 - z1 * (beta - p1) / TAU);
/** Wheel cut from sheet brass with crossings. */
export function wheel(z, m, h, { phase = 0, bore = 1, arms = 5, hub = 3.4 } = {}) {
  const rf = z * m / 2 - 1.2 * m, r1 = rf - Math.max(1.2, m * 1.6), holes = [K.circlePts(bore, 20)], w = 1.5;
  if (arms && r1 - hub > 2) for (let k = 0; k < arms; k++) { const a0 = TAU * k / arms, a1 = TAU * (k + 1) / arms, arc = (r, a, b, n) => range(n, (i) => { const q = K.lerp(a, b, i / (n - 1)); return [r * Math.cos(q), r * Math.sin(q)]; }), d = (r) => Math.asin(Math.min(0.9, w / 2 / r)); holes.push(K.roundPoly([...arc(r1, a0 + d(r1), a1 - d(r1), 9), ...arc(hub, a1 - d(hub), a0 + d(hub), 4)], 0.5, 2)); }
  return K.extrude(gearPts(z, m, { phase }), h, { holes, bevel: 0.14, bevelSeg: 1 });
}
/** Contrate wheel: teeth stand on the face, towards +z, tips at z = m. The disc is behind them. */
export function crownWheel(z, m, w, { phase = 0, bore = 1, disc = 1 } = {}) {
  const rp = z * m / 2, r0 = rp - w / 2, r1 = rp + w / 2, a = Math.PI * m / 4 - 0.05, k = Math.tan(20 * K.RAD), g = [];
  for (let i = 0; i < z; i++) { const c = phase + TAU * i / z, at = (r, x, y) => { const s = x * r / rp; return [r * Math.cos(c) - s * Math.sin(c), r * Math.sin(c) + s * Math.cos(c), y]; }, sec = (r) => [at(r, -a - 1.2 * m * k, -1.2 * m), at(r, a + 1.2 * m * k, -1.2 * m), at(r, a - m * k * 0.9, m * 0.9), at(r, -a + m * k * 0.9, m * 0.9)]; g.push(K.soften(K.loft([sec(r0), sec(r1)], { linear: true }), 20)); }
  return merge(xf(K.extrude(K.circlePts(r1, 64), disc, { bevel: 0.15, holes: [K.circlePts(bore, 16), ...range(4, (i) => K.circlePts(1.7, 14, 4.6 * Math.cos(TAU * i / 4 + 0.4), 4.6 * Math.sin(TAU * i / 4 + 0.4)))] }), { p: [0, 0, -1.2 * m - disc / 2 + 0.02] }), ...g);
}
/** Ratchet: every tooth rises slowly with the angle and drops straight. */
export const ratchetPts = (z, r0, r1) => range(z * 4, (i) => { const k = Math.floor(i / 4), u = (i % 4) / 3, a = TAU * (k + 0.01 + u * 0.98) / z, r = K.lerp(r1, r0, u); return [r * Math.cos(a), r * Math.sin(a)]; });
/** Star (escape) wheel with leaning pointed teeth. */
export const starPts = (z, r0, r1) => range(z, (k) => { const a = TAU * k / z, p = (r, q) => [r * Math.cos(a + q), r * Math.sin(a + q)]; return [p(r0, 0), p(r1, 0.10), p(r1, 0.16), p(r0, TAU / z * 0.72)]; }).flat();
export { clamp };
