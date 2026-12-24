// Machined and cast solids from a distance field, with sharp edges kept (dual contouring).
// kit sdfMesh rounds every edge by about one cell; here the corner point is solved from the surface planes that meet in the cell,
// so a coarse grid still gives crisp bores, counterbores and flange edges next to smooth cast fillets.
import * as K from '../../kit/index.js';
const { THREE } = K;

/** Grid lines for one axis: ticks([from, to, step], …). Segments follow each other, so the grid can be finer where a small hole sits. */
export const ticks = (...runs) => { const out = []; for (const [a, b, s] of runs) { const n = Math.max(1, Math.round((b - a) / s)); for (let i = out.length ? 1 : 0; i <= n; i++) out.push(a + (b - a) * i / n); } return out; };

/** f([x, y, z]) < 0 inside. grid: [xs, ys, zs] from ticks(); it must reach past the solid on every side. crease: degrees between faces that stay a hard edge. */
export function carve(f, [X, Y, Z], { crease = 26 } = {}) {
  const nx = X.length, ny = Y.length, nz = Z.length, id = (i, j, k) => i + nx * (j + ny * k), F = new Float32Array(nx * ny * nz), cosC = Math.cos(crease * K.RAD);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[id(i, j, k)] = f([X[i], Y[j], Z[k]]);
  const e = 0.02, grad = (p) => { const n = [f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
  // where a grid edge meets the surface, and which way the surface faces there
  const cut = new Map(), D = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], crossing = (i, j, k, d) => {
    const key = id(i, j, k) * 3 + d; let c = cut.get(key); if (c) return c; const [a, b, g] = D[d], p = [X[i], Y[j], Z[k]], q = [X[i + a], Y[j + b], Z[k + g]]; let lo = 0, hi = 1, u = F[id(i, j, k)], v = F[id(i + a, j + b, k + g)], m = p;
    for (let s = 0; s < 6; s++) { const t = s % 3 === 2 ? (lo + hi) / 2 : lo + (hi - lo) * u / (u - v); m = [0, 1, 2].map((w) => K.lerp(p[w], q[w], t)); const h = f(m); if (Math.abs(h) < 1e-4) break; if ((h < 0) === (u < 0)) { lo = t; u = h; } else { hi = t; v = h; } }
    c = { p: m, n: grad(m) }; cut.set(key, c); return c;
  };
  const cell = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], sharp = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let s = 0; for (let c = 0; c < 8; c++) if (F[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) s++; if (!s || s === 8) continue;
    const hits = []; for (let d = 0; d < 3; d++) for (let c = 0; c < 4; c++) { const o = [0, 0, 0], r = [0, 1, 2].filter((w) => w !== d); o[r[0]] = c & 1; o[r[1]] = c >> 1; const a = [i + o[0], j + o[1], k + o[2]]; if ((F[id(...a)] < 0) !== (F[id(a[0] + D[d][0], a[1] + D[d][1], a[2] + D[d][2])] < 0)) hits.push(crossing(...a, d)); }
    if (!hits.some((h) => h.n[0] * hits[0].n[0] + h.n[1] * hits[0].n[1] + h.n[2] * hits[0].n[2] < cosC)) { // an edge that only clips a corner of the cell crosses no grid line here: look for it, or the edge comes out toothed
      const h = hits[0], size = Math.max(X[i + 1] - X[i], Y[j + 1] - Y[j], Z[k + 1] - Z[k]); let far = null, most = 0.1 * size;
      for (let c = 0; c < 8; c++) { const q = [X[i + (c & 1)], Y[j + ((c >> 1) & 1)], Z[k + (c >> 2)]], off = Math.abs(F[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] - (h.n[0] * (q[0] - h.p[0]) + h.n[1] * (q[1] - h.p[1]) + h.n[2] * (q[2] - h.p[2]))); if (off > most) { most = off; far = q; } }
      if (far) { for (let t = 0; t < 3; t++) { const v = f(far), g = grad(far); far = far.map((x, w) => x - v * g[w]); } const e2 = size * 0.03; if (Math.abs(f(far)) < 0.05 && far[0] > X[i] - e2 && far[0] < X[i + 1] + e2 && far[1] > Y[j] - e2 && far[1] < Y[j + 1] + e2 && far[2] > Z[k] - e2 && far[2] < Z[k + 1] + e2) hits.push({ p: far, n: grad(far) }); }
    }
    const n = hits.length, mid = [0, 1, 2].map((w) => hits.reduce((t, h) => t + h.p[w], 0) / n), av = [0, 1, 2].map((w) => hits.reduce((t, h) => t + h.n[w], 0)), al = Math.hypot(...av) || 1; for (let w = 0; w < 3; w++) av[w] /= al;
    // least squares: the point closest to all tangent planes, pulled a little towards the middle of the crossings
    const L = 0.03 * n, A = [L, 0, 0, L, 0, L], B = [0, 0, 0]; for (const h of hits) { const [a, b, c] = h.n, q = a * (h.p[0] - mid[0]) + b * (h.p[1] - mid[1]) + c * (h.p[2] - mid[2]); A[0] += a * a; A[1] += a * b; A[2] += a * c; A[3] += b * b; A[4] += b * c; A[5] += c * c; B[0] += a * q; B[1] += b * q; B[2] += c * q; }
    const [a, b, c, d, g, h] = A, c0 = d * h - g * g, c1 = c * g - b * h, c2 = b * g - c * d, det = a * c0 + b * c1 + c * c2, x = [(c0 * B[0] + c1 * B[1] + c2 * B[2]) / det, (c1 * B[0] + (a * h - c * c) * B[1] + (b * c - a * g) * B[2]) / det, (c2 * B[0] + (b * c - a * g) * B[1] + (a * d - b * b) * B[2]) / det];
    const lo = [X[i], Y[j], Z[k]], hi = [X[i + 1], Y[j + 1], Z[k + 1]]; cell[id(i, j, k)] = P.length; P.push(x.map((v, w) => { const slack = 0.4 * (hi[w] - lo[w]); return K.clamp(v + mid[w], lo[w] - slack, hi[w] + slack); })); // a corner may sit a little outside its own cell; clamping it hard is what makes an edge toothed
     N.push(av); sharp.push(hits.some((q) => q.n[0] * av[0] + q.n[1] * av[1] + q.n[2] * av[2] < cosC));
  }
  // faces; a vertex on a hard edge gets one normal per side, taken just inside that face
  const pos = [], nor = [], idx = [], made = new Map(), corner = (v, mid) => {
    const p = P[v]; let n = N[v], key = v; if (sharp[v]) { n = grad(p.map((q, w) => q + (mid[w] - q) * 0.3)); key = `${v},${n.map((q) => Math.round(q * 12))}`; } let i = made.get(key); if (i === undefined) { i = pos.length / 3; made.set(key, i); pos.push(...p); nor.push(...n); } return i;
  }, tri = (a, b, c) => { const m = [0, 1, 2].map((w) => (P[a][w] + P[b][w] + P[c][w]) / 3); idx.push(corner(a, m), corner(b, m), corner(c, m)); }, far = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1], P[a][2] - P[b][2]);
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; const [q, r, s, t] = flip ? [a, d, c, b] : [a, b, c, d]; if (far(q, s) <= far(r, t)) { tri(q, r, s); tri(q, s, t); } else { tri(q, r, t); tri(r, s, t); } };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = F[id(i, j, k)] < 0;
    if (j && k && v !== F[id(i + 1, j, k)] < 0) quad(cell[id(i, j - 1, k - 1)], cell[id(i, j, k - 1)], cell[id(i, j, k)], cell[id(i, j - 1, k)], !v);
    if (i && k && v !== F[id(i, j + 1, k)] < 0) quad(cell[id(i - 1, j, k - 1)], cell[id(i - 1, j, k)], cell[id(i, j, k)], cell[id(i, j, k - 1)], !v);
    if (i && j && v !== F[id(i, j, k + 1)] < 0) quad(cell[id(i - 1, j - 1, k)], cell[id(i, j - 1, k)], cell[id(i, j, k)], cell[id(i - 1, j, k)], !v);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); return g;
}

