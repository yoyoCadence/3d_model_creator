// 水運儀象台: Su Song's water-driven observatory tower of 1092. One 寸 of the book is one centimetre here, about a third of the real size, like the wooden trial model he had made first.
// y = 0 is the ground, the south front looks to +z, east is +x. Sizes marked "book" are from 《新儀象法要》; the rest is chosen to fit between them.
import { defineSheet } from '../../kit/sheet.js';
import { WHEEL, TEETH } from './works.js';
const { sin, cos, PI, hypot, abs, max, min } = Math, RAD = PI / 180;

export const POLE = 34.8;                                                                                     // book: 北極出地三十五度少弱
export const D = {
  ground: { half: 104, y: 8 }, body: { half: [95, 79], y: [8, 208], post: 7, wall: 2.4 },
  mid: 145, deck: 208, balcony: { out: 13, rail: 12 }, platform: { out: 11, rail: 12 },
  pavilion: { x: 45, z: 86, y: 12, storey: 23, count: 5 },                                                     // 木閣五層
  days: { z: 38.5, top: 134 }, column: { r: 1.5, y: [54, 249] },                                               // 機輪軸；天柱 book: 長一丈九尺五寸
  axle: { y: 66, z: [-78.5, -19.5], wheel: -49 },                                                              // 鐵樞軸 book: 長五尺九寸
  sump: { x: 57, z: 9.5, y: [8, 23.5, 33.5, 40] },                                                             // 退水壺 book: 長一丈一尺四寸 闊一尺九寸 東高三尺二寸 西高二尺五寸五分 中高一尺五寸五分
  sky: { x: [66, 85], y: [80, 97], z: [-86, -62] }, level: { x: [62, 82], y: [70, 88], z: [-60.6, -42.6] },   // 天池，平水壺
  lift: { r: 28, low: [24, 38, -77], high: [36, 84.5, -68.5], hand: [36, 84.5, -81], handR: 24, river: { x: [40, 78], y: [97, 103], z: [-78.6, -71.6] }, lowTub: { x: [-12, 60], y: [8, 29], z: [-85, -69] }, highTub: { x: [2, 76], y: [47, 62, 70], z: [-73.25, -63.75] } },    // 昇水輪 book: 徑五尺六寸；河車 四尺八寸；天河 長三尺八寸
  globe: { r: 22.83, y: 171, z: 45.8, ring: 27.35, box: 29, plate: [30, 16] },                                  // 渾象 book: 徑四尺五寸六分半；天經 五尺四寸七分
  sphere: { y: 288, r: 38.85, arms: 52, turtle: 40, dragon: 46 },                                              // 渾儀 book: 天經徑七尺七寸七分；水趺 長一丈四寸；鰲雲 高四尺；龍柱 高七尺七寸
  back: { x: [-13, 80], y: 121 },                                                                                 // the wide opening in the north wall, for the people at the hand wheel
  house: { x: 61, z: 61, plate: 320 }, roof: { x: 84, z: 86, eave: 317, ridge: 355, thick: 1.8 }, top: 357.5,
  boards: { w: 32.6, h: 126, lean: 7.7 },                                                                       // the east wall's boards, taken off: they stand on the ledge of the base, against the west wall
};
export const half = (y) => D.body.half[0] + (D.body.half[1] - D.body.half[0]) * (y - D.body.y[0]) / (D.body.y[1] - D.body.y[0]);
/** Height of the roof's underside at a distance |z| from the ridge: a shallow hollow curve. */
export const roofY = (z) => { const u = 1 - abs(z) / D.roof.z; return D.roof.eave + (D.roof.ridge - D.roof.eave) * (0.72 * u + 0.28 * u * u); };
/** The rings of the armillary: outer radius, radial width, thickness, normal, and an offset along the pole. pole = towards the north pole. */
export const pole = [0, sin(POLE * RAD), -cos(POLE * RAD)];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = hypot(...a); return a.map((x) => x / l); };
export const south = [1, 0, 0];
export const RINGS = {
  meridian: { r: 38.85, w: 5, t: 0.8, n: [1, 0, 0], pair: 2.8 }, horizon: { r: 38.85, w: 5, t: 2.5, n: [0, 1, 0] }, constant: { r: 33.85, w: 0.9, t: 0.6, n: pole },                         // 六合儀：天經雙環、陰緯單環、天常單環
  solstice: { r: 32.4, w: 1.8, t: 0.7, n: cross(pole, [1, 0, 0]), pair: 1.1 }, signs: { r: 32.4, w: 1.8, t: 0.7, n: [1, 0, 0] }, equator: { r: 31.5, w: 0.9, t: 0.6, n: pole }, ecliptic: { r: 31.5, w: 0.9, t: 0.6, n: null, pair: 0.9 }, drive: { r: 20.7, w: 1.9, t: 0.7, n: pole, along: -24.9 },          // 三辰儀：雙環、四象、赤道、黃道雙環、天運環
  sight: { r: 30, w: 1.7, t: 0.6, n: [1, 0, 0], pair: 1.4 },                                                    // 四游儀雙環
};
{ const e = 23.57 * RAD; RINGS.ecliptic.n = pole.map((p, i) => p * cos(e) + [-sin(e), 0, 0][i]); }          // drawn for noon at the spring equinox: the points of the equinoxes on the meridian, those of the solstices east and west
/** Points of a ring (or of its pair), in tower coordinates. */
export const ringPts = (R, k = 48, side = 0) => { const n = unit(R.n), u = unit(abs(n[1]) > 0.9 ? cross(n, [0, 0, 1]) : cross(n, [0, 1, 0])), v = cross(n, u), r = R.r - R.w / 2, o = (R.along ?? 0), s = side * (R.pair ?? 0); return Array.from({ length: k + 1 }, (_, i) => { const a = i / k * 2 * PI; return [0, 1, 2].map((q) => u[q] * r * cos(a) + v[q] * r * sin(a) + n[q] * (s + o) + (q === 1 ? D.sphere.y : 0)); }); };
/** Middle line of a dragon column on the diagonal, as distance from the axis and height. */
export const dragonLine = Array.from({ length: 13 }, (_, i) => { const u = i / 12; return [D.sphere.dragon - 9.2 * u ** 1.6 + 5.5 * sin(PI * u) * (1 - 0.4 * u), D.deck + 7.5 + (D.sphere.y - 2.5 - D.deck - 7.5) * u]; });
/** The cloud column on the turtle's back, [radius, y] bottom to top, and the outline of both together as drawn. */
export const cloudShape = [[9.4, 216], [9.6, 224.6], [8.4, 228.4], [9.2, 233.6], [11.5, 239], [12, 243], [10.6, 246.5], [9.4, 248.4]];
export const turtleShape = [[0, 215.5], [13, 215.5], [13.4, 217.2], [12, 221], [10, 224.6], ...cloudShape.slice(2), [0, 248.4]];

