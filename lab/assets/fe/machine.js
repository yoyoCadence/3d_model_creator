// Machined parts the kit does not have: a drum with radial holes, hexagon turnings with a bore, stamped lettering, pipe threads.
import * as K from '../../kit/index.js';
const { TAU, range, grid, lathe, merge, xf, THREE } = K;

/** Lays a part turned about y along x (+y becomes +x). */
export const alongX = (g, x = 0) => xf(g, { r: [0, 0, -90], p: [x, 0, 0] });
/** Turns every triangle so that it looks where want([x, y, z]) points; set: also use that direction as the normal. */
export function facing(g, want, set = true) {
  const p = g.attributes.position, n = g.attributes.normal, i = g.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let k = 0; k < i.length; k += 3) { a.fromBufferAttribute(p, i[k]); b.fromBufferAttribute(p, i[k + 1]).sub(a); c.fromBufferAttribute(p, i[k + 2]).sub(a); const w = want([0, 1, 2].map((d) => (p.getComponent(i[k], d) + p.getComponent(i[k + 1], d) + p.getComponent(i[k + 2], d)) / 3)); b.cross(c); if (b.x * w[0] + b.y * w[1] + b.z * w[2] < 0) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]; }
  if (set) for (let k = 0; k < p.count; k++) { const w = want([p.getX(k), p.getY(k), p.getZ(k)]), l = Math.hypot(...w) || 1; n.setXYZ(k, w[0] / l, w[1] / l, w[2] / l); }
  else g.computeVertexNormals();
  return g;
}
/** Flat face at x with holes, looking to +x or -x. outline and holes are lists of [z, y]. uv: millimetres / size, middle at 0.5. */
export function plateFace(x, dir, outline, holes = [], size = 260) {
  const g = K.flat(outline, holes), p = g.attributes.position, uv = g.attributes.uv;
  for (let k = 0; k < p.count; k++) { const z = p.getX(k), y = p.getY(k); p.setXYZ(k, x, y, z); uv.setXY(k, z / size + 0.5, y / size + 0.5); }
  return facing(g, () => [dir, 0, 0]);
}

/**
 * Cylinder about x with radial holes at the top and the bottom (or only where taps says), a clean mesh without booleans: round each hole
 * the surface is a patch from the hole edge to a rectangle, the rest is plain. sign +1: seen from outside, -1: a bore.
 * Angles run from +y towards +z. Returns { geo, thetas }: hand thetas to holeWall and the edges meet exactly.
 */
export function drum(r, x0, x1, { xc, hole, taps = [0, Math.PI], half = 15, cells = 8, sign = 1, n = 96 }) {
  const H = half * K.RAD, at = (f, x) => [x, r * Math.cos(f), r * Math.sin(f)], out = [], edge = [], nu = Math.max(3, Math.round((x1 - x0) / 8));
  for (let i = 0; i < cells; i++) edge.push([-H + 2 * H * i / cells, x0]); for (let i = 0; i < nu; i++) edge.push([H, x0 + (x1 - x0) * i / nu]); for (let i = 0; i < cells; i++) edge.push([H - 2 * H * i / cells, x1]); for (let i = 0; i < nu; i++) edge.push([-H, x1 - (x1 - x0) * i / nu]);
  const thetas = edge.map(([f, x]) => Math.atan2(r * f, x - xc)), want = ([, y, z]) => [0, y * sign, z * sign];
  const wrapUV = (g, mid) => { const p = g.attributes.position, uv = g.attributes.uv; for (let k = 0; k < p.count; k++) { let f = Math.atan2(p.getZ(k), p.getY(k)) - mid; f -= TAU * Math.round(f / TAU); uv.setXY(k, (f + mid) / TAU, (p.getX(k) - x0) / (x1 - x0)); } return g; };
  for (const c of taps) out.push(wrapUV(facing(grid(range(6, (k) => edge.map(([f, x], j) => { const t = (k / 5) ** 1.3, q = Math.asin(hole * Math.sin(thetas[j]) / r); return at(c + K.lerp(q, f, t), K.lerp(xc + hole * Math.cos(thetas[j]), x, t)); })), { closeV: true }), want), c));
  taps.forEach((c, i) => { const a = c + H, b = (taps[i + 1] ?? taps[0] + TAU) - H, m = Math.max(2, Math.round((b - a) / TAU * n)); out.push(wrapUV(facing(grid([x0, x1].map((x) => range(m + 1, (j) => at(a + (b - a) * j / m, x)))), want), (a + b) / 2)); });
  return { geo: merge(...out), thetas };
}
/** Wall of a radial hole. rows: [[distance from the axis, radius], …]; the first and the last lie on the two drums. */
export function holeWall(c, xc, thetas, rows) {
  const e = [Math.cos(c), Math.sin(c)], t = [-Math.sin(c), Math.cos(c)];
  const strips = rows.slice(1).map((b, i) => { const a = rows[i], ring = ([R, h], on) => thetas.map((q) => { const s = h * Math.sin(q), d = on ? Math.sqrt(R * R - s * s) : R; return [xc + h * Math.cos(q), e[0] * d + t[0] * s, e[1] * d + t[1] * s]; }); return facing(grid([ring(a, i === 0), ring(b, i === rows.length - 2)], { closeV: true }), ([x, y, z]) => { const s = y * t[0] + z * t[1]; return [xc - x, -s * t[0], -s * t[1]]; }); });
  return merge(...strips);
}

