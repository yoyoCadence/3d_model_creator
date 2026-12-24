// 1C1 (2-6-2) tank engine for 1067 mm gauge, standing on a rolling road. Everything the model needs is in D. Centimetres.
// y = 0 is the table under the plinth; the wheels touch their rollers at y = D.tread. Right side of the engine = -x (the side view).
import { defineSheet } from '../../kit/sheet.js';
import { solve } from './gear.js';

export const D = {
  tread: 40, gauge: 106.7,
  base: { w: 330, l: 1250, h: 16, step: 5, r: 14 },
  rail: { x: 56.8, top: 28, w: 6.5, foot: 11, l: 1130 },
  roller: { r: 350 / 64, w: 15, d: [16, 12], lift: 36 },                             // half the distance between two rollers: under the drivers, under the small wheels
  driver: { r: 70, z: [190, 0, -190], spokes: 14, pin: 5.2 },
  lead: { r: 43.75, z: [400, -400], spokes: 10 },                               // 875 mm = 5/8 of a driver, so five turns of a driver bring every wheel home
  tyre: { in: 50, w: 12.5, t: 6.5, flange: 2.8 },
  frame: { x: 44, t: 2.6, out: [[-530, 150], [-530, 112], [-470, 104], [-446, 96], [-356, 96], [-330, 100], [-262, 100], [-240, 95], [310, 95], [350, 96], [450, 96], [480, 108], [530, 112], [530, 150]],
    holes: [[-300, 126, 26, 12], [-95, 128, 24, 11], [95, 128, 24, 11], [300, 126, 20, 11], [495, 131, 18, 9], [-500, 131, 14, 9]], pan: { y: [88, 192], z: [-196, -66] } },   // lightening holes: centre z, y, half length, half height; ash pan
  beam: { z: 530, t: 5, w: 250, y: [110, 160] },
  coupler: { y: 128, z: 567 },
  gear: {                                                                       // read by gear.js; [y, z]
    axle: { y: 110, z: 0 }, crank: 30.5, rod: 215, ecc: 12, eccRod: Math.hypot(130, 12), link: [152, 130], foot: 42, die: 17, radius: Math.hypot(167, 11.3),
    ab: 5.3, bc: 60, shaft: [160, 68], arm: 42, drop: 12, armAt: 20, union: 62, valve: { y: 158, z0: 297 }, lap: 2.2, exLap: 0,
    phase: { right: 2.25, left: 2.25 - Math.PI / 2 },
  },
  x: { side: 74, main: 89, chest: 93, gear: 105 },                                         // planes of the coupling rods, of cylinder and main rod, of the valve gear
  cyl: { y: 110, r: 25.5, bore: 20, z: [348, 442], cover: 6 },
  chest: { y: 158, r: 15.5, bore: 11, z: [336, 454] },
  board: { y: 188, w: 128, z: [-190, 455], front: 160 },
  boiler: { y: 252, r: 62, z: [-190, 322] },
  smokebox: { r: 65, z: [322, 452], door: 53, bulge: 15 },
  saddle: { y: [146, 205], z: [345, 430] },
  chimney: { z: 392, r: 19, top: 426 },
  sand: { z: 232, r: 29, top: 372 },
  dome: { z: 62, r: 33, top: 388 },
  valves: { z: -62, top: 348 },
  tank: { x: [68, 135], y: [189, 275], z: [-190, 168], r: 9 },
  cab: { x: 135, y: [189, 338], z: [-190, -404], door: [-338, -392], win: { z: [-214, -318], y: [276, 328] }, crown: 382, eave: 340, over: 6 },
  bunker: { x: 121, y: [189, 290], z: [-404, -526], flare: 6, coal: 318 },
  lamp: { z: 440, y: 332, r: 13 },
};

