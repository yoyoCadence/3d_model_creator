// 氣動控制閥 — sheet of a cage-guided globe control valve with a spring-and-diaphragm actuator. Drawn before the model; model.js reads every number from D.
// Heights (y) in D are measured from the pipe centre line; D.cl is how high that line stands above the ground.
import { defineSheet } from '../../kit/sheet.js';
import { flangeDim, PIPE } from '../../kit/eng.js';

export const D = {
  cl: 172, travel: 51, ff: 368, bore: 101.6,
  flange: flangeDim(4, 300), pipe: { od: PIPE[4].od, id: PIPE[4].od - 2 * PIPE[4][40], end: 342 }, gasket: 3.2,
  // The body casting: two cores (the passages) and a wall round them. Stations [x, centre y, half height, half width (z)].
  body: {
    inlet: [[-184, 0, 50.8, 50.8], [-150, 0, 50.8, 50.8], [-120, 6, 49, 54], [-92, 14, 45, 64], [-62, 19, 38, 78], [-24, 19, 36, 80], [6, 19, 30, 68], [30, 19, 20, 44]],
    outlet: [[-40, -74, 22, 36], [-10, -75, 32, 55], [16, -76, 38, 67], [50, -74, 38, 68], [80, -64, 40, 62], [110, -40, 46, 56], [138, -13, 50, 52], [158, 0, 50.8, 50.8], [184, 0, 50.8, 50.8]],
    gallery: { x: -8, y0: -18, y1: 56, r: 86, round: 14 }, bowl: { x: 4, y: -70, rx: 74, ry: 44, rz: 72 }, wall: 14,
    neck: { r: 113, y0: 84, y1: 116 }, drain: { r: 21, y: -134 },
    guide: 66.3, counter: [74, 99.8], recess: [88, 113.6], web: [60, 67.2, -24.6], // bores [r, floor]: cage guide, cage flange, bonnet gasket, seat ring
    outline: { // what the casting looks like from the front, flange to flange
      top: [[-152, 66], [-138, 67], [-122, 71], [-109, 80], [-113, 90], [-113, 116], [113, 116], [113, 90], [100, 78], [96, 60], [97, 44], [106, 34], [120, 38], [136, 53], [152, 66]],
      bottom: [[152, -66], [138, -79], [118, -97], [92, -114], [60, -125], [21, -128], [21, -134], [-21, -134], [-21, -127], [-50, -116], [-74, -94], [-92, -70], [-112, -60], [-132, -61], [-152, -66]],
    },
  },
  // Turned parts as closed half profiles [r, y]; the section drawing and the lathes use the same lists.
  seat: [[52.5, -44], [59.7, -44], [59.7, -22.4], [66.9, -22.4], [66.9, -15], [56.5, -15], [52.5, -19]],
  plug: { r: 55.35, y0: -20.2, y1: 54, ring: [43.5, 49.5, 50.3], cup: 43, web: [12, 32], top: 41, hub: 17, holes: [29, 7.5, 4] },
  cage: { r0: 55.6, r1: 66, y0: -14.8, y1: 108, lip: [72.6, 100.2], win: [-12.5, 38.5], count: 4, half: [5, 36] }, // window half width at the bottom and at the top, mm along the wall
  bonnet: { r: 112, y0: 116.1, y1: 150, spigot: [73.6, 112.2], neck: [[70, 150], [68.5, 153], [61, 163], [54, 176], [51, 184], [51, 189]], seat: 190, boss: 35.5, top: 256, bore: 6.7, box: [12.75, 168], bc: 93, n: 8, studs: [86, 181] },
  packing: { flange: [264.2, 276, 38, 18], studs: 27, studTop: 297 },
  stem: { r: 6.35, y0: 13, y1: 368 }, nuts: [316, 332], disc: { r: 31, y: 332.2 }, block: { y0: 336, y1: 404, w: 23, d: 20 }, pin: 370,
  rod: { r: 9.55, y0: 374, y1: 806 }, adjuster: { y0: 474, y1: 506, r: 25 }, springSeat: { y: 506.2, r: 70 },
  spring: { r: 56, wire: 19, y0: 514.2, y1: 771.8, turns: 7.5 }, // 5.5 active turns: about 165 N/mm, which is what 677 cm2 needs to travel 51 mm between 0.8 and 2.1 bar
  // leg: [y, x of the web, half width in z]; barrel: [y, outer radius]
  yoke: { collar: [57, 190.2, 224], lock: [50, 224.3, 246], leg: [[196, 47, 26], [226, 62, 25], [262, 70, 25], [350, 77, 28], [450, 82, 35], [520, 83, 42]], legT: 9, rib: 16, barrel: [[452, 85], [540, 90], [772, 98]], wall: 10, crown: 548, plate: [108, 772, 790], port: 781 },
  casing: { r: 203, t: 4, rim: 832, bc: 190, n: 20,
    low: [[28, 790.2], [104, 790.2], [112, 792.4], [160, 821], [169, 827.8], [203, 827.8]], up: [[203, 839.6], [171, 839.6], [164.5, 843], [161, 852], [152, 877], [141, 891], [122, 898.5], [70, 903], [17, 904.5]], vent: 932 },
  diaphragm: { t: 3.5, plate: 134, hold: 168, centre: 805 }, dplate: { r: 134, y: 808.7, t: 5, lip: 824 },
  pos: { x0: 98, x1: 236, y0: 336, y1: 480, z0: 62, z1: 146, shaft: [158, 395.5], arm: 45, pads: [[77, 345], [84, 445]], gauges: [[134, 362], [196, 362]], gr: 24 },
  reg: { x: 269, z: 104, w: 58, y: [318, 382, 424, 478, 502] },
  stand: { x: 308, w: 56, d: 124 },
};
/** Height of the diaphragm's under side at radius r when the valve is closed: flat under the plate, one rolled convolution, flat under the rim. */
export function rollY(r) { const t = Math.min(1, Math.max(0, (r - D.diaphragm.plate) / (D.diaphragm.hold - D.diaphragm.plate))), k = t * t * (3 - 2 * t); return D.diaphragm.centre + (D.casing.rim - D.diaphragm.centre) * k + 7 * Math.sin(Math.PI * t); }

