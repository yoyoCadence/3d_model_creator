// Turned, extruded and assembled pieces of the pump set. Same frame as cast.js: origin on the shaft under the discharge nozzle, x to the motor, y up, z to the front.
import * as K from '../../kit/index.js';
import { D } from './sheet.js';
import { vaneFront } from './cast.js';
import { castFast } from './mesher.js';
const { THREE, eng, mesh, group, instances, mat4, xf, merge, lathe, TAU, RAD, range, clamp, lerp } = K;

// ---------------------------------------------------------------- makers
const area = (p) => p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * y; }, 0);
/** Closed half profile [r, a] turned about an axis; it may be listed either way round. */
export const turn = (p, o = {}, axis = 'x') => { const q = area(p) < 0 ? [...p].reverse() : p, k = q.findIndex(([r], i) => r <= Math.min(...q.map(([s]) => s)) + 1e-6 && q[(i + 1) % q.length][0] > r), s = [...q.slice(k), ...q.slice(0, k)], g = lathe([...s, s[0]], { seg: 48, ...o }); return axis === 'x' ? xf(g, { r: [0, 0, -90] }) : axis === 'z' ? xf(g, { r: [90, 0, 0] }) : g; };
export const tube = (r0, r1, a, b, o = {}, axis = 'x') => { const c = Math.min(0.8, (r1 - r0) / 4, (b - a) / 4); return turn([[r0, a], [r1 - c, a], [r1, a + c], [r1, b - c], [r1 - c, b], [r0, b]], o, axis); };
export const rod = (a, b, r, seg = 14) => { const d = b.map((v, i) => v - a[i]), L = Math.hypot(...d); return lathe([[0, 0], [r, 0], [r, L], [0, L]], { seg }).applyMatrix4(mat4({ p: a, y: d })); };
const ringAt = (n, r, a0 = 0) => range(n, (i) => { const a = a0 + i / n * TAU; return [r * Math.sin(a), r * Math.cos(a), a]; }); // [y, z] on a circle about the shaft
/** Solid between two grids of points of the same size (two skins of a vane, a strip of sheet metal): every edge stays crisp. */
export function slab(A, B) {
  const m = A.length - 1, k = A[0].length - 1, col = (G, j) => G.map((r) => r[j]);
  return K.orient(merge(K.grid(A), K.grid(B, { flip: true }), K.grid([A[0], B[0]], { flip: true }), K.grid([A[m], B[m]]), K.grid([col(A, 0), col(B, 0)]), K.grid([col(A, k), col(B, k)], { flip: true })));
}
/** Hexagon prism with broken edges, axis y from 0 to h: 60 triangles, for the hundred small nuts and heads. */
const nut = (af, h) => { const R = af / 2 / Math.cos(Math.PI / 6), c = af * 0.07; return K.soften(lathe([[0, 0], [R - c, 0], [R, c], [R, h - c], [R - c, h], [0, h]], { seg: 6 }), 25); };
const screwHead = (d, r = d * 0.8) => lathe([[0, 0], [r - 0.4, 0], [r, 0.4], [r, d * 0.9], [r - 0.5, d], [d * 0.45, d], [d * 0.45, d * 0.4], [0, d * 0.4]], { seg: 12 }); // socket head, standing on y = 0
/** Stud with visible thread on its last part only. */
const stud = (d, L, from) => { const p = [[0, 0], [d / 2 - 0.8, 0], [d / 2, 0.8], [d / 2, from]]; for (let y = from; y < L - 2; y += 2) p.push([d / 2 - 0.9, y + 0.05], [d / 2, y + 1]); p.push([d / 2 - 1, L], [0, L]); return lathe(p, { seg: 14, crease: 50 }); };
const along = (g, x, y, z, s = 1) => xf(g, { r: [0, 0, s > 0 ? -90 : 90], p: [x, y, z] });

