// 經典漢堡: built from the board upward. Each layer reads the height field of everything below it (layers.js), takes its shape
// from that, and is laid into the field for the next one. Skins (colour and relief) are painted in skins.js. All numbers come from D.
import * as K from '../../kit/index.js';
import sheet, { D, square, frill, uneven, dome, domeArc, seeds } from './sheet.js';
import { Field, drape, slab, disc, rows, ramp, cells } from './layers.js';
import * as skins from './skins.js';
const { THREE, mat, mesh, xf, merge, TAU, RAD, clamp, lerp, smooth, range } = K;

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b);
  const [ax, az] = D.axis, B = D.board, Q = D.paper, F = new Field(108, 0.9, 0), nz = K.noise(5), white = new THREE.Color('#ffffff');
  const polar = (x, z) => [Math.hypot(x - ax, z - az), Math.atan2(z - az, x - ax)];
  const at = ([x, z]) => [ax + x, az + z]; // the sheet measures burger layers from the burger's own axis
  /** Registers a layer whose pivot is on the burger's axis at height y, so it can squash and drop. */
  const layer = (name, o, y, ...objs) => {  const g = m.part(name, { ...o, at: [ax, y, az] }); for (const q of objs.flat()) { q.position.set(-ax, -y, -az); g.add(q); } g.userData.base = y; return g; };

  // ---------------------------------------------------------------- materials: gloss only where something is wet
  const food = (o) => new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.5, ...o });
  const rough = K.bump('rough', { size: 256, strength: 1.2, repeat: [1, 1] }, 9, 10, 4);
  const bread = (skin, glow) => mat.paint('#ffffff', { roughness: 0.95, specularIntensity: 0.35, normalScale: new THREE.Vector2(0.55, 0.55), emissive: '#ffffff', emissiveMap: skin.map, emissiveIntensity: glow, ...skin }); // the lid's cut face looks down, away from every lamp
  const M = {
    crust: food({ roughness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.2, emissive: '#2a1204', emissiveIntensity: 0.6, normalMap: skins.crust(8), normalScale: new THREE.Vector2(0.45, 0.45) }),
    crumbT: bread(skins.crumb(3, 0.16), 0.3), crumbB: bread(skins.crumb(11, 0.4), 0.05),
    patty: food({ roughness: 0.72, clearcoat: 0.6, clearcoatMap: skins.wet(3), clearcoatRoughness: 0.34, normalMap: rough, normalScale: new THREE.Vector2(0.9, 0.9) }),
    cheese: food({ roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.35, normalMap: rough, normalScale: new THREE.Vector2(0.16, 0.16), emissive: '#3a1500', emissiveIntensity: 0.55 }),
    tomato: mat.paint('#ffffff', { roughness: 0.36, clearcoat: 0.45, clearcoatRoughness: 0.2, emissive: '#2a0400', emissiveIntensity: 0.5, normalScale: new THREE.Vector2(0.6, 0.6), ...skins.tomato(4) }),
    onion: food({ roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.2, emissive: '#1a0a12', emissiveIntensity: 0.5 }),
    pickle: mat.paint('#ffffff', { roughness: 0.3, clearcoat: 0.65, clearcoatRoughness: 0.15, ...skins.pickle(6) }),
    leaf: food({ roughness: 0.4, clearcoat: 0.25, clearcoatRoughness: 0.3, side: THREE.DoubleSide, emissive: '#101e02', emissiveIntensity: 0.6, normalScale: new THREE.Vector2(0.9, 0.9), ...skins.leaf(21) }),
    sauce: food({ roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.2, emissive: '#2a1c08', emissiveIntensity: 0.4 }),
    seed: mat.paint('#ffffff', { roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
    fry: food({ roughness: 0.55, clearcoat: 0.18, clearcoatRoughness: 0.4, normalMap: rough, normalScale: new THREE.Vector2(0.5, 0.5) }),
    paper: food({ roughness: 0.72, side: THREE.DoubleSide, map: skins.check(), normalMap: K.bump('crumple', { size: 512, strength: 2.4, repeat: [Q.check / 90, Q.check / 90] }, 11, 5), normalScale: new THREE.Vector2(1.5, 1.5) }),
    board: mat.paint('#ffffff', { map: skins.staves(), roughness: 0.5, clearcoat: 0.18, clearcoatRoughness: 0.4 }),
  };

  // ---------------------------------------------------------------- rough masses
  const drum = (r, y0, y1, [x, z] = D.axis) => xf(K.cyl(r, y1 - y0, { seg: 40 }), { p: [x, y0, z] }), L = D.lettuce;
  m.block(drum(B.r, 0, B.h, [0, 0]), drum(D.bunB.profile[3][0], D.bunB.y, D.bunB.y + D.bunB.h), drum(L.r, L.y - 5, L.y + 1), ...D.tomato.at.map((p) => drum(D.tomato.r, D.tomato.y, D.tomato.y + D.tomato.t, at(p))),
    ...D.patty.map((p) => drum(p.r, p.y, p.y + p.h)), ...D.cheese.map((c) => xf(K.box(c.half * 2, c.t, c.half * 2), { r: [0, -c.rot, 0], p: [ax, c.y, az] })), drum(58, 78, 84), xf(K.lathe(D.bunT.profile, { seg: 40 }), { p: [ax, D.bunT.y, az] }),
    ...D.fries.map(([x, z, y, dir, tilt, len, w]) => xf(K.box(w, w, len), { r: [-tilt, dir, 0], p: [x, y, z] })));

  // ---------------------------------------------------------------- 1. board and paper
  const seg = n(120, 40), lid = K.boxUV(K.lathe([[B.r - 4.4, B.h], [B.r - 9, B.h], [B.r - 10, B.h - 1], [B.r - 11.4, B.h - 1], [B.r - 12.4, B.h], [0, B.h]], { seg }), 2 * B.r), edge = K.lathe([[0, 0], [B.r - 5, 0], [B.r - 1.6, 1], [B.r - 0.2, 3.4], [B.r, 7], [B.r - 0.4, 10.6], [B.r - 2, 13.2], [B.r - 4.4, B.h]], { seg, crease: 180 });
  const wrap = edge.attributes.uv; for (let i = 0; i < wrap.count; i++) { const f = (wrap.getY(i) * 6) % 2; wrap.setXY(i, 0.08 + 0.84 * (f < 1 ? f : 2 - f), 0.27 + edge.attributes.position.getY(i) / 260); } // the grain runs to and fro round the edge, so it meets itself
  const plate = xf(merge(lid, edge), { r: [0, 24, 0] });
  m.part('Board', { zh: '相思木盤', tech: '車削＋拼板木紋貼圖', explode: [0, 0, 0], note: '六條木板各有自己的色調與木紋' }, mesh(plate, M.board)); F.lay(plate);
  const pk = [0, 0.3, 0.45, ...range(n(22, 12), (i, N) => 0.55 + 0.45 * i / (N - 1))], pn = n(190, 80), fold = K.noise(33), crease = (x, z) => { let s = 0, a = 1, f = 0.042; for (let i = 0; i < 3; i++) { s += a * (1 - 2 * Math.abs(fold(x * f, z * f, i * 5))); a *= 0.5; f *= 2.1; } return s; };
  const press = (x, z) => smooth(48, 74, polar(x, z)[0]); // flat where the burger stands on it
  const paperLen = (a) => square(a, Q.half, Q.rot, 40) + 0.5 * nz(a * 9, 3), sheetRows = drape(F, { at: Q.at, na: pn, ks: pk, len: paperLen, bend: 16, hang: 52, gap: 0.4 }).map((r) => r.map(([x, y, z]) => { const c = crease(x, z) * press(x, z), d = Math.hypot(x, z), free = smooth(B.r - 4, B.r + 8, d); return [x + c * 0.5 * free, y + 0.25 + Math.max(0, c + 0.35) * 1.9 * (1 - free) + c * 0.8 * free, z - c * 0.5 * free]; }));
  const paper = K.grid(sheetRows, { closeV: true, uv: (u, v) => { const a = v * TAU, s = pk[Math.round(u * (pk.length - 1))] * paperLen(a), b = a - Q.rot * RAD; return [s * Math.cos(b) / Q.check + 0.5, s * Math.sin(b) / Q.check + 0.5]; } }), grease = ramp([[0, '#f3ead8'], [1, '#c9a873']]) /* the print is laid out on the flat sheet, so it folds with it */;
  K.tint(paper, ([x, y, z]) => { const [r] = polar(x, z), fry = Math.min(...D.fries.map((f) => Math.hypot(x - f[0], z - f[1]))); return grease(0.62 * smooth(78, 58, r + 14 * nz(x * 0.05, z * 0.05)) + 0.5 * smooth(26, 6, fry + 12 * nz(x * 0.09, z * 0.09, 4))).multiplyScalar(0.86 + 0.16 * smooth(-0.7, 0.7, crease(x, z))); });
  if (paper.attributes.normal.getY(40) < 0) { const N = paper.attributes.normal; for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; const I = paper.index.array; for (let k = 0; k < I.length; k += 3) [I[k + 1], I[k + 2]] = [I[k + 2], I[k + 1]]; }
  m.part('Paper', { zh: '烘焙紙', tech: '堆疊貼合：方紙從中心鋪出去，超過盤緣就折下', explode: [0, 0, 0] }, mesh(paper, M.paper)); F.lay(paper);

  // ---------------------------------------------------------------- 2. bottom bun
  const under = F.soft(4), b0 = D.bunB, blow = (a, y) => 1 + 0.012 * Math.sin(2 * a + 1) + 0.022 * nz(Math.cos(a) * 1.7, Math.sin(a) * 1.7, y * 0.04); // no bun is round
  const cutB = (x, z) => b0.y + b0.h + 0.9 * nz(x * 0.045, z * 0.045, 9) - 0.5 * smooth(40, 57, polar(x, z)[0]), side = K.spline([[0, 0], [22, -0.1], ...b0.profile]);
  const heel = K.surface((u, v) => { const a = v * TAU, [r, y] = side(u), R = r * blow(a, y), x = ax + R * Math.cos(a), z = az + R * Math.sin(a); return [x, lerp(under.at(x, z) + 0.2 + y, cutB(x, z) - (b0.h - y), y / b0.h), z]; }, n(30, 14), n(130, 48), { closeV: true, uv: (u, v, p) => [(p[0] - ax) * (1 + 0.5 * u) / 64, (p[2] - az) * (1 + 0.5 * u) / 64] });
  const heelColour = ramp([[0, '#8a4715'], [0.28, '#ab6322'], [0.55, '#cf9145'], [0.8, '#ecca8b'], [1, '#d9a45a']]);
  K.tint(heel, ([x, y, z]) => heelColour((y - b0.y) / b0.h + 0.16 * nz(x * 0.07, y * 0.1, z * 0.07) + 0.05 * nz(x * 0.4, y * 0.4, z * 0.4)));
  /** The cut face: ends exactly on the crust's last ring. */
  const cutFace = (ring, y, up) => { const g = K.surface((u, v) => { const k = 1 - u, p = ring(v * TAU), x = ax + (p[0] - ax) * k, z = az + (p[2] - az) * k; return [x, u < 1e-6 ? p[1] : y(x, z), z]; }, n(14, 8), n(130, 48), { closeV: true, flip: !up, uv: (u, v) => [0.5 + 0.5 * (1 - u) * Math.cos(v * TAU), 0.5 + 0.5 * (1 - u) * Math.sin(v * TAU)] }); return g; };
  const rimB = (a) => { const R = b0.profile.at(-1)[0] * blow(a, b0.h), x = ax + R * Math.cos(a), z = az + R * Math.sin(a); return [x, cutB(x, z), z]; }, faceB = cutFace(rimB, cutB, true);
  const cream = (o) => { o.userData.cut = '#f0d49b'; return o; };
  layer('BunBottom', { zh: '麵包底', step: 'form', tech: '車削後變形：底面貼紙，側面被壓得外鼓', explode: [0, 5, 0] }, b0.y, cream(mesh(heel, M.crust)), cream(mesh(faceB, M.crumbB))); F.lay(faceB, heel);

  // ---------------------------------------------------------------- 3. sauce on the bun, spread with the back of a spoon
  const sauceTint = ramp([[0, '#dfb566'], [0.5, '#edcf8e'], [1, '#f8e4b4']]), speck = (x, z) => smooth(0.52, 0.7, nz(x * 0.9, z * 0.9, 3));
  const saucePaint = (k, a, s, [x, y, z]) => sauceTint(0.5 + 0.8 * nz(x * 0.12, y * 0.3, z * 0.12)).lerp(new THREE.Color('#5f7a2c'), speck(x, z) * 0.7);
  const pool = (field, r, t, seed) => { const ks = rows(n(18, 12), 0.75), at0 = [ax + 1, az + 1], out = (a) => r + 4 * nz(Math.cos(a) * 1.6, Math.sin(a) * 1.6, seed) + 2 * Math.sin(3 * a + seed), soft = field.soft(5); return slab(disc(at0, out, (x, z) => soft.at(x, z) - 0.2, ks, n(80, 40)), ks, (k, a) => t * (0.8 + 0.32 * Math.sin(k * r * 0.52 - a + seed)) * (1 - 0.35 * k * k), { paint: saucePaint, round: 5 }); };
  const spread = pool(F, 46, 2, 2); layer('SauceBottom', { zh: '底層醬', step: 'detail', tech: '堆疊貼合：湯匙抹開的螺旋', explode: [0, 14, 0] }, b0.y + b0.h, mesh(spread, M.sauce)); F.lay(spread);

  // ---------------------------------------------------------------- 4. lettuce: two leaves, stems crossing in the middle
  /** heading: where the leaf points; its frill shows on that side, the stem side stays hidden under the tomato. shift slides the frill so that the two never match. */
  const rest = (a, b, k = 7) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return lerp(a, b, h) + k * h * (1 - h); }; // the higher of two, without a crease where they swap
  function leaf(heading, shift, drop) {
    // well softened, or the edge of the leaf underneath prints through this one like a ghost
    const ground = F.grown(3).soft(6), nu = n(26, 14), na = n(312, 100), h = heading * RAD, stem = [ax - 40 * Math.cos(h), az - 40 * Math.sin(h)], P = [], tone = [];
    const outer = (b) => { const off = Math.abs(Math.atan2(Math.sin(b - h), Math.cos(b - h))) / RAD, w = smooth(136, 96, off); return lerp(50, frill(b + shift)[0] - drop, w); };
    for (let i = 0; i < nu; i++) { P.push([]); tone.push([]); }
    for (let j = 0; j < na; j++) {
      const a = h + TAU * j / na, c = Math.cos(a), s = Math.sin(a); let R = 0; for (;;) { const [r, b] = polar(stem[0] + (R + 1) * c, stem[1] + (R + 1) * s); if (r > outer(b) || R > 140) break; R += 0.5; }
      for (let i = 0; i < nu; i++) {
        const u = 1 - (1 - i / (nu - 1)) ** 1.7, x0 = stem[0] + R * u * c, z0 = stem[1] + R * u * s, [r, b] = polar(x0, z0), Ro = outer(b), q = clamp((r - 50) / Math.max(4, Ro - 50)) * smooth(50, 60, Ro);
        // the ruffle: the drawn waves grow from nothing, the short ones last; a quarter turn later the same waves push sideways, so crests lean over into folds
        const e = b + shift, e2 = uneven(e); let wave = 0, lean = 0; L.waves.forEach(([k, amp, p], o) => { const grow = q ** (0.9 + 0.4 * o); wave += amp * grow * Math.sin(k * e2 + p); lean += amp * 0.0135 * grow * q * Math.cos(k * e2 + p); });
        const b2 = b + lean, r2 = r + 0.12 * wave * q, x = ax + r2 * Math.cos(b2), z = az + r2 * Math.sin(b2), g = ground.at(x, z) + 0.7, blister = 0.55 * nz(x * 0.16, z * 0.16, heading) + 0.3 * nz(x * 0.4, z * 0.4, heading);
        const free = lerp(ground.at(ax + 52 * Math.cos(b), az + 52 * Math.sin(b)) + 0.6, L.y - 1.2 - drop * 0.6, smooth(0, 1, q)) + wave + blister * (0.4 + q);
        P[i].push([x, rest(g + 0.4 + blister * 0.6, q > 0 ? free : 0), z]); tone[i].push(clamp(q * (0.5 + 0.11 * wave)));
      }
    }
    const T = skins.LEAF, g = K.grid(P, { closeV: true }), W = na + 1, uv = g.attributes.uv, pos = g.attributes.position, col = new Float32Array(pos.count * 3), crest = ramp([[0, '#f4ffe0'], [0.5, '#ffffff'], [1, '#fbffb8']]);
    const run = new Float32Array(W); // length along the leaf, not along the ground, so the veins keep their scale where it hangs
    for (let i = 0; i < nu; i++) for (let j = 0; j < W; j++) { const k = i * W + j, dx = pos.getX(k) - stem[0], dz = pos.getZ(k) - stem[1], a = TAU * j / na; if (i) run[j] += Math.hypot(pos.getX(k) - pos.getX(k - W), pos.getY(k) - pos.getY(k - W), pos.getZ(k) - pos.getZ(k - W)); uv.setXY(k, 0.5 - run[j] * Math.sin(a) / T.size, T.foot + run[j] * Math.cos(a) / T.size); const q = tone[i][j % na]; crest(q).multiplyScalar(0.92 + 0.12 * nz(dx * 0.05, dz * 0.05, 2) - 0.3 * smooth(0.45, 0, q) * smooth(0.6, 0.95, i / nu)).toArray(col, k * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
  }
  const lower = leaf(268, 0.2, 2.5); F.lay(lower); const upper = leaf(82, 0, 0); F.lay(upper);
  layer('Lettuce', { zh: '生菜', step: 'form', tech: '雙曲波浪邊：三種波長疊加，波峰側傾', explode: [0, 28, 0], note: '兩片葉子梗部交疊，波浪只長在露出來的一側；葉脈是會分枝的筆畫，同一組筆畫也畫成法線貼圖' }, L.y, mesh(lower, M.leaf), mesh(upper, M.leaf));

  // ---------------------------------------------------------------- 5. tomato: three slices, each one leans on the one before
  const T = D.tomato, tk = rows(n(12, 8), 0.7), slices = T.at.map((p, i) => {
    const [x, z] = at(p), plane = F.seat(x, z, T.r * 0.92, { sink: 1.8, tilt: 5 }), soft = F.soft(7), y = (px, pz) => lerp(plane(px, pz), soft.at(px, pz), 0.42), lob = (a) => T.r * (1 + 0.02 * Math.sin(2 * a + i * 2) + 0.012 * Math.sin(7 * a + i));
    const g = slab(disc([x, z], lob, y, tk, n(96, 36)), tk, (k) => T.t * (1 - 0.1 * k), { round: 7, uv: (k, a) => { const q = k * 0.985, b = a + i * 2.1; return [0.5 + 0.5 * q * Math.cos(b), 0.5 + 0.5 * q * Math.sin(b)]; } }); F.lay(g); const o = mesh(g, M.tomato); o.userData.cut = '#d8472c'; return o;
  });
  layer('Tomato', { zh: '番茄片', tech: '堆疊貼合：每片靠在前一片上', explode: [0, 44, 0], note: '籽室、果膠、籽都畫在同一張貼圖，深度與顏色同源' }, T.y, slices);

  // ---------------------------------------------------------------- 6. patties: a distance field made of grains
  const grain = cells(7), clump = cells(19), browned = ramp([[0, '#32190d'], [0.3, '#6a3a1f'], [0.62, '#9a6038'], [1, '#c28a56']]), char = new THREE.Color('#170b06'), fat = new THREE.Color('#d9a066'), rare = new THREE.Color('#8a3a26');
  function patty(k, field) {
    const P = D.patty[k], s = k * 31 + 3, H = P.h / 2, size = 3.7, [cx, cz] = at(P.at), bars = (x, z) => { const q = x * Math.cos(0.5 + k) + z * Math.sin(0.5 + k), w = Math.abs(((q / 17 + 0.31 * k) % 1 + 1) % 1 - 0.5) * 17; return smooth(3.6, 2, w + 0.8 * nz(x * 0.2, z * 0.2, s)); };
    const seam = (x, y, z) => { const w = 0.9 * nz(x * 0.16, y * 0.16, z * 0.16 + s), v = 0.9 * nz(x * 0.16 + 9, y * 0.16, z * 0.16 + s); return grain(x / size * 0.8 + w, y / size + v + s, z / size * 0.9 - w); }; // warped, so the grains read as strands and not as beans
    const f = ([x, y, z]) => {
      const a = Math.atan2(z, x), r = Math.hypot(x, z), R = P.r + 2.4 * nz(Math.cos(a) * 2.2, Math.sin(a) * 2.2, s) + 1.2 * nz(Math.cos(a) * 7, Math.sin(a) * 7, s) - 1.4, q0 = r - R + 6, q1 = Math.abs(y) - H + 6, d = Math.hypot(Math.max(q0, 0), Math.max(q1, 0)) + Math.min(Math.max(q0, q1), 0) - 6; if (d > 3.5 || d < -5) return d;
      const c = seam(x, y, z), lump = smooth(0, 0.34, c.gap) - 0.66 + (c.id - 0.5) * 0.5, big = clump(x / 11 + 0.3 * nz(x * 0.1, z * 0.1, s), y / 10 + s, z / 11), bulk = smooth(0, 0.3, big.gap) - 0.6, crack = Math.max(0, 0.1 - Math.abs(nz(Math.cos(a) * 4, y * 0.05, Math.sin(a) * 4 + s))) * 22 * smooth(R - 12, R, r);
      return d - 0.95 * lump - 1.5 * bulk - 0.7 * nz(x * 0.36, y * 0.36, z * 0.36 + s) + crack + (y > 0 ? 0.7 : 0.4) * bars(x, z) * smooth(H - 5, H, Math.abs(y));
    };
    const g = K.sdfMesh(f, [[-P.r - 5, P.r + 5], [-H - 3, H + 3], [-P.r - 5, P.r + 5]], 1.63 / Math.sqrt(detail));
    K.tint(g, ([x, y, z], [nx, ny]) => {
      const c = seam(x, y, z), id = c.id, big = clump(x / 11 + 0.3 * nz(x * 0.1, z * 0.1, s), y / 10 + s, z / 11), deep = Math.max(0.75 * smooth(0.26, 0.02, c.gap), smooth(0.22, 0.02, big.gap)), low = nz(x * 0.06, y * 0.1, z * 0.06 + s), v = 0.5 + (id - 0.5) * 0.42 + 0.35 * low - 0.5 * deep + 0.14 * nz(x * 0.8, y * 0.8, z * 0.8), col = browned(v), edge = smooth(H - 4.2, H - 0.6, Math.abs(y));
      if (id > 0.88) col.lerp(fat, 0.38 * (1 - deep)); if (id < 0.16) col.lerp(rare, 0.45 * (1 - deep) * (1 - edge)); // some grains are fat, some still a little pink
      return col.lerp(char, clamp(bars(x, z) * smooth(0.45, 0.8, Math.abs(ny)) * edge * 0.9 + edge * smooth(0.0, 0.4, low + 0.1) * 0.35));
    });
    { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z) || 1, w = y / r * smooth(15, 45, r); g.attributes.uv.setXY(i, x * (1 + w) / 26, z * (1 + w) / 26); } } // the side is folded out flat: one projection, no seams
    // meat is soft: the underside takes the shape of what it lies on, the top stays a plane
    const plane = field.seat(cx, cz, P.r * 0.9, { sink: k ? 0.7 : 3.2, tilt: 2.5 }), soft = field.soft(6); K.warp(g, ([x, y, z]) => { const X = cx + x, Z = cz + z, w = smooth(H, -H, y); return [X, plane(X, Z) + H + y + w * 0.6 * clamp(soft.at(X, Z) - plane(X, Z), -3, 1.5), Z]; });
    g.userData = { y: plane.y }; return g;
  }
  const meat = (g) => { const o = mesh(g, M.patty); o.userData.cut = '#a05a38'; return o; };

  // ---------------------------------------------------------------- 7. cheese: a square sheet laid from the middle, melted where it hangs
  const cheddar = ramp([[0, '#e8860c'], [0.45, '#f6a51f'], [1, '#ffc04a']]);
  function cheese(k, field) {
    const C = D.cheese[k], R = D.patty[k].r - 2, reach = (a) => square(a, C.half, C.rot, 9) + 0.8 * nz(Math.cos(a) * 3, Math.sin(a) * 3, k + 4), over = (a) => Math.max(0, reach(a) - R), len = (a) => Math.min(reach(a), R) + over(a) * 1.5; // warm cheese stretches as it hangs
    const ks = rows(n(32, 16), 0.8), na = n(144, 64), r = drape(field.grown(1.1), { at: at(C.at), len, ks, na, bend: 5, hang: 84, gap: 0.1, even: 3 });
    const loose = r.map((row, i) => row.map(([x, y, z], j) => { const a = TAU * j / na, o = clamp(over(a) / 14) * smooth(R / len(a) * 0.96, 1, ks[i]), w = o * (1.5 * Math.sin(9 * a + k * 2) + 0.8 * Math.sin(17 * a + k)); return [x + w * Math.cos(a) * 0.8, y, z + w * Math.sin(a) * 0.8]; })); // the hanging corners ripple
    const t = (q, a) => C.t * (1 - 0.22 * smooth(0.5, 0.86, q) * clamp(over(a) / 6) + 0.42 * smooth(0.88, 1, q) * clamp(over(a) / 9)) * (0.94 + 0.12 * nz(q * 9, a * 3, k)); // thin over the edge, a fat bead at the bottom
    return slab(loose, ks, t, { round: 6, bulge: 1.15, uv: (q, a, s, [x, y, z]) => [(x + y * Math.cos(a)) / 40, (z + y * Math.sin(a)) / 40], paint: (q, a, s, [x, y, z]) => cheddar(0.52 + 0.5 * nz(x * 0.05, y * 0.12, z * 0.05 + k * 9) + 0.32 * smooth(0.94, 1, q) - 0.3 * smooth(R / len(a) * 0.9, R / len(a) * 1.08, q) * smooth(0.97, 0.8, q) - (s < 0 ? 0.25 : 0)) });
  }
  const tier = [0, 1].map((k) => { const p = patty(k, F); F.lay(p); const y = p.userData.y, c = cheese(k, F); F.lay(c); return { p, c, y }; });
  tier.forEach(({ p, c, y }, k) => {
    layer(k ? 'PattyTop' : 'PattyBottom', { zh: k ? '上層牛肉排' : '下層牛肉排', step: 'form', tech: '距離場：碎肉顆粒＋裂縫', explode: [0, k ? 102 : 60, 0], note: '每顆絞肉有自己的顏色；格線焦痕同時壓低與變黑' }, y, meat(p));
    const o = mesh(c, M.cheese); o.userData.cut = '#f4a62a'; layer(k ? 'CheeseTop' : 'CheeseBottom', { zh: k ? '上層起司' : '下層起司', tech: '堆疊貼合：從中心鋪開，越過肉緣就彎下', explode: [0, k ? 127 : 85, 0], note: '四角垂下的部分拉長 1.5 倍，末端增厚成一顆珠' }, y + D.patty[k].h, o);
  });

  // ---------------------------------------------------------------- 8. pickles and red onion
  const G = D.pickle, gk = rows(n(10, 7), 0.75), chips = G.at.map((p, i) => {
    const [x, z] = at(p), plane = F.seat(x, z, G.r * 0.9, { sink: 1, tilt: 6 }), soft = F.soft(5), d = i * 1.3, y = (px, pz) => plane(px, pz) + 0.5 * clamp(soft.at(px, pz) - plane(px, pz), -5, 1) + 0.42 * Math.sin((px * Math.cos(d) + pz * Math.sin(d)) * 1.5) + 0.42; // crinkle cut
    const g = slab(disc([x, z], (a) => G.r * (1 + 0.03 * Math.sin(2 * a + i) + 0.012 * Math.sin(9 * a)), y, gk, n(66, 28)), gk, () => G.t, { round: 5, uv: (k, a) => { const b = a + i * 1.7, q = k * 0.98; return [0.5 + 0.5 * q * Math.cos(b), 0.5 + 0.5 * q * Math.sin(b)]; } }); F.lay(g); const o = mesh(g, M.pickle); o.userData.cut = '#9aa03e'; return o;
  });
  layer('Pickles', { zh: '醃黃瓜片', tech: '堆疊貼合＋波浪切面', explode: [0, 145, 0] }, G.y, chips);

  const O = D.onion, skinTone = ramp([[0, '#6d1f4e'], [0.55, '#9a3a70'], [1, '#c979a6']]), fleshTone = ramp([[0, '#d9a6c4'], [0.45, '#f1dfe8'], [1, '#fbf5f3']]);
  /** One ring: a soft rectangle swept round a loose circle that lies on the field. Purple outside, white within. */
  function onionRing([px, pz, r], i, inner) {
    const [x, z] = at([px, pz]), na = n(72, 40), plane = F.seat(x, z, r, { sink: 2, tilt: 5, ring: 0.7 }), soft = F.soft(4), t = O.t * (inner ? 0.86 : 1), w = inner ? 2.6 : 3.1, sec = K.superellipse(w / 2, t / 2, 3.2, 10);
    const path = range(na, (j) => { const a = TAU * j / na, q = r * (1 + 0.04 * Math.sin(2 * a + i) + 0.02 * Math.sin(3 * a + 2 * i)), X = x + q * Math.cos(a), Z = z + q * Math.sin(a); return [X, plane(X, Z) + 0.75 * clamp(soft.at(X, Z) - plane(X, Z), -4.5, 2) + t / 2, Z, a]; });
    const g = K.grid(path.map(([X, Y, Z, a]) => sec.map(([u, v]) => { const tilt = 0.16 * Math.sin(a * 2 + i); return [X + (u + v * tilt) * Math.cos(a), Y + v, Z + (u + v * tilt) * Math.sin(a)]; })), { closeU: true, closeV: true }), W = sec.length + 1, C = new Float32Array(g.attributes.position.count * 3); K.orient(g);
    for (let a = 0; a <= na; a++) for (let j = 0; j < W; j++) { const [u] = sec[j % sec.length], q = u / w + 0.5, p = path[a % na], sh = nz(Math.cos(p[3]) * 5, Math.sin(p[3]) * 5, i); fleshTone(1.15 - q + 0.2 * sh).lerp(skinTone(0.45 + 0.6 * sh), smooth(0.74, 0.97, q) * (inner ? 0.55 : 1)).toArray(C, (a * W + j) * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g;
  }
  const ringMeshes = O.rings.flatMap((p, i) => { const out = [onionRing(p, i, false)]; if (p[2] > 22) out.push(onionRing([p[0] + 0.5, p[1] - 0.4, p[2] - 4.4], i + 7, true)); F.lay(...out); return out; });
  const onion = mesh(merge(...ringMeshes), M.onion); onion.userData.cut = '#f0dbe6'; layer('Onion', { zh: '紫洋蔥圈', tech: '沿高度場起伏的環', explode: [0, 161, 0] }, O.y, onion);

  // ---------------------------------------------------------------- 9. top bun: a dome whose underside sinks into the toppings
  const t0 = D.bunT, seat = F.seat(ax, az, 52, { sink: 4, tilt: 2 }), bed = F.soft(9), yT = seat.y, cutT = (x, z) => lerp(seat(x, z), Math.max(bed.at(x, z), seat(x, z) - 3), 0.5) + 0.5 * nz(x * 0.06, z * 0.06, 2);
  const crown = (u, a) => { const [r, y] = dome(u), lift = 1 - smooth(0.7, 1, u), q = r * blow(a + 2, y * 1.5), x = ax + q * Math.cos(a), z = az + q * Math.sin(a), dent = 0.7 * nz(x * 0.05, y * 0.05, z * 0.05) + 0.25 * nz(x * 0.14, y * 0.14, z * 0.14); return [x, lerp(cutT(x, z) + y, seat(x, z) + y, Math.min(1, y / 9)) + dent * lift, z]; };
  const top = K.surface((u, v) => crown(u, v * TAU), n(60, 22), n(160, 56), { closeV: true, flip: true, uv: (u, v) => { const s = u * domeArc / 62; return [s * Math.cos(v * TAU), s * Math.sin(v * TAU)]; } });
  // egg wash browns the top and runs out towards the side; the waist where it touched its neighbour in the tin stays pale
  const baked = ramp([[0, '#6f330e'], [0.3, '#8a4515'], [0.52, '#a9601f'], [0.7, '#cd8a38'], [0.83, '#f2b965'], [0.95, '#fdd085'], [1, '#d39548']]);
  const cap1 = (c) => c.setRGB(Math.min(1, c.r), Math.min(1, c.g), Math.min(1, c.b)); // glTF allows no vertex colour above 1
  K.tint(top, ([x, y, z], _, [s, t]) => { const u = Math.hypot(s, t) * 62 / domeArc, a = Math.atan2(t, s), blot = nz(x * 0.045, y * 0.05, z * 0.045 + 4), fine = nz(x * 0.22, y * 0.22, z * 0.22), brush = nz(Math.cos(a) * 12, Math.sin(a) * 12, u * 2.5); return cap1(baked(clamp(u + (0.17 * blot + 0.08 * fine + 0.09 * brush * smooth(0.04, 0.3, u)) * smooth(1, 0.8, u))).multiplyScalar(1 + 0.09 * nz(x * 0.9, y * 0.9, z * 0.9) - 0.16 * smooth(0.3, 0.6, nz(x * 0.34, y * 0.34, z * 0.34 + 7)) * smooth(0.8, 0.5, u))); });
  const rimT = (a) => crown(1, a), faceT = cutFace(rimT, cutT, false);
  layer('BunTop', { zh: '麵包蓋', step: 'form', tech: '車削後變形：頂部起伏，底面陷進配料', explode: [0, 200, 0], note: '顏色沿子午線由焦糖到奶黃，再加三種尺度的雜訊' }, yT, cream(mesh(top, M.crust)), cream(mesh(faceT, M.crumbT)));

  // ---------------------------------------------------------------- 10. sesame, exactly where the sheet put it
  const grainOf = K.xf(K.lathe([[0, -1.75], [0.85, -1.2], [1.1, -0.2], [0.8, 0.9], [0, 1.85]], { seg: n(8, 6), crease: 180 }), { s: [1, 1, 0.5], r: [90, 0, 0] }), rs = K.rng(4), tones = ['#f7e6bd', '#fbf0d2', '#f1d9a2', '#efd090', '#f9ebc6'];
  const seedList = seeds.map((s) => { const f = K.frameAt((u, v) => crown(u, v * TAU), Math.max(0.004, s.u), s.a / TAU, true), q = K.aim(f.n).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rs.range(-0.22, 0.22), s.turn, rs.range(-0.22, 0.22)))); return { m: K.mat4({ p: f.p.map((v, i) => v + f.n[i] * 0.22 * s.size), q, s: s.size * 1.06 }), color: rs.pick(tones) }; });
  layer('Sesame', { zh: '白芝麻', step: 'detail', tech: '最小間距撒點＋陣列', explode: [0, 200, 0], note: `${seeds.length} 顆，位置讀自三視圖` }, yT, K.instances(grainOf, M.seed, seedList));

  // ---------------------------------------------------------------- 11. sauce under the lid, and the runs that escaped
  const topSauce = pool(F, 49, 2.8, 5), solid = K.group(...tier.flatMap(({ p, c }) => [mesh(p, M.patty), mesh(c, M.cheese)]), ...chips.map((c) => mesh(c.geometry, M.pickle)), mesh(onion.geometry, M.onion));
  const wall = (a, y) => { const c = Math.cos(a), s = Math.sin(a), h = K.hit(solid, [ax + 95 * c, y, az + 95 * s], [-c, 0, -s]); return h ? Math.hypot(h.p[0] - ax, h.p[2] - az) : 50; };
  const runs = D.drips.map(([deg, len, w], i) => {
    const a = deg * RAD, c = Math.cos(a), s = Math.sin(a), yc = (r) => cutT(ax + r * c, az + r * s), y1 = yc(55) - 0.6, N = 14, path = [[46, yc(46) - 1], [51, yc(51) - 0.8]]; let r = 55;
    // it leaves the pool under the lid, then follows the wall it slides down; it may cling to a step but never jumps inward
    for (let q = 0; q <= N; q++) { const y = y1 - len * q / N, h = Math.max(...[-0.05, 0, 0.05].map((d) => wall(a + d, y))); r = Math.max(Math.min(h - w * 0.06, r + 1.2), r - 1.7); path.push([r, y]); }
    const P = path.map(([q, y], k) => { const b = a + 0.035 * Math.sin(k * 0.45 + i); return [ax + q * Math.cos(b), y, az + q * Math.sin(b)]; }), last = P.length - 1, thick = (k) => w * (k < 2 ? 0.8 : lerp(0.66, 0.31, smooth(1, 7, k)));
    const blobs = [...range(last, (k) => K.sdf.capsule(P[k], P[k + 1], thick(k), thick(k + 1))), K.sdf.ellipsoid(P[last], [w * 0.42, w * 0.52, w * 0.42])];
    const lo = [0, 1, 2].map((k) => Math.min(...P.map((p) => p[k])) - 6), hi = [0, 1, 2].map((k) => Math.max(...P.map((p) => p[k])) + 6); return K.sdfMesh(K.sdf.blend(1.6, ...blobs), [0, 1, 2].map((k) => [lo[k], hi[k]]), 1.15 / Math.sqrt(detail));
  });
  const dripMesh = K.tint(merge(...runs), ([x, y, z]) => saucePaint(0, 0, 1, [x, y, z])); layer('SauceTop', { zh: '上層醬與滴痕', step: 'detail', tech: '堆疊貼合＋距離場滴痕（沿側面往下走）', explode: [0, 179, 0] }, O.y + 4, mesh(topSauce, M.sauce), mesh(dripMesh, M.sauce));

  // ---------------------------------------------------------------- 12. fries, and seeds that fell off
  const potato = ramp([[0, '#b8691c'], [0.35, '#dc9730'], [0.7, '#f0bc58'], [1, '#f7d283']]), sticks = D.fries.map(([x, z, y, dir, tilt, len, w], i) => {
    const bend = 1.8 * Math.sin(i * 2.3), N = 15, sec = (t) => K.superellipse(w / 2 * (1 - 0.1 * nz(t * 3, i)), w / 2 * (1 - 0.1 * nz(t * 3, i + 9)), 5, 24), ring = (t, k = 1) => sec(t).map(([u, v]) => [u * k + bend * Math.sin(t * Math.PI), v * k + 0.3 * nz(t * 6, u * 0.3, v * 0.3 + i), (t - 0.5) * len]);
    const g = K.loft([ring(0, 0.72), ...range(N, (k) => ring(0.02 + 0.96 * k / (N - 1))), ring(1, 0.72)], { n: n(34, 12) });
    K.tint(g, ([u, v, q], nn) => potato(0.62 + 0.4 * nz(u * 0.2, v * 0.2, q * 0.08 + i * 5) + 0.25 * nz(u * 0.7, v * 0.7, q * 0.5 + i) - 0.5 * smooth(len / 2 - 9, len / 2, Math.abs(q)) - 0.42 * smooth(0.6, 0.95, Math.min(Math.abs(u - bend * Math.sin((q / len + 0.5) * Math.PI)), Math.abs(v)) / (w / 2)))); // crisp brown ends and edges
    K.boxUV(g, 18); return xf(g, { r: [-tilt, dir, 0], p: [x, y, z] });
  });
  m.part('Fries', { zh: '薯條', tech: '放樣：四角微圓、略彎', explode: [0, 0, 0] }, mesh(merge(...sticks), M.fry)); F.lay(...sticks);
  const strays = [[-60, 58], [-38, 67], [22, 70], [-72, 44], [4, 77], [-60, -58], [48, -60]].map(([x, z], i) => ({ m: K.mat4({ p: [x, F.at(x, z) + 0.4, z], r: [0, i * 67, 0], s: 0.95 }), color: tones[i % 5] }));
  m.part('StraySeeds', { zh: '掉落的芝麻', step: 'detail', tech: '陣列', explode: [0, 0, 0] }, K.instances(grainOf, M.seed, strays));

  // ---------------------------------------------------------------- motion: lift apart, then drop one by one; every landing sends a small squash down the pile
  const STACK = [['BunBottom', 'SauceBottom'], ['Lettuce'], ['Tomato'], ['PattyBottom'], ['CheeseBottom'], ['PattyTop'], ['CheeseTop'], ['Pickles'], ['Onion', 'SauceTop'], ['BunTop', 'Sesame']], part = (q) => m.parts.find((p) => p.name === q), floor = b0.y;
  const LIFT = 0.8, FALL = 3, GAP = 0.42, DROP = 0.4, land = (i) => FALL + i * GAP + DROP;
  m.motion('Stack', { zh: '疊起來', period: 9, sounds: STACK.slice(1).map((_, i) => ({ t: land(i + 1), kind: 'thud', f: 150 - i * 6, gain: 0.3 })) }, (t) => {
    let squash = 0; for (let i = 1; i < STACK.length; i++) { const d = t - land(i); if (d > 0) squash += (i === STACK.length - 1 ? 0.075 : 0.045) * Math.exp(-6.5 * d) * Math.sin(15 * d); }
    STACK.forEach((names, i) => names.forEach((q) => { const { inner, explode } = part(q), y = inner.userData.base, up = smooth(LIFT, LIFT + 1.5, t - (STACK.length - i) * 0.05), k = clamp((t - land(i) + DROP) / DROP), off = explode.y * 0.8 * up * (1 - k * k), s = t > land(i) || t < LIFT ? squash : 0; inner.position.y = floor + (y - floor) * (1 - s) + off + 1.2 * up * (1 - k) * Math.sin(t * 2.4 + i); inner.scale.set(1 + 0.45 * s, 1 - s, 1 + 0.45 * s); }));
  });
  if (m.control) m.control('Lid', { zh: '掀開麵包蓋', part: 'BunTop', kind: 'toggle', time: 0.9, names: ['掀開麵包蓋', '蓋回去'], hint: '按麵包蓋看裡面' }, (v) => { for (const q of ['BunTop', 'Sesame']) { const g = part(q).inner; g.position.y += 66 * smooth(0, 0.8, v); g.position.z -= 34 * v; g.rotation.x = -0.95 * smooth(0.15, 1, v); } } /* up first, then back, so the toasted side faces you */);
  return m;
}
