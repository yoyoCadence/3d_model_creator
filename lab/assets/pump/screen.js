// The screen of the control panel (page only): pump curve, system curve, operating point, NPSH and the readings, drawn from physics.js.
import * as P from './physics.js';
const C = { bg: '#0d1a22', grid: '#21404e', ink: '#d9e8ec', dim: '#7fa0ab', H: '#58c7ea', S: '#f2a63c', E: '#7fd08a', N: '#e2705c', ok: '#58d07c', warn: '#f2b23c', bad: '#ff5a4a' }, W = 1080, H = 780;
const LEVEL = { run: 'ok', ready: 'ok', off: 'dim', filling: 'dim', vented: 'ok', coast: 'dim', shut: 'warn', fillingLine: 'warn', drain: 'dim' };
export const SIZE = [W, H];
export function draw(g, s, u, extra = {}) {
  const n = s.n > 60 ? s.n : (u.hz ?? 60) / 60 * P.MOTOR.n, live = s.n > 60, gain = 1; g.fillStyle = C.bg; g.fillRect(0, 0, W, H); g.textBaseline = 'middle';
  // chart: 0-40 m3/h, 0-24 m
  const x0 = 78, y0 = 520, w = 560, h = 440, X = (q) => x0 + q / 40 * w, Y = (m) => y0 - m / 24 * h; g.lineWidth = 2; g.strokeStyle = C.grid; g.font = '500 24px Arial'; g.textAlign = 'center';
  for (let q = 0; q <= 40; q += 10) { g.beginPath(); g.moveTo(X(q), y0); g.lineTo(X(q), y0 - h); g.stroke(); g.fillStyle = C.dim; g.fillText(q, X(q), y0 + 24); } g.textAlign = 'right'; for (let m = 0; m <= 24; m += 4) { g.beginPath(); g.moveTo(x0, Y(m)); g.lineTo(x0 + w, Y(m)); g.stroke(); g.fillText(m, x0 - 10, Y(m)); }
  g.textAlign = 'left'; g.font = '600 26px "Noto Sans TC","Microsoft JhengHei",sans-serif'; g.fillStyle = C.H; g.fillText('揚程 H (m)', x0 + 6, 54); g.fillStyle = C.S; g.fillText('系統', x0 + 170, 54); g.fillStyle = C.E; g.fillText('效率 ×0.3 (%)', x0 + 250, 54); g.fillStyle = C.N; g.fillText('NPSHr', x0 + 440, 54); g.fillStyle = C.dim; g.textAlign = 'right'; g.fillText('m³/h', x0 + w, y0 + 54); g.textAlign = 'left';
  const line = (fn, col, q1 = 40, dash = [], from = 0) => { g.strokeStyle = col; g.lineWidth = 5; g.setLineDash(dash); g.beginPath(); let pen = false; for (let i = 0; i <= 80; i++) { const q = from + (q1 - from) * i / 80, v = fn(q); if (!(v >= -0.2 && v <= 24.4)) { pen = false; continue; } if (pen) g.lineTo(X(q), Y(v)); else g.moveTo(X(q), Y(v)); pen = true; } g.stroke(); g.setLineDash([]); };
  if (n < P.CURVE.n0 * 0.985) line((q) => P.headAt(q, P.CURVE.n0), '#2d5f73', 40, [10, 10]);
  line((q) => P.headAt(q, n) * gain, C.H); line((q) => P.etaAt(q, n) * 100 * 0.3, C.E); line((q) => P.npshrAt(q, n), C.N); if (u.discharge > 0.004) line((q) => P.systemHead(q, { suction: u.suction, discharge: u.discharge, line: Math.max(s.line, 0) }), C.S);
  if (live) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(X(s.Q), Y(Math.min(24, s.H)), 12, 0, 7); g.fill(); g.strokeStyle = C.H; g.lineWidth = 4; g.stroke(); }
  // readings
  const rows = [['流量 Q', s.Q.toFixed(1), 'm³/h'], ['揚程 H', s.H.toFixed(1), 'm'], ['轉速', Math.round(s.n), 'rpm'], ['電流', s.amps.toFixed(2), `A / ${P.MOTOR.FLA.toFixed(2)}`], ['軸功率', (s.power / 1000).toFixed(2), 'kW'], ['NPSHa−r', s.turning ? (s.npsha - s.npshr).toFixed(1) : '—', 'm'], ['泵內液溫', s.T.toFixed(0), '°C'], ['軸封面', s.seal.toFixed(0), '°C']], bad = [, , , s.amps > P.MOTOR.FLA * 1.02, , s.turning && s.npsha - s.npshr < 0.5, s.T > 60, s.seal > P.SEAL.warn];
  rows.forEach(([a, b, c], i) => { const y = 52 + i * 60; g.textAlign = 'left'; g.fillStyle = C.dim; g.font = '500 28px "Noto Sans TC","Microsoft JhengHei",sans-serif'; g.fillText(a, 680, y); g.textAlign = 'right'; g.fillStyle = bad[i] ? C.bad : C.ink; g.font = '700 38px Arial'; g.fillText(b, 936, y); g.textAlign = 'left'; g.fillStyle = C.dim; g.font = '500 24px Arial'; g.fillText(c, 948, y); });
  // status
  const col = C[LEVEL[s.code] ?? 'bad']; g.fillStyle = '#132833'; g.fillRect(24, 600, W - 48, 100); g.fillStyle = col; g.fillRect(24, 600, 16, 100); g.font = '700 42px "Noto Sans TC","Microsoft JhengHei",sans-serif'; g.textAlign = 'left'; g.fillText(P.STATES[s.code], 64, 651);
  g.fillStyle = C.dim; g.font = '500 25px "Noto Sans TC","Microsoft JhengHei",sans-serif'; g.fillText(`P-101A　轉軸畫面慢 ${P.SLOW} 倍　溫度變化快 ${P.HEAT} 倍　曲線為估計值`, 30, 740); g.textAlign = 'right'; g.fillText(`${(s.f ?? 0).toFixed(0)} / ${(u.hz ?? 60).toFixed(0)} Hz`, W - 30, 740); void extra;
}
