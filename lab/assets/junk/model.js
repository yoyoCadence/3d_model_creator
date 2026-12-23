// 戎克船: planks lofted through the table of offsets, battened sails with a belly in every panel, rigging tied to real batten ends.
import * as K from '../../kit/index.js';
import sheet, { D, hull, atZ, sailPoint, crowsFeet, mastAt, deckY, bowEdge, anchorPoints, rudderHoles, swing } from './sheet.js';
import * as P from './paint.js';
import { buildSea, wavePhase, WAVE_K } from './sea.js';
const { THREE, mat, mesh, at, xf, merge, sweep, lathe, box, mat4, instances, tint, lerp, clamp, smooth, range, rng, noise, TAU, RAD } = K;

const C = (h) => new THREE.Color(h), mixC = (a, b, t) => C(a).lerp(C(b), clamp(t));
const HUES = { plank: '#8a5630', plankDark: '#5b371f', wale: '#2c211b', white: '#ece6d6', green: '#2f7459', red: '#b8372b', deck: '#b68c5a', mast: '#b58350', bamboo: '#cfa765', rope: '#a68d63', iron: '#3a3633', gold: '#d9a441', tar: '#4a3426', jar: '#6b3d22' };

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), grime = noise(31);
  // everything that floats hangs from one group, so the swell moves one node
  const ship = new THREE.Group(); ship.name = 'Ship'; m.rig.add(ship);
  const aboard = (...a) => { const inner = m.part(...a); ship.add(inner.parent); return inner; };

  // ---------------------------------------------------------------- materials: colour lives in the vertices, wear in the maps
  const grain = K.wood({ base: '#e6dfd6', dark: '#a39482', light: '#ffffff', seed: 6, rings: 3, streak: 0.45 }), grainBump = K.bump('grain', { strength: 0.9 }, 3, 10);
  const wood = mat.paint('#ffffff', { vertexColors: true, map: grain, normalMap: grainBump, roughness: 0.72 });
  const oiled = mat.lacquer('#ffffff', { vertexColors: true, map: grain, normalMap: grainBump, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.45 });
  const paint = mat.paint('#ffffff', { vertexColors: true, map: P.wornPaint(5), normalMap: grainBump, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.56 });
  const rope = mat.cloth(HUES.rope, { map: P.ropeMap(), normalMap: P.ropeNormal(), side: THREE.FrontSide }), iron = mat.iron(), gold = mat.gold({ roughness: 0.34, color: '#d9a84c' }), bambooMat = mat.paint('#ffffff', { vertexColors: true, roughness: 0.46 });
  const caulk = mat.paint('#ffffff', { vertexColors: true, roughness: 0.95 });

  // ---------------------------------------------------------------- helpers
  const hue = (g, c, vary = 0, seed = 1) => { const q = noise(seed), base = C(c); return tint(g, ([x, y, z]) => base.clone().multiplyScalar(1 + vary * q(x * 1.7, y * 1.7, z * 1.7))); };
  const timber = (g, c = HUES.plank, vary = 0.25) => hue(K.boxUV(g, 1.7), c, vary);
  /** Board with broken edges, kept light: there are hundreds. */
  const board = (w, h, d, r) => box(w, h, d, r, 1);
  /** Squared timber from a to b, w across and h deep, edges broken. */
  const beam = (a, b, w, h, c = HUES.plank, up = Math.abs(b[1] - a[1]) > 0.9 * Math.hypot(b[0] - a[0], b[2] - a[2]) ? [1, 0, 0] : [0, 1, 0]) => timber(sweep([a, b], { raw: true, up, seg: 2, shape: () => K.rrect(h, w, Math.min(w, h) * 0.18, 2) }), c);
  /** Rope with a little sag: r is the real radius, 2 to 4 cm. */
  const line = (a, b, sag = 0, r = 0.024, seg = 10) => sweep(range(seg + 1, (i) => { const t = i / seg; return [0, 1, 2].map((k) => lerp(a[k], b[k], t) - (k === 1 ? 4 * sag * t * (1 - t) : 0)); }), { raw: true, r, ring: 5, uvLen: 0.16 });
  const path = (pts, r, seg, o = {}) => sweep(pts, { r, seg: n(seg, 6), ring: 6, uvLen: 0.16, ...o });
  const nodes = (list, geo, material) => instances(geo, material, list);
  // ropes whose two ends move are single nodes: a unit rope turned and stretched between its ends
  const unit = sweep(range(3, (i) => [0, i / 2, 0]), { raw: true, r: 1, ring: 5 }), t1 = unit.attributes.uv, Y = new THREE.Vector3(0, 1, 0); for (let i = 0; i < t1.count; i++) t1.setX(i, t1.getX(i) * 24);
  const strandOf = (parent, r) => { const o = mesh(unit, rope); parent.add(o); return (a, b) => { const d = b.clone().sub(a), L = d.length(); o.position.copy(a); o.quaternion.setFromUnitVectors(Y, d.normalize()); o.scale.set(r, L, r); }; };

  // ---------------------------------------------------------------- 1. the hull surface, sampled once on a fine lattice
  const NS = 480, NW = 120, lattice = range(NS + 1, (i) => range(NW + 1, (j) => hull(i / NS, 6 * j / NW)));
  const normals = lattice.map((row, i) => row.map((_, j) => { const a = lattice[Math.max(0, i - 1)][j], b = lattice[Math.min(NS, i + 1)][j], c = row[Math.max(0, j - 1)], d = row[Math.min(NW, j + 1)], u = [0, 1, 2].map((k) => b[k] - a[k]), v = [0, 1, 2].map((k) => d[k] - c[k]), q = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...q) || 1; return q.map((x) => x / l); }));
  const look = (A, s, w) => { const x = clamp(s) * NS, y = clamp(w / 6) * NW, i = Math.min(NS - 1, Math.floor(x)), j = Math.min(NW - 1, Math.floor(y)), u = x - i, v = y - j; return [0, 1, 2].map((k) => lerp(lerp(A[i][j][k], A[i + 1][j][k], u), lerp(A[i][j + 1][k], A[i + 1][j + 1][k], u), v)); };
  /** Point on the planking, off metres outside it. side: +1 port, -1 starboard. */
  const skin = (s, w, off = 0, side = 1) => { const p = look(lattice, s, w), q = look(normals, s, w); return [side * Math.max(0.01, p[0] + q[0] * off), p[1] + q[1] * off, p[2] + q[2] * off]; };
  const along = (w, off, from = 0, to = 1, count = 60, side = 1) => range(count, (i) => skin(lerp(from, to, i / (count - 1)), w, off, side));
  /** Half width inside the hull at length z and height y. */
  const inside = (z, y) => { let s = atZ(5, z), w = 5; for (let k = 0; k < 4; k++) { let a = 0, b = 6; for (let i = 0; i < 16; i++) { const c = (a + b) / 2; if (look(lattice, s, c)[1] < y) a = c; else b = c; } w = (a + b) / 2; s = clamp(s + (z - look(lattice, s, w)[2]) / 24.5); } return look(lattice, s, w)[0] - 0.15; };

  // ---------------------------------------------------------------- 2. rough masses
  const slab = K.superellipse(D.sea.b, D.sea.a, D.sea.e, 40);
  m.block(K.mould(slab, [[0, 0], [0, D.wl]]), K.loft([0, 0.12, 0.3, 0.5, 0.7, 0.88, 1].map((s) => [...range(7, (w) => hull(s, w)), ...range(7, (w) => hull(s, 6 - w)).map(([x, y, z]) => [-x, y, z])]), { linear: true }), xf(board(D.cabin.w, 2.6, 3.6), { p: [0, 6, -5.2] }),
    ...['main', 'fore', 'mizzen'].flatMap((k) => { const M = D.masts[k], N = D.sails[k].battens.length - 1; return [sweep([mastAt(k, M.foot[0]), mastAt(k, M.top[0])], { raw: true, r: M.r[0], ring: 8 }), K.xf(K.shell((u, v) => sailPoint(k, u, Math.round(v * N)), 2, N + 1, 0.2), {})]; }));

  // ---------------------------------------------------------------- 3. planking
  // one plank: a strip of the hull between two lines, edges dropped into the seam, so every seam is a real groove
  const LAP = [[0, -0.045], [0.035, -0.002], [0.12, 0.012], [0.5, 0.018], [0.88, 0.012], [0.965, -0.002], [1, -0.045]];
  function plank(side, w0, w1, s0, s1, seg, seed, colour) {
    const r = rng(seed), du = r() * 3, dv = r(), k = r.range(0.86, 1.1), warm = r.range(-0.05, 0.05), g0 = 0.006 / 24;
    const rows = range(seg, (i) => LAP.map(([p, off]) => { const w = lerp(w0, w1, p), a = s0(w) + g0, b = s1(w) - g0, t = i / (seg - 1), end = i === 0 || i === seg - 1; return skin(lerp(a, b, t), w, end ? Math.min(off, -0.03) : off, side); }));
    const g = K.grid(rows, { flip: side > 0, uv: (u, v, p) => [p[2] / 2.6 + du, v * 0.16 + dv] });
    return tint(g, (p) => { const c = colour(p, w0); return c.multiplyScalar(k).offsetHSL(warm * 0.12, 0, 0); });
  }
  const ends = (v) => (typeof v === 'function' ? v : () => v);
  /** A full strake: planks 4 to 6 m long, butts staggered from strake to strake. */
  function strake(side, w0, w1, from, to, seed, colour) {
    const r = rng(seed * 7 + 3), A = ends(from), B = ends(to), span = B(w0) - A(w0), cuts = [0]; let q = r.range(0.07, 0.2) / span; while (q < 0.93) { cuts.push(q); q += r.range(0.17, 0.25) / span; } cuts.push(1);
    return cuts.slice(1).map((c, i) => plank(side, w0, w1, (w) => lerp(A(w), B(w), cuts[i]), (w) => lerp(A(w), B(w), c), n(Math.max(5, Math.round((c - cuts[i]) * span * 42)), 3), seed * 31 + i, colour));
  }
  const streak = (x, y, z) => smooth(0.12, 0.5, grime(z * 3.4, y * 0.35, x)); // dirt runs down the side
  const colours = {
    bottom: ([x, y, z]) => mixC(HUES.white, '#8d9a7c', smooth(3.5, 2.7, y) * 0.5 + 0.22 * grime(z * 0.9, y * 2, 3)).lerp(C('#a58a63'), streak(x, y, z) * 0.38),
    top: ([x, y, z]) => mixC(HUES.plank, '#4a2b17', streak(x, y, z) * 0.42 + 0.12),
    green: ([x, y, z]) => mixC(HUES.green, '#7fa588', 0.2 + 0.32 * grime(z * 0.7, y * 1.1, 5)).lerp(C('#234f3e'), streak(x, y, z) * 0.5),
  };
  const bottomLines = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.34, 2.67, 3], topLines = [3, 3.5, 4, 5], railLines = [5, 5.26, 5.5, 5.75, 6];
  for (const side of [1, -1]) {
    const L = side > 0 ? 'Port' : 'Starboard', zh = side > 0 ? '左舷' : '右舷', pairs = (a) => a.slice(1).map((w, i) => [a[i], w]);
    const white = pairs(bottomLines).flatMap(([a, b], i) => strake(side, a, b, 0, 1, 10 + i, colours.bottom)), brown = pairs(topLines).flatMap(([a, b], i) => strake(side, a, b, 0, bowEdge, 40 + i, colours.top));
    const green = [...pairs(topLines).flatMap(([a, b], i) => strake(side, a, b, bowEdge, 1, 60 + i, colours.green)), ...pairs(railLines).flatMap(([a, b], i) => strake(side, a, b, 0, 1, 80 + i, colours.green))];
    // the seams show this: lime putty under the white, dark under the rest; and the inner face of the hull
    const seam = tint(K.surface((u, v) => skin(u, v * 6, -0.03, side), n(80, 30), 25, { flip: side > 0 }), (p, q, [, v]) => (v < 0.5 ? '#7a705c' : '#1d1510'));
    const inner = tint(K.surface((u, v) => skin(u, v * 6, -0.13, side), n(80, 30), 31, { flip: side < 0, uv: (u, v) => [u * 9, v * 5] }), (p, q, [, v]) => (v / 5 > 0.83 ? '#7d5936' : '#6a452a'));
    const lips = [0, 1].map((s) => K.grid(range(25, (j) => [skin(s, j / 4, 0, side), skin(s, j / 4, -0.13, side)]), { flip: (s === 1) === side > 0 }));
    aboard(`Planking${L}`, { zh: `${zh}船殼板`, step: 'form', tech: '放樣：每塊船板都是型線表上的一條帶子', explode: [side * 5.2, 0, 0], note: '一側 18 列船板，接頭錯開；板縫是真的凹槽，漆色的邊界就是板縫' }, mesh(merge(white), paint), mesh(merge(brown), oiled), mesh(merge(green), paint), mesh(seam, caulk), mesh(inner, wood), mesh(timber(merge(lips), HUES.plankDark), wood));
    // wales: half logs bolted over the seams; the mouldings cover the edges between two colours
    const log = sweep(along(4, 0.05, 0, 0.99, 90, side), { up: [0, 1, 0], seg: n(80, 30), shape: () => K.superellipse(0.15, 0.105, 2.6, 10), uvLen: 3 }), rub = sweep(along(3.5, 0.03, 0, 0.985, 90, side), { up: [0, 1, 0], seg: n(70, 30), shape: () => K.superellipse(0.06, 0.06, 2.6, 6), uvLen: 3 });
    const trim = (pts, r, c) => hue(sweep(pts, { up: [0, 1, 0], seg: n(66, 30), shape: () => K.superellipse(r, 0.04, 2.6, 6), uvLen: 3 }), c, 0.08), edge = (k) => range(30, (i) => { const w = 3 + 2 * i / 29; return skin(bowEdge(w) + k, w, 0.018, side); });
    const bolts = range(27, (i) => { const s = 0.015 + i * 0.0365, p = skin(s, 4, 0.15, side), q = look(normals, s, 4); return mat4({ p, y: [q[0] * side, q[1], q[2]] }); });
    aboard(`Wales${L}`, { zh: `${zh}大㯊與壓條`, step: 'form', tech: '掃掠：沿型線走', explode: [side * 7.2, 0, 0] }, mesh(merge(hue(log, HUES.wale, 0.3), hue(rub, HUES.plankDark, 0.3)), wood), mesh(merge(trim(along(3, 0.02, 0, 0.985, 90, side), 0.045, HUES.red), trim(along(5, 0.02, 0, bowEdge(5), 80, side), 0.055, HUES.white), trim(edge(0), 0.05, HUES.white), trim(edge(0.0045), 0.04, HUES.red)), paint), nodes(bolts, lathe([[0, 0], [0.045, 0], [0.04, 0.018], [0, 0.03]], { seg: 8 }), iron));
    // cap rail, carried past the bow as an upturned horn
    const tip = skin(1, 6, -0.05, side), cap = [...along(6, -0.06, 0, 1, 70, side).map(([x, y, z]) => [x, y + 0.03, z]), [tip[0] + side * 0.05, tip[1] + 0.2, tip[2] + 0.2], [tip[0] + side * 0.1, tip[1] + 0.46, tip[2] + 0.3]];
    aboard(`CapRail${L}`, { zh: `${zh}舷牆壓頂`, tech: '掃掠：矩形截面', explode: [side * 5.2, 2.6, 0] }, mesh(hue(sweep(cap, { up: [0, 1, 0], seg: n(110, 40), shape: (t) => K.superellipse(0.07 * lerp(1, 0.75, smooth(0.96, 1, t)), 0.17 * lerp(1, 0.5, smooth(0.95, 1, t)), 4, 12), uvLen: 3 }), HUES.red, 0.16), paint));
    // the dragon eye: a dome laid on the planking, ringed in red
    const E = D.eye, spot = (r, a, off, ds = 0, dw = 0, k = [1, 1]) => skin(E.s + ds + E.rs * k[0] * r * Math.cos(a), E.w + dw + E.rw * k[1] * r * Math.sin(a) * (1 - 0.32 * smooth(0, 1, -Math.cos(a) * k[0])), off, side);
    const dome = (k, h0, h1, ds, dw) => K.surface((u, v) => spot(Math.max(1e-3, u), v * TAU, h0 + (h1 - h0) * Math.sqrt(1 - u * u * 0.98), ds, dw, k), n(6, 4), n(30, 16), { closeV: true, flip: side > 0 }), ring = sweep(range(48, (i) => spot(1.04, i / 48 * TAU, 0.05)), { closed: true, r: 0.062, seg: n(72, 24), ring: 8 });
    const gills = range(3, (i) => sweep(range(12, (k) => { const t = k / 11; return skin(E.s - 0.053 - i * 0.0105 + 0.01 * Math.sin(t * 3.1), lerp(5.78, 4.75 + i * 0.16, t), 0.022, side); }), { r: (t) => 0.012 + 0.032 * Math.sin(Math.PI * t), seg: n(28, 8), ring: 6 }));
    aboard(`Eye${L}`, { zh: `${zh}龍目`, step: 'detail', tech: '貼著船殼取點的圓頂', explode: [side * 9, 0.8, 1.2] }, mesh(dome([1, 1], 0.02, 0.09, 0, 0), mat.lacquer('#f4efe2', { roughness: 0.4 })), mesh(ring, mat.lacquer(HUES.red)), mesh(dome([0.36, 0.52], 0.075, 0.16, 0.006, -0.02), mat.lacquer('#14110f')), mesh(dome([0.09, 0.13], 0.145, 0.17, 0.0095, 0.09), mat.paint('#ffffff')), mesh(merge(...gills), mat.paint('#efe7d2', { roughness: 0.5 })));
  }

  // ---------------------------------------------------------------- 4. keel, bulkheads, bow and stern boards
  const keelLine = [...range(40, (i) => { const [, y, z] = hull(i / 39, 0); return [0, y - 0.02, z]; })], rudderFoot = hull(0, 0);
  aboard('Keel', { zh: '龍骨與艏柱', step: 'form', tech: '掃掠', explode: [0, -3.2, 0] }, mesh(timber(sweep(keelLine, { up: [0, 1, 0], seg: n(60, 20), shape: () => K.rrect(0.3, 0.38, 0.05, 2) }), HUES.plankDark), wood));
  // a bulkhead is a cross-section of the same table, cut from thick planks
  const bulkhead = (s) => { const top = deckY(hull(s, 5)[2]) - 0.1, half = range(24, (i) => skin(s, 5.6 * i / 23, -0.14)).filter(([, y]) => y < top), z = hull(s, 2)[2], e = half[half.length - 1], o = [...half.map(([x, y]) => [x, y]), [e[0], top], [-e[0], top], ...half.slice().reverse().map(([x, y]) => [-x, y])]; return xf(K.extrude(o, 0.12), { p: [0, 0, z] }); };
  aboard('Bulkheads', { zh: '水密隔艙板', step: 'form', tech: '擠出：同一張型線表的斷面', explode: [0, 0, 0], note: '九道隔艙板把船艙分成十格，撞破一格不會沉；用剖面檢視可以看到' }, mesh(timber(merge(D.bulkheads.map(bulkhead)), '#9a6c42', 0.3), wood));
  const boardUV = (g, x, y0, y1, flip = 1) => { const p = g.attributes.position, t = g.attributes.uv; for (let i = 0; i < p.count; i++) t.setXY(i, 0.5 + flip * p.getX(i) / (2 * x), (p.getY(i) - y0) / (y1 - y0)); return g; };
  const across = (s, w0, w1, bulge, front, inset = 0.03) => K.surface((u, v) => { const p = skin(s, lerp(w0, w1, v)), h = p[0] - inset, x = lerp(-h, h, u); return [x, p[1], p[2] + bulge * (1 - (x / Math.max(h, 0.3)) ** 2)]; }, n(21, 7), n(28, 12), { flip: !front });
  const sb = D.bowBoard, bow = boardUV(across(sb, 0, 6, 0.06, true), 1.98, 3.05, 7.6), bowTex = K.texture(P.bowBoard(), { color: true, wrap: false }), bowRim = sweep([...range(26, (i) => skin(sb, 6 - i * 6 / 25, -0.03)), ...range(26, (i) => skin(sb, i * 6 / 25, -0.03, -1))].map(([x, y, z]) => [x, y, z + 0.05]), { r: 0.055, seg: n(90, 24), ring: 6 });
  aboard('BowBoard', { zh: '船頭彩繪板', step: 'form', tech: '直紋面＋程式畫的彩繪', explode: [0, 0.6, 4.6] }, mesh(bow, mat.paint('#ffffff', { map: bowTex, roughness: 0.52, side: THREE.DoubleSide })), mesh(hue(bowRim, HUES.red, 0.1), paint));
  const BM = D.beam, headBeam = timber(xf(K.extrude(K.rrect(0.36, 0.36, 0.07), BM.half * 2, { bevel: 0.05 }), { r: [0, 90, 0], p: [0, BM.y, BM.z] }), HUES.wale, 0.3), collars = [-1, 1].flatMap((s) => [2.32, 1.85].map((x) => xf(board(0.09, 0.4, 0.4, 0.03), { p: [s * x, BM.y, BM.z] })));
  aboard('HeadBeam', { zh: '碇梁', tech: '擠出＋鐵箍', explode: [0, 1.6, 6.4] }, mesh(headBeam, wood), mesh(merge(collars), iron));

  const st = [hull(0, 0), hull(0, 6)], [yB, yT] = [st[0][1], st[1][1]], vOf = (y) => 1 - (y - yB) / (yT - yB), sternTex = K.texture(P.sternPanel({ nameY: vOf(5.62), fieldY: vOf(5.95) }), { color: true, wrap: false });
  const panel = boardUV(across(0, 0, 6, -0.1, false), 2.3, yB, yT, -1), onStern = (x, y, off = 0) => { let a = 0, b = 6; for (let i = 0; i < 18; i++) { const c = (a + b) / 2; if (look(lattice, 0, c)[1] < y) a = c; else b = c; } const p = look(lattice, 0, a), h = p[0] - 0.03; return [x, y, p[2] - 0.1 * (1 - (x / Math.max(h, 0.3)) ** 2) - off]; };
  const frame = sweep([...range(20, (i) => skin(0, 6 - i * 6 / 19, -0.02)), ...range(20, (i) => skin(0, i * 6 / 19, -0.02, -1))].map(([x, y, z]) => [x, y, z - 0.04]), { seg: n(90, 24), shape: () => K.superellipse(0.1, 0.1, 3, 10) }), sill = [5.95, 5.29].map((y) => sweep(range(12, (i) => onStern(lerp(-2.12, 2.12, i / 11) * (y < 5.5 ? 0.98 : 1), y, 0.03)), { seg: n(24, 8), shape: () => K.superellipse(0.06, 0.05, 3, 8) }));
  aboard('SternPanel', { zh: '船尾彩繪板', step: 'form', tech: '直紋面＋程式畫的鳳凰', explode: [0, 0.6, -4.6], note: '畫布 2048 × 2048，翅膀與尾羽用同一支羽毛函式疊出來' }, mesh(panel, mat.paint('#ffffff', { map: sternTex, roughness: 0.5, side: THREE.DoubleSide })), mesh(merge(hue(frame, HUES.red, 0.12)), paint), mesh(merge(sill), gold));
  // carved crest on top of the stern
  const crestHalf = [[2.32, -0.1], [2.36, 0.5], [2.02, 0.42], [1.72, 0.44], [1.46, 0.72], [1.05, 0.66], [0.72, 0.68], [0.4, 0.9], [0, 0.96]], crestLine = K.spline(crestHalf).points(40), crestOut = [...crestLine, ...crestLine.slice(0, -1).reverse().map(([x, y]) => [-x, y])], tilt = Math.atan(0.387) / RAD, toCrest = { r: [-tilt, 0, 0], p: [0, D.crest.y0, -12.2] };
  const scroll = (x, y, s, k) => sweep(range(26, (i) => { const t = i / 25, a = -0.6 + 5.4 * t, r = 0.2 * s * (1 - 0.72 * t); return [x + k * Math.cos(a) * r, y + Math.sin(a) * r, 0.1]; }), { r: (t) => 0.034 * (1 - 0.5 * t), seg: n(22, 10), ring: 5 }), scrolls = [-1, 1].flatMap((k) => [scroll(k * 0.62, 0.36, 1.1, k), scroll(k * 1.2, 0.34, 1, -k), scroll(k * 1.78, 0.2, 0.8, k)]), both = (g) => merge(g, xf(g.clone(), { r: [0, 180, 0] }));
  aboard('Crest', { zh: '船尾頂飾', step: 'detail', tech: '擠出＋捲雲掃掠', explode: [0, 3.2, -5.4] }, mesh(xf(hue(K.boxUV(K.extrude(crestOut, 0.13, { bevel: 0.03 }), 2), HUES.green, 0.2), toCrest), paint), mesh(xf(both(merge(...scrolls, sweep(crestOut.map(([x, y]) => [x * 0.975, y - 0.05, 0.075]), { r: 0.028, seg: n(80, 30), ring: 5 }))), toCrest), mat.paint('#efe6cf')), mesh(xf(both(xf(lathe([[0, 0], [0.2, 0], [0.2, 0.05], [0.14, 0.08], [0, 0.11]], { seg: n(28, 12) }), { r: [90, 0, 0], p: [0, 0.46, 0.06] })), toCrest), gold));

  // ---------------------------------------------------------------- 5. decks, hatches, bulwark timbers
  const boards = (z0, z1, count, seed, y = deckY) => range(count, (i) => { const r = rng(seed + i), k = r.range(0.84, 1.1), du = r() * 4, dv = r(), c = C(HUES.deck).multiplyScalar(k), seg = n(Math.ceil((z1 - z0) / 0.9) + 2, 4), g = K.grid(range(seg, (a) => { const z = lerp(z0, z1, a / (seg - 1)), h = y(z), b = inside(z, h); return [[0.012, -0.03], [0.06, 0], [0.5, 0.004], [0.94, 0], [0.988, -0.03]].map(([p, d]) => { const x = b * (2 * (i + p) / count - 1); return [x, h + d + 0.09 * (1 - (x / b) ** 2), z]; }); }), { uv: (u, v, p) => [p[2] / 2.4 + du, v * 0.15 + dv] }); return tint(g, ([x, , z]) => c.clone().lerp(C('#6f5436'), 0.3 + 0.5 * grime(x * 1.3, z * 0.8, 7))); });
  const K0 = D.decks, under = (z0, z1) => K.surface((u, v) => { const z = lerp(z0, z1, u), h = deckY(z), b = inside(z, h) + 0.04; return [lerp(-b, b, v), h - 0.028, z]; }, n(14, 5), 5, {});
  const riser = (z, y0, y1) => { const b = inside(z, y1); return range(4, (i) => timber(xf(board(b * 2, (y1 - y0) / 4 - 0.015, 0.07, 0.015), { p: [0, lerp(y0, y1, (i + 0.5) / 4), z] }), HUES.plank)); };
  const mainEnd = K0.poop[1] + 0.001, foreY = deckY(K0.fore[0] + 0.01), poopY = K0.poopY[0];
  aboard('Decks', { zh: '甲板', step: 'form', tech: '放樣：甲板條順著舷弧收窄', explode: [0, 3.6, 0] }, mesh(merge(...boards(mainEnd, K0.fore[0], n(17, 8), 100), ...boards(K0.fore[0] + 0.01, 11.3, n(16, 8), 200), ...boards(-11.75, K0.poop[1] - 0.03, n(16, 8), 300)), wood), mesh(tint(merge(under(mainEnd, K0.fore[0]), under(K0.fore[0], 11.3), under(-11.75, K0.poop[1])), () => '#2a1c12'), caulk), mesh(merge(...riser(K0.fore[0], deckY(6.6), foreY + 0.08), ...riser(K0.poop[1], deckY(-6.95 + 0.1), poopY + 0.08), beam([-2.6, foreY + 0.1, 6.68], [2.6, foreY + 0.1, 6.68], 0.14, 0.1, HUES.plankDark), beam([-2.6, poopY + 0.1, -7.0], [2.6, poopY + 0.1, -7.0], 0.14, 0.1, HUES.plankDark)), wood));
  const stanchion = (z) => { const y0 = deckY(z), s = atZ(6, z), y1 = hull(s, 6)[1]; if (y1 - y0 < 0.25) return []; const a = inside(z, y0 + 0.02) - 0.03, b = inside(z, y1 - 0.02) - 0.03; return [-1, 1].map((k) => beam([k * a, y0, z], [k * b, y1, z], 0.13, 0.11, HUES.plank, [1, 0, 0])); };
  const clamps = [-1, 1].map((k) => sweep(range(40, (i) => { const z = lerp(-11.2, 11, i / 39), s = atZ(5.72, z), p = skin(s, 5.72, -0.17, k); return p; }), { up: [0, 1, 0], seg: n(60, 16), shape: () => K.rrect(0.14, 0.07, 0.02, 2) }));
  aboard('BulwarkTimbers', { zh: '舷牆肋柱', tech: '陣列＋掃掠', explode: [0, 5, 0] }, mesh(merge(...range(24, (i) => stanchion(-11.1 + i * 0.93)).flat(), ...clamps.map((g) => timber(g, HUES.plank))), wood));
  const hatch = (H, open) => { const y = deckY(H.z) + 0.05, g = [], h = 0.42, w = H.w, l = H.l; for (const k of [-1, 1]) g.push(timber(xf(board(0.12, h, l + 0.12, 0.025), { p: [k * w / 2, y + h / 2, H.z] }), HUES.plankDark), timber(xf(board(w + 0.12, h, 0.12, 0.025), { p: [0, y + h / 2, H.z + k * l / 2] }), HUES.plankDark)); const N = 7; for (let i = 0; i < N; i++) { if (open && i > 4) continue; const x = w * ((i + 0.5) / N - 0.5); g.push(timber(xf(board(w / N - 0.02, 0.075, l + 0.22, 0.02), { p: [x, y + h + 0.05 + 0.07 * (1 - (2 * x / w) ** 2), H.z] }), i % 2 ? '#a97c4c' : '#9b7044')); } for (const k of [-0.3, 0.3]) if (!open) g.push(beam([-w / 2 - 0.05, y + h + 0.13, H.z + k * l], [w / 2 + 0.05, y + h + 0.13, H.z + k * l], 0.1, 0.06, HUES.plankDark)); if (open) for (let i = 0; i < 2; i++) g.push(timber(xf(board(w / N - 0.02, 0.075, l + 0.22, 0.02), { r: [0, 6 - i * 9, 0], p: [w * 0.12, y + h + 0.2 + i * 0.085, H.z + 0.1] }), '#a97c4c')); return g; };
  const jarBody = lathe([[0, 0], [0.14, 0], [0.24, 0.2], [0.27, 0.36], [0.25, 0.5], [0.17, 0.6], [0.14, 0.64], [0.17, 0.68]], { seg: n(16, 8) }), jarTop = lathe([[0.2, 0.62], [0.195, 0.7], [0.17, 0.745], [0.1, 0.765], [0, 0.77]], { seg: n(16, 8) }), H0 = D.hatches[0], hy = deckY(H0.z);
  const hold = range(6, (i) => mat4({ p: [0.62 + (i % 2) * 0.32, hy - 0.42, H0.z - 0.7 + Math.floor(i / 2) * 0.6] }));
  aboard('Hatches', { zh: '貨艙口', tech: '圓角板件組合', explode: [0, 6.4, 0] }, mesh(merge(...hatch(D.hatches[0], true), ...hatch(D.hatches[1], false)), wood), mesh(xf(board(H0.w * 0.98, 0.02, H0.l * 0.98), { p: [0, hy + 0.12, H0.z] }), mat.paint('#0c0907', { roughness: 1 })), nodes(hold.map((q) => q.premultiply(mat4({ p: [0, 0.18, 0] }))), jarTop, mat.cloth('#7d2c22', { sheen: 0.1 })));

  // ---------------------------------------------------------------- 6. deck house with a curved roof
  {
    const Q = D.cabin, h = Q.w / 2, zc = (Q.z0 + Q.z1) / 2, len = Q.z1 - Q.z0, w = [], f = [], y0 = Q.floor, panelY = 5.55;
    for (const k of [-1, 1]) for (let i = 0; i < 6; i++) w.push(timber(xf(board(0.06, (panelY - y0) / 3 - 0.012, len, 0.015), { p: [k * (h - 0.03), 0, zc] }), HUES.plank).applyMatrix4(mat4({ p: [0, y0 + (i % 3 + 0.5) * (panelY - y0) / 3, 0] })));
    for (const z of [Q.z0 + 0.03, Q.z1 - 0.03]) for (const k of [-1, 1]) for (let i = 0; i < 3; i++) w.push(timber(xf(board(h - 0.52, (panelY - y0) / 3 - 0.012, 0.06, 0.015), { p: [k * (h + 0.52) / 2, y0 + (i + 0.5) * (panelY - y0) / 3, z] }), HUES.plank));
    for (const k of [-1, 1]) { for (let i = 0; i <= 4; i++) f.push(beam([k * h, y0, Q.z0 + i * len / 4], [k * h, Q.eave, Q.z0 + i * len / 4], 0.13, 0.13, HUES.red)); for (const y of [panelY, Q.eave - 0.04]) f.push(beam([k * h, y, Q.z0], [k * h, y, Q.z1], 0.15, 0.1, HUES.red)); for (const z of [Q.z0, Q.z1]) f.push(beam([k * 0.55, y0, z], [k * 0.55, Q.eave, z], 0.12, 0.13, HUES.red), beam([k * 0.55, panelY, z], [k * h, panelY, z], 0.13, 0.1, HUES.red)); }
    for (const z of [Q.z0, Q.z1]) f.push(beam([-h, Q.eave - 0.04, z], [h, Q.eave - 0.04, z], 0.15, 0.14, HUES.red));
    // lattice windows: one cell pattern, many copies
    const cell = (cw, ch) => merge(...range(5, (i) => xf(board(0.022, ch, 0.03), { p: [cw * (i / 4 - 0.5), 0, 0] })), ...range(4, (i) => xf(board(cw, 0.022, 0.03), { p: [0, ch * (i / 3 - 0.5), 0] })), K.torus(0.13, 0.013, { seg: 12, ring: 4 })), wy = (panelY + Q.eave) / 2, wh = Q.eave - panelY - 0.16, wins = [], panes = [];
    for (const k of [-1, 1]) { for (let i = 0; i < 4; i++) { wins.push(mat4({ p: [k * h, wy, Q.z0 + (i + 0.5) * len / 4], r: [0, 90, 0] })); panes.push(mat4({ p: [k * (h - 0.05), wy, Q.z0 + (i + 0.5) * len / 4], r: [0, 90, 0] })); } for (const z of [Q.z0, Q.z1]) for (const x of [0.92, 1.58]) { wins.push(mat4({ p: [k * x, wy, z], s: [0.82, 1, 1] })); panes.push(mat4({ p: [k * x, wy, z - Math.sign(z - zc) * 0.05], s: [0.82, 1, 1] })); } }
    const doorTex = K.texture(P.couplet('福'), { color: true, wrap: false }), doors = [-1, 1].flatMap((k) => [xf(board(0.48, 1.95, 0.05, 0.015), { p: [k * 0.25, 5.32, Q.z1 + 0.01] }), xf(board(0.36, 0.55, 0.03, 0.015), { p: [k * 0.25, 4.95, Q.z1 + 0.04] }), xf(board(0.36, 0.75, 0.03, 0.015), { p: [k * 0.25, 5.85, Q.z1 + 0.04] })]);
    aboard('Cabin', { zh: '尾樓艙', tech: '框架＋鑲板', explode: [0, 5.2, 0] }, mesh(merge(w), wood), mesh(merge(f), paint), nodes(wins, cell(0.7, wh), gold), nodes(panes, box(0.72, wh, 0.02), mat.paint('#f3dfae', { emissive: '#ffb45a', emissiveIntensity: 0.35, roughness: 0.8 })), mesh(hue(merge(doors), '#a23326', 0.1), paint), ...[-1, 1].map((k) => at(mesh(new THREE.PlaneGeometry(0.24, 0.24), mat.paint('#ffffff', { map: doorTex })), [k * 0.25, 5.85, Q.z1 + 0.065], [0, 0, 45])), nodes([-1, 1].map((k) => mat4({ p: [k * 0.07, 5.35, Q.z1 + 0.05] })), K.torus(0.045, 0.01, { seg: 16, ring: 6 }), gold));
    // roof: an arch across the ship whose corners turn up
    const half = h + 0.42, z0 = Q.z0 - Q.over, z1 = Q.z1 + Q.over, roofY = (x, z) => { const e = Math.abs(2 * (z - zc) / (z1 - z0)), k = Math.abs(x) / half; return Q.eave + 0.02 + (Q.ridge - Q.eave) * (1 - k ** 2.1) + 0.2 * e ** 4 + 0.16 * (e * k) ** 5; };
    const N = n(15, 8), roof = range(N, (i) => { const r = rng(500 + i), c = C(HUES.tar).multiplyScalar(r.range(0.8, 1.25)), g = K.grid(range(n(12, 6), (a, M) => { const z = lerp(z0, z1, a / (M - 1)); return [[0, -0.04], [0.06, 0], [0.5, 0.012], [0.94, 0], [1, -0.04]].map(([p, d]) => { const x = half * (2 * (i + p) / N - 1); return [x, roofY(x, z) + d, z]; }); }), { uv: (u, v, p) => [p[2] / 2 + i * 0.37, v * 0.2 + i * 0.13] }); return tint(g, () => c); });
    const under2 = K.surface((u, v) => { const z = lerp(z0, z1, u), x = lerp(-half, half, v); return [x, roofY(x, z) - 0.09, z]; }, n(12, 5), n(20, 8), { flip: true }), ribs = range(9, (i) => { const z = lerp(z0 + 0.12, z1 - 0.12, i / 8); return sweep(range(17, (k) => { const x = half * (k / 8 - 1); return [x, roofY(x, z) + 0.03, z]; }), { up: [0, 0, 1], seg: n(28, 10), shape: () => K.rrect(0.1, 0.06, 0.02, 2) }); });
    const rim = sweep([...range(18, (i) => { const x = half * (i / 8.5 - 1); return [x, roofY(x, z1) - 0.03, z1]; }), ...range(18, (i) => { const z = lerp(z1, z0, i / 17); return [half, roofY(half, z) - 0.03, z]; }), ...range(18, (i) => { const x = half * (1 - i / 8.5); return [x, roofY(x, z0) - 0.03, z0]; }), ...range(18, (i) => { const z = lerp(z0, z1, i / 17); return [-half, roofY(-half, z) - 0.03, z]; })], { closed: true, raw: true, up: [0, 1, 0], shape: () => K.rrect(0.15, 0.07, 0.02, 2) });
    const ridge = sweep([[0, roofY(0, z0) + 0.3, z0 - 0.22], [0, roofY(0, z0) + 0.13, z0 + 0.1], ...range(6, (i) => { const z = lerp(z0 + 0.6, z1 - 0.6, i / 5); return [0, roofY(0, z) + 0.08, z]; }), [0, roofY(0, z1) + 0.13, z1 - 0.1], [0, roofY(0, z1) + 0.3, z1 + 0.22]], { up: [0, 1, 0], seg: n(44, 14), shape: (t) => K.superellipse(0.1 * (1 - 0.4 * Math.abs(2 * t - 1) ** 6), 0.085, 3, 10) });
    aboard('CabinRoof', { zh: '捲棚艙頂', tech: '放樣：弧形屋面，四角起翹', explode: [0, 8.4, 0] }, mesh(merge(...roof, timber(under2, HUES.plankDark), ...ribs.map((g) => timber(g, HUES.plankDark))), wood), mesh(merge(hue(rim, HUES.red, 0.12), hue(ridge, HUES.red, 0.12)), paint));
  }

  // ---------------------------------------------------------------- 7. poop rail, rudder, tiller, boomkin
  const railS = range(12, (i) => 0.012 + i * 0.0195), posts = [], railTop = [-1, 1].map((k) => railS.map((s) => { const p = skin(s, 6, -0.06, k); posts.push(mat4({ p: [p[0], p[1] + 0.08, p[2]] })); return p; }));
  const baluster = lathe([[0, 0], [0.055, 0], [0.055, 0.05], [0.03, 0.09], [0.05, 0.2], [0.05, 0.26], [0.03, 0.36], [0.05, 0.42], [0.05, 0.46], [0, 0.46]], { seg: n(8, 6) }), bar = (dy, a, b) => railTop.map((r) => sweep(r.map(([x, y, z]) => [x, y + dy, z]), { up: [0, 1, 0], seg: n(30, 10), shape: () => K.superellipse(a, b, 3.4, 10) }));
  aboard('PoopRail', { zh: '尾樓欄杆', step: 'detail', tech: '車削陣列＋掃掠', explode: [0, 6, -3.4] }, nodes(posts, hue(baluster, HUES.white), paint), mesh(merge(...bar(0.57, 0.05, 0.085)).setAttribute ? hue(merge(...bar(0.57, 0.05, 0.085)), HUES.red, 0.1) : null, paint));
  const R = D.rudder, blade = K.roundPoly(R.blade, 0.12, 4), holes = rudderHoles.map(([z, y]) => [[z - 0.1, y], [z, y - 0.16], [z + 0.1, y], [z, y + 0.16]]);
  const bladeGeo = tint(K.boxUV(xf(K.extrude(blade.map(([z, y]) => [-z, y]), 0.2, { bevel: 0.03, holes: holes.map((h) => h.map(([z, y]) => [-z, y])) }), { r: [0, 90, 0] }), 1.6), ([, y, z]) => mixC(HUES.plank, '#4b3a2a', 0.25 + 0.5 * Math.abs(((z * 2.38) % 1 + 1) % 1 - 0.5) + 0.3 * grime(z * 3, y * 0.6, 2)).lerp(C('#5e7258'), smooth(3.2, 1.6, y) * 0.35));
  const straps = [1.42, 2.84, 3.96].map((y) => xf(board(0.27, 0.12, 1.86, 0.02), { p: [0, y, -11.94] })), stock = lathe([[0, 0.95], [R.r, 0.95], [R.r + 0.02, 1.1], [R.r + 0.02, 4.7], [R.r - 0.02, 5], [R.r - 0.02, 7.9], [R.r + 0.03, 7.95], [R.r + 0.03, R.top], [0, R.top + 0.05]], { seg: n(18, 8) });
  const tiller = [[0, 8.02, R.z + 0.1], [0, 8.05, -10.2], [0, 7.92, -8.7], [0, 7.9, -8.3]], tillerGeo = sweep(tiller, { r: (t) => lerp(0.1, 0.05, t), seg: n(24, 8), ring: 8 }), gudgeons = [2.75, 4.55].map((y) => xf(board(0.52, 0.2, 0.5, 0.05), { p: [0, y, -11.02] }));
  const helm = aboard('Rudder', { zh: '菱孔升降舵', tech: '擠出挖孔', at: [0, 0, R.z], explode: [0, -1.4, -5.4], note: '十五個菱形孔讓舵打起來省力，轉動時水流仍貼著舵面' }), back = (g) => xf(g, { p: [0, 0, -R.z] });
  helm.add(mesh(back(bladeGeo), wood), mesh(back(merge(straps)), iron), mesh(timber(stock, HUES.plankDark), wood), mesh(back(timber(tillerGeo, HUES.mast)), wood));
