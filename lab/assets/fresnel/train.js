// Clockwork under the lens: a falling weight turns the lens. No three.js here. Centimetres; x right, y up, z to the front. turn = turns of the lens.
export const TAU = Math.PI * 2;
export const G = {
  // wheel: teeth, module, layer z, centre x y. The last pair drives the ring under the table, about upright axes.
  a1: [-5, 42], a2: [6.6, 47.9], a3: [19, 51.1], a4: [20, 57.32],
  g1: { N: 96, m: 0.25, z: 5.2, on: 'a1' }, p1: { N: 8, m: 0.25, z: 5.2, on: 'a2' }, g2: { N: 120, m: 0.2, z: 1.6, on: 'a2' }, p2: { N: 8, m: 0.2, z: 1.6, on: 'a3' }, g3: { N: 60, m: 0.18, z: 5.2, on: 'a3' }, p3: { N: 10, m: 0.18, z: 5.2, on: 'a4' },
  ring: { N: 120, m: 0.4 }, pinion: { N: 20, m: 0.4 }, bevel: { N: 20, m: 0.24 }, fly: { N: 16, m: 0.2 },
  drum: 6, pulley: 4, period: 20,          // radii of drum and guide pulley; seconds for one turn of the lens
  roller: { R: 19, r: 1.9, n: 8 },
};
/** Angles of everything after the lens has made `turn` turns. a1…a4 turn about z (seen from the front, anticlockwise), lens, pinion, fly about y. */
export function pose(turn) {
  const lens = turn * TAU, pinion = -lens * G.ring.N / G.pinion.N, a3 = pinion, a2 = -a3 * G.p2.N / G.g2.N, a1 = -a2 * G.p1.N / G.g1.N, a4 = -a3 * G.g3.N / G.p3.N;
    const drop = -a1 * G.drum; return { lens, pinion, a1, a2, a3, a4, fly: -a4, carriage: lens / 2, roller: lens / 2 * G.roller.R / G.roller.r, drop, pulley: drop / G.pulley };   // drop: way of the weight, down; the cable rises on the drum's left and on the pulley's right
}
/** Angle at which wheel b must stand so that its gap meets a tooth of wheel a (which has a tooth at angle a0). ca, cb: centres. */
export const mesh = (Na, a0, ca, Nb, cb) => { const th = Math.atan2(cb[1] - ca[1], cb[0] - ca[0]); return th + Math.PI + TAU / Nb * (0.5 - Na * (a0 - th) / TAU); };
const p1 = mesh(G.g1.N, 0, G.a1, G.p1.N, G.a2), p2 = mesh(G.g2.N, 0, G.a2, G.p2.N, G.a3), p3 = mesh(G.g3.N, 0, G.a3, G.p3.N, G.a4);
export const TOOTH = { g1: 0, p1, g2: 0, p2, g3: 0, p3 };
/** Outline of a spur wheel, a tooth at angle 0. */
export const teeth = (N, mod) => { const r = N * mod / 2, p = TAU / N, ra = r + 0.95 * mod, rf = r - 1.15 * mod; return Array.from({ length: N }, (_, i) => [[rf, -0.34], [r, -0.245], [ra, -0.12], [ra, 0.12], [r, 0.245], [rf, 0.34]].map(([q, f]) => [q * Math.cos((i + f) * p), q * Math.sin((i + f) * p)])).flat(); };
export const REACH = (G.ring.N + G.pinion.N) * G.ring.m / 2;                               // distance of the pinion from the middle
export const SHAFT = [G.a3[0], Math.sqrt(REACH ** 2 - G.a3[0] ** 2)];                       // x, z of the upright shaft
