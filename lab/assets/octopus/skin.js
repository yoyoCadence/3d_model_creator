// Helpers for a soft skinned animal: a fast distance field, bone weights from the arm parameter, uv for shapes without uv.
import * as K from '../../kit/index.js';
import { lerp, clamp, smooth } from './arms.js';
const { THREE } = K;

// ------------------------------------------------------------------ distance field
/** Capsules [ax, ay, az, ar, bx, by, bz, br] in one flat array: about ten times faster than a union of closures. */
export function capsules(list) {
  const A = Float64Array.from(list.flat()), n = list.length, box = bounds(list.flatMap((c) => [[c[0], c[1], c[2], c[3]], [c[4], c[5], c[6], c[7]]]));
  return (x, y, z, far) => {
    if (outside(box, x, y, z) > far) return far + 1; let m = Infinity;
    for (let i = 0, k = 0; i < n; i++, k += 8) { const dx = A[k + 4] - A[k], dy = A[k + 5] - A[k + 1], dz = A[k + 6] - A[k + 2], px = x - A[k], py = y - A[k + 1], pz = z - A[k + 2]; let t = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = px - dx * t, qy = py - dy * t, qz = pz - dz * t, d = Math.sqrt(qx * qx + qy * qy + qz * qz) - A[k + 3] - (A[k + 7] - A[k + 3]) * t; if (d < m) m = d; }
    return m;
  };
}
/** A sheet of skin: rows of points [x, y, z, half thickness], as triangles. */
export function membrane(rows) {
  const T = []; for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[0].length - 1; j++) { const [a, b, c, d] = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]; for (const q of [[a, b, c], [a, c, d]]) { const m = [0, 1, 2].map((k) => (q[0][k] + q[1][k] + q[2][k]) / 3); T.push([...q, m, Math.max(...q.map((v) => Math.hypot(v[0] - m[0], v[1] - m[1], v[2] - m[2]) + v[3]))]); } }
  const box = bounds(rows.flat());
  return (x, y, z, far) => { if (outside(box, x, y, z) > far) return far + 1; let m = far + 1; for (const t of T) { const e = m + t[4], ex = x - t[3][0], ey = y - t[3][1], ez = z - t[3][2]; if (ex * ex + ey * ey + ez * ez > e * e) continue; const d = triangle(x, y, z, t[0], t[1], t[2]); if (d < m) m = d; } return m; };
}
function triangle(x, y, z, a, b, c) { // distance to the closest point (Ericson), minus the thickness there
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2], acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2], apx = x - a[0], apy = y - a[1], apz = z - a[2];
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; let v = 0, w = 0;
  if (!(d1 <= 0 && d2 <= 0)) {
    const d3 = d1 - (abx * abx + aby * aby + abz * abz), d4 = d2 - (abx * acx + aby * acy + abz * acz), d5 = d1 - (abx * acx + aby * acy + abz * acz), d6 = d2 - (acx * acx + acy * acy + acz * acz), vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
    if (d3 >= 0 && d4 <= d3) v = 1; else if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3); else if (d6 >= 0 && d5 <= d6) w = 1; else if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6);
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + d5 - d6); v = 1 - w; } else { const s = 1 / (va + vb + vc); v = vb * s; w = vc * s; }
  }
  return Math.hypot(apx - abx * v - acx * w, apy - aby * v - acy * w, apz - abz * v - acz * w) - (a[3] + (b[3] - a[3]) * v + (c[3] - a[3]) * w);
}
const bounds = (P) => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const p of P) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], p[k] - (p[3] ?? 0)); b[k + 3] = Math.max(b[k + 3], p[k] + (p[3] ?? 0)); } return b; };
const outside = (b, x, y, z) => Math.hypot(Math.max(b[0] - x, 0, x - b[3]), Math.max(b[1] - y, 0, y - b[4]), Math.max(b[2] - z, 0, z - b[5]));
export const melt = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k); return lerp(b, a, h) - k * h * (1 - h); };
/** Skips most of a grid: far from the skin the value at the middle of a coarse block is good enough. */
export function banded(f, block) {
  const memo = new Map(), reach = block * 0.87 + 0.6;
  return (p) => { const i = Math.round(p[0] / block), j = Math.round(p[1] / block), k = Math.round(p[2] / block), key = (i + 512) * 1048576 + (j + 512) * 1024 + k + 512; let c = memo.get(key); if (c === undefined) memo.set(key, c = f([i * block, j * block, k * block])); return Math.abs(c) > reach ? c : f(p); };
}

