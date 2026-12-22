// Headless check of a character inside the real game (site/game.html): it loads, walks, runs, dodges and
// jumps, its attack does damage, its E skill does damage or raises a shield, and page errors are reported.
//   THREE_DIR=.../node_modules/three node tools/render/game_check.mjs <outdir> <id> [<id> ...]
// Screenshots: <outdir>/<id>_{run,turn,fight}.png. Exit code 1 on a page error or a hit that never lands.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const [out, ...ids] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((res) => srv.stdout.on('data', (d) => res(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
let bad = 0;
page.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', e.message); });
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.addInitScript((id) => { try { localStorage.setItem('ember.char', JSON.stringify(id)); } catch { /* private window */ } }, ids[0]);
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
await page.addStyleTag({ content: '#card,#hud,#help,.panel{visibility:hidden!important}' });

for (const id of ids) {
  const shot = async (n) => { await page.evaluate(() => window.__game.render()); await page.screenshot({ path: `${out}/${id}_${n}.png` }); };
  const drive = (sec, inp, yaw) => page.evaluate(({ sec, inp, yaw }) => {
    const g = window.__game;
    if (yaw != null) g.cam.yaw = yaw;
    for (let i = 0; i < Math.round(sec * 60); i++) g.step(1 / 60, { x: 0, y: 0, ...inp, ...(i ? { attack: false, jump: false, dodge: false, skill: false } : {}) });
  }, { sec, inp, yaw });
  await page.evaluate(async (c) => { const g = window.__game; g.paused = true; g.reset(); await g.setCharacter(c, () => {}); g.reset(); }, id);
  await drive(0.5, {});
  await drive(0.7, { y: 1 });
  await shot('run');
  await drive(0.35, { x: 1, y: 0.2 });
  await shot('turn');
  await drive(0.5, { y: 1, dodge: true });
  await drive(0.9, { y: 1, jump: true });
  const fight = await page.evaluate(async () => {
    const g = window.__game, p = g.player, still = { x: 0, y: 0 };
    g.newRun();
    for (let i = 0; i < 900 && !g.enemies.length; i++) { g.step(1 / 60, still); if (i % 30 === 0) await new Promise((r) => setTimeout(r, 20)); }
    const e = g.enemies[0];
    if (!e) return { error: 'no opponent' };
    const press = (key) => {
      const before = g.enemies.reduce((s, x) => s + x.hp, 0);
      p.hp = p.maxHp; p.skillCd = 0;
      const gap = p.ranged ? 3.2 : 1.3, dir = new e.pos.constructor(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      for (const [i, x] of g.enemies.entries()) { x.pos.copy(p.pos).addScaledVector(dir, gap + i * 0.8); x.invuln = 0; x.brain.think = () => ({ x: 0, y: 0 }); }
      for (let i = 0; i < 100; i++) g.step(1 / 60, { ...still, [key]: i === 0 });
      return Math.round(before - g.enemies.reduce((s, x) => s + x.hp, 0));
    };
    const attack = press('attack'), skill = press('skill');
    return { attack, skill, shield: p.shield ? Math.round(p.shield.hp ?? 1) : 0, springs: p.a.springs.joints.length };
  });
  await shot('fight');
  if (fight.error || !(fight.attack > 0) || !(fight.skill > 0 || fight.shield > 0)) bad++;
  console.log(id, JSON.stringify(fight));
}
await browser.close(); srv.kill();
process.exit(bad ? 1 : 0);
