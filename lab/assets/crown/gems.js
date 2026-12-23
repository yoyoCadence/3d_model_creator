// Lapidary: every stone is a convex solid cut by planes, one flat facet at a time, exactly the way a real stone is cut.
// Pure maths, no three.js: the sheet draws the same facets that the model is made of.
// Local frame: x right, y up, z out of the setting (the table faces +z), girdle at z = 0. Sizes in the asset's unit.

const RAD = Math.PI / 180, TAU = Math.PI * 2;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => a + (b - a) * t;

/** Plane through three points, facing away from the middle of the stone. */
function through(a, b, c, part) { let n = unit(cross(sub(b, a), sub(c, a))), d = dot(n, a); if (d < 0) { n = n.map((v) => -v); d = -d; } return { n, d, part }; }
/** Plane through a point with a given outward direction. */
const facing = (n, p, part) => { const u = unit(n); return { n: u, d: dot(u, p), part }; };

/** Intersects half-spaces n.x <= d. Returns the facets that survive: { n, d, part, poly: [[x, y, z], …] } counter-clockwise from outside. */
export function solid(planes, size = 1000) {
  const eps = size * 1e-7;
  return planes.flatMap((f, i) => {
    const u = unit(cross(Math.abs(f.n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], f.n)), v = cross(f.n, u), o = f.n.map((x) => x * f.d);
    let poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => o.map((x, k) => x + (u[k] * a + v[k] * b) * size));
    for (let j = 0; j < planes.length && poly.length; j++) {
      const g = planes[j]; if (j === i || (dot(g.n, f.n) > 1 - 1e-9 && Math.abs(g.d - f.d) < eps && j > i)) continue;
      const out = []; poly.forEach((p, k) => { const q = poly[(k + 1) % poly.length], a = dot(g.n, p) - g.d, b = dot(g.n, q) - g.d; if (a <= eps) out.push(p); if ((a < -eps && b > eps) || (a > eps && b < -eps)) { const t = a / (a - b); out.push(p.map((x, m) => lerp(x, q[m], t))); } }); poly = out;
    }
    const clean = poly.filter((p, k) => Math.hypot(...sub(p, poly[(k + 1) % poly.length])) > size * 2e-6); return clean.length > 2 ? [{ ...f, poly: clean }] : [];
  });
}

// ---- girdle outlines: f(t) -> { p: [x, y], n: [nx, ny] }, t in 0..1 counter-clockwise from +x
const ellipse = (w, h) => (t) => { const a = t * TAU, c = Math.cos(a), s = Math.sin(a), n = unit([c * h, s * w, 0]); return { p: [w / 2 * c, h / 2 * s], n }; };
const cushion = (w, h, e = 2.9) => (t) => { const a = t * TAU, c = Math.cos(a), s = Math.sin(a), x = Math.sign(c) * Math.abs(c) ** (2 / e), y = Math.sign(s) * Math.abs(s) ** (2 / e); return { p: [w / 2 * x, h / 2 * y], n: unit([Math.sign(x) * Math.abs(x) ** (e - 1) / w, Math.sign(y) * Math.abs(y) ** (e - 1) / h, 0]) }; };
/** Pear: a half circle below, two long arcs meeting in a point at the top. The middle of the round part is lifted so the stone is centred. */
const pear = (w, h) => { const r = w / 2, tip = h - r, R = (tip * tip + r * r) / (2 * r), top = Math.atan2(tip, R - r), cy = r - h / 2; // half circle takes 48 % of the walk
  return (t) => { t = ((t % 1) + 1) % 1; if (t >= 0.26 && t <= 0.74) { const a = Math.PI + (t - 0.26) / 0.48 * Math.PI; return { p: [r * Math.cos(a), cy + r * Math.sin(a)], n: [Math.cos(a), Math.sin(a), 0] }; } const right = t > 0.5, k = right ? (t - 0.74) / 0.26 : (0.26 - t) / 0.26, a = top * Math.min(0.999, k), x = R * Math.cos(a) - (R - r), y = cy + R * Math.sin(a); return { p: [right ? x : -x, y], n: [right ? Math.cos(a) : -Math.cos(a), Math.sin(a), 0] }; }; };
export const OUTLINES = { round: ellipse, oval: ellipse, cushion, pear };