const B = D.body, C = D.casing, Yk = D.yoke, P = D.pos, F = D.flange, R = D.reg;
const ink = '#1d2733', bodyDk = '#7b888e', bodyLit = '#b1bbbf', stand = '#6d7377', posLit = '#53657d', shade = { f: '#0b1620', s: 'none', o: 0.16, sil: false }, light = { f: '#ffffff', s: 'none', o: 0.24, sil: false };
const mir = (p) => [...p, ...p.slice().reverse().map(([a, b]) => [-a, b])];

// ---- small drawing helpers
/** Upright round part: fill, then a shadow side and a light streak, so that it reads as round. */
function drum(g, r, y0, y1, f, r2 = r) { g.shape([[-r, y0], [r, y0], [r2, y1], [-r2, y1]], { f }); g.shape([[r * 0.5, y0], [r, y0], [r2, y1], [r2 * 0.5, y1]], shade); g.shape([[-r * 0.66, y0], [-r * 0.42, y0], [-r2 * 0.42, y1], [-r2 * 0.66, y1]], light); }
/** The same lying along h. */
function log(g, h0, h1, v, r, f) { g.rect(h0, v - r, h1, v + r, { f }); g.rect(h0, v - r, h1, v - r * 0.5, shade); g.rect(h0, v + r * 0.42, h1, v + r * 0.66, light); }
function nut(g, x, y, w, h, f = 'bolt') { g.rect(x - w / 2, y, x + w / 2, y + h, { f, w: 1 }, 1.5); for (const k of [-0.24, 0.24]) g.line([[x + w * k, y + 0.8], [x + w * k, y + h - 0.8]], { w: 0.7 }); }
function nutH(g, x, y, w, h) { g.rect(x, y - w / 2, x + h, y + w / 2, { f: 'bolt', w: 1 }, 1.5); for (const k of [-0.24, 0.24]) g.line([[x + h * 0.06, y + w * k], [x + h * 0.94, y + w * k]], { w: 0.7 }); }
function hexFace(g, x, y, r, rot = 0) { g.shape([0, 1, 2, 3, 4, 5].map((k) => [x + r * Math.cos(k * Math.PI / 3 + rot), y + r * Math.sin(k * Math.PI / 3 + rot)]), { f: 'bolt', w: 1 }); }
function gauge(g, x, y, r, a) { g.circle(x, y, r, { f: 'bolt' }); g.circle(x, y, r * 0.84, { f: '#fbfbf7', w: 0.8 }); const at = (k, q) => { const t = (225 - q * 270) * Math.PI / 180; return [x + r * k * Math.cos(t), y + r * k * Math.sin(t)]; }; for (let i = 0; i <= 8; i++) g.line([at(0.64, i / 8), at(0.78, i / 8)], { w: 0.9 }); g.line([[x, y], at(0.66, a)], { s: '#b3402a', w: 1.6 }); g.circle(x, y, r * 0.1, { f: ink }); }

