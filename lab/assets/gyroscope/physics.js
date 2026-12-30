// The gyroscope as a machine of numbers. A wheel spinning in a cage; the cage stands on a ball in a cup, or, once it has slipped off, falls, bounces and rolls in the tray.
// SI units inside, no three.js. Everything the model shows (how fast it goes round, how it nods, when it falls) comes out of step().
import { D, PI, PIVOT, RAD, TAU, WHEEL, abs, acos, atan2, cos, hypot, max, min, postAt, sin, sqrt } from './size.js';
export const G = 9.81, RPM = TAU / 60, mm = 1e-3;
/** ESTIMATES unless noted. rho: g/cm³; the drag is set so that 7000 rpm run down in 150 s, as a shop measured on a wheel of this size (57 mm, 48 g). */
export const E = { zinc: 6.6, steel: 7.8, brass: 8.5, top: 7000 * RPM, down: 150, cup: { mu: 0.18, r: 1.6e-3 }, floor: { mu: 0.32, k: 9000, c: 3.2 }, post: { k: 9000, c: 2.2, mu: 0.12 } };

// ---------------------------------------------------------------- masses, from the shapes
const disc = (r0, r1, h, rho) => { const m = PI * (r1 ** 2 - r0 ** 2) * h * rho * 1e-6; return { m, C: m * (r0 ** 2 + r1 ** 2) / 2 * 1e-6, A: m * ((r0 ** 2 + r1 ** 2) / 4 + h * h / 12) * 1e-6 }; };   // mm, g/cm³ -> kg, kg·m²
export const wheel = (() => { let m = 0, C = 0, A = 0; for (let i = 0; i < WHEEL.length - 1; i++) { const [a, u] = WHEEL[i], [b, v] = WHEEL[i + 1]; if (b <= a) continue; for (let k = 0; k < 12; k++) { const r0 = a + (b - a) * k / 12, r1 = a + (b - a) * (k + 1) / 12, d = disc(r0, r1, (u + v) + (v - u) * ((k + 0.5) / 6 - 1), E.zinc); m += d.m; C += d.C; A += d.A; } } const x = disc(0, D.axle.r, 2 * D.axle.tip - 5, E.steel); return { m: m + x.m, C: C + x.C, A: A + x.A, cast: m }; })();
export const cage = (() => { const hoop = ({ r, w, t }) => { const m = TAU * r * w * t * E.steel * 1e-6; return { m, ax: m * r * r * 1e-6, dia: m * r * r / 2 * 1e-6 }; }, e = hoop(D.equator), q = hoop(D.meridian), parts = []; const rod = (r, y0, y1, rho = E.steel) => parts.push({ ...disc(0, r, abs(y1 - y0), rho), y: (y0 + y1) / 2 }); rod(D.boss.r, D.boss.in, D.boss.out, E.brass); rod(D.boss.r, -D.boss.in, -D.boss.out, E.brass); rod(D.top.r, D.boss.out, D.top.y); rod(D.foot.neck, -D.boss.out, D.foot.y); rod(2.3, D.foot.y - 1.7, D.foot.y + 1.7);
  let m = e.m + q.m, C = e.ax + q.dia, A = e.dia + (q.dia + q.ax) / 2, my = 0; for (const p of parts) { m += p.m; C += p.C; A += p.A + p.m * (p.y * mm) ** 2; my += p.m * p.y * mm; } return { m, C, A, my }; })();
const collar = disc(D.weight.hole, D.weight.r, D.weight.h, E.brass); export const collarMass = collar.m;
/** Everything about the body with n extra weights on top. l: foot to centre of mass; It: about the foot, across the axle; Ic: the same about the centre of mass. */
export function body(n = 0) { let m = wheel.m + cage.m, my = cage.my, A = wheel.A + cage.A, Cc = cage.C; for (let i = 0; i < n; i++) { const y = (D.weight.y0 + D.weight.h * (i + 0.5)) * mm; m += collar.m; my += collar.m * y; A += collar.A + collar.m * y * y; Cc += collar.C; } const yc = my / m, l = yc - D.foot.y * mm, Ic = A - m * yc * yc; return { n, M: m, yc, l, Ic, It: Ic + m * l * l, C: wheel.C, Cc, mgl: m * G * l }; }

// ---------------------------------------------------------------- the formulas in the books
/** Steady precession, rad/s, at lean th: the slow root of It·cos(th)·W² − L·W + M·g·l = 0. NaN when it spins too slowly to hold itself up. */
export const precession = (b, spin, th) => { const L = b.C * spin, a = b.It * cos(th), q = L * L - 4 * a * b.mgl; return q < 0 ? NaN : 2 * b.mgl / (L + sqrt(q)); };
export const simple = (b, spin) => b.mgl / (b.C * spin);               // the school formula: weight × arm ÷ spin
export const sleepy = (b) => sqrt(4 * b.It * b.mgl) / b.C;             // slowest spin that still stands upright
export const nodding = (b, spin) => b.C * spin / b.It;                 // rad/s of the nodding

