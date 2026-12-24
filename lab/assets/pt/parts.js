// Geometry helpers for the transmitter: castings from distance fields with bored passages, drilled plates, lugged covers, hollow tubes, membranes.
import * as K from '../../kit/index.js';
const { THREE, TAU, range, clamp, lathe, merge, xf, sdf, grid } = K;

/** Colour a solid gets where the section plane cuts it. */
export const cut = (o, color) => { o.traverse((q) => { if (q.isMesh) q.userData.cut = color; }); return o; };

// ---- distance fields: cylinders along the three axes with rounded rims. c = the two other coordinates of the axis.
const rod = (R, a, b, k, rad, ax) => (p) => { const u = rad(p) - R + k, v = Math.max(a - ax(p), ax(p) - b) + k; return Math.min(Math.max(u, v), 0) + Math.hypot(Math.max(u, 0), Math.max(v, 0)) - k; };
export const cylX = (R, a, b, [y, z] = [0, 0], k = 0.1) => rod(R, a, b, k, (p) => Math.hypot(p[1] - y, p[2] - z), (p) => p[0]);
export const cylY = (R, a, b, [x, z] = [0, 0], k = 0.1) => rod(R, a, b, k, (p) => Math.hypot(p[0] - x, p[2] - z), (p) => p[1]);
export const cylZ = (R, a, b, [x, y] = [0, 0], k = 0.1) => rod(R, a, b, k, (p) => Math.hypot(p[0] - x, p[1] - y), (p) => p[2]);
export const cone = (r0, r1, a, b) => (p) => { const t = clamp((p[1] - a) / (b - a)); return Math.max(Math.hypot(p[0], p[2]) - r0 - (r1 - r0) * t, a - p[1], p[1] - b); };

/** Meshes a field and pulls every vertex exactly onto the surface, so machined faces come out flat and bores round. */
export function casting(f, bounds, cell, uv = 60) {
  const g = K.sdfMesh(f, bounds, cell), P = g.attributes.position, N = g.attributes.normal, e = cell * 0.22, p = [0, 0, 0];
  const slope = (q) => { const d = [0, 1, 2].map((k) => { const a = [...q], b = [...q]; a[k] += e; b[k] -= e; return f(a) - f(b); }), l = Math.hypot(...d) || 1; return d.map((v) => v / l); };
  for (let i = 0; i < P.count; i++) { p[0] = P.getX(i); p[1] = P.getY(i); p[2] = P.getZ(i); let n; for (let k = 0; k < 3; k++) { n = slope(p); const d = clamp(f(p), -cell, cell); for (let j = 0; j < 3; j++) p[j] -= n[j] * d; } n = slope(p); P.setXYZ(i, ...p); N.setXYZ(i, ...n); }
  return K.boxUV(g, uv);
}

/** Rounded rectangular plate from y0 to y1 with turned holes: holes = [{ x, z, prof: [[r, y], …] bottom to top }]. A profile that ends on r = 0 is a blind hole. */
export function drilled(w, d, r, y0, y1, bevel, holes, { seg = 28 } = {}) {
  const base = K.rrect(w - 2 * bevel, d - 2 * bevel, Math.max(0.5, r - bevel), 6), face = (y, up) => { const list = holes.filter((h) => (up ? h.prof.at(-1) : h.prof[0])[0] > 0 && Math.abs((up ? h.prof.at(-1) : h.prof[0])[1] - y) < 1e-6).map((h) => K.circlePts((up ? h.prof.at(-1) : h.prof[0])[0], seg, h.x, up ? -h.z : h.z)); return xf(K.flat(base, list), { r: [up ? -90 : 90, 0, 0], p: [0, y, 0] }); };
  return merge(K.mould(base, [[0, y0], [bevel, y0 + bevel], [bevel, y1 - bevel], [0, y1]], { cap: false }), face(y0, false), face(y1, true), ...holes.map((h) => xf(lathe(h.prof.slice().reverse(), { seg }), { p: [h.x, 0, h.z] })));
}

