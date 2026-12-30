// Meshes of the engine, in millimetres. Moving pieces are drawn round their own joint; the rest where it stands.
import * as K from '../../kit/index.js';
import { D, HOT, COLD, FLOOR, LIP, range, lerp, clamp, TAU, RAD } from './size.js';
const { merge, xf, lathe, sweep, ball, box, cyl, torus, extrude, rrect, roundPoly, THREE } = K, { sin, cos, sqrt, PI, hypot, atan2, asin, acos, max, min } = Math;
export const [XC, H] = D.crank, Z1 = 4.5, Z2 = 12, BH = D.base.h;                     // the displacer runs in the plane z = Z1, the power piston in Z2
const ri = D.disp.bore / 2, ro = ri + 2, rd = ri - D.disp.gap, rp = D.piston.bore / 2;
const X = (g, p = [0, 0, 0]) => xf(g, { r: [0, 0, -90], p }), Z = (g, p = [0, 0, 0]) => xf(g, { r: [90, 0, 0], p });   // lathe axis along +x, along +z
const tubeWall = (a, b, h, o = {}) => lathe([[a, 0], [b, 0], [b, h], [a, h], [a, 0]], { seg: 56, ...o });
const screw = (r = 2.2) => merge(lathe([[r, 0], [r, r * 0.55], [r * 0.7, r * 0.8], [0, r * 0.86]], { seg: 18 }), xf(box(r * 1.5, 0.3, 0.5), { p: [0, r * 0.86, 0] }));

