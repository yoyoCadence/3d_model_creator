// Shapes the kit does not have: pipe wall with openings, drilled blind flange, valve castings and trim, float, flags, springs.
import * as K from '../../kit/index.js';
import { D } from './dims.js';
import { MAGNET } from './physics.js';
const { THREE, TAU, RAD, range, grid, lathe, merge, xf, clamp } = K;

/** Colour a solid shows where the section plane goes through it. */
export const cut = (o, color) => { o.traverse((q) => { if (q.isMesh) q.userData.cut = color; }); return o; };
/** Turns every triangle so that it looks along want(p), and uses that direction as the normal. */
export function facing(g, want) {
  const p = g.attributes.position, n = g.attributes.normal, i = g.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), at = (k) => [p.getX(k), p.getY(k), p.getZ(k)];
  for (let k = 0; k < i.length; k += 3) { const [q, r, s] = [at(i[k]), at(i[k + 1]), at(i[k + 2])], w = want(q.map((v, d) => (v + r[d] + s[d]) / 3)); a.set(...q); b.set(...r).sub(a); c.set(...s).sub(a); b.cross(c); if (b.x * w[0] + b.y * w[1] + b.z * w[2] < 0) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]; }
  for (let k = 0; k < p.count; k++) { const w = want(at(k)), l = Math.hypot(...w) || 1; n.setXYZ(k, w[0] / l, w[1] / l, w[2] / l); } return g;
}

/**
 * Wall of an upright pipe (axis y) as a closed solid, with round holes and a rectangular opening. Angles in degrees from +z towards +x.
 *   r0, r1 inner and outer radius · y0, y1 ends · from, to: the part of the circle that is there (default all of it)
 *   holes: [{ az, y, r, half: [degrees, mm] }] — `half` is the patch of the grid the hole is worked into; it must lie on the grid lines
 *   window: { az: [a, b], y: [c, d] }
 * Returns { wall, edges }: edges are the cut faces of the window (and of from/to), to be painted on their own.
 */
