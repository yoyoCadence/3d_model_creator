// Stacking toolkit: every layer is computed on the height field of what lies under it, then laid into the field for the next one.
//   const F = new Field(half, cell, y0)     what is there so far, seen from above
//   F.seat(x, z, r)                         a stiff slice settles on the high spots: returns its underside as a tilted plane
//   F.soft(r)                               what a soft body feels: bumps smaller than r are gone
//   drape(F, …)                             a limp sheet laid from its middle: follows the ground, bends over the edge, hangs
//   slab(rows, …)                           gives such a surface thickness, a rounded rim, colours and uv
//   F.lay(geometry)                         the layer becomes part of the ground
import * as K from '../../kit/index.js';
const { THREE, TAU, RAD, clamp, lerp, smooth, range } = K;

export class Field {
  constructor(half, cell, y0 = 0) { this.half = half; this.cell = cell; this.n = Math.ceil(2 * half / cell) + 1; this.h = new Float32Array(this.n ** 2).fill(y0); }
  at(x, z) {
    const n = this.n, u = clamp((x + this.half) / this.cell, 0, n - 1.001), v = clamp((z + this.half) / this.cell, 0, n - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = this.h, k = j * n + i;
    return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + n] * (1 - a) + h[k + n + 1] * a) * b;
  }
  /** Raises the field to the top of a geometry (in the field's own coordinates). */
  lay(...geos) {
    const { n, half, cell, h } = this;
    for (const g of geos) { const p = g.attributes.position, I = g.index.array, X = (i) => (p.getX(i) + half) / cell, Z = (i) => (p.getZ(i) + half) / cell;
      for (let k = 0; k < I.length; k += 3) {
        const [a, b, c] = [I[k], I[k + 1], I[k + 2]], ax = X(a), az = Z(a), bx = X(b), bz = Z(b), cx = X(c), cz = Z(c), ay = p.getY(a), by = p.getY(b), cy = p.getY(c), D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(n - 1, Math.ceil(Math.max(ax, bx, cx))), z0 = Math.max(0, Math.floor(Math.min(az, bz, cz))), z1 = Math.min(n - 1, Math.ceil(Math.max(az, bz, cz)));
        for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { let y; if (Math.abs(D) < 1e-9) y = Math.max(ay, by, cy); else { const u = ((bz - cz) * (i - cx) + (cx - bx) * (j - cz)) / D, v = ((cz - az) * (i - cx) + (ax - cx) * (j - cz)) / D, w = 1 - u - v; if (u < -0.02 || v < -0.02 || w < -0.02) continue; y = u * ay + v * by + w * cy; } const q = j * n + i; if (y > h[q]) h[q] = y; }
      } } return this;
  }
  _pass(r, op) { // separable window filter: op 'mean' or 'max'
    const { n } = this, R = Math.max(0, Math.round(r / this.cell)), out = new Field(this.half, this.cell); let a = this.h; if (!R) { out.h.set(a); return out; }
    for (const [step, line] of [[1, n], [n, 1]]) { const b = new Float32Array(n * n); for (let l = 0; l < n; l++) for (let i = 0; i < n; i++) { let s = op === 'max' ? -1e9 : 0; for (let q = -R; q <= R; q++) { const v = a[l * line + clamp(i + q, 0, n - 1) * step]; if (op === 'max') { if (v > s) s = v; } else s += v; } b[l * line + i * step] = op === 'max' ? s : s / (2 * R + 1); } a = b; } out.h.set(a); return out;
  }
  soft(r) { return this._pass(r * 0.6, 'mean')._pass(r * 0.6, 'mean'); }
  /** Grown sideways by r: keeps a sheet off the walls it hangs beside. */
  grown(r) { return this._pass(r, 'max').soft(r * 0.8); }
  /** Plane a stiff disc rests on. sink: how far the high spots press into it. Returns f(x, z) -> y with f.y (height in the middle). */
  seat(x, z, r, { sink = 0.5, tilt = 7, ring = 0 } = {}) {
    const P = []; for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) { const d = Math.hypot(i, j) / 9; if (d <= 1 && d >= ring) P.push([i / 9 * r, j / 9 * r, this.at(x + i / 9 * r, z + j / 9 * r)]); }
    let c = Math.max(...P.map((p) => p[2])), a = 0, b = 0;
    for (let it = 0; it < 14; it++) { // least squares in which points above the plane weigh more: it climbs onto the support
      let sw = 0, sx = 0, sz = 0, sy = 0, xx = 0, zz = 0, xz = 0, xy = 0, zy = 0; for (const [u, v, y] of P) { const w = y > c + a * u + b * v ? 1 : it ? 0.12 : 1; sw += w; sx += w * u; sz += w * v; sy += w * y; xx += w * u * u; zz += w * v * v; xz += w * u * v; xy += w * u * y; zy += w * v * y; }
      const M = new THREE.Matrix3().set(xx, xz, sx, xz, zz, sz, sx, sz, sw).invert(), s = new THREE.Vector3(xy, zy, sy).applyMatrix3(M); [a, b, c] = [s.x, s.y, s.z];
    }
    const m = Math.tan(tilt * RAD), l = Math.hypot(a, b); if (l > m) { a *= m / l; b *= m / l; }
    c += Math.max(...P.map(([u, v, y]) => y - c - a * u - b * v)) - sink; const f = (px, pz) => c + a * (px - x) + b * (pz - z); f.y = c; return f;
  }
}

