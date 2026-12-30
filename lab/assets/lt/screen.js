// The reading board (drawn 1:1, so a height on it is the height of the real thing next to it) and the small display of the transmitter.
import { D } from './dims.js';
import { MEDIA, waveform, echoes, pct } from './physics.js';

export const K = 2.5;                                                // pixels per mm
const [Z0, Z1] = D.board.z, [Y0, Y1] = D.board.y, FONT = '"Noto Sans CJK TC", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif', BASE = 180, AMP = 44, COL = 138;            // trace, its swing, right edge of the text (mm from the left)
export const SIZE = [Math.round((Z1 - Z0) * K), Math.round((Y1 - Y0) * K)];
const TONE = ['#6fd39a', '#f0b84a', '#ff7466'], INK = '#eef3f5', DIM = '#8fa3b0';
const signed = (x) => `${x < -0.05 ? '−' : x > 0.05 ? '+' : ''}${Math.abs(x).toFixed(1)}`;

/** s: { hv, hc, flag, radar, medium, verdict, speed, on, lost, window } */
export function board(g, s) {
  const y = (h) => Y1 - h, m = MEDIA[s.medium]; g.setTransform(K, 0, 0, K, 0, 0); g.fillStyle = '#121b23'; g.fillRect(0, 0, Z1 - Z0, Y1 - Y0); g.textBaseline = 'alphabetic';
  const text = (t, x, h, size, color = INK, align = 'left', weight = 700) => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y(h)); };
  const wrap = (t, x, h, size, color, width, lead = size * 1.32) => { g.font = `700 ${size}px ${FONT}`; let line = '', n = 0; const put = () => { text(line, x, h - n * lead, size, color); n++; line = ''; }; for (const c of t.match(/[\x21-\x7e]+|[\s\S]/g) ?? []) { if (g.measureText(line + c).width > width && !'，。：'.includes(c)) put(); if (c !== ' ' || line) line += c; } if (line) put(); return h - n * lead; };
  // heights of the two connections, then the liquid on both sides of the valves
  g.strokeStyle = '#2b3a46'; g.lineWidth = 1; for (let d = 0; d <= 1000; d += 100) { g.beginPath(); g.moveTo(BASE - 48, y(D.top - d)); g.lineTo(BASE + 48, y(D.top - d)); g.stroke(); }
  g.fillStyle = '#1d3444'; g.fillRect(COL + 2, y(Math.max(s.hc, D.bottom)), Z1 - Z0 - COL - 4, s.hc - D.bottom);
  g.strokeStyle = m.color; g.lineWidth = 3; g.beginPath(); g.moveTo(COL + 2, y(s.hc)); g.lineTo(Z1 - Z0 - 2, y(s.hc)); g.stroke(); g.fillStyle = m.color; g.beginPath(); g.moveTo(2, y(s.hv) - 9); g.lineTo(15, y(s.hv)); g.lineTo(2, y(s.hv) + 9); g.fill();
  // echo curve: distance downwards, amplitude to the right
  const list = echoes(s.hc, m); g.strokeStyle = '#51636f'; g.lineWidth = 1; g.beginPath(); g.moveTo(BASE, y(D.top)); g.lineTo(BASE, y(Y0 + 8)); g.stroke(); g.strokeStyle = '#7df0ab'; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath(); for (let d = -34; d < D.top - Y0 - 8; d += 3) g.lineTo(BASE + AMP * waveform(d, list), y(D.top - d)); g.stroke();
  const name = { ref: '基準', level: '液面', end: '棒端' }; for (const e of list) { if (e.d > D.top - Y0 - 20) continue; text(name[e.id], e.a < 0 ? BASE + 46 : BASE - 8, D.top - e.d - (e.id === 'level' ? 20 : 6), 15, DIM, 'right', 600); }
  if (m.eps > 10) { text('棒端', BASE - 8, Y0 + 32, 15, DIM, 'right', 600); text('在圖外', BASE - 8, Y0 + 13, 15, DIM, 'right', 600); }
  // between the valves: the three numbers and what is going on (this part is not hidden by the flange from the front left)
  const r = s.radar, L = 12, row = (label, value, h, color) => { text(label, L, h + 4, 17, DIM); text(value, COL - 14, h, value.length > 4 ? 27 : 31.5, color, 'right'); if (/\d/.test(value)) text('%', COL - 12, h, 15, DIM); }, diff = r.ok ? pct(s.flag - Math.max(0, r.level)) : 0;
  row('翻板', pct(s.flag).toFixed(0), 398, INK); row('雷達', r.ok ? pct(Math.max(-6, r.level)).toFixed(1) : '低', 352, r.ok ? INK : TONE[1]); row('差', r.ok ? signed(diff) : '–', 306, Math.abs(diff) > 1.6 ? TONE[1] : INK);
  const [tone, head, more] = s.verdict; g.fillStyle = TONE[tone]; g.fillRect(L, y(288), COL - L, 4); let h = wrap(head, L, 256, 24, TONE[tone], COL - L); wrap(more, L, h - 2, 18, INK, COL - L);
  // above: service and outputs; below: what the drain and vent have let out
  g.fillStyle = m.color; g.fillRect(L, y(751), 13, 20); text(`${m.zh}　SG ${(m.rho / 1000).toFixed(2)}`, L + 19, 734, 19); h = 704;
  for (const [a, b2, k] of [['介電常數', `${m.eps}`, INK], ['回波', r.ns ? `${r.ns.toFixed(2)} ns` : '無', INK], ['輸出', `${r.mA.toFixed(2)} mA`, INK], ['高液位', s.on ? '警報' : '正常', s.on ? TONE[2] : TONE[0]], ['槽內', `${pct(s.hv).toFixed(1)} %`, INK]]) { text(a, L, h, 16, DIM); text(b2, COL, h, 18, k, 'right'); h -= 26; }
  text(s.window ? '管壁切開給你看' : '管壁蓋上', L, -128, 17, s.window ? TONE[1] : TONE[0]); text(s.window ? '實品是整支鋼管' : '實品就是這樣', L, -150, 17, DIM);
  h = -192; if (s.lost > 0.05) { text('已流出', L, h, 18, DIM); text(`${s.lost.toFixed(1)} L`, COL, h, 22, TONE[1], 'right'); h -= 30; } if (s.speed > 1) text(`時間加快 ${s.speed} 倍`, L, h, 17, DIM);
}
/** Dial of the transmitter: level, current, bar. */
export function dial(g, s) {
  const r = s.radar; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#23282b'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#b9c7ad'; g.beginPath(); g.roundRect(86, 146, 340, 220, 14); g.fill(); g.fillStyle = '#1b231b'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = '700 104px "Courier New", monospace'; g.fillText(r.ok ? pct(Math.max(-6, r.level)).toFixed(1) : 'LOW', 256, 240, 320); g.font = '600 36px Arial, sans-serif'; g.fillText(`% ${r.mA.toFixed(2)} mA`, 256, 292); g.fillRect(116, 316, 280 * Math.min(1, Math.max(0, r.level / D.span)), 16); g.strokeStyle = '#1b231b'; g.lineWidth = 3; g.strokeRect(116, 316, 280, 16); g.fillStyle = '#dfe5e4'; g.font = '600 34px Arial, sans-serif'; g.fillText('LT-101', 256, 118); g.fillText('GWR', 256, 418);
}
/** Back of the board: the isolation procedure in the order the physics asks for, with the reason for each step. */
export function card(g) {
  const W = Z1 - Z0, HH = Y1 - Y0, text = (t, x, y, size, color, weight = 700) => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); };
  g.setTransform(K, 0, 0, K, 0, 0); g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, W, HH); g.fillStyle = '#2f5f8f'; g.fillRect(0, 0, W, 92); text('LT-101', 18, 42, 32, '#ffffff'); text('隔離、排放、復歸', 18, 76, 24, '#ffffff');
  const steps = [['關下根部閥', '擋住液體'], ['關上根部閥', '擋住氣體'], ['開排氣閥', '洩到大氣壓'], ['開排放閥', '沒排氣會被真空吸住'], ['拆下法蘭，取浮子', '記住箭頭朝上'], ['關排放、關排氣', '裝回以後'], ['慢開上根部閥', '先讓兩邊同壓'], ['慢開下根部閥', '太快，翻板會脫節']]; let y = 150;
  steps.forEach(([a, b], i) => { g.fillStyle = i === 4 ? '#8a9299' : '#2f5f8f'; g.beginPath(); g.arc(34, y - 6, 18, 0, 7); g.fill(); g.textAlign = 'center'; g.font = `700 24px ${FONT}`; g.fillStyle = '#ffffff'; g.fillText(String(i + 1), 34, y + 3); text(a, 60, y + 1, 20, '#1b2329'); text(b, 60, y + 27, 17, '#55616a', 500); y += 98; });
  g.fillStyle = '#c4402f'; g.fillRect(18, y - 24, W - 36, 3); text('根部閥開著時不可開排放', 18, y + 10, 17.5, '#a5301f'); text('排放前確認內壓為零', 18, y + 38, 17.5, '#a5301f');
}
