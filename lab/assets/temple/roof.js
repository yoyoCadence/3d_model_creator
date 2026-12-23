// The roof. Nothing here has a height of its own: tiles, boards, verges, ridges and walls all ask roofY() and ridgeTop() in sheet.js.
import * as K from '../../kit/index.js';
import { D, roofY, ridgeTop, ridgeBottom, fork, courses } from './sheet.js';
import { run } from './carving.js';
const { THREE, lerp, clamp, range, TAU } = K;

/** Frame on the tile bed: +y stands on the slope, +z runs down it. side: 1 front, -1 back. */
export function onRoof(r, x, z, { up = 0, along = 0, s = 1, plumb = false } = {}) {
  const e = 0.01, k = z < 0 ? -1 : 1, fx = (roofY(r, x + e, z) - roofY(r, x - e, z)) / (2 * e), fz = (roofY(r, x, z + e) - roofY(r, x, z - e)) / (2 * e), n = new THREE.Vector3(-fx, 1, -fz).normalize(), t = new THREE.Vector3(0, fz * k, k).normalize();
  const p = new THREE.Vector3(x, roofY(r, x, z), z).addScaledVector(n, up).addScaledVector(t, along);
  return plumb ? K.mat4({ p, y: new THREE.Vector3(-fx, 1, 0), up: [0, 0, k], s }) : K.mat4({ p, y: n, up: t, s });
}

// ---- single tiles, a few dozen triangles each, laid from z = 0 (upper end) to z = len
function coverTile(R, len, seg) { // half pipe with a lip at the lower end, slightly wider there so that courses overlap
  const arc = (q, z, y) => range(seg + 1, (i) => { const a = Math.PI * i / seg; return [Math.cos(a) * q, y + Math.sin(a) * q * 0.94, z]; });
  return K.merge(K.grid([arc(R * 0.9, 0, 0), arc(R, len, 0.012)], { flip: true }), K.grid([arc(R, len, 0.012), arc(R * 0.74, len, 0.01)], { flip: true }));
}
function panTile(w, len, seg) { const arc = (q, z, y) => range(seg + 1, (i) => { const a = lerp(-1, 1, i / seg); return [a * w / 2 * q, y + 0.042 * a * a, z]; }); return K.merge(K.grid([arc(1, 0, -0.012), arc(1, len, 0.012)]), K.grid([arc(1, len, 0.012), arc(1, len, -0.012)])); }
function endDisc(R, seg) { const g = K.lathe([[0, 0.026], [R * 0.3, 0.02], [R * 0.36, 0.008], [R * 0.74, 0.008], [R * 0.82, 0.026], [R, 0.022], [R, -0.03]], { seg, crease: 25 }); return K.xf(g, { r: [90, 0, 0] }); } // face towards +z
function dripTile(w) { // pointed apron that throws the water clear
  const o = [[-0.5, 0.02], [-0.42, -0.2], [-0.26, -0.42], [-0.13, -0.52], [0, -0.82], [0.13, -0.52], [0.26, -0.42], [0.42, -0.2], [0.5, 0.02], [0.25, -0.05], [0, -0.075], [-0.25, -0.05]].map(([x, y]) => [x * w, y * w]);
  return K.extrude(o, 0.018, { crease: 20 });
}
/** All tiles of one roof, both slopes. colour(rand) gives each tile its own glaze. */
export function tiles(r, n, mat, seed) {
  const R = D.tile.r, L = D.tile.len, xs = courses(r), pitch = xs[1] - xs[0], rand = K.rng(seed), base = new THREE.Color('#c4481c'), dark = new THREE.Color('#8f2c10'), light = new THREE.Color('#df6a2b');
  const glaze = (z) => { const q = rand(); const c = base.clone().lerp(q < 0.3 ? dark : light, q < 0.3 ? rand() * 0.5 : rand() * 0.55); return c.lerp(dark, 0.18 * (1 - Math.abs(z) / r.run)); }; // a little darker near the ridge, where the rain does not reach
  const cover = [], pan = [], disc = [], drip = [], count = Math.round(r.run * 1.1 / L), step = (r.run - 0.05) / count;
  for (const k of [1, -1]) xs.forEach((x, i) => {
    for (let j = 0; j < count; j++) { const z = k * (0.05 + j * step), jit = rand.range(-0.006, 0.006); cover.push({ m: onRoof(r, x + jit, z, { up: 0.03 }), color: glaze(z) }); if (i) pan.push({ m: onRoof(r, x - pitch / 2 + jit, z, { up: 0.012 }), color: glaze(z).multiplyScalar(0.8) }); }
    disc.push({ m: onRoof(r, x, k * r.run, { up: 0.05, along: 0.03 }), color: light }); if (i) drip.push({ m: onRoof(r, x - pitch / 2, k * r.run, { up: 0.0, along: 0.03, plumb: true }), color: base });
  });
  const len = step * 1.17; // slope is longer than its plan
  return [K.instances(coverTile(R, len, n(7, 4)), mat, cover, 'cover'), K.instances(panTile(pitch - R * 1.1, len, n(4, 2)), mat, pan, 'pan'), K.instances(endDisc(R * 1.18, n(14, 8)), mat, disc, 'discs'), K.instances(dripTile(pitch - R * 0.7), mat, drip, 'drips')];
}
/** Boarding under the tiles, as one closed body. */
export function deck(r, n) {
  const N = n(26, 10), M = n(40, 14), x0 = r.x0 + 0.03, x1 = r.x1 - 0.03, zE = r.run - 0.04, X = range(N, (i) => lerp(x0, x1, i / (N - 1)));
  return run(range(M, (j) => { const z = lerp(-zE, zE, j / (M - 1)); return [...X.map((x) => [x, roofY(r, x, z) + 0.004, z]), ...X.slice().reverse().map((x) => [x, roofY(r, x, z) - 0.11, z])]; }), { crease: 40, caps: false });
}
/** The fascia along each eave: a thin painted board, and the lip that closes the deck. */
export function fascia(r, n, off = 0, h = [-0.17, 0.0], t = 0.03) {
  return K.merge(...[1, -1].map((k) => run(range(n(30, 10), (i) => { const x = lerp(r.x0, r.x1, i / (n(30, 10) - 1)), y = roofY(r, x, r.run), z = k * (r.run + off - 0.05); return [[x, y + h[0], z], [x, y + h[1], z], [x, y + h[1], z + k * t], [x, y + h[0], z + k * t]]; }))));
}
/** Rafter tails under the eaves: one per tile course. */
export function rafters(r, z0) { const L = r.run - z0 - 0.05, g = K.box(0.075, 0.085, L); return [g, [1, -1].flatMap((k) => courses(r).map((x) => onRoof(r, x, k * (z0 + L / 2), { up: -0.155 })))]; }

