// The bosses' specials, one at a time, headless: each must hit a hero who just stands there and miss one who
// does the right thing, calm and enraged (exit 1 otherwise, or on a page error). One boss per process:
//   THREE_DIR=/tmp/web/node_modules/three node tools/render/boss_check.mjs <mecha|witch> [level] [outdir | ""] [hero] [move]
// With an outdir it saves pictures of every move instead of running the trials.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const [boss = 'mecha', level = 'ember', out = '', hero = 'kai', only = ''] = process.argv.slice(2);
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: out ? { width: 960, height: 540 } : { width: 320, height: 200 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.addInitScript((l) => localStorage.setItem('ember.level', l), level);
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
await page.addStyleTag({ content: '#card,#hud,#help,.panel{visibility:hidden!important}' });

await page.evaluate(async ([boss, hero]) => {
  const g = window.__game, { Actor } = await import(new URL('js/game/actor.js', location.href)), main = await import(new URL('js/game/main.js', location.href));
  g.stop(); await g.setCharacter(hero, () => {}); g.reset();
  const { ROSTER } = await import(new URL('js/viewer.js', location.href)).catch(() => ({}));
  const spec = (main.ROSTER || ROSTER).find((c) => c.id === (boss === 'witch' ? 'witch' : 'ironhawk'));
  const T = (window.T = {
    async set(rage, dist) {
      g.reset(); g.RD = main.DIFFS.normal; g.mode = 'play'; g.wave = 3; g.pending = {}; g.run = (g.run || 0) + 1;
      const a = await Actor.load(spec, null, spec.lod || spec.url, boss === 'witch' ? main.WITCH.scale : 1.75);
      g._spawnWave({ actors: [a], hp: 1e6, speed: 0.8, boss: true, kind: boss });
      g.pending = {};
      const f = (T.f = g.enemies[0]), P = g.player, L = g.level;
      f.brain.think = () => ({ x: 0, y: 0 });
      // both on the arena floor, `dist` apart, nothing between them
      for (let k = 0; k < 60; k++) {
        const t = (k / 60) * 6.283, c = L.drySpot(0, 0, 2), x = c[0] + Math.sin(t) * dist / 2, z = c[1] + Math.cos(t) * dist / 2, x2 = 2 * c[0] - x, z2 = 2 * c[1] - z;
        let ok = true;
        for (let u = -0.3; u <= 1.3; u += 0.05) ok &&= L.isDry(x + (x2 - x) * u, z + (z2 - z) * u, 1);
        if (!ok) continue;
        f.spawn(x, 0, z, Math.atan2(x2 - x, z2 - z)); P.spawn(x2, 0, z2, Math.atan2(x - x2, z - z2));
        break;
      }
      P.hp = P.maxHp = 1e5; g.cam.snap(P);
      f.rage = rage;
      for (let i = 0; i < 20; i++) g.step(1 / 60, { x: 0, y: 0 });
      g.cam.yaw = Math.atan2(P.pos.x - f.pos.x, P.pos.z - f.pos.z);
      g.events.length = 0;
    },
    cast(name) {
      const f = T.f;
      return g.bossMove(f, name);
    },
    // steer toward a world direction (camera yaw is whatever it is)
    stick(x, z) { const l = Math.hypot(x, z) || 1, c = g.cam.yaw; x /= l; z /= l; return { x: x * Math.cos(c) - z * Math.sin(c), y: -x * Math.sin(c) - z * Math.cos(c) }; },
  });
}, [boss, hero]);

const MOVES = (boss === 'witch' ? ['star', 'hunt'] : ['sweep', 'rush']).filter((m) => !only || m === only);
let bad = 0;
if (out) {
  fs.mkdirSync(out, { recursive: true });
  const at = { sweep: [0.6, 1.3, 1.7], rush: [0.6, 0.95, 1.2], star: [0.7, 1.15, 1.35], hunt: [1.2, 2, 2.8] };
  for (const name of MOVES) for (const rage of [false, true]) {
    await page.evaluate(([rage, d]) => window.T.set(rage, d), [rage, 7]);
    let t = 0;
    await page.evaluate((n) => window.T.cast(n), name);
    for (const to of [...at[name], ...(rage ? [at[name][2] + 0.6, at[name][2] + 1.2] : [])]) {
      await page.evaluate((n) => { const g = window.__game; g.player.invuln = 9; for (let i = 0; i < n; i++) g.step(1 / 60, { x: 0, y: 0 }); g.cam.shake = 0; g.render(); }, Math.round((to - t) * 60));
      t = to;
      await page.screenshot({ path: `${out}/${boss}_${name}${rage ? '_rage' : ''}_${to}.png` });
    }
  }
} else {
  for (const name of MOVES) for (const rage of [false, true]) {
    const r = await page.evaluate(async ([name, rage]) => {
      const g = window.__game, T = window.T, D = 1 / 60, N = 6, res = { still: 0, smart: 0, taken: 0, evades: 0, popped: 0 };
      for (const mode of ['still', 'smart']) for (let k = 0; k < N; k++) {
        await T.set(rage, 6 + (k % 3));
        const P = g.player, f = T.f, c = P.pos.clone(), F = f.pos.clone(), hp = P.hp;
        if (!T.cast(name)) { res.none = (res.none || 0) + 1; continue; }
        let hurt = 0; const seen = new Map();  // star: every lane marked so far -> when it stops burning
        for (let i = 0; i < 60 * (name === 'hunt' ? 7.5 : 5); i++) {
          let inp = { x: 0, y: 0 };
          const t = i * D, dx = P.pos.x - f.pos.x, dz = P.pos.z - f.pos.z, d = Math.hypot(dx, dz), marks = g.fx.items.filter((m) => m.kind === 'area' && m.life > 0);
          if (mode === 'smart' && t > 0.3) {     // (a third of a second to see it)
            if (name === 'sweep') {              // run in close, under the beam
              if (d > f.a.radius + P.a.radius + 0.5) inp = { ...T.stick(-dx, -dz), sprint: true };
            } else if (name === 'rush') {        // out of the lane, sideways; dodge if it is on the way already
              if (marks.length || f.state === 'skill') {
                const yaw = f.yaw, s = Math.sign(dx * Math.cos(yaw) - dz * Math.sin(yaw)) || 1, off = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
                if (off < f.a.radius + P.a.radius + 0.8) inp = { ...T.stick(s * Math.cos(yaw), -s * Math.sin(yaw)), sprint: true };
              }
            } else if (name === 'star') {        // the spot nearest by that no lane covers
              for (const m of marks) if (!seen.has(m)) seen.set(m, { until: t + m.grow - m.t + 0.25, line: (() => {
                const p = m.obj.children[0].geometry.attributes.position, n = p.count - 1, x = p.getX(n - 1) - p.getX(1), z = p.getZ(n - 1) - p.getZ(1), l = Math.hypot(x, z);
                return { ux: x / l, uz: z / l, x: m.obj.position.x, z: m.obj.position.z };
              })() });
              const all = [...seen.values()].filter((m) => m.until > t), first = Math.min(...all.map((m) => m.until));
              if (all.length) {                  // (the set that goes off next; then the other)
                const clear = (x, z) => all.every(({ until, line: q }) => until > first + 0.3
                  || Math.abs((x - q.x) * q.uz - (z - q.z) * q.ux) > 0.95 || Math.abs((x - q.x) * q.ux + (z - q.z) * q.uz) > 7.6);
                if (!clear(P.pos.x, P.pos.z)) {
                  let best = null;
                  for (let r = 0.3; r < 5 && !best; r += 0.25) for (let a = 0; a < 6.28; a += 0.26) if (clear(P.pos.x + Math.cos(a) * r, P.pos.z + Math.sin(a) * r)) { best = [Math.cos(a), Math.sin(a)]; break; }
                  if (best) inp = { ...T.stick(...best), sprint: true };
                }
              }
            } else if (name === 'hunt') {        // strike each one as it comes
              const near = g.hunters.map((o) => [Math.hypot(o.pos.x - P.pos.x, o.pos.z - P.pos.z), o]).sort((a, b) => a[0] - b[0])[0];
              if (near && near[0] < 3.4 && P.free) inp = { x: 0, y: 0, attack: true, aimYaw: Math.atan2(near[1].pos.x - P.pos.x, near[1].pos.z - P.pos.z) };
              else if (near && near[0] < 1.6) inp = { ...T.stick(near[1].pos.x - P.pos.x, near[1].pos.z - P.pos.z), dodge: true };
            }
          }
          g.step(D, inp);
          for (const e of g.events.splice(0)) { if (e.type === 'shoot' && name === 'hunt') res.orbs = (res.orbs || 0) + 1; if (e.type === 'hurt') { hurt++; res.taken = Math.max(res.taken, e.dmg); } if (e.type === 'evade') res.evades++; if (e.type === 'pop') res.popped++; if (e.type === 'crash') res.crash = (res.crash || 0) + 1; }
        }
        res[mode] += hurt;
      }
      return res;
    }, [name, rage]);
    const ok = r.still >= 5 && r.smart <= (name === 'hunt' ? r.orbs / 2 * 0.25 : 1);
    if (!ok) bad++;
    console.log(boss, level, name + (rage ? ' enraged' : ''), ok ? 'ok' : 'BAD', JSON.stringify(r));
  }
}
if (errors.length) console.log('PAGE ERRORS', errors);
await browser.close(); srv.kill();
process.exit(bad || errors.length ? 1 : 0);
