// 音樂盒 — three-view sheet. The side view is a cutaway through barrel, cylinder and comb: the movement was laid out first, then the box.
import { defineSheet } from '../../kit/sheet.js';
import { NOTES, TEETH, T } from './score.js';

const RAD = Math.PI / 180, TAU = Math.PI * 2;
export const D = {
  box: { w: 170, d: 120, wall: 6.5, r: 8, base: 8, rim: 60.5, plinth: [4, 9.5], out: 2.2 },
  feet: { x: 72, z: 47, r: 7.5, h: 4.5 },
  drawer: { x0: -64, x1: 64, y0: 9.8, y1: 21.2, depth: 92, travel: 58, front: 5 },
  floor: [21.8, 24.2],                                              // board between drawer and movement
  wallX: [-6, -3.6],                                                // partition between movement and pond
  lid: { h: 31.5, open: 105, hinge: [-61.2, 60.5], mirror: 25.4 }, // hinge axis [z, y]; mirror: height of the glass above the rim, lid shut
  bed: { x0: -77.6, x1: -7, z0: -52, z1: 51.5, y0: 24.8, y1: 27 },
  axis: 42,                                                         // height of barrel, cylinder and train: all in one level plane
  cyl: { R: 12.5, pin: 1, pinD: 0.56, x0: -68.4, x1: -15, reach: 12.85, lift: 0.8 },   // reach: distance axis to tooth tips
  comb: { x0: -66.6, x1: -16.6, t: 0.75, bass: 37.5, treble: 25, back: 50.5, heads: 5 }, // z of the tooth roots, bass left
  barrel: { z: -27, R: 12.6, x0: -68.6, x1: -47 },
  // tooth counts: cylinder:barrel 1:1; cylinder -> fan 60/12 x 50/10 x 24/3 = 200; cylinder -> table 30/15 = 2; sun 22 : planet 44
  gear: { drive: { N: 36, m: 0.75, x: [-71.6, -69.4] }, great: { N: 60, m: 0.45, x: [-14.4, -12.8] }, pin2: { N: 12, m: 0.45 }, wheel2: { N: 50, m: 0.4, x: [-12.2, -11.1] }, pin3: { N: 10, m: 0.4 }, worm: { N: 24, m: 0.5, starts: 3, r: 2.2, x: -23 }, bevel: { N: 30, n: 15, m: 0.5 }, sun: { N: 22, m: 0.5 }, planet: { N: 44, m: 0.5 } },
  fan: { r: 6.2, y0: 49.4, y1: 54.6 },
  lever: { x: -8.3, y: 54, pivot: 8, handle: 43, finger: -37.4, swing: 5 },
  key: { x: -108, r: 9.5 },
  lidStop: { x: -13.4, z: -51.4, top: 62.6 },                        // plunger pressed by the lid
  pane: { y0: 57.4, y1: 58.8 },
  table: { x: 37.5, r: 35, y0: 54.6, y1: 57 },                      // the pond: turns twice per tune
  deck: { y: 58.6, x1: 76.2 },
  cam: { r0: 14, r1: 33.4, y0: 45.6, crane: { r: 16.5, waves: 6, lift: 2 }, boats: { r: 30.4, waves: 8, lift: 1.3 } },
  crane: { at: [-10, 13.12], h: 22 }, tea: { at: [9.5, -11.5], r: 9.6, h: 27.2 }, boats: [24, 152, 262], // positions on the table (x, z); boats: degrees from +x towards +z
  stay: { lid: [30, 5], pin: [-12, 54.6], slot: 73 },               // slotted arm: pivot in the lid [from hinge, above rim], pin on the wall [z, y]
};
const B = D.box, A = D.axis, L = D.lid, C = D.cyl;
/** Point of the open lid: a = from the hinge towards the front edge, b = above the rim when shut -> [z, y]. */
export const lidPoint = (a, b, deg = L.open) => { const s = Math.sin(deg * RAD), c = Math.cos(deg * RAD); return [L.hinge[0] + a * c - b * s, L.hinge[1] + b * c + a * s]; };
export const toothX = (i) => D.comb.x0 + (D.comb.x1 - D.comb.x0) * i / (TEETH.length - 1);
export const toothRoot = (i) => D.comb.bass + (D.comb.treble - D.comb.bass) * (i / (TEETH.length - 1)) ** 0.8;
// where a pin lets go of its tooth: its tip has come up to the height where its reach is just the distance of the tooth tips
export const RELEASE = Math.acos(C.reach / (C.R + C.pin)), TIP = (C.R + C.pin) * Math.sin(RELEASE) - C.lift; // TIP: underside of a tooth above the axis

