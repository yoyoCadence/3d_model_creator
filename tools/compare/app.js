// Turnaround bench: a drawing with one or more views of a figure against a GLB, under the same camera, with the errors measured.
// Everything is placed in the pixels of the drawing. A view's camera is { az, el, fov, k, ox, oy }: the model's middle lands on
// (ox, oy) and one unit of the model is k pixels; the model is drawn into any rectangle of the drawing (shown or measured).
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GONE, blur, figures, fit, iou, measure, toLab, words, worst } from './measure.js';

const $ = (id) => document.getElementById(id), stage = $('stage'), view = $('view'), pen = view.getContext('2d');
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const sheet = (w, h) => make('canvas', { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const rest = () => new Promise((r) => setTimeout(r));   // lets the page breathe between two heavy steps
const VIEWS = [['正面', 0], ['左前', 45], ['左側', 90], ['左後', 135], ['背面', 180], ['右後', 225], ['右側', 270], ['右前', 315]];
const MODES = { split: '分割', fade: '疊影', blink: '閃爍', line: '外框', heat: '差異' };
const BLUE = '#1b3fc4', RED = '#d0222f';
const S = { mode: 'split', mix: 0.5, light: 'flat', face: 0, fig: 0, mark: null };
let figs = [], model = null, past = null, dirty = true, busy = 0, auto = 0;

const say = (t) => { $('say').replaceChildren(...(t ? [make('span', { textContent: t })] : [])); };

// ---- renderer
let gl;
try { gl = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { say('這個瀏覽器開不了 WebGL，看不到 3D 模型。'); throw e; }
gl.setClearColor(0, 0);
const scene = new T.Scene(), spin = new T.Group(), cam = new T.PerspectiveCamera(), lamps = new T.Group(); scene.add(spin, lamps);
{ const key = new T.DirectionalLight('#fff', 1.6), fill = new T.HemisphereLight('#fff', '#8c8f9c', 0.7); key.position.set(-1, 1.6, 2); lamps.add(key, key.target, fill); }
const room = new T.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture;

/** the camera of a view, looking at the rectangle [x0, y0, x1, y1] of the drawing */
function aim(c, [x0, y0, x1, y1]) {
  const a = T.MathUtils.degToRad(c.az), e = T.MathUtils.degToRad(c.el), R = model.radius, f = T.MathUtils.degToRad(c.fov);
  const back = new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  const far = c.fov > 0.5 ? model.size.y / 2 / Math.tan(f / 2) + R * 0.2 : R * 3;
  cam.up.set(0, 1, 0); cam.position.copy(model.mid).addScaledVector(back, far); cam.lookAt(model.mid); cam.updateMatrixWorld();
  const l = (x0 - c.ox) / c.k, r = (x1 - c.ox) / c.k, t = (c.oy - y0) / c.k, b = (c.oy - y1) / c.k, n = Math.max(far - R * 1.5, far * 0.02), z = far + R * 1.5;
  if (c.fov > 0.5) cam.projectionMatrix.makePerspective(l * n / far, r * n / far, t * n / far, b * n / far, n, z);
  else cam.projectionMatrix.makeOrthographic(l, r, t, b, n, z);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  lamps.quaternion.copy(cam.quaternion); lamps.position.copy(model.mid);
}
let target = null;
/** the model in that rectangle as w x h pixels: RGBA from the top row, and its mask */
function shoot(c, rect, w, h) {
  if (!target || target.width !== w || target.height !== h) { target?.dispose(); target = new T.WebGLRenderTarget(w, h, { samples: 4, colorSpace: T.SRGBColorSpace }); }
  aim(c, rect); gl.setRenderTarget(target); gl.clear(); gl.render(scene, cam);
  const raw = new Uint8Array(w * h * 4), px = new Uint8ClampedArray(w * h * 4), mask = new Uint8Array(w * h);
  gl.readRenderTargetPixels(target, 0, 0, w, h, raw); gl.setRenderTarget(null);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, j = ((h - 1 - y) * w + x) * 4, a = raw[j + 3];
    mask[i / 4] = a > 127 ? 1 : 0; px[i + 3] = a;
    for (let k = 0; k < 3; k++) px[i + k] = a ? (raw[j + k] * 255) / a : 0;
  }
  return { px, mask };
}

// ---- the drawing
let sources = [];
async function openDrawing(files, gaps = null) {
  const found = []; let holes = true; busy++;
  try {
    for (const f of files) {
      say(`找出「${f.name}」裡的人物…`); await rest();
      const pic = await createImageBitmap(f.blob ?? f), z = Math.min(1, 2400 / Math.max(pic.width, pic.height)), img = sheet(pic.width * z, pic.height * z), g = img.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high'; g.drawImage(pic, 0, 0, img.width, img.height);
      const { data } = g.getImageData(0, 0, img.width, img.height), cut = figures(data, img.width, img.height, gaps); holes &&= cut.gaps;
      cut.boxes.forEach((box, i) => {
        const [x0, y0, x1, y1] = box, w = x1 - x0, h = y1 - y0, own = new ImageData(w, h);   // the figure alone, on nothing
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y + y0) * img.width + x + x0; if (cut.own[p] === i + 1) for (let k = 0; k < 4; k++) own.data[(y * w + x) * 4 + k] = k === 3 ? 255 : data[p * 4 + k]; }
        const cutout = sheet(w, h); cutout.getContext('2d').putImageData(own, 0, 0);
        if (h > 24) found.push({ img, name: f.name, box, tall: h, cutout, tone: `rgb(${cut.tone.join()})`, view: -1, set: false, cam: null, score: null });
      });
    }
  } catch (e) { console.error(e); say('這張圖讀不了，請換 PNG 或 JPG。'); busy--; return; }
  busy--;
  if (!found.length) return say('這張圖切不出人物。底色要單純，人物之間要有空隙。');
  figs = found.slice(0, 12); past = null; S.fig = 0; sources = files; $('gaps').checked = holes;
  $('refname').textContent = files.length > 1 ? `${files.length} 張圖` : files[0].name;
  whole(); cards(); await place();
}

