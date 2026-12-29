// 平台鋼琴: a 1.8 m grand with its lid up. Millimetres; y = 0 is the floor, the keyboard looks to +z, the bass is at -x.
// The case follows the strings (scale.js), the height of the keyboard and of the strings follows the action (action.js).
import { defineSheet } from '../../kit/sheet.js';
import { rimLine, inset, strings, keys, CASE } from './scale.js';
import { A } from './action.js';
const { sin, cos, PI, min, max } = Math, RAD = PI / 180;

export const D = {
  rim: { y: [655, 986], wall: 46, inner: 14, arm: { z: [694, 790], y: 800, r: 26 } },
  bed: { x: 694, y: [640, 680], z: [250, 860.4] }, slip: { z: [861, 878], y: [664, 712] },
  keys: { half: 612.5, top: 725.5, front: 852, back: 704, black: { front: 798, h: 12 } }, cheek: { x: [616, 693] },
  lid: { t: 21, over: 7, seam: 500, front: 716, hinge: [-744, 987], open: 38, prop: { foot: [632, 962, 226], cup: [505, 988, 226], down: [18, -418], r: 8.5 } },
  desk: { x: 390, z: [470, 676], y: 948, h: 232, lean: 20 }, stretcher: { z: [676, 698], y: [846, 940] },
  fall: { z: 706, y: 748, h: 158, t: 15 },
  leg: { at: [[-612, 612], [612, 612], [-478, -560]], top: 54, foot: 30, wheel: 31 },
  lyre: { z: 590, box: [170, 62, 74, 124], post: 100, pedal: { x: 74, y: 88, z: [660, 806] } },
  bench: { x: 385, z: [1040, 1390], y: [404, 486] },
  demo: { at: [252, 486], base: [560, 104, 18], drop: 176 },                                    // the single key on the bench: its key bed is `drop` lower than in the piano
};
const lidLine = inset(-D.lid.over).filter(([, z]) => z < D.lid.front), R = D.rim, L = D.lid, a = L.open * RAD;
/** A point of the lid (as if closed) after the lid has been raised by u of its full opening. */
export const lidAt = ([x, y, z], u = 1) => { const [hx, hy] = L.hinge, s = sin(a * u), c = cos(a * u); return [hx + (x - hx) * c - (y - hy) * s, hy + (x - hx) * s + (y - hy) * c, z]; };
/** Outline of the lid between two values of z, closed. */
export const lidPlan = (z0, z1) => { const cut = (z, s) => { let best = null; for (let i = 1; i < lidLine.length; i++) { const p = lidLine[i - 1], q = lidLine[i]; if ((p[1] - z) * (q[1] - z) <= 0 && p[1] !== q[1]) { const t = (z - p[1]) / (q[1] - p[1]), x = p[0] + (q[0] - p[0]) * t; if (best === null || s * x > s * best) best = x; } } return best ?? s * (CASE.half + L.over); }; const mid = lidLine.filter(([, z]) => z > z0 && z < z1); return z0 < -890 ? [[cut(z1, -1), z1], ...mid, [cut(z1, 1), z1]] : [[cut(z1, -1), z1], [cut(z0, -1), z0], [cut(z0, 1), z0], [cut(z1, 1), z1]]; };
/** Height of the rim along z: it drops in a soft curve to the arms beside the keyboard. */
export const rimTop = (z) => { const [z0, z1] = R.arm.z, t = min(1, max(0, (z - z0) / (z1 - z0))), s = t * t * (3 - 2 * t); let y = R.y[1] + (R.arm.y - R.y[1]) * s; const e = CASE.front - z; if (e < R.arm.r) y -= R.arm.r - Math.sqrt(max(0, R.arm.r ** 2 - (R.arm.r - e) ** 2)); return y; };