// ---- base and frame
export function base() {
  const [x0, x1] = D.base.x, [z0, z1] = D.base.z, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; return { board: xf(K.mould(rrect(x1 - x0, z1 - z0, 10, 7), [[0, 0], [0, 6], [-1.2, 7], [-1.2, 8.4], [-2.6, 10], [-3.6, 14], [-6, 17.4], [-9, BH]]), { p: [cx, 0, cz] }), feet: merge(...[-1, 1].flatMap((a) => [-1, 1].map((b) => xf(cyl(8, 3, { seg: 22 }), { p: [cx + a * ((x1 - x0) / 2 - 22), -2.8, cz + b * ((z1 - z0) / 2 - 20)] })))) };
}
/** A-shaped post for a bearing of the shaft. */
export function frame() {
  const one = (z, t) => { const w = 34, out = roundPoly([[-w, BH + 6], [-w, BH], [w, BH], [w, BH + 6], [11, H - 4], [11, H + 6], [6, H + 12], [-6, H + 12], [-11, H + 6], [-11, H - 4]], 2.4, 4), hole = roundPoly([[-w + 13, BH + 9], [w - 13, BH + 9], [7.2, H - 34], [5.4, H - 20], [-5.4, H - 20], [-7.2, H - 34]], 3, 4).reverse(); return merge(xf(extrude(out, t, { holes: [hole, K.circlePts(7, 30, 0, H).reverse()], bevel: 0.7, bevelSeg: 2 }), { p: [XC, 0, z] }), xf(box(2 * w + 12, 5, 18, 1.4, 3), { p: [XC, BH + 2.4, z] })); };
  const zs = [-15, -61], bush = (z, t) => Z(tubeWall(4.05, 7.6, t + 2.4, { crease: 20 }), [XC, H, z - (t + 2.4) / 2]), oil = (z) => xf(lathe([[2, 0], [2, 3], [3, 3.6], [3, 7], [2.2, 8.4], [0, 8.6]], { seg: 20 }), { p: [XC, H + 11.6, z] });
  return { posts: merge(...zs.map((z) => one(z, 7))), brass: merge(...zs.map((z) => bush(z, 7)), ...zs.map(oil)), screws: merge(...zs.flatMap((z) => [-1, 1].map((k) => xf(screw(), { p: [XC + k * 36.4, BH + 4.9, z] })))) };
}
// ---- turning: wheel, shaft, crank, pulley. Drawn round the shaft, crank pin at +x
export function wheel() {
  const { R, z, w } = D.wheel, rim = Z(lathe([[R - 10, -w / 2 + 1], [R - 9, -w / 2], [R - 1.2, -w / 2], [R, -w / 2 + 1.2], [R, w / 2 - 1.2], [R - 1.2, w / 2], [R - 9, w / 2], [R - 10, w / 2 - 1], [R - 10, -w / 2 + 1]], { seg: 110 }), [0, 0, z]);
  const spoke = range(6, (i) => { const a = i * TAU / 6; return sweep(range(15, (k) => { const t = k / 14, rr = lerp(8, R - 9.6, t), q = a + 0.34 * sin(PI * t) * (1 - 0.2 * t); return [rr * cos(q), rr * sin(q), z]; }), { raw: true, ring: 14, r: (t) => 3.1 - 1.1 * t, shape: (t, r) => K.superellipse(r * 1.15, r * 0.8, 2.4, 16) }); });
  const hub = Z(lathe([[4.02, -10], [8, -10], [9, -9], [9.6, -5], [9.6, 5], [9, 9], [8, 10], [4.02, 10], [4.02, -10]], { seg: 40 }), [0, 0, z]), groove = merge(...[-1, 1].map((k) => Z(torus(R - 5, 0.5, { seg: 96, ring: 6 }).applyMatrix4(new THREE.Matrix4().makeRotationX(PI / 2)), [0, 0, z + k * (w / 2 - 0.1)])));
  void groove; const mark = xf(cyl(2.2, 0.9, { seg: 20 }), { r: [90, 0, 0], p: [(R - 5) * cos(0.6), (R - 5) * sin(0.6), z + w / 2 - 0.3] });
  return { rim, spokes: merge(...spoke, hub), mark, shaft: Z(cyl(4, 74, { seg: 28, bevel: 0.6 }), [0, 0, -78]) };
}
export function crank() {
  const out = [...range(33, (i) => { const a = (66 + 228 * i / 32) * RAD; return [21 * cos(a), 21 * sin(a)]; }), ...range(17, (i) => { const a = (-62 + 124 * i / 16) * RAD; return [D.r + 6.8 * cos(a), 6.8 * sin(a)]; })], web = xf(extrude(out, 5.4, { bevel: 0.7, bevelSeg: 2 }), { p: [0, 0, -5] });
  return { web, pin: Z(cyl(2.6, 21, { seg: 24 }), [D.r, 0, -4]), nut: merge(Z(lathe([[0, 0], [4.4, 0], [4.4, 1.6], [3.6, 2.4], [0, 2.6]], { seg: 26 }), [D.r, 0, 16.6]), Z(lathe([[0, 0], [5.6, 0], [5.2, 1.2], [0, 1.4]], { seg: 30 }), [0, 0, -2.2])) };
}
export const PULLEY = { r: 15, z: -72 }, DYN = { x: 128, y: BH + 24, r: 7 };
const grooved = (r, w) => lathe([[4.02, -w / 2], [r + 1.6, -w / 2], [r + 1.8, -w / 2 + 0.7], [r, 0], [r + 1.8, w / 2 - 0.7], [r + 1.6, w / 2], [4.02, w / 2], [4.02, -w / 2]], { seg: 56, crease: 24 });
export const pulley = () => merge(Z(grooved(PULLEY.r, 6), [0, 0, PULLEY.z]), ...range(3, (i) => xf(cyl(2.4, 6.3, { seg: 18 }), { r: [90, 0, 0], p: [9.4 * cos(i * TAU / 3), 9.4 * sin(i * TAU / 3), PULLEY.z - 3.15] })));
/** Connecting rod from (0,0) to (0,-L): big end on the crank pin, small end on its joint. */
export function rod(L, z, w = 5) { const eye = (y, r, h) => Z(tubeWall(h, r, w), [0, y, z - w / 2]), bar = sweep(range(9, (i) => [0, lerp(-5.4, -L + 4.2, i / 8), z]), { raw: true, ring: 14, r: 1, shape: (t) => K.superellipse(lerp(2.2, 1.7, t), lerp(3, 2.4, t), 3, 16) }); return { steel: merge(bar, eye(0, 6, 2.75), eye(-L, 4.8, 2.05)), bush: merge(Z(tubeWall(2.65, 3.8, w + 0.5), [0, 0, z - w / 2 - 0.25]), Z(tubeWall(2, 3, w + 0.4), [0, -L, z - w / 2 - 0.2])) }; }

