// The comparison page with real clicks: models and groups switched faster than they load, a file that is missing, the keyboard, the light
// for ink figures, the zip one takes away, both recordings, memory after many models, a phone.
// Exit 1 with a list of what went wrong. THREE_DIR=/tmp/web/node_modules/three node tools/render/compare_check.mjs [picture folder]
// (needs `npm i gifenc@1.0.3 fflate@0.8.2` next to three: the page takes both from a CDN)
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname), OUT = process.argv[2], MODS = path.dirname(process.env.THREE_DIR);
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const bad = [], done = [];
const ok = (name, yes, more = '') => { (yes ? done : bad).push(name + (yes ? '' : `: ${JSON.stringify(more)}`)); };
const open = async (opts = {}) => {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, acceptDownloads: true, ...opts }), page = await ctx.newPage();
  page.on('pageerror', (e) => bad.push(`exception: ${e.message}`));
  await page.route('https://cdn.jsdelivr.net/npm/**', (r) => {
    const [, name, rest] = r.request().url().match(/npm\/(three|gifenc|fflate)@[^/]+\/(.*)/) || [];
    return name ? r.fulfill({ path: path.join(MODS, name, rest), contentType: 'text/javascript' }) : r.abort();
  });
  await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
  await page.goto(url);
  await page.waitForFunction(() => window.__page?.ins?.model && window.__page.stage?.cast?.length === 2, null, { timeout: 60000 });
  return page;
};
const ask = (page, f, a) => page.evaluate(f, a);
const still = (page, sel) => page.waitForFunction((s) => !document.querySelector(`${s} .busy`), sel, { timeout: 40000 });
const click = (page, box, key) => ask(page, ([b, k]) => document.querySelector(`${b} [data-key="${k}"]`).click(), [box, key]);