const cog = (h, v, N, m, a0 = 0) => Array.from({ length: N * 4 }, (_, i) => { const r = N * m / 2 + (i % 4 === 1 || i % 4 === 2 ? m : -1.2 * m), a = a0 + TAU * (i - 1.5) / (N * 4); return [h + r * Math.cos(a), v + r * Math.sin(a)]; });
const lanterns = (g, s) => { for (const x of [-s, s]) g.line([[x, 14.4], [x, 13]], { w: 0.8 }).ellipse(x, 11.6, 1.25, 1.5, { f: 'lantern', w: 0.8, sil: false }); };
function pavilion(g) { // seen level, floor at v = 0
  const r = D.tea.r;
  g.rect(-r, 0, r, 1.6, { f: 'stone', w: 1 }).rect(-r + 1, 1.6, r - 1, 2.8, { f: 'stone', w: 1 });
  for (const x of [-7.6, -3.8, 3.8, 7.6]) g.line([[x, 2.8], [x, 14.6]], { t: 0.9, f: 'lantern' });
  g.line([[-7.6, 5.4], [7.6, 5.4]], { w: 1.4, s: 'lantern' }).line([[-7.6, 4], [7.6, 4]], { w: 0.9, s: 'lantern' }); g.rect(-2.4, 2.8, 2.4, 5.6, { f: 'ebony', w: 0.8, sil: false }); g.ellipse(0, 6.4, 1.2, 0.9, { f: 'crane', w: 0.8, sil: false });
  const eave = (k) => [[k * 11.6, 16.8], [k * 9.4, 15], [k * 5, 14.3], [0, 14.1]]; g.blob([[-11.6, 16.8], [-9.4, 15], [-5, 14.3], [0, 14.1], [5, 14.3], [9.4, 15], [11.6, 16.8], [8, 17.2], [4.4, 19.4], [1.6, 23.2], [0, 24.4], [-1.6, 23.2], [-4.4, 19.4], [-8, 17.2]], { f: 'roof', w: 1.3 });
  for (const x of [-7.4, -3.6, 0, 3.6, 7.4]) g.curve([[x, 15], [x * 0.62, 18.4], [x * 0.16, 23.6]], { w: 1, s: 'brass' }); void eave;
  g.shape([[-1.1, 24], [1.1, 24], [0.5, 25.4], [0.8, 26.2], [0, 27.2], [-0.8, 26.2], [-0.5, 25.4]], { f: 'brass', w: 0.8 }); lanterns(g, 9.2);
}
function crane(g) { // facing +h, standing at v = 0
  g.rect(-4.4, 0, 4.4, 1.3, { f: 'stone', w: 1 }, 0.6); g.line([[0.2, 1.3], [0, 9.6]], { t: 0.55, f: 'ebony' }); g.line([[1.2, 9.4], [3.6, 6.8], [1.4, 5.2]], { t: 0.5, f: 'ebony' });
  g.blob([[-6.4, 9.4], [-3, 8.6], [1.5, 8.8], [4, 11], [4.6, 13.6], [3.7, 16.2], [4.1, 18.6], [5.3, 19.6], [4.8, 20.9], [3.3, 20.7], [2.4, 18.4], [2.2, 15.8], [2, 13.8], [-1, 12.8], [-4.4, 11.6]], { f: 'crane', w: 1.2 });
  g.shape([[5.2, 20.2], [9, 19], [5.1, 19.2]], { f: 'brass', w: 0.7 }); g.ellipse(4.1, 20.8, 0.9, 0.5, { f: 'lantern', w: 0.6 });
  g.blob([[-1.6, 12], [2.2, 12.4], [1.2, 16.6], [-3, 20.4], [-8.6, 22.4], [-9, 21], [-7.8, 18.4], [-5, 14.6]], { f: 'crane', w: 1.2 }); for (const [x, y] of [[-8.6, 22], [-8.8, 20.4], [-7.6, 18.2]]) g.line([[-3, 15.4], [x, y]], { w: 0.8 }); g.blob([[-5, 9.8], [-9.4, 7.6], [-8, 10.6]], { f: 'ebony', w: 0.8 });
}
const boat = (g, h, v) => g.shape([[h - 5.2, v + 2.8], [h - 3, v], [h + 3, v], [h + 5.2, v + 2.8], [h + 1.8, v + 2], [h, v + 4.8], [h - 1.8, v + 2]], { f: 'crane', w: 1 });
const blossom = (g, h, v, r, o) => { for (let i = 0; i < 5; i++) { const a = (0.25 + i / 5) * TAU; g.circle(h + r * 0.56 * Math.cos(a), v + r * 0.56 * Math.sin(a), r * 0.46, { f: 'pearl', w: 0.7, sil: false, ...o }); } g.circle(h, v, r * 0.22, { f: 'brass', w: 0.6, sil: false }); };
/** Inlaid plum branch of the front panel, also read by the model: [x, y] on the face, thick end first, and the flowers [x, y, r]. */
export const BRANCH = { stems: [[[-74, 27.5], [-62, 32], [-50, 38], [-37, 41], [-22, 47], [-8, 48.5]], [[-50, 38], [-44, 45], [-36, 51], [-30, 53]], [[-37, 41], [-27, 38.5], [-17, 34.5]], [[74, 54], [63, 51], [52, 45.5], [41, 43]], [[63, 51], [57, 43], [50, 36.5]]], flowers: [[-62, 34.2, 4.6], [-45.5, 44.8, 4], [-31, 52, 3.4], [-34, 40.6, 4.8], [-18, 34.8, 3.2], [-13, 48.4, 4.2], [60, 50, 4.4], [50.5, 45.6, 3.4], [51, 37.2, 4]], buds: [[-7, 48.6], [-24, 47], [-24.5, 37.8], [-39, 49.4], [40, 43], [56.6, 42.6], [68, 53.2]] };
const stringing = [[-78, 25.4], [78, 25.4], [78, 57], [-78, 57]];

