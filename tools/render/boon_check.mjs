// The blessings between two waves (site/js/game/boons.js), headless; exit 1 with a list of what went wrong. Three parts, side by side:
//   THREE_DIR=/tmp/web/node_modules/three node tools/render/boon_check.mjs [rules|page|phone] [outdir] [hero]
//   rules  each one's effect measured with and without it, the draw (one of each kind, none beyond its limit, a new run starts without any),
//          and that every mode offers one after each wave but the last
//   page   the card in the game itself: it opens when a wave is beaten, a click made at once chooses nothing, then the mouse, the number keys and
//          a controller each choose one, the medals and the list on the pause and result cards; pictures to outdir
//   phone  the same card on a phone, upright and on its side
import { spawn } from 'node:child_process';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname), [part = 'rules', out = '', hero = 'kai'] = process.argv.slice(2);
if (out) mkdirSync(out, { recursive: true });
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [], bad = [];
const ok = (what, yes, got = '') => { console.log(yes ? 'ok  ' : 'BAD ', what, yes ? '' : JSON.stringify(got)); if (!yes) bad.push(what); };
async function open(opts = {}, size = { width: 480, height: 300 }) {
  const ctx = await browser.newContext({ viewport: size, ...opts }), page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
    path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.addInitScript((h) => { localStorage.setItem('ember.char', h); localStorage.setItem('ember.level', 'ember'); localStorage.setItem('ember.prefs', '{"quality":"low"}');
    window.PADS = []; navigator.getGamepads = () => window.PADS; }, hero);
  await page.goto(`${url}game.html`);
  await page.waitForFunction(() => window.__ready === true && !document.getElementById('go').disabled, null, { timeout: 120000 });
  return page;
}

