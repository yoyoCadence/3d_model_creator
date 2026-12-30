// Shapes of the metronome's pieces, straight from size.js and works.js. Pieces of the movement are made in the frame of the front board (see size.js).
import * as K from '../../kit/index.js';
import { A, D, SLOPE, TILT, Z, half, toBoard, toWorld } from './size.js';
import { BARREL, E, LIP, NOTCH, PITCH, SPRING, STEP, T, WHEEL, depth } from './works.js';
const { cos, sin, atan2, hypot, PI, min, max, tan, acos, abs } = Math, { TAU, RAD, range, lerp } = K;
export const put = (g, p, r = [0, 0, 0], s = 1) => K.xf(g, { p, r, s }), join = (...g) => K.merge(...g.flat(9));
/** Something turned or cut about z, laid along x: local x goes to -z, so a positive turn stays positive. */
export const along = (g, p = [0, 0, 0]) => K.xf(g, { r: [0, 90, 0], p });
/** A lathe piece (axis y) laid along x or along z. */
export const lieX = (g, p = [0, 0, 0]) => K.xf(g, { r: [0, 0, -90], p }), lieZ = (g, p = [0, 0, 0]) => K.xf(g, { r: [90, 0, 0], p });

// ---------------------------------------------------------------- the case
/** Board of the pyramid standing on edge: an outline in (depth, height) laid on the plane of one side. t: thickness inwards. */
function leaf(outline, t, place, { bevel = 0.7, holes = [] } = {}) { const g = K.extrude(outline, t, { bevel, bevelSeg: 2, holes, seg: 1 }); return K.orient(K.warp(g, ([a, b, c]) => place(a, b, t / 2 - c), 30)); }
/** Wood grain runs up the boards: texture coordinates in millimetres, a corner of its own for every board. */
export const TILE = 150, grain = (g, u, v, off = [0, 0]) => { const p = g.attributes.position, t = g.attributes.uv; for (let i = 0; i < p.count; i++) { const q = [p.getX(i), p.getY(i), p.getZ(i)]; t.setXY(i, u(q) / TILE + off[0], v(q) / TILE + off[1]); } return g; };
const B = D.body, low = toWorld([0, D.lower, Z.face]), lowIn = toWorld([0, D.lower, Z.board]), topIn = (() => { let y = D.rod.up; for (let i = 0; i < 20; i++) y += (B.y1 - toWorld([0, y, Z.board])[1]); return toWorld([0, y, Z.board]); })();
export const LOW = low, TOPIN = topIn, inner = Z.face - D.cover;
/** Side wall, s = +1 on the object's left (+x). In front it stops behind the front panel below and at the scale board above. */
export function sideWall(s, holes = [], gap = 0) {
  const foot = toWorld([0, toBoard([0, B.y0, half(B.y0)])[1], inner]), shelf = toWorld([0, D.lower, inner]), y0 = B.y0 + gap * 0.3, y1 = B.y1 - gap, pts = [[-half(y0), y0], [foot[2], y0], [shelf[2], shelf[1]], [lowIn[2], lowIn[1]], [topIn[2], y1], [-half(y1), y1]];
  return grain(leaf(pts, B.wall, (z, y, t) => [s * (half(y) - t), y, z], { holes }), (q) => q[1], (q) => q[2], [0.13, s > 0 ? 0.07 : 0.52]);
}
export function backWall() { const w = (y) => half(y) - B.wall - 0.1, holes = HOLES(); return grain(leaf([[-w(B.y0), B.y0], [w(B.y0), B.y0], [w(B.y1), B.y1], [-w(B.y1), B.y1]], B.wall, (x, y, t) => [x, y, -(half(y) - t)], { holes }), (q) => q[1], (q) => q[0], [0.4, 0.31]); }
/** Bare wood on the inside of a wall, a third of a millimetre thick, short of the joints. which: 1, -1 = side, 0 = back, 2 = behind the scale board (board frame). */
export function lining(which, holes = []) {
  const e = 0.3, near = B.wall, far = B.wall + e; if (which === 2) { const w = (y) => wide(y, Z.back) - B.wall - 0.6; return grain(plank([[-w(FOOT + 1), FOOT + 1], [w(FOOT + 1), FOOT + 1], [w(CEIL - 4), CEIL - 4], [-w(CEIL - 4), CEIL - 4]], Z.back - e, Z.back + 0.02, { bevel: 0, holes: [K.circlePts(3.6, 24)] }), (q) => q[1], (q) => q[0], [0.1, 0.3]); }
  const back = (y) => -half(y) + B.wall + 0.5, front = (y) => { return A[2] + (Z.back - (y - A[1]) * sin(TILT)) / cos(TILT) - 0.6; }, y0 = B.y0 + 1.5, y1 = B.y1 - 9;
  if (which === 0) { const w = (y) => half(y) - B.wall - 0.6; return grain(leaf([[-w(y0), y0], [w(y0), y0], [w(y1), y1], [-w(y1), y1]], far - near + 0.02, (x, y, t) => [x, y, -(half(y) - near + 0.02 - t)], { bevel: 0, holes }), (q) => q[1], (q) => q[0], [0.6, 0.1]); }
  return grain(leaf([[back(y0), y0], [front(y0), y0], [front(y1), y1], [back(y1), y1]], far - near + 0.02, (z, y, t) => [which * (half(y) - near + 0.02 - t), y, z], { bevel: 0, holes }), (q) => q[1], (q) => q[2], [0.35, which > 0 ? 0.6 : 0.15]);
}
/** Brass bush of the axle in the board: a flange on either face. */
export const bush = () => join(lieZ(K.lathe([[1.55, Z.board], [3.5, Z.board], [5.2, Z.board], [5.2, Z.board + 0.5], [4.6, Z.board + 0.9], [2.6, Z.board + 1.1], [1.55, Z.board + 1.1], [1.55, Z.board]], { seg: 32 })), lieZ(K.lathe([[1.55, Z.back - 1.6], [2.8, Z.back - 1.6], [3.2, Z.back - 1.2], [3.4, Z.back - 0.5], [5.4, Z.back - 0.3], [5.4, Z.back], [3.5, Z.back], [3.5, Z.board], [1.55, Z.board], [1.55, Z.back - 1.6]], { seg: 32 })));
export const HOLES = () => { const hole = (x, y, r) => K.circlePts(r, 18, x, y).reverse(); return [hole(0, 62, 4.6), ...range(6, (i) => hole(13 * cos(i * PI / 3), 62 + 13 * sin(i * PI / 3), 3.6))]; };
/** Boards that lie square in the board frame: outline [[x, y'], ...] between two depths. */
const plank = (pts, z0, z1, o = {}) => K.extrude(pts, z1 - z0, { bevel: 0.6, center: false, ...o }).translate(0, 0, z0);
/** Half width of the pyramid at a place of the board frame. */
export const wide = (y, z) => half(toWorld([0, y, z])[1]);
const FOOT = toBoard([0, B.y0, half(B.y0)])[1] + 0.3, CEIL = toBoard(topIn)[1] - 0.4;
export function scaleBoard() { const w = (y) => wide(y, Z.board) - B.wall - 0.1; return grain(plank([[-w(FOOT), FOOT], [w(FOOT), FOOT], [w(CEIL), CEIL], [-w(CEIL), CEIL]], Z.back, Z.board, { bevel: 0.2, holes: [K.circlePts(3.6, 24)] }), (q) => q[1], (q) => q[0], [0.7, 0.77]); }
export function frontPanel() { const w = (y) => wide(y, Z.face), t = D.lower - 0.2; return grain(plank([[-w(FOOT), FOOT], [w(FOOT), FOOT], [w(t), t], [-w(t), t]], inner, Z.face, { bevel: 1 }), (q) => q[1], (q) => q[0], [0.22, 0.9]); }
/** The cover: a front and two cheeks that close the pit. Origin as the board frame. Returns { shell, line, knob }. */
export const LID = { y0: D.lower + 0.3, y1: CEIL - 3.6 };
export function cover() {
  const w = (y, z = Z.face) => wide(y, z), { y0, y1 } = LID, front = grain(plank([[-w(y0), y0], [w(y0), y0], [w(y1), y1], [-w(y1), y1]], inner, Z.face, { bevel: 1 }), (q) => q[1], (q) => q[0], [0.05, 0.4]), t = 4;
  const cheek = (s) => { const at = (y, z, k) => [s * (wide(y, z) - k), y, z], z0 = Z.board + 0.3, z1 = inner + 0.3, ring = (y) => [at(y, z0, 0), at(y, z1, 0), at(y, z1, t), at(y, z0, t)]; return grain(K.soften(K.loft([ring(y0), ring(y1)], { linear: true }), 30), (q) => q[1], (q) => q[2], [0.6, s > 0 ? 0.2 : 0.6]); };
  const knob = put(K.lathe([[0, 0], [2.2, 0], [2, 1.2], [1.7, 2.4], [2.6, 3.6], [3.9, 4.6], [4.2, 5.8], [3.6, 7], [2, 7.7], [0, 7.8]], { seg: 28 }), [0, 104, Z.face - 0.1], [90, 0, 0]);
  return { shell: join(front, cheek(1), cheek(-1)), line: join(frame((y) => w(y) - 7, y0 + 7, y1 - 7, Z.face), frame((y) => w(y) - 9.4, y0 + 9.4, y1 - 9.4, Z.face, 0.35)), knob };
}
/** A thin line of brass let into a face of the board frame, following the taper. */
export function frame(w, y0, y1, z, r = 0.55) { const P = [[-w(y0), y0], [w(y0), y0], [w(y1), y1], [-w(y1), y1]], n = [[1, 1], [-1, 1], [-1, -1], [1, -1]]; return K.extrude(P.map(([x, y], i) => [x - n[i][0] * r, y - n[i][1] * r]), 0.5, { holes: [P.map(([x, y], i) => [x + n[i][0] * r, y + n[i][1] * r]).reverse()] }).translate(0, 0, z - 0.17); }
/** The same line on a side of the pyramid. s: +1 / -1 = that side, 0 = the back. */
export function sideLine(s) { const run = (d, r) => { const y0 = B.y0 + d, y1 = B.y1 - d, zb = (y) => -half(y) + d, ys = [[zb(y0), y0], [toWorld([0, 0, inner])[2] + (66 - y0) * SLOPE - d, y0]]; const f0 = toWorld([0, D.lower, inner]), b0 = lowIn, tp = topIn, P = [ys[0], [ys[1][0], y0], [f0[2] - d + 0.6, f0[1] - d * 0.9], [b0[2] - d + 0.6, b0[1] - d * 0.1], [tp[2] - d + 0.3, y1], [zb(y1), y1]]; const off = (k) => { const N = P.length; return P.map((p, i) => { const a = P[(i + N - 1) % N], c = P[(i + 1) % N], u = [p[0] - a[0], p[1] - a[1]], v = [c[0] - p[0], c[1] - p[1]], lu = hypot(...u), lv = hypot(...v), n = [-(u[1] / lu + v[1] / lv), u[0] / lu + v[0] / lv], l = n[0] * -u[1] / lu + n[1] * u[0] / lu; return [p[0] + n[0] / l * k, p[1] + n[1] / l * k]; }); }; return leaf(off(-r), 0.5, (z, y, t) => [s * (half(y) - t + 0.33), y, z], { bevel: 0, holes: [off(r).reverse()] }); }; return join(run(7, 0.55), run(9.4, 0.35)); }
export function plinth() { const y0 = D.plinth.y, o = [[5.2, 0], [6.6, 0.3], [7, 1], [7, 6.2], [6.6, 6.9], [5.7, 7.1], [5.5, 7.5], [5.6, 8], [5.1, 9.2], [3.9, 10.3], [2.4, 10.9], [1.4, 11.4], [1.2, 12.2], [0.4, 13]]; return grain(K.mould(K.rrect(B.a0 * 2, B.a0 * 2, 1.4, 3), o.map(([r, y]) => [r, y0 + y])), (q) => (abs(q[0]) > abs(q[2]) ? q[2] : q[0]), (q) => q[1] + (abs(q[0]) > abs(q[2]) ? 40 : 0), [0.3, 0.1]); }
export function cap() {
  const a = B.a1, y0 = D.cap.y, o = [[-0.6, 0], [0.5, 0], [0.8, 0.7], [1.7, 1.9], [2.9, 2.6], [3.2, 3], [3.2, 5.2], [2.8, 5.7], [1.9, 5.9], [1.5, 6.4]], uv = (g) => grain(g, (q) => (abs(q[0]) > abs(q[2]) ? q[2] : q[0]), (q) => q[1] * 1.3 + (abs(q[0]) > abs(q[2]) ? 40 : 0), [0.8, 0.55]);
  const roof = [[1.5, 6.4], [0.9, 6.9], [-3, 8.3], [-8, 10.2], [-12.6, 11.6], [-13.6, 12]].map(([r, y]) => K.rrect((a + r) * 2, (a + r) * 2, 0.9 + r * 0.05, 3).map(([x, z]) => [x, y0 + y, z])); return uv(join(K.mould(K.rrect(a * 2, a * 2, 1, 3), o.map(([r, y]) => [r, y0 + y]), { cap: 'bottom' }), K.soften(K.loft(roof, { linear: true, caps: 'end' }), 24)));
}
export const finial = () => put(K.lathe([[0, 0], [4, 0], [3.9, 0.6], [2.4, 0.9], [1.9, 1.3], [2.3, 1.6], [2.6, 2.1], [2.3, 2.7], [1.2, 3.1], [0, 3.2]], { seg: 28 }), [0, D.cap.y + 11.8, 0]);
export const foot = () => ({ bun: K.lathe([[0, 0.9], [4.9, 0.9], [6.6, 1.5], [7.5, 2.8], [7.2, 4.1], [6, 5], [0, 5]], { seg: 32 }), felt: K.cyl(5.2, 1, { seg: 24 }) });
/** Brass plate with cut corners and a raised rim on the front panel. */
export function plaque() { const w = 25, h = 11, c = 3.6, out = (k) => [[-w + c, -h], [w - c, -h], [w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c]].map(([x, y]) => [x * (1 - k / w), y * (1 - k / h)]); return { plate: K.extrude(out(0), 0.9, { bevel: 0.25, center: false }), rim: K.extrude(out(0.9), 0.45, { bevel: 0.15, center: false, holes: [out(1.7).reverse()] }).translate(0, 0, 0.8), pins: range(4, (i) => [(i % 2 ? 1 : -1) * 21.6, i < 2 ? 0 : 0]).slice(0, 2).map((p) => [p[0], p[1], 0.9]) }; }

