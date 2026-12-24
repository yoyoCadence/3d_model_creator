// 扭蛋機: housing (extruded walls, soft-box lid), the train (knob, shaft, gear pair, pocket wheel), coin unit, chute, 54 capsules with toys.
// physics.js works out the heap and the way out, toys.js the prizes, art.js the printing, parts.js the shapes used more than once.
import * as K from '../../kit/index.js';
import sheet, { D } from './sheet.js';
import { simulate, sample, turnAt, whenAt, reach, HEAP_FPS } from './physics.js';
import { makeToys } from './toys.js';
import * as art from './art.js';
import { slab, plateZ, plateX, rr, wallPath, backPath, softBox, gearOutline, faceTeeth, ratchetOutline, coin, screw, slot, shells } from './parts.js';
const { mat, mesh, xf, merge, TAU, RAD, range, clamp, lerp, smooth } = K, { Vector3, Quaternion, Euler } = K.THREE;

const RUNS = 6, PERIOD = 9.6, START = 0.35, SLOW = 0.72;        // seconds; the capsule's way out is shown at 72 % speed so that the eye can follow
const deg = (x, y, z) => new Quaternion().setFromEuler(new Euler(x * RAD, y * RAD, z * RAD));

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b);
  const { body: B, stand: S, wheel: W, knob: Y, unit: U, coin: C, capsule: Q, tray: T, outlet: O, hood: H, hopper: P } = D, cz = (B.z0 + B.z1) / 2;

  // ---------------------------------------------------------------- materials
  const red = mat.plastic('#c9291b', { roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.18 }), cream = mat.plastic('#fbf0d8', { roughness: 0.44 }), yellow = mat.plastic('#f0a812', { roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.14 });
  const white = mat.plastic('#e6eaec', { roughness: 0.42 }), dark = mat.plastic('#2a2d33', { roughness: 0.55, clearcoat: 0.1 }), black = mat.rubber('#17181b'), chrome = mat.metal('#dfe3e6', { roughness: 0.13 }), steel = mat.steel({ roughness: 0.34 }), cast = mat.metal('#aeb4ba', { roughness: 0.38 }), zinc = mat.metal('#8d949b', { roughness: 0.46 }), brass = mat.brass({ color: '#ecc268', roughness: 0.34, metalness: 0.85 }), plate = mat.metal('#e4e7ea', { roughness: 0.42, metalness: 0.5 });
  const acrylic = mat.pane('#eaf5f7', { opacity: 0.13, side: K.THREE.FrontSide, ior: 2, clearcoat: 1 }), smoke = mat.pane('#6f8f9c', { opacity: 0.42, side: K.THREE.FrontSide, roughness: 0.25, clearcoat: 1 });
  const print = (map, o = {}) => mat.plastic('#ffffff', { map, roughness: 0.42, ...o });
  const screws = (list, axis = [90, 0, 0]) => [K.instances(screw(n), chrome, list.map((p) => K.mat4({ p, r: axis }))), K.instances(slot(), dark, list.map((p, i) => { const q = new Quaternion().setFromEuler(new Euler(...axis.map((a) => a * RAD))).multiply(deg(0, 25 + i * 53, 0)); return K.mat4({ p, q }); }))];

  // ---------------------------------------------------------------- 1. rough masses
  m.block(slab(rr(-S.w / 2, S.w / 2, S.z0, S.z1, S.r), 0, S.y1), slab(rr(-B.w / 2, B.w / 2, B.z0, B.z1, B.r), S.y1, 530), xf(K.box(B.w, 48, 314), { p: [0, 553, cz] }), xf(K.box(188, 132, 24), { p: [0, 234, 122] }), xf(K.cyl(Y.r, 42), { p: [0, Y.y, 134], r: [90, 0, 0] }), xf(K.cyl(26, 8), { p: [110, 80, 166] }));

  // ---------------------------------------------------------------- 2. stand, tray, cash box, feet
  const trayIn = (d) => rr(-T.w / 2 + 2 - d, T.w / 2 - 2 + d, T.z0 + 4 - d, T.z1 + d, T.r + d), standOut = rr(-S.w / 2, S.w / 2, S.z0, S.z1, S.r, 8);
  m.part('Stand', { zh: '短腳座', step: 'form', tech: '線腳：封閉剖面沿圓角矩形走一圈', explode: [0, -90, 0] },
    mesh(merge(K.mould(standOut, [[-4, 75.9], [-4, 13], [-1.4, 12], [0, 13.4], [0, 22.4], [-0.9, 23], [-0.9, 24.4], [0, 25], [0, 73.5], [-0.7, 76.5], [-2.6, 78.9], [-6, 80], [-6, 75.9], [-4, 75.9]], { cap: false }), slab(rr(-S.w / 2 + 6.1, S.w / 2 - 6.1, S.z0 + 6.1, S.z1 - 6.1, S.r - 6), 75.9, 80, { holes: [trayIn(2.3), rr(47, 77, 88, 105, 3)] })), red), mesh(slab(rr(-S.w / 2 + 4.2, S.w / 2 - 4.2, S.z0 + 4.2, S.z1 - 4.2, S.r - 4), 13.2, 15.4), dark));
  const tray = K.mould(trayIn(0), [[2, 66.6], [2, 80.2], [5, 80.2], [5.6, 81], [4.8, 82], [1, 82], [0, 81], [-0.4, 71.6], [-2, 70]], { cap: true });
  const fence = [...rr(-T.w / 2 + 2, T.w / 2 - 2, T.z0 + 4, T.z1, T.r)], front = fence.filter(([, z]) => z > 150), outer = rr(-T.w / 2 - 0.4, T.w / 2 + 0.4, T.z0, T.z1 + 2.4, T.r + 2.4).filter(([, z]) => z > 150), byAngle = (l) => [[l.find(([x]) => x > 0 && x > 40)?.[0] ?? 48, 134], ...l.slice().sort((a, b) => Math.atan2(b[0], b[1] - 150) - Math.atan2(a[0], a[1] - 150)), [-(l.find(([x]) => x > 40)?.[0] ?? 48), 134]];
  const inner = byAngle(front), outerP = byAngle(outer); inner[0][0] = 48; inner[inner.length - 1][0] = -48; outerP[0][0] = 50.4; outerP[outerP.length - 1][0] = -50.4;
  m.part('Tray', { zh: '托盤與透明擋板', tech: '線腳＋擠出', explode: [0, 30, 150] }, mesh(tray, dark), mesh(slab([...outerP, ...inner.reverse()], 82.1, T.guard, { bevel: 0.5, bevelSeg: 1 }), acrylic));
  const box = rr(40, 128, -30, 104, 5); m.part('CashBox', { zh: '錢箱', tech: '擠出', explode: [190, -90, 20] }, mesh(merge(slab(box, 17, 18.6), slab(box, 18.6, 62, { holes: [rr(41.5, 126.5, -28.5, 102.5, 4)] })), zinc),
    mesh(plateZ([[46, 78.5], [78, 78.5], [78, 172], [46, 172]], 88, 89.4), zinc), mesh(merge(xf(K.box(1.4, 94, 15), { p: [46.7, 125, 97.2] }), xf(K.box(1.4, 94, 15), { p: [77.3, 125, 97.2] })), zinc));
  m.part('StandSign', { zh: '底座橫條', step: 'detail', tech: '畫布貼圖', explode: [0, -90, 60] }, mesh(xf(K.box(188, 32, 0.6, 0.2, 1), { p: [0, 46, S.z1 + 0.1] }), cream), mesh(xf(new K.THREE.PlaneGeometry(186, 30), { p: [0, 46, S.z1 + 0.45] }), print(art.standSign())));
  m.part('Feet', { zh: '橡膠腳', tech: '車削＋陣列', explode: [0, -150, 0] }, K.instances(K.lathe([[0, 0], [11, 0], [13.4, 1.2], [15, 9], [14, 13], [0, 13]], { seg: n(28, 12) }), black, [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => K.mat4({ p: [a * D.feet.x, 0, b * D.feet.z] }))));

  // ---------------------------------------------------------------- 3. housing: walls, front panel, bands, rear column
  const wall = { x: B.w / 2, z0: B.z0, z1: B.z1, r: B.r, t: B.wall, open: 'front', at: D.panel + 0.2 };
  const ribs = [-1, 1].flatMap((s) => range(5, (i) => K.sweep([[s * 126.6, 330 + i * 34, -182], [s * 126.6, 330 + i * 34, -108]], { r: 2.6, raw: true, seg: 2, ring: n(10, 6) })));
  m.part('Housing', { zh: '機身外殼', step: 'form', tech: '擠出：開口的薄牆', explode: [0, 0, -150] }, mesh(slab(wallPath(wall), 80.2, 288), red),
    mesh(merge(slab(backPath({ x: 127, z0: B.z0 + 3, r: 19, t: 4, at: H.back - 0.2 }), 302, 514), ...ribs), red), mesh(merge(...[-1, 1].map((s) => xf(K.box(2, 208, 5), { p: [s * 127.4, 408, H.back] }))), chrome));
  const band = (y0, y1, groove) => K.mould(rr(-B.w / 2, B.w / 2, B.z0, B.z1, B.r, 8), groove === 'up' ? [[-6.5, y0], [2.5, y0], [4, y0 + 1.5], [4, y1 - 1.5], [2.5, y1], [-2.8, y1], [-2.8, y1 - 2.2], [-6.5, y1 - 2.2], [-6.5, y0]] : [[-6.5, y0 + 2.2], [-2.8, y0 + 2.2], [-2.8, y0], [2.5, y0], [4, y0 + 1.5], [4, y1 - 1.5], [2.5, y1], [-6.5, y1], [-6.5, y0 + 2.2]], { cap: false });
  m.part('Bands', { zh: '腰圈與上框', step: 'form', tech: '線腳', explode: [0, 20, -60] }, mesh(merge(band(D.waist.y0 + 0.1, D.waist.y1, 'up'), band(D.crown.y0, D.crown.y1, 'down')), red),
    mesh(merge(...[D.waist.y0 + 8, D.crown.y0 + 7].map((y) => K.sweep(rr(-B.w / 2 - 4.1, B.w / 2 + 4.1, B.z0 - 4.1, B.z1 + 4.1, B.r + 4, 8).map(([x, z]) => [x, y, z]), { r: 1.1, closed: true, raw: true, ring: 6 }))), chrome));
  const panelHoles = [rr(-O.w / 2, O.w / 2, O.y0, 156, 4), K.circlePts(8.4, 24, 0, Y.y), K.circlePts(14.6, 28, 0, Y.y + C.seat), rr(48, 76, 174, 203, 4), rr(D.cup.x - 13, D.cup.x + 13, 101, 129, 4)];
  m.part('Panel', { zh: '前面板', step: 'form', tech: '擠出（孔都是真的）', explode: [0, 0, 90] }, mesh(plateZ(rr(-D.panel, D.panel, 80.4, 287.8, 5), 106, 110, { holes: panelHoles, bevel: 0.6 }), cream), ...screws([[-98, 90, 110.2], [98, 90, 110.2], [-98, 158, 110.2], [98, 158, 110.2]]));
  m.part('SideStickers', { zh: '側面貼紙', step: 'detail', tech: '畫布貼圖', explode: [0, 0, -150] }, [-1, 1].map((s) => { const g = K.flat(K.circlePts(76, n(64, 24))), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 152 + 0.5, p.getY(i) / 152 + 0.5); return mesh(xf(g, { r: [0, s * 90, 0], p: [s * 130.25, 184, -48] }), print(art.sideSticker())); }));
  const vents = range(7, (i) => xf(K.box(70, 3.4, 1), { p: [0, 212 + i * 9, B.z0 - 0.1] })), label = xf(K.box(96, 48, 0.8), { p: [0, 160, B.z0 - 0.5], r: [0, 180, 0] });
  m.part('Back', { zh: '散熱孔與銘牌', step: 'detail', tech: '畫布貼圖', explode: [0, 0, -190] }, mesh(merge(...vents), dark), mesh(label, print(art.backLabel())));

  // ---------------------------------------------------------------- 4. clear hood, card, bin
  const hood = slab(wallPath({ x: H.w / 2, z0: H.back - 60, z1: H.z1, r: H.r, t: H.t, open: 'back', at: H.back, seg: n(10, 4) }), H.y0, H.y1);
  m.part('Hood', { zh: '透明罩', step: 'form', tech: '擠出：一片折彎的壓克力', explode: [0, 60, 210] }, mesh(hood, acrylic));
  const card = xf(K.box(D.card.w, D.card.h, 0.9), { p: [0, D.card.y, D.card.z + 0.5] });
  m.part('Card', { zh: '台紙', step: 'detail', tech: '畫布貼圖', explode: [0, 70, 300] }, mesh(card, print(art.displayCard(), { roughness: 0.5, clearcoat: 0.2 })), mesh(merge(...[-70, 70].flatMap((x) => [xf(K.box(16, 9, 2.6, 0.8, 2), { p: [x, D.card.y + D.card.h / 2, D.card.z + 0.4] })])), chrome));
  const edge = (a) => reach(D, Math.sin(a), Math.cos(a)) - 0.2, angles = range(n(120, 48), (i, k) => TAU * i / k);
  const funnel = (d) => [[92.2, 260], [92.2, W.y1], [0, P.edge]].map(([r, y], k) => angles.map((a) => { const R = k === 2 ? edge(a) : r + d; return [Math.sin(a) * R, y - (k ? d : 0), W.z + Math.cos(a) * R]; }));
  const top = funnel(0), under = funnel(2.2), strip = (a, b) => K.grid([a, b], { closeV: true });
  m.part('Funnel', { zh: '集蛋漏斗', step: 'form', tech: '放樣：圓口接方框', explode: [0, 70, 0] }, mesh(K.orient(merge(strip(top[2], top[1]), strip(top[1], top[0]), strip(top[0], under[0]), strip(under[0], under[1]), strip(under[1], under[2]), strip(under[2], top[2]))), white), mesh(xf(K.box(P.x * 2, 232, 3), { p: [0, 390, P.z0 - 1.7] }), white));
  m.part('Deck', { zh: '滑板（出口孔在後）', tech: '擠出（孔都是真的）', explode: [0, -4, 0] }, mesh(slab(rr(-125.7, 125.7, B.z0 + 4.3, 105.6, 17), D.deck.y0, D.deck.y1, { holes: [K.circlePts(D.deck.hole, n(48, 20), 0, W.z - W.at), rr(-23, 23, 40, 58, 2), K.circlePts(6.3, 20, 0, W.z)], bevel: 0.5, bevelSeg: 1 }), zinc));

  // ---------------------------------------------------------------- 5. the wheel, its axle, the tunnel over the outlet
  const module = W.pitch * 2 / W.teeth, pitchY = Y.y + W.pinion * module / 2, root = pitchY + 1.25 * module;
  const pockets = range(W.pockets, (k) => { const a = Math.PI + TAU * k / W.pockets; return K.circlePts(W.hole, n(40, 16), Math.sin(a) * W.at, Math.cos(a) * W.at); });
  const wheel = m.part('Wheel', { zh: '五格轉盤與面齒輪', step: 'form', tech: '擠出＋陣列', at: [0, 0, W.z], explode: [0, 34, 0] },
    mesh(merge(slab(K.circlePts(W.r, n(96, 32)), root, W.y1, { holes: [...pockets, K.circlePts(6.3, 20)], bevel: W.chamfer, bevelSeg: 3 }), faceTeeth(W.teeth, module, 78.4, 89.6, pitchY, root), xf(K.lathe([[6.3, 0], [18, 0], [19, 1], [19, root - W.y0 - 0.1], [6.3, root - W.y0 - 0.1], [6.3, 0]], { seg: n(40, 16) }), { p: [0, W.y0, 0] })), white),
    mesh(merge(K.lathe([[6.3, W.y1 - 0.1], [21, W.y1 - 0.1], [21.4, W.y1 + 2], [20, W.y1 + 8], [15.6, W.y1 + 17], [11, W.y1 + 25], [8, W.y1 + 29], [4, W.y1 + 31], [0, W.y1 + 31.4]], { seg: n(48, 18) }), ...range(3, (i) => K.sweep(range(8, (j) => { const t = j / 7, a = TAU * i / 3 + t * 1.5, r = lerp(20.4, 8.6, t); return [Math.sin(a) * r, W.y1 + 2 + t * 26, Math.cos(a) * r]; }), { r: (t) => 1.7 - t * 0.7, seg: n(20, 8), ring: 8 }))), yellow));
  m.part('Axle', { zh: '轉盤軸與軸座', tech: '車削', whole: true, explode: [0, -60, 0] }, mesh(xf(K.lathe([[0, 204], [5, 204], [6, 205], [6, W.y1 + 20], [0, W.y1 + 20]], { seg: 24 }), { p: [0, 0, W.z] }), steel), mesh(xf(K.lathe([[6.2, 212], [11, 212], [12, 213], [12, 230], [20, 233], [20, 235.8], [6.2, 235.8], [6.2, 212]], { seg: n(32, 14) }), { p: [0, 0, W.z] }), cast), mesh(xf(K.cyl(10, 5, { seg: 6 }), { p: [0, 206.5, W.z] }), steel));
  const arch = (u, v) => { const a = Math.PI + (u - 0.5) * 80 * RAD, q = (22.6 + v * 134.8) * RAD, r = W.at + 30 * Math.cos(q); return [Math.sin(a) * r, 265 + 30 * Math.sin(q), W.z + Math.cos(a) * r]; };
  const lipOf = (u) => K.sweep(range(16, (j) => arch(u, j / 15).map((c, k) => (k === 1 ? c - 1 : c))), { r: 1.7, seg: n(22, 10), ring: 6 });
  m.part('Tunnel', { zh: '隧道蓋（只讓一顆過）', step: 'form', tech: '帶厚度的面', explode: [0, 96, -40] }, mesh(K.shell(arch, n(22, 10), n(18, 8), 1.7, { flip: false }), cast), mesh(merge(lipOf(0), lipOf(1)), black), mesh(merge(xf(K.box(30, 26, 1.8), { p: [0, 296, P.z0 + 1.2] }), xf(K.box(30, 1.8, 24), { p: [0, 290, P.z0 + 12] })), cast), ...screws([[-9, 303, P.z0 + 2.4], [9, 303, P.z0 + 2.4]]));

  // ---------------------------------------------------------------- 6. knob, shaft, ratchet, coin drum: one rigid assembly that turns about the front axis
  const pivot = [0, Y.y, 0], dialOut = range(n(144, 48), (i, k) => { const a = TAU * i / k; return [Math.cos(a) * (Y.r - 1 + 1 * Math.abs(Math.cos(a * 12)) ** 0.6), Math.sin(a) * (Y.r - 1 + 1 * Math.abs(Math.cos(a * 12)) ** 0.6)]; });
  const barAt = (z, a, b, e = 3.4) => K.superellipse(a, b, e, n(40, 16)).map(([x, y]) => [x, y, z]);
  const knob = m.part('Knob', { zh: '旋鈕', step: 'form', tech: '擠出＋放樣的指柄', at: pivot, explode: [0, 0, 330] },
    mesh(merge(K.extrude(dialOut, 11, { bevel: 2.2, bevelSeg: 3 }).translate(0, 0, Y.z0 + 7), K.lathe([[0, 0], [33, 0], [31, 2.4], [22, 3.6], [0, 4]], { seg: n(56, 20) }).rotateX(Math.PI / 2).translate(0, 0, Y.z0 + 12.2), K.loft([barAt(Y.z0 + 11, 37, 14.5, 2.8), barAt(Y.z0 + 15.5, 36.4, 10.6), barAt(Y.z0 + 24, 35.8, 8.8), barAt(Y.z0 + 34, 35.4, 8.6), barAt(Y.z0 + 39.5, 34, 7.7), barAt(Y.z1 - 0.3, 31.4, 5.4), barAt(Y.z1, 28, 3)], { n: n(26, 10) })), yellow),
    mesh(K.torus(Y.r + 1.2, 1.5, { seg: n(80, 24), ring: 8 }).translate(0, 0, Y.z0 + 1.7), chrome), mesh(K.box(46, 1.9, 0.6, 0.25, 1).translate(0, 0, Y.z1 + 0.1), cream), mesh(xf(K.cyl(2.1, 0.8, { seg: 16 }), { r: [90, 0, 0], p: [0, 0, 0] }).translate(28.4, 0, Y.z1 - 0.7), red));
  const shaft = m.part('Shaft', { zh: '主軸、小齒輪、棘輪', tech: '擠出：漸開線齒形', at: pivot, whole: true, explode: [0, 0, 170] },
    mesh(xf(K.lathe([[0, 28], [4.2, 28], [5, 29], [5, 126], [8, 126], [8, Y.z0 + 2], [0, Y.z0 + 2]], { seg: n(28, 12) }), { r: [90, 0, 0] }), steel), mesh(K.extrude(gearOutline(W.pinion, module), 11, { bevel: 0.4, bevelSeg: 1, holes: [K.circlePts(5.05, 20)] }).translate(0, 0, W.z + W.pitch), yellow),
    mesh(K.extrude(ratchetOutline(12, 19, 24, 135), 8, { bevel: 0.3, bevelSeg: 1, holes: [K.circlePts(5.05, 20)] }).translate(0, 0, 82), cast));
  // coin drum: the pocket fits one coin; its trailing corner is cut back so that a seated coin can lift the feeler over it
  const seat = C.r + 0.7, a0 = Math.asin(seat / C.drum);
  const drumOut = [...range(24, (i) => { const q = Math.PI / 2 - a0 - i / 23 * (Math.PI / 2 - a0 - 4 * RAD); return [C.drum * Math.cos(q), C.drum * Math.sin(q)]; }), [C.drum - 3, 2.2], [C.drum - 3, -2.2], ...range(60, (i) => { const q = -4 * RAD - i / 59 * (TAU - Math.PI / 2 - a0 - 4 * RAD); return [C.drum * Math.cos(q), C.drum * Math.sin(q)]; }), ...range(15, (i) => { const q = Math.PI + i / 14 * Math.PI; return [seat * Math.cos(q), C.seat + seat * Math.sin(q)]; })].reverse();
  const drum = m.part('CoinDrum', { zh: '投幣轉鼓', tech: '擠出', at: pivot, explode: [0, 0, 210] }, mesh(K.extrude(drumOut, 8, { bevel: 0.4, bevelSeg: 1, holes: [K.circlePts(5.1, 20)] }).translate(0, 0, C.z), white));
  const hanger = (z0, z1) => plateZ(K.roundPoly([[-15, 235.8], [-15, 224], [-9, 214], [9, 214], [15, 224], [15, 235.8]], 4), z0, z1, { holes: [K.circlePts(5.15, 20, 0, Y.y)] });
  m.part('Bearings', { zh: '軸承架', tech: '擠出', explode: [0, -70, 90] }, mesh(merge(hanger(31, 37), hanger(94, 100), plateZ([[-42, 235.8], [-42, 215], [-26, 215], [-26, 235.8]], 87.4, 90.4)), cast), mesh(xf(K.cyl(2.6, 16, { seg: 14 }), { p: [-34, 222, 76], r: [90, 0, 0] }), steel), mesh(K.sweep(range(40, (i) => { const a = i / 39 * TAU * 4; return [-34 + 4 * Math.cos(a), 222 + 4 * Math.sin(a), 74.6 + i * 0.05]; }), { r: 0.5, raw: true, ring: 5 }), steel));
  const pawlAt = [-34, 222], tip = [-19.4 * Math.SQRT1_2, Y.y + 19.4 * Math.SQRT1_2], pd = [tip[0] - pawlAt[0], tip[1] - pawlAt[1]], pl = Math.hypot(...pd), pu = pd.map((v) => v / pl);
  const pawl = m.part('Pawl', { zh: '棘爪', tech: '擠出', at: [...pawlAt, 0], explode: [-60, -40, 120] }, mesh(K.extrude([[-4, -3], [0, -5], [pl * 0.6, -3.4], [pl - 0.3, -1.6], [pl - 0.2, 1.2], [pl * 0.5, 4.2], [0, 5], [-4, 3]].map(([a, b]) => [a * pu[0] - b * pu[1], a * pu[1] + b * pu[0]]), 6, { bevel: 0.4, bevelSeg: 1, holes: [K.circlePts(2.7, 14)] }).translate(0, 0, 82), brass));

  // ---------------------------------------------------------------- 7. coin unit: cast box, track, window, feeler, return button
  const unitOut = [[C.slot + 21.4, U.y1], [U.x, U.y1], [U.x, U.y0], [-U.x, U.y0], [-U.x, U.y1], [C.slot - 21.4, U.y1]], round = (p, d) => K.roundPoly(p, [0, d, d, d, d, 0], 6), innerOut = [[C.slot + 21.4, U.y1 - 4], [U.x - 4, U.y1 - 4], [U.x - 4, U.y0 + 4], [-U.x + 4, U.y0 + 4], [-U.x + 4, U.y1 - 4], [C.slot - 21.4, U.y1 - 4]];
  const backHoles = [K.circlePts(8.4, 24, 0, Y.y), K.circlePts(14.6, 28, 0, Y.y + C.seat), rr(48, 76, 174, 203, 4)], windowOut = K.roundPoly(D.window, 3.5, 4);
  const rail = C.track, rl = Math.hypot(rail[1][0] - rail[0][0], rail[1][1] - rail[0][1]), rn = [(rail[1][1] - rail[0][1]) / rl * -2.6, -(rail[1][0] - rail[0][0]) / rl * 2.6];
  const shroud = (a, b) => [...range(12, (i) => { const q = (90 - lerp(a, b, i / 11)) * RAD; return [37.6 * Math.cos(q), Y.y + 37.6 * Math.sin(q)]; }), ...range(12, (i) => { const q = (90 - lerp(b, a, i / 11)) * RAD; return [41 * Math.cos(q), Y.y + 41 * Math.sin(q)]; })];
  m.part('CoinUnit', { zh: '投幣機構外盒', step: 'form', tech: '擠出（內部是空的）', explode: [0, 0, 180] }, mesh(merge(plateZ(rr(-U.x + 0.5, U.x - 0.5, U.y0 + 0.5, 287.6, 6), 110.2, 114.2, { holes: backHoles }), plateZ([...round(unitOut, 14), ...round(innerOut, 10).reverse()], 114.3, 129)), cast),
    mesh(merge(plateZ([...rail, [rail[1][0] + rn[0], rail[1][1] + rn[1]], [rail[0][0] + rn[0], rail[0][1] + rn[1]]], 116.6, 125.4), plateZ([[-86.5, 268], [-84, 268], [-84, 296], [-86.5, 296]], 116.6, 125.4)), yellow), mesh(merge(plateZ(shroud(26, 82), 116.6, 125.4), plateZ(shroud(98, 126), 116.6, 125.4), plateZ([[-4, 184], [46, 174], [46, 171.6], [-4, 181.6]], 114.4, 126)), steel));
  const FLAG = { x: [18, 45], y: 284.6, lift: 6 }; // little sign behind the cover: red without a coin, green with one
  m.part('CoinCover', { zh: '投幣機構面板', step: 'form', tech: '擠出＋斜邊', explode: [0, 0, 250] }, mesh(plateZ(rr(-U.x, U.x, U.y0, U.y1, 14, 6), 129.1, U.z1, { bevel: 1.4, bevelSeg: 3, holes: [windowOut, K.circlePts(8.3, 28, 0, Y.y), K.circlePts(8.1, 24, 64, 279), rr(...FLAG.x, FLAG.y - 2.8, FLAG.y + 2.8, 1)] }), plate), mesh(plateZ(K.roundPoly(D.window.map(([x, y]) => [x + (x < -30 ? 0.3 : -0.3), y + (y > 280 ? -0.3 : 0.3)]), 3, 4), 129.6, 131.4), acrylic), ...screws([[-86, 176, U.z1], [86, 176, U.z1], [86, 292, U.z1]]));
  m.part('CoinSlot', { zh: '投幣口', tech: '擠出（槽是真的）', explode: [-40, 60, 250] }, mesh(slab(rr(C.slot - 21, C.slot + 21, 114.7, 128.8, 2.5), U.y1 - 3.9, 312, { holes: [rr(C.slot - 14.4, C.slot + 14.4, C.z - 1.9, C.z + 1.9, 0.8, 2)], bevel: 0.9 }), yellow), mesh(slab(rr(C.slot - 18, C.slot + 18, 116.6, 125.4, 1.6), 311.7, 313, { holes: [rr(C.slot - 14.2, C.slot + 14.2, C.z - 1.7, C.z + 1.7, 0.7, 2)], bevel: 0.4 }), chrome));
  const ringPrint = K.flat(K.circlePts(49.4, n(72, 28)), [K.circlePts(30, n(48, 20))]); { const p = ringPrint.attributes.position, u = ringPrint.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 98.8 + 0.5, p.getY(i) / 98.8 + 0.5); }
  m.part('KnobRing', { zh: '旋鈕座（箭頭圈）', step: 'detail', tech: '畫布貼圖', explode: [0, 0, 285] }, mesh(xf(K.cyl(49.4, 0.9, { seg: n(72, 28) }), { r: [90, 0, 0], p: [0, Y.y, U.z1] }), cream), mesh(ringPrint.translate(0, Y.y, U.z1 + 1), print(art.dialRing())));
  const plaque = (w, h, x, y, map) => [mesh(xf(K.box(w + 3, h + 3, 1.4, 0.6, 2), { p: [x, y, U.z1 + 0.6] }), zinc), mesh(K.xf(new K.THREE.PlaneGeometry(w, h), { p: [x, y, U.z1 + 1.4] }), print(map))];
  m.part('Plates', { zh: '價格牌與步驟牌', step: 'detail', tech: '畫布貼圖', explode: [0, 0, 290] }, ...plaque(35, 62.6, 68, 222, art.pricePlate()), ...plaque(36, 58, -68, 219, art.stepPlate()));
  // feeler: its finger rests on the coin, its tooth drops into a notch of the drum when there is none
  const levAt = [47, 214], feeler = m.part('Feeler', { zh: '擋桿（沒有硬幣就卡住）', tech: '擠出', at: [...levAt, 0], explode: [70, 30, 220] }, mesh(merge(K.extrude([[-4, -4], [4, -4], [5, 3], [-2, 18], [-9, 30], [-31, 44], [-39, 45], [-39, 41], [-32, 39], [-14, 26], [-9, 17], [-14.6, 16.4], [-14.6, 11.6], [-6, 11]], 2, { bevel: 0.3, bevelSeg: 1, holes: [K.circlePts(2.2, 14)] }).translate(0, 0, 127.6), xf(K.box(3.4, 4, 9), { p: [-37.4, 41.8, 122.6] }), xf(K.box(4, 3.6, 8), { p: [-13.6, 14, 122.8] })), brass), mesh(xf(K.cyl(2.1, 14, { seg: 12 }), { p: [0, 0, 114.4], r: [90, 0, 0] }), steel));
  const flag = m.part('Flag', { zh: '指示牌（請投幣／可以轉）', step: 'detail', tech: '畫布貼圖', explode: [40, 60, 230], note: '坐在擋桿上：硬幣把擋桿頂起來，牌子就跟著升一格' }, mesh(plateZ([[FLAG.x[0] - 1, FLAG.y + 3.4], [FLAG.x[1] + 1, FLAG.y + 3.4], [FLAG.x[1] + 1, FLAG.y - 9.2], [16, FLAG.y - 9.2], [16, 259], [11, 259], [11, FLAG.y - 4], [FLAG.x[0] - 1, FLAG.y - 4]].reverse(), 128.62, 128.95), white),
    mesh(xf(new K.THREE.PlaneGeometry(28, 12), { p: [31.5, FLAG.y - 3, 129] }), print(art.flagSign())));
  const button = m.part('ReturnButton', { zh: '退幣鈕與推桿', tech: '車削＋擠出', explode: [50, 40, 300] }, mesh(xf(K.lathe([[0, 125.5], [7.6, 125.5], [7.6, 138.6], [7, 139.8], [5, 140.6], [0, 140.2]], { seg: n(32, 14) }), { r: [90, 0, 0], p: [64, 279, 0] }), red), mesh(plateZ([[66, 276.5], [66, 271], [6, 271], [4, 257], [-4, 257], [-6, 276.5]], 126.6, 128.4), steel));
  m.part('ButtonRing', { zh: '退幣鈕座', step: 'detail', tech: '車削', explode: [50, 40, 262] }, mesh(xf(K.lathe([[8.1, 0], [12, 0], [12, 1.4], [10.8, 2.8], [8.7, 2.8], [8.1, 2.2], [8.1, 0]], { seg: n(36, 16) }), { r: [90, 0, 0], p: [64, 279, U.z1] }), zinc));
  // behind the panel: the channel for returned coins, and the cup
  m.part('ReturnCup', { zh: '退幣槽與退幣杯', tech: '擠出', explode: [-120, -10, 130] }, mesh(merge(plateZ([[17, 241], [17, 238.6], [-60, 220], [-62, 222.4]], 95.4, 105.6), plateZ([[-96, 240], [-62, 240], [-62, 226], [17, 245], [17, 258], [-62, 262], [-96, 262]], 93.6, 95.2), plateZ([[-97, 262], [-94.6, 262], [-94.6, 98], [-97, 98]], 93.6, 105.6), plateZ([[-63.4, 218], [-61, 218], [-61, 98], [-63.4, 98]], 93.6, 105.6), plateZ([[-94.6, 262], [-63.4, 218], [-63.4, 98], [-94.6, 98]], 93.6, 95.2)), zinc),
    mesh(merge(plateZ(rr(D.cup.x - 19, D.cup.x + 19, D.cup.y0, D.cup.y1, 8), 110.2, 113.4, { bevel: 0.9, holes: [rr(D.cup.x - 12.8, D.cup.x + 12.8, 101.2, 128.8, 4)] }), xf(K.box(27, 1.8, 26, 0.5, 1), { p: [D.cup.x, 100.2, 106.4], r: [-6, 0, 0] }), xf(K.box(27, 5.4, 1.8, 0.7, 2), { p: [D.cup.x, 101.6, 118.8] })), chrome));

  // ---------------------------------------------------------------- 8. way out: chute, frame, flap
  const line = D.chute.floor, off = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] + (b[1] - a[1]) / l * 2.2, p[1] - (b[0] - a[0]) / l * 2.2]; }), sideWall = [...line, [104, 87], [104, 150], [-52, 216], [-52, 235.7], [-117, 235.7]].filter(([z], i, l) => i < line.length - 1 || i >= line.length);
  m.part('Chute', { zh: '滑道', step: 'form', tech: '擠出', explode: [0, -90, 0] }, mesh(merge(plateX([...line, ...off.reverse()], -31.8, 31.8), plateX(sideWall, 29.8, 31.8), plateX(sideWall, -31.8, -29.8)), white));
  m.part('OutletFrame', { zh: '取物口框', tech: '擠出＋斜邊', explode: [0, -10, 130] }, mesh(plateZ(rr(-O.w / 2 - 7, O.w / 2 + 7, 82.4, 163, 9), 110.2, 117, { bevel: 2, bevelSeg: 3, holes: [rr(-O.w / 2, O.w / 2, O.y0, O.y1 + 1, 5)] }), red), mesh(xf(K.cyl(1.7, 83, { seg: 12 }), { r: [0, 0, 90], p: [41.5, O.hinge, 108] }), steel));
  const flapG = merge(xf(K.box(81, 58, 2.2, 0.8, 2), { p: [0, -35, 0] }), ...[-28, 0, 28].map((x) => xf(K.cyl(3.4, 16, { seg: 16 }), { r: [0, 0, 90], p: [x + 8, 0, 0] })), xf(K.box(81, 4, 2.2, 0.8, 2), { p: [0, -5, 0] })), flap = m.part('Flap', { zh: '取物口活板', step: 'form', tech: '擠出', at: [0, O.hinge, 108], explode: [0, -30, 190] }, mesh(flapG, smoke), mesh(merge(xf(K.box(52, 3, 3, 1.2, 2), { p: [0, -57, 1.7] }), xf(K.box(52, 1.6, 1.6, 0.6, 1), { p: [0, -51, 1.5] })), cream));

  // ---------------------------------------------------------------- 9. lid, lock, key
  const lidAt = [0, D.lid.y0 - 0.5, B.z0 - 3], shift = (g) => g.translate(-lidAt[0], -lidAt[1], -lidAt[2]);
  const lid = m.part('Lid', { zh: '上蓋', step: 'form', tech: '線腳：剖面收到中心', at: lidAt, explode: [0, 150, 0] });
  const domeOut = [[0, 527], [0, 550], [0.8, 556], [3, 561.6], [6.6, 565.6], [12, 568.6], [18, 570.4], [25, 571.5], [26, 570.7], [28.6, 570.9], [29.6, 572.1], [48, 574.6], [80, 577.2], [110, 577.9], [130, 578]], domeIn = [[130, 574], [80, 573], [40, 569.6], [16, 565.6], [8, 562], [4, 552], [4, 527]];
  lid.add(mesh(shift(softBox(B.w / 2, (B.z1 - B.z0) / 2, B.r, cz, [...domeIn, ...domeOut], { seg: n(7, 3) })), red), mesh(shift(xf(K.lathe([[9.8, 106.2], [9.8, 110], [12.4, 110], [12.4, 112.4], [11, 113.8], [8.2, 113.8], [7.9, 113], [7.9, 98], [9.8, 98], [9.8, 106]], { seg: n(36, 16) }), { r: [90, 0, 0], p: [0, 543, 0] })), chrome));
  const key = m.part('Key', { zh: '鎖芯與鑰匙', tech: '車削＋擠出', at: [0, 543, 0], explode: [0, 150, 90] }); // rides on the lid: see place()
  const bow = K.extrude(K.roundPoly([[-3, 0], [-3, 6], [-9.6, 9], [-10, 22], [-5, 27], [5, 27], [10, 22], [9.6, 9], [3, 6], [3, 0]], 3, 3), 2.2, { bevel: 0.5, bevelSeg: 1, holes: [K.circlePts(2.6, 14, 0, 21)] });
  key.add(mesh(xf(K.lathe([[0, 97], [7.7, 97], [7.7, 113.4], [7.2, 114], [0, 114]], { seg: n(28, 12) }), { r: [90, 0, 0] }), brass), mesh(K.xf(bow, { r: [90, 0, 90], p: [0, 0, 118] }), steel), mesh(xf(K.box(1.9, 6, 6), { p: [0, 0, 116.4] }), steel), mesh(plateZ(K.roundPoly([[-6, 6], [6, 6], [5, -26], [-5, -26]], 3), 94.6, 97), steel)); // the tongue reaches down behind the frame
  const tag = xf(K.extrude(K.roundPoly([[-3, 0], [3, 0], [8, -7], [8, -25], [-8, -25], [-8, -7]], 2, 3), 1.6, { bevel: 0.3, bevelSeg: 1, holes: [K.circlePts(1.6, 12, 0, -4.4)] }), { r: [0, 90, 0], p: [0, -6.4, 139] });
  const tagG = m.part('KeyTag', { zh: '鑰匙牌', step: 'detail', tech: '擠出', at: [0, 543, 0], explode: [0, 150, 90] }); tagG.add(mesh(tag, yellow), mesh(xf(K.torus(5.6, 0.55, { seg: 28, ring: 6 }), { p: [0, -4.4, 139] }), chrome));
  m.part('Hinges', { zh: '上蓋鉸鏈', step: 'detail', tech: '車削', explode: [0, 60, -120] }, mesh(merge(...[-80, 80].map((x) => xf(K.cyl(4, 36, { seg: n(18, 8), bevel: 0.6 }), { r: [0, 0, 90], p: [x + 18, lidAt[1], lidAt[2] - 1.6] }))), zinc));

  // ---------------------------------------------------------------- 10. coins on the ledge
  const coinG = coin(C.r, C.t, n), rand = K.rng(12), coinHome = C.stack.flatMap(([x, z, k]) => range(k, (i) => ({ p: new Vector3(x + rand.range(-0.9, 0.9), S.y1 + C.t * (i + 0.5) + 0.02 * i, z + rand.range(-0.9, 0.9)), q: deg(-90, 0, rand() * 360) }))).reverse();
  coinHome.unshift(...coinHome.splice(3)); // the taller pile is used first
  const coinPart = m.part('Coins', { zh: '硬幣', tech: '車削＋擠出', explode: [90, 20, 110] }), coins = coinHome.map((h) => { const g = mesh(coinG, brass); g.position.copy(h.p); g.quaternion.copy(h.q); coinPart.add(g); return g; });

  // ---------------------------------------------------------------- 11. capsules: simulated heap, toys inside
  let sim; for (const seed of [8, 9, 10, 11, 7, 21, 22, 23]) { sim = simulate(D, { runs: RUNS, seed }); if (sim.runs.every((r) => r.fell >= 0)) break; } // rounding differs a little between browsers: take the first heap that delivers every time
  const tints = ['#d4311f', '#f2ae17', '#2b78c8', '#2d9f69', '#ee82a8', '#8561c5', '#f07a2c', '#28a7ad'].map((c) => mat.plastic(c, { roughness: 0.3, clearcoat: 0.5 })), tops = ['#eef7f9', '#d8ecfa', '#fbe3ea', '#fdf0cf'].map((c, i) => mat.pane(c, { opacity: i ? 0.27 : 0.2, side: K.THREE.FrontSide, ior: 1.9, clearcoat: 1, clearcoatRoughness: 0.05 }));
  const pvc = mat.plastic('#ffffff', { vertexColors: true, roughness: 0.46, clearcoat: 0.25 }), gloss = mat.plastic('#ffffff', { vertexColors: true, roughness: 0.14, clearcoat: 1 }), bubble = mat.pane('#e8f4fa', { opacity: 0.2, side: K.THREE.FrontSide, ior: 1.9 });
  const far = shells(Q, n(20, 12)), near = shells(Q, n(36, 20)), toysFar = makeToys(false), toysNear = makeToys(detail > 0.7), prizeOf = new Map(sim.runs.map((r, k) => [r.fell, k])), r2 = K.rng(31), heap = m.part('Capsules', { zh: '扭蛋（裡面都有東西）', step: 'form', tech: '車削＋距離場', explode: [0, 210, 0], note: '堆疊與掉落由 physics.js 先算好：54 顆球、摩擦、壁面接觸' });
  const figure = (t) => [t.pvc && mesh(t.pvc, pvc), t.gloss && mesh(t.gloss, gloss), t.clear && mesh(t.clear, bubble)].filter(Boolean), bag = [];
  const sheetTex = art.leaflets(), paper = mat.paint('#ffffff', { map: sheetTex, roughness: 0.8, side: K.THREE.DoubleSide }), fold = (i, k) => { const g = new K.THREE.PlaneGeometry(14, 20), u = g.attributes.uv; for (let j = 0; j < 4; j++) u.setXY(j, ((i % 2) + (k + u.getX(j)) / 3) / 2, 1 - (Math.floor(i / 2) + 1 - u.getY(j)) / 3); return g; };
  for (let i = 0; i < sim.N; i++) {
    const prize = prizeOf.get(i), o = i * 7, s = sim.start, q0 = new Quaternion(s[o + 3], s[o + 4], s[o + 5], s[o + 6]).invert(), face = new Vector3(r2.range(-0.75, 0.75), r2.range(0.25, 1), r2.range(0.05, 0.8)).normalize(), ahead = new Vector3(r2.range(-0.5, 0.5), 0.15, 1).addScaledVector(face, -(face.z + 0.15 * face.y)); ahead.addScaledVector(face, -ahead.dot(face)).normalize();
    const look = new Quaternion().setFromRotationMatrix(new K.THREE.Matrix4().makeBasis(face.clone().cross(ahead), face, ahead)), e = { i, prize, turn: q0.multiply(look) }; // a ball looks the same however it lies: turn it so that the clear half shows and the figure looks out
    const parts = prize === undefined ? far : near, low = mesh(parts.low, tints[prize ?? Math.floor(r2() * 8)]), up = mesh(parts.up, tops[prize !== undefined || r2() < 0.55 ? 0 : 1 + Math.floor(r2() * 3)]), toy = K.group(figure(prize === undefined ? toysFar[(i * 5 + 1) % 6] : toysNear[prize]));
    if (prize === undefined) { e.g = K.group(low, up, toy); heap.add(e.g); }
    else { // these come out: the halves, the figure and the leaflet move alone
      const leaf = new K.THREE.Group(), wing = [-1, 1].map((d) => { const w = new K.THREE.Group(); w.position.x = d * 7; w.add(mesh(xf(fold(prize, d + 1), { p: [d * 7, 0, 0] }), paper)); leaf.add(w); return w; }); leaf.add(mesh(fold(prize, 1), paper)); Object.assign(e, { low, up, toy, leaf, wing, base: toysNear[prize].low }); heap.add(low, up, toy, leaf); bag[prize] = e;
    }
    e.name = `capsule_${i}`; (e.g ?? e.low).name = e.name; bag[100 + i] = e;
  }
  const all = bag.slice(100), pose7 = new Array(7), p1 = new Vector3(), q1 = new Quaternion(), LEAF = new Vector3(0, -19.6, 0);
  /** Puts a closed capsule somewhere: halves, toy and folded leaflet together. */
  function whole(e, p, q) {
    if (e.g) { e.g.position.copy(p); e.g.quaternion.copy(q); return; }
    for (const o of [e.low, e.up, e.toy]) { o.position.copy(p); o.quaternion.copy(q); o.scale.setScalar(1); } e.leaf.position.copy(LEAF).applyQuaternion(q).add(p); e.leaf.quaternion.copy(q).multiply(deg(-90, 0, 0)); e.leaf.scale.setScalar(0.92); e.wing[0].rotation.set(0, 3.05, 0); e.wing[1].rotation.set(0, -3.1, 0);
  }
  function heapAt(run, frame) { const t = sim.runs[run].table; for (const e of all) { if (e.prize !== undefined && e.prize <= run && !(e.prize === run && frame / HEAP_FPS < sim.runs[run].way.t0)) continue; sample(t, e.i, frame, pose7); whole(e, p1.set(pose7[0], pose7[1], pose7[2]), q1.set(pose7[3], pose7[4], pose7[5], pose7[6]).multiply(e.turn)); } }
  heapAt(0, 0);

  // ---------------------------------------------------------------- 12. how the pieces follow each other
  const state = { run: -1, t: 0, own: false, hold: false, over: true }, hold = (busy) => { state.over = !busy; state.own = state.hold = busy || state.hold; }, inside = () => state.run >= 0 && state.t > 0 && state.t < PERIOD - 1e-6, credit = (v) => v.Coin > 0.99;
  /** Everything on the shaft at an angle (degrees, clockwise seen from the front), plus wheel, pawl and feeler. */
  function train(angle, run = 0, finger = 0) {
    knob.rotation.z = shaft.rotation.z = drum.rotation.z = -angle * RAD; wheel.rotation.y = (run * 360 + angle) / W.pockets * RAD;
    const u = (((angle / 30) % 1) + 1) % 1; pawl.rotation.z = u * 0.185; const up = Math.max(finger, angle > 5 && angle < 355 ? 0.165 : 0); feeler.rotation.z = -up; flag.position.y = FLAG.lift * clamp(up / 0.165);
  }
  /** How far a coin at (x, y) lifts the finger of the feeler (radians). */
  const lift = (x, y) => { const d = Math.abs(9.6 - x); return d < C.r ? clamp((y + Math.sqrt(C.r * C.r - d * d) - 253.9) / 37, 0, 0.3) : 0; };
  const slope = Math.atan2(rail[0][1] - rail[1][1], rail[1][0] - rail[0][0]), railY = (x) => rail[1][1] + (rail[1][0] - x) * Math.tan(slope) + C.r / Math.cos(slope) + 0.1, SEAT = new Vector3(0, Y.y + C.seat - 0.6, C.z), v0 = new Vector3();
  const ROLL = -(rail[1][0] - C.slot) / C.r / RAD - 60, upright = (roll) => deg(0, 0, roll), arcMove = (o, a, b, qa, qb, k, h) => { const s = k * k * (3 - 2 * k); o.position.lerpVectors(a, b, s); o.position.y += h * 4 * s * (1 - s); o.quaternion.copy(qa).slerp(qb, smooth(0.1, 0.9, k)); };
  /** Coin i on its way in, s in 0..1 over 1.6 s: from the pile over the slot, down, along the track, into the pocket of the drum. */
  function coinIn(i, s) {
    const c = coins[i], t = s * 1.6, over = v0.set(C.slot, 329, C.z); let finger = 0;
    if (t < 0.62) { arcMove(c, coinHome[i].p, over, coinHome[i].q, upright(0), t / 0.62, 46); return 0; }
    const y0 = railY(C.slot), roll = (x) => -(x - C.slot) / C.r * 180 / Math.PI, xe = rail[1][0];
    if (t < 0.8) c.position.set(C.slot, lerp(329, y0, ((t - 0.62) / 0.18) ** 2), C.z), c.quaternion.copy(upright(0));
    else if (t < 1.22) { const x = lerp(C.slot, xe, ((t - 0.8) / 0.42) ** 1.7); c.position.set(x, railY(x), C.z); c.quaternion.copy(upright(roll(x))); }
    else { const u = clamp((t - 1.22) / 0.2), y = lerp(railY(xe), SEAT.y, u * u); c.position.set(lerp(xe, 0, Math.min(1, u * 1.25)), y, C.z); c.quaternion.copy(upright(roll(xe) - 60 * u)); finger = lift(c.position.x, y); }
    return finger;
  }
  /** The same coin sent back: pushed out of the pocket to the rear, down the channel, into the cup, and home. s in 0..1 over 2.4 s. */
  function coinBack(i, s) {
    const c = coins[i], t = s * 2.4, push = smooth(0, 0.18, t) * (1 - smooth(0.34, 0.6, t)); button.position.z = -8 * push; const cup = v0.set(D.cup.x, 102.9, 107); let z = C.z, finger = 0;
    if (t < 0.28) { z = C.z - 9 * smooth(0.02, 0.18, t) - 12 * smooth(0.17, 0.28, t); c.position.set(0, SEAT.y - 1.5 * smooth(0.18, 0.28, t), z); c.quaternion.copy(upright(ROLL)); finger = t < 0.16 ? lift(0, SEAT.y) : 0; }
    else if (t < 0.75) { const u = ((t - 0.28) / 0.47) ** 1.8, x = lerp(0, -74, u); c.position.set(x, x > -60 ? lerp(252.6, 236, clamp(x / -60)) : 236 - (x + 60) ** 2 * 0.06, 100); c.quaternion.copy(upright(ROLL - x / C.r / RAD)); }
    else if (t < 1.02) { const u = (t - 0.75) / 0.27; c.position.set(lerp(-74, D.cup.x, u), lerp(224, 112, u * u), 100); c.quaternion.copy(upright(ROLL + 326)); }
    else if (t < 1.5) { const u = smooth(1.02, 1.2, t); c.position.set(D.cup.x, lerp(112, cup.y, u) + 3 * Math.abs(Math.sin((t - 1.02) * 14)) * (1 - smooth(1.05, 1.4, t)), lerp(100, cup.z, u)); c.quaternion.copy(upright(ROLL + 326)).slerp(deg(-84, 0, 20), u); }
    else arcMove(c, cup, coinHome[i].p, deg(-84, 0, 20), coinHome[i].q, (t - 1.5) / 0.9, 70);
    return finger;
  }
  const cash = range(RUNS, (i) => ({ p: new Vector3(64 + [0, 15, -7, 20, 8, -4][i], 20 + i * 0.9, 74 - [0, 20, 34, 6, 46, 10][i]), q: deg(-90 + [0, 4, -5, 6, -4, 3][i], 0, i * 70) })), OUT = 138, tOut = START + whenAt(OUT / 360);
  /** The coin while the knob turns: carried round by the drum, let go at the lower right, over the ledge and down into the cash box. */
  function coinThrough(i, t, angle) {
    const c = coins[i]; if (t < tOut) { const a = angle * RAD, r = SEAT.y - Y.y; c.position.set(r * Math.sin(a), Y.y + r * Math.cos(a), C.z); c.quaternion.copy(upright(ROLL - angle)); return lift(c.position.x, c.position.y); }
    const s = t - tOut, r = SEAT.y - Y.y, a = OUT * RAD, x0 = r * Math.sin(a), y0 = Y.y + r * Math.cos(a), yl = (x) => 182.6 - x * 0.2 + C.r + 0.3;
    if (s < 0.12) { const u = s / 0.12; c.position.set(lerp(x0, 24, u), lerp(y0, yl(24), u * u), C.z); c.quaternion.copy(upright(ROLL - OUT)); }
    else if (s < 0.42) { const u = ((s - 0.12) / 0.3) ** 1.5, x = lerp(24, 62, u); c.position.set(x, yl(x), lerp(C.z, 98, smooth(0.6, 1, u))); c.quaternion.copy(upright(ROLL - OUT - (x - 24) / C.r / RAD)); }
    else { const u = clamp((s - 0.42) / 0.36), e = cash[i]; c.position.set(lerp(62, e.p.x, smooth(0.5, 1, u)), lerp(yl(62), e.p.y, u * u), lerp(98, e.p.z, smooth(0.55, 1, u))); c.quaternion.copy(upright(ROLL - OUT - 167)).slerp(e.q, smooth(0.5, 1, u)); }
    return 0;
  }

  // ---------------------------------------------------------------- 13. from the tray to the open capsule, and into the collection
  const LIFT = 4.35, OPEN = 5.25, SPLIT = 5.95, SHOW = new Vector3(0, 168, 262), STAGE = new Vector3(0, T.y, 152), DOME = near.top, BOWL = new Vector3(-90, S.y1 + 0.1, 166), CARD = new Vector3(76, S.y1 + 10.1, 184), flip = deg(180, 0, 0), id = deg(0, 0, 0);
  const row = (r) => new Vector3(-135 + r * 54, 0, 250), spare = (r) => new Vector3(-196, r * 3.6, 120), soft3 = (a, b, k, h, o) => { const s = k * k * (3 - 2 * k); o.lerpVectors(a, b, s); o.y += h * 4 * s * (1 - s); return o; }, drop = (u) => (u < 0.62 ? 1 - (u / 0.62) ** 2 : u < 0.85 ? 0.1 * (1 - ((u - 0.735) / 0.115) ** 2) : 0.02 * Math.sin((1 - u) / 0.15 * Math.PI));
  function opened(e, t) { // t in seconds of the whole run, from LIFT on
    const w = sim.runs[e.prize].way.path, end = w[w.length - 1], a = p1.set(end[0], end[1], end[2]), qa = q1.set(end[3], end[4], end[5], end[6]).multiply(e.turn), pos = new Vector3();
    if (t < SPLIT) { // up to the viewer, upright, then the halves turn against each other
      const k = clamp((t - LIFT) / (OPEN - LIFT)), q = qa.clone().slerp(id, smooth(0.05, 0.95, k)); soft3(a, SHOW, k, 0, pos); pos.z += 34 * Math.sin(Math.PI * smooth(0, 1, k)) * (1 - k); whole(e, pos, q);
      const tw = smooth(OPEN + 0.05, SPLIT - 0.08, t), shake = Math.sin((t - OPEN) * 46) * 0.018 * smooth(OPEN, OPEN + 0.1, t) * (1 - smooth(SPLIT - 0.2, SPLIT, t)); e.up.quaternion.multiply(deg(0, tw * 46, shake * 50)); e.low.quaternion.multiply(deg(0, -tw * 30, shake * 50)); return;
    }
    const s = t - SPLIT, pop = 1 - (1 - clamp(s / 0.3)) ** 3; // the halves jump apart
    const u1 = clamp((s - 0.35) / 0.9), up0 = new Vector3(SHOW.x - 6, SHOW.y + 30, SHOW.z), ground = s > 0.35; if (!ground) e.up.position.lerpVectors(SHOW, up0, pop), e.up.quaternion.copy(deg(0, 46, 14 * pop)); else { soft3(up0, BOWL, u1, 14, e.up.position); e.up.quaternion.copy(deg(0, 46, 14)).slerp(deg(0, 120, 0), smooth(0, 0.8, u1)); e.up.position.y += 3 * Math.abs(Math.sin((s - 1.25) * 16)) * Math.exp(-(s - 1.25) * 7) * (s > 1.25); }
    const low0 = new Vector3(SHOW.x, SHOW.y - 16, SHOW.z), u2 = clamp((s - 0.5) / 0.85); if (s < 0.5) e.low.position.lerpVectors(SHOW, low0, pop), e.low.quaternion.copy(deg(0, -30, 0)); else { soft3(low0, STAGE, u2, 0, e.low.position); e.low.position.z += 16 * Math.sin(Math.PI * u2); e.low.quaternion.copy(deg(0, -30, 0)).slerp(flip, smooth(0, 0.75, u2)); }
    // the figure waits in the air, turns once, and comes down on the dome of the coloured half
    const high = new Vector3(SHOW.x, SHOW.y + 6, SHOW.z), land = new Vector3(STAGE.x, STAGE.y + DOME - e.base, STAGE.z), u3 = clamp((s - 1.5) / 0.8); e.toy.position.lerpVectors(SHOW, high, smooth(0, 0.5, s)); if (u3 > 0) { const f = drop(u3); e.toy.position.set(lerp(high.x, land.x, smooth(0, 0.6, u3)), land.y + (high.y - land.y) * f, lerp(high.z, land.z, smooth(0, 0.6, u3))); }
    e.toy.quaternion.copy(deg(0, 360 * smooth(0.25, 3.1, s), 0)); e.toy.scale.setScalar(1);
    // the leaflet slides out of the coloured half, comes down on the ledge and unfolds
    const u4 = clamp((s - 0.45) / 1.05), l0 = new Vector3(SHOW.x + 4, SHOW.y - 30, SHOW.z + 8), wide = smooth(1.5, 2.5, s); if (s < 0.45) { e.leaf.position.lerpVectors(p1.copy(SHOW).add(LEAF), l0, 0); e.leaf.quaternion.copy(deg(-90, 0, 0)); e.leaf.visible = true; } else soft3(p1.copy(low0).add(LEAF), CARD, u4, 10, e.leaf.position), e.leaf.quaternion.copy(deg(-90, 0, 0)).slerp(deg(-4, -14, 0), smooth(0.05, 0.9, u4)); e.leaf.scale.setScalar(1); e.wing[0].rotation.set(0, lerp(3.05, 0.62, wide), 0); e.wing[1].rotation.set(0, lerp(-3.1, -0.62, wide), 0);
  }
  /** Prizes of earlier turns stand in a row in front of the machine, each on its own half, with its leaflet; k: 0 = still on the tray, 1 = in the row. */
  function collected(e, k) {
    const r = e.prize, d = row(r), hop = (kk, a, b, h, o) => soft3(a, b, clamp(kk), h, o), land = new Vector3(STAGE.x, STAGE.y + DOME - e.base, STAGE.z), pos = new Vector3(); hop(k, STAGE, d, 46, pos); e.low.position.copy(pos); e.low.quaternion.copy(flip); e.toy.position.copy(pos).add(p1.set(0, land.y - STAGE.y, 0)); e.toy.quaternion.copy(id); e.toy.scale.setScalar(1);
    hop(k * 1.1, BOWL, spare(r), 60, e.up.position); e.up.quaternion.copy(deg(0, 120, 0)); hop(k * 1.05, CARD, p1.set(d.x, 10.1, d.z + 29), 30, e.leaf.position); e.leaf.quaternion.copy(deg(-4, -14, 0)).slerp(deg(-9, 0, 0), smooth(0, 1, k)); e.leaf.scale.setScalar(1); const w = lerp(0.62, 0.22, smooth(0, 1, k)); e.wing[0].rotation.set(0, w, 0); e.wing[1].rotation.set(0, -w, 0);
  }
  /** The whole machine at time t of turn number run (0 … 5). Each turn starts where the one before it stopped; the first one starts with a full bin. */
  function turn(t, run) {
    const angle = 360 * turnAt(t - START), W1 = sim.runs[run].way, e = bag[run], frame = (t - START) * HEAP_FPS; for (let r = 0; r < run; r++) { collected(bag[r], r === run - 1 ? clamp((t - 0.05) / 0.95) : 1); const c = coins[r]; c.position.copy(cash[r].p); c.quaternion.copy(cash[r].q); }
    train(angle % 360, run + (angle >= 360 ? 1 : 0), coinThrough(run, t, angle)); heapAt(run, frame);
    const out = START + W1.t0, f = clamp((t - out) * SLOW * 60, 0, W1.path.length - 1); if (t >= out) { const a = W1.path[Math.floor(f)], b = W1.path[Math.min(W1.path.length - 1, Math.floor(f) + 1)], u = f - Math.floor(f); flap.rotation.x = -lerp(a[7], b[7], u); if (t < LIFT) { p1.set(...range(3, (k) => lerp(a[k], b[k], u))); const q2 = new Quaternion(...a.slice(3, 7)).slerp(new Quaternion(...b.slice(3, 7)), u).multiply(e.turn); whole(e, p1.clone(), q2); } }
    if (t >= LIFT) opened(e, t);
  }

  // ---------------------------------------------------------------- 14. what a hand can do
  m.motion('Return', { zh: '退幣', period: 2.4, loop: false, trigger: 'ReturnButton', when: (v) => credit(v) && !inside(), why: '裡面沒有硬幣可以退', leaves: { Coin: 0 }, sounds: [{ t: 0.05, kind: 'click' }, { t: 0.3, kind: 'slide' }, { t: 1, kind: 'coin' }, { t: 2.3, kind: 'click', gain: 0.4 }] }, (t) => {
    if (t === 0 && !(m.values.Coin > 0)) state.run = -1; if (state.run >= 0) turn(PERIOD, state.run); hold(t < 2.4 - 1e-6); const run = state.run + 1; train(0, run, coinBack(run % 7, t / 2.4));
  });
  const FALL = START + sim.runs[0].way.t0, at = (path) => FALL + path / SLOW;
  m.motion('Turn', { zh: '扭一下', period: PERIOD, loop: false, trigger: 'Knob', runs: RUNS, when: (v) => credit(v), why: '先投幣', leaves: { Coin: 0 }, hint: '喀啦喀啦……會是哪一個？',
    sounds: (run) => [...range(12, (i) => ({ t: START + whenAt((i + 0.9) / 12), kind: 'click', gain: 0.8 })), { t: tOut + 0.7, kind: 'coin', gain: 0.45 }, { t: START + 1.2, kind: 'slide', gain: 0.4 }, { t: FALL + 0.06, kind: 'clack' }, { t: FALL + 0.18, kind: 'thud', gain: 0.7 }, { t: at(sim.runs[run].way.hit ?? 0.3), kind: 'clack', gain: 0.8 }, { t: at(0.52), kind: 'thud' }, { t: OPEN + 0.1, kind: 'slide', gain: 0.8 }, { t: SPLIT, kind: 'pop' }, { t: SPLIT + 1.25, kind: 'click', gain: 0.6 }, { t: SPLIT + 2, kind: 'thud', gain: 0.35 }, ...[523, 659, 784].map((f, i) => ({ t: SPLIT + 0.12 + i * 0.09, kind: 'note', f: f * (1 + run / 12), gain: 0.6 }))] },
  (t, run) => { state.run = run; state.t = t; hold(t < PERIOD - 1e-6); turn(t, run); });
  let goingIn = true;
  m.control('Coin', { zh: '硬幣', part: ['CoinSlot', 'Coins'], time: 1.6, names: ['投進去', '退出來'], sound: 'coin', sound2: 'click', when: () => !inside(), why: '等扭蛋掉出來再投下一枚', hint: '聽到「喀」一聲就可以扭了' }, (v) => {
    if (state.over && v < 0.999) state.own = state.hold = false; const own = state.own; state.own = false; if (own || v <= 0) { if (v <= 0) { goingIn = true; state.hold = false; } return; } const run = state.run + 1, i = run % 7; // a motion that is running looks after its own coin
    train(0, run, goingIn || v >= 1 ? coinIn(i, v) : coinBack(i, 1 - v)); if (v >= 1) goingIn = false;
  });
  m.control('Force', { zh: '不投幣硬扭', part: 'KnobRing', kind: 'press', when: (v) => !(v.Coin > 0) && !inside(), why: '已經投幣了，直接扭旋鈕', sound: 'clack', sound2: 'thud', hint: '擋桿卡住轉鼓，只能動幾度：先投幣' }, (v) => { if (v > 0) train(4.2 * v, state.run + 1); });
  m.control('Flap', { zh: '推活板', part: 'Flap', kind: 'press', sound: 'clack' }, (v) => { if (v > 0) flap.rotation.x = Math.min(flap.rotation.x, -0.95 * v); });
  const place = (open, twist) => { const q = new Quaternion().setFromEuler(new Euler(-open, 0, 0)), o = new Vector3(0, 543, 0).sub(new Vector3(...lidAt)).applyQuaternion(q).add(new Vector3(...lidAt)); lid.quaternion.copy(q); for (const g of [key, tagG]) { g.position.copy(o); g.quaternion.copy(q); } key.quaternion.multiply(deg(0, 0, -90 * twist)); }; let openBy = 0, turned = 0;
  m.control('Lock', { zh: '鑰匙', part: ['Key', 'KeyTag'], time: 0.5, names: ['轉開', '鎖上'], sound: 'click', sound2: 'clack', when: (v) => !(v.Lid > 0.01), why: '先把上蓋關好' }, (v, all2) => { turned = v; openBy = smooth(0, 1, all2.Lid ?? 0) * 1.22; place(openBy, turned); });
  m.control('Lid', { zh: '上蓋', part: 'Lid', time: 1.1, names: ['掀開', '蓋上'], sound: 'slide', sound2: 'thud', when: (v) => v.Lock > 0.99, why: '鎖著，先轉鑰匙' }, (v, all2) => { openBy = smooth(0, 1, v) * 1.22; turned = all2.Lock ?? 0; place(openBy, turned); });
  return m;
}
