// How the valve behaves: the force balance on the disc, the gas flow, the small vessel. No three.js in here.
// The model, the read-out, the motions and check.mjs all read from this file, so a number on the display is always a computed one.
// Units: mm, N, kg/s, bar. Pressures ending in g are gauge, in a absolute.
export const ATM = 1.013, INCH = 25.4, PSI = 0.0689476;
const PI = Math.PI, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), disc = (d) => PI / 4 * d * d;

export const P = {
  set: 10.0,               // bar(g), nameplate
  tolerance: 0.03,         // set pressure tolerance above 70 psig: ±3 % (ASME VIII, table 10 of the 1900/P manual)
  // J orifice nozzle, table 3 of the 1900/P manual: H max 1.430 in = inside of the seat, F min 1.565 in = outside of the seat
  seatIn: 36.32, seatOut: 39.75,
  bore: Math.sqrt(1.496 * 4 / PI) * INCH, // actual orifice area 1.496 in² -> 35.05 mm
  areaApi: 830.3,          // mm², API 526 effective area, letter J (1.287 in²)
  Kd: 0.975,               // API 520 effective coefficient that belongs to the effective area
  lift: 9.5,               // mm, disc holder meets its stop on the guide. A quarter of the bore (8.8) is the least that uncovers the whole bore
  chamber: 57,             // mm, outside diameter of the huddling chamber, at the lip of the disc holder (estimate; the holder is 63.4)
  eta: 0.20,               // share of the annulus that really feels the chamber pressure  } both calibrated: about 7 % blowdown at
  lip: 9,                  // degrees by which the lip of the holder turns the jet downwards } 8 notches, full lift before 10 % overpressure
  notches: 30, ring: 8,    // adjusting ring: 30 notches, 8 below contact for set > 100 psig (table 11 of the 1900/P manual)
  ringPitch: INCH / 16,    // mm per turn of the ring (estimate: 16 threads per inch)
  // spring: carbon steel, closed and ground ends
  wire: 8.5, coil: 60, active: 8, total: 10, G: 79300, free: 147,
  bellowsRate: 3.1,        // N/mm (estimate)
  boltPitch: 1.5,          // mm, thread of the adjusting bolt
  mass: 1.6,               // kg: disc, holder, spindle, lower washer, a third of the spring
  zeta: 0.16,              // damping by the guide and the gas (estimate)
  asperity: 0.06, slack: 0.0020, contact: 23, // seat contact: N = contact·ln(asperity/(x+slack)). Two lapped faces let go gradually: that is the simmer
  // gas: nitrogen at 20 °C
  M: 28.01, k: 1.4, Z: 1, T: 293.15, R: 296.8,
  V: 2.0,                  // m³, the vessel (a small receiver)
  supply: 16, bleed: 0.8,  // bar(g) of the feed; kg/s through the open vent valve at 10 bar(g)
  // lifting lever: the fork lifts the release nut, the hand pulls at the end
  fork: 20, forkH: 4, hand: 170, play: 2.4, turn: 27, pack: 12, // mm from shaft to spindle, mm from shaft up to the nut, mm to the hand, mm of free play under the nut, degrees, N of packing friction felt at the hand
  mayLift: 0.75,           // ASME VIII UG-136(a)(3): the lever must work from 75 % of set upwards
  inlet: 0.25, inletBad: 4.6, // loss coefficient on ρv²/2 in the 2 in. inlet: short nozzle; a long thin line
  outlet: 1.31,            // kg/s per bar: 3 in. outlet and pipe (choked at the open end: about 1 bar in the body at rated flow)
  crack: 40, vent: 230,    // mm²: a torn bellows; the open 1/2 in. NPT bonnet vent
};
export const A = { seat: disc((P.seatIn + P.seatOut) / 2), bore: disc(P.bore), chamber: disc(P.chamber), seatD: (P.seatIn + P.seatOut) / 2 };
export const SPRING = (() => { const rate = P.G * P.wire ** 4 / (8 * P.coil ** 3 * P.active), solid = P.total * P.wire; return { rate, solid, maxTravel: P.free - solid, od: P.coil + P.wire, index: P.coil / P.wire }; })();
export const RATE = SPRING.rate + P.bellowsRate; // the disc works against both

