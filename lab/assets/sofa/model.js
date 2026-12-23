// 拉扣皮沙發: one cross-section swept round a U-shaped plan, with a button-tufting height field in that surface's own (column, row).
import * as K from '../../kit/index.js';
import sheet, { D, COLS, SECTION, plan, ARM_FRONT, FACING } from './sheet.js';
const { mat, mesh, at, xf, merge, clamp, lerp, smooth, range, TAU, THREE } = K;

// ================================================================ 1. the tufting field
// Lattice coordinates: column u round the U, row v up the section. Buttons at integer (u, v) with u + v even, so every fold
// runs along u + v = even or u - v = even: exactly the diagonals of a regular grid. That is why the creases can be sharp.
const T = D.tuft, LAST = T.rows - 1, ARM_PITCH = (T.frontZ - D.inner.z - T.cornerL) / T.arm, BACK_PITCH = 2 * (D.inner.x - T.cornerL) / T.back;
const ROW = (s) => (s - T.row0) / T.pitch, ROW_BOTTOM = ROW(-8), ROW_END = ROW(SECTION.L);
const bump1 = K.noise(21), slack = K.noise(22), blotch = K.noise(23);
const hash = (i, j) => { const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return x - Math.floor(x); };
const near = (x) => Math.abs(x - Math.round(x)) * 2;             // 0 on a fold, 1 halfway to the next one
const puff = (x) => (1 - (1 - x) ** 2.5) ** 0.56;                // leather over stuffing: leaves the fold steeply, flat on top
const ridge = (x) => (1 - (1 - x) ** 2) ** 0.8;                  // height of the fold line itself between two buttons
/** Local width of a column in cm at offset o: columns crowd together inside the corner and fan out outside it. */
function columnWidth(u, o) { const a = plan(clamp(u - 0.5, 0, COLS), o), b = plan(clamp(u + 0.5, 0, COLS), o), w = Math.hypot(a.x - b.x, a.z - b.z); return u < 0.5 || u > COLS - 0.5 ? ARM_PITCH : w; }

/** Depth in cm below the pillow tops. Inside the button field: diamonds. Beyond the last buttons (up, down or forward): straight pleats. */
export function tuftDepth(u, v, extra = 0) {
  const uu = clamp(u, 0, COLS), vv = clamp(v, 0, LAST), du = Math.abs(u - uu), dv = Math.abs(v - vv), beyond = Math.max(du, dv);
  const p = (uu + vv) / 2, q = (uu - vv) / 2, a = near(p), b = near(q), plump = 0.9 + 0.2 * hash(Math.floor(p + 1e-6), Math.floor(q + 1e-6));
  let crest = plump, floor = 0.42 * (ridge(a) + ridge(b) - ridge(a) * ridge(b)), pillow = puff(a) * puff(b);
  if (beyond > 0) { // the last line of buttons decides where the pleats are; they get shallower as they run out
    if (du > 0 && dv > 0) pillow = puff(clamp(du / 1.2)) * puff(clamp(dv / 1.2));
    pillow = lerp(pillow, Math.sqrt(pillow), clamp(beyond * 2));
    if (v > LAST) pillow *= 1 - extra * smooth(0.25, 1.5, dv) * (1 - puff(near(u))); // under the scroll each pleat splits in two, more so where the corner fans it out floor = lerp(floor, 0.5, 1 - Math.exp(-2.4 * beyond)); crest = lerp(crest, 0.93, clamp(beyond));
  }
  let h = floor + (crest - floor) * pillow;
  const bu = Math.round(uu), bv = Math.round(vv);
  if ((bu + bv) % 2 === 0) h -= 0.2 * Math.exp(-(((u - bu) * ARM_PITCH) ** 2 + ((v - bv) * T.pitch) ** 2) / 2.6); // the twine pulls the button into a pit
  return T.depth * (1.05 - h);
}
/** The arm front: past the last buttons the leather runs forward, over a rounded edge and in towards the scroll panel, in many small pleats. */
const F = D.front, STRAIGHT = F.z - F.round - T.frontZ, GATHERS = 4;  // gathers per row
const FRONT_LEN = STRAIGHT + F.round * Math.PI / 2 + 2.6, U_FRONT = FRONT_LEN / ARM_PITCH;
function gather(v, ext) { const g = smooth(2.5, 9.5, ext) * smooth(1.3, 2.4, v); if (!g) return 0; // only round the scroll: the straight part below stays smooth
  const x = v * GATHERS, k = Math.floor(x), w = 0.5 + 0.7 * hash(k, 5); return g * 0.62 * w * (1 - puff(near(x) * 0.999)); }

/** Surface of the tufted shell at lattice (u, v): { p, n, depth }. */
function shell(u, v) {
  const ext = u < 0 ? -u * ARM_PITCH : u > COLS ? (u - COLS) * ARM_PITCH : 0, s0 = SECTION.at(T.row0 + v * T.pitch);
  const wide = columnWidth(u, s0.o), tight = clamp((wide / 8.4) ** 0.8, 0.45, 1.12);
  let depth = tuftDepth(u, v, 0.4 + 0.45 * smooth(9, 14, wide)) * tight;
  if (ext > 0) { const high = smooth(1.2, 2.3, v); depth = lerp(depth, 0.35, smooth(lerp(0.5, STRAIGHT - 1.5, high), lerp(6.5, FRONT_LEN - 1, high), ext)) + gather(v, ext); }
  depth += 0.1 * slack.fbm(u * 1.7, v * 1.9, 3, 3) + 0.05 * slack(u * 5, v * 5, 8);
  // hand work is never exact: buttons wander a few millimetres; the valley tucks under the pillow above it
  const ju = 0.07 * bump1(u * 0.9, v * 0.9, 1), jv = 0.07 * bump1(u * 0.9, v * 0.9, 7) + (ext > 0 ? 0 : 0.05 * (depth / T.depth) ** 2);
  const s = SECTION.at(T.row0 + (v + jv) * T.pitch), c = plan(clamp(u + (ext > 0 ? 0 : ju * clamp(Math.min(u, COLS - u))), 0, COLS), s.o), side = Math.sign(COLS / 2 - u);
  if (ext <= STRAIGHT) return { p: [c.x - c.nx * s.no * depth, Math.max(D.rail.y0 + 0.2, s.y - s.ny * depth), c.z + ext - c.nz * s.no * depth], depth };
  const f = Math.min(Math.PI / 2, (ext - STRAIGHT) / F.round), flat = Math.max(0, ext - STRAIGHT - F.round * Math.PI / 2), inset = F.round * (1 - Math.cos(f)) + flat, k = inset + depth * Math.cos(f);
  return { p: [c.x + side * s.no * k, Math.max(D.rail.y0 + 0.2, s.y - s.ny * k), F.z - F.round + (F.round - depth) * Math.sin(f) - flat * 0.5], depth };
}

