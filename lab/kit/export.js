// Model -> GLB: metres, plain geometry (instances expanded), motions baked to clips.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { merge } from './geo.js';
const METRE = { mm: 0.001, cm: 0.01, m: 1 };

export async function exportGLB(model, sheet, meta = {}) {
  model.reset(); model.explode(0); model.step('final');
  const root = new THREE.Group(), body = model.rig, home = body.parent; root.name = sheet.id; root.scale.setScalar(METRE[sheet.unit] ?? 1); root.userData = { title: sheet.title, source: `lab/assets/${sheet.id}` };
  const undo = []; for (const p of model.parts) if (p.step === 'block') { body.remove(p.outer); undo.push(() => body.add(p.outer)); }
  const swaps = []; const none = []; body.traverse((o) => { if (o.isInstancedMesh) (o.count ? swaps : none).push(o); }); for (const o of none) { const P = o.parent; P.remove(o); undo.push(() => P.add(o)); }
  for (const o of swaps) { const m = new THREE.Matrix4(), c = new THREE.Color(), list = []; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); const g = o.geometry.clone().applyMatrix4(m); if (m.determinant() < 0) { const x = g.index.array; for (let k = 0; k < x.length; k += 3) [x[k + 1], x[k + 2]] = [x[k + 2], x[k + 1]]; } if (o.instanceColor) { o.getColorAt(i, c); const N = g.attributes.position.count, a = new Float32Array(N * 3), v = g.attributes.color; for (let k = 0; k < N; k++) { a[k * 3] = c.r * (v ? v.getX(k) : 1); a[k * 3 + 1] = c.g * (v ? v.getY(k) : 1); a[k * 3 + 2] = c.b * (v ? v.getZ(k) : 1); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); } list.push(g); } const mt = o.material.clone(); if (o.instanceColor) mt.vertexColors = true; const s = new THREE.Mesh(merge(...list), mt); s.name = o.name; s.position.copy(o.position); s.quaternion.copy(o.quaternion); s.scale.copy(o.scale); const P = o.parent; P.add(s); P.remove(o); undo.push(() => { P.remove(s); P.add(o); s.geometry.dispose(); }); }
  root.add(body); undo.push(() => home.add(body)); let k = 0; body.traverse((o) => { if (!o.name) o.name = `${o.isMesh ? 'mesh' : 'node'}_${k++}`; });
  const seen = new Map(); body.traverse((o) => { const n = (seen.get(o.name) ?? 0) + 1; seen.set(o.name, n); if (n > 1) o.name = `${o.name}_${n}`; });
  const all = [...model.motions.flatMap((m) => Array.from({ length: m.runs }, (_, r) => ({ name: m.runs > 1 ? `${m.name}_${r + 1}` : m.name, period: m.period, loop: m.loop, fps: m.fps, fn: (t) => m.fn(t, r) }))), // a control becomes a clip from 0 to 1
    ...model.controls.map((c) => ({ name: c.name, period: Math.max(0.2, c.time), loop: false, fn: (t) => { const v = Math.min(1, t / Math.max(0.2, c.time)); c.fn(v, { ...Object.fromEntries(model.controls.map((x) => [x.name, 0])), [c.name]: v }); } }))];
  const clips = all.map((mo) => {
    const N = Math.max(2, Math.round(mo.period * (mo.fps ?? 20)) + 1), nodes = []; body.traverse((o) => nodes.push({ o, p: [], q: [], s: [] })); const times = [];
    for (let i = 0; i < N; i++) { const t = mo.period * i / (N - 1); times.push(t); model.reset(); mo.fn(mo.loop && i === N - 1 ? 0 : t); for (const n of nodes) { n.p.push(...n.o.position.toArray()); const q = n.o.quaternion.clone(), L = n.q.length; if (L && q.x * n.q[L - 4] + q.y * n.q[L - 3] + q.z * n.q[L - 2] + q.w * n.q[L - 1] < 0) q.set(-q.x, -q.y, -q.z, -q.w); n.q.push(...q.toArray()); n.s.push(...n.o.scale.toArray()); } }
    const moves = (a, w) => a.some((v, i) => Math.abs(v - a[i % w]) > 1e-5), tracks = [];
    for (const n of nodes) { if (moves(n.p, 3)) tracks.push(new THREE.VectorKeyframeTrack(`${n.o.uuid}.position`, times, n.p)); if (moves(n.q, 4)) tracks.push(new THREE.QuaternionKeyframeTrack(`${n.o.uuid}.quaternion`, times, n.q)); if (moves(n.s, 3)) tracks.push(new THREE.VectorKeyframeTrack(`${n.o.uuid}.scale`, times, n.s)); }
    return new THREE.AnimationClip(mo.name, mo.period, tracks);
  }); model.reset();
  for (const c of clips.slice(0, clips.length - model.controls.length)) if (!c.tracks.length) throw new Error(`motion ${c.name} moves nothing in the GLB`);
  try { return await new GLTFExporter().parseAsync(root, { binary: true, animations: clips.filter((c) => c.tracks.length), /* a control that only lights a lamp has nothing to bake */ onlyVisible: false, maxTextureSize: 1024 }); } finally { for (const f of undo.reverse()) f(); }
}