const K90 = Array.from({ length: 7 }, (_, i) => [Math.cos(i * 15 * RAD), sin(i * 15 * RAD)]);
const zs = (z0, z1, n) => Array.from({ length: n + 1 }, (_, i) => z0 + (z1 - z0) * i / n);
const leg = (p, h, k = 1) => p.shape([[h - D.leg.top * k, 655], [h + D.leg.top * k, 655], [h + D.leg.top * k, 590], [h + D.leg.foot, 92], [h - D.leg.foot, 92], [h - D.leg.top * k, 590]], { f: 'black' }).rect(h - 24, 60, h + 24, 92, { f: 'brass' }).circle(h, D.leg.wheel, D.leg.wheel, { f: 'brass' });
const bench = (p, h0, h1) => { const [y0, y1] = D.bench.y; p.rect(h0, y0 + 26, h1, y1, { f: 'leather' }).rect(h0 + 6, y0 - 34, h1 - 6, y0 + 26, { f: 'black' }); for (const [q, s] of [[h0 + 8, 1], [h1 - 8, -1]]) p.shape([[q, y0 - 34], [q + s * 52, y0 - 34], [q + s * 36, 0], [q + s * 4, 0]], { f: 'black' }); };
function front(p) {
  const far = lidPlan(-900 - 7, L.seam); p.shape([lidAt([L.hinge[0], 988, 0]), lidAt([747, 988, 0]), lidAt([747, 988 + L.t, 0]), lidAt([-747, 988 + L.t, 0]), lidAt([-747, 988, 0])].map(([x, y]) => [x, y]), { f: 'black' }); p.shape([[-747, 988 + L.t], [747, 988 + L.t], [747, 988 + 2 * L.t], [-747, 988 + 2 * L.t]].map(([x, y]) => lidAt([x, y, 0]).slice(0, 2)), { f: 'black' });
  p.line([L.prop.foot.slice(0, 2), lidAt(L.prop.cup).slice(0, 2)], { t: 17, s: 'black' });
  leg(p, -612); leg(p, 612); leg(p, -478);
  p.rect(-740, R.y[0], 740, 800, { f: 'black' }).rect(-740, 800, -694, R.y[1], { f: 'black' }).rect(694, 800, 740, R.y[1], { f: 'black' }).rect(-694, 712, 694, 986, { f: 'black' }).rect(-694, D.bed.y[0], 694, 712, { f: 'black' });
  const w = 2 * D.keys.half / 52; for (let i = 0; i < 52; i++) p.rect(-D.keys.half + i * w + 0.5, 706, -D.keys.half + (i + 1) * w - 0.5, D.keys.top, { f: 'ivory', w: 0.6 }); for (const s of keys) if (s.black) p.rect(s.x - 5.5, D.keys.top, s.x + 5.5, D.keys.top + D.keys.black.h, { f: 'ink' });
  const t = D.desk; { const c = cos(t.lean * RAD), h = (v) => t.y + 12 + v * c; p.shape([[-t.x, t.y], [t.x, t.y], ...K90.map(([u, v]) => [t.x - 60 + 60 * u, h(t.h - 60 + 60 * v)]), ...K90.slice().reverse().map(([u, v]) => [-t.x + 60 - 60 * u, h(t.h - 60 + 60 * v)])], { f: 'black' }); }
  { const c = cos(t.lean * RAD); p.rect(-226, t.y + 20, 226, t.y + 12 + 309 * c, { f: 'ivory' }); }
  const [bx, bz, y0, y1] = D.lyre.box; p.rect(-bx, y0, bx, y1, { f: 'black' }); for (const s of [-1, 1]) p.curve([[s * D.lyre.post, 640], [s * (D.lyre.post - 26), 520], [s * (D.lyre.post + 4), 330], [s * (D.lyre.post - 30), y1]], { t: 30, s: 'black' }); for (const i of [-1, 0, 1]) p.rect(i * D.lyre.pedal.x - 18, 70, i * D.lyre.pedal.x + 18, 96, { f: 'brass' });
  bench(p, -D.bench.x, D.bench.x); demo(p, 1);
  p.dim([-740, 0], [740, 0], '寬 1480', -30).dim([740, 0], [740, R.y[1] + 22], '高 1008（蓋上）', -26).note([-300, 1300], [-850, 1500], '琴蓋').note([-560, 716], [-850, 900], '88 鍵').note([-300, 1080], [-850, 1200], '譜架').note([60, 90], [900, 200], '踏板').note([330, 640], [900, 420], '示範模型');
}
function demo(p, face) {
  const [len, wide, t] = D.demo.base, [cx, y] = D.demo.at; if (!face) { p.rect(1215 - wide / 2, y, 1215 + wide / 2, y + t, { f: 'oak' }).rect(1215 - 26, y + t, 1215 + 26, 880 - D.demo.drop + 18, { f: 'oak' }); return; }
  const X = (z) => cx - (z - 385), Y = (v) => v - D.demo.drop; p.rect(cx - len + 50, y, cx + 50, y + t, { f: 'oak' }); p.rect(X(850), Y(701), X(393), Y(725), { f: 'ivory' }).line([[X(566.5), Y(822)], [X(436), Y(775)]], { t: 6, s: 'oak' }).circle(X(441), Y(800), 13, { f: 'felt' }).line([[X(640), Y(872)], [X(345), Y(872)]], { t: 4, s: 'brass' }).rect(X(640), Y(680), X(628), Y(878), { f: 'oak' }).rect(X(352), Y(680), X(338), Y(878), { f: 'oak' }).rect(X(600), Y(812), X(566), Y(834), { f: 'oak' }).rect(X(545), Y(740), X(446), Y(790), { f: 'oak' });
}
function side(p) {
  const edge = (z) => { const q = lidLine.filter(([x]) => x > -700); let x = 747; for (let i = 1; i < q.length; i++) if ((q[i - 1][1] - z) * (q[i][1] - z) <= 0 && q[i][1] !== q[i - 1][1]) x = q[i - 1][0] + (q[i][0] - q[i - 1][0]) * (z - q[i - 1][1]) / (q[i][1] - q[i - 1][1]); return x; };
  p.shape([...lidLine.filter(([, z]) => z < 0).map(([x, z]) => [z, lidAt([x, 988 + (x > -500 ? L.t : 0), z])[1]]), ...zs(0, L.seam, 20).map((z) => [z, lidAt([edge(z), 988 + L.t, z])[1]]), [L.seam, 990]], { f: 'black' }).rect(L.seam - (L.front - L.seam), 1012, L.seam, lidAt([747, 988 + 2 * L.t, 0])[1], { f: 'black' });
  leg(p, 612); leg(p, -560); const z = zs(-900, CASE.front, 200); p.shape([...z.map((q) => [q, rimTop(q)]), [CASE.front, R.y[0]], [-900, R.y[0]]], { f: 'black' }).rect(D.bed.z[0], D.bed.y[0], D.slip.z[1], R.y[0], { f: 'black' });
  const t = D.desk; { const s = sin(t.lean * RAD), c = cos(t.lean * RAD), q = [596, t.y + 12]; p.shape([[q[0], q[1]], [q[0] - t.h * s, q[1] + t.h * c], [q[0] - t.h * s + 13 * c, q[1] + t.h * c + 13 * s], [q[0] + 13 * c, q[1] + 13 * s]], { f: 'black' }); }
  const [bx, bz, y0, y1] = D.lyre.box; p.rect(D.lyre.z - bz, y0, D.lyre.z + bz, y1, { f: 'black' }).rect(D.lyre.z - 18, y1, D.lyre.z + 18, 655, { f: 'black' }).line([[D.lyre.z - 30, y0 + 20], [330, 640]], { t: 11, s: 'black' }).shape([[D.lyre.z + bz, 78], [D.lyre.pedal.z[1], 74], [D.lyre.pedal.z[1], 94], [D.lyre.z + bz, 98]], { f: 'brass' });
  bench(p, ...D.bench.z); demo(p, 0);
  p.dim([-900, 0], [CASE.front, 0], '長 1780', -30).note([-200, 820], [-1050, 860], '直邊（低音側）').note([-300, 1400], [-1050, 1500], '琴蓋掀起 38°').note([560, 860], [1180, 1100], '擊弦機在裡面').note([1215, 480], [1500, 620], '琴椅');
}
function top(p) {
  const f = ([x, z]) => [x, -z]; p.shape(rimLine.map(f), { f: 'black' }); p.shape(inset(D.rim.wall).map(([x, z]) => f([x, min(z, 676)])), { f: 'spruce' });
  for (const s of strings) p.line([s.front, s.hitch].map(f), { s: s.wound ? 'copper' : 'steel', w: s.wound ? 1.6 : 1, sil: false }); for (const [i, j] of [[0, 26], [26, 88]]) p.curve(strings.slice(i, j).map((s) => f(s.bridge)), { s: 'walnut', w: 4, sil: false });
  p.rect(-694, -676, 694, -590, { f: 'gold', w: 0.8 }).rect(-694, -D.keys.front, 694, -676, { f: 'black' }); const w = 2 * D.keys.half / 52; for (let i = 0; i < 52; i++) p.rect(-D.keys.half + i * w + 0.5, -D.keys.front, -D.keys.half + (i + 1) * w - 0.5, -D.keys.back, { f: 'ivory', w: 0.6 }); for (const s of keys) if (s.black) p.rect(s.x - 5.5, -D.keys.black.front, s.x + 5.5, -D.keys.back, { f: 'ink' });
  p.rect(-694, -D.slip.z[1], 694, -D.slip.z[0], { f: 'black' }).shape(lidPlan(-907, L.seam).map(([x, z]) => f([lidAt([x, 988, z])[0], z])), { f: 'none', w: 1.2, dash: '8 6', sil: false });
  p.rect(-D.bench.x, -D.bench.z[1], D.bench.x, -D.bench.z[0], { f: 'leather' });
  p.note([-330, 500], [-850, 700], '低音弦').note([150, -250], [900, -100], '鋼弦').note([400, 60], [900, 160], '彎邊').note([-560, -630], [-850, -480], '弦軸板');
}
export default defineSheet({
  id: 'piano', title: '平台鋼琴', sub: '一米八的三角琴。弦長先定，線徑與拉力由振動公式算出，琴身的彎邊再跟著弦走', unit: 'mm', grid: 500,
  bounds: { x: [-748, 748], y: [0, 1950], z: [-908, 1392] },
  palette: [
    { key: 'black', name: '鋼琴烤漆', hex: '#17181b' }, { key: 'ink', name: '黑鍵', hex: '#0d0d0f' }, { key: 'ivory', name: '白鍵', hex: '#f3efe4' }, { key: 'gold', name: '鑄鐵骨架（金漆）', hex: '#c9a04c' }, { key: 'spruce', name: '雲杉響板', hex: '#dcb578' }, { key: 'walnut', name: '楓木弦碼', hex: '#8f5d32' },
    { key: 'steel', name: '鋼弦', hex: '#8d959c' }, { key: 'copper', name: '繞銅低音弦', hex: '#a8623a' }, { key: 'brass', name: '黃銅', hex: '#c29a45' }, { key: 'oak', name: '楓木零件', hex: '#d3a873' }, { key: 'felt', name: '毛氈', hex: '#a3262e' }, { key: 'leather', name: '皮椅面', hex: '#26262a' },
  ],
  notes: ['八十八鍵、二百二十八根弦，總拉力約 161 千牛頓（16 公噸）', '低音弦繞銅線加重，斜跨在中音弦上面，琴身才不必更長', '鍵按下 10 公釐，琴槌走約 46 公釐，最後 1.5 公釐是自己飛過去的', '鍵只要回來一半就能再敲一次（雙重擒縱）', '右踏板抬起所有制音器；左踏板把整組鍵盤往右移'],
  views: { front, side, top },
});