// ---- pieces shared by the views
const legSide = (s) => [...Yk.leg.map(([y, x]) => [s * (x + Yk.legT), y]), ...Yk.leg.map(([y, x]) => [s * (x - Yk.legT), y]).reverse()];
const legRib = (s) => [...Yk.leg.map(([y, x]) => [s * (x + Yk.legT + (y > 210 && y < 480 ? 7 : 1)), y]), ...Yk.leg.map(([y, x]) => [s * (x + Yk.legT), y]).reverse()];
function casing(g) {
  drum(g, 13, 900, 914, 'steel'); g.shape([[-19, 914], [19, 914], [19, 921], [11, C.vent], [-11, C.vent], [-19, 921]], { f: 'steel' });
  g.shape(mir(C.low), { f: 'act' }); g.shape([[104, 790.2], [112, 792.4], [160, 821], [169, 827.8], [80, 827.8], [60, 790.2]], shade); g.shape(mir(C.up), { f: 'act' });
  g.shape([[70, 839.6], [171, 839.6], [161, 852], [152, 877], [141, 891], [122, 898.5], [70, 903]], shade); g.curve([[-150, 866], [-138, 883], [-118, 891], [-60, 896]], { s: '#ffffff', w: 5, o: 0.3 });
  g.rect(-203, 827.8, 203, 832, { f: 'act' }); g.rect(-202, 832, 202, 835.6, { f: 'rubber' }); g.rect(-203, 835.6, 203, 839.6, { f: 'act' });
  for (let i = 0; i < 10; i++) { const x = C.bc * Math.cos((i + 0.5) / 10 * Math.PI); nut(g, x, 839.6, 16, 7); nut(g, x, 818.4, 16, 9.4); }
}
function bonnet(g) {
  for (const a of [0, 45, 90, 135, 180]) { const x = D.bonnet.bc * Math.cos(a * Math.PI / 180); g.rect(x - 9.5, 168, x + 9.5, 181, { f: 'bolt', w: 1 }); }
  g.shape(mir([[74, 150], ...D.bonnet.neck.slice(1), [51, 190]]), { f: bodyDk }); g.shape([[30, 150], [74, 150], ...D.bonnet.neck.slice(1), [51, 190], [26, 190]], shade); drum(g, D.bonnet.r, 116, 150, bodyDk);
  for (const a of [0, 45, 90, 135, 180]) nut(g, D.bonnet.bc * Math.cos(a * Math.PI / 180), 150, 33, 19);
}
function spool(g, s) { // companion flange, pipe stub, joint bolts, saddle; s = +1 / -1
  const f = 184 + D.gasket, x = (v) => s * v, r = D.pipe.od / 2, S = D.stand.x;
  g.rect(x(S - 28), -172, x(S + 28), -162, { f: stand }); for (const k of [-1, 1]) g.shape([[x(S + k * 22), -162], [x(S + k * 6), -162], [x(S + k * 6), -92]], { f: stand }); g.rect(x(S - 6), -162, x(S + 6), -62, { f: stand });
  log(g, x(f + F.len - 8), x(D.pipe.end), 0, r, 'pipe'); g.rect(x(S - 24), -r - 6, x(S + 24), -r * 0.5, { f: stand }, 3); for (const k of [-1, 1]) g.rect(x(S + k * 12 - 4), -r * 0.5, x(S + k * 12 + 4), r + 7, { f: 'bolt', w: 1 }, 3);
  const hub = [[x(f + F.t), F.hub / 2], [x(f + F.len - 18), r], [x(f + F.len), r]]; g.shape([...hub, ...hub.slice().reverse().map(([a, b]) => [a, -b])], { f: 'pipe' }); g.shape([...hub.map(([a, b]) => [a, -b]), [x(f + F.len), -r * 0.5], [x(f + F.t), -36]], shade);
  g.rect(x(f), -F.rf / 2, x(f + 2), F.rf / 2, { f: 'steel', w: 1 }); g.rect(x(184), -74, x(f), 74, { f: 'gasket', w: 1 }); log(g, x(f + 2), x(f + F.t), 0, F.od / 2, 'pipe');
  for (const a of [22.5, 67.5, -22.5, -67.5]) { const y = F.bc / 2 * Math.sin(a * Math.PI / 180); g.rect(x(184 - F.t - 26), y - 9, x(184 - F.t), y + 9, { f: 'bolt', w: 1 }); g.rect(x(182), y - 9.5, x(f + 2), y + 9.5, { f: 'bolt', w: 1 }); g.rect(x(f + F.t), y - 9, x(f + F.t + 26), y + 9, { f: 'bolt', w: 1 }); nutH(g, x(184 - F.t - 19), y, 33, s * 19); nutH(g, x(f + F.t), y, 33, s * 19); }
}

