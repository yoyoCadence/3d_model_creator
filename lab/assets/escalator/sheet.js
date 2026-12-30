// Three views of the escalator, drawn from the same numbers and paths as the model. h, v in cm.
import { defineSheet } from '../../kit/sheet.js';
import { D, X, ENDS, NEWEL, LEVEL, GEAR, handrail, nose, under, stepAt, onStep, range, lerp } from './size.js';
export * from './size.js';
const B = 95, L = ENDS[0] - 70, R = ENDS[1] + 72, H = D.floor + D.rise + D.rail.y + D.rail.h / 2, rail = range(200, (i) => handrail.at(handrail.seg[14].s + handrail.seg[14].L + i * (handrail.seg[6].s + handrail.seg[6].L - 0) / 199).slice(0, 2)), IN = [NEWEL[0] + 6, NEWEL[1] - 6];
const line = (f, a, b, n = 60) => range(n + 1, (i) => { const x = lerp(a, b, i / n); return [x, f(x)]; });
function front(k) {
  k.rect(L, 0, R, 5.4, { f: 'concrete' }); k.rect(L, 5.4, ENDS[0] - 1.5, LEVEL[0], { f: 'concrete' }); k.rect(ENDS[1] + 1.5, LEVEL[1] - 30, R, LEVEL[1], { f: 'concrete' }); k.rect(ENDS[1] + 15.5, 5.4, R - 14, LEVEL[1] - 30, { f: 'concrete' });
  k.shape([...line((x) => under(x) - 3.4, ENDS[0], ENDS[1], 80), [ENDS[1], LEVEL[1]], [IN[1], LEVEL[1]], ...line((x) => nose(x) + D.deck, IN[0], IN[1], 80).reverse(), [IN[0], LEVEL[0]], [ENDS[0], LEVEL[0]]], { f: 'clad' });
  const top = handrail.seg[6].s + handrail.seg[6].L, pts = range(161, (i) => handrail.at(top * i / 160).slice(0, 2)); k.shape([...pts, [IN[1], nose(IN[1]) + D.deck], ...line((x) => nose(x) + D.deck, IN[0], IN[1], 60).reverse()], { f: 'glass' }); k.line(pts, { s: 'rubber', f: 'rubber', t: D.rail.h });
  for (let i = 0; i < 24; i++) { const q = stepAt(108 + i * 40), a = onStep(q, [D.step.tread[0], D.step.top]), b = onStep(q, [D.step.tread[1], D.step.top]); if (a[1] > D.floor + 1 && b[1] < D.floor + D.rise + 1) k.line([a, b], { w: 1, sil: false }); }
  k.dim([X.foot, D.floor], [X.foot, D.floor + D.rise], '樓高 220', 120); k.dim([ENDS[0], 0], [ENDS[1], 0], `${Math.round(ENDS[1] - ENDS[0])}`, -40); void rail; void GEAR;
}
function side(k) { k.rect(-B, 0, B, LEVEL[0], { f: 'concrete' }); k.rect(-26, LEVEL[0], 26, LEVEL[1] - 30, { f: 'concrete' }); k.rect(-B, LEVEL[1] - 30, B, LEVEL[1], { f: 'concrete' }); k.rect(-D.clad - 0.5, 5, D.clad + 0.5, LEVEL[1], { f: 'clad' }); k.rect(-40, D.floor, 40, D.floor + D.rise, { f: 'step' }); for (let i = 1; i < 11; i++) k.line([[-40, D.floor + i * 20], [40, D.floor + i * 20]], { w: 1, sil: false }); k.rect(-D.clad - 0.5, D.floor + D.rise, -40, D.floor + D.rise + D.deck, { f: 'clad' }); k.rect(40, D.floor + D.rise, D.clad + 0.5, D.floor + D.rise + D.deck, { f: 'clad' }); for (const s of [-1, 1]) { k.rect(s * D.rail.z - 0.6, D.floor + D.rise + D.deck, s * D.rail.z + 0.6, H - 4, { f: 'glass' }); k.rect(s * D.rail.z - 4, D.floor + D.rise + D.rail.back, s * D.rail.z + 4, H, { f: 'rubber' }, 1.5); } k.dim([-40, D.floor], [40, D.floor], '踏階 80', -30); }
function top(k) { k.rect(L, -B, R, B, { f: 'concrete' }); k.rect(ENDS[0], -D.clad - 0.5, ENDS[1], D.clad + 0.5, { f: 'clad' }); k.rect(NEWEL[0], -40, NEWEL[1], 40, { f: 'step' }); for (const s of [-1, 1]) k.rect(NEWEL[0] - 41, s * D.rail.z - 4, NEWEL[1] + 41, s * D.rail.z + 4, { f: 'rubber' }, 2); k.dim([R, -B], [R, B], '190', -20); }
export default defineSheet({
  id: 'escalator', title: '手扶梯', sub: '踏階在頭尾攤平，從底下倒著走回來', unit: 'cm', grid: 100, layout: 'long',
  bounds: { x: [L, R], y: [0, H], z: [-B, B] },
  palette: [{ key: 'clad', name: '不鏽鋼外板', hex: '#d5d8d9' }, { key: 'step', name: '鋁踏階', hex: '#b4b9bd' }, { key: 'glass', name: '玻璃欄板', hex: '#bcd6da' }, { key: 'rubber', name: '扶手帶', hex: '#1b1c1e' }, { key: 'frame', name: '鋼桁架', hex: '#5e7f8c' }, { key: 'concrete', name: '樓板', hex: '#b7b3aa' }],
  notes: ['傾斜 30 度，每階高 20、深 40 公分', '45 個踏階連成一圈，總長 18 公尺', '每秒走 50 公分，扶手帶一樣快', '樓高 220 公分是估計，比一般商場的矮'],
  views: { front, side, top },
});
