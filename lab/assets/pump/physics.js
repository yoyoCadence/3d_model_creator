// Behaviour of the pump set, without three.js. The model, the gauges, the screen, both scripted procedures and check.mjs read from here.
// SI inside (m, s, Pa, W, rad/s); flow is given in m3/h at the edges because that is what a data sheet says.
const G = 9.81, GPM = 0.227125, FT = 0.3048, HP = 745.7, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Water at 25 C, open suction drum and open receiving tank. Levels are measured from the shaft centre line. */
export const SITE = {
  rho: 997, cp: 4186, T0: 25, patm: 101325,
  suctionLevel: 1.5, tankLevel: 6.5,         // static lift 5 m
  lineVolume: 0.1,                           // m3 of discharge line that is empty before the very first start
  lossSuction: 0.25 / 22.7 ** 2,             // m per (m3/h)2: strainer-free, short and wide suction line
  lossLine: 6.4 / 22.7 ** 2,                 // discharge pipe work without the valve; only the filled part of the line rubs
  zs: 0.17, zd: 0.402,             // heights of the two gauges above the centre line (m); model.js puts them there
  crack: 0.3,                                // m of head that lifts the check valve disc
};
/**
 * 3x1.5-8, B73.1 size AB, at 1750 rpm with the full 8.00 in impeller:  H = 71 - 0.00090 Q^2 (ft, US gpm),  P = 1.00 + 0.01615 Q (hp).
 * Rebuilt from the usual shape of this size (specific speed about 800, flat curve, straight power line), with the power line set so that it passes through the one published duty
 * that could be found for a 1.5x3-8 pump: 50 gpm, 131.2 ft, 40.5 %, 4.1 hp at 2950 rpm. NOT a copy of a maker's curve; an estimate, and called one everywhere.
 */
export const CURVE = { n0: 1750, d0: 203.2, H0: 71 * FT, kH: 0.0009 * FT / GPM ** 2, P0: 1.0 * HP, kP: 0.01615 * HP / GPM, N0: 2.5 * FT, kN: 2.2e-4 * FT / GPM ** 2, qMax: 200 * GPM };
export const PUMP = { d: 196.85, vanes: 6, wetVolume: 0.00135, clearance: 0.38 }; // impeller trimmed to 7.75 in: 3 hp covers the duty with a margin, but not the far end of the curve; volume of liquid in the casing measured on the model (check.mjs)
/** 3 hp, 4 pole, 460 V, 60 Hz, premium efficiency, NEMA 182T. Current from P / (1.732 V pf eta). */
export const MOTOR = { P: 3 * HP, n: 1750, sync: 1800, V: 460, pf: 0.79, eta: 0.895, noLoad: 0.5, J: 0.031, ramp: 5, fmax: 60 };
MOTOR.FLA = MOTOR.P / (Math.sqrt(3) * MOTOR.V * MOTOR.pf * MOTOR.eta); MOTOR.T = MOTOR.P / (MOTOR.n * Math.PI / 30);
export const SEAL = { wet: 110, dry: 300, coolWet: 15, coolDry: 1.5, C: 200, warn: 80, burn: 160 }; // W of face friction, W/K, J/K (estimates for a 1-3/8 in single seal at 1750 rpm)
export const HEAT = 10;    // temperatures run ten times faster than real time, and the screen says so
export const SLOW = 36;    // the shaft is shown turning 36 times slower than it does

// ---- pump: affinity laws for speed (Q~n, H~n2, P~n3, NPSHr~n2) and, for the trim, the usual Q~D, H~D2, P~D3
const trim = (d) => d / CURVE.d0;
export function headAt(Q, n = CURVE.n0, d = PUMP.d) { const s = n / CURVE.n0 * trim(d); return CURVE.H0 * s * s - CURVE.kH * Q * Q; }
export function powerAt(Q, n = CURVE.n0, d = PUMP.d, rho = SITE.rho) { const a = n / CURVE.n0 * trim(d); return a <= 1e-6 ? 0 : (CURVE.P0 * a ** 3 + CURVE.kP * Q * a * a) * rho / 997; }
export function npshrAt(Q, n = CURVE.n0) { const s = n / CURVE.n0; return CURVE.N0 * s * s + CURVE.kN * Q * Q; }
export const etaAt = (Q, n, d) => { const p = powerAt(Q, n, d); return p > 0 ? SITE.rho * G * headAt(Q, n, d) * Q / 3600 / p : 0; };
/** Head left when the suction is short: 3 % lost at NPSHa = NPSHr (that is what NPSH3 means), collapse soon after. */
export const keep = (npsha, npshr) => 1 - clamp(0.03 * Math.exp(9 * (1 - npsha / Math.max(npshr, 1e-6))));
/** Vapour pressure of water in Pa (Antoine, 1-100 C). */
export const vapour = (T) => 133.322 * 10 ** (8.07131 - 1730.63 / (233.426 + clamp(T, 1, 130)));

