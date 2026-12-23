// The page round the game, with real key presses and clicks: cards, settings, pausing, changing one's mind while something loads, downloads
// that fail. Exit 1 with a list of what went wrong. THREE_DIR=/tmp/web/node_modules/three node tools/render/ui_check.mjs
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const bad = [], done = [];
const ok = (name, yes, more = '') => { (yes ? done : bad).push(name + (yes ? '' : `: ${JSON.stringify(more)}`)); };
const open = async (opts = {}, prefs = '{"quality":"low"}') => {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 420 }, ...opts }), page = await ctx.newPage();
  page.on('pageerror', (e) => bad.push(`exception: ${e.message}`));
  await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
    path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.addInitScript((p) => { if (!localStorage.getItem('ember.prefs')) { localStorage.setItem('ember.prefs', p); localStorage.setItem('ember.char', 'sora'); } }, prefs);
  await page.goto(`${url}game.html`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  return page;
};
const idle = (page) => page.waitForFunction(() => !document.getElementById('go').disabled, null, { timeout: 40000 });
const ask = (page, f, a) => page.evaluate(f, a);

async function desk() {
  const page = await open(), shown = () => ask(page, () => ['pick', 'settings', 'result'].filter((k) => !document.getElementById(k).hidden && !document.getElementById('card').hidden).join());
  // settings by keyboard: a slider with the arrows, a switch with Space, a radio group with the arrows
  await page.click('#setBtn');
  await page.focus('#pSens'); const v0 = await page.inputValue('#pSens');
  await page.keyboard.press('ArrowRight');
  ok('arrow keys move a slider', +(await page.inputValue('#pSens')) > +v0, v0);
  await page.focus('#pShk'); await page.keyboard.press('Space');
  ok('Space flips a switch', (await page.getAttribute('#pShk', 'aria-checked')) === 'false');
  await page.keyboard.press('Escape');
  ok('Escape leaves the settings', (await shown()) === 'pick', await shown());
  await page.focus('#diff [aria-checked=true]'); await page.keyboard.press('ArrowRight');
  ok('arrow keys change the difficulty', (await ask(page, () => window.__game.diff)) === 'hard', await ask(page, () => window.__game.diff));
  await page.keyboard.press('ArrowLeft');
  // three scenes and three characters in a row, faster than they load
  await ask(page, () => { for (const k of ['frost', 'magma', 'ember', 'frost']) document.querySelector(`#level [data-k=${k}]`).click(); for (const id of ['kai', 'pudding', 'mobai']) document.querySelector(`.pick[data-id=${id}]`).click(); });
  const early = await ask(page, () => { document.getElementById('go').click(); return window.__game.running || window.__game.mode; });
  ok('no start while loading', early === 'idle', early);
  await idle(page);
  const now = await ask(page, () => [window.__game.levelId, document.querySelector('#level [aria-checked=true]').dataset.k, window.__game.spec.id, document.querySelector('.pick[aria-pressed=true]').dataset.id, document.getElementById('selInfo').textContent]);
  ok('the last choice wins', now.slice(0, 4).join() === 'frost,frost,mobai,mobai' && now[4].includes('墨白') && now[4].includes('霜月'), now);
  // Space on the focused button starts; keys pressed on a card do nothing in the game
  await page.focus('#go'); await page.keyboard.press('Space');
  await page.waitForFunction(() => window.__game.running, null, { timeout: 5000 }).catch(() => {});
  ok('Space on the button starts', await ask(page, () => window.__game.running));
  await page.keyboard.down('KeyW'); await page.waitForTimeout(300);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  await ask(page, () => { if (document.getElementById('card').hidden) document.getElementById('menuBtn').click(); });
  await page.keyboard.up('KeyW'); await page.keyboard.press('KeyJ'); await page.keyboard.press('KeyK');
  const inp = await ask(page, () => { const g = window.__game, r = { running: g.running, keys: [...g.input.keys], edge: [...g.input.edge] }; return r; });
  ok('paused: nothing pressed is kept', !inp.running && !inp.keys.length && !inp.edge.length, inp);
  // another character while a skill winds up: the same fighter goes on, health and the skill's wait too
  const swap = await ask(page, async () => {
    const g = window.__game, D = 1 / 60, S = { x: 0, y: 0 }; for (let i = 0; i < 200; i++) g.step(D, S);
    const p = g.player; p.hp = 57; p.skillCd = 0; g.step(D, { ...S, skill: true }); const was = p.state; g.step(D, S);
    document.querySelector('.pick[data-id=anvil]').click();
    await new Promise((r) => { const t = setInterval(() => { if (g.spec.id === 'anvil' && !document.getElementById('go').disabled) { clearInterval(t); r(); } }, 30); });
    const ev = []; g.events.length = 0; for (let i = 0; i < 90; i++) { g.step(D, S); ev.push(...g.events.splice(0).map((e) => e.type)); }
    return { was, same: g.player === p, hp: g.player.hp, cd: g.player.skillCd, casts: ev.filter((t) => t === 'skill' || t === 'shoot').length, body: p.a.spec.id };
  });
  ok('a change of character in mid-skill', swap.was === 'skill' && swap.same && swap.hp > 30 && swap.hp <= 57 && swap.cd > 0 && swap.body === 'anvil', swap);
  // both down at once on the last wave: a defeat, not a victory
  const both = await ask(page, () => {
    const g = window.__game, D = 1 / 60, S = { x: 0, y: 0 };
    for (const e of g.enemies) e.a.dispose(); g.enemies = []; g.pending = null; g.summoning = 0; g.wave = 99; g.endless = false; g.player.die(g.player.pos.clone().set(0, 0, 1)); g.player.hp = 0;
    for (let i = 0; i < 200 && g.mode === 'play'; i++) g.step(D, S);
    return g.mode;
  });
  ok('both down is a defeat', both === 'lost', both);
  // won, then straight on: the old run's result must not turn up in the new one
  await ask(page, () => { const g = window.__game; g.events.length = 0; g.mode = 'won'; g.events.push({ type: 'won', stats: { ...g.stats, diff: 'normal', mode: 'story' } }); g.hud(g); document.getElementById('restart').click(); });
  await page.waitForTimeout(1900);
  ok('no late result card', await ask(page, () => document.getElementById('card').hidden && window.__game.mode === 'play'));
  await page.context().close();
}

