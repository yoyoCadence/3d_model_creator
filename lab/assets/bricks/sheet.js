// 積木燈塔 — three-view sheet. Everything is on the brick grid: x and z in studs (8 mm), y in plates (3.2 mm) above the sea plate.
// design.js reads D and turns it into a list of bricks, so the drawing and the bricks cannot drift apart.
import { defineSheet } from '../../kit/sheet.js';

export const D = {
  // the system: pitch, plate, brick, stud radius and height, gap a brick keeps on every side, wall thickness, tubes
  sys: { p: 8, plate: 3.2, brick: 9.6, stud: 2.4, studH: 1.8, gap: 0.1, wall: 1.4, tubeO: 3.25, tubeI: 2.4, bevel: 0.28 },
  base: { w: 28, d: 20 },
  // the island from above, back row first, one character per stud, left edge x = -14, back edge z = -10.
  // 1-3 = height in brick courses, c = two courses with a sea cave under the upper one, . = sea
  island: [
    '............................',
    '....111111111..11111111.....',
    '...11222222222222222222211..',
    '..1123333333322222222222211.',
    '..1233333333332222222222211.',
    '..1233333333332222222222211.',
    '.1123333333333222222222221..',
    '.1123333333333222222222221..',
    '..123333333333222222222221..',
    '..1233333333332222222222211.',
    '..1223333333332222222222211.',
    '...12233333332222222222211..',
    '...112cc22222111111111111...',
    '....12cc2211111111111.......',
    '....11..111111..............',
    '.....1...111................',
    '..11........................',
    '..1.........................',
    '............................',
    '............................',
  ],
  // rings of the tower: [y, height in plates, radius below, radius above (studs), colour]
  tower: {
    x: -5, z: -3,
    rings: [[9, 3, 4, 4, 'stone'], [12, 3, 4, 4, 'white'], [15, 3, 4, 4, 'white'], [18, 9, 4, 3, 'red'],
      ...[27, 30, 33].map((y) => [y, 3, 3, 3, 'white']), ...[36, 39, 42].map((y) => [y, 3, 3, 3, 'red']), ...[45, 48, 51].map((y) => [y, 3, 3, 3, 'white']), ...[54, 57, 60].map((y) => [y, 3, 3, 3, 'red']),
      [63, 3, 3, 4, 'white']],
    gallery: { y: 66, r: 4.4, rail: 3.54, railH: 14 }, wall: { y: 67, r: 2 }, glass: { y: 70, h: 9 }, cap: 79, roof: { y: 80, h: 6, r: 2.75 }, spire: 86, ball: 89, top: 297,
    windows: [[27, 90], [36, 0], [48, 90]], // [y, compass angle: 90 = front, 0 = the object's left]
    porch: { x: -7, w: 4, z: 1 },
  },
  cottage: { x: 1, z: -6, w: 8, d: 6, y: 6, courses: 4, door: 2, window: 5, roofY: 18, chimney: { x: 9, z: -5, top: 33 } },
  jetty: { x: 1, w: 3, z: 3, l: 7, y: 3 },
  boat: { x: 9, z: 7, l: 8, w: 4 },
};

const { p, plate } = D.sys, X = (s) => s * p, Y = (n) => (n + 1) * plate;          // grid -> mm; the sea plate itself is y -1..0
const level = (x, z) => { const c = D.island[z + 10]?.[x + 14] ?? '.'; return c === '.' ? 0 : c === 'c' ? 2 : +c; };
const ROCK = ['', 'rock', 'stone', 'rock'], T = D.tower, C = D.cottage, thin = { s: '#2b333b', w: 0.6 };

