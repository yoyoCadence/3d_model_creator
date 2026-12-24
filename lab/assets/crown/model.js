// 寶石王冠: cut stones in claws and collets, petal ornaments bent round an oval band, arches, velvet cap, fur, tufted cushion.
// Ornaments are modelled flat, facing the viewer (x right, y up, z out), then bent round the crown with bend().
import * as K from '../../kit/index.js';
import sheet, { D, place, degrees } from './sheet.js';
import { stone, outline, foil, melee, briolette } from './gems.js';
const { THREE, mat, mesh, group, merge, range, lerp, smooth, clamp, TAU, RAD } = K;

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), rnd = K.rng(14), wob = K.noise(5);
  const Y = D.seat, B = D.band, at = [0, Y, 0], bandMid = (B.y0 + B.y1) / 2; // every crown part has its origin at the crown's own zero

  // ---------------------------------------------------------------- materials
  const shine = { envMapIntensity: 1.65 };
  const polished = mat.gold({ color: '#ffca66', metalness: 0.9, roughness: 0.13, ...shine }), shaded = mat.gold({ color: '#ffffff', vertexColors: true, metalness: 0.8, roughness: 0.25, ...shine }), dull = mat.gold({ color: '#c08a35', roughness: 0.45, ...shine });
  const foilMat = mat.metal('#ffffff', { vertexColors: true, metalness: 0.78, roughness: 0.055, envMapIntensity: 2.5 }), ice = mat.metal('#ffffff', { vertexColors: true, metalness: 0.6, roughness: 0.05, envMapIntensity: 2.2 }), clear = mat.pane('#000000', { opacity: 0.24, roughness: 0.01, ior: 2.33, envMapIntensity: 4, side: THREE.FrontSide });
  const pearl = mat.plastic('#f4ead9', { roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.12, sheen: 0.5, sheenRoughness: 0.4, sheenColor: new THREE.Color('#ffd3da') }), moon = mat.plastic('#8fb8d4', { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, sheen: 1, sheenRoughness: 0.3, sheenColor: new THREE.Color('#e8f6ff') });
  const velvet = (lit) => mat.cloth('#ffffff', { side: THREE.FrontSide, vertexColors: true, roughness: 0.95, sheen: 1, sheenRoughness: 0.38, sheenColor: new THREE.Color(lit), normalMap: K.bump('rough', { size: 256, strength: 0.6, repeat: [4, 5] }, 9, 32, 3) });
  const capMat = velvet('#c02c48'), cushionMat = velvet('#3c57b4'), furMat = mat.paint('#ffffff', { vertexColors: true, roughness: 0.95, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffffff') });
  const enamel = mat.lacquer('#0c1f6e', { roughness: 0.3, metalness: 0.45, clearcoatRoughness: 0.03, normalMap: K.bump('brushed', { size: 256, strength: 1.2, repeat: [6, 1] }) }), thread = mat.gold({ color: '#d9a544', roughness: 0.42, metalness: 0.75 }), silk = mat.cloth('#7d1a30', { roughness: 0.5 });
  const GOLD = new THREE.Color('#ffc963'), DARK = new THREE.Color('#8a541a'), tone = (k) => DARK.clone().lerp(GOLD, clamp(k));

  // ---------------------------------------------------------------- 1. placing and bending
  /** Matrix that stands a flat, viewer-facing piece on the crown: x along the band, y up (leaning with the band), z outward. */
  function stand(deg, y, out = 0, { roll = 0, tip = 0, s = 1 } = {}) {
    const a = deg * RAD, X = new THREE.Vector3(D.ring.rx * Math.cos(a), 0, -D.ring.rz * Math.sin(a)).normalize(), Z = new THREE.Vector3().crossVectors(X, new THREE.Vector3(0, 1, 0)), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, new THREE.Vector3(0, 1, 0), Z));
    q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.atan(D.ring.lean) + tip, 0, roll))); return new THREE.Matrix4().compose(new THREE.Vector3(...place(deg, y, out)), q, new THREE.Vector3(s, s, s));
  }
  /** Bends a flat piece round the crown; its normals turn with it, so facets and creases stay as they were. */
  function bend(g, deg, y0 = 0, out = 0) {
    const p = g.attributes.position, nn = g.attributes.normal, v = new THREE.Vector3(), M = new THREE.Matrix4();
    for (let i = 0; i < p.count; i++) { const th = deg + degrees(p.getX(i)); M.copy(stand(th, 0)); v.fromBufferAttribute(nn, i).transformDirection(M); p.setXYZ(i, ...place(th, y0 + p.getY(i), out + p.getZ(i))); nn.setXYZ(i, v.x, v.y, v.z); } return g;
  }
  const put = (g, M) => g.applyMatrix4(M), local = (x, y, z = 0, roll = 0, s = 1) => K.mat4({ p: [x, y, z], r: [0, 0, roll], s });

  // ---------------------------------------------------------------- 2. the jeweller's parts
  /** Facets -> flat-shaded geometry; colour(f) tints each facet. */
  function facets(list, colour = null) {
    const P = [], N = [], C = []; for (const f of list) { const c = colour?.(f); for (let k = 1; k < f.poly.length - 1; k++) for (const j of [0, k, k + 1]) { P.push(...f.poly[j]); N.push(...f.n); if (c) C.push(c.r, c.g, c.b); } }
    const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(new Float32Array(P.length / 3 * 2), 2)); if (colour) g.setAttribute('color', F(C, 3)); g.setIndex(range(P.length / 3)); return g;
  }
  // facet tones: deep, body, bright, flash. The spread between them is what the eye takes for sparkle
  const TONES = { sapphire: ['#04124e', '#123cc8', '#4274ff', '#bccdff'], ruby: ['#2e0008', '#a8081f', '#ff2342', '#ffa9b0'], emerald: ['#00240f', '#047a40', '#12cc74', '#a4ffd2'], diamond: ['#39434f', '#c2ccd6', '#ffffff', '#ffffff', '#ffe9c8', '#cfe2ff'] };
  const pick = (colour) => { const T = TONES[colour].map((c) => new THREE.Color(c)); return () => { const k = rnd(); return k < 0.2 ? T[0] : k < 0.55 ? T[1] : k < 0.85 ? T[2] : T[3 + Math.floor(rnd() * (T.length - 3))]; }; };
  /** Everything one assembly needs, sorted by material; meshes(tray) turns it into a handful of draw calls. */
  const tray = () => ({ gold: [], shaded: [], foil: [], ice: [], clear: [], pave: [], pearl: [], bead: [], cab: [] });
  /** Tips flat normals towards +y: upright facets then mirror the lit ceiling instead of the dark floor. */
  const lifted = (list, k) => list.map((f) => ({ ...f, n: new THREE.Vector3(f.n[0], f.n[1] + k, f.n[2]).normalize().toArray() }));
  const meleeGeo = facets(lifted(melee(1), 0.45), pick('diamond'));
  // round things as subdivided icosahedra with true sphere normals; the small pearls lose the side that sits in the metal
  const globe = (level, from = -2) => { const g = level < 0 ? new THREE.OctahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, level), p = g.attributes.position.array, P = []; for (let i = 0; i < p.length; i += 9) if ((p[i + 2] + p[i + 5] + p[i + 8]) / 3 > from) P.push(...p.slice(i, i + 9)); const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); o.setIndex(range(P.length / 3)); return o; };
  const pearlGeos = [[globe(1, -0.3), 0, 2.4], [globe(1), 2.4, 2.9], [globe(detail > 0.7 ? 2 : 1), 2.9, 99]], grain = globe(-1), beadGeo = globe(0);
  const PEARLS = ['#ffffff', '#fff4e6', '#f3e6dc', '#fdeeee', '#f6f1ea'];
  function meshes(t) {
    const out = []; if (t.gold.length) out.push(mesh(merge(t.gold), polished)); if (t.shaded.length) out.push(mesh(merge(t.shaded), shaded)); if (t.foil.length) out.push(mesh(merge(t.foil), foilMat)); if (t.ice.length) out.push(mesh(merge(t.ice), ice)); if (t.clear.length) out.push(mesh(merge(t.clear), clear)); if (t.cab.length) out.push(mesh(merge(t.cab), moon));
    if (t.pave.length) out.push(K.instances(meleeGeo, ice, t.pave)); for (const [g, l] of [[grain, t.bead.filter((q) => q.r < 0.8)], [beadGeo, t.bead.filter((q) => q.r >= 0.8)]]) if (l.length) out.push(K.instances(g, polished, l.map((q) => q.m)));
    for (const [g, lo, hi] of pearlGeos) { const l = t.pearl.filter((q) => q.s > lo && q.s <= hi); if (l.length) out.push(K.instances(g, pearl, l.map((q) => ({ m: q.m, color: rnd.pick(PEARLS) })))); } return out;
  }
  const addPearl = (t, M, r) => t.pearl.push({ s: r, m: M.clone().multiply(K.mat4({ s: [r, r, r * 0.97] })) }), addBead = (t, M, r) => t.bead.push({ r, m: M.clone().multiply(K.mat4({ s: r })) }), addPave = (t, M, d) => t.pave.push(M.clone().multiply(K.mat4({ r: [rnd.range(-5, 5), rnd.range(-5, 5), rnd.range(-22, 22)], s: d })));
  /** Skirt round a stone's outline. rows: [grown by, z], bottom to top along the outside. */
  const skirt = (cut, w, h, rows, count) => K.soften(K.grid(rows.map(([o, z]) => outline(cut, w, h, o, count).map(([x, y]) => [x, y, z])), { closeV: true }), 40);
  /** A stone with its foil, standing at M with the girdle on its origin. */
  function addStone(t, M, cut, w, h, colour, depth = 0.2, lift = 0.36) { (colour === 'diamond' ? t.ice : t.foil).push(put(facets(foil(cut, w, h, rnd, { depth, lift, n: Math.min(w, h) > 11 ? 12 : 8, tiers: Math.min(w, h) > 11 ? undefined : [[1, 0], [0.62, 0.6], [0.26, 0.92]] }), pick(colour)), M)); t.clear.push(put(facets(stone(cut, w, h).filter((f) => f.n[2] > 0.02)), M)); }
  function cabochon(w, h, dome) { return K.surface((u, v) => { const r = Math.sin(u * Math.PI / 2), a = v * TAU; return [w / 2 * r * Math.cos(a), h / 2 * r * Math.sin(a), dome * Math.cos(u * Math.PI / 2)]; }, n(9, 5), n(24, 10), { closeV: true }); }
  /** Collet: metal wall round the stone with a lip over the girdle. foot = how far down it reaches. */
  function addCollet(t, M, cut, w, h, foot = 5, wall = 1) { t.gold.push(put(skirt(cut, w, h, [[wall + 0.5, -foot], [wall + 0.15, -foot * 0.45], [wall, -0.1], [wall - 0.12, 0.5], [wall - 0.55, 0.68], [0, 0.5], [-0.35, 0.25], [-0.3, -0.5]], cut === 'emerald' ? 8 : n(32, 16)), M)); }
  /** Claws: bent wire up the side and over the crown of the stone, with a ball at the tip. */
  function addClaws(t, M, cut, w, h, count, turn = 0, r = 0.62, foot = 4) { const S = Math.min(w, h); for (const [i, p] of range(count, (i) => i / count + turn).entries()) { const q = (o, z) => { const l = outline(cut === 'emerald' ? 'cushion' : cut, w, h, o, 400), [x, y] = l[Math.round(((p % 1) + 1) % 1 * 400) % 400]; return [x, y, z]; }, path = [q(1.5, -foot), q(1.35, -0.6), q(0.95, 0.7), q(-S * 0.03, 0.055 * S + 0.55), q(-S * 0.075, 0.09 * S + 0.6)]; t.gold.push(put(K.sweep(path, { r: (k) => r * lerp(1, 0.8, k), seg: n(6, 5), ring: 5 }), M)); addBead(t, M.clone().multiply(local(...path[4])), r * 1.15); if (i < 0) break; } }
  /** Halo: a tray of pavé round the collet with a milgrain edge. */
  function addHalo(t, M, cut, w, h, { size = 2.4, foot = 6 } = {}) {
    const o0 = 1, o1 = o0 + size + 0.9, along = (off, step, z, fn) => { const ring = outline(cut, w, h, off, cut === 'emerald' ? 8 : 200), P = K.even(ring, Math.round(K.pathLength([...ring, ring[0]]) / step), true); P.forEach(([x, y]) => fn(M.clone().multiply(local(x, y, z)))); };
    t.shaded.push(paint(put(skirt(cut, w, h, [[o1 + 0.5, -foot], [o1 + 0.1, -2.2], [o1, -0.7], [o1 - 0.2, -0.35], [o1 - 0.45, -0.35], [o1 - 0.6, -0.8], [o0 + 0.2, -0.8]], cut === 'emerald' ? 8 : n(40, 18)), M), 0.8)); along((o0 + o1) / 2 + 0.1, size * 1.04, -0.75, (q) => addPave(t, q, size)); along(o1 - 0.22, 1.12, -0.25, (q) => addBead(t, q, 0.5));
  }
  const paint = (g, k) => K.tint(g, () => tone(k));
  /** Cast and chased petal: raised rim, dark groove inside it, swelling middle. line: [x, y, half width] stations as in D. */
  const SECTION = [[-1, 0, 0.7], [-0.95, 0.8, 1], [-0.85, 1, 1], [-0.74, 0.72, 0.85], [-0.6, 0.12, 0.12], [-0.42, 0.3, 0.5], [0, 0.75, 0.9]], SMALL = [[-1, 0, 0.6], [-0.86, 0.9, 1], [-0.5, 0.2, 0.18], [0, 0.8, 0.95]];
  function leaf(line, { rim = 0.9, thick = 1.7, rows = 16, z = () => 0, small = false, dome = 0.12 } = {}) {
    const s = K.spline(line), half = small ? SMALL : SECTION, sec = [...half, ...half.slice(0, -1).reverse().map(([v, h, c]) => [-v, h, c])], R = n(rows, 6), cols = [];
    const G = range(R, (i) => { const t = i / (R - 1), p = s(t), a = s(Math.max(0, t - 0.02)), b = s(Math.min(1, t + 0.02)), l = Math.hypot(b[0] - a[0], b[1] - a[1]), rx = (b[1] - a[1]) / l, ry = -(b[0] - a[0]) / l, w = Math.max(0.18, p[2]), f = Math.min(1, w / 2), q = (v, h) => [p[0] + rx * w * v, p[1] + ry * w * v, z(t) + h]; for (const [, , c] of sec) cols.push(c); cols.push(0.35, 0.35); return [...sec.map(([v, h]) => q(v, h * rim * f + dome * w * (1 - v * v))), q(0.8, -thick * f), q(-0.8, -thick * f)]; });
    const g = K.grid(G, { closeV: true, flip: true }), W = sec.length + 3, c = new Float32Array((R * W) * 3), k = new THREE.Color(); for (let i = 0; i < R; i++) for (let j = 0; j < W; j++) { k.copy(tone(cols[i * (W - 1) + (j % (W - 1))])).toArray(c, (i * W + j) * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
  }
  const flipX = (line) => line.map(([x, y, w]) => [-x, y, w]);

  // ---------------------------------------------------------------- 3. rough masses
  const C = D.cushion; const ellipse = (k = 1) => range(28, (i) => { const a = TAU * i / 28; return [Math.cos(a) * D.ring.rx * k, Math.sin(a) * D.ring.rz * k]; });
  m.block(K.xf(K.box(C.half * 2, C.top - 4, C.half * 2, 22, 2), { p: [0, C.top / 2 - 2, 0] }), K.xf(K.mould(ellipse(1.07), [[0, 0], [0, 26]]), { p: at }), K.xf(K.mould(ellipse(1.04), [[0, B.y0], [0, B.y1]]), { p: at }), K.xf(K.lathe([[88, 60], [90, 104], [70, 138], [40, 147], [0, 141]], { seg: 28 }), { p: at }),
    [0, 90, 180, 270].map((a) => K.xf(K.extrude([[-28, 0], [28, 0], [22, 30], [0, 61], [-22, 30]], 3), { p: [0, 0, a % 180 ? 98 : 103] }).applyMatrix4(K.mat4({ r: [0, a, 0], p: [0, Y + B.y1, 0] }))), [45, 135, 225, 315].map((a) => K.xf(K.box(26, 44, 3), { p: [0, 22, 99] }).applyMatrix4(K.mat4({ r: [0, a, 0], p: [0, Y + B.y1, 0] }))),
    [0, 90, 180, 270].map((a) => K.sweep(D.arch.line.map(([r, y]) => [Math.sin(a * RAD) * r, y + Y, Math.cos(a * RAD) * r]), { r: 4, seg: 14, ring: 6 })), K.xf(K.ball(D.orb.r, 16), { p: [0, D.orb.y + Y, 0] }), K.xf(K.lathe([[0, 0], [8, 6], [6, 24], [0, 42]], { seg: 12 }), { p: [0, D.finial.y0 + Y, 0] }));

  // ---------------------------------------------------------------- 4. cushion: pinched pillow, diamond tufting, pressed down by the crown
  const pillow = (u, v) => (1 - Math.abs(u) ** 4.5) ** 0.5 * (1 - Math.abs(v) ** 4.5) ** 0.5, edgeX = (u, v) => [u * (C.half + (C.corner - C.half) * Math.abs(v) ** 3), v * (C.half + (C.corner - C.half) * Math.abs(u) ** 3)];
  const BUTTONS = [[107, 33], [92, 92]], CREASES = [[107, 33, 125, 62], [107, 33, 123, 0], [107, 33, 74, 0], [107, 33, 64, 64], [92, 92, 64, 64], [92, 92, 125, 62], [92, 92, 131, 131]];
  function tuft(x, z) { // in one eighth of the square: distance to the nearest crease and button
    const a = Math.max(Math.abs(x), Math.abs(z)), b = Math.min(Math.abs(x), Math.abs(z)); let d = 99, k = 99; for (const [x0, z0, x1, z1] of CREASES) { const dx = x1 - x0, dz = z1 - z0, t = clamp(((a - x0) * dx + (b - z0) * dz) / (dx * dx + dz * dz)); d = Math.min(d, Math.hypot(a - x0 - dx * t, b - z0 - dz * t)); } for (const [x0, z0] of BUTTONS) k = Math.min(k, Math.hypot(a - x0, b - z0)); return 3.2 * smooth(0, 20, d) - 5 * Math.exp(-d / 3.6) - 7 * Math.exp(-((k / 6) ** 2));
  }
  function topSide(s, th) {
    const c = Math.cos(th), q = Math.sin(th), k = s / Math.max(Math.abs(c), Math.abs(q)), base = (u, v) => { const [x, z] = edgeX(u, v); return [x, C.seam + (C.top + 2 - C.seam) * pillow(u, v), z]; }, u = clamp(c * k, -1, 1), v = clamp(q * k, -1, 1), p = base(u, v), e = 0.012, a = base(clamp(u - e, -1, 1), v), b = base(clamp(u + e, -1, 1), v), f = base(u, clamp(v - e, -1, 1)), g = base(u, clamp(v + e, -1, 1));
    const N = new THREE.Vector3(...f.map((w, i) => g[i] - w)).cross(new THREE.Vector3(...a.map((w, i) => b[i] - w))).normalize(), r = Math.hypot(p[0] / (D.ring.rx + D.fur.out), p[2] / (D.ring.rz + D.fur.out)), gather = 0.9 * Math.sin(th * 44 + 3 * wob(p[0] * 0.03, p[2] * 0.03)) * smooth(0.9, 1, s), h = tuft(p[0], p[2]) * lerp(1, 0.35, smooth(0.93, 1, s)) * smooth(0.8, 1, r) + gather + 0.8 * wob(p[0] * 0.04, 3, p[2] * 0.04);
    const y = p[1] + N.y * h; return [p[0] + N.x * h, lerp(Math.min(y, Y - 0.5), y, smooth(0.94, 1.14, r)), p[2] + N.z * h];
  }
  const around = n(216, 64) & ~7, rings = [0, 0.4, 0.62, ...range(n(31, 12), (i, N) => 1 - (1 - 0.7) * (1 - i / (N - 1)) ** 1.5)], deep = new THREE.Color('#060b22'), blue = new THREE.Color('#13205a');
  const top = K.grid(rings.map((s) => range(around, (j) => topSide(s, TAU * j / around))), { closeV: true, flip: true }), under = K.grid(range(n(10, 6), (i, N) => { const s = 1 - (i / (N - 1)) ** 1.6; return range(around / 2, (j) => { const th = TAU * j / (around / 2), c = Math.cos(th), q = Math.sin(th), k = s / Math.max(Math.abs(c), Math.abs(q)), [x, z] = edgeX(clamp(c * k, -1, 1), clamp(q * k, -1, 1)); return [x, Math.max(0, C.seam - 31 * pillow(clamp(c * k, -1, 1), clamp(q * k, -1, 1))), z]; }); }), { closeV: true, flip: true });
  for (const g of [top, under]) { K.boxUV(g, 120); K.tint(g, ([x, , z]) => deep.clone().lerp(blue, smooth(-6, 3, tuft(x, z)))); }
  m.part('Cushion', { zh: '襯墊', step: 'form', tech: '參數曲面：枕形＋菱格拉扣', explode: [0, -100, 0], note: '高度場 = 枕形 × 摺線距離的指數；冠下方壓平，周圍鼓起' }, mesh(top, cushionMat), mesh(under, cushionMat));
  const edge = range(160, (i) => { const th = TAU * i / 160, c = Math.cos(th), q = Math.sin(th), k = 1 / Math.max(Math.abs(c), Math.abs(q)), [x, z] = edgeX(c * k, q * k), o = 1 + 0.6 / Math.hypot(x, z); return [x * o, C.seam, z * o]; });
  const rope = (t, r) => range(9, (i) => { const a = TAU * i / 9, k = r * (0.74 + 0.26 * Math.abs(Math.cos(a * 1.5))); return [Math.cos(a) * k, Math.sin(a) * k]; });
  m.part('Cord', { zh: '金線滾繩', tech: '掃掠：三股截面＋扭轉', explode: [0, -100, 0] }, mesh(K.sweep(edge, { r: C.cord / 2, closed: true, seg: n(290, 120), shape: rope, twist: TAU * 54 }), thread));
  const button = K.lathe([[0, -1.5], [3.4, -1.5], [3.6, 0], [2.9, 1.5], [1.5, 2.3], [0, 2.5]], { seg: 12 }), spots = []; for (const [a, b] of BUTTONS) for (const [x, z] of a === b ? [[a, b]] : [[a, b], [b, a]]) for (const p of [-1, 1]) for (const q of [-1, 1]) { const th = Math.atan2(q * z, p * x), s = Math.max(x, z) / (C.half + 3), P = topSide(s, th), Q = topSide(s + 0.02, th), T = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]], h = Math.hypot(T[0], T[2]); spots.push(K.mat4({ p: [P[0], P[1] + 0.6, P[2]], y: [-T[1] * T[0] / h * 0.6, h, -T[1] * T[2] / h * 0.6] })); }
  m.part('Buttons', { zh: '拉扣', step: 'detail', tech: '車削＋陣列', explode: [0, -100, 0] }, K.instances(button, thread, spots));
  // tassels lie on the table, pointing out from the corners
  const tasselParts = [], net = []; for (const [p, q] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const M = K.mat4({ p: [p * 131, 11, q * 131], y: [p, -0.16, q] }), [r, L] = C.tassel, head = K.lathe([[0, -9], [2.2, -8.5], [3, -6.6], [2.4, -5.4], [5, -4.4], [7.6, -1], [7.8, 1.8], [5.8, 5], [4.6, 6.4], [6.2, 7.4], [6.2, 9], [4.8, 10], [0, 10]], { seg: n(26, 12) }); tasselParts.push(put(head, M));
    for (let i = 0; i < 10; i++) net.push(put(K.sweep(range(9, (k) => { const t = k / 8, a = TAU * i / 10 + (i % 2 ? 1 : -1) * t * 1.3, rr = 7.9 * Math.sin(lerp(0.75, 2.45, t)) ** 0.8 + 0.2; return [Math.cos(a) * rr, lerp(-4.2, 5.2, t), Math.sin(a) * rr]; }), { r: 0.46, seg: n(9, 5), ring: 3 }), M));
    for (let i = 0; i < n(46, 20); i++) { const a = TAU * i * 0.382, k = 0.45 + 0.55 * ((i * 0.618) % 1), len = L - 14 + rnd.range(-2.5, 1), f = 1.5 + rnd.range(0, 0.55), pts = [[4.6 * k, 9], [5.6 * k, 13], [5.4 * k * f, 9 + len * 0.55], [5.6 * k * f, 9 + len]].map(([rr, y], j) => { const v = new THREE.Vector3(Math.cos(a) * rr + rnd.range(-0.3, 0.3) * j, y, Math.sin(a) * rr + rnd.range(-0.3, 0.3) * j).applyMatrix4(M); return [v.x, Math.max(0.7, v.y - (j > 1 ? j * 0.7 : 0)), v.z]; }); tasselParts.push(K.sweep(pts, { r: 0.68, seg: n(5, 4), ring: 3 })); } }
  m.part('Tassels', { zh: '流蘇', tech: '車削＋掃掠', explode: [0, -100, 0] }, mesh(merge(tasselParts), thread), mesh(merge(net), dull));

  // ---------------------------------------------------------------- 5. fur band: a soft roll covered with some three thousand locks
  const F = D.fur, roll = [[-5, 0.5], [1, 0.6], [4.4, 3], [5.6, 8], [5.4, 15], [4, 21], [2.6, F.y1], [-3, F.y1 + 1]], rollAt = K.spline(roll), cream = new THREE.Color('#ece4d5'), white = new THREE.Color('#fffdf8');
  const furBase = K.surface((u, v) => { const [o, y] = rollAt(u); return place(v * 360, y, o + 0.7 * wob(v * 90, u * 9, 1, 90)); }, n(9, 6), n(100, 48), { closeV: true, flip: true }); K.tint(furBase, () => cream);
  function lock(len, w) { // a bent three-sided spike; its normals mostly follow the skin below, which is what makes hair look soft
    const P = [], idx = [], N = [], c = [], ring = (y, r, z) => { for (let k = 0; k < 3; k++) { const a = TAU * (k / 3 + 0.25); P.push(Math.cos(a) * r, y, Math.sin(a) * r * 0.6 + z); N.push(...new THREE.Vector3(Math.cos(a) * 0.22, 0.25, 1).normalize().toArray()); c.push(...[1, 1, 1].map(() => lerp(0.9, 1, clamp(-y / len * 1.7)))); } }; ring(0, w * 0.5, 0); ring(-len * 0.48, w * 0.42, len * 0.13); P.push(0, -len, len * 0.02); N.push(0, 0, 1); c.push(1, 1, 1);
    for (let k = 0; k < 3; k++) { const q = (k + 1) % 3; /* the side facing the skin is never seen */ if (k !== 1) idx.push(k, q, k + 3, q, q + 3, k + 3, k + 3, q + 3, 6); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(14), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); return g; // not orient(): it would turn the hand-made normals too
  }
  const hair = [], tails = [], N0 = n(2850, 500); for (let i = 0; i < N0; i++) { const t = 0.2 + 0.72 * ((i * 0.7549) % 1), deg = i * 137.508 + rnd() * 2, [o, y] = rollAt(t); if (range(2).some((q) => { const w = ((deg / 360 * F.tails - q / 2) % 1 + 1) % 1, top = 21.5 - q * 9.2; return Math.min(w, 1 - w) * 27.5 < 2.5 && y < top + 2 && y > top - 5; })) continue; // leave room for the black tails
    const M = stand(deg, y, o - 0.7, { tip: -0.42 - 0.35 * (y / F.y1) + rnd.range(-0.1, 0.1), roll: rnd.range(-0.24, 0.24) + 0.5 * wob(deg * 0.09, y * 0.1), s: rnd.range(0.92, 1.14) }); hair.push({ m: M, color: white.clone().lerp(cream, rnd() * 0.5) }); }
  for (let row = 0; row < 2; row++) for (let i = 0; i < F.tails; i++) { const deg = (i + row / 2) / F.tails * 360 + rnd.range(-0.7, 0.7), y0 = 21.5 - row * 9.2, sway = rnd.range(-0.25, 0.25); for (let k = 0; k < 11; k++) { const x = (k % 5 - 2) * 0.66, dy = -Math.floor(k / 5) * 1.5; tails.push({ m: stand(deg + degrees(x), y0 + dy + rnd.range(-0.5, 0.5), (y0 < 14 ? 7 : 6.2) + (k % 2) * 0.4 + Math.floor(k / 5) * 0.5, { roll: -x * 0.2 + sway, tip: -0.2, s: rnd.range(0.85, 1.1) }), color: rnd.pick(['#17120f', '#241b18', '#0f0c0c']) }); } }
  const hairs = K.instances(lock(8.4, 2.1), furMat, hair); hairs.userData.noShadow = true; // locks shading each other look like torn paper
  m.part('Fur', { zh: '白貂毛邊', step: 'form', tech: '掃掠底＋毛束陣列', explode: [0, -48, 0], note: '毛束的法線多半跟著底面，看起來才軟' }, mesh(furBase, furMat), hairs);
  m.part('Tails', { zh: '黑色貂尾', step: 'detail', tech: '毛束陣列', explode: [0, -48, 0] }, K.instances(lock(F.tail + 0.4, 2.3), furMat, tails));

  // ---------------------------------------------------------------- 6. the band: moulded rims, chased field, finished inside
  const oval = range(n(136, 60), (i, N) => { const a = TAU * i / N; return [Math.sin(a) * D.ring.rx, Math.cos(a) * D.ring.rz]; }), lean = (rows) => rows.map(([o, y]) => [o + D.ring.lean * y, y]), P = B.proud, y0 = B.y0, y1 = B.y1, r = B.rim;
  const rimRows = (y, d) => { const q = [[0, y + d * r], [P * 0.55, y + d * (r - 0.1)], [P * 0.95, y + d * (r - 0.7)], [P, y + d * (r - 1.2)], [P - 0.4, y + d * (r - 1.7)], [P - 1.5, y + d * (r - 2)], [P - 1.5, y + d * 1.9], [P - 0.4, y + d * 1.6], [P, y + d * 1.1], [P * 0.95, y + d * 0.5], [P * 0.6, y]]; return d > 0 ? q.reverse() : q; };
  const rims = merge(K.mould(oval, lean([[-B.thick, y0 + 0.4], [-B.thick + 0.5, y0], ...rimRows(y0, 1)]), { cap: false }), K.mould(oval, lean([...rimRows(y1, -1), [-B.thick + 0.5, y1], [-B.thick, y1 - 0.4]]), { cap: false }), K.mould(oval, lean([[-B.thick, y1 - 0.4], [-B.thick, y1 - 5], [-B.thick + 0.5, y1 - 5.4]]), { cap: false }), K.mould(oval, lean([[-B.thick + 0.5, y0 + 5.4], [-B.thick, y0 + 5], [-B.thick, y0 + 0.4]]), { cap: false }));
  // chasing: a running vine over a punched ground, drawn once and used as relief and as colour (dark ground, bright leaves)
  const TW = 1024, TH = 384, art = K.canvas(TW, TH, (g) => {
    g.fillStyle = '#3a3a3a'; g.fillRect(0, 0, TW, TH); const q = K.rng(8); for (let i = 0; i < 5200; i++) { const x = q() * TW, y = q() * TH; g.fillStyle = q() < 0.6 ? '#1e1e1e' : '#4c4c4c'; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }
    const ridge = (w, draw) => { for (let k = 0; k < 6; k++) { const v = Math.round(lerp(70, 250, k / 5)); g.strokeStyle = g.fillStyle = `rgb(${v},${v},${v})`; g.lineWidth = w * (1 - k / 6.5); g.lineCap = 'round'; for (const dx of [-TW, 0, TW]) { g.save(); g.translate(dx, 0); draw(k); g.restore(); } } };
    const S = TW / 4; for (let i = 0; i < 4; i++) { const cx = S * (i + 0.5), up = i % 2 ? 1 : -1, cy = TH / 2 + up * 34; ridge(20, () => { g.beginPath(); for (let k = 0; k <= 60; k++) { const t = k / 60, a = t * TAU * 1.35, rr = lerp(122, 16, t ** 0.8), x = cx + Math.cos(a * up + Math.PI) * rr, y = cy + Math.sin(a * up + Math.PI) * rr; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); });
      for (let k = 0; k < 7; k++) { const a = k * 0.8 * up + Math.PI, rr = lerp(118, 60, k / 7), x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr, d = a + up * 0.7; ridge(26, (j) => { const f = 1 - j / 6.5; g.beginPath(); g.ellipse(x + Math.cos(d) * 28, y + Math.sin(d) * 28, 34 * f, 13 * f, d, 0, 7); g.fill(); }); } }
  }), px = art.getContext('2d').getImageData(0, 0, TW, TH).data, hgt = (u, v) => px[(clamp(Math.floor(v * TH), 0, TH - 1) * TW + Math.floor(u * TW) % TW) * 4] / 255, gold0 = K.rgb('#8f5f20'), gold1 = K.rgb('#ffd27a');
  const chased = mat.gold({ color: '#ffffff', metalness: 0.72, roughness: 0.36, ...shine, map: K.texture(K.pixels(TW, TH, (u, v) => K.mix(gold0, gold1, smooth(0.1, 0.75, hgt(u, v)))), { color: true, repeat: [8, 1] }), normalMap: K.texture(K.normals(TW, TH, hgt, 2.6), { repeat: [8, 1] }) });
  const field = K.surface((u, v) => place(v * 360, lerp(y0 + r, y1 - r, u), 0), 3, n(180, 60), { closeV: true, flip: true, uv: (u, v) => [v, u] });
  m.part('Band', { zh: '冠圈', step: 'form', tech: '線腳：剖面沿橢圓', explode: [0, 0, 0], note: '上下拋光邊框夾住下凹的鏨刻底面；鏨刻圖案同時當起伏與明暗' }, mesh(rims, polished), mesh(field, chased), mesh(K.surface((u, v) => place(v * 360, lerp(y0 + 5.2, y1 - 5.2, u), 0.6 - B.thick), 2, n(136, 60), { closeV: true }), dull));
  const inner = K.surface((u, v) => place(v * 360, lerp(y0 + 5, y1 - 5, u), -B.thick + 0.3 - 0.9 * Math.sin(u * Math.PI) - 0.25 * Math.sin(v * TAU * 60) * Math.sin(u * Math.PI)), n(5, 4), n(180, 60), { closeV: true }), screw = K.lathe([[0, 0], [1.7, 0], [1.7, 0.7], [1.1, 1.2], [0, 1.3]], { seg: 10 });
  m.part('Lining', { zh: '內圈襯裡', tech: '參數曲面＋陣列', explode: [0, -24, 0] }, mesh(inner, silk), K.instances(screw, dull, range(16, (i) => { const deg = i * 22.5 + 11; return stand(deg, i % 2 ? y0 + 2.8 : y1 - 2.8, -B.thick - 0.05).multiply(K.mat4({ r: [-90, 0, 0] })); })));

  // stones on the band: eight big ones, no two neighbours alike, and small ones between
  const main = tray(), trim = tray(), np = 124; for (const y of [y0 + r / 2, y1 - r / 2]) for (let i = 0; i < np; i++) addPearl(trim, stand(i / np * 360, y, P + 0.35), B.pearl / 2 * rnd.range(0.96, 1.02));
  D.mains.forEach(([deg, cut, w, h, colour], i) => { const M = stand(deg, bandMid, i ? 4.6 : 5.4, { roll: rnd.range(-0.02, 0.02) }); addStone(main, M, cut, w, h, colour, 0.19); addCollet(main, M, cut, w, h, 5); addHalo(main, M, cut, w, h, { size: i ? 2.3 : 2.6, foot: 7.5 }); addClaws(main, M, cut, w, h, cut === 'oval' ? 6 : 4, cut === 'oval' ? 1 / 12 : cut === 'emerald' ? 0.105 : 0.125, i ? 0.7 : 0.85, 1); });
  for (let i = 0; i < 8; i++) { const M = stand(i * 45 + 22.5, bandMid, 2.6); if (i % 2) { const d = D.small.round; addStone(main, M, 'round', d, d, 'diamond', 0.22); addCollet(main, M, 'round', d, d, 3); addClaws(main, M, 'round', d, d, 6, 0, 0.45, 1); range(20).forEach((k) => addBead(main, M.clone().multiply(local(Math.cos(TAU * k / 20) * (d / 2 + 1.7), Math.sin(TAU * k / 20) * (d / 2 + 1.7), -1.6)), 0.62)); } else { const [w, h] = D.small.cabochon; main.cab.push(put(cabochon(w, h, 3), M)); addCollet(main, M, 'oval', w, h, 3); range(26).forEach((k) => { const [x, y] = outline('oval', w, h, 1.7, 26)[k]; addBead(main, M.clone().multiply(local(x, y, -1.6)), 0.62); }); } for (const s of [-1, 1]) addPearl(main, M.clone().multiply(local(0, s * 9.6, -1)), 1.75); }
  m.part('BandPearls', { zh: '冠圈珍珠列', tech: '陣列：248 顆', explode: [0, 0, 0] }, meshes(trim));
  m.part('BandStones', { zh: '冠圈主石與鑲座', step: 'detail', tech: '切面（平面相交）＋包鑲、爪鑲、密釘', explode: [0, 0, 0], note: '每顆石頭是刻面角度算出的凸多面體；背後一層多階刻面當金屬箔，法線略偏軸向，轉動時逐面閃爍' }, meshes(main));
  // scrollwork between the stations: wire scrolls with leaves, soldered on
  const vines = tray(), curl = [[17.6, 0], [19.4, 4.6], [23.4, 8.9], [28, 8.6], [29.9, 5.4], [27.8, 2.9], [25, 4], [25.6, 6]];
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const deg = i * 45, add = (g, o = 0.7) => vines.shaded.push(bend(g, deg, bandMid, o)); for (const q of [-1, 1]) { add(paint(K.sweep(curl.map(([x, y]) => [x * s, y * q, 0]), { r: (t) => lerp(1.05, 0.55, t), seg: n(16, 10), ring: 5 }), 1)); addBead(vines, stand(deg + degrees(25.4 * s), bandMid + 6 * q, 1), 1.05);
    const L = (l) => leaf(s > 0 ? l.map(([x, y, w]) => [x, y * q, w]) : flipX(l).map(([x, y, w]) => [x, y * q, w]), { small: true, rows: 6, rim: 0.5, thick: 0.8, dome: 0.3 }); add(L([[20, 6, 0.7], [18.8, 8.8, 1.5], [18.6, 11.6, 0.2]])); add(L([[24.6, 9, 0.6], [27.6, 11, 1.3], [31.4, 11.4, 0.2]])); } add(leaf([[17.6 * s, 0, 0.7], [20.6 * s, 0, 1.7], [23.2 * s, 0, 1.2], [26 * s, 0, 0.2]], { small: true, rows: 8, rim: 0.5, thick: 0.8, dome: 0.3 }), 1.1); }
  m.part('BandScrolls', { zh: '卷草', step: 'detail', tech: '掃掠：變徑卷線＋小葉', explode: [0, 0, 0] }, meshes(vines));

  // ---------------------------------------------------------------- 7. the row of ornaments
  // tall flame-lotus on the four axes
  const L = D.lotus, lotus = tray(), lotusSet = tray(), seg = 20, up = (t) => t * t;
  [0, 90, 180, 270].forEach((deg, i) => {
    const add = (g, o) => lotus.shaded.push(bend(g, deg, B.y1, o)), petals = [[L.outer, (t) => 6 * up(t), -0.3, 0.42], [L.inner, (t) => 2.6 * up(t), 0.9, 0.42]];
    for (const [line, z, o, size] of petals) for (const l of [line, flipX(line)]) { add(leaf(l, { rows: 13, z, rim: 1 }), o); const s = K.spline(l); for (let t = 0.2; t < 0.9; t += 0.095) { const p = s(t), w = p[2]; addPave(lotusSet, stand(deg + degrees(p[0]), B.y1 + p[1], o + z(t) + 0.12 * w + 0.72), w * 2 * size); } }
    add(leaf(L.centre, { rows: seg, z: (t) => -1.5 * Math.sin(t * Math.PI) + 2.2 * up(t), rim: 1.3, thick: 2.4, dome: 0.05 }), 2.6);
    const M = stand(deg, B.y1 + L.pear[2], 6.2), [w, h] = L.pear; addStone(lotusSet, M, 'pear', w, h, L.stones[i], 0.2); addCollet(lotusSet, M, 'pear', w, h, 5); addClaws(lotusSet, M, 'pear', w, h, 5, 0.1, 0.62, 1); const ring = outline('pear', w, h, 1.75, 200), E = K.even(ring, 58, true); for (const [x, y] of E) addBead(lotusSet, M.clone().multiply(local(x, y, -0.9)), 0.5);
    for (let k = 0; k < 4; k++) addPave(lotusSet, stand(deg, B.y1 + 42 + k * 3.5, 3.9 + 0.8 * (k / 4)), 3.1 - k * 0.45);
    const R = stand(deg, B.y1 + L.round[1], 6.4), d = L.round[0]; addStone(lotusSet, R, 'round', d, d, 'diamond', 0.22); addCollet(lotusSet, R, 'round', d, d, 6); addClaws(lotusSet, R, 'round', d, d, 6, 1 / 12, 0.5, 1);
    for (const s of [-1, 1]) { addPearl(lotusSet, stand(deg + degrees(s * (L.outer[4][0] + 0.2)), B.y1 + L.outer[4][1] + 2, 6), 2.1); add(leaf([[3 * s, 1, 1.4], [9 * s, 1.6, 2.4], [16 * s, 2.4, 1.8], [22 * s, 4.6, 0.3]], { small: true, rows: 10, rim: 0.8 }), 2.4); }
  });
  m.part('Lotus', { zh: '焰蓮', tech: '放樣花瓣，沿冠圈彎曲', explode: [0, 52, 0], note: '花瓣的中心線與半寬直接讀三視圖；平面做好再彎上去' }, meshes(lotus));
  m.part('LotusStones', { zh: '焰蓮鑲石', step: 'detail', tech: '梨形、圓形切工＋密釘', explode: [0, 52, 0] }, meshes(lotusSet));
  // rosettes on the diagonals
  const S = D.rosette, rose = tray(), roseSet = tray(); for (const deg of [45, 135, 225, 315]) {
    const add = (g, o) => rose.shaded.push(bend(g, deg, B.y1, o)), cy = S.y; for (const l of [S.leaf, flipX(S.leaf)]) add(leaf(l, { rows: 11, z: (t) => 3.6 * up(t), rim: 0.9 }), 0.8);
    for (let k = 0; k < 4; k++) { const g = K.xf(leaf(S.petal, { rows: 10, z: (t) => 2.4 * Math.sin(t * 2.4), rim: 1 }), { r: [0, 0, k * 90], p: [0, cy, 0] }); add(g, 0.6); const a = k * 90 * RAD, p = (d) => stand(deg + degrees(-Math.sin(a) * d), B.y1 + cy + Math.cos(a) * d, 0); for (const [d, q] of [[11.4, 3.3], [14.8, 2.2]]) addPave(roseSet, p(d).multiply(local(0, 0, 4.1)), q); const b = a + Math.PI / 4; add(K.xf(leaf([[0, 6, 0.8], [0, 10, 1.7], [0, 14.4, 0.2]], { small: true, rows: 7, rim: 0.6 }), { r: [0, 0, k * 90 + 45], p: [0, cy, 0] }), 0.4); addPearl(roseSet, stand(deg + degrees(-Math.sin(b) * 15.2), B.y1 + cy + Math.cos(b) * 15.2, 0.8), 1.3); }
    const M = stand(deg, B.y1 + cy, 4.8), d = S.stone; addStone(roseSet, M, 'round', d, d, 'diamond', 0.2); addCollet(roseSet, M, 'round', d, d, 4); addClaws(roseSet, M, 'round', d, d, 8, 1 / 16, 0.55, 1); range(28).forEach((k) => addBead(roseSet, M.clone().multiply(local(Math.cos(TAU * k / 28) * (d / 2 + 1.8), Math.sin(TAU * k / 28) * (d / 2 + 1.8), -1)), 0.6));
    const T = stand(deg, B.y1 + S.pearl[1], 1.6); addPearl(roseSet, T, S.pearl[0] / 2); rose.gold.push(put(K.lathe([[0, -6], [1.2, -6], [1.1, -4.6], [2.4, -3.4], [2.9, -1.9], [2.5, -1.8], [0, -2.6]], { seg: 14 }), T)); rose.gold.push(put(K.sweep([[0, 0, 0.5], [0, 8, 1.4], [0, 17, 1.6]], { r: 1.3, seg: 6, ring: 8 }), stand(deg, B.y1, 0)));
  }
  m.part('Rosettes', { zh: '花結', tech: '放樣花瓣＋陣列', explode: [0, 52, 0] }, meshes(rose)); m.part('RosetteStones', { zh: '花結鑲石', step: 'detail', tech: '圓形明亮式切工＋八爪', explode: [0, 52, 0] }, meshes(roseSet));
  // pointed hoops, each with a pear drop free to swing
  const H = D.hoop, hoops = tray(), hang = m.part('Drops', { zh: '梨形墜', step: 'detail', tech: '水滴形全刻面（briolette）', at, explode: [0, 52, 0], note: '八顆各有轉軸，會顫動' }), swing = [], dropGeo = K.xf(facets(lifted(briolette(H.drop[0], H.drop[1], { n: 8, rows: 6 }), 0.35), pick('diamond')), { p: [0, -H.drop[1] / 2 - 2.2, 0] }), dropCap = merge(K.xf(K.lathe([[0, 0], [1.5, 0], [1.3, 1.1], [0.6, 2], [0, 2.1]], { seg: 10 }), { p: [0, -3.4, 0] }), K.xf(K.torus(1, 0.32, { seg: 12, ring: 5 }), { p: [0, -0.5, 0] }));
  for (const a of [0, 90, 180, 270]) for (const s of [-1, 1]) { const deg = a + s * H.at, k = H.half, arcs = [[-k, -0.5], [-k * 1.12, 9], [-k * 0.8, 18], [-0.5, H.top], [0, H.top + 0.6]], add = (g, o) => hoops.shaded.push(bend(g, deg, B.y1, o)); for (const q of [-1, 1]) { const path = arcs.map(([x, y]) => [x * q, y, 0]); add(paint(K.sweep(path, { r: (t) => 1.15 - 0.2 * t, seg: n(15, 8), ring: 6 }), 1), 1.5); add(leaf([[k * 1.1 * q, 0.5, 0.8], [k * 1.55 * q, 4.6, 1.6], [k * 1.5 * q, 9.5, 0.2]], { small: true, rows: 8, rim: 0.6 }), 1.8); }
    addPearl(hoops, stand(deg, B.y1 + H.top + 3.2, 1.6), H.pearl / 2); addBead(hoops, stand(deg, B.y1 + H.top - 1.6, 1.6), 1.3); const g = group(mesh(dropGeo, ice), mesh(dropCap, polished)), M = stand(deg, B.y1 + H.pivot + 2, 1.8); M.decompose(g.position, g.quaternion, g.scale); const pivot = new THREE.Group(); pivot.name = `Drop_${deg}`; pivot.position.copy(g.position); pivot.quaternion.copy(g.quaternion); g.position.set(0, 0, 0); g.quaternion.identity(); const arm = new THREE.Group(); arm.name = `DropSwing_${deg}`; arm.add(g); pivot.add(arm); hang.add(pivot); swing.push(arm); }
  m.part('Hoops', { zh: '尖拱環', tech: '掃掠', explode: [0, 52, 0] }, meshes(hoops));

  // ---------------------------------------------------------------- 8. velvet cap: four puffs between the arches, gathered at the top
  const valley = K.spline([[85, 58], [86, 80], [84.5, 102], [78, 121], [65, 134], [48, 140.5], [30, 142], [15, 140], [4, 138.5]]), puff = K.spline([[88, 58], [92, 80], [93, 102], [87, 124], [71, 140.5], [50, 148], [30, 147.5], [15, 142.5], [4, 138.5]]), wine = new THREE.Color('#25020a'), red = new THREE.Color('#7e0c25');
  const crease = (u, a) => { const r0 = lerp(88, 4, u), w = wob(Math.cos(a) * 3, Math.sin(a) * 3, u * 0.35); return { w: Math.abs(Math.sin(2 * a)) ** 0.62, fine: Math.cos(a * 36 + 5 * w) * 1.9 * smooth(76, 26, r0) * smooth(3, 14, r0), broad: (Math.abs(Math.sin(a * 10 + 1.1 * Math.sin(a * 3) + 2.4 * w)) ** 0.75 - 0.62) * 3 * smooth(0.02, 0.4, u) * smooth(1, 0.75, u) }; };
  const cap = K.surface((u, v) => { const a = v * TAU, c = crease(u, a), p = valley(u), q = puff(u), rr = lerp(p[0], q[0], c.w), y = lerp(p[1], q[1], c.w) + (c.fine + c.broad) * smooth(0.25, 0.6, u), R = rr + (c.fine + c.broad) * (1 - smooth(0.3, 0.8, u)) * 0.8; return [Math.sin(a) * R, y, Math.cos(a) * R * D.ring.rz / D.ring.rx]; }, n(35, 16), n(216, 72), { closeV: true, uv: (u, v) => [v * 5, u * 1.2], flip: true });
  K.tint(cap, (p, q, [round, rise]) => { const c = crease(rise / 1.2, round / 5 * TAU); // this surface stores its uv as [round the head, up]
    return wine.clone().lerp(red, clamp(0.66 + c.fine * 0.16 + c.broad * 0.3) * lerp(0.35, 1, c.w)); });
  m.part('Cap', { zh: '絲絨帽裡', step: 'form', tech: '參數曲面：四瓣＋收褶', explode: [0, 112, 0], note: '拱下的谷線與兩拱之間的鼓面各一條剖面，用 |sin 2θ| 混合' }, mesh(cap, capMat));

  // ---------------------------------------------------------------- 9. half arches
  const A = D.arch, archLine = K.spline(A.line), arches = tray(), archSet = tray(), rails = [[-1, 0], [-1, 1.2], [-0.93, 1.8], [-0.66, 1.8], [-0.54, 0.9], [0.54, 0.9], [0.66, 1.8], [0.93, 1.8], [1, 1.2], [1, 0], [0.86, -1.5], [0.5, -1.9], [-0.5, -1.9], [-0.86, -1.5]];
  const width = (t) => lerp(A.w0, A.w1, smooth(0, 1, t)) / 2; [0, 90, 180, 270].forEach((deg, i) => {
    const a = deg * RAD, k = deg % 180 ? 1 : D.ring.rz / D.ring.rx, X = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), pos = (t) => { const [q, y] = archLine(t); return new THREE.Vector3(Math.sin(a) * q * k, y, Math.cos(a) * q * k); };
    const frame = (t) => { const T = pos(Math.min(1, t + 0.004)).sub(pos(Math.max(0, t - 0.004))).normalize(), Z = X.clone().cross(T); return new THREE.Matrix4().makeBasis(X, T, Z).setPosition(pos(t)); }, on = (t, x, z, s = 1) => frame(t).multiply(local(x, 0, z, 0, s));
    const v = new THREE.Vector3(), rows = range(n(56, 24), (j, N) => { const t = j / (N - 1) * 0.985, M = frame(t), w = width(t); return rails.map(([x, z]) => v.set(x * w, 0, z).applyMatrix4(M).toArray()); }), g = K.soften(K.grid(rows, { closeV: true, flip: true }), 38); arches.shaded.push(K.tint(g, () => tone(1)));
    // the sunk middle is darker metal, so the row of stones stands out
    const strip = K.grid(range(n(48, 20), (j, N) => { const t = j / (N - 1) * 0.98, M = frame(t), w = width(t) * 0.53; return [-1, 1].map((x) => v.set(x * w, 0, 1.02).applyMatrix4(M).toArray()); }), { flip: true }); arches.shaded.push(paint(strip, 0.22));
    const total = 178, big = [[0.4, 'oval', 9.6, 7.4, i % 2 ? 'sapphire' : 'ruby'], [0.66, 'round', 7.4, 7.4, 'emerald']]; for (const s of [-1, 1]) for (let j = 0; j < 37; j++) { const t = 0.12 + j * 0.0235; addPearl(archSet, on(t, s * (width(t) - 0.25), 2.3), A.pearl / 2 * lerp(1.02, 0.86, t) * rnd.range(0.96, 1.03)); }
    for (let t = 0.17; t < 0.95; t += lerp(4.3, 3.3, t) / total) { if (big.some(([q, , , h]) => Math.abs(t - q) * total < h / 2 + 3.4)) continue; addPave(archSet, on(t, 0, 1.35), lerp(3.9, 2.9, t)); }
    for (const [t, cut, w, h, colour] of big) { const M = on(t, 0, 4.4); addStone(archSet, M, cut, w, h, colour, 0.2, 0.1); addCollet(archSet, M, cut, w, h, 3.6); addClaws(archSet, M, cut, w, h, cut === 'oval' ? 4 : 6, 0.125, 0.5, 1); range(26).forEach((j) => { const [x, y] = outline(cut, w, h, 1.6, 26)[j]; addBead(archSet, M.clone().multiply(local(x, y, -1.2)), 0.5); }); for (const s of [-1, 1]) archSet.shaded.push(put(leaf([[0, h / 2 + 0.6, 1.2], [0, h / 2 + 3, 2.2], [0, h / 2 + 6.4, 0.2]], { small: true, rows: 8, rim: 0.6 }), M.clone().multiply(local(0, 0, -2.2, s > 0 ? 0 : 180)))); }
  });
  m.part('Arches', { zh: '四道半拱', step: 'form', tech: '掃掠：凹槽截面，由寬到窄', explode: [0, 186, 0] }, meshes(arches)); m.part('ArchStones', { zh: '拱上的珍珠與鑲石', step: 'detail', tech: '沿曲線陣列', explode: [0, 186, 0] }, meshes(archSet));

  // ---------------------------------------------------------------- 10. orb and finial
  const O = D.orb, orb = tray(), fil = tray(), onOrb = (lon, lat, h = 0) => { const q = O.r + h; return [Math.sin(lon) * Math.cos(lat) * q, O.y + Math.sin(lat) * q, Math.cos(lon) * Math.cos(lat) * q]; };
  orb.gold.push(K.lathe([[0, 143.6], [12.4, 143.6], [13, 145], [12.2, 146.6], [9.4, 147.4], [8.6, 149.4], [6.4, 150.6], [5.6, 152], [6.8, 153.2], [7.6, 154.6], [5, 155]], { seg: n(48, 20) })); range(20).forEach((i) => addPearl(fil, K.mat4({ r: [0, i * 18, 0] }).multiply(K.mat4({ p: [0, 147.6, 10.6], r: [-30, 0, 0] })), 1.35)); for (let i = 0; i < 8; i++) orb.shaded.push(leaf([[0, 0, 2.2], [0, 5, 3.4], [0, 11, 0.3]], { small: true, rows: 9, rim: 0.7, z: (t) => -2.4 * t }).applyMatrix4(K.mat4({ p: [0, 146.2, 0], r: [0, i * 45 + 22.5, 0] }).multiply(K.mat4({ p: [0, 0, 8], r: [104, 0, 0] }))));
  const belt = K.lathe([[O.r - 0.2, -2.7], [O.r + 0.7, -2.7], [O.r + 1.1, -2.2], [O.r + 0.9, -1.7], [O.r + 0.5, -1.6], [O.r + 0.5, 1.6], [O.r + 0.9, 1.7], [O.r + 1.1, 2.2], [O.r + 0.7, 2.7], [O.r - 0.2, 2.7]], { seg: n(64, 24) }); orb.gold.push(K.xf(belt, { p: [0, O.y, 0] })); range(34).forEach((i) => { const a = TAU * i / 34; addPave(fil, K.mat4({ p: [Math.sin(a) * (O.r + 0.6), O.y, Math.cos(a) * (O.r + 0.6)], r: [0, i / 34 * 360, 0] }), 2.75); });
  for (let q = 0; q < 4; q++) { const lon = q * Math.PI / 2, rib = K.grid(range(n(16, 7), (i, N) => { const lat = lerp(0.17, 1.38, i / (N - 1)); return [[-2, 0.1], [-2, 0.8], [-1.4, 1], [-1.2, 0.6], [1.2, 0.6], [1.4, 1], [2, 0.8], [2, 0.1]].map(([x, h]) => { const p = onOrb(lon, lat, h); return [p[0] + Math.cos(lon) * x, p[1], p[2] - Math.sin(lon) * x]; }); }), { closeV: false, flip: true }); orb.gold.push(K.soften(rib, 38)); for (let i = 0; i < 6; i++) { const lat = 0.3 + i * 0.19; addPave(fil, new THREE.Matrix4().makeBasis(new THREE.Vector3(Math.cos(lon), 0, -Math.sin(lon)), new THREE.Vector3(-Math.sin(lon) * Math.sin(lat), Math.cos(lat), -Math.cos(lon) * Math.sin(lat)), new THREE.Vector3(Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat))).setPosition(...onOrb(lon, lat, 0.7)), 2.4 - i * 0.12); }
    // filigree: a pair of scrolls and a star in each panel, above and below the belt
    const c = lon + Math.PI / 4; for (const v of [1, -1]) { for (const s of [-1, 1]) fil.gold.push(K.sweep([[0.05, 0.95], [0.2, 0.85], [0.42, 0.62], [0.5, 0.42], [0.38, 0.29], [0.24, 0.35], [0.24, 0.48], [0.33, 0.48]].map(([x, y]) => onOrb(c + s * x * (v > 0 ? 1 : 1.05), v * y, 0.15)), { r: (t) => lerp(0.6, 0.34, t), seg: n(18, 10), ring: 4 })); addBead(fil, K.mat4({ p: onOrb(c, v * 0.62, 0.3) }), 0.95); for (const [x, y] of [[0, 0.78], [0, 0.46], [0.1, 0.62], [-0.1, 0.62]]) addBead(fil, K.mat4({ p: onOrb(c + x, v * y, 0.2) }), 0.55); } }
  m.part('Orb', { zh: '琺瑯寶珠', tech: '車削＋球面帶', at, explode: [0, 222, 0] }, mesh(K.xf(K.ball(O.r, n(40, 20)), { p: [0, O.y, 0] }), enamel), meshes(orb)); m.part('OrbFiligree', { zh: '寶珠金絲', step: 'detail', tech: '掃掠：線貼在球面上', at, explode: [0, 222, 0] }, meshes(fil));
  const Q = D.finial, fin = tray(), finSet = tray(); fin.gold.push(K.lathe([[0, 181.5], [4.6, 182], [5, 183], [3.6, 184.2], [3.2, 186], [5.4, 189], [6.2, 192], [5.4, 194], [0, 194]], { seg: n(30, 14) }));
  for (let i = 0; i < 8; i++) { const tall = i % 2 === 0, g = leaf(tall ? [[0, 0, 2.2], [0, 6, 4], [0, 12, 3], [0, Q.petal, 0.25]] : [[0, 0, 1.6], [0, 4, 2.9], [0, 8, 2], [0, 11.5, 0.25]], { rows: 12, rim: 0.7, thick: 1.1, z: (t) => (tall ? 3.4 + 3.6 * Math.sin(t * 2) + 2.8 * t * t * t : 3.6 + 4.6 * t) }); fin.shaded.push(put(g, K.mat4({ p: [0, 183.5, 0], r: [0, i * 45, 0] }))); }
  const pearShape = (nn, rows, k) => K.xf(facets(nn === 11 ? lifted(briolette(Q.pear[0] * k, Q.pear[1] * k, { n: nn, rows }), 0.4) : briolette(Q.pear[0] * k, Q.pear[1] * k, { n: nn, rows }), nn === 11 ? pick('ruby') : null), { p: [0, Q.pear[2], 0] }); finSet.foil.push(pearShape(11, 8, 0.97)); finSet.clear.push(pearShape(8, 6, 1)); finSet.gold.push(K.lathe([[0, 214.6], [1.4, 213.6], [2, 215.4], [1.5, 217], [2.1, 217.6], [0, 218]], { seg: 14 })); addPearl(finSet, K.mat4({ p: [0, Q.pearl[1], 0] }), Q.pearl[0] / 2);
  m.part('Finial', { zh: '頂飾花托', tech: '放樣花瓣', at, explode: [0, 248, 0] }, meshes(fin)); m.part('FinialStone', { zh: '梨形紅寶石與珍珠', step: 'detail', tech: '水滴形全刻面', at, explode: [0, 270, 0] }, meshes(finSet));

  // crown parts were built from the crown's own zero: lift them on to the cushion
  for (const p of m.parts) if (!['Blockout', 'Cushion', 'Cord', 'Buttons', 'Tassels'].includes(p.name)) p.inner.position.y = Y;

  // ---------------------------------------------------------------- motions
  const tremble = (t, T, k) => swing.forEach((o, i) => { const w = TAU / T; o.rotation.x = k * (0.1 * Math.sin(w * 6 * t + i * 0.9) - 0.1 * Math.sin(i * 0.9)); o.rotation.z = k * (0.13 * Math.sin(w * 5 * t + i * 1.7) - 0.13 * Math.sin(i * 1.7)); });
  m.motion('Turn', { zh: '展示：慢轉一圈', period: 16 }, (t) => { m.rig.rotation.y = -t / 16 * TAU; tremble(t, 16 / 2.5 * 2.5, 0.6); });
  m.motion('Glint', { zh: '輕晃：刻面閃爍、墜子顫動', period: 6 }, (t) => { m.rig.rotation.y = 0.16 * Math.sin(t / 6 * TAU); tremble(t, 6, 1.6); });
  return m;
}
