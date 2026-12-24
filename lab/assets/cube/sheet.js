// 魔術方塊 — three-view sheet. Drawn before the model; model.js and shapes.js read every number from D.
import { defineSheet } from '../../kit/sheet.js';

export const D = {
  // one cube, all distances from its centre. cut: the plane between layers. A layer can only turn if every joint is a plane, a ball or a cylinder about its axis.
  cube: { half: 28, cut: 28 / 3, gap: 0.14, lip: 1.15, inner: 2.1, skirt: 4.2, wall: 1.5 },   // lip: outer edge radius; inner: radius of the long hidden edges (corner cutting)
  feet: { cut: 5.4, under: 19.5, top: 19.3, bottom: 12.6, wall: 1.8 },                       // hooks live in the shell between two balls, cut nearer to the middle than the bodies, so they reach under the neighbours
  core: { ball: 7.2, arm: 3.4, tip: 12.2, stem: 5.05, bore: 3.5, floor: 14.6, screw: 1.25, head: 2.9, headY: 21.2, spring: 2.65, wire: 0.42, turns: 5 },
  magnet: { at: 19.8, r: 1.9 },
  pose: { azU: -60, tip: 12 },                                                              // stands on the corner L-D-B; U looks to the left front, F to the right front, L down to the front
  stand: { r: 25, h: 7, crown: 18, top: 21.8, valley: 14.6, neck: 12, seat: 0.9 },              // a turned cup whose rim rises to three claws, one under each lower edge
  timer: { x: 34, z: 53, w: 86, d: 34, h: 13, back: 17, pad: 11.8, padX: 28.5, lcd: [27, 11.5], lift: 1.2 },
};
export const HUE = { U: '#f2f1ea', D: '#f7cf1b', L: '#f5761a', R: '#cf1f2e', F: '#1fa35a', B: '#1f5fc4' };

// ------------------------------------------------------------------ how the cube stands: cube axes -> world
const E = Math.atan(1 / Math.SQRT2), RAD = Math.PI / 180, dir = (az) => [Math.sin(az * RAD) * Math.cos(E), Math.sin(E), Math.cos(az * RAD) * Math.cos(E)];
export const AXES = { Y: dir(D.pose.azU), Z: dir(D.pose.azU + 120), X: dir(D.pose.azU + 240) }; // R looks to the back
export const CENTRE = [0, D.pose.tip + D.cube.half * Math.sqrt(3), 0];
export const toWorld = ([x, y, z]) => [0, 1, 2].map((k) => CENTRE[k] + AXES.X[k] * x + AXES.Y[k] * y + AXES.Z[k] * z);

