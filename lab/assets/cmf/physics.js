// How the meter works, without three.js. The display, the oscilloscope, the moving tubes, the motions, the drawing and check.mjs all read this file.
//
//   real constant   taken from a source (named beside it)
//   fitted          chosen so that a computed value meets a published one; only two: brace bar position and the mass of the drive magnet
//   shown           my own round number so that an effect can be seen; the note in asset.json says so
import { D } from './sheet.js';
import { halfPath, tubeModes } from './tube.js';

export const PATH = Object.assign(halfPath(D.tube), { R: D.tube.R }), L = PATH.L;
/** 316L: E at 20 °C, Poisson 0.30, density. */
export const STEEL = { E: 193e9, G: 193e9 / 2.6, rho: 7980 };
export const PICK = PATH.flat + PATH.R * Math.PI / 2; // where the tube runs straight up on the outside of the bend: the pickoffs sit there (s from the middle, mm)
export const BRACE = D.brace.at.map((b) => L - b);
const lumps = [{ s: 0, kg: D.drive.kg / 2 }, { s: PICK, kg: D.pick.kg }];
/** Beam model of one tube filled with a fluid of density rhoF (kg/m³). */
export const modes = (rhoF, size = 14) => tubeModes({ path: PATH, sec: D.tube, mt: STEEL, rhoF, lumps, brace: BRACE, size });

// ------------------------------------------------------------------------------------------------ calibration, done once like in the maker's flow lab
export const AIR = 1.2, WATER = 998.2, T0 = 20, SLOW = 120; // SLOW: everything that moves is shown 120 times slower
export const M0 = modes(WATER), Ma = modes(AIR);
/** Tube periods on air and on water in µs, and the flow calibration factor in kg/s per µs. */
export const K1 = 1e6 / Ma.f, K2 = 1e6 / M0.f, FCF = M0.fcf(PICK) * 1e-6;
/** 316L gets softer when warm: the square of the tube period grows 4.44 % per 100 °C (density temperature coefficient on Micro Motion sensor tags). */
export const DT = 4.44e-4;
export const NOMINAL = 47900, MAX = 87100, ZERO_STABILITY = 1.3; // kg/h, ELITE CMF200 data sheet PS-00374 rev AI / AK
export const PICK_MV = 3.4; // pickoff voltage, mV peak to peak per Hz (Micro Motion transmitter manual, sensor pickoff values, model CMF)
const KGH = 3600;

/** Period of the filled tube (µs). Period² is a straight line in density: a stiffness and two masses. */
export const period = (rho, T = T0) => Math.sqrt((K1 ** 2 + (K2 ** 2 - K1 ** 2) * (rho - AIR) / (WATER - AIR)) * (1 + DT * (T - T0)));
/** The other way round, as the transmitter does it. */
export const density = (tau, T = T0) => AIR + (WATER - AIR) * (tau ** 2 / (1 + DT * (T - T0)) - K1 ** 2) / (K2 ** 2 - K1 ** 2);
/** Time shift (µs) for a mass flow (kg/h), and back. A warm tube is softer and twists more. */
export const shift = (kgh, T = T0) => kgh / KGH / FCF * (1 + DT * (T - T0));
export const massFlow = (us, T = T0) => us * FCF * KGH / (1 + DT * (T - T0));

const water = (T) => 1000 * (1 - (T + 288.9414) / (508929.2 * (T + 68.12963)) * (T - 3.9863) ** 2); // Kell type formula, 0–100 °C, within 0.1 kg/m³
export const FLUIDS = [
  { id: 'water', zh: '水', rho: water },
  { id: 'diesel', zh: '柴油', rho: (T) => 840 * (1 - 8.3e-4 * (T - 15)) },            // typical diesel, volume factor about 0.00083 / °C
  { id: 'brine', zh: '鹽水 20%', rho: (T) => 1147.8 - 0.47 * (T - 20) },               // 20 % NaCl, CRC handbook 1.1478 at 20 °C
  { id: 'empty', zh: '空管', rho: () => AIR },
];

