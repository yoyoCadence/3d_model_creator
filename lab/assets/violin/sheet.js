// 小提琴 — three views and a back view. Drawn before the model; model.js reads every number from D.
// Violin coordinates: y = 0 at the bottom edge of the body, z = 0 at the joint between the ribs and the top plate. The stand lifts all of it by D.lift.
import { defineSheet } from '../../kit/sheet.js';
import { spline, table, lerp } from '../../kit/geo.js';
import { bez, outlineOf, inset, contour } from './plate.js';

export const D = {
  lift: 96, // height of the violin's bottom edge above the floor
  body: {
    length: 356, upper: 168, waist: 112, lower: 208, ribs: [32, 30], overhang: 2.8, edge: 4, channel: 1.15, purfling: [4, 4.45, 5, 5.45],
    // right half of the outline from the bottom to the top, as the arcs a maker would draw; the handles are chosen so that the curvature does not jump at the widest points
    lowerBout: [[[0, 0], [62, 0], [104, 34], [104, 80]], [[104, 80], [104, 114], [81, 128], [93.4, 147.6]]],
    waistBout: [[[87.6, 153.4], [72, 147], [56, 160], [56, 188]], [[56, 188], [56, 206.5], [62.5, 227.5], [72.2, 223.6]]],
    upperBout: [[[77.8, 229.4], [70.3, 242], [84, 259], [84, 286]], [[84, 286], [84, 326], [54, 356], [0, 356]]],
    // long arch: height above the channel along the centre line [y, top, back]; half width of the arched field [y, half]
    long: [[5, 0, 0], [16, 1.5, 1.9], [30, 4.4, 5], [48, 7.9, 8.4], [68, 10.6, 10.9], [95, 12.3, 12.5], [130, 12.75, 13.1], [170, 12.75, 13.1], [210, 12.7, 12.7], [245, 12, 11.7], [275, 10.3, 9.8], [300, 7.8, 7.2], [322, 4.5, 4], [340, 1.5, 1.3], [351, 0, 0]],
    field: [[5, 14], [12, 44], [20, 62], [34, 80], [54, 92.5], [80, 98], [106, 94], [128, 82], [150, 65.5], [170, 54], [188, 50.5], [206, 52.5], [228, 60], [246, 68.5], [266, 76], [286, 78], [308, 74], [328, 60], [340, 44], [351, 14]],
  },
  // right-hand f-hole: centre line of the slit [x, y, half width], two eyes [x, y, r], the nick beside the bridge
  fhole: { slit: [[23.0, 193.2, 1.5], [24.4, 197.0, 1.45], [28.4, 198.9, 1.6], [32.6, 196.6, 2.05], [35.2, 189.5, 2.6], [36.8, 180, 2.95], [38.1, 170.5, 3.1], [39.4, 161, 3.15], [40.8, 151.5, 3.1], [42.4, 142, 2.9], [45.2, 132.8, 2.45], [49.6, 126.4, 1.85], [55.4, 124.2, 1.55], [60.2, 126.6, 1.5], [61.8, 131, 1.6]], eyes: [[24.5, 190.4, 3.2], [57.6, 132.2, 4.35]], nick: 161 },
  neck: { nut: 486, half: [[352, 16.6], [405, 14.6], [440, 13.3], [486, 12]], front: [[486, -3.6], [440, 2], [405, 6.2], [386, 8.5], [370, 10.4], [354, 6], [352, -8], [352, -20], [352, -31.5]], back: [[486, -15.8], [440, -11.2], [405, -7.6], [390, -8], [380, -12.4], [374.6, -19.5], [372, -26], [370.5, -31.5]], heel: 10.8, button: { half: 10.8, top: 371 } },
  board: { from: 486.5, to: 216, half: [12, 21.2], z: [3.2, 35.8], radius: 42, side: 5.2 }, // z: middle of the playing face at both ends
  nut: { y: 489, half: 12, z: 4.3 },
  bridge: { y: 161, h: 33, half: 20.8, foot: 4.4, top: 1.4, z: 48.2 },
  strings: { nut: [-8.2, -2.75, 2.75, 8.2], bridge: [-16.8, -5.6, 5.6, 16.8], top: [45.4, 47.9, 47.5, 43.8], fret: [-15.6, -5.2, 5.2, 15.6], r: [0.5, 0.43, 0.37, 0.27], names: ['G', 'D', 'A', 'E'] },
  tail: { y: [6, 114], half: [[6, 8.8], [14, 9.4], [40, 11.4], [70, 14.8], [92, 18.2], [108, 20.4], [114, 20.7]], z: [11.5, 36.4], side: 3.4, crown: 5, fret: 106.5 },
  chin: { outline: [[-20, -8.5], [2, -8.6], [24, -8.4], [35, -6], [36.5, 3], [30, 10.5], [12, 12.5], [-8, 14.5], [-19, 22], [-25, 36], [-35, 49], [-51, 57.5], [-69, 57.5], [-85, 49.5], [-95.5, 34], [-95.5, 15], [-84, 0], [-64, -8], [-42, -9.2]], z: 19.5, rim: 27.5, clamp: 20.5 },
  button: { z: -15, out: 14 },
  // pegbox and scroll in side view, as pairs of points: front edge, back edge; then the spiral about its eye
  pegbox: { front: [[480, -5], [487, -4], [499, -4.8], [512, -6.4], [526, -8.8], [539, -12], [550, -15.6], [561, -21]], back: [[478, -12.5], [485, -18.4], [493, -23.4], [504, -27.4], [517, -30.4], [531, -32.6], [546, -34.2], [560, -34.8]], half: [10.5, 12.7, 13, 12.4, 11.5, 10.4, 9.2, 8.1], hollow: [492, 545], wall: 4.6 },
  scroll: { y: 573, z: -12, turn: [[0, 22.6, 7.2, 5.6], [90, 22, 6.4, 5.2], [180, 19.8, 7, 5.6], [270, 16.7, 8.6, 6.4], [360, 14, 11, 7.4], [450, 11.7, 13.6, 9.6], [540, 9.8, 15.8, 12], [630, 8.2, 17.6, 14.2], [720, 6.9, 19, 16], [810, 5.6, 20, 17.4], [900, 4.5, 20.6, 18]], eye: 4.5 }, // [angle, radius, half width at the edge, half width at the foot of the next turn]
  pegs: [[499, -14, -1], [512, -17, 1], [526, -19.6, -1], [539, -22.4, 1]], // y, z, side of the head: G, E, D, A
  peg: { r: [3.3, 4.1], collar: 6.2, out: 41, half: 10.4 },
  bow: { cup: [137, 27, -84], lean: 25, length: 745, line: [[0, 23.6], [70, 23], [140, 20.6], [230, 16.6], [330, 13.2], [430, 11.4], [530, 11.7], [620, 14.3], [690, 18.6], [722, 21.4]], r: [[0, 4.3], [120, 4.25], [330, 3.7], [560, 3], [722, 2.6]], frog: [19, 63], ferrule: 73, hair: [64, 716], width: 10 },
  stand: { base: { x: 0, z: -22, w: 306, d: 150, h: 20, r: 40 }, post: { z: -72, r: 3.4, top: 452 }, yoke: { y: 440, half: 16.5, tip: 3 }, cradle: { x: 60, y: 7.2, lip: 17 } },
};
const B = D.body, S = D.scroll, P = D.pegbox, T = D.stand;