async function switching() {
  const page = await open(), P = await ask(page, () => window.__page.data.tools.map((t) => [t.id, t.name]));
  ok('tools listed', P.length >= 12, P.length);
  const title = await ask(page, () => document.getElementById('pageTitle').textContent);
  ok('the title counts them', /^[一二三四五六七八九十]+個角色，[一二三四五六七八九十]+種免費做法$/.test(title), title);
  // four tools in a row
  for (const t of ['ink', 'voxel', 'shap-e', 'mecha']) await click(page, '#insTools', t);
  await still(page, '#insView');
  const one = await ask(page, () => {
    const { ins, state, data } = window.__page, m = data.tools.find((t) => t.id === state.tool).models[state.char];
    return { state: [state.tool, state.char], models: ins.scene.children.filter((o) => o.isGroup && o !== ins.lightGroup).length, tris: ins.stats.triangles, want: m.triangles,
      shown: document.querySelector('#insStats dd').textContent, clips: document.querySelectorAll('#insClips button').length };
  });
  ok('the last one wins', one.state[0] === 'mecha' && one.models === 1 && Math.abs(one.tris / one.want - 1) < 0.02 && one.shown.replace(/,/g, '') === String(one.tris) && one.clips >= 9, one);
  // ink figures stand on paper; the next gets the light chosen before
  await click(page, '#insPresets', 'night');
  await click(page, '#insTools', 'ink'); await still(page, '#insView');
  const l1 = await ask(page, () => [window.__page.ins.presetName, document.querySelector('#insPresets [aria-pressed=true]').dataset.key]);
  await click(page, '#insTools', 'chibi'); await still(page, '#insView');
  const l2 = await ask(page, () => [window.__page.ins.presetName, document.querySelector('#insPresets [aria-pressed=true]').dataset.key]);
  ok('the light: paper for ink, then the one chosen', l1.join() === 'ink,ink' && l2.join() === 'night,night', [l1, l2]);
  // the move goes on over a switch, one button pressed in each group
  await click(page, '#insClips', 'Walk'); await click(page, '#insTools', 'blender'); await still(page, '#insView');
  const mv = await ask(page, () => ({ on: document.querySelector('#insClips [aria-pressed=true]').dataset.key, runs: window.__page.ins.mixer._actions.filter((a) => a.isRunning()).map((a) => a._clip.name),
    many: [...document.querySelectorAll('.tabs, .seg')].filter((g) => g.children.length && g.querySelectorAll('[aria-pressed=true]').length !== 1).map((g) => g.id) }));
  ok('the move goes on', mv.on === 'Walk' && mv.runs.join() === 'Walk', mv);
  ok('one button on in every group', !mv.many.length, mv.many);
  // by keyboard: the focus stays on the button pressed
  await page.focus('#insTools [data-key="triposr"]'); await page.keyboard.press('Enter'); await still(page, '#insView');
  ok('the focus stays', (await ask(page, () => document.activeElement.dataset.key)) === 'triposr', await ask(page, () => document.activeElement.outerHTML));
  // LOD, wireframe, shading
  await click(page, '#insTools', 'rinne'); await still(page, '#insView');
  const rn = await ask(page, () => ({ h: window.__page.ins.modelHeight, sh: window.__page.ins.shading, lines: !!window.__page.ins.outline }));
  ok('璃音: in her own colours, with a line, as tall as she is', rn.sh === 'line' && rn.lines && Math.abs(rn.h - 1.66) < 0.25, rn);
  if (OUT) { await page.locator('#insView').screenshot({ path: `${OUT}/rinne.png` }); }
  await click(page, '#insModes', 'wire'); await click(page, '#insLods', '1'); await still(page, '#insView');
  ok('wireframe stays on for the LOD', await ask(page, () => { let w = 0, n = 0; window.__page.ins.model.traverse((o) => { if (o.isMesh) { n++; w += o.material.wireframe ? 1 : 0; } }); return n > 0 && w === n; }));
  await click(page, '#insModes', 'lit');
  // a file that is missing: said so, and the next one works
  await page.route('**/voxel/*.glb*', (r) => r.fulfill({ status: 404, body: '' }));
  await click(page, '#insTools', 'voxel');
  await page.waitForSelector('#insView .err', { timeout: 15000 }).catch(() => {});
  ok('a missing model is said', await ask(page, () => /無法載入/.test(document.querySelector('#insView .err')?.textContent || '') && !window.__page.ins.model));
  await click(page, '#insTools', 'chibi'); await still(page, '#insView');
  ok('and the next one comes', await ask(page, () => !document.querySelector('#insView .err') && !!window.__page.ins.model));
  // memory: as much after two rounds as after one
  const round = async () => { for (const t of ['chibi', 'ink', 'mecha', 'anime-blender', 'blender', 'chibi']) { await click(page, '#insTools', t); await still(page, '#insView'); await page.waitForTimeout(120); }
    return ask(page, () => { const i = window.__page.ins; i.renderOnce(0); return [i.renderer.info.memory.geometries, i.renderer.info.memory.textures]; }); };
  const a = await round(), b = await round();
  ok('memory is given back', b[0] <= a[0] + 1 && b[1] <= a[1] + 1, [a, b]);
  await page.context().close();
}

async function stage() {
  const page = await open();
  for (const k of ['anime', 'styles', 'rinne', 'ink', 'mecha']) await click(page, '#stageCast', k);
  await still(page, '#stageView');
  await page.waitForTimeout(3000);
  const s = await ask(page, () => { const { stage } = window.__page; return { cast: stage.cast.length, there: stage.cast.every((c) => c.parent === stage.scene), bodies: stage.scene.children.filter((o) => { let k = false; o.traverse((x) => { k ||= !!x.isSkinnedMesh; }); return k; }).length,
    mixers: stage.mixers.length, springs: stage.castSprings.length, on: document.querySelector('#stageCast [aria-pressed=true]').dataset.key, sh: stage.shading }; });
  ok('the last group wins, alone on the stage', s.cast === 2 && s.there && s.mixers === 2 && s.springs === 2 && s.on === 'mecha' && s.bodies === 2 && s.sh === 'pbr', s);
  for (const k of ['Walk', 'spar', 'Combo3', 'signature', 'spar']) { await click(page, '#stageClips', k); await page.waitForTimeout(150); }
  await click(page, '#stageCast', 'rinne'); await still(page, '#stageView');  // sparring, and nobody to spar with
  await page.waitForTimeout(500);
  if (OUT) await page.locator('#stageView').screenshot({ path: `${OUT}/stage_rinne.png` });
  const r = await ask(page, () => { const c = window.__page.stage.cast; window.__page.stage.scene.updateMatrixWorld(true); const b = c[0].getObjectByName('head'); return { n: c.length, head: b?.getWorldPosition(b.position.clone()).y }; });
  ok('璃音 alone on the stage, grown to size', r.n === 1 && r.head > 1.25 && r.head < 1.8, r);
  await page.context().close();
}

