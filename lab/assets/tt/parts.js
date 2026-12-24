// Turned parts that screw together: mating threads, polygon bodies, lugged covers, and the mesher for the housing casting.
import * as K from '../../kit/index.js';
const { TAU, RAD, THREE, clamp, lerp, range, merge } = K;

/**
 * One flank surface of a screw thread, axis y, right-handed. Rows of the grid follow the helix, so crest and root stay sharp with two rows per turn.
 *   R(y)     crest radius of the MALE thread at height y (a slope makes it a taper thread)
 *   inside   true: the female thread that fits it, larger by gap. Both use the same R, pitch and ref, so the two mesh exactly in a section.
 *   k0, k1   what the thread fades to at its ends: 0 = root radius (start of a male thread), 1 = crest radius (mouth of a female thread)
 */
export function helix({ R, y0, y1, pitch, depth, gap = 0.1, inside = false, k0 = inside ? 1 : 0, k1 = inside ? 1 : 0, seg = 48, ref = 0 }) {
  const fade = pitch * 0.8, i0 = Math.floor((y0 - ref) / pitch * 2) - 2, i1 = Math.ceil((y1 - ref) / pitch * 2) + 1;
  const g = K.grid(range(i1 - i0 + 1, (n) => range(seg + 1, (j) => {
    const i = i0 + n, a = TAU * j / seg, y = clamp(ref + pitch * (i / 2 + j / seg), y0, y1); let k = i % 2 === 0 ? 1 : 0;
    if (y - y0 < fade) k = lerp(k0, k, (y - y0) / fade); if (y1 - y < fade) k = lerp(k1, k, (y1 - y) / fade);
    const r = R(y) - depth * (1 - k) + (inside ? gap : 0); return [r * Math.cos(a), y, -r * Math.sin(a)];
  })), { flip: !inside });
  return K.soften(thin(g), 38);
}
/** Radius where a thread ends, for the turned face that continues it. */
export const endR = (R, y, depth, k, gap = 0) => R(y) - depth * (1 - k) + gap;
// rows pushed against the ends of the thread have collapsed to nothing: drop those triangles
function thin(g) {
  const p = g.attributes.position, x = g.index.array, out = [], v = (i) => new THREE.Vector3().fromBufferAttribute(p, i);
  for (let k = 0; k < x.length; k += 3) { const a = v(x[k]), b = v(x[k + 1]).sub(a), c = v(x[k + 2]).sub(a); if (b.cross(c).length() > 1e-6) out.push(x[k], x[k + 1], x[k + 2]); }
  g.setIndex(out); return g;
}

/** Side skin of a chamfered hexagon or octagon, open at both ends, where it meets a turned face of radius ends(af). */
export const ends = (af) => af / 2 * 0.97;
export function prism(af, y0, y1, { sides = 6, seg = 8, chamfer = 'both' } = {}) {
  const s = TAU / sides, N = sides * seg, corner = af / 2 / Math.cos(s / 2), R0 = ends(af), dc = (corner - R0) * 0.62, top = chamfer !== 'bottom', bot = chamfer !== 'top';
  // four rows are enough when the middle two lie exactly on the curve where the chamfer cone cuts the flats
  const wall = (a) => af / 2 / Math.cos(((a % s) + s) % s - s / 2), cut = (r) => (r - R0) / (corner - R0) * dc;
  const row = (f) => range(N, (j) => { const a = TAU * j / N, w = wall(a), [r, y] = f(w); return [r * Math.cos(a), y, -r * Math.sin(a)]; });
  const rows = [row(() => [R0, y0]), row((w) => (bot ? [w, y0 + cut(w)] : [w, y0])), row((w) => (top ? [w, y1 - cut(w)] : [w, y1])), row(() => [R0, y1])];
  return K.soften(K.grid(rows, { closeV: true, flip: true, uv: () => [0, 0] }), 20); // no turning marks on milled flats
}

/** Outside of a cover: a turned profile [[r, y, lug], …] whose lug column adds grip lugs round the rim. */
export function lugged(profile, count, seg) {
  const lug = (a) => clamp((Math.cos((a - Math.PI / 2) * count) + 0.15) / 0.5); // one lug on top
  return K.soften(K.grid(profile.map(([r, y, k = 0]) => range(seg, (j) => { const a = TAU * j / seg, q = r + k * lug(a); return [q * Math.cos(a), y, -q * Math.sin(a)]; })), { closeV: true, flip: true }), 30);
}

