// Shapes of the abacus.
import * as K from '../../kit/index.js';
import { BEAM, D, HALF, PI, TAU, ZB, ZT, cos, rodX, sin } from './size.js';
import { BASE } from './sheet.js';
const { THREE, range } = K, F = D.frame, B = D.bead, R = D.reel, W = F.w / 2, C = D.board;
export const join = (...g) => K.merge(...g.flat(9).filter(Boolean));
const box = (x0, x1, y0, y1, z0, z1, r = 0.6) => K.box(x1 - x0, y1 - y0, z1 - z0, r, 3).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), up = (x, y0, y1, z, r, seg = 24, bevel = 0.2) => K.cyl(r, y1 - y0, { seg, bevel }).translate(x, y0, z);
const alongZ = (g) => K.xf(g, { r: [90, 0, 0] });                      // y becomes z

// ---------------------------------------------------------------- the abacus
export const ends = () => join([-1, 1].map((s) => box(Math.min(s * W, s * (W - F.side)), Math.max(s * W, s * (W - F.side)), F.y0, F.h, -F.d / 2, F.d / 2, 1.8)));
export const rails = () => join(box(-W + F.side + 0.02, W - F.side - 0.02, F.y0 + 0.4, F.low, -F.d / 2 + 0.3, ZT, 0.8), box(-W + F.side + 0.02, W - F.side - 0.02, F.y0 + 0.4, F.low, ZB, F.d / 2 - 0.3, 0.8));
export const dowels = () => join([-1, 1].flatMap((s) => [-1, 1].map((q) => K.lathe([[0, 0], [1.9, 0], [1.8, 0.35], [1.2, 0.6], [0, 0.72]], { seg: 24 }).translate(s * (W - F.side / 2), F.h - 0.02, q * (F.d / 2 - 5)))));
export const feet = () => join([-1, 1].flatMap((s) => [-1, 1].map((q) => up(s * (W - F.side / 2), 0, F.y0 + 0.02, q * (F.d / 2 - 5), 3.2))));
export const rods = () => join(range(D.rods, (i) => alongZ(K.cyl(D.rod.r, ZB - ZT + 6, { seg: 14 })).translate(rodX(i), D.rod.y, ZT - 3)));
export const beam = () => box(-W + F.side + 0.02, W - F.side - 0.02, D.beam.y0, F.low, BEAM[0], BEAM[1], 0.5);
export const dots = () => join(range(D.rods).filter((i) => i % D.beam.dots === 0).map((i) => K.lathe([[0, 0], [1.3, 0], [1.2, 0.18], [0, 0.3]], { seg: 22 }).translate(rodX(i), F.low - 0.02, (BEAM[0] + BEAM[1]) / 2)));
/** One bead: two cones with a softly rounded rim and a flat round the hole, axis along z. */
export const bead = (detail = 1) => { const h = B.t / 2, half = HALF; return alongZ(K.lathe([...half.slice(0, -1).map(([r, y]) => [r, -y]), ...half.slice().reverse(), [B.hole, -h + 0.3]], { seg: Math.round(44 * detail), crease: 34 })); };
/** Strip on the far rail that carries the names of the places. */
export const names = () => K.xf(new THREE.PlaneGeometry(F.w - 2 * F.side - 1, F.rail - 2.2), { r: [-90, 0, 0], p: [0, F.low + 0.03, -F.d / 2 + F.rail / 2 + 0.1] });

