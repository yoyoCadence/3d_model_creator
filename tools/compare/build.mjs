// Builds the page "turnaround bench" into a folder.
//   node build.mjs <outdir>                                  the bare page: the user brings the files
//   PACK_DIR=<dir with @gltf-transform/{core,extensions,functions}@4 meshoptimizer> node build.mjs <outdir> <drawing.png> <name=model.glb> [name=model.glb ...]
//                                                            with a sample; the first model opens with the page
// Models are written as base64 text (.b64.txt), because the page's host does not serve .glb. Unlit models lose their normals.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const HERE = path.dirname(new URL(import.meta.url).pathname), [out, drawing, ...models] = process.argv.slice(2);
if (!out) throw new Error('node build.mjs <outdir> [drawing name=model.glb ...]');
fs.mkdirSync(path.join(out, 'js'), { recursive: true });
for (const [f, to] of [['index.html', 'index.html'], ['app.js', 'js/app.js'], ['measure.js', 'js/measure.js']]) fs.copyFileSync(path.join(HERE, f), path.join(out, to));
if (drawing) {
  const R = createRequire(path.join(process.env.PACK_DIR || '/tmp/web', 'x.js'));
  const { NodeIO } = await import(R.resolve('@gltf-transform/core')), { ALL_EXTENSIONS, EXTMeshoptCompression } = await import(R.resolve('@gltf-transform/extensions'));
  const F = await import(R.resolve('@gltf-transform/functions')), { MeshoptEncoder, MeshoptDecoder } = await import(R.resolve('meshoptimizer'));
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  fs.mkdirSync(path.join(out, 'data'), { recursive: true });
  const file = `drawing${path.extname(drawing)}`, list = { drawing: { name: path.basename(drawing), file }, models: [] };
  fs.copyFileSync(drawing, path.join(out, 'data', file));
  for (const [i, m] of models.entries()) {
    const [name, src] = m.split('='), doc = await io.read(src);
    for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) if (p.getMaterial()?.getExtension('KHR_materials_unlit')) { p.setAttribute('NORMAL', null); for (const t of p.listTargets()) t.setAttribute('NORMAL', null); }
    await doc.transform(F.prune({ keepLeaves: true }), F.reorder({ encoder: MeshoptEncoder }), F.quantize({ quantizePosition: 14, quantizeTexcoord: 12, quantizeColor: 12, quantizeWeight: 8 }));
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
    const text = Buffer.from(await io.writeBinary(doc)).toString('base64'); fs.writeFileSync(path.join(out, 'data', `model${i}.b64.txt`), text);
    list.models.push({ name, file: `model${i}.b64.txt`, bytes: text.length }); console.log(name, (text.length / 1e6).toFixed(2), 'MB');
  }
  fs.writeFileSync(path.join(out, 'data', 'samples.json'), JSON.stringify(list));
}
console.log('built', out);