/** Signed distance to a closed 2D outline: (a, b) -> d, negative inside. */
export function outline(pts) {
  const n = pts.length; return (a, b) => {
    let d = Infinity, s = 1; for (let i = 0, j = n - 1; i < n; j = i++) { const [ax, ay] = pts[i], [bx, by] = pts[j], ex = bx - ax, ey = by - ay, wx = a - ax, wy = b - ay, t = K.clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)), qx = wx - ex * t, qy = wy - ey * t; d = Math.min(d, qx * qx + qy * qy); const c1 = b >= ay, c2 = b < by, c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s; } return s * Math.sqrt(d);
  };
}
/** Round bars along an axis, for adding and boring: rod('y', [cx, cz], radius, from, to). */
export const rod = (axis, [u, v], r, a, b) => (axis === 'x' ? (p) => Math.max(Math.hypot(p[1] - u, p[2] - v) - r, a - p[0], p[0] - b) : axis === 'y' ? (p) => Math.max(Math.hypot(p[0] - u, p[2] - v) - r, a - p[1], p[1] - b) : (p) => Math.max(Math.hypot(p[0] - u, p[1] - v) - r, a - p[2], p[2] - b));

/** Turns a closed skin inside out: the wall of a cavity. */
export function invert(g) { const x = g.index.array, n = g.attributes.normal.array; for (let k = 0; k < x.length; k += 3) [x[k + 1], x[k + 2]] = [x[k + 2], x[k + 1]]; for (let k = 0; k < n.length; k++) n[k] = -n[k]; return g; }
/** Open-topped box with walls, from y = 0 to h. profile: outside, [[offset, y], …]. hole: radius of an opening in the floor. */
export function tub(w, d, h, { r = 14, wall = 4.5, floor = 5, profile, hole = 0, seg = 6 } = {}) {
  const out = K.rrect(w, d, r, seg), last = profile[profile.length - 1][0], inR = K.rrect(w - 2 * wall, d - 2 * wall, Math.max(2, r - wall), seg), at = (ring, y, down) => K.xf(ring, { r: [down ? 90 : -90, 0, 0], p: [0, y, 0] }), hc = hole ? [K.circlePts(hole, 48)] : [];
  const grow = (o) => K.rrect(w + 2 * o, d + 2 * o, Math.max(1, r + o), seg);
  return K.merge(K.mould(out, profile, { cap: false }), invert(K.mould(inR, [[0, floor], [0, h]], { cap: false })), at(K.flat(grow(last), [inR]), h, false), at(K.flat(grow(profile[0][0]), hc), 0, true), at(K.flat(inR, hc), floor, false), ...(hole ? [K.lathe([[hole, floor], [hole, 0]], { seg: 48 })] : []));
}
/** Polyline with its corners bent to a radius, as a tube bender leaves them. */
export function bent(pts, r, n = 7) {
  const out = [pts[0]]; for (let i = 1; i < pts.length - 1; i++) { const V = (p) => new THREE.Vector3(...p), b = V(pts[i]), u = V(pts[i - 1]).sub(b), v = V(pts[i + 1]).sub(b), ang = u.angleTo(v), k = Math.min(r / Math.tan(ang / 2), u.length() * 0.49, v.length() * 0.49), R = k * Math.tan(ang / 2); u.normalize(); v.normalize(); const c = b.clone().add(u.clone().add(v).normalize().multiplyScalar(R / Math.sin(ang / 2))), a = b.clone().addScaledVector(u, k).sub(c), e = b.clone().addScaledVector(v, k).sub(c), w = a.angleTo(e), ax = a.clone().cross(e).normalize(); for (let q = 0; q <= n; q++) out.push(c.clone().add(a.clone().applyAxisAngle(ax, w * q / n)).toArray()); } out.push(pts[pts.length - 1]); return out;
}

