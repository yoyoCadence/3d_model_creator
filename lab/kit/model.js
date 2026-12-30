// The container every asset's build() returns. It knows which design step each piece belongs to, how it was made,
// where it goes when the model is pulled apart, and how it moves.
import * as THREE from 'three';

/** Steps of the design process, in order. A piece is shown from its own step onward ('block' only in its own step). */
export const STEPS = ['sheet', 'block', 'form', 'part', 'detail', 'final'];
export const STEP_NAMES = { sheet: '三視圖', block: '粗形', form: '主體', part: '零件', detail: '細節', final: '上材質' };

export class Model {
  constructor(sheet, { detail = 1 } = {}) {
    this.sheet = sheet; this.detail = detail; this.parts = []; this.motions = []; this.controls = []; this.values = {}; this.live = null;
    this.root = new THREE.Group(); this.root.name = sheet.id;
    this.rig = new THREE.Group(); this.rig.name = 'Rig'; this.root.add(this.rig); // move this to move the whole object
  }
  /** Segment count scaled by the detail level. */
  n(count, min = 3) { return Math.max(min, Math.round(count * this.detail)); }
  /**
   * Adds a named piece and returns its inner group (animate that one; the outer one belongs to the exploded view).
   *   name     English, unique, used as the node name in the GLB
   *   zh       name shown in the lab
   *   step     'block' | 'form' | 'part' | 'detail'
   *   tech     how it was made, in a few words (放樣, 車削, 擠出, 掃掠, 距離場, 陣列 …)
   *   explode  [x, y, z] offset in units for the exploded view; default: away from the middle
   *   at       optional position of the inner group (its pivot)
   *   whole    true: not cut in the section view (shafts, bolts, balls: the drafting convention)
   */
  part(name, { zh = name, step = 'part', tech = '', explode = null, note = '', at = null, whole = false } = {}, ...objects) {
    const outer = new THREE.Group(), inner = new THREE.Group(); outer.name = `${name}_x`; inner.name = name; outer.add(inner); this.rig.add(outer);
    if (at) inner.position.set(...at);
    for (const o of objects.flat()) if (o) inner.add(o);
    const p = { name, zh, step, tech, note, whole, explode: explode && new THREE.Vector3(...explode), outer, inner }; outer.userData.part = p.name; this.parts.push(p); return inner;
  }
  /** Rough masses for the 粗形 step: plain geometries in clay, straight from the sheet's numbers. */
  block(...geos) { return this.part('Blockout', { zh: '粗形', step: 'block', tech: '基本形' }, geos.flat(9).map((g) => mesh(g, CLAY))); }
  /**
   * A motion. fn(t) sets absolute positions / rotations / scales of groups or bones, t in seconds from 0 to period; fn(0) must equal
   * fn(period) when loop is true. Only node transforms: that is what can be baked into a GLB clip. At rest nothing has been called.
   *   trigger  part name(s) a visitor may click to start it (the knob of a machine)
   *   runs     number of different outcomes: fn(t, run) gets run = 0 … runs-1, a new one every time it is started; each is its own GLB clip
   *   sounds   [{ t, kind, f, gain }], kinds in kit/sound.js. A function (run) => list is fine too
   *   when/why like a control: when (values) => false the motion does not start and the page shows `why`
   *   leaves   { control: value } set when a non-looping motion has ended (the coin is used up: { Coin: 0 })
   *   hint     one short line shown next to the button
   */
  motion(name, { zh = name, period = 4, loop = true, trigger = null, runs = 1, sounds = null, when = null, why = '', leaves = null, hint = '', fps = 20 } = {}, fn) { this.motions.push({ name, zh, period, loop, trigger: [trigger].flat().filter(Boolean), runs, sounds, when, why, leaves, hint, fps, fn }); }
  /**
   * Something a visitor works by hand, and that stays the way it was left. All controls act together, on top of a motion.
   * fn(v, values) poses the nodes for the value v; fn(0) must be the rest pose. values holds the current value of every control.
   *   kind   'toggle'  a click moves v between 0 and 1 (plug, door, switch, valve)
   *          'press'   v is 1 while held down (button, key)
   *          'step'    every click or wheel notch adds 1, v is unbounded and eased (scroll wheel, selector, dial). steps: n = v goes 0…n and the click after n returns to 0
   *          'slide'   v in 0..1 follows a slider or a vertical drag on the part (stroke, throttle)
   *   part   part name(s) that react to the pointer; default: the control's own name
   *   time   seconds a toggle or step takes
   *   when   (values) => true while it can be worked; otherwise the page shows `why` (an interlock: lid first, coin first)
   *   sound  kind at the start, sound2 kind at the end (kit/sound.js)
   *   names  words for the button: ['打開', '關上']
   * A control may also set emissiveIntensity on its own materials (lamps, LEDs, screens); that part is seen in the page, not in the GLB.
   */
  control(name, { zh = name, part = name, kind = 'toggle', time = 0.6, steps = 0, when = null, why = '', sound = null, sound2 = null, names = null, hint = '' } = {}, fn) { this.controls.push({ name, zh, part: [part].flat(), kind, time, steps, when, why, sound, sound2, names, hint, fn }); this.values[name] = 0; }
  /**
   * For things that must run on their own in the page (a game on a screen, a simulation): tick(dt, input) is called every frame while the
   * asset is open. input: { keys: Set of KeyboardEvent.code, pressed: Set (this frame only), values }. Return [{ kind, f, gain }] to make a sound; { kind: 'stop' } ends the running motion (a hand took over); { kind: 'tell', text: 'state\nnumbers', tone: 'ok' | 'warn' | 'bad' } writes the state and the readings over the stage, where a phone can read them (send it whenever it changes, two or three short lines). zh: how to play. Page only, never in the GLB.
   */
  play(opts, tick) { this.live = { zh: '', keys: [], ...opts, tick }; }

