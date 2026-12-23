// From a flat outline to an arched plate. Nothing here knows about violins: give it an outline, holes and a height
// function and it returns a surface whose normals come from the height function, not from the triangles.
// Also used by sheet.js, so the drawing and the model share the very same outline points.
import * as THREE from 'three';
import { grid, lerp, range, rng, even } from '../../kit/geo.js';

// ------------------------------------------------------------------ outlines
/** Points on a cubic Bezier, n + 1 of them. */
export const bez = ([a, b, c, d], n = 24) => range(n + 1, (i) => { const t = i / n, s = 1 - t; return [0, 1].map((k) => s * s * s * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t * t * t * d[k]); });
/** Joins runs of points into one closed outline, each run resampled to about `step`, so the joints between runs stay sharp. */
export function outlineOf(runs, step) {
  const out = [], corners = [];
  for (const r of runs) { let L = 0; for (let i = 1; i < r.length; i++) L += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); corners.push(out.length); out.push(...(r.length < 3 ? r : even(r, Math.max(2, Math.round(L / step) + 1))).slice(0, -1)); } // a two-point run is a straight edge: keep it as it is
  out.corners = corners; return out;
}
const area = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/** Moves a closed outline inward by d (outward when negative), mitred at the corners. */
export function inset(P, d) {
  const N = P.length, s = Math.sign(area(P));
  return P.map((p, i) => {
    const a = P[(i + N - 1) % N], b = P[(i + 1) % N], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1;
    const n = [-(u[1] / lu + v[1] / lv) * s, (u[0] / lu + v[0] / lv) * s], l = Math.hypot(...n) || 1, cos = Math.max(0.3, (n[0] * -u[1] + n[1] * u[0]) * s / lu / l);
    return [p[0] + n[0] / l / cos * d, p[1] + n[1] / l / cos * d];
  });
}
/** inset() for walls: near a sharp corner the moved points overshoot the mitre and fold back; those are dropped. P.corners is kept. */
export function insetClean(P, d, inside) {
  const out = [], corners = [], at = new Set(P.corners); inset(P, d).forEach((p, i) => { if (at.has(i)) corners.push(out.length); else if (inside(...p) < d - 0.05) return; out.push(p); }); out.corners = corners; return out;
}
/** Signed distance to a closed outline: positive inside. */
export function distanceTo(P) {
  const N = P.length, F = new Float64Array(N * 5); P.forEach((p, i) => { const q = P[(i + 1) % N], dx = q[0] - p[0], dy = q[1] - p[1]; F.set([p[0], p[1], dx, dy, 1 / (dx * dx + dy * dy || 1)], i * 5); });
  return (x, y) => {
    let best = Infinity, inside = false;
    for (let k = 0; k < F.length; k += 5) {
      const ax = x - F[k], ay = y - F[k + 1], dx = F[k + 2], dy = F[k + 3]; let t = (ax * dx + ay * dy) * F[k + 4]; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax - dx * t, ey = ay - dy * t, e = ex * ex + ey * ey; if (e < best) best = e;
      if ((ay < 0) !== (ay - dy < 0) && ax < dx * ay / dy) inside = !inside;
    }
    return inside ? Math.sqrt(best) : -Math.sqrt(best);
  };
}
/** Longest zero line of f (negative inside) by marching squares: turns any 2D distance field into an outline. */
export function contour(f, [x0, x1, y0, y1], cell) {
  const nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell), F = range(ny + 1, (j) => range(nx + 1, (i) => f(x0 + i * cell, y0 + j * cell))), next = new Map(), pt = new Map();
  const edge = (i, j, k) => { // k = 0: along x, 1: along y
    const id = `${i},${j},${k}`; if (!pt.has(id)) { const a = F[j][i], b = k ? F[j + 1][i] : F[j][i + 1], t = a / (a - b); pt.set(id, [x0 + (i + (k ? 0 : t)) * cell, y0 + (j + (k ? t : 0)) * cell]); } return id;
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const s = [F[j][i] < 0, F[j][i + 1] < 0, F[j + 1][i + 1] < 0, F[j + 1][i] < 0], e = [() => edge(i, j, 0), () => edge(i + 1, j, 1), () => edge(i, j + 1, 0), () => edge(i, j, 1)];
    for (let k = 0; k < 4; k++) if (s[k] && !s[(k + 1) % 4]) { let q = (k + 3) % 4; while (s[q] === s[(q + 1) % 4]) q = (q + 3) % 4; next.set(e[k](), e[q]()); }
  }
  let best = []; const seen = new Set();
  for (const s of next.keys()) { if (seen.has(s)) continue; const loop = []; let c = s; while (c !== undefined && !seen.has(c)) { seen.add(c); loop.push(pt.get(c)); c = next.get(c); } if (loop.length > best.length) best = loop; }
  const out = best.filter((p, i) => { const q = best[(i + 1) % best.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > cell * 0.25; }); return area(out) < 0 ? out.reverse() : out;
}