// ---------------------------------------------------------------- impeller: open, six backward curved vanes, pump-out vanes on the back
const I = D.imp;
/** Angle of the vane at radius r, measured in the sense of rotation from its inlet: always falling, because the vane leans back from the direction it moves in. dth/dr = -1 / (r tan beta). */
export const vaneAngle = (() => { const N = 200, r0 = 14, T = [0]; const beta = (r) => (I.beta1 + (I.beta2 - I.beta1) * clamp((r - 34) / (I.r - 34))) * RAD; for (let i = 1; i <= N; i++) { const r = r0 + (I.r - r0) * (i - 0.5) / N; T.push(T[i - 1] - (I.r - r0) / N / (r * Math.tan(beta(r)))); } const at = (r) => { const u = clamp((r - r0) / (I.r - r0)) * N, i = Math.min(N - 1, Math.floor(u)); return lerp(T[i], T[i + 1], u - i); }, z = at(I.eye); return (r) => at(r) - z; })();
const SHROUD = [[6, -32], [11, -28.5], [14.5, -22], [18, -13], [24, -5.5], [32, -0.6], [44, 1.6], [70, 2.7], [I.r, I.tip[1]]];
const shroudAt = (r) => { let i = 0; while (i < SHROUD.length - 2 && r > SHROUD[i + 1][0]) i++; const [a, b] = [SHROUD[i], SHROUD[i + 1]]; return lerp(a[1], b[1], clamp((r - a[0]) / (b[0] - a[0]))); };
export function impeller(n) {
  const at = (r, th, x) => [x, r * Math.sin(th), r * Math.cos(th)], disc = turn([[0, I.nose], ...SHROUD, [I.r, I.back], [32, I.back], [27.5, 9.6], [24, 12.2], [19.3, 13], [19.3, 17], [14.6, 17], [14.6, 12.6], [9.7, 12.6], [9.7, -19.4], [0, -19.4]], { seg: n(84, 40), crease: 38 });
  const nr = n(20, 10), lead = [35.5, 19.5]; // leading edge: radius at the front and at the shroud
  const skin = (side) => range(nr + 1, (i) => { const u = i / nr; return range(4, (j) => { const v = j / 3, r = lerp(lerp(lead[0], lead[1], v), I.r - 0.15, u), t = I.t * (0.42 + 0.58 * Math.min(1, u * 5) - 0.18 * clamp((u - 0.75) * 4)) / 2, bev = Math.sin(Math.atan2(1, r * Math.abs(vaneAngle(r + 0.5) - vaneAngle(r - 0.5)))); return at(r, vaneAngle(r) + side * t / bev / r, lerp(vaneFront(r), shroudAt(r) + 0.25, v)); }); });
  const vane = slab(skin(1), skin(-1)), back = slab(...[1, -1].map((s) => range(9, (i) => { const r = lerp(33, I.r - 1, i / 8), a = -(r - 33) / 62 * 0.55 + s * 1.7 / r; return [at(r, a, I.back - 0.2), at(r, a, I.pump)]; })));
  return { disc, vanes: merge(...range(I.vanes, (k) => xf(vane.clone(), { r: [-k * 360 / I.vanes, 0, 0] }))), back: merge(...range(I.vanes, (k) => xf(back.clone(), { r: [-k * 360 / I.vanes, 0, 0] }))) };
}

// ---------------------------------------------------------------- shaft, bearings, seal
export function shaft(n) {
  const p = [[0, D.shaft[0][0]]]; D.shaft.forEach(([a, b, r], i) => { const c = 0.7; if (i === 0) { p.push([r - 1.4, a]); for (let x = a + 1.4; x < b - 4; x += 2.54) p.push([r, x], [r - 1.3, x + 1.27]); p.push([r - 1.3, b - 2], [r - 1.3, b]); } else p.push([r - c, a], [r, a + c], [r, b - (i === D.shaft.length - 1 ? 1.2 : 0)], ...(i === D.shaft.length - 1 ? [[r - 1.2, b]] : [])); }); p.push([0, D.b73.CP - D.b73.Y]); return turn(p, { seg: n(36, 18), crease: 25 });
}
/** Deep-groove ball bearing (or one row of a double-row one): rings with raceways, real balls, machined cage. x = middle of the row. */
export function bearing(n, { d, D: Do, B, ball, n: count, pcd, x }, { rows = [0], both = true } = {}) {
  const rb = ball / 2, rp = pcd / 2, seg = n(48, 24), hi = rp + rb * 0.42, lo = rp - rb * 0.42, half = B / 2, groove = (r0, s) => rows.flatMap((c) => range(7, (i) => { const a = (i / 6 - 0.5) * 2 * 1.12; return [r0 === hi ? rp + (rb + 0.06) * Math.cos(a) : rp - (rb + 0.06) * Math.cos(a), x + c + s * (rb + 0.06) * Math.sin(a)]; }));
  const outer = turn([[hi, x - half], [Do / 2 - 1, x - half], [Do / 2, x - half + 1], [Do / 2, x + half - 1], [Do / 2 - 1, x + half], [hi, x + half], ...[...groove(hi, 1)].reverse()], { seg, crease: 30 }), inner = turn([[d / 2, x - half], [lo, x - half], ...groove(lo, 1), [lo, x + half], [d / 2, x + half]], { seg, crease: 30 });
  const angle = (i) => -Math.PI / 2 + i / count * TAU, balls = rows.flatMap((c, k) => range(count, (i) => { const a = angle(i) + (k ? Math.PI / count : 0); return mat4({ p: [x + c, rp * Math.sin(a), rp * Math.cos(a)] }); }));
  const cages = rows.map((c, k) => { const s = k || !both ? 1 : -1; return merge(tube(rp - 1.6, rp + 1.6, Math.min(x + c + s * rb * 0.62, x + c + s * (rb * 0.62 + 2.6)), Math.max(x + c + s * rb * 0.62, x + c + s * (rb * 0.62 + 2.6)), { seg }), ...range(count, (i) => { const a = angle(i + 0.5) + (k ? Math.PI / count : 0); return xf(K.box(rb * 1.35, 3.2, Math.max(1.6, (TAU * rp / count - ball) * 0.62)), { p: [x + c + s * rb * 0.3, rp, 0] }).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2 - a)); })); });
  return { outer, inner, balls: { geo: K.ball(rb, n(14, 10)), at: balls }, cage: merge(...cages) };
}
const oring = (R, r, x) => xf(K.torus(R, r, { seg: 40, ring: 8 }), { r: [0, 90, 0], p: [x, 0, 0] });
export function seal(n) {
  const S = D.seal, seg = n(56, 28), o = { seg };
  const spring = (a) => { const y = 23 * Math.sin(a), z = 23 * Math.cos(a); return K.sweep(range(33, (i) => { const t = i / 32, b = t * 5 * TAU; return [lerp(38.4, 46.2, t), y + 1.9 * Math.cos(b), z + 1.9 * Math.sin(b)]; }), { r: 0.55, seg: 34, ring: 4, raw: false }); };
  return { sleeve: turn(D.sleeve, o), sleeveScrews: merge(...ringAt(3, 24.5).map(([y, z, a]) => screwHead(4).applyMatrix4(mat4({ p: [98, y * 1.06, z * 1.06], y: [0, y, z] })))),
    ring: turn(S.ring, o), collar: turn(S.collar, o), thrust: turn(S.thrust, o), springs: merge(...ringAt(8, 1, Math.PI / 2).map(([, , a]) => spring(a))), seat: turn(S.seat, o), rings: merge(oring(18.4, 1.0, 55), oring(27.9, 1.15, 70), oring(15.9, 1.35, 22)), gasket: tube(36.4, 40, 70, 70.3, o) };
}
export function gland(n) { // four slots would do; four holes and the flush tapping are what one sees
  const G = D.gland, plate = turn(G.prof, { seg: n(64, 32) }), a = G.port * RAD, dir = [0, Math.sin(a), Math.cos(a)], boss = rod(dir.map((v) => v * 50).map((v, i) => (i ? v : 79)), dir.map((v) => v * 62).map((v, i) => (i ? v : 79)), 8.5, 20);
  return { plate, boss };
}
export const glandBolts = (n) => { const G = D.gland; return ringAt(4, G.bc, Math.PI / 4).map(([y, z]) => [y, z]); };