const S = D.sphere, G = D.ground, B = D.body, R = D.roof, H = D.house, P = D.pavilion;
export default defineSheet({
  id: 'sutower', title: '水運儀象台', sub: '北宋蘇頌 1092 年的天文鐘塔。書上一寸畫成一公分（約實物三分之一）；水斗滿了才放輪子走一格，二十四秒一次', unit: 'cm', grid: 50,
  bounds: { x: [-G.half, G.half], y: [0, D.top], z: [-G.half, G.half + 14] },
  palette: [
    { key: 'timber', name: '土朱木柱', hex: '#8c3b26' }, { key: 'plank', name: '杉木牆板', hex: '#a8794c' }, { key: 'dark', name: '舊木', hex: '#5b3a26' }, { key: 'stone', name: '石基', hex: '#a9a294' }, { key: 'bronze', name: '青銅渾儀', hex: '#8a7440' },
    { key: 'gold', name: '貼金', hex: '#d3a94e' }, { key: 'green', name: '石綠彩畫', hex: '#3f7a63' }, { key: 'blue', name: '石青彩畫', hex: '#2f5d86' }, { key: 'iron', name: '熟鐵', hex: '#4a4c50' }, { key: 'water', name: '水', hex: '#8fb9c4' }, { key: 'night', name: '渾象', hex: '#24365c' }, { key: 'roof', name: '屋板', hex: '#6f5a45' },
  ],
  notes: ['樞輪徑一丈一尺，三十六個水斗；一斗水滿，撥開關舌，放過一輻', '樞輪轉一圈是一刻，推機輪六牙；機輪六百牙，一天一圈', '三十六斗除一刻，正好二十四秒走一格', '木閣五層：搖鈴、擊鼓、扣鐘；時牌；刻牌；夜裡擊鉦；更籌', '同一根天柱往上帶渾儀，往前帶渾象，都由東轉向西'],
  views: { front, side, top },
});
const v3 = { front: (p) => [p[0], p[1]], side: (p) => [p[2], p[1]], top: (p) => [p[0], -p[2]] };
function rings(p, view) { const q = v3[view], axis = { front: 2, side: 0, top: 1 }[view]; for (const R of Object.values(RINGS)) for (const s of R.pair ? [-1, 1] : [0]) { const n = unit(R.n), face = abs(n[axis]); p.line(ringPts(R, 48, s).map(q), { t: max(R.t, R.w * face), s: 'bronze' }); } p.line([[0, S.y, 0], [0, S.y, 0]].map((o, i) => q([0, S.y + (i ? 28.7 : -28.7) * sin(55 * RAD), (i ? 1 : -1) * 28.7 * cos(55 * RAD)])), { t: 1.6, s: 'gold' }); }
function body(p, k) {                                                                     // what the front and the side share; k = 1 front, 0 side
  p.shape([[-half(8), 8], [half(8), 8], [half(D.deck), D.deck], [-half(D.deck), D.deck]], { f: 'plank' });
  for (const s of [-1, 1]) p.shape([[s * half(8), 8], [s * (half(8) - B.post), 8], [s * (half(D.deck) - B.post), D.deck], [s * half(D.deck), D.deck]], { f: 'timber' });
  for (const [y, o, r] of [[D.mid, D.balcony.out, D.balcony.rail], [D.deck, D.platform.out, D.platform.rail]]) { const h = half(y) + o; p.shape([[-half(y), y - 15], [half(y), y - 15], [h - 3, y - 4], [-h + 3, y - 4]], { f: 'green' }).rect(-h, y - 4, h, y, { f: 'dark' }).rect(-h + 1, y, h - 1, y + r, { f: 'none', w: 1 }).line([[-h + 1.4, y + r], [h - 1.4, y + r]], { t: 1.4, s: 'timber' }).line([[-h + 1.4, y + 5.5], [h - 1.4, y + 5.5]], { t: 1, s: 'timber' }); for (let i = 0; i <= 8; i++) { const x = -h + 1.6 + (2 * h - 3.2) * i / 8; p.line([[x, y], [x, y + r + 1.6]], { t: 1.6, s: 'timber' }); } }
}
function sphere(p, view) {
  const q = v3[view]; if (view === 'top') p.at(0, 0, { rot: 45 }, (c) => { c.rect(-S.arms, -4.2, S.arms, 4.2, { f: 'bronze' }).rect(-4.2, -S.arms, 4.2, S.arms, { f: 'bronze' }); }); else p.rect(-S.arms * 0.75 - 4, D.deck, S.arms * 0.75 + 4, D.deck + 7.5, { f: 'bronze' });
  if (view !== 'top') { p.shape([...turtleShape, ...turtleShape.slice().reverse().map(([a, b]) => [-a, b])], { f: 'bronze' }); for (const s of [-1, 1]) p.line(dragonLine.map(([r, y]) => [s * r * 0.7071, y]), { t: 5, s: 'bronze' }); }
  rings(p, view);
}
function front(p) {
  p.rect(-G.half, 0, G.half, G.y, { f: 'stone' }); const L = D.boards;  { const a = L.lean * RAD, q = (u, o) => [-101.6 + u * sin(a) - o * cos(a), 8.2 + u * cos(a) + o * sin(a)], h = 115.4; p.shape([q(0, -1.2), q(0, 1.2), q(h, 1.2), q(h, -1.2)], { f: 'plank' }); } body(p, 1);
  p.rect(-P.x - 2, P.y - 4, P.x + 2, P.y + P.storey * P.count + 4, { f: 'timber' }); for (let i = 0; i < 5; i++) { const y = P.y + P.storey * i, up = 5 - i; p.rect(-P.x, y, P.x, y + 19, { f: 'gold', w: 0.6 }).rect(-P.x - 4, y + 19.5, P.x + 4, y + 23, { f: 'green' }); for (const [x, w, h] of up === 1 ? [[-28, 7, 16], [0, 7, 16], [28, 7, 16]] : [[0, [0, 0, 5, 3, 6.5, 3.4][up], 13]]) p.rect(x - w, y + 1, x + w, y + 1 + h, { f: 'ink' }); }
  for (const s of [-1, 1]) p.rect(s * 53, 9, s * 81, 71, { f: 'timber' }).line([[s * 67, 9], [s * 67, 71]], { w: 1.2 });
  p.rect(-33, D.mid, 33, 196, { f: 'ink' }).circle(0, D.globe.y, D.globe.r, { f: 'night' }).circle(0, D.globe.y, D.globe.ring, { s: 'bronze', w: 2 }).rect(-D.globe.box, 169.7, D.globe.box, 171.9, { f: 'dark' }); for (const q of [-1, 1]) p.rect(q * (D.globe.box - 3.6), D.mid, q * D.globe.box, 169.7, { f: 'red' });
  for (const x of [-H.x, -22, 22, H.x]) p.rect(x - 2.8, D.deck, x + 2.8, H.plate, { f: 'timber' }); sphere(p, 'front');
  p.rect(-H.x - 3, 311, H.x + 3, H.plate, { f: 'green' }).rect(-R.x, R.eave - 1.2, R.x, R.ridge, { f: 'roof' }).rect(-R.x + 1, R.ridge - 2, R.x - 1, D.top, { f: 'dark' });
  p.dim([-G.half, 0], [G.half, 0], '臺基 二丈八寸', -16).dim([G.half, 0], [G.half, D.top], '通高 約三丈五尺八寸', -14).note([-28, 114], [-110, 122], '搖鈴').note([0, D.globe.y], [-110, 178], '渾象').note([0, S.y], [-110, 292], '渾儀').note([-P.x, 40], [-110, 40], '木閣');
}
function side(p) {
  p.rect(-G.half, 0, G.half, G.y, { f: 'stone' }); for (let i = 0; i < 3; i++) p.rect(G.half, 0, G.half + 14 - i * 4.6, 8 - (2 - i) * 2.7 - 2.6 + 2.6 * 0, { f: 'stone' });
  body(p, 0);
  p.rect(P.z - 6, P.y - 4, P.z + 1, P.y + P.storey * P.count + 4, { f: 'timber' }); for (let i = 0; i < 5; i++) p.rect(P.z, P.y + P.storey * i + 19.5, P.z + 6, P.y + P.storey * i + 23, { f: 'green' });
  p.circle(D.axle.wheel + 0, D.axle.y, 0.1, { sil: false }).rect(D.axle.wheel - 6.3, D.axle.y - WHEEL.r, D.axle.wheel + 6.3, D.axle.y + WHEEL.r, { s: 'dark', w: 1, dash: '5 4' }).line([[D.axle.z[0], D.axle.y], [D.axle.z[1], D.axle.y]], { s: 'iron', w: 2 }).line([[0, D.column.y[0]], [0, D.column.y[1]]], { s: 'dark', w: 2, dash: '5 4' }).rect(D.days.z - 40, 16, D.days.z + 40, 122, { s: 'dark', w: 1, dash: '5 4' });
  for (const z of [-H.z, -22, 22, H.z]) p.rect(z - 2.8, D.deck, z + 2.8, H.plate, { f: 'timber' }); sphere(p, 'side'); p.rect(-H.z - 3, 311, H.z + 3, H.plate, { f: 'green' });
  const zs = Array.from({ length: 25 }, (_, i) => -R.z + R.z * i / 12); p.shape([...zs.map((z) => [z, roofY(z) + R.thick]), ...zs.slice().reverse().map((z) => [z, roofY(z) - 3.2])], { f: 'roof' }).circle(0, R.ridge + 0.4, 2.1, { f: 'dark' });
  p.dim([-G.half, 0], [-G.half, D.deck], '臺面 二丈八寸', 34).note([D.axle.wheel, D.axle.y + 40], [-112, 116], '樞輪').note([0, 160], [-112, 176], '天柱').note([D.days.z, 60], [122, 70], '機輪');
}
function top(p) {
  p.rect(-G.half, -G.half, G.half, G.half, { f: 'stone' }).rect(-103, -82, -85, 82, { f: 'plank' }); for (const s of [-1, 1]) p.rect(s * 53, -G.half - 14, s * 81, -G.half, { f: 'stone' });
  const h = half(D.mid) + D.balcony.out, d = half(D.deck) + D.platform.out; p.rect(-h, -h, h, h, { f: 'dark' }).rect(-d, -d, d, d, { f: 'plank' }); p.rect(-R.x, -R.z, R.x, R.z, { f: 'roof' }); for (let i = 1; i < 15; i++) { const x = -R.x + R.x * i / 7.5; p.line([[x, -R.z], [x, R.z]], { w: 0.5 }); } p.rect(-R.x + 1, -2.1, R.x - 1, 2.1, { f: 'dark' });
}