/** a figure and the paper around it as w x h pixels */
function drawn(f, rect, w, h) {
  const c = sheet(w, h), g = c.getContext('2d', { willReadFrequently: true }), s = w / (rect[2] - rect[0]);
  g.imageSmoothingQuality = 'high'; g.drawImage(f.cutout, (f.box[0] - rect[0]) * s, (f.box[1] - rect[1]) * s, f.cutout.width * s, f.cutout.height * s);
  const px = g.getImageData(0, 0, w, h).data, mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = px[i * 4 + 3] > 127 ? 1 : 0;
  return { px, mask };
}
const around = (f, by) => { const p = f.tall * by; return [f.box[0] - p, f.box[1] - p, f.box[2] + p, f.box[3] + p]; };
/** the rectangle and the size in which a figure is compared, `tall` px high */
function frameOf(f, tall, by = 0.12) { const r = around(f, by), s = tall / f.tall, w = Math.round((r[2] - r[0]) * s), h = Math.round((r[3] - r[1]) * s); return { r: [r[0], r[1], r[0] + w / s, r[1] + h / s], w, h, s }; }

// ---- the model
function flatOf(m) {
  const map = m.map ?? m.emissiveMap ?? null;
  return new T.MeshBasicMaterial({ map, color: m.map || !m.emissiveMap ? m.color ?? '#fff' : '#fff', vertexColors: m.vertexColors, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, alphaMap: m.alphaMap ?? null, depthWrite: m.depthWrite, toneMapped: false });
}
async function openModel(file) {
  busy++; say(`讀取「${file.name}」…`); await rest();
  let g;
  try {
    const bytes = file.raw ?? new Uint8Array(await file.arrayBuffer()), loader = new GLTFLoader();
    const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js'); await MeshoptDecoder.ready; loader.setMeshoptDecoder(MeshoptDecoder);
    g = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  } catch (e) { console.error(e); busy--; return say(/draco|ktx2/i.test(e.message) ? '這個檔用 Draco 或 KTX2 壓縮，這一頁讀不了，請匯出沒壓縮的 GLB。' : '這個模型讀不了，請用單一檔案的 GLB。'); }
  if (model) { if (figs.some((f) => f.score)) past = { name: model.name, scores: figs.map((f) => f.score) }; spin.clear(); model.body.traverse((o) => { o.geometry?.dispose(); }); for (const [a, b] of model.mats) { a.dispose(); b.dispose(); } }
  const body = g.scene, m = { name: file.name, body, clips: g.animations, mats: new Map(), mixer: new T.AnimationMixer(body), bones: [], tris: 0 };
  body.traverse((o) => {
    if (o.isBone) m.bones.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]);
    if (o.isLight || o.isCamera) o.visible = false;
    if (!o.isMesh) return;
    o.frustumCulled = false; m.tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
    o.userData.own = o.material;
    for (const x of [o.material].flat()) if (!m.mats.has(x)) m.mats.set(x, flatOf(x));
    o.userData.flat = Array.isArray(o.material) ? o.material.map((x) => m.mats.get(x)) : m.mats.get(o.material);
  });
  if (!m.tris) { busy--; return say('這個檔案裡沒有網格。'); }
  model = m; spin.add(body); S.face = 0; $('face').value = '0';
  $('modname').textContent = `${file.name}　${Math.round(m.tris).toLocaleString('zh-Hant')} 面`;
  bind(m);
  $('clip').replaceChildren(...(m.bent ? [make('option', { value: 'bind', textContent: '建模時的姿勢（綁定）' })] : []), make('option', { value: 'file', textContent: m.bent ? '檔案存的姿勢' : '原始姿勢' }), ...m.clips.map((c, i) => make('option', { value: i, textContent: c.name || `動作 ${i + 1}` })));
  $('clip').disabled = !m.clips.length && !m.bent; pose(); lights();
  if (m.bent && figs.length) {   // two poses in one file: the one that suits the drawing better
    say('比較兩種姿勢…'); const a = await assign(); $('clip').value = 'file'; pose(); const b = await assign(); if (a >= b) { $('clip').value = 'bind'; pose(); }
  }
  busy--; await place();
}
/** Some files store the bones in another pose than the one the mesh was bound in (cloth that waits for gravity, a posed export).
 *  m.bound: the bones as they were at binding, m.bent: whether that differs from the file. */
