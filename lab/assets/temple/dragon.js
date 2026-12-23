// A Chinese dragon along any path: body with raised scales, dorsal fin, legs that grip, flame tufts, sculpted head.
// Returns geometries grouped by what they are made of, so stone and glazed-porcelain dragons share this file.
import * as K from '../../kit/index.js';
import { carveOut } from './carving.js';
const { THREE, lerp, clamp, smooth, range, TAU, sdf } = K;
const V = (p) => (p.isVector3 ? p.clone() : new THREE.Vector3(...p));
const geo = (tris) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3)); g.setIndex(range(tris.length * 3)); return g; };

/** One scale: 1 long towards +z (the tail), 1 wide, keeled along the middle. */
function scaleGeo() {
  const L = [-0.44, 0, 0], R = [0.44, 0, 0], l = [-0.5, 0.02, 0.5], r = [0.5, 0.02, 0.5], T = [0, 0.05, 1.12], C = [0, 0.15, 0.42];
  const g = geo([[C, R, L], [C, r, R], [C, T, r], [C, l, T], [C, L, l]]); return K.smoothNormals(g);
}
/** One dorsal spike standing on +y, swept back towards +z. */
function spikeGeo() {
  const a = [0, -0.15, -0.5], b = [0, -0.15, 0.6], T = [0, 1, 0.75], s = [0.13, 0.2, 0.05], q = [-0.13, 0.2, 0.05];
  const g = geo([[a, s, b], [a, T, s], [s, T, b], [a, b, q], [a, q, T], [q, b, T]]); g.computeVertexNormals(); return g;
}
/** Tapered, flattened lick of flame through a few points: manes, elbow tufts, tail plumes, beards. */
export function flame(pts, r, { seg = 6, ring = 5, flat = 0.45, tip = 0.06 } = {}) {
  return K.sweep(pts, { r: (t) => r * (0.55 + 0.75 * Math.sin(Math.min(1, t * 1.9 + 0.25) * Math.PI / 2)) * (1 - t ** 1.7 * (1 - tip)), seg, ring, shape: (t, R) => range(ring, (i) => [R * Math.cos(TAU * i / ring), R * flat * Math.sin(TAU * i / ring)]) });
}

