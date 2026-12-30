// The expedition (eight bosses, five scenes) headless; exit 1 with a list of what went wrong. Two parts, side by side:
//   THREE_DIR=/tmp/web/node_modules/three node tools/render/voyage_check.mjs [run|page] [hero]
//   run   all eight: the right boss in the right scene, a few seconds of each fight, health and burst kept on the way to the next (and some given
//         back), nothing left over from the scene before, a run given up while it travels stays given up, the end is a victory
//   page  the buttons: the mode is chosen, no scene to choose with it, the curtain falls and rises, the second try begins where it all begins,
//         going back to the story brings back the scene that had been chosen, and a victory from when it was shorter is one no longer
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname), [part = 'run', hero = 'kai'] = process.argv.slice(2);
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 480, height: 300 } }), errors = [], bad = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.addInitScript((h) => { if (!localStorage.getItem('ember.char')) { localStorage.setItem('ember.best', JSON.stringify({ [`${h}@voyage`]: { won: true, time: 600, wave: 7, kills: 7 }, rinne: { won: true, time: 60, wave: 4, kills: 12 } })); localStorage.setItem('ember.char', h); localStorage.setItem('ember.level', 'frost'); localStorage.setItem('ember.prefs', '{"quality":"low"}'); } }, hero);
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true && !document.getElementById('go').disabled, null, { timeout: 120000 });
// (both parts) one step at a time; the boss that is up is beaten with one blow
await page.evaluate(() => {
  const g = window.__game, D = 1 / 60, S = { x: 0, y: 0 };
  window.T = {
    log: [], tick: () => new Promise((r) => setTimeout(r, 0)),
    step(n = 1) { for (let i = 0; i < n; i++) { g.step(D, S); if (!window.T.live) window.T.log.push(...g.events.splice(0)); } },
    async till(f, sec = 25) { const t0 = performance.now(); while (!f()) { if (performance.now() - t0 > sec * 1000) return false; window.T.step(); await window.T.tick(); } return true; },
    boss: () => g.enemies.find((e) => e.alive && e.boss && !e.buried && e.invuln <= 0 && e.grounded),
    beat() { const B = window.T.boss(); B.hp = 1; g._damage(B, g.player, B.pos.clone().sub(g.player.pos).setY(0).normalize(), 5); return !B.alive; },
  };
});