function bind(m) {
  const at = new Map(), inv = new T.Matrix4(); m.bound = []; m.bent = false; m.body.updateMatrixWorld(true);
  m.body.traverse((o) => { if (o.isSkinnedMesh) { const k = o.skeleton, g = new T.Matrix4().multiplyMatrices(k.bones[0].matrixWorld, k.boneInverses[0]); k.bones.forEach((b, i) => { if (!at.has(b)) at.set(b, new T.Matrix4().multiplyMatrices(g, inv.copy(k.boneInverses[i]).invert())); }); } });
  for (const [b] of m.bones) if (at.has(b)) {
    const up = at.get(b.parent) ?? b.parent.matrixWorld, l = new T.Matrix4().multiplyMatrices(inv.copy(up).invert(), at.get(b)), p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); l.decompose(p, q, s); m.bound.push([b, p, q, s]);
    if (q.angleTo(b.quaternion) > 0.01 || p.distanceTo(b.position) > 0.002 * (b.position.length() + 0.01)) m.bent = true;
  }
}
function pose() {   // the clip and the moment that are asked for, or the pose of the file
  const m = model, i = $('clip').value, c = m.clips[i];   // 'bind', 'file' or the number of a clip
  m.mixer.stopAllAction(); for (const [b, p, q, s] of i === 'bind' ? m.bound : m.bones) { b.position.copy(p); b.quaternion.copy(q); b.scale.copy(s); }
  if (c) { m.mixer.clipAction(c).play(); m.mixer.setTime($('time').value / 1000 * c.duration * 0.9999); $('timeo').textContent = `${($('time').value / 1000 * c.duration).toFixed(2)} 秒`; }
  $('timebox').hidden = !c; spin.rotation.y = T.MathUtils.degToRad(S.face); spin.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(spin, true); m.size = box.getSize(new T.Vector3()); m.mid = box.getCenter(new T.Vector3()); m.radius = m.size.length() / 2 || 1; dirty = true;
}
function lights() { model.body.traverse((o) => { if (o.isMesh) o.material = S.light === 'flat' ? o.userData.flat : o.userData.own; }); scene.environment = S.light === 'flat' ? null : room; scene.environmentIntensity = 0.55; dirty = true; }

