// The bestiary, page by page: every move of every monster is shown and comes to an end, nobody is hurt, the camera sees the beast, and closing it
// gives the game back as it was. Exit 1 with a list of what went wrong. Side by side, some pages each:
//   THREE_DIR=/tmp/web/node_modules/three node tools/render/codex_check.mjs golem,mecha [picture folder] [1280x720]
//   ... codex_check.mjs ui       the buttons: opened, a page chosen while another is loading, Escape, a run afterwards, the count of the felled
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname), [what = 'ui', out = '', size = ''] = process.argv.slice(2);
const [width, height] = (size || (out ? '1280x720' : '480x300')).split('x').map(Number);
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width, height } }), bad = [];
page.on('pageerror', (e) => bad.push(['exception', e.message]));
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
const home = { golem: 'ember', mecha: 'ember', colossus: 'ember', reaper: 'frost', witch: 'frost', stag: 'frost', imp: 'magma', dragon: 'magma', fox: 'sky', tenko: 'sky', golem_elite: 'ember', reaper_elite: 'frost', imp_elite: 'magma', fox_elite: 'sky', kraken: 'deep', crab: 'deep', crab_elite: 'deep' };
await page.addInitScript((l) => { if (!localStorage.getItem('ember.char')) { localStorage.setItem('ember.char', 'rinne'); localStorage.setItem('ember.level', l); localStorage.setItem('ember.prefs', '{"quality":"low"}'); } }, home[what.split(',')[0]] || 'ember');
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true && !document.getElementById('go').disabled, null, { timeout: 120000 });
const ask = (f, a) => page.evaluate(f, a);

