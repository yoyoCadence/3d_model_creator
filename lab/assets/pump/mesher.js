// The kit's castMesh (dual contouring: soft fillets and exact machined edges) with two short cuts that make it four times as fast:
// blocks that are certainly all metal or all air are skipped, and only cells on a sharp edge ask the field for a normal per corner.
import * as K from '../../kit/index.js';
const { THREE, clamp } = K;

export function castFast(f, bounds, cell, { crease = 32, block = 14, uv = 70 } = {}) {
  const n = bounds.map(([a, b]) => Math.ceil((b - a) / cell) + 1), o = bounds.map(([a]) => a), [nx, ny, nz] = n, at = (i, j, k) => i + nx * (j + ny * k), F = new Float32Array(nx * ny * nz), p = [0, 0, 0];
  // 1. the grid, block by block
  const m = Math.max(2, Math.round(block / cell)), safe = m * cell * 0.87 * 1.25;
  for (let K0 = 0; K0 < nz; K0 += m) for (let J0 = 0; J0 < ny; J0 += m) for (let I0 = 0; I0 < nx; I0 += m) {
    const d = f([o[0] + (I0 + (m - 1) / 2) * cell, o[1] + (J0 + (m - 1) / 2) * cell, o[2] + (K0 + (m - 1) / 2) * cell]), skip = Math.abs(d) > safe;
    for (let k = K0; k < Math.min(nz, K0 + m); k++) for (let j = J0; j < Math.min(ny, J0 + m); j++) for (let i = I0; i < Math.min(nx, I0 + m); i++) { if (skip) F[at(i, j, k)] = d; else { p[0] = o[0] + i * cell; p[1] = o[1] + j * cell; p[2] = o[2] + k * cell; F[at(i, j, k)] = f(p); } }
  }
  const grad = (x, y, z, e = 0.06) => { const g = [f([x + e, y, z]) - f([x - e, y, z]), f([x, y + e, z]) - f([x, y - e, z]), f([x, y, z + e]) - f([x, y, z - e])], l = Math.hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l]; };
  // 2. crossings of the grid lines with the surface, each with its tangent plane
  const cells = new Map(), quads = [], step = [1, nx, nx * ny], cos = Math.cos(crease * K.RAD);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = at(i, j, k), a = F[c]; for (let d = 0; d < 3; d++) {
      const b = F[c + step[d]]; if (a < 0 === b < 0) continue; const u = (d + 1) % 3, v = (d + 2) % 3, ijk = [i, j, k]; if (!ijk[u] || !ijk[v]) continue;
      const q = [o[0] + i * cell, o[1] + j * cell, o[2] + k * cell], base = q[d]; let lo = 0, hi = 1, fa = a, fb = b, t = 0; for (let s = 0; s < 3; s++) { t = lo + (hi - lo) * fa / (fa - fb); q[d] = base + t * cell; const w = f(q); if (w < 0 === fa < 0) { lo = t; fa = w || fa * 1e-6; } else { hi = t; fb = w; } }
      const g = grad(...q), ring = [c - step[u] - step[v], c - step[v], c, c - step[u]]; for (const r of ring) { let e = cells.get(r); if (!e) cells.set(r, e = []); e.push(q, g); } quads.push(a < 0 ? ring : ring.reverse());
    }
  }
  // 3. one vertex per cell: least squares distance to every tangent plane, plus a weak pull to the mean point
  const pos = [], nor = [], idx = [];
  for (const [id, h] of cells) {
    const c = [0, 0, 0], N = h.length / 2, s = [0, 0, 0]; for (let i = 0; i < h.length; i += 2) for (let d = 0; d < 3; d++) { c[d] += h[i][d] / N; s[d] += h[i + 1][d]; }
    let A = 0.06, B = 0, C = 0, D = 0.06, E = 0, G = 0.06; const r = [0, 0, 0]; for (let i = 0; i < h.length; i += 2) { const q = h[i], g = h[i + 1], w = g[0] * (q[0] - c[0]) + g[1] * (q[1] - c[1]) + g[2] * (q[2] - c[2]); A += g[0] * g[0]; B += g[0] * g[1]; C += g[0] * g[2]; D += g[1] * g[1]; E += g[1] * g[2]; G += g[2] * g[2]; for (let d = 0; d < 3; d++) r[d] += g[d] * w; }
    const a = D * G - E * E, b = C * E - B * G, e = B * E - C * D, det = A * a + B * b + C * e, x = [(a * r[0] + b * r[1] + e * r[2]) / det, (b * r[0] + (A * G - C * C) * r[1] + (B * C - A * E) * r[2]) / det, (e * r[0] + (B * C - A * E) * r[1] + (A * D - B * B) * r[2]) / det];
    const i = id % nx, j = Math.floor(id / nx) % ny, k = Math.floor(id / (nx * ny)), lo = [o[0] + i * cell, o[1] + j * cell, o[2] + k * cell], v = c.map((q, d) => clamp(q + x[d], lo[d] - cell * 0.1, lo[d] + cell * 1.1)), l = Math.hypot(...s) || 1, mean = s.map((q) => q / l);
    let sharp = false; for (let q = 1; q < h.length; q += 2) if (h[q][0] * mean[0] + h[q][1] * mean[1] + h[q][2] * mean[2] < 0.93) { sharp = true; break; }
    cells.set(id, { v, n: mean, sharp, own: -1, g: [] });
  }
  const push = (v, g) => { pos.push(...v); nor.push(...g); return pos.length / 3 - 1; };
  const corner = (c, mx, my, mz) => {
    if (!c.sharp) { if (c.own < 0) c.own = push(c.v, c.n); return c.own; }
    const g = grad(c.v[0] * 0.7 + mx * 0.3, c.v[1] * 0.7 + my * 0.3, c.v[2] * 0.7 + mz * 0.3); for (const q of c.g) { const l = Math.hypot(...q.n); if ((q.n[0] * g[0] + q.n[1] * g[1] + q.n[2] * g[2]) / l > cos) { for (let s = 0; s < 3; s++) { q.n[s] += g[s]; nor[q.i * 3 + s] = q.n[s]; } return q.i; } } const q = { n: g, i: push(c.v, g) }; c.g.push(q); return q.i;
  };
  const far = (a, b) => Math.hypot(a.v[0] - b.v[0], a.v[1] - b.v[1], a.v[2] - b.v[2]);
  for (const q of quads) { const [a, b, c, d] = q.map((r) => cells.get(r)); if (!a || !b || !c || !d) continue; for (const t of far(a, c) <= far(b, d) ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) { const [mx, my, mz] = [0, 1, 2].map((s) => (t[0].v[s] + t[1].v[s] + t[2].v[s]) / 3); idx.push(corner(t[0], mx, my, mz), corner(t[1], mx, my, mz), corner(t[2], mx, my, mz)); } }
  for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setIndex(idx); return K.boxUV(G, uv);
}
