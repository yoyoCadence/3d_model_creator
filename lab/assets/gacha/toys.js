// Six prizes. Each is a small PVC figure: soft bodies from distance fields, every colour its own layer, eyes and lines as separate pieces.
// A maker returns a list of { g, c, k }: geometry, colour (or a colour function) and kind ('pvc' | 'gloss' | 'clear').
import * as K from '../../kit/index.js';
const { sdf, xf, clamp, TAU } = K, C3 = K.THREE.Color;

/** sdfMesh with a coarse look first: far from the surface the field is not worked out again. About six times faster. */
export function soft(f, bounds, cell) {
  const B = 4 * cell, o = bounds.map(([a]) => a - 2 * cell), n = bounds.map(([a, b]) => Math.ceil((b - a + 4 * cell) / B) + 1), F = new Float32Array(n[0] * n[1] * n[2]), safe = B * 0.87 * 1.6;
  for (let k = 0, q = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++, q++) F[q] = f([o[0] + (i + 0.5) * B, o[1] + (j + 0.5) * B, o[2] + (k + 0.5) * B]);
  const at = (p) => { const i = Math.floor((p[0] - o[0]) / B), j = Math.floor((p[1] - o[1]) / B), k = Math.floor((p[2] - o[2]) / B), v = i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2] ? 0 : F[i + n[0] * (j + n[1] * k)]; return Math.abs(v) > safe ? v : f(p); };
  return K.sdfMesh(at, bounds, cell);
}
const around = (r, y0 = -r, y1 = r) => [[-r, r], [y0, y1], [-r, r]];
/** A layer of paint: the part of a body inside another shape, raised a little. */
const patch = (body, region, lift = 0.22) => (p) => Math.max(body(p) - lift, region(p));
const E = sdf.ellipsoid, U = sdf.blend, ink = '#2b2024', white = '#fffaf0';
/** Paint that gets a little darker towards the bottom, the way cast PVC is sprayed. */
const spray = (c, d, y0, y1) => { const a = new C3(c), b = new C3(d), t = new C3(); return ([, y]) => t.copy(b).lerp(a, K.smooth(y0, y1, y)); };

