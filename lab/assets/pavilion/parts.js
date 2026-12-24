// Shapes used all over the box: plates, gears of three kinds, worm, spring, cam, paper facets. Closed solids, so that they can be cut.
import * as K from '../../kit/index.js';
const { xf, TAU, range, THREE } = K;

/** Level plate from an outline [[x, z], …] between two heights. */
export const slab = (outline, y0, y1, { holes = [], ...o } = {}) => xf(K.extrude(outline.map(([x, z]) => [x, -z]), y1 - y0, { ...o, holes: holes.map((h) => h.map(([x, z]) => [x, -z])) }), { r: [-90, 0, 0], p: [0, (y0 + y1) / 2, 0] });
/** Upright plate facing sideways, from an outline [[z, y], …] between two x values. */
export const plateX = (outline, x0, x1, o = {}) => xf(K.extrude(outline, x1 - x0, o), { r: [0, -90, 0], p: [(x0 + x1) / 2, 0, 0] });
/** Upright plate facing the front, from an outline [[x, y], …]. */
export const plateZ = (outline, z0, z1, o = {}) => xf(K.extrude(outline, z1 - z0, o), { p: [0, 0, (z0 + z1) / 2] });
export const rr = (a0, a1, b0, b1, r, seg = 4) => K.roundPoly([[a0, b0], [a1, b0], [a1, b1], [a0, b1]], r, seg);
/** Turned about the x axis: profile [[radius, x], …]. */
export const latheX = (profile, o) => xf(K.lathe(profile, o), { r: [0, 0, -90] });
export const rodX = (r, x0, x1, seg = 16) => latheX([[0, x0], [r - 0.15, x0], [r, x0 + 0.2], [r, x1 - 0.2], [r - 0.15, x1], [0, x1]], { seg });