// ------------------------------------------------------------------ API 520 Part I (SI form: kg/h, kPa, mm², K)
export const gasC = (k) => 0.03948 * Math.sqrt(k * (2 / (k + 1)) ** ((k + 1) / (k - 1)));
/** Critical gas flow in kg/h through area A (mm²) at P1 (kPa absolute). */
export const gasFlow = (area, P1, { Kd = P.Kd, k = P.k, M = P.M, T = P.T, Z = P.Z, Kb = 1, Kc = 1 } = {}) => area * gasC(k) * Kd * P1 * Kb * Kc * Math.sqrt(M / (T * Z));
/** Saturated or superheated steam in kg/h (Napier, with the high pressure correction KN). */
export const steamFlow = (area, P1, { Kd = P.Kd, Kb = 1, Kc = 1, KSH = 1 } = {}) => area * P1 * Kd * Kb * Kc * KSH * (P1 <= 10339 ? 1 : (0.02764 * P1 - 1000) / (0.03324 * P1 - 1061)) / 190.5;
export const RATED = gasFlow(P.areaApi, (P.set * 1.1 + ATM) * 100); // kg/h at 10 % overpressure

// ------------------------------------------------------------------ geometry of the flow
/** Gap between ring and disc holder with the valve shut, for a ring n notches below contact. */
export const ringGap = (n) => n / P.notches * P.ringPitch;
const curtain = (x) => PI * A.seatD * Math.max(0, x);
const narrower = (x) => { const r = curtain(x) / A.bore; return r / (1 + r ** 6) ** (1 / 6); }; // the smaller of curtain and bore, with a soft corner between them
/** Share of the rated flow at lift x. The formula of API 520 is meant for full lift, so there it is exactly 1. */
export const opening = (x) => narrower(x) / narrower(P.lift);
/**
 * Pressure in the huddling chamber, bar absolute. The gas passes two throttles in a row: the seat curtain, then the slot between ring and holder.
 * Stodola's ellipse for each (W ~ area·√(p1²−p2²)) gives the pressure between them directly.
 */
export function chamberA(p2a, pba, x, notch) { const a = opening(x) * A.bore, e = PI * P.chamber * (ringGap(notch) + Math.max(0, x)); return Math.sqrt((a * a * p2a * p2a + e * e * pba * pba) / (a * a + e * e)); }

// ------------------------------------------------------------------ force balance on the disc, + = up, N
/** Spring force with the valve shut: compression is what the bolt gives. */
export const preload = (turns) => SPRING.rate * (compression0 + turns * P.boltPitch);
/** Speed of the jet after expanding from the inlet to the body pressure, m/s. */
export const jetSpeed = (p2a, pba) => Math.sqrt(2 * P.k / (P.k - 1) * P.R * P.T * Math.max(0, 1 - (pba / Math.max(p2a, pba)) ** ((P.k - 1) / P.k)));
/**
 * Three upward forces of the gas:
 *  1. p on the seat area. When the gas flows it no longer stands still under the disc, but the jet that turns there pushes about as hard: impulse of the choked bore 1.27·p·Abore = 1.08·p·Aseat. So this term stays p·Aseat
 *  2. the pressure of the huddling chamber on the annulus outside the seat: this makes the pop
 *  3. the reaction of the jet, which the lip of the holder turns a little downwards: this carries the disc to full lift
 */
export const gasForce = (p2a, pba, x, notch) => 0.1 * ((p2a - ATM) * A.seat + P.eta * (chamberA(p2a, pba, x, notch) - pba) * (A.chamber - A.seat)) + (x > 0 ? flow(p2a, x) * jetSpeed(p2a, pba) * Math.sin(P.lip * PI / 180) : 0);
/** Force of the seat on the disc. */
export const seatForce = (x) => (x >= P.asperity - P.slack ? 0 : x >= 0 ? P.contact * Math.log(P.asperity / (x + P.slack)) : P.contact * Math.log(P.asperity / P.slack) - x * P.contact / P.slack);
/** Back pressure works on the top of the disc only when the bellows leaks: then the bonnet fills, as far as its vent lets it. */
export const bonnetA = (s) => { const pb = s.pba; if (s.bellows > 0.5) return ATM; const v = s.vent > 0.5 ? P.vent : 0; return Math.sqrt((P.crack ** 2 * pb * pb + v * v * ATM * ATM) / (P.crack ** 2 + v * v)); };
const backForce = (s) => (s.bellows > 0.5 ? 0 : 0.1 * ((bonnetA(s) - ATM) * A.seat));

