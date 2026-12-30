// One asset on the stage. State lives in S; pose() applies what moves every frame, relook() what changes on a click.
import { $, el, load, picture, cell, svgURL, wan } from './dom.js';
import { story } from './story.js';
import { CATEGORIES } from './gallery.js';
import { createSound } from '../kit/sound.js';

const STEPS = [['sheet', '三視圖'], ['block', '粗形'], ['form', '主體'], ['part', '零件'], ['detail', '細節'], ['final', '上材質']];
const VIEWS = [['free', '自由'], ['front', '前'], ['side', '側'], ['top', '上']], CUTS = [['', '不剖'], ['x', '左右'], ['z', '前後'], ['y', '上下']], BACKS = [['paper', '亮'], ['slate', '灰'], ['night', '暗']];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches, sound = createSound(), stageBox = $('stage'), canvas = $('view');
const fresh = () => ({ step: 'final', clay: false, view: 'free', explode: 0, cut: '', cutAt: 0, flip: false, part: null, solo: false, motion: null, t: 0, run: 0, playing: false });
let S = fresh(), T = {}, V = {}, held = null, stage = null, model = null, meta = null, token = 0, dirty = false, moving = false, fly = null, spread = null, last = 0, glow = [], urls = [], runs = {}, own = false, near1 = null, K = null, slow = 0, seen = 0;
const keys = new Set(), pressed = new Set();

export function closeAsset() { token++; S.playing = false; if (model) { stage.show(null); model = null; } }

export async function openAsset(item, list) {
  closeAsset(); const my = token; S = fresh(); T = {}; V = {}; held = null; fly = spread = null; runs = {}; keys.clear(); letGo.clear(); able = ''; tell(); for (const u of urls) URL.revokeObjectURL(u); urls = [];
  stageBox.dataset.state = 'loading'; stageBox.dataset.step = 'final'; stageBox.dataset.view = 'free'; $('poster').hidden = true; $('poster').alt = item.name; say('正在用程式碼生成模型…');
  $('name').textContent = item.name; $('tagline').textContent = item.tagline; const cat = CATEGORIES.find((c) => c[0] === item.category); $('back').href = `#${cat?.[1] ?? ''}`; $('back').textContent = `← ${cat?.[0] ?? '全部資產'}`;
  const iou = Object.values(item.iou); $('facts').replaceChildren(...[['三角形', wan(item.triangles)], ['最核心的做法', item.technique], ['輪廓重疊', `${Math.round(iou.reduce((a, b) => a + b, 0) / iou.length * 100)}%`]].map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v))));
  film(item); near(item, list); $('story').replaceChildren(); $('motions').replaceChildren(); $('controls').replaceChildren(); $('part-list').replaceChildren(); $('play-lines').replaceChildren(); $('time-row').hidden = true; partInfo(null); tab('play');
  let sheet; try {
    const [{ meta: m, stats }, mod, kit] = await Promise.all([load(item.id), import(`../assets/${item.id}/sheet.js`), import('../kit/sheet.js')]); if (my !== token) return; meta = m; K = kit; sheet = mod.default;
    $('poster').src = picture(item.id, 'renders/hero.jpg'); $('poster').hidden = false; $('sheet-img').src = keep(svgURL(K.renderSheet(sheet))); story($('story'), item, m, stats, $('sheet-img').src); $('play-lines').replaceChildren(...(m.play ?? []).map((t) => el('li.dot', {}, t)));
  } catch (e) { console.error(e); if (my === token) say('讀不到這件資產的資料'); return; }
  await new Promise((r) => setTimeout(r, 60)); // let the poster and the text paint before the long build
  try {
    const [{ createStage }, modelMod] = await Promise.all([import('../kit/stage.js'), import(`../assets/${item.id}/model.js`)]); if (my !== token) return;
    if (!stage) { stage = createStage(canvas, { ao: !touch, pixelRatio: Math.min(2, devicePixelRatio || 1) }); stage.orbit.addEventListener('change', () => { dirty = true; }); stage.orbit.addEventListener('start', () => { own = true; near1 = null; fly = null; }); observe(); requestAnimationFrame(loop); }
    const t0 = performance.now(), built = (await modelMod.build({ detail: 1 })).finish(), ms = performance.now() - t0; if (my !== token) return;
    model = built; stage.backdrop(meta.backdrop ?? 'slate'); stage.show(model); for (const c of model.controls) { V[c.name] = T[c.name] = 0; } size();
    panel(); look0(); if (meta.open) { const mo = model.motions.find((q) => q.name === meta.open.motion); if (mo) { S.motion = mo.name; S.t = meta.open.t ?? 0; } }
    pose(); relook(); stage.render(); stageBox.dataset.state = 'ready'; say(`剛才在你的瀏覽器裡用 ${ms < 1000 ? `${Math.round(ms)} 毫秒` : `${(ms / 1000).toFixed(1)} 秒`}生成。`, 3200);
  } catch (e) { console.error(e); if (my === token) say('這台裝置無法顯示立體模型，下面的圖與說明仍可閱讀。'); }
}
const keep = (u) => { urls.push(u); return u; };
const tell = (text = '', tone = '') => { const t = $('tell'); if (t.textContent !== text) t.textContent = text; if (t.dataset.tone !== tone) t.dataset.tone = tone; }; // what a live model reports about itself, readable at any size
let sayTimer = 0; function say(text, ms = 0) { clearTimeout(sayTimer); $('note').textContent = text; if (ms) sayTimer = setTimeout(() => { $('note').textContent = ''; }, ms); }

