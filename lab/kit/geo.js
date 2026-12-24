// Geometry toolbox for code-built models. Everything returns an indexed BufferGeometry with position, normal and uv,
// in the asset's own unit, +y up, front facing +z. Points are plain arrays: [x, y, z] or [x, y].
import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const range = (n, fn = (i) => i) => Array.from({ length: n }, (_, i) => fn(i, n));
const V = (p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2] ?? 0));

/** Seeded random numbers: r() in 0..1, r.range(a, b), r.pick(list), r.sign(). Never use Math.random: a rebuild must be identical. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r(); r.pick = (l) => l[Math.floor(r() * l.length)]; r.sign = () => (r() < 0.5 ? -1 : 1);
  return r;
}

/** Perlin noise about -1..1. period (integers) makes it tile. fbm = several octaves. */
export function noise(seed = 1) {
  const r = rng(seed), p = new Uint8Array(512), perm = range(256);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (h, x, y, z) => { const u = (h & 15) < 8 ? x : y, v = (h & 15) < 4 ? y : (h & 15) === 12 || (h & 15) === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
  const n3 = (x, y = 0, z = 0, period = 0) => {
    const w = (i) => (period ? ((i % period) + period) % period : i) & 255;
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z, u = fade(fx), v = fade(fy), q = fade(fz);
    const at = (i, j, k) => grad(p[p[p[w(X + i)] + w(Y + j)] + w(Z + k)], fx - i, fy - j, fz - k);
    return lerp(lerp(lerp(at(0, 0, 0), at(1, 0, 0), u), lerp(at(0, 1, 0), at(1, 1, 0), u), v), lerp(lerp(at(0, 0, 1), at(1, 0, 1), u), lerp(at(0, 1, 1), at(1, 1, 1), u), v), q);
  };
  const fbm = (x, y = 0, z = 0, oct = 4, period = 0) => { let a = 0.5, f = 1, s = 0; for (let i = 0; i < oct; i++) { s += a * n3(x * f, y * f, z * f, period * f); a *= 0.5; f *= 2; } return s; };
  return Object.assign(n3, { fbm });
}

// ------------------------------------------------------------------ curves

/** Smooth curve through points of any dimension (Catmull-Rom). Returns f(t) with t in 0..1; f.points(n) samples it. */
export function spline(pts, closed = false) {
  const N = pts.length, D = pts[0].length, segs = closed ? N : N - 1;
  const at = (i) => (closed ? pts[((i % N) + N) % N] : i < 0 ? pts[0].map((v, k) => 2 * v - pts[1][k]) : i >= N ? pts[N - 1].map((v, k) => 2 * v - pts[N - 2][k]) : pts[i]);
  const f = (t) => {
    const x = closed ? (((t % 1) + 1) % 1) * segs : clamp(t) * segs, i = Math.min(segs - 1, Math.floor(x)), u = x - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], out = [];
    for (let k = 0; k < D; k++) out.push(0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u));
    return out;
  };
  f.points = (n) => range(n, (i) => f(closed ? i / n : i / (n - 1)));
  return f;
}

/** Table of stations read off a drawing: [[x, a, b, …], …] with x rising. Returns f(x) -> [a, b, …] (or a number when there is
 *  one column). Monotone between stations, so it never overshoots the way a spline does. */
export function table(rows) {
  const xs = rows.map((r) => r[0]), cols = rows[0].length - 1, N = xs.length;
  const ms = range(cols, (c) => {
    const y = rows.map((r) => r[c + 1]), d = range(N - 1, (i) => (y[i + 1] - y[i]) / (xs[i + 1] - xs[i])), m = new Array(N);
    m[0] = d[0]; m[N - 1] = d[N - 2];
    for (let i = 1; i < N - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
    return m;
  });
  return (x) => {
    x = clamp(x, xs[0], xs[N - 1]); let i = 0; while (i < N - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    const out = range(cols, (c) => (2 * t3 - 3 * t2 + 1) * rows[i][c + 1] + (t3 - 2 * t2 + t) * h * ms[c][i] + (-2 * t3 + 3 * t2) * rows[i + 1][c + 1] + (t3 - t2) * h * ms[c][i + 1]);
    return cols === 1 ? out[0] : out;
  };
}

/** Points along a curve, evenly spaced by length. */
export function even(pts, n, closed = false) {
  const P = closed ? [...pts, pts[0]] : pts, L = [0];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(...P[i].map((v, k) => v - P[i - 1][k])));
  let j = 0;
  return range(n, (i) => { const s = L[L.length - 1] * i / (closed ? n : n - 1); while (j < P.length - 2 && L[j + 1] < s) j++; const t = L[j + 1] > L[j] ? (s - L[j]) / (L[j + 1] - L[j]) : 0; return P[j].map((v, k) => lerp(v, P[j + 1][k], clamp(t))); });
}
export const pathLength = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(...p.map((v, k) => v - pts[i][k])), 0);