const G = D.gear;
export default defineSheet({
  id: 'steam', title: '1C1 水櫃蒸汽機車', sub: '軌距 1067 mm 支線機車（車輪踩在展示用的滾輪架上）', unit: 'cm', grid: 50, layout: 'long', topAlong: 'z',
  bounds: { x: [-165, 165], y: [0, 426], z: [-625, 625] },
  palette: [
    { key: 'green', name: '車身深綠', hex: '#1f4b3d' }, { key: 'black', name: '煙室與車架', hex: '#26292d' }, { key: 'red', name: '輪心與緩衝梁', hex: '#a03026' }, { key: 'steel', name: '磨光鋼', hex: '#c3c9ce' },
    { key: 'brass', name: '黃銅', hex: '#d2a548' }, { key: 'wood', name: '胡桃木座', hex: '#5b3a26' }, { key: 'stone', name: '座面', hex: '#7d7f7d' }, { key: 'coal', name: '煤', hex: '#17181a' }, { key: 'glass', name: '玻璃', hex: '#a9c0c4' },
  ],
  notes: ['兩側長水櫃、細高煙囪、紅輪配亮鋼連桿', '動輪 1400、導輪 875、軸距 1900×2＋2100×2 mm', '華氏閥動機構：每根桿的長度都是真的解出來的', '全前進檔 83% 停汽，中立檔只剩 6%', '兩側曲拐差 90°（右側先行）'],
  views: { side, front, top },
});

