// The plant as geometry: bark, shoot, leaves, flowers with everything in them, moss and the turned base.
import * as K from '../../kit/index.js';
import { D } from './size.js';
import * as P from './plant.js';
import { flip } from './plumage.js';
const { ground, dune, BASE } = P, { THREE, lerp, clamp, smooth, TAU, RAD } = K, { sin, cos, PI, abs, max, min, hypot, sqrt } = Math, F = D.flower;
const col = (h) => new THREE.Color(h), blend = (...s) => (x) => { let i = 0; while (i < s.length - 2 && x > s[i + 1][0]) i++; return s[i][1].clone().lerp(s[i + 1][1], clamp((x - s[i][0]) / (s[i + 1][0] - s[i][0]))); }, ramp = (...s) => blend(...s.map(([x, h]) => [x, col(h)]));

export function paints() {
  const n = K.noise(31), tex = (...a) => K.texture(K.normals(...a)), leafy = (u, v) => { const x = abs(u - 0.5) * 2, mid = Math.exp(-((x / 0.035) ** 2)), k = v * 7 - x * 2.1, side = Math.exp(-(((k - Math.round(k)) / 0.09) ** 2)) * smooth(1, 0.75, x) * smooth(0, 0.06, x); return { mid, side, k }; };
  const leafMap = K.texture(K.pixels(256, 512, (u, v) => { const q = leafy(u, v), a = [0.16, 0.34, 0.11], b = [0.27, 0.47, 0.16], c = [0.58, 0.68, 0.34], t = clamp(0.5 + 0.55 * n(u * 5, v * 9)), g = a.map((x, i) => lerp(x, b[i], t)); return g.map((x, i) => lerp(x, c[i], clamp(q.mid * 0.85 + q.side * 0.4))); }), { color: true });
  const leafN = tex(256, 512, (u, v) => { const q = leafy(u, v), k = q.k - Math.floor(q.k); return 0.55 * sin(PI * k) + 0.9 * q.mid * -0.6 + 0.16 * n(u * 30, v * 60); }, 1.6);
  const vein = tex(512, 512, (u, v) => { const k = u * 8; return 0.5 + 0.35 * (1 - Math.exp(-(((k - Math.round(k)) / 0.1) ** 2))) + 0.25 * n(u * 40, v * 12) + 0.1 * n(u * 90, v * 90); }, 1.1);
  const bark = tex(1024, 256, (u, v) => { const r = n(v * 9 + 0.3 * n(u * 22, v * 3), u * 12, 4); return 0.5 + 0.5 * (1 - abs(r)) ** 3 + 0.22 * n(v * 44, u * 80); }, 3.2), barkC = K.texture(K.pixels(1024, 256, (u, v) => { const r = (1 - abs(n(v * 9 + 0.3 * n(u * 22, v * 3), u * 12, 4))) ** 3, m = smooth(0.35, 0.75, n(u * 18, v * 5, 9)), a = [0.29, 0.22, 0.17], b = [0.58, 0.49, 0.40], g = a.map((x, i) => lerp(x, b[i], r * 0.8 + 0.2 * n(v * 50, u * 70))); return g.map((x, i) => lerp(x, [0.52, 0.56, 0.42][i], m * 0.45)); }), { color: true });
  const soft = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.55, ...o });
  return {
    petal: soft({ vertexColors: true, normalMap: vein, normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.46, sheen: 0.5, sheenRoughness: 0.4, sheenColor: col('#ff9a5a'), side: THREE.DoubleSide }),
    calyx: soft({ vertexColors: true, normalMap: vein, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.4, side: THREE.DoubleSide }), leaf: soft({ map: leafMap, normalMap: leafN, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.44, clearcoat: 0.25, clearcoatRoughness: 0.45, side: THREE.DoubleSide }),
    stem: soft({ vertexColors: true, roughness: 0.6 }), bark: K.mat.paint('#ffffff', { map: barkC, normalMap: bark, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.92 }), pollen: K.mat.paint('#e9b93e', { roughness: 0.9 }), thread: K.mat.paint('#f2dda0', { roughness: 0.5 }), stigma: K.mat.paint('#cfe08a', { roughness: 0.4 }),
    nectar: K.mat.pane('#ffd98a', { opacity: 0.55, roughness: 0.02 }), moss: K.mat.paint('#ffffff', { vertexColors: true, roughness: 1 }), walnut: K.mat.lacquer('#ffffff', { map: K.wood({ base: '#5e3a24', dark: '#331c10', light: '#85583a', seed: 14, rings: 6 }), roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.22 }), stone: K.mat.paint('#ffffff', { vertexColors: true, roughness: 0.8, normalMap: K.bump('rough', { strength: 0.6 }) }),
  };
}