if (part === 'rules') {
  const page = await open();
  const R = await page.evaluate(async () => {
    const { BOONS, KINDS } = await import('./js/game/boons.js'), g = window.__game, D = 1 / 60, S = { x: 0, y: 0 }, res = {};
    const tick = () => new Promise((r) => setTimeout(r, 0));
    const start = async (mode = 'story') => {
      g.stop(); g.runMode = mode; g.newRun();
      for (let i = 0; i < 4000 && !g.enemies.length; i++) { g.step(D, S); await tick(); }
      for (let i = 0; i < 90; i++) g.step(D, S);
      g.events.length = 0;
    };
    const lay = (lv) => { g.boons.lv = lv; g.boons.apply(); };
    await start();
    const p = () => g.player, far = p().pos.clone(), dir = far.clone().set(0, 0, 1);
    // one opponent, well and standing still, nobody else near
    const foe = () => { const t = g.enemies[0]; for (const e of g.enemies) { e.hp = e.maxHp = 1000; e.stunT = 99; e.invuln = 0; e.elite = null; e.boss = false; e.emberT = 0; e.shield = null; if (e !== t) e.pos.set(12, e.pos.y, 12); } return t; };
    const hit = (big = false, amount = null) => { const t = foe(); g.combo.n = 0; g._damage(t, p(), dir, amount, big); return 1000 - t.hp; };
    const base = hit();
    res.base = base;
    lay({ might: 2 }); res.might = hit() / base;
    const blow = (lv) => { lay(lv); p().atk = { finisher: true }; const b = g._blow(p()); p().atk = null; return b.amount; };
    res.breaker = blow({ breaker: 2 }) / blow({});
    lay({ streak: 1 }); { const t = foe(); g.combo.n = 9; g._damage(t, p(), dir); res.streak = (1000 - t.hp) / base; }
    lay({ hunter: 2 }); { const t = foe(); g.combo.n = 0; t.elite = 'guard'; g._damage(t, p(), dir); res.hunter = (1000 - t.hp) / base; } res.hunterElse = hit() / base;
    lay({ ember: 2 }); { const t = foe(); g._damage(t, p(), dir); const h = t.hp; for (let i = 0; i < 260; i++) { t.stunT = 9; p().invuln = 1; g.step(D, S); } res.ember = h - t.hp; }
    lay({ vigor: 2 }); res.vigor = p().maxHp;
    p().hp = 60; lay({ leech: 2 }); hit(true, 250); res.leech = p().hp - 60;
    const hurt = (lv) => { lay(lv); p().hp = 100; p().invuln = 0; p().state = 'move'; g._damage(p(), g.enemies[0], dir, 20); return 100 - p().hp; };
    res.stone = [hurt({}), hurt({ stone: 2 })];
    lay({ spring: 2 }); res.spring = g.RD.heal - g.baseRD.heal;
    lay({ phoenix: 1 }); p().hp = 5; p().invuln = 0; g._damage(p(), g.enemies[0], dir, 40); res.phoenix = [p().alive, p().hp, g.boons.n('phoenix')];
    p().hp = 5; p().invuln = 0; g._damage(p(), g.enemies[0], dir, 40); res.phoenix2 = p().alive;
    await start(); far.copy(p().pos);
    lay({ swift: 1, focus: 2 }); p()._dodge(0, 1, true); res.swift = p().dodgeCd; lay({}); p()._dodge(0, 1, true); res.swift /= p().dodgeCd; res.run = 1;
    lay({ swift: 2 }); res.run = p().speedScale; lay({ focus: 2 }); p()._skill({ x: 0, y: 0 }); res.focus = p().skillCd / p().skillDef.cd; lay({}); p()._set('move');
    p().burst = 0; g._gain(10); const g0 = p().burst; p().burst = 0; lay({ tide: 2 }); g._gain(10); res.tide = p().burst / g0;
    lay({ counter: 1 }); p().evaded = false; g._evade(p()); res.counter = [hit() / base, hit() / base];
    lay({ thunder: 1 }); { const t = foe(); t.pos.copy(p().pos); t.pos.z += 1.5; p().evaded = false; g._evade(p()); res.thunder = 1000 - t.hp; t.pos.z += 9; const h = t.hp; p().evaded = false; g._evade(p()); res.thunderFar = h - t.hp; }
    const nat = (lv) => { lay(lv); const t = foe(); g._nature(t, dir, { hero: 10, foe: 20, boss: 10 }, { hero: 1, foe: 1 }); p().hp = 100; p().invuln = 0; p()._set('move'); g._nature(p(), dir, { hero: 10, foe: 20, boss: 10 }, { hero: 1, foe: 1 }); return [1000 - t.hp, 100 - p().hp]; };
    res.nature = [nat({}), nat({ borrow: 1 })];
    // the draw
    lay({}); g.boons.last = [];
    const seen = new Set(); let kinds = true, twice = 0, prev = [];
    for (let i = 0; i < 300; i++) { const d = g.boons.draw(); d.forEach((x) => seen.add(x)); kinds &&= new Set(d.map((x) => BOONS[x].kind)).size === 3; twice += d.filter((x) => prev.includes(x)).length; prev = d; }
    res.draw = { seen: seen.size, all: Object.keys(BOONS).length, kinds, twice };
    lay(Object.fromEntries(Object.entries(BOONS).map(([k, b]) => [k, b.max]))); res.full = g.boons.draw().length; res.maxed = p().maxHp;
    g.boons.lv = { ...g.boons.lv, might: 4 }; res.last = g.boons.draw();
    res.words = Object.values(BOONS).every((b) => b.say(1).length > 6 && b.glyph.length === 1 && KINDS[b.kind]);
    await start(); res.fresh = [Object.keys(g.boons.lv).length, p().maxHp, p().hp, p().speedScale, p().coolK, g.RD.dmg, g.boons.rerolls];
    // every mode: beat wave after wave (nobody at the wheel: one is taken at random)
    for (const [mode, waves] of [['story', 4], ['endless', 7], ['voyage', 3]]) {
      await start(mode); const got = [];
      for (let k = 0; k < waves && g.mode === 'play'; k++) {
        const t0 = performance.now(), w = g.wave;
        while (g.mode === 'play' && g.wave === w && performance.now() - t0 < 25000) {
          p().hp = p().maxHp; p().invuln = 1;
          for (const e of g.enemies) if (e.alive && !e.buried) { e.hp = 1; e.invuln = 0; e.shield = null; e.boss && (e.rage = true); g._damage(e, p(), dir, 99, true); }
          for (let i = 0; i < 6; i++) g.step(D, S);
          await tick();
        }
        got.push(Object.values(g.boons.lv).reduce((a, b) => a + b, 0));
      }
      (res.modes ??= {})[mode] = { got, end: g.mode, wave: g.wave };
    }
    return res;
  });
  const near = (a, b, e = 0.03) => Math.abs(a - b) <= e;
  ok('烈刃 x2: a quarter more', near(R.might, 1.24), R.might);
  ok('破軍 x2: finishers 1.6 times', near(R.breaker, 1.6), R.breaker);
  ok('連綿: 9 in a row, 12% more', near(R.streak, 1.12), R.streak);
  ok('獵王 x2: 30% more on an elite, nothing else', near(R.hunter, 1.3) && near(R.hunterElse, 1), [R.hunter, R.hunterElse]);
  ok('餘燼之刃 x2: 48 over three seconds', near(R.ember, 48, 8), R.ember);
  ok('生機 x2: 150', R.vigor === 150, R.vigor);
  ok('飲魂 x2: 10 back for 250', R.leech === 10, R.leech);
  ok('磐石 x2: a fifth less', R.stone[0] === 20 && R.stone[1] === 16, R.stone);
  ok('晨露 x2: 30 more between waves', R.spring === 30, R.spring);
  ok('不滅: up again once, and only once', R.phoenix[0] && R.phoenix[1] === 40 && R.phoenix[2] === 0 && !R.phoenix2, [R.phoenix, R.phoenix2]);
  ok('疾風: the dodge back sooner, a quicker run', near(R.swift, 0.78) && near(R.run, 1.1), [R.swift, R.run]);
  ok('凝神 x2: 71% of the wait', near(R.focus, 0.7056), R.focus);
  ok('湧泉 x2: the meter 1.6 times as fast', near(R.tide, 1.6), R.tide);
  ok('返照: the next blow 1.6 times, the one after as ever', near(R.counter[0], 1.6) && near(R.counter[1], 1), R.counter);
  ok('雷步: 18 near by, nothing far off', R.thunder === 18 && !R.thunderFar, [R.thunder, R.thunderFar]);
  ok('借勢: half as much again to them, half to the hero', R.nature[0].join() === '20,10' && R.nature[1].join() === '30,5', R.nature);
  ok('the draw: all turn up, one of each kind, none twice running', R.draw.seen === R.draw.all && R.draw.kinds && !R.draw.twice, R.draw);
  ok('nothing beyond the limits', R.full === 0 && R.maxed === 200 && R.last.join() === 'might', [R.full, R.maxed, R.last]);
  ok('every one has its words', R.words);
  ok('a new run starts without any', R.fresh.join() === '0,100,100,1,1,1,1', R.fresh);
  ok('story: one after each wave but the last', R.modes.story.got.join() === '1,2,3,3' && R.modes.story.end === 'won', R.modes.story);
  ok('endless: one after every wave', R.modes.endless.got.join() === '1,2,3,4,5,6,7', R.modes.endless);
  ok('expedition: one after every fight', R.modes.voyage.got.join() === '1,2,3', R.modes.voyage);
}

