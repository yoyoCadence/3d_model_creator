// Flight of the four blades: strips of blade, flapping hinge, downwash. Works with the full 4 m blades; the stand shows them slowed down. No three.js.
import { ROTOR, HEAD, LOCK, TAU, RAD, range, clamp } from './size.js';
const { sin, cos, hypot, sqrt, PI, max, min, atan2 } = Math, RHO = 1.225, SLOPE = 5.7, R = ROTOR.R / 100, E = HEAD.flap / 100, C = ROTOR.chord / 100, r0 = 0.14 * R, N = 10, DR = (0.985 * R - r0) / N, RS = range(N, (i) => r0 + (i + 0.5) * DR), AREA = PI * R * R;
/** Inertia of a blade about its hinge, from the Lock number (an estimate); mass and middle of an even blade to match. */
export const INERTIA = RHO * SLOPE * C * R ** 4 / LOCK, MASS = 3 * INERTIA / (R - E) ** 2, ARM = (R - E) / 2; export const G = 9.81, WEIGHT = ROTOR.weight * G;
export const DT = 0.0006;
/** The stops that carry the blades at rest are drawn back by small weights once the head turns fast enough. */
export const stopAt = (turn) => HEAD.droop + (HEAD.low - HEAD.droop) * clamp((turn - 0.35) / 0.25);
/** pitch(psi) = blade pitch at 3/4 radius; turn 0..1 = part of full speed; wind = metres a second from ahead. */
export function createRotor() {
  const s = { psi: 0, turn: 0, wind: 0, vi: 0, T: 0, b: range(ROTOR.n, () => ({ f: HEAD.droop, fd: 0, L: 0, t: 0 })), t: 0 };
  s.step = (pitch, dt = DT) => {
    const om = s.turn * ROTOR.omega; s.psi += om * dt; let T = 0; const stop = stopAt(s.turn);
    s.b.forEach((b, i) => { const psi = s.psi + i * TAU / ROTOR.n, sp = sin(psi), cp = cos(psi), th = pitch(psi); let L = 0, M = 0;
      for (const r of RS) { const ut = om * r + s.wind * sp; if (ut < 1) continue; const up = s.vi + (r - E) * b.fd + s.wind * b.f * cp, al = clamp(th + ROTOR.twist * (r / R - 0.75) - up / ut, -0.25, 0.25), d = 0.5 * RHO * C * SLOPE * al * ut * ut * DR; L += d; M += d * (r - E); }
      const acc = (M - MASS * G * ARM) / INERTIA - om * om * (1 + 1.5 * E / (R - E)) * b.f; b.fd += acc * dt; b.f += b.fd * dt; if (b.f < stop) { b.f = stop; b.fd = max(0, b.fd); } b.L = L; b.t = th; T += L; });
    s.T += (T - s.T) * min(1, dt * 40); const v = s.vi, vt = max(0, s.T) / (2 * RHO * AREA * max(2, hypot(s.wind, v))); s.vi += (vt - v) * min(1, dt * 12); s.t += dt;
  };
  /** Which way the disc leans: ahead and right are positive, in radians; cone = mean rise. Read from the four blades. */
  s.disc = () => { const q = s.b.map((b, i) => [b.f, s.psi + i * TAU / ROTOR.n]), m = (g) => q.reduce((a, x) => a + g(...x), 0) / 2; return { ahead: m((f, p) => f * cos(p)), right: -m((f, p) => f * sin(p)), cone: m((f) => f) / 2 }; };
  return s;
}
void sqrt; void atan2; void RAD;
