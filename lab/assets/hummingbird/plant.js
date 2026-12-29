// The trumpet creeper (Campsis radicans) on its branch: paths and outlines, used by the drawing and by the model.
import * as K from '../../kit/index.js';
import { D } from './size.js';
const { lerp, smooth, clamp, TAU, RAD } = K, { sin, cos, PI, hypot, max, min, abs, sqrt } = Math;
export const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); };
const path = (pts) => { const f = K.spline(pts.map((p) => p.slice(0, 3))), r = K.spline(pts.map((p) => [p[3] ?? 1])); return { at: f, r: (u) => r(u)[0], dir: (u) => unit(sub(f(min(1, u + 0.004)), f(max(0, u - 0.004)))) }; };
export const branch = path(D.branch), twig = path(D.twig);
/** The climbing shoot winds around the branch and leaves it at the top. */
const E = D.branch.at(-1);
export const TOP = add(D.flower.base, [-22, 14, 0]);
export const vine = (() => {
  const pts = K.range(24, (i) => { const u = 0.02 + i / 23 * 0.9, c = branch.at(u), t = branch.dir(u), a = unit(cross(t, [0, 0, 1])), b = cross(t, a), w = u * TAU * 1.7 + 0.9, r = branch.r(u) + 1.15; return add(add(c, a, cos(w) * r), b, sin(w) * r); });
  return path([...pts, [E[0] - 5, E[1] + 3, 2], [TOP[0] - 0.5, TOP[1] - 7, 2], TOP].map((p, i, l) => [...p, lerp(1.55, 0.95, i / (l.length - 1))]));
})();

// ---- flowers. Own frame: y along the tube from the base to the mouth, z towards the upper lip, x sideways
const F = D.flower, tube = K.table(F.tube);
export const wall = (y) => tube(clamp(y, 0, F.corolla));
/** The corolla: u from the base (0) to the edge of the lobes (1), a around it, 0 = upper side. off: outwards. */
export function corolla(u, a, off = 0) {
  const T = 0.7; if (u <= T) { const y = F.corolla * u / T, r = wall(y) * (1 + 0.035 * smooth(0.2, 1, u / T) * cos(5 * a)) + off; return [r * sin(a), y, r * cos(a)]; }
  const q = (u - T) / (1 - T), w = (((a / TAU * 5 + 0.5) % 1) + 1) % 1 - 0.5, lobe = sqrt(max(0, 1 - (w * 2) ** 2 * 0.94)), up = cos(a), reach = (F.lobe - F.mouth) * (0.14 + 0.86 * lobe) * (1 + 0.16 * up), bend = lerp(1.35, 1.9, 0.5 - 0.5 * up) * q;   // five lobes rolled back, the lower ones more
  const r0 = wall(F.corolla) * (1 + 0.035 * cos(5 * a)), R = reach / 1.25, out = R * (1 - cos(bend)) + R * 0.55 * sin(bend), on = R * sin(bend) * 0.75, wave = 0.5 * sin(a * 10 + 1) * q * q, r = r0 + out + off * cos(bend); return [r * sin(a), F.corolla + on + off * sin(bend) * 0.8 + wave, r * cos(a)];
}
export const calyx = (u, a, off = 0) => { const y = F.calyx * u, tooth = u > 0.72 ? (u - 0.72) / 0.28 : 0, w = abs((((a / TAU * 5) % 1) + 1) % 1 - 0.5) * 2, r = K.lerp(1.4, 4.5, smooth(-0.05, 0.42, u)) * (1 - 0.05 * u) + off + 0.18 * cos(10 * a); return [r * sin(a), y - 5 + (tooth ? -F.calyx * 0.28 * tooth * w ** 1.2 : 0), r * cos(a)]; };
/** Frame of a flower: base point, direction it opens to, direction of its upper side. */
export const frame = (at, dir, up = [0, 1, 0], s = 1) => { const y = unit(dir), x = unit(cross(y, up)), z = cross(x, y); return { at, x, y, z, s, put: ([a, b, c]) => add(add(add(at, x, a * s), y, b * s), z, c * s) }; };
const ax = [cos(F.tilt * RAD), -sin(F.tilt * RAD), 0];
const off = (x, y, z) => add(TOP, [x, y, z]);
export const FLOWERS = [
  { ...frame(F.base, ax), kind: 'main' },
  { ...frame(off(-10, 2, -9), [-0.62, 0.42, -0.62], [0, 1, 0], 0.94), kind: 'open' },
  { ...frame(off(3, 11, 9), [0.02, 0.62, 0.72], [0, 1, -0.3], 0.86), kind: 'open' },
  { ...frame(off(11, 9, -9), [0.62, 0.72, -0.3], [0, 1, 0], 0.62), kind: 'bud' },
  { ...frame(off(-8, 8, 6), [-0.62, 0.7, 0.35], [0, 1, 0], 0.5), kind: 'bud' },
  { ...frame(off(-2, 13, -5), [-0.12, 0.98, -0.15], [0, 0, 1], 0.4), kind: 'bud' },
];
/** Stalks from the top of the shoot to every flower. */
export const stalks = FLOWERS.map((f) => { const end = add(f.at, f.y, -5 * f.s), mid = add(add(TOP, sub(end, TOP), 0.55), f.y, -2.5); return path([[...TOP, 1.0], [...mid, 0.8], [...end, 0.95 * (0.6 + 0.4 * f.s)]]); });

