// The machine as physics: twelve steel balls, one lift, one switch, one funnel, five ramps, eight bars, one tipping beam.
// The same step() makes the table that the motion reads and runs live when a visitor turns the crank. Fixed step, no random numbers.
import { G, BALL, WIRE, K, RE, add, dot, cross, len, unit, mixv, buildTracks } from './track.js';

export const H = 1 / 480, FPS = 120;                    // physics step, and samples a second in the table
const R2 = BALL * 2, RAD = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class Machine {
  constructor(D, tracks = buildTracks(D)) {
    this.D = D; this.T = tracks; this.wire(); const n = D.balls; this.log = null;
    this.phi = 0; this.psi = -D.switch.tilt * RAD; this.om = 0; this.tau = 0; this.tauV = 0; this.lever = 0; this.gate = 0; this.last = -1;
    const L = tracks.ret.length; this.balls = Array.from({ length: n }, (_, i) => ({ i, on: 'ret', s: L - i * 14.6, v: 0, h: 0, vh: 0, off: [0, 0, 0], p: [0, 0, 0], u: [0, 0, 0], w: [0, 0, 0], q: [0, 0, 0, 1], slot: null, f: null }));
    for (const b of this.balls) b.p = tracks.ret.p(b.s);
  }
  say(kind, gain = 1, f = 0, b = null) { this.log?.push({ kind, gain, f, ball: b?.i }); }

  // ------------------------------------------------------------------ the lift
  /** For every place on the first part of the track: how high the helix wire must stand to hold the ball there. */
  wire() {
    const S = this.D.lift, t = this.T.top, rise = Math.cos(Math.atan(S.pitch / (2 * Math.PI * S.wireR))), need = BALL + S.wire, tab = []; let top = 0;
    for (let i = 0; i < t.n; i++) { const p = t.P[i], rho = Math.hypot(p[0] - S.x, p[2] - S.z), f = (y) => Math.hypot(rho - this.wireRadius(y), (p[1] - y) * rise) - need; let a = p[1] - 14, b = p[1]; if (f(b) > 0) break; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (f(m) > 0) a = m; else b = m; } if (tab.length && a <= tab[tab.length - 1]) break; tab.push(a); top = i; }
    this.hold = tab; this.y0 = tab[0] - 2.5; this.yEnd = tab[top]; this.rise = rise; // the helix starts a little below the ball that waits
  }
  /** The helix opens at the very top, so that it can push the ball over the bend of the rails. */
  wireRadius(y) { const S = this.D.lift, u = clamp((y - (S.top - 9.5 - S.flare)) / S.flare, 0, 1); return S.wireR + (S.flareR - S.wireR) * u * u * (3 - 2 * u); }
  sOf(y) { const t = this.hold; if (y <= t[0]) return 0; let a = 0, b = t.length - 1; if (y >= t[b]) return b * this.T.top.step; while (b - a > 1) { const m = (a + b) >> 1; if (t[m] <= y) a = m; else b = m; } return (a + (y - t[a]) / (t[b] - t[a])) * this.T.top.step; }
  wireY(k) { return this.y0 + this.D.lift.pitch * (this.phi - k); }

  // ------------------------------------------------------------------ one step
  /** drive: turns of the crank in this step. lever: 0 the switch works by itself, -1 always left, 1 always right. gate: 1 = pin down. */
  step(drive, { lever = 0, gate = 0 } = {}) {
    this.lever = lever; this.gate = gate; const before = this.phi; this.phi += drive;
    const low = Math.floor(this.phi), T = this.T;
    // a new end of the wire passes under the ball that waits at the foot
    for (let k = Math.floor(before) - 1; k <= low; k++) { const a = this.y0 + this.D.lift.pitch * (before - k), b = this.wireY(k); if (a <= this.hold[0] && b > this.hold[0]) { const q = this.balls.find((x) => x.on === 'ret' && T.ret.length - x.s < 1.2); if (q) Object.assign(q, { on: 'top', s: 0, v: 0, h: 0, vh: 0, slot: k, off: add(q.p, T.top.P[0], -1) }); } }
    this.rocker(); this.beam();
    for (const b of this.balls) this[b.on === 'fly' ? 'fly' : b.on === 'rocker' ? 'onRocker' : b.on === 'beam' ? 'onBeam' : b.on === 'funnel' ? 'inFunnel' : b.on === 'throat' ? 'inThroat' : 'roll'](b);
    this.contacts(); for (const b of this.balls) if (b.on === 'fly' && (b.from === 'beam' || (b.from === 'c' && b.p[1] < this.D.beam.y + 32))) { this.knock(b); this.knock(b); } else if (b.on === 'beam') this.tail(b);
    for (const b of this.balls) { const w = b.w, q = b.q, h = H / 2, [x, y, z, s] = q; q[0] += h * (w[0] * s + w[1] * z - w[2] * y); q[1] += h * (w[1] * s + w[2] * x - w[0] * z); q[2] += h * (w[2] * s + w[0] * y - w[1] * x); q[3] += h * (-w[0] * x - w[1] * y - w[2] * z); const l = Math.hypot(...q); for (let k = 0; k < 4; k++) q[k] /= l; }
  }

  // ------------------------------------------------------------------ rolling on two rails
  roll(b) {
    if (b.slot !== null && b.s > 1 && b.s < 300) { const t = this.T.top, y = this.wireY(b.slot), s = this.sOf(y), v = (s - b.s) / H; b.s = s; b.v = 0; b.off = b.off.map((x) => x * 0.94); b.p = add(t.p(s), b.off); b.u = [0, v, 0]; b.w = add([0, 0, 0], cross(t.N[20], t.T[20]), v / RE); return; } // riding straight up
    const t = this.T[b.on], { mu, drag } = this.D.friction, tan = t.t(b.s), c = t.c(b.s), nor = t.n_(b.s), f = [c[0] * b.v * b.v, c[1] * b.v * b.v + G, c[2] * b.v * b.v], press = Math.max(0, dot(f, nor));
    if (b.h > 0) { b.v += H * -G * tan[1]; b.vh -= press * H; b.h += b.vh * H; if (b.h <= 0) { b.h = 0; b.vh = -b.vh * 0.28; if (b.vh < 45) b.vh = 0; else b.h = 1e-6; } }
    else { const side = len(add(f, tan, -dot(f, tan))), rub = (mu * side + drag * Math.abs(b.v)) * K * H, a = -G * tan[1] * K * H; b.v += a; b.v = Math.abs(b.v) <= rub && Math.abs(a) < rub ? 0 : b.v - Math.sign(b.v) * Math.min(rub, Math.abs(b.v)); }
    b.s += b.v * H;
    if (b.slot !== null) { const y = this.wireY(b.slot), s = this.sOf(y), v = (s - this.sOf(y - this.D.lift.pitch * 1e-3)) / 1e-3; if (b.s < s) { b.v = Math.max(0, Math.min(200, v * (this.phi - (this.phi0 ?? this.phi)) / H)); b.s = s; } if (b.s > this.hold.length * t.step) b.slot = null; }
    if (b.s < 0) { b.s = 0; b.v = Math.max(0, -b.v * 0.3); }
    if (b.on === 'ret') this.foot(b);
    for (let k = 0; k < 3; k++) b.off[k] *= 0.94; // what was left between the landing place and the middle of the track
    if (b.s >= t.length && b.on !== 'ret') { b.u = add([0, 0, 0], tan, b.v); b.p = add(t.p(t.length), b.off); b.from = b.on; b.on = 'fly'; b.h = 0; return; }
    b.p = add(add(t.p(b.s), nor, b.h), b.off); b.u = add([0, 0, 0], tan, b.v); if (!b.h) b.w = add([0, 0, 0], cross(nor, tan), b.v / RE);
  }
  /** End of the return track: the pin of the gate, the wire of the lift, and the ball that has just been taken. */
  foot(b) {
    const t = this.T.ret, D = this.D, S = D.lift, g = t.length - D.gate.back; let top = t.length;
    if (this.gate > 0.5 && b.s < g) top = Math.min(top, g - BALL - 1.1);
    if (b.s > t.length - 22) for (let guard = 0; guard < 60; guard++) {
      const s = Math.min(b.s, top), p = t.p(s), rho = Math.hypot(p[0] - S.x, p[2] - S.z), y = this.wireY(Math.floor(this.phi)), y1 = this.wireY(Math.floor(this.phi) - 1);
      const hit = [y, y1].some((w) => w > this.hold[0] + 0.4 && Math.hypot(rho - S.wireR, (p[1] - w) * this.rise) < BALL + S.wire - 0.05) || this.balls.some((o) => o !== b && o.on === 'top' && o.s < 40 && len(add(o.p, p, -1)) < R2);
      if (!hit) break; top = s - 0.25;
    }
    if (b.s > top) { if (b.v > 60) this.say('clack', Math.min(0.6, b.v / 500), 0, b); b.s = top; b.v = b.v > 60 ? -b.v * 0.25 : 0; }
  }

  // ------------------------------------------------------------------ through the air
  fly(b) {
    b.u[1] -= G * H; b.p = add(b.p, b.u, H); const D = this.D;
    switch (b.from) {
      case 'top': { const S = D.switch; if (b.p[2] < S.z && b.u[2] < 0) { b.p[2] = S.z; if (b.u[2] < -40) this.say('click', 0.3, 0, b); b.u[2] = 0; b.w = b.w.map((x) => x * 0.3); } const side = this.psi < 0 ? -1 : 1, seat = this.armPoint(side, S.in), c = Math.cos(this.psi) * side, q = Math.sin(this.psi) * side, dx = b.p[0] - S.x, dy = b.p[1] - S.y;
        const gap = BALL + 0.9 - (dx * c + dy * q), up = -dx * Math.sin(this.psi) + dy * Math.cos(this.psi); if (gap > 0 && up < S.fin + 5) { b.p = add(b.p, [c, q, 0], gap); const v = b.u[0] * c + b.u[1] * q; if (v < 0) b.u = add(b.u, [c, q, 0], -v); } /* the leaning fin pushes the falling ball to its side */ if (b.p[1] <= seat[1]) { b.on = 'rocker'; b.side = side; b.uu = S.in; b.uv = 0; b.off = add(b.p, seat, -1); this.say('click', 0.5, 0, b); } break; }
      case 'rocker': this.land(b, b.side < 0 ? 'b1' : 'a1', 0, 40); break;
      case 'a1': this.enterFunnel(b); break;
      case 'throat': this.land(b, 'c', 120, 230); break;
      case 'b1': this.land(b, 'z2', 0, 60); break; case 'z2': this.land(b, 'z3', 0, 60); break; case 'z3': this.land(b, 'z4', 0, 60); break; case 'z4': this.land(b, 'c', 0, 60); break;
      case 'c': this.stairs(b); break;
      case 'beam': this.land(b, 'ret', 0, 60); break;
    }
  }
  land(b, name, s0, s1) {
    const t = this.T[name], s = t.near(b.p, s0, s1), P = t.p(s), N = t.n_(s), X = t.t(s), d = dot(add(b.p, P, -1), N); if (d > 0 || d < -9) return;
    const deep = dot(b.u, N); if (deep < -1) { const back = Math.min(H, d / deep); b.p = add(b.p, b.u, -back); b.u[1] += G * back; } // back to the moment of contact: pushing it out instead would lift it for free
    const vt = dot(b.u, X), vn = dot(b.u, N), roll = dot(b.w, cross(N, X)); // friction makes speed and spin agree again, whatever they were
    b.on = name; b.s = s; b.v = K * (vt + 0.4 * BALL * BALL / RE * roll); b.w = add([0, 0, 0], cross(N, X), b.v / RE); b.vh = -vn * 0.28; b.h = b.vh > 45 ? 1e-6 : 0; if (!b.h) b.vh = 0; { const q = add(b.p, P, -1); b.off = add(q, N, -dot(q, N)); } if (vn < -120) this.say('clack', clamp(-vn / 1100, 0.12, 0.7), 0, b);
  }

  // ------------------------------------------------------------------ the switch: a rocker with a fin; the ball tips it over and so sets it for the next one
  armPoint(side, u) { const S = this.D.switch, x = side * u, y = S.high - Math.tan(S.droop * RAD) * (u - S.in), c = Math.cos(this.psi), s = Math.sin(this.psi); return [S.x + x * c - y * s, S.y + x * s + y * c, S.z]; }
  rocker() {
    const S = this.D.switch, lim = S.tilt * RAD; let tq = S.top * G * Math.sin(this.psi) + this.lever * S.bias * G; // fin above the axis: stays on either side. The lever's spring adds a push.
    let inertia = S.inertia; for (const b of this.balls) if (b.on === 'rocker') { tq -= G * (b.p[0] - S.x); inertia += b.uu * b.uu; }
    this.om += (tq / inertia - this.om * 3) * H; this.psi += this.om * H;
    if (Math.abs(this.psi) > lim) { this.psi = Math.sign(this.psi) * lim; if (Math.abs(this.om) > 3) this.say('clack', 0.45); this.om *= -0.22; if (Math.abs(this.om) < 0.4) this.om = 0; }
  }
  onRocker(b) {
    const S = this.D.switch, dir = [Math.cos(this.psi) * b.side, Math.sin(this.psi) * b.side], sl = S.droop * RAD, down = b.side < 0 ? this.psi : -this.psi; // how far this arm hangs down
    b.uv += (G * K * Math.sin(sl + down) - 0.4 * b.uv + b.uu * this.om * this.om) * H; b.uu += b.uv * H; if (b.uu < S.in) { b.uu = S.in; b.uv = Math.max(0, b.uv); }
    b.off = b.off.map((x) => x * 0.9); b.p = add(this.armPoint(b.side, b.uu), b.off); const a = sl + down; b.u = [b.side * b.uv * Math.cos(a), -b.uv * Math.sin(a), 0]; b.w = [0, 0, -b.side * b.uv / RE];
    if (b.uu >= S.out) { b.on = 'fly'; b.from = 'rocker'; }
  }

  // ------------------------------------------------------------------ the funnel: a ball rolling round inside a trumpet
  bowl(rho) { const F = this.D.funnel, k = F.fall - 1; return F.y - F.slope * F.r / k * ((F.r / rho) ** k - 1); }
  enterFunnel(b) {
    const F = this.D.funnel, x = b.p[0] - F.x, z = b.p[2] - F.z, rho = Math.hypot(x, z); if (rho > F.r + 14 || b.p[1] > this.bowl(rho)) return;
    const a = Math.atan2(z, x), vr = (b.u[0] * x + b.u[2] * z) / rho, vt = (b.u[2] * x - b.u[0] * z) / rho; b.f = { rho, a, r1: vr, a1: vt / rho }; b.on = 'funnel'; this.say('slide', 0.35, 0, b);
  }
  inFunnel(b) {
    const F = this.D.funnel, f = b.f, m = F.slope * (F.r / f.rho) ** F.fall, m2 = -F.fall * m / f.rho, g = G / 1.4, vt = f.rho * f.a1, v = Math.hypot(f.r1, vt, m * f.r1), N = (G + m2 * f.r1 * f.r1 + m * f.rho * f.a1 * f.a1) / Math.sqrt(1 + m * m), rub = Math.min(1, F.mu * Math.max(0, N) / 1.4 / Math.max(v, 1) * H);
    f.r1 += (f.rho * f.a1 * f.a1 - m * m2 * f.r1 * f.r1 - g * m) / (1 + m * m) * H; f.a1 -= 2 * f.r1 * f.a1 / f.rho * H; f.r1 *= 1 - rub; f.a1 *= 1 - rub; f.rho += f.r1 * H; f.a += f.a1 * H;
    const y = this.bowl(f.rho), c = Math.cos(f.a), s = Math.sin(f.a), mm = F.slope * (F.r / f.rho) ** F.fall, q = Math.sqrt(1 + mm * mm); b.p = [F.x + f.rho * c, y, F.z + f.rho * s]; b.u = [f.r1 * c - vt * s, mm * f.r1, f.r1 * s + vt * c];
    const n = [-mm * c / q, 1 / q, -mm * s / q]; b.w = add([0, 0, 0], cross(n, b.u), 1 / BALL);
    if (f.rho < F.neck) { b.on = 'throat'; f.vt = vt; }
  }
  /** The neck is only a little wider than the ball: it rattles down and loses its swing. */
  inThroat(b) { const F = this.D.funnel, f = b.f; f.rho += (1.1 - f.rho) * H / 0.035; f.vt *= 1 - H / 0.05; f.a += clamp(f.vt / Math.max(f.rho, 1.1), -110, 110) * H; b.u = [0, b.u[1] - G * 0.72 * H, 0]; b.p = [F.x + f.rho * Math.cos(f.a), b.p[1] + b.u[1] * H, F.z + f.rho * Math.sin(f.a)]; if (b.p[1] < F.exit) { b.on = 'fly'; b.from = 'throat'; b.w = b.w.map((x) => x * 0.2); } }

  // ------------------------------------------------------------------ the bars: a ball bouncing down a staircase, in the plane of the lane
  stairs(b) {
    const S = this.D.bars, last = S.x - S.pitch * (S.count - 1); b.p[2] += (S.z - b.p[2]) * 0.04; b.u[2] *= 0.96;
    for (let i = 0; i < S.count; i++) {
      const cx = S.x - S.pitch * i, cy = S.y - S.drop * i; if (Math.abs(b.p[0] - cx) > S.wide / 2 + BALL || Math.abs(b.p[1] - cy) > BALL + S.thick) continue;
      const e = 1.2, qx = clamp(b.p[0], cx - S.wide / 2 + e, cx + S.wide / 2 - e), qy = clamp(b.p[1], cy - S.thick + e, cy - e), dx = b.p[0] - qx, dy = b.p[1] - qy, d = Math.hypot(dx, dy) || 1e-6; if (d >= BALL + e) continue;
      const nx = dx / d, ny = dy / d, vn = b.u[0] * nx + b.u[1] * ny; const back = vn < -1 ? (BALL + e - d) / -vn : 0; if (back > 0 && back <= H * 1.5) { b.p = add(b.p, b.u, -back); b.u[1] += G * back; } else { b.p[0] += nx * (BALL + e - d); b.p[1] += ny * (BALL + e - d); } if (vn >= 0) continue;
      const tx = ny, ty = -nx, vt = b.u[0] * tx + b.u[1] * ty, slip = vt + b.w[2] * BALL, j = -(1 + S.bounce) * vn, jt = -clamp(slip * 2 / 7, -0.2 * j, 0.2 * j); // a solid sphere: at most what friction can carry
      b.u[0] += nx * j + tx * jt; b.u[1] += ny * j + ty * jt; b.w[2] += jt * 2.5 / BALL; b.w[0] *= 0.7; b.w[1] *= 0.7; if (vn < -150) { this.say('note', clamp(-vn / 750, 0.15, 0.9), S.notes[i], b); this.ring?.(i, -vn); }
    }
    if (b.p[0] < last) { const B = this.D.beam, w = this.beamW(b.p), q = this.beamPoint(Math.max(0, w)); if (b.p[1] <= q[1] && w > -8) { b.on = 'beam'; b.uu = Math.max(0, w); b.uv = K * (-b.u[0] + 0.4 * BALL * BALL / RE * b.w[2]); b.off = add(b.p, q, -1); this.say('clack', 0.45, 0, b); } }
  }

  // ------------------------------------------------------------------ the tipping beam: two balls are too light for the counterweight, three are not
  beamPoint(w) { const B = this.D.beam, x = -(w + B.near), y = B.high - Math.tan(B.fall * RAD) * w, c = Math.cos(this.tau), s = Math.sin(this.tau); return [B.x + x * c - y * s, B.y + x * s + y * c, B.z]; }
  beamW(p) { const B = this.D.beam, dx = p[0] - B.x, dy = p[1] - B.y; return -(dx * Math.cos(this.tau) + dy * Math.sin(this.tau)) - B.near; }
  beam() {
    const B = this.D.beam, lim = B.tip * RAD; let tq = -B.weight * (B.cx * Math.cos(this.tau) - B.cy * Math.sin(this.tau)) * G, inertia = B.inertia;
    for (const b of this.balls) if (b.on === 'beam') { tq += (B.x - b.p[0]) * G; inertia += (b.uu + B.near) ** 2; }
    this.tauV += (tq / inertia - this.tauV * 2.5) * H; this.tau += this.tauV * H;
    if (this.tau < 0) { this.tau = 0; if (this.tauV < -1) this.say('clack', 0.4); this.tauV *= -0.2; if (Math.abs(this.tauV) < 0.25) this.tauV = 0; }
    if (this.tau > lim) { this.tau = lim; if (this.tauV > 1) this.say('thud', 0.9); this.tauV *= -0.15; }
  }
  onBeam(b) {
    const B = this.D.beam, a = B.fall * RAD + this.tau, free = this.tau > B.free * RAD; b.uv += (G * K * Math.sin(a) - Math.sign(b.uv) * this.D.friction.mu * G * K) * H; b.uu += b.uv * H;
    if (b.uu > B.stop && b.uu < B.stop + 3 && !free) { if (b.uv > 60) this.say('clack', 0.3, 0, b); b.uu = B.stop; b.uv = b.uv > 40 ? -b.uv * 0.3 : 0; } if (b.uu < 0) { b.uu = 0; b.uv = Math.abs(b.uv) * 0.3; }
    b.off = b.off.map((x) => x * 0.9); b.p = add(this.beamPoint(b.uu), b.off); b.u = [-b.uv * Math.cos(a), -b.uv * Math.sin(a), 0]; b.w = [0, 0, b.uv / RE]; if (b.uu > B.long) { b.on = 'fly'; b.from = 'beam'; }
  }

  // ------------------------------------------------------------------ ball against ball: only ever nose to tail on one piece of track
  contacts() {
    for (const [on, at, sp] of [['ret', 's', 'v'], ['c', 's', 'v'], ['b1', 's', 'v'], ['top', 's', 'v'], ['beam', 'uu', 'uv']]) {
      const row = this.balls.filter((b) => b.on === on).sort((a, b) => b[at] - a[at]);
      for (let i = 1; i < row.length; i++) {
        const a = row[i - 1], b = row[i]; if (a.slot !== null && b.slot !== null) continue; const d = len(add(a.p, b.p, -1)); if (d >= R2) continue;
        const v = b[sp] - a[sp]; if (v > 0) { if (v > 45) this.say('click', clamp(v / 450, 0.1, 0.6), 0, b); const e = v > 45 ? 0.55 : 0, m = (a[sp] + b[sp]) / 2; a[sp] = m + e * v / 2; b[sp] = m - e * v / 2; } // equal steel balls nearly swap their speeds
        b[at] -= R2 - d; if (on === 'ret') { const t = this.T.ret; for (let k = 0; k < 6; k++) { b.p = add(t.p(Math.max(0, b.s)), b.off); const q = R2 - len(add(a.p, b.p, -1)); if (q < 0.01) break; b.s -= q; } } else if (on === 'beam') b.p = this.beamPoint(b.uu);
      }
    }
  }
  /** The next ball on the beam must not run into the one that is just leaving on the return track. */
  tail(b) { for (const o of this.balls) if (o.on === 'ret' && o.s < 40) { const d = len(add(b.p, o.p, -1)); if (d < R2) { b.uu -= R2 - d; const v = (b.uv - o.v) / 2; if (v > 0) { b.uv -= v; o.v += v; } b.p = this.beamPoint(b.uu); } } }
  /** A ball in the air may land on the tail of the one before it (the three that leave the beam together). */
  knock(b) { for (const o of this.balls) { if (o === b || !['ret', 'beam', 'fly'].includes(o.on)) continue; const n = add(b.p, o.p, -1), d = len(n); if (d >= R2 || d < 1e-6) continue; const e = add([0, 0, 0], n, 1 / d), rel = dot(add(b.u, o.u, -1), e); b.p = add(b.p, e, R2 - d); if (rel < 0) { b.u = add(b.u, e, -0.75 * rel); const push = 0.75 * rel; if (o.on === 'ret') o.v += push * dot(e, this.T.ret.t(o.s)); else if (o.on === 'beam') o.uv += push * -e[0]; else o.u = add(o.u, e, push); if (rel < -60) this.say('click', clamp(-rel / 500, 0.1, 0.5), 0, b); } } }
  /** steps of H at a steady crank. */
  run(steps, perStep, hands) { for (let i = 0; i < steps; i++) { this.phi0 = this.phi; this.step(perStep, hands); } }

  save() { const { phi, phi0, psi, om, tau, tauV } = this; return JSON.stringify({ phi, phi0, psi, om, tau, tauV, balls: this.balls }); }
  load(text) { Object.assign(this, JSON.parse(text)); return this; }
}

