// Water in the pump as short streaks that follow the real path: eye, passage between two vanes, volute, nozzle. All speeds are the real ones divided by SLOW, like the shaft.
import * as K from '../../kit/index.js';
import { D, volA, volR } from './sheet.js';
import { vaneFront, turnOf } from './cast.js';
import { vaneAngle } from './parts.js';
import { SLOW } from './physics.js';
const { TAU, clamp, lerp, range } = K, I = D.imp, V = D.vol, TH = V.th * K.RAD;
const N0 = V.nozzle, LEN = N0.reduce((s, p, i) => (i ? [...s, s[i - 1] + Math.hypot(p[0] - N0[i - 1][0], p[1] - N0[i - 1][1])] : [0]), []);
const onNozzle = (s) => { let i = 0; while (i < LEN.length - 2 && s > LEN[i + 1]) i++; const t = (s - LEN[i]) / (LEN[i + 1] - LEN[i]), [a, b] = [N0[i], N0[i + 1]]; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], clamp(t))]; };
const shroudX = (r) => lerp(-14, I.tip[1], clamp((r - 18) / 26) ** 0.6), START = -96, STOP = LEN[LEN.length - 1] + 40;

export class Flow {
  constructor(count = 48, seed = 7) { const R = K.rng(seed); this.p = range(count, (i) => ({ r0: 6 + 28 * Math.sqrt((i + 0.5) / count), a0: i * 2.39996, v: 0.18 + 0.64 * R(), w: R() * 2 - 1, q: R(), stage: 0, x: START - 90 * R(), r: 0, th: 0, off: 0, s: 0, at: [0, 0, 0], dir: [1, 0, 0], speed: 0, on: false })); this.p.forEach((q) => this.spawn(q, q.x)); }
  spawn(q, x = START) { q.stage = 0; q.x = x; q.r = q.r0; q.th = q.a0; q.on = true; q.at = this.place(q); }
  place(q) {
    if (q.stage === 0) return [q.x, q.r * Math.sin(q.th), q.r * Math.cos(q.th)];
    if (q.stage < 3) return [q.x, q.r * Math.sin(q.th), q.r * Math.cos(q.th)];
    const [y, z, r] = onNozzle(q.s); return [-1 + q.w * r * 0.55, y, z + (q.q - 0.5) * r];
  }
  /** One step of dt seconds of shown time. angle: how far the impeller has turned (as shown), rate: its shown speed in rad/s. */
  move(q, dt, { Q, n, angle, rate }) {
    const k = 1000 / SLOW, flow = Q / 3600, u2 = n * Math.PI / 30 * I.r / 1000; // m3/s, m/s
    if (q.stage === 0) { q.x += flow / (Math.PI * 0.0381 ** 2) * k * dt * (1.25 - 0.4 * (q.r0 / 34) ** 2); const lead = lerp(-13, -22, clamp((q.r - 19) / 16)); if (q.x > lead) { q.stage = 1; q.r = Math.max(q.r, 21); q.x = lead; q.off = q.th - angle - vaneAngle(q.r); const s = TAU / I.vanes, f = q.off / s, j = Math.floor(f); q.off = (j + 0.2 + 0.6 * (f - j)) * s; } }
    else if (q.stage === 1) { const b = (shroudX(q.r) - vaneFront(q.r)) / 1000; q.r += flow / (TAU * q.r / 1000 * b * 0.82) * k * dt; q.th = angle + vaneAngle(q.r) + q.off; q.x += (lerp(vaneFront(q.r), shroudX(q.r), q.v) - q.x) * Math.min(1, dt * 9); if (q.r > I.r) { q.stage = 2; q.turn = turnOf(Math.sin(q.th), Math.cos(q.th)); } }
    else if (q.stage === 2) { const c = u2 * 0.5, f0 = q.turn; q.th += c / (q.r / 1000) * k * dt / 1000 * 1; q.turn = turnOf(Math.sin(q.th), Math.cos(q.th)); const f = q.turn, goal = volR(f) + volA(f) * 0.62 * q.w; q.r += (Math.max(goal, I.r + 2) - q.r) * Math.min(1, dt * 2.6); q.x += (-1 + volA(f) * 0.6 * (q.v - 0.5) * 2 - q.x) * Math.min(1, dt * 3); if (f0 > 0.9 && f >= 0.965 || f < f0 - 0.5) { if (Q > 0.4) { q.stage = 3; q.s = Math.max(0, Math.atan2(q.at[1], q.at[2]) * q.r - 20); const P = onNozzle(q.s); q.w = clamp((q.at[0] + 1) / (P[2] * 0.55), -1, 1); q.q = clamp((q.at[2] - P[1]) / P[2] + 0.5); } } }
    else { const A = Math.PI * (onNozzle(Math.min(q.s, STOP - 41))[2] / 1000) ** 2; q.s += Math.max(flow / A, 0.02) * k * dt; if (q.s > STOP) return false; }
    const p = this.place(q), d = p.map((v, i) => v - q.at[i]), L = Math.hypot(...d); if (L > 1e-4) { q.dir = d.map((v) => v / L); q.speed = L / dt; } else q.speed = 0; q.at = p; void rate; return true;
  }
  /** Live: every streak starts again at the eye when it has left through the nozzle. */
  step(dt, o) { for (const q of this.p) if (!this.move(q, dt, o)) this.spawn(q, START - 40 * q.q); }
  /** A loop of `turns` turns: each streak runs once through the pump, then waits for its next start; so the last frame joins the first. */
  static loop(count, { Q, n, turns = 5, fps = 30 }) {
    const rate = n * Math.PI / 30 / SLOW, T = turns * TAU / rate, F = Math.round(T * fps), f = new Flow(count), rows = f.p.map((q, k) => { const born = k / count, path = new Array(F).fill(null); f.spawn(q, START + 34); for (let i = 0; i < F; i++) { const t = i * T / F, angle = rate * (born * T + t); let ok = true; for (let s = 0; s < 3 && ok; s++) ok = f.move(q, T / F / 3, { Q, n, angle: angle + rate * T / F * s / 3, rate }); if (!ok) break; path[i] = { at: q.at, dir: q.dir, speed: q.speed }; } return { born, path }; });
    const first = (path) => ({ ...path[0], grow: 0 }), mix = (a, b, u) => ({ at: a.at.map((v, i) => lerp(v, b.at[i], u)), dir: a.dir, speed: lerp(a.speed, b.speed, u) });
    return { T, F, rate, rows, at(k, t) { const { born, path } = rows[k], x = ((t / T - born + 1e-6) % 1 + 1) % 1 * F, i = Math.floor(x), a = path[i], b = path[i + 1]; if (!a || !b) return first(path); return { ...mix(a, b, x - i), grow: Math.min(1, x / 6, (path.findIndex((v) => !v) - 1 - x) / 6) }; } };
  }
}
/** Puts a streak mesh (long along y) where the water is: longer when faster. */
export function poseStreak(o, q, THREE, on = 1) { on *= q.grow ?? 1; o.position.set(...q.at); if (!(on > 0.01)) { o.scale.setScalar(0.001); o.quaternion.identity(); return; } o.quaternion.setFromUnitVectors(UP(THREE), new THREE.Vector3(...q.dir)); const s = clamp(q.speed / 90, 0.45, 2.4); o.scale.set(on, on * s, on); }
let up = null; const UP = (THREE) => (up ??= new THREE.Vector3(0, 1, 0));