// ---- the displacer: drawn round the joint on its stem
export function displacer() {
  const f = -D.disp.stem, L = D.disp.len, body = X(lathe([...range(11, (i) => { const q = i / 10 * PI / 2; return [(rd - 0.3) * sin(q), 7 - 7 * cos(q)]; }), [rd, 7.6], [rd, L - 1.4], [rd - 1.4, L], [2.6, L], [0, L]], { seg: 60 }), [f - L, 0, Z1]), rings = merge(...[0.12, 0.88].map((t) => X(lathe([[rd - 0.1, -1.6], [rd + 0.12, -1.6], [rd + 0.12, 1.6], [rd - 0.1, 1.6]], { seg: 60 }), [f - L * t, 0, Z1])));
  const stem = X(cyl(2, -f - 6, { seg: 20 }), [f - 0.4, 0, Z1]), fork = merge(xf(box(5, 8, 12, 1, 3), { p: [-7.4, 0, Z1] }), ...[-1, 1].map((k) => xf(extrude(roundPoly([[-6, -4], [3, -4], [4.6, 0], [3, 4], [-6, 4]], 1.4, 3), 2.4, { bevel: 0.3, bevelSeg: 1 }), { p: [0, 0, Z1 + k * 4.4] }))), pinG = Z(cyl(1.95, 12.6, { seg: 20 }), [0, 0, Z1 - 6.3]);
  return { body, rings, stem: merge(stem, pinG), brass: fork };
}
export function cylinder() {
  // the glass is a test tube: round at the hot end
  const n = 16, wall = [...range(n + 1, (i) => { const q = i / n * PI / 2; return [ro * sin(q), HOT + 7 - 9 * cos(q)]; }), [ro, COLD + 5], [ri, COLD + 5], ...range(n + 1, (i) => { const q = PI / 2 * (1 - i / n); return [ri * sin(q), HOT + 7 - 7 * cos(q)]; })]; const glass = X(lathe(wall, { seg: 64 }), [0, H, Z1]);
  const cap = X(lathe([[ro + 0.15, -3], [ro + 1.1, -3], [ro + 1.1, 5], [ro + 0.15, 5]], { seg: 60 }), [HOT + 40, H, Z1]);
  // cold plate with its gland
  const plate = X(lathe([[ri - 0.2, 0], [ro + 0.1, 0], [ro + 0.1, -7], [ro + 5, -7], [ro + 6, -6], [ro + 6, 4], [ro + 5, 5], [14, 5], [12, 6], [7.4, 6.6], [7.4, 11], [6.4, 12], [2.15, 12], [2.15, 0], [ri - 0.2, 0]], { seg: 64 }), [COLD, H, Z1]), nut = X(K.eng.hexNut(13, 4, 4.6), [COLD + 7.6, H, Z1]), bolts = merge(...range(6, (i) => { const a = (i + 0.5) * TAU / 6; return X(screw(2), [COLD + 4.9, H + (ro + 2) * cos(a), Z1 + (ro + 2) * sin(a)]); }));
  const post = merge(xf(extrude(roundPoly([[-9, BH], [9, BH], [6.6, H - ro - 3], [-6.6, H - ro - 3]], 1.4, 3), 9, { bevel: 0.6, bevelSeg: 2 }), { r: [0, 90, 0], p: [COLD + 0.5, 0, Z1 - 18] }), xf(box(16, 4, 30, 1.2, 3), { p: [COLD + 0.5, BH + 1.9, Z1 - 18] }), xf(box(8.6, 14, 17, 1, 3), { p: [COLD + 0.5, H - ro - 12, Z1 - 15] }));
  const sad = HOT + 40, saddle = merge(xf(cyl(2.6, H - ro - 3.4 - BH, { seg: 20 }), { p: [sad + 1, BH, Z1] }), xf(lathe([[0, 0], [7, 0], [7, 1.6], [6, 2.8], [3.4, 4.2], [2.6, 6]], { seg: 30 }), { p: [sad + 1, BH - 0.1, Z1] }), xf(box(8, 4.6, 12, 1, 3), { p: [sad + 1, H - ro - 2.6, Z1] }));
  return { glass, cap, plate: merge(plate, nut), bolts, post, saddle };
}
// ---- water round the cold end
export const WATER = D.tank.y[1] - 9;
export function tank() {
  const { x: [x0, x1], z: hz, y: [y0, y1] } = D.tank, t = 2, L = x1 - x0, hole = K.circlePts(ro + 0.1, 40).reverse(), ends = [x0 + t / 2, x1 - 0].map((x, i) => (i ? null : xf(extrude([[-hz, y0], [hz, y0], [hz, y1], [-hz, y1]], t, { holes: [hole.map(([a, b]) => [a, b + H])] }), { r: [0, 90, 0], p: [x, 0, Z1] })))[0];
  const far = xf(extrude([[-hz, y0], [hz, y0], [hz, y1], [-hz, y1]], t, { holes: [K.circlePts(ro + 0.2, 40).reverse().map(([a, b]) => [a, b + H])] }), { r: [0, 90, 0], p: [x1 - 7.6 - t / 2, 0, Z1] }), xb = x1 - 7.6, side = (k) => xf(box(xb - x0, y1 - y0, t), { p: [(x0 + xb) / 2, (y0 + y1) / 2, Z1 + k * (hz - t / 2)] }), floor = xf(box(xb - x0, t, 2 * hz), { p: [(x0 + xb) / 2, y0 + t / 2, Z1] }); void L;
  const rim = xf(K.mould(rrect(xb - x0 + 3, 2 * hz + 3, 3, 4), [[-3.4, 0], [0, 0], [0.4, 0.6], [0.4, 3], [0, 3.6], [-3.4, 3.6], [-3.4, 0]], { cap: false }), { p: [(x0 + xb) / 2, y1 - 1.6, Z1] }), foot = xf(K.mould(rrect(xb - x0 + 3, 2 * hz + 3, 3, 4), [[-3.4, 0], [0, 0], [0.4, 0.6], [0.4, 3], [0, 3.6], [-3.4, 3.6], [-3.4, 0]], { cap: false }), { p: [(x0 + xb) / 2, y0 - 2, Z1] });
  // water with a hole where the cylinder goes through
  const w = xf(extrude([[-hz + t + 0.1, y0 + t], [hz - t - 0.1, y0 + t], [hz - t - 0.1, WATER], [-hz + t + 0.1, WATER]], xb - x0 - 2 * t - 0.2, { holes: [K.circlePts(ro + 0.1, 40).reverse().map(([a, b]) => [a, b + H])] }), { r: [0, 90, 0], p: [(x0 + xb) / 2, 0, Z1] });
  const legs = merge(...[-1, 1].map((k) => merge(xf(cyl(2, y0 - 1.5 - BH, { seg: 18 }), { p: [(x0 + xb) / 2, BH, Z1 + k * 25] }), xf(lathe([[0, 0], [7, 0], [7, 1.2], [5.4, 2.4], [2.6, 3.4], [2, 5]], { seg: 28 }), { p: [(x0 + xb) / 2, BH - 0.1, Z1 + k * 25] }), xf(cyl(4, 2.4, { seg: 22 }), { p: [(x0 + xb) / 2, y0 - 4.2, Z1 + k * 25] })))); return { panes: merge(ends, far, side(1), side(-1), floor), rim: merge(rim, foot, legs), water: w, xb };
}
export const iceCube = () => box(1, 1, 1, 0.14, 3), ICE = [[-60, 21, 11, 24], [-43, 23, 12, -14], [-58, -21, 12, 40], [-42, -20, 10, 10], [-51, 3, 11, 62]].map(([x, z, s, r]) => ({ p: [x, WATER + (Math.abs(z) < 10 ? 2 : 0) + 0.5, Z1 + z * 0.86], s, r }));