// ------------------------------------------------------------------------------------------------ frame loop
const letGo = new Set(); let able = ''; // presses waiting to be released; which buttons were allowed at the last look
function loop(now) {
  requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now; if (!model || document.hidden || !visible) return;
  let act = false, settled = false;
  for (const c of model.controls) { const a = V[c.name], b = T[c.name]; if (a === b) continue; const sp = dt / Math.max(0.03, c.kind === 'press' ? 0.06 : c.time), d = b - a, n = Math.abs(d) <= sp || calm ? b : a + Math.sign(d) * sp * Math.max(1, Math.abs(d)); V[c.name] = n; act = true; settled ||= n === b; if (n === 1 && letGo.delete(c.name)) T[c.name] = 0; if (n === b && c.sound2 && !(c.kind === 'press' && b === 0)) sound.play(c.sound2); }
  const mo = model.motions.find((m) => m.name === S.motion);
  if (mo && S.playing) { const a = S.t; S.t += dt; beat(mo, a, S.t); if (!mo.loop && S.t >= mo.period) { S.t = mo.period; S.playing = false; if (mo.leaves) for (const [k, v] of Object.entries(mo.leaves)) V[k] = T[k] = v; buttons(); } $('time').value = (mo.loop ? S.t % mo.period : S.t) / mo.period * 1000; act = true; }
  if (spread) { const k = Math.min(1, (now - spread.t0) / 900), e = k * k * (3 - 2 * k); setSpread(spread.a + (spread.b - spread.a) * e); $('explode').value = S.explode * 100; if (k === 1) spread = null; act = true; }
  if (model.live) { Object.assign(model.values, V); const s = model.live.tick(dt, { keys, pressed, values: V }); if (Array.isArray(s)) for (const q of s) if (q.kind === 'tell') tell(q.text, q.tone); else if (q.kind !== 'stop') sound.play(q.kind, q); else if (S.motion) { S.motion = null; S.playing = false; S.t = 0; settled = true; } act = true; const may = [...model.controls, ...model.motions].map((c) => (c.when ? +!!c.when(T) : '')).join(); if (may !== able) { able = may; settled = true; } } pressed.clear();
  if (act) { pose(); if (settled) buttons(); if (cutWhileMoving()) relook(); }
  if (fly) { const k = Math.min(1, (now - fly.t0) / 800), e = 1 - (1 - k) ** 3; stage.persp.position.lerpVectors(fly.p0, fly.p1, e); stage.orbit.target.lerpVectors(fly.q0, fly.q1, e); if (k === 1) fly = null; dirty = true; }
  if (S.view === 'free' && stage.orbit.update()) dirty = true;
  if (dirty) { dirty = false; const t = performance.now(); stage.render(); weigh(performance.now() - t, dt); }
}
/** Ambient occlusion goes first when frames are slow. */
function weigh(ms, dt) { if (!stage.ao || dt <= 0) return; seen++; if (dt > 0.038 || ms > 30) slow++; if (seen >= 40) { if (slow > 24) stage.ao = false; seen = slow = 0; } }
function pose() { Object.assign(model.values, V); model.pose(S.motion, S.t, S.run); model.explode(S.explode); dirty = true; }
const cutWhileMoving = () => false; // the caps are children of their pieces and follow by themselves
function beat(mo, a, b) { if (!own) for (const c of meta.cues?.[mo.name] ?? []) if (c.t >= a && c.t < b) { const { t, ...cam } = c; flyTo(cam); } const list = typeof mo.sounds === 'function' ? mo.sounds(S.run) : mo.sounds; if (!list) return; const P = mo.period, x = mo.loop ? a % P : a, y = x + (b - a); for (const s of list) if ((s.t >= x && s.t < y) || (mo.loop && s.t + P >= x && s.t + P < y)) sound.play(s.kind, s); }

