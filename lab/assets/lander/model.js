// 登月艇: every body is a list of flat faces (sheet.js) skinned panel by panel (foil.js); legs, porch and antennas are real rods with joints.
// All coordinates are metres above the soil; the rig is lifted by D.ground so that the stand sits on y = 0.
import * as K from '../../kit/index.js';
import sheet, { D, faces, bayFace, onFace, leg, vec, windowTri, vert, faceNormal } from './sheet.js';
import { folds, foilMaps, frame, insetPoly, panel, split, rivetsOn, tape, wrap } from './foil.js';
const { mat, mesh, group, merge, xf, mat4, range, lerp, smooth, clamp, TAU, THREE } = K, { add, sub, mul, dot, unit } = vec;

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), cell = (c) => c / Math.sqrt(detail);
  m.rig.position.y = D.ground;

  // ---------------------------------------------------------------- materials
  // colour lives in the vertices, so one foil material covers gold, amber, black and silver sheets
  const fm = foilMaps({ seed: 5, slope: 0.62, size: 768 }), tex = (c, r = 0.8) => K.texture(c, { repeat: [r, r] });
  const M = {
    foil: mat.metal('#ffffff', { vertexColors: true, roughness: 0.85, roughnessMap: tex(fm.rough), normalMap: tex(fm.normal), normalScale: new THREE.Vector2(0.85, 0.85), envMapIntensity: 1.25 }),
    soot: mat.metal('#ffffff', { vertexColors: true, metalness: 0.85, roughness: 1, roughnessMap: tex(fm.rough), normalMap: tex(fm.normal, 0.7), normalScale: new THREE.Vector2(0.38, 0.38) }),
    plate: mat.metal('#ffffff', { vertexColors: true, metalness: 0.92, roughness: 1, roughnessMap: tex(fm.sheet), normalMap: tex(fm.normal, 0.35), normalScale: new THREE.Vector2(0.07, 0.07) }),
    grey: mat.paint('#ffffff', { vertexColors: true, metalness: 0.45, roughness: 1, roughnessMap: tex(fm.sheet), normalMap: tex(fm.normal, 0.35), normalScale: new THREE.Vector2(0.09, 0.09) }),
    black: mat.paint('#ffffff', { vertexColors: true, metalness: 0.35, roughness: 0.62, normalMap: tex(fm.normal, 0.5), normalScale: new THREE.Vector2(0.2, 0.2) }),
    tape: mat.metal('#ffffff', { vertexColors: true, metalness: 0.75, roughness: 0.46, normalMap: tex(fm.normal, 0.7), normalScale: new THREE.Vector2(0.35, 0.35) }),
    hull: mat.paint('#0e0f11', { roughness: 0.8 }), dark: mat.paint('#17181b', { roughness: 0.62, metalness: 0.3, side: THREE.DoubleSide }),
    alu: mat.metal('#c6cad0', { roughness: 0.34 }), aluDull: mat.metal('#8c9198', { roughness: 0.48 }), steel: mat.steel({ roughness: 0.22 }), iron: mat.iron({ roughness: 0.42 }), white: mat.paint('#dedcd4', { roughness: 0.42, metalness: 0.1 }),
    niobium: mat.metal('#4a4643', { roughness: 0.44, side: THREE.DoubleSide }), goldM: mat.gold({ roughness: 0.3, color: '#e2ab4a', side: THREE.DoubleSide }), rubber: mat.rubber('#141517'),
  };
  // tone -> [colour, material on the ascent stage]; on the descent stage every tone is foil
  const PLATE = { silver: ['#a9aeb4', 'plate'], grey: ['#83898f', 'grey'], black: ['#1d1e21', 'black'], amber: ['#b4651f', 'foil'], gold: ['#e3a63a', 'foil'] };
  const FOIL = { gold: '#eab045', amber: '#b9671f', copper: '#87401b', black: '#24221f', silver: '#d3d7db' };
  // collects geometry by material, so a part made of fifty panels is two or three meshes
  const bag = () => { const B = {}; return { put(k, ...g) { (B[k] ??= []).push(...g.flat()); return this; }, meshes: () => Object.entries(B).map(([k, g]) => mesh(merge(...g), M[k], k)) }; };

  // ---------------------------------------------------------------- hardware used everywhere
  const rivetGeo = K.lathe([[0.0095, 0], [0, 0.0062]], { seg: 5 }), boltGeo = K.lathe([[0.016, 0], [0.016, 0.008], [0.011, 0.013], [0, 0.014]], { seg: 6, crease: 40 });
  /** A strut with tapered ends and rod-end balls, from a to b. */
  const rod = (a, b, r, { seg = 12, eye = 1.25, taper = 3.5 } = {}) => { const L = Math.hypot(...sub(b, a)), t = Math.min(r * taper, L * 0.2); return merge(K.lathe([[r * 0.5, 0], [r * 0.5, t * 0.35], [r, t], [r, L - t], [r * 0.5, L - t * 0.35], [r * 0.5, L]], { seg: n(seg, 6) }), K.ball(r * eye, n(8, 5)), xf(K.ball(r * eye, n(8, 5)), { p: [0, L, 0] })).applyMatrix4(mat4({ p: a, y: sub(b, a) })); };
  const tube = (a, b, r, seg = 10) => K.lathe([[0, 0], [r, 0], [r, Math.hypot(...sub(b, a))], [0, Math.hypot(...sub(b, a))]], { seg: n(seg, 5) }).applyMatrix4(mat4({ p: a, y: sub(b, a) }));
  /** Fork end bolted to a face: base plate, two ears and the pin. normal: out of the wall, pin: along the pin. */
  const lug = (p, normal, pin, s = 1) => merge(xf(K.box(0.15, 0.018, 0.13, 0.006, 1), { p: [0, 0.009, 0] }), ...[-1, 1].map((k) => xf(K.extrude(K.roundPoly([[-0.05, 0], [0.05, 0], [0.028, 0.095], [-0.028, 0.095]], [0, 0, 0.026, 0.026], 3), 0.016), { p: [0, 0.01, k * 0.036] })), xf(K.cyl(0.016, 0.12, { seg: 10 }), { p: [0, 0.07, -0.06], r: [90, 0, 0] })).applyMatrix4(mat4({ p, y: normal, up: pin, s }));

  // ---------------------------------------------------------------- 1. rough masses, straight from the sheet's numbers
  { const T = D.descent, oct = range(8, (i) => bayFace(i)[0]).map(([x, , z]) => [x, z]), sec = (B, z0, z1) => xf(K.extrude(B.s, z0 - z1), { p: [0, 0, (z0 + z1) / 2] });
    m.block(K.mould(oct, [[0, T.y0], [0, T.y1]]), K.lathe(D.bell.slice().reverse(), { seg: 20 }), sec(D.mid, 0.35, -1.1), sec(D.fuel, 0.6, -0.9), sec(D.oxid, 0.5, -0.8), sec(D.aft, -1.36, -1.96), xf(K.box(2.1, 2.2, 1.0), { p: [0, 4.55, 0.85] }), xf(K.cyl(D.tunnel.r, 0.4), { p: [0, 5.86, D.tunnel.z] }), xf(K.cyl(D.disc, 0.2, { seg: 48 }), { p: [0, -D.ground, 0] }),
      range(4, (k) => { const L = leg(k); return [tube(L.top, L.foot, 0.08), xf(K.cyl(D.leg.padR, D.leg.padH, { seg: 16 }), { p: [L.foot[0], 0, L.foot[2]] }), ...L.lo.map((p) => tube(p, L.knee, 0.05)), ...L.hi.map((p) => tube(p, L.top, 0.05))]; }).flat(), [-1, 1].flatMap((a) => [-1, 1].map((b) => xf(K.box(0.6, 0.6, 0.6), { p: [a * D.quad.x, D.quad.y, b * D.quad.z], s: 0.6 }))), xf(K.box(0.8, 0.06, 1.34), { p: [0, 3.3, 2.33] }), xf(K.ball(0.34, 12), { p: D.radar.p, s: [1, 1, 0.4] }), xf(K.ball(0.34, 12), { p: D.sband.p }), tube(D.whip.p, [D.whip.p[0], 7, D.whip.p[2]], 0.02)); }

  // ---------------------------------------------------------------- 2. descent stage: dark core, then foil sheets one by one
  const DS = D.descent, B = D.bay, FL = bayFace(1), UP = [0, 1, 0];
  { // core with a real hole where the equipment bay is; deck and belly close it
    const core = bag(), hole = [[0, 0, 1, B.v[0]], [0, B.v[1], 1, 1], [0, B.v[0], B.u[0], B.v[1]], [B.u[1], B.v[0], 1, B.v[1]]], quad = (P, u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => onFace(P, u, v));
    range(8, (i) => (i === 1 ? hole.map((q) => quad(FL, ...q)) : [bayFace(i)])).flat().forEach((P) => core.put('hull', K.fan(P)));
    const top = range(8, (i) => bayFace(i)[3]), low = range(8, (i) => bayFace(i)[0]).reverse(), ring = (P, r, y, k) => { const Q = P.flatMap((a, i) => range(8, (j) => vec.lerp(a, P[(i + 1) % 8], j / 8))); return range(k + 1, (i) => Q.map((p) => { const a = Math.atan2(p[2], p[0]), t = i / k; return [lerp(p[0], r * Math.cos(a), t), y, lerp(p[2], r * Math.sin(a), t)]; })); };
    // deck: dark plates round the blast well, with a kick strip along the edge
    core.put('black', K.tint(K.grid(ring(top, 0.52, DS.y1, 10), { closeV: true, flip: true, uv: (u, v, p) => [p[0], p[2]] }), (p) => (Math.hypot(p[0], p[2]) < 0.9 ? '#0d0d0e' : '#2a2b2e')));
    core.put('niobium', K.lathe([[0, DS.y1 - 0.34], [0.2, DS.y1 - 0.32], [0.44, DS.y1 - 0.2], [0.52, DS.y1]].reverse(), { seg: n(40, 16) }));
    // belly: crumpled heat shield with a round opening for the engine
    const f = folds(81, 0.34), belly = K.grid(ring(low, 0.5, DS.y0, 20), { closeV: true, flip: true, uv: (u, v, p) => [p[0] / 0.8, p[2] / 0.8] }); K.warp(belly, ([x, y, z]) => { const r = Math.hypot(x, z), k = smooth(0.5, 0.62, r) * smooth(2.08, 1.9, r); return [x, y - 0.012 - 0.03 * k * (f(x, z) + 0.4), z]; });
    core.put('foil', K.tint(belly, ([x, , z]) => new THREE.Color(FOIL.amber).lerp(new THREE.Color('#3a2a20'), smooth(1.5, 0.5, Math.hypot(x, z)))));
    m.part('DescentCore', { zh: '下降段艙體', step: 'form', tech: '折面：八角頂點表', explode: [0, 1.3, 0], note: '深色內殼，箔片之間露出的縫就是它；設備艙是真的開口' }, core.meshes());
  }
  const seams = [[], [], [], []];
  // four quarters of foil, so that the exploded view can pull them off the core
  ['左前', '左後', '右後', '右前'].forEach((zh, q) => {
    const b = bag(), side = 2 * q + 1, tapes = [], at = [side, (side + 1) % 8];
    for (const i of at) {
      const F = bayFace(i), nrm = faceNormal(F), W = Math.hypot(...sub(F[1], F[0])), H = DS.y1 - DS.y0, r = K.rng(i * 41 + 3);
      D.foil[D.faces[i]].forEach(([u0, v0, u1, v1, tone], j) => {
        const P = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => onFace(F, u, v)), dark = tone === 'black' || tone === 'silver';
        b.put(tone === 'black' ? 'soot' : 'foil', panel(P, { tone: FOIL[tone], seed: i * 10 + j + 1, cell: cell(0.05), amp: dark ? 0.014 : 0.026 + 0.012 * r(), size: dark ? 0.2 : 0.22 + 0.14 * r(), lift: 0.012, gap: 0.004, sag: 0.018, vary: 0.2, dirt: 0.5 }));
        // tape along the lower and left seams; short patches where the foil was mended
        const T = (a, c, w, t, k) => tapes.push(tape(onFace(F, ...a), onFace(F, ...c), nrm, { w, seed: i * 100 + j * 7 + k, tone: t, lift: 0.019 })), col = r() < 0.55 ? '#c99442' : r() < 0.5 ? '#9b9a94' : '#8a5a28';
        if (v0 > 0) T([u0 + 0.01, v0], [u1 - 0.01, v0], 0.052, col, 1); if (u0 > 0) T([u0, v0 + 0.01], [u0, v1 - 0.01], 0.05, col, 2);
        if (!dark) range(2, (k) => { const u = lerp(u0, u1, 0.2 + 0.6 * r()), v = lerp(v0, v1, 0.2 + 0.6 * r()), a = r() * 3.1, l = 0.07 + 0.08 * r(), c = [u + Math.cos(a) * l / W, v + Math.sin(a) * l / H]; if (c[0] > u0 + 0.05 && c[0] < u1 - 0.05 && c[1] > v0 + 0.05 && c[1] < v1 - 0.05) tapes.push(tape(onFace(F, u, v), onFace(F, ...c), nrm, { w: 0.045, seed: i * 77 + j * 5 + k, tone: '#d3a55a', lift: 0.036 })); });
      });
      // corner tape folds round to the next face
      const e = bayFace(i + 1), mid = unit(add(nrm, faceNormal(e))); tapes.push(tape(add(F[1], [0, 0.02, 0]), add(F[2], [0, -0.02, 0]), mid, { w: 0.06, seed: i + 900, tone: i % 3 ? '#b8863c' : '#8d8b86', lift: 0.016 }));
      // buttons that pin the sheets to the frame
      if (i !== 1) for (const u of [0.17, 0.5, 0.83]) for (const v of [0.12, 0.6, 0.9]) seams[q].push(mat4({ p: add(onFace(F, u + (r() - 0.5) * 0.06, v + (r() - 0.5) * 0.05), mul(nrm, 0.03)), y: nrm, s: 1.5 }));
    }
    const a = side * Math.PI / 4, ex = [Math.sin(a) * 1.0, 1.3, Math.cos(a) * 1.0];
    m.part(`Foil${'ABCD'[q]}`, { zh: `皺箔包覆 ${zh}`, step: 'form', tech: '折面箔片：每片一個亂數種子', explode: ex, note: '起伏是三角波疊成的平面折痕，細皺由法線貼圖補' }, b.meshes());
    m.part(`Tape${'ABCD'[q]}`, { zh: `膠帶與扣件 ${zh}`, step: 'detail', tech: '沿縫的細帶', explode: ex }, mesh(merge(...tapes), M.tape), K.instances(boltGeo, M.aluDull, seams[q]));
  });

  // ---------------------------------------------------------------- 3. descent engine
  { const P = D.bell.slice().reverse(), r = K.table(P.map(([a, y]) => [y, a])), ys = range(n(17, 8), (i, k) => lerp(P[0][1], P[P.length - 1][1], i / (k - 1))), out = ys.map((y) => [r(y), y]);
    const skin = K.lathe([...out.slice().reverse().map(([a, y]) => [a - 0.014, y]), ...out], { seg: n(52, 20), crease: 50 }); K.tint(skin, ([x, y, z], N) => (N[0] * x + N[2] * z < 0 ? new THREE.Color('#5b534c').lerp(new THREE.Color('#0c0b0b'), smooth(0.45, 1.2, y)) : new THREE.Color('#8b8078').lerp(new THREE.Color('#3a3634'), smooth(0.4, 1.0, y))));
    const nio = M.niobium.clone(); nio.color.set('#ffffff'); nio.vertexColors = true;
    const bands = [0.42, 0.6, 0.78, 0.96].map((y) => xf(K.torus(r(y) + 0.004, 0.012, { seg: n(56, 20), ring: 8 }), { r: [90, 0, 0], p: [0, y, 0] })), lines = range(24, (i) => { const a = TAU * i / 24; return K.sweep(range(9, (k) => { const y = lerp(0.44, 1.02, k / 8); return [(r(y) + 0.003) * Math.cos(a), y, (r(y) + 0.003) * Math.sin(a)]; }), { r: 0.0055, seg: n(7, 5), ring: 4, caps: false }); });
    m.part('DescentEngine', { zh: '下降引擎', tech: '車削噴口＋箍環', explode: [0, 0.45, 0] }, mesh(skin, nio), mesh(merge(...bands, ...lines), M.iron), mesh(merge(K.lathe([[0.2, 1.5], [0.3, 1.5], [0.3, 1.62], [0.2, 1.62]], { seg: 32 }), ...range(6, (i) => { const a = TAU * i / 6; return rod([0.24 * Math.cos(a), 1.34, 0.24 * Math.sin(a)], [0.46 * Math.cos(a + 0.3), 1.56, 0.46 * Math.sin(a + 0.3)], 0.016, { seg: 8 }); })), M.aluDull)); }

  // ---------------------------------------------------------------- 4. legs: outrigger, primary strut, two secondaries, sliding foot
  const Lg = D.leg, feet = [], soilAt = makeSoil();
  ['前', '左', '後', '右'].forEach((zh, k) => {
    const L = leg(k), b = bag(), len = Math.hypot(...sub(L.foot, L.top)), P = (t) => vec.lerp(L.top, L.foot, t), lathe = (pts, p, y = L.axis, seg = 18) => K.lathe(pts, { seg: n(seg, 8) }).applyMatrix4(mat4({ p, y }));
    // outer cylinder: foil sleeve held by black bands, machined collar at the mouth
    b.put('foil', wrap(P(0.05), P(0.585), Lg.rOut * 0.94, { seed: k + 1, tone: FOIL.gold, amp: 0.36, pinch: [0.13, 0.32, 0.5].map((t) => (t - 0.05) * len), cell: cell(0.045), ring: n(14, 8) }));
    b.put('black', ...[0.13, 0.32, 0.5].map((t) => K.tint(lathe([[Lg.rOut, -0.045], [Lg.rOut + 0.006, -0.03], [Lg.rOut + 0.006, 0.03], [Lg.rOut, 0.045]], P(t)), () => '#1a1a1c')));
    b.put('alu', lathe([[0.05, -0.05], [Lg.rOut + 0.012, -0.05], [Lg.rOut + 0.018, -0.03], [Lg.rOut + 0.018, 0.02], [Lg.rOut, 0.045], [Lg.rIn + 0.012, 0.06], [Lg.rIn + 0.004, 0.06]], P(0.6)), lathe([[0, -0.1], [0.06, -0.1], [0.09, -0.06], [0.09, 0.05], [0.075, 0.12], [0, 0.12]], L.top));
    // knee: a clamp ring with two ears for the secondaries
    b.put('aluDull', lathe([[0.06, -0.07], [Lg.rOut + 0.012, -0.07], [Lg.rOut + 0.026, -0.055], [Lg.rOut + 0.026, 0.055], [Lg.rOut + 0.012, 0.07], [0.06, 0.07]], L.knee), ...[-1, 1].map((s) => xf(K.ball(0.05, n(12, 6)), { p: add(add(L.knee, mul(L.side, s * 0.1)), mul(L.dir, -0.05)) })));
    [0, 1].forEach((i) => { const s = i ? 1 : -1, kp = add(add(L.knee, mul(L.side, s * 0.1)), mul(L.dir, -0.05)), tp = add(L.top, mul(L.side, s * 0.07)), hi = add(L.hi[i], mul(L.dir, 0.07)), lo = add(L.lo[i], mul(L.dir, 0.07)), lo2 = add(lo, [0, 0.13, 0]);
      b.put('alu', rod(lo, kp, 0.03)); b.put('foil', wrap(vec.lerp(lo, kp, 0.12), vec.lerp(lo, kp, 0.56), 0.041, { seed: k * 9 + i + 20, tone: FOIL.amber, cell: cell(0.07), ring: n(9, 6) }));
      b.put('aluDull', rod(lo2, tp, 0.024)); b.put('foil', wrap(vec.lerp(hi, tp, 0.03), vec.lerp(hi, tp, 0.9), 0.04, { seed: k * 9 + i + 50, tone: i ? FOIL.gold : FOIL.amber, cell: cell(0.07), ring: n(9, 6) })); b.put('aluDull', tube(hi, tp, 0.026));
      b.put('aluDull', lug(L.hi[i], L.dir, L.side), lug(L.lo[i], L.dir, L.side), lug(add(L.lo[i], [0, 0.13, 0]), L.dir, L.side)); });
    // cross bar and lock brace of the outrigger
    const A = L.lo.map((p, i) => vec.lerp(add(add(p, mul(L.dir, 0.07)), [0, 0.13, 0]), add(L.top, mul(L.side, (i ? 1 : -1) * 0.07)), 0.5)); b.put('aluDull', rod(A[0], A[1], 0.016), rod(vec.lerp(A[0], A[1], 0.5), P(0.3), 0.018));
    // the foot slides along the strut axis: its own node, pivot at the ankle ball
    const c = [L.foot[0], 0, L.foot[2]], f = bag(), rel = (g) => xf(g, { p: mul(L.foot, -1) });
    const pf = folds(k + 60, 0.16, 6), pad = K.lathe([[0, 0], [0.2, 0], [0.29, 0.012], [0.37, 0.04], [0.43, 0.09], [0.462, 0.15], [Lg.padR, Lg.padH], [0.462, Lg.padH + 0.008], [0.448, Lg.padH - 0.002], [0.41, 0.098], [0.35, 0.056], [0.27, 0.032], [0.1, 0.028]], { seg: n(44, 20), crease: 70 });
    K.warp(pad, (p, N) => { const a = Math.atan2(p[2], p[0]), r = Math.hypot(p[0], p[2]), h = 0.012 * smooth(0.1, 0.3, r) * pf(a * 0.42 * 0.95, r * 1.4 + p[1]) * smooth(3.14159, 2.9, Math.abs(a)); return add(p, mul(N, h)); }); K.boxUV(pad, 0.6);
    f.put('foil', rel(xf(K.tint(pad, (p, N) => (N[1] > 0.1 ? '#8d8f92' : FOIL.amber)), { p: c }))); f.put('alu', rel(tube(P(0.5), P(0.985), Lg.rIn, 20)), rel(xf(K.ball(0.078, n(20, 8)), { p: L.foot })));
    f.put('aluDull', rel(xf(K.lathe([[0.2, 0.026], [0.2, 0.04], [0.13, 0.07], [0.1, 0.17], [0.112, 0.2], [0.112, 0.235], [0.084, 0.25], [0.076, 0.21], [0, 0.2]], { seg: n(28, 10) }), { p: c })), rel(xf(xf(K.torus(Lg.rIn + 0.008, 0.011, { seg: 20, ring: 6 }), { r: [90, 0, 0] }).applyMatrix4(mat4({ y: L.axis })), { p: P(0.9) })), ...range(6, (i) => { const a = TAU * i / 6; return rel(xf(xf(K.box(0.012, 0.05, 0.2, 0.004, 1), { p: [0, 0.055, 0.21] }), { r: [0, a * 57.3, 0], p: c })); }));
    const foot = group(...f.meshes()); foot.name = `Foot${k}`; foot.position.set(...L.foot);
    let probe = null; if (D.probeTurn[k] !== null) { const a = D.probeTurn[k] * Math.PI / 180, d = add(mul(L.dir, Math.cos(a)), mul(L.side, Math.sin(a))), h = add([c[0], 0.115, c[2]], mul(d, Lg.padR * 0.97)), tip = add(h, mul(d, Lg.probe)), rest = Math.asin((0.115 - soilAt(tip[0], tip[2]) - 0.02) / Lg.probe);
      probe = group(mesh(K.lathe([[0, 0], [0.013, 0], [0.011, Lg.probe - 0.06], [0.02, Lg.probe - 0.05], [0.02, Lg.probe - 0.01], [0, Lg.probe]], { seg: 8 }).applyMatrix4(mat4({ y: [0, 0, 1] })), M.white), mesh(xf(K.cyl(0.022, 0.09, { seg: 12 }), { p: [0, 0, 0], r: [0, 0, 90] }).translate(0.045, 0, 0), M.iron)); probe.name = `Probe${k}`; probe.position.set(...sub(h, L.foot)); probe.rotation.set(rest, Math.atan2(d[0], d[2]), 0, 'YXZ'); probe.userData.rest = rest; foot.add(probe); }
    feet.push({ foot, probe, L });
    m.part(`Leg${k}`, { zh: `著陸腿 ${zh}`, tech: '桿件＋箔套＋車削腳墊', explode: [L.dir[0] * 1.5, 0, L.dir[2] * 1.5], note: '主撐桿的內筒連同腳墊是獨立節點，著陸時沿軸向壓縮' }, b.meshes(), foot);
  });

  // ---------------------------------------------------------------- 5. ladder and porch on the front leg
  { const L = leg(0), Q = D.ladder, off = mul(L.out, Q.off), at = (t, l) => add(add(vec.lerp(L.top, L.foot, t), off), mul(L.side, l)), g = [], j = [];
    for (const s of [-1, 1]) g.push(K.sweep([add(at(Q.from, s * Q.half), [0, 0.1, -0.02]), at(Q.from + 0.03, s * Q.half), at(0.4, s * Q.half), at(Q.to, s * Q.half)], { r: 0.019, seg: n(20, 6), ring: n(10, 6) }));
    range(Q.rungs, (i) => { const t = Q.from + 0.03 + (Q.to - Q.from - 0.05) * i / (Q.rungs - 1); g.push(tube(at(t, -Q.half), at(t, Q.half), 0.014)); for (const s of [-1, 1]) j.push(xf(K.ball(0.025, 8), { p: at(t, s * Q.half) })); });
    for (const t of [0.1, 0.36, 0.56]) for (const s of [-1, 1]) j.push(rod(at(t, s * Q.half), add(vec.lerp(L.top, L.foot, t), mul(L.side, s * 0.07)), 0.012, { seg: 8 }));
    m.part('Ladder', { zh: '梯子', tech: '掃掠邊桿＋橫階', explode: [0, 0.35, 2.1] }, mesh(merge(...g), M.white), mesh(merge(...j), M.aluDull));
    const p = D.porch, y = p.y, F = bag(), Z = p.z1 - p.z0;
    F.put('aluDull', ...[-1, 1].map((s) => xf(K.box(0.04, 0.06, Z, 0.008, 1), { p: [s * (p.half - 0.02), y - 0.03, (p.z0 + p.z1) / 2] })), ...[0, 1].map((k) => xf(K.box(p.half * 2, 0.055, 0.04, 0.008, 1), { p: [0, y - 0.03, k ? p.z1 - 0.02 : p.z0 + 0.02] })));
    F.put('alu', ...range(13, (i) => xf(K.box(p.half * 2 - 0.07, 0.022, 0.07, 0.007, 1), { p: [0, y - 0.012, p.z0 + 0.09 + i * (Z - 0.18) / 12] })));
    for (const s of [-1, 1]) { F.put('white', K.sweep([[s * p.half, y - 0.02, p.z0 + 0.2], [s * p.half, y + 0.27, p.z0 + 0.25], [s * p.half, y + 0.36, p.z0 + 0.5], [s * p.half, y + 0.35, p.z1 - 0.36], [s * p.half, y + 0.27, p.z1 - 0.14], [s * p.half, y - 0.02, p.z1 - 0.08]], { r: 0.017, seg: n(48, 16), ring: n(10, 6) })); F.put('white', tube([s * p.half, y, (p.z0 + p.z1) / 2], [s * p.half, y + 0.355, (p.z0 + p.z1) / 2], 0.012)); F.put('aluDull', rod([s * 0.3, y - 0.05, p.z1 - 0.12], add(L.top, [s * 0.06, 0.06, -0.02]), 0.018), rod([s * 0.3, y - 0.05, 2.3], [s * 0.45, D.leg.hi, 2.14], 0.018)); }
    m.part('Porch', { zh: '門廊與扶手', tech: '條板＋掃掠扶手', explode: [0, 1.5, 1.5] }, F.meshes()); }

  // ---------------------------------------------------------------- 6. equipment bay in the front-left face, with its fold-down tray
  const tray = new THREE.Group(); tray.name = 'Tray'; let setTray;
  { const F = frame(FL), Mx = new THREE.Matrix4().makeBasis(...[F.X, F.Y, F.n].map((v) => new THREE.Vector3(...v))).setPosition(...F.o), W = Math.hypot(...sub(FL[1], FL[0])), H = DS.y1 - DS.y0, x0 = B.u[0] * W, x1 = B.u[1] * W, y0 = B.v[0] * H, y1 = B.v[1] * H, d = B.depth, b = bag(), box = (k, w, h, t, x, y, z, r = 0.012) => b.put(k, xf(K.box(w, h, t, r, 2), { p: [x + w / 2, y + h / 2, z + t / 2] }));
    const paint = (g, c) => K.tint(g, () => c), foilBox = (w, h, t, x, y, z, tone, seed) => { const c = [[x, y, z + t], [x + w, y, z + t], [x + w, y + h, z + t], [x, y + h, z + t], [x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z]], o = { tone, amp: 0.006, size: 0.11, cell: cell(0.042), lift: 0.008, gap: 0, roll: 0.012 }; b.put('foil', ...[[0, 1, 2, 3], [3, 2, 6, 7], [1, 5, 6, 2], [4, 0, 3, 7], [4, 5, 1, 0]].map((q, i) => panel(q.map((i) => c[i]), { ...o, seed: seed + i }))); };
    // liner: five walls of dull foil looking inwards
    const c = [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]], e = c.map(([x, y]) => [x, y, -d]); [[e[0], e[1], e[2], e[3]], [c[0], c[1], e[1], e[0]], [e[3], e[2], c[2], c[3]], [c[0], e[0], e[3], c[3]], [e[1], c[1], c[2], e[2]]].forEach((P, i) => b.put('foil', panel(P, { tone: i ? '#5a554d' : '#3b3936', amp: 0.01, size: 0.16, seed: 300 + i, cell: cell(0.08), gap: 0 })));
    b.put('alu', ...[[x0, y0, x1, y0], [x0, y1, x1, y1], [x0, y0, x0, y1], [x1, y0, x1, y1]].map(([a, q, w, r]) => xf(K.box(Math.abs(w - a) + 0.05, Math.abs(r - q) + 0.05, 0.03, 0.006, 1), { p: [(a + w) / 2, (q + r) / 2, 0.022] }))); // opening frame
    const ys = y0 + 0.5; box('alu', x1 - x0, 0.024, d - 0.05, x0, ys, -d + 0.02, 0.005); box('alu', 0.02, ys - y0, d - 0.08, x0 + 0.62, y0, -d + 0.02, 0.005);
    foilBox(0.5, 0.34, 0.34, x0 + 0.05, ys + 0.03, -d + 0.1, FOIL.gold, 400); foilBox(0.42, 0.36, 0.36, x0 + 0.08, y0 + 0.04, -d + 0.08, FOIL.silver, 410);
    box('plate', 0.52, 0.32, 0.34, x0 + 0.68, ys + 0.03, -d + 0.1); box('white', 0.46, 0.04, 0.02, x0 + 0.71, ys + 0.29, -d + 0.44, 0.004); // instrument: face plate, dials, handles
    for (const [x, y, r] of [[0.8, 0.13, 0.05], [0.94, 0.13, 0.05], [1.08, 0.16, 0.035], [1.08, 0.08, 0.02]]) b.put('white', xf(K.lathe([[0, 0], [r, 0], [r, 0.018], [r * 0.86, 0.024], [r * 0.84, 0.014], [0, 0.014]], { seg: 24 }), { r: [90, 0, 0], p: [x0 + x, ys + 0.03 + y, -d + 0.44] }));
    b.put('rubber', ...range(4, (i) => xf(K.torus(0.14 - i * 0.002, 0.021, { seg: n(36, 12), ring: 8 }), { p: [x0 + 0.92, y0 + 0.2, -d + 0.14 + i * 0.043], r: [0, 0, i * 20] }))); b.put('alu', xf(K.cyl(0.04, 0.34, { seg: 16 }), { r: [90, 0, 0], p: [x0 + 0.92, y0 + 0.2, -d + 0.02] })); // coiled hose on a peg
    box('white', 0.12, 0.3, 0.1, x0 + 1.14, y0 + 0.03, -d + 0.2);
    // tray: hinged on the lower lip, hanging from two cables
    const t = B.tray, tw = x1 - x0, tr = bag(), tp = (k, ...g) => tr.put(k, ...g), bx = (k, w, h, l, x, z, y = 0.02) => tp(k, xf(K.box(w, h, l, 0.014, 2), { p: [x + w / 2, y + h / 2, z + l / 2] }));
    tp('foil', panel([[x0, 0.02, t], [x1, 0.02, t], [x1, 0.02, 0], [x0, 0.02, 0]], { tone: '#b9bcc0', amp: 0.006, size: 0.18, seed: 501, cell: cell(0.05) }), panel([[x0, -0.02, 0], [x1, -0.02, 0], [x1, -0.02, t], [x0, -0.02, t]], { tone: FOIL.gold, amp: 0.016, size: 0.2, seed: 502, cell: cell(0.045) }));
    tp('alu', ...[[tw + 0.04, 0.05, 0.03, x0 + tw / 2, t], [tw + 0.04, 0.05, 0.03, x0 + tw / 2, 0], [0.03, 0.05, t, x0, t / 2], [0.03, 0.05, t, x1, t / 2]].map(([w, h, l, x, z]) => xf(K.box(w, h, l, 0.006, 1), { p: [x, 0, z] })), xf(K.cyl(0.022, tw, { seg: 12 }), { r: [0, 0, -90], p: [x0, 0, -0.01] }));
    bx('plate', 0.48, 0.2, 0.28, x0 + 0.09, 0.3); bx('plate', 0.44, 0.03, 0.24, x0 + 0.11, 0.32, 0.22); tp('alu', K.sweep([[x0 + 0.2, 0.25, 0.44], [x0 + 0.22, 0.31, 0.44], [x0 + 0.44, 0.31, 0.44], [x0 + 0.46, 0.25, 0.44]], { r: 0.011, seg: n(20, 8), ring: 8 }), ...[0.16, 0.5].map((x) => xf(K.box(0.03, 0.09, 0.012, 0.003, 1), { p: [x0 + x, 0.19, 0.59] }))); // sample box with a handle and latches
    bx('white', 0.15, 0.17, 0.2, x0 + 0.78, 0.36); tp('iron', xf(K.lathe([[0, 0], [0.05, 0], [0.05, 0.05], [0.058, 0.055], [0.058, 0.1], [0.046, 0.1], [0.044, 0.07], [0, 0.066]], { seg: 24 }), { r: [90, 0, 0], p: [x0 + 0.855, 0.12, 0.56] })); bx('black', 0.05, 0.03, 0.08, x0 + 0.83, 0.42, 0.19); // camera
    tp('white', K.sweep([[x0 + 1.02, 0.06, 0.12], [x0 + 1.08, 0.07, 0.4], [x0 + 1.16, 0.06, 0.68]], { r: 0.034, seg: n(16, 6), ring: 10 }), K.sweep([[x0 + 1.12, 0.06, 0.1], [x0 + 1.18, 0.07, 0.36], [x0 + 1.24, 0.06, 0.62]], { r: 0.03, seg: n(16, 6), ring: 10 })); // sample tubes
    tray.add(...tr.meshes()); tray.position.set(0, y0 + 0.02, 0.05);
    const cables = [x0 + 0.02, x1 - 0.02].map((x) => { const c = mesh(K.cyl(0.007, 1, { seg: 6 }), M.steel, 'TrayCable'); c.position.set(x, y1 - 0.03, 0.03); return c; }), end = new THREE.Vector3();
    setTray = (deg) => { tray.rotation.x = deg * K.RAD; for (const c of cables) { end.set(c.position.x, 0, t).applyEuler(tray.rotation).add(tray.position).sub(c.position); c.scale.set(1, end.length(), 1); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.normalize()); } }; setTray(B.drop);
    const all = group(...b.meshes(), tray, ...cables); Mx.decompose(all.position, all.quaternion, all.scale); all.name = 'Bay';
    m.part('EquipmentBay', { zh: '設備艙與折疊托盤', tech: '內凹箱體＋箔包方盒', explode: [1.7, 1.3, 1.7], note: '托盤鉸在艙口下緣，兩條鋼索吊著，下垂 24 度' }, all); }

  // ---------------------------------------------------------------- 7. plume deflectors on the descent stage, one under each thruster cluster
  { const b = bag(), Q = K.spline(D.deflector), q = D.quad, l = Math.hypot(q.x, q.z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const d = [sx * q.x / l, 0, sz * q.z / l], s = [d[2], 0, -d[0]], at = ([r, y], k) => [d[0] * r + s[0] * k, y, d[2] * r + s[2] * k];
      const plate = K.shell((u, v) => { const [r, y] = Q(u), k = (v - 0.5) * 0.42, c = 0.045 * (2 * v - 1) ** 2; return at([r + c * (1 - u * 0.4), y + c * u], k); }, n(14, 6), n(8, 4), 0.012, {}); for (const k of [-0.21, 0.21]) b.put('aluDull', K.sweep(range(8, (i) => { const [r, y] = Q(i / 7); return at([r + 0.045 * (1 - i / 7 * 0.4), y + 0.045 * i / 7], k); }), { r: 0.009, seg: n(12, 5), ring: 6 })); b.put('grey', K.tint(plate, (p) => new THREE.Color('#7f8387').lerp(new THREE.Color('#3d3934'), smooth(3.95, 3.5, p[1]) * 0.8)));
      for (const k of [-0.15, 0.15]) { b.put('aluDull', rod(at([1.86, DS.y1 + 0.02], k), at([Q(0.22)[0] - 0.02, Q(0.22)[1]], k), 0.014, { seg: 8 }), rod(at([1.94, DS.y1 + 0.02], k), at([Q(0.72)[0], Q(0.72)[1] - 0.012], k), 0.014, { seg: 8 }), lug(at([1.88, DS.y1], k), UP, s, 0.55)); } b.put('aluDull', rod(at([1.86, DS.y1 + 0.04], -0.15), at([Q(0.22)[0] - 0.02, Q(0.22)[1]], 0.15), 0.009, { seg: 6 })); }
    m.part('Deflectors', { zh: '噴流導板', tech: '帶厚度的彎面', explode: [0, 1.95, 0] }, b.meshes()); }

  // ================================================================ ascent stage: everything below is collected in fly[], and leaves together
  const fly = [], up = (name, o, ...x) => { const g = m.part(name, o, ...x); fly.push(g); return g; };
  const RISE = 3.1;
  // ---------------------------------------------------------------- 8. the five faceted bodies
  const HULLS = [['cabin', 'Cabin', '乘員艙', [0, RISE, 0.95]], ['mid', 'MidSection', '中段艙', [0, RISE, 0]], ['fuel', 'FuelBay', '燃料箱艙（左，外凸）', [1.15, RISE, 0]], ['oxid', 'OxidizerBay', '氧化劑箱艙（右）', [-1.15, RISE, 0]], ['aft', 'AftBay', '後設備架', [0, RISE, -1.0]]];
  HULLS.forEach(([id, name, zh, ex], h) => {
    const b = bag(), riv = [], r = K.rng(h * 13 + 2);
    faces(id).forEach((f, i) => { if (/^(window|hatch)/.test(f.key)) return; // these two are plates with holes, built below
      b.put('hull', K.fan(f.pts)); const [color, kind] = PLATE[f.tone];
      (f.pts.length === 4 ? split(f.pts, f.cut) : [f.pts]).forEach((P, j) => { const soft = kind === 'foil', seed = h * 1000 + i * 10 + j + 1;
        b.put(kind, panel(P, { tone: color, seed, cell: cell(f.cap && id === 'mid' ? 0.4 : soft ? 0.12 : 0.15), amp: soft ? 0.014 : 0.0028, size: soft ? 0.22 : 0.55, sag: soft ? 0.01 : (r() - 0.45) * 0.016, lift: 0.014 + r() * 0.004, gap: 0.0055, roll: 0.012, vary: soft ? 0.16 : 0.1, dirt: soft ? 0.4 : 0.25, turn: soft ? null : 0 }));
        if (!soft) riv.push(...rivetsOn(P, { step: 0.19 / Math.min(1, detail), edge: 0.028 })); }); });
    up(name, { zh, step: 'form', tech: '折面：頂點表逐片包板', explode: ex, note: id === 'cabin' ? '26 個頂點的不規則多面體，窗面是真平面，窗頂前突' : '' }, b.meshes());
    up(`${name}Rivets`, { zh: `${zh} 鉚釘`, step: 'detail', tech: '沿面內縮排列', explode: ex }, K.instances(rivetGeo, M.aluDull, riv));
  });

  // ---------------------------------------------------------------- 9. triangular windows: a plate with a real hole, a frame, set-back glass, a dim cabin behind
  { const b = bag(), glass = [], inside = [];
    for (const s of [1, -1]) { const F = frame(s > 0 ? ['a2', 'd', 'c', 'b'].map(vert) : ['-a2', '-b', '-c', '-d'].map(vert)), Mx = new THREE.Matrix4().makeBasis(...[F.X, F.Y, F.n].map((v) => new THREE.Vector3(...v))).setPosition(...F.o), Q = insetPoly((s > 0 ? ['a2', 'd', 'c', 'b'] : ['-a2', '-b', '-c', '-d']).map((k) => F.to2(vert(k))), 0.0055);
      let T = windowTri(s).map(F.to2); const area = (T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[1][1] - T[0][1]) * (T[2][0] - T[0][0]); if (area < 0) T = T.reverse(); const c = [0, 1].map((k) => (T[0][k] + T[1][k] + T[2][k]) / 3), R = (k, z = null, r = 0.045) => { const p = K.roundPoly(insetPoly(T, -k), r, n(5, 2)); return z === null ? p : p.map(([x, y]) => [x, y, z]); };
      const put = (k, g, z = 0) => b.put(k, xf(g, { p: [0, 0, z] }).applyMatrix4(Mx)), d = D.window.depth;
      put('plate', K.tint(K.boxUV(K.extrude(Q, 0.016, { bevel: 0.004, bevelSeg: 1, holes: [R(0.012)], center: false }), 1.6), () => PLATE.grey[0])); put('hull', K.boxUV(K.flat(Q, [R(0.012)])), -0.004);
      put('alu', K.extrude(R(0.058, null, 0.075), 0.03, { bevel: 0.007, holes: [R(0.004)], center: false }), 0.012); put('rubber', K.extrude(R(0.012), 0.02, { bevel: 0.004, holes: [R(-0.026, null, 0.03)], center: false }), -d * 0.62);
      put('dark', K.grid([R(0.006, 0.03), R(0.0, -d)], { closeV: true })); put('dark', K.grid([R(0.0, -d), R(0.05, -0.34)], { closeV: true }));
      const back = K.flat(R(0.05)); K.tint(back, ([x, y]) => new THREE.Color('#07090c').lerp(new THREE.Color('#243140'), smooth(c[1] - 0.3, c[1] + 0.3, y))); inside.push(xf(back, { p: [0, 0, -0.34] }).applyMatrix4(Mx));
      glass.push(xf(K.flat(R(-0.004)), { p: [0, 0, -d * 0.35] }).applyMatrix4(Mx));
      // landing scale on the pane: a plumb line with ticks, in the plane of the facet
      const x = c[0] + 0.02, yb = c[1] - 0.16, yt = c[1] + 0.1; put('white', merge(...[[[x, yb], [x, yt]], ...range(7, (i) => { const y = lerp(yb, yt, i / 6), w = i % 3 ? 0.014 : 0.03; return [[x - w, y], [x + w, y]]; })].map((l) => K.sweep(l.map(([a, q]) => [a, q, 0]), { r: 0.0026, seg: 2, ring: 4, raw: true }))), -d * 0.3);
      const E = R(0.034, null, 0.06), pts = K.even(E, 21, true); b.put('aluDull', ...pts.map(([x, y]) => boltGeo.clone().applyMatrix4(mat4({ s: 0.62 })).applyMatrix4(mat4({ p: [x, y, 0.041], y: [0, 0, 1] })).applyMatrix4(Mx))); }
    const room = mat.paint('#ffffff', { vertexColors: true, roughness: 0.9, emissive: '#26323e', emissiveIntensity: 0.5 });
    up('Windows', { zh: '三角窗', tech: '挖孔板＋內縮玻璃', explode: [0, RISE, 1.75], note: '孔、框、膠條、玻璃、艙內背板分五層，總深 34 cm' }, b.meshes(), mesh(merge(...inside), room), mesh(merge(...glass), mat.pane('#8fb0c8', { opacity: 0.2, roughness: 0.03, envMapIntensity: 2 }))); }

  // ---------------------------------------------------------------- 10. forward hatch
  // The opening is real: a plate with a hole, a lined pocket behind it, and the door on its own hinge, swinging inward.
  const door = new THREE.Group(); door.name = 'HatchDoor';
  { const H = D.hatch, P = ['-a1', 'a1', 'a2', '-a2'].map(vert), z = P[0][2] + 0.014, b = bag(), in_ = bag(), w = H.w, h = H.h, hinge = [w / 2 + 0.03, H.y, z + 0.004], put = (k, g, x, y, dz) => in_.put(k, xf(g, { p: [x - hinge[0], y, z + dz - hinge[2]] })), wall = (k, g, dz) => b.put(k, xf(g, { p: [0, H.y, z + dz] }));
    const plate = insetPoly(P.map(([x, y]) => [x, y - H.y]), 0.0055), hole = K.rrect(w + 0.016, h + 0.016, 0.08); wall('plate', K.tint(K.boxUV(K.extrude(plate, 0.016, { bevel: 0.004, bevelSeg: 1, holes: [hole] }), 1.6), () => PLATE.silver[0]), -0.008);
    wall('dark', K.extrude(K.rrect(w + 0.11, h + 0.11, 0.1), 0.03, { bevel: 0.008, holes: [hole] }), 0.012); wall('rubber', K.extrude(hole, 0.05, { holes: [K.rrect(w - 0.05, h - 0.05, 0.06)] }), -0.045);
    const x = 0.53, y0 = 3.44 - H.y, y1 = 4.31 - H.y, d = 0.95, Q = (p, c) => K.tint(K.fan(p), () => c), room = mat.paint('#ffffff', { vertexColors: true, roughness: 0.85, emissive: '#3a3226', emissiveIntensity: 0.35, side: THREE.DoubleSide });
    const pocket = [Q([[-x, y0, 0], [x, y0, 0], [x, y0, -d], [-x, y0, -d]], '#5a5c5e'), Q([[-x, y1, -d], [x, y1, -d], [x, y1, 0], [-x, y1, 0]], '#2a2c2f'), Q([[-x, y0, -d], [x, y0, -d], [x, y1, -d], [-x, y1, -d]], '#6b6e70'), Q([[-x, y0, 0], [-x, y0, -d], [-x, y1, -d], [-x, y1, 0]], '#4a4d50'), Q([[x, y0, -d], [x, y0, 0], [x, y1, 0], [x, y1, -d]], '#4a4d50'),
      ...[[-0.3, -0.2, 0.34, 0.36, '#8d9093'], [0.12, -0.16, 0.4, 0.46, '#7a7467'], [-0.1, 0.2, 0.62, 0.2, '#54585c']].map(([a, c, u, v, t]) => K.tint(xf(K.box(u, v, 0.16, 0.02, 2), { p: [a, c, -d + 0.08] }), () => t)), ...range(4, (i) => K.tint(xf(K.box(0.9, 0.012, 0.02, 0.004, 1), { p: [0, y0 + 0.006, -0.16 - i * 0.2] }), () => '#3c3e41'))];
    put('plate', K.tint(K.boxUV(K.extrude(K.rrect(w, h, 0.075), 0.05, { bevel: 0.012 }), 1.6), () => '#a7acb1'), 0, 0, 0.026); put('grey', K.tint(K.boxUV(K.extrude(K.rrect(w - 0.17, h - 0.17, 0.05), 0.02, { bevel: 0.006 }), 1.6), () => '#8b9096'), 0, 0, 0.056); put('dark', K.extrude(K.rrect(w - 0.06, h - 0.06, 0.06), 0.012, { bevel: 0.004 }), 0, 0, -0.004);
    for (const [a, c, turn, l] of [[0, 0.2, 0, 0.5], [0, -0.2, 0, 0.5], [-0.2, 0, 90, 0.5], [0.2, 0, 90, 0.5]]) put('plate', xf(K.box(l, 0.024, 0.014, 0.005, 1), { r: [0, 0, turn] }), a, c, 0.071);
    put('alu', xf(K.lathe([[0, 0], [0.075, 0], [0.075, 0.012], [0.05, 0.022], [0.04, 0.045], [0, 0.048]], { seg: 28 }), { r: [90, 0, 0] }), 0.02, 0.02, 0.064); put('alu', K.sweep([[0, 0, 0], [-0.06, 0.02, 0.012], [-0.17, 0.02, 0.012], [-0.19, 0.02, -0.01]], { r: 0.012, seg: 16, ring: 8 }), 0.02, 0.02, 0.105); put('iron', xf(K.lathe([[0, 0], [0.036, 0], [0.036, 0.03], [0.026, 0.036], [0, 0.036]], { seg: 20 }), { r: [90, 0, 0] }), -0.22, -0.25, 0.064);
    for (const y of [-0.2, 0.2]) { b.put('iron', xf(K.cyl(0.02, 0.15, { seg: 14 }), { p: [hinge[0], H.y + y - 0.075, z + 0.04] })); b.put('aluDull', xf(K.box(0.05, 0.12, 0.02, 0.005, 1), { p: [hinge[0] + 0.03, H.y + y, z + 0.034] })); put('aluDull', K.box(0.12, 0.09, 0.016, 0.005, 1), w / 2 - 0.05, y, 0.06); }
    door.add(...in_.meshes(), K.instances(rivetGeo, M.aluDull, K.even(K.rrect(w - 0.07, h - 0.07, 0.05), 34, true).map(([x, y]) => mat4({ p: [x - hinge[0], y, z + 0.0505 - hinge[2]], y: [0, 0, 1] })))); door.position.set(...hinge);
    up('Hatch', { zh: '前艙門', tech: '圓角板疊層＋真的開口', explode: [0, RISE - 0.05, 2.15], note: '門往艙內開，鉸鏈在左緣；門後有內襯的艙室' }, b.meshes(), mesh(xf(merge(...pocket), { p: [0, H.y, z - 0.02] }), room), door); }

  // ---------------------------------------------------------------- 11. docking tunnel and roof fittings
  { const T = D.tunnel, b = bag(), at = (g, y = 0) => xf(g, { p: [0, y, T.z] }), r = T.r, seg = n(64, 20);
    b.put('alu', at(K.lathe([[r + 0.09, T.y0 - 0.02], [r + 0.09, T.y0 + 0.055], [r + 0.03, T.y0 + 0.07], [r, T.y0 + 0.09], [r, T.y1 - 0.11], [r + 0.032, T.y1 - 0.095], [r + 0.032, T.y1 - 0.02], [r + 0.02, T.y1], [r - 0.045, T.y1], [r - 0.06, T.y1 - 0.02], [r - 0.06, T.y1 - 0.06]], { seg }))); b.put('niobium', at(K.lathe([[r - 0.06, T.y1 - 0.05], [r - 0.12, T.y1 - 0.1], [0.09, T.y1 - 0.3], [0.07, T.y1 - 0.34], [0, T.y1 - 0.34]], { seg }))); // drogue cone
    b.put('foil', at(K.warp(K.tint(K.lathe([[r + 0.004, T.y0 + 0.085], [r + 0.004, T.y1 - 0.105]].flatMap((p, i, a) => (i ? [p] : range(5, (k) => [p[0], lerp(p[1], a[1][1], k / 5)]))), { seg }), () => FOIL.silver), ((f) => (p, N) => add(p, mul(N, 0.006 * f(Math.atan2(p[2], p[0]) * r, p[1]))))(folds(700, 0.14)))));
    const ring = (count, rr, y, g) => range(count, (i) => { const a = TAU * i / count; return xf(xf(g.clone(), { r: [0, -a * 57.2958, 0] }), { p: [rr * Math.cos(a), y, T.z + rr * Math.sin(a)] }); });
    b.put('iron', ...ring(12, r - 0.03, T.y1 + 0.004, K.box(0.055, 0.022, 0.04, 0.005, 1))); b.put('aluDull', ...ring(16, r + 0.063, T.y0 + 0.055, boltGeo));
    // overhead docking window on the commander's side, a flood light, vents and a hand rail
    const roof = ['t1', 't3', 't4', 't2'].map(vert), F = frame(roof), Mx = new THREE.Matrix4().makeBasis(...[F.X, F.Y, F.n].map((v) => new THREE.Vector3(...v))).setPosition(...F.o), mid = F.to2(mul(roof.reduce(add), 0.25)), on = (k, g, z = 0) => b.put(k, xf(g, { p: [mid[0], mid[1], 0.014 + z] }).applyMatrix4(Mx)), sg = Math.sign(faceNormal(roof)[1]);
    if (sg > 0) { on('alu', K.extrude(K.rrect(0.42, 0.24, 0.05), 0.03, { bevel: 0.007, holes: [K.rrect(0.33, 0.15, 0.03)] }), 0.012); on('dark', K.flat(K.rrect(0.34, 0.16, 0.03)), 0.004); }
    for (const s of [-1, 1]) b.put('white', K.sweep([[s * 0.3, 5.86, 0.5], [s * 0.32, 5.97, 0.44], [s * 0.36, 5.99, 0.28], [s * 0.38, 5.93, 0.2]], { r: 0.013, seg: n(20, 8), ring: 8 }));
    b.put('white', xf(K.lathe([[0, 0], [0.06, 0], [0.075, 0.03], [0.075, 0.1], [0.06, 0.12], [0.05, 0.1], [0, 0.09]], { seg: 24 }), { r: [80, 0, 0], p: [0.2, 5.52, 1.6] }), xf(K.box(0.1, 0.05, 0.12, 0.01, 1), { p: [0.2, 5.44, 1.58] })); // tracking light
    b.put('iron', ...[[-0.72, 5.84, -0.2], [-0.74, 5.83, -0.45]].map((p) => K.lathe([[0.05, -0.04], [0.05, 0.05], [0.036, 0.06], [0.03, 0.03], [0, 0.03]], { seg: 18 }).applyMatrix4(mat4({ p, y: [-0.5, 0.85, 0] }))));
    up('Tunnel', { zh: '對接通道與艙頂配件', tech: '車削＋環狀陣列', explode: [0, RISE + 0.85, 0] }, b.meshes()); }

  // ---------------------------------------------------------------- 12. thruster clusters on outriggers
  { const Q = D.quad, [r0, r1, l] = Q.bell, y = Q.body, bell = K.lathe([[0.042, y - 0.01], [0.042, y + 0.045], [r0, y + 0.06], [r0 + 0.004, y + 0.08], [r1 * 0.68, y + l * 0.55], [r1 * 0.9, y + l * 0.82], [r1, y + l - 0.006], [r1 - 0.002, y + l], [r1 - 0.008, y + l - 0.002], [r1 * 0.6, y + l * 0.55], [r0 * 0.7, y + 0.09], [0, y + 0.085]], { seg: n(20, 10), crease: 55 });
    const heat = K.tint(bell, (p, N) => (p[0] * N[0] + p[2] * N[2] < 0 ? '#1a1614' : new THREE.Color('#cfccc6').lerp(new THREE.Color('#8b5a3a'), smooth(y + l * 0.5, y + l * 0.15, p[1]) * 0.8))), hot = mat.metal('#ffffff', { vertexColors: true, roughness: 0.36, side: THREE.DoubleSide });
    for (const [sx, sz, nm, zh] of [[1, 1, 'FL', '左前'], [-1, 1, 'FR', '右前'], [1, -1, 'BL', '左後'], [-1, -1, 'BR', '右後']]) { const c = [sx * Q.x, Q.y, sz * Q.z], b = bag(), dirs = [[0, 1, 0], [0, -1, 0], [sx, 0, 0], [0, 0, sz]];
      const feetOn = sz > 0 ? [[1.13, 4.98, 0.94], [1.08, 4.5, 0.98], [1.215, 4.74, 0.56]] : [[1.31, 4.86, -1.52], [1.32, 4.46, -1.52], [1.165, 4.7, -1.02]];
      feetOn.forEach((p, i) => { const a = [sx * p[0], p[1], p[2]], e = add(c, mul(unit(sub(a, c)), 0.1)); b.put('aluDull', rod(a, e, 0.021), xf(K.lathe([[0.055, 0], [0.055, 0.012], [0.03, 0.022], [0.026, 0.045], [0, 0.045]], { seg: 14 }).applyMatrix4(mat4({ y: [sx, 0, sz * (i < 2 && sz > 0 ? 0.5 : 0)] })), { p: a })); if (i === 0) b.put('foil', wrap(vec.lerp(a, e, 0.16), vec.lerp(a, e, 0.84), 0.033, { seed: sx * 3 + sz + 40, tone: FOIL.amber, ring: n(10, 6), cell: cell(0.035) })); });
      const e = Q.body - 0.012, V8 = range(8, (i) => add(c, [(i & 1 ? 1 : -1) * e, (i & 2 ? 1 : -1) * e, (i & 4 ? 1 : -1) * e])); [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]].forEach((q, i) => b.put('foil', panel(q.map((k) => V8[k]), { tone: '#57544f', amp: 0.004, size: 0.07, seed: 600 + i + sx * 7 + sz * 13, cell: cell(0.055), gap: 0, lift: 0.012, roll: 0.014 })));
      b.put('iron', ...dirs.map((d) => K.lathe([[0.062, 0.09], [0.062, 0.115], [0.05, 0.12], [0.04, 0.12]], { seg: 18 }).applyMatrix4(mat4({ p: c, y: d })))); b.put('steel', K.sweep([add([sx * feetOn[2][0], feetOn[2][1], feetOn[2][2]], [0, 0.07, 0]), add(vec.lerp([sx * feetOn[2][0], feetOn[2][1], feetOn[2][2]], c, 0.5), [0, 0.1, 0]), add(c, [0, 0.07, -sz * 0.09])], { r: 0.008, seg: n(16, 6), ring: 6 }));
      up(`Quad${nm}`, { zh: `推進器組 ${zh}`, tech: '車削噴嘴＋三腳外伸架', explode: [sx * 1.7, RISE, sz * 1.7] }, b.meshes(), K.instances(heat, hot, dirs.map((d) => mat4({ p: c, y: d })))); } }

  // ---------------------------------------------------------------- 13. antennas
  const dishGeo = (r, deep, t = 0.012) => { const k = n(14, 6), p = range(k, (i) => i / (k - 1)); return K.lathe([...p.map((u) => [r * u, deep * u * u - t]), [r + 0.006, deep - t * 0.4], ...p.slice().reverse().map((u) => [r * u, deep * u * u])], { seg: n(56, 18), crease: 60 }); };
  const feed = (r, deep, h) => [K.lathe([[0.02, h - 0.05], [0.034, h - 0.03], [0.034, h + 0.02], [0.018, h + 0.035], [0, h + 0.035]], { seg: 16 }), ...range(4, (i) => { const a = TAU * (i + 0.5) / 4, u = 0.8; return tube([r * u * Math.cos(a), deep * u * u, r * u * Math.sin(a)], [0.026 * Math.cos(a), h, 0.026 * Math.sin(a)], 0.007, 6); })];
  const R = D.radar, S = D.sband, radarDish = new THREE.Group(), sDish = new THREE.Group(), sHead = new THREE.Group(); radarDish.name = 'RadarDish'; sDish.name = 'SBandDish'; sHead.name = 'SBandHead';
  { radarDish.position.set(...R.p); radarDish.rotation.set(-0.16, 0, 0, 'YXZ'); const deep = 0.1, turn = (g) => g.applyMatrix4(mat4({ y: [0, 0, 1] })), ribs = range(8, (i) => { const a = TAU * i / 8; return K.sweep(range(5, (k) => { const u = 0.25 + 0.7 * k / 4; return [R.r * u * Math.cos(a), deep * u * u - 0.02, R.r * u * Math.sin(a)]; }), { r: 0.008, seg: 8, ring: 5 }); });
    radarDish.add(mesh(turn(dishGeo(R.r, deep)), M.white), mesh(turn(merge(...ribs, ...feed(R.r, deep, 0.24), K.lathe([[0, -0.11], [0.07, -0.11], [0.085, -0.09], [0.085, -0.02], [0, -0.02]], { seg: 24 }))), M.aluDull));
    const y = R.p[1], b = bag(), F = R.foot; b.put('aluDull', K.lathe([[0.13, F[1] - 0.05], [0.13, F[1] + 0.02], [0.09, F[1] + 0.04], [0.075, y - 0.2], [0.095, y - 0.18], [0.095, y - 0.14], [0, y - 0.14]].map(([a, h]) => [a, h - y]), { seg: 28 }).translate(F[0], y, R.p[2] - 0.1), ...[-1, 1].map((s) => K.sweep([[0, -0.15, -0.1], [s * 0.14, -0.13, -0.1], [s * 0.18, -0.04, -0.07], [s * 0.18, 0.0, -0.055]], { r: 0.02, seg: 14, ring: 8 }).translate(...R.p)), xf(K.cyl(0.02, 0.36, { seg: 12 }), { r: [0, 0, 90], p: [0.18, 0, 0] }).translate(R.p[0], R.p[1], R.p[2] - 0.055)); b.put('black', xf(K.box(0.2, 0.12, 0.16, 0.02, 2), { p: [F[0], F[1] + 0.02, R.p[2] - 0.2] }));
    up('Radar', { zh: '會合雷達', tech: '車削拋物面＋萬向架', explode: [0, RISE + 0.75, 1.0], note: '碟面是獨立節點，可左右掃描、上下俯仰' }, b.meshes(), radarDish); }
  { const d = unit(S.dir), elbow = add(S.p, [0.02, -0.2, -0.13]), b = bag(); b.put('white', K.sweep([S.foot, add(S.foot, [-0.3, 0.1, 0.06]), add(elbow, [0.12, -0.22, -0.06]), elbow], { r: 0.026, seg: n(40, 12), ring: n(12, 6) }), rod(add(S.foot, [-0.05, -0.28, 0.02]), add(elbow, [0.13, -0.24, -0.06]), 0.016)); b.put('aluDull', K.lathe([[0.08, 0], [0.08, 0.025], [0.045, 0.04], [0.04, 0.08], [0, 0.08]], { seg: 20 }).applyMatrix4(mat4({ p: S.foot, y: [-0.9, 0.4, 0] })), xf(K.lathe([[0.05, -0.05], [0.06, -0.03], [0.06, 0.05], [0.04, 0.07], [0, 0.07]], { seg: 20 }), { p: elbow }), rod(elbow, add(S.p, mul(d, -0.09)), 0.022));
    sHead.position.set(...S.p); sHead.quaternion.copy(K.aim(d)); sHead.add(sDish); const deep = 0.13; sDish.add(mesh(dishGeo(S.r, deep), M.goldM), mesh(merge(...feed(S.r, deep, 0.27), xf(K.box(0.13, 0.1, 0.13, 0.02, 2), { p: [0, -0.07, 0] }), xf(K.torus(S.r, 0.009, { seg: n(56, 18), ring: 6 }), { r: [90, 0, 0] }).translate(0, deep, 0)), M.alu));
    up('SBand', { zh: '可動碟形天線', tech: '掃掠吊臂＋拋物面', explode: [-1.35, RISE + 0.7, 0.5] }, b.meshes(), sHead); }
  { const W = D.whip, b = bag(), h = W.top - W.p[1], tip = [W.p[0], W.top - 0.2, W.p[2]]; b.put('alu', xf(K.lathe([[0.05, -0.12], [0.05, 0.03], [0.022, 0.06], [0.014, 0.12], [0.012, h - 0.24], [0.022, h - 0.22], [0.022, h - 0.17], [0.007, h - 0.15], [0.004, h - 0.02], [0.011, h - 0.015], [0, h]], { seg: 12 }), { p: W.p }), ...range(6, (i) => { const a = TAU * i / 6; return tube(tip, add(tip, [0.2 * Math.cos(a), -0.12, 0.2 * Math.sin(a)]), 0.005, 5); }));
    for (const p of D.vhf) b.put('white', xf(K.lathe([[0.09, -0.1], [0.09, 0.02], [0.074, 0.03], [0.068, 0.12], [0.078, 0.125], [0.078, 0.145], [0.06, 0.15], [0.052, 0.22], [0.062, 0.225], [0.062, 0.245], [0.044, 0.25], [0.032, 0.33], [0, 0.345]], { seg: n(24, 10) }), { p }));
    up('Whips', { zh: '鞭狀與錐形天線', tech: '車削＋細桿', explode: [0, RISE + 1.0, -0.5] }, b.meshes()); }

  // ---------------------------------------------------------------- 14. back and sides: tanks, boxes, plumbing, stand-off feet, ascent engine
  { const b = bag(), f = folds(720, 0.14); for (const s of [-1, 1]) b.put('foil', K.warp(K.tint(K.boxUV(K.ball(0.215, n(28, 12)), 0.5), () => (s > 0 ? FOIL.gold : FOIL.silver)), (p, N) => add(p, mul(N, 0.008 * f(p[0] + p[2], p[1])))).translate(s * 0.46, 5.5, -1.23)); for (const s of [-1, 1]) b.put('aluDull', xf(K.torus(0.222, 0.012, { seg: n(40, 14), ring: 6 }), { p: [s * 0.46, 5.5, -1.23] }), rod([s * 0.46, 5.3, -1.1], [s * 0.46, 5.36, -1.42], 0.018));
    for (const [x, y] of [[1.13, 5.1], [1.13, 4.4], [1.08, 3.7], [-1.13, 5.0], [-1.13, 4.3], [-1.08, 3.7]]) b.put('aluDull', rod([x, y, -1.06], [x * 1.07, y - 0.06, -1.4], 0.022));
    const zb = D.aft.z[2] - 0.02, bx = (k, w, h, t, x, y, c) => { const g = K.boxUV(K.box(w, h, t, 0.014, 2), 1.6); b.put(k, xf(c ? K.tint(g, () => c) : g, { p: [x, y, zb - t / 2] })); }; bx('plate', 0.78, 0.62, 0.12, 0.56, 4.72, '#9aa0a6'); bx('plate', 0.62, 0.9, 0.1, -0.42, 4.58, '#595e64'); bx('black', 0.5, 0.36, 0.14, 0.62, 4.08, '#1d1e21');
    b.put('aluDull', ...range(9, (i) => xf(K.box(0.7, 0.012, 0.05), { p: [0.56, 4.47 + i * 0.062, zb - 0.135] })), ...range(8, (i) => xf(K.box(0.012, 0.8, 0.04), { p: [-0.67 + i * 0.071, 4.58, zb - 0.11] }))); // cooling fins
    b.put('steel', ...[0, 1, 2].map((i) => K.sweep([[0.14 + i * 0.045, 5.2, zb - 0.01], [0.13 + i * 0.045, 5.0, zb - 0.05], [0.08 + i * 0.04, 4.2, zb - 0.05], [0.2 + i * 0.03, 3.86 - i * 0.045, zb - 0.05], [0.9, 3.76 - i * 0.045, zb - 0.045], [1.1, 3.78 - i * 0.045, zb - 0.0]], { r: 0.011, seg: n(40, 12), ring: 6 })));
    // plumbing and access covers on the two tank bays
    for (const [x, y, z, r, d] of [[2.05, 4.4, 0.1, 0.13, [1, 0, 0]], [2.05, 4.36, -0.42, 0.09, [1, 0, 0]], [-1.7, 4.34, -0.02, 0.11, [-1, 0, 0]], [-1.7, 4.2, -0.42, 0.07, [-1, 0, 0]]]) b.put('alu', K.lathe([[r, 0], [r, 0.022], [r * 0.9, 0.03], [r * 0.62, 0.03], [r * 0.56, 0.022], [0, 0.022]], { seg: 28 }).applyMatrix4(mat4({ p: [x + d[0] * 0.012, y, z], y: d })));
    b.put('steel', K.sweep([[1.62, 3.5, 0.2], [1.9, 3.78, 0.2], [2.075, 4.05, 0.2], [2.08, 4.6, 0.22], [1.98, 4.86, 0.22], [1.7, 5.19, 0.22]], { r: 0.012, seg: n(44, 12), ring: 6 }), K.sweep([[-1.42, 3.52, 0.12], [-1.6, 3.8, 0.12], [-1.725, 4.02, 0.12], [-1.73, 4.55, 0.12], [-1.62, 4.8, 0.12], [-1.48, 5.05, 0.12]], { r: 0.012, seg: n(44, 12), ring: 6 }));
    for (const s of [-1, 1]) b.put('white', K.sweep([[s * 1.25, 4.72, 0.94], [s * 1.31, 4.74, 0.86], [s * 1.33, 4.92, 0.6], [s * 1.27, 4.95, 0.5]].map(([x, y, z]) => [x - s * 0.02, y + 0.1, z]), { r: 0.012, seg: n(20, 8), ring: 8 }));
    up('AscentFittings', { zh: '氣瓶、管線與電子箱', tech: '球＋掃掠＋盒', explode: [0, RISE, -1.75] }, b.meshes());
    const e = bag(); for (const [x, z] of [[0.92, 0.75], [-0.92, 0.75], [0.92, -0.95], [-0.92, -0.95]]) e.put('alu', xf(K.lathe([[0.07, 0], [0.07, 0.02], [0.035, 0.04], [0.035, 0.17], [0.08, 0.2], [0.08, 0.26]], { seg: 18 }), { p: [x, DS.y1, z] })); e.put('niobium', xf(K.lathe([[0.29, 0], [0.24, 0.08], [0.17, 0.17], [0.12, 0.25]], { seg: n(40, 14) }), { p: [0, DS.y1 + 0.02, -0.05] }));
    e.put('foil', panel([[-1.05, 3.415, -1.1], [1.05, 3.415, -1.1], [1.05, 3.415, 0.35], [-1.05, 3.415, 0.35]], { tone: FOIL.amber, amp: 0.02, size: 0.25, seed: 777, cell: cell(0.06) }));
    up('AscentEngine', { zh: '上升引擎與分離支腳', tech: '車削', explode: [0, RISE - 0.55, 0] }, e.meshes()); }

  // ---------------------------------------------------------------- 15. markings: an invented number and patch, no real agency
  { const cut = (w, h, draw) => K.texture(K.canvas(w, h, draw), { color: true, wrap: false }), ink = (map) => mat.paint('#ffffff', { map, alphaTest: 0.5, roughness: 0.55, side: THREE.DoubleSide });
    const decal = (P, w, h, [x, y], map, lift = 0.0215) => { const F = frame(P), g = K.flat([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]), t = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) t.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); const c = F.to2(onFace(P, x, y)); return mesh(xf(g, { p: [...c, lift] }).applyMatrix4(new THREE.Matrix4().makeBasis(...[F.X, F.Y, F.n].map((v) => new THREE.Vector3(...v))).setPosition(...F.o)), ink(map)); };
    const patch = cut(512, 512, (g) => { g.translate(256, 256); const disc = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }; disc(250, '#d9b25a'); disc(238, '#16243f'); disc(176, '#d9b25a'); disc(168, '#0c1424'); g.save(); g.beginPath(); g.arc(0, 0, 168, 0, 7); g.clip(); g.fillStyle = '#b9bbbd'; g.beginPath(); g.arc(0, 250, 200, 0, 7); g.fill(); g.fillStyle = '#9b9da0'; for (const [x, y, r] of [[-60, 90, 16], [40, 110, 24], [100, 140, 14]]) { g.beginPath(); g.ellipse(x, y, r, r * 0.5, 0, 0, 7); g.fill(); } g.strokeStyle = '#e8c36a'; g.lineWidth = 9; g.beginPath(); g.arc(-10, 60, 150, -2.7, -0.75); g.stroke(); g.fillStyle = '#f3e7c4'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, r = i % 2 ? 10 : 34; g.lineTo(96 + r * Math.sin(a), -48 - r * Math.cos(a)); } g.fill(); g.restore(); g.fillStyle = '#f3e7c4'; g.font = '700 40px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; [...'LUNAR SURVEY'].forEach((ch, i, s) => { g.save(); g.rotate((i - (s.length - 1) / 2) * 0.2); g.fillText(ch, 0, -206); g.restore(); }); g.font = '700 44px Georgia, serif'; g.fillText('07', 0, 208); });
    const word = (s, w, h, px, ink = '#ecebe4') => cut(w, h, (g) => { g.fillStyle = ink; g.font = `700 ${px}px "Arial Narrow", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, w / 2, h / 2 + px * 0.04); });
    const cheek = faces('cabin').find((f) => f.key === 'cheekL').pts, side = bayFace(2), front = bayFace(0), fuelFace = [[1.2, 3.75, 0.8], [1.66, 3.75, 0.8], [1.66, 4.6, 0.8], [1.2, 4.6, 0.8]];
    up('Patch', { zh: '虛構任務章', step: 'detail', tech: '畫布貼圖', explode: [0, RISE, 1.4] }, decal(cheek, 0.36, 0.36, [0.5, 0.76], patch));
    up('Number', { zh: '艙側編號', step: 'detail', tech: '畫布貼圖', explode: [1.15, RISE, 0] }, decal(fuelFace, 0.4, 0.34, [0.5, 0.5], word('07', 512, 436, 420, '#24262a'), 0.024));
    m.part('Lettering', { zh: '編號字樣', step: 'detail', tech: '畫布貼圖', explode: [1.25, 1.3, 0.25] }, decal(side, 0.92, 0.2, [0.5, 0.885], word('LANDER 07', 1024, 224, 190), 0.056)); }

  // ---------------------------------------------------------------- 16. the ground: stand, regolith, rocks, bootprints, a small seismometer
  function makeSoil() { // height of the soil at (x, z); everything on the ground asks this one function
    const N = K.noise(31), pads = range(4, (k) => leg(k).foot); return (x, z) => { const r = Math.hypot(x, z); let h = 0.05 * N.fbm(x * 0.55, z * 0.55, 0, 3) + 0.014 * N.fbm(x * 2.6, z * 2.6, 4, 3), flat = 1;
      for (const p of pads) flat = Math.min(flat, smooth(0.5, 1.1, Math.hypot(x - p[0], z - p[2]))); h *= flat; for (const p of pads) { const q = Math.hypot(x - p[0], z - p[2]) / D.leg.padR; h += 0.045 * Math.exp(-(((q - 1.13) / 0.16) ** 2)) * (0.7 + 0.5 * N(x * 5, z * 5)) - (q < 1 ? 0.012 : 0); }
      for (const [cx, cz, R, dep] of D.craters) { const q = Math.hypot(x - cx, z - cz) / R * (1 + 0.08 * N(x * 3, z * 3, 7)); if (q < 2) h += (q < 1 ? -dep * (1 - q * q) ** 1.15 : 0) + dep * 0.42 * Math.exp(-(((q - 1.03) / 0.24) ** 2)); }
      if (r < 2.6) h += (0.02 * N(Math.atan2(z, x) * 7, r * 0.7, 3) - 0.035 * smooth(1.6, 0.2, r)) * smooth(2.6, 1.2, r); // exhaust scoured it in rays
      return h - 0.075 * smooth(4.55, D.disc, r); }; }
  { const b = [], nr = n(58, 30), na = n(150, 60), R0 = D.disc, soil = K.surface((u, v) => { const r = R0 * u ** 0.86, a = v * TAU, x = r * Math.cos(a), z = -r * Math.sin(a); return [x, soilAt(x, z), z]; }, nr, na, { closeV: true, flip: false, uv: (u, v, p) => [p[0] / 0.9, p[2] / 0.9] }), N = K.noise(8), dk = new THREE.Color('#2c2c2d'), md = new THREE.Color('#494949'), lt = new THREE.Color('#6c6b6a'), c = new THREE.Color();
    const shadeSoil = ([x, y, z]) => { let k = 0.5 + 0.55 * N.fbm(x * 0.8, z * 0.8, 2, 4) + 0.18 * N(x * 9, z * 9); for (const [cx, cz, q] of D.craters) { const d = Math.hypot(x - cx, z - cz) / q; k += 0.32 * Math.exp(-(((d - 1.05) / 0.3) ** 2)) - 0.3 * smooth(0.95, 0.3, d); } const r = Math.hypot(x, z); k += 0.22 * smooth(2.4, 0.8, r) * (0.6 + N(Math.atan2(z, x) * 7, r)); return c.copy(dk).lerp(md, clamp(k * 2)).lerp(lt, clamp(k * 2 - 1)).clone(); };
    if (soil.attributes.normal.getY(5) < 0) { const i = soil.index.array, q = soil.attributes.normal.array; for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]; for (let k = 0; k < q.length; k++) q[k] = -q[k]; }
    K.tint(soil, shadeSoil); const dirt = mat.paint('#ffffff', { vertexColors: true, roughness: 0.96, normalMap: K.bump('rough', { size: 512, strength: 2.2 }, 21, 14, 5), normalScale: new THREE.Vector2(0.75, 0.75) });
    const lip = K.grid([range(na, (j) => { const a = TAU * j / na, x = R0 * Math.cos(a), z = -R0 * Math.sin(a); return [x, -0.14, z]; }), range(na, (j) => { const a = TAU * j / na, x = R0 * Math.cos(a), z = -R0 * Math.sin(a); return [x, soilAt(x, z), z]; })], { closeV: true, flip: true }); K.tint(lip, () => '#33322f');
    m.part('Regolith', { zh: '月壤台', step: 'form', tech: '高度場：坑、噴流沖刷、腳墊壓痕', explode: [0, -0.35, 0] }, mesh(merge(soil, lip), dirt), mesh(K.lathe([[0, -D.ground], [R0 + 0.0, -D.ground], [R0 + 0.02, -D.ground + 0.015], [R0 + 0.02, -0.14], [R0 + 0.006, -0.125], [R0 - 0.03, -0.125]], { seg: n(160, 48) }), M.iron));
    // rocks: a ball chopped by random planes, then roughened
    const rockGeo = (seed, seg) => { const r = K.rng(seed), P = range(11, () => ({ d: unit([r() * 2 - 1, r() * 1.6 - 0.8, r() * 2 - 1]), k: 0.55 + 0.35 * r() })), q = K.noise(seed); const g = K.warp(K.ball(1, seg), (p) => { let k = 1; for (const { d, k: h } of P) { const s = dot(p, d); if (s > h) k = Math.min(k, h / s); } return mul([p[0], p[1] * 0.78, p[2]], k * (1 + 0.07 * q(p[0] * 3, p[1] * 3, p[2] * 3))); }, 24); return K.tint(g, (p, N) => new THREE.Color('#3e3d3b').lerp(new THREE.Color('#7b7975'), clamp(0.3 + 0.5 * N[1] + 0.4 * q(p[0] * 5, p[1] * 5, p[2] * 5)))); };
    const r = K.rng(77), stone = mat.paint('#ffffff', { vertexColors: true, roughness: 0.93, normalMap: K.bump('rough', { size: 512, strength: 2.2 }, 21, 14, 5) }), put = (x, z, s, k = 0.3) => mat4({ p: [x, soilAt(x, z) + s * k, z], r: [r() * 40, r() * 360, r() * 40], s: [s * (0.85 + 0.4 * r()), s * (0.7 + 0.3 * r()), s] });
    const small = range(n(110, 40), () => { const a = r() * TAU, q = 0.5 + Math.sqrt(r()) * 4.4; return put(q * Math.cos(a), q * Math.sin(a), 0.012 + 0.035 * r() ** 3, 0.2); });
    m.part('Rocks', { zh: '岩塊與碎石', tech: '亂數平面切球＋陣列', explode: [0, -0.35, 0] }, ...[0, 1, 2].map((k) => K.instances(rockGeo(40 + k, n(18, 8)), stone, D.rocks.filter((_, i) => i % 3 === k).map(([x, z, s]) => put(x, z, s, 0.52)))), K.instances(rockGeo(50, 6), stone, small));
    // one bootprint: a pushed-up rim round a sole with cross bars, laid on the soil a few centimetres at a time
    const half = K.table([[-0.5, 0.0], [-0.47, 0.042], [-0.3, 0.054], [-0.05, 0.05], [0.25, 0.066], [0.42, 0.05], [0.5, 0.0]]), sole = K.surface((u, v) => { const L = 0.33, s = (u - 0.5) * 1.42, w = half(clamp(s, -0.499, 0.499)), k = (v - 0.5) * 2, x = k * (w + 0.05), over = Math.max(0, (Math.abs(s) - 0.5) * L), side = Math.abs(x) - w, d = over > 0 ? Math.hypot(over, Math.max(0, side)) : side, inn = smooth(0.004, -0.006, d), bar = inn * 0.009 * (Math.sin(s * L * TAU / 0.052) > -0.2 ? 1 : 0), rim = 0.0065 * Math.exp(-(((d - 0.016) / 0.014) ** 2)); return [x, 0.0005 + 0.7 * bar + rim - 0.014 * smooth(0.014, 0.05, d), s * L]; }, n(28, 16), n(11, 9), { uv: (u, v) => [v * 0.3, u * 0.5] });
    K.tint(sole, ([x, y]) => new THREE.Color('#262525').lerp(new THREE.Color('#474645'), y < 0 ? 1 : smooth(0.0, 0.0065, y)));
    const walk = (pts, step, start = 0) => { const P = K.spline(pts), L = K.pathLength(P.points(60)), k = Math.floor(L / step); return range(k, (i) => { const t = (i + 0.5) / k, a = P(t), q = P(Math.min(1, t + 0.02)), h = P(Math.max(0, t - 0.02)), d = unit([q[0] - h[0], 0, q[1] - h[1]]), s = (i + start) % 2 ? 1 : -1, x = a[0] + d[2] * 0.12 * s, z = a[1] - d[0] * 0.12 * s, e = 0.1, nn = unit([soilAt(x - e, z) - soilAt(x + e, z), 2 * e, soilAt(x, z - e) - soilAt(x, z + e)]); return mat4({ p: [x, soilAt(x, z) + 0.006, z], y: nn, up: add(d, mul([d[2], 0, -d[0]], s * 0.16)) }); }); };
    m.part('Bootprints', { zh: '靴印', step: 'detail', tech: '單一壓痕面片＋沿路徑陣列', explode: [0, -0.35, 0] }, K.instances(sole, dirt, [...walk([[0.62, 4.3], [1.15, 3.5], [1.75, 2.95], [2.25, 2.6]], 0.4), ...walk([[-0.6, 4.35], [-1.2, 3.75], [-2.0, 3.2], [-2.55, 3.2]], 0.42, 1), ...walk([[-2.4, 2.55], [-2.75, 1.6], [-3.1, 0.7]], 0.44), ...walk([[2.35, 2.2], [2.75, 1.5], [3.1, 0.95]], 0.42, 1), ...walk([[1.25, 3.0], [0.75, 3.45], [0.45, 3.95]], 0.38)]));
    // seismometer: base, foil drum, two tilted solar wings, a stub antenna
    const T = D.station, q = bag(), cells = K.texture(K.canvas(512, 256, (g) => { g.fillStyle = '#0a1226'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { const s = g.createLinearGradient(i * 64, j * 64, i * 64 + 64, j * 64 + 64); s.addColorStop(0, '#2c4f9c'); s.addColorStop(1, '#15264f'); g.fillStyle = s; g.fillRect(i * 64 + 3, j * 64 + 3, 58, 58); g.fillStyle = '#8fa2c4'; g.fillRect(i * 64 + 20, j * 64 + 3, 1.5, 58); g.fillRect(i * 64 + 42, j * 64 + 3, 1.5, 58); } }), { color: true, wrap: false }), wing = [];
    q.put('alu', xf(K.box(0.34, 0.025, 0.36, 0.008, 1), { p: [0, 0.075, 0] }), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, h]) => rod([a * 0.15, 0.08, h * 0.16], [a * 0.21, -0.02, h * 0.22], 0.012, { seg: 8 }))); q.put('foil', wrap([0, 0.085, 0], [0, 0.27, 0], 0.115, { seed: 90, tone: FOIL.gold, amp: 0.2, ring: n(22, 10), cell: 0.025, pinch: [0.1] }), panel(range(12, (i) => [0.112 * Math.cos(-TAU * i / 12), 0.268, 0.112 * Math.sin(-TAU * i / 12)]), { tone: FOIL.silver, amp: 0.006, size: 0.08, cell: 0.03, seed: 91 }));
    for (const s of [-1, 1]) { const M4 = mat4({ p: [s * 0.29, 0.2, 0], r: [0, 0, s * -34] }), w = K.flat(K.rrect(0.3, 0.32, 0.004)), t = w.attributes.uv, p = w.attributes.position; for (let i = 0; i < p.count; i++) t.setXY(i, p.getY(i) / 0.32 + 0.5, p.getX(i) / 0.3 + 0.5); wing.push(xf(w, { r: [-90, 0, 0], p: [0, 0.0085, 0] }).applyMatrix4(M4)); q.put('alu', K.box(0.32, 0.016, 0.34, 0.005, 1).applyMatrix4(M4), rod([s * 0.12, 0.1, 0.12], [s * 0.36, 0.13, 0.12], 0.008, { seg: 6 })); }
    q.put('white', rod([0.05, 0.27, -0.05], [0.05, 0.72, -0.05], 0.007, { seg: 6 }), xf(K.lathe([[0, 0], [0.03, 0], [0.03, 0.05], [0, 0.06]], { seg: 14 }), { p: [0.05, 0.71, -0.05] }));
    const st = group(...q.meshes(), mesh(merge(...wing), mat.plastic('#ffffff', { map: cells, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 }))); st.position.set(T.p[0], soilAt(T.p[0], T.p[2]), T.p[2]); st.rotation.y = T.yaw * K.RAD;
    m.part('Seismometer', { zh: '月震儀', tech: '盒＋箔筒＋太陽能板', explode: [-0.5, -0.1, 0.5] }, st); }

  // ---------------------------------------------------------------- motions
  const scan = (t, p) => { const k = t / p * TAU; radarDish.rotation.set(-0.16 + 0.22 * Math.sin(k * 2), 0.85 * Math.sin(k), 0); sDish.rotation.set(0.3 * Math.sin(k), 0, 0.28 * Math.sin(k * 2)); };
  m.motion('Radar', { zh: '雷達與天線掃描', period: 8, trigger: ['Radar', 'SBand'], sounds: [{ t: 0, kind: 'whirr', f: 140, gain: 0.2 }] }, (t) => scan(t, 8));
  m.control('Hatch', { zh: '前艙門', kind: 'toggle', time: 1.6, sound: 'click', sound2: 'thud', names: ['打開', '關上'] }, (v) => { door.rotation.y = -1.72 * smooth(0, 1, v); });
  m.control('Tray', { zh: '工具托盤高度', part: 'EquipmentBay', kind: 'slide', hint: '收短吊索，托盤抬到水平' }, (v) => setTray(lerp(B.drop, -4, v)));
  m.motion('Liftoff', { zh: '上升段分離起飛', period: 12, sounds: [{ t: 0.8, kind: 'clack' }, { t: 1, kind: 'whirr', f: 70, gain: 0.35 }, { t: 11.2, kind: 'thud' }], when: (v) => !v.Hatch, why: '先關上艙門' }, (t) => { const k = smooth(0.8, 5.2, t) * (1 - smooth(6.6, 11.2, t)), kick = Math.sin(clamp((t - 0.8) / 4) * Math.PI) * 0.05; for (const g of fly) { g.position.set(0, 3.0 * k, 0.55 * k * kick * 4); } scan(t, 12); });
  // touchdown: the legs hang 0.16 m further out in flight; once the pads are down the body sinks on the struts, the probes fold as the soil comes up
  m.motion('Touchdown', { zh: '著陸，腿部壓縮', period: 5, loop: false, sounds: [{ t: 2.6, kind: 'thud', f: 80 }] }, (t) => {
    const s = clamp(t / 2.6), y = t < 2.6 ? lerp(1.7, 0.145, s) : 0.145 * Math.exp(-(t - 2.6) * 2.6) * Math.cos((t - 2.6) * 4.4) * (1 - smooth(4.2, 5, t)), ext = Math.min(0.16, y / -leg(0).axis[1]);
    for (const p of m.parts) if (!GROUND.includes(p.name)) p.inner.position.y = y;
    for (const { foot, probe, L } of feet) { foot.position.set(...add(L.foot, mul(L.axis, ext))); if (probe) { const h = 0.095 + y + L.axis[1] * ext; probe.rotation.x = Math.max(probe.userData.rest, Math.asin(clamp(h / D.leg.probe))); } } });
  const GROUND = ['Blockout', 'Regolith', 'Rocks', 'Bootprints', 'Seismometer'];
  return m;
}
