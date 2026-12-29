// The harp: sound board with ribs and bridges, iron plate, pin block, 228 strings, their pins, and the dampers above them.
import * as K from '../../kit/index.js';
import { D } from './sheet.js';
import { A } from './action.js';
import { strings, inset, BASS, LAST_DAMPER, side, along } from './scale.js';
import { V, box, plan, prof, rod, wire, joints } from './parts.js';
const { THREE, mesh, merge, xf, RAD } = K, { min, max, abs, sin, cos, tan, hypot, PI } = Math;

export const H = { board: [828, 838], plate: [852, 862], block: [833, 851.6], web: 675.4, bassHitch: 896, front: 336, step: 412 };
/** Height of a string's centre line at s (millimetres from the hammer towards the tail), up to the bridge. */
export const stringY = (q, s) => q.wound ? A.string + A.bass + 26 * s / (q.L * (1 - q.r)) : A.string;
/** Sideways step of a string of a note at a point of its run: [x, z] offsets. */
const across = (q, k) => { const o = side(q, k); return [-q.dir[1] * o, q.dir[0] * o]; };
const S = (n) => strings[n - 1];
const zAt = (q, z) => q.at((A_STRIKE - z) / cos(q.angle)); const A_STRIKE = 436, many = (g, mat, list, name = '') => K.instances(g, mat, list.map((o) => K.mat4(o)), name);
/** Tuning pins: three rows, so that every string finds a way past the pins in front of it. */
export const pinAt = (q, k) => { const base = q.n <= BASS ? 617 : along([[27, 606], [50, 592], [88, 584]])(q.n), row = q.count === 3 ? [2, 0, 1][k] : q.count === 2 ? [1, 0][k] : 0, z = base + row * 21 + (q.n % 2) * 9, x = zAt(q, z)[0] + (q.count === 3 ? [-1.4, -0.2, 1.8][k] : q.count === 2 ? [0.6, 2.8][k] : 0); return [x, z, k === 0 && q.count > 1 ? -3.6 : 3.6]; };
export const REST = 877;                                                                             // height of the coils on the pins
/** Path of one string: pin, front end, bridge, hitch pin. */
export function path(q, k) {
  const [ox, oz] = across(q, k), p = pinAt(q, k), L = q.L, yb = stringY(q, L * (1 - q.r)), P = (s, y) => { const a = q.at(s); return [a[0] + ox, y, a[1] + oz]; };
  const s0 = -L * q.r, s1 = L * (1 - q.r), end = q.wound ? H.bassHitch + 3 : H.plate[1] + 3.4;
  return [[p[0] + p[2], REST + (q.wound ? 6 : 0), p[1]], P(s0, stringY(q, s0)), P(s1, yb), P(s1 + 15, yb - 0.4), P(s1 + q.tailLength, end)];
}
strings.forEach((q) => { q.tailLength = hypot(q.hitch[0] - q.bridge[0], q.hitch[1] - q.bridge[1]); });

