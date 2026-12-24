// Shapes used all over the machine: level plates, upright plates, thin walls, soft boxes, gears, coin, capsule shells. All closed solids.
import * as K from '../../kit/index.js';
const { xf, TAU, range } = K;

/** Level plate from an outline [[x, z], …] between two heights. */
export const slab = (outline, y0, y1, { holes = [], ...o } = {}) => xf(K.extrude(outline.map(([x, z]) => [x, -z]), y1 - y0, { ...o, holes: holes.map((h) => h.map(([x, z]) => [x, -z])) }), { r: [-90, 0, 0], p: [0, (y0 + y1) / 2, 0] });
/** Upright plate facing the front, from an outline [[x, y], …] between two depths. */
export const plateZ = (outline, z0, z1, o = {}) => xf(K.extrude(outline, z1 - z0, o), { p: [0, 0, (z0 + z1) / 2] });
/** Upright plate facing sideways, from an outline [[z, y], …] between two x values. */
export const plateX = (outline, x0, x1, o = {}) => xf(K.extrude(outline, x1 - x0, o), { r: [0, -90, 0], p: [(x0 + x1) / 2, 0, 0] });
/** Rounded rectangle between two corners. */
export const rr = (a0, a1, b0, b1, r, seg = 5) => K.roundPoly([[a0, b0], [a1, b0], [a1, b1], [a0, b1]], r, seg);

/** Level wall that follows a rounded rectangle but leaves one side open. open: 'front' | 'back'; at: x of the front gap, or z where the arms end. */
export function wallPath({ x, z0, z1, r, t, open, at, seg = 8 }) {
  const arc = (cx, cz, R, a) => range(seg + 1, (i) => { const q = (a - 90 * i / seg) * K.RAD; return [cx + R * Math.cos(q), cz + R * Math.sin(q)]; });
  const side = (d) => { const R = Math.max(0.5, r - d), c = [arc(x - r, z1 - r, R, 90), arc(x - r, z0 + r, R, 0), arc(-x + r, z0 + r, R, -90), arc(-x + r, z1 - r, R, 180)]; return open === 'front' ? [[at, z1 - d], ...c[0], ...c[1], ...c[2], ...c[3], [-at, z1 - d]].filter(([a, b], i, l) => i === 0 || i === l.length - 1 || Math.abs(a) >= at || b < z1 - r) : [[x - d, at], ...c[0].slice().reverse(), ...c[3].slice().reverse(), [-x + d, at]]; };
  return [...side(0), ...side(t).reverse()];
}
/** Wall behind the window: the two back corners and the back, arms ending at z = at. */
export const backPath = ({ x, z0, r, t, at, seg = 8 }) => { const arc = (cx, cz, R, a) => range(seg + 1, (i) => { const q = (a - 90 * i / seg) * K.RAD; return [cx + R * Math.cos(q), cz + R * Math.sin(q)]; }), side = (d) => [[x - d, at], ...arc(x - r, z0 + r, r - d, 0), ...arc(-x + r, z0 + r, r - d, -90), [-x + d, at]]; return [...side(0), ...side(t).reverse()]; };

/** Like a lathe round a soft rectangle: profile [[inset, y], …]; the inset may run right to the middle, so it makes lids and domes. */
export function softBox(hx, hz, r, cz, profile, { crease = 32, seg = 6 } = {}) {
  const ring = ([d, y]) => { const a = Math.max(0.02, hx - d), k = hz / hx, b = d < 14 ? hz - d : Math.max(0.02, (hz - 14) * a / (hx - 14)); return K.roundPoly([[-a, -b], [a, -b], [a, b], [-a, b]], Math.min(Math.max(1.5, r - d * 0.45), a * 0.98, b * 0.98), seg).map(([x, z]) => [x, y, z + cz]).map((p) => (k ? p : p)); };
  const runs = [[profile[0]]]; for (let i = 1; i < profile.length; i++) { runs[runs.length - 1].push(profile[i]); if (i < profile.length - 1) { const [a, b, c] = [profile[i - 1], profile[i], profile[i + 1]], u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - b[1], c[0] - b[0]); if (Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) > crease * K.RAD) runs.push([b]); } }
  return K.merge(...runs.filter((q) => q.length > 1).map((q) => K.grid(q.map(ring), { closeV: true })));
}