// ---------------------------------------------------------------- vectors
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], len = (a) => hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const qmul = (p, q) => [p[3] * q[0] + p[0] * q[3] + p[1] * q[2] - p[2] * q[1], p[3] * q[1] - p[0] * q[2] + p[1] * q[3] + p[2] * q[0], p[3] * q[2] + p[0] * q[1] - p[1] * q[0] + p[2] * q[3], p[3] * q[3] - p[0] * q[0] - p[1] * q[1] - p[2] * q[2]];
export const turn = (q, v) => { const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, t, q[3]), cross(u, t)); };
const spinBy = (q, w, dt) => { const a = len(w) * dt; if (a < 1e-12) return q; const u = unit(w), s = sin(a / 2), r = qmul([u[0] * s, u[1] * s, u[2] * s, cos(a / 2)], q), l = hypot(...r); return r.map((v) => v / l); };
const align = (q, a) => { const y = turn(q, [0, 1, 0]), c = cross(y, a), s = len(c); return s < 1e-12 ? q : spinBy(q, mul(c, atan2(s, dot(y, a)) / s), 1); };
const drag = (w) => { const a = E.top * PI / 4 / E.down; return a * (Math.tanh(w / 4) + w * abs(w) / E.top ** 2); };   // rad/s² lost by the wheel: half rubbing, half air at full speed

// ---------------------------------------------------------------- state
/** Held at a lean (rad) and a direction phi, wheel at rpm. push: 'steady' lets it go already moving round as the formula says, 0 lets it go from rest. */
export function start({ rpm = 7000, lean = 0, phi = 0, n = 0, push = 'steady', face = 0 } = {}) { const b = body(n), a = [sin(lean) * cos(phi), cos(lean), sin(lean) * sin(phi)], spin = rpm * RPM, W = push === 'steady' ? (precession(b, spin, lean) || 0) : push, up = [0, W, 0], w = add(up, a, -dot(up, a)), s = { b, a, w, wc: 0, spin, turn: 0, q: align([0, sin(face / 2), 0, cos(face / 2)], a), seat: true, time: 0, p: null, v: null, hit: 0, fell: null }; return s; }
export const lean = (s) => acos(max(-1, min(1, s.a[1]))), heading = (s) => atan2(s.a[2], s.a[0]);
/** Middle of the wheel in metres, world. */
export const centre = (s) => (s.seat ? [s.a[0] * -D.foot.y * mm, PIVOT * mm + s.a[1] * -D.foot.y * mm, s.a[2] * -D.foot.y * mm] : add(s.p, s.a, -s.b.yc));

// on the pedestal ------------------------------------------------------------
function seat(s, dt) {
  const { b } = s, Lz = b.Cc * s.wc + b.C * s.spin, rub = E.cup.mu * b.M * G * E.cup.r, f = (a, w) => { const W = add(w, a, s.wc), sp = len(W), fr = mul(W, -rub / hypot(sp, 0.3)), t = add([a[2] * b.mgl, 0, -a[0] * b.mgl], fr), tp = add(t, a, -dot(t, a)); return [cross(w, a), mul(add(tp, cross(w, a), -Lz), 1 / b.It), dot(fr, a)]; };
  const { a, w } = s, k1 = f(a, w), k2 = f(add(a, k1[0], dt / 2), add(w, k1[1], dt / 2)), k3 = f(add(a, k2[0], dt / 2), add(w, k2[1], dt / 2)), k4 = f(add(a, k3[0], dt), add(w, k3[1], dt)), mix = (i) => add(add(k1[i], k2[i], 2), add(k3[i], k4[i], 0.5), 2).map((v) => v / 6);
  const mid = add(add(w, k1[1], dt / 2), a, s.wc), na = unit(add(a, mix(0), dt)); let nw = add(w, mix(1), dt); nw = add(nw, na, -dot(nw, na)); const dr = drag(s.spin - s.wc); s.wc += (b.C * dr + k2[2]) / b.Cc * dt; s.spin -= dr * dt; s.turn += (s.spin - s.wc) * dt; s.q = align(spinBy(s.q, mid, dt), na); s.a = na; s.w = nw;
  if (lean(s) > TIP) leave(s);
}
/** The cage touches the pedestal at this lean and lifts the ball out of its cup. */
export const TIP = (() => { const d = -D.foot.y, R = D.meridian.r + D.meridian.t / 2; return PI / 2 + acos(3.4 / sqrt(d * d - R * R)) - Math.asin(R / d); })();
function leave(s) { s.seat = false; s.fell = s.time; s.p = add([0, PIVOT * mm, 0], s.a, s.b.l); const W = add(s.w, s.a, s.wc); s.v = cross(W, mul(s.a, s.b.l)); }

