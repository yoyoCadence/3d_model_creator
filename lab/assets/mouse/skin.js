// The master surface of the mouse, and the two ways of cutting a panel out of it.
// F(p) = 0 is the finished skin: a crowned top surface and a side wall, melted together with a radius that changes along the way.
// Every panel is sampled on F and takes its normal from the gradient of F, not from its own triangles. So a highlight runs across
// a shut line without a break, however the pieces are tessellated.
import * as K from '../../kit/index.js';
import { D } from './sheet.js';
const { THREE, TAU, clamp, lerp, range } = K;
const soft = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); }; // C2, a plain smoothstep shows in reflections

/** Fairs a curve: samples f on a..b, blurs it by sigma, reads it back as a uniform cubic B-spline (curvature without steps). */
function fair(f, a, b, sigma, { period = false, N = 260 } = {}) {
  const h = (b - a) / (period ? N : N - 1), raw = range(N, (i) => f(a + h * i)), w = Math.ceil(3 * sigma / h);
  const get = (i) => (period ? raw[((i % N) + N) % N] : i < 0 ? 2 * raw[0] - raw[Math.min(N - 1, -i)] : i >= N ? 2 * raw[N - 1] - raw[Math.max(0, 2 * N - 2 - i)] : raw[i]);
  const g = range(2 * w + 1, (k) => Math.exp(-0.5 * ((k - w) * h / sigma) ** 2)), sum = g.reduce((x, y) => x + y), c = raw.map((_, i) => g.reduce((s, q, k) => s + q * get(i + k - w), 0) / sum);
  const at = (i) => (period ? c[((i % N) + N) % N] : c[clamp(i, 0, N - 1)]);
  const e = (x) => { const t = (x - a) / h, i = Math.floor(t), u = t - i, v = 1 - u; return (v * v * v * at(i - 1) + (3 * u * u * u - 6 * u * u + 4) * at(i) + (-3 * u * u * u + 3 * u * u + 3 * u + 1) * at(i + 1) + u * u * u * at(i + 2)) / 6; };
  e.d = (x) => (e(x + h / 2) - e(x - h / 2)) / h; return e;
}

// ---------------------------------------------------------------- the tables of the sheet, faired
const rows = D.top.map(([z, h, x0, yl, yr]) => { const l = 28 - x0, r = -28 - x0, a = h - yl, b = h - yr, q = (a / (l * l) - b / (r * r)) / (l - r); return [z, h, x0, a / (l * l) - q * l, q]; }); // crown = A xi^2 + B xi^3 through both shoulders
const col = (c, s) => { const t = K.table(rows.map((r) => [r[0], r[c]])); return fair(t, -78, 80, s); };
const crest = col(1, 4.5), crestX = col(2, 6), crownA = col(3, 6), crownB = col(4, 6);
const outline = K.spline(D.plan, true).points(900).map(([x, z]) => [Math.atan2(x, z), Math.hypot(x, z)]).sort((a, b) => a[0] - b[0]);
const radius = fair((t) => { if (t > Math.PI) t -= TAU; let lo = 0, hi = outline.length - 1; if (t <= outline[0][0] || t >= outline[hi][0]) return outline[0][1]; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (outline[m][0] <= t) lo = m; else hi = m; } return lerp(outline[lo][1], outline[hi][1], (t - outline[lo][0]) / (outline[hi][0] - outline[lo][0])); }, -Math.PI, Math.PI, 0.075, { period: true, N: 360 });
const edgeL = fair(K.table(D.edge.map((r) => [r[0], r[1]])), -64, 64, 6), edgeR = fair(K.table(D.edge.map((r) => [r[0], r[2]])), -64, 64, 6);