function side(p) {
  const T = D.tread, B = D.base, c = D.cyl, b = D.boiler, s = D.smokebox, k = D.cab, u = D.bunker, q = solve(G, 0, G.phase.right, 1), h = ([y, z]) => [z, y];
  p.rect(-B.l / 2, 0, B.l / 2, B.h, { f: 'wood' }, 3).rect(-B.l / 2 + 12, B.h, B.l / 2 - 12, B.h + 2, { f: 'stone' }).rect(-D.rail.l / 2, B.h, D.rail.l / 2, D.rail.top, { f: 'steel' });
  // frame, beams, couplers
  const F = D.frame, poly = (pts) => pts.map((q, i) => [i ? 'L' : 'M', ...q]), gap = (z0, y0, z1, y1) => [['M', z0, y0], ['L', z0, y1], ['L', z1, y1], ['L', z1, y0], ['Z']];   // gap(): an opening, drawn the other way round so that it stays open
  p.path([...poly(F.out), ['Z'], ...F.holes.flatMap(([z, y, w, h]) => gap(z - w, y - h, z + w, y + h))], { f: 'black' }).rect(F.pan.z[0], F.pan.y[0], F.pan.z[1], F.pan.y[1], { f: 'black' });
  for (const z of D.driver.z) p.line([[z - 78, 104], [z - 77, 148]], { s: 'black', t: 5 });
  p.shape([[505, 112], [524, 112], [512, 74], [498, 50], [490, 50], [494, 78]], { f: 'black' }).shape([[-505, 112], [-524, 112], [-512, 74], [-498, 50], [-490, 50], [-494, 78]], { f: 'black' });
  // boiler, smokebox, chimney, domes
  p.rect(b.z[0], b.y - b.r, b.z[1], b.y + b.r, { f: 'green' }); for (const z of [-110, -10, 118, 176, 290]) p.rect(z - 2, b.y - b.r - 0.8, z + 2, b.y + b.r + 0.8, { f: 'brass', w: 0.8 });
  p.shape([[D.saddle.z[0], D.saddle.y[0]], [D.saddle.z[1], D.saddle.y[0]], [D.saddle.z[1], D.saddle.y[1]], [D.saddle.z[0], D.saddle.y[1]]], { f: 'black' });
  p.rect(s.z[0], b.y - s.r, s.z[1], b.y + s.r, { f: 'black' }, 1.5); p.path([['M', s.z[1], b.y - s.door], ['Q', s.z[1] + s.bulge * 1.9, b.y, s.z[1], b.y + s.door], ['Z']], { f: 'black' }); p.rect(s.z[1] + 12, b.y - 3, s.z[1] + 27, b.y + 3, { f: 'steel' });
  const f = D.chimney; p.path([['M', f.z - 34, b.y + s.r - 6], ['Q', f.z - f.r - 3, b.y + s.r + 4, f.z - f.r, b.y + s.r + 20], ['L', f.z - f.r - 1.5, f.top - 9], ['L', f.z - f.r - 5, f.top - 7], ['L', f.z - f.r - 5, f.top], ['L', f.z + f.r + 5, f.top], ['L', f.z + f.r + 5, f.top - 7], ['L', f.z + f.r + 1.5, f.top - 9], ['L', f.z + f.r, b.y + s.r + 20], ['Q', f.z + f.r + 3, b.y + s.r + 4, f.z + 34, b.y + s.r - 6], ['Z']], { f: 'black' });
  for (const [o, col] of [[D.sand, 'green'], [D.dome, 'brass']]) p.path([['M', o.z - o.r - 13, b.y + b.r - 4], ['Q', o.z - o.r, b.y + b.r + 1, o.z - o.r, b.y + b.r + 14], ['L', o.z - o.r, o.top - o.r * 0.62], ['C', o.z - o.r, o.top - 6, o.z - o.r * 0.55, o.top, o.z, o.top], ['C', o.z + o.r * 0.55, o.top, o.z + o.r, o.top - 6, o.z + o.r, o.top - o.r * 0.62], ['L', o.z + o.r, b.y + b.r + 14], ['Q', o.z + o.r, b.y + b.r + 1, o.z + o.r + 13, b.y + b.r - 4], ['Z']], { f: col });
  const v = D.valves; for (const z of [v.z - 9, v.z + 9]) p.rect(z - 5, b.y + b.r - 2, z + 5, v.top, { f: 'brass' }, 2);
  // lamp
  const l = D.lamp; p.rect(l.z - 12, b.y + s.r - 1, l.z + 8, l.y - l.r + 2, { f: 'black' }).rect(l.z - 13, l.y - l.r, l.z + 10, l.y + l.r, { f: 'black' }, 5).rect(l.z + 9, l.y - l.r - 1, l.z + 14, l.y + l.r + 1, { f: 'brass' }, 2);
  // running board and front deck
  const r = D.board; p.shape([[r.z[0], r.y - 6], [r.z[0], r.y], [r.z[1], r.y], [r.z[1] + 26, r.front + 3], [D.beam.z + 4, r.front + 3], [D.beam.z + 4, r.front - 4], [r.z[1] + 22, r.front - 4], [r.z[1] - 6, r.y - 6]], { f: 'black' }).rect(-525, 150, -522, 183, { f: 'black' });
  p.rect(-526, 182, -190, 189, { f: 'black' });
  // cab, bunker, tank
  p.shape([[u.z[0], u.y[0]], [u.z[0], u.y[1]], [u.z[1] - u.flare, u.y[1] + 1], [u.z[1] - u.flare, u.y[1] - 4], [u.z[1], u.y[1] - 12], [u.z[1], u.y[0]]], { f: 'green' });
  p.blob([[u.z[0] - 2, u.y[1] - 6], [u.z[0] - 2, u.coal - 6], [u.z[0] - 34, u.coal], [u.z[0] - 70, u.coal - 7], [u.z[1] + 16, u.y[1] + 8], [u.z[1] - 2, u.y[1] - 4]], { f: 'coal' });
  p.path([...poly([[k.z[1], k.y[0]], [k.z[0], k.y[0]], [k.z[0], k.y[1] + 2], [k.z[1], k.y[1] + 2]]), ['Z'], ...gap(k.win.z[1], k.win.y[0], k.win.z[0], k.win.y[1]), ...gap(k.door[1], 252, k.door[0], 330)], { f: 'green' }).rect(k.win.z[1], k.win.y[0], k.win.z[0], k.win.y[1], { f: 'glass', sil: false }).rect(k.door[1], k.y[0] + 5, k.door[0], 252, { s: 'black' });
  p.path([['M', k.z[1] - 12, k.eave], ['L', k.z[0] + 12, k.eave], ['L', k.z[0] + 12, k.crown - 3], ['L', k.z[1] - 12, k.crown - 3], ['Z']], { f: 'black' }).rect(-335, k.crown - 4, -262, k.crown + 9, { f: 'black' }, 3);
  const t = D.tank; p.rect(t.z[0], t.y[0], t.z[1], t.y[1], { f: 'green' }, t.r); p.rect(100, t.y[1], 132, t.y[1] + 9, { f: 'brass' }, 2);
  p.rect(t.z[0] + 8, t.y[0] + 7, t.z[1] - 7, t.y[1] - 7, { s: 'brass', w: 1.2 }, 5); p.rect(-74, 216, 24, 248, { f: 'red', s: 'brass', w: 2 }, 2);
  // wheels, brakes
  const wheel = (z, r, n, pin) => {
    const y = T + r, w = D.tyre.t + D.tyre.flange, ri = r - D.tyre.t; p.circle(z, y, r + D.tyre.flange - w / 2, { s: 'steel', t: w }).circle(z, y, ri - 2.6, { s: 'red', t: 5.6 }).circle(z, y, r, { w: 0.8 });
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; p.line([[z, y], [z + (r - 9) * Math.sin(a), y + (r - 9) * Math.cos(a)]], { s: 'red', t: 5.6 }); }
    if (pin) { const c = G.phase.right, v = z === 0 ? 0.92 : 0.62; p.shape(Array.from({ length: 15 }, (_, i) => c + Math.PI - v + 2 * v * i / 14).map((a) => [z + (ri - 5) * Math.sin(a), y + (ri - 5) * Math.cos(a)]), { f: 'red' }); }
    p.circle(z, y, pin ? 14.5 : 9.5, { f: 'red' }).circle(z, y, 5.5, { f: 'steel' });
  };
  for (const z of D.lead.z) wheel(z, D.lead.r, D.lead.spokes, 0); for (const z of D.driver.z) wheel(z, D.driver.r, D.driver.spokes, 1);
  for (const [i, set] of [D.driver, D.lead].entries()) for (const z of set.z) { p.shape([[z - 26, D.rail.top], [z + 26, D.rail.top], [z + 26, D.rail.top + 11], [z - 26, D.rail.top + 11]], { f: 'black' }); for (const d of [-1, 1]) p.circle(z + d * D.roller.d[i], D.roller.lift, D.roller.r, { f: 'steel' }); }
  // cylinder, valve chest, slide bars, rods
  p.rect(c.z[0], c.y - c.r, c.z[1], c.y + c.r, { f: 'green' }, 3).rect(c.z[0] - c.cover, c.y - 23, c.z[1] + c.cover, c.y + 23, { s: 'steel', w: 1.2 }).rect(D.chest.z[0], D.chest.y - D.chest.r, D.chest.z[1], D.chest.y + D.chest.r, { f: 'green' }, 3);
  p.rect(160, c.y + 13, 345, c.y + 20, { f: 'steel' }).rect(160, c.y - 20, 345, c.y - 13, { f: 'steel' });
  p.line([h(q.head), [c.z[0], c.y]], { s: 'steel', t: 6 }); const o = (z) => [z + q.pin[1], q.pin[0]];
  p.line([o(-190), o(190)], { s: 'steel', t: 9 }); for (const z of D.driver.z) p.circle(...o(z), 9, { f: 'steel' });
  p.line([h(q.pin), h(q.head)], { s: 'steel', t: 11 }).circle(...h(q.pin), 12, { f: 'steel' }).circle(...h(q.head), 10, { f: 'steel' });
  const lk = [-27, 27].map((d) => [G.link[1] + d * Math.sin(q.tilt), G.link[0] + d * Math.cos(q.tilt)]); p.line([lk[1], lk[0], h(q.foot)], { s: 'steel', t: 9 });
  p.line([h(q.pin), h(q.ret)], { s: 'steel', t: 7 }).line([h(q.ret), h(q.foot)], { s: 'steel', t: 5 }).line([h(q.die), h(q.A)], { s: 'steel', t: 5 }).line([h(q.A), h(q.C)], { s: 'steel', t: 5 }).line([h(q.C), h(q.drop)], { s: 'steel', t: 4 }).line([h(q.drop), h(q.head)], { s: 'steel', t: 5 }).line([h(q.B), [D.chest.z[0], D.chest.y]], { s: 'steel', t: 4 });
  // beams, couplers, steps, air tank under the cab
  for (const e of [-1, 1]) { p.rect(e * D.beam.z, D.beam.y[0], e * (D.beam.z + D.beam.t), D.beam.y[1], { f: 'red' }); p.rect(e * (D.beam.z + D.beam.t), D.coupler.y - 9, e * (D.coupler.z), D.coupler.y + 9, { f: 'black' }, 4); }
  p.rect(-392, 96, -344, 100, { f: 'black' }).line([[-388, 100], [-388, 184]], { s: 'black', t: 3 }).line([[-348, 100], [-348, 184]], { s: 'black', t: 3 }).rect(-392, 136, -344, 140, { f: 'black' }); p.rect(-330, 132, -214, 168, { f: 'black' }, 9);
  // dimensions
  p.dim([-535, 0], [535, 0], '緩衝梁間 10.70 m', -34).dim([D.lead.z[1], T], [D.lead.z[0], T], '全軸距 8.00 m', -96).dim([-625, T], [-625, D.chimney.top], '軌面上 3.86 m', 26);
  p.note([f.z, f.top - 30], [470, 402], '細高煙囪').note([-24, 229], [-60, 402], '側水櫃＋號牌').note(h(q.foot), [250, 60], '月牙板（擴張環）').note([-262, 380], [-430, 405], '通風頂窗');
}

