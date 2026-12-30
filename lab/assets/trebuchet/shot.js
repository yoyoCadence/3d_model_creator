// The whole round, step by step: the throw (physics.js), the empty sling afterwards, the winch, a new stone. No three.js here.
import { D, RAD, TAU, clamp, smooth, lerp, range, onBeam, WALL } from './size.js';
import { createShot } from './physics.js';
const { sin, cos, PI, hypot, abs, min, max } = Math;
export const ROPE = 8, POUCH = 4, NODES = 2 * ROPE + POUCH + 1, DT = 1 / 1000, TIMES = { settle: 5.2, still: 3.2, hook: 1.6, wind: 9, lay: 2.2 }, UPRIGHT = -1.5 * PI;
/** Where the ring rope and the loop sit on the tip. */
export const ringAt = (th) => [...onBeam(th, D.long, 0), D.beam.w(D.long) / 2 + 0.03], prongAt = (th, hook) => [...onBeam(th, D.long + D.prong * 0.55 * cos(hook), -D.prong * 0.55 * sin(hook)), 0];
/** The loaded sling: two straight ropes and the pouch round the stone. at: the stone, dir: angle of the sling. */
export function laid(th, hook, at, dir, r) { const q = r + 0.022, c = cos(dir), s = sin(dir), A = ringAt(th), B = prongAt(th, hook), P = range(POUCH + 1, (i) => { const a = lerp(-0.35, PI + 0.35, i / POUCH), d = q * sin(a) + (abs(i - POUCH / 2) < 0.1 ? 0.01 : 0); return [at[0] + c * d, at[1] + s * d, q * cos(a)]; }), out = []; for (let i = 0; i < ROPE; i++) out.push(A.map((v, k) => lerp(v, P[0][k], i / ROPE))); out.push(...P); for (let i = 1; i <= ROPE; i++) out.push(P[POUCH].map((v, k) => lerp(v, B[k], i / ROPE))); return out; }