// ------------------------------------------------------------------ shapes shared with the model
/** Closed plate outline, counter-clockwise from the bottom, corners sharp. */
export function bodyOutline(step = 1.6) {
  const n = 40, half = [B.lowerBout.flatMap((b, i) => bez(b, n).slice(i ? 1 : 0)), null, B.waistBout.flatMap((b, i) => bez(b, n).slice(i ? 1 : 0)), null, B.upperBout.flatMap((b, i) => bez(b, n).slice(i ? 1 : 0))];
  half[1] = [half[0].at(-1), half[2][0]]; half[3] = [half[2].at(-1), half[4][0]];
  const flip = (r) => r.slice().reverse().map(([x, y]) => [-x, y]);
  return outlineOf([...half, ...half.slice().reverse().map(flip)], step);
}
/** Right-hand f-hole: a slit of changing width joined to two round eyes, with the two nicks. Negative inside. */
export const fSlit = (() => {
  const F = D.fhole, c = spline(F.slit).points(90), at = spline(F.slit), nk = c.reduce((a, b) => (Math.abs(b[1] - F.nick) < Math.abs(a[1] - F.nick) ? b : a)); void at;
  return (x, y) => {
    let d = 1e9; for (let i = 1; i < c.length; i++) { const [ax, ay, ar] = c[i - 1], [bx, by, br] = c[i], dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); d = Math.min(d, Math.hypot(x - ax - dx * t, y - ay - dy * t) - lerp(ar, br, t)); }
    for (const [ex, ey, r] of F.eyes) d = Math.min(d, Math.hypot(x - ex, y - ey) - r);
    for (const s of [-1, 1]) d = Math.min(d, (Math.abs(x - nk[0] - s * nk[2]) * 0.9 + Math.abs(y - F.nick) - 1.5) * 0.74); return d;
  };
})();
export const fOutline = (cell = 0.4) => contour(fSlit, [14, 70, 115, 206], cell);
export const longArch = table(B.long), fieldHalf = table(B.field);
/** Cross arch, 1 on the centre line to 0 at the channel: full in the middle, hollow toward the edge. */
export const crossArch = (s) => (s >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * s ** 1.5));
/** Middle of the fingerboard's playing face at a height y. */
export const boardZ = (y) => lerp(D.board.z[1], D.board.z[0], (y - D.board.to) / (D.board.from - D.board.to));
export const boardHalf = (y) => lerp(D.board.half[1], D.board.half[0], (y - D.board.to) / (D.board.from - D.board.to));
/** Spiral of the scroll: angle in degrees from the back, over the top, to the front. */
export const turnAt = table(S.turn);
export const spiral = (a, r = turnAt(a)[0]) => [S.z - Math.cos(a * Math.PI / 180) * r, S.y + Math.sin(a * Math.PI / 180) * r];
export const bowLine = spline(D.bow.line);
/** Point of the resting bow in the stand's front view: a away from the hair, u from the screw. */
export const bowAt = (a, u) => { const l = D.bow.lean * Math.PI / 180, c = Math.cos(l), s = Math.sin(l), o = D.bow.line[0][1]; return [D.bow.cup[0] - c * (a - o) - s * u, D.bow.cup[1] - s * (a - o) + c * u]; };
const bowW = table(D.bow.line), bowR = table(D.bow.r);

