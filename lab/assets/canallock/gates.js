// Oak gates with their balance beams, the sliding paddles and the gear that lifts them.
import * as K from '../../kit/index.js';
import { D, GATES, LEAF, lerp, range, RAD, TAU } from './size.js';
const { merge, xf, box, cyl, extrude, lathe, sweep } = K, { sin, cos, tan, PI, max, min } = Math;
/** Grain along the length: up for posts and boards, along z for beams. */
export const grainUV = (g, up) => { const p = g.attributes.position, t = g.attributes.uv; for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]; if (up) t.setXY(i, y * 0.7, (x + z) * 1.4); else t.setXY(i, z * 0.7, (x + y) * 1.4); } return g; };
const rod = (r, a, b, seg = 12) => sweep([a, b], { r, ring: seg, raw: true }), TOP = D.beam.y;
export const PADDLE = { z: 0.62, y: 1.24, h: D.paddle.h, w: D.paddle.w, x: -0.135 }, PINION = 0.055, RACK = { x: PADDLE.x - 0.004, y: 6.62 };
const bolts = (list, r = 0.018, h = 0.012) => merge(...list.map(([x, y, z, d = 1]) => xf(lathe([[0, 0], [r, 0], [r, h * 0.5], [r * 0.6, h], [0, h]], { seg: 8 }), { p: [x, y, z], r: [0, 0, d > 0 ? -90 : 90] })));