// ---- the power side
export function power() {
  const y0 = FLOOR, glass = xf(lathe([[rp + 0.08, y0], [rp + 2.6, y0], [rp + 2.6, LIP], [rp + 2.1, LIP + 0.5], [rp + 0.6, LIP + 0.5], [rp + 0.08, LIP], [rp + 0.08, y0]], { seg: 60 }), { p: [XC, 0, Z2] });
  const block = merge(xf(lathe([[0, BH + 5], [22, BH + 5], [22.6, BH + 5.8], [22.6, y0 - 7], [21.6, y0 - 6], [18.4, y0 - 6], [18.4, y0 + 5], [17.6, y0 + 5.8], [rp + 2.7, y0 + 5.8], [rp + 2.7, y0], [2.2, y0], [2.2, y0 - 6], [0, y0 - 6]], { seg: 60 }), { p: [XC, 0, Z2] }), xf(extrude(rrect(58, 44, 6, 5), 5.6, { bevel: 0.7, bevelSeg: 2 }), { r: [-90, 0, 0], p: [XC, BH + 2.7, Z2] })), top = xf(lathe([[rp + 2.7, LIP - 4], [rp + 5, LIP - 4], [rp + 5, LIP - 0.4], [rp + 4.4, LIP + 0.6], [rp + 2.7, LIP + 0.6]], { seg: 60 }), { p: [XC, 0, Z2] });
  const cols = merge(...range(4, (i) => { const a = (i + 0.5) * TAU / 4; void a; return xf(cyl(1.3, LIP - y0 - 2, { seg: 14 }), { p: [XC + (rp + 4) * cos(a) * 1.0, y0 + 2, Z2 + (rp + 4) * sin(a) * 1.0] }); })), screws = merge(...[-1, 1].flatMap((a) => [-1, 1].map((b) => xf(screw(2.2), { p: [XC + a * 24, BH + 5.4, Z2 + b * 17.4] }))));
  // the pipe from the cold end
  const px = COLD + 0.5, p0 = H - ro - 5, py = y0 - 11, rr = 11, path = [[px, p0, Z1 + 6], ...range(13, (i) => { const q = PI / 2 * i / 12; return [px + rr * (1 - cos(q)), py + rr * (1 - sin(q)), Z1 + 6 + 0.2 * i / 12]; }), [XC - 22, py, Z2]], pipe = sweep(path, { raw: true, r: 2.9, ring: 18, caps: false }), nuts = merge(xf(K.eng.hexNut(10, 6, 5.7), { p: [px, p0 - 4.4, Z1 + 6] }), X(K.eng.hexNut(10, 6, 5.7), [XC - 28, py, Z2]));
  return { glass, block, top, cols, screws, pipe, nuts };
}
/** Power piston, round its wrist pin. */
export function piston() { const { h, up } = D.piston, b = up - h, r = rp - 0.02; return { body: xf(lathe([[0, b], [r - 0.6, b], [r, b + 0.6], [r, up - 0.6], [r - 0.6, up], [8.4, up], [8.4, -3.6], [0, -3.6]], { seg: 60 }), { p: [0, 0, Z2] }), grooves: merge(...[-9, -6, -3].map((y) => xf(torus(r - 0.2, 0.16, { seg: 56, ring: 6 }), { r: [90, 0, 0], p: [0, y, Z2] }))), pin: Z(cyl(1.95, 17.6, { seg: 20 }), [0, 0, Z2 - 8.8]) }; }