/** Rows of a surface laid from the middle outward. ks: rising 0..1, na: rays, len(a): length of the sheet along ray a,
 *  bend: smallest radius it folds at, hang: steepest angle. Returns rows[i][j] = [x, y, z]. */
export function drape(field, { at: [x, z], len, ks, na, bend = 5, hang = 80, gap = 0.2, step = 0.5, even = 2 }) {
  const cols = range(na, (j) => {
    const a = TAU * j / na, c = Math.cos(a), s = Math.sin(a), L = len(a), N = Math.ceil(L / step), path = [[0, field.at(x, z) + gap]]; let r = 0, y = path[0][1], th = 0;
    for (let i = 0; i < N; i++) { th = Math.max(th - step / bend, -hang * RAD); let q = r + step * Math.cos(th), w = y + step * Math.sin(th); const g = field.at(x + q * c, z + q * s) + gap; if (w < g) { w = Math.min(g, y + step * 1.2); th = clamp(Math.atan2(w - y, q - r), -hang * RAD, 0.7); } r = q; y = w; path.push([r, y]); }
    return ks.map((k) => { const t = k * N, i = Math.min(N - 1, Math.floor(t)), f = t - i; return [lerp(path[i][0], path[i + 1][0], f), lerp(path[i][1], path[i + 1][1], f)]; });
  });
  let R = ks.map((_, i) => cols.map((c) => c[i]));
  for (let q = 0; q < even; q++) R = R.map((row) => row.map((p, j) => { const a = row[(j + na - 1) % na], b = row[(j + 1) % na]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; })); // neighbouring rays pull on each other
  return R.map((row) => row.map(([r, y], j) => { const a = TAU * j / na; return [x + r * Math.cos(a), y, z + r * Math.sin(a)]; }));
}

/** Rows of a disc that rests on its underside function: outline(a) = radius, y(x, z) = height. */
export const disc = ([x, z], outline, y, ks, na) => ks.map((k) => range(na, (j) => { const a = TAU * j / na, r = outline(a) * k, px = x + r * Math.cos(a), pz = z + r * Math.sin(a); return [px, y(px, pz), pz]; }));
/** 0..1 with more rows near the rim. */
export const rows = (n, power = 0.6) => range(n, (i) => (i / (n - 1)) ** power);

