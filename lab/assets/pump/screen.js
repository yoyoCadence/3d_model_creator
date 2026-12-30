// The screen of the control panel (page only): pump curve, system curve, operating point, NPSH and the readings, drawn from physics.js. Large type: it has to be read in a picture of the whole set.
import * as P from './physics.js';
const C = { bg: '#0b1820', card: '#142a35', grid: '#1f3d4a', ink: '#eef6f8', dim: '#8fb0ba', H: '#58c7ea', S: '#f2a63c', E: '#7fd08a', N: '#e2705c', ok: '#4fd07a', warn: '#f2b23c', bad: '#ff5a4a' }, W = 1080, H = 778, CJK = '"Noto Sans TC","Microsoft JhengHei",sans-serif';
export const SIZE = [W, H];
export function draw(g, s, u) {
  const n = s.n > 60 ? s.n : (u.hz ?? 60) / 60 * P.MOTOR.n, live = s.n > 60, text = (t, x, y, col, font, align = 'left') => { g.fillStyle = col; g.font = font; g.textAlign = align; g.fillText(t, x, y); };
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H); g.textBaseline = 'middle';
  // chart: 0-40 m3/h, 0-24 m
  const x0 = 66, y0 = 520, w = 520, h = 430, X = (q) => x0 + q / 40 * w, Y = (m) => y0 - m / 24 * h; g.lineWidth = 2; g.strokeStyle = C.grid;
  for (let q = 0; q <= 40; q += 10) { g.beginPath(); g.moveTo(X(q), y0); g.lineTo(X(q), y0 - h); g.stroke(); text(q, X(q), y0 + 26, C.dim, '600 28px Arial', 'center'); }
  for (let m = 0; m <= 24; m += 8) { g.beginPath(); g.moveTo(x0, Y(m)); g.lineTo(x0 + w, Y(m)); g.stroke(); text(m, x0 - 10, Y(m), C.dim, '600 28px Arial', 'right'); }
  const f = `700 34px ${CJK}`; text('揚程', x0 + 4, 52, C.H, f); text('系統', x0 + 108, 52, C.S, f); text('效率', x0 + 212, 52, C.E, f); text('NPSHr', x0 + 316, 52, C.N, '700 32px Arial'); text('m³/h', x0 + w, y0 - 22, C.dim, '600 26px Arial', 'right');
  const line = (fn, col, dash = []) => { g.strokeStyle = col; g.lineWidth = 7; g.setLineDash(dash); g.beginPath(); let pen = false; for (let i = 0; i <= 80; i++) { const q = i / 2, v = fn(q); if (!(v >= -0.2 && v <= 24.4)) { pen = false; continue; } if (pen) g.lineTo(X(q), Y(v)); else g.moveTo(X(q), Y(v)); pen = true; } g.stroke(); g.setLineDash([]); };
  if (n < P.CURVE.n0 * 0.985) line((q) => P.headAt(q, P.CURVE.n0), '#2d5f73', [12, 12]); // full speed, for comparison
  line((q) => P.etaAt(q, n) * 100 * 0.3, C.E); line((q) => P.npshrAt(q, n), C.N); line((q) => P.headAt(q, n), C.H); if (u.discharge > 0.004) line((q) => P.systemHead(q, { suction: u.suction, discharge: u.discharge, line: Math.max(s.line, 0) }), C.S);
  if (live) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(X(s.Q), Y(Math.min(24, s.H)), 17, 0, 7); g.fill(); g.strokeStyle = '#0b1820'; g.lineWidth = 5; g.stroke(); }
  // readings
  const margin = s.npsha - s.npshr, hot = s.seal > P.SEAL.warn || s.T <= 45;
  const rows = [['流量', s.Q.toFixed(1), 'm³/h'], ['揚程', s.H.toFixed(1), 'm'], ['電流', s.amps.toFixed(2), 'A', s.amps > P.MOTOR.FLA * 1.02], ['汽蝕餘裕', s.turning ? margin.toFixed(1) : '—', 'm', s.turning && margin < 0.5], hot ? ['軸封面', s.seal.toFixed(0), '°C', s.seal > P.SEAL.warn] : ['泵內液溫', s.T.toFixed(0), '°C', s.T > 60], ['轉速', Math.round(s.n), 'rpm']];
  rows.forEach(([a, b, c, bad], i) => { const y = 26 + i * 88; g.fillStyle = C.card; g.fillRect(616, y, W - 640, 80); text(a, 630, y + 41, C.dim, `600 32px ${CJK}`); text(b, 966, y + 42, bad ? C.bad : C.ink, '700 58px Arial', 'right'); text(c, 976, y + 48, C.dim, '600 25px Arial'); });
  // status
  const say = P.report(s, u), col = C[say.tone] ?? C.H; g.fillStyle = C.card; g.fillRect(24, 584, W - 48, 124); g.fillStyle = col; g.fillRect(24, 584, 20, 124);
  text(say.state, 68, 622, col, `800 54px ${CJK}`); text(say.why, 68, 680, C.ink, `600 34px ${CJK}`);
  text(`P-101A　轉軸放慢 ${P.SLOW} 倍　溫升加快 ${P.HEAT} 倍${u.swap ? '　兩相已對調' : ''}`, 28, 744, u.swap ? C.warn : C.dim, `600 29px ${CJK}`); text(`${(s.f ?? 0).toFixed(0)} / ${(u.hz ?? 60).toFixed(0)} Hz`, W - 28, 744, C.dim, '600 30px Arial', 'right');
}

/** The same words as text over the stage, for people on a phone. The joiners keep a label from breaking in the middle. */
export const tellOf = (say) => ({ kind: 'tell', tone: say.tone, text: [say.state, say.readings.map((r) => `${[...r.name].join('\u2060')}\u00a0${r.value}\u00a0${r.unit}`).join('　'), say.why].filter(Boolean).join('\n') });