// ---------------------------------------------------------------- number wheels
export const trough = () => { const z = R.z, e = F.side; return join(box(-W + 0.3, W - 0.3, 0, 0.9, z - 15.2, z + 14.7, 0.2), box(-W + e, W - e, 0.4, 13, z - 15.4, z - 8.6, 0.8), box(-W + e, W - e, 0.4, 8, z + 8.6, z + 15, 0.8), box(-W, -W + e + 0.4, 0, 15, z - 15.5, z + 15, 1.4), box(W - e - 0.4, W, 0, 15, z - 15.5, z + 15, 1.4)); };
/** Wheel with a band for the ten figures; axis along x, 0 looks up and a little to the front. */
export const wheel = () => { const w = R.w / 2, r = R.r; return K.xf(K.lathe([[1.4, -w], [r - 0.6, -w], [r - 0.2, -w + 0.3], [r - 0.2, w - 0.3], [r - 0.6, w], [1.4, w]], { seg: 50 }), { r: [0, 0, 90] }); };
export const LOOK = 58;                                                 // the figure that counts looks this many degrees up from the reader
export const band = () => { const n = 50, w = R.w / 2 - 0.5, g = new THREE.CylinderGeometry(R.r, R.r, 2 * w, n, 1, true), h = K.xf(g, { r: [0, 0, 90] }), p = h.attributes.position, uv = h.attributes.uv; let y = 0, z = 0; for (let i = 0; i < p.count; i++) if (Math.abs(uv.getX(i) - 0.05) < 0.011) { y += p.getY(i); z += p.getZ(i); }   // the middle of the 0
  return K.xf(h, { r: [Math.atan2(y, z) * 180 / PI - LOOK, 0, 0] }); };
/** Brass cover over the wheels, open along a slit where the figures are read. */
export const cover = () => { const arc = (a0, a1) => { const n = 14, r0 = R.r + 0.35, r1 = R.r + R.cover, at = (r, k) => { const a = (a0 + (a1 - a0) * k / n) * PI / 180; return [r * cos(a), r * sin(a)]; }, pts = [...range(n + 1, (k) => at(r1, k)), ...range(n + 1, (k) => at(r0, n - k))], len = F.w - 2 * F.side - 0.9; return K.xf(K.extrude(pts, len, { bevel: 0 }), { r: [0, -90, 0], p: [0, R.y, R.z] }); }; return join(arc(-10, LOOK - 20), arc(LOOK + 20, 165)); };
export const spindle = () => K.xf(K.cyl(1.35, F.w - 2 * F.side + 4, { seg: 16 }), { r: [0, 0, -90], p: [-(F.w - 2 * F.side + 4) / 2, R.y, R.z] });
export const washers = () => join(range(D.rods + 1, (i) => K.xf(K.lathe([[1.4, -0.7], [4.6, -0.7], [4.6, 0.7], [1.4, 0.7]], { seg: 28 }), { r: [0, 0, 90], p: [((D.rods) / 2 - i) * D.pitch, R.y, R.z] })));

// ---------------------------------------------------------------- the card, its foot, and the sticks
export const base = () => { const b = BASE; return join(box(-W, W, 0, b.h - 2.6, b.z0, b.z1, 1.2), box(-W, W, b.h - 3.4, b.h, b.z0, C.z - 1.6, 0.8), box(-W, C.w / 2 + 6, b.h - 3.4, b.h, C.z + 1.4, b.z1, 0.8)); };
export const cups = () => join(D.pick.x.map((x) => K.lathe([[2.05, BASE.h - 2.6], [3.6, BASE.h - 2.6], [3.6, BASE.h + 0.8], [3.1, BASE.h + 1.3], [2.35, BASE.h + 1.3], [2.05, BASE.h + 0.9], [2.05, BASE.h - 2.6]], { seg: 32 }).translate(x, 0, D.pick.z)));
const tilt = (g) => K.xf(g, { r: [C.tilt, 0, 0], p: [0, C.y, C.z] });
export const plate = () => tilt(K.box(C.w, C.h, 1.2, 0.5).translate(0, C.h / 2, 0)); export const rim = () => tilt(join(K.box(C.w + 2.4, 1.6, 2.2, 0.5).translate(0, C.h + 0.4, 0), [-1, 1].map((s) => K.box(1.6, C.h, 2.2, 0.5).translate(s * (C.w / 2 + 0.4), C.h / 2, 0))));
/** Face of the card showing cell n of the atlas (cols × rows). */
export const page = (n, cols, rows) => { const g = new THREE.PlaneGeometry(C.w - 3, C.h - 3), uv = g.attributes.uv, c = n % cols, r = Math.floor(n / cols); for (let i = 0; i < uv.count; i++) uv.setXY(i, (c + uv.getX(i)) / cols, 1 - (r + 1 - uv.getY(i)) / rows); return tilt(g.translate(0, C.h / 2, 0.66)); };
/** Stick with a round felt end; origin in the middle of the ball, standing on it. */
export const stick = () => { const r = D.pick.r, L = D.pick.len; return { ball: K.lathe([...range(14, (i) => { const a = i / 13 * PI * 0.72; return [r * sin(a), -r * cos(a)]; }), [1.35, 2.4], [0, 2.4]], { seg: 24, crease: 50 }), body: K.lathe([[0, 2.3], [1.5, 2.3], [1.55, 4], [2.5, 16], [2.6, 34], [2.2, L - 4.4], [1.5, L - 2.6], [0, L - r]], { seg: 28, crease: 50 }), ring: K.lathe([[1.5, 3.4], [2.05, 3.5], [2.15, 4.6], [1.5, 5]], { seg: 24 }) }; };

