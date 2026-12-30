// 離心泵 — sheet of an ASME B73.1 end-suction process pump set, size AB (3x1.5-8), with its pipe work. Drawn before the model; model.js reads every number from D.
// Heights in D are measured from the SHAFT centre line; D.S is how high that line stands above the floor. x = 0 is the centre line of the discharge nozzle, +x points to the motor.
import { defineSheet } from '../../kit/sheet.js';
import { flangeDim } from '../../kit/eng.js';

const IN = 25.4, F3 = flangeDim(3, 150), F4 = flangeDim(4, 150), F15 = flangeDim('1-1/2', 150), F2 = flangeDim(2, 150);
export const D = {
  S: 9 * IN,                                                                                     // shaft above the floor: 5.25 in pump + 3.75 in baseplate
  b73: { CP: 17.5 * IN, D: 5.25 * IN, X: 6.5 * IN, Y: 4 * IN, F: 7.25 * IN, E1: 6 * IN, U: 0.875 * IN, V: 2 * IN }, foot: -30,   // ASME B73.1 size AB; foot = x of the front holding-down bolts
  gasket: 1.6, F3, F4, F15, F2,
  // hydraulics. Angle th runs from +z (0) over the top (90) to -z: that is also the sense of rotation (clockwise seen from the motor)
  imp: { r: 98.425, vanes: 6, eye: 38.1, tip: [-5.6, 3.5], hub: 17.5, nose: -33, slope: 0.28, gap: 0.38, back: 8.6, pump: 11.5, beta1: 20, beta2: 27, t: 4.2 },
  vol: { th: 20, base: 104.6, a0: 3, a1: 15.6, k: 0.65, skip: 134, wall: 7.6, nozzle: [[20, 109.3, 15.6], [38, 104.6, 15.7], [62, 99.5, 15.9], [86, 90.5, 16.2], [108, 75, 16.8], [124, 52, 17.6], [134, 27, 18.8], [145.5, 6, 19.9], [156, 0, 20.4], [168, 0, 20.45]] }, // nozzle: y, z, inside radius
  casing: { x0: -101.6, bore: 38.1, neck: 49, ring: [18, 34, 134], bc: 121.5, n: 8, stud: 12.7, foot: [-50, 12, 100], drain: [-114.5, 6, 15, 84] },
  // turned parts as closed half profiles [r, x]; the section and the lathes use the same lists
  cover: [[20.6, 12.3], [104.2, 12.3], [104.2, 34.2], [112, 34.2], [112, 40.8], [91, 40.8], [87, 28], [64, 27.5], [57, 33], [56, 40], [56, 70], [36.5, 70], [36.5, 25], [20.6, 22]],
  sleeve: [[14.4, 17.2], [17.46, 17.2], [17.46, 91.8], [27, 91.8], [27, 104.5], [14.4, 104.5]],
  gland: { prof: [[22, 87.5], [54, 87.5], [54, 70.3], [36.2, 70.3], [36.2, 66], [29, 66], [29, 77.2], [22, 77.2]], bc: 45.5, port: 35 },
  seal: { face: 63, seat: [[19.8, 63], [28.4, 63], [28.4, 77], [19.8, 77]], ring: [[19.2, 50], [27, 50], [27, 58.5], [25.6, 60], [25.6, 63], [21, 63], [21, 61.5], [19.2, 60]], collar: [[17.6, 26], [30, 26], [30, 56], [27.5, 56], [27.5, 38], [17.6, 38]], thrust: [[19.2, 46.6], [27, 46.6], [27, 49.8], [19.2, 49.8]] },
  shaft: [[-19, 12.4, 9.525], [12.4, 108, 14.2875], [108, 144.3, 16.5], [144.3, 161.6, 17.5], [161.6, 242.8, 19.05], [242.8, 285, 15], [285, 296, 14], [296, 342.9, 11.1125]],
  bearing: { rad: { x: 153, d: 35, D: 72, B: 17, ball: 11.11, n: 9, pcd: 53.5 }, thr: { x: 258, d: 30, D: 72, B: 30.2, ball: 11.9, n: 11, pcd: 52.5, row: 7.2 } },
  oil: -26.6,
  adapter: { ring: [34.2, 52, 134], hub: [111, 124, 80], cone: [[46, 107], [58, 103], [84, 84], [112, 64]], wall: 9.5, win: [60, 104] },
  frame: { x: [124.2, 282], flange: [124.2, 137, 78], r: 50, sump: [140, 266, -80, 54], housing: [282.2, 291, 57], oiler: [226, 88], sight: 182, breather: 206 },
  foot2: { x: [132, 176], h: 12, w: 44 },
  pipe: { suction: { y: -12.7, wn: -103.2, red: [-173.05, -274.65], tap: -296, face: -350, valve: [-351.6, -403.6], face2: -405.2, end: -462 }, discharge: { wn: 166.7, red: [228.7, 304.9], tap: 326, face: 392, check: [393.6, 436.6], globe: [438.2, 641.2], face2: 642.8, end: 690 } },
  lever: { z: 150, L: 205, y: -12.7 }, wheel: { r: 100, z: 262 },
  gauge: { r: 52, s: [-296, 170, 38], d: [-104, 402, 30] },
  coupling: { gap: 3.5 * IN, hub: 38, len: 40 },
  guard: { x: [299, 495], w: 63, top: 66 },
  motor: { end: 342.9 + 88.9, sh: 501.65, front: 505, back: 793.8, cl: 4.5 * IN, r: 112, E: 3.75 * IN, holes: [571.5, 685.8], shaft: 14.2875, cowl: 726 },
  base: { x: [-130, 860.6], w: 190.5, deck: 68, lip: 86, top: 95.25 },
  panel: { x: [446, 782], y: [424, 804], z: [-188, -68], cx: 614, post: 706, postZ: -218, scr: [300, 216], keys: [512, 580, 648, 716], keyY: 86 },
  stand: { x: -424, rackX: 0, rackZ: -215 },
};
/** Inside radius of the volute after the fraction f of a turn from its start: the area grows in proportion to the flow collected so far; the gap round the impeller already carries the first share. */
export const volA = (f) => { const V = D.vol; return Math.sqrt(Math.max(V.a0 ** 2, ((V.a1 ** 2 * Math.PI + V.skip) * f - V.skip) / Math.PI)); };
/** Radius at which the middle of that section lies. */
export const volR = (f) => D.vol.base - 3.6 + D.vol.k * volA(f);
const { S, b73: B, motor: M, pipe: P, base: Bs, panel: Pn, guard: Gd, casing: C, frame: Fr } = D;
export const TOP = S + P.discharge.end, ZF = D.wheel.z + 14, ZB = -250;