/** Height of the top surface over the plan, finger grooves included. */
export function topY(x, z) { const q = x - crestX(z), g = 1.8 * soft(0, 34, z); return crest(z) - q * q * (crownA(z) + crownB(z) * q) - g * (Math.exp(-(((x - 17) / 7.2) ** 2)) + Math.exp(-(((x + 17) / 7.2) ** 2))); }
/** How far the side wall stands out from the plan at height y: hollow waist above, thumb rest below. */
export function bulge(x, y, z) {
  const L = soft(2, 16, x), Rr = soft(2, 16, -x), a = Math.exp(-(((z - D.rest.z) / D.rest.reach) ** 4)), b = Math.exp(-(((z - 3) / 33) ** 4)), low = Math.exp(-((Math.max(0, y - D.rest.y) / D.rest.h) ** 2)), mid = Math.exp(-(((y - D.waist.y) / D.waist.h) ** 2));
  return L * (a * low * D.rest.out - b * mid * D.waist.in) + Rr * (a * low * 2.4 - b * mid * 1.7);
}
/** The skin: negative inside, about millimetres near the surface. */
export function F(x, y, z) {
  const s = crest.d(z), a = (y - topY(x, z)) / Math.sqrt(1 + s * s), t = Math.atan2(x, z), R = radius(t), q = radius.d(t) / R, b = (Math.hypot(x, z) - R - bulge(x, y, z)) / Math.sqrt(1 + q * q);
  const k = 5.2 + 7.5 * soft(-22, -60, z) - 2.2 * soft(36, 56, z), h = Math.max(0, k - Math.abs(a - b)) / k; return Math.max(a, b) + h * h * h * k / 6;
}
export function normal(p, e = 0.03) { const [x, y, z] = p, g = [F(x + e, y, z) - F(x - e, y, z), F(x, y + e, z) - F(x, y - e, z), F(x, y, z + e) - F(x, y, z - e)], l = Math.hypot(...g) || 1; return g.map((v) => v / l); }
/** Slides a guess along the ray from the inner axis until it lies on the skin (level: 0 = the skin, -1.7 = 1.7 mm below it). */
export function onSkin(q, level = 0) {
  const c = [0, 11, clamp(q[2], -24, 40)], d = q.map((v, i) => v - c[i]), l = Math.hypot(...d), u = d.map((v) => v / l), f = (s) => F(c[0] + u[0] * s, c[1] + u[1] * s, c[2] + u[2] * s) - level;
  let a = l, fa = f(a), b = Math.max(1, a - fa), lo = 0, hi = 90;
  for (let i = 0; i < 24 && Math.abs(fa) > 2e-5; i++) { if (fa > 0) hi = Math.min(hi, a); else lo = Math.max(lo, a); if (!(b > lo && b < hi)) b = (lo + hi) / 2; const fb = f(b), n = b - fb * (b - a) / ((fb - fa) || 1e-9); if (fb > 0) hi = Math.min(hi, b); else lo = Math.max(lo, b); a = b; fa = fb; b = n; }
  return c.map((v, i) => v + u[i] * a);
}

