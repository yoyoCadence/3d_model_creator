// The director's shots (js/game/director.js), headless: a boss arrives, is felled, the run is won; the hero's burst; a defeat.
//   THREE_DIR=/tmp/web/node_modules/three node tools/render/film_check.mjs <outdir | ""> <level> [mecha|witch|lord] [hero] [WxH]
//   ... film_check.mjs page [outdir]     the page itself, playing in real time: bars, name, skipping with a click, the setting (run it alone)
// Checked in each: the camera stands in the open, the one it is about is in the picture, nobody is hurt meanwhile, it ends by itself and
// hands back the follow camera and the lens; a button cuts an arrival short; the setting turns them off. Exit 1 otherwise.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const live = process.argv[2] === 'page';
const [out = '', level = 'ember', boss = 'lord', hero = 'rinne', size = out && !live ? '960x540' : '480x270'] = process.argv.slice(live ? 3 : 2);
const [W, H] = size.split('x').map(Number);
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, hasTouch: W < H, isMobile: W < H });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.addInitScript((l) => localStorage.setItem('ember.level', l), level);
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
if (!live) await page.addStyleTag({ content: '#card{display:none!important}' });

const bad = [], say = (ok, what, more = '') => { console.log(`${ok ? 'ok ' : 'BAD'}  ${what} ${more}`); if (!ok) bad.push(what); };
const snap = async (name) => {
  if (!out) return;
  await page.evaluate(() => { const g = __game; g.hud(g); g.render(); });
  await page.waitForTimeout(950);                          // (the name is a CSS animation: it runs on the clock on the wall)
  await page.evaluate(() => __game.render());
  await page.screenshot({ path: path.join(out, `${level}_${name}.png`) });
};

if (live) {
  const is = (f, ms = 40000) => page.waitForFunction(f, null, { timeout: ms }).then(() => true, () => false);
  const seen = (id) => page.evaluate((i) => +getComputedStyle(document.querySelector(i)).opacity, id);
  const shot = (n) => out && page.screenshot({ path: path.join(out, `page_${n}.png`) });
  const toBoss = () => page.evaluate(() => { const g = __game; for (const e of g.enemies) e.a.root.visible = false; g.enemies = []; g.wave = 2; g.nextSpecs = null; g.pending = null; g.run++; g._queueWave(); g.player.maxHp = g.player.hp = 9999; });
  await page.click('#go');
  await is(() => __game.running && __game.player.grounded); await toBoss();
  say(await is(() => document.querySelector('#film').classList.contains('bars')), 'the bars come in for the boss');
  say(await is(() => document.querySelector('#nameCard b')?.textContent === '熔爐巨像'), 'its name is on the screen'); await page.waitForTimeout(900);
  say(await seen('.brand') === 0 && await seen('#boss') === 0, 'the panels are out of the picture'); await shot('name');
  say(await is(() => document.querySelector('#film').classList.contains('skip')), 'how to skip is written there', await page.textContent('#filmSkip'));
  await page.mouse.click(240, 130);
  say(await is(() => !document.querySelector('#film').classList.contains('on'), 6000), 'a click ends it'); await page.waitForTimeout(700);
  say(await seen('.brand') === 1 && await is(() => !document.querySelector('#boss').hidden, 5000), 'the panels are back'); await shot('fight');
  await page.evaluate(() => { const g = __game, f = g.enemies[0], P = g.player; f.invuln = 0; f.hp = 1; g._damage(f, P, f.pos.clone().sub(P.pos).setY(0).normalize(), 60, true); });
  say(await is(() => document.querySelector('#nameCard.fell b')), 'the last blow has its shot'); await shot('fell');
  say(await is(() => document.body.classList.contains('over') && document.querySelector('.banner b')?.textContent === '勝利'), 'the hero, and the banner over it'); await page.waitForTimeout(400); say(await seen('#bannerSlot') === 1, 'the banner is in the picture'); await shot('won');
  say(await is(() => !document.querySelector('#result').hidden && !document.querySelector('#card').hidden), 'then the results'); await shot('result');
  await page.click('#choose');
  say(await is(() => !document.querySelector('#pick').hidden && !document.body.classList.contains('film') && __game.camera.fov === 55), 'back at the start nothing of it is left');
  await page.click('#setBtn'); await page.click('#pFilm button[data-k="off"]'); await shot('setting');
  say(await page.evaluate(() => __game.director.show === 'off' && JSON.parse(localStorage.getItem('ember.prefs')).film === 'off'), 'the setting is remembered');
  await page.click('#pDone'); await page.click('#go'); await is(() => __game.running && __game.player.grounded); await toBoss();
  say(await is(() => document.querySelector('.banner em')), 'off: the name and the hint in the banner, as before'); await is(() => __game.enemies.some((e) => e.boss)); await page.waitForTimeout(1500);
  say(!await page.evaluate(() => __game.director.on || document.body.classList.contains('film')), 'off: no shot');
  say(!errors.length, 'no errors', errors.slice(0, 4).join(' | '));
  console.log(bad.length ? `${bad.length} not right` : 'all fine');
  await browser.close(); srv.kill();
  process.exit(bad.length ? 1 : 0);
}

