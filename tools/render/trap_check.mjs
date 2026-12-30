// Headless check of what lies in wait in the scenes (site/js/game/traps.js) inside the real game.
//   deep   the giant clams: shut on whoever stands in them (an opponent long, the hero shortly, faster if they struggle, not at all in a dodge),
//          give up their pearl once a wave, and open again.
//   magma  the geysers of fire: they warn, burn and throw whoever stays; struck by the hero they go off at once and hurt opponents only.
//   frost  the frozen ponds: a heavy blow cracks one, the next (or somebody big standing on it) breaks it; opponents in it freeze stiff and are
//          brittle, everybody wades, it freezes over again.
//   sky    the bells: any blow rings one; opponents near it are held and their shots fall; struck again too soon it only clanks.
//   THREE_DIR=.../node_modules/three node tools/render/trap_check.mjs <outdir> <deep|magma|frost|sky> [hero]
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
check(n.length === { deep: 4, magma: 5, frost: 7, sky: 2 }[level], 'traps in the scene', n.length);
const shot = async (name, k, ...v) => {
  await page.evaluate(([k, v]) => T.view(window.__game.traps.items[k], ...v), [k, v]);
  fs.writeFileSync(`${out}/${level}_${name}.png`, await page.locator('canvas').first().screenshot());
};
// no pot, brazier or column stands on one, and one can walk right round it
const room = await page.evaluate(() => {
  const g = window.__game, L = g.level, res = [];
  for (const it of g.traps.items) {
    if (it.r) { res.push([0, L.colliders.filter((c) => c.type === 'cyl' && c.r >= 0.25 && Math.hypot(c.x - it.x, c.z - it.z) < it.r * 0.6).length]); continue; }   // (a pond is walked over, not round)
    const own = L.colliders.filter((c) => c.type === 'cyl' && Math.hypot(c.x - it.x, c.z - it.z) < 0.8);
    let shut = 0;
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, R = it.yaw !== undefined && it.heard ? 0.95 : 1.9, x = it.x + Math.cos(a) * R, z = it.z + Math.sin(a) * R;   // (the bells stand near the brink)
      if (L.solidAt(x, it.y + 0.6, z, 0.3) || !L.isDry(x, z, 0.3)) shut++; }
    const near = L.colliders.filter((c) => c.type === 'cyl' && !own.includes(c) && Math.hypot(c.x - it.x, c.z - it.z) < c.r + 1.0).length;
    res.push([shut, near]);
  }
  return res;
});
check(room.every(([s, c]) => s <= 6 && c === 0), 'room round each', JSON.stringify(room));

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
} else if (level === 'frost') {
  const K = 1;                                                 // (the pond at (3.4, 1.9))
  await page.evaluate((K) => { const it = T.stage(K, [2.6, 0.4]); T.step(20); }, K);
  await shot('whole', K, 0.9, 4.6, 2.4, 0.2);
  const cr = await page.evaluate((K) => {
    const g = window.__game, p = g.player, it = T.stage(K, [2.6, 0.4]), r = { light: 0 };
    r.light = g.traps.hitMelee(p, 5, { x: -1, z: 0 }, false, 0.3, false); r.a = it.state;
    r.heavy = g.traps.blast(it.x + 0.5, it.y, it.z, 0.4, p, true); T.step(20); r.b = it.state; r.ev = Object.keys(T.ev).filter((k) => /ice/.test(k)).join(); r.on = g.level.onIce(it.x, it.z, it.y);
    return r;
  }, K);
  await shot('cracked', K, 0.9, 4.6, 2.4, 0.2);
  check(cr.light === 0 && cr.a === 'whole' && cr.heavy === 1 && cr.b === 'cracked' && cr.on, 'a light blow does nothing, a heavy one cracks it', JSON.stringify(cr));
  const br = await page.evaluate((K) => {
    const g = window.__game, p = g.player, it = T.stage(K, [2.6, 0.4], [0.1, 0.1]), e = g.enemies[0], hp = e.hp, r = {};
    g.traps.blast(it.x, it.y, it.z, 0.4, p, true); T.step(24); r.still = e.hp === hp;
    g.traps.blast(it.x, it.y, it.z, 0.4, p, true); T.step(4); return r;
  }, K);
  await shot('break', K, 0.9, 4.6, 2.4, 0.4);
  Object.assign(br, await page.evaluate((K) => {
    const g = window.__game, it = g.traps.items[K], e = g.enemies[0]; T.step(30);
    return { state: it.state, frozen: +(e.frozenT || 0).toFixed(2), lost: 1e4 - e.hp, deep: +(it.y - e.pos.y).toFixed(2), crust: e.crust?.length, ev: Object.keys(T.ev).filter((k) => /ice|froz|splash/.test(k)).join(), ice: g.level.onIce(it.x, it.z, it.y), r: +it.wet.toFixed(2), me: g.player.maxHp - g.player.hp };
  }, K));
  await shot('frozen', K, 0.9, 4.6, 2.2, 0.8);
  check(br.still && br.state === 'open' && br.frozen > 1 && br.lost >= 15 && br.lost <= 40 && Math.abs(br.deep - 0.3) < 0.04 && br.crust >= 6 && !br.ice && br.me === 0, 'the next one breaks it: whoever stands there freezes in the water', JSON.stringify(br));
  const bt = await page.evaluate((K) => {
    const g = window.__game, p = g.player, e = g.enemies[0], a = g.traps.items[K], hp = e.hp; g._damage(e, p, new p.pos.constructor(1, 0, 0), 20, true); const once = hp - e.hp; const thawed = !(e.frozenT > 0), said = g.events.some((q) => q.type === 'icehit'); T.step(40);
    const hp2 = e.hp; g._damage(e, p, new p.pos.constructor(1, 0, 0), 20, true); return { once, again: hp2 - e.hp, thawed, said, tint: +e.a.tint.value.w.toFixed(2) };
  }, K);
  check(bt.once === Math.round(bt.again * 1.5) && bt.thawed && bt.said && bt.tint === 0, 'brittle: a heavy blow shatters the ice and hurts half as much again', JSON.stringify(bt));
  const wade = await page.evaluate((K) => {
    const g = window.__game, p = g.player, run = (open) => {
      const it = T.stage(K, [-1.6, 0]); if (open) { it.state = 'open'; it.t = 0.5; it.hits = new Set(g.enemies); } T.put(p, it.x - 1.6, it.z, Math.PI / 2); g.cam.yaw = 0; p.vel.set(5, 0, 0); let low = 9, n = 0;
      while (p.pos.x < it.x + 1.5 && n++ < 240) { T.step(1, { x: 1, y: 0 }); low = Math.min(low, p.pos.y - it.y); }
      return { n, low: +low.toFixed(2), hp: p.maxHp - p.hp, up: +(p.pos.y - it.y).toFixed(2) };
    };
    return { ice: run(false), water: run(true) };
  }, K);
  check(wade.water.n > wade.ice.n * 1.2 && wade.water.n < 200 && wade.water.low < -0.25 && wade.water.up > -0.05 && wade.water.hp === 0, 'the hero wades through it, slowly, and out again', JSON.stringify(wade));
  const jump = await page.evaluate((K) => {
    const g = window.__game, p = g.player, it = T.stage(K, [0, 0]); it.state = 'open'; it.t = 0.5; T.put(p, it.x, it.z); p.pos.y = it.y - 0.3; T.step(4); const x = p.pos.clone(); let far = 0, top = 0;
    T.step(1, { jump: true }); for (let i = 0; i < 70; i++) { T.step(); far = Math.max(far, Math.hypot(p.pos.x - x.x, p.pos.z - x.z)); top = Math.max(top, p.pos.y - it.y); }
    return { far: +far.toFixed(2), top: +top.toFixed(2), end: +(p.pos.y - it.y).toFixed(2) };
  }, K);
  check(jump.far < 0.2 && jump.top > 0.5 && Math.abs(jump.end + 0.3) < 0.03, 'one can jump up out of the water', JSON.stringify(jump));
  const close = await page.evaluate((K) => {
    const g = window.__game, p = g.player, it = T.stage(K, [2.6, 0]), e = g.enemies[0]; it.state = 'open'; it.t = 0.5; T.step(60 * 7 + 20); T.put(e, it.x, it.z); e.pos.y = it.y - 0.3; it.hits.add(e); T.step(60 + 80); const mid = [it.state, +it.hole.toFixed(2)];
    return { mid, y: +(e.pos.y - it.y).toFixed(2) };
  }, K);
  await shot('closing', K, 0.9, 4.6, 2.4, 0.2);
  Object.assign(close, await page.evaluate((K) => { const g = window.__game, it = g.traps.items[K], e = g.enemies[0]; T.step(150); return { end: it.state, y2: +(e.pos.y - it.y).toFixed(2), holes: g.level.holes.length, on: g.level.onIce(it.x, it.z, it.y) }; }, K));
  check(close.mid[0] === 'closing' && close.end === 'whole' && Math.abs(close.y2) < 0.04 && !close.holes && close.on, 'it freezes over again and lifts whoever is in it', JSON.stringify(close));
  const boss = await page.evaluate((K) => {     // struck by a boss under the hero; and a cracked one gives way under somebody big
    const g = window.__game, p = g.player, it = T.stage(K, [0.3, 0]), e = g.enemies[0], r = {}; e.boss = true; e.team = 'foe';
    g._rattle(it.x, it.y, it.z, 1.5, e, true); T.step(24); g._rattle(it.x, it.y, it.z, 1.5, e, true); T.step(8); r.me = p.maxHp - p.hp; r.st = it.state;
    const b = T.stage(2, [3, 0]); T.put(e, b.x, b.z); g.traps.blast(b.x, b.y, b.z, 0.5, p, true); T.step(30); r.hold = b.state; T.step(60); r.gave = b.state; T.step(10); r.stun = +(e.stunT || 0).toFixed(2); r.frozen = e.frozenT || 0; e.boss = false;
    return r;
  }, K);
  check(boss.me >= 4 && boss.me <= 12 && boss.st === 'open' && boss.hold === 'cracked' && boss.gave === 'open' && !boss.frozen && boss.stun < 1.2, 'broken by a boss it costs the hero a little; it gives way under a boss, who does not freeze', JSON.stringify(boss));
  const real = await page.evaluate((K) => {     // the real thing: the end of a combo and a dive
    const g = window.__game, p = g.player, it = T.stage(K, [2.3, 0], [0.6, 0]); T.put(p, it.x + 2.3, it.z, -Math.PI / 2); let n = 0;
    while (it.state === 'whole' && n++ < 400) T.step(1, { attack: n % 12 === 0 }); const a = it.state; const frames = n;
    const q = T.stage(0, [0, 0]); T.step(1, { jump: true }); T.step(14); T.step(1, { attack: true }); T.step(60); return { a, frames, dive: q.state };
  }, K);
  check(real.a === 'cracked' && real.dive === 'cracked', "a combo's last blow and a dive crack it", JSON.stringify(real));
} else if (level === 'sky') {
  await page.evaluate(() => { T.stage(0, [-2.2, 1.4]); T.step(20); });
  await shot('ready', 0, 0.5, 5.4, 2.0, 1.2);
  const ring = await page.evaluate(() => {
    const g = window.__game, p = g.player, it = T.stage(0, [-1.1, 0.7], [-4.5, 2.9]), e = g.enemies[0], hp = e.hp, far = g.enemies[1] || e, r = {}; far.pos.set(-it.x, 0.1, -it.z); const hp1 = far.hp;
    g.fx.shoot(new p.pos.constructor(it.x - 4, it.y + 1, it.z + 3), new p.pos.constructor(0, 0, 1), { kind: 'orb', color: '#ffb08a', speed: 1, fixedSpeed: 0.2, tag: 'foe' }, 26, () => null, () => {});
    T.put(p, p.pos.x, p.pos.z, Math.atan2(it.x - p.pos.x, it.z - p.pos.z)); let n = 0; while (it.wave === null && n++ < 90) T.step(1, { attack: n === 1 });
    r.n = n; T.step(17); r.swing = +it.a.toFixed(3); return Object.assign(r, { e0: hp });
  });
  await shot('toll', 0, 0.5, 9, 3.4, 1.6);
  Object.assign(ring, await page.evaluate(() => {
    const g = window.__game, it = g.traps.items[0], e = g.enemies[0], far = g.enemies[1]; T.step(30);
    return { lost: 1e4 - e.hp, stun: +e.stunT.toFixed(2), far: far ? 1e4 - far.hp : 0, shots: g.fx.items.filter((f) => f.tag === 'foe').length, me: g.player.maxHp - g.player.hp, tolls: T.ev.toll?.length, clank: T.ev.clank?.length || 0, ready: it.wait > 0 };
  }));
  check(ring.n < 60 && ring.tolls === 1 && ring.lost >= 8 && ring.lost <= 30 && ring.stun > 0.8 && !ring.far && !ring.shots && ring.me === 0 && ring.ready && Math.abs(ring.swing) > 0.02, 'a blow rings it: near opponents are held, their shots fall, far ones hear nothing', JSON.stringify(ring));
  const again = await page.evaluate(() => {
    const g = window.__game, it = g.traps.items[0], p = g.player; T.ev = {}; const a = g.traps.strike(it, p); T.step(2); const clank = T.ev.clank?.length; let most = 0; for (let i = 0; i < 60 * 9.5; i++) { T.step(); most = Math.max(most, Math.abs(it.a)); }
    const still = Math.abs(it.a), b = g.traps.strike(it, p); T.step(2); return { a, clank, most: +most.toFixed(2), still: +still.toFixed(3), b, tolls: T.ev.toll?.length };
  });
  check(!again.a && again.clank === 1 && again.most < 0.95 && again.b && again.tolls === 1, 'too soon it clanks, ten seconds later it rings again', JSON.stringify(again));
  const foe = await page.evaluate(() => {      // an opponent's own swing at the hero in front of it; a heavy blow carries further
    const g = window.__game, it = T.stage(1, [1.2, -0.8], [1.9, -1.3]), e = g.enemies[0], A = { x: it.x - e.pos.x, z: it.z - e.pos.z }, d = Math.hypot(A.x, A.z), hp = e.hp;
    g.traps.hitMelee(e, d, { x: A.x / d, z: A.z / d }, false, 0.3); T.step(20); const own = hp - e.hp, me = g.player.maxHp - g.player.hp, near = it.far; T.stage(1, [1.2, -0.8]); g._rattle(it.x, it.y, it.z, 1, g.player, true); return { own, me, near, great: it.far };
  });
  check(foe.own >= 8 && foe.me === 0 && foe.great > foe.near, 'whoever strikes it, it is the opponents who pay; a heavy blow carries further', JSON.stringify(foe));
  const walk = await page.evaluate(() => {     // onto its step, round its posts, not through the bell
    const g = window.__game, p = g.player, it = T.stage(0, [-2.4, 1.56]), res = []; g.cam.yaw = 0;
    for (const a of [-0.35, 0, 0.35]) {        // straight at it, along its axis, at three places
      const c = Math.cos(it.yaw), s = Math.sin(it.yaw), x = it.x + a * c + 1.7 * s, z = it.z - a * s + 1.7 * c; T.put(p, x, z, it.yaw + Math.PI); let up = 0;
      for (let i = 0; i < 100; i++) { g.cam.yaw = 0; T.step(1, { x: -s, y: c }); up = Math.max(up, p.pos.y - it.y); }
      res.push([+((p.pos.x - it.x) * s + (p.pos.z - it.z) * c).toFixed(2), +up.toFixed(2)]);
    }
    return res;
  });
  check(walk.every(([d, u]) => d > 0.3 && u > 0.08 && u < 0.4), 'one steps up to it but not through the bell', JSON.stringify(walk));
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
  for (let i = 0; i < 60 * (level === 'frost' ? 20 : 40); i++) {
    if (level === 'frost' && i % 240 === 100) { const e = g.enemies.find((o) => o.alive); const it = e && g.traps.items.reduce((a, b) => (Math.hypot(a.x - e.pos.x, a.z - e.pos.z) < Math.hypot(b.x - e.pos.x, b.z - e.pos.z) ? a : b)); if (it) { it.state = 'open'; it.t = 0; it.by = p; it.hits = new Set(); } }
    if (level === 'sky' && i % 660 === 100) g.traps.strike(g.traps.items[0], p, true);
    const it = g.traps.items[0]; if (i % 60 === 0 && p.alive) { p.hp = p.maxHp; const e = g.enemies.find((o) => o.alive) || p, d = Math.hypot(e.pos.x - it.x, e.pos.z - it.z) || 1; T.put(p, it.x - (e.pos.x - it.x) / d * 1.7, it.z - (e.pos.z - it.z) / d * 1.7); }   // (it lies between them)
    T.step(); for (const e of g.enemies) { if (!seen.has(e)) { seen.add(e); e.trapWise = seen.size % 2 === 0; } e.hp = e.maxHp; }   // (every other one knows about them)
  }
  return { foes: seen.size, wise: [...seen].filter((e) => e.trapWise).length, caught: g.stats.clammed || g.stats.spouted || g.stats.frozen || g.stats.tolled || 0, bad: [...seen].filter((e) => !Number.isFinite(e.pos.x) || e.pos.y > 12).length };
}, level);
check(crowd.caught >= 1 && !crowd.bad, 'in a fight they catch somebody now and then', JSON.stringify(crowd));
await browser.close();
srv.kill();
console.log(bad ? `${bad} FAILED` : 'all fine');
process.exit(bad ? 1 : 0);