  /** Called once by the lab after build(). */
  finish() {
    this.root.updateMatrixWorld(true);
    const all = new THREE.Box3(), box = new THREE.Box3(), c = new THREE.Vector3();
    for (const p of this.parts) if (p.step !== 'block') all.expandByObject(p.outer, true);
    const mid = all.getCenter(new THREE.Vector3()), size = all.getSize(new THREE.Vector3()).length();
    for (const p of this.parts) if (!p.explode) { box.setFromObject(p.outer, true); p.explode = p.step === 'block' ? new THREE.Vector3() : box.getCenter(c).clone().sub(mid).multiplyScalar(0.9); if (p.explode.length() > size * 0.5) p.explode.setLength(size * 0.5); }
    this.bounds = all; this.rest = [];
    this.rig.traverse((o) => { this.rest.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone(), o.rotation.clone()]); });
    this.root.traverse((o) => { if (o.isMesh) { o.castShadow = o.userData.shadow ?? !(o.material.transparent || o.material.transmission > 0 || o.userData.noShadow); o.receiveShadow = true; Object.defineProperty(o.userData, 'mat', { value: o.material, writable: true, configurable: true, enumerable: false }); /* hidden, or the GLB exporter writes every texture into the node's extras */ } });
    return this;
  }
  reset() { for (const [o, p, q, s, e] of this.rest) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); o.rotation.copy(e); } /* the angles as they were written: from the quaternion alone, a rest of y > 90° would come back as (π, π−y, π) */ }
  pose(name, t = 0, run = 0) { this.reset(); const m = this.motions.find((x) => x.name === name); if (m) m.fn(m.loop ? t % m.period : Math.min(t, m.period), run % m.runs); for (const c of this.controls) if (this.values[c.name] !== 0 || c.used) { c.used = true; c.fn(this.values[c.name], this.values); } }
  /** Puts controls at given values, e.g. set({ Lid: 1 }); call pose() afterwards. */
  set(values) { for (const k of Object.keys(this.values)) this.values[k] = values?.[k] ?? 0; return this; }
  explode(k) { for (const p of this.parts) p.outer.position.copy(p.explode).multiplyScalar(k); }
  /** Shows the model as it stood at a step. clay: null = automatic (everything before 'final' is clay). */
  step(name, clay = null) {
    const at = STEPS.indexOf(name), grey = clay ?? name !== 'final';
    for (const p of this.parts) p.outer.visible = p.step === 'block' ? name === 'block' : STEPS.indexOf(p.step) <= at;
    this.clay(grey);
  }
  clay(on) { this.root.traverse((o) => { if (o.isInstancedMesh && (o.tints ??= o.instanceColor)) o.instanceColor = on ? null : o.tints; if (o.isMesh && o.userData.mat) o.material = on ? (o.userData.mat.side === THREE.DoubleSide ? CLAY2 : CLAY) : o.userData.mat; }); }
  stats() {
    let triangles = 0, meshes = 0; const mats = new Set();
    this.root.traverse((o) => { if (!o.isMesh || o.userData.cap || this.parts.find((p) => p.step === 'block' && p.outer === top(o))) return; meshes++; mats.add(o.userData.mat); triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); });
    const b = this.bounds; return { triangles: Math.round(triangles), meshes, materials: mats.size, parts: this.parts.filter((p) => p.step !== 'block').length, min: b.min.toArray().map(r3), max: b.max.toArray().map(r3) };
  }
}
const r3 = (x) => Math.round(x * 1000) / 1000;
const top = (o) => { while (o && !o.userData.part) o = o.parent; return o; };
export const partOf = (o) => top(o)?.userData.part ?? null;