export default defineSheet({
  id: 'cv', title: '氣動控制閥', sub: 'NPS 4　Class 300 RF 籠式球體閥　·　彈簧膜片致動器（反作用，失效關閉）　·　數位定位器　·　全高約 1104 mm', unit: 'mm', grid: 50, layout: 'tall',
  bounds: { x: [-342, 352], y: [0, D.cl + C.vent], z: [-203, 203] },
  palette: [
    { key: 'body', name: '閥體 灰漆鑄鋼', hex: '#8f9ba0' }, { key: 'act', name: '致動器 綠漆', hex: '#2f756d' }, { key: 'pos', name: '定位器 深藍灰', hex: '#3d4c60' }, { key: 'steel', name: '不鏽鋼與加工面', hex: '#c6ccd0' }, { key: 'bolt', name: '螺栓螺帽', hex: '#9a9fa3' }, { key: 'pipe', name: '配管（示意）', hex: '#a9a79f' },
    { key: 'cage', name: '剖面：閥籠', hex: '#e2b13c' }, { key: 'plug', name: '剖面：閥塞', hex: '#4f8fc9' }, { key: 'seat', name: '剖面：閥座環', hex: '#cf5a45' }, { key: 'gasket', name: '墊片', hex: '#c9713a' }, { key: 'ptfe', name: '填料與密封環 PTFE', hex: '#f2efe4' }, { key: 'rubber', name: '膜片 橡膠', hex: '#34373b' }, { key: 'spring', name: '致動彈簧', hex: '#c8452f' },
  ],
  notes: ['流道是 S 形：入口上升到閥籠外圍，往下穿過閥座，再由下腔升回管線中心', '膜片外殼最大，中段的軛最細，閥體最重：上大、中細、下寬', '空氣進「下」膜室頂起膜片；彈簧在軛筒內往下推，失氣即關閉', '閥塞、閥桿、連接塊、指針、彈簧座、膜片盤是同一組，一起走 51 mm', '螺栓、墊片、填料都要有，位置要能裝得起來'],
  views: {
    front(g) {
      g.at(0, D.cl, {}, (g) => {
        spool(g, 1); spool(g, -1); casing(g);
        // spring, seat and adjuster seen through the yoke window
        g.rect(-80, 470, 80, 556, { f: '#1c2928', s: 'none', sil: false }); g.line([[-62, 526], [62, 540]], { s: 'spring', t: D.spring.wire, sil: false });
        drum(g, D.rod.r, D.rod.y0, 480, 'steel'); drum(g, D.springSeat.r, D.springSeat.y, 519, 'steel'); drum(g, D.adjuster.r, D.adjuster.y0, D.adjuster.y1, 'bolt'); for (const x of [-14, 14]) g.line([[x, 476], [x, 504]], { w: 0.8 });
        // yoke
        drum(g, Yk.plate[0], Yk.plate[1], Yk.plate[2], 'act'); const [b0, b1, b2] = Yk.barrel;
        g.path([['M', -b0[1], b0[0]], ['L', -b1[1], b1[0]], ['L', -b2[1], b2[0]], ['L', b2[1], b2[0]], ['L', b1[1], b1[0]], ['L', b0[1], b0[0]], ['L', 75, 450], ['L', 78, 504], ['C', 72, 536, 40, Yk.crown, 0, Yk.crown], ['C', -40, Yk.crown, -72, 536, -78, 504], ['L', -75, 450], ['Z']], { f: 'act' });
        g.shape([[46, 550], [b1[1] - 4, 534], [b1[1], 540], [b2[1], 772], [52, 772]], shade); g.shape([[-60, 552], [-40, 556], [-44, 772], [-66, 772]], light);
        for (const s of [-1, 1]) { g.shape(legRib(s), { f: 'act' }); g.shape(legSide(s), { f: 'act' }); g.shape(legRib(s), shade); }
        g.shape(mir([[Yk.collar[0], Yk.collar[1]], [Yk.collar[0] + 2, 214], [Yk.collar[0] - 4, Yk.collar[2]]]), { f: 'act' }); g.shape([[28, 190.2], [57, 190.2], [59, 214], [53, 224], [28, 224]], shade);
        g.rect(-38, 640, 38, 690, { f: 'steel', w: 1, sil: false }, 3); for (const y of [650, 660, 670, 680]) g.line([[-31, y], [y === 680 ? 31 : 20, y]], { w: 1.2, s: '#55606a' });
        // locknut, packing flange, stem, connector
        drum(g, Yk.lock[0], Yk.lock[1], Yk.lock[2], 'bolt'); for (const x of [-38, -14, 14, 38]) g.line([[x, 226], [x, 244]], { w: 1 }); drum(g, D.bonnet.boss, 246, D.bonnet.top, 'steel'); drum(g, 17, 256, 264, 'steel');
        for (const s of [-1, 1]) g.rect(s * 27 - 5, 256, s * 27 + 5, D.packing.studTop, { f: 'bolt', w: 1 }); g.rect(-38, 264, 38, 276, { f: 'steel' }, 3); for (const s of [-1, 1]) nut(g, s * 27, 276, 17, 10);
        drum(g, D.stem.r, 276, 336, 'steel'); nut(g, 0, 316, 21, 7.6); nut(g, 0, 324, 21, 7.6); g.shape(mir([[28, 332], [31, 333.6], [28, 335.6]]), { f: 'seat', w: 1 });
        g.rect(-D.block.w, D.block.y0, D.block.w, D.block.y1, { f: 'steel' }, 3); for (const y of [347, 393]) for (const x of [-15, 15]) { g.circle(x, y, 5.5, { f: 'bolt', w: 1 }); g.circle(x, y, 2.6, { f: ink, w: 0.5 }); }
        g.rect(-66, 318, -34, 402, { f: '#f1f1ea', w: 1 }, 2); for (let i = 0; i <= 10; i++) g.line([[-35, 333.6 + i * 5.1], [i % 5 ? -42 : -49, 333.6 + i * 5.1]], { w: i % 5 ? 0.8 : 1.5 });
        // bracket, feedback arm, positioner, gauges, regulator, tubing
        g.rect(66, 332, 112, 458, { f: 'steel' }, 6); for (const [x, y] of P.pads) hexFace(g, x, y, 9);
        g.shape([[158, 404], [158, 387], [-12, 363.5], [-12, 376.5]], { f: 'steel' }); g.line([[-7, 369.6], [14, 372.6]], { s: ink, w: 2.4 }); g.circle(0, D.pin, 4, { f: 'bolt' });
        g.curve([[205, 480], [205, 560], [204, 690], [188, 752], [150, Yk.port], [118, Yk.port]], { s: 'steel', t: 9.5 }); g.rect(106, 770, 124, 792, { f: 'act' }, 3); g.rect(124, 772, 146, 790, { f: 'bolt' }, 2); g.rect(195, 480, 215, 502, { f: 'bolt' }, 2);
        g.curve([[166, 336], [166, 300], [168, 262]], { s: '#24282c', t: 9 }); g.rect(154, 312, 178, 336, { f: 'bolt' }, 3);
        g.rect(P.x0, P.y0, P.x1, P.y1, { f: 'pos' }, 14); g.rect(P.x0 + 6, 393, P.x1 - 6, P.y1 - 6, { f: posLit, sil: false }, 12); g.rect(P.x0 + 34, 412, P.x1 - 34, 458, { f: 'steel', w: 1, sil: false }, 3); for (const y of [422, 432, 443]) g.line([[P.x0 + 41, y], [P.x1 - (y === 443 ? 41 : 60), y]], { w: 1.3, s: '#55606a' });
        for (const x of [114, 220]) for (const y of [405, 468]) { g.circle(x, y, 5, { f: 'bolt', w: 1 }); g.circle(x, y, 2, { f: ink, w: 0.4 }); }
        gauge(g, ...P.gauges[0], P.gr, 0.6); gauge(g, ...P.gauges[1], P.gr, 0.02);
        g.rect(236, 394, 246, 412, { f: 'bolt' }); g.at(R.x, 0, {}, (g) => { g.rect(-5, R.y[0] - 9, 5, R.y[0], { f: 'bolt' }, 2); drum(g, 23, R.y[0], R.y[1], 'steel'); g.rect(-R.w / 2, R.y[1], R.w / 2, R.y[2], { f: 'pos' }, 5); drum(g, 24, R.y[2], R.y[3], 'pos', 18); drum(g, 11, R.y[3], R.y[4], 'bolt'); });
        g.curve([[318, 403], [334, 400], [340, 384], [340, 300]], { s: 'steel', t: 9.5 }); g.rect(298, 393, 322, 413, { f: 'bolt' }, 2);
        // bonnet and body
        bonnet(g);
        g.shape([...B.outline.top, ...B.outline.bottom], { f: 'body', s: 'body', w: 1 }); g.curve(B.outline.top.slice(0, 5), {}); g.line([[-113, 90], [-113, 116], [113, 116], [113, 90]], {}); g.curve(B.outline.top.slice(7), {}); g.curve(B.outline.bottom.slice(0, 6), {}); g.line(B.outline.bottom.slice(5, 9), {}); g.curve(B.outline.bottom.slice(8), {});
        g.shape([[-113, 91], [113, 91], [102, 80], [-108, 80]], shade); g.shape([[56, 91], [113, 91], [113, 116], [56, 116]], shade);
        g.blob([[-70, -96], [-20, -112], [50, -110], [100, -92], [134, -68], [112, -82], [90, -108], [60, -121], [0, -124], [-46, -114]], shade); g.blob([[-140, 44], [-100, 58], [-50, 62], [20, 58], [-30, 48], [-100, 40]], light);
        g.curve([[-96, -46], [-66, -28], [-14, -32], [40, -16], [92, 18]], { s: '#56636a', w: 1.3 }); g.curve([[-90, -50], [-62, -34], [-12, -38], [44, -22], [94, 10]], { s: '#ffffff', w: 2, o: 0.25 }); // where the upper gallery folds into the lower bowl
        for (const s of [-1, 1]) { log(g, s * (184 - F.t), s * 182, 0, F.od / 2, 'body'); g.rect(s * 182, -F.rf / 2, s * 184, F.rf / 2, { f: 'steel', w: 1 }); }
        g.shape([[-46, 15], [18, 15], [18, 5], [48, 20], [18, 35], [18, 25], [-46, 25]], { f: bodyLit, w: 1, sil: false }); nut(g, 0, -143, 22, 9);
      });
      const c = D.cl; g.dim([-184, c - 127], [184, c - 127], '面對面 368', -92).dim([-203, c + 838], [203, c + 838], '膜片外殼 Ø 406', 122).dim([-342, 0], [-342, c], '172', 26).dim([-342, c], [-342, c + 116], '116', 26).dim([-342, c + 116], [-342, c + 790], '閥帽至外殼 674', 26).dim([-342, 0], [-342, c + C.vent], '全高 1104', 66)
        .note([-60, c + 372], [-150, c + 420], '行程指示尺').note([-92, c + 660], [-150, c + 700], '軛（內藏彈簧）').note([268, c + 470], [286, c + 560], '過濾調壓器').note([204, c + 640], [250, c + 690], '輸出氣管');
    },
    side(g) { // from -x: h = z, the positioner side points right
      g.at(0, D.cl, {}, (g) => {
        const r = D.pipe.od / 2;
        g.curve([[104, 480], [104, 640], [92, 742], [40, 780], [0, 781]], { s: 'steel', t: 9.5 }); g.rect(94, 480, 114, 502, { f: 'bolt' }, 2); g.curve([[104, 336], [104, 300], [104, 262]], { s: '#24282c', t: 9 }); g.rect(92, 312, 116, 336, { f: 'bolt' }, 3);
        g.at(R.z, 0, {}, (g) => { g.rect(-5, R.y[0] - 9, 5, R.y[0], { f: 'bolt' }, 2); drum(g, 23, R.y[0], R.y[1], 'steel'); drum(g, 24, R.y[2], R.y[3], 'pos', 18); drum(g, 11, R.y[3], R.y[4], 'bolt'); });
        g.rect(P.z1 - 6, 340, P.z1 + 17, 384, { f: 'bolt' }, 3); g.rect(P.z0, P.y0, P.z1, P.y1, { f: 'pos' }, 8); g.rect(P.z1 - 22, 393, P.z1 + 8, 474, { f: posLit }, 9); g.rect(P.z0 + 4, 342, P.z0 + 16, 474, shade);
        casing(g); drum(g, Yk.plate[0], Yk.plate[1], Yk.plate[2], 'act');
        // the leg faces us: a wide web with a rib down the middle, spreading into the barrel
        g.rect(20.4, 366, 52, 374, { f: 'bolt', w: 1 }); g.rect(42, 338, 48, 412, { f: 'steel', w: 1 }, 2); g.rect(28, 336, 56, 354, { f: 'bolt', w: 1 }); g.rect(32, 436, 56, 454, { f: 'bolt', w: 1 }); g.rect(56, 332, 62, 458, { f: 'steel', w: 1 });
        const L = Yk.leg, [, b1, b2] = Yk.barrel; g.shape([...L.map(([y, , z]) => [-z, y]), [-66, 536], [-b1[1], 556], [-b2[1], 772], [b2[1], 772], [b1[1], 556], [66, 536], ...L.slice().reverse().map(([y, , z]) => [z, y])], { f: 'act' });
        g.shape([[44, 556], [b1[1], 556], [b2[1], 772], [52, 772]], shade); g.shape([[-62, 556], [-40, 556], [-44, 772], [-68, 772]], light); g.shape([[-6, 236], [-6, 520], [0, 538], [6, 520], [6, 236]], { f: 'act', w: 1 }); g.rect(1, 236, 6, 520, shade);
        g.shape(mir([[Yk.collar[0], Yk.collar[1]], [Yk.collar[0] + 2, 214], [Yk.collar[0] - 4, Yk.collar[2]]]), { f: 'act' }); g.rect(-26, 190.2, 26, 226, { f: 'act' });
        // bonnet and body, then the companion flange and the cut pipe in front of them
        bonnet(g); drum(g, B.neck.r, 90, 116, 'body'); g.shape(mir([[100, 60], [113, 90]]), { f: 'body' }); g.rect(-21, -134, 21, -100, { f: 'body' }); nut(g, 0, -143, 22, 9);
        g.rect(-62, -172, 62, -162, { f: stand }); g.shape([[-44, -162], [44, -162], [54, -30], [-54, -30]], { f: stand });
        g.circle(0, 0, F.od / 2, { f: 'pipe', w: 2 }); g.circle(0, 0, F.od / 2 - 4, { s: '#ffffff', w: 2, o: 0.4 });
        for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2, x = F.bc / 2 * Math.cos(a), y = F.bc / 2 * Math.sin(a); hexFace(g, x, y, 18, i * 0.4); g.circle(x, y, 9.5, { f: 'steel', w: 1 }); }
        g.circle(0, 0, F.hub / 2, { f: '#9b998f' }); g.path([['M', -r - 6, 0], ['C', -r - 6, -35, -35, -r - 6, 0, -r - 6], ['C', 35, -r - 6, r + 6, -35, r + 6, 0], ['L', r, 0], ['C', r, -31, 31, -r, 0, -r], ['C', -31, -r, -r, -31, -r, 0], ['Z']], { f: stand }); g.path([['M', -r - 4, -40], ['L', -r - 4, 0], ['C', -r - 4, 34, -34, r + 4, 0, r + 4], ['C', 34, r + 4, r + 4, 34, r + 4, 0], ['L', r + 4, -40]], { s: 'bolt', t: 7 });
        g.circle(0, 0, r, { f: 'steel', w: 2 }); g.circle(0, 0, D.pipe.id / 2, { f: '#3a4046', w: 1.4 }); g.circle(-2, -2, 40, { f: '#23282d', s: 'none' });
      });
      const c = D.cl; g.dim([-127, c], [127, c], '法蘭 Ø 254', -262).dim([0, c + 395], [104, c + 395], '104', -170).note([4, c + 300], [130, c + 262], '軛腳（中間有筋）').note([128, c + 440], [150, c + 540], '定位器').note([-96, c + 134], [-140, c + 230], '閥帽螺樁 8 支');
    },
    back(g) { // section on the centre plane, looked at from behind: the flow runs from right to left here
      const cut = (g, half, o) => { g.shape(half, o); g.shape(half.map(([a, b]) => [-a, b]), o); };
      g.at(0, D.cl, { flip: true }, (g) => {
        const f = 184 + D.gasket, r = D.pipe.od / 2, ri = D.pipe.id / 2, S0 = D.stand.x;
        g.rect(-f - F.t, -ri, f + F.t, ri, { f: '#dbe6ee', s: 'none', sil: false });
        for (const s of [1, -1]) { const x = (v) => s * v; g.rect(x(S0 - 28), -172, x(S0 + 28), -162, { f: stand }); g.rect(x(S0 - 6), -162, x(S0 + 6), -62, { f: stand }); g.rect(x(f), -ri, x(D.pipe.end), ri, { f: '#dbe6ee', s: 'none' });
          for (const k of [1, -1]) { g.shape([[x(f), k * ri], [x(f), k * 78], [x(f + 2), k * 78], [x(f + 2), k * 127], [x(f + F.t), k * 127], [x(f + F.t), k * 73], [x(f + F.len - 18), k * r], [x(D.pipe.end), k * r], [x(D.pipe.end), k * ri]], { f: 'pipe' }); g.rect(x(184), k * 54, x(f), k * 74, { f: 'gasket', w: 0.8 }); }
        }
        // the casting: upper wall, far wall, lower wall with the bridge. Each inner edge is a core edge.
        const I = B.inlet, O = B.outlet, inTop = I.slice(0, 5).map(([x, y, h]) => [x, y + h]), inBot = I.slice(0, 5).map(([x, y, h]) => [x, y - h]), ouTop = O.slice(3).map(([x, y, h]) => [x, y + h]), ouBot = O.slice(3).map(([x, y, h]) => [x, y - h]);
        g.shape([...B.outline.top, ...B.outline.bottom], { f: '#dbe6ee', s: 'none' });
        g.shape([[-184, 127], [-152, 127], [-152, 66], ...B.outline.top.slice(1, 6), [-88, 116], [-88, 113.6], [-74, 113.6], [-74, 99.8], [-66.3, 99.8], [-66.3, 57], ...inTop.slice().reverse()], { f: 'body' });
        g.shape([[88, 116], [113, 116], ...B.outline.top.slice(7), [152, 127], [184, 127], ...ouTop.slice().reverse(), [60, -38], [60, -24.6], [67.2, -24.6], [67.2, -18], [72, -16], [78, -6], [78, 44], [74, 53], [66.3, 56], [66.3, 99.8], [74, 99.8], [74, 113.6], [88, 113.6]], { f: 'body' });
        g.shape([...inBot, [-67.2, -18], [-67.2, -24.6], [-60, -24.6], [-60, -44], [-68, -56], [-70, -70], [-62, -90], [-40, -106], [4, -114], ...ouBot, [184, -127], [152, -127], ...B.outline.bottom, [-152, -127], [-184, -127]], { f: 'body' });
        // bonnet, trim
        cut(g, [[6.7, 112.2], [73.6, 112.2], [73.6, 116], [112, 116], [112, 150], ...D.bonnet.neck, [51, 190], [35.5, 190], [35.5, 256], [12.75, 256], [12.75, 168], [6.7, 168]], { f: bodyDk });
        for (const s of [-1, 1]) { g.rect(s * 93 - 9.5, 86, s * 93 + 9.5, 181, { f: 'bolt', w: 1 }); nut(g, s * 93, 150, 33, 19); }
        const K = D.cage, U = D.plug; g.rect(-K.r1, K.win[0], K.r1, K.win[1], { f: '#f0d899', s: 'none' }); cut(g, [[K.r0, K.y0], [K.r1, K.y0], [K.r1, K.win[0]], [K.r0, K.win[0]]], { f: 'cage' }); cut(g, [[K.r0, K.win[1]], [K.r1, K.win[1]], [K.r1, K.lip[1]], [K.lip[0], K.lip[1]], [K.lip[0], K.y1], [K.r0, K.y1]], { f: 'cage' });
        cut(g, D.seat, { f: 'seat' }); cut(g, [[60, -24.4], [67, -24.4], [67, -22.5], [60, -22.5]], { f: 'gasket', w: 0.6 }); cut(g, [[58, 108.2], [72.4, 108.2], [72.4, 112], [58, 112]], { f: 'gasket', w: 0.6 });
        cut(g, [[U.cup, U.y0], [51, U.y0], [U.r, -15.9], [U.r, U.ring[0]], [U.ring[2], U.ring[0]], [U.ring[2], U.ring[1]], [U.r, U.ring[1]], [U.r, U.y1], [U.top, U.y1], [U.top, U.web[1]], [36.5, U.web[1]], [36.5, U.web[0]], [U.cup, U.web[0]]], { f: 'plug' }); g.shape(mir([[21.5, U.web[0]], [21.5, U.web[1]], [U.hub, U.web[1]], [U.hub, 50]]), { f: 'plug' }); cut(g, [[U.ring[2], U.ring[0]], [55.6, U.ring[0]], [55.6, U.ring[1]], [U.ring[2], U.ring[1]]], { f: 'ptfe', w: 0.7 });
        // packing
        cut(g, [[6.4, 168], [12.7, 168], [12.7, 174], [6.4, 174]], { f: 'steel', w: 0.7 }); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) g.circle(s * 9.5, 178 + i * 6, 2.2, { f: 'steel', w: 0.7 }); cut(g, [[6.4, 200], [12.7, 200], [12.7, 238], [6.4, 238]], { f: 'ptfe', w: 0.7 }); for (let i = 1; i < 6; i++) for (const s of [-1, 1]) g.line([[s * 6.6, 200 + i * 6], [s * 9.5, 204 + i * 6], [s * 12.6, 200 + i * 6]], { w: 0.8 });
        cut(g, [[6.6, 238], [12.6, 238], [12.6, 257], [17, 257], [17, 264], [6.6, 264]], { f: 'steel', w: 0.8 }); for (const s of [-1, 1]) g.rect(s * 27 - 5, 238, s * 27 + 5, D.packing.studTop, { f: 'bolt', w: 0.8 }); cut(g, [[7.5, 264], [38, 264], [38, 276], [7.5, 276]], { f: 'steel' }); for (const s of [-1, 1]) nut(g, s * 27, 276, 17, 10);
        // yoke, spring, casing
        const L = Yk.leg, T = Yk.legT, [, b1, b2] = Yk.barrel, w = Yk.wall;
        g.shape(mir([[80, 548], [b2[1] - w, 772]]), { f: '#1f4f4a', s: 'none' });
        cut(g, [[35.8, 190.2], [57, 190.2], ...L.slice(1).map(([y, x]) => [x + T + (y < 480 ? 7 : 0), y]), [b1[1], 540], [b2[1], 772], [108, 772], [108, 790], [17, 790], [17, 772], [b2[1] - w, 772], [b1[1] - w, 548], ...L.slice(1).reverse().map(([y, x]) => [x - T, y]), [52, 224], [35.8, 224]], { f: 'act' });
        cut(g, [[35.6, 224.3], [50, 224.3], [50, 246], [35.6, 246]], { f: 'bolt' }); g.rect(108, 771, 122, 791, { f: 'act' }, 2); g.rect(56, 777, 122, 785, { f: '#e8ecea', w: 0.8 }); g.rect(56, 785, 64, 794, { f: '#e8ecea', s: 'none' });
        const S = D.spring, step = (S.y1 - S.y0 - S.wire) / (S.turns * 2); for (let i = 0; i < S.turns * 2; i++) { const y = S.y0 + S.wire / 2 + step * i, s = i % 2 ? 1 : -1; g.line([[s * S.r, y], [-s * S.r, y + step]], { s: '#8f3324', t: S.wire - 2, sil: false }); } for (let i = 0; i <= S.turns * 2; i++) g.circle((i % 2 ? 1 : -1) * S.r, S.y0 + S.wire / 2 + step * i, S.wire / 2, { f: 'spring' });
        drum(g, D.rod.r, D.rod.y0, D.rod.y1, 'steel'); drum(g, D.stem.r, D.stem.y0, D.stem.y1, 'steel');
        cut(g, [[9.7, 506.2], [70, 506.2], [70, 520], [66, 520], [66, 514], [9.7, 514]], { f: 'bolt' }); cut(g, [[9.7, 474], [25, 474], [25, 506], [9.7, 506]], { f: 'bolt' }); cut(g, [[9.7, 768], [16.9, 768], [16.9, 790.4], [27, 790.4], [27, 796], [9.7, 796]], { f: 'cage' });
        cut(g, [[9.6, D.block.y0], [D.block.w, D.block.y0], [D.block.w, D.block.y1], [9.6, D.block.y1]], { f: 'steel' }); nut(g, 0, 316, 21, 7.6); nut(g, 0, 324, 21, 7.6); g.rect(-31, 332, 31, 335.4, { f: 'seat', w: 1 });
        cut(g, [...C.low, [203, 831.8], [168, 831.8], [158.5, 825.5], [110.5, 796.4], [103.5, 794.2], [28, 794.2]], { f: 'act' }); cut(g, [...C.up, [17, 900.5], [70, 899], [120.5, 894.6], [138, 888], [148.4, 875], [157, 851], [160.6, 841], [168, 835.7], [203, 835.7]], { f: 'act' });
        const rr = [10, 60, 134, 140, 146, 152, 158, 164, 168, 202], q = D.dplate; cut(g, [...rr.map((a) => [a, rollY(a)]), ...rr.slice().reverse().map((a) => [a, rollY(a) + 3.5])], { f: 'rubber' }); cut(g, [[10, q.y], [118, q.y], [130, 813], [q.r, q.lip], [129, q.lip], [125, 816], [116, q.y + q.t], [10, q.y + q.t]], { f: 'steel' }); cut(g, [[10, 797], [44, 797], [44, 804.8], [10, 804.8]], { f: 'steel' }); nut(g, 0, 813.8, 28, 13);
        for (const s of [-1, 1]) { nut(g, s * 190, 839.6, 16, 7); nut(g, s * 190, 818.4, 16, 9.4); } cut(g, [[5, 898], [17, 898], [17, 904], [13, 914], [19, 914], [19, 921], [11, 932], [5, 932]], { f: 'steel' });
        // flow, and air under the diaphragm
        const arrow = (p, c, w) => { g.curve(p, { s: c, w }); const [a, b] = p.slice(-2), t = Math.atan2(b[1] - a[1], b[0] - a[0]), q = (d, k) => [b[0] - d * Math.cos(t) - k * Math.sin(t), b[1] - d * Math.sin(t) + k * Math.cos(t)]; g.shape([b, q(18, 8), q(18, -8)], { f: c, s: 'none' }); };
        arrow([[-300, 0], [-150, 2], [-110, 14], [-76, 16]], '#1f5f9e', 3.4); arrow([[0, -30], [8, -62], [56, -72], [112, -38], [160, -4], [300, 0]], '#1f5f9e', 3.4);
      });
      const c = D.cl; g.note([62, c + 70], [170, c + 236], '閥籠').note([48, c + 4], [196, c + 176], '閥塞（有平衡孔）').note([-56, c - 20], [-170, c + 236], '閥座環').note([-10, c + 220], [-150, c + 330], '填料').note([58, c + 600], [150, c + 610], '彈簧往下推').note([-60, c + 789], [-150, c + 720], '進氣口在膜片下方').note([120, c + 806], [214, c + 752], '膜片').dim([84, c + 336], [84, c + 387], '行程 51', -40);
    },
    top(g) { // v = -z: the positioner side points down
      for (const s of [1, -1]) { const x = (v) => s * v, f = 184 + D.gasket, r = D.pipe.od / 2; g.rect(x(280), -62, x(336), 62, { f: stand }, 3); log(g, x(f + F.len - 8), x(D.pipe.end), 0, r, 'pipe'); for (const k of [-1, 1]) g.rect(x(D.stand.x + k * 12 - 4), -r - 7, x(D.stand.x + k * 12 + 4), r + 7, { f: 'bolt', w: 1 }, 4);
        g.shape([[x(f + F.t), -73], [x(f + F.len - 18), -r], [x(f + F.len), -r], [x(f + F.len), r], [x(f + F.len - 18), r], [x(f + F.t), 73]], { f: 'pipe' }); log(g, x(f + 2), x(f + F.t), 0, 127, 'pipe'); for (const a of [22.5, 67.5, -22.5, -67.5]) { const y = F.bc / 2 * Math.sin(a * Math.PI / 180); g.rect(x(f + F.t), y - 9, x(f + F.t + 26), y + 9, { f: 'bolt', w: 1 }); nutH(g, x(f + F.t), y, 33, s * 19); } }
      for (const [x] of P.gauges) g.rect(x - 24, -P.z1 - 17, x + 24, -P.z1, { f: 'bolt' }, 3); g.rect(P.x0, -P.z1 - 8, P.x1, -P.z0, { f: 'pos' }, 8);
      g.rect(236, -112, 246, -96, { f: 'bolt' }); g.rect(R.x - 29, -R.z - 26, R.x + 29, -R.z + 26, { f: 'pos' }, 5); g.circle(R.x, -R.z, 21, { f: 'pos' }); g.circle(R.x, -R.z, 11, { f: 'bolt' }); g.rect(298, -114, 322, -94, { f: 'bolt' }, 2); g.curve([[318, -104], [334, -104], [340, -104]], { s: 'steel', t: 9.5 });
      g.circle(0, 0, C.r, { f: 'act', w: 2 }); g.circle(0, 0, 171, { w: 1.2 }); g.circle(-3, 3, 150, { s: '#ffffff', w: 4, o: 0.25 }); g.circle(0, 0, 122, { w: 0.9 }); for (let i = 0; i < C.n; i++) { const a = (i + 0.5) / C.n * Math.PI * 2; hexFace(g, C.bc * Math.cos(a), C.bc * Math.sin(a), 9, a); }
      g.circle(0, 0, 19, { f: 'steel' }); g.circle(0, 0, 11, { w: 1 });
      g.dim([-342, -62], [342, -62], '含示意短管 684', -164).note([190, 26], [240, 150], '外殼螺栓 20 支').note([-14, 6], [-90, 60], '通氣帽');
    },
  },
});