const ink = '#1d2733', shade = { f: '#0b1620', s: 'none', o: 0.16, sil: false }, light = { f: '#ffffff', s: 'none', o: 0.26, sil: false };
const log = (g, h0, h1, v, r, f, r2 = r) => { g.shape([[h0, v - r], [h1, v - r2], [h1, v + r2], [h0, v + r]], { f }); g.shape([[h0, v - r], [h1, v - r2], [h1, v - r2 * 0.5], [h0, v - r * 0.5]], shade); g.shape([[h0, v + r * 0.4], [h1, v + r2 * 0.4], [h1, v + r2 * 0.66], [h0, v + r * 0.66]], light); };
const drum = (g, v0, v1, h, r, f, r2 = r) => { g.shape([[h - r, v0], [h + r, v0], [h + r2, v1], [h - r2, v1]], { f }); g.shape([[h + r * 0.5, v0], [h + r, v0], [h + r2, v1], [h + r2 * 0.5, v1]], shade); g.shape([[h - r * 0.66, v0], [h - r * 0.4, v0], [h - r2 * 0.4, v1], [h - r2 * 0.66, v1]], light); };
const cosAt = (n, bc) => [...Array(n)].map((_, i) => bc / 2 * Math.cos((i + 0.5) / n * 2 * Math.PI)).filter((v, i, a) => a.findIndex((u) => Math.abs(u - v) < 1) === i);
/** Studs of a flanged joint seen from the side: joint between a and b along the axis. */
function studsH(g, a, b, v, F) { for (const c of cosAt(F.n, F.bc)) { g.rect(a - F.bolt * 1.35, v + c - F.bolt * 0.42, b + F.bolt * 1.35, v + c + F.bolt * 0.42, { f: 'bolt', w: 0.8 }); g.rect(a - F.bolt, v + c - F.bolt * 0.85, a, v + c + F.bolt * 0.85, { f: 'bolt', w: 0.8 }); g.rect(b, v + c - F.bolt * 0.85, b + F.bolt, v + c + F.bolt * 0.85, { f: 'bolt', w: 0.8 }); } }
function studsV(g, a, b, h, F) { for (const c of cosAt(F.n, F.bc)) { g.rect(h + c - F.bolt * 0.42, a - F.bolt * 1.35, h + c + F.bolt * 0.42, b + F.bolt * 1.35, { f: 'bolt', w: 0.8 }); g.rect(h + c - F.bolt * 0.85, a - F.bolt, h + c + F.bolt * 0.85, a, { f: 'bolt', w: 0.8 }); g.rect(h + c - F.bolt * 0.85, b, h + c + F.bolt * 0.85, b + F.bolt, { f: 'bolt', w: 0.8 }); } }
function dial(g, h, v, r, q) { g.circle(h, v, r, { f: 'bolt' }); g.circle(h, v, r * 0.86, { f: '#fbfbf7', w: 0.8 }); const at = (k, t) => { const a = (225 - t * 270) * Math.PI / 180; return [h + r * k * Math.cos(a), v + r * k * Math.sin(a)]; }; for (let i = 0; i <= 10; i++) g.line([at(0.8, i / 10), at(i % 5 ? 0.7 : 0.62, i / 10)], { w: i % 5 ? 0.8 : 1.4 }); g.line([at(-0.18, q), at(0.66, q)], { s: '#c0281f', w: 2.4 }); g.circle(h, v, r * 0.08, { f: ink }); }
const nutB = (g, h, v, w, t) => g.rect(h - w / 2, v, h + w / 2, v + t, { f: 'bolt', w: 0.8 }, 1);