// ------------------------------------------------------------------ drawing
const outline = bodyOutline(3), hole = fOutline(0.7), yz = (l) => l.map(([y, z]) => [z, y]);
const line = (k, side, y0 = 5, y1 = 351, n = 60) => Array.from({ length: n + 1 }, (_, i) => { const y = lerp(y0, y1, i / n), a = longArch(y); return side ? [-(lerp(...B.ribs, y / 356) + B.edge - B.channel + a[1]), y] : [B.edge - B.channel + a[0], y]; });

function drawBow(g) { // in the bow's own frame: h away from the hair, v from screw to tip
  const W = D.bow, st = Array.from({ length: 60 }, (_, i) => { const u = lerp(10, 722, i / 59); return [bowW(u), u, bowR(u)]; });
  g.rect(0, W.hair[0], 0.9, W.hair[1], { f: 'hair', s: '#b9ad8c', w: 0.8 });
  g.shape([...st.map(([w, u, r]) => [w - r, u]), ...st.reverse().map(([w, u, r]) => [w + r, u])], { f: 'stick', w: 1.1 });
  g.rect(18.4, 84, 27.4, 128, { f: 'silver', w: 0.8, sil: false }); for (let u = 87; u < 127; u += 3) g.line([[18.4, u], [27.4, u + 1]], { s: '#6f7780', w: 0.6 }); g.rect(18, 66, 27.8, 84, { f: 'ebony', w: 0.8, sil: false }, 1.5);
  g.rect(19.6, 0, 27.8, 12, { f: 'silver' }, 1.5); g.rect(19.6, 4, 27.8, 8, { f: 'ebony', w: 0.8, sil: false });
  g.path([['M', 19.6, W.frog[0]], ['L', 0.6, W.frog[0] + 1], ['L', -0.4, W.ferrule - 9], ['L', 9.5, W.ferrule - 9], ['C', 13, W.ferrule - 12, 12.5, W.ferrule - 4, 19.4, W.ferrule - 5], ['Z']], { f: 'ebony' });
  g.rect(-0.8, W.ferrule - 10, 9, W.ferrule, { f: 'silver', w: 1 }, 1); g.circle(9.8, 42, 3.6, { f: 'pearl', s: 'gold', w: 1.4, sil: false }); g.rect(-0.4, 24, 1.6, 60, { f: 'pearl', w: 0.6, sil: false });
  g.path([['M', 17.6, 708], ['C', 12, 716, 8, 713, 1.6, 713.5], ['L', 0, 714], ['L', 0, 745], ['C', 8, 741, 18, 740, 24.4, 724], ['L', 23.6, 708], ['Z']], { f: 'stick' }); g.shape([[-0.6, 713.5], [1.6, 713.5], [1.8, 744], [-0.6, 745.5]], { f: 'pearl', w: 0.9 });
}
function drawBase(g, h0, h1) {
  const h = T.base.h; g.rect(h0, 0, h1, h * 0.36, { f: 'walnut' }, 2.4); g.rect(h0 + 4, h * 0.36, h1 - 4, h * 0.8, { f: 'walnut' }); g.rect(h0 + 1.6, h * 0.76, h1 - 1.6, h, { f: 'walnut' }, 3); g.line([[h0 + 4, h * 0.42], [h1 - 4, h * 0.42]], { s: 'brass', w: 2.2 });
}
/** Body seen from the front or, with back = true, from behind. */
function drawBody(g, back) {
  const v = back ? 'maple' : 'spruce';
  g.shape(outline, { f: 'edge', w: 1.8 }); g.shape(inset(outline, 1.6), { f: 'varnish', s: 'none', sil: false }); g.shape(inset(outline, 9), { f: v, s: 'none', o: 0.55, sil: false }); g.shape(inset(outline, 20), { f: v, s: 'none', o: 0.5, sil: false });
  if (back) { // flames run up and out from the joint
    for (let y = 14; y < 350; y += 6.4) for (const s of [-1, 1]) { const w = fieldHalf(Math.min(346, y + 6)) + (y > 128 && y < 246 ? 3 : 1), k = 1 + 0.6 * Math.sin(y * 1.7); g.line([[s * 1, y], [s * w * 0.5, y + w * 0.1 + k], [s * w, y + w * 0.17]], { s: 'flame', w: 2 + k, o: 0.42 }); } g.line([[0, 2], [0, 356]], { s: 'flame', w: 1.2 });
  } else for (let x = -100; x <= 100; x += 3.4) { const col = outline.filter((p, i) => { const q = outline[(i + 1) % outline.length]; return (p[0] - x) * (q[0] - x) <= 0; }).map((p) => p[1]).sort((a, b) => a - b); for (let i = 0; i + 1 < col.length; i += 2) if (col[i + 1] - col[i] > 16) g.line([[x, col[i] + 7], [x, col[i + 1] - 7]], { s: 'flame', w: 0.7, o: 0.35 }); }
  g.shape(inset(outline, 4.7), { s: '#1c0f08', w: 2.4 }); g.shape(inset(outline, 4.7), { s: '#d9b987', w: 0.8 });
}
/** Scroll and pegbox seen from the front or back; ear to ear at the eyes. */
function drawHead(g, back) {
  const w = P.half, f = P.front, side = [[w[0], f[0][0]], ...f.slice(1).map(([y], i) => [w[i + 1], y])];
  const ear = [[8, 556], [10.5, 561], [17, 563], [20.6, 568], [20.6, 578], [17.6, 582], [14, 584.6], [9, 587.6], [7, 592], [5, 595]];
  g.shape([...side, ...ear, ...ear.slice().reverse().map(([x, y]) => [-x, y]), ...side.slice().reverse().map(([x, y]) => [-x, y])], { f: 'varnish', w: 1.6 });
  if (back) { g.curve([[-6.5, 486], [-6, 520], [-4.6, 556], [-3.4, 594]], { s: 'flame', w: 1.2 }); g.curve([[6.5, 486], [6, 520], [4.6, 556], [3.4, 594]], { s: 'flame', w: 1.2 }); g.line([[0, 480], [0, 595]], { s: '#f0b968', w: 1.6 }); } else g.shape([[-8, 492], [8, 492], [4.4, 545], [-4.4, 545]], { f: '#2a130a', w: 1, sil: false });
  for (const s of [-1, 1]) { g.line([[s * 8, 560], [s * 20.4, 569]], { s: 'flame', w: 1 }); g.line([[s * 7, 585], [s * 14.6, 583]], { s: 'flame', w: 1 }); g.line([[s * 20.6, 569], [s * 20.6, 577]], { s: 'ebony', w: 2 }); g.line([[s * 13.8, 562.6], [s * 13.8, 584.4]], { s: 'flame', w: 1 }); }
}
function drawPegs(g, s = 1) {
  for (const [y, , side] of D.pegs) { const k = side * s, q = D.peg; g.line([[-k * 12, y], [k * 19, y]], { s: 'ebony', t: 6.6 }); g.rect(k * 18.6, y - q.collar, k * 21, y + q.collar, { f: 'ebony' }, 1); g.blob([[k * 21, y - 3.4], [k * 25, y - 5.6], [k * 31, y - q.half], [k * 38, y - 9], [k * q.out, y - 3], [k * q.out, y + 3], [k * 38, y + 9], [k * 31, y + q.half], [k * 25, y + 5.6], [k * 21, y + 3.4]], { f: 'ebony' }); g.circle(k * 33, y, 1.6, { f: 'pearl', w: 0.6, sil: false }); }
}

