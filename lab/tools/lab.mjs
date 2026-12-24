// Asset Lab workbench. Needs three.js 0.170.0 on disk (THREE_DIR, default /tmp/web/node_modules/three) and Playwright with Chromium.
//   node lab/tools/lab.mjs sheet  <id> [out.png]                  draw the three-view sheet
//   node lab/tools/lab.mjs shot   <id> <out> '<json>'             one picture, or a montage when the json is a list
//   node lab/tools/lab.mjs views  <id> <out>                      drawing above, model below, same scale
//   node lab/tools/lab.mjs check  <id> [out.png]                  silhouette IoU against the sheet, audit, numbers
//   node lab/tools/lab.mjs turn|steps|explode|motion|close|section <id> <out>   ready-made montages
//   node lab/tools/lab.mjs build  <id> …                          everything that goes in the asset's folder (sheet, pictures, stats, GLB)
//   node lab/tools/lab.mjs glb    <id> <out.glb>                 plain GLB for a game engine (no compression extensions)
//   node lab/tools/lab.mjs publish <folder>                     the page packed into few files, ready to upload (local pages do not need it)
//   node lab/tools/lab.mjs index                                  rebuild lab/catalog.json from the folders
// Options: --fast (no ambient occlusion, quicker), --detail 0.5
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pack, validate } from './pack.mjs';
const LAB = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), THREE_DIR = process.env.THREE_DIR ?? '/tmp/web/node_modules/three';
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); if (i < 0) return d; const [, v] = args.splice(i, typeof d === 'boolean' ? 1 : 2); return typeof d === 'boolean' ? true : v; };
const fast = opt('fast', false), detail = Number(opt('detail', '1')), [cmd, id, out, json] = args;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.glb': 'model/gltf-binary' };

// several agents share this machine: only a few browsers at once
const SLOTS = Number(process.env.LAB_SLOTS ?? 4), DIR = path.join(os.tmpdir(), 'lab-slots'); let slot = null;
async function takeSlot() { fs.mkdirSync(DIR, { recursive: true }); for (;;) { for (let i = 0; i < SLOTS; i++) { const f = path.join(DIR, String(i)); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); slot = f; return; } catch { try { process.kill(Number(fs.readFileSync(f, 'utf8')), 0); } catch (e) { if (e.code !== 'EPERM') try { fs.unlinkSync(f); } catch { /* taken by another */ } } } } await new Promise((r) => setTimeout(r, 400)); } }
const freeSlot = () => { if (slot) try { fs.unlinkSync(slot); } catch { /* gone */ } slot = null; }; process.on('exit', freeSlot); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));

if (cmd === 'index') { await index(); process.exit(0); }
if (cmd === 'publish') { await publish(path.resolve(id)); process.exit(0); }
if (!cmd || !id) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).join('\n')); process.exit(1); }

