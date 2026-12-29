// Small tools all pieces of the piano share: boxes with a chamfer, plates cut from a plan or a side view, many rigid pieces on one set of joints, and the paints.
import * as K from '../../kit/index.js';
const { THREE, merge, xf, RAD } = K, { min, max, abs, sin, cos } = Math;
export const V = (...a) => new THREE.Vector3(...a);

/** Box from corner to corner with a small chamfer (44 triangles) or sharp (12). */
export function box(x0, x1, y0, y1, z0, z1, c = 0) {
  if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0]; if (z0 > z1) [z0, z1] = [z1, z0]; const m = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2]; if (!c) return K.box(2 * h[0], 2 * h[1], 2 * h[2]).translate(...m);
  c = min(c, h[0] * 0.8, h[1] * 0.8, h[2] * 0.8); const P = [], face = (pts, n) => { const [a, b, d] = pts, u = V(...b).sub(V(...a)), w = V(...d).sub(V(...a)); if (u.cross(w).dot(V(...n)) < 0) pts = pts.slice().reverse(); for (let i = 1; i < pts.length - 1; i++) P.push(...[pts[0], pts[i], pts[i + 1]].map((p) => [p, n])); };
  const S = [-1, 1]; for (let a = 0; a < 3; a++) { const [b, d] = [(a + 1) % 3, (a + 2) % 3], at = (p, q, r) => { const o = [0, 0, 0]; o[a] = p; o[b] = q; o[d] = r; return o; }; for (const s of S) { face([at(s * h[a], -(h[b] - c), -(h[d] - c)), at(s * h[a], h[b] - c, -(h[d] - c)), at(s * h[a], h[b] - c, h[d] - c), at(s * h[a], -(h[b] - c), h[d] - c)], at(s, 0, 0)); for (const t of S) face([at(-(h[a] - c), s * h[b], t * (h[d] - c)), at(h[a] - c, s * h[b], t * (h[d] - c)), at(h[a] - c, s * (h[b] - c), t * h[d]), at(-(h[a] - c), s * (h[b] - c), t * h[d])], at(0, s * Math.SQRT1_2, t * Math.SQRT1_2)); } }
  for (const i of S) for (const j of S) for (const k of S) face([[i * h[0], j * (h[1] - c), k * (h[2] - c)], [i * (h[0] - c), j * h[1], k * (h[2] - c)], [i * (h[0] - c), j * (h[1] - c), k * h[2]]], [i, j, k].map((q) => q / Math.sqrt(3)));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap(([p]) => p.map((q, i) => q + m[i])), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.flatMap(([, n]) => n), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap(([p, n]) => { const a = n.map(abs), t = max(...a); return a[1] === t ? [p[0], p[2]] : a[0] === t ? [p[2], p[1]] : [p[0], p[1]]; }), 2)); g.setIndex(P.map((_, i) => i)); return g;
}
/** Plate seen from above: outline [[x, z], …] between two heights. */
export const plan = (outline, y0, y1, o = {}) => xf(K.extrude(outline, y1 - y0, { crease: 30, ...o }), { r: [90, 0, 0], p: [0, (y0 + y1) / 2, 0] });
/** Plate seen from the side: outline [[z, y], …] between two x. */
export const prof = (outline, x0, x1, o = {}) => xf(K.extrude(outline, abs(x1 - x0), { crease: 30, ...o }), { r: [0, -90, 0], p: [(x0 + x1) / 2, 0, 0] });
/** Round rod between two points. */
export const rod = (a, b, r, seg = 8, r2 = r) => { const d = V(...b).sub(V(...a)); return K.cyl(r, d.length(), { seg, r2 }).applyMatrix4(K.mat4({ q: K.aim(d.normalize()), p: a })); };
/** Thin wire through points: a prism with few sides, no caps. */
export function wire(pts, r, sides = 4) { const P = pts.map((p) => V(...p)), rows = P.map((p, i) => { const t = P[min(i + 1, P.length - 1)].clone().sub(P[max(i - 1, 0)]).normalize(), x = V(0, 1, 0).cross(t).normalize(), y = t.clone().cross(x), R = typeof r === 'function' ? r(i) : r; return K.range(sides, (k) => { const a = K.TAU * (k + 0.5) / sides, q = p.clone().addScaledVector(x, cos(a) * R).addScaledVector(y, sin(a) * R); return q.toArray(); }); }); return K.grid(rows, { closeV: true, flip: true }); }

