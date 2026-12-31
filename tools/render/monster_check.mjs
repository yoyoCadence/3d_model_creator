// Headless check of a scene's monster (site/js/game/monsters.js) inside the real game: every move of its own lands on a
// hero who stands still, misses one who dodges as it falls, leaves no mark on the ground when it is cut short, and the
// monster goes its own way at the end (golem: the blast fells the one next to it; imp: lava does it no harm).
//   THREE_DIR=.../node_modules/three node tools/render/monster_check.mjs <outdir> <ember|frost|magma|sky|deep> [hero] [chief]
// `chief`: the kind's elite instead (elites.js). Its plays: a hero who stands still is hit, one who does as the bestiary says is not.
// Pictures: <outdir>/<monster>_<clip>.png - half-way through the wind-up, at the blow, 0.18 s after; <monster>_fall.png. Exit code 1 if anything fails.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const [out, level = 'ember', hero = 'kai', who = ''] = process.argv.slice(2);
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

const spec = await page.evaluate(async ([hero, chief]) => {
  const g = window.__game;
  if (chief) { const mobs = g._mobs; g._mobs = function (...a) { g._mobs = mobs; const m = mobs.apply(this, a); return [m[0].chiefSpec, ...m.slice(1)]; }; }   // (the first wave only)
  g.paused = true; g.stop?.(); g.reset(); await g.setCharacter(hero, () => {}); g.reset(); g.newRun();
  for (let i = 0; i < 900 && !g.enemies.length; i++) { g.step(1 / 60, { x: 0, y: 0 }); if (i % 30 === 0) await new Promise((r) => setTimeout(r, 20)); }
  const p = g.player, V = p.pos.constructor, M = g.enemies[0].a.spec, still = () => ({ x: 0, y: 0 });
  window.__ev = {};
  window.__step = (inp = still()) => { g.step(1 / 60, inp); for (const e of g.events.splice(0)) (window.__ev[e.type] ||= []).push(e); };
  for (let i = 0; i < 150; i++) window.__step();
  const c = g.level.drySpot(0, 3, 2.5);
  // the first monster `gap` metres in front of the hero, the others out of the way, nobody thinking
  window.__setup = (gap, hp = 1e4) => {
    for (const z of g.zones) z.dispose?.();           // (what the last move left in the air)
    g.zones = []; g.timers = [];
    if (g.tide) { g.tide.reset(); g.tide.t = 1e4; }   // (no current: they would step out of its way instead)
    if (g.traps) { g.traps.reset(); g.traps.wait = 1e4; }   // (and no geyser of its own accord: its ring is a mark on the ground too)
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
  return { id: M.id, foes: g.enemies.length, strikes: Object.entries(M.strikes).map(([n, s]) => ({ n, play: s.play ? s.lead : 0, gap: Math.max(s.min || 0, Math.min(s.max * 0.75, 4)) + p.a.radius })) };
}, [hero, who === 'chief']);

const shot = async (f) => { await page.evaluate(() => window.__look()); await page.screenshot({ path: `${out}/${f}.png` }); };
// a chief's play: `still` hits; the way out (WAY: what the hero does each frame, given the time since it began and what they know) none
async function staged(n, gap, lead) {
  const go = (way, sec, pics) => page.evaluate(async ([n, gap, way, sec]) => {
    window.__setup(gap);
    const g = window.__game, e = g.enemies[0], p = g.player, seen = { start: false, over: 0, warned: 0 };
    e.strikeName = n;
    let once = true;
    e.brain.think = () => { const a = once; once = false; return a ? { x: 0, y: 0, attack: true, aimYaw: Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z) } : { x: 0, y: 0 }; };
    // to walk towards (x, z): the camera looks along +z of nothing in particular, so the stick is turned back by its yaw
    const walk = (x, z, more = {}) => { const l = Math.hypot(x, z) || 1, c = g.cam.yaw, X = x / l, Z = z / l; return l < 0.15 ? { x: 0, y: 0, ...more } : { x: X * Math.cos(c) - Z * Math.sin(c), y: -(X * Math.sin(c) + Z * Math.cos(c)), sprint: true, ...more }; };
    const home = p.pos.clone(), dir = p.pos.clone().sub(e.pos).normalize(), mem = {};
    const WAY = {
      Rite: () => (g.fx.items.some((m) => m.kind === 'area') ? walk(home.x + dir.z * 1.75 - p.pos.x, home.z - dir.x * 1.75 - p.pos.z) : { x: 0, y: 0 }),
      Hurl: () => (g.fx.items.some((m) => m.kind === 'area') ? walk(home.x + dir.z * 2.6 - p.pos.x, home.z - dir.x * 2.6 - p.pos.z) : { x: 0, y: 0 }),
      Dive: () => { const m = g.fx.items.find((q) => q.kind === 'mark'); if (e.a.anim.shot?.t > 28 / 24 && !mem.d) { mem.d = 1; return walk(dir.z, -dir.x, { dodge: true }); } return mem.d ? walk(dir.z * 5, -dir.x * 5) : { x: 0, y: 0 }; },
      Seal: () => {                                     // out by the gap: where no paper is near
        const S = g.hunters.filter((o) => 'a' in o && !o.gone);
        if (!S.length || S[0].pos.distanceTo(S[1].pos) < 0.5) return mem.out ? walk(mem.out[0], mem.out[1]) : { x: 0, y: 0 };
        const A = S.map((o) => Math.atan2(o.pos.x - home.x, o.pos.z - home.z)).sort((x, y) => x - y);
        let best = 0, mid = 0; A.forEach((a, i) => { const b = i + 1 < A.length ? A[i + 1] : A[0] + 6.2832; if (b - a > best) { best = b - a; mid = (a + b) / 2; } });
        mem.out = [Math.sin(mid), Math.cos(mid)];
        return walk(home.x + mem.out[0] * 5.5 - p.pos.x, home.z + mem.out[1] * 5.5 - p.pos.z);
      },
      Spin: () => {                                     // across its way as it comes, a dodge if it is close
        if (!e.spinning) { mem.s = 0; return { x: 0, y: 0 }; }
        const x = p.pos.x - e.pos.x, z = p.pos.z - e.pos.z, d = Math.hypot(x, z), v = e.fly, side = Math.sign(v.x * z - v.z * x) || 1;
        if (d > 5.5 || (v.x * x + v.z * z) < 0) return { x: 0, y: 0 };
        const l = Math.hypot(v.x, v.z) || 1;
        return walk((-v.z / l) * side, (v.x / l) * side, { dodge: d < 2.4 });
      },
    };
    window.__staged = (k) => { for (let i = 0; i < k; i++) {
      window.__step(way === 'out' ? WAY[n]() : { x: 0, y: 0 });
      if (e.state === 'channel' || e.state === 'fly') seen.start = true; else if (seen.start && !seen.over) seen.over = g.time - window.__stagedT0;
      if (e.warning) seen.warned++;
      if (e.open > 1) seen.open = true;
    } return { hurt: (window.__ev.hurt || []).length, evade: (window.__ev.evade || []).length, hp: p.hp, ...seen, marks: g.fx.items.filter((x) => ['mark', 'area'].includes(x.kind) && x.life - x.t > 0.02).length, hunters: g.hunters.length }; };
    window.__stagedT0 = g.time;
    return window.__staged(Math.round(sec * 60));
  }, [n, gap, way, sec]);
  const more = (s) => page.evaluate((k) => window.__staged(k), Math.round(s * 60));
  let r = await go('still', lead * 0.6);
  if (!r.start) return fail(spec.id, n, 'did not start');
  await shot(`${spec.id}_${n}_0`);
  for (const [i, s] of [lead * 0.4 + 0.12, 0.35, 0.4, 0.45, 0.6].entries()) { r = await more(s); await shot(`${spec.id}_${n}_${i + 1}`); }
  r = await more(n === 'Spin' ? 5.4 : 3.2);
  if (!r.hurt) fail(spec.id, n, `at ${gap.toFixed(1)} m: a hero standing still was not hit`);
  if (!r.over) fail(spec.id, n, 'does not end');
  if (!r.warned) fail(spec.id, n, 'no warning');
  if (r.marks || r.hunters) fail(spec.id, n, `left behind: ${r.marks} marks, ${r.hunters} papers`);
  const o = await go('out', lead + 5);
  if (o.hurt) fail(spec.id, n, `the way out does not work: ${o.hurt} hits`);
  // cut short half-way through the wind-up and again a second later: nothing stays
  for (const at of [lead * 0.7, lead + 0.7]) {
    await go('still', at);
    const c = await page.evaluate(() => { const g = window.__game, e = g.enemies[0]; e.guard = false; e.hurt(e.pos.clone().sub(g.player.pos).normalize(), 7); window.__staged(260);
      const q = e.a.model.getObjectByName('scythe'), h = e.a.model.getObjectByName('handR'); return { marks: g.fx.items.filter((x) => ['mark', 'area'].includes(x.kind) && x.life - x.t > 0.02).length, papers: g.hunters.length, state: e.state, y: e.pos.y - g.ground(e.pos.x, e.pos.z, e.pos.y + 1), open: e.open || 0, warning: !!e.warning, far: q ? q.getWorldPosition(e.pos.clone()).distanceTo(e.pos) : 0 }; });
    if (c.marks || c.papers || c.state !== 'move' || Math.abs(c.y) > 0.3 || c.open || c.warning || c.far > 3) fail(spec.id, n, `cut short after ${at.toFixed(1)} s`, JSON.stringify(c));
  }
  console.log(`${spec.id} ${n}: ${gap.toFixed(1)} m, ${r.hurt} hits standing still (hp left ${r.hp}), over after ${r.over.toFixed(1)} s; the way out: ${o.hurt} hits, ${o.evade} evades${r.open ? '; opens itself' : ''}`);
}