/** One slice of the island seen edge-on: runs of cells at each level, with 45 degree ends where the level stops. */
function rocks(g, cells, slice) {
  for (const s of slice) for (let k = 1; k <= 3; k++) for (let i = 0; i < cells; i++) {
    const h = (q) => s(q); if (h(i) < k || (i && h(i - 1) >= k)) continue; let e = i; while (e + 1 < cells && h(e + 1) >= k) e++;
    const a = X(i - cells / 2), b = X(e + 1 - cells / 2), y0 = Y(3 * k - 3), y1 = Y(3 * k), sl = e > i ? p : 0; // sloped ends
    g.shape([[a, y0], [b, y0], [b, y0 + 1.5], [b - sl, y1], [a + sl, y1], [a, y0 + 1.5]], { f: ROCK[k], ...thin });
    for (let q = i; q <= e; q++) { if (h(q) === k && (sl === 0 || (q > i && q < e))) g.rect(X(q - cells / 2 + 0.2), y1, X(q - cells / 2 + 0.8), y1 + 1.8, { f: ROCK[k], ...thin }); if (q > i && (q + k) % 3 === 0) g.line([[X(q - cells / 2), y0], [X(q - cells / 2), y1]], thin); }
  }
}
/** The round tower looks the same from the front and from the side; w = which window angle faces us. */
function tower(g, c, w) {
  for (const [y, h, r0, r1, col] of T.rings) {
    const a = X(r0), b = X(r1); g.shape([[c - a, Y(y)], [c + a, Y(y)], [c + b, Y(y + h)], [c - b, Y(y + h)]], { f: col, w: 0.9 });
    const j = [0.2, 0.62, -0.45][(y / 3) % 3]; if (h === 3) for (const k of [j, j - 0.7]) if (Math.abs(k) < 0.95) g.line([[c + a * k, Y(y)], [c + a * k, Y(y + h)]], thin); // staggered joints
  }
  for (const [y, a] of T.windows) if (a === w) { g.rect(c - 8, Y(y) + 5, c + 8, Y(y + 6) - 4, { f: '#30383f', w: 0.8 }, 2); g.rect(c - 6, Y(y) + 6.6, c - 0.7, Y(y + 6) - 5.6, { f: 'glass', s: 'none' }); g.rect(c + 0.7, Y(y) + 6.6, c + 6, Y(y + 6) - 5.6, { f: 'glass', s: 'none' }); }
  const G = T.gallery, gr = X(G.r), rr = X(G.rail), lr = X(T.wall.r), top = Y(G.y + 1);
  g.rect(c - gr, Y(G.y), c + gr, top, { f: 'rock' });
  g.rect(c - lr, top, c + lr, Y(T.glass.y), { f: 'white' }); g.rect(c - lr, Y(T.glass.y), c + lr, Y(T.cap), { f: 'glass' }); g.rect(c - 6, Y(T.glass.y), c + 6, Y(T.glass.y + 7), { f: 'yellow', w: 0.9 }, 4); g.circle(c, Y(T.glass.y + 3.8), 5, { f: '#ffe9a8', w: 0.8 });
  for (const k of [-1, -0.38, 0.38, 1]) g.line([[c + lr * k * 0.96, Y(T.glass.y)], [c + lr * k * 0.96, Y(T.cap)]], { s: '#30383f', t: 1.4 });
  for (const k of [0.36, 0.68]) g.line([[c - lr, Y(T.glass.y) + 28.8 * k], [c + lr, Y(T.glass.y) + 28.8 * k]], { s: '#30383f', w: 1.2 });
  for (const k of [-1, -0.92, -0.71, -0.38, 0, 0.38, 0.71, 0.92, 1]) g.line([[c + rr * k, top], [c + rr * k, top + G.railH]], { s: '#30383f', t: 1.6 });
  for (const h of [0.5, 1]) g.line([[c - rr, top + G.railH * h], [c + rr, top + G.railH * h]], { s: '#30383f', t: 1.6 });
  g.rect(c - lr, Y(T.cap), c + lr, Y(T.roof.y), { f: 'rock' });
  const R = X(T.roof.r), y0 = Y(T.roof.y); g.path([['M', c - R, y0], ['L', c + R, y0], ['L', c + R, y0 + 1.6], ['Q', c + 12, y0 + 9, c + 8, Y(T.spire)], ['L', c - 8, Y(T.spire)], ['Q', c - 12, y0 + 9, c - R, y0 + 1.6], ['Z']], { f: 'red' });
  g.shape([[c - 8, Y(T.spire)], [c + 8, Y(T.spire)], [c + 4, Y(T.ball)], [c - 4, Y(T.ball)]], { f: 'red' }); g.circle(c, Y(T.ball) + 4.6, 3.9, { f: 'yellow' }); g.line([[c, Y(T.ball) + 8], [c, T.top - 0.5]], { s: '#30383f', t: 1.3 });
}
const studs = (g, a, b, y, f) => { for (let q = a; q < b; q++) g.rect(X(q + 0.2), y, X(q + 0.8), y + 1.8, { f, ...thin }); };
const courses = (g, a, b, y0, n) => { for (let k = 0; k < n; k++) { g.line([[a, Y(y0 + 3 * k)], [b, Y(y0 + 3 * k)]], thin); for (let q = a + (k % 2 ? 16 : 32); q < b; q += 32) g.line([[q, Y(y0 + 3 * k)], [q, Y(y0 + 3 * k + 3)]], thin); } };
const gull = (g, c, y, k = 1) => { g.path([['M', c - 9 * k, y + 6], ['Q', c - 3 * k, y + 3, c + 3 * k, y + 5], ['Q', c + 5 * k, y + 8, c + 4 * k, y + 11], ['Q', c + 6 * k, y + 14.500, c + 8 * k, y + 11.500], ['Q', c + 8 * k, y + 5, c + 2 * k, y + 2.500], ['Q', c - 4 * k, y + 1.500, c - 9 * k, y + 6], ['Z']], { f: 'white', w: 1 }); g.shape([[c + 7.6 * k, y + 12.4], [c + 11 * k, y + 11], [c + 7.6 * k, y + 10.6]], { f: 'yellow', w: 0.7 }); };

