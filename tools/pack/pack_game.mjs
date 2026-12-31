// Packs the models for the game: assets/models/**.glb, assets/level/*.glb -> assets/game/**.glb, a third of the size and
// cheaper to draw. The sources stay as they are (Blender, other engines and the comparison page read those).
//   (cd /tmp/web && npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer sharp)
//   PACK_DIR=/tmp/web node tools/pack/pack_game.mjs [name ...]        e.g. rinne rinne_lod1 magma; none = all
//   PACK_DIR=/tmp/web node tools/pack/pack_game.mjs --page [name ...]  every model of the comparison page, all its triangles
//       kept, to assets/web/models/** (not in git): the online copy of that page serves these (one version of it may
//       hold 256 MiB, and the originals no longer fit)
//
// - clips: tracks that never leave the rest pose are dropped (the game's mixer falls back to the rest pose by
//   itself), and those on spring_ bones (SpringBones overwrites them); the rest are resampled
// - parts of one body that share a texture and a look become one mesh (Rinne: 43 draw calls -> a handful)
// - meshes are thinned by meshopt's simplifier up to a given error, which counts paint, creases, and four bent poses
//   (not the rest shape alone: a straight shin still needs its knee); LODs in LOD below come from the full model
// - vertex data quantized (KHR_mesh_quantization) and compressed (EXT_meshopt_compression), textures as WebP
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const R = createRequire(path.join(process.env.PACK_DIR || '/tmp/web', 'x.js'));
const { NodeIO, Accessor } = await import(R.resolve('@gltf-transform/core'));
const { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization, KHRTextureTransform } = await import(R.resolve('@gltf-transform/extensions'));
const F = await import(R.resolve('@gltf-transform/functions'));
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await import(R.resolve('meshoptimizer'));
const sharp = R('sharp');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
// simplification: { from: the model to cut down, err: how far the surface may move (model units; bodies 1 m tall
// for rinne and kurumi), attr: how much creases, colours and seams count against that }
const LOD = {
  rinne_lod1: { from: 'assets/models/rinne/rinne.glb', err: 0.0008, attr: 0.04, tex: 1024 },
  'kurumi-game_lod1': { from: 'assets/models/muse/kurumi-game.glb', err: 0.0012, attr: 0.04, tex: 1024 },
};
const FULL = { rinne: { err: 0.00012 }, 'kurumi-game': { err: 0.00012 }, cuberanger: {}, witch: {}, other: { err: 0.0002, cloth: true } };   // cloth: leave it alone, see loose()
// (a fifth of a millimetre: not to be seen. The voxel figures are left as built: every edge is where a colour or a bone ends)
// cel-shaded and ink figures are drawn from their colours alone (viewer.js setShading): roughness and shade need not be sharp
const FLAT = new Set(['sora', 'kai', 'mobai', 'qinglian']);
const EYE = /ocular|iris|eyelid|lash|clock/i;   // actor.js gives these materials no outline

const FACE = /ocular|iris|eyelid|lash|clock|porcelain skin|rinne porcelain/i;

const near = (a, b, eps) => a.every((v, i) => Math.abs(v - b[i]) <= eps);
const arr = (acc) => { const n = acc.getElementSize(), out = new Float32Array(acc.getCount() * n), el = []; for (let i = 0; i < acc.getCount(); i++) { acc.getElement(i, el); out.set(el, i * n); } return out; };

function clips(doc) {
  let kept = 0, all = 0;
  for (const anim of doc.getRoot().listAnimations()) {
    for (const ch of anim.listChannels()) {
      all++;
      const node = ch.getTargetNode(), what = ch.getTargetPath(), out = ch.getSampler().getOutput(), el = [];
      let drop = false;
      if (what !== 'weights') {
        const rest = { translation: node.getTranslation(), rotation: node.getRotation(), scale: node.getScale() }[what];
        drop = /^spring_/.test(node.getName());
        if (!drop) {
          drop = true;
          for (let i = 0; i < out.getCount() && drop; i++) {
            out.getElement(i, el);
            drop = near(el, rest, 2e-5) || (what === 'rotation' && near(el.map((v) => -v), rest, 2e-5));
          }
        }
      }
      if (drop) ch.dispose(); else kept++;
    }
    for (const s of anim.listSamplers()) if (!anim.listChannels().some((c) => c.getSampler() === s)) s.dispose();
  }
  return `tracks ${all} -> ${kept}`;
}

