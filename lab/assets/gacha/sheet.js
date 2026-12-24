// 扭蛋機 — three-view sheet. The side view is drawn as a cutaway, because the mechanism decides the shape around it.
import { defineSheet } from '../../kit/sheet.js';

export const D = {
  capsule: { r: 25, wall: 1.4, lip: 22.4, flat: 11.5, count: 54 },               // 50 mm capsule; lip = smallest inside radius, so toys must fit a 44.8 mm ball
  feet: { r: 15, h: 14, x: 116, z: 178 },
  stand: { w: 288, z0: -210, z1: 210, y0: 12, y1: 80, r: 26, wall: 4 },          // short stand; its front ledge carries tray and coins
  tray: { w: 100, z0: 113, z1: 194, y: 70, r: 14, guard: 100 },
  panel: 106,                                                                     // half width of the cream front panel
  body: { w: 260, z0: -204, z1: 110, r: 22, y0: 80, y1: 292, wall: 4 },          // mechanism housing
  waist: { y0: 288, y1: 304, out: 4 },
  hood: { w: 254, z1: 107, y0: 302, y1: 514, r: 20, t: 3, back: -92 },            // clear front, wrapped round both sides
  crown: { y0: 512, y1: 526, out: 4 },
  lid: { y0: 527, y1: 578 },
  hopper: { x: 122, z0: -135, z1: 100, r: 17, edge: 306 },                       // inside of the bin; the funnel ends level at y = edge
  card: { w: 204, h: 98, y: 458, z: 101 },
  // the train: knob, shaft, 10-tooth pinion, 50-tooth face gear under the wheel's rim -> one turn of the knob = one pocket of five
  wheel: { z: -35, pockets: 5, at: 51, hole: 26.5, chamfer: 3.3, r: 90, y0: 241, y1: 275, teeth: 50, pinion: 10, pitch: 84 },
  deck: { y0: 236, y1: 240, hole: 29 },                                           // plate the capsules slide on, with one outlet at the back
  knob: { y: 228, r: 40, z0: 134, z1: 176 },
  unit: { x: 94, y0: 168, y1: 300, z0: 110, z1: 134 },                            // coin unit: a cast box on the front panel
  coin: { r: 13, t: 2, z: 121, slot: -66, drum: 36, seat: 23.5, track: [[-84, 274], [-15.5, 262.4]], stack: [[103, 158, 4], [129, 178, 3]] },
  window: [[-87, 262], [-36, 262], [-24, 270], [8, 276], [8, 293], [-87, 293]],   // small window in the coin unit
  outlet: { w: 84, y0: 84, y1: 153, hinge: 152 },
  cup: { x: -79, y0: 96, y1: 134, w: 38 },
  chute: { w: 62, floor: [[-117, 236], [-117, 188], [-112, 176], [-98, 169], [100, 85.5], [113, 83]] },   // [z, y]
};
const B = D.body, S = D.stand, W = D.wheel, K = D.knob, U = D.unit, C = D.coin, cap = D.capsule;
const TINTS = ['red', 'yellow', 'blue', 'green', 'pink', 'purple'];

/** One capsule: coloured half, clear half, seam. */
const ball = (g, h, v, k, rot) => g.at(h, v, { rot }, (p) => {
  const arc = (a, b) => Array.from({ length: 13 }, (_, i) => { const t = (a + (b - a) * i / 12) * Math.PI / 180; return [cap.r * Math.cos(t), cap.r * Math.sin(t)]; });
  p.shape(arc(0, 180), { f: '#eaf5f6', w: 1.1, sil: false }).shape(arc(180, 360), { f: TINTS[k % 6], w: 1.1, sil: false }).ellipse(-9, 12, 5, 3, { f: '#ffffff', s: 'none', sil: false }, 35).ellipse(1, 3, 10, 8, { f: TINTS[(k * 5 + 2) % 6], s: 'none', o: 0.45, sil: false }).line([[-cap.r, 0], [cap.r, 0]], { w: 2.2 });
});
/** The heap as drawn: rows of touching balls between two walls. */
const heap = (g, a, b, base, rows, skip = () => false) => { let k = 0; for (let j = 0; j < rows; j++) { const n = Math.floor((b - a - (j % 2 ? 25 : 0)) / 50); for (let i = 0; i < n; i++, k++) { const h = a + 25 + (j % 2 ? 25 : 0) + i * ((b - a - 50 - (j % 2 ? 25 : 0)) / Math.max(1, n - (j % 2 ? 0.5 : 1))), v = base + 25 + j * 41 + ((i * 7 + j * 3) % 5) * 1.4; if (!skip(h, v)) ball(g, h, v, k * 7 + j, (k * 67 + j * 31) % 360); } } };
const screw = (g, h, v, r = 3.4) => g.circle(h, v, r, { f: 'steel', w: 1, sil: false }).line([[h - r * 0.6, v - r * 0.3], [h + r * 0.6, v + r * 0.3]], { w: 1 });