// ------------------------------------------------------------------ scattered spots and papillae
/** Nearest point of a jittered 3D lattice: { d: distance in units, id: 0..1 random per point }. */
export function cells(size, seed = 1) {
  const h = (i, j, k, s) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 2147483629) ^ Math.imul(s + seed, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const out = { d: 0, id: 0 };
  return (x, y, z) => { x /= size; y /= size; z /= size; const I = Math.floor(x), J = Math.floor(y), Q = Math.floor(z); let b = 9, id = 0; for (let i = I - 1; i <= I + 1; i++) for (let j = J - 1; j <= J + 1; j++) for (let k = Q - 1; k <= Q + 1; k++) { const dx = i + 0.15 + 0.7 * h(i, j, k, 1) - x, dy = j + 0.15 + 0.7 * h(i, j, k, 2) - y, dz = k + 0.15 + 0.7 * h(i, j, k, 3) - z, d = dx * dx + dy * dy + dz * dz; if (d < b) { b = d; id = h(i, j, k, 4); } } out.d = Math.sqrt(b) * size; out.id = id; return out; };
}

// ------------------------------------------------------------------ bones
/** Weights along a chain of n bones: quadratic B-spline over three neighbours, so a bend is spread and does not pinch. t: 0..1. */
export function chainWeights(t, n) {
  const u = clamp(t, 0, 0.99999) * n, i = Math.floor(u), f = u - i - 0.5; const w = [0.5 * (0.5 - f) ** 2, 0.75 - f * f, 0.5 * (0.5 + f) ** 2], out = [];
  w.forEach((v, k) => { const b = clamp(i + k - 1, 0, n - 1), e = out.find((q) => q[0] === b); if (e) e[1] += v; else out.push([b, v]); }); return out;
}
/** Bones at the joints P, each the child of the last, all without rest rotation. */
export function chain(P, name) { const B = P.map((p, i) => { const b = new THREE.Bone(); b.name = `${name}_${i}`; b.position.set(...(i ? p.map((v, k) => v - P[i - 1][k]) : p)); return b; }); B.forEach((b, i) => i && B[i - 1].add(b)); return B; }
/** weights: vertex index -> [[bone, weight], …], any number; the four strongest are kept. */
export function setWeights(g, weights) {
  const N = g.attributes.position.count, si = new Uint16Array(N * 4), sw = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { const w = weights(i).slice().sort((a, b) => b[1] - a[1]).slice(0, 4), s = w.reduce((q, x) => q + x[1], 0); w.forEach(([b, v], k) => { si[i * 4 + k] = b; sw[i * 4 + k] = v / s; }); }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return g;
}
/** Skinned mesh on an existing list of bones. Pass the skeleton of a first mesh to let a second one share it. */
export function bind(geometry, material, bones, name, skeleton = null) {
  const m = new THREE.SkinnedMesh(geometry, material); m.name = name; if (!skeleton) for (const b of bones) if (!b.parent) m.add(b); m.updateMatrixWorld(true); m.bind(skeleton ?? new THREE.Skeleton(bones), new THREE.Matrix4()); m.frustumCulled = false; return m;
}

// ------------------------------------------------------------------ uv
/** Box projection with the seams cut open, so no triangle smears between two sides (boxUV leaves the vertices shared). */
export function seamUV(g, size) {
  const I = g.index.array, P = g.attributes.position.array, Q = g.attributes.normal.array, map = new Map(), from = [], uv = [], idx = new Uint32Array(I.length);
  for (let k = 0; k < I.length; k += 3) {
    const n = [0, 1, 2].map((q) => Math.abs(Q[I[k] * 3 + q] + Q[I[k + 1] * 3 + q] + Q[I[k + 2] * 3 + q])), ax = n[1] >= n[0] && n[1] >= n[2] ? 1 : n[0] >= n[2] ? 0 : 2, [a, b] = ax === 1 ? [0, 2] : ax === 0 ? [2, 1] : [0, 1];
    for (let q = 0; q < 3; q++) { const v = I[k + q], key = v * 3 + ax; let i = map.get(key); if (i === undefined) { map.set(key, i = from.length); from.push(v); uv.push(P[v * 3 + a] / size, P[v * 3 + b] / size); } idx[k + q] = i; }
  }
  const out = new THREE.BufferGeometry();
  for (const [name, at] of Object.entries(g.attributes)) { if (name === 'uv') continue; const s = at.itemSize, A = new at.array.constructor(from.length * s); from.forEach((v, i) => { for (let q = 0; q < s; q++) A[i * s + q] = at.array[v * s + q]; }); out.setAttribute(name, new THREE.BufferAttribute(A, s)); }
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}
export { smooth };