// ---- the lamp
const round2 = (p) => K.even(K.spline(p.map(([a, b]) => [a, b, 0])).points(120), 40).map(([a, b]) => [max(0, a), b]);
/** A box of matches, half open, and one match that has been used. */
export function matches() {
  const w = 34, l = 50, h = 12, t = 0.8, k7 = 0.74, sleeve = extrude(rrect(w, h, 0.5, 2), l, { holes: [rrect(w - 2 * t, h - 2 * t, 0.2, 2).reverse()] }), M = (g) => g.applyMatrix4(new THREE.Matrix4().makeTranslation(-18, BH + h * k7 / 2 + 0.05, 43).multiply(new THREE.Matrix4().makeRotationY(1.46)).scale(new THREE.Vector3(k7, k7, k7))), tray = merge(...[[-1, 0], [1, 0]].map(([k]) => xf(box(t, h - 3, l - 1), { p: [k * (w / 2 - 1.6), -0.5, 20] })), xf(box(w - 3.4, t, l - 1), { p: [0, -h / 2 + 1.4, 20] }), xf(box(w - 3.4, h - 3, t), { p: [0, -0.5, 20 + (l - 2) / 2] })), stick = (x, y, z, r = 0) => xf(box(1.9, 1.9, 41), { r: [0, r, 0], p: [x, y, z] }), tip = (x, y, z) => xf(ball(1.6, 12), { s: [1, 1, 1.5], p: [x, y, z] }), xs = range(13, (i) => [-13.4 + 2.24 * i, -2.9 + (i % 3) * 0.35]);
  const one = (g) => g.applyMatrix4(new THREE.Matrix4().makeTranslation(-80, BH + 0.82, 46).multiply(new THREE.Matrix4().makeRotationY(-0.9)).scale(new THREE.Vector3(k7, k7, k7))); return { sleeve: M(sleeve), label: M(xf(box(w - 3, 0.2, l - 4), { p: [0, h / 2 + 0.06, 0] })), rough: M(merge(...[-1, 1].map((k) => xf(box(0.2, h - 3, l - 3), { p: [k * (w / 2 + 0.06), 0, 0] })))), tray: M(tray), sticks: merge(M(merge(...xs.map(([x, y]) => stick(x, y, 20.4)))), one(stick(0, 0, 0))), tips: M(merge(...xs.map(([x, y]) => tip(x, y, 41)))), burnt: one(xf(cyl(1.25, 9, { r2: 0.8, seg: 10 }), { r: [90, 0, 0], p: [0, 0.1, 20] })) };
}
export function lamp() {
  const { x, bowl: R, wick } = D.lamp, y = BH, out = [[0, y], [R - 6, y], [R - 5, y + 0.8], [R - 4, y + 2.4], [R, y + 12], [R - 0.5, y + 20], [R - 5, y + 27], [10, y + 32], [8, y + 34], [8, y + 38]], inn = [[6.6, y + 38], [6.6, y + 33.6], [9, y + 30.6], [R - 6, y + 25.6], [R - 2.2, y + 19], [R - 1.8, y + 12], [R - 6, y + 4], [0, y + 3]], P = [x, 0, Z1];
  const fluid = [[0, y + 3.3], [R - 6.3, y + 4.3], [R - 2.2, y + 12], [R - 2.6, y + 18.4], [0, y + 18.4]], collar = [[5.2, y + 36], [9.4, y + 36], [9.6, y + 37], [9.6, y + 44], [8.6, y + 45.4], [5, y + 46.4], [4.2, y + 47], [4.2, wick - 5], [3.2, wick - 4.6], [3.2, y + 36]];
  const knob = X(merge(cyl(1.1, 9, { seg: 14 }), xf(cyl(4, 2.4, { seg: 22, bevel: 0.4 }), { p: [0, 8.6, 0] })), [x + 8.6, y + 40.5, Z1]);
  return { glass: xf(merge(lathe(round2(out), { seg: 60, crease: 80 }), lathe(round2(inn), { seg: 60, crease: 80 })), { p: P }), fluid: xf(lathe(round2(fluid.slice(0, 4)).concat([fluid[4]]), { seg: 48, crease: 60 }), { p: P }), brass: merge(xf(lathe(collar, { seg: 44 }), { p: P }), knob), cord: xf(cyl(2.4, wick - y - 14, { seg: 16 }), { p: [x, y + 10, Z1] }), wick: xf(lathe([[0, -8], [2.9, -8], [2.9, 0], [2.2, 1.6], [0, 2]], { seg: 20 }), { p: [0, 0, 0] }) };
}
/** Flame, one unit high, standing on the wick. */
export const flame = (w = 0.3) => lathe(range(20, (i) => { const t = i / 19; return [w * sin(PI * t ** 0.62) * (1 - 0.55 * t) + (i === 0 ? 0 : 0), t]; }), { seg: 26, crease: 180 });