const used = (m) => [m.getBaseColorTexture(), m.getNormalTexture(), m.getMetallicRoughnessTexture(), m.getEmissiveTexture(), m.getOcclusionTexture()];
const look = (doc, m) => JSON.stringify([used(m).map((t) => doc.getRoot().listTextures().indexOf(t)), m.getBaseColorFactor(), m.getMetallicFactor(), m.getRoughnessFactor(), m.getEmissiveFactor(),
  m.getAlphaMode(), m.getDoubleSided(), EYE.test(m.getName()), m.listExtensions().map((e) => [e.extensionName, ['getEmissiveStrength', 'getClearcoatFactor', 'getClearcoatRoughnessFactor'].map((k) => e[k]?.())])]);

// the tracks that move a mesh's morph targets, as text: meshes moved alike can be one mesh
function morphs(doc, node) {
  const mesh = node.getMesh(), names = mesh.getExtras().targetNames || [];
  if (!mesh.listPrimitives()[0].listTargets().length) return '';
  const tracks = doc.getRoot().listAnimations().map((a) => a.listChannels().filter((c) => c.getTargetNode() === node && c.getTargetPath() === 'weights')
    .map((c) => [[...c.getSampler().getInput().getArray()].map((v) => +v.toFixed(4)), [...c.getSampler().getOutput().getArray()].map((v) => +v.toFixed(3))]));
  return JSON.stringify([names, tracks]);
}

// one primitive of plain float arrays: { idx, count, attrs: { NAME: { n, a } }, targets: [{ NAME: { n, a } }], mat }
function plain(prim) {
  const get = (o) => Object.fromEntries(o.listSemantics().map((s) => { const x = o.getAttribute(s); return [s, { n: x.getElementSize(), a: arr(x) }]; }));
  const count = prim.getAttribute('POSITION').getCount();
  return { idx: Uint32Array.from(prim.getIndices().getArray()), count, attrs: get(prim), targets: prim.listTargets().map(get), mat: prim.getMaterial() };
}

// Four poses with every bone bent some way: a vertex on a straight shin matters at the knee, and what is flat at rest
// may lie between two bones. -> [joint matrices] per pose, in units of the mesh
const POSES = 4;
function poses(skin) {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1;
  const joints = skin.listJoints(), ibm = skin.getInverseBindMatrices(), inv = joints.map((_, i) => ibm.getElement(i, []));
  const rest = joints[0].getWorldMatrix(), m0 = mul(rest, inv[0]), unit = Math.cbrt(Math.abs(det(m0)));
  return Array.from({ length: POSES }, () => {
    const world = new Map();
    const at = (node) => {
      if (world.has(node)) return world.get(node);
      const up = node.getParentNode(), i = joints.indexOf(node), a = i < 0 ? 0 : 0.5 * rnd();
      const ax = [rnd(), rnd(), rnd()], n = Math.hypot(...ax) || 1, s = Math.sin(a / 2) / n;
      const m = compose(node.getTranslation(), qmul(node.getRotation(), [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(a / 2)]), node.getScale());
      const w = up ? mul(at(up), m) : m;
      world.set(node, w);
      return w;
    };
    return joints.map((j, i) => mul(at(j), inv[i]).map((v) => v / unit));
  });
}
const det = (m) => m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const qmul = ([a, b, c, d], [e, f, g, h]) => [a * h + d * e + b * g - c * f, b * h + d * f + c * e - a * g, c * h + d * g + a * f - b * e, d * h - a * e - b * f - c * g];
const compose = (t, [x, y, z, w], s) => [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
  2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
  2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1];