/** Points of a stone's outline as the setting needs it: grown by off, count points. Octagon for the step cut. */
export function outline(cut, w, h, off = 0, count = 40) {
  if (cut === 'emerald') { const c = Math.min(w, h) * 0.2, k = off * 0.414, a = w / 2 + off, b = h / 2 + off; return [[a, -b + c + k - off * 0], [a, b - c - k], [a - c - k, b], [-a + c + k, b], [-a, b - c - k], [-a, -b + c + k], [-a + c + k, -b], [a - c - k, -b]]; }
  const f = (OUTLINES[cut] ?? ellipse)(w, h); return Array.from({ length: count }, (_, i) => { const { p, n } = f(i / count); return [p[0] + n[0] * off, p[1] + n[1] * off]; });
}

/**
 * Brilliant cut over any girdle outline: table, stars, kites, upper halves, girdle, lower halves, pavilion mains.
 * On a round stone the numbers give the textbook angles: kites 34.5°, stars 22°, pavilion 40.7°.
 */
export function brilliant(cut, w, h, { n = 8, table = 0.57, crown = 0.149, depth = 0.43, girdle = 0.02, shift = 0 } = {}) {
  const f = OUTLINES[cut](w, h), S = Math.min(w, h), C = crown * S, G = girdle * S, P = -depth * S, at = (i) => f((i + shift) / n), pt = (q, k, z) => [q.p[0] * k, q.p[1] * k, z], out = [{ n: [0, 0, 1], d: C + G, part: 'table' }];
  for (let i = 0; i < n; i++) {
    const a = at(i), m = at(i + 0.5), b = at(i + 1), tan = (q) => [-q.n[1], q.n[0], 0], add = (p, v) => [p[0] + v[0], p[1] + v[1], p[2] + v[2]];
    const g = pt(a, 1, G), lo = pt(a, 1, 0), star = pt(m, 0.78, G + C * 0.65), q = 0.24;
    out.push(through(g, add(g, tan(a)), pt(a, table, C + G), 'kite'), through(pt(a, table, C + G), pt(b, table, C + G), star, 'star'));
    out.push(through(g, pt(m, 1, G), star, 'upper'), through(pt(m, 1, G), pt(b, 1, G), star, 'upper'));
    out.push(through(lo, add(lo, tan(a)), [0, 0, P], 'main'), through(lo, pt(m, 1, 0), pt(m, q, P * (1 - q * Math.cos(Math.PI / n))), 'lower'), through(pt(m, 1, 0), pt(b, 1, 0), pt(m, q, P * (1 - q * Math.cos(Math.PI / n))), 'lower'));
    for (const t of [i, i + 0.25, i + 0.5, i + 0.75]) { const s = at(t); out.push(facing(s.n, pt(s, 1, 0), 'girdle')); }
  }
  return solid(out, S * 8);
}

/**
 * What you see inside a stone: a many-tiered pavilion (mixed cut), drawn in to the outline and turned to face the viewer.
 * Two bounces inside a real stone send the light back up; a single mirror does the same if its normal leans only a little,
 * so every facet carries a made-up normal `n` near the axis. rnd: 0..1 generator. lean: how far the normals stray. lift: tips them all towards +y, for stones
 * that stand upright: otherwise they would mirror the dark floor.
 */
export function foil(cut, w, h, rnd, { n = 12, depth = 0.34, tiers = [[1, 0], [0.74, 0.46], [0.48, 0.76], [0.22, 0.94]], lean = 0.42, lift = 0 } = {}) {
  const S = Math.min(w, h), oct = cut === 'emerald', f = oct ? null : OUTLINES[cut](w, h), N = oct ? 8 : n, ring = (k, z, j) => (oct ? stepRing(w, h, (1 - k) * S * 0.5, z) : Array.from({ length: N }, (_, i) => { const q = f((i + (j % 2) / 2) / N); return [q.p[0] * k, q.p[1] * k, z]; }));
  const R = tiers.map(([k, d], j) => ring(k, -d * depth * S, j)), tris = [], out = [];
  for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < N; i++) { const a = R[j], b = R[j + 1], q = (i + 1) % N, o = oct ? 0 : j % 2; if (oct) { const m = [0, 1, 2].map((k) => (a[i][k] + a[q][k] + b[i][k] + b[q][k]) / 4); if (j < 2 && i % 2 === 1) tris.push([a[i], a[q], m], [a[q], b[q], m], [b[q], b[i], m], [b[i], a[i], m]); else tris.push([a[i], a[q], b[q], b[i]]); } else if (o) tris.push([a[i], a[q], b[q]], [a[i], b[q], b[i]]); else tris.push([a[i], a[q], b[i]], [a[q], b[q], b[i]]); }
  const c = [0, 0, -depth * S]; for (let i = 0; i < N; i++) tris.push([R[R.length - 1][i], R[R.length - 1][(i + 1) % N], c]);
  for (const poly of tris) { if (Math.hypot(...cross(sub(poly[1], poly[0]), sub(poly[2], poly[0]))) < 1e-9) continue; const m = [0, 1].map((k) => poly.reduce((s, p) => s + p[k], 0) / poly.length), a = Math.atan2(-m[1], -m[0]) + (rnd() - 0.5) * 2.2, t = lean * (0.1 + 0.9 * rnd()); out.push({ n: unit([Math.cos(a) * t, Math.sin(a) * t + lift, 1]), poly, part: 'foil' }); }
  return out;
}
// eight-sided ring of a step cut, drawn in by `inset`; long stones end in a keel
function stepRing(w, h, inset, z) { const a = Math.max(0.01, w / 2 - inset), b = Math.max(0.01, h / 2 - inset), c = Math.min(Math.min(w, h) * 0.2, Math.min(a, b) * 0.6); return [[a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c], [-a + c, -b], [a - c, -b]].map(([x, y]) => [x, y, z]); }

