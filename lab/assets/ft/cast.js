// The forged centre block as a distance field: barrel, eight slanted bosses, pad and pressure tap melted together, then drilled.
// castMesh is the dual-contouring mesher of assets/cv/cast.js (sharp machined edges AND soft fillets); copied so this folder stands alone.
import * as K from '../../kit/index.js';
import { D, PORTS, STATIONS, TAP } from './sheet.js';
const { THREE, clamp, sdf } = K;

/** Field -> mesh. Vertices sit where the tangent planes of a cell's crossings meet, so edges and corners come out exact.
 *  keep(x, y, z) drops triangles by their middle point (openings that another part of the skin closes). */
export function castMesh(f, bounds, cell, { keep = null, crease = 32 } = {}) {
  const n = bounds.map(([a, b]) => Math.ceil((b - a) / cell) + 1), o = bounds.map(([a]) => a), [nx, ny, nz] = n, at = (i, j, k) => i + nx * (j + ny * k), F = new Float32Array(nx * ny * nz);
  const pos = (i, j, k) => [o[0] + i * cell, o[1] + j * cell, o[2] + k * cell];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[at(i, j, k)] = f(pos(i, j, k));
  const grad = (p, e = 0.06) => { const g = [f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])], l = Math.hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l]; };
  const cells = new Map(), quads = [], step = [1, nx, nx * ny];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = at(i, j, k), a = F[c]; for (let d = 0; d < 3; d++) {
      const b = F[c + step[d]]; if (a < 0 === b < 0) continue; const u = (d + 1) % 3, v = (d + 2) % 3, ijk = [i, j, k]; if (!ijk[u] || !ijk[v]) continue;
      // two regula falsi steps: the field is not an exact distance
      const p = pos(i, j, k), base = p[d]; let lo = 0, hi = 1, fa = a, fb = b, t = 0; for (let s = 0; s < 3; s++) { t = lo + (hi - lo) * fa / (fa - fb); p[d] = base + t * cell; const q = f(p); if (q < 0 === fa < 0) { lo = t; fa = q || fa * 1e-6; } else { hi = t; fb = q; } }
      const g = grad(p), ring = [c - step[u] - step[v], c - step[v], c, c - step[u]]; for (const r of ring) { let e = cells.get(r); if (!e) cells.set(r, e = { h: [], v: null }); e.h.push(p, g); }
      quads.push(a < 0 ? ring : ring.reverse());
    }
  }
  for (const [id, e] of cells) { // least squares: distance to every tangent plane, plus a weak pull to the mean point
    const m = [0, 0, 0], N = e.h.length / 2; for (let i = 0; i < e.h.length; i += 2) for (let d = 0; d < 3; d++) m[d] += e.h[i][d] / N;
    let [a, b, c, d, g, h] = [0.06, 0, 0, 0.06, 0, 0.06]; const r = [0, 0, 0]; for (let i = 0; i < e.h.length; i += 2) { const p = e.h[i], q = e.h[i + 1], w = q[0] * (p[0] - m[0]) + q[1] * (p[1] - m[1]) + q[2] * (p[2] - m[2]); a += q[0] * q[0]; b += q[0] * q[1]; c += q[0] * q[2]; d += q[1] * q[1]; g += q[1] * q[2]; h += q[2] * q[2]; for (let s = 0; s < 3; s++) r[s] += q[s] * w; }
    const A = d * h - g * g, B = c * g - b * h, C = b * g - c * d, det = a * A + b * B + c * C, x = [(A * r[0] + B * r[1] + C * r[2]) / det, (B * r[0] + (a * h - c * c) * r[1] + (b * c - a * g) * r[2]) / det, (C * r[0] + (b * c - a * g) * r[1] + (a * d - b * b) * r[2]) / det];
    const i = id % nx, j = Math.floor(id / nx) % ny, k = Math.floor(id / (nx * ny)), lo = pos(i, j, k); e.v = m.map((q, s) => clamp(q + x[s], lo[s] - cell * 0.1, lo[s] + cell * 1.1)); e.g = [];
  }
  // normals come from the field a little inside each triangle, so the two sides of a sharp edge keep their own
  const P = [], Nn = [], idx = [], cos = Math.cos(crease * K.RAD);
  const corner = (e, m) => { const g = grad([0, 1, 2].map((s) => e.v[s] * 0.7 + m[s] * 0.3)); for (const q of e.g) { const l = Math.hypot(...q.n); if ((q.n[0] * g[0] + q.n[1] * g[1] + q.n[2] * g[2]) / l > cos) { for (let s = 0; s < 3; s++) q.n[s] += g[s]; return q.i; } } const q = { n: g, i: P.length / 3 }; P.push(...e.v); Nn.push(q); e.g.push(q); return q.i; };
  for (const q of quads) { const [a, b, c, d] = q.map((r) => cells.get(r)); if (!a || !b || !c || !d) continue; const L = (p, r) => Math.hypot(p.v[0] - r.v[0], p.v[1] - r.v[1], p.v[2] - r.v[2]); for (const t of L(a, c) <= L(b, d) ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) { const m = [0, 1, 2].map((s) => (t[0].v[s] + t[1].v[s] + t[2].v[s]) / 3); if (keep && !keep(...m)) continue; idx.push(...t.map((e) => corner(e, m))); } }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(Nn.flatMap((q) => { const l = Math.hypot(...q.n) || 1; return q.n.map((v) => v / l); }), 3)); G.setIndex(idx); return K.boxUV(G, 70);
}