/** Lathe whose radius swells into eight finger lugs: profile [[r, y, k], …], k = how much of the lug this point takes (0 … 1). */
export function lugged(profile, lugs = 8, h = 2.2, seg = 128) {
  const lug = (a) => { const q = clamp((Math.cos(a * lugs) + 0.25) / 0.5); return h * q * q * (3 - 2 * q); }, runs = [[profile[0]]];
  for (let i = 1; i < profile.length; i++) { runs.at(-1).push(profile[i]); if (i < profile.length - 1) { const [a, b, c] = [profile[i - 1], profile[i], profile[i + 1]], u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - b[1], c[0] - b[0]); if (Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u))) > 0.5) runs.push([b]); } }
  return merge(...runs.map((r) => grid(r.map(([rad, y, k = 0]) => range(seg, (j) => { const a = TAU * j / seg, q = rad + k * lug(a); return [q * Math.cos(a), y, -q * Math.sin(a)]; })), { closeV: true, flip: true })));
}
/** Ring grooves that read as a thread in the cut and on the bench: points for a lathe profile from y0 to y1. */
export const ribs = (r, y0, y1, pitch = 1.6, depth = 0.7) => { const n = Math.max(2, Math.round(Math.abs(y1 - y0) / pitch)); return range(n, (i) => [[r - depth, y0 + (y1 - y0) * i / n], [r, y0 + (y1 - y0) * (i + 0.5) / n]]).flat(); };

/** Tube with a real wall along a path of points. */
export function tubeWall(path, ro, ri, { seg = 60, ring = 20, raw = false } = {}) {
  const o = K.sweep(path, { r: ro, seg, ring, caps: false, raw }), i = K.sweep(path, { r: ri, seg, ring, caps: false, raw }), x = i.index.array, n = i.attributes.normal.array; for (let k = 0; k < x.length; k += 3) [x[k + 1], x[k + 2]] = [x[k + 2], x[k + 1]]; for (let k = 0; k < n.length; k++) n[k] = -n[k];
  const row = (g, last) => { const p = g.attributes.position, W = ring + 1, s = last ? p.count - W : 0; return range(W, (j) => [p.getX(s + j), p.getY(s + j), p.getZ(s + j)]); };
  return merge(o, i, grid([row(o, false), row(i, false)]), grid([row(i, true), row(o, true)]));
}

/** Thin disc (axis y, rim at radius R) whose middle can be pushed along y: a skin on two bones, one held by the rim, one in the middle. keep: y above which nothing moves. */
export function membrane(g, R, material, name, keep = Infinity) {
  const P = g.attributes.position, n = P.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const r = Math.min(1, Math.hypot(P.getX(i), P.getZ(i)) / R), w = P.getY(i) > keep ? 0 : (1 - r * r) ** 2; si.set([0, 1, 0, 0], i * 4); sw.set([1 - w, w, 0, 0], i * 4); }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const rimBone = new THREE.Bone(), mid = new THREE.Bone(), m = new THREE.SkinnedMesh(g, material); rimBone.name = `${name}_rim`; mid.name = `${name}_mid`; rimBone.add(mid); m.name = name; m.add(rimBone); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton([rimBone, mid])); m.frustumCulled = false;
  return { mesh: m, mid };
}
/** Disc with rings of small waves, closed, radii shared by both faces so that a membrane bends evenly. */
export const wavy = (R, t, amp = 0.22, waves = 3) => { const N = 24, y = (r) => (r > 0.25 * R && r < 0.9 * R ? amp * Math.sin((r / R - 0.25) / 0.65 * waves * TAU) : 0), q = range(N + 1, (i) => R * i / N); return merge(lathe([...q.map((r) => [r, y(r) - t / 2]), [R, t / 2]], { seg: 40 }), lathe(q.slice().reverse().map((r) => [r, y(r) + t / 2]), { seg: 40 })); };

/** Seven-segment figure. */
export function digits(g, text, x, y, w, h, gap) {
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' }, t = h * 0.13, bar = (x0, y0, x1, y1) => { const v = Math.abs(x1 - x0) < 1e-6, k = t / 2; g.beginPath(); for (const [a, b] of v ? [[0, 0], [k, k], [k, -k + (y1 - y0)], [0, y1 - y0], [-k, -k + (y1 - y0)], [-k, k]] : [[0, 0], [k, k], [x1 - x0 - k, k], [x1 - x0, 0], [x1 - x0 - k, -k], [k, -k]]) g.lineTo(x0 + a, y0 + b); g.closePath(); g.fill(); };
  for (const c of text) { if (c === '.') { g.fillRect(x - gap * 0.72, y + h - t * 0.8, t, t); continue; } const s = SEG[c] ?? '', e = 1.5, P = { a: [x + e, y, x + w - e, y], b: [x + w, y + e, x + w, y + h / 2 - e], c: [x + w, y + h / 2 + e, x + w, y + h - e], d: [x + e, y + h, x + w - e, y + h], e: [x, y + h / 2 + e, x, y + h - e], f: [x, y + e, x, y + h / 2 - e], g: [x + e, y + h / 2, x + w - e, y + h / 2] }; for (const k of s) bar(...P[k]); x += w + gap; }
}
