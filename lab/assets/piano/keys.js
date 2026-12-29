// The action in three dimensions: one set of stiff pieces per note. The same shapes build the full-size model of a single note on the bench.
import * as K from '../../kit/index.js';
import { D } from './sheet.js';
import { A, checkFace } from './action.js';
import { strings, keys, KEYS, SECTIONS, hammerX, along } from './scale.js';
import { V, box, plan, prof, rod, wire, joints } from './parts.js';
import { underFelt } from './harp.js';
const { THREE, mesh, merge, xf, group, RAD } = K, { min, max, abs, sin, cos, PI } = Math;
const B = A.key, W = A.wippen.pivot, J = A.jack, L = A.lever, Q = A.hammer;
/** Every shape is made where it stands; q: { x (hammer line), key (its place on the keyboard), angle (of the strings), up (extra height of the strings), size (of the hammer, 1 bass to 0 top) }. */
export const shapes = (n) => ({
  // ---- key
  stick(q) { const k = q.key, [a, b] = k.tail, h = min(5.4, (b - a) / 2 - 0.5), mid = (a + b) / 2, z1 = k.black ? 790 : 799; const body = plan([[mid - h, z1], [mid - h, 700], [q.x - 5.1, 556], [q.x - 5.1, B.back], [q.x + 5.1, B.back], [q.x + 5.1, 556], [mid + h, 700], [mid + h, z1]], B.y[0], 722.4); return k.black ? body : merge(body, box(k.front[0] + 0.5, k.front[1] - 0.5, B.y[0], 722.4, 799, 850)); },
  white(q) { const k = q.key; return merge(box(k.front[0] + 0.4, k.front[1] - 0.4, 722.4, D.keys.top, 798.5, D.keys.front, n(1, 0) ? 0.7 : 0), box(k.tail[0] + (k.tail[0] - k.front[0] > 1 ? 0.9 : 0.4), k.tail[1] - (k.front[1] - k.tail[1] > 1 ? 0.9 : 0.4), 722.4, D.keys.top, D.keys.back, 798.6), box(k.front[0] + 0.5, k.front[1] - 0.5, 703, 722.4, 850, 851)); },
  black(q) { const x = q.key.x, ring = (w, z0, z1, y, c) => [[-w + c, z0], [w - c, z0], [w, z0 + c], [w, z1 - c], [w - c, z1], [-w + c, z1], [-w, z1 - c], [-w, z0 + c]].map(([a, z]) => [x + a, y, z]); return K.soften(K.orient(K.loft([ring(5.5, D.keys.back, D.keys.black.front, 721, 0.8), ring(5.3, D.keys.back, 797, 726, 0.9), ring(4.7, D.keys.back + 0.5, 791.5, D.keys.top + D.keys.black.h - 1.6, 1.1), ring(3.7, D.keys.back + 1.5, 788, D.keys.top + D.keys.black.h, 1)], { n: 4, linear: true })), 24); },
  capstan(q) { return K.lathe([[2, 0], [2, 5], [4.6, 6], [4.6, 12], [3, 14.6], [0, 14.6]], { seg: n(10, 6) }).translate(q.x, 722.4, A.capstan[0]); },
  checkWire(q) { return wire([[q.x, 716, 411], [q.x, 742, 411], [q.x, checkFace[1][1] + 2, checkFace[1][0] - 5]], 1.1, 5); },
  checkWood(q) { const [a, b] = checkFace, t = A.check.thick; return prof([[a[0] - 2.4, a[1]], [b[0] - 2.4, b[1]], [b[0] - t, b[1] - 1], [a[0] - t, a[1] - 3]], q.x - 4.6, q.x + 4.6); },
  checkSkin(q) { const [a, b] = checkFace; return prof([[a[0], a[1]], [b[0], b[1]], [b[0] - 2.4, b[1]], [a[0] - 2.4, a[1]]], q.x - 4.6, q.x + 4.6); },
  // ---- wippen with jack and repetition lever
  wippen(q) { return merge(prof([[472, 757.5], [472, 767], [544, 765], [546, 762], [546, 750], [535, 747], [535, 739], [519, 739], [519, 750], [500, 754]], q.x - 4.1, q.x + 4.1), ...[-1, 1].map((s) => prof([[545, 750.5], [545, 764], [557, 762.5], [558.5, 753]], q.x + s * 2.9, q.x + s * 4.1)), prof([[498.6, 764], [499.6, 787], [504.4, 787], [505.4, 764]], q.x - 1.5, q.x + 1.5)); },
  heel(q) { return box(q.x - 4.1, q.x + 4.1, A.wippen.heel, 739, 519, 535); },
  jack(q) { const [a, b] = J.w; return prof([[549, 752.6], [J.toe[0] + 1, 758], [J.toe[0] + 1, J.toe[1]], [558, J.toe[1] + 0.6], [b, J.top - 0.3], [a + 1, J.top], [a, J.top - 1.2], [549, 763]], q.x - 2.3, q.x + 2.3); },
  lever(q) { const [a, b] = L.top, o = [[482, 782.6], b, a, [567.6, 805.6], [567.6, 799.5], [503, 779.6], [482, 777]]; return merge(...[-1, 1].map((s) => prof(o, q.x + s * 2.75, q.x + s * 4.5)), prof([[562.6, 804.4], [567.6, 805.6], [567.6, 799.5], [562.6, 798]], q.x - 2.8, q.x + 2.8), prof([[482, 782.6], [494, 787.4], [494, 778.4], [482, 777]], q.x - 2.8, q.x + 2.8)); },
  spring(q) { return wire([[q.x + 1.9, 777, 501], [q.x + 1.9, 771, 508], [q.x + 1.9, 772, 498], [q.x + 1.9, 777.6, 512], [q.x + 1.9, 791, 545]], 0.45, 3); },
  // ---- hammer
  shank(q) { return merge(xf(K.cyl(3, 112, { seg: n(8, 5) }), { r: [-90, 0, 0], p: [q.x, Q.pivot[1], 550] }), box(q.x - 4.7, q.x + 4.7, 817.6, 826.2, 545.5, 556, 0.8), ...[-1, 1].map((s) => box(q.x + s * 3.3, q.x + s * 4.7, 817.8, 826, 555, 570.4)), box(q.x - 3.6, q.x + 3.6, 814, 820, Q.knuckle[0] - 2, Q.knuckle[0] + 2)); },
  knuckle(q) { return xf(K.cyl(Q.r, 9, { seg: n(12, 8) }), { r: [0, 0, -90], p: [q.x - 4.5, Q.knuckle[1], Q.knuckle[0]] }); },
  /** The head stands square to its strings; the tail stays in line with its check. */
  wood(q) { const y = 838 + q.up, w = 3.8; return merge(prof([[427.5, 801], [443.5, 801], [443.5, 822], [441.5, y + 1], [430.5, y + 1], [427.5, 822]], q.x - w, q.x + w), head(prof([[430.5, y], [441.5, y], [439.6, y + 12], [436, y + 17], [432.4, y + 12]], -w, w), q)); },
  felt(q) { const y = 838 + q.up, t = 0.62 + 0.38 * q.size, g = (a, b) => [436 + a * (b < 30 ? t : 1), y + b], tip = 0.75 + 0.25 * q.size, w = 4.6, right = [[5.6, 1], [9.4, 4], [11.8, 10], [11.6, 17], [9.2, 24], [6.2 * tip, 29.4], [3 * tip, 32.9], [0, 34]], pts = [...right.map(([a, b]) => g(a, b)), ...right.slice(0, -1).reverse().map(([a, b]) => g(-a, b))]; return head(prof(pts, -w, w, { crease: 40 }), q); },
  // ---- what stays: flanges, buttons and screws
  flange(q) { return merge(box(q.x - 4.7, q.x + 4.7, 820.6, 829, 574, 600), box(q.x - 2.9, q.x + 2.9, 817.8, 826.4, 559.6, 575)); },
  below(q) { return merge(box(q.x - 5.6, q.x + 5.6, 748, 753, 470, 487), ...[-1, 1].map((s) => box(q.x + s * 4.4, q.x + s * 5.6, 752.5, 766.5, 472.5, 483.5))); },
  dowel(q) { return K.cyl(2.2, 9, { seg: n(7, 5) }).translate(q.x, A.button.y + 2.6, A.button.z); },
  button(q) { return K.lathe([[0, 0], [1.5, 0.12], [3, 0.7], [3.5, 1.6], [3.5, 2.7], [0, 2.7]], { seg: n(10, 6) }).translate(q.x, A.button.y, A.button.z); },
  screws(q) { return merge(K.cyl(1.1, 7, { seg: 5 }).translate(q.x, L.drop.y, L.drop.z), K.cyl(3.1, 2, { seg: n(8, 5) }).translate(q.x, 829, 590)); },
  pins(q) { return merge(xf(K.cyl(0.8, 11.6, { seg: 5 }), { r: [0, 0, -90], p: [q.x - 5.8, W[1], W[0]] }), xf(K.cyl(0.8, 9.6, { seg: 5 }), { r: [0, 0, -90], p: [q.x - 4.8, Q.pivot[1], Q.pivot[0]] })); },
});
const head = (g, q) => xf(g, { p: [0, 0, -436] }) && xf(g, { r: [0, -q.angle / RAD, 0], p: [q.x, 0, 436] });
/** The parts of a note, as shapes() wants them. */
export const noteOf = (q) => ({ x: q.x, key: keys[q.n - 1], angle: q.angle, up: q.wound ? A.bass - q.outer / 2 : -q.core / 2, size: along([[1, 1], [30, 0.72], [88, 0]])(q.n), n: q.n });