/** Regular grid whose cell diagonals follow the folds. us, vs: lattice coordinates of the rows and columns. */
function tuftGrid(us, vs, point, flip) {
  const g = K.grid(us.map((u) => vs.map((v) => point(u, v))), { flip }), W = vs.length, id = g.index.array, t = g.attributes.uv; let k = 0;
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < W - 1; j++, k += 6) {
    const I = Math.floor((us[i] + us[i + 1]) / 2), J = Math.floor((vs[j] + vs[j + 1]) / 2); if ((I + J) % 2 === 0) continue;
    const A = i * W + j, B = A + W, C = B + 1, E = A + 1; id.set(flip ? [A, E, B, B, E, C] : [A, B, E, B, C, E], k);
  }
  us.forEach((u, i) => vs.forEach((v, j) => t.setXY(i * W + j, u / 2, v / 2))); return g; // uv = lattice / 2: one texture tile holds one whole diamond pattern
}
/** Drops the vertices an index does not use. */
function compact(g) {
  const map = new Map(), id = Array.from(g.index.array, (i) => { if (!map.has(i)) map.set(i, map.size); return map.get(i); }), out = new THREE.BufferGeometry(), keep = [...map.keys()];
  for (const [name, a] of Object.entries(g.attributes)) { const w = a.itemSize, d = new Float32Array(keep.length * w); keep.forEach((i, k) => { for (let q = 0; q < w; q++) d[k * w + q] = a.array[i * w + q]; }); out.setAttribute(name, new THREE.BufferAttribute(d, w)); }
  out.setIndex(id); return out;
}
const steps = (a, b, per) => { const n = Math.max(1, Math.round((b - a) * per)); return range(n + 1, (i) => a + (b - a) * i / n); };

// ================================================================ 2. textures
/** Tiling field sampled once at a low resolution, then read back smoothly: Perlin noise per pixel of a 1024 map would cost seconds. */
function field(size, fn) {
  const H = new Float32Array(size * size); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) H[y * size + x] = fn(x / size, y / size);
  return (u, v) => { const x = u * size, y = v * size, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, i0 = i % size, i1 = (i + 1) % size, j0 = (j % size) * size, j1 = ((j + 1) % size) * size; return (H[j0 + i0] * (1 - a) + H[j0 + i1] * a) * (1 - b) + (H[j1 + i0] * (1 - a) + H[j1 + i1] * a) * b; };
}
/** Leather grain: cells with a groove round each (distance to the second nearest point minus the nearest). */
function grainField(seed, cells) {
  const r = K.rng(seed), P = new Float32Array(cells * cells * 2).map(() => r());
  return (u, v) => { const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let s = -1; s < 2; s++) { const k = (((j + s + cells) % cells) * cells + ((i + q + cells) % cells)) * 2, dx = i + q + P[k] - x, dy = j + s + P[k + 1] - y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } return Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) * 2.2); };
}
const grain = grainField(5, 74);
/** Normal map for the tufted leather, one lattice period: grain, plus the small puckers that run across every fold. */
function tuftNormal() {
  const n = K.noise(31), one = (d, along, id) => Math.exp(-Math.abs(d) * 9) * (1 - Math.abs(n(along * 15, d * 5, id, 15)) * 2) * (0.5 + 0.8 * Math.abs(n(along * 4, id, 2, 4)));
  const pucker = field(320, (U, V) => { const p = U + V, q = U - V; return one(p - Math.round(p), q, 3) + one(q - Math.round(q), p, 9); });
  return K.texture(K.normals(1024, 1024, (U, V) => grain(U, V) * 0.34 + 1.6 * pucker(U, V), 1));
}
/** One picture, two jobs: red = how much sky reaches the point (occlusion, also the polish), green = roughness. Without it the walls of a fold catch a pale sheen. */
const wearMap = (relief) => { const n = K.noise(33); return K.texture(K.pixels(512, 512, (U, V) => { const h = relief(U, V); return [0.1 + 0.9 * smooth(0.15, 0.95, h), 0.82 - 0.36 * h + 0.14 * n.fbm(U * 8, V * 8, 1, 3, 8), 0]; })); };
const diamondWear = () => wearMap((U, V) => puff(near(U + V)) * puff(near(U - V))), pleatWear = () => wearMap((U) => puff(near(U)) ** 2 * (1 - 0.3 * (1 - puff(near(U * 2))))); // straight folds only: diamonds drawn on straight pleats show as an X
/** Grain for the plain leather, with a few long soft creases. Tile: 17 cm. */
function plainNormal() { const n = K.noise(35), crease = field(256, (U, V) => Math.exp(-16 * Math.abs(n.fbm(U * 3, V * 3, 2, 3, 3))) * Math.max(0, n(U * 3, V * 3, 6, 3))); return K.texture(K.normals(1024, 1024, (U, V) => grain(U, V) * 0.34 + 0.6 * crease(U, V), 1)); }
const PLAIN_TILE = 17;