/** Involute gear outline: teeth, module, pressure angle 20 degrees. One tooth points along +y. */
export function gearOutline(T, m, { play = 0.12, seg = 6 } = {}) {
  const rp = T * m / 2, rb = rp * Math.cos(20 * K.RAD), ra = rp + m, rf = rp - 1.25 * m, inv = (r) => { const q = Math.sqrt(Math.max(0, (r / rb) ** 2 - 1)); return q - Math.atan(q); }, half = (r) => Math.PI / (2 * T) - play / rp + inv(rp) - inv(Math.max(r, rb)), out = [], rs = [rf, ...range(seg, (i) => K.lerp(Math.max(rb, rf + 0.1), ra, i / (seg - 1)))];
  for (let k = 0; k < T; k++) { const c = Math.PI / 2 - TAU * k / T; for (const r of rs) out.push([r * Math.cos(c + half(r)), r * Math.sin(c + half(r))]); for (const r of rs.slice().reverse()) out.push([r * Math.cos(c - half(r)), r * Math.sin(c - half(r))]); }
  return out.reverse(); // counter-clockwise
}
/** Teeth of the face gear, hanging under the wheel's rim: rack profile, scaled with the radius. y: pitch plane. */
export function faceTeeth(T, m, r0, r1, y, root) {
  const rp = T * m / 2, w = (d) => Math.PI * m / 4 - 0.14 + d * Math.tan(20 * K.RAD), g = [];
  for (let k = 0; k < T; k++) { const a = (k + 0.5) * TAU / T, at = (r, h, yy) => { const x = h * r / rp, c = Math.cos(a), s = Math.sin(a); return [r * s + x * c, yy, r * c - x * s]; }; const sec = (r) => [at(r, -w(root - y), root), at(r, -w(-m), y - m), at(r, w(-m), y - m), at(r, w(root - y), root)]; g.push(K.soften(K.loft([sec(r0), sec(r1)], { linear: true }), 20)); }
  return K.merge(...g);
}
/** Ratchet for a wheel that turns clockwise: the radius grows with the angle and drops at every tooth. drop: angle of one step, degrees. */
export const ratchetOutline = (T, r0, r1, drop) => range(T * 5, (i) => { const k = Math.floor(i / 5), u = (i % 5) / 4, a = drop * K.RAD + TAU * (k + 0.004 + u * 0.992) / T, r = K.lerp(r0, r1, u); return [r * Math.cos(a), r * Math.sin(a)]; });

/** 26 mm token, faces along z: raised rim, beads, a star. */
export function coin(R, t, n) {
  const disc = xf(K.lathe([[0, -t / 2 + 0.25], [R - 1.7, -t / 2 + 0.25], [R - 1.4, -t / 2], [R - 0.3, -t / 2], [R, -t / 2 + 0.3], [R, t / 2 - 0.3], [R - 0.3, t / 2], [R - 1.4, t / 2], [R - 1.7, t / 2 - 0.25], [0, t / 2 - 0.25]], { seg: n(30, 20) }), { r: [90, 0, 0] });
  const star = K.extrude(range(10, (i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 3 : 6.6; return [r * Math.cos(a), r * Math.sin(a)]; }), t - 0.06, { bevel: 0.2, bevelSeg: 1 }), beads = range(n(20, 0), (i) => xf(K.ball(0.5, 4), { p: [9.4 * Math.cos(TAU * i / 20), 9.4 * Math.sin(TAU * i / 20), 0], s: [1, 1, t * 0.97] }));
  return K.merge(disc, star, ...beads);
}
/** Pan-head screw standing on y = 0, and its slot as a second piece. */
export const screw = (n) => K.lathe([[0, -0.4], [3.4, -0.4], [3.5, 0.6], [3.1, 1.5], [2, 2.1], [0, 2.3]], { seg: n(16, 8) });
export const slot = () => xf(K.box(5.4, 0.7, 0.8), { p: [0, 2.02, 0] });

/** The coloured half (y < 0) with the inner lip, and the clear half. Both are solids with real thickness; three vent holes in each pole. */
export function shells(C, seg) {
  const R = C.r, r = R - C.wall, arcs = (rad, a, b, k) => range(k, (i) => { const q = K.lerp(a, b, i / (k - 1)); return [rad * Math.cos(q), rad * Math.sin(q)]; }), fine = seg > 30, k = fine ? 9 : 4;
  const pole = (flat, y0, y1) => { const g = slab(K.circlePts(flat, seg), y0, y1, { holes: range(3, (i) => K.circlePts(1.25, fine ? 10 : 6, 5 * Math.cos(TAU * i / 3), 5 * Math.sin(TAU * i / 3))) }); return g; };
  const aO = Math.acos(C.flat / R), yo = -R * Math.sin(aO), aI = Math.acos(C.flat / r), yi = -r * Math.sin(aI);
  const low = K.lathe([[C.flat, yi], ...arcs(r, -aI, -0.14, k).slice(1), [C.lip, -2.6], [C.lip, 3], [r - 0.15, 3], [r - 0.15, 0], [R + 0.5, 0], [R + 0.5, -1.3], ...arcs(R, -0.07, -aO, k), ], { seg, crease: 26 });
  const f2 = 7, bO = Math.acos(f2 / R), bI = Math.acos(f2 / r), up = K.lathe([[f2, R * Math.sin(bO)], ...arcs(R, bO, 0.07, k).slice(1), [R + 0.5, 1.4], [R + 0.5, 0.1], [r, 0.1], ...arcs(r, 0.03, bI, k)], { seg, crease: 26 });
  for (const g of [low, up]) { const i = g.index.array, n = g.attributes.normal.array; for (let q = 0; q < i.length; q += 3) [i[q + 1], i[q + 2]] = [i[q + 2], i[q + 1]]; for (let q = 0; q < n.length; q++) n[q] = -n[q]; } // the profiles run the other way round
  if (!fine) return { low: K.merge(low, ...[[yo, -90], [yi, 90]].map(([y, r]) => K.xf(K.flat(K.circlePts(C.flat, 12)), { r: [-r, 0, 0], p: [0, y, 0] }))), up: K.merge(up, ...[[R * Math.sin(bO), -90], [r * Math.sin(bI), 90]].map(([y, a]) => K.xf(K.flat(K.circlePts(f2, 12)), { r: [a, 0, 0], p: [0, y, 0] }))), top: -yo }; // in the bin nobody sees the vent holes
  return { low: K.merge(low, pole(C.flat + 0.02, yo, yi)), up: K.merge(up, pole(f2 + 0.02, r * Math.sin(bI), R * Math.sin(bO))), top: -yo };
}
