// What the liquid, the float and the radar pulse do. No three.js here: the model, the screens, the motions, the drawing and check.mjs all read this file.
// Heights h are in mm above the centre of the LOWER process connection (0 %). Pressures in Pa absolute, areas in m², densities in kg/m³.
import { D } from './dims.js';

export const G = 9.81, ATM = 101325, C = 299792458;                  // m/s², Pa, m/s
export const P0 = ATM + 0.5e5;                                       // vapour space of the vessel: 0.5 bar(g), held by its own pressure control
export const SPAN = D.span;                                          // 0…100 % = centre to centre of the two connections
export const pct = (h) => h / SPAN * 100, mm = (p) => p * SPAN / 100;

/** Services. rho kg/m³, eps relative permittivity, sigma S/m (damps the pulse on its way through the liquid). Handbook values near 20 °C, rounded. */
export const MEDIA = [
  { id: 'water', zh: '水', rho: 1000, eps: 80, sigma: 0.03, color: '#2f8fd0' },
  { id: 'diesel', zh: '柴油', rho: 840, eps: 2.1, sigma: 0, color: '#d9a521' },
  { id: 'naphtha', zh: '輕油', rho: 680, eps: 1.9, sigma: 0, color: '#c9c06a' },
];

// ---------------------------------------------------------------- the float: weight from its own drawing, then Archimedes
const cm3 = (x) => x / 1000, ring = (R, r, L) => Math.PI * (R * R - r * r) * L;                                    // mm³ of a tube
export const FLOAT = (() => {
  const { r, L, wall, end } = D.float, side = ring(r, r - wall, L - 2 * end), caps = 2 * Math.PI * r * r * 1.18 * wall; // a dished end has about 1.18 × the area of a flat one
  const shell = cm3(side + caps) * 4.51, magnets = cm3(D.magnet.n * Math.PI * D.magnet.r ** 2 * D.magnet.L) * 7.5, carrier = D.magnet.carrier; // g: titanium grade 2, NdFeB, aluminium rings
  const mass = (shell + magnets + carrier) / 1000, area = Math.PI * r * r / 1e6, capVol = Math.PI * r * r * end * 2 / 3 / 1e9, volume = area * (L - 2 * end) / 1000 + 2 * capVol;
  return { mass, area, capVol, volume, shell, magnets, minSG: mass / (volume * 0.92) / 1000 };                       // 8 % of the volume must stay dry
})();
/** Depth of the float under the liquid surface (mm) that carries its weight; r is the density. */
export const immersion = (rho) => (FLOAT.mass / rho - FLOAT.capVol) / FLOAT.area * 1000 + D.float.end;
export const DESIGN = 1000;                                          // the float was ordered for SG 1.00: its magnet sits at the waterline in water
export const MAGNET = immersion(DESIGN);                             // height of the magnet above the bottom of the float
/** Bottom of the float and height of its magnet for a chamber level h: free, resting on the spring, or pressed against the top stop. */
export function float(h, rho) {
  const free = h - immersion(rho), y = Math.min(D.stop.top - D.float.L, Math.max(D.stop.bottom, free));
  return { y, magnet: y + MAGNET, state: y > free + 0.01 ? 'spring' : y < free - 0.01 ? 'top' : 'free' };
}
/** Angle of flag i for a magnet at height m: 0 white, 1 red. The field turns it while the magnet passes, over ± 7 mm; before and after it is held by its neighbours. */
export const flagAngle = (i, m) => { const t = Math.min(1, Math.max(0, (m - flagY(i)) / 14 + 0.5)); return t * t * (3 - 2 * t); };
export const flagY = (i) => D.flag.from + (i + 0.5) * D.flag.pitch;
export const TOO_FAST = 150;                                        // mm/s: a magnet that passes faster leaves the flags behind (estimate; makers only say "open slowly")

