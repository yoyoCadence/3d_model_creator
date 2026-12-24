// 孔板流量計組: three-view sheet. Pipe axis along x, flow towards +x, millimetres.
// The lower half of the front view is a broken-out section, so the drawing also carries the inside dimensions the model reads.
import { defineSheet } from '../../kit/sheet.js';

export const D = {
  axis: 185,                                                                                 // height of the pipe centre line
  pipe: { od: 114.3, id: 102.26, end: 250, paint: 124 },                                     // NPS 4 Sch 40; paint starts clear of the weld
  flange: { od: 254, t: 38.1, rf: 157.2, rise: 2, hub: 146, len: 91.9, bc: 200.2, n: 8, hole: 22.4 }, // B16.36 class 300 WN; thicker than B16.5 (31.8)
  stud: { d: 19.05, len: 135, af: 31.8, pitch: 2.54 },
  plate: { t: 3.2, od: 181, edge: 1.6, width: 25.4, tip: 192, turn: 45, drainR: 48, drain: 2.4 },
  // the four plates: concentric x 2, eccentric, segmental (same open area as beta 0.6). seg: circle the opening is cut from
  bores: [{ kind: 'con', d: 61.36, beta: 0.6 }, { kind: 'con', d: 40.9, beta: 0.4 }, { kind: 'ecc', d: 61.36, beta: 0.6 }, { kind: 'seg', beta: 0.6, h: 40.2 }], inner: 100.2,
  gasket: { t: 3.3, od: 181, windOut: 149.4, windIn: 127, id: 106.4 },                       // spiral wound with outer and inner ring, compressed
  tap: { bore: 12.7, mouth: 21.3, x: 27 },                                                   // tap centre from the middle of the plate = 25.4 from its face
  jack: { d: 19.05, af: 28.6, tip: 8, out: 96, head: 13 },                                   // from the middle of the plate: tip and end of the head
  nipple: { od: 21.3, id: 13.9, from: 113.6, to: 189.8 },                                    // 1/2 Sch 80, 3 in long (radius from the pipe axis)
  valve: { y: 215.8, half: 39.5, stem: 157, wheel: 128, wheelR: 50, port: 10.5, lift: 17 },  // 1/2 class 800 gate valve, OS&Y; y from the pipe axis
  tube: { od: 12.7, from: 288, to: 320 },                                                    // 1/2 in tubing, root valve to gauge
  gauge: { y0: 320, y1: 352, w: 92, d: 40, y: 406, r: 52, z0: -6, z1: 30, max: 25 },         // differential gauge with an equalising valve in its block; max in kPa
  saddle: { x: 198, w: 56, foot: 150, liner: 3, cradle: 6, arc: 62 },
  rail: { z: 60, s: 30, y: 8, x: 238 },
  rack: { x: 190, y: 134.5, z: -94, step: -11, fan: [-33, -11, 11, 33], comb: 40 },          // spare plates stand behind the pipe, handles fanned out
};

// ------------------------------------------------------------------ profiles shared with the model
const F = D.flange, P = D.plate, G = D.gasket, V = D.valve, T = D.tube, U = D.gauge, R = D.rack;
export const faceX = P.t / 2 + G.t;                                                          // flange raised face from the middle of the plate
export const backX = faceX + F.t, hubEnd = faceX + F.len;
const bevel = ((D.pipe.od - D.pipe.id) / 2 - 1.6) * Math.tan(37.5 * Math.PI / 180);
export const WELD = { gap: 2.4, land: 1.6, bevel };
/** Outside of the hub: [radius, distance from the raised face], from the flange back to the weld bevel. */
export const hubLine = () => { const h = F.hub / 2, o = D.pipe.od / 2, L = F.len; return [[h + 4, F.t], [h + 1.4, F.t + 1.2], [h, F.t + 4.5], [h - 5.2, F.t + 18], [o + 3, L - 21], [o + 0.6, L - 15], [o, L - 11], [o, L - bevel]]; };
/** Opening of plate k as [z, y] in the installed position (bottom = -y). grow > 0: the bevelled downstream side. */
export function opening(k, grow = 0, n = 96) {
  const b = D.bores[k], r0 = D.inner / 2;
  if (b.kind !== 'seg') { const r = b.d / 2 + grow, c = b.kind === 'ecc' ? b.d / 2 - r0 : 0; return Array.from({ length: n }, (_, i) => [r * Math.cos(i / n * 2 * Math.PI), c + r * Math.sin(i / n * 2 * Math.PI)]); }
  const top = -r0 + b.h + grow, a = Math.acos(-top / r0), m = n - 24; // arc along the bottom, then the straight edge
  return [...Array.from({ length: m }, (_, i) => { const q = -Math.PI / 2 - a + 2 * a * i / (m - 1); return [r0 * Math.cos(q), r0 * Math.sin(q)]; }), ...Array.from({ length: 24 }, (_, i) => [r0 * Math.sin(a) * (1 - 2 * (i + 1) / 25), top])];
}

