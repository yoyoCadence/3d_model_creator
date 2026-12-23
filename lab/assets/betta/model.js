// 鬥魚: lofted body, scales laid on it, pleated fins with branching rays, all bent by small grids of bones. Shapes come from sheet.js.
import * as K from '../../kit/index.js';
import sheet, { D, place, skin, girth, lattice, rays, finFlat, fin, gill, leaf, stem, rodLine, stoneRim } from './sheet.js';
const { THREE, mat, mesh, group, at, merge, lerp, clamp, smooth, range, TAU, RAD } = K;
const col = (h) => new THREE.Color(h), blend = (stops, x) => { let i = 0; while (i < stops.length - 2 && x > stops[i + 1][0]) i++; const [a, b] = [stops[i], stops[i + 1]]; return a[1].clone().lerp(b[1], clamp((x - a[0]) / (b[0] - a[0]))); };
const ramp = (...s) => s.map(([x, h]) => [x, col(h)]);

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), F = D.fins, speck = K.noise(77);

  // ---------------------------------------------------------------- 1. rough masses
  m.block(K.loft(range(10, (i) => range(16, (j) => place(skin(i * 5.4, TAU * j / 16)))), { n: 10, linear: true }), ...['tail', 'dorsal', 'anal'].map((k) => K.shell((u, v) => finFlat(F[k], u, v), 8, 16, 0.8)), K.mould(stoneRim(1, 24), [[0, 0], [0, D.stone.h]]), K.sweep(rodLine, { r: D.rod.r, seg: 8, ring: 6 }));

  // ---------------------------------------------------------------- 2. bones
  // One layout of bones, one copy of it per mesh: each part keeps its own skeleton so the exploded view can pull it away.
  // Bones hang side by side from one root and are placed directly on the moving surface, instead of chained joint by joint.
  function rig(points, weigh) {
    const copies = [], root = new THREE.Vector3();
    return { points, copies, bind(geometry, material, name) {
      const base = new THREE.Bone(), bones = points.map((p, i) => { const b = new THREE.Bone(); b.position.set(...p); b.name = `${name}_${i}`; base.add(b); return b; }), N = geometry.attributes.position.count, si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), uv = geometry.attributes.uv; base.name = `${name}_root`; base.position.copy(root);
      for (let i = 0; i < N; i++) weigh(uv.getX(i), uv.getY(i)).forEach(([b, w], k) => { si[i * 4 + k] = b + 1; sw[i * 4 + k] = w; });
      geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      const o = new THREE.SkinnedMesh(geometry, material); o.name = name; o.add(base); o.updateMatrixWorld(true); o.bind(new THREE.Skeleton([base, ...bones])); o.frustumCulled = false; copies.push(bones); return o;
    } };
  }
  // body: a row of bones along the spine. The geometry stores q (station) in uv.y
  const spineQ = [-3, 9, 17, 22, 27, 32, 37, 42, 47, 55];
  const spine = rig(spineQ.map((q) => place([0, 0, q])), (_, q) => { let i = 0; while (i < spineQ.length - 2 && q > spineQ[i + 1]) i++; const w = clamp((q - spineQ[i]) / (spineQ[i + 1] - spineQ[i])); return [[i, 1 - w], [i + 1, w]]; });
  // fin: a grid of bones, rows from root to edge; uv = (across, outward), four weights per vertex
  function finRig(f, side, nu, nv) {
    const r = rig(range(nu * nv, (k) => finFlat(f, Math.floor(k / nv) / (nu - 1), (k % nv) / (nv - 1), 0, side)), (v, u) => { const x = clamp(u) * (nu - 1), y = clamp(v) * (nv - 1), i = Math.min(nu - 2, Math.floor(x)), j = Math.min(nv - 2, Math.floor(y)), a = x - i, b = y - j; return [[i * nv + j, (1 - a) * (1 - b)], [i * nv + j + 1, (1 - a) * b], [(i + 1) * nv + j, a * (1 - b)], [(i + 1) * nv + j + 1, a * b]]; });
    return Object.assign(r, { f, side, nu, nv });
  }

  // ---------------------------------------------------------------- 3. fins
  // rays cut by a line at u, in order across the fin; a gap between twins bulges the other way from the gap outside them
  const row = (f) => { const all = rays(f); return (u) => { const q = clamp(u, 0, 0.9999), list = all.filter((t) => t.from <= q && q < t.to).map((t) => ({ v: t.v(q), t })).sort((a, b) => a.v - b.v); return list; }; };
  const forkOf = (a, b) => { if (a.ray !== b.ray) return 0; let i = 0; while (i < a.id.length && a.id[i] === b.id[i]) i++; return i + 1; };
  /** Between which two rays v lies, how far across (0..1), the gap's width and which way it bulges. */
  function between(list, v) {
    let lo = 0, hi = list.length; while (lo < hi) { const k = (lo + hi) >> 1; if (list[k].v < v) lo = k + 1; else hi = k; }
    const a = list[lo - 1], b = list[lo]; if (!a || !b) { const e = a ?? b, d = Math.abs(v - e.v); return { d: 0.5 + 0.5 * clamp(d * list.length), near: d, gap: 1 / list.length, sign: 0 }; }
    const gap = b.v - a.v, x = (v - a.v) / gap; return { d: x, near: Math.min(x, 1 - x) * gap, gap, sign: forkOf(a.t, b.t) % 2 ? -1 : 1 };
  }
  const NIGHTROOT = ramp([0, '#1c1c78'], [0.14, '#46178c'], [0.34, '#a00c62'], [0.55, '#c60c3c'], [0.8, '#dc1230'], [0.92, '#ee3a44'], [0.97, '#ff9a98'], [1, '#fff0ee']), GLOW = ramp([0, '#120a3c'], [0.2, '#3a0a5a'], [0.45, '#a00a3c'], [0.75, '#f51e2c'], [0.94, '#ff3a3c'], [1, '#ffa8a0']), BLUE = col('#1b7ff0'), WINE = col('#5c0423'), MIST = col('#b9a8f0');
  /** Colour with see-through in alpha, and the light that comes through the skin, painted on (across, outward). */
  function finMaps(f, { w = 1024, h = 1024, clear = 0, blue = 1 } = {}) {
    const at = row(f), a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = b.width = w; a.height = b.height = h; const ga = a.getContext('2d'), gb = b.getContext('2d'), A = ga.createImageData(w, h), B = gb.createImageData(w, h), sd = f.fold.seed, c = new THREE.Color(), e = new THREE.Color();
    for (let y = 0; y < h; y++) {
      const u = 1 - (y + 0.5) / h, list = at(u);
      for (let x = 0; x < w; x++) {
        const v = (x + 0.5) / w, { near, gap } = between(list, v), line = Math.exp(-((near * w / 1.7) ** 2)), side = Math.exp(-near / gap * 7), cloud = speck.fbm(v * f.rays * 1.3, u * 3, sd, 3), streak = speck(v * f.rays * 9, u * 5, sd + 4), k = (y * w + x) * 4;
        const uu = u + 0.05 * cloud + 0.03 * speck(v * f.rays * 0.5, 0, sd); c.copy(blend(NIGHTROOT, uu)); e.copy(blend(GLOW, uu));
        const shine = blue * smooth(0.72, 0.1, u + 0.35 * cloud) * (0.25 + 0.75 * side) * (0.75 + 0.5 * streak); c.lerp(BLUE, clamp(shine * 0.85)); c.lerp(WINE, clamp(line * 0.2 * smooth(0.3, 0.6, u) + side * 0.22 * smooth(0.25, 0.5, u))); c.multiplyScalar(1 + 0.16 * streak + 0.2 * cloud);
        if (clear) c.lerp(MIST, clear * smooth(0, 0.35, u));
        const through = (1 - 0.75 * line) * (0.55 + 0.45 * (1 - side)) * smooth(0.1, 0.75, u) * (1 - 0.35 * shine) * (0.85 + 0.35 * cloud);
        const alpha = clamp(lerp(0.99, 0.74, smooth(0.12, 0.95, u)) + 0.3 * line + 0.08 * side) * (1 - 0.82 * clear);
        c.convertLinearToSRGB(); e.multiplyScalar(through).convertLinearToSRGB(); A.data.set([c.r * 255, c.g * 255, c.b * 255, alpha * 255], k); B.data.set([e.r * 255, e.g * 255, e.b * 255, 255], k);
      }
    }
    ga.putImageData(A, 0, 0); gb.putImageData(B, 0, 0); return { map: K.texture(a, { color: true, wrap: false }), emissiveMap: K.texture(b, { color: true, wrap: false }) };
  }
  const skinMat = (maps, o = {}) => new THREE.MeshPhysicalMaterial({ ...maps, emissive: '#ffffff', emissiveIntensity: 0.5, roughness: 0.5, specularIntensity: 0.55, iridescence: 0.3, iridescenceIOR: 1.6, iridescenceThicknessRange: [200, 380], transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o });
  const rayMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, metalness: 0.1, roughness: 0.4, emissive: '#4a0a14', iridescence: 0.5, iridescenceIOR: 1.7, clearcoat: 0.4 });
  const RAYS = ramp([0, '#1c5fd8'], [0.25, '#3a3fc4'], [0.45, '#b01a78'], [0.65, '#dc1c42'], [0.88, '#ff7078'], [1, '#ffe0dc']);

  /** Skin between the rays: the folded surface, then every gap bellied out a little so the rays read as ribs. */
  function membrane(f, side, nu, nv) {
    const at = row(f), rows = range(nu, (i) => at(i / (nu - 1))), g = K.surface((u, v) => fin(f, u, v, side), nu, nv, { uv: (u, v) => [v, u] }), T = g.attributes, width = f.pair ? 8 : 60;
    for (let i = 0; i < T.position.count; i++) { const v = T.uv.getX(i), u = T.uv.getY(i), { d, gap, sign } = between(rows[Math.round(u * (nu - 1))], v), sag = sign * Math.sin(Math.PI * clamp(d)) * Math.min(0.42, gap * width * 0.32 * (0.35 + 0.65 * u)); T.position.setXYZ(i, T.position.getX(i) + T.normal.getX(i) * sag, T.position.getY(i) + T.normal.getY(i) * sag, T.position.getZ(i) + T.normal.getZ(i) * sag); }
    return K.smoothNormals(g);
  }
  /** Rays: a tapering rib along every twig of the tree, lying in the skin and proud of it on both sides. */
  function ribs(f, side, r0, seg) {
    const V = (p) => new THREE.Vector3(...p), e = 0.004, parts = rays(f).map((t) => {
      const N = Math.max(3, Math.ceil((t.to - t.from) * seg)), end = t.to === 1 ? 1.006 : t.to + 0.004, us = range(N + 1, (i) => lerp(t.from, end, i / N));
      const g = K.grid(us.map((u) => { const v = t.v(Math.min(u, t.to)), p = V(fin(f, u, v, side)), S = V(fin(f, u, Math.min(1, v + e), side)).sub(V(fin(f, u, Math.max(0, v - e), side))).normalize(), L = V(fin(f, u + 0.01, v, side)).sub(V(fin(f, Math.max(0, u - 0.01), v, side))), H = L.cross(S).normalize(), r = r0 * (1 - 0.8 * u ** 0.8) * 0.88 ** t.level; return range(5, (k) => { const a = TAU * k / 5; return p.clone().addScaledVector(S, r * 0.85 * Math.cos(a)).addScaledVector(H, r * 1.25 * Math.sin(a)).toArray(); }); }), { closeV: true });
      const uv = g.attributes.uv; for (let i = 0; i <= N; i++) for (let k = 0; k < 6; k++) uv.setXY(i * 6 + k, t.v(Math.min(us[i], t.to)), us[i]); return g;
    });
    return K.tint(merge(...parts), (p, q, [, u]) => blend(RAYS, u));
  }
  const quiet = (o) => { o.userData.noShadow = true; return o; }; // the skin already throws the fan's shadow; rays would only draw hairlines on it
  const PULL = { tail: [0, 32, -30], dorsal: [0, 50, -4], anal: [0, 13, -4], pelvic: [0, 12, 24], pectoral: [0, 30, 4] } /* the stone stays put, the fish rises off it */, rigs = {};
  for (const [key, { nu, nv, bones, seg, r, maps, step = 'form', o }] of Object.entries({
    tail: { nu: 40, nv: 410, bones: [5, 11], seg: 30, r: 0.3 }, dorsal: { nu: 34, nv: 200, bones: [4, 6], seg: 26, r: 0.27 }, anal: { nu: 36, nv: 280, bones: [4, 8], seg: 26, r: 0.27 },
    pelvic: { nu: 34, nv: 40, bones: [5, 2], seg: 34, r: 0.24, maps: { w: 256, h: 512 }, step: 'part' }, pectoral: { nu: 18, nv: 110, bones: [3, 4], seg: 16, r: 0.085, maps: { w: 512, h: 256, clear: 0.95, blue: 0.3 }, step: 'part', o: { emissiveIntensity: 0.06, roughness: 0.2, specularIntensity: 1 } },
  })) {
    const f = F[key], Name = key[0].toUpperCase() + key.slice(1), skinM = skinMat(finMaps(f, maps), o);
    for (const side of f.pair ? [1, -1] : [1]) {
      const id = f.pair ? `${Name}${side > 0 ? 'L' : 'R'}` : Name, R = finRig(f, side, ...bones), ex = PULL[key].map((v, i) => (i === 0 && f.pair ? side * 20 : v)), zh = f.pair ? `${side > 0 ? '左' : '右'}${f.zh}` : f.zh; rigs[id] = R;
      m.part(id, { zh, step, tech: '鰭膜：放射狀曲面＋窗簾式皺褶', explode: ex, note: '皺褶從根部的零往外長大，邊緣用「正弦＋兩倍頻率回收」互相疊住' }, R.bind(membrane(f, side, n(nu, 8), n(nv, 16)), skinM, `${id}Skin`));
      m.part(`${id}Rays`, { zh: `${zh}的鰭條`, step: 'detail', tech: '分叉鰭條：每次分叉往兩側散開', explode: ex }, quiet(R.bind(ribs(f, side, r, n(seg, 6)), rayMat, `${id}Ribs`)));
    }
  }

  // ---------------------------------------------------------------- 4. body, head and mouth in one loft
  const E = D.eye, G = D.gill, along = K.table([[0, -2.6], [0.12, 0], [0.2, 1.3], [0.42, 9], [0.6, 18], [0.94, 53], [1, 55.8]]), surf = (q, a, side = 1) => { const p = skin(q, a); return place([p[0] * side, p[1], p[2]]); };
  const body = K.surface((u, v) => surf(along(u), v * TAU), n(110, 30), n(64, 20), { closeV: true, uv: (u, v) => [v, along(u)] });
  const SKIN = ramp([-2.6, '#120208'], [-0.7, '#2c0513'], [-0.2, '#2c2a6e'], [0.8, '#1b2a78'], [1.3, '#0b1030'], [3, '#141c55'], [5.5, '#17348c'], [8.4, '#1a62b0'], [10, '#14307c'], [20, '#101a4c'], [53, '#1c1a70'], [55, '#3436b4']);
  K.tint(body, (p, q, [v, s]) => { const a = v * TAU, c = blend(SKIN, s), low = smooth(0.2, -0.9, Math.sin(a)), gillPit = smooth(8.4, 9.4, s) * smooth(14.2, 12.6, s) * smooth(-0.95, -0.6, Math.sin(a)) * smooth(0.8, 0.6, Math.sin(a)); return c.lerp(col('#2a63c8'), low * 0.35 * smooth(1.2, 3, s)).lerp(col('#7d0a22'), gillPit).multiplyScalar(1 + 0.3 * speck(s * 2.2, Math.cos(a) * 3, Math.sin(a) * 3)); });
  m.part('Body', { zh: '身體與嘴', step: 'form', tech: '放樣：上緣點與下緣點配成一圈', explode: [0, 30, 46], note: '嘴是一個往上斜的環，環往內縮就是口腔，往外鼓就是嘴唇' }, spine.bind(body, new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, metalness: 0.35, roughness: 0.36, iridescence: 0.7, iridescenceIOR: 1.8, iridescenceThicknessRange: [260, 300], clearcoat: 0.7, clearcoatRoughness: 0.2 }), 'BodySkin'));

  const nares = [1, -1].map((s) => { const p = place([s * 1.15, 2.95, 3.3]); return K.xf(K.lathe([[0.3, 0], [0.24, 0.22], [0.15, 0.26], [0.1, 0.1]], { seg: 14 }), { p, r: [35, 0, -28 * s] }); }).map((g) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0, 3.3); return g; });
  m.part('Nostrils', { zh: '鼻孔', step: 'detail', tech: '車削', explode: [0, 30, 46] }, spine.bind(merge(...nares), mat.plastic('#10173f'), 'Nares'));

  // ---------------------------------------------------------------- 5. scales: small domed plates laid on the body, front edge flush, rear edge lifted
  const FLANK = ramp([5, '#1f5ae6'], [12, '#14d2e4'], [22, '#12b8f6'], [32, '#1f86ff'], [43, '#3a66ff'], [49, '#3d55f0'], [55, '#5a48e6']), scaleMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, metalness: 0.6, roughness: 0.26, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [300, 340], clearcoat: 0.5, clearcoatRoughness: 0.18 });
  const BB = [0, 0.3, 0.52, 0.7, 0.85, 0.95, 1, 1], AA = range(5, (i) => i / 2 - 1);
  /** One scale on any surface: at(along, across) -> point, both in units. length runs over the next scale so rows overlap. */
  function plate(at, len, high, lift, colour, q0, dq, flip = false) {
    const g = K.grid(BB.map((b, i) => { const w = high * 0.6 * (b < 0.5 ? 0.9 + 0.2 * b : Math.max(0.12, 1 - ((b - 0.5) / 0.52) ** 2.5) ** 0.5), last = i === BB.length - 1; return AA.map((a) => { const s = 1.85 * len * (b - 0.04 * a * a * b), p = at(s, a * w), h = last ? -0.03 : lift * (b ** 1.2 * 1.1 - 0.12) + high * 0.05 * (1 - a * a) * b; return at(s, a * w, h); }); }), { flip });
    K.tint(g, (p, q, [u, v]) => { const b = BB[Math.round(u * (BB.length - 1))], a = Math.abs(v * 2 - 1); return colour.clone().multiplyScalar(lerp(0.18, 1.6, smooth(0.35, 0.74, b)) * (1 - 0.82 * smooth(0.6, 1, Math.hypot(a * 0.8, smooth(0.5, 1, b))))); });
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0, q0 + dq * BB[Math.floor(i / AA.length)]); return g;
  }
  const lay = (q0, k0, round) => (s, t, h = 0) => { const q = q0 + s, a = k0 + t / round, P = (x, y) => new THREE.Vector3(...surf(Math.min(55.7, x), girth(x, y))), p = P(q, a); if (!h) return p.toArray(); const N = P(q + 0.2, a).sub(P(q - 0.2, a)).cross(P(q, a + 0.012).sub(P(q, a - 0.012))).normalize(); return p.addScaledVector(N, h).toArray(); };
  const dice = K.rng(31), scales = [], every = detail < 0.6 ? 2 : 1;
  lattice.forEach(([q, k, len, high], i) => {
    const a = girth(q, k), y = Math.sin(a), jig = dice(); if (i % every || (q < 13.2 && y > -0.93 && y < 0.74)) return; // the gill cover hides these
    const c = blend(FLANK, q).lerp(col('#101a66'), smooth(0.55, 1, y) * 0.75).lerp(col('#16d3c0'), smooth(-0.1, -0.8, y) * 0.35 * smooth(40, 20, q)).multiplyScalar(0.85 + 0.35 * jig);
    scales.push(plate(lay(q, k, high * D.scales.around), len, high, 0.11 + 0.1 * dice(), c, q, len * 1.85));
  });
  // crown: smaller, flatter scales run forward between the eyes
  for (let q = 5.2, c = 0; q < 10; q += 0.72, c++) for (let i = -4; i <= 4; i++) { const k = 0.25 + (i + (c % 2) / 2) * 0.031; scales.push(plate(lay(q, k, 24 * smooth(-4, 9, q)), 0.72, 0.95, 0.07, blend(FLANK, 5 + q * 0.2).lerp(col('#0d1450'), 0.62).multiplyScalar(0.8 + 0.4 * dice()), q, 1.3)); }
  m.part('Scales', { zh: '鱗片', step: 'detail', tech: '陣列：逐片貼著身體長出來', explode: [0, 30, 0], note: '每片前緣貼平、後緣微翹；沿身體的步距等於片高的八成，所以頭尾自動變小' }, spine.bind(merge(...scales), scaleMat, 'ScalesSkin'));

  // ---------------------------------------------------------------- 6. head parts: rigid groups that follow the neck
  const neck = place([0, 0, 9]), heads = [], hinges = [], shift = (g, p) => g.translate(-p[0], -p[1], -p[2]);
  const headPart = (name, o, ...list) => { const g = m.part(name, { ...o, at: neck }, ...list); heads.push(g); return g; };
  const gillMat = scaleMat.clone(), beardMat = mat.paint('#ffffff', { vertexColors: true, roughness: 0.4, side: THREE.DoubleSide, clearcoat: 0.4, emissive: '#200008', emissiveIntensity: 0.5 });
  for (const side of [1, -1]) {
    const hinge = place([side * 3.5, 0, G.q0]), L = side > 0 ? 'L' : 'R', zh = side > 0 ? '左' : '右', V = (p) => new THREE.Vector3(...p);
    const plateG = K.shell((u, v) => gill(u, v, side), n(26, 8), n(34, 10), 0.28, { flip: side < 0 });
    K.tint(plateG, (p, q, [u, v]) => blend(ramp([0, '#17439c'], [0.3, '#1450b8'], [0.62, '#13b9cf'], [0.9, '#1a6fe0'], [1, '#0c1546']), u).multiplyScalar(0.9 + 0.35 * speck(u * 6, v * 7, 3)));
    // the cheek and the gill cover carry small scales too
    const small = []; for (let r = 0; r < 5; r++) for (let i = 0; i < 8; i++) { const u0 = 0.16 + r * 0.155, v0 = 0.13 + (i + (r % 2) / 2) * 0.098; if (v0 > 0.93) continue; const on = (s, t, h = 0) => { const u = clamp(u0 + s / 6), v = clamp(v0 + t / 9.5), p = V(gill(u, v, side)); if (!h) return p.toArray(); const N = V(gill(clamp(u + 0.02), v, side)).sub(V(gill(clamp(u - 0.02), v, side))).cross(V(gill(u, clamp(v + 0.02), side)).sub(V(gill(u, clamp(v - 0.02), side)))).normalize(); return p.addScaledVector(N, side * (h + 0.02)).toArray(); }; const g = plate(on, 0.86, 1.02, 0.1, blend(ramp([0.38, '#1c49b8'], [0.62, '#17b4d6'], [0.85, '#1fd6cc'], [1.05, '#2a8cf2']), u0 + 0.25).multiplyScalar(0.9 + 0.3 * dice()), 0, 0, side < 0); small.push(g); }
    const beard = K.surface((u, v) => { const p = gill(0.35 + 0.65 * u, v, side, 1.17, 0.04), w = 0.2 * u * Math.sin(v * TAU * 6.5 + 0.8 * Math.sin(v * 9)); return [p[0] + side * w, p[1], p[2] + w * 0.5]; }, n(14, 6), n(80, 24), {});
    K.tint(beard, (p, q, [u, v]) => blend(ramp([0, '#16020a'], [0.6, '#3a0416'], [0.9, '#6e0822'], [1, '#c02a40']), u).multiplyScalar(0.8 + 0.3 * Math.sin(v * TAU * 6.5 + 0.8 * Math.sin(v * 9))));
    const swing = group(...[mesh(plateG, gillMat), mesh(merge(...small), scaleMat), mesh(beard, beardMat)].map((o) => { shift(o.geometry, hinge); return o; })); swing.name = `Hinge${L}`; swing.position.set(...hinge.map((v, i) => v - neck[i])); hinges.push([swing, side]);
    headPart(`Gill${L}`, { zh: `${zh}鰓蓋`, step: 'part', tech: '貼著頭部的帶厚曲面，繞前緣張開', explode: [side * 13, 30, 46], note: '下面露出的紅膜是鬥魚示威時的「鬍子」' }, swing);
    // eye: dark ball, dished iris, clear cornea, soft lid around it
    const c = place([side * 2.35, E.y, E.s]), look = K.aim([side, 0.12, 0.2]), R = E.r, seg = n(40, 16);
    const iris = K.lathe([[1.45, 0.86], [1.28, 1.0], [1.1, 1.02], [0.98, 0.93]].map(([r, y]) => [r * R / 1.8, y * R / 1.8]), { seg, crease: 90 }); K.tint(iris, (p) => { const r = Math.hypot(p[0], p[2]) / R * 1.8, a = Math.atan2(p[2], p[0]); return blend(ramp([0.98, '#fff0b0'], [1.1, '#f0b63a'], [1.3, '#9a5a18'], [1.45, '#1a2a6a']), r).multiplyScalar(0.8 + 0.4 * speck(a * 5, r * 2, 6)); });
    const eye = group(mesh(K.xf(K.ball(R * 0.92, seg), { s: [1, 0.55, 1] }), mat.plastic('#0a0d22', { clearcoat: 1, roughness: 0.2 })), mesh(iris, new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.3 })), mesh(K.lathe([[1.02 * R / 1.8, 0.93 * R / 1.8], [0, 0.93 * R / 1.8]], { seg }), new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: 1, specularIntensity: 0 })),
      mesh(K.lathe(range(10, (i) => { const a = i / 9 * 1.12; return [1.62 * R / 1.8 * Math.sin(1.12 - a), 0.42 + 1.18 * R / 1.8 * Math.cos(1.12 - a) - 0.18]; }), { seg, crease: 90 }), mat.pane('#05070c', { opacity: 0.2, roughness: 0.02, clearcoat: 1, envMapIntensity: 2.4, side: THREE.FrontSide })),
      mesh(K.lathe([[2.0, 0.1], [1.95, 0.5], [1.78, 0.82], [1.6, 0.98], [1.42, 0.92]].map(([r, y]) => [r * R / 1.8, y * R / 1.8]), { seg, crease: 90 }), mat.plastic('#141d58', { roughness: 0.32, metalness: 0.4, clearcoat: 0.8 })));
    eye.quaternion.copy(look); eye.position.set(...c.map((v, i) => v - neck[i])); headPart(`Eye${L}`, { zh: `${zh}眼`, step: 'part', tech: '車削：凹盤虹膜＋透明角膜', explode: [side * 9, 35, 55] }, eye);
  }

  // ---------------------------------------------------------------- 7. stand: split stone, clear rod, water plant
  const S = D.stone, rock = K.noise(19), rim = stoneRim(1, n(150, 40));
  const slab = K.mould(rim, [[-1.6, 0], [-0.7, 0.4], [-0.2, 1.4], [0, 2.6], [0.05, 3.8], [-0.05, S.h - 1.5], [-0.35, S.h - 1.1]], { crease: 90, cap: 'bottom' });
  K.warp(slab, (p) => { const [x, y, z] = p, f = smooth(0, 1, y) * smooth(S.h - 1.05, S.h - 2, y), d = f * (rock.fbm(x * 0.22, y * 0.3, z * 0.22, 4) * 2.6 + 0.6 * Math.abs(rock(x * 0.5, y * 0.9, z * 0.5))), l = Math.hypot(x, z - S.z) || 1; return [x - x / l * d, y, z - (z - S.z) / l * d]; }, 24);
  const top = K.mould(rim, [[-0.35, S.h - 1.1], [-0.5, S.h - 0.4], [-0.75, S.h - 0.12], [-1.2, S.h]], { crease: 50, cap: 'top' });
  const grain = K.texture(K.pixels(512, 512, (u, v) => { const a = speck.fbm(u * 9, v * 9, 2, 4, 9), b = speck(u * 60, v * 60, 5, 60) > 0.52 ? 0.14 : 0, vein = Math.exp(-Math.abs(speck(u * 3, v * 3, 9, 3) + 0.4 * a) * 26) * 0.1; const k = 0.075 + 0.05 * a + b * 0.6 + vein; return [k * 0.94, k, k * 1.08]; }), { color: true, repeat: [1, 1] });
  m.part('Stone', { zh: '黑石座', step: 'part', tech: '線腳＋雜訊：上面磨亮，側面劈開', explode: [0, 0, 0] }, mesh(K.boxUV(slab, 30), mat.paint('#ffffff', { map: grain, roughness: 0.88, normalMap: K.bump('rough', { strength: 1.4, repeat: [2, 2] }, 5, 10) })), mesh(K.boxUV(top, 30), mat.lacquer('#ffffff', { map: grain, roughness: 0.5, specularIntensity: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.35 })));
  const ferrule = K.lathe([[0, 0], [1.9, 0], [1.9, 0.35], [1.5, 0.6], [1.15, 0.9], [1.1, 2.1], [0.8, 2.3], [0, 2.3]], { seg: n(28, 12) }), tipQ = K.aim([0, 1, 2].map((k) => rodLine[3][k] - rodLine[2][k]));
  m.part('Rod', { zh: '透明支桿', step: 'part', tech: '掃掠', explode: [-14, 6, 6] }, mesh(K.sweep(rodLine, { r: D.rod.r, seg: n(40, 10), ring: n(16, 8) }), mat.glass('#eafaff', { thickness: 1.2, ior: 1.46, roughness: 0.02 })), at(mesh(ferrule, mat.brass({ roughness: 0.3 })), [D.rod.foot[0], S.h, D.rod.foot[2]]));
  const leafMat = mat.leather('#ffffff', { vertexColors: true, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25, side: THREE.DoubleSide }), blades = [], veins = [], stems = [];
  for (const L of D.leaves) {
    const g = K.shell((u, v) => leaf(L, u, v), n(30, 8), n(18, 6), 0.22); K.tint(g, (p, q, [u, v]) => { const mid = Math.abs(2 * v - 1); return blend(ramp([0, '#86b866'], [0.08, '#3c8a4c'], [1, '#1f5c36']), mid).lerp(col('#7fae5a'), smooth(0.75, 1, u) * 0.35).multiplyScalar(0.9 + 0.5 * speck(p[0] * 0.5, p[1] * 0.5, p[2] * 0.5)); }); blades.push(g);
    veins.push(K.sweep(range(14, (i) => { const p = leaf(L, i / 13 * 0.97, 0.5); return [p[0], p[1] + 0.08, p[2]]; }), { r: (t) => 0.26 - 0.2 * t, seg: 24, ring: 5 }));
    for (const u of [0.12, 0.24, 0.36, 0.48, 0.6, 0.72]) for (const k of [-1, 1]) veins.push(K.sweep(range(6, (i) => { const t = i / 5, p = leaf(L, u + 0.17 * t ** 1.4, 0.5 + k * 0.45 * t); return [p[0], p[1] + 0.04, p[2]]; }), { r: (t) => 0.1 - 0.07 * t, seg: 8, ring: 4 }));
    stems.push(K.sweep(stem(L), { r: (t) => 0.52 - 0.16 * t, seg: n(18, 6), ring: 8 }));
  }
  const [fx, fz] = [3, 28], root = K.sweep([[fx - 5, S.h + 0.2, fz - 3.5], [fx - 1, S.h + 0.75, fz - 0.6], [fx + 2.5, S.h + 0.7, fz], [fx + 6, S.h + 0.3, fz - 5]], { r: (t) => 1.05 - 0.35 * Math.abs(2 * t - 1), seg: n(30, 10), ring: 9 });
  m.part('Leaves', { zh: '水榕', step: 'part', tech: '帶厚度的葉面＋葉脈', explode: [4, 5, 24] }, mesh(merge(...blades), leafMat), mesh(merge(...veins), mat.paint('#a8cf86', { roughness: 0.5 })), mesh(merge(...stems, root), mat.leather('#3f7040', { roughness: 0.5 })));

  // ---------------------------------------------------------------- 8. motion: one field pushes everything sideways, fins add a wave that runs outward
  const T = 3.6;
  /** Sideways push at a distance s behind the lips: the head turns about the rod, the wave grows and lags towards the tail. */
  const sway = (s, w) => { const z = (s - D.pose.pivot) / 31; return z < 0 ? -0.9 * z * Math.sin(w + 0.5) * 0.9 : 2.5 * z ** 1.5 / (1 + 0.22 * z * z) * Math.sin(w - 1.9 * z) - 0.81 * z * Math.exp(-3 * z) * Math.sin(w + 0.5); };
  const turn = (s, w) => -(sway(s + 0.5, w) - sway(s - 0.5, w)), sOf = (p) => D.pose.pivot - (p[2] - D.pose.z);
  const STYLE = { tail: { a: 5, lag: 2.6, fan: 0.17, wide: 3.4 }, dorsal: { a: 3.2, lag: 2.3, fan: 0.16, wide: 2.4 }, anal: { a: 3.8, lag: 2.4, fan: 0.13, wide: 3 }, pelvic: { a: 4, lag: 2, fan: 0, wide: 1 }, pectoral: { a: 2.6, lag: 1.2, fan: 0.12, wide: 1, beat: 3 } };
  const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), M4 = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  const basis = (P, u, v, out) => { const d = (a, b, t) => t.set(...a).sub(X.set(...b)), a = P(Math.min(1, u + 0.03), v), b = P(Math.max(0, u - 0.03), v), c = P(u, Math.min(1, v + 0.03)), e = P(u, Math.max(0, v - 0.03)); d(a, b, Y).normalize(); d(c, e, Z).addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z); return out.setFromRotationMatrix(M4.makeBasis(X, Y, Z)); };
  const rest = Object.values(rigs).map((r) => { const P = (u, v) => finFlat(r.f, u, v, 0, r.side); return range(r.nu * r.nv, (k) => basis(P, Math.floor(k / r.nv) / (r.nu - 1), (k % r.nv) / (r.nv - 1), new THREE.Quaternion()).invert()); });
  m.motion('Swim', { zh: '擺鰭', period: T }, (t) => {
    const w = t / T * TAU;
    spineQ.forEach((q, i) => { const [x, y, z] = spine.points[i]; for (const c of spine.copies) { c[i].position.set(x + sway(q, w), y, z); c[i].rotation.set(0, turn(q, w), 0); } });
    Object.entries(rigs).forEach(([id, r], j) => {
      const f = r.f, S = STYLE[Object.keys(F).find((k) => F[k] === f)], b = w * (S.beat ?? 1), ph = r.side < 0 ? 0.6 : 0, open = 1 - S.fan * (0.5 - 0.5 * Math.cos(b + 0.4));
      const P = (u, v) => { const o = S.a * u ** 1.4 * Math.sin(b - S.lag * u + S.wide * v + ph) + 0.3 * S.a * u ** 2.2 * Math.sin(2 * b - 4.5 * u + 9 * v + ph), p = finFlat(f, u, v, o, r.side, open), s = f.pair ? f.at[2] : sOf(p); return [p[0] + sway(s, w), p[1], p[2]]; };
      for (let k = 0; k < r.nu * r.nv; k++) { const u = Math.floor(k / r.nv) / (r.nu - 1), v = (k % r.nv) / (r.nv - 1), p = P(u, v); basis(P, u, v, q0).multiply(rest[j][k]); const deep = 1 + 0.22 * u * Math.sin(b - 3 * u + 5 * v); for (const c of r.copies) { c[k].position.set(...p); c[k].quaternion.copy(q0); c[k].scale.set(deep, 1, 1); } }
    });
    for (const h of heads) { h.position.set(neck[0] + sway(9, w), neck[1], neck[2]); h.rotation.y = turn(9, w); }
    for (const [h, side] of hinges) h.rotation.y = side * RAD * (5 * Math.sin(w) - 7 * (0.5 - 0.5 * Math.cos(2 * w)));
  });
  // the fins are see-through, and the kit gives no shadow to see-through things; here the shadow of the fan is worth having
  const done = m.finish.bind(m); m.finish = () => { done(); m.root.traverse((o) => { if (o.name.endsWith('Skin') && o.isMesh) o.castShadow = true;
    if (o.userData.mat) Object.defineProperty(o.userData, 'mat', { value: o.userData.mat, enumerable: false, writable: true, configurable: true }); // else the GLB exporter writes every material and texture into the node's extras as text
  }); return m; };
  return m;
}
