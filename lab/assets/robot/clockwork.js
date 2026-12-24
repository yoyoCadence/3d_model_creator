// The clockwork as numbers only (no three.js): tooth counts, the walking linkage, the spring, the way the toy runs down.
// Everything hangs on two values: theta, the crank angle, and turns, how far the mainspring is wound (in turns of the key).
import { D } from './sheet.js';
export const TAU = Math.PI * 2, PI = Math.PI;
const G = D.gears, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (a, b, t) => { const u = clamp((t - a) / (b - a)); return u * u * (3 - 2 * u); };
export { clamp, ease };

/** Turns of each arbor for one turn of the mainspring arbor. */
export const RATIO = { crown: G.main / G.crownPinion, crank: G.main / G.crownPinion * G.crown / G.crankPinion, third: G.main / G.thirdPinion, disc: G.main / G.thirdPinion * G.front / G.discPinion };

// ---------------------------------------------------------------- the legs
const S = D.slotY - D.hip.y, r = D.crank, LEN = (D.hip.y - D.foot.ankle) * Math.hypot(S, r) / S; // link length that puts the sole on the floor at rest
export const LINK = LEN;
/** One link: pinned to the crank, sliding on a fixed pin above. psi = its crank angle. All relative to the crankshaft; y up, z forward. */
export function leg(psi) {
  const cz = r * Math.cos(psi), cy = -r * Math.sin(psi), dy = cy - S, l = Math.hypot(cz, dy);
  return { cz, cy, az: cz + LEN * cz / l, ay: cy + LEN * dy / l, tilt: -Math.asin(cz / l) };
}
export const STEP = 2 * leg(0).az; // one step forward
/** Where the body and both feet are at crank angle theta. The standing foot is the fixed point; the body is hung on it. */
export function gait(theta) {
  const k = Math.floor(theta / PI + 1e-9), left = ((k % 2) + 2) % 2 === 0, side = left ? 1 : -1, L = leg(theta), R = leg(theta + PI), st = left ? L : R;
  const roll = -D.roll * PI / 180 * Math.sin(theta), c = Math.cos(roll), s = Math.sin(roll), ax = side * D.foot.x, ay = D.hip.y + st.ay;
  return { L, R, left, roll, x: ax - (ax * c - ay * s), y: D.foot.ankle - (ax * s + ay * c), z: k * STEP + leg(0).az - st.az };
}

// ---------------------------------------------------------------- arms and head
const A = D.armShaft, E = D.eccentric;
/** Eccentric on the rear crankshaft -> rod -> lever on the arm shaft. up = 1 when the eccentric starts at the top (left arm), -1 for the right. */
export function armDrive(theta, up) {
  const ey = D.hip.y + up * E.e * Math.cos(theta), ez = -D.hip.gap / 2 + up * E.e * Math.sin(theta); let a = 0;
  for (let i = 0; i < 6; i++) { const y = A.y + A.lever * Math.sin(a) - ey, z = A.z - A.lever * Math.cos(a) - ez, f = y * y + z * z - E.rod * E.rod, d = 2 * A.lever * (y * Math.cos(a) + z * Math.sin(a)); a -= f / d; }
  const py = A.y + A.lever * Math.sin(a), pz = A.z - A.lever * Math.cos(a); return { swing: a, ey, ez, rod: Math.atan2(pz - ez, py - ey) };
}
/** The slow eccentric on the spring arbor pushes a fork on the head shaft from side to side. */
export const headTurn = (arbor) => -Math.asin(D.headCam.e * Math.sin(arbor) / D.headCam.arm);

// ---------------------------------------------------------------- the mainspring: a strip of fixed length between arbor and drum
const M = D.spring, N = M.joints, FINE = 5, LS = PI * (M.R ** 2 - M.r1 ** 2) / M.pitch;
export const STRIP = LS;
/** Angle and radius along the strip when x mm of it lie tight on the arbor; the rest lies against the drum, with one bridge between. */
function coil(x) {
  const out = [], n = N * FINE, ds = LS / n; let phi = 0, last = 0;
  for (let i = 0; i <= n; i++) {
    const s = i * ds, a = Math.sqrt(M.r0 ** 2 + M.pitch * s / PI), b = Math.sqrt(Math.max(M.r0 ** 2, M.R ** 2 - M.pitch * (LS - s) / PI)), k = ease(x - M.bridge / 2, x + M.bridge / 2, s), q = a + (b - a) * k;
    if (i) phi += Math.sqrt(Math.max(0.05, 1 - ((q - last) / ds) ** 2)) * ds / ((q + last) / 2);
    last = q; if (i % FINE === 0) out.push([q, phi]);
  }
  return out;
}
const total = (x) => coil(x)[N][1], X0 = 0, PHI0 = total(X0); let memo = [NaN, null];
/** Joints of the strip with the spring wound by so many turns: [[radius, angle], …], angle counted from the arbor outwards. */
export function strip(turns) {
  if (memo[0] === turns) return memo[1]; let lo = X0, hi = LS + M.bridge; const want = PHI0 + TAU * turns;
  for (let i = 0; i < 26; i++) { const x = (lo + hi) / 2; if (total(x) < want) lo = x; else hi = x; } memo = [turns, coil((lo + hi) / 2)]; return memo[1];
}

// ---------------------------------------------------------------- running down
/**
 * The toy running: the governor sets the speed, a weak spring cannot hold it, and every step costs the climb over the standing foot.
 * The same object makes the table for the Walk motion and runs live on the page.
 */
