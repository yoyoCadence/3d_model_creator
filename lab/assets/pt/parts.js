// Geometry helpers for the transmitter: castings from distance fields with bored passages, drilled plates, lugged covers, hollow tubes, membranes.
import * as K from '../../kit/index.js';
const { THREE, TAU, range, clamp, lathe, merge, xf, sdf, grid } = K;

/** Colour a solid gets where the section plane cuts it. */
export const cut = (o, color) => { o.traverse((q) => { if (q.isMesh) q.userData.cut = color; }); return o; };

// ---- distance fields: cylinders along the three axes with rounded rims. c = the two other coordinates of the axis.
const rod = (R, a, b, k, rad, ax) => (p) => { const u = rad(p) - R + k, v = Math.max(a - ax(p), ax(p) - b) + k; return Math.min(Math.max(u, v), 0) + Math.hypot(Math.max(u, 0), Math.max(v, 0)) - k; };
export const cylX = (R, a, b, [y, z] = [0, 0], k = 0.1) => rod(R, a, b, k, (p) => Math.hypot(p[1] - y, p[2] - z), (p) => p[0]);
export const cylY = (R, a, b, [x, z] = [0, 0], k = 0.1) => rod(R, a, b, k, (p) => Math.hypot(p[0] - x, p[2] - z), (p) => p[1]);
export const cylZ = (R, a, b, [x, y] = [0, 0], k = 0.1) => rod(R, a, b, k, (p) => Math.hypot(p[0] - x, p[1] - y), (p) => p[2]);
export const cone = (r0, r1, a, b) => (p) => { const t = clamp((p[1] - a) / (b - a)); return Math.max(Math.hypot(p[0], p[2]) - r0 - (r1 - r0) * t, a - p[1], p[1] - b); };

/** Field -> mesh by dual contouring (from assets/cv/cast.js): a vertex sits where the tangent planes of its cell meet, so bored and faced edges stay sharp while blends stay smooth. */
export function casting(f, bounds, cell, uv = 60, crease = 32) {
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
  for (const q of quads) { const [a, b, c, d] = q.map((r) => cells.get(r)); if (!a || !b || !c || !d) continue; const L = (p, r) => Math.hypot(p.v[0] - r.v[0], p.v[1] - r.v[1], p.v[2] - r.v[2]); for (const t of L(a, c) <= L(b, d) ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) { const m = [0, 1, 2].map((s) => (t[0].v[s] + t[1].v[s] + t[2].v[s]) / 3); idx.push(...t.map((e) => corner(e, m))); } }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(Nn.flatMap((q) => { const l = Math.hypot(...q.n) || 1; return q.n.map((v) => v / l); }), 3)); G.setIndex(idx); return K.boxUV(G, uv);
}

/** Rounded rectangular plate from y0 to y1 with turned holes: holes = [{ x, z, prof: [[r, y], …] bottom to top }]. A profile that ends on r = 0 is a blind hole. */
export function drilled(w, d, r, y0, y1, bevel, holes, { seg = 28 } = {}) {
  const base = K.rrect(w - 2 * bevel, d - 2 * bevel, Math.max(0.5, r - bevel), 6), face = (y, up) => { const list = holes.filter((h) => (up ? h.prof.at(-1) : h.prof[0])[0] > 0 && Math.abs((up ? h.prof.at(-1) : h.prof[0])[1] - y) < 1e-6).map((h) => K.circlePts((up ? h.prof.at(-1) : h.prof[0])[0], seg, h.x, up ? -h.z : h.z)); return xf(K.flat(base, list), { r: [up ? -90 : 90, 0, 0], p: [0, y, 0] }); };
  return merge(K.mould(base, [[0, y0], [bevel, y0 + bevel], [bevel, y1 - bevel], [0, y1]], { cap: false }), face(y0, false), face(y1, true), ...holes.map((h) => xf(lathe(h.prof.slice().reverse(), { seg }), { p: [h.x, 0, h.z] })));
}

