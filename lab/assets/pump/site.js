// What stands round the pump: baseplate with drain rim, local control panel, pipe supports, flush and vent tubing. World frame: y = 0 is the floor.
import * as K from '../../kit/index.js';
import { D } from './sheet.js';
import { slab, small, rod } from './parts.js';
const { eng, merge, xf, range, lathe } = K, S = D.S, B = D.base;

/** Fabricated baseplate: skirt, sunken deck, rolled rim all round, machined pads for pump and motor, strips the coupling guard is bolted to, drain coupling at the pump end. */
export function baseplate() {
  const [x0, x1] = B.x, w = B.w, L = x1 - x0, cx = (x0 + x1) / 2, ring = (h0, h1, o, i) => { const f = (d, y) => K.rrect(L - 2 * d, 2 * w - 2 * d, Math.max(2, 12 - d), 4).map(([a, b]) => [cx + a, y, -b]), P = [f(i, h0), f(o, h0), f(o, h1), f(i, h1), f(i, h0)]; return K.orient(merge(...range(4, (k) => K.grid([P[k], P[k + 1]], { closeV: true })))); };
  const deck = xf(K.extrude(K.rrect(L - 16.4, 2 * w - 16.4, 6, 4), 8), { r: [-90, 0, 0], p: [cx, B.deck - 4, 0] }), pad = (a, b, z0, z1, y) => xf(K.box(b - a, y - B.deck - 0.1, z1 - z0, 1, 1), { p: [(a + b) / 2, (y + B.deck + 0.1) / 2, (z0 + z1) / 2] }), my = S - D.motor.cl;
  const skirt = ring(0, B.lip, 0, 8), foot = ring(0, 8, -0.01, 34), roll = ring(B.lip - 9, B.lip, -2, 14);
  return { shell: K.boxUV(merge(skirt, roll), 90), foot, deck: K.boxUV(deck, 90), pads: merge(pad(-56, 18, -104, 104, B.top), pad(126, 182, -48, 48, B.top), ...[-1, 1].map((s) => pad(548, 709, s * D.motor.E - 26, s * D.motor.E + 26, my)), ...[-1, 1].map((s) => pad(303, 491, s * 73 - 14, s * 73 + 14, B.deck + 5.7))), grout: xf(K.box(L - 20, B.deck - 9, 2 * w - 20), { p: [cx, (B.deck - 8.4) / 2, 0] }), drain: merge(xf(eng.pipe({ nps: '3/4', L: 26, seg: 24 }), { r: [0, 0, 90], p: [x0 + 1, 41, 120] })), holes: [300, 560].map((x) => [x, 40, w + 0.2]) };
}
export const anchorAt = [B.x[0] + 32, 398, B.x[1] - 32].flatMap((x) => [-160, 160].map((z) => [x, B.deck, z]));
export const anchor = () => merge(small.stud(18, 46, 30), xf(small.nut(30, 14), { p: [0, 14, 0] }), lathe([[0, 9.4], [20, 9.4], [20, 13.8], [0, 13.8]], { seg: 24 }), xf(K.box(44, 9, 44, 1, 1), { p: [0, 4.8, 0] }));