export class Runner {
  constructor() { this.theta = 0; this.turns = 0; this.settle = 9; this.speed = 0; this.ant = [0, 0, 0, 0]; this.base = null; }
  get swayed() { return this.settle < 1.5 ? 0.17 * Math.exp(-3.4 * this.settle) * Math.sin(11.5 * this.settle) * (1 - ease(1, 1.5, this.settle)) : 0; } // rocking about the last step
  get angle() { return this.theta + this.swayed; }
  step(dt, go) {
    const before = Math.floor(this.theta / PI + 1e-6); let step = false; this.settle += dt;
    if (go && this.turns > 0) {
      const pull = clamp(0.33 + this.turns / 0.55, 0, 1), want = D.pace * TAU * Math.sqrt(Math.max(0.028, pull - 0.40 * Math.abs(Math.sin(this.theta)))); this.speed += (want - this.speed) * Math.min(1, dt * 16);
      const d = Math.min(this.speed * dt, this.turns * TAU * RATIO.crank); this.theta += d; this.turns -= d / TAU / RATIO.crank;
      if (this.turns < 1e-7) { this.turns = 0; this.theta = Math.round(this.theta / PI) * PI; this.settle = 0; this.speed = 0; }
      step = Math.floor(this.theta / PI + 1e-6) > before;
    } else this.speed = 0;
    return step;
  }
  /** Antenna: a weight on a coil, driven by how the head is carried about. p = [x, z] of the head in the room. */
  sway(dt, p) {
    const a = this.ant, w = TAU * 4.6, z = 0.075; this.base ??= [p[0], p[1], 0, 0]; const b = this.base, v = [(p[0] - b[0]) / dt, (p[1] - b[1]) / dt];
    for (const k of [0, 1]) { a[k + 2] -= clamp((v[k] - b[k + 2]) * 0.05, -6, 6); a[k + 2] += (-w * w * a[k] - 2 * z * w * a[k + 2]) * dt; a[k] += a[k + 2] * dt; a[k] = clamp(a[k], -0.6, 0.6); b[k] = p[k]; b[k + 2] = v[k]; }
    return [a[0], a[1]];
  }
}
/** Head position in the room for a gait, for sway(). */
export const headAt = (g) => [g.x - 165 * Math.sin(g.roll), g.z];

// ---------------------------------------------------------------- the whole performance, worked out once: picked up, wound, set down, let go
export const CLOCK = { lift: [0, 1.25], wind: [[1.4, 2.05], [2.2, 2.85]], down: [3.0, 4.2], lever: 4.4, go: 4.5 }, START = 190, TURNS = 1; // two half turns of the key = one turn
export function performance1(hz = 120) {
  const dt = 1 / hz, run = new Runner(), back = STEP * 2 * RATIO.crank * TURNS, rows = [], steps = []; let end = 0;
  for (let i = 0; ; i++) {
    const t = i * dt, C = CLOCK, held = ease(...C.lift, t) - ease(...C.down, t), far = ease(0.15, 1.2, t), turned = ease(0.1, 1.25, t) - ease(3.0, 4.0, t), w = C.wind.map(([a, b]) => ease(a, b, t)), twist = C.wind.reduce((s, [a, b], k) => s + Math.sin(PI * w[k]), 0);
    if (t < C.go) run.turns = TURNS * (w[0] + w[1]) / 2; else if (run.step(dt, true)) steps.push(t); if (!end && t > C.go && run.turns === 0) end = t;
    const th = run.angle, g = gait(th), z = g.z - START * far, lift = 58 * held, yaw = -2.5 * turned, lean = [-0.12 * held, 0.05 * twist];
    const p = headAt(g), A2 = run.sway(dt, [p[0] - 160 * lean[1] + 10 * Math.sin(yaw), z + 160 * lean[0]]), fade = end ? 1 - ease(end + 1.0, end + 1.6, t) : 1;
    if (i % 2 === 0) rows.push([th, run.turns - run.swayed / TAU / RATIO.crank, g.x, g.y + lift, z, yaw, lean[0], lean[1], A2[0] * fade, A2[1] * fade, held]);
    if (end && t > end + 1.7) break;
  }
  const last = rows[rows.length - 1]; rows.push(last); return { rows, hz: hz / 2, period: (rows.length - 2) / (hz / 2), end, steps, back };
}
/** One seamless lap of steady walking: the head cam comes round once, so ten steps. */
export function lap(hz = 60) {
  const run = new Runner(), dt = 1 / 240, rows = [], goal = TAU * RATIO.crank * 2; let t = 0; // two turns of the key: only then is the crown wheel back where it began
  run.turns = 99; for (let k = 0; k < 2; k++) { rows.length = 0; const from = run.theta; t = 0; while (run.theta < from + goal) { const g = gait(run.theta), a = run.sway(dt, headAt(g)); rows.push([run.theta - from, ...a]); run.step(dt, true); t += dt; } }
  const n = Math.round(t * hz), out = Array.from({ length: n + 1 }, (_, i) => { const x = i / n * (rows.length - 1), j = Math.min(rows.length - 2, Math.floor(x)); return rows[j].map((v, c) => v + (rows[j + 1][c] - v) * (x - j)); });
  out[0] = [0, out[0][1], out[0][2]]; out[n] = [goal, out[0][1], out[0][2]]; return { rows: out, hz, period: n / hz };
}
export const lookup = (table, t) => { const x = clamp(t * table.hz, 0, table.rows.length - 1.0001), i = Math.floor(x), u = x - i, a = table.rows[i], b = table.rows[i + 1]; return a.map((v, k) => v + (b[k] - v) * u); };
