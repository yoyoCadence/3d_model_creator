// What the two screens show. Every number comes from the meter in physics.js; nothing here is typed in.
import { FCF, NOMINAL, massFlow, FLUIDS } from './physics.js';
export const INLET = '#f3a13c', OUTLET = '#4db6ee';
const SANS = '"Noto Sans TC","Noto Sans CJK TC","PingFang TC","Microsoft JhengHei",Arial,sans-serif', MONO = '"Roboto Mono","DejaVu Sans Mono","Courier New",monospace';
export const ALARM = {
  zeroing: ['校零中', '#f2b632'], ok: ['校零完成', '#39c46a'], factory: ['已回復原廠零點', '#39c46a'], high: ['零點偏大：流體停了嗎？', '#e6452e'], noisy: ['零點不穩：先排氣、停流', '#e6452e'],
  gas: ['含氣：驅動增益偏高', '#f2b632'], saturated: ['驅動飽和：讀值不可信', '#e6452e'], empty: ['空管：密度過低', '#e6452e'],
};
const SEG = ['1110111', '0010010', '1011101', '1011011', '0111010', '1101011', '1101111', '1010010', '1111111', '1111011']; // top, upper left, upper right, middle, lower left, lower right, bottom
/** Seven-segment number, right edge at x. */
function digits(g, text, x, y, h, on, off) {
  const w = h * 0.5, t = h * 0.15, gap = h * 0.24, a = 0.07; g.save(); g.translate(x, y); g.transform(1, 0, -a, 1, a * h, 0);
  const bar = (p, q, horizontal) => { g.beginPath(); if (horizontal) { g.moveTo(p + t * 0.1, q); g.lineTo(p + t * 0.6, q - t / 2); g.lineTo(p + w - t * 0.6, q - t / 2); g.lineTo(p + w - t * 0.1, q); g.lineTo(p + w - t * 0.6, q + t / 2); g.lineTo(p + t * 0.6, q + t / 2); } else { const l = h / 2; g.moveTo(p, q + t * 0.1); g.lineTo(p + t / 2, q + t * 0.6); g.lineTo(p + t / 2, q + l - t * 0.6); g.lineTo(p, q + l - t * 0.1); g.lineTo(p - t / 2, q + l - t * 0.6); g.lineTo(p - t / 2, q + t * 0.6); } g.closePath(); g.fill(); };
  let cx = -w; for (const c of [...text].reverse()) { if (c === ',') { g.fillStyle = on; g.fillRect(cx + w + gap * 0.28, h - t * 0.7, t * 0.9, t * 1.6); continue; } const s = c === '-' ? '0001000' : c === ' ' ? '0000000' : SEG[+c]; [[0, 0, 1], [0, 0, 0], [w, 0, 0], [0, h / 2, 1], [0, h / 2, 0], [w, h / 2, 0], [0, h, 1]].forEach(([p, q, k], i) => { g.fillStyle = s[i] === '1' ? on : off; bar(cx + p, q, k); }); cx -= w + gap; }
  g.restore();
}
const group = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');