function relook() {
  stage.section(null); model.step(S.step === 'sheet' ? 'final' : S.step, S.clay || null); for (const m of glow) m.dispose(); glow = [];
  if (S.part) for (const p of model.parts) { if (S.solo) p.outer.visible = p.name === S.part; else if (p.name === S.part) { const made = new Map(); p.outer.traverse((o) => { if (!o.isMesh || !o.userData.mat) return; let m = made.get(o.material); if (!m) { m = o.material.clone(); if (m.emissive) { m.emissive.set('#ffe600'); m.emissiveMap = null; m.emissiveIntensity = 0.42; } made.set(o.material, m); glow.push(m); } o.material = m; }); } }
  if (S.cut) stage.section({ axis: S.cut, at: S.cutAt, flip: S.flip }); stageBox.dataset.step = S.step; dirty = true;
  for (const b of $('film').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.step === S.step));
}

// ------------------------------------------------------------------------------------------------ camera
const home = () => ({ az: 35, el: 16, ...(meta.shots?.hero ?? {}) });
function look0() { stage.look({ ...home(), ...(meta.open ? meta.shots?.motion ?? {} : {}) }); spreadAt = 1; dirty = true; }
/** Glides the free camera to a look() setting. */
function flyTo(o) { if (S.view !== 'free') return; const p0 = stage.persp.position.clone(), q0 = stage.orbit.target.clone(); stage.look({ ...home(), ...o }); const p1 = stage.persp.position.clone(), q1 = stage.orbit.target.clone(); spreadAt = 1; if (calm) { dirty = true; return; } stage.persp.position.copy(p0); stage.orbit.target.copy(q0); fly = { p0, q0, p1, q1, t0: performance.now() }; }
let spreadAt = 1; // how far the camera has been pushed back for the exploded view
function setSpread(v) { S.explode = v; const far = 1 / (meta.shots?.explode?.zoom ?? 0.62), f = 1 + v * (far - 1); if (S.view === 'free' && !fly) { const o = stage.orbit.target; stage.persp.position.sub(o).multiplyScalar(f / spreadAt).add(o); spreadAt = f; } pose(); }
function setView(v) {
  S.view = v; stageBox.dataset.view = v === 'free' ? 'free' : 'aligned'; $('align-tools').hidden = v === 'free'; seg('views', v);
  if (v === 'free') look0(); else { const sh = model.sheet; for (const [i, mode] of [['over-color', 'color'], ['over-line', 'line']]) $(i).src = keep(svgURL(K.renderView(sh, v, { mode, size: 1600 }))); if (S.step === 'sheet') setStep('final'); align(); }
  dirty = true;
}
function align() { const f = stage.align(S.view), w = stageBox.clientWidth * f.width, h = stageBox.clientHeight * f.height; for (const i of ['over-color', 'over-line']) { $(i).style.width = `${w}px`; $(i).style.height = `${h}px`; } wipe(); dirty = true; }
function wipe() { const v = Number($('wipe').value); $('over-color').style.clipPath = `inset(0 ${100 - v}% 0 0)`; $('over-color').classList.toggle('on', v > 0); $('over-line').classList.toggle('on', $('line').checked); }
let visible = true, W = 0, H = 0;
function size() { const w = stageBox.clientWidth, h = stageBox.clientHeight; if (!stage || !w || !h || (w === W && h === H && model === size.m)) return; W = w; H = h; size.m = model; stage.resize(w, h); if (model && S.view !== 'free') align(); dirty = true; }
function observe() { const ro = new ResizeObserver(size); ro.observe(stageBox); const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; dirty = true; }); io.observe(stageBox); }

