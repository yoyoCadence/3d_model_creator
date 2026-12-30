// 鏡面動畫轉盤. Sizes: size.js. The pictures: scenes.js. What the mirrors show is worked out ray by ray in optics.js, for the place the reader looks from. Shapes: parts.js. Surfaces: look.js.
import * as K from '../../kit/index.js';
import sheet from './sheet.js';
import { A, BELT, D, N, RATIO, RS, TAU, Y0, floor, max, min, round, sin } from './size.js';
import * as O from './optics.js';
import * as P from './parts.js';
import { NAMES } from './scenes.js';
import { COL, makeLook } from './look.js';
const { THREE, Model, mesh, clamp, lerp, smooth } = K, NONE = 1e-4;
export function build({ detail = 1 } = {}) {
  const m = new Model(sheet, { detail }), L = makeLook(), V = (...a) => new THREE.Vector3(...a), B = D.base;
  m.block(K.cyl(B.r, 14).translate(0, 5, 0), K.box(130, 14, 90).translate(110, 12, 0), K.cyl(22, 80).translate(0, 19, 0), K.cyl(D.drum.r, 62).translate(0, 118, 0), K.cyl(54, 84).translate(0, 118, 0), K.cyl(D.lamp.r0, 60, { r2: D.lamp.r1 }).translate(0, 314, 0), K.cyl(38, 12).translate(B.x, 99, 0), K.cyl(RS, 54).translate(D.park.x, 5, 0));

  // ---------------------------------------------------------------- what stands still
  m.part('Board', { zh: '木底座', step: 'form', tech: '擠出、車削', explode: [0, -30, 0] }, mesh(P.board(), L.wood), mesh(P.feet(), L.rubber)); m.part('Column', { zh: '車花柱', step: 'form', tech: '車削', explode: [0, 0, 0] }, mesh(P.column(), L.wood), mesh(P.post(), L.wood)); m.part('Spindle', { zh: '軸心', step: 'part', tech: '車削', explode: [0, 0, 0], whole: true, note: '固定不動，轉盤繞著它轉' }, mesh(P.spindle(), L.steel));
  m.part('Holder', { zh: '燭台', step: 'part', tech: '車削、掃掠', explode: [0, 150, 0] }, mesh(P.holder(), L.brass), mesh(P.rod(), L.brass)); const candle = m.part('Candle', { zh: '蠟燭', step: 'detail', tech: '車削', explode: [0, 180, 0], note: '點一下可以點亮，照著圖帶' }, mesh(P.candle(), L.wax), mesh(P.wick(), L.wick)), flame = K.at(mesh(P.flame(), L.flame), [0.6, D.lamp.candle + 1.5, 0], [0, 0, 0], NONE); flame.userData.noShadow = true; candle.add(flame);
  const sh = P.shade(); m.part('Shade', { zh: '燈罩', step: 'form', tech: '車削、畫布貼圖', explode: [0, 230, 0], note: '擋住刺眼的火光，把光往下送' }, mesh(sh.out, L.shade), mesh(sh.inn, L.shadeIn), mesh(sh.trim, L.brass)); m.part('Tray', { zh: '圖帶盤', step: 'detail', tech: '車削', explode: [0, -30, 0], note: '放另一條圖帶' }, mesh(P.tray(), L.tin), mesh(P.trayFelt(), L.felt));

  // ---------------------------------------------------------------- what turns
  const drum = [m.part('Drum', { zh: '轉盤', step: 'form', tech: '車削、畫布貼圖', explode: [0, 40, 0], note: '鐵皮做的，上面開口' }, mesh(P.drum(), L.tin), mesh(P.wrap(), L.wrap), mesh(P.rims(), L.brass)), m.part('Pulley', { zh: '轉盤皮帶輪', step: 'part', tech: '車削', explode: [0, 14, 0] }, mesh(P.pulley(), L.wood), mesh(P.hub(), L.brass)), m.part('Core', { zh: '鏡芯', step: 'part', tech: '擠出', explode: [0, 110, 0], note: '十二角柱，每一面貼一片鏡子' }, mesh(P.core(), L.wood), mesh(P.cover(), L.tin), mesh(P.label(), L.label))], glass = mesh(P.glass(), L.glass), mirrors = m.part('Mirrors', { zh: '十二面鏡子', step: 'part', tech: '逐點算反射', explode: [0, 110, 0], note: `離中心 ${A.toFixed(1)} 公釐，正好是圖帶半徑的一半` }, mesh(P.plates(), L.silver), glass, mesh(P.beads(), L.brass)); drum.push(mirrors);
  const sg = P.strip(), strips = NAMES.map((zh, k) => m.part(`Strip${k + 1}`, { zh: `圖帶：${zh}`, step: 'detail', tech: '畫布貼圖', explode: [0, k ? 40 : 75, 0], note: '十二格，最後一格接回第一格', at: k ? [D.park.x, D.park.y, 0] : [0, Y0, 0] }, mesh(sg.pictures, L.strips[k]), mesh(sg.back, L.backs[k]), mesh(sg.edges, L.paper)));
  const wheel = m.part('Wheel', { zh: '搖輪', step: 'part', tech: '車削、擠出', explode: [40, 30, 0], at: [B.x, 0, 0], note: '轉一圈，轉盤轉一圈半' }, mesh(P.wheel(), L.wood), mesh(P.pin(), L.brass)), knob = m.part('Knob', { zh: '搖把', step: 'detail', tech: '車削', explode: [40, 60, 0], at: [B.x + D.wheel.arm, 0, 0] }, mesh(P.knob(), L.wood)); m.part('Belt', { zh: '皮帶', step: 'part', tech: '掃掠', explode: [20, 22, 0], whole: true }, mesh(P.belt(), L.belt)); const joint = m.part('Joint', { zh: '皮帶扣', step: 'detail', tech: '圓角方盒', explode: [20, 22, 0], whole: true, at: [0, D.belt, -BELT.r1] }, mesh(P.joint(), L.joint));
  const ray = m.part('Rays', { zh: '光線', step: 'detail', tech: '掃掠', explode: [0, 0, 0], whole: true, note: '從圖帶到鏡子，再到你的眼睛' }, mesh(P.rays(), L.ray), mesh(P.behind(), L.dash), mesh(P.ghost(), L.strips[0])); ray.children.forEach((c) => { c.userData.noShadow = true; });

  // ================================================================ the mirrors: painted just before they are drawn, for the camera that draws them
  const px = new Uint8ClampedArray(COL[0] * N * COL[1] * 4), inv = new THREE.Matrix4(), eye = V(), dir = V(), old = { key: '' }; let light = 0.92; for (let i = 0; i < px.length; i += 4) px.set([143, 154, 156, 255], i); const ctx = L.view.getContext('2d'); let picture = null; const state = { in: 0, lift: 0 };
  glass.onBeforeRender = (_r, _s, camera) => {
    inv.copy(glass.matrixWorld).invert(); const flat = camera.isOrthographicCamera; eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inv); dir.set(0, 0, -1).transformDirection(camera.matrixWorld).transformDirection(inv); const key = [...eye.toArray(), ...(flat ? dir.toArray() : [])].map((v) => v.toFixed(3)).join() + state.in + state.lift.toFixed(2) + light; if (key === old.key) return; old.key = key;
    const e = eye.toArray(), d = dir.toArray(), W = COL[0] * N; for (let k = 0; k < N; k++) if (flat ? d[0] * O.faces[k].n[0] + d[2] * O.faces[k].n[2] < 0 : O.seen(e, k)) O.paint(px, COL[0], COL[1], k, flat ? null : e, d, L.film[state.in], state.lift, light, k * COL[0], W);
    picture ??= ctx.createImageData(W, COL[1]); picture.data.set(px); ctx.putImageData(picture, 0, 0); L.seen.needsUpdate = true;
  };

  // ================================================================ one state, one function
  // turn: angle of the drum · swap: 0 clown in the drum … 1 cat in the drum · rays 0-1 · fire 0-1 · time
  const rest = () => ({ turn: 0, swap: 0, rays: 0, fire: 0, time: 0, film: false }); let Q = rest(), G = rest(); const wipe = m.reset.bind(m); m.reset = () => { Q = rest(); G = rest(); wipe(); };
  const HIGH = [D.lamp.top + 14, D.lamp.top + 84], UPS = HIGH[0] - Y0, way = (k, out) => { // one strip on its way out of the drum (k = 0 … 1) over the lamp to the tray, or the other way for 1 - k
    const y = out ? HIGH[1] : HIGH[0], a = smooth(0, 0.34, k), b = smooth(0.3, 0.7, k), c = smooth(0.66, 1, k); return [lerp(0, D.park.x, b), k < 0.5 ? lerp(Y0, y, a) : lerp(y, D.park.y, c), 0]; };
  function apply(q) {
    for (const g of drum) g.rotation.y = q.turn; wheel.rotation.y = q.turn / RATIO; const c = q.turn / RATIO; knob.position.set(B.x + D.wheel.arm * Math.cos(c), 0, -D.wheel.arm * sin(c)); { const s = 0.0001 - q.turn * BELT.r1 / BELT.L, [x, z] = BELT.at(s), [x2, z2] = BELT.at(s + 0.004); joint.position.set(x, D.belt, z); joint.rotation.y = Math.atan2(-(z2 - z), x2 - x); }
    // both strips rise, pass one above the other, and go down
    const e = clamp(q.swap), k0 = e, k1 = 1 - e; strips[0].position.set(...way(k0, true)); strips[1].position.set(...way(k1, false)); strips[0].rotation.y = k0 > 0.5 ? 0 : q.turn; strips[1].rotation.y = k1 < 0.5 ? q.turn : 0; const y0 = strips[0].position.y - Y0, y1 = strips[1].position.y - Y0; if (k0 < 0.3 && y0 < 90) { state.in = 0; state.lift = y0; } else if (k1 < 0.3 && y1 < 90) { state.in = 1; state.lift = y1; } else { state.in = 0; state.lift = 400; }
    ray.scale.setScalar(q.rays > 0.01 ? 1 : NONE); if (q.rays <= 0.01) ray.position.set(0, 150, 0); else ray.position.set(0, 0, 0); const f = q.fire > 0.01; flame.scale.set(...(f ? [1, 1 + 0.07 * sin(q.time * 9) + 0.04 * sin(q.time * 23), 1].map((v) => v * smooth(0, 1, q.fire)) : [NONE, NONE, NONE])); flame.rotation.z = f ? 0.06 * sin(q.time * 5.3) : 0;
  }
  const run = (q) => { Object.assign(Q, q); apply(Q); }, play = (q) => { Object.assign(Q, rest(), q, { film: true }); G = { ...Q }; apply(Q); };
  /** Turns made after t seconds when the speed goes up from a, holds until b and is down at c; tops is the speed (turns a second). */
  const roll = (t, a0, a, b, c, top) => { const up = (x) => x * x * x - x * x * x * x / 2, x = t - a0; if (x <= 0) return 0; const u = a - a0, A1 = top * u / 2; if (t <= a) return top * u * up(x / u); if (t <= b) return A1 + top * (t - a); const w = c - b, k = min(1, (t - b) / w); return A1 + top * (b - a) + top * w * (k - up(k)); };
  { const T = 13, a0 = 0.4, a = 3.2, b = 8.6, c = 12.4, whole = (a - a0) / 2 + (b - a) + (c - b) / 2, top = 9 / whole; m.motion('Spin', { zh: '搖起來看', period: T, loop: false, fps: 24, trigger: ['Wheel', 'Knob'], hint: `一秒 ${(top * N).toFixed(0)} 張圖，小丑就在正中央拋球`, sounds: Array.from({ length: 15 }, (_, i) => ({ t: 0.6 + i * 0.78, kind: 'whirr', gain: 0.18 })) }, (t) => play({ turn: t >= c ? 0 : TAU * roll(t, a0, a, b, c, top), time: t })); }
  { const T = 15, HOLD = 0.55; m.motion('Steps', { zh: '從一格一格到動起來', period: T, loop: false, fps: 24, trigger: ['Drum'], hint: '先一次轉一面鏡子，看得出是十二張不同的圖；再越轉越快，連成動作', sounds: Array.from({ length: N }, (_, i) => ({ t: 0.5 + i * HOLD, kind: 'click', gain: 0.4 })) }, (t) => { const x = max(0, t - 0.4), i = min(N, floor(x / HOLD)), s = i >= N ? N : i + smooth(0, 0.42, x / HOLD - i), t1 = 0.4 + N * HOLD, more = 5 * smoother(clamp((t - t1) / 7)); play({ turn: t > T - 0.5 ? 0 : (s / N + more) * TAU, time: t }); }); }
  { const T = 17, one = 3.4; m.motion('Swap', { zh: '換另一條圖帶', period: T, loop: false, fps: 20, trigger: ['Tray', 'Strip1', 'Strip2'], hint: '圖帶從上面抽出來，另一條套下去，轉起來換成貓跳過毛線球', sounds: [{ t: 0.4, kind: 'slide', gain: 0.6 }, { t: 0.3 + one, kind: 'clack', gain: 0.4 }, { t: 12.6, kind: 'slide', gain: 0.6 }, { t: 12.6 + one, kind: 'clack', gain: 0.4 }] }, (t) => { const k = clamp((t - 0.3) / one) - clamp((t - 12.6) / one), r = roll(t, 4, 5.8, 9.4, 12.2, 1); play({ swap: k, turn: t >= 12.2 ? 0 : TAU * r * 6 / roll(13, 4, 5.8, 9.4, 12.2, 1), time: t }); }); }

  // ================================================================ by hand
  let turn = 0, speed = 0, clock = 0, told = '', hush = 0;
  m.control('Speed', { zh: '搖快一點', part: ['Wheel', 'Knob', 'Drum', 'Belt'], kind: 'slide', hint: '往右拉越搖越快' }, () => run({}));
  m.control('Swap', { zh: '換圖帶', part: ['Tray', 'Strip1', 'Strip2'], kind: 'toggle', time: 3.4, names: ['換成貓', '換成小丑'], sound: 'slide', sound2: 'clack' }, (v) => run({ swap: max(G.swap, v) }));
  m.control('Fire', { zh: '蠟燭', part: ['Candle', 'Shade', 'Holder'], kind: 'toggle', time: 0.5, names: ['點亮', '吹熄'], sound: 'pop' }, (v) => { L.shade.emissiveIntensity = 0.55 * v; L.shadeIn.emissiveIntensity = 1.1 * v; light = 0.92 + 0.14 * v; run({ fire: max(G.fire, v) }); });
  m.control('Rays', { zh: '光怎麼走', part: ['Mirrors', 'Core'], kind: 'toggle', time: 0.3, names: ['顯示', '收起'], sound: 'note', hint: '橘線從圖帶到鏡子再到眼睛；切開來看，藍色虛線指向正中央的像' }, (v) => run({ rays: max(G.rays, v) }));
  m.play({ zh: '拉「搖快一點」，看幾時從一張一張變成會動；可以換圖帶、點蠟燭' }, (dt, { values: v }) => {
    dt = min(dt, 0.05); clock += dt; const o = [], stuck = v.Swap > 0.001 && v.Swap < 0.999; if (G.film) { turn = 0; speed = 0; return o; } const want = stuck ? 0 : v.Speed * 1.5; speed += (want - speed) * (1 - Math.exp(-dt / (want > speed ? 0.5 : 0.8))); if (want === 0 && speed < 0.004) speed = 0; if (stuck) speed = 0; turn += speed * TAU * dt; if (turn > 0 || v.Fire > 0) run({ turn, time: clock });
    if (speed > 0.15 && clock > hush) { o.push({ kind: 'whirr', gain: 0.08 + 0.12 * speed }); hush = clock + 0.8; } const n = round(speed * N * 2) / 2, text = speed < 0.03 ? '停著：每面鏡子裡是不同的一格\n拉「搖快一點」讓它動起來' : `每秒 ${n.toFixed(1)} 張圖\n${n < 5 ? '還看得出是一張一張' : n < 10 ? '開始連起來了' : `動起來了：${NAMES[v.Swap > 0.5 ? 1 : 0]}`}`; if (text !== told) { told = text; o.push({ kind: 'tell', text, tone: n >= 10 ? 'ok' : 'warn' }); } return o;
  });
  apply(rest()); { const c = new THREE.PerspectiveCamera(); c.position.set(0, 640, 760); c.lookAt(0, 160, 0); c.updateMatrixWorld(); glass.onBeforeRender(null, null, c); }   // a first picture, also the one that goes into the GLB
  m.test = { apply: play, rest, glass, state, UPS }; return m;
}
const smoother = (u) => u * u * u * (u * (6 * u - 15) + 10);