export function makeToys(hi) { // hi: true for the prizes that come out, false for the ones that stay in the bin
  const cell = hi ? 0.62 : 2.1, seg = (a, b) => (hi ? a : b), ball = (p, r, n = 16) => xf(K.ball(1, seg(n, 6)), { p, s: Array.isArray(r) ? r : [r, r, r] });
  const line = (pts, r = 0.34) => (hi ? K.sweep(pts, { r: (t) => r * (0.55 + 0.45 * Math.sin(Math.PI * clamp(t, 0.02, 0.98))), seg: 14, ring: 6 }) : null);
  const eye = (x, y, z, r = 1.15) => [{ g: ball([x, y, z], [r, r * 1.18, r * 0.62]), c: ink, k: 'gloss' }, hi && { g: ball([x - r * 0.32, y + r * 0.45, z + r * 0.52], r * 0.3, 8), c: white }];
  const blush = (x, y, z, r = 1.5, c = '#f2938f', q = [0, 0, 0]) => hi && { g: xf(K.ball(1, 14), { p: [x, y, z], r: q, s: [r, r * 0.66, 0.42] }), c };
  const smile = (x, y, z, w = 1.6, d = 0.9, c = ink) => hi && { g: line([[x - w, y, z - 0.25], [x - w * 0.5, y - d * 0.8, z], [x, y - d * 0.35, z + 0.1], [x + w * 0.5, y - d * 0.8, z], [x + w, y, z - 0.25]], 0.3), c };

  function cat() { // asleep on a thick slice of toast
    const toast = sdf.box([0, -10.4, 0], [15.4, 4.3, 11.2], 2.6), body = U(2.2, E([-1.6, -1.4, -1.2], [11, 6.4, 8.4]), E([-8, -2.6, 2.2], [5.4, 4.4, 5.4])), head = U(1.2, E([5.6, -0.6, 3.4], [6.5, 5.4, 5.6]), sdf.capsule([1.6, 3.4, 2.8], [0.8, 6.8, 2.4], 2, 0.6), sdf.capsule([9.2, 3.2, 1.8], [10.6, 6.4, 1.2], 2, 0.6));
    const orange = '#f0a046', stripe = '#cf7427', bands = ([x, y, z]) => (y > -1.6 && Math.abs(((x + 12 + z * 0.12) % 4.6) - 2.3) < 0.95 ? stripe : orange);
    const tail = [[-11.5, -4, -3.5], [-14, -3.8, 2.4], [-11.5, -4.2, 7.6], [-5.5, -4.5, 9.6], [0, -4.3, 9.4]];
    return [{ g: soft(toast, [[-17, 17], [-16, -5], [-13, 13]], cell * 1.15), c: spray('#c98443', '#a9662c', -15, -8) }, { g: soft(patch(toast, sdf.box([0, -5.6, 0], [13.6, 2, 9.4], 1.6), 0.4), [[-15, 15], [-8.4, -4.6], [-11, 11]], hi ? 0.7 : 2), c: '#f8e2ae' },
      { g: soft(body, [[-15, 11], [-8, 6], [-11, 9]], cell), c: bands }, { g: soft(head, [[-2, 14], [-7, 8.5], [-4, 10]], cell * 0.9), c: ([x, y, z]) => (y > 1.6 && Math.abs(x - 5.4) < 3 && Math.abs(((x - 5.4 + 9) % 2.2) - 1.1) > 0.62 && z > -1 ? stripe : orange) },
      { g: ball([5.8, -2.4, 7.6], [2.9, 2, 1.9]), c: white }, { g: ball([5.8, -1.4, 9.3], [0.7, 0.5, 0.45], 10), c: '#e98a86' }, { g: line([[1.6, 0.1, 8.1], [2.6, -0.8, 8.7], [3.7, 0, 8.9]], 0.36), c: ink }, { g: line([[7.9, 0, 8.6], [9, -0.8, 8.1], [9.9, 0.1, 7.3]], 0.36), c: ink },
      smile(5.8, -2.3, 9.5, 1, 0.8), blush(1.5, -2, 8, 1.2), blush(10.2, -2, 6.9, 1.2, '#f2938f', [0, 40, 0]), { g: ball([1.4, 5.2, 3.6], [0.9, 1.5, 0.5], 8), c: '#f6b7a6' }, { g: ball([9.9, 4.8, 2.5], [0.9, 1.5, 0.5], 8), c: '#f6b7a6' },
      { g: K.sweep(tail, { r: (t) => 2.1 - 0.5 * t, seg: seg(26, 6), ring: seg(12, 5) }), c: orange }, { g: ball([0.8, -4.3, 9.3], [2.1, 1.75, 1.75]), c: white }, { g: ball([5, -5.2, 8.6], [1.9, 1.3, 2.1]), c: white }];
  }
  function frog() { // waiting for the rain to stop
    const body = E([-1, -11, 0], [8.4, 7, 7.2]), head = U(1.6, E([-1, -1.6, 0.6], [10.2, 7.2, 8]), sdf.sphere([-6.6, 4.4, 2.6], 3.3), sdf.sphere([4.6, 4.4, 2.6], 3.3)), all = U(1.6, body, head), green = '#5cb24a', P0 = [11.2, -13.5, 6], P1 = [5.4, 18, -0.4];
    const canopy = (u, v) => { const a = v * TAU, k = 1 - 0.1 * Math.abs(Math.sin(a * 4)) * u, r = 12.8 * Math.sin(u * 1.25) / Math.sin(1.25) * k; return [Math.cos(a) * r, 8.4 * (Math.cos(u * 1.25) - 1) / (1 - Math.cos(1.25)) * (u > 0 ? 1 : 0) + 0.5 * (1 - k) * 8, -Math.sin(a) * r]; };
    const axis = K.mat4({ p: P1, y: P1.map((v, i) => v - P0[i]) }), shade = K.shell(canopy, seg(14, 5), seg(65, 17), 0.7, { flip: false }).applyMatrix4(axis), ribs = hi && K.merge(...K.range(8, (i) => K.sweep(K.range(8, (j) => { const u = 0.04 + j / 7 * 0.94, p = canopy(u, i / 8); return [p[0] * 1.01, p[1] + 0.12, p[2] * 1.01]; }), { r: 0.24, seg: 12, ring: 5 }))).applyMatrix4(axis);
    return [{ g: soft(all, [[-13, 11], [-19, 9], [-9, 10]], cell), c: spray(green, '#3f8f3a', -17, -4) }, { g: soft(patch(all, E([-1, -12, 5], [5.8, 6.4, 6]), 0.25), [[-8, 6], [-19, -5], [1, 9]], cell), c: '#f2ecb9' }, { g: soft(patch(all, E([-1, -5.4, 6], [8.4, 3, 6]), 0.22), [[-10, 8], [-9, -2], [2, 10]], cell), c: '#8fd070' },
      eye(-6.6, 4.7, 5.5, 1.75), eye(4.6, 4.7, 5.5, 1.75), { g: line([[-6.4, -1.8, 7.7], [-4, -3.2, 8.7], [-1, -2.6, 9.1], [2, -3.2, 8.7], [4.4, -1.8, 7.7]], 0.42), c: '#2f5a2b' }, blush(-8, -1.6, 6.6, 1.7, '#f39a8c', [0, -40, 0]), blush(6, -1.6, 6.6, 1.7, '#f39a8c', [0, 40, 0]),
      [-7, 5].map((x) => ({ g: K.merge(...[-1.6, 0, 1.6].map((d) => ball([x + d * 1.1, -17.3, 5.2 + (d ? 0 : 0.9)], [1.5, 1.1, 2.5], 10))), c: '#6cc257' })), { g: K.sweep([[6, -8, 3], [9, -9.5, 5.4], [11.4, -9, 6.4]], { r: 1.7, seg: seg(10, 3), ring: seg(10, 5) }), c: green }, { g: ball([11.1, -9, 6], 2.1), c: '#6cc257' }, { g: K.sweep([[-8, -8, 3], [-10, -11, 5], [-8.6, -13.4, 7]], { r: 1.6, seg: seg(10, 3), ring: seg(10, 5) }), c: green },
      { g: K.sweep([[9.4, -16.8, 8.2], [10.6, -17, 7], P0, P1], { r: 0.62, seg: seg(24, 6), ring: 6 }), c: '#7a4a2a' }, { g: shade, c: '#e24b3b' }, ribs && { g: ribs, c: '#fff0dc' }, { g: ball(P1.map((v, i) => v + (v - P0[i]) * 0.03), 0.95, 10), c: '#fff0dc' }];
  }
  function tea() { // milk tea with pearls
    const cup = [[0, -19], [6.4, -19], [7.4, -18.4], [7.8, -16.5], [9.9, 5.4], [0, 5.4]], r = (y) => 7.6 + (y + 17) * 0.1, rand = K.rng(4), pearls = K.range(hi ? 40 : 10, (i) => { const a = i * 2.4, y = -16 + (i % 40) / 40 * 9 + rand.range(-0.4, 0.4); return K.mat4({ p: [Math.cos(a) * (r(y) - 0.7), y, Math.sin(a) * (r(y) - 0.7)], s: 1.32 }); });
    const lid = K.lathe([[10.2, 5.2], [11, 5.4], [11.2, 6.6], [10.6, 7.2], [9.6, 11], [7.2, 14], [3.4, 15.6], [2.2, 15.7], [2.2, 15], [3.2, 14.9], [6.8, 13.3], [9, 10.6], [9.9, 7], [10.2, 5.2]], { seg: seg(40, 12) });
    const straw = [[1.4, -2, -0.4], [2.2, 8, -0.8], [3.4, 21, -1.4]];
    return [{ g: K.lathe(cup, { seg: seg(48, 14) }), c: ([, y]) => (y < -8 ? K.mix : null) ?? new C3('#c98d58').lerp(new C3('#f3d9b4'), K.smooth(-12, 3, y)), k: 'gloss', tea: true }, { g: K.merge(...pearls.map((m) => K.ball(1, seg(12, 5)).applyMatrix4(m))), c: '#33201c', k: 'gloss' },
      { g: K.lathe([[0, 5.2], [9.4, 5.2], [9.6, 6.4], [6, 7.4], [2, 7.8], [0, 7.8]], { seg: seg(32, 10) }), c: '#fff3df' }, { g: lid, c: '#eaf4f6', k: 'clear' }, { g: K.lathe([[9.9, 4.9], [11.4, 5], [11.6, 6], [11.2, 6.6], [10, 6.4]], { seg: seg(40, 12) }), c: '#ef6f86' },
      { g: K.sweep(straw, { r: 1.75, raw: true, ring: seg(16, 6) }), c: '#ef6f86' }, hi && { g: K.merge(...K.range(6, (i) => { const t = i / 6, p = K.spline(straw)(0.42 + t * 0.55); return xf(K.torus(1.72, 0.22, { seg: 20, ring: 6 }), { p, r: [96, 4, 0] }); })), c: '#fff3ea' },
      eye(-3.3, -1.6, 9), eye(3.3, -1.6, 9), smile(0, -2.6, 9.5, 1.5, 1.1), blush(-5.6, -3.4, 7.7, 1.4, '#f08a80', [0, -34, 0]), blush(5.6, -3.4, 7.7, 1.4, '#f08a80', [0, 34, 0]),
      { g: K.sweep([[-9, -5, 1.6], [-11.8, -6, 3], [-12.4, -3.6, 4]], { r: (t) => 1.35 + 0.35 * t, seg: seg(12, 3), ring: seg(10, 5) }), c: '#e9c396' }, { g: K.sweep([[9, -5, 1.6], [11.8, -7, 3], [12, -9.2, 3.8]], { r: (t) => 1.35 + 0.35 * t, seg: seg(12, 3), ring: seg(10, 5) }), c: '#e9c396' }, [-3.6, 3.6].map((x) => ({ g: ball([x, -19, 2], [2.6, 1.3, 3.4]), c: '#e9c396' }))];
  }
  function duck() { // ready for the bathtub, and for orbit
    const suit = U(2.4, E([0, -9.6, -0.6], [9.2, 7.4, 9.6]), sdf.capsule([0, -8, -8], [0, -4, -12.4], 3.6, 1.2)), head = E([0, 3.4, 0.6], [8, 7.6, 7.8]), beak = U(0.6, E([0, 2.2, 8.6], [3.9, 1.15, 3.6]), E([0, 0.9, 8.2], [3, 0.9, 2.8]));
    return [{ g: soft(suit, [[-11, 11], [-18, -1], [-15, 10]], cell), c: spray('#f7f6f2', '#cfd6dc', -17, -7) }, { g: soft(head, around(9, -5, 12), cell), c: spray('#ffd23c', '#f0aa1c', -3, 6) }, { g: soft(beak, [[-5, 5], [-1, 4], [4, 13]], cell * 0.8), c: '#f0782a' }, { g: xf(K.torus(7.7, 1.35, { seg: seg(40, 12), ring: seg(12, 5) }), { p: [0, -3.8, 0.4], r: [90, 0, 0] }), c: '#4f8fd0' },
      { g: xf(K.ball(12.2, seg(40, 14)), { p: [0, 4.6, 1.2] }), c: '#dff1fb', k: 'clear' }, eye(-3.7, 5, 7.1, 1.35), eye(3.7, 5, 7.1, 1.35), blush(-5.6, 2.2, 6.2, 1.4, '#f6936a', [0, -40, 0]), blush(5.6, 2.2, 6.2, 1.4, '#f6936a', [0, 40, 0]), hi && { g: line([[0.2, 11, 0.6], [0.8, 12.6, 0.2], [-0.4, 13.6, -0.8]], 0.7), c: '#ffd23c' },
      [-1, 1].map((s) => ({ g: xf(K.ball(1, seg(18, 6)), { p: [s * 8.8, -9.2, -0.6], r: [18, 0, s * -12], s: [2, 4.4, 5.6] }), c: '#e9edf0' })), { g: xf(K.box(6.4, 4.6, 1.4, 0.6, 2), { p: [0, -9.4, 9.0], r: [-6, 0, 0] }), c: '#4f8fd0' }, hi && [['#e8483a', -1.8], ['#ffd23c', 0], ['#5cc27a', 1.8]].map(([c, x]) => ({ g: ball([x, -8.6, 9.75], [0.62, 0.62, 0.4], 10), c, k: 'gloss' })), hi && { g: xf(K.box(4.4, 0.7, 0.5, 0.2, 1), { p: [0, -10.6, 9.75], r: [-6, 0, 0] }), c: '#dfe8f0' },
      { g: xf(K.box(9, 8, 4.4, 1.4, seg(4, 1)), { p: [0, -6.6, -10.2], r: [-14, 0, 0] }), c: '#8b98a5' }, [-2.4, 2.4].map((x) => ({ g: xf(K.cyl(1.5, 2, { r2: 1.9, seg: seg(16, 6) }), { p: [x, -12, -10.8] }), c: '#4a525c' })), [-4.2, 4.2].map((x) => ({ g: ball([x, -17, 3.4], [3.2, 1.25, 4.4]), c: '#f0782a' })), { g: K.sweep([[6, 13.8, 0], [7.4, 18, -0.6]], { r: 0.34, seg: 3, ring: 5, raw: true }), c: '#8b98a5' }, { g: ball([7.5, 18.4, -0.7], 1.15, 12), c: '#e8483a', k: 'gloss' }];
  }
  function cooker() { // the rice is ready
    const pot = K.lathe([[0, -17], [9, -17], [11.8, -16], [13.2, -13], [13.6, -8], [13.4, -3.4], [12.6, -2.2], [11.8, -2.2], [11.4, -4], [0, -4]], { seg: seg(56, 16) }), hinge = { p: [0, -1.6, -12], r: [-58, 0, 0] }, up = (g) => xf(xf(g, { p: [0, 0, 12] }), hinge), rand = K.rng(8);
    const lid = up(K.lathe([[0, -0.6], [11.4, -0.6], [13, 0], [13.2, 1.2], [12, 3], [8.6, 5], [4, 6], [0, 6.2]], { seg: seg(48, 14) })), knob = up(K.lathe([[0, 6], [1.8, 6], [1.6, 7], [2.8, 8], [2.6, 9.2], [0, 9.6]], { seg: seg(20, 7) })), rim = up(xf(K.torus(12.9, 0.5, { seg: seg(48, 12), ring: seg(8, 4) }), { p: [0, 0.6, 0], r: [90, 0, 0] }));
    const mound = (x, z) => -3.4 + 5.6 * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / 132)), grains = K.range(hi ? 150 : 0, () => { const a = rand() * TAU, r = 11 * Math.sqrt(rand()), x = Math.cos(a) * r, z = Math.sin(a) * r; return K.xf(K.ball(1, 7), { p: [x, mound(x, z) + 0.15, z], r: [rand.range(-30, 30), rand() * 360, 0], s: [0.52, 0.5, 1.15] }); });
    return [{ g: pot, c: spray('#7fcabb', '#58a999', -17, -8) }, { g: lid, c: '#fbf1dc' }, { g: knob, c: '#3a4148' }, { g: rim, c: '#c9d0d4' }, { g: xf(K.torus(13.05, 0.55, { seg: seg(56, 14), ring: seg(8, 4) }), { p: [0, -2.9, 0], r: [90, 0, 0] }), c: '#c9d0d4' }, { g: xf(K.ball(1, seg(28, 9)), { p: [0, -3.4, 0], s: [11.4, 5.4, 11.4] }), c: '#fffdf6' }, grains.length && { g: K.merge(...grains), c: '#fffefa' }, { g: ball([0.6, 2.2, 1.4], [2, 1.7, 2]), c: '#d9433a', k: 'gloss' },
      [-1, 1].map((s) => ({ g: xf(K.box(4.4, 2, 5.4, 0.9, seg(3, 1)), { p: [s * 14.6, -6.6, 0] }), c: '#3a4148' })), eye(-4, -8.4, 12.9, 1.3), eye(4, -8.4, 12.9, 1.3), smile(0, -9.6, 13.65, 1.7, 1.3), blush(-7, -10.4, 11.6, 1.6, '#f5a79c', [0, -32, 0]), blush(7, -10.4, 11.6, 1.6, '#f5a79c', [0, 32, 0]), { g: xf(K.box(5.2, 1.6, 1.4, 0.5, 2), { p: [0, -15, 12.3] }), c: '#3a4148' }, { g: ball([3.9, -15, 12.6], 0.55, 8), c: '#ffb13c', k: 'gloss' }, [[-7, -7], [7, -7], [-7, 7], [7, 7]].map(([x, z]) => ({ g: xf(K.cyl(1.7, 1.6, { seg: seg(14, 5) }), { p: [x, -18.4, z] }), c: '#3a4148' }))];
  }
  function shiba() { // wrapped up warm in a dumpling
    const pleat = (p, a) => 0.42 * Math.cos(a * 26) * K.smooth(9, 14, Math.hypot(p[0], p[1] + 7)), skin = (p) => { const a = Math.atan2(p[1] + 7, p[0]); return U(3.4, E([0, -10, 0], [17, 7.4, 9.6]), (q) => { const r = Math.hypot(q[0], q[1] + 7), d = Math.hypot(Math.max(0, Math.abs(r - 13.8) - 2.4), q[2] + 4.4 + (r - 13.8) * 0.3) - 1.25; return q[1] < -9 ? d + (-9 - q[1]) * 0.8 : d; })(p) + pleat(p, a); };
    const head = U(1.4, E([0, 1.6, 2.6], [9, 7.6, 7]), sdf.capsule([-5.4, 6.6, 1], [-7, 11.4, 0.4], 2.7, 0.8), sdf.capsule([5.4, 6.6, 1], [7, 11.4, 0.4], 2.7, 0.8)), muzzle = U(1, E([0, -0.8, 8.4], [3.6, 2.7, 3]), E([-1.4, -1.2, 9], [2, 1.7, 2]), E([1.4, -1.2, 9], [2, 1.7, 2])), fur = '#e58a3a';
    return [{ g: soft(skin, [[-19, 19], [-18, 11], [-11, 11]], cell * 1.08), c: ([, y, z]) => new C3('#f7ead0').lerp(new C3('#e3c493'), K.smooth(-9, -17, y) * 0.8 + (z < -2 ? K.smooth(4, 9, y) * 0.25 : 0)) }, { g: soft(head, [[-10.5, 10.5], [-7, 13], [-6, 11]], cell), c: fur }, { g: soft(patch(head, U(1, E([-5, -2.4, 7], [4.4, 4, 5]), E([5, -2.4, 7], [4.4, 4, 5])), 0.24), [[-11, 11], [-8, 3], [1, 11]], cell), c: white }, { g: soft(muzzle, [[-5, 5], [-5, 3], [4, 12.5]], cell * 0.8), c: white },
      { g: ball([0, 0.9, 11.2], [1.15, 0.85, 0.8], 12), c: ink, k: 'gloss' }, eye(-3.9, 2.6, 8.7, 1.1), eye(3.9, 2.6, 8.7, 1.1), [-3.4, 3.4].map((x) => ({ g: ball([x, 5.7, 8.1], [1.1, 0.75, 0.5], 10), c: white })), smile(0, -1.2, 11.1, 1.7, 1), { g: ball([0, -3.2, 10.5], [1.1, 1.4, 0.6], 10), c: '#ee7f86' }, [-1, 1].map((s) => ({ g: xf(K.ball(1, seg(12, 5)), { p: [s * 6.3, 8.9, 2.4], r: [-6, 0, s * -18], s: [1.3, 2.5, 0.8] }), c: '#f9c9ae' })),
      [-4.6, 4.6].map((x) => ({ g: U && xf(K.ball(1, seg(18, 6)), { p: [x, -6, 8.4], r: [30, 0, 0], s: [2.5, 3.2, 2.2] }), c: white })), hi && [-5.3, -3.9, 3.9, 5.3].map((x) => ({ g: line([[x, -7.6, 10.1], [x, -8.6, 9.7]], 0.25), c: '#c9a184' }))];
  }

  const MAKERS = [[cat, '吐司貓'], [frog, '等雨蛙'], [tea, '珍奶君'], [duck, '太空鴨'], [cooker, '開飯鍋'], [shiba, '水餃柴']], v = new K.THREE.Vector3();
  return MAKERS.map(([make, zh]) => {
    const list = make().flat(3).filter((q) => q && q.g), out = { zh, pvc: [], gloss: [], clear: [] }; let far = 0, low = 1e9;
    for (const q of list) { const col = q.tea ? spray('#f3d9b4', '#c98d58', -13, 3) : q.c; if (q.k !== 'clear') K.tint(q.g, typeof col === 'function' ? col : ((c) => () => c)(new C3(col))); const p = q.g.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); far = Math.max(far, v.length()); low = Math.min(low, v.y); } out[hi || q.k === 'clear' ? q.k ?? 'pvc' : 'pvc'].push(q.g); }
    out.scale = Math.min(1, 22.1 / far); out.far = far; out.low = low * out.scale; // never larger than the inside of the capsule
    for (const k of ['pvc', 'gloss', 'clear']) out[k] = out[k].length ? xf(K.merge(...out[k]), { s: out.scale }) : null;
    return out;
  });
}