/** Lathe whose radius swells into eight finger lugs: profile [[r, y, k], …], k = how much of the lug this point takes (0 … 1). */
export function lugged(profile, lugs = 8, h = 2.2, seg = 128) {
  const lug = (a) => { const q = clamp((Math.cos(a * lugs) + 0.25) / 0.5); return h * q * q * (3 - 2 * q); }, runs = [[profile[0]]];
  for (let i = 1; i < profile.length; i++) { runs.at(-1).push(profile[i]); if (i < profile.length - 1) { const [a, b, c] = [profile[i - 1], profile[i], profile[i + 1]], u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - b[1], c[0] - b[0]); if (Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) > 0.5) runs.push([b]); } }
  return merge(...runs.map((r) => grid(r.map(([rad, y, k = 0]) => range(seg, (j) => { const a = TAU * j / seg, q = rad + k * lug(a); return [q * Math.cos(a), y, -q * Math.sin(a)]; })), { closeV: true, flip: true })));
}
/** Ring grooves that read as a thread in the cut and on the bench: points for a lathe profile from y0 to y1. */
export const ribs = (r, y0, y1, pitch = 1.6, depth = 0.7) => { const n = Math.max(2, Math.round(Math.abs(y1 - y0) / pitch)); return range(n, (i) => [[r - depth, y0 + (y1 - y0) * i / n], [r, y0 + (y1 - y0) * (i + 0.5) / n]]).flat(); };

/** Tube with a real wall along a path of points. */
export function tubeWall(path, ro, ri, { seg = 60, ring = 20, raw = false } = {}) {
  const o = K.sweep(path, { r: ro, seg, ring, caps: false, raw }), i = K.sweep(path, { r: ri, seg, ring, caps: false, raw }), x = i.index.array, n = i.attributes.normal.array; for (let k = 0; k < x.length; k += 3) [x[k + 1], x[k + 2]] = [x[k + 2], x[k + 1]]; for (let k = 0; k < n.length; k++) n[k] = -n[k];
  const row = (g, last) => { const p = g.attributes.position, W = ring + 1, s = last ? p.count - W : 0; return range(W, (j) => [p.getX(s + j), p.getY(s + j), p.getZ(s + j)]); };
  return merge(o, i, grid([row(o, false), row(i, false)]), grid([row(i, true), row(o, true)]));
}

/** Thin disc (axis y, rim at radius R) whose middle can be pushed along y: a skin on two bones, one held by the rim, one in the middle. moves(y): false for the face that stays put. */
export function membrane(g, R, material, name, moves = () => true) {
  const P = g.attributes.position, n = P.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const r = Math.min(1, Math.hypot(P.getX(i), P.getZ(i)) / R), w = !moves(P.getY(i)) ? 0 : (1 - r * r) ** 2; si.set([0, 1, 0, 0], i * 4); sw.set([1 - w, w, 0, 0], i * 4); }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const rimBone = new THREE.Bone(), mid = new THREE.Bone(), m = new THREE.SkinnedMesh(g, material); rimBone.name = `${name}_rim`; mid.name = `${name}_mid`; rimBone.add(mid); m.name = name; m.add(rimBone); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton([rimBone, mid])); m.frustumCulled = false;
  return { mesh: m, mid };
}
/** Disc with rings of small waves, closed, radii shared by both faces so that a membrane bends evenly. */
export const wavy = (R, t, amp = 0.22, waves = 3) => { const N = 18, y = (r) => (r > 0.25 * R && r < 0.9 * R ? amp * Math.sin((r / R - 0.25) / 0.65 * waves * TAU) : 0), q = range(N + 1, (i) => R * i / N); return merge(lathe([...q.map((r) => [r, y(r) - t / 2]), [R, t / 2]], { seg: 32 }), lathe(q.slice().reverse().map((r) => [r, y(r) + t / 2]), { seg: 32 })); };

/** Seven-segment figure. */
export function digits(g, text, x, y, w, h, gap) {
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' }, t = h * 0.13, bar = (x0, y0, x1, y1) => { const v = Math.abs(x1 - x0) < 1e-6, k = t / 2; g.beginPath(); for (const [a, b] of v ? [[0, 0], [k, k], [k, -k + (y1 - y0)], [0, y1 - y0], [-k, -k + (y1 - y0)], [-k, k]] : [[0, 0], [k, k], [x1 - x0 - k, k], [x1 - x0, 0], [x1 - x0 - k, -k], [k, -k]]) g.lineTo(x0 + a, y0 + b); g.closePath(); g.fill(); };
  for (const c of text) { if (c === '.') { g.fillRect(x - gap * 0.72, y + h - t * 0.8, t, t); continue; } const s = SEG[c] ?? '', e = 1.5, P = { a: [x + e, y, x + w - e, y], b: [x + w, y + e, x + w, y + h / 2 - e], c: [x + w, y + h / 2 + e, x + w, y + h - e], d: [x + e, y + h, x + w - e, y + h], e: [x, y + h / 2 + e, x, y + h - e], f: [x, y + e, x, y + h / 2 - e], g: [x + e, y + h / 2, x + w - e, y + h / 2] }; for (const k of s) bar(...P[k]); x += w + gap; }
}
