// 差壓傳送器 — three-view sheet. Drawn before the model; model.js reads every number from D.
import { defineSheet } from '../../kit/sheet.js';

const Y0 = 130; // underside of the manifold; everything above hangs on it
export const D = {
  ports: 27, bolt: [27, 20.65],                                  // IEC 61518: process connections 54 mm apart, four bolts 54 x 41.3 mm
  iso: 16.5,                                                     // isolating diaphragms 33 mm apart
  man: { y0: Y0, y1: Y0 + 52, w: 85, d: 65, axis: Y0 + 34 },     // three-valve manifold body, height of the valve axes
  fl: { y0: Y0 + 52.2, y1: Y0 + 80, w: 85, d: 65, vent: Y0 + 66 }, // coplanar flange
  mod: { y0: Y0 + 80.2, plate: 12.8, r: 26.5, shoulder: Y0 + 124, neckY: Y0 + 131, neckR: 19.3 }, // sensor module
  // housing: local to the drum centre, drum axis = z
  head: { y: Y0 + 188, r: 38.5, collar: 41.5, z0: -34, z1: 30, cover: 43.5, rear: -50, front: 58, neckR: 24.5, neckY: -50, wall: [-8, -3], boss: { r: 16.5, x: 52, y: -5, z: -17 } },
  valve: { hex: 25.4, end: 68.5, travel: 6, bar: 60, barAt: 62.5, barR: 3.1, turns: [24, -18, 62] }, // handle end from the body face when closed; bar angles H, L, equaliser
  tube: { od: 12.7, id: 9.4, R: 32, drop: [72, 38], end: -140, slope: 1 / 12 },                         // drop: height at which each leg turns, H then L
  pipe: { z: -89, od: 60.3, y1: Y0 + 66 }, base: { w: 150, t: 10 },
  bracket: { t: 5, w: 92, y: [Y0 + 46, Y0 - 1, 44], u: 86 },     // offset plate: top on the manifold, web, foot on the pipe; height of the U-bolt
  tag: { x: -70, y: Y0 + 122, w: 52, h: 24 },
  cable: [[84, 0], [104, 3], [116, -12], [116, -42], [112, -74]], // from the gland, relative to the conduit axis
};
/** Scalloped rim of the covers: eight finger lugs. */
export const rim = (r, n = 128) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, c = Math.cos(a * 8), k = Math.min(1, Math.max(0, (c + 0.25) / 0.5)), q = r + 2.2 * k * k * (3 - 2 * k); return [q * Math.cos(a), q * Math.sin(a)]; });
/** Leg of impulse tubing in the plane z = 0: down from the fitting, round a bend, away to -x falling 1 in 12. i: 0 = H, 1 = L. */
export function leg(i, start = D.man.y0 - 11, end = D.tube.end) {
  const { R, drop, slope } = D.tube, x0 = i ? D.ports : -D.ports, a = Math.atan(slope), t = R * Math.tan((Math.PI / 2 - a) / 2), y = drop[i], c = [x0 - R, y + t], P = [[x0, start], [x0, (start + y + t) / 2], [x0, y + t + 6], [x0, y + t + 2]];
  for (let k = 0; k <= 14; k++) { const q = -(Math.PI / 2 - a) * k / 14; P.push([c[0] + R * Math.cos(q), c[1] + R * Math.sin(q)]); }
  const q = P.at(-1); for (const k of [2, 6, (q[0] - end) / 2, q[0] - end]) P.push([q[0] - k, q[1] - k * slope]); return P;
}
const H = D.head, M = D.man, F = D.fl, S = D.mod, V = D.valve, P = D.pipe, deg = Math.PI / 180;

