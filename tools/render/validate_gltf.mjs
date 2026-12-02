// Validate every GLB listed in site/data/tools.json with the Khronos glTF Validator (Apache-2.0) and store
// a summary per model (and per LOD) under `validation` in tools.json; the inspector shows it.
// Usage: (cd /tmp/web && npm i gltf-validator@2.0.0-dev.3.10) && VALIDATOR_DIR=/tmp/web node tools/render/validate_gltf.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const validator = createRequire(path.join(process.env.VALIDATOR_DIR || '/tmp/web', '/'))('gltf-validator');
const DATA = path.join(ROOT, 'site/data/tools.json');
const data = JSON.parse(fs.readFileSync(DATA, 'utf8'));

async function check(rel) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, rel)));
  const r = await validator.validateBytes(bytes, { maxIssues: 200, externalResourceFunction: () => Promise.reject(new Error('external')) });
  const codes = {};
  for (const m of r.issues.messages) if (m.severity <= 1) codes[m.code] = (codes[m.code] || 0) + 1;  // errors + warnings
  return { errors: r.issues.numErrors, warnings: r.issues.numWarnings, codes };
}

let files = 0, errors = 0, warnings = 0;
for (const tool of data.tools) {
  for (const m of Object.values(tool.models)) {
    for (const entry of [m, ...(m.lods || [])]) {
      entry.validation = await check(entry.glb);
      files++; errors += entry.validation.errors; warnings += entry.validation.warnings;
      if (entry.validation.errors) console.log('ERROR', entry.glb, JSON.stringify(entry.validation.codes));
    }
  }
}
data.validator = { name: 'Khronos glTF Validator', version: validator.version(), checked: files };
fs.writeFileSync(DATA, JSON.stringify(data, null, 2) + '\n');
console.log(`validated ${files} GLBs: ${errors} errors, ${warnings} warnings`);
