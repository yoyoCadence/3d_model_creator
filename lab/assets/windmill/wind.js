// The wind on the sails. Each sail is cut into rings; for every ring the air is slowed until its loss of momentum matches the force on the lattice
// (blade element momentum method). This gives the twist of the sails, the power at any wind, and how fast the mill turns with its stones.
import { D, setWeather, lerp, clamp, smooth, RATIO } from './size.js';
const { sin, cos, atan, atan2, abs, max, min, PI, sqrt, exp } = Math, RAD = PI / 180, S = D.sail, RHO = 1.22, CHORD = S.wide + S.lead;
export const TSR = 2.6;                                                                            // tip speed over wind speed the sails are made for (Smeaton's sails: 2.6)
const ALPHA = 9 * RAD;                                                                             // angle between air and cloth the twist aims for
/** Twist ("weather"): where the air comes from at the radius r, less the angle the cloth wants; millwrights stop at about 25 degrees. */
export const weather = (r) => { const w = (x) => 2 / 3 * atan(S.R / (TSR * x)) - ALPHA; return min(25 * RAD, w(max(0.6, r))) - 0.006; };
setWeather(weather);

/** How much of the lattice is covered at the radius r. state 0 = all cloth, 1 = the outer third rolled up, 2 = only a corner near the shaft, 3 = bare laths. */
export const CLOTH = [[1, 1], [0.66, 1], [0.36, 0.85], [0.0, 0.0]];
export const cover = (r, state) => { const i = min(2, Math.floor(state)), f = state - i, [a, wa] = CLOTH[i], [b, wb] = CLOTH[i + 1], end = lerp(a, b, f), w = lerp(wa, wb, f), u = (r - S.from) / (S.to - S.from); return w * smooth(end + 0.09, end - 0.03, u); };
/** Lift and drag of a rough, open sail: straight line to the stall, then a flat plate. */
function polar(al, cov) {
  const s = Math.sign(al), a = abs(al), stall = smooth(10 * RAD, 40 * RAD, a), lift = lerp(4.3 * a, 1.9 * sin(a) * cos(a), stall), drag = lerp(0.1 + 0.9 * a * a, 1.75 * sin(a) ** 2 + 0.08, stall);
  return [s * lift * lerp(0.16, 1, cov), lerp(0.32 * (0.35 + 0.65 * sin(a)), drag, cov)];
}
/** Power and torque numbers of the wheel at one tip speed ratio: { cp, cq, ct }. */
export function wheel(lambda, state = 0, N = 24) {
  let q = 0, th = 0; const r0 = S.from - 0.15, dr = (S.to - r0) / N;
  for (let k = 0; k < N; k++) {
    const r = r0 + (k + 0.5) * dr, x = lambda * r / S.R, sg = 4 * CHORD / (2 * PI * r), b = weather(r), cov = cover(r, state); let a = 0.2, t = 0, cn = 0, ct = 0, w2 = 1;
    for (let i = 0; i < 160; i++) {
      const u = 1 - a, v = x * (1 + t), ph = atan2(u, v), [cl, cd] = polar(ph - b, cov); cn = cl * cos(ph) + cd * sin(ph); ct = cl * sin(ph) - cd * cos(ph); w2 = u * u + v * v;
      const F = max(0.12, 2 / PI * Math.acos(min(1, exp(-2 * (S.R * 1.005 - r) / (r * max(0.08, sin(ph))))))), C = sg * w2 * cn / F, na = C < 0.96 ? (1 - sqrt(max(0, 1 - C))) / 2 : min(0.62, 0.143 + sqrt(max(0, 0.0203 - 0.6427 * (0.889 - C)))), nt = clamp(sg * w2 * ct / (4 * F * max(0.15, 1 - na) * max(0.15, x)), -0.4, 0.8);
      const e = abs(na - a) + abs(nt - t); a += (na - a) * 0.15; t += (nt - t) * 0.15; if (e < 1e-5) break;
    }
    q += sg * w2 * ct * 2 * PI * r * r * dr; th += sg * w2 * cn * 2 * PI * r * dr;
  }
  const A = PI * S.R ** 2, cq = q / (A * S.R); return { cq, cp: cq * lambda, ct: th / A };
}
const LM = 40, STEP = 0.18, CQ = CLOTH.map((_, s) => Array.from({ length: LM }, (_, i) => wheel(max(0.02, i * STEP), s, 12).cq));
const look = (row, l) => { const i = clamp(l / STEP, 0, LM - 1.001), k = Math.floor(i); return lerp(row[k], row[k + 1], i - k); };
/** Torque on the windshaft in N m: wind in m/s, turning at w rad/s, cloth state, cap turned out of the wind by yaw. */
export function torque(V, w, state = 0, yaw = 0) { const U = max(0.01, V * max(0, cos(yaw))), l = abs(w) * S.R / U, i = min(2, Math.floor(state)); return 0.5 * RHO * U * U * PI * S.R ** 3 * lerp(look(CQ[i], l), look(CQ[i + 1], l), state - i); }

// ---- the rest of the mill, as the windshaft feels it
export const LOAD = { stone: 3300, rub: 420, brake: 32000, inertia: 98000 };                         // N m for one pair of stones, N m of friction, N m of the brake, kg m2
const grip = (w) => clamp(abs(w) / 0.03);
/** What one pair of stones asks for, N m: the miller lifts the runner to start and lets it down as the mill gathers speed. */
const grind = (w) => LOAD.stone * (0.22 + 0.78 * smooth(0.15, 1.35, w));
/** Steps the mill by dt. s = { a, w } angle and speed of the windshaft. Returns the power that reaches the stones, in watts. */
export function step(s, dt, { wind, cloth = 0, yaw = 0, brake = 0, pairs = 1, quick = 1 }) {
  const drive = torque(wind, s.w, cloth, yaw), hold = LOAD.rub + grind(s.w) * pairs + LOAD.brake * brake;
  if (s.w < 0.03 && drive <= hold) { s.w = 0; return 0; }
  s.w = max(0, s.w + (drive - hold * grip(s.w || 1)) / LOAD.inertia * dt * quick); if (s.w < 0.03 && drive <= hold) s.w = 0; s.a += s.w * dt; return grind(s.w) * pairs * s.w;
}
/** Speed the mill settles at (rad/s). */
export function steady(o) { const s = { a: 0, w: 0.4 }; for (let i = 0; i < 6000; i++) step(s, 0.05, { ...o, quick: 1 }); return s.w; }
export const ends = (w) => w * 60 / (2 * PI) * 4, stoneRpm = (w) => w * 60 / (2 * PI) * RATIO.stone, flour = (watts) => watts / 60;   // sails passing the door per minute; turns per minute; kg an hour at 60 Wh to the kilo
