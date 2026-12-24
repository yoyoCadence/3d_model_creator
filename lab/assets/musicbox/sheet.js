// 雙曲音樂盒: a cylinder music box in a rosewood case, lid open. Sizes are in D (case, frame), CYL/COMB (score.js), T (comb.js), G/STAR (train.js). Millimetres.
// y = 0 is the table, front = +z, the comb faces the front. The cylinder's axis runs along x through (AXIS.y, AXIS.z).
import { defineSheet } from '../../kit/sheet.js';
import { CYL, COMB, REACH, TEETH, toothX } from './score.js';
import { T } from './comb.js';
import { G, AT } from './train.js';

export const D = {
  axis: { y: 31.5, z: -19 },
  case: { x: 71, z: 44, y: [5, 57], wall: 5, floor: 10, r: 5, line: [13, 50.5] }, front: { x: 65.8, y: 10, open: 101 }, foot: { x: 62, z: 35, r: 5.5 }, lid: { h: 11, top: 4, wall: 5, open: 100 },
  bed: { x: 62, z: [-36, 37], y: [10, 13], r: 6 }, comb: { heel: [29, 40.5], thick: 2.2 }, key: { x: [-88, -73], w: 11 }, top: 143.7,
};
const A = D.axis, C = D.case, L = D.lid, q = L.open * Math.PI / 180;
/** Lid coordinates (from the hinge: up, towards the front) -> world [z, y] when the lid stands open. */
export const lidAt = (y, z) => [-C.z + z * Math.cos(q) - y * Math.sin(q), C.y[1] + y * Math.cos(q) + z * Math.sin(q)];

export default defineSheet({
  id: 'musicbox', title: '雙曲音樂盒', sub: '三十六根鋼齒、兩首曲子；每根針的位置由樂譜算出，每根齒的長度由音高算出', unit: 'mm', grid: 20,
  bounds: { x: [D.key.x[0], C.x], y: [0, D.top], z: [lidAt(L.h, 2 * C.z)[0], C.z] },
  palette: [
    { key: 'rose', name: '玫瑰木', hex: '#5a2a20' }, { key: 'maple', name: '楓木線', hex: '#d9b47c' }, { key: 'brass', name: '黃銅', hex: '#cf9f45' }, { key: 'steel', name: '音梳鋼', hex: '#c3c9cf' },
    { key: 'bed', name: '綠琺瑯底板', hex: '#17392f' }, { key: 'lead', name: '鉛塊', hex: '#7b7f86' }, { key: 'paper', name: '曲目卡', hex: '#efe3c8' }, { key: 'ink', name: '墨線', hex: '#2c211c' },
  ],
  notes: ['滾筒四十六秒轉一圈，彈完一首', '轉完一圈，滾筒平移 0.8 公釐，換另一排針', '低音齒下面加鉛塊，才能又短又低沉', '兩片風葉打空氣，讓速度穩定', '曲目卡上的簡譜和針是同一份資料'],
  views: { front, side, top },
});