/** Face of the transmitter: a round plate with the LCD in it. */
export function drawHead(g, W, S) {
  const r = S.read(), k = W / 720, al = r.alarm && ALARM[r.alarm], ink = '#060c08', faint = 'rgba(23,33,26,.06)'; g.save(); g.scale(k, k);
  g.fillStyle = '#262c30'; g.fillRect(0, 0, 720, 720); g.fillStyle = '#e9eded'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.font = `700 42px ${SANS}`; g.fillText('FT-105', 214, 134); g.fillStyle = al ? al[1] : '#39c46a'; g.beginPath(); g.arc(478, 119, 17, 0, 7); g.fill();
  g.fillStyle = al && r.alarm !== 'ok' && r.alarm !== 'factory' ? '#c9c7a0' : '#b9c8ad'; g.beginPath(); g.roundRect(84, 168, 552, 366, 16); g.fill(); g.strokeStyle = '#11161a'; g.lineWidth = 6; g.stroke();
  g.fillStyle = ink; g.font = `700 34px ${SANS}`; g.fillText('質量流量', 108, 216); g.textAlign = 'right'; g.fillText('kg/h', 612, 216);
  const n = Math.round(r.flow), text = (n < 0 ? '-' : '') + group(Math.abs(n)); digits(g, text.replace(/[^,]/g, '').length ? text.padStart(7, ' ') : text.padStart(6, ' '), 606, 240, 104, ink, faint);
  const share = Math.min(1, Math.max(0, r.flow / NOMINAL)); g.lineWidth = 2.5; g.strokeStyle = ink; g.strokeRect(108, 364, 504, 13); g.fillRect(108, 364, 504 * share, 13);
  g.font = `700 34px ${SANS}`; const row = (y, a, b, c, x0, x1) => { g.textAlign = 'left'; g.fillText(a, x0, y); g.textAlign = 'right'; g.font = `700 38px ${MONO}`; g.fillText(b, x1 - 6 - (c ? g.measureText(' ').width * 0.2 : 0), y); g.textAlign = 'left'; g.font = `600 28px ${SANS}`; g.fillText(c, x1, y); g.font = `700 34px ${SANS}`; };
  g.fillStyle = ink; row(422, '密度', r.rho.toFixed(1), 'kg/m³', 108, 386); row(468, '溫度', r.T.toFixed(1), '°C', 108, 386); g.textAlign = 'right'; g.font = `600 28px ${SANS}`; g.fillText('驅動增益', 612, 420); g.font = `700 38px ${MONO}`; g.fillText(`${r.gain.toFixed(0)}%`, 612, 466);
  if (al) { g.fillStyle = ink; g.fillRect(92, 482, 536, 46); if (r.progress) { g.fillStyle = '#5d6b58'; g.fillRect(92, 482, 536 * r.progress, 46); } g.fillStyle = '#dfe9d5'; g.textAlign = 'center'; g.font = `700 32px ${SANS}`; g.fillText(al[0] + (r.alarm === 'zeroing' ? ` ${Math.round(r.progress * 100)} %` : ''), 360, 517); }
  else { g.fillStyle = ink; g.textAlign = 'left'; g.font = `600 28px ${SANS}`; g.fillText(`零點 ${S.zero.toFixed(3)} µs`, 108, 514); }
  for (const [x, t] of [[264, '校零'], [456, '選單']]) { g.strokeStyle = '#7e8a90'; g.lineWidth = 4; g.beginPath(); g.roundRect(x - 70, 562, 140, 60, 30); g.stroke(); g.fillStyle = '#dbe1e2'; g.textAlign = 'center'; g.font = `600 32px ${SANS}`; g.fillText(t, x, 604); }
  g.restore();
}

