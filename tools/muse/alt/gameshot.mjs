// A56: close shots of a character in the game itself (its controller, clips, springs, light), at set moments.
//   THREE_DIR=.../node_modules/three node gameshot.mjs <tree> <outdir> <shots.json> [character id] [full|lod] [ember|frost|magma]
// tree: a checkout with site/ and tools/render/shoot.mjs, e.g. this one, or a copy that has another model in assets/game
// shots.json: [{ shot, hold: { sec, x, y, jump, attack, skill, dodge, sprint }, yaw, h, y }, ...] in order; hold drives the
// player before the picture; yaw = degrees from its front, h = half the height of the picture and y = its middle, both as
// shares of the body's height; at (A60) = a bone, e.g. "handR", for the middle instead. Also as { script: [...] },
// the form that refboard.py reads. Ends with exit code 1 on a page error.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const [tree, out, list, id = 'kurumi', which = 'full', level = 'ember'] = process.argv.slice(2), shots = JSON.parse(fs.readFileSync(list, 'utf8'));
fs.mkdirSync(out, { recursive: true });
const srv = spawn('node', [path.join(tree, 'tools/render/shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 720 } });
let bad = 0;
page.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', e.message); });
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.addInitScript(([c, l]) => { try { localStorage.setItem('ember.char', JSON.stringify(c)); localStorage.setItem('ember.level', l); } catch { /* private window */ } }, [id, level]);
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 110000 });
await page.addStyleTag({ content: 'body > *:not(:has(canvas)):not(canvas), #card, #hud, #help, .panel { visibility: hidden !important } canvas { visibility: visible !important }' });
const info = await page.evaluate(async ([c, which]) => {
  const g = window.__game;
  g.stop(); g.paused = true; g.reset(); await g.setCharacter(c, () => {}); g.reset();
  if (which === 'lod') {   // the opponents' model on the player's controller
    const { Actor } = await import(new URL('js/game/actor.js', location.href)), p = g.player;
    const a = await Actor.load(p.a.spec, null, p.a.spec.lod, 1);
    p.a.root.parent.add(a.root); p.a.root.removeFromParent(); a.root.position.copy(p.a.root.position); p.a = a;
  }
  return { height: g.player.a.height, clips: [...g.player.a.anim.clips.keys()], springs: g.player.a.springs.joints.length };
}, [id, which]);
console.log(id, which, JSON.stringify(info));
for (const s of shots.script || shots) {
  await page.evaluate((s) => {
    const g = window.__game, { sec = 0, x = 0, y = 0, sprint = false, ...press } = s.hold || {};
    for (let i = 0; i < Math.round(sec * 60); i++) g.step(1 / 60, { x, y, sprint, ...(i ? {} : press) });
    const p = g.player, H = p.a.height, cam = g.camera, a = p.a.root.rotation.y + (s.yaw || 0) * Math.PI / 180;
    const mid = p.a.root.position.clone(); mid.y += H * (s.y ?? 0.5);
    if (s.at) { p.a.root.updateMatrixWorld(true); p.a.root.traverse((o) => { if (o.name.replace('.', '') === s.at) o.getWorldPosition(mid); }); }
    const far = H * (s.h || 0.55) / Math.tan(cam.fov * Math.PI / 360);
    cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
    cam.position.set(mid.x + Math.sin(a) * far, mid.y + (s.up || 0) * far, mid.z + Math.cos(a) * far);
    cam.lookAt(mid); cam.updateMatrixWorld(); g.render();
  }, s);
  await page.screenshot({ path: `${out}/${s.shot}.png` });
}
await browser.close(); srv.kill();
process.exit(bad ? 1 : 0);
