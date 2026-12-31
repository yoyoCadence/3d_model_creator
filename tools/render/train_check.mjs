// Headless check of the training ground (site/js/game/training.js) inside the real game: a hero goes through all ten lessons by doing what
// they ask, in each scene; the place chosen is level, dry and can be walked to; nobody goes down, the partner gets up again, walks home when
// it has been shoved off, strikes only when it may; the damage adds up; and leaving clears everything away.
//   THREE_DIR=.../node_modules/three node tools/render/train_check.mjs <outdir | ""> <ember|frost|magma|sky|deep> [hero]
// `node ... train_check.mjs page [outdir]`: the page round it, with real keys (alone, about two minutes); `phone [outdir]`: the same with a
// thumb, upright and on its side: nothing lies over the buttons (alone, about a minute). Exit code 1 if anything fails.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname), args = process.argv.slice(2), phone = args[0] === 'phone', onPage = phone || args[0] === 'page';
const out = onPage ? args[1] : args[0], level = onPage ? 'ember' : args[1] || 'ember', hero = onPage ? 'sora' : args[2] || 'kai';
if (out) fs.mkdirSync(out, { recursive: true });
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const [W, H] = (process.env.SIZE || (phone ? '390x844' : onPage ? (args[1] ? '960x600' : '640x400') : '720x450')).split('x').map(Number);
const page = await browser.newPage({ viewport: { width: W, height: H }, ...(phone ? { hasTouch: true, isMobile: true } : {}) });
let bad = 0;
const ok = (name, yes, more = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'FAIL', name, yes ? more : JSON.stringify(more)); };
page.on('pageerror', (e) => ok('page error', false, e.message));
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.addInitScript(([id, l]) => { if (localStorage.getItem('ember.char')) return; localStorage.setItem('ember.char', id); localStorage.setItem('ember.level', l); localStorage.setItem('ember.prefs', '{"quality":"low"}'); }, [hero, level]);
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
const pic = async (name) => { if (out) await page.screenshot({ path: `${out}/${name}.png` }); };
const T = (f, a) => page.evaluate(f, a);