/** Teaching panel: what the two pickoffs give, first over two swings, then the zero crossing under the magnifying glass. */
export function drawScope(g, W, H, S) {
  const k = W / 1100; g.save(); g.scale(k, k); const h = H / k; g.fillStyle = '#0c1a22'; g.fillRect(0, 0, 1100, h); g.lineJoin = 'round'; g.textBaseline = 'alphabetic';
  const f = S.f, T = S.tau, bad = S.gas > 0.002, jit = (i) => (bad ? S.gas * 100 * 0.035 * Math.sin(i * 2.7 + S.theta * 3) * Math.sin(i * 1.13 + S.theta) : 0), say = (t, x, y, c = '#dbe7ec', s = 28, a = 'left', w = 600, F = SANS) => { g.fillStyle = c; g.textAlign = a; g.font = `${w} ${s}px ${F}`; g.fillText(t, x, y); };
  const frame = (x, y, w, q) => { g.fillStyle = '#0f232d'; g.fillRect(x, y, w, q); g.strokeStyle = '#1f3f4c'; g.lineWidth = 1.5; g.beginPath(); for (let i = 1; i < 10; i++) { g.moveTo(x + w * i / 10, y); g.lineTo(x + w * i / 10, y + q); } for (let i = 1; i < 4; i++) { g.moveTo(x, y + q * i / 4); g.lineTo(x + w, y + q * i / 4); } g.stroke(); g.strokeStyle = '#3a6171'; g.lineWidth = 2; g.strokeRect(x, y, w, q); };
  const plot = (x, y, w, q, fn, color, thick = 5) => { g.save(); g.beginPath(); g.rect(x, y, w, q); g.clip(); g.strokeStyle = color; g.lineWidth = thick; g.beginPath(); for (let i = 0; i <= 160; i++) { const u = i / 160, v = fn(u, i); g[i ? 'lineTo' : 'moveTo'](x + w * u, y + q / 2 - v * q / 2); } g.stroke(); g.restore(); };
  // 1. two whole swings, 0 … 24 ms. The two curves lie on top of each other: 72 µs is less than 1 % of a swing, so the inlet is drawn as the broad line below
  say('拾振器波形', 30, 46, '#ffffff', 32, 'left', 700); say('入口', 232, 46, INLET, 28, 'left', 700); say('出口', 306, 46, OUTLET, 28, 'left', 700); say('24 ms', 690, 46, '#8fb0bd', 26, 'right'); frame(30, 62, 660, 236);
  const ms = 24000, A = S.amp * 0.82; plot(30, 62, 660, 236, (u, i) => A * Math.sin(2 * Math.PI * (u * ms - S.dt / 2) / T) + jit(i), INLET, 12); plot(30, 62, 660, 236, (u, i) => A * Math.sin(2 * Math.PI * (u * ms + S.dt / 2) / T) + jit(i + 40), OUTLET);
  say(`振幅 ±${(S.mV / 2).toFixed(0)} mV`, 400, 46, '#8fb0bd', 26);
  // 2. the zero crossing, 300 µs wide
  const w2 = 300, y2 = 362, q2 = h - y2 - 34; say('過零點放大', 30, 346, '#ffffff', 32, 'left', 700); say(`${w2} µs`, 690, 346, '#8fb0bd', 26, 'right'); frame(30, y2, 660, q2);
  const slope = (us) => us / w2 * 2.6 * S.amp, X0 = (us) => 30 + 660 * (0.5 + us / w2), z = (c, s) => (u, i) => slope((u - 0.5) * w2 + s * S.dt / 2) + jit(i + c) * 0.5; plot(30, y2, 660, q2, z(0, -1), INLET); plot(30, y2, 660, q2, z(40, 1), OUTLET);
  const a = X0(-S.dt / 2), b = X0(S.dt / 2), ym = y2 + q2 / 2; if (Math.abs(b - a) > 8) { g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.setLineDash([7, 6]); g.beginPath(); g.moveTo(a, ym); g.lineTo(a, y2 + q2 - 44); g.moveTo(b, ym); g.lineTo(b, y2 + q2 - 44); g.stroke(); g.setLineDash([]); g.beginPath(); g.moveTo(a, y2 + q2 - 54); g.lineTo(b, y2 + q2 - 54); g.stroke(); } say('Δt', Math.max(a, b) + 12, y2 + q2 - 44, '#ffffff', 30, 'left', 700);
  // 3. the sum, step by step
  const x = 722, r = 1072, line = (y, t, v, u, c = '#dbe7ec') => { say(t, x, y, '#9cb9c5', 27); say(v, r - 78, y, c, 34, 'right', 700, MONO); say(u, r - 68, y, '#9cb9c5', 23); };
  line(96, '頻率', f.toFixed(2), 'Hz'); line(144, '週期', T.toFixed(0), 'µs'); g.strokeStyle = '#2b4b58'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 166); g.lineTo(r, 166); g.stroke();
  line(212, 'Δt', S.dt.toFixed(3), 'µs', '#ffffff'); line(260, '− 零點', S.zero.toFixed(3), 'µs'); line(308, '× FCF', (FCF * 1000).toFixed(1), 'g/s'); g.beginPath(); g.moveTo(x, 330); g.lineTo(r, 330); g.stroke();
  say('＝ 算出的質量流量', x, 368, '#9cb9c5', 27); const m = Math.round(massFlow(S.dt - S.zero, S.T)); say(`${m < 0 ? '−' : ''}${group(Math.abs(m))}`, r - 78, 416, '#ffffff', 46, 'right', 700, MONO); say('kg/h', r - 70, 416, '#9cb9c5', 25);
  const err = m - S.flow, off = Math.abs(err) > 26; say('管內真正流量', x, 458, '#9cb9c5', 27); say(group(Math.round(S.flow)), r - 78, 498, off ? '#ff8a6b' : '#7fe0a0', 36, 'right', 700, MONO); say('kg/h', r - 70, 498, '#9cb9c5', 23);
  say(`流體：${FLUIDS[S.fluid].zh}${S.gas > 1e-4 ? `，氣泡 ${(S.gas * 100).toFixed(1)} %` : ''}`, x, 546, '#dbe7ec', 27);
  g.strokeStyle = '#2b4b58'; g.strokeRect(x, h - 50, r - x, 20); g.fillStyle = S.gain > 99 ? '#e6452e' : S.gain > 20 ? '#f2b632' : '#39c46a'; g.fillRect(x + 2, h - 48, (r - x - 4) * S.gain / 100, 16); say(`驅動增益 ${S.gain.toFixed(0)} %`, x, h - 62, '#9cb9c5', 26);
  g.restore();
}