/** Distance field -> mesh by dual contouring: fillets stay soft, machined edges stay sharp (taken over from the control valve's cast.js). */
export function castMesh(f, bounds, cell, { crease = 32, tile = 70 } = {}) {
  const n = bounds.map(([a, b]) => Math.ceil((b - a) / cell) + 1), o = bounds.map(([a]) => a), [nx, ny, nz] = n, at = (i, j, k) => i + nx * (j + ny * k), F = new Float32Array(nx * ny * nz), pos = (i, j, k) => [o[0] + i * cell, o[1] + j * cell, o[2] + k * cell];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[at(i, j, k)] = f(pos(i, j, k));
  const grad = (p, e = 0.06) => { const g = [f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])], l = Math.hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l]; };
  const cells = new Map(), quads = [], step = [1, nx, nx * ny];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = at(i, j, k), a = F[c]; for (let d = 0; d < 3; d++) {
      const b = F[c + step[d]]; if (a < 0 === b < 0) continue; const u = (d + 1) % 3, v = (d + 2) % 3, ijk = [i, j, k]; if (!ijk[u] || !ijk[v]) continue;
      const p = pos(i, j, k), base = p[d]; let lo = 0, hi = 1, fa = a, fb = b, t = 0; for (let s = 0; s < 3; s++) { t = lo + (hi - lo) * fa / (fa - fb); p[d] = base + t * cell; const q = f(p); if (q < 0 === fa < 0) { lo = t; fa = q || fa * 1e-6; } else { hi = t; fb = q; } }
      const g = grad(p), ring = [c - step[u] - step[v], c - step[v], c, c - step[u]]; for (const r of ring) { let e = cells.get(r); if (!e) cells.set(r, e = { h: [], v: null }); e.h.push(p, g); } quads.push(a < 0 ? ring : ring.reverse());
    }
  }
  for (const [id, e] of cells) { // least squares: distance to every tangent plane, plus a weak pull to the mean point
    const m = [0, 0, 0], N = e.h.length / 2; for (let i = 0; i < e.h.length; i += 2) for (let d = 0; d < 3; d++) m[d] += e.h[i][d] / N;
    let [a, b, c, d, g, h] = [0.06, 0, 0, 0.06, 0, 0.06]; const r = [0, 0, 0]; for (let i = 0; i < e.h.length; i += 2) { const p = e.h[i], q = e.h[i + 1], w = q[0] * (p[0] - m[0]) + q[1] * (p[1] - m[1]) + q[2] * (p[2] - m[2]); a += q[0] * q[0]; b += q[0] * q[1]; c += q[0] * q[2]; d += q[1] * q[1]; g += q[1] * q[2]; h += q[2] * q[2]; for (let s = 0; s < 3; s++) r[s] += q[s] * w; }
    const A = d * h - g * g, B = c * g - b * h, C = b * g - c * d, det = a * A + b * B + c * C, x = [(A * r[0] + B * r[1] + C * r[2]) / det, (B * r[0] + (a * h - c * c) * r[1] + (b * c - a * g) * r[2]) / det, (C * r[0] + (b * c - a * g) * r[1] + (a * d - b * b) * r[2]) / det];
    const i = id % nx, j = Math.floor(id / nx) % ny, k = Math.floor(id / (nx * ny)), lo = pos(i, j, k); e.v = m.map((q, s) => clamp(q + x[s], lo[s] - cell * 0.1, lo[s] + cell * 1.1)); e.g = [];
  }
  const P = [], Nn = [], idx = [], cos = Math.cos(crease * RAD), L = (p, r) => Math.hypot(p.v[0] - r.v[0], p.v[1] - r.v[1], p.v[2] - r.v[2]);
  // normals come from the field a little inside each triangle, so the two sides of a sharp edge keep their own
  const corner = (e, m) => { const g = grad([0, 1, 2].map((s) => e.v[s] * 0.7 + m[s] * 0.3)); for (const q of e.g) { const l = Math.hypot(...q.n); if ((q.n[0] * g[0] + q.n[1] * g[1] + q.n[2] * g[2]) / l > cos) { for (let s = 0; s < 3; s++) q.n[s] += g[s]; return q.i; } } const q = { n: g, i: P.length / 3 }; P.push(...e.v); Nn.push(q); e.g.push(q); return q.i; };
  for (const q of quads) { const [a, b, c, d] = q.map((r) => cells.get(r)); if (!a || !b || !c || !d) continue; for (const t of L(a, c) <= L(b, d) ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) { const m = [0, 1, 2].map((s) => (t[0].v[s] + t[1].v[s] + t[2].v[s]) / 3); idx.push(...t.map((e) => corner(e, m))); } }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(Nn.flatMap((q) => { const l = Math.hypot(...q.n) || 1; return q.n.map((v) => v / l); }), 3)); G.setIndex(idx); return K.boxUV(G, tile);
}

/** Skin of a pipe along x between radii ri and ro with a round branch hole on top: [skins]. The hole lies in the plan view, radius h. */
export function drilledPipe({ ro, ri, half, h, seg = 96 }) {
  const Q = 40, N = 96; // Q: half size of the square patch round the hole, measured along the surface
  const skin = (R, flip) => {
    const on = (x, s) => [x, R * Math.cos(s / R), R * Math.sin(s / R)], Qs = Q, patch = K.grid(range(17, (i) => range(N, (j) => { const a = TAU * j / N, c = Math.cos(a), s = Math.sin(a), q = Qs / Math.max(Math.abs(c), Math.abs(s)), t = i / 16, hs = R * Math.asin(h * s / R); return on(lerp(h * c, q * c, t), lerp(hs, q * s, t)); })), { closeV: true, flip: !flip });
    const strip = (x0, x1, a0, a1, n) => K.grid(range(5, (i) => range(n + 1, (j) => on(lerp(x0, x1, i / 4), R * lerp(a0, a1, j / n)))), { flip: !flip }), q = Qs / R;
    const all = merge(patch, strip(-half, 0.4 - Q, 0, TAU, seg), strip(Q - 0.4, half, 0, TAU, seg), strip(-Q, Q, q - 0.01, TAU - q + 0.01, seg));
    const p = all.attributes.position, m = all.attributes.normal, s = flip ? -1 : 1; for (let i = 0; i < p.count; i++) m.setXYZ(i, 0, s * p.getY(i) / R, s * p.getZ(i) / R); // the true normals: the pieces must not show
    return [K.boxUV(all, 60)];
  };
  const wall = K.grid([ro, ri].map((R) => range(N, (j) => { const a = TAU * j / N; return [h * Math.cos(a), Math.sqrt(R * R - (h * Math.sin(a)) ** 2), h * Math.sin(a)]; })), { closeV: true, flip: true });
  const end = (s) => K.grid([ri, ro].map((R) => range(seg, (j) => { const a = TAU * j / seg; return [s * half, R * Math.cos(a), R * Math.sin(a)]; })), { closeV: true, flip: s < 0 });
  return [...skin(ro, false), ...skin(ri, true), wall, end(1), end(-1)];
}
