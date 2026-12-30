// The shell as geometry: outer wall, mother of pearl inside, the walls between the chambers and the tube through them.
import * as K from '../../kit/index.js';
import { D, R, TAU, SEPTA, BORN, range, lerp, clamp, smooth, side, sideNormal, onShell, onSeptum, onTube, rOf, lip } from './size.js';
const { merge, sweep, THREE } = K, { max, min, abs, round, ceil, hypot } = Math;
const NV = 26, vs = range(NV + 1, (i) => i / NV);
/** Skin over a grid of points with uv = [turns back from the mouth, v]; out = +1 when the front face looks away from the shell. */
function skin(rows, uv, flip) { const g = K.grid(rows, { flip, uv: null }); const t = g.attributes.uv, n = rows[0].length; rows.forEach((r, i) => r.forEach((_, j) => t.setXY(i * n + j, ...uv(i, j)))); return g; }
/** One stretch of wall between two angles on one side. The last stretch ends at the lip. Returns { out, pearl }. */
export function stretch(t0, t1, s, { mouth = false, dn = 0.07 } = {}) {
  const n = max(2, ceil((t1 - t0) / dn)), T = (i, v) => { const e = mouth ? t1 + lip(v) : t1; return lerp(t0, e, i / n); }, w = D.wall, thin = (i, v) => (mouth ? w * lerp(1, 0.35, smooth(n - 2, n, i)) : w) * lerp(1, 0.8, smooth(0.2, 0, v)), A = range(n + 1, (i) => vs.map((v) => onShell(T(i, v), v, s))), B = range(n + 1, (i) => vs.map((v) => onShell(T(i, v), v, s, thin(i, v)))), U = (i, j) => [max(0.004, -T(i, vs[j]) / TAU), s > 0 ? vs[j] * 0.5 : 1 - vs[j] * 0.5];
  const out = skin(A, U, s > 0), pearl = [skin(B, U, s < 0)], edge = (P, Q, f) => K.grid([P, Q], { flip: f }); pearl.push(edge(A.map((r) => r.at(-1)), B.map((r) => r.at(-1)), s > 0)); if (mouth) pearl.push(edge(A.at(-1), B.at(-1), s < 0)); return { out, pearl: K.orient ? merge(...pearl) : merge(...pearl) };
}
/** A chamber wall, one side: a thin bowl with a rounded edge where it is cut. */
export function septum(t, s, { ns = 12, nv = 14 } = {}) { const th = 0.0042 + 0.02 / rOf(t) * 0.5, face = (b) => range(ns + 1, (i) => range(nv + 1, (j) => onSeptum(t, i / ns, 1 - (1 - j / nv) ** 1.25, s, b))), F = face(0), B = face(th), rim = K.grid([F.map((r) => r.at(-1)), B.map((r) => r.at(-1))], { flip: s > 0 }); return merge(K.grid(F, { flip: s < 0 }), K.grid(B, { flip: s > 0 }), rim); }
/** Closed cap where the shell began. */
export const cap = (s) => K.grid(range(7, (i) => range(9, (j) => onSeptum(BORN + 0.02, i / 6, j / 8, s))), { flip: s < 0 });
/** The tube, with a short collar at every wall. t0, t1: from and to. */
export function tube(t0, t1) { const n = max(3, ceil((t1 - t0) / 0.05)), pts = range(n + 1, (i) => onTube(lerp(t0, t1, i / n))), rr = (u) => 0.0125 * rOf(lerp(t0, t1, u)) + 0.018; return sweep(pts, { raw: true, r: rr, ring: 9, seg: n }); }
export function collar(t) { const t1 = t - 0.36 * 0.9, q = range(7, (i) => onTube(t1 - 0.02 - i * 0.012)); return sweep(q, { raw: true, r: (u) => (0.0125 * rOf(t1) + 0.018) * lerp(2.1, 1.35, smooth(0, 0.6, u)), ring: 10, seg: 6 }); }
/** Shell laid over the navel, as in a grown animal: a low dome that starts on the newest turn and closes over the axis. */
export function plug(s) { const V0 = 0.2, n = 56, m = 9, ctr = [0, 0, s * side(0.2)[1] * R * 0.74], rim = range(n + 1, (i) => { const t = -TAU * (1 - i / n), p = onShell(t, V0, s, -0.001), q = onShell(t, V0 + 0.03, s, 0.012); return [p, q]; }); return K.grid(rim.map(([p, q]) => range(m + 1, (j) => { if (j === 0) return q; const u = (j - 1) / (m - 1), e = Math.sin(u * Math.PI / 2); return [p[0] * (1 - u), p[1] * (1 - u), lerp(p[2], ctr[2], e * e * (3 - 2 * e)) + s * 0.05 * Math.sin(Math.PI * u) * R * 0.1]; })), { flip: s < 0 }); }
/** All stretches of the wall: angle limits, youngest last. Each older stretch belongs to the chamber it closes. */
export const PIECES = (() => { const S = [...SEPTA].reverse(), out = [[BORN, S[0]]]; for (let i = 0; i < S.length - 1; i++) out.push([S[i], S[i + 1]]); const n = 7; for (let i = 0; i < n; i++) out.push([lerp(S.at(-1), 0, i / n), lerp(S.at(-1), 0, (i + 1) / n)]); return out; })();
void TAU; void clamp; void min; void abs; void round; void hypot; void sideNormal;