export default defineSheet({
  id: 'violin', title: '小提琴與展示架', sub: '全尺寸 4/4 琴　·　琴身 356 mm　·　全長 595 mm　·　弦長 327 mm　·　弓 745 mm', unit: 'mm', grid: 50, layout: 'tall',
  bounds: { x: [-172, 153], y: [0, 712], z: [-97, 54] },
  palette: [
    { key: 'varnish', name: '琴漆 紅金', hex: '#b5531c' }, { key: 'edge', name: '琴漆 邊緣暗部', hex: '#7d2f10' }, { key: 'spruce', name: '面板 雲杉透漆', hex: '#e09a44' }, { key: 'maple', name: '背板 虎紋楓木', hex: '#d98a36' }, { key: 'flame', name: '虎紋／年輪', hex: '#7a3210' },
    { key: 'ebony', name: '指板、弦軸 烏木', hex: '#1d1a19' }, { key: 'bare', name: '琴橋 素楓木', hex: '#dcb888' }, { key: 'brass', name: '展示架 黃銅', hex: '#c79a48' }, { key: 'walnut', name: '底座 胡桃木', hex: '#4a2a1a' }, { key: 'stick', name: '弓桿 伯南布哥木', hex: '#6d2f1a' }, { key: 'silver', name: '弓 銀件', hex: '#c3c8cc' }, { key: 'hair', name: '弓毛', hex: '#efe6cf' }, { key: 'pearl', name: '貝母與弓尖片', hex: '#f0ece2' }, { key: 'gold', name: '微調器、腮托夾', hex: '#d9b25a' }, { key: 'string', name: '琴弦', hex: '#dfe2e4' },
  ],
  notes: ['外形三個數字：上 168、腰 112、下 208；四個琴角要尖', '拱面 15.5 mm，離邊 5 mm 有一圈凹槽（反曲）再隆起', '面板、背板比側板多出 2.8 mm，沿邊 4 mm 嵌三層鑲線', 'f 孔上下兩眼一小一大，中段缺口對準琴橋', '渦捲兩圈半，越往內越向外凸', '指板仰角 7°，延長線到琴橋上方 27 mm', '弓斜靠在琴後，尖端不高過渦捲；演奏時繞到前面落在弦上'],
  views: {
    front(g) {
      drawBase(g, T.base.x - T.base.w / 2, T.base.x + T.base.w / 2);
      g.circle(...D.bow.cup.slice(0, 2), 7, { f: 'brass' }); g.at(...bowAt(0, 0), { rot: D.bow.lean, flip: true }, drawBow);
      g.at(0, D.lift, {}, () => {
        g.line([[0, 20 - D.lift], [0, -20]], { s: 'brass', t: T.post.r * 2 }); g.curve([[0, -24], [22, -22], [46, -10], [T.cradle.x, 4]], { s: 'brass', t: 5 }); g.curve([[0, -24], [-22, -22], [-46, -10], [-T.cradle.x, 4]], { s: 'brass', t: 5 });
        g.rect(-5.6, -D.button.out, 5.6, 1, { f: 'ebony' }, 3); for (const x of [-D.chin.clamp, D.chin.clamp]) g.rect(x - 2.8, -8, x + 2.8, 0, { f: 'gold' }, 1);
        for (const s of [-1, 1]) g.line([[s * 14.5, T.yoke.y], [s * T.yoke.half, T.yoke.y]], { s: 'brass', t: 7 });
        drawHead(g, false); drawPegs(g); drawBody(g, false);
        g.mirror(() => g.shape(hole, { f: '#160a05', w: 1, sil: false }));
        g.shape([[-21.2, 216], [21.2, 216], [12, 486.5], [-12, 486.5]], { f: 'ebony', w: 1.6 }); g.line([[-9, 219], [-4, 484]], { s: '#4c4644', w: 1.6 }); g.rect(-12, 486, 12, 491.6, { f: '#2b2624' }, 1.5);
        for (const s of [-1, 1]) g.shape([[s * 12, 486], [s * 13.3, 440], [s * 14.6, 405], [s * 16.6, 356], [s * boardHalf(356), 356]], { f: 'varnish', w: 1 });
        g.rect(-20.8, 158.6, 20.8, 163.4, { f: 'bare', sil: false }, 1.5);
        const tl = D.tail.half; g.shape([...tl.map(([y, w]) => [w, y]), ...tl.slice().reverse().map(([y, w]) => [-w, y])], { f: 'ebony', w: 1.5, sil: false }); g.line([[-20, 106.5], [20, 106.5]], { s: '#5a5350', w: 1.6 });
        D.strings.fret.forEach((x, i) => { g.line([[x, 106.5], [D.strings.bridge[i], 161], [D.strings.nut[i], 488], [D.strings.nut[i] * 0.55, 500 + [0, 26, 40, 13][i]]], { s: 'string', w: 1.9 - i * 0.3 }); g.circle(x, 97, 2.9, { f: 'gold', w: 0.9, sil: false }); });
        g.blob(D.chin.outline, { f: 'ebony', w: 1.6 }); g.blob(D.chin.outline.slice(9, 18).map(([x, y]) => [-60 + (x + 60) * 0.76, 25 + (y - 25) * 0.74]), { s: '#5a5350', w: 1.5 });
        g.dim([-104, 80], [104, 80], '下寬 208', -100).dim([-84, 286], [84, 286], '上寬 168', 34).dim([-56, 188], [56, 188], '腰 112', 0).dim([-104, 0], [-104, 356], '琴身 356', 26);
        g.note([40, 170], [122, 214], 'f 孔').note([14, 590], [46, 616], '渦捲').note([-40, 525], [-62, 560], '弦軸');
      });
      g.note(bowAt(14, 560), [-172, 470], '弓').note(bowAt(5, 44), [128, 168], '弓根');
    },
    side(g) {
      const b = T.base, z = D.bow.cup[2], u = (a, k) => bowAt(a, k)[1];
      g.rect(z - 4.4, u(20, 90), z + 4.4, u(20, 742), { f: 'stick', w: 1 }, 2); g.rect(z - 5, u(0, 64), z + 5, u(0, 716), { f: 'hair', w: 0.8 }); g.rect(z - 5.2, u(4, 712), z + 5.2, u(0, 745), { f: 'pearl', w: 1 }, 3); // the bow leans behind the post
      g.rect(z - 5, u(20, 16), z + 5, u(4, 66), { f: 'ebony', w: 1 }, 2); g.rect(z - 4.2, D.bow.cup[1] - 2, z + 4.2, u(23, 14), { f: 'silver', w: 1 }); g.rect(z - 8, 20, z + 8, 33, { f: 'brass' }, 2);
      drawBase(g, b.z - b.d / 2, b.z + b.d / 2);
      g.line([[T.post.z, 20], [T.post.z, D.lift + T.post.top]], { s: 'brass', t: T.post.r * 2 }); g.rect(T.post.z - 10, 20, T.post.z + 10, 27, { f: 'brass' }, 2); g.circle(T.post.z, D.lift + T.post.top + 4, 6.4, { f: 'brass' });
      g.at(0, D.lift, {}, () => {
        const rib = [[0, 2.8], [-B.ribs[0], 2.8], [-B.ribs[1], 353.2], [0, 353.2]], [, cy] = D.bridge.y ? [0, D.bridge.y] : [];
        // neck, pegbox, scroll
        g.shape([...yz(D.neck.front), ...yz(D.neck.back).reverse()], { f: 'varnish', w: 1.6 });
        const th = Array.from({ length: 46 }, (_, i) => spiral(i * 8)), pf = yz(P.front), pb = yz(P.back);
        g.shape(th, { f: 'varnish', w: 1.7 }); g.shape([...pf, ...pb.slice().reverse()], { f: 'varnish', w: 1.7 }); g.shape([[-34, 546], [-34.6, 575], [-14, 575], [-19, 554]], { f: 'varnish', s: 'none' });
        g.curve(Array.from({ length: 80 }, (_, i) => spiral(lerp(150, 880, i / 79))), { s: 'edge', w: 1.8 }); g.curve(Array.from({ length: 80 }, (_, i) => spiral(lerp(0, 880, i / 79), turnAt(lerp(0, 880, i / 79))[0] - 1.6)), { s: 'flame', w: 0.8, o: 0.7 }); g.circle(S.z, S.y, S.eye - 0.4, { f: 'varnish', w: 1.2, sil: false }); g.circle(S.z, S.y, 1.2, { f: 'edge', w: 0.6, sil: false });
        for (const [y, pz, s] of D.pegs) { if (s < 0) { g.circle(pz, y, D.peg.collar, { f: 'ebony', w: 1, sil: false }); g.ellipse(pz, y, D.peg.half, 4.2, { f: 'ebony', w: 1, sil: false }, 62); g.circle(pz, y, 1.6, { f: 'pearl', w: 0.6, sil: false }); } else g.circle(pz, y, 3.4, { f: 'ebony', w: 1, sil: false }); }
        // body
        g.shape(rib, { f: 'maple', w: 1.4 }); for (let y = 10; y < 350; y += 7) g.line([[-1, y], [-B.ribs[1] + 1, y + 1.4]], { s: 'flame', w: 2.6, o: 0.4 }); for (const y of [151, 226]) g.line([[0, y], [-31, y]], { s: 'edge', w: 1.6 });
        g.shape([[0, 0.6], [1, 0], [2.6, 0], [4, 1.4], ...line(0, 0), [4, 354.6], [2.6, 356], [1, 356], [0, 355.4]], { f: 'spruce', w: 1.6 }); g.shape([[-32, 0.6], [-33, 0], [-34.6, 0], [-36, 1.4], ...line(0, 1), [-34, 354.6], [-32.6, 356], [-31, 356], [-30, 355.4]], { f: 'varnish', w: 1.6 }); g.rect(-34, 355, -30, D.neck.button.top, { f: 'varnish', w: 1.3 }, 1.5);
        // fingerboard, strings, bridge, tailpiece
        const bz = (y, k) => [boardZ(y) - k, y]; g.shape([bz(486.5, 0), bz(216, 0), bz(216, 10.4), bz(350, 8.6), bz(486.5, 6.8)], { f: 'ebony', w: 1.5 }); g.shape([[-3, 486], [4.6, 486], [4.4, 490], [1, 492], [-4, 492]], { f: 'ebony', w: 1 });
        g.shape([[14, 158.6], [14, 163.4], [48.2, 161.7], [48.2, 160.2]], { f: 'bare', w: 1.4 }); void cy;
        g.shape([[D.tail.z[0] - 7, 6], [D.tail.z[0], 5], [D.tail.z[1], 113], [D.tail.z[1] - 4, 115], [D.tail.z[1] - 9, 113]], { f: 'ebony', w: 1.4 }); g.line([[34, 97.4], [40.6, 96]], { s: 'gold', t: 4.6 });
        g.line([[34.8, 106.5], [47.9, 161], [4.4, 488]], { s: 'string', t: 1 }); g.line([[4.4, 488], [-14, 526]], { s: 'string', w: 1.2 });
        // chin rest, clamp, end button
        g.blob([[16.6, -8.6], [21, -9], [26, -8.6], [27.6, 0], [26.4, 24], [27.4, 50], [27, 57], [23, 57.6], [18, 48], [15.6, 20]], { f: 'ebony', w: 1.5 }); g.line([[18, -5.6], [-38, -5.6]], { s: 'gold', t: 5 }); g.shape([[-36, -8], [-40, -8], [-41, 9], [-37, 9]], { f: 'gold', w: 1 });
        g.rect(-15 - 5.6, -D.button.out, -15 + 5.6, 1, { f: 'ebony' }, 3);
        // stand: cradle and yoke
        g.curve([[T.post.z, -24], [-64, -18], [-52, 0], [-42, 6], [0, T.cradle.y], [9, 9], [11, T.cradle.lip]], { s: 'brass', t: 5 }); g.line([[T.post.z, T.yoke.y], [-20, T.yoke.y]], { s: 'brass', t: 5 }); g.line([[-24, T.yoke.y], [T.yoke.tip, T.yoke.y]], { s: 'brass', t: 7 });
        g.dim([-46, 178], [15.5, 178], '62', 0).dim([54, 0], [54, 595], '595', -34).dim([48.2, 161], [4.4, 488], '弦長 327', -12).note([-22, 372], [-76, 330], '琴踵').note([-34, 150], [-84, 188], '背拱 15');
      });
    },
    top(g) {
      const b = T.base, v = (p) => p.map(([x, z]) => [x, -z]), bow = D.bow;
      const oval = (k) => { const w = b.w / 2 - k, d = b.d / 2 - k, r = b.r - k; return [[-w + r, -d], [w - r, -d], [w, -d + r], [w, d - r], [w - r, d], [-w + r, d], [-w, d - r], [-w, -d + r]]; };
      for (const [k, s] of [[0, 1], [4, 0], [9, 0]]) { const o = oval(k), q = (i) => [b.x + o[i][0], -b.z + o[i][1]], w = b.w / 2 - k, d = b.d / 2 - k, c = (x, y) => [b.x + x * w, -b.z + y * d]; g.path([['M', ...q(0)], ['L', ...q(1)], ['Q', ...c(1, -1), ...q(2)], ['L', ...q(3)], ['Q', ...c(1, 1), ...q(4)], ['L', ...q(5)], ['Q', ...c(-1, 1), ...q(6)], ['L', ...q(7)], ['Q', ...c(-1, -1), ...q(0)], ['Z']], { f: 'walnut', s: k === 4 ? 'brass' : undefined, w: k === 4 ? 2 : 1.4, sil: !!s }); }
      const zb = -D.bow.cup[2], tip = bowAt(12, 745)[0], butt = bowAt(20, 0)[0]; g.circle(D.bow.cup[0], zb, 8, { f: 'brass' }); g.rect(tip - 12, zb - 4.6, butt, zb + 4.6, { f: 'stick' }, 3); g.rect(bowAt(0, 700)[0], zb - 5, bowAt(0, 70)[0], zb + 5, { f: 'hair', w: 0.9 }); g.rect(bowAt(0, 66)[0], zb - 5, bowAt(18, 19)[0], zb + 5, { f: 'ebony' }, 2);
      g.circle(0, -T.post.z, 10, { f: 'brass' });
      // lower bout: ribs between two arched plates
      const cross = (side) => Array.from({ length: 49 }, (_, i) => { const x = lerp(-98, 98, i / 48), h = B.edge - B.channel + longArch(80)[side] * crossArch(Math.abs(x) / 98); return [x, side ? B.ribs[0] + h : -h]; });
      g.rect(-101, 0, 101, 32, { f: 'maple' }); for (let x = -98; x < 100; x += 6.5) g.line([[x, 1], [x + 1, 31]], { s: 'flame', w: 2.4, o: 0.4 }); g.shape([[-104, 0], [-104, -2.6], [-101, -4], ...cross(0), [101, -4], [104, -2.6], [104, 0]], { f: 'spruce', w: 1.5 }); g.shape([[-104, 32], [-104, 34.6], [-101, 36], ...cross(1), [101, 36], [104, 34.6], [104, 32]], { f: 'varnish', w: 1.5 });
      g.blob(v([[-94, 18], [-60, 17], [-24, 17], [36, 19], [36, 26], [-20, 27], [-60, 26], [-95, 27.5]]), { f: 'ebony' });
      g.shape(v([[-20.8, 14], [-17, 47], [0, 48.6], [17, 45], [20.8, 14]]), { f: 'bare', w: 1.2 });
      g.blob(v([[-20.6, 30], [-20.4, 33.4], [0, 38], [20.4, 33.4], [20.6, 30], [0, 31]]), { f: 'ebony', w: 1.2 });
      g.path([['M', -21.2, -30.2], ['Q', 0, -41, 21.2, -30.2], ['L', 21.2, -25], ['L', 12, 4], ['L', -12, 4], ['L', -21.2, -25], ['Z']], { f: 'ebony', w: 1.4 });
      g.blob([[-16, -6], [16, -6], [15, 6], [11, 24], [6, 33], [-6, 33], [-11, 24], [-15, 6]], { f: 'varnish' });
      for (const [, z, s] of D.pegs) { g.line([[-s * 12, -z], [s * 20, -z]], { s: 'ebony', t: 6.6 }); g.ellipse(s * 32, -z, 9.4, 4.2, { f: 'ebony' }); }
      g.rect(-7, -8, 7, 34.6, { f: 'varnish', w: 1.6 }, 5); g.shape([[-20.6, 7.5], [20.6, 7.5], [20.6, 16.5], [-20.6, 16.5]], { f: 'varnish', w: 1.4 }); g.rect(-6.4, -6, 6.4, 33, { f: 'varnish', w: 1 }, 4); g.line([[0, -7], [0, 34]], { s: 'flame', w: 1 });
      g.line([[0, -T.post.z], [0, 22]], { s: 'brass', t: 5, sil: false, w: 1 });
      g.dim([b.x - b.w / 2, -b.z + b.d / 2], [b.x + b.w / 2, -b.z + b.d / 2], '306', -20).dim([b.x + b.w / 2, -b.z - b.d / 2], [b.x + b.w / 2, -b.z + b.d / 2], '150', -22);
    },
    back(g) { // seen from behind: h = -x
      const b = T.base; drawBase(g, -b.x - b.w / 2, -b.x + b.w / 2);
      
      g.at(0, D.lift, {}, () => {
        for (const s of [-1, 1]) g.curve([[0, -24], [s * 22, -22], [s * 46, -10], [s * T.cradle.x, 4]], { s: 'brass', t: 5 });
        g.rect(-5.6, -D.button.out, 5.6, 1, { f: 'ebony' }, 3); drawPegs(g, -1); drawHead(g, true);
        g.shape([[-16.6, 350], [-14.6, 405], [-12, 486], [12, 486], [14.6, 405], [16.6, 350]], { f: 'varnish', w: 1.5 }); g.path([['M', -10.8, 352], ['L', -10.8, 362], ['Q', -10.4, 369.5, 0, 369.5], ['Q', 10.4, 369.5, 10.8, 362], ['L', 10.8, 352], ['Z']], { f: 'maple', w: 1.4 }); drawBody(g, true);
        g.line([[0, 20 - D.lift], [0, T.post.top]], { s: 'brass', t: T.post.r * 2, o: 0.92 }); g.circle(0, T.post.top + 4, 6.4, { f: 'brass' }); g.rect(-18, T.yoke.y - 3.5, 18, T.yoke.y + 3.5, { f: 'brass' }, 3);
        g.circle(-D.bow.cup[0], D.bow.cup[1] - D.lift, 7, { f: 'brass' }); { const o = bowAt(0, 0); g.at(-o[0], o[1] - D.lift, { rot: -D.bow.lean }, drawBow); }
        g.note([-40, 250], [-108, 420], '兩片拼的背板').note([10, 366], [60, 392], '鈕');
      });
    },
  },
});