// ---- valves: Kv in m3/h at 1 bar. 4 in butterfly (steep near the seat), 2 in globe (parabolic disc)
export const kvSuction = (v) => 480 * clamp(v) ** 2.3, kvDischarge = (v) => 42 * clamp(v) * (1.5 - 0.5 * clamp(v));
const valveLoss = (Q, kv) => (Q <= 0 ? 0 : kv < 1e-4 ? 1e9 : (Q / kv) ** 2 * 1e5 / (1000 * G)); // m of head

/** NPSH available at the pump inlet (m) for flow Q through a suction valve opened by v. */
export const npshaAt = (Q, v, T = SITE.T0) => (SITE.patm - vapour(T)) / (SITE.rho * G) + SITE.suctionLevel - SITE.lossSuction * Q * Q - valveLoss(Q, kvSuction(v));
/** What the plant asks of the pump at flow Q: lift (as far as the line is full), pipe friction, both valves. */
export function systemHead(Q, { suction = 1, discharge = 1, line = 1 } = {}) { return SITE.tankLevel * line - SITE.suctionLevel + (SITE.lossSuction + SITE.lossLine * line) * Q * Q + valveLoss(Q, kvSuction(suction)) + valveLoss(Q, kvDischarge(discharge)); }
/** Operating point by bisection: pump head (with cavitation) = system head. Returns { Q, H, npsha, npshr, keep }. */
export function operate({ n, suction = 1, discharge = 1, line = 1, T = SITE.T0, gain = 1, d = PUMP.d }) {
  const at = (Q) => { const a = npshaAt(Q, suction, Q > 1 ? SITE.T0 : T), r = npshrAt(Q, n), k = keep(a, r); return { Q, H: headAt(Q, n, d) * k * gain, npsha: a, npshr: r, keep: k }; };
  const f = (Q) => { const p = at(Q); return p.H - systemHead(Q, { suction, discharge, line }); }; if (n < 1 || suction < 0.004 || discharge < 0.004 || f(1e-6) <= SITE.crack) return at(0);
  let lo = 0, hi = CURVE.qMax; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } return at((lo + hi) / 2);
}

// ---- gauges: static pressure in the pipe where they are tapped, read at the height of the dial
const area = (mm) => Math.PI * (mm / 1000) ** 2 / 4, As = area(102.26), Ad = area(52.5), vel = (Q, A) => (Q / 3600 / A) ** 2 / (2 * G), BAR = SITE.rho * G / 1e5;
/** Total head at the suction flange (m above atmosphere at the centre line). */
const suctionTotal = (Q, v) => SITE.suctionLevel - SITE.lossSuction * Q * Q - valveLoss(Q, kvSuction(v));
export function gauges({ Q, H, suction }) { const s = Math.max(suctionTotal(Q, suction), -9.95); return { ps: (s - vel(Q, As) - SITE.zs) * BAR, pd: (s + H - vel(Q, Ad) - SITE.zd) * BAR }; }
/** The sum every operator does: head from the two gauges, their height difference and the velocity heads. */
export const headFromGauges = ({ ps, pd, Q }) => (pd - ps) / BAR + (SITE.zd - SITE.zs) + vel(Q, Ad) - vel(Q, As);
export const velocityHeads = (Q) => ({ suction: vel(Q, As), discharge: vel(Q, Ad) });
export const current = (torque) => MOTOR.FLA * Math.sqrt(MOTOR.noLoad ** 2 + (1 - MOTOR.noLoad ** 2) * (torque / MOTOR.T) ** 2);
/** Temperature rise with the discharge shut, K/s: all the shut-off power stays in the liquid of the casing (the 42.4 x BHP / (W x Cp) rule; it leaves out the metal, which slows the start, so it is on the safe side). */
export const shutoffRise = (n) => powerAt(0, n) / (SITE.rho * PUMP.wetVolume * SITE.cp);