// ---- dynamo, belt, bulb
export function dynamo() {
  const z0 = PULLEY.z + 6, body = Z(lathe([[0, 0], [3, 0], [3, 1.4], [13, 1.4], [15, 3], [15, 24], [13, 26], [5, 26], [4, 28], [0, 28]], { seg: 48 }), [DYN.x, DYN.y, z0 + 1]), fins = merge(...range(18, (i) => { const a = i * TAU / 18; return xf(box(1.2, 1.4, 17), { r: [0, 0, a / RAD], p: [DYN.x + 15.3 * cos(a), DYN.y + 15.3 * sin(a), z0 + 14.5] }); })), foot = merge(xf(box(30, 5, 22, 1.2, 3), { p: [DYN.x, BH + 2.4, z0 + 14] }), xf(box(18, 10, 18, 1, 3), { p: [DYN.x, BH + 8, z0 + 14] }));
  const wire = (dz, col) => sweep(K.spline([[DYN.x + 6, DYN.y - 6, z0 + 27], [DYN.x + 12, BH + 6, z0 + 40], [DYN.x + 10, BH + 1.6, z0 + 60 + dz], [LAMP.x + 6 + dz, BH + 1.6, LAMP.z - 16], [LAMP.x + dz, BH + 4, LAMP.z - 9]]).points(40), { raw: true, r: 1.1, ring: 8 }); void 0;
  return { body: merge(body, foot), fins, wires: [wire(-3), wire(3)] };
}
export const LAMP = { x: 126, z: 36 };
export const dynPulley = () => Z(lathe([[0, -3], [DYN.r + 1.2, -3], [DYN.r + 1.4, -2.3], [DYN.r, 0], [DYN.r + 1.4, 2.3], [DYN.r + 1.2, 3], [0, 3]], { seg: 40, crease: 24 }), [0, 0, 0]);
export function belt() { const a = [XC, H, PULLEY.r + 0.9], b = [DYN.x, DYN.y, DYN.r + 0.9], dx = b[0] - a[0], dy = b[1] - a[1], L = hypot(dx, dy), q = atan2(dy, dx), g = acos((a[2] - b[2]) / L), pts = []; for (const i of range(31)) { const t = q + g + (TAU - 2 * g) * i / 30; pts.push([a[0] + a[2] * cos(t), a[1] + a[2] * sin(t), PULLEY.z]); } for (const i of range(17)) { const t = q - g + 2 * g * i / 16; pts.push([b[0] + b[2] * cos(t), b[1] + b[2] * sin(t), PULLEY.z]); } return sweep(pts, { raw: true, r: 1.15, ring: 10, closed: true }); }
export function bulb() {
  const y = BH, P = [LAMP.x, 0, LAMP.z]; return { socket: xf(lathe([[0, y], [14, y], [14, y + 2], [12.6, y + 3.4], [8, y + 4.4], [7, y + 6], [7, y + 14], [6, y + 15], [0, y + 15]], { seg: 44 }), { p: P }), screw: xf(lathe([[0, y + 14.5], ...range(9, (i) => [i % 2 ? 5.5 : 4.9, y + 15 + i * 0.8]), [4.6, y + 22], [0, y + 22]], { seg: 30 }), { p: P }), glass: xf(lathe([[4.4, y + 21], [4.8, y + 23], [8.6, y + 29], [10.4, y + 35], [9.6, y + 41], [6, y + 45.4], [0, y + 46.6]], { seg: 36, crease: 90 }), { p: P }), wire: xf(merge(sweep([[-2, y + 21, 0], [-3.4, y + 34, 0]], { raw: true, r: 0.35, ring: 6 }), sweep([[2, y + 21, 0], [3.4, y + 34, 0]], { raw: true, r: 0.35, ring: 6 }), sweep(range(49, (i) => [-3.4 + 6.8 * i / 48, y + 34 + 1 * sin(i / 48 * TAU * 6), 1 * cos(i / 48 * TAU * 6)]), { raw: true, r: 0.3, ring: 6 })), { p: P }), y: y + 35 };
}
/** Switch lever in front of the bulb. */
export const switchBase = () => merge(xf(box(20, 4, 12, 1, 3), { p: [LAMP.x - 34, BH + 1.9, LAMP.z + 6] }), ...[-1, 1].map((k) => xf(box(2.4, 7, 6, 0.4, 2), { p: [LAMP.x - 34 + k * 7, BH + 7, LAMP.z + 6] }))), knife = () => merge(xf(box(16, 1.6, 3.6, 0.4, 2), { p: [7, 0, 0] }), X(cyl(2.4, 9, { seg: 18, bevel: 0.5 }), [14.6, 0, 0]));