/** Involute gear outline (20 degrees), counter-clockwise, one tooth at angle `tooth`. */
export function gearOutline(N, m, tooth = 0, { play = 0.05, seg = 4 } = {}) {
  const rp = N * m / 2, rb = rp * Math.cos(20 * K.RAD), ra = rp + m * 0.95, rf = rp - 1.2 * m, inv = (r) => { const q = Math.sqrt(Math.max(0, (r / rb) ** 2 - 1)); return q - Math.atan(q); }, half = (r) => Math.max(0.12 / N, Math.PI / (2 * N) - play / rp + inv(rp) - inv(Math.max(r, rb))), rs = [rf, ...range(seg, (i) => K.lerp(Math.max(rb, rf + 0.1 * m), ra, i / (seg - 1)))], out = [];
  for (let k = 0; k < N; k++) { const c = tooth + TAU * k / N; for (const r of rs) out.push([r * Math.cos(c - half(r)), r * Math.sin(c - half(r))]); for (const r of rs.slice().reverse()) out.push([r * Math.cos(c + half(r)), r * Math.sin(c + half(r))]); }
  return out;
}
/** Spoke openings between a hub and a rim, for wheels. */
export const spokes = (count, r0, r1, w, n = 7) => range(count, (k) => { const a0 = TAU * k / count, arc = (r, s) => range(n, (i) => { const d = w / 2 / r, a = K.lerp(a0 + d, a0 + TAU / count - d, s > 0 ? i / (n - 1) : 1 - i / (n - 1)); return [r * Math.cos(a), r * Math.sin(a)]; }); return K.roundPoly([...arc(r1, 1), ...arc(r0, -1)], 0.25, 2).reverse(); });
/** Spur wheel on the x axis. holes: list of outlines. */
export const wheelX = (N, m, x0, x1, tooth, { bore = 0, holes = [], bevel = 0.08, ...o } = {}) => plateX(gearOutline(N, m, tooth, o), x0, x1, { holes: [...holes, ...(bore ? [K.circlePts(bore, 18).reverse()] : [])], bevel, bevelSeg: 1 });
/** Wheel with slanted teeth for the worm: the outline twists along x. */
export function helicalX(N, m, x0, x1, tooth, slope) {
  const rings = range(5, (i) => { const x = K.lerp(x0, x1, i / 4), d = slope * (x - (x0 + x1) / 2) / (N * m / 2); return gearOutline(N, m, tooth - d, { seg: 3 }).map(([z, y]) => [x, y, z]); });
  return K.soften(K.loft(rings, { linear: true }), 28);
}
/** Bevel wheel: the outline shrinks towards the apex at the origin. axis 'x' or 'y'; the big end lies at -h on the axis. */
export function bevelGear(N, m, h, tooth, axis, small = 0.74) { const o = gearOutline(N, m, tooth, { seg: 3 }); return K.soften(K.loft([1, small].map((s) => o.map(([a, b]) => (axis === 'x' ? [-h * s, b * s, a * s] : [a * s, -h * s, b * s]))), { linear: true }), 28); }
/** Worm on the y axis: right-handed, `starts` threads, from y0 to y1; a thread faces +z at height `at`. */
export function wormY({ r, m, starts, lead, y0, y1, at = 0, seg = 28 }) {
  const rows = Math.round((y1 - y0) / 0.16), g = K.surface((u, v) => { const y = K.lerp(y0, y1, u), a = v * TAU, w = Math.abs((((y - at) / lead - a / TAU) * starts % 1 + 1.5) % 1 - 0.5) * 2, end = K.clamp(Math.min(y - y0, y1 - y) / 0.7), R = r - 1.15 * m + (2.1 * m) * K.smooth(0.78, 0.3, w) * end; return [R * Math.sin(a), y, R * Math.cos(a)]; }, rows, seg, { closeV: true });
  return K.orient(K.merge(g, K.fan(range(seg, (j) => { const a = TAU * j / seg, R = r - 1.15 * m; return [R * Math.sin(a), y0, R * Math.cos(a)]; }), true), K.fan(range(seg, (j) => { const a = TAU * j / seg, R = r - 1.15 * m; return [R * Math.sin(a), y1, R * Math.cos(a)]; }))));
}
/** Mainspring: a flat steel band wound from r0 to r1, along the x axis. */
export function coil(r0, r1, turns, t, x0, x1, seg = 26) { const N = Math.round(turns * seg), at = (d) => range(N + 1, (i) => { const u = i / N, r = K.lerp(r0, r1, u) + d, a = u * turns * TAU; return [r * Math.cos(a), r * Math.sin(a)]; }); return plateX([...at(0), ...at(t).reverse()], x0, x1, { crease: 50 }); }
/** Ring whose section changes with the angle: section(a) -> closed list of [r, y]. a runs from +x towards +z. */
export const waveRing = (section, seg) => K.orient(K.soften(K.grid(range(seg, (i) => { const a = TAU * i / seg; return section(a).map(([r, y]) => [r * Math.cos(a), y, r * Math.sin(a)]); }), { closeU: true, closeV: true }), 38));
/** Sharp ratchet; the radius grows with the angle and drops at `drop`. The wheel turns clockwise. */
export const ratchetRadius = (N, r0, r1, a, drop) => { const u = ((a - drop) * N / TAU % 1 + 1) % 1; return K.lerp(r0, r1, u); };
export const ratchetOutline = (N, r0, r1, drop) => range(N * 5, (i) => { const k = Math.floor(i / 5), u = (i % 5) / 4, a = drop + TAU * (k + 0.004 + u * 0.992) / N, r = K.lerp(r0, r1, u); return [r * Math.cos(a), r * Math.sin(a)]; });
/** Flat facets with hard edges: polygons as lists of points. */
export function facets(polys) { const pos = []; for (const p of polys) for (let i = 1; i < p.length - 1; i++) pos.push(...p[0], ...p[i], ...p[i + 1]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(range(pos.length / 3)); g.computeVertexNormals(); return g; }
/** Cheese-head screw standing on y = 0 and its slot. */
export const screw = (r, n) => K.lathe([[0, -0.3], [r, -0.3], [r, r * 0.55], [r * 0.86, r * 0.72], [0, r * 0.8]], { seg: n(16, 8) });
export const slot = (r) => xf(K.box(r * 1.75, r * 0.3, r * 0.3), { p: [0, r * 0.68, 0] });