await page.evaluate(async ([boss, hero]) => {
  const g = window.__game, main = await import(new URL('js/game/main.js', location.href)), THREE = await import('three');
  g.stop(); await g.setCharacter(hero, () => {}); g.diff = 'normal'; g.runMode = 'story'; g.askBoon = false;
  for (const el of document.querySelectorAll('[hidden]')) if (['hud', 'tools', 'keys', 'wave', 'hp', 'burst', 'skill'].includes(el.id)) el.hidden = false;
  window.T = {
    async wave(k) {               // straight to wave k of a fresh run, its opponents loaded
      g.newRun();
      g._bossKind = () => boss;
      g.wave = k - 1; g.nextSpecs = null; g.pending = null; g._queueWave();
      while (!g.pending?.actors) await new Promise((r) => setTimeout(r, 30));
      g.pending.readyAt = 0;
      g.events.length = 0;
    },
    inp: { x: 0, y: 0 },
    log: null,
    // n steps; notes everything about the shot that is on
    run(sec, until, inp) {
      const D = g.director, dt = 1 / 60;
      for (let i = 0; i < sec * 60; i++) {
        const hp = g.player.hp, t0 = g.time;
        g.step(dt, inp?.(i) || { x: 0, y: 0 });
        const L = T.log, S = D.shot;
        if (L) {
          L.t += dt;
          if (S) {
            L.on += dt; L.kind = S.kind; L.still ||= !!S.still;
            L.slow = Math.min(L.slow, (g.time - t0) / dt);
            if (g.player.hp < hp) L.hurt++;
            const e = D.eye;
            if (!S.still && g.level.solidAt(e.x, e.y, e.z, 0.12, false)) L.wall++;
            if (S.seen >= 0 || !S.card) {
              const v = S.f.a.bonePos('chest', 0.55).project(g.camera);
              L.frames++; if (Math.abs(v.x) > 0.8 || Math.abs(v.y) > 0.85 || v.z > 1) L.off++;
              const head = S.f.a.root.position.clone(); head.y += S.f.a.height; head.project(g.camera); L.top = Math.max(L.top, head.y);
            }
            if (S.seen >= 0 && !L.seen) L.seen = S.t;
          }
        }
        if (g.events.length > 200) g.events.length = 0;
        if (until?.()) return true;
      }
      return !until;
    },
    begin() { T.log = { t: 0, on: 0, slow: 1, hurt: 0, wall: 0, off: 0, frames: 0, top: -9, seen: 0, kind: '' }; },
    home() { const v = g.player.a.root.position.clone(); v.y += g.cam.h * 0.5; v.project(g.camera); return { fov: g.camera.fov, w: g.director.w, x: +v.x.toFixed(2), y: +v.y.toFixed(2) }; },
  };
  g.director.force = true;
}, [boss, hero]);

