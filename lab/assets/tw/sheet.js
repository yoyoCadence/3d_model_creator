// 測溫井 — flanged tapered thermowell on an NPS 8 spool, with the family on a rack. Drawn before the model; model.js reads every number from D.
import { defineSheet } from '../../kit/sheet.js';

export const D = {
  // header pipe NPS 8 Sch 40, axis along z, flow towards +z. The window is cut in the -x side: a = degrees above the horizontal
  pipe: { od: 219.1, wall: 8.18, cy: 145, z0: -165, z1: 135 },
  window: { a0: -36, a1: 56, z0: -62, z1: 104, r: 15 },
  // nozzle NPS 1-1/2: pipe stub + welding neck flange, its face 150 mm above the pipe
  nozzle: { face: 404.6, od: 48.3, wall: 5.08, hole: 38.14 },
  flange: { od: 155.4, t: 20.6, rf: 73.2, rfh: 2, bc: 114.3, hole: 22.4, hub: 69.8, neckLen: 68.3 },         // B16.5, NPS 1-1/2 Class 300 RF
  gasket: { t: 3, id: 44.5, winding: 69.8, od: 95.2 },
  bolt: { d: 19.1, af: 31.8, len: 91 },
  // the well itself, measured from its raised face downwards
  well: { U: 270, root: 27, tip: 15.9, bore: 6.6, tipT: 6.4, bar: 31.8, fillet: 3, hub: 46, npt: 21.3, flats: 28.4 },
  rtd: { sheath: 6, hex: 27, neck: 21.3, neckH: 42, plate: 42, screws: 33 },                                   // measuring insert: sheath, neck nipple, terminal plate, screw spacing (DIN 43735)
  // connection head on the neck; heights from its underside. The gland points to -z, the hinge is on +x
  head: { r: 37, rim: 44, lidR: 39.5, top: 66, hinge: 43, boss: 17, gland: 26, glandR: 14, glandZ: 47, glandLen: 31, cable: [[0, 26, -70], [0, 24, -92], [0, 6, -106], [0, -26, -109]] },
  panel: { w: 156, h: 40, y: 28, x: -80, zc: -12 },                                                             // wake frequency readout, on the stand right under the window
  // plug on its chain: [distance from the axis, height] from the ring round the hub, over the flange edge, down
  chain: { az: 14, path: [[17.6, 450], [27, 438], [42, 431.8], [62, 431.4], [76, 431], [81, 425], [82, 412], [82, 380]], plugTop: 376, plugLen: 30 },
  saddle: { z: [-122, 98], t: 8, foot: [160, 42, 8], reach: 42 },
  // the family on the rack: x position, U length and what makes each one different
  rack: { x0: 156, x1: 408, depth: 88, base: 10, shelf: 262, shelfT: 6, post: 10, label: 26 },
  family: {
    threaded: { x: 193, af: 34.9, hex: 32, thread: 33.4, threadL: 25, q: 22.2, v: 12.7, step: 63.5, U: 190.5 },
    socket: { x: 247, head: 33.4, headL: 44.5, q: 22.2, U: 190.5 },
    vanstone: { x: 312, lip: 73.2, lipT: 9.5, head: 31.8, headL: 46, root: 27, tip: 15.9, U: 215 },
    strake: { x: 376, head: 33.4, headL: 44.5, root: 23.4, tip: 16, rib: 2.4, from: 38, pitch: 112, U: 225 },
  },
};

const { pipe: P, window: W, nozzle: N, flange: F, gasket: G, bolt: B, well: T, rtd: R, head: O, panel: L, chain: C, saddle: S, rack: K, family: Y } = D;
const Ro = P.od / 2, Ri = Ro - P.wall, rad = Math.PI / 180, FACE = N.face + G.t, BACK = FACE + F.t, HUB = BACK + T.hub, HB = HUB + R.neckH, TIP = FACE - T.U;
const thin = { w: 0.9 }, hid = { w: 1, dash: '6 4', s: '#4a5866' }, axis = { w: 0.8, dash: '14 4 3 4', s: '#8a5b4a' };
const arc = (r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * rad; return [r * Math.cos(a), P.cy + r * Math.sin(a)]; });