// ---------------------------------------------------------------- bearing frame fittings
export function thrustHousing(n) { const [a, b, r] = D.frame.housing; return turn([[36.05, 243.2], [36.05, 236], [41.95, 236], [41.95, a], [r - 1, a], [r, a + 1], [r, b - 1.5], [r - 1.5, b], [24.2, b], [24.2, 284], [29, 284], [29, 273.2], [33, 273.2], [36.05, 273.2]], { seg: n(64, 32) }); }
export const isolators = (n) => { const seg = n(48, 24); return { stator: merge(turn([[18, 125.5], [24, 125.5], [24, 139], [20, 139], [20, 131], [18, 131]], { seg }), turn([[19, 285], [24.1, 285], [24.1, 292.4], [19, 292.4]], { seg })), rotor: merge(turn([[16.6, 119], [23, 119], [23, 124.8], [17.6, 124.8], [17.6, 136], [16.6, 136]], { seg }), turn([[14.1, 286], [18.5, 286], [18.5, 293], [24, 293], [24, 297], [14.1, 297]], { seg })) }; };
export function lockNut(n) { return merge(tube(15.05, 21, 273.3, 275, { seg: 32 }), turn([[15.05, 275.2], [21.5, 275.2], [22.5, 276], [22.5, 282.5], [21.5, 283.3], [15.05, 283.3]], { seg: 32 }), ...ringAt(4, 22.2).map(([y, z, a]) => xf(K.box(6, 2, 5), { p: [279.2, 22.6, 0] }).applyMatrix4(new THREE.Matrix4().makeRotationX(a)))); }
/** Oil in the sump: the shape of the chamber up to the level. */
export function oilBody() { // fills the sump's rounded box up to the level, 0.5 mm clear of the casting
  const [, , sy, sz] = D.frame.sump, y0 = sy + 8.5, R = 8.5, w = 66, d = 2 * sz - 19, ring = (y) => { const i = y - y0 < R ? R - Math.sqrt(Math.max(0, R * R - (R - (y - y0)) ** 2)) : 0; return K.rrect(w - 2 * i, d - 2 * i, Math.max(R - i, 0.8), 4).map(([x, z]) => [200.5 + x, y, z]); };
  return K.loft([0, 0.7, 2.2, 4.8, R].map((h) => ring(y0 + h)).concat([ring(D.oil)]), { n: 6, linear: true });
}
export function oiler(n) {
  const [x, z] = D.frame.oiler, seg = n(32, 18), T = (p) => xf(turn(p, { seg }, 'y'), { p: [x, 0, z] });
  return { pipe: merge(rod([x, -44, 58], [x, -44, z - 12], 6.8, 18), xf(nut(17, 8), { r: [90, 0, 0], p: [x, -44, 61] })), cup: T([[0, -52], [15, -52], [17, -50], [17, -25], [19.5, -23], [19.5, -19], [0, -19]]), glass: T([[0, -18.8], [21, -18.8], [23, -15], [23, 30], [19, 40], [9, 46], [0, 46]]), oil: T([[0, -18], [21.4, -18], [21.8, -14], [21.8, 12], [0, 12]]), cap: T([[0, 45.5], [6, 45.5], [6, 50], [0, 50]]) };
}
export function sight(n) { const x = D.frame.sight, y = D.oil, seg = n(36, 20), P = (g) => xf(g, { p: [x, y, 0] }), lens = 11.4, half = [[-lens, 0], ...range(13, (i) => { const a = Math.PI + i / 12 * Math.PI; return [lens * Math.cos(a), lens * Math.sin(a)]; })]; return { ring: P(turn([[lens, 60.2], [19, 60.2], [19, 65], [17, 66.5], [lens, 66.5]], { seg }, 'z')), back: P(turn([[0, 57], [lens + 0.6, 57], [lens + 0.6, 57.8], [0, 57.8]], { seg }, 'z')), oil: P(xf(K.extrude(half, 5), { p: [0, 0, 61] })), glass: P(turn([[0, 64], [lens, 64], [lens, 65.6], [0, 65.6]], { seg }, 'z')), dot: P(turn([[2.6, 65.7], [3.4, 65.7], [3.4, 66], [2.6, 66]], { seg: 20 }, 'z')) }; }
export function rearFoot() { const F = D.foot2, y0 = -D.b73.D, y1 = -86.2, [a, b] = F.x, h = F.h, p = [[a, y0], [b, y0], [b, y0 + h], [a + 13, y0 + h + 1], [a + 11, y0 + h + 4], [a + 11, y1 - 12], [a + 14, y1 - 9.5], [b, y1 - 9], [b, y1], [a, y1]]; return merge(K.extrude(p, F.w * 2, { bevel: 1.2, crease: 40 }), ...[-1, 1].map((s) => xf(K.extrude([[a + 11, y0 + h], [b - 18, y0 + h], [a + 11, y1 - 10]], 7), { p: [0, 0, s * 32] }))); }