/** Head in its own frame: 1 is about the length from skull to nose, +z the snout, +y the crown, origin at the top of the neck. */
export function dragonHead(cell = 0.036) {
  const S = sdf, both = (f) => [f(1), f(-1)];
  const skull = S.blend(0.09, S.ellipsoid([0, 0.08, -0.04], [0.24, 0.22, 0.32]), S.box([0, 0.04, 0.34], [0.15, 0.1, 0.3], 0.085), S.ellipsoid([0, 0.13, 0.6], [0.15, 0.085, 0.12]),
    ...both((k) => S.sphere([k * 0.1, 0.17, 0.63], 0.068)), ...both((k) => S.capsule([k * 0.08, 0.24, 0.26], [k * 0.27, 0.3, -0.08], 0.062, 0.045)), ...both((k) => S.ellipsoid([k * 0.21, -0.08, -0.02], [0.1, 0.15, 0.18])));
  const lips = S.union(...both((k) => S.capsule([k * 0.1, -0.05, 0.64], [k * 0.2, -0.1, 0.12], 0.042, 0.05)));
  const jaw = S.blend(0.07, S.capsule([0, -0.2, -0.06], [0, -0.34, 0.42], 0.13, 0.075), ...both((k) => S.capsule([k * 0.15, -0.17, 0], [k * 0.08, -0.32, 0.46], 0.055, 0.045)), S.sphere([0, -0.37, 0.48], 0.075));
  const f = carveOut(S.blend(0.05, skull, lips, jaw), S.union(...both((k) => S.sphere([k * 0.2, 0.17, 0.17], 0.075)), S.box([0, -0.17, 0.42], [0.075, 0.05, 0.34], 0.03)), 0.03);
  const skin = K.sdfMesh(f, [[-0.38, 0.38], [-0.5, 0.42], [-0.42, 0.78]], cell);
  const horn = [], mane = [], tooth = [], eye = [], pupil = [], whisker = [];
  for (const k of [1, -1]) {
    horn.push(K.sweep([[k * 0.12, 0.24, -0.08], [k * 0.17, 0.42, -0.26], [k * 0.22, 0.5, -0.52], [k * 0.3, 0.68, -0.78], [k * 0.3, 0.88, -0.86]], { r: (t) => 0.056 * (1 - t * 0.82), seg: 14, ring: 7 }), K.sweep([[k * 0.2, 0.48, -0.44], [k * 0.27, 0.62, -0.44], [k * 0.31, 0.74, -0.52]], { r: (t) => 0.034 * (1 - t * 0.8), seg: 6, ring: 6 }));
    eye.push(K.xf(K.ball(0.075, 12), { p: [k * 0.195, 0.175, 0.19] })); pupil.push(K.xf(K.ball(0.036, 8), { p: [k * 0.235, 0.185, 0.235] }));
    mane.push(flame([[k * 0.2, 0.2, -0.1], [k * 0.38, 0.27, -0.16], [k * 0.5, 0.36, -0.34]], 0.08)); // ear
    for (const [a, l, z] of [[0.35, 0.62, -0.2], [0.95, 0.72, -0.16], [1.5, 0.7, -0.1], [2.05, 0.6, -0.06], [2.6, 0.5, 0.02]]) { const c = Math.sin(a) * k, s = Math.cos(a), o = [c * 0.2, 0.02 + s * 0.2, z]; mane.push(flame([o, [c * 0.36, s * 0.32 + 0.02, z - l * 0.35], [c * 0.42, s * 0.36 + 0.1, z - l * 0.72], [c * 0.56, s * 0.5 + 0.12, z - l]], 0.095)); }
    mane.push(flame([[k * 0.05, -0.4, 0.36], [k * 0.08, -0.58, 0.34], [k * 0.04, -0.74, 0.46]], 0.05, { seg: 6 }));
    whisker.push(K.sweep([[k * 0.13, 0.1, 0.66], [k * 0.3, 0.14, 0.86], [k * 0.48, 0.0, 0.84], [k * 0.6, -0.16, 0.68], [k * 0.72, -0.12, 0.52]], { r: (t) => 0.024 * (1 - t * 0.75), seg: 16, ring: 5 }));
    tooth.push(K.xf(K.lathe([[0.024, 0], [0.016, 0.06], [0, 0.12]], { seg: 6 }), { p: [k * 0.1, -0.05, 0.6], r: [180, 0, 0] }), K.xf(K.lathe([[0.022, 0], [0.014, 0.05], [0, 0.1]], { seg: 6 }), { p: [k * 0.085, -0.3, 0.45] }), ...range(4, (i) => K.xf(K.lathe([[0.017, 0], [0, 0.05]], { seg: 5 }), { p: [k * (0.13 + i * 0.012), -0.09, 0.48 - i * 0.1], r: [180, 0, 0] })));
  }
  const tongue = K.sweep([[0, -0.2, 0.1], [0, -0.2, 0.36], [0, -0.15, 0.58], [0, -0.05, 0.72]], { r: (t) => 0.055 * (1 - t * 0.6), seg: 9, ring: 6, shape: (t, R) => range(6, (i) => [R * 0.45 * Math.cos(TAU * i / 6), R * 1.2 * Math.sin(TAU * i / 6)]) });
  return { skin, mane: K.merge(...mane), horn: K.merge(...horn, ...whisker), tooth: K.merge(...tooth), eye: K.merge(...eye), pupil: K.merge(...pupil), tongue };
}

/**
 * path(u) -> [x, y, z], u from the neck (0) to the tail tip (1). out(u, p) -> direction the back faces. r(u) -> radius.
 * head: { at, look, up, size }. legs: [{ u, side, paw: [x,y,z], n: surface normal at the paw, knee: how far the knee stands off }].
 * tone(kind, u, belly) -> colour for 'skin' and 'scale'.
 */