function front(p) {
  const zt = 2 * C.z, y1 = lidAt(0, zt)[1], y0 = lidAt(L.h, 0)[1]; p.rect(-C.x, y0, C.x, y1, { f: 'rose' }, 2).rect(-C.x + L.wall, C.y[1] + 6, C.x - L.wall, y1 - 6, { f: 'paper' }, 1);
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) p.line([[s * 34 - 24, y1 - 24 - i * 5.4], [s * 34 + 24, y1 - 24 - i * 5.4]], { s: 'ink', w: 0.8 });
  for (const s of [-1, 1]) p.rect(s * D.foot.x - D.foot.r, 0, s * D.foot.x + D.foot.r, C.y[0] + 1, { f: 'rose' }, 2); p.rect(-C.x, C.y[0], C.x, C.y[1], { f: 'rose' }, 1);
  p.rect(-D.front.x, D.front.y, D.front.x, C.y[1], { w: 0.8 }).rect(-D.front.x + 5, C.line[0], D.front.x - 5, C.line[1], { s: 'maple', w: 1.6 }).circle(0, 44, 3, { f: 'brass' }); p.rect(D.key.x[1], A.y - 2.4, -C.x, A.y + 2.4, { f: 'brass' }).rect(D.key.x[0] + 0, A.y - D.key.w, D.key.x[1], A.y + D.key.w, { f: 'brass' }, 5);
  p.dim([-C.x, 0], [C.x, 0], '142 mm', -10).dim([C.x, 0], [C.x, D.top], '144 mm', -12).note([-40, 110], [-96, 128], '曲目卡：兩首簡譜').note([-80, 40], [-100, 58], '發條鑰匙').note([30, 13], [92, 22], '前板可以放下來');
}
function side(p) {
  const zt = 2 * C.z; p.shape([lidAt(0, 0), lidAt(L.h, 0), lidAt(L.h, zt), lidAt(0, zt)], { f: 'rose' }); for (const s of [-1, 1]) p.rect(s * D.foot.z - D.foot.r, 0, s * D.foot.z + D.foot.r, C.y[0] + 1, { f: 'rose' }, 2);
  p.rect(-C.z, C.y[0], C.z, C.y[1], { f: 'rose' }, 1).rect(-C.z + 7, C.line[0], C.z - 7, C.line[1], { s: 'maple', w: 1.6 }); const kz = A.z + AT.barrel[1]; p.rect(kz - 1.6, A.y - D.key.w, kz + 1.6, A.y + D.key.w, { f: 'brass' }, 1.5);
  p.circle(A.z, A.y, CYL.R, { s: 'ink', w: 0.8, dash: true }).circle(kz, A.y, G.barrel.N * G.barrel.m / 2, { s: 'ink', w: 0.8, dash: true }).line([[A.z + REACH, A.y + CYL.low], [A.z + REACH + D.comb.heel[1], A.y + CYL.low]], { s: 'ink', w: 1 });
  p.dim([-C.z, 0], [C.z, 0], '88 mm', -10).note([A.z, A.y], [-84, 30], '滾筒').note([A.z + REACH + 14, A.y + 3], [60, 46], '音梳');
}
function top(p) {
  const Z = (z) => -(A.z + z), zt = 2 * C.z, [zl] = lidAt(L.h, zt); p.rect(-C.x, C.z, C.x, -zl, { f: 'rose' }, 1).rect(-C.x, -C.z, C.x, C.z, { f: 'rose' }, C.r).rect(-C.x + C.wall, -C.z + C.wall, C.x - C.wall, C.z - C.wall, { f: 'ink' }, 1);
  p.rect(-D.bed.x, -D.bed.z[1], D.bed.x, -D.bed.z[0], { f: 'bed' }, D.bed.r).rect(-CYL.x, Z(CYL.R), CYL.x, Z(-CYL.R), { f: 'brass' }); const h = COMB.pitch / 2;
  TEETH.forEach((_, k) => p.rect(toothX(k) - T.wide / 2, Z(REACH + T.longest), toothX(k) + T.wide / 2, Z(REACH), { f: 'steel' })); p.rect(toothX(0) - h, Z(REACH + D.comb.heel[1]), toothX(COMB.N - 1) + h, Z(REACH + T.longest), { f: 'steel' });
  const bz = AT.barrel[1]; p.rect(-56.5, Z(bz + 14.6), -39, Z(bz - 14.6), { f: 'brass' }).rect(-39, Z(bz + 16), -36.6, Z(bz - 16), { f: 'brass' }).rect(35.4, Z(17.5), 36.8, Z(-17.5), { f: 'brass' }).circle(G.worm.x, Z(AT.worm[1]), 4.6, { s: 'brass', w: 1.5 });
  p.rect(D.key.x[1], Z(bz) - 2.4, -C.x, Z(bz) + 2.4, { f: 'brass' }).rect(D.key.x[0], Z(bz) - 1.6, D.key.x[1], Z(bz) + 1.6, { f: 'brass' }, 1.5);
  p.note([0, Z(0)], [92, 34], '滾筒：三百多根針').note([10, Z(30)], [92, -8], '音梳').note([-48, Z(bz)], [-100, -30], '發條盒').note([G.worm.x, Z(AT.worm[1])], [92, -30], '風葉調速');
}