/** Aged leather: k = 0 at the bottom of a fold (dark, dirty), 1 on a rubbed crest. */
const TONE = ['#120502', '#3a180a', '#64300f', '#96551f'].map((c) => new THREE.Color(c)), mixed = new THREE.Color();
function leatherTone(k, [x, y, z]) {
  k = clamp(k + 0.16 * blotch.fbm(x / 22, y / 22, z / 22, 4) + 0.05 * blotch(x / 3, y / 3, z / 3)) * 3; const i = Math.min(2, Math.floor(k)); return mixed.copy(TONE[i]).lerp(TONE[i + 1], k - i);
}
const cmUV = (g) => K.boxUV(g, PLAIN_TILE);

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), X = D.inner.x, R = D.roll;
  const N = n(11, 4), fine = Math.max(1, Math.round(n(24, 8) / N)) * N; // samples per lattice step: tufting, and the finer pleats on the arm fronts

  // ---------------------------------------------------------------- materials
  const leather = (o) => mat.leather('#ffffff', { vertexColors: true, roughness: 0.54, clearcoat: 0.28, clearcoatRoughness: 0.42, ...o });
  const grained = plainNormal(), folded = (normalMap, wear) => leather({ normalMap, roughnessMap: wear, aoMap: wear, clearcoatMap: wear, roughness: 1, clearcoat: 0.62, clearcoatRoughness: 0.34, side: THREE.DoubleSide });
  const tufted = folded(tuftNormal(), diamondWear()), pleated = folded(grained, pleatWear()), gathered = leather({ normalMap: grained, clearcoat: 0.4, side: THREE.DoubleSide }), plain = leather({ normalMap: grained, roughness: 0.6, clearcoat: 0.12, clearcoatRoughness: 0.5 }), outer = leather({ normalMap: grained, roughness: 0.6, clearcoat: 0.12, clearcoatRoughness: 0.5, side: THREE.DoubleSide }), welt = leather({ roughness: 0.44 }), covered = mat.leather('#56280f', { roughness: 0.36, clearcoat: 0.8, clearcoatRoughness: 0.25 });
  const brass = mat.brass({ color: '#c79a45', roughness: 0.3 }), wood = mat.lacquer('#ffffff', { map: K.wood({ base: '#43211a', dark: '#1f0c07', light: '#6a3626', seed: 6, rings: 5 }), clearcoatRoughness: 0.14 });
  const black = mat.cloth('#1a1816');

  // ---------------------------------------------------------------- rough masses
  const bar = (p, q, a) => { const [ax, az] = p, [bx, bz] = q, L = Math.hypot(ax - bx, az - bz); return xf(xf(a === 'roll' ? xf(K.cyl(R.r, L, { seg: 24 }), { r: [90, 0, 0], p: [0, R.y, -L / 2] }) : K.box(20, 46, L), { p: a === 'roll' ? [0, 0, 0] : [0, 37, 0] }), { r: [0, Math.atan2(bx - ax, bz - az) * 180 / Math.PI, 0], p: [(ax + bx) / 2, 0, (az + bz) / 2] }); };
  const ro = X + R.o, bz = D.inner.z - R.o; m.block([[[-ro, 46], [-ro, bz]], [[-ro, bz], [ro, bz]], [[ro, bz], [ro, 46]]].flatMap(([a, b]) => [bar(a, b, 'roll'), bar(a, b)]), xf(K.box(2 * X, 18, 60), { p: [0, 23, 11] }), range(3, (i) => xf(K.box(51, 16, 61, 3), { p: [(i - 1) * 52, 39.5, 12.5] })), [[1, 1], [1, 0], [-1, 1], [-1, 0]].map(([x, z]) => xf(K.cyl(3, 14), { p: [x * D.leg.x, 0, z ? D.leg.zf : D.leg.zb] })));

  // ================================================================ 3. the tufted shell: arm, corner, back, corner, arm in one piece
  const pos = (u, v) => shell(u, v).p;
  const vs = [...[ROW_BOTTOM, -1.8, -1, -0.55, -0.3, -0.12].filter((_, i) => detail > 0.6 || i % 2 === 0), ...steps(0, LAST, N), ...steps(LAST, ROW_END, N * 0.75).slice(1)];
  const body = tuftGrid(steps(0, COLS, N), vs, pos, false);
  // arm fronts: finer rows for the pleats. Their first row lies on the straight edges of the coarse grid, so there is no crack.
  const vf = [...steps(ROW_BOTTOM, 0, fine / 2), ...steps(0, LAST, fine).slice(1), ...steps(LAST, ROW_END, fine).slice(1)];
  const seam = (u) => (v) => { let j = 0; while (j < vs.length - 2 && vs[j + 1] < v) j++; const a = pos(u, vs[j]), b = pos(u, vs[j + 1]), t = clamp((v - vs[j]) / (vs[j + 1] - vs[j])); return a.map((q, k) => lerp(q, b[k], t)); };
  const front = [0, 1].map((s) => { const us = [0, ...range(n(20, 7), (i, c) => (i + 1) / c * U_FRONT)].map((u) => (s ? COLS + u : -u)); if (!s) us.reverse(); const edge = seam(s ? COLS : 0); return tuftGrid(us, vf, (u, v) => (u === (s ? COLS : 0) ? edge(v) : pos(u, v)), false); });
  const skin = merge(body, ...front);
  K.tint(skin, (p, _, [a, b]) => leatherTone(0.06 + 0.66 * Math.max(0, 1 - shell(a * 2, b * 2).depth / T.depth) ** 1.7 + 0.22 * smooth(66, 77, p[1]) - 0.08 * smooth(60, 48, p[1]), p));
  // one skin, three maps: diamonds in the button field, straight folds beyond it, plain grain on the gathered arm fronts
  const split = (g) => { const t = g.attributes.uv, id = g.index.array, bins = [[], [], []]; for (let k = 0; k < id.length; k += 3) { const [u, v] = ['getX', 'getY'].map((f) => (t[f](id[k]) + t[f](id[k + 1]) + t[f](id[k + 2])) * 2 / 3); bins[u < 0 || u > COLS ? 2 : v < 0 || v > LAST ? 1 : 0].push(id[k], id[k + 1], id[k + 2]); } return bins.map((list, i) => { const q = new THREE.BufferGeometry(); for (const [name, at] of Object.entries(g.attributes)) q.setAttribute(name, at); q.setIndex(list); return mesh(compact(q), [tufted, pleated, gathered][i]); }); };
  m.part('TuftedShell', { zh: '拉扣皮面', step: 'form', tech: '單一剖面掃掠＋菱形高度場', explode: [0, 66, 0], note: '扶手、轉角、靠背是同一張網格；格線的對角線就是摺線，所以谷底是銳利的' }, split(K.soften(skin, 58)));
  // covered buttons, standing on the shell's own envelope normal
  const button = xf(K.lathe([[0.95, -0.55], [1.16, -0.2], [1.25, 0.08], [1.18, 0.34], [0.9, 0.56], [0.5, 0.68], [0, 0.71]], { seg: n(14, 8), crease: 80 }), { s: T.button / 1.25 }), spots = [];
  for (let j = 0; j <= LAST; j++) for (let i = 0; i <= COLS; i++) if ((i + j) % 2 === 0) { const a = shell(i, j).p, s = SECTION.at(T.row0 + j * T.pitch), c = plan(i, s.o), q = [c.nx * s.no, s.ny, c.nz * s.no], k = 1 + 0.06 * (hash(i, j) - 0.5); spots.push(K.mat4({ p: a.map((x, d) => x + q[d] * 0.8), y: q.map((x, d) => x + 0.16 * (hash(i + d, j) - 0.5)), s: k })); }
  m.part('Buttons', { zh: '包皮鈕扣', step: 'part', tech: '車削＋陣列', explode: [0, 104, 0] }, K.instances(button, covered, spots));

  // ================================================================ 4. plain outside: panel under the scroll, welt, nails
  const outO = K.table(D.outside.map(([o, y]) => [y, o]).reverse()), PF = { z: 45.2, r: 1.8 }, armLen = PF.z - PF.r - T.frontZ, panelU = (armLen + PF.r * Math.PI / 2 + 4.6) / ARM_PITCH;
  const SEAMS = [-34, 34]; // vertical seams on the back
  function outside(u, y) {
    const ext = u < 0 ? -u * ARM_PITCH : u > COLS ? (u - COLS) * ARM_PITCH : 0, side = Math.sign(COLS / 2 - u), low = smooth(14, 17, y) * smooth(57, 50, y);
    let o = outO(y); const c0 = plan(clamp(u, 0, COLS), o), back = smooth(-30, -36, c0.z);
    o += low * (0.45 * Math.sin((y - 14) / 43 * Math.PI) + 0.5 * slack.fbm(c0.x / 26, y / 17, c0.z / 26, 3)) - back * range(2, (i) => 0.5 * Math.exp(-Math.abs(c0.x - SEAMS[i]) * 2.2)).reduce((a, b) => a + b);
    const c = plan(clamp(u, 0, COLS), o); if (ext <= armLen) return [c.x, y, c.z + ext];
    const f = Math.min(Math.PI / 2, (ext - armLen) / PF.r), flat = Math.max(0, ext - armLen - PF.r * Math.PI / 2), k = PF.r * (1 - Math.cos(f)) + flat; return [c.x + side * k, y, PF.z - PF.r + PF.r * Math.sin(f) - flat * 0.12];
  }
  const seamCols = SEAMS.flatMap((x) => [-1.2, -0.5, -0.2, 0, 0.2, 0.5, 1.2].map((d) => T.arm + T.corner + (x + d + X - T.cornerL) / BACK_PITCH));
  const cap = range(n(9, 4), (i, c) => panelU - (panelU - armLen / ARM_PITCH) * i / (c - 1)), cols = [...cap.map((u) => -u), ...steps(0, COLS, n(4, 2)), ...seamCols, ...cap.map((u) => COLS + u)].sort((a, b) => a - b), ys = [14, ...range(n(22, 8), (i, c) => 14.6 + (57 - 14.6) * i / (c - 1))];
  const hide = cmUV(K.grid(cols.map((u) => [[...outside(u, 14)].map((v, k) => (k === 1 ? 13.7 : v * 0.985)), ...ys.map((y) => outside(u, y))]), { flip: true }));
  K.tint(hide, (p) => leatherTone(0.56 - 0.3 * smooth(50, 55, p[1]) - 0.2 * smooth(18, 14, p[1]), p));
  const along = (y, off, pts = 220, e = 0.6) => range(pts, (i) => { const u = lerp(-e, COLS + e, i / (pts - 1)), p = outside(u, y), c = plan(clamp(u, 0, COLS), outO(y)); return [p[0] + c.nx * off, y, p[2] + c.nz * off]; });
  const pipe = (path, r, o = {}) => K.tint(K.sweep(path, { r, ring: n(8, 5), ...o }), (p) => leatherTone(0.62, p));
  const stitches = SEAMS.flatMap((x) => [-1, 1].flatMap((k) => range(38, (i) => { const y = 17.5 + i; return K.mat4({ p: [x + k * 0.75, y, outside(T.arm + T.corner + (x + X - T.cornerL) / BACK_PITCH + k * 0.09, y)[2] - 0.03], s: [0.07, 0.32, 0.07] }); })));
  m.part('OutsidePanel', { zh: '外側素皮', step: 'form', tech: '同一平面曲線掃掠', explode: [0, 0, -84] }, mesh(hide, outer), mesh(merge(pipe(along(55, 0.5), 0.5, { seg: n(260, 90) })), welt));
  m.part('BackStitches', { zh: '背面雙車線', step: 'detail', tech: '陣列', explode: [0, 0, -84] }, K.instances(K.ball(1, 6), mat.cloth('#c79a62'), stitches));

  // ================================================================ 5. arm fronts: scroll panel and nail heads
  const head = D.facing.head, arcPts = (from, to) => range(8, (i) => { const a = lerp(from, to, i / 7) * K.RAD; return [R.y + head * Math.sin(a), R.o + head * Math.cos(a)]; }), swap = (l) => l.map(([o, y]) => [y, o]);
  const leftEdge = K.table([...swap(D.facing.left), ...arcPts(D.facing.a0, 180)]), rightEdge = K.table([...swap([...D.facing.right].reverse()), ...arcPts(D.facing.a1, 0)]), headTop = R.y + head;
  const sides = (y) => { const w = Math.sqrt(Math.max(0, head * head - (y - R.y) ** 2)); return y > R.y ? [R.o - w, R.o + w] : [leftEdge(y), rightEdge(y)]; };
  const Z = 43.7, zPanel = (w, t) => Z + 1.6 * Math.max(0, 1 - Math.abs(w) ** 9) ** 0.5 * (1 - (1 - clamp(t * 14)) ** 4) ** 0.5 + 0.9 * (1 - w * w);
  const yPanel = (t) => 14.2 + (headTop - 14.2) * (t < 0.7 ? t * 1.06 : 1 - (1 - 0.742) * (1 - Math.sin((t - 0.7) / 0.3 * Math.PI / 2)));
  const facing = K.surface((t, q) => { const y = yPanel(t), [l, r] = sides(y), w = Math.sin((q - 0.5) * Math.PI); return [X + lerp(l, r, (w + 1) / 2), y, zPanel(w, t) - 1.2 * smooth(0.96, 1, t)]; }, n(56, 18), n(22, 9), { flip: true });
  cmUV(facing); K.tint(facing, (p) => leatherTone(0.58, p));
  const rim = K.even([...FACING, FACING[0]], 160), edge = K.even(rim, n(130, 50)).map(([o, y]) => [X + o, y, Z + 0.55]);
  const nailAt = (o, y) => { const [l, r] = sides(y); const w = clamp((o - l) / (r - l), 0.02, 0.98) * 2 - 1; return zPanel(w, 0.5) - 0.06; };
  const nailRing = K.even(FACING, Math.round(K.pathLength(FACING) / D.nail.pitch)).map(([o, y], i, a) => { const b = a[Math.min(a.length - 1, i + 1)], c = a[Math.max(0, i - 1)], l = Math.hypot(b[0] - c[0], b[1] - c[1]), nx = (b[1] - c[1]) / l, ny = -(b[0] - c[0]) / l, q = [o + nx * 0.85, y + ny * 0.85]; return { p: [X + q[0], q[1], nailAt(...q)], y: [-nx * 0.35, -ny * 0.35, 1] }; });
  const nail = K.lathe([[0.62, -0.1], [0.6, 0.12], [0.4, 0.31], [0, 0.4]], { seg: n(10, 6), crease: 80 }), mirrored = (l) => [...l, ...l.map((q) => ({ p: [-q.p[0], q.p[1], q.p[2]], y: [-q.y[0], q.y[1], q.y[2]] }))], nails = (l) => K.instances(nail, brass, l.map((q) => K.mat4(q)));
  m.part('ScrollPanels', { zh: '渦形面板', step: 'part', tech: '左右邊界表＋隆起面', explode: [0, 0, 30] }, mesh(K.both(facing), plain), mesh(K.both(pipe(edge, 0.42, { closed: true, raw: true })), welt));
  m.part('FrontNails', { zh: '扶手銅釘', step: 'detail', tech: '沿輪廓等距陣列', explode: [0, 0, 44] }, nails(mirrored(nailRing)));

  // ================================================================ 6. front rail: one row of buttons, straight pleats
  const rl = D.rail, railCurve = K.spline([[rl.y0 - 0.3, rl.z - 3.4], [rl.y0, rl.z - 1.5], [rl.y0 + 1.2, rl.z - 0.4], [18, rl.z + 0.3], [rl.buttonY, rl.z + 0.6], [27.5, rl.z + 0.2], [30.2, rl.z - 1.2], [31.6, rl.z - 3.6], [32, rl.z - 9]]), chan = 2 * X / rl.channels;
  const railY = K.table(range(40, (i) => { const [y] = railCurve(i / 39); return [i / 39, y]; })), tButton = (() => { let a = 0, b = 1; for (let i = 0; i < 30; i++) { const c = (a + b) / 2; if (railY(c) < rl.buttonY) a = c; else b = c; } return a; })();
  function rail(u, t) {
    const k = near(u), away = Math.abs(t - tButton) * 26, real = Math.round(u) > 0 && Math.round(u) < rl.channels, floor = 0.55 * (1 - Math.exp(-away / 3)), low = smooth(0, 0.14, t);
    const depth = 1.9 * (1 - (floor + (1 - floor) * puff(k))) * low + (real ? 0.6 * Math.exp(-(((u - Math.round(u)) * chan) ** 2) / 2.2 - away * away / 2.2) : 0) + 0.12 * slack.fbm(u * 2.2, t * 4, 40, 3), a = railCurve(Math.max(0, t - 0.01)), b = railCurve(Math.min(1, t + 0.01)), c = railCurve(t), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { p: [-X + chan * u, c[0] + (b[1] - a[1]) / l * depth, c[1] - (b[0] - a[0]) / l * depth], depth };
  }
  const railG = K.grid(steps(0, rl.channels, n(12, 6)).map((u) => range(n(34, 14), (j, c) => rail(u, j / (c - 1)).p)), { uv: (a, b) => [a * 2 * X / PLAIN_TILE, b * 26 / PLAIN_TILE] });
  K.tint(railG, (p, _, [a, b]) => leatherTone(0.72 - 0.42 * rail(a * PLAIN_TILE / (2 * X) * rl.channels, b * PLAIN_TILE / 26).depth, p));
  const railButtons = range(rl.channels - 1, (i) => { const q = rail(i + 1, tButton); return K.mat4({ p: [q.p[0], q.p[1], q.p[2] + 0.4], y: [0.1 * (hash(i, 3) - 0.5), 0, 1], s: 0.9 }); });
  m.part('FrontRail', { zh: '座前橫檔', step: 'part', tech: '剖面掃掠＋直褶高度場', explode: [0, -14, 66] }, mesh(K.soften(railG, 58), plain), K.instances(button, covered, railButtons));
  const lowY = 15.1, runs = K.even(along(lowY, 0.02, 400, (armLen - 1) / ARM_PITCH), Math.round(K.pathLength(along(lowY, 0, 200)) / D.nail.pitch)), low = runs.map((p, i) => { const a = runs[Math.max(0, i - 1)], b = runs[Math.min(runs.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]); return { p, y: [(b[2] - a[2]) / l, 0, -(b[0] - a[0]) / l] }; });
  m.part('BaseNails', { zh: '底緣銅釘', step: 'detail', tech: '沿曲面取點陣列', explode: [0, -22, 0] }, nails([...low, ...range(78, (i) => ({ p: [-X + 3 + (i + 0.5) * (2 * X - 6) / 78, lowY, rl.z - 0.42], y: [0, -0.2, 1] }))]));

  // ================================================================ 7. seat cushions
  const c = D.cushion, pitch = 2 * (X - 0.3) / c.n, HX = pitch / 2 - c.gap / 2, HZ = (c.z1 - c.z0) / 2, cz = (c.z0 + c.z1) / 2;
  // square [-1, 1]^2 -> rounded rectangle, ring by ring, so the mesh has no pole and no sliver at the corners
  function pad(s, t) { const q = Math.max(Math.abs(s), Math.abs(t)) || 1e-9, a = Math.abs(s / q) * HX, b = Math.abs(t / q) * HZ, r = c.r; let x = a, z = b; if (a > HX - r && b > HZ - r) { const i = (a - HX + r) / r, j = (b - HZ + r) / r, th = (j >= 0.9999 ? 90 - 45 * i : 45 * j) * Math.PI / 180; x = HX - r + r * Math.cos(th); z = HZ - r + r * Math.sin(th); } return [x * Math.sign(s) * q, z * Math.sign(t) * q, q]; }
  const weltY = (x, z) => c.y1 + 1.3 * (1 - (x / HX) ** 2 * (z / HZ) ** 2); // the top welt bows up between the corners
  const VARY = [{ crown: 0.1, sag: 1.2, at: [-3, -4], seed: 51 }, { crown: -0.5, sag: 2.2, at: [2, -2], seed: 52 }, { crown: 0.35, sag: 0.7, at: [4, 3], seed: 53 }]; // three people, three habits
  const seats = VARY.map((o, i) => {
    const w = K.noise(o.seed), cx = (i - 1) * pitch, crown = c.crown + o.crown;
    const top = (s, t) => {
      const [x, z, q] = pad(s, t), ex = 1 - Math.abs(x / HX) ** 2.6, ez = 1 - Math.abs(z / HZ) ** 3, edge = (0.45 * Math.max(0, ex * ez) ** 0.5 + 0.55 * Math.max(0, (1 - (x / HX) ** 2) * (1 - (z / HZ) ** 2)) ** 0.75) * (1 - q ** 14), d = Math.hypot((x - o.at[0]) / 17, (z - o.at[1]) / 19);
      const corner = Math.hypot(HX - Math.abs(x), HZ - Math.abs(z)), ang = Math.atan2(HZ - Math.abs(z), HX - Math.abs(x)), rays = Math.exp(-(((corner - 11) / 7) ** 2)) * (1 - 2 * Math.abs(w(ang * 4.5, Math.sign(x) * 3, Math.sign(z) * 5)));
      const rim = Math.min(HX - Math.abs(x), HZ - Math.abs(z)), run = HX - Math.abs(x) < HZ - Math.abs(z) ? z : x, pucker = Math.exp(-rim / 2.6) * smooth(0, 1.2, rim) * w(run / 1.7, 3, Math.sign(x + z)) * 0.3;
      const soft = 0.36 * w.fbm(x / 21, z / 21, 1, 2) - 0.35 * Math.exp(-((w.fbm(x / 21 + 9, z / 13, 5, 2) * 9) ** 2)) * edge;
      return [cx + x, weltY(x, z) + (crown - 1.1) * 1.15 * edge - o.sag * Math.exp(-d * d) * edge + edge * (0.55 * rays + soft) + pucker, cz + z];
    };
    const g = n(46, 14), topG = K.surface((a, b) => top(a * 2 - 1, b * 2 - 1), g, g + 4, { flip: true }), ringN = n(150, 48);
    const around = (k) => { const e = (k % 1) * 4, f = Math.floor(e) % 4, r = (e % 1) * 2 - 1; return [[r, 1], [1, -r], [-r, -1], [-1, r]][f]; };
    const band = K.surface((k, h) => { const [s, t] = around(k), [x, z] = pad(s, t), y = lerp(c.y0, weltY(x, z), h), v = Math.sin(h * Math.PI), len = Math.hypot(x / HX, z / HZ), push = v * (1.05 + 0.3 * w(k * 26, h * 2, 4) + 0.35 * w.fbm(x / 12, z / 12, h * 1.5, 2) + 0.22 * w((x + z) / 3.2, h * 1.6, 8) * smooth(0, 0.3, h)) - 0.25; return [cx + x + x / HX / len * push, y, cz + z + z / HZ / len * push]; }, ringN, n(9, 5), { closeU: true, flip: false });
    const line = (yf, k) => K.even(range(161, (i) => { const [x, z] = pad(...around(i / 160 % 1)), y = yf(x, z); return [cx + x * k, y + 0.12 * w(i / 5, k, 2), cz + z * k]; }), ringN + 1).slice(0, -1);
    const bottom = K.surface((a, b) => { const [x, z] = pad(a * 2 - 1, b * 2 - 1); return [cx + x, c.y0, cz + z]; }, 8, 8);
    const cover = merge(cmUV(topG), cmUV(band), cmUV(bottom)); K.tint(cover, (p) => { const e = Math.max(Math.abs(p[0] - cx) / HX, Math.abs(p[2] - cz) / HZ), d = Math.hypot((p[0] - cx - o.at[0]) / 20, (p[2] - cz - o.at[1]) / 22); return p[1] > c.y1 + 0.2 ? leatherTone(0.62 + 0.16 * Math.exp(-d * d) - 0.16 * smooth(0.9, 1, e), p) : leatherTone(0.56 - 0.14 * smooth(c.y0 + 4, c.y0, p[1]), p); });
    const trim = merge(...[(x, z) => weltY(x, z) - 0.12, () => c.y0 + 0.5].map((y) => pipe(line(y, 1.002), 0.5, { closed: true, raw: true, ring: n(8, 5) })));
    return { cx, cover: soften(cover), trim, top };
  });
  function soften(g) { return K.smoothNormals(g); }
  // Sitting makes a hollow. One bone in the middle would push the leather down but leave its normals upright, and the light would not
  // change; so a ring of bones stands round the seat and tilts inward. Weights fade out before the welts, which stay where they are.
  const seatBones = [[], [], []], RING = 8, RX = 13, RZ = 15, DEEP = 8, tiltAxis = range(RING, (i) => new THREE.Vector3(-Math.sin(TAU * i / RING), 0, Math.cos(TAU * i / RING)));
  function seated(i, pieces) {
    const { cx } = seats[i], id = seatBones[i].length, bone = (name, x, y, z) => { const b = new THREE.Bone(); b.name = `cushion${i}_${name}${id}`; b.position.set(x, y, z); return b; }, top = c.y1 - c.y0;
    const root = bone('root', cx, c.y0, cz), seat = bone('seat', 0, top, -2), ring = range(RING, (k) => bone(`rim${k}_`, RX * Math.cos(TAU * k / RING), top, -2 + RZ * Math.sin(TAU * k / RING))); root.add(seat, ...ring);
    const meshes = pieces.map(([g, mt]) => {
      const p = g.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
      for (let k = 0; k < p.count; k++) { const x = (p.getX(k) - cx) / RX, z = (p.getZ(k) - cz + 2) / RZ, r = Math.hypot(x, z), up = smooth(c.y0, c.y1, p.getY(k)), mid = (1 - smooth(0, 1, r)) * up, rim = smooth(0, 1, r) * (1 - smooth(0.9, 1.95, r)) * up, t = ((Math.atan2(z, x) / TAU + 1) % 1) * RING, j = Math.floor(t) % RING, f = t % 1; si.set([0, 1, 2 + j, 2 + (j + 1) % RING], k * 4); sw.set([1 - mid - rim, mid, rim * (1 - f), rim * f], k * 4); }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); const s = new THREE.SkinnedMesh(g, mt); s.frustumCulled = false; return s;
    });
    const grp = K.group(root, meshes); grp.updateMatrixWorld(true); const sk = new THREE.Skeleton([root, seat, ...ring]); meshes.forEach((s) => s.bind(sk)); seatBones[i].push({ root, seat, ring, top }); return grp;
  }
  const sit = (i, k) => { for (const [id, b] of seatBones[i].entries()) { if (id === 0) b.root.scale.set(1 + 0.01 * k, 1 - 0.035 * k, 1 + 0.01 * k); // the cushion itself, not the throw, which also hangs over the arm
    b.seat.position.y = b.top - DEEP * k; b.ring.forEach((r, j) => { r.position.y = b.top - DEEP * 0.6 * k; r.quaternion.setFromAxisAngle(tiltAxis[j], 0.42 * k); }); } };
  const cushions = seats.map(({ cover, trim }, i) => seated(i, [[cover, plain], [trim, welt]]));
  cushions.forEach((g, i) => m.part(`Cushion${i + 1}`, { zh: ['右坐墊', '中坐墊', '左坐墊'][i], step: 'form', tech: '方形映射的隆起面＋皺褶雜訊', explode: [(i - 1) * 12, 10, 96] }, g));

  // ================================================================ 8. underneath: deck, dust cover, legs
  const planar = (o, y) => { const out = []; for (let u = -0.6; u <= COLS + 0.6; u += 0.5) { const p = plan(u, o), e = u < 0 ? -u : u > COLS ? u - COLS : 0; out.push([p.x, p.z + (u < 0 || u > COLS ? 0 : 0), y, e]); } return out.map(([x, z]) => [x, -Math.min(z, 43)]); };
  m.part('Deck', { zh: '座面底布', step: 'part', tech: '圓角板', explode: [0, 27, 0] }, mesh(xf(K.box(2 * X + 2, 1, 58), { p: [0, 30.4, 10.5] }), black));
  m.part('DustCover', { zh: '底部防塵布', step: 'part', tech: '擠出', explode: [0, -12, 0] }, mesh(xf(K.extrude(planar(18), 0.4), { r: [-90, 0, 0], p: [0, 14.1, 0] }), black));
  // the hardwood frame nobody sees until the sofa is pulled apart
  const beech = mat.paint('#ffffff', { map: K.wood({ base: '#b8895a', dark: '#8a5c34', light: '#d6ad7c', seed: 14, rings: 4, repeat: [2, 2] }), roughness: 0.62 }), railPath = (o, y, e = 0.75) => range(n(150, 60), (i, q) => { const u = lerp(-e, COLS + e, i / (q - 1)), p = plan(clamp(u, 0, COLS), o); return [p.x, y, p.z + Math.max(0, -u, u - COLS) * ARM_PITCH]; });
  const plank = (w, h) => () => [[-h / 2, -w / 2], [h / 2, -w / 2], [h / 2, w / 2], [-h / 2, w / 2]], beam = (path, w, h) => K.soften(K.sweep(path, { shape: plank(w, h), raw: true, up: [0, 1, 0] }), 30);
  const posts = [1.2, 4, 7, 11.5, COLS / 2, COLS - 11.5, COLS - 7, COLS - 4, COLS - 1.2].map((u) => { const p = plan(u, 11.5), q = Math.atan2(p.nx, p.nz) * 180 / Math.PI; return xf(K.box(6, 47, 4, 0.4), { r: [0, q, 0], p: [p.x, 38.5, p.z] }); });
  const profile = xf(K.extrude(FACING.map(([o, y]) => [R.o + (o - R.o) * 0.9, 16 + (y - 16) * 0.96 + 0.4]), 2.2, { bevel: 0.25 }), { p: [X, 0, 41.6] });
  m.part('Frame', { zh: '櫸木骨架', step: 'part', tech: '沿平面曲線掃掠＋擠出', explode: [0, 0, 0], note: '平常看不到，拆開才看得見；捲頂裡面是一根沿 U 形走的圓木' }, mesh(cmUV(merge(K.sweep(railPath(R.o, R.y), { r: 4, ring: n(16, 8), raw: true }), beam(railPath(11.5, 19.5), 4.5, 9), ...posts, xf(K.box(2 * X + 16, 13, 3, 0.4), { p: [0, 22, 35.5] }), K.both(profile))), beech));
  const strap = (a, b) => K.sweep([a, a.map((q, k) => (k === 1 ? q - 0.5 : (q + b[k]) / 2)), b], { shape: () => [[-0.15, -2.6], [0.15, -2.6], [0.15, 2.6], [-0.15, 2.6]], seg: 8, up: [0, 1, 0] });
  m.part('Webbing', { zh: '座面織帶', step: 'part', tech: '掃掠', explode: [0, 14, 0] }, mesh(merge(...range(13, (i) => strap([-72 + i * 12, 29.2, 35], [-72 + i * 12, 29.2, -22])), ...range(4, (i) => strap([-82, 28.8, -12 + i * 13], [82, 28.8, -12 + i * 13]))), mat.cloth('#b39a6d')));
  const lg = D.leg, turned = K.lathe([[0, 15.4], [2.5, 15.4], [2.6, 13.2], [2.3, 12.7], [2.1, 12.3], [2.9, 11.8], [3.6, 10.9], [3.95, 9.8], [3.7, 8.7], [3.0, 7.7], [2.2, 7.0], [1.95, 6.6], [2.35, 6.3], [2.35, 6.0], [1.8, 5.6], [0, 5.6]].reverse(), { seg: n(36, 14), crease: 40 }), ferrule = K.lathe([[0, 4.1], [1.5, 4.1], [1.75, 4.4], [1.85, 5.6], [2.05, 5.75], [2.05, 6.05], [1.7, 6.15]], { seg: n(28, 12) });
  const wheel = xf(K.lathe([[0, -0.7], [0.8, -0.7], [0.9, -0.45], [1.6, -0.45], [2.05, -0.55], [2.2, -0.3], [2.2, 0.3], [2.05, 0.55], [1.6, 0.45], [0.9, 0.45], [0.8, 0.7], [0, 0.7]], { seg: n(32, 14) }), { r: [0, 0, 90], p: [0, 2.2, 0] });
  const fork = merge(...[-1, 1].map((k) => xf(K.extrude(K.roundPoly([[-0.75, 1.5], [0.75, 1.5], [1.35, 4.5], [-1.35, 4.5]], [0.7, 0.7, 0.1, 0.1]), 0.28, { bevel: 0.07 }), { r: [0, 90, 0], p: [k * 1.0, 0, 0] })), xf(K.cyl(0.32, 2.7, { seg: 12, bevel: 0.08 }), { r: [0, 0, -90], p: [-1.35, 2.2, 0] }));
  const spotsL = [[1, lg.zf, 14], [-1, lg.zf, -22], [1, lg.zb, 35], [-1, lg.zb, -12]].map(([k, z, r]) => ({ k, z, r }));
  m.part('Legs', { zh: '車旋木腳', step: 'part', tech: '車削', explode: [0, -22, 0] }, K.instances(turned, wood, spotsL.map(({ k, z, r }) => K.mat4({ p: [k * lg.x, 0, z], r: [0, r * 3, 0] }))));
  m.part('Casters', { zh: '銅腳輪', step: 'detail', tech: '車削＋擠出', explode: [0, -34, 0] }, K.instances(merge(ferrule, wheel, fork), brass, spotsL.map(({ k, z, r }) => K.mat4({ p: [k * lg.x, 0, z], r: [0, r, 0] }))));

  // ================================================================ 9. wool throw over the left arm
  const th = D.throw, drape = K.spline(K.even(K.spline(th.path).points(120), 40)), hangs = (s) => smooth(0.62, 0.95, s), lies = (s) => smooth(0.22, 0.02, s), fold = K.noise(61), zc = (th.z0 + th.z1) / 2, wide = th.z1 - th.z0;
  /** s along the drape from the seat to the hem, t across. Folds are pressed flat on the scroll and open where the wool hangs or lies loose. */
  function cloth(s, t, off = 0) {
    const [o, y] = drape(s), [a, b] = [drape(Math.max(0, s - 0.02)), drape(Math.min(1, s + 0.02))], l = Math.hypot(b[0] - a[0], b[1] - a[1]), no = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, k = t - 0.5;
    const wave = Math.sin((t * 3.3 + 0.35 * s + 0.35 * fold(t * 2, s * 1.5)) * TAU) + 0.5 * Math.sin((t * 5.7 - 0.5 * s) * TAU + 1), amp = 0.12 + 1.15 * hangs(s) ** 1.5 + 0.35 * lies(s), lift = amp * (wave + 1.1 * hangs(s)) * 0.62 + 0.4 * fold.fbm(s * 5, t * 3, 4, 3) + off;
    const px = X + o + no * lift, pz = zc + k * wide * (1 - 0.1 * hangs(s) + 0.05 * lies(s)) + 1.6 * (s - 0.5) + 0.5 * fold(s * 4, t * 2, 9), q = seats[2], inside = (px - q.cx) / HX; let py = y + ny * lift + 0.8 * hangs(s) * Math.sin(t * 5);
    if (inside < 1) py = Math.max(py, q.top(clamp(inside, -1, 0.985), clamp((pz - cz) / HZ, -0.98, 0.98))[1] + 0.75 + off); // lies on the cushion, never in it
    return [px, py, pz];
  }
  const woolMap = K.texture(K.pixels(256, 512, (U, V) => { const g = 0.05 * fold(U * 60, V * 30, 1, 0) + 0.04 * fold(U * 13, V * 160, 2), stripe = [0.1, 0.16, 0.84, 0.9].some((x) => Math.abs(U - x) < 0.016) || Math.abs(U - 0.13) < 0.004 || Math.abs(U - 0.87) < 0.004; const base = stripe ? [0.17, 0.27, 0.22] : [0.86, 0.81, 0.7]; return base.map((q) => q + g); }), { color: true }), wool = mat.cloth('#ffffff', { map: woolMap, normalMap: K.bump('weave', { repeat: [3, 6], strength: 1.4 }, 32), sheen: 0.35, sheenColor: new THREE.Color('#fff4e0') });
  const clothG = K.shell((s, t) => cloth(s, t), n(72, 26), n(46, 16), th.thick, { flip: true }); { const p = clothG.attributes.uv, q = clothG.attributes.uv.array; for (let i = 0; i < q.length; i += 2) [q[i], q[i + 1]] = [q[i + 1], q[i]]; p.needsUpdate = true; }
  const tassels = [0, 1].flatMap((end) => range(26, (i) => { const t = (i + 0.5) / 26, p = cloth(end, t, -0.3), w = fold(i * 1.7, end * 5), len = 4.4 + w; return K.sweep(end ? [p, [p[0] + 0.1, p[1] - len * 0.4, p[2] + w * 0.3], [p[0] - 0.1, p[1] - len, p[2] + w * 0.7]] : [p, [p[0] - len * 0.45, p[1] - 0.35, p[2] + w * 0.4], [p[0] - len, p[1] - 0.45, p[2] + w * 1.1]], { r: (q) => 0.3 + 0.06 * Math.sin(q * 26) - 0.1 * q, seg: n(12, 5), ring: 5 }); }));
  m.part('Throw', { zh: '羊毛蓋毯', step: 'detail', tech: '沿側視曲線的帶厚度面＋垂摺', explode: [64, 44, 24] }, seated(2, [[clothG, wool], [merge(...tassels), mat.cloth('#d9ceb2')]]));

  // ---------------------------------------------------------------- motion: someone sits down, stays, gets up
  const press = (x) => (x < 0 ? 0 : x < 0.45 ? smooth(0, 0.45, x) * 1.08 : x < 0.8 ? lerp(1.08, 1, smooth(0.45, 0.8, x)) : x < 2.6 ? 1 : Math.exp(-(x - 2.6) * 2.4) * (1 - smooth(1.7, 2.1, x - 2.6)));
  m.motion('Sit', { zh: '坐下', period: 7, hint: '三個人先後坐下再起身，泡棉慢慢彈回', sounds: [0.3, 1.0, 1.9].map((t) => ({ t, kind: 'thud', gain: 0.5 })) }, (t) => [[1, 0.3], [0, 1.0], [2, 1.9]].forEach(([i, a]) => sit(i, press(t - a))));
  ['右坐墊', '中坐墊', '左坐墊'].forEach((zh, i) => m.control(`Press${i + 1}`, { zh: `按壓${zh}`, part: `Cushion${i + 1}`, kind: 'press', time: 0.35, sound: 'thud' }, (v) => sit(i, v)));
  return m;
}
