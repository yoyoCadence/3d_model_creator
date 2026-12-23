// What a visitor downloads from the online page: every packed model (assets/web/models, see pack_game.mjs --page) goes
// through site/js/plain_glb.js in headless Chromium and must come out as valid, ordinary glTF 2.0 (exit 1 otherwise).
//   THREE_DIR=/tmp/web/node_modules/three VALIDATOR_DIR=/tmp/web node tools/render/plain_check.mjs [outdir | ""] [part of the path]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const validator = createRequire(path.join(process.env.VALIDATOR_DIR, 'x.js'))('gltf-validator');
const HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.resolve(HERE, '../..');
const [out = '', only = ''] = process.argv.slice(2);
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch();
const list = fs.readdirSync(path.join(ROOT, 'assets/web/models'), { recursive: true }).map(String).filter((f) => f.endsWith('.glb') && f.includes(only)).sort();
let bad = 0;
const one = async (page, f) => {
  const b64 = await page.evaluate(async (u) => {
    const { plainGLB } = await import('/site/js/plain_glb.js'), { MeshoptDecoder: D } = await import('/_three/examples/jsm/libs/meshopt_decoder.module.js');
    const x = await plainGLB(new Uint8Array(await (await fetch(u)).arrayBuffer()), () => D.ready.then(() => D));
    return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(new Blob([x])); });
  }, `/assets/web/models/${f}`);
  const bytes = Buffer.from(b64, 'base64'), r = await validator.validateBytes(new Uint8Array(bytes), { maxIssues: 20 });
  const ext = r.info.extensionsRequired || [], errs = r.issues.messages.filter((m) => m.severity === 0);
  if (errs.length || ext.length) { bad++; console.log('BAD', f, ext, JSON.stringify(errs.slice(0, 3))); } else console.log('ok', f, (bytes.length / 1e6).toFixed(2), 'MB', r.issues.numWarnings, 'warnings');
  if (out) { const to = path.join(out, f.replace(/\//g, '_')); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(to, bytes); }
};
await Promise.all([0, 1, 2].map(async (k) => {
  const page = await browser.newPage();
  await page.route('**/_three/**', (r) => r.fulfill({ path: path.join(process.env.THREE_DIR, r.request().url().split('/_three/')[1]), contentType: 'text/javascript' }));
  await page.route('**/blank', (r) => r.fulfill({ body: '<!doctype html>', contentType: 'text/html' }));
  await page.goto(`${new URL(url).origin}/blank`);
  for (const f of list.filter((_, i) => i % 3 === k)) await one(page, f).catch((e) => { bad++; console.log('BAD', f, e.message); });
}));
await browser.close();
srv.kill();
console.log(`${list.length} models, ${bad} bad`);
process.exit(bad ? 1 : 0);