/** Turned part with hexagon stretches, axis y. rows: [r, y] round or [af, y, 'hex']; bottom to top on the outside, then back down the bore. */
export function turnHex(rows, seg = 48) {
  const ring = ([r, y, hex]) => range(seg, (j) => { const a = TAU * j / seg, q = ((a % (TAU / 6)) + TAU / 6) % (TAU / 6) - TAU / 12, R = hex ? r / 2 / Math.cos(q) : r; return [R * Math.cos(a), y, -R * Math.sin(a)]; });
  return K.soften(merge(...rows.slice(1).map((b, i) => grid([ring(rows[i]), ring(b)], { closeV: true, flip: true }))), 24);
}
/** The rows of one hexagon between two heights, with its chamfers. */
export const hexRows = (af, y0, y1) => [[af * 0.485, y0], [af, y0 + af * 0.055, 'hex'], [af, y1 - af * 0.055, 'hex'], [af * 0.485, y1]];

/** Pipe nipple with a tapered thread at both ends and a real bore, axis y from 0 to L. */
export function nipple({ d = 21.3, bore = 13.9, L = 76.2, pitch = 1.814, len = 17, seg = 20 }) {
  const ys = [...range(21, (i) => len * i / 20), ...range(3, (i) => len + (L - 2 * len) * (i + 1) / 4), ...range(21, (i) => L - len + len * i / 20)], dep = 1.0;
  const skin = grid(ys.map((y) => range(seg, (j) => { const a = TAU * j / seg, e = Math.min(y, L - y), on = K.clamp((len - e) / 2), w = (((y / pitch - j / seg) % 1) + 1) % 1, k = (1 - Math.abs(2 * w - 1)) * K.clamp(e / 1.2), r = d / 2 - on * ((len - e) / 32 + dep * (1 - k)); return [r * Math.cos(a), y, -r * Math.sin(a)]; })), { closeV: true, flip: true });
  const e = d / 2 - len / 32 - dep; return merge(skin, lathe([[bore / 2, 0], [e, 0]], { seg }), lathe([[e, L], [bore / 2, L]], { seg }), lathe([[bore / 2, L], [bore / 2, 0]], { seg }));
}
/** Slab bent round the x axis, a closed solid: radii r0 < r1, from x0 to x1, angles f0 to f1 (from +y towards +z). */
export function arcSlab(r0, r1, x0, x1, f0, f1, n = 28) {
  const P = (r, f, x) => [x, r * Math.cos(f), r * Math.sin(f)], F = range(n + 1, (i) => f0 + (f1 - f0) * i / n), S = (r, sg) => facing(grid([x0, x1].map((x) => F.map((f) => P(r, f, x)))), ([, y, z]) => [0, sg * y, sg * z]), E = (x, sg) => facing(grid([r0, r1].map((r) => F.map((f) => P(r, f, x)))), () => [sg, 0, 0]), C = (f, sg) => facing(grid([r0, r1].map((r) => [x0, x1].map((x) => P(r, f, x)))), () => [0, -Math.sin(f) * sg, Math.cos(f) * sg]);
  return merge(S(r1, 1), S(r0, -1), E(x0, -1), E(x1, 1), C(f0, -1), C(f1, 1));
}

/**
 * Stamped lettering. draw(g, W, H) paints the marks in black on white. Returns { map, normalMap }: the marks are sunk and a little darker.
 * grain(x, y) in pixels adds a machining pattern of the same surface.
 */
export function stamp(W, H, draw, { base = '#ffffff', ink = '#4a5055', depth = 3, blur = 1.4, grain = null } = {}) {
  const src = K.canvas(W, H, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = g.strokeStyle = '#000'; g.filter = `blur(${blur}px)`; draw(g, W, H); g.filter = 'none'; }), px = src.getContext('2d').getImageData(0, 0, W, H).data;
  const deep = (x, y) => 1 - px[(y * W + x) * 4] / 255, b = K.rgb(base), i = K.rgb(ink);
  const nor = K.normals(W, H, (u, v) => { const x = Math.round(u * W), y = Math.round(v * H); return -deep(x, y) + (grain ? grain(x, y) / depth : 0); }, depth);
  const col = K.canvas(W, H, (g) => { const im = g.createImageData(W, H), d = im.data; for (let k = 0; k < W * H; k++) { const t = 0.8 * (1 - px[k * 4] / 255); for (let c = 0; c < 3; c++) d[k * 4 + c] = 255 * K.lerp(b[c], i[c], t); d[k * 4 + 3] = 255; } g.putImageData(im, 0, 0); });
  return { map: K.texture(col, { color: true }), normalMap: K.texture(nor) };
}
/** Normal map of a faced surface: fine rings about the middle of the picture. */
export function rings(size = 1024, count = 210, strength = 0.5) {
  const n = K.noise(5); return K.texture(K.normals(size, size, (u, v) => { const r = Math.hypot(u - 0.5, v - 0.5) * 2; return 0.5 + 0.5 * Math.sin(r * count * Math.PI + n(r * 40) * 2) * (0.6 + 0.4 * n(r * 23, 7)); }, strength), { wrap: false });
}
