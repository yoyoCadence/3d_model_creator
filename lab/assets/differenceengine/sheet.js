// Difference engine — the three-view sheet. Every place comes from size.js and cams.js; the wheels stand as they do after twelve cubes.
import { defineSheet } from '../../kit/sheet.js';
import { D, N, Z, SIDE, NAMES, RAD, stackLift, axleLift, sectorLift, giverTime } from './size.js'; import { all as BARS, outline, shift } from './cams.js'; import * as E from './engine.js';
export { D };
const { cos, sin, PI, min, max } = Math, range = (n, f) => Array.from({ length: n }, (_, i) => f(i, n));
/** The machine at rest: twelve cubes are done. */
export const REST = 12, STATE = (() => { let s = E.start(0); for (let k = 0; k < REST; k++) s = E.next(s); return s; })();
const W = D.wheel, B = D.bed, C = D.cam, P = D.plate, Tp = D.top, K = D.crank, A = D.all, PP = D.paper, up = (c) => giverTime(c, 0);
const levers = [0, 1, 2], lift = (k) => D.sector.up * sectorLift(up(k)), column = (s) => STATE[s];
const feet = (g, xs, y1 = 16) => xs.forEach((x) => g.shape([[x - 15, 0], [x + 15, 0], [x + 11, y1], [x - 11, y1]], { f: 'iron' }));

