// Solids from size.js -> one skin. Surface nets; only blocks near the skin are read point by point.
import * as K from '../../kit/index.js';
import { smooth, clamp, lerp } from './size.js';
const { THREE } = K, { ceil, abs, max, min, hypot, sqrt } = Math;
/** Melts b into a over the distance k. */
export const melt = (a, b, k) => { const h = k - abs(a - b); return min(a, b) - (h > 0 ? h * h / (4 * k) : 0); };
/** Distance to an outline of points [x, y], minus inside. */
export function outline(O) {
  const n = O.length, F = Float64Array.from(O.flatMap((a, i) => { const b = O[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1]; return [a[0], a[1], dx, dy, 1 / (dx * dx + dy * dy || 1), b[1]]; }));
  return (x, y) => { let d = 1e9, s = 1; for (let i = 0; i < F.length; i += 6) { const px = x - F[i], py = y - F[i + 1], t = clamp((px * F[i + 2] + py * F[i + 3]) * F[i + 4]), qx = px - F[i + 2] * t, qy = py - F[i + 3] * t; d = min(d, qx * qx + qy * qy); const c1 = y >= F[i + 1], c2 = y < F[i + 5], c3 = F[i + 2] * py > F[i + 3] * px; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s; } return s * sqrt(d); };
}
/** List of solids -> { f, box }. k: how far neighbours melt together. */
export function solid(P, k) {
  const box = [[1e9, -1e9], [1e9, -1e9], [1e9, -1e9]], grow = (p, r) => p.forEach((v, i) => { const q = Array.isArray(r) ? r[i] : r; box[i][0] = min(box[i][0], v - q); box[i][1] = max(box[i][1], v + q); });
  const fs = P.map((q) => {
    if (q[0] === 'c') { const [, a, b, r, s] = q, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = 1 / (dx * dx + dy * dy + dz * dz || 1); grow(a, r); grow(b, s); return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * dx + py * dy + pz * dz) * L), u = px - dx * t, v = py - dy * t, w = pz - dz * t; return sqrt(u * u + v * v + w * w) - r - (s - r) * t; }; }
    if (q[0] === 'e') { const [, c, r] = q; grow(c, r); return (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], m = sqrt(a * a + b * b + d * d), g = hypot(a / r[0], b / r[1], d / r[2]); return g < 1e-9 ? -min(...r) : m * (m - 1) / g; }; }
    const [, O, pl, t] = q, F = outline(O), n = 1 / hypot(1, pl[1], pl[2]), rd = min(t, 0.12); for (const [x, y] of O) grow([x, y, pl[0] + pl[1] * x + pl[2] * y], [0.05, 0.05, t * 1.2]); return (x, y, z) => { const a = F(x, y) + rd, b = abs(z - pl[0] - pl[1] * x - pl[2] * y) * n - t + rd, u = max(a, 0), v = max(b, 0); return sqrt(u * u + v * v) + min(max(a, b), 0) - rd; };
  });
  return { f: (x, y, z) => { let m = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) m = melt(m, fs[i](x, y, z), k); return m; }, box };
}
/** f(x, y, z) -> { pos, nor, idx }. Only blocks near the skin are read point by point. */
export function nets(f, box, cell) {
  const pad = 2 * cell, grown = box.map(([a, b]) => [a - pad, b + pad]); box = grown; const [nx, ny, nz] = box.map(([a, b]) => ceil((b - a) / cell) + 1), o = box.map(([a]) => a), at = (i, j, k) => i + nx * (j + ny * k), F = new Float32Array(nx * ny * nz), B = 4, reach = B * cell * 0.87 * 1.25 + 0.5;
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
/** Skin as a geometry; paint(x, y, z, normal) -> [r, g, b] colours it. */
export function skin(f, box, cell, paint = null) {
  const M = nets(f, box, cell), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(M.nor, 3)); g.setIndex(M.idx);
  if (paint) { const c = new Float32Array(M.pos.length); for (let i = 0; i < c.length; i += 3) c.set(paint(M.pos[i], M.pos[i + 1], M.pos[i + 2], [M.nor[i], M.nor[i + 1], M.nor[i + 2]]), i); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  return K.boxUV(g, 3);
}
void smooth; void lerp;
