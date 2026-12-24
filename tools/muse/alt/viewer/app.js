// Comparison page: the reference drawing, the old model (v30) and the new one (A81) under one orthographic camera.
// Units: heights of the figure, feet at y = 0, front at +Z, the figure's left at +X.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SpringBones, fetchGLB, meshoptDecoder } from './viewer.js';

const $ = (id) => document.getElementById(id), stage = $('stage');
const S = { pair: 'ref-new', view: 'front', zoom: 'full', mode: 'split', clip: 'rest', mix: 0.5, spin: false, wire: false, still: false, hidden: new Set() };
const NAMES = { ref: '原圖', new: '新版 A81', old: '舊版 v30' };
const PAIRS = { 'ref-new': '原圖｜新版', 'ref-old': '原圖｜舊版', 'old-new': '舊版｜新版', 'new-new': '只看新版' };
const VIEWS = { front: ['正面', 0], side: ['側面', 90], back: ['背面', 180], fl: ['左斜前', 45], fr: ['右斜前', -45], bl: ['左斜後', 135], br: ['右斜後', -135] };
const ZOOMS = { full: ['全身', 0.51, 1.12, 0.74], head: ['頭', 0.905, 0.25, 0.32], top: ['上身', 0.76, 0.42, 0.62], skirt: ['裙', 0.44, 0.40, 0.62], legs: ['腿', 0.17, 0.38, 0.36] };
const MODES = { split: '分割', fade: '疊影', blink: '閃爍' };
const CLIPS = { rest: '靜止', Idle: '待機', Walk: '走路', Wave: '揮手', Blink: '眨眼' };
const PARTS = [['頭與臉', /skull|Outer ear|eyelids|crimson eye|scalp/i], ['瀏海', /front hair/], ['後髮', /back hair/], ['雙馬尾', /tails/], ['頭飾', /headdress/], ['頭側蝴蝶結', /side bows/],
  ['項圈與肩帶', /yoke/], ['皮膚', /skin$/], ['馬甲', /corset/], ['袖子', /sleeves/], ['手', /hands/], ['腰部蝴蝶結', /70 bows/], ['裙子', /skirt tiers/], ['短褲', /39 skirt/], ['襪子', /legs/], ['靴子', /boots/]];
const SCORES = [['正面', 8.92, 19.47, 0.799, 0.672], ['背面', 8.71, 20.69, 0.798, 0.665], ['左側', 10.51, 21.91, 0.834, 0.724], ['右側', 10.87, 23.10, 0.835, 0.724]];

// ---- scores
const bars = (id, at, top, digits) => { $(id).innerHTML = SCORES.map((r) => `<div class="row"><span>${r[0]}</span><div>${[['n', r[at], '新版'], ['', r[at + 1], '舊版']]
  .map(([c, v, who]) => `<i class="${c}" title="${r[0]}　${who} ${v.toFixed(digits)}"><b style="width:${v / top * 100}%"></b><span>${v.toFixed(digits)}</span></i>`).join('')}</div></div>`).join(''); };
bars('de', 1, 25, 2); bars('ss', 3, 1, 3);

// ---- renderer
const say = (t) => { $('say').innerHTML = ''; if (t) { const s = document.createElement('span'); s.textContent = t; $('say').append(s); } };
let gl;
try { gl = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); } catch (e) { say('這個瀏覽器開不了 WebGL，看不到 3D 模型。'); throw e; }
stage.prepend(gl.domElement);
gl.domElement.setAttribute('aria-label', '狂三的 3D 模型與原圖對照');
gl.setPixelRatio(Math.min(devicePixelRatio, 2));
gl.autoClear = false;
const PAPER = new T.Color('#c6c7cb'), cam = new T.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.01, 20);
const orbit = new OrbitControls(cam, gl.domElement);
orbit.enableDamping = false; orbit.minZoom = 0.5; orbit.maxZoom = 40;
let W = 1, H = 1, dirty = true;
const layer = new T.WebGLRenderTarget(4, 4, { samples: 4, type: T.HalfFloatType });
const veil = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ map: layer.texture, transparent: true, depthTest: false, toneMapped: false }));
const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), veilScene = new T.Scene().add(veil);

// ---- the drawing: one sheet per view, in the plane through the figure's axis
const sheets = new T.Scene(), SHEET = {};
const info = await (await fetch('data/info.json')).json();
for (const [v, [l, r, b, t]] of Object.entries(info.views)) {
  const map = new T.TextureLoader().load(`data/ref_${v}.jpg`, () => { dirty = true; });
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 4;
  const m = new T.Mesh(new T.PlaneGeometry(r - l, t - b), new T.MeshBasicMaterial({ map, toneMapped: false }));
  const g = new T.Group(); m.position.set((l + r) / 2, (b + t) / 2, 0); g.rotation.y = VIEWS[v][1] * Math.PI / 180; g.add(m); g.visible = false;
  sheets.add(SHEET[v] = g);
}