function front(p) {
  const T = D.tread, B = D.base, b = D.boiler, s = D.smokebox, k = D.cab, c = D.cyl;
  p.rect(-B.w / 2, 0, B.w / 2, B.h, { f: 'wood' }, 3).rect(-B.w / 2 + 12, B.h, B.w / 2 - 12, B.h + 2, { f: 'stone' });
  // cab behind, roof
  p.rect(-k.x, k.y[0], k.x, k.y[1] + 2, { f: 'green' }); p.path([['M', -k.x - k.over, k.eave - 3], ['Q', -k.x * 0.62, k.crown - 6, 0, k.crown], ['Q', k.x * 0.62, k.crown - 6, k.x + k.over, k.eave - 3], ['Z']], { f: 'black' }).rect(-30, k.crown - 4, 30, k.crown + 9, { f: 'black' }, 3);
  p.mirror((m) => m.rect(-122, 288, -74, 326, { f: 'glass' }, 5));
  p.mirror((m) => { m.rect(-D.tank.x[1], D.tank.y[0], -D.tank.x[0], D.tank.y[1], { f: 'green' }, D.tank.r); m.rect(-D.board.w, D.board.y - 6, -40, D.board.y, { f: 'black' }); });
  // wheels, frames
  p.mirror((m) => { const x = D.tyre.in; m.rect(-x - D.tyre.w, T, -x, T + 2 * D.lead.r, { f: 'steel' }, 2).rect(-x - D.tyre.w, T + 60, -x, T + 2 * D.driver.r, { f: 'steel' }, 2).rect(-D.rail.x - 11, D.rail.top, -D.rail.x + 11, D.rail.top + 11, { f: 'black' }).rect(-D.rail.x - 3.2, B.h, -D.rail.x + 3.2, D.rail.top, { f: 'steel' }); });
  p.rect(-39, D.frame.pan.y[0], 39, D.frame.pan.y[1], { f: 'black' }).rect(-51, 76, 51, 92, { f: 'steel' }); p.mirror((m) => m.rect(-122, 132, -86, 170, { f: 'black' }).line([[-118, 97], [-118, 184]], { s: 'black', t: 1.6 }).line([[-128, 97], [-108, 97]], { s: 'black', t: 1.8 }));
  // cylinders and chests
  p.mirror((m) => { m.shape([[-D.x.main - 4, c.y - 25], [-40, c.y - 14], [-40, 182], [-D.x.main - 4, 182]], { f: 'black' }).circle(-D.x.main, c.y, c.r, { f: 'green' }).circle(-D.x.main, c.y, 22, { f: 'steel' }).circle(-D.x.chest, D.chest.y, D.chest.r, { f: 'green' }).circle(-D.x.chest, D.chest.y, 11, { f: 'steel' }); });
  // boiler front
  const l = D.lamp, f = D.chimney; p.rect(-42, D.saddle.y[0], 42, D.saddle.y[1], { f: 'black' }); p.rect(-f.r, b.y + s.r - 6, f.r, f.top - 7, { f: 'black' }).rect(-f.r - 5, f.top - 8, f.r + 5, f.top, { f: 'black' }, 2);
  p.circle(0, b.y, s.r, { f: 'black' }).circle(0, b.y, s.door, { s: 'steel', w: 1.6 }).line([[-s.door, b.y + 20], [s.door - 14, b.y + 20]], { s: 'steel', w: 2 }).line([[-s.door, b.y - 20], [s.door - 14, b.y - 20]], { s: 'steel', w: 2 }).circle(0, b.y, 6, { f: 'steel' });
  p.rect(-10, b.y + s.r - 2, 10, l.y - l.r + 2, { f: 'black' }).circle(0, l.y, l.r + 2, { f: 'brass' }).circle(0, l.y, l.r - 1.5, { f: 'glass' });
  // beam, coupler, irons
  p.rect(-D.beam.w / 2, D.beam.y[0], D.beam.w / 2, D.beam.y[1], { f: 'red' }, 2).rect(-D.beam.w / 2, D.beam.y[1] - 1, D.beam.w / 2, D.beam.y[1] + 3, { f: 'black' }).rect(-11, D.coupler.y - 9, 11, D.coupler.y + 11, { f: 'black' }, 3);
  p.mirror((m) => m.line([[-60, 110], [-62, 62]], { s: 'black', t: 5 }));
  p.dim([-k.x, k.y[0]], [k.x, k.y[0]], '車寬 2.70 m', -224).dim([-D.gauge / 2, T], [D.gauge / 2, T], '軌距 1067', -56);
}