const OUT = ramp([0, '#c98a2a'], [0.14, '#e08a2c'], [0.4, '#e4632a'], [0.7, '#dd4a22'], [0.86, '#d2311a'], [1, '#c0240f']), IN = ramp([0, '#f3cf74'], [0.35, '#f0ae4c'], [0.62, '#ec8a34'], [0.74, '#df5222'], [0.88, '#d9381a'], [1, '#c9290f']), WINE = col('#a5200e'), tone = K.noise(41);
/** The corolla between two angles: outside, rim and inside in one sheet, cut edges closed. */
export function corolla(q, a0, a1, nu, nv) {
  const T = 0.32, uOf = (i) => (i <= nu ? (i / nu) ** 0.9 : ((2 * nu + 1 - i) / nu) ** 0.9), pt = (i, j) => q.put(P.corolla(uOf(i), lerp(a0, a1, j / nv), i <= nu ? 0 : -T)), rows = K.range(2 * nu + 2, (i) => K.range(nv + 1, (j) => pt(i, j)));
  const g = K.grid(rows, { uv: (u, v) => [lerp(a0, a1, v) / TAU * 5, uOf(Math.round(u * (2 * nu + 1))) * 2.5] }); const parts = [g]; if (a1 - a0 < TAU - 1e-6) for (const j of [0, nv]) parts.push(K.grid([rows.slice(0, nu + 1).map((r) => r[j]), K.range(nu + 1, (i) => rows[2 * nu + 1 - i][j])], { flip: j === 0 }));
  const whole = K.merge(...parts), c = new Float32Array(whole.attributes.position.count * 3); let k = 0;
  for (let i = 0; i < 2 * nu + 2; i++) for (let j = 0; j <= nv; j++) { const u = uOf(i), a = lerp(a0, a1, j / nv), inn = i > nu, h = (inn ? IN : OUT)(u + 0.05 * tone(a * 2, u * 4)), w = a / TAU * 20, stripe = Math.exp(-(((w - Math.round(w)) / 0.13) ** 2)); h.lerp(WINE, inn ? stripe * smooth(0.25, 0.6, u) * smooth(0.95, 0.72, u) * 0.75 * (0.7 + 0.3 * cos(a + PI)) : stripe * 0.16 * u); h.toArray(c, k++ * 3); }
  for (; k < whole.attributes.position.count; k++) col('#ef9a4a').toArray(c, k * 3);
  whole.setAttribute('color', new THREE.BufferAttribute(c, 3)); return whole;
}
export function calyx(q, nu, nv, a0 = 0, a1 = TAU) { const uOf = (i) => (i <= nu ? i / nu : (2 * nu + 1 - i) / nu), g = K.grid(K.range(2 * nu + 2, (i) => K.range(nv + 1, (j) => q.put(P.calyx(uOf(i), lerp(a0, a1, j / nv), i <= nu ? 0 : -0.45)))), {}), G = ramp([0, '#7d7a34'], [0.5, '#9a7434'], [1, '#b0552c']); return K.tint(g, (_, __, [u]) => G(u < 0.5 ? u * 2 : 2 - 2 * u)); }
/** Two long and two short stamens along the upper wall, and the pistil between them. */
export function stamens(q, n = 1) {
  const thread = [], pollen = [], stigma = [], line = (y1, a, k) => K.range(9, (i) => { const y = lerp(4, y1, i / 8), r = (P.wall(y) - 0.5) * lerp(0.75, k, smooth(0, 0.5, i / 8)); return [r * sin(a), y, r * cos(a)]; });
  for (const [y, a, k] of [[50, 0.34, 0.8], [50, -0.34, 0.8], [43, 0.85, 0.82], [43, -0.85, 0.82]]) { const p = line(y, a, k), e = p.at(-1); thread.push(K.sweep(p.map(q.put), { r: (u) => 0.36 - 0.14 * u, ring: 6, seg: 20 })); for (const s of [1, -1]) pollen.push(K.sweep([[e[0], e[1] - 0.2, e[2]], [e[0] + s * 1.0, e[1] - 0.5, e[2] + 0.1], [e[0] + s * 2.0, e[1] - 1.6, e[2]]].map(q.put), { r: (u) => 0.42 * sqrt(max(0.05, sin(PI * clamp(u * 0.96 + 0.02)))), ring: 7, seg: 12 })); }
  const p = line(54, 0.02, 0.84), e = p.at(-1); thread.push(K.sweep(p.map(q.put), { r: 0.28, ring: 6, seg: 20 })); for (const s of [1, -1]) stigma.push(K.sweep([e, [e[0], e[1] + 1.2, e[2] + s * 0.7], [e[0], e[1] + 2.4, e[2] + s * 1.1]].map(q.put), { r: (u) => 0.3 + 0.45 * sin(PI * u * 0.9), ring: 7, seg: 10 }));
  return { thread: K.merge(...thread), pollen: K.merge(...pollen), stigma: K.merge(...stigma) };
}
export function nectar(q) { const y1 = F.nectar, R = (y) => P.wall(y) - 0.42; const g = K.surface((u, v) => { const a = TAU * v; if (u < 0.62) { const y = 0.6 + (y1 - 0.6) * u / 0.62, r = R(y) * min(1, u * 7); return q.put([r * sin(a), y, r * cos(a)]); } const k = 1 - (u - 0.62) / 0.38, r = R(y1) * k; return q.put([r * sin(a), y1 - 0.5 * (1 - k * k), r * cos(a)]); }, 22, 20, { closeV: true }); return K.orient(g); }
export function bud(q, n) { const G = ramp([0, '#c98a2a'], [0.3, '#dd6c2a'], [0.75, '#d6401e'], [1, '#b9280f']), g = K.surface((u, v) => q.put(P.bud(u, TAU * v)), n(22, 10), n(20, 10), { closeV: true }); K.orient(g); return K.tint(g, (_, __, [u]) => G(u)); }
export function stalkGeo(p, i) { return K.tint(K.sweep(K.range(9, (k) => p.at(k / 8)), { r: (u) => p.r(u), ring: 9, seg: 18 }), () => col('#8f8240')); }

