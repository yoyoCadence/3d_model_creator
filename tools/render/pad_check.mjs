// A game controller (a pretend one) from the first card to the fight and back, and locking on to an opponent with every input there is.
// Exit 1 with a list of what went wrong. THREE_DIR=/tmp/web/node_modules/three node tools/render/pad_check.mjs [picture folder]
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname), OUT = process.argv[2];
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const bad = [], done = [];
const ok = (name, yes, more = '') => { (yes ? done : bad).push(name + (yes ? '' : `: ${JSON.stringify(more)}`)); };
const open = async (opts = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 420 }, ...opts }), page = await ctx.newPage();
  page.on('pageerror', (e) => bad.push(`exception: ${e.message}`));
  await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
    path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.addInitScript(() => {
    if (!localStorage.getItem('ember.prefs')) { localStorage.setItem('ember.prefs', '{"quality":"low"}'); localStorage.setItem('ember.char', 'sora'); }
    const P = { id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)', index: 0, connected: false, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), vibrationActuator: { playEffect: (...a) => { (window.__rumbles ||= []).push(a); return Promise.resolve(); } } };
    window.__pad = P;
    window.__press = (i, on) => { P.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
    navigator.getGamepads = () => (P.connected ? [null, P] : [null, null]);
  });
  await page.goto(`${url}game.html`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  return page;
};
const ask = (page, f, a) => page.evaluate(f, a);
const idle = (page) => page.waitForFunction(() => !document.getElementById('go').disabled, null, { timeout: 40000 });
const frames = (page, n = 3) => ask(page, (k) => new Promise((r) => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
const press = async (page, i) => { await ask(page, (b) => window.__press(b, true), i); await frames(page); await ask(page, (b) => window.__press(b, false), i); await frames(page); };
const B = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, start: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 };

async function pad() {
  const page = await open(), at = () => ask(page, () => { const e = document.activeElement; return e.id || e.dataset.id || e.dataset.k || e.tagName; });
  await ask(page, () => { window.__pad.connected = true; });
  await frames(page);
  ok('starts on 開始戰鬥', (await at()) === 'go', await at());
  await press(page, B.up);
  ok('up: to the row above', ['easy', 'normal', 'hard', 'story', 'endless', 'ember', 'frost', 'magma', 'sky', 'deep'].includes(await at()), await at());
  for (let i = 0; i < 9 && (await at()) !== 'firstGo'; i++) await press(page, B.up);
  ok('the top of it, for somebody new: the training ground', (await at()) === 'firstGo', await at());
  await press(page, B.down);
  ok('up again: among the characters', await ask(page, () => document.activeElement.classList.contains('pick')), await at());
  const c0 = await at(); await press(page, B.right); const c1 = await at();
  ok('right: the next character', c1 !== c0 && await ask(page, () => document.activeElement.classList.contains('pick')), [c0, c1]);
  ok('the focus shows', await ask(page, () => getComputedStyle(document.activeElement).outlineStyle) === 'solid');
  await press(page, B.a); await idle(page);
  ok('the lowest button chooses it', (await ask(page, () => window.__game.spec.id)) === c1, [c1, await ask(page, () => window.__game.spec.id)]);
  // the settings and back
  for (let i = 0; i < 9 && (await at()) !== 'setBtn'; i++) await press(page, i < 5 ? B.down : B.right);
  ok('down and right: to 設定', (await at()) === 'setBtn', await at());
  await press(page, B.a);
  const v0 = await page.inputValue('#pSens'); await press(page, B.right);
  ok('right moves a slider', (await at()) === 'pSens' && +(await page.inputValue('#pSens')) > +v0, [await at(), v0]);
  ok('a switch for the motors', await page.isVisible('#pRum'));
  await press(page, B.b);
  ok('the right-hand button goes back', await page.isVisible('#pick') && !(await page.isVisible('#settings')));
  // the bestiary: into it, on to a move, the right stick turns the beast, and back
  await page.setViewportSize({ width: 1000, height: 560 });
  await press(page, B.left);
  ok('left: to 圖鑑', (await at()) === 'codexBtn', await at());
  await press(page, B.a);
  await page.waitForFunction(() => window.__codex.f && !window.__codex.loading, null, { timeout: 30000 }).catch(() => {});
  ok('the bestiary opens', await page.isVisible('#cxList') && await ask(page, () => !!window.__codex.f));
  await press(page, B.right); const m0 = await ask(page, () => !!document.activeElement.closest('#cxInfo'));
  const w0 = await ask(page, () => window.__codex.yaw);
  await ask(page, () => { window.__pad.axes[2] = 1; }); await frames(page, 6); await ask(page, () => { window.__pad.axes[2] = 0; });
  ok('right: to its moves; the right stick turns it', m0 && Math.abs(await ask(page, () => window.__codex.yaw) - w0) > 0.05, [m0, w0, await ask(page, () => [window.__codex.yaw, document.activeElement.textContent])]);
  await press(page, B.b); await page.waitForFunction(() => !window.__codex.on && !document.getElementById('go').disabled, null, { timeout: 20000 }).catch(() => {});
  ok('the right-hand button closes it', await page.isVisible('#pick') && !(await page.isVisible('#codex')) && (await at()) === 'codexBtn', await at());
  await page.setViewportSize({ width: 640, height: 420 });
  // start; the button held over from the card does nothing in the game
  await ask(page, () => { document.getElementById('go').focus(); window.__press(0, true); });
  await page.waitForFunction(() => window.__game.running, null, { timeout: 5000 }).catch(() => {});
  await frames(page, 6);
  ok('starts, without a jump', await ask(page, () => window.__game.running && window.__game.player.grounded && window.__game.player.state !== 'air'));
  await ask(page, () => window.__press(0, false));
  ok('names its buttons', await ask(page, () => document.getElementById('keys').textContent.includes('LB') && document.getElementById('skillText').textContent.endsWith(' Y')), await ask(page, () => document.getElementById('skillText').textContent));
  const walk = await ask(page, async () => {
    const g = window.__game, P = window.__pad, wait = (s) => new Promise((r) => { const t = g.time + s, f = () => (g.time >= t ? r() : requestAnimationFrame(f)); f(); });
    const a = g.player.pos.clone(), y0 = g.cam.yaw, fx = -Math.sin(y0), fz = -Math.cos(y0);
    P.axes[1] = -1; await wait(0.8); P.axes[1] = 0.1;
    const d = g.player.pos.clone().sub(a), on = d.x * fx + d.z * fz;
    await wait(0.6); const b = g.player.pos.clone(); await wait(0.3); const drift = g.player.pos.distanceTo(b);
    P.axes[1] = 0; P.axes[2] = 1; const y1 = g.cam.yaw; await wait(0.4); P.axes[2] = 0; const turned = y1 - g.cam.yaw;
    window.__press(2, true); await wait(0.15); const st = g.player.state; for (let i = 0; i < 33 && !g.player.charged; i++) await wait(0.05);   // (held until it glows, as one does)
    const st2 = g.player.state; window.__press(2, false); let st3; for (let i = 0; i < 12 && st3 !== 'charged'; i++) { await wait(0.05); st3 = g.player.atk?.kind; }
    return { on, drift, turned, st, st2, st3 };
  });
  ok('left stick: runs away from the camera', walk.on > 1.5, walk);
  ok('a worn stick does not creep', walk.drift < 0.02, walk);
  ok('right stick: the camera turns', walk.turned > 0.5, walk);
  ok('attack, held: charged', walk.st === 'attack' && walk.st2 === 'windup' && walk.st3 === 'charged', walk);
  await press(page, B.start);
  ok('start pauses', await ask(page, () => !window.__game.running && !document.getElementById('card').hidden));
  await press(page, B.b);
  ok('back goes on', await ask(page, () => window.__game.running));
  await ask(page, () => { window.__game.hurtTest = 1; window.__game.events.push({ type: 'hurt', dmg: 1, at: window.__game.player.pos.clone() }); });
  await frames(page);
  ok('a blow shakes it', await ask(page, () => (window.__rumbles || []).length > 0));
  await ask(page, () => { window.__pad.connected = false; });
  await frames(page, 5);
  ok('unplugged: pauses, the keyboard is named again', await ask(page, () => !window.__game.running && document.getElementById('keys').textContent.includes('Shift')));
  await page.context().close();
}

// locking on, stepped by hand: two opponents that only stand there
const stand = async (page) => ask(page, async () => {
  const g = window.__game;
  g.stop(); g.newRun(); g.step(1 / 60, { x: 0, y: 0 });
  for (const t = performance.now(); g.enemies.length < 2 && performance.now() - t < 40000;) { g.step(1 / 60, { x: 0, y: 0 }); await new Promise((r) => setTimeout(r, 12)); }
  for (let i = 0; i < 90; i++) g.step(1 / 60, { x: 0, y: 0 });
  g.player.hp = g.player.maxHp = 9999;
  for (const e of g.enemies) { e.brain.think = () => ({ x: 0, y: 0 }); e.maxHp = e.hp = 500; }
  window.__run = (s, inp = {}) => { for (let i = 0; i < s * 60; i++) g.step(1 / 60, { x: 0, y: 0, ...(typeof inp === 'function' ? inp(i) : i ? { ...inp, lock: false, flick: 0, attack: false } : inp) }); };
  window.__off = (e) => { const v = e.pos.clone().sub(g.camera.position), a = Math.atan2(v.x, v.z) - (g.cam.yaw + Math.PI); return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
  return g.enemies.length;
});

async function lock() {
  const page = await open();
  await page.click('#go'); await stand(page);
  const r = await ask(page, () => {
    const g = window.__game, p = g.player, S = {}, [A, C] = g.enemies, X = p.pos;
    A.pos.set(X.x - 3, A.pos.y, X.z - 7); C.pos.set(X.x + 4, C.pos.y, X.z - 8);
    g.cam.yaw = 0.35; window.__run(0.1);
    const first = g._pick();
    window.__run(1.2, { lock: true }); S.on = !!g.lock && g.lock === first; S.ahead = window.__off(g.lock);
    window.__run(1.5, { x: 1, y: 0 }); S.strafe = window.__off(g.lock); S.round = p.pos.clone().sub(X).length() > 0;
    const was = g.lock, side = was === A ? 1 : -1;
    window.__run(0.1, { flick: side }); S.next = g.lock !== was; window.__run(0.4); window.__run(0.8, { flick: -side }); S.back = g.lock === was;
    // struck with the stick pushed away from it: the blow still goes to it
    p.pos.set(was.pos.x, p.pos.y, was.pos.z + 2.2); window.__run(0.5);
    const hp = was.hp; window.__run(1.2, (i) => ({ x: 0, y: i < 1 ? -1 : 0, attack: i === 0 })); S.hit = was.hp < hp; S.facing = p.a.move?.name;
    was.hp = 0; g._kill(was, was.pos.clone().sub(p.pos).normalize(), was.pos.clone()); window.__run(1.2); S.passes = g.lock && g.lock !== was && g.lock.alive;
    const y = p.pos.clone(); g.lock.pos.set(p.pos.x + 60, p.pos.y, p.pos.z); window.__run(0.2); S.lose = g.lock === null && g.cam.focus === null;
    for (const e of g.enemies) e.pos.set(p.pos.x + 60, p.pos.y, p.pos.z + 60);
    g.cam.yaw = p.yaw; window.__run(1, { lock: true }); const d = g.cam.yaw - p.yaw - Math.PI; S.behind = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    return S;
  });
  ok('locks on to the one in view', r.on, r); ok('and brings it to the middle', r.ahead < 0.12, r); ok('strafing keeps it there', r.strafe < 0.25, r);
  ok('a flick: the next one that side, and back', r.next && r.back, r); ok('blows go to it', r.hit, r);
  ok('on to the next when it falls', r.passes, r); ok('lets go when far away', r.lose, r); ok('nobody there: the camera goes round behind', r.behind < 0.1, r);
  // the F key and the middle button, in the running game
  await stand(page);
  await ask(page, () => { const g = window.__game, p = g.player; g.enemies.forEach((e, i) => e.pos.set(p.pos.x + i * 3 - 1.5, e.pos.y, p.pos.z - 6)); g.cam.yaw = 0; g.start(); });
  await page.keyboard.press('KeyF'); await frames(page, 4);
  ok('F locks on', await ask(page, () => !!window.__game.lock));
  await frames(page, 25);
  ok('the corners show', await ask(page, () => !document.getElementById('lock').hidden));
  if (OUT) { await page.setViewportSize({ width: 1280, height: 720 }); await frames(page, 3); await page.screenshot({ path: `${OUT}/lock.png` }); }
  await page.mouse.click(400, 60, { button: 'middle' }); await frames(page, 4);
  ok('the middle button lets go', await ask(page, () => !window.__game.lock));
  await page.context().close();
}

async function phone() {
  const page = await open({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true });
  await page.tap('#go'); await stand(page);
  const at = await ask(page, () => {
    const g = window.__game, p = g.player; g.enemies.forEach((e, i) => e.pos.set(p.pos.x + i * 5 - 1, e.pos.y, p.pos.z - 7)); g.cam.yaw = 0;
    for (let i = 0; i < 30; i++) g.step(1 / 60, { x: 0, y: 0 });
    g.render(); g.start();
    const e = g.enemies[1], v = g.camera.position.clone().set(e.pos.x, e.a.root.position.y + e.a.height * 0.5, e.pos.z).project(g.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  });
  await page.touchscreen.tap(at.x, at.y); await frames(page, 5);
  ok('a tap on an opponent locks on to it', await ask(page, () => window.__game.lock === window.__game.enemies[1]), at);
  if (OUT) { await frames(page, 10); await page.screenshot({ path: `${OUT}/phone.png` }); }
  await page.tap('#padLock'); await frames(page, 5);
  ok('the button lets go', await ask(page, () => !window.__game.lock));
  const over = await ask(page, () => { const box = (q) => document.querySelector(q).getBoundingClientRect(), L = box('#padLock');
    return ['#padDodge', '#padRun', '#padJump', '#padHit'].filter((q) => { const b = box(q); return b.left < L.right && b.right > L.left && b.top < L.bottom && b.bottom > L.top; }); });
  ok('the button covers no other', !over.length, over);
  await page.context().close();
}

await Promise.all([pad, lock, phone].map((f) => f().catch((e) => bad.push(`${f.name}: ${e.message.split('\n')[0]}`))));
await browser.close();
srv.kill();
console.log(`${done.length} ok`);
for (const b of bad) console.log(`BAD ${b.slice(0, 500)}`);
process.exit(bad.length ? 1 : 0);
