// Three views of the lock, drawn from the same numbers as the model. h, v in metres. The near side is taken off.
import { defineSheet } from '../../kit/sheet.js';
import { D, BOAT, WAIT, GATES, LEAF, TUNNEL, edge, landAt, range, lerp } from './size.js';
export * from './size.js';
const [L, R] = D.ends, [CX, PX, LX] = D.cut.x, F = D.front, B = D.back, TOP = 10.42, tree = (k, h, v, r) => { k.rect(h - 0.12, v, h + 0.12, v + 2.6, { f: 'oak' }); k.ellipse(h, v + 3.35, r, 1.9, { f: 'grass' }); };
function hullSide(k, x, y, dir) { const p = (s, h) => [x + dir * (s - BOAT.l / 2), y + h], b = -BOAT.draught; k.shape([p(0, 0.78), p(1.4, 0.55), p(2.5, 0.44), p(8.4, 0.44), p(9.14, 0.49), p(9.05, 0.02), p(7.6, 0), p(8.9, b + 0.02), p(1.1, b), p(0.3, 0)], { f: 'hull' }); k.shape([p(1.0, 0.5), p(1.0, 1.02), p(1.95, 1.24), p(1.95, 1.4), p(7.75, 1.4), p(7.75, 0.45)], { f: 'boat' }); k.rect(...p(5.35, 0.54), ...p(7.55, 1.16), { f: 'red', sil: false }); for (const s of [2.6, 3.75, 4.9]) k.rect(...p(s - 0.32, 0.73), ...p(s + 0.32, 1.07), { f: '#27343a', sil: false }); k.line([p(8.98, 0.3), p(8.98, 0.75), p(8.6, 0.96), p(8.18, 1.05)], { s: 'red', t: 0.05 }); k.rect(...p(6.54, 1.4), ...p(6.66, 1.88), { f: 'hull' }); k.ellipse(...p(8.35, 1.15), 0.19, 0.42, { f: '#8a6a4a' }); k.circle(...p(8.35, 1.75), 0.13, { f: '#8a6a4a' }); k.rect(...p(8.25, 0.4), ...p(8.45, 0.9), { f: '#8a6a4a' }); }
function man(k, h, v) { k.rect(h - 0.11, v, h + 0.11, v + 0.86, { f: 'oak' }); k.ellipse(h, v + 1.15, 0.2, 0.36, { f: '#8a6a4a' }); k.circle(h, v + 1.62, 0.13, { f: '#8a6a4a' }); }
function front(k) {
  const bank = range(9, (i) => { const x = lerp(D.ramp[0], D.ramp[1], i / 8); return [x, landAt(x)]; }); k.shape([[L, 0], [R, 0], [R, D.path], ...bank.reverse(), [LX, D.coping], [LX, D.pad], [CX, D.pad], [CX, D.coping], [L, D.coping]], { f: 'earth' }); k.rect(CX, D.pad, PX, D.coping, { f: 'brick' }); k.rect(PX, D.bed, LX, D.coping, { f: 'brick' }); k.rect(-5.65, D.bed, LX, D.low, { f: 'water', o: 0.7, sil: false }); k.rect(PX, D.bed, -5.65, D.sill, { f: '#b9b2a2' });
  k.line(TUNNEL, { s: 'water', f: 'water', t: 0.6 }); k.rect(-8.02, 3.3, -7.88, 5.1, { f: 'oak', sil: false }); k.rect(-8.06, 5.1, -7.84, 6.25, { f: 'iron' }); 
  const g = GATES.top; k.rect(g.x - 0.1, D.coping, g.x + 0.1, 6.16, { f: 'oak' }); k.rect(6.65, D.coping, 7.4, 5.95, { f: 'oak' }); k.rect(6.75, 5.84, 10.05, 6.16, { f: 'oak' }); k.rect(5.5, 5.84, 6.75, 6.16, { f: 'oak' }); k.rect(6.03, 5.9, 6.22, 7.0, { f: 'iron' }); k.line([[5.6, 6.9], [6.5, 6.9]], { s: 'iron', f: 'iron', t: 0.05 });
  k.shape([[-1.5, 5.1], [3.9, 5.1], [3.9, 8.0], [-1.5, 8.0]], { f: '#e8e2d4' }); k.rect(-1.7, 7.0, 4.1, 8.22, { f: '#33503f' }); k.rect(-9.6, 5.1, -2.6, 6.12, { f: 'grass' }); k.rect(5.2, 5.1, 10.2, 6.12, { f: 'grass' }); k.rect(3.3, 8.2, 3.9, 9.45, { f: 'brick' }); tree(k, -13.8, 5.1, 2.2); tree(k, 16.2, 2.85, 1.9); hullSide(k, WAIT.low, D.low, 1); man(k, STX, 5.1); k.rect(8.9, 5.1, 9.8, 6.75, { f: '#8a6a4a' });
  k.dim([-3, D.low], [-3, D.high], '落差 2.4', 0); k.dim([D.top, 0], [D.bottom, 0], '閘室 13.5', -36); k.note([-5.8, 3.4], [-3.4, 4.3], '門檻');
}
const STX = -7.95;
function side(k) {
  k.shape([[B, 0], [F, 0], [F, D.coping], [D.half, D.coping], [D.half, 3.1], [-D.half, 3.1], [-D.half, D.coping], [B, D.coping]], { f: 'earth' }); k.rect(-D.half, 3.1, D.half, D.high, { f: 'water' }); k.rect(-1.29, 4.7, 1.12, 5.4, { f: 'oak' }); for (const z of [-1.19, 1.05]) k.rect(z - 0.1, 5.4, z + 0.1, 5.84, { f: 'oak' }); k.rect(-4.49, 5.84, 1.05, 6.16, { f: 'oak' }); k.rect(1.04, 5.1, 1.34, 6.16, { f: 'oak' });
  tree(k, -6.45, 2.85, 1.95); k.shape([[-8.25, 5.1], [-5.75, 5.1], [-5.75, 7.15], [-6.3, 7.85], [-7, 8.12], [-7.7, 7.85], [-8.25, 7.15]], { f: '#e8e2d4' }); k.rect(-7.36, 8.1, -6.64, 9.45, { f: 'brick' });
  for (const s of [-1, 1]) { const zs = s > 0 ? 1.8 : -2.08; k.rect(zs - 0.1, 5.1, zs + 0.1, 6.24, { f: 'iron' }); k.line([[zs, 6.2], [zs, 6.5]], { s: 'iron', t: 0.05 }); k.rect(s * 1.39 - 0.06, 6.16, s * 1.39 + 0.06, 6.95, { f: 'iron' }); } man(k, -2.76, 5.1); man(k, -1.66, 5.1); man(k, 1.66, 5.1); k.rect(-4.98, 5.1, -4.93, 6.3, { f: 'iron' }); tree(k, -6.3, 5.1, 2.0); k.dim([-D.half, 3.1], [D.half, 3.1], '2.14', -12);
}
function top(k) {
  const far = edge(-1), near = edge(1), v = ([x, z]) => [x, -z]; k.rect(L, -F, R, -B, { f: 'grass' }); k.shape([[CX, -F], [LX, -F], [LX, -D.half], [PX, -D.half], [PX, -D.cut.z], [CX, -D.cut.z]], { f: 'earth' }); k.shape([...far.map(v), ...near.map(v).reverse()], { f: 'water' }); k.rect(D.top - 0.1, 1.19, D.top + 0.1, 4.5, { f: 'oak' }); k.rect(D.top - 0.1, -1.14, D.top + 0.1, 1.19, { f: 'oak' }); for (const s of [1, -1]) k.rect(5.5, s * 1.19 - 0.15, 10.05, s * 1.19 + 0.15, { f: 'oak' });
  k.rect(WAIT.low - 3.6, -0.85, WAIT.low + 3.2, 0.85, { f: 'boat' }); k.shape([[WAIT.low - 4.57, 0], [WAIT.low - 3.6, 0.95], [WAIT.low + 4.2, 1.04], [WAIT.low + 4.57, 0], [WAIT.low + 4.2, -1.04], [WAIT.low - 3.6, -0.95]], { f: 'hull' }); k.rect(WAIT.low - 2.6, -0.8, WAIT.low + 3.2, 0.8, { f: 'red' }); k.rect(-1.7, 5.55, 4.1, 8.45, { f: '#33503f' }); k.circle(-13.8, 6.3, 2.2, { f: '#5f7f3a' }); k.circle(16.2, 6.4, 1.9, { f: '#5f7f3a' }); k.dim([PX + 1, -D.half], [PX + 1, D.half], '寬 2.14', 0);
}
void LEAF;
export default defineSheet({
  id: 'canallock', title: '運河船閘', sub: '兩邊水位平了，閘門才推得開', unit: 'm', grid: 2, layout: 'long',
  bounds: { x: [L, R], y: [0, TOP], z: [B, F] },
  palette: [{ key: 'brick', name: '磚牆', hex: '#a5604a' }, { key: 'earth', name: '泥土', hex: '#8f7250' }, { key: 'grass', name: '草地', hex: '#7d9a4b' }, { key: 'water', name: '運河的水', hex: '#6d8262' }, { key: 'oak', name: '橡木閘門', hex: '#5d5348' }, { key: 'boat', name: '船艙綠', hex: '#1f4d3c' }, { key: 'red', name: '船上的紅', hex: '#a93226' }, { key: 'hull', name: '船殼黑', hex: '#26272a' }, { key: 'iron', name: '鑄鐵', hex: '#3a3c3e' }],
  notes: ['閘室寬 2.14 公尺（7 呎），照英國窄運河', '長度縮短了：真的約 22 公尺，這裡 13.5', '上下水位差 2.4 公尺，放滿約 75 公噸水', '近側的岸先拿開，才看得到裡面'],
  views: { front, side, top },
});