// ---------------------------------------------------------------- maps: 2D charts in millimetres -> guesses on the skin
export const edgeY = (t) => { const z = radius(t) * Math.cos(t), k = soft(-6, 6, radius(t) * Math.sin(t)); return lerp(edgeR(z), edgeL(z), k); };
export const thetaAt = (z, side) => { let a = 0, b = Math.PI; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (radius(side * m) * Math.cos(m) > z) a = m; else b = m; } return side * (a + b) / 2; };
const NA = 720, arc = [0]; for (let i = 1; i <= NA; i++) { const a = TAU * (i - 1) / NA, b = TAU * i / NA, p = radius(a), q = radius(b); arc.push(arc[i - 1] + Math.hypot(p * Math.sin(a) - q * Math.sin(b), p * Math.cos(a) - q * Math.cos(b))); }
export const girth = arc[NA];
export const arcAt = (t) => { const x = (((t / TAU) % 1) + 1) % 1 * NA, i = Math.floor(x), s = lerp(arc[i], arc[Math.min(NA, i + 1)], x - i); return t < 0 ? s - girth : s; };
export const thetaOf = (s) => { const w = ((s % girth) + girth) % girth; let a = 0, b = NA; while (b - a > 1) { const m = (a + b) >> 1; if (arc[m] <= w) a = m; else b = m; } return TAU * (a + (w - arc[a]) / (arc[b] - arc[a])) / NA; };
/** Side chart: s = length along the plan from the middle of the nose (+ to the thumb side), y = height. */
export const side = (s, y) => { const t = thetaOf(s), sn = Math.sin(t), cs = Math.cos(t), R = radius(t); let r = R; for (let i = 0; i < 3; i++) r = R + bulge(r * sn, y, r * cs); return [r * sn, y, r * cs]; };
/** Centre chart: x across, u = z along the top, running on over the lip of the nose for u > 50. */
export const centre = (x, u) => { const guess = (h) => { if (u <= 50) return [h, topY(h, u), u]; const b = 0.76 - (u - 50) / 23.5; return [h, 11 + 18 * Math.sin(b), 40 + 18 * Math.cos(b)]; }; if (u <= 50) return guess(x); let p = onSkin(guess(x)); for (let i = 0; i < 2; i++) p = onSkin([x, p[1], p[2]]); return p; };
export const NOSE = 67.4; // u at which the centre chart reaches the lower edge of the nose
/** Point on the shut line between buttons and palm cover; a = angle round the section, 0 = straight up, + to the thumb side. */
export const splitAt = (a) => { let p = [0, 0, D.split.z]; for (let i = 0; i < 4; i++) { const z = D.split.z + D.split.bow * (p[0] / 28) ** 2; p = onSkin([Math.sin(a) * 25, 11 + Math.cos(a) * 25, z]); } return p; };
export const edgeAt = (t, dy = 0) => { const R = radius(t), y = edgeY(t) + dy; return onSkin([R * Math.sin(t), y, R * Math.cos(t)]); };
export const stripK = (z) => soft(D.strip.from + 4, D.strip.from - 14, z);
/** Extra shut-line width under the buttons, so that a pressed button (it swings about its hinge) never touches the body. */
export const TRAVEL = 0.0135, HINGE = -12;
const clear = (z) => 0.85 * soft(-8, 62, z) * D.gap * 2.4;
export const stripY = (t) => edgeY(t) - clear(radius(t) * Math.cos(t));
/** Top of the dark body: leaves room for the light strip where there is one. */
export const bodyY = (t) => stripY(t) - (D.strip.h + D.gap) * stripK(radius(t) * Math.cos(t));
/** Height of the skin (or of a level below it) over a point of the plan. */
export const yAt = (x, z, level = 0) => { let a = 5, b = 46; for (let i = 0; i < 30; i++) { const c = (a + b) / 2; if (F(x, c, z) > level) b = c; else a = c; } return (a + b) / 2; };
export const spineW = K.table(D.spine);

