// 摩天輪: the steelwork is a graph (nodes + members, in sheet.js) that this file skins with rods, plates and bolts.
// Everything that hangs, stands or glows is hung on nodes of that graph.
import * as K from '../../kit/index.js';
import sheet, { D, Frame, polar, spot, legAt, wheelFrame, towerFrame } from './sheet.js';
const { mat, mesh, group, at, xf, merge, range, mat4, TAU, RAD, THREE } = K;
const V = (p) => new THREE.Vector3(...p), sub = (a, b) => a.map((v, k) => v - b[k]), mix = (a, b, t) => a.map((v, k) => K.lerp(v, b[k], t)), len = (v) => Math.hypot(...v), unit = (v) => { const l = len(v) || 1; return v.map((x) => x / l); };

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), C = D.hub.y, W = D.wheel, Y = D.base.y, col = sheet.colors, N = W.gondolas;

  // ---------------------------------------------------------------- materials
  const gloss = (color, o = {}) => mat.lacquer(color, { roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.22, ...o });
  const red = gloss(col.red), cream = mat.paint('#eadfc6', { roughness: 0.46, clearcoat: 0.25, clearcoatRoughness: 0.4 }), teal = mat.paint('#3f918e', { roughness: 0.44, clearcoat: 0.3, clearcoatRoughness: 0.35 }), truss = mat.paint('#cdc1a8', { roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.4 }), tealDark = mat.paint('#2a6563', { roughness: 0.5 });
  const gold = mat.gold({ color: '#e2ae4a', roughness: 0.3 }), steel = mat.steel({ roughness: 0.38 }), iron = mat.iron({ color: '#2b3634', roughness: 0.45 }), rubber = mat.rubber('#232527'), leather = mat.leather('#8a4630');
  const wood = mat.paint('#ffffff', { map: K.wood({ base: '#a5774a', dark: '#6b4626', light: '#c79a68', seed: 5, rings: 3, size: [512, 256] }), roughness: 0.68 }), stone = mat.paint('#a79a86', { roughness: 0.85, normalMap: K.bump('rough', { size: 256, strength: 0.9 }) });
  // lamps: a warm amber stays yellow after tone mapping, a whiter one turns into a plain white dot
  const bulb = mat.glow('#ffc044', { color: '#6b4a1c', emissiveIntensity: 2.2 }), chase = range(3, () => bulb.clone()), opal = mat.glow('#ffd084', { color: '#8d7a58', emissiveIntensity: 1.0 }), indoor = mat.glow('#ffb765', { color: '#6d4a2c', emissiveIntensity: 0.42 });
  const spill = new THREE.MeshBasicMaterial({ map: K.texture(K.canvas(64, 64, (g) => { const a = g.createRadialGradient(32, 32, 0, 32, 32, 32); a.addColorStop(0, 'rgba(255,190,90,.95)'); a.addColorStop(0.35, 'rgba(255,160,60,.38)'); a.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = a; g.fillRect(0, 0, 64, 64); }), { color: true, wrap: false }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const paints = [col.red, col.mustard, col.teal2, col.blue].map((c) => gloss(c, { side: THREE.DoubleSide })), canvasCream = mat.paint('#f0e6d0', { roughness: 0.62, side: THREE.DoubleSide, emissive: '#ffcf8a', emissiveIntensity: 0.16 });
  const fabric = [col.red, col.mustard, col.teal2, col.blue].map((c) => mat.paint(c, { roughness: 0.58, sheen: 0.3, side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.3 })); // lit from inside, so the canopies stand out at night

  // ---------------------------------------------------------------- 0. turning a graph into steel
  // one rod and one bar, both 1 m long and 1 m thick: every member is a scaled copy, so a whole kind is one draw call
  const ROD = K.cyl(0.5, 1, { seg: n(7, 5), open: true }), BAR = xf(K.box(1, 1, 1), { p: [0, 0.5, 0] }), BOLT = K.lathe([[1, 0], [0.62, 0.8], [0, 0.8]], { seg: 5, crease: 80 });
  const PIPE = K.cyl(0.5, 1, { seg: n(9, 6), open: true }), RIVET = new THREE.ConeGeometry(1, 0.8, 5, 1, true).translate(0, 0.4, 0); // five triangles: there are over 700 rivets
  function skin(frame, kind, material, size = D.rods[kind]) {
    const { w, h } = size, list = frame.members.filter((e) => e.kind === kind).map(({ a, b, face }) => { const p = frame.nodes[a], d = sub(frame.nodes[b], p); return mat4({ p, y: d, up: face, s: [w, len(d), h ?? w] }); });
    return K.instances(h ? BAR : w > 0.14 ? PIPE : ROD, material, list, kind);
  }
  /** Plates over the joints: the outline is the hull of a stub along every member that meets there, so it always fits the joint. */
  function gussets(frame, { thick = 0.03, lift = 0.06, bolt = 0.028 } = {}) {
    const meets = frame.nodes.map(() => []), plates = [], bolts = []; for (const e of frame.members) { meets[e.a].push(e.b); meets[e.b].push(e.a); }
    for (const { id, face, reach, along } of frame.gussets) {
      const o = frame.nodes[id], F = unit(face), dirs = [...meets[id].map((q) => unit(sub(frame.nodes[q], o))), ...(along ? [unit(along), unit(along).map((v) => -v)] : [])].filter((d) => Math.abs(d[0] * F[0] + d[1] * F[1] + d[2] * F[2]) < 0.4);
      const q = K.aim(F), X = new THREE.Vector3(1, 0, 0).applyQuaternion(q), Z = new THREE.Vector3(0, 0, 1).applyQuaternion(q), flat = dirs.map((d) => { const u = V(d).dot(X), v = V(d).dot(Z), l = Math.hypot(u, v); return [u / l, v / l]; });
      const w = 0.05 + reach * 0.08, hull = convex(flat.flatMap(([u, v]) => [[u * reach - v * w, v * reach + u * w], [u * reach + v * w, v * reach - u * w]])), base = mat4({ p: o.map((v, k) => v + F[k] * lift), q });
      plates.push(xf(K.extrude(hull.map(([u, v]) => [u, -v]), thick), { r: [-90, 0, 0] }).applyMatrix4(base)); if (reach > 0.21) for (const [u, v] of flat) bolts.push(new THREE.Matrix4().multiplyMatrices(base, mat4({ p: [u * reach * 0.72, thick / 2, v * reach * 0.72], s: bolt })));
    }
    return { plates: merge(...plates), bolts };
  }
  /** Light bulbs: brass socket and glowing globe on every spot, and a soft pool of light on the surface behind. list: { p, n }. mats: one lamp material, or three that take turns. */
  const SOCKET = K.lathe([[0.62, 0], [0.7, 0.5]], { seg: 5 }), GLOBE = xf(new THREE.SphereGeometry(1, 8, 2, 0, TAU, 0, Math.PI * 0.6), { p: [0, 0.9, 0] }), POOL = xf(K.flat(K.circlePts(1, 10)), { r: [-90, 0, 0] }); { const t = POOL.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) / 2 + 0.5, t.getY(i) / 2 + 0.5); }
  const bulbs = (list, r = 0.085, { mats = [bulb], pool = 0 } = {}) => { const M = (k, up = 0) => ({ p, n: y }) => mat4({ p: p.map((v, i) => v + y[i] * up), y, s: k }); return [K.instances(SOCKET, gold, list.map(M(r))), ...mats.map((mt, j) => K.instances(GLOBE, mt, list.filter((_, i) => i % mats.length === j).map(M(r)))), ...(pool ? [K.instances(POOL, spill, list.map(M(pool, 0.012)))] : [])]; };

  const wheel = wheelFrame(), towers = [towerFrame(1), towerFrame(-1)], turning = [], hung = [];
  const onWheel = (name, opts, ...o) => { const g = m.part(name, { ...opts, at: [0, C, 0] }, ...o); turning.push(g); return g; }; // these turn with the wheel
  const facing = (g, s) => xf(g, { r: [s * 90, 0, 0] }); // lathe axis y -> z, towards side s

  // ---------------------------------------------------------------- 1. rough masses
  const legLine = (q, s) => [[q * D.tower.foot[0], D.tower.foot[1], s * D.tower.foot[2]], [q * D.tower.head[0], D.tower.head[1], s * D.tower.head[2]]];
  m.block(K.cyl(D.base.r, Y, { seg: 48 }), ...[1, -1].map((s) => xf(K.torus((W.in + W.band[1]) / 2, (W.band[1] - W.in) / 2, { seg: 64, ring: 4 }), { p: [0, C, s * W.z], s: [1, 1, 0.22] })), xf(facing(K.cyl(D.hub.flange, 2 * W.z), 1), { p: [0, C, -W.z] }), xf(facing(K.cyl(D.hub.axle, 7.8), 1), { p: [0, C, -3.9] }),
    ...[1, -1].flatMap((s) => [1, -1].map((q) => { const [a, b] = legLine(q, s), d = sub(b, a); return K.box(0.9, 1, 0.9).translate(0, 0.5, 0).applyMatrix4(mat4({ p: a, y: d, s: [1, len(d), 1] })); })),
    ...range(N, (k) => { const [x, y] = polar(W.out, k * TAU / N); return xf(K.cyl(1.2, 2.2, { seg: 12 }), { p: [x, C + y - 2.7, 0] }); }), ...range(N, (k) => { const a = k * TAU / N; return mat4({ p: [0, C, 0], y: polar(1, a), s: [0.5, W.in, 3.6] }); }).map((M) => K.box(1, 1, 0.12).translate(0, 0.5, 0).applyMatrix4(M)),
    xf(K.box(2 * D.deck.x, D.deck.y - Y, D.deck.z[1] - D.deck.z[0]), { p: [0, (D.deck.y + Y) / 2, 0.3] }), xf(K.box(D.booth.w, 3.4, D.booth.d), { r: [0, D.booth.turn, 0], p: [D.booth.x, Y + 1.7, D.booth.z] }), xf(K.box(D.cabin.w, 2.9, D.cabin.d), { p: [D.cabin.x, D.deck.y + 1.45, D.cabin.z] }));

  // ---------------------------------------------------------------- 2. the wheel: rims, lattice, spokes
  // the outer band is the rail the drive tyres run on; it also gives the thin steelwork one bold edge
  const [ri, ro] = W.band, band = K.lathe([[ri, -0.09], [ri + 0.05, -0.13], [ri + 0.05, -0.17], [ro - 0.03, -0.17], [ro, -0.14], [ro, 0.14], [ro - 0.03, 0.17], [ri + 0.05, 0.17], [ri + 0.05, 0.13], [ri, 0.09], [ri, -0.09]], { seg: n(128, 48) });
  onWheel('Rims', { zh: '雙輪圈', step: 'form', tech: '桁架圖→弦桿；外環車削' }, ...[1, -1].map((s) => at(mesh(facing(band.clone(), 1), red), [0, 0, s * W.z])), skin(wheel, 'rim', red), skin(wheel, 'rim2', red));
  onWheel('Lattice', { zh: '輪圈斜撐', step: 'form', tech: '桁架圖→腹桿（一次繪製）', note: '64 個外節點、64 個內節點交錯半格，連出來就是正三角形' }, skin(wheel, 'web', truss));
  onWheel('Spokes', { zh: '桁架輪幅與橫向繫桿', step: 'part', tech: '桁架圖→弦桿、綴條、環桿' }, ...['spoke', 'lace', 'ring', 'tie'].map((k) => skin(wheel, k, truss)));
  onWheel('Cables', { zh: '交叉鋼索', step: 'detail', tech: '桁架圖→細桿' }, skin(wheel, 'cable', steel), skin(wheel, 'brace', steel));
  const plates = gussets(wheel);
  onWheel('Gussets', { zh: '節點板與鉚釘', step: 'detail', tech: '由節點的桿件方向求凸包', note: '每塊板的外形由接到該節點的桿件自動算出' }, mesh(plates.plates, truss), K.instances(BOLT, steel, plates.bolts));
  const boss = K.lathe([[0.2, 0], [0.2, 0.05], [0.15, 0.09], [0.15, 0.16], [0.1, 0.2], [0, 0.21]], { seg: n(10, 7) });
  onWheel('Pivots', { zh: '吊艙軸', step: 'part', tech: '桁架圖→軸；車削軸蓋' }, skin(wheel, 'pin', steel), K.instances(boss, gold, range(N, (k) => [1, -1].map((s) => mat4({ p: polar(W.out, k * TAU / N, s * (W.z + 0.09)), r: [s * 90, 0, 0] }))).flat()));

  // ---------------------------------------------------------------- 3. hub and axle
  const F = D.hub.flange, w0 = W.z, half = [[0.6, 0], [0.6, w0 - 0.44], [0.72, w0 - 0.2], [F - 0.08, w0 - 0.1], [F, w0 - 0.06], [F, w0 + 0.06], [F - 0.06, w0 + 0.1], [0.86, w0 + 0.15], [0.62, w0 + 0.24], [0.58, w0 + 0.5], [0.5, w0 + 0.56], [0.3, w0 + 0.56]], end = D.hub.bearing + 0.55;
  const spool = K.lathe([...half.slice(1).reverse().map(([r, z]) => [r, -z]), ...half.slice(1)], { seg: n(56, 24) }), rib = K.extrude([[0.55, 0.5], [0.72, 0.62], [F - 0.12, w0 - 0.14], [F - 0.12, w0 - 0.08], [0.55, w0 - 0.08]], 0.07);
  onWheel('Hub', { zh: '輪轂', tech: '車削＋肋板陣列' }, mesh(facing(spool, 1), cream), K.instances(rib, cream, range(16, (i) => { const a = (i >> 1) * TAU / 8 + TAU / 16, s = i % 2 ? 1 : -1; return new THREE.Matrix4().makeBasis(V(polar(1, a)), V([0, 0, s]), V(polar(1, a + TAU / 4)).multiplyScalar(-s)); })),
    K.instances(BOLT, steel, range(48, (i) => { const s = i % 2 ? 1 : -1; return mat4({ p: polar(0.98, (i >> 1) * TAU / 24, s * (w0 + 0.12)), r: [s * 90, 0, 0], s: 0.045 }); })), mesh(facing(K.lathe([[0, -end], [0.24, -end], [0.3, 0.06 - end], [0.3, end - 0.06], [0.24, end], [0, end]], { seg: n(28, 12) }), 1), steel));

  // ---------------------------------------------------------------- 4. sunburst sign on both faces
  // every ray is two flat facets meeting on a raised ridge: they catch the light differently at every angle
  const S = D.star, starDark = gloss('#a02a20'), starGold = gloss('#dda13a', { metalness: 0.35 });
  for (const s of [1, -1]) {
    const rays = { a: [], b: [], c: [], g: [] }, edge = new Frame(), lit = [];
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU, q = TAU / 32, long = i % 2 === 0, tip = polar(long ? S.tip : S.short, a, s * (S.z + 0.02)), ridge = polar(S.hole, a, s * (S.z + S.rise * (long ? 1 : 0.7))), [e, f] = [S.valley, S.hole].map((R) => [-1, 1].map((k) => polar(R, a + k * q, s * S.z)));
      for (const k of [0, 1]) { const key = long ? 'ab'[k] : 'gc'[k]; rays[key].push([ridge, e[k], tip], [ridge, f[k], e[k]]); edge.rod(edge.node(e[k]), edge.node(tip), 'trim'); if (long) for (const t of [0.12, 0.36, 0.6, 0.84]) lit.push({ p: mix(e[k], tip, t), n: [0, 0, s] }); }
    }
    for (let i = 0; i < 20; i++) lit.push({ p: polar(S.hole + 0.16, i / 20 * TAU, s * (S.z + S.rise + 0.16)), n: [0, 0, s] });
    const ring = facing(K.lathe([[S.hole - 0.1, 0], [S.hole + 0.02, 0.16], [S.hole + 0.16, 0.2], [S.hole + 0.3, 0.16], [S.hole + 0.34, 0], [S.hole + 0.3, -0.06], [S.hole - 0.06, -0.06], [S.hole - 0.1, 0]], { seg: n(48, 24) }), s);
    onWheel(s > 0 ? 'SunburstFront' : 'SunburstBack', { zh: s > 0 ? '前星芒招牌' : '後星芒招牌', tech: '折面：每道光芒兩片斜面', note: '蓋住 32 根輪幅匯集的地方，中心才不會亂', explode: [0, 0, s * 4] }, mesh(facets(rays.a), red), mesh(facets(rays.b), starDark), mesh(facets(rays.c), cream), mesh(facets(rays.g), starGold), skin(edge, 'trim', gold, { w: 0.07 }), at(mesh(ring, gold), [0, 0, s * (S.z + S.rise - 0.04)]), bulbs(lit, 0.08, { pool: 0.3 }));
  }

  // ---------------------------------------------------------------- 5. bulbs on the wheel
  const rimBulbs = [1, -1].flatMap((s) => range(96, (i) => ({ p: polar((ri + ro) / 2 + 0.02, (i + 0.5) / 96 * TAU, s * (W.z + 0.17)), n: [0, 0, s] }))), spokeBulbs = [1, -1].flatMap((s) => range(N, (k) => range(6, (i) => ({ p: polar(K.lerp(5.9, 11.5, i / 5), k * TAU / N, s * (W.z + 0.05)), n: [0, 0, s] }))).flat());
  onWheel('WheelLights', { zh: '輪圈與輪幅燈泡', step: 'detail', tech: '陣列：每顆燈泡一個矩陣' }, bulbs(rimBulbs, 0.09, { mats: chase, pool: 0.28 }), bulbs(spokeBulbs, 0.075));

  // ---------------------------------------------------------------- 6. gondolas: 16 pivots share every geometry, only the paint changes
  // built round the pivot at scale 1 and hung at G.scale. A door is one gore of the tub, cut out and hinged on a rib.
  const G = D.gondola, gores = G.gores, eave = G.roof[G.roof.length - 1], phase = (v) => (v * gores + 0.5) % 1, HALF = 0.5 / gores; // phase: 0 on a rib, 0.5 in the middle of a gore; gore 0 faces the platform (+z)
  const place = (k, turn = 0) => { const [x, y] = polar(W.out, (k / N - 0.25) * TAU - turn); return [x, C + y, 0]; }, round = (v) => [Math.sin(v * TAU), Math.cos(v * TAU)];
  const hang = (name, opts, make) => { const g = m.part(name, opts); range(N, (k) => { const p = group(make(k)); p.name = `${name}_${k + 1}`; p.scale.setScalar(G.scale); g.add(p); hung.push({ k, p }); }); };
  const canopy = tent({ plan: round, profile: G.roof, gores, drop: G.scallop, sag: 0.05, nu: n(5, 4), nv: n(5, 3) }), RING = [0, 0, 7.5]; // RING: the gondolas step out in front of the wheel in the exploded view
  const lift = (y) => [0, y, RING[2]];
  hang('Canopies', { zh: '扇形邊傘頂', step: 'form', tech: '傘頂函式：平面輪廓×剖面×分瓣', explode: lift(1.7) }, (k) => [mesh(canopy.even, fabric[k % 4]), mesh(canopy.odd, canvasCream), mesh(canopy.trim, gold)]);
  const tubLine = K.spline(G.tub), tubAt = (u, v, out = 0) => { const [r, y] = tubLine(u), w = phase((v + 1) % 1), R = (r + out) * (1 - 0.035 * (1 - Math.sin(Math.PI * w) ** 0.6) * Math.sin(Math.PI * Math.min(1, u * 1.15))), [x, z] = round(v); return [x * R, y, z * R]; };
  const uAt = (y) => { let a = 0, b = 1; for (let i = 0; i < 20; i++) { const c = (a + b) / 2; tubLine(c)[1] < y ? (a = c) : (b = c); } return a; }, sill = uAt(G.floor + 0.07), per = n(4, 2);
  /** Part of the tub wall between two heights and two angles; round the far side unless it is the door. */
  const wall = (u0, u1, v0, v1, out, flip = true, rows = 5) => K.surface((u, v) => tubAt(K.lerp(typeof u0 === 'function' ? u0(K.lerp(v0, v1, v)) : u0, u1, u), K.lerp(v0, v1, v), out), n(rows, 3), Math.round((v1 - v0) * gores) * per + 1, { flip });
  const tub = merge(wall(0, sill, HALF, 1 + HALF, 0), wall(sill, 1, HALF, 1 - HALF, 0), wall(sill, 1, HALF, 1 - HALF, -0.05, false, 3), K.lathe([[0, G.tub[0][1]], [G.tub[0][0], G.tub[0][1]]], { seg: 12 }));
  hang('Tubs', { zh: '南瓜形桶身', step: 'form', tech: '參數曲面：12 瓣起伏，門口留空', explode: lift(-1.5) }, (k) => mesh(tub, paints[k % 4]));
  // everything on the tub is taken from the same surface function, 1 or 2 cm further out, so it can never cut into it
  const lip = G.tub[G.tub.length - 1], hem = (v) => { const w = phase((v + 1) % 1); return uAt(-2.03 - 0.62 * w * (1 - w)); }, line = (pts, t, ring = 4) => K.sweep(pts, { r: t, raw: true, ring, caps: false }), arc = (r, y, t, v0, v1, ring = 5) => line(range(Math.max(3, Math.round((v1 - v0) * 28)), (i, c) => { const [x, z] = round(K.lerp(v0, v1, i / (c - 1))); return [x * r, y, z * r]; }), t, ring);
  const hemLine = (v0, v1) => { const c = Math.round((v1 - v0) * gores) * n(5, 3) + 1; return line(range(c, (i) => { const v = K.lerp(v0, v1, i / (c - 1)); return tubAt(hem(v), v, 0.022); }), 0.017, 3); }, ribAt = (v, u0 = 0) => line(range(6, (j) => tubAt(K.lerp(u0, 0.985, j / 5), v, 0.012)), 0.018, 3);
  const pickets = (v0, v1, c) => range(c, (i) => { const [x, z] = round(K.lerp(v0, v1, i / (c - 1))); return xf(K.cyl(0.013, G.rail[1] - lip[1], { seg: 4, open: true }), { p: [x * lip[0], lip[1], z * lip[0]] }); });
  const base = K.lathe([[0, -3.0], [0.2, -3.0], [0.36, -2.99], [0.4, -2.96], [0.36, -2.93]], { seg: n(14, 8) }), trimOf = (v0, v1, c) => [hemLine(v0, v1), arc(lip[0], lip[1] + 0.01, 0.045, v0, v1), arc(...G.rail, 0.034, v0, v1, 4), ...pickets(v0, v1, c)];
  const drape = wall(hem, 1, HALF, 1 - HALF, 0.018, true, 3), trim = merge(...trimOf(HALF, 1 - HALF, 23), ...range(gores - 1, (i) => ribAt((i + 0.5) / gores)), ribAt(1 - HALF), base);
  hang('TubTrim', { zh: '垂幔、肋條與扶手', step: 'detail', tech: '沿桶身同一個函式取線', explode: lift(-1.5) }, () => [mesh(drape, canvasCream), mesh(trim, gold)]);
  // the mast carries everything: a casting turns on the axle, the mast goes through the canopy to the floor
  const mastTop = G.roof[0][1], casting = [facing(K.lathe([[0.1, -0.46], [0.17, -0.43], [0.17, -0.32], [0.13, -0.29], [0.13, 0.29], [0.17, 0.32], [0.17, 0.43], [0.1, 0.46]], { seg: n(12, 8) }), 1), K.extrude(K.roundPoly([[-0.2, 0.02], [0.2, 0.02], [0.09, -0.3], [0.1, -0.44], [-0.1, -0.44], [-0.09, -0.3]], 0.05, 1), 0.2, { bevel: 0.02, bevelSeg: 1 }), K.lathe([[0.27, mastTop - 0.12], [0.24, mastTop - 0.04], [0.15, mastTop + 0.02], [0.12, mastTop + 0.1], [0, mastTop + 0.1]], { seg: n(12, 8) })];
  const handWheel = [xf(K.torus(0.36, 0.028, { seg: n(18, 10), ring: 5 }), { r: [90, 0, 0], p: [0, -1.98, 0] }), ...range(3, (i) => xf(ROD.clone(), { s: [0.03, 0.36, 0.03], r: [90, i * 120, 0], p: [0, -1.98, 0] })), K.lathe([[0.1, -2.04], [0.1, -1.95], [0, -1.92]], { seg: 8 })], stays = range(6, (i) => { const [x, z] = round((i + 0.5) / 6); return line([[x * 1.2, lip[1], z * 1.2], [x * 1.24, G.roof[4][1] - 0.03, z * 1.24]], 0.026, 6); });
  hang('Hangers', { zh: '吊架、中柱與轉盤', step: 'part', tech: '車削＋擠出', explode: lift(0.5) }, () => mesh(merge(...casting, K.lathe([[0.05, G.floor], [0.05, mastTop]], { seg: 7 }), ...handWheel, ...stays), gold));
  const bench = (() => { const pts = [[0.52, G.floor], [0.52, G.seat - 0.05], [0.56, G.seat], [0.94, G.seat + 0.02], [1.0, G.seat + 0.1], [1.06, -1.86], [1.11, -1.79], [1.15, -1.9]], c = n(33, 13); return K.grid(pts.map(([r, y], i) => range(c, (j) => { const t = j / (c - 1), a = K.lerp(0.4, TAU - 0.4, t), puff = i > 2 && i < 7 ? 0.025 * Math.abs(Math.sin(t * Math.PI * 16)) : 0; return [Math.sin(a) * (r - puff), y, Math.cos(a) * (r - puff)]; }))); })();
  leather.side = THREE.DoubleSide;
  hang('Seats', { zh: '環形座椅與地板', step: 'part', tech: '弧形放樣，椅背鼓包', explode: lift(-0.5) }, () => [mesh(bench, leather), mesh(K.lathe([[0, G.floor], [1.0, G.floor]].reverse(), { seg: n(18, 10) }), tealDark)]);
  // doors: the missing gore as a closed shell, with its own piece of drape, rail and pickets, turning on the left-hand rib
  const plateTex = K.texture(K.canvas(1024, 1024, (g) => { for (let k = 0; k < N; k++) { const x = (k % 4) * 256 + 128, y = (k >> 2) * 256 + 128, disc = (r2, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r2, 0, 7); g.fill(); }; g.fillStyle = '#caa04a'; g.fillRect(x - 128, y - 128, 256, 256); disc(112, '#8c2a20'); disc(100, '#f5ecd8'); g.fillStyle = '#8c2a20'; g.font = '700 124px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.fillText(String(k + 1), x, y + 44); } }), { color: true, wrap: false }), plateMat = mat.paint('#ffffff', { map: plateTex, roughness: 0.4, clearcoat: 0.6 });
  const E = HALF * 0.975, hinge = [Math.sin(-HALF * TAU) * lip[0], 0, Math.cos(HALF * TAU) * lip[0]], onDoor = (g) => xf(g, { p: hinge.map((v) => -v) }), sticker = (g, u, v, out) => g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(K.frameAt((a, b) => tubAt(a, b - 0.5 + v, out), u, 0.5, true).m, mat4({ r: [-90, 0, 180] }))); // a flat drawing stuck on the wall, upright
  const doorWall = onDoor(K.shell((u, v) => tubAt(K.lerp(sill + 0.012, 1, u), K.lerp(-E, E, v)), n(6, 3), per + 2, 0.05, { flip: true })), doorDrape = onDoor(wall(hem, 1, -E, E, 0.018, true, 3)), frameLine = range(12, (i) => { const q = i / 11 * 3, a = E * 0.9; return q < 1 ? tubAt(K.lerp(0.97, sill + 0.03, q), -a, 0.012) : q < 2 ? tubAt(sill + 0.03, K.lerp(-a, a, q - 1), 0.012) : tubAt(K.lerp(sill + 0.03, 0.97, q - 2), a, 0.012); });
  const doorTrim = onDoor(merge(...trimOf(-E, E, 4), line(frameLine, 0.014, 4), sticker(K.torus(0.175, 0.018, { seg: n(14, 8), ring: 4 }), 0.6, 0, 0.02), sticker(xf(K.box(0.035, 0.16, 0.04), {}), 0.86, E * 0.72, 0.045), ...[0.5, 0.86].map((u) => sticker(K.box(0.07, 0.05, 0.03), u, -E * 0.95, 0.015)))), doors = [];
  hang('Doors', { zh: '艙門與號碼牌', step: 'part', tech: '從桶身切下一瓣，做成有厚度的門', explode: lift(-1.5) }, (k) => {
    const plate = K.flat(K.circlePts(0.17, n(18, 10))), t = plate.attributes.uv, p = plate.attributes.position; for (let i = 0; i < p.count; i++) t.setXY(i, (k % 4 + 0.5 + p.getX(i) / 0.17 * 0.43) / 4, 1 - ((k >> 2) + 0.5 - p.getY(i) / 0.17 * 0.43) / 4);
    const door = at(group(mesh(doorWall, paints[k % 4]), mesh(doorDrape, canvasCream), mesh(doorTrim, gold), mesh(onDoor(sticker(plate, 0.6, 0, 0.026)), plateMat)), hinge); door.name = `Door_${k + 1}`; doors[k] = door; return door;
  });
  hang('GondolaLights', { zh: '傘緣小燈', step: 'detail', tech: '陣列', explode: lift(1.7) }, () => K.instances(K.ball(1, 5), bulb, range(gores, (i) => { const [x, z] = round((i + 0.5) / gores); return mat4({ p: [x * (eave[0] + 0.02), eave[1] - 0.02, z * (eave[0] + 0.02)], s: 0.045 }); })));

  // ---------------------------------------------------------------- 7. towers
  const T = D.tower, lean = Math.atan2(T.foot[2] - T.head[2], T.head[1] - T.foot[1]) / RAD, side = { 1: ['Front', '前'], [-1]: ['Back', '後'] };
  const anchor = K.mould(K.rrect(2.3, 2.3, 0.12, 2), [[0, 0], [0, 0.12], [-0.04, 0.16], [-0.33, 0.56], [-0.35, 0.62]]); K.boxUV(anchor, 2);
  const block = K.extrude([[-0.8, C - 0.75], [-0.8, C - 0.57], [-0.62, C - 0.51], [-0.62, C], ...range(13, (i) => { const a = Math.PI - i * Math.PI / 12; return [0.62 * Math.cos(a), C + 0.62 * Math.sin(a)]; }), [0.62, C - 0.51], [0.8, C - 0.57], [0.8, C - 0.75]], 0.62, { bevel: 0.035 });
  const saddle = K.extrude([[-1.25, C - 1.55], [1.25, C - 1.55], [1.02, C - 0.82], [-1.02, C - 0.82]], 0.94, { bevel: 0.03, holes: [-0.5, 0, 0.5].map((x) => K.circlePts(0.16, 14, x, C - 1.2)) });
  for (const [i, s] of [[0, 1], [1, -1]]) {
    const [en, zh] = side[s], f = towers[i], pull = [0, 0, s > 0 ? 14 : -9], z = s * D.hub.bearing, legs = [1, -1].map((q) => legLine(q, s));
    m.part(`Tower${en}`, { zh: `${zh}塔架`, step: 'form', tech: '桁架圖→角柱、綴條、橫梁', explode: pull, note: '四根角柱由 1.12 m 收到 0.6 m，綴條全部由節點表產生' }, skin(f, 'leg', teal), skin(f, 'bar', teal), skin(f, 'beam', teal));
    // riveted plates where the cross beams meet the legs, a bolt at both ends of every lattice bar
    const p = gussets(f, { thick: 0.04, lift: 0.12, bolt: 0.04 }), rivets = f.members.filter((e) => e.kind === 'bar' && Math.abs(e.face[1]) < 0.9).flatMap(({ a, b, face }) => [[a, b], [b, a]].map(([u, v]) => { const A = f.nodes[u], d = unit(sub(f.nodes[v], A)); return mat4({ p: A.map((x, k) => x + d[k] * 0.16 + face[k] * 0.014), y: face, s: 0.026 }); }));
    m.part(`TowerPlates${en}`, { zh: `${zh}塔節點板與鉚釘`, step: 'detail', tech: '凸包節點板＋鉚釘陣列', explode: pull }, mesh(p.plates, teal), K.instances(BOLT, gold, p.bolts), K.instances(RIVET, gold, rivets));
    // each leg stands in a plated boot on a base plate, bolted to a chamfered concrete block
    const boots = legs.map(([a, b]) => { const d = unit(sub(b, a)), sq = (c, h, tip) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([u, v]) => { const p = [c[0] + u * h, c[1], c[2] + v * h]; if (tip) p[1] += 0; return p; }); return K.soften(K.loft([sq([a[0], Y + 0.7, a[2]], 0.74), sq([a[0] + d[0] * 0.25, Y + 0.95, a[2] + d[2] * 0.25], 0.7), sq([a[0] + d[0] * 1.0, a[1] + d[1] * 1.0, a[2] + d[2] * 1.0], 0.6)], { linear: true }), 30); });
    m.part(`Footings${en}`, { zh: `${zh}塔基座`, tech: '線腳基座＋放樣靴座', explode: pull }, ...legs.map(([a]) => at(mesh(anchor, stone), [a[0], Y, a[2]])), mesh(merge(...boots), tealDark), mesh(merge(...legs.map(([a]) => xf(K.box(1.6, 0.09, 1.6, 0.02, 1), { p: [a[0], Y + 0.66, a[2]] }))), iron),
      K.instances(BOLT, steel, legs.flatMap(([a]) => range(12, (k) => { const u = [-0.68, -0.23, 0.23, 0.68][k % 4], [dx, dz] = k < 4 ? [u, 0.76] : k < 8 ? [u, -0.76] : [k % 2 ? 0.76 : -0.76, k < 10 ? -0.23 : 0.23]; return mat4({ p: [a[0] + dx * 0.98, Y + 0.7, a[2] + dz * 0.95], s: 0.06 }); }))));
    // tower head: box girder, split plummer block, brass end cover and oiler
    const cover = facing(K.lathe([[0.46, 0], [0.46, 0.06], [0.42, 0.1], [0.34, 0.12], [0.34, 0.24], [0.3, 0.3], [0.16, 0.36], [0, 0.38]], { seg: n(28, 12) }), s), seal = facing(K.lathe([[0.46, 0], [0.46, 0.05], [0.4, 0.09], [0.3, 0.1]], { seg: n(28, 12) }), -s);
    m.part(`Bearing${en}`, { zh: `${zh}軸承座`, tech: '擠出＋車削', explode: pull }, at(mesh(saddle, teal), [0, 0, z]), mesh(merge(xf(K.box(2.3, 0.08, 1.06, 0.02, 1), { p: [0, C - 0.8, z] }), xf(K.box(2.62, 0.08, 1.06, 0.02, 1), { p: [0, C - 1.57, z] })), tealDark), at(mesh(block, iron), [0, 0, z]), mesh(xf(K.box(1.5, 0.11, 0.56, 0.02, 1), { p: [0, C, z] }), iron),
      mesh(merge(xf(cover, { p: [0, C, z + s * 0.31] }), xf(K.lathe([[0.05, 0], [0.05, 0.08], [0.1, 0.12], [0.1, 0.26], [0.04, 0.3], [0, 0.3]], { seg: 12 }), { p: [0, C + 0.61, z] })), gold), mesh(xf(seal, { p: [0, C, z - s * 0.31] }), steel),
      K.instances(BOLT, steel, [...[-0.68, 0.68].flatMap((x) => [-0.17, 0.17].map((d) => mat4({ p: [x, C + 0.055, z + d], s: 0.065 }))), ...[-0.71, 0.71].flatMap((x) => [-0.17, 0.17].map((d) => mat4({ p: [x, C - 0.57, z + d], s: 0.06 }))), ...range(8, (k) => mat4({ p: [...polar(0.4, (k + 0.5) * TAU / 8).slice(0, 2).map((v, j) => v + [0, C][j]), z + s * 0.38], r: [s * 90, 0, 0], s: 0.035 }))]));
  }
  // caged ladder up the outside of the front right leg: the one thing that tells the eye how tall this is
  {
    const [a, b] = legLine(1, 1), d = unit(sub(b, a)), u = unit([1 - d[0] * d[0], -d[0] * d[1], -d[0] * d[2]]), w = new THREE.Vector3().crossVectors(V(u), V(d)).toArray(), L = len(sub(b, a)), f = new Frame(), P = (t, o, x) => a.map((v, k) => v + d[k] * t + u[k] * (K.lerp(T.half[0], T.half[1], t / L) + o) + w[k] * x), t0 = 1.3, t1 = L - 0.5;
    for (const x of [-0.22, 0.22]) { f.rod(f.node(P(t0, 0.24, x)), f.node(P(t1, 0.24, x)), 'rail'); for (let t = 2; t < t1; t += 2.4) f.rod(f.node(P(t, 0, x)), f.node(P(t, 0.24, x)), 'rung'); }
    for (let t = t0 + 0.2; t < t1; t += 0.34) f.rod(f.node(P(t, 0.24, -0.22)), f.node(P(t, 0.24, 0.22)), 'rung');
    const hoops = []; for (let t = 3.2; t < t1; t += 1.3) hoops.push(range(7, (i) => { const q = Math.PI * i / 6; return f.node(P(t, 0.24 + 0.62 * Math.sin(q), -0.34 * Math.cos(q))); })); hoops.forEach((h) => f.chain(h, 'rung')); for (const i of [1, 3, 5]) f.chain(hoops.map((h) => h[i]), 'rung');
    m.part('Ladder', { zh: '檢修爬梯', step: 'detail', tech: '桁架圖→細桿', explode: [0, 0, 14] }, skin(f, 'rail', cream, { w: 0.06 }), skin(f, 'rung', cream, { w: 0.036 }));
  }
  // name board on the front cross beam
  {
    const t = (T.cross[0] + 0.5) / T.panels, p = mix(legLine(1, 1)[0], legLine(1, 1)[1], t), w = 5.8, h = 1.24, o = K.lerp(T.half[0], T.half[1], t) + 0.24, board = K.rrect(w, h, 0.3, 6), g = m.part('NameBoard', { zh: '燈泡招牌', step: 'detail', tech: '擠出＋字樣貼圖', explode: [0, 0, 16], at: [0, p[1], p[2] + o] });
    const face = K.texture(K.canvas(1024, 160, (c) => { c.fillStyle = '#f3e8cf'; c.fillRect(0, 0, 1024, 160); c.strokeStyle = '#c9932f'; c.lineWidth = 5; c.strokeRect(16, 14, 992, 132); c.fillStyle = '#a92b20'; c.font = '700 104px Georgia, "Times New Roman", serif'; c.textAlign = 'center'; c.letterSpacing = '10px'; c.fillText('STARLIGHT', 512, 117); for (const x of [98, 926]) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * TAU / 20 - TAU / 4, r = i % 2 ? 17 : 42; c.lineTo(x + r * Math.cos(a), 82 + r * Math.sin(a)); } c.fill(); } }), { color: true, wrap: false }), panel = K.flat(K.rrect(5.1, 0.76, 0.14, 4)), uv = panel.attributes.uv, q = panel.attributes.position; for (let i = 0; i < q.count; i++) uv.setXY(i, q.getX(i) / 5.1 + 0.5, q.getY(i) / 0.76 + 0.5);
    g.rotation.x = -lean * RAD; const around = K.even(K.rrect(w - 0.24, h - 0.24, 0.22, 6), n(44, 20), true);
    g.add(mesh(K.extrude(board, 0.2, { bevel: 0.03 }), red), at(mesh(panel, mat.paint('#ffffff', { map: face, roughness: 0.5 })), [0, 0, 0.115]), mesh(K.sweep(board.map(([x, y]) => [x, y, 0.09]), { r: 0.045, closed: true, raw: true, ring: 6 }), gold), mesh(K.sweep(K.rrect(5.14, 0.8, 0.16, 4).map(([x, y]) => [x, y, 0.115]), { r: 0.022, closed: true, raw: true, ring: 5 }), gold), ...bulbs(around.map(([x, y]) => ({ p: [x, y, 0.1], n: [0, 0, 1] })), 0.07));
  }

  const down = [0, -8, 0], deckAt = [0, -4, 0]; // exploded view: the plaza drops away, the platform hangs between
  // ---------------------------------------------------------------- 8. drive units: four tyres press on the rim from below
  const DR = D.drive, tyres = [], tr = ro + DR.r - 0.01, stand = new Frame(), motors = [];
  const tyre = K.lathe([[0.24, -0.11], [0.3, -0.15], [0.42, -0.15], [0.465, -0.12], [0.48, -0.05], [0.465, -0.045], [0.465, -0.015], [0.48, -0.01], [0.48, 0.01], [0.465, 0.015], [0.465, 0.045], [0.48, 0.05], [0.465, 0.12], [0.42, 0.15], [0.3, 0.15], [0.24, 0.11]], { seg: n(28, 14), crease: 50 }), rimDisc = K.lathe([[0, -0.1], [0.1, -0.1], [0.12, -0.03], [0.2, -0.03], [0.26, -0.12], [0.26, 0.12], [0.2, 0.03], [0.12, 0.03], [0.1, 0.1], [0, 0.1]], { seg: n(24, 12) });
  const drive = m.part('DriveUnits', { zh: '驅動輪胎', tech: '車削（胎紋是真的溝）', explode: [0, -1.5, 0] }), stands = m.part('DriveStands', { zh: '驅動架與馬達', tech: '桁架圖＋車削', explode: [0, -3.5, 0] });
  for (const q of [1, -1]) for (const s of [1, -1]) {
    const x = q * tr * Math.sin(DR.angle * RAD), y = C - tr * Math.cos(DR.angle * RAD), g = group(mesh(facing(tyre.clone(), 1), rubber), mesh(facing(rimDisc.clone(), 1), gold), K.instances(BOLT, steel, range(12, (i) => { const f = i % 2 ? 1 : -1; return mat4({ p: polar(0.16, (i >> 1) * TAU / 6, f * 0.03), r: [f * 90, 0, 0], s: 0.022 }); }))); g.position.set(x, y, s * W.z); drive.add(g); tyres.push({ g, q });
    for (const zz of [W.z - 0.26, W.z + 0.26]) { const top = stand.node([x, y - 0.02, s * zz]); for (const e of [-0.5, 0.5]) stand.rod(stand.node([x + e, D.deck.y, s * zz]), top, 'post', [0, 0, 1]); stand.rod(stand.node([x - 0.3, D.deck.y + 1.15, s * zz]), stand.node([x + 0.3, D.deck.y + 1.15, s * zz]), 'post', [0, 0, 1]); }
    for (const e of [-0.36, 0.36]) stand.rod(stand.node([x + e, D.deck.y + 0.82, s * (W.z - 0.26)]), stand.node([x + e, D.deck.y + 0.82, s * (W.z + 0.26)]), 'post', [0, 1, 0]);
    motors.push(mat4({ p: [x, y, s * (W.z + 0.24)], r: [s * 90, 0, 0] }));
  }
  const fins = [[0, 0], [0.17, 0], [0.17, 0.1], [0.26, 0.14], [0.26, 0.4], [0.2, 0.44], ...range(6, (i) => [[0.2, 0.47 + i * 0.09], [0.25, 0.48 + i * 0.09], [0.25, 0.51 + i * 0.09], [0.2, 0.52 + i * 0.09]]).flat(), [0.22, 1.04], [0.2, 1.12], [0, 1.13]];
  stands.add(skin(stand, 'post', teal, { w: 0.13, h: 0.1 }), K.instances(K.lathe(fins, { seg: n(14, 8) }), iron, motors), K.instances(xf(K.box(0.3, 0.16, 0.12, 0.02, 1), { p: [0, 0.75, 0.26] }), iron, motors), K.instances(xf(K.box(1.3, 0.06, 0.86, 0.01, 1), {}), iron, [1, -1].flatMap((q) => [1, -1].map((s) => mat4({ p: [q * tr * Math.sin(DR.angle * RAD), D.deck.y + 0.03, s * W.z] })))));

  // ---------------------------------------------------------------- 9. boarding platform, stairs, railings
  const P = D.deck, [z0, z1] = P.z, dz = z1 - z0, zc = (z0 + z1) / 2, r = K.rng(7), shade = (hex, k) => new THREE.Color(hex).multiplyScalar(1 + k);
  const boards = range(Math.round(dz / 0.3), (j) => range(4, (i) => { const L = 2 * P.x / 3.5, off = j % 2 ? 0 : -L / 2, a = Math.max(-P.x, -P.x + i * L + off), b = Math.min(P.x, -P.x + (i + 1) * L + off); return b - a > 0.1 && { m: mat4({ p: [(a + b) / 2, P.y - 0.04, z0 + 0.15 + j * 0.3], s: [b - a - 0.015, 0.08, 0.28] }), color: shade('#ffffff', r.range(-0.24, 0.06)) }; })).flat().filter(Boolean);
  const plan = K.rrect(2 * P.x, dz, 0.08, 2), skirt = new Frame(), low = Y + 0.02, high = P.y - 0.26;
  for (const [A, B, nn] of [[[-P.x, z1], [P.x, z1], [0, 0, 1]], [[P.x, z1], [P.x, z0], [1, 0, 0]], [[P.x, z0], [-P.x, z0], [0, 0, -1]], [[-P.x, z0], [-P.x, z1], [-1, 0, 0]]]) { const L = len(sub(B, A)), bays = Math.round(L / P.bay), at2 = (t, y) => { const [x, z] = mix(A, B, t); return skirt.node([x - nn[0] * 0.07, y, z - nn[2] * 0.07]); }; for (let i = 0; i < bays; i++) { const [a, b, c, d] = [at2(i / bays, low), at2((i + 1) / bays, low), at2((i + 1) / bays, high), at2(i / bays, high)]; skirt.rod(a, c, 'cross', nn).rod(b, d, 'cross', nn).rod(a, d, 'frame', nn).rod(a, b, 'frame', nn); } }
  m.part('Platform', { zh: '登車平台', step: 'part', tech: '木板陣列＋線腳＋交叉格柵', explode: deckAt }, K.instances(K.box(1, 1, 1), wood, boards), mesh(xf(K.mould(plan, [[-0.12, P.y - 0.3], [0.02, P.y - 0.3], [0.05, P.y - 0.26], [0.05, P.y - 0.06], [0.02, P.y - 0.02], [-0.02, P.y - 0.01]], { cap: false }), { p: [0, 0, zc] }), red), mesh(xf(K.mould(plan, [[-0.14, Y], [-0.14, P.y - 0.05]], { cap: false }), { p: [0, 0, zc] }), tealDark), skin(skirt, 'cross', cream, { w: 0.07, h: 0.03 }), skin(skirt, 'frame', cream, { w: 0.1, h: 0.06 }));
  const rail = new Frame(), knobs = []; // every railing on the platform is one graph
  const fence = (pts, gap = 1.2) => { for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], up = (p, h) => [p[0], p[1] + h, p[2]], k = Math.max(1, Math.round(len(sub(b, a)) / gap)); rail.rod(rail.node(up(a, P.rail)), rail.node(up(b, P.rail)), 'top').rod(rail.node(up(a, 0.55)), rail.node(up(b, 0.55)), 'mid').rod(rail.node(up(a, 0.14)), rail.node(up(b, 0.14)), 'mid'); for (let j = 0; j <= k; j++) { const p = mix(a, b, j / k); rail.rod(rail.node(p), rail.node(up(p, P.rail + 0.06)), 'top'); knobs.push(up(p, P.rail + 0.1)); if (j < k) for (let e = 1; e < 6; e++) { const s = mix(a, b, (j + e / 6) / k); rail.rod(rail.node(up(s, 0.14)), rail.node(up(s, 0.55)), 'thin'); } } } };
  const ex = P.x - 0.06, ef = z1 - 0.06, eb = z0 + 0.06, sw = P.stair / 2, [xz, xw] = P.exit, y = P.y, fall = (P.y - Y) * (P.steps - 0.6) / P.steps, run = P.steps * P.run;
  fence([[sw, y, ef], [ex, y, ef], [ex, y, xz + xw / 2]]); fence([[ex, y, xz - xw / 2], [ex, y, eb], [-ex, y, eb], [-ex, y, ef], [-sw, y, ef]]);
  for (const x of [-sw, sw]) fence([[x, y, z1], [x, y - fall, z1 + run - 0.1]], 0.95); for (const d of [-xw / 2, xw / 2]) fence([[P.x, y, xz + d], [P.x + run - 0.1, y - fall, xz + d]], 0.95);
  m.part('Railings', { zh: '欄杆', step: 'detail', tech: '桁架圖→立柱、扶手、直欄', explode: deckAt }, skin(rail, 'top', cream, { w: 0.07 }), skin(rail, 'mid', cream, { w: 0.045 }), skin(rail, 'thin', cream, { w: 0.028 }), K.instances(K.ball(0.07, 6), gold, knobs.map((p) => mat4({ p }))));
  const flight = (w) => { const rise = (P.y - Y) / P.steps, saw = [[0, 0], ...range(P.steps, (i) => [[i * P.run, P.y - Y - i * rise - 0.05], [(i + 1) * P.run, P.y - Y - i * rise - 0.05]]).flat(), [run, 0]]; return group(...[-w / 2 + 0.05, w / 2 - 0.05].map((x) => at(mesh(K.extrude(saw, 0.1), tealDark), [x, 0, 0], [0, -90, 0])), K.instances(K.box(w + 0.06, 0.05, P.run + 0.04, 0.012, 1), wood, range(P.steps, (i) => ({ m: mat4({ p: [0, P.y - Y - i * rise - 0.026, (i + 0.5) * P.run] }), color: shade('#ffffff', r.range(-0.15, 0.08)) }))), K.instances(K.box(w - 0.1, rise, 0.03), red, range(P.steps, (i) => mat4({ p: [0, P.y - Y - i * rise - rise / 2 - 0.03, (i + 1) * P.run - 0.02] })))); };
  m.part('Stairs', { zh: '入口與出口階梯', tech: '鋸齒側板擠出＋踏板陣列', explode: deckAt }, at(flight(P.stair), [0, Y, z1]), at(flight(xw), [P.x, Y, xz], [0, 90, 0]));

  // ---------------------------------------------------------------- 10. kiosks: one recipe, two buildings
  const glass = mat.pane('#cfe4e6', { opacity: 0.2 });
  /** Small park building: panelled base, corner posts, header, striped tent roof. counter: open front with a shelf; otherwise glazed all round. */
  function kiosk({ w, d, h, roof, eave, paint, canvasPaint, stripes, counter }) {
    const lowH = h * 0.38, wood2 = counter ? wood : gold, out = (k) => K.rrect(w - 2 * k, d - 2 * k, 0.05, 2), sides = [[w, d / 2, 0], [d, w / 2, 90], [w, d / 2, 180], [d, w / 2, 270]];
    const panels = sides.map(([L, o, a]) => xf(merge(...range(2, (i) => K.sweep(K.rrect(L / 2 - 0.26, lowH - 0.38, 0.05, 2).map(([x, yy]) => [x + (i - 0.5) * (L / 2 - 0.1), yy + lowH / 2 + 0.03, o + 0.005]), { r: 0.02, closed: true, raw: true, ring: 4 }))), { r: [0, a, 0] }));
    const g = group(mesh(K.mould(out(0), [[0.06, 0], [0.06, 0.12], [0.02, 0.17], [0, 0.19], [0, lowH - 0.06], [0.05, lowH - 0.03], [0.05, lowH + 0.02], [0, lowH + 0.04]]), paint), mesh(merge(...panels), gold), mesh(K.mould(out(0), [[0, h - 0.3], [0, h - 0.06], [0.06, h - 0.02], [0.06, h + 0.02]]), cream), mesh(merge(...[-1, 1].flatMap((a) => [-1, 1].map((b) => xf(K.box(0.16, h - lowH - 0.2, 0.16, 0.025, 1), { p: [a * (w / 2 - 0.08), (h + lowH) / 2 - 0.12, b * (d / 2 - 0.08)] })))), cream));
    const square = (v) => { const e = (v % 1) * 4, i = Math.floor(e), t = e - i, c = [[-1, 1], [1, 1], [1, -1], [-1, -1]], p = mix(c[i % 4], c[(i + 1) % 4], t); return [p[0] * (w / 2 + eave), p[1] * (d / 2 + eave)]; };
    const t = tent({ plan: square, profile: [[0.05, h + roof], [0.12, h + roof * 0.8], [0.3, h + roof * 0.5], [0.62, h + roof * 0.2], [1, h]], gores: stripes * 4, drop: 0.28, sag: 0.02, nu: n(8, 4), nv: n(4, 3), shift: 0, ribEvery: stripes });
    g.add(mesh(t.even, canvasPaint), mesh(t.odd, canvasCream), mesh(merge(t.trim, K.lathe([[0.16, h + roof - 0.03], [0.1, h + roof + 0.04], [0.05, h + roof + 0.08], [0.12, h + roof + 0.15], [0.13, h + roof + 0.22], [0.08, h + roof + 0.3], [0, h + roof + 0.32]], { seg: 14 })), gold));
    const wall = (L, hole) => K.extrude(K.rrect(L, h - lowH - 0.2, 0.01, 1), 0.05, { holes: hole ? [hole] : [] }), wy = (h + lowH) / 2 - 0.12, top = (h - lowH - 0.3) / 2, arch = (a) => [[-a, -top + 0.02], [a, -top + 0.02], ...range(9, (i) => { const q = Math.PI * i / 8; return [a * Math.cos(q), top - 0.34 + 0.3 * Math.sin(q)]; })];
    if (counter) {
      g.add(mesh(merge(xf(wall(w - 0.2, arch(0.72)), { p: [0, wy, d / 2 - 0.07] }), ...[90, 270].map((a) => xf(wall(d - 0.2, K.circlePts(0.34, 20)), { p: [0, wy, w / 2 - 0.07] }).applyMatrix4(mat4({ r: [0, a, 0] }))), xf(wall(w - 0.2), { r: [0, 180, 0], p: [0, wy, -d / 2 + 0.07] })), cream), mesh(xf(K.box(1.8, 0.06, 0.5, 0.02, 2), { p: [0, lowH + 0.05, d / 2 + 0.12] }), wood2), mesh(xf(K.box(w - 0.3, h - lowH - 0.3, 0.04), { p: [0, wy, -d / 2 + 0.16] }), indoor));
      g.add(mesh(merge(K.sweep(arch(0.74).map(([x, yy]) => [x, yy + wy, d / 2 - 0.035]), { r: 0.03, closed: true, raw: true, ring: 5 }), ...[90, 270].map((a) => xf(K.torus(0.35, 0.03, { seg: 24, ring: 5 }), { p: [0, wy, w / 2 - 0.035] }).applyMatrix4(mat4({ r: [0, a, 0] })))), gold), ...bulbs(range(11, (i) => { const q = Math.PI * (i + 0.5) / 11; return { p: [0.88 * Math.cos(q), wy + top - 0.42 + 0.42 * Math.sin(q), d / 2 - 0.03], n: [0, 0, 1] }; }), 0.045));
    } else {
      const bars = sides.map(([L, o, a]) => xf(merge(...[-1, 1].map((k) => xf(K.box(0.05, h - lowH - 0.3, 0.05), { p: [k * (L / 6), wy, o - 0.07] })), xf(K.box(L - 0.3, 0.05, 0.05), { p: [0, wy + top * 0.5, o - 0.07] })), { r: [0, a, 0] }));
      g.add(mesh(merge(...bars), cream), mesh(merge(...sides.map(([L, o, a]) => xf(new THREE.PlaneGeometry(L - 0.3, h - lowH - 0.3), { p: [0, wy, o - 0.07] }).applyMatrix4(mat4({ r: [0, a, 0] })))), glass), mesh(xf(K.box(w * 0.7, 0.06, d * 0.34, 0.02, 1), { r: [14, 0, 0], p: [0, lowH + 0.14, -d * 0.16] }), iron), mesh(xf(K.box(w - 0.3, 0.03, d - 0.3), { p: [0, h - 0.32, 0] }), indoor), mesh(merge(...range(5, (i) => xf(K.cyl(0.03, 0.12, { seg: 8 }), { p: [(i - 2) * 0.2, lowH + 0.17, -d * 0.16] }))), red));
    }
    return g;
  }
  m.part('ControlCabin', { zh: '控制室', tech: '亭子函式：線腳＋傘頂函式（方形）', explode: deckAt }, at(kiosk({ ...D.cabin, eave: 0.28, paint: gloss(col.blue), canvasPaint: fabric[3], stripes: 5, counter: false }), [D.cabin.x, P.y, D.cabin.z]));
  // light switch beside the cabin: a real lever, so the lights have something to move (and the GLB clip is not empty)
  const lever = at(group(mesh(xf(K.cyl(0.022, 0.42, { seg: 8 }), { p: [0, 0, 0] }), gold), at(mesh(K.ball(0.055, 10), red), [0, 0.44, 0])), [0, 0.98, 0.15], [35, 0, 0]);
  m.part('LightSwitch', { zh: '燈光開關', step: 'detail', tech: '倒角箱體＋轉軸拉桿', explode: deckAt }, at(group(mesh(merge(K.cyl(0.05, 0.75, { seg: 10 }), K.cyl(0.14, 0.05, { seg: 14, bevel: 0.015 })), iron), at(mesh(K.box(0.34, 0.5, 0.2, 0.03, 2), teal), [0, 0.96, 0]), mesh(xf(K.cyl(0.05, 0.24, { seg: 10 }), { r: [0, 0, 90], p: [0.12, 0.98, 0.15] }), steel), lever), [2.5, P.y, 4.1]));
  const booth = kiosk({ ...D.booth, eave: 0.4, paint: red, canvasPaint: fabric[0], stripes: 7, counter: true }), ticket = K.texture(K.canvas(512, 96, (c) => { c.fillStyle = '#a92b20'; c.fillRect(0, 0, 512, 96); c.strokeStyle = '#e8bf62'; c.lineWidth = 5; c.strokeRect(8, 8, 496, 80); c.fillStyle = '#f8ecd2'; c.font = '700 62px Georgia, serif'; c.textAlign = 'center'; c.letterSpacing = '8px'; c.fillText('TICKETS', 260, 69); }), { color: true, wrap: false });
  booth.add(at(mesh(K.box(1.62, 0.32, 0.06, 0.02, 1), gold), [0, D.booth.h - 0.42, D.booth.d / 2 + 0.05]), at(mesh(new THREE.PlaneGeometry(1.54, 0.26), mat.paint('#ffffff', { map: ticket, roughness: 0.5 })), [0, D.booth.h - 0.42, D.booth.d / 2 + 0.082]));
  m.part('TicketBooth', { zh: '售票亭', tech: '亭子函式：線腳＋傘頂函式（方形）', explode: down }, at(booth, [D.booth.x, Y, D.booth.z], [0, D.booth.turn, 0]));

  // ---------------------------------------------------------------- 11. plaza
  const R = D.base.r;
  m.part('Base', { zh: '圓形基座', step: 'form', tech: '車削', explode: down }, mesh(K.boxUV(K.lathe([[0, 0], [R - 0.08, 0], [R, 0.08], [R, 0.4], [R - 0.05, 0.47], [R - 0.17, 0.5], [R - 0.2, 0.54], [R - 0.2, 0.68], [R - 0.26, 0.76], [R - 0.34, Y], [R - 0.62, Y], [R - 0.64, Y - 0.03], [0, Y - 0.03]], { seg: n(128, 48) }), 3), stone));
  m.part('Paving', { zh: '放射鋪石', step: 'form', tech: '逐塊生成石板，圖案由座標決定', explode: down, note: '每塊石板有自己的倒角與深淺；星形由石板中心落在哪一道光芒裡決定' }, mesh(paving(), mat.paint('#ffffff', { vertexColors: true, roughness: 0.78 })));
  function paving() {
    const pos = [], color = [], c = new THREE.Color(), rnd = K.rng(12), edges = [2.4, 3.6, 4.8, 6, 7.1, 8.2, 9.2, 10.2, 11.1, 11.9, R - 0.66], tri = (...p) => p.forEach((q) => { pos.push(...q); color.push(c.r, c.g, c.b); });
    edges.slice(0, -1).forEach((r0, j) => { const r1 = edges[j + 1], count = r0 < 4.5 ? 48 : r0 < 11.5 ? 96 : 144, border = j === edges.length - 2; range(count, (i) => {
      const a0 = i / count * TAU, a1 = (i + 1) / count * TAU, am = (a0 + a1) / 2, rm = (r0 + r1) / 2, [x, z] = [rm * Math.cos(am), rm * Math.sin(am)]; if (Math.abs(x) < P.x - 0.7 && z > z0 + 0.7 && z < z1 - 0.7) return; // hidden under the platform
      const k = am / TAU * 16, ray = Math.round(k), off = Math.abs(k - ray), inRay = !border && off < 0.44 * (1 - (rm - 3) / 9); c.set(border ? (i % 6 < 1 ? '#7d4334' : '#6f665c') : inRay ? (ray % 2 ? '#974d36' : '#d8c9ab') : '#94866f').multiplyScalar(1 + rnd.range(-0.09, 0.07));
      const g = 0.022, b = 0.03, q = (rr, a, yy) => [rr * Math.cos(a), yy, rr * Math.sin(a)], ring4 = (e, yy) => [q(r0 + e, a0 + e / r0, yy), q(r1 - e, a0 + e / r1, yy), q(r1 - e, a1 - e / r1, yy), q(r0 + e, a1 - e / r0, yy)], lowR = ring4(g, Y - 0.03), topR = ring4(g + b, Y + rnd.range(-0.002, 0.004)); tri(topR[0], topR[2], topR[1]); tri(topR[0], topR[3], topR[2]);
      for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; tri(lowR[e], topR[e], topR[f]); tri(lowR[e], topR[f], lowR[f]); } }); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); g.setIndex(range(pos.length / 3)); return g;
  }

  // ---------------------------------------------------------------- 12. park furniture
  const post = K.lathe([[0.2, 0], [0.2, 0.08], [0.17, 0.12], [0.15, 0.3], [0.1, 0.36], [0.085, 0.42], [0.075, 0.9], [0.1, 0.94], [0.1, 1.0], [0.06, 1.05], [0.045, 3.5], [0.08, 3.56], [0.08, 3.62], [0.05, 3.68], [0.05, 3.76], [0.15, 3.82], [0.17, 3.88], [0.1, 3.9]], { seg: n(14, 8) }), cap = K.lathe([[0.12, 4.28], [0.1, 4.33], [0.04, 4.36], [0.05, 4.42], [0, 4.46]], { seg: 10 }), lampsAt = D.lamps.at.map((deg) => spot(D.lamps, deg)), stand1 = (g) => lampsAt.map(([x, z]) => mat4({ p: [x, Y, z] }));
  m.part('Lamps', { zh: '街燈', step: 'detail', tech: '車削＋陣列', explode: down }, K.instances(post, iron, stand1()), K.instances(cap, gold, stand1()), K.instances(xf(K.ball(0.26, n(14, 8)), { p: [0, 4.08, 0] }), opal, stand1()));
  const lines = [], flagsAt = [], flagGeo = (() => { const g = K.grid([[[-0.17, 0, 0], [0, 0, 0.012], [0.17, 0, 0]], [[-0.09, -0.21, 0.03], [0, -0.22, 0.05], [0.09, -0.21, 0.03]], [[-0.004, -0.46, 0], [0, -0.46, 0], [0.004, -0.46, 0]]]); return g; })();
  lampsAt.forEach(([x, z], i) => { const a = [x, Y + D.lamps.h - 0.55, z], b = legAt(x, z), k = 15, line = (t) => { const p = mix(a, b, t); p[1] -= 4.4 * t * (1 - t); return p; }; lines.push(K.sweep(range(20, (j) => line(j / 19)), { r: 0.018, raw: true, ring: 4, caps: false })); for (let j = 1; j < k; j++) { const t = j / k, p = line(t), q = line(t + 0.01), yaw = Math.atan2(-(q[2] - p[2]), q[0] - p[0]) / RAD; flagsAt.push({ m: mat4({ p, r: [r.range(-14, 14), yaw, 0] }), color: [col.red, col.mustard, col.teal2, col.cream, col.blue][(j + i) % 5] }); } });
  m.part('Bunting', { zh: '三角旗', step: 'detail', tech: '懸垂線＋陣列', explode: down }, mesh(merge(...lines), iron), K.instances(flagGeo, mat.paint('#ffffff', { roughness: 0.7, side: THREE.DoubleSide }), flagsAt));
  const qPosts = [], ropes = []; for (const line of D.queue) for (let i = 0; i < line.length - 1; i++) { const [a, b] = [line[i], line[i + 1]], k = Math.max(1, Math.round(len(sub(b, a)) / 1.4)); for (let j = 0; j < k; j++) { const p = mix(a, b, j / k), q = mix(a, b, (j + 1) / k); qPosts.push(p); if (j === k - 1 && i === line.length - 2) qPosts.push(q); for (const [h, sagging] of [[0.94, 0.12], [0.5, 0.1]]) ropes.push(K.sweep(range(7, (e) => { const t = e / 6, s = mix(p, q, t); return [s[0], Y + h - sagging * 4 * t * (1 - t), s[1]]; }), { r: 0.03, raw: true, ring: 5, caps: false })); } }
  m.part('QueueRopes', { zh: '排隊繩欄', step: 'detail', tech: '車削立柱＋懸垂繩', explode: down }, K.instances(K.lathe([[0.17, 0], [0.17, 0.03], [0.12, 0.06], [0.04, 0.09], [0.035, 0.9], [0.055, 0.92], [0.055, 0.96], [0.03, 0.98], [0.07, 1.03], [0.05, 1.09], [0, 1.1]], { seg: n(9, 6) }), gold, qPosts.map(([x, z]) => mat4({ p: [x, Y, z] }))), mesh(merge(...ropes), mat.cloth('#9c2a22')));
  const slat = range(9, (i) => (i < 5 ? xf(K.box(1.6, 0.035, 0.085), { p: [0, 0.45, 0.22 - i * 0.1] }) : xf(K.box(1.6, 0.085, 0.03), { r: [-12, 0, 0], p: [0, 0.55 + (i - 5) * 0.105, -0.25 - (i - 5) * 0.022] }))), frame = [-0.68, 0.68].map((x) => merge(...[[[0, 0.24], [0.02, 0.24], [0.42, 0.2], [0.43, -0.18], [0.93, -0.33]], [[0.42, -0.14], [0.2, -0.24], [0, -0.32]], [[0.42, 0.22], [0.62, 0.24], [0.64, 0.1], [0.6, -0.24]]].map((p) => K.sweep(p.map(([yy, z]) => [x, yy, z]), { r: 0.026, ring: 5, seg: 9 }))));
  m.part('Benches', { zh: '長椅', step: 'detail', tech: '木條陣列＋掃掠鐵架', explode: down }, ...D.benches.at.map((deg) => { const [x, z] = spot(D.benches, deg); return at(group(mesh(merge(...slat), wood), mesh(merge(...frame), iron)), [x, Y, z], [0, 90 - deg + 180, 0]); }));
  // trees: a dark lumpy core with leaf cards over it, so the edge is leafy and the middle is not see-through
  const planter = K.mould(K.circlePts(0.55, 8, 0, 0, TAU / 16), [[0, 0], [0.03, 0.05], [0, 0.1], [-0.03, 0.14], [0.02, 0.4], [0.07, 0.44], [0.07, 0.5], [-0.02, 0.5], [-0.05, 0.42]]), leaf = K.grid([[[0, 0, 0], [0, 0, 0]], [[-0.055, 0.09, 0.02], [0.055, 0.09, 0]], [[0, 0.2, 0.03], [0, 0.2, 0.03]]]), cores = [], trunks = [], leaves = [], pots = [];
  D.trees.at.forEach(([deg, h], i) => {
    const [x, z] = spot(D.trees, deg), rnd = K.rng(40 + i), ns = K.noise(60 + i), lumps = [[0, 0.7, 0, 0.26], ...range(6, (k) => { const a = k / 6 * TAU + i; return [0.14 * Math.cos(a), 0.6 + 0.12 * (k % 3) + rnd.range(-0.03, 0.03), 0.14 * Math.sin(a), rnd.range(0.15, 0.19)]; })].map((v) => v.map((q) => q * h)); pots.push(mat4({ p: [x, Y, z] }));
    trunks.push(xf(merge(K.sweep([[0, 0.4, 0], [0.03, 0.9, 0.02], [-0.02, h * 0.45, 0], [0, h * 0.62, 0]], { r: (t) => 0.085 - 0.04 * t, ring: 7, seg: 8 }), ...[0, 2.1, 4.2].map((a) => K.sweep([[0, h * 0.4, 0], [0.12 * h * Math.cos(a), h * 0.55, 0.12 * h * Math.sin(a)]], { r: 0.03, ring: 5, seg: 3, raw: true }))), { p: [x, Y, z] }));
    for (const [a, b, c, rr] of lumps) { cores.push(xf(K.warp(K.ball(rr * 0.9, n(12, 7)), (p, nn) => p.map((v, k) => v + nn[k] * 0.14 * rr * ns(p[0] * 5, p[1] * 5, p[2] * 5))), { p: [x + a, Y + b, z + c] })); for (let k = 0, q = n(62, 24); k < q; k++) { const e = 1 - 2 * (k + 0.5) / q, th = k * 2.39996, f = Math.sqrt(1 - e * e), dir = [f * Math.cos(th), e, f * Math.sin(th)], p = [a + dir[0] * rr * 0.92, b + dir[1] * rr * 0.92, c + dir[2] * rr * 0.92]; if (lumps.some(([u, v, w, s]) => len(sub(p, [u, v, w])) < s * 0.86)) continue; const tone = K.clamp(0.5 + dir[1] * 0.35 + (p[1] / h - 0.65) * 0.8 + rnd.range(-0.18, 0.18)); leaves.push({ m: mat4({ p: [x + p[0], Y + p[1], z + p[2]], y: dir.map((v) => v + rnd.range(-0.75, 0.75)), up: dir, s: rnd.range(0.9, 1.5) }), color: new THREE.Color('#2f6236').lerp(new THREE.Color('#93b957'), tone) }); } }
  });
  m.part('Trees', { zh: '盆栽樹', step: 'detail', tech: '起伏球叢＋葉片陣列', explode: down }, K.instances(planter, stone, pots), K.instances(xf(K.cyl(0.5, 0.03, { seg: 8 }), { p: [0, 0.42, 0] }), mat.paint('#4a3526', { roughness: 0.95 }), pots), mesh(merge(...trunks), mat.paint('#6d4c31', { roughness: 0.85 })), mesh(merge(...cores), mat.paint('#3f7440', { roughness: 0.9 })), K.instances(leaf, mat.paint('#ffffff', { roughness: 0.75, side: THREE.DoubleSide }), leaves));

  // ---------------------------------------------------------------- moving it
  // one function poses everything that turns, for any wheel angle: the ride, the hand control and the door all go through it
  const PERIOD = 24, STEP = TAU / N, TYRE_TURNS = Math.round(ro / DR.r), wheelAngle = () => -turning[0].rotation.z;
  function turnTo(turn, sway = 0) {
    for (const g of turning) g.rotation.z = -turn; for (const { g } of tyres) g.rotation.z = turn * TYRE_TURNS;
    for (const { k, p } of hung) { p.position.set(...place(k, turn)); p.rotation.z = 0.035 * sway * Math.sin(turn * 3 + k * 1.7); }
  }
  turnTo(0); // level at rest, gondola 1 at the platform
  // lamps remember nothing: every motion and control calls lights() with the switch and the ride it can see, so a stop or an export never leaves them half lit
  const lamps = [[bulb, 2.2], ...chase.map((x) => [x, 2.2]), [opal, 1.0], [indoor, 0.42], [canvasCream, 0.16], ...fabric.map((x) => [x, 0.3])], ride = { angle: 0, beat: 0 };
  function lights({ Lights: off = 0, Next: next = 0 } = {}) {
    const on = 1 - 0.985 * off, riding = ride.angle > 0 && Math.abs(Math.sin((wheelAngle() - next * STEP - ride.angle) / 2)) < 1e-6;
    for (const [x, k] of lamps) x.emissiveIntensity = k * on; spill.opacity = 1 - off; if (riding) chase.forEach((x, j) => { x.emissiveIntensity *= 0.25 + 0.75 * (0.5 + 0.5 * Math.cos((ride.beat - j / 3) * TAU)) ** 1.5; });
  }
  m.motion('Ride', { zh: '轉動', period: PERIOD, trigger: ['DriveUnits', 'DriveStands'], sounds: [{ t: 0, kind: 'whirr', f: 90, gain: 0.25 }], hint: '一圈 24 秒，吊艙靠自己的重量保持水平' }, (t) => { ride.angle = t < PERIOD ? t / PERIOD * TAU : 0; ride.beat = t % 1.2 / 1.2; turnTo(ride.angle, 1); lights(); });
  m.control('Lights', { zh: '燈光', part: ['LightSwitch', 'WheelLights', 'NameBoard', 'Lamps'], kind: 'toggle', time: 0.35, sound: 'click', names: ['關燈', '開燈'] }, (v, values) => { lever.rotation.x = (35 + 100 * v) * RAD; lights({ ...values, Lights: v }); });
  m.control('Next', { zh: '下一艙', part: 'ControlCabin', kind: 'step', time: 1.8, when: (v) => !v.Door, why: '先把艙門關好，輪子才會動', sound: 'whirr', sound2: 'clack', names: ['下一艙'], hint: '控制室每按一次轉 1/16 圈，停在下一艙' }, (v, values) => { turnTo(wheelAngle() + v * STEP); lights({ ...values, Next: v }); });
  // the door only answers when a gondola stands at the platform; it belongs to whichever gondola that is
  const parked = () => { const a = wheelAngle() / STEP, k = Math.round(a); return Math.abs(a - k) < 0.04 ? ((k % N) + N) % N : -1; };
  m.control('Door', { zh: '艙門', part: 'Doors', kind: 'toggle', time: 0.9, when: () => parked() >= 0, why: '吊艙要停在平台才能開門', sound: 'click', sound2: 'clack', names: ['開門', '關門'], hint: '只有停在平台的那一艙打得開' }, (v, values) => { lights(values); const k = parked(); doors.forEach((d, i) => { d.rotation.y = i === k ? -K.smooth(0, 1, v) * 1.75 : 0; }); });
  return m;

  // ---------------------------------------------------------------- shapes used more than once
  /**
   * Striped tent roof over any plan. plan(v): the eave, v in 0..1 round it; profile: [[k, y], …] from the top to the eave, k = scale of the plan (or a radius when the plan has radius 1).
   * Returns the even and the odd gores (two materials) and the trim: piping along the scalloped edge and over the ribs. Used for the gondolas, the booth and the cabin.
   */
  function tent({ plan: eaveAt, profile, gores: count, drop, sag, nu, nv, shift = 0.5, ribEvery = 1 }) {
    const line = K.spline(profile), end = profile[profile.length - 1], V0 = (i, w) => (i + w - shift + count) / count, roofAt = (i, u, w) => { const [k, yy] = line(u), [x, z] = eaveAt(V0(i, w) % 1); return [x * k, yy - sag * 4 * w * (1 - w) * u * (1 - u * 0.5), z * k]; }, hemAt = (i, w, u = 1) => { const [x, z] = eaveAt(V0(i, w) % 1), k = end[0] * (1 + 0.025 * u); return [x * k, end[1] - sag * 2 * w * (1 - w) - u * (0.06 + (drop - 0.06) * 4 * w * (1 - w)), z * k]; };
    const gore = (i) => merge(K.grid(range(nu, (a) => range(nv, (b) => roofAt(i, a / (nu - 1), b / (nv - 1)))), { flip: true }), K.grid(range(3, (a) => range(nv, (b) => hemAt(i, b / (nv - 1), a / 2))), { flip: true }));
    const all = range(count), hem2 = all.flatMap((i) => range(nv - 1, (b) => hemAt(i, b / (nv - 1))));
    return { even: merge(...all.filter((i) => i % 2 === 0).map(gore)), odd: merge(...all.filter((i) => i % 2).map(gore)), trim: merge(K.sweep(hem2, { r: 0.018, closed: true, raw: true, ring: 3 }), ...all.filter((i) => i % ribEvery === 0).map((i) => K.sweep(range(nu, (a) => roofAt(i, a / (nu - 1), 0).map((v, k) => (k === 1 ? v + 0.008 : v))), { r: 0.017, raw: true, ring: 3, caps: false }))) };
  }
}

/** Flat-shaded triangles, seen from both sides of the wheel: turned so that they face away from z = 0. */
function facets(list) {
  const pos = list.flatMap(([a, b, c]) => { const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); return (nz > 0) === (a[2] > 0) ? [a, b, c] : [a, c, b]; }).flat(), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); g.setIndex(range(pos.length / 3)); return g;
}
/** Convex hull of [x, y] points, counter-clockwise. */
function convex(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), run = (list) => { const h = []; for (const q of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 1e-9) h.pop(); h.push(q); } h.pop(); return h; };
  return [...run(p), ...run(p.slice().reverse())];
}