function simplify(p, err, weigh, bent, lock = null, flags = ['ErrorAbsolute', 'Prune', 'Permissive']) {
  const stride = 8 + POSES * 3, A = new Float32Array(p.count * stride), P = p.attrs.POSITION.a, N = p.attrs.NORMAL?.a, C = p.attrs.COLOR_0, T = p.attrs.TEXCOORD_0;
  const J = p.attrs.JOINTS_0?.a, W = p.attrs.WEIGHTS_0?.a, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < p.count; i++) {
    if (N) A.set(N.subarray(i * 3, i * 3 + 3), i * stride);
    if (C) for (let k = 0; k < 3; k++) A[i * stride + 3 + k] = Math.sqrt(C.a[i * C.n + k]);   // (as the eye sees it)
    if (T) A.set(T.a.subarray(i * 2, i * 2 + 2), i * stride + 6);
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    [x, y, z].forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); });
    if (J) bent.forEach((M, q) => {
      for (let e = 0; e < 4; e++) { const w = W[i * 4 + e]; if (!w) continue; const m = M[J[i * 4 + e]]; for (let r = 0; r < 3; r++) A[i * stride + 8 + q * 3 + r] += w * (m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]); }
    });
  }
  // (the simplifier measures in units of the mesh's longest side; so must the poses)
  const side = Math.max(...hi.map((v, k) => v - lo[k])) || 1, w = [0.25, 0.25, 0.25, 1, 1, 1, 1, 1].map((v) => v * weigh).concat(new Array(POSES * 3).fill(0.6 / side));
  const [idx] = MeshoptSimplifier.simplifyWithAttributes(p.idx, P, 3, A, stride, w, lock, 0, err, flags);
  return compact({ ...p, idx });
}

// which vertices hang from cloth chains: thin cloth has a lining millimetres behind it, and either would come through the
// other if it lost its folds
function loose(p, skin) {
  const on = skin.listJoints().map((j) => /^spring_(skirt|robe|cloth|cape|sleeve|scarf)/.test(j.getName())), J = p.attrs.JOINTS_0.a, W = p.attrs.WEIGHTS_0.a;
  return Uint8Array.from({ length: p.count }, (_, i) => [0, 1, 2, 3].reduce((s, e) => s + (on[J[i * 4 + e]] ? W[i * 4 + e] : 0), 0) > 0.03 ? 1 : 0);
}

function compact(p) {
  const map = new Int32Array(p.count).fill(-1), from = [];
  const idx = p.idx.map((i) => (map[i] < 0 ? ((map[i] = from.length), from.push(i), map[i]) : map[i]));
  const pick = (set) => Object.fromEntries(Object.entries(set).map(([k, { n, a }]) => { const o = new Float32Array(from.length * n); from.forEach((f, i) => { for (let c = 0; c < n; c++) o[i * n + c] = a[f * n + c]; }); return [k, { n, a: o }]; }));
  return { ...p, idx, count: from.length, attrs: pick(p.attrs), targets: p.targets.map(pick) };
}

function join(list) {
  const count = list.reduce((s, p) => s + p.count, 0), idx = new Uint32Array(list.reduce((s, p) => s + p.idx.length, 0));
  const cat = (sets, fill) => {
    const names = [...new Set(sets.flatMap((s) => Object.keys(s)))], out = {};
    for (const k of names) {
      const n = Math.max(...sets.map((s) => s[k]?.n || 0)), a = new Float32Array(count * n);
      let o = 0;
      sets.forEach((s, q) => { const c = list[q].count, x = s[k]; for (let i = 0; i < c; i++) for (let e = 0; e < n; e++) a[(o + i) * n + e] = x && e < x.n ? x.a[i * x.n + e] : fill(k, e); o += c; });
      out[k] = { n, a };
    }
    return out;
  };
  let v = 0, t = 0;
  for (const p of list) { for (let i = 0; i < p.idx.length; i++) idx[t++] = p.idx[i] + v; v += p.count; }
  return { idx, count, mat: list[0].mat, attrs: cat(list.map((p) => p.attrs), (k) => (k === 'COLOR_0' ? 1 : 0)),
    targets: list[0].targets.map((_, m) => cat(list.map((p) => p.targets[m]), () => 0)) };
}