/** Each board gets its own piece of the grain. */
const planks = (g) => { const p = g.attributes.position, t = g.attributes.uv; for (let i = 0; i < p.count; i++) t.setXY(i, t.getX(i), (p.getZ(i) + p.getX(i)) * 1.4); return g; };
/** One leaf, drawn along +z from its hinge at the origin; +x looks down the canal. */
export function leaf(g) {
  const lower = g !== GATES.top, l = g.l, y0 = g.y0, h = TOP - y0, m = lower ? tan(D.mitre * RAD) : 0, T = D.leaf / 2, up = (P, a, b) => xf(extrude(P.map(([x, z]) => [x, -z]), b - a, { bevel: 0.008, bevelSeg: 1, center: false }), { r: [-90, 0, 0], p: [0, a, 0] }), end = (x) => l - 0.006 - x * m;
  const heel = xf(cyl(T, h, { seg: 24 }), { p: [0, y0, 0] }), toe = up([[-T, end(-T)], [T, end(T)], [T, end(T) - 0.2], [-T, end(-T) - 0.2]], y0, TOP), rails = lower ? [y0 + 0.11, 1.98, 2.95, 4.05, 5.2] : [y0 + 0.11, 4.2, 4.85, 5.32], a = 0.03, b = end(0) - 0.21;
  const rail = merge(...rails.map((y) => xf(box(0.135, 0.21, b - a, 0.012, 1), { p: [0.03, y, (a + b) / 2] }))), hole = lower ? [[[PADDLE.z - PADDLE.w / 2, PADDLE.y], [PADDLE.z + PADDLE.w / 2, PADDLE.y], [PADDLE.z + PADDLE.w / 2, PADDLE.y + PADDLE.h], [PADDLE.z - PADDLE.w / 2, PADDLE.y + PADDLE.h]].map(([z, y]) => [-z, y])] : [];
  const boards = xf(extrude([[-a, y0 + 0.004], [-b - 0.02, y0 + 0.004], [-b - 0.02, 5.4], [-a, 5.4]], 0.05, { holes: hole }), { r: [0, 90, 0], p: [-0.066, 0, 0] }); // z on the leaf runs along -x of the drawing
  const seams = merge(...range(lower ? 5 : 11, (i) => { const z = a + (b - a) * (i + 1) / (lower ? 6 : 12), cut = lower && z > PADDLE.z - PADDLE.w / 2 - 0.05 && z < PADDLE.z + PADDLE.w / 2 + 0.05, y1 = cut ? PADDLE.y + PADDLE.h + 0.01 : y0 + 0.01; return [T * -1 + 0.007, -0.039].map((x) => xf(box(0.004, 5.39 - y1, 0.012), { p: [x, (5.39 + y1) / 2, z] })); }).flat()); const brace = lower ? [[2.1, 2.84], [3.07, 3.93], [4.17, 5.08]] : [[y0 + 0.23, 4.08], [4.32, 4.73]], cross = merge(...brace.map(([p, q]) => { const L = Math.hypot(q - p, b - 0.14), t = Math.atan2(q - p, b - 0.14); return xf(box(0.06, 0.11, L - 0.1, 0.008, 1), { r: [-t / RAD, 0, 0], p: [0.0, (p + q) / 2, (0.12 + b) / 2 + 0.01] }); }));
  const bz = -D.beam.l, be = end(0) - 0.16, sec = (w, hh) => { const c = 0.03; return [[-w, 0], [w, 0], [w, hh - c], [w - c, hh], [-w + c, hh], [-w, hh - c]]; }, tip = 0.3, beamAt = (z) => sec(lerp(0.1, D.beam.w / 2, K.smooth(be, -0.3, z)), lerp(0.24, D.beam.h, K.smooth(be, -0.3, z))).map(([x, y]) => [x, TOP + y, z]), wood = K.soften(K.loft([be, 0.6, 0.2, -0.3, bz / 2, bz + tip].map(beamAt), { linear: true }), 20), white = K.soften(K.loft([bz + tip - 0.0005, bz + 0.03, bz].map((z, i) => beamAt(z).map(([x, y, q]) => [x * (i === 2 ? 0.9 : 1), i === 2 ? lerp(TOP + 0.16, y, 0.9) : y, q])), { linear: true }), 20);
  const straps = merge(...rails.flatMap((y) => [xf(box(0.012, 0.07, 0.42), { p: [T + 0.002, y, 0.26] }), xf(box(0.012, 0.07, 0.34), { p: [T + 0.002, y, b - 0.02] })]), xf(box(0.24, 0.06, 0.05), { p: [0, 5.55, -0.02] }), xf(cyl(T + 0.012, 0.09, { seg: 24 }), { p: [0, 5.24, 0] })), nuts = bolts(rails.flatMap((y) => [0.12, 0.24, 0.4, b - 0.14, b + 0.06].map((z) => [T + 0.008, y, z])));
  const anchor = 0; void anchor; let foot = null, legs = null; if (lower) { foot = merge(...[0, 1, 2].map((i) => xf(box(0.125, 0.045, b - 0.1, 0.008, 1), { p: [T + 0.09 + i * 0.137, 5.155, b / 2 + 0.03] }))); legs = merge(...[0.18, b - 0.12].map((z) => sweep([[T + 0.015, 4.72, z], [T + 0.03, 4.85, z], [T + 0.4, 5.12, z], [T + 0.42, 5.125, z]], { r: 0.018, ring: 8, seg: 10 }))); }
  const hand = lower ? merge(...[0.22, b - 0.05].map((z) => rod(0.016, [-0.02, TOP + 0.2, z], [-0.02, TOP + 1.05, z])), rod(0.018, [-0.02, TOP + 1.05, 0.2], [-0.02, TOP + 1.05, b - 0.03])) : null;
  // on the sloping end the boards of a pair meet; the other leaf of the pair is the mirror image
  const all = { oak: merge(grainUV(merge(heel, toe), true), grainUV(merge(rail, cross), false)), boards: planks(grainUV(boards, true)), beam: grainUV(wood, false), white, iron: merge(straps, nuts, legs), seams, foot: foot && grainUV(foot, false), hand }; if (g.dir < 0) for (const q of Object.values(all)) if (q) xf(q, { s: [-1, 1, 1] }); return all;
}
/** Board that covers the opening, with its rod and rack. Slides up by D.paddle.lift. */
export function paddle(dir) {
  const { x, y, z, w, h } = PADDLE, wood = xf(box(0.035, h + 0.12, w + 0.1, 0.006, 1), { p: [x + 0.018, y + h / 2, z] }), bar = xf(box(0.03, 6.0 - y - h, 0.05), { p: [x, (6.0 + y + h) / 2 - 0.03, z] }), rack = rackBar(0.95), all = { wood: grainUV(wood, true), iron: merge(bar, xf(box(0.02, 0.1, 0.3), { p: [x - 0.008, y + h - 0.04, z] }), xf(rack, { r: [0, 90, 0], p: [RACK.x, 5.95, z] })) }; if (dir < 0) for (const q of Object.values(all)) xf(q, { s: [-1, 1, 1] }); return all;
}
const PITCH = TAU * PINION / 12;
/** Toothed bar standing on y = 0, teeth towards +x, 40 mm wide along z. */
function rackBar(H) { const n = floorEven(H / PITCH), P = [[-0.028, 0], [0.0, 0]]; for (let i = 0; i < n; i++) { const y = i * PITCH + PITCH * 0.2; P.push([0, y], [0.02, y + PITCH * 0.14], [0.02, y + PITCH * 0.4], [0, y + PITCH * 0.54]); } P.push([0, H], [-0.028, H]); return extrude(P, 0.036, { crease: 20 }); }
const floorEven = (x) => Math.floor(x);
export const pinion = () => { const P = []; for (let i = 0; i < 12; i++) { const a = TAU * i / 12, s = TAU / 12; for (const [r, k] of [[PINION - 0.013, -0.3], [PINION + 0.009, -0.14], [PINION + 0.009, 0.14], [PINION - 0.013, 0.3]]) P.push([r * cos(a + k * s), r * sin(a + k * s)]); } return merge(extrude(P, 0.032, { crease: 20 }), rod(0.016, [0, 0, -0.09], [0, 0, 0.13])); };
/** Windlass: a bent bar that goes on the square end of the shaft. Turns about z. */
export const windlass = () => merge(xf(box(0.055, 0.055, 0.05, 0.008, 1), { p: [0, 0, 0.15] }), sweep([[0, 0, 0.165], [0.1, 0.02, 0.17], [0.27, 0.05, 0.18], [0.29, 0.053, 0.2], [0.292, 0.053, 0.24], [0.292, 0.053, 0.37]], { r: 0.0135, ring: 9, seg: 20 }), xf(cyl(0.02, 0.13, { seg: 12 }), { r: [90, 0, 0], p: [0.292, 0.053, 0.245] }));
/** Case round the pinion, for the lower gates: sits on the beam. Turned so that the shaft runs across the gate. */
export const gearCase = () => merge(...[-0.05, 0.05].map((z) => xf(extrude([[-0.075, -0.455], [0.13, -0.455], [0.13, 0.05], [0.09, 0.11], [-0.04, 0.11], [-0.075, 0.07]], 0.016, { bevel: 0.004, bevelSeg: 1 }), { p: [0, 0, z] })), xf(box(0.2, 0.02, 0.17), { p: [0.03, -0.445, 0] }), ...[-0.055, 0.115].map((x) => rod(0.009, [x, -0.2, -0.06], [x, -0.2, 0.06], 8)), xf(cyl(0.032, 0.03, { seg: 14 }), { r: [90, 0, 0], p: [0, 0, 0.056] }));