const server = http.createServer((q, r) => { const p = path.join(LAB, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!p.startsWith(LAB) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(p)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(p).pipe(r); }).listen(0);
await takeSlot();
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = false;
async function open(asset, opts) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } }); page.setDefaultTimeout(600000);
  page.on('pageerror', (e) => { failed = true; console.error('page error:', e.stack ?? e.message); }); page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver|favicon|Failed to load resource/.test(m.text())) console.error(`${m.type()}:`, m.text()); });
  await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({ path: path.join(THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
  await page.goto(`http://127.0.0.1:${server.address().port}/tools/bench.html`); await page.waitForFunction(() => window.__ready === true);
  page.info = await page.evaluate(([a, o]) => window.lab.load(a, o), [asset, { detail, ao: !fast, ...opts }]); return page;
}
const save = (file, url) => { fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true }); fs.writeFileSync(file, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')); console.log('wrote', file); };
const run = (page, fn, ...a) => page.evaluate(([f, x]) => window.lab[f](...x), [fn, a]);
const jpg = (file) => (/\.jpe?g$/.test(file) ? 0.88 : 0);
const hero = (m) => ({ az: 35, el: 16, ...(m.shots?.hero ?? {}) });
const SETS = {
  turn: (m) => [[...[0, 45, 90, 135, 180, 270].map((d) => ({ ...hero(m), zoom: 1, az: d, label: `${d}°` }))], { columns: 3 }],
  steps: (m) => [['block', 'form', 'part', 'detail', 'final'].map((s) => ({ ...hero(m), step: s, label: s })), { columns: 5, w: 420, h: 380 }],
  explode: (m) => [[{ ...hero(m), zoom: 0.62, explode: 1, ...(m.shots?.explode ?? {}) }], { columns: 1, w: 1200, h: 900 }],
  section: (m) => [[{ ...hero(m), section: { axis: 'x', at: 0 }, ...(m.shots?.section ?? {}) }], { columns: 1, w: 1200, h: 900 }],
  close: (m) => [(m.shots?.close ?? [{ zoom: 2.2 }]).map((c) => ({ ...hero(m), zoom: 2.2, ...c })), { columns: 2, w: 800, h: 600 }],
  motion: (m, i) => [[...i.controls.flatMap((c) => (c.kind === 'press' ? [0, 1] : [0, 0.5, 1]).map((v) => ({ ...hero(m), ...(m.shots?.control?.[c.name] ?? {}), set: { ...(m.shots?.control?.[c.name]?.set ?? {}), [c.name]: v }, label: `${c.zh} ${v}` }))), ...i.motions.flatMap((o) => Array.from({ length: 6 }, (_, k) => ({ ...hero(m), ...(m.shots?.motion ?? {}), motion: o.name, t: o.period * k / (o.loop ? 6 : 5), label: `${o.zh} ${(o.period * k / (o.loop ? 6 : 5)).toFixed(1)}s` })))], { columns: 3 }],
};
try {
  if (cmd === 'sheet') { const p = await open(id, { model: false }), s = await run(p, 'sheet'); fs.writeFileSync(path.join(LAB, 'assets', id, 'sheet.svg'), s.svg); save(out ?? path.join(LAB, 'assets', id, 'renders', 'sheet.png'), s.png); }
  else if (cmd === 'shot') { const p = await open(id), o = JSON.parse(json ?? '{}'), m = await run(p, 'meta'), list = Array.isArray(o) ? o : [o]; save(out, await run(p, 'montage', list.map((c) => ({ ...hero(m), ...c })), Array.isArray(o) ? { columns: Math.min(3, list.length), q: jpg(out), ...(list[0].w ? { w: list[0].w, h: list[0].h } : {}) } : { columns: 1, w: 1200, h: 900, q: jpg(out) })); }
  else if (SETS[cmd]) { const p = await open(id), [c, o] = SETS[cmd](await run(p, 'meta'), p.info); save(out, await run(p, 'montage', c, { ...o, q: jpg(out) })); }
  else if (cmd === 'views') { const p = await open(id); save(out, await run(p, 'views')); }
  else if (cmd === 'check') { const p = await open(id), c = await run(p, 'compare'), bad = await run(p, 'audit'), { partList, ...rest } = p.info; console.log(JSON.stringify(rest)); for (const [v, s] of Object.entries(c.scores)) console.log(`${v.padEnd(6)} IoU ${s.iou}   missing ${s.missing}   extra ${s.extra}`); console.log(bad.length ? 'AUDIT:\n - ' + bad.join('\n - ') : 'audit clean'); if (out) save(out, c.image); }
  else if (cmd === 'glb') { const p = await open(id), b = Buffer.from(await run(p, 'glb'), 'base64'); fs.writeFileSync(out, b); console.log('wrote', out, `${Math.round(b.length / 1024)} KB`, JSON.stringify(await validate(b))); }
  else if (cmd === 'build') { for (const a of args.slice(1)) await buildAll(a); await index(); }
  else throw new Error(`unknown command ${cmd}`);
} catch (e) { failed = true; console.error(e.message); }
await browser.close(); server.close(); process.exit(failed ? 1 : 0);

async function buildAll(a) {
  const dir = path.join(LAB, 'assets', a), at = (f) => path.join(dir, 'renders', f), p = await open(a), m = await run(p, 'meta'), i = p.info, s = await run(p, 'sheet'); fs.writeFileSync(path.join(dir, 'sheet.svg'), s.svg);
  save(at('hero.jpg'), await run(p, 'montage', [hero(m)], { columns: 1, w: 1400, h: 1050, q: 0.9 }));
  save(at('card.jpg'), await run(p, 'montage', [hero(m)], { columns: 1, w: 720, h: 540, q: 0.88 }));
  for (const st of ['block', 'form', 'part', 'detail']) save(at(`step-${st}.jpg`), await run(p, 'montage', [{ ...hero(m), step: st }], { columns: 1, w: 720, h: 540, q: 0.86 }));
  for (const k of ['turn', 'close', 'explode', ...(i.motions.length || i.controls.length ? ['motion'] : []), ...(m.shots?.section ? ['section'] : [])]) { const [c, o] = SETS[k](m, i); save(at(`${k}.jpg`), await run(p, 'montage', c, { ...o, q: 0.86 })); }
  const two = await run(p, 'pair'); fs.rmSync(at('film.jpg'), { force: true }); save(at('step-sheet.jpg'), two.card); save(at('match-draw.jpg'), two.draw); save(at('match-model.jpg'), two.model);
  const c = await run(p, 'compare'), audit = await run(p, 'audit'); save(at('compare.png'), c.image);
  const raw = Buffer.from(await run(p, 'glb'), 'base64'), v = await validate(raw), glb = await pack(raw); if (v.errors) audit.push(`GLB: ${v.errors} validator errors, ${v.first.join('; ')}`); fs.writeFileSync(path.join(dir, `${a}.glb`), glb);
  fs.writeFileSync(path.join(dir, 'stats.json'), JSON.stringify({ triangles: i.triangles, meshes: i.meshes, materials: i.materials, parts: i.parts, buildMs: i.buildMs, glbKB: Math.round(glb.length / 1024), files: sources(dir), codeChars: sources(dir).reduce((n, f) => n + fs.readFileSync(path.join(dir, f), 'utf8').length, 0), iou: Object.fromEntries(Object.entries(c.scores).map(([k, v]) => [k, v.iou])), audit, motions: i.motions, controls: i.controls, live: i.live, partList: i.partList }, null, 1) + '\n');
  console.log(a, JSON.stringify(c.scores), audit.length ? audit : 'audit clean', `${Math.round(glb.length / 1024)} KB glb`); await p.close();
}
/** sheet.js and model.js first, then the asset's own helpers. */
function sources(dir) { const all = fs.readdirSync(dir).filter((f) => f.endsWith('.js')), first = ['sheet.js', 'model.js']; return [...first.filter((f) => all.includes(f)), ...all.filter((f) => !first.includes(f)).sort()]; }
/** The list the lab page reads. Generated, so two agents adding assets never edit the same line by hand. */
async function index() {
  const METHODS = [['放樣', /放樣/], ['車削', /車削/], ['線腳', /線腳/], ['擠出', /擠出/], ['掃掠', /掃掠/], ['薄殼', /薄殼|厚度|shell/], ['距離場', /距離場/], ['陣列', /陣列/], ['骨架', /骨架|骨頭|蒙皮/], ['變形', /變形|高度場|披覆|貼合/], ['規則生長', /規則|生長|節點/]];
  const root = path.join(LAB, 'assets'); for (const d of fs.readdirSync(root)) if (fs.existsSync(path.join(root, d, 'stats.json'))) await film(path.join(root, d));
  const list = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'asset.json')) && fs.existsSync(path.join(root, d, 'stats.json'))).map((d) => { const m = JSON.parse(fs.readFileSync(path.join(root, d, 'asset.json'), 'utf8')), s = JSON.parse(fs.readFileSync(path.join(root, d, 'stats.json'), 'utf8')); return { id: d, name: m.name, en: m.en, kind: m.kind, category: m.category ?? null, code: m.engineering?.code ?? null, tagline: m.tagline, technique: m.technique, order: m.order ?? 99, triangles: s.triangles, iou: s.iou, motions: s.motions.length, controls: s.controls?.length ?? 0, live: !!s.live, methods: Object.fromEntries(METHODS.map(([n, re]) => [n, Math.round(s.partList.filter((p) => re.test(p.tech)).length / s.partList.length * 100)]).filter(([, k]) => k > 0)), score: m.score?.total ?? null }; }).sort((x, y) => x.order - y.order || x.id.localeCompare(y.id));
  fs.writeFileSync(path.join(LAB, 'catalog.json'), '[\n' + list.map((x) => ' ' + JSON.stringify(x)).join(',\n') + '\n]\n'); console.log(`catalog: ${list.length} assets`);
}