// ---- the board: card, pen carriage
export const B = (() => { const [x0, x1] = D.board.x, [y0, y1] = D.board.y; return { x0, x1, y0, y1, z: D.board.z, plot: { x: x0 + 17, y: y0 + 18, w: 88, h: 76 }, V: [32, 46], P: [76, 130], hot: { x: x1 - 40, y: y0 + 18, h: 70 }, cold: { x: x1 - 21, y: y0 + 18, h: 70 }, T: [0, 400] }; })();
const RL = 7.6;
export const plotX = (v) => B.plot.x + (v - B.V[0]) / (B.V[1] - B.V[0]) * B.plot.w, plotY = (p) => B.plot.y + (p - B.P[0]) / (B.P[1] - B.P[0]) * B.plot.h, tempH = (c) => clamp((c - B.T[0]) / (B.T[1] - B.T[0]), 0.005, 1) * B.hot.h;
export function board() {
  const w = B.x1 - B.x0, h = B.y1 - B.y0, cx = (B.x0 + B.x1) / 2, cy = (B.y0 + B.y1) / 2, fr = (o, d) => xf(extrude(rrect(w + o, h + o, 4, 4), d, { holes: [rrect(w - 4, h - 4, 2, 4).reverse()], bevel: 0.8, bevelSeg: 2 }), { p: [cx, cy, B.z + 1.4] }), legs = merge(...[B.x0 + 16, B.x1 - 16].map((x) => merge(xf(cyl(2.8, B.y0 - BH + 6, { seg: 20 }), { p: [x, BH, B.z - 3] }), xf(lathe([[0, 0], [9, 0], [9, 1.4], [7, 2.8], [3.4, 4], [2.8, 6]], { seg: 30 }), { p: [x, BH - 0.1, B.z - 3] }), xf(ball(3.6, 16), { p: [x, B.y0 + 5, B.z - 3.2] }))));
  const card = xf(box(w - 3, h - 3, 1), { p: [cx, cy, B.z] }), uv = card.attributes.uv, p = card.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - B.x0) / w, (p.getY(i) - B.y0) / h);
  const rails = merge(...[B.plot.y - RL, B.plot.y + B.plot.h + 4].map((y) => X(cyl(1.1, B.plot.w + 14, { seg: 14 }), [B.plot.x - 7, y, B.z + 5]))), stops = merge(...[B.plot.y - RL, B.plot.y + B.plot.h + 4].flatMap((y) => [B.plot.x - 7, B.plot.x + B.plot.w + 7].map((x) => xf(box(3, 3.4, 7, 0.5, 2), { p: [x, y, B.z + 3.4] })))), tubes = merge(...[B.hot, B.cold].map((t) => xf(tubeWall(2.6, 3.3, t.h + 4, { seg: 24 }), { p: [t.x, t.y - 1, B.z + 4.6] }))), bulbs = merge(...[B.hot, B.cold].map((t) => xf(cyl(3.6, 2.4, { seg: 22 }), { p: [t.x, t.y - 3, B.z + 4.6] })));
  const back = xf(box(w - 3, h - 3, 1.6, 0.4, 2), { p: [cx, cy, B.z - 1.35] }); return { frame: fr(5, 6), back, legs, card, rails: merge(rails, stops), tubes, bulbs };
}
export const penBar = () => merge(xf(cyl(0.9, B.plot.h + 4 + RL, { seg: 12 }), { p: [0, B.plot.y - RL, B.z + 5.6] }), ...[B.plot.y - RL, B.plot.y + B.plot.h + 4].map((y) => xf(box(6, 4.6, 5, 0.8, 2), { p: [0, y, B.z + 5.4] }))), pen = () => ({ body: merge(xf(box(6.4, 6.4, 5, 0.8, 2), { p: [0, 0, 5.8] }), Z(cyl(1.7, 5, { seg: 16 }), [0, 0, 7.6])), tip: Z(lathe([[0, 0], [1.3, 1.9], [1.3, 2.6], [0, 2.6]], { seg: 14 }), [0, 0, 0.75]) }), column = () => xf(cyl(2.3, 1, { seg: 20 }), {}), dash = () => box(1, 0.9, 0.5);
export const bead = () => ball(1.7, 12); export { asin, sqrt, max, min, ri, rd };