// off the pedestal -----------------------------------------------------------
const N = 28, ringE = Array.from({ length: N }, (_, i) => [cos(i / N * TAU) * D.equator.r * mm, 0, sin(i / N * TAU) * D.equator.r * mm]), ringM = Array.from({ length: N }, (_, i) => [cos(i / N * TAU) * D.meridian.r * mm, sin(i / N * TAU) * D.meridian.r * mm, 0]), FLOOR = D.tray.floor * mm;
/** Lowest point of a hoop (radius R, middle 0, axis n in world) */
const low = (n, R) => { const d = [n[0] * n[1], n[1] * n[1] - 1, n[2] * n[1]], l = len(d); return l < 1e-6 ? [R, 0, 0] : mul(d, R / l); };
function free(s, dt) {
  const { b, a } = s, W = add(s.w, a, s.wc), O = add(s.p, a, -b.yc), F = [0, -b.M * G, 0], T = [0, 0, 0], push = (r, n, pen, e) => { const v = add(s.v, cross(W, r)), vn = dot(v, n), N = max(0, e.k * pen - e.c * vn * min(1, pen / 2e-4)); if (N <= 0) return; const vt = add(v, n, -vn), sp = len(vt), f = add(mul(n, N), vt, -e.mu * N / hypot(sp, 0.02)); for (let i = 0; i < 3; i++) F[i] += f[i]; const t = cross(r, f); for (let i = 0; i < 3; i++) T[i] += t[i]; s.hit = max(s.hit, abs(vn) * min(1, N)); };
  const X = turn(s.q, [1, 0, 0]), Z = turn(s.q, [0, 0, 1]), at = (x) => [O[0] + X[0] * x[0] + a[0] * x[1] + Z[0] * x[2], O[1] + X[1] * x[0] + a[1] * x[1] + Z[1] * x[2], O[2] + X[2] * x[0] + a[2] * x[1] + Z[2] * x[2]], up = [0, 1, 0];
  const pts = [[add(O, low(a, D.equator.r * mm)), (D.equator.w / 2) * mm * sqrt(max(0, a[1] ** 2)) + 0.8e-3], [add(O, low(Z, D.meridian.r * mm)), (D.meridian.w / 2) * mm * abs(Z[1]) + 0.9e-3], [add(O, a, D.foot.y * mm), D.foot.r * mm]];
  if (b.n) for (const y of [D.weight.y0, D.weight.y0 + D.weight.h * b.n]) pts.push([add(add(O, a, y * mm), low(a, D.weight.r * mm)), 0]); pts.push([add(O, a, (D.top.y - D.top.r) * mm), D.top.r * mm]);
  for (const [p, r] of pts) { const pen = FLOOR + r - p[1]; if (pen > 0) push([p[0] - s.p[0], p[1] - r - s.p[1], p[2] - s.p[2]], up, pen, E.floor); const d = hypot(p[0], p[2]), out = d + r - D.tray.in * mm; if (out > 0) push(add(p, s.p, -1), [-p[0] / d, 0, -p[2] / d], out, E.floor); }
  if (hypot(O[0], O[2]) < 0.075) { for (const [set, r] of [[ringE, 1.6e-3], [ringM, 1.7e-3]]) for (const x of set) { const p = at(x); if (abs(p[0]) > 0.024 || abs(p[2]) > 0.024) continue; const y = (p[1] - FLOOR) / mm, R = postAt(y) * mm; if (!R) continue; const d = hypot(p[0], p[2]), pen = R + r - d; if (pen > 0 && d > 1e-6) push(add(p, s.p, -1), [p[0] / d, 0, p[2] / d], min(pen, 1.5e-3), E.post); } }
  { const p = add(O, a, D.foot.y * mm), d = hypot(p[0], p[2]), top = (PIVOT - 3.06) * mm, pen = top + D.foot.r * mm * 0.85 - p[1]; if (d < 3.6e-3 && pen > 0 && pen < 4e-3) push(add(p, s.p, -1), up, min(pen, 1e-3), E.post); }
  s.v = add(s.v, F, dt / b.M); s.p = add(s.p, s.v, dt); const Lz = b.Cc * s.wc + b.C * s.spin, dr = drag(s.spin - s.wc), ta = dot(T, a);
  let w = add(s.w, add(add(T, a, -ta), cross(s.w, a), -Lz), dt / b.Ic); s.wc += (ta + b.C * dr) / b.Cc * dt; s.spin -= dr * dt; s.turn += (s.spin - s.wc) * dt; const na = unit(add(a, cross(w, a), dt)); s.q = align(spinBy(s.q, add(w, a, s.wc), dt), na); s.a = na; w = add(w, na, -dot(w, na)); s.w = mul(w, 1 - 0.6 * dt); s.wc *= 1 - 0.6 * dt; s.v = mul(s.v, 1 - 0.2 * dt);
}
/** Forward by dt seconds. */
export function step(s, dt) { const h = s.seat ? 5e-4 : 1e-4, n = max(1, Math.ceil(dt / h - 1e-9)); s.hit *= 0.9; for (let i = 0; i < n; i++) { if (s.seat) seat(s, dt / n); else { const k = Math.ceil(dt / n / 1e-4); for (let j = 0; j < k; j++) free(s, dt / n / k); } s.time += dt / n; } return s; }
void RAD;