/** The six design steps side by side in one picture (drawing, blockout, form, parts, details, finished): cards and the step strip show one cell of it. */
async function film(dir) {
  const at = (f) => path.join(dir, 'renders', f), from = ['step-sheet', 'step-block', 'step-form', 'step-part', 'step-detail', 'card'].map((f) => at(`${f}.jpg`)); if (fs.existsSync(at('film.jpg')) || !from.every((f) => fs.existsSync(f))) return;
  const sharp = createRequire(path.join(process.env.PACK_DIR ?? '/tmp/web', 'x.js'))('sharp'), cells = await Promise.all(from.map(async (f, i) => ({ input: await sharp(f).resize(640, 480).toBuffer(), left: i * 640, top: 0 })));
  await sharp({ create: { width: 3840, height: 480, channels: 3, background: '#fff' } }).composite(cells).jpeg({ quality: 82, mozjpeg: true }).toFile(at('film.jpg'));
}
/** Page + kit as they are; of each asset its code, the film strip and pack.json (texts and pictures in one file). */
async function publish(to) {
  await index(); fs.rmSync(to, { recursive: true, force: true }); const copy = (f) => { fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true }); fs.copyFileSync(path.join(LAB, f), path.join(to, f)); };
  for (const d of ['kit', 'ui']) for (const f of fs.readdirSync(path.join(LAB, d))) if (f !== 'export.js') copy(`${d}/${f}`); copy('catalog.json');
  fs.writeFileSync(path.join(to, 'index.html'), fs.readFileSync(path.join(LAB, 'index.html'), 'utf8').replace('<meta name="viewport"', '<meta name="lab-pack" content="1">\n<meta name="viewport"'));
  for (const { id: a } of JSON.parse(fs.readFileSync(path.join(LAB, 'catalog.json'), 'utf8'))) {
    const dir = path.join(LAB, 'assets', a), read = (f) => fs.readFileSync(path.join(dir, f)), meta = JSON.parse(read('asset.json')), stats = JSON.parse(read('stats.json')), pics = ['renders/hero.jpg', 'renders/close.jpg', 'renders/compare.png', ...(meta.rounds ?? []).map((r) => r.image)].filter((f) => f && fs.existsSync(path.join(dir, f)));
    for (const f of [...sources(dir), 'renders/film.jpg', ...(a === 'temple' ? ['renders/match-model.jpg', 'renders/match-draw.jpg'] : [])]) copy(`assets/${a}/${f}`);
    fs.writeFileSync(path.join(to, 'assets', a, 'pack.json'), JSON.stringify({ meta, stats: { ...stats, files: sources(dir) }, pictures: Object.fromEntries(pics.map((f) => [f, read(f).toString('base64')])) }));
  }
  const all = fs.readdirSync(to, { recursive: true }).filter((f) => fs.statSync(path.join(to, f)).isFile()); console.log(`${all.length} files, ${Math.round(all.reduce((n, f) => n + fs.statSync(path.join(to, f)).size, 0) / 1048576 * 10) / 10} MB in ${to}`);
}