// ---- placing the model behind the views
const start = (f, az) => ({ az, el: 0, fov: 0, k: f.tall / model.size.y, ox: (f.box[0] + f.box[2]) / 2, oy: (f.box[1] + f.box[3]) / 2 });
/** moves (and sizes, unless fixed) the model so that the outlines overlap most; how well that works, colours included */
function settle(f, c, { tall = 160, fixed = false, first } = {}) {
  const at = frameOf(f, tall, 0.25), key = `small${tall}`, ref = f[key] ??= drawn(f, at.r, at.w, at.h), mod = shoot(c, at.r, at.w, at.h);
  const b = fit(ref.mask, mod.mask, at.w, at.h, { fixed: fixed ? 1 : null, first }), cx = at.w / 2, cy = at.h / 2, X = (c.ox - at.r[0]) * at.s, Y = (c.oy - at.r[1]) * at.s;
  const out = { ...c, k: c.k * b.s, ox: ((X - cx) * b.s + cx + b.dx) / at.s + at.r[0], oy: ((Y - cy) * b.s + cy + b.dy) / at.s + at.r[1] };
  const A = ref.lab ??= blur(toLab(ref.px), at.w, at.h, 3, 2, ref.mask), B = blur(toLab(mod.px), at.w, at.h, 3, 2, mod.mask); let sum = 0, n = 0;
  for (let y = 0; y < at.h; y++) for (let x = 0; x < at.w; x++) {
    const i = y * at.w + x, u = Math.round((x - cx - b.dx) / b.s + cx), v = Math.round((y - cy - b.dy) / b.s + cy), j = v * at.w + u;
    if (ref.mask[i] && u >= 0 && u < at.w && v >= 0 && v < at.h && mod.mask[j]) { sum += Math.hypot(A[i * 3] - B[j * 3], A[i * 3 + 1] - B[j * 3 + 1], A[i * 3 + 2] - B[j * 3 + 2]); n++; }
  }
  return { cam: out, value: b.iou * 100 - (n ? sum / n : 100) * 0.8 };
}
/** which way every figure is drawn from and roughly where the model goes; how well that suits the drawing (null: overtaken) */
async function assign() {
  const run = ++auto, todo = [], few = figs.length <= 4, taken = new Set(figs.filter((f) => f.set).map((f) => f.view)), done = new Set(); let sum = 0;
  for (const f of figs) {
    for (let v = 0; v < 8; v += few && !f.set ? 2 : 1) if (!f.set || f.view === v) todo.push({ f, v, ...settle(f, start(f, VIEWS[v][1])) });
    await rest(); if (run !== auto) return null;
  }
  todo.sort((a, b) => b.value - a.value);
  for (const again of [false, true]) for (const t of todo) if (!done.has(t.f) && (again || t.f.set || !taken.has(t.v))) { done.add(t.f); taken.add(t.v); t.f.view = t.v; t.f.cam = t.cam; sum += t.value; }
  return sum;
}
/** all of it: the views, one size for a sheet, the exact places, the scores */
async function place() {
  if (!model || !figs.length) return say(model ? '選一張設定圖' : figs.length ? '選一個 GLB 模型' : '');
  busy++; say('對齊視圖…'); await rest();
  if ((await assign()) === null) { busy--; return; }
  for (const img of new Set(figs.map((f) => f.img))) if ($('same').checked) {   // one sheet, one scale: the middle of what its views ask for
    const on = figs.filter((f) => f.img === img), ks = on.map((f) => f.cam.k).sort((a, b) => a - b), k = (ks[(ks.length - 1) >> 1] + ks[ks.length >> 1]) / 2;
    for (const f of on) f.cam = settle(f, { ...f.cam, k }, { fixed: true }).cam;
  }
  for (const f of figs) f.cam = settle(f, f.cam, { tall: 420, fixed: $('same').checked, first: 4 }).cam;
  busy--; cards(); sliders(); await scoreAll();
}
async function turn() {   // the angle that suits the drawing best, near the one that is set
  const f = figs[S.fig]; busy++; say('試各種角度…'); await rest();
  const free = !$('same').checked; let best = settle(f, f.cam, { fixed: !free });
  for (const [what, steps] of [['az', [-30, -25, -20, -15, -10, -5, 5, 10, 15, 20, 25, 30]], ['el', [-12, -9, -6, -3, 3, 6, 9, 12]], ['az', [-3, -2, -1, 1, 2, 3]], ['el', [-2, -1, 1, 2]]]) {
    const from = best.cam; for (const s of steps) { const t = settle(f, { ...from, [what]: from[what] + s }, { fixed: !free }); if (t.value > best.value + 0.05) best = t; }
    await rest();
  }
  best = settle(f, best.cam, { tall: 420, fixed: !free, first: 4 });
  for (let again = true, k = 0; again && k < 4; k++) { again = false; for (const s of [-1, 1]) { const t = settle(f, { ...best.cam, az: best.cam.az + s }, { tall: 420, fixed: !free, first: 2 }); if (t.value > best.value + 0.02) { best = t; again = true; break; } } await rest(); }
  const by = best.cam.az - f.cam.az, up = best.cam.el - f.cam.el, told = [by && `轉了 ${by.toFixed(0)}°`, up && `鏡頭${up > 0 ? '高' : '低'} ${Math.abs(up).toFixed(0)}°`].filter(Boolean); f.cam = best.cam;
  busy--; sliders(); await score(f);
  say(told.length ? `這張圖比較像${told.join('、')} 畫的。` : '現在的角度已經最像。'); hold = performance.now() + 5000;
}

// ---- scores
async function score(f) {
  const at = frameOf(f, Math.min(700, f.tall)); f.ref ??= drawn(f, at.r, at.w, at.h);
  const mod = shoot(f.cam, at.r, at.w, at.h), m = measure(f.ref, mod, at.w, at.h, f.tall * at.s);
  f.score = { iou: m.iou, edge: m.edge, dE: m.dE };
  f.worst = worst(m, f.ref, mod, at.w, at.h, f.tall * at.s).map((p) => ({ ...p, say: words(p), x: p.x / at.s + at.r[0], y: p.y / at.s + at.r[1], r: p.r / at.s }));
  const pic = new ImageData(at.w, at.h);
  for (let i = 0; i < m.err.length; i++) {
    const a = f.ref.mask[i], b = mod.mask[i], [r, g, bl, o] = a && b ? [92, 20, 120, Math.min(1, m.err[i] / 34) * 255] : a ? [27, 63, 196, 255] : b ? [208, 34, 47, 255] : [0, 0, 0, 0];
    pic.data.set([r, g, bl, o], i * 4);
  }
  f.heat = sheet(at.w, at.h); f.heat.getContext('2d').putImageData(pic, 0, 0); f.heatAt = at.r;
  report(); dirty = true; await rest();
}
async function scoreAll() { for (const f of figs) await score(f); say(''); window.__ready = (window.__ready || 0) + 1; }
let later = 0; const soon = () => { clearTimeout(later); later = setTimeout(() => score(figs[S.fig]), 180); };