// ---------------------------------------------------------------- the pendulum (board frame, rod upright, axle at the origin)
/** The rod: spring steel with a small nick on both edges at every mark. */
export function rod(places) { const R = D.rod, w = R.w / 2, up = R.up, nick = [...places].map((x) => x + D.slider.h / 2).sort((a, b) => a - b).filter((y, i, a) => !i || y - a[i - 1] > 0.8), side = [[w, -R.down], [w, 0], ...nick.flatMap((y) => [[w, y - 0.32], [w - 0.35, y], [w, y + 0.32]]), [w, up - 1.6], [w - 1, up]]; return K.extrude([...side, ...side.slice().reverse().map(([x, y]) => [-x, y])], R.t, { crease: 25 }); }
export function bob() { const { r, t } = D.bob, h = t / 2; return { shell: lieZ(K.lathe([[0, -h], [r - 2.2, -h], [r - 1.6, -h + 0.25], [r - 0.5, -h + 0.5], [r, -h + 1.1], [r, h - 1.1], [r - 0.5, h - 0.5], [r - 1.6, h - 0.25], [r - 2.2, h], [0, h]], { seg: 56 }), [0, -D.bob.L, 0]), rings: join([r * 0.72, r * 0.5].map((q) => put(K.torus(q, 0.28, { seg: 48, ring: 6 }), [0, -D.bob.L, h]))) }; }
/** Sliding weight: a tapered brass block in front of the rod, a spring leaf behind it, two cheeks between. Origin at its middle. */
export function slider() { const S = D.slider, a = S.top / 2, b = S.foot / 2, h = S.h / 2, z = D.rod.t / 2 + 0.12, out = K.roundPoly([[-b, -h], [b, -h], [a, h], [-a, h]], [2, 2, 1.2, 1.2], 4);
  const front = K.extrude(out, S.t, { bevel: 0.7, bevelSeg: 3, center: false }).translate(0, 0, z), ribs = range(5, (i) => { const y = -h + 3.4 + i * 1.5, w = lerp(b, a, (y + h) / S.h) - 2.6; return K.xf(K.cyl(0.42, w * 2, { seg: 8 }), { r: [0, 0, 90], p: [w, y, z + S.t] }); });
  const cheeks = [-1, 1].map((s) => K.box(1.5, S.h - 6, S.clip + D.rod.t + 0.3).translate(s * (D.rod.w / 2 + 1), 0, -0.1)), leafY = range(15, (i) => i / 14), back = K.sweep(leafY.map((u) => [0, lerp(-h + 2, h - 2, u), -(D.rod.t / 2 + 0.95) + 0.55 * sin(u * PI)]), { shape: () => K.rrect(0.45, 7.2, 0.1, 1), seg: 20, up: [0, 0, 1] });
  return { front, ribs: join(ribs), clip: join(cheeks, back), groove: K.box(a * 2 - 3, 0.28, 0.3).translate(0, h - 1.7, z + S.t) }; }