// ---------------------------------------------------------------- coupling and guard
const Cp = D.coupling, XP = D.b73.CP - D.b73.Y, XM = D.motor.end;
export const JOINT = { hubP: [XP - 40, XP], packP: [XP + 0.7, XP + 6.7], spacer: [XP + 7.3, XM - 7.3], packM: [XM - 6.7, XM - 0.7], hubM: [XM, XM + 40] };
export function hub(n, bore, [a, b], s) { const f = s > 0 ? [b - 9, b] : [a, a + 9], seg = n(48, 28); return s > 0 ? turn([[bore, a], [23, a], [24, a + 1], [24, f[0] - 3], [27, f[0]], [37, f[0]], [38, f[0] + 1], [38, b - 1], [37, b], [bore, b]], { seg }) : turn([[bore, a], [37, a], [38, a + 1], [38, f[1] - 1], [37, f[1]], [27, f[1]], [24, f[1] + 3], [24, b - 1], [23, b], [bore, b]], { seg }); }
export function spacer(n) { const [a, b] = JOINT.spacer; return turn([[16.5, a], [37, a], [38, a + 1], [38, a + 7], [37, a + 8], [25, a + 8], [21, a + 12], [21, b - 12], [25, b - 8], [37, b - 8], [38, b - 7], [38, b - 1], [37, b], [16.5, b]], { seg: n(48, 28) }); }
/** Stack of thin stainless discs, waisted between the bolts: the flexible part of the coupling. */
export function discPack([a, b]) { const o = range(72, (i) => { const t = i / 72 * TAU, r = 35.4 + 2.2 * Math.cos(6 * t); return [r * Math.cos(t), r * Math.sin(t)]; }), h = K.circlePts(19, 30); return merge(...range(4, (i) => { const w = (b - a) / 4; return xf(K.extrude(o, w - 0.25, { holes: [h] }), { r: [0, 90, 0], p: [a + w * (i + 0.5), 0, 0] }); })); }
export function couplingBolts() { const out = []; for (const [a, b, c] of [[JOINT.hubP[1] - 9, JOINT.spacer[0] + 8, 0], [JOINT.spacer[1] - 8, JOINT.hubM[0] + 9, Math.PI / 6]]) for (const [y, z] of ringAt(6, 31.5, c)) { out.push(rod([a - 5.5, y, z], [b + 7, y, z], 3, 10), along(nut(10, 5), b + 0.1, y, z), along(nut(10, 4.2), a - 0.1, y, z, -1)); } return merge(...out); }
/** Coupling guard: bent sheet with slots, closed at both ends round the shafts, bolted to the baseplate. */
export function guard() {
  const G = D.guard, [x0, x1] = G.x, R = G.w, cy = G.top - R, yb = D.base.deck - D.S + 6, path = [], L1 = cy - yb, L2 = Math.PI * R, L = 2 * L1 + L2, t = 2;
  const pt = (s, off) => { const r = R - off; if (s < L1) return [yb + s, r]; if (s > L1 + L2) return [yb + L - s, -r]; const a = (s - L1) / R; return [cy + r * Math.sin(a), r * Math.cos(a)]; };
  const piece = (xa, xb, s0, s1) => { const k = Math.max(1, Math.ceil((s1 - s0) / 9)), skin = (off) => range(k + 1, (i) => { const [y, z] = pt(lerp(s0, s1, i / k), off); return [[xa, y, z], [xb, y, z]]; }); return slab(skin(0), skin(t)); };
  const slots = [[L1 - 49, L1 - 8], [L1 + 0.32 * R, L1 + 1.13 * R]], rows = [...slots, ...slots.map(([a, b]) => [L - b, L - a]).reverse()], out = [], first = x0 + 22, pitch = 18, w = 9, N = 9; let s = 0;
  for (const [a, b] of rows) { out.push(piece(x0, x1, s, a), piece(x0, first, a, b)); range(N, (i) => out.push(piece(first + i * pitch + w, i === N - 1 ? x1 : first + (i + 1) * pitch, a, b))); s = b; } out.push(piece(x0, x1, s, L)); void path;
  const half = (r) => [[-R + t, yb], [R - t, yb], ...range(17, (i) => { const a = i / 16 * Math.PI; return [(R - t) * Math.cos(a), cy + (R - t) * Math.sin(a)]; })], end = (x, r) => xf(K.extrude(half(), t, { holes: [K.circlePts(r, 28)] }), { r: [0, 90, 0], p: [x, 0, 0] });
  const feet = [-1, 1].map((q) => xf(K.box(x1 - x0 - 28, 4, 22, 1), { p: [(x0 + x1) / 2, yb + 1.8, q * (R + 9)] }));
  return { sheet: merge(...out, end(x0 + 1.1, 27), end(x1 - 1.1, 27)), feet: merge(...feet), bolts: [-1, 1].flatMap((q) => [x0 + 34, x1 - 34].map((x) => [x, yb + 4, q * (R + 11)])) };
}