const gear = aboard('RudderGear', { zh: '舵承與舵索', step: 'detail', tech: '板件＋跟著舵動的繩', explode: [0, -1.4, -3.6] }, mesh(timber(merge(gudgeons), HUES.wale), wood)), tackles = [-1, 1].map((k) => ({ k, set: strandOf(gear, 0.026) }));
  /** Turns the rudder; the two ropes from its trailing edge to the stern follow. */
  const steer = (a) => { helm.rotation.y = a; for (const t of tackles) t.set(new THREE.Vector3(t.k * 0.12, 1.5, -12.85 - R.z).applyAxisAngle(Y, a).add(new THREE.Vector3(0, 0, R.z)), new THREE.Vector3(t.k * 1.75, 6.2, -11.65)); }; steer(0);
  const BK = D.boomkin; aboard('Boomkin', { zh: '尾伸桿', tech: '掃掠', explode: [0, 1.6, -6.2] }, mesh(timber(sweep([[BK.from[0], BK.from[1] - 0.35, BK.from[2] + 1.1], BK.from, BK.to], { r: (t) => lerp(0.1, 0.055, t), seg: n(16, 5), ring: 8 }), HUES.mast), wood), mesh(merge(...[-1, 1].map((k) => line(BK.to, [k * 2.1, 7.7, -12.05], 0.05, 0.02))), rope));

  // ---------------------------------------------------------------- 8. masts
  const mastHead = {};
  for (const [k, zh] of [['fore', '前桅'], ['main', '主桅'], ['mizzen', '尾桅']]) {
    const M = D.masts[k], a = mastAt(k, M.foot[0]), b = mastAt(k, M.top[0]), L = Math.hypot(...a.map((v, i) => b[i] - v)), dir = a.map((v, i) => (b[i] - v) / L), put = mat4({ p: a, y: dir }), rad = (t) => lerp(M.r[0], M.r[1], t ** 1.15);
    const heel = { main: 3.05, fore: 3.2, mizzen: 0.6 }[k], pole = lathe([[0, -heel], [M.r[0] * 0.92, -heel], ...range(n(18, 6), (i, N) => [rad(i / (N - 1)) * (1 + 0.03 * Math.sin(i * 2.1)), L * i / (N - 1)]), [0, L]], { seg: n(18, 8) }), t0 = pole.attributes.uv; for (let i = 0; i < t0.count; i++) t0.setXY(i, pole.attributes.position.getY(i) / 3, t0.getY(i) * 0.5);
    tint(pole, ([x, y, z]) => mixC(HUES.mast, '#7b522e', 0.3 + 0.6 * grime(x * 4, y * 0.5, z * 4) + smooth(3, 0, y) * 0.4));
    const hoops = range(Math.round(L / 1.9), (i) => { const y = 1.2 + i * 1.9; return mat4({ p: [0, y, 0], s: [rad(y / L) + 0.012, 1, rad(y / L) + 0.012] }); }), hoop = lathe([[0.9, -0.055], [1.02, -0.055], [1.06, -0.03], [1.06, 0.03], [1.02, 0.055], [0.9, 0.055]], { seg: n(14, 8) });
    const r1 = M.r[1], truck = lathe([[0, -0.05], [r1 + 0.03, -0.05], [r1 + 0.05, 0.02], [r1 + 0.02, 0.08], [r1 * 0.6, 0.1], [r1 * 0.55, 0.16], [r1 + 0.02, 0.24], [r1 + 0.04, 0.32], [r1, 0.4], [0.03, 0.45], [0.02, 0.5], [0, 0.5]], { seg: n(18, 8) }), r0 = M.r[0], partner = lathe([[r0, 0.24], [r0 + 0.05, 0.26], [r0 + 0.14, 0.2], [r0 + 0.24, 0.06], [r0 + 0.26, 0]], { seg: n(20, 8) });
    const deckH = k === 'mizzen' ? deckY(a[2]) : deckY(a[2]) + 0.06, foot = mastAt(k, deckH), gear = [xf(timber(partner, HUES.plankDark), { p: foot })];
    if (k !== 'mizzen') for (const s of [-1, 1]) gear.push(beam([s * (r0 + 0.1), foot[1] - 0.1, foot[2] - 0.05], [s * (r0 + 0.1), foot[1] + (k === 'main' ? 1.75 : 1.1), foot[2] + 0.05], 0.34, 0.13, HUES.plankDark, [1, 0, 0])); // tabernacle cheeks
    const put2 = (g) => g.applyMatrix4(put), sheave = xf(K.rrect ? K.extrude(K.rrect(0.16, 0.42, 0.06), 0.1, { bevel: 0.02 }) : null, { p: [M.r[1] + 0.04, L - 0.85, 0], r: [0, 90, 0] });
    mastHead[k] = { dir, at: (y) => mastAt(k, y) };
    aboard(`Mast_${k}`, { zh, step: 'form', tech: '車削：福杉圓木加鐵箍', explode: { fore: [-1.5, 10.5, 7], main: [-1.5, 12, 0], mizzen: [-1.5, 10.5, -7] }[k], whole: true }, mesh(put2(pole), wood), mesh(merge(gear), wood), mesh(put2(merge(...hoops.map((q) => hoop.clone().applyMatrix4(q)))), iron), mesh(put2(truck), mat.lacquer(HUES.red)), mesh(put2(timber(sheave, HUES.wale)), wood));
  }
  // red paper on the main mast: the traditional blessing for the biggest spar
  { const text = '大將軍八面威風', y = 7.3, r = 0.33 * 0.93 + 0.012, paper = K.grid(range(12, (i) => range(9, (j) => { const a = (j / 8 - 0.5) * 1.25 - 0.7, q = mastAt('main', lerp(y - 1.05, y + 1.05, i / 11)); return [q[0] + Math.sin(a) * r, q[1], q[2] + Math.cos(a) * r]; })), { uv: (u, v) => [v, u], flip: true }); aboard('Couplet', { zh: '主桅春聯', step: 'detail', tech: '貼在圓木上的曲面', explode: [-1.5, 12, 1.6], whole: true }, mesh(paper, mat.paint('#ffffff', { map: K.texture(P.couplet(text), { color: true, wrap: false }), roughness: 0.75, side: THREE.DoubleSide }))); }

  // ---------------------------------------------------------------- 9. sails: every panel has its own belly and its own hollow in the leech
  const rigs = {}, EXPLODE = { fore: [3.4, 10.5, 7], main: [3.4, 12, 0], mizzen: [3.4, 10.5, -7] };
  for (const [k, zh, seed, cloths] of [['fore', '前帆', 3, 13], ['main', '主帆', 5, 18], ['mizzen', '尾帆', 8, 9]]) {
    const S = D.sails[k], B = S.battens.length - 1, big = k === 'main', folds = noise(seed + 40), nu = n(big ? 40 : k === 'fore' ? 32 : 24, 10), nv = n(9, 5), M = D.masts[k], pivot = [M.x, M.foot[0], M.foot[1]], sub = (p) => p.map((v, i) => v - pivot[i]), sail = (u, b, off = 0) => sub(sailPoint(k, u, b, off));
    // cloth hung from bamboo: vertical folds in the middle of a panel, short creases where it is tied
    const crease = (u, b) => { const v = b % 1, open = Math.sin(Math.PI * v); return open * (0.075 * folds(u * 13, b * 0.8, 1) + 0.03 * folds(u * 31, b * 1.7, 4)) + 0.028 * Math.abs(Math.sin(u * Math.PI * cloths / 2)) * Math.exp(-Math.min(v, 1 - v) * 9) * (big ? 1 : 0.7); };
    const panels = range(B, (i) => { const rows = (off) => range(nv, (a) => { const v = clamp(a / (nv - 1), 1e-4, 1 - 1e-4); return range(nu, (j) => sail(j / (nu - 1), i + v, off + crease(j / (nu - 1), i + v))); }), uv = (a, u) => [u, (i + a) / B]; return [K.grid(rows(0.02), { uv }), K.grid(rows(-0.02), { uv, flip: true })]; }).flat();
    // one bone per batten: when the yard comes down, each batten slides down the mast until it lands on the one below, and the cloth between them folds
    const V3 = (p) => new THREE.Vector3(...p), O = V3(pivot), mastDir = V3(mastHead[k].dir), step = big ? 0.19 : 0.15;
    const crossing = (b) => { let u = 0.2, best = 9; for (let i = 0; i <= 60; i++) { const p = sailPoint(k, i / 60, b), e = Math.abs(p[2] - mastAt(k, p[1])[2]); if (e < best) { best = e; u = i / 60; } } return u; };
    const cross = range(B + 1, crossing), seat = cross.map((u, b) => V3(sail(u, b))), height = seat.map((p) => p.clone().sub(seat[0]).dot(mastDir)), slope = S.battens.map(([lz, ly, tz, ty]) => Math.atan2(ty - ly, lz - tz)), dropMax = height[B] - B * step;
    const flat = V3(swing(k, [M.x + 1, M.foot[0], M.foot[1]], -S.angle)).sub(O).normalize(), sets = []; // the line the battens tilt about: square to the sail
    /** Where batten b sits when the yard has come down by v (0 = set, 1 = lowered). */
    const lowered = (b, v) => { const room = height[b] - b * step, d = Math.min(v * dropMax, Math.max(0, room)), done = room > 0.01 ? smooth(0, 1, d / room) : 0; return { p: seat[b].clone().addScaledVector(mastDir, -d), q: new THREE.Quaternion().setFromAxisAngle(flat, (slope[0] - slope[b] + 0.012 * Math.sin(b * 2.4)) * done) }; };
    const weights = (geo, fn) => { const N = geo.attributes.position.count, si = new Uint16Array(N * 4), sw = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const [a, c = 0, w = 0] = fn(i); si.set([a, c, 0, 0], i * 4); sw.set([1 - w, w, 0, 0], i * 4); } geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return geo; };
    const stiff = (geo, b) => weights(geo, () => [b]); // bones 0..B tilt with their batten, B+1.. only slide (loops round the mast)
    const skinTo = (inner, geo, material, name) => { const set = [...seat, ...seat].map((p, i) => { const o = new THREE.Bone(); o.name = `${name}_${i}`; o.position.copy(p); return o; }), used = geo.attributes.skinIndex.array.some((i) => i > B) ? set : set.slice(0, B + 1), s = new THREE.SkinnedMesh(geo, material); s.name = name; s.frustumCulled = false; inner.add(...used, s); m.root.updateMatrixWorld(true); s.bind(new THREE.Skeleton(used)); sets.push(used); return s; };

    const cloth = merge(panels.map((g, i) => { const b = Math.floor(i / 2); return weights(g, (v) => [b, b + 1, Math.floor(v / nu) / (nv - 1)]); })), tex = P.sailCloth({ seed, panels: B, cloths, size: big ? 2048 : 1024 }), pose = { at: pivot, explode: EXPLODE[k], whole: true }, g = {};
    g.cloth = aboard(`Sail_${k}`, { zh, step: 'form', tech: '帶厚度的面：每格帆布各自鼓起', note: '布的位置來自三視圖的帆竹表；鼓起、後緣內凹、皺褶都是同一個函式裡的項', ...pose });
    skinTo(g.cloth, cloth, mat.cloth('#ffffff', { map: tex, bumpMap: tex, bumpScale: 0.6, sheen: 0.08, roughness: 0.92, side: THREE.DoubleSide, emissive: '#4a1a0c', emissiveIntensity: 0.1 }), `Cloth_${k}`);
    // battens: a pole on each face, tied through the cloth
    const poles = [], ties = [], tie = lathe([[0.8, -0.05], [1.06, -0.03], [1.06, 0.03], [0.8, 0.05]], { seg: n(8, 6), crease: 80 });
    for (let b = 0; b <= B; b++) {
      const spar = b === 0 || b === B, r = spar ? (big ? 0.105 : 0.075) : (big ? 0.06 : 0.045), [lz, ly, tz, ty] = S.battens[b], N = spar ? 1 : Math.round(Math.hypot(lz - tz, ly - ty) / 0.62);
      for (const q of spar ? [-1] : [-1, 1]) { const rr = q > 0 ? r * 0.7 : r, pts = range(24, (i) => sail(lerp(-0.025, 1.035, i / 23), b, q * (rr + 0.022))); poles.push(stiff(tint(sweep(pts, { seg: spar ? n(22, 8) : n(N * 2 + 1, 8), ring: n(6, 5), r: (t) => rr * (1 - 0.22 * t) * (spar ? 1 : 1 + 0.2 * Math.max(0, Math.cos(t * N * TAU)) ** 4) }), (p, q2, [u]) => (spar ? mixC('#5d3b21', '#3a2416', 0.4) : mixC(HUES.bamboo, '#8a6330', 0.18 + 0.5 * Math.max(0, Math.cos(u * N * TAU)) ** 8 + 0.3 * grime(p[2], p[1], b)))), b)); }
      const T = big ? 13 : 9; for (let i = 0; i <= T; i++) { const u = lerp(0.015, 0.985, i / T), a = sail(u - 0.004, b), c = sail(u + 0.004, b); ties.push(stiff(tie.clone().applyMatrix4(mat4({ p: sail(u, b, spar ? -r - 0.01 : -0.012), y: a.map((v, q) => c[q] - v), s: [r * (spar ? 1.25 : 2.25), 1, r * 1.35] })), b)); }
    }
    g.battens = aboard(`Battens_${k}`, { zh: `${zh}帆竹`, tech: '掃掠：兩面夾住帆布，竹節是半徑的起伏', ...pose, explode: EXPLODE[k].map((v, i) => v + [3.2, 0, 0][i]) }); skinTo(g.battens, merge(poles), bambooMat, `Poles_${k}`); skinTo(g.battens, merge(ties), rope, `Ties_${k}`);
    // bolt ropes and parrels move with the battens
    const bolt = (u) => { const N = B * 7 + 1, geo = sweep(range(N, (i) => sail(u, Math.min(i / 7, B - 1e-4))), { raw: true, r: 0.03, ring: 5, uvLen: 0.16 }); return weights(geo, (i) => { const row = i < N * 6 ? Math.floor(i / 6) : i < N * 6 + 7 ? 0 : N - 1, b = Math.min(B - 1, Math.floor(row / 7)); return [b, b + 1, row / 7 - b]; }); };
    const parrels = range(B, (b) => { const p = sailPoint(k, cross[b], b), q = mastAt(k, p[1]), rm = lerp(M.r[0], M.r[1], (p[1] - M.foot[0]) / (M.top[0] - M.foot[0])), dx = p[0] + 0.1 - q[0]; return range(b ? 2 : 1, (d) => stiff(sweep(range(20, (i) => { const a = i / 20 * TAU, x = Math.cos(a), z = Math.sin(a); return sub([q[0] + dx / 2 - 0.04 + x * (dx / 2 + rm * 0.55 + 0.05), p[1] + d * 0.06 + 0.05 * x, q[2] + z * (rm + 0.045)]); }), { closed: true, r: 0.026, seg: n(24, 10), ring: 5, uvLen: 0.16 }), B + 1 + b)); }).flat();
    g.ropes = aboard(`SailRopes_${k}`, { zh: `${zh}帆索`, step: 'detail', tech: '掃掠：從帆竹端點取線', ...pose, explode: EXPLODE[k].map((v, i) => v + [0, 0, -2.2][i]) }); skinTo(g.ropes, merge(bolt(0), bolt(1), ...parrels), rope, `Bolts_${k}`);
    const falls = aboard(`Falls_${k}`, { zh: `${zh}繚繩`, step: 'detail', tech: '掃掠：每條一個節點，跟著帆轉', explode: [EXPLODE[k][0], 9, EXPLODE[k][2] - 1.6], whole: true }), block = hue(lathe([[0, -0.2], [0.05, -0.19], [0.09, -0.08], [0.09, 0.08], [0.05, 0.19], [0, 0.2]], { seg: n(10, 6) }), HUES.wale);
    falls.add(at(mesh(block, wood), S.sheet, [0, 0, 0], 1.3));
    const deck = V3(S.sheet).sub(O), feet = S.groups.map((bs) => { const o = at(mesh(block, wood), [0, 0, 0], [0, 0, 0], big ? 1.25 : 0.95); g.ropes.add(o); return { o, fall: strandOf(falls, 0.026), legs: bs.map((b) => ({ b, tip: V3(sail(1, b)), set: strandOf(g.ropes, big ? 0.022 : 0.018) })) }; });
    const head = V3(sub(mastAt(k, M.top[0] - 0.75))).add(new THREE.Vector3(M.r[1] + 0.05, 0, 0)), yard = V3(sail(0.3, B, -0.14)), slings = [0, 0.12].map((z) => ({ z: new THREE.Vector3(0, 0, z), set: strandOf(g.ropes, 0.03) }));
    strandOf(g.ropes, 0.022)(head, V3(sail(0.97, 0, -0.16))); // topping lift: carries the boom when the sail is down
    const moved = (b, v, p) => { const s = lowered(b, v); return p.clone().sub(seat[b]).applyQuaternion(s.q).add(s.p); };
    /** Poses bones and ropes for the swing the group has now and a yard lowered by v. */
    const update = (v = 0) => {
      for (const set of sets) set.forEach((o, i) => { const s = lowered(i % (B + 1), v); o.position.copy(s.p); if (i <= B) o.quaternion.copy(s.q); });
      for (const f of feet) { const tips = f.legs.map((l) => moved(l.b, v, l.tip)), c = tips.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(tips.length), e = c.clone().lerp(deck, Math.min(0.42, 2.6 / c.distanceTo(deck))); f.o.position.copy(e); f.legs.forEach((l, i) => l.set(tips[i], e)); f.fall(deck.clone().add(O), e.clone().applyQuaternion(g.cloth.quaternion).add(O)); }
      for (const s of slings) s.set(moved(B, v, yard), head.clone().add(s.z));
    };
    rigs[k] = { zh, update, turn(deg) { const q = new THREE.Quaternion().setFromAxisAngle(mastDir, deg * RAD); for (const o of Object.values(g)) o.quaternion.copy(q); update(0); } }; update(0);
  }

  // ---------------------------------------------------------------- 10. standing rigging, on the weather side, clear of the sails
  const stay = (k, y, to, sag = 0.12, r = 0.028) => line(mastAt(k, y), to, sag, r, 16), rail = (z, k = -1) => { const s = atZ(6, z), p = skin(s, 6, -0.1, k); return [p[0], p[1] - 0.05, p[2]]; };
  const shrouds = [['main', 23.6, rail(9.8)], ['main', 21.4, rail(2.7)], ['main', 21.4, rail(-2.4)], ['main', 23.0, rail(-6.4)], ['fore', 16.9, rail(6.6)], ['mizzen', 15.6, rail(-8.0)]];
  const halyards = [['main', 24.1, [-0.62, deckY(1) + 0.75, 1.75]], ['fore', 17.2, [-0.5, deckY(7.2) + 0.5, 7.0]], ['mizzen', 15.7, [-1.5, 7.3, -8.9]]].flatMap(([k, y, to]) => [0, 0.09].map((d) => line(mastAt(k, y).map((v, i) => v - (i === 0 ? D.masts[k].r[1] + 0.04 : 0)), [to[0], to[1], to[2] + d], 0.02, 0.022)));
  const pins = halyards.length ? [[-0.62, deckY(1) + 0.7, 1.75], [-0.5, deckY(7.2) + 0.45, 7.0]] : [], block2 = lathe([[0, -0.17], [0.05, -0.16], [0.09, -0.08], [0.09, 0.08], [0.05, 0.16], [0, 0.17]], { seg: 10 });
  aboard('Stays', { zh: '支索與升帆索', step: 'detail', tech: '掃掠：帶一點垂度', explode: [-5.5, 12, 0], whole: true, note: '全部拉在上風側（右舷），不會穿過帆' }, mesh(merge(...shrouds.map(([k, y, to]) => stay(k, y, to)), ...halyards, ...pins.map(([x, y, z]) => sweep(range(50, (i) => { const a = i / 49 * TAU * 5, k = i / 49 - 0.5; return [x + k * 0.1 + Math.cos(a) * 0.095, y - 0.12 + Math.sin(a) * 0.095, z + k * 0.26]; }), { r: 0.026, seg: n(60, 20), ring: 5, uvLen: 0.16 }))), rope), nodes([...shrouds.map(([k, y, to]) => { const a = mastAt(k, y), d = a.map((v, i) => v - to[i]), L = Math.hypot(...d); return mat4({ p: to.map((v, i) => v + d[i] / L * 0.5), y: d }); }), ...pins.map((p) => mat4({ p: [p[0], p[1] + 0.3, p[2]] }))], hue(block2, HUES.wale), wood), mesh(merge(...pins.flatMap(([x, y, z]) => [...[-0.26, 0.26].map((k) => beam([x + k * 0.4, y - 0.76, z + k], [x + k * 0.4, y + 0.12, z + k], 0.15, 0.15, HUES.plankDark)), beam([x - 0.17, y - 0.12, z - 0.42], [x + 0.17, y - 0.12, z + 0.42], 0.13, 0.13, HUES.plank)])), wood));

  // ---------------------------------------------------------------- 11. pennants: strips on a chain of bones
  const flags = [];
  { const tex = K.texture(P.pennant(), { color: true, wrap: false }), cloth = mat.cloth('#ffffff', { map: tex, roughness: 0.8 }), sticks = [], [wx, wz] = D.wind;
    const holder = aboard('Pennants', { zh: '順風旗', tech: '骨架：布條掛在一串骨頭上', explode: [0, 14.5, 0], whole: true });
    for (const k of ['fore', 'main', 'mizzen']) { const F = D.pennants[k], o = mastAt(k, F.y), J = 9, N = n(36, 12), tail = (u) => F.h * (1 - 0.5 * u), pt = (u, v) => { const cut = u > 0.8 ? (u - 0.8) / 0.2 * (1 - Math.abs(2 * v - 1)) * 0.2 : 0, uu = u - cut * 0.9; return [o[0] + wx * F.len * uu, o[1] + (v - 0.5) * tail(u) - 0.14 * uu * uu * F.len * 0.3, o[2] + wz * F.len * uu]; };
      const g = K.surface(pt, N, 7, {}), chain = range(J, (i) => { const u = i / (J - 1); return [o[0] + wx * F.len * u, o[1] - 0.042 * u * u * F.len, o[2] + wz * F.len * u]; }), s = K.skinned(g, cloth, chain, `Pennant_${k}`); holder.add(s.mesh); flags.push(s.bones); sticks.push(sweep([[o[0], o[1] - F.h * 0.7, o[2]], [o[0], o[1] + F.h * 0.75, o[2]]], { raw: true, r: 0.022, ring: 6 })); }
    holder.add(mesh(merge(sticks), iron)); }
  const flutter = (t, period, amp = 1) => flags.forEach((bones, f) => bones.forEach((b, i) => { if (!i) return; b.rotation.y = amp * 0.3 * Math.sin(TAU * (3 * t / period) - i * 1.05 + f * 1.9) * smooth(0, 3, i); b.rotation.x = amp * 0.07 * Math.sin(TAU * (2 * t / period) - i * 0.8 + f); }));
  flutter(0, 8); // hang them in a wave at rest as well

  // ---------------------------------------------------------------- 12. ground tackle: windlass, wooden anchor, cable
  { const W = D.windlass, y = deckY(W.z) + 0.62, drum = lathe([[0, -W.half], [W.r * 0.7, -W.half], [W.r * 0.7, -W.half + 0.28], [W.r, -W.half + 0.3], [W.r + 0.02, 0], [W.r, W.half - 0.3], [W.r * 0.7, W.half - 0.28], [W.r * 0.7, W.half], [0, W.half]], { seg: 8, crease: 20 }), cheeks = [-1, 1].map((k) => timber(xf(K.extrude(K.roundPoly([[-0.34, -0.72], [0.34, -0.72], [0.2, 0.28], [-0.2, 0.28]], [0, 0, 0.14, 0.14]), 0.16, { bevel: 0.02 }), { r: [0, 90, 0], p: [k * (W.half - 0.14), y, W.z] }), HUES.plankDark));
    const spokes = [-0.85, 0.85].flatMap((x) => [20, 110].map((a) => xf(sweep([[0, -0.85, 0], [0, 0.85, 0]], { raw: true, r: 0.042, ring: 7 }), { r: [a, 0, 0], p: [x, y, W.z] }))), turns = sweep(range(90, (i) => { const a = i / 89 * TAU * 7; return [-0.36 + i / 89 * 0.6, y + Math.cos(a) * (W.r + 0.055), W.z + Math.sin(a) * (W.r + 0.055)]; }), { r: 0.045, seg: n(150, 40), ring: 6, uvLen: 0.28 });
    aboard('Windlass', { zh: '起碇絞車', tech: '八角車削＋纏繩', explode: [0, 5.6, 2.4] }, mesh(merge(timber(xf(drum, { r: [0, 0, 90], p: [0, y, W.z] }), HUES.mast), ...cheeks, ...spokes.map((g) => timber(g, HUES.bamboo))), wood), mesh(turns, rope));
    const A = anchorPoints(), arm = A.arms.map((a) => sweep(a, { r: (t) => lerp(0.115, 0.06, t), seg: n(20, 6), ring: n(8, 6) })), tips = A.arms.map((a) => { const s = K.spline(a), p = s(0.82), q = s(1), d = q.map((v, i) => v - p[i]); return lathe([[0.075, 0], [0.09, 0.02], [0.07, 0.25], [0.012, Math.hypot(...d) + 0.12], [0, Math.hypot(...d) + 0.12]], { seg: 8 }).applyMatrix4(mat4({ p, y: d })); }), d = A.shank[0].map((v, i) => A.shank[1][i] - v), on = (t) => A.shank[0].map((v, i) => v + d[i] * t), wrap = (p, dir, r, w = 0.1) => xf(lathe(range(9, (i) => [r + (i % 2 ? 0.03 : 0.01), w * (i / 4 - 1)]), { seg: n(12, 6) }), {}).applyMatrix4(mat4({ p, y: dir }));
    const nib = on(0.02), cable = path([[0.1, y + 0.2, W.z + 0.1], [-0.5, 7.42, 10.4], [-1.05, BM.y + 0.24, BM.z], [-1.75, 7.75, 11.3], [-2.3, 7.35, 10.2], nib], 0.045, 60);
    aboard('Anchor', { zh: '木碇', tech: '掃掠：硬木碇桿與兩爪，鐵尖', explode: [-4.4, 3.6, 5.4], note: '清代帆船用的木碇，靠重的硬木與橫桿翻正，不是西式鐵錨' }, mesh(merge(timber(sweep(A.shank, { raw: true, seg: 2, shape: () => K.rrect(0.22, 0.2, 0.04, 2) }), HUES.plank), ...arm.map((g) => timber(g, HUES.plankDark)), timber(sweep(A.stock, { raw: true, r: 0.075, ring: 8 }), HUES.mast)), wood), mesh(merge(tips), iron), mesh(merge(wrap(on(0.59), d, 0.13), wrap(on(0.9), d, 0.14, 0.14), wrap(on(0.3), d, 0.13), wrap(on(0.05), d, 0.12), cable), rope));
  }

  // ---------------------------------------------------------------- 13. cargo and stores
  { const stave = lathe([[0, 0.02], [0.3, 0], [0.33, 0.04], [0.37, 0.4], [0.335, 0.82], [0.31, 0.84], [0.29, 0.78], [0, 0.78]], { seg: n(24, 10), crease: 25 }), tub = tint(K.boxUV(stave, 0.9), ([x, , z]) => mixC('#9a6a3c', '#6b4526', (Math.floor((Math.atan2(z, x) / TAU + 1) * 14) * 7 % 5) / 5)), hoop = merge(...[0.12, 0.3, 0.68].map((y) => xf(K.torus(0.345 + 0.028 * Math.sin(y * 3.4), 0.018, { seg: n(28, 12), ring: 5 }), { r: [90, 0, 0], p: [0, y, 0] }))), tubs = [[-2.35, 1.95], [-2.4, 1.15], [1.95, 6.1], [-2.3, 0.35]].map(([x, z]) => mat4({ p: [x, deckY(z) + 0.05, z], r: [0, x * 40 + z * 70, 0] }));
    aboard('WaterBarrels', { zh: '水桶', step: 'detail', tech: '車削＋竹箍', explode: [-3.8, 4.6, 0] }, nodes(tubs, tub, wood), nodes(tubs, hoop, mat.paint(HUES.bamboo)), nodes(tubs.slice(0, 2).map((q) => q.clone()), xf(timber(K.cyl(0.33, 0.05, { seg: 20, bevel: 0.012 }), '#a97c4c'), { p: [0, 0.83, 0] }), wood));
    const r = rng(77), spots = [...range(9, (i) => [1.35 + (i % 3) * 0.56 + r.range(-0.03, 0.03), 0.45 + Math.floor(i / 3) * 0.55 + r.range(-0.03, 0.03)]), [-2.45, -1.0], [-2.4, -1.6], [-2.45, 3.1], [-2.42, 3.68], [-1.9, -11.0], [1.5, -8.2], [1.95, -8.5]], jars = spots.map(([x, z]) => mat4({ p: [x, deckY(z) + 0.06 * (z > -7 ? 1 : 1.2), z], r: [0, r() * 360, 0], s: r.range(0.9, 1.08) }));
    aboard('CargoJars', { zh: '貨運陶甕', step: 'detail', tech: '車削＋陣列', explode: [3.8, 5, 0] }, nodes(jars.map((q, i) => ({ m: q, color: ['#7a4526', '#5f361f', '#86552f'][i % 3] })), jarBody, mat.lacquer('#ffffff', { roughness: 0.35, clearcoat: 0.7 })), nodes(jars, jarTop, mat.cloth('#7d2c22', { sheen: 0.1 })), nodes(jars, xf(K.torus(0.19, 0.014, { seg: n(18, 8), ring: 5 }), { r: [90, 0, 0], p: [0, 0.63, 0] }), rope));
    const holds = D.bulkheads.slice(1, -1).flatMap((s, i) => range(3, (j) => { const s2 = s + (D.bulkheads[i + 2] - s) * (0.3 + 0.4 * (j % 2)), x = (j - 1) * 0.62 - 0.05, w = clamp((Math.abs(x) + 0.08) / 1.5), p = hull(s2, w); return mat4({ p: [x, p[1] + 0.15, p[2]], r: [0, r() * 360, 0], s: 1.15 }); }));
    aboard('HoldCargo', { zh: '艙內陶甕', step: 'detail', tech: '陣列', explode: [0, 0, 0], note: '開剖面檢視才看得到：每格隔艙各自裝貨', whole: true }, nodes(holds.map((q, i) => ({ m: q, color: ['#7a4526', '#5f361f', '#86552f'][i % 3] })), jarBody, mat.lacquer('#ffffff', { roughness: 0.35, clearcoat: 0.7 })), nodes(holds, jarTop, mat.cloth('#7d2c22', { sheen: 0.1 })));
    const coil = (R0, turns, r0) => sweep(range(turns * 14 + 1, (i) => { const a = i / 14 * TAU, layer = Math.floor(i / 14), k = layer % 3; return [Math.cos(a) * (R0 - k * r0 * 1.9 - (layer > 2 ? 0.02 : 0)), r0 + Math.floor(layer / 3) * r0 * 1.8 + 0.006 * Math.sin(a * 3), Math.sin(a) * (R0 - k * r0 * 1.9 - (layer > 2 ? 0.02 : 0))]; }), { raw: true, r: r0, ring: 5, uvLen: r0 * 6 }), coils = [[1.55, 9.15, 0.36], [-1.35, 7.3, 0.3], [-2.2, -2.75, 0.33], [2.2, -2.7, 0.33], [1.45, -10.7, 0.3], [2.3, 2.6, 0.32]];
    aboard('RopeCoils', { zh: '盤繩', step: 'detail', tech: '掃掠：螺旋', explode: [0, 7.6, 1.4] }, mesh(merge(...coils.map(([x, z, R0]) => xf(coil(R0, 7, 0.036), { p: [x, deckY(z) + 0.05, z], r: [0, x * 90, 0] }))), rope));
    const bales = [[1.75, -1.75, 8], [1.7, -0.95, -5], [2.28, -1.4, 92]].map(([x, z, a], i) => ({ p: [x, deckY(z) + 0.3 + (i === 2 ? 0 : 0), z], r: [0, a, 0] })), sack = K.warp(box(0.84, 0.48, 0.6, 0.12, 4), ([x, y, z]) => [x * (1 + 0.05 * Math.cos(z * 6)), y + 0.02 * Math.sin(x * 14) * Math.sign(y), z * (1 - 0.06 * Math.cos(x * 15))]), tie = merge(...[-0.24, 0.24].map((x) => sweep(K.rrect(0.6, 0.5, 0.14, 4).map(([z, y]) => [x, y, z]), { closed: true, raw: true, r: 0.02, ring: 5, uvLen: 0.16 })));
    aboard('Bales', { zh: '草蓆貨包', step: 'detail', tech: '圓角塊變形＋綑繩', explode: [4.6, 3.2, -2.4] }, nodes(bales.map(mat4), sack, mat.cloth('#b79a62', { normalMap: K.bump('weave', { strength: 2.4, repeat: [2, 2] }, 18) })), nodes(bales.map(mat4), tie, rope));
  }

  // ---------------------------------------------------------------- 14. lanterns
  { const ribs = 11, body = K.surface((u, v) => { const a = v * TAU, y = lerp(-0.34, 0.34, u), r = (0.17 + 0.15 * Math.cos(u * Math.PI - Math.PI / 2) ** 0.8) * (0.93 + 0.07 * Math.abs(Math.cos(a * ribs / 2))); return [Math.cos(a) * r, y, -Math.sin(a) * r]; }, n(10, 6), n(ribs * 3, 24), { closeV: true, flip: true }), cap = lathe([[0, 0], [0.19, 0], [0.2, 0.03], [0.17, 0.07], [0.1, 0.1], [0.03, 0.12], [0.02, 0.18], [0, 0.18]], { seg: n(12, 8) }), caps = merge(xf(cap.clone(), { p: [0, 0.33, 0] }), xf(cap.clone(), { r: [180, 0, 0], p: [0, -0.33, 0] })), tassel = sweep([[0, -0.5, 0], [0, -0.62, 0], [0, -0.86, 0]], { r: (t) => 0.02 + 0.035 * t, seg: 6, ring: 7 });
    const posts2 = D.lanterns.map(([x, y, z]) => ({ x, y, z })), hooks = [], spots = []; for (const { x, y, z } of posts2) { const foot = [x, y - 1.1, z + 0.3]; hooks.push(sweep([foot, [x, y - 0.2, z + 0.28], [x, y + 0.5, z + 0.24], [x, y + 0.66, z + 0.1], [x, y + 0.6, z]], { r: 0.034, seg: n(20, 8), ring: 7 })); spots.push(mat4({ p: [x, y, z] })); } spots.push(mat4({ p: [1.35, 6.2, -2.85], s: 0.72 }), mat4({ p: [-1.35, 6.2, -2.85], s: 0.72 }));
    aboard('Lanterns', { zh: '燈籠', step: 'detail', tech: '放樣：十二道竹骨的起伏', explode: [0, 5.4, -6.8] }, nodes(spots, body, mat.paint('#c5321f', { emissive: '#ff5a24', emissiveIntensity: 0.55, roughness: 0.6 })), nodes(spots, caps, gold), nodes(spots, tassel, mat.cloth('#c23a24')), mesh(merge(...hooks, ...[-1, 1].map((k) => line([k * 1.35, 6.48, -2.85], [k * 1.35, 6.86, -2.95], 0, 0.014, 2))), iron));
  }

  // ---------------------------------------------------------------- 15. sea and stand
  const sea = buildSea(m); m.part('Sea', { zh: '海', step: 'form', tech: '環形網格＋距離場泡沫，挖出船形的洞', explode: [0, -5, 0], note: '水面高度與泡沫是同一個函式：離船殼的距離、船頭浪的浪脊、船尾的尾流' }, sea.group); sea.group.traverse((o) => { if (o.isMesh) o.userData.cut = '#2b8a8e'; }); // colour of the resin where the section view cuts it
  const standOut = K.superellipse(D.base.b, D.base.a, D.sea.e, n(140, 48)), dark = mat.lacquer('#ffffff', { map: K.wood({ base: '#4a2a1a', dark: '#241109', light: '#6b4029', seed: 12, rings: 4 }), roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const plaqueGeo = xf(K.extrude(K.rrect(2.6, 0.5, 0.06), 0.06, { bevel: 0.02 }), { r: [0, 90, 0], p: [D.base.b - 0.06, 0.29, 0] }), face = at(mesh(new THREE.PlaneGeometry(2.44, 0.42), mat.metal('#ffffff', { map: K.texture(P.plaque(), { color: true, wrap: false }), roughness: 0.42, metalness: 0.7 })), [D.base.b - 0.025, 0.29, 0], [0, 90, 0]);
  const stand = m.part('Stand', { zh: '木座', step: 'form', tech: '線腳', explode: [0, -8, 0] }, mesh(K.boxUV(K.mould(standOut, [[-0.12, 0], [-0.04, 0.02], [0, 0.08], [0, 0.2], [-0.06, 0.26], [-0.14, 0.3], [-0.2, 0.36], [-0.2, 0.5], [-0.16, 0.56], [-0.2, 0.61], [-0.3, 0.625]]), 5), dark), mesh(plaqueGeo, mat.brass()), face); stand.children[0].userData.cut = '#5a3320';

  // ---------------------------------------------------------------- motion: one swell drives the water, the hull and everything on it
  const T = 8, float = new THREE.Vector3(0, D.wl, 0), AMP = 0.17;
  m.motion('Sail', { zh: '乘浪', period: T }, (t) => {
    const k = t / T, w = k * TAU, q = wavePhase(0, k); sea.swell(k, AMP);
    // the hull averages the wave over its length, so it heaves less than the crest and pitches with the slope
    ship.rotation.set(-0.62 * AMP * WAVE_K * Math.cos(q), 0, 0.032 * Math.sin(w + 0.9) + 0.008 * Math.sin(2 * w)); ship.position.copy(float).sub(float.clone().applyEuler(ship.rotation)); ship.position.y += 0.55 * AMP * Math.sin(q);
    rigs.main.turn(1.7 * Math.sin(w + 2.0)); rigs.fore.turn(2.2 * Math.sin(w + 2.7)); rigs.mizzen.turn(2.4 * Math.sin(w + 1.5)); steer(0.13 * Math.sin(w + 0.4)); flutter(t, T);
  });
  // by hand: let the halyard go and the sail folds down like a blind, batten on batten
  for (const k of ['main', 'fore', 'mizzen']) m.control(`Lower_${k}`, { zh: `升降${rigs[k].zh}`, part: [`Sail_${k}`, `Battens_${k}`], kind: 'toggle', time: k === 'main' ? 5 : 3.6, sound: 'ratchet', sound2: 'thud', names: ['落帆', '升帆'], hint: '帆竹順著桅杆滑下，一根疊一根' }, (v) => rigs[k].update(v));
  m.control('Helm', { zh: '轉舵', part: ['Rudder', 'RudderGear'], kind: 'slide' }, (v) => { steer(helm.rotation.y + 0.55 * v); });
  return m;
}