// ---------------------------------------------------------------- does the magnet reach the flags? Two poles for every bar magnet in the float, summed
const POLE = 1.1 / (4e-7 * Math.PI) * Math.PI * (D.magnet.r / 1000) ** 2;                                          // A·m: NdFeB, 1.1 T left at working temperature (estimate)
/** Field in mT at height y above the magnets and z in front of the chamber's axis: [size, upward, outward]. */
export function field(y, z) {
  let by = 0, bz = 0; for (let i = 0; i < D.magnet.n; i++) for (const s of [1, -1]) { const a = 2 * Math.PI * i / D.magnet.n, dx = D.magnet.ring * Math.sin(a) / 1000, dy = (y - s * D.magnet.L / 2) / 1000, dz = (z - D.float.z - D.magnet.ring * Math.cos(a)) / 1000, k = s * 1e-4 * POLE / Math.hypot(dx, dy, dz) ** 3; by += k * dy; bz += k * dz; } return [Math.hypot(by, bz), by, bz];
}
export const REACH = D.flag.z - (D.float.z + D.magnet.ring + D.magnet.r);                                           // mm from the face of the float's magnets to the axis of the flags
export const HOLD = 2e-7 * (0.2 / (4e-7 * Math.PI) * Math.PI * 1.5e-3 ** 2) / (D.flag.pitch / 1000) ** 2 * 1000;    // mT from one neighbour's magnet (ferrite rod Ø 3, estimate): this is what holds a flag

// ---------------------------------------------------------------- the radar: a pulse on a coaxial line
const TOP = D.top, LINE = D.probe.L;                                 // reference plane = sealing face of the top flange; length of the probe below it
/** Echoes: distance d (mm of travel in gas) as the instrument plots it, and amplitude (−1…1). R = (1 − √ε)/(1 + √ε) at the surface of a filled coaxial line; open end +1. */
export function echoes(h, m) {
  const n = Math.sqrt(m.eps), wet = Math.max(0, h - (TOP - LINE)), dry = LINE - Math.min(LINE, wet), R = (1 - n) / (1 + n), loss = Math.exp(-m.sigma * 376.73 / n * wet / 1000);   // two ways through the liquid: α = σ Z0 / 2n
  const list = [{ id: 'ref', d: 0, a: 0.32 }];                       // fiducial: the step in impedance at the seal
  if (wet > 1) list.push({ id: 'level', d: dry, a: R * 0.95 });
  list.push({ id: 'end', d: dry + wet * n, a: (wet > 1 ? (1 - R * R) : 1) * loss * 0.95 });
  for (const e of list) e.ns = 2 * e.d / 1000 / C * 1e9; return list;
}
export const PULSE = 26;                                             // mm, half width of the plotted pulse (about 0.17 ns)
export const waveform = (d, list) => list.reduce((s, e) => s + e.a * Math.exp(-(((d - e.d) / PULSE) ** 2) * Math.LN2), 0);
/** What the transmitter makes of it. Below the probe there is no surface to find: it reports the low end and says so. */
export function radar(h, m) {
  const e = echoes(h, m).find((q) => q.id === 'level'); if (!e || h < D.probe.low) return { ok: false, level: Math.max(0, mm(-1.25)), mA: 3.8, ns: null };
  const level = TOP - e.ns * 1e-9 * C / 2 * 1000, blind = m.eps > 10 ? D.probe.blind80 : D.probe.blind2; return { ok: TOP - level >= blind, level, mA: 4 + 16 * Math.min(1.03, Math.max(-0.0125, level / SPAN)), ns: e.ns, amp: Math.abs(e.a) };
}

