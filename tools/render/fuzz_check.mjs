// Play the game badly: random sticks and buttons, changes of character in the middle of anything, endless waves with both bosses, and after
// every step the things that must always hold. Exit 1 with a list of what did not. One level per process, side by side:
//   THREE_DIR=/tmp/web/node_modules/three node tools/render/fuzz_check.mjs [ember|frost|magma|sky|deep|voyage] [seed] [seconds of machine time = 45]
// Odd seeds run with the director's shots (director.js) on, even ones without.
// (voyage: the expedition from boss to boss through all five, instead of endless waves in one)
// Checked: no exceptions; every body finite, inside the level, not under the ground nor inside something solid, in no state for too long, its
// clips' weights adding up to 1; waves that go on; and after a reset nothing left in the scene or on the GPU that was not there before.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const [level = 'ember', seed = '1', seconds = '45'] = process.argv.slice(2);
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 160, height: 100 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack.split('\n').slice(0, 4).join(' | ')));
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.addInitScript((l) => { localStorage.setItem('ember.level', l); localStorage.setItem('ember.prefs', '{"quality":"low"}'); }, level === 'voyage' ? 'ember' : level);
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });

const out = await page.evaluate(async ([seed, seconds, voyage]) => {
  let s = (seed * 7919 + 17) % 2147483647;
  const rnd = (Math.random = () => ((s = (s * 48271) % 2147483647) - 1) / 2147483646);
  const g = window.__game, L = () => g.level, D = 1 / 60, tick = () => new Promise((r) => setTimeout(r, 0)), pick = (a) => a[Math.floor(rnd() * a.length)];
  const { ROSTER } = await import(new URL('js/game/main.js', location.href));
  const res = { level: g.levelId, seed, bad: {}, heroes: 0, waves: 0, bosses: 0, swaps: 0, steps: 0, deaths: 0 }, start = performance.now();
  const bad = (what, more) => { const b = (res.bad[what] ||= { n: 0, first: `${more} [${hero} t=${g.time.toFixed(1)}]` }); b.n++; };
  const LIMIT = { attack: 5, air: 4, land: 3, dodge: 1, hurt: 1.2, skill: 7, windup: 4.5, charge: 4, channel: 8, plunge: 3, emote: 9 };
  let hero = '';
  const body = (f) => {
    const id = `${f.team} ${f.a.spec.id} ${f.state}`, p = f.pos;
    if (![p.x, p.y, p.z, f.vel.x, f.vel.z, f.vy, f.yaw, f.hp, f.visY].every(Number.isFinite)) return bad('not a number', `${id} ${p.toArray()} ${f.hp}`);
    if (Math.hypot(p.x, p.z) > L().boundsR + 0.5) bad('outside the level', `${id} ${p.toArray().map((v) => v.toFixed(1))}`);
    if (p.y > (f.state === 'fly' ? 18 : 12)) bad('too high', `${id} ${p.y.toFixed(1)}`);
    const floor = L().terrain(p.x, p.z);
    if (p.y < floor - 0.3 && f.alive && !f.climbing) bad('under the ground', `${id} ${p.y.toFixed(2)} < ${floor.toFixed(2)}`);
    if (f.alive && !f.climbing && L().solidAt(p.x, p.y + f.a.height * 0.5, p.z, -f.a.radius * 0.5)) { if ((f._in = (f._in || 0) + 1) > 20) bad('inside something', `${id} ${p.toArray().map((v) => v.toFixed(1))}`); } else f._in = 0;
    if (LIMIT[f.state] && f.stateT > LIMIT[f.state]) bad('stuck in a state', `${id} ${f.stateT.toFixed(1)} s, shot ${f.a.anim.shot?.name}`);
    let w = 0;
    for (const v of f.a.anim.w.values()) w += v;
    if (Math.abs(w - 1) > 0.02) bad('clip weights', `${id} ${w.toFixed(2)}`);
    if (f.hp < 0 || f.hp > f.maxHp) bad('health', `${id} ${f.hp}`);
  };
  // (the arc the hero's weapon draws is theirs: some heroes have one, some not)
  const things = () => { g.render(); const m = g.renderer.info.memory; return { objects: g.scene.children.filter((o) => !g.fx.items.some((i) => i.obj === o)).length - (g.player.a.trail ? 1 : 0), geometries: m.geometries, textures: m.textures, bars: document.querySelectorAll('#bars > :not(.num)').length }; };
  g.director.force = seed % 2 === 1;      // (odd seeds: with the director's shots, as in a real game)
  g.stop(); g.setChoice?.('mode', 'endless'); g.runMode = voyage ? 'voyage' : 'endless';
  let base = null;
  while (performance.now() - start < seconds * 1000) {
    hero = pick(ROSTER).id; res.heroes++;
    await g.setCharacter(hero, () => {}); if (voyage) await g.setLevel('ember'); g.reset(); g.step(0, { x: 0, y: 0 });
    g.newRun(); let t = 0, wait = 0, inp = { x: 0, y: 0 }, next = 0, wave = -1, waveT = 0;
    const until = 30 + rnd() * 40;
    const first = voyage ? pick([0, 1, 3, 5, 6]) : rnd() < 0.5 ? 3 : 0;      // half of the runs start just before a boss
    if (first) { g.wave = first - 1; g.nextSpecs = null; g.pending = null; g.run++; g._queueWave(); }
    while (t < until && performance.now() - start < seconds * 1000) {
      if ((next -= D) <= 0) {
        next = 0.1 + rnd() * 0.9; const a = rnd() * 6.283, m = rnd() < 0.2 ? 0 : rnd();
        inp = { x: Math.cos(a) * m, y: Math.sin(a) * m, sprint: rnd() < 0.3, walk: rnd() < 0.1, hold: rnd() < 0.3 };
        const e = g.enemies.find((x) => x.alive);
        if (e && rnd() < 0.5) { const dx = e.pos.x - g.player.pos.x, dz = e.pos.z - g.player.pos.z, d = Math.hypot(dx, dz) || 1; g.cam.yaw = 0; inp.x = dx / d; inp.y = -dz / d; }
        else g.cam.yaw = rnd() * 6.283 - 3.14;
      }
      for (const k of ['attack', 'jump', 'dodge', 'ult', 'skill', 'wave']) inp[k] = rnd() < (k === 'attack' ? 0.08 : 0.012);
      inp.lock = rnd() < 0.004; inp.flick = rnd() < 0.01 ? pick([-1, 1]) : 0; inp.tap = rnd() < 0.002 ? { x: rnd() * innerWidth, y: rnd() * innerHeight } : null;
      if (g.lock && rnd() < 0.1) g.cam.rotate((rnd() - 0.5) * 400, (rnd() - 0.5) * 60);
      if (rnd() < 0.002) g.player.burst = 100;
      if (rnd() < 0.004) g.player.skillCd = 0;
      if (g.player.hp < 30 && rnd() < 0.98) g.player.hp = 100;
      g.step(D, inp); t += D; res.steps++;
      if (res.steps % 9 === 0) g.hud?.(g);
      if (g.lock) { res.locked = (res.locked || 0) + 1; if (!g.enemies.includes(g.lock) && !g.lock.gone) bad('locked on to nobody', g.lock.a.spec.id); }
      if (![...g.camera.position.toArray(), g.cam.yaw, g.cam.pitch].every(Number.isFinite)) bad('camera not a number', '');
      if (g.running) { bad('started by itself', ''); g.stop(); }
      for (const f of [g.player, ...g.enemies]) body(f);
      if (g.wave !== wave) { wave = g.wave; waveT = 0; res.waves++; if (g.waveAt(wave)?.boss) res.bosses++; }
      if (g.travelling) { waveT = 0; await tick(); }
      if ((waveT += D) > (voyage ? 9 : 22)) for (const e of g.enemies) if (e.alive) { if (rnd() < 0.01) g._damage(e, g.player, g.player.pos.clone().sub(e.pos).setY(0).normalize(), 400, true); }
      if (waveT > 60 && !g.pending) { bad('the wave does not end', g.enemies.map((e) => `${e.a.spec.id} ${e.state} ${e.hp}`).join(', ')); break; }
      if (g.pending && !g.pending.actors) await tick();
      if (rnd() < 0.0012) {
        const to = pick(ROSTER).id, was = `${g.player.state}`; res.swaps++; const hp = g.player.hp;
        await g.setCharacter(to, () => {}); hero = `${to} (from ${hero.split(' ')[0]} ${was})`;
        if (Math.abs(g.player.hp - hp) > 1e-6) bad('health after a change', `${hp} -> ${g.player.hp}`);
      }
      if (g.mode === 'lost') { res.deaths++; break; }
      if (g.mode === 'won') { res.won = (res.won || 0) + 1; break; }
      if (res.steps % 60 === 0) await tick();
      if (res.steps % 240 === 0) g.render();
    }
    g.reset(); if (voyage) await g.setLevel('ember'); g.step(0, { x: 0, y: 0 }); g.hud?.(g); await tick();
    const n = things(), kids = g.scene.children.map((o) => `${o.type}:${o.name || o.geometry?.type || ''}:${o.material?.type || ''}:${o.children.length}`); (res.after ||= []).push(Object.values(n).join('/'));
    if (base && n.objects > base.objects) { const left = [...base.kids]; for (const k of kids) { const i = left.indexOf(k); if (i >= 0) left.splice(i, 1); else (res.left ||= []).push(k); } }
    if (!base) base = { ...n, kids }; else for (const k of ['objects', 'bars']) if (n[k] > base[k] + (k === 'bars' ? 12 : 0)) bad(`${k} left after a reset`, `${base[k]} -> ${n[k]}`);
  }
  return res;
}, [+seed, +seconds, level === 'voyage']);
console.log(JSON.stringify({ ...out, errors }, null, 1));
await browser.close(); srv.kill();
process.exit(Object.keys(out.bad).length || errors.length ? 1 : 0);
