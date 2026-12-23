// Headless check of the three-strike chain and the heavy blows inside the real game: every strike plays its own clip, lands, and is
// chained without falling back to rest in between; charged and plunge use the third, the dash strike the second.
//   THREE_DIR=.../node_modules/three node tools/render/combo_check.mjs <outdir> <id> [<id> ...]
// Pictures: <outdir>/<id>.png - the three strikes a moment before their blow lands, the charged wind-up, the plunge. Exit code 1 if a strike is missing or misses.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const [out, ...ids] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((res) => srv.stdout.on('data', (d) => res(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 560), height: +(process.env.H || 420) } });
let bad = 0;
page.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', e.message); });
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.addInitScript((id) => { try { localStorage.setItem('ember.char', JSON.stringify(id)); } catch { /* private window */ } }, ids[0]);
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
await page.addStyleTag({ content: 'body *{visibility:hidden!important} canvas{visibility:visible!important}' });

for (const id of ids) {
  await page.evaluate(async (c) => {
    const g = window.__game;
    g.paused = true; g.reset(); await g.setCharacter(c, () => {}); g.reset(); g.newRun();
    for (let i = 0; i < 900 && !g.enemies.length; i++) { g.step(1 / 60, { x: 0, y: 0 }); if (i % 30 === 0) await new Promise((r) => setTimeout(r, 20)); }
    const p = g.player, V = p.pos.constructor;
    // one opponent stands and takes it; the camera looks from the side
    window.__setup = (gap = p.ranged ? 4 : 1.25) => {
      const dir = new V(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      p.hp = p.maxHp; p.dodgeCd = 0;
      for (const [i, x] of g.enemies.entries()) {
        x.brain.think = () => ({ x: 0, y: 0 }); x.invuln = 0; x.hp = x.maxHp = 9999; x.armor = true;
        x.pos.copy(p.pos).addScaledVector(dir, i ? 14 + i : gap);
      }
    };
    window.__side = (a = 1.0, d = 1.0) => {
      const c = g.camera, h = p.a.height, y = p.yaw + a, at = p.pos.clone(); at.y += h * 0.55;
      c.position.set(at.x + Math.sin(y) * h * 1.9 * d, at.y + h * 0.35, at.z + Math.cos(y) * h * 1.9 * d); c.lookAt(at.x + Math.sin(p.yaw) * h * 0.3, at.y, at.z + Math.cos(p.yaw) * h * 0.3); c.updateMatrixWorld();
    };
    window.__hp = () => g.enemies.reduce((s, x) => s + x.hp, 0);
  }, id);
  const pics = [];
  const shot = async (a) => { await page.evaluate((a) => { window.__side(a); window.__game.render(); }, a); pics.push(await page.screenshot()); };
  await page.evaluate(() => { window.__setup(); for (let i = 0; i < 70; i++) window.__game.step(1 / 60, { x: 0, y: 0 }); });
  const strike = (inp, until) => page.evaluate(({ inp, until }) => {   // press, then run to a moment of the strike
    const g = window.__game, p = g.player, hp = window.__hp();
    let n = 0, best = 0;
    const old = p.atk;
    for (; n < 240; n++) {
      g.step(1 / 60, { x: 0, y: 0, ...(n === 0 ? inp : inp.hold ? { hold: true } : {}) });
      const S = p.a.anim.shot, t = p.a.trail;
      if (t?.mesh.visible) best = Math.max(best, Math.max(...t.at.map((s) => s.k)));
      if (until === 'windup' ? p.state === 'windup' && p.stateT > 0.5 : until === 'plunge' ? p.plunging
        : p.atk !== old && p.state === 'attack' && S && S.t >= p.atk.hitT - 0.02) break;
    }
    return { clip: p.a.anim.shot?.name, chain: p.chain, kind: p.atk?.kind ?? null, n, trail: +best.toFixed(2), hp };
  }, { inp, until });
  const finish = (hp, full) => page.evaluate(({ hp, full }) => {       // let the blow land and run on to where the next can start
    const g = window.__game, p = g.player;
    let most = 0;
    for (let i = 0; i < 150; i++) {
      g.step(1 / 60, { x: 0, y: 0 });
      const t = p.a.trail;
      if (t?.mesh.visible) most = Math.max(most, Math.max(...t.at.map((s) => s.k)));
      if (!full && p.free && i > 4) break;
      if (full && p.state === 'move' && i > 40) break;
    }
    return { dmg: Math.round(hp - window.__hp()), trail: +most.toFixed(2) };
  }, { hp, full });
  const names = await page.evaluate(() => window.__game.player.a.strikes.map((c) => c.name));
  const rows = [];
  for (let k = 0; k < 3; k++) {
    const a = await strike({ attack: true });
    await shot(1.0);
    rows.push({ ...a, ...(await finish(a.hp, k === 2)), want: names[k] });
  }
  await page.evaluate(() => window.__setup());
  let a = await strike({ hold: true, attack: true }, 'windup');
  await shot(1.0);
  const hp0 = a.hp;
  const wind = a.clip;
  a = await page.evaluate(() => { const g = window.__game, p = g.player; for (let i = 0; i < 40; i++) g.step(1 / 60, { x: 0, y: 0, hold: true }); g.step(1 / 60, { x: 0, y: 0 }); return { clip: p.a.anim.shot?.name, kind: p.atk?.kind ?? null }; });
  rows.push({ ...a, wind, ...(await finish(hp0, true)), want: names[2] });
  await page.evaluate(() => { window.__setup(1.25); const g = window.__game; for (let i = 0; i < 20; i++) g.step(1 / 60, { x: 0, y: 0, jump: i === 0 }); });
  a = await strike({ attack: true }, 'plunge');
  await shot(1.0);
  rows.push({ clip: a.clip, kind: 'plunge', ...(await finish(a.hp, true)), want: names[2] });
  await page.evaluate(() => { window.__setup(); const g = window.__game, p = g.player; for (let i = 0; i < 60; i++) { g.step(1 / 60, { x: 0, y: 0, dodge: i === 0 }); if (i > 5 && p.state === 'move') break; } window.__setup(); });
  a = await strike({ attack: true });
  rows.push({ clip: a.clip, kind: a.kind, ...(await finish(a.hp, true)), want: names[1] });
  // (a shot may still be in the air when the next strike starts: the chain is judged as a whole)
  const miss = rows.filter((x, i) => x.clip !== x.want || (i > 2 && !(x.dmg > 0)));
  if (rows[0].dmg + rows[1].dmg + rows[2].dmg < 100) miss.push('chain');
  if (miss.length || new Set(names).size < 3) bad++;
  console.log(id, miss.length ? 'BAD' : 'ok', rows.map((x) => `${x.kind || x.chain}:${x.clip} ${x.dmg}${x.trail ? ` ~${x.trail}` : ''}`).join('  '));
  fs.writeFileSync(`${out}/${id}.json`, JSON.stringify(rows));
  for (const [i, b] of pics.entries()) fs.writeFileSync(`${out}/${id}_${i}.png`, b);
}
await browser.close(); srv.kill();
process.exit(bad ? 1 : 0);
