// 燕尾脊廟門: a building generated from two tables in sheet.js. D.bays (one row = one bay: beam, brackets, wall, window, lanterns) and
// D.roofs + D.ridges (one row = one roof). roof.js lays the tiles, dragon.js grows the dragons, carving.js does flowers and lions.
import * as K from '../../kit/index.js';
import sheet, { D, GUARD, roofY, ridgeTop, ridgeBottom, dragonAt, dragonR } from './sheet.js';
import * as R from './roof.js';
import { run, Porcelain, volute, cloud, lion, petalGeo } from './carving.js';
import { dragon } from './dragon.js';
const { THREE, mat, mesh, group, at, xf, merge, mat4, range, lerp, smooth, TAU } = K;
const C = sheet.colors, SERIF = '"Noto Serif CJK TC","Noto Serif TC","PMingLiU","Songti TC","Noto Sans CJK TC",serif';
const GLAZE = { pink: '#d8486a', rose: '#f3a9b4', gold: '#e6a92e', cream: '#f3ead2', jade: '#2f8f5e', leaf: '#5bb06a', blue: '#2f6fb0', field: C.field };

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b);
  const { court, plinth: P, steps, columns: COL, wall: W, door: DR, roofs: RF, ridges: RG } = D, SIDE = RF.side, MID = RF.mid, floor = P.y;
  const T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), turn = (deg) => new THREE.Matrix4().makeRotationY(deg * Math.PI / 180), roll = (rad) => new THREE.Matrix4().makeRotationZ(rad);
  const flipX = (g) => K.mirrorX(g); // mirrored copy, winding fixed

  // ---------------------------------------------------------------- materials
  const speckle = (base, dark, light, seed) => { const N = K.noise(seed), [b, d, l] = [base, dark, light].map(K.rgb); return K.texture(K.pixels(512, 512, (u, v) => { const big = N.fbm(u * 5, v * 5, 0, 3, 5), g = N(u * 128, v * 128, 3, 128), h = N(u * 90, v * 90, 8, 90); return K.mix(K.mix(b, d, Math.max(0, g * 0.9 - 0.12) + Math.max(0, big) * 0.28), l, Math.max(0, h * 0.9 - 0.18) + Math.max(0, -big) * 0.3); }), { color: true }); };
  const granite = mat.paint('#ffffff', { map: speckle('#958e81', '#5f5a52', '#b8b1a4', 3), normalMap: K.bump('rough', { size: 256, strength: 0.5 }, 9, 10), roughness: 0.86, vertexColors: false });
  const bluestone = mat.paint('#ffffff', { map: speckle('#565d59', '#363c3a', '#7b837d', 6), roughness: 0.52, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const dragonStone = mat.paint('#ffffff', { vertexColors: true, roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.45 }), scaleStone = mat.paint('#ffffff', { roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const lionStone = mat.paint('#ffffff', { map: speckle('#7f8778', '#4d5449', '#a9b09f', 5), roughness: 0.74, normalMap: K.bump('rough', { size: 256, strength: 0.5 }, 9, 10) });
  const brick = brickMaterial(), red = mat.lacquer('#6b1512', { roughness: 0.52, clearcoat: 0.4, clearcoatRoughness: 0.35 }), deep = mat.paint('#4a1210', { roughness: 0.62 }), timber = mat.lacquer('#a8301f', { roughness: 0.5, clearcoat: 0.3 }), ink = mat.lacquer('#1d1a19', { roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  const gold = mat.gold({ color: '#dba53c', roughness: 0.34 }), goldDull = mat.gold({ color: '#cf9a3e', roughness: 0.48, metalness: 0.75 }), mortar = mat.paint('#d3c5a4', { roughness: 0.78 });
  const field = mat.paint('#1c5866', { roughness: 0.6 }), tile = mat.lacquer('#ffffff', { roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.3, envMapIntensity: 0.8 });
  const porcelain = mat.lacquer('#ffffff', { roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.12, side: THREE.DoubleSide }), jade = mat.lacquer('#2f8560', { roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.15 }), bronze = mat.metal('#8a6428', { roughness: 0.42 });
  const painted = mat.lacquer('#ffffff', { map: beamPainting(), roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.4 });
  const stoneUV = (g, s = 1.1) => K.boxUV(g, s);

  // ---------------------------------------------------------------- rough masses, straight from the tables
  const coarse = (r) => xf(K.surface((u, v) => { const x = lerp(r.x0, r.x1, v), z = lerp(-r.run, r.run, u); return [x, roofY(r, x, z), z]; }, 13, 9), {}), solid = (r) => { const top = coarse(r), low = coarse(r); low.translate(0, -0.22, 0); return run(range(13, (i) => { const z = lerp(-r.run, r.run, i / 12), X = range(9, (j) => lerp(r.x0, r.x1, j / 8)); return [...X.map((x) => [x, roofY(r, x, z), z]), ...X.slice().reverse().map((x) => [x, roofY(r, x, z) - 0.22, z])]; }), { caps: false }); };
  const bar = (q, r, a, b) => run(range(17, (i) => { const x = lerp(a, b, i / 16), y0 = ridgeBottom(q, r, x), y1 = ridgeTop(q, x); return [[x, y0, 0.14], [x, y1, 0.14], [x, y1, -0.14], [x, y0, -0.14]]; }));
  const box = (x0, x1, y0, y1, z0, z1) => xf(K.box(x1 - x0, y1 - y0, z1 - z0), { p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
  m.block(box(-court.x, court.x, 0, court.y, court.z0, court.z1), box(-P.x, P.x, court.y, P.y, P.z0, P.z1), box(-W.x - W.t, W.x + W.t, floor, 4.4, W.back, W.front), ...[-1, 1].map((k) => box(Math.min(k * W.x, k * (W.x + W.t)), Math.max(k * W.x, k * (W.x + W.t)), floor, 4.7, W.back, W.end)), solid(MID), solid(SIDE), flipX(solid(SIDE)), bar(RG.mid, MID, -3, 3), bar(RG.side, SIDE, 2.1, 6.3), flipX(bar(RG.side, SIDE, 2.1, 6.3)),
    ...COL.x.flatMap((x, i) => [-x, x].map((c) => xf(K.cyl(COL.r, (i ? 3.4 : 3.9) - floor, { seg: 12 }), { p: [c, floor, COL.z] }))), ...[-1, 1].map((k) => box(k * D.lion.x - 0.28, k * D.lion.x + 0.28, court.y, 1.4, D.lion.z - 0.35, D.lion.z + 0.35)), xf(K.cyl(D.burner.r, 0.9, { seg: 16 }), { p: [0, court.y, D.burner.z] }), box(-steps.x, steps.x, court.y, 0.36, P.z1, P.z1 + 0.64));

  // ---------------------------------------------------------------- 1. yard and plinth
  const slabStone = (w, h, d, b = 0.012) => stoneUV(K.mould(K.rrect(w, d, 0), [[0, 0], [0, h - b], [-b, h]], { cap: 'top' }), 1.3), paving = [], rs = K.rng(11), grey = new THREE.Color();
  { const nx = 12, nz = 14, dx = 2 * court.x / nx, dz = (court.z1 - court.z0) / nz; for (let j = 0; j < nz; j++) for (let i = -1; i < nx; i++) { const x0 = Math.max(-court.x, -court.x + (i + (j % 2 ? 0.5 : 0)) * dx), x1 = Math.min(court.x, -court.x + (i + 1 + (j % 2 ? 0.5 : 0)) * dx); if (x1 - x0 < 0.1) continue; paving.push({ m: mat4({ p: [(x0 + x1) / 2, court.y - 0.035, court.z0 + (j + 0.5) * dz], s: [(x1 - x0 - 0.022) / dx, 1, 1] }), color: grey.setScalar(rs.range(0.72, 1.0)).clone() }); }
    m.part('Court', { zh: '院埕石板', step: 'form', tech: '陣列：錯縫鋪石', explode: [0, -2.4, 0] }, mesh(stoneUV(box(-court.x, court.x, 0, court.y - 0.03, court.z0, court.z1)), mat.paint('#5d584f', { roughness: 0.95 })), K.instances(slabStone(dx, 0.035, dz - 0.022), granite, paving)); }
  const plinthLine = K.rrect(2 * P.x, P.z1 - P.z0, 0.04, 2).map(([x, z]) => [x, z + (P.z0 + P.z1) / 2]);
  m.part('Plinth', { zh: '台基', step: 'form', tech: '線腳：須彌座剖面', explode: [0, -1.3, 0], note: '上下出、中間束腰，稜線留小斜面接光' }, mesh(stoneUV(K.mould(plinthLine, [[0.02, court.y], [0.02, 0.16], [0, 0.175], [0, 0.19], [-0.035, 0.215], [-0.035, 0.44], [0, 0.465], [0, 0.48], [0.045, 0.5], [0.06, 0.52], [0.06, 0.6], [0.045, P.y]], { cap: 'top' })), granite));
  // sunk panels round the waist, clouds in relief on the front ones
  const frameGeo = K.extrude(K.rrect(1.0, 0.23, 0.03, 1), 0.02, { holes: [K.rrect(0.92, 0.15, 0.02, 1)] }), reliefs = [], frames = [];
  for (const k of [-1, 1]) { for (const x of [2.72, 3.85, 4.98]) { reliefs.push(mat4({ p: [k * x - 0.1, 0.325, P.z1 - 0.038], s: [0.34 * k, 0.34, 0.3] })); frames.push(mat4({ p: [k * x, 0.325, P.z1 - 0.032] })); } for (const z of range(5, (i) => P.z0 + 0.7 + i * 1.28)) frames.push(mat4({ p: [k * (P.x - 0.032), 0.325, z], r: [0, 90 * k, 0] })); for (const x of [0.6, 1.8, 3.0, 4.2]) frames.push(mat4({ p: [k * x, 0.325, P.z0 + 0.032], r: [0, 180, 0] })); }
  const treads = range(steps.n - 1, (i) => { const h = (P.y - court.y) * (steps.n - 1 - i) / steps.n; return xf(K.mould(K.rrect(2 * steps.x, steps.run + 0.02, 0), [[0, 0], [0, h - 0.05], [0.015, h - 0.045], [0.015, h - 0.012], [0, h]], { cap: 'top' }), { p: [0, court.y, P.z1 + steps.run * (i + 0.5)] }); });
  const cheek = K.extrude([[0, 0], [0, 0.5], [0.1, 0.5], [0.72, 0.16], [0.74, 0.12], [0.74, 0]], 0.24, { bevel: 0.018 }); // side stones of the stair, profile in z
  m.part('Steps', { zh: '踏跺與垂帶', tech: '線腳＋擠出', explode: [0, -1.3, 1.6] }, mesh(stoneUV(merge(...treads, ...[-1, 1].map((k) => xf(cheek.clone(), { r: [0, -90, 0], p: [k * (steps.x + 0.12), court.y, P.z1] })))), granite));
  m.part('PlinthPanels', { zh: '台基石刻', step: 'detail', tech: '擠出＋掃掠＋陣列', explode: [0, -1.3, 0.5] }, K.instances(frameGeo, granite, frames), K.instances(cloud(), granite, reliefs));

  // ---------------------------------------------------------------- 2. walls. Every top edge is the roof function less the thickness of the deck
  const sideHeight = (x, z) => roofY(SIDE, x, z) - 0.115, along = (a, b, N, f) => range(N, (i) => { const t = lerp(a, b, i / (N - 1)); return [t, f(t)]; });
  const rose = K.circlePts(D.rose.r, 40, D.rose.z, D.rose.y), gable = K.extrude([[W.back - 0.1, floor], [W.end, floor], ...along(W.end, W.back - 0.1, 28, (z) => sideHeight(W.x, z))], W.t, { holes: [rose] }); // drawn in (z, y), turned so that z is z
  const blockStone = (w, h, d) => stoneUV(K.mould(K.rrect(w, d, 0.0), [[-0.01, 0], [0, 0.01], [0, h - 0.01], [-0.01, h]], { cap: true })), dado = (len, d) => { const out = [], cols = Math.round(len / 0.95); for (const j of [0, 1]) for (let i = 0; i <= cols; i++) { const a = Math.max(0, (i - (j ? 0.5 : 0)) / cols) * len, b = Math.min(1, (i + 1 - (j ? 0.5 : 0)) / cols) * len; if (b - a < 0.05) continue; out.push(xf(blockStone(b - a - 0.008, W.dado / 2 - 0.006, d), { p: [(a + b) / 2, j * W.dado / 2, 0] })); } return merge(...out); };
  const len = W.end - W.back + 0.16, band = (x, w, lo, hi) => [[0, lo], [0, hi], [w, hi], [w, lo + 0.02], [w - 0.02, lo]];
  const gables = {};
  for (const k of [-1, 1]) {
    const X = k * (W.x + W.t / 2), g = K.boxUV(xf(gable.clone(), { r: [0, -90, 0], p: [X, 0, 0] }), 1.2), face = k * (W.x + W.t), z0 = W.back - 0.1, z1 = W.end;
    const moulding = (w, lo, hi) => { const s = R.alongSlope(SIDE, face, band(0, w, lo, hi).map(([a, b]) => [a * k, b]), n, { z0, z1: z1 + 0.02, at: SIDE.x1 }); return s; };
    gables[k] = m.part(k > 0 ? 'GableL' : 'GableR', { zh: k > 0 ? '左山牆' : '右山牆', step: 'form', tech: '擠出：上緣取自屋面函式', explode: [k * 3.6, 0, 0] }, mesh(g, brick), mesh(stoneUV(xf(dado(len, W.t + 0.06), { r: [0, -90, 0], p: [X, floor, W.back - 0.13] })), granite));
    // stepped mouldings carry the overhang of the verge
    m.part(k > 0 ? 'GableTrimL' : 'GableTrimR', { zh: '山牆線腳與懸魚', tech: '沿屋面函式掃掠', explode: [k * 4.5, 0.2, 0] }, mesh(moulding(0.07, -0.46, -0.27), field), mesh(moulding(0.17, -0.27, -0.18), mortar), mesh(moulding(0.29, -0.18, -0.115), red), ...pendant(k, face), ...corbel(k));
    m.part(k > 0 ? 'RoseL' : 'RoseR', { zh: '圓窗', tech: '車削＋格柵陣列', explode: [k * 5.6, -0.3, 0] }, ...roseWindow(k));
  }
  function pendant(k, face) { // 懸魚: the plaster drop under the ridge
    const o = K.spline([[-0.62, 5.72], [-0.3, 5.86], [0, 5.92], [0.3, 5.86], [0.62, 5.72], [0.44, 5.42], [0.17, 5.34], [0, 4.98], [-0.17, 5.34], [-0.44, 5.42]], true).points(n(40, 24)), inn = K.spline([[-0.38, 5.68], [0, 5.79], [0.38, 5.68], [0.2, 5.5], [0, 5.24], [-0.2, 5.5]], true).points(n(28, 18)), place = (g, off) => xf(g, { r: [0, 90 * k, 0], p: [face + k * off, 0, 0] });
    const F = new Porcelain(21), M = T(face + k * 0.06, 5.58, 0).multiply(turn(90 * k)); F.flower(M, 0.13, GLAZE.gold, GLAZE.cream).leaves(M, 0.13, [1.2, -1.2, 0.5, -0.5, 2.4, -2.4], GLAZE.leaf, 0.8, 1.0);
    return [mesh(place(K.extrude(o, 0.07, { bevel: 0.02 }), 0.02), mortar), mesh(place(K.extrude(inn, 0.03, { bevel: 0.01 }), 0.05), field), mesh(merge(...[-1, 1].map((s) => place(xf(volute(0.1, 1.2, { r: 0.02, dir: s, start: s > 0 ? 0 : Math.PI }), { p: [s * 0.45, 5.62, 0] }), 0.06))), gold), ...F.meshes(porcelain)];
  }
  function corbel(k) { // stepped head of the wall where it meets the front eave
    const course = (i, y, h, o) => xf(K.mould(K.rrect(W.t + 0.03 + o * 0.5, 0.26 + o * 0.7, 0.008, 1), [[0, 0], [0.004, h * 0.2], [0.03, h * 0.75], [0.034, h * 0.8], [0.034, h]]), { p: [k * (W.x + W.t / 2 + o * 0.25), y, W.end - 0.1 + o * 0.3] }), H = 0.085, y0 = 3.93, steps = range(6, (i) => [course(i, y0 + i * H, H, i * 0.07), i]);
    return [mesh(xf(K.box(W.t + 0.04, 0.24, 0.3, 0.01, 1), { p: [k * (W.x + W.t / 2), 3.81, W.end - 0.12] }), field), mesh(merge(...steps.filter(([, i]) => i % 2 === 0).map(([g]) => g)), red), mesh(merge(...steps.filter(([, i]) => i % 2).map(([g]) => g)), mortar)];
  }
  function roseWindow(k) {
    const Q = D.rose, X = k * (W.x + W.t), ring = xf(K.lathe([[Q.r - 0.03, -0.2], [Q.r - 0.03, 0.03], [Q.r, 0.05], [Q.r + 0.03, 0.05], [Q.r + 0.05, 0.03], [Q.r + 0.09, 0.03], [Q.r + 0.12, 0.05], [Q.r + 0.14, 0.03], [Q.r + 0.14, -0.05]].reverse(), { seg: n(44, 20) }), { r: [0, 0, -90 * k], p: [X, Q.y, Q.z] }), bars = [];
    for (let i = -3; i <= 3; i++) { const h = Math.sqrt(Math.max(0, (Q.r - 0.01) ** 2 - (i * 0.145) ** 2)); bars.push(xf(K.box(0.05, 2 * h, 0.034), { p: [X - k * 0.05, Q.y, Q.z + i * 0.145] }), xf(K.box(0.05, 0.034, 2 * h), { p: [X - k * 0.055, Q.y + i * 0.145, Q.z] })); }
    const F = new Porcelain(9), M = T(X, Q.y, Q.z).multiply(turn(90 * k)); F.flower(M, 0.17, GLAZE.jade, GLAZE.leaf);
    return [mesh(stoneUV(ring), granite), mesh(xf(K.flat(K.circlePts(Q.r + 0.02, 24)), { r: [0, 90 * k, 0], p: [k * (W.x - 0.004), Q.y, Q.z] }), mat.paint('#0c0b0b')), mesh(merge(...bars, xf(K.cyl(0.21, 0.09, { seg: 24, bevel: 0.015 }), { r: [0, 0, -90 * k], p: [X - k * 0.09, Q.y, Q.z] })), jade), ...F.meshes(porcelain)];
  }
  // cross walls: porch wall with the doors, back wall. One function, mirrored for the back
  const octa = (r) => range(8, (i) => [r * Math.cos((i + 0.5) * TAU / 8), r * Math.sin((i + 0.5) * TAU / 8)]), OC = D.octagon, doorTop = floor + DR.sill + DR.h;
  function crossWall(z, facing) {
    const brickOut = [], stoneOut = [], woodOut = [], frieze = [], bars = [], dark = [], F = facing;
    for (const k of [-1, 1]) {
      const X = (x) => k * x, o = [[1.95, floor], [W.x, floor], [W.x, 3.42], [1.95, 3.42]].map(([x, y]) => [X(x), y]), hole = octa(OC.r + 0.02).map(([x, y]) => [X(OC.x) + x, OC.y + y]);
      brickOut.push(xf(K.extrude(o, 0.24, { holes: [hole] }), { p: [0, 0, z - F * 0.12] }));
      stoneOut.push(xf(dado(W.x - 1.95 - 0.2, 0.3), { p: [k > 0 ? 2.15 : -W.x, floor, z - F * 0.12] }), xf(K.extrude(octa(OC.r + 0.13), 0.34, { holes: [octa(OC.r - 0.02)], bevel: 0.02 }), { p: [X(OC.x), OC.y, z - F * 0.1] }));
      for (let i = -2; i <= 2; i++) { const h = Math.min(OC.r * 0.92, OC.r * 1.31 - Math.abs(i) * 0.19), c = K.lathe([[0.03, 0], [0.034, 0.04], [0.03, 0.08], ...range(3, (q) => [[0.03, 0.12 + q * 0.33], [0.043, 0.16 + q * 0.33], [0.03, 0.2 + q * 0.33]]).flat(), [0.03, 1]].map(([r, y]) => [r, (y * 2 - 1) * h]), { seg: n(7, 5), crease: 80 }); bars.push(xf(c, { p: [X(OC.x) + i * 0.19, OC.y, z - F * 0.1] })); }
      dark.push(xf(K.flat(octa(OC.r)), { r: [0, F > 0 ? 0 : 180, 0], p: [X(OC.x), OC.y, z - F * 0.2] }));
      woodOut.push(xf(K.extrude([[1.95, 3.42], [W.x, 3.42], ...along(W.x, 1.95, 10, (x) => sideHeight(x, z))].map(([x, y]) => [X(x), y]), 0.16), { p: [0, 0, z - F * 0.12] }), xf(K.box(W.x - 2.15, 0.07, 0.3, 0.015), { p: [X((2.15 + W.x) / 2), 3.42, z - F * 0.12] }));
      if (F > 0) frieze.push(xf(panel(W.x - 2.5, 0.42), { r: [0, F > 0 ? 0 : 180, 0], p: [X((2.15 + W.x) / 2), 3.72, z - F * 0.03] }));
    }
    const a = DR.w / 2 + DR.jamb, top = along(1.95, -1.95, 14, (x) => roofY(MID, x, z) - 0.115);
    woodOut.push(xf(K.extrude([[-1.95, floor], [-a, floor], [-a, doorTop + 0.2], [a, doorTop + 0.2], [a, floor], [1.95, floor], ...top], 0.2), { p: [0, 0, z - F * 0.12] }));
    stoneOut.push(...[-1, 1].map((k) => xf(K.mould(K.rrect(DR.jamb, 0.34, 0.02, 1), [[0.03, 0], [0.03, 0.2], [0, 0.23], [0, doorTop + 0.02 - floor]]), { p: [k * (DR.w / 2 + DR.jamb / 2), floor, z - F * 0.1] })), xf(K.box(2 * a + 0.12, 0.2, 0.36, 0.02), { p: [0, doorTop + 0.1, z - F * 0.1] }), xf(K.box(DR.w, DR.sill, 0.26, 0.02), { p: [0, floor + DR.sill / 2, z - F * 0.1] }));
    if (F > 0) frieze.push(xf(panel(2.2, 0.5), { r: [0, F > 0 ? 0 : 180, 0], p: [0, doorTop + 0.55, z + F * 0.0] }));
    return { brick: K.boxUV(merge(...brickOut), 1.2), stone: stoneUV(merge(...stoneOut)), wood: merge(...woodOut), frieze: frieze.length ? merge(...frieze) : null, bars: merge(...bars), dark: merge(...dark) };
  }
  /** Painted panel with its picture stretched over the front face, facing +z. */
  function panel(w, h, t = 0.03) { const g = K.extrude(K.rrect(w, h, Math.min(w, h) * 0.12, 3), t, { bevel: 0.008, bevelSeg: 1 }), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); return g; }
  const studs = [], bossy = K.lathe([[0.055, 0], [0.042, 0.032], [0, 0.046]], { seg: n(8, 5), crease: 60 });
  for (const F of [1, -1]) {
    const g = crossWall(F > 0 ? W.front : W.back, F), dadoPanels = [-1, 1].flatMap((k) => { const at0 = (x, y, z) => ({ p: [k * x, floor + y, F * z + (F > 0 ? W.front : W.back)], r: [0, F > 0 ? 0 : 180, 0] }); return F < 0 ? [] : [xf(K.extrude(K.rrect(2.3, 0.72, 0.05, 2), 0.05, { holes: [K.rrect(2.14, 0.56, 0.03, 2)], bevel: 0.012, bevelSeg: 1 }), at0(3.5, 0.5, 0.04)), ...[-1, 1].map((e) => xf(cloud(), { p: [k * 3.5 + e * 0.42, floor + 0.48, W.front + 0.035], s: [-e * 0.62, 0.62, 0.5] }))]; });
    m.part(F > 0 ? 'PorchWall' : 'BackWall', { zh: F > 0 ? '門廊牆' : '後牆', step: 'form', tech: '開間表生成：擠出開洞', explode: [0, 0, F > 0 ? 0 : -3.4] }, mesh(g.brick, brick), mesh(g.stone, granite), dadoPanels.length ? mesh(stoneUV(merge(...dadoPanels)), granite) : null, mesh(g.wood, red));
    m.part(F > 0 ? 'Octagons' : 'OctagonsBack', { zh: '八角竹節窗與堵頭彩繪', tech: '車削陣列＋貼圖', explode: [0, 0, F > 0 ? 0.7 : -4.2] }, mesh(g.bars, jade), mesh(g.dark, mat.paint('#0c0b0b')), g.frieze && mesh(g.frieze, painted));
  }

  // ---------------------------------------------------------------- 3. doors: guardians in front, studs behind
  const guardMat = mat.lacquer('#ffffff', { map: guardianTexture(), roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.3 }), leafW = DR.w / 2 - 0.006, leafs = {};
  const ringPull = (side) => group(at(mesh(K.lathe([[0.08, 0], [0.07, 0.014], [0.045, 0.016], [0.03, 0.028], [0, 0.03]], { seg: 16 }), gold), [0, 0, 0], [90, 0, 0]), mesh(xf(K.torus(0.055, 0.009, { seg: 22, ring: 6 }), { r: [side * 8, 0, 0], p: [0, -0.05, 0.03] }), gold));
  for (const k of [-1, 1]) {
    const leaf = m.part(k > 0 ? 'DoorL' : 'DoorR', { zh: k > 0 ? '門扇（左）' : '門扇（右）', tech: '擠出＋程式畫的門神貼圖', at: [k * DR.w / 2, floor + DR.sill, W.front - 0.07], explode: [k * 0.5, 0, 2.0], note: '門神的圖形資料寫在三視圖裡，圖紙和貼圖用同一份' }), cx = -k * leafW / 2, face = K.flat([[-leafW / 2, 0], [leafW / 2, 0], [leafW / 2, DR.h], [-leafW / 2, DR.h]]); { const p = face.attributes.position, uv = face.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 - k * p.getX(i) / leafW, p.getY(i) / DR.h); }
    leaf.add(mesh(xf(K.box(leafW, DR.h - 0.012, 0.07, 0.008, 1), { p: [cx, DR.h / 2, 0] }), red), mesh(xf(face, { p: [cx, 0, 0.0362] }), guardMat), at(ringPull(1), [-k * (leafW - 0.1), 1.12, 0.036]), mesh(merge(...[0.12, 0.95, 1.75, DR.h - 0.12].map((y) => xf(K.box(leafW - 0.04, 0.09, 0.04, 0.008, 1), { p: [cx, y, -0.05] }))), deep),
      mesh(K.sweep(K.rrect(leafW - 0.07, DR.h - 0.09, 0.02, 2).map(([x, y]) => [x + cx, y + DR.h / 2, 0.037]), { r: 0.009, closed: true, raw: true, ring: 6 }), gold)); leafs[k] = leaf;
    // the back pair of doors stays shut and carries rows of studs
    for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) studs.push(mat4({ p: [k * (0.13 + i * 0.148), floor + DR.sill + 0.24 + j * 0.27, W.back - 0.0], r: [-90, 0, 0] }));
  }
  m.part('BackDoors', { zh: '後門與門釘', tech: '擠出＋陣列', explode: [0, 0, -5.0] }, mesh(merge(...[-1, 1].map((k) => xf(K.box(leafW, DR.h - 0.01, 0.08, 0.008, 1), { p: [k * DR.w / 4, floor + DR.sill + DR.h / 2, W.back + 0.04] }))), red), K.instances(bossy, gold, studs));
  m.part('DoorPins', { zh: '門簪', step: 'detail', tech: '車削', explode: [0, 0, 1.2] }, K.instances(xf(K.lathe([[0.08, 0], [0.095, 0.02], [0.095, 0.095], [0.085, 0.11], [0.06, 0.11], [0.05, 0.125], [0, 0.13]], { seg: n(24, 10) }), { r: [90, 0, 0] }), gold, [-0.42, 0.42].map((x) => mat4({ p: [x, doorTop + 0.1, W.front + 0.08] }))));

  // ---------------------------------------------------------------- 4. inside: an altar to be seen when the doors open
  { const y = floor, z = -1.3, cloth = mat.cloth('#a81c1a'), F = new Porcelain(31), halo = T(0, y + 1.62, z - 0.42); F.flower(halo, 0.26, GLAZE.pink, GLAZE.rose).leaves(halo, 0.26, range(8, (i) => i * TAU / 8 + 0.2), GLAZE.jade, 1.0, 0.9); const rays = range(36, (i) => mat4({ p: [0.5 * Math.sin(i / 36 * TAU), y + 1.62 + 0.5 * Math.cos(i / 36 * TAU), z - 0.42], r: [0, 0, -i * 10], s: [1, i % 2 ? 1 : 0.7, 1] }));
    m.part('Altar', { zh: '供桌與背屏', step: 'detail', tech: '線腳＋擠出', explode: [0, 0, -1.4] }, mesh(xf(K.box(1.9, 0.08, 0.7, 0.02), { p: [0, y + 0.98, z] }), ink), mesh(xf(K.box(1.7, 0.92, 0.6), { p: [0, y + 0.5, z] }), cloth), mesh(xf(panel(1.5, 0.5), { p: [0, y + 0.62, z + 0.31] }), painted), mesh(xf(K.box(2.4, 2.5, 0.08), { p: [0, y + 1.25, z - 0.5] }), red), mesh(xf(K.extrude(K.circlePts(0.72, 40), 0.05, { bevel: 0.015 }), { p: [0, y + 1.62, z - 0.45] }), mat.glow('#d98a2a', { emissiveIntensity: 0.22, color: '#8a5a1c' })), K.instances(K.extrude([[-0.018, -0.12], [0.018, -0.12], [0.03, 0.02], [0, 0.17], [-0.03, 0.02]], 0.02), gold, rays), mesh(xf(K.torus(0.74, 0.035, { seg: 48, ring: 8 }), { p: [0, y + 1.62, z - 0.43] }), gold), ...F.meshes(porcelain),
      ...[-0.7, 0.7].map((x) => group(at(mesh(K.lathe([[0, 0], [0.09, 0], [0.09, 0.02], [0.03, 0.05], [0.03, 0.2], [0.06, 0.23], [0, 0.23]], { seg: 14 }), gold), [x, y + 1.02, z]), at(mesh(K.cyl(0.025, 0.2, { seg: 10 }), mat.paint('#b3201c')), [x, y + 1.25, z]), at(mesh(xf(K.ball(0.02, 8), { s: [1, 2, 1] }), mat.glow('#ffb84a', { emissiveIntensity: 2.4 })), [x, y + 1.49, z])))); }

  // ---------------------------------------------------------------- 5. columns
  const footing = K.lathe([[0, 0], [0.31, 0], [0.31, 0.06], [0.29, 0.075], [0.29, 0.1], [0.335, 0.13], [0.345, 0.17], [0.32, 0.215], [0.265, 0.235], [0.265, 0.25], [0.28, 0.26], [0.28, 0.285], [0.26, 0.3], [0, 0.3]], { seg: n(24, 14) }), petalRing = [];
  const tops = [D.bays[1].beam[0] + 0.1, D.bays[2].beam[0] + 0.1], shaft = (h) => K.lathe([[0, 0], [COL.r, 0], ...range(7, (i) => [COL.r * (1 - 0.1 * (i / 6) ** 1.6), h * (i + 1) / 7]), [0, h]], { seg: n(28, 14) }), at4 = COL.x.flatMap((x, i) => [-x, x].map((c) => [c, i]));
  for (const [x] of at4) for (let i = 0; i < 12; i++) petalRing.push(new THREE.Matrix4().multiply(T(x, floor + 0.225, COL.z)).multiply(turn(i * 30)).multiply(T(0, 0, 0.29)).multiply(new THREE.Matrix4().makeRotationX(-2.75)).multiply(new THREE.Matrix4().makeScale(0.17, 0.12, 0.12)));
  m.part('Columns', { zh: '石柱', step: 'form', tech: '車削：收分', explode: [0, 0, 2.6] }, ...at4.map(([x, i]) => at(mesh(stoneUV(shaft(tops[i] - floor - COL.base), 0.8), bluestone), [x, floor + COL.base, COL.z])));
  m.part('ColumnBases', { zh: '柱珠', tech: '車削＋蓮瓣陣列', explode: [0, -0.5, 2.6] }, K.instances(stoneUV(footing, 0.8), granite, at4.map(([x]) => T(x, floor, COL.z))), K.instances(petalGeo(), mat.paint('#a39c8e', { side: THREE.DoubleSide, roughness: 0.8 }), petalRing));
  // couplet boards on the outer pair
  const verse = (s) => { const t = K.texture(K.canvas(160, 860, (g) => { g.fillStyle = '#171413'; g.fillRect(0, 0, 160, 860); g.fillStyle = '#e2b04a'; g.font = `900 122px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; [...s].forEach((c, i) => g.fillText(c, 80, 118 + i * 208)); }), { color: true, wrap: false }); return mat.lacquer('#ffffff', { map: t, roughness: 0.4, clearcoat: 0.6 }); };
  m.part('Couplets', { zh: '楹聯板', step: 'detail', tech: '擠出＋文字貼圖', explode: [0, 0, 3.8] }, ...[['風調雨順', 1], ['國泰民安', -1]].flatMap(([s, k]) => [mesh(xf(panel(0.3, 1.62), { p: [k * COL.x[1], 2.32, COL.z + COL.r + 0.01] }), verse(s)), mesh(K.sweep(K.rrect(0.31, 1.63, 0.035, 3).map(([x, y]) => [x + k * COL.x[1], y + 2.32, COL.z + COL.r + 0.022]), { r: 0.014, closed: true, raw: true, ring: 6 }), gold)]));

  // ---------------------------------------------------------------- 6. dragons on the inner pair
  const skinTone = { skin: ['#98a294', '#c9cdb9'], scale: ['#8b978a', '#b9c0ac'] }, ca = new THREE.Color(), cb = new THREE.Color();
  const stoneTone = (kind, u, belly) => ca.set(skinTone[kind][0]).lerp(cb.set(skinTone[kind][1]), belly).clone();
  for (const k of [-1, 1]) {
    const X = k * COL.x[0], grip = (u, da, dy) => { const p = dragonAt(u, 1), a = Math.atan2(p[0], p[2]) + da, q = COL.r * 0.97; return { paw: [k * q * Math.sin(a), p[1] + dy, q * Math.cos(a)], n: [k * Math.sin(a), 0, Math.cos(a)] }; };
    const d = dragon({ path: (u) => dragonAt(u, k), out: (u, p) => [p.x, 0.25 * smooth(0.2, 0, u), p.z], r: dragonR, n: n(98, 50), ring: n(10, 7), tone: stoneTone, scale: 1.4 / detail ** 0.6, cell: 0.047 / detail ** 0.7,
      head: { at: [k * D.dragon.head[0], D.dragon.head[1] - 0.04, D.dragon.head[2] - 0.03], look: [-k * 0.8, 0.02, 0.62], size: 0.42 },
      legs: [{ u: 0.2, side: k, ...grip(0.2, 0.55, 0.42), knee: 0.2 }, { u: 0.27, side: -k, ...grip(0.27, -0.35, -0.24), knee: 0.16 }, { u: 0.6, side: k, ...grip(0.6, 0.45, 0.4), knee: 0.17 }, { u: 0.68, side: -k, ...grip(0.68, -0.3, -0.36), knee: 0.15 }] });
    const wisp = K.warp(cloud(), ([x, y, z]) => { const a = x * 0.24 / COL.r, q = COL.r * 0.97 + z * 0.34; return [q * Math.sin(a), y * 0.24, q * Math.cos(a)]; }), clouds = range(5, (i) => T(0, floor + 0.62 + i * 0.56, 0).multiply(turn(i * 125 + (k > 0 ? 40 : 100)))); // clouds bent round the shaft
    m.part(k > 0 ? 'DragonL' : 'DragonR', { zh: k > 0 ? '龍柱（左）' : '龍柱（右）', step: 'detail', tech: '沿螺旋線放樣，鱗片陣列，龍首用距離場', at: [X, 0, COL.z], explode: [0, 0, 4.4], note: '背脊方向取柱心向外的方向，鱗、鰭、腿都由同一個座標架放上去' },
      mesh(d.skin, dragonStone), K.instances(d.scaleGeo, scaleStone, d.scales), K.instances(d.spikeGeo, mat.paint('#5f7f6c', { roughness: 0.5 }), d.spikes), mesh(d.mane, mat.paint('#6d8a76', { roughness: 0.5, clearcoat: 0.3 })), mesh(d.horn, gold), mesh(d.tooth, mat.paint('#efe9d8')), mesh(d.eye, gold), mesh(d.pupil, ink), mesh(d.tongue, mat.paint('#b3282a')), K.instances(wisp, scaleStone, clouds.map((q) => ({ m: q, color: '#7d8982' }))));
  }

  // ---------------------------------------------------------------- 7. the bay generator: one row of D.bays -> beam, painted panel, brackets, purlin
  const gong = (w, h = 0.15, d = 0.085) => K.extrude([[-w / 2, h], [w / 2, h], [w / 2, h * 0.66], ...range(5, (i) => { const a = i / 4 * Math.PI / 2; return [w / 2 - w * 0.26 * (1 - Math.cos(a)) - 0.004, h * 0.66 * (1 - Math.sin(a))]; }).slice(1), ...range(5, (i) => { const a = (1 - i / 4) * Math.PI / 2; return [-w / 2 + w * 0.26 * (1 - Math.cos(a)) + 0.004, h * 0.66 * (1 - Math.sin(a))]; }).slice(0, 4), [-w / 2, h * 0.66]], d, { bevel: 0.008, bevelSeg: 1 });
  const dou = K.mould(K.rrect(0.13, 0.13, 0), [[-0.035, 0], [0, 0.05], [0, 0.1]], { crease: 25 }), widths = [0, 1, 2].map((i) => 0.68 * (0.42 + 0.29 * i)), gongs = widths.map((w) => gong(w)), gongList = [[], [], []], douList = [];
  const beamGeo = (x0, x1, y0, y1, z, t = 0.3) => run(range(9, (i) => { const u = i / 8, w = 1 - 0.1 * (2 * u - 1) ** 8, sag = 0.02 * (1 - (2 * u - 1) ** 2); return K.superellipse(t / 2 * w, (y1 - y0) / 2 * w, 3.4, 16).map(([a, b]) => [lerp(x0, x1, u), (y0 + y1) / 2 + b + sag, z + a]); }), { crease: 50 });
  const beams = [], panels = [], braces = [], purlins = [], gilt = [];
  for (const b of D.bays) {
    const r = RF[b.roof], [y0, y1] = b.beam, mid = (b.x0 + b.x1) / 2, w = b.x1 - b.x0;
    for (const F of [1, -1]) { // front and back rows are the same bay, the back one sits on the wall
      const z = F > 0 ? COL.z : W.back - 0.05; beams.push(beamGeo(b.x0 - 0.1, b.x1 + 0.1, y0, y1, z)); panels.push(xf(panel(w - 1.0, (y1 - y0) * 0.62), { r: [0, F > 0 ? 0 : 180, 0], p: [mid, (y0 + y1) / 2 + 0.018, z + F * 0.142] }));
      for (let i = 0; i < b.sets; i++) { const x = lerp(b.x0, b.x1, (i + 1) / (b.sets + 1)), u = roofY(r, Math.abs(x), z) - 0.2, h = (u - y1) / 3;
        for (let j = 0; j < 3; j++) { const y = y1 + 0.02 + h * j, s = widths[j]; gongList[j].push(mat4({ p: [x, y + h - 0.15, z] })); if (F > 0) gongList[j].push(mat4({ p: [x, y + h - 0.15, z], r: [0, 90, 0], s: [1.15, 1, 1] })); for (const q of j ? [-1, 0, 1] : [0]) douList.push(mat4({ p: [x + q * widths[Math.max(0, j - 1)] * 0.42, y - 0.02 + (h - 0.15 - 0.1) , z], s: [1, 1, 1] })); if (j && F > 0) for (const q of [-1, 1]) douList.push(mat4({ p: [x, y - 0.02 + (h - 0.25), z + q * widths[j - 1] * 0.48] })); } }
      for (const [zz, d, R0] of [[z, 0.17, 0.075], ...(F > 0 ? [[D.posts.z, 0.17, 0.062]] : [])]) purlins.push(K.sweep(range(9, (i) => { const x = lerp(b.x0 - 0.12, b.x1 + 0.12, i / 8); return [x, roofY(r, Math.abs(x), zz) - 0.11 - R0, zz]; }), { r: R0, seg: n(10, 6), ring: n(8, 6) }));
    }
    for (const [x, k] of [[b.x0, 1], [b.x1, -1]]) { // carved braces in the corners below the beam
      const o = [[0.2, 0], [0.86, 0], [0.8, -0.09], [0.66, -0.1], [0.56, -0.15], [0.52, -0.25], [0.43, -0.31], [0.35, -0.34], [0.32, -0.44], [0.2, -0.54]].map(([a, c]) => [x + k * a, y0 + c]); braces.push(xf(K.extrude(K.roundPoly(o, 0.05, 2), 0.09, { bevel: 0.014, bevelSeg: 1 }), { p: [0, 0, COL.z] }));
      gilt.push(...[[0.33, -0.12, 0.09, 1], [0.55, -0.07, 0.06, -1], [0.3, -0.31, 0.07, -1], [0.71, -0.05, 0.04, 1]].map(([a, c, q, s]) => xf(volute(q, 1.2, { r: q * 0.2, dir: s * k, seg: 11, ring: 4 }), { p: [x + k * a, y0 + c, COL.z + 0.052] })));
    }
  }
  for (const [x, i] of at4) beams.push(run(range(9, (j) => { const u = j / 8; return K.superellipse(0.1, 0.15, 3.4, 14).map(([a, b]) => [x + a, tops[i] + 0.02 + b + 0.05 * Math.sin(Math.PI * u), lerp(W.front, COL.z, u)]); }), { crease: 50 })); // ties from the porch wall to the columns
  m.part('Beams', { zh: '通樑與桁', tech: '開間表＋放樣', explode: [0, 1.5, 2.6] }, mesh(merge(...beams, ...purlins), red), mesh(merge(...panels), painted));
  m.part('Braces', { zh: '雀替', step: 'detail', tech: '擠出＋渦卷掃掠', explode: [0, 0.7, 3.4] }, mesh(merge(...braces), red), mesh(merge(...gilt), gold));
  m.part('Brackets', { zh: '斗栱', tech: '陣列：兩種零件重複', explode: [0, 2.5, 2.6], note: '斗和栱各一個幾何，一組三層，數量由開間表的 sets 決定' }, ...gongs.map((g, j) => K.instances(g, j % 2 ? timber : field, gongList[j])), K.instances(dou, goldDull, douList));
  // arms that step out from each column to the hanging posts
  { const arms = [], blocks = [], posts = [], rings = [], F = new Porcelain(17);
    for (const [x, i] of at4) {
      const r = i ? SIDE : MID, base = i ? D.bays[2].beam[1] : D.bays[1].beam[1], under = (z) => roofY(r, Math.abs(x), z) - 0.115, reach = D.posts.z - COL.z; // the arms climb to just under the eave
      for (let j = 0; j < 3; j++) { const L = reach * (j + 1) / 3 + 0.1, y = lerp(base + 0.02, under(D.posts.z) - 0.42, j / 2), o = [[-0.22, 0.15], [L, 0.15], [L + 0.05, 0.11], [L + 0.02, 0.05], [L - 0.06, 0.07], [L - 0.14, 0], [-0.22, 0]]; arms.push(xf(K.extrude(K.roundPoly(o, 0.03, 2), 0.1, { bevel: 0.012, bevelSeg: 1 }), { r: [0, -90, 0], p: [x, y, COL.z] })); blocks.push(mat4({ p: [x, y + 0.15, COL.z + L - 0.1], s: 0.9 })); }
      const top = under(D.posts.z) + 0.03, y0 = (i ? 3.45 : 4.1), z = D.posts.z; posts.push(xf(K.lathe([[0.06, y0 + 0.24], [0.06, top]], { seg: 8, crease: 10 }), { p: [x, 0, z] })); rings.push(...[y0 + 0.21, y0 + 0.4].map((y) => xf(K.lathe([[0.05, 0], [0.095, 0.004], [0.1, 0.02], [0.085, 0.034], [0.06, 0.04]], { seg: 16 }), { p: [x, y, z] })), xf(K.lathe([[0, 0], [0.03, 0.02], [0.045, 0.08], [0.05, 0.2]], { seg: 12 }), { p: [x, y0 - 0.0, z] }));
      for (const [c, a0, tilt, s, y] of [[10, 0, 0.55, 0.2, 0.22], [8, 0.4, 0.28, 0.2, 0.2], [6, 0.1, 0.1, 0.2, 0.17]]) for (let q = 0; q < c; q++) F.petal(T(x, y0 + y, z).multiply(new THREE.Matrix4().makeRotationX(Math.PI)).multiply(turn(q * 360 / c + a0 * 57)).multiply(T(0, 0, 0.045)), 0, 0, 0, 0, tilt, s, tilt > 0.5 ? GLAZE.pink : tilt > 0.2 ? GLAZE.rose : GLAZE.cream, 0.75);
    }
    m.part('HangingPosts', { zh: '出栱與吊筒', tech: '擠出＋車削＋蓮瓣陣列', explode: [0, 1.6, 4.0] }, mesh(merge(...arms, ...posts), red), K.instances(dou, goldDull, blocks), mesh(merge(...rings), gold), ...F.meshes(porcelain)); }

  // ---------------------------------------------------------------- 8. roofs: deck, tiles, verges. One pass per roof
  const lift = { M: 5.0, L: 3.0, R: 3.0 };
  function roofSet(id, r, k, zh) { // k mirrors the drawn (right-hand) side roof to the other side
    const spread = id === 'M' ? 0 : k * 2.2, E = (y) => [spread, lift[id] + y, 0], [rg, rl] = R.rafters(r, 2.2), put = (o) => { if (k < 0) o.scale.x = -1; return o; };
    // mirroring instances would turn them inside out, so geometry is mirrored and instances get their matrices conjugated
    const inst = (o) => { if (k > 0) return o; const S = new THREE.Matrix4().makeScale(-1, 1, 1), q = new THREE.Matrix4(); o.geometry = flipX(o.geometry); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, q); o.setMatrixAt(i, S.clone().multiply(q).multiply(S)); } o.computeBoundingSphere(); return o; }, geo = (g) => (k < 0 ? flipX(g) : g);
    m.part(`Deck${id}`, { zh: `${zh}屋面`, step: 'form', tech: '單一屋面函式放樣', explode: E(0), note: 'y = f(x, z)，順坡下凹、兩端起翹' }, mesh(geo(R.deck(r, n)), deep));
    m.part(`Eaves${id}`, { zh: `${zh}封簷板與桷`, tech: '沿簷口曲線掃掠＋陣列', explode: E(-0.35) }, mesh(geo(R.fascia(r, n)), red), mesh(geo(R.fascia(r, n, 0.032, [-0.075, -0.045], 0.012)), gold), inst(K.instances(rg, deep, rl)));
    m.part(`Tiles${id}`, { zh: `${zh}筒瓦`, tech: '陣列：每片瓦由屋面函式取位置與法線', explode: E(1.1), note: '筒瓦、板瓦、瓦當、滴水各一個幾何，每片釉色略有不同' }, ...R.tiles(r, n, tile, id.charCodeAt(0)).map(inst));
    // verges with a flower block at each foot
    const F = new Porcelain(id.charCodeAt(0) + 3), plaster = [], strip = [], curls = [], xs = id === 'M' ? [r.x1, r.x0] : [r.x1];
    for (const x of xs) { const o = x > 0 ? 1 : -1, z1 = r.run * 0.9, sec = [[-0.23, -0.02], [-0.23, 0.08], [-0.2, 0.095], [-0.2, 0.14], [-0.15, 0.19], [-0.06, 0.19], [-0.01, 0.14], [-0.01, 0.095], [0.02, 0.08], [0.02, -0.02]].map(([a, b]) => [a * o, b]);
      plaster.push(R.alongSlope(r, x, sec, n, { z0: -z1, z1, at: x })); for (const q of [0.022, -0.232]) strip.push(R.alongSlope(r, x, [[q * o, 0.0], [q * o, 0.06], [(q + (q > 0 ? 0.006 : -0.006)) * o, 0.06], [(q + (q > 0 ? 0.006 : -0.006)) * o, 0.0]], n, { z0: -z1, z1, at: x }));
      for (const s of [1, -1]) { const z = s * (r.run - 0.2), y = roofY(r, x, z), cx = x - o * 0.105; plaster.push(xf(K.mould(K.rrect(0.25, 0.42, 0.015, 1), [[0.012, -0.12], [0.012, 0.0], [0, 0.012], [0, 0.25], [0.02, 0.262], [0.025, 0.3], [0.01, 0.315], [-0.02, 0.33]]), { p: [cx, y, z] }));
        const out = T(x + o * 0.024, y + 0.13, z).multiply(turn(90 * o)), front = T(cx, y + 0.13, z + s * 0.214).multiply(turn(s > 0 ? 0 : 180)); for (const M of [out, front]) F.flower(M, 0.115, id === 'M' ? GLAZE.gold : GLAZE.pink, GLAZE.cream).leaves(M, 0.115, [2.2, -2.2, 1.0, -1.0], GLAZE.leaf, 0.85, 0.8);
        curls.push(xf(K.merge(volute(0.15, 1.5, { r: 0.032, dir: 1, start: Math.PI, inner: 0.2, seg: 18, ring: 6 }), K.sweep([[-0.15, 0, 0], [-0.15, -0.07, 0], [-0.1, -0.14, 0], [0.02, -0.17, 0]], { r: (t) => 0.034 + 0.01 * t, seg: 6, ring: 6 })), { r: [0, 90, 0], p: [cx, y + 0.49, z + s * 0.02], s: [s, 1, 1] })); for (const [a, l] of [[-0.75, 0.2], [-0.3, 0.27], [0.3, 0.27], [0.75, 0.2]]) F.petal(T(cx, y + 0.3, z - s * 0.13).multiply(turn(s > 0 ? 0 : 180)), 0, 0, 0, a, -0.3, l, GLAZE.leaf, 0.42); } }
    const mirrored = (o) => (k < 0 ? inst(o) : o);
    m.part(`Verge${id}`, { zh: `${zh}規帶與牌頭`, tech: '沿屋面函式掃掠＋剪黏', explode: E(1.9) }, mesh(geo(merge(...plaster)), mortar), mesh(geo(merge(...strip)), field), mesh(geo(merge(...curls)), goldDull), ...F.meshes(porcelain).map(mirrored));
    // main ridge with its cut-porcelain field
    const q = id === 'M' ? RG.mid : RG.side, g = R.ridge(q, r, id === 'M' ? 0 : 1, n), G = new Porcelain(id.charCodeAt(0) + 9), vines = [];
    m.part(`Ridge${id}`, { zh: `${zh}正脊與燕尾`, step: 'form', tech: '沿脊線放樣，前後兩半在尾端張開', explode: E(2.7) }, mesh(geo(g.mortar), mortar), mesh(geo(g.field), field), mesh(geo(g.line), gold));
    const spots = id === 'M' ? range(7, (i) => (i - 3) * (q.edge - 0.35) / 3) : range(5, (i) => q.from + 0.4 + (q.edge - 0.75 - q.from) * i / 4), size = (x) => (ridgeTop(q, x) - ridgeBottom(q, r, x) - 0.24) * 0.5, mid = (x) => (ridgeTop(q, x) + ridgeBottom(q, r, x)) / 2 + 0.02, pair = [[GLAZE.pink, GLAZE.rose], [GLAZE.gold, GLAZE.cream], [GLAZE.cream, GLAZE.rose], [GLAZE.blue, '#a8d0ea']];
    for (const s of [1, -1]) { const M = (x) => { const a = Math.atan2(mid(x + 0.05) - mid(x - 0.05), 0.1); return T(x, mid(x), s * (q.w / 2 + 0.004)).multiply(turn(s > 0 ? 0 : 180)).multiply(roll(s * a)); };
      spots.forEach((x, i) => { const c = pair[id === 'M' ? [0, 1, 3, 0, 3, 1, 0][i] : [1, 0, 3, 1, 0][i]], f = size(x); G.flower(M(x), f, ...c); for (const e of [-1, 1]) { G.leaves(M(x), f, [e * 1.2, e * 1.57, e * 1.95], GLAZE.jade, 1.0, 0.95); G.leaves(M(x), f, [e * 0.7, e * 2.45], GLAZE.leaf, 0.85, 0.6); } });
      for (let i = 0; i < spots.length - 1; i++) { const a = spots[i], b = spots[i + 1]; vines.push(K.sweep(range(9, (j) => { const x = lerp(a, b, j / 8); return [x, mid(x) + size(x) * 0.55 * Math.sin(TAU * j / 8), s * (q.w / 2 + 0.006)]; }), { r: 0.013, seg: 18, ring: 5 })); for (const [f, e] of [[0.36, 1], [0.64, -1]]) { const x = lerp(a, b, f); G.leaves(M(x), size(x) * 0.9, [e * 0.6, e * 2.2 - 0.4], GLAZE.leaf, 0.25, 0.75); G.dot(M(x), 0, 0, 0.02, 0.03, GLAZE.gold); } } }
    m.part(`Porcelain${id}`, { zh: `${zh}剪黏花飾`, step: 'detail', tech: '瓷片陣列：沿脊線取點與斜率', explode: [spread, lift[id] + 2.7, 1.1] }, ...G.meshes(porcelain).map(mirrored), mesh(geo(merge(...vines)), jade));
  }
  roofSet('M', MID, 1, '明間'); roofSet('L', SIDE, 1, '左次間'); roofSet('R', SIDE, -1, '右次間');
  // the wall that shows where the middle roof stands higher than its neighbours
  { const step = [], trim = [], F = new Porcelain(41); for (const k of [-1, 1]) { const zE = SIDE.run - 0.12, Z = range(n(30, 12), (i, N) => lerp(-zE, zE, i / (N - 1))), lo = (z) => roofY(SIDE, 2.06, z), hi = (z) => roofY(MID, MID.x1, z) - 0.115; step.push(run(Z.map((z) => [[k * 2.0, lo(z) - 0.1, z], [k * 2.12, lo(z) - 0.1, z], [k * 2.12, hi(z), z], [k * 2.0, hi(z), z]])));
      for (const f of [(z) => lo(z) + 0.1, (z) => hi(z) - 0.1]) trim.push(run(Z.map((z) => [[k * 2.1, f(z) - 0.035, z], [k * 2.15, f(z) - 0.035, z], [k * 2.15, f(z) + 0.035, z], [k * 2.1, f(z) + 0.035, z]]))); for (const s of [1, -1]) trim.push(box(Math.min(k * 1.96, k * 2.17), Math.max(k * 1.96, k * 2.17), lo(zE) - 0.05, hi(zE) + 0.02, s * zE - 0.07, s * zE + 0.07));
      for (const z of [-2.8, -1.9, -1.0, 1.0, 1.9, 2.8]) { const M = T(k * 2.125, (lo(z) + hi(z)) / 2, z).multiply(turn(90 * k)); F.flower(M, 0.12, GLAZE[['pink', 'gold'][Math.round(Math.abs(z) * 10) % 2]], GLAZE.cream).leaves(M, 0.12, [1.57, -1.57, 1.0, -1.0], GLAZE.leaf, 1.0, 1.0); } }
    m.part('RaisedWall', { zh: '升起處的脊牆', tech: '夾在兩個屋面函式之間', explode: [0, 3.6, 0] }, mesh(merge(...step), field), mesh(merge(...trim), mortar), ...F.meshes(porcelain)); }

  // ---------------------------------------------------------------- 9. pearl and dragons on the middle ridge
  { const y0 = RG.mid.y0, green = { skin: ['#3f9a63', '#e9c75a'], scale: ['#1f7a4c', '#7fc46a'] }, tone = (kind, u, b) => ca.set(green[kind][0]).lerp(cb.set(green[kind][1]), b).clone(), glazed = mat.lacquer('#ffffff', { vertexColors: true, roughness: 0.35, clearcoatRoughness: 0.15 });
    const tongues = [[-0.17, 0.0], [-0.27, 0.12], [-0.21, 0.13], [-0.3, 0.32], [-0.18, 0.27], [-0.19, 0.5], [-0.08, 0.38], [0, 0.66]], flameOut = (q) => K.spline([...tongues, ...tongues.slice(0, -1).reverse().map(([x, y]) => [-x, y])], true).points(n(64, 32)).map(([x, y]) => [x * q, 0.12 + (y - 0.12) * q]), blaze = (q, t, z) => xf(K.extrude(flameOut(q), t, { bevel: 0.012, bevelSeg: 1 }), { p: [0, y0 + 0.17, z] });
    m.part('Pearl', { zh: '火珠', step: 'detail', tech: '車削＋瓷片', explode: [0, lift.M + 4.2, 0] }, at(mesh(K.lathe([[0, 0], [0.17, 0], [0.17, 0.03], [0.1, 0.06], [0.07, 0.1], [0.1, 0.15], [0.12, 0.17], [0, 0.17]], { seg: 20 }), gold), [0, y0 - 0.01, 0]), at(mesh(K.ball(0.135, n(24, 12)), mat.lacquer('#c9201a', { roughness: 0.2 })), [0, y0 + 0.29, 0]), mesh(blaze(1, 0.05, 0), mat.lacquer('#c8371a')), mesh(merge(blaze(0.72, 0.09, 0), xf(K.torus(0.15, 0.016, { seg: 24, ring: 6 }), { p: [0, y0 + 0.29, 0] })), gold));
    for (const k of [-1, 1]) { const path = (u) => { const x = 0.6 + u * 1.2; return [k * x, ridgeTop(RG.mid, x) + 0.15 + 0.1 * Math.sin(u * 9.5 + 1.2) + 0.1 * u + 0.12 * smooth(0.16, 0, u), 0.05 * Math.sin(u * 8)]; }, foot = (x, z) => ({ paw: [k * x, ridgeTop(RG.mid, x) + 0.005, z], n: [0, 1, 0] });
      const d = dragon({ path, out: () => [0, 1, 0], r: (u) => 0.066 * (0.85 + 0.15 * K.clamp(u / 0.2)) * (1 - K.clamp((u - 0.4) / 0.6) ** 1.6 * 0.8), n: n(46, 26), ring: n(8, 6), tone, scale: 1.65 / detail ** 0.6, cell: 0.088 / detail ** 0.6, finH: 1.3, head: { at: [k * 0.55, ridgeTop(RG.mid, 0.6) + 0.4, 0], look: [-k, -0.12, 0.12], size: 0.34 },
        legs: [{ u: 0.2, side: 1, ...foot(0.72, 0.13), knee: 0.09 }, { u: 0.24, side: -1, ...foot(0.86, -0.13), knee: 0.09 }, { u: 0.62, side: 1, ...foot(1.28, 0.13), knee: 0.09 }, { u: 0.66, side: -1, ...foot(1.4, -0.13), knee: 0.09 }] });
      m.part(k > 0 ? 'RidgeDragonL' : 'RidgeDragonR', { zh: '脊上小龍', step: 'detail', tech: '同一個龍函式，換路徑與釉色', explode: [k * 0.9, lift.M + 4.2, 0] }, mesh(d.skin, glazed), K.instances(d.scaleGeo, porcelain, d.scales), K.instances(d.spikeGeo, mat.lacquer('#d9472b'), d.spikes), mesh(merge(d.mane), mat.lacquer('#e07b2c')), mesh(merge(d.horn, d.eye), gold), mesh(merge(d.tooth), mat.paint('#f3ead2')), mesh(d.pupil, ink), mesh(d.tongue, mat.paint('#b3282a'))); } }

  // ---------------------------------------------------------------- 10. name board
  { const B = D.board, tex = K.texture(K.canvas(1024, 372, (g) => { g.fillStyle = '#15110f'; g.fillRect(0, 0, 1024, 372); g.fillStyle = '#e8b84c'; g.font = `900 206px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; [...'合境平安'].forEach((c, i) => g.fillText(c, 154 + i * 239, 190)); }), { color: true, wrap: false }), F = [];
    const edge = K.rrect(B.w, B.h, 0.05, 3), scallop = range(34, (i) => { const p = K.even([...edge, edge[0]], 35)[i]; return mat4({ p: [p[0], p[1], 0.03], r: [90, 0, 0], s: 1 }); });
    const b = m.part('NameBoard', { zh: '匾額', step: 'detail', tech: '擠出＋文字貼圖', at: [0, B.y, B.z], explode: [0, 1.9, 5.2] }); b.rotation.x = 0.14;
    b.add(mesh(xf(panel(B.w - 0.16, B.h - 0.16), { p: [0, 0, 0.0] }), mat.lacquer('#ffffff', { map: tex, roughness: 0.35 })), mesh(K.extrude(edge, 0.07, { holes: [K.rrect(B.w - 0.18, B.h - 0.18, 0.02, 2)], bevel: 0.02 }), gold), mesh(xf(K.box(B.w - 0.05, B.h - 0.05, 0.03), { p: [0, 0, -0.03] }), ink), K.instances(K.lathe([[0.034, 0], [0.028, 0.014], [0, 0.024]], { seg: 8 }), gold, scallop)); }

  // ---------------------------------------------------------------- 11. lanterns: each hangs from its own pivot, the tassel from a second one
  const lampMat = mat.paint('#ffffff', { map: lanternTexture(), emissive: '#ff3a1c', emissiveMap: lanternTexture(true), emissiveIntensity: 0.5, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.4 }), silk = mat.cloth('#d8a02e'), lamps = m.part('Lanterns', { zh: '燈籠', step: 'detail', tech: '車削＋貼圖，各自的吊點', explode: [0, -0.5, 5.6] }), swing = [];
  for (const L of D.lanterns) for (const k of [-1, 1]) {
    const r = L.r, hang = (L.x < COL.x[0] ? D.bays[1] : D.bays[2]).beam[0] + 0.02, drop = hang - L.y, pivot = new THREE.Group(), tail = new THREE.Group(); pivot.position.set(k * L.x, hang, COL.z + 0.3); tail.position.set(0, -drop - r * 0.88, 0);
    const skin = K.surface((u, v) => { const a = v * TAU, b = lerp(-1.18, 1.18, u), q = r * Math.cos(b) ** 0.62 * (1 - 0.03 * (0.5 - 0.5 * Math.cos(a * 16)) * Math.cos(b)); return [Math.sin(a) * q, Math.sin(b) * r * 0.9, Math.cos(a) * q]; }, n(10, 7), n(35, 25), { closeV: true, flip: true, uv: (u, v) => [v * 2 + 0.5, u] });
    const cap = K.lathe([[r * 0.3, 0], [r * 0.52, 0.0], [r * 0.54, r * 0.05], [r * 0.5, r * 0.1], [r * 0.42, r * 0.12], [r * 0.4, r * 0.2], [r * 0.3, r * 0.22], [0, r * 0.22]], { seg: n(14, 9) });
    pivot.add(at(mesh(skin, lampMat), [0, -drop, 0]), at(mesh(merge(xf(cap.clone(), { p: [0, r * 0.82, 0] }), xf(cap.clone(), { r: [180, 0, 0], p: [0, -r * 0.82, 0] }), K.sweep([[0, r * 0.95, 0], [0, drop, 0]], { r: 0.009, raw: true, ring: 5 }), xf(K.torus(0.03, 0.007, { seg: 14, ring: 5 }), { p: [0, r * 1.12, 0] })), gold), [0, -drop, 0]), tail);
    tail.add(mesh(merge(xf(K.ball(r * 0.1, 10), { p: [0, -r * 0.2, 0] }), K.sweep([[0, 0.02, 0], [0, -r * 0.3, 0]], { r: 0.008, raw: true, ring: 5 })), gold), mesh(K.lathe([[r * 0.04, -r * 0.28], [r * 0.12, -r * 0.34], [r * 0.12, -r * 0.42], [r * 0.09, -r * 0.46], [r * 0.13, -r * 0.8], [r * 0.16, -r * 1.12], [0, -r * 1.1]].reverse(), { seg: 12 }), silk)); lamps.add(pivot); swing.push([pivot, tail, L.x * k]);
  }

  // ---------------------------------------------------------------- 12. drum stones, lions, censer
  { const u = D.drum, drum = xf(K.lathe([[0, -0.12], [u.r * 0.86, -0.12], [u.r * 0.9, -0.1], [u.r, -0.085], [u.r * 1.02, -0.04], [u.r * 1.02, 0.04], [u.r, 0.085], [u.r * 0.9, 0.1], [u.r * 0.86, 0.12], [0, 0.12]].reverse().map(([a, b]) => [a, -b]), { seg: n(44, 18) }), { r: [0, 0, 90] }), shell = merge(...[-1, 1].map((k) => xf(volute(u.r * 0.74, 2.6, { r: 0.026, dir: k, seg: n(36, 20), ring: 5, bulge: 0.05 }), { r: [0, 90 * k, 0], p: [k * 0.12, 0, 0] }))), nails = range(20, (i) => i).flatMap((i) => [-1, 1].map((k) => mat4({ p: [k * 0.075, u.r * 1.0 * Math.cos(i / 20 * TAU), u.r * 1.0 * Math.sin(i / 20 * TAU)], s: 0.02 })));
    const foot = merge(xf(K.mould(K.rrect(0.32, 0.86, 0.015, 1), [[0.02, 0], [0.02, 0.07], [0, 0.085], [-0.025, 0.1], [-0.025, 0.2], [0, 0.215], [0.01, 0.23], [0.01, 0.29]]), {}), xf(K.extrude(K.roundPoly([[-0.4, 0], [0.4, 0], [0.34, 0.16], [0.2, 0.14], [0, 0.06], [-0.2, 0.14], [-0.34, 0.16]], 0.04, 2), 0.24, { bevel: 0.015 }), { r: [0, 90, 0], p: [0, 0.28, 0] }));
    m.part('Drums', { zh: '抱鼓石', tech: '車削＋渦卷掃掠', explode: [0, 0, 3.2] }, ...[-1, 1].flatMap((k) => [at(mesh(stoneUV(drum.clone(), 0.6), lionStone), [k * u.x, floor + 0.28 + u.r + 0.06, u.z]), at(mesh(shell.clone(), lionStone), [k * u.x, floor + 0.34 + u.r, u.z]), at(mesh(stoneUV(foot.clone()), granite), [k * u.x, floor, u.z]), at(K.instances(K.ball(1, 5), lionStone, nails), [k * u.x, floor + 0.34 + u.r, u.z])])); }
  { const L = D.lion, g = lion(0.037 / detail ** 0.7), [w, h, d] = L.ped, ped = stoneUV(K.mould(K.rrect(w, d, 0.02, 2), [[0.03, 0], [0.03, 0.07], [0.012, 0.085], [-0.015, 0.11], [-0.015, h - 0.13], [0.0, h - 0.11], [0.03, h - 0.085], [0.03, h - 0.015], [0.018, h]])), relief = stoneUV(merge(...[0, 90, 180, 270].map((r) => xf(merge(K.extrude(K.rrect(r % 180 ? d - 0.16 : w - 0.14, h - 0.2, 0.02, 1), 0.02, { holes: [K.rrect(r % 180 ? d - 0.22 : w - 0.2, h - 0.26, 0.015, 1)] }), xf(cloud(), { p: [-0.05, 0.0, 0.0], s: 0.2 })), { r: [0, r, 0], p: r === 0 ? [0, h / 2, d / 2 - 0.005] : r === 180 ? [0, h / 2, -d / 2 + 0.005] : [(r === 90 ? 1 : -1) * (w / 2 - 0.005), h / 2, 0] })))), s = L.h / 0.98;
    for (const k of [-1, 1]) { const F = (q) => (k < 0 ? flipX(q) : q.clone());
      m.part(k > 0 ? 'LionL' : 'LionR', { zh: k > 0 ? '石獅（左）' : '石獅（右）', step: 'detail', tech: '距離場融合＋鬃毛渦卷陣列', at: [k * L.x, court.y, L.z], explode: [k * 1.2, 0, 2.6] }, mesh(merge(ped.clone(), relief.clone()), granite), at(mesh(F(g.stone), lionStone), [0, h, 0], [0, 0, 0], s), at(mesh(merge(F(g.collar)), mat.paint('#a3211c', { roughness: 0.6 })), [0, h, 0], [0, 0, 0], s), at(mesh(F(g.eye), ink), [0, h, 0], [0, 0, 0], s)); } }
  { const B = D.burner, r = B.r, body = K.lathe([[0, 0.24], [r * 0.45, 0.25], [r * 0.8, 0.31], [r * 0.98, 0.43], [r * 1.0, 0.54], [r * 0.93, 0.66], [r * 0.84, 0.72], [r * 0.83, 0.755], [r * 0.95, 0.8], [r * 1.0, 0.82], [r * 1.0, 0.89], [r * 0.95, 0.91], [r * 0.86, 0.91], [r * 0.84, 0.88], [0, 0.86]], { seg: n(44, 20) }), leg = K.sweep([[0, 0.36, r * 0.72], [0, 0.27, r * 0.92], [0, 0.15, r * 0.88], [0, 0.06, r * 0.72], [0, 0.0, r * 0.86]], { r: (t) => 0.085 - 0.045 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (t > 0.2 ? 1 : t * 5), seg: n(16, 10), ring: 8 }), mask = merge(xf(K.ball(0.07, 12), { s: [1, 0.85, 0.7], p: [0, 0.38, r * 0.96] }), ...[-1, 1].map((k) => xf(volute(0.05, 1.1, { r: 0.012, dir: k, seg: 14 }), { p: [k * 0.05, 0.42, r * 1.02] })));
    const ear = K.extrude(K.roundPoly([[r * 0.88, 0.78], [r * 1.3, 0.84], [r * 1.34, 1.02], [r * 1.18, B.h + 0.02], [r * 1.02, B.h], [r * 1.18, 1.0], [r * 1.12, 0.92], [r * 0.88, 0.88]], 0.05, 3), 0.1, { bevel: 0.018 }), key = range(28, (i) => mat4({ p: [Math.sin(i / 28 * TAU) * r * 1.0, 0.855, Math.cos(i / 28 * TAU) * r * 1.0], r: [0, i / 28 * 360, 0] })), relief = [];
    for (const a of [0, 120, 240]) relief.push(xf(merge(xf(volute(0.12, 1.6, { r: 0.018, seg: 18, ring: 5 }), { p: [-0.13, 0.55, r * 0.985] }), xf(volute(0.12, 1.6, { r: 0.018, dir: -1, start: Math.PI, seg: 18, ring: 5 }), { p: [0.13, 0.55, r * 0.985] }), xf(K.ball(0.05, 12), { s: [1, 1, 0.5], p: [0, 0.56, r * 1.0] })), { r: [0, a, 0] }));
    const sticks = range(9, (i) => { const a = i * 2.4, q = 0.02 + 0.018 * i; return K.sweep([[Math.sin(a) * q * 0.6, 0.86, Math.cos(a) * q * 0.6], [Math.sin(a) * q * 1.3, B.h + 0.02 - i * 0.008, Math.cos(a) * q * 1.3]], { r: 0.005, raw: true, ring: 5 }); });
    m.part('Censer', { zh: '天公爐', step: 'detail', tech: '車削＋掃掠＋陣列', at: [0, court.y, B.z], explode: [0, 0, 3.4] }, mesh(merge(body, ...[60, 180, 300].map((a) => xf(merge(leg.clone(), mask.clone()), { r: [0, a, 0] })), ear, flipX(ear)), bronze), mesh(merge(...relief), gold), K.instances(K.box(0.05, 0.035, 0.012), gold, key), mesh(xf(K.cyl(r * 0.83, 0.02, { seg: 32 }), { p: [0, 0.865, 0] }), mat.paint('#b9ab93', { roughness: 1 })), mesh(merge(...sticks), mat.paint('#a8231d')), K.instances(K.ball(0.009, 6), mat.glow('#ff7a2a', { emissiveIntensity: 2.5 }), range(9, (i) => { const a = i * 2.4, q = 0.02 + 0.018 * i; return T(Math.sin(a) * q * 1.3, B.h + 0.024 - i * 0.008, Math.cos(a) * q * 1.3); }))); }

  // the kit's clay mode swaps materials but leaves instance colours on; this keeps tiles and petals grey in the grey steps
  m.root.traverse((o) => { if (!o.isInstancedMesh || !o.instanceColor) return; const tones = o.instanceColor; let now = o.material; Object.defineProperty(o, 'material', { get: () => now, set: (x) => { now = x; o.instanceColor = x.isMeshPhysicalMaterial ? tones : null; } }); });
  for (const p of m.parts) if (p.explode) p.explode.multiplyScalar(0.8);

  // ---------------------------------------------------------------- motions
  const wind = 6; // seconds; every lantern keeps a whole number of swings inside it, offset by where it hangs
  m.motion('Lanterns', { zh: '燈籠搖', period: wind }, (t) => { const a = t / wind * TAU; swing.forEach(([p, q, x], i) => { const f = x * 0.55, c = i % 2 ? 2 : 3; p.rotation.z = 0.06 * Math.sin(c * a - f) + 0.02 * Math.sin(a - f * 2); p.rotation.x = 0.085 * Math.sin(2 * a - f * 1.3) + 0.03; q.rotation.z = 0.16 * Math.sin(c * a - f - 0.9); q.rotation.x = 0.2 * Math.sin(2 * a - f * 1.3 - 0.9); }); });
  const openFor = 8; // open, hold, close
  m.motion('Doors', { zh: '開門', period: openFor }, (t) => { const k = smooth(0.3, 3.2, t) - smooth(5.0, 7.8, t); leafs[1].rotation.y = -k * 1.75; leafs[-1].rotation.y = k * 1.75; });
  return m;
}

// ------------------------------------------------------------------ pictures drawn in code

/** Fujian red brick, 1.2 m square: dark kiln stripes slant one way on every other course. */
function brickMaterial() {
  const N = K.noise(12), cols = 5, rows = 18, r = K.rng(8), tone = range(cols * rows, () => r()), [a, b, dark, mortar] = ['#a5452f', '#b9583b', '#5d241b', '#b59a83'].map(K.rgb);
  const at = (u, v) => { const j = Math.floor(v * rows) % rows, x = u * cols + (j % 2) * 0.5, i = Math.floor(x) % cols, fx = x % 1, fy = (v * rows) % 1, edge = Math.min(Math.min(fx, 1 - fx) * 0.24, Math.min(fy, 1 - fy) * 1.2 / rows); return { t: tone[j * cols + i], fx, fy, j, edge }; };
  const map = K.pixels(768, 768, (u, v) => { const q = at(u, v); if (q.edge < 0.0032) return K.mix(mortar, a, 0.25 + N(u * 40, v * 40, 2, 40) * 0.2); const c = K.mix(a, b, q.t + N.fbm(u * 24, v * 24, 1, 3, 24) * 0.5), s = Math.abs(((q.fx + (q.fy - 0.5) * 0.12 * (q.j % 4 < 2 ? 1 : -1)) * 2 + 0.25) % 1 - 0.5); return K.mix(c, dark, q.t > 0.55 ? K.smooth(0.34, 0.44, s) * 0.62 : 0); });
  return mat.paint('#ffffff', { map: K.texture(map, { color: true }), normalMap: K.texture(K.normals(512, 512, (u, v) => K.smooth(0.0015, 0.0055, at(u, v).edge) * 0.8 + N.fbm(u * 30, v * 30, 5, 3, 30) * 0.12, 2.2)), roughness: 0.84 });
}
/** Painted beam: gold-edged cartouche with scrolls and flowers between two banded ends. */
function beamPainting() {
  return K.texture(K.canvas(1024, 192, (g, w, h) => {
    g.fillStyle = C.field; g.fillRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round';
    const band = (x, c, l) => { g.fillStyle = c; g.fillRect(x, 0, l, h); g.fillRect(w - x - l, 0, l, h); }; band(0, '#6a1715', 40); band(40, '#d8a83e', 7); band(47, C.jade, 34); band(81, '#d8a83e', 7);
    for (const s of [0, 1]) for (let i = 0; i < 4; i++) { g.save(); if (s) { g.translate(w, 0); g.scale(-1, 1); } g.fillStyle = ['#e9dcb8', '#c04a5e', '#d8a83e', '#e9dcb8'][i]; g.beginPath(); g.moveTo(88 + i * 30, 0); g.quadraticCurveTo(150 + i * 26, h / 2, 88 + i * 30, h); g.lineTo(100 + i * 30, h); g.quadraticCurveTo(164 + i * 26, h / 2, 100 + i * 30, 0); g.fill(); g.restore(); }
    g.strokeStyle = '#e0b04a'; g.lineWidth = 6; g.beginPath(); for (let i = 0; i <= 80; i++) { const x = lerp(250, w - 250, i / 80), y = h / 2 + 30 * Math.sin(i / 80 * TAU * 3); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    for (let i = 0; i < 6; i++) { const x = lerp(250, w - 250, (i + 0.5) / 6), y = h / 2 + (i % 2 ? 1 : -1) * 30; g.lineWidth = 5; g.beginPath(); for (let j = 0; j < 30; j++) { const a = j / 29 * TAU * 1.4, q = 40 * (1 - j / 34); g.lineTo(x + q * Math.cos(a), y - (i % 2 ? 1 : -1) * 12 + q * 0.8 * Math.sin(a) * (i % 2 ? 1 : -1)); } g.stroke(); }
    for (const [x, c] of [[w / 2, '#d9617a'], [w * 0.35, '#efe4c6'], [w * 0.65, '#efe4c6']]) { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; g.fillStyle = C.jade; g.beginPath(); g.ellipse(x + Math.cos(a + 0.4) * 50, h / 2 + Math.sin(a + 0.4) * 50, 22, 10, a + 0.4, 0, 7); g.fill(); } for (const [q, s] of [[8, 30], [6, 17]]) for (let i = 0; i < q; i++) { const a = i / q * TAU; g.fillStyle = c; g.strokeStyle = '#5a1a18'; g.lineWidth = 2; g.beginPath(); g.ellipse(x + Math.cos(a) * s, h / 2 + Math.sin(a) * s, 17, 12, a, 0, 7); g.fill(); g.stroke(); } g.fillStyle = '#e0b04a'; g.beginPath(); g.arc(x, h / 2, 9, 0, 7); g.fill(); }
    g.strokeStyle = '#e0b04a'; g.lineWidth = 7; g.strokeRect(3.5, 3.5, w - 7, h - 7);
  }), { color: true, wrap: false });
}
/** Door guardian, from the same shapes the sheet is drawn with. */
function guardianTexture() {
  const S = 520, w = D.door.w / 2, W = Math.round(w * S), H = Math.round(D.door.h * S), col = (c) => C[c] ?? c;
  return K.texture(K.canvas(W, H, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#7e1c18'); grad.addColorStop(1, '#5e1311'); g.fillStyle = grad; g.fillRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round';
    for (const q of GUARD) { const p = q.p.map(([x, y]) => [W / 2 + x * S, H - (y + 0.06) * S]); g.beginPath(); if (q.k === 'circle') g.arc(...p[0], q.r * S, 0, 7); else { const o = q.k === 'blob' ? K.spline(p, true).points(p.length * 10) : q.k === 'curve' ? K.spline(p).points(p.length * 10) : p; o.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (q.k === 'blob' || q.k === 'shape') g.closePath(); } if (q.f) { g.fillStyle = col(q.f); g.fill(); } if (q.s && q.s !== 'none') { g.strokeStyle = col(q.s); g.lineWidth = (q.w ?? 1) * 4.2; g.stroke(); } }
    // scale mail on the robe and the skirts, too fine for the drawing
    g.strokeStyle = 'rgba(224,176,74,.55)'; g.lineWidth = 2; for (const s of [-1, 1]) for (let j = 0; j < 6; j++) for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(W / 2 + s * (0.115 + i * 0.05) * S, H - (1.12 - j * 0.075) * S, 0.026 * S, 0, Math.PI); g.stroke(); }
  }), { color: true, wrap: false });
}
/** Lantern skin: ribs, a gold flower band, two characters. glow: the light map that goes with it. */
function lanternTexture(glow = false) {
  return K.texture(K.canvas(512, 512, (g, w, h) => {
    const v = g.createLinearGradient(0, 0, 0, h); for (const [t, c] of glow ? [[0, '#2a0502'], [0.5, '#c8321a'], [1, '#2a0502']] : [[0, '#8d1410'], [0.5, '#d3281f'], [1, '#8d1410']]) v.addColorStop(t, c); g.fillStyle = v; g.fillRect(0, 0, w, h);
    if (!glow) { g.strokeStyle = 'rgba(90,8,6,.75)'; g.lineWidth = 3; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); } g.fillStyle = '#e2ae45'; for (const y of [54, h - 66]) { g.fillRect(0, y, w, 10); for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(i * 32 + 16, y + (y < 200 ? 24 : -14), 9, 0, 7); g.fill(); } } }
    g.fillStyle = glow ? '#ff9a3a' : '#f0c25a'; g.font = `900 150px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('平', w / 2, h * 0.34); g.fillText('安', w / 2, h * 0.65);
  }), { color: true });
}