/** Everything that stands on the pipe, identical from the front and from the side (h = distance from the axis). */
function stack(g, { front }) {
  const f2 = F.od / 2, q = T.root / 2, v = T.tip / 2;
  // nozzle: stub, branch weld, butt weld, welding neck flange (face up)
  const neck = N.face - F.neckLen;
  g.rect(-N.od / 2, P.cy + Ro - 4, N.od / 2, neck, { f: 'pipe' });
  g.shape([[-N.od / 2 - 7, P.cy + Ro - (front ? 2.5 : 0)], [N.od / 2 + 7, P.cy + Ro - (front ? 2.5 : 0)], [N.od / 2, P.cy + Ro + 9], [-N.od / 2, P.cy + Ro + 9]], { f: '#5c7985', ...thin });
  g.shape([[-F.hub / 2 - 3, N.face - F.t], [F.hub / 2 + 3, N.face - F.t], [F.hub / 2, N.face - F.t - 4], [N.od / 2, neck + 11], [N.od / 2, neck], [-N.od / 2, neck], [-N.od / 2, neck + 11], [-F.hub / 2, N.face - F.t - 4]], { f: 'pipe' });
  g.rect(-N.od / 2 - 1.5, neck - 4, N.od / 2 + 1.5, neck + 4, { f: '#5c7985', ...thin }, 2);
  g.rect(-f2, N.face - F.t, f2, N.face - F.rfh, { f: 'pipe' }, 1.5); g.rect(-F.rf / 2, N.face - F.rfh, F.rf / 2, N.face, { f: 'pipe', ...thin });
  g.rect(-G.od / 2, N.face + 0.2, G.od / 2, FACE - 0.2, { f: 'gasket', ...thin });
  // the well: flange, seal weld, hub with wrench flats
  g.rect(-F.rf / 2, FACE, F.rf / 2, FACE + F.rfh, { f: 'steel', ...thin }); g.rect(-f2, FACE + F.rfh, f2, BACK, { f: 'forged' }, 1.5);
  g.shape([[-T.bar / 2 - 8, BACK], [T.bar / 2 + 8, BACK], [T.bar / 2, BACK + 8], [-T.bar / 2, BACK + 8]], { f: 'weld', ...thin });
  g.rect(-T.bar / 2, BACK + 8, T.bar / 2, HUB, { f: 'steel' }, 1.5);
  if (!front) g.rect(-11, HUB - 17, 11, HUB, { ...thin, sil: false, f: 'forged' }); else g.line([[-T.bar / 2, HUB - 17], [T.bar / 2, HUB - 17]], thin);
  // bolting: four studs astride the centre lines
  for (const s of [-1, 1]) { const h = s * F.bc / 2 * Math.SQRT1_2; g.rect(h - B.d / 2, N.face + G.t / 2 - B.len / 2, h + B.d / 2, N.face + G.t / 2 + B.len / 2, { f: 'bolt', ...thin }, 1); for (const [a, b] of [[BACK, BACK + B.d], [N.face - F.t - B.d, N.face - F.t]]) { g.rect(h - B.af / 2 - 1.5, a, h + B.af / 2 + 1.5, b, { f: 'bolt' }, 2.5); g.line([[h - 8, a + 1], [h - 8, b - 1]], { ...thin, s: '#7d838b' }); g.line([[h + 8, a + 1], [h + 8, b - 1]], { ...thin, s: '#7d838b' }); } }
  // neck nipple and connection head
  g.rect(-R.neck / 2, HUB, R.neck / 2, HB, { f: 'steel' }); g.rect(-R.hex / 2 - 1.6, HUB + 3, R.hex / 2 + 1.6, HUB + 15, { f: 'steel' }, 1.5);
  if (!front) { g.curve(O.cable.map(([, y, z]) => [z, HB + y]), { s: 'bolt', t: 8 }); g.rect(-O.glandZ - O.glandLen, HB + O.gland - 8.5, -O.glandZ, HB + O.gland + 8.5, { f: 'steel' }, 2); g.rect(-O.glandZ - 9, HB + O.gland - 13.5, -O.glandZ, HB + O.gland + 13.5, { f: 'steel' }, 1.5); g.rect(-O.glandZ, HB + O.gland - O.glandR, -28, HB + O.gland + O.glandR, { f: 'head' }, 2); }
  g.shape([[-O.boss, HB], [O.boss, HB], [O.boss + 1, HB + 7], [O.r - 6, HB + 13], [O.r - 1.5, HB + 20], [O.r, HB + O.rim], [-O.r, HB + O.rim], [-O.r + 1.5, HB + 20], [-O.r + 6, HB + 13], [-O.boss - 1, HB + 7]], { f: 'head' });
  g.path([['M', -O.lidR, HB + O.rim], ['L', O.lidR, HB + O.rim], ['L', O.lidR, HB + O.rim + 10], ['Q', O.lidR, HB + O.top - 2, O.lidR - 14, HB + O.top - 1], ['Q', 0, HB + O.top + 1, -O.lidR + 14, HB + O.top - 1], ['Q', -O.lidR, HB + O.top - 2, -O.lidR, HB + O.rim + 10], ['Z']], { f: 'head' });
  if (front) { g.circle(O.hinge, HB + O.rim, 5, { f: 'head' }); g.rect(-O.hinge - 5, HB + O.rim - 9, -O.hinge + 6, HB + O.rim + 12, { f: 'head' }, 3); g.rect(-O.hinge - 3.5, HB + O.rim + 12, -O.hinge + 3.5, HB + O.rim + 15, { f: 'steel', ...thin }, 1); }
  // shank, bore (hidden) and drill point
  if (front) {
    g.shape([[-q, P.cy + Ri + 0.5], [-v - 0.2, TIP + 1.2], [-v + 1.2, TIP], [v - 1.2, TIP], [v + 0.2, TIP + 1.2], [q - (q - v) * (FACE - P.cy - Ri) / T.U, P.cy + Ri + 0.5], [-(q - (q - v) * (FACE - P.cy - Ri) / T.U), P.cy + Ri + 0.5]].slice(1), { f: 'steel' });
  }
  const b = T.bore / 2, end = TIP + T.tipT;
  g.line([[-b, HUB - 24], [-b, end + 2], [0, end], [b, end + 2], [b, HUB - 24]], hid); g.rect(-R.plate / 2, HB + 19, R.plate / 2, HB + 33, { ...hid });
  g.line([[-T.npt / 2, HUB], [-T.npt / 2 + 0.6, HUB - 20], [T.npt / 2 - 0.6, HUB - 20], [T.npt / 2, HUB]], hid);
  g.line([[-q, FACE], [-v, TIP]], hid); g.line([[q, FACE], [v, TIP]], hid); g.line([[0, TIP - 14], [0, HB + O.top + 12]], axis);
}