// ---------------------------------------------------------------- the chamber: two connections, a vent, a drain
const A = Math.PI / 4 * D.chamber.id ** 2 / 1e6 - D.baffle.w * D.baffle.t * 0.7 / 1e6 - Math.PI * (D.probe.od / 2) ** 2 * 0.45 / 1e6;   // m² free to the liquid (perforated plate, hollow probe)
const hole = (d) => Math.PI / 4 * (d / 1000) ** 2 * 0.61;                                                           // m², sharp-edged orifice Cd = 0.61
export const AREA = { chamber: A, vessel: 0.32, root: hole(D.valve.bore), vent: hole(6.4), drain: hole(9.5) };      // vessel: a small drum, 0.64 m across, so that a leak can be seen
const BOTTOM = D.bottom, open = (v) => Math.min(1, Math.max(0, v)) ** 1.6;                                           // a ball valve passes little in its first degrees
export const start = (h = mm(D.normal)) => ({ hv: h, hc: h, p: P0, gas: P0 * (TOP - h), q: 0, qVent: 0, qGas: 0, qDrain: 0, spray: 0, lost: 0, rise: 0, on: false });

/** Chamber level at which nothing flows through the lower connection, with the gas above it shut in (Boyle, isothermal). */
export function trapped(hv, gas, rho) {
  let lo = BOTTOM, hi = TOP - 0.01; for (let i = 0; i < 50; i++) { const h = (lo + hi) / 2; if (gas / (TOP - h) + rho * G * Math.max(0, h) / 1000 < P0 + rho * G * Math.max(0, hv) / 1000) lo = h; else hi = h; } return lo;
}
/**
 * One step of dt seconds. v: openings 0…1 { lower, upper, vent, drain }; fill: level the plant wants in the vessel (null: leave it), rate in mm/s.
 * Flow through each opening is Q = Cd·a·√(2Δp/ρ); a step never runs past the point where the pressures balance.
 */
export function step(s, v, dt, rho, { fill = null, rate = 60 } = {}) {
  const lo = open(v.lower) * AREA.root, up = open(v.upper) * AREA.root, ve = open(v.vent) * AREA.vent, dr = open(v.drain) * AREA.drain, h0 = s.hc;
  if (fill !== null) s.hv += Math.max(-rate * dt, Math.min(rate * dt, fill - s.hv));
  // gas space. Two openings in series share the pressure drop as the squares of their areas
  if (up > 0 || ve > 0) { const goal = up > 0 ? P0 - (P0 - ATM) * ve * ve / (ve * ve + up * up) : ATM; s.p += (goal - s.p) * Math.min(1, dt / (up > 0 ? 0.35 + 0.4 * (1 - open(v.upper)) : 0.9 / Math.max(0.05, open(v.vent)))); s.gas = s.p * (TOP - s.hc); } else s.p = s.gas / Math.max(0.5, TOP - s.hc);
  s.qGas = ve > 0 ? ve * Math.sqrt(Math.max(0, s.p - ATM)) : 0; s.spray = 0; s.qVent = 0; s.q = 0; s.qDrain = 0;
  const at0 = (h, p) => p + rho * G * Math.max(0, h) / 1000, vessel = P0 + rho * G * Math.max(0, s.hv) / 1000, volume = (Q) => Q * dt / A * 1000;
  // drain: liquid leaves while the pressure at the bottom is above atmosphere; with the vent shut the gas above it goes into vacuum and holds the rest up
  if (dr > 0 && s.hc > BOTTOM + 0.01) { const dp = s.p + rho * G * (s.hc - BOTTOM + 60) / 1000 - ATM; if (dp > 0) { s.qDrain = dr * Math.sqrt(2 * dp / rho); s.hc = Math.max(BOTTOM, s.hc - volume(s.qDrain)); } }
  // lower connection
  if (lo > 0) {
    if (!(up > 0 || ve > 0)) s.p = s.gas / Math.max(0.5, TOP - s.hc); const dp = vessel - at0(s.hc, s.p), wet = dp > 0 ? s.hv > 0.5 : s.hc > 0.5;
    if (wet && Math.abs(dp) > 1e-6) {
      const Q = Math.sign(dp) * lo * Math.sqrt(2 * Math.abs(dp) / rho), rest = up > 0 || ve > 0 ? s.hv + (P0 - s.p) / (rho * G) * 1000 : trapped(s.hv, s.gas, rho), next = s.hc + volume(Q);
      let to = dp > 0 ? Math.min(next, Math.max(s.hc, rest)) : Math.max(next, Math.min(s.hc, Math.max(0, rest)));
      if (to >= TOP - 1) { to = TOP - 1; if (ve > 0) { s.spray = 1; s.qVent = Math.sqrt(2 * Math.max(0, vessel - rho * G * TOP / 1000 - ATM) / rho) / Math.sqrt(1 / lo ** 2 + 1 / ve ** 2); } } // full of liquid: it leaves by the vent
      s.q = (to - s.hc) * A / 1000 / dt + s.qVent; s.hc = to;
      // with the drain open the liquid keeps coming: level stands where inflow equals outflow
      if (s.qDrain > 0 && s.hv > 0.5) s.q = Math.max(s.q, 0);
    }
  }
  if (!(up > 0 || ve > 0)) s.p = s.gas / Math.max(0.5, TOP - s.hc);
  const out = s.q * dt / AREA.vessel * 1000; s.hv = Math.max(0, s.hv - out); s.lost += (s.qDrain + s.qVent) * dt * 1000; s.rise = (s.hc - h0) / dt;                         // litres; mm/s
  return s;
}