// ---------------------------------------------------------------- the body, centre of the bore at the origin
const T = D.td, B = D.body;
/** Straight cylinder of radius r along a unit vector d through c, from s0 to s1. */
const rod = (c, d, r, s0, s1) => (p) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], s = x * d[0] + y * d[1] + z * d[2]; return Math.max(Math.hypot(x - s * d[0], y - s * d[1], z - s * d[2]) - r, s0 - s, s - s1); };
/** Same, narrowing by half the taper on its way out: a boss with draft, as the die needs it. */
const cone = (c, d, r, draft, s0, s1) => (p) => { const x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], s = x * d[0] + y * d[1] + z * d[2]; return Math.max(Math.hypot(x - s * d[0], y - s * d[1], z - s * d[2]) - r - draft * (s1 - s), s0 - s, s - s1); };
export const SEAT = 34;                                                // the transducer's shoulder sits here, measured from its window
export function bodyField() {
  const P = PORTS.map((p) => ({ ...p, c: p.at(0).map((v, i) => v - (i === 1 ? D.H : 0)), back: p.s0 + p.half / Math.sin(D.angle * K.RAD) }));
  const barrel = (p) => (Math.hypot(p[1], p[2]) - D.flange.neck / 2 - (B.ro - D.flange.neck / 2) * K.smooth(B.half - 2, B.cone, Math.abs(p[0]))) * 0.85;
  const bosses = P.map((p) => cone(p.c, p.dir, T.boss, 0.07, -30, STATIONS.S1)), pad = sdf.box([0, B.pad - 30, 0], [B.padW / 2, 30, B.padD / 2], 5), tap = cone([0, 0, 0], TAP, D.tap.boss, 0.08, 70, D.tap.out);
  // each boss melts into the barrel, never into its neighbour: the fillets stay clean
  const outer = (p) => { const b = barrel(p); let m = b; for (const q of [...bosses, tap, pad]) { const d = q(p); if (d > 14 && b > 14) continue; const k = 13, h = clamp(0.5 + 0.5 * (b - d) / k); m = Math.min(m, K.lerp(b, d, h) - k * h * (1 - h)); } return m; };
  // the mouths of the outer pair graze the bore wall: a 3 mm blend there is the deburred edge, and it keeps the mesh free of slivers
  const drills = P.map((p) => rod(p.c, p.dir, T.hole, -p.back, SEAT + 1)), mouth = (p) => { const a = Math.hypot(p[1], p[2]) - D.R; let b = Infinity; for (const f of drills) b = Math.min(b, f(p)); const h = clamp(0.5 + 0.5 * (b - a) / 3); return K.lerp(b, a, h) - 3 * h * (1 - h); };
  const holes = [mouth, ...P.map((p) => rod(p.c, p.dir, 17, SEAT, STATIONS.S1 + 5)), rod([0, 0, 0], TAP, D.tap.bore, 60, D.tap.out), rod([0, 0, 0], TAP, 10.2, D.tap.out - 17, D.tap.out + 5)];
  const trim = (p) => (Math.hypot(p[1], p[2]) - D.flange.neck / 2 - 1.7 * (B.half - Math.abs(p[0]))) * 0.5; // fillets must not swell past the weld end
  return (p) => { let h = Infinity; for (const f of holes) h = Math.min(h, f(p)); return Math.max(outer(p), trim(p), Math.abs(p[0]) - B.half, p[1] - B.pad, -h); };
}