/** Axle with the boss that holds the rod, turning in the board and on the cock behind. */
export function axle() { const r = D.axle.r, end = E.z - 7; return { steel: lieZ(K.lathe([[0, end - 1.2], [0.7, end - 0.6], [r, end], [r, 3], [r - 0.4, 3.4], [0, 3.4]], { seg: 20 })), boss: join(lieZ(K.lathe([[r, -3.4], [3.1, -3.4], [3.4, -3], [3.4, -0.5], [4.4, -0.4], [4.4, 0.45], [4, 0.9], [3, 1.3], [2.6, 2.2], [r, 2.4]], { seg: 32 })), lieZ(K.lathe([[r, E.z + 0.05], [3.6, E.z + 0.1], [3.6, E.z + 1.4], [2.8, E.z + 2.2], [2.8, E.z + 3.6], [r, E.z + 4]], { seg: 28 })), lieZ(K.lathe([[r, E.z - 3], [2.6, E.z - 2.8], [3, E.z - 1.2], [3, E.z - E.t - 0.02], [r, E.z - E.t]], { seg: 28 }))) }; }
/** The disc with its notch and the two bent lips. Its waiting face is the plane z = E.z. */
export const ROOT = 7.5;
export function disc(detail = 1) {
  const n = Math.round(96 * detail), a = [...range(13, (i) => lerp(NOTCH, LIP, i / 12)), ...range(n, (i) => lerp(LIP, TAU - LIP, (i + 1) / (n + 1))), ...range(13, (i) => lerp(TAU - LIP, TAU - NOTCH, i / 12))], at = (r, p, z) => [r * sin(p), r * cos(p), z];
  const sect = (p) => { const z = E.z - depth(max(NOTCH + 1e-6, min(p, TAU - p))); return [at(ROOT, p, z), at(E.disc, p, z), at(E.disc, p, z - E.t), at(ROOT, p, z - E.t)]; };
  const outer = K.soften(K.orient(K.loft(a.map(sect), { linear: true })), 28), core = K.soften(K.orient(K.loft([...range(49, (i) => { const p = i / 48 * TAU; return [at(1.4, p, E.z - 0.09), at(ROOT + 0.05, p, E.z - 0.09), at(ROOT + 0.05, p, E.z - E.t + 0.09), at(1.4, p, E.z - E.t + 0.09)]; })], { linear: true, caps: false })), 28); return join(outer, core);
}