export const CLAY = new THREE.MeshStandardMaterial({ color: '#aaa59b', roughness: 0.82, metalness: 0 });
const CLAY2 = CLAY.clone(); CLAY2.side = THREE.DoubleSide;

/** Geometry + material -> mesh. Give it a name when the piece matters. */
export function mesh(geometry, material, name = '') { const m = new THREE.Mesh(geometry, material); m.name = name; return m; }
/**
 * Many copies of one geometry in one draw call. list: matrices (geo.mat4({...})), or { m, color }.
 * The GLB export turns them into plain geometry, so keep (triangles x count) reasonable.
 */
export function instances(geometry, material, list, name = '') {
  const m = new THREE.InstancedMesh(geometry, material, list.length), c = new THREE.Color(); m.name = name;
  list.forEach((x, i) => { m.setMatrixAt(i, x.isMatrix4 ? x : x.m); if (!x.isMatrix4 && x.color !== undefined) m.setColorAt(i, c.set(x.color)); });
  m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); return m;
}
export const group = (...o) => { const g = new THREE.Group(), l = o.flat().filter(Boolean); if (l.length) g.add(...l); return g; };
export const at = (o, p = [0, 0, 0], r = [0, 0, 0], s = 1) => { o.position.set(...p); o.rotation.set(...r.map((a) => a * Math.PI / 180)); Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s); return o; };

/**
 * A tube or body bent by bones. chain: rest positions of the joints along the body (first = root). Vertices are weighted to the
 * nearest two joints along the chain. Returns { mesh, bones } — rotate bones in a motion. Works for arms, tails, stems, ropes, fins.
 */
export function skinned(geometry, material, chain, name = '') {
  const P = chain.map((p) => new THREE.Vector3(...p)), bones = P.map((p, i) => { const b = new THREE.Bone(); b.name = `${name || 'bone'}_${i}`; b.position.copy(i ? p.clone().sub(P[i - 1]) : p); return b; });
  bones.forEach((b, i) => i && bones[i - 1].add(b));
  const g = geometry, pos = g.attributes.position, N = pos.count, si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), v = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    v.fromBufferAttribute(pos, i); let best = Infinity, seg = 0, u = 0;
    for (let k = 0; k < P.length - 1; k++) { d.subVectors(P[k + 1], P[k]); const t = Math.min(1, Math.max(0, e.subVectors(v, P[k]).dot(d) / d.lengthSq())), q = e.copy(P[k]).addScaledVector(d, t).distanceToSquared(v); if (q < best - 1e-9) { best = q; seg = k; u = t; } }
    // a vertex at the middle of segment k follows bone k fully; near a joint it is shared with the neighbour
    let a = seg, b = seg, w = 0; if (u < 0.5 && seg > 0) { b = seg - 1; w = 0.5 - u; } else if (u >= 0.5 && seg < P.length - 2) { b = seg + 1; w = u - 0.5; }
    si.set([a, b, 0, 0], i * 4); sw.set([1 - w, w, 0, 0], i * 4);
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const m = new THREE.SkinnedMesh(g, material); m.name = name; m.add(bones[0]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones)); m.frustumCulled = false; return { mesh: m, bones };
}
