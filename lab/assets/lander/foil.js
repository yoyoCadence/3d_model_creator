// Skins for a body given as a list of flat faces: crumpled foil, riveted plate, tape, foil-wrapped struts.
// The rule behind all of them: a face is never one flat polygon. Each panel is its own sheet, a little smaller than its
// opening, standing a little proud, with its edge rolled down to the dark hull. The gaps that remain are the panel lines.
import * as K from '../../kit/index.js';
import { vec, faceNormal, onFace } from './sheet.js';
const { range, clamp, smooth, lerp } = K, { add, sub, mul, dot, cross, unit } = vec;

const tri = (x) => Math.abs(((x % 2) + 2) % 2 - 1) * 2 - 1; // triangle wave: flat slopes, sharp ridges

/**
 * Crumple field: a few triangle waves in random directions. Between two creases the surface is a true plane, which is what makes
 * foil look like foil (plain noise looks like melted plastic). The gate lets each crease start and die instead of crossing the panel.
 */
export function folds(seed, size = 0.3, count = 7) {
  const r = K.rng(seed * 131 + 7), N = K.noise(seed + 3);
  const W = range(count, () => { const a = r() * Math.PI, k = 0.5 + 1.4 * r(); return { c: Math.cos(a) / (k * size), s: Math.sin(a) / (k * size), p: r() * 2, k, m: r() * 40 }; }), sum = W.reduce((s, w) => s + w.k, 0);
  return (x, y) => {
    const u = x / size, v = y / size, wx = x + size * 0.22 * N(u * 0.8, v * 0.8, 5), wy = y + size * 0.22 * N(u * 0.8, v * 0.8, 9);
    return W.reduce((h, w) => h + w.k * (0.25 + 0.75 * smooth(-0.22, 0.25, N(u * 0.45 + w.m, v * 0.45))) * tri(wx * w.c + wy * w.s + w.p), 0) / sum * 1.6;
  };
}

/** The same idea as a tiling normal map (whole-number wave vectors) plus two roughness maps, one for foil and one for plate. slope: how steep the facets are. */
export function foilMaps({ seed = 5, size = 1024, slope = 0.5, waves = 22 } = {}) {
  const r = K.rng(seed), N = K.noise(seed + 1), W = range(waves, (i) => { const f = 2 + 11 * (i / waves) ** 1.9, a = r() * Math.PI * 2, x = Math.round(Math.cos(a) * f), y = Math.round(Math.sin(a) * f), l = Math.hypot(x, y) || 1; return { x: x || (y ? 0 : 1), y, p: r() * 2, k: 1 / l ** 1.12 }; });
  const h = (u, v) => { const gate = range(4, (i) => 0.12 + 0.88 * smooth(-0.15, 0.25, N(u * 3, v * 3, i * 7.3, 3))); const du = u + 0.03 * N(u * 4, v * 4, 1, 4), dv = v + 0.03 * N(u * 4, v * 4, 7, 4); return W.reduce((s, w, i) => s + w.k * gate[i % 4] * tri(2 * (w.x * du + w.y * dv) + w.p), 0); };
  let e = 0; const q = K.rng(2), d = 1 / size; for (let i = 0; i < 400; i++) { const u = q(), v = q(); e += (h(u + d, v) - h(u - d, v)) ** 2 + (h(u, v + d) - h(u, v - d)) ** 2; }
  const normal = K.normals(size, size, h, slope / Math.sqrt(e / 800)), R = K.noise(seed + 9);
  const rough = K.pixels(512, 512, (u, v) => clamp(0.34 + 0.3 * R.fbm(u * 5, v * 5, 0, 4, 5) + 0.12 * R(u * 40, v * 40, 3, 40), 0.14, 0.8));
  const sheet = K.pixels(256, 256, (u, v) => clamp(0.49 + 0.07 * R.fbm(u * 3, v * 3, 5, 3, 3) + 0.06 * R(u * 64, v * 64, 8, 64), 0.25, 0.8)); // rolled plate: nearly even
  return { normal, rough, sheet };
}