// ---- the running set
/** What the operator is told: [state, tone]. The reason with its numbers comes from report(). */
export const STATES = { off: ['停機待命'], filling: ['灌泵中'], vented: ['排氣口已出水', 'ok'], ready: ['已灌滿，可以啟動', 'ok'], coast: ['停機中，自由滑行'], run: ['運轉正常', 'ok'], shut: ['已建壓，出口閥關著', 'warn'], fillingLine: ['出口管線充水中', 'warn'], dry: ['沒有灌泵：軸封乾磨', 'bad'], cav: ['汽蝕', 'bad'], over: ['過載', 'bad'], hot: ['液溫過高', 'bad'], burnt: ['軸封燒毀洩漏', 'bad'], slam: ['逆止閥猛然關閉', 'bad'], reverse: ['反轉', 'bad'], loose: ['葉輪鬆脫，已跳脫', 'bad'], drain: ['排放中'], noSuction: ['吸入閥沒開', 'bad'] };
/** One voice for the panel in the scene and for the text over the stage: state, readings that matter in it, reason. s: a PumpSet or a stored moment of one; u: the valves. */
export function report(s, u) {
  const ramp = s.code === 'shut' && s.f < (u.hz ?? MOTOR.fmax) - 2, [state, tone = ''] = ramp ? ['升速中'] : STATES[s.code], r = (name, v, d, unit, bad = false) => ({ name, value: (Math.abs(v) < 0.5 / 10 ** d ? 0 : v).toFixed(d), unit, bad }), amps = r('電流', s.amps, 2, 'A', s.amps > MOTOR.FLA * 1.02), full = Math.round(s.fill * 100);
  const why = {
    off: () => (u.suction > 0.01 ? (u.vent > 0.02 ? '排氣灌泵' : '泵殼還有空氣：開 ② 排氣閥灌泵') : '從 ① 開吸入閥開始'), filling: () => (u.vent > 0.02 ? '水從下往上，把空氣趕出排氣管' : '空氣出不去，水上不來：開 ② 排氣閥'), vented: () => '空氣已排完，可以關 ② 排氣閥', ready: () => (u.discharge > 0.3 ? '出口閥開著啟動，電流會衝高：先關 ④' : '出口閥關著啟動，電流最小：按 ③'),
    coast: () => '馬達已斷電，靠慣性慢下來', run: () => (s.f < MOTOR.fmax - 0.5 ? '整條曲線往下移，流量跟著變小' : '運轉點在泵曲線與系統曲線的交點'), shut: () => (ramp ? `變頻器 ${MOTOR.ramp} 秒拉到全速，先不要開出口閥` : '水在裡面打轉發熱：慢慢開 ④ 出口閥'), fillingLine: () => '管線還沒滿，背壓低，流量偏大',
    dry: () => '葉輪只打到空氣，不上水：按 ⑤ 停止', cav: () => `可用 NPSH ${s.npsha.toFixed(1)} m，泵要 ${s.npshr.toFixed(1)} m：開大 ① 吸入閥`, over: () => `電流超過銘牌 ${MOTOR.FLA.toFixed(2)} A：關小 ④ 出口閥`, hot: () => '流量太小，功率都變成熱：開 ④ 或按 ⑤', burnt: () => (s.turning ? '先按 ⑤ 停止，停下來再按「復歸」' : '按「復歸」換一組新軸封'), slam: () => '出口閥沒關就停機，水倒衝（水錘）',
    reverse: () => '兩相接反，葉輪螺紋正在鬆開', loose: () => '改正接線，再按「復歸」', drain: () => '排放閥開著，泵殼往下排空', noSuction: () => '吸入口抽空，沒有水進來',
  }[s.code]();
  const still = [r('泵殼充水', full, 0, '%'), r('吸入', s.showPs, 2, 'bar'), r('吐出', s.showPd, 2, 'bar')], turn = [r('流量', s.Q, 1, 'm³/h'), r('揚程', s.H, 1, 'm'), amps];
  const extra = s.code === 'dry' || s.code === 'burnt' ? r('軸封面', s.seal, 0, '°C', s.seal > SEAL.warn) : s.code === 'shut' || s.code === 'hot' ? r('液溫', s.T, 0, '°C', s.T > 60) : s.code === 'noSuction' ? r('吸入', s.showPs, 2, 'bar', true) : r('汽蝕餘裕', s.npsha - s.npshr, 1, 'm', s.npsha - s.npshr < 0.5);
  return { state, tone, why, readings: s.turning ? [...turn, extra] : s.code === 'burnt' ? [...still, extra] : still };
}
export class PumpSet {
  constructor() { this.reset(); }
  reset() { Object.assign(this, { fill: 0, line: 0, run: false, f: 0, n: 0, angle: 0, Q: 0, H: 0, T: SITE.T0, seal: SITE.T0, burnt: false, loose: 0, tripped: false, slam: 0, ps: 0, pd: 0, showPs: 0, showPd: 0, amps: 0, power: 0, npsha: 0, npshr: 0, keep: 1, torque: 0, flutter: 0, ventJet: 0, t: 0, code: 'off', dir: 1 }); return this; }
  /** Straight to a full casing and a full line: for pictures, and for people in a hurry. */
  prime() { this.fill = 1; this.line = 1; }
  get turning() { return this.n > 8; } get dry() { return this.fill < 0.97; } get hz() { return this.f; }
  start(reversed = false) { if (this.tripped || this.loose > 0) return false; this.run = true; this.dir = reversed ? -1 : 1; return true; }
  stop() { if (this.run) { this.run = false; if (this.Q > 8) this.pending = this.Q; } }
  /** Repair after a consequence: new seal, impeller screwed home. */
  repair() { this.burnt = false; this.loose = 0; this.tripped = false; this.seal = this.T = SITE.T0; }
  /** u: { suction, discharge, vent, drain: 0..1, hz: set frequency } */
  step(dt, u) {
    this.t += dt; const wet = this.fill >= 0.97, hz = u.hz ?? MOTOR.fmax, rad = Math.PI / 30;
    // 1. filling: water rises only as fast as air can leave, through the vent or (centre-line discharge) up an open and still empty discharge line
    const out = u.discharge > 0.01 && this.line * SITE.tankLevel < SITE.suctionLevel ? 0.7 * Math.sqrt(u.discharge) : 0, vent = Math.max(u.vent, out), feed = u.suction > 0.005 ? Math.min(1, u.suction * 3) : 0;
    if (u.drain > 0.05) this.fill = Math.max(feed > 0 ? 0.35 : 0, this.fill - dt * u.drain * 0.4); else if (feed && (!this.turning || wet)) this.fill = Math.min(vent > 0.02 ? 1 : Math.max(this.fill, 0.5), this.fill + dt * 0.18 * feed * (vent > 0.02 ? 0.35 + 0.65 * vent : 1));
    this.ventJet = u.vent * (wet && feed ? 1 : 0);
    // 2. speed: the drive ramps the frequency, the rotor lags by its slip; without the drive the water, bearings and seal, the motor fan and a burnt seal slow it down
    if (this.run) { this.f = Math.min(hz, this.f + dt * MOTOR.fmax / MOTOR.ramp); if (this.f > hz) this.f = hz; const goal = Math.max(0, MOTOR.sync * this.f / 60 - (MOTOR.sync - MOTOR.n) * Math.min(1.6, this.torque / MOTOR.T)); this.n += (goal - this.n) * (1 - Math.exp(-dt / 0.12)); if (this.f > hz - 0.01 && this.f - hz > 0) this.f = hz; }
    else { this.f = 0; const w = this.n * rad; this.n = Math.max(0, (w - dt * (this.torque + 0.25 + 0.2 * (this.n / MOTOR.n) ** 2 + (this.burnt ? 0.6 : 0)) / MOTOR.J) / rad); if (this.n < 2) this.n = 0; }
    if (this.run && hz < this.f) this.f = Math.max(hz, this.f - dt * MOTOR.fmax / MOTOR.ramp);
    // 3. hydraulics
    const back = this.dir < 0, gain = !wet ? 0.0012 : back ? 0.5 : 1, p = operate({ n: this.n, suction: u.suction, discharge: u.discharge, line: this.line, T: this.T, gain }); // a reversed impeller still gives roughly half the head
    const was = this.Q; this.Q += (p.Q - this.Q) * (1 - Math.exp(-dt / (p.Q < this.Q ? 0.12 : 0.4))); if (this.Q < 0.02) this.Q = 0; const n1 = this.n; this.H = wet ? Math.max(0, headAt(this.Q, n1) * gain * p.keep) : 0.0012 * headAt(0, n1); Object.assign(this, { npsha: p.npsha, npshr: p.npshr, keep: wet ? p.keep : 1 });
    this.line = clamp(this.line + this.Q / 3600 * dt / SITE.lineVolume);
    if (this.pending && this.Q < 1) { this.slam = Math.min(1, this.pending / 20); this.pending = 0; } else if (this.pending && this.run) this.pending = 0; this.slam = Math.max(0, this.slam - dt / 2.5); void was;
    // 4. power, torque, current
    const pw = wet ? powerAt(this.Q, this.n) * (back ? 1.15 : 1) * (0.6 + 0.4 * this.keep) : powerAt(0, this.n) * 0.04; this.torque = this.n > 1 ? pw / (this.n * rad) : 0; if (back && this.turning && this.run) { this.loose = Math.min(1, this.loose + dt / 3.2); this.torque += this.loose ** 3 * MOTOR.T * 1.6; if (this.loose >= 1) { this.run = false; this.tripped = true; } }
    this.power = this.torque * this.n * rad; this.amps = this.run ? current(this.torque) * (this.f < hz - 0.5 ? 1.12 : 1) : 0;
    // 5. temperatures (HEAT times faster than real)
    const h = dt * HEAT, held = SITE.rho * PUMP.wetVolume * SITE.cp, through = SITE.rho * this.Q / 3600 * SITE.cp, loss = wet ? this.power - SITE.rho * G * this.H * this.Q / 3600 : 0; { const k = (through + 3) / held, goal = SITE.T0 + loss / (through + 3); this.T = Math.min(108, goal + (this.T - goal) * Math.exp(-h * k)); }
    const w = this.n / MOTOR.n, lub = wet && this.T < 100, cool = (lub ? SEAL.coolWet : SEAL.coolDry), qf = (lub ? SEAL.wet : SEAL.dry) * w, base = lub ? this.T : SITE.T0, goal = base + qf / cool; this.seal = goal + (this.seal - goal) * Math.exp(-h * cool / SEAL.C); if (this.seal > SEAL.burn) this.burnt = true;
    // 6. gauges, with the shiver of cavitation; the shaft as it is shown
    const cav = this.turning && wet ? clamp((1 - this.keep - 0.02) / 0.2) : 0; this.cav = cav; const g = wet ? gauges({ Q: this.Q, H: this.H, suction: u.suction }) : { ps: u.suction > 0.005 ? (SITE.suctionLevel * Math.min(1, this.fill * 1.6) - SITE.zs) * BAR * (this.fill > 0.1 ? 1 : 0) : 0, pd: 0 };
    if (u.suction <= 0.005 && wet) { g.ps = this.turning ? -0.9 * w * w : Math.max(0, g.ps); g.pd = Math.max(0, g.ps + this.H * BAR - SITE.zd * BAR); }
    const wob = cav * (0.6 * Math.sin(this.t * 47) + 0.7 * Math.sin(this.t * 31.7 + 1) + 0.5 * Math.sin(this.t * 71)), lag = 1 - Math.exp(-dt / 0.18); this.ps += (g.ps - this.ps) * lag; this.pd += (Math.max(0, g.pd) - this.pd) * lag; this.flutter = wob;
    this.showPs = this.ps + wob * 0.05; this.showPd = Math.max(0, this.pd + wob * 0.14 + this.slam * 1.3 * Math.abs(Math.sin(this.t * 24)) * this.slam);
    this.angle += this.dir * this.n * rad / SLOW * dt; this.code = this.judge(u, wet); return this;
  }
  /** One line for the operator: the most serious thing first. */
  judge(u, wet) {
    if (this.tripped) return 'loose'; if (this.burnt) return 'burnt'; if (this.slam > 0.25) return 'slam';
    if (this.turning) { if (!this.run) return 'coast'; if (this.dir < 0) return 'reverse'; if (!wet) return 'dry'; if (this.T > 60) return 'hot'; if (u.suction <= 0.01) return 'noSuction'; if (this.keep < 0.965) return 'cav'; if (this.amps > MOTOR.FLA * 1.02 && this.f >= (u.hz ?? 60) - 0.5) return 'over'; if (this.Q < 0.5) return 'shut'; if (this.line < 1) return 'fillingLine'; return 'run'; }
    if (u.drain > 0.05) return 'drain'; if (this.fill >= 0.97) return u.vent > 0.02 && u.suction > 0.01 ? 'vented' : 'ready'; return u.suction > 0.01 && this.fill > 0.02 && this.fill < 0.97 && (u.vent > 0.02 || this.fill < 0.49) ? 'filling' : 'off';
  }
}
/** Flows of the six curves the screen draws. */
export const sampleCurve = (fn, q1, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const Q = q1 * i / n; return [Q, fn(Q)]; });
export const UNITS = { GPM, FT, HP, G, BAR };