/** Middle lines of the struts between the sections, from the pin block to the tail or the bent side. */
const between = (a, b, z) => { const [p, q] = [zAt(S(a), z), zAt(S(b), z)]; return [(p[0] + q[0]) / 2, z]; }, beside = (q, s, o) => { const p = q.at(s); return [p[0] - q.dir[1] * o, p[1] + q.dir[0] * o]; };
const span = (a, b, list) => list.map((z) => typeof z === 'number' ? between(a, b, z) : z);
export const STRUT = { A: [between(26, 27, 545), between(26, 27, 372), beside(S(27), 500, -25), beside(S(27), S(27).L * 0.9, -38), [-462, -640], [-450, -840]], B: span(50, 51, [600, 484, 452, 330, 130, 80, 56, [92, -46], [150, -290]]), C: span(68, 69, [600, 474, 446, 330, 284, 260, [352, 190], [366, -76]]), E: [[656, 600], [656, 420], [658, 270]] };
const wideLine = (pts, w) => { const L = [], R = []; pts.forEach((p, i) => { const a = pts[max(0, i - 1)], b = pts[min(pts.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], h = (typeof w === 'function' ? w(i) : w) / 2; L.push([p[0] + n[0] * h, p[1] + n[1] * h]); R.push([p[0] - n[0] * h, p[1] - n[1] * h]); }); return [L, R]; };
const ribbon = (pts, w) => { const [L, R] = wideLine(pts, w); return [...L, ...R.reverse()]; };
const notes = (a, b, step = 1) => { const o = []; for (let n = a; n < b; n += step) o.push(S(n)); return [...o, S(b)]; };
/** Middle line of a bridge, a little longer than its notes at both ends. */
const bridgeLine = (a, b, more = 9) => { const P = notes(a, b).map((q) => q.at(q.L * (1 - q.r) + 7)), on = (p, q) => { const d = [q[0] - p[0], q[1] - p[1]], l = hypot(...d); return [q[0] + d[0] / l * more, q[1] + d[1] / l * more]; }; return [on(P[1], P[0]), ...P, on(P.at(-2), P.at(-1))]; };
/** The same line moved `w` away from the keys (or towards them). */
const besideBridge = (a, b, w, more, away = true) => { const [L, R] = wideLine(bridgeLine(a, b, more), w * 2), i = L.length >> 1; return (L[i][1] < R[i][1]) === away ? L : R; };
/** Openings of the plate. */
export function openings() {
  const frontEdge = (a, b) => notes(a, b, 3).map((q) => [q.front[0], max(q.front[1] - 9, 453)]), out = [];
  const [, sr] = wideLine(STRUT.A, 17), left = wideLine(STRUT.A, 17)[0], west = STRUT.A[0][0] < left[0][0] ? sr : left; const tailLine = inset(78).filter(([x, z]) => z < -420 && x < -470);
  out.push([[-668, 572], ...frontEdge(1, 26), ...west.slice(1, 5).map((p) => p), [-462, -806], ...tailLine.reverse(), [-668, -420]]);                                                                  // west of the low strut
  const front = [27, 51, 69].flatMap((a) => frontEdge(a, { 27: 50, 51: 68, 69: 88 }[a])), far = besideBridge(27, 88, 20, 15); front[0][0] -= 11; front.at(-1)[0] = max(front.at(-1)[0], far.at(-1)[0]);
  out.push([...front, besideBridge(27, 88, 14, 15, false).at(-1), ...far.reverse(), besideBridge(27, 88, 15, 17, false)[0]]);   // one opening for all plain strings: the bridge runs on under the struts
  const near = notes(27, 45, 3).map((q) => { const p = q.at(q.L * (1 - q.r) + q.tailLength + 26); return p; }), over = besideBridge(1, 26, 21, 15); near[0] = [-432, -646]; out.push([...near, [34, -262], [38, -334], ...over.reverse(), [-420, -716]]);
  return out;
}
export const HOLES = [[62, -186, 36], [150, -90, 30], [262, -14, 42], [456, 112, 42], [548, 196, 28]];

function turnUV(g, size, deg) { const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, c = cos(deg * RAD), s = sin(deg * RAD); for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i); uv.setXY(i, (a * c + b * s) / size, (b * c - a * s) / size); } return g; }