// ---------------------------------------------------------------- flat-face frame
/** Local axes of a face: X along its first edge, Y up the face, N outward. to2(p) and from2([x, y], height). */
export function frame(P) {
  const n = faceNormal(P), o = P[0], X = unit(sub(P[1], P[0])), Y = cross(n, X);
  return { n, X, Y, o, to2: (p) => [dot(sub(p, o), X), dot(sub(p, o), Y)], from2: ([x, y], h = 0) => add(o, add(mul(X, x), add(mul(Y, y), mul(n, h)))) };
}
/** Pulls every edge of a convex polygon in by d (2D). */
export function insetPoly(Q, d) {
  const L = Q.map((a, i) => { const b = Q[(i + 1) % Q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { p: [a[0] - t[1] * d, a[1] + t[0] * d], t }; });
  return Q.map((_, i) => { const a = L[(i + Q.length - 1) % Q.length], b = L[i], x = a.t[0] * b.t[1] - a.t[1] * b.t[0]; if (Math.abs(x) < 1e-6) return b.p; const s = ((b.p[0] - a.p[0]) * b.t[1] - (b.p[1] - a.p[1]) * b.t[0]) / x; return [a.p[0] + a.t[0] * s, a.p[1] + a.t[1] * s]; });
}
const edgeDist = (Q, [x, y]) => Q.reduce((m, a, i) => { const b = Q[(i + 1) % Q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return Math.min(m, ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / l); }, Infinity);
// parameters along one side: dense where the edge rolls down, even in between
const steps = (L, roll, cell) => { const e = [0, 0.14, 0.45, 1].map((k) => k * roll / L), n = Math.max(1, Math.round((L - 2 * roll) / cell)); return [...e, ...range(n - 1, (i) => lerp(e[3], 1 - e[3], (i + 1) / n)), ...e.slice().reverse().map((x) => 1 - x)]; };

/**
 * One sheet of skin over the face P (three or more corners, counter-clockwise from outside).
 *   gap   clear strip left round the edge       lift  how proud it stands       roll  width of the rolled edge
 *   amp   depth of the crumple, size its scale  sag   dent (-) or belly (+) in the middle
 *   tone  colour; dirt darkens the edges and the valleys                        tile  metres per texture tile, turn: rotate it
 */
export function panel(P, { gap = 0.006, lift = 0.014, roll = 0.016, cell = 0.06, amp = 0, size = 0.3, sag = 0, seed = 1, tone = '#ffffff', dirt = 0.35, vary = 0.12, tile = 0.8, turn = null } = {}) {
  const F = frame(P), Q0 = P.map(F.to2), Q = insetPoly(Q0, gap), f = amp ? folds(seed, size) : null, r = K.rng(seed * 17 + 5), N = K.noise(seed % 97 + 11), off = [r() * 5, r() * 5], ang = turn ?? r() * 6.283, ca = Math.cos(ang) / tile, sa = Math.sin(ang) / tile;
  // corners may be a centimetre out of plane: keep that, so neighbours still meet
  const C = Q.map((q, i) => F.from2(q, dot(sub(P[i], F.o), F.n))), mid = [0, 1].map((k) => Q.reduce((s, q) => s + q[k], 0) / Q.length), big = Math.max(...Q.map((q) => edgeDist(Q, mid)));
  const height = (q) => { const d = edgeDist(Q, q), e = clamp(d / roll), edge = Math.sqrt(1 - (1 - e) ** 2), pin = smooth(0, roll * 3.5, d); return lift * edge + (f ? amp * pin * (f(q[0], q[1]) + 0.25) : 0) + sag * smooth(0, big, d); };
  let rows; const put = (p) => { const q = F.to2(p); return add(p, mul(F.n, height(q))); };
  if (P.length === 4) {
    const len = (a, b) => Math.hypot(...sub(C[a], C[b])), us = steps(Math.max(len(0, 1), len(3, 2)), roll, cell), vs = steps(Math.max(len(0, 3), len(1, 2)), roll, cell); rows = us.map((u) => vs.map((v) => put(onFace(C, u, v))));
  } else { // any other polygon: rings from the middle to the edge
    const c = mul(C.reduce(add), 1 / C.length), rim = C.flatMap((a, i) => { const b = C[(i + 1) % C.length], n = Math.max(2, Math.round(Math.hypot(...sub(b, a)) / cell)); return range(n, (k) => vec.lerp(a, b, k / n)); }), n = Math.max(3, Math.round(big / cell)), R = [...range(n, (i) => (1 - roll / big) * i / n), 1 - roll / big, 1 - 0.45 * roll / big, 1 - 0.14 * roll / big, 1]; rows = R.map((k) => rim.map((p) => put(vec.lerp(c, p, k))));
  }
  const g = K.grid(rows, { closeV: P.length !== 4, uv: (a, b, p) => { const [x, y] = F.to2(p); return [x * ca - y * sa + off[0], x * sa + y * ca + off[1]]; } });
  const base = new K.THREE.Color(tone), c = new K.THREE.Color(), shift = 1 + (r() - 0.5) * vary * 1.6;
  return K.tint(g, (p) => { const q = F.to2(p), d = edgeDist(Q, q), k = shift * (1 + vary * N(q[0] * 3, q[1] * 3, 2) + (f ? 0.22 * f(q[0], q[1]) : 0)) * (1 - dirt * (1 - smooth(0, 0.07, d))); return c.copy(base).multiplyScalar(Math.max(0.1, k)).clone(); });
}

/** Splits a four-sided face along the given fractions: cuts = [[u, …], [v, …]] -> list of four-sided faces. */
export function split(P, [us, vs]) { const U = [0, ...us, 1], W = [0, ...vs, 1]; return range(U.length - 1).flatMap((i) => range(W.length - 1, (j) => [[U[i], W[j]], [U[i + 1], W[j]], [U[i + 1], W[j + 1]], [U[i], W[j + 1]]].map(([u, v]) => onFace(P, u, v)))); }

/** Matrices for rivets along the inside of a face's edge. */
export function rivetsOn(P, { edge = 0.03, step = 0.12, lift = 0.0135 } = {}) {
  const F = frame(P), Q = insetPoly(P.map(F.to2), edge); return Q.flatMap((a, i) => { const b = Q[(i + 1) % Q.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step)); return range(n, (k) => K.mat4({ p: F.from2([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)], dot(sub(vec.lerp(P[i], P[(i + 1) % P.length], k / n), F.o), F.n) + lift), y: F.n })); });
}

