// Plays with one asset on the real page, headless: node lab/tools/play_check.mjs <id> <out.jpg> '<steps json>'
// steps: {"at":[x,y]} clicks the model there (0..1 of the stage) · {"press":"文字"} presses the button whose words contain it · {"css":"selector"} clicks that button, e.g. "[data-c=Weights][aria-label$=加]" · {"wait":seconds} · {"until":"expression in the page"}, e.g. "!document.querySelector('[data-m=Turn] small')" = Turn may be started · {"shot":"label"} · {"type":"Hello{Enter}","pace":350} presses keys · {"slide":["Control",0.7]} moves its slider · {"drag":[x0,y0,x1,y1]} · {"tab":"look"}
// Every shot also prints the message on the stage. LAB_DIR and THREE_DIR as in page_check.mjs. Time on the page runs as fast as this machine draws: wait generously.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const LAB = path.resolve(process.env.LAB_DIR ?? path.join(path.dirname(new URL(import.meta.url).pathname), '..')), THREE_DIR = process.env.THREE_DIR ?? '/tmp/web/node_modules/three', [id, out, steps] = process.argv.slice(2), errors = [], shots = [];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.css': 'text/css' };
const server = http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), p = path.join(LAB, u === '/' ? 'index.html' : u); if (!p.startsWith(LAB) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(p)] ?? 'application/octet-stream' }); fs.createReadStream(p).pipe(r); }); await new Promise((r) => server.listen(0, '127.0.0.1', r));
const { chromium } = createRequire(import.meta.url)('playwright'), browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await browser.newPage({ viewport: { width: 1000, height: 760 } }); p.setDefaultTimeout(60000); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|404/.test(m.text())) errors.push(m.text()); });
await p.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({ path: path.join(THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' })); await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
await p.goto(`http://127.0.0.1:${server.address().port}/#${id}`); await p.waitForFunction(() => document.getElementById('stage').dataset.state === 'ready'); await p.evaluate(() => document.getElementById('stage').scrollIntoView()); await p.waitForTimeout(500);
const box = await p.locator('#view').boundingBox(), xy = ([x, y]) => [box.x + x * box.width, box.y + y * box.height];
for (const s of JSON.parse(steps)) {
  if (s.at) await p.mouse.click(...xy(s.at)); if (s.tab) await p.click(`#tab-${s.tab}`);
  if (s.css) await p.locator(s.css).first().click({ force: true });
  if (s.press) { const b = p.locator('#controls button, #motions button', { hasText: s.press }).first(); if (await b.count()) await b.click({ force: true }); else errors.push(`no button "${s.press}"`); }
  if (s.type) { await p.locator('#view').focus(); for (const k of s.type.split(/(\{\w+\})/).filter(Boolean)) if (/^\{/.test(k)) await p.keyboard.press(k.slice(1, -1), { delay: 60 }); else for (const c of k) { await p.keyboard.press(c === ' ' ? 'Space' : /[A-Z!"#$%&()*+:?_]/.test(c) ? `Shift+${c}` : c, { delay: 60 }); await p.waitForTimeout(s.pace ?? 350); } }
  if (s.slide) await p.locator(`#controls input[data-c="${s.slide[0]}"]`).evaluate((e, v) => { e.value = v * 100; e.dispatchEvent(new Event('input', { bubbles: true })); }, s.slide[1]);
  if (s.drag) { await p.mouse.move(...xy(s.drag)); await p.mouse.down(); await p.mouse.move(...xy(s.drag.slice(2)), { steps: 8 }); await p.mouse.up(); }
  if (s.until) await p.waitForFunction((e) => (0, eval)(e), s.until, { timeout: 80000 }).catch(() => errors.push(`never: ${s.until}`));
  if (s.wait) await p.waitForTimeout(s.wait * 1000);
  if (s.shot) { shots.push({ label: s.shot, png: await p.locator('#stage').screenshot() }); console.log(s.shot, '|', await p.locator('#note').innerText().catch(() => ''), '|', (await p.locator('#controls button, #motions button').allInnerTexts()).join(' / ').replace(/\n/g, ' ')); }
}
await browser.close(); server.close(); const sharp = createRequire(path.join(process.env.PACK_DIR ?? '/tmp/web', 'x.js'))('sharp'), W = 640, H = Math.round(W * box.height / box.width), C = Math.min(3, shots.length);
await sharp({ create: { width: C * W, height: Math.ceil(shots.length / C) * H, channels: 3, background: '#222' } }).composite(await Promise.all(shots.map(async (s, i) => ({ input: await sharp(s.png).resize(W, H, { fit: 'fill' }).toBuffer(), left: (i % C) * W, top: Math.floor(i / C) * H })))).jpeg({ quality: 88 }).toFile(out);
console.log(errors.length ? 'ERRORS\n' + [...new Set(errors)].join('\n') : 'play ok'); process.exit(errors.length ? 1 : 0);
