// Small carved and cut-porcelain work: petals, flowers, scrolls, stone lions, the moulding runner used by roof and walls.
import * as K from '../../kit/index.js';
const { THREE, lerp, range, TAU, sdf } = K;

/** Skins a list of stations (each a list of points round one cross-section), closes the ends, keeps the arrises crisp. */
export function run(stations, { crease = 30, caps = true } = {}) {
  const g = K.merge(K.grid(stations, { closeV: true }), ...(caps ? [K.fan(stations[0]), K.fan(stations[stations.length - 1], true)] : []));
  // the two caps wind opposite ways round, whichever way the ring runs: fix the whole body, then rebuild the normals from the faces
  const g2 = K.orient(g); return K.soften(g2, crease);
}
/** Smooth subtraction for distance fields (kit's sdf.cut with a radius returns the smaller of the two instead of the larger). */
export const carveOut = (a, b, k) => (p) => { const x = a(p), y = -b(p), h = K.clamp(0.5 + 0.5 * (x - y) / k); return lerp(y, x, h) + k * h * (1 - h); };
/** A porcelain petal: 1 long from the origin along +y, cupped towards +z. */
export function petalGeo(rows = 3, cols = 3) {
  return K.surface((u, v) => { const x = v * 2 - 1, w = 0.46 * Math.sin(Math.PI * (0.14 + 0.72 * u)) ** 0.7; return [-x * w, u - 0.06 * x * x * u, 0.2 * x * x * (1 - u * 0.4) + 0.2 * u * u]; }, rows, cols);
}
/** Collects porcelain flowers and leaves, then makes one instanced mesh of each kind. */
export class Porcelain {
  constructor(seed = 5) { this.petals = []; this.buds = []; this.stems = []; this.r = K.rng(seed); }
  petal(M, x, y, z, turn, tilt, size, color, wide = 1) {
    const m = M.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeRotationZ(turn)).multiply(new THREE.Matrix4().makeRotationX(tilt)).multiply(new THREE.Matrix4().makeScale(size * wide, size, size));
    const c = new THREE.Color(color); c.multiplyScalar(this.r.range(0.86, 1.1)); this.petals.push({ m, color: c }); return this;
  }
  /** Peony facing +z of M: rings of petals that stand up towards the middle. outer and inner: colours. */
  flower(M, R, outer, inner, { lift = 0 } = {}) {
    for (const [n, d, s, t, k] of [[8, 0.38, 0.66, 0.3, 0], [7, 0.24, 0.56, 0.62, 0.35], [5, 0.1, 0.42, 1.0, 1]]) { const c = new THREE.Color(outer).lerp(new THREE.Color(inner), k); for (let i = 0; i < n; i++) { const a = TAU * i / n + k; this.petal(M, -Math.sin(a) * d * R, Math.cos(a) * d * R, lift + k * 0.12 * R, a, t, s * R, c, 1.15); } }
    this.buds.push({ m: M.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, lift + R * 0.22)).multiply(new THREE.Matrix4().makeScale(R * 0.17, R * 0.17, R * 0.17)), color: new THREE.Color('#e8b840') }); return this;
  }
  /** A pair of leaves or more, fanned around the flower. */
  leaves(M, R, angles, color, d = 0.7, size = 0.85) { for (const a of angles) this.petal(M, -Math.sin(a) * d * R, Math.cos(a) * d * R, 0.01, a, 0.16, size * R, color, 0.72); return this; }
  dot(M, x, y, z, r, color) { this.buds.push({ m: M.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeScale(r, r, r)), color: new THREE.Color(color) }); return this; }
  meshes(material) { return [[petalGeo(), this.petals, 'petals'], [K.ball(1, 6), this.buds, 'buds']].filter(([, list]) => list.length).map(([g, list, name]) => K.instances(g, material, list, name)); }
}
/** Flat volute in the xy plane, from the outside in: clouds, drum faces, scrollwork. */
export const volute = (R, turns, { r = R * 0.12, dir = 1, start = 0, inner = 0.1, seg = 26, ring = 6, bulge = 0 } = {}) => K.sweep(range(seg, (i) => { const t = i / (seg - 1), a = start + dir * turns * TAU * t, q = R * lerp(1, inner, t); return [q * Math.cos(a), q * Math.sin(a), bulge * t]; }), { r: (t) => r * (1 - 0.35 * t), seg, ring, raw: true });
/** Auspicious cloud: two volutes and a trailing tail, facing +z, about 1 wide. */
export const cloud = () => K.merge(K.xf(volute(0.24, 1.25, { r: 0.055, start: -1.6, seg: 14, ring: 5 }), { p: [-0.2, 0, 0.02] }), K.xf(volute(0.19, 1.25, { r: 0.05, dir: -1, start: -1.5, seg: 13, ring: 5 }), { p: [0.2, 0.05, 0.02] }), K.sweep([[-0.22, -0.24, 0], [0.05, -0.2, 0.02], [0.3, -0.18, 0.01], [0.62, -0.26, -0.02], [0.85, -0.16, -0.05]], { r: (t) => 0.055 * (1 - t * 0.8), seg: 8, ring: 5 }));

