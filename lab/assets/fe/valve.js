// Root valve: 1/2 in class 800 forged gate valve, outside screw and yoke. Local frame: run along y, stem along +x, middle of the run at 0.
import * as K from '../../kit/index.js';
import { D } from './sheet.js';
import { alongX, turnHex, hexRows } from './machine.js';
const { eng, lathe, merge, xf, sdf, TAU, range } = K, V = D.valve;

const cylY = (r, y0, y1, r2 = r) => (p) => Math.max(Math.hypot(p[0], p[2]) - K.lerp(r, r2, K.clamp((p[1] - y0) / (y1 - y0))), y0 - p[1], p[1] - y1);
const cylX = (r, x0, x1) => (p) => Math.max(Math.hypot(p[1], p[2]) - r, x0 - p[0], p[0] - x1);
const round = (f, k) => (p) => f(p) - k;

export function rootValve(cell = 1.6) {
  const boltHole = sdf.union(...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => (p) => Math.hypot(p[1] - a * 18, p[2] - b * 18) - 4.4));
  // body: forged outside, bored inside
  const h = V.half, solid = sdf.blend(6, sdf.blend(3, round(cylY(15.5, -h + 6, h - 6), 1.5), round(cylY(17.7, h - 15, h - 1.5), 1.5), round(cylY(17.7, -h + 1.5, -h + 15), 1.5)), sdf.box([14, 0, 0], [20, 14, 16], 9), sdf.box([38, 0, 0], [5, 26, 26], 5));
  const holes = sdf.union(cylY(V.port / 2, -h - 3, h + 3), cylY(10.8, h - 15, h + 3, 11.2), cylY(11.2, -h - 3, -h + 15, 10.8), cylY(8.8, -9.8, 9.8), sdf.box([19, 0, 0], [28, 7.2, 9.4], 7), (p) => Math.max(boltHole(p), 33 - p[0]));
  const body = K.boxUV(K.sdfMesh(sdf.cut((p) => Math.max(solid(p), p[0] - 43), holes), [[-21, 45], [-h - 2, h + 2], [-28, 28]], cell), 30);
  // bonnet, stuffing box and yoke in one forging
  const arm = (s) => sdf.union(sdf.capsule([53, s * 13, 0], [63, s * 18, 0], 4.2), sdf.capsule([63, s * 18, 0], [103, s * 15, 0], 4.2, 3.8), sdf.capsule([103, s * 15, 0], [113, s * 8, 0], 3.8, 4.2));
  const top = sdf.blend(3, sdf.box([48.6, 0, 0], [4.4, 26, 26], 4), round(cylX(11, 50, 69), 1), arm(1), arm(-1), round(cylX(10, 108, 118), 1));
  const inside = sdf.union(cylX(5.3, 40, 125), cylX(8.4, 56, 80), cylX(8.4, 40, 47), cylX(7.4, 105, 125), (p) => Math.max(boltHole(p), p[0] - 60));
  const bonnet = K.boxUV(K.sdfMesh(sdf.cut((p) => Math.max(top(p), 44.2 - p[0]), inside), [[43, 121], [-28, 28], [-28, 28]], cell), 30);
  const washer = alongX(lathe([[9.6, 43.1], [21, 43.1], [21, 44.1], [9.6, 44.1], [9.6, 43.1]], { seg: 28 }));
  // seats, wedge, packing, gland, yoke nut
  const seat = (s) => { const g = lathe([[V.port / 2 + 0.05, 4.9], [8.0, 4.9], [8.65, 5.6], [8.65, 9.7], [V.port / 2 + 0.05, 9.7], [V.port / 2 + 0.05, 4.9]], { seg: 32 }); return s > 0 ? g : xf(g, { r: [180, 0, 0] }); };
  const wedge = xf(K.extrude([...range(17, (i) => { const a = Math.PI / 2 + Math.PI * i / 16; return [8.4 * Math.cos(a), 8.4 * Math.sin(a)]; }), [7, -8.4], [9, -6.5], [9, 6.5], [7, 8.4]], 9.4, { bevel: 0.5 }), { r: [90, 0, 0], p: [V.lift, 0, 0] });
  const packing = merge(...range(4, (i) => alongX(lathe([[4.95, 0.1], [8.2, 0.1], [8.2, 2.85], [4.95, 2.85], [4.95, 0.1]], { seg: 28 }), 56.4 + i * 2.95)));
  const gland = merge(alongX(lathe([[4.95, 68.4], [8.1, 68.4], [8.1, 74], [12.5, 74.1], [12.5, 78.4], [11.6, 79], [4.95, 79], [4.95, 68.4]], { seg: 32 })), ...[-1, 1].map((s) => xf(K.extrude(K.circlePts(6.2, 20), 4.4, { bevel: 0.5, holes: [K.circlePts(2.7, 12)] }), { r: [0, 90, 0], p: [76.3, 0, s * 15.6] })));
  const eyes = merge(...[-1, 1].flatMap((s) => [xf(eng.thread({ d: 5, L: 34, pitch: 2.2, seg: 10 }), { r: [0, 0, -90], p: [53, 0, s * 15.6] }), xf(eng.hexNut(8, 4.4, 0, { seg: 18 }), { r: [0, 0, -90], p: [78.7, 0, s * 15.6] })]));
  const yokeNut = alongX(lathe([[4.95, 105], [10.4, 105], [10.4, 107.6], [7.2, 107.8], [7.2, 119.3], [9.4, 119.4], [9.4, 121.2], [6.8, 121.3], [6.8, 134.4], [4.95, 134.4], [4.95, 105]], { seg: 32 }));
  // rising stem with its head hooked into the wedge; drawn in the open position
  const stem = merge(alongX(lathe([[0, 26.2], [6.4, 26.2], [6.4, 29.6], [4.7, 30], [4.7, 98], [4.1, 99], [4.1, 99.5], [0, 99.5]], { seg: 28 })), xf(eng.thread({ d: 9.5, L: V.stem - 99.6, pitch: 2.6, seg: 16 }), { r: [0, 0, -90], p: [99.6, 0, 0] }));
  const bolts = merge(...[[1, 1], [1, -1], [-1, 1], [-1, -1]].flatMap(([a, b]) => [xf(merge(eng.hexNut(12.7, 6, 0, { chamfer: 'top', seg: 18 }), xf(K.cyl(3.9, 17, { seg: 14 }), { p: [0, -17.1, 0] })), { r: [0, 0, -90], p: [53.2, a * 18, b * 18] })]));
  // handwheel, turns with the yoke nut
  const W = V.wheel, R = V.wheelR, wheel = [merge(xf(K.torus(R - 5, 5, { seg: 64, ring: 12 }), { r: [0, 90, 0], p: [W, 0, 0] }), ...range(5, (i) => K.sweep([0, 0.35, 0.7, 1].map((t) => { const a = TAU * i / 5, r = K.lerp(8, R - 6, t), x = W + 3 * (1 - t) - 2.4 * Math.sin(Math.PI * t); return [x, r * Math.cos(a), r * Math.sin(a)]; }), { r: (t) => K.lerp(4.4, 3.2, t), seg: 12, ring: 10 })), alongX(lathe([[6.95, 121.4], [10.6, 121.4], [11.6, 122.6], [11.6, 131.5], [10, 133], [6.95, 133], [6.95, 121.4]], { seg: 36 }))),
    alongX(turnHex([[4.95, 134.6], ...hexRows(17, 134.6, 140.4), [4.95, 140.4], [4.95, 134.6]], 36))];
  return { body, bonnet, washer, seats: merge(seat(1), seat(-1)), wedge, packing, gland, eyes, yokeNut, stem, bolts, wheel };
}