export default defineSheet({
  id: 'pavilion', title: '月夜水亭音樂盒', sub: `發條滾筒式　·　${B.w} × ${B.d} mm，闔上高 92 mm　·　${TEETH.length} 齒音梳、${NOTES.length} 支針，一圈 ${T} 秒　·　布拉姆斯〈搖籃曲〉`, unit: 'mm', grid: 10, layout: 'tall',
  bounds: { x: [-108, 87.2], y: [0, 178.4], z: [-124.5, 62.2] },
  palette: [
    { key: 'wood', name: '箱體 紅木亮漆', hex: '#74301f' }, { key: 'ebony', name: '線腳 黑檀', hex: '#2c1a15' }, { key: 'brass', name: '機芯、嵌線 黃銅', hex: '#d3a349' }, { key: 'steel', name: '音梳、軸 鋼', hex: '#b7bfc7' },
    { key: 'velvet', name: '內襯 墨藍絨布', hex: '#1f2f52' }, { key: 'mirror', name: '彩繪鏡', hex: '#a9b9c6' }, { key: 'moon', name: '金箔月亮', hex: '#e9d9a4' }, { key: 'pearl', name: '螺鈿', hex: '#dfe7e2' }, { key: 'pond', name: '池水 漆面', hex: '#1d5358' },
    { key: 'roof', name: '亭頂 翠綠釉', hex: '#2f7a62' }, { key: 'lantern', name: '柱與燈籠 朱紅', hex: '#cf3b2a' }, { key: 'crane', name: '白鶴、紙船', hex: '#f4f0e6' }, { key: 'stone', name: '石', hex: '#9a9689' },
  ],
  notes: ['滾筒上的針就是曲譜：角度＝時間，左右位置＝哪一根音梳齒', '發條、滾筒、輪系的軸心同在離桌 42 mm 的平面，切一刀全看得到', '滾筒轉 1 圈：風扇 200 圈，池面 2 圈，池面下的凸輪讓鶴振翅、船起伏', '撥桿的鋼絲伸進風扇，整台就停；壓力來自發條，速度由風扇決定', '鏡上的月亮是水亭的布景，所以亭子不高過 27 mm，闔蓋碰不到', '鏍鈿只嵌正面一枝梅花，其餘只有細銅線'.replace('鏍', '螺')],
  views: {
    front(g) {
      const lid = (a, b) => lidPoint(a, b)[1], w = B.w / 2, iw = w - B.wall;
      g.rect(-w - 1.6, lid(121.2, 0) - 4.4, w + 1.6, lid(122.8, 0), { f: 'ebony' }, 2); g.rect(-w, 58, w, lid(121.2, 0) - 1.6, { f: 'wood', w: 1.6 }, 4); g.rect(-iw, 60, iw, lid(114.7, 0), { f: 'velvet', sil: false }, 2);
      const my0 = 60, my1 = lid(113.5, 24); g.rect(-iw + 1.5, my0, iw - 1.5, my1, { f: 'mirror', sil: false }, 2); g.circle(26, 128, 21, { f: 'moon', w: 0.8, sil: false });
      for (const [x, y, s] of [[14, 119, 1], [40, 137, 0.8], [-40, 146, 1.1], [-8, 104, 0.8]]) g.curve([[x - 16 * s, y], [x - 8 * s, y + 3 * s], [x, y + 0.6], [x + 9 * s, y + 3.4 * s], [x + 18 * s, y]], { s: '#eef3f5', w: 2 });
      g.curve([[-77, 158], [-60, 150], [-44, 149], [-26, 141], [-14, 142]], { s: 'ebony', t: 0.9 }).curve([[-60, 150], [-52, 138], [-41, 131]], { s: 'ebony', t: 0.7 }); for (const [x, y, r] of [[-44, 150, 3.4], [-26, 142, 3], [-52, 139, 3.4], [-41, 131, 2.6], [-66, 153, 3]]) blossom(g, x, y, r, { f: '#f3e3df' });
      g.rect(-w - 1.2, 60.5, w + 1.2, 63.5, { f: 'ebony', w: 1 }, 1);
      // on the deck: the scene, the lever, the movement's top just under the glass
      const [px] = D.tea.at, X = D.table.x; g.at(X + px, D.table.y1, {}, pavilion); g.at(X + D.crane.at[0], D.table.y1, {}, crane); for (const a of D.boats.slice(0, 2)) boat(g, X + D.cam.boats.r * Math.cos(a * RAD), D.table.y1);
      g.line([[D.lever.x, 56], [D.lever.x, 65]], { t: 1.4, f: 'steel' }).circle(D.lever.x, 65.6, 2, { f: 'brass', w: 1 });
      // stay on the right, key on the left
      g.line([[iw - 1, 58], [iw - 1, lid(30, 5)]], { s: 'brass', w: 3 });
      const k = D.key; g.rect(k.x + 14, A - 2.2, -w, A + 2.2, { f: 'brass' }, 1); g.shape([[k.x + 15, A - 4], [k.x + 15, A + 4], [k.x + 9, A + 9.6], [k.x + 2, A + 9.2], [k.x, A + 4], [k.x, A - 4], [k.x + 2, A - 9.2], [k.x + 9, A - 9.6]], { f: 'brass', w: 1.3 });
      // body, plinth, feet, drawer, inlay
      g.mirror(() => g.shape([[D.feet.x - 5, 0], [D.feet.x + 5, 0], [D.feet.x + 7.5, 5], [D.feet.x - 7.5, 5]], { f: 'brass', w: 1 }));
      g.rect(-w, B.base, w, B.rim, { f: 'wood', w: 1.8 }, 2); g.rect(-w - B.out, B.plinth[0], w + B.out, B.plinth[1], { f: 'ebony' }, 1.6); g.rect(-w - 1, B.rim - 2.6, w + 1, B.rim, { f: 'ebony' }, 1);
      g.rect(D.drawer.x0, D.drawer.y0, D.drawer.x1, D.drawer.y1, { f: 'wood', w: 1.6 }, 0.6).rect(D.drawer.x0 + 2.4, D.drawer.y0 + 2, D.drawer.x1 - 2.4, D.drawer.y1 - 2, { s: 'brass', w: 1 }).circle(0, 15.5, 2.6, { f: 'brass', w: 1 });
      g.shape(stringing, { s: 'brass', w: 1.4 }); for (const s of BRANCH.stems) g.curve(s, { s: 'brass', w: 2.4 }); for (const [x, y, r] of BRANCH.flowers) blossom(g, x, y, r); for (const [x, y] of BRANCH.buds) g.circle(x, y, 0.9, { f: 'pearl', w: 0.6, sil: false });
      g.dim([-w, 0], [w, 0], '170', -9).dim([87, 0], [87, 60.5], '60.5', -8).dim([-108, 0], [-108, 178], '178（開蓋）', 7).note([26, 141], [96, 164], '月亮在鏡上').note([X + px, 84], [98, 96], '茶亭 27').note([X + D.crane.at[0] - 6, 78], [-20, 86], '鶴').note([k.x + 6, A], [-104, 74], '發條鑰匙').note([D.lever.x, 66], [-40, 76], '撥桿：奏／停').note([0, 15.5], [28, -4.5], '抽屜');
    },
    side(g) { // cut through the movement, seen from the left; the key is on this side, dashed
      const hw = B.d / 2, i = hw - B.wall, P = (a, b) => lidPoint(a, b), z = D.barrel.z;
      g.shape([P(1.2, 0), P(1.2, 28), P(5, 31.5), P(117, 31.5), P(121.2, 28), P(121.2, 0)], { f: '#33456f', w: 1.2 }); // far side wall, lined with velvet
      g.shape([P(1.2, 0), P(1.2, 28), P(5, 31.5), P(117, 31.5), P(121.2, 28), P(121.2, 0), P(114.7, 0), P(114.7, 26), P(7.7, 26), P(7.7, 0)], { f: 'wood', w: 1.6 }); g.shape([P(119.6, 0), P(122.8, 0), P(122.8, 4.4), P(121.2, 4.6), P(119.6, 4.6)], { f: 'ebony', w: 1 }); g.shape([P(7.7, 26), P(114.7, 26), P(114.7, 24.6), P(7.7, 24.6)], { f: 'mirror', w: 1 });
      g.line([[D.stay.pin[0], D.stay.pin[1]], P(...D.stay.lid)], { t: 2.6, s: 'brass', f: 'brass' }); g.circle(...P(...D.stay.lid), 1.6, { f: 'steel', w: 1 }); g.circle(L.hinge[0], L.hinge[1], 2, { f: 'brass', w: 1 });
      g.at(D.tea.at[1], D.table.y1, {}, pavilion); g.at(D.crane.at[1], D.table.y1, {}, crane); boat(g, 27, 57); boat(g, -30, 57); g.circle(D.lever.handle, 65.6, 2, { f: 'brass', w: 1 }).line([[D.lever.handle, 55], [D.lever.handle, 64]], { t: 1.4, f: 'steel' });
      for (const k of [-1, 1]) { g.shape([[k * D.feet.z - 5, 0], [k * D.feet.z + 5, 0], [k * D.feet.z + 7.5, 5], [k * D.feet.z - 7.5, 5]], { f: 'brass', w: 1 }); }
      g.rect(-hw, B.base, hw, B.rim, { f: '#efe9dc', w: 1.4 }); g.rect(-hw, B.base, -i, B.rim, { f: 'wood' }); g.rect(i, D.floor[0], hw, B.rim, { f: 'wood' }); g.rect(-hw - B.out, B.plinth[0], hw + B.out, B.plinth[1], { f: 'ebony' }, 1.6); g.rect(-hw - 1, B.rim - 2.6, -hw + 2, B.rim, { f: 'ebony', w: 1 }).rect(hw - 2, B.rim - 2.6, hw + 1, B.rim, { f: 'ebony', w: 1 });
      // drawer with its letter, floor, bedplate
      g.rect(hw - 5, D.drawer.y0, hw, D.drawer.y1, { f: 'wood' }).rect(-32, 11, hw - 5, 12.6, { f: 'wood', w: 1 }).rect(-32, 11, -30, 20.4, { f: 'wood', w: 1 }).rect(-10, 12.8, 36, 14.6, { f: 'crane', w: 0.8 }).circle(hw + 1.6, 15.5, 1.6, { f: 'brass', w: 1 });
      g.rect(-i, D.floor[0], i, D.floor[1], { f: 'wood', w: 1.2 }).rect(D.bed.z0, D.bed.y0, D.bed.z1, D.bed.y1, { f: 'brass' }); g.rect(-52.5, D.pane.y0, 52.5, D.pane.y1, { f: 'mirror', w: 1 });
      // barrel with its spring, cylinder with pins, gears behind
      g.shape(cog(z, A, 36, 0.75), { f: 'brass', w: 0.9 }).circle(z, A, D.barrel.R, { f: 'brass', w: 1.2 }).circle(z, A, 11.6, { f: '#efe9dc', w: 1 }); { const p = []; for (let k = 0; k <= 150; k++) { const u = k / 150, r = 3 + 8.3 * u, a = u * TAU * 7; p.push([z + r * Math.cos(a), A + r * Math.sin(a)]); } g.line(p, { s: '#50606e', w: 1.7 }); } g.circle(z, A, 2.6, { f: 'steel', w: 1 });
      g.shape(cog(0, A, 36, 0.75, TAU / 72), { f: 'brass', w: 0.9 }).circle(0, A, C.R, { f: 'brass', w: 1.6 }).circle(0, A, C.R - 1.2, { f: '#efe9dc', w: 1 }).circle(0, A, 1.5, { f: 'steel', w: 1 });
      for (const n of NOTES) { const a = RELEASE - TAU * n.t / T; g.line([[C.R * Math.cos(a), A + C.R * Math.sin(a)], [(C.R + C.pin) * Math.cos(a), A + (C.R + C.pin) * Math.sin(a)]], { w: 1.2, s: '#6d5a2a' }); }
      // comb: tooth, lead weight, block, screw
      const y = A + TIP; g.shape([[C.reach, y], [D.comb.back, y - 0.3], [D.comb.back, y + 1.9], [D.comb.bass, y + 1.9], [D.comb.bass - 2, y + 0.75], [C.reach, y + 0.75]], { f: 'steel', w: 1.1 }).rect(14.6, y - 2.4, 20, y, { f: '#59616b', w: 0.9 }).rect(D.comb.bass + 0.4, D.bed.y1, D.comb.back, y - 0.2, { f: 'brass', w: 1 }).rect(43, y + 1.9, 47, y + 3.6, { f: 'steel', w: 0.9 });
      g.circle(z, A, 9.6, { s: 'ebony', w: 1, dash: '5 4' });
      g.dim([-hw, 0], [hw, 0], '120', -9).dim([z, A], [0, A], '27', -20).note([z, 50], [-88, 38], '發條盒 36 齒').note([6, A + 12], [30, 100], `滾筒 Ø 25、${NOTES.length} 支針`).note([30, y + 0.7], [66, 74], '音梳').note([17, y - 1.6], [66, 61], '鉛塊').note(P(60, 25), [-60, 150], '彩繪鏡').note([-30, 14], [-92, 18], '抽屜').note([-50, 76], [-28, 96], '長孔撐桿');
    },
    top(g) { // v = -z
      const w = B.w / 2, hd = B.d / 2, i = w - B.wall, zi = hd - B.wall, X = D.table.x;
      const back = -lidPoint(121.2, 31.5)[0]; g.rect(-w - 1.6, 60, w + 1.6, back - 1, { f: 'wood', w: 1.6 }, 3); g.rect(-w, 62, w, -lidPoint(121.2, 0)[0], { f: 'ebony', w: 1, sil: false }, 2).rect(-i + 2, 62, i - 2, 88, { f: 'mirror', sil: false }, 1);
      const k = D.key; g.rect(k.x + 14, -D.barrel.z - 2.2, -w, -D.barrel.z + 2.2, { f: 'brass' }, 1).rect(k.x, -D.barrel.z - 1.6, k.x + 15, -D.barrel.z + 1.6, { f: 'brass' }, 1.4);
      g.rect(-w - B.out, -hd - B.out, w + B.out, hd + B.out, { f: 'ebony' }, B.r + 2); g.rect(-w, -hd, w, hd, { f: 'wood', w: 1.4, sil: false }, B.r); g.rect(-i, -zi, i, zi, { f: 'velvet', w: 1.2, sil: false }, 1.5); g.circle(0, -62.4, 2.4, { f: 'brass', w: 1 });
      // movement under glass
      g.rect(D.bed.x0, -D.bed.z1, D.bed.x1, -D.bed.z0, { f: '#b98d3f', w: 1, sil: false }, 2);
      const Y = -D.barrel.z; g.rect(D.barrel.x0, Y - 12.6, D.barrel.x1, Y + 12.6, { f: 'brass', w: 1.2, sil: false }, 1); for (const x of [-64, -58, -52]) g.line([[x, Y - 12.6], [x, Y + 12.6]], { w: 0.7 });
      const G = D.gear, disc = (gr, v) => { const r = gr.N * gr.m / 2 + gr.m; g.rect(gr.x[0], v - r, gr.x[1], v + r, { f: 'brass', w: 1, sil: false }); for (let q = -0.95; q < 1; q += 0.13) g.line([[gr.x[0], v + r * q], [gr.x[1], v + r * q]], { w: 0.5 }); }; disc(G.drive, 0); disc(G.drive, Y);
      g.line([[-76, 0], [33, 0]], { t: 2.6, f: 'steel', sil: false }).line([[-77, Y], [-85, Y]], { t: 3, f: 'steel', sil: false }).line([[-27, 28.2], [-8, 28.2]], { t: 1.4, f: 'steel', sil: false });
      g.rect(C.x0, -C.R, C.x1, C.R, { f: '#dcae56', w: 1.4, sil: false }, 0.6); for (const n of NOTES) { const a = RELEASE - TAU * n.t / T; if (Math.sin(a) > 0) g.circle(toothX(n.tooth), -(C.R + 0.6) * Math.cos(a), 0.36, { f: '#5d4a1f', s: 'none', sil: false }); }
      disc(G.great, 0); disc({ N: 50, m: 0.4, x: G.wheel2.x }, 16.2); g.rect(-24.4, 22, -21.6, 34.4, { f: 'brass', w: 0.9, sil: false }); g.at(G.worm.x, 36.4, { rot: 28 }, (p) => p.rect(-6.2, -0.4, 6.2, 0.4, { f: 'steel', w: 0.9, sil: false }).circle(0, 0, 1.3, { f: 'lantern', w: 0.8, sil: false }));
      TEETH.forEach((_, q) => g.rect(toothX(q) - 0.58, -C.reach, toothX(q) + 0.58, -toothRoot(q), { f: 'steel', w: 0.7, sil: false })); g.shape([[D.comb.x0 - 2.4, -D.comb.bass], ...Array.from({ length: 9 }, (_, q) => { const u = q / 8 * (TEETH.length - 1); return [toothX(u), -toothRoot(u)]; }), [D.comb.x1 + 1.4, -D.comb.treble], [D.comb.x1 + 1.4, -D.comb.back], [D.comb.x0 - 2.4, -D.comb.back]], { f: 'steel', w: 1.2, sil: false }); for (let q = 0; q < 5; q++) g.circle(-64 + q * 11.4, -45.6, 1.9, { f: 'brass', w: 0.9, sil: false });
      g.rect(-77.6, -52.6, -10.6, 52.6, { f: 'mirror', o: 0.16, s: 'none', sil: false }).rect(-77.6, -52.6, -10.6, 52.6, { s: 'brass', w: 2 }).rect(-10.6, -52.6, -1.6, 52.6, { f: 'brass', w: 1, sil: false }).line([[D.lever.x, -40], [D.lever.x, -46]], { s: 'ebony', w: 5 }).circle(D.lever.x, -D.lever.handle, 2, { f: 'brass', w: 1.2, sil: false });
      // pond
      g.circle(X, 0, D.table.r + 1.6, { f: 'brass', w: 1.2, sil: false }).circle(X, 0, D.table.r, { f: 'pond', w: 1.2, sil: false }); for (const r of [31, 25, 19]) g.circle(X, 0, r, { s: '#5b9aa0', w: 0.8 });
      const hex = (r, a0) => Array.from({ length: 6 }, (_, q) => [X + D.tea.at[0] + r * Math.cos(a0 + q * TAU / 6), -D.tea.at[1] + r * Math.sin(a0 + q * TAU / 6)]); g.shape(hex(12.2, 0), { f: 'roof', w: 1.2, sil: false }); for (const p of hex(12.2, 0)) g.line([[X + D.tea.at[0], -D.tea.at[1]], p], { s: 'brass', w: 1.6 }); g.circle(X + D.tea.at[0], -D.tea.at[1], 1.4, { f: 'brass', w: 0.8, sil: false });
      const [cx, cz] = [X + D.crane.at[0], -D.crane.at[1]]; g.circle(cx, cz, 4.6, { f: 'stone', w: 1, sil: false }); g.blob([[cx - 1, cz + 2], [cx - 4, cz + 9], [cx - 7, cz + 11], [cx - 7, cz + 6], [cx - 3, cz], [cx - 7, cz - 6], [cx - 7, cz - 11], [cx - 4, cz - 9], [cx - 1, cz - 2], [cx + 4, cz - 0.8], [cx + 8, cz], [cx + 4, cz + 0.8]], { f: 'crane', w: 1, sil: false });
      for (const a of D.boats) g.at(X + D.cam.boats.r * Math.cos(a * RAD), -D.cam.boats.r * Math.sin(a * RAD), { rot: -a + 90 }, (p) => p.shape([[-5.2, 0], [0, 2.4], [5.2, 0], [0, -2.4]], { f: 'crane', w: 1, sil: false }).line([[-1.8, 0], [1.8, 0]], { w: 1.4 }));
      g.dim([-w, -hd], [w, -hd], '170', -9).note([-42, 6], [-116, -36], '滾筒').note([-50, -30], [-94, -60], `音梳 ${TEETH.length} 齒`).note([-23, 36], [-30, 76], '風扇調速器').note([X + 30, 22], [60, 74], '轉動的池面 Ø 70').note([D.lever.x, -43], [20, -72], '撥桿').note([-58, 30], [-116, 60], '發條盒');
    },
  },
});