const TYPE = { 1: Accessor.Type.SCALAR, 2: Accessor.Type.VEC2, 3: Accessor.Type.VEC3, 4: Accessor.Type.VEC4 };
function toPrim(doc, p) {
  const buf = doc.getRoot().listBuffers()[0], prim = doc.createPrimitive().setMaterial(p.mat);
  prim.setIndices(doc.createAccessor().setType(Accessor.Type.SCALAR).setArray(p.count < 65535 ? Uint16Array.from(p.idx) : p.idx).setBuffer(buf));
  const put = (on, set) => { for (const [k, { n, a }] of Object.entries(set)) {
    const x = doc.createAccessor().setType(TYPE[n]).setBuffer(buf);
    if (k.startsWith('JOINTS')) x.setArray(Uint8Array.from(a));
    else if (k.startsWith('COLOR')) x.setNormalized(true).setArray(Uint16Array.from(a, (v) => Math.round(Math.min(1, Math.max(0, v)) * 65535)));
    else x.setArray(a);
    on.setAttribute(k, x);
  } };
  put(prim, p.attrs);
  for (const t of p.targets) { const T = doc.createPrimitiveTarget(); put(T, t); prim.addTarget(T); }
  return prim;
}

// skinned bodies: simplify every part, then one mesh per look
function body(doc, { err = 0, attr = 0.02, cloth = false } = {}) {
  const nodes = doc.getRoot().listNodes().filter((n) => n.getMesh() && n.getSkin()), groups = new Map();
  const memo = new Map(), bent = (n) => memo.get(n.getSkin()) || (memo.set(n.getSkin(), poses(n.getSkin())), memo.get(n.getSkin()));
  let before = 0, after = 0, parts = 0;
  for (const node of nodes) for (const prim of node.getMesh().listPrimitives()) {
    const m = prim.getMaterial(), textured = used(m).some(Boolean);
    let p = plain(prim);
    parts++;
    before += p.idx.length / 3;
    if (!textured) { delete p.attrs.TEXCOORD_0; delete p.attrs.TANGENT; }
    if (!m.getNormalTexture()) delete p.attrs.TANGENT;
    const c = p.attrs.COLOR_0;   // no part here is see-through by vertex colour: alpha goes
    if (c && c.n === 4 && m.getAlphaMode() === 'OPAQUE') p.attrs.COLOR_0 = { n: 3, a: c.a.filter((_, i) => i % 4 < 3) };
    // (eyes and face are painted vertex by vertex: left alone, in a LOD thinned only where the paint allows)
    if (err && !FACE.test(m.getName())) p = simplify(p, err, attr, bent(node), cloth ? loose(p, node.getSkin()) : null);
    else if (err > 0.0005) p = simplify(p, 0.0004, 0.25, bent(node), null, ['ErrorAbsolute']);
    if (!p.idx.length) continue;
    after += p.idx.length / 3;
    const key = [look(doc, m), morphs(doc, node), doc.getRoot().listSkins().indexOf(node.getSkin()), Object.keys(p.attrs).filter((k) => !/COLOR/.test(k)).sort().join()].join('|');
    if (!groups.has(key)) groups.set(key, { node, list: [] });
    groups.get(key).list.push(p);
  }
  const made = new Map(), drop = (mesh) => { for (const p of mesh.listPrimitives()) { p.listTargets().forEach((t) => t.dispose()); p.dispose(); } mesh.dispose(); };
  for (const { node, list } of groups.values()) {
    const mesh = made.get(node) || doc.createMesh(node.getMesh().getName()).setExtras(node.getMesh().getExtras()).setWeights(node.getMesh().getWeights());
    made.set(node, mesh);
    mesh.addPrimitive(toPrim(doc, list.length > 1 ? join(list) : list[0]));
  }
  for (const node of nodes) {
    const old = node.getMesh();
    if (made.has(node)) { node.setMesh(made.get(node)); drop(old); continue; }
    for (const a of doc.getRoot().listAnimations()) for (const c of a.listChannels()) if (c.getTargetNode() === node) { const s = c.getSampler(); c.dispose(); s.dispose(); }
    node.dispose();
    drop(old);
  }
  return `meshes ${parts} -> ${groups.size}, tris ${before} -> ${after}`;
}