// ---------------------------------------------------------------- wheels (cut about z, then laid along x)
/** A tooth of the escape wheel, pointing down; it travels towards +x. Its leading face is the radial line x = 0. */
export const TOOTH = [[0, -E.R], [0, -8.6], [-2.5, -8.4], [-0.5, -9.8], [-0.36, -10.6], [-0.28, -E.R + 0.12], [-0.26, -E.R]];
export function escapeWheel() {
  const teeth = [1, -1].flatMap((s) => range(E.teeth, (i) => { const a = i * PITCH - (s < 0 ? STEP : 0); return K.extrude(TOOTH, E.w, { crease: 30 }).applyMatrix4(K.mat4({ r: [0, 0, a / RAD], p: [0, 0, s * E.row] })); }));
  const web = K.extrude(K.circlePts(9.3, 72), 1.2, { holes: range(5, (i) => sector(4.4, 7.6, i * TAU / 5 + 0.24, (i + 1) * TAU / 5 - 0.24)) }), rims = [1, -1].map((s) => tube(7.7, 9.35, E.w + 0.5, s * E.row)), hub = put(K.lathe([[1.2, -4.6], [3, -4.6], [3.4, -4], [3.4, 4], [3, 4.6], [1.2, 4.6]], { seg: 24 }), [0, 0, 0], [90, 0, 0]), bars = range(9, (i) => put(K.cyl(0.55, 6, { seg: 8 }), [8.5 * cos(i * TAU / 9), 8.5 * sin(i * TAU / 9), -3], [90, 0, 0]));
  return along(join(teeth, web, rims, hub, bars));
}
/** Ring sector as a hole (clockwise). */
export const sector = (r0, r1, a0, a1, n = 10) => [...range(n + 1, (i) => lerp(a0, a1, i / n)).map((a) => [r1 * cos(a), r1 * sin(a)]), ...range(n + 1, (i) => lerp(a1 - 0.05, a0 + 0.05, i / n)).map((a) => [r0 * cos(a), r0 * sin(a)])].reverse();
/** Square-edged ring about z. */
export const tube = (r0, r1, w, z = 0, seg = 72) => put(K.lathe([[r0, -w / 2], [r1, -w / 2], [r1, w / 2], [r0, w / 2], [r0, -w / 2]], { seg }), [0, 0, z], [90, 0, 0]);
/** Involute gear outline, counter-clockwise, a tooth in the middle of angle 0. x: profile shift in modules. */
export function gear(z, m, x, { alpha = 20 * RAD, slack = 0.05, steps = 7, add = 1, ded = 1.25 } = {}) {
  const r = z * m / 2, rb = r * cos(alpha), ra = r + m * (add + x), rf = r - m * (ded - x), inv = (a) => tan(a) - a, halfAt = (q) => { const a = acos(min(1, rb / max(q, rb))); return (PI / 2 + 2 * x * tan(alpha)) / z + inv(alpha) - inv(a) - slack / 2 / r; }, r0 = max(rb, rf), out = [];
  for (let i = 0; i < z; i++) { const c = i * TAU / z, side = range(steps, (k) => { const q = lerp(r0, ra, k / (steps - 1)); return [q, max(0.012, halfAt(q))]; }), low = halfAt(r0); const foot = r0 > rf ? [[rf + (r0 - rf) * 0.4, low + 0.01]] : [], P = [[rf, -(low + (PI / z - low) * 0.45)], ...foot.map(([q, h]) => [q, -h]), ...side.map(([q, h]) => [q, -h]), ...side.slice().reverse().map(([q, h]) => [q, h]), ...foot, [rf, low + (PI / z - low) * 0.45]]; for (const [q, a] of P) out.push([q * cos(c + a), q * sin(c + a)]); } return out;
}
export const PIN = gear(T.pinion, T.m, T.shift), BIG = gear(T.barrel, T.m, -T.shift);
/** Direction from the pinion to the barrel in the plane the wheels are cut in, and the turn that sets a tooth of the pinion there; the barrel then shows a gap. */
export const LINE = atan2(BARREL[1] - WHEEL[1], -(BARREL[2] - WHEEL[2])), GEARX = 13.3;
export const pinion = () => along(K.extrude(PIN, 4.4, { crease: 25 }).applyMatrix4(K.mat4({ r: [0, 0, LINE / RAD] })), [GEARX, 0, 0]);
export function barrel() { const r = SPRING.out, turn = (LINE + PI - PI / T.barrel) / RAD, wheel = K.extrude(BIG, 1.8, { crease: 25, holes: range(5, (i) => sector(6.8, r - 0.9, i * TAU / 5 + 0.13, (i + 1) * TAU / 5 - 0.13, 14)) }).applyMatrix4(K.mat4({ r: [0, 0, turn] })), hub = [tube(2.35, 5.6, 2.6, -0.1, 40)], drum = [tube(r, r + 0.9, 8.2, 5, 96), K.extrude(K.circlePts(r + 0.88, 72), 0.8, { holes: [K.circlePts(2.4, 24).reverse()] }).translate(0, 0, 9.4)]; return along(join(wheel, hub, drum), [GEARX, 0, 0]); }
export const SPRINGX = GEARX + 1.6 + SPRING.b / 2;
/** One coil of unit radius, thickness made up for the scale it is going to have. */
export const coil = (r) => along(put(K.lathe([[1 - SPRING.t * 0.42 / r, -SPRING.b / 2], [1 + SPRING.t * 0.42 / r, -SPRING.b / 2], [1 + SPRING.t * 0.42 / r, SPRING.b / 2], [1 - SPRING.t * 0.42 / r, SPRING.b / 2], [1 - SPRING.t * 0.42 / r, -SPRING.b / 2]], { seg: 64 }), [0, 0, 0], [90, 0, 0]));