const SHOWN = [['iou', (v) => `${(v * 100).toFixed(1)}%`, 1], ['edge', (v) => `${v.toFixed(2)}%`, 0], ['dE', (v) => v.toFixed(1), 0]];
const nameOf = (f) => (f.view < 0 ? '？' : VIEWS[f.view][0]);
function report() {
  const on = figs.filter((f) => f.score); if (!on.length || !model) return;
  $('key').replaceChildren(make('span', { className: 'n', textContent: model.name }), ...(past ? [make('span', { textContent: `上一個：${past.name}` })] : []));
  for (const [k, text, fix] of SHOWN) {
    const all = [...on.map((f) => f.score[k]), ...(past?.scores.map((s) => s?.[k] ?? 0) ?? [])], top = fix || Math.max(...all.filter(Number.isFinite), 1e-6) * 1.05;
    const bar = (cls, v, who) => { const b = make('b'), i = make('i', { className: cls, title: `${who} ${text(v)}` }, b, make('span', { textContent: text(v) })); b.style.width = `${Math.min(100, (v / top) * 100)}%`; return i; };
    $(`s-${k}`).replaceChildren(...on.map((f) => { const was = past?.scores[figs.indexOf(f)]; return make('div', { className: 'row' }, make('span', { textContent: nameOf(f) }), make('div', {}, bar('n', f.score[k], model.name), ...(was ? [bar('', was[k], past.name)] : []))); }));
  }
  figs.forEach((f, i) => { const s = $(`fs-${i}`); if (s) s.textContent = f.score ? `重疊 ${(f.score.iou * 100).toFixed(0)}%` : ''; });
  places();
}
function places() {   // the worst places of the view on show, drawing beside model
  const f = figs[S.fig]; if (!f?.worst) return;
  $('whead').textContent = `${nameOf(f)}差最多的地方`;
  $('worst').replaceChildren(...f.worst.map((p, i) => {
    const r = [p.x - p.r * 1.7, p.y - p.r * 1.7, p.x + p.r * 1.7, p.y + p.r * 1.7], a = sheet(180, 180), b = sheet(180, 180);
    paper(a.getContext('2d'), f, r, 180, 180); const g = b.getContext('2d'); g.fillStyle = f.tone; g.fillRect(0, 0, 180, 180); g.drawImage(render(f.cam, r, 180, 180), 0, 0, 180, 180);
    return make('button', { type: 'button', id: `w-${i}`, onclick: () => { S.mark = p; look(p.x, p.y, Math.min(W, H) / (p.r * 7)); stage.scrollIntoView({ block: 'nearest' }); } }, a, b, make('span', { textContent: `${i + 1}. ${p.say}` }));
  }));
}