/** Local control station: cabinet with the drive behind the door, screen, push buttons, post. */
export function panel(n) {
  const P = D.panel, [x0, x1] = P.x, [y0, y1] = P.y, [z0, z1] = P.z, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, front = K.rrect(x1 - x0, y1 - y0, 10, 5), [sw, sh] = P.scr, sy = y1 - 20 - sh / 2;
  const cabinet = xf(K.extrude(front, z1 - z0 - 12, { bevel: 2 }), { p: [cx, cy, (z0 + z1 - 12) / 2] }), door = xf(K.extrude(K.rrect(x1 - x0 - 6, y1 - y0 - 6, 8, 5), 11, { bevel: 1.6 }), { p: [cx, cy, z1 - 5.7] });
  const bezel = xf(K.extrude(K.rrect(sw + 12, sh + 12, 6), 5, { bevel: 1.2, holes: [K.rrect(sw, sh, 2, 2)] }), { p: [cx, sy, z1 + 2.4] }), post = merge(xf(K.box(50, P.y[1] - 40 - 10, 50, 3, 2), { p: [P.post, (P.y[1] - 40 + 10) / 2, P.postZ - 0] }), xf(K.box(140, 10, 82, 2, 1), { p: [P.post, 5, -209] }), ...[-1, 1].map((s) => xf(K.box(60, 30, 10, 1, 1), { p: [P.post, cy + s * 90, z0 - 2.4] })));
  const button = merge(lathe([[0, 0], [11.4, 0], [12, 1], [12, 9], [11, 10.5], [0, 11]], { seg: n(28, 18) })), collar = lathe([[12.6, 0], [17, 0], [17, 4], [15.5, 6], [12.6, 6], [12.6, 0]], { seg: n(28, 18) }), knob = merge(lathe([[0, 0], [14, 0], [14, 3], [11, 5], [10, 15], [9, 16], [0, 16]], { seg: n(28, 18) }), xf(K.box(2, 1, 9), { p: [0, 16.3, 5] }));
  return { cabinet, door, bezel, post, screen: [cx, sy, z1 + 1.2], button, collar, knob, at: P.keys.map((x) => [x, y0 + P.keyY, z1 - 0.1]), cx, cy, front: z1, hinges: merge(...[-1, 1].map((s) => rod([x0 - 3, cy + s * 110 - 20, z1 - 10], [x0 - 3, cy + s * 110 + 20, z1 - 10], 4, 12))), lock: merge(rod([x1 - 15, y0 + 40, z1 - 2], [x1 - 15, y0 + 40, z1 + 4], 9, 20), xf(K.box(3, 11, 2), { p: [x1 - 15, y0 + 40, z1 + 4.6] })),
    conduit: K.sweep([[640, S - 46, -142], [643, S - 78, -150], [670, S - 86, -166], [690, S - 44, -177], [694, 300, -177], [694, 380, -160], [694, y0 - 24, -141], [694, y0 - 2, -138]], { r: 9, seg: 46, ring: 10 }) };
}
/** Pipe stand under the suction line and the post that carries the discharge line: no pipe weight hangs on the pump nozzles. */
export function supports(n) {
  const x = D.stand.x, y4 = S + D.pipe.suction.y, r4 = 57.15, sad = range(13, (i) => { const a = (200 + i / 12 * 140) * K.RAD; return [(r4 + 0.3) * Math.cos(a), (r4 + 0.3) * Math.sin(a)]; }), saddle = xf(K.extrude([...sad, [30, -r4 - 14], [-30, -r4 - 14]], 34, { bevel: 1 }), { r: [0, 90, 0], p: [x, y4, 0] });
  const stand = merge(xf(K.box(76, 8, 130, 2, 1), { p: [x, 4, 0] }), rod([x, 8, 0], [x, 90, 0], 16, 20), rod([x, 90, 0], [x, y4 - r4 - 13, 0], 10, 16), xf(small.nut(38, 14), { p: [x, 91, 0] }), saddle, ...[0, 90].map((r) => xf(K.extrude([[14, 8], [36, 8], [14, 46]], 5), { r: [0, r, 0], p: [x, 0, 0] })), ...[180, 270].map((r) => xf(K.extrude([[14, 8], [36, 8], [14, 46]], 5), { r: [0, r, 0], p: [x, 0, 0] })));
  const yb = S + D.pipe.discharge.red[1] + 8, z = D.stand.rackZ, ubolt = (y, r, zb) => K.sweep([[-r, y, zb], [-r, y, -4], ...range(9, (i) => { const a = Math.PI - i / 8 * Math.PI; return [r * Math.cos(a), y, r * Math.sin(a)]; }), [r, y, -4], [r, y, zb]], { r: 4, seg: 40, ring: 8 });
  const rack = merge(xf(K.box(52, 8, 60, 2, 1), { p: [0, 4, z + 5] }), xf(K.box(40, yb + 26 - 8, 40, 3, 2), { p: [0, (yb + 34) / 2, z] }), xf(K.box(28, 26, -34 - (z + 20), 2, 1), { p: [0, yb, (z + 20 - 34) / 2] }), xf(K.box(84, 26, 6, 1, 1), { p: [0, yb, -34] }));
  return { stand, rack, clamp: merge(ubolt(yb, 34.4, -46), ...[-1, 1].map((s) => xf(small.nut(13, 6), { r: [-90, 0, 0], p: [s * 34.4, yb, -37.4] }))) };
}
/** Seal flush (Plan 11): tube from the discharge nozzle to the gland, with a compression fitting at each end. Shaft frame. */
export function flushTube(n) {
  const a = D.gland.port * K.RAD, g = [79, Math.sin(a), Math.cos(a)], at = (r) => [g[0], g[1] * r, g[2] * r], top = [-1, 131.6, 88.6], dir = [0, 0.28, 0.96], from = (t) => top.map((v, i) => v + dir[i] * t), nutOn = (p, d, af, h) => small.nut(af, h).applyMatrix4(K.mat4({ p, y: d }));
  const path = [from(3), from(16), [8, 140, 112], [30, 132, 116], [56, 112, 116], [74, 86, 112], [79, 66, 100], at(98), at(84)];
  return merge(K.sweep(path, { r: 4.76, seg: n(54, 30), ring: 10 }), nutOn(from(-0.5), dir, 15, 8), nutOn(from(8), dir, 17.5, 11), nutOn(at(62.2), g.map((v, i) => (i ? v : 0)), 15, 8), nutOn(at(70.6), g.map((v, i) => (i ? v : 0)), 17.5, 11));
}
/** Vent line: from the valve under the discharge gauge, behind the suction flange, down over the drain pan. */
export const ventTube = (n) => { const x = D.gauge.d[0]; return merge(K.sweep([[x, 262, 0], [x, 244, -2], [x - 4, 184, -38], [-114, 112, -84], [-118, 60, -104], [-119, -20, -107], [-119, -60, -107]], { r: 4.76, seg: n(48, 28), ring: 10 }), xf(small.nut(17, 9), { p: [x, 252, 0] })); };
export const VENT_END = [-119, -60, -107];