export function pipeWall({ r0, r1, y0, y1, from = -180, to = 180, step = 6, holes = [], window: win = null, rows = 40 }) {
  const full = to - from >= 360, az = new Set(range(Math.round((to - from) / step) + 1, (i) => from + (to - from) * i / Math.round((to - from) / step))), ys = new Set([y0, y1]);
  for (const h of holes) for (let k = -(h.sub ?? 4); k <= (h.sub ?? 4); k++) { ys.add(h.y + h.half[1] * k / (h.sub ?? 4)); az.add(h.az + h.half[0] * k / (h.sub ?? 4)); } // grid lines through the patch: they are the corners of the hole if (win) { win.y.forEach((y) => ys.add(y)); win.az.forEach((a) => az.add(a)); }
  const A = [...az].sort((a, b) => a - b), Y0 = [...ys].sort((a, b) => a - b), Y = Y0.flatMap((y, i) => (i < Y0.length - 1 ? range(Math.max(1, Math.round((Y0[i + 1] - y) / rows)), (k, n) => y + (Y0[i + 1] - y) * k / n) : [y]));
  const P = (r, a, y) => [r * Math.sin(a * RAD), y, r * Math.cos(a * RAD)], out = ([x, , z]) => [x, 0, z], inw = ([x, , z]) => [-x, 0, -z], near = (a, h) => { let d = a - h.az; d -= 360 * Math.round(d / 360); return d; };
  const gone = (a, y) => holes.some((h) => Math.abs(near(a, h)) < h.half[0] && Math.abs(y - h.y) < h.half[1]) || (win && a > win.az[0] && a < win.az[1] && y > win.y[0] && y < win.y[1]);
  const quads = (r) => { const pos = [], idx = [], id = new Map(), v = (i, j) => { const k = i * 9999 + j; if (!id.has(k)) { id.set(k, pos.length / 3); pos.push(...P(r, A[i], Y[j])); } return id.get(k); }; for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < Y.length - 1; j++) if (!gone((A[i] + A[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2)) { const [a, b, c, d] = [v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)]; idx.push(a, b, c, a, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(range(pos.length / 3 * 2, (k) => (k % 2 ? pos[(k >> 1) * 3 + 1] / 100 : Math.atan2(pos[(k >> 1) * 3], pos[(k >> 1) * 3 + 2]) * r1 / 100)), 2)); g.setIndex(idx); return g; };
  const wall = [facing(quads(r1), out), facing(quads(r0), inw)], edges = [];
  // round each hole: rays from the rim to the grid nodes of its patch
  for (const h of holes) {
    const inA = A.filter((a) => Math.abs(near(a, h)) <= h.half[0] + 1e-6).sort((a, b) => near(a, h) - near(b, h)).filter((a, i, l) => !i || near(a, h) - near(l[i - 1], h) > 1e-6), inY = Y.filter((y) => Math.abs(y - h.y) <= h.half[1] + 1e-6), last = (l) => l[l.length - 1];
    const loop = [...inA.slice(0, -1).map((a) => [a, inY[0]]), ...inY.slice(0, -1).map((y) => [last(inA), y]), ...inA.slice(1).reverse().map((a) => [a, last(inY)]), ...inY.slice(1).reverse().map((y) => [inA[0], y])], dir = loop.map(([a, y]) => Math.atan2(y - h.y, near(a, h) * RAD * r1));
    const ring = (r, k) => loop.map(([a, y], j) => { const t = k ** 1.25, q = Math.asin(clamp(h.r * Math.cos(dir[j]) / r, -1, 1)) / RAD; return P(r, h.az + q + (near(a, h) - q) * t, h.y + h.r * Math.sin(dir[j]) + (y - h.y - h.r * Math.sin(dir[j])) * t); });
    for (const [r, w] of [[r1, out], [r0, inw]]) wall.push(facing(grid(range(h.rings ?? 6, (k, q) => ring(r, k / (q - 1))), { closeV: true }), w));
    const c = P(1, h.az, 0), s = [c[2], 0, -c[0]]; wall.push(facing(grid([ring(r0, 0), ring(r1, 0)], { closeV: true }), (p) => { const u = p[0] * s[0] + p[2] * s[2]; return [-u * s[0], h.y - p[1], -u * s[2]]; }));
  }
  const band = (a, b, w, to2 = edges) => to2.push(facing(grid([a, b]), w)), arc = (a, b) => A.filter((q) => q >= a - 1e-6 && q <= b + 1e-6);
  const side = (a, c, d, s) => band([P(r0, a, c), P(r0, a, d)], [P(r1, a, c), P(r1, a, d)], () => [s * Math.cos(a * RAD), 0, -s * Math.sin(a * RAD)]);
  if (win) { side(win.az[0], ...win.y, 1); side(win.az[1], ...win.y, -1); for (const [y, s] of [[win.y[0], 1], [win.y[1], -1]]) band(arc(...win.az).map((a) => P(r0, a, y)), arc(...win.az).map((a) => P(r1, a, y)), () => [0, s, 0]); }
  if (!full) { side(from, y0, y1, -1); side(to, y0, y1, 1); }
  for (const [y, s] of [[y0, -1], [y1, 1]]) band(A.map((a) => P(r0, a, y)), A.map((a) => P(r1, a, y)), () => [0, s, 0], full ? wall : edges);
  return { wall: merge(...wall), edges: edges.length ? merge(...edges) : null };
}
/** Fillet weld round a branch of radius rb where it meets a pipe of radius r1 (branch axis = the direction az, at height y). */
export const saddleWeld = (r1, rb, az, y, leg = 3.4) => K.sweep(range(36, (i) => { const a = TAU * i / 36, u = (rb + leg * 0.35) * Math.cos(a), v = (rb + leg * 0.35) * Math.sin(a), n = Math.sqrt(r1 * r1 - u * u) + leg * 0.1, s = Math.sin(az * RAD), c = Math.cos(az * RAD); return [n * s + u * c, y + v, n * c - u * s]; }), { closed: true, raw: true, r: leg * 0.62, ring: 6 });

/** Blind flange lying flat, sealing face at y = 0 looking down, back at y = t. ports: [{ z, r }] drilled through; serrated only where the gasket sits. */
export function portedBlind(nps, cls, ports, seg = 72) {
  const d = K.eng.flangeDim(nps, cls), T = d.t, a0 = (i) => (i + 0.5) / d.n * TAU, bolts = range(d.n, (i) => K.circlePts(d.hole / 2, 18, d.bc / 2 * Math.cos(a0(i)), d.bc / 2 * Math.sin(a0(i)))), ri = 56, ro = d.od / 2 - 1.2, taps = (s) => ports.map((p) => K.circlePts(p.r, 32, 0, s * p.z));
  const n = 6, face = [[ri, 0], ...range(n, (i) => { const r = ri + 1.5 + (d.rf / 2 - ri - 4) * i / n; return [[r, 0], [r + 0.8, 0.45]]; }).flat(), [d.rf / 2 - 1, 0], [d.rf / 2, 0.6], [d.rf / 2, 2]];
  const lay = (g, y, up) => xf(g, { r: [up ? -90 : 90, 0, 0], p: [0, y, 0] });
  return merge(lathe(face, { seg, crease: 20 }), lay(K.flat(K.circlePts(ri, seg), taps(1)), 0, false), lay(K.flat(K.circlePts(ro, seg), [...bolts, K.circlePts(d.rf / 2, seg)]), 2, false), lathe([[ro, 2], [d.od / 2, 3.2], [d.od / 2, T - 1.2], [ro, T]], { seg }), lay(K.flat(K.circlePts(ro, seg), [...bolts, ...taps(-1)]), T, true),
    ...bolts.map((_, i) => xf(lathe([[d.hole / 2, T], [d.hole / 2, 2]], { seg: 18 }), { p: [d.bc / 2 * Math.cos(a0(i)), 0, d.bc / 2 * Math.sin(a0(i))] })), ...ports.map((p) => xf(lathe([[p.r, T], [p.r, 0]], { seg: 32 }), { p: [0, 0, p.z] })));
}
export const gasketRing = (r0, r1, t, seg = 64) => lathe([[r0, 0], [r1, 0], [r1, t], [r0, t], [r0, 0]], { seg });

// ---------------------------------------------------------------- valves: turned about the flow line, neck and fillet added on top, so every machined edge is exact
/** Trim sizes of the DN 25 valve; the DN 15 valve uses the same trim at 0.47 of the size. Flow along z, stem up. */
export const T = { ball: 22.5, bore: 12.5, cavity: 24.5, seat: [13, 24], pocket: 20.2, split: 16.2, stem: 7, box: 11.5, boxAt: [36, 53], neck: 13.5 };
/** Body screws: turned away from the flange studs (45°) and from the stem (90°). */
export const SCREW = [20, 160, 200, 340].map((a) => [37.5 * Math.cos(a * RAD), 37.5 * Math.sin(a * RAD)]);
const HALF = D.valve.ff / 2, alongZ = (g) => xf(g, { r: [90, 0, 0] });
/** End flange of a valve, sealing face at y = 0 looking down, plate up to t: raised face, four stud holes. The hub is part of the body profile, from radius r0 inwards. */
function endPlate(r0, seg) {
  const d = K.eng.flangeDim(1, 150), t = d.t, ro = d.od / 2 - 1, a0 = (i) => (i + 0.5) / d.n * TAU, holes = range(d.n, (i) => K.circlePts(d.hole / 2, 16, d.bc / 2 * Math.cos(a0(i)), d.bc / 2 * Math.sin(a0(i)))), lay = (g, y, up) => xf(g, { r: [up ? -90 : 90, 0, 0], p: [0, y, 0] });
  return merge(lathe([[T.bore, 0], [d.rf / 2 - 0.6, 0], [d.rf / 2, 0.6], [d.rf / 2, 2]], { seg }), lay(K.flat(K.circlePts(ro, seg), [...holes, K.circlePts(d.rf / 2, seg)]), 2, false), lathe([[ro, 2], [d.od / 2, 3], [d.od / 2, t - 1], [ro, t]], { seg }), lay(K.flat(K.circlePts(ro, seg), [...holes, K.circlePts(r0, seg)]), t, true), ...holes.map((_, i) => xf(lathe([[d.hole / 2, t], [d.hole / 2, 2]], { seg: 16 }), { p: [d.bc / 2 * Math.cos(a0(i)), 0, d.bc / 2 * Math.sin(a0(i))] })));
}
/** Concave fillet between a round neck (axis y, radius r) and a barrel (axis z or, turned, y) of radius R; size k. */
export const fillet = (r, R, k, seg) => grid(range(6, (i) => { const t = i / 5, u = 1 - t; return range(seg, (j) => { const a = TAU * j / seg, at = (q) => { const x = q * Math.cos(a); return [x, Math.sqrt(R * R - x * x), q * Math.sin(a)]; }, A = at(r - 0.05), C = at(r + k), E = [A[0], A[1] + k, A[2]]; return [0, 1, 2].map((s) => u * u * E[s] + 2 * u * t * A[s] + t * t * C[s] - (s === 1 ? t * 0.05 : 0)); }); }), { closeV: true, flip: true });
/** Neck with the stem hole and the packing box: from inside the barrel wall to the gland. */
const neck = (from, seg) => lathe([[T.stem + 0.3, from], [T.neck, from], [T.neck, T.boxAt[1] - 7], [T.neck + 3.4, T.boxAt[1] - 5.6], [T.neck + 4, T.boxAt[1] - 4.6], [T.neck + 4, T.boxAt[1] - 0.8], [T.neck + 3.2, T.boxAt[1]], [T.box, T.boxAt[1]], [T.box, T.boxAt[0]], [T.stem + 0.3, T.boxAt[0]], [T.stem + 0.3, 29], [9.8, 29], [9.8, from + 0.01]], { seg });
/** Body of the split-body ball valve: flanged end at −z, cavity open at the split. */
export function valveBody(n) {
  const seg = n(56, 28), s = T.split, h = HALF, t = 14.2; // profiles along y, laid along z afterwards
  const skin = lathe([[24, -h + t], [21.6, -h + t + 0.8], [20.5, -h + t + 3], [20.5, -39], [21.6, -36], [24.4, -33.4], [32.6, -30], [34.6, -28.4], [35, -26], [35, 0.6], [35.8, 3.6], [38, 4.6], [43.4, 4.6], [44.5, 5.7], [44.5, s - 0.8], [43.7, s], [T.cavity, s]], { seg }), core = lathe([[T.cavity, s], [T.cavity, -13], [T.pocket, -13], [T.pocket, -T.seat[1] - 0.1], [T.bore, -T.seat[1] - 0.1], [T.bore, -h]], { seg });
  return merge(alongZ(merge(skin, core, xf(endPlate(24, seg), { p: [0, -h, 0] }))), neck(T.cavity + 0.6, n(40, 20)), fillet(T.neck, 35, 4, n(40, 20)));
}
/** The other half: tail piece with the second flange, its spigot carries the second seat. */
export function valveTail(n) {
  const seg = n(56, 28), s = T.split + 0.2, h = HALF, t = 14.2;
  const skin = lathe([[T.pocket, T.seat[0] + 0.4], [T.cavity - 0.3, T.seat[0] + 0.4], [T.cavity - 0.3, s], [43.7, s], [44.5, s + 0.8], [44.5, s + 10], [43.5, s + 11], [31, s + 11], [28, s + 12.4], [22, s + 17], [20.5, s + 20], [20.5, h - t - 3], [21.6, h - t - 0.8], [24, h - t]], { seg }), core = lathe([[T.bore, h], [T.bore, T.seat[1] + 0.1], [T.pocket, T.seat[1] + 0.1], [T.pocket, T.seat[0] + 0.4]], { seg });
  return merge(alongZ(merge(skin, core)), xf(endPlate(24, seg), { r: [-90, 0, 0], p: [0, 0, h] }));
}
/** Ball with its bore along z and, with slot, the groove for the stem's tang across the top: rings of the lathe at both walls of the groove, everything between them pressed down to its floor. */
export function ball(n, slot = false) {
  const e = Math.sqrt(T.ball ** 2 - T.bore ** 2), a = Math.asin(T.bore / T.ball), seg = n(slot ? 48 : 36, 20), on = (y) => [Math.sqrt(T.ball ** 2 - y * y), y], arc = range(19, (i) => { const q = a + (Math.PI - 2 * a) * i / 18; return -T.ball * Math.cos(q); }), wall = 3.35;
  const rows = slot ? [...arc.filter((y) => y < -wall - 0.5), -wall - 0.01, -wall, 0, wall, wall + 0.01, ...arc.filter((y) => y > wall + 0.5)] : arc, g = alongZ(lathe([[T.bore, e], [T.bore, -e], ...rows.slice(1, -1).map(on), [T.bore, e]], { seg }));
  return slot ? K.warp(g, ([x, y, z]) => [x, Math.abs(z) <= wall + 0.001 && y > 17.4 ? 17.4 : y, z], 30) : g;
}
/** Seat ring, axis z, for the +z side: 0.4 mm off the ball, because the facets of the two meshes must not cross (a section shows that as specks). */
export const seat = () => { const R = T.ball + 0.4, on = (r) => Math.sqrt(R * R - r * r); return xf(lathe([[18.6, on(18.6)], [T.pocket - 0.15, on(18.6) - 0.1], [T.pocket - 0.15, T.seat[1]], [T.bore + 0.3, T.seat[1]], [T.bore + 0.3, on(T.bore + 0.5)], ...range(5, (i) => { const r = T.bore + 0.5 + (18.6 - T.bore - 0.5) * (i + 0) / 4; return [r, on(r)]; })], { seg: 40 }), { r: [90, 0, 0] }); };
/** Stem: tang in the ball's slot, shoulder that cannot be blown out, thread for the lever nut. */
export const stem = () => merge(xf(K.box(15, 6.4, 6, 0.4), { p: [0, 20.7, 0] }), lathe([[0, 24], [9.6, 24], [9.6, 27.6], [T.stem, 27.9], [T.stem, 71], [T.stem - 0.8, 72], [T.stem - 1.2, 80], [T.stem - 2, 81], [0, 81]], { seg: 28 }));
/** Packing, gland and disc springs, as separate closed rings: { soft, hard }. */
export const packing = () => { const [a] = T.boxAt, r = T.stem + 0.15, R = T.box - 0.15; return { soft: merge(...range(3, (i) => lathe([[r, a + 0.2 + i * 3.6], [R, a + 0.2 + i * 3.6 + 0.8], [R, a + 3.6 + i * 3.6], [r, a + 3 + i * 3.6], [r, a + 0.2 + i * 3.6]], { seg: 28 })), lathe([[r, 28], [9.6, 28], [9.6, 28.9], [r, 28.9], [r, 28]], { seg: 28 })), hard: merge(lathe([[r, 47.2], [R, 47.2], [R, 55.2], [r, 55.2], [r, 47.2]], { seg: 28 }), ...[0, 1].map((i) => lathe(i ? [[r, 57.6], [R + 1, 58.6], [R + 1, 59.7], [r, 58.7], [r, 57.6]] : [[r, 56.6], [R + 1, 55.6], [R + 1, 56.7], [r, 57.5], [r, 56.6]], { seg: 28 }))) }; };
/** Body of the DN 15 threaded valve: flow along y, stem towards +z, hexagon ends with female thread. */
export function smallBody(n) {
  const k = 0.47, seg = n(32, 18), tube = lathe([[10.4, -20], [13.6, -20], [15, -18.6], [15.5, -17], [15.5, 17], [15, 18.6], [13.6, 20], [10.4, 20]], { seg }), core = lathe([[10.4, 20], [10.4, 17.5], [5.9, 17.5], [5.9, 11.4], [T.cavity * k, 11.4], [T.cavity * k, -11.4], [5.9, -11.4], [5.9, -17.5], [10.4, -17.5], [10.4, -20]], { seg });
  const hex = (y) => xf(K.eng.hexNut(30, 13.6, 20.8, { seg: 24 }), { p: [0, y, 0] }), top = merge(neck(T.cavity + 0.6, seg), fillet(T.neck, 15.5 / k, 3, seg)); return merge(tube, core, hex(-33), hex(19.4), xf(top, { r: [90, 0, 0], s: k }));
}

// ---------------------------------------------------------------- float, spring, flags
/** Hollow float, bottom at y = 0: shell, ring of bar magnets between two carrier rings. Three geometries. */
export function floatParts(n) {
  const { r, L, wall, end } = D.float, dish = (R, e, y, s) => range(9, (i) => { const a = i / 8 * Math.PI / 2; return [R * Math.sin(a) ** 0.62, y - s * e * Math.cos(a)]; }), low = dish(r, end, end, 1), high = dish(r, end, L - end, -1).reverse(), R = r - wall, e = end - wall;
  const seam = (y) => [[r, y - 1.4], [r + 0.35, y - 0.7], [r + 0.35, y + 0.7], [r, y + 1.4]];
  const shell = merge(lathe([...low, ...seam(end + 12), ...seam(L - end - 12), ...high], { seg: n(60, 28), crease: 40 }), lathe([...dish(R, e, end, 1), ...dish(R, e, L - end, -1).reverse()].reverse(), { seg: n(48, 24), crease: 40 }));
  const m = D.magnet, bars = merge(...range(m.n, (i) => xf(K.cyl(m.r, m.L, { seg: 14, bevel: 0.5 }), { p: [m.ring * Math.cos((i + 0.5) / m.n * TAU), MAGNET - m.L / 2, m.ring * Math.sin((i + 0.5) / m.n * TAU)] })));
  const plate = (y) => lathe([[m.ring - 7, y], [R - 0.2, y], [R - 0.2, y + 2.5], [m.ring - 7, y + 2.5], [m.ring - 7, y]], { seg: 48 }); return { shell, bars, carrier: merge(plate(MAGNET - m.L / 2 - 2.6), plate(MAGNET + m.L / 2 + 0.1)) };
}
/** Compression spring with closed ends, axis y from 0 to H. */
export const spring = (R, wire, H, turns, seg) => { const N = seg ?? turns * 22; return K.sweep(range(N + 1, (i) => { const t = i / N, a = t * turns * TAU, end = 1.1 / turns, s = clamp((t - end) / (1 - 2 * end)); return [R * Math.cos(a), wire + (H - 2 * wire) * s + (t < end ? wire * 0.0 : 0), R * Math.sin(a)]; }), { r: wire, raw: true, ring: 8 }); };
/** One flag: flat plate turning about x, white on the +z side and red on the −z side (vertex colours), with its pivot pins. */
export function flagPlate(white, red) {
  const { w, h, t } = D.flag, g = K.extrude(K.rrect(w, h, 0.9, 2), t, { bevel: 0.35, bevelSeg: 1 }), pins = merge(...[-1, 1].map((s) => xf(K.cyl(0.8, 3, { seg: 8 }), { r: [0, 0, 90], p: [s * (w / 2 + 1.4) + 1.5, 0, 0] })));
  K.tint(g, ([, , z]) => (z > 0 ? white : red)); K.tint(pins, () => '#8d969e'); return merge(g, pins);
}
/** Curved label: a patch of a cylinder with its own 0…1 texture coordinates; az in degrees from +z towards +x, read from outside. */
export function patch(r, az0, az1, y0, y1, seg = 16) {
  const pos = [], nor = [], uv = [], idx = []; for (let i = 0; i <= seg; i++) for (const j of [0, 1]) { const a = (az0 + (az1 - az0) * i / seg) * RAD; pos.push(r * Math.sin(a), j ? y1 : y0, r * Math.cos(a)); nor.push(Math.sin(a), 0, Math.cos(a)); uv.push(i / seg, j); }
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 2, a + 3, a, a + 3, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
/** Turns a closed solid inside out: it is then seen from within, as the far wall of a filled space. */
export const inside = (g) => { const i = g.index.array, n = g.attributes.normal.array; for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]; for (let k = 0; k < n.length; k++) n[k] *= -1; return g; };
/** Upright bar with a closed outline in plan ([x, z] points), from y0 to y1. */
export const upright = (outline, y0, y1, o = {}) => xf(K.extrude(outline.map(([x, z]) => [x, -z]), y1 - y0, o), { r: [-90, 0, 0], p: [0, (y0 + y1) / 2, 0] });
/** Studs and nuts of a flanged joint, axis y, centred on y = 0. As eng.bolting, but threaded only where the stud can be seen: a quarter of the triangles. */
export function bolting(nps, grip, material) {
  const d = K.eng.flangeDim(nps, 150), B = d.bolt, L = grip / 2 + B + 4.5, end = B + 5, half = xf(K.eng.thread({ d: B, L: end, pitch: 3.8, depth: 1, seg: 10 }), { p: [0, L - end, 0] }), stud = merge(half, xf(half.clone(), { r: [180, 0, 0] }), xf(K.cyl(B / 2 - 0.4, 2 * (L - end), { seg: 12, open: true }), { p: [0, end - L, 0] })), nut = K.eng.hexNut(K.eng.PLUG_AF[B], B, B * 0.98, { seg: 18 });
  const at = range(d.n, (i) => { const a = (i + 0.5) / d.n * TAU; return [d.bc / 2 * Math.cos(a), d.bc / 2 * Math.sin(a), a]; });
  return { studs: K.instances(stud, material, at.map(([x, z]) => K.mat4({ p: [x, 0, z] })), 'Studs'), nuts: K.instances(nut, material, at.flatMap(([x, z, a], i) => [[1, 23], [-1, 37]].map(([s, k]) => K.mat4({ p: [x, s > 0 ? grip / 2 + 0.15 : -grip / 2 - B - 0.15, z], r: [0, -a / RAD + i * k, 0] }))), 'Nuts') };
}