export default defineSheet({
  id: 'pump', title: '離心泵', sub: 'ASME B73.1　AB 型 3×1.5-8　後拉式單段端吸泵　·　3 HP 4 極 TEFC 馬達　·　隔離短管聯軸器　·　含吸入與吐出短管、閥、儀表', unit: 'mm', grid: 100, layout: 'long',
  bounds: { x: [P.suction.end, Bs.x[1]], y: [0, TOP], z: [ZB, ZF] },
  palette: [
    { key: 'steel', name: '泵殼、管件 不鏽鋼鑄件', hex: '#b9b8b2' }, { key: 'frame', name: '軸承座、轉接座 深藍漆', hex: '#24507d' }, { key: 'motor', name: '馬達 灰藍漆', hex: '#7e909c' }, { key: 'guard', name: '聯軸器護罩 安全黃', hex: '#eeb111' }, { key: 'base', name: '底座 淺灰漆', hex: '#8d958f' },
    { key: 'wheel', name: '手輪、握把 紅', hex: '#bd2b24' }, { key: 'valve', name: '蝶閥、逆止閥 墨綠', hex: '#3c5a50' }, { key: 'panel', name: '現場控制盤', hex: '#dcdfdc' }, { key: 'bolt', name: '螺栓、錶殼', hex: '#83898d' }, { key: 'oil', name: '潤滑油', hex: '#d8901c' }, { key: 'glass', name: '油杯玻璃', hex: '#e6c274' },
    { key: 'imp', name: '剖面：葉輪', hex: '#e0a03a' }, { key: 'cover', name: '剖面：後蓋', hex: '#5fa3a0' }, { key: 'seal', name: '剖面：軸封', hex: '#c8503f' },
  ],
  notes: ['吸入在左、馬達在右：從馬達端看為順時針旋轉', '主角是左邊的濕端：泵殼、軸承座、豎立的吐出管；馬達只是背景', '吐出中心線在泵軸正上方；渦殼從右前方起繞一圈，最後掃回正上方', '泵軸端到馬達軸端留 88.9 mm：拆掉短管，轉子就能往後抽', '4×3 偏心大小頭「平邊朝上」：不留氣囊', '底座四周有集液溝，墊高的加工面才是安裝面'],
  views: {
    front(g) {
      // rack and control station behind everything
      g.rect(-26, 0, 26, 8, { f: 'base' }); g.rect(-20, 8, 20, S + 354, { f: 'base' });
      g.curve([[694, 300], [694, Pn.y[0]]], { s: 'bolt', t: 18 }); g.rect(Pn.post - 70, 0, Pn.post + 70, 10, { f: 'base' }); g.rect(Pn.post - 25, 10, Pn.post + 25, Pn.y[0] + 40, { f: 'base' }); g.rect(Pn.x[0], Pn.y[0], Pn.x[1], Pn.y[1], { f: 'panel' }, 10); g.rect(Pn.cx - Pn.scr[0] / 2, Pn.y[1] - 20 - Pn.scr[1], Pn.cx + Pn.scr[0] / 2, Pn.y[1] - 20, { f: '#13212b', sil: false }, 5);
      g.curve([[Pn.x[0] + 34, Pn.y[1] - 44], [Pn.x[0] + 100, Pn.y[1] - 50], [Pn.x[0] + 160, Pn.y[1] - 74], [Pn.x[1] - 130, Pn.y[1] - 132]], { s: '#4fc3e8', w: 2.4 }); g.curve([[Pn.x[0] + 34, Pn.y[1] - 128], [Pn.x[0] + 110, Pn.y[1] - 108], [Pn.x[1] - 140, Pn.y[1] - 52]], { s: '#f0a33a', w: 2.4 });
      Pn.keys.forEach((x, i) => g.circle(x, Pn.y[0] + Pn.keyY, 15, { f: ['#2e9e57', '#c6352b', '#24282c', '#e8e8e2'][i] })); g.rect(Pn.x[0] + 24, Pn.y[0] + 18, Pn.x[1] - 24, Pn.y[0] + 50, { f: '#f4f4ee', w: 0.8 });
      // pipe support under the suction line
      const sx = D.stand.x; g.rect(sx - 38, 0, sx + 38, 8, { f: 'base' }); g.rect(sx - 13, 8, sx + 13, 130, { f: 'base' }); g.rect(sx - 24, 130, sx + 24, 164, { f: 'base' });
      // baseplate with drain rim and pads
      g.rect(Bs.x[0], 0, Bs.x[1], Bs.lip, { f: 'base' }, 4); g.rect(Bs.x[0], 0, Bs.x[1], 14, shade); g.line([[Bs.x[0], Bs.lip - 9], [Bs.x[1], Bs.lip - 9]], { w: 1 }); g.circle(560, 40, 26, { f: '#5e6661', sil: false }); g.circle(300, 40, 26, { f: '#5e6661', sil: false });
      for (const [a, b, t] of [[-56, 18, Bs.top], [126, 182, Bs.top], [548, 709, S - M.cl]]) g.rect(a, Bs.lip - 4, b, t, { f: 'base' }); g.rect(Bs.x[0] - 24, 30, Bs.x[0], 52, { f: 'steel' }, 2);
      for (const x of [Bs.x[0] + 32, 398, Bs.x[1] - 32]) { g.rect(x - 9, Bs.lip, x + 9, Bs.lip + 26, { f: 'bolt', w: 0.8 }); nutB(g, x, Bs.lip + 2, 30, 14); }
      g.at(0, S, {}, (g) => {
        // motor
        g.shape([[M.holes[0] - 19, -M.cl], [M.holes[1] + 19, -M.cl], [M.holes[1] + 19, -M.cl + 13], [M.holes[1] - 6, -70], [M.holes[0] + 6, -70], [M.holes[0] - 19, -M.cl + 13]], { f: 'motor' });
        log(g, M.end, M.sh, 0, M.shaft, 'steel'); log(g, M.front, M.cowl, 0, M.r, 'motor'); for (let i = -9; i <= 9; i++) g.line([[530, M.r * Math.sin(i / 10 * Math.PI / 2)], [M.cowl - 4, M.r * Math.sin(i / 10 * Math.PI / 2)]], { w: 0.9, o: 0.7 });
        g.shape([[M.front - 3, -62], [M.front - 3, 62], [512, 108], [530, M.r], [530, -M.r], [512, -108]], { f: 'motor' }); g.shape([[M.cowl, -M.r], [M.back - 12, -M.r], [M.back, -M.r + 14], [M.back, M.r - 14], [M.back - 12, M.r], [M.cowl, M.r]], { f: 'motor' }); g.shape([[M.cowl, -M.r], [M.back - 12, -M.r], [M.back, -M.r + 14], [M.back, -50], [M.cowl, -50]], shade);
        g.rect(590, -14, 672, 34, { f: '#e9e9e2', w: 0.8, sil: false }); for (const x of M.holes) nutB(g, x, -M.cl + 13, 17, 9); g.rect(618, M.r - 3, 640, M.r + 26, { f: 'motor' }, 8);
        // coupling guard
        g.rect(Gd.x[0], -S + Bs.lip - 8, Gd.x[1], Gd.top, { f: 'guard' }, 6); g.rect(Gd.x[0], Gd.top - 34, Gd.x[1], Gd.top - 16, light); g.rect(Gd.x[0], -S + Bs.lip - 8, Gd.x[1], -92, shade); for (let i = 0; i < 9; i++) for (const [a, b] of [[-46, -5], [24, 60]]) g.rect(Gd.x[0] + 22 + i * 18, a, Gd.x[0] + 31 + i * 18, b, { f: '#4a3c12', w: 0.6, sil: false }, 3); g.shape([[388, -86], [406, -86], [397, -68]], { f: ink, sil: false });
        // bearing frame, its foot, oiler, sight glass, breather
        log(g, 284, Gd.x[0], 0, 24, 'steel'); g.rect(Fr.housing[0], -57, Fr.housing[1], 57, { f: 'frame' }, 2); for (const v of [-46, -20, 20, 46]) g.rect(Fr.housing[1], v - 7, Fr.housing[1] + 7, v + 7, { f: 'bolt', w: 0.8 });
        g.path([['M', Fr.x[0], -78], ['L', 137, -78], ['L', 142, -80], ['L', 262, -80], ['C', 270, -78, 270, -70, 270, -62], ['L', 282, -56], ['L', 282, 56], ['L', 266, 56], ['C', 258, 50, 250, 50, 240, 50], ['L', 150, 50], ['C', 143, 52, 137, 60, 137, 78], ['L', Fr.x[0], 78], ['Z']], { f: 'frame' });
        g.shape([[137, -78], [262, -80], [270, -62], [270, -40], [137, -40]], shade); g.rect(140, 20, 268, 33, light); drum(g, 50, 60, Fr.breather, 13, 'frame'); drum(g, 60, 78, Fr.breather, 11, 'bolt');
        g.shape([[D.foot2.x[0], -B.D], [D.foot2.x[1], -B.D], [D.foot2.x[1], -78], [D.foot2.x[0], -78], [D.foot2.x[0], -90], [164, -90], [164, -B.D + 12], [D.foot2.x[0], -B.D + 12]], { f: 'frame' }); nutB(g, D.foot + B.F, -B.D + 12, 24, 13);
        g.circle(Fr.sight, D.oil, 17, { f: 'bolt', sil: false }); g.circle(Fr.sight, D.oil, 11, { f: 'glass', sil: false }); g.shape([[Fr.sight - 11, D.oil], [Fr.sight + 11, D.oil], [Fr.sight + 8, D.oil - 8], [Fr.sight, D.oil - 11], [Fr.sight - 8, D.oil - 8]], { f: 'oil', w: 0.6, sil: false });
        const ox = Fr.oiler[0]; g.rect(ox - 17, -52, ox + 17, -22, { f: 'bolt', sil: false }, 3); g.rect(ox - 23, -22, ox + 23, 46, { f: 'oil', sil: false }, 14); g.rect(ox - 23, 14, ox + 23, 46, { f: 'glass', sil: false }, 14); g.rect(ox - 15, -14, ox - 9, 38, light);
        // adapter with its window, gland and shaft inside
        const Ad = D.adapter; g.path([['M', Ad.ring[0], -134], ['L', Ad.ring[1], -134], ['L', Ad.ring[1], -112], ['C', 70, -104, 84, -94, 101, -76], ['L', Ad.hub[0], -80], ['L', Ad.hub[1], -80], ['L', Ad.hub[1], 80], ['L', Ad.hub[0], 80], ['L', 101, 76], ['C', 84, 94, 70, 104, Ad.ring[1], 112], ['L', Ad.ring[1], 134], ['L', Ad.ring[0], 134], ['Z']], { f: 'frame' });
        g.shape([[60, -64], [68, -70], [96, -54], [104, -44], [104, 44], [96, 54], [68, 70], [60, 64]], { f: '#13202c', sil: false }); g.rect(58, -14, 106, 14, { f: 'steel', w: 0.8, sil: false }); g.rect(58, -54, 88, 54, { f: 'steel', w: 0.8, sil: false }); g.rect(92, -27, 104, 27, { f: 'bolt', w: 0.8, sil: false }); for (const v of [-32, 32]) g.rect(88, v - 8, 97, v + 8, { f: 'bolt', w: 0.8, sil: false });
        for (let i = 0; i < 8; i++) { const v = D.casing.bc * Math.sin(i / 8 * 2 * Math.PI); if (Math.cos(i / 8 * 2 * Math.PI) > -0.1) { g.rect(52, v - 10, 63, v + 10, { f: 'bolt', w: 0.8 }); g.rect(63, v - 6, 68, v + 6, { f: 'bolt', w: 0.8 }); } }
        for (const v of [-46, 46]) g.rect(137, v - 8, 146, v + 8, { f: 'bolt', w: 0.8 });
        // casing: suction nozzle, cone, volute, ring, foot
        g.path([['M', C.x0, -F3.od / 2], ['L', C.x0 + F3.t, -F3.od / 2], ['L', C.x0 + F3.t, -52], ['C', -64, -48, -60, -50, -52, -60], ['C', -40, -84, -34, -112, -22, -124], ['C', -10, -132, 8, -132, 18, -127], ['L', 18, -134], ['L', 34, -134], ['L', 34, 134], ['L', 28, 134], ['L', 29, 147.6], ['L', -28, 147.6], ['C', -28, 134, -26, 122, -30, 110], ['C', -38, 80, -46, 58, -60, 50], ['L', C.x0 + F3.t, 52], ['L', C.x0 + F3.t, F3.od / 2], ['L', C.x0, F3.od / 2], ['Z']], { f: 'steel' });
        g.shape([[C.x0 + F3.t, -52], [-52, -60], [-22, -124], [18, -127], [18, -62], [-30, -40], [C.x0 + F3.t, -24]], shade); g.curve([[-50, 34], [-30, 64], [-18, 104], [-14, 132]], { s: '#ffffff', w: 7, o: 0.35 }); g.line([[18, -128], [18, 134]], { w: 1.2 }); g.line([[C.x0 + F3.t, -90], [C.x0 + F3.t, 90]], { w: 1.2 });
        g.rect(C.foot[0], -B.D, C.foot[1], -B.D + 13, { f: 'steel' }, 2); nutB(g, D.foot, -B.D + 13, 20, 12); g.circle(-1, C.drain[0], 13, { f: 'bolt', sil: false }); g.rect(-55, C.drain[0] + 20, 6, C.drain[0] + 27, { f: 'wheel', w: 0.8, sil: false }, 3);
        g.rect(-F15.od / 2, B.X - F15.t, F15.od / 2, B.X, { f: 'steel' }, 2); g.curve([[30, 128], [44, 122], [62, 100], [72, 70], [71, 52]], { s: 'steel', t: 9 });
        // suction line: flange, eccentric reducer flat side up, gauge tap, flange, butterfly valve, flange
        const s = P.suction, y4 = s.y; g.shape([[s.wn, -F3.od / 2], [s.wn - F3.t, -F3.od / 2], [s.wn - F3.t, -54], [s.red[0] + 14, -44.5], [s.red[0], -44.5], [s.red[1], y4 - 57.15], [s.face + 33, y4 - 57.15], [s.face + 33, y4 - 66], [s.face + 24, y4 - 68], [s.face + 24, y4 - F4.od / 2], [s.face, y4 - F4.od / 2], [s.face, y4 + F4.od / 2], [s.face + 24, y4 + F4.od / 2], [s.face + 24, y4 + 68], [s.face + 33, y4 + 66], [s.face + 33, 44.45], [s.red[0] + 14, 44.45], [s.wn - F3.t, 54], [s.wn - F3.t, F3.od / 2], [s.wn, F3.od / 2]], { f: 'steel' });
        g.shape([[s.wn - F3.t, -54], [s.red[0], -44.5], [s.red[1], y4 - 57.15], [s.face + 33, y4 - 57.15], [s.face + 33, -36], [s.red[1], -36], [s.wn - F3.t, -24]], shade); g.shape([[s.wn - F3.t, 26], [s.face + 33, 20], [s.face + 33, 32], [s.wn - F3.t, 38]], light); for (const x of [s.red[0], s.red[1]]) g.line([[x, -46], [x, 44]], { w: 1.1 }); g.line([[s.wn - F3.t, -92], [s.wn - F3.t, 92]], { w: 1.1 }); g.line([[s.face + 24, y4 - 112], [s.face + 24, y4 + 112]], { w: 1.1 });
        g.shape([[s.face2, y4 - F4.od / 2], [s.face2 - 24, y4 - F4.od / 2], [s.face2 - 24, y4 - 68], [s.face2 - 33, y4 - 66], [s.face2 - 33, y4 - 57.15], [s.end, y4 - 57.15], [s.end, y4 + 57.15], [s.face2 - 33, y4 + 57.15], [s.face2 - 33, y4 + 66], [s.face2 - 24, y4 + 68], [s.face2 - 24, y4 + F4.od / 2], [s.face2, y4 + F4.od / 2]], { f: 'steel' }); g.line([[s.face2 - 24, y4 - 112], [s.face2 - 24, y4 + 112]], { w: 1.1 });
        g.rect(s.valve[1], y4 - 88, s.valve[0], y4 + 88, { f: 'valve' }, 3); studsH(g, C.x0 - D.gasket - F3.t, C.x0 + F3.t, 0, F3); studsH(g, s.face2 - 24, s.face + 24, y4, F4);
        g.shape([[-378 - 40, y4 + 10], [-378, y4 + 52], [-378 + 40, y4 + 10], [-378 + 34, y4 - 26], [-378 - 34, y4 - 26]], { f: 'valve', sil: false }); g.line([[-378, y4], [-378, y4 + D.lever.L]], { s: 'bolt', t: 13 }); g.rect(-378 - 13, y4 + D.lever.L - 92, -378 + 13, y4 + D.lever.L, { f: 'wheel' }, 8); g.circle(-378, y4, 14, { f: 'bolt', sil: false });
        // discharge line: flange, reducer, taps, flange, check valve, globe valve, flange
        const d = P.discharge; g.shape([[-F15.od / 2, d.wn], [F15.od / 2, d.wn], [F15.od / 2, d.wn + F15.t], [32, d.wn + F15.t], [24.1, d.red[0] - 14], [24.1, d.red[0]], [30.2, d.red[1]], [30.2, d.face - 25], [39, d.face - 25], [39, d.face - F2.t], [F2.od / 2, d.face - F2.t], [F2.od / 2, d.face], [-F2.od / 2, d.face], [-F2.od / 2, d.face - F2.t], [-39, d.face - F2.t], [-39, d.face - 25], [-30.2, d.face - 25], [-30.2, d.red[1]], [-24.1, d.red[0]], [-24.1, d.red[0] - 14], [-32, d.wn + F15.t], [-F15.od / 2, d.wn + F15.t]], { f: 'steel' });
        g.shape([[12, d.wn + F15.t], [32, d.wn + F15.t], [24.1, d.red[0]], [30.2, d.red[1]], [30.2, d.face - F2.t], [14, d.face - F2.t], [11, d.red[0]]], shade); for (const v of d.red) g.line([[-30, v], [30, v]], { w: 1.1 }); drum(g, d.check[0], d.check[1], 0, 52, 'valve');
        const gy = (d.globe[0] + d.globe[1]) / 2; g.path([['M', -F2.od / 2, d.globe[0]], ['L', F2.od / 2, d.globe[0]], ['L', F2.od / 2, d.globe[0] + 17], ['L', 40, d.globe[0] + 17], ['C', 40, gy - 50, 62, gy - 44, 62, gy], ['C', 62, gy + 44, 40, gy + 50, 40, d.globe[1] - 17], ['L', F2.od / 2, d.globe[1] - 17], ['L', F2.od / 2, d.globe[1]], ['L', -F2.od / 2, d.globe[1]], ['L', -F2.od / 2, d.globe[1] - 17], ['L', -40, d.globe[1] - 17], ['C', -40, gy + 50, -62, gy + 44, -62, gy], ['C', -62, gy - 44, -40, gy - 50, -40, d.globe[0] + 17], ['L', -F2.od / 2, d.globe[0] + 17], ['Z']], { f: 'steel' });
        g.shape([[-F2.od / 2, d.face2], [F2.od / 2, d.face2], [F2.od / 2, d.face2 + F2.t], [39, d.face2 + F2.t], [39, d.face2 + 25], [30.2, d.face2 + 25], [30.2, d.end], [-30.2, d.end], [-30.2, d.face2 + 25], [-39, d.face2 + 25], [-39, d.face2 + F2.t], [-F2.od / 2, d.face2 + F2.t]], { f: 'steel' }); studsV(g, B.X - F15.t, d.wn + F15.t, 0, F15); studsV(g, d.face - F2.t, d.globe[0] + 17, 0, F2); studsV(g, d.globe[1] - 17, d.face2 + F2.t, 0, F2);
        const w = D.wheel.r; g.circle(0, gy, w, { f: 'wheel' }); g.circle(0, gy, w - 16, { f: 'steel', sil: false }); g.circle(0, gy, 40, { f: 'bolt', w: 1, sil: false }); for (let i = 0; i < 5; i++) { const a = (90 + i * 72) * Math.PI / 180; g.line([[22 * Math.cos(a), gy + 22 * Math.sin(a)], [(w - 12) * Math.cos(a), gy + (w - 12) * Math.sin(a)]], { s: 'wheel', t: 11 }); } g.circle(0, gy, 24, { f: 'wheel' }); g.circle(0, gy, 9, { f: 'bolt' });
        // gauges with their needle valves; vent valve with its drain tube
        const [sx2, sy] = D.gauge.s, [dx, dy] = D.gauge.d, R = D.gauge.r; drum(g, 42, 58, sx2, 13, 'steel'); drum(g, 58, 118, sx2, 9, 'bolt'); g.rect(sx2 - 17, 72, sx2 + 17, 96, { f: 'bolt' }, 3); dial(g, sx2, sy, R, 0.44);
        g.rect(-46, d.tap - 12, -28, d.tap + 12, { f: 'steel' }, 2); g.rect(dx - 12, d.tap - 12, dx + 12, d.tap + 12, { f: 'bolt' }, 3); g.rect(dx + 10, d.tap - 8, -44, d.tap + 8, { f: 'bolt' }, 3); drum(g, d.tap + 10, dy - R + 4, dx, 8, 'bolt'); dial(g, dx, dy, R, 0.06);
        g.curve([[dx, 258], [dx, 240], [-108, 184], [-114, 112], [-115, 95]], { s: 'steel', t: 9.5 }); drum(g, 262, 306, dx, 12, 'wheel'); g.rect(dx - 50, 276, dx + 7, 289, { f: 'wheel', w: 0.8 }, 4); g.circle(dx, 283, 5, { f: 'bolt', w: 0.8 });
      });
      // dimensions
      g.dim([C.x0, 22], [342.9, 22], 'CP 444.5', -14); g.dim([-250, Bs.top], [-250, S], 'D 133.35', 0); g.dim([150, S], [150, S + B.X], 'X 165.1', 0); g.dim([342.9, S + 104], [M.end, S + 104], '88.9', 0); g.dim([-30, 60], [D.foot + B.F, 60], 'F 184.15', 0);
      g.note([-224, S + 40], [-262, 520], '偏心大小頭，平邊朝上'); g.note([Fr.oiler[0], S + 40], [210, 470], '定液位注油杯'); g.note([Fr.sight, S + D.oil], [330, 398], '油窗：油面在最低滾珠中心'); g.note([84, S], [270, 540], '機械軸封（窗內）'); g.note([0, S + 412], [-190, 800], '逆止閥'); g.note([0, S + 600], [180, 850], '2 吋球體閥：啟動時關著');
    },
    side(g) {
      const y4 = S + P.suction.y;
      // behind: rack, panel post, motor, baseplate
      g.rect(-240, 0, -190, 8, { f: 'base' }); g.rect(-235, 8, -195, S + 354, { f: 'base' }); g.rect(-215, S + 300, -28, S + 326, { f: 'base' });
      g.rect(ZB, 0, -168, 10, { f: 'base' }); g.rect(Pn.postZ - 25, 10, Pn.postZ + 25, Pn.y[1] - 40, { f: 'base' }); g.curve([[-142, S - 46], [-150, S - 78], [-166, S - 86], [-177, S - 44], [-177, 300], [-160, 380], [-138, Pn.y[0]]], { s: 'bolt', t: 18 }); g.rect(Pn.z[0], Pn.y[0], Pn.z[1], Pn.y[1], { f: 'panel' }, 8); g.rect(Pn.z[1], Pn.y[0] + 70, Pn.z[1] + 16, Pn.y[0] + 106, { f: 'wheel' }, 4);
      g.rect(-Bs.w, 0, Bs.w, Bs.lip, { f: 'base' }, 4); g.rect(-Bs.w, 0, Bs.w, 14, shade); g.line([[-Bs.w, Bs.lip - 9], [Bs.w, Bs.lip - 9]], { w: 1 }); g.rect(-100, Bs.lip - 4, 100, Bs.top, { f: 'base' }); g.circle(120, 41, 14, { f: 'steel', sil: false });
      for (const z of [-160, 160]) { g.rect(z - 9, Bs.lip, z + 9, Bs.lip + 26, { f: 'bolt', w: 0.8 }); nutB(g, z, Bs.lip + 2, 30, 14); }
      g.rect(-116, Bs.lip, 116, S - M.cl + 13, { f: 'motor' }, 3); g.circle(0, S, M.r, { f: 'motor' }); g.rect(-176, S - 48, -90, S + 48, { f: 'motor' }, 5); g.rect(-11, S + M.r - 3, 11, S + M.r + 26, { f: 'motor' }, 8);
      g.at(0, S, {}, (g) => {
        // bearing frame fittings at the front: oiler
        const oz = Fr.oiler[1]; g.rect(50, -50, oz, -38, { f: 'bolt' }); g.rect(oz - 17, -52, oz + 17, -22, { f: 'bolt' }, 3); g.rect(oz - 23, -22, oz + 23, 46, { f: 'oil' }, 14);
        g.circle(0, 0, 134, { f: 'frame' });
        // casing seen from the suction side: the volute grows counter-clockwise
        const V = D.vol, out = []; for (let i = 0; i <= 72; i++) { const f = i / 72, r = volR(f) + volA(f) + V.wall, th = (V.th + 360 * f) * Math.PI / 180; out.push([r * Math.cos(th), r * Math.sin(th)]); }
        g.shape(out, { f: 'steel' }); const nz = V.nozzle; g.shape([...nz.map(([y, z, r], i) => { const q = nz[Math.min(i + 1, nz.length - 1)], p = nz[Math.max(i - 1, 0)], t = [q[1] - p[1], q[0] - p[0]], l = Math.hypot(...t); return [z + t[1] / l * (r + V.wall), y - t[0] / l * (r + V.wall)]; }), ...nz.map(([y, z, r], i) => { const q = nz[Math.min(i + 1, nz.length - 1)], p = nz[Math.max(i - 1, 0)], t = [q[1] - p[1], q[0] - p[0]], l = Math.hypot(...t); return [z - t[1] / l * (r + V.wall), y + t[0] / l * (r + V.wall)]; }).reverse()], { f: 'steel', w: 1 });
        g.circle(0, 0, 96, { f: 'steel', w: 1, sil: false }); g.rect(-100, -B.D, 100, -B.D + 13, { f: 'steel' }, 2); g.shape([[-70, -B.D + 13], [70, -B.D + 13], [54, -92], [-54, -92]], { f: 'steel', w: 1 }); for (const z of [-B.E1 / 2, B.E1 / 2]) nutB(g, z, -B.D + 13, 20, 12);
        g.rect(30, C.drain[0] - 15, C.drain[3], C.drain[0] + 15, { f: 'steel' }, 3); g.rect(C.drain[3], C.drain[0] - 13, 128, C.drain[0] + 13, { f: 'bolt' }, 3); g.rect(102, C.drain[0] + 13, 114, C.drain[0] + 24, { f: 'bolt', w: 0.8 }); g.rect(100, C.drain[0] + 20, 115, C.drain[0] + 27, { f: 'wheel', w: 0.8 }, 3); g.curve([[128, C.drain[0]], [138, C.drain[0]], [142, C.drain[0] - 6], [142, C.drain[0] - 34]], { s: 'steel', t: 14 });
        // butterfly valve and its flange, bore, disc, lever
        const y = P.suction.y; g.circle(0, y, F4.od / 2, { f: 'steel' }); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * 2 * Math.PI; g.circle(F4.bc / 2 * Math.cos(a), y + F4.bc / 2 * Math.sin(a), 13, { f: 'bolt', w: 1, sil: false }); g.circle(F4.bc / 2 * Math.cos(a), y + F4.bc / 2 * Math.sin(a), 7.5, { f: 'steel', w: 0.7, sil: false }); }
        g.circle(0, y, 57.15, { f: 'steel', sil: false }); g.circle(0, y, 51.1, { f: '#26313a', sil: false }); g.circle(0, y, 49, { f: 'bolt', sil: false }); g.line([[0, y + 49], [0, y - 49]], { w: 0.7 });
        g.rect(86, y - 15, 132, y + 15, { f: 'valve' }, 3); g.rect(130, y - 26, 138, y + 52, { f: 'valve' }, 2); g.rect(138, y - 14, D.lever.z + 6, y + 14, { f: 'bolt' }, 2); g.rect(D.lever.z - 5, y, D.lever.z + 5, y + D.lever.L - 60, { f: 'bolt', w: 1 }); g.rect(D.lever.z - 10, y + D.lever.L - 92, D.lever.z + 10, y + D.lever.L, { f: 'wheel' }, 8);
        // suction gauge
        const [, sy, sz] = D.gauge.s; drum(g, 42, 58, 0, 13, 'steel'); drum(g, 58, 118, 0, 9, 'bolt'); g.rect(-15, 72, 34, 96, { f: 'bolt' }, 3); g.rect(-6, sy - 52, sz - 6, sy + 52, { f: 'bolt' }, 6); g.rect(sz - 6, sy - 50, sz, sy + 50, { f: '#fbfbf7', w: 0.8 });
        // discharge line
        const d = P.discharge; g.rect(-F15.od / 2, B.X - F15.t, F15.od / 2, B.X, { f: 'steel' }, 2); g.shape([[-F15.od / 2, d.wn], [F15.od / 2, d.wn], [F15.od / 2, d.wn + F15.t], [32, d.wn + F15.t], [24.1, d.red[0] - 14], [24.1, d.red[0]], [30.2, d.red[1]], [30.2, d.face - 25], [39, d.face - 25], [39, d.face - F2.t], [F2.od / 2, d.face - F2.t], [F2.od / 2, d.face], [-F2.od / 2, d.face], [-F2.od / 2, d.face - F2.t], [-39, d.face - F2.t], [-39, d.face - 25], [-30.2, d.face - 25], [-30.2, d.red[1]], [-24.1, d.red[0]], [-24.1, d.red[0] - 14], [-32, d.wn + F15.t], [-F15.od / 2, d.wn + F15.t]], { f: 'steel' });
        for (const v of d.red) g.line([[-30, v], [30, v]], { w: 1.1 }); drum(g, d.check[0], d.check[1], 0, 52, 'valve');
        const gy = (d.globe[0] + d.globe[1]) / 2; g.path([['M', -F2.od / 2, d.globe[0]], ['L', F2.od / 2, d.globe[0]], ['L', F2.od / 2, d.globe[0] + 17], ['L', 40, d.globe[0] + 17], ['C', 40, gy - 50, 52, gy - 50, 56, gy - 48], ['L', 70, gy - 48], ['L', 70, gy + 48], ['L', 56, gy + 48], ['C', 52, gy + 50, 40, gy + 50, 40, d.globe[1] - 17], ['L', F2.od / 2, d.globe[1] - 17], ['L', F2.od / 2, d.globe[1]], ['L', -F2.od / 2, d.globe[1]], ['L', -F2.od / 2, d.globe[1] - 17], ['L', -40, d.globe[1] - 17], ['C', -40, gy + 50, -54, gy + 40, -54, gy], ['C', -54, gy - 40, -40, gy - 50, -40, d.globe[0] + 17], ['L', -F2.od / 2, d.globe[0] + 17], ['Z']], { f: 'steel' });
        g.rect(71, gy - 48, 88, gy + 48, { f: 'steel' }, 3); for (const v of [-36, 0, 36]) { g.rect(88, gy + v - 9, 99, gy + v + 9, { f: 'bolt', w: 0.8 }); } g.shape([[88, gy - 26], [118, gy - 22], [118, gy + 22], [88, gy + 26]], { f: 'steel' }); for (const v of [-19, 19]) g.line([[118, gy + v], [212, gy + v * 0.8]], { s: 'steel', t: 9 }); g.rect(118, gy - 30, 126, gy + 30, { f: 'bolt', w: 1 }, 2); g.rect(206, gy - 21, 222, gy + 21, { f: 'steel' }, 3); g.rect(126, gy - 6, ZF, gy + 6, { f: 'steel', w: 1 });
        g.rect(D.wheel.z - 9, gy - D.wheel.r, D.wheel.z + 9, gy + D.wheel.r, { f: 'wheel' }, 8); g.rect(222, gy - 16, D.wheel.z + 6, gy + 16, { f: 'wheel' }, 3);
        g.shape([[-F2.od / 2, d.face2], [F2.od / 2, d.face2], [F2.od / 2, d.face2 + F2.t], [39, d.face2 + F2.t], [39, d.face2 + 25], [30.2, d.face2 + 25], [30.2, d.end], [-30.2, d.end], [-30.2, d.face2 + 25], [-39, d.face2 + 25], [-39, d.face2 + F2.t], [-F2.od / 2, d.face2 + F2.t]], { f: 'steel' }); studsV(g, B.X - F15.t, d.wn + F15.t, 0, F15); studsV(g, d.face - F2.t, d.globe[0] + 17, 0, F2); studsV(g, d.globe[1] - 17, d.face2 + F2.t, 0, F2);
        const [, dy, dz] = D.gauge.d; g.circle(0, d.tap, 13, { f: 'bolt' }); drum(g, d.tap + 10, dy - 48, 0, 8, 'bolt'); g.rect(-20, dy - 52, dz - 6, dy + 52, { f: 'bolt' }, 6); g.rect(dz - 6, dy - 50, dz, dy + 50, { f: '#fbfbf7', w: 0.8 });
        g.curve([[0, 258], [-2, 240], [-38, 184], [-84, 112], [-104, 60], [-107, -60]], { s: 'steel', t: 9.5 }); drum(g, 262, 306, 0, 12, 'wheel'); g.rect(10, 276, 27, 290, { f: 'wheel', w: 0.8 }, 3);
      });
      g.dim([-B.E1 / 2, 118], [B.E1 / 2, 118], '2E1 152.4', -8); g.dim([-Bs.w, 20], [Bs.w, 20], '底座寬 381', -4); g.note([112, S - 30], [214, 330], '渦殼逆時針變大'); g.note([-60, S + 30], [-150, 395], '渦殼起點最窄');
    },
    top(g) {
      const f = (z) => -z; // the sheet puts +z (the front of the unit) at the bottom
      g.rect(Bs.x[0], f(Bs.w), Bs.x[1], f(-Bs.w), { f: 'base' }, 12); g.rect(Bs.x[0] + 12, f(Bs.w - 12), Bs.x[1] - 12, f(-Bs.w + 12), shade); for (const x of [Bs.x[0] + 32, 398, Bs.x[1] - 32]) for (const z of [-160, 160]) { g.circle(x, z, 15, { f: 'bolt', w: 1, sil: false }); g.circle(x, z, 8, { f: 'steel', w: 0.7, sil: false }); } g.rect(Bs.x[0] - 24, f(131), Bs.x[0], f(109), { f: 'steel' }, 2);
      g.rect(-26, f(-190), 26, f(-240), { f: 'base' }); g.rect(-14, f(-28), 14, f(-200), { f: 'base' }); g.rect(Pn.post - 70, f(-168), Pn.post + 70, f(ZB), { f: 'base' }); g.rect(Pn.post - 25, f(-190), Pn.post + 25, f(Pn.postZ - 25), { f: 'base' });
      for (const z of [-M.E, M.E]) { g.rect(552, z - 21, 705, z + 21, { f: 'motor' }, 3); for (const x of M.holes) g.circle(x, z, 9, { f: 'bolt', w: 0.8, sil: false }); }
      log(g, M.end, M.sh, 0, M.shaft, 'steel'); log(g, M.front, M.cowl, 0, M.r, 'motor'); for (let i = -9; i <= 9; i++) g.line([[530, M.r * Math.sin(i / 10 * Math.PI / 2)], [M.cowl - 4, M.r * Math.sin(i / 10 * Math.PI / 2)]], { w: 0.9, o: 0.7 }); g.shape([[M.front - 3, -62], [M.front - 3, 62], [512, 108], [530, M.r], [530, -M.r], [512, -108]], { f: 'motor' });
      g.shape([[M.cowl, -M.r], [M.back - 12, -M.r], [M.back, -M.r + 14], [M.back, M.r - 14], [M.back - 12, M.r], [M.cowl, M.r]], { f: 'motor' }); g.rect(560, f(-90), 660, f(-176), { f: 'motor' }, 5); g.circle(629, 0, 11, { f: 'motor', sil: false });
      g.rect(Pn.x[0], f(Pn.z[1]), Pn.x[1], f(Pn.z[0]), { f: 'panel' }, 6); for (const [x, c] of Pn.keys.map((x, i) => [x, ['valve', 'wheel', 'bolt', 'panel'][i]])) g.rect(x - 13, f(Pn.z[1] + 12), x + 13, f(Pn.z[1]), { f: c }, 3);
      g.rect(Gd.x[0], -Gd.w, Gd.x[1], Gd.w, { f: 'guard' }, 8); g.rect(Gd.x[0], -30, Gd.x[1], -14, light); for (const s of [-1, 1]) g.rect(Gd.x[0] + 14, s * (Gd.w + 9) - 9, Gd.x[1] - 14, s * (Gd.w + 9) + 9, { f: 'guard' }, 2); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) g.rect(Gd.x[0] + 22 + i * 18, s * 43 - 17, Gd.x[0] + 31 + i * 18, s * 43 + 17, { f: '#4a3c12', w: 0.6, sil: false }, 3);
      log(g, 284, Gd.x[0], 0, 24, 'steel'); g.rect(Fr.housing[0], -57, Fr.housing[1], 57, { f: 'frame' }, 2); g.shape([[Fr.x[0], -78], [137, -78], [142, -56], [264, -56], [270, -56], [282, -56], [282, 56], [142, 56], [137, 78], [Fr.x[0], 78]], { f: 'frame' }); g.rect(140, 18, 268, 32, light); g.circle(Fr.breather, 0, 13, { f: 'bolt', sil: false });
      const ox = Fr.oiler[0], oz = Fr.oiler[1]; g.rect(ox - 7, f(oz), ox + 7, f(50), { f: 'bolt' }); g.circle(ox, f(oz), 23, { f: 'glass' }); g.rect(Fr.sight - 17, f(66), Fr.sight + 17, f(54), { f: 'bolt' }, 3);
      const Ad = D.adapter; g.shape([[Ad.ring[0], -134], [Ad.ring[1], -134], [Ad.ring[1], -112], [70, -78], [96, -60], [111, -64], [111, -80], [124, -80], [124, 80], [111, 80], [111, 64], [96, 60], [70, 78], [Ad.ring[1], 112], [Ad.ring[1], 134], [Ad.ring[0], 134]], { f: 'frame' }); for (const v of [-121.5, -86, 0, 86, 121.5]) g.rect(52, v - 10, 66, v + 10, { f: 'bolt', w: 0.8 });
      g.path([['M', C.x0, -F3.od / 2], ['L', C.x0 + F3.t, -F3.od / 2], ['L', C.x0 + F3.t, -52], ['C', -64, -48, -60, -50, -52, -60], ['C', -40, -84, -34, -112, -22, -124], ['C', -10, -136, 8, -136, 18, -130], ['L', 18, -134], ['L', 34, -134], ['L', 34, 134], ['L', 18, 134], ['L', 18, 122], ['C', 8, 128, -10, 128, -22, 118], ['C', -34, 104, -40, 84, -52, 60], ['C', -60, 50, -64, 48, C.x0 + F3.t, 52], ['L', C.x0 + F3.t, F3.od / 2], ['L', C.x0, F3.od / 2], ['Z']], { f: 'steel' }); for (const z of [-1, 1]) g.rect(C.foot[0], z * 100, C.foot[1] - 30, z * 60, { f: 'steel' }, 2);
      g.rect(-12, f(150), 14, f(80), { f: 'bolt' }, 3); g.rect(-52, f(112), 6, f(100), { f: 'wheel', w: 0.8 }, 3);
      const s = P.suction; g.shape([[s.wn, -F3.od / 2], [s.wn - F3.t, -F3.od / 2], [s.wn - F3.t, -54], [s.red[0] + 14, -44.5], [s.red[0], -44.5], [s.red[1], -57.15], [s.face + 33, -57.15], [s.face + 33, -66], [s.face + 24, -68], [s.face + 24, -F4.od / 2], [s.face, -F4.od / 2], [s.face, F4.od / 2], [s.face + 24, F4.od / 2], [s.face + 24, 68], [s.face + 33, 66], [s.face + 33, 57.15], [s.red[1], 57.15], [s.red[0], 44.5], [s.red[0] + 14, 44.5], [s.wn - F3.t, 54], [s.wn - F3.t, F3.od / 2], [s.wn, F3.od / 2]], { f: 'steel' }); g.shape([[s.wn - F3.t, -54], [s.red[0], -44.5], [s.red[1], -57.15], [s.face + 33, -57.15], [s.face + 33, -30], [s.wn - F3.t, -24]], shade);
      g.shape([[s.face2, -F4.od / 2], [s.face2 - 24, -F4.od / 2], [s.face2 - 24, -68], [s.face2 - 33, -66], [s.face2 - 33, -57.15], [s.end, -57.15], [s.end, 57.15], [s.face2 - 33, 57.15], [s.face2 - 33, 66], [s.face2 - 24, 68], [s.face2 - 24, F4.od / 2], [s.face2, F4.od / 2]], { f: 'steel' }); g.rect(s.valve[1], -88, s.valve[0], 88, { f: 'valve' }, 3); studsH(g, C.x0 - D.gasket - F3.t, C.x0 + F3.t, 0, F3); studsH(g, s.face2 - 24, s.face + 24, 0, F4); for (const x of [s.wn - F3.t, s.face + 24, s.face2 - 24]) g.line([[x, -94], [x, 94]], { w: 1.1 });
      g.rect(-378 - 16, f(132), -378 + 16, f(86), { f: 'valve' }, 3); g.rect(-378 - 42, f(138), -378 + 42, f(130), { f: 'valve' }, 2); g.rect(-378 - 13, f(D.lever.z + 10), -378 + 13, f(D.lever.z - 12), { f: 'wheel' }, 6);
      const [sx2, , sz] = D.gauge.s, [dx, , dz] = D.gauge.d, R = D.gauge.r; for (const [x, z, b] of [[sx2, sz, -6], [dx, dz, -8]]) { g.rect(x - R, f(z), x + R, f(b), { f: 'bolt' }, 6); g.rect(x - 17, f(Math.max(z, 34)), x + 17, f(z - 2), { f: 'bolt', w: 0.8 }, 2); }
      g.rect(dx + 40, -9, -28, 9, { f: 'bolt' }, 3); g.curve([[-108, 52], [-114, 84], [-119, 107]], { s: 'steel', t: 9.5 });
      g.circle(0, 0, F2.od / 2, { f: 'steel' }); for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * 2 * Math.PI; g.circle(F2.bc / 2 * Math.cos(a), F2.bc / 2 * Math.sin(a), 13, { f: 'bolt', w: 1, sil: false }); } g.circle(0, 0, 30.2, { f: 'steel', sil: false }); g.circle(0, 0, 26.2, { f: '#26313a', sil: false });
      g.rect(-48, f(88), 48, f(70), { f: 'steel' }, 3); g.shape([[-26, f(88)], [26, f(88)], [22, f(118)], [-22, f(118)]], { f: 'steel' }); for (const x of [-19, 19]) g.line([[x, f(118)], [x * 0.8, f(212)]], { s: 'steel', t: 9 }); g.rect(-21, f(222), 21, f(206), { f: 'steel' }, 3); g.rect(-6, f(ZF), 6, f(118), { f: 'steel', w: 1 }); g.rect(-16, f(D.wheel.z + 6), 16, f(222), { f: 'wheel' }, 3); g.rect(-D.wheel.r, f(D.wheel.z + 9), D.wheel.r, f(D.wheel.z - 9), { f: 'wheel' }, 8);
      g.dim([Bs.x[0], 250], [Bs.x[1], 250], '底座長 990.6', -4); g.note([398, -40], [440, -250], '拆護罩 → 拆短管 → 轉子向右抽 80 mm');
    },
  },
});