// ------------------------------------------------------------------ 2D outlines

/** Rounds the corners of a polygon. r is one radius or one per corner. */
export function roundPoly(pts, r, seg = 5) {
  const N = pts.length, out = [];
  pts.forEach((b, i) => {
    const a = pts[(i + N - 1) % N], c = pts[(i + 1) % N], ri = Array.isArray(r) ? r[i] : r;
    if (!ri) { out.push(b); return; }
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.min(ri, la / 2, lc / 2);
    const p = [b[0] + (a[0] - b[0]) / la * k, b[1] + (a[1] - b[1]) / la * k], q = [b[0] + (c[0] - b[0]) / lc * k, b[1] + (c[1] - b[1]) / lc * k];
    for (let s = 0; s <= seg; s++) { const t = s / seg; out.push([0, 1].map((d) => (1 - t) ** 2 * p[d] + 2 * t * (1 - t) * b[d] + t * t * q[d])); }
  });
  return out;
}
/** Adds the mirror image (about x = 0) of a right-hand half outline that runs from one centre-line point to the other. */
export const mirrorOutline = (half) => [...half, ...half.slice().reverse().filter(([x]) => Math.abs(x) > 1e-6).map(([x, y]) => [-x, y])];
export const circlePts = (r, n = 24, cx = 0, cy = 0, a0 = 0) => range(n, (i) => [cx + r * Math.cos(a0 + TAU * i / n), cy + r * Math.sin(a0 + TAU * i / n)]);
/** Rounded ellipse-to-square ring: n = 2 is an ellipse, 4 a soft box. Points run counter-clockwise from +x. */
export const superellipse = (a, b, e = 2, count = 32, cx = 0, cy = 0) => range(count, (i) => { const t = TAU * i / count, c = Math.cos(t), s = Math.sin(t); return [cx + a * Math.sign(c) * Math.abs(c) ** (2 / e), cy + b * Math.sign(s) * Math.abs(s) ** (2 / e)]; });

// ------------------------------------------------------------------ surfaces