if (what === 'ui') {
  const ok = (name, yes, more = '') => { console.log(`${yes ? 'ok  ' : 'BAD '} ${name}`); if (!yes) bad.push([name, more]); };
  const settled = () => page.waitForFunction(() => window.__codex.entry && !window.__codex.loading, null, { timeout: 60000 });
  await page.click('#codexBtn'); await settled();
  ok('it opens at the first page', await ask(() => !document.getElementById('codex').hidden && document.getElementById('cxName').textContent === '燼石衛' && window.__game.enemies.length === 1));
  // three pages in a row faster than their scenes load
  await ask(() => { for (const k of ['stag', 'dragon', 'reaper']) document.querySelector(`#cxList [data-key=${k}]`).click(); }); await settled();
  await page.waitForFunction(() => window.__codex.entry?.key === 'reaper', null, { timeout: 60000 }).catch(() => {});
  ok('the last one asked for is the one shown', await ask(() => window.__codex.entry.key === 'reaper' && window.__game.levelId === 'frost' && window.__game.enemies.length === 1 && !document.getElementById('veil').classList.contains('on')), await ask(() => [window.__codex.entry?.key, window.__game.levelId]));
  await page.click('#cxMoves button:nth-child(2)'); await page.waitForFunction(() => window.__codex.act?.i === 1, null, { timeout: 10000 }).catch(() => {});
  ok('a move is shown and its way out written', await ask(() => document.getElementById('cxTip').textContent.includes('圈')), await ask(() => document.getElementById('cxTip').textContent));
  const yaw = await ask(() => window.__codex.yaw);
  const box = await page.locator('#cxStage').boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 3 }); await page.mouse.up();
  ok('it turns with the mouse', Math.abs(await ask(() => window.__codex.yaw) - yaw) > 0.2);
  // closed while another scene is on its way
  await ask(() => document.querySelector('#cxList [data-key=imp]').click()); await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('go').disabled && !document.getElementById('pick').hidden, null, { timeout: 60000 });
  const back = await ask(() => { const g = window.__game; return { level: g.levelId, mode: g.mode, foes: g.enemies.length, view: !!g.camera.view?.enabled, near: g.camera.near, veil: document.getElementById('veil').classList.contains('on'), brand: document.body.classList.contains('codexing'), felled: localStorage.getItem('ember.felled') }; });
  ok('Escape gives the select screen back', back.level === 'ember' && back.mode === 'idle' && !back.foes && !back.view && back.near === 0.1 && !back.veil && !back.brand && !back.felled, back);
  await page.click('#go'); await page.waitForFunction(() => window.__game.running && window.__game.mode === 'play', null, { timeout: 10000 }).catch(() => {});
  ok('a run begins as ever', await ask(() => window.__game.running && window.__game.wave === 0));
  // one felled in a real fight is written down
  await ask(async () => {
    const g = window.__game, D = 1 / 60, S = { x: 0, y: 0 }; g.stop(); let t = 0;
    while (!g.enemies.some((e) => e.a.spec.monster) && t++ < 4000) { g.step(D, S); g.player.hp = 100; if (t % 30 === 0) await new Promise((r) => setTimeout(r, 0)); if (g.enemies.length && !g.enemies.some((e) => e.a.spec.monster)) for (const e of g.enemies) if (e.alive) { e.hp = 0; g._kill(e, g.player.pos.clone().set(0, 0, 1), e.pos); } }
    const M = g.enemies.find((e) => e.a.spec.monster); if (M) { M.hp = 0; g._kill(M, g.player.pos.clone().set(0, 0, 1), M.pos); g.hud(g); }
  });
  ok('the felled are counted', JSON.parse(await ask(() => localStorage.getItem('ember.felled')) || '{}').golem === 1, await ask(() => localStorage.getItem('ember.felled')));
} else {
  await ask(() => { window.__codex.held = true; document.getElementById('codexBtn').click(); });
  if (out) fs.mkdirSync(out, { recursive: true });
  for (const key of what.split(',')) {
    await ask((k) => document.querySelector(`#cxList [data-key=${k}]`).click(), key);
    await page.waitForFunction((k) => window.__codex.entry?.key === k && !window.__codex.loading && window.__codex.f, key, { timeout: 60000 });
    const n = await ask(() => window.__codex.entry.moves.length), report = [];
    for (let i = 0; i < n; i++) for (const rage of await ask((k) => (window.__codex.entry.boss && !['enter', 'fall'].includes(window.__codex.entry.moves[k][0]) ? [false, true] : [false]), i)) {
      if (out && rage) continue;
      await ask(async ([k, r]) => { window.__codex.setRage(r); await window.__codex.play(k); }, [i, rage]);
      const r = { move: await ask((k) => window.__codex.entry.moves[k][1], i) + (rage ? ' (enraged)' : ''), t: 0, seen: 0, off: 0 };
      for (let shot = 0; ; shot++) {
        const s = await ask(async (sec) => {
          const X = window.__codex, g = window.__game, res = { seen: 0, off: 0 };
          for (let t = 0; t < sec && X.act; t += 1 / 30) {
            if (X.f && (X.f.state !== 'move' || g.fx.items.some((m) => m.kind === 'mark' || m.kind === 'area') || g.zones.length)) res.seen++;
            X.game.render = () => {}; X.frame(1 / 30); delete X.game.render;
            const f = X.f; if (f && X.act) { const v = f.pos.clone().setY(f.pos.y + f.a.height * 0.5).project(g.camera); if (!(Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.25) && f.state !== 'fly' && f.a.root.visible) res.off++; if (![...g.camera.position.toArray()].every(Number.isFinite)) res.nan = true; }
            if (g.player.hp < g.player.maxHp || !g.player.alive) res.hurt = true;
          }
          g.render(); res.going = !!X.act; return res;
        }, out ? [0.55, 0.45, 0.45, 0.5, 0.7, 0.9, 1.2][shot] ?? 2 : 4);
        r.t += out ? [0.55, 0.45, 0.45, 0.5, 0.7, 0.9, 1.2][shot] ?? 2 : 4; r.seen += s.seen; r.off += s.off;
        if (s.nan) bad.push([key, r.move, 'camera lost']); if (s.hurt) bad.push([key, r.move, 'the hero was hurt']);
        if (out && shot < 5) await page.screenshot({ path: `${out}/${key}_${i}_${shot}.png`, timeout: 60000 });
        if (!s.going) break;
        if (r.t > 20) { bad.push([key, r.move, 'does not end']); break; }
      }
      if (!r.seen) bad.push([key, r.move, 'nothing to be seen']);
      if (r.off > 25) bad.push([key, r.move, `out of the picture for ${r.off} frames`]);
      report.push(`${r.move} ${r.seen}/${r.off}`);
      await page.waitForFunction(() => window.__codex.f, null, { timeout: 20000 });
    }
    console.log(key, report.join(' · '));
  }
}
if (bad.length) console.log('BAD', JSON.stringify(bad));
await browser.close(); srv.kill();
process.exit(bad.length ? 1 : 0);