/** A strip that follows the slope at a fixed x: verge ridges, gable mouldings. section: [[dx, dy], …] round the cross-section. */
export function alongSlope(r, x, section, n, { z0 = -r.run, z1 = r.run, at = null } = {}) {
  const N = n(36, 12); return run(range(N, (i) => { const z = lerp(z0, z1, i / (N - 1)), y = roofY(r, at ?? x, z); return section.map(([dx, dy]) => [x + dx, y + dy, z]); }));
}

/** Main ridge. dir 0: both ways from the middle; 1 or -1: outwards from the raised roof. Returns { mortar, field, line }. */
export function ridge(q, r, dir, n) {
  const mirror = dir < 0 ? -1 : 1, lo = dir ? q.from : -q.tip, X = (N, a, b) => range(N, (i) => lerp(a, b, i / (N - 1))), px = (x) => mirror * x, v = (x) => clamp((Math.abs(x) - q.edge) / (q.tip - q.edge));
  const e0 = dir ? q.from : -q.edge, base = X(n(40, 14), e0, q.edge);
  // seat: a moulded course bedded on the tiles
  const seat = run(base.map((x) => { const y = ridgeBottom(q, r, x) - 0.03, a = 0.17, b = 0.135; return [[px(x), y, a], [px(x), y + 0.08, a], [px(x), y + 0.1, b], [px(x), y + 0.15, b], [px(x), y + 0.15, -b], [px(x), y + 0.1, -b], [px(x), y + 0.08, -a], [px(x), y, -a]]; }));
  const tails = dir ? [1] : [1, -1];
  // field: the tall middle band, ends in a cove under the tail
  const inTail = (x) => ridgeTop(q, x) - 0.09 - ridgeBottom(q, r, x) > 0.012, fx = X(n(72, 24), lo, q.tip).filter(inTail), h = q.w / 2;
  const field = run(fx.map((x) => { const y0 = ridgeBottom(q, r, x) + (Math.abs(x) < q.edge ? 0.08 : 0), y1 = ridgeTop(q, x) - 0.08, w = h * lerp(1, 0.55, v(x)); return [[px(x), y0, w], [px(x), y1, w], [px(x), y1, -w], [px(x), y0, -w]]; }));
  // cap: a front half and a back half that lie together over the ridge and part beyond the eave: the swallowtail
  const cap = [], line = [], cx = K.even(X(200, lo, q.tip).map((x) => [x, ridgeTop(q, x)]), n(92, 30)).map((p) => p[0]);
  for (const k of [1, -1]) {
    const wide = (x) => lerp(0.165, 0.012, v(x) ** 1.15), deep = (x) => lerp(0.115, 0.018, v(x) ** 1.1), zi = (x) => fork(v(x)), top = (x) => ridgeTop(q, x);
    cap.push(run(cx.map((x) => { const a = zi(x), b = a + wide(x), y = top(x), d = deep(x), c = Math.min(0.02, d * 0.3); return [[px(x), y - d, k * a], [px(x), y - d, k * (b - c * 1.6)], [px(x), y - d * 0.62, k * (b - c * 1.6)], [px(x), y - d * 0.5, k * b], [px(x), y - c, k * b], [px(x), y, k * (b - c)], [px(x), y, k * a]]; }), { crease: 24 }));
    line.push(K.sweep(cx.map((x) => [px(x), top(x) - deep(x) * 0.27, k * (zi(x) + wide(x) + 0.002)]), { r: (t) => { const x = lerp(lo, q.tip, t); return 0.013 * (1 - 0.6 * v(x)); }, seg: n(90, 30), ring: 5, raw: true }));
  }
  // scroll that fills the cove below each tail
  for (const s of tails) { const x = q.edge + 0.02, y0 = ridgeBottom(q, r, q.edge) + 0.02, y1 = ridgeTop(q, q.edge) - 0.12; line.push(K.sweep([[x + 0.02, y0, 0], [x + 0.11, y0 + (y1 - y0) * 0.18, 0], [x + 0.09, y0 + (y1 - y0) * 0.5, 0], [x + 0.16, y0 + (y1 - y0) * 0.86, 0], [x + 0.3, ridgeTop(q, x + 0.3) - 0.1, 0]].map(([a, b, c]) => [px(a * s), b, c]), { r: (t) => 0.04 * (1 - t * 0.5), seg: 16, ring: 6 })); }
  return { mortar: K.merge(seat, ...cap), field, line: K.merge(...line) };
}
