// 章魚: one soft body meshed from a distance field, eight swept arms on bone chains, suckers welded to the arms.
// The arms and the body share one skin: the same bumps, colours and bone weights are asked for on both sides of the join.
import * as K from '../../kit/index.js';
import sheet, { D, ARMS } from './sheet.js';
import { suckers, section, flatness, webPoint, webEdge, ringPairs, add, sub, dot, cross, unit } from './arms.js';
import { capsules, membrane, melt, banded, cells, chainWeights, chain, setWeights, bind, seamUV } from './skin.js';
const { THREE, mat, mesh, group, at, xf, merge, range, lerp, clamp, smooth, TAU, RAD } = K;

const NB = 18;                 // bones per arm, about 2.5 cm each
const NB_BODY = 9;             // the body carries copies of the first bones, so web and arm roots move with the arms
const JOIN = [13.4, 17.5];     // arc length over which the body's own arm stumps sink into the swept arms
const HEAD = [0, 15.5, 1.4];   // the head turns about this point; eyes and siphon follow it

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), C = (key) => new THREE.Color(sheet.colors[key]);

  // ---------------------------------------------------------------- 1. rough masses
  const lump = ([x, y, z, a, b, c]) => xf(K.ball(1, 20), { s: [a, b, c], p: [x, y, z] });
  m.block(D.body.map(([x, y, z, r]) => lump([x, y, z, r, r, r])), [-1, 1].map((k) => lump([k * D.eye.x, D.eye.y, D.eye.z, D.eye.r, D.eye.r, D.eye.r])), D.rock.map(lump), xf(K.cyl(D.jar.r, D.jar.y1), { p: [D.jar.x, 0, D.jar.z] }), xf(K.cyl(D.jar.neck, D.jar.y4 - D.jar.y1), { p: [D.jar.x, D.jar.y1, D.jar.z] }), ARMS.map((a) => K.sweep(range(24, (i) => a.C(i / 23)), { r: a.r, seg: 60, ring: 8 })));

  // ---------------------------------------------------------------- 2. the skin everything shares: height and colour at a point in space
  const nz = K.noise(5), big = cells(2.0, 3), small = cells(0.62, 9);
  /** Bumps in cm. Soft folds, wart-like papillae on some lattice points, fine grain. */
  function relief(p, k) {
    const a = big(...p), wart = a.id > 0.5 ? (a.id - 0.3) * 0.72 * Math.exp(-((a.d / 0.46) ** 2)) : 0, b = small(...p);
    return k * (0.16 * nz.fbm(p[0] * 0.3, p[1] * 0.3, p[2] * 0.3, 2) + wart + 0.05 * Math.exp(-((b.d / 0.2) ** 2)));
  }
  const red = C('skin').offsetHSL(-0.006, 0.02, -0.03), dark = C('dark'), pale = C('pale'), web = C('web'), cream = C('cream'), c = new THREE.Color();
  /** Blotched back, banded arms, cream sucker side. oral: -1 back … +1 sucker side; thin: 0..1 on the web; s: cm along an arm (0 on the body). */
  function colour(p, oral, thin = 0, s = 0) {
    const [x, y, z] = p, m1 = nz.fbm(x * 0.14 + 7, y * 0.14, z * 0.14, 3), m2 = nz.fbm(x * 0.55, y * 0.55 + 3, z * 0.55, 3), a = big(x, y, z), d = a.d, id = a.id, on = smooth(8, 13, s), band = Math.sin(s * 0.95 + m1 * 5) * on;
    c.copy(red).lerp(dark, 0.8 * smooth(0.05, 0.24, -m1 + m2 * 0.6 + band * 0.12)).lerp(pale, 0.85 * smooth(0.1, 0.24, m1 + m2 * 0.65 - band * 0.12)); // blotches with fairly crisp edges, three tones
    c.lerp(web, thin * 0.75).lerp(cream, thin * 0.5 * smooth(0.2, 0.42, m2));
    if (id > 0.42) c.lerp(cream, (id > 0.7 ? 0.75 : 0.4) * smooth(0.86, 0.62, d) * smooth(0.34, 0.5, d)).lerp(dark, 0.95 * smooth(0.46, 0.28, d)); // dark spot with a pale ring
    else if (id < 0.2) c.lerp(cream, 0.6 * smooth(0.42, 0.14, d));
    return c.lerp(cream, smooth(-0.34, 0.22, oral + m2 * 0.55) * 0.94).clone();
  }

  // ---------------------------------------------------------------- 3. body: distance field
  const seg = (a, b) => [...a, ...b], core = (() => { const L = range(D.body.length - 1, (i) => capsules([seg(D.body[i], D.body[i + 1])])); return (x, y, z) => { let v = L[0](x, y, z, Infinity); for (let i = 1; i < L.length; i++) v = melt(v, L[i](x, y, z, Infinity), D.melt[i]); return v; }; })();
  const brows = [-1, 1].map((k) => capsules([[k * D.brow.x, D.brow.y, D.brow.z, D.brow.r, k * (D.brow.x + 0.1), D.brow.y, D.brow.z, D.brow.r], [k * 3.5, 20.9, 3.6, 0.95, k * 4.4, 23.0, 3.3, 0.24]])); // the second one is the horn over the eye
  // arm stumps: two capsules side by side make the same flattened section the swept arm has
  const stumps = ARMS.map((a) => { const N = 14, st = range(N, (i) => { const s = JOIN[1] * i / (N - 1), t = s / a.len, f = flatness(a, t), r = a.r(t) * lerp(1, 0.55, smooth(...JOIN, s)); return [-1, 1].map((k) => [...add(add(a.C(t), a.O(t), -0.17 * f * r), a.S(t), k * 0.2 * f * r), r * (1 - 0.17 * f)]); }); return capsules(range(N - 1, (i) => [seg(st[i][0], st[i + 1][0]), seg(st[i][1], st[i + 1][1])]).flat()); });
  const webs = ringPairs(ARMS).map(([A, B]) => membrane(range(9, (i) => range(9, (j) => { const s = j / 8, q = lerp(3.2, webEdge(s, D), i / 8); return [...webPoint(A, B, s, q, D), lerp(0.45, 0.35, i / 8) + 0.06 * Math.cos(s * TAU * 3) * (i / 8) * smooth(0, 0.2, s) * smooth(1, 0.8, s)]; }))));
  const FAR = 3, body = (p) => {
    const [x, y, z] = p; let v = core(x, y, z); for (const b of brows) v = melt(v, b(x, y, z, FAR), 1.0);
    let q = Infinity; for (const s of stumps) q = Math.min(q, s(x, y, z, FAR)); v = melt(v, q, 1.5);
    let w = Infinity; for (const s of webs) w = Math.min(w, s(x, y, z, FAR)); return melt(v, w, 0.9);
  };
  const cell = 0.37 / Math.sqrt(clamp(detail, 0.3, 1.5)), raw = K.sdfMesh(banded(body, 1.6), [[-17.5, 17.5], [4, 38], [-19, 18]], cell);

  // what a point of the body belongs to: the two nearest arms, the head, how much it faces the sucker side
  const P = raw.attributes.position, Q = raw.attributes.normal, info = range(P.count, (i) => {
    const p = [P.getX(i), P.getY(i), P.getZ(i)], nn = [Q.getX(i), Q.getY(i), Q.getZ(i)], L = ARMS.map((a, k) => ({ k, ...a.near(p, 0.42) })).sort((a, b) => a.d - b.d).slice(0, 2), w = L.map((q) => 1 / (Math.max(0, q.d - ARMS[q.k].r(q.t) * 0.9) + 0.25) ** 3), s = w[0] + w[1];
    const up = smooth(13.6, 18.5, p[1]) * (1 - smooth(0.6, 2.6, core(...p))), oral = L.reduce((v, q, j) => v + w[j] / s * dot(nn, ARMS[q.k].O(q.t)), 0), out = smooth(4, 8, L[0].t * ARMS[L[0].k].len);
    return { p, nn, up, oral: lerp(oral * out, -1, up), thin: (1 - up) * smooth(0.2, 1.4, L[0].d - ARMS[L[0].k].r(L[0].t)), arms: L.map((q, j) => ({ ...q, w: w[j] / s })) };
  });
  const eyeC = (k) => [k * D.eye.x, D.eye.y, D.eye.z];
  info.forEach((o, i) => { const near = Math.min(...[-1, 1].map((k) => Math.hypot(...sub(o.p, eyeC(k))))), h = relief(o.p, (1 - 0.8 * clamp(o.oral)) * lerp(1, 0.4, o.thin) * smooth(1.8, 3.4, near)); P.setXYZ(i, ...add(o.p, o.nn, h)); }); raw.computeVertexNormals();
  K.tint(raw, () => '#ffffff'); { const col = raw.attributes.color; info.forEach((o, i) => { const near = o.arms[0], q = colour(o.p, o.oral, o.thin, (1 - o.up) * near.t * ARMS[near.k].len), d = Math.min(...[-1, 1].map((k) => Math.hypot(...sub(o.p, eyeC(k))))); q.lerp(dark, 0.55 * smooth(3.2, 2.2, d)); col.setXYZ(i, q.r, q.g, q.b); }); }

  // bones: root, head, mantle, mantle tip, siphon, then the first bones of every arm
  const joints = ARMS.map((a) => range(NB, (k) => a.C(k / NB))), B = { root: chain([[D.crown.x, D.crown.y - 3, D.crown.z]], 'Body')[0] };
  const child = (parent, name, p, from) => { const b = new THREE.Bone(); b.name = name; b.position.set(...sub(p, from)); parent.add(b); return b; }, ROOT = [D.crown.x, D.crown.y - 3, D.crown.z], NECK = D.body[2].slice(0, 3), TIP = D.body[4].slice(0, 3), SIP = D.siphon[0].slice(0, 3);
  B.head = child(B.root, 'Head', HEAD, ROOT); B.mantle = child(B.head, 'Mantle', NECK, HEAD); B.tip = child(B.mantle, 'MantleTip', TIP, NECK); B.siphon = child(B.head, 'Siphon', SIP, HEAD);
  const roots = joints.map((J, i) => { const L = chain(J.slice(0, NB_BODY), `Root${ARMS[i].id}`); L[0].position.sub(new THREE.Vector3(...ROOT)); B.root.add(L[0]); return L; }), bodyBones = [B.root, B.head, B.mantle, B.tip, B.siphon, ...roots.flat()];
  const armBone = (k, j) => 5 + k * NB_BODY + Math.min(j, NB_BODY - 1);
  setWeights(raw, (i) => {
    const o = info[i], w = [], y = o.p[1] - 0.35 * (o.p[2] + 1), up = o.up, mantle = smooth(20.2, 25.5, y) * up, tip = smooth(26.5, 33, y) * mantle; // y: height along the leaning mantle
    if (up > 0) w.push([1, up - mantle], [2, mantle - tip], [3, tip]);
    if (up < 1) for (const a of o.arms) for (const [b, v] of chainWeights(a.t, NB)) w.push([armBone(a.k, b), (1 - up) * a.w * v]); return w;
  });
  const rigid = (g, bone) => setWeights(g, () => [[bone, 1]]), painted = (g, fn) => K.tint(g, fn);

  // siphon: a real tube with a rolled lip, its root hidden in the head
  const sipLine = K.spline(D.siphon), sipFrame = (t) => { const a = sipLine(Math.max(0, t - 0.02)), b = sipLine(Math.min(1, t + 0.02)), T = unit(sub(b, a).slice(0, 3)), X = unit(cross([0, 1, 0], T)); return { c: sipLine(t), T, X, Y: cross(T, X) }; };
  const sip = K.surface((u, v) => { const inside = smooth(0.78, 0.84, u), t = u < 0.78 ? u / 0.78 : u < 0.84 ? 1 : 1 - (u - 0.84) / 0.16 * 0.4, f = sipFrame(t), lip = 0.16 * smooth(0.6, 0.78, u) * (1 - inside), r = (f.c[3] + lip) * lerp(1, 0.68, inside) * (1 + 0.03 * Math.sin(t * 34) * (1 - inside)), a = v * TAU, roll = 0.12 * Math.sin(clamp((u - 0.78) / 0.06) * Math.PI); return add(add(add(f.c.slice(0, 3), f.X, Math.cos(a) * r), f.Y, Math.sin(a) * r), f.T, roll); }, n(46, 18), n(28, 12), { closeV: true, flip: true });
  painted(sip, (p, q, [u]) => colour(p, -0.35, 0.8).lerp(pale, 0.3).lerp(new THREE.Color('#2a0d0a'), 0.92 * smooth(0.83, 0.9, u))); setWeights(sip, (i) => { const u = sip.attributes.uv.getX(i), t = Math.min(1, u / 0.78), w = smooth(0.12, 0.5, t); return [[1, 1 - w], [4, w]]; });

  // eyelids: a thick lip round a lens-shaped opening on the eyeball, sinking into the brow
  const gaze = (k) => { const a = D.eye.az * RAD, e = D.eye.el * RAD, Z = [k * Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], X = unit(cross([0, 1, 0], Z)); return { X, Y: cross(Z, X), Z }; }, R = D.eye.r;
  const LIP = K.table([[0, -0.12], [0.05, 0.1], [0.14, 0.27], [0.3, 0.36], [0.55, 0.3], [0.8, 0.08], [1, -0.35]]);
  const lids = [-1, 1].map((k) => { const F = gaze(k), g = K.surface((u, v) => {
    const a = u * TAU, s = Math.sin(a), co = Math.cos(a), open = 1 / Math.hypot(co / 57, s / (s > 0 ? 25 : 35)) * (1 + 0.05 * co * k), rho = lerp(open, 104, v) * RAD, r = R + LIP(v) * (s > 0 ? 1.7 : 1.15) + 0.05 * Math.sin(a * 9 + v * 5) * Math.sin(v * Math.PI);
    const d = [Math.sin(rho) * co, Math.sin(rho) * s, Math.cos(rho)]; return add(add(add(eyeC(k), F.X, d[0] * r), F.Y, d[1] * r), F.Z, d[2] * r); }, n(64, 24), n(18, 9), { closeU: true, flip: true });
    painted(g, (p, q, [, v]) => colour(p, -1).lerp(dark, 0.75 * smooth(0.32, 0.1, v)).lerp(pale, 0.55 * smooth(0.22, 0.36, v) * smooth(0.6, 0.42, v))); return rigid(g, 1); });

  // ---------------------------------------------------------------- 4. materials
  const speck = K.texture(K.pixels(512, 512, (() => { const h = K.height.leather(4, 34), net = K.height.leather(8, 11), r = K.noise(12); return (u, v) => { const wu = u + 0.02 * r(u * 9, v * 9, 0, 9), wv = v + 0.02 * r(u * 9, v * 9, 5, 9), s = clamp(h(u, v) * 1.7), q = smooth(0.02, 0.34, net((wu + 1) % 1, (wv + 1) % 1)), t = 0.93 + 0.18 * r(u * 6, v * 6, 0, 6), k = t * lerp(0.8, 1, s); return [k * lerp(0.82, 1, q), k * lerp(0.67, 1, q), k * lerp(0.62, 1, q)]; }; })()), { color: true }); // a net of dark lines over fine pigment cells
  const grain = K.bump('leather', { strength: 0.85 }, 4, 34), rough = K.texture(K.pixels(256, 256, (() => { const r = K.height.rough(21, 5, 4); return (u, v) => [0, 0.55 + 0.45 * r(u, v), 0]; })()));
  const wet = { vertexColors: true, roughness: 0.62, roughnessMap: rough, clearcoat: 0.85, clearcoatRoughness: 0.2, clearcoatNormalMap: grain, clearcoatNormalScale: new THREE.Vector2(0.38, 0.38), sheen: 0.25, sheenRoughness: 0.45, sheenColor: new THREE.Color('#ff7a4d'), emissive: new THREE.Color('#3a0a04'), emissiveIntensity: 0.2 };
  const skin = mat.paint('#ffffff', { ...wet, map: speck, normalMap: grain, normalScale: new THREE.Vector2(0.8, 0.8) });
  const cupMat = mat.paint('#ffffff', { ...wet, clearcoatNormalMap: null, roughnessMap: null, roughness: 0.42, emissive: new THREE.Color('#40180c'), emissiveIntensity: 0.25 });

  // ---------------------------------------------------------------- 5. body part
  const TILE = 4.2, whole = merge(...[raw, sip, ...lids].map((g) => seamUV(g, TILE))), bodyMesh = bind(whole, skin, bodyBones, 'BodySkin');
  m.part('Body', { zh: '外套膜、頭與蹼膜', step: 'form', tech: '距離場：球鏈＋腕根＋蹼膜融成一體，surface nets 取面', explode: [0, 16, 0], note: '外套膜、頭、眼丘、八個腕根與蹼膜在同一個距離場裡融合，沒有接縫' }, bodyMesh);

  // ---------------------------------------------------------------- 6. arms: swept along the centre line, weights from the arc length
  const RING = n(22, 10), arms = [], cup = cupTemplates();
  ARMS.forEach((a, k) => {
    const s0 = 7.4, N = n(150, 56), dens = [0]; for (let i = 1; i <= 400; i++) dens.push(dens[i - 1] + 1 / (a.r(lerp(s0 / a.len, 1, i / 400)) + 0.35)); // rings closer together where the arm is thin and coiled
    let j = 0; const T = range(N, (i) => { const q = dens[400] * i / (N - 1); while (j < 399 && dens[j + 1] < q) j++; return lerp(s0 / a.len, 1, (j + (q - dens[j]) / (dens[j + 1] - dens[j])) / 400); });
    const shade = [], tex = [], lenAt = [0]; let sU = 0;
    const rows = T.map((t, i) => {
      const s = t * a.len, r = a.r(t) * lerp(0.72, 1, smooth(s0, JOIN[0] + 0.3, s)) * Math.sqrt(1 - smooth(0.985, 1, t) ** 2 * 0.96), f = flatness(a, t), c0 = a.C(t), O = a.O(t), S = a.S(t); if (i) sU += (t - T[i - 1]) * a.len * (D.arm.root / a.r(t)) / TILE;
      return range(RING, (q) => { const an = TAU * q / RING, [x, y] = section(an, f), dir = unit(add(S.map((v) => v * Math.cos(an)), O, Math.sin(an))), p = add(add(c0, S, x * r), O, y * r), oral = lerp(Math.sin(an), y, 0.5); shade.push(colour(p, oral * smooth(4, 8, s), 0, s)); tex.push([sU, q / RING * 3]); return add(p, dir, relief(p, (1 - 0.8 * clamp(oral)) * Math.min(1, r / 1.7) ** 1.3)); });
    });
    const W = RING + 1, skinG = K.grid(rows, { closeV: true }), uv = skinG.attributes.uv, N0 = N * W, col = new Float32Array(N0 * 3), sc = shade.filter((v) => v !== 0);
    for (let i = 0; i < N; i++) for (let q = 0; q < W; q++) { const v = i * W + q; sc[i * RING + q % RING].toArray(col, v * 3); uv.setXY(v, tex[i * RING][0], q / RING * 3); } // three tiles round the arm at every thickness: the skin gets finer towards the tip
    skinG.setAttribute('color', new THREE.BufferAttribute(col, 3)); setWeights(skinG, (v) => chainWeights(T[Math.floor(v / W)], NB));
    const bones = chain(joints[k], `Arm${a.id}`), skinMesh = bind(skinG, skin, bones, `Arm${a.id}Skin`);
    const ex = [a.out[0] * 15, a.id === 'R1' || a.id === 'L3' ? 7 : 0, a.out[2] * 15];
    m.part(`Arm${a.id}`, { zh: `${a.zh}腕`, step: 'form', tech: `掃掠＋骨架：${NB} 節骨頭，三骨平滑權重`, explode: ex }, skinMesh);
    const cups = layCups(a); setWeights(cups, (v) => chainWeights(cups.userData.t[v], NB)); cups.userData = {};
    m.part(`Suckers${a.id}`, { zh: `${a.zh}腕吸盤`, step: 'detail', tech: '車削吸盤沿腕排兩列，跟著同一組骨頭', explode: ex }, bind(cups, cupMat, bones, `Arm${a.id}Cups`, skinMesh.skeleton));
    arms.push({ a, bones, copy: roots[k] });
  });

  // ---------------------------------------------------------------- 7. suckers
  /** Three levels of detail of one cupped ring, radius 1: [positions, colours, triangles]. */
  function cupTemplates() {
    const prof = [[0.8, -0.5, 'wall'], [0.88, -0.06, 'wall'], [0.98, 0.08, 'wall'], [1.0, 0.18, 'cream'], [0.92, 0.27, 'cup'], [0.76, 0.26, 'cup'], [0.56, 0.13, 'cream'], [0.36, 0.05, 'ring'], [0.27, -0.05, 'hole'], [0, -0.22, 'deep']], pal = { wall: C('cream').lerp(C('skin'), 0.6), cream: C('cream').lerp(C('skin'), 0.12), cup: C('cup'), ring: C('cream').lerp(C('hole'), 0.6), hole: C('hole').multiplyScalar(0.7), deep: new THREE.Color('#4a1c12') };
    return [[n(14, 8), prof], [n(10, 6), prof.filter((_, i) => i !== 1 && i !== 5)], [n(7, 5), prof.filter((_, i) => [0, 3, 6, 8, 9].includes(i))]].map(([sg, pr]) => {
      const pos = [], cl = [], idx = []; pr.forEach(([r, y, key], i) => range(r ? sg : 1, (j) => { const a = TAU * j / sg + (i % 2) * Math.PI / sg, frill = i > 1 && i < 6 ? 1 + 0.03 * Math.cos(a * 5) : 1; pos.push([Math.cos(a) * r * frill, y, Math.sin(a) * r * frill]); cl.push(pal[key].toArray()); }));
      for (let i = 0; i < pr.length - 1; i++) for (let j = 0; j < sg; j++) { const A = i * sg + j, B2 = i * sg + (j + 1) % sg, last = pr[i + 1][0] === 0, D2 = (i + 1) * sg + (last ? 0 : j), E = (i + 1) * sg + (last ? 0 : (j + 1) % sg); idx.push(A, D2, B2); if (!last) idx.push(B2, D2, E); }
      return { pos, cl, idx };
    });
  }
  function layCups(a) {
    const pos = [], col = [], idx = [], ts = [], rnd = K.rng(100 + Math.round(a.az)), tone = new THREE.Color();
    for (const u of suckers(a, D)) {
      const L = cup[u.R > 0.56 ? 0 : u.R > 0.28 ? 1 : 2], r = a.r(u.t), f = flatness(a, u.t), O = a.O(u.t), S = a.S(u.t).map((v) => v * u.side), x = D.sucker.row, y = section(Math.acos(x / (1 + 0.03 * f)), f)[1];
      const c0 = add(add(a.C(u.t), S, x * r), O, y * r + u.R * 0.06), Y = unit(add(O, S, 0.34 + rnd.range(-0.08, 0.08))), Z = unit(add(a.T(u.t), Y, -dot(a.T(u.t), Y))), X = cross(Y, Z), sz = u.R * rnd.range(0.93, 1.05), sq = rnd.range(0.94, 1.06), base = pos.length / 3, warm = rnd.range(0, 0.16) + 0.25 * smooth(0.5, 1, u.t);
      L.pos.forEach((p, i) => { for (let q = 0; q < 3; q++) pos.push(c0[q] + (X[q] * p[0] * sq + Y[q] * p[1] + Z[q] * p[2] / sq) * sz); tone.fromArray(L.cl[i]).lerp(red, warm); col.push(tone.r, tone.g, tone.b); ts.push(u.t); }); for (const i of L.idx) idx.push(base + i);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); g.userData.t = ts; return g;
  }

  // ---------------------------------------------------------------- 8. eyes: gold iris, level slit, clear cornea
  const irisMap = K.texture(K.pixels(512, 512, (() => { const r = K.noise(31), A = K.rgb('#f1c04a'), G = K.rgb('#a4601a'), E = K.rgb('#2b0f08'), S = K.rgb('#fbe6a4'); return (u, v) => { const x = u * 2 - 1, y = v * 2 - 1, d = Math.hypot(x, y), a = Math.atan2(y, x), fib = r(Math.cos(a) * 11, Math.sin(a) * 11, d * 1.5), fib2 = r(Math.cos(a) * 34, Math.sin(a) * 34, d * 4); let q = K.mix(A, G, clamp(0.35 + fib * 0.9 + fib2 * 0.5)); q = K.mix(q, S, clamp(smooth(0.5, 0.2, Math.hypot(x * 0.55, y * 1.2)) * 0.6 + fib2 * 0.2)); return K.mix(q, E, smooth(0.72, 0.98, d)); }; })()), { color: true, wrap: false });
  const iris = mat.paint('#ffffff', { map: irisMap, roughness: 0.28, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05, emissive: new THREE.Color('#5a3204'), emissiveIntensity: 0.35 }), black = mat.plastic('#060405', { roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.04 }), cornea = mat.glass('#ffffff', { roughness: 0.01, ior: 1.36, thickness: 0, envMapIntensity: 1.3 });
  const eyes = m.part('Eyes', { zh: '眼睛', tech: '球面＋程式貼圖；橫向瞳孔是另一片曲面，可以縮放', at: HEAD, explode: [-17, 17, 9], note: '瞳孔永遠保持水平，這是頭足類的特徵' });
  const balls = [-1, 1].map((k) => {
    const F = gaze(k), globe = K.ball(R, n(40, 16)), gp = globe.attributes.position, gt = globe.attributes.uv; for (let i = 0; i < gp.count; i++) { const z = gp.getZ(i), q = z > 0 ? 1 : 1.5; gt.setXY(i, clamp(0.5 + gp.getX(i) / R * 0.5 * q), clamp(0.5 + gp.getY(i) / R * 0.5 * q)); }
    const [w, h] = D.eye.slit, slit = K.surface((u, v) => { const x = (u * 2 - 1), e = h * (1 - Math.abs(x) ** 5) ** 0.5 * (1 + 0.22 * x * x), px = x * w, py = (v * 2 - 1) * e - 0.05 * (1 - x * x), r2 = R * 1.006; return [px, py, Math.sqrt(Math.max(0, r2 * r2 - px * px - py * py))]; }, n(30, 12), 7);
    const pupil = mesh(slit, black), ball = group(mesh(globe, iris), pupil, mesh(xf(K.ball(R * 1.055, n(40, 16)), {}), cornea)), base = group(ball); ball.name = k < 0 ? 'EyeR' : 'EyeL'; pupil.name = `${ball.name}Pupil`;
    base.position.set(...sub(eyeC(k), HEAD)); base.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(...[F.X, F.Y, F.Z].map((v) => new THREE.Vector3(...v)))); eyes.add(base); return { ball, pupil, k };
  });

  // ---------------------------------------------------------------- 9. rock with barnacles
  const rn = K.noise(17), pits = cells(2.3, 5), rockField = (() => { const E = D.rock.map(([x, y, z, a, b, c2]) => K.sdf.ellipsoid([x, y, z], [a, b, c2])), u = K.sdf.blend(1.6, ...E); return (p) => { const [x, y, z] = p, fold = Math.abs(rn.fbm(x * 0.09, y * 0.2, z * 0.09 + 4, 4)), d = pits(x, y, z).d; return Math.max(u(p) + 1.5 * fold - 0.42 - 0.35 * rn.fbm(x * 0.4, y * 0.4, z * 0.4, 3) + 0.42 * smooth(0.75, 0.2, d), -y); }; })();
  const rock = K.sdfMesh(rockField, [[-19, 14.5], [-0.3, 11], [-18, 13.5]], 0.6 / Math.sqrt(clamp(detail, 0.3, 1.5))); const stone = C('rock'), crust = C('crust'), crack = new THREE.Color('#3a4140'), sand = new THREE.Color('#b9b29c'), algae = new THREE.Color('#5d6a4a');
  K.tint(rock, ([x, y, z], [, ny]) => { const a = rn.fbm(x * 0.22, y * 0.3, z * 0.22 + 9, 3), b = rn.fbm(x * 0.8, y * 0.8, z * 0.8, 3), fold = Math.abs(rn.fbm(x * 0.09, y * 0.2, z * 0.09 + 4, 4)), d = pits(x, y, z).d; return new THREE.Color().copy(stone).multiplyScalar(0.62 + 0.5 * b).lerp(algae, 0.5 * smooth(0.0, 0.35, -a) * smooth(-0.2, 0.6, ny)).lerp(crust, 0.85 * smooth(0.12, 0.24, a + b * 0.35)).lerp(crack, 0.75 * smooth(0.12, 0.42, fold) + 0.5 * smooth(0.6, 0.3, d)).lerp(sand, 0.45 * smooth(1.6, 0, y)); });
  const stoneMat = mat.paint('#ffffff', { vertexColors: true, roughness: 0.9, normalMap: K.bump('rough', { strength: 4.5 }, 9, 8, 6), clearcoat: 0.18, clearcoatRoughness: 0.5 });
  m.part('Rock', { zh: '礁石', step: 'form', tech: '距離場：橢球融合＋摺皺雜訊', explode: [0, -5, 0] }, mesh(seamUV(rock, 6), stoneMat));
  // barnacles grow in two clusters, set on the surface by walking the field
  const settle = (p, dir) => { let q = p; for (let i = 0; i < 60; i++) { const d = rockField(q); if (d < 0.02) break; q = add(q, dir, d * 0.7); } const e = 0.25, g = unit([0, 1, 2].map((k) => { const a = [...q], b = [...q]; a[k] += e; b[k] -= e; return rockField(a) - rockField(b); })); return { q, g }; };
  const barnacle = K.lathe([[1, -0.3], [0.96, 0.05], [0.8, 0.45], [0.62, 0.8], [0.52, 0.9], [0.42, 0.84], [0.36, 0.5], [0, 0.42]], { seg: n(12, 7) }); K.warp(barnacle, ([x, y, z]) => { const a = Math.atan2(z, x), k = 1 + 0.09 * Math.cos(a * 6) * smooth(0.9, 0, Math.abs(y - 0.3)); return [x * k, y, z * k]; }, 50); K.tint(barnacle, ([x, y, z]) => { const r = Math.hypot(x, z); return new THREE.Color('#c9c2b4').lerp(new THREE.Color('#7f7468'), 0.6 * smooth(0.3, -0.1, y)).lerp(new THREE.Color('#2c2422'), smooth(0.46, 0.3, r)); });
  const br = K.rng(7), spots = [[[-8, 14, 16], [0.25, -0.5, -0.9], 15], [[10, 12, 14], [-0.3, -0.7, -0.6], 12], [[-20, 10, 6], [0.9, -0.5, -0.2], 9]].flatMap(([o, d, count]) => range(count, () => { const { q, g } = settle([o[0] + br.range(-2.6, 2.6), o[1] + br.range(-2, 2), o[2]], unit(d)), s = br.range(0.28, 0.72); return { m: K.mat4({ p: q, y: add(g, [0, 0.3, 0]), s: [s, s * br.range(0.8, 1.3), s] }), color: br.pick(['#ffffff', '#efe6da', '#e0cfd0']) }; }));
  m.part('Barnacles', { zh: '藤壺', step: 'detail', tech: '車削＋陣列：沿距離場走到石面', explode: [0, -5, 0] }, K.instances(barnacle, mat.paint('#ffffff', { vertexColors: true, roughness: 0.75 }), spots));

  // ---------------------------------------------------------------- 10. the jar and its treasure
  const J = D.jar, w = 0.24, glassBody = K.lathe([[0, 0.12], [J.r - 1.1, 0], [J.r - 0.35, 0.05], [J.r, 0.5], [J.r, J.y1 - 1.5], [J.r - 0.12, J.y1 - 0.8], [J.r - 0.55, J.y1 + 0.1], [J.neck + 0.12, J.y1 + 0.9], [J.neck, J.y1 + 1.3], [J.neck, J.y2 - 0.12], [J.lip, J.y2], [J.lip + 0.02, J.y2 + 0.35], [J.lip - 0.12, J.y3], [J.neck - w, J.y3], [J.neck - w, J.y1 + 1.2], [J.r - 0.6 - w, J.y1 - 0.1], [J.r - w, J.y1 - 1.5], [J.r - w, 0.75], [J.r - 0.6, 0.42], [0, 0.6]], { seg: n(56, 28), crease: 70 });
  const glass = mat.glass('#e6f7f1', { thickness: 0.7, roughness: 0.02, ior: 1.55, attenuationColor: new THREE.Color('#8fd0c0'), attenuationDistance: 6, envMapIntensity: 2.6 });
  const jar = m.part('Jar', { zh: '玻璃罐', tech: '車削：外壁走完再走內壁，有真的厚度', at: [J.x, 0, J.z], explode: [15, 0, 9] }, mesh(glassBody, glass));
  jar.add(mesh(K.lathe([[J.r - 0.35, 0.05], [J.r + 0.02, 0.5], [J.r + 0.02, J.y1 - 1.5], [J.r - 0.1, J.y1 - 0.8], [J.r - 0.53, J.y1 + 0.1], [J.neck + 0.14, J.y1 + 0.9]], { seg: n(56, 28), crease: 70 }), mat.pane('#a9dccf', { opacity: 0.15, roughness: 0.08, envMapIntensity: 2.4 }))); // a faint film: clear glass alone disappears against a dark ground
  const corkTex = K.texture(K.pixels(256, 256, (() => { const r = K.noise(41), a = K.rgb('#c79b68'), b = K.rgb('#6e4524'); return (u, v) => K.mix(a, b, smooth(0.18, 0.5, r.fbm(u * 12, v * 12, 0, 4, 12)) + 0.25 * clamp(r(u * 40, v * 40, 3, 40))); })()), { color: true });
  jar.add(mesh(K.lathe([[0, J.y2 - 1], [J.neck - w - 0.05, J.y2 - 1], [J.neck - w, J.y3], [J.cork, J.y3 + 0.05], [J.cork + 0.04, J.y4 - 0.3], [J.cork - 0.22, J.y4], [0, J.y4]], { seg: n(40, 16) }), mat.paint('#ffffff', { map: corkTex, roughness: 0.9 })), mesh(merge(...[0, 0.26, 0.5].map((d) => K.sweep(K.circlePts(J.neck + 0.12, 28).map(([x, z], i) => [x, J.y1 + 1.55 + d + 0.03 * Math.sin(i), z]), { r: 0.14, closed: true, seg: n(64, 24), ring: 6 }))), mat.cloth('#a88a5c')));
  // a moon snail: a tube that grows as it winds down
  const snail = (u) => { const q = u * TAU * 3.1, k = Math.exp((u - 1) * 2.5); return { p: [Math.cos(q) * 1.02 * k, 1.75 * (1 - k), Math.sin(q) * 1.02 * k], r: 0.98 * k }; };
  const shellG = K.sweep(range(70, (i) => snail(i / 69).p), { r: (t) => snail(t).r, seg: n(100, 40), ring: n(16, 9) }); K.tint(shellG, ([x, y, z], q, [u]) => new THREE.Color('#f3dfbd').lerp(new THREE.Color('#b86a3a'), 0.75 * smooth(0.2, 0.9, Math.sin(u * 120) * 0.5 + 0.5) * smooth(0.1, 0.6, Math.abs(Math.sin(u * 19)))).lerp(new THREE.Color('#fff6e6'), smooth(0.96, 1, u)));
  const shell = mesh(shellG, mat.lacquer('#ffffff', { vertexColors: true, roughness: 0.4, clearcoat: 0.6 })); shell.position.set(0.3, 1.75, 0.2); shell.rotation.set(0.5, 0.7, -0.45);
  const bed = K.lathe([[0, 0.62], [J.r - w - 0.35, 0.62], [J.r - w - 0.04, 0.95], [J.r - w - 0.04, 1.3], [2.2, 1.15], [1, 1.3], [0, 1.2]], { seg: n(40, 16) }), pr = K.rng(3), pebbles = range(46, () => { const a = pr() * TAU, r = Math.sqrt(pr()) * 2.9, s = pr.range(0.12, 0.34); return { m: K.mat4({ p: [Math.cos(a) * r, 1.05 + s * 0.3, Math.sin(a) * r], r: [pr() * 90, pr() * 360, 0], s: [s, s * 0.7, s * 1.2] }), color: pr.pick(['#d8ccb2', '#8f8a80', '#b98a6a', '#e9e2d2', '#6f7673']) }; });
  m.part('Treasure', { zh: '罐裡的螺與細砂', step: 'detail', tech: '掃掠：半徑沿對數螺線放大', at: [J.x, 0, J.z], explode: [15, 13, 9] }, shell, mesh(bed, mat.paint('#a08a66', { roughness: 0.95 })), K.instances(K.ball(1, 6), mat.paint('#ffffff', { roughness: 0.6 }), pebbles));

  // ---------------------------------------------------------------- motions
  // Bending waves run from the body to the tip. Arms on the ground only sway about the vertical, so they never lift off or sink in.
  const LIFE = { L1: { sway: 2.6, lift: 0.5, from: 0.5, phase: 0.4 }, L2: { sway: 0, lift: 3.0, from: 0.82, phase: 2 }, L3: { sway: 3.2, lift: 4.2, from: 0.24, phase: 1.1 }, L4: { sway: 2.8, lift: 0.4, from: 0.46, phase: 3.9 }, R4: { sway: 2.8, lift: 0.4, from: 0.46, phase: 5.2 }, R3: { sway: 2.6, lift: 1.2, from: 0.5, phase: 2.7 }, R2: { sway: 2.8, lift: 0.4, from: 0.48, phase: 0 }, R1: { sway: 3.0, lift: 4.6, from: 0.24, phase: 4.4 } };
  const V3 = (v) => new THREE.Vector3(...v), rig = arms.map(({ a, bones, copy }) => ({ id: a.id, bones, copy, free: LIFE[a.id].from < 0.3, side: joints[ARMS.indexOf(a)].map((_, k) => V3(a.S((k + 0.5) / NB))), oral: range(NB, (k) => V3(a.O((k + 0.5) / NB))), bend: range(NB, (k) => (k ? new THREE.Quaternion().setFromUnitVectors(V3(a.T((k + 0.5) / NB)), V3(a.T((k - 0.5) / NB))) : new THREE.Quaternion())) }));
  const Y = new THREE.Vector3(0, 1, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), I = new THREE.Quaternion();
  /** phase: 0..1 through the loop. uncurl: { id: amount } straightens an arm towards its tip. */
  function flow(phase, cycles, gain = 1, uncurl = {}) {
    for (const r of rig) { const o = LIFE[r.id], u = uncurl[r.id] ?? 0; r.bones.forEach((b, k) => {
      const e = smooth(o.from - 0.05, o.from + 0.3, k / NB) * gain, w = TAU * (k / 11 - cycles * phase) + o.phase; q1.setFromAxisAngle(r.side[k], o.lift * RAD * e * Math.sin(w)); q2.setFromAxisAngle(r.free ? r.oral[k] : Y, o.sway * RAD * e * Math.sin(w * 1 + 1.4)); b.quaternion.copy(q1.multiply(q2));
      if (u) b.quaternion.multiply(q1.copy(I).slerp(r.bend[k], u * smooth(0.3, 0.55, k / NB))); if (k < NB_BODY) r.copy[k].quaternion.copy(b.quaternion); }); }
  }
  function breathe(phase, breaths) { // the mantle fills slowly, then the siphon blows
    const w = TAU * phase * breaths, s = Math.sin(w), puff = Math.max(0, -Math.sin(w - 0.5)) ** 2; B.mantle.scale.set(1 + 0.035 * s, 1 + 0.012 * s, 1 + 0.04 * s); B.tip.rotation.x = 0.03 * Math.sin(w - 0.8); B.siphon.scale.setScalar(1 + 0.16 * puff); B.siphon.rotation.z = -0.12 * puff;
  }
  function headTurn(x, y, z) { B.head.rotation.set(x, y, z); eyes.rotation.set(x, y, z); }
  const look = (yaw, pitch, open = 1) => { for (const e of balls) { e.ball.rotation.set(-pitch, yaw, 0); e.pupil.scale.y = open; } };
  m.motion('Drift', { zh: '漂動', period: 8 }, (t) => { const p = t / 8, w = TAU * p; flow(p, 2); breathe(p, 3); headTurn(0.025 * Math.sin(w), 0.05 * Math.sin(w + 1), 0.02 * Math.sin(2 * w)); look(0.1 * Math.sin(w + 0.6), 0.05 * Math.sin(2 * w), 1 + 0.12 * Math.sin(w)); });
  m.motion('Reach', { zh: '伸腕試探', period: 6 }, (t) => { const p = t / 6, k = smooth(0.06, 0.42, p) * (1 - smooth(0.62, 0.98, p)); flow(p, 1, 0.8, { R1: 0.62 * k, L3: 0.3 * k }); breathe(p, 2); headTurn(0.05 * k, -0.16 * k, 0.05 * k); look(-0.16 * k, 0.07 * k, 1 + 0.7 * k); });
  return m;
}