/** High level switch: a latching reed. Closes when the magnet comes up past it, opens again only after the dead band below. */
export const reed = (on, magnet) => (magnet >= D.reed.h ? true : magnet <= D.reed.h - D.reed.band ? false : on);

/** One line for the operator: what these valves do to the reading, and what is wrong. level: 0 in order, 1 isolated or in progress, 2 danger. */
export function verdict(s, v, m) {
  const lo = v.lower > 0.5, up = v.upper > 0.5, ve = v.vent > 0.5, dr = v.drain > 0.5, off = pct(s.hv - s.hc), sg = (x) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}`, empty = s.hc < BOTTOM + 3, bar = (p) => ((p - ATM) / 1e5).toFixed(2);
  if (dr && lo && s.hv > 1) return [2, '槽液正從排放閥流失', `根部閥沒關。已流失 ${s.lost.toFixed(1)} L`];
  if (dr && up && empty) return [2, '槽內氣體從排放閥噴出', '上根部閥還開著'];
  if (ve && lo && !up) return s.spray ? [2, '液體從排氣閥噴出', `已流失 ${s.lost.toFixed(1)} L，指示滿格是假的`] : [2, '液位往上衝', '下閥開、上閥關又排氣：會滿到頂'];
  if (ve && up) return [2, '製程氣體正從排氣閥外洩', `讀值被抬高 ${pct(s.hc - s.hv).toFixed(1)} %`];
  if (lo && up) return Math.abs(off) > 1.5 ? [1, '連通中，液位正在追上', `還差 ${Math.abs(off).toFixed(1)} %`] : m.rho < 0.95 * DESIGN ? [1, '翻板讀低了', `液體比訂貨時輕，浮子多沉 ${(immersion(m.rho) - immersion(DESIGN)).toFixed(0)} mm；雷達量時間，不受影響`] : [0, '正常運轉', '兩支根部閥全開，液位與槽相同'];
  if (lo) return [2, '上根部閥關著：讀值不可信', `氣體被封住。槽內比指示 ${sg(off)} %`];
  if (up) return Math.abs(off) > 0.4 ? [2, '下根部閥關著：讀值凍結', `槽內比指示 ${sg(off)} %，翻板與雷達都看不出來`] : [2, '下根部閥關著：讀值凍結', '槽內再怎麼變，兩個讀值都不會動'];
  if (dr) return empty ? [1, '浮筒室已排空', ve ? '可以關排放閥，準備復歸' : `沒開排氣，內壓 ${bar(s.p)} bar(g)`] : ve ? [1, '排放中', `還有 ${Math.max(0, s.hc - BOTTOM).toFixed(0)} mm`] : s.qDrain > 1e-9 ? [1, '內壓把液體推出去', `內壓 ${bar(s.p)} bar(g)，還沒洩壓就排放`] : [1, '排不乾淨', `上方形成負壓 ${bar(s.p)} bar，液體被吸住：開排氣閥`];
  if (ve) return s.p - ATM > 0.02e5 ? [1, '洩壓中', `內壓還有 ${bar(s.p)} bar(g)，等它歸零再開排放閥`] : [1, '浮筒室已洩壓', '內壓歸零，可以開排放閥'];
  return [1, '浮筒室已隔離', `內壓還有 ${bar(s.p)} bar(g)，先開排氣閥洩壓`];
}

// ---------------------------------------------------------------- flags as separate pieces, and the two scripted runs
export const OPEN = { lower: 1, upper: 1, vent: 0, drain: 0 };       // normal operation
export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const flagsAt = (magnet) => Array.from({ length: D.flag.n }, (_, i) => flagAngle(i, magnet));
/** State with the flags in it: at rest at level h. */
export const fresh = (h, rho = DESIGN) => { const magnet = float(h, rho).magnet; return { ...start(h), magnet, flags: flagsAt(magnet) }; };
/** Moves the magnet to where the liquid has put the float and lets it turn the flags it passes. dt > 0: faster than TOO_FAST and the flag stays as it was. */
export function follow(s, rho, dt = 0) {
  const to = float(s.hc, rho).magnet, from = s.magnet, fast = dt > 0 && Math.abs(to - from) / dt > TOO_FAST, lo = Math.min(from, to) - 8, hi = Math.max(from, to) + 8;
  if (!fast) for (let i = 0; i < D.flag.n; i++) { const y = flagY(i); if (y > lo && y < hi) s.flags[i] = flagAngle(i, to); } s.magnet = to; s.on = reed(s.on, to); return s;
}
/** What the row of flags says: the highest red one is the reading; broken = there are white ones below it. */
export function readFlags(flags) { let top = 0, red = 0; flags.forEach((x, i) => { if (x > 0.5) { top = i + 1; red++; } }); const zero = -D.flag.from / D.flag.pitch; return { level: Math.min(SPAN, Math.max(0, (top - zero) * D.flag.pitch)), broken: top !== red }; }
/** T seconds on the screen; fill: level the plant keeps in the vessel; v: valves; speed: how many times faster than real. */
export const SCRIPTS = {
  Levels: { T: 16, fill: (t) => mm(60 + 36 * smooth(0.3, 4.6, t) - 91 * smooth(5.6, 11.4, t) + 55 * smooth(11.8, 15, t)), v: () => OPEN, speed: () => 3 },
  // block valves shut (lower first), vent, drain; back: drain and vent shut, upper first to equalise, lower last and slowly
  Blowdown: { T: 29, fill: (t) => mm(60 + 15 * smooth(3.5, 8, t) - 15 * smooth(20, 25.5, t)), v: (t) => ({ lower: 1 - smooth(0.8, 1.6, t) + smooth(20.6, 23, t), upper: 1 - smooth(2, 2.8, t) + smooth(18.2, 19.8, t), vent: smooth(3.4, 4.2, t) - smooth(16.9, 17.7, t), drain: smooth(7.6, 8.4, t) - smooth(15.6, 16.4, t) }), speed: (t) => (t > 7.6 && t < 15.6 ? 8 : t > 20.6 ? 2 : 1) },
};
export const FPS = 60; const tables = new Map();
/** The run as a list of states, FPS a second, made with step(). */
export function table(name, medium = 0) {
  const key = name + medium; if (tables.has(key)) return tables.get(key); const c = SCRIPTS[name], rho = MEDIA[medium].rho, s = fresh(mm(D.normal), rho), out = [];
  for (let i = 0; i <= c.T * FPS; i++) { const t = i / FPS, k = c.speed(t), v = c.v(t), n = Math.max(2, Math.ceil(k * 2)), h = 1 / FPS / n; out.push({ ...s, flags: Float32Array.from(s.flags) }); for (let j = 0; j < n; j++) { step(s, v, h * k, rho, { fill: c.fill(t + (j + 1) * h), rate: 400 }); follow(s, rho, h * k); } }
  tables.set(key, out); return out;
}