// What lies between a texture's islands (black, mostly) seeps into the seams as the picture gets smaller with distance:
// dots along every seam. Fill it with the colours next to it.
async function fillGaps(doc) {
  const uses = new Map();   // texture -> [[uv array, indices]]
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const m = prim.getMaterial();
    if (!m) continue;
    const infos = [m.getBaseColorTextureInfo(), m.getNormalTextureInfo(), m.getMetallicRoughnessTextureInfo(), m.getEmissiveTextureInfo(), m.getOcclusionTextureInfo()];
    used(m).forEach((t, i) => {
      const uv = t && prim.getAttribute(`TEXCOORD_${infos[i].getTexCoord()}`);
      if (!uv) return;
      if (!uses.has(t)) uses.set(t, new Map());
      uses.get(t).set(uv, prim.getIndices().getArray());
    });
  }
  let n = 0;
  for (const [t, sets] of uses) {
    const { data, info: { width: w, height: h, channels: c } } = await sharp(Buffer.from(t.getImage())).raw().toBuffer({ resolveWithObject: true });
    const has = new Uint8Array(w * h);
    let tiles = false;
    for (const [acc, idx] of sets) {
      const uv = arr(acc);
      for (let i = 0; i < idx.length && !tiles; i += 3) {
        const [ax, ay, bx, by, cx, cy] = [0, 1, 2].flatMap((k) => [uv[idx[i + k] * 2] * w - 0.5, uv[idx[i + k] * 2 + 1] * h - 0.5]);
        if (Math.min(ax, bx, cx) < -2 || Math.max(ax, bx, cx) > w + 1 || Math.min(ay, by, cy) < -2 || Math.max(ay, by, cy) > h + 1) { tiles = true; break; }
        const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), e = 0.5 / Math.max(Math.abs(area), 1e-9);
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx)));
        const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy)));
        // (half a texel of slack: what a seam's own edge touches is painted too)
        const slack = [Math.hypot(cx - bx, cy - by), Math.hypot(ax - cx, ay - cy), Math.hypot(bx - ax, by - ay)].map((l) => -l * e - 1e-6);
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const u = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area, v = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area;
          if (u >= slack[0] && v >= slack[1] && 1 - u - v >= slack[2]) has[y * w + x] = 1;
        }
      }
    }
    if (tiles) continue;   // (a repeating pattern has no gaps)
    // down: averages of what is painted; up: gaps take the colour of the level below
    const levels = [{ w, h, a: Float32Array.from(data), k: Float32Array.from(has) }];
    { const L = levels[0]; for (let i = 0; i < w * h; i++) if (!has[i]) for (let q = 0; q < c; q++) L.a[i * c + q] = 0; }
    while (Math.max(levels.at(-1).w, levels.at(-1).h) > 1) {
      const A = levels.at(-1), W = Math.max(1, A.w >> 1), H = Math.max(1, A.h >> 1), a = new Float32Array(W * H * c), k = new Float32Array(W * H);
      for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) {
        const i = y * A.w + x, o = Math.min(H - 1, y >> 1) * W + Math.min(W - 1, x >> 1);
        if (A.k[i]) { k[o] += A.k[i]; for (let q = 0; q < c; q++) a[o * c + q] += A.a[i * c + q] * A.k[i]; }
      }
      for (let i = 0; i < W * H; i++) if (k[i]) { for (let q = 0; q < c; q++) a[i * c + q] /= k[i]; k[i] = 1; }
      levels.push({ w: W, h: H, a, k });
    }
    for (let l = levels.length - 2; l >= 0; l--) {
      const A = levels[l], B = levels[l + 1];
      for (let y = 0; y < A.h; y++) for (let x = 0; x < A.w; x++) {
        const i = y * A.w + x, o = Math.min(B.h - 1, y >> 1) * B.w + Math.min(B.w - 1, x >> 1);
        if (!A.k[i]) for (let q = 0; q < c; q++) A.a[i * c + q] = B.a[o * c + q];
      }
    }
    for (let i = 0; i < w * h; i++) if (!has[i]) for (let q = 0; q < Math.min(c, 3); q++) data[i * c + q] = Math.round(levels[0].a[i * c + q]);
    t.setImage(await sharp(data, { raw: { width: w, height: h, channels: c } }).png({ compressionLevel: 1 }).toBuffer()).setMimeType('image/png');
    n++;
  }
  return n ? `gaps filled in ${n} textures` : '';
}