// ------------------------------------------------------------------------------------------------ steps, parts
function film(item) { $('film').replaceChildren(...STEPS.map(([s, zh], i) => el('button', { type: 'button', 'data-step': s, 'aria-pressed': String(s === 'final'), onclick: () => setStep(s) }, cell(item.id, i), el('span', {}, zh)))); }
function setStep(s) { S.step = s; if (!model) { stageBox.dataset.step = s; return; } if (s === 'sheet' && S.view !== 'free') setView('free'); relook(); if (stageBox.getBoundingClientRect().top < -80) stageBox.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); }
function near(item, list) { const i = list.indexOf(item), at = (k) => list[(i + k + list.length) % list.length]; $('near').replaceChildren(...(list.length > 1 ? [at(-1), at(1)] : []).map((x) => el('a', { href: `#${x.id}` }, cell(x.id, 5), el('span', {}, el('b', {}, x.name), el('br'), x.category)))); }
function partInfo(p) {
  const box = $('part-info'); if (!p) { box.replaceChildren(el('p.quiet', {}, '點模型上的任何一塊，或從清單選，會說明它是怎麼做的。')); return; }
  box.replaceChildren(el('b', {}, p.zh), el('p', {}, p.tech), p.note ? el('p.quiet', {}, p.note) : null, el('div.seg', {}, el('button', { type: 'button', 'aria-pressed': String(S.solo), onclick: () => { S.solo = !S.solo; partInfo(p); relook(); } }, '只看這塊'), el('button', { type: 'button', onclick: () => choose(null) }, '取消')));
}
function choose(name) { S.part = name === S.part && !S.solo ? null : name; if (!S.part) S.solo = false; const p = model.parts.find((q) => q.name === S.part) ?? null; partInfo(p); for (const b of $('part-list').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.part === S.part)); relook(); return p; }

// ------------------------------------------------------------------------------------------------ panel
function tab(t) { for (const k of ['play', 'look', 'parts']) { $(`tab-${k}`).setAttribute('aria-selected', String(k === t)); $(`pane-${k}`).hidden = k !== t; } }
const seg = (id, v) => { for (const b of $(id).children) b.setAttribute('aria-pressed', String(b.dataset.v === v)); };
const options = (id, list, on) => $(id).replaceChildren(...list.map(([v, zh]) => el('button', { type: 'button', 'data-v': v, 'aria-pressed': 'false', onclick: () => on(v) }, zh)));
function panel() {
  const idle = !model.motions.length && !model.controls.length; $('tab-play').hidden = idle; if (idle) tab('look');
  $('motions').replaceChildren(...model.motions.map((m) => el('button.go', { type: 'button', 'data-m': m.name, 'aria-pressed': 'false', onclick: () => start(m, true) })));
  $('controls').replaceChildren(...model.controls.filter((c) => c.zh).map(controlRow)); buttons();
  $('part-list').replaceChildren(...['form', 'part', 'detail'].flatMap((s) => { const ps = model.parts.filter((p) => p.step === s); return ps.length ? [el('h3', {}, STEPS.find((q) => q[0] === s)[1]), ...ps.map((p) => el('button', { type: 'button', 'data-part': p.name, 'aria-pressed': 'false', onclick: () => choose(p.name) }, el('span', {}, p.zh), el('small', {}, p.tech)))] : []; }));
  options('views', VIEWS, setView); seg('views', 'free'); $('align-tools').hidden = true; options('cuts', CUTS, setCut); seg('cuts', ''); $('cut-row').hidden = true; options('backs', BACKS, (b) => { stage.backdrop(b); seg('backs', b); dirty = true; }); seg('backs', meta.backdrop ?? 'slate');
  $('explode').value = 0; $('clay').checked = false; $('wipe').value = 50; $('line').checked = false; $('explode-go').textContent = '拆開';
}
function setCut(a) {
  S.cut = a; seg('cuts', a); $('cut-row').hidden = !a; if (a) { const pre = meta.shots?.section, use = pre?.section?.axis === a ? pre : null; S.cutAt = use ? use.section.at ?? 0 : span(a).mid; S.flip = use?.section.flip ?? false; $('cut-at').value = (S.cutAt - span(a).lo) / span(a).len * 1000; if (S.view !== 'free') setView('free'); if (use) { const { section, set, motion, t, ...cam } = use; flyTo(cam); } else flyTo({ x: { az: 62, el: 14 }, z: { az: 24, el: 14 }, y: { az: 30, el: 48 } }[a]); }
  relook();
}
const span = (a) => { const i = 'xyz'.indexOf(a), lo = model.bounds.min.getComponent(i), hi = model.bounds.max.getComponent(i); return { lo, len: hi - lo, mid: (lo + hi) / 2 + (hi - lo) * 1e-3 }; };

