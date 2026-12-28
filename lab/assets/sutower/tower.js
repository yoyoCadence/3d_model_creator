// The building: stone base, leaning frame, plank walls, brackets, two galleries, the five-storey pavilion in front, the sphere house with its roof that is taken off board by board.
import * as K from '../../kit/index.js';
import { D, half, roofY } from './sheet.js';
const { mesh, instances, merge, range, xf, THREE } = K, { sin, cos, PI, atan2, hypot, min, max, floor } = Math;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Box with narrow chamfers in 44 triangles; the normals run round the edges, so it catches the light like a planed timber. */
export function plane(w, h, d, r = 0) {
  if (!(r > 0)) return K.box(w, h, d); r = min(r, w * 0.3, h * 0.3, d * 0.3); const e = [w / 2, h / 2, d / 2], pos = [], nor = [], idx = [], id = (a, s) => a * 8 + (s[0] > 0) * 4 + (s[1] > 0) * 2 + (s[2] > 0);
  for (let a = 0; a < 3; a++) for (let q = 0; q < 8; q++) { const s = [q & 4 ? 1 : -1, q & 2 ? 1 : -1, q & 1 ? 1 : -1]; for (let k = 0; k < 3; k++) { pos.push(s[k] * (e[k] - (k === a ? 0 : r))); nor.push(k === a ? s[k] : 0); } }
  const at = (i) => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), tri = (a, b, c) => { const A = at(a), B = at(b), C = at(c), n = B.clone().sub(A).cross(C.clone().sub(A)); if (n.dot(A.add(B).add(C)) < 0) idx.push(a, c, b); else idx.push(a, b, c); }, quad = (a, b, c, f) => { tri(a, b, c); tri(a, c, f); };
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3, S = (x, y, z) => { const s = []; s[a] = x; s[b] = y; s[c] = z; return s; }; for (const x of [-1, 1]) { quad(id(a, S(x, -1, -1)), id(a, S(x, 1, -1)), id(a, S(x, 1, 1)), id(a, S(x, -1, 1))); for (const y of [-1, 1]) quad(id(a, S(x, y, -1)), id(a, S(x, y, 1)), id(b, S(x, y, 1)), id(b, S(x, y, -1))); } }
  for (let q = 0; q < 8; q++) { const s = [q & 4 ? 1 : -1, q & 2 ? 1 : -1, q & 1 ? 1 : -1]; tri(id(0, s), id(1, s), id(2, s)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(48), 2)); g.setIndex(idx); return g;
}
/** The same geometry without the faces that look along any of these directions: they are buried in the wheel. */
export function without(g, ...dirs) { const ix = g.index.array, nn = g.attributes.normal, out = []; for (let i = 0; i < ix.length; i += 3) if (!dirs.some((d) => nn.getX(ix[i]) * d[0] + nn.getY(ix[i]) * d[1] + nn.getZ(ix[i]) * d[2] > 0.99)) out.push(ix[i], ix[i + 1], ix[i + 2]); g.setIndex(out); return g; }
/** Shapes every file here uses. */
export function shapes(m) {
  const n = (a, b) => m.n(a, b);
  const box = (x0, x1, y0, y1, z0, z1, r = 0) => plane(x1 - x0, y1 - y0, z1 - z0, r).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  /** Squared timber from a to b, w wide (along `side`) and d deep. */
  const beam = (a, b, w, d = w, side = [1, 0, 0], r = 0.35) => { const A = V(...a), B = V(...b), y = B.clone().sub(A), L = y.length(); y.normalize(); let x = V(...side); const z = x.clone().cross(y).normalize(); x = y.clone().cross(z); return plane(w, L, d, Math.min(r, w * 0.2, d * 0.2)).applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z).setPosition(A.add(B).multiplyScalar(0.5))); };
  const rodTo = (a, b, r, seg = 12, r2 = r) => { const A = V(...a), y = V(...b).sub(A), L = y.length(); return K.cyl(r, L, { r2, seg: n(seg, 6) }).applyQuaternion(K.aim([y.x / L, y.y / L, y.z / L])).translate(...a); };
  /** Flat ring about the z axis between two radii, from z0 to z1. */
  const hoop = (r0, r1, z0, z1, seg = 72) => xf(K.lathe([[r0, z0], [r1, z0], [r1, z1], [r0, z1], [r0, z0]], { seg: n(seg, 24) }), { r: [90, 0, 0] });
  const ringY = (r0, r1, y0, y1, seg = 72) => K.lathe([[r0, y0], [r1, y0], [r1, y1], [r0, y1], [r0, y0]], { seg: n(seg, 24) });
  const round = (k, fn) => range(k, (i) => fn(i / k * PI * 2, i));
  return { n, box, beam, rodTo, hoop, ringY, round };
}
export function paints() {
  const { mat } = K, cedar = K.wood({ base: '#9a7450', dark: '#64452b', light: '#b8936a', seed: 7, rings: 6 }), old = K.wood({ base: '#6a4630', dark: '#38220f', light: '#8b6243', seed: 11, rings: 7 }), roof = K.wood({ base: '#7b6753', dark: '#463729', light: '#9a8874', seed: 5, rings: 5 });
  return {
    cedar: mat.paint('#e8e0d6', { map: cedar, roughness: 0.78 }), planks: mat.paint('#ffffff', { map: cedar, roughness: 0.8, vertexColors: true }), pine: mat.paint('#f6e8d0', { map: cedar, roughness: 0.75 }), old: mat.paint('#ffffff', { map: old, roughness: 0.72 }), roof: mat.paint('#ffffff', { map: roof, roughness: 0.84, vertexColors: true }),
    timber: mat.paint('#8e3a25', { roughness: 0.52 }), green: mat.paint('#3c7560', { roughness: 0.6 }), blue: mat.paint('#2d5a84', { roughness: 0.6 }), white: mat.paint('#e6dcc4', { roughness: 0.7 }), gold: mat.gold({ roughness: 0.34, color: '#d9ab4b' }),
    floor: mat.paint('#ffffff', { roughness: 0.86, map: K.texture(K.canvas(512, 512, (g) => { const r = K.rng(9); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = 128 + 26 * r(); g.fillStyle = `rgb(${v + 8},${v},${v - 14})`; g.fillRect(i * 128, j * 128, 128, 128); g.strokeStyle = 'rgba(40,34,28,.8)'; g.lineWidth = 3; g.strokeRect(i * 128, j * 128, 128, 128); } }), { color: true }), normalMap: K.bump('rough', { strength: 1.2, repeat: [2, 2] }) }),
    stone: mat.paint('#8f887a', { roughness: 0.9, normalMap: K.bump('rough', { strength: 1.4, repeat: [2, 2] }) }), iron: mat.iron({ roughness: 0.52 }), bronze: mat.metal('#a58a4c', { roughness: 0.38, envMapIntensity: 1.1 }), dullBronze: mat.metal('#7d6a3f', { roughness: 0.5 }), black: mat.paint('#16151a', { roughness: 0.75 }), paper: mat.paint('#efe4c9', { roughness: 0.85 }),
    water: mat.paint('#86b6bf', { roughness: 0.05, transparent: true, opacity: 0.62, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, depthWrite: false }),
  };
}