// ---------------------------------------------------------------- on the desk in front: which figures make five and ten together, and a pencil
const S = D.sheet, N = D.pencil;
export const slip = () => K.box(S.w, 0.5, S.d, 0.2).translate(S.x, 0.25, S.z);
export const print = () => K.xf(new THREE.PlaneGeometry(S.w - 1, S.d - 1), { r: [-90, 0, 0], p: [S.x, 0.53, S.z] });
/** Pencil lying on one of its six flats; the paint ends in the scallops that a sharpener leaves. */
export const pencil = () => { const r = N.r, L = N.len, h = r * cos(PI / 6), along = (g) => K.xf(g, { r: [0, 0, -90] }), put = (g) => K.xf(K.xf(g, { p: [-L / 2, h, 0] }), { r: [0, N.turn, 0], p: [N.x, 0, N.z] }), n = 72, cone = (t) => 0.55 + (r + 0.35 - 0.55) * t, hex = (a) => h / cos(((a + PI / 6) % (PI / 3) + PI / 3) % (PI / 3) - PI / 6), LEN = 15, tip = 3.2, pos = { wood: [], lead: [], paint: [], ferrule: [] }, pt = (x, q, a) => [x, q * cos(a), q * sin(a)], quad = (o, a, b, c, d) => o.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, ra = hex(a), rb = hex(b), ta = (ra - 0.55) / (r + 0.35 - 0.55), tb = (rb - 0.55) / (r + 0.35 - 0.55), k = tip / LEN, xa = LEN * ta, xb = LEN * tb; pos.lead.push(...pt(0, 0, 0), ...pt(0.3, cone(0.02), b), ...pt(0.3, cone(0.02), a)); quad(pos.lead, pt(0.3, cone(0.02), a), pt(0.3, cone(0.02), b), pt(tip, cone(k), b), pt(tip, cone(k), a)); quad(pos.wood, pt(tip, cone(k), a), pt(tip, cone(k), b), pt(xb, rb, b), pt(xa, ra, a)); quad(pos.paint, pt(xa, ra, a), pt(xb, rb, b), pt(L - 9, rb, b), pt(L - 9, ra, a)); }
  const made = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(range(o.length / 3).flatMap((i) => [o[i * 3] / 20, (o[i * 3 + 1] + o[i * 3 + 2]) / 20]), 2)); g.computeVertexNormals(); return put(g); };
  return { wood: made(pos.wood), lead: made(pos.lead), paint: made(pos.paint), ring: put(along(K.lathe([[0, L - 9.4], [3.05, L - 9.4], [3.1, L - 9], ...range(4, (i) => [[3.1, L - 8.4 + i], [2.9, L - 7.9 + i]]).flat(), [3.1, L - 4], [0, L - 4]], { seg: 40 }))), rubber: put(along(K.lathe([[0, L - 4.2], [2.8, L - 4.2], [2.8, L - 1.2], [2.3, L - 0.2], [0, L]], { seg: 32 }))) }; };
