// Test of the bench in a headless browser, against a drawing whose answer is known: the page photographs the loaded model from
// three sides at known places, puts the pictures on one shaded sheet, reads that sheet as a drawing and must find the same views,
// places and sizes, and scores close to perfect. A red patch painted on one figure must come back as its worst place.
//   THREE_DIR=<node_modules/three> node check.mjs <built page dir> <outdir> [width x height] [light|dark] [another.glb]
// With another.glb (on a page built with a sample) that model comes in through the file button, is lit, turned by 8 degrees and
// drawn on nothing (a transparent PNG); then the button that looks for the angle must find the 8 degrees.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, out, size = '1280x860', theme = 'light', other] = process.argv.slice(2), [w, h] = size.split('x').map(Number), NM = process.env.THREE_DIR || '/tmp/web/node_modules/three';
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.txt': 'text/plain' }, bad = [];
const ok = (what, on, more = '') => { console.log(on ? 'ok  ' : 'FAIL', what, more); if (!on) bad.push(what); };
const srv = http.createServer((q, r) => { const p = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(p, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(b); }); });
await new Promise((r) => srv.listen(0, r));
const browser = await chromium.launch(), pg = await browser.newPage({ viewport: { width: w, height: h }, colorScheme: theme }), errs = [];
pg.on('console', (m) => m.type() === 'error' && !/404|ERR_FAILED/.test(m.text()) && errs.push(m.text())); pg.on('pageerror', (e) => errs.push(String(e)));
await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({ path: NM + new URL(r.request().url()).pathname.replace('/npm/three@0.170.0', ''), contentType: 'text/javascript' }));
await pg.route(/fonts\.g/, (r) => r.abort());
const ready = (n) => pg.waitForFunction((k) => window.__ready >= k, n, { timeout: 40000 }).catch(async (e) => { console.log('the page says:', await pg.textContent('#say'), errs); await pg.screenshot({ path: path.join(out, 'stuck.png') }); throw e; }),
  state = () => pg.evaluate(() => __bench.figs().map((f) => ({ view: f.view, ...f.score, cam: f.cam, box: f.box, worst: f.worst?.map((p) => [p.x, p.y, p.r, p.say]) })));
const t0 = Date.now(); await pg.goto(`http://localhost:${srv.address().port}/`); await ready(1);
console.log('open', Date.now() - t0, 'ms'); console.table((await state()).map((f) => ({ view: f.view, iou: f.iou.toFixed(3), edge: f.edge.toFixed(2), dE: f.dE.toFixed(2), az: f.cam.az, k: f.cam.k.toFixed(1), worst: f.worst.map((p) => p[3]).slice(0, 3).join(' / ') })));
await pg.screenshot({ path: path.join(out, 'open.png') }); await pg.screenshot({ path: path.join(out, 'full.png'), fullPage: true });
for (const m of ['fade', 'line', 'heat', 'blink']) { await pg.click(`#mode-${m}`); await pg.waitForTimeout(500); await pg.locator('#stage').screenshot({ path: path.join(out, `${m}.png`) }); }
await pg.click('#mode-split'); await pg.click('#w-0'); await pg.waitForTimeout(400); await pg.locator('#stage').screenshot({ path: path.join(out, 'worst.png') });
ok('no sideways scroll', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

// a drawing made of the model itself
const off = other ? 8 : 0, want = [[off, 300, 330], [90, 760, 330], [180, 1210, 330]], tall = 600, now = () => pg.evaluate(() => __ready);
if (other) { let n = await now(); await pg.setInputFiles('#modfile', other); await ready(n + 1); n = await now(); await pg.evaluate(() => document.getElementById('light-lit').click()); await ready(n + 1); }
const sent = await pg.evaluate(async ({ want, tall, clear }) => {
  const B = __bench, m = B.model(), c = Object.assign(document.createElement('canvas'), { width: 1500, height: 660 }), g = c.getContext('2d'), k = tall / m.size.y;
  const sky = g.createLinearGradient(0, 0, 1500, 660); sky.addColorStop(0, '#d2d4da'); sky.addColorStop(1, '#b9bbc4'); g.fillStyle = sky; if (!clear) g.fillRect(0, 0, 1500, 660);
  for (const [az, ox, oy] of want) { const r = [0, 0, 1500, 660]; g.drawImage(B.render({ az, el: 0, fov: 0, k, ox, oy }, r, 1500, 660), 0, 0); }
  g.fillStyle = '#ff2020'; g.fillRect(745, 300, 34, 34);
  const n = window.__ready; await B.openDrawing([{ name: 'self.png', blob: await new Promise((q) => c.toBlob(q)) }]); return { n, k, png: c.toDataURL() };
}, { want, tall, clear: !!other });
fs.writeFileSync(path.join(out, 'self_sheet.png'), Buffer.from(sent.png.split(',')[1], 'base64'));
await ready(sent.n + 1);
if (other) { ok('taken for the front', (await state())[0].cam.az === 0); await pg.click('#f-0'); await pg.click('#turn'); await pg.waitForFunction(() => /畫的|已經最像/.test(document.getElementById('say').textContent), null, { timeout: 30000 }); console.log(await pg.textContent('#say')); }
await pg.click('#f-1'); await pg.waitForTimeout(400); await pg.screenshot({ path: path.join(out, 'self.png') }); await pg.click('#f-0'); await pg.click('#mode-heat'); await pg.waitForTimeout(400); await pg.locator('#stage').screenshot({ path: path.join(out, 'self_heat.png') }); await pg.click('#mode-split');
const got = await state(); console.table(got.map((f) => ({ view: f.view, iou: f.iou.toFixed(4), edge: f.edge.toFixed(3), dE: f.dE.toFixed(2), az: f.cam.az, dk: (f.cam.k / sent.k - 1).toFixed(4), ox: f.cam.ox.toFixed(1), oy: f.cam.oy.toFixed(1) })));
ok('three figures', got.length === 3);
got.forEach((f, i) => {
  const [az, ox, oy] = want[i]; ok(`figure ${i + 1} seen from ${az}`, Math.abs(f.cam.az - az) <= (off ? 1 : 0), `got ${f.cam.az}`);
  ok(`figure ${i + 1} in place`, Math.hypot(f.cam.ox - ox, f.cam.oy - oy) < 1.5 && Math.abs(f.cam.k / sent.k - 1) < 0.006); ok(`figure ${i + 1} scores`, f.iou > 0.97 && f.edge < 0.15 && f.dE < (i === 1 ? 6 : 3), `${f.iou.toFixed(4)} ${f.edge.toFixed(3)} ${f.dE.toFixed(2)}`);
});
const p = got[1]?.worst[0]; ok('the painted patch is the worst place', p && Math.abs(p[0] - 762) < 24 && Math.abs(p[1] - 317) < 24, JSON.stringify(p));
if (!other && await pg.locator('#sample-1').count()) {   // a second model on the first drawing keeps the scores of the first
  let n = await pg.evaluate(() => __ready); await pg.click('#sample-0'); await ready(n + 2); n = await pg.evaluate(() => __ready); await pg.click('#sample-1'); await ready(n + 1); await pg.waitForTimeout(300);
  ok('scores of the previous model are kept', (await pg.locator('#key span').count()) === 2 && (await pg.locator('#s-dE i').count()) === 2 * (await state()).length);
  await pg.screenshot({ path: path.join(out, 'second.png'), fullPage: true });
}
ok('no script errors', !errs.length, errs.join(' | ')); await browser.close(); srv.close(); process.exit(bad.length ? 1 : 0);