// ---------------------------------------------------------------- frame of the movement: one full plate, three cocks, pillars, the click work, the key
export const PLATE = { left: -13.6, right: 27, t: 1.6 }, POST = { front: [33.5, -18.6], back: [29, -56.5], foot: [-15.5, -34] };   // pillars as [y, z]
/** Flat piece in the plane of the wheels: outline as [y, z], thickness along x, its left face at x0. */
export const slab = (pts, x0, t, o = {}) => along(K.extrude(pts.map(([y, z]) => [-z, y]), t, { bevel: 0.25, bevelSeg: 2, ...o, holes: (o.holes ?? []).map((h) => h.map(([y, z]) => [-z, y]).reverse()) }), [x0 + t / 2, 0, 0]);
/** Outline round a chain of discs [y, z, r]: a cock or a bridge. */
export function strap(list, n = 10) {
  const side = (L) => { const out = []; for (let i = 0; i < L.length; i++) { const [y, z, r] = L[i], prev = L[i - 1], next = L[i + 1], dir = (a, b) => atan2(b[1] - a[1], b[0] - a[0]), off = (a, b) => dir(a, b) + PI / 2 + Math.asin(Math.max(-1, min(1, (b[2] - a[2]) / hypot(b[0] - a[0], b[1] - a[1])))); let a0 = prev ? off(prev, L[i]) : dir(L[i], next) + PI, a1 = next ? off(L[i], next) : dir(prev, L[i]); while (a1 - a0 > PI) a1 -= TAU; while (a1 - a0 < -PI) a1 += TAU; if (a1 > a0) { const m = (a0 + a1) / 2, k = r / Math.max(0.3, cos((a1 - a0) / 2)); out.push([y + k * cos(m), z + k * sin(m)]); } else for (let k = 0; k <= n; k++) { const a = lerp(a0, a1, k / n); out.push([y + r * cos(a), z + r * sin(a)]); } } return out; };
  return [...side(list), ...side(list.slice().reverse())];
}
const W = [WHEEL[1], WHEEL[2]], Q = [BARREL[1], BARREL[2]];
export const cocks = () => ({
  wheel: slab(strap([[...POST.front, 4.4], [lerp(POST.front[0], W[0], 0.5) + 0.8, lerp(POST.front[1], W[1], 0.5), 1.9], [...W, 2.7]]), PLATE.left - PLATE.t, PLATE.t),
  barrel: slab(strap([[...POST.back, 5], [lerp(POST.back[0], Q[0], 0.45), lerp(POST.back[1], Q[1], 0.35), 3.9], [...Q, 6.2], [lerp(Q[0], POST.foot[0], 0.6), lerp(Q[1], POST.foot[1], 0.75), 3], [...POST.foot, 5]]), PLATE.left - PLATE.t, PLATE.t),
  /** The bearing behind the pallet disc: a strip standing across on the lower pillar. */
  axle: K.extrude(K.roundPoly([[-4.2, POST.foot[0] - 3], [4.2, POST.foot[0] - 3], [4.2, -1.5], [3.2, 4.6], [-3.2, 4.6], [-4.2, -1.5]], [1, 1, 2, 2.6, 2.6, 2], 4), 2, { bevel: 0.3, holes: [K.circlePts(1.7, 20)] }).translate(0, 0, E.z - 7),
});
export function backPlate() { const c = [[36, -13.4], [36, -24], [30, -57], [26.5, -63.6], [19, -65.3], [-12, -68], [-21, -62], [-21, -13.4]], hole = (y, z, r) => K.circlePts(r, 28, y, z); return slab(K.roundPoly(c, [1, 6, 6, 5, 5, 6, 5, 1], 5), PLATE.right, PLATE.t, { holes: [hole(8.3, -45, 11.5), hole(-13, -22, 4.4), hole(25, -42, 4)] }); }
/** Bridge that closes the window behind the barrel, with the bearing of its arbor. */
export const barrelCock = () => slab(strap([[Q[0] + 14.5, Q[1] - 1, 2.6], [...Q, 5.5], [Q[0] - 14.5, Q[1] + 1, 2.6]]), PLATE.right + PLATE.t, 1.4);
const post = (x0, x1, r = 2.1) => lieX(K.lathe([[0, x0], [r + 0.9, x0], [r + 0.9, x0 + 1.4], [r + 0.3, x0 + 2.2], [r, x0 + 3.4], [r, x1 - 3.4], [r + 0.3, x1 - 2.2], [r + 0.9, x1 - 1.4], [r + 0.9, x1], [0, x1]], { seg: 24 }));
export const pillars = () => Object.values(POST).map(([y, z]) => post(PLATE.left, PLATE.right).translate(0, y, z));
/** Slotted screw lying along x with its head at x, looking to side s. */
export const screwX = (y, z, x, s, r = 2.3, turn = 0.4) => { const h = r * 0.62, a = K.lathe([[0, 0], [r * 0.93, 0], [r, h * 0.25], [r, h * 0.7], [r * 0.82, h], [0, h]], { seg: 24 }); return { head: put(a, [x, y, z], [0, 0, s > 0 ? -90 : 90]), slot: K.box(0.14, r * 1.9, r * 0.34).applyMatrix4(K.mat4({ r: [turn / RAD, 0, 0] })).translate(x + s * (h + 0.012), y, z) }; };
/** The same, square to the board (z), looking out. */
export const screwZ = (x, y, z, r = 1.6, turn = 0.4) => { const h = r * 0.55; return { head: put(K.lathe([[0, 0], [r, 0], [r, h * 0.45], [r * 0.7, h * 0.9], [0, h]], { seg: 20 }), [x, y, z], [90, 0, 0]), slot: K.box(r * 1.7, r * 0.3, 0.1).applyMatrix4(K.mat4({ r: [0, 0, turn / RAD] })).translate(x, y, z + h * 0.97) }; };
/** Angles that carry the movement on the back of the board. */
export const feet = () => [[30, 1], [-15, 1]].map(([y]) => join(K.box(9, 9, 1.4).translate(PLATE.right - 4.5, y, Z.back - 0.75), K.box(PLATE.t, 9, 7).translate(PLATE.right - 0.75, y, Z.back - 3.8)));
export const arbors = () => ({
  wheel: lieX(K.lathe([[0, PLATE.left - 1.9], [0.7, PLATE.left - 1.8], [0.7, PLATE.left], [1.25, PLATE.left + 0.2], [1.25, PLATE.right - 0.2], [0.7, PLATE.right], [0.7, PLATE.right + 1.8], [0, PLATE.right + 1.9]], { seg: 16 })),
  barrel: join(lieX(K.lathe([[0, PLATE.left - 5.2], [1.5, PLATE.left - 5], [1.7, PLATE.left - 1.7], [2.2, PLATE.left], [2.2, SPRINGX - 4], [SPRING.in, SPRINGX - 3.9], [SPRING.in, SPRINGX + 3.9], [2.2, SPRINGX + 4], [2.2, PLATE.right], [1.8, PLATE.right + 0.1], [1.8, 41], [0, 41]], { seg: 28 })), K.box(14, 2.4, 2.4).translate(48, 0, 0)),
});
/** Ratchet wheel on the arbor (its teeth let the arbor turn about -x only), click and click spring on the barrel bridge. */
export const CLICK = { teeth: 18, r: 5.4, deep: 0.9, x: PLATE.left - PLATE.t - 1.3, at: [Q[0] + 10, Q[1] - 6], r2: 1.5 };
export function ratchet() { const n = CLICK.teeth, P = range(n, (i) => { const a = i * TAU / n; return [[CLICK.r * cos(a), CLICK.r * sin(a)], [(CLICK.r - CLICK.deep) * cos(a - 0.02), (CLICK.r - CLICK.deep) * sin(a - 0.02)], [(CLICK.r - CLICK.deep * 0.5) * cos(a - TAU / n * 0.5), (CLICK.r - CLICK.deep * 0.5) * sin(a - TAU / n * 0.5)]]; }).flat(); return along(K.extrude(P.sort((p, q) => atan2(p[1], p[0]) - atan2(q[1], q[0])), 1.6, { bevel: 0.12, bevelSeg: 1 }), [CLICK.x, 0, 0]); }
/** Wing key: a drilled barrel on the square, two lobes. */
export function key() { const lobe = (s) => K.extrude(K.spline([[1, 2.4], [5, 4.6], [9.6, 7.8], [13.4, 6.8], [14.4, 2.6], [12.2, -1.4], [7.6, -2.2], [3.6, -2.4], [1, -2.4]].map(([a, b]) => [a * s, b]), true).points(48), 2.6, { bevel: 0.9, bevelSeg: 3, crease: 40, holes: [K.circlePts(2.1, 20, 9.9 * s, 2.7).reverse()] }).applyMatrix4(K.mat4({ r: [0, 0, 0] })); return { wing: join(...[1, -1].map((s) => K.xf(lobe(s), { r: [0, 0, -90], p: [56.4, 0, 0] })), lieX(K.lathe([[0, 47], [3, 47], [3.3, 47.6], [3.3, 49.4], [2.7, 50], [2.5, 52], [3, 53.4], [3, 58.4], [2.4, 59.4], [0, 59.6]], { seg: 28 }))) }; }
export const escutcheon = () => lieX(K.lathe([[2.6, 0], [6.6, 0], [6.4, 0.7], [5.2, 1.1], [4.4, 1], [3.4, 1.5], [2.6, 1.4]], { seg: 32 }));
/** The hook that keeps the rod still. Origin at its pin; the notch lies round the rod, and folds back against the board. */
export const HOOK = { at: [8.4, 136.6, -4.6], open: 22 * RAD };
export function hook() { const [px, , pz] = HOOK.at, r = (x, z) => [x - px, z - pz], out = [r(px + 1.4, pz - 0.9), r(px + 1.6, pz + 0.9), r(px - 0.6, pz + 2.2), r(3.3, 0.95), r(2.65, 0.7), r(2.25, -0.55), r(-2.35, -0.55), r(-2.75, 0.9), r(-3.7, 0.9), r(-3.8, -0.7), r(-2.7, -1.9), r(1.4, -2.3), r(px - 2.4, pz - 0.7), r(px - 0.9, pz - 1.2)]; const g = K.extrude(out.map(([x, z]) => [x, -z]), 0.9, { bevel: 0.12, bevelSeg: 1, crease: 25 }); return { arm: K.xf(g, { r: [-90, 0, 0] }), pin: K.lathe([[0, -1.4], [1.1, -1.3], [1.6, -1], [1.6, -0.6], [1, -0.5], [1, 3], [0, 3]], { seg: 20 }) }; }
export const hookLug = () => { const [x, y, z] = HOOK.at; return join(K.box(4.6, 1.1, 4.4).translate(x, y + 2.2, (Z.board + z) / 2 + 0.7), K.box(4.6, 4.4, 0.9).translate(x, y + 3.8, Z.board + 0.42)); };
/** Click: a pawl on its screw. Origin at the pivot; the nose rests in the ratchet. */
const NOSE = (() => { const dy = Q[0] - CLICK.at[0], dz = Q[1] - CLICK.at[1], d = hypot(dy, dz), r = CLICK.r - CLICK.deep * 0.45, L = 7, a = acos((L * L + d * d - r * r) / (2 * L * d)), b = atan2(dz, dy) + a; return { L, y: L * cos(b), z: L * sin(b), b, d }; })();
export function click() { const u = [cos(NOSE.b), sin(NOSE.b)], v = [-u[1], u[0]], q = (a, b) => [a * u[0] + b * v[0], a * u[1] + b * v[1]], tail = range(13, (i) => PI / 2 + i / 12 * PI).map((a) => q(2.1 * cos(a), 2.1 * sin(a))), L = NOSE.L; return slab([...tail, q(3.4, -1.3), q(L - 0.3, -0.7), q(L, 0), q(L - 1.4, 0.8), q(3.2, 1.6)], -0.75, 1.5, { bevel: 0.15, crease: 30 }); }
/** How far the click is lifted when the arbor stands at a (it falls into every gap). */
export const clickLift = (a) => { const u = ((-a / (TAU / CLICK.teeth)) % 1 + 1) % 1; return -0.085 * (u < 0.85 ? u / 0.85 : (1 - u) / 0.15); };
export const clickSpring = () => { const u = NOSE.b, [y, z] = CLICK.at, side = 1, p = (a, b) => [CLICK.x, y + a * cos(u) - b * side * sin(u), z + a * sin(u) + b * side * cos(u)]; return K.sweep([p(-5.6, 5.4), p(-3, 5), p(0.4, 3.6), p(3.4, 2.1), p(4.6, 1.75)], { shape: () => K.rrect(1.1, 0.34, 0.08, 1), seg: 24, up: [1, 0, 0] }); };