/** Grid of points -> geometry. rows[i][j] = [x, y, z]; closeV joins each row's end to its start, closeU the last row to the first. */
export function grid(rows, { closeU = false, closeV = false, flip = false, uv = null } = {}) {
  const nu = rows.length, nv = rows[0].length, U = closeU ? nu + 1 : nu, W = closeV ? nv + 1 : nv;
  const pos = new Float32Array(U * W * 3), nor = new Float32Array(U * W * 3), tex = new Float32Array(U * W * 2), idx = [];
  const acc = new Float32Array(nu * nv * 3), P = (i, j) => rows[i % nu][j % nv];
  for (let i = 0; i < U - 1; i++) for (let j = 0; j < W - 1; j++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    const e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], f = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], s = flip ? -1 : 1;
    const n = [s * (e[1] * f[2] - e[2] * f[1]), s * (e[2] * f[0] - e[0] * f[2]), s * (e[0] * f[1] - e[1] * f[0])];
    for (const [x, y] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) { const k = ((x % nu) * nv + (y % nv)) * 3; acc[k] += n[0]; acc[k + 1] += n[1]; acc[k + 2] += n[2]; }
    const A = i * W + j, B = A + W, C = B + 1, D = A + 1;
    if (flip) idx.push(A, C, B, A, D, C); else idx.push(A, B, C, A, C, D);
  }
  for (let i = 0; i < U; i++) for (let j = 0; j < W; j++) {
    const k = (i * W + j) * 3, p = P(i, j), q = ((i % nu) * nv + (j % nv)) * 3, l = Math.hypot(acc[q], acc[q + 1], acc[q + 2]) || 1;
    pos[k] = p[0]; pos[k + 1] = p[1]; pos[k + 2] = p[2];
    nor[k] = acc[q] / l; nor[k + 1] = acc[q + 1] / l; nor[k + 2] = acc[q + 2] / l;
    const t = uv ? uv(i / (U - 1), j / (W - 1), p) : [i / (U - 1), j / (W - 1)];
    tex[(i * W + j) * 2] = t[0]; tex[(i * W + j) * 2 + 1] = t[1];
  }
  weldPole(rows[0], acc, nor, 0, W, nv); weldPole(rows[nu - 1], acc, nor, (U - 1) * W, W, nv, (nu - 1) * nv);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(tex, 2));
  g.setIndex(idx); return g;
}
// a row that has shrunk to one point (the tip of a lathe or a loft) shares one normal
function weldPole(row, acc, nor, off, W, nv, base = 0) {
  if (row.some((p) => Math.hypot(p[0] - row[0][0], p[1] - row[0][1], p[2] - row[0][2]) > 1e-7)) return;
  let s = [0, 0, 0]; for (let j = 0; j < nv; j++) for (let k = 0; k < 3; k++) s[k] += acc[(base + j) * 3 + k];
  const l = Math.hypot(...s) || 1; for (let j = 0; j < W; j++) for (let k = 0; k < 3; k++) nor[(off + j) * 3 + k] = s[k] / l;
}

/** Parametric surface: fn(u, v) -> [x, y, z], u and v in 0..1. The outside is where dU x dV points; flip if it is inside out. */
export function surface(fn, nu, nv, opts = {}) {
  const du = opts.closeU ? nu : nu - 1, dv = opts.closeV ? nv : nv - 1;
  return grid(range(nu, (i) => range(nv, (j) => fn(i / du, j / dv))), opts);
}

/** A surface with thickness: outer skin, inner skin and the rim between. t is a number or t(u, v). Grows inward (against the normal). */
export function shell(fn, nu, nv, t, opts = {}) {
  const outer = surface(fn, nu, nv, opts), W = opts.closeV ? nv + 1 : nv, U = opts.closeU ? nu + 1 : nu, p = outer.attributes.position, nn = outer.attributes.normal;
  const row = (i) => range(W, (j) => { const k = i * W + j, d = typeof t === 'function' ? t(i / (U - 1), j / (W - 1)) : t; return [p.getX(k) - nn.getX(k) * d, p.getY(k) - nn.getY(k) * d, p.getZ(k) - nn.getZ(k) * d]; });
  const out = (i, j) => { const k = i * W + j; return [p.getX(k), p.getY(k), p.getZ(k)]; }, inner = range(U, row);
  const parts = [outer, grid(inner, { flip: !opts.flip })], f = !!opts.flip;
  const strip = (a, b, fl) => parts.push(grid([a, b], { flip: fl }));
  if (!opts.closeU) { strip(range(W, (j) => out(0, j)), inner[0], !f); strip(range(W, (j) => out(U - 1, j)), inner[U - 1], f); }
  if (!opts.closeV) { strip(range(U, (i) => out(i, 0)), inner.map((r) => r[0]), f); strip(range(U, (i) => out(i, W - 1)), inner.map((r) => r[W - 1]), !f); }
  return merge(...parts);
}

