// Everything that stands still and is made of round wire: rails, cross-ties, uprights and arms, as plain centre lines with a radius.
// The sheet draws them, the model sweeps them, and the clearance test measures them against the paths of the balls.
import { add, REACH, WIRE, GAUGE } from './track.js';
const RAD = Math.PI / 180, UNDER = REACH + 3.4; // under the middle of a cross-tie, seen from the ball

export function buildFrame(D, T) {
  const top = D.base.h, S = D.lift, rails = [], ties = [], rods = [], feet = [];
  // ---- rails: [track, from, to]. The rails of the top track are the guide rods of the lift: one pair of wires from the foot to the switch.
  const spans = { top: [9, T.top.length], a1: [0, T.a1.length], b1: [0, T.b1.length], z2: [1, T.z2.length], z3: [1, T.z3.length], z4: [1, T.z4.length], c: [1, T.c.length], ret: [0, T.ret.length - 1.4] };
  const rise = S.top - S.foot, gap = { top: [70, 345], ret: [0, 300] }; // ties stop where the lift's ball rides (rings do the work there)
  for (const [k, [a, b]] of Object.entries(spans)) {
    for (const side of [-1, 1]) rails.push({ track: k, side, a, b });
    const from = k === 'top' ? rise + 22 : a + 4, to = b - (k === 'ret' ? 14 : 4), n = Math.max(1, Math.round((to - from) / D.tie)); for (let i = 0; i <= n; i++) ties.push({ track: k, s: from + (to - from) * i / n });
  }
  const under = (k, s, off = UNDER) => add(T[k].p(s), T[k].n_(s), -off), snap = (k, s) => ties.filter((t) => t.track === k).reduce((b, t) => (Math.abs(t.s - s) < Math.abs(b - s) ? t.s : b), 1e9); // an arm always meets a tie
  const rod = (name, r, ...pts) => rods.push({ name, r, pts }), foot = (x, z, r = 1.9) => feet.push({ x, z, r });

  // ---- lift: three pillars, rings that also hold the guide rods, arms out to the track that climbs round it
  const pillar = (a, R = S.pillar) => [S.x + R * Math.cos(a * RAD), S.z + R * Math.sin(a * RAD)];
  for (const a of S.pillars) { const [x, z] = pillar(a); rod('LiftFrame', 1.8, [x, top, z], [x, 160, z], [x, 280, z], [x, S.bridge, z]); foot(x, z); }
  for (const [a, s] of D.frame.orbit) { const [x, z] = pillar(a), q = under('b1', snap('b1', s)), m = [(x + q[0]) / 2, q[1] - 7, (z + q[2]) / 2]; rod('LiftFrame', 1.3, [x, q[1] - 13, z], m, q); }
  // ---- two masts behind the ramps: short arms carry the zigzag, the tops lean over and carry the switch and the top rail
  for (const M of D.frame.masts) { rod('Masts', 2.2, [M.x, top, M.z], [M.x, 120, M.z], [M.x, 220, M.z], [M.x, M.bend, M.z], ...M.over); foot(M.x, M.z, 2.2); for (const [k, x] of M.arms) { let s = 0, best = 1e9; /* to the back rail, level: there is no room for anything under a ramp */ for (const t of ties) if (t.track === k) { const p = T[k].p(t.s), d = Math.abs(p[0] - x) + Math.abs(p[2] + 55); if (d < best) { best = d; s = t.s; } } const q = add(add(T[k].p(s), T[k].n_(s), -REACH - 0.9), [0, 0, -1], GAUGE / 2 + 0.6), w = M.z + (q[2] - M.z) * 0.45; rod('Masts', 1.3, [M.x, q[1] - 3, M.z], [M.x + (q[0] - M.x) * 0.3, q[1] - 2.4, w], q); } }
  // ---- uprights with a swan neck: [track, s, foot x, foot z]
  for (const [k, s, x, z] of D.frame.posts) { const q = under(k, snap(k, s)), y = q[1] - Math.max(9, Math.hypot(q[0] - x, q[2] - z) * 1.1); rod('Uprights', 1.7, [x, top, z], [x, top + (y - top) * 0.5, z], [x, y, z], [x + (q[0] - x) * 0.55, q[1] - 5, z + (q[2] - z) * 0.55], q); foot(x, z); }
  for (const s of D.frame.low) { const q = under('ret', snap('ret', s)); rod('ReturnPosts', 1.4, [q[0], top, q[2]], [q[0], (top + q[1]) / 2, q[2]], q); foot(q[0], q[2], 1.6); }
  // ---- funnel: two stands at the back that fork into the rim
  for (const F of D.frame.funnel) { const a = F.at * RAD, R = D.funnel.rim, p = [D.funnel.x + R * Math.cos(a), D.funnel.rimY, D.funnel.z + R * Math.sin(a)]; rod('FunnelStand', 1.7, [F.x, top, F.z], [F.x, 180, F.z], [F.x, 290, F.z], [F.x + (p[0] - F.x) * 0.4, p[1] - 10, F.z + (p[2] - F.z) * 0.4], p); foot(F.x, F.z); }
  // ---- bars: two stringers under the nodes, on four posts
  const B = D.bars, half = (i) => 0.276 * (B.long[0] + (B.long[1] - B.long[0]) * i / (B.count - 1)), at = (i, side) => [B.x - B.pitch * i, B.y - B.drop * i - B.thick - 3.6, B.z + side * half(i)];
  for (const side of [-1, 1]) { rod('BarFrame', 1.7, at(-0.62, side), at(2, side), at(5, side), at(B.count - 1 + 0.42, side)); for (const i of [0.5, 5.5]) { const p = at(i, side); rod('BarFrame', 1.7, [p[0], top, p[2]], [p[0], (top + p[1]) / 2, p[2]], p); foot(p[0], p[2]); } }
  // ---- tipping beam: a pair of bearings and the bow that stops the balls
  const E = D.beam; for (const side of [-1, 1]) { const z = E.z + side * E.stand; rod('BeamStand', 1.7, [E.x, top, z], [E.x, 60, z], [E.x, E.y, z]); foot(E.x, z); }
  const st = D.stopper; rod('BeamStand', 1.3, [st.x - 2, top, st.z], [st.x - 2, st.y - 16, st.z], [st.x - 1, st.y - 3, st.z - 2], [st.x, st.y, st.z - 9], [st.x, st.y, E.z], [st.x, st.y, E.z - 9]); foot(st.x - 2, st.z);
  return { rails, ties, rods, feet, spans };
}
/** Smooth centre line of a rod, for measuring and drawing. */
export function rodPoints(r, per = 10) { const P = r.pts, at = (i) => (i < 0 ? add(P[0], add(P[0], P[1], -1)) : i >= P.length ? add(P[P.length - 1], add(P[P.length - 1], P[P.length - 2], -1)) : P[i]), out = []; for (let i = 0; i < P.length - 1; i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; for (let j = 0; j < per; j++) { const u = j / per; out.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3))); } } out.push(P[P.length - 1]); return out; }
/** The hoop behind the switch: it stops the ball so that it drops straight down. */
export const hoopLine = (W) => [[-13, -4, -11.4], [-13.5, 10, -9], [-12, 24, -8.1], [0, 30, -8.1], [12, 24, -8.1], [13.5, 10, -9], [13, -4, -11.4]].map(([x, y, z]) => [W.x + x, W.y + y, W.z + z]);
/** The upright in the middle of the hoop is what the ball really runs into. */
export const stopLine = (W) => [[0, 30, -8.1], [0, 22, -8.1], [0, 10, -8.1], [0, 2, -9.6], [0, -1, -12]].map(([x, y, z]) => [W.x + x, W.y + y, W.z + z]);
/** Guard wire along the bars, and its three little posts. side: -1 back, +1 front. */
export function guardLines(A, side) {
  const on = (i, up = 0, out = 10) => [A.x - A.pitch * i, A.y - A.drop * i + 9 + up, A.z + side * out], foot = (i) => [A.x - A.pitch * i, A.y - A.drop * i - A.thick - 3.6, A.z + side * 0.276 * (A.long[0] + (A.long[1] - A.long[0]) * i / (A.count - 1))];
  return { rail: [add(on(-0.5, -5, 14), [5, 0, 0]), on(-0.4), on(3), on(6.6), on(7.35), on(7.6, -5, 13)], posts: [0.5, 3.5, 6.5].map((i) => { const a = foot(i), b = on(i); return [a, [a[0], (a[1] + b[1]) / 2, a[2] + (b[2] - a[2]) * 0.4], b]; }) };
}
export { WIRE, GAUGE };
