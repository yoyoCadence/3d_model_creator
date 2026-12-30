// The bosses' specials, one at a time, headless: each must hit a hero who just stands there and miss one who
// does the right thing, calm and enraged (exit 1 otherwise, or on a page error). One boss per process:
//   THREE_DIR=/tmp/web/node_modules/three node tools/render/boss_check.mjs <mecha|witch|lord> [level] [outdir | ""] [hero] [move]
// `lord`: the scene's own boss (lords.js), every move in its table.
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
  const lord = boss === 'lord' ? (await import(new URL('js/game/lords.js', location.href))).LORDS[g.levelId] : null;
  const spec = lord || (main.ROSTER || ROSTER).find((c) => c.id === (boss === 'witch' ? 'witch' : 'ironhawk'));
  window.LORD_MOVES = lord ? Object.keys(lord.moves).filter((m) => lord.moves[m].w) : [];
  const T = (window.T = {
    async set(rage, dist, away = false) {
      g.reset(); g.RD = main.DIFFS.normal; g.mode = 'play'; g.wave = 3; g.pending = {}; g.run = (g.run || 0) + 1;
      const a = await Actor.load(spec, null, spec.lod || spec.url, lord ? 1 : boss === 'witch' ? main.WITCH.scale : 1.75);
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
      if (away) f.yaw += Math.PI;
      f.came = true;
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

const MOVES = (boss === 'lord' ? await page.evaluate(() => window.LORD_MOVES) : boss === 'witch' ? ['star', 'hunt'] : ['sweep', 'rush']).filter((m) => !only || only.split(',').includes(m));
// a lord's moves: how far off the hero stands (behind it: true), how long to watch, when to take pictures
const LORD = { bite: [3.6, 2.4, [0.5, 0.85, 1.2]], tail: [3.4, 2.6, [0.5, 0.9, 1.15], true], slam: [3.2, 3.2, [0.7, 1.15, 1.4]], breath: [6, 4.6, [0.9, 1.7, 2.3]],
  swoop: [7, 11, [0.6, 1.6, 2.3, 4.0, 4.5, 4.8, 6]], pounce: [11, 5, [0.8, 1.8, 2.3, 2.7]], rain: [7, 4.5, [0.7, 1.8, 2.3]],
  claw: [2.6, 3, [0.5, 1.0, 1.25]], lash: [5.5, 4.2, [0.9, 1.6, 1.75, 2.3]], dash: [6.5, 5.5, [0.9, 1.3, 1.45, 2.2]], fires: [7, 8, [0.8, 1.5, 2.2, 3.2]],
  lotus: [4.2, 5, [0.9, 1.5, 2.1, 2.7]], leap: [11, 4.5, [0.8, 1.2, 1.6, 2.1]], gale: [6, 5.5, [1.0, 1.8, 2.6, 3.6]], stars: [7, 4.5, [0.8, 1.9, 2.4]],
  gore: [2.7, 3, [0.7, 1.2, 1.4]], kick: [3.0, 2.6, [0.4, 0.65, 0.85], true], stomp: [6, 4, [0.9, 1.6, 1.9, 2.3]], charge: [6.5, 7, [1.2, 1.9, 2.2, 3.0]], lances: [7, 5.5, [0.6, 1.3, 1.7, 2.4]],
  aurora: [7, 9, [1.4, 2.2, 3.2, 4.4]], smash: [2.5, 3, [0.6, 0.95, 1.2]], sweep: [2.8, 3.2, [0.8, 1.15, 1.3]], quake: [4.6, 4.6, [0.9, 1.45, 1.9, 2.4]],
  blast: [5.5, 5, [1.3, 2.2, 2.7, 4.2]], hurl: [7.5, 4.2, [0.9, 1.5, 1.85, 2.1]], mortar: [7, 5.5, [0.9, 1.6, 2.2, 2.8]], sun: [5, 10, [1.2, 2.4, 4.0, 6.0]],
  nova: [3.4, 3.6, [0.8, 1.35, 1.6]], blizzard: [6.5, 7, [1.0, 1.8, 2.6, 3.6]], whip: [3.0, 2.8, [0.6, 0.95, 1.15]], clasp: [2.0, 3, [0.6, 1.0, 1.15]], whirl: [4.0, 7, [1.0, 1.7, 2.1, 2.6]],
  reach: [7, 7, [0.8, 2.0, 2.5, 3.2]], ink: [7, 9, [0.5, 1.6, 2.6, 2.95, 4.2]], maelstrom: [4.6, 9, [1.2, 2.6, 3.85, 5.2]], tide: [6, 7, [0.7, 1.3, 3.6, 4.4]] };
// (the scenes have moves of the same name that are not the same)
if (level === 'deep') Object.assign(LORD, { slam: [3.6, 3.6, [0.7, 1.25, 1.5]], leap: [11, 5, [0.8, 1.4, 1.75, 2.1]] });
if (boss !== 'lord') for (const k of Object.keys(LORD)) delete LORD[k];   // (the mecha has a sweep of its own)
let bad = 0;
if (out) {
  fs.mkdirSync(out, { recursive: true });
  const at = { ...Object.fromEntries(Object.entries(LORD).map(([k, v]) => [k, v[2]])), sweep: [0.6, 1.3, 1.7], rush: [0.6, 0.95, 1.2], star: [0.7, 1.15, 1.35], hunt: [1.2, 2, 2.8] };
  for (const name of MOVES) for (const rage of [false, true]) {
    await page.evaluate(([rage, d, away]) => window.T.set(rage, d, away), [rage, LORD[name]?.[0] ?? 7, !!LORD[name]?.[3]]);
    let t = 0;
    await page.evaluate((n) => window.T.cast(n), name);
    for (const to of [...at[name], ...(rage && !LORD[name] ? [at[name][2] + 0.6, at[name][2] + 1.2] : [])]) {
      await page.evaluate((n) => { const g = window.__game; g.player.invuln = 9; for (let i = 0; i < n; i++) g.step(1 / 60, { x: 0, y: 0 }); g.cam.shake = 0; g.render(); }, Math.round((to - t) * 60));
      t = to;
      await page.screenshot({ path: `${out}/${boss}_${name}${rage ? '_rage' : ''}_${to}.png` });
    }
  }
} else {
  for (const name of MOVES) for (const rage of [false, true]) {
    const r = await page.evaluate(async ([name, rage, L]) => {
      const g = window.__game, T = window.T, D = 1 / 60, N = 6, res = { still: 0, smart: 0, taken: 0, evades: 0, popped: 0 };
      for (const mode of ['still', 'smart']) for (let k = 0; k < N; k++) {
        await T.set(rage, L ? L[0] + (k % 3) * 0.3 : 6 + (k % 3), !!L?.[3]);
        if (name === 'tide') { const [x, z] = g.tide.ways[k % g.tide.ways.length], q = k % 2 ? 5 : 7; g.player.spawn(x * q, 0, z * q, 0); }      // (somewhere a current runs)
        const P = g.player, f = T.f, c = P.pos.clone(), F = f.pos.clone(), hp = P.hp;
        if (!T.cast(name)) { res.none = (res.none || 0) + 1; continue; }
        let hurt = 0; const seen = new Map();  // star: every lane marked so far -> when it stops burning
        for (let i = 0; i < 60 * (L ? L[1] : name === 'hunt' ? 7.5 : 5); i++) {
          let inp = { x: 0, y: 0 };
          const t = i * D, dx = P.pos.x - f.pos.x, dz = P.pos.z - f.pos.z, d = Math.hypot(dx, dz), marks = g.fx.items.filter((m) => m.kind === 'area' && m.life > 0);
          if (mode === 'smart' && t > 0.3) {     // (a third of a second to see it)
            if (L && name !== 'fires') {                             // out of whatever is marked, by the shortest way; over the rings
              const danger = [], clear = (x, z, pad) => danger.every((h) => h(x, z, pad));
              for (const m of g.fx.items) {
                if (m.life <= 0) continue;
                if (m.kind === 'mark') { const o = m.obj.position, R = m.obj.children[0].geometry.parameters.outerRadius; danger.push((x, z, pad) => Math.hypot(x - o.x, z - o.z) > R + pad); }
                if (m.kind === 'area') {
                  const q = m.obj.children[0].geometry.attributes.position, o = m.obj.position, pts = [];
                  for (let j = 0; j < q.count; j++) pts.push([q.getX(j) + o.x, q.getZ(j) + o.z]);
                  danger.push((x, z, pad) => pts.every(([a, b]) => Math.hypot(x - a, z - b) > 0.55 + pad));
                }
              }
              const ring = g.shocks.find((w) => !w.done && (() => { const u = w.t / w.T, R = w.R * (1 - (1 - Math.min(1, u)) ** 2), D = Math.hypot(P.pos.x - w.x, P.pos.z - w.z); return R < D && D - R < 2.4; })());
              const going = !['charge', 'ink'].includes(name) && f.state === 'fly' && f.vel.length() > 12 && d < 5;
              // the next wall of light on its way: over to where it is parted
              const wall = name === 'aurora' && g.scene.children.filter((o) => o.visible && o.material?.uniforms?.gap).map((o) => { const s = Math.sin(o.rotation.y), c = Math.cos(o.rotation.y), x = P.pos.x - o.position.x, z = P.pos.z - o.position.z, u = o.material.uniforms; return { al: x * s + z * c, off: x * c - z * s - u.mid.value, c, s }; }).filter((w) => w.al > -0.3).sort((a, b) => a.al - b.al)[0];
              if (name === 'tide') {                         // off the way, by the nearer side
                const [wx, wz] = g.tide.way || [0, 1], o = P.pos.x * wz - P.pos.z * wx >= 0 ? 1 : -1;
                if (g.tide.inWay(P.pos.x, P.pos.z, 0.6)) inp = { ...T.stick(wz * o, -wx * o), sprint: true };
              }
              else if (wall) { if (Math.abs(wall.off) > 0.35) inp = { ...T.stick(-Math.sign(wall.off) * wall.c, Math.sign(wall.off) * wall.s), sprint: Math.abs(wall.off) > 1.2 }; }
              else if (f.wheel) {                            // spokes of fire going round: between two of them, along with them
                const w = f.wheel, s = (2 * Math.PI) / w.n, b = Math.atan2(P.pos.x - w.o.x, P.pos.z - w.o.z), q = (((b - w.a) % s) + s) % s - s / 2, r = Math.hypot(P.pos.x - w.o.x, P.pos.z - w.o.z);
                const go = Math.abs(q) > 0.12 ? -Math.sign(q) : 0, out = r < 4 ? 1 : r > 5.5 ? -1 : 0;
                if (go || out) inp = { ...T.stick(Math.cos(b) * go + Math.sin(b) * out * 0.6, -Math.sin(b) * go + Math.cos(b) * out * 0.6), sprint: Math.abs(q) > 0.5 };
              }
              else if (f.whirl && P.grounded) {              // the anchor coming round: a hop as it is about to arrive
                const w = f.whirl, q = (((Math.atan2(P.pos.x - w.o.x, P.pos.z - w.o.z) - w.a) % 6.2832) + 6.2832) % 6.2832;
                if (w.rate && q / w.rate < 0.24) inp = { x: 0, y: 0, jump: true };
              }
              else if (ring && P.grounded) inp = { x: 0, y: 0, jump: true };
              else if (name === 'breath' && !danger.length && f.state === 'channel') {   // caught in it: roll out by the nearer side; else keep ahead of it
                const q = Math.atan2(dx, dz) - f.yaw, w = Math.atan2(Math.sin(q), Math.cos(q)), side = Math.sign(w) || 1, a = Math.atan2(dx, dz) + side * 1.75;
                if (Math.abs(w) < 0.42 && P.dodgeCd <= 0) inp = { ...T.stick(Math.sin(a), Math.cos(a)), dodge: true };
                else if (Math.abs(w) < 0.75) inp = { ...T.stick(Math.sin(a), Math.cos(a)), sprint: true };
              }
              else if (danger.length && !clear(P.pos.x, P.pos.z, 0.45)) {
                let best = null;
                for (let r = 0.4; r < 9 && !best; r += 0.3) for (let a = 0; a < 6.28; a += 0.26) {
                  const x = P.pos.x + Math.cos(a) * r, z = P.pos.z + Math.sin(a) * r;
                  if (clear(x, z, 0.55) && g.level.isDry(x, z, 0.5)) { best = [Math.cos(a), Math.sin(a)]; break; }
                }
                if (best) inp = { ...T.stick(...best), sprint: true };
              } else if (going && P.dodgeCd <= 0) inp = { ...T.stick(dz, -dx), dodge: true };
            } else if (name === 'sweep') {       // run in close, under the beam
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
            } else if (name === 'hunt' || name === 'fires') {        // strike each one as it comes
              const near = g.hunters.map((o) => [Math.hypot(o.pos.x - P.pos.x, o.pos.z - P.pos.z), o]).sort((a, b) => a[0] - b[0])[0];
              if (near && near[0] < 3.4 && P.free) inp = { x: 0, y: 0, attack: true, aimYaw: Math.atan2(near[1].pos.x - P.pos.x, near[1].pos.z - P.pos.z) };
              else if (near && near[0] < 1.6) inp = { ...T.stick(near[1].pos.x - P.pos.x, near[1].pos.z - P.pos.z), dodge: true };
            }
          }
          g.step(D, inp);
          for (const e of g.events.splice(0)) { if (e.type === 'shoot' && (name === 'hunt' || name === 'fires')) res.orbs = (res.orbs || 0) + 1; if (e.type === 'hurt' || (name === 'tide' && e.type === 'scald' && e.team === 'hero')) { hurt++; res.taken = Math.max(res.taken, e.dmg); } if (e.type === 'evade') res.evades++; if (e.type === 'pop') res.popped++; if (e.type === 'crash') res.crash = (res.crash || 0) + 1; }
        }
        res[mode] += hurt;
      }
      return res;
    }, [name, rage, LORD[name]]);
    const ok = r.still >= 5 && r.smart <= (name === 'hunt' || name === 'fires' ? r.orbs / 2 * 0.25 : ['swoop', 'rain', 'breath', 'stars', 'dash', 'gale', 'charge', 'lances', 'aurora', 'blizzard', 'mortar', 'quake', 'sun', 'blast', 'reach', 'ink', 'whirl', 'tide', 'maelstrom'].includes(name) ? (rage ? 5 : 3) : 1);
    if (!ok) bad++;
    console.log(boss, level, name + (rage ? ' enraged' : ''), ok ? 'ok' : 'BAD', JSON.stringify(r));
  }
}
if (errors.length) console.log('PAGE ERRORS', errors);
await browser.close(); srv.kill();
process.exit(bad || errors.length ? 1 : 0);