// tiled UVs run far past 0..1, where they cannot be stored as short integers: squeeze each material's into 0..1 and let
// its texture transform undo it (16 bits over 40 repeats of a 512 px texture: a third of a texel)
function fitUV(doc) {
  const ext = doc.createExtension(KHRTextureTransform), use = new Map();
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    const uv = p.getAttribute('TEXCOORD_0'), mat = p.getMaterial();
    if (uv && mat) use.set(mat, (use.get(mat) || new Set()).add(uv));
  }
  for (const [mat, uvs] of use) {
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (const uv of uvs) { const a = uv.getMin([]), b = uv.getMax([]); for (const k of [0, 1]) { lo[k] = Math.min(lo[k], a[k]); hi[k] = Math.max(hi[k], b[k]); } }
    const infos = [mat.getBaseColorTexture() && mat.getBaseColorTextureInfo(), mat.getNormalTexture() && mat.getNormalTextureInfo()].filter(Boolean);
    if (!infos.length || (lo[0] >= 0 && lo[1] >= 0 && hi[0] <= 1 && hi[1] <= 1)) continue;
    const at = lo.map(Math.floor), size = Math.ceil(Math.max(hi[0] - at[0], hi[1] - at[1]));
    for (const uv of uvs) for (let i = 0, e = []; i < uv.getCount(); i++) { uv.getElement(i, e); uv.setElement(i, [(e[0] - at[0]) / size, (e[1] - at[1]) / size]); }
    for (const i of infos) i.setExtension('KHR_texture_transform', ext.createTransform().setOffset(at).setScale([size, size]));
  }
}