// ---------------------------------------------------------------- panels
/** A point of the parallel surface, lv millimetres outside the skin (negative: inside), with its normal. */
export const lift = (q, lv = 0) => { const p = onSkin(q), n = normal(p); return [p.map((v, i) => v + n[i] * lv), n]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** Grid with given normals; the winding is chosen to agree with them. rows[i][j] = [p, n]. */
export function gridN(R, closed = true) {
  const M = R[0].length, W = closed ? M + 1 : M, pos = [], nor = [], idx = []; let s = 0;
  for (const r of R) for (let j = 0; j < W; j++) { pos.push(...r[j % M][0]); nor.push(...r[j % M][1]); }
  for (let i = 0; i < R.length - 1; i += Math.max(1, R.length >> 3)) for (let j = 0; j < M - 1; j += 5) { const [a, b, c] = [R[i][j], R[i + 1][j], R[i][j + 1]]; s += dot(cross(sub(b[0], a[0]), sub(c[0], a[0])), add(add(a[1], b[1]), c[1])); }
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j, b = a + W, c = b + 1, d = a + 1; if (s > 0) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); return g;
}
/** Joins runs of guesses into one closed loop and rounds the corners between them. */
export function loopOf(runs, r = 1.8, step = 1) {
  const cut = runs.map((q) => { const L = K.pathLength(q), n = Math.max(3, Math.round((L - 2 * r) / step) + 1), e = K.even(q, 400); return range(n, (i) => { const x = (r + (L - 2 * r) * i / (n - 1)) / L * 399, k = Math.min(398, Math.floor(x)); return e[k].map((v, c) => lerp(v, e[k + 1][c], x - k)); }); }), out = [];
  runs.forEach((q, i) => { out.push(...cut[i]); const a = cut[i][cut[i].length - 1], b = q[q.length - 1], c = cut[(i + 1) % runs.length][0]; for (const t of [0.2, 0.4, 0.6, 0.8]) out.push(b.map((v, k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * v + t * t * c[k])); }); return out;
}
const FILLET = [90, 62, 34, 12, 0].map((d) => d * K.RAD);
/**
 * Panel for any roughly convex outline (buttons, palm cover): rows run from the outline to a line down the middle.
 * loop: closed guesses, spine: [a, b] the two ends of that middle line. Returns { outer, inner }: painted face, and wall plus back.
 */
export function ringPanel(loop, mid, { level = 0, r = 0.55, wall = D.wall, rowsN = 16, gap = D.gap } = {}) {
  const N = loop.length, P = loop.map((q) => onSkin(q)), n = P.map((p) => normal(p)), ax = sub(mid[1], mid[0]), LL = dot(ax, ax) || 1;
  const M = P.map((p) => add(mid[0], ax, clamp(dot(sub(p, mid[0]), ax) / LL))), T = P.map((_, j) => unit(sub(P[(j + 1) % N], P[(j + N - 1) % N]))), sgn = Math.sign(P.reduce((s, p, j) => s + dot(cross(n[j], T[j]), unit(sub(M[j], p))), 0));
  const B = n.map((v, j) => unit(cross(v, T[j]).map((q) => q * sgn))), at = (d) => P.map((p, j) => onSkin(add(p, B[j], d)));
  const fil = FILLET.map((a) => { const d = gap / 2 + r * (1 - Math.sin(a)), drop = r * (1 - Math.cos(a)); return at(d).map((p, j) => { const m = normal(p); return [add(p, m, level - drop), unit(add(m.map((v) => v * Math.cos(a)), B[j], -Math.sin(a)))]; }); });
  const rim = at(gap / 2 + r), row = (t, lv) => rim.map((p, j) => { return lift(p.map((v, k) => lerp(v, M[j][k], t)), lv); }), ts = range(rowsN, (i) => ((i + 1) / rowsN) ** 0.9);
  const outer = gridN([...fil, ...ts.map((t) => row(t, level))]), edge = at(gap / 2), en = edge.map((p) => normal(p)), wallRow = (d) => edge.map((p, j) => [add(p, en[j], level - d), B[j].map((v) => -v)]);
  const back = [edge.map((p, j) => [add(p, en[j], level - wall), en[j].map((v) => -v)]), ...range(Math.max(3, rowsN >> 1), (i) => row((i + 1) / Math.max(3, rowsN >> 1), level - wall).map(([p, m]) => [p, m.map((v) => -v)]))];
  // rows from the two sides meet on the middle line without sharing points: a ribbon just below closes the pinholes
  const u = unit(ax), n0 = Math.ceil(Math.sqrt(LL) / 1.5), rib = [-0.9, 0, 0.9].map((w) => range(n0 + 1, (i) => { const q = add(mid[0], u, lerp(-0.9, Math.sqrt(LL) + 0.9, i / n0)), c = onSkin(q); return lift(add(c, unit(cross(normal(c), u)), w), level - 0.05); }));
  const face = cross(sub(rib[0][1][0], rib[0][0][0]), sub(rib[1][0][0], rib[0][0][0])), ribbon = gridN(dot(face, rib[0][0][1]) > 0 ? rib.reverse() : rib, false);
  return { outer: K.merge(outer, ribbon), inner: K.merge(gridN([wallRow(r), wallRow(wall)]), gridN(back)) };
}
const area = (L) => L.reduce((s, p, i) => { const q = L[(i + 1) % L.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
/** Moves a closed 2D outline to its left by d (inwards for a counter-clockwise loop). */
export const offset = (L, d) => { const N = L.length; return L.map((p, i) => { const a = L[(i + N - 1) % N], b = L[(i + 1) % N], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1, m = [-u[1] / lu - v[1] / lv, u[0] / lu + v[0] / lv], l = Math.hypot(...m) || 1, c = Math.max(0.5, l / 2); return [p[0] + m[0] / l * d / c, p[1] + m[1] / l * d / c]; }); };
/** Splits every edge longer than max at its middle until none is left; neighbours split the same edge, so no cracks. */
function refine(pts, tri, max) {
  for (let pass = 0; pass < 9; pass++) {
    const mid = new Map(), m = (a, b) => { const p = pts[a], q = pts[b]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) <= max) return -1; const k = a < b ? `${a},${b}` : `${b},${a}`; if (!mid.has(k)) { mid.set(k, pts.length); pts.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); } return mid.get(k); }, out = [];
    for (const [a, b, c] of tri) { const x = m(a, b), y = m(b, c), z = m(c, a), k = (x >= 0) + (y >= 0) + (z >= 0); if (!k) out.push([a, b, c]); else if (k === 3) out.push([a, x, z], [x, b, y], [z, y, c], [x, y, z]); else if (k === 1) { if (x >= 0) out.push([a, x, c], [x, b, c]); else if (y >= 0) out.push([a, b, y], [a, y, c]); else out.push([a, b, z], [z, b, c]); } else if (x < 0) out.push([z, y, c], [a, b, y], [a, y, z]); else if (y < 0) out.push([a, x, z], [x, b, c], [x, c, z]); else out.push([x, b, y], [a, x, y], [a, y, c]); }
    tri = out; if (!mid.size) break;
  } return tri;
}
/**
 * Panel for any outline with any number of holes, drawn in a 2D chart: map(a, b) -> guess on the skin.
 * The outline is the middle of the shut line; the panel stands back from it by half a gap. Same return as ringPanel.
 */
export function trimPanel(outlinePts, holes, map, { level = 0, r = 0.4, wall = D.wall, gap = D.gap, max = 4, step = 1, keepX = false } = {}) {
  const loops = [outlinePts, ...holes].map((L, i) => { const e = K.even(L, Math.max(10, Math.round(K.pathLength([...L, L[0]]) / (i ? Math.min(step, 0.7) : step))), true); return (area(e) > 0) === (i === 0) ? e : e.reverse(); }), g0 = loops.map((_, i) => (i ? 0 : gap / 2));
  const put = ([a, b], lv) => lift(map(a, b), lv), [q0, qa, qb] = [[0, 0], [0.5, 0], [0, 0.5]].map(([a, b]) => put([outlinePts[0][0] + a, outlinePts[0][1] + b], 0)), hand = Math.sign(dot(cross(sub(qa[0], q0[0]), sub(qb[0], q0[0])), q0[1])); // a chart may be left-handed
  const ring = (L, d, a, drop) => offset(L, d).map((q, j, A) => { const [p, n] = put(q, level), [p1] = put(A[(j + 1) % A.length], level), out = unit(cross(sub(p1, p), n).map((v) => v * hand)); return [add(p, n, -drop), unit(add(n.map((v) => v * Math.cos(a)), out, Math.sin(a)))]; });
  const outer = loops.map((L, i) => gridN(FILLET.map((a) => ring(L, g0[i] + r * (1 - Math.sin(a)), a, r * (1 - Math.cos(a))))));
  const face = (d, lv, s) => { const O = loops.map((L, i) => offset(L, g0[i] + d)), geo = K.flat(O[0], O.slice(1)), pa = geo.attributes.position, pts = range(pa.count, (i) => [pa.getX(i), pa.getY(i)]), ix = geo.index.array, tri = refine(pts, range(ix.length / 3, (i) => [ix[i * 3], ix[i * 3 + 1], ix[i * 3 + 2]]), s > 0 ? max : max * 2.2), pos = [], nor = []; for (const q of pts) { const [p, n] = put(q, lv); pos.push(...p); nor.push(...n.map((v) => v * s)); }
    let w = 0; for (let k = 0; k < tri.length; k += 7) { const [a, b, c] = tri[k].map((i) => pos.slice(i * 3, i * 3 + 3)), n = nor.slice(tri[k][0] * 3, tri[k][0] * 3 + 3); w += dot(cross(sub(b, a), sub(c, a)), n); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setIndex(tri.flatMap(([a, b, c]) => (w > 0 ? [a, b, c] : [a, c, b]))); return o; };
  const walls = loops.map((L, i) => gridN([ring(L, g0[i], Math.PI / 2, r), ring(L, g0[i], Math.PI / 2, wall)]));
  return { outer: K.merge(...outer, face(r, level, 1)), inner: K.merge(...walls, face(0, level - wall, -1)) };
}
/** Closed or open band round the body between two heights: rows of [height(t), level]. ts: angles. */
export const band = (ts, prof, closed = true) => K.grid(prof.map(([y, lv]) => ts.map((t) => { const R = radius(t), h = typeof y === 'function' ? y(t) : y, s = Math.sin(t), c = Math.cos(t); let r = R; for (let i = 0; i < 3; i++) r = R + bulge(r * s, h, r * c); const n = normal([r * s, h, r * c]), l = Math.hypot(n[0], n[2]) || 1, d = lv / l * (h > 4.3 ? Math.min(2.6, 1 / l) : 1); return [r * s + n[0] * d, h, r * c + n[2] * d]; })), { closeV: closed, flip: true }); // moved level, but far enough to keep its distance where the side runs flat
