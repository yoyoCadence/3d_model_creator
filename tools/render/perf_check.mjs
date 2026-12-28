// How heavy a frame of the game is: triangles and draw calls of the main pass, the shadow pass and in all
// (outlines included), and the milliseconds of script per simulation step and per render call (the GPU is
// emulated here, so only the counts and the script times mean anything), and what one body costs.
//   THREE_DIR=/tmp/web/node_modules/three node tools/render/perf_check.mjs [level] [hero] [foe,foe,...]
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const [level = 'magma', hero = 'rinne', foes = 'kurumi,rinne,qinglian,mobai'] = process.argv.slice(2);
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.addInitScript((l) => localStorage.setItem('ember.level', l), level);
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
const out = await page.evaluate(async ([hero, foes]) => {
  const g = window.__game, main = await import(new URL('js/game/main.js', location.href)), { Actor } = await import(new URL('js/game/actor.js', location.href));
  const { ROSTER } = await import(new URL('js/game/actor.js', location.href)), { MONSTERS } = await import(new URL('js/game/monsters.js', location.href)),
    list = [...(main.ROSTER || ROSTER), ...Object.values(MONSTERS).flatMap((m) => [m, m.chiefSpec])];   // (the monsters by the names of their models: golem, golem_elite, ...)
  g.stop(); await g.setCharacter(hero, () => {}); g.reset();
  const info = g.renderer.info, res = {};
  info.autoReset = false;
  const frame = (label) => {
    info.reset(); g.render(); const all = { calls: info.render.calls, tris: info.render.triangles };
    g.renderer.shadowMap.enabled = false; g.renderer.shadowMap.autoUpdate = false;
    info.reset(); g.render(); const noShadow = { calls: info.render.calls, tris: info.render.triangles };
    g.outline.enabled = false; info.reset(); g.render(); const main = { calls: info.render.calls, tris: info.render.triangles };
    g.outline.enabled = true; g.renderer.shadowMap.enabled = true; g.renderer.shadowMap.autoUpdate = true;
    const ms = (n, f) => { const t = performance.now(); for (let i = 0; i < n; i++) f(); return +((performance.now() - t) / n).toFixed(2); };
    ms(30, () => g.step(1 / 60, { x: 0, y: 1 }));
    res[label] = { all, shadow: { calls: all.calls - noShadow.calls, tris: all.tris - noShadow.tris }, outline: { calls: noShadow.calls - main.calls, tris: noShadow.tris - main.tris }, main, stepMs: ms(120, () => g.step(1 / 60, { x: 0, y: 1 })) };
  };
  frame('hero alone');
  g.RD = main.DIFFS.normal; g.mode = 'play'; g.wave = 1; g.pending = {}; g.run = (g.run || 0) + 1;
  const specs = foes.split(',').filter(Boolean).map((id) => list.find((c) => c.id === id));
  const actors = await Promise.all(specs.map((c) => Actor.load(c, null, c.lod || c.url, 1)));
  g._spawnWave({ actors, hp: 1e6, speed: 0.8 }); g.pending = {};
  g.player.maxHp = g.player.hp = 1e6;
  frame(`with ${foes}`);
  res.bodies = [g.player, ...g.enemies].map((f) => {
    let tris = 0, meshes = 0; f.a.model.traverse((o) => { if (o.isMesh) { meshes++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
    const time = (fn, n = 200) => { const t = performance.now(); for (let i = 0; i < n; i++) fn(); return +((performance.now() - t) / n).toFixed(3); };
    return { id: f.a.spec.id, tris, meshes, springs: f.a.springs.joints.length, bodyMs: time(() => f.a.update(1 / 60, 3, { x: 0, y: 1, z: 0 }, 1)), springMs: time(() => f.a.springs.update(1 / 60)) };
  });
  return res;
}, [hero, foes]);
for (const [k, v] of Object.entries(out)) { if (k === 'bodies') for (const b of v) console.log('  ', JSON.stringify(b)); else console.log(k, JSON.stringify(v)); }
await browser.close(); srv.kill();