/** Emerald (step) cut: eight-sided girdle, three steps up to a big table, four steps down to a keel. */
export function step(w, h, { crown = [[0, 0.02], [0.055, 0.085], [0.115, 0.135], [0.18, 0.165]], pavilion = [[0, 0], [0.09, 0.17], [0.2, 0.31], [0.34, 0.43], [0.5, 0.5]] } = {}) {
  const S = Math.min(w, h), c = S * 0.2, k = Math.SQRT1_2, edges = [[1, 0, w / 2], [0, 1, h / 2], [-1, 0, w / 2], [0, -1, h / 2], ...[[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => [a * k, b * k, (w / 2 + h / 2 - c) * k])], top = crown[crown.length - 1][1] * S, out = [{ n: [0, 0, 1], d: top, part: 'table' }];
  for (const [nx, ny, d] of edges) {
    out.push({ n: [nx, ny, 0], d, part: 'girdle' });
    for (const [rows, s, part] of [[crown, 1, 'step'], [pavilion, -1, 'lower']]) for (let i = 1; i < rows.length; i++) { const [o0, z0] = rows[i - 1], [o1, z1] = rows[i], dz = (z1 - z0) * S, di = (o1 - o0) * S, l = Math.hypot(dz, di), r = d - o0 * S; out.push({ n: [nx * dz / l, ny * dz / l, s * di / l], d: r * dz / l + z0 * S * di / l, part }); }
  }
  return solid(out, Math.max(w, h) * 6);
}

/** Briolette drop: faceted all round, no table. Axis along y, tip up, middle at the origin. */
export function briolette(w, h, { n = 10, rows = 7 } = {}) {
  const f = pear(w, h), out = [];
  for (let j = 0; j < rows; j++) { const t = 0.5 + 0.5 * (j + 0.35) / rows * 0.995, { p, n: m } = f(t); for (let i = 0; i < n; i++) { const a = (i + (j % 2) / 2) / n * TAU, c = Math.cos(a), s = Math.sin(a); out.push(facing([m[0] * c, m[1], m[0] * s], [p[0] * c, p[1], p[0] * s], j % 2 ? 'kite' : 'main')); } }
  return solid(out, h * 6);
}

/** Pavé stone: a six-sided single cut, crown only (its back is buried in the metal). Under 30 triangles, there are hundreds. */
export function melee(d) {
  const r = d / 2, out = [{ n: [0, 0, 1], d: d * 0.17, part: 'table' }, { n: [0, 0, -1], d: d * 0.12, part: 'back' }];
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, m = a + TAU / 12; out.push(facing([Math.cos(a) * Math.sin(38 * RAD), Math.sin(a) * Math.sin(38 * RAD), Math.cos(38 * RAD)], [Math.cos(a) * r, Math.sin(a) * r, d * 0.02], 'kite'), facing([Math.cos(m) * Math.sin(21 * RAD), Math.sin(m) * Math.sin(21 * RAD), Math.cos(21 * RAD)], [Math.cos(m) * r * 0.6, Math.sin(m) * r * 0.6, d * 0.17], 'star'), { n: [Math.cos(a), Math.sin(a), 0], d: r, part: 'girdle' }); }
  return solid(out, d * 8).filter((f) => f.part !== 'back' && f.part !== 'girdle');
}

/** Any stone by name. */
export const stone = (cut, w, h = w, o) => (cut === 'emerald' ? step(w, h, o) : cut === 'briolette' ? briolette(w, h, o) : brilliant(cut, w, h, { shift: cut === 'pear' ? 0.5 : cut === 'cushion' ? 0.5 : 0, ...o }));
