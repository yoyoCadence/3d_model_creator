// Meshes a distance field with sharp edges and very few triangles (dual contouring on a grid with uneven lines).
// Why not kit sdfMesh: its cells are all one size and it rounds every edge. Here the lines are dense only where a surface bends, flat faces
// stay exact with a handful of quads, and a crease lands exactly on the crease.
import { THREE, range } from '../../kit/index.js';

/** Grid lines from pieces: rule([from, to, cells], …). Pieces should join; cells are scaled by k (level of detail). */
export const rule = (k, ...segs) => { const o = [segs[0][0]]; for (const [a, b, n] of segs) { const c = Math.max(1, Math.round(n * k)); for (let i = 1; i <= c; i++) o.push(a + (b - a) * i / c); } return o; };
const E = 0.004;
const grad = (f, p) => { const [x, y, z] = p, g = [f([x + E, y, z]) - f([x - E, y, z]), f([x, y + E, z]) - f([x, y - E, z]), f([x, y, z + E]) - f([x, y, z - E])], l = Math.hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l]; };
/** The point that fits all the planes met in a cell best, pulled a little towards their middle c (3 x 3 least squares, Cramer's rule). */
function corner(P, N, c, pull = 0.03) {
  let [a, b, d, e, f, g] = [pull, 0, 0, pull, 0, pull], [u, v, w] = [0, 0, 0];
  N.forEach(([x, y, z], i) => { const k = x * (P[i][0] - c[0]) + y * (P[i][1] - c[1]) + z * (P[i][2] - c[2]); a += x * x; b += x * y; d += x * z; e += y * y; f += y * z; g += z * z; u += x * k; v += y * k; w += z * k; });
  const D = a * (e * g - f * f) - b * (b * g - f * d) + d * (b * f - e * d);
  return [c[0] + (u * (e * g - f * f) - b * (v * g - f * w) + d * (v * f - e * w)) / D, c[1] + (a * (v * g - w * f) - u * (b * g - f * d) + d * (b * w - v * d)) / D, c[2] + (a * (e * w - f * v) - b * (b * w - v * d) + u * (b * f - e * d)) / D];
}
/** f: distance field (negative inside). X, Y, Z: grid lines; two surfaces must never share a cell, so put a line between them. */
export function carve(f, X, Y = X, Z = X) {
  const L = [X, Y, Z], [nx, ny, nz] = L.map((l) => l.length), id = (i, j, k) => i + nx * (j + ny * k), F = new Float64Array(nx * ny * nz), cells = new Map(), quads = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[id(i, j, k)] = f([X[i], Y[j], Z[k]]) || 1e-9;
  const at = [0, 0, 0], step = [1, nx, nx * ny];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (let ax = 0; ax < 3; ax++) {
    at[0] = i; at[1] = j; at[2] = k; if (at[ax] + 1 >= L[ax].length) continue; const q = id(i, j, k), A = F[q], B = F[q + step[ax]]; if (A < 0 === B < 0) continue;
    const u = (ax + 1) % 3, v = (ax + 2) % 3; if (!at[u] || !at[v] || at[u] + 1 >= L[u].length || at[v] + 1 >= L[v].length) throw new Error(`carve: the shape reaches the edge of the grid at ${[X[i], Y[j], Z[k]]}`);
    let lo = L[ax][at[ax]], hi = L[ax][at[ax] + 1]; const p = [X[i], Y[j], Z[k]]; for (let s = 0; s < 22; s++) { const m = (lo + hi) / 2; p[ax] = m; if (f(p) < 0 === A < 0) lo = m; else hi = m; } const n = grad(f, p);
    const ring = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([du, dv]) => { const c = [...at]; c[u] -= du; c[v] -= dv; const key = id(...c); let e = cells.get(key); if (!e) cells.set(key, e = { c, P: [], N: [] }); e.P.push([...p]); e.N.push(n); return key; });
    quads.push(A < 0 ? ring : ring.reverse());
  }
  const pos = new Map(); for (const [key, { c, P, N }] of cells) { const m = [0, 1, 2].map((k) => P.reduce((s, p) => s + p[k], 0) / P.length); pos.set(key, corner(P, N, m).map((x, k) => { const a = L[k][c[k]], b = L[k][c[k] + 1], e = (b - a) * 0.05; return Math.min(b + e, Math.max(a - e, x)); })); }
  // normals are read just inside each triangle, so the two sides of a crease keep their own, and a flat face stays flat to its last triangle
  const out = [], nor = [], idx = [], seen = new Map();
  const vertex = (key, p, mid) => { const n = grad(f, p.map((x, k) => x + (mid[k] - x) * 0.06)); let list = seen.get(key); if (!list) seen.set(key, list = []); for (const e of list) if (e.n[0] * n[0] + e.n[1] * n[1] + e.n[2] * n[2] > 0.998) return e.i; const i = out.length / 3; out.push(...p); nor.push(...n); list.push({ i, n }); return i; };
  for (const q of quads) {
    const p = q.map((k) => pos.get(k)), mid = (a, b) => p[a].map((x, k) => (x + p[b][k]) / 2), cut = Math.abs(f(mid(0, 2))) <= Math.abs(f(mid(1, 3))) ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
    for (const t of cut) { const [a, b, c] = t.map((i) => p[i]), m = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3), area = Math.hypot((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])); if (area < 1e-5) continue; idx.push(...t.map((i) => vertex(q[i], p[i], m))); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.length / 3 * 2), 2)); g.setIndex(idx); return g;
}
export { range };
