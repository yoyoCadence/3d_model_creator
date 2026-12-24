// The escapement, worked out. No three.js here. Millimetres and radians. The escape wheel sits at the origin, the lever's pivot straight above it, the balance above that; the wheel turns clockwise.
// Shapes follow from the angles a watchmaker chooses (S); the motion follows from the shapes: at every position of the lever the wheel runs forward until a tooth touches a stone.
const { sin, cos, tan, atan2, sqrt, hypot, PI, min, max, floor } = Math;
export const RAD = PI / 180, TAU = 2 * PI;
export const S = {
  teeth: 15, R: 3.3, tooth: 4.5, stone: 6, drop: 1.5,        // tip circle of the wheel; width of a tooth and of a stone and the free fall, in degrees of the wheel (they add up to half a pitch)
  lock: 1.6, liftStone: 5.4, liftTooth: 3, run: 0.35, draw: 13, // in degrees of the lever: depth of locking, lift by the stone's face, by the tooth's face, run to the banking; draw = lean of the locking face
  lever: 4.6, pin: 0.86, swing: 270, beat: 0.2,              // pivot of the lever to the balance, radius of the ruby pin, swing of the balance to either side in degrees, seconds a beat
};
const deg = (a) => a * RAD, polar = (r, a) => [r * cos(a), r * sin(a)], turn = ([x, y], a, c = [0, 0]) => { const u = x - c[0], v = y - c[1], k = cos(a), s = sin(a); return [c[0] + u * k - v * s, c[1] + u * s + v * k]; };
export const P = [0, S.R / cos(deg(30))], B = [0, P[1] + S.lever];                        // pivots of lever and balance
export const LIFT = S.liftStone + S.liftTooth, BANK = (S.lock * 2 + LIFT + S.run * 2 - S.lock) / 2, FREE = BANK - S.lock - S.run;   // banking angle, and the angle at which a stone lets go of its tooth (degrees)
/** Stones in the frame of the lever at rest in the middle: corners lock, let-off, back, top. Entry stone: the tooth travels towards the pivot; exit stone: away from it. */
function stone(at, side) {
  const f = deg(FREE) * side, lock = turn(polar(S.R, deg(at)), -f, P), off = turn(polar(S.R, deg(at - S.stone)), -(f - deg(S.liftStone) * side), P), out = deg(at) - f, face = out - deg(S.draw), len = 1.5;
  const top = [lock[0] + len * cos(face), lock[1] + len * sin(face)], w = [off[0] - lock[0], off[1] - lock[1]], along = w[0] * cos(face) + w[1] * sin(face), across = [w[0] - along * cos(face), w[1] - along * sin(face)];
  return { lock, off, top, back: [top[0] + across[0], top[1] + across[1]], face };
}
export const ENTRY = stone(120, 1), EXIT = stone(60, -1), ring = (s) => [s.lock, s.off, s.back, s.top];
/** Heel of a tooth: as far out as the let-off corner is when the lift by the tooth's face is over (the smaller of the two stones). */
const heelR = min(...[[ENTRY, 1], [EXIT, -1]].map(([s, k]) => hypot(...turn(s.off, deg((FREE - LIFT) * k), P))));
/** One tooth, locking corner at angle 0; travel is clockwise, so the heel trails at a positive angle. */
export const TOOTH = [polar(S.R, 0), polar(heelR, deg(S.tooth)), polar(S.R * 0.93, deg(S.tooth + 0.9)), polar(S.R * 0.8, deg(11.6)), polar(S.R * 0.78, deg(6.4)), polar(S.R * 0.92, deg(1.9))];
export const HEEL = heelR;
const crossings = (r, a, b) => { const d = [b[0] - a[0], b[1] - a[1]], A = d[0] ** 2 + d[1] ** 2, H = a[0] * d[0] + a[1] * d[1], C = a[0] ** 2 + a[1] ** 2 - r * r, D = H * H - A * C; if (D < 0) return []; const q = sqrt(D); return [(-H - q) / A, (-H + q) / A].filter((t) => t >= 0 && t <= 1).map((t) => atan2(a[1] + d[1] * t, a[0] + d[0] * t)); };
const mod = (a, m) => ((a % m) + m) % m, PITCH = TAU / S.teeth;
/** How far the wheel (a tooth at angle a) can still turn clockwise before it touches a stone, with the lever at angle phi. The whole contact problem in closed form: corners run on circles. */
export function free(a, phi) {
  let best = 9, by = null; for (const s of [ENTRY, EXIT]) { const Q = ring(s).map((p) => turn(p, phi, P)); for (let i = 0; i < 4; i++) { const u = Q[i], v = Q[(i + 1) % 4];
    for (const c of TOOTH) for (const b of crossings(hypot(...c), u, v)) { const g = mod(atan2(c[1], c[0]) + a - b, PITCH); if (g < best) { best = g; by = [s === ENTRY ? 'entry' : 'exit', i ? (i === 3 ? 'lock' : 'side') : 'impulse']; } }
    const r = hypot(...u), c0 = atan2(u[1], u[0]); for (let k = 0; k < TOOTH.length; k++) for (const b of crossings(r, TOOTH[k], TOOTH[(k + 1) % TOOTH.length])) { const g = mod(b + a - c0, PITCH); if (g < best) { best = g; by = [s === ENTRY ? 'entry' : 'exit', i === 1 && k === 0 ? 'tooth' : `corner${i}-${k}`]; } } } }
  return { gap: best, by };
}
/** Angle of the lever while the ruby pin is in its fork; outside it lies on its banking. */
export const fork = (beta) => { const f = -atan2(S.pin * sin(beta), S.lever - S.pin * cos(beta)), b = deg(BANK); return Math.abs(beta) > PI / 2 ? -b * Math.sign(beta) : max(-b, min(b, f)); };
// One whole swing: lever from banking to banking and back. TABLE[dir][i] = angle of a tooth at the entry stone.
const STEPS = 240, BACK = deg(0.9), first = (() => { let a = deg(121); const f = free(a, deg(BANK)); return a - f.gap; })();
const march = () => { const out = [[], []], why = [[], []]; let a = first; for (const k of [0, 1]) for (let i = 0; i <= STEPS; i++) { const phi = deg(BANK) * (1 - 2 * i / STEPS) * (k ? -1 : 1), g = free(a + BACK, phi); a = a + BACK - g.gap; out[k].push(a); why[k].push(g.by); } return { out, why }; };
const { out: TABLE, why: WHY } = march(); export { TABLE, WHY, STEPS, first };
/** Everything at x swings of the balance (one swing there and back = two beats). Angles: balance, lever, wheel (a tooth stands at `wheel`). */
export function at(x) {
  const n = floor(x + 1e-9), u = x - n, beta = deg(S.swing) * sin(TAU * u), lever = fork(beta), k = cos(TAU * u) >= 0 ? 0 : 1, i = (1 - lever / deg(BANK) * (k ? -1 : 1)) / 2 * STEPS, j = min(STEPS - 1, max(0, floor(i)));
  const a = TABLE[k][j] + (TABLE[k][j + 1] - TABLE[k][j]) * min(1, max(0, i - j)); return { beta, lever, wheel: a - PITCH * n - (u > 0.75 ? PITCH : 0), k };
}
