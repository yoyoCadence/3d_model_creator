// Stirling engine, gamma type: sizes in millimetres, where every moving piece stands, the gas, and the speed. No three.js here.
// x to the right (hot end on the left), y up, z to the viewer. The crank turns from +x over +y, seen from the front.
export const TAU = Math.PI * 2, RAD = Math.PI / 180, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i, n));
const { sin, cos, sqrt, PI, abs, exp, sign, min, max } = Math;

export const D = {
  crank: [72, 125], r: 12,                                                        // where the shaft is; radius of the one crank pin: both strokes are 24
  piston: { bore: 25, rod: 50, h: 22, up: 8 },                                    // power piston, straight under the shaft
  disp: { bore: 36, gap: 0.7, len: 70, rod: 62, stem: 47, clear: 0.6, tube: 2 },  // displacer, to the left of the shaft: rod = connecting rod, stem = from its joint to the face of the displacer
  dead: 7.6, wheel: { R: 70, z: -42, w: 13 }, base: { x: [-168, 152], z: [-84, 70], h: 20 },
  tank: { x: [-72, -24], z: 32, y: [96, 158] }, lamp: { x: -109, wick: 74, bowl: 21 }, board: { x: [-160, 6], y: [168, 270], z: -58 },
};
const [XC, H] = D.crank, r = D.r, AP = PI * (D.piston.bore / 2) ** 2 / 1000, AD = PI * (D.disp.bore / 2) ** 2 / 1000;   // cm3 for a mm of stroke
export const SWEPT = { piston: AP * 2 * r, disp: AD * 2 * r };

// ---- the mechanism. a: angle of the crank pin
export const pin = (a) => [XC + r * cos(a), H + r * sin(a)];
export const joint = (a) => XC + r * cos(a) - sqrt(D.disp.rod ** 2 - (r * sin(a)) ** 2);                                 // x of the joint on the displacer's stem
export const wrist = (a) => H + r * sin(a) - sqrt(D.piston.rod ** 2 - (r * cos(a)) ** 2);                              // y of the wrist pin of the power piston
const J0 = joint(PI), J1 = joint(0), W0 = wrist(-PI / 2), W1 = wrist(PI / 2);
export const HOT = J0 - D.disp.stem - D.disp.len - D.disp.clear, COLD = J1 - D.disp.stem + D.disp.clear;                // inside ends of the displacer's cylinder
export const FLOOR = W0 - (D.piston.h - D.piston.up) - 0.8, LIP = W1 + D.piston.up + 1.5;                              // floor and upper edge of the power cylinder
export const face = (a) => joint(a) - D.disp.stem;                                                                     // x of the displacer's right face
// ---- the gas, cm3, kelvin, kPa
export const vol = (a) => { const cold = AD * (COLD - face(a)), hot = AD * (face(a) - D.disp.len - HOT), p = AP * (wrist(a) - W0); return { hot, cold, p, total: hot + cold + p + D.dead }; };
export const VMIN = min(...range(360, (i) => vol(i * RAD).total)), VMAX = max(...range(360, (i) => vol(i * RAD).total)), ATM = 101.3, ROOM = 295;
const sum = (a, Th, Tc) => { const v = vol(a); return v.hot / Th + (v.cold + v.p) / Tc + D.dead / ((Th + Tc) / 2); };
const TAB = range(180, (i) => i * TAU / 180), memo = new Map();
/** One turn at these temperatures: gas is lost or gained past the piston until the middle pressure is that of the room. */
export function cycle(Th, Tc) { const k = `${Math.round(Th)},${Math.round(Tc)}`; if (memo.has(k)) return memo.get(k); const m = ATM / (TAB.reduce((s, a) => s + 1 / sum(a, Th, Tc), 0) / TAB.length); let W = 0; const P = TAB.map((a) => m / sum(a, Th, Tc)), V = TAB.map((a) => vol(a).total); for (let i = 0; i < TAB.length; i++) { const j = (i + 1) % TAB.length; W += (P[i] + P[j]) / 2 * (V[j] - V[i]) / 1000; } const o = { m, W, P, V, max: max(...P), min: min(...P) }; memo.set(k, o); return o; }   // W in joules
export const pressure = (a, Th, Tc) => cycle(Th, Tc).m / sum(a, Th, Tc);
/** The gas never gets quite as hot or as cold as the walls; the faster it turns the less time it has. w in rad/s. */
export const gas = (Th, Tc, w) => { const e = 0.62 / (1 + abs(w) / 75), M = (Th + Tc) / 2; return [M + (Th - M) * e, M + (Tc - M) * e]; };

// ---- speed. J of the wheel and what goes with it; rubbing: a part that is always there and one that grows with speed (N m)
export const RUN = { J: 7.5e-4, rub: 0.0112, drag: 2.6e-5, load: 0.006, heat: 620, hotTime: 7, coldTime: 9 };
export const torque = (a, Tg) => { const h = 1e-3; return (pressure(a, ...Tg) - ATM) * (vol(a + h).total - vol(a - h).total) / (2 * h) / 1000; };   // kPa cm3 = mJ
export const fresh = () => ({ a: -60 * RAD, w: 0, Th: ROOM, Tc: ROOM });
/** Shown slower the faster it turns: at 1000 turns a minute the picture runs about ten times slower. */
export const shown = (w) => w / (1 + abs(w) / 12);
/** One step of dt seconds. flame 0..1, ice, load 0 or 1, push: torque of a hand. Warming up is shown faster than it is, turning slower. */
export function step(s, dt, { flame = 0, ice = 0, load = 0, push = 0 } = {}) {
  const Tg = gas(s.Th, s.Tc, s.w), aim = ROOM + 330 * flame, cold = ice ? 276 : ROOM + (s.Th - ROOM) * 0.075; s.Th += (aim - s.Th) * (1 - exp(-dt / RUN.hotTime)); s.Tc += (cold - s.Tc) * (1 - exp(-dt / RUN.coldTime));
  const n = 4; for (let i = 0; i < n; i++) { const h = dt / n, T = torque(s.a, Tg) + push; let w = s.w + T / RUN.J * h; const f = (RUN.rub + RUN.drag * abs(w) + load * RUN.load * min(1, abs(w) / 20)) / RUN.J * h; w = abs(w) <= f ? 0 : w - sign(w) * f; s.w = w; s.a += shown(w) * h; } return s;
}
/** The speed at which the work of a turn is used up by rubbing (and by the dynamo). */
export function steady(Th, Tc, load = 0) { let best = 0; for (let w = 1; w < 260; w += 0.5) { const W = cycle(...gas(Th, Tc, w)).W, F = TAU * (RUN.rub + RUN.drag * w + load * RUN.load * min(1, w / 20)); if (W > F) best = w; } return best; }
export const rpm = (w) => w * 60 / TAU;