export default defineSheet({
  id: 'bricks', title: '積木燈塔', sub: '凸點積木　·　間距 8 mm、薄片 3.2 mm、磚 9.6 mm　·　底板 28 × 20 格（224 × 160 mm）　·　全高 297 mm', unit: 'mm', grid: 16, layout: 'tall',
  bounds: { x: [-112, 112], y: [0, 297], z: [-80, 80] },
  palette: [
    { key: 'white', name: '白', hex: '#f1efe8' }, { key: 'red', name: '紅', hex: '#b8221d' }, { key: 'stone', name: '淺灰', hex: '#9aa0a3' }, { key: 'rock', name: '深灰', hex: '#596066' },
    { key: 'sea', name: '海藍', hex: '#1d5c93' }, { key: 'wood', name: '棕', hex: '#6f4025' }, { key: 'green', name: '綠', hex: '#4c8a3a' }, { key: 'yellow', name: '黃', hex: '#f0b01e' }, { key: 'glass', name: '透明／透明水藍', hex: '#a9d8e6' },
  ],
  notes: ['所有尺寸都在格子上：水平 8 mm、垂直 3.2 mm', '塔身紅白帶各 9 片高（28.8 mm），底段 Ø 64、上段 Ø 48', '圓環每圈四塊，上下圈錯縫，不對齊', '屋頂、燈室、小船先在旁邊拼好，再整組裝上', '燈座、小船底下是轉軸與球接頭，拼好後能動'],
  views: {
    front(g) {
      g.rect(X(-14), 0, X(14), Y(0), { f: 'sea' }); studs(g, -14, 14, Y(0), 'sea');
      const rows = (a, b) => Array.from({ length: b - a }, (_, i) => (q) => level(q - 14, a + i));
      rocks(g, 28, rows(-10, -6)); tower(g, X(T.x), 90); rocks(g, 28, rows(-6, -3).map((f) => (q) => (q > 14 ? f(q) : 0)));
      // cottage
      const a = X(C.x), b = X(C.x + C.w), y = C.y; g.rect(X(C.chimney.x), Y(y), X(C.chimney.x + 2), Y(C.chimney.top), { f: 'rock' }); courses(g, X(C.chimney.x), X(C.chimney.x + 2), y, 9); for (const k of [0.5, 1.5]) g.rect(X(C.chimney.x + k) - 3.8, Y(C.chimney.top), X(C.chimney.x + k) + 3.8, Y(C.chimney.top + 1) + 1.8, { f: 'red', w: 0.8 });
      g.rect(a, Y(y), b, Y(C.roofY), { f: 'white' }); courses(g, a, b, y, 4); g.rect(a, Y(C.roofY), b, Y(C.roofY + 1), { f: 'rock' });
      for (let k = 0; k < 4; k++) { const y0 = Y(C.roofY + 1 + 3 * k); g.rect(a, y0, b, y0 + 9.6, { f: 'red', w: 0.9 }); for (let q = a + (k % 2 ? 24 : 32); q < b; q += 32) g.line([[q, y0], [q, y0 + 9.6]], thin); }
      g.rect(X(C.door), Y(y), X(C.door + 2), Y(y + 9), { f: 'wood' }, 1); for (const q of [4.6, 7.8, 11]) g.line([[X(C.door) + q, Y(y) + 2], [X(C.door) + q, Y(y + 9) - 3]], thin); g.circle(X(C.door) + 12.6, Y(y) + 13, 1, { f: 'yellow', w: 0.6 });
      g.rect(X(C.window), Y(y + 3), X(C.window + 2), Y(y + 9), { f: 'rock' }, 1); g.rect(X(C.window) + 2, Y(y + 3) + 2, X(C.window) + 7.3, Y(y + 9) - 2, { f: 'glass', s: 'none' }); g.rect(X(C.window) + 8.7, Y(y + 3) + 2, X(C.window) + 14, Y(y + 9) - 2, { f: 'glass', s: 'none' });
      rocks(g, 28, rows(0, 3)); // the front terraces
      g.rect(X(T.porch.x), Y(9), X(T.porch.x + 4), Y(18), { f: 'white' }); g.rect(X(T.porch.x + 1), Y(9), X(T.porch.x + 3), Y(18), { f: 'wood' }, 1); g.shape([[X(T.porch.x), Y(18)], [X(T.porch.x + 4), Y(18)], [X(T.porch.x + 4), Y(18) + 1.5], [X(T.porch.x + 4), Y(20)], [X(T.porch.x), Y(20)]], { f: 'red' });
      rocks(g, 28, rows(3, 10)); g.rect(X(-8), Y(0), X(-6), Y(3), { f: '#123a5c', s: 'none', sil: false }); g.path([['M', X(-8), Y(3)], ['L', X(-8), Y(3)], ['Q', X(-7.9), Y(5), X(-7), Y(5)], ['Q', X(-6.1), Y(5), X(-6), Y(3)], ['Z']], { f: '#123a5c', w: 0.8 });
      for (const [q, w] of [[-13, 2], [-10.5, 1], [-4, 3], [0, 2], [4, 3], [13, 1]]) g.rect(X(q), Y(0), X(q + w), Y(1), { f: w > 1 ? 'glass' : 'white', w: 0.8 });
      // jetty and boat
      const J = D.jetty; for (const q of [0, 2]) g.rect(X(J.x + q) + 0.4, Y(0), X(J.x + q + 1) - 0.4, Y(J.y), { f: 'wood' }); g.rect(X(J.x), Y(J.y), X(J.x + J.w), Y(J.y + 2), { f: 'wood' }); g.line([[X(J.x), Y(J.y + 1)], [X(J.x + 3), Y(J.y + 1)]], thin); for (const q of [0, 2]) g.rect(X(J.x + q) + 0.4, Y(J.y + 2), X(J.x + q + 1) - 0.4, Y(J.y + 5) + 1.8, { f: 'wood' }, 1); gull(g, X(J.x + 2.4), Y(J.y + 5) + 1);
      const B = X(D.boat.x); g.rect(B - 8, Y(0), B + 8, Y(1), { f: 'glass' }); g.shape([[B - 24, Y(1)], [B + 22, Y(1)], [B + 26, Y(2)], [B - 24, Y(2)]], { f: 'red' }); g.shape([[B - 32, Y(2)], [B + 30, Y(2)], [B + 32, Y(6)], [B - 32, Y(6)]], { f: 'yellow' }); g.line([[B - 32, Y(3)], [B + 31, Y(3)]], thin); g.rect(B - 32, Y(6), B + 32, Y(7), { f: 'white' }); g.rect(B - 16, Y(7), B, Y(12), { f: 'white' }); g.rect(B - 13.500, Y(8), B - 2.500, Y(11), { f: 'glass', w: 0.8 }, 1.5); g.rect(B - 18, Y(12), B + 2, Y(13), { f: 'red' }); g.line([[B + 12, Y(7)], [B + 12, Y(17)]], { s: 'wood', t: 3 }); g.shape([[B + 11, Y(17)], [B - 1, Y(15.4)], [B + 11, Y(13.6)]], { f: 'red', w: 0.9 });
      g.dim([X(-14), 0], [X(14), 0], '28 格 = 224', -16).dim([X(-14), 0], [X(-14), T.top], '297', 14).dim([X(T.x - 4.4), Y(66)], [X(T.x + 4.4), Y(66)], '迴廊 Ø 70', 46).dim([X(C.x), Y(31)], [X(C.x + C.w), Y(31)], '8 格 = 64', 10);
      g.note([X(T.x) + 22, Y(20)], [30, 150], '圓錐環 Ø 64 → 48').note([X(T.x) + 14, Y(74)], [30, 262], '透明燈室，燈會轉').note([X(6), Y(26)], [96, 130], '屋頂可掀開').note([X(-7), Y(1)], [-98, 74], '海蝕洞（拱磚）');
    },
    side(g) { // seen from -x: the front (+z) points right
      g.rect(X(-10), 0, X(10), Y(0), { f: 'sea' }); studs(g, -10, 10, Y(0), 'sea');
      const cols = (a, b) => Array.from({ length: b - a }, (_, i) => (q) => level(b - 1 - i, q - 10));
      rocks(g, 20, cols(8, 14)); const f = X(C.z + C.d), k0 = X(C.z), mid = X(C.z + C.d / 2), y = C.y;
      g.rect(X(C.chimney.z), Y(y), X(C.chimney.z + 2), Y(C.chimney.top), { f: 'rock' }); for (const k of [0.5, 1.5]) g.rect(X(C.chimney.z + k) - 3.8, Y(C.chimney.top), X(C.chimney.z + k) + 3.8, Y(C.chimney.top + 1) + 1.8, { f: 'red', w: 0.8 });
      const B = X(D.boat.z); g.rect(B - 8, Y(1), B + 8, Y(2), { f: 'red' }); g.rect(B - 16, Y(2), B + 16, Y(6), { f: 'yellow' }); g.rect(B - 16, Y(6), B + 16, Y(7), { f: 'white' }); g.rect(B - 8, Y(7), B + 8, Y(12), { f: 'white' }); g.rect(B - 8, Y(12), B + 8, Y(13), { f: 'red' }); g.line([[B - 4, Y(12)], [B - 4, Y(17)]], { s: 'wood', t: 3 });
      g.rect(k0, Y(y), f, Y(C.roofY), { f: 'white' }); courses(g, k0, f, y, 4); g.rect(k0 - 8, Y(C.roofY), f + 8, Y(C.roofY + 1), { f: 'rock' });
      for (let k = 0; k < 4; k++) { const y0 = Y(C.roofY + 1 + 3 * k), w = X(4 - k); g.shape([[mid - w, y0], [mid + w, y0], [mid + w, y0 + 1.5], [mid + w - 8, y0 + 9.6], [mid - w + 8, y0 + 9.6], [mid - w, y0 + 1.5]], { f: 'red', w: 0.9 }); if (k < 2) g.rect(mid - X(2 - k), y0, mid + X(2 - k), y0 + 9.6, { f: 'white', ...thin }); }
      rocks(g, 20, cols(0, 8)); const J = D.jetty; for (const q of [5, 8]) g.rect(X(q) + 0.4, Y(0), X(q + 1) - 0.4, Y(J.y), { f: 'wood' }); g.rect(X(J.z), Y(J.y), X(J.z + J.l), Y(J.y + 2), { f: 'wood' }); for (let q = J.z + 1; q < J.z + J.l; q++) g.line([[X(q), Y(J.y + 1)], [X(q), Y(J.y + 2)]], thin); for (const q of [6, 9]) g.rect(X(q) + 0.4, Y(J.y + 2), X(q + 1) - 0.4, Y(J.y + 5) + 1.8, { f: 'wood' }, 1); gull(g, X(9.4), Y(J.y + 5) + 1);
      rocks(g, 20, cols(-6, 0)); g.rect(X(T.porch.z), Y(9), X(T.porch.z + 1), Y(18), { f: 'white' }); g.shape([[X(T.porch.z), Y(18)], [X(T.porch.z + 1), Y(18)], [X(T.porch.z + 1), Y(18) + 1.5], [X(T.porch.z), Y(20)]], { f: 'red' }); tower(g, X(T.z), 180); rocks(g, 20, cols(-14, -6)); g.rect(X(-10), Y(0), X(-8), Y(1), { f: 'glass', w: 0.8 }); g.rect(X(8), Y(0), X(10), Y(1), { f: 'glass', w: 0.8 });
      g.dim([X(-10), 0], [X(10), 0], '20 格 = 160', -16).dim([X(T.z - 3), Y(40)], [X(T.z + 3), Y(40)], 'Ø 48', 0).dim([X(T.z - 4), Y(14)], [X(T.z + 4), Y(14)], 'Ø 64', 0).dim([X(9), Y(27)], [X(9), Y(36)], '28.8', -8).note([X(T.z) + 28, Y(69)], [50, 246], '欄杆').note([X(8), Y(5)], [66, 60], '棧橋');
    },
    top(g) {
      const V = (z) => -X(z); g.rect(X(-14), V(10), X(14), V(-10), { f: 'sea' }, 2);
      for (let z = -10; z < 10; z++) for (let x = -14; x < 14; x++) { const k = level(x, z); if (k) g.rect(X(x), V(z), X(x + 1), V(z + 1), { f: ROCK[k], s: '#4a5157', w: 0.4 }); g.circle(X(x + 0.5), V(z + 0.5), 2.4, { s: k ? '#3d454b' : '#4684b6', w: 0.6 }); }
      const a = X(C.x), b = X(C.x + C.w), m = V(C.z + C.d / 2); g.rect(a, V(C.z - 1), b, V(C.z + C.d + 1), { f: 'red' }); g.line([[a, m], [b, m]], { w: 1.6 }); for (const k of [1, 2, 3]) for (const s of [-1, 1]) g.line([[a, m + s * X(k)], [b, m + s * X(k)]], thin); g.rect(X(C.chimney.x), V(C.chimney.z), X(C.chimney.x + 2), V(C.chimney.z + 2), { f: 'rock' }); for (const [q, k] of [[0.5, 1.5], [1.5, 0.5]]) g.circle(X(C.chimney.x + q), V(C.chimney.z + k), 3.8, { f: 'red', w: 0.8 });
      g.rect(X(T.porch.x), V(T.porch.z), X(T.porch.x + 4), V(T.porch.z + 1), { f: 'red' });
      const c = X(T.x), v = V(T.z); g.circle(c, v, X(T.gallery.r), { f: 'rock' }); g.circle(c, v, X(T.gallery.rail), { s: '#1d2733', w: 1.6 }); g.circle(c, v, X(T.roof.r), { f: 'red' }); for (let i = 0; i < 8; i++) { const q = (i + 0.5) / 8 * 6.2832; g.line([[c + 8 * Math.cos(q), v + 8 * Math.sin(q)], [c + 21 * Math.cos(q), v + 21 * Math.sin(q)]], thin); } g.circle(c, v, 8, { f: 'red' }); g.circle(c, v, 3.9, { f: 'yellow' });
      const J = D.jetty; g.rect(X(J.x), V(J.z), X(J.x + 3), V(J.z + J.l), { f: 'wood' }); for (let q = J.z + 1; q < J.z + J.l; q++) g.line([[X(J.x), V(q)], [X(J.x + 3), V(q)]], thin); for (const q of [6, 9]) for (const h of [0, 2]) g.circle(X(J.x + h + 0.5), V(q + 0.5), 3.8, { f: 'wood', w: 0.9 });
      const B = X(D.boat.x), w = V(D.boat.z); g.path([['M', B - 32, w - 16], ['L', B + 8, w - 16], ['Q', B + 24, w - 14, B + 32, w], ['Q', B + 24, w + 14, B + 8, w + 16], ['L', B - 32, w + 16], ['Z']], { f: 'white', w: 1.6 }); g.path([['M', B - 24, w - 8], ['L', B + 8, w - 8], ['L', B + 8, w + 8], ['L', B - 24, w + 8], ['Z']], { f: 'wood', w: 0.8 }); g.rect(B - 18, w - 8, B + 2, w + 8, { f: 'red' });
      for (const [x, z, l] of [[-13, 3, 3], [-12, 8, 4], [-8, 7, 3], [-3, 8, 3], [12, 0, 2], [10, 3, 3], [-4, -10, 3], [6, -10, 4]]) g.rect(X(x), V(z), X(x + l), V(z + 1), { f: 'glass', w: 0.8 }); for (const [x, z] of [[-13, -7], [-12, 1], [-10, 5], [-6, 5], [-1, 6], [5, 4], [12, -3], [12, -8], [0, -10]]) g.circle(X(x + 0.5), V(z + 0.5), 3.8, { f: 'white', w: 0.8 });
      g.dim([X(14), V(10)], [X(14), V(-10)], '160', -12).note([X(9), V(7)], [120, -96], '小船架在球接頭上').note([X(-10), V(-1)], [-90, -98], '岩石：三層錯縫');
    },
  },
});