const fair = (L, what) => {
  say(L.wall === 0, `${what}: the camera stands in the open`, `${L.wall} frames in something`);
  say(L.off <= L.frames * 0.08, `${what}: in the picture`, `${L.off} of ${L.frames} frames out of it; head up to ${L.top.toFixed(2)}`);
  say(L.hurt === 0, `${what}: nobody is hurt`);
  if (L.still) console.log('     (nowhere to stand: the name alone)');
};
const rest = (h, what, lens) => say(Math.abs(h.fov - lens) < 0.01 && h.w === 0 && Math.abs(h.x) < 0.35 && Math.abs(h.y) < 0.6, `${what}: the camera is back behind the hero`, JSON.stringify(h));
const LENS = W < H ? 68 : 55;

// ---- the arrival, all of it
await page.evaluate(() => T.wave(3));
await page.evaluate(() => { T.begin(); T.run(3, () => __game.director.on); });
for (const [k, at] of [0.7, 1.6, 2.6].entries()) { await page.evaluate((s) => T.run(9, () => !__game.director.shot || __game.director.shot.t >= s), at); if (await page.evaluate(() => __game.director.on)) await snap(`enter${k}`); }
await page.evaluate(() => T.run(9, () => !__game.director.shot || (__game.director.shot.seen >= 0 && __game.director.shot.t > __game.director.shot.seen + 0.9))); await snap('name');
let L = await page.evaluate(() => { const ended = T.run(12, () => !__game.director.on); const E = __game.enemies[0]; return { ...T.log, ended, boss: E?.a.spec.id }; });
say(L.ended && L.kind === 'enter' && L.on < 8, `arrival of ${L.boss}`, `${L.on.toFixed(1)} s, the name at ${L.seen.toFixed(1)} s`);
fair(L, 'arrival');
let h = await page.evaluate(() => { T.run(0.25); const mid = T.home(); T.run(0.7); return { mid, end: T.home() }; });
rest(h.end, 'arrival', LENS);
await snap('after');
const acts = await page.evaluate(() => T.run(8, () => { const f = __game.enemies[0]; return f.state !== 'move' && f.state !== 'land'; }));
say(acts, 'the boss sets to work after it');

// ---- cut short
await page.evaluate(() => T.wave(3));
const cut = await page.evaluate(() => { T.begin(); T.run(3, () => __game.director.on); T.run(0.4, null, () => ({ x: 0, y: 0, attack: true })); const early = __game.director.on; T.run(0.6, null, () => ({ x: 0, y: 0, attack: true })); const off = !__game.director.on; T.run(0.8); return { early, off, h: T.home() }; });
say(cut.early && cut.off, 'a button cuts it short, but not at once');
rest(cut.h, 'cut short', LENS);

// ---- the last blow
await page.evaluate(() => {
  const g = __game; T.run(9, () => { const f = g.enemies[0]; return f.grounded && f.state === 'move' && !f.buried; });
  const f = g.enemies[0], P = g.player; P.hp = P.maxHp = 1e4;
  const a = Math.atan2(P.pos.x - f.pos.x, P.pos.z - f.pos.z), r = f.a.radius + 1.4;
  for (let k = 0; k < 24; k++) { const b = a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.26, x = f.pos.x + Math.sin(b) * r, z = f.pos.z + Math.cos(b) * r; if (g.level.isDry(x, z, 0.6)) { P.spawn(x, 0, z, b + Math.PI); break; } }
  g.cam.snap(P); T.run(0.1); f.hp = 1; T.begin();
  const v = f.pos.clone().sub(P.pos).setY(0).normalize(); g._damage(f, P, v, 40, true); g.step(1 / 60, { x: 0, y: 0 });
});
for (const [k, at] of [0.35, 0.9, 1.9].entries()) { await page.evaluate((s) => T.run(4, () => !__game.director.shot || __game.director.shot.t >= s), at); await snap(`fell${k}`); }
L = await page.evaluate(() => { const ended = T.run(6, () => __game.director.shot?.kind !== 'fell'); return { ...T.log, ended }; });
say(L.ended && L.kind === 'fell' && L.slow < 0.2, 'the last blow in slow motion', `${L.on.toFixed(1)} s, as slow as ${L.slow.toFixed(2)}`);
fair(L, 'last blow');