/** Seated guardian lion, facing +z, sitting on y = 0, about 1 high. Left paw on a ball. */
export function lion(cell = 0.026) {
  const S = sdf, two = (f) => [f(1), f(-1)];
  const body = S.blend(0.07, S.capsule([0, 0.2, -0.16], [0, 0.46, 0.05], 0.17, 0.15), S.ellipsoid([0, 0.4, 0.1], [0.17, 0.19, 0.13]), ...two((k) => S.ellipsoid([k * 0.15, 0.17, -0.14], [0.11, 0.17, 0.2])));
  const legs = S.union(...two((k) => S.blend(0.05, S.capsule([k * 0.12, 0.4, 0.12], [k * 0.135, k > 0 ? 0.24 : 0.08, k > 0 ? 0.24 : 0.2], 0.075, 0.058), S.ellipsoid([k * 0.14, k > 0 ? 0.24 : 0.05, k > 0 ? 0.28 : 0.25], [0.075, 0.05, 0.1]))), ...two((k) => S.ellipsoid([k * 0.2, 0.045, 0.04], [0.07, 0.05, 0.14])));
  const head = S.blend(0.045, S.sphere([0, 0.7, 0.07], 0.185), S.box([0, 0.66, 0.24], [0.12, 0.065, 0.1], 0.055), S.ellipsoid([0, 0.715, 0.345], [0.055, 0.035, 0.035]), ...two((k) => S.ellipsoid([k * 0.075, 0.655, 0.31], [0.07, 0.045, 0.06])), ...two((k) => S.capsule([k * 0.03, 0.79, 0.25], [k * 0.14, 0.82, 0.17], 0.034, 0.028)), ...two((k) => S.capsule([k * 0.16, 0.84, 0.02], [k * 0.24, 0.87, -0.02], 0.05, 0.03)), S.capsule([0, 0.55, 0.12], [0, 0.515, 0.27], 0.095, 0.07));
  const mouth = S.box([0, 0.585, 0.3], [0.085, 0.028, 0.14], 0.02), eyes = S.union(...two((k) => S.sphere([k * 0.085, 0.745, 0.252], 0.046)), ...two((k) => S.sphere([k * 0.03, 0.7, 0.385], 0.014)));
  const f = carveOut(S.blend(0.04, S.blend(0.05, body, legs), head), S.union(mouth, eyes), 0.02);
  const stone = [K.sdfMesh(f, [[-0.32, 0.32], [-0.01, 0.95], [-0.4, 0.44]], cell)], curl = [];
  // mane: rows of curls that ring the face and run down the neck
  const snail = K.merge(K.xf(K.ball(1, 6), { s: [1, 1, 0.6] }), volute(0.72, 1.2, { r: 0.22, seg: 8, ring: 3, bulge: 0.55 }));
  for (const [z, R, y, n, a0, s] of [[0.13, 0.215, 0.69, 11, 0.8, 0.06], [0.03, 0.225, 0.68, 11, 0.6, 0.066], [-0.07, 0.2, 0.67, 9, 0.55, 0.066], [-0.14, 0.13, 0.66, 6, 0.5, 0.066]]) for (let i = 0; i < n; i++) { const a = lerp(-Math.PI + a0, Math.PI - a0, i / (n - 1)), d = [Math.sin(a), Math.cos(a), -(z - 0.09) * -2.2]; curl.push(K.xf(snail.clone(), { p: [d[0] * R, y + d[1] * R * 1.02, z], s })); const g = curl[curl.length - 1]; g.translate(-d[0] * R, -(y + d[1] * R * 1.02), -z); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(d[0], d[1], z < 0 ? -0.9 : 0.35).normalize()))); g.translate(d[0] * R, y + d[1] * R * 1.02, z); }
  for (const [x, y, z] of [[0, 0.5, -0.17], [0.1, 0.5, -0.12], [-0.1, 0.5, -0.12], [0, 0.4, -0.24]]) curl.push(K.xf(snail.clone(), { p: [x, y, z], r: [0, 180, 0], s: 0.055 }));
  // tail: three flames standing up the back
  for (const [x, l] of [[0, 1], [0.08, 0.75], [-0.08, 0.75]]) stone.push(K.sweep([[x * 0.4, 0.1, -0.33], [x, 0.24, -0.4], [x * 1.4, 0.24 + 0.18 * l, -0.37], [x * 1.7, 0.24 + 0.34 * l, -0.3]], { r: (t) => 0.055 * Math.sin(Math.PI * (0.25 + 0.72 * t)), seg: 12, ring: 7 }));
  // collar with a bell, ball under the raised paw
  const collar = K.merge(K.sweep(range(22, (i) => { const a = lerp(-2.0, 2.0, i / 21); return [Math.sin(a) * 0.185, 0.5 - Math.cos(a) * 0.035, 0.06 + Math.cos(a) * 0.17]; }), { r: 0.018, seg: 30, ring: 6 }), K.xf(K.ball(0.042, 12), { p: [0, 0.435, 0.245] }));
  const ball = K.merge(K.xf(K.ball(0.1, 18), { p: [0.14, 0.1, 0.27] }), ...[0, 60, 120].map((r) => K.xf(K.torus(0.1, 0.011, { seg: 18, ring: 4 }), { r: [90, r, 0], p: [0.14, 0.1, 0.27] })));
  const eye = K.merge(...two((k) => K.xf(K.ball(0.015, 8), { p: [k * 0.088, 0.744, 0.269] })), K.xf(K.box(0.15, 0.045, 0.2, 0.01, 1), { p: [0, 0.583, 0.27] })); // pupils and the dark of the mouth
  const balls = two((k) => K.xf(K.ball(0.036, 12), { p: [k * 0.085, 0.745, 0.238] })), teeth = two((k) => range(3, (i) => K.xf(K.box(0.02, 0.022, 0.014), { p: [k * (0.014 + i * 0.026), 0.607, 0.372 - i * i * 0.006] }))).flat();
  return { stone: K.boxUV(K.merge(...stone, ...curl, ...balls, ...teeth, ball), 0.5), collar, eye };
}