export function leaves(nu, nv) {
  const blades = [], stalks = []; for (const l of P.LEAVES) { stalks.push(K.tint(K.sweep(K.range(10, (i) => l.mid.at(i / 9)), { r: (u) => l.mid.r(u) * (1 + 0.8 * Math.exp(-u * 24)), ring: 7, seg: 22 }), () => col('#7f8f3e')));
    for (const q of l.lets) { const g = K.grid(K.range(nu + 1, (i) => K.range(nv + 1, (j) => P.leafAt(q, i / nu, j / nv * 2 - 1))), { uv: (u, v) => [v, u] }), nn = g.attributes.normal, m = nn.count >> 1; if (nn.getX(m) * q.n[0] + nn.getY(m) * q.n[1] + nn.getZ(m) * q.n[2] < 0) flip(g); blades.push(g); stalks.push(K.tint(K.sweep(K.range(6, (i) => { const p = P.leafAt(q, lerp(-0.04, 0.8, i / 5), 0, -0.16); return p; }), { r: (u) => lerp(0.34, 0.08, u), ring: 5, seg: 10 }), () => col('#93a552'))); } }
  return { blades: K.merge(...blades), stalks: K.merge(...stalks) };
}
export function wood(n) {
  const no = K.noise(7), rough = (g, k) => K.warp(g, ([x, y, z], [a, b, c]) => { const d = k * (0.5 * no(x * 0.16, y * 0.09, z * 0.16) + 0.22 * no(x * 0.5, y * 0.24, z * 0.5)); return [x + a * d, y + b * d, z + c * d]; });
  const main = rough(K.sweep(K.range(15, (i) => P.branch.at(i / 14)), { r: (u) => P.branch.r(u) * (1 + 0.5 * Math.exp(-u * 16)), ring: n(26, 12), seg: n(70, 24) }), 1.5), side = rough(K.sweep(K.range(19, (i) => P.twig.at(i / 18)), { r: (u) => P.twig.r(u), ring: n(16, 8), seg: n(80, 26) }), 0.55);
  const knots = [[0.47, 0.6, 1], [0.7, 2.4, 0.8], [0.33, 4.4, 1]].map(([u, a, s], i) => { const q = P.twig.at(u), d = P.twig.dir(u), b = P.unit(P.cross(d, [sin(a), cos(a), 0.3])); return K.sweep([q, P.add(q, b, 2.6 * s), P.add(P.add(q, b, 4.6 * s), d, 1.2)], { r: (t) => (0.95 - 0.35 * t) * s * P.twig.r(u) * 0.5, ring: 9, seg: 10 }); });
  return K.merge(main, side, ...knots);
}
export function shoot(n) {
  const G = ramp([0, '#7a6440'], [0.45, '#8a7a3e'], [1, '#7f9440']), parts = [K.tint(K.sweep(K.range(41, (i) => P.vine.at(i / 40)), { r: (u) => P.vine.r(u), ring: n(10, 6), seg: n(150, 60) }), (_, __, [u]) => G(u))], R = K.rng(8);
  for (let u = 0.06; u < 0.86; u += 0.012) { const p = P.vine.at(u); let best = 0, d = 1e9; for (let k = 0; k <= 60; k++) { const q = P.branch.at(k / 60), e = hypot(...P.sub(p, q)); if (e < d) { d = e; best = k / 60; } } const c = P.branch.at(best), inn = P.unit(P.sub(c, p)), along = P.vine.dir(u), sideways = P.cross(inn, along); for (const s of [1, -1]) if (R() < 0.7) { const q = P.add(P.add(p, sideways, s * (1.5 + R())), inn, 1.5 + 0.5 * R()); parts.push(K.tint(K.sweep([p, P.add(p, sideways, s * 1.2), q], { r: (t) => 0.24 - 0.16 * t, ring: 4, seg: 5 }), () => col('#6d5a3c'))); } }   // clinging rootlets
  return K.merge(...parts);
}
export const base = (n) => K.xf(K.lathe([[0, 0], ...BASE, [0, D.base.h - 0.8]], { seg: n(96, 40) }), { p: [D.base.at[0], 0, D.base.at[1]] });
export function moss(n) {
  const [bx, bz] = D.base.at, R = D.base.r - 5, G = ramp([0, '#39481a'], [0.5, '#5c7426'], [1, '#93a63c']), g = K.surface((u, v) => { const r = R * u, a = TAU * v, x = bx + r * cos(a), z = bz + r * sin(a), b = u < 0.99 ? 0.5 * dune(x * 0.5, z * 0.5, 4) + 0.3 * dune(x * 1.1, z * 1.1, 9) : 0; return [x, ground(x, z) + b * smooth(0, 0.1, 1 - u), z]; }, n(34, 14), n(90, 36), { closeV: true }); if (g.attributes.normal.getY(g.attributes.normal.count >> 1) < 0) flip(g);
  return K.tint(g, ([x, y, z]) => G(clamp(0.45 + 0.6 * dune(x * 0.5, z * 0.5, 4) + 0.25 * dune(x * 0.12, z * 0.12))));
}
/** Tufts, a few pebbles and where they stand. */
export function litter(count) {
  const R = K.rng(4), [bx, bz] = D.base.at, tufts = [], stones = [], G = ramp([0, '#4a5e1e'], [0.6, '#7d9430'], [1, '#b6c257']); while (tufts.length < count) { const r = sqrt(R()) * (D.base.r - 6.5), a = TAU * R(), x = bx + r * cos(a), z = bz + r * sin(a); if (hypot(x + 32, z) < 9.4) continue; const k = 0.6 + R() * 0.9; if (dune(x * 0.12, z * 0.12) < -0.35 && R() < 0.8) continue; tufts.push({ m: K.mat4({ p: [x, ground(x, z) - 0.3, z], y: [(R() - 0.5) * 0.9, 1, (R() - 0.5) * 0.9], s: [k, k * (0.8 + 0.7 * R()), k] }), color: G(R()) }); }
  const ball = (s, seed) => { const no = K.noise(seed); return K.warp(K.ball(1, 14), ([x, y, z]) => { const k = 1 + 0.22 * no(x * 1.3, y * 1.3, z * 1.3); return [x * k * s, y * k * s * 0.62, z * k * s]; }); };
  for (const [x, z, s, c] of [[-2, 24, 4.6, '#8f8a80'], [4.5, 20.5, 2.6, '#a59d8c'], [-58, 22, 3.4, '#77756f'], [-9, 29, 1.8, '#b3a995'], [-5, -32, 5.2, '#837d74']]) stones.push(K.tint(K.xf(ball(s, 60 + s), { p: [x, ground(x, z) + s * 0.25, z], r: [0, s * 40, 0] }), ([, , ], nn) => col(c).multiplyScalar(0.85 + 0.2 * nn[1])));
  const blade = K.merge(...[0, 1, 2].map((i) => K.xf(new THREE.ConeGeometry(0.24, 2.1, 3, 1, true), { r: [14, i * 120, 0], p: [0.3 * sin(i * 2.1), 0.95, 0.3 * cos(i * 2.1)] }))); return { blade, tufts, stones: K.merge(...stones) };
}
export const fallen = () => P.FALLEN;
export { col, ramp };
