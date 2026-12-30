// Play a level headless and report trouble (exit 1). One mode per process, so run them side by side:
//   THREE_DIR=/tmp/web/node_modules/three node tools/render/level_check.mjs <mode> [level] [hero] [mecha|witch]
//   story  a simple bot plays all the waves and the boss through (its opponents start at 40 % health; the bot is
//          healed when low): ends with "won", no page errors, no boss standing in lava
//   chase  two opponents walk to a hero standing still in five places: each must be there (or, waiting
//          their turn, near) within 18 s, unburnt (sky: not at the end of the bridge, where the second keeps to the court)
//   lava   the hero is dropped on lava all over the level, with a random "last dry place": out again in <= 3 leaps
//   tide   the currents of 沉珠海宮, each of the four ways: who stands in one is struck once and carried off, who stands beside
//          it or behind a stone is not; most opponents step aside; none wakes on the select screen
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const [mode = 'story', level = 'magma', hero = 'kai', boss = ''] = process.argv.slice(2);
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.addInitScript((l) => localStorage.setItem('ember.level', l), level);
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });

const out = await page.evaluate(async ([mode, hero, boss]) => {
  const g = window.__game, D = 1 / 60, still = () => ({ x: 0, y: 0 }), tick = () => new Promise((r) => setTimeout(r, 0));
  g.stop(); await g.setCharacter(hero, () => {}); g.reset();
  const p = g.player, L = g.level, ev = {}, res = { mode, hero, level: g.levelId, bad: [] };
  const falls = [], was = new Map(), scald = g._scald.bind(g);
  g._scald = (f) => { if (f !== p) falls.push(`${f.a.spec.id} ${was.get(f)} at ${f.pos.x.toFixed(1)},${f.pos.z.toFixed(1)}`); scald(f); };
  const step = (inp) => {
    for (const e of g.enemies) if (e.grounded) was.set(e, `${e.state}${e.a.move ? ` (${e.a.move.name})` : ''} v ${e.vel.x.toFixed(1)},${e.vel.z.toFixed(1)} from ${e.pos.x.toFixed(1)},${e.pos.z.toFixed(1)}`);
    g.step(D, inp);
    for (const e of g.events.splice(0)) { const k = e.type + (e.team ? `:${e.team}` : e.type === 'cast' ? `:${e.name}` : ''); ev[k] = (ev[k] || 0) + 1; }
  };
  const wave = async () => { g.newRun(); while (!g.enemies.length) { step(still()); await tick(); } };

  if (mode === 'lava' && L.lavaY !== null) {
    const N = g.nav; let k = 0; res.places = 0; res.most = 0;
    for (const [x, z] of N.lava.filter((_, i) => i % 3 === 0)) {
      const m = k++ % 9, inp = m ? { x: Math.cos(m * 0.785), y: Math.sin(m * 0.785) } : still();
      p.spawn(x, -0.5, z, 0); g.mode = 'play'; g.wave = 0; g.pending = {}; g.cam.yaw = 0; p.scaldT = 9;
      for (let q = 0; q < 40; q++) {
        const a = Math.random() * 6.283, r = 2 + Math.random() * 5, dx = x + Math.cos(a) * r, dz = z + Math.sin(a) * r;
        if (L.isDry(dx, dz, 0.45) && !L.vents.some(([vx, , vz]) => Math.hypot(vx - dx, vz - dz) < 1.6)) { (p.dryAt ??= p.pos.clone()).set(dx, 0, dz); break; }
      }
      let leaps = 0, dry = 0;
      for (let i = 0; i < 700 && dry < 20; i++) {
        const s = ev['scald:hero'] || 0;
        p.hp = 100; step(leaps ? still() : { ...inp });
        if ((ev['scald:hero'] || 0) > s) leaps++;
        dry = p.grounded && !L.isLava(p.pos.x, p.pos.z, p.pos.y) ? dry + 1 : 0;
      }
      res.places++; res.most = Math.max(res.most, leaps);
      if (leaps > 3 || dry < 20) res.bad.push({ x, z, leaps });
      if (k % 20 === 0) await tick();
    }
  }
  if (mode === 'tide') {
    const T = g.tide, bad = (...x) => res.bad.push(x), run = (k, n = 60 * 9) => { T.reset(); T.start(k); let i = 0; for (; i < n && T.state !== 'calm'; i++) step(still()); return i; };
    for (let i = 0; i < 60 * 40; i++) step(still());
    if (T.state !== 'calm') bad('one woke on the select screen');
    await wave(); g.pending = {}; for (const e of g.enemies) e.spawn(0, 0, -16, 0);
    res.ways = [];
    for (let k = 0; k < 4; k++) {
      const [dx, dz] = T.ways[k], put = (s, q) => { p.spawn(dx * s + dz * q, 0.1, dz * s - dx * q, 0); p.invuln = 0; p.hp = p.maxHp; };
      const hold = g.enemies.map((e) => [e, e.brain.think]);
      for (const [e] of hold) { e.brain.think = () => still(); e.pos.set(0, 0, -16); }
      const say = [];
      for (const [name, s, q, hit] of [['middle', 3, 0.4, 1], ['edge', -4, 1.9, 1], ['beside', 3, 3.2, 0], ['behind a stone', T.keel - 1.7, 0.2, 0], ['behind the far stone', -T.keel - 1.7, 0, 0]]) {
        put(s, q); const n = ev['scald:hero'] || 0, at = p.pos.clone(), len = run(k), struck = (ev['scald:hero'] || 0) - n, went = (at.x - p.pos.x) * dx + (at.z - p.pos.z) * dz;
        say.push(`${name}: ${struck}x ${went.toFixed(1)} m`);
        if (struck !== hit || (hit ? went < 3 : Math.abs(went) > 0.3)) bad(k, name, { struck, went, hp: p.hp });
        if (T.state !== 'calm') bad(k, 'does not end', len);
        if (Math.hypot(p.pos.x, p.pos.z) > 24.6 || L.solidAt(p.pos.x, p.pos.y + 0.7, p.pos.z, 0.2)) bad(k, name, 'ended inside something', p.pos.toArray());
        await tick();
      }
      for (const [e, t] of hold) e.brain.think = t;
      res.ways.push(say.join(', '));
    }
    let stood = 0, swept = 0;                                // opponents: in it as it wakes, coming after the hero, who stands in it too or well beside it
    for (let n = 0; n < 24; n++) {
      const [dx, dz] = T.ways[n % 4]; g.enemies.forEach((e, i) => { e.hp = e.maxHp = 1e6; e.spawn(dx * (4 * i - 3) + dz * 0.8, 0, dz * (4 * i - 3) - dx * 0.8, 0); e._set('move'); });
      p.spawn(-dx * 12 + dz * (n % 2 ? 4 : 0), 0, -dz * 12 - dx * (n % 2 ? 4 : 0), 0); const b = ev['scald:foe'] || 0; T.reset(); T.start(n % 4);
      for (let i = 0; i < 60 * 8 && T.state !== 'calm'; i++) { p.hp = 100; p.invuln = 1; step(still()); }
      stood += g.enemies.length; swept += (ev['scald:foe'] || 0) - b; await tick();
    }
    res.foes = `${swept} of ${stood} swept`;
    if (swept > stood * 0.75 || !swept) bad('opponents', res.foes);
  }
  if (mode === 'chase') {
    await wave(); res.reached = [];
    for (const [hx, hz] of [[0, 3], g.levelId === 'deep' ? [-14.5, 0] : [-17, 2], [17, -6], g.levelId === 'sky' ? [2.4, -17.2] : [0, -15], [3, 17]]) {
      const at = L.drySpot(hx, hz), got = {}, burnt = ev['scald:foe'] || 0;
      p.spawn(at[0], 1, at[1], 0);
      g.enemies.forEach((e, i) => { const s = L.spawns.enemies[i % 4], q = L.drySpot(s[0] * 0.72, s[2] * 0.72, 1); e.spawn(q[0], 0, q[1], 0); e.dryAt = null; e.hp = e.maxHp = 1e6; });
      for (let i = 0; i < 60 * 18; i++) {
        p.hp = 100; p.invuln = 1; if (g.tide) g.tide.reset(); step(still());   // (no current here: 'tide' looks at those)
        g.enemies.forEach((e, j) => { if (got[j] == null && Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < (e.brain.ranged ? 13.5 : g.reach(e) + (e.a.spec.monster ? 3.4 : 2.6))) got[j] = +(i * D).toFixed(1); });
        if (i % 120 === 0) await tick();
      }
      res.reached.push(Object.values(got));
      if (Object.keys(got).length < g.enemies.length || (ev['scald:foe'] || 0) > burnt) res.bad.push({ hero: [hx, hz], got, burnt: (ev['scald:foe'] || 0) - burnt, end: g.enemies.map((e) => `${e.a.spec.id} ${e.state} ${e.pos.x.toFixed(1)},${e.pos.z.toFixed(1)}`) });
    }
  }
  if (mode === 'story') {
    g.newRun(); if (boss) g.bossKind = boss; let t = 0, heals = 0, bossWet = 0; const start = performance.now(), own = g.nav && new g.nav.constructor(L);
    let landed = 0, hits = 0, walkT = 0, roundT = 0, side = 1;  // nothing has landed for a while (a wall between?): go right up to them
    const walkP = p.pos.clone();
    while (t < 600 && g.mode === 'play' && performance.now() - start < 70000) {
      const E = g.enemies.filter((e) => e.alive).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
      let inp = still(); g.cam.yaw = 0;
      if (E) {
        const dx = E.pos.x - p.pos.x, dz = E.pos.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
        if ((ev.hit || 0) + (ev.kill || 0) > hits) { hits = (ev.hit || 0) + (ev.kill || 0); landed = t; }
        if (d > (p.ranged ? (t - landed > 5 ? 2 : 8) : g.reach(p) + E.a.radius * 0.6)) {
          inp = { x: dx / d, y: -dz / d };
          if (own && !own.dry(p.pos.x, p.pos.z, dx / d, dz / d, d)) { own.update(D, E.pos); const r = own.route(p.pos.x, p.pos.z); if (r) inp = { x: r[0], y: -r[1] }; }
        } else { inp.attack = Math.random() < 0.3; inp.skill = Math.random() < 0.02; inp.ult = p.burst >= 100; }
        if (E.state === 'attack' && d < 4 && Math.random() < 0.03) inp.dodge = true;
      }
      // walking into something for a second (a pillar in the way): round it, to either side
      if (inp.x || inp.y) { if ((walkT += D) > 1) { if (p.pos.distanceTo(walkP) < 0.6) { roundT = 0.9; side = Math.random() < 0.5 ? 1 : -1; } walkT = 0; walkP.copy(p.pos); } } else walkT = 0;
      if (roundT > 0.88) inp.jump = true;                     // (over it, if it is only a bench)
      if ((roundT -= D) > 0 && !inp.attack) [inp.x, inp.y] = [-inp.y * side + inp.x * 0.3, inp.x * side + inp.y * 0.3];
      if (p.hp < 35) { p.hp = 100; heals++; }
      for (const e of g.enemies) if (!e.softened && e.alive) { e.softened = true; e.hp *= 0.4; }
      step(inp); t += D;
      for (const e of g.enemies) if (e.boss && e.alive && e.grounded && L.isLava(e.pos.x, e.pos.z, e.pos.y)) bossWet++;
      if (Math.round(t * 60) % 60 === 0) await tick();
    }
    if (g.mode !== 'won') res.stuck = { at: p.pos.toArray().map((v) => +v.toFixed(1)), state: p.state, foes: g.enemies.map((e) => [e.a.spec.id, e.state, ...e.pos.toArray().map((v) => +v.toFixed(1))]) };
    Object.assign(res, { end: g.mode, seconds: Math.round(t), heals, bossWet, kills: g.stats.kills, events: ev });
    if (g.mode !== 'won' || bossWet > 6) res.bad.push({ end: g.mode, wave: g.wave, bossWet, left: g.enemies.filter((e) => e.alive).map((e) => [e.a.spec.id, Math.round(e.hp), e.state]) });
  }
  if (falls.length) res.falls = falls;
  return res;
}, [mode, hero, boss]);
console.log(JSON.stringify({ ...out, errors }));
await browser.close(); srv.kill();
process.exit(out.bad.length || errors.length ? 1 : 0);
