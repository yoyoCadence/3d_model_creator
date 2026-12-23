// Undoes tools/pack/pack_game.mjs in the browser, for a file someone takes away: a packed model (meshopt buffers, whole-number
// vertices, WebP pictures) becomes an ordinary glTF 2.0 binary that Blender, Unity, Unreal and Godot read without add-ons.
//   const bytes = await plainGLB(await fetchGLB(url), meshoptDecoder);        a file that is not packed comes back as it is

const PACKED = ['EXT_meshopt_compression', 'KHR_mesh_quantization', 'EXT_texture_webp'];
const TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const TOP = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

export async function plainGLB(bytes, decoder) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), jl = dv.getUint32(12, true);
  const g = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jl)));
  if (!g.extensionsUsed?.some((e) => PACKED.includes(e))) return bytes;
  const bin = bytes.subarray(28 + jl, 28 + jl + dv.getUint32(20 + jl, true)), D = await decoder();

  // ---- what each buffer view and each accessor holds
  const views = g.bufferViews.map((v) => {
    const c = v.extensions?.EXT_meshopt_compression;
    if (!c) return { data: bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), stride: v.byteStride };
    const data = new Uint8Array(c.count * c.byteStride);
    D.decodeGltfBuffer(data, c.count, c.byteStride, bin.subarray(c.byteOffset || 0, (c.byteOffset || 0) + c.byteLength), c.mode, c.filter);
    return { data, stride: v.byteStride };
  });
  const read = (a) => {
    if (a.sparse) throw new Error('sparse accessor');
    const n = SIZE[a.type], T = TYPES[a.componentType], out = new T(a.count * n), v = views[a.bufferView];
    if (!v) return out;
    const step = v.stride || n * T.BYTES_PER_ELEMENT, at = a.byteOffset || 0, raw = new Uint8Array(out.buffer);
    for (let i = 0, w = n * T.BYTES_PER_ELEMENT; i < a.count; i++) raw.set(v.data.subarray(at + i * step, at + i * step + w), i * w);
    return out;
  };
  const real = (a) => {
    const x = read(a);
    if (a.componentType === 5126) return x;
    const top = a.normalized ? TOP[a.componentType] : 1;
    return Float32Array.from(x, (v) => Math.max(v / top, a.normalized ? -1 : -Infinity));
  };
  const unit = (x, n, of = n) => {
    for (let i = 0; i < x.length; i += n) {
      let l = 0;
      for (let k = 0; k < of; k++) l += x[i + k] ** 2;
      l = Math.sqrt(l);
      if (l < 1e-6) { x[i + of - 1] = 1; continue; }
      for (let k = 0; k < of; k++) x[i + k] /= l;
    }
    return x;
  };

  const data = new Map();                                    // accessor -> its new numbers
  const keep = (i, make) => { if (!data.has(i)) data.set(i, make(g.accessors[i])); return data.get(i); };
  for (const mesh of g.meshes || []) for (const p of mesh.primitives) {
    for (const [k, i] of Object.entries(p.attributes)) keep(i, (a) => (k.startsWith('JOINTS') ? read(a) : k === 'NORMAL' ? unit(real(a), 3) : k === 'TANGENT' ? unit(real(a), 4, 3) : real(a)));
    for (const t of p.targets || []) for (const i of Object.values(t)) keep(i, real);
  }
  for (const an of g.animations || []) for (const c of an.channels) keep(an.samplers[c.sampler].output, (a) => (c.target.path === 'rotation' ? unit(real(a), 4) : real(a)));

  // ---- a packed body is squeezed into -1..1 and its skin stretches it back: put the size into the vertices again
  const parent = new Map();
  (g.nodes || []).forEach((n, i) => (n.children || []).forEach((c) => parent.set(c, i)));
  const world = (i) => { const n = g.nodes[i], m = n.matrix || compose(n.translation || [0, 0, 0], n.rotation || [0, 0, 0, 1], n.scale || [1, 1, 1]); return parent.has(i) ? mul(world(parent.get(i)), m) : m; };
  const done = new Set();
  (g.skins || []).forEach((s, si) => {
    if (s.inverseBindMatrices == null || done.has(s.inverseBindMatrices)) return;
    done.add(s.inverseBindMatrices);
    const ibm = keep(s.inverseBindMatrices, real), M = mul(world(s.joints[0]), [...ibm.subarray(0, 16)]), inv = invert(M), moved = new Set();
    if (M.every((v, k) => Math.abs(v - (k % 5 ? 0 : 1)) < 1e-4)) return;
    for (let j = 0; j < s.joints.length; j++) ibm.set(mul([...ibm.subarray(j * 16, j * 16 + 16)], inv), j * 16);
    const same = g.skins.map((x, i) => (x.inverseBindMatrices === s.inverseBindMatrices ? i : -1));
    const move = (i, w) => {
      if (i == null || moved.has(i)) return;
      moved.add(i);
      const x = data.get(i);
      for (let q = 0; q < x.length; q += 3) { const [a, b, c] = [x[q], x[q + 1], x[q + 2]]; for (let r = 0; r < 3; r++) x[q + r] = M[r] * a + M[4 + r] * b + M[8 + r] * c + w * M[12 + r]; }
    };
    for (const n of g.nodes) if (n.mesh != null && same.includes(n.skin)) for (const p of g.meshes[n.mesh].primitives) { move(p.attributes.POSITION, 1); for (const t of p.targets || []) move(t.POSITION, 0); }
  });

  // ---- pictures: JPEG, or PNG where a material looks through them
  const clear = new Set();
  for (const m of g.materials || []) if (m.alphaMode && m.alphaMode !== 'OPAQUE') clear.add(m.pbrMetallicRoughness?.baseColorTexture?.index);
  const holes = new Set([...clear].map((t) => g.textures?.[t]).filter(Boolean).map((t) => t.extensions?.EXT_texture_webp?.source ?? t.source));
  const pics = await Promise.all((g.images || []).map(async (im, i) => {
    const src = views[im.bufferView].data;
    if (im.mimeType !== 'image/webp') return src;
    const bmp = await createImageBitmap(new Blob([src], { type: im.mimeType }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const c = document.createElement('canvas');
    c.width = bmp.width;
    c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    im.mimeType = holes.has(i) ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((r) => c.toBlob(r, im.mimeType, 0.94));
    return new Uint8Array(await blob.arrayBuffer());
  }));
  for (const t of g.textures || []) if (t.extensions?.EXT_texture_webp) { t.source = t.extensions.EXT_texture_webp.source; delete t.extensions; }

  // ---- write it all down again, one view each
  const out = [], parts = [];
  let at = 0;
  const put = (u8, more = {}) => {
    parts.push([at, u8]);
    out.push({ buffer: 0, byteOffset: at, byteLength: u8.byteLength, ...more });
    at = (at + u8.byteLength + 3) & ~3;
    return out.length - 1;
  };
  const vertex = new Set((g.meshes || []).flatMap((m) => m.primitives.flatMap((p) => [p.attributes, ...(p.targets || [])].flatMap((o) => Object.values(o))))), index = new Set((g.meshes || []).flatMap((m) => m.primitives.map((p) => p.indices)));
  g.accessors.forEach((a, i) => {
    const x = keep(i, read), n = SIZE[a.type];
    if (x instanceof Float32Array) { a.componentType = 5126; delete a.normalized; }
    delete a.byteOffset;
    if (a.min || a.max) {
      const lo = new Array(n).fill(Infinity), hi = new Array(n).fill(-Infinity);
      for (let q = 0; q < x.length; q++) { lo[q % n] = Math.min(lo[q % n], x[q]); hi[q % n] = Math.max(hi[q % n], x[q]); }
      a.min = lo;
      a.max = hi;
    }
    a.bufferView = put(new Uint8Array(x.buffer), vertex.has(i) ? { target: 34962 } : index.has(i) ? { target: 34963 } : {});
  });
  (g.images || []).forEach((im, i) => { im.bufferView = put(pics[i]); });
  g.bufferViews = out;
  g.buffers = [{ byteLength: at }];
  for (const k of ['extensionsUsed', 'extensionsRequired']) if (g[k]) { g[k] = g[k].filter((e) => !PACKED.includes(e)); if (!g[k].length) delete g[k]; }

  const head = new TextEncoder().encode(JSON.stringify(g)), hl = (head.length + 3) & ~3, file = new Uint8Array(28 + hl + at), w = new DataView(file.buffer);
  [0x46546C67, 2, file.length, hl, 0x4E4F534A].forEach((v, i) => w.setUint32(i * 4, v, true));
  file.fill(0x20, 20, 20 + hl);
  file.set(head, 20);
  w.setUint32(20 + hl, at, true);
  w.setUint32(24 + hl, 0x004E4942, true);
  for (const [o, u8] of parts) file.set(u8, 28 + hl + o);
  return file;
}

const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const compose = (t, [x, y, z, w], s) => [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
  2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
  2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1];
/** Inverse of an affine matrix (columns first). */
function invert(m) {
  const [a, b, c, , d, e, f, , g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, k = 1 / (a * A + b * B + c * C);
  const o = [A * k, (c * h - b * i) * k, (b * f - c * e) * k, 0, B * k, (a * i - c * g) * k, (c * d - a * f) * k, 0, C * k, (b * g - a * h) * k, (a * e - b * d) * k, 0, 0, 0, 0, 1];
  for (let r = 0; r < 3; r++) o[12 + r] = -(o[r] * m[12] + o[4 + r] * m[13] + o[8 + r] * m[14]);
  return o;
}
