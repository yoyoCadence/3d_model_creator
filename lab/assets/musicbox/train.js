// Wheels of the music box. No three.js here. Millimetres. Plane coordinates are [u, v] = [up, towards the comb], measured from the cylinder's axis; angles run from u to v, which is a positive turn about +x.
// The spring barrel drives the cylinder; the cylinder's great wheel drives an arbor, the arbor's worm wheel spins an upright worm with two blades that beat the air and so keep the tempo.
import { P, TAU, RAD, OMEGA } from './score.js';
const { hypot, atan2, sqrt, cos, sin, acos, PI } = Math;
export const G = { barrel: { N: 64, m: 0.5, x: [-39, -36.6] }, barrelP: { N: 16, m: 0.5, x: [-39.4, -36.2] }, great: { N: 90, m: 0.38, x: [35.4, 36.8] }, greatP: { N: 12, m: 0.38, x: [34.9, 37.3] }, wormW: { N: 48, m: 0.35, x: [44, 46] }, worm: { starts: 2, r: 1.3, x: 45 }, ratchet: { N: 24, m: 0.55, x: [-61.4, -60.2] } };
const far = (a, b) => (G[a].N + G[b].N) * G[a].m / 2;
export const AT = { cylinder: [0, 0], barrel: [0, far('barrel', 'barrelP')], arbor: [0, far('great', 'greatP')] }; AT.worm = [0, AT.arbor[1] + G.wormW.N * G.wormW.m / 2 + G.worm.r];
export const teeth = (N, m, k = 1) => { const r = N * m / 2, p = TAU / N, few = N < 20, ra = r + (few ? 0.85 : 1.0) * m * k, rf = r - 1.2 * m, w = few ? 0.21 : 0.235; return Array.from({ length: N }, (_, i) => [[rf, -w - 0.05], [r, -w], [ra, -w * 0.42], [ra, w * 0.42], [r, w], [rf, w + 0.05]].map(([q, f]) => [q * cos((i + f) * p), q * sin((i + f) * p)])).flat(); };
export const mesh = (Na, a0, ca, Nb, cb) => { const th = atan2(cb[1] - ca[1], cb[0] - ca[0]); return th + PI + TAU / Nb * (0.5 - Na * (a0 - th) / TAU); };
export const STAND = { barrel: 0, barrelP: mesh(G.barrel.N, 0, AT.barrel, G.barrelP.N, AT.cylinder), great: 0, greatP: mesh(G.great.N, 0, AT.cylinder, G.greatP.N, AT.arbor), wormW: PI / 2 + PI / G.wormW.N };   // the worm wheel shows a gap to the worm

/** Change of tune: a cross with eight slots rides on the great wheel. Once a turn it passes a fixed post, which turns it by one slot; the cam on its face then stands high or low and the cylinder, pressed against it by a spring, moves sideways by half a tooth. */
export const STAR = { R: 3, at: 10, n: 8, post: 0.4, shift: 0.8, follow: 1.7 };
const near = STAR.R * cos(PI / STAR.n); export const POST = STAR.at + near;                              // the post's centre: it enters and leaves the slots exactly along their line
export const PASS = P - 1.35;                                                                          // when the cross is right in front of the post
/** Direction in which the cross sees the post, d = angle the great wheel has gone since the middle of the passage. */
const turn = (d) => { const x = POST * cos(d) - STAR.at, y = POST * sin(d), r = hypot(x, y); return r < STAR.R ? atan2(y, x) : d > 0 ? PI / STAR.n : -PI / STAR.n; };
export const STARAT = PI + OMEGA * PASS;                                                               // where the cross sits on the great wheel: at the bottom, by the post, when t = PASS
/** Everything at moment t of tune k (0 or 1). */
export function pose(t, k = 0) {
  const cyl = -OMEGA * t, arbor = -cyl * G.great.N / G.greatP.N, psi = turn(OMEGA * (t - PASS)) + PI / STAR.n, done = psi * STAR.n / TAU, star = (k & 1) * TAU / STAR.n + psi;
  return { cyl, barrel: -cyl * G.barrelP.N / G.barrel.N, arbor, worm: arbor * G.wormW.N / G.worm.starts, star, done, shift: STAR.shift * (cam(k + done) - 0.5) };
}
/** Height (0..1) of the cam under the follower after q steps of the cross. */
export const cam = (q) => { const f = ((q % 2) + 2) % 2, e = (x) => { const c = Math.min(1, Math.max(0, (x - 0.2) / 0.6)); return c * c * (3 - 2 * c); }; return f < 1 ? e(f) : 1 - e(f - 1); };
export { P, TAU, RAD, OMEGA };