// ---- models
const M = {};
async function load(name, note) {
  const total = info.bytes[name];
  const bytes = await fetchGLB(`data/${name}.glb`, (n) => note && say(`載入${NAMES[name]}　${Math.min(100, Math.round(n / total * 100))}%`));
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(await meshoptDecoder());
  const g = await loader.parseAsync(bytes.buffer, ''), body = g.scene, root = new T.Group();
  root.add(body);
  const m = { root, body, clips: g.animations, mats: new Set(), parts: [], rest: [] };
  body.traverse((o) => {
    if (o.isBone) m.rest.push([o, o.position.clone(), o.quaternion.clone()]);
    if (!o.isMesh) return;
    o.frustumCulled = false; m.mats.add(o.material);
    let n = o.name; for (let p = o.parent; p && p !== root; p = p.parent) n += `|${p.name}`;
    m.parts.push([o, n.replaceAll('_', ' ')]);
  });
  m.scene = new T.Scene().add(root);
  m.head = body.getObjectByName('head'); m.own = m.head.quaternion.clone();
  root.updateMatrixWorld(true);
  m.up = m.head.parent.getWorldQuaternion(new T.Quaternion());
  m.mixer = new T.AnimationMixer(body); m.springs = new SpringBones(body);
  M[name] = m; pose(m); looks(); dirty = true;
}
const angle = () => T.MathUtils.radToDeg(orbit.getAzimuthalAngle());
const drawn = () => {   // the drawn view that the camera stands in, if any
  if (S.spin || Object.values(M).some((m) => Math.abs(m.root.rotation.y) > 1e-4) || Math.abs(orbit.getPolarAngle() - Math.PI / 2) > 0.01) return null;
  return ['front', 'side', 'back'].find((v) => Math.abs(T.MathUtils.euclideanModulo(angle() - VIEWS[v][1] + 180, 360) - 180) < 0.5) || null;
};
function pose(m) {   // the clip that is asked for, or the rest pose (with the head turned as in the side drawing)
  m.mixer.stopAllAction(); m.mixer.setTime(0);
  for (const [b, p, q] of m.rest) { b.position.copy(p); b.quaternion.copy(q); }
  if (S.clip === 'rest') {
    if (drawn() === 'side' && !S.still) m.head.quaternion.copy(m.up).invert().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 9)).multiply(m.up).multiply(m.own);
  } else { const c = m.clips.find((k) => k.name === S.clip); if (c) m.mixer.clipAction(c).play(); }
  m.springs.reset(); dirty = true;
}
const poseAll = () => Object.values(M).forEach(pose);
function looks() {
  for (const m of Object.values(M)) for (const x of m.mats) x.wireframe = S.wire;
  if (M.new) for (const [o, n] of M.new.parts) o.visible = !PARTS.some(([k, re]) => S.hidden.has(k) && n.split('|').some((p) => re.test(p)));
  dirty = true;
}

// ---- drawing a frame
let shut = false;   // which of the two the blink shows
function side(what) {
  gl.setClearColor(PAPER, 1); gl.clear();
  if (what === 'ref') { const v = drawn(); for (const k in SHEET) SHEET[k].visible = k === v; if (v) gl.render(sheets, cam); } else if (M[what]) gl.render(M[what].scene, cam);
}
function frame() {
  let [l, r] = S.pair.split('-');
  const lost = l === 'ref' && !drawn(), one = l === r || lost;
  $('tagL').textContent = NAMES[l]; $('tagR').textContent = NAMES[r];
  $('bar').hidden = one || S.mode !== 'split'; $('bar').style.left = `${S.mix * 100}%`;
  $('tagL').hidden = one || (S.mode === 'blink' && !shut); $('tagR').hidden = !one && S.mode === 'blink' && shut;
  if (M.new && !loading) say(lost ? '原圖只有正面、側面、背面。按視角回去對照。' : !M[r] || (l === 'old' && !M.old) ? `載入${NAMES.old}…` : '');
  gl.setRenderTarget(null); gl.setScissorTest(false);
  if (one || (S.mode === 'blink' && !shut)) return side(r);
  if (S.mode === 'blink') return side(l);
  if (S.mode === 'split') {
    const x = Math.round(S.mix * W);
    gl.setScissorTest(true);
    gl.setScissor(0, 0, x, H); side(l); gl.setScissor(x, 0, W - x, H); side(r);
    return gl.setScissorTest(false);
  }
  gl.setRenderTarget(layer); side(l); gl.setRenderTarget(null); side(r);
  veil.material.opacity = 1 - S.mix; gl.render(veilScene, flat);
}
let was = performance.now(), turned = null, beat = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - was) / 1000); was = now;
  const v = drawn();
  if (v !== turned) { turned = v; if (S.clip === 'rest') poseAll(); press(); }
  if (S.mode === 'blink' && (beat += dt) > 0.7) { beat = 0; shut = !shut; dirty = true; }
  if (S.clip !== 'rest' || S.spin) {
    for (const m of Object.values(M)) { if (S.spin) m.root.rotation.y += dt * 0.7; m.mixer.update(dt); m.root.updateMatrixWorld(true); if (m.springs.active) m.springs.update(dt); }
    dirty = true;
  }
  if (dirty) { dirty = false; frame(); }
}