/** Skins a list of closed rings (same point count each), smooth along the body; the ring direction does not matter. n = rings after interpolation. caps: true | 'start' | 'end'. */
export function loft(rings, { n = rings.length * 6, caps = true, flip = false, closed = true, linear = false } = {}) {
  const M = rings[0].length, dense = linear ? rings : (() => { const cols = range(M, (j) => spline(rings.map((r) => r[j]))); return range(n, (i) => cols.map((c) => c(i / (n - 1)))); })();
  const parts = [grid(dense, { closeV: closed, flip })];
  if (closed && (caps === true || caps === 'start')) parts.push(fan(dense[0], flip));
  if (closed && (caps === true || caps === 'end')) parts.push(fan(dense[dense.length - 1], !flip));
  const g = merge(...parts); return closed ? orient(g) : g;
}
/** Turns a closed body right side out if its faces point inward. */
export function orient(g) {
  const p = g.attributes.position, i = g.index.array, n = g.attributes.normal.array; let v = 0;
  for (let k = 0; k < i.length; k += 3) { const [a, b, c] = [i[k], i[k + 1], i[k + 2]], [ax, ay, az, bx, by, bz, cx, cy, cz] = [a, b, c].flatMap((q) => [p.getX(q), p.getY(q), p.getZ(q)]); v += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx); }
  if (v < 0) { flipFaces(g); for (let k = 0; k < n.length; k++) n[k] = -n[k]; } return g;
}
/** Flat fan over a closed ring (works for rings that are star-shaped about their middle). */
export function fan(ring, flip = false) {
  const c = [0, 1, 2].map((k) => ring.reduce((s, p) => s + p[k], 0) / ring.length), pts = [c, ...ring, ring[0]], idx = [];
  for (let i = 1; i < pts.length - 1; i++) idx.push(0, flip ? i + 1 : i, flip ? i : i + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p[0], p[2]]), 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** Runs a cross-section along a path without twisting. r: radius, or r(t). shape(t, r) -> closed ring [[a, b], …] replaces the circle.
 *  path: points; it is smoothed unless raw. squash: [a, b] scales the section. twist: turns over the length (radians). */
export function sweep(path, { r = 1, seg = null, ring = 10, shape = null, closed = false, caps = true, raw = false, twist = 0, up = null, uvLen = null } = {}) {
  const n = seg ?? Math.max(8, path.length * 6), C = raw ? path : closed ? spline(path, true).points(n) : even(spline(path).points(n * 4), n), N = C.length, P = C.map(V);
  const T = P.map((_, i) => P[closed ? (i + 1) % N : Math.min(N - 1, i + 1)].clone().sub(P[closed ? (i + N - 1) % N : Math.max(0, i - 1)]).normalize());
  let X = up ? V(up) : Math.abs(T[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  X.addScaledVector(T[0], -X.dot(T[0])).normalize();
  const frames = [X.clone()];
  for (let i = 1; i < N; i++) { const q = new THREE.Quaternion().setFromUnitVectors(T[i - 1], T[i]); X = X.applyQuaternion(q); X.addScaledVector(T[i], -X.dot(T[i])).normalize(); frames.push(X.clone()); }
  let fix = 0; if (closed) { const q = new THREE.Quaternion().setFromUnitVectors(T[N - 1], T[0]), e = frames[N - 1].clone().applyQuaternion(q); fix = Math.atan2(new THREE.Vector3().crossVectors(e, frames[0]).dot(T[0]), e.dot(frames[0])); }
  const L = [0]; for (let i = 1; i < N; i++) L.push(L[i - 1] + P[i].distanceTo(P[i - 1]));
  const rows = P.map((p, i) => {
    const t = i / (closed ? N : N - 1), R = typeof r === 'function' ? r(t) : r, x = frames[i], y = new THREE.Vector3().crossVectors(T[i], x), a = twist * t + fix * t;
    return (shape ? shape(t, R) : circlePts(R, ring)).map(([u, v]) => { const c = Math.cos(a), s = Math.sin(a), uu = u * c - v * s, vv = u * s + v * c; return [p.x + x.x * uu + y.x * vv, p.y + x.y * uu + y.y * vv, p.z + x.z * uu + y.z * vv]; });
  });
  const total = L[N - 1], uv = uvLen ? (u, v) => [u * total / uvLen, v] : null, parts = [grid(rows, { closeU: closed, closeV: true, uv, flip: true })];
  if (!closed && caps) parts.push(fan(rows[0], true), fan(rows[N - 1], false));
  return merge(...parts);
}

/** Turned part. profile: [[radius, y], …] bottom to top along the outside. Corners sharper than crease degrees stay sharp. arc < TAU leaves a gap. */
export function lathe(profile, { seg = 48, crease = 32, arc = TAU, start = 0 } = {}) {
  const runs = [[profile[0]]];
  for (let i = 1; i < profile.length; i++) {
    runs[runs.length - 1].push(profile[i]);
    if (i < profile.length - 1) {
      const [a, b, c] = [profile[i - 1], profile[i], profile[i + 1]], u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - b[1], c[0] - b[0]);
      if (Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) > crease * RAD) runs.push([b]);
    }
  }
  const full = arc >= TAU - 1e-6;
  return merge(...runs.filter((r) => r.length > 1).map((r) => grid(r.map(([rad, y]) => range(full ? seg : seg + 1, (j) => { const a = start + arc * j / seg; return [Math.max(0, rad) * Math.cos(a), y, -Math.max(0, rad) * Math.sin(a)]; })), { closeV: full, flip: true })));
}

