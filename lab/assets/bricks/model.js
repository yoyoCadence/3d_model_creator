// 積木燈塔: about 400 bricks from the part library (bricks.js), laid out by design.js, checked and ordered by plan.js, taken apart by fall.js.
import * as K from '../../kit/index.js';
import sheet, { D } from './sheet.js';
import { T, geometry, leaf, LEAF, MM } from './bricks.js';
import { design } from './design.js';
import { check, order, schedule, bezier, along, press, TRAVEL } from './plan.js';
import { setup, home, MATS, QUARTER } from './scatter.js';
const { THREE, mat, mesh, TAU, smooth, clamp } = K, HOVER = 11, GLOW = 0.55;

// one line per assembly: name, step, how it is made, where it goes in the exploded view, [when it is built: from, to]
const PARTS = {
  Sea: ['海面底板', 'form', '凸點底板', [0, 0, 0], [0, 0]],
  Rock1: ['岩石第一層', 'form', '規則：鋪滿一層並錯縫，邊緣自動換成斜磚', [0, 24, 0], [0, 1]], Rock2: ['岩石第二層與海蝕洞', 'form', '規則：同上，洞口是拱磚', [0, 56, 0], [1, 1.8]], Rock3: ['岩石第三層', 'form', '規則：同上', [0, 88, 0], [1.8, 2.3]],
  Core: ['塔心圓柱', 'part', '車削圓磚', [-88, 128, 0], [2.3, 5]], TowerFoot: ['塔基與門廊', 'form', '擠出圓環磚、圓錐環', [0, 128, 0], [2.3, 3.2]], TowerDoor: ['塔門', 'part', '框與門扇', [0, 128, 46], [2.5, 2.6]],
  ShaftLow: ['塔身下段', 'form', '圓環磚，每圈錯縫', [0, 166, 0], [3.2, 4.2]], ShaftHigh: ['塔身上段', 'form', '圓環磚，每圈錯縫', [0, 206, 0], [4.2, 5.2]], Gallery: ['迴廊與欄杆', 'part', '擠出＋掃掠', [0, 246, 0], [5.2, 6]],
  Lamp: ['旋轉燈', 'part', '車削菲涅耳透鏡', [0, 286, 0], [6.1, 6.2]], Lantern: ['透明燈室與塔頂', 'part', '圓弧玻璃框＋車削屋頂', [0, 334, 0], [6.3, 6.6]],
  Cottage: ['小屋牆面與窗', 'part', '規則：四角交錯砌牆', [52, 104, 0], [2.5, 4]], CottageDoor: ['小屋門', 'part', '框與門扇', [52, 104, 40], [2.5, 2.6]], Chimney: ['煙囪', 'part', '疊磚', [100, 104, 0], [2.7, 4.1]], Inside: ['屋內家具', 'detail', '疊磚', [52, 104, 0], [3.5, 3.7]], Roof: ['可掀開的屋頂', 'part', '斜磚錯縫', [52, 176, 0], [4.2, 5.1]],
  Jetty: ['棧橋', 'part', '疊磚', [0, 46, 52], [3, 3.8]], Gull: ['海鷗', 'detail', '放樣', [0, 84, 60], [6.2, 6.2]], Boat: ['小船', 'part', '疊磚，船首放樣', [46, 40, 62], [5, 5.8]], Water: ['浪與泡沫', 'detail', '薄片與浪花磚', [0, 12, 0], [4.6, 6.1]], Garden: ['草叢、圍籬與石階', 'detail', '薄片與草', [0, 122, 0], [3.5, 4.2]],
};

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), q = (k) => m.n(k, 6), list = design(), rules = check(list);
  if (rules.bad.length) throw new Error(`this cannot be built:\n${rules.bad.slice(0, 8).join('\n')}`);

  // ---------------------------------------------------------------- plastics: gloss with the faint unevenness of a moulded face; two batches of every colour
  const face = (repeat) => K.bump('rough', { size: 256, strength: 0.16, repeat }, 6, 5, 3), hex = Object.fromEntries(sheet.palette.map((c) => [c.key, c.hex]));
  const abs = (c, o = {}) => mat.plastic(c, { roughness: 0.4, clearcoat: 0.32, clearcoatRoughness: 0.2, envMapIntensity: 0.82, normalMap: face([1, 1]), ...o }), batch = (c, k) => { const x = new THREE.Color(c), h = x.getHSL({}); return x.setHSL(h.h, h.s * (1 - k * 0.015), clamp(h.l * (1 + k * 0.045), 0, 0.96)); };
  const plastics = {}; for (const c of ['white', 'red', 'stone', 'rock', 'sea', 'wood', 'green', 'yellow']) plastics[c] = [-1, 1].map((k) => abs(batch(hex[c], k)));
  plastics.aqua = [mat.pane('#7fcfe6', { opacity: 0.66, roughness: 0.12, depthWrite: true, side: THREE.FrontSide, envMapIntensity: 1.1 })]; plastics.clear = [mat.pane('#dff1f5', { opacity: 0.2, side: THREE.FrontSide })];
  const lamp = abs('#f7b733', { emissive: '#ff9d1e', emissiveIntensity: GLOW, roughness: 0.14 }); plastics.lamp = [lamp];
  const shapes = new Map(), shape = (t) => shapes.get(t) ?? shapes.set(t, geometry(t, q)).get(t), r = K.rng(77);

  // ---------------------------------------------------------------- rough masses, from the sheet's numbers
  const W = D.tower, C = D.cottage, X = 8, Y = (n) => (n + 1) * 3.2, slab = (x0, x1, z0, z1, y0, y1) => K.xf(K.box((x1 - x0) * X, Y(y1) - Y(y0), (z1 - z0) * X), { p: [(x0 + x1) / 2 * X, (Y(y0) + Y(y1)) / 2, (z0 + z1) / 2 * X] }), turned = (y, h, a, b) => K.xf(K.cyl(a * X, h * 3.2, { r2: b * X, seg: 40 }), { p: [W.x * X, Y(y), W.z * X] });
  m.block(slab(-14, 14, -10, 10, -1, 0), slab(-11, 11, -9, 3, 0, 3), slab(-10, 10, -8, 2, 3, 6), slab(-10, 0, -7, 1, 6, 9), turned(9, 9, 4, 4), turned(18, 9, 4, 3), turned(27, 36, 3, 3), turned(63, 3, 3, 4), turned(66, 1, 4.4, 4.4), turned(67, 13, 2, 2), turned(80, 12, 2.75, 0.4), slab(C.x, C.x + 8, C.z, C.z + 6, 6, 18), slab(C.x, C.x + 8, C.z - 1, C.z + 7, 18, 25), slab(C.x, C.x + 8, C.z + 1, C.z + 5, 25, 31), slab(9, 11, -5, -3, 6, 33), slab(1, 4, 3, 10, 0, 5), slab(5, 13, 5, 9, 1, 7));

  // ---------------------------------------------------------------- one node per brick, grouped by assembly
  const pivots = { Lamp: [W.x * 8, 0, W.z * 8], Boat: [D.boat.x * 8, Y(1) + 1.9, D.boat.z * 8], Roof: [(C.x + 4) * 8, Y(C.roofY), (C.z + 3) * 8], Lantern: [W.x * 8, Y(W.glass.y), W.z * 8] }, hub = {}, leaves = {};
  for (const [name, [zh, step, tech, explode]] of Object.entries(PARTS)) hub[name] = m.part(name, { zh, step, tech, explode, at: pivots[name] ?? null });
  const bricks = list.map((b) => {
    const node = new THREE.Group(), pick = (c) => K.THREE.MathUtils && plastics[c][Math.floor(r() * plastics[c].length)], own = pick(b.c); node.name = `b${b.id}`; let one = null; const g = shape(b.t);
    for (const [c, geo] of Object.entries(g)) one = mesh(geo, c === 'own' ? own : pick(c)); const o = Object.keys(g).length === 1 && !b.t.startsWith('door') ? one : node; if (o === node) for (const [c, geo] of Object.entries(g)) node.add(mesh(geo, c === 'own' ? own : pick(c))); o.name = node.name;
    if (b.t.startsWith('door')) { const l = new THREE.Group(), p = leaf(q); l.name = `${b.part}_leaf`; l.add(mesh(p.wood, pick('wood')), mesh(p.yellow, pick('yellow'))); l.position.set(...LEAF); node.add(l); leaves[b.part] = l; }
    const at = pivots[b.part] ?? [0, 0, 0], p = home(b).map((v, k) => v - at[k]); o.position.set(...p); o.quaternion.set(...QUARTER[b.r]); hub[b.part].add(o); const k = T(b.t);
    return { o, at, home: o.position.clone(), turned: o.quaternion.clone(), mid: new THREE.Vector3(...k.lo.map((v, i) => (v + k.hi[i]) / 2)), size: Math.hypot(...k.lo.map((v, i) => (k.hi[i] - v) / 2)) };
  });

  // ---------------------------------------------------------------- the heap (end of Break = start of Build)
  const S = setup(list), centre = (b, p, quat) => b.mid.clone().applyQuaternion(quat).add(p);
  S.rest.forEach((s, i) => { if (!s) return; const b = bricks[i]; b.lie = new THREE.Vector3(...s.p); b.lieQ = new THREE.Quaternion(...s.q); });

  // ---------------------------------------------------------------- the building order and every flight
  const span = {}; for (const b of list) { const s = (span[b.part] ??= [1e9, -1e9]); s[0] = Math.min(s[0], b.y); s[1] = Math.max(s[1], b.y); }
  const rank = (b) => { const [a, z] = PARTS[b.part][4], [y0, y1] = span[b.part]; return a + (z - a) * ((b.y - y0) / (y1 - y0 + 3) + (b.x * 0.7 + b.z + 30) / 60 * 3 / (y1 - y0 + 3)); }; // course by course, each course in a sweep
  const line = order(list, rank), groups = Object.fromEntries(Object.entries(MATS).map(([k, v]) => [k, [v.dx, v.dy, v.dz]])); line.seq = line.seq.filter((i) => list[i].y >= 0); for (const u of line.under) for (let k = u.length - 1; k >= 0; k--) if (list[u[k]].y < 0) u.splice(k, 1);
  const world = (b) => b.home.clone().add(new THREE.Vector3(...b.at)), plan = schedule(list, line, { groups, hover: HOVER, from: (i) => centre(bricks[i], bricks[i].lie, bricks[i].lieQ).toArray(), to: (i) => centre(bricks[i], world(bricks[i]), bricks[i].turned).toArray(), size: (i) => bricks[i].size, pace: (k, n) => 0.064 + 0.34 * Math.exp(-k / 3.5) + 0.12 * smooth(n - 14, n, k) });
  const LIGHT = plan.end + 0.35, period = Math.ceil((LIGHT + 4) * 10) / 10, v = new THREE.Vector3(), w = new THREE.Quaternion(), carried = (p) => MATS[p] && hub[p];
  let whole = true; // is the lighthouse standing? decides what a click on a brick does

  /** The way of an assembly from its mat (k = 0) to its place (k = 1): up, over, down. */
  function carry(name, k, side = 1) { const M = MATS[name], up = smooth(0, 0.42, k), over = smooth(0.2, 0.78, k), down = clamp((k - 0.72) / 0.28), top = Math.max(0, -M.dy) + 46, y = k < 0.72 ? M.dy + (top - M.dy + 0) * up : press(TRAVEL + (1 - TRAVEL) * smooth(0, 1, down) ** 0.8, top); hub[name].position.set(bricksAt(name)[0] + M.dx * (1 - over), bricksAt(name)[1] + (k < 0.72 ? Math.min(y, top) : y), bricksAt(name)[2] + M.dz * (1 - over)); }
  const bricksAt = (name) => pivots[name], sail = (t, k) => hub.Boat.rotation.set(0.034 * k * Math.sin(TAU * t / 4), 0, 0.02 * k * Math.sin(TAU * t / 2.6667 + 0.9 * Math.sin(TAU * t / 8)));
  function shine(turns, k) { hub.Lamp.rotation.y = turns * TAU; lamp.emissiveIntensity = GLOW + 1.6 * k; }

  // ---------------------------------------------------------------- Build
  const snaps = plan.fly.map((f, i) => f && { t: f.t0 + (f.t1 - f.t0) * (TRAVEL + (1 - TRAVEL) * 0.84), i }).filter(Boolean).sort((a, b) => a.t - b.t), sounds = []; let last = -1;
  for (const s of snaps) { if (s.t - last < 0.1) continue; last = s.t; const big = clamp(bricks[s.i].size / 22, 0.3, 1), n = Math.floor(r() * 5); sounds.push({ t: s.t, kind: n < 3 ? 'snap' : n === 3 ? 'click' : 'clack', gain: (n === 4 ? 0.16 : 0.24) * (0.6 + 0.5 * big) * (0.75 + 0.5 * r()) }); }
  for (const s of Object.values(plan.sets)) sounds.push({ t: s.t0 + 0.1, kind: 'slide', gain: 0.4 }, { t: s.t1 - 0.12, kind: 'clack', gain: 0.8 }); [523, 659, 784, 1047].forEach((f, i) => sounds.push({ t: LIGHT + i * 0.16, kind: 'note', f, gain: 0.45 }));
  m.motion('Build', { zh: '一鍵拼裝', period, loop: false, trigger: Object.keys(PARTS), sounds, hint: '每一塊都照真的順序拼上去', when: (x) => !(x.Roof > 0.01), why: '先把屋頂蓋回去' }, (t) => {
    whole = t >= period - 1e-3; for (const [name, s] of Object.entries(plan.sets)) { const k = clamp((t - s.t0) / (s.t1 - s.t0)); carry(name, k); }
    bricks.forEach((b, i) => {
      const f = plan.fly[i]; if (!f || t >= f.t1) return; const M = MATS[list[i].part], dx = b.at[0] + (M?.dx ?? 0), dy = b.at[1] + (M?.dy ?? 0), dz = b.at[2] + (M?.dz ?? 0); // the group stands at its mat while bricks still arrive
      if (t <= f.t0) { b.o.position.set(b.lie.x - dx, b.lie.y - dy, b.lie.z - dz); b.o.quaternion.copy(b.lieQ); return; }
      const u = (t - f.t0) / (f.t1 - f.t0), s = along(u), c = bezier(f.c, s); w.slerpQuaternions(b.lieQ, b.turned, smooth(0.2, 0.86, s)); v.copy(b.mid).applyQuaternion(w); b.o.quaternion.copy(w); b.o.position.set(c[0] - v.x - dx, c[1] - v.y - dy - HOVER * (u > TRAVEL ? 1 : 0) + (u > TRAVEL ? press(u, HOVER) : 0), c[2] - v.z - dz);
    });
    const k = clamp((t - LIGHT) / (period - LIGHT)); shine(k * k * 2, smooth(0, 0.12, k)); sail(k * 4, smooth(0, 0.3, k) * smooth(1, 0.8, k));
  });

  // ---------------------------------------------------------------- Break: the table gets a thump, then the simulated fall
  const JOLT = 0.32, sim = S.sim, T2 = (sim.frames - 1) * sim.dt, fall = JOLT + T2, A = new THREE.Quaternion(), noises = [{ t: 0.02, kind: 'thud', gain: 1 }, { t: JOLT, kind: 'clack', gain: 0.9 }, { t: JOLT + 0.05, kind: 'snap', gain: 0.8 }]; let prev = 0;
  for (const [t, g] of sim.events.sort((a, b) => a[0] - b[0])) if (t - prev > 0.035) { prev = t; noises.push({ t: JOLT + t, kind: r() < 0.6 ? 'clack' : 'click', gain: 0.1 + 0.32 * g * r() }); }
  m.motion('Break', { zh: '拆散', period: fall, loop: false, trigger: Object.keys(PARTS), sounds: noises, when: (x) => whole && !(x.Roof > 0.01), why: '先拼好（屋頂也要蓋回去），才有得拆' }, (t) => {
    whole = t < fall - 1e-3; const s = Math.max(0, t - JOLT), f = Math.min(sim.frames - 2, Math.floor(s / sim.dt)), k = clamp(s / sim.dt - f), slide = smooth(0.5, 0.86, s / T2), settle = smooth(0.74, 0.98, s / T2), hop = Math.sin(clamp(t / JOLT) * Math.PI), sway = (t < JOLT ? Math.sin(t * 38) * t / JOLT : 0); shine(0, 0);
    S.idx.forEach((i, n) => {
      const b = bricks[i], o = b.o, a = sim.table[n], j = f * 7; if (t <= JOLT) { const h = b.home.y + b.at[1]; o.position.y += hop * 1.6; o.position.x += sway * 3.2 * (h / 260) ** 1.4; return; }
      if (t >= fall) { o.position.copy(b.lie); o.quaternion.copy(b.lieQ); } else { o.position.set(a[j] + (a[j + 7] - a[j]) * k, a[j + 1] + (a[j + 8] - a[j + 1]) * k, a[j + 2] + (a[j + 9] - a[j + 2]) * k); const px = o.position; px.x += (b.lie.x - px.x) * slide; px.z += (b.lie.z - px.z) * slide; px.y += (b.lie.y - px.y) * settle; o.quaternion.set(a[j + 3], a[j + 4], a[j + 5], a[j + 6]).slerp(A.set(a[j + 10], a[j + 11], a[j + 12], a[j + 13]), k).slerp(b.lieQ, settle); } o.position.x -= b.at[0]; o.position.y -= b.at[1]; o.position.z -= b.at[2];
    });
  });

  // ---------------------------------------------------------------- the finished lighthouse at work
  m.motion('Light', { zh: '燈塔轉燈', period: 8, when: () => whole, why: '先把燈塔拼起來' }, (t) => { whole = true; shine(t / 4, 1); sail(t, 1); });
  // the page asks these lists who reacts to a click: a heap builds, a standing lighthouse falls; doors and roof only work on a finished house
  const find = (n) => m.motions.find((x) => x.name === n), all = Object.keys(PARTS), live = (o, key, fn) => Object.defineProperty(o, key, { get: fn, enumerable: true });
  const door = (name, zh) => { m.control(name, { zh, time: 0.7, sound: 'click', sound2: 'thud', names: ['打開', '關上'], when: () => whole, why: '先把燈塔拼起來' }, (x) => { leaves[name].rotation.y = -1.85 * x * (2 - x); }); live(m.controls[m.controls.length - 1], 'part', () => (whole ? [name] : [])); };
  door('CottageDoor', '小屋的門'); door('TowerDoor', '燈塔的門');
  m.control('Roof', { zh: '小屋的屋頂', time: 1.7, sound: 'pop', sound2: 'clack', names: ['整個掀起來', '蓋回去'], when: () => whole, why: '先把燈塔拼起來' }, (x) => { if (x <= 0) return; const g = hub.Roof.position, p = g.clone(); carry('Roof', 1 - x); g.sub(new THREE.Vector3(...pivots.Roof)).add(p); });
  live(m.controls[m.controls.length - 1], 'part', () => (whole ? ['Roof'] : [])); live(find('Build'), 'trigger', () => (whole ? [] : all)); live(find('Break'), 'trigger', () => (whole ? all : []));
  m.facts = { ...rules, chunks: S.report, sets: plan.sets, period, fall, worst: Math.max(...plan.fly.filter(Boolean).map((f) => f.cost)), crowded: plan.fly.filter((f) => f && f.cost > 15).length };
  return m;
}
