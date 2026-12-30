// Headless check of what lies in wait in the scenes (site/js/game/traps.js) inside the real game.
//   deep   the giant clams: shut on whoever stands in them (an opponent long, the hero shortly, faster if they struggle, not at all in a dodge),
//          give up their pearl once a wave, and open again.
//   magma  the geysers of fire: they warn, burn and throw whoever stays; struck by the hero they go off at once and hurt opponents only.
//   THREE_DIR=.../node_modules/three node tools/render/trap_check.mjs <outdir> <deep|magma> [hero]
// Pictures: <outdir>/<level>_<moment>.png. Exit code 1 if anything fails.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const [out, level = 'deep', hero = 'rinne'] = process.argv.slice(2);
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

const n = await page.evaluate(async (hero) => {
  const g = window.__game;
  g.paused = true; g.stop?.(); g.reset(); await g.setCharacter(hero, () => {}); g.reset(); g.newRun();
  for (let i = 0; i < 900 && !g.enemies.length; i++) { g.step(1 / 60, { x: 0, y: 0 }); if (i % 30 === 0) await new Promise((r) => setTimeout(r, 20)); }
  const T = window.T = { ev: {}, bad: [] }, p = g.player;
  T.step = (n = 1, inp = {}) => { for (let i = 0; i < n; i++) { g.step(1 / 60, { x: 0, y: 0, ...inp }); for (const e of g.events.splice(0)) (T.ev[e.type] ||= []).push(e); } };
  T.step(150);
  T.put = (f, x, z, yaw = 0) => {
    f.pos.set(x, g.level.groundAt(x, z, 1, 0.2, 0), z); f.visY = f.pos.y; f.vel.set(0, 0, 0); f.yaw = yaw; f._set('move'); f.grounded = true; f.vy = 0;
    f.stunT = f.slowT = f.clamT = 0; f.invuln = 0; f.dodgeCd = 0; f.buf = null;
  };
  // trap k at rest; the hero at (a, b) from it, the first opponent at (c, d), everybody else far away, nobody thinking
  T.stage = (k, me, foe = null) => {
    g.traps.reset(); g.traps.wait = 1e4; if (g.tide) { g.tide.reset(); g.tide.t = 1e4; } g.fx.clear(); for (const z of g.zones) z.dispose?.(); g.zones = []; g.timers = [];
    const it = g.traps.items[k], r = Math.hypot(it.x, it.z);
    p.hp = p.maxHp; p.wardT = 0; p.sinceDodge = 9;
    T.put(p, it.x + me[0], it.z + me[1], Math.atan2(-me[0], -me[1]));
    g.enemies.forEach((e, i) => { e.brain.think = () => ({ x: 0, y: 0 }); e.hp = e.maxHp = 1e4; e.trapWise = false; if (foe && !i) T.put(e, it.x + foe[0], it.z + foe[1]); else T.put(e, -it.x / r * 9 + i, -it.z / r * 9); });
    g.lock = null; g.combo.n = 0; T.ev = {};
    return it;
  };
  T.view = (it, a = 0.7, dist = 6, h = 2.6, y = 0.8) => {
    const old = g.cam.update, A = Math.atan2(-it.x, -it.z) + a; g.cam.update = () => {};
    g.camera.position.set(it.x + Math.sin(A) * dist, it.y + h, it.z + Math.cos(A) * dist); g.camera.lookAt(it.x, it.y + y, it.z); g.render(); g.cam.update = old;
  };
  // a spot in the clam's own terms -> a step from its middle
  T.at = (it, a, b) => [a * it.c + b * it.s, -a * it.s + b * it.c];
  T.stage(0, [4, 4]); T.step(200);                             // (whatever they had thrown has landed)
  return g.traps.items.map((it) => [it.x, it.z, +it.y.toFixed(2)]);
}, hero);
console.log(JSON.stringify(n));
check(n.length === (level === 'deep' ? 4 : 5), 'traps in the scene', n.length);
const shot = async (name, k, ...v) => {
  await page.evaluate(([k, v]) => T.view(window.__game.traps.items[k], ...v), [k, v]);
  fs.writeFileSync(`${out}/${level}_${name}.png`, await page.locator('canvas').first().screenshot());
};
// no pot, brazier or column stands on one, and one can walk right round it
const room = await page.evaluate(() => {
  const g = window.__game, L = g.level, res = [];
  for (const it of g.traps.items) {
    const own = L.colliders.filter((c) => c.type === 'cyl' && c.x === it.x && c.z === it.z);
    let shut = 0;
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, x = it.x + Math.cos(a) * 1.9, z = it.z + Math.sin(a) * 1.9; if (L.solidAt(x, it.y + 0.6, z, 0.3) || !L.isDry(x, z, 0.3)) shut++; }
    const near = L.colliders.filter((c) => c.type === 'cyl' && !own.includes(c) && Math.hypot(c.x - it.x, c.z - it.z) < c.r + 1.0).length;
    res.push([shut, near]);
  }
  return res;
});
check(room.every(([s, c]) => s <= 5 && c === 0), 'room round each', JSON.stringify(room));