// ------------------------------------------------------------------ drawing helpers
const A = D.axis, RAD = Math.PI / 180, NO = { sil: false }, ring = (r, n = 40, a0 = 0, a1 = Math.PI * 2, cx = 0, cy = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
const hex = (af, cx, cy, a0 = 0) => Array.from({ length: 6 }, (_, i) => [cx + af / Math.sqrt(3) * Math.cos(a0 + i * Math.PI / 3), cy + af / Math.sqrt(3) * Math.sin(a0 + i * Math.PI / 3)]);
/** 45 degree hatching clipped to a polygon. */
function hatch(g, poly, gap = 4, k = 1, s = '#4d5a66') {
  const c = poly.map(([x, y]) => y - k * x), lo = Math.ceil(Math.min(...c) / gap), hi = Math.floor(Math.max(...c) / gap);
  for (let i = lo; i <= hi; i++) { const q = i * gap + 0.013, xs = []; poly.forEach(([x0, y0], j) => { const [x1, y1] = poly[(j + 1) % poly.length], a = y0 - k * x0 - q, b = y1 - k * x1 - q; if (a * b < 0) xs.push(x0 + (x1 - x0) * a / (a - b)); }); xs.sort((a, b) => a - b); for (let j = 0; j + 1 < xs.length; j += 2) g.line([[xs[j], k * xs[j] + q], [xs[j + 1], k * xs[j + 1] + q]], { s, w: 0.7 }); }
}

// a spare plate face on, in the rack
function rackPlate(g, k) {
  g.at(R.x, R.y, { rot: -R.fan[k] }, () => { g.shape([[-P.width / 2, 80], [P.width / 2, 80], [P.width / 2, P.tip - 3], [P.width / 2 - 3, P.tip], [-P.width / 2 + 3, P.tip], [-P.width / 2, P.tip - 3]], { f: 'tube' }); g.circle(0, P.tip - 9, 3.6, { f: '#8a949c', w: 0.9, ...NO }); for (const [x, w] of [[-6, 40], [0, 46], [6, 30]]) g.line([[x, P.tip - 18], [x, P.tip - 18 - w]], { s: '#59636b', w: 1.6 }); });
  g.circle(R.x, R.y, P.od / 2, { f: 'tube' }); g.at(R.x, R.y, { rot: -R.fan[k] - 45 }, () => g.shape(opening(k).map(([z, y]) => [z, y]), { f: '#7c868e', w: 1.2, ...NO }));
}
// one side of the front view, drawn for +x and mirrored for -x
function sideUpper(g) {
  const o = D.pipe.od / 2, n = D.stud.af / Math.sqrt(3);
  g.rect(hubEnd - 1, A - o, D.pipe.end, A + o, { f: 'forged' }); g.rect(D.pipe.paint, A - o, D.pipe.end, A + o, { f: 'yellow' }); g.line([[D.pipe.end - 1.5, A - o], [D.pipe.end - 1.5, A + o]], { w: 0.8 });
  g.shape([...hubLine().map(([r, u]) => [faceX + u, A + r]), ...hubLine().reverse().map(([r, u]) => [faceX + u, A - r])], { f: 'forged' });
  for (const y of [11, 26, 41, 54]) g.line([[backX + 6, A + y * F.hub / D.pipe.od], [hubEnd - 6, A + y]], { s: '#7d868d', w: 0.6 });
  g.shape([[faceX, A - F.rf / 2], [faceX, A + F.rf / 2], [faceX + 2, A + F.rf / 2], [faceX + 2, A + F.od / 2 - 1.2], [faceX + 3.2, A + F.od / 2], [backX - 1.2, A + F.od / 2], [backX, A + F.od / 2 - 1.2], [backX, A - F.od / 2 + 1.2], [backX - 1.2, A - F.od / 2], [faceX + 3.2, A - F.od / 2], [faceX + 2, A - F.od / 2 + 1.2], [faceX + 2, A - F.rf / 2]], { f: 'steel' });
  g.line([[faceX + 4, A + F.od / 2 - 7], [backX - 1, A + F.od / 2 - 7]], { s: '#8d979f', w: 0.6 });
  for (const deg of [22.5, 67.5, 112.5, 157.5]) { const y = A + F.bc / 2 * Math.cos(deg * RAD); g.rect(0, y - D.stud.d / 2, faceX + 2, y + D.stud.d / 2, { f: 'bolt' }); g.rect(backX + 19, y - D.stud.d / 2, D.stud.len / 2, y + D.stud.d / 2, { f: 'bolt' }, 1.5); g.rect(backX, y - n, backX + 19, y + n, { f: 'bolt' }, 2.5); for (const k of [-0.5, 0.5]) g.line([[backX + 1, y + k * n], [backX + 18, y + k * n]], { s: '#7b8085', w: 0.8 }); }
  g.rect(hubEnd - bevel - 1.5, A - o - 1.6, hubEnd + WELD.gap + bevel + 1.5, A + o + 1.6, { f: 'steel' }, 2.5);
  for (let i = -9; i <= 9; i++) g.curve([[hubEnd - 4, A + i * 6 - 1.5], [hubEnd + 1.2, A + i * 6 + 1.5], [hubEnd + 6, A + i * 6 - 1.5]], { s: '#7d868d', w: 0.7 });
}
function valveFront(g) {
  const x = D.tap.x, y = A + V.y, h = V.half, c = (s) => x + s;
  g.rect(c(-10.65), A + 126, c(10.65), y - h + 2, { f: 'forged' }); for (let i = 0; i < 5; i++) g.line([[c(-10.6), y - h - 2 - i * 1.8], [c(10.6), y - h - 1.2 - i * 1.8]], { s: '#454c52', w: 0.7 });
  // forged body: two round ends, a waist, the bonnet joint
  g.shape([[c(-17), y - 24], [c(-15.5), y - 14], [c(-15.5), y + 14], [c(-17), y + 24], [c(17), y + 24], [c(19), y + 17], [c(33), y + 15], [c(33), y - 15], [c(19), y - 17], [c(17), y - 24]], { f: 'forged' });
  for (const k of [-1, 1]) g.rect(c(-19), y + k * h, c(19), y + k * (h - 16), { f: 'forged' }, 3);
  g.rect(c(33), y - 26, c(43), y + 26, { f: 'forged' }, 3); g.rect(c(44), y - 26, c(53), y + 26, { f: 'forged' }, 3); g.rect(c(43), y - 21, c(44), y + 21, { f: 'graphite' });
  for (const k of [-18, 18]) g.rect(c(53), y + k - 7, c(59), y + k + 7, { f: 'bolt' }, 1.5);
  // yoke, gland, stem, wheel
  g.shape([[c(53), y - 13], [c(70), y - 12], [c(70), y + 12], [c(53), y + 13]], { f: 'forged' });
  for (const k of [-1, 1]) g.shape([[c(53), y + k * 13], [c(62), y + k * 20], [c(106), y + k * 17], [c(112), y + k * 11], [c(119), y + k * 11], [c(119), y + k * 6], [c(108), y + k * 7], [c(102), y + k * 12], [c(64), y + k * 14], [c(60), y + k * 8]], { f: 'forged' });
  g.rect(c(74), y - 13, c(79), y + 13, { f: 'steel' }, 1.5); g.rect(c(70), y - 7, c(74), y + 7, { f: 'steel' });
  g.rect(c(70), y - 4.75, c(V.stem), y + 4.75, { f: 'steel' }, 1); for (let s = 100; s < V.stem - 1; s += 2.6) g.line([[c(s), y - 4.7], [c(s + 1.3), y + 4.7]], { s: '#79838b', w: 0.6 });
  g.rect(c(V.wheel - 9), y - 10, c(V.wheel + 6), y + 10, { f: 'wheel' }, 2);
  for (const k of [-1, 1]) g.shape([[c(V.wheel - 3), y + k * 8], [c(V.wheel + 3), y + k * 8], [c(V.wheel + 3), y + k * 44], [c(V.wheel - 3), y + k * 44]], { f: 'wheel' });
  for (const k of [-1, 1]) g.rect(c(V.wheel - 5.5), y + k * V.wheelR, c(V.wheel + 5.5), y + k * (V.wheelR - 10), { f: 'wheel' }, 4.5);
  g.rect(c(V.wheel + 6), y - 9, c(V.wheel + 12), y + 9, { f: 'bolt' }, 1.5);
}
const fitting = (g, x, y) => { for (const [a, b, r] of [[1, 10, 12.8], [12, 29, 12.8], [29, 33, 8.5]]) { g.rect(x - r, y + a, x + r, y + b, { f: 'tube' }, 1.5); if (r > 10) for (const k of [-0.5, 0.5]) g.line([[x + k * r, y + a + 1], [x + k * r, y + b - 1]], { s: '#8d979f', w: 0.8 }); } };
function gaugeFront(g) {
  g.mirror(() => { const x = D.tap.x; g.rect(x - 6.35, A + V.y + V.half + 20, x + 6.35, A + U.y0, { f: 'tube' }); fitting(g, x, A + V.y + V.half); g.rect(x - 12.8, A + U.y0 - 14, x + 12.8, A + U.y0, { f: 'tube' }, 1.5); });
  g.rect(-U.w / 2, A + U.y0, U.w / 2, A + U.y1, { f: 'steel' }, 2.5); g.rect(-13, A + U.y1, 13, A + U.y1 + 6, { f: 'steel' });
  g.circle(0, A + U.y, U.r, { f: 'wheel', w: 1.6 }); g.circle(0, A + U.y, U.r - 4, { f: '#f3f1ea', w: 1, ...NO });
  for (let i = 0; i <= 30; i++) { const a = (225 - 270 * i / 30) * RAD, r0 = U.r - 8, r1 = r0 - (i % 5 ? 3 : 6); g.line([[r0 * Math.cos(a), A + U.y + r0 * Math.sin(a)], [r1 * Math.cos(a), A + U.y + r1 * Math.sin(a)]], { s: '#1d2328', w: i % 5 ? 0.8 : 1.6 }); }
  const q = 225 * RAD; g.line([[-10 * Math.cos(q), A + U.y - 10 * Math.sin(q)], [38 * Math.cos(q), A + U.y + 38 * Math.sin(q)]], { s: '#b3402a', w: 2.4 }); g.circle(0, A + U.y, 4, { f: 'wheel', ...NO });
  g.circle(0, A + 336, 9, { f: 'tube', w: 1, ...NO }); g.rect(-22, A + 333.4, 22, A + 338.6, { f: 'wheel', w: 1, ...NO }, 2.5);
}
function saddleFront(g) {
  const S = D.saddle, x = S.x, o = D.pipe.od / 2, r = o + S.liner + S.cradle, low = A - r * Math.cos(S.arc * RAD), y0 = D.rail.y + D.rail.s;
  g.rect(x - S.w / 2, y0, x + S.w / 2, y0 + 10, { f: 'stand' }, 1); g.rect(x - S.w / 2 + 4, y0 + 10, x + S.w / 2 - 4, A - r + 4, { f: 'stand' }); g.rect(x - 5, y0 + 10, x + 5, A - r + 2, { s: '#1d2328', w: 0.9 });
  g.rect(x - S.w / 2, A - r, x + S.w / 2, low, { f: 'stand' }); g.rect(x - S.w / 2, low - 4, x + S.w / 2, low + 4, { f: 'stand' }, 1);
  g.rect(x - 5, low - 17, x + 5, A + 10, { f: 'bolt' }); g.path([['M', x - 5, A + 10], ['L', x - 5, A + o + 5], ['Q', x, A + o + 13, x + 5, A + o + 5], ['L', x + 5, A + 10], ['Z']], { f: 'bolt' });
  for (const [a, b] of [[low + 4.5, low + 12], [low - 12, low - 4.5]]) g.rect(x - 9.5, a, x + 9.5, b, { f: 'bolt' }, 1.5);
}

export default defineSheet({
  id: 'fe', title: '孔板流量計組（法蘭取壓）', sub: 'NPS 4　Class 300　Sch 40　·　同心直角孔板 d 61.36　β 0.600　·　取壓孔距板面 25.4 mm　·　流向由左至右', unit: 'mm', grid: 50, layout: 'tall',
  bounds: { x: [-250, 304], y: [0, 643], z: [-137, 145] },
  palette: [
    { key: 'steel', name: '法蘭加工面 A105', hex: '#c3cad0' }, { key: 'forged', name: '鍛造面、根部閥', hex: '#8a939b' }, { key: 'tube', name: '孔板、導壓管 316', hex: '#dde3e6' }, { key: 'yellow', name: '氣體管線 黃漆', hex: '#dba823' },
    { key: 'bolt', name: '螺柱與螺帽 B7／2H', hex: '#565b60' }, { key: 'wheel', name: '手輪、表殼', hex: '#30363c' }, { key: 'stand', name: '管鞍與滑軌', hex: '#454d55' }, { key: 'green', name: '墊片定位環（316 色碼）', hex: '#2f8f5b' }, { key: 'graphite', name: '石墨填料、襯墊', hex: '#26282b' },
  ],
  notes: ['主角是中間那條 3.2 mm 的縫：兩片綠環夾一片孔板', '孔板手柄 45° 朝上，刻字面朝上游', '氣體：取壓孔朝上，排液孔在板的最低點', '取壓中心距 3.2＋2×25.4＝54 mm', '頂絲與取壓孔相差 90°，上下游法蘭各一支', '備用孔板插在管後的架上，手柄扇形排開', '加工面、鍛造面、漆面三種金屬要分得出來'],
  views: {
    front(g) {
      g.rect(-D.rail.x, D.rail.y, D.rail.x, D.rail.y + D.rail.s, { f: 'stand' }, 2); g.mirror(() => { for (const x of [D.rail.x - 30, 70]) g.rect(x - 14, 0, x + 14, D.rail.y, { f: 'graphite' }, 2); });
      for (const k of [-1, 1]) g.rect(R.x + k * R.comb - 4, 12, R.x + k * R.comb + 4, 76, { f: 'stand' }); for (const k of [3, 2, 1]) rackPlate(g, k);
      g.rect(-46, D.rail.y + 3, 46, D.rail.y + D.rail.s - 3, { f: 'tube', ...NO }, 1); for (const [y, w] of [[31, 30], [24, 36], [17, 33]]) g.line([[-w, y - 1], [w, y - 1]], { s: '#59636b', w: 1.6 });
      g.mirror(() => { sideUpper(g); saddleFront(g); valveFront(g); }); gaugeFront(g);
      // jack screw of the upstream flange, on the near side
      const j = D.jack; g.rect(-j.out + j.head, A - j.d / 2, -backX, A + j.d / 2, { f: 'bolt', ...NO }); g.rect(-j.out, A - 16, -j.out + j.head, A + 16, { f: 'bolt', ...NO }, 2); g.rect(-backX - 12, A - 16, -backX, A + 16, { f: 'bolt', ...NO }, 2); for (const k of [-8, 8]) { g.line([[-j.out + 1, A + k], [-j.out + 12, A + k]], { s: '#7b8085', w: 0.8 }); g.line([[-backX - 11, A + k], [-backX - 1, A + k]], { s: '#7b8085', w: 0.8 }); }
      // the joint: gaskets and plate
      g.rect(-P.t / 2, A - P.od / 2, P.t / 2, A + (P.tip + P.width / 2) * Math.SQRT1_2, { f: 'tube' }, 0.5); g.mirror(() => g.rect(P.t / 2, A - G.od / 2, faceX, A + G.od / 2, { f: 'green', w: 0.8 }));

      // broken-out section below the centre line
      const w = 118, cut = [[w, A], [w + 4, A - 12], [w - 3, A - 26], [w + 3, A - 42], [w - 1, A - 58.6]], i = D.pipe.id / 2, o = D.pipe.od / 2, lowHub = hubLine().map(([r, u]) => [faceX + u, A - r]), b = D.bores[0].d / 2;
      g.shape([...cut.slice(0, 4), [w, A - i], [-w, A - i], ...cut.slice(0, 4).reverse().map(([x, y]) => [-x, y])], { f: '#f7f5ee', s: 'none', ...NO });
      g.mirror((_, side) => {
        const fl = [[faceX, A - i], [hubEnd, A - i], [hubEnd, A - i - WELD.land], ...lowHub.slice().reverse(), [backX, A - F.od / 2 + 1.2], [backX - 1.2, A - F.od / 2], [faceX + 3.2, A - F.od / 2], [faceX + 2, A - F.od / 2 + 1.2], [faceX + 2, A - F.rf / 2], [faceX, A - F.rf / 2]];
        g.shape(fl, { f: '#e3e8ec', w: 1.8, ...NO }); hatch(g, fl, 5, side);
        const pw = [[hubEnd + WELD.gap, A - i], [w, A - i], [w - 2, A - o], [hubEnd + WELD.gap + bevel, A - o], [hubEnd + WELD.gap, A - i - 1.6]]; g.shape(pw, { f: '#f1dfae', w: 1.4, ...NO }); hatch(g, pw, 4, -side);
        g.shape([[hubEnd, A - i], [hubEnd + WELD.gap, A - i], [hubEnd + WELD.gap, A - i - 1.6], [hubEnd + WELD.gap + bevel + 1, A - o], [hubEnd + 1.2, A - o - 1.7], [hubEnd - bevel - 1, A - o], [hubEnd, A - i - 1.6]], { f: '#59636b', w: 1, ...NO });
        // tap: drilled 12.7, tapped 1/2 NPT, hex plug
        const x = D.tap.x; g.rect(x - 6.35, A - i, x + 6.35, A - 104, { f: '#f7f5ee', w: 1.3, ...NO }); g.shape([[x - 9.1, A - 104], [x + 9.1, A - 104], [x + 10.65, A - 127], [x - 10.65, A - 127]], { f: '#f7f5ee', w: 1.3, ...NO });
        const pl = [[x - 9.9, A - 111], [x + 9.9, A - 111], [x + 10.6, A - 128], [x + 11, A - 128], [x + 11, A - 139], [x - 11, A - 139], [x - 11, A - 128], [x - 10.6, A - 128]]; g.shape(pl, { f: 'bolt', w: 1.2 }); hatch(g, pl, 3, side, '#aab3ba'); g.line([[x, A], [x, A - 147]], { s: '#b3402a', w: 0.7, dash: '9 3 2 3' });
        g.rect(P.t / 2, A - G.od / 2, faceX, A - G.windOut / 2, { f: 'green', w: 0.9, ...NO }); g.rect(P.t / 2, A - G.windOut / 2, faceX, A - G.windIn / 2, { f: 'graphite', w: 0.9, ...NO }); g.rect(P.t / 2, A - G.windIn / 2, faceX, A - G.id / 2, { f: '#8b959c', w: 0.9, ...NO });
      });
      // the plate: square edge upstream, 45 degree bevel downstream
      g.shape([[-P.t / 2, A - b], [-P.t / 2 + P.edge, A - b], [P.t / 2, A - b - (P.t - P.edge)], [P.t / 2, A - P.od / 2], [-P.t / 2, A - P.od / 2]], { f: '#2d5f86', w: 1.2, ...NO }); g.shape([[-P.t / 2, A], [P.t / 2, A], [P.t / 2, A - b - 1.6], [-P.t / 2 + P.edge, A - b], [-P.t / 2, A - b]], { f: '#c9d9e4', w: 0.8, ...NO });
      // the jet: contraction to the vena contracta
      for (const f of [0.28, 0.6, 0.92]) g.curve([[-w, f * i], [-60, f * i * 0.97], [-26, f * i * 0.84], [-1.6, f * b], [20, f * 26], [56, f * 24.6], [w, f * 30]].map(([x, r]) => [x, A - r]), { s: '#2a86c4', w: 1.1 });
      g.mirror(() => g.curve(cut, { w: 1 })); g.line([[-262, A], [293, A]], { s: '#b3402a', w: 0.9, dash: '14 4 3 4' });
      g.shape([[-186, A + 22], [-150, A + 22], [-150, A + 16], [-134, A + 27], [-150, A + 38], [-150, A + 32], [-186, A + 32]], { f: '#1d2328', s: 'none', ...NO }); // flow arrow on the paint
      g.dim([-D.tap.x, A + 150], [D.tap.x, A + 150], '54', 0).dim([-250, 0], [250, 0], '500', -30).dim([-250, 0], [-250, A], '軸心高 185', 24).dim([-D.tap.x - V.stem, A], [-D.tap.x - V.stem, A + V.y], '215.8', 40).dim([faceX, A - 127], [backX, A - 127], '38.1', -20);
      g.note([-1, A + 142], [-100, A + 168], '孔板手柄').note([3, A + 86], [92, A + 104], '纏繞墊片').note([56, A - 20], [140, A - 96], '縮流斷面').note([-228, A + 40], [-206, A + 96], '上游直管 ≥ 42 D').note([-j.out + 5, A + 10], [-128, A + 78], '頂絲').note([46, A + U.y + 20], [96, A + U.y + 30], '差壓表 0–60 kPa').note([18, A + 336], [104, A + 326], '平衡閥').note([R.x + 100, R.y + 160], [226, 356], '備用孔板');
    },
    side(g) {
      const S = D.saddle, o = D.pipe.od / 2, r = o + S.liner + S.cradle, y0 = D.rail.y + D.rail.s, a = S.arc * RAD, low = A - r * Math.cos(a), ez = r * Math.sin(a), y = A + V.y;
      // rack and spare plates edge on, behind everything
      for (const k of [3, 2, 1]) { const z = R.z + R.step * k, q = R.fan[k] * RAD; g.rect(z - 1.6, R.y - P.od / 2, z + 1.6, R.y + P.tip * Math.cos(q) + P.width / 2 * Math.abs(Math.sin(q)), { f: 'tube', w: 1 }); }
      g.shape([[-74, 12], [-137, 12], [-137, 76], [-86, 76], [-86, 40], [-74, 40]], { f: 'stand' });
      // gauge, tube, root valve seen along the stem
      g.rect(-U.d / 2, A + U.y0, U.d / 2, A + U.y1, { f: 'steel' }, 2.5); g.rect(-13, A + U.y1, 13, A + U.y1 + 6, { f: 'steel' }); g.rect(U.z0, A + U.y - U.r, U.z1, A + U.y + U.r, { f: 'wheel' }, 4); g.rect(U.z1 - 9, A + U.y - U.r - 0.5, U.z1, A + U.y + U.r + 0.5, { f: 'tube', w: 1, ...NO }, 2);
      g.rect(U.d / 2, A + 327, U.d / 2 + 12, A + 345, { f: 'tube' }, 1); g.rect(U.d / 2 + 12, A + 332, U.d / 2 + 25, A + 340, { f: 'tube' }); g.circle(U.d / 2 + 25, A + 336, 3.4, { f: 'wheel' });
      g.rect(-6.35, A + 285, 6.35, A + 310, { f: 'tube' }); g.rect(-12.8, A + U.y0 - 14, 12.8, A + U.y0, { f: 'tube' }, 1.5);
      // flange, nuts, handle
      g.at(0, A, { rot: 45 }, () => { g.rect(80, -P.width / 2, P.tip, P.width / 2, { f: 'tube' }, 3); g.circle(P.tip - 9, 0, 3.6, { f: '#f4f3ee', w: 1, ...NO }); for (const [k, w] of [[6, 24], [0, 28], [-6, 17]]) g.line([[134, k], [134 + w * 1.5, k]], { s: '#4d5a66', w: 1.7 }); });
      g.circle(0, A, F.od / 2, { f: 'steel', w: 1.8 }); g.circle(0, A, F.od / 2 - 4, { s: '#9aa4ab', w: 0.7 }); g.circle(0, A, F.bc / 2, { s: '#b3402a', w: 0.7, dash: '9 3 2 3' });
      for (let k = 0; k < 8; k++) { const q = (22.5 + 45 * k) * RAD, z = F.bc / 2 * Math.sin(q), yy = A + F.bc / 2 * Math.cos(q); g.shape(hex(D.stud.af, z, yy, q), { f: 'bolt', ...NO }); g.circle(z, yy, D.stud.d / 2, { f: '#6a7076', w: 0.9, ...NO }); g.circle(z, yy, D.stud.d / 2 - 2, { s: '#8a9197', w: 0.6 }); }
      g.shape(hex(D.jack.af, F.bc / 2, A), { f: '#454a4f', ...NO }); g.circle(F.bc / 2, A, 11, { s: '#8a9197', w: 0.7 });
      g.circle(0, A, F.hub / 2 + 3, { f: 'forged', ...NO }); g.circle(0, A, o + 1.6, { f: 'steel', ...NO }); g.rect(-11, A - 139, 11, A - 125, { f: 'bolt' }, 1.5); g.rect(-10.65, A + 125, 10.65, A + 178, { f: 'forged' });
      // near saddle and U bolt
      for (const k of [-1, 1]) { g.rect(k * D.rail.z - 15, D.rail.y, k * D.rail.z + 15, y0, { f: 'stand' }, 2.5); g.rect(k * D.rail.z - 12, 0, k * D.rail.z + 12, D.rail.y, { f: 'graphite' }, 2); }
      g.rect(-S.foot / 2, y0, S.foot / 2, y0 + 10, { f: 'stand' }, 1); for (const k of [-1, 1]) g.rect(k * D.rail.z - 8, y0 + 10, k * D.rail.z + 8, y0 + 17, { f: 'bolt' }, 1.5);
      g.shape([[-46, y0 + 10], [46, y0 + 10], [40, y0 + 26], [40, y0 + 34], [ez, low], ...ring(r - S.cradle, 24, -Math.PI / 2 + a, -Math.PI / 2 - a, 0, A), [-ez, low], [-40, y0 + 34], [-40, y0 + 26]], { f: 'stand' });
      g.shape([...ring(r, 24, -Math.PI / 2 - a, -Math.PI / 2 + a, 0, A), ...ring(r - S.cradle, 24, -Math.PI / 2 + a, -Math.PI / 2 - a, 0, A)], { f: '#59636b' }); g.shape([...ring(r - S.cradle, 24, -Math.PI / 2 - a, -Math.PI / 2 + a, 0, A), ...ring(o, 24, -Math.PI / 2 + a, -Math.PI / 2 - a, 0, A)], { f: 'graphite', w: 0.8 });
      for (const k of [-1, 1]) { g.rect(k * (ez - 4), low - 4, k * 83, low + 4, { f: 'stand' }, 1); g.rect(k * 62.5 - 5, low - 17, k * 62.5 + 5, A + 2, { f: 'bolt' }); for (const [p, q] of [[low + 4.5, low + 12], [low - 12, low - 4.5]]) g.rect(k * 62.5 - 9.5, p, k * 62.5 + 9.5, q, { f: 'bolt' }, 1.5); }
      g.shape([...ring(o + 10.2, 32, 0, Math.PI, 0, A), ...ring(o + 0.2, 32, Math.PI, 0, 0, A)], { f: 'bolt' });
      g.circle(0, A, o, { f: 'yellow', w: 1.8 }); g.circle(0, A, D.pipe.id / 2, { f: '#7c868e', w: 1.4, ...NO }); g.circle(0, A, D.pipe.id / 2 - 3, { f: 'tube', w: 0.8, ...NO }); g.circle(0, A, D.bores[0].d / 2, { f: '#2b333a', w: 1.6, ...NO }); g.circle(0, A - P.drainR + 1, 1.6, { f: '#2b333a', w: 0.8, ...NO });
      g.line([[-150, A], [150, A]], { s: '#b3402a', w: 0.7, dash: '14 4 3 4' }); g.line([[0, 20], [0, A + 160]], { s: '#b3402a', w: 0.7, dash: '14 4 3 4' });
      g.rect(-19, y - V.half, 19, y + V.half, { f: 'forged' }, 3); g.rect(-12.8, y + V.half + 1, 12.8, y + V.half + 29, { f: 'tube' }, 1.5); g.rect(-8.5, y + V.half + 29, 8.5, y + V.half + 33, { f: 'tube' });
      g.circle(0, y, V.wheelR, { f: 'wheel' }); g.circle(0, y, V.wheelR - 10, { f: '#aeb6bd', w: 1.2, ...NO }); g.rect(-26, y - 26, 26, y + 26, { f: 'forged', w: 0.8, ...NO }, 5); for (let k = 0; k < 5; k++) g.at(0, y, { rot: 90 + 72 * k }, () => g.shape([[8, -5], [V.wheelR - 6, -3.4], [V.wheelR - 6, 3.4], [8, 5]], { f: 'wheel', w: 1, ...NO }));
      g.circle(0, y, 12, { f: 'wheel', ...NO }); g.shape(hex(17, 0, y), { f: 'bolt', ...NO }); g.circle(0, y, 4.75, { f: 'steel', w: 1, ...NO });
      g.dim([-S.foot / 2, 0], [S.foot / 2, 0], '150', -30).dim([-V.wheelR, y + V.wheelR], [V.wheelR, y + V.wheelR], 'Ø 100', 6).dim([145, A - 127], [145, A + 127], 'Ø 254', -10);
      g.note([120, A + 116], [104, A + 168], '刻字面朝上游').note([F.bc / 2, A - 12], [100, 60], '頂絲').note([0, A - 47], [-62, A - 158], '排液孔 Ø 2.4').note([-127, 292], [-104, 356], '備用孔板');
    },
    top(g) {
      const S = D.saddle, o = D.pipe.od / 2;
      for (const k of [-1, 1]) g.rect(-D.rail.x, k * D.rail.z - 15, D.rail.x, k * D.rail.z + 15, { f: 'stand' }, 2);
      for (const k of [-1, 1]) g.rect(R.x + k * R.comb - 4, 74, R.x + k * R.comb + 4, 137, { f: 'stand' }); for (const k of [1, 2, 3]) { const v = -(R.z + R.step * k); g.rect(R.x - P.od / 2, v - 1.6, R.x + Math.max(P.od / 2, P.tip * Math.sin(R.fan[k] * RAD) + P.width / 2 * Math.cos(R.fan[k] * RAD)), v + 1.6, { f: 'tube', w: 1 }); }
      g.mirror(() => { g.rect(S.x - S.w / 2, -S.foot / 2, S.x + S.w / 2, S.foot / 2, { f: 'stand' }, 1); g.rect(S.x - S.w / 2, -83, S.x + S.w / 2, 83, { f: '#59636b' }, 1);
        g.rect(hubEnd, -o, D.pipe.end, o, { f: 'forged' }); g.rect(D.pipe.paint, -o, D.pipe.end, o, { f: 'yellow' }); for (const r of [44, -44]) g.line([[D.pipe.paint + 2, r], [D.pipe.end - 2, r]], { s: '#c4931a', w: 0.8 });
        g.rect(S.x - 5, -o - 10, S.x + 5, o + 10, { f: 'bolt' }, 4.5); for (const k of [-1, 1]) g.rect(S.x - 9.5, k * 62.5 - 8, S.x + 9.5, k * 62.5 + 8, { f: 'bolt', w: 1, ...NO }, 2);
        g.shape([...hubLine().map(([r, u]) => [faceX + u, r]), ...hubLine().reverse().map(([r, u]) => [faceX + u, -r])], { f: 'forged' }); g.rect(hubEnd - bevel - 1.5, -o - 1.6, hubEnd + WELD.gap + bevel + 1.5, o + 1.6, { f: 'steel' }, 2.5);
        for (let i = -9; i <= 9; i++) g.curve([[hubEnd - 4, i * 6 - 1.5], [hubEnd + 1.2, i * 6 + 1.5], [hubEnd + 6, i * 6 - 1.5]], { s: '#7d868d', w: 0.7 });
        g.rect(faceX + 2, -F.od / 2, backX, F.od / 2, { f: 'steel' }, 1.2); g.line([[faceX + 9, -F.od / 2 + 1], [faceX + 9, F.od / 2 - 1]], { s: '#a5aeb5', w: 0.6 });
        const n = D.stud.af / Math.sqrt(3); for (const deg of [22.5, 67.5, -22.5, -67.5]) { const z = F.bc / 2 * Math.sin(deg * RAD); g.rect(0, z - D.stud.d / 2, faceX + 2, z + D.stud.d / 2, { f: 'bolt', ...NO }); g.rect(backX + 19, z - D.stud.d / 2, D.stud.len / 2, z + D.stud.d / 2, { f: 'bolt' }, 1.5); g.rect(backX, z - n, backX + 19, z + n, { f: 'bolt' }, 2.5); }
      });
      g.rect(-faceX, -P.od / 2, faceX, P.od / 2, { f: 'green', w: 0.8 }); g.rect(-P.t / 2, -(P.tip + P.width / 2) * Math.SQRT1_2, P.t / 2, P.od / 2, { f: 'tube', w: 1 });
      // jack screws: upstream in front (down), downstream behind (up)
      for (const k of [-1, 1]) { const z = k * F.bc / 2, x = (q) => k * q; g.rect(x(backX), z - 9.5, x(D.jack.out - 13), z + 9.5, { f: 'bolt' }); g.rect(x(backX), z - 16, x(backX + 12), z + 16, { f: 'bolt' }, 2); g.rect(x(D.jack.out - 13), z - 16, x(D.jack.out), z + 16, { f: 'bolt' }, 2); }
      // valves from above
      g.mirror(() => { const x = D.tap.x, c = (s) => x + s;
        g.rect(c(33), -26, c(43), 26, { f: 'forged' }, 3); g.rect(c(44), -26, c(53), 26, { f: 'forged' }, 3); g.shape([[c(10), -17], [c(33), -14], [c(33), 14], [c(10), 17]], { f: 'forged' }); for (const k of [-18, 18]) g.rect(c(53), k - 7, c(59), k + 7, { f: 'bolt' }, 1.5);
        g.rect(c(53), -5, c(119), 5, { f: 'forged' }); g.rect(c(74), -20, c(79), 20, { f: 'steel' }, 2); g.rect(c(110), -4.75, c(V.stem), 4.75, { f: 'steel' }, 1); g.rect(c(V.wheel - 9), -10, c(V.wheel + 12), 10, { f: 'wheel' }, 2); g.rect(c(V.wheel - 5.5), -V.wheelR, c(V.wheel + 5.5), V.wheelR, { f: 'wheel' }, 5); g.circle(x, 0, 19, { f: 'forged' }); });
      // gauge from above (v = -z: its dial looks down the page)
      g.rect(-U.w / 2, -U.d / 2, U.w / 2, U.d / 2, { f: 'steel' }, 2.5); g.rect(-U.r, -U.z1, U.r, -U.z0, { f: 'wheel' }, 4); g.rect(-U.r - 0.5, -U.z1, U.r + 0.5, -U.z1 + 9, { f: 'tube', w: 1, ...NO }, 2); g.rect(-5, -U.d / 2 - 25, 5, -U.z1, { f: 'tube' }); g.rect(-22, -U.d / 2 - 28, 22, -U.d / 2 - 22, { f: 'wheel' }, 2.5);
      g.line([[-262, 0], [293, 0]], { s: '#b3402a', w: 0.7, dash: '14 4 3 4' });
      g.dim([-S.x, -83], [S.x, -83], '管鞍間距 396', -46).note([0, -140], [58, -146], '手柄').note([-D.jack.out + 6, -112], [-150, -122], '上游頂絲').note([R.x + 60, 116], [232, 92], '備用孔板架');
    },
  },
});