// ---------------------------------------------------------------- motor: closed, fan cooled, NEMA 182T
export function motor(n) {
  const M = D.motor, seg = n(64, 36), fins = [], N = 44, base = 98; for (let i = 0; i < N; i++) { const a0 = i / N * TAU, low = Math.abs(((a0 - 1.5 * Math.PI + Math.PI * 3) % TAU) - Math.PI) < 0.62, r = low ? base + 2 : M.r, w = 0.026; fins.push(...[[-0.034, base], [-w * 0.55, r], [w * 0.55, r], [0.034, base]].map(([da, q]) => [q * Math.cos(a0 + da), q * Math.sin(a0 + da)])); }
  const X = (p) => turn(p, { seg }), body = xf(K.extrude(fins, M.cowl - 1 - 529, { crease: 25 }), { r: [0, 90, 0], p: [(M.cowl - 1 + 529) / 2, 0, 0] });
  const bell = X([[15, M.front - 3], [60, M.front - 3], [62, M.front], [92, 509], [106, 514], [110, 520], [110, 529.4], [15, 529.4]]), cowl = X([[0, M.cowl], [M.r, M.cowl], [M.r, M.back - 12], [M.r - 4, M.back - 4], [M.r - 14, M.back], ...range(5, (i) => [[88 - i * 14, M.back], [87.5 - i * 14, M.back - 4], [80 - i * 14, M.back - 4], [79.5 - i * 14, M.back]]).flat(), [0, M.back]]);
  const y0 = -M.cl, feet = [-1, 1].flatMap((s) => [xf(K.box(153, 13, 42, 3), { p: [628.6, y0 + 6.5, s * M.E] }), ...[571.5, 685.8].map((x) => xf(K.extrude([[-46, y0 + 10], [6, y0 + 10], [2, -62], [-46, -40]].map(([a, b]) => [a, b]), 12, { bevel: 1 }), { r: [0, s > 0 ? -90 : 90, 0], p: [x + 27 * (x < 600 ? 1 : -1), 0, s * (M.E + 4)] }))]);
  return { body: merge(body, bell, ...feet, xf(K.cyl(13, 6, { seg: 24 }), { p: [629, M.r - 4, 0] }), xf(K.box(96, 96, 22, 4), { p: [610, 0, -M.r + 4] })), cowl, shaft: X([[0, M.end], [M.shaft - 1, M.end], [M.shaft, M.end + 1], [M.shaft, M.sh], [15, M.sh], [15, M.sh + 6], [0, M.sh + 6]]), key: xf(K.box(38, 6.3, 6.3, 0.5), { p: [M.end + 21, M.shaft, 0] }),
    eye: merge(xf(K.torus(9, 3, { seg: 24, ring: 10 }), { p: [629, M.r + 14, 0] }), xf(K.cyl(9, 4, { seg: 20 }), { p: [629, M.r + 1, 0] })), box: merge(xf(K.extrude(K.rrect(100, 96, 6), 62, { holes: [K.rrect(88, 84, 4)] }), { p: [610, 0, -M.r - 29] }), xf(K.box(96, 92, 4), { p: [610, 0, -M.r - 5] })), lid: merge(xf(K.box(104, 100, 4, 1.4, 2), { p: [52, 0, -2] }), ...[[8, -44], [96, -44], [8, 44], [96, 44]].map(([x, y]) => xf(K.cyl(3.4, 2.4, { seg: 10 }), { r: [-90, 0, 0], p: [x, y, -4] }))), hinge: [558, 0, -M.r - 60.2],
    board: xf(K.box(76, 30, 8, 1, 1), { p: [610, 4, -M.r - 11] }), studs: [586, 610, 634], studZ: -M.r - 15, lead: merge(K.sweep([[0, -38, 6], [0, -30, -7], [0, -12, -6], [0, -5, -3]], { r: 2.8, seg: 12, ring: 8 }), xf(K.cyl(6.4, 2, { seg: 18 }), { r: [-90, 0, 0], p: [0, 4, -0.5] })), bolts: [-1, 1].flatMap((s) => M.holes.map((x) => [x, y0 + 13, s * M.E])) };
}

