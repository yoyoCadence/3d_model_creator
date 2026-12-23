// 獨角仙: one closed skin (sheet.js: D.body) cut into plates; horns, head and tibiae are distance fields; legs follow their hips by two-bone IK.
// Body parts are built in the BODY frame, then baked into the world with BODY (8 degrees nose up).
import * as K from '../../kit/index.js';
import sheet, { D, world, skin, barkAt, barkY, wingOutline, wingVeins } from './sheet.js';
import { plate, pits, bristles, tube, carve } from './plates.js';
const { THREE, mat, mesh, merge, range, lerp, clamp, smooth, RAD, TAU } = K;

const vec = (p) => new THREE.Vector3(...p), mix = (a, b, t) => a.map((v, k) => lerp(v, b[k], t)), sub = (a, b) => a.map((v, k) => v - b[k]), len = (a) => Math.hypot(...a);
const BODY = new THREE.Matrix4().makeTranslation(0, D.y, 0).multiply(new THREE.Matrix4().makeRotationX(-D.pitch * RAD)), PITCH = new THREE.Quaternion().setFromAxisAngle(vec([1, 0, 0]), -D.pitch * RAD);
/** Geometry from the body frame into the world, relative to a world pivot. */
const bake = (g, pivot = [0, 0, 0]) => g.applyMatrix4(BODY).translate(-pivot[0], -pivot[1], -pivot[2]);
const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
const mirror = (P) => P.map(([x, ...r]) => [-x, ...r]);

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), cell = (c) => c / Math.sqrt(detail);
  const N1 = K.noise(7), N2 = K.noise(23), sides = [1, -1], LR = (s) => (s > 0 ? 'L' : 'R');

  // ---------------------------------------------------------------- materials: clear coat over a dark, uneven body
  const shellMat = (o) => mat.lacquer('#ffffff', { vertexColors: true, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.15, iridescence: 0.22, iridescenceIOR: 1.45, iridescenceThicknessRange: [180, 420], ...o });
  const P1 = pits({ size: 1024, cells: 24, r: 0.17, strength: 0.8, seed: 4 }), P2 = pits({ size: 1024, cells: 26, r: 0.22, strength: 1.1, seed: 9 }), P3 = pits({ cells: 10, r: 0.3, strength: 1.8, seed: 12, size: 256, grain: 0.14 });
  const elytraMat = shellMat({ normalMap: P1, normalScale: new THREE.Vector2(0.55, 0.55), clearcoatNormalMap: P1, clearcoatNormalScale: new THREE.Vector2(0.22, 0.22) });
  const pronotumMat = shellMat({ normalMap: P2, normalScale: new THREE.Vector2(0.6, 0.6), clearcoatNormalMap: P2, clearcoatNormalScale: new THREE.Vector2(0.24, 0.24), clearcoatRoughness: 0.17 });
  const hornMat = shellMat({ clearcoatRoughness: 0.2, roughness: 0.48 }), legMat = shellMat({ normalMap: P3, normalScale: new THREE.Vector2(0.5, 0.5), iridescence: 0.08, roughness: 0.46, clearcoatRoughness: 0.22, clearcoat: 0.85 });
  const lining = mat.leather('#7a4120', { roughness: 0.5, clearcoat: 0.4 }), soft = mat.leather('#ffffff', { vertexColors: true, roughness: 0.62, clearcoat: 0.3 }), hair = mat.paint('#ffffff', { roughness: 0.55 });
  const eyeMat = mat.lacquer('#0b0b10', { roughness: 0.3, clearcoatRoughness: 0.05, normalMap: pits({ cells: 26, hex: true, strength: 1.2, grain: 0, seed: 2 }), normalScale: new THREE.Vector2(0.6, 0.6), iridescence: 0.6, iridescenceIOR: 1.6 });
  const amber = mat.leather('#5e2611', { roughness: 0.4, clearcoat: 0.8 }), vein = mat.leather('#5f2f12', { roughness: 0.5 });
  const membrane = mat.pane('#d8953c', { opacity: 0.5, emissive: '#7a3f0c', emissiveIntensity: 0.5, roughness: 0.22, iridescence: 0.7, iridescenceIOR: 1.35, iridescenceThicknessRange: [140, 380], normalMap: K.bump('rough', { size: 256, strength: 0.9, repeat: [2, 1] }, 5, 7, 4), envMapIntensity: 0.9 });
  const [cBlack, cDark, cShell, cRed, cEdge] = ['#0a0403', '#180907', '#2e0f09', '#561d0e', '#100605'].map((c) => new THREE.Color(c));
  const shade = (a, b, t) => a.clone().lerp(b, clamp(t));

  // ---------------------------------------------------------------- moving pieces: every node has a rest matrix and follows a chain of world matrices
  const nodes = [];
  const follow = (node, pivot, chain, rest = null) => { nodes.push({ node, rest: rest ?? new THREE.Matrix4().makeTranslation(...pivot), chain }); return node; };
  const place = (node, M) => M.decompose(node.position, node.quaternion, node.scale);
  const about = (p, q) => new THREE.Matrix4().makeTranslation(...p).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]));
  const euler = (x, y, z, order = 'YXZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * RAD, y * RAD, z * RAD, order));
  const inBody = (q) => PITCH.clone().multiply(q).multiply(PITCH.clone().invert()); // a turn described in the body frame

  // ---------------------------------------------------------------- 1. rough masses
  const lump = (pts, r) => K.sweep(pts, { r, seg: 6, ring: 6 });
  m.block(bake(K.loft([-25.5, -20, -10, 0, 8, 14, 18].map((z) => range(10, (i) => skin(z, i * 36))), { linear: true })), xf(K.box(60, 7, 80), [0, 9, -9]),
    bake(lump(D.horn.stem.map((p) => p.slice(0, 3)), 1.7)), ...sides.flatMap((s) => [bake(lump([[0, 18.8, 37.2], [s * 5, 23, 38.9], [s * 8, 25, 39]], 1.1)), ...D.legs.map((L) => lump([world(L.hip), L.knee, L.ankle, L.toe].map(([x, y, z]) => [x * s, y, z]), 1.3))]), bake(lump(D.spine.stem.map((p) => p.slice(0, 3)), 1.3)));
  function xf(g, p) { return K.xf(g, { p }); }

  // ---------------------------------------------------------------- 2. bark: plates split by long cracks
  function cork(x, z) { // fissures follow the zero lines of a noise stretched along the grain; the ridges between them flake off in thin steps
    const X = x + 1.5 * N1(z * 0.13, x * 0.06) + 0.5 * N2(z * 0.4, x * 0.15), zero = (v, w) => 1 - smooth(0, w, Math.abs(v)), deep = zero(N1(X * 0.17, z * 0.026, 2), 0.12), fine = zero(N2(X * 0.42, z * 0.06, 8), 0.12) * (1 - deep), cross = zero(N1(x * 0.12, z * 0.24, 31), 0.07) * smooth(0, 0.25, N2(x * 0.09, z * 0.07, 50)) * (1 - deep);
    const t = (N1.fbm(X * 0.24, z * 0.05, 17, 3) + 0.8) * 6, f = t - Math.floor(t), flake = (Math.floor(t) + smooth(0.78, 1, f) - 0.25 * f) * 0.36;
    return { crack: clamp(Math.max(deep ** 0.7, fine * 0.85, cross * 0.8)), id: f, h: flake - 1.5 - 2.0 * deep ** 0.75 - 0.95 * fine ** 0.8 - 0.8 * cross + 0.3 * N2.fbm(x * 1.7, z * 0.2, 1, 3) };
  }
  const mossAt = (x, z) => D.moss.reduce((s, [a, b, r]) => Math.max(s, 1 - smooth(0.45, 1.15, Math.hypot(x - a, z - b) / r + 0.35 * N1(x * 0.35, z * 0.35, 5))), 0);
  const barkTop = (x, z) => barkY(x, z) + cork(x, z).h + 0.5 * mossAt(x, z);
  const grip = (x, z) => Math.max(...[[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].map(([a, b]) => barkTop(x + a, z + b))); // where a foot rests: it bridges the cracks
  const under = (x, z) => Math.max(0, barkY(x, z) - D.bark.thick + 0.7 * N2.fbm(x * 0.12, z * 0.12, 7, 3) * smooth(33, 24, Math.abs(x)));
  { const nu = n(124, 30), nv = n(110, 24), topAt = (u, v) => { const [x, z] = barkAt(u, v); return [x, barkTop(x, z), z]; }, lowAt = (u, v) => { const [x, z] = barkAt(u, v); return [x * 0.985, under(x, z), z * 0.985 - 0.1]; };
    const face = K.surface(topAt, nu, nv, { uv: (u, v) => [u, v] }), belly = K.surface(lowAt, n(30, 8), n(24, 8), { flip: true });
    // broken edges: layered, so the strip wanders in and out between its two borders
    const strip = (edge, k) => K.surface((t, w) => { const a = topAt(...edge(w)), b = lowAt(...edge(w)), p = mix(a, b, t), q = Math.sin(t * Math.PI) * (0.9 * N1.fbm(w * 26, t * 2.2, k, 3) + 0.55 * Math.sin(t * 17 + N1(w * 9, k) * 4) * 0.5), r = edge(w)[1] === 0 || edge(w)[1] === 1 ? 0 : 2; p[r] += q * (r ? Math.sign(p[2] + 8) : Math.sign(p[0])); return p; }, n(8, 4), n(64, 20), { uv: (t, w) => [w * 8, t] });
    const rimS = [strip((w) => [w, 1], 1), strip((w) => [1 - w, 0], 2), strip((w) => [1, 1 - w], 3), strip((w) => [0, w], 4)];
    const [pale, tan, pit, green, lichen] = ['#b3a697', '#8a7a6b', '#2e231a', '#4c5626', '#a3a793'].map((c) => new THREE.Color(c));
    K.tint(face, ([x, , z]) => { const c = cork(x, z), f = N2.fbm(x * 0.8, z * 0.22, 2, 3); return shade(shade(shade(shade(tan, pale, 0.42 + f * 1.3 + (c.id - 0.5) * 0.7), lichen, smooth(0.18, 0.34, N1.fbm(x * 0.16, z * 0.16, 12, 3)) * 0.5), pit, c.crack * 0.95), green, mossAt(x, z) * 0.8); });
    K.tint(belly, ([x, , z]) => shade(new THREE.Color('#6b4c33'), pit, 0.4 + N1.fbm(x * 0.3, z * 0.08, 4, 3))); for (const g of rimS) K.tint(g, ([x, y, z]) => shade(new THREE.Color('#7d6047'), new THREE.Color('#453224'), 0.5 + 0.9 * N1.fbm(y * 1.1, (x + z) * 0.12, 6, 3)));
    // finer than the mesh can carry: fibres, hairline cracks along the grain and short checks across it, as one picture over the whole face (u = length, v = width)
    const px = 1024, fibre = new Float32Array(px * px); for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
      const z = i / px * 76, x = j / px * 66, X = x + 0.7 * N1(z * 0.3, x * 0.2, 3), hair = 1 - smooth(0, 0.07, Math.abs(N2(X * 0.95, z * 0.13, 4))), check = (1 - smooth(0, 0.06, Math.abs(N1(x * 0.4, z * 0.8, 6)))) * smooth(0, 0.2, N2(x * 0.25, z * 0.2, 9)); fibre[j * px + i] = clamp(0.62 + 0.55 * N1.fbm(X * 1.7, z * 0.3, 7, 3) + 0.25 * N2(x * 6, z * 1.6, 2) - 0.55 * hair - 0.4 * check);
    }
    const read = (u, v) => fibre[Math.min(px - 1, Math.round(v * px)) * px + Math.min(px - 1, Math.round(u * px))];
    const barkMat = mat.paint('#ffffff', { vertexColors: true, roughness: 0.93, map: K.texture(K.pixels(px, px, (u, v) => { const h = read(u, 1 - v); return [0.42 + 0.66 * h, 0.4 + 0.68 * h, 0.37 + 0.7 * h]; }), { color: true, wrap: false }), normalMap: K.texture(K.normals(px, px, (u, v) => read(u, 1 - v), 2.6), { wrap: false }), side: THREE.DoubleSide }), edgeMat = mat.paint('#ffffff', { vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    m.part('Bark', { zh: '樹皮', step: 'form', tech: '曲面：雜訊零交線切出長裂溝，再疊剝落層', explode: [0, 0, 0], note: '外框讀俯視圖，拱高讀前視圖；六塊曲面圍成一片有厚度的樹皮' }, mesh(face, barkMat), mesh(merge(belly, ...rimS), edgeMat)); }

  // ---------------------------------------------------------------- 3. body core: the same skin, pushed in, with a flat back that leaves room for the folded wings
  const core = (z, a) => { const c = Math.cos(a * RAD), flat = Math.max(lerp(0.43, 0.8, smooth(-5, 1.5, z)), smooth(-20.5, -24, z)), p = skin(z, a, -0.8); if (c > 0) p[1] *= lerp(1, flat, smooth(0, 0.45, c)); return p; };
  const seg = (z) => { const B = D.ventrites; for (let i = 0; i < B.length - 1; i++) if (z <= B[i] && z > B[i + 1]) return (B[i] - z) / (B[i] - B[i + 1]); return 0.5; };
  const coreGeo = K.surface((u, v) => { const z = lerp(15.6, -25.7, u), a = v * 360, s = seg(z), p = core(z, a), k = z < -21 ? 0 : z < -3 ? 0.45 * s - 0.35 * bump(s, 0, 0.12) : 0.2 * N1(a * 0.06, z * 0.5); return [p[0] * (1 + k * 0.02), p[1] + (Math.cos(a * RAD) > 0 ? k * 0.7 : -k * 0.2), p[2]]; }, n(96, 30), n(44, 20), { closeV: true });
  K.tint(coreGeo, ([, , z]) => (z > -3 ? shade(cDark, new THREE.Color('#5a2a14'), 0.35) : shade(new THREE.Color('#2b120a'), new THREE.Color('#7a4320'), bump(seg(z), 0, 0.2) + bump(seg(z), 1, 0.2))));
  const coreCap = K.tint(K.fan(range(40, (i) => core(15.6, i * 9)), false), () => '#0b0403');
  const bodyNode = follow(m.part('Abdomen', { zh: '軀幹與腹背', step: 'form', tech: '同一張曲面內縮，背面壓平', explode: [0, 20, 0], note: '背面壓平，讓出 2.8 mm 收後翅' }, mesh(bake(merge(coreGeo, coreCap)), mat.leather('#ffffff', { vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }))), [0, 0, 0], ['body']);

  // ---------------------------------------------------------------- 4. plates cut from the skin
  const shellUV = (u, v, [x, y, z]) => [z / 7.5, Math.atan2(x, y) * 11 / 7.5];
  // 4a. elytra: from the scutellum to the tail, seam to side margin; both edges close on the tip in a quarter ellipse
  const E = D.elytra, sc = D.scutellum, scutHalf = (z) => sc.half * clamp((z - sc.tip) / (sc.front - sc.tip)) ** 0.85;
  const elytron = (u, v) => {
    const front = E.front - 0.5 * v - 0.8 * smooth(0.75, 1, v), z = lerp(front, E.tip, u), q = Math.sqrt(Math.max(0, 1 - (1 - clamp((z - E.tip) / 2.4)) ** 2)), top = skin(z, 0)[1];
    const seam = Math.atan2(scutHalf(z) + 0.015, Math.max(top, 2)) / RAD; return skin(z, lerp(lerp(40, seam, q), lerp(40, E.margin, q), v));
  };
  const elytraRelief = (u, v, [x, y, z], d) => {
    const a = Math.atan2(x, y) / RAD, seam = Math.abs(x), low = smooth(80, 100, a), end = smooth(-24, -19, z) * smooth(3, -1, z);
    return -0.13 * bump(seam, 1.35, 0.22) * smooth(-24.5, -21, z) * smooth(2.5, 0, z) // furrow beside the seam
      + low * (0.16 * bump(d, 0.55, 0.3) - 0.15 * bump(d, 1.25, 0.3)) // beaded side margin
      + end * 0.09 * (bump(a, 21, 3.4) + bump(a, 41, 3.4) + bump(a, 60, 3.4)) // three faint ribs
      + 0.5 * bump(Math.hypot(z - 0.4, (a - 58) * 0.2), 0, 2.1) + 0.32 * bump(Math.hypot(z + 20.4, (a - 46) * 0.17), 0, 2.0) // shoulder and end knobs
      + 0.05 * N1(x * 0.5, y * 0.5, z * 0.35);
  };
  const elytraTint = ([x, y, z]) => { const a = Math.atan2(Math.abs(x), y) / RAD, f = N2.fbm(x * 0.14, y * 0.14, z * 0.08, 2); return shade(shade(shade(cShell, cRed, 0.4 + f * 0.6 + 0.35 * bump(a, 62, 24)), cEdge, 0.9 * bump(Math.abs(x), 0, 1.1)), cEdge, 0.85 * smooth(84, 101, a) + 0.7 * smooth(-0.5, 3.2, z) + 0.5 * smooth(-21, -25, z)); };
  const half = plate(elytron, n(90, 24), n(70, 20), { thick: E.thick, roll: 0.7, depth: 0.34, relief: elytraRelief, uv: shellUV, k: 0.78 }); K.tint(half.outer, elytraTint);
  const hinge = {}, elytra = {};
  for (const s of sides) {
    const h = (hinge[s] = world([E.hinge[0] * s, E.hinge[1], E.hinge[2]])), g = (q) => bake(s > 0 ? q.clone() : K.mirrorX(q), h);
    elytra[s] = follow(m.part(`Elytron${LR(s)}`, { zh: s > 0 ? '左鞘翅' : '右鞘翅', step: 'form', tech: '從整張曲面裁出，加厚度與捲邊', explode: [s * 12, 44, -8], note: s > 0 ? '中縫到側緣的一塊；邊緣 0.7 mm 往內捲，縫的陰影與高光都來自這裡' : '左鞘翅的鏡像', at: h }, mesh(g(half.outer), elytraMat), mesh(g(half.inner), lining)), h, ['body', `elytron${s}`]);
  }
  // 4b. scutellum
  const scut = plate((u, v) => { const z = lerp(sc.front + 0.4, sc.tip, u), w = Math.max(0.02, scutHalf(z)); return skin(z, Math.atan2(lerp(-w, w, v), skin(z, 0)[1]) / RAD, 0.05); }, n(22, 8), n(20, 8), { thick: 0.6, roll: 0.6, depth: 0.3, relief: (u, v, p, d) => 0.12 * smooth(0, 1.6, d), uv: shellUV, k: 0.5 }); K.tint(scut.outer, () => cDark);
  follow(m.part('Scutellum', { zh: '小盾片', tech: '同一張曲面裁出', explode: [0, 50, 0] }, mesh(bake(scut.outer), pronotumMat), mesh(bake(scut.inner), lining)), [0, 0, 0], ['body']);
  // 4c. pronotum: a hood from one lower edge over the back to the other
  const T = D.pronotum, sp0 = D.spine.stem[0];
  const pron = plate((u, v) => { const a = lerp(-T.margin, T.margin, v), c = Math.max(0, Math.cos(a * RAD)); return skin(lerp(T.rear - 0.55 * c ** 4, T.front - 0.35 * c ** 2 - 0.6 * smooth(70, 112, Math.abs(a)), u), a); }, n(56, 20), n(108, 32), {
    thick: 0.5, roll: 0.75, depth: 0.4, uv: shellUV, k: 0.72,
    relief: (u, v, [x, y, z], d) => { const keep = smooth(3.2, 5.5, Math.hypot(x, z - sp0[2])); return 0.17 * bump(d, 0.6, 0.32) - 0.17 * bump(d, 1.4, 0.34) + keep * (0.06 * N1(x * 0.4, y * 0.4, z * 0.4) - 0.4 * bump(Math.hypot(Math.abs(x) - 8.6, z - 9.6), 0, 1.3)); }, // a small dimple on each side
  });
  K.tint(pron.outer, ([x, y, z]) => shade(shade(cDark, cShell, 0.55 + N2.fbm(x * 0.2, y * 0.2, z * 0.2, 3)), cBlack, 0.6 * smooth(6, 2, Math.hypot(x, z - 9)) + 0.5 * smooth(1, -4, y)));
  follow(m.part('Pronotum', { zh: '前胸背板', step: 'form', tech: '同一張曲面裁出，像頭巾包過兩側', explode: [0, 38, 12], note: '邊緣一圈細稜加一道溝，兩側各一個小凹點' }, mesh(bake(pron.outer), pronotumMat), mesh(bake(pron.inner), lining)), [0, 0, 0], ['body']);
  // 4d. belly plates: each overlaps the next like roof tiles
  const V = D.ventrites, bellyPlates = V.slice(0, -1).map((z0, i) => plate((u, v) => { const a = lerp(98.5, 261.5, v), z1 = V[i + 1], bow = -0.7 * Math.cos((a - 180) * RAD) * (i / 6); return skin(lerp(z0 + 0.5, Math.max(z1 - 0.12, -24.9), u) + bow, a); }, n(12, 6), n(44, 14), { thick: 0.4, roll: 0.45, depth: 0.3, k: 0.6, uv: shellUV, relief: (u) => lerp(-0.12, 0.34, u) }));
  const chest = plate((u, v) => skin(lerp(3.7, -3.1, u), lerp(100, 260, v)), n(18, 8), n(44, 14), { thick: 0.5, roll: 0.6, depth: 0.35, uv: shellUV, k: 0.6, relief: (u, v, [x]) => 0.35 * bump(x, 0, 4) - 0.35 * bump(x, 0, 0.3) });
  const throat = plate((u, v) => skin(lerp(15.2, 4.3, u), lerp(122, 238, v), -0.1), n(18, 8), n(30, 12), { thick: 0.4, roll: 0.6, depth: 0.3, uv: shellUV, k: 0.6 });
  const pygidium = K.surface((u, v) => skin(lerp(-21.6, -25.8, Math.sin(u * Math.PI / 2)), v * 360, -0.52), n(18, 8), n(48, 16), { closeV: true, flip: true, uv: (u, v) => [u, v * 8] }), bellyTint = ([x, y, z]) => shade(cDark, cRed, 0.3 + N2.fbm(x * 0.3, z * 0.2, y * 0.3, 2) + 0.35 * bump(seg(z), 0.9, 0.2)), belly = [...bellyPlates, chest, throat]; for (const p of belly) K.tint(p.outer, bellyTint); K.tint(pygidium, ([x, y, z]) => shade(cDark, cRed, 0.35 + N2.fbm(x * 0.5, y * 0.5, z, 2)));
  follow(m.part('Sternites', { zh: '胸腹板（六節腹板）', tech: '同一張曲面裁出，前後疊瓦', explode: [0, 10, 0], note: '每片前緣低、後緣高 0.34 mm，疊起來就有一節一節的影子' }, mesh(bake(merge(...belly.map((p) => p.outer), pygidium)), legMat), mesh(bake(merge(...belly.map((p) => p.inner))), lining)), [0, 0, 0], ['body']);

  // ---------------------------------------------------------------- 5. horns and head: tubes melted together in a distance field
  const domeDist = ([x, y, z]) => { const a = Math.atan2(x, y) / RAD, r = skin(z, a); return (Math.hypot(x, y) - Math.hypot(r[0], r[1])) * 0.94; }, sF = tube(D.spine.stem), sT = [D.spine.tine, mirror(D.spine.tine)].map((p) => tube(p, 8)), sunk = K.sdf.sphere([0, 9.4, 8], 4.6);
  const spineField = K.sdf.blend(1.5, (p) => Math.max(domeDist(p) + 0.05, sunk(p)), K.sdf.blend(0.8, sF, ...sT)); // the foot melts into the hood and dives 0.05 under it
  const hornTint = ([x, y, z], [, ny]) => shade(shade(cBlack, cShell, 0.45 + 0.8 * N2.fbm(x * 0.4, y * 0.3, z * 0.3, 3)), cRed, 0.25 * clamp(ny) + 0.35 * smooth(20, 27, y));
  follow(m.part('Spine', { zh: '胸角', step: 'form', tech: '距離場：根部融進前胸曲面', explode: [0, 47, 15], note: '根部和前胸曲面做平滑聯集，外圈再沉到殼面下 0.05 mm，看不到接縫' }, mesh(bake(K.tint(K.sdfMesh(spineField, [[-4.8, 4.8], [7.4, 18], [3.4, 20]], cell(0.27)), ([x, y, z]) => shade(shade(cDark, cShell, 0.35), cRed, 0.5 * smooth(12, 17, y)))), hornMat)), [0, 0, 0], ['body']);
  const H = D.head, W = D.horn, S = K.sdf;
  const skull = S.blend(0.9, S.ellipsoid(H.at, H.r), S.box([0, H.clypeus[1] + 0.25, H.clypeus[2] - 1.6], [H.clypeus[0] - 0.35, 0.55, 1.7], 0.5), ...sides.map((s) => S.ellipsoid([s * 4.35, -0.75, 19.5], [1.35, 0.42, 1.7]))); // brow plates that cut into the eyes
  const notched = carve(skull, S.sphere([0, H.clypeus[1] + 0.3, H.clypeus[2] + 1.05], 0.95), 0.4);
  const fork = S.blend(0.75, ...sides.flatMap((s) => ['arm', 'outer', 'inner'].map((k) => tube(s > 0 ? W[k] : mirror(W[k]), 9))));
  const horn = S.blend(0.8, tube(W.stem, 18), fork), headField = S.noise(S.blend(1.5, notched, horn), 0.05, ([x, y, z]) => N1(x * 0.8, y * 0.7, z * 0.7));
  const neck = world([0, -0.6, 15.6]);
  const headGeo = K.sdfMesh(headField, [[-11.6, 11.6], [-5.2, 28.8], [13.2, 40.8]], cell(0.29)); K.boxUV(headGeo, 6); K.tint(headGeo, hornTint);
  const headNode = follow(m.part('Head', { zh: '頭與頭角', step: 'form', tech: '距離場：變徑管＋平滑聯集', explode: [0, 28, 21], at: neck, note: '角的中心線與半徑直接讀三視圖；兩次分岔的腋下由 0.75 mm 的平滑聯集自然長出蹼' }, mesh(bake(headGeo, neck), hornMat)), neck, ['body', 'head']);
  // eyes, feelers, mouth
  const eyeGeo = merge(...sides.map((s) => K.xf(K.ball(H.eyeR, n(36, 14)), { s: [0.9, 1.05, 1], p: [H.eye[0] * s, H.eye[1], H.eye[2]] })));
  follow(m.part('Eyes', { zh: '複眼', tech: '球面＋六角凹凸', explode: [0, 27, 31], at: neck }, mesh(bake(eyeGeo, neck), eyeMat)), neck, ['body', 'head']);
  const F = D.antenna, feelers = {};
  for (const s of sides) {
    const f = (p) => [p[0] * s, p[1], p[2]], root = world(f(F.root)), e = f(F.elbow), c = f(F.club), dir = sub(c, e), at = (t) => mix(e, c, t);
    const scape = K.sweep([f(F.root), mix(f(F.root), e, 0.5).map((v, k) => v + (k === 1 ? -0.35 : 0)), e], { r: (t) => 0.2 + 0.26 * t * t, seg: n(12, 5), ring: n(10, 6) });
    const beads = range(6, (i) => K.xf(K.ball(0.36 + 0.02 * i, n(10, 6)), { s: [1, 0.82, 1] }).applyMatrix4(K.mat4({ p: at(0.05 + i * 0.105), y: dir })));
    const leaf = () => K.xf(K.ball(1, n(20, 8)), { s: [0.24, 1.75, 0.62], p: [0, 1.6, 0] }), club = [-17, 0, 17].map((r) => K.xf(leaf(), { r: [0, 0, r] }).applyMatrix4(K.mat4({ p: at(0.66), y: dir, up: [0, 1, 0] })));
    feelers[s] = follow(m.part(`Antenna${LR(s)}`, { zh: s > 0 ? '左觸角' : '右觸角', tech: '掃掠＋三片鰓葉', explode: [s * 8, 24, 30], at: root }, mesh(bake(merge(scape, ...beads, ...club), root), amber)), root, ['body', 'head', `feeler${s}`]);
  }
  const jaws = merge(...sides.flatMap((s) => [K.xf(K.ball(1, n(16, 8)), { s: [0.95, 0.5, 1.3], p: [s * 1.5, -3.2, 21.7] }), K.sweep([[s * 2.2, -3.5, 20.6], [s * 3.0, -4.3, 21.8], [s * 3.1, -5.0, 23.2], [s * 2.6, -5.4, 24.1]], { r: (t) => 0.3 - 0.1 * t + 0.07 * Math.sin(t * 20), seg: n(18, 6), ring: 7 }), K.sweep([[s * 1.0, -4.0, 20.6], [s * 1.5, -4.9, 21.6], [s * 1.4, -5.5, 22.7]], { r: (t) => 0.24 - 0.08 * t, seg: n(12, 5), ring: 6 })]));
  const rh = K.rng(77), mouth = follow(m.part('Mouth', { zh: '口器與橘色毛刷', step: 'detail', tech: '掃掠＋陣列剛毛', explode: [0, 18, 30], at: neck, note: '獨角仙舔樹汁用毛刷，不用咬的；左右各一束' }), neck, ['body', 'head']);
  mouth.add(mesh(bake(jaws, neck), amber));
  { const list = sides.flatMap((s) => range(n(95, 20), () => { const a = rh() * TAU, r = Math.sqrt(rh()), p = [s * 1.15 + Math.cos(a) * r * 0.95, -3.45 + Math.sin(a) * r * 0.35, 21.9 + Math.sin(a) * r * 0.9], d = [s * 0.12 + (p[0] - s * 1.15) * 0.3 + rh.range(-0.12, 0.12), -1, 0.55 + rh.range(-0.2, 0.25)]; return { p, dir: d, bend: [-s * 0.5, 0, 1], len: rh.range(1.7, 2.9), w: 1.25 }; })); mouth.add(inBodyFrame(bristles(list, hair, 3, ['#b06a24', '#c98a3c', '#96531a']), neck)); }
  function inBodyFrame(o, pivot = [0, 0, 0]) { const M = new THREE.Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]).multiply(BODY); M.decompose(o.position, o.quaternion, o.scale); return o; }

  // ---------------------------------------------------------------- 6. legs. Each segment is built along +y, its toothed edge towards +z
  const frame = (dir, pole) => { const Y = vec(dir).normalize(), Z = vec(pole); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(Y, Z), Y, Z)); };
  const legs = [];
  D.legs.forEach((L, li) => {
    const hip = world(L.hip), l1 = len(sub(L.knee, hip)), l2 = len(sub(L.ankle, L.knee)), hw = L.femur / 2;
    // femur: a flattened club with two lobes at the knee
    const prof = K.table([[0, 0.5], [0.07, 0.62], [0.16, 0.8], [0.4, 1], [0.7, 0.88], [0.9, 0.62], [0.97, 0.56], [1.03, 0.36], [1.06, 0.02]]);
    const femur = K.surface((u, v) => { const t = u * 1.06, a = v * TAU, r = hw * prof(t), cx = Math.cos(a), cz = Math.sin(a), g = 1 - 0.1 * bump(a, Math.PI / 2, 0.35) * smooth(0.5, 0.95, t); return [cx * r * 0.74, t * l1, cz * r * g + 0.22 * hw * Math.sin(t * Math.PI)]; }, n(34, 10), n(24, 10), { closeV: true, uv: (u, v) => [u * 2, v * 1.4] });
    K.orient(femur); K.tint(femur, ([x, y, z]) => shade(shade(cBlack, cShell, 0.5 + N2.fbm(x, y * 0.4, z + li * 5, 2)), cRed, 0.6 * bump(y / l1, 0.45, 0.25)));
    const troch = K.tint(K.xf(K.ball(1, n(18, 8)), { s: [hw * 0.72, hw * 0.75, hw * 0.74], p: [0, 0.3, 0] }), () => cDark);
    // tibia: a flat blade that widens to the foot; teeth and end spurs grow out of it
    const [w0, w1] = L.tibia, flat = 0.74, x3 = (f) => ([x, y, z]) => f([x / flat, y, z]) * 0.78;
    const blade = x3(S.blend(0.4, tube([[0, 0, 0, w0 * 0.44], [0, l2 * 0.14, 0.12, w0 * 0.42], [0, l2 * 0.5, 0.1, (w0 + w1) * 0.24], [0, l2 * 0.9, 0, w1 * 0.47], [0, l2 * 0.955, 0, w1 * 0.42]], 10), ...L.teeth.map(([t, h]) => { const w = lerp(w0, w1, t) / 2; return S.capsule([0, t * l2 - 0.75, w - 0.75], [0, t * l2 + 0.45, w + h], 0.78, 0.13); })));
    const spurs = S.union(S.capsule([0.2, l2 * 0.95, -w1 * 0.32], [0.35, l2 + 1.9, -w1 * 0.55], 0.32, 0.06), S.capsule([-0.2, l2 * 0.95, -w1 * 0.2], [-0.4, l2 + 1.5, -w1 * 0.3], 0.3, 0.06), ...(li ? L.teeth.slice(0, 2).flatMap(([t]) => [-1, 1].map((k) => S.capsule([k * 0.3, t * l2 - 0.2, 0.2], [k * 1.15, t * l2 + 0.75, 0.45], 0.34, 0.07))) : []), ...(li ? [-1, 0.2, 1].map((k) => S.capsule([k * 0.3, l2 * 0.95, w1 * 0.1], [k * 0.85, l2 + 0.75, w1 * 0.15], 0.3, 0.07)) : []));
    const tibia = K.sdfMesh(S.blend(0.28, blade, spurs), [[-1.5, 1.5], [-1, l2 + 2.2], [-w1 * 0.9, w1 / 2 + 2.8]], cell(0.235)); K.boxUV(tibia, 4); K.tint(tibia, ([x, y, z]) => shade(shade(cBlack, cShell, 0.35 + N2.fbm(x, y * 0.5, z + li * 3, 2)), cRed, 0.5 * smooth(w1 * 0.55, w1 * 0.3, Math.abs(z)) * 0.6));
    for (const s of sides) {
      const X = (p) => [p[0] * s, p[1], p[2]], g = (q) => (s > 0 ? q.clone() : K.mirrorX(q)), [h, k, a, e] = [hip, L.knee, L.ankle, L.toe].map(X), zh = (s > 0 ? '左' : '右') + ['前足', '中足', '後足'][li];
      const part = m.part(`Leg${L.key}${LR(s)}`, { zh, tech: '放樣腿節＋距離場脛節＋五節跗節', explode: [s * [20, 17, 15][li], 8, [3, -1, -10][li]], note: li ? '' : '前足脛節外緣三枚大齒，用來挖土' });
      const coxa = K.group(mesh(K.tint(K.xf(K.ball(1, n(20, 8)), { s: [2.7, 1.5, 1.75] }), () => cDark), legMat)), fem = K.group(mesh(merge(g(femur), g(troch)), legMat)), tib = K.group(mesh(g(tibia), legMat)), tar = new THREE.Group(), q0 = frame(sub(k, h), sub(k, mix(h, a, 0.5)));
      // bristles on the lower edge of the femur and inside the tibia
      const r = K.rng(li * 10 + s + 5); fem.add(bristles(range(n(26, 6), (i) => { const t = 0.14 + 0.72 * r(); return { p: [r.range(-0.3, 0.3), t * l1, -hw * prof(t) * 0.88 + 0.22 * hw * Math.sin(t * Math.PI)], dir: [r.range(-0.5, 0.5), 0.45, -1], bend: [0, 1, 0], len: r.range(0.9, 1.7) }; }), hair, i0(li, s))); tib.add(bristles(range(n(22, 6), () => { const t = 0.25 + 0.65 * r(); return { p: [r.range(-0.3, 0.3), t * l2, -lerp(w0, w1, t) * 0.42], dir: [r.range(-0.4, 0.4), 0.9, -1], bend: [0, 1, 0], len: r.range(0.7, 1.3) }; }), hair, i0(li, s) + 7));
      tar.add(mesh(tarsus(a, e, s, li), legMat)); part.add(coxa, fem, tib, tar);
      const pole = sub(k, mix(h, a, 0.5)); follow(coxa, h, ['body'], new THREE.Matrix4().compose(vec(world([L.hip[0] * s * 0.82, L.hip[1] + 0.6, L.hip[2] - 0.2])), PITCH.clone().multiply(euler(0, s * [-24, 0, 12][li], s * -14)), vec([1, 1, 1])));
      legs.push({ key: L.key + LR(s), h, a, l1, l2, pole, fem, tib, tar, q0, q1: frame(sub(a, k), pole) });
    }
  });
  function i0(li, s) { return 100 + li * 4 + s; }
  /** Five bell-shaped joints lying on the bark, then two hooks. Built in the world, relative to the ankle. */
  function tarsus(a, e, s, li) {
    const dir = sub(e, a), lat = [dir[2], 0, -dir[0]], ll = len(lat), at = (t) => { const p = mix(a, e, t), o = Math.sin(t * Math.PI) * 1.0 * (li === 2 ? -1 : 1) * s; p[0] += lat[0] / ll * o; p[2] += lat[2] / ll * o; const g = grip(p[0], p[2]) + 0.5; p[1] = Math.max(g, lerp(g, a[1], (1 - smooth(0, 0.42, t)) ** 1.2)); return p; };
    const cuts = [0, 0.17, 0.34, 0.5, 0.65, 0.93], out = [], up = [0, 1, 0]; a = [...a];
    for (let i = 0; i < 5; i++) {
      const p = at(cuts[i]), q = at(cuts[i + 1]), l = len(sub(q, p)), M = K.mat4({ p, y: sub(q, p), up }), last = i === 4, w = 0.58 - i * 0.025;
      const prof = last ? [[0, 0.26], [0.12, 0.34], [0.6, 0.4], [0.9, 0.52], [1.0, 0.42], [1.04, 0.05]] : [[0, 0.26], [0.12, 0.36], [0.55, w * 0.86], [0.85, w], [0.98, w * 0.9], [1.02, 0.12]];
      out.push(K.xf(K.lathe(prof.map(([t, r]) => [r, t * l]), { seg: n(12, 6), crease: 70 }), { s: [1.12, 1, 0.86] }).applyMatrix4(M));
      if (!last) for (const [x, z] of [[0.36, -0.3], [-0.36, -0.3], [0.42, 0.12], [-0.42, 0.12]]) out.push(K.sweep([[x, l * 0.86, z], [x * 1.9, l * 1.22, z * 1.7]], { r: (t) => 0.11 * (1 - t) + 0.015, raw: true, ring: 5 }).applyMatrix4(M));
      else for (const k of [-1, 1]) out.push(K.sweep([[k * 0.16, l * 0.95, 0.1], [k * 0.75, l + 0.7, 0.28], [k * 1.15, l + 1.6, 0.06], [k * 1.0, l + 2.3, -0.55], [k * 0.8, l + 2.5, -0.95]], { r: (t) => 0.27 * (1 - t) ** 0.8 + 0.025, seg: n(16, 6), ring: n(8, 5) }).applyMatrix4(M));
    }
    return K.tint(merge(...out), ([x, y, z]) => shade(cBlack, cShell, 0.45 + N2(x, y, z) * 0.5)).translate(-a[0], -a[1], -a[2]);
  }

  // ---------------------------------------------------------------- 7. hind wings: drawn flat on the sheet, folded by three transforms (swing back, tuck the tip under, close the fan)
  const G = D.wing, fold = G.span * G.fold, outline = K.even([...wingOutline(G)], 400, true), chordAt = (x) => { const hits = []; outline.forEach((p, i) => { const q = outline[(i + 1) % 400]; if ((p[0] - x) * (q[0] - x) <= 0 && p[0] !== q[0]) hits.push(lerp(p[1], q[1], (x - p[0]) / (q[0] - p[0]))); }); return hits.length ? [Math.max(...hits), Math.min(...hits)] : [-4.6, -4.7]; };
  const wingY = (x, z) => 0.9 * Math.sin(clamp(x / fold) * Math.PI / 2) * bump(z, -4, 9) + 0.16 * Math.sin(z * 1.5 + x * 0.12) * smooth(0, 6, x) * smooth(2, -3, z); // camber and fan pleats
  const sheetOf = (x0, x1, nu) => K.surface((u, v) => { const x = clamp(lerp(x0, x1, u), 0.15, G.span - 0.12), [f, b] = chordAt(x), z = lerp(f, b, v); return [x - (x0 > 1 ? fold : 0), wingY(x, z), z]; }, n(nu, 8), n(26, 8), { flip: false });
  const veins = { root: [], tip: [] };
  for (const w of wingVeins(G)) { const c = K.even(K.spline(w.pts).points(60), 40).map(([x, z]) => [x, wingY(x, z), z]), A = c.filter((p) => p[0] <= fold), B = c.filter((p) => p[0] >= fold).map(([x, y, z]) => [x - fold, y, z]), tubeOf = (p, r0, r1) => K.sweep(p, { r: (t) => lerp(r0, r1, t) * 0.62, seg: n(Math.max(6, p.length), 5), ring: 5 }), cutAt = A.length / 40, mid = lerp(w.r, w.r * 0.5, cutAt); if (A.length > 2) veins.root.push(tubeOf(A, w.r, mid)); if (B.length > 2) veins.tip.push(tubeOf(B, mid, w.r * 0.45)); }
  const wings = {}, wingRoot = [6.3, 7.7, 1.6];
  for (const s of sides) {
    const root = world([wingRoot[0] * s, wingRoot[1], wingRoot[2]]), g = (q) => (s > 0 ? q.clone() : K.mirrorX(q));
    const node = m.part(`HindWing${LR(s)}`, { zh: s > 0 ? '左後翅' : '右後翅', tech: '翅膜曲面＋翅脈掃掠，兩段摺疊', explode: [s * 7, 32, -8], at: root, note: '輪廓與翅脈讀三視圖右下的展開圖；平時整片摺在鞘翅下面' }), tip = new THREE.Group(), film = mesh(g(sheetOf(0, fold, 30)), membrane), film2 = mesh(g(sheetOf(fold, G.span, 24)), membrane);
    tip.name = `WingTip${LR(s)}`; tip.add(film2, mesh(g(merge(...veins.tip)), vein)); node.add(film, mesh(g(merge(...veins.root)), vein), tip); wings[s] = { node, tip, root };
  }

  // ---------------------------------------------------------------- 8. bristles along the joints of the underside, moss
  const setae = [], rs = K.rng(19), hairAt = (z, a, dir, l, w = 1, lift = -0.1) => { const p = skin(z, a, lift); setae.push({ p, dir: [dir[0] + rs.range(-0.25, 0.25), dir[1] + rs.range(-0.2, 0.2), dir[2] + rs.range(-0.25, 0.25)], bend: [0, -0.6, -1], len: l * rs.range(0.6, 1.25), w }); };
  for (const s of sides) {
    for (let i = 0, N = n(170, 30); i < N; i++) { const z = lerp(1.8, -24.2, rs()); hairAt(z, s * rs.range(103, 109), [s * 0.75, -0.75, -0.25], 1.5); }
    for (let i = 0, N = n(110, 20); i < N; i++) hairAt(lerp(4.5, 15.6, rs()), s * rs.range(110, 120), [s * 0.45, -1, 0.1], 1.9);
  }
  for (let i = 0, N = n(190, 30); i < N; i++) { const a = rs.range(-112, 112); hairAt(16.1, a, [Math.sin(a * RAD) * 0.1, Math.cos(a * RAD) * 0.1, 1], 1.2, 1, -0.7); } // collar, towards the head
  for (let i = 0, N = n(420, 60); i < N; i++) { const a = rs.range(112, 248), z = rs.range(-3, 14.5); hairAt(z, a, [Math.sin(a * RAD) * 0.6, -0.7, -0.6], 1.7, 1, 0); }
  D.ventrites.slice(1).forEach((z) => { for (let i = 0, N = n(44, 8); i < N; i++) { const a = rs.range(106, 254); hairAt(z + 0.5, a, [Math.sin(a * RAD) * 0.5, Math.cos(a * RAD) * 0.5, -1], 1.0, 1, 0.2); } });
  for (let i = 0, N = n(110, 20); i < N; i++) hairAt(rs.range(-24.9, -25.5), rs.range(75, 285), [0, -0.4, -1], 1.7);
  follow(m.part('Setae', { zh: '橘褐色剛毛', step: 'detail', tech: '陣列：沿接縫與下緣種毛', explode: [0, 10, 0], note: '只種在接縫、下緣與胸部腹面；上面保持光滑，亮面才乾淨' }, inBodyFrame(bristles(setae, hair, 11))), [0, 0, 0], ['body'], inBodyFrame(new THREE.Object3D()).matrix);
  { const leaf = (a, t) => { const c = Math.cos(a), q = Math.sin(a), y = 0.25 + t * 0.7, r = 0.62 - t * 0.25, w = 0.13; return K.grid([[[c * 0.03 - q * w, y, q * 0.03 + c * w], [c * 0.03 + q * w, y, q * 0.03 - c * w]], [[c * r * 0.55 - q * w, y + 0.34, q * r * 0.55 + c * w], [c * r * 0.55 + q * w, y + 0.34, q * r * 0.55 - c * w]], [[c * r, y + 0.42, q * r], [c * r, y + 0.42, q * r]]]); };
    const stem = K.grid([K.circlePts(0.055, 3).map(([a, b]) => [a, -0.1, b]), K.circlePts(0.03, 3).map(([a, b]) => [a, 1.15, b])], { closeV: true, flip: true }), sprig = merge(stem, ...range(5, (i) => leaf(i * 2.4, i / 4))), r = K.rng(33), list = [], mossMat = mat.cloth('#ffffff', { roughness: 0.95, sheenColor: new THREE.Color('#c9d68a'), sheen: 0.5 });
    for (const [x, z, R] of D.moss) for (let i = 0, N = Math.round(n(150, 20) * (R / 4) ** 2); i < N; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R * 1.15, p = [x + Math.cos(a) * d, 0, z + Math.sin(a) * d], k = mossAt(p[0], p[2]); if (k < 0.3 || Math.abs(p[0]) > 32 || p[2] > 31) continue; p[1] = barkTop(p[0], p[2]) - 0.15; list.push({ m: K.mat4({ p, y: [p[0] * 0.012 + r.range(-0.4, 0.4), 1, r.range(-0.4, 0.4)], s: r.range(0.42, 0.85) * (0.6 + 0.6 * k) }), color: r.pick(['#566628', '#667731', '#43511d', '#7a8743']) }); }
    m.part('Moss', { zh: '苔', step: 'detail', tech: '陣列：五葉小苗', explode: [0, 0, 0] }, K.instances(sprig, mossMat, list)); }

  // ---------------------------------------------------------------- 9. pose: one function drives every node, so the end of a motion is exactly the rest pose
  const lay = (span) => { const X = vec(span).normalize(), Z = vec([1, 0, 0]); Z.addScaledVector(X, -Z.dot(X)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, new THREE.Vector3().crossVectors(Z, X), Z)); };
  const I = new THREE.Matrix4(), ID = new THREE.Quaternion(), rootRest = { q: lay([-0.1, -0.165, -1]), s: [0.94, 1, 0.52] }, wingOpen = { q: euler(8, 24, 5), s: [1, 1, 1] };
  function pose({ lift = 0, tilt = 0, sway = 0, head = ID, feeler = {}, elytraOpen = 0, spread = 0, flap = 0, feet = {} } = {}) {
    const body = new THREE.Matrix4().makeTranslation(sway, lift, 0).multiply(about([0, D.y - 6, -4], euler(-tilt, 0, 0))), M = { body, head: about(neck, inBody(head)) };
    for (const s of sides) {
      M[`feeler${s}`] = about(world([F.root[0] * s, F.root[1], F.root[2]]), inBody(feeler[s] ?? ID));
      const o = elytraOpen; M[`elytron${s}`] = o ? new THREE.Matrix4().makeTranslation(s * 0.6 * o, 1.1 * Math.min(1, o * 3), 0).multiply(about(hinge[s], inBody(euler(40 * o, -s * 78 * o, -s * 52 * o)))) : I;
      // wing: slerp from folded to open, then beat about the body's long axis
      const w = wings[s], k = smooth(0, 0.75, spread), open = smooth(0.3, 1, spread), side = (q) => (s > 0 ? q : new THREE.Quaternion(q.x, -q.y, -q.z, q.w)), beat = euler(0, 0, s * flap * open), q = PITCH.clone().multiply(beat).multiply(side(rootRest.q.clone().slerp(wingOpen.q, k)));
      place(w.node, body.clone().multiply(new THREE.Matrix4().compose(vec(w.root), q, vec(mix(rootRest.s, wingOpen.s, open)))));
      w.tip.position.set(fold * s, lerp(-0.3, 0, open), 0); w.tip.quaternion.copy(side(euler(0, 0, lerp(-177, -4 - flap * 0.16, open), 'XYZ')));
    }
    for (const x of nodes) place(x.node, x.chain.reduce((a, c) => a.multiply(M[c]), new THREE.Matrix4()).multiply(x.rest));
    for (const L of legs) { // two-bone IK: the hip rides on the body, the ankle stays where it is unless the foot is lifted
      const f = feet[L.key], h = vec(L.h).applyMatrix4(body), a = vec(L.a); if (f) a.add(vec(f.move)); const d = a.clone().sub(h), D0 = Math.min(d.length(), L.l1 + L.l2 - 0.01), x = (D0 ** 2 + L.l1 ** 2 - L.l2 ** 2) / (2 * D0), r = Math.sqrt(Math.max(0, L.l1 ** 2 - x ** 2)); d.normalize();
      const p = vec(L.pole); p.addScaledVector(d, -p.dot(d)).normalize(); const k = h.clone().addScaledVector(d, x).addScaledVector(p, r), pole = k.clone().sub(h.clone().lerp(a, 0.5)).toArray(), q1 = frame(a.clone().sub(k).toArray(), pole);
      L.fem.position.copy(h); L.fem.quaternion.copy(frame(k.clone().sub(h).toArray(), pole)); L.tib.position.copy(k); L.tib.quaternion.copy(q1); L.tar.position.copy(a);
      L.tar.quaternion.copy(f ? ID.clone().slerp(q1.multiply(L.q1.clone().invert()), f.k ?? 1).multiply(euler(...(f.bend ?? [0, 0, 0]))) : ID);
    }
  }
  pose();
  // a motion fills `now`; the two hand controls are laid over it, so opening by hand and flying never fight
  let now = {}, wingsUsed = false; const play = (p) => pose((now = p)), overlay = (v) => { const open = Math.max(now.elytraOpen ?? 0, smooth(0, 1, v.Elytra), smooth(0, 0.4, v.Wings)); pose({ ...now, elytraOpen: open, spread: Math.max(now.spread ?? 0, Math.min(v.Wings, open ** 2)), tilt: Math.max(now.tilt ?? 0, 2 * open) }); }; // the wings can never move before the shells are out of the way
  m.control('Elytra', { zh: '鞘翅', part: ['ElytronL', 'ElytronR'], kind: 'toggle', time: 1.1, names: ['打開鞘翅', '合上鞘翅'], hint: '點鞘翅，看下面摺起來的後翅', when: (v) => v.Wings < 0.05, why: '先把後翅收好，鞘翅才合得起來', sound: 'slide', sound2: 'clack' }, (_, v) => { overlay(v); if (!wingsUsed) now = {}; });
  m.control('Wings', { zh: '後翅', part: ['HindWingL', 'HindWingR'], kind: 'toggle', time: 1.6, names: ['展開後翅', '摺回後翅'], when: (v) => v.Elytra > 0.95, why: '後翅收在鞘翅下面，先打開鞘翅', sound: 'slide' }, (_, v) => { wingsUsed = true; overlay(v); now = {}; });

  const pulse = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t)); // up between a and b, down between c and d
  m.motion('Fly', { zh: '展翅', period: 6, sounds: [{ t: 0.2, kind: 'slide' }, { t: 1.7, kind: 'whirr' }, { t: 5.75, kind: 'clack' }], hint: '開鞘翅、展後翅、振翅，再原樣收回' }, (t) => {
    const o = pulse(t, 0.2, 1.1, 5.0, 5.8), w = pulse(t, 0.7, 1.8, 4.2, 5.2), b = pulse(t, 1.6, 2.1, 4.0, 4.4), f = Math.sin((t - 1.6) * TAU * 3.25);
    play({ elytraOpen: o, spread: w, flap: b * (34 * f - 4), lift: 0.9 * o + 0.25 * b * f, tilt: 3 * o, head: euler(-4 * o, 0, 0), feeler: { 1: euler(-8 * o, 14 * o, 0), [-1]: euler(-8 * o, -14 * o, 0) } });
  });
  m.motion('Idle', { zh: '探路', period: 6 }, (t) => {
    const k = t / 6 * TAU, a = pulse(t, 0.5, 1.2, 3.0, 3.8), b = pulse(t, 3.6, 4.1, 5.0, 5.6), S1 = Math.sin(k), S3 = Math.sin(k * 3), env = pulse(t, 0, 0.6, 5.4, 6);
    play({ sway: -0.35 * a + 0.3 * b, lift: 0.18 * (1 - Math.cos(k)), tilt: 0.8 * a, head: euler(3 * S1, 5 * S1 * env, 2 * S3 * env), feeler: { 1: euler(9 * Math.sin(k * 4) * env, 12 * S3 * env, 0), [-1]: euler(9 * Math.sin(k * 5) * env, 12 * Math.sin(k * 2) * env, 0) },
      feet: { FrontL: { move: [2.5 * a + 1.4 * a * S3, 6.5 * a + 1.3 * a * Math.sin(k * 5), 4 * a + 1.6 * a * Math.sin(k * 4)], bend: [20 * a * Math.sin(k * 5), 0, 0] }, MidR: { move: [-0.8 * b, 2.4 * b, 2.6 * b], bend: [0, 0, 8 * b] } } });
  });
  // the lab keeps each mesh's material in userData, and the GLB exporter would write that out as text, textures included (17 MB): say nothing
  m.root.traverse((o) => { if (o.isMesh) o.material.toJSON = () => undefined; });
  return m;
}