export function dragon({ path, out, r, head, legs = [], n = 160, ring = 12, tone, scale = 1, finH = 1.15, cell = 0.036 }) {
  const M = 500, P = range(M + 1, (i) => V(path(i / M))), S = [0]; for (let i = 1; i <= M; i++) S.push(S[i - 1] + P[i].distanceTo(P[i - 1])); const len = S[M];
  const frame = (u) => { // position, tangent to the tail, back direction, side
    const e = 0.002, p = V(path(u)), T = V(path(Math.min(1, u + e))).sub(V(path(Math.max(0, u - e)))).normalize(), N = V(out(u, p)); N.addScaledVector(T, -N.dot(T)).normalize(); return { p, T, N, B: new THREE.Vector3().crossVectors(T, N), r: r(u) };
  };
  const skinAt = (F, a, h = 0) => { const c = Math.cos(a), s = Math.sin(a), k = F.r * (1 + 0.1 * Math.max(0, c) - 0.14 * Math.max(0, -c) ** 2) + h; return F.p.clone().addScaledVector(F.N, c * k).addScaledVector(F.B, s * k * 0.96); };
  // body: belly plates are ridges across the underside
  const body = K.grid(range(n, (i) => { const u = i / (n - 1), F = frame(u); return range(ring, (j) => skinAt(F, TAU * j / ring).toArray()); }), { closeV: true });
  if (tone) K.tint(body, (p, q, [u, v]) => tone('skin', u, Math.max(0, -Math.cos(v * TAU))));
  const scales = [], spikes = []; let row = 0;
  for (let s = len * 0.015; s < len * 0.97;) {
    const u = S.findIndex((x) => x >= s) / M, F = frame(u), size = Math.max(F.r * 0.62, 0.02) * scale, d = 0.92 * size / F.r, k = Math.ceil(1.8 / d);
    for (let j = -k; j <= k; j++) { const a = (j + (row % 2 ? 0.5 : 0)) * d; if (Math.abs(a) > 1.85) continue; const p = skinAt(F, a, -size * 0.04), nn = F.N.clone().multiplyScalar(Math.cos(a)).addScaledVector(F.B, Math.sin(a)); scales.push({ m: K.mat4({ p, y: nn.addScaledVector(F.T, -0.09), up: F.T, s: size }), color: tone ? tone('scale', u, Math.abs(a) / 2.1) : '#ffffff' }); }
    s += size * 0.74; row++;
  }
  for (let s = len * 0.02, i = 0; s < len * 0.96; i++) { const u = S.findIndex((x) => x >= s) / M, F = frame(u), h = F.r * finH * (i % 2 ? 0.8 : 1.05); spikes.push(K.mat4({ p: skinAt(F, 0, -F.r * 0.02), y: F.N, up: F.T, s: [h * 0.9, h, h * 0.95] })); s += h * 0.72; }
  const limb = [], claw = [], mane = [];
  for (const L of legs) {
    const F = frame(L.u), hip = skinAt(F, L.side * 1.75, -F.r * 0.35), paw = V(L.paw), nn = V(L.n).normalize(), knee = hip.clone().lerp(paw, 0.45).addScaledVector(nn, L.knee ?? F.r * 1.5).addScaledVector(F.T, F.r * 0.5), R = F.r;
    const ankle = paw.clone().addScaledVector(nn, R * 0.5).lerp(knee, 0.12);
    limb.push(K.sweep([hip, hip.clone().lerp(knee, 0.55).addScaledVector(nn, R * 0.12), knee, knee.clone().lerp(ankle, 0.55), ankle, paw.clone().addScaledVector(nn, R * 0.18)].map((p) => p.toArray()), { r: (t) => R * lerp(0.62, 0.3, smooth(0, 0.75, t)) + R * 0.12 * smooth(0.8, 1, t), seg: 10, ring: 7 }));
    const fwd = paw.clone().sub(knee); fwd.addScaledVector(nn, -fwd.dot(nn)).normalize(); const side = new THREE.Vector3().crossVectors(nn, fwd);
    for (const a of [-0.95, -0.32, 0.32, 0.95]) { const d = fwd.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)), q = (x, h) => paw.clone().addScaledVector(d, R * x).addScaledVector(nn, R * h).toArray(); limb.push(K.sweep([q(0, 0.25), q(0.45, 0.42), q(0.85, 0.22)], { r: (t) => R * (0.2 - 0.05 * t), seg: 3, ring: 5 })); claw.push(K.sweep([q(0.8, 0.26), q(1.08, 0.24), q(1.3, 0)], { r: (t) => R * 0.13 * (1 - t * 0.85), seg: 4, ring: 4 })); }
    const back = F.T.clone().multiplyScalar(R * 1.6); for (const [k, h] of [[1, 0.5], [0.75, 1.0], [0.6, 0.05]]) mane.push(flame([knee, knee.clone().addScaledVector(back, k * 0.5).addScaledVector(nn, R * h * 0.5), knee.clone().addScaledVector(back, k * 1.05).addScaledVector(nn, R * h)].map((p) => p.toArray()), R * 0.24, { seg: 6, ring: 5 }));
  }
  { const F = frame(0.985), R = r(0.7); for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) { const d = F.T.clone().multiplyScalar(Math.cos(a)).addScaledVector(F.N, Math.sin(a)), l = R * (3.4 - Math.abs(a) * 1.1), e = F.T.clone().multiplyScalar(R * 0.8); mane.push(flame([F.p, F.p.clone().addScaledVector(d, l * 0.45), F.p.clone().addScaledVector(d, l * 0.72).add(e), F.p.clone().addScaledVector(d, l * 0.9).addScaledVector(e, 1.8)].map((p) => p.toArray()), R * 0.4, { seg: 7, ring: 5 })); } }
  // head, set on the end of the neck
  const H = dragonHead(cell), z = V(head.look).normalize(), y = V(head.up ?? [0, 1, 0]); y.addScaledVector(z, -y.dot(z)).normalize(); const m = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z).scale(new THREE.Vector3(1, 1, 1).multiplyScalar(head.size)).setPosition(V(head.at));
  for (const g of Object.values(H)) g.applyMatrix4(m); if (tone) K.tint(H.skin, () => tone('skin', 0, 0.25));
  return { skin: K.merge(body, H.skin, ...(tone ? limb.map((g) => K.tint(g, () => tone('skin', 0.2, 0.1))) : limb)), scaleGeo: scaleGeo(), scales, spikeGeo: spikeGeo(), spikes, mane: K.merge(H.mane, ...mane), horn: K.merge(H.horn, ...claw), tooth: H.tooth, eye: H.eye, pupil: H.pupil, tongue: H.tongue };
}