/** Planks side by side in a leaning trapezoid. u runs along the wall, y up; at(u, y, out) -> point. Slightly uneven, each with its own shade. */
function planks(P, u, y, step, thick, rnd, holes = []) {
  const [u0, u1] = u, [y0, y1] = y, k = Math.round((u1(y0) - u0(y0)) / step), out = [];
  for (let i = 0; i < k; i++) {
    const f = (i + 0.02) / k, g = (i + 0.98) / k, d = 0.35 * rnd(), shade = 0.82 + 0.26 * rnd(), mid = (u0(y0) + (u1(y0) - u0(y0)) * (f + g) / 2);
    let spans = [[y0, y1]]; for (const [a, b, c, e] of holes) if (mid > a && mid < b) spans = spans.flatMap(([p, q]) => [[p, min(q, c)], [max(p, e), q]].filter(([p, q]) => q - p > 1));
    for (const [p, q] of spans) { const c = [[f, p], [g, p], [g, q], [f, q]].map(([s, yy]) => [u0(yy) + (u1(yy) - u0(yy)) * s, yy]), G = K.box(1, 1, 1), at = G.attributes.position; for (let j = 0; j < at.count; j++) { const X = at.getX(j) + 0.5, Y = at.getY(j) + 0.5, Z = at.getZ(j) + 0.5, a = c[0], b = c[1], e = c[2], h = c[3], uu = (a[0] * (1 - X) + b[0] * X) * (1 - Y) + (h[0] * (1 - X) + e[0] * X) * Y, yy = p + (q - p) * Y; at.setXYZ(j, ...P(uu, yy, Z * thick + d)); } G.computeVertexNormals(); const uv = G.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getY(j) * (q - p) / 130 + rnd.last, uv.getX(j) * 0.09 + (i * 0.137) % 1); rnd.last = rnd(); out.push(K.tint(G, () => new THREE.Color(shade, shade * 0.985, shade * 0.96))); }
  }
  return merge(...out);
}

