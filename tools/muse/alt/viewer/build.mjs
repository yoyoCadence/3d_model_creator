// Builds the comparison page "kurumi viewer" into a folder: the page, the two models (packed), the three drawn views.
//   PACK_DIR=<dir with @gltf-transform/{core,extensions,functions}@4 meshoptimizer sharp> node build.mjs <outdir> [new.glb old.glb]
// Models: vertex data quantized and compressed (EXT_meshopt_compression), normals dropped (everything is unlit), every
// triangle kept. They are written as base64 text (.glb.b64.txt), because the page's host does not serve .glb.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const R = createRequire(path.join(process.env.PACK_DIR || '/tmp/web', 'x.js'));
const { NodeIO } = await import(R.resolve('@gltf-transform/core'));
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await import(R.resolve('@gltf-transform/extensions'));
const F = await import(R.resolve('@gltf-transform/functions'));
const { MeshoptEncoder, MeshoptDecoder } = await import(R.resolve('meshoptimizer'));
const sharp = R('sharp');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);

const HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.resolve(HERE, '../../../..');
const [out, a = path.join(ROOT, 'art/muse/alt/kurumi-a79/Kurumi-A79-Profile.glb'),
  b = path.join(ROOT, 'art/muse/studies/kurumi-v30/Kurumi-v30-Pocket.glb')] = process.argv.slice(2);
if (!out) throw new Error('node build.mjs <outdir>');
fs.mkdirSync(path.join(out, 'js'), { recursive: true });
fs.mkdirSync(path.join(out, 'data'), { recursive: true });

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const size = {};
for (const [name, file] of [['new', a], ['old', b]]) {
  const doc = await io.read(file);
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
    p.setAttribute('NORMAL', null);
    for (const t of p.listTargets()) t.setAttribute('NORMAL', null);
  }
  await doc.transform(F.prune({ keepLeaves: true }), F.reorder({ encoder: MeshoptEncoder }),
    F.quantize({ quantizePosition: 14, quantizeTexcoord: 12, quantizeColor: 12, quantizeWeight: 8 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const bin = await io.writeBinary(doc);
  fs.writeFileSync(path.join(out, 'data', `${name}.glb.b64.txt`), Buffer.from(bin).toString('base64'));
  size[name] = Math.ceil(bin.length / 3) * 4;
  console.log(name, (bin.length / 1e6).toFixed(2), 'MB');
}

// The drawn views, cut so that every picture shows the same part of the figure's space: x = -0.36..0.36, y = -0.02..1.04
// (heights of the figure; x = 0 is the column of the model's origin, refviews.placed()).
const VIEWS = { front: [350.189, 6.5, 807.5], side: [923.309, 7.5, 807.5], back: [1576.312, 5.5, 807.5] };   // column, crown, sole
const src = path.join(ROOT, 'art/muse/studies/kurumi-v5/turnaround.png');
const { width, height } = await sharp(src).metadata();
const info = { views: {}, bytes: {} };
for (const [name, [cx, top, bot]] of Object.entries(VIEWS)) {
  const s = bot - top, x0 = cx - 0.36 * s, x1 = cx + 0.36 * s, y0 = bot - 1.04 * s, y1 = bot + 0.02 * s, k = 2;
  const pad = 60;   // extend first: the views reach beyond the sheet
  const big = await sharp(src).extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: 'copy' }).png().toBuffer();
  const X = Math.round(x0 + pad), Y = Math.round(y0 + pad), W = Math.round(x1 - x0), H = Math.round(y1 - y0);
  const buf = await sharp(big).extract({ left: X, top: Y, width: W, height: H }).resize(W * k, H * k, { kernel: 'lanczos3' }).jpeg({ quality: 88 }).toBuffer();
  fs.writeFileSync(path.join(out, 'data', `ref_${name}.jpg`), buf);
  info.views[name] = [(X - pad - cx) / s, (X - pad + W - cx) / s, (bot - (Y - pad + H)) / s, (bot - (Y - pad)) / s];   // left, right, bottom, top
  console.log(name, W, H);
}
info.bytes = size;
fs.writeFileSync(path.join(out, 'data', 'info.json'), JSON.stringify(info));
for (const f of ['index.html', 'app.js']) fs.copyFileSync(path.join(HERE, f), path.join(out, f === 'app.js' ? 'js/app.js' : f));
for (const f of ['viewer.js', 'outline.js']) fs.copyFileSync(path.join(ROOT, 'site/js', f), path.join(out, 'js', f));   // SpringBones of the game
console.log('built', out);