/** Pressure at which the shut valve lets go: the highest pressure for which a shut or simmering position still balances. bar(g) */
export function popAt(turns, notch, { back = 0, bellows = 1, vent = 1 } = {}) {
  const pba = ATM + back, F0 = preload(turns) + backForce({ pba, bellows, vent }); let best = 0;
  for (let i = 0; i <= 160; i++) { const x = (i / 160) ** 2 * 0.4; let lo = 0, hi = 60; for (let k = 0; k < 34; k++) { const p = (lo + hi) / 2; if (gasForce(p + ATM, pba, x, notch) + seatForce(x) - RATE * x < F0) lo = p; else hi = p; } if (lo > best) best = lo; else if (lo < best - 0.02) break; }
  return best;
}
/** Pressure at the valve inlet at which the open valve can no longer stay open. bar(g) */
export function closeAt(turns, notch) {
  const F0 = preload(turns); let best = 99, at = 0;
  for (let i = 1; i <= 120; i++) { const x = P.lift * i / 120; if (x < 0.4) continue; let lo = 0, hi = 60; for (let k = 0; k < 34; k++) { const p = (lo + hi) / 2, pba = bodyA(flow(p + ATM, x), 0); if (gasForce(p + ATM, pba, x, notch) - RATE * x < F0) lo = p; else hi = p; } if (lo < best) { best = lo; at = x; } }
  return { p: best, x: at };
}
/** Flow in kg/s at inlet pressure p2a and lift x. */
export const flow = (p2a, x) => gasFlow(P.areaApi, p2a * 100) / 3600 * opening(x) * Math.sqrt(clamp(1 - (ATM / Math.max(p2a, ATM)) ** 4)); // the root only matters below about 1 bar(g)
/** Pressure in the body and the outlet pipe, bar absolute. */
export const bodyA = (W, back) => Math.sqrt((ATM + back) ** 2 + (W / P.outlet) ** 2);

let compression0 = 0; { let lo = 0, hi = 80; for (let i = 0; i < 40; i++) { compression0 = (lo + hi) / 2; if (popAt(0, P.ring) < P.set) lo = compression0; else hi = compression0; } } // the bolt is where the shop left it: pops at the nameplate pressure
export const COMPRESSION = compression0;
export const PER_TURN = popAt(1, P.ring) - popAt(0, P.ring); // bar per turn of the bolt

// ------------------------------------------------------------------ in time
export const newState = (o = {}) => ({
  p1a: 8 + ATM, p2a: 8 + ATM, pba: ATM, x: 0, v: 0, W: 0, t: 0, open: false, peak: 0, pops: 0, lastPop: 0, lastShut: 0, Ffork: 0, hand: 0, Win: 0,
  turns: 0, notch: P.ring, lock: 1, bellows: 1, vent: 1, gag: 0, back: 0, feed: 0, bleed: 0, lever: 0, bad: 0, ...o,
});
/** Height the fork has reached above the shut position of the release nut. */
export const forkRise = (lever) => { const a = P.turn * PI / 180 * lever; return P.fork * Math.sin(a) - P.forkH * (1 - Math.cos(a)) - P.play; };
/** Pull at the end of the lever that starts to lift the disc at pressure pg. */
export const handForce = (pg, turns = 0) => Math.max(0, preload(turns) - 0.1 * pg * A.seat) * P.fork / P.hand + P.pack;
const feedK = RATED / 3600 / Math.sqrt((P.supply + ATM) ** 2 - (P.set * 1.1 + ATM) ** 2), /* wide open the feed gives exactly the rated flow at 10 % overpressure: the case the valve was sized for */ bleedK = P.bleed / Math.sqrt((P.set + ATM) ** 2 - ATM ** 2);