export function createMachine(opt = {}) {
  const o = { mass: 2000, kg: 15, sling: 5, hook: D.hook, wall: 160, ...opt }, M = { mode: 'ready', t: 0, shots: 0, wheel: 0, rope: 0, last: null, trail: [], hit: 0, o };
  const load = () => { M.shot = createShot({ mass: o.mass, stone: o.kg, sling: o.sling, hook: o.hook }); M.th = M.shot.th; M.ps = M.shot.ps; M.nodes = laid(M.th, o.hook, M.shot.stone, M.shot.ph, M.shot.r); M.old = null; }; load();
  /** Change what is on the machine; only while it stands ready. */
  M.set = (n) => { let c = false; for (const k of Object.keys(n)) if (o[k] !== n[k]) { o[k] = n[k]; c = true; } if (c && M.mode === 'ready') load(); return c; };
  M.fire = () => { if (M.mode !== 'ready') return false; load(); M.shot.fire(); M.mode = 'throw'; M.t = 0; M.trail = []; M.hit = 0; M.last = null; M.shots++; return true; };
  M.load = () => { if (M.mode !== 'done') return false; M.mode = 'hook'; M.t = 0; return true; };
  let n = 0;
  /** The empty sling: a chain of points, held at the ring; it may not go through the beam, the trough or the turf. */
  function chain(h) {
    const P = M.nodes, V = M.old, L = M.len, g = 9.81 * h * h, A = ringAt(M.th), c = cos(M.th), s = sin(M.th);
    for (let i = 1; i < NODES; i++) for (let k = 0; k < 3; k++) { const x = P[i][k], v = (x - V[i][k]) * 0.9985; V[i][k] = x; P[i][k] = x + v - (k === 1 ? g : 0); } P[0] = A; V[0] = A.slice();
    for (let it = 0; it < 10; it++) { for (let i = 0; i < NODES - 1; i++) { const a = P[i], b = P[i + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...d) || 1e-9, f = (l - L[i]) / l, wa = i ? 0.5 : 0, wb = 1 - wa; if (f > 0) for (let k = 0; k < 3; k++) { a[k] += d[k] * f * wa; b[k] -= d[k] * f * wb; } } P[0] = A.slice(); }
    for (let i = 1; i < NODES; i++) { const p = P[i], lo = abs(p[2]) < 0.27 && p[0] > -5.2 && p[0] < 1.4 ? D.trough + 0.03 : 0.03; if (p[1] < lo) { p[1] = lo; for (const k of [0, 2]) V[i][k] = lerp(V[i][k], p[k], 0.25); } const x = p[0], y = p[1] - D.axle, u = x * c + y * s, v = x * s - y * c; if (u > -1.4 && u < D.long - 0.05) { const hh = D.beam.h(u) / 2 + 0.035, ww = D.beam.w(u) / 2 + 0.035; if (abs(v) < hh && abs(p[2]) < ww) { if (hh - abs(v) < ww - abs(p[2]) || i > 2) { const q = (v < 0 ? -hh : hh) - v; p[0] += q * s; p[1] -= q * c; } else p[2] = p[2] < 0 ? -ww : ww; } } }
  }
  M.step = (dt = DT) => {
    M.t += dt; const S = M.shot;
    if (M.mode === 'throw') {
      const off0 = S.released, k = S.released ? smooth(TIMES.settle, TIMES.settle + 2, S.t - S.released.t) * 5200 : 0; S.step(dt, k); M.th = S.th; M.ps = S.ps;
      if (!S.released) { M.old = M.nodes; M.nodes = laid(S.th, o.hook, S.stone, S.ph, S.r); M.oldDt = dt; } else {
        if (!off0) { const v = 4; M.len = range(NODES - 1, (i) => hypot(...M.nodes[i].map((q, j) => q - M.nodes[i + 1][j]))); M.old = M.nodes.map((p, i) => p.map((q, j) => q - (q - (M.old[i]?.[j] ?? q)) * v)); n = 0; M.trail.push([...S.stone]); } if (++n % 4 === 0) chain(dt * 4);
        const L = S.landed; if (!M.last && !M.hit && S.stone[0] > o.wall && S.stone[0] < o.wall + WALL.t && S.stone[1] < WALL.h) { M.hit = S.t; M.hitAt = [...S.stone]; } if (!L && S.t - S.released.t > M.trail.length * 0.25) M.trail.push([...S.stone]); if (L && !M.last) { M.trail.push([...S.stone]); M.last = { ...L, x: M.hit ? M.hitAt[0] : L.x, hit: !!M.hit, v0: S.released.v, angle: S.released.angle }; }
        const w = hypot(S.w[0], S.w[1] * 0.4); if (L && S.t - S.released.t > TIMES.settle + TIMES.still && w < 0.05) { M.mode = 'done'; M.t = 0; }
      }
    } else if (M.mode === 'done' || M.mode === 'hook' || M.mode === 'wind') {
      if (M.mode === 'done') { S.step(dt, 9000); M.th = S.th; M.ps = S.ps; } if (M.mode === 'hook') { M.rope = clamp(M.t / TIMES.hook); if (M.t >= TIMES.hook) { M.mode = 'wind'; M.t = 0; M.from = [M.th, M.ps]; } }
      if (M.mode === 'wind') { const u = smooth(0, 1, M.t / TIMES.wind) * 0.35 + clamp(M.t / TIMES.wind) * 0.65; const l0 = hauled(M.th); M.th = lerp(M.from[0], D.cocked, u); M.ps = lerp(M.from[1], -PI / 2, smooth(0, 0.3, u)); M.wheel += (hauled(M.th) - l0) / D.drum.r; if (M.t >= TIMES.wind) { M.mode = 'lay'; M.t = 0; M.th = D.cocked; M.keep = null; } }
      if (++n % 4 === 0) chain(dt * 4);
    } else if (M.mode === 'lay') {
      if (!M.keep) { M.keep = M.nodes.map((p) => p.slice()); const s = createShot({ mass: o.mass, stone: o.kg, sling: o.sling, hook: o.hook }); M.goal = laid(D.cocked, o.hook, s.stone, s.ph, s.r); M.next = s; } const u = smooth(0, 0.7, M.t / TIMES.lay); M.nodes = M.keep.map((p, i) => p.map((v, k) => lerp(v, M.goal[i][k], u) + (k === 1 ? 0.5 * sin(PI * u) * sin(PI * i / (NODES - 1)) : 0))); M.rope = 1 - smooth(0.3, 0.8, M.t / TIMES.lay); if (M.t >= TIMES.lay) { M.mode = 'ready'; M.t = 0; M.rope = 0; load(); }
    }
    return M;
  };
  /** The stone to draw: in the pouch, in the air, on its way from the heap, or none. */
  M.ball = () => { if (M.mode === 'ready' || M.mode === 'throw') return M.shot.landed ? null : [...M.shot.stone, 0]; if (M.mode === 'lay') { const u = smooth(0.55, 1, M.t / TIMES.lay), a = HEAP0, b = [...M.next.stone, 0]; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u) + 0.8 * sin(PI * u), lerp(a[2], b[2], u)]; } return null; };
  return M;
}
/** Top stone of the heap beside the trough. */
export const HEAP0 = [3.8, 0.468, 0.9];
/** Rope still out between the drum and the ring on the beam. */
export const hookAt = (th) => onBeam(th, D.ring, D.beam.h(D.ring) / 2 + 0.05);
export const hauled = (th) => { const p = hookAt(th); return hypot(p[0] - D.drum.x, p[1] - D.drum.y); };
/** Where the hook of the hauling rope waits, and the way up to the ring: u = 0 at the drum, 1 on the ring. */
export const hookWay = (th, u) => { const a = [D.drum.x + 0.42, D.drum.y - 0.35], b = hookAt(th); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]; };
void RAD; void TAU; void min; void max; void cos;