export function buildTower(m, M, H) {
  const { n, box, beam, rodTo } = H, rnd = K.rng(21); rnd.last = 0; const B = D.body, w = B.post, G = D.ground, Pv = D.pavilion;
  const side = { front: (u, y, o) => [u, y, half(y) - 3 + o], back: (u, y, o) => [-u, y, -half(y) + 3 - o], east: (u, y, o) => [half(y) - 3 + o, y, -u], west: (u, y, o) => [-half(y) + 3 - o, y, u] };
  const lean = (s, y) => s * (half(y) - w / 2), edge = (s) => (y) => s * (half(y) - w);

  // ---------------------------------------------------------------- stone base: courses of slabs, steps before the two doors
  const slabs = []; for (const s of range(4)) for (let c = 0; c < 2; c++) for (let i = c - 1; i < 7; i++) { const L = 2 * G.half / 7, x = -G.half + L * (i + 0.5 + (c ? 0 : 0.5)) - (c ? 0 : 0); if (x + L / 2 > G.half + L * 0.6) continue; const a = max(-G.half, x - L / 2) + 0.12, b = min(G.half, x + L / 2) - 0.12; slabs.push(xf(box(a, b, c * 3.6, c * 3.6 + 3.45, G.half - 9, G.half - (c ? 0 : 0) - 0.25 * rnd(), 0.5), { r: [0, s * 90, 0] })); }
  const lip = K.mould(K.rrect(2 * G.half, 2 * G.half, 1), [[-0.6, 7.1], [0, 7.3], [0, 7.8], [-0.4, 8]], { cap: 'top' }), steps = [-1, 1].flatMap((s) => [0, 1, 2].map((i) => box(s * 67 - 14, s * 67 + 14, 0, 2.6 * (i + 1), G.half, G.half + 14 - i * 4.6, 0.4)));
  m.part('Base', { zh: '石臺基', step: 'form', tech: '石塊錯縫排列', explode: [0, -40, 0] }, mesh(K.boxUV(merge(...slabs, ...steps), 60), M.stone), mesh(K.boxUV(lip, 69.334), M.floor));

  // ---------------------------------------------------------------- the leaning frame
  const post = []; for (const sx of [-1, 1]) for (const sz of [-1, 1]) post.push(beam([lean(sx, 8), 8, lean(sz, 8)], [lean(sx, 208), 208, lean(sz, 208)], w, w, [1, 0, 0], 0.7));
  const Bk = D.back, rails = []; for (const [y, h] of [[10.5, 5], [130, 5], [150, 4], [198, 6]]) for (const s of [-1, 1]) { const a = lean(1, y) - w / 2 + 0.6; for (const f of [[[-a, y, lean(s, y)], [a, y, lean(s, y)]], [[lean(s, y), y, -a], [lean(s, y), y, a]]]) { if (y < 20 && f[0][2] === f[1][2]) { if (s < 0) rails.push(beam([-a, y, lean(s, y)], [Bk.x[0] - 3, y, lean(s, y)], h, 5, [0, 1, 0])); continue; } rails.push(beam(...f, h, 5, [0, 1, 0])); } }
  const mids = [beam([Bk.x[0] - 2.5, 8, -half(8) + 4], [Bk.x[0] - 2.5, 130, -half(130) + 4], 5, 5), beam([Bk.x[1] + 1.5, 8, -half(8) + 4], [Bk.x[1] + 1.5, 130, -half(130) + 4], 3, 5), beam([Bk.x[0], Bk.y, -half(Bk.y) + 3.5], [Bk.x[1], Bk.y, -half(Bk.y) + 3.5], 4, 5, [0, 1, 0]), ...[-1, 1].flatMap((s) => [beam([s * 50, 8, half(8) - 4], [s * 48, 130, half(130) - 4], 5.4, 5.4), beam([s * 86, 8, half(8) - 4], [s * 80, 130, half(130) - 4], 1, 3),  beam([-half(8) + 4, 8, s * 45], [-half(130) + 4, 130, s * 43], 5, 5), beam([s * 35.5, 145, half(145) - 4], [s * 35, 198, half(198) - 4], 5, 5), beam([s * 35.5, 145, -half(145) + 4], [s * 35, 198, -half(198) + 4], 5, 5), ...[-1, 1].map((t) => beam([t * (half(145) - 4), 145, s * 30], [t * (half(198) - 4), 198, s * 28], 5, 5))])];
  m.part('Frame', { zh: '臺身木架', step: 'form', tech: '側腳：柱子一律向內收', note: '下寬上窄，書上說「上狹下廣」', explode: [0, 0, 0] }, mesh(K.boxUV(merge(...post, ...rails, ...mids), 40), M.timber));
  const span = (s) => [edge(-1), edge(1)];
  const upper = [...['back', 'east', 'west'].map((s) => planks(side[s], span(s), [152, 195], 6.6, 1.6, rnd)), planks(side.front, span(), [152, 195], 6.6, 1.6, rnd, [[-34, 34, 100, 200]])];
  m.part('WallsHigh', { zh: '上層板壁', step: 'part', tech: '一塊塊木板，深淺不同', explode: [0, 0, 0] }, mesh(merge(...upper), M.planks));
  m.part('WallsLow', { zh: '下層板壁', step: 'part', tech: '一塊塊木板，深淺不同', explode: [-70, 0, -40] }, mesh(merge(planks(side.back, span(), [13, 128], 6.6, 1.6, rnd, [[-D.back.x[1], -D.back.x[0], 0, D.back.y]]), planks(side.west, span(), [13, 128], 6.6, 1.6, rnd), ...[-1, 1].map((s) => planks(side.front, s < 0 ? [edge(-1), () => -52] : [() => 52, edge(1)], [13, 128], 6.4, 1.6, rnd, [[s * 67 - 14.5, s * 67 + 14.5, 0, 72]]))), M.planks));
  // doors: two leaves each side, studs and rings
  const doors = [], studs = [], rings = []; for (const s of [-1, 1]) { const at = (x, y, o) => [s * 67 + x, y, half(y) - 3.4 + o], a = Math.atan(16 / 200); for (const q of [-1, 1]) { doors.push(beam([s * 67 + q * 7, 9, half(9) - 3], [s * 67 + q * 7, 70.5, half(70.5) - 3], 13.7, 1.6, [1, 0, 0], 0.3)); for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) studs.push(K.mat4({ p: at(q * (2.6 + j * 3), 16 + i * 11.6, 1.3), r: [90 - a * 57.3, 0, 0] })); rings.push(xf(K.torus(1.7, 0.28, { seg: n(18, 8), ring: 6 }), { p: at(q * 2.6, 39.5, 1.6) })); } doors.push(beam([s * 67 - 15.5, 8, half(8) - 2.4], [s * 67 - 15.5, 73, half(73) - 2.4], 2.4, 3), beam([s * 67 + 15.5, 8, half(8) - 2.4], [s * 67 + 15.5, 73, half(73) - 2.4], 2.4, 3), beam([s * 67 - 17, 73, half(73) - 2.4], [s * 67 + 17, 73, half(73) - 2.4], 3, 3, [0, 1, 0])); }
  m.part('Doors', { zh: '南向雙扉', step: 'part', tech: '門釘陣列', explode: [0, 0, 60] }, mesh(K.boxUV(merge(...doors), 40), M.timber), instances(xf(K.ball(0.62, n(7, 5)), { s: [1, 0.7, 1] }), M.gold, studs), mesh(merge(...rings), M.gold));

  // ---------------------------------------------------------------- brackets and the two galleries
  const arm = (L, h, d) => K.extrude([[-L / 2, h], [L / 2, h], [L / 2, h * 0.55], [L / 2 - h * 0.7, 0], [-L / 2 + h * 0.7, 0], [-L / 2, h * 0.55]], d), cup = (s) => K.lathe([[s * 0.36, 0], [s * 0.5, s * 0.3], [s * 0.5, s * 0.62]], { seg: 4, start: PI / 4 }).scale(1.3, 1, 1.3);
  const green = merge(xf(arm(15, 3, 1.9), { r: [0, 90, 0], p: [0, 2.6, 4.2] }), arm(11, 3, 1.9).translate(0, 2.6, 0), arm(11, 2.6, 1.7).translate(0, 7, 8.6)), blue = merge(cup(4.4).translate(0, 0, 0), ...[[-4.4, 5.6, 0], [4.4, 5.6, 0], [0, 5.6, 0], [0, 5.6, 8.6], [-4.4, 9.5, 8.6], [4.4, 9.5, 8.6], [0, 9.5, 8.6]].map((p) => cup(2.5).translate(...p)));
  const sets = []; for (const [y, k] of [[D.mid, 7], [D.deck, 7]]) for (let s = 0; s < 4; s++) for (let i = 0; i < k; i++) { const h = half(y - 9) - 1.6, x = -h + 3 + (2 * h - 6) * i / (k - 1); if (s === 0 && y === D.mid && Math.abs(x) < 47) { /* above the pavilion the row goes on */ } sets.push(new THREE.Matrix4().makeRotationY(s * PI / 2).multiply(new THREE.Matrix4().makeTranslation(x, y - 15.2, h))); }
  m.part('Brackets', { zh: '斗栱', step: 'detail', tech: '一朵做好，陣列 56 朵', explode: [0, 14, 0] }, instances(green, M.green, sets), instances(blue, M.blue, sets), instances(K.box(9.6, 0.5, 2, 0).translate(0, 10.1, 8.6), M.white, sets));
  const gallery = (y, out, rail, hole) => {
    const h = half(y) + out, wood = [], red = [], L = 2 * h / 26; for (let i = 0; i < 26; i++) for (const [a, b] of hole) { const x = -h + L * (i + 0.5); wood.push(box(x - L / 2 + 0.06, x + L / 2 - 0.06, y - 1.2, y, a < -900 ? -h : a, b > 900 ? h : b)); }
    const edgeB = [0, 1, 2, 3].map((s) => xf(box(-h, h, y - 4, y - 1.1, h - 3, h + 0.01, 0.4), { r: [0, s * 90, 0] })), k = 8, posts = [], q = h - 1.6;
    for (let s = 0; s < 4; s++) { for (let i = 0; i < k; i++) posts.push(new THREE.Matrix4().makeRotationY(s * PI / 2).multiply(new THREE.Matrix4().makeTranslation(-q + 2 * q * i / k, y, q))); red.push(...[[rail, 1.5], [5.4, 1], [1, 1]].map(([v, t]) => xf(box(-q, q, y + v - t / 2, y + v + t / 2, q - t / 2, q + t / 2, 0.2), { r: [0, s * 90, 0] }))); }
    const cell = 2 * q / k, lattice = []; for (let s = 0; s < 4; s++) for (let i = 0; i < k; i++) lattice.push(new THREE.Matrix4().makeRotationY(s * PI / 2).multiply(new THREE.Matrix4().makeTranslation(-q + cell * (i + 0.5), y + 3.2, q)));
    const bar = (x0, y0, x1, y1) => beam([x0, y0, 0], [x1, y1, 0], 0.45, 0.45, [0, 0, 1], 0), c = cell / 2 - 0.8, swastika = merge(...[[-c, 0, c, 0], [-c * 0.5, -1.7, -c * 0.5, 0], [c * 0.5, 0, c * 0.5, 1.7], [0, -1.7, 0, 1.7]].map((a) => bar(...a)));
    return { wood: K.boxUV(merge(...wood), 50), dark: K.boxUV(merge(...edgeB), 50), red: merge(...red), posts, lattice, swastika };
  };
  const postG = merge(box(-0.85, 0.85, 0, 12.6, -0.85, 0.85, 0.2), K.lathe([[0, 12.4], [0.7, 12.4], [1.15, 13.4], [0.9, 14.4], [0, 15.2]], { seg: n(7, 5) }));
  for (const [name, zh, y, o, rail, hole] of [['Balcony', '平坐與欄杆', D.mid, D.balcony.out, D.balcony.rail, [[-999, 15], [76, 999]]], ['Platform', '臺面', D.deck, D.platform.out, D.platform.rail, [[-999, 999]]]]) { const g = gallery(y, o, rail, hole); m.part(name, { zh, step: 'part', tech: '木板、望柱、鉤闌', explode: [0, y > 200 ? 30 : 16, 0] }, mesh(g.wood, M.cedar), mesh(g.dark, M.old), mesh(g.red, M.timber), instances(postG, M.timber, g.posts), instances(g.swastika, M.green, g.lattice)); }
  // floor boards beside the globe's chest, so that nothing falls through to the wheels
  const chest = D.globe.box + 1; m.parts.at(-2).inner.add(mesh(K.boxUV(merge(...[-1, 1].map((s) => box(min(s * chest, s * (half(D.mid) - 1)), max(s * chest, s * (half(D.mid) - 1)), D.mid - 1.2, D.mid, 15, 76)), ...range(7, (i) => box(-half(141) + 5, half(141) - 5, 139.6, 143.7, -78 + i * 14.5, -75 + i * 14.5))), 50), M.old));

  pavilion(m, M, H, Pv);
  const house = sphereHouse(m, M, H, rnd), boards = eastBoards(m, M, side, edge, rnd);
  return { ...house, boards };
}