// ------------------------------------------------------------------ drawing helpers
const VIEW = { front: { d: [0, 0, 1], p: ([x, y]) => [x, y] }, side: { d: [-1, 0, 0], p: ([, y, z]) => [z, y] }, top: { d: [0, 1, 0], p: ([x, , z]) => [x, -z] } };
const FACE = { U: ['Y', 1], D: ['Y', -1], R: ['X', 1], L: ['X', -1], F: ['Z', 1], B: ['Z', -1] };
const mix = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const soft = (c, h, r) => { const o = []; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (let i = 0; i <= 4; i++) { const a = (a0 + i * 22.5) * RAD; o.push([c[0] + sx * (h - r) + r * Math.cos(a), c[1] + sy * (h - r) + r * Math.sin(a)]); } return o; };
/** The nine tiles of every face that looks our way, on a graphite body: a true projection, not a sketch. */
function cube(g, view) {
  const { d, p } = VIEW[view], H = D.cube.half, c = D.cube.cut, h = c - 0.42;
  for (const pass of [0, 1]) for (const [f, [axis, s]] of Object.entries(FACE)) {
    const n = AXES[axis], see = s * (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]); if (see < 0.02) continue;
    const spot = (u, v, k = H) => p(toWorld(axis === 'X' ? [s * k, u, v] : axis === 'Y' ? [u, s * k, v] : [u, v, s * k]));
    if (!pass) { g.shape(soft([0, 0], H - 0.1, 1.3).map(([u, v]) => spot(u, v)), { f: 'body', w: 1.6 }); continue; }
    const tone = mix(HUE[f], see > 0.6 ? '#ffffff' : '#20262c', see > 0.6 ? 0.1 : 0.22 - see * 0.2);
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) { const o = [i * 2 * c, j * 2 * c]; g.shape(soft(o, h, 1.5).map(([u, v]) => spot(u, v)), { f: tone, s: '#2a3036', w: 1, sil: false }); g.line([[o[0] - h + 2, o[1] + h - 1.1], [o[0] + h - 2, o[1] + h - 1.1]].map(([u, v]) => spot(u, v)), { s: mix(tone, '#ffffff', 0.6), w: 1 }); }
  }
}
const S = D.stand, W = D.timer, CU = D.cube, FT = D.feet, CO = D.core;
const base = (g) => { g.rect(-S.r, 0, S.r, S.h, { f: 'alu' }, 1.6); g.line([[-S.r + 0.4, 2], [S.r - 0.4, 2]], { s: '#8b9298', w: 0.9 }); g.line([[-S.r + 0.8, S.h - 1.2], [S.r - 0.8, S.h - 1.2]], { s: '#f7f8f8', w: 1.2 }); };
/** The cup: radius outside at height y, and how high the rim is at azimuth az (degrees): three claws, three valleys. */
export const flare = (y) => { const t = Math.max(0, (y - S.h) / (S.top - S.h)); return S.neck + 1.8 * Math.max(0, 1 - t) ** 3 + (S.crown - S.neck) * t ** 1.7; };
export const rim = (az) => { const c = (1 + Math.cos(3 * (az - 60) * RAD)) / 2; return S.valley + (S.top - S.valley) * (0.35 * c + 0.65 * c * c * (3 - 2 * c)); };
/** Seen from az0: the whole outline first (behind the cube), then, with front = true, only the near half (before it). */
function crown(g, az0, front) {
  const hi = new Array(73).fill(-1), lo = new Array(73).fill(99); for (let a = front ? -90 : 0; a <= (front ? 90 : 360); a += 1.5) for (let i = 0; i <= 40; i++) { const y = S.h + (rim(az0 + a) - S.h) * i / 40, b = Math.round((flare(y) * Math.sin(a * RAD)) * 2) + 36; hi[b] = Math.max(hi[b], y); lo[b] = Math.min(lo[b], y); }
  const at = hi.map((_, i) => i).filter((i) => hi[i] > 0); g.shape([...at.map((i) => [(i - 36) / 2, hi[i]]), ...at.reverse().map((i) => [(i - 36) / 2, lo[i]])], { f: front ? 'alu' : '#9aa1a7', s: '#59616a', w: 1.3 });
}
const digits = (g, text, x, y, h, k = 1) => { const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd' }, w = h * 0.52 * k, L = { a: [0, 1, 1, 1], b: [1, 1, 1, 0.5], c: [1, 0.5, 1, 0], d: [0, 0, 1, 0], e: [0, 0, 0, 0.5], f: [0, 0.5, 0, 1], g: [0, 0.5, 1, 0.5] }; let q = x; for (const c of text) { if (c === '.') { g.circle(q - h * 0.06, y, h * 0.07, { f: 'ink', s: 'none', sil: false }); q += h * 0.16; continue; } for (const s of SEG[c]) { const [a, b, e, f] = L[s]; g.line([[q + a * w, y + b * h], [q + e * w, y + f * h]], { s: 'ink', w: 2.2 }); } q += w + h * 0.24; } };

// ------------------------------------------------------------------ mechanism: a cut through the middle of the axes, drawn larger in the fourth place
function mechanism(g, h0, v0, k) {
  const H = CU.half, c = CU.cut, f = FT.cut, arc = (r, a, b, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const q = (a + (b - a) * i / n) * RAD; return [r * Math.cos(q), r * Math.sin(q)]; }), ang = (x, r) => Math.acos(x / r) / RAD;
  g.at(h0, v0, { scale: k }, () => {
    for (let q = 0; q < 4; q++) g.at(0, 0, { rot: q * 90 }, () => {
      const t = 28 - CU.skirt, w = CU.wall, a = c + 0.2, b = f + 0.2, lo = (x, r) => Math.sqrt(r * r - x * x);
      // edge piece: graphite body and hook, two coloured shells that meet on the diagonal
      g.shape([[a, lo(a, FT.under)], [a, t], [a + w, t], [a + w, H - w], [H - w, H - w], [H - w, a + w], [t, a + w], [t, a], [lo(a, FT.under), a], ...arc(FT.under, 90 - ang(a, FT.under), ang(a, FT.under)).slice(1, -1)], { f: 'body', w: 1 });
      g.shape([[a + 3.2, a + 7], [a + 3.2, H - 3.2], [H - 3.2, H - 3.2], [H - 3.2, a + 3.2], [a + 7, a + 3.2]], { f: PAPER, w: 0.8 });
      g.shape([...arc(FT.top, 90 - ang(b, FT.top), ang(b, FT.top)), ...arc(FT.bottom, ang(b, FT.bottom), 90 - ang(b, FT.bottom))], { f: '#39424b', w: 1 });
      const X = HUE.F, Y = HUE.U; g.shape([[a, t], [a, H], [H - 0.1, H], [H - w, H - w], [a + w, H - w], [a + w, t]], { f: q % 2 ? X : Y, w: 1 }); g.shape([[t, a], [H, a], [H, H - 0.1], [H - w, H - w], [H - w, a + w], [t, a + w]], { f: q % 2 ? Y : X, w: 1 });
      // centre: cap, housing with stem, spring, screw
      const i = c - 0.2, s = CO.stem; g.shape([[-i, t], [-i, lo(i, FT.under)], ...arc(FT.under, 180 - ang(i, FT.under), 180 - ang(s, FT.under), 6).slice(1), [-s, 12.8], [s, 12.8], ...arc(FT.under, ang(s, FT.under), ang(i, FT.under), 6), [i, t], [i - w, t], [i - w, H - w], [-i + w, H - w], [-i + w, t]], { f: '#39424b', w: 1 });
      g.shape([[-CO.bore, H - w], [-CO.bore, CO.floor], [CO.bore, CO.floor], [CO.bore, H - w]], { f: PAPER, w: 0.8 });
      g.shape([[-i, t], [-i, H], [i, H], [i, t], [i - w, t], [i - w, H - w], [-i + w, H - w], [-i + w, t]], { f: q % 2 ? Y : X, w: 1 });
      g.rect(-CO.arm, 0, CO.arm, CO.tip, { f: 'core', w: 1 }, 0.4); for (let j = 0; j < CO.turns; j++) for (const e of [-1, 1]) g.circle(e * CO.spring, CO.floor + 0.6 + (j + (e > 0 ? 0.5 : 0)) * (CO.headY - CO.floor - 1) / CO.turns, 0.55, { f: 'steel', w: 0.7 });
      g.rect(-CO.screw, 4.5, CO.screw, CO.headY, { f: 'steel', w: 0.9 }, 0.3); g.rect(-CO.head, CO.headY, CO.head, CO.headY + 2.2, { f: 'steel', w: 1 }, 0.6);
    });
    g.circle(0, 0, CO.ball, { f: 'core', w: 1 }); g.circle(0, 0, 1.2, { s: '#8b9298', w: 0.8 });
  });
}
const PAPER = '#f4f3ee';

