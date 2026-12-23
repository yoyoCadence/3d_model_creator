// The sea the junk sails on: a resin block with a hull-shaped hole, foam painted from the distance to the hull, and bones for the swell.
import * as K from '../../kit/index.js';
import { D, hull } from './sheet.js';
const { THREE, lerp, clamp, smooth, range, even, grid, noise, superellipse, merge, TAU } = K;
const WL = D.wl, n = noise(12), { a: A, b: B, e: E } = D.sea, FLOOR = D.base.h, SPAN = [2 * A + 0.6, 2 * B + 0.6];

/** Where the hull meets height y at station s: the line number w. */
const levelOn = (s, y) => { let a = 0, b = 6; for (let i = 0; i < 24; i++) { const c = (a + b) / 2; if (hull(s, c)[1] < y) a = c; else b = c; } return (a + b) / 2; };
/** The outline of the hull at height y, clockwise from the middle of the stern, count points [x, z]. */
function waterline(y, count) {
  let a = 0.5, b = 1; if (hull(1, 0)[1] <= y) a = 1; else for (let i = 0; i < 24; i++) { const c = (a + b) / 2; if (hull(c, 0)[1] < y) a = c; else b = c; }
  let s0 = 0, lo = 0, hi = 0.5; if (hull(0, 0)[1] > y) { for (let i = 0; i < 24; i++) { const c = (lo + hi) / 2; if (hull(c, 0)[1] > y) lo = c; else hi = c; } s0 = hi; }
  const port = range(90, (i) => { const s = lerp(s0, a, i / 89), p = hull(s, levelOn(s, y)); return [p[0], p[2]]; });
  return even([[0, port[0][1]], ...port, [0, port[89][1]], ...port.slice().reverse().map(([x, z]) => [-x, z])], count, true);
}
const LINE = waterline(WL, 260), BOW = Math.max(...LINE.map((p) => p[1])), STERN = Math.min(...LINE.map((p) => p[1]));
const half = K.table(range(24, (i) => { const z = lerp(STERN, BOW, i / 23); return [z, Math.max(...LINE.map(([x, q], k) => { const [x2, q2] = LINE[(k + 1) % LINE.length]; return x > 0 && (q - z) * (q2 - z) <= 0 ? x : 0; }), 0.1)]; }));
function toHull(x, z) { let d = 1e9; for (let i = 0; i < LINE.length; i++) { const [ax, az] = LINE[i], [bx, bz] = LINE[(i + 1) % LINE.length], ux = bx - ax, uz = bz - az, t = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1)); d = Math.min(d, (ax + ux * t - x) ** 2 + (az + uz * t - z) ** 2); } return Math.sqrt(d); }

/** Distance from the crest of the bow wave, which runs aft and outward from the stem on both sides; q = metres aft of the stem. */
function crest(x, z) { const q = BOW + 0.35 - z; if (q < 0) return [9, 0]; const line = half(clamp(z, STERN, BOW)) + 0.22 + 0.235 * q - 0.12 * Math.sin(q * 0.9); return [Math.abs(x) - line, q]; }
/** Height of the water, and how much foam lies on it (0..1). */
export function water(x, z, d = toHull(x, z)) {
  const swell = D.sea.swell * (0.6 * Math.sin(z * 0.62 + 0.25 * x + 0.8) + 0.3 * Math.sin(z * 1.35 - 0.5 * x + 2)) + n.fbm(x * 0.55, z * 0.4, 0, 3) * 0.16 + (0.5 - Math.abs(n(x * 0.9 + 4, z * 0.55, 3))) * 0.07;
  const [c, q] = crest(x, z), fade = Math.exp(-q / 7.5) * smooth(-0.1, 1.2, q), ridge = Math.exp(-((c / (0.2 + 0.03 * q)) ** 2)) * fade, trough = Math.exp(-(((c + 0.55 + 0.05 * q) / 0.5) ** 2)) * fade;
  const nearBow = smooth(4.5, BOW, z), climb = Math.exp(-d / 0.38) * (0.07 + 0.34 * nearBow * smooth(BOW + 0.5, BOW - 1.4, z));
  const wake = smooth(STERN + 0.6, STERN - 0.5, z) * Math.exp(-((x / (0.95 + 0.16 * (STERN - z))) ** 2)) , calm = smooth(0, 1.2, Math.min(A - Math.abs(z), B - Math.abs(x)) + 0.4);
  const y = WL + swell * (0.35 + 0.65 * smooth(0, 1.6, d)) * calm + 0.36 * ridge - 0.1 * trough + climb + wake * 0.1 * n(x * 3, z * 2.2, 8);
  const foam = Math.exp(-d / (0.16 + 0.3 * nearBow + 0.12 * n(x * 2, z * 1.1, 5))) * (0.85 + 0.5 * nearBow) + ridge * 1.45 + Math.exp(-(((c + 0.5) / 0.55) ** 2)) * fade * 0.8 + wake * 0.95 * Math.exp((z - STERN) * 0.16) + smooth(0.3, 0.55, n.fbm(x * 0.5 + 9, z * 0.5, 2, 3)) * 0.42;
  return [y, foam];
}

