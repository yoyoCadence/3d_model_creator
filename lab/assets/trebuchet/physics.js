// The shot, worked out from the equations of motion. SI units, x forward (where the stone goes), y up. No three.js here.
// Three angles: th of the beam (long arm, from +x), ps of the counterweight box and ph of the sling. Lagrange with M(q)·q″ = f(q, q′);
// while the stone still lies in the trough one more row holds it at the height of the planks, and its pull is what the planks carry.
import { D } from './size.js';
const { sin, cos, PI, hypot, max, abs, sign } = Math, G = 9.81;

/** Moment of inertia of the beam about the axle, and its weight times the distance of its middle: a bar that gets thinner towards the tip. */
export const BEAM = (() => { let I = 0, S = 0, m = 0; const n = 400, a = -D.short - D.beam.back, b = D.long; for (let i = 0; i < n; i++) { const x = a + (b - a) * (i + 0.5) / n, w = D.beam.w(x) * D.beam.h(x) * D.ash * (b - a) / n; m += w; S += w * x; I += w * x * x; } return { m, S, I }; })();
export const start = () => { const th = D.cocked, tip = [D.long * cos(th), D.axle + D.long * sin(th)], dy = D.trough - tip[1]; return { th, tip, dy }; };

/** Solves a small set of equations; A is n rows of n + 1. */
function solve(A) { const n = A.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (abs(A[r][i]) > abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c]; } } return A.map((r, i) => r[n] / r[i]); }