if (part === 'run') {
  const out = await page.evaluate(async () => {
    const g = window.__game, T = window.T, res = { fights: [], bad: [] }, p = () => g.player;
    g.stop(); g.runMode = 'voyage'; await g.setLevel('ember');
    // given up while the scene is being changed: back on the select screen nothing may start by itself
    g.newRun(); g.wave = 1; g._travel('frost'); await new Promise((r) => setTimeout(r, 100)); g.reset();
    await new Promise((r) => setTimeout(r, 1500)); T.step(120);
    if (g.levelId !== 'ember' || g.enemies.length || g.pending || g.mode !== 'idle' || g.travelling) res.bad.push(['a run given up went on', g.levelId, g.enemies.length, g.mode, g.travelling]);
    T.log.length = 0;
    const plan = ['ember mecha', 'ember lord', 'frost witch', 'frost lord', 'magma mecha', 'magma lord', 'sky lord', 'deep lord'];
    g.newRun();
    for (let k = 0; k < plan.length; k++) {
      if (!await T.till(() => { p().invuln = 1; return g.wave === k && g.enemies.some((e) => e.alive); })) { res.bad.push([k, 'nobody came', g.mode, g.wave, g.travelling]); break; }
      const up = g.enemies.filter((e) => e.alive), B = up.find((e) => e.boss), left = up.length - 1, lord = !!B?.a.spec.lord;
      const what = `${g.levelId} ${lord ? 'lord' : B?.a.spec.id === 'witch' ? 'witch' : 'mecha'}`;
      if (what !== plan[k] || g.wave !== k || left) res.bad.push([k, `wanted ${plan[k]}`, what, g.wave, left]);
      for (let i = 0; i < 240; i++) { p().invuln = 1; T.step(); if (i % 30 === 0) await T.tick(); }
      if (!await T.till(() => { p().invuln = 1; return T.boss(); })) { res.bad.push([k, 'never on the ground', B.state]); break; }
      const max = Math.round(B.maxHp); p().hp = 40; p().burst = 55;
      if (!T.beat()) { res.bad.push([k, 'still standing']); break; }
      const hp0 = p().hp, b0 = p().burst, was = g.levelId, last = k === plan.length - 1;
      if (!await T.till(() => { if (p().hp < hp0) p().hp = hp0; p().invuln = 1; return last ? g.mode === 'won' : g.wave === k + 1 && !g.travelling; })) { res.bad.push([k, 'nothing after it', g.mode, g.wave, g.travelling]); break; }
      const now = { hp: Math.round(p().hp), burst: Math.round(p().burst), shocks: g.shocks.length, shells: g.shells.length, zones: g.zones?.length };
      if (!last && (now.hp <= hp0 || now.burst < b0 - 0.6)) res.bad.push([k, 'health or burst lost', hp0, b0, now]);
      if (!last && g.levelId !== was) { const s = g.level.spawns.player; if (Math.hypot(p().pos.x - s[0], p().pos.z - s[2]) > 3) res.bad.push([k, 'not at the gate', p().pos.toArray()]); }
      res.fights.push([what, B.a.spec.id, max, now]);
    }
    res.end = g.mode; res.stats = { ...g.stats };
    const n = {}; for (const e of T.log) n[e.type] = (n[e.type] || 0) + 1; res.travel = [n.travel, n.arrive, n.won, n.error || 0];
    if (g.mode !== 'won' || res.travel.join() !== '4,4,1,0') res.bad.push(['the end', g.mode, res.travel]);
    // and a story afterwards is a story again
    g.runMode = 'story'; g.newRun(); if (!await T.till(() => g.enemies.length)) res.bad.push('no story afterwards'); else if (g.voyage || g.enemies.some((e) => e.boss)) res.bad.push('the story began with a boss');
    return res;
  });
  bad.push(...out.bad); console.log(JSON.stringify(out, null, 1).replace(/\n\s{3,}/g, ' '));
} else {
  const ok = (name, yes, more = '') => { console.log(yes ? `ok   ${name}` : `BAD  ${name}`); if (!yes) bad.push([name, more]); };
  const ask = (f, a) => page.evaluate(f, a), idle = () => page.waitForFunction(() => !document.getElementById('go').disabled, null, { timeout: 40000 });
  const veil = () => ask(() => document.getElementById('veil').classList.contains('on'));
  await ask(() => { window.T.live = true; });
  await page.click('#mode [data-k=voyage]'); await idle();
  ok('the expedition begins at the first scene', await ask(() => window.__game.levelId === 'ember'), await ask(() => window.__game.levelId));
  const card = await ask(() => document.querySelector('.card')?.textContent || document.getElementById('card').textContent);
  ok('it says how long it is', card.includes('五張場景、八場首領戰') && card.includes('沉珠海宮'), card.slice(0, 200));
  ok('won when it was shorter: a long way, not a victory', card.includes('最佳：撐到第 7 戰'), card.slice(0, 900));
  ok('no scene to choose', await ask(() => document.getElementById('level').hidden));
  await page.click('#go');
  await page.waitForFunction(() => window.__game.enemies.length, null, { timeout: 30000 });
  ok('the first fight is announced', await ask(() => document.body.textContent.includes('第 1 戰')));
  await ask(async () => { const g = window.__game; g.stop?.(); g.player.maxHp = g.player.hp = 1e5; });
  // the last fight of this scene, then on
  await ask(async () => { const g = window.__game, T = window.T; await T.till(() => T.boss()); T.beat(); await T.till(() => g.wave === 1 && g.enemies.length); g.hud(g); await T.till(() => T.boss()); T.beat(); await T.till(() => g.travelling); g.hud(g); });
  ok('the curtain falls', await veil() && await ask(() => document.getElementById('veilName').textContent.includes('霜月')), await ask(() => document.getElementById('veilName').textContent));
  if (process.argv[4]) { await page.waitForTimeout(700); await page.screenshot({ path: `${process.argv[4]}/veil.png` }); }
  await ask(async () => { const g = window.__game, T = window.T; await T.till(() => !g.travelling); g.hud(g); });
  ok('and rises in the next scene', !(await veil()) && await ask(() => window.__game.levelId === 'frost'));
  await ask(async () => { const g = window.__game, T = window.T; await T.till(() => g.enemies.length); g.player.hp = 0; g.player.die(g.player.pos.clone().set(0, 0, 1)); await T.till(() => g.mode === 'lost'); g.hud(g); });
  await page.waitForFunction(() => !document.getElementById('result').hidden && !document.getElementById('card').hidden, null, { timeout: 10000 }).catch(() => {});
  const text = await ask(() => document.getElementById('resultText').textContent + document.getElementById('bestLine').textContent);
  ok('the result says how far', text.includes('遠征') && text.includes('第 3 戰') && text.includes('霜月'), text);
  if (process.argv[4]) await page.screenshot({ path: `${process.argv[4]}/result.png` });
  ok('a record of its own', await ask(() => Object.keys(localStorage).some((k) => (localStorage.getItem(k) || '').includes('@voyage'))));
  await ask(() => document.querySelector('#restart').click());
  await page.waitForFunction(() => window.__game.mode === 'play' && window.__game.levelId === 'ember', null, { timeout: 40000 }).catch(() => {});
  ok('again: from the first scene', await ask(() => { const g = window.__game; return g.levelId === 'ember' && g.mode === 'play' && g.wave === 0; }), await ask(() => [window.__game.levelId, window.__game.mode, window.__game.wave]));
  await page.reload(); await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 }); await idle();
  ok('the mode is remembered, and where it begins', await ask(() => window.__game.levelId === 'ember' && document.querySelector('#mode [aria-checked=true]').dataset.k === 'voyage'), await ask(() => [window.__game.levelId, window.__game.runMode, document.querySelector('#mode [aria-checked=true]').dataset.k, localStorage.getItem('ember.mode'), localStorage.getItem('ember.level')]));
  if (process.argv[4]) await page.screenshot({ path: `${process.argv[4]}/pick.png` });
  await page.click('#mode [data-k=story]'); await idle();
  ok('back to the story: the scene chosen before', await ask(() => window.__game.levelId === 'frost' && !document.getElementById('level').hidden), await ask(() => window.__game.levelId));
}
if (errors.length) bad.push(['page errors', ...errors]);
if (bad.length) console.log('BAD', JSON.stringify(bad));
await browser.close(); srv.kill();
process.exit(bad.length ? 1 : 0);