// ---------------------------------------------------------------- the paddle stands on the lockside, by the upper gate
export const STAND_H = 0.98;
export const standPost = () => ({ iron: merge(xf(box(0.34, 0.04, 0.24, 0.008, 1), { p: [0, 0.02, 0] }), ...[-0.075, 0.075].map((z) => xf(extrude([[-0.13, 0.03], [0.13, 0.03], [0.1, 0.5], [0.1, STAND_H + 0.02], [0.06, STAND_H + 0.1], [-0.06, STAND_H + 0.1], [-0.1, STAND_H + 0.02], [-0.1, 0.5]], 0.022, { bevel: 0.005, bevelSeg: 1 }), { p: [0, 0, z] })), ...[0.2, 0.55].map((y) => xf(box(0.19, 0.03, 0.14), { p: [0, y, 0] })), xf(cyl(0.036, 0.03, { seg: 14 }), { r: [90, 0, 0], p: [0.056, STAND_H, 0.08] })), white: xf(box(0.215, 0.05, 0.176, 0.01, 1), { p: [0, STAND_H + 0.125, 0] }) });
/** Rod, rack and board of a ground paddle, in place when shut; origin on the lockside above the middle of the tunnel. */
export const groundPaddle = () => { const y = 3.6 - D.coping; return { iron: merge(rod(0.018, [-0.012, y + 0.25, 0], [-0.012, 0.31, 0], 10), xf(rackBar(1.1), { p: [-0.012, 0.3, 0] })), wood: K.boxUV(xf(box(0.06, 0.6, 0.22, 0.008, 1), { p: [0, y, 0.07] }), 1) }; };
export { PITCH }; void LEAF; void max; void min; void PI;
