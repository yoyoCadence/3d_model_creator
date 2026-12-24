// The two castings (valve body, yoke) as distance fields, and a dual-contouring mesher that keeps machined edges sharp.
// The kit's sdfMesh rounds every edge to about one cell; a casting needs both: soft fillets AND crisp bores, ledges and faces.
import * as K from '../../kit/index.js';
import { D } from './sheet.js';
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

// ---------------------------------------------------------------- fields
const cylY = (r, y0, y1, x = 0, z = 0) => (p) => Math.max(Math.hypot(p[0] - x, p[2] - z) - r, y0 - p[1], p[1] - y1);
const roundCyl = (x, y0, y1, r, k) => (p) => { const a = Math.hypot(p[0] - x, p[2]) - r + k, b = Math.abs(p[1] - (y0 + y1) / 2) - (y1 - y0) / 2 + k; return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - k; };
/** Table sampled every half unit and joined by straight lines (steps would show as ragged shading), because the fields ask a million times. */
function lut(rows) { const T = K.table(rows), x0 = rows[0][0], x1 = rows[rows.length - 1][0], N = Math.round((x1 - x0) * 2), L = K.range(N + 1, (i) => { const x = x0 + i / 2, v = [T(x)].flat(); return [...v, ([T(x + 0.5)].flat()[0] - [T(x - 0.5)].flat()[0])]; }); const C = L[0].length; return (x) => { const t = clamp((x - x0) * 2, 0, N - 1e-6), i = Math.floor(t), u = t - i, a = L[i], b = L[i + 1], out = []; for (let c = 0; c < C; c++) out.push(a[c] + (b[c] - a[c]) * u); return out; }; }

/** Valve body: { outer, solid }. The outside is the cores grown by the wall, which is how a pattern maker thinks. */
export function bodyField() {
  const B = D.body, back = D.ff / 2 - D.flange.t;
  // a tube through the stations; past its inner end it closes with a round cap (a flat cut there leaves a crease right through the blends)
  const passage = (rows, past) => { const T = lut(rows); return (p) => { const [yc, h, w, s] = T(p[0]), q = Math.min(h, w); return (Math.hypot((p[1] - yc) / h, p[2] / w, Math.max(0, past(p[0])) / q) - 1) * q / Math.sqrt(1 + s * s); }; };
  const xi = B.inlet[B.inlet.length - 1][0], xo = B.outlet[0][0], G = B.gallery, W = B.bowl, N = B.neck;
  const inlet = passage(B.inlet, (x) => x - xi), outlet = passage(B.outlet, (x) => xo - x), gallery = roundCyl(G.x, G.y0, G.y1, G.r, G.round), bowl = sdf.ellipsoid([W.x, W.y, 0], [W.rx, W.ry, W.rz]);
  const upper = sdf.blend(20, inlet, gallery), lower = sdf.blend(22, outlet, bowl); // the two cores; they never blend with each other: what lies between them is the bridge wall
  const grown = sdf.blend(36, sdf.blend(26, inlet, gallery), sdf.blend(28, outlet, bowl)), skin = (p) => grown(p) - B.wall; // the same shapes melt much more on the outside: generous foundry radii
  const outer = sdf.blend(16, sdf.blend(34, skin, roundCyl(0, 24, 104, 98, 14)), roundCyl(0, N.y0, N.y1 + 20, N.r, 6), cylY(B.drain.r, B.drain.y, -96)), slab = (p) => back - Math.abs(p[0]);
  const cavities = sdf.union(upper, lower, cylY(B.guide, 40, B.counter[1] + 1), cylY(B.counter[0], B.counter[1], 140), cylY(B.recess[0], B.recess[1], 140), cylY(B.web[1], B.web[2], 0), cylY(B.web[0], -52, 0), ...K.range(D.bonnet.n, (i) => { const a = i / D.bonnet.n * K.TAU; return cylY(9.9, D.bonnet.studs[0] - 2, 140, D.bonnet.bc * Math.cos(a), D.bonnet.bc * Math.sin(a)); }));
  const shape = sdf.blend(13, outer, slab); return { outer, solid: (p) => Math.max(shape(p), p[1] - N.y1, -cavities(p)), back };
}

/** Yoke: spring barrel, two ribbed legs, collar, top plate. */
export function yokeField() {
  const Y = D.yoke, bar = lut([[180, 84], [430, 84.4], ...Y.barrel, [800, 98.6]]), leg = lut(Y.leg), T = Y.legT, [y0, y1] = [Y.leg[0][0], Y.leg[Y.leg.length - 1][0]];
  const box2 = (a, b, k) => Math.hypot(Math.max(a + k, 0), Math.max(b + k, 0)) + Math.min(Math.max(a, b) + k, 0) - k;
  const barrel = (p) => { const a = Math.hypot(p[0], p[2]) - bar(p[1])[0], b = Y.barrel[0][0] - p[1], m = Math.max(0, 16 - Math.abs(a - b)) / 16; return Math.max(Math.max(a, b) + m * m * 4, p[1] - Y.plate[1] - 4); }, window = (p) => { const y = p[1] - 500, w = 74; return y < 0 ? Math.abs(p[0]) - w : (Math.hypot(p[0] / w, y / (Y.crown - 500)) - 1) * 44; };
  const legs = (p) => { const [x, h, s] = leg(p[1]), u = Math.abs(p[0]) - x, k = 1 / Math.sqrt(1 + s * s), rib = Y.rib * K.smooth(515, 440, p[1]) * K.smooth(206, 240, p[1]), a = box2(Math.abs(u) - T, Math.abs(p[2]) - h, 7), b = box2(Math.abs(u - T) - rib / 2, Math.abs(p[2]) - 10, 8), m = Math.max(0, 9 - Math.abs(a - b)) / 9; return Math.max((Math.min(a, b) - m * m * 2.25) * k, y0 - p[1], p[1] - y1 - 10); }; // m: the rib melts into the leg over 9 mm
  // towards the top the flat leg takes the curve of the barrel, outside and inside, and sinks into its wall
  const arms = (p) => { const r = Math.hypot(p[0], p[2]), R = bar(p[1])[0], k = K.smooth(524, 425, p[1]); return Math.max(legs(p), r - (R - 5 + 46 * k), R - 6 - 60 * k - r); };
  const shell = (p) => Math.max(barrel(p), -window(p)), hollow = (p) => Math.max(Math.hypot(p[0], p[2]) - bar(p[1])[0] + Y.wall + 18 * (1 - K.smooth(425, 482, p[1])), 425 - p[1], p[1] - Y.plate[1]); // the bore tapers out between the legs instead of ending in a shelf
  const [cr, c0, c1] = Y.collar, port = (p) => Math.max(Math.hypot(p[1] - Y.port, p[2]) - 10.5, 90 - p[0], p[0] - 122);
  const solid = sdf.blend(5, sdf.blend(14, shell, arms, roundCyl(0, c0, c1, cr, 7)), roundCyl(0, Y.plate[1], Y.plate[2], Y.plate[0], 2.5), port);
  return (p) => Math.max(solid(p), -hollow(p), 35.8 - Math.hypot(p[0], p[2]) + (p[1] < 420 ? 0 : -1e3), p[1] > 700 ? 17 - Math.hypot(p[0], p[2]) : -1e3, c0 - p[1], p[1] - Y.plate[2]);
}