async function rules() {
  await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });
  await T(async (hero) => {
    const g = window.__game;
    g.stop(); g.reset(); await g.setCharacter(hero, () => {}); g.runMode = 'train'; g.lessons = true; g.newRun();
    window.__seen = {};
    window.__step = (inp = {}) => { g.step(1 / 60, { x: 0, y: 0, ...inp }); for (const e of g.events) window.__seen[e.type] = (window.__seen[e.type] || 0) + 1; if (!window.__keep) g.events.length = 0; };
    window.__wait = async (n, f = () => ({}), until = () => false) => { for (let i = 0; i < n; i++) { window.__step(f(i)); if (until()) return i + 1; if (i % 60 === 0) await new Promise((r) => setTimeout(r, 0)); } return -1; };
    // the stick that leads to (x, z) as the camera stands, and walls in the way walked round
    window.__to = (x, z) => { const p = g.player.pos, dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz) || 1, y = g.cam.yaw; return { x: (dx * Math.cos(y) - dz * Math.sin(y)) / l, y: (-dx * Math.sin(y) - dz * Math.cos(y)) / l }; };
    for (let i = 0; i < 60 && g.enemies.length < 1; i++) { await window.__wait(10); await new Promise((r) => setTimeout(r, 50)); }
  }, hero);
  const lay = await T(() => {
    const g = window.__game, L = g.level, Y = g.train.yard, h = (a) => L.terrain(a.x, a.z), P = L.spawns.player;
    return { home: [Y.home.x, Y.home.z, Y.home.room], spots: Y.spots.map((s) => [+s.x.toFixed(1), +s.z.toFixed(1)]), dry: [Y.home, ...Y.spots].every((s) => L.isDry(s.x, s.z, 0.5)), step: Y.spots.map((s) => +(h(s) - h({ x: P[0], z: P[2] })).toFixed(2)), foes: g.enemies.length };
  });
  ok('one partner on dry ground', lay.dry && lay.foes === 1, lay);
  // the ten, each by doing what it says
  const lesson = (id, sec, f, a) => T(async ([id, sec, f, a]) => {
    const g = window.__game, T = g.train, at = T.at, was = T.lesson?.id, act = eval(f), mem = {};
    const n = was === id ? await window.__wait(sec * 60, (i) => act(g, T, i, mem), () => T.at > at || T.doneT >= 0) : -2;
    const state = { n, got: T.got, was };
    await window.__wait(80, () => ({}), () => T.at > at);
    return { ...state, next: T.lesson?.id || 'free' };
  }, [id, sec, f.toString(), a]);
  const passed = async (id, sec, f) => { const r = await lesson(id, sec, f); ok(`lesson ${id}`, r.n > 0 && r.next !== id, r.n > 0 ? `${(r.n / 60).toFixed(1)} s` : r); if (!(r.n > 0)) await T(() => window.__game.train.skip()); };
  if (out) { await T(async () => { await window.__wait(50); window.__game.render(); await window.__wait(1); window.__game.render(); }); await pic(`${level}_1move`); }
  await passed('move', 25, (g, T) => (T.goal ? window.__to(T.goal.x, T.goal.z) : {}));
  await passed('sprint', 25, (g, T, i, m) => {   // to and fro between the second spot and the gate
    const P = g.level.spawns.player, s = [T.yard.spots.reduce((a, b) => (Math.hypot(b.x - P[0], b.z - P[2]) > Math.hypot(a.x - P[0], a.z - P[2]) ? b : a)), { x: P[0], z: P[2] }], p = g.player.pos;
    m.k ??= 0;
    if (Math.hypot(p.x - s[m.k].x, p.z - s[m.k].z) < 1.2) m.k = 1 - m.k;
    return { ...window.__to(s[m.k].x, s[m.k].z), sprint: true };
  });
  const near = `const go = (g, gap) => { const p = g.player, e = g.enemies[0], d = e.pos.distanceTo(p.pos); return d > gap ? window.__to(e.pos.x, e.pos.z) : null; };`;
  const F = (body) => `(g, T, i, m) => { ${near} ${body} }`;
  await passed('combo', 25, F('return go(g, 1.9) || { attack: i % 14 === 0 };'));
  if (out) { await T(async () => { await window.__wait(20, () => window.__to(window.__game.enemies[0].pos.x, window.__game.enemies[0].pos.z), () => window.__game.enemies[0].pos.distanceTo(window.__game.player.pos) < 2.2); }); }
  await passed('charged', 25, F('const p = g.player; if (!m.on) { const w = go(g, 1.7); if (w) return w; m.on = true; m.t = 0; } m.t++; if (p.charged) m.let = m.t; if (m.let && m.t > m.let + 60) { m.on = false; m.let = 0; } return { attack: m.t === 1, hold: !m.let };'));
  await passed('plunge', 25, F('const p = g.player; if (p.grounded && !m.up) { const w = go(g, 1.5); if (w) return w; m.up = 1; m.t = 0; return { jump: true }; } m.t++; if (m.t > 70) m.up = 0; return { attack: m.t === 22, ...(m.t < 22 ? go(g, 0.9) || {} : {}) };'));
  // dodge as the blow falls; watched: it does strike, and red shows first
  await passed('dodge', 60, F('const p = g.player, e = g.enemies[0], S = e.a.anim.shot, w = e.state !== "attack" && go(g, 1.7); if (w) return w; const left = e.state === "attack" && e.atk && S ? e.atk.hitT - S.t : 9; if (left < 0.16 && left > -0.02 && p.dodgeCd <= 0) return { ...window.__to(e.pos.x, e.pos.z), dodge: true }; return {};'));
  await passed('dash', 40, F('const p = g.player, e = g.enemies[0]; if (p.state === "dodge") { m.a = 0; return {}; } if (m.d && m.a < 6) { m.a++; return { attack: m.a === 1 }; } m.d = false; const d = e.pos.distanceTo(p.pos); if (d > 5) return window.__to(e.pos.x, e.pos.z); if (d < 2.6 && !m.back) { m.back = 40; } if (m.back > 0) { m.back--; const v = window.__to(e.pos.x, e.pos.z); return { x: -v.x, y: -v.y }; } if (p.dodgeCd <= 0) { m.d = true; m.a = 9; m.back = 0; return { ...window.__to(e.pos.x, e.pos.z), dodge: true }; } return {};'));
  await passed('lock', 10, F('return { lock: i === 5 };'));
  await passed('skill', 10, F('return go(g, 2) || { skill: i % 30 === 5 };'));
  await passed('burst', 10, F('return go(g, 2) || { ult: i % 30 === 5 };'));
  const end = await T(() => (window.__step(), { free: window.__game.train.free, trained: window.__seen.trained, lessons: window.__seen.lesson }));
  ok('then free practice', end.free && end.trained === 1, end);
  // the hero can be beaten down to one, and no further; and is well again a little later
  const hurt = await T(async () => {
    const g = window.__game, p = g.player, e = g.enemies[0], V = p.pos.constructor;
    g.train.fights = false;
    for (let i = 0; i < 6; i++) { p.invuln = 0; g._damage(p, e, new V(0, 0, 1), 60); window.__step(); }
    const low = [p.hp, p.alive, g.mode];
    await window.__wait(300);
    return { low, after: p.hp, mode: g.mode };
  });
  ok('nobody goes down', hurt.low[0] >= 1 && hurt.low[1] && hurt.mode === 'play' && hurt.after > 90, hurt);
  // the partner: refilled when it is out, home again when shoved off, the figures right
  const bench = await T(async () => {
    const g = window.__game, T = g.train, p = g.player, e = g.enemies[0], V = p.pos.constructor;
    g.setLock(null);
    await window.__wait(300);                                  // (the last bout is over)
    window.__seen = {};
    const t0 = g.time;
    for (let i = 0; i < 5; i++) { g._damage(e, p, new V(0, 0, 1), 20); await window.__wait(30); }
    const a = { ...T.bout, dps: T.dps, hp: e.hp }, sum = 100, dps = sum / (T.bout.t1 - T.bout.t0);
    for (let i = 0; i < 3; i++) { g._damage(e, p, new V(1, 0, 0), 150, true); await window.__wait(12); }
    const b = { refill: window.__seen.refill, alive: e.alive, n: g.enemies.length, off: e.pos.distanceTo(new V(e.brain.home.x, e.pos.y, e.brain.home.z)) };
    await window.__wait(420);
    return { a, sum, dps, b, back: e.pos.distanceTo(new V(e.brain.home.x, e.pos.y, e.brain.home.z)), hp: e.hp, max: e.maxHp };
  });
  ok('the damage adds up', bench.a.sum === bench.sum && Math.abs(bench.a.dps - bench.dps) < 0.5 && bench.a.hits === 5, bench);
  ok('it gets up again', bench.b.refill >= 1 && bench.b.alive && bench.b.n === 1 && bench.hp === bench.max, bench.b);
  ok('and waddles home', bench.b.off > 0.4 && bench.back < 0.4, [bench.b.off, bench.back]);
  // the settings: it strikes only when told to; three of them, then one again
  const sets = await T(async () => {
    const g = window.__game, T = g.train, p = g.player, e = g.enemies[0], out = {};
    const stand = () => { const d = e.pos.distanceTo(p.pos); return d > 1.7 ? window.__to(e.pos.x, e.pos.z) : {}; };
    let blows = 0; const was = g._damage; g._damage = function (t, ...a) { if (t === p) blows++; return was.call(this, t, ...a); };
    T.fights = false; await window.__wait(400, stand); out.quiet = blows;
    T.toggle('fights'); await window.__wait(700, stand); out.struck = blows; T.toggle('fights');
    g._damage = was;
    T.toggle('n');
    for (let i = 0; i < 60 && g.enemies.length < 3; i++) { await window.__wait(10); await new Promise((r) => setTimeout(r, 40)); }
    out.three = g.enemies.length;
    await window.__wait(150);
    out.apart = Math.min(...g.enemies.flatMap((a, i) => g.enemies.slice(i + 1).map((b) => a.pos.distanceTo(b.pos))));
    out.dry = g.enemies.every((f) => g.level.isDry(f.pos.x, f.pos.z, 0.3));
    return out;
  });
  ok('strikes back only when told to', sets.quiet === 0 && sets.struck > 0, sets);
  ok('three of them, apart, on dry ground', sets.three === 3 && sets.apart > 1.2 && sets.dry, sets);
  if (out) { await T(() => { const g = window.__game, m = g.train.yard.home, p = g.player.pos, C = g.camera, x = p.x - m.x, z = p.z - m.z, l = Math.hypot(x, z) || 1; C.position.set(m.x + (x / l) * 4.6 - (z / l) * 1.2, g.level.terrain(m.x, m.z) + 2.1, m.z + (z / l) * 4.6 + (x / l) * 1.2); C.lookAt(m.x, g.level.terrain(m.x, m.z) + 0.9, m.z); C.updateMatrixWorld(); g.render(); }); await pic(`${level}_2three`); }
  const gone = await T(async () => {
    const g = window.__game, T = g.train;
    T.toggle('n'); const one = g.enemies.length;
    T.endless = true; g.player.skillCd = 8; g.player.burst = 0; await window.__wait(200); const ready = [g.player.skillCd, g.player.burst];
    const lamp = T.lamp.g;
    g.reset();
    const left = { one, ready, train: g.train, foes: g.enemies.length, lamp: !!lamp.parent, deathless: !!g.player.deathless };
    g.runMode = 'story'; g.newRun(); await window.__wait(60); left.story = [g.mode, g.wave, !!g.train]; g.reset();
    return left;
  });
  ok('skill and burst refill', gone.one === 1 && gone.ready[0] < 0.7 && gone.ready[1] > 90, gone.ready);
  ok('leaving clears it away', !gone.train && !gone.foes && !gone.lamp && !gone.deathless && gone.story[0] === 'play' && gone.story[1] === 0 && !gone.story[2], gone);
}

