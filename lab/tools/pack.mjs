// Shrinks an exported GLB (WebP textures, meshopt geometry) and checks it with the Khronos validator.
// Libraries come from PACK_DIR (default /tmp/web): @gltf-transform/{core,extensions,functions}@4 meshoptimizer sharp gltf-validator@2.0.0-dev.3.10
import { createRequire } from 'node:module'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const DIR = process.env.PACK_DIR ?? '/tmp/web', req = createRequire(path.join(DIR, 'x.js')), load = (n) => import(pathToFileURL(req.resolve(n)).href);
export async function pack(buffer) {
  const [{ NodeIO }, { ALL_EXTENSIONS }, F, { MeshoptEncoder, MeshoptDecoder }] = await Promise.all(['@gltf-transform/core', '@gltf-transform/extensions', '@gltf-transform/functions', 'meshoptimizer'].map(load)); await MeshoptEncoder.ready; await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), doc = await io.readBinary(new Uint8Array(buffer));
  await doc.transform(F.dedup(), F.prune({ keepAttributes: false }), F.textureCompress({ encoder: req('sharp'), targetFormat: 'webp', quality: 86, resize: [1024, 1024] }), F.meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 15, quantizeTexcoord: 13 })); return Buffer.from(await io.writeBinary(doc));
}
export async function validate(buffer) { const r = await req('gltf-validator').validateBytes(new Uint8Array(buffer), { maxIssues: 50 }), i = r.issues; return { errors: i.numErrors, warnings: i.numWarnings, first: i.messages.filter((m) => m.severity === 0).slice(0, 3).map((m) => `${m.code} ${m.pointer}`) }; }
