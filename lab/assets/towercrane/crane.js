// How the crane works: drives, swinging load, the limit switches, and the steps of climbing. No three.js. The page shows it FAST times quicker than real.
import { JIB, HEAD, MAST, LOADS, CAGE, LUG, TROLLEY, MAXLOAD, capacity, usage, under, balance, balanceAt, clamp, smooth, lerp, HOUSE, range } from './size.js';
const { sin, cos, hypot, min, max, abs, sign, PI, atan2, sqrt } = Math;
export const FAST = 4, G = 9.81;
/** Real speeds: hoisting on two falls 32 m a minute up to 2.6 t and 16 above, trolley 48 m a minute, slewing 0.8 turns a minute. */
export const SPEED = { hoist: 32 / 60, heavy: 16 / 60, trolley: 48 / 60, slew: 0.8 * 2 * PI / 60 };
export const HOOK = { top: 0.6, low: 0.9, drop: 1.15 };                                     // highest hook above the mast top; lowest above the ground; from the running chords to the axis of the falls
export const fresh = () => ({ th: 0, w: 0, R: 7, v: 0, H: MAST.top - 3.5, u: 0, px: 7, pz: 0, qx: 0, qz: 0, on: null, pull: 0, use: 0, stop: '', time: 0, grow: 0, sites: Object.fromEntries(Object.entries(LOADS).map(([k, L]) => [k, { x: L.at[0], y: 0, z: L.at[1], yaw: 0 }])) });
export const mastTop = (s) => MAST.top + MAST.h * s.grow, trolleyAt = (s) => [s.R * cos(s.th), -s.R * sin(s.th)], ropeTop = (s) => mastTop(s) + HEAD.jib - 0.55, hang = (s) => max(0.6, ropeTop(s) - s.H);
/** Weight on the hook now: the slings pull tight before a load leaves the ground. */
export const onHook = (s) => (s.on ? LOADS[s.on].t * s.pull : 0);
export const loadBottom = (s) => s.H - (s.on ? LOADS[s.on].sling + LOADS[s.on].h : 0.35);
export function canHook(s) { if (s.on) return null; let best = null; for (const [k, L] of Object.entries(LOADS)) { const p = s.sites[k]; if (k === 'piece') continue; const d = hypot(p.x - s.px, p.z - s.pz), dy = s.H - (p.y + L.h + L.sling); if (d < 1.3 && dy > -0.8 && dy < 2.2 && (!best || d < best.d)) best = { k, d }; } return best?.k ?? null; }
export function hook(s, k = canHook(s)) { if (!k || s.on) return false; s.on = k; s.pull = 0; return true; }
export const landed = (s) => s.on && s.pull < 0.02;
export function unhook(s) { if (!landed(s)) return false; s.on = null; s.pull = 0; return true; }
/** One step of dt real seconds. go: { slew, trolley, hoist } from -1 to 1 (slew + = towards the building, trolley + = out, hoist + = up). */
export function step(s, dt, go) {
  s.time += dt; s.stop = ''; const L = s.on ? LOADS[s.on] : null, Q = onHook(s), use = s.use = usage(Q, s.R), near = use > 0.9 ? 0.35 : 1, ease = (v, w, a) => v + clamp(w - v, -a * dt, a * dt);
  let tr = go.trolley ?? 0, ho = go.hoist ?? 0, sl = go.slew ?? 0; const up = ho > 0, out = tr > 0;
  if (use >= 1) { if (out) { tr = 0; s.v = min(0, s.v); s.stop = 'far'; } if (up) { ho = 0; s.u = min(0, s.u); s.stop = s.stop || 'heavy'; } } if (out) tr *= near;
  const grip = s.on && s.pull < 1; if (grip && s.pull > 0.02) { sl = 0; tr = 0; }
  s.v = ease(s.v, tr * SPEED.trolley, 0.5); s.w = ease(s.w, sl * SPEED.slew, 0.035); s.u = ease(s.u, ho * (Q > 2.6 ? SPEED.heavy : SPEED.hoist), 0.9);
  // the load may not go through the building or into the ground
  const foot = L ? L.foot : [0.3, 0.3], r = L ? max(...foot) * 0.75 : 0.3, floorAt = (x, z) => under(x, z, r);
  const th1 = s.th + s.w * dt, R1 = clamp(s.R + s.v * dt, ...JIB.R), t1 = [R1 * cos(th1), -R1 * sin(th1)], bottom = loadBottom(s), at = s.on ? s.sites[s.on] : null, base = floorAt(s.px, s.pz), lifted = !s.on || s.pull >= 1; if (R1 === JIB.R[0] || R1 === JIB.R[1]) s.v = 0;
  if ((floorAt(t1[0], t1[1]) > base || floorAt(s.px + (t1[0] - s.R * cos(s.th)) , s.pz + (t1[1] + s.R * sin(s.th))) > base) && bottom < HOUSE.top + 1.15 && (s.v || s.w)) { s.v = 0; s.w = 0; s.stop = s.stop || 'wall'; } else { s.th = th1; s.R = R1; }
  let h = s.H + s.u * dt; const hi = mastTop(s) + HOOK.top; if (h > hi) { h = hi; s.u = 0; s.stop = s.stop || 'top'; }
  if (s.on) { const want = at.y + L.h + L.sling; if (s.pull < 1) { s.pull = clamp(s.pull + s.u * dt / 0.14); h = want; if (s.pull === 0 && s.u < 0) s.u = 0; } else { const g = floorAt(s.px, s.pz); if (h - L.h - L.sling <= g) { h = g + L.h + L.sling; at.y = g; if (s.u < 0) s.pull = 0.999; } } } else { const g = floorAt(s.px, s.pz) + HOOK.low; if (h < g) { h = g; s.u = max(0, s.u); } }
  s.H = h;
  // swing: a pendulum in plan, about the trolley
  const T = trolleyAt(s), len = hang(s) + (s.on && lifted ? L.sling + L.h / 2 : 0), n = 4, d = dt / n; if (s.on && s.pull < 1) { s.qx = s.qz = 0; s.px += (T[0] - s.px) * min(1, dt * 3 * s.pull); s.pz += (T[1] - s.pz) * min(1, dt * 3 * s.pull); if (s.pull < 0.02) { s.px = at.x; s.pz = at.z; } } else for (let i = 0; i < n; i++) { s.qx += (-G / len * (s.px - T[0]) - 0.16 * (s.qx + s.w * T[1] * -1 * 0)) * d; s.qz += (-G / len * (s.pz - T[1]) - 0.16 * s.qz) * d; s.px += s.qx * d; s.pz += s.qz * d; }
  if (s.on) { at.x = s.px; at.z = s.pz; at.y = s.pull >= 1 ? s.H - L.h - L.sling : at.y; }
}
// ---------------------------------------------------------------- climbing: what every piece does at u = 0..1
export const LIFT = { gap: 0.06, stroke: LUG.step }, Rb = balanceAt(LOADS.bricks.t, LOADS.piece.t * CAGE.feed);
/** cage: how far the cage and all above it have gone up; ram: how far the ram is out; foot: height of the ram's foot over its first lug; slide: 0 the new piece hangs in front, 1 it is in the mast; bolts: 0..1; done: the piece belongs to the mast. */
export function climb(u) {
  const S = LIFT.stroke, g = LIFT.gap, a = smooth(0.06, 0.24, u), pawl1 = smooth(0.24, 0.27, u), b = smooth(0.28, 0.38, u), c = smooth(0.4, 0.58, u), slide = smooth(0.6, 0.74, u), d = smooth(0.76, 0.79, u), bolts = smooth(0.79, 0.88, u), e = smooth(0.9, 0.99, u); const flip = max(smooth(0.06, 0.08, u) * (1 - smooth(0.225, 0.24, u)), smooth(0.405, 0.425, u) * (1 - smooth(0.6, 0.62, u))), away = max(smooth(0.27, 0.283, u) * (1 - smooth(0.38, 0.392, u)), smooth(0.885, 0.9, u) * (1 - smooth(0.99, 1, u))); const cage = (S + g) * a - g * pawl1 + (S + g) * c - g * d, foot = S * b + S * e;
  return { cage, foot, ram: cage - foot, flip, away, slide, bolts, loose: smooth(0, 0.05, u) * (1 - bolts), step: u <= 0 ? '' : u < 0.06 ? '鬆開螺栓' : u < 0.27 ? '油壓缸往上頂' : u < 0.39 ? '爪子撐住，縮回油壓缸' : u < 0.59 ? '再頂一次' : u < 0.75 ? '新的一節推進來' : u < 0.89 ? '放下，鎖螺栓' : '收回油壓缸' };
}
void sqrt; void atan2; void sign; void lerp; void abs; void sin; void range; void TROLLEY; void MAXLOAD; void capacity; void balance;