async function around() {
  const see = (id) => T((id) => { const e = document.getElementById(id); return !!e && e.offsetParent !== null || getComputedStyle(e).position === 'fixed' && !e.hidden && getComputedStyle(e).display !== 'none'; }, id), text = (id) => T((id) => document.getElementById(id).textContent, id);
  ok('somebody new is shown the way', await see('first'));
  await pic('page_1select');
  await page.click('#firstGo');
  ok('one click chooses it', (await T(() => window.__game.runMode)) === 'train' && !(await see('first')) && !(await see('diff')) && (await text('go')) === '開始練習', await text('go'));
  await page.click('#go');
  await page.waitForFunction(() => window.__game.enemies.length === 1, null, { timeout: 40000 });
  ok('the lesson is on the screen', (await see('lesson')) && /W/.test(await text('dSay')) && (await text('dNo')) === '1／10', await text('dSay'));
  await page.waitForTimeout(1500);
  await pic('page_2lesson');
  for (let i = 0; i < 4; i++) await page.keyboard.press('t');
  await page.waitForTimeout(400);
  ok('T goes on to the next', (await text('dNo')) === '5／10' && (await text('dName')) === '下落重擊', await text('dNo'));
  await page.keyboard.press('Digit1');
  ok('the digits do nothing during the lessons', !(await T(() => window.__game.train.fights)));
  for (let i = 0; i < 6; i++) await page.keyboard.press('t');
  await page.waitForTimeout(600);
  ok('the end of the lessons: free practice', (await see('bench')) && !(await see('lesson')) && (await T(() => localStorage.getItem('ember.trained'))) === '1');
  await page.keyboard.press('Digit1'); await page.keyboard.press('Digit2'); await page.keyboard.press('Digit3');
  ok('1, 2 and 3 set it up', await T(() => { const t = window.__game.train; return t.fights && t.n === 3 && !t.endless; }), await text('sets'));
  await page.waitForFunction(() => window.__game.enemies.length === 3, null, { timeout: 40000 });
  await page.waitForTimeout(2500);
  await pic('page_3bench');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  if (!(await see('pauseSets'))) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
  ok('the same settings on the pause card', (await see('pauseSets')) && !(await see('drill')) && (await text('cardTitle')) === '暫停', await text('cardTitle'));
  await pic('page_4pause');
  await page.click('#pauseSets button');
  ok('...and they work there', await T(() => !window.__game.train.fights));
  await page.click('#leave');
  ok('back to the menu', (await see('pick')) && !(await see('drill')) && !(await T(() => !!window.__game.train)) && (await text('cardTitle')) === '餘燼遺跡');
  await page.click('#go');
  await page.waitForTimeout(600);
  ok('the second time without the lessons', await T(() => window.__game.train?.free));
  await page.keyboard.press('t');
  await page.waitForTimeout(300);
  ok('T goes through them again', (await text('dNo')) === '1／10' && await see('lesson'));
  await T(() => document.exitPointerLock?.());
  await page.waitForTimeout(500);
  if (await T(() => document.getElementById('card').hidden)) await page.click('#menuBtn');
  await page.click('#leave');
  await page.click('#mode [data-k=story]');
  ok('the story as ever', (await see('diff')) && (await text('go')) === '開始戰鬥');
}

