// 黑松盆栽: trunk, roots and branches are one distance-field skin with bark on its own coordinates; twigs grow to the shoots by
// space colonisation; every shoot is an instanced tuft of real needles. Trunk line, pads and shoot positions come from sheet.js.
import * as K from '../../kit/index.js';
import sheet, { D, trunkLine, trunkAt, branchLine, rootLine, clumps, tufts, soilY } from './sheet.js';
import { limb, skin, splitSkin, locate, distTo, twigs, cells, noise2 } from './grow.js';
const { THREE, mat, mesh, group, xf, merge, lerp, clamp, smooth, range, rng, TAU, RAD } = K;

const PINE = { cell: 0.255, pairs: 15, width: 0.118 };              // mesh size of the bark skin; needle pairs per shoot; needle thickness (cm)
const BARK = { size: 768, depth: 0.095, max: 0.28 };             // relief as a share of the limb's radius, and its limit (cm)

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), col = (c) => new THREE.Color(c), wob = K.noise(21);

  // ---------------------------------------------------------------- 1. rough masses
  const lump = (c, r) => xf(K.ball(1, 12), { p: c, s: r }), S = D.stand, B = D.pot;
  m.block(xf(K.box(S.w, S.slab, S.d), { p: [0, S.h - S.slab / 2, 0] }), ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => xf(K.box(2.4, S.h - S.slab, 2.4), { p: [x * (S.w / 2 - 2.7), (S.h - S.slab) / 2, z * (S.d / 2 - 2.7)] })), xf(K.box(B.w - 2, B.y1 - B.y0 - 1, B.d - 2), { p: [0, (B.y0 + B.y1) / 2 + 0.5, 0] }),
    K.sweep(D.trunk.map((p) => p.slice(0, 3)), { r: (t) => trunkLine(t)[3], seg: 14, ring: 9 }), ...D.pads.map((P) => K.sweep(branchLine(P).map((p) => p.slice(0, 3)), { r: P.r[0] * 0.8, seg: 6, ring: 6 })), ...D.pads.map((P) => lump([P.c[0], P.c[1] + P.h * 0.42, P.c[2]], [P.rx * 0.95, P.h * 0.55, P.rz * 0.95])));

  // ---------------------------------------------------------------- 2. bark and dead wood: one height field drives mesh, normal map and colour
  const bark = barkMaps(BARK.size), dead = deadMaps(512);
  const barkMat = K.mat.paint('#ffffff', { vertexColors: true, map: bark.color, normalMap: bark.normal, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.93, specularIntensity: 0.35 });
  const deadMat = K.mat.paint('#ffffff', { vertexColors: true, map: dead.color, normalMap: dead.normal, normalScale: new THREE.Vector2(1.3, 1.3), roughness: 0.8 }); for (const t of [dead.color, dead.normal]) t.repeat.set(2, 2);

  // ---------------------------------------------------------------- 3. limbs. Each has its own coordinates (length, angle) for the bark to follow
  const trunk = limb('trunk', D.trunk, { n: 60 }), J = Object.fromEntries(D.pads.map((P) => [P.id, trunkLine(trunkAt(P.id === 'Crown' ? 53 : P.y)).slice(0, 3)]));
  const branches = D.pads.map((P) => limb(P.id, branchLine(P), { n: 18, k: P.id === 'Crown' ? 0.3 : 0.9 + P.r[0] * 0.5, around: 1 }));
  const roots = D.roots.map((r, i) => limb(`root${i}`, rootLine(r), { n: 14, k: 1.5, around: 1 })), jin = limb('jin', D.jin.path.slice(0, 4).map((p, i) => [...p, D.jin.r[i]]), { n: 14, k: 0.8, around: 1 });
  const limbs = [trunk, ...branches, ...roots, jin], JIN = limbs.length - 1;

  const cell = PINE.cell / Math.min(1, detail) ** 0.5, body = skin(limbs, [[-17, 26], [14.6, 60], [-15, 13]], cell);
  const pos = body.attributes.position, nor = body.attributes.normal, N = pos.count, mask = new Float32Array(N), owner = new Uint8Array(N), weight = new Float32Array(N), shade = new Float32Array(N);
  const shari = K.table(D.shari), scars = [[36.4, 62, 1.0], [21.0, 20, 1.15], [43.6, 150, 0.7]].map(([y, a, r]) => { const c = trunkLine(trunkAt(y)); return { p: [c[0] + Math.cos(a * RAD) * c[3], y, c[2] + Math.sin(a * RAD) * c[3]], r }; }); // healed pruning cuts
  for (let i = 0; i < N; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)]; let a = Infinity, b = Infinity, w = 0; limbs.forEach((L, k) => { const d = distTo(L, p); if (d < a) { b = a; a = d; w = k; } else if (d < b) b = d; });
    const q = locate(limbs[w], p), own = smooth(0, 0.7, b - a), r = q.r; owner[i] = w; // own: 0 on the line where two limbs meet, so the relief dies out there
    // bare wood: the shari strip on the trunk (degrees -> cm) and the whole jin
    let bare = -9; if (w === 0 && p[1] > D.shari[0][0] - 1 && p[1] < D.shari.at(-1)[0] + 1) { const [deg, half] = shari(p[1]), at = Math.atan2(p[2] - q.c[2], p[0] - q.c[0]) / RAD; bare = (half - Math.abs(at - deg)) * RAD * r + 0.34 * wob(p[0] * 0.8, p[1] * 0.55, p[2] * 0.8) - (p[1] < D.shari[0][0] || p[1] > D.shari.at(-1)[0] ? 1 : 0); }
    if (w === JIN || (w === 0 && p[1] > 21 && p[1] < 28)) bare = Math.max(bare, distTo(trunk, p) - distTo(jin, p) + 0.55 + 0.25 * wob(p[0], p[1], p[2])); mask[i] = clamp(bare, -4, 4);
    const h = bark.at(q.u, q.a / TAU * limbs[w].around), thick = 1 - smooth(-0.35, 0.05, bare), rootish = w > branches.length ? 0.5 : 1;
    let d = (h - 0.55) * Math.min(BARK.max, BARK.depth * r) * 1.5 * own * thick; // plates
    d += own * rootish * r * (0.055 * Math.sin(q.a * 3 + q.s * 0.22 + 1) + 0.13 * wob(p[0] * 0.24, p[1] * 0.2, p[2] * 0.24) + 0.05 * wob(p[0] * 0.7, p[1] * 0.5, p[2] * 0.7)); // muscle: a trunk is never round
    for (const s of scars) { const e = Math.hypot(p[0] - s.p[0], p[1] - s.p[1], p[2] - s.p[2]) / s.r; if (e < 2) d += s.r * (0.26 * Math.exp(-(((e - 0.85) / 0.28) ** 2)) - 0.3 * Math.exp(-((e / 0.5) ** 2))); }
    d += 0.17 * Math.exp(-(((bare + 0.22) / 0.2) ** 2)) - 0.3 * smooth(-0.05, 0.7, bare) * (w === JIN ? 0.25 : 1); // bark rolls up at the edge of the wound, the wood lies lower
    if (bare > 0) d += 0.09 * wob(q.a * 5, q.s * 0.35, 3) * Math.min(1, r);
    shade[i] = clamp(0.35 + h * 0.8); if (w > 0 && w <= branches.length) weight[i] = smooth(0.6, 3.6, q.s); // how far it follows its branch
    pos.setXYZ(i, p[0] + nor.getX(i) * d, p[1] + nor.getY(i) * d, p[2] + nor.getZ(i) * d);
  }
  body.computeVertexNormals(); const [barkSkin, bareWood] = splitSkin(body, mask, owner, limbs);
  const green = col('#6f8a45'), warm = col('#ecd8c6'), pale = col('#ffffff'), tone = new THREE.Color();
  K.tint(barkSkin.geometry, ([x, y, z], nn) => { const damp = smooth(20.5, 16.2, y + wob(x * 0.6, y * 0.6, z * 0.6) * 2.4) * (0.35 + 0.65 * smooth(-0.2, 0.7, nn[1])); return tone.copy(pale).lerp(warm, clamp(0.4 + wob(x * 0.3, y * 0.3, z * 0.3))).lerp(green, damp * 0.75).multiplyScalar(lerp(0.78, 1, smooth(-0.8, 0.5, nn[1])) * lerp(0.86, 1.05, smooth(18, 40, y))).clone(); });
  K.tint(bareWood.geometry, ([x, y, z]) => tone.set('#ffffff').lerp(col('#b99a78'), smooth(0.35, -0.3, wob(x * 0.9, y * 0.35, z * 0.9) + 0.12) * 0.55).clone());

  // skeleton: a root bone, and one bone per branch at its joint on the trunk, so a swaying branch bends out of the trunk without a gap
  const bone = (p, name) => { const b = new THREE.Bone(); b.position.set(...p); b.name = name; return b; }, base = bone(D.trunk[0].slice(0, 3), 'TrunkBone'), joints = D.pads.map((P) => { const b = bone(J[P.id].map((v, k) => v - D.trunk[0][k]), `${P.id}Bone`); base.add(b); return b; });
  const si = [], sw = []; for (const [i, j, t] of barkSkin.from) { const v = t < 0.5 ? i : j, w = weight[v]; si.push(0, w > 0 ? owner[v] : 0, 0, 0); sw.push(1 - w, w, 0, 0); }
  barkSkin.geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); barkSkin.geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const barkMesh = new THREE.SkinnedMesh(barkSkin.geometry, barkMat); barkMesh.name = 'Bark'; barkMesh.add(base); barkMesh.updateMatrixWorld(true); barkMesh.bind(new THREE.Skeleton([base, ...joints])); barkMesh.frustumCulled = false;
  m.part('Trunk', { zh: '樹幹、根盤與主枝', step: 'form', tech: '距離場融合＋沿枝座標的樹皮起伏', explode: [0, 3, 0], note: '17 條變徑曲線融成一張皮；樹皮的高度場同時推網格、產生法線與顏色，所以裂縫對得上' }, barkMesh);
  m.part('Shari', { zh: '舍利（剝皮露出的白木）', step: 'form', tech: '同一張皮沿遮罩切開', explode: [0, 3, 0], note: '白木比樹皮低 0.3 cm，邊緣的樹皮往外捲，像傷口癒合' }, mesh(bareWood.geometry, deadMat));
  // jin: the thick stub belongs to the skin; the splintered end is thinner than the skin's grid, so it is swept
  const [j2, j3, j4] = D.jin.path.slice(2), splinter = (path, r0, r1, a) => K.sweep(path, { r: (t) => lerp(r0, r1, t ** 0.8), seg: n(26, 8), ring: n(12, 6), shape: (t, r) => range(n(12, 6), (i) => { const q = TAU * i / n(12, 6), k = r * (1 + 0.2 * Math.sin(q * 3 + a + t * 3) + 0.1 * Math.sin(q * 7 + a)); return [Math.cos(q) * k, Math.sin(q) * k * 0.86]; }) });
  const mid = j2.map((v, k) => lerp(v, j3[k], 0.6)), splinters = merge(splinter([j2, j3, j4, [j4[0] - 1.1, j4[1] + 0.1, j4[2] + 0.2]], 0.52, 0.05, 1), splinter([mid, [mid[0] - 0.9, mid[1] + 1.2, mid[2] + 0.3], [mid[0] - 1.3, mid[1] + 2.7, mid[2] + 0.9]], 0.34, 0.04, 2), splinter([j3, [j3[0] - 1.2, j3[1] - 0.6, j3[2] + 0.1], [j3[0] - 2.3, j3[1] - 0.8, j3[2] - 0.4]], 0.27, 0.03, 4)); K.tint(splinters, () => '#fbf6ec');
  m.part('Jin', { zh: '神枝裂端', step: 'detail', tech: '掃掠：帶稜的變徑截面', explode: [0, 3, 0] }, mesh(splinters, deadMat));

  // ---------------------------------------------------------------- 4. foliage pads: twigs grown to the shoots, needles instanced on them
  const twigMat = K.mat.paint('#ffffff', { vertexColors: true, roughness: 0.9 }), needleMat = K.mat.paint('#ffffff', { vertexColors: true, roughness: 0.52, specularIntensity: 0.45 }), candleMat = K.mat.paint('#ffffff', { vertexColors: true, roughness: 0.7 });
  const pairs = n(PINE.pairs, 6), kinds = range(4, (i) => tuftGeometry(31 + i, pairs, PINE.width * Math.min(1.8, 1 / Math.sqrt(detail)))), candle = candleGeometry(n(5, 3)); let shoots = 0;
  const pads = D.pads.map((P, pi) => {
    const at = J[P.id], line = branches[pi].P, end = line.at(-1), under = (x, z) => P.c[1] + (x - P.c[0]) * P.slope[0] + (z - P.c[2]) * P.slope[1], T = tufts(P), q = rng(P.seed + 7); shoots += T.length;
    // the branch carries on into the pad as its spine, thick enough to come out of the bark skin flush
    const spine = [line.at(-4), line.at(-2), end, ...[0.35, 0.7, 1].map((t) => [lerp(end[0], P.c[0], t), lerp(end[1], under(P.c[0], P.c[2]) + (P.h > 6 ? 1.6 : 0.7), t), lerp(end[2], P.c[2], t)])].map((p) => p.slice(0, 3));
    const wood = twigs(spine, T.map((t) => t.p.map((v, k) => v - t.dir[k] * 0.35)), { root: P.r[1] * 1.02, low: under, seed: P.seed });
    const geo = merge(...wood.map((c, i) => K.sweep(c.map((p) => p.slice(0, 3)), { r: (t) => { const x = t * (c.length - 1), k = Math.min(c.length - 2, Math.floor(x)); return lerp(c[k][3], c[k + 1][3], x - k); }, seg: Math.max(3, Math.round(c.length * (i ? 1.4 : 2.4) * Math.min(1, detail))), ring: i ? (c[0][3] > 0.15 ? 5 : 3) : n(9, 6), caps: false })));
    K.tint(geo, ([x, y, z]) => tone.set('#4f4238').lerp(col('#7a6250'), clamp(0.5 + wob(x, y, z))).multiplyScalar(0.8 + 0.3 * wob(x * 3, y * 3, z * 3)).clone());
    const lists = kinds.map(() => []), buds = []; T.forEach((t, i) => {
      const Q = K.aim(t.dir).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), q() * TAU)), s = q.range(0.84, 1.08) * lerp(0.94, 1.02, t.lit), M = K.mat4({ p: t.p.map((v, k) => v - at[k] - t.dir[k] * 0.3), q: Q, s: [s, s, s] });
      const old = q() < 0.02, c = col('#36534f').lerp(col('#ffffff'), clamp(smooth(0.25, 1, t.lit) + q.range(-0.16, 0.12))).multiply(col(q.pick(['#ffffff', '#dcf0e4', '#d5efe9', '#fff3c8']))); if (old) c.set('#ffc98a'); lists[i % kinds.length].push({ m: M, color: c });
      if (t.lit > 0.62 && q() < 0.24) for (let k = 0; k < (q() < 0.35 ? 2 : 1); k++) buds.push({ m: K.mat4({ p: t.p.map((v, d) => v - at[d] + t.dir[d] * 0.15), q: K.aim([t.dir[0] * 0.5 + q.range(-0.25, 0.25), 1, t.dir[2] * 0.5 + q.range(-0.25, 0.25)]), s: q.range(0.75, 1.25) }), color: q.pick(['#ffffff', '#fff2d2', '#f2ffd9']) });
    });
    const out = new THREE.Vector3(P.c[0] - 0.5, 0, P.c[2]).multiplyScalar(0.62), inner = m.part(`Pad${P.id}`, { zh: `葉片：${P.zh}`, step: 'part', tech: '空間殖民長小枝＋針葉陣列', at, explode: [out.x * 1.1, 5 + (P.c[1] - 30) * 0.5, out.z * 1.5], note: `${T.length} 個芽、${wood.length} 段小枝` });
    inner.add(mesh(xf(geo, { p: at.map((v) => -v) }), twigMat, `${P.id}Twigs`), ...kinds.map((g, i) => K.instances(g, needleMat, lists[i], `${P.id}Needles${i}`)), buds.length ? K.instances(candle, candleMat, buds, `${P.id}Candles`) : null);
    return inner;
  });

  // ---------------------------------------------------------------- 5. pot
  const rim = B.w / 2 - B.draft, yf = B.y0 + B.foot, footLine = K.rrect(B.w - 2 * B.draft, B.d - 2 * B.draft, B.corner - 1.2, n(8, 3)), glaze = glazeMap();
  const glazeMat = K.mat.lacquer('#ffffff', { vertexColors: true, map: glaze, roughness: 0.34, clearcoat: 0.9, clearcoatRoughness: 0.16, normalMap: K.bump('rough', { strength: 0.35, repeat: [1.2, 1.2] }, 12, 4, 4), normalScale: new THREE.Vector2(0.35, 0.35) }), clay = K.mat.paint('#4c2d23', { roughness: 0.92, normalMap: K.bump('rough', { strength: 1.2, repeat: [3, 3] }, 5, 16, 4) });
  const wall = [[0.12, yf + 0.18], [0.26, yf + 0.3], [0.34, yf + 0.55], [0.36, yf + 0.85], [0.56, yf + 0.95], [0.64, yf + 1.12], [0.6, yf + 1.3], [0.46, yf + 1.42], [0.56, yf + 2], [0.8, yf + 3], [0.98, yf + 4], [1.04, B.y1 - 1.35], [1.14, B.y1 - 1.12], [1.6, B.y1 - 0.98], [1.84, B.y1 - 0.86], [1.9, B.y1 - 0.66], [1.9, B.y1 - 0.36], [1.8, B.y1 - 0.12], [1.56, B.y1], [1.1, B.y1], [0.9, B.y1 - 0.12], [0.84, B.y1 - 0.4], [0.74, B.y1 - 2.4], [-0.5, yf + 0.6]];
  const glazed = K.boxUV(K.mould(footLine, wall, { cap: false, crease: 60 }), 18);
  K.tint(glazed, ([x, y, z], nn) => { // glaze runs thin on the edges (clay shows through) and pools in the hollows
    const edge = Math.max(Math.exp(-(((y - B.y1 + 0.06) / 0.14) ** 2)), Math.exp(-(((y - yf - 1.12) / 0.16) ** 2)) * 0.8, Math.exp(-(((y - B.y1 + 0.84) / 0.1) ** 2)) * 0.6), pool = Math.max(Math.exp(-(((y - yf - 0.7) / 0.2) ** 2)), Math.exp(-(((y - yf - 1.6) / 0.28) ** 2)) * 0.6, Math.exp(-(((y - B.y1 + 1.35) / 0.3) ** 2)) * 0.8); return tone.set('#ffffff').lerp(col('#c79a78'), edge * 0.75).lerp(col('#54708a'), pool * 0.75).clone(); });
  const hole = (x) => K.circlePts(1.1, n(24, 10), x, 0), slab = xf(K.extrude(K.rrect(B.w - 2 * B.draft, B.d - 2 * B.draft, B.corner - 1.2, 5), 0.7, { bevel: 0.12, holes: [hole(-8), hole(8)] }), { r: [-90, 0, 0], p: [0, yf + 0.3, 0] });
  m.part('Pot', { zh: '盆身', step: 'form', tech: '線腳：剖面沿圓角長方形走一圈', explode: [0, -12, 0], note: '釉在稜線變薄露出胎色，在凹處積厚；盆底有兩個排水孔' }, mesh(glazed, glazeMat), mesh(merge(slab, K.mould(footLine, [[-0.5, yf - 0.04], [-0.02, yf - 0.02], [0.1, yf + 0.06], [0.13, yf + 0.2]], { cap: false })), clay));
  m.part('PotFeet', { zh: '雲足', step: 'part', tech: '放樣：沿盆角走的雲形托足', explode: [0, -17, 0] }, mesh(merge(...[0, 1, 2, 3].map((k) => cloudFoot(k, B, yf, n))), clay));

  // ---------------------------------------------------------------- 6. soil, moss, gravel, stones
  const inside = K.rrect(B.w - 2 * B.draft + 1.6, B.d - 2 * B.draft + 1.6, B.corner - 0.6, 6), ring = K.even([...inside, inside[0]], n(100, 40) + 1).slice(0, -1), st = D.stone, inlet = [[st.x, st.z, st.r * 0.8], [7.9, 4.6, 1.0], [13.6, 5.3, 0.8]];
  const mossy = (x, z) => { const e = Math.max(Math.abs(x) / (B.w / 2 - 2), Math.abs(z) / (B.d / 2 - 2)); return 0.24 + 0.9 * wob(x * 0.19 + 7, z * 0.19, 5) + 0.35 * wob(x * 0.6, z * 0.6, 9) + 0.55 * Math.exp(-((x + 6) ** 2 + z * z) / 60) - 0.75 * smooth(0.74, 0.98, e) - 0.7 * Math.exp(-((x - 3) ** 2 + (z - 9) ** 2) / 26); };
  const cushion = (x, z) => { const k = mossy(x, z); return k > 0 ? 0.5 * Math.sqrt(clamp(k * 2.2)) + 0.34 * Math.abs(wob(x * 0.55, z * 0.55, 2)) + 0.12 * wob(x * 1.7, z * 1.7, 3) : 0.06 * wob(x * 2.4, z * 2.4, 8); }, ground = (x, z) => soilY(x, z) + cushion(x, z);
  const land = K.surface((u, v) => { const [x, z] = ring[Math.round(v * ring.length) % ring.length], k = u ** 0.85; return [x * k - 0.001, ground(x * k, z * k), z * k]; }, n(46, 16), ring.length, { closeV: true, flip: false }), moss = [col('#222c18'), col('#424f28'), col('#6c7a45')], earth = [col('#241c17'), col('#4a3b30')];
  if (land.attributes.normal.getY(10) < 0) { const i = land.index.array; for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]; land.computeVertexNormals(); }
  K.tint(land, ([x, , z]) => { const k = mossy(x, z), f = clamp(0.5 + wob(x * 0.9, z * 0.9, 1) + 0.6 * wob(x * 3.5, z * 3.5, 4)); return k > 0.02 ? tone.copy(moss[0]).lerp(moss[1], clamp(f * 1.1 * smooth(0, 0.25, k) + 0.1)).clone() : tone.copy(earth[0]).lerp(earth[1], f).clone(); });
  K.boxUV(land, 5);
  m.part('Soil', { zh: '盆土與苔丘', step: 'form', tech: '高度場：土丘＋苔墊', explode: [0, -5, 0] }, mesh(land, K.mat.paint('#ffffff', { vertexColors: true, roughness: 1, specularIntensity: 0.2, normalMap: K.bump('rough', { strength: 3.4 }, 3, 24, 4) })));
  const qs = rng(77), sprigs = [], pebbles = [], spot = () => [qs.range(-1, 1) * (B.w / 2 - B.draft - 0.2), qs.range(-1, 1) * (B.d / 2 - B.draft - 0.2)], clear = (x, z) => inlet.every(([a, b, r]) => Math.hypot(x - a, z - b) > r) && Math.hypot(x + 5.6, z + 0.5) > 3.4;
  for (let i = 0; i < n(6000, 1500); i++) { const [x, z] = spot(), k = mossy(x, z); if (k < 0.05 || !clear(x, z)) continue; const s = qs.range(0.7, 1.5); sprigs.push({ m: K.mat4({ p: [x, ground(x, z) - 0.05, z], q: K.aim([qs.range(-0.6, 0.6), 1, qs.range(-0.6, 0.6)]), s: [s, s * qs.range(0.8, 1.5), s] }), color: tone.copy(moss[1]).lerp(moss[2], qs()).lerp(moss[0], qs() * 0.4).getHex() }); }
  m.part('Moss', { zh: '苔的絨毛', step: 'detail', tech: '陣列：三面小錐', explode: [0, -5, 0] }, K.instances(sprig(), K.mat.paint('#ffffff', { roughness: 0.95, specularIntensity: 0.2 }), sprigs));
  const grit = range(3, (i) => rock(50 + i, 0, 1, 5));
  const gravel = grit.map(() => []); for (let i = 0; i < 2600 && pebbles.length < n(520, 150); i++) { const [x, z] = spot(); if (mossy(x, z) > -0.02 || !clear(x, z)) continue; const s = qs.range(0.13, 0.34); pebbles.push(1); gravel[i % 3].push({ m: K.mat4({ p: [x, soilY(x, z) + s * 0.35, z], r: [qs.range(-40, 40), qs() * 360, qs.range(-40, 40)], s: [s * qs.range(1, 1.4), s * qs.range(0.6, 0.9), s] }), color: qs.pick(['#a99f8e', '#8f8676', '#bdb3a1', '#776f63', '#947b64', '#665f56']) }); }
  m.part('Gravel', { zh: '化妝砂', step: 'detail', tech: '陣列：不規則小石', explode: [0, -5, 0] }, ...grit.map((g, i) => K.instances(g, K.mat.paint('#ffffff', { roughness: 0.85 }), gravel[i])));
  const stoneAt = (seed, r, h, [x, z], turn) => xf(rock(seed, n(10, 5), h / r / 1.5, 9), { r: [0, turn, 0], s: r, p: [x, soilY(x, z) + h * 0.2, z] }), stones = merge(stoneAt(5, st.r, st.h, [st.x, st.z], 20), stoneAt(8, 1.15, 1.2, [7.9, 4.6], 70), stoneAt(12, 0.85, 0.75, [13.8, 5.4], 10));
  K.tint(stones, ([x, y, z], nn) => tone.set('#565b5b').lerp(col('#8f8f87'), clamp(0.45 + wob(x * 0.8, y * 0.8, z * 0.8) + 0.5 * wob(x * 3, y * 3, z * 3))).lerp(col('#6e8040'), smooth(17.6, 16.2, y + wob(x, y, z)) * 0.7 + smooth(0.8, 1, nn[1]) * 0.2).clone());
  const blades = range(n(16, 8), (i) => { const a = TAU * i / 16 + qs.range(-0.3, 0.3), L = qs.range(1.5, 2.9), b = [8.6 + Math.cos(a) * 0.2, 2.0 + Math.sin(a) * 0.2], y = soilY(...b) + 0.2; return K.sweep(range(5, (k) => { const t = k / 4; return [b[0] + Math.cos(a) * L * 0.62 * t ** 1.5, y + L * (t * 1.05 - 0.55 * t * t), b[1] + Math.sin(a) * L * 0.62 * t ** 1.5]; }), { r: (t) => 0.085 * (1 - t ** 3) + 0.004, seg: 7, ring: 4, shape: (t, r) => [[-r, 0], [0, r * 0.3], [r, 0], [0, -r * 0.3]], caps: false }); });
  m.part('Stones', { zh: '景石與玉龍草', step: 'detail', tech: '切面石：多個半空間削出稜面', explode: [6, 0, 4] }, mesh(stones, K.mat.paint('#ffffff', { vertexColors: true, roughness: 0.88, normalMap: K.bump('rough', { strength: 1.6, repeat: [1, 1] }, 4, 10, 5) })), mesh(merge(...blades), K.mat.paint('#4d6b36', { roughness: 0.55, side: THREE.DoubleSide })));

  // ---------------------------------------------------------------- 7. stand
  stand(m, n);

  // ---------------------------------------------------------------- motion: every branch turns about its own joint, long ones slower and later
  const sway = D.pads.map((P, i) => { const long = Math.hypot(P.c[0] - J[P.id][0], P.c[2] - J[P.id][2]); return { a: lerp(1.5, 0.85, clamp(long / 20)), f: i * 1.9, g: i * 2.7 + 1 }; });
  m.motion('Breeze', { zh: '微風', period: 6 }, (t) => { const w = t / 6 * TAU, s = (k, f) => Math.sin(k * w + f) - Math.sin(f); sway.forEach(({ a, f, g }, i) => { const z = a * RAD * (0.75 * s(1, f) + 0.35 * s(2, g)), x = a * RAD * (0.5 * s(1, g) + 0.3 * s(3, f)); // s is 0 at t = 0: the loop starts from rest
      pads[i].rotation.set(x, 0, z); joints[i].rotation.set(x, 0, z); }); });
  // the kit keeps each mesh's material in userData, and the GLB exporter would write it out as text, pictures included: leave it out
  m.root.traverse((o) => { if (o.isMesh) o.material.toJSON = () => undefined; });
  return m;
}