// ---- the run is won
const won = await page.evaluate(() => { T.begin(); const over = T.run(8, () => __game.mode === 'won'); T.run(1.2); return { over, kind: __game.director.shot?.kind }; });
say(won.over && won.kind === 'won', 'won: the hero from the front');
await snap('won0');
L = await page.evaluate(() => { T.run(4); return T.log; });
fair(L, 'won'); await snap('won1');
h = await page.evaluate(() => { __game.reset(); T.run(0.1); return T.home(); });
rest(h, 'back to the start', LENS);

// ---- the burst, among a wave; the last of the wave; a defeat
await page.evaluate(() => T.wave(0));
await page.evaluate(() => { T.begin(); const g = __game; T.run(6, () => g.enemies.length && g.enemies.every((e) => e.state === 'move')); g.player.burst = 100; T.run(0.5, () => g.director.on, (i) => ({ x: 0, y: 0, ult: i === 0 })); T.run(0.4); });
await snap('burst');
L = await page.evaluate(() => { const ended = T.run(3, () => !__game.director.on); return { ...T.log, ended }; });
say(L.ended && L.kind === 'burst' && L.on < 1, 'the burst: a glance at the face', `${L.on.toFixed(2)} s`);
fair(L, 'burst');
const last = await page.evaluate(() => {
  const g = __game; T.run(3, () => g.player.grounded && g.player.state === 'move'); T.run(0.5);
  for (const e of g.enemies) { e.hp = 1; e.elite = null; }
  const slow = []; for (const e of [...g.enemies]) { if (e.alive) g._damage(e, g.player, e.pos.clone().sub(g.player.pos).setY(0).normalize(), 40, false); slow.push(!!g.director.drag); }
  T.run(1.2); return { slow, over: !g.director.drag, on: g.director.on };
});
say(last.slow.at(-1) && !last.slow.slice(0, -1).some(Boolean) && last.over && !last.on, 'the last of a wave: a breath of slow motion', JSON.stringify(last.slow));
await page.evaluate(() => T.wave(0));
const lost = await page.evaluate(() => { const g = __game; T.begin(); T.run(6, () => g.enemies.length && g.enemies[0].state === 'move'); g.player.hp = 1; g._damage(g.player, g.enemies[0], g.player.forward?.() || g.player.pos.clone().set(0, 0, 1), 50, true); const over = T.run(8, () => g.mode === 'lost'); T.run(1.5); return { over, kind: g.director.shot?.kind, ...T.log }; });
say(lost.over && lost.kind === 'lost', 'a defeat: seen from above');
fair({ ...lost, hurt: 0 }, 'defeat');
await snap('lost');

// ---- the setting
const set = await page.evaluate(async () => {
  const g = __game, seen = {};
  for (const show of ['boss', 'off']) {
    g.director.show = show; await T.wave(0); T.run(6, () => g.enemies.length && g.enemies.every((e) => e.state === 'move'));
    g.player.burst = 100; let on = false; T.run(1, () => { on ||= g.director.on; return false; }, (i) => ({ x: 0, y: 0, ult: i === 0 }));
    await T.wave(3); let b = false; T.run(3, () => { b ||= g.director.on; return false; }); seen[show] = [on, b];
  }
  g.director.show = 'all'; g.director.force = false; await T.wave(3); let b = false; T.run(3, () => { b ||= g.director.on; return false; }); seen.stepped = b;
  return seen;
});
say(!set.boss[0] && set.boss[1] && !set.off[0] && !set.off[1] && !set.stepped, 'the setting is obeyed', JSON.stringify(set));

say(!errors.length, 'no errors', errors.slice(0, 4).join(' | '));
console.log(bad.length ? `${bad.length} not right` : 'all fine');
await browser.close(); srv.kill();
process.exit(bad.length ? 1 : 0);