/** Like a lathe, but round any outline instead of a circle: mouldings, plinths, boxes with a profile. outline: closed [[x, z], …] (roundPoly it);
 *  profile: [[offset, y], …] bottom to top, offset outward from the outline. Ends that should be closed: cap: true | 'top' | 'bottom'. */
export function mould(outline, profile, { crease = 32, cap = true } = {}) {
  let A = 0; outline.forEach((p, i) => { const q = outline[(i + 1) % outline.length]; A += p[0] * q[1] - q[0] * p[1]; }); const P = A < 0 ? outline.slice().reverse() : outline, N = P.length;
  const nor = P.map((p, i) => { const a = P[(i + N - 1) % N], b = P[(i + 1) % N], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1, n = [u[1] / lu + v[1] / lv, -u[0] / lu - v[0] / lv], l = Math.hypot(...n) || 1, cos = Math.max(0.35, (n[0] * u[1] / lu - n[1] * u[0] / lu) / l); return [n[0] / l / cos, n[1] / l / cos]; });
  const ring = ([o, y]) => P.map((p, i) => [p[0] + nor[i][0] * o, y, p[1] + nor[i][1] * o]), runs = [[profile[0]]];
  for (let i = 1; i < profile.length; i++) { runs[runs.length - 1].push(profile[i]); if (i < profile.length - 1) { const [a, b, c] = [profile[i - 1], profile[i], profile[i + 1]], u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - b[1], c[0] - b[0]); if (Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) > crease * RAD) runs.push([b]); } }
  const parts = runs.filter((r) => r.length > 1).map((r) => grid(r.map(ring), { closeV: true })), first = ring(profile[0]), last = ring(profile[profile.length - 1]);
  if (cap === true || cap === 'bottom') parts.push(plate(first, true)); if (cap === true || cap === 'top') parts.push(plate(last, false)); return merge(...parts);
}
// flat lid over a level ring, any shape
function plate(ring, down) { const g = new THREE.ShapeGeometry(new THREE.Shape(ring.map(([x, , z]) => new THREE.Vector2(x, z)))), p = g.attributes.position, n = g.attributes.normal, y = ring[0][1]; for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getX(i), y, p.getY(i)); n.setXYZ(i, 0, down ? -1 : 1, 0); } const x = g.index.array; let k = 0; const at = (i) => [p.getX(i), p.getZ(i)], [a, b, c] = [at(x[0]), at(x[1]), at(x[2])]; k = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]); if ((k > 0) === down) flipFaces(g); return g; }
/** Rectangle outline with rounded corners, centred, for mould() and extrude(). */
export const rrect = (w, h, r, seg = 5) => roundPoly([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], r, seg);

