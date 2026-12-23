// Exoskeleton helpers: cut hard plates out of one continuous skin, and grow bristles on it.
import * as K from '../../kit/index.js';
const { range, clamp, lerp } = K;

/** 0..1 with the samples crowded towards both ends (k = 0 even, 0.95 strongest): a rolled edge needs its rows close together. */
export const crowd = (t, k = 0.8) => t - k * Math.sin(2 * Math.PI * t) / (2 * Math.PI);

/**
 * One plate. at(u, v) -> point on the skin (body frame, the long axis is x = y = 0); u and v run 0..1 over the piece that is cut out.
 *   roll, depth  the edge bends down over the last `roll` mm by `depth` mm: this is what draws a soft highlight along every joint
 *   thick        wall thickness; the inner skin and the rim close the plate, so it stays solid when it opens
 *   relief       (u, v, p, d) -> mm outward; d = distance to the nearest edge in mm
 *   uv           (u, v, p) -> texture coordinates
 * Returns { outer (with the rim), inner } so that the lining can have its own material and never shows in a joint.
 */
export function plate(at, nu, nv, { thick = 0.45, roll = 0.7, depth = 0.32, relief = null, uv = null, k = 0.8, inner = 3 } = {}) {
  const us = range(nu, (i) => crowd(i / (nu - 1), k)), vs = range(nv, (j) => crowd(j / (nv - 1), k)), P = us.map((u) => vs.map((v) => at(u, v)));
  const base = K.grid(P), n = base.attributes.normal, N = (i, j) => { const q = i * nv + j; return [n.getX(q), n.getY(q), n.getZ(q)]; };
  let side = 0; P.forEach((r, i) => r.forEach((p, j) => { const a = N(i, j); side += a[0] * p[0] + a[1] * p[1]; })); const s = side < 0 ? -1 : 1; // the outside points away from the body axis
  const span = (list) => { const L = [0]; for (let i = 1; i < list.length; i++) L.push(L[i - 1] + Math.hypot(...list[i].map((x, c) => x - list[i - 1][c]))); return L; };
  const alongV = P.map(span), alongU = range(nv, (j) => span(P.map((r) => r[j])));
  const edge = (i, j) => Math.min(alongV[i][j], alongV[i][nv - 1] - alongV[i][j], alongU[j][i], alongU[j][nu - 1] - alongU[j][i]);
  const drop = (d) => (d >= roll ? 0 : depth * (1 - Math.sqrt(1 - (1 - d / roll) ** 2)));
  const push = (p, a, h) => [p[0] + a[0] * s * h, p[1] + a[1] * s * h, p[2] + a[2] * s * h];
  const Q = P.map((r, i) => r.map((p, j) => { const d = edge(i, j); return push(p, N(i, j), (relief ? relief(us[i], vs[j], p, d) : 0) - drop(d)); }));
  const I = P.map((r, i) => r.map((p, j) => push(p, N(i, j), -Math.max(thick, depth + 0.08))));
  const pick = (m) => range(Math.ceil((m - 1) / inner) + 1, (i) => Math.min(m - 1, i * inner)), uvAt = uv && ((a, b, p) => uv(a, b, p));
  const lining = K.grid(pick(nu).map((i) => pick(nv).map((j) => I[i][j])), { flip: s > 0 }), rims = [];
  const rim = (a, b, next) => { const g = K.grid([a, b]), m = g.attributes.normal; let w = 0; a.forEach((p, i) => { w += m.getX(i) * (p[0] - next[i][0]) + m.getY(i) * (p[1] - next[i][1]) + m.getZ(i) * (p[2] - next[i][2]); }); rims.push(w < 0 ? K.grid([a, b], { flip: true }) : g); };
  const col = (R, j) => R.map((r) => r[j]);
  rim(Q[0], I[0], Q[1]); rim(Q[nu - 1], I[nu - 1], Q[nu - 2]); rim(col(Q, 0), col(I, 0), col(Q, 1)); rim(col(Q, nv - 1), col(I, nv - 1), col(Q, nv - 2));
  return { outer: K.merge(K.grid(Q, { flip: s < 0, uv: uvAt }), ...rims), inner: lining };
}

/** Tiling normal map of small pits, one per cell at a random place: the punctures of a beetle's shell. */
export function pits({ size = 512, cells = 14, r = 0.17, strength = 1.6, seed = 3, hex = false, grain = 0.06, repeat = [1, 1] } = {}) {
  const q = K.rng(seed), n = K.noise(seed), c = range(cells * cells, () => [q(), q(), q()]);
  const h = (u, v) => {
    const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y); let z = 1;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const jj = (j + b + cells) % cells, t = c[jj * cells + ((i + a + cells) % cells)], cx = hex ? i + a + 0.5 + (jj % 2 ? 0.25 : -0.25) : i + a + 0.2 + t[0] * 0.6, cy = hex ? j + b + 0.5 : j + b + 0.2 + t[1] * 0.6, d = Math.hypot(cx - x, cy - y) / (hex ? 0.62 : r * (0.6 + t[2] * 0.8)); if (d < 1) z = Math.min(z, hex ? 1 - (1 - d * d) : d * d * (3 - 2 * d)); }
    return (hex ? 1 - z : z) + grain * n(u * 32, v * 32, 0, 32);
  };
  return K.texture(K.normals(size, size, h, strength * size / 256), { repeat });
}

// one bristle: three-sided, tapering, bending towards +z; 1 long
const strand = (() => { const g = K.grid([[0, 0, 0.026], [0.55, 0.09, 0.018], [1, 0.3, 0.002]].map(([y, z, r]) => K.circlePts(r, 3).map(([a, b]) => [a, y, z + b])), { closeV: true, flip: true }); return g; })();
/** Many bristles in one draw call. list: { p, dir, bend, len, w } — bend: the way the tip leans. */
export function bristles(list, material, seed = 1, colors = ['#96591f', '#b8752f', '#cd9650', '#7a4519']) {
  const r = K.rng(seed);
  return K.instances(strand, material, list.map(({ p, dir, bend, len, w = 1 }) => ({ m: K.mat4({ p, y: dir, up: bend, s: [len * w, len, len] }), color: r.pick(colors) })));
}

/** Distance to a tube through [x, y, z, r] points; far away it only returns a safe lower bound. */
export function tube(points, count = 14) {
  const P = K.even(K.spline(points).points(count * 3), count), c = [0, 1, 2].map((k) => (Math.min(...P.map((p) => p[k])) + Math.max(...P.map((p) => p[k]))) / 2), R = Math.max(...P.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) + p[3]));
  return ([x, y, z]) => {
    const far = Math.hypot(x - c[0], y - c[1], z - c[2]) - R; if (far > 2.5) return far; let m = Infinity;
    for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)), d = Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - lerp(a[3], b[3], t); if (d < m) m = d; }
    return m;
  };
}
/** a with b taken away, the new edge rounded over k. (K.sdf.cut mixes its two sides the wrong way round when k > 0.) */
export const carve = (a, b, k) => (p) => { const x = a(p), y = -b(p), h = clamp(0.5 - 0.5 * (x - y) / k); return lerp(x, y, h) + k * h * (1 - h); };