// ---- camera
function resize() {
  const b = stage.getBoundingClientRect(); W = Math.max(1, b.width); H = Math.max(1, b.height);
  gl.setSize(W, H, false); layer.setSize(W * gl.getPixelRatio(), H * gl.getPixelRatio());
  cam.left = -W / H / 2; cam.right = W / H / 2; cam.updateProjectionMatrix(); aim(false);
}
function aim(all = true) {
  const [, y, h, w] = ZOOMS[S.zoom], a = all ? VIEWS[S.view][1] * Math.PI / 180 : orbit.getAzimuthalAngle(), e = all ? Math.PI / 2 : orbit.getPolarAngle();
  orbit.target.set(0, y, 0); cam.position.setFromSphericalCoords(6, e, a).add(orbit.target);
  cam.zoom = Math.min(1 / h, W / H / w); cam.updateProjectionMatrix(); orbit.update(); dirty = true;
}
orbit.addEventListener('change', () => { dirty = true; });

// ---- controls
const OPTS = { spin: '自轉', wire: '線框', still: '頭不轉' };
const seg = (id, items, pick) => { $(id).innerHTML = Object.entries(items).map(([k, v]) => `<button type="button" id="${id}-${k}">${Array.isArray(v) ? v[0] : v}</button>`).join('');
  for (const k in items) $(`${id}-${k}`).onclick = () => { pick(k); press(); dirty = true; }; };
function press() {
  const on = (id, k, v) => $(`${id}-${k}`).setAttribute('aria-pressed', v);
  for (const id of ['pair', 'zoom', 'mode', 'clip']) for (const b of $(id).children) on(id, b.id.slice(id.length + 1), S[id] === b.id.slice(id.length + 1));
  const at = angle(), flatOn = Math.abs(orbit.getPolarAngle() - Math.PI / 2) < 0.01 && !S.spin;
  for (const k in VIEWS) on('view', k, flatOn && Math.abs(T.MathUtils.euclideanModulo(at - VIEWS[k][1] + 180, 360) - 180) < 0.5);
  for (const k in OPTS) on('opt', k, S[k]);
  for (let i = 0; i < PARTS.length; i++) on('part', i, !S.hidden.has(PARTS[i][0]));
  $('mix').disabled = S.mode === 'blink'; $('mixlab').textContent = S.mode === 'fade' ? '左邊那張的濃淡（往左拉越濃）' : '分割線位置';
}
const unspin = () => { S.spin = false; for (const m of Object.values(M)) m.root.rotation.y = 0; };
seg('pair', PAIRS, (k) => { S.pair = k; if (k.startsWith('ref') && !drawn()) { S.view = 'front'; unspin(); aim(); poseAll(); } });
seg('view', VIEWS, (k) => { S.view = k; unspin(); aim(); turned = undefined; });
seg('zoom', ZOOMS, (k) => { S.zoom = k; aim(false); });
seg('mode', MODES, (k) => { S.mode = k; beat = 0; shut = true; });
seg('clip', CLIPS, (k) => { S.clip = k; poseAll(); });
seg('opt', OPTS, (k) => { S[k] = !S[k]; if (k === 'wire') looks(); else { if (k === 'spin' && !S.spin) unspin(); poseAll(); } });
seg('part', PARTS.map((p) => p[0]), (i) => { const k = PARTS[i][0]; if (!S.hidden.delete(k)) S.hidden.add(k); looks(); });
$('mix').oninput = (e) => { S.mix = e.target.value / 1000; dirty = true; };
const drag = (e) => { const b = stage.getBoundingClientRect(); S.mix = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)); $('mix').value = S.mix * 1000; dirty = true; };
$('bar').onpointerdown = (e) => { $('bar').setPointerCapture(e.pointerId); $('bar').onpointermove = drag; e.preventDefault(); };
$('bar').onpointerup = $('bar').onpointercancel = () => { $('bar').onpointermove = null; };

// ---- start
let loading = true;
aim(); resize(); const ro = new ResizeObserver(resize); ro.observe(stage); press();
requestAnimationFrame(tick);
window.__page = { S, M, aim, pose: poseAll, frame, cam, orbit };
try { await load('new', true); loading = false; dirty = true; window.__ready = 1; await load('old'); window.__ready = 2; } catch (e) { console.error(e); say('模型載入失敗，請重新整理頁面。'); }
