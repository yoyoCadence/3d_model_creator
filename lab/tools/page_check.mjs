// Looks at the lab page the way a visitor would, headless. node lab/tools/page_check.mjs <out dir> [asset id …]
// LAB_DIR=<folder made by lab.mjs publish> checks the packed page instead.
// Pictures of the gallery and of each asset (1280, 720 and 390 px wide), presses every control and motion once, fails on any page error or sideways scroll.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const LAB = path.resolve(process.env.LAB_DIR ?? path.join(path.dirname(new URL(import.meta.url).pathname), '..')), THREE_DIR = process.env.THREE_DIR ?? '/tmp/web/node_modules/three', [out, ...ids] = process.argv.slice(2), errors = [];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.css': 'text/css' };
const server = http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), p = path.join(LAB, u === '/' ? 'index.html' : u); if (!p.startsWith(LAB) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(p)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(p).pipe(r); }).listen(0);
const { chromium } = createRequire(import.meta.url)('playwright'), browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); fs.mkdirSync(out, { recursive: true });
const base = `http://127.0.0.1:${server.address().port}/`;
async function page(w, h, scheme = 'light') {
  const p = await browser.newPage({ viewport: { width: w, height: h }, colorScheme: scheme }); p.setDefaultTimeout(60000);
  p.on('pageerror', (e) => errors.push(`${p.url().split('#')[1] ?? 'gallery'}: ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|status of 404/.test(m.text())) errors.push(`${p.url().split('#')[1] ?? 'gallery'}: ${m.text()}`); }); p.on('response', (r) => { if (r.status() === 404 && !/favicon/.test(r.url())) errors.push(`404 ${r.url().replace(base, '')}`); });
  await p.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({ path: path.join(THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' })); await p.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort()); return p;
}
const wide = async (p, name) => { const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 1) errors.push(`${name}: ${over}px wider than the screen`); };
const ready = (p) => p.waitForFunction(() => document.getElementById('stage').dataset.state === 'ready', null, { timeout: 60000 });
if (!ids.length) for (const [w, h, s] of [[1360, 860, 'light'], [720, 900, 'dark'], [390, 844, 'light']]) { const p = await page(w, h, s); await p.goto(base); await p.waitForSelector('.card'); await p.waitForTimeout(500); await wide(p, `gallery ${w}`); await p.screenshot({ path: `${out}/gallery-${w}.png` }); await p.evaluate(() => document.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; })); await p.waitForTimeout(800); await p.screenshot({ path: `${out}/gallery-${w}-full.jpg`, fullPage: true, type: 'jpeg', quality: 70 }); await p.close(); }
for (const id of ids) {
  const p = await page(1360, 860); await p.goto(`${base}#${id}`); await ready(p); await p.waitForTimeout(400); await wide(p, id); await p.screenshot({ path: `${out}/${id}-1360.png` });
  for (const b of await p.$$('#controls button, #motions button')) { await b.click({ force: true }).catch(() => {}); await p.waitForTimeout(250); } await p.screenshot({ path: `${out}/${id}-used.png` });
  await p.click('#tab-look'); await p.click('#cuts [data-v=x]'); await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/${id}-cut.png` }); await p.click('#cuts [data-v=""]'); await p.click('#views [data-v=side]'); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${id}-align.png` }); await p.click('#film [data-step=sheet]'); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${id}-sheet.png` }); await p.click('#film [data-step=form]'); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; })); await p.waitForTimeout(600); await p.screenshot({ path: `${out}/${id}-full.jpg`, fullPage: true, type: 'jpeg', quality: 70 }); await p.close();
  const m = await page(390, 844, 'dark'); await m.goto(`${base}#${id}`); await ready(m); await m.waitForTimeout(300); await wide(m, `${id} 390`); await m.screenshot({ path: `${out}/${id}-390.jpg`, fullPage: true, type: 'jpeg', quality: 70 }); await m.close();
}
await browser.close(); server.close(); console.log(errors.length ? 'ERRORS\n' + [...new Set(errors)].join('\n') : 'page ok'); process.exit(errors.length ? 1 : 0);