// ------------------------------------------------------------------------------------------------ what happens in the plant
export const LEAK = 150;       // kg/h that still creeps through the shut control valve: 0.3 % of rated flow, class II of ANSI/FCI 70-2 allows 0.5 %. shown
export const OFFSET = 0.12;    // µs: zero shift of this installation (pipe stress, uneven damping). Real shifts are of this order or smaller. shown
export const CUTOFF = 25;      // kg/h: below this the display says 0 (low flow cutoff, about 0.05 % of rated flow)
export const GVF = 0.04;       // gas slider at the end = 4 % by volume
export const F = 2.5;          // how much more a bubble moves than the liquid round it: 1 (thick) … 3 (thin liquid), after Hemp and Weinstein. Water with mm bubbles is near the upper end
export const GAIN0 = 4, GAIN1 = 9; // drive power on clean liquid in %, and how many times more per 1 % of gas (literature: about tenfold once free gas shows up)
export const ZERO_TIME = 4;    // s, a real one takes 20–60 s

/** How freely the ball valve passes: 0 open … 1 shut. Tight from 0.93 on, because the seat overlaps the port. */
export const portOpen = (v) => { const a = Math.min(1, Math.max(0, 1 - v / 0.93)); return a * a * (3 - 2 * a); };

function dice(seed) { let s = seed >>> 0; const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; return () => (r() + r() + r() + r() - 2) * 1.73; } // about a normal deviate

/** The running meter. step(dt, hands) moves it on; hands: { valve 0..1, flow 0..1, fluid 0..3, temp °C, gas 0..1 }. zeroNow() starts a zero calibration, factory() restores the factory zero. */
export function createMeter(seed = 7) {
  const n = dice(seed), S = { flow: 0, gas: 0, theta: 0, run: 0, zero: 0, dt: 0, tau: K2, shown: { flow: 0, rho: WATER, T: T0 }, gain: GAIN0, amp: 1, zeroing: null, note: null, zeroAt: null, noise: 0, first: true, fluid: 0 };
  const out = () => S;
  S.zeroNow = () => { if (!S.zeroing) S.zeroing = { t: 0, sum: 0, sq: 0, n: 0, flow: 0, gas: 0 }; }; S.factory = () => { S.zeroing = null; S.zeroAt = null; S.zero = 0; S.note = { kind: 'factory', left: 6 }; };
  S.step = (dt, h) => {
    const T = h.temp ?? T0, liquid = FLUIDS[h.fluid], rhoL = liquid.rho(T), empty = liquid.id === 'empty', open = portOpen(h.valve);
    // the pump holds the pressure, so mass flow goes with the square root of density at a given valve opening
    const want = empty ? 0 : open * (NOMINAL * h.flow + LEAK) * Math.sqrt(rhoL / WATER), k = (tc) => (S.first ? 1 : 1 - Math.exp(-dt / tc));
    S.flow += (want - S.flow) * k(0.35); if (Math.abs(S.flow - want) < 0.5) S.flow = want;
    // bubbles are carried in by the flow; when it stops they rise out of the hanging tubes into the pipe above
    const carried = empty ? 0 : h.gas * GVF * Math.min(1, S.flow / (0.08 * NOMINAL)); S.gas += (carried - S.gas) * k(S.gas > carried ? 2.2 : 0.8); if (Math.abs(S.gas - carried) < 1e-5) S.gas = carried;
    S.T = T; S.rho = rhoL; S.apparent = rhoL * (1 - F * S.gas); S.fluid = h.fluid; S.empty = empty;
    const need = GAIN0 * (1 + GAIN1 * S.gas * 100); S.gain = Math.min(100, need); S.amp = Math.min(1, 100 / need); // the drive has a limit; beyond it the swing gets smaller
    S.noise += (n() - S.noise) * (1 - Math.exp(-dt / 0.12)); const dirt = S.gas * 100;
    S.tauTrue = period(S.apparent, T); S.tau = period(S.apparent + S.noise * 9 * dirt, T); S.f = 1e6 / S.tau; S.mV = PICK_MV * S.f * S.amp;
    // decoupled bubbles also make the meter read low in mass flow: (F - 1) a / (1 - a)
    S.seen = S.flow * (1 - (F - 1) * S.gas / (1 - S.gas)); S.offset = OFFSET * (0.55 + 0.45 * S.rho / WATER); // the zero belongs to the fluid it was taken with
    S.dt = shift(S.seen, T) + S.offset + S.noise * (0.0015 + 0.9 * dirt * (0.15 + S.flow / NOMINAL)); // µs, what the two pickoffs really show
    if (S.zeroing) { const z = S.zeroing; z.t += dt; z.sum += S.dt; z.sq += S.dt ** 2; z.flow += S.flow; z.gas += S.gas; z.n++; if (z.t >= ZERO_TIME) { S.zero = z.sum / z.n; const sd = Math.sqrt(Math.max(0, z.sq / z.n - S.zero ** 2)); S.note = { kind: sd > 0.03 ? 'noisy' : Math.abs(S.zero) > 0.5 ? 'high' : empty ? 'empty' : 'ok', left: 9, sd }; S.zeroAt = { flow: z.flow / z.n, gas: z.gas / z.n, empty }; S.zeroing = null; } }
    else if (S.note && (S.note.left -= dt) <= 0) S.note = null;
    const mass = massFlow(S.dt - S.zero, T), a = k(0.4); S.shown.flow += (mass - S.shown.flow) * a; S.shown.rho += (density(S.tau, T) - S.shown.rho) * k(0.5); S.shown.T += (T - S.shown.T) * k(0.5);
    S.theta += 2 * Math.PI * S.f / SLOW * dt; S.run += S.flow / S.rho / KGH / SLOW * dt; // m³ that has gone by, on the slowed clock
    S.first = false; return out();
  };
  /** Text for the display. The meter does not know what is in the pipe: it warns on drive gain and density only, like a real one. */
  S.read = () => {
    const r = S.shown, flow = Math.abs(r.flow) < CUTOFF ? 0 : r.flow;
    const alarm = S.zeroing ? 'zeroing' : r.rho < 300 ? 'empty' : S.gain >= 99.5 ? 'saturated' : S.gain > 20 ? 'gas' : S.note?.kind ?? null;
    return { flow, rho: r.rho, T: r.T, gain: S.gain, alarm, progress: S.zeroing ? S.zeroing.t / ZERO_TIME : 0 };
  };
  return S;
}