/**
 * Lets the machine settle, then writes one full round (24 s) into tables. Six different journeys are enough: ball j + 6 does what ball j did 12 s before.
 * from: where in the round the table begins. saves: complete states every quarter of a second, so that the live machine can take over anywhere.
 */
export function record(D, tracks, from = 0) {
  const m = new Machine(D, tracks), per = H / D.beat, round = D.balls * D.beat, sub = Math.round(1 / H / FPS), n = round * FPS, half = D.balls / 2; m.run(Math.round((round + from) / H), per);
  const pos = new Float32Array(half * (n + 1) * 3), rot = new Float32Array(half * (n + 1) * 4), psi = new Float32Array(n + 1), tau = new Float32Array(n + 1), slot = new Uint8Array(half * (n + 1)), sounds = [], hits = [], saves = [], phi = m.phi;
  m.log = [];
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j < half; j++) { const b = m.balls[j]; pos.set(b.p, (j * (n + 1) + i) * 3); rot.set(b.q, (j * (n + 1) + i) * 4); slot[j * (n + 1) + i] = b.slot !== null ? 1 : 0; } psi[i] = m.psi; tau[i] = m.tau;
    if (i % (FPS / 4) === 0) saves.push(m.save()); if (i === n) break; const k = m.log.length; m.run(sub, per); for (const e of m.log.slice(k)) { const t = (i + 0.5) / FPS; sounds.push({ t, ...e }); if (e.kind === 'note') hits.push({ t, bar: D.bars.notes.indexOf(e.f), v: e.gain }); }
  }
  for (let j = 0; j < half; j++) { // after a round a ball lies turned some other way: the difference is worked off while the lift carries it, where nobody can tell
    const a = j * (n + 1), q0 = rot.slice(a * 4, a * 4 + 4), q1 = rot.slice((a + n) * 4, (a + n) * 4 + 4), C = mul(q0, [-q1[0], -q1[1], -q1[2], q1[3]]); let total = 0, sum = 0; for (let i = 1; i <= n; i++) total += slot[a + i]; if (C[3] < 0) for (let k = 0; k < 4; k++) C[k] = -C[k];
    const ang = 2 * Math.acos(clamp(C[3], -1, 1)), s = Math.sin(ang / 2) || 1; for (let i = 1; i <= n; i++) { sum += slot[a + i]; const h = ang / 2 * sum / total, o = (a + i) * 4, q = mul([C[0] / s * Math.sin(h), C[1] / s * Math.sin(h), C[2] / s * Math.sin(h), Math.cos(h)], rot.slice(o, o + 4)); rot.set(q, o); }
  }
  return { n, half, round, pos, rot, psi, tau, sounds, hits, saves, phi };
}
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