export default defineSheet({
  id: 'differenceengine', title: '差分機　四欄八位', sub: `寬 ${A.x1 - A.x0}　高 ${A.h}　深 ${A.z1 - A.z0} mm　·　搖四圈算出一個數　·　圖上是立方表算到 12³ = 1728`, unit: 'mm', grid: 100, layout: 'long',
  bounds: { x: [A.x0, A.x1], y: [0, A.h], z: [A.z0, A.z1] },
  palette: [
    { key: 'brass', name: '黃銅數字輪', hex: '#c79a4a' }, { key: 'bronze', name: '青銅扇形齒輪', hex: '#a4683a' }, { key: 'steel', name: '鋼軸與滑桿', hex: '#a7afb5' }, { key: 'iron', name: '鑄鐵機座 深藍', hex: '#263647' },
    { key: 'cream', name: '數字帶', hex: '#ece5d2' }, { key: 'cam', name: '凸輪 灰鐵', hex: '#6d767c' }, { key: 'paper', name: '紙', hex: '#f3ecd9' }, { key: 'wood', name: '握把 黃楊木', hex: '#8a5a30' }, { key: 'red', name: '進位指片', hex: '#b5482f' },
  ],
  notes: ['每欄八個數字輪，最下面是個位；每輪 40 齒，一齒一個數字', '單數欄先加到左邊，雙數欄再加到左邊，每次都把原來的數還回去', '進位指片排成螺旋：由下往上一位一位檢查', '底下六片凸輪推十一根滑桿，所有動作都從那裡來', '做法照 Babbage 差分機二號（八欄 31 位）；欄數、位數、尺寸是縮小重新設計的'],
  views: {
    front(g) {
      feet(g, [-430, -60, 330, 700, 905]); g.rect(A.x0, D.base.y0, A.x1 - 30, D.base.y1, { f: 'iron' }, 5);
      for (const x of D.comb) g.rect(x - 4, B.y0, x + 4, x < 0 ? Tp.plate[0] : B.plate[0], { f: 'iron', w: 0.8 }); g.rect(D.cheek[0] + 8, B.y0, D.cheek[0] + 16, 728, { f: 'iron', w: 0.8 });
      for (const b of BARS) { const x1 = b.near ? C.x - C.base + 6 : C.x + C.base + 12, x0 = { turn: b.near ? 56 : -146, lock: b.near ? 176 : -40, press: -262, axle: b.near ? 180 : -20, stack: b.near ? 180 : -20, sector: b.near ? 80 : -120 }[b.id], q = shift(b.id, b.near, 0); g.rect(x0 + q, b.y, x1 + q, b.y + B.t, { f: 'steel', w: 0.7 }); }
      for (const id in B.level) { const o = outline(id), a = min(...o.map((p) => p[0])), b = max(...o.map((p) => p[0])); g.rect(C.x + a, B.level[id], C.x + b, B.level[id] + C.t, { f: 'cam', w: 0.8 }); }
      g.rect(C.x - C.r, B.y0, C.x + C.r, Tp.shaft - 20, { f: 'steel' }); g.rect(P.x0, B.plate[0], 672, B.plate[1], { f: 'iron', w: 0.8 }).rect(P.x0, Tp.plate[0], P.x1, Tp.plate[1], { f: 'iron', w: 0.8 });
      for (const x of [668, 846]) g.rect(x - 7, B.y0, x + 7, Tp.plate[0], { f: 'iron' });
      for (const [c, x] of D.x.entries()) { const s = SIDE[c]; g.rect(x + s * D.post.u - 6, B.plate[1], x + s * D.post.u + 6, Tp.plate[0], { f: 'steel', w: 0.7 }); if (c < 3) { const q = x + s * D.carry.q[0]; g.rect(q - 6, B.plate[1], q + 6, Tp.shaft, { f: 'steel', w: 0.7 }); for (const i of range(N - 1, (k) => k)) g.rect(q - 30, Z(i) + 37, q + 44 * s, Z(i) + 41, { f: 'red', w: 0.5, sil: false }); } }
      for (const [k, x] of D.sx.entries()) { const y = lift(k); g.rect(x - 6, B.level.turn - 15 + y, x + 6, Tp.plate[1] + 6 + y, { f: 'steel', w: 0.7 }); for (let i = 0; i < N; i++) g.rect(x - 52, Z(i) - 3 + y, x + 52, Z(i) + 3 + y, { f: 'bronze', w: 0.8 }).rect(x, Z(i) - 11 + y, x + 52, Z(i) + 3 + y, { f: 'bronze', w: 0.8 }); }
      for (const [c, x] of D.x.entries()) { g.rect(x - 7, B.level.turn - 22, x + 7, Tp.plate[1] + 14, { f: 'steel', w: 0.7 }); for (let i = 0; i < N; i++) g.rect(x - W.ra, Z(i) + W.y0, x + W.ra, Z(i) + W.y1, { f: 'brass' }).rect(x - W.drum, Z(i) + W.y1, x + W.drum, Z(i) + W.top, { f: 'cream', w: 0.8 }).rect(x - 11, Z(i) - 9, x + 11, Z(i) - 4, { f: 'iron', w: 0.5 }); g.rect(x - D.strip.w / 2, B.plate[1], x + D.strip.w / 2, Tp.plate[0], { f: 'brass', w: 0.8 }); for (let i = 0; i < N; i++) g.rect(x - 7, Z(i) + 4.5, x + 7, Z(i) + 17.5, { f: 'cream', w: 0.6 }); const r = x + 20.1; g.rect(r - 3.5, 92, r + 3.5, Tp.plate[0], { f: 'steel', w: 0.6 }).rect(x + 38, Z(0) - 14, x + 46, Z(7) + 14, { f: 'steel', w: 0.6 }); }
      g.rect(20, Tp.shaft - 5, 780, Tp.shaft + 5, { f: 'steel' }); for (const x of [40, 160, 440, 780]) g.rect(x - 21, Tp.shaft - 21, x + 21, Tp.shaft + 21, { f: 'brass', w: 0.8, sil: x !== 780 }); g.rect(C.x - 41, 708, C.x + 41, 722, { f: 'brass' }).rect(C.x - 21, 719, C.x + 21, 761, { f: 'brass' });
      g.rect(C.x - 77, 247, C.x + 77, 262, { f: 'brass' }).rect(C.x + 58, K.y - 20, C.x + 76, K.y + 20, { f: 'brass' }).rect(C.x + 60, K.y - 8, K.x + 8, K.y + 8, { f: 'steel' }).rect(K.x - 7, K.y - K.r - 14, K.x + 7, K.y + 26, { f: 'iron' }, 6).rect(K.x + 7, K.y - K.r - 9, K.x + 66, K.y - K.r + 9, { f: 'wood' }, 8);
      for (let i = 0; i < N; i++) { const x = D.rod.x - D.rod.step * i; g.rect(x - 2.6, B.plate[1] + 8, x + 2.6, 764, { f: 'steel', w: 0.6 }); g.rect(-360, Z(i) + 12, -17, Z(i) + 22, { f: 'steel', w: 0.8 }).rect(-114, Z(i) + 7, -17, Z(i) + 27, { f: 'steel', w: 0.6 }); }
      g.rect(-353, 734, -167, PP.top - 12, { f: 'paper', w: 0.8 }); g.rect(-368, 728, -152, 734, { f: 'iron' }).rect(-368, 764, -152, 769, { f: 'iron', w: 0.8 }); for (const x of D.cheek) g.rect(x - 4, 728, x + 4, 912, { f: 'iron' }); g.rect(D.cheek[0], 866, D.cheek[1], 916, { f: 'brass' });
      for (let i = 0; i < N; i++) g.rect(D.rod.x - 20 * i - 9.4, D.type.y - 5, D.rod.x - 20 * i + 9.4, D.type.y + 5, { f: 'bronze', w: 0.7 }); for (let k = 1; k < 10; k++) g.line([[-338, D.type.y + 12 * k], [-182, D.type.y + 12 * k]], { w: 0.8, dash: '3 5' });
      g.dim([A.x0, 0], [A.x1, 0], undefined, -56).dim([A.x0, 0], [A.x0, A.h], undefined, 44).dim([D.x[0], 706], [D.x[1], 706], undefined, 74); NAMES.forEach((s, c) => g.note([D.x[c], Z(7) + 11], [D.x[c] + 70, 850 + (c % 2) * 26], s)); g.note([C.x + 60, 180], [1010, 190], '六片凸輪').note([D.sx[2] + 20, Z(3) + 8], [1010, 520], '扇形齒輪').note([-260, 800], [-520, 860], '印出來的表').note([-300, Z(4) + 17], [-520, 520], '齒條：把表值送到字輪');
    },
    side(g) {
      feet(g, [-140, 92]); g.rect(A.z0, D.base.y0, 112, D.base.y1, { f: 'iron' }, 5); g.rect(-60, B.y0, 64, B.plate[0], { f: 'iron', w: 0.8 }).rect(P.z0, B.plate[0], P.z1, B.plate[1], { f: 'iron' }).rect(P.z0, Tp.plate[0], P.z1, Tp.plate[1], { f: 'iron' });
      for (const z of [-140, 62]) g.rect(z - 7, B.y0, z + 7, Tp.plate[0], { f: 'iron' }); g.rect(-60, B.plate[1], 64, 728, { f: 'iron', w: 0.8 });
      const o = outline('turn'); for (const id in B.level) { const q = outline(id), a = min(...q.map((p) => p[1])), b = max(...q.map((p) => p[1])); g.rect(-b, B.level[id], -a, B.level[id] + C.t, { f: 'cam', w: 0.7 }); } g.rect(-77, 247, 77, 262, { f: 'brass' });
      g.rect(-128, B.plate[1], -116, Tp.shaft, { f: 'steel' }); for (let i = 0; i < N - 1; i++) g.rect(-166, Z(i) + 37, -78, Z(i) + 41, { f: 'red', w: 0.7 }); g.rect(-90, 176, -82, 694, { f: 'steel', w: 0.7 }); for (let i = 0; i < N; i++) g.rect(-52, Z(i) - 4, 52, Z(i) + 4, { f: 'brass' }).rect(-44, Z(i) + 4, 44, Z(i) + 18, { f: 'cream', w: 0.7 });
      g.rect(54, B.plate[1], 57, Tp.plate[0], { f: 'brass', w: 0.6 }); g.rect(-143, Tp.shaft - 21, -101, Tp.shaft + 21, { f: 'brass' }).rect(-122, Tp.shaft - 5, 0, Tp.shaft + 5, { f: 'steel' }).rect(-61, Tp.shaft - 21, -40, Tp.shaft + 21, { f: 'brass' }).rect(-41, 708, 41, 722, { f: 'brass' });
      g.rect(-30, 728, 62, 734, { f: 'iron' }).rect(-14, 728, 34, 912, { f: 'iron' }, 6).rect(20, 764, 56, 769, { f: 'iron', w: 0.6 }).circle(10.8, 891, 25, { f: 'brass' }); for (let i = 0; i < N; i++) g.rect(47, Z(i) + 7, 58, Z(i) + 27, { f: 'steel', w: 0.6 });
      g.at(0, K.y, { rot: 0 }, (q) => { q.shape([[-13, 26], [13, 26], [10, -K.r - 12], [-10, -K.r - 12]], { f: 'iron' }); q.circle(0, 0, 22, { f: 'iron' }).circle(0, -K.r, 11, { f: 'wood' }).circle(0, 0, K.r, { w: 0.8, dash: '5 5', sil: false }); });
      g.dim([A.z0, 0], [A.z1, 0], undefined, -56).note([-122, 520], [-230, 560], '進位軸').note([-86, 430], [-230, 420], '進位桿').note([56, 640], [180, 660], '讀數窗').note([0, 300], [180, 300], '手搖曲柄');
    },
    top(g) {
      g.rect(A.x0, -112, A.x1 - 30, -A.z0, { f: 'iron' }, 6); g.rect(P.x0, -P.z1, P.x1, -P.z0, { f: 'iron' }, 6); for (const x of D.x) g.circle(x, 0, 52, { w: 1.2, dash: '5 4', s: '#cfd6da' }); for (const x of D.sx) g.circle(x, 0, 52, { w: 1, dash: '3 5', s: '#d99a66' });
      const t = outline('turn').map(([x, w]) => [C.x + x, w]); g.shape(t, { w: 1.2, dash: '5 4', s: '#cfd6da' }); g.rect(20, 117, 780, 127, { f: 'steel' }).rect(775, 0, 785, 122, { f: 'steel' }).circle(C.x, 0, 41, { f: 'brass' }); for (const x of [40, 160, 440]) g.circle(x, 122, 20, { f: 'brass' }); g.circle(780, 122, 20, { f: 'brass' });
      g.rect(-368, -62, -152, 30, { f: 'iron' }, 4).rect(-353, -14, -167, 36, { f: 'brass' }, 4); for (let i = 0; i < N; i++) g.circle(D.rod.x - 20 * i, -D.rod.z, 9.4, { f: 'bronze', w: 0.8 });
      g.rect(P.x1, -8, K.x + 8, 8, { f: 'steel' }).rect(K.x - 7, -13, K.x + 7, 13, { f: 'iron' }, 4).rect(K.x + 7, -9, K.x + 66 - 28, 9, { f: 'wood' }, 6); g.dim([A.x0, -112], [A.x1, -112], undefined, -40).note([400, 122], [420, 220], '帶動三根進位軸的橫軸').note([-260, -30], [-300, -190], '印字輪');
    },
  },
});
void PI; void levers; void column; void stackLift; void axleLift; void RAD; void cos; void sin;
