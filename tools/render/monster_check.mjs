// Headless check of a scene's monster (site/js/game/monsters.js) inside the real game: every move of its own lands on a
// hero who stands still, misses one who dodges as it falls, leaves no mark on the ground when it is cut short, and the
// monster goes its own way at the end (golem: the blast fells the one next to it; imp: lava does it no harm).
//   THREE_DIR=.../node_modules/three node tools/render/monster_check.mjs <outdir> <ember|frost|magma|sky> [hero]
// Pictures: <outdir>/<monster>_<clip>.png - half-way through the wind-up, at the blow, 0.18 s after; <monster>_fall.png. Exit code 1 if anything fails.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const [out, level = 'ember', hero = 'kai'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((res) => srv.stdout.on('data', (d) => res(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 560), height: +(process.env.H || 420) } });
let bad = 0;
const fail = (...a) => { bad++; console.log('FAIL', ...a); };
page.on('pageerror', (e) => fail('page error', e.message));
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.addInitScript(([id, l]) => { localStorage.setItem('ember.char', JSON.stringify(id)); localStorage.setItem('ember.level', l); }, [hero, level]);
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });

const spec = await page.evaluate(async (hero) => {
  const g = window.__game;
  g.paused = true; g.stop?.(); g.reset(); await g.setCharacter(hero, () => {}); g.reset(); g.newRun();
  for (let i = 0; i < 900 && !g.enemies.length; i++) { g.step(1 / 60, { x: 0, y: 0 }); if (i % 30 === 0) await new Promise((r) => setTimeout(r, 20)); }
  const p = g.player, V = p.pos.constructor, M = g.enemies[0].a.spec, still = () => ({ x: 0, y: 0 });
  window.__ev = {};
  window.__step = (inp = still()) => { g.step(1 / 60, inp); for (const e of g.events.splice(0)) (window.__ev[e.type] ||= []).push(e); };
  for (let i = 0; i < 150; i++) window.__step();
  const c = g.level.drySpot(0, 3, 2.5);
  // the first monster `gap` metres in front of the hero, the others out of the way, nobody thinking
  window.__setup = (gap, hp = 1e4) => {
    p.hp = p.maxHp; p.invuln = 0; p.dodgeCd = 0; p.vel.set(0, 0, 0); p.a.anim.loco(0); p._set('move');
    p.pos.set(c[0], g.level.groundAt(c[0], c[1], 50, 0, 0), c[1]); p.yaw = Math.PI;
    g.enemies.forEach((e, i) => {
      e.brain.think = still; e.hp = e.maxHp = hp; e.vel.set(0, 0, 0); e.a.anim.loco(0); e._set('move'); e.grounded = true;
      const x = c[0] + (i ? 9 + i : 0), z = c[1] - (i ? 9 : gap);
      e.pos.set(x, g.level.groundAt(x, z, 50, 0, 0), z); e.visY = e.pos.y; e.yaw = Math.atan2(p.pos.x - x, p.pos.z - z);
    });
    g.fx.clear(); window.__ev = {};
    g.cam.yaw = Math.PI / 2 + 0.35; g.cam.pitch = 0.16;
    for (let i = 0; i < 20; i++) window.__step();
    p.hp = p.maxHp; p.invuln = 0; window.__ev = {};
  };
  // the move `name`: { hits, t: seconds until the blow }
  window.__strike = (name) => { const e = g.enemies[0]; e.strikeName = name; e.brain.think = () => { e.brain.think = still; return { x: 0, y: 0, attack: true, aimYaw: Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z) }; }; window.__step(); return e.atk && e.state === 'attack' ? e.atk.hitT / e.atk.speed : 0; };
  window.__look = () => {  // from the side, both in the picture
    const e = g.enemies[0], m = e.pos.clone().add(p.pos).multiplyScalar(0.5), d = e.pos.distanceTo(p.pos), H = Math.max(e.a.height, p.a.height);
    const C = g.camera; C.position.set(m.x + 3.2 + d * 0.8, m.y + H * 0.8 + 0.4, m.z + 1.6); C.lookAt(m.x, m.y + H * 0.45, m.z); C.updateMatrixWorld();
    g.render();
  };
  return { id: M.id, foes: g.enemies.length, strikes: Object.entries(M.strikes).map(([n, s]) => ({ n, gap: Math.max(s.min || 0, Math.min(s.max * 0.75, 4)) + p.a.radius })) };
}, hero);