/** Colour, transmission and roughness maps in one pass; foam is lace: strong near the hull and on the crest, open cells further out. */
function maps(W = 1536, H = Math.round(1536 * SPAN[1] / SPAN[0])) {
  const cells = K.height.leather(5, 14), fine = K.height.leather(9, 18), c = document.createElement('canvas'), t = document.createElement('canvas'); c.width = t.width = W; c.height = t.height = H;
  const gw = 220, gh = Math.round(gw * H / W), F = range(gh + 1, (j) => range(gw + 1, (i) => water((j / gh - 0.5) * SPAN[1], (i / gw - 0.5) * SPAN[0])[1]));
  const g = c.getContext('2d'), h = t.getContext('2d'), I = g.createImageData(W, H), J = h.createImageData(W, H), a = I.data, b = J.data, deep = [20, 98, 108], shoal = [88, 180, 173], mask = new Float32Array(W * H), rough = K.height.rough(6, 5, 5);
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) {
    const u = x / W * gw, v = y / H * gh, i = Math.floor(u), j = Math.floor(v), f = lerp(lerp(F[j][i], F[j][i + 1], u - i), lerp(F[j + 1][i], F[j + 1][i + 1], u - i), v - j), X = x / W * SPAN[0], Z = y / H * SPAN[1];
    const wx = X * 0.29 + n(X * 0.9, Z * 0.9, 1) * 0.12, wy = Z * 0.29 + n(X * 0.9, Z * 0.9, 6) * 0.12, lace = 1 - 0.62 * cells(((wx % 1) + 1) % 1, ((wy % 1) + 1) % 1) - 0.38 * fine(((wx * 2.3 % 1) + 1) % 1, ((wy * 2.3 % 1) + 1) % 1);
    const w = smooth(0.52, 1.0, f * 1.12 + lace * 0.7 - 0.42); mask[k / 4] = w * (0.75 + 0.25 * lace); const light = clamp(f * 0.75 + n.fbm(X * 0.35, Z * 0.35, 4, 3) * 0.5 + 0.16);
    for (let q = 0; q < 3; q++) a[k + q] = lerp(lerp(deep[q], shoal[q], light), [240, 247, 244][q], w); a[k + 3] = 255;
    b[k] = 255 * (1 - w); b[k + 1] = 255 * lerp(0.33, 0.9, w); b[k + 2] = 0; b[k + 3] = 255; // red: transmission, green: roughness
  }
  g.putImageData(I, 0, 0); h.putImageData(J, 0, 0); // ripples and foam share one normal map, so the foam stands proud of the water instead of looking printed on it
  const relief = K.normals(W, H, (u, v) => { const x = Math.min(W - 1, Math.round(u * W)), y = Math.min(H - 1, Math.round(v * H)); return 0.42 * rough((u * 7) % 1, (v * 3.2) % 1) + 0.3 * mask[y * W + x]; }, 3.2);
  return { color: K.texture(c, { color: true, wrap: false }), wet: K.texture(t, { wrap: false }), relief: K.texture(relief, { wrap: false }) };
}
const planar = (p) => [p[2] / SPAN[0] + 0.5, 0.5 - p[0] / SPAN[1]];

