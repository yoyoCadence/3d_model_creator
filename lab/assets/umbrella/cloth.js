// The cloth: eight gores between the ribs, each hangs on a net of joints. Every shape of it is worked out here, in the frame of a gore: x outward through its middle, y up, z across (the rib at -22.5° first). No three.js.
import { D, HALF, PI, TAU, abs, cos, hypot, max, min, sin, sqrt } from './size.js';
import { TABLE, along, curve, lean } from './frame.js';
export const ROWS = [0, 0.05, 0.1, 0.16, 0.25, 0.36, 0.48, 0.6, 0.7, 0.8, 0.9, 1], K = 8;               // joints: along the rib, and from the rib to the middle of the gore
const lerp = (a, b, t) => a + (b - a) * t, S = sin(HALF), C = cos(HALF);
/** Seam: the cloth lies a little outside the middle of the rib. [r, y, lean] */
export function seam(c, q, s) { const a = lean(c, s), p = along(q, s); return [p[0] + D.lift * cos(a), p[1] + D.lift * sin(a), a]; }
const OPENC = TABLE.at(-1).c, OPENQ = curve(OPENC);
/** Half the width of a gore at s along the rib: as wide as it is when it stands open, and a hair more. */
export const WIDTH = (s) => seam(OPENC, OPENQ, s)[0] * S * 1.0006;
/** Cut to lie smooth when open: a line at t across the half gore is shorter than the seam beside it. How much shorter down to s (mm). */
const SHORT = (() => { const n = 40, cum = Array.from({ length: K + 1 }, (_, k) => { const t = k / K, o = [0]; let p = null; for (let i = 0; i <= n; i++) { const [r, y] = seam(OPENC, OPENQ, i / n), q = [r * C, y, r * S * (1 - t)]; if (p) o.push(o.at(-1) + hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])); p = q; } return o; }); return (s, k) => { const x = min(n - 1e-6, s * n), i = x | 0, g = (c) => c[i] + (c[i + 1] - c[i]) * (x - i); return g(cum[0]) - g(cum[k]); }; })();
/** The hem is cut hollow: at t across the half gore (0 rib, 1 middle) the cloth ends at this s. */
export const HEM = (t) => 1 - 0.05 * (1 - (1 - t) ** 2);
/** Unrolled fold: heading along the way so that a strip of length w spans the distance h. Returns [[across, out], …] */
const NT = K * 6, LEAN = Array.from({ length: NT }, (_, i) => 1 - ((i + 0.5) / NT) ** 9);
function tent(h, w) {
  if (w <= h) return Array.from({ length: NT + 1 }, (_, i) => [i / NT * h, 0]);
  const reach = (b) => { let x = 0; for (let i = 0; i < NT; i++) x += cos(b * LEAN[i]); return x / NT * w; }; let a = 0, b = 1.9; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; if (reach(m) > h) a = m; else b = m; }
  const g = (a + b) / 2, o = [[0, 0]]; let x = 0, y = 0; for (let i = 0; i < NT; i++) { x += cos(g * LEAN[i]) / NT * w; y += sin(g * LEAN[i]) / NT * w; o.push([x, y]); } return o;
}
/** Rolled: both sides of the fold run from their rib to the common tip at angle tip, evenly outward. Ribs at ∓HALF. Returns { L, R, tip radius }. */
function roll(r, w, tip, tight = 1) {
  const inside = 0.8 * min(1, tight * 1.5);   // the under side runs this much further in: room for the two back faces
  const n = K * 6, path = (a0, g, under = 0) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, a = lerp(a0, tip, t), q = r + g * t - under * t; o.push([q * cos(a), q * sin(a)]); } return o; }, len = (a0, g, under) => { let s = 0; const d = cos((tip - a0) / n), e = g - under; for (let i = 0; i < n; i++) { const p = r + e * i / n, q = r + e * (i + 1) / n; s += sqrt(p * p + q * q - 2 * p * q * d); } return s; };
  let a = 0, b = w * 1.6 + 1; for (let i = 0; i < 22; i++) { const g = (a + b) / 2; if (len(-HALF, g, 0) + len(HALF, g, inside) > 2 * w) b = g; else a = g; } const g = (a + b) / 2; return { L: path(-HALF, g), R: path(HALF, g, inside), g };
}
/** How far a fold of width w goes round when it is rolled up tight: neighbouring layers D.cloth apart. */
export const FULL = (r, w) => { let a = 0, b = 14; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (roll(r, w, m).g > 2 * D.cloth * (m + HALF) / (2 * HALF)) a = m; else b = m; } return (a + b) / 2; };
const even = (p) => { const l = [0]; for (let i = 1; i < p.length; i++) l.push(l[i - 1] + hypot(...p[i].map((v, k) => v - p[i - 1][k]))); const o = []; let j = 0; for (let k = 0; k <= K; k++) { const x = l.at(-1) * k / K; while (j < p.length - 2 && l[j + 1] < x) j++; const f = (x - l[j]) / (l[j + 1] - l[j] || 1), t = p[j + 1].map((v, i) => v - p[j][i]), a = p[max(0, j - 1)], b = p[min(p.length - 1, j + 2)], d = b.map((v, i) => v - a[i]), m = hypot(...d) || 1; o.push([p[j].map((v, i) => v + t[i] * min(1, f)), d.map((v) => v / m)]); } return o; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); };
/** All joints of one gore. c: shape of the ribs, wrap: 0 folds stand out … 1 rolled up. Returns out[row][side][k] = { p, x, y, z }: place, and axes across, along the rib, outward. */
const KEPT = new Map();
export function net(c, wrap = 0) {
  const key = `${c.map((v) => v.toFixed(7))} ${wrap.toFixed(7)}`, old = KEPT.get(key); if (old) return old; if (KEPT.size > 7) KEPT.delete(KEPT.keys().next().value);
  const q = curve(c), out = ROWS.map((s, row) => {
    const [r, h, a] = seam(c, q, s), w = WIDTH(s), ax = [sin(a) * C, -cos(a), 0], al = hypot(...ax), dn = ax.map((v) => v / al), up = [-dn[1], dn[0], 0], base = [r * C, h], t = tent(r * S, w), flat = [t.map(([x, y]) => [base[0] + up[0] * y, base[1] + up[1] * y, -r * S + x]), t.map(([x, y]) => [base[0] + up[0] * y, base[1] + up[1] * y, r * S - x])]; let sides = flat;
    if (wrap > 0) { const tip = (FULLS[row] ??= FULL(r, w)) * wrap, o = roll(r, w, tip, wrap), k = min(1, wrap / 0.06), mix = (A, B) => A.map((p, i) => p.map((v, j) => lerp(v, B[i][j], k))); sides = [o.L, o.R].map((p, i) => mix(flat[i], p.map(([x, z]) => [x, h, z]))); }
    const slack = 1 - min(1, r * S / w) ** 2; return sides.map((p, i) => even(p).map(([pt, d], j) => { const e = SHORT(s, j) * slack; pt = pt.map((v, l) => v - dn[l] * e); const x = i ? d : d.map((v) => -v), z = unit(cross(dn, x)), y = cross(z, x); return { p: pt, x, y, z }; }));
  }); KEPT.set(key, out); return out;
}
/** A place on the spread or folded (not rolled) cloth: at s along the rib, d mm from the middle of the gore towards +z, over the next rib if need be. [x, y, z] and the way out. */
export function surf(c, s, d) { const q = curve(c), [r, h, a] = seam(c, q, s), w = WIDTH(s), ax = [sin(a) * C, -cos(a)], al = hypot(...ax), up = [cos(a) / al, sin(a) * C / al], t = tent(r * S, w), over = d > w, f = min(1, abs(w - d) / w) * (t.length - 1), i = min(t.length - 2, f | 0), x = lerp(t[i][0], t[i + 1][0], f - i), y = lerp(t[i][1], t[i + 1][1], f - i), e = SHORT(s, f / (t.length - 1) * K | 0) * (1 - min(1, r * S / w) ** 2), R = r * C + up[0] * y - ax[0] / al * e, z = r * S - x, H = h + up[1] * y - ax[1] / al * e; if (!over) return [[R, H, z], [up[0], up[1], 0]]; const ca = cos(2 * HALF), sa = sin(2 * HALF); return [[R * ca + z * sa, H, R * sa - z * ca], [up[0] * ca, up[1], up[0] * sa]]; }
/** Top of the fold at s along the rib: [distance from the shaft, y, angle round it]. */
export function fold(c, wrap, s) { const q = curve(c), [r, h, a] = seam(c, q, s), w = WIDTH(s), ax = [sin(a) * C, -cos(a)], al = hypot(...ax), up = [cos(a) / al, sin(a) * C / al], e = SHORT(s, K) * (1 - min(1, r * S / w) ** 2), er = -ax[0] / al * e, eh = -ax[1] / al * e, t = tent(r * S, w).at(-1); if (wrap <= 0) return [r * C + up[0] * t[1] + er, h + up[1] * t[1] + eh, 0, up]; const tip = turned(s, r, w) * wrap, o = roll(r, w, tip, wrap), k = min(1, wrap / 0.06); return [lerp(r * C + up[0] * t[1], r + o.g, k) + er, lerp(h + up[1] * t[1], h, k) + eh, tip * k, up]; }
const FULLS = [], SEEN = new Map(); function turned(s, r, w) { const k = Math.round(s * 1e5); if (!SEEN.has(k)) SEEN.set(k, FULL(r, w)); return SEEN.get(k); } export const turns = () => ROWS.map((_, i) => FULLS[i]); void PI; void TAU; void abs; void sqrt;