// ---- leaves: a stalk with pairs of toothed leaflets and one at the end
/** Leaflet outline: half width at u (0 base … 1 tip) as part of the length, with teeth. */
export const leafWide = (u, teeth = true) => { const w = 0.25 * sin(PI * min(1, max(0, u) ** 0.72)) ** 0.82 * (1 - 0.35 * u) + 0.012 * (1 - max(0, u)), s = (u * 9) % 1; return w * (teeth && u > 0.16 && u < 0.95 ? 1 - 0.17 * (s < 0.72 ? s / 0.72 : (1 - s) / 0.28) + 0.07 : 1); };
const leaf = (u, dir, len, pairs, size, droop, lean = 0) => ({ u, dir: unit(dir), len, pairs, size, droop, lean });
const SHOOTS = [
  leaf(0.93, [-0.8, 0.3, -0.35], 62, 3, 31, 26, 0.35), leaf(0.935, [0.55, 0.62, -0.9], 60, 3, 28, 16, -0.2),
  leaf(0.7, [-0.8, 0.12, 0.62], 60, 3, 29, 28, 0.25), leaf(0.52, [-0.72, 0.18, -0.62], 56, 3, 26, 22, 0.2), leaf(0.3, [-0.3, 0.15, 0.95], 36, 2, 20, 16, 0.2),
];
export const LEAVES = SHOOTS.map((s) => {
  const root = vine.at(s.u), side = unit(cross(s.dir, [0, 1, 0])), at = (t) => add(add(root, s.dir, s.len * t), [0, -1, 0], s.droop * t * t - s.len * 0.1 * sin(PI * t)), mid = path(K.range(8, (i) => [...at(i / 7), lerp(0.75, 0.32, i / 7)])), lets = [];
  for (let i = 0; i <= s.pairs; i++) {
    const t = lerp(0.36, 1, i / s.pairs), p = mid.at(t), d = mid.dir(t), nn = unit(add(unit(cross(side, d)), side, s.lean)), last = i === s.pairs;
    for (const k of last ? [0] : [1, -1]) { const go = last ? d : unit(add(add(d, side, k * 1.35), [0, -1, 0], 0.22)), size = s.size * (last ? 1.12 : lerp(0.86, 1, i / s.pairs)), up = nn[1] < 0 ? nn.map((v) => -v) : nn, x = unit(cross(go, up)), n = cross(x, go); lets.push({ at: p, y: go, x, n, size, k }); }
  }
  return { ...s, mid, lets };
});
/** Point of a leaflet: u along it, v from -1 to 1 across, d above it. */
export const leafAt = (l, u, v, d = 0, teeth = true) => { const w = leafWide(u, teeth) * l.size, x = v * w, fold = 0.3 * abs(x) + 0.05 * l.size * sin(u * PI * 7 - abs(v) * 2.6) * abs(v) * 0.35, curl = -0.2 * l.size * u * u; return add(add(add(l.at, l.y, l.size * (u + 0.04)), l.x, x), l.n, fold + curl + d); };
/** A closed bud: u along it, a around it. */
export function bud(u, a) { const r = (wall(F.corolla * u * 0.86) * (1 - 0.35 * u) + 1.4 * sin(PI * u) ** 3 * u) * sqrt(max(0, 1 - max(0, (u - 0.72) / 0.28) ** 2.2)) * (1 + 0.05 * abs(sin(2.5 * a)) * smooth(0.4, 0.8, u)); return [r * sin(a), F.corolla * 0.92 * u, r * cos(a)]; }
// ---- the base: outline of the turned wood [radius, y], and the moss on it
const R = D.base.r, H = D.base.h; export const BASE = [[R - 2.6, 0], [R - 1.6, 0.6], [R - 1.2, 2.4], [R - 3, 3.4], [R - 3, 4.4], [R - 0.6, 5.2], [R, 6.6], [R, 8.8], [R - 0.7, 10.6], [R - 2.4, H - 0.3], [R - 4.4, H], [R - 5, H - 0.8]];
export const dune = K.noise(52);
export const ground = (x, z) => { const [bx, bz] = D.base.at, r = hypot(x - bx, z - bz) / (R - 5); return H - 0.8 + max(0, 1 - r ** 2.6) * (3.4 + 1.6 * dune(x * 0.05, z * 0.05) + 3.4 * Math.exp(-(((x + 33) ** 2 + z * z) / 260))) + 0.12; };
/** A flower that has dropped lies on the moss. */
export const FALLEN = { ...frame([-36, ground(-14, 33) + 2.6, 27], [0.93, 0.08, 0.3], [0, 1, 0.1], 0.78), kind: 'fallen' };
export { path };