/** Plate cut to an outline ([x, y] points, or a THREE.Shape), depth along z, centred on z = 0. bevel rounds the edges. */
export function extrude(outline, depth, { bevel = 0, bevelSeg = 2, holes = [], crease = 35, center = true, seg = 1 } = {}) {
  const s = outline instanceof THREE.Shape ? outline : new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) s.holes.push(h instanceof THREE.Path ? h : new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-6, depth - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: bevelSeg, steps: seg, curveSegments: 12 });
  g.translate(0, 0, bevel - (center ? depth / 2 : 0)); g.clearGroups(); const out = soften(g, crease);
  if (bevel > 0) { const p = out.attributes.position, n = out.attributes.normal, z0 = center ? -depth / 2 : 0; for (let i = 0; i < p.count; i++) for (const [z, k] of [[z0, -1], [z0 + depth, 1]]) if (Math.abs(p.getZ(i) - z) < depth * 1e-4 && n.getZ(i) * k > 0.75) n.setXYZ(i, 0, 0, k); } // the bevel must not bend the light on the flat faces
  return out;
}
/** Flat piece without thickness. */
export function flat(outline, holes = []) { const s = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))); for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y)))); return new THREE.ShapeGeometry(s); }

export const box = (w, h, d, r = 0, seg = 3) => { const g = r > 0 ? new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.999) : new THREE.BoxGeometry(w, h, d); g.clearGroups(); return index(g); };
/** Cylinder standing on y = 0. r2: top radius. bevel rounds both rims. */
export const cyl = (r, h, { r2 = r, seg = 32, bevel = 0, open = false } = {}) => lathe(bevel ? [[0, 0], [r - bevel, 0], ...range(4, (i) => [r - bevel + bevel * Math.sin((i + 0) / 3 * Math.PI / 2), bevel - bevel * Math.cos(i / 3 * Math.PI / 2)]).slice(1), ...range(4, (i) => [r2 - bevel + bevel * Math.cos(i / 3 * Math.PI / 2), h - bevel + bevel * Math.sin(i / 3 * Math.PI / 2)]), [0, h]] : open ? [[r, 0], [r2, h]] : [[0, 0], [r, 0], [r2, h], [0, h]], { seg, crease: bevel ? 40 : 32 });
export const ball = (r, seg = 24) => index(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.6)));
export const torus = (R, r, { seg = 48, ring = 12, arc = TAU } = {}) => index(new THREE.TorusGeometry(R, r, ring, seg, arc));

// ------------------------------------------------------------------ editing geometry

const index = (g) => { if (!g.index) g.setIndex(range(g.attributes.position.count)); return g; };
/** Moves, turns (degrees) and scales a geometry in place: xf(g, { p: [x,y,z], r: [rx,ry,rz], s: 1 | [x,y,z] }). Order: scale, rotate, move. */
export function xf(g, { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}) { return g.applyMatrix4(mat4({ p, r, s })), Array.isArray(s) && s[0] * s[1] * s[2] < 0 ? flipFaces(g) : g; }
export function mat4({ p = [0, 0, 0], r = null, q = null, s = 1, y = null, up = null } = {}) {
  const Q = q ? q.clone() : y ? aim(y, up) : new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r ?? [0, 0, 0]).map((a) => a * RAD)));
  return new THREE.Matrix4().compose(V(p), Q, Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
}
/** Rotation that turns +y to the direction y (for example a surface normal), keeping +z as near as possible to up. */
export function aim(y, up = null) {
  const Y = V(y).normalize(), Z = up ? V(up) : Math.abs(Y.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  Z.addScaledVector(Y, -Z.dot(Y)).normalize(); const X = new THREE.Vector3().crossVectors(Y, Z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}
function flipFaces(g) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]; g.index.needsUpdate = true; return g; }
export const mirrorX = (g) => xf(g.clone(), { s: [-1, 1, 1] });
export const both = (g) => merge(g, mirrorX(g));