// ------------------------------------------------------------------ fields
/** Samples a slow function once on a grid and returns a fast bilinear copy. blur: Gaussian sigma in units, melts creases away. */
export function field(f, [x0, x1, y0, y1], cell, blur = 0) {
  const nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1; let F = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[j * nx + i] = f(x0 + i * cell, y0 + j * cell);
  if (blur) {
    const R = Math.ceil(blur * 3 / cell), w = range(2 * R + 1, (i) => Math.exp(-(((i - R) * cell / blur) ** 2) / 2)), W = w.reduce((a, b) => a + b);
    for (const [dx, dy] of [[1, 0], [0, 1]]) { const G = new Float32Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = 0; for (let k = -R; k <= R; k++) s += w[k + R] * F[Math.min(ny - 1, Math.max(0, j + k * dy)) * nx + Math.min(nx - 1, Math.max(0, i + k * dx))]; G[j * nx + i] = s / W; } F = G; }
  }
  return (x, y) => { const a = Math.min(nx - 1.001, Math.max(0, (x - x0) / cell)), b = Math.min(ny - 1.001, Math.max(0, (y - y0) / cell)), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, k = j * nx + i; return lerp(lerp(F[k], F[k + 1], u), lerp(F[k + nx], F[k + nx + 1], u), v); };
}

// ------------------------------------------------------------------ triangulation
/** Delaunay triangles of 2D points (Bowyer-Watson, found by walking). Outline points closer together than the gap to the next
 *  ring end up joined to each other, so outlines survive without being forced. */
export function delaunay(P) {
  const N = P.length, r = rng(77), X = new Float64Array(N + 3), Y = new Float64Array(N + 3); let lo = Infinity, hi = -Infinity;
  P.forEach(([x, y], i) => { X[i] = x + (r() - 0.5) * 2e-4; Y[i] = y + (r() - 0.5) * 2e-4; lo = Math.min(lo, x, y); hi = Math.max(hi, x, y); }); // a hair of noise: no four points on one circle
  const S = (hi - lo) * 50, m = (hi + lo) / 2; X.set([m - S, m + S, m], N); Y.set([m - S, m - S, m + S], N);
  const V = [N, N + 1, N + 2], A = [-1, -1, -1], dead = [false], free = []; // A[t * 3 + k]: neighbour across the edge that leaves vertex k
  const side = (a, b, x, y) => (X[b] - X[a]) * (y - Y[a]) - (Y[b] - Y[a]) * (x - X[a]);
  const inCircle = (t, x, y) => { const [a, b, c] = [V[t * 3], V[t * 3 + 1], V[t * 3 + 2]], ax = X[a] - x, ay = Y[a] - y, bx = X[b] - x, by = Y[b] - y, cx = X[c] - x, cy = Y[c] - y; return (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay) > 0; };
  const cell = (hi - lo) / Math.sqrt(N) * 3, order = range(N).sort((i, j) => { const a = Math.floor(Y[i] / cell), b = Math.floor(Y[j] / cell); return a - b || (a & 1 ? X[j] - X[i] : X[i] - X[j]); }); let last = 0;
  for (const p of order) {
    const x = X[p], y = Y[p]; let t = last; for (let guard = 0; guard < 1e5; guard++) { let k = 0; for (; k < 3; k++) if (side(V[t * 3 + k], V[t * 3 + (k + 1) % 3], x, y) < 0 && A[t * 3 + k] >= 0) break; if (k === 3) break; t = A[t * 3 + k]; }
    const bad = [t], mark = new Set(bad), rim = [];
    for (let q = 0; q < bad.length; q++) for (let k = 0; k < 3; k++) { const n = A[bad[q] * 3 + k]; if (mark.has(n)) continue; if (n >= 0 && inCircle(n, x, y)) { mark.add(n); bad.push(n); } else rim.push([V[bad[q] * 3 + k], V[bad[q] * 3 + (k + 1) % 3], n, bad[q]]); }
    for (const b of bad) { dead[b] = true; free.push(b); }
    const from = new Map(), to = new Map();
    for (const [a, b, n, old] of rim) { const q = free.length ? free.pop() : dead.length; dead[q] = false; V[q * 3] = a; V[q * 3 + 1] = b; V[q * 3 + 2] = p; A[q * 3] = n; A[q * 3 + 1] = A[q * 3 + 2] = -1; if (n >= 0) for (let k = 0; k < 3; k++) if (V[n * 3 + k] === b && V[n * 3 + (k + 1) % 3] === a) A[n * 3 + k] = q; from.set(a, q); to.set(b, q); last = q; void old; }
    for (const [a, q] of from) { const o = to.get(a); A[q * 3 + 2] = o; A[o * 3 + 1] = q; }
  }
  const out = []; for (let t = 0; t < dead.length; t++) if (!dead[t] && V[t * 3] < N && V[t * 3 + 1] < N && V[t * 3 + 2] < N) out.push([V[t * 3], V[t * 3 + 1], V[t * 3 + 2]]); return out;
}