/** A strip of tape from a to b on a surface with normal n: it bridges the seam, puckers across, and its ends are cut a little crooked. */
export function tape(a, b, n, { w = 0.05, lift = 0.017, seed = 1, tone = '#c8a05a' } = {}) {
  const L = Math.hypot(...sub(b, a)), t = unit(sub(b, a)), s = cross(n, t), N = K.noise(seed % 89 + 4), k = Math.max(3, Math.round(L / 0.045)), skew = N(seed * 0.37, 0.5) * 0.02;
  const g = K.surface((u, v) => { const x = u * L + (v - 0.5) * skew * (u < 0.5 ? 1 : -1), y = (v - 0.5) * w * (1 + 0.12 * N(x * 9, 3)); return add(a, add(mul(t, x), add(mul(s, y), mul(n, lift + 0.004 * tri(x * 21 + 2 * N(x * 3, 1)) * (0.5 + N(x * 6, v * 2)) - 0.012 * Math.abs(v - 0.5) ** 2 * 4)))); }, k + 1, 4, { uv: (u, v) => [u * L / 0.3, v * w / 0.3 + seed * 0.13] }); // t x s = n: the outside is where dU x dV points
  const c = new K.THREE.Color(tone).multiplyScalar(0.9 + 0.2 * N(seed * 0.71, 2.5)); return K.tint(g, () => c);
}

/** Foil wound round a strut from a to b: an irregular tube, pinched where bands of tape hold it. */
export function wrap(a, b, r, { amp = 0.35, seed = 1, tone = '#dba33a', pinch = [], ring = 14, cell = 0.045, tile = 0.8 } = {}) {
  const L = Math.hypot(...sub(b, a)), M = K.mat4({ p: a, y: sub(b, a) }), f = folds(seed, r * 2.1, 6), n = Math.max(6, Math.round(L / cell)), per = 2 * Math.PI * r;
  const g = K.surface((u, v) => { const y = u * L, t = v * Math.PI * 2, tight = pinch.reduce((m, p) => Math.min(m, smooth(0.01, 0.07, Math.abs(y - p))), smooth(0, 0.05, Math.min(y, L - y))), k = r * (1 + tight * (0.1 + amp * 0.5 * (f(y, v * per) * (1 - smooth(0.75, 1, v)) + f(y, (v - 1) * per) * smooth(0.75, 1, v)))); return [Math.cos(t) * k, y, -Math.sin(t) * k]; }, n + 1, ring, { closeV: true, flip: true, uv: (u, v) => [u * L / tile + seed * 0.37, v * per / tile] });
  const base = new K.THREE.Color(tone), c = new K.THREE.Color(); K.tint(g, (p) => c.copy(base).multiplyScalar(clamp(0.92 + 0.35 * f(p[1], Math.atan2(p[2], p[0]) * r), 0.45, 1.3)).clone()); return g.applyMatrix4(M);
}