/** One machine. mass: counterweight in kg, stone: kg, sling: m, hook: angle of the iron prong against the beam in radians. */
export function createShot({ mass = 2000, stone = 15, sling = 5, hook = D.hook } = {}) {
  const s0 = start(), L1 = D.long, L2 = D.short, L3 = D.hang, L4 = sling, H = D.axle, box = mass, Ic = box * D.boxGyr ** 2, r = D.stoneR(stone), area = PI * r * r, M = {
    t: 0, th: s0.th, ps: -PI / 2, ph: 0, w: [0, 0, 0], stone: [0, 0], v: [0, 0], phase: 'ready', slid: 0, planks: 0, pull: 0, best: 0, released: null, landed: null, energy: 0, mass, kg: stone, sling, r };
  M.ph = Math.asin(max(-1, (D.trough + r - s0.tip[1]) / L4)); if (cos(M.ph) < 0) M.ph = PI - M.ph;                                                   // the stone lies forward of the tip, under the machine
  const place = () => { M.tip = [L1 * cos(M.th), H + L1 * sin(M.th)]; M.pin = [-L2 * cos(M.th), H - L2 * sin(M.th)]; M.box = [M.pin[0] + L3 * cos(M.ps), M.pin[1] + L3 * sin(M.ps)]; if (!M.released) { M.stone = [M.tip[0] + L4 * cos(M.ph), M.tip[1] + L4 * sin(M.ph)]; M.v = [-L1 * sin(M.th) * M.w[0] - L4 * sin(M.ph) * M.w[2], L1 * cos(M.th) * M.w[0] + L4 * cos(M.ph) * M.w[2]]; } }; place();
  /** Accelerations for a state; slide: the stone is on the planks. */
  function acc(th, ps, ph, a, b, c, slide, off, brake) {
    const m = off ? 0 : stone + D.pouch, I1 = BEAM.I + box * L2 * L2 + m * L1 * L1, I2 = Ic + box * L3 * L3, I3 = off ? 1 : m * L4 * L4, k12 = -box * L2 * L3 * cos(th - ps), k13 = m * L1 * L4 * cos(th - ph), s12 = -box * L2 * L3 * sin(th - ps), s13 = m * L1 * L4 * sin(th - ph);
    const load = box * G + BEAM.m * G, rub = D.rub * D.axleR * load * (abs(a) < 0.02 ? a / 0.02 : sign(a)), rub2 = D.rub * D.pinR * box * G * (abs(b - a) < 0.02 ? (b - a) / 0.02 : sign(b - a));
    const f1 = -s12 * b * b - s13 * c * c - G * cos(th) * (BEAM.S - box * L2 + m * L1) - rub + rub2 - brake * a - D.air * a * abs(a), f2 = s12 * a * a - box * G * L3 * cos(ps) - rub2 - brake * 0.3 * b, f3 = off ? 0 : s13 * a * a - m * G * L4 * cos(ph), A = [[I1, k12, k13, f1], [k12, I2, 0, f2], [k13, 0, I3, f3]];
    if (!slide) return [...solve(A), 0];
    // y of the stone stays: L1 cos th·th″ + L4 cos ph·ph″ = L1 sin th·th′² + L4 sin ph·ph′²; N pushes up, the rub of the planks along x
    const jy1 = L1 * cos(th), jy3 = L4 * cos(ph), jx1 = -L1 * sin(th), jx3 = -L4 * sin(ph), vx = jx1 * a + jx3 * c, mu = -D.plank * (abs(vx) < 0.05 ? vx / 0.05 : sign(vx));
    return solve([[A[0][0], A[0][1], A[0][2], -(jy1 + mu * jx1), f1], [A[1][0], A[1][1], 0, 0, f2], [A[2][0], 0, A[2][2], -(jy3 + mu * jx3), f3], [jy1, 0, jy3, 0, L1 * sin(th) * a * a + L4 * sin(ph) * c * c]]);
  }
  M.fire = () => { if (M.phase === 'ready') { M.phase = 'slide'; M.t0 = M.t; } };
  /** Angle from the beam to the sling, past straight = 0. The loop slips off the prong when it gets down to `hook`. */
  M.slack = () => { let d = M.ph - M.th; while (d < -PI) d += 2 * PI; while (d > PI) d -= 2 * PI; return d; };
  M.step = (h, brake = 0) => {
    M.t += h; if (M.phase === 'ready') return M; const off = !!M.released, slide = M.phase === 'slide', y = [M.th, M.ps, M.ph], w = M.w; let N = 0;
    const f = (q, v) => { const a = acc(q[0], q[1], q[2], v[0], v[1], v[2], slide, off, brake); N = a[3] ?? 0; return a; }, add = (q, k, s) => q.map((x, i) => x + k[i] * s), k1 = f(y, w), v2 = add(w, k1, h / 2), k2 = f(add(y, w, h / 2), v2), v3 = add(w, k2, h / 2), k3 = f(add(y, v2, h / 2), v3), v4 = add(w, k3, h), k4 = f(add(y, v3, h), v4);
    [M.th, M.ps, M.ph] = y.map((x, i) => x + h / 6 * (w[i] + 2 * v2[i] + 2 * v3[i] + v4[i])); M.w = w.map((x, i) => x + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])); if (off) { M.w[2] = 0; M.ph = y[2]; } M.planks = slide ? N : 0;
    if (off && !M.landed) { const sp = hypot(...M.v), k = 0.5 * D.rho * D.cd * area * sp / stone; M.v = [M.v[0] - k * M.v[0] * h, M.v[1] - (G + k * M.v[1]) * h]; M.stone = [M.stone[0] + M.v[0] * h, M.stone[1] + M.v[1] * h]; M.best = max(M.best, M.stone[1]); if (M.stone[1] < r) { M.landed = { x: M.stone[0], t: M.t - M.t0, high: M.best, v: hypot(...M.v), dir: Math.atan2(M.v[1], M.v[0]) }; M.stone[1] = r; } }
    const S = off ? M.stone : null; place(); if (S) M.stone = S;
    if (slide && N <= 0) M.phase = 'swing';
    if (M.phase === 'swing') { const d = M.slack(); if (d < hook) { M.phase = 'off'; M.released = { t: M.t - M.t0, v: hypot(...M.v), angle: Math.atan2(M.v[1], M.v[0]), th: M.th, x: M.stone[0], y: M.stone[1] }; M.best = M.stone[1]; } }
    return M;
  };
  /** Energy of everything that moves or hangs, in joules. */
  M.total = () => { const kg = M.released ? stone : stone + D.pouch, [a, b, c] = M.w, vt = [-L1 * sin(M.th) * a, L1 * cos(M.th) * a], vb = [L2 * sin(M.th) * a - L3 * sin(M.ps) * b, -L2 * cos(M.th) * a + L3 * cos(M.ps) * b], vs = M.released ? M.v : [vt[0] - L4 * sin(M.ph) * c, vt[1] + L4 * cos(M.ph) * c]; return 0.5 * BEAM.I * a * a + 0.5 * box * (vb[0] ** 2 + vb[1] ** 2) + 0.5 * Ic * b * b + 0.5 * kg * (vs[0] ** 2 + vs[1] ** 2) + G * (BEAM.S * sin(M.th) + box * M.box[1] + kg * M.stone[1]); };
  return M;
}
/** Fires and follows the stone to the ground. */
export function range(o, h = 1 / 2000) { const s = createShot(o); s.fire(); while (!s.landed && s.t < 30) s.step(h); return { far: s.landed?.x ?? 0, high: s.landed?.high ?? 0, time: s.landed?.t ?? 0, v: s.released?.v ?? 0, angle: (s.released?.angle ?? 0) * 180 / PI, at: s.released?.t ?? 0, th: (s.released?.th ?? 0) * 180 / PI, x: s.released?.x }; }