/** One geometry out of many. Keeps position, normal, uv and, when any piece has it, color. */
export function merge(...gs) {
  gs = gs.flat().filter(Boolean); if (gs.length === 1) return gs[0];
  const color = gs.some((g) => g.attributes.color), skin = gs.every((g) => g.attributes.skinIndex);
  for (const g of gs) {
    index(g); const N = g.attributes.position.count;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...(color ? ['color'] : []), ...(skin ? ['skinIndex', 'skinWeight'] : [])].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    if (color && !g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3).fill(1), 3));
    g.morphAttributes = {};
  }
  return mergeGeometries(gs);
}
/** Recomputes normals: faces meeting at less than crease degrees blend, sharper edges stay hard. */
export function soften(g, crease = 35) { const c = toCreasedNormals(g.index ? g.toNonIndexed() : g, crease * RAD); return mergeVertices(c, 1e-5); }
/** Smooth normals that ignore uv seams. */
export function smoothNormals(g) {
  const p = g.attributes.position, key = (i) => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`, sum = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), I = index(g).index;
  const ids = range(p.count, key);
  for (let k = 0; k < I.count; k += 3) { const t = [I.getX(k), I.getX(k + 1), I.getX(k + 2)]; a.fromBufferAttribute(p, t[0]); b.fromBufferAttribute(p, t[1]).sub(a); c.fromBufferAttribute(p, t[2]).sub(a); b.cross(c); for (const i of t) { const s = sum.get(ids[i]); if (s) s.add(b); else sum.set(ids[i], b.clone()); } }
  const n = new Float32Array(p.count * 3); ids.forEach((k, i) => { const s = sum.get(k)?.clone().normalize() ?? new THREE.Vector3(0, 1, 0); s.toArray(n, i * 3); });
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g;
}
/** Moves every vertex: fn([x, y, z], [nx, ny, nz], [u, v]) -> [x, y, z]. Normals follow (crease: null = fully smooth). */
export function warp(g, fn, crease = null) {
  const p = g.attributes.position, nn = g.attributes.normal, t = g.attributes.uv;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...fn([p.getX(i), p.getY(i), p.getZ(i)], nn ? [nn.getX(i), nn.getY(i), nn.getZ(i)] : null, t ? [t.getX(i), t.getY(i)] : null));
  p.needsUpdate = true; return crease === null ? smoothNormals(g) : soften(g, crease);
}
/** Vertex colours: fn([x,y,z], [nx,ny,nz], [u,v]) -> hex string, number or THREE.Color. Multiply with the material's colour (keep that white). */
export function tint(g, fn) {
  const p = g.attributes.position, nn = g.attributes.normal, t = g.attributes.uv, out = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const v = fn([p.getX(i), p.getY(i), p.getZ(i)], [nn.getX(i), nn.getY(i), nn.getZ(i)], t ? [t.getX(i), t.getY(i)] : null); c.set(v).toArray(out, i * 3); for (let k = i * 3; k < i * 3 + 3; k++) out[k] = clamp(out[k]); /* glTF allows 0..1 only */ }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3)); return g;
}
/** Texture coordinates from the box faces, size units per tile: for parts whose own uv is useless (extrudes, sdf meshes). */
export function boxUV(g, size = 1) {
  const p = g.attributes.position, nn = g.attributes.normal, t = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const a = [Math.abs(nn.getX(i)), Math.abs(nn.getY(i)), Math.abs(nn.getZ(i))], [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], [u, v] = a[1] >= a[0] && a[1] >= a[2] ? [x, z] : a[0] >= a[2] ? [z, y] : [x, y]; t[i * 2] = u / size; t[i * 2 + 1] = v / size; }
  g.setAttribute('uv', new THREE.BufferAttribute(t, 2)); return g;
}
/** Where and how a parametric surface lies at (u, v): { p, n, m } with m = matrix that puts +y on the normal, +z along dU. */
export function frameAt(fn, u, v, flip = false) {
  const e = 1e-3, a = V(fn(Math.max(0, u - e), v)), b = V(fn(Math.min(1, u + e), v)), c = V(fn(u, Math.max(0, v - e))), d = V(fn(u, Math.min(1, v + e))), du = b.sub(a), dv = d.sub(c), N = du.clone().cross(dv).normalize(); if (flip) N.negate();
  const p = V(fn(u, v)); return { p: p.toArray(), n: N.toArray(), m: new THREE.Matrix4().compose(p, aim(N, du), new THREE.Vector3(1, 1, 1)) };
}
const ray = new THREE.Raycaster();
/** First hit of a ray on a mesh or group: { p, n } in the group's space, or null. For laying stitches, rivets and trim on a finished surface. */
export function hit(object, from, dir) {
  object.updateMatrixWorld(true); ray.set(V(from), V(dir).normalize()); ray.far = Infinity;
  const h = ray.intersectObject(object, true)[0]; if (!h) return null;
  const n = h.normal ?? h.face.normal, w = n.clone().transformDirection(h.object.matrixWorld); if (w.dot(ray.ray.direction) > 0) w.negate();
  return { p: h.point.toArray(), n: w.toArray() };
}

// ------------------------------------------------------------------ signed distance fields (soft bodies)

export const sdf = {
  sphere: (c, r) => (p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r,
  ellipsoid: (c, r) => (p) => { const a = (p[0] - c[0]) / r[0], b = (p[1] - c[1]) / r[1], d = (p[2] - c[2]) / r[2], k = Math.hypot(a, b, d), g = Math.hypot(a / r[0], b / r[1], d / r[2]); return g < 1e-9 ? -Math.min(...r) : k * (k - 1) / g; },
  capsule: (a, b, r, r2 = r) => { const d = [0, 1, 2].map((k) => b[k] - a[k]), L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1; return (p) => { const t = clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / L); return Math.hypot(p[0] - a[0] - d[0] * t, p[1] - a[1] - d[1] * t, p[2] - a[2] - d[2] * t) - lerp(r, r2, t); }; },
  box: (c, h, r = 0) => (p) => { const q = [0, 1, 2].map((k) => Math.abs(p[k] - c[k]) - h[k] + r); return Math.hypot(...q.map((x) => Math.max(x, 0))) + Math.min(Math.max(...q), 0) - r; },
  union: (...f) => (p) => { let m = Infinity; for (const g of f) m = Math.min(m, g(p)); return m; },
  /** Union that melts the shapes together over a distance k. */
  blend: (k, ...f) => (p) => { let m = f[0](p); for (let i = 1; i < f.length; i++) { const b = f[i](p), h = clamp(0.5 + 0.5 * (b - m) / k); m = lerp(b, m, h) - k * h * (1 - h); } return m; },
  cut: (a, b, k = 0) => (p) => { const x = a(p), y = -b(p); if (!k) return Math.max(x, y); const h = clamp(0.5 - 0.5 * (x - y) / k); return lerp(x, y, h) + k * h * (1 - h); },
  noise: (f, amp, fn) => (p) => f(p) + amp * fn(p),
};
/** Meshes a distance field with surface nets. bounds: [[x0,x1],[y0,y1],[z0,z1]], cell: grid size. Smooth normals from the field. */
export function sdfMesh(f, bounds, cell) {
  const [nx, ny, nz] = bounds.map(([a, b]) => Math.ceil((b - a) / cell) + 2), o = bounds.map(([a]) => a - cell), at = (i, j, k) => i + nx * (j + ny * k);
  const F = new Float32Array(nx * ny * nz); for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[at(i, j, k)] = f([o[0] + i * cell, o[1] + j * cell, o[2] + k * cell]);
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = range(8, (q) => F[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]); let s = 0; for (const v of c) if (v < 0) s++; if (s === 0 || s === 8) continue;
    const a = [0, 0, 0]; let m = 0; for (const [p, q] of E) if ((c[p] < 0) !== (c[q] < 0)) { const t = c[p] / (c[p] - c[q]); for (let d = 0; d < 3; d++) a[d] += lerp((p >> d) & 1, (q >> d) & 1, t); m++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(o[0] + (i + a[0] / m) * cell, o[1] + (j + a[1] / m) * cell, o[2] + (k + a[2] / m) * cell);
  }
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (fl) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v = F[at(i, j, k)] < 0;
    if (v !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !v);
    if (v !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !v);
    if (v !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !v);
  }
  const g = new THREE.BufferGeometry(), N = pos.length / 3, nor = new Float32Array(pos.length), e = cell * 0.5;
  for (let i = 0; i < N; i++) { const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], d = [0, 1, 2].map((k) => { const a = [...p], b = [...p]; a[k] += e; b[k] -= e; return f(a) - f(b); }), l = Math.hypot(...d) || 1; for (let k = 0; k < 3; k++) nor[i * 3 + k] = d[k] / l; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 2), 2)); g.setIndex(idx); return g;
}
