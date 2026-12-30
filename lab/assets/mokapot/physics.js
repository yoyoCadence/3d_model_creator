// What happens in a moka pot: heat, trapped air, steam, flow through the grounds, the safety valve. No three.js. ml, g, °C, kPa, watts, seconds.
import { D, TANK, VOL, BED, STEM } from './size.js';
const { exp, max, min, PI, sqrt, sin, cos, tan } = Math;
export const AIR = 101.3, ROOM = 20, R = 8314.5;                       // R in kPa·ml / (mol·K)
export const psat = (t) => 0.133322 * 10 ** (t < 99.6 ? 8.07131 - 1730.63 / (233.426 + t) : 8.14019 - 1810.94 / (244.485 + t));   // Antoine, kPa
export const mu = (t) => 2.414e-5 * 10 ** (247.8 / (t + 133.15));      // water, Pa·s
/** ESTIMATES (not measured): metal, heat paths, permeability, valve setting. */
export const E = {
  metal: 160, loss: 0.42, pass: 26, boil: 70,                          // J/K of the boiler; W/K to the room; W/K metal to water, and once it boils
  burner: [0.24, 1.5], eff: 0.3,                                       // kW at the lowest and highest flame; share that ends up in the pot
  dose: 16, hold: 22, k: 1.5e-13, grind: { coarse: 3, right: 1, fine: 0.16, clogged: 0.0006 },
  valve: { open: 300, close: 235, flow: 0.16 },                         // kPa above the room, ml of steam per s and Pa (as flow factor)
  gas: 0.02, drops: 0.3, c0: 0.12, v1: 30,                            // resistance to steam against water; speed of drops against steam; g/ml of the first drops; ml until it is 1/e
};
export const START = VOL.fill, SLOT = 2 * 2 * D.slot.half * (D.slot.y1 - D.slot.y0);   // mm² of the two windows
/** Water that must rise before the first drop comes out of the column. */
export const HOLD = VOL.stem + VOL.cone + E.hold + VOL.dome + VOL.column;
export const watts = (flame) => (flame > 0.001 ? 1000 * (E.burner[0] + (E.burner[1] - E.burner[0]) * flame) * E.eff : 0);
/** Speed (m/s) a drop needs to clear the rim from the column windows. */
export const RIMSPEED = (() => { const x = 0.0445 - 0.006, y = 0.1278 - 0.112, a = D.slot.up; return sqrt(9.81 * x * x / (2 * cos(a) ** 2 * (x * tan(a) - y))); })();
/** water: ml still in the boiler. out: ml of coffee in the top. air: mol trapped. */
export function start() { return { time: 0, water: START, metal: ROOM, temp: ROOM, air: (AIR - psat(ROOM)) * (VOL.tank - START) / (R * (ROOM + 273.15)), over: 0, out: 0, q: 0, gas: 0, drop: 0, solids: 0, late: 0, valve: 0, lifts: 0, vented: 0, stage: 'cold' }; }
const EDGE = VOL.below;                                                // once the water stands this low, steam gets into the stem
export function step(s, dt, { flame = 0.4, grind = 'right' } = {}) {
  const heat = watts(flame); s.flame = flame;
  const k = E.k * E.grind[grind], area = PI * (BED.r / 1000) ** 2, thick = (BED.y1 - BED.y0) / 1000, room = max(1, VOL.tank - s.water), Tk = s.temp + 273.15, boiling = psat(s.temp) > s.over + AIR - 6;
  const pass = (boiling ? E.boil : E.pass) * min(1, 0.35 + s.water / 45) * (s.metal - s.temp);   if (s.water < 1.2) { s.metal += (heat - E.loss * (s.metal - ROOM)) * dt / E.metal; s.over *= exp(-dt / 4); s.gas *= exp(-dt / 2); s.q = 0; s.drop = s.gas / SLOT * E.drops; s.valve = 0; s.time += dt; s.stage = 'dry'; return s; }   // nothing left to boil: the metal runs away
  const steam0 = psat(s.temp) * room / (R * Tk) * 18;
  s.metal += (heat - pass - E.loss * (s.metal - ROOM)) * dt / E.metal;
  s.over = s.air * R * Tk / room + psat(s.temp) - AIR;
  // liquid goes up while the stem dips into it
  const risen = START - s.water - s.vented, head = 9.81 * (0.112 - TANK.y(s.water) / 1000), push = s.over - head, wet = min(1, max(0, (risen - VOL.stem - VOL.cone) / E.hold)), res = mu(s.temp) * thick * max(0.04, wet) / (k * area);   // Pa·s/m³
  let q = 0, gas = 0; if (s.water > EDGE) { q = push * 1000 / res * 1e6; q = max(-0.4, min(q, 25)); if (risen <= 0 && q < 0) q = 0; } else if (push > 0) { gas = push * 1000 / (res * E.gas) * 1e6; gas = min(gas, 900); q = min(gas * 0.0009, max(0, (s.water - 6) * 0.05)); }
  // the valve
  if (s.valve ? s.over < E.valve.close : s.over > E.valve.open) { s.valve = s.valve ? 0 : 1; if (s.valve) s.lifts++; }
  const vent = s.valve ? E.valve.flow * s.over * (1 + max(0, s.over - E.valve.open) / 12) : 0, away = gas + vent, share = min(1, away * dt / room);
  s.air *= 1 - share; const lost = steam0 * share, before = s.out;
  s.water -= q * dt; s.q = q; s.gas = gas; if (START - s.water - s.vented > HOLD && q > 0) s.out += q * dt;
  if (s.out > before) { s.solids += E.c0 * (exp(-before / E.v1) - exp(-s.out / E.v1)) * E.v1; if (s.temp > 96) s.late += s.out - before; }
  // evaporation keeps the space above the water saturated: solve for the temperature that pays for it
  const roomNew = max(1, VOL.tank - s.water), cw = 4.19 * s.water, need = (t) => psat(t) * roomNew / (R * (t + 273.15)) * 18 - (steam0 - lost); let t = s.temp; for (let i = 0; i < 4; i++) { const g = cw * (t - s.temp) + 2257 * need(t) - pass * dt, h = 1e-3, d = cw + 2257 * (need(t + h) - need(t)) / h; t -= g / d; } const ev = need(t); s.temp = t; s.water -= ev; s.vented += ev; s.water = max(0.5, s.water);
  s.drop = gas / SLOT * E.drops * (gas ? 1 : 0); s.time += dt;
  s.stage = s.valve ? 'valve' : s.water <= EDGE ? (s.gas > 2 ? (s.drop > RIMSPEED ? 'spray' : 'gurgle') : 'over') : s.out > 0 ? 'flow' : risen > VOL.stem ? 'rise' : s.temp > 30 ? 'heat' : 'cold'; return s;
}
/** Height of the wet front in the pot, measured in ml that have left the boiler: [stem 0..1, cone 0..1, bed 0..1, dome 0..1, column 0..1]. */
export const fronts = (s) => { let v = max(0, START - s.water - s.vented); return [VOL.stem, VOL.cone, E.hold, VOL.dome, VOL.column].map((c) => { const u = min(1, v / c); v = max(0, v - c); return u; }); };
export const strength = (s) => (s.out > 0.5 ? s.solids / s.out * 100 : 0), taken = (s) => s.solids / E.dose * 100;
export const shade = (s) => exp(-s.out / E.v1);                        // how dark the stream is, 1 = first drops
void sin; void STEM;
