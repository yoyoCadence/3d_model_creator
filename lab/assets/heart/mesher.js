// Solid from a distance field, meshed once on one grid (surface nets), then sliced by curved sheets. The cut faces are drawn on the sheets
// themselves, so they are crisp and the pieces close without a gap.
import * as K from '../../kit/index.js';
const { THREE } = K, { ceil, round, abs, max, min, hypot } = Math;
/** f(x, y, z) -> { pos, nor, idx }. Only blocks near the skin are read point by point. */
export function nets(f, box, cell) {
  const [nx, ny, nz] = box.map(([a, b]) => ceil((b - a) / cell) + 1), o = box.map(([a]) => a), at = (i, j, k) => i + nx * (j + ny * k), F = new Float32Array(nx * ny * nz), B = 4, reach = B * cell * 0.87 * 1.25 + 0.5;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = f(o[0] + (i + 1.5) * cell, o[1] + (j + 1.5) * cell, o[2] + (k + 1.5) * cell), far = abs(c) > reach;
    for (let r = k; r < min(nz, k + B); r++) for (let q = j; q < min(ny, j + B); q++) for (let p = i; p < min(nx, i + B); p++) F[at(p, q, r)] = far ? c : f(o[0] + p * cell, o[1] + q * cell, o[2] + r * cell);
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], idx = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8), at8 = new Int32Array(8), step = [1, nx, nx * ny], last = [nx - 1, ny - 1, nz - 1];
  const grad = (i, j, k, d) => { const q = [i, j, k][d], m = at(i, j, k); return (F[q < last[d] ? m + step[d] : m] - F[q > 0 ? m - step[d] : m]) / ((q < last[d]) + (q > 0)); };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let s = 0; for (let q = 0; q < 8; q++) { c[q] = F[at8[q] = at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) s++; } if (!s || s === 8) continue;
    const a = [0, 0, 0]; let m = 0; for (const [p, q] of E) if (c[p] < 0 !== c[q] < 0) { const t = c[p] / (c[p] - c[q]); for (let d = 0; d < 3; d++) { const u = (p >> d) & 1; a[d] += u + (((q >> d) & 1) - u) * t; } m++; }
    for (let d = 0; d < 3; d++) a[d] /= m; const n = [0, 0, 0]; for (let q = 0; q < 8; q++) { const w = (q & 1 ? a[0] : 1 - a[0]) * ((q >> 1) & 1 ? a[1] : 1 - a[1]) * (q >> 2 ? a[2] : 1 - a[2]); for (let d = 0; d < 3; d++) n[d] += w * grad(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2), d); } const l = hypot(...n) || 1;
    id[at(i, j, k)] = pos.length / 3; pos.push(o[0] + (i + a[0]) * cell, o[1] + (j + a[1]) * cell, o[2] + (k + a[2]) * cell); nor.push(n[0] / l, n[1] / l, n[2] / l);
  }
  const quad = (a, b, e, d, fl) => { if (a < 0 || b < 0 || e < 0 || d < 0) return; const L = (p, q) => (pos[3 * p] - pos[3 * q]) ** 2 + (pos[3 * p + 1] - pos[3 * q + 1]) ** 2 + (pos[3 * p + 2] - pos[3 * q + 2]) ** 2, T = L(a, e) <= L(b, d) ? [[a, b, e], [a, e, d]] : [[a, b, d], [b, e, d]]; for (const [x, y, z] of T) fl ? idx.push(x, z, y) : idx.push(x, y, z); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const m = at(i, j, k), v = F[m] < 0;
    if (v !== F[m + 1] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[m], id[at(i, j - 1, k)], !v);
    if (v !== F[m + nx] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[m], id[at(i, j, k - 1)], !v);
    if (v !== F[m + nx * ny] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[m], id[at(i - 1, j, k)], !v);
  }
  return { pos, nor, idx };
}
const V = (M, i) => [M.pos[3 * i], M.pos[3 * i + 1], M.pos[3 * i + 2], M.nor[3 * i], M.nor[3 * i + 1], M.nor[3 * i + 2]], mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
/** Splits a triangle soup by g < 0. Triangles across the sheet are cut on it. T: [[v, v, v], …] with v = [x, y, z, nx, ny, nz]. */
export function split(T, g) {
  const lo = [], hi = [], seen = new Map(), at = (v) => { let d = seen.get(v); if (d === undefined) seen.set(v, d = g(v[0], v[1], v[2])); return d; }; for (const t of T) { const d = t.map(at), n = d.filter((x) => x < 0).length; if (n === 3) lo.push(t); else if (!n) hi.push(t); else for (const [side, out] of [[(x) => x < 0, lo], [(x) => x >= 0, hi]]) { const P = []; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if (side(d[i])) P.push(t[i]); if (side(d[i]) !== side(d[j])) P.push(mix(t[i], t[j], d[i] / (d[i] - d[j]))); } for (let i = 1; i + 1 < P.length; i++) out.push([P[0], P[i], P[i + 1]]); } }
  return [lo, hi];
}
export const triangles = (M) => { const o = [], P = Array.from({ length: M.pos.length / 3 }, (_, i) => V(M, i)); for (let i = 0; i < M.idx.length; i += 3) o.push([P[M.idx[i]], P[M.idx[i + 1]], P[M.idx[i + 2]]]); return o; };
/** The part of a sheet S(a, b) -> [x, y, z] where inside(x, y, z) < 0, as triangles facing up (dir = 1) or down. Marching squares. */
export function cap(S, inside, [a0, a1], [b0, b1], cell, dir = 1) {
  const na = ceil((a1 - a0) / cell), nb = ceil((b1 - b0) / cell), P = [], out = [], e = 0.05;
  for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) { const a = a0 + i * cell, b = b0 + j * cell, p = S(a, b); P.push({ a, b, p, d: inside(...p) }); }
  const memo = new Map(), full = (q) => { const key = `${q.a.toFixed(4)},${q.b.toFixed(4)}`; let v = memo.get(key); if (v) return v; const p = S(q.a, q.b), u = S(q.a + e, q.b), w = S(q.a, q.b + e), x = [0, 1, 2].map((k) => u[k] - p[k]), y = [0, 1, 2].map((k) => w[k] - p[k]), n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = hypot(...n) || 1; memo.set(key, v = [...p, ...n.map((c) => c / l * dir)]); return v; };
  const cross = (u, v) => { let lo = u, hi = v; if (u.d >= 0) [lo, hi] = [v, u]; let q = lo; for (let s = 0; s < 4; s++) { const t = min(0.95, max(0.05, lo.d / (lo.d - hi.d))), a = lo.a + (hi.a - lo.a) * t, b = lo.b + (hi.b - lo.b) * t; q = { a, b, d: inside(...S(a, b)) }; if (abs(q.d) < 0.02) break; if (q.d < 0) lo = q; else hi = q; } return q; };
  const square = (c, deep = 0) => { const z = c.map((q) => q.p), wide_ = max(...[0, 1, 2].map((k) => max(...z.map((q) => q[k])) - min(...z.map((q) => q[k])))); if (wide_ > cell * 1.7 && deep < 4) { const at = (u, v) => { const a = c[0].a + (c[1].a - c[0].a) * u, b = c[0].b + (c[3].b - c[0].b) * v, p = S(a, b); return { a, b, p, d: inside(...p) }; }, g = [0, 0.5, 1].map((v) => [0, 0.5, 1].map((u) => at(u, v))); for (const j of [0, 1]) for (const i of [0, 1]) square([g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]], deep + 1); return; } if (c.every((q) => q.d >= 0)) return; const R = []; for (let k = 0; k < 4; k++) { const u = c[k], v = c[(k + 1) % 4]; if (u.d < 0) R.push(u); if (u.d < 0 !== v.d < 0) { const key = `x${(u.a + v.a).toFixed(4)},${(u.b + v.b).toFixed(4)}`; const s = u.a + u.b < v.a + v.b ? [u, v] : [v, u]; let q = memo.get(key); if (!q) memo.set(key, q = cross(...s)); R.push(q); } } const A = R.map(full); for (let k = 1; k + 1 < A.length; k++) out.push(dir > 0 ? [A[0], A[k], A[k + 1]] : [A[0], A[k + 1], A[k]]); };
  for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const c = [P[j * (na + 1) + i], P[j * (na + 1) + i + 1], P[(j + 1) * (na + 1) + i + 1], P[(j + 1) * (na + 1) + i]]; square(c); }
  return out;
}
/** Triangle soup -> indexed geometry, equal corners welded. */
export function geometry(T) {
  const map = new Map(), pos = [], nor = [], idx = []; for (const t of T) { const q = t.map((v) => { const key = `${round(v[0] * 500)},${round(v[1] * 500)},${round(v[2] * 500)},${round(v[3] * 20)},${round(v[4] * 20)},${round(v[5] * 20)}`; let i = map.get(key); if (i === undefined) { map.set(key, i = pos.length / 3); const l = hypot(v[3], v[4], v[5]) || 1; pos.push(v[0], v[1], v[2]); nor.push(v[3] / l, v[4] / l, v[5] / l); } return i; }); if (q[0] !== q[1] && q[1] !== q[2] && q[0] !== q[2]) idx.push(...q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