// ================================================================== textures
/** Black-pine bark: thick plates split by dark furrows; each plate is a stack of thin flakes and is tilted a little. u runs along the limb. */
function barkMaps(size) {
  const big = cells(3, 7, 3, 0.98), fine = cells(8, 19, 8), nz = noise2(4), H = new Float32Array(size * size), id = new Float32Array(size * size), crack = new Float32Array(size * size);
  for (let y = 0, k = 0; y < size; y++) for (let x = 0; x < size; x++, k++) {
    const u = x / size, v = y / size, wu = u + 0.05 * nz.fbm(u * 6, v * 6, 6, 6, 3), wv = v + 0.05 * nz.fbm(u * 4 + 40, v * 9 + 7, 4, 9, 4), a = big(wu, wv), b = fine(wu + 0.4 * (wv - v), wv), rag = nz.fbm(u * 14, v * 22, 14, 22, 3), plate = smooth(0.02 + 0.05 * nz(u * 5, v * 6, 5, 6), 0.2 + 0.16 * nz(u * 3, v * 5 + 2, 3, 5), a.edge + 0.13 * rag), flake = smooth(0.0, 0.2, b.edge + 0.12 * rag), grain = nz.fbm(u * 12, v * 48, 12, 48, 4);
    H[k] = clamp(plate * (0.44 + 0.2 * a.id + 0.16 * a.dx - 0.14 * a.dy + 0.24 * b.id * flake + 0.07 * flake) + 0.09 * grain + 0.03, 0, 1); id[k] = 0.6 * a.id + 0.4 * b.id; crack[k] = plate * (0.55 + 0.45 * flake);
  }
  const pick = (u, v) => { const x = Math.min(size - 1, Math.floor(u * size)), y = Math.min(size - 1, Math.floor(v * size)); return y * size + x; }, T = ['#17110e', '#4e382c', '#72665b', '#958a7e', '#b4ab9f'].map(K.rgb);
  const color = K.texture(K.pixels(size, size, (u, v) => { const k = pick(u, v), h = H[k], g = nz.fbm(u * 16, v * 40, 16, 40, 3); let c = K.mix(T[0], T[1], smooth(0.02, 0.42, h)); c = K.mix(c, T[2], smooth(0.35, 0.62, h) * crack[k]); c = K.mix(c, T[3], smooth(0.55, 0.9, h + id[k] * 0.2 + g * 0.25)); c = K.mix(c, T[4], clamp(smooth(0.78, 1, id[k]) * 0.4 * crack[k])); return c.map((x) => x * (0.92 + g * 0.22)); }), { color: true });
  const normal = K.texture(K.normals(size, size, (u, v) => H[pick(u, v)], 9));
  const at = (u, v) => { const x = ((u % 1) + 1) % 1 * size, y = (((1 - v) % 1) + 1) % 1 * size; let s = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) s += H[((Math.floor(y) + j * 5 + size) % size) * size + (Math.floor(x) + i * 5 + size) % size]; return s / 25; }; // softened to what the mesh can carry
  return { color, normal, at };
}
/** Weathered wood: fine silver grain with dark checks, along u. */
function deadMaps(size) {
  const nz = noise2(14), h = (u, v) => { const w = nz.fbm(u * 3, v * 5, 3, 5, 3) * 0.5; return clamp(0.62 + 0.5 * nz(u * 3 + 9, v * 26 + w * 6, 3, 26) + 0.3 * nz(u * 6, v * 70, 6, 70) - 0.9 * smooth(0.35, 0.6, nz(u * 4, v * 18 + 3 + w * 4, 4, 18)), 0, 1); }, T = ['#5c4736', '#b5a48d', '#e9e0d0'].map(K.rgb);
  return { color: K.texture(K.pixels(size, size, (u, v) => { const k = h(u, v); return K.mix(K.mix(T[0], T[1], smooth(0, 0.35, k)), T[2], smooth(0.3, 0.85, k)); }), { color: true }), normal: K.texture(K.normals(size, size, h, 5)) };
}
/** Sea-cucumber glaze: deep blue with milky streaks that ran down in the kiln, and fine specks. */
function glazeMap() {
  const nz = noise2(6), T = ['#17303f', '#2f5a70', '#7fa7b3', '#3a2f28'].map(K.rgb);
  return K.texture(K.pixels(640, 640, (u, v) => { const w = nz.fbm(u * 5, v * 5, 5, 5, 3), s = nz.fbm(u * 24 + w * 0.9, v * 3, 24, 3, 4), f = nz(u * 170, v * 130, 170, 130), c = K.mix(T[0], T[1], smooth(-0.45, 0.25, s + w * 0.6)); return K.mix(K.mix(c, T[2], smooth(0.05, 0.75, s + w * 0.6 + f * 0.16) * 0.55), T[3], smooth(0.62, 0.9, f) * 0.45); }), { color: true });
}