function top(p) {
  const B = D.base, b = D.boiler, s = D.smokebox, k = D.cab, u = D.bunker, t = D.tank, r = D.board;
  p.rect(-B.l / 2, -B.w / 2, B.l / 2, B.w / 2, { f: 'wood' }, B.r).rect(-B.l / 2 + 12, -B.w / 2 + 12, B.l / 2 - 12, B.w / 2 - 12, { f: 'stone' }, B.r - 5);
  p.mirror2 = (fn) => { fn(1); fn(-1); };
  p.mirror2((e) => p.rect(-D.rail.l / 2, e * (D.rail.x - 3.2), D.rail.l / 2, e * (D.rail.x + 3.2), { f: 'steel' }));
  p.rect(r.z[0], -r.w, r.z[1], r.w, { f: 'black' }).rect(r.z[1], -r.w + 4, D.beam.z, r.w - 4, { f: 'black' });
  p.mirror2((e) => { p.rect(D.beam.z, -D.beam.w / 2, D.beam.z + D.beam.t, D.beam.w / 2, { f: 'red' }).rect(-D.beam.z, -D.beam.w / 2, -D.beam.z - D.beam.t, D.beam.w / 2, { f: 'red' }).rect(e * (D.beam.z + 5), -9, e * D.coupler.z, 9, { f: 'black' }, 4); });
  p.rect(b.z[0], -b.r, b.z[1], b.r, { f: 'green' }).rect(s.z[0], -s.r, s.z[1], s.r, { f: 'black' }); p.path([['M', s.z[1], -s.door], ['Q', s.z[1] + s.bulge * 1.9, 0, s.z[1], s.door], ['Z']], { f: 'black' }).rect(s.z[1] + 12, -3, s.z[1] + 27, 3, { f: 'steel' });
  for (const z of [-110, -10, 118, 176, 290]) p.rect(z - 2, -b.r - 0.8, z + 2, b.r + 0.8, { f: 'brass', w: 0.8 });
  p.circle(D.chimney.z, 0, D.chimney.r + 5, { f: 'black' }).circle(D.chimney.z, 0, D.chimney.r - 3, { f: 'coal' }).circle(D.sand.z, 0, D.sand.r, { f: 'green' }).circle(D.dome.z, 0, D.dome.r, { f: 'brass' }); for (const z of [-9, 9]) p.circle(D.valves.z + z, 0, 5, { f: 'brass' });
  p.rect(D.lamp.z - 13, -13, D.lamp.z + 14, 13, { f: 'black' }, 4);
  p.mirror2((e) => { p.rect(t.z[0], e * t.x[0], t.z[1], e * t.x[1], { f: 'green' }, t.r); p.circle(116, e * 102, 16, { f: 'brass' }); });
  p.rect(u.z[1] - u.flare, -u.x - u.flare, u.z[0], u.x + u.flare, { f: 'green' }).rect(u.z[1] + 3, -u.x + 4, u.z[0], u.x - 4, { f: 'coal' });
  p.rect(k.z[1] - 12, -k.x - k.over, k.z[0] + 12, k.x + k.over, { f: 'black' }).rect(-335, -30, -262, 30, { f: 'black' }, 3);
  p.dim([-B.l / 2, -B.w / 2], [B.l / 2, -B.w / 2], '展示座 12.5 m × 3.3 m（等比縮小）', -28);
}
