// Headless check of the cracked columns (site/js/game/pillars.js) inside the real game: the level's stone is cut where it should be, two light
// blows or one heavy one bring a column down, it falls on the opponents (hero's doing) or on the hero (a boss's), one who dodges is spared,
// the way is free afterwards and the column stands again for the next wave.
//   THREE_DIR=.../node_modules/three node tools/render/pillar_check.mjs <outdir> <ember|frost|magma> [hero]
// Pictures: <outdir>/<level>_<moment>.png. Exit code 1 if anything fails.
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
const page = await browser.newPage({ viewport: { width: +(process.env.W || 720), height: +(process.env.H || 460) } });
let bad = 0;
const check = (ok, ...a) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', ...a); };
page.on('pageerror', (e) => check(false, 'page error', e.message));
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.addInitScript(([id, l]) => { localStorage.setItem('ember.char', JSON.stringify(id)); localStorage.setItem('ember.level', l); }, [hero, level]);
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });

const info = await page.evaluate(async (hero) => {
  const g = window.__game;
  g.paused = true; g.stop?.(); g.reset(); await g.setCharacter(hero, () => {}); g.reset(); g.newRun();
  for (let i = 0; i < 900 && !g.enemies.length; i++) { g.step(1 / 60, { x: 0, y: 0 }); if (i % 30 === 0) await new Promise((r) => setTimeout(r, 20)); }
  const p = g.player, still = () => ({ x: 0, y: 0 });
  window.__ev = {};
  window.__step = (n = 1, inp = still()) => { for (let i = 0; i < n; i++) { g.step(1 / 60, inp); for (const e of g.events.splice(0)) (window.__ev[e.type] ||= []).push(e); } };
  window.__step(150);
  const put = (f, x, z, yaw) => { f.pos.set(x, g.level.groundAt(x, z, 1, 0.2, 0), z); f.visY = f.pos.y; f.vel.set(0, 0, 0); f.yaw = yaw; f._set('move'); f.grounded = true; f.stunT = f.slowT = 0; };
  // column k whole, the hero on its inner side looking at it, one opponent s metres along the way it will fall, the rest far off
  window.__stage = (k, s = 2.6, from = 'inside') => {
    g.pillars.reset(); g.fx.clear(); for (const z of g.zones) z.dispose?.(); g.zones = []; g.timers = [];
    const it = g.pillars.items[k], r = Math.hypot(it.x, it.z), n = [it.x / r, it.z / r], t = [n[1], -n[0]];
    const d = from === 'inside' ? n : [-n[0], -n[1]];     // the way he strikes
    p.hp = p.maxHp; p.invuln = 0; p.dodgeCd = 0; p.wardT = 0;
    put(p, it.x - d[0] * 1.45, it.z - d[1] * 1.45, Math.atan2(d[0], d[1]));
    const want = Math.atan2(d[0], d[1]), off = (a) => Math.abs(Math.atan2(Math.sin(a - want), Math.cos(a - want))), way = it.ways.reduce((b, a) => (off(a) < off(b) ? a : b), it.ways[0]);
    g.enemies.forEach((e, i) => { e.brain.think = still; e.hp = e.maxHp = 1e4; put(e, i ? -it.x + i : it.x + Math.sin(way) * s, i ? -it.z : it.z + Math.cos(way) * s, 0); });
    g.lock = null; g.combo.n = 0; window.__ev = {};
    g.cam.yaw = Math.atan2(-t[0], -t[1]); g.cam.pitch = 0.2;
    return { it, d, way, t };
  };
  window.__view = (it, a = 0.9, dist = 8.5, h = 2.6) => {
    const x = it.x + (it.dir ? it.dir.x : 0) * 1.2, z = it.z + (it.dir ? it.dir.z : 0) * 1.2, y = Math.atan2(it.dir?.x || -it.x, it.dir?.z || -it.z) + a;
    const old = g.cam.update; g.cam.update = () => {}; g.camera.position.set(x + Math.sin(y) * dist, h, z + Math.cos(y) * dist); g.camera.lookAt(x, 1.5, z); g.render(); g.cam.update = old;
  };
  return { n: g.pillars.items.length, items: g.pillars.items.map((it) => ({ tris: it.tris.length, top: +it.top.toFixed(2), pieces: it.pieces.map((q) => [+q.y.toFixed(2), +q.h.toFixed(2), +q.r.toFixed(2)]), ways: it.ways.map((a) => Math.round((a * 180) / Math.PI)).join(' ') })) };
}, hero);
console.log(JSON.stringify(info, null, 1).replace(/\n\s+(-?[\d.]+)/g, ' $1').replace(/\n\s+\]/g, ' ]'));
const N = level === 'magma' ? 3 : 4;
check(info.n === N, `${N} columns found`, info.n);
for (const it of info.items) check(it.pieces.length >= 3 && it.top > 3.8 && it.ways, 'cut into drums, somewhere to fall', it.pieces.length, it.top);