function start(m, byButton) {
  sound.wake(); if (S.motion === m.name && S.playing) { S.playing = false; buttons(); return; }
  if (m.when && !m.when(V)) { say(m.why || '現在還不能動', 2600); return; }
  const again = S.motion === m.name && !m.loop && S.t >= m.period - 1e-3, resume = S.motion === m.name && !again && (m.loop || S.t > 0);
  if (!resume) { S.run = runs[m.name] = ((runs[m.name] ?? -1) + 1) % m.runs; S.t = 0; } S.motion = m.name; S.playing = true; own = resume && own; near1 = null; if (S.step === 'sheet') setStep('final'); if (byButton && !resume && meta.shots?.motion && !meta.cues?.[m.name]) { const { t, motion, set, ...cam } = meta.shots.motion; flyTo(cam); } if (m.hint) say(m.hint, 3600); buttons();
}
function buttons() {
  if (!model) return;
  for (const b of $('motions').children) { const m = model.motions.find((q) => q.name === b.dataset.m), on = S.motion === m.name && S.playing, done = S.motion === m.name && !m.loop && S.t >= m.period - 1e-3; b.setAttribute('aria-pressed', String(on)); b.replaceChildren(on ? `停住「${m.zh}」` : done ? `再一次：${m.zh}` : m.zh, m.when && !m.when(V) ? el('small', {}, m.why) : ''); }
  const m = model.motions.find((q) => q.name === S.motion); $('time-row').hidden = !m; if (m) { $('time-name').textContent = m.zh; $('time').value = S.t / m.period * 1000; }
  for (const b of $('controls').querySelectorAll('[data-c]')) { const c = model.controls.find((q) => q.name === b.dataset.c), off = c.when && !c.when(T); if (b.tagName === 'BUTTON') b.setAttribute('aria-disabled', String(!!off)); if (c.kind === 'toggle' && b.tagName === 'BUTTON') { const on = T[c.name] > 0.5; b.setAttribute('aria-pressed', String(on)); b.replaceChildren(c.names ? `${c.zh}：${c.names[on ? 1 : 0]}` : c.zh, off && c.why ? el('small', {}, c.why) : ''); } if (c.kind === 'slide' && b.tagName === 'INPUT') b.value = T[c.name] * 100; }
}
function controlRow(c) {
  if (c.kind === 'slide') return el('label.row', {}, el('span', {}, c.zh), el('input', { type: 'range', min: 0, max: 100, value: 0, 'data-c': c.name, oninput: (e) => { if (allowed(c)) { T[c.name] = V[c.name] = e.target.value / 100; pose(); buttons(); } else e.target.value = T[c.name] * 100; } }));
  if (c.kind === 'step') return el('div.steprow', {}, el('span', {}, c.zh), el('button', { type: 'button', 'data-c': c.name, 'aria-label': `${c.zh}減`, onclick: () => step1(c, -1) }, '−'), el('button', { type: 'button', 'data-c': c.name, 'aria-label': `${c.zh}加`, onclick: () => step1(c, 1) }, '＋'));
  if (c.kind === 'press') return el('button.act', { type: 'button', 'data-c': c.name, 'data-k': 'press', oncontextmenu: (e) => e.preventDefault(), onpointerdown: (e) => { e.target.setPointerCapture?.(e.pointerId); press(c, 1); const cam = meta.shots?.control?.[c.name]; if (cam?.go && near1 !== c.name) { const { set, go, ...o } = cam; flyTo(o); near1 = c.name; } }, onpointerup: () => { sound.wake(); press(c, 0); }, onpointercancel: () => press(c, 0), onkeydown: (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) press(c, 1); }, onkeyup: () => press(c, 0) }, c.zh);
  return el('button.act', { type: 'button', 'data-c': c.name, onclick: () => { const cam = meta.shots?.control?.[c.name]; if (work(c, 1) && cam) { const { set, ...o } = cam; if (Object.keys(o).length) flyTo(o); } } });
}
/** The first press on a stepper brings the part into view; further presses leave the camera alone. */
function step1(c, dir) { const cam = meta.shots?.control?.[c.name]; if (work(c, dir) && cam && near1 !== c.name) { const { set, ...o } = cam; if (Object.keys(o).length) flyTo(o); near1 = c.name; } }
const allowed = (c) => { sound.wake(); if (c.when && !c.when(T)) { say(c.why || '現在還不能動', 2600); sound.play('clack', { gain: 0.5 }); return false; } return true; };
/** A tap shorter than a frame still goes all the way down: the release waits until the button has reached the bottom. */
function press(c, v) { if (v && !allowed(c)) return; if (v) letGo.delete(c.name); if (T[c.name] === v) return; if (!v && V[c.name] < 1) { letGo.add(c.name); return; } T[c.name] = v; if (v && c.sound) sound.play(c.sound); }
/** A click (dir +1) or a wheel notch on a control. */
function work(c, dir) {
  if (c.kind === 'press') { press(c, 1); setTimeout(() => press(c, 0), 130); return true; } if (!allowed(c)) return false;
  if (c.kind === 'toggle') T[c.name] = T[c.name] > 0.5 ? 0 : 1; else if (c.kind === 'step') { const n = T[c.name] + dir; T[c.name] = c.steps ? (n > c.steps ? 0 : n < 0 ? c.steps : n) : n; } else return false;
  if (c.sound) sound.play(c.sound); if (c.hint) say(c.hint, 3000); buttons(); return true;
}