/**
 * Many stiff pieces that each turn or slide on a joint of their own, drawn in one call per paint. Joints are ordinary nodes, so the GLB carries the movement.
 * at: [[x, y, z], …] joints in the space of the parent joints' rest (parent: another set, joint by joint). coat(material, i => geometry | null) adds the pieces of one paint, modelled where they stand.
 */
export function joints(name, at, parent = null) {
  const root = parent?.root ?? new THREE.Bone(); if (!parent) root.name = `${name}_0`;   // one joint above all others: glTF wants a common root
  const bones = at.map((p, i) => { const b = new THREE.Bone(); b.name = `${name}_${i + 1}`; const q = parent ? parent.at[i] : [0, 0, 0]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); (parent ? parent.bones[i] : root).add(b); return b; }), meshes = [];
  const inverse = [new THREE.Matrix4(), ...at.map((p) => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]))];
  return { name, at, root, bones, meshes, coat(material, make, label = '') {
    const list = [], idx = []; at.forEach((_, i) => { const g = make(i); if (!g) return; const n = g.attributes.position.count; list.push(g); for (let k = 0; k < n; k++) idx.push(i); }); const g = merge(...list), n = g.attributes.position.count; if (n !== idx.length) throw new Error(`${name}: ${n} points, ${idx.length} marks`);
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); idx.forEach((i, k) => { si[k * 4] = i + 1; sw[k * 4] = 1; }); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    const m = new THREE.SkinnedMesh(g, material); m.name = label || `${name}_${meshes.length + 1}`; m.frustumCulled = false; m.bind(new THREE.Skeleton([root, ...bones], inverse), new THREE.Matrix4()); meshes.push(m); return m; } };
}

export function paints() {
  const { mat } = K, wood = (o) => K.wood({ size: [512, 256], ...o });
  const spruce = K.texture(K.pixels(512, 512, (() => { const n = K.noise(12), a = [0.90, 0.74, 0.49], b = [0.80, 0.60, 0.35]; return (u, v) => { const w = v * 34 + n(u * 1.5, v * 3) * 0.35, l = Math.pow(w - Math.floor(w), 5), f = n(u * 8, v * 220, 3) * 0.12; return a.map((q, k) => q + (b[k] - q) * l * 0.8 + f * 0.35); }; })()), { color: true });
  return {
    black: mat.lacquer('#08090b', { roughness: 0.2, clearcoatRoughness: 0.03 }), satin: mat.paint('#101114', { roughness: 0.42 }), ivory: mat.lacquer('#f4f0e6', { roughness: 0.34, clearcoatRoughness: 0.16, clearcoat: 0.7 }), ebony: mat.paint('#0c0c0d', { roughness: 0.38, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
    veneer: mat.lacquer('#ffffff', { map: wood({ base: '#8a4a26', dark: '#4b2110', light: '#b4703a', rings: 9, seed: 8 }), roughness: 0.4 }), spruce: mat.paint('#ffffff', { map: spruce, roughness: 0.46, clearcoat: 0.5, clearcoatRoughness: 0.25 }), beech: mat.paint('#ffffff', { map: wood({ base: '#c99f6c', dark: '#a67844', light: '#e0bf8f', rings: 5, seed: 21, streak: 0.35 }), roughness: 0.6 }), maple: mat.paint('#d8b483', { roughness: 0.55 }), dark: mat.paint('#6f4325', { roughness: 0.55 }),
    iron: mat.metal('#c8943c', { roughness: 0.42, metalness: 0.82, normalMap: K.bump('rough', { strength: 0.22, repeat: [3, 3] }) }), brass: mat.brass(), nickel: mat.metal('#d2d5d8', { roughness: 0.22 }), steel: mat.steel({ color: '#c6cbd1', roughness: 0.26 }), copper: mat.copper({ color: '#b9673f', roughness: 0.34 }), blued: mat.iron({ color: '#33363b', roughness: 0.36 }),
    felt: mat.paint('#eee9dc', { roughness: 0.96 }), red: mat.paint('#a01f2a', { roughness: 0.95 }), green: mat.paint('#3f6a4c', { roughness: 0.95 }), hide: mat.paint('#c79a63', { roughness: 0.85 }), leather: mat.leather('#17181b', { normalMap: K.bump('leather', { strength: 0.8, repeat: [1, 1] }), roughness: 0.46 }), rubber: mat.rubber(),
  };
}