// ---------------------------------------------------------------- 木閣五層: doors are real openings, the jacks stand behind them
export const DOORS = [[[0, 3.4, 13]], [[0, 7.4, 14.6]], [[0, 3.2, 8.6, 8.8]], [[0, 6, 14.6]], [[28, 7, 16.4], [0, 7, 16.4], [-28, 7, 16.4]]];          // from the lowest storey (the fifth) up to the first; [x, half width, height, lifted by]
function pavilion(m, M, H, P) {
  const { n, box, beam } = H, red = [], green = [], blue = [], gold = [], tex = K.texture(K.canvas(1024, 224, (g, w, h) => {
    g.fillStyle = '#d8c28e'; g.fillRect(0, 0, w, h); g.fillStyle = '#a53d28'; g.fillRect(12, 12, w - 24, h - 24); g.strokeStyle = '#d9b25a'; g.lineWidth = 3; g.strokeRect(22, 22, w - 44, h - 44);
    for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) { const x = 62 + i * 60, y = 56 + j * 56; g.save(); g.translate(x, y); g.rotate((i + j) % 2 * 0.785); for (let k = 0; k < 8; k++) { g.rotate(PI / 4); g.fillStyle = k % 2 ? '#e2c273' : '#3f7a63'; g.beginPath(); g.ellipse(0, -12, 5, 9, 0, 0, 7); g.fill(); } g.fillStyle = '#e9d9a8'; g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill(); g.restore(); }
  }), { color: true, repeat: [1, 1] }), front = K.mat.paint('#ffffff', { map: tex, roughness: 0.62 }), panels = [];
  for (let i = 0; i < P.count; i++) {
    const y = P.y + P.storey * i, holes = DOORS[i].map(([x, w, h, up = 0]) => { const b = y + 1.1 + up; return [[x - w, b], [x + w, b], ...range(11, (k) => [x + w * cos(PI * k / 10), b + h - w * 0.5 + w * 0.5 * sin(PI * k / 10)])]; });
    const g = K.extrude([[-P.x, y], [P.x, y], [P.x, y + 19.6], [-P.x, y + 19.6]], 1, { holes }).translate(0, 0, P.z - 2), p = g.attributes.position, uv = g.attributes.uv; for (let k = 0; k < p.count; k++) uv.setXY(k, (p.getX(k) + P.x) / (2 * P.x), (p.getY(k) - y) / 19.6); panels.push(g);
    for (const o of holes) gold.push(K.sweep([o[0], ...o.slice(2).reverse(), o[1]].map(([a, b]) => [a, b, P.z - 1.4]), { r: 0.42, ring: 6, raw: true })); if (DOORS[i][0][3]) red.push(box(-5, 5, y + DOORS[i][0][3] - 0.2, y + DOORS[i][0][3] + 0.8, P.z - 2.2, P.z - 0.4, 0.2));
    red.push(box(-P.x - 3, P.x + 3, y - 1, y + 0.9, P.z - 9, P.z + 3.4, 0.3)); for (const x of [-P.x, -14.6, 14.6, P.x]) red.push(box(x - 1.3, x + 1.3, y, y + 20, P.z - 2.4, P.z + 0.6, 0.35));
    red.push(...[4.6, 2.4].map((v) => box(-P.x - 2, P.x + 2, y + v - 0.3, y + v + 0.3, P.z + 2.4, P.z + 3, 0.1)), ...range(25, (k) => box(-P.x - 2 + k * (2 * P.x + 4) / 24 - 0.25, -P.x - 2 + k * (2 * P.x + 4) / 24 + 0.25, y + 0.8, y + 4.6, P.z + 2.45, P.z + 2.95)));
    blue.push(box(-P.x - 2, P.x + 2, y + 17.4, y + 19.8, P.z - 1.2, P.z + 1, 0.2)); for (let k = 0; k < 13; k++) { const x = -P.x + 2 + k * (2 * P.x - 4) / 12; gold.push(box(x - 1.3, x + 1.3, y + 18, y + 19.2, P.z + 0.9, P.z + 1.25, 0.1)); }
    const prof = [[P.z - 2, y + 22.4], [P.z + 2.4, y + 21.3], [P.z + 7, y + 20.4], [P.z + 7, y + 19.8], [P.z + 2, y + 20.4], [P.z - 2, y + 21]]; green.push(xf(K.extrude(prof, 2 * P.x + 9), { r: [0, -90, 0] }).scale(-1, 1, 1)); for (let k = 0; k < 38; k++) { const x = -P.x - 4 + k * (2 * P.x + 8) / 37; green.push(K.sweep([[x, y + 22.5, P.z - 2], [x, y + 21.4, P.z + 2.4], [x, y + 20.5, P.z + 7.1]], { r: 0.5, ring: 4, raw: true })); }
  }
  const top = P.y + P.storey * P.count, fix = (g) => { const v = g.index.array; let vol = 0; const p = g.attributes.position, a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0); for (let i = 0; i < v.length; i += 3) { a.fromBufferAttribute(p, v[i]); b.fromBufferAttribute(p, v[i + 1]); c.fromBufferAttribute(p, v[i + 2]); vol += a.dot(b.cross(c)); } if (vol < 0) for (let i = 0; i < v.length; i += 3) [v[i + 1], v[i + 2]] = [v[i + 2], v[i + 1]]; return g; };
  red.push(box(-P.x - 3, P.x + 3, top - 0.4, top + 3, P.z - 5, P.z + 1.4, 0.4), ...[-1, 1].map((s) => box(s * (P.x + 1.6) - 1.6, s * (P.x + 1.6) + 1.6, 8, top + 2, P.z - 7, P.z + 0.4, 0.4)), box(-P.x, P.x, 8, P.y - 0.8, P.z - 6, P.z + 1, 0.3));
  m.part('Pavilion', { zh: '五層木閣', step: 'form', tech: '真的門洞，擠出＋彩畫貼圖', explode: [0, 0, 74] }, mesh(merge(...panels), front), mesh(merge(...red), M.timber), mesh(merge(...green.map((g) => (g.index.count < 80 ? fix(g) : g))), M.green), mesh(merge(...blue), M.blue), mesh(merge(...gold), M.gold));
}