// ---- pieces drawn in more than one view
const bonnet = (g) => { // axis along +h from the body face, seen from the side
  g.rect(9, -9.5, 24, 9.5, { f: 'steel' }); g.rect(0, -13.4, 9, 13.4, { f: 'steel2' }, 1.5); g.line([[0.5, -6.4], [8.5, -6.4]], { w: 0.8 }); g.line([[0.5, 6.4], [8.5, 6.4]], { w: 0.8 }); g.rect(24, -10.4, 35, 10.4, { f: 'steel2' }, 1.5); g.line([[24.5, 0], [34.5, 0]], { w: 0.8 });
};
const stem = (g, lift, half, cap) => { g.rect(35, -4, 60 + lift, 4, { f: 'steel' }); g.rect(36.5 + lift, -8.5, 51 + lift, 8.5, { f: cap }, 2); g.rect(V.barAt - 3 + lift, -half, V.barAt + 3 + lift, half, { f: 'steel', w: 1.2 }, 3); g.rect(56 + lift, -6.5, V.end + lift, 6.5, { f: 'steel2' }, 2); };
const handle = (g, h, v, a, cap) => { g.shape(Array.from({ length: 6 }, (_, i) => [h + 14.6 * Math.cos(i * 60 * deg), v + 14.6 * Math.sin(i * 60 * deg)]), { f: 'steel2' }); g.circle(h, v, 10.4, { f: 'steel' }); g.circle(h, v, 8.5, { f: cap }); g.at(h, v, { rot: a }, () => g.rect(-V.bar / 2, -3.1, V.bar / 2, 3.1, { f: 'steel' }, 3)); g.circle(h, v, 6.5, { f: 'steel2' }); g.circle(h, v, 2.4, { w: 0.8 }); };
const fitting = (g, x) => { g.rect(x - 11.1, M.y0 - 10, x + 11.1, M.y0 - 1, { f: 'steel2' }, 1.2); g.rect(x - 9, M.y0 - 13, x + 9, M.y0 - 10, { f: 'steel' }); g.rect(x - 11.1, M.y0 - 30, x + 11.1, M.y0 - 13, { f: 'steel2' }, 1.5); for (const y of [[2, 9.5], [14, 29]]) for (const k of [-4.6, 4.6]) g.line([[x + k, M.y0 - y[0]], [x + k, M.y0 - y[1]]], { w: 0.8 }); g.rect(x - 7.6, M.y0 - 33, x + 7.6, M.y0 - 30, { f: 'steel' }); };
const boltHead = (g, h, y, af = 15.9, k = 7) => { g.rect(h - af / 2 * 1.1, y - k, h + af / 2 * 1.1, y, { f: 'dark' }, 1.2); for (const q of [-3, 3]) g.line([[h + q, y - k + 0.6], [h + q, y - 0.6]], { w: 0.7, s: '#7d8890' }); };
const vent = (g) => { g.rect(0, -9.4, 9, 9.4, { f: 'steel2' }, 1.2); g.rect(9, -4, 15, 4, { f: 'steel' }); g.rect(15, -5.6, 23, 5.6, { f: 'steel2' }, 1); };
const stack = (g, w) => { // manifold, flange, module: the same in front and side view apart from the width
  const bx = w === M.w ? D.bolt[0] : D.bolt[1];
  g.rect(-w / 2, M.y0, w / 2, M.y1, { f: 'man' }, 3); g.rect(-w / 2 + 1, F.y0, w / 2 - 1, F.y1, { f: 'flange' }, 4); g.rect(-w / 2, S.y0, w / 2, S.y0 + S.plate, { f: 'steel' }, 2.5);
  for (const k of [-1, 1]) g.rect(k * bx - 5.5, S.y0 + S.plate, k * bx + 5.5, S.y0 + S.plate + 4.5, { f: 'dark' }, 1);
  g.shape([[-S.r, S.y0 + S.plate], [S.r, S.y0 + S.plate], [S.r, S.shoulder - 4], [S.r - 2, S.shoulder], [S.neckR, S.neckY], [S.neckR, H.y + H.neckY], [-S.neckR, H.y + H.neckY], [-S.neckR, S.neckY], [-S.r + 2, S.shoulder], [-S.r, S.shoulder - 4]], { f: 'steel' });
  g.line([[-S.r, S.y0 + S.plate + 3], [S.r, S.y0 + S.plate + 3]], { w: 0.8 }); g.line([[-S.r, S.shoulder - 5], [S.r, S.shoulder - 5]], { w: 0.8 });
  g.shape([[-H.neckR, H.y + H.neckY], [H.neckR, H.y + H.neckY], [H.neckR + 3, H.y - 34], [-H.neckR - 3, H.y - 34]], { f: 'paint' });
};
/** Raised letters on the flange, as polygons. */
export const LETTER = { H: [[-4, -5], [-1.6, -5], [-1.6, -1.1], [1.6, -1.1], [1.6, -5], [4, -5], [4, 5], [1.6, 5], [1.6, 1.1], [-1.6, 1.1], [-1.6, 5], [-4, 5]], L: [[-3, -5], [3.4, -5], [3.4, -2.6], [-0.6, -2.6], [-0.6, 5], [-3, 5]] };
const letter = (g, c, x, y) => g.shape(LETTER[c].map(([a, b]) => [x + a, y + b]), { f: c === 'H' ? 'high' : 'low', w: 0.8, sil: false });
const foot = (g) => { g.shape([[P.od / 2, D.base.t], [62, D.base.t], [62, D.base.t + 5], [P.od / 2 + 5, D.base.t + 46], [P.od / 2, D.base.t + 46]], { f: 'galv' }); g.rect(49, D.base.t, 61, D.base.t + 15, { f: 'dark' }, 1); g.rect(45, D.base.t, 65, D.base.t + 9, { f: 'dark' }, 1); };