for (const { n, gap, play } of spec.strikes) {
  if (play) { await staged(n, gap, play); continue; }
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
  if (dodged.hurt > 0 && !['Foxfire', 'Combo3'].includes(n) && !(n === 'Smash' && dodged.evade && who)) fail(spec.id, n, 'hits through a dodge');
}
// a shield (the crab): light blows from the front glance off, a heavy one breaks it and leaves it open, from behind they all land
if (await page.evaluate(() => !!window.__game.enemies[0].a.spec.ward)) {
  const W = await page.evaluate(() => {
    const g = window.__game, e = g.enemies[0], p = g.player, res = {};
    const blow = (from, big) => { const h = e.hp, d = e.pos.clone().sub(p.pos).setY(0).normalize().multiplyScalar(from); g._damage(e, p, d, 20, big); return h - e.hp; };
    window.__setup(2.2);
    res.front = blow(1, false); res.state = e.state;
    for (let i = 0; i < 30; i++) window.__step();
    res.behind = blow(-1, false);
    window.__setup(2.2);
    res.heavy = blow(1, true);
    for (let i = 0; i < 20; i++) window.__step();
    res.open = e.open; res.clip = e.a.anim.shot?.clip.name; res.after = blow(1, false);
    return res;
  });
  await shot(`${spec.id}_ward`);
  const up = await page.evaluate(() => { for (let i = 0; i < 240; i++) window.__step(); const e = window.__game.enemies[0]; return { state: e.state, open: e.open || 0 }; });
  if (!(W.front > 0 && W.front < 10 && W.state === 'move' && W.behind === 20 && W.heavy === 20 && W.open > 1 && W.clip === 'Reel' && W.after > 20) || up.state !== 'move' || up.open) fail(spec.id, 'shield', JSON.stringify({ ...W, up }));
  else console.log(`${spec.id} shield: 20 from the front does ${W.front}, from behind ${W.behind}; broken by a heavy blow, then ${W.after}`);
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
if (spec.id.startsWith('golem') && end.other !== null) fail('golem', `the blast left its neighbour at ${end.other} hp`);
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
