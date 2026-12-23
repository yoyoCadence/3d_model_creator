// Walschaerts valve gear, solved as a linkage. Side view: z forward, y up, centimetres. One side of the engine.
// a: how far the wheels have turned (radians, + = forward). phase: where the crank pin of this side sits, from the top, at a = 0.
// cut: the reverser, 1 = full forward gear, 0 = mid gear, -1 = full backward gear.
const { hypot, sqrt, sin, cos, atan2, PI } = Math;

/** crossing of two circles, the one on the left when going from a to b if side > 0 */
function meet(a, ra, b, rb, side) {
  const dz = b[1] - a[1], dy = b[0] - a[0], d = hypot(dz, dy), k = (ra * ra - rb * rb + d * d) / (2 * d), h = sqrt(Math.max(0, ra * ra - k * k)) * side;
  return [a[0] + (dy * k - dz * h) / d, a[1] + (dz * k + dy * h) / d];
}

/** the middle of the slot at s below the trunnion, from the trunnion, link upright: [y, z] */
export function slot(G, s) {
  const y = G.link[0] - (G.valve.y + G.ab), z = G.link[1] - G.valve.z0, w = s / G.radius;   // from the arc's centre to the trunnion
  return [y * cos(w) + z * sin(w) - y, z * cos(w) - y * sin(w) - z];
}

/** where the reversing arm stands in a gear: its end is a swivelling block on the tail of the radius rod. [y, z] */
const arms = new Map();
export function arm(G, cut) {
  const key = Math.round(cut * 1e6); if (arms.has(key)) return arms.get(key);
  const [dy, dz] = slot(G, cut * G.die), d = [G.link[0] + dy, G.link[1] + dz], A = [G.valve.y + G.ab, G.valve.z0], n = hypot(d[0] - A[0], d[1] - A[1]), u = [(d[0] - A[0]) / n, (d[1] - A[1]) / n];
  const w = [A[0] - G.shaft[0], A[1] - G.shaft[1]], b = w[0] * u[0] + w[1] * u[1], k = -b - sqrt(b * b - (w[0] ** 2 + w[1] ** 2 - G.arm ** 2));   // the line of the rod, link upright, meets the arm's circle
  const e = [A[0] + u[0] * k, A[1] + u[1] * k]; if (arms.size > 500) arms.clear(); arms.set(key, e); return e;
}

/** combination lever: A (radius rod) on top, B (valve spindle, stays at the valve's height), C (union link) at the foot */
function lever(G, die, pin, z, f) {
  const err = (z, f) => { const A = [G.valve.y + G.ab * cos(f), z - G.ab * sin(f)], C = [G.valve.y - G.bc * cos(f), z + G.bc * sin(f)]; return [hypot(A[0] - die[0], A[1] - die[1]) - G.radius, hypot(C[0] - pin[0], C[1] - pin[1]) - G.union]; };
  for (let i = 0; i < 12; i++) {
    const e = err(z, f), d = 1e-5, p = err(z + d, f), q = err(z, f + d), a1 = (p[0] - e[0]) / d, a2 = (p[1] - e[1]) / d, b1 = (q[0] - e[0]) / d, b2 = (q[1] - e[1]) / d, D = a1 * b2 - b1 * a2;
    const dz = (e[0] * b2 - b1 * e[1]) / D, df = (a1 * e[1] - a2 * e[0]) / D; z -= dz; f -= df; if (Math.abs(dz) + Math.abs(df) < 1e-10) break;
  }
  return { A: [G.valve.y + G.ab * cos(f), z - G.ab * sin(f)], B: [G.valve.y, z], C: [G.valve.y - G.bc * cos(f), z + G.bc * sin(f)], lean: f };
}

/** every joint of the gear as [y, z] */
export function solve(G, a, phase, cut) {
  const t = a + phase, at = (r, w) => [G.axle.y + r * cos(w), G.axle.z + r * sin(w)];
  const pin = at(G.crank, t);                                                    // main crank pin
  const head = [G.axle.y, pin[1] + sqrt(G.rod ** 2 - (pin[0] - G.axle.y) ** 2)]; // crosshead, slides on the cylinder's axis
  const ret = at(G.ecc, t - PI / 2);                                             // end of the return crank, a quarter turn behind the pin
  const foot = meet(ret, G.eccRod, G.link, G.foot, 1);                           // foot of the expansion link
  const tilt = atan2(foot[1] - G.link[1], G.link[0] - foot[0]);                  // swing of the link, 0 = upright, + = foot forward
  const drop = [G.axle.y - G.drop, head[1] + G.armAt], end = arm(G, cut);        // pin of the crosshead's drop arm; end of the reversing arm
  // The die block sits where the rod, held by the reversing arm behind the link, crosses the slot. It therefore slips a little in
  // the slot on every turn, as it does in the real thing. Secant steps on the distance of the arm's end from the rod's line.
  const place = (s) => {
    const [dy, dz] = slot(G, s), die = [G.link[0] + dy * cos(tilt) + dz * sin(tilt), G.link[1] - dy * sin(tilt) + dz * cos(tilt)], l = lever(G, die, drop, G.valve.z0, 0);
    return { s, die, l, off: ((die[0] - l.A[0]) * (end[1] - l.A[1]) - (die[1] - l.A[1]) * (end[0] - l.A[0])) / G.radius };
  };
  let p = place(cut * G.die), q = place(cut * G.die + 0.5);
  for (let i = 0; i < 8 && Math.abs(q.off) > 1e-9; i++) { const n = place(q.s - q.off * (q.s - p.s) / (q.off - p.off)); p = q; q = n; }
  return { pin, head, ret, foot, tilt, die: q.die, slip: q.s - cut * G.die, drop, end, ...q.l, valve: q.l.B[1] - G.valve.z0 };
}

/** What the valve does over a turn, front end of the cylinder, inside admission: shares of the stroke in % and the largest opening. */
export function events(G, cut, dir = 1, steps = 3600) {
  const z0 = G.axle.z + G.rod - G.crank, on = []; let open = 0;
  for (let i = 0; i < steps; i++) {
    const a = dir * i / steps * 2 * PI, q = solve(G, a, PI / 2, cut), stroke = 1 - (q.head[1] - z0) / (2 * G.crank);   // 0 at the front dead centre, where a = 0
    const steam = q.valve - G.lap, out = -(q.valve + G.exLap); open = Math.max(open, steam); on.push({ i, stroke, back: i >= steps / 2, steam: steam > 0, out: out > 0 });
  }
  const flip = (k, v) => on.filter((e, i) => e[k] === v && on[(i + steps - 1) % steps][k] !== v), pc = (e) => (e ? +(e.stroke * 100).toFixed(1) : null);
  return { lead: +(solve(G, 0, PI / 2, cut).valve - G.lap).toFixed(2), open: +open.toFixed(2), cutoff: pc(flip('steam', false)[0]), release: pc(flip('out', true)[0]), compression: pc(flip('out', false)[0]), admission: pc(flip('steam', true)[0]) };
}