if (part !== 'rules') {
  const shot = async (page, n) => { if (out) await page.screenshot({ path: path.join(out, `${n}.png`) }); };
  // the wave under way is beaten at once; then the card should come by itself
  const beat = (page) => page.evaluate(async () => {
    const g = window.__game, t0 = performance.now(), card = document.getElementById('card'), boon = document.getElementById('boon');
    while ((card.hidden || boon.hidden) && g.mode === 'play' && performance.now() - t0 < 40000) {
      g.player.hp = g.player.maxHp; g.player.invuln = 1;
      for (const e of g.enemies) if (e.alive && !e.buried) { e.hp = 1; e.invuln = 0; e.shield = null; if (e.boss) e.rage = true; g._damage(e, g.player, e.pos.clone().sub(g.player.pos).setY(0).normalize(), 99, true); }
      g.askBoon = true;   // (hurried along between the frames, which are slow without a graphics card)
      for (let i = 0; i < 12 && !g.boons.choice; i++) g.step(1 / 60, { x: 0, y: 0 });
      await new Promise((r) => setTimeout(r, 0));
    }
    document.querySelector('.boon')?.click();   // (at once: this one must not count)
    return !card.hidden && !boon.hidden && !g.running && g.boons.choice?.length === 3;
  });
  const open3 = (page) => page.waitForSelector('.boon-row:not(.wait)', { timeout: 15000 });   // (the moment they may be chosen)
  const on = (page) => page.waitForFunction(() => window.__game.running, null, { timeout: 8000 }).catch(() => {});
  const n = (page) => page.evaluate(() => Object.values(window.__game.boons.lv).reduce((a, b) => a + b, 0));
  if (part === 'page') {
  const desk = await open({}, out ? { width: 1280, height: 720 } : { width: 800, height: 520 });   // (small and quick unless there are pictures to take)
  await desk.click('#go');
  ok('the card opens when the wave is beaten', await beat(desk));
  ok('a click made at once chooses nothing', await n(desk) === 0);
  await open3(desk); await desk.waitForTimeout(500);
  await shot(desk, 'card');
  const first = await desk.evaluate(() => [...window.__game.boons.choice]);
  await desk.keyboard.press('r');
  const second = await desk.evaluate(() => [...window.__game.boons.choice]);
  ok('three others, once', first.every((x) => !second.includes(x)) && await desk.evaluate(() => document.getElementById('reroll').disabled), [first, second]);
  await desk.keyboard.press('Escape'); await desk.keyboard.press('Space');
  ok('Escape and Space choose nothing', await n(desk) === 0 && await desk.evaluate(() => !document.getElementById('card').hidden));
  await open3(desk);
  await desk.locator('.boon').nth(1).click();
  await on(desk);
  ok('the mouse: the middle one, and on it goes', await desk.evaluate((id) => window.__game.boons.n(id) === 1 && window.__game.running && document.getElementById('card').hidden && window.__game.wave === 1, second[1]), second);
  ok('a medal under the bars', await desk.evaluate(() => document.querySelectorAll('#boons .medal').length === 1 && !document.getElementById('boons').hidden));
  ok('the second time', await beat(desk));
  await open3(desk);
  const third = await desk.evaluate(() => [...window.__game.boons.choice]);
  await desk.keyboard.press('3');
  await on(desk);
  ok('the number keys', await desk.evaluate((id) => window.__game.boons.n(id) >= 1 && window.__game.running, third[2]), third);
  await desk.keyboard.press('Escape');
  await desk.evaluate(() => { const g = window.__game; if (g.running) document.getElementById('menuBtn').click(); });
  ok('listed on the pause card', await desk.evaluate(() => document.querySelectorAll('#pauseBoons span.medal').length === 2 && document.getElementById('boon').hidden));
  await shot(desk, 'pause');
  await desk.click('#go');
  // a controller
  ok('the third time', await beat(desk));
  const press = async (i) => { await desk.evaluate((i) => { const b = Array.from({ length: 17 }, (_, k) => ({ pressed: k === i, value: +(k === i) })); window.PADS = [{ index: 0, id: 'Xbox', connected: true, buttons: b, axes: [0, 0, 0, 0] }]; }, i); await desk.waitForTimeout(120); await desk.evaluate(() => { for (const b of window.PADS[0].buttons) { b.pressed = false; b.value = 0; } }); await desk.waitForTimeout(120); };
  await open3(desk);
  await press(0); await press(15);
  const at = await desk.evaluate(() => document.activeElement?.dataset?.id);
  ok('a controller moves along the three', !!at, at);
  await press(0); await on(desk);
  ok('...and takes one', await desk.evaluate((id) => window.__game.boons.n(id) >= 1 && window.__game.running && document.getElementById('card').hidden, at), at);
  ok('the boss is the last: no card after it', !(await beat(desk)) && await desk.evaluate(() => window.__game.mode === 'won'));
  await desk.waitForFunction(() => !document.getElementById('result').hidden, null, { timeout: 15000 });
  ok('listed on the result card', await desk.evaluate(() => document.querySelectorAll('#resultBoons .medal').length >= 2));
  await shot(desk, 'result');
  await desk.click('#choose');
  await desk.waitForTimeout(300);
  ok('gone on the way back', await desk.evaluate(() => document.getElementById('boons').hidden && !Object.keys(window.__game.boons.lv).length && document.getElementById('pauseBoons').hidden));
  } else {
  const phone = await open({ hasTouch: true, isMobile: true }, { width: 390, height: 844 });
  await phone.tap('#go');
  ok('phone: the card opens', await beat(phone));
  await open3(phone); await phone.waitForTimeout(500);
  await shot(phone, 'phone');
  const fits = () => phone.evaluate(() => { const P = document.querySelector('#card > .plate'); return { over: P.scrollWidth - P.clientWidth, right: Math.max(...[...document.querySelectorAll('.boon')].map((e) => e.getBoundingClientRect().right)) - innerWidth, tall: P.scrollHeight - P.clientHeight }; });
  const up = await fits(); ok('phone: nothing sticks out', up.over <= 0 && up.right < 0 && up.tall <= 0, up);
  await phone.setViewportSize({ width: 844, height: 390 }); await phone.waitForTimeout(300);
  await shot(phone, 'phone_side');
  const side = await fits(); ok('on its side too', side.over <= 0 && side.right < 0, side);
  await phone.locator('.boon').nth(0).tap(); await on(phone);
  ok('phone: a finger takes one', await n(phone) === 1 && await phone.evaluate(() => window.__game.running));
  await shot(phone, 'phone_hud');
  }
}

console.log(bad.length || errors.length ? `${bad.length} wrong` : 'all fine', errors.length ? errors : '');
await browser.close();
srv.kill();
process.exit(bad.length || errors.length ? 1 : 0);