async function files() {
  const page = await open();
  await click(page, '#insTools', 'chibi'); await still(page, '#insView');
  const want = page.waitForEvent('download', { timeout: 50000 });
  await page.click('#insDl');
  await click(page, '#insTools', 'voxel');  // picked meanwhile: the zip is still the one asked for
  const d = await want, fs = await import('node:fs'), { unzipSync } = createRequire(path.join(MODS, 'x.js'))('fflate');
  const zip = unzipSync(new Uint8Array(fs.readFileSync(await d.path()))), names = Object.keys(zip), read = new TextDecoder().decode(zip['README.txt']);
  const first = d.suggestedFilename().split('-')[0];
  ok('the zip: model, LODs, notes', d.suggestedFilename().endsWith('-chibi.zip') && names.filter((n) => n.endsWith('.glb')).length === 3 && names.includes('godot/toon.gdshader'), [d.suggestedFilename(), names]);
  ok('its notes list the clips of that model', read.includes(`（${first}）`) && /Combo3\s+\d\.\d\d s\s+hit/.test(read) && /Idle/.test(read), read.slice(0, 900));
  // recordings: gif and webm, the stage scrolled away meanwhile
  for (const [btn, ext, least] of [['#stageRecGifSmall', 'gif', 20000], ['#stageRecWebm', 'webm', 20000]]) {
    if (!(await page.isVisible(btn))) { ok(`${ext}: offered`, false); continue; }
    const got = page.waitForEvent('download', { timeout: 45000 }).catch(() => null);
    await page.click(btn);
    await page.evaluate(() => document.querySelector('footer').scrollIntoView());
    await page.waitForTimeout(700);
    const going = await ask(page, () => window.__page.stage.running);
    const f = await got, size = f && fs.statSync(await f.path()).size;
    ok(`${ext}: recorded, also out of sight`, going && f && f.suggestedFilename() === `arena-fantasy-Idle.${ext}` && size > least, [going, f?.suggestedFilename(), size, await page.textContent('#stageRecNote')]);
    ok(`${ext}: at rest again`, await page.waitForFunction(() => !window.__page.stage.running && !document.querySelector('#stageRecWebm').disabled, null, { timeout: 8000 }).then(() => true, () => false));
    await page.evaluate(() => document.querySelector('#stage').scrollIntoView()); await page.waitForTimeout(200);
  }
  await page.context().close();
}

async function phone() {
  const page = await open({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, colorScheme: 'dark' });
  const wide = await ask(page, () => ({ w: document.documentElement.scrollWidth, over: [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('.table-wrap'); }).slice(0, 4).map((e) => e.className || e.tagName) }));
  ok('nothing wider than the phone', wide.w <= 360 && !wide.over.length, wide);
  await page.locator('#tool-rinne .thumb').tap(); await still(page, '#insView');
  ok('a card opens its model', (await ask(page, () => window.__page.state.tool)) === 'rinne');
  ok('every picture is there', await ask(page, async () => { const all = [...document.images]; for (const i of all) i.loading = 'eager'; await Promise.all(all.map((i) => i.decode().catch(() => {}))); return all.filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src')).join() || true; }) === true);
  await page.context().close();
}

const PARTS = { switching, stage, files, phone };
const only = process.argv.slice(3);
const todo = only.length ? only : Object.keys(PARTS), next = async () => { for (let k; (k = todo.shift());) await PARTS[k]().catch((e) => bad.push(`${k}: ${e.message.split('\n')[0]}`)); };
await Promise.all([next(), next()]);  // two at a time: each page has two 3D views
await browser.close();
srv.kill();
console.log(`${done.length} ok`);
for (const b of bad) console.log(`BAD ${b.slice(0, 700)}`);
process.exit(bad.length ? 1 : 0);