/** Builds the block. Returns meshes and swell(t): moves the bones so that a wave runs from bow to stern. */
export function buildSea(m) {
  const N = m.n(230, 80), R = m.n(27, 10), inner = waterline(WL, N), outer = even(superellipse(A, B, E, 400).map(([z, x]) => [x, -z]), N, true).map(([x, z]) => [x, z]);
  // start both outlines at the stern and run them the same way round
  const top = range(R, (i) => range(N, (j) => { const t = (i / (R - 1)) ** 1.35, x = lerp(inner[j][0], outer[j][0], t), z = lerp(inner[j][1], outer[j][1], t); return [x, water(x, z)[0], z]; }));
  const surface = grid(top, { closeV: true, uv: (u, v, p) => planar(p), flip: true }), edge = top[R - 1], C = (h) => new THREE.Color(h);
  // the wall leans in a touch at the top, like a poured block with a broken edge
  const wall = grid([edge, edge.map(([x, y, z]) => [x * 1.004 + Math.sign(x) * 0.015, y - 0.06, z * 1.002]), ...range(5, (i) => edge.map(([x, y, z]) => [x * 1.006 + Math.sign(x) * 0.02, lerp(y - 0.14, FLOOR, i / 4), z * 1.003]))], { closeV: true, flip: true });
  const cavity = merge(K.fan(waterline(0.95, N).map(([x, z]) => [x, 0.95, z]), true), grid(range(7, (i) => waterline(lerp(WL, 0.95, i / 6), N).map(([x, z], j) => (i ? [x, lerp(WL, 0.95, i / 6), z] : top[0][j]))), { closeV: true })), bottom = K.fan(edge.map(([x, , z]) => [x, FLOOR + 0.004, z]));
  K.tint(wall, ([, y]) => C('#0f5a66').lerp(C('#5fb9b4'), smooth(FLOOR, WL, y) ** 1.4)); K.tint(cavity, () => '#1d6a70'); K.tint(bottom, () => '#0f4f5c');
  const { color, wet, relief } = maps(), resin = { transmission: 0.82, thickness: 1.1, ior: 1.22, specularIntensity: 0.6, envMapIntensity: 0.5, side: THREE.FrontSide };
  const wetMat = new THREE.MeshPhysicalMaterial({ ...resin, map: color, transmissionMap: wet, roughnessMap: wet, roughness: 1, normalMap: relief, normalScale: new THREE.Vector2(0.7, 0.7) }), block = new THREE.MeshPhysicalMaterial({ ...resin, vertexColors: true, roughness: 0.12, transmission: 0.74 });

  // swell: bones along z carry the surface, one still bone holds the floor
  const count = 11, zs = range(count, (i) => lerp(-A, A, i / (count - 1))), root = new THREE.Bone(), waves = zs.map((z, i) => { const b = new THREE.Bone(); b.name = `Swell_${i}`; b.position.set(0, WL, z); root.add(b); return b; }); root.name = 'SeaFloor';
  const bind = (geo, mat) => {
    const p = geo.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { const f = clamp((p.getZ(i) + A) / (2 * A)) * (count - 1), k = Math.min(count - 2, Math.floor(f)), t = f - k, up = clamp((p.getY(i) - FLOOR) / (WL - 0.3 - FLOOR)); si.set([1 + k, 2 + k, 0, 0], i * 4); sw.set([(1 - t) * up, t * up, 1 - up, 0], i * 4); }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); const s = new THREE.SkinnedMesh(geo, mat); s.frustumCulled = false; return s;
  };
  const a = bind(surface, wetMat), b = bind(merge(wall, cavity, bottom), block), holder = new THREE.Group(); a.name = 'SeaTop'; b.name = 'SeaBlock'; holder.add(root, a, b); holder.updateMatrixWorld(true); const sk = new THREE.Skeleton([root, ...waves]); a.bind(sk); b.bind(sk);
  return { group: holder, swell: (phase, amp) => waves.forEach((w, i) => { const q = wavePhase(zs[i], phase); w.position.y = WL + amp * Math.sin(q); w.rotation.x = -Math.atan(amp * WAVE_K * Math.cos(q)); }) };
}
export const WAVE_K = TAU / 21; // one crest is 21 m long, a little less than the ship
export const wavePhase = (z, phase) => z * WAVE_K + phase * TAU;