export function buildHarp(m, M) {
  const n = (k, lo) => m.n(k, lo), T = {}, full = m.detail > 0.6;
  // sound board: its front edge steps back for the top notes, which have no dampers
  const edge = 349, clear = inset(D.rim.wall + 0.5), east = clear.filter(([x, z]) => x > 0 && z < H.step), shape = [[-693.5, H.front], ...clear.filter(([x, z]) => z < H.front && x < 0), ...east, [693.5, H.step], [edge, H.step], [edge, H.front]];
  const spruce = turnUV(plan(shape, ...H.board), 420, 47), ribs = K.range(11, (i) => { // ribs under the board, square to the grain
    const c = -780 + i * 108, a = 43 * RAD, d = [cos(a), sin(a)], o = [-sin(a) * c * 1.0, cos(a) * c * 1.0], hits = []; for (let j = 1; j < shape.length + 1; j++) { const p = shape[j - 1], q = shape[j % shape.length], u = [q[0] - p[0], q[1] - p[1]], det = d[0] * -u[1] + u[0] * d[1]; if (abs(det) < 1e-9) continue; const w = [p[0] - o[0], p[1] - o[1]], t = (w[0] * -u[1] + u[0] * w[1]) / det, s = (d[0] * w[1] - d[1] * w[0]) / det; if (s >= 0 && s <= 1) hits.push(t); } if (hits.length < 2) return null; const t0 = min(...hits) + 14, t1 = max(...hits) - 14; if (t1 - t0 < 60) return null; const mid = (t0 + t1) / 2; return xf(box(-(t1 - t0) / 2, (t1 - t0) / 2, H.board[0] - 21, H.board[0], -11, 11, 5), { r: [0, -43, 0], p: [o[0] + d[0] * mid, 0, o[1] + d[1] * mid] }); }).filter(Boolean);
  m.part('SoundBoard', { zh: '雲杉響板', step: 'form', tech: '沿內緣切出，底面加肋', note: '弦太細推不動空氣，聲音靠這塊板放大', explode: [0, 90, 0] }, mesh(spruce, M.spruce), mesh(turnUV(merge(...ribs), 300, 0), M.beech));
  const bridge = (a, b, w, y0, top) => { const list = notes(a, b), pts = bridgeLine(a, b), [L, R] = wideLine(pts, w), Y = pts.map((_, i) => top(list[min(list.length - 1, max(0, i - 1))]));
    return K.soften(K.orient(K.loft(pts.map((p, i) => { const mix = (t, y) => [L[i][0] + (R[i][0] - L[i][0]) * t, y, L[i][1] + (R[i][1] - L[i][1]) * t]; return [mix(0, y0), mix(0, Y[i] - 6), mix(0.17, Y[i]), mix(0.83, Y[i]), mix(1, Y[i] - 6), mix(1, y0)]; }), { n: pts.length, linear: true })), 28); };
  const topOf = (q) => stringY(q, q.L * (1 - q.r)) - q.core / 2 - 0.2;
  m.part('Bridges', { zh: '長弦碼與低音弦碼', step: 'part', tech: '沿發聲點連線放樣', explode: [0, 130, 0] }, mesh(merge(bridge(27, 88, 28, H.board[1], topOf), bridge(1, BASS, 30, H.board[1], topOf)), M.dark));
  const pins = [], hitch = [], tuning = [], coils = [], studs = [], steel = [], copper = [];
  let last = null;
  for (const q of strings) {
    const s1 = q.L * (1 - q.r), y = stringY(q, s1);
    for (let k = 0; k < q.count; k++) {
      const P = path(q, k), r = q.core / 2; const [ox, oz] = across(q, k); steel.push(wire(P, q.wound ? 0.62 : max(0.5, r), full ? 4 : 3));
      if (q.wound) { const at = (s) => { const p = q.at(s); return [p[0] + ox, stringY(q, s), p[1] + oz]; }; copper.push(wire([at(-q.L * q.r + 24), at(s1 - 22)], q.outer / 2, n(8, 5))); }
      for (const e of [0, 15]) { const p = q.at(s1 + e); pins.push({ p: [p[0] + ox + (e ? 1.3 : -1.3), y - 7, p[1] + oz] }); }
      const p = pinAt(q, k); tuning.push({ p: [p[0], H.plate[1] - 1, p[1]], r: [0, (q.n * 47 + k * 31) % 90, 0] }); coils.push({ p: [p[0], REST - 5 + (q.wound ? 6 : 0), p[1]] });
      const e = P.at(-1); if (q.wound) hitch.push({ p: [e[0], H.bassHitch - 2, e[2] - 1.6] }); else { const id = (q.n - 27) * 3 + k; if (id % 2 === 0) last = e; else hitch.push({ p: [(last[0] + e[0]) / 2, H.plate[1] - 2, (last[2] + e[2]) / 2 - 1.5] }); }
    }
    if (q.n <= 50) studs.push({ p: [q.front[0], stringY(q, -q.L * q.r), q.front[1]], r: [0, -q.angle / RAD, 0] });
  }
  m.part('Strings', { zh: '鋼弦', step: 'part', tech: '每根一條細管，共 228 根', note: '線徑由弦長、音高與拉力算出', explode: [0, 330, 0] }, mesh(merge(...steel), M.steel)); m.part('BassStrings', { zh: '繞銅低音弦', step: 'part', tech: '鋼弦外包銅線', note: '加重才不必加長', explode: [0, 400, 0] }, mesh(merge(...copper), M.copper));
  m.part('BridgePins', { zh: '弦碼釘', step: 'detail', tech: '實例化細釘', explode: [0, 130, 0] }, many(K.cyl(0.95, 9.5, { seg: 5 }), M.nickel, pins));

  // iron plate
  const outer = inset(D.rim.wall + 6).filter(([, z]) => z < 600), holes = openings(), round = HOLES.map(([x, z, r]) => K.range(n(30, 14), (i) => [x + r * cos(i / n(30, 14) * K.TAU), z + r * sin(i / n(30, 14) * K.TAU)]));
  const cast = plan([[-689, 600], [-689, H.web], [689, H.web], [689, 600], ...outer.slice().reverse()], ...H.plate, { holes: [...holes.map((h) => K.roundPoly(h, 9, n(3, 1))), ...round], bevel: 1.6, bevelSeg: 1 });
  const bar = (pts, w, base, y1, o = 2.5) => K.soften(K.orient(K.loft(pts.map((p, i) => { const [L, R] = wideLine(pts, w), top = typeof y1 === 'function' ? y1(i) : y1, y0 = typeof base === 'function' ? base(i) : base, mix = (t, y) => [L[i][0] + (R[i][0] - L[i][0]) * t, y, L[i][1] + (R[i][1] - L[i][1]) * t]; const u = y0 > 870 ? 0 : 0.12; return [mix(-u, y0), mix(0, top - o), mix(o / 10, top), mix(1 - o / 10, top), mix(1, top - o), mix(1 + u, y0)]; }), { n: pts.length, linear: true })), 30);
  const lift = (h) => (i, k = h.length) => h[min(i, k - 1)], y = H.plate[1] - 1, capo = notes(51, 88, 3).map((q) => [q.front[0], q.front[1] + 6]); capo.unshift([STRUT.B[0][0] + 6, capo[0][1] + 1]); capo.push([652, capo.at(-1)[1]]);
  const flange = [...notes(1, BASS, 5).map((q) => q.at(q.L * (1 - q.r) + 31)), ...notes(1, BASS, 5).reverse().map((q) => q.at(q.L * (1 - q.r) + q.tailLength + 26))], ring = ([x, z, r]) => K.xf(K.lathe([[r + 0.5, 0], [r + 0.5, 5], [r + 3, 7], [r + 7, 7], [r + 9.5, 4], [r + 10, 0]], { seg: n(32, 14) }), { p: [x, H.plate[1] - 1.5, z] });
  m.part('Plate', { zh: '鑄鐵骨架', step: 'form', tech: '挖洞的板加加強筋', note: '獨力頂住十六公噸的拉力', explode: [0, 230, 0] }, mesh(K.boxUV(merge(cast, bar(STRUT.A, 13, y, 873.5, 2), bar(STRUT.B, lift([12, 10, 9, 9, 11, 14, 15, 17, 17]), lift([y, y, 875, 875, 875, 875, y, y, y]), lift([868, 912, 912, 912, 912, 910, 906, 890, 865]), 2), bar(STRUT.C, lift([12, 10, 9, 9, 11, 14, 17, 17]), lift([y, y, 875, 875, 875, y, y, y]), lift([868, 912, 912, 912, 910, 906, 890, 865]), 2), bar(STRUT.E, 17, y, lift([868, 910, 865])), bar(capo, 11, A.string + 0.6, 899, 3), plan(K.roundPoly(flange, 10, n(3, 1)), H.plate[1] - 1, H.bassHitch, { bevel: 2, bevelSeg: 1 }), ...HOLES.map(ring)), 160), M.iron));
  const wing = inset(D.rim.wall + 24).filter(([, z]) => z < 560), bolts = K.range(19, (i) => wing[Math.round((i + 0.5) / 19 * (wing.length - 1))]).map(([x, z]) => ({ p: [x, H.plate[1], z] })), bolt = K.lathe([[7, 0], [7, 1.4], [5.2, 1.8], [4.6, 4], [2.8, 5.6], [0, 6]], { seg: n(12, 6) });
  m.part('PlateBolts', { zh: '骨架螺絲', step: 'detail', tech: '實例化圓頭', explode: [0, 260, 0] }, many(bolt, M.nickel, bolts));
  m.part('PinBlock', { zh: '弦軸板', step: 'part', tech: '多層楓木', explode: [0, 170, 0] }, mesh(K.boxUV(box(-688, 688, ...H.block, 584, 675, 1), 260), M.beech));
  const pin = merge(K.cyl(3.4, 21, { seg: n(8, 5) }), xf(K.box(4.6, 11, 4.6), { p: [0, 26, 0] })); m.part('TuningPins', { zh: '弦軸（調音釘）', step: 'detail', tech: '實例化，三排錯開', explode: [0, 290, 0] }, many(pin, M.nickel, tuning, 'pins'), many(K.lathe([[3.4, 0], [4.7, 0.7], [4.7, 3.2], [3.4, 4]], { seg: n(10, 6) }), M.steel, coils, 'coils'));
  const stud = merge(xf(box(-6.2, 6.2, -7, 5, -3, 3, 1.2), {}), K.cyl(5.4, 5, { seg: n(8, 6) }).translate(0, -11, 0)); m.part('Agraffes', { zh: '穿弦銅座', step: 'detail', tech: '實例化銅件', explode: [0, 290, 0] }, many(stud, M.brass, studs)); m.part('HitchPins', { zh: '掛弦釘', step: 'detail', tech: '實例化細釘', explode: [0, 260, 0] }, many(K.cyl(1.9, 9, { seg: n(7, 5) }), M.nickel, hitch));
  const strip = (a, b, d0, d1) => plan([...notes(a, b, 4).map((q) => zAt(q, q.front[1] + d0)), ...notes(a, b, 4).reverse().map((q) => zAt(q, q.front[1] + d1))].map(([x, z]) => [x, z]), H.plate[1] - 0.5, 870.4); m.part('StringFelt', { zh: '墊弦紅絨', step: 'detail', tech: '沿弦端切條', explode: [0, 260, 0] }, mesh(merge(strip(1, 26, 11, 25), strip(27, 50, 11, 30), strip(51, 88, 22, 70)), M.red));

  // ---- dampers: heads on wires, lifted by levers behind the keys
  const Q = A.damper, list = strings.slice(0, LAST_DAMPER), gapSide = (q) => q.n <= BASS ? -1 : 1, spot = (q) => zAt(q, Q.wire), wx = (q) => spot(q)[0] + gapSide(q) * 6.6, y0 = (q) => stringY(q, (A_STRIKE - Q.wire) / cos(q.angle)) + (q.wound ? q.outer / 2 : q.core / 2);
  T.heads = joints('Damper', list.map((q) => [spot(q)[0], y0(q), Q.wire])); T.heads.lift = 0;
  const slope = (q) => q.wound ? Math.atan(26 / (q.L * (1 - q.r))) / RAD : 0, turnTo = (g, q) => xf(xf(g, { r: [slope(q), 0, 0] }), { r: [0, -q.angle / RAD, 0], p: [spot(q)[0], y0(q), Q.wire] });
  T.heads.coat(M.felt, (i) => turnTo(merge(box(-4.6, 4.6, 0.1, 6, -34, -6), box(-4.6, 4.6, 0.1, 6, 2, 26)), list[i]), 'damper_felt');
  T.heads.coat(M.black, (i) => turnTo(box(-4.8, 4.8, 6, 20, -36, 28, 1.6), list[i]), 'damper_head');
  T.heads.coat(M.nickel, (i) => { const q = list[i], x = wx(q), h = y0(q); return merge(K.cyl(0.95, h + 13 - 757, { seg: 5 }).translate(x, 757, Q.wire), rod([x, h + 13, Q.wire], [spot(q)[0], h + 13, Q.wire], 1.1, 5)); }, 'damper_wire');
  T.levers = joints('Underlever', list.map((q) => [q.x, Q.pivot[1], Q.pivot[0]]));
  T.levers.coat(M.maple, (i) => { const q = list[i], x = wx(q), k = (x - q.x) / (Q.touch - Q.wire), X = (z) => q.x + (Q.touch - z) * k; const [z0, z1] = [326, 409], h = 3.3, c = [[X(z0) - h, z0], [X(z1) - h, z1], [X(z1) + h, z1], [X(z0) + h, z0]]; return merge(plan(c, 739, 749), box(x - 3.6, x + 3.6, 749, 760, Q.wire - 6, Q.wire + 6)); }, 'underlever');
  T.levers.coat(M.green, (i) => underFelt(list[i].x), 'underlever_felt');
  const far = wx(list.at(-1)) + 12; m.part('Dampers', { zh: '制音器', step: 'part', tech: '每鍵一節骨頭，共用三次繪製', note: '放開鍵就落回弦上', explode: [0, 470, 0] }, T.heads.root, ...T.heads.meshes); m.part('Underlevers', { zh: '制音器抬桿', step: 'part', tech: '骨頭轉動的木桿', explode: [0, -110, -60] }, T.levers.root, ...T.levers.meshes);
  m.part('DamperRail', { zh: '制音器導軌', step: 'detail', tech: '有導孔的木條', explode: [0, -60, -40] }, mesh(K.boxUV(box(-692, far, 812, 822, 366, 386, 1.4), 200), M.beech), mesh(merge(box(-692, far, 737, 753, 320, 325.5, 1), box(-692, far, 725, 735, 330, 350, 1)), M.satin)); T.wx = wx;
  return T;
}
/** The felt the key's end pushes against: rounded, for both sides turn. */
export const underFelt = (x) => { const r = 3.4, z = A.damper.touch, y = A.key.y[1] + A.damper.gap + r; return prof([...K.range(9, (i) => { const a = PI * (1 + i / 8); return [z + r * cos(a), y + r * sin(a)]; }), [z + r, 739], [z - r, 739]], x - 3.2, x + 3.2); };
