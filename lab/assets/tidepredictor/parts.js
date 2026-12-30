// Shapes used many times: toothed wheels, mitre wheels, the worm, screws, pulleys. Geometry only.
import * as K from '../../kit/index.js';
import { FRAME, SHAFTS, WHEELS } from './train.js'; import { D } from './size.js';
const { cos, sin, PI, min, max, hypot, asin } = Math, TAU = PI * 2, { range, xf, lathe, THREE } = K;
export const join = (...g) => K.merge(...g.flat(9).filter(Boolean));
export const BRASS = [0.72, 0.43, 0.115], GILT = [0.78, 0.5, 0.16], STEEL = [0.5, 0.53, 0.56], BRONZE = [0.55, 0.28, 0.1];   // linear colours for the shared metal of the wheelwork
export const paint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const turned = (p, seg = 24, o) => lathe(p, { seg, ...o });
/** Round bar along an axis from a to b. */
export const bar = (dir, at, a, b, r, seg = 12, bevel = 0) => { const g = K.cyl(r, Math.abs(b - a), { seg, bevel }), p = at.slice(); p['xyz'.indexOf(dir)] = min(a, b); return xf(g, { r: dir === 'y' ? [0, 0, 0] : dir === 'x' ? [0, 0, -90] : [90, 0, 0], p }); };
const arc = (r, a, b, n) => range(n, (i) => { const t = K.lerp(a, b, i / (n - 1)); return [r * cos(t), r * sin(t)]; });
/** Toothed wheel in the plane of x and y, four points to a tooth (tooth 0 at +x), with spokes when there is room. */
export function wheel(N, m, { t = 6, spokes = null, hub = 11, tooth: [wr, wt] = [0.31, 0.13] } = {}) {
  const r = N * m / 2, p = TAU / N, ra = r + 0.92 * m, rf = r - 1.12 * m, out = range(N).flatMap((i) => [[rf, -wr], [ra, -wt], [ra, wt], [rf, wr]].map(([q, f]) => [q * cos((i + f) * p), q * sin((i + f) * p)])), n = spokes ?? (r > 46 ? 6 : r > 27 ? 5 : 0), holes = [];
  const ri = hub, ro = rf - 3.4 - r * 0.03; if (n) for (let i = 0; i < n; i++) { const a = i / n * TAU, b = a + TAU / n, si = 2.9, so = 2.1, c = max(4, Math.round(26 / n)); holes.push([...arc(ro, a + asin(so / ro), b - asin(so / ro), c), ...arc(ri, a + asin(si / ri), b - asin(si / ri), 4).reverse()]); }
  return K.extrude(out, t, { holes, crease: 24 });
}
/** Mitre wheel in the plane of x and y: big end at z = 0, teeth running to a point at z = R. */
export function mitre(n = D.bevel.n, R = D.bevel.r) { const m = 2 * R / n, f = 7, g = wheel(n, m, { t: f, spokes: 0, tooth: [0.27, 0.07] }); K.warp(g, ([x, y, z]) => { const u = z + f / 2, k = 1 - u / R, r = hypot(x, y), d = max(-1.3 * m, min(0, r - R) + max(0, r - R)); return [x * k, y * k, u + (r > R - 1.6 * m ? d * k : -1.3 * m * k)]; }, 30); return join(g, xf(K.cyl(9, 6, { seg: 18, r2: 11 }), { r: [90, 0, 0], p: [0, 0, -7] })); }
/** Turns a geometry made round z into one round any axis, so that its +x becomes the first direction of FRAME. */
export const along = (g, dir) => { const [a, b] = FRAME[dir].map((v) => new THREE.Vector3(...v)); return g.applyMatrix4(new THREE.Matrix4().makeBasis(a, b, new THREE.Vector3().crossVectors(a, b))); };
/** All wheels and the arbor of one shaft, in the frame of the shaft (its point `at` is the origin), ready to be turned about the shaft. */
export function shaftGeometry(id, { r = 4.2, seg = 12, extra = [] } = {}) {
  const s = SHAFTS[id], i = 'xyz'.indexOf(s.dir), o = [0, 0, 0], out = [paint(bar(s.dir, o, s.from - s.at[i], s.to - s.at[i], r, seg, 0.6), STEEL)];
  for (const w of WHEELS.filter((q) => q.on === id)) { const bevel = w.kind === 'bevel', g = bevel ? mitre() : join(wheel(w.n, w.m), xf(K.cyl(7.5, 11, { seg: 16, bevel: 0.8 }), { r: [90, 0, 0], p: [0, 0, -5.5] })); g.rotateZ(bevel && w.tip < 0 ? -w.tooth : w.tooth); if (bevel && w.tip < 0) { g.rotateX(PI); } along(g, s.dir); const p = [0, 0, 0]; p[i] = w.c[i] - s.at[i]; out.push(paint(g.translate(...p), bevel ? BRONZE : w.n % 2 ? BRASS : GILT)); }
  return join(...out, ...extra);
}
/** One-start worm along x, right-handed; its thread crosses the middle of a gap at x = 0 on the +z side. */
export function worm(L, r, pitch) { const turns = L / pitch, n = Math.ceil(turns * 14), path = range(n + 1, (i) => { const x = -L / 2 + L * i / n, a = PI / 2 + (x - pitch / 2) / pitch * TAU; return [x, r * cos(a), r * sin(a)]; }); return join(xf(K.cyl(r - 1.1, L + 8, { seg: 18, bevel: 0.8 }), { r: [0, 0, -90], p: [-L / 2 - 4, 0, 0] }), K.sweep(path, { r: 0.95, ring: 8, raw: true })); }
/** Slotted screw head on the plane z = 0. */
export const screw = (x, y, z, r = 3.4, a = 0.4) => join(xf(turned([[r, 0], [r, r * 0.35], [r * 0.75, r * 0.62], [0, r * 0.68]], 12), { r: [90, 0, 0], p: [x, y, z] }), xf(K.box(r * 1.5, r * 0.24, 0.3), { r: [0, 0, a * 180 / PI], p: [x, y, z + r * 0.68] }));
/** Milled nut round z, bottom at z = 0. */
export const nut = (r, h, n = 20) => K.extrude(range(n * 2, (i) => { const a = i / (n * 2) * TAU, q = i % 2 ? r : r * 0.92; return [q * cos(a), q * sin(a)]; }), h, { bevel: 0.5, bevelSeg: 1, center: false });
/** Grooved pulley round z with five spokes; the cord lies at radius r. */
export function pulley(r, w) { const h = w / 2, rim = turned([[r - 5, -h], [r + 3, -h], [r + 3.2, -h + 1.4], [r - 1.3, -1.2], [r - 1.3, 1.2], [r + 3.2, h - 1.4], [r + 3, h], [r - 5, h], [r - 5, -h]], 48, { crease: 28 }), arms = range(5, (i) => { const g = K.loft([-1, 1].map((s) => K.superellipse(s < 0 ? 3.4 : 2.5, 2, 2.4, 10).map(([u, v]) => [u, s < 0 ? 7 : r - 4, v])), { n: 4, caps: false, linear: true }); return g.rotateZ(i * TAU / 5); }); return join(xf(rim, { r: [90, 0, 0] }), arms, xf(K.cyl(8.5, w + 3, { seg: 20, bevel: 1 }), { r: [90, 0, 0], p: [0, 0, -(w + 3) / 2] })); }
/** Half a turn of cord over a pulley: up = over the top. */
export const wrap = (r, t, up) => { const g = K.torus(r, t, { seg: 26, ring: 8, arc: PI }); return up ? g : g.rotateZ(PI); };
/** Writes uv so that a square picture covers x, y from -w/2 to w/2. */
export const project = (g, w, h = w, cx = 0, cy = 0, [u0, v0, u1, v1] = [0, 0, 1, 1]) => { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = u0 + (u1 - u0) * ((p.getX(i) - cx) / w + 0.5); uv[i * 2 + 1] = v0 + (v1 - v0) * ((p.getY(i) - cy) / h + 0.5); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
export const shape = (outline, holes = [], z = 0) => { const g = K.flat(outline, holes); if (!g.index) g.setIndex(range(g.attributes.position.count)); return g.translate(0, 0, z); };
/** A narrow raised line along an outline on the plate (gold lining). */
export const lining = (pts, w, z) => { const n = pts.length, off = (s) => pts.map((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = hypot(...u) || 1, lv = hypot(...v) || 1, k = [u[1] / lu + v[1] / lv, -u[0] / lu - v[0] / lv], l = hypot(...k) || 1; return [p[0] + k[0] / l * s, p[1] + k[1] / l * s]; }); return K.grid([[-w / 2, 0], [-w / 2 + 0.3, 0.7], [w / 2 - 0.3, 0.7], [w / 2, 0]].map(([s, h]) => off(s).map(([x, y]) => [x, y, z + h])), { closeV: true }); };