// ------------------------------------------------------------------ the plate
/**
 * A surface z = height(x, y) over an outline with holes.
 *   outline, holes  closed point lists      rings / holeRings  distances from the edge that get their own line of points; more: other outlines
 *                   to draw such lines from, [{ of, inside, at }]           fill(x, y): false keeps the loose points of the middle out
 *   step            spacing in the middle   inside(x, y)       distance to the outline (positive inside); hole(x, y): negative inside a hole
 *   split(x, y)     which mesh a triangle belongs to (default 0): inlays come out as their own geometry with no gap and no overlap
 *   down            true: the surface faces -z
 * Returns a list of geometries, one per split value. uv = uv(x, y).
 */
export function plate({ outline, holes = [], rings, more = [], fill = () => true, holeRings = [0.5, 1.6], step, inside, hole = () => 1e9, height, split = () => 0, down = false, uv = (x, y) => [x, y], seed = 5 }) {
  const P = [], buckets = new Map(), key = (x, y) => Math.floor(x) * 4096 + Math.floor(y);
  const near = (x, y, r) => { for (let i = -Math.ceil(r); i <= Math.ceil(r); i++) for (let j = -Math.ceil(r); j <= Math.ceil(r); j++) for (const q of buckets.get(key(x + i, y + j)) ?? []) if (Math.hypot(q[0] - x, q[1] - y) < r) return true; return false; };
  const put = (p, r) => { if (r && near(...p, r)) return; P.push(p); const k = key(...p); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(p); };
  outline.forEach((p) => put(p, 0)); holes.forEach((h) => h.forEach((p) => put(p, 0)));
  for (const l of [{ of: outline, inside, at: rings }, ...more]) for (const d of l.at) for (const p of inset(l.of, d)) if (l.inside(...p) > d - 0.04 && hole(...p) > 0.8 && inside(...p) > 0.1) put(p, 0.14); // points of a collapsed corner lie too near the edge. One-sided on purpose: on a tight curve good points lie a little too far in, and dropping those tears the inlay
  for (const d of holeRings) for (const h of holes) for (const p of inset(h, -d)) if (Math.abs(hole(...p) - d) < 0.08) put(p, d * 0.7);
  const r = rng(seed), xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]), d0 = rings[rings.length - 1] + step * 0.55, h0 = (holeRings[holeRings.length - 1] ?? 0) + step * 0.4;
  for (let y = Math.min(...ys), j = 0; y < Math.max(...ys); y += step * 0.866, j++) for (let x = Math.min(...xs) + (j % 2) * step / 2; x < Math.max(...xs); x += step) { const p = [x + (r() - 0.5) * step * 0.12, y + (r() - 0.5) * step * 0.12]; if (inside(...p) > d0 && hole(...p) > h0 && fill(...p)) put(p, step * 0.55); }
  const pos = [], nor = [], tex = [], e = 0.06, s = down ? -1 : 1;
  for (const [x, y] of P) { const gx = (height(x + e, y) - height(x - e, y)) / (2 * e), gy = (height(x, y + e) - height(x, y - e)) / (2 * e), l = Math.hypot(gx, gy, 1); pos.push(x, y, height(x, y)); nor.push(-gx / l * s, -gy / l * s, s / l); tex.push(...uv(x, y)); }
  const sets = new Map();
  for (const [a, b, c] of delaunay(P)) { const x = (P[a][0] + P[b][0] + P[c][0]) / 3, y = (P[a][1] + P[b][1] + P[c][1]) / 3; if (inside(x, y) < 0 || hole(x, y) < 0) continue; const k = split(x, y); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(...(down ? [a, c, b] : [a, b, c])); }
  return [...sets.keys()].sort((a, b) => a - b).map((k) => { // each piece gets only the vertices it uses
    const map = new Map(), q = [], n = [], t = [], idx = sets.get(k).map((i) => { if (!map.has(i)) { map.set(i, map.size); q.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); n.push(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]); t.push(tex[i * 2], tex[i * 2 + 1]); } return map.get(i); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(idx); return g;
  });
}
/** Wall that follows a closed or open outline: rows = [[inset, z], …], z a number or z(x, y). Outward when the outline runs counter-clockwise and z falls. */
export function wall(P, rows, { closed = true, flip = false, uv = null } = {}) {
  const S = [0]; for (let i = 1; i <= P.length; i++) { const a = P[i - 1], b = P[i % P.length]; S.push(S[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const R = rows.map(([d, z]) => (d ? inset(P, d) : P).map(([x, y]) => [x, y, typeof z === 'function' ? z(x, y) : z])), L = S[closed ? P.length : P.length - 1], n = closed ? P.length : P.length - 1;
  return grid(R, { closeV: closed, flip, uv: uv && ((u, v, p) => uv(S[Math.round(v * n)] ?? L, p)) });
}
