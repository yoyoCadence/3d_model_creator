import * as K from '../../../kit/index.js';
import sheet from './sheet.js';
import { stone, outline, foil } from '../gems.js';
const { THREE, mat, mesh, group } = K;
export function geo(facets, { norm = null, col = null, flip = false } = {}) {
  const P = [], N = [], C = [], c = new THREE.Color();
  facets.forEach((f, i) => { const n = norm ? norm(f, i) : f.n; if (col) c.set(col(f, i)); for (let k = 1; k < f.poly.length - 1; k++) for (const j of flip ? [0, k + 1, k] : [0, k, k + 1]) { P.push(...f.poly[j]); N.push(...n); if (col) C.push(c.r, c.g, c.b); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(K.range(P.length / 3)); return g;
}
const COL = { sapphire: '#1238c8', ruby: '#c80a2a', emerald: '#04884a', diamond: '#e8f0fa' };
export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), all = [];
  const r = K.rng(4), M = (o) => new THREE.MeshPhysicalMaterial(o);
  const crown = (s) => s.filter((f) => f.n[2] > 0.02), pav = (s) => s.filter((f) => f.n[2] < -0.02);
  const virt = (k) => (f, i) => { const t = k * (0.25 + 0.75 * r()), a = Math.atan2(f.n[1], f.n[0]) + (r() - 0.5) * 1.6; const v = [-Math.cos(a) * t, -Math.sin(a) * t, 1], q = Math.hypot(...v); return v.map((x) => x / q); };
  const white = new THREE.Color('#fff');
  // tones: deep, body, bright, flash
  const tone = (c, w = 1) => { const h = new THREE.Color(c); return () => { const k = r(); return k < 0.3 ? h.clone().multiplyScalar(0.22) : k < 0.68 ? h.clone().multiplyScalar(0.8) : k < 0.88 ? h.clone().multiplyScalar(2.2).lerp(white, 0.06) : h.clone().multiplyScalar(2.4).lerp(white, 0.45 * w); }; };
  const F = (cut, w, h, c, o) => mesh(geo(foil(cut, w, h, r, o), { col: tone(c) }), M({ color: '#fff', vertexColors: true, roughness: 0.06, metalness: 1 }));
  const looks = [
    (s, c, a) => [F(...a, c, {}), mesh(geo(crown(s)), M({ color: '#000', roughness: 0.01, transparent: true, opacity: 0.3, ior: 2.33, depthWrite: false, envMapIntensity: 4 }))],
    (s, c, a) => [F(...a, c, { lean: 0.7 }), mesh(geo(crown(s)), M({ color: '#000', roughness: 0.01, transparent: true, opacity: 0.22, ior: 2.33, depthWrite: false, envMapIntensity: 5 }))],
    (s, c, a) => [F(...a, c, {}), mesh(geo(crown(s)), M({ color: '#fff', roughness: 0.0, transmission: 1, ior: 1.7, thickness: 0.05, envMapIntensity: 1.2 }))],
    (s, c, a) => [F(...a, c, { lean: 0.7 }), mesh(geo(crown(s)), M({ color: '#fff', roughness: 0.0, transmission: 1, ior: 2.1, thickness: 0.12, envMapIntensity: 1 }))],
  ];
  const gold = mat.gold({ roughness: 0.2 });
  looks.forEach((fn, row) => { [['cushion', 20, 17, 'sapphire'], ['oval', 18, 14, 'ruby'], ['emerald', 19, 14, 'emerald'], ['round', 14, 14, 'diamond']].forEach(([cut, w, h, c], i) => {
    const s = stone(cut, w, h), g = group(...fn(s, COL[c], [cut, w, h])), o = outline(cut, w, h, 1.2), base = mesh(K.extrude(o, 3, { bevel: 0.6, holes: [outline(cut, w, h, -0.2)] }), gold), back = mesh(K.xf(K.extrude(outline(cut, w, h, 0.6), 1), { p: [0, 0, -w * 0.5] }), gold); base.position.z = -0.8;
    const st = group(g, base, back); st.position.set(-39 + i * 26, 100 - row * 22, 0); all.push(st);
  }); });
  m.block(K.box(10, 10, 10)); m.part('G', { zh: 'g', step: 'form', tech: 'x' }, all); return m;
}
