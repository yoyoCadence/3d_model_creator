// 陀螺儀: a toy gyroscope standing on a small pedestal in a wooden tray, with a rack for the string and two extra weights. Sizes in size.js, how it moves in physics.js. Millimetres.
import { defineSheet } from '../../kit/sheet.js';
import { D, PIVOT, POST, WHEEL } from './size.js';
export { D };
const T = D.tray, R = D.rack, O = PIVOT - D.foot.y, H = O + D.top.y, both = (p, pts, f, y = 0) => p.shape([...pts.map(([r, h]) => [r, h + y]), ...pts.slice().reverse().map(([r, h]) => [-r, h + y])], { f });
export const RACK = { bobbin: { r: 7.5, core: 3.6, h: 30 }, peg: 1.7 };
export default defineSheet({
  id: 'gyroscope', title: '陀螺儀', sub: '玩具陀螺儀，站在小柱子上；輪子直徑五十七公釐', unit: 'mm', grid: 20,
  bounds: { x: [-T.r, T.r], y: [0, H], z: [-T.r, R.z + R.d / 2] },
  palette: [{ key: 'steel', name: '鋼圈與輪軸', hex: '#c3c8cc' }, { key: 'zinc', name: '鋅合金輪子', hex: '#aeb2b3' }, { key: 'red', name: '紅漆', hex: '#b3372b' }, { key: 'brass', name: '黃銅', hex: '#d6a448' }, { key: 'wood', name: '胡桃木盤', hex: '#6f4427' }, { key: 'felt', name: '深綠絨布', hex: '#24443a' }, { key: 'string', name: '棉線', hex: '#efe6d2' }],
  notes: ['輪子 57 公釐、約 49 公克，拉線起轉約每分鐘 7000 轉', '兩個鋼圈互相垂直，軸的兩端是尖的，頂在螺絲的凹洞裡', '底下的圓球站在柱頂的淺杯裡，整個籠子可以往任何方向倒', '銅環上有 360 度的刻度，用來看它繞了多少', '架子上有兩個 12 公克的黃銅圈，可以加在頂端'],
  views: { front: (p) => view(p, 0), side: (p) => view(p, 1), top },
});
function view(p, side) {
  if (side) { rackSide(p); tray(p); } else tray(p);
  both(p, POST, 'brass', T.floor);
  const e = D.equator, q = D.meridian; both(p, [[0, D.foot.y + 3.4], [1.4, D.foot.y + 3.4], [1.4, -38], [3.2, -38], [4.4, -36], [4.4, -29.4], [0, -29.4]], 'brass', O); p.circle(0, O + D.foot.y, D.foot.r, { f: 'steel' });
  const wheel = () => both(p, [...WHEEL, ...WHEEL.slice().reverse().map(([r, y]) => [r, -y])], 'zinc', O); both(p, [[0, -28], [D.axle.r, -28], [D.axle.r, 28], [0, 28]], 'steel', O); wheel();
  p.rect(-e.r - e.t / 2, O - e.w / 2, e.r + e.t / 2, O + e.w / 2, { f: 'steel' });
  if (side) p.rect(-q.w / 2, O - q.r - q.t / 2, q.w / 2, O + q.r + q.t / 2, { f: 'steel' }); else { const n = 48, ring = (r) => Array.from({ length: n + 1 }, (_, i) => [r * Math.cos(i / n * 2 * Math.PI), O + r * Math.sin(i / n * 2 * Math.PI)]); p.shape([...ring(q.r + q.t / 2), ...ring(q.r - q.t / 2).reverse()], { f: 'steel' }); for (const s of [-1, 1]) p.rect(s * 34.7, O - 1.8, s * 35.9, O + 1.8, { f: 'brass' }); }
  both(p, [[0, 29.4], [4.4, 29.4], [4.4, 36], [3.2, 38], [0, 38]], 'brass', O); for (const s of [-1, 1]) p.rect(-5.3, O + s * 35.9 - 1.1, 5.3, O + s * 35.9 + 1.1, { f: 'brass' }); both(p, [[0, 38], [D.top.r, 38], [D.top.r, D.top.y - 1.9], [1.2, D.top.y - 0.4], [0, D.top.y]], 'steel', O);
  if (!side) rackFront(p);
  if (side) p.note([0, O + 50], [70, H - 6], '頂端的銷，可以套重量'); else p.dim([-28.5, O + 46], [28.5, O + 46], '57 mm', 0).dim([52, PIVOT], [52, O], '44 mm', -6).dim([T.r + 8, 0], [T.r + 8, H], `${H} mm`, -6).note([31, O + 14], [84, O + 30], '鋼圈').note([-15, O + 2], [-86, O + 26], '輪子').note([-3, T.floor + 60], [-70, 84], '柱子與淺杯');
}
function tray(p) { both(p, [[0, 0], [T.r - 6, 0], [T.r - 1, 3], [T.r, 8], [T.r, T.rim - 4], [T.r - 3, T.rim], [0, T.rim]], 'wood'); }
const card = (p, a, b) => p.rect(a, R.h, b, R.h + 19.2, { f: 'string' });
function rackSide(p) { const z = R.z, d = R.d / 2; p.rect(z - d, 0, z + d, R.h, { f: 'wood' }, 2).rect(z - 9, R.h, z + 9, R.h + 6, { f: 'brass' }); p.shape([[z - 0.9, R.h + 1], [z + 0.3, R.h + 1], [z - 4.5, R.h + 19.2], [z - 5.6, R.h + 19]], { f: 'string' }); bobbin(p, z); p.rect(z - 1.7, R.h + 6, z + 1.7, R.h + 14, { f: 'steel' }); }
function bobbin(p, x) { const b = RACK.bobbin, y = R.h; p.rect(x - b.r, y, x + b.r, y + 4, { f: 'red' }, 1).rect(x - 6.4, y + 4, x + 6.4, y + 17, { f: 'string' }).rect(x - b.r, y + 17, x + b.r, y + 21, { f: 'red' }, 1).rect(x - 4, y + 21, x + 4, y + b.h, { f: 'red' }, 3); }
function rackFront(p) { const w = R.w / 2; p.rect(-w, 0, w, R.h, { f: 'wood' }, 3); for (const x of R.pegs) p.rect(x - 9, R.h, x + 9, R.h + 6, { f: 'brass' }).rect(x - 1.7, R.h + 6, x + 1.7, R.h + 14, { f: 'steel' }); card(p, 9 - 13.5, 9 + 13.5); p.rect(9 - 15, R.h, 9 + 15, R.h + 2.4, { f: 'brass' }); bobbin(p, R.bobbin); }
function top(p) {
  p.circle(0, 0, T.r, { f: 'wood' }).circle(0, 0, T.in, { f: 'felt' }).circle(0, 0, T.dial[1], { f: 'brass' }).circle(0, 0, T.dial[0], { f: 'felt' }); for (let a = 0; a < 360; a += 30) { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); p.line([[T.dial[0] * c, T.dial[0] * s], [T.dial[1] * c, T.dial[1] * s]], { w: 0.8 }); }
  p.circle(0, 0, 21, { f: 'brass' }).circle(0, 0, D.equator.r + 0.65, { f: 'steel' }).circle(0, 0, D.wheel.r, { f: 'zinc' }).circle(0, 0, D.wheel.rim, { f: 'red' }).circle(0, 0, D.wheel.hub, { f: 'zinc' }); p.rect(-35.9, -2.3, 35.9, 2.3, { f: 'steel' }).circle(0, 0, 4.4, { f: 'brass' }).circle(0, 0, 1.9, { f: 'steel' });
  const w = R.w / 2, d = R.d / 2, k = -R.z; p.rect(-w, k - d, w, k + d, { f: 'wood' }, 3); for (const x of R.pegs) p.circle(x, k, 9, { f: 'brass' }).circle(x, k, 1.7, { f: 'steel' }); p.circle(R.bobbin, k, 7.5, { f: 'red' }).circle(R.bobbin, k, 4, { f: 'red' });
}