// ------------------------------------------------------------------------------------------------ hands on the model
const spot = (e) => { const r = canvas.getBoundingClientRect(); return stage.pick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
const handleOf = (name) => name && S.explode < 0.02 ? { control: model.controls.find((c) => c.part.includes(name)), motion: model.motions.find((m) => m.trigger.includes(name)) } : {};
let down = null, hover = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (!model || e.button > 0) return; canvas.focus({ preventScroll: true }); sound.wake(); const name = spot(e), h = handleOf(name); down = { x: e.clientX, y: e.clientY, name, ...h, v: h.control ? T[h.control.name] : 0, moved: false };
  if (h.control && (h.control.kind === 'press' || h.control.kind === 'slide')) { stage.orbit.enabled = false; canvas.setPointerCapture(e.pointerId); if (h.control.kind === 'press') { held = h.control; press(held, 1); } }
}, true);
canvas.addEventListener('pointermove', (e) => {
  if (!model) return;
  if (down) { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.moved = true; if (down.control?.kind === 'slide' && down.moved && (down.ok ??= allowed(down.control))) { const c = down.control; T[c.name] = V[c.name] = Math.max(0, Math.min(1, down.v + (down.y - e.clientY) / (canvas.clientHeight * 0.45))); pose(); buttons(); } return; }
  if (e.pointerType !== 'mouse' || performance.now() - hover < 110 || !(model.controls.length || model.motions.some((m) => m.trigger.length))) return; hover = performance.now(); const h = handleOf(spot(e)); canvas.classList.toggle('hand', !!(h.control || h.motion));
});
const up = (e) => { if (model && e.type === 'pointerup') sound.wake(); if (held) { press(held, 0); held = null; } if (stage) stage.orbit.enabled = S.view === 'free'; const d = down; down = null; if (!d || !model || d.moved || e.type === 'pointercancel') return; if (d.control && d.control.kind !== 'press' && d.control.kind !== 'slide') work(d.control, 1); else if (!d.control && d.motion) start(d.motion, false); else if (!d.control) { if (d.name && choose(d.name)) tab('parts'); else if (!d.name && S.part) choose(null); } };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', (e) => { if (!model) return; const c = handleOf(spot(e)).control; if (c?.kind === 'step') { e.preventDefault(); e.stopImmediatePropagation(); const n = performance.now(); if (n - (c.at ?? 0) > 45) { c.at = n; work(c, e.deltaY > 0 ? 1 : -1); } } else if (c?.kind === 'slide') { e.preventDefault(); e.stopImmediatePropagation(); if (allowed(c)) { T[c.name] = V[c.name] = Math.max(0, Math.min(1, T[c.name] - Math.sign(e.deltaY) * 0.04)); pose(); buttons(); } } }, { capture: true, passive: false });
addEventListener('keydown', (e) => { if (!model?.live || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return; const want = !model.live.keys?.length || model.live.keys.includes(e.code); if (!want) return; if (e.target.tagName === 'BUTTON' && /^(Space|Enter|Tab)$/.test(e.code)) return; e.preventDefault(); sound.wake(); if (!e.repeat) pressed.add(e.code); keys.add(e.code); if (!own && meta.shots?.live && near1 !== 'live') { near1 = 'live'; flyTo(meta.shots.live); } });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

// ------------------------------------------------------------------------------------------------ fixed controls
for (const k of ['play', 'look', 'parts']) $(`tab-${k}`).addEventListener('click', () => tab(k));
$('time').addEventListener('input', (e) => { const m = model?.motions.find((q) => q.name === S.motion); if (!m) return; S.playing = false; S.t = e.target.value / 1000 * m.period; pose(); buttons(); });
$('explode').addEventListener('input', (e) => { if (!model) return; spread = null; setSpread(e.target.value / 100); $('explode-go').textContent = S.explode > 0.5 ? '組合' : '拆開'; });
$('explode-go').addEventListener('click', () => { if (!model) return; const b = S.explode > 0.5 ? 0 : 1; $('explode-go').textContent = b ? '組合' : '拆開'; if (calm) { setSpread(b); $('explode').value = b * 100; } else spread = { a: S.explode, b, t0: performance.now() }; });
$('cut-at').addEventListener('input', (e) => { if (!S.cut) return; const s = span(S.cut); S.cutAt = s.lo + s.len * e.target.value / 1000; relook(); });
$('cut-flip').addEventListener('click', () => { S.flip = !S.flip; relook(); });
$('clay').addEventListener('change', (e) => { S.clay = e.target.checked; relook(); }); $('wipe').addEventListener('input', wipe); $('line').addEventListener('change', wipe);
$('sheet-view').addEventListener('click', (e) => { const b = $('sheet-view'), r = $('sheet-img').getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; b.classList.toggle('near'); if (b.classList.contains('near')) { b.scrollLeft = b.scrollWidth * x - b.clientWidth / 2; b.scrollTop = b.scrollHeight * y - b.clientHeight / 2; } });
/** iPhone Safari has no fullscreen for anything but video, so the button is hidden there instead of doing nothing; older iPad Safari has only the webkit names. */
const goFull = stageBox.requestFullscreen ? () => stageBox.requestFullscreen() : stageBox.webkitRequestFullscreen ? () => stageBox.webkitRequestFullscreen() : null, isFull = () => document.fullscreenElement ?? document.webkitFullscreenElement;
$('full').hidden = !goFull;
$('full').addEventListener('click', () => { if (isFull()) (document.exitFullscreen ?? document.webkitExitFullscreen)?.call(document); else Promise.resolve().then(goFull).catch(() => say('這裡不能全螢幕', 2000)); });
$('mute').addEventListener('click', (e) => { sound.muted = !sound.muted; e.currentTarget.setAttribute('aria-pressed', String(!sound.muted)); });