export default defineSheet({
  id: 'gacha', title: '扭蛋機', sub: '街邊轉蛋機　·　288 × 420 × 578 mm（含短腳座）　·　50 mm 扭蛋　·　旋鈕一圈＝轉盤一格', unit: 'mm', grid: 50, layout: 'tall',
  bounds: { x: [-144, 144], y: [0, 578], z: [-210, 210] },
  palette: [
    { key: 'red', name: '外殼 朱紅 ABS', hex: '#d63a2c' }, { key: 'cream', name: '面板 奶油白', hex: '#f4e9d2' }, { key: 'yellow', name: '旋鈕 芥末黃', hex: '#f3b222' }, { key: 'steel', name: '投幣機構 鍍鉻與鋼', hex: '#c2c8cd' },
    { key: 'clear', name: '透明罩 壓克力', hex: '#d3e8ec' }, { key: 'dark', name: '托盤、橡膠腳', hex: '#33363d' }, { key: 'white', name: '轉盤、滑道 白 ABS', hex: '#eceff0' }, { key: 'blue', name: '扭蛋 藍', hex: '#2f7fd0' }, { key: 'green', name: '扭蛋 綠', hex: '#35a873' }, { key: 'pink', name: '扭蛋 粉', hex: '#f08db0' }, { key: 'purple', name: '扭蛋 紫', hex: '#8a6cc8' },
  ],
  notes: ['機構先定：旋鈕、軸、齒輪、轉盤、出口孔、滑道全在中央剖面上', '10 齒小齒輪推 50 齒面齒輪：旋鈕一圈，五格轉盤走一格', '硬幣在面板裡滾，左上小窗看得到；沒有硬幣，擋桿卡住轉鼓', '出口孔在轉盤正後方，上面有隧道蓋，扭蛋一次只掉一顆', '紅殼、奶油面板、黃旋鈕；彩色只留給扭蛋與台紙', '腳座前緣是舞台：托盤、硬幣、打開後的小玩具'],
  views: {
    front(g) {
      g.mirror(() => g.rect(D.feet.x - D.feet.r, 0, D.feet.x + D.feet.r, D.feet.h, { f: 'dark' }, 4));
      g.rect(-S.w / 2, S.y0, S.w / 2, S.y1, { f: 'red', w: 1.8 }, 9); g.line([[-S.w / 2 + 4, 24], [S.w / 2 - 4, 24]], { w: 0.9 }); g.rect(-D.tray.w / 2 - 5, S.y1 - 24, D.tray.w / 2 + 5, S.y1 + 1, { f: 'dark', sil: false }, 5);
      // housing and front panel
      g.rect(-B.w / 2, B.y0, B.w / 2, B.y1, { f: 'red', w: 1.8 }, 3); g.rect(-D.panel, 82, D.panel, 288, { f: 'cream', sil: false }, 6);
      g.mirror(() => { screw(g, 98, 90); screw(g, 98, 160); });
      // delivery opening, flap, coin cup, lock plate
      g.rect(-D.outlet.w / 2 - 7, D.outlet.y0 - 2, D.outlet.w / 2 + 7, D.outlet.y1 + 9, { f: 'red', sil: false }, 9); g.rect(-D.outlet.w / 2, D.outlet.y0, D.outlet.w / 2, D.outlet.y1, { f: '#cfd6da', sil: false }, 5); g.line([[-30, 140], [30, 140]], { w: 1 }).line([[-24, 96], [24, 96]], { w: 3, s: '#9aa4aa' });
      g.rect(D.cup.x - D.cup.w / 2, D.cup.y0, D.cup.x + D.cup.w / 2, D.cup.y1, { f: 'steel', sil: false }, 8).rect(D.cup.x - 13, D.cup.y0 + 6, D.cup.x + 13, D.cup.y1 - 5, { f: 'dark', sil: false }, 5);
      g.rect(60, 98, 100, 132, { f: 'steel', sil: false }, 3).line([[66, 122], [94, 122]], { w: 2 }).line([[66, 114], [88, 114]], { w: 1.2 }).line([[66, 107], [92, 107]], { w: 1.2 });
      // clear bin with the heap, card, bands, lid
      g.rect(-D.hood.w / 2, D.hood.y0, D.hood.w / 2, D.hood.y1, { f: 'clear', w: 1.6 }); heap(g, -D.hopper.x, D.hopper.x, 296, 3);
      g.rect(-D.card.w / 2, D.card.y - D.card.h / 2, D.card.w / 2, D.card.y + D.card.h / 2, { f: 'yellow', sil: false }, 3).rect(-D.card.w / 2 + 5, D.card.y - D.card.h / 2 + 5, D.card.w / 2 - 5, D.card.y - 2, { f: 'cream', s: 'none', sil: false }, 4); for (let i = 0; i < 6; i++) g.circle(-80 + i * 32, D.card.y - 24, 12, { f: ['#f0a24e', 'green', '#a87245', 'yellow', '#7cc4d8', '#e3904a'][i], w: 1, sil: false }).circle(-84 + i * 32, D.card.y - 22, 1.5, { f: '#222', s: 'none', sil: false }).circle(-76 + i * 32, D.card.y - 22, 1.5, { f: '#222', s: 'none', sil: false }); g.line([[-66, D.card.y + 24], [66, D.card.y + 24]], { s: 'red', w: 12 });
      g.rect(-B.w / 2 - D.waist.out, D.waist.y0, B.w / 2 + D.waist.out, D.waist.y1, { f: 'red', w: 1.6 }, 5); g.rect(C.slot - 21, U.y1 - 3, C.slot + 21, 312, { f: 'yellow', sil: false }, 4).rect(C.slot - 14, 308.5, C.slot + 14, 312, { f: 'dark', sil: false });
      // coin unit: slot, window with the track, knob, plates
      g.rect(-U.x, U.y0, U.x, U.y1, { f: 'steel', w: 1.8, sil: false }, 14); g.rect(-U.x + 5, U.y0 + 5, U.x - 5, U.y1 - 5, { w: 0.8 }, 10);
      g.shape(D.window, { f: '#5d666e', sil: false }); g.line(C.track, { s: 'yellow', t: 2.4 }); g.circle(-46, 280.8, C.r, { f: 'yellow', w: 1.2, sil: false }).circle(-46, 280.8, C.r - 3, { w: 0.8 });
      g.circle(0, K.y, 47, { f: 'cream', sil: false }); for (let i = 0; i < 3; i++) g.at(0, K.y, { rot: -i * 120 + 50 }, (p) => p.curve([[-9, 43], [0, 44], [9, 43]], { s: 'red', w: 2.4 }).line([[5, 46.4], [9.6, 43], [5, 39.4]], { s: 'red', w: 2 }));
      g.circle(0, K.y, K.r, { f: 'yellow', w: 1.8, sil: false }).circle(0, K.y, K.r - 4, { w: 0.9 }); g.rect(-37, K.y - 9.5, 37, K.y + 9.5, { f: 'yellow', w: 1.8, sil: false }, 9).line([[-28, K.y + 4], [28, K.y + 4]], { s: '#fbe0a0', w: 2.4 });
      g.circle(64, 279, 9, { f: 'red', sil: false }).circle(64, 279, 6.4, { w: 0.9 }); g.rect(48, 188, 86, 250, { f: 'cream', sil: false }, 4).rect(51, 208, 83, 247, { f: 'red', s: 'none', sil: false }, 3); g.rect(-86, 188, -50, 246, { f: 'cream', sil: false }, 4); for (const v of [234, 218, 202]) g.circle(-79, v, 4, { f: 'red', s: 'none', sil: false }).line([[-72, v], [-55, v]], { w: 1.4 });
      g.mirror(() => { screw(g, 86, 176); }); screw(g, 86, 292);
      g.rect(-B.w / 2 - D.crown.out, D.crown.y0, B.w / 2 + D.crown.out, D.crown.y1, { f: 'red', w: 1.6 }, 5);
      g.path([['M', -130, D.lid.y0], ['L', 130, D.lid.y0], ['L', 130, 552], ['Q', 129, 566, 112, 571], ['Q', 60, 578, 0, 578], ['Q', -60, 578, -112, 571], ['Q', -129, 566, -130, 552], ['Z']], { f: 'red', w: 1.8 }).curve([[-116, 562], [-60, 569], [0, 570.5], [60, 569], [116, 562]], { s: '#f39a86', w: 2.4 });
      g.circle(0, 543, 10, { f: 'steel', sil: false }).rect(-1.5, 536, 1.5, 550, { f: 'dark', sil: false }); g.rect(-6, 520, 6, 536, { f: 'steel', sil: false }, 4);
      g.rect(-D.tray.w / 2 + 4, S.y1 - 8, D.tray.w / 2 - 4, D.tray.guard, { f: 'clear', o: 0.55, sil: false }, 4); // clear guard, so nothing rolls off
      // coins on the ledge
      for (const [x, , n] of C.stack) { g.rect(x - C.r, 80, x + C.r, 80 + n * C.t, { f: 'yellow' }, 0.8); for (let i = 1; i < n; i++) g.line([[x - C.r, 80 + i * C.t], [x + C.r, 80 + i * C.t]], { w: 0.8 }); }
      g.dim([-144, 0], [144, 0], '腳座 288', -30).dim([-144, 0], [-144, 578], '578', 26).dim([-94, 168], [94, 168], '投幣機構 188', -13).dim([-40, K.y], [40, K.y], '旋鈕 Ø 80', 0);
      g.note([-46, 284], [-148, 330], '硬幣小窗').note([C.slot, 312], [-148, 366], '投幣口').note([64, 279], [172, 300], '退幣鈕').note([D.cup.x, 112], [-148, 122], '退幣杯').note([0, 543], [172, 552], '鎖與鑰匙').note([30, 110], [172, 60], '取物口活板');
    },
    side(g) { // h = z, the front points right; the near wall is taken away
      for (const k of [-1, 1]) g.rect(k * D.feet.z - D.feet.r, 0, k * D.feet.z + D.feet.r, D.feet.h, { f: 'dark' }, 4);
      g.rect(S.z0, S.y0, S.z1, S.y1, { f: 'red', w: 1.8 }, 9); g.rect(S.z0 + 5, S.y0 + 5, S.z1 - 5, S.y1 - 5, { f: '#5b2a28', sil: false }, 5); g.rect(-44, 20, 92, 70, { f: 'steel', sil: false }, 3).note([20, 34], [58, 34], '錢箱');
      g.shape([[D.tray.z0, 82], [D.tray.z0, 66], [D.tray.z1 + 4, 66], [D.tray.z1 + 4, 84], [D.tray.z1, 84], [D.tray.z1, 70], [D.tray.z0 + 3, 70], [D.tray.z0 + 3, 82]], { f: 'dark', sil: false });
      g.rect(B.z0, B.y0, B.z1, B.y1, { f: 'red', w: 1.8 }); g.rect(B.z0 + 4, B.y0 + 2, B.z1 - 4, B.y1, { f: '#7a332c', sil: false }); g.rect(B.z1 - 4, 82, B.z1, 288, { f: 'cream', sil: false });
      g.rect(D.tray.z1 - 3, 70, D.tray.z1, D.tray.guard, { f: 'clear' });
      // chute and capsules on their way
      const fl = D.chute.floor; g.shape([...fl, ...fl.slice().reverse().map(([z, y], i) => [z - (i > 3 ? 2.4 : 0), y - 2.4])], { f: 'white', sil: false }); g.path([['M', -117, 236], ['L', -57, 236], ['L', -57, 214], ['L', 100, 150], ['L', 100, 85], ['L', -98, 169], ['Q', -117, 178, -117, 190], ['Z']], { f: 'white', o: 0.4, sil: false });
      ball(g, -80, 189, 2, 40); ball(g, 26, 145, 1, -70); g.curve([[-60, 178], [-20, 160], [2, 152]], { s: 'yellow', w: 2.4 }).line([[-6, 160], [3, 151], [-8, 149]], { s: 'yellow', w: 2.4 });
      g.at(108, D.outlet.hinge, { rot: 24 }, (p) => p.rect(-1.2, -64, 1.2, 0, { f: '#dfe5e8', sil: false }).circle(0, 0, 3, { f: 'steel', sil: false }));
      // hopper: back board, funnel, heap, wheel, deck, tunnel
      const fy = () => D.hopper.edge;
      g.rect(B.z0, D.hood.y0, D.hood.back, D.hood.y1, { f: 'red', w: 1.6 }); g.rect(D.hood.back, D.hood.y0, D.hood.z1, D.hood.y1, { f: 'clear', w: 1.6 }); g.rect(D.hopper.z0 - 3, W.y1, D.hopper.z0, D.hood.y1, { f: 'white', sil: false });
      heap(g, D.hopper.z0, D.hopper.z1, 272, 3, (h, v) => v < 308 && (Math.abs(h - W.z) > 62 || h < -40));
      g.shape([[W.z + 92, W.y1 - 14], [W.z + 92, W.y1], [D.hopper.z1, fy(D.hopper.z1 - W.z)], [D.hopper.z1, fy(D.hopper.z1 - W.z) - 4], [W.z + 95, W.y1 - 4], [W.z + 95, W.y1 - 14]], { f: 'white', sil: false });
      ball(g, W.z + 42, D.deck.y1 + 25, 4, 100);
      g.rect(W.z - W.r, W.y0 + 8, W.z - W.at - W.hole, W.y1, { f: 'white', sil: false }).rect(W.z - W.at + W.hole, W.y0, W.z + 22, W.y1, { f: 'white', sil: false }).rect(W.z + 68, W.y0 + 8, W.z + W.r, W.y1, { f: 'white', sil: false });
      for (let i = 0; i < 4; i++) g.shape([[W.z + 78 + i * 3, W.y0 + 9], [W.z + 79 + i * 3, W.y0], [W.z + 80 + i * 3, W.y0 + 9]], { f: 'white', w: 0.8, sil: false });
      g.blob([[W.z - 22, W.y1], [W.z - 16, W.y1 + 12], [W.z - 6, W.y1 + 30], [W.z, W.y1 + 33], [W.z + 6, W.y1 + 30], [W.z + 16, W.y1 + 12], [W.z + 22, W.y1]], { f: 'yellow', sil: false }); g.rect(W.z - 5, 206, W.z + 5, W.y1, { f: 'steel', sil: false });
      g.path([['M', -116, 278], ['C', -117, 298, -101, 296, -86, 296], ['C', -70, 296, -56, 296, -56, 278]], { s: 'steel', w: 4 });
      g.rect(B.z0 + 4, D.deck.y0, -115, D.deck.y1, { f: 'steel', sil: false }).rect(-57, D.deck.y0, 40, D.deck.y1, { f: 'steel', sil: false }).rect(58, D.deck.y0, B.z1 - 4, D.deck.y1, { f: 'steel', sil: false });
      // shaft: pinion, bearing, ratchet, coin drum, knob
      g.rect(30, K.y - 5, 140, K.y + 5, { f: 'steel', sil: false }).rect(43, K.y - 19.5, 55, K.y + 19.5, { f: 'yellow', sil: false }); for (const v of [-13, -5, 5, 13]) g.line([[43, K.y + v], [55, K.y + v]], { w: 1 });
      g.rect(32, 206, 38, D.deck.y0, { f: 'steel', sil: false }).rect(78, K.y - 24, 86, K.y + 24, { f: 'steel', sil: false }).rect(92, 206, 98, D.deck.y0, { f: 'steel', sil: false });
      g.rect(U.z0, U.y0, U.z1, U.y1, { f: 'steel', w: 1.6 }, 5); g.rect(U.z0 + 4, U.y0 + 6, U.z1 - 5, U.y1 - 4, { f: '#5d666e', sil: false }).rect(117, K.y - C.drum, 125, K.y + C.drum, { f: 'white', sil: false }).rect(120, K.y + C.seat - C.r, 122, K.y + C.seat + C.r, { f: 'yellow', sil: false });
      g.rect(115, U.y1 - 3, 128, 312, { f: 'yellow', w: 1.2 }, 3);
      g.path([['M', K.z0, K.y - K.r], ['L', K.z0 + 12, K.y - K.r + 1], ['Q', K.z0 + 17, K.y - 38, K.z0 + 19, K.y - 34], ['L', K.z1 - 4, K.y - 31], ['Q', K.z1, K.y - 30, K.z1, K.y - 25], ['L', K.z1, K.y + 25], ['Q', K.z1, K.y + 30, K.z1 - 4, K.y + 31], ['L', K.z0 + 19, K.y + 34], ['Q', K.z0 + 17, K.y + 38, K.z0 + 12, K.y + K.r - 1], ['L', K.z0, K.y + K.r], ['Z']], { f: 'yellow', w: 1.8 });
      g.rect(D.card.z, D.card.y - 49, D.card.z + 1.5, D.card.y + 49, { f: 'yellow', sil: false });
      // bands, lid, key
      g.rect(B.z0 - 3, D.waist.y0, B.z1 + D.waist.out, D.waist.y1, { f: 'red', w: 1.6 }, 5).rect(B.z0 - 3, D.crown.y0, B.z1 + D.crown.out, D.crown.y1, { f: 'red', w: 1.6 }, 5);
      g.path([['M', B.z0, D.lid.y0], ['L', B.z1, D.lid.y0], ['L', B.z1, 552], ['Q', B.z1 - 1, 566, B.z1 - 20, 571], ['Q', 40, 578, -47, 578], ['Q', -140, 578, B.z0 + 20, 571], ['Q', B.z0 + 1, 566, B.z0, 552], ['Z']], { f: 'red', w: 1.8 });
      g.rect(B.z1, 533, B.z1 + 5, 553, { f: 'steel' }, 2).rect(B.z1 + 5, 540, B.z1 + 14, 546, { f: 'steel' }).rect(B.z1 + 13, 533, B.z1 + 34, 553, { f: 'steel' }, 8); g.circle(B.z0 + 2, D.lid.y0 - 1, 5, { f: 'steel' });
      g.dim([S.z0, 0], [S.z1, 0], '腳座 420', -30).dim([B.z0, 206], [B.z1, 206], '機身 314', -118).note([-86, 296], [-232, 330], '隧道蓋').note([49, 246], [216, 262], '齒輪 10:50').note([82, 206], [226, 196], '棘輪').note([W.z, 300], [-232, 390], '攪拌錐').note([-20, 164], [-232, 152], '滑道 23°').note([121, 262], [226, 330], '投幣轉鼓').note([W.z + 80, 262], [226, 296], '五格轉盤');
    },
    top(g) {
      const f = (z) => -z;
      g.rect(-S.w / 2, f(S.z0), S.w / 2, f(S.z1), { f: 'red', w: 1.8 }, S.r); g.rect(-S.w / 2 + 6, f(S.z0 + 6), S.w / 2 - 6, f(S.z1 - 6), { s: '#f39a86', w: 1.6 }, S.r - 5);
      g.rect(-D.tray.w / 2, f(D.tray.z0), D.tray.w / 2, f(D.tray.z1), { f: 'dark', sil: false }, D.tray.r); g.rect(-D.tray.w / 2 + 6, f(D.tray.z0), D.tray.w / 2 - 6, f(D.tray.z1 - 6), { s: '#5a5f69', w: 1 }, D.tray.r - 4);
      g.rect(-U.x, f(U.z0 - 6), U.x, f(U.z1), { f: 'steel', sil: false }, 5); g.rect(-37, f(150), 37, f(K.z1), { f: 'yellow', sil: false }, 6); g.rect(-K.r, f(K.z0), K.r, f(K.z0 + 16), { f: 'yellow', sil: false }, 4); g.rect(C.slot - 21, f(115.5), C.slot + 21, f(128), { f: 'yellow', sil: false }, 3).rect(C.slot - 14.5, f(119.4), C.slot + 14.5, f(122.6), { f: 'dark', sil: false });
      g.rect(-B.w / 2 - 4, f(B.z0 - 3), B.w / 2 + 4, f(B.z1 + 4), { f: 'red', w: 1.6, sil: false }, B.r + 3); g.rect(-B.w / 2, f(B.z0), B.w / 2, f(B.z1), { f: 'red', w: 1.8, sil: false }, B.r);
      // half of the lid is drawn as if cut away, to show wheel and tunnel
      const z0 = f(W.z); g.path([['M', 0, f(-190)], ['L', 108, f(-190)], ['Q', 118, f(-190), 118, f(-180)], ['L', 118, f(88)], ['Q', 118, f(98), 108, f(98)], ['L', 0, f(98)], ['Z']], { f: '#8f3a31', sil: false }); g.rect(0, f(D.hopper.z0), 116, f(96), { f: 'clear', sil: false });
      const half = (r, o) => g.path([['M', 0, z0 + r], ['C', r * 0.5523, z0 + r, r, z0 + r * 0.5523, r, z0], ['C', r, z0 - r * 0.5523, r * 0.5523, z0 - r, 0, z0 - r], ['Z']], { sil: false, ...o }); half(W.r, { f: 'white' }); for (let i = 0; i < 25; i++) { const a = (i + 0.5) / 25 * Math.PI; g.line([[Math.sin(a) * 79, z0 + Math.cos(a) * 79], [Math.sin(a) * 89, z0 + Math.cos(a) * 89]], { w: 0.8 }); }
      for (const a of [36, 108]) { const q = a * Math.PI / 180, h = Math.sin(q) * W.at, v = z0 - Math.cos(q) * W.at; g.circle(h, v, W.hole, { f: 'dark', sil: false }); ball(g, h, v, a === 36 ? 0 : 2, 30 + a); } half(22, { f: 'yellow' });
      g.path([['M', 0, z0 + 21], ['L', 14, z0 + 20], ['L', 50, z0 + 62], ['Q', 28, z0 + 82, 0, z0 + 81], ['Z']], { f: 'steel', sil: false, o: 0.92 });
      g.line([[0, f(-196)], [0, f(104)]], { w: 1.2, dash: '8 5' }); g.path([['M', -8, f(-190)], ['L', -100, f(-190)], ['Q', -116, f(-190), -116, f(-174)], ['L', -116, f(80)], ['Q', -116, f(96), -100, f(96)], ['L', -8, f(96)]], { s: '#f39a86', w: 2 });
      g.rect(-10, f(110), 10, f(115), { f: 'steel', sil: false }).rect(-2, f(115), 2, f(144), { f: 'steel', sil: false }); for (const [x, z] of C.stack) g.circle(x, f(z), C.r, { f: 'yellow', sil: false }).circle(x, f(z), C.r - 3, { w: 0.8 });
      g.dim([-S.w / 2, f(S.z0)], [S.w / 2, f(S.z0)], '288', 24).note([40, z0 + 60], [166, z0 + 90], '隧道蓋').note([60, z0], [166, z0 + 20], '五格轉盤').note([0, f(150)], [-150, f(168)], '托盤').note([129, f(178)], [172, f(196)], '硬幣 Ø 26');
    },
  },
});
