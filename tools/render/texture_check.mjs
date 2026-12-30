// What the pictures of the characters take up on the graphics card, on a computer and on a phone (whose pictures the viewer halves, see
// LIMITS in site/js/viewer.js); fails if a phone gets one larger than 2048, or a computer does not get the sharp ones. About half a minute.
//   THREE_DIR=/tmp/web/node_modules/three node tools/render/texture_check.mjs [hero,hero,...]
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname), ids = (process.argv[2] || 'sora,rinne').split(',');
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0;
for (const [name, how] of [['computer', { viewport: { width: 480, height: 300 } }], ['phone', { ...devices['iPhone 13'], defaultBrowserType: undefined }]]) {
  const ctx = await browser.newContext(how), page = await ctx.newPage();
  page.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', e.message); });
  await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
    path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.goto(`${url}game.html`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
  const got = await page.evaluate(async (ids) => {
    const g = window.__game, out = {};
    g.stop();
    for (const id of ids) {
      await g.setCharacter(id, () => {});
      g.render();
      const seen = new Map();
      g.player.a.model.traverse((o) => { for (const m of [o.material].flat()) for (const v of Object.values(m || {})) if (v?.isTexture && v.image?.width > 4) seen.set(v.source, v); });
      const c = document.createElement('canvas').getContext('2d'), all = [...seen.values()];
      c.canvas.width = c.canvas.height = 16;
      const blank = all.filter((t) => { c.clearRect(0, 0, 16, 16); c.drawImage(t.image, 0, 0, 16, 16); return !c.getImageData(0, 0, 16, 16).data.some((v, i) => i % 4 < 3 && v > 8); }).length;
      out[id] = { sizes: all.map((t) => t.image.width).sort((a, b) => b - a), blank, MB: Math.round(all.reduce((s, t) => s + t.image.width * t.image.height * 4 * 4 / 3, 0) / 1e6) };
    }
    return out;
  }, ids);
  for (const [id, v] of Object.entries(got)) {
    const ok = name === 'phone' ? v.sizes[0] <= 2048 : v.sizes[0] >= 2048;
    if (!ok) bad++;
    console.log(`${ok ? 'ok ' : 'BAD'} ${name} ${id}: ${v.sizes.join(' ')} px, ${v.MB} MB${v.blank ? `, ${v.blank} black (glow of something that does not glow?)` : ''}`);
  }
  await ctx.close();
}
await browser.close(); srv.kill();
process.exit(bad ? 1 : 0);