// a thumb's view: the card keeps clear of the buttons, the bars and the edges, and says "tap", not a key
async function thumb() {
  await page.tap('#firstGo'); await page.tap('#go');
  await page.waitForFunction(() => window.__game.enemies.length === 1, null, { timeout: 40000 });
  await page.waitForTimeout(900);
  const over = () => T(() => {
    const box = (e) => e.getBoundingClientRect(), D = box(document.getElementById('drill')), hit = [];
    for (const e of [...document.querySelectorAll('#pad button, .brand, #menuBtn, #muteBtn, #wave, #touchHint')]) {
      const b = box(e);
      if (b.width && getComputedStyle(e).visibility !== 'hidden' && b.left < D.right - 1 && b.right > D.left + 1 && b.top < D.bottom - 1 && b.bottom > D.top + 1) hit.push(e.id || e.className);
    }
    return { hit, d: [D.left, D.top, D.right, D.bottom].map(Math.round), out: D.left < 0 || D.right > innerWidth || D.bottom > innerHeight * (innerWidth < innerHeight ? 0.4 : 0.8) };
  });
  const go = async (n) => { await T(async (n) => { const t = window.__game.train; t.at = n; t._begin(); }, n); await page.waitForTimeout(350); };
  for (const [name, w, h] of [['upright', 390, 844], ['small', 360, 640], ['side', 844, 390], ['side_small', 667, 375]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(400);
    let worst = null;
    for (let n = 0; n < 10; n++) { await go(n); const o = await over(); if (o.hit.length || o.out) worst ??= { n, ...o }; if (n === 6) await pic(`phone_${name}`); }
    ok(`${name}: no lesson lies over anything`, !worst, worst || '');
    await go(10); const o = await over();
    ok(`${name}: nor does the free practice`, !o.hit.length && !o.out, o);
    await pic(`phone_${name}_free`);
  }
  await go(6);
  ok('it names the buttons, not the keys', !/左鍵|Shift|WASD/.test(await T(() => document.getElementById('dSay').textContent)), await T(() => document.getElementById('dSay').textContent));
  ok('...and they glow', await T(() => document.querySelectorAll('#pad button.ask').length > 0));
  await go(10); await page.tap('#sets button'); await page.waitForTimeout(200);
  ok('a tap sets it up', await T(() => window.__game.train.fights));
}

try { await (phone ? thumb : onPage ? around : rules)(); } catch (e) { ok('ran to the end', false, e.message); }
await browser.close();
srv.kill();
console.log(bad ? `${bad} failed` : 'all well');
process.exit(bad ? 1 : 0);