async function offline() {   // opponents that cannot be downloaded at first
  const page = await open(); let fail = 0;
  await page.route('**/assets/game/**_lod1.glb*', (r) => (fail++ < 3 ? r.abort() : r.continue()));
  await page.click('#go');
  await page.waitForFunction(() => window.__game.pending?.actors || window.__game.enemies.length, null, { timeout: 30000 }).catch(() => {});
  ok('a failed download is tried again', fail > 0 && await ask(page, () => !!(window.__game.pending?.actors || window.__game.enemies.length)), fail);
  await page.context().close();
}

async function browse() {    // a look at every character in turn: the big models of the ones before must go
  const page = await open({}, '{"quality":"high"}'), seen = [];
  for (const id of ['anvil', 'verdant', 'kai', 'pudding', 'cocoa', 'witch', 'mobai', 'sora']) {
    await ask(page, (k) => document.querySelector(`.pick[data-id=${k}]`).click(), id); await idle(page);
    seen.push(await ask(page, () => window.__game.renderer.info.memory.textures));
  }
  ok('textures of characters looked at before are freed', Math.max(...seen.slice(4)) - seen[2] <= 6, seen);
  ok('chosen again after that', await ask(page, () => window.__game.spec.id === 'sora' && window.__game.player.a.spec.id === 'sora'));
  await page.context().close();
}

async function touch() {
  const page = await open({ hasTouch: true, isMobile: true, viewport: { width: 740, height: 360 } });
  await page.tap('#go'); await page.waitForFunction(() => window.__game.running);
  await page.tap('#padRun');
  const on = await ask(page, () => [window.__game.input.read().sprint, document.getElementById('padRun').classList.contains('on')]);
  await ask(page, () => { document.getElementById('menuBtn').click(); document.getElementById('go').click(); });
  const after = await ask(page, () => [window.__game.input.read().sprint, document.getElementById('padRun').classList.contains('on')]);
  ok('the sprint button and the sprint agree after a pause', on.join() === 'true,true' && after.join() === 'true,true', [on, after]);
  await page.context().close();
}

await Promise.all([desk(), offline(), touch()].map((p, i) => p.catch((e) => bad.push(`${['desk', 'offline', 'touch'][i]}: ${e.message.split('\n')[0]}`))));
await browse().catch((e) => bad.push(`browse: ${e.message.split('\n')[0]}`));
console.log(done.map((s) => `ok   ${s}`).concat(bad.map((s) => `BAD  ${s}`)).join('\n'));
await browser.close(); srv.kill();
process.exit(bad.length ? 1 : 0);