// ---------------------------------------------------------------- 脫摘板屋
function sphereHouse(m, M, H, rnd) {
  const { n, box, beam } = H, S = D.house, R = D.roof, red = [], green = [], gold = [];
  for (const [x, z] of [-S.x, -22, 22, S.x].flatMap((a) => [-S.z, -22, 22, S.z].map((b) => [a, b])).filter(([a, b]) => Math.max(Math.abs(a), Math.abs(b)) === S.x)) red.push(K.lathe([[0, 208], [3.6, 208], [3.6, 209.4], [2.9, 210.4], [2.8, 260], [2.6, 312], [0, 312]], { seg: n(16, 8) }).translate(x, 0, z));
  for (const s of [-1, 1]) { green.push(box(-S.x - 3, S.x + 3, 311, 316.4, s * S.z - 1.8, s * S.z + 1.8, 0.4), box(s * S.x - 1.8, s * S.x + 1.8, 311, 316.4, -S.z - 3, S.z + 3, 0.4)); red.push(box(-S.x - 5, S.x + 5, 316.4, 319.6, s * S.z - 2.4, s * S.z + 2.4, 0.4)); for (let k = 0; k < 9; k++) gold.push(box(-52 + k * 13 - 3.4, -52 + k * 13 + 3.4, 312.4, 315, s * S.z + s * 1.7 - 0.3, s * S.z + s * 1.7 + 0.3, 0.2)); }
  // gable frames, purlins and rafters stay when the boards come off
  for (const x of [-S.x, -22, 22, S.x]) { red.push(box(x - 2, x + 2, 316, 320, -S.z - 4, S.z + 4, 0.5)); red.push(beam([x, 320, 0], [x, R.ridge - 4, 0], 3.4, 3.4)); for (const s of [-1, 1]) red.push(beam([x, 320, s * 36], [x, roofY(36) - 4.4, s * 36], 3, 3), beam([x, roofY(36) - 5, s * 37], [x, R.ridge - 6, 0], 2.4, 2.6)); }
  const purlin = (y, z, r) => xf(K.cyl(r, 2 * R.x - 4, { seg: n(12, 6) }), { r: [0, 0, 90], p: [R.x - 2, y, z] }); for (const [z, r] of [[0, 2], [36, 1.7], [-36, 1.7], [S.z, 1.7], [-S.z, 1.7]]) red.push(purlin(roofY(z) - 1.5 - r, z, r));
  const raft = []; for (const s of [-1, 1]) for (let i = 0; i < 15; i++) { const x = -R.x + 5 + i * (2 * R.x - 10) / 14; raft.push(K.sweep(range(6, (k) => { const z = s * (2 + (R.z - 4) * k / 5); return [x, roofY(z) - 0.8, z]; }), { r: 0.75, ring: 5, seg: n(6, 4) })); }
  m.part('House', { zh: '渾儀屋架', step: 'form', tech: '柱、額、槫、椽', explode: [0, 52, 0] }, mesh(merge(...red), M.timber), mesh(merge(...green), M.green), mesh(merge(...gold), M.gold), mesh(merge(...raft), M.old));
  const w = 2 * R.x / 5, panels = [], outer = m.part('Roof', { zh: '脫摘屋板', step: 'part', tech: '十塊曲面板，各自拆下', note: '書上叫「脫摘板屋」：觀測時把屋頂拆開', explode: [0, 92, 0] });
  for (const s of [1, -1]) for (let i = 0; i < 5; i++) {
    const x0 = -w / 2, slab = [], g = K.group(), k = 5, zc = s * R.z / 2, yc = roofY(zc);
    for (let j = 0; j < k; j++) { const a = x0 + w * j / k + 0.12, b = x0 + w * (j + 1) / k - 0.12, sh = 0.8 + 0.3 * rnd(), up = 0.25 * rnd(); slab.push(K.tint(K.surface((u, v) => { const c = v * 4 % 4, e = floor(c), f = c - e, z = s * (0.6 + (R.z - 0.6) * u), P = [[a, 0], [b, 0], [b, R.thick], [a, R.thick]], p = P[e], q = P[(e + 1) % 4], xx = p[0] + (q[0] - p[0]) * f, yy = p[1] + (q[1] - p[1]) * f; return [xx, roofY(z) + yy + up * (yy > 0 ? 1 : 0) - yc, z - zc]; }, n(10, 5), 4, { flip: s > 0 }), () => new THREE.Color(sh, sh * 0.98, sh * 0.95))); if (j) slab.push(K.sweep(range(6, (q) => { const z = s * (0.8 + (R.z - 1) * q / 5); return [a - 0.12, roofY(z) + R.thick + 0.3 - yc, z - zc]; }), { r: 0.55, ring: 5, seg: n(7, 4) })); }
    g.add(mesh(K.soften(merge(...slab), 40), M.roof)); g.position.set(-R.x + w * (i + 0.5), yc, zc); g.name = `Roof${s > 0 ? 'S' : 'N'}${i}`; outer.add(g); panels.push({ g, s, i, home: g.position.clone() });
  }
  const ridge = K.group(mesh(merge(xf(K.cyl(2, 2 * R.x - 2, { seg: n(14, 8), bevel: 0.4 }), { r: [0, 0, 90], p: [R.x - 1, 0, 0] }), ...[-1, 1].map((s) => K.sweep([[s * (R.x - 6), 0.5, 0], [s * (R.x - 1), 1.8, 0], [s * (R.x - 0.5), 2.2, 0]], { r: (t) => 2.2 - 1.4 * t, ring: 8 }))), M.old)); ridge.position.y = R.ridge + 0.5; ridge.name = 'Ridge'; outer.add(ridge);
  return { panels, ridge };
}

