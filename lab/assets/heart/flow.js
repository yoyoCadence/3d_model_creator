// Blood pressures of a whole circulation, no geometry. Units: mmHg, ml, s, cm² for valve areas.
// Four chambers that stiffen when their muscle fires, four valves that are moved by nothing but the pressure difference,
// and two loops of vessels. A valve never sees the clock.
const { PI, cos, abs, min, max, sqrt } = Math;
export const N4 = ['tri', 'pul', 'mit', 'aor'], RHO = 1.06, MMHG = 1333.22;                    // g/cm³, dyn/cm² in one mmHg
/** Chambers: a stiffness added by the muscle, b stiffness at rest, v0 volume without pressure. Published table for 70 beats a minute. */
export const CH = { ra: { a: 0.06, b: 0.07, v0: 7 }, rv: { a: 0.55, b: 0.05, v0: 40 }, la: { a: 0.07, b: 0.09, v0: 3 }, lv: { a: 2.75, b: 0.1, v0: 10 } };
/** Valves: open area, length of the column of blood, how fast pressure opens and closes the leaflets (1 / mmHg s). Same table. */
export const VA = { tri: { A: 6.0, l: 2, o: 40, c: 53.3, from: 'ra', to: 'rv' }, pul: { A: 5.7, l: 1.5, o: 26.7, c: 26.7, from: 'rv', to: 'pa' }, mit: { A: 5.1, l: 2, o: 26.7, c: 53.3, from: 'la', to: 'lv' }, aor: { A: 5.0, l: 1, o: 26.7, c: 26.7, from: 'lv', to: 'sa' } };
/** Vessels: C stretch (ml / mmHg), R resistance to the next one (mmHg s / ml), Rc between valve and the elastic part. */
export const VS = { sa: { C: 1.6, R: 1.09, Rc: 0.05 }, sv: { C: 22, R: 0.075 }, pa: { C: 5.2, R: 0.11, Rc: 0.012 }, pv: { C: 30, R: 0.006 } };
export const T0 = 60 / 72, TIME = { atrC: 0.15, atrR: 0.15, venC: 0.28, venR: 0.14, pr: 0.15, block: 0.34 };       // s at rest: contraction, relaxation, delay from atria to ventricles, ventricles deaf to a new spark
const pulse = (t, c, r) => (t < 0 || t > c + r ? 0 : t < c ? 0.5 * (1 - cos(PI * t / c)) : 0.5 * (1 + cos(PI * (t - c) / r)));
export const fresh = () => ({ v: { ra: 62, rv: 128, la: 55, lv: 122 }, p: { sa: 98, sv: 8.6, pa: 17, pv: 10.6 }, q: { tri: 0, pul: 0, mit: 0, aor: 0 }, z: { tri: 0, pul: 0, mit: 0, aor: 0 }, cum: { tri: 0, pul: 0, mit: 0, aor: 0 }, ta: 9, tv: 9, tb: 9, wait: 0, due: 9, T: T0, force: 1, leak: 0, t: 0, beats: 0, early: 0 });
/** How hard the muscle of atria and ventricles pulls right now, 0..1. */
export function squeeze(s) { const k = sqrt(s.T / T0); return { atr: pulse(s.ta, TIME.atrC * k, TIME.atrR * k), ven: max(pulse(s.tv, TIME.venC * k, TIME.venR * k), pulse(s.tb, TIME.venC * k, TIME.venR * k)) }; }
export function pressures(s, e = squeeze(s)) { const o = { ...s.p }; for (const k in CH) { const c = CH[k], m = k[1] === 'a' ? e.atr : e.ven * s.force; o[k] = (c.b + c.a * m) * (s.v[k] - c.v0); } return o; }
/** The spark: atria first, ventricles pr later. spark(s, true) fires the ventricles alone, out of turn. */
export function spark(s, early = false) { const k = sqrt(s.T / T0); if (early) { if (s.tv < TIME.block * k * 0.86) return false; s.tb = s.tv; s.tv = 0; s.early = 1; s.beats++; return true; } s.ta = 0; s.due = TIME.pr * k; return true; }
/** One small step, dt about 0.0005 s. auto: the pacemaker runs. */
export function step(s, dt, auto = true) {
  const k = sqrt(s.T / T0); s.t += dt; s.ta += dt; s.tv += dt; s.tb += dt; s.wait += dt;
  if (auto && s.wait >= s.T) { s.wait -= s.T; if (s.wait > s.T) s.wait = 0; spark(s); }
  if (s.due < 8) { s.due -= dt; if (s.due <= 0) { s.due = 9; if (s.tv > (s.early ? 0.62 : TIME.block) * k) { s.tb = s.tv; s.tv = 0; s.early = 0; s.beats++; } } }     // after an early beat the road from the atria is still deaf: that spark is lost, and the next beat has more time to fill
  const P = pressures(s), Q = s.q, Z = s.z;
  P.sa += 0; for (const n of N4) {
    const w = VA[n], out = VS[w.to]?.Rc ?? 0, dp = P[w.from] - P[w.to] - out * Q[n], low = n === 'mit' ? s.leak * 0.085 : 0;
    Z[n] += dt * (dp > 0 ? (1 - Z[n]) * w.o * dp : Z[n] * w.c * dp); Z[n] = min(1, max(0, Z[n]));
    const A = max(low, Z[n]) * w.A; if (A < 1e-3) Q[n] = 0; else { const L = RHO * w.l / A / MMHG, B = RHO / (2 * A * A) / MMHG; Q[n] = (Q[n] + dt * dp / L) / (1 + dt * (B * abs(Q[n]) ) / L); }
    s.cum[n] += Q[n] * dt;
  }
  const body = (P.sa - P.sv) / VS.sa.R, back = (P.sv - P.ra) / VS.sv.R, lung = (P.pa - P.pv) / VS.pa.R, home = (P.pv - P.la) / VS.pv.R; s.in = { ra: back, la: home, body, lung };
  s.v.ra += dt * (back - Q.tri); s.v.rv += dt * (Q.tri - Q.pul); s.v.la += dt * (home - Q.mit); s.v.lv += dt * (Q.mit - Q.aor);
  s.p.sa += dt * (Q.aor - body) / VS.sa.C; s.p.sv += dt * (body - back) / VS.sv.C; s.p.pa += dt * (Q.pul - lung) / VS.pa.C; s.p.pv += dt * (lung - home) / VS.pv.C; s.cumIn ??= { ra: 0, la: 0 }; s.cumIn.ra += back * dt; s.cumIn.la += home * dt;
}
export const run = (s, sec, most = 0.0005, f = null) => { const n = max(1, Math.ceil(sec / most - 1e-6)), dt = sec / n; for (let i = 0; i < n; i++) { step(s, dt); f?.(s); } return s; };
export const clone = (s) => JSON.parse(JSON.stringify(s));
export const blood = (s) => s.v.ra + s.v.rv + s.v.la + s.v.lv + Object.keys(s.p).reduce((a, k) => a + s.p[k] * VS[k].C, 0);
/** One full beat, sampled: what the chart on the panel is drawn from. */
export function record(s, n = 200, sec = s.T) { const out = [], c = clone(s); let next = 0; run(c, sec, 0.0005, (q) => { if (out.length < n && q.t - s.t >= next - 1e-9) { out.push({ t: q.t - s.t, p: pressures(q), v: { ...q.v }, q: { ...q.q }, z: { ...q.z } }); next += sec / n; } }); return { rows: out, end: c }; }
void PI;