// ---- drawing the stage
let W = 1, H = 1, dpr = 1, at = { x: 0, y: 0, z: 1 }, hold = 0;   // the middle of the stage in px of the drawing, and the zoom
const shown = () => [at.x - W / 2 / at.z, at.y - H / 2 / at.z, at.x + W / 2 / at.z, at.y + H / 2 / at.z];
const look = (x, y, z) => { at = { x, y, z: Math.min(60, Math.max(0.05, z)) }; dirty = true; };
function whole() { const f = figs[S.fig]; if (!f) return; S.mark = null; look((f.box[0] + f.box[2]) / 2, (f.box[1] + f.box[3]) / 2, Math.min(H / (f.tall * 1.1), W / ((f.box[2] - f.box[0]) * 1.12))); }
function paper(g, f, r, w, h, only = false) {
  const s = w / (r[2] - r[0]); g.imageSmoothingQuality = 'high';
  if (!only) { g.fillStyle = f.tone; g.fillRect(0, 0, w, h); g.drawImage(f.img, -r[0] * s, -r[1] * s, f.img.width * s, f.img.height * s); } else g.drawImage(f.cutout, (f.box[0] - r[0]) * s, (f.box[1] - r[1]) * s, f.cutout.width * s, f.cutout.height * s);
}
function render(c, rect, w, h) { const s = gl.getSize(new T.Vector2()); if (s.x !== w || s.y !== h) gl.setSize(w, h, false); aim(c, rect); gl.setRenderTarget(null); gl.clear(); gl.render(scene, cam); return gl.domElement; }
function ring(src, colour, w, h) {   // the outline of a picture: the picture in one colour, a little fatter, with itself taken out
  const c = sheet(w, h), g = c.getContext('2d'), d = 1.6 * dpr;
  for (let a = 0; a < 8; a++) g.drawImage(src, Math.cos(a * Math.PI / 4) * d, Math.sin(a * Math.PI / 4) * d, w, h);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = colour; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out'; g.drawImage(src, 0, 0, w, h); return c;
}
let shut = false;
function frame() {
  const f = figs[S.fig], w = view.width, h = view.height, r = shown(), x = Math.round(S.mix * w), g = pen; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  g.fillStyle = f?.tone ?? '#d9d9dc'; g.fillRect(0, 0, w, h);
  const both = f && model && f.cam, m = S.mode, hideL = !f || (both && m === 'blink' && !shut), hideR = !model || (both && m === 'blink' && shut);
  $('tagL').hidden = hideL; $('tagR').hidden = hideR; $('bar').hidden = !both || m !== 'split'; $('bar').style.left = `${S.mix * 100}%`;
  if (!f) return;
  if (!both) return paper(g, f, r, w, h);
  if (m === 'split') { paper(g, f, r, w, h); g.fillStyle = f.tone; g.fillRect(x, 0, w - x, h); const p = render(f.cam, r, w, h); if (x < w) g.drawImage(p, x, 0, w - x, h, x, 0, w - x, h); }
  else if (m === 'fade') { g.drawImage(render(f.cam, r, w, h), 0, 0); const c = sheet(w, h); paper(c.getContext('2d'), f, r, w, h); g.globalAlpha = 1 - S.mix; g.drawImage(c, 0, 0); g.globalAlpha = 1; }
  else if (m === 'blink') { if (shut) paper(g, f, r, w, h); else g.drawImage(render(f.cam, r, w, h), 0, 0); }
  else if (m === 'line') {
    const a = sheet(w, h); paper(a.getContext('2d'), f, r, w, h, true); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.globalAlpha = 0.28; g.drawImage(a, 0, 0); g.globalAlpha = 1;
    g.drawImage(ring(a, BLUE, w, h), 0, 0); g.drawImage(ring(render(f.cam, r, w, h), RED, w, h), 0, 0);
  } else if (f.heat) {
    const a = sheet(w, h); paper(a.getContext('2d'), f, r, w, h, true); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.globalAlpha = 0.2; g.drawImage(a, 0, 0); g.globalAlpha = 1;
    const s = w / (r[2] - r[0]), q = f.heatAt; g.imageSmoothingEnabled = s < 3; g.drawImage(f.heat, (q[0] - r[0]) * s, (q[1] - r[1]) * s, (q[2] - q[0]) * s, (q[3] - q[1]) * s); g.imageSmoothingEnabled = true;
  }
  if (f.worst && m !== 'blink') {   // where the worst places are
    const s = w / (r[2] - r[0]); g.font = `700 ${14 * dpr}px "Noto Sans TC",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    f.worst.forEach((p, i) => { const X = (p.x - r[0]) * s, Y = (p.y - r[1]) * s, R = p.r * 1.25 * s; g.lineWidth = 3.5 * dpr; g.strokeStyle = '#ffffffd0'; g.beginPath(); g.arc(X, Y, R, 0, 7); g.stroke(); g.lineWidth = 1.6 * dpr; g.strokeStyle = '#10142b'; g.stroke();
      const u = X + R * 0.72, v = Y - R * 0.72; g.fillStyle = '#10142b'; g.beginPath(); g.arc(u, v, 10 * dpr, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(i + 1, u, v + dpr); });
  }
}
let was = performance.now(), beat = 0;
function tick(now) {
  requestAnimationFrame(tick); beat += now - was; was = now;
  if (S.mode === 'blink' && beat > 700) { beat = 0; shut = !shut; dirty = true; }
  if (!busy && hold && now > hold) { hold = 0; note(); }
  if (dirty && !busy) { dirty = false; frame(); }
}
const note = () => say(!model ? '選一個 GLB 模型' : !figs.length ? '選一張設定圖' : S.mode === 'line' ? '藍線是設定圖，紅線是模型' : S.mode === 'heat' ? '藍：模型少了　紅：模型多了　紫：顏色不同' : '');
new ResizeObserver(() => { const b = stage.getBoundingClientRect(), first = W === 1; W = Math.max(1, b.width); H = Math.max(1, b.height); dpr = Math.min(2, devicePixelRatio || 1); view.width = Math.round(W * dpr); view.height = Math.round(H * dpr); if (first || !S.mark) whole(); dirty = true; }).observe(stage);

// ---- controls
function cards() {
  $('figs').replaceChildren(...figs.map((f, i) => {
    const c = sheet(120, 160), z = Math.min(112 / f.cutout.width, 152 / f.cutout.height), g = c.getContext('2d'); g.fillStyle = f.tone; g.fillRect(0, 0, 120, 160); g.imageSmoothingQuality = 'high';
    g.drawImage(f.cutout, 60 - f.cutout.width * z / 2, 80 - f.cutout.height * z / 2, f.cutout.width * z, f.cutout.height * z);
    const b = make('button', { type: 'button', id: `f-${i}`, onclick: () => { S.fig = i; whole(); press(); sliders(); places(); note(); } }, c, make('span', { id: `fs-${i}`, textContent: f.score ? `重疊 ${(f.score.iou * 100).toFixed(0)}%` : '　' }));
    const s = make('select', { id: `fv-${i}`, onchange: () => { f.view = +s.value; f.set = true; S.fig = i; place(); } }, ...VIEWS.map(([n], v) => make('option', { value: v, textContent: n, selected: v === f.view }))); s.setAttribute('aria-label', `第 ${i + 1} 個人物的方向`);
    if (f.view < 0) s.selectedIndex = -1;
    return make('div', { className: 'fig' }, b, s);
  })); press();
}
const seg = (id, items, pick) => $(id).replaceChildren(...Object.entries(items).map(([k, t]) => make('button', { type: 'button', id: `${id}-${k}`, textContent: t, onclick: () => { pick(k); press(); dirty = true; } })));
function press() {
  for (const k in MODES) $(`mode-${k}`).setAttribute('aria-pressed', S.mode === k);
  for (const k of ['flat', 'lit']) $(`light-${k}`).setAttribute('aria-pressed', S.light === k);
  figs.forEach((f, i) => $(`f-${i}`)?.setAttribute('aria-pressed', S.fig === i));
  const sl = S.mode === 'split' || S.mode === 'fade'; $('mix').hidden = $('mixlab').hidden = !sl; $('mixlab').textContent = S.mode === 'fade' ? '設定圖的濃淡（往左拉越濃）' : '分割線位置';
}
const CAMS = { az: ['轉角', -180, 180, 1, '°'], el: ['俯仰', -45, 45, 1, '°'], fov: ['透視', 0, 60, 1, '°'], k: ['大小', 0.5, 1.6, 0.002, ''] };
$('cams').replaceChildren(...Object.entries(CAMS).map(([k, [n, lo, hi, st]]) => make('div', { className: 'rng' }, make('label', { htmlFor: `c-${k}`, textContent: n }), make('input', { type: 'range', id: `c-${k}`, min: lo, max: hi, step: st, oninput: (e) => {
  const f = figs[S.fig]; if (!f?.cam) return; const v = +e.target.value; if (k === 'k') { const k1 = v * f.tall / model.size.y; f.cam = { ...f.cam, k: k1 }; } else f.cam = { ...f.cam, [k]: v }; sliders(); dirty = true; soon(); } }), make('output', { id: `o-${k}` }))));
function sliders() { const f = figs[S.fig]; if (!f?.cam) return; for (const k in CAMS) { const v = k === 'k' ? f.cam.k * model.size.y / f.tall : k === 'az' ? ((f.cam.az + 540) % 360) - 180 : f.cam[k]; $(`c-${k}`).value = v; $(`o-${k}`).textContent = k === 'k' ? `${(v * 100).toFixed(1)}%` : `${v.toFixed(0)}°`; } }
const move = (x, y) => { const f = figs[S.fig]; if (!f?.cam) return; f.cam = { ...f.cam, ox: f.cam.ox + x, oy: f.cam.oy + y }; dirty = true; soon(); };
seg('mode', MODES, (k) => { S.mode = k; beat = 0; shut = true; note(); });
seg('light', { flat: '只看顏色', lit: '打光' }, (k) => { S.light = k; if (model) { lights(); scoreAll(); } });
$('nudge').replaceChildren(...[['←', -1, 0, '左移'], ['→', 1, 0, '右移'], ['↑', 0, -1, '上移'], ['↓', 0, 1, '下移']].map(([t, x, y, n]) => { const b = make('button', { type: 'button', id: `n-${x}${y}`, textContent: t, onclick: () => move(x, y) }); b.setAttribute('aria-label', `模型${n} 1 像素`); return b; }));
$('mix').oninput = (e) => { S.mix = e.target.value / 1000; dirty = true; };
$('align').onclick = () => place(); $('turn').onclick = () => figs[S.fig]?.cam && turn(); $('whole').onclick = whole; $('same').onchange = () => place(); $('gaps').onchange = () => openDrawing(sources, $('gaps').checked);
$('clip').onchange = () => { $('time').value = 0; pose(); place(); }; $('time').oninput = () => { pose(); soon(); }; $('time').onchange = () => place();
$('face').onchange = (e) => { S.face = +e.target.value; pose(); figs.forEach((f) => { f.set = false; }); place(); };
$('reffile').onchange = (e) => { if (e.target.files.length) openDrawing([...e.target.files]); e.target.value = ''; };
$('modfile').onchange = (e) => { if (e.target.files.length) openModel(e.target.files[0]); e.target.value = ''; };
$('copy').onclick = async () => {
  const rows = figs.filter((f) => f.score).map((f) => { const p = past?.scores[figs.indexOf(f)]; return `| ${nameOf(f)} | ${SHOWN.map(([k, t]) => (p ? `${t(p[k])} → ${t(f.score[k])}` : t(f.score[k]))).join(' | ')} |`; });
  const text = `${past ? `${past.name} → ` : ''}${model?.name ?? ''}\n\n| 視圖 | 外形重疊 | 輪廓距離 | 色差 ΔE |\n|---|---|---|---|\n${rows.join('\n')}\n`;
  try { await navigator.clipboard.writeText(text); $('copied').textContent = '已複製成表格'; } catch { $('copied').textContent = '瀏覽器不讓這一頁寫剪貼簿'; }
};
for (const t of ['dragover', 'dragleave', 'drop']) document.addEventListener(t, (e) => {
  e.preventDefault(); stage.classList.toggle('over', t === 'dragover');
  if (t !== 'drop') return; const all = [...e.dataTransfer.files], pics = all.filter((f) => f.type.startsWith('image/')), glb = all.find((f) => /\.(glb|gltf|vrm)$/i.test(f.name));
  (async () => { if (pics.length) await openDrawing(pics); if (glb) await openModel(glb); })();
});

// ---- pointer: drag moves the sheet, wheel or two fingers zoom, arrow keys move the model
const hands = new Map(); let gap = 0;
const spot = (e) => { const b = stage.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
const zoom = (x, y, by) => { const z = Math.min(60, Math.max(0.05, at.z * by)), px = at.x + (x - W / 2) / at.z, py = at.y + (y - H / 2) / at.z; S.mark ??= {}; look(px - (x - W / 2) / z, py - (y - H / 2) / z, z); };
view.onpointerdown = (e) => { view.setPointerCapture(e.pointerId); hands.set(e.pointerId, spot(e)); gap = 0; };
view.onpointermove = (e) => {
  const p = hands.get(e.pointerId); if (!p) return; const q = spot(e); hands.set(e.pointerId, q);
  if (hands.size === 1) { S.mark ??= {}; look(at.x - (q[0] - p[0]) / at.z, at.y - (q[1] - p[1]) / at.z, at.z); }
  else { const [a, b] = [...hands.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / gap); gap = d; }
};
view.onpointerup = view.onpointercancel = (e) => { hands.delete(e.pointerId); gap = 0; };
view.addEventListener('wheel', (e) => { e.preventDefault(); zoom(...spot(e), Math.exp(-e.deltaY * 0.0014)); }, { passive: false });
view.tabIndex = 0;
view.onkeydown = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); const s = e.shiftKey ? 10 : 1; move(d[0] * s, d[1] * s); } };
const drag = (e) => { S.mix = Math.min(1, Math.max(0, spot(e)[0] / W)); $('mix').value = S.mix * 1000; dirty = true; };
$('bar').onpointerdown = (e) => { $('bar').setPointerCapture(e.pointerId); $('bar').onpointermove = drag; e.preventDefault(); };
$('bar').onpointerup = $('bar').onpointercancel = () => { $('bar').onpointermove = null; };

// ---- start: the sample of the page, if it has one
press(); sliders(); requestAnimationFrame(tick);
window.__bench = { S, render, figs: () => figs, model: () => model, past: () => past, openDrawing, openModel, place, score, turn, frame, look, iou };
const list = await fetch('data/samples.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
if (!list) { $('samples').hidden = true; note(); } else {
  const fetched = async (s) => {
    const r = await fetch(`data/${s.file}`), read = r.body.getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await read.read(); if (done) break; parts.push(value); n += value.length; say(`載入${s.name}　${Math.min(100, Math.round((n / s.bytes) * 100))}%`); }
    const t = atob(await new Blob(parts).text()), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return { name: s.name, raw: b };
  };
  const pick = async (s) => { try { if (!figs.some((f) => f.name === list.drawing.name)) await openDrawing([{ name: list.drawing.name, blob: await (await fetch(`data/${list.drawing.file}`)).blob() }]); await openModel(await fetched(s)); } catch (e) { console.error(e); say('範例載入失敗，可以改用自己的檔案。'); } };
  $('sample').replaceChildren(...list.models.map((s, i) => make('button', { type: 'button', id: `sample-${i}`, textContent: s.name, onclick: () => pick(s) })));
  await pick(list.models[0]);
}
