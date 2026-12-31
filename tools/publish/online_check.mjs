// Loads a page the way it is online: a server that holds exactly the files online.py says it will (no .glb, only .b64.txt),
// and says what was asked for in vain (the .glb files themselves always are). Exit 1 on a script error or a model that did not come.
//   python3 tools/publish/online.py game /tmp/up/game list.json
//   THREE_DIR=/tmp/web/node_modules/three node tools/publish/online_check.mjs game|page /tmp/up/game
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), MODS = path.dirname(process.env.THREE_DIR);
const [which, dir] = process.argv.slice(2), have = new Set(JSON.parse(fs.readFileSync(path.join(dir, 'held.json'), 'utf8'))), missed = new Set();
const file = (p) => (p === 'index.html' ? path.join(dir, p) : path.join(ROOT, p === 'thumb.jpg' && which === 'page' ? 'site/thumb_page.jpg'
  : p.startsWith('assets/models/') ? p.replace('assets/models/', 'assets/web/models/') : p.startsWith('assets/') ? p : `site/${p}`));
const MIME = { html: 'text/html', js: 'text/javascript', json: 'application/json', txt: 'text/plain', jpg: 'image/jpeg', png: 'image/png' };
const srv = http.createServer((q, r) => {
  const p = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html';
  if (!have.has(p) || !fs.existsSync(file(p))) { missed.add(p); r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': MIME[p.split('.').pop()] || 'text/plain' });
  fs.createReadStream(file(p)).pipe(r);
}).listen(0);
await new Promise((r) => srv.once('listening', r));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 900, height: 600 } }), errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.route('https://cdn.jsdelivr.net/npm/**', (r) => { const [, n, x] = r.request().url().match(/npm\/(three|gifenc|fflate)@[^/]+\/(.*)/) || []; return n ? r.fulfill({ path: path.join(MODS, n, x), contentType: 'text/javascript' }) : r.abort(); });
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
if (which === 'game') {
  await page.addInitScript(() => { localStorage.setItem('ember.level', 'deep'); localStorage.setItem('ember.char', 'kai'); localStorage.setItem('ember.prefs', '{"quality":"low"}'); });
}
await page.goto(`http://localhost:${srv.address().port}/`);
if (which === 'game') {
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 90000 });
  // every figure of the game once, then a wave
  console.log((await page.evaluate(async () => {
    const load = (x) => import(new URL(`js/game/${x}.js`, location.href)), { Actor } = await load('actor'), { MONSTERS } = await load('monsters'), { CHIEFS } = await load('elites'), { LORDS } = await load('lords'), { DUMMY } = await load('training');
    const o = [], g = window.__game;
    g.stop();
    for (const c of [...['ember', 'frost', 'magma', 'sky', 'deep'].flatMap((k) => [MONSTERS[k], CHIEFS[k], LORDS[k]]), DUMMY]) for (const u of new Set([c.url, c.lod || c.url])) { const a = await Actor.load(c, null, u, 1); o.push(c.name); a.dispose(); }
    g.runMode = 'story'; g.newRun();
    for (let i = 0; i < 3000 && !g.enemies.length; i++) { g.step(1 / 60, { x: 0, y: 0 }); if (i % 20 === 0) await new Promise((r) => setTimeout(r, 10)); }
    return [`${o.length} figures`, g.levelId, `${g.enemies.length} opponents`];
  })).join(' | '));
} else {
  await page.waitForFunction(() => window.__page?.stage?.cast?.length === 2, null, { timeout: 60000 });
  console.log(await page.evaluate(() => `${document.title}, ${document.images.length} pictures, ${[...document.images].filter((i) => i.complete && !i.naturalWidth && i.getAttribute('src')).length} broken`));
}
const lost = [...missed].filter((p) => !(p.endsWith('.glb') && have.has(`${p}.b64.txt`)) && p !== 'favicon.ico');
console.log('asked for and not there:', lost.join(', ') || 'nothing');
if (errors.length) console.log('errors', JSON.stringify(errors));
await browser.close();
srv.close();
process.exit(errors.length || lost.length ? 1 : 0);
