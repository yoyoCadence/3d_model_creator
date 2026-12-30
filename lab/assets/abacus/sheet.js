// 算盤: a thirteen-rod abacus lying on the table, number wheels in front of it, a card and two sticks behind. Sizes in size.js, the sums in rules.js. Millimetres.
import { defineSheet } from '../../kit/sheet.js';
import { BEAM, D, ZB, ZT, lowerZ, rodX, upperZ } from './size.js';
export { D };
const PY = 5.4 + 0.04, F = D.frame, B = D.bead, R = D.reel, C = D.board, K = D.pick, W = F.w / 2, S = D.sheet, N = D.pencil, Z1 = S.z + S.d / 2 + 2, Z0 = C.z - 9, rad = Math.PI / 180, top = C.y + C.h * Math.cos(C.tilt * rad) + 1.2, H = Math.max(top, 5.44 + K.len);
export const BASE = { z0: C.z - 9, z1: C.z + 8, h: 8 };
const rods = Array.from({ length: D.rods }, (_, i) => rodX(i));
export default defineSheet({
  id: 'abacus', title: '算盤', sub: '十三檔，上一下四；一檔就是一位數', unit: 'mm', grid: 20,
  bounds: { x: [-W, W], y: [0, H], z: [Math.min(Z0, C.z + C.h * Math.sin(C.tilt * rad) - 1.2), Z1] },
  palette: [{ key: 'frame', name: '深色木框', hex: '#4a2a1c' }, { key: 'bead', name: '黃楊木珠', hex: '#c98f4e' }, { key: 'rod', name: '竹桿', hex: '#d8c08a' }, { key: 'brass', name: '黃銅', hex: '#d6a448' }, { key: 'paper', name: '紙卡與數字輪', hex: '#f4ecd8' }, { key: 'red', name: '拇指棒', hex: '#b23a2c' }, { key: 'blue', name: '食指棒', hex: '#2f5c86' }, { key: 'green', name: '鉛筆', hex: '#2e6a4d' }],
  notes: ['每檔上面一顆算 5，下面四顆各算 1', '珠子靠到中間的橫樑才算數', '每隔三檔有一個白點，方便找位數', '前面的數字輪從銅罩的縫裡露出每一檔現在的數字', '紅棒是拇指，往上推下珠；藍棒是食指，做其他動作'],
  views: { front, side, top: plan },
});
function front(p) {
  const e = F.side; p.rect(-W, 0, W, BASE.h, { f: 'frame' }, 1).rect(-C.w / 2, C.y, C.w / 2, top, { f: 'paper' }); K.x.forEach((x, i) => p.rect(x - 2.6, PY, x + 2.6, PY + K.len, { f: i ? 'red' : 'blue' }, 2)); for (const s of [-1, 1]) p.rect(s * W, F.y0, s * (W - e), F.h, { f: 'frame' }, 1); p.rect(-W + e, F.y0, W - e, F.low, { f: 'frame' }); for (const x of rods) p.rect(x - B.r, D.rod.y - B.r, x + B.r, D.rod.y + B.r, { f: 'bead' }, 4);
  p.rect(-W, 0, W, 8, { f: 'frame' }).rect(-W, 0, -W + e, 15, { f: 'frame' }).rect(W - e, 0, W, 15, { f: 'frame' }); for (const x of rods) p.rect(x - R.w / 2, 8, x + R.w / 2, R.y + R.r, { f: 'paper' }); p.rect(-W + e, 8, W - e, R.y + R.r + R.cover, { f: 'brass' });
  p.dim([-W, -8], [W, -8], `${F.w} mm`, 0).dim([W + 8, 0], [W + 8, H], `${H.toFixed(0)} mm`, -6).note([0, top - 8], [-70, H + 6], '說明卡').note([rods[0], 12], [66, -16], '數字輪');
}
function side(p) {
  { const h = N.len / 2 * Math.sin(N.turn * rad) + 2; p.rect(N.z - h, 0, N.z + h, N.r * 1.8, { f: 'green' }, 2).rect(S.z - S.d / 2, 0, S.z + S.d / 2, 0.5, { f: 'paper' }); }
  const t = C.tilt * rad, c = Math.cos(t), s = Math.sin(t), q = (y, z) => [C.z + y * s + z * c, C.y + y * c - z * s]; p.rect(BASE.z0, 0, BASE.z1, BASE.h, { f: 'frame' }, 1).shape([q(0, -0.6), q(C.h, -0.6), q(C.h, 0.6), q(0, 0.6)], { f: 'paper' }).rect(K.z - 2.6, PY, K.z + 2.6, PY + K.len, { f: 'red' }, 2).rect(-F.d / 2, 0, -F.d / 2 + 8, F.y0, { f: 'frame' }).rect(F.d / 2 - 8, 0, F.d / 2, F.y0, { f: 'frame' }).rect(-F.d / 2, F.y0, F.d / 2, F.h, { f: 'frame' }, 1).rect(R.z - 15.5, 0, R.z + 15, 8, { f: 'frame' }).rect(R.z - 15.5, 0, R.z + 15, 15, { f: 'frame' }, 1).circle(R.z, R.y, R.r + R.cover, { f: 'paper' });
  p.dim([-F.d / 2, -8], [F.d / 2, -8], `${F.d} mm`, 0);
}
function plan(p) {
  const e = F.side, y = (z) => -z, box = (x0, z0, x1, z1, f, r = 0) => p.rect(x0, y(z1), x1, y(z0), { f }, r); box(-W, BASE.z0, W, BASE.z1, 'frame', 1); box(-C.w / 2 - 1.2, C.z + C.h * Math.sin(C.tilt * rad) - 1.2, C.w / 2 + 1.2, C.z + 0.6, 'paper'); K.x.forEach((x, i) => p.circle(x, y(K.z), 2.6, { f: i ? 'red' : 'blue' }));
  box(-W, -F.d / 2, -W + e, F.d / 2, 'frame', 1); box(W - e, -F.d / 2, W, F.d / 2, 'frame', 1); box(-W + e, -F.d / 2, W - e, ZT, 'frame'); box(-W + e, ZB, W - e, F.d / 2, 'frame'); for (const x of rods) box(x - D.rod.r, ZT, x + D.rod.r, ZB, 'rod');
  const bead = (x, z) => { const h = B.t / 2, g = B.edge / 2; p.shape([[x - B.hub, y(z - h)], [x + B.hub, y(z - h)], [x + B.r, y(z - g)], [x + B.r, y(z + g)], [x + B.hub, y(z + h)], [x - B.hub, y(z + h)], [x - B.r, y(z + g)], [x - B.r, y(z - g)]], { f: 'bead' }); }; for (const x of rods) { bead(x, upperZ(0)); for (let n = 0; n < 4; n++) bead(x, lowerZ(n, 0)); }
  box(-W + e, BEAM[0], W - e, BEAM[1], 'frame'); rods.forEach((x, i) => { if (i % 3 === 0) p.circle(x, y((BEAM[0] + BEAM[1]) / 2), 1.3, { f: 'paper' }); });
  box(S.x - S.w / 2, S.z - S.d / 2, S.x + S.w / 2, S.z + S.d / 2, 'paper'); { const a = N.turn * rad, c = Math.cos(a), s = Math.sin(a), at = (l, o) => [N.x + l * c + o * s, y(N.z - l * s + o * c)], L = N.len / 2; p.shape([at(-L, 0), at(-L + 14, N.r), at(L - 9, N.r), at(L - 9, 3), at(L, 2.8), at(L, -2.8), at(L - 9, -3), at(L - 9, -N.r), at(-L + 14, -N.r)], { f: 'green' }); }
  box(-W, R.z - 15.5, W, R.z + 15, 'frame', 1); for (const x of rods) box(x - R.w / 2, R.z - R.r, x + R.w / 2, R.z + R.r, 'paper');
  p.note([rods[2], y(upperZ(0))], [40, 90], '上珠：一顆算 5').note([rods[10], y(lowerZ(2, 0))], [-150, 0], '下珠：一顆算 1').note([0, y(BEAM[0] + 3)], [-20, 96], '橫樑');
}