// ---------------------------------------------------------------- pipe work
/** Weld-neck or slip-on flange with its face at a point of the shaft plane. dir: +x, -x, +y, -y = where the hub points. */
export const flangeAt = (n, nps, type, dir, p) => xf(eng.flange({ nps, cls: 150, type, bore: type === 'so' ? eng.PIPE[nps].od - 0.2 : null, seg: n(56, 32), serrated: false }), { r: { '+x': [0, 0, -90], '-x': [0, 0, 90], '+y': [0, 0, 0], '-y': [180, 0, 0] }[dir], p });
export const pipeX = (n, nps, x0, x1, y) => xf(eng.pipe({ nps, L: x1 - x0, seg: n(48, 28) }), { r: [0, 0, -90], p: [x0, y, 0] });
export const pipeY = (n, nps, y0, y1) => xf(eng.pipe({ nps, L: y1 - y0, seg: n(40, 24) }), { p: [0, y0, 0] });
/** Reducer: rings from one pipe size to the other, middle moving from c0 to c1. axis 'x' or 'y'. */
export function reducer(n, a, b, r0, r1, w0, w1, c0 = 0, c1 = 0, axis = 'x') {
  const k = 9, seg = n(40, 28), at = (t, r, j) => { const s = K.smooth(0, 1, t), c = lerp(c0, c1, s), q = j / seg * TAU, u = lerp(a, b, t); return axis === 'x' ? [u, c + r(s) * Math.sin(q), r(s) * Math.cos(q)] : [c + r(s) * Math.cos(q), u, r(s) * Math.sin(q)]; }, skin = (r) => range(k + 1, (i) => range(seg, (j) => at(i / k, r, j))), O = skin((s) => lerp(r0, r1, s)), J = skin((s) => lerp(r0 - w0, r1 - w1, s));
  return K.orient(merge(K.grid(O, { closeV: true }), K.grid(J, { closeV: true, flip: true }), K.grid([O[0], J[0]], { closeV: true, flip: true }), K.grid([O[k], J[k]], { closeV: true })));
}
/** Nuts and studs of a flanged joint between the outer faces a and b. Lighter than the kit's bolting (3,700 triangles a stud): thread only on the ends that show. */
export function joint(nps, a, b, axis, y, m) {
  const d = eng.flangeDim(nps, 150), h = d.bolt, L = b - a + 2 * h + 8, af = eng.PLUG_AF[h] ?? h * 1.75, end = (y0, y1) => range(Math.floor((y1 - y0) / 2.6), (i) => [[h / 2 - 1, y0 + i * 2.6 + 0.1], [h / 2, y0 + i * 2.6 + 1.3]]).flat();
  const one = merge(lathe([[0, -L / 2], [h / 2 - 1.2, -L / 2], ...end(-L / 2 + 0.5, -L / 2 + 5), [h / 2, -L / 2 + 6], [h / 2, L / 2 - 6], ...end(L / 2 - 5.5, L / 2 - 1), [h / 2 - 1.2, L / 2], [0, L / 2]], { seg: 12, crease: 50 }), xf(nut(af, h), { p: [0, (b - a) / 2 + 0.15, 0] }), xf(nut(af, h), { p: [0, (a - b) / 2 - h - 0.15, 0], r: [0, 17, 0] }));
  const g = group(instances(one, m, range(d.n, (i) => { const t = (i + 0.5) / d.n * TAU; return mat4({ p: [d.bc / 2 * Math.cos(t), 0, d.bc / 2 * Math.sin(t)], r: [0, -t / RAD + i * 23, 0] }); }), 'Studs')), c = (a + b) / 2; if (axis === 'x') { g.rotation.z = -Math.PI / 2; g.position.set(c, y, 0); } else g.position.set(0, c, 0); return g;
}
export function butterfly(n) {
  const [x1, x0] = D.pipe.suction.valve, seg = n(56, 32), X = (x0 + x1) / 2, L = D.lever;
  const body = xf(turn([[52, x0], [84, x0], [88, x0 + 4], [88, x1 - 4], [84, x1], [52, x1]], { seg }), { p: [0, L.y, 0] }), liner = xf(turn([[50.4, x0 + 0.1], [51.9, x0 + 0.1], [51.9, x1 - 0.1], [50.4, x1 - 0.1]], { seg }), { p: [0, L.y, 0] });
  const neck = merge(xf(K.cyl(17, 44, { seg: 28 }), { r: [90, 0, 0], p: [X, L.y, 84] }), xf(K.extrude(K.roundPoly([[-42, -26], [42, -26], [42, 14], [0, 54], [-42, 14]].map(([a, b]) => [-a, b]), 6), 8, { bevel: 1, holes: [K.circlePts(10, 20)] }), { p: [X, L.y, 134] }));
  const teeth = merge(...range(10, (i) => { const a = -(i / 9 * 90) * RAD; return xf(K.box(3, 7, 3, 0.6, 1), { r: [0, 0, 0] }).applyMatrix4(new THREE.Matrix4().makeTranslation(X, L.y, 139.5).multiply(new THREE.Matrix4().makeRotationZ(-a)).multiply(new THREE.Matrix4().makeTranslation(0, 34, 0))); }));
  return { body, liner, neck, teeth, X, disc: merge(xf(K.surface((u, v) => { const r = 49.8 * Math.sin(u * Math.PI / 2 * 1), a = v * TAU, h = 4 + 5 * Math.cos(u * Math.PI / 2) ** 0.8; return [h, r * Math.cos(a), r * Math.sin(a)]; }, 9, n(40, 24), { closeV: true, flip: false }), {}), xf(K.surface((u, v) => { const r = 49.8 * Math.sin(u * Math.PI / 2), a = v * TAU, h = 4 + 5 * Math.cos(u * Math.PI / 2) ** 0.8; return [-h, r * Math.cos(a), r * Math.sin(a)]; }, 9, n(40, 24), { closeV: true, flip: true }), {}), xf(lathe([[49.8, -4], [49.8, 4]], { seg: n(40, 24) }), { r: [0, 0, 90] })), stem: rod([0, 0, -80], [0, 0, L.z + 5], 7, 18),
    lever: merge(xf(K.box(26, 34, 12, 4), { p: [0, 2, L.z] }), xf(K.box(13, L.L - 90, 7, 2), { p: [0, (L.L - 90) / 2 + 12, L.z] }), xf(K.box(5, 34, 4, 1), { p: [0, 30, L.z - 7] })), grip: xf(K.box(22, 92, 19, 8, 4), { p: [0, L.L - 46, L.z] }) };
}
export function wafer(n) { const [a, b] = D.pipe.discharge.check, seg = n(44, 26), half = (s) => { const o = [...range(17, (i) => { const t = -Math.PI / 2 + i / 16 * Math.PI; return [s * 25.4 * Math.cos(t), 25.4 * Math.sin(t)]; })]; return xf(K.extrude(s > 0 ? o : o.reverse(), 4, { bevel: 0.6 }), { r: [-90, 0, 0] }); }; return { body: turn([[27, a], [50, a], [52, a + 2], [52, b - 2], [50, b], [27, b], [27, a + 13], [24.6, a + 9], [24.6, a + 5]], { seg }, 'y'), right: half(1), left: half(-1), pin: rod([0, 0, -26], [0, 0, 26], 2.4), y: a + 15.5 }; }
export function globe(n, fine) {
  const [a, b] = D.pipe.discharge.globe, c = (a + b) / 2, F = D.F2, s = K.sdf, cyl = (r, y0, y1) => (p) => Math.max(Math.hypot(p[0], p[2]) - r, y0 - p[1], p[1] - y1);
  const f = s.blend(5, s.blend(20, s.ellipsoid([0, c, 0], [62, 68, 54]), cyl(39, a + 6, b - 6), (p) => Math.max(Math.hypot(p[0], p[1] - c) - 44, 10 - p[2], p[2] - 71)), cyl(F.od / 2, a, a + 17), cyl(F.od / 2, b - 17, b), (p) => Math.max(Math.hypot(p[0], p[1] - c) - 48, 56 - p[2], p[2] - 71)), solid = (p) => Math.max(f(p), a - p[1], p[1] - b, p[2] - 71, 26 - Math.hypot(p[0], p[2]) - (p[1] > a + 24 && p[1] < b - 24 ? 100 : 0));
  const Z = (p, o = {}) => xf(turn(p, { seg: n(40, 24), ...o }, 'z'), { p: [0, c, 0] }), z1 = D.wheel.z;
  const bonnet = merge(Z([[0, 71.4], [47, 71.4], [48, 72.4], [48, 87], [46.5, 88.5], [30, 88.5], [25, 94], [22, 112], [22, 118], [0, 118]]), ...[-1, 1].map((q) => K.sweep([[0, c + q * 19, 114], [0, c + q * 24, 132], [0, c + q * 23, 170], [0, c + q * 17, 207]], { r: 5.6, seg: 14, ring: 10 })), Z([[7.2, 204], [20, 204], [21, 206], [21, 220], [20, 222], [7.2, 222]]));
  const gland = merge(xf(K.extrude(K.superellipse(30, 14, 2.4, 28), 7, { bevel: 1, holes: [K.circlePts(7, 20)] }), { p: [0, c, 129] }), ...[-1, 1].map((q) => rod([q * 22, c, 118], [q * 22, c, 141], 3.4, 10)), ...[-1, 1].map((q) => xf(nut(11, 6), { r: [90, 0, 0], p: [q * 22, c, 132.6] })));
  const rim = xf(K.torus(D.wheel.r - 8, 8, { seg: n(60, 32), ring: n(12, 8) }), {}), spokes = range(5, (i) => { const t = (90 + i * 72) * RAD; return K.sweep([[14 * Math.cos(t), 14 * Math.sin(t), -4], [50 * Math.cos(t), 50 * Math.sin(t), -9], [88 * Math.cos(t), 88 * Math.sin(t), 0]], { r: 5.2, seg: 10, ring: 8, shape: (u, r) => K.superellipse(r * 1.35, r * 0.8, 2.2, 10) }); }), wheel = merge(rim, ...spokes, turn([[7, -40], [15, -40], [17, -38], [17, -12], [24, -10], [24, 5], [22, 7], [7, 7]], { seg: 28 }, 'z'));
  const top = merge(rod([0, 0, 118 - z1], [0, 0, 12], 6.4, 16), xf(nut(18, 8), { r: [90, 0, 0], p: [0, 0, 7.2] }));
  return { body: castFast(solid, [[-80, 80], [a - 3, b + 3], [-80, 75]], 6.2 * fine), bonnet, gland, wheel, top, c, bolts: range(8, (i) => { const t = (i + 0.5) / 8 * TAU; return [40 * Math.cos(t), c + 40 * Math.sin(t), 88.6]; }) };
}
/** Half-inch ball valve on a line along x, middle at the origin, lever on top. */
export function ballValve(n, L = 40) { const seg = n(28, 18); return { body: merge(turn([[4, -L / 2], [10, -L / 2], [11, -L / 2 + 6], [13.4, -8], [13.4, 8], [11, L / 2 - 6], [10, L / 2], [4, L / 2]], { seg }), along(nut(22, 7), -L / 2 - 0.2, 0, 0), along(nut(22, 7), L / 2 - 6.8, 0, 0), xf(K.cyl(6.5, 21, { seg: 20 }), {})), lever: merge(xf(K.box(56, 3, 13, 1.2), { p: [-21, 23, 0] }), xf(K.box(38, 7, 14, 3), { p: [-32, 23, 0] })), nut: xf(nut(8, 4), { p: [0, 24.6, 0] }) }; }
/** 100 mm process gauge facing +z, middle of the dial at the origin. */
export function gauge(n, { zf, lo, hi, step, minor, unit, red = null }) {
  const R = D.gauge.r, seg = n(56, 32), cs = turn([[0, -zf / 2 - 6], [R - 4, -zf / 2 - 6], [R - 2, -zf / 2 - 3], [R - 2, zf - 8], [R, zf - 7], [R, zf - 1], [R - 1.5, zf], [R - 5, zf], [R - 5, zf - 4], [0, zf - 4]], { seg }, 'z');
  const face = K.canvas(512, 512, (g) => { const c = 256, at = (v) => (225 - (v - lo) / (hi - lo) * 270) * RAD; g.fillStyle = '#fbfbf6'; g.fillRect(0, 0, 512, 512); g.strokeStyle = g.fillStyle = '#14181b'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (red) { g.strokeStyle = '#c8281e'; g.lineWidth = 9; g.beginPath(); g.arc(c, c, 206, -at(red[0]), -at(red[1])); g.stroke(); } g.strokeStyle = '#14181b'; const N = Math.round((hi - lo) / minor), big = Math.round(step / minor);
    for (let i = 0; i <= N; i++) { const a = at(lo + i * minor), k = i % big === 0; g.lineWidth = k ? 7 : 3; g.beginPath(); g.moveTo(c + 214 * Math.cos(a), c - 214 * Math.sin(a)); g.lineTo(c + (k ? 178 : 194) * Math.cos(a), c - (k ? 178 : 194) * Math.sin(a)); g.stroke(); if (k) { g.font = '700 42px Arial'; const v = Math.round((lo + i * minor) * 100) / 100; g.fillText(String(v).replace('-', '−'), c + 142 * Math.cos(a), c - 142 * Math.sin(a)); } }
    g.font = '700 40px Arial'; g.fillText(unit, c, c + 98); g.font = '400 24px Arial'; g.fillText('CL 1.6', c, c + 142); });
  const needle = merge(xf(K.extrude([[-13, -2.6], [-13, 2.6], [R - 13, 0.6], [R - 13, -0.6]], 0.9), { p: [0, 0, zf - 2.6] }), xf(K.cyl(3.6, 1.6, { seg: 20 }), { r: [90, 0, 0], p: [0, 0, zf - 2.8] })); const N = group();
  return { case: cs, face, needle, N, angle: (v) => (225 - clamp((v - lo) / (hi - lo), -0.02, 1.02) * 270) * RAD, stem: merge(rod([0, -R - 14, 0], [0, -R + 3, 0], 6, 14), xf(nut(17, 9), { p: [0, -R - 16, 0] })), glass: xf(K.cyl(R - 5.2, 1.2, { seg }), { r: [90, 0, 0], p: [0, 0, zf - 1.5] }) };
}
export const needleValve = (y0, y1) => merge(rod([0, y0, 0], [0, y1, 0], 6.5, 16), xf(K.box(26, 22, 26, 3), { p: [0, (y0 + y1) / 2 - 6, 0] }), rod([0, (y0 + y1) / 2 - 6, 13], [0, (y0 + y1) / 2 - 6, 30], 4, 12), rod([-11, (y0 + y1) / 2 - 6, 28], [11, (y0 + y1) / 2 - 6, 28], 2, 8), xf(nut(17, 7), { p: [0, y0 + 1, 0] }), xf(nut(17, 7), { p: [0, y1 - 8, 0] }));
export const small = { stud, nut, screwHead, along, ringAt };