/** Runs the valve and the vessel for dt seconds. Returns what could be heard: 'pop', 'shut'. */
export function step(s, dt) {
  const H = 1e-4, n = Math.max(1, Math.round(dt / H)), h = dt / n, heard = [], c = 2 * P.zeta * Math.sqrt(RATE * 1000 * P.mass) / 1000, cs = 2 * 0.45 * Math.sqrt(P.contact / P.slack * 1000 * P.mass) / 1000; // N per mm/s
  const F0 = preload(s.turns), K = s.bad ? P.inletBad : P.inlet, A2 = disc(49.3) * 1e-6, tau = s.bad ? 0.010 : 0.0006, rise = forkRise(s.lever);
  for (let i = 0; i < n; i++) {
    // inlet line: loss K·ρv²/2 at the flow the valve takes; the line follows in the time a pressure wave needs
    s.W = flow(s.p2a, s.x); const rho = s.p1a * 1e5 / (P.R * P.T), loss = K * (s.W / A2) ** 2 / (2 * rho) / 1e5; s.p2a += (Math.max(ATM, s.p1a - loss) - s.p2a) * (1 - Math.exp(-h / tau)); s.pba = bodyA(s.W, s.back);
    // disc
    const lift = Math.max(0, rise - s.x) * (s.lever > 0 ? 900 : 0), gag = s.gag > 0.5 ? 400 + Math.max(0, s.x + 0.004) * 2e5 : 0; s.Ffork = lift;
    let F = gasForce(s.p2a, s.pba, s.x, s.notch) + seatForce(s.x) + lift - F0 - RATE * s.x - backForce(s) - gag; if (s.x > P.lift) F -= (s.x - P.lift) * 4000;
    const damp = s.x < P.asperity || s.x > P.lift ? cs : lift > 0 ? 1.2 : c, b = damp * h / P.mass * 1000; s.v = (s.v + F * h / P.mass * 1000) / (1 + b); s.x += s.v * h;
    // vessel, at constant temperature
    s.Win = s.feed <= 0 ? 0 : feedK * s.feed ** 1.6 * Math.sqrt(Math.max(0, (P.supply + ATM) ** 2 - s.p1a ** 2)); const out = s.W + (s.bleed > 0 ? s.bleed * bleedK * Math.sqrt(Math.max(0, s.p1a ** 2 - ATM ** 2)) : 0);
    s.p1a = Math.max(ATM, s.p1a + (s.Win - out) * P.R * P.T / P.V / 1e5 * h);
    // what just happened
    if (!s.open && s.x > 0.8) { s.open = true; s.byHand = s.lever > 0.1; if (!s.byHand) { s.lastPop = s.p1a - ATM; s.pops++; if (s.lock < 0.5) s.turns -= 0.04; } heard.push('pop'); } // a loose bolt works itself back a little at every pop (illustrative)
    else if (s.open && s.x < 0.02) { s.open = false; if (!s.byHand) s.lastShut = s.p1a - ATM; heard.push('shut'); }
    if (s.x > s.peak) s.peak = s.x;
  }
  s.hand = s.lever > 0.02 ? s.Ffork * P.fork / P.hand + P.pack : 0; s.t += dt; return heard;
}
/** What an observer would call it. */
export const phase = (s) => (s.gag > 0.5 ? 'gag' : s.x > P.lift * 0.94 ? 'full' : s.x > 0.3 ? 'open' : s.x > 0.0035 ? 'simmer' : 'shut');

/** Slow rise, then slow fall, of the vessel pressure: finds simmer, pop, full lift and reseat by running the valve. For check.mjs and the drawing. */
export function sweep(o = {}, rate = 0.12) {
  const s = newState({ p1a: 7.5 + ATM, p2a: 7.5 + ATM, ...o }), r = { simmer: null, pop: null, full: null, shut: null, liftAtPop: 0, trace: [] }, top = (o.top ?? 1.12) * P.set * (1 + (o.turns ?? 0) * PER_TURN / P.set) + (o.extra ?? 0); let p = 7.5, up = true;
  for (let t = 0; t < 120; t += 0.004) { // the source is large here: the vessel pressure is imposed
    p += (up ? rate : -rate) * 0.004; if (p > top) up = false; if (p < 5) break; s.p1a = p + ATM; const was = s.open; step(s, 0.004); s.p1a = p + ATM;
    if (up && r.simmer === null && s.x > 0.0035) r.simmer = p; if (up && !was && s.open && r.pop === null) { r.pop = p; r.t = t; } if (r.pop !== null && r.liftAtPop === 0 && t > r.t + 0.3) r.liftAtPop = s.x; if (r.full === null && r.pop !== null && t > r.t + 0.4 && s.x > P.lift * 0.985) r.full = p; if (!up && was && !s.open) { r.shut = p; break; } r.trace.push([p, s.x]);
  }
  return r;
}