// ---------------------------------------------------------------- the five boards of the east wall
const LEAN = D.boards.lean * PI / 180;
function eastBoards(m, M, side, edge, rnd) {
  const y = [13, 128], outer = m.part('Boards', { zh: '東側牆板', step: 'part', tech: '五塊，可裝可拆', note: '拆下來靠在西牆外', explode: [40, 0, -60] }), list = [], tilt = Math.atan((D.body.half[0] - D.body.half[1]) / 200);
  for (let i = 0; i < 5; i++) {
    const L = edge(-1), R = edge(1), c = (L(y[0]) + (R(y[0]) - L(y[0])) * (i + 0.5) / 5), h = 1 / cos(tilt), P = (u, yy, o) => [u - c, (yy - y[0]) * h, o], g = K.group(mesh(merge(planks(P, [(v) => L(v) + (R(v) - L(v)) * i / 5 + 0.15, (v) => L(v) + (R(v) - L(v)) * (i + 1) / 5 - 0.15], y, 6.6, 1.6, rnd)), M.planks));
    const bars = [28, 98].map((v) => plane(28.5, 3, 1.1, 0.2).translate(((L(v + 13) + (R(v + 13) - L(v + 13)) * (i + 0.5) / 5) - c), v, -0.6)); g.add(mesh(K.boxUV(merge(...bars), 40), M.old)); g.name = `Board${i}`; outer.add(g);
    // on the wall: +u runs north, i.e. local x -> -z, local z -> east, leaning inwards
    const on = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, -1), V(-sin(tilt), cos(tilt), 0), V(cos(tilt), sin(tilt), 0))), off = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(sin(LEAN), cos(LEAN), 0), V(-cos(LEAN), sin(LEAN), 0)));
    list.push({ g, i, on: { p: V(half(y[0]) - 3, y[0], -c), q: on }, off: { p: V(-101.6, 8.2, 66 - i * 33), q: off } }); g.position.copy(list[i].off.p); g.quaternion.copy(off);
  }
  return list;
}
