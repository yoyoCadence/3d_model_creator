// Meshes a distance field with sharp edges and very few triangles (dual contouring on a grid with uneven lines).
// Why not kit sdfMesh: its cells are all one size and it rounds every edge. Here the lines are dense only where a surface bends, flat faces
// stay exact with a handful of quads, and a crease lands exactly on the crease.
import { THREE } from '../../kit/index.js';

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
const cross = (a, b, c) => [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
const unit = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], SAME = 1 - 1e-7;
/** Takes out every vertex that carries no shape: inside a flat face, or on a straight crease between two flat faces. No cracks: a vertex slides onto a neighbour. */
function thin(pos, tris) {
  const near = new Map(); tris.forEach((t, i) => t.forEach((v) => { let s = near.get(v); if (!s) near.set(v, s = new Set()); s.add(i); })); const N = tris.map((t) => unit(cross(...t.map((v) => pos.get(v)))));
  for (let pass = 0, hit = 1; pass < 6 && hit; pass++) { hit = 0; for (const [v, mine] of near) {
    if (!mine.size) continue; const planes = [], owner = new Map(); for (const i of mine) { let k = planes.findIndex((n) => dot(n, N[i]) > SAME); if (k < 0) k = planes.push(N[i]) - 1; if (planes.length > 2) break; for (const w of tris[i]) if (w !== v) { let s = owner.get(w); if (!s) owner.set(w, s = new Set()); s.add(k); } } if (planes.length > 2) continue;
    let to = null, best = 0.02; const p = pos.get(v), ends = planes.length === 2 ? [...owner].filter(([, s]) => s.size === 2).map(([w]) => w) : [...owner.keys()]; if (planes.length === 2 && (ends.length !== 2 || dot(unit(pos.get(ends[0]).map((x, k) => x - p[k])), unit(pos.get(ends[1]).map((x, k) => x - p[k]))) > -SAME)) continue;
    for (const w of ends) { const q = pos.get(w); let shared = 0, worst = 9; for (const i of mine) { if (tris[i].includes(w)) { shared++; continue; } const t = tris[i].map((x) => (x === v ? q : pos.get(x))), c = cross(...t), l = Math.hypot(...c); if (l < 1e-6 || dot(unit(c), N[i]) < SAME) { worst = -1; break; } let e = 0; for (let a = 0; a < 3; a++) e = Math.max(e, Math.hypot(...t[a].map((x, k) => x - t[(a + 1) % 3][k]))); worst = Math.min(worst, l / (e * e)); } if (worst < 0 || shared !== 2) continue; let link = 0; const around = new Set(); for (const i of near.get(w)) for (const x of tris[i]) around.add(x); for (const x of owner.keys()) if (x !== w && around.has(x)) link++; if (link === 2 && worst > best) { best = worst; to = w; } }
    if (to === null) continue; for (const i of mine) { if (tris[i].includes(to)) { for (const x of tris[i]) if (x !== v) near.get(x).delete(i); tris[i] = null; } else { tris[i] = tris[i].map((x) => (x === v ? to : x)); near.get(to).add(i); } } mine.clear(); hit++;
  } }
}
/** f: distance field (negative inside). X, Y, Z: grid lines; two surfaces must never share a cell, so put a line between them. */
export function carve(f, X, Y = X, Z = X) {
  const L = [X, Y, Z], [nx, ny, nz] = L.map((l) => l.length), id = (i, j, k) => i + nx * (j + ny * k), F = new Float64Array(nx * ny * nz), cells = new Map(), quads = [];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[id(i, j, k)] = f([X[i], Y[j], Z[k]]) || 1e-9;
  const at = [0, 0, 0], step = [1, nx, nx * ny];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (let ax = 0; ax < 3; ax++) {
    at[0] = i; at[1] = j; at[2] = k; if (at[ax] + 1 >= L[ax].length) continue; const q = id(i, j, k), A = F[q], B = F[q + step[ax]]; if (A < 0 === B < 0) continue;
    const u = (ax + 1) % 3, v = (ax + 2) % 3; if (!at[u] || !at[v] || at[u] + 1 >= L[u].length || at[v] + 1 >= L[v].length) throw new Error(`carve: the shape reaches the edge of the grid at ${[X[i], Y[j], Z[k]]}`);
    let lo = L[ax][at[ax]], hi = L[ax][at[ax] + 1], a = A, b = B; const p = [X[i], Y[j], Z[k]];
    for (let s = 0; s < 14 && hi - lo > 1e-6; s++) { const m = s % 3 === 2 ? (lo + hi) / 2 : lo + (hi - lo) * Math.min(0.999, Math.max(0.001, a / (a - b))); p[ax] = m; const v = f(p); if (Math.abs(v) < 1e-7) break; if (v < 0 === A < 0) { lo = m; a = v; } else { hi = m; b = v; } } const n = grad(f, p);
    const ring = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([du, dv]) => { const c = [...at]; c[u] -= du; c[v] -= dv; const key = id(...c); let e = cells.get(key); if (!e) cells.set(key, e = { c, P: [], N: [] }); e.P.push([...p]); e.N.push(n); return key; });
    quads.push(A < 0 ? ring : ring.reverse());
  }
  const pos = new Map(); for (const [key, { c, P, N }] of cells) { const m = [0, 1, 2].map((k) => P.reduce((s, p) => s + p[k], 0) / P.length); pos.set(key, corner(P, N, m).map((x, k) => { const a = L[k][c[k]], b = L[k][c[k] + 1], e = (b - a) * 0.05; return Math.min(b + e, Math.max(a - e, x)); })); }
  const tris = []; for (const q of quads) { const p = q.map((k) => pos.get(k)), mid = (a, b) => p[a].map((x, k) => (x + p[b][k]) / 2); for (const t of Math.abs(f(mid(0, 2))) <= Math.abs(f(mid(1, 3))) ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]]) tris.push(t.map((i) => q[i])); }
  thin(pos, tris);
  // normals are read just inside each triangle, so the two sides of a crease keep their own, and a flat face stays flat to its last triangle
  const out = [], nor = [], idx = [], seen = new Map();
  const vertex = (key, p, mid) => { const l = Math.hypot(mid[0] - p[0], mid[1] - p[1], mid[2] - p[2]) || 1, s = Math.min(0.06, 0.05 / l), n = grad(f, p.map((x, k) => x + (mid[k] - x) * Math.max(s, 0.012 / l))); let list = seen.get(key); if (!list) seen.set(key, list = []); for (const e of list) if (e.n[0] * n[0] + e.n[1] * n[1] + e.n[2] * n[2] > 0.998) return e.i; const i = out.length / 3; out.push(...p); nor.push(...n); list.push({ i, n }); return i; };
  for (const t of tris) { if (!t) continue; const [a, b, c] = t.map((i) => pos.get(i)); if (Math.hypot(...cross(a, b, c)) < 1e-5) continue; const m = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3); idx.push(vertex(t[0], a, m), vertex(t[1], b, m), vertex(t[2], c, m)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.length / 3 * 2), 2)); g.setIndex(idx); return g;
}