// ------------------------------------------------------------------------------------------------ the shape of the swinging tube
export const SWING = 8;        // mm: swing of each tube at the drive coil as shown. The real one is of the order of 0.1 mm
export const TWIST = 30;       // the Coriolis twist is shown this many times larger still, otherwise it would be 2 % of the swing
/** Displacement [w, rx, ry] (mm, rad, rad) of the FRONT tube at s (mm along the tube from the middle, negative = inlet side). The back tube moves the other way.
 *  m: { theta, flow (kg/h), amp }. */
export function deflect(s, { theta, flow, amp }) {
  const a = Math.abs(s), sg = s < 0 ? -1 : 1, A = SWING * amp, si = A * Math.sin(theta), co = A * TWIST * (flow / KGH / 2) * Math.cos(theta), d = (t, k) => M0.lerp(t, a, k);
  // drive mode: w and rx even, ry odd. Coriolis: w and rx odd, ry even. Rotations come per metre of swing
  return [si * d(M0.drive, 0) + sg * co * d(M0.twist, 0), (si * d(M0.drive, 1) + sg * co * d(M0.twist, 1)) / 1000, (sg * si * d(M0.drive, 2) + co * d(M0.twist, 2)) / 1000];
}
/** Volume (m³) needed to get from the start of the marker path to s: markers move at the true speed, slowed like everything else. */
export const AREA = { tube: Math.PI * (D.tube.id / 2000) ** 2, pipe: Math.PI * (D.pipe.id / 2000) ** 2 };
export const speed = (kgh, rho = WATER) => kgh / KGH / rho / 2 / AREA.tube; // m/s in the tubes
