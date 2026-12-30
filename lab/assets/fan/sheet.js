// Three views of the fan. Sizes in size.js.
import { defineSheet } from '../../kit/sheet.js';
import { A, B, BASE, BOX, D, F, LINK, RIB, RINGS, blade, cos, sin, wire, RAD, TAU } from './size.js';
const Y = D.axis, H = D.hinge, G = D.guard, W = G.R, wires = Array.from({ length: G.n }, (_, i) => Array.from({ length: 41 }, (_, k) => wire(i, k / 40)));
const ring = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n * TAU)), bladeEdge = (i) => { const o = [], a = i / D.blade.n * TAU, put = (r, v) => { const [x, y, z] = blade(r, v); o.push([x * cos(a) - y * sin(a), x * sin(a) + y * cos(a), z]); }; const at = (k) => 21 + 181.98 * (1 - (1 - k / 40) ** 1.8); for (let k = 0; k <= 40; k++) put(at(k), 1); for (let k = 40; k >= 0; k--) put(at(k), -1); return o; };
export const CORD = [[0, 8, -92], [0, 5, -112], [-4, 3.4, -126], [-26, 3.4, -140], [-70, 3.4, -146], [-120, 3.4, -138], [-158, 3.4, -112], [-172, 3.4, -72], [-172, 3.4, -36]];
const LUG = [[0, Y - 58], [17, Y - 58], [17, Y - 78], [0, Y - 78]];
export default defineSheet({
  id: 'fan', title: '古董電扇', sub: '十六吋銅葉，三段轉速，左右搖頭', unit: 'mm', grid: 50,
  bounds: { x: [-W, W], y: [0, Y + W], z: [-149, 147] },
  palette: [{ key: 'black', name: '黑色烤漆鑄鐵', hex: '#24262a' }, { key: 'brass', name: '黃銅', hex: '#d0a044' }, { key: 'steel', name: '鋼', hex: '#aeb4b9' }, { key: 'copper', name: '銅線', hex: '#b8683c' }, { key: 'cord', name: '布包電線', hex: '#7a4a2a' }, { key: 'ribbon', name: '緞帶', hex: '#b8362e' }],
  notes: ['葉片直徑 406 公釐，網罩 450 公釐，全高 491 公釐', '馬達後面的蝸桿帶兩級齒輪，馬達轉 150 圈，頭來回擺一次', '曲柄銷可以往中心移，擺動角度就變小，移到中心就不搖頭', '底座的撥桿有四格：OFF、3（弱）、2（中）、1（強）', '頭可以往下 4 度、往上 24 度'],
  views: { front, side, top },
});
function front(p) {
  wires.forEach((w) => p.line(w.map(([x, y]) => [x, Y + y]), { s: 'brass', t: G.wire * 2 })); for (let i = 0; i < D.blade.n; i++) p.shape(bladeEdge(i).map(([x, y]) => [x, Y + y]), { f: 'brass' }); p.circle(0, Y, D.motor.R, { f: 'black' }).circle(0, Y, D.hub.r, { f: 'brass' });
  p.rect(BOX.x0, Y + BOX.y0, BOX.x1, Y + BOX.y1 + 4, { f: 'black' }, 8).rect(-17, H + 10, 17, Y - 50, { f: 'black' }).rect(-9, H - 14, 9, H + 14, { f: 'black' }).rect(-16.8, H - 13, 16.8, H + 27, { f: 'black' }, 3).rect(16, H - 5, 25, H + 5, { f: 'brass' }).rect(-22, H - 4, -16, H + 4, { f: 'steel' }).shape([[24, H - 14], [35, H - 17], [35, H + 17], [24, H + 14]], { f: 'brass' });
  p.shape([...BASE, ...BASE.slice().reverse().map(([r, y]) => [-r, y])], { f: 'black' }); { const a = D.stops[0] * RAD; p.circle(sin(a) * 118, 8.2, 6.5, { f: 'black' }); }
  p.line(CORD.map(([x, y]) => [x, y]), { s: 'cord', t: 6.6 }).circle(-172, 11, 10.8, { f: 'black' });
  for (const [r] of RINGS) p.line(ring(96, (a) => [r * cos(a), Y + r * sin(a)]), { s: 'brass', t: 4.2 }); p.circle(0, Y, G.badge + 1.5, { f: 'brass' }); for (const d of RIB.at) { const x = cos(d * RAD) * D.guard.mid, y = Y + sin(d * RAD) * D.guard.mid; p.rect(x - RIB.w / 2, y - RIB.n * RIB.seg - 2, x + RIB.w / 2, y + 2, { f: 'ribbon' }); }
  p.dim([-W, 0], [-W, Y + W], `${Y + W} mm`, 14).dim([-W, Y + W], [W, Y + W], `${2 * W} mm`, 12).note([60, 34], [140, 18], '底座').note([-90, Y + 90], [-150, Y + 250], '六片銅葉');
}
function side(p) {
  p.curve([[-27, Y + 60], [-27.4, Y + 75], [-23, Y + 81], [-14, Y + 83], [0, Y + 83], [9, Y + 81], [13.4, Y + 75], [13, Y + 60]], { s: 'brass', t: 6.8 }).rect(33.2, Y + 10, 42.8, Y + 28, { f: 'brass' }).shape([[B[1] - 17, Y - 20], [B[1] + 17, Y - 20], [B[1] + 7, Y - 40], [B[1] - 7, Y - 40]], { f: 'black' });
  const zy = (w) => w.map(([, y, z]) => [z, Y + y]); wires.forEach((w) => p.line(zy(w), { s: 'brass', t: G.wire * 2 })); for (const [r, z] of RINGS) p.line([[z, Y - r], [z, Y + r]], { s: 'brass', t: 4.2 });
  for (let i = 0; i < D.blade.n; i++) p.shape(zy(bladeEdge(i)), { f: 'brass' }); const M = D.motor, R = M.R; p.rect(D.hub.z0, Y - D.hub.r, D.hub.z1, Y + D.hub.r, { f: 'brass' }, 6).rect(28, Y - 6, 104, Y + 6, { f: 'steel' }).shape([[28, Y - 20], [31, Y - 19], [44, Y - 12.5], [46, Y - 11], [46, Y + 11], [44, Y + 12.5], [31, Y + 19], [28, Y + 20]], { f: 'black' }).rect(98, Y - 11, 104, Y + 11, { f: 'brass' });
  p.shape([[M.z1 - 2, Y - R + 3], [M.z1 - 2, Y + R - 3], [M.z1 - 8, Y + R], [M.z0 + 12, Y + R], [M.z0 + 4, Y + R - 2], [M.z0 - 0.5, Y + R - 8], [M.z0 - 4.4, Y + R - 18], [M.z0 - 7, Y + 28], [-50, Y + 17], [-56, Y + 14], [-56, Y - 14], [-50, Y - 17], [M.z0 - 7, Y - 28], [M.z0 - 4.4, Y - R + 18], [M.z0 - 0.5, Y - R + 8], [M.z0 + 4, Y - R + 2], [M.z0 + 12, Y - R], [M.z1 - 8, Y - R]], { f: 'black' });
  for (const s of [-1, 1]) p.line([[30, Y + s * 36], [38, Y + s * 78], [44, Y + s * 114]], { s: 'black', t: 4.5 });
  p.rect(BOX.z0, Y + BOX.y0, BOX.z1, Y + BOX.y1 + 4, { f: 'black' }, 3).rect(B[1] - 8.5, Y - 64, B[1] + 8.5, Y - 20, { f: 'black' }).rect(B[1] - LINK.disc, Y - 68.5, B[1] + LINK.disc, Y - 63.5, { f: 'steel' }).rect(B[1] + 4, Y + LINK.y - 2, F[1] + 5, Y + LINK.y + 2, { f: 'steel' }).rect(B[1] + 5, Y - 77, B[1] + 13.5, Y - 62, { f: 'brass' }).rect(A[1] - 4, Y + 18, A[1] + 4, Y + 28.5, { f: 'brass' });
  p.shape([...LUG.map(([r, y]) => [r, y]), ...LUG.slice().reverse().map(([r, y]) => [-r, y])], { f: 'black' }).rect(-19, H + 12, 19, H + 27, { f: 'black' }).rect(-13.5, H - 13, 13.5, H + 14, { f: 'black' }, 6).rect(-14, H - 14, 14, H, { f: 'black' });
  p.shape([...BASE, ...BASE.slice().reverse().map(([r, y]) => [-r, y])], { f: 'black' }).rect(90, 6.2, 112, 10.2, { f: 'brass' }).circle(118 * cos(24 * RAD), 8.2, 6.5, { f: 'black' }).rect(98, 5, 104, 11, { f: 'black' }).line(CORD.map(([, y, z]) => [z, y]), { s: 'cord', t: 6.6 });
  p.rect(CZ, 14, CZ + 1.5, Y - D.guard.mid * 0.5, { f: 'ribbon' }).rect(142, Y - G.badge, 147, Y + G.badge, { f: 'brass' });
  p.dim([-149, -6], [147, -6], '296 mm', 0).note([B[1], Y], [-150, Y + 120], '搖頭齒輪箱').note([-60, Y - 71], [-160, Y - 110], '連桿');
}
const CZ = 144;
function top(p) {
  const y = (z) => -z, xz = (w) => w.map(([x, , z]) => [x, y(z)]); p.curve(CORD.map(([x, , z]) => [x, y(z)]), { s: 'cord', t: 6.6 }).shape([[-177, y(-39)], [-167, y(-39)], [-161.4, y(-22)], [-161.4, y(-1)], [-182.6, y(-1)], [-182.6, y(-22)]], { f: 'black' }).rect(-179.2, y(-2), -177.6, y(14.5), { f: 'brass' }).rect(-166.4, y(-2), -164.8, y(14.5), { f: 'brass' }).circle(0, 0, 98, { f: 'black' }); { const a = D.stops[0] * RAD; p.line([[sin(a) * 90, y(cos(a) * 90)], [sin(a) * 118, y(cos(a) * 118)]], { s: 'brass', t: 5 }).circle(sin(a) * 118, y(cos(a) * 118), 6.5, { f: 'black' }); }
  wires.forEach((w) => p.line(xz(w), { s: 'brass', t: G.wire * 2 })); for (const [r, z] of RINGS) p.line([[-r, y(z)], [r, y(z)]], { s: 'brass', t: 4.2 }); for (let i = 0; i < D.blade.n; i++) p.shape(xz(bladeEdge(i)), { f: 'brass' });
  const M = D.motor; for (const s of [-1, 1]) p.line([[s * 36, y(30)], [s * 78, y(38)], [s * 114, y(44)]], { s: 'black', t: 4.5 }); p.rect(-M.R, y(M.z1), M.R, y(M.z0), { f: 'black' }, 8).rect(BOX.x0, y(BOX.z1), BOX.x1, y(BOX.z0), { f: 'black' }, 14).rect(-20, y(46), 20, y(28), { f: 'black' }).rect(-6, y(104), 6, y(28), { f: 'steel' }).rect(-D.hub.r, y(D.hub.z1), D.hub.r, y(D.hub.z0), { f: 'brass' }, 6).rect(-G.badge, y(147), G.badge, y(142), { f: 'brass' });
  p.note([A[0], y(A[1])], [150, 150], '蝸輪').note([0, y(B[1])], [120, 176], '曲柄');
}