if (level === 'deep') {
  await page.evaluate(() => { T.stage(0, [2.2, 0]); T.step(40); });
  await shot('open', 0, 0.9, 4.2, 1.9, 0.5);
  const foe = await page.evaluate(() => {
    const g = window.__game, it = T.stage(0, [3, 0], [0.1, 0.05]), e = g.enemies[0], hp = e.hp, r = {};
    T.step(8); r.warn = it.state; T.step(24); r.shut = it.state; r.held = it.held.length; r.dmg = hp - e.hp; r.got = T.ev.snap?.[0]?.got.join();
    const x0 = e.pos.clone();
    T.step(60); r.drift = +e.pos.distanceTo(x0).toFixed(2); r.still = it.state; r.stun = +e.stunT.toFixed(2);
    return r;
  });
  await shot('held', 0, 0.9, 4.6, 2.0, 0.7);
  Object.assign(foe, await page.evaluate(() => { const it = window.__game.traps.items[0]; T.step(100); const a = it.state, l = Math.round(it.lean); T.step(80); return { later: a, lean: l, end: it.state, again: it.armed }; }));
  check(foe.warn === 'warn' && foe.shut === 'shut' && foe.held === 1 && foe.dmg >= 20 && foe.dmg <= 60 && foe.got === 'foe', 'an opponent is caught', JSON.stringify(foe));
  check(foe.still === 'shut' && foe.stun > 0.5 && foe.drift < 0.6 && (foe.later === 'opening' || foe.later === 'open') && !foe.again, 'held a while, let go, not caught again while still inside');
  const me = await page.evaluate(() => {
    const g = window.__game, p = g.player, run = (inp) => {
      const it = T.stage(1, [0.15, 0]); p.hp = 60; T.step(1);
      const pearl = p.hp; T.step(29); const hurt = p.hp; let n = 0;
      while (p.clamT > 0 && n < 200) { T.step(1, inp(n)); n++; }
      const x = p.pos.clone(); T.step(20, { x: 1, y: 0 });
      return { pearl, hurt, n, got: T.ev.snap?.[0]?.got.join(), out: +p.pos.distanceTo(x).toFixed(2), again: !!it.pearl };
    };
    return { idle: run(() => ({})), press: run((n) => (n % 6 === 0 ? { attack: true } : {})) };
  });
  check(me.idle.pearl > 60 && !me.idle.again && me.idle.hurt < me.idle.pearl && me.idle.hurt >= me.idle.pearl - 14, 'the pearl heals, the clam bites', JSON.stringify(me));
  check(me.idle.got === 'hero' && me.idle.n > 45 && me.idle.n < 80 && me.press.n < me.idle.n * 0.62 && me.idle.out > 0.4, 'the hero is held, struggling helps, then free to go');
  const away = await page.evaluate(() => {
    const g = window.__game, p = g.player, it = T.stage(1, [0.15, 0]); p.hp = 60; T.step(14);
    const pearl = p.hp; g.cam.yaw = 0; T.step(1, { x: 1, y: 0, dodge: true }); T.step(40, { x: 1, y: 0 });
    return { pearl, hp: p.hp, held: p.clamT || 0, snapped: T.ev.snap?.[0]?.got.length, state: it.state };
  });
  check(away.hp === away.pearl && away.pearl > 60 && !away.held && away.snapped === 0, 'a dodge gets out with the pearl', JSON.stringify(away));
  const hit = await page.evaluate(() => {
    const it = T.stage(0, [1.5, 0]); for (const e of window.__game.enemies) T.put(e, it.x + 14, it.z - 9); T.step(1, { attack: true }); let n = 0; while (it.state === 'open' && n++ < 90) T.step(); const a = n; T.step(200); const s = it.state; T.step(100);
    window.__game.traps.items[1].pearl = false; window.__game.traps.restore();
    return { a, s, end: it.state, pearl: window.__game.traps.items[1].pearl, hurt: window.__game.player.hp };
  });
  check(hit.a < 90 && hit.end === 'open' && hit.pearl, 'a blow shuts it, it opens again, the next wave brings the pearl back', JSON.stringify(hit));
  await page.evaluate(() => { T.stage(1, [0, 2.4]); window.__game.traps.items[1].state = 'shut'; window.__game.traps.items[1].t = 0; T.step(14); });
  await shot('shut', 1, 0.7, 4.2, 1.8, 0.5);
} else {
  const own = await page.evaluate(() => {
    const g = window.__game, p = g.player, it = T.stage(0, [1.5, 0.3], [-1.3, 0.2]), e = g.enemies[0], hp = e.hp;
    e.trapWise = false;
    const rnd = Math.random; Math.random = () => 0.5; g.traps.wait = 0; T.step(2); Math.random = rnd; const r = { warn: g.traps.items.map((q) => q.state).join() };
    let n = 0; while (it.state === 'warn' && n++ < 200) { T.step(); if (n === 85) r.pause = 1; if (r.pause) break; }
    return r;
  });
  await shot('warn', 0, 0.8, 7, 3.2, 1.0);
  Object.assign(own, await page.evaluate(() => {
    const g = window.__game, p = g.player, it = g.traps.items.find((q) => q.state === 'warn'), e = g.enemies[0], hp = e.hp; let n = 85;
    while (it.state === 'warn' && n++ < 200) { T.put(e, it.x - 1.3, it.z + 0.2); T.step(); }   // (it would run, by now)
    T.top = T.meTop = 0; for (let i = 0; i < 13; i++) { T.step(); T.top = Math.max(T.top, e.pos.y); T.meTop = Math.max(T.meTop, p.pos.y); }
    return { k: g.traps.items.indexOf(it), n, me: Math.round(p.maxHp - p.hp), foe: hp - e.hp, up: +p.vy?.toFixed(1), state: e.state, spout: T.ev.spout?.length };
  }));
  await shot('spout', own.k, 0.8, 10, 3.6, 2.6);
  await page.evaluate(() => { const g = window.__game; for (let i = 0; i < 16; i++) { T.step(); T.top = Math.max(T.top, g.enemies[0].pos.y); T.meTop = Math.max(T.meTop, g.player.pos.y); } });
  await shot('spout2', own.k, 0.8, 10, 3.6, 2.6);
  await page.evaluate(() => T.step(22));
  await shot('spout3', own.k, 0.8, 10, 3.6, 2.6);
  Object.assign(own, await page.evaluate(() => { const g = window.__game; let top = T.top, me = T.meTop; for (let i = 0; i < 60; i++) { T.step(); top = Math.max(top, g.enemies[0].pos.y); me = Math.max(me, g.player.pos.y); } T.step(60); return { top: +top.toFixed(1), meTop: +me.toFixed(1), down: g.enemies[0].grounded && g.player.grounded, ev: Object.keys(T.ev).join(), fin: g.traps.items.map((q) => q.state).join() }; }));
  check(own.n > 105 && own.n < 122 && own.spout === 1, 'it warns for two seconds, then spouts', JSON.stringify(own));
  check(own.me >= 8 && own.me <= 24 && own.foe >= 25 && own.foe <= 60 && own.top > 1.5 && own.meTop > 1.0 && own.down, 'burnt and thrown, both sides, and down again');
  const mine = await page.evaluate(() => {
    const g = window.__game, p = g.player, it = T.stage(2, [1.45, 0.0], [-1.3, 0.2]), e = g.enemies[0], hp = e.hp; e.pos.x = it.x - 1.3; let n = 0;
    T.step(1, { attack: true }); while (it.state === 'calm' && n++ < 90) T.step();
    const a = n; n = 0; while (it.state === 'warn' && n++ < 90) T.step(); T.step(10);
    return { a, set: n, me: p.maxHp - p.hp, foe: hp - e.hp, by: it.by?.team };
  });
  check(mine.a < 90 && mine.set < 60 && mine.me === 0 && mine.foe >= 35, "struck by the hero: at once, and only opponents pay", JSON.stringify(mine));
  // whichever side of whichever geyser he stands on, the hero does not come down in the lava (nor twice hurt)
  const thrown = await page.evaluate(() => {
    const g = window.__game, p = g.player, res = [];
    for (let k = 0; k < g.traps.items.length; k++) for (let a = 0; a < 6; a++) {
      const w = a * Math.PI / 3 + 0.2, it = T.stage(k, [Math.cos(w) * 1.5, Math.sin(w) * 1.5]);
      if (!g.level.isDry(p.pos.x, p.pos.z, 0.2)) continue;
      g.traps._seethe(it); it.t = it.need - 0.02; T.step(3); const hp = p.hp; let up = 0; for (let i = 0; i < 70; i++) { T.step(); up = Math.max(up, p.pos.y - it.y); }
      res.push([k, a, p.maxHp - hp, hp - p.hp, +up.toFixed(1)]);
    }
    return { n: res.length, off: res.filter((r) => r[2] <= 0 || r[3] > 0 || r[4] < 0.8) };
  });
  check(thrown.n > 20 && !thrown.off.length, 'thrown clear of the lava, from every side', JSON.stringify(thrown));
  const dodge = await page.evaluate(() => {
    const g = window.__game, p = g.player, it = T.stage(3, [1.4, 0]); g.traps._seethe(it); let n = 0;
    while (it.t < it.need - 0.12 && n++ < 200) T.step();
    g.cam.yaw = 0; T.step(1, { x: 1, y: 0, dodge: true }); T.step(24, { x: 1, y: 0 });
    return { hp: p.maxHp - p.hp, state: it.state };
  });
  check(dodge.hp === 0, 'a dodge at the last moment is enough', JSON.stringify(dodge));
  const rest = await page.evaluate(() => { const it = window.__game.traps.items[3]; T.step(80); const a = it.state, again = window.__game.traps.strike(it, window.__game.player); T.step(60 * 10); return { a, again, b: it.state }; });
  check(rest.a === 'spent' && !rest.again && rest.b === 'calm', 'spent for a while, then ready again', JSON.stringify(rest));
}
// a fight right beside one: it catches somebody
const crowd = await page.evaluate(async (level) => {
  const g = window.__game, p = g.player; g.reset(); g.newRun(); const seen = new Set();
  T.ev = {}; g.traps.wait = 2;
  for (let i = 0; i < 900 && !g.enemies.length; i++) { T.step(); if (i % 30 === 0) await new Promise((r) => setTimeout(r, 20)); }
  for (let i = 0; i < 60 * 40; i++) {
    const it = g.traps.items[0]; if (i % 60 === 0 && p.alive) { p.hp = p.maxHp; const e = g.enemies.find((o) => o.alive) || p, d = Math.hypot(e.pos.x - it.x, e.pos.z - it.z) || 1; T.put(p, it.x - (e.pos.x - it.x) / d * 1.7, it.z - (e.pos.z - it.z) / d * 1.7); }   // (it lies between them)
    T.step(); for (const e of g.enemies) { if (!seen.has(e)) { seen.add(e); e.trapWise = seen.size % 2 === 0; } e.hp = e.maxHp; }   // (every other one knows about them)
  }
  return { foes: seen.size, wise: [...seen].filter((e) => e.trapWise).length, caught: g.stats.clammed || g.stats.spouted || 0, bad: [...seen].filter((e) => !Number.isFinite(e.pos.x) || e.pos.y > 12).length };
}, level);
check(crowd.caught >= 1 && !crowd.bad, 'in a fight they catch somebody now and then', JSON.stringify(crowd));
await browser.close();
srv.kill();
console.log(bad ? `${bad} FAILED` : 'all fine');
process.exit(bad ? 1 : 0);