async function pack(src, out, cut, tex) {
  const id = path.basename(src, '.glb'), flat = !page && FLAT.has(id.replace(/_lod\d$/, ''));
  const doc = await io.read(path.join(ROOT, src)), log = [], level = src.startsWith('assets/level/');
  doc.setLogger({ debug() {}, info() {}, warn() {}, error: console.error });
  const filled = await fillGaps(doc);
  if (filled) log.push(filled);
  if (level) fitUV(doc);
  if (doc.getRoot().listAnimations().length && !page) log.push(clips(doc));   // (other engines may want every track)
  if (doc.getRoot().listSkins().length) log.push(body(doc, cut));
  // (pictures of 4096: a block of 8 pixels is so small on the figure that a lower quality looks the same)
  const big = tex ? [] : doc.getRoot().listTextures().filter((t) => (t.getSize()?.[0] || 0) > 2048).map((t) => t.getName());
  if (big.length) await doc.transform(F.textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 76, effort: 90, pattern: new RegExp(`^(${big.join('|')})$`) }));
  if (flat) await doc.transform(F.textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80, resize: [512, 512], slots: /metallicRoughness|occlusion/ }));
  if (flat) await doc.transform(F.textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 86, resize: [1024, 1024], slots: /emissive/ }));
  await doc.transform(
    F.resample({ tolerance: 1e-4 }),
    F.prune({ keepAttributes: true, keepExtras: true, keepLeaves: true }),
    F.dedup({ propertyTypes: ['Accessor', 'Texture'] }),   // (not materials: the game goes by their names)
    F.textureCompress({ encoder: sharp, targetFormat: 'webp', quality: level ? 76 : 86, effort: 90, ...(tex ? { resize: [tex, tex] } : {}), ...(big.length ? { pattern: new RegExp(`^(?!(${big.join('|')})$)`) } : {}) }),
    F.reorder({ encoder: MeshoptEncoder }),
    F.quantize({ quantizePosition: level ? 16 : 14, quantizeNormal: 8, quantizeTexcoord: level ? 16 : big.length ? 14 : 13, quantizeColor: level ? 8 : 16, quantizeWeight: 8, quantizeGeneric: 12, pattern: /^(?!_)/ }));   // (a level's floor lies millimetres over its terrain: steps of 1 mm)
  doc.createExtension(KHRMeshQuantization).setRequired(true);   // (quantize() forgets it when positions stay as they are)
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const bytes = await io.writeBinary(doc), to = path.join(ROOT, out);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, bytes);
  const json = src.replace(/\.glb$/, '.json');   // a level's heightmap, colliders, theme
  if (level && fs.existsSync(path.join(ROOT, json))) fs.writeFileSync(path.join(ROOT, out.replace(/\.glb$/, '.json')), JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, json), 'utf8'))));
  console.log(`${out}  ${(fs.statSync(path.join(ROOT, src)).size / 1e6).toFixed(2)} -> ${(bytes.length / 1e6).toFixed(2)} MB  ${log.join('  ')}`);
}

const args = process.argv.slice(2), page = args[0] === '--page';
if (page) args.shift();
const only = new Set(args), left = new Set(args);
if (page) {
  const list = new Set([...fs.readFileSync(path.join(ROOT, 'site/data/tools.json'), 'utf8').matchAll(/assets\/models\/[\w./-]+\.glb/g)].map((m) => m[0]));
  for (const src of list) {
    const id = path.basename(src, '.glb');
    left.delete(id);
    if (!only.size || only.has(id)) await pack(src, src.replace('assets/models/', 'assets/web/models/'), {});
  }
} else {
  // what the game loads: the roster's files and the levels
  const read = (n) => fs.readFileSync(path.join(ROOT, `site/js/game/${n}.js`), 'utf8');
  const lords = [...read('lords').matchAll(/import \{ [A-Z]+ \} from '\.\/(\w+)\.js'/g)].map((m) => m[1]);     // (each scene boss has a file of its own)
  const text = ['main', 'monsters', 'training', ...lords].map(read).join('\n');
  const jobs = [...text.matchAll(/assets\/game\/([\w/-]+)\.glb/g)].map((m) => m[1]).concat(['level', 'frost', 'magma', 'sky', 'deep', 'props', 'clam', 'geyser', 'bell'].map((n) => `level/${n}`))
    .concat([...read('elites').matchAll(/files\('(\w+)'\)/g)].map((m) => `monsters/${m[1]}_lod1`));   // (the monsters' chiefs)
  for (const name of new Set(jobs)) {
    const id = path.basename(name), src = name.startsWith('level/') ? `assets/${name}.glb` : `assets/models/${name}.glb`;
    left.delete(id);
    if (only.size && !only.has(id)) continue;
    const lod = LOD[id];
    await pack(lod?.from || src, `assets/game/${name}.glb`, lod || (/_lod\d$/.test(id) ? {} : FULL[id] || FULL.other), lod?.tex);
  }
}
if (left.size) { console.error(`no such model here: ${[...left].join(', ')}`); process.exitCode = 1; }