export function buildKeys(m, M) {
  const n = (k, lo) => m.n(k, lo), S = shapes(n), N = strings.map(noteOf), T = {}, all = (f) => (i) => f(N[i]), at = (p) => N.map((q) => [q.x, p[1], p[0]]);
  T.key = joints('Key', N.map((q) => [q.key.x, B.pivot[1], B.pivot[0]])); T.key.coat(M.ivory, (i) => N[i].key.black ? null : S.white(N[i]), 'white_keys'); T.key.coat(M.ebony, (i) => N[i].key.black ? S.black(N[i]) : null, 'black_keys'); T.key.coat(M.maple, all((q) => merge(S.stick(q), S.checkWood(q))), 'key_wood'); T.key.coat(M.brass, all((q) => merge(S.capstan(q), S.checkWire(q))), 'capstans'); T.key.coat(M.hide, all(S.checkSkin), 'checks');
  T.wip = joints('Wippen', at(W)); T.jack = joints('Jack', at(J.pivot), T.wip); T.lever = joints('Lever', at(L.pivot), T.wip); T.wip.coat(M.maple, all(S.wippen), 'wippens'); T.wip.coat(M.red, all(S.heel), 'wippen_heels'); T.wip.coat(M.brass, all(S.spring), 'springs'); T.jack.coat(M.dark, all(S.jack), 'jacks'); T.lever.coat(M.maple, all(S.lever), 'levers');
  T.ham = joints('Hammer', at(Q.pivot)); T.ham.coat(M.maple, all((q) => merge(S.shank(q), S.wood(q))), 'hammer_wood'); T.ham.coat(M.felt, all(S.felt), 'hammer_felt'); T.ham.coat(M.hide, all(S.knuckle), 'knuckles');
  T.parts = {
    keys: m.part('Keys', { zh: '八十八個琴鍵', step: 'part', tech: '骨頭轉動的剛體', note: '後半段斜著接到各自的琴槌', explode: [0, -60, 420] }, T.key.root, ...T.key.meshes),
    wippens: m.part('Wippens', { zh: '聯動桿、頂桿與震奏桿', step: 'part', tech: '三層骨頭', note: '雙重擒縱就在這一層', explode: [0, 30, 470] }, T.wip.root, ...T.wip.meshes, ...T.jack.meshes, ...T.lever.meshes),
    hammers: m.part('Hammers', { zh: '琴槌', step: 'part', tech: '骨頭轉動，槌頭隨弦斜放', note: '低音大、高音小', explode: [0, 120, 520] }, T.ham.root, ...T.ham.meshes),
  };
  // the frame that carries it all and slides out in one piece
  const x0 = -642, x1 = 640, still = (f) => merge(...N.map(f)), edges = SECTIONS.slice(0, 3).map(([, b]) => { const g = (n, z) => { const [p, q] = keys[n - 1].tail, t = (700 - z) / 144; return (p + q) / 2 * (1 - t) + hammerX(n) * t; }; return (g(b, 585) + g(b + 1, 585)) / 2; }), stands = [-632, ...edges, 632], stand = [[411, 698.5], [434, 698.5], [444, 734], [560, 734], [582, 699], [600, 699], [602, 740], [602, 820.5], [578, 820.5], [576, 793], [560, 793], [494, 748], [462, 748], [430, 733]];
  T.parts.frame = m.part('ActionFrame', { zh: '鍵盤底框與支架', step: 'part', tech: '橫條與鑄件', note: '整組可以抽出來', explode: [0, -120, 420] }, mesh(K.boxUV(merge(box(-613, 613, 680.4, 690, 796, 846, 1), box(x0, x1, 680.4, 699, 612, 648, 1), box(x0, x1, 680.4, 698.4, 395, 432, 1), ...[-586, -300, 0, 300, 586].map((x) => box(x - 26, x + 26, 680.4, 688, 431, 797))), 220), M.beech), mesh(merge(box(-613, 613, 690, 691, 803, 838), box(x0, x1, 698.4, 700.9, 396, 408)), M.green), mesh(merge(...stands.map((x) => prof(stand, x - 2.6, x + 2.6, { bevel: 0.8, bevelSeg: 1 }))), M.iron));
  T.parts.rails = m.part('ActionRails', { zh: '轉軸座與調整鈕', step: 'detail', tech: '橫桿與八十八組小件', explode: [0, 70, 620] }, mesh(K.boxUV(merge(box(x0, x1, 806, 820.5, 578, 602, 1), box(x0, x1, 779, 791, 565, 592, 1), box(x0, x1, 736, 748, 464, 492, 1)), 220), M.beech), mesh(still((q) => merge(S.flange(q), S.below(q), S.dowel(q))), M.maple), mesh(still(S.button), M.green), mesh(still(S.screws), M.nickel));
  T.parts.pins = m.part('ActionPins', { zh: '軸針與鍵銷', step: 'detail', tech: '每鍵三根細軸', explode: [0, -30, 420] }, mesh(merge(still(S.pins), ...N.map((q) => K.cyl(2.1, 27, { seg: n(7, 5) }).translate(pinX(q), 699, 630))), M.nickel));

  // ---- the same note once more, alone, on the bench
  const E = D.demo, o = { x: 0, key: { black: false, front: [-11.4, 11.4], tail: [-6.6, 6.6], x: 0 }, angle: 0, up: 0, size: 0.6 }, floor = E.at[1] + E.base[2], dy = E.drop, G = {}, local = (g, p) => g.translate(-0, -p[1], -p[0]), hang = (parent, name, p, from, ...ms) => { const g = new THREE.Group(); g.name = name; g.position.set(0, p[1] - from[1], p[0] - from[0]); g.add(...ms.map(([geo, mat]) => mesh(local(geo, p), mat))); parent.add(g); return g; };
  const root = m.part('DemoModel', { zh: '單鍵示範模型', step: 'part', tech: '同一套形狀再組一次', note: '實物大小，能慢慢看雙重擒縱', at: [E.at[0] + 385, 0, (D.bench.z[0] + D.bench.z[1]) / 2], explode: [0, 90, 330] }); root.rotation.y = -PI / 2; const lift = new THREE.Group(); lift.name = 'DemoStand'; lift.position.y = -dy; root.add(lift);
  G.key = hang(lift, 'DemoKey', B.pivot, [0, 0], [merge(S.stick(o), S.checkWood(o)), M.maple], [S.white(o), M.ivory], [merge(S.capstan(o), S.checkWire(o)), M.brass], [S.checkSkin(o), M.hide]);
  G.wip = hang(lift, 'DemoWippen', W, [0, 0], [S.wippen(o), M.maple], [S.heel(o), M.red], [S.spring(o), M.brass]); G.jack = hang(G.wip, 'DemoJack', J.pivot, W, [S.jack(o), M.dark]); G.lever = hang(G.wip, 'DemoLever', L.pivot, W, [S.lever(o), M.maple]);
  G.ham = hang(lift, 'DemoHammer', Q.pivot, [0, 0], [merge(S.shank(o), S.wood(o)), M.maple], [S.felt(o), M.felt], [S.knuckle(o), M.hide]);
  const Z = A.damper; G.damp = hang(lift, 'DemoDamper', [Z.wire, A.string], [0, 0], [merge(box(-4.6, 4.6, 872.5, 878, 342, 370), box(-4.6, 4.6, 872.5, 878, 378, 402)), M.felt], [box(-4.8, 4.8, 878, 892, 340, 404, 1.6), M.black], [merge(K.cyl(0.95, 128, { seg: 6 }).translate(6.6, 757, Z.wire), rod([6.6, 885, Z.wire], [0, 885, Z.wire], 1.1, 6)), M.nickel]);
  G.under = hang(lift, 'DemoUnderlever', Z.pivot, [0, 0], [merge(box(-3.3, 10, 739, 749, 326, 409, 0.8), box(3, 10.2, 749, 760, Z.wire - 6, Z.wire + 6)), M.maple], [underFelt(0), M.green]);
  const y0 = floor + dy, w = E.base[1] / 2, post = (z0, z1, top) => [box(-36, -20, y0, top, z0, z1, 1.5)]; lift.add(mesh(K.boxUV(merge(box(-w, w, y0 - E.base[2], y0, 318, 318 + E.base[0], 3), box(-20, 16, y0, 699, 612, 648, 1), box(-20, 16, y0, 698.4, 395, 432, 1), box(-20, 16, y0, 690, 796, 846, 1),
    ...post(582, 634, 890), box(-20.2, 9, 868, 890, 612, 634, 1), ...post(318, 336, 890), box(-20.2, 9, 866, 869.6, 318, 336, 1), ...post(464, 492, 748), box(-20.2, 6, 736, 748, 464, 492, 1), box(-20.2, 5, 806, 820.5, 582, 602, 1), box(-20.2, 5, 779, 791, 567, 592, 1), box(-36, -20, 779, 791, 567, 582.2, 1), ...post(366, 386, 822), box(-20.2, 11, 812, 822, 366, 386, 1)), 200), M.beech), mesh(merge(S.flange(o), S.below(o), S.dowel(o), box(-20.2, -4.2, 737, 753, 324, 336)), M.maple), mesh(merge(S.button(o), box(-12, 12, 690, 691, 803, 838), box(-12, 12, 698.4, 700.9, 396, 408)), M.green), mesh(merge(S.screws(o), S.pins(o), K.cyl(2.1, 27, { seg: 8 }).translate(0, 699, 630)), M.nickel),
    mesh(merge(...[-4.1, 0, 4.1].map((x) => wire([[x, 879, 334], [x, A.string, 345], [x, A.string, 610], [x, 884, 624]], 0.55, 6))), M.steel), mesh(merge(...[-4.1, 0, 4.1].flatMap((x, i) => [K.cyl(1.7, 14, { seg: 8 }).translate(x, 868, 332), K.cyl(3.2, 26, { seg: 10 }).translate(x + 3.6 * 0, 885, 624 - (i - 1) * 0)]).filter((_, i) => i % 2 === 0)), M.nickel));
  T.demo = G; T.demoRoot = root; return T;
}
const pinX = (q) => { const [a, b] = q.key.tail, m = (a + b) / 2, t = (700 - 630) / (700 - 556); return m + (q.x - m) * t; };