/** Closed body from the rows of its underside: thickness t(k, a) goes up along the normal, the rim is a half round.
 *  paint(k, a, side, p, n) -> colour (side 1 top, 0 rim, -1 underside); uv runs over the disc 0..1 unless given. skip: the underside needs fewer rows. */
export function slab(under, ks, t, { round = 5, skip = 2, paint = null, uv = null, bulge = 1 } = {}) {
  const nu = under.length, na = under[0].length, g0 = K.grid(under, { closeV: true }), nn = g0.attributes.normal, up = nn.getY(Math.floor(nu / 3) * (na + 1)) > 0 ? 1 : -1;
  const N = (i, j) => { const q = i * (na + 1) + j; return [nn.getX(q) * up, nn.getY(q) * up, nn.getZ(q) * up]; }, out = [], info = [], A = (j) => TAU * j / na;
  const put = (i, f, k, side) => { out.push(range(na, (j) => f(under[i][j], N(i, j), t(ks[i], A(j)), j))); info.push([k, side]); };
  for (let i = 0; i < nu - 1; i++) put(i, (p, n, d) => p.map((v, q) => v + n[q] * d), ks[i], 1);
  for (let s = 0; s <= round; s++) { const c = Math.cos(Math.PI * s / round), e = Math.sin(Math.PI * s / round) * bulge; put(nu - 1, (p, n, d, j) => { const b = under[nu - 2][j], o = p.map((v, q) => v - b[q]), l = Math.hypot(...o) || 1; return p.map((v, q) => v + n[q] * d * (0.5 + 0.5 * c) + o[q] / l * d * 0.5 * e); }, 1, s === 0 ? 1 : s === round ? -1 : 0); }
  for (let i = nu - 2; i > 0; i -= skip) put(i, (p) => p, ks[i], -1); put(0, (p) => p, 0, -1);
  const g = K.grid(out, { closeV: true }), W = na + 1, P = g.attributes.position, n2 = g.attributes.normal, T = g.attributes.uv, C = paint ? new Float32Array(P.count * 3) : null; K.orient(g);
  info.forEach(([k, side], i) => { for (let j = 0; j < W; j++) { const q = i * W + j, a = A(j), p = [P.getX(q), P.getY(q), P.getZ(q)], [u, v] = uv ? uv(k, a, side, p) : [0.5 + 0.5 * k * Math.cos(a), 0.5 + 0.5 * k * Math.sin(a)]; T.setXY(q, u, v); if (C) paint(k, a, side, p, [n2.getX(q), n2.getY(q), n2.getZ(q)]).toArray(C, q * 3); } });
  if (C) g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
}

/** Colour ramp: ramp([[0, '#..'], [0.4, '#..'], [1, '#..']])(t) -> THREE.Color (a fresh one, safe to lerp further). */
export function ramp(stops) { const S = stops.map(([t, h]) => [t, new THREE.Color(h)]); return (t) => { let i = 0; while (i < S.length - 2 && t > S[i + 1][0]) i++; return S[i][1].clone().lerp(S[i + 1][1], smooth(S[i][0], S[i + 1][0], t)); }; }

/** Cell noise in 3D for things made of grains: f(x, y, z) fills and returns out = { d: distance to the grain's middle, gap: 0 at the seam between two grains, id: 0..1 per grain }. */
export function cells(seed) {
  const r = K.rng(seed), T = Float32Array.from({ length: 1024 * 4 }, () => r()), out = { d: 0, gap: 0, id: 0 };
  return (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let a = 9, b = 9, id = 0;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const q = ((Math.imul(X + i, 73856093) ^ Math.imul(Y + j, 19349663) ^ Math.imul(Z + k, 83492791)) & 1023) * 4, dx = X + i + T[q] - x, dy = Y + j + T[q + 1] - y, dz = Z + k + T[q + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < a) { b = a; a = d; id = T[q + 3]; } else if (d < b) b = d; }
    out.d = Math.sqrt(a); out.gap = Math.sqrt(b) - out.d; out.id = id; return out; };
}