const shot = async (name, k, a, dist, h) => {
  await page.evaluate(([k, a, dist, h]) => window.__view(window.__game.pillars.items[k], a, dist, h), [k, a, dist, h]);
  fs.writeFileSync(`${out}/${level}_${name}.png`, await page.locator('canvas').first().screenshot());
};
// light blows
const light = await page.evaluate(() => {
  const g = window.__game, s = window.__stage(0), states = [];
  for (const e of g.enemies) e.pos.set(-s.it.x, 0, -s.it.z);   // (or he would aim at them instead)
  for (let k = 0; k < 2; k++) {
    window.__step(1, { x: 0, y: 0, attack: true });
    for (let i = 0; i < 90 && !(window.__ev.crack?.length > k); i++) window.__step();
    states.push(s.it.state);
    if (k === 0) window.__step(30);
  }
  return { states, col: s.it.col.y1 };
});
check(light.states.join() === 'cracked,falling', 'two light blows', light.states.join());
await page.evaluate(() => window.__stage(0));
await shot('0_whole', 0, 1.2);
await page.evaluate(() => { const s = window.__stage(0); window.__game.pillars.strike(s.it, { x: s.d[0], z: s.d[1] }, false, window.__game.player); window.__step(24); });
await shot('1_cracked', 0, 1.2);
for (let k = 0; k < info.n; k++) {
  const r = await page.evaluate((k) => {
    const g = window.__game, s = window.__stage(k), e = g.enemies[0];
    g.pillars.strike(s.it, { x: s.d[0], z: s.d[1] }, true, g.player);
    window.__s = s; window.__step(48);
    return { state: s.it.state, end: +s.it.end.toFixed(2), yaw: Math.round((s.it.yaw * 180) / Math.PI), hp: e.hp };
  }, k);
  if (k < 2) await shot(`2_falling${k}`, k, -1.2);
  const h = await page.evaluate(() => { const g = window.__game; for (let i = 0; i < 40 && window.__s.it.state === 'falling'; i++) window.__step(); return { hit: 1e4 - g.enemies[0].hp, others: g.enemies.slice(1).every((e) => e.hp === 1e4), hero: g.player.maxHp - g.player.hp, stun: g.enemies[0].stunT, slow: g.enemies[0].slowT, state: window.__s.it.state }; });
  check(h.state === 'down' && h.hit > 40 && h.others && h.hero === 0, `column ${k} falls on the opponent only`, JSON.stringify({ ...r, ...h }));
  await page.evaluate(() => window.__step(9));
  if (k < 2) await shot(`3_down${k}`, k, -1.2);
  await page.evaluate(() => window.__step(20));
  if (k < 2) await shot(`4_rolling${k}`, k, -1.2);
  const after = await page.evaluate(() => {
    const g = window.__game, it = window.__s.it; window.__step(170);
    const gone = it.state, vis = it.pieces.some((q) => q.obj.visible), col = it.col.y1;
    g.pillars.restore(); window.__step(2);
    return { gone, vis, col, back: it.state, high: it.col.y1, idx: it.tris.every((t) => t.o.geometry.index.array[t.i] === t.was[0] && t.o.geometry.index.array[t.i + 1] === t.was[1]) };
  });
  check(after.gone === 'gone' && !after.vis && after.col < 0.7 && after.back === 'up' && after.high > 3 && after.idx, `column ${k} crumbles and stands again`, JSON.stringify(after));
  if (k === 0) {
    await page.evaluate(() => { const s = window.__stage(0); window.__game.pillars.strike(s.it, { x: s.d[0], z: s.d[1] }, true, window.__game.player); window.__step(260); });
    await shot('5_stump', 0, 1.2, 5, 1.8);
  }
}
// a boss's doing: the hero under it is hurt, one who dodges is not; an opponent under it is not
const foe = await page.evaluate(() => {
  const g = window.__game, p = g.player, out = [];
  for (const dodge of [false, true]) {
    const s = window.__stage(1, 2.6);
    const e = g.enemies[0], q = e.pos.clone();
    e.pos.set(-s.it.x, 0, -s.it.z); p.pos.copy(q); p.invuln = 0;
    g.pillars.blast(s.it.x - s.d[0], 0, s.it.z - s.d[1], 1.2, null);
    for (let i = 0; i < 90 && s.it.state === 'falling'; i++) window.__step(1, { x: 0, y: 0, dodge: dodge && s.it.t > 0.98 && s.it.t < 1.0 });
    out.push({ hurt: p.maxHp - p.hp, state: p.state, ev: Object.keys(window.__ev).join() });
  }
  return out;
});
check(foe[0].hurt > 5, 'a boss brings it down on the hero', JSON.stringify(foe[0]));
check(foe[1].hurt === 0, 'the hero who dodges is spared', JSON.stringify(foe[1]));
// the burst and a heavy swing fell it at once; a body on the stump holds it back
const more = await page.evaluate(() => {
  const g = window.__game, p = g.player, s = window.__stage(2), it = s.it;
  g.pillars.hitMelee(p, 2, { x: s.d[0], z: s.d[1] }, false, 0.3, true);
  const heavy = it.state;
  window.__step(240);
  p.pos.set(it.x, 0.6, it.z);
  g.pillars.restore(); g.pillars.update(1 / 60, [p]);
  const held = it.state;
  p.pos.set(0, 0, 0); window.__step(2);
  return { heavy, held, back: it.state };
});
check(more.heavy === 'falling' && more.held === 'due' && more.back === 'up', 'one heavy blow; waits for whoever stands on it', JSON.stringify(more));
await browser.close();
srv.kill();
console.log(bad ? `${bad} failed` : 'all well');
process.exit(bad ? 1 : 0);