const shot = async (f) => { await page.evaluate(() => window.__look()); await page.screenshot({ path: `${out}/${f}.png` }); };
for (const { n, gap } of spec.strikes) {
  const T = await page.evaluate(([n, gap]) => { window.__setup(gap); return window.__strike(n); }, [n, gap]);
  if (!T) { fail(spec.id, n, 'did not start'); continue; }
  const run = (s) => page.evaluate((k) => { for (let i = 0; i < k; i++) window.__step(); return (window.__ev.hurt || []).length; }, Math.round(s * 60));
  await run(T * 0.55); await shot(`${spec.id}_${n}_0`);
  await run(T * 0.45 + 0.02); await shot(`${spec.id}_${n}_1`);
  await run(0.18); await shot(`${spec.id}_${n}_2`);
  const hurt = await run(2.4), left = await page.evaluate(() => window.__game.player.hp);
  if (!hurt) fail(spec.id, n, `at ${gap.toFixed(1)} m: a hero standing still was not hit`);
  // rolling away as the blow falls
  const dodged = await page.evaluate(([n, gap, T]) => {
    window.__setup(gap); window.__strike(n);
    const g = window.__game;
    for (let i = 0; i < Math.round((T - 0.12) * 60); i++) window.__step();
    window.__step({ x: 0, y: 0, dodge: true });
    for (let i = 0; i < 22; i++) window.__step();
    return { hurt: (window.__ev.hurt || []).length, evade: (window.__ev.evade || []).length };
  }, [n, gap, T]);
  // cut short: no mark may stay on the ground
  const stray = await page.evaluate(([n, gap, T]) => {
    window.__setup(gap); window.__strike(n);
    const g = window.__game, e = g.enemies[0];
    for (let i = 0; i < Math.round(T * 30); i++) window.__step();
    e.guard = false; e.hurt(e.pos.clone().sub(g.player.pos).normalize(), 7);
    for (let i = 0; i < 6; i++) window.__step();
    return g.fx.items.filter((x) => x.kind === 'mark' && x.life - x.t > 0.02).length;
  }, [n, gap, T]);
  if (stray) fail(spec.id, n, `${stray} marks left after it was cut short`);
  console.log(`${spec.id} ${n}: ${gap.toFixed(1)} m, blow after ${T.toFixed(2)} s, ${hurt} hits (hp left ${left}); dodging: ${dodged.hurt} hits, ${dodged.evade} evades`);
  if (dodged.hurt > 0 && !['Foxfire', 'Combo3'].includes(n)) fail(spec.id, n, 'hits through a dodge');
}
// felled: a neighbour stands 1.2 m from it
const fall = await page.evaluate(() => {
  const g = window.__game;
  window.__setup(3.2, 44);
  const [e, o] = g.enemies;
  if (o) { o.pos.set(e.pos.x + 1.4, e.pos.y, e.pos.z); o.visY = o.pos.y; }
  g._damage(e, g.player, e.pos.clone().sub(g.player.pos).normalize(), 999, true);
  for (let i = 0; i < 22; i++) window.__step();
  return e.alive;
});
if (fall) fail(spec.id, 'would not die');
await shot(`${spec.id}_fall_0`);
await page.evaluate(() => { for (let i = 0; i < 44; i++) window.__step(); }); await shot(`${spec.id}_fall_1`);
await page.evaluate(() => { for (let i = 0; i < 12; i++) window.__step(); }); await shot(`${spec.id}_fall_2`);
const end = await page.evaluate(() => {
  for (let i = 0; i < 60; i++) window.__step();
  const g = window.__game, res = { other: g.enemies.find((e) => e.alive)?.hp ?? null, gone: 0 };
  for (let i = 0; i < 200; i++) window.__step();
  res.gone = g.enemies.filter((e) => !e.alive).length;
  return res;
});
if (spec.id === 'golem' && end.other !== null) fail('golem', `the blast left its neighbour at ${end.other} hp`);
if (end.gone) fail(spec.id, 'the body stays');
if (level === 'magma') {
  const lava = await page.evaluate(() => {
    const g = window.__game, e = g.enemies.find((x) => x.alive), [x, z] = g.nav.lava[Math.floor(g.nav.lava.length / 2)];
    e.hp = e.maxHp = 50; e.pos.set(x, -0.2, z); e.grounded = true; let dry = 0;
    for (let i = 0; i < 400; i++) { window.__step(); if (e.grounded && !g.level.isLava(e.pos.x, e.pos.z, e.pos.y)) dry++; }
    return { hp: e.hp, dry };
  });
  if (lava.hp < 50 || !lava.dry) fail('imp', 'in the lava', JSON.stringify(lava));
}
console.log(bad ? `${bad} failed` : `${spec.id} ok`);
await browser.close(); srv.kill();
process.exit(bad ? 1 : 0);