// ================================================================== foliage pieces
/** A shoot: needle pairs in a spiral round its axis (+y), spread wide below and steep at the tip. Normals lean outward, so a pad shades like one soft body. */
function tuftGeometry(seed, pairs, width) {
  const q = rng(seed), pos = [], nor = [], color = [], idx = [], base = new THREE.Color('#0d1f1a'), tip = new THREE.Color('#77995a'), V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (let i = 0; i < pairs; i++) {
    const t = (i + 0.5) / pairs, a = i * 2.39996 + q.range(-0.25, 0.25), open = lerp(68, 10, t ** 0.85) * RAD + q.range(-0.1, 0.1), from = V(Math.cos(a) * 0.05, lerp(0, 0.42, t), Math.sin(a) * 0.05), dir = V(Math.cos(a) * Math.sin(open), Math.cos(open), Math.sin(a) * Math.sin(open)), side = V(0, 1, 0).cross(dir).normalize();
    for (const k of [-1, 1]) { // the two needles of a fascicle
      const L = D.needle * q.range(0.74, 1.04), d = dir.clone().applyAxisAngle(side, q.range(-0.05, 0.05)).addScaledVector(side, k * q.range(0.05, 0.13)).normalize(), x = V(0.3, 1, 0.2).cross(d).normalize(), y = d.clone().cross(x), end = from.clone().addScaledVector(d, L), v0 = pos.length / 3, tint = q.range(0.8, 1.05);
      for (let j = 0; j < 3; j++) { const c = TAU * j / 3, o = x.clone().multiplyScalar(Math.cos(c)).addScaledVector(y, Math.sin(c)), p = from.clone().addScaledVector(o, width / 2); pos.push(...p); nor.push(...o.multiplyScalar(0.6).addScaledVector(d, 0.3).add(V(0, 0.55, 0)).normalize()); color.push(...base.clone().multiplyScalar(tint).toArray()); }
      pos.push(...end); nor.push(...d.clone().multiplyScalar(0.6).add(V(0, 0.6, 0)).normalize()); color.push(...tip.clone().multiplyScalar(tint).toArray()); for (let j = 0; j < 3; j++) idx.push(v0 + j, v0 + (j + 1) % 3, v0 + 3);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); return g;
}
/** Candle: this year's shoot before the needles open. */
function candleGeometry(ring) { const g = K.lathe([[0.08, 0], [0.105, 0.35], [0.085, 1.15], [0, 1.6]], { seg: ring, crease: 90 }), a = new THREE.Color('#8f9d5a'), b = new THREE.Color('#dccf9f'); return K.tint(g, ([, y]) => a.clone().lerp(b, smooth(0.1, 0.9, y))); }
const sprig = () => { const g = K.lathe([[0.1, 0], [0, 0.2]], { seg: 3 }), i = g.index.array, p = g.attributes.position, keep = []; for (let k = 0; k < i.length; k += 3) { const t = [i[k], i[k + 1], i[k + 2]]; if (t.filter((v) => p.getY(v) > 0.1).length < 2) keep.push(...t); } g.setIndex(keep); return g; };

// ================================================================== stones, pot feet
/** A stone cut by random planes: keeps crisp facets, unlike a noisy ball. */
function rock(seed, seg, flat = 1, cuts = 9) {
  const q = rng(seed), nz = K.noise(seed), planes = range(cuts, () => { const a = q() * TAU, y = q.range(-0.5, 0.9), k = Math.sqrt(1 - y * y); return [Math.cos(a) * k, y, Math.sin(a) * k, q.range(0.62, 0.9)]; }), g = new THREE.IcosahedronGeometry(1, seg);
  return K.warp(K.soften(g, 180), (p) => { let r = 1; for (const [a, b, c, d] of planes) { const t = p[0] * a + p[1] * b + p[2] * c; if (t > 0.01) r = Math.min(r, d / t); } r *= 1 + 0.07 * nz(p[0] * 2.5, p[1] * 2.5, p[2] * 2.5) + 0.03 * nz(p[0] * 7, p[1] * 7, p[2] * 7); return [p[0] * r, p[1] * r * flat, p[2] * r]; }, seg > 3 ? 32 : 20);
}
/** Bracket foot under corner k of the pot: a band that follows the corner and rises in an ogee at both ends. */
function cloudFoot(k, B, yf, n) {
  const hx = B.w / 2 - B.draft, hz = B.d / 2 - B.draft, R = B.corner - 1.2, arm = 3.4, path = [[hx - R - arm, hz], [hx - R, hz], ...range(7, (i) => { const a = (90 - 15 * i) * RAD; return [hx - R + Math.cos(a) * R, hz - R + Math.sin(a) * R]; }), [hx, hz - R], [hx, hz - R - arm]], N = n(56, 20), pts = K.even(path, N), sx = k % 2 ? -1 : 1, sz = k > 1 ? -1 : 1;
  const rows = pts.map(([x, z], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, s = Math.abs(i / (N - 1) - 0.5) * 2, low = lerp(B.y0, yf - 0.05, smooth(0.62, 0.86, s) * 0.62 + smooth(0.86, 1, s) * 0.38), at = (o, y) => [(x - nx * o) * sx, y, (z - nz * o) * sz], h = yf + 0.05 - low;
    return [at(-0.05, yf + 0.05), at(-0.22, low + h * 0.7), at(-0.3, low + h * 0.4), at(-0.2, low + h * 0.12), at(0, low), at(1.0, low), at(1.15, low + h * 0.3), at(1.15, yf + 0.05)]; });
  return K.loft(rows, { n: N, linear: true });
}

// ================================================================== stand
function stand(m, n) {
  const S = D.stand, y1 = S.h - S.slab, y2 = y1 - S.waist, hx = S.w / 2 - S.inset, hz = S.d / 2 - S.inset, map = K.wood({ base: '#5a2c1e', dark: '#2c120b', light: '#84452f', seed: 5, rings: 6, streak: 0.6 });
  const wood = K.mat.lacquer('#ffffff', { map, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.28 }), panelWood = K.mat.lacquer('#ffffff', { map, roughness: 0.4, clearcoat: 0.55, clearcoatRoughness: 0.26 }), relief = K.mat.lacquer('#5f2c20', { roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 }), down = -26;
  // top: moulded frame round a floating panel
  const edge = K.rrect(S.w, S.d, 0.9, n(5, 2)), frame = K.boxUV(K.mould(edge, [[-0.75, y1], [-0.6, y1 + 0.06], [-0.48, y1 + 0.3], [-0.2, y1 + 0.5], [-0.02, y1 + 0.72], [0, y1 + 0.95], [-0.05, y1 + 1.2], [-0.2, y1 + 1.38], [-0.45, y1 + 1.47], [-0.8, S.h], [-2.5, S.h], [-2.56, S.h - 0.04], [-2.6, S.h - 0.2]], { cap: 'bottom' }), 26);
  const panel = K.boxUV(K.mould(K.rrect(S.w - 5.24, S.d - 5.24, 0.2, 2), [[0, S.h - 0.2], [0, S.h - 0.09], [-0.09, S.h - 0.03], [-0.3, S.h - 0.02]], { cap: 'top' }), 26);
  m.part('StandTop', { zh: '花几面：攢框裝板', step: 'form', tech: '線腳', explode: [0, down + 6, 0] }, mesh(frame, wood), mesh(panel, panelWood));
  const miter = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => K.sweep([[a * (S.w / 2 - 0.75), S.h + 0.002, b * (S.d / 2 - 0.75)], [a * (S.w / 2 - 2.55), S.h + 0.002, b * (S.d / 2 - 2.55)]], { r: 0.022, seg: 2, ring: 4, raw: true }));
  m.part('Waist', { zh: '束腰', step: 'part', tech: '線腳', explode: [0, down + 2, 0] }, mesh(K.boxUV(K.mould(K.rrect(2 * hx - 0.8, 2 * hz - 0.8, 0.5, 3), [[0.3, y2], [0.3, y2 + 0.12], [0.1, y2 + 0.2], [0, y2 + 0.3], [0, y1 - 0.18], [0.15, y1 - 0.1], [0.2, y1]], { cap: true }), 26), wood), mesh(merge(...miter), K.mat.paint('#1c0a06', { roughness: 0.8 })));
  // legs: a soft square section led down the diagonal of the corner: knee out, ankle in, scroll foot out
  const st = [[y2 + 0.05, -3.5, 0.35], [y2 - 0.6, -3.5, 0.62], [y2 - 1.5, -3.3, 0.74], [y2 - 2.5, -2.9, 0.42], [3.2, -2.35, -0.38], [2.2, -2.3, -0.62], [1.35, -2.45, -0.3], [0.7, -2.3, 0.4], [0.25, -1.9, 0.62], [0, -1.7, 0.52]];
  const legRing = (y, a, b) => K.superellipse((b - a) / 2, (b - a) / 2, 7, n(24, 12), hx + (a + b) / 2, hz + (a + b) / 2).map(([x, z]) => [x, y, z]), leg = K.boxUV(K.loft(st.map((s) => legRing(...s)), { n: n(28, 14) }), 14), stT = K.table(st.slice().reverse()), four = (g) => [g, K.mirrorX(g), xf(g.clone(), { s: [1, 1, -1] }), xf(g.clone(), { s: [-1, 1, -1] })];
  m.part('Legs', { zh: '三彎腿', step: 'part', tech: '放樣：沿轉角對角線的 S 形', explode: [0, down - 5, 0] }, mesh(merge(...four(leg)), wood));
  // aprons with a cloud edge, and the scrolls carved on them
  const apron = (half, z) => { const M = half - 2.4, top = 0.02, a = -S.apron, right = [[4.6, a], [4.1, a - 0.06], [3.6, a - 0.32], [3.25, a - 0.68], [2.7, a - 0.82], [2.1, a - 0.72], [1.6, a - 0.86], [1.2, a - 1.26], [0.65, a - 1.5], [0, a - 1.56]], tail = [[M, top], [M, a - 1.5], [M - 0.5, a - 1.42], [M - 1.0, a - 0.98], [M - 1.3, a - 0.4], [M - 1.8, a - 0.08], [M - 2.6, a]], half2 = [[0, top], ...tail, ...right], g = xf(K.extrude(K.mirrorOutline(half2), 0.9, { bevel: 0.16, bevelSeg: 3 }), { p: [0, y2, z - 0.45] });
    const zf = z + 0.02, spiral = (cx, cy, r, turns, a0, s, tail2) => { const c = range(26, (i) => { const t = i / 25, q = a0 + s * turns * TAU * t, k = r * (0.18 + 0.82 * t); return [cx + Math.cos(q) * k, cy + Math.sin(q) * k, zf]; }); return K.sweep([...c, ...tail2.map(([x, y]) => [x, y, zf])], { r: 0.115, seg: n(44, 20), ring: 5 }); };
    const one = [spiral(1.55, y2 - 1.35, 0.62, 1.35, 1.2, 1, [[2.5, y2 - 1.75], [3.3, y2 - 1.3], [4.6, y2 - 1.05], [6.4, y2 - 1.3]]), spiral(M - 1.35, y2 - 1.0, 0.55, 1.3, 2.0, -1, [[M - 2.6, y2 - 1.3], [M - 3.8, y2 - 0.95], [M - 5.2, y2 - 1.3]])], bead = K.sweep([...tail.slice(1), ...right].map(([x, y]) => [x * 0.985, y2 + y + 0.24, zf]), { r: 0.07, seg: n(60, 24), ring: 4 });
    return { g: K.boxUV(g, 20), carve: merge(...one.map(K.both), K.both(bead)) }; };
  const F = apron(hx, hz), Q = apron(hz, hx), turn = (g, r) => xf(g.clone(), { r: [0, r, 0] });
  m.part('Apron', { zh: '雲紋牙條', step: 'part', tech: '擠出：雲形下緣', explode: [0, down - 1, 0] }, mesh(merge(F.g, turn(F.g, 180), turn(Q.g, 90), turn(Q.g, 270)), wood));
  // a scroll on both outer faces of every knee and foot
  const legFace = (y) => hz + stT(y)[1], volute = (cx, cy, r, s) => K.sweep(range(30, (i) => { const t = i / 29, q = 1.2 + s * TAU * 1.5 * t, k = r * (0.15 + 0.85 * t), y = cy + Math.sin(q) * k; return [cx + Math.cos(q) * k, y, legFace(clamp(y, 0.05, y2)) - 0.01]; }), { r: 0.1, seg: n(40, 18), ring: 5 });
  const faceA = merge(volute(hx - 1.35, y2 - 1.55, 0.95, 1), volute(hx - 0.75, 0.72, 0.5, -1)), swap = (g) => { const p = g.attributes.position; g = g.clone(); const q = g.attributes.position; for (let i = 0; i < p.count; i++) q.setXYZ(i, p.getZ(i) - hz + hx, p.getY(i), p.getX(i) - hx + hz); const ix = g.index.array; for (let k = 0; k < ix.length; k += 3) [ix[k + 1], ix[k + 2]] = [ix[k + 2], ix[k + 1]]; g.computeVertexNormals(); return g; };
  m.part('Carving', { zh: '雲紋浮雕', step: 'detail', tech: '掃掠：螺線', explode: [0, down - 1, 0] }, mesh(merge(F.carve, turn(F.carve, 180), turn(Q.carve, 90), turn(Q.carve, 270)), relief));
  m.part('LegCarving', { zh: '腿上卷雲', step: 'detail', tech: '掃掠：螺線貼在腿面', explode: [0, down - 5, 0] }, mesh(merge(...four(merge(faceA, swap(faceA)))), relief));
}