/** Ball of a ball valve, centred, bore along z: sphere R, bore r, and a stem slot along x (half width w, floor at y = h). Built in cylinder coordinates about the bore, so both port edges are true circles. */
export function valveBall(R, r, w, h, { seg = 96, edge = 1.2 } = {}) {
  const at = (z) => Math.sqrt(R * R - z * z), ze = Math.sqrt(R * R - (r + edge) ** 2), lim = Math.acos(h / at(w)), n = Math.max(6, Math.round(seg * lim / Math.PI)), angles = [...K.range(n + 1, (i) => Math.PI / 2 - lim + 2 * lim * i / n), ...K.range(seg - n - 1, (i) => Math.PI / 2 + lim + (K.TAU - 2 * lim) * (i + 1) / (seg - n))], N = angles.length;
  const m = Math.round(seg / 7), arc = (a, b, k) => K.range(k + 1, (i) => { const u = K.lerp(Math.asin(a / R), Math.asin(b / R), i / k); return [R * Math.sin(u), 0]; });
  // closed profile round the wall: bore, port edge, sphere, slot, sphere, port edge
  const rows = [[-ze + 0.2, 'b'], [ze - 0.2, 'b'], ...arc(ze, w, m).map(([z]) => [z, 's']), [w, 'f'], [-w, 'f'], ...arc(-w, -ze, m).map(([z]) => [z, 's'])], pos = [], idx = [];
  for (const [z, kind] of rows) for (let j = 0; j < N; j++) { const a = angles[j], full = at(z), q = kind === 'b' ? r : kind === 'f' && j <= n ? Math.min(full, h / Math.sin(a)) : full; pos.push(q * Math.cos(a), q * Math.sin(a), z); }
  for (let i = 0; i < rows.length; i++) for (let j = 0; j < N; j++) { const a = i * N + j, b = i * N + (j + 1) % N, c = ((i + 1) % rows.length) * N + j, e = ((i + 1) % rows.length) * N + (j + 1) % N; idx.push(a, c, b, b, c, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); return K.soften(g, 24);
}