const heads = (g, x, h, y0, y1, o) => g.rect(x - h, y0, x + h, y1, o, 1.2);

export default defineSheet({
  id: 'tw', title: '法蘭式推拔測溫井', sub: 'NPS 1-1/2 Class 300 RF　·　插入長度 U = 270 mm　·　內孔 Ø 6.6　·　裝在 NPS 8 管段，管壁開窗　·　全高 582 mm', unit: 'mm', grid: 50, layout: 'tall',
  bounds: { x: [-109.6, 408], y: [0, 582.2], z: [-165, 135] },
  palette: [
    { key: 'steel', name: '井體 316L 車削面', hex: '#c3c8cd' }, { key: 'forged', name: '法蘭 F316 鍛件', hex: '#a7adb3' }, { key: 'weld', name: '不鏽鋼銲道（回火色）', hex: '#b7a88a' },
    { key: 'pipe', name: '管段與管嘴 灰藍漆', hex: '#46626e' }, { key: 'inside', name: '管內壁', hex: '#6c7376' }, { key: 'cut', name: '開窗剖切面 紅', hex: '#c8402e' },
    { key: 'head', name: '接線盒 鋁鑄件銀灰漆', hex: '#a3adb4' }, { key: 'gasket', name: '纏繞墊片外環 綠（316L 色碼）', hex: '#2f8452' }, { key: 'bolt', name: 'B7 螺栓／2H 螺帽', hex: '#767c82' }, { key: 'brass', name: '螺塞與鏈條 黃銅', hex: '#c89c48' }, { key: 'rack', name: '展示架', hex: '#2c3036' },
  ],
  notes: ['拆元件不必停車；拆井身要先停車洩壓、鬆四個螺帽', 'U 從法蘭密封面量到尖端；尖端落在管內徑中間三分之一', '根部 Ø 27 → 尖端 Ø 15.9 直線推拔，根部留 R3 圓角', '桿身穿過法蘭全滲透焊，不是只在外側補一圈', '管嘴內徑 38.1 mm 要讓得過根部 27 mm', '開窗在管側，剖切面塗紅，讓浸入段看得見', '架上四支同比例：螺紋、承插焊、凡斯通、螺旋翼'],
  views: {
    front(g) {
      // saddles behind the pipe
      g.rect(-S.foot[0] / 2, 0, S.foot[0] / 2, S.foot[2], { f: 'rack' }, 2); g.shape([[-72, 8], [72, 8], ...arc(Ro + 3, -90 + S.reach, -90 - S.reach)], { f: 'rack' });
      // the pipe end: a ring you can look through
      const ring = (r, ccw) => { const a = arc(r, 0, ccw ? 360 : -360, 96); return [['M', ...a[0]], ...a.slice(1).map((p) => ['L', ...p]), ['Z']]; };
      g.path([...ring(Ro, true), ...ring(Ri, false)], { f: 'pipe' });
      g.line([[-Ro - 10, P.cy], [Ro + 10, P.cy]], axis);
      for (const k of [1, 2]) { const y = P.cy + Ri - 2 * Ri * k / 3, h = Math.sqrt(Ri * Ri - (y - P.cy) ** 2); g.line([[-h, y], [h, y]], { w: 1, dash: '3 4', s: '#2f7fa8' }); }
      stack(g, { front: true });
      g.line(arc(Ri, 180 - W.a0, 180 - W.a1).slice(1), { s: 'cut', w: 3 }); // where the window is
      // readout on the stand, chain and plug
      g.rect(L.x - 4, L.y - L.h / 2, L.x + 4, L.y + L.h / 2, { f: '#d9dcdd', ...thin }, 1);
      const cx = (r) => r * Math.sin(C.az * rad); g.curve(C.path.map(([r, y]) => [cx(r), y]), { s: 'brass', t: 3.6 });
      const px = cx(C.path.at(-1)[0]); g.rect(px - 12, C.plugTop - 11, px + 12, C.plugTop - 1, { f: 'brass' }, 1.5); g.rect(px - 10, C.plugTop - C.plugLen, px + 10, C.plugTop - 11, { f: 'brass' }, 1);
      // rack
      g.rect(K.x0, 0, K.x1, K.base, { f: 'rack' }, 3); for (const x of [K.x0 + 12, K.x1 - 12]) g.rect(x - K.post / 2, K.base, x + K.post / 2, K.shelf - K.shelfT, { f: 'steel' }); g.rect(K.x0, K.shelf - K.shelfT, K.x1, K.shelf, { f: 'rack' }, 1.5);
      const tapered = (x, r0, r1, y0, y1) => g.shape([[x - r0, y0], [x - r1, y1 + 1], [x - r1 + 1, y1], [x + r1 - 1, y1], [x + r1, y1 + 1], [x + r0, y0]], { f: 'steel' }), under = K.shelf - K.shelfT, y = K.shelf;
      { const a = Y.threaded, end = y - a.threadL - a.U; g.rect(a.x - a.af / 2 - 2.6, y, a.x + a.af / 2 + 2.6, y + a.hex, { f: 'steel' }, 2); g.line([[a.x - 10, y + 1], [a.x - 10, y + a.hex - 1]], thin); g.line([[a.x + 10, y + 1], [a.x + 10, y + a.hex - 1]], thin); g.rect(a.x - a.thread / 2 + 1, y - a.threadL, a.x + a.thread / 2 - 1, under, { f: 'steel' }); for (let k = 0; k < 8; k++) g.line([[a.x - 15.5, under - 1 - k * 2.2], [a.x + 15.5, under - 2 - k * 2.2]], { w: 0.6 }); g.rect(a.x - a.q / 2, end + a.step, a.x + a.q / 2, y - a.threadL, { f: 'steel' }); g.rect(a.x - a.v / 2, end, a.x + a.v / 2, end + a.step, { f: 'steel' }, 1); }
      { const a = Y.socket; heads(g, a.x, a.head / 2, y, y + a.headL, { f: 'steel' }); g.rect(a.x - a.q / 2, y - a.U, a.x + a.q / 2, under, { f: 'steel' }, 1); }
      { const a = Y.vanstone; heads(g, a.x, a.lip / 2, y, y + a.lipT, { f: 'steel' }); heads(g, a.x, a.head / 2, y + a.lipT, y + a.lipT + a.headL, { f: 'steel' }); tapered(a.x, a.root / 2, a.tip / 2, under, y - a.U); }
      { const a = Y.strake; heads(g, a.x, a.head / 2, y, y + a.headL, { f: 'steel' }); tapered(a.x, a.root / 2, a.tip / 2, under, y - a.U); const L = y - a.from - (y - a.U), r = (t) => a.root / 2 + (a.tip - a.root) / 2 * (a.from + L * t) / a.U + a.rib * 0.7; for (let j = 0; j < 3; j++) for (let k = 0; k < 6; k++) { const q = (t) => { const p = Math.PI * 2 * (t * L / a.pitch + j / 3); return [a.x + r(t) * Math.sin(p), y - a.from - L * t, Math.cos(p)]; }, run = Array.from({ length: 60 }, (_, i) => q(i / 59)); let seg = []; for (const p of [...run, [0, 0, -1]]) { if (p[2] > -0.15) seg.push([p[0], p[1]]); else { if (seg.length > 2 && k === 0) g.curve(seg, { s: 'forged', t: 3 }); seg = []; } } } }
      g.rect(K.x0 + 6, K.base, K.x1 - 6, K.base + K.label, { f: '#d9dcdd', ...thin }, 1.5); for (const k of [Y.threaded.x + 27, 279, 345]) g.line([[k, K.base + 3], [k, K.base + K.label - 3]], thin);
      g.dim([-24, FACE], [-24, TIP], 'U = 270', -106).dim([-Ro, 0], [-Ro, 582], '582', 48).dim([-F.od / 2, BACK], [F.od / 2, BACK], '法蘭 Ø 155.4', 172).dim([Ro - 4, P.cy + Ro], [Ro - 4, N.face], '150', -26).dim([K.x0, 0], [K.x1, 0], '252', -26).dim([-Ro, 0], [Ro, 0], 'NPS 8　Ø 219.1', -26)
        .note([Y.threaded.x, y + 26], [176, 420], '螺紋 1 NPT').note([Y.socket.x, y + 40], [254, 368], '承插焊 1″').note([Y.vanstone.x + 30, y + 6], [340, 392], '凡斯通（搭接）').note([Y.strake.x, y + 40], [384, 340], '螺旋翼').note([13, HUB - 8], [112, 478], '1/2 NPT 內螺紋').note([30, HB + 56], [112, 566], '掀蓋接線盒').note([24, P.cy - 33.8], [2, 76], '管徑中間 1/3');
    },
    side(g) {
      // rack beyond the pipe
      const F2 = { f: 'rack', s: '#6d757d' }; g.rect(-K.depth / 2, 0, K.depth / 2, K.base, F2, 2); g.rect(-9, K.base, 9, 40, { f: 'steel', ...thin }); g.shape([[42, K.base], [34, K.base + K.label], [21, K.base + K.label], [21, K.base]], { f: '#d9dcdd', ...thin }); g.rect(-31, K.shelf - K.shelfT, 31, K.shelf, F2, 1.5); g.rect(-Y.vanstone.lip / 2, K.shelf, Y.vanstone.lip / 2, K.shelf + Y.vanstone.lipT, { f: 'steel', ...thin });
      g.rect(S.z[0], 15.5, S.z[1], 24.5, { f: 'rack' }); 
      for (const z of S.z) { g.shape([[z - 23, 8], [z - 2, 8], [z - 2, 32], [z - 7, 32]], { f: 'rack' }); g.rect(z - S.foot[1] / 2, 0, z + S.foot[1] / 2, S.foot[2], { f: 'rack' }, 2); g.rect(z - S.t / 2, 8, z + S.t / 2, 80, { f: 'rack' }); }
      g.rect(L.zc - L.w / 2, L.y - L.h / 2, L.zc + L.w / 2, L.y + L.h / 2, { f: '#d9dcdd' }, 2); g.rect(L.zc - L.w / 2 + 4, L.y - L.h / 2 + 4, L.zc + L.w / 2 - 4, L.y + L.h / 2 - 4, { f: '#23303a', ...thin }, 1);
      g.rect(P.z0, P.cy - Ro, P.z1, P.cy + Ro, { f: 'pipe' });
      // the window: red cut edge, far wall behind, the shank hanging in it
      const y = (a, r) => P.cy + r * Math.sin(a * rad), [w0, w1] = [y(W.a0, Ro), y(W.a1, Ro)];
      g.rect(W.z0, w0, W.z1, w1, { f: 'cut' }, W.r); g.rect(W.z0 + 2, w0 + 5.5, W.z1 - 2, w1 - 7, { f: 'inside' }, W.r - 2);
      const q = (h) => T.root / 2 + (T.tip - T.root) / 2 * (FACE - h) / T.U; g.shape([[-q(w1 - 7), w1 - 7], [-T.tip / 2, TIP + 1], [-T.tip / 2 + 1, TIP], [T.tip / 2 - 1, TIP], [T.tip / 2, TIP + 1], [q(w1 - 7), w1 - 7]], { f: 'steel' });
      g.line([[P.z0 - 8, P.cy], [P.z1 + 8, P.cy]], axis);
      g.shape([[P.z0 + 18, 162], [P.z0 + 52, 162], [P.z0 + 52, 154], [P.z0 + 76, 170], [P.z0 + 52, 186], [P.z0 + 52, 178], [P.z0 + 18, 178]], { f: '#f0f1ec', ...thin, sil: false });
      stack(g, { front: false });
      const cz = (r) => r * Math.cos(C.az * rad); g.curve(C.path.map(([r, h]) => [cz(r), h]), { s: 'brass', t: 3.6 });
      const pz = cz(C.path.at(-1)[0]); g.rect(pz - 12, C.plugTop - 11, pz + 12, C.plugTop - 1, { f: 'brass' }, 1.5); g.rect(pz - 10, C.plugTop - C.plugLen, pz + 10, C.plugTop - 11, { f: 'brass' }, 1);
      g.dim([P.z0, 0], [P.z1, 0], '管段 300', -26).dim([W.z0, w0], [W.z1, w0], '開窗 166', -14).note([-F.od / 2, BACK - 9], [-118, 466], '法蘭周緣打鋼印').note([20, BACK + 4], [112, 486], '全滲透焊').note([G.od / 2, FACE - 1.5], [118, 440], '纏繞墊片').note([-24, P.cy + Ro + 5], [-96, 300], '管嘴開孔銲道').note([T.tip / 2, TIP + 6], [92, 118], '尖端厚 6.4').note([pz, 350], [112, 330], '螺塞與鏈條');
    },
    top(g) {
      const see = -Math.cos(W.a0 * rad) * Ro; g.shape([[-Ro, -P.z1], [Ro, -P.z1], [Ro, -P.z0], [-Ro, -P.z0], [-Ro, -W.z0], [see - 9, -W.z0], [see, -W.z0 - 12], [see, -W.z1 + 12], [see - 9, -W.z1], [-Ro, -W.z1]], { f: 'pipe' }); g.line([[0, -P.z1 - 8], [0, -P.z0 + 8]], axis);
      // the upper edge of the window shows from above
      const e0 = -Math.cos(W.a1 * rad) * Ro, e1 = -Math.cos(W.a1 * rad) * Ri; g.rect(see, -W.z1, e1, -W.z0, { f: 'inside', sil: false }, 4); g.rect(e0, -W.z1 + 8, e1, -W.z0 - 8, { f: 'cut', ...thin, sil: false });
      g.circle(0, 0, F.od / 2, { f: 'forged' }); g.circle(0, 0, F.od / 2 - 2, thin);
      for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2, x = F.bc / 2 * Math.cos(a), v = F.bc / 2 * Math.sin(a), hex = Array.from({ length: 6 }, (_, k) => { const t = k * Math.PI / 3 + a + 0.3; return [x + B.af / 2 / 0.866 * Math.cos(t), v + B.af / 2 / 0.866 * Math.sin(t)]; }); g.shape(hex, { f: 'bolt' }); g.circle(x, v, B.d / 2, { f: '#565b62', ...thin }); }
      g.circle(0, 0, T.bar / 2 + 8, { f: 'weld', ...thin }); g.circle(0, 0, T.bar / 2, { f: 'steel' });
      // connection head from above: gland and cable to the back, hinge on the right
      g.curve(O.cable.map(([x, , z]) => [x, -z]), { s: 'bolt', t: 8 }); g.rect(-8.5, O.glandZ, 8.5, O.glandZ + O.glandLen, { f: 'steel' }, 2); g.rect(-13.5, O.glandZ, 13.5, O.glandZ + 9, { f: 'steel' }, 1.5); g.rect(-O.glandR, 24, O.glandR, O.glandZ, { f: 'head' }, 2);
      g.rect(O.hinge - 6, -13, O.hinge + 5, 13, { f: 'head' }, 3); g.circle(-O.hinge, 0, 6, { f: 'head' }); g.circle(0, 0, O.lidR, { f: 'head' }); g.circle(0, 0, O.lidR - 12, thin); g.circle(-O.hinge, 0, 3.5, { f: 'steel', ...thin });
      const s = Math.sin(C.az * rad), c = Math.cos(C.az * rad); g.curve(C.path.map(([r]) => [r * s, -r * c]), { s: 'brass', t: 3.6 }); g.circle(82 * s, -82 * c, 11.5, { f: 'brass' });
      g.rect(K.x0, -K.depth / 2, K.x1, K.depth / 2, { f: 'rack' }, 4); g.rect(K.x0 + 6, -K.depth / 2 + 2, K.x1 - 6, -K.depth / 2 + 14, { f: '#d9dcdd', ...thin });
      g.rect(K.x0, -30, K.x1, 30, { f: 'rack' }, 4);
      { const a = Y.threaded, r = a.af / 1.732; g.shape(Array.from({ length: 6 }, (_, k) => [a.x + r * Math.cos(k * Math.PI / 3), r * Math.sin(k * Math.PI / 3)]), { f: 'steel' }); }
      g.circle(Y.vanstone.x, 0, Y.vanstone.lip / 2, { f: 'steel' });
      for (const [x, r] of [[Y.socket.x, 16.7], [Y.vanstone.x, 15.9], [Y.strake.x, 16.7]]) g.circle(x, 0, r, { f: 'steel' });
      for (const k of ['threaded', 'socket', 'vanstone', 'strake']) { g.circle(Y[k].x, 0, T.npt / 2, { f: '#8b9198', ...thin }); g.circle(Y[k].x, 0, T.bore / 2, { f: 'bolt', ...thin }); }
      g.dim([-F.bc / 2 * Math.SQRT1_2, F.bc / 2 * Math.SQRT1_2], [F.bc / 2 * Math.SQRT1_2, F.bc / 2 * Math.SQRT1_2], '4 孔　節圓 Ø 114.3', 62).note([Ro - 20, -110], [190, -110], '流向 ↓（朝前）').note([e1, -40], [-128, -100], '開窗');
    },
  },
});