export default defineSheet({
  id: 'cube', title: '魔術方塊與計時器', sub: '競速三階　·　邊長 56 mm　·　1 顆核心、6 組螺絲彈簧、6 中心、12 邊塊、8 角塊　·　立在底座上全高 109 mm', unit: 'mm', grid: 10, layout: 'tall',
  bounds: { x: [-39.2, 77], y: [0, 108], z: [-45, 70] },
  palette: [
    { key: 'U', name: '上 白', hex: HUE.U }, { key: 'D', name: '下 黃', hex: HUE.D }, { key: 'L', name: '左 橙', hex: HUE.L }, { key: 'R', name: '右 紅', hex: HUE.R }, { key: 'F', name: '前 綠', hex: HUE.F }, { key: 'B', name: '後 藍', hex: HUE.B },
    { key: 'body', name: '內構 石墨色尼龍', hex: '#2b3238' }, { key: 'core', name: '核心 象牙白尼龍', hex: '#ddd6c6' }, { key: 'alu', name: '底座 噴砂鋁', hex: '#c3c8cc' }, { key: 'steel', name: '螺絲與彈簧', hex: '#aeb4b9' }, { key: 'lcd', name: '液晶', hex: '#b9c2ae' }, { key: 'ink', name: '液晶字', hex: '#1b2320' },
  ],
  notes: ['立在一個角上，三支爪從下方托住三條稜', '層與層之間只有平面與球面，所以六面都轉得動', '勾腳的切面離中心 5.4，比外殼的 9.33 近：伸到隔壁底下勾住', '角勾在邊下，邊勾在中心下，中心由螺絲拉住', '彩色外殼往側面包 4.2 mm，轉到一半看得到', '上三面可以直接轉；下三面要先提起 16 mm，否則會撞到爪', '計時器：兩個觸控墊、一塊液晶'],
  views: {
    front(g) {
      base(g); crown(g, 0, false); cube(g, 'front'); crown(g, 0, true);
      const x = W.x, w = W.w / 2; g.rect(x - w, W.lift, x + w, W.back + W.lift - 0.4, { f: 'body' }, 2.6); g.rect(x - w + 0.8, 11, x + w - 0.8, W.back + W.lift - 1.2, { f: 'alu', sil: false, w: 1 }, 2); for (const s of [-1, 1]) { g.rect(x + s * W.padX - W.pad, 13.2, x + s * W.padX + W.pad, 17.2, { f: 'body', sil: false, w: 1 }, 1.6); g.rect(x + s * 32 - 5, 0, x + s * 32 + 5, W.lift + 0.6, { f: 'body' }, 0.5); }
      g.rect(x - W.lcd[0] / 2, 12.6, x + W.lcd[0] / 2, 17, { f: 'lcd', sil: false, w: 1 }, 0.6); digits(g, '05.25', x - 9.4, 13.4, 3);
      g.dim([-39.6, 0], [-39.6, 108], '108', 9).dim([-S.r, 0], [S.r, 0], 'Ø 50', -13).dim([x - w, 0], [x + w, 0], '86', -6.5).note([20, 92], [44, 101], '每塊的彩色外殼往側面包 4.2').note([12, 20], [46, 33], '爪：托稜，不碰面');
    },
    side(g) {
      base(g); crown(g, -90, false); cube(g, 'side'); crown(g, -90, true);
      const z = W.z, d = W.d / 2; g.shape([[z - d, W.lift + 1], [z - d + 1, W.lift], [z + d - 1, W.lift], [z + d, W.lift + 1], [z + d, W.h - 1.4], [z + d - 1.4, W.h], [z - d + 1.6, W.back + W.lift - 0.4], [z - d, W.back - 1.2]], { f: 'body' }); g.line([[z - d, 11.6], [z + d, 8.4]], { s: '#87909a', w: 1.2 }); for (const s of [-1, 1]) g.rect(z + s * 11 - 3, 0, z + s * 11 + 3, W.lift + 0.8, { f: 'body' }, 0.5);
      g.dim([-39, 60.5 - 48.5], [-39, 60.5 + 48.5], '56 × √3 = 97', 12).note([z + 4, 13], [z + 2, 34], '面板往前斜 8°').dim([z - d, 0], [z + d, 0], '34', -7);
    },
    top(g) {
      g.circle(0, 0, S.r, { f: 'alu' }); const x = W.x, z = -W.z; g.rect(x - W.w / 2, z - W.d / 2, x + W.w / 2, z + W.d / 2, { f: 'body' }, 9); g.rect(x - W.w / 2 + 1.6, z - W.d / 2 + 1.6, x + W.w / 2 - 1.6, z + W.d / 2 - 1.6, { f: 'alu', sil: false, w: 1 }, 7.6);
      for (const s of [-1, 1]) for (const [r, f] of [[W.pad, 'body'], [8.6, null], [5.6, null], [2.6, null]]) g.circle(x + s * W.padX, z, r, f ? { f, sil: false, w: 1 } : { s: '#6a747d', w: 1 });
      const [lw, lh] = W.lcd; g.rect(x - lw / 2 - 1.6, z - lh / 2 + 0.4, x + lw / 2 + 1.6, z + lh / 2 + 3.6, { f: 'body', sil: false, w: 1 }, 1.6); g.rect(x - lw / 2, z - lh / 2 + 2, x + lw / 2, z + lh / 2 + 2, { f: 'lcd', sil: false, w: 1 }, 0.8); digits(g, '05.25', x - 11.4, z - 1.6, 7.2); g.circle(x, z - 11.6, 2, { f: 'L', sil: false, w: 1 }); g.circle(x - 9, z - 11.6, 0.9, { f: 'R', sil: false, w: 0.8 }); g.circle(x + 9, z - 11.6, 0.9, { f: 'F', sil: false, w: 0.8 });
      cube(g, 'top'); g.note([x - W.padX, z], [-14, -52], '兩手按住，放開才計時').note([x, z - 11.6], [-14, -66], '歸零鈕').dim([-39.6, 12], [39.6, 12], '91（對角）', 41);
    },
    back(g) { // not a back view: the mechanism, enlarged 1.62 times
      mechanism(g, -31, 53, 1.62); const at = (x, y) => [-31 + x * 1.62, 53 + y * 1.62];
      g.note(at(0, 22.4), [-12, 107], '螺絲＋彈簧：管鬆緊').note(at(20.5, 20.5), [17, 97], '空心的邊塊').note(at(13, 11), [17, 86], '勾腳在兩顆球面之間滑').note(at(0, 0), [17, 28], '核心：不跟著轉').note(at(9.33, -24), [17, 9], '間隙 0.28').note(at(0, -26.6), [-8, 1.5], '蓋子扣在中心座上');
      const [a, b] = g._p([-77, 0]); g.over.push(`<text x="${a + 92}" y="${b + 66}" font-size="13.5" fill="#b3402a">← 這一格改畫機構剖面，放大 1.62 倍</text>`);
    },
  },
});