export default defineSheet({
  id: 'pt', title: '差壓／壓力傳送器（共平面法蘭＋三閥組）', sub: '2 吋管架安裝　·　傳送器本體高 181 mm　·　製程接口中心距 54 mm　·　氣體流量用：傳送器高於取壓口，導壓管向下 1:12', unit: 'mm', grid: 20, layout: 'tall',
  bounds: { x: [-140, 121], y: [0, H.y + H.cover + 2.2], z: [-164, 101] },
  palette: [
    { key: 'paint', name: '表頭鑄鋁 藍漆', hex: '#24598f' }, { key: 'steel', name: '316 不鏽鋼 車削面', hex: '#c6ccd0' }, { key: 'steel2', name: '六角件', hex: '#a9b2b8' }, { key: 'man', name: '三閥組本體', hex: '#b4bcc0' }, { key: 'flange', name: '共平面法蘭 鑄件', hex: '#9ea8ae' },
    { key: 'dark', name: '螺栓（合金鋼）', hex: '#4a5157' }, { key: 'galv', name: '管架與支架 鍍鋅', hex: '#8f999c' }, { key: 'low', name: '低壓側 L／隔離閥帽', hex: '#2c7fb8' }, { key: 'high', name: '高壓側 H', hex: '#c8502f' }, { key: 'eq', name: '平衡閥帽', hex: '#3f9a57' }, { key: 'lcd', name: '液晶面板', hex: '#b9c7ad' }, { key: 'black', name: '電纜／橡膠', hex: '#1f2326' },
  ],
  notes: ['一眼認得：雙艙表頭、細腰的不鏽鋼感測模組、寬扁的共平面法蘭', '四支 7/16 螺栓由三閥組底面一路鎖進感測模組底板', '流道全在 z = 0 平面：剖開就看到導壓管→閥座→法蘭→隔離膜片', '隔離膜片中心距 33，製程接口 54：法蘭內的流道是斜的', '表頭可繞頸部轉向；剖面圖先轉 90° 再切', '左高壓 H、右低壓 L；導壓管向取壓口下斜 1:12'],
  views: {
    front(g) {
      const B = D.base, W = D.bracket;
      g.rect(-P.od / 2, B.t, P.od / 2, P.y1, { f: 'galv' }); g.rect(-P.od / 2 - 1.5, P.y1 - 9, P.od / 2 + 1.5, P.y1 + 4, { f: 'black' }, 4); g.mirror(foot); g.rect(-B.w / 2, 0, B.w / 2, B.t, { f: 'galv' }, 1.5);
      g.rect(-W.w / 2, W.y[2], W.w / 2, W.y[1] + 4, { f: 'galv' }, 5); g.mirror(() => { g.circle(35.2, W.u, 9.6, { f: 'dark' }); g.circle(35.2, W.u, 4.8, { f: 'steel2' }); });
      for (const i of [1, 0]) { const q = leg(i); g.line(q, { f: 'steel', s: '#5d676d', t: 13.6 }); g.line(q, { f: 'steel', s: 'steel', t: 11.6, sil: false }); g.line(q.map(([x, y]) => [x, y + 2.2]), { s: '#eef1f2', w: 1.4 }); fitting(g, i ? 27 : -27); }
      g.rect(-122, 18, -104, 80, { f: 'black' }, 4); g.circle(-113, 46, 3.6, { f: 'steel2' });
      for (const k of [-1, 1]) g.at(k * M.w / 2, M.axis, { flip: k < 0 }, () => { stem(g, V.travel, V.bar / 2 * Math.cos(V.turns[k < 0 ? 0 : 1] * deg), 'low'); bonnet(g); });
      for (const k of [-1, 1]) boltHead(g, k * 27, M.y0);
      stack(g, M.w);
      for (const k of [-1, 1]) g.at(k * F.w / 2, F.vent, { flip: k < 0 }, () => { vent(g); g.rect(16.5, -13, 20.5, -4, { f: 'steel' }, 1); });
      letter(g, 'H', -27, F.vent); letter(g, 'L', 27, F.vent); g.rect(-13, F.y0 + 5, 13, F.y1 - 5, { s: '#7b868c', w: 0.9 }, 3);
      handle(g, 0, M.axis, V.turns[2], 'eq');
      const by = H.y + H.boss.y; g.rect(-H.boss.x, by - H.boss.r, H.boss.x, by + H.boss.r, { f: 'paint' }, 3);
      g.rect(-H.boss.x - 3, by - 13.6, -H.boss.x, by + 13.6, { f: 'steel' }, 1); g.rect(-H.boss.x - 11, by - 8.8, -H.boss.x - 3, by + 8.8, { f: 'steel2' }, 1);
      g.curve(D.cable.map(([a, b]) => [a, by + b]), { f: 'black', s: 'black', t: 9 }); g.rect(H.boss.x, by - 15, H.boss.x + 9, by + 15, { f: 'steel2' }, 1.2); g.rect(H.boss.x + 9, by - 12, H.boss.x + 12, by + 12, { f: 'steel' }); g.rect(H.boss.x + 12, by - 14.4, H.boss.x + 25, by + 14.4, { f: 'steel2' }, 1.5); g.shape([[77, by - 11], [83, by - 6], [83, by + 6], [77, by + 11]], { f: 'steel' });
      g.shape(rim(H.cover).map(([a, b]) => [a, H.y + b]), { f: 'paint', w: 1.8 }); g.circle(0, H.y, 39, { s: '#5f8dbd', w: 1 }); g.circle(0, H.y, 29.5, { f: 'black' }); g.circle(0, H.y, 27.5, { f: '#2b3135', w: 0.8 });
      g.rect(-20, H.y - 11, 20, H.y + 13, { f: 'lcd', w: 0.8, sil: false }, 2); for (const x of [-14.5, -5.5, 5, 14]) g.rect(x - 3, H.y - 1, x + 3, H.y + 9, { s: '#1b231b', w: 2.2 }, 1); g.rect(-17, H.y - 8.6, 17, H.y - 5.6, { s: '#1b231b', w: 0.8 }); g.rect(-17, H.y - 8.6, 0, H.y - 5.6, { f: '#1b231b', s: 'none', sil: false });
      const T = D.tag; g.curve([[T.x - 14, T.y + 8], [T.x + 2, T.y + 26], [-49, by - 15]], { s: '#5d676d', w: 1.6 }); g.curve([[T.x + 14, T.y + 8], [T.x + 10, T.y + 24], [-46, by - 16]], { s: '#5d676d', w: 1.6 }); g.rect(T.x - T.w / 2, T.y - T.h / 2, T.x + T.w / 2, T.y + T.h / 2, { f: 'steel' }, 3); for (const [y, w] of [[2, 19], [-5, 15]]) g.line([[T.x - w, T.y + y], [T.x + w, T.y + y]], { s: '#3a4248', w: 2 });
      g.dim([-27, 100], [27, 100], '54', 0).dim([-116.9, -6], [116.9, -6], '兩側閥桿全開 234', -16).dim([134, F.y0], [134, H.y + 43.5], '181', 0).dim([-H.boss.x, H.y + 48], [H.boss.x, H.y + 48], '104', 8);
      g.note([-90, 74], [-104, 104], '導壓管 1/2" OD').note([-62, F.vent + 4], [-96, F.vent + 14], '排放閥').note([12, S.shoulder - 12], [66, S.shoulder - 4], '感測模組').note([36, F.y0 + 8], [80, F.y0 + 24], '共平面法蘭').note([34, M.y0 + 8], [66, M.y0 - 18], '三閥組');
    },
    side(g) { // h = z, front to the right; the high side faces us
      const B = D.base, W = D.bracket, zf = P.z + P.od / 2, zb = -M.d / 2;
      g.rect(P.z - B.w / 2, 0, P.z + B.w / 2, B.t, { f: 'galv' }, 1.5); for (const k of [-1, 1]) g.at(P.z, 0, { flip: k < 0 }, () => foot(g));
      g.rect(P.z - P.od / 2, B.t, P.z + P.od / 2, P.y1, { f: 'galv' }); g.rect(P.z - P.od / 2 - 1.5, P.y1 - 9, P.z + P.od / 2 + 1.5, P.y1 + 4, { f: 'black' }, 4);
      g.rect(P.z - P.od / 2 - 9.6, W.u - 4.8, zf + 26, W.u + 4.8, { f: 'steel2' }, 4.5); g.rect(zf + 5.2, W.u - 9.6, zf + 14, W.u + 9.6, { f: 'dark' }, 1);
      g.shape([[zb - W.t, W.y[0]], [zb, W.y[0]], [zb, W.y[1]], [zf + W.t, W.y[1]], [zf + W.t, W.y[2]], [zf, W.y[2]], [zf, W.y[1] + W.t], [zb - W.t, W.y[1] + W.t]], { f: 'galv' }); g.rect(zb - W.t - 7, M.axis - 14, zb - W.t, M.axis + 2, { f: 'dark' }, 1);
      const end = (i) => leg(i).at(-1)[1]; g.rect(-6.35, end(1), 6.35, M.y0 - 30, { f: 'steel' }); fitting(g, 0); g.rect(-11, 18, 11, 80, { f: 'black' }, 3);
      for (const i of [1, 0]) { g.circle(0, end(i), 6.4, { f: 'steel' }); g.circle(0, end(i), 4.7, { f: i ? 'low' : 'high' }); }
      for (const k of [-1, 1]) boltHead(g, k * 20.65, M.y0);
      g.at(M.d / 2, M.axis, {}, () => { stem(g, 0, V.bar / 2 * Math.sin(V.turns[2] * deg) + 1, 'eq'); bonnet(g); });
      stack(g, M.d); g.circle(0, F.vent, 10.4, { f: 'steel2' }); g.circle(0, F.vent, 6, { f: 'steel' }); g.rect(-2, F.vent - 13, 2, F.vent - 4, { f: 'steel' }, 1);
      handle(g, 0, M.axis, 90 - V.turns[0], 'low');
      const y = H.y, R = H.cover + 2.2, cover = (z0, z1, front) => { g.rect(z0, y - R, z1, y + R, { f: 'paint', w: 1.6 }, 4); for (const a of [-67.5, -22.5, 22.5, 67.5]) { const v = Math.sin(a * deg) * H.cover; g.line([[z0 + (front ? 2 : 5), y + v], [z1 - (front ? 5 : 2), y + v]], { s: '#163a61', w: 1.2 }); } };
      g.rect(H.z0, y - H.r, H.z1, y + H.r, { f: 'paint' }); for (const [a, b] of [[H.z0, H.z0 + 8], [H.z1 - 8, H.z1]]) g.rect(a, y - H.collar, b, y + H.collar, { f: 'paint' }, 2);
      cover(H.rear, H.z0, false); cover(H.z1, H.front, true); g.rect(-24, y + H.r - 0.5, 20, y + H.r + 1.2, { f: 'steel' });
      const [bz, by] = [H.boss.z, y + H.boss.y]; g.circle(bz, by, H.boss.r, { f: 'paint', w: 1.6 }); g.circle(bz, by, 13.6, { f: 'steel' }); g.shape(Array.from({ length: 6 }, (_, i) => [bz + 9.6 * Math.cos(i * 60 * deg), by + 9.6 * Math.sin(i * 60 * deg)]), { f: 'steel2' });
      const T = D.tag; g.rect(bz - 0.8, T.y - T.h / 2, bz + 0.8, T.y + T.h / 2, { f: 'steel' }); g.line([[bz, T.y + 8], [bz, by - 15]], { s: '#5d676d', w: 1.6 });
      g.dim([H.rear, y + 46], [H.front, y + 46], '108', 10).dim([P.z, 232], [0, 232], '89', 0).dim([-20.65, 108], [20.65, 108], '41.3', 0).dim([0, -6], [101, -6], '101', -14);
      g.note([-42, y + 8], [-84, y + 34], '接線側').note([48, y - 14], [78, y - 34], '顯示側').note([P.z - 22, 140], [P.z - 26, 206], '2" 管架 Ø60.3').note([-56, 60], [34, 34], 'Z 形支架');
    },
    top(g) { // v = -z, front down
      const B = D.base, z = -P.z; g.rect(-B.w / 2, z - B.w / 2, B.w / 2, z + B.w / 2, { f: 'galv' }, 6); for (const a of [-55, 55]) for (const b of [-55, 55]) { g.circle(a, z + b, 10, { f: 'dark' }); g.circle(a, z + b, 6, { f: 'steel2' }); }
      for (const a of [0, 90, 180, 270]) g.at(0, z, { rot: a }, () => g.rect(30, -3, 62, 3, { f: 'galv' }));
      g.path([['M', 35.2, z - 56], ['L', 35.2, z], ['C', 35.2, z + 47, -35.2, z + 47, -35.2, z], ['L', -35.2, z - 56]], { s: 'steel2', t: 9.6 }); g.circle(0, z, P.od / 2 + 1.5, { f: 'black' }); g.circle(0, z, 22, { s: '#4b5458', w: 1 });
      g.rect(-D.bracket.w / 2, 32.5, D.bracket.w / 2, 59, { f: 'galv' }, 2);
      g.line([[27, 0], [D.tube.end, 0]], { f: 'steel', s: '#5d676d', t: 13 }); g.line([[27, 0], [D.tube.end, 0]], { s: 'steel', t: 11.4, sil: false }); g.rect(-122, -11, -104, 11, { f: 'black' }, 3); g.circle(-113, 0, 3, { f: 'steel2' });
      for (const k of [-1, 1]) g.at(k * M.w / 2, 0, { flip: k < 0 }, () => { stem(g, V.travel, V.bar / 2 * Math.sin(Math.abs(V.turns[k < 0 ? 0 : 1]) * deg) + 2, 'low'); bonnet(g); });
      g.at(0, -M.d / 2, { rot: -90 }, () => { stem(g, 0, V.bar / 2 * Math.cos(V.turns[2] * deg) + 1, 'eq'); bonnet(g); });
      for (const k of [-1, 1]) g.at(k * F.w / 2, 0, { flip: k < 0 }, () => vent(g));
      g.rect(-M.w / 2, -M.d / 2, M.w / 2, M.d / 2, { f: 'steel' }, 8); for (const a of [-27, 27]) for (const b of [-20.65, 20.65]) g.circle(a, b, 5.6, { f: 'dark' });
      const b = -H.boss.z; g.rect(-H.boss.x, b - H.boss.r, H.boss.x, b + H.boss.r, { f: 'paint' }, 3); g.rect(-H.boss.x - 3, b - 13.6, -H.boss.x, b + 13.6, { f: 'steel' }); g.rect(-H.boss.x - 11, b - 8.8, -H.boss.x - 3, b + 8.8, { f: 'steel2' }, 1);
      g.line([[83, b], [116, b]], { f: 'black', s: 'black', t: 9 }); g.rect(52, b - 15, 61, b + 15, { f: 'steel2' }, 1); g.rect(61, b - 12, 64, b + 12, { f: 'steel' }); g.rect(64, b - 14.4, 77, b + 14.4, { f: 'steel2' }, 1.5); g.shape([[77, b - 11], [83, b - 6], [83, b + 6], [77, b + 11]], { f: 'steel' });
      g.rect(D.tag.x - 26, b - 0.8, D.tag.x + 26, b + 0.8, { f: 'steel' });
      g.rect(-H.r, -H.z1, H.r, -H.z0, { f: 'paint' }); g.rect(-H.collar, -H.z1, H.collar, -H.z1 + 8, { f: 'paint' }, 1.5); g.rect(-H.collar, -H.z0 - 8, H.collar, -H.z0, { f: 'paint' }, 1.5);
      const R = H.cover + 2.2; g.rect(-R, -H.z0, R, -H.rear, { f: 'paint', w: 1.6 }, 4); g.rect(-R, -H.front, R, -H.z1, { f: 'paint', w: 1.6 }, 4); for (const a of [22.5, 67.5, 112.5, 157.5]) { const x = Math.cos(a * deg) * H.cover; g.line([[x, -H.front + 5], [x, -H.z1 - 2]], { s: '#163a61', w: 1.2 }); g.line([[x, -H.z0 + 2], [x, -H.rear - 4]], { s: '#163a61', w: 1.2 }); }
      g.rect(-25, -20, 25, 22, { f: 'steel' }, 2); for (const [y, w] of [[14, 18], [7, 14], [1, 16], [-5, 12], [-11, 17]]) g.line([[-w, y], [w, y]], { s: '#3a4248', w: 1.6 });
      g.note([D.tag.x, b], [-100, 62], '不鏽鋼掛牌').note([100, b], [104, 60], '電纜').note([0, -92], [34, -96], '平衡閥').note([-60, -4], [-100, -40], '隔離閥 H');
    },
  },
});
