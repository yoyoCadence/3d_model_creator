// Shared three.js viewer: same lighting presets for the interactive page and for the
// headless screenshot renders, so every tool's output is judged under identical light.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Outline } from './outline.js';

// 3-step toon ramp (shadow / mid / lit), nearest filtering -> hard cel-shading bands
function toonRamp() {
  const data = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}
export const NO_OUTLINE = { visible: false };
// the drawn line round cel-shaded and ink characters (see outline.js)
export const LINE = {
  toon: { thickness: 0.0042, color: [0.12, 0.08, 0.1], width: 0.006 },
  ink: { thickness: 0.0075, color: [0.05, 0.05, 0.06], width: 0.012 },
  line: { thickness: 0.0024, color: [0.10, 0.12, 0.22], width: 0.006 },   // over a model with its light painted in (璃音)
};
// clips every rig shares (blender/build_character.py BASE_CLIPS), and those that go with a move rather than being one: its second and
// third strike, a blink of the eyes. What is left is a character's signature move
export const BASE_CLIPS = ['Idle', 'Walk', 'Run', 'Jump', 'Wave', 'Hit', 'ArmsUp', 'Combo2', 'Combo3', 'Blink'];

// ink-wash ramp: ink / wash / paper bands
function inkRamp() {
  const data = new Uint8Array([60, 60, 60, 255, 150, 150, 150, 255, 255, 255, 255, 255]);
  const t = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}


// Artifact hosting can't serve .glb, so the published page ships each model as base64 text next to
// it (<name>.glb.b64.txt). Load the real .glb when it is served (local dev, other hosts), otherwise
// fall back to the base64 copy. Binary first so a stale .b64.txt can never shadow a fresh build.
// signal: gives up (rejects) when aborted.
export async function loadGLTF(url, onProgress = null, signal = null) {
  return withClipExtras(await fitTextures(await fetchGLTF(url, onProgress, signal)));
}

// The largest picture a model may bring along, pixels a side. A figure's colours are 4096 wide, 90 MB on the graphics card: on a phone, whose
// screen could not show the difference, they are halved before they get there
export const LIMITS = { texture: globalThis.matchMedia?.('(pointer: coarse)').matches ? 2048 : 4096 };

async function fitTextures(gltf) {
  const big = new Set();
  gltf.scene.traverse((o) => { for (const m of [o.material].flat()) for (const v of Object.values(m || {})) if (v?.isTexture && v.image?.width > LIMITS.texture) big.add(v); });
  for (const t of big) {
    const k = LIMITS.texture / t.image.width, size = { resizeWidth: LIMITS.texture, resizeHeight: Math.round(t.image.height * k), resizeQuality: 'high' };
    const small = await createImageBitmap(t.image, { ...size, premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).catch(() => null);
    if (!small) continue;                                // (an old browser: then as it is)
    for (const o of big) if (o !== t && o.source === t.source) big.delete(o);
    t.image.close?.();
    t.image = small;                                     // (sets it for every texture that shares the picture)
    t.needsUpdate = true;
  }
  return gltf;
}

async function fetchGLTF(url, onProgress, signal) {
  const loader = new GLTFLoader();
  if (!url.endsWith('.glb')) return loader.loadAsync(url);
  const bytes = await fetchGLB(url, onProgress, signal);
  signal?.throwIfAborted();
  // (packed models only: the JSON chunk at the front says so)
  const json = new TextDecoder('latin1').decode(bytes.subarray(20, 20 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(12, true)));
  if (json.includes('"EXT_meshopt_compression"')) loader.setMeshoptDecoder(await meshoptDecoder());
  return loader.parseAsync(bytes.buffer, '');
}

// three's decoder is WebAssembly; where a page may not run that, the plain JavaScript one does the same, slower
let decoder = null;
export const meshoptDecoder = () => (decoder ??= import('three/addons/libs/meshopt_decoder.module.js')
  .then(({ MeshoptDecoder: D }) => { if (!D.supported) throw new Error('no WebAssembly'); return D.ready.then(() => D); })
  .catch(() => import('https://cdn.jsdelivr.net/npm/meshoptimizer@0.22.0/meshopt_decoder_reference.js').then((m) => m.MeshoptDecoder)));

// give a model's memory back: its geometry, textures, bones and every material it has worn
export function disposeModel(root) {
  root?.traverse((o) => {
    o.geometry?.dispose();
    o.skeleton?.dispose();
    for (const m of [o.material, o.userData.orig, o.userData.toon, o.userData.ink].flat()) {
      if (!m?.isMaterial) continue;
      for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      m.dispose();
    }
  });
}

// Raw GLB bytes: the .glb itself, or its base64 copy where the host does not serve .glb (claude.ai artifacts).
// onProgress(bytesReceived) reports the download as it streams in (loading screens).
export async function fetchGLB(url, onProgress = null, signal = null) {
  const bin = await fetch(url, { signal }).catch(() => null);
  signal?.throwIfAborted();
  if (bin && bin.ok) return readBody(bin, onProgress);
  const r = await fetch(url + '.b64.txt', { signal });
  if (!r.ok) throw new Error(`model not found: ${url}`);
  const s = atob(new TextDecoder().decode(await readBody(r, onProgress)).trim());
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes;
}

async function readBody(res, onProgress) {
  if (!onProgress || !res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader(), parts = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    n += value.length;
    onProgress(n);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// Per-clip metadata written by the Blender builds into animations[].extras (e.g. `hit`: seconds into a
// move where it lands, like an engine's anim notify). GLTFLoader keeps clips in glTF order but drops extras.
function withClipExtras(gltf) {
  (gltf.parser?.json.animations || []).forEach((a, k) => {
    if (gltf.animations[k]) gltf.animations[k].userData = { ...(a.extras || {}) };
  });
  return gltf;
}

// White hit flash: one uniform per stage character, mixed in after lighting, so it works the same on the
// PBR, toon and ink materials (outlines stay dark, like anime/fighting-game hit flashes).
export function withFlash(mat, u) {
  if (mat.userData.flash === u) return;
  mat.userData.flash = u;
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey() + '+flash';
  mat.onBeforeCompile = function (sh, renderer) {
    prev.call(this, sh, renderer);
    sh.uniforms.uFlash = u;
    sh.fragmentShader = 'uniform float uFlash;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight = mix(outgoingLight, vec3(1.0), uFlash);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => key;
  mat.needsUpdate = true;
}

// Sparring feel (fighting-game staples): at impact both fighters freeze for a few frames (hit-stop), the
// defender flashes white, is knocked back along the line of attack, holds, then steps back to its mark.
// ranged signature moves (by clip name): what flies and how fast (m/s, slowed down to read on screen)
export const RANGED = {
  Shoot: { kind: 'arrow', speed: 7 },                       // Sora's bow
  Snipe: { kind: 'tracer', speed: 14, color: '#7dffb0' },   // Night Owl's rifle
  Aim: { kind: 'beam', speed: 10, color: '#6fe7ff' },       // Iron Hawk's beam rifle
  Cast: { kind: 'orb', speed: 3.2, color: '#a8ff8a' },      // Verdant's staff / the witch's potion
  Pistol: { kind: 'tracer', speed: 16, color: '#ffcf6a' },  // Kurumi's flintlock (Muse study, game build)
  Frost: { kind: 'orb', speed: 9, color: '#9fe3ff' },       // Rinne's crescent staff: an ice bolt
};
const SPAR = { hitstop: 0.08, flash: 0.5, flashFade: 0.22, out: 0.14, hold: 0.3, back: 0.55 };  // seconds; flash = white mix (linear)

export const PRESETS = {
  studio: {
    label: '三點打光 Studio',
    bg: ['#3a3f47', '#15171b'],
    env: 0.35,
    exposure: 1.0,
    lights: [
      { type: 'dir', color: '#fff0dc', intensity: 2.6, pos: [2.2, 3.2, 2.6], shadow: true, name: 'Key 主光' },
      { type: 'dir', color: '#cfe0ff', intensity: 0.7, pos: [-3, 1.4, 2.2], name: 'Fill 補光' },
      { type: 'dir', color: '#ffffff', intensity: 3.2, pos: [-1.2, 2.8, -3.4], name: 'Rim 輪廓光' },
      { type: 'hemi', sky: '#bcc8ff', ground: '#3b3027', intensity: 0.35 },
    ],
  },
  sunset: {
    label: '競技場黃昏 Golden hour',
    bg: ['#f2a65a', '#3b2a4a'],
    env: 0.45,
    exposure: 1.05,
    fog: ['#c9876a', 6, 22],
    lights: [
      { type: 'dir', color: '#ffb066', intensity: 3.4, pos: [-3.5, 1.6, -2.4], shadow: true, name: 'Sun 低角度夕陽（逆光）' },
      { type: 'dir', color: '#9db8ff', intensity: 0.9, pos: [2.5, 2.5, 3.0], name: 'Sky fill 天空補光' },
      { type: 'hemi', sky: '#ffd2a1', ground: '#5a3b2a', intensity: 0.6 },
    ],
  },
  night: {
    label: '夜間火把 Torchlight',
    bg: ['#1b2440', '#06080f'],
    env: 0.08,
    exposure: 1.15,
    fog: ['#0b1020', 5, 16],
    lights: [
      { type: 'dir', color: '#7f9cff', intensity: 0.7, pos: [1.5, 4, -3], name: 'Moon 月光' },
      { type: 'point', color: '#ff8a3d', intensity: 9, distance: 7, pos: [1.6, 1.5, 1.4], flicker: true, shadow: true, name: 'Torch R 火把' },
      { type: 'point', color: '#ff9a4a', intensity: 6, distance: 7, pos: [-1.8, 1.3, 1.2], flicker: true, name: 'Torch L 火把' },
      { type: 'hemi', sky: '#2a3b6a', ground: '#120c08', intensity: 0.25 },
    ],
  },
  ink: {
    label: '水墨宣紙 Ink',
    bg: ['#f1ebdd', '#d9ceb6'],
    env: 0.0,
    exposure: 1.0,
    lights: [
      { type: 'dir', color: '#ffffff', intensity: 2.4, pos: [-2.2, 3.4, 2.4], shadow: true, name: 'Key 主光（左上）' },
      { type: 'hemi', sky: '#ffffff', ground: '#bdb29c', intensity: 0.9 },
    ],
  },
  flat: {
    label: '平光（看貼圖）Flat',
    bg: ['#d9dde3', '#aeb4bd'],
    env: 1.0,
    exposure: 1.0,
    lights: [{ type: 'hemi', sky: '#ffffff', ground: '#888888', intensity: 1.2 }],
  },
};

export const VIEWS = {
  front: 0,
  three_quarter: -35,
  side: -90,
  back: 180,
};

// ---------------------------------------------------------------------------------------------
// Spring bones (secondary motion for hair / capes / skirts), VRM-style verlet chains.
// Rig convention (blender/build_character.py): chain joints are bones named spring_<type><id>_<i>,
// each chain ends in a spring_..._end bone; type picks the preset. Sphere colliders are bones named
// col_<bone>_<radius in mm>, capsules are cap_<name>_<radius in mm> with a cap_<name>_end child; cloth tails
// are pushed out of them (legs through skirts, back through capes); a name starting with soft marks a
// collider that never pushes a joint past its rest distance; _only<type><id>_ in the name marks
// one that is there for those chains alone (cap_waist_onlybraid_74: her skirt, as the braid feels it).
// cap_in_... is a limb that is always inside the cloth hung round it (legs in a long robe): it pushes a joint
// outward only, away from the bone the chain hangs on, however fast the limb moves and whichever side of it the
// joint was left on. Pushed to the nearest side, a robe let the legs of a runner through.
// ---------------------------------------------------------------------------------------------
// wind: how far the character's own travel may trail a bone behind its rest direction (tangent of the
// angle at a full run, per bone, whatever the bone's length; see SpringBones._carry)
const SPRING_PRESETS = {
  // limit: the most one bone may bend off its rest direction (degrees): past that hair folds back on itself
  hair: { stiffness: 2.4, drag: 0.32, gravity: 0.5, hit: 0.015, wind: 0.30, limit: 48 },
  // a thick plait: heavier than loose hair, swings as a rope and does not curl up
  braid: { stiffness: 3.4, drag: 0.40, gravity: 0.9, hit: 0.015, wind: 0.24, limit: 32 },
  // face-framing locks lying on a shoulder: hold = the limit also stands against the colliders, so a raised arm
  // lifts them a little and never throws them over
  lock: { stiffness: 2.4, drag: 0.32, gravity: 0.5, hit: 0.015, wind: 0.30, limit: 20, hold: true },
  cloth: { stiffness: 1.0, drag: 0.22, gravity: 1.1, hit: 0.02, wind: 0.60, limit: 65 },
  skirt: { stiffness: 3.6, drag: 0.4, gravity: 0.4, hit: 0.03, wind: 0.20, limit: 45 },
  // an ankle-long robe (Mo Bai): heavier than a skirt, and bends less per bone, or a landing blows it up to the waist
  robe: { stiffness: 5.0, drag: 0.42, gravity: 1.6, hit: 0.03, wind: 0.18, limit: 26 },
  // thick, stiff felt (voxel witch): settles ~14 deg off vertical where `cloth` would sag to ~7 deg and lose the A-line flare
  cape: { stiffness: 3.0, drag: 0.35, gravity: 0.45, hit: 0.025, wind: 0.48, limit: 45 },
  // a short shoulder cape lying on the body (Rinne): stiff, lies close (small hit), flutters at the hem only
  capelet: { stiffness: 4.2, drag: 0.36, gravity: 0.35, hit: 0.012, wind: 0.20, limit: 26 },
  // the bag of a wide sleeve (Qing Lian): hangs from the forearm wherever it goes, turned right over by a raised arm
  sleeve: { stiffness: 1.3, drag: 0.44, gravity: 1.7, hit: 0.012, wind: 0.30, limit: 50 },
  // a light scarf hung over the arm: next to no shape of its own
  scarf: { stiffness: 0.5, drag: 0.30, gravity: 1.5, hit: 0.015, wind: 0.42, limit: 70 },
  // a tail with muscle in it (slag imp, fox wraith): keeps its own curve against its weight, whips round in a turn
  tail: { stiffness: 6.0, drag: 0.30, gravity: 0.20, hit: 0.02, wind: 0.16, limit: 34 },
  // cloth with nothing in it and next to no weight (fox wraith's robe): streams behind, comes back slowly
  ghost: { stiffness: 2.6, drag: 0.34, gravity: 0.12, hit: 0.02, wind: 0.36, limit: 36 },
  // a lamp on its bail: hangs straight down however the hand turns, and swings
  lantern: { stiffness: 0.10, drag: 0.10, gravity: 2.6, hit: 0.01, wind: 0.10, limit: 160 },
};
const STEP = 1 / 60;
const TMP = Array.from({ length: 10 }, () => new THREE.Vector3()), TMPQ = Array.from({ length: 4 }, () => new THREE.Quaternion());

export class SpringBones {
  constructor(root) {
    this.root = root;
    this.joints = [];
    this.colliders = [];
    root.traverse((o) => {
      if (!o.isBone) return;
      let m = o.name.match(/^col_.*_(\d+)$/);
      if (m) this.colliders.push({ bone: o, r: +m[1] / 1000, p: new THREE.Vector3() });
      m = o.name.match(/^cap_.*_(\d+)$/);
      const end = m && o.children.find((c) => c.isBone && c.name.endsWith('_end'));
      if (end) this.colliders.push({ bone: o, end, r: +m[1] / 1000, p: new THREE.Vector3(), q: new THREE.Vector3() });
      m = o.name.match(/^spring_([a-z]+)[A-Za-z0-9]*_\d+$/);
      const child = m && o.children.find((c) => c.isBone && c.name.startsWith('spring_'));
      if (child) this.joints.push({ bone: o, child, preset: SPRING_PRESETS[m[1]] || SPRING_PRESETS.cloth,
        rest: o.quaternion.clone(), axis: child.position.clone().normalize(), q: o.quaternion.clone(),
        cur: new THREE.Vector3(), prev: new THREE.Vector3() });
    });
    // soft colliders (col_soft... / cap_soft...) may be fatter than the gap to the cloth lying on them: each
    // one only pushes a joint back out to the distance it has in the rest pose, so nothing moves at rest
    const soft = this.colliders.filter((c) => (c.soft = /^(col|cap)_soft/.test(c.bone.name)));
    if (soft.length) {
      root.updateMatrixWorld(true);
      const tail = new THREE.Vector3(), near = new THREE.Vector3(), seg = new THREE.Line3();
      for (const j of this.joints) {
        j.child.getWorldPosition(tail);
        j.clear = new Map(soft.map((c) => {
          c.bone.getWorldPosition(near);
          if (c.end) seg.set(near.clone(), c.end.getWorldPosition(new THREE.Vector3())).closestPointToPoint(tail, true, near);
          return [c, near.distanceTo(tail) / c.bone.getWorldScale(new THREE.Vector3()).x];
        }));
      }
    }
    this.wraps = [];                   // chains hung round limbs (cap_in_...), each root to tip
    for (const c of this.colliders) c.inside = /^(col|cap)_in_/.test(c.bone.name);
    if (this.colliders.some((c) => c.inside)) {
      root.updateMatrixWorld(true);
      const p = new THREE.Vector3(), rq = root.getWorldQuaternion(new THREE.Quaternion()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(rq);
      for (const j of this.joints) {
        let top = j.bone;
        while (top.parent?.name.startsWith('spring_')) top = top.parent;
        j.anchor = top.parent;                       // the bone the chain hangs on, and the way out from it
        const out = top.getWorldPosition(new THREE.Vector3()).sub(j.anchor.getWorldPosition(p));
        out.addScaledVector(up, -out.dot(up)).normalize();
        // legs swing fore and aft: pushed straight out from the hips, the chains either side of a leg slide apart as
        // they go and it comes through between them, so chains near the front and back go (almost) straight ahead
        out.applyQuaternion(rq.clone().invert());
        const side = Math.atan2(out.x, Math.abs(out.z)), turned = side * Math.abs(side) / (Math.PI / 2);
        out.set(Math.sin(turned), 0, Math.cos(turned) * (out.z < 0 ? -1 : 1)).applyQuaternion(rq);
        j.out = out.applyQuaternion(j.anchor.getWorldQuaternion(new THREE.Quaternion()).invert());
        j.around = new Set(this.colliders.filter((c) => {
          let b = c.inside ? c.bone : null;
          while (b && b !== j.anchor) b = b.parent;
          return !!b;
        }));
        if (!j.around.size) continue;
        j.away = new THREE.Vector3(); j.was = new THREE.Vector3();
        const chain = this.wraps.find((w) => w[0].bone === top);
        if (chain) chain.push(j); else this.wraps.push([j]);
      }
    }
    for (const c of this.colliders) c.only = [...c.bone.name.matchAll(/_only([A-Za-z0-9]+)/g)].map((m) => `spring_${m[1]}`);
    // what each joint can touch, and how near it may come (model units): settled once, asked every step
    const of = new Map(this.joints.map((j) => [j.bone, j]));
    for (const j of this.joints) {
      j.up = of.get(j.bone.parent) || null;          // (traversal order: parents come first)
      j.wq = new THREE.Quaternion();
      j.hits = this.colliders.filter((c) => !j.around?.has(c) && (!c.only.length || c.only.some((n) => j.bone.name.startsWith(n))))
        .map((c) => ({ c, r: c.soft ? Math.min(c.r + j.preset.hit, j.clear.get(c)) : c.r + j.preset.hit }));
    }
    this.acc = 0;
    this.late = 0;
    this.needsReset = true;
    this.seen = new THREE.Matrix4();   // where the body stood and faced at the last simulated step
    this.hips = root.getObjectByName('hips') || null;
    if (this.hips) {
      root.updateMatrixWorld(true);
      this.hipsY = root.worldToLocal(this.hips.getWorldPosition(new THREE.Vector3())).y;
      this.hipsRest = root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(this.hips.getWorldQuaternion(new THREE.Quaternion())).invert();
    }
  }

  // Where the body is and which way it faces: the root, plus what a clip does with the hips on the spot - turning them (a
  // spinning dance twisted a skirt to shreds while only the root's own turning was carried) or lifting them (a jump).
  _placement() {
    const at = this.root.matrixWorld.clone();
    if (!this.hips) return at;
    const q = this.root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(this.hips.getWorldQuaternion(new THREE.Quaternion())).multiply(this.hipsRest);
    const yaw = 2 * Math.atan2(q.y, q.w), p = this.root.worldToLocal(this.hips.getWorldPosition(new THREE.Vector3()));
    return at.multiply(new THREE.Matrix4().makeTranslation(p.x, p.y - this.hipsY, p.z)).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeTranslation(-p.x, 0, -p.z));
  }

  get active() { return this.joints.length > 0; }

  // world matrices of what the body hangs on (the game moves a group round it) and of the body
  _settle() {
    this.root.parent?.updateWorldMatrix(true, false);
    this.root.updateMatrixWorld(true);
  }

  // snap every tail to the current (animated) rest pose - after loading, scaling or teleporting
  reset() {
    this._settle();
    for (const j of this.joints) {
      j.bone.quaternion.copy(j.rest);
      j.q.copy(j.rest);
      j.bone.updateMatrixWorld(true);
      j.child.getWorldPosition(j.cur);
      j.len = j.cur.distanceTo(j.bone.getWorldPosition(j.prev));
      j.prev.copy(j.cur);
    }
    this.seen.copy(this._placement());
    this.needsReset = false;
  }

  // The character's own travel (walking, turning, dashes, teleports) carries the tails along with it. Left
  // in world space a tail feels the full speed as wind: at a 1.4 m/s walk that already outweighs stiffness
  // ten to one on chains a few cm long, and skirts and braids streamed out level. Only a part of the
  // velocity is left in (a third of preset.wind at a walk, most of it at a run, never more), so a run trails more
  // than a walk, and starting, stopping and turning still swing.
  _carry(time) {
    const now = this._placement();
    this.spin = 0;
    if (now.equals(this.seen)) return;
    const delta = now.clone().multiply(this.seen.invert()), move = new THREE.Vector3();
    this.spin = 2 * Math.atan2(move.fromArray(delta.elements, 8).x, delta.elements[10] + move.length()) / time;   // rad/s, about the vertical
    for (const j of this.joints) {
      move.copy(j.cur).applyMatrix4(delta).sub(j.cur);
      const v = move.length() / time, w = j.preset.wind * j.preset.stiffness * j.len / j.preset.drag;
      if (v > 1e-6) move.multiplyScalar(1 - (w * Math.tanh(v / 4)) / v);
      j.cur.add(move);
      j.prev.add(move);
    }
    this.seen.copy(now);
  }

  // rest: this call is not worth a simulated step (a body off the screen, a second slice of a slow frame): the cloth
  // keeps the shape it has, and what the body travels meanwhile is made up for at the next step
  update(dt, rest = false) {
    if (!this.joints.length) return;
    if (this.needsReset) this.reset();
    if (rest) this.late += dt; else this.acc = Math.min(this.acc + dt, STEP * 4);
    if (rest || this.acc < STEP) {  // keep the last simulated pose (the mixer may have overwritten it)
      for (const j of this.joints) j.bone.quaternion.copy(j.q);
      return;
    }
    this._settle();
    const n = Math.floor(this.acc / STEP + 1e-6);
    this._carry(n * STEP + this.late);
    this.late = 0;
    for (let k = 0; k < n; k++) this._step(STEP);
    this.acc = Math.max(0, this.acc - n * STEP);
  }

  // How far the limbs inside the cloth ask joint j, standing at p, to move outward (along j.away). Beside a limb the
  // cloth comes down like a tent, one across to one in, so the chains next to the pushed one do not leave a spike.
  _inside(j, p) {
    const out = j.away, [a, b, q] = TMP;
    let lift = 0;
    for (const c of j.around) {
      let t = 0;
      if (c.end) {                                   // where the line outward through p passes the capsule
        a.copy(c.p).addScaledVector(out, -c.p.dot(out));
        b.copy(c.q).addScaledVector(out, -c.q.dot(out)).sub(a);
        q.copy(p).addScaledVector(out, -p.dot(out)).sub(a);
        t = b.lengthSq() < 1e-6 ? +(c.q.dot(out) > c.p.dot(out)) : THREE.MathUtils.clamp(q.dot(b) / b.lengthSq(), 0, 1);
      }
      a.copy(c.p);
      if (c.end) a.lerp(c.q, t);
      b.subVectors(p, a);
      const s = b.dot(out), r = (c.r + j.preset.hit) * c.k, side = Math.sqrt(Math.max(0, b.lengthSq() - s * s));
      lift = Math.max(lift, (side < r ? Math.sqrt(r * r - side * side) : r - side) - s);
    }
    return lift;
  }

  // A foot kicked up behind lifts the whole length of the robe, not just the joint it touches: each chain is relaxed
  // as a rope, out of the limbs and at its own length, before its bones are turned one by one.
  _wrap() {
    const root = new THREE.Vector3(), d = new THREE.Vector3(), pq = new THREE.Quaternion();
    for (const chain of this.wraps) {
      root.copy(chain[0].bone.position).applyMatrix4(chain[0].bone.parent.matrixWorld);
      chain[0].anchor.matrixWorld.decompose(TMP[0], pq, TMP[1]);
      const away = chain[0].away.copy(chain[0].out).applyQuaternion(pq);
      for (const j of chain) { j.away.copy(away); j.was.copy(j.cur); }
      let touched = -1;                              // the lowest joint a limb pushes
      for (let k = 0; k < 8; k++) {
        let any = false;
        chain.forEach((j, i) => {
          const lift = this._inside(j, j.cur);
          if (lift > 1e-4) { j.cur.addScaledVector(away, lift); any = true; touched = Math.max(touched, i); }
        });
        if (!any) break;
        chain.forEach((j, i) => {
          const from = i ? chain[i - 1].cur : root, len = j.len || 1e-6;
          d.subVectors(j.cur, from);
          const pull = 1 - len / Math.max(d.length(), 1e-6);
          j.cur.addScaledVector(d, i ? -pull / 2 : -pull);
          if (i) from.addScaledVector(d, pull / 2);
        });
      }
      chain.forEach((j, i) => {
        j.lifted = i <= touched;                     // what hangs below it bends no further than usual
        if (touched >= 0) j.prev.add(d.subVectors(j.cur, j.was));                   // moved, not thrown
      });
    }
  }

  // One step for every joint, roots first. The body's world matrices are up to date (update() saw to it); each joint
  // writes its own, so nothing here walks up or down the skeleton: with 140 joints that was most of the time.
  _step(dt) {
    const [, , , head, tail, dir, next, d, near] = TMP, frame = TMPQ[0], turn = TMPQ[1];
    // radii and clearances are in model units: a model built 1 m tall and shown at 1.66 has them 1.66 times as big
    for (const c of this.colliders) {
      c.p.setFromMatrixPosition(c.bone.matrixWorld);
      c.k = tail.setFromMatrixColumn(c.bone.matrixWorld, 0).length();
      if (c.end) { c.q.setFromMatrixPosition(c.end.matrixWorld); c.dx = c.q.x - c.p.x; c.dy = c.q.y - c.p.y; c.dz = c.q.z - c.p.z; c.dd = c.dx * c.dx + c.dy * c.dy + c.dz * c.dz; }
    }
    if (this.wraps.length) this._wrap();
    const spun = this.hips && Math.abs(this.spin) > 2.5 ? Math.min(0.55 * this.spin * this.spin, 22) : 0;
    const axis = spun ? new THREE.Vector3().setFromMatrixPosition(this.hips.matrixWorld) : null;
    let held = null;                                 // the last body bone a chain was found on, its turn in TMPQ[2]
    for (const j of this.joints) {
      const { bone, preset } = j, over = bone.parent.matrixWorld;
      bone.matrix.compose(bone.position, j.rest, bone.scale);
      bone.matrixWorld.multiplyMatrices(over, bone.matrix);
      head.setFromMatrixPosition(bone.matrixWorld);
      const len = j.len = tail.copy(j.child.position).applyMatrix4(bone.matrixWorld).distanceTo(head);
      if (j.up) frame.copy(j.up.wq);
      else { if (held !== bone.parent) over.decompose(d, TMPQ[2], near); held = bone.parent; frame.copy(TMPQ[2]); }
      frame.multiply(j.rest);
      dir.copy(j.axis).applyQuaternion(frame);  // where the bone points without physics
      next.copy(j.cur)
        .addScaledVector(tail.subVectors(j.cur, j.prev), 1 - preset.drag)
        .addScaledVector(dir, j.lifted ? 0 : preset.stiffness * dt * len);   // (cloth lying on a leg is held there)
      if (!j.lifted) next.y -= preset.gravity * dt * len;
      if (spun && !j.lifted) {                       // a twirl throws skirts and hair outward
        tail.subVectors(j.cur, axis).setY(0);
        next.addScaledVector(tail, spun * dt * len);
      }
      next.sub(head);
      const most = THREE.MathUtils.degToRad(j.lifted ? 120 : preset.limit);   // (a robe lifted by a leg bends as far as it must)
      this._bend(next, dir, most);
      next.setLength(len).add(head);
      for (const { c, r: r0 } of j.hits) {
        let nx = c.p.x, ny = c.p.y, nz = c.p.z;      // the nearest point of the collider
        if (c.end && c.dd > 0) {
          const t = Math.min(1, Math.max(0, ((next.x - nx) * c.dx + (next.y - ny) * c.dy + (next.z - nz) * c.dz) / c.dd));
          nx += c.dx * t; ny += c.dy * t; nz += c.dz * t;
        }
        const r = r0 * c.k;
        d.set(next.x - nx, next.y - ny, next.z - nz);
        if (d.lengthSq() < r * r) next.set(nx, ny, nz).addScaledVector(d.normalize(), r).sub(head).setLength(len).add(head);
      }
      if (j.around?.size) {                          // (twice: keeping the bone's length pulls it back in a little)
        for (let k = 0; k < 2; k++) {
          const lift = this._inside(j, next);
          if (lift > 0) next.addScaledVector(j.away, lift).sub(head).setLength(len).add(head);
        }
      }
      if (preset.hold) { this._bend(next.sub(head), dir, most); next.setLength(len).add(head); }
      j.prev.copy(j.cur);
      j.cur.copy(next);
      turn.setFromUnitVectors(j.axis, next.sub(head).applyQuaternion(TMPQ[3].copy(frame).conjugate()).normalize());
      j.q.copy(j.rest).multiply(turn);
      j.wq.copy(frame).multiply(turn);
      bone.quaternion.copy(j.q);
      bone.matrix.compose(bone.position, j.q, bone.scale);
      bone.matrixWorld.multiplyMatrices(over, bone.matrix);
    }
  }

  // v turned back towards dir until it is no more than `most` off it
  _bend(v, dir, most) {
    if (v.angleTo(dir) <= most) return;
    const axis = TMP[9].crossVectors(dir, v).normalize();   // the axis first: once v is a copy of dir there is none,
    v.copy(dir).applyAxisAngle(axis, most);                 // and the bone jumped back to rest and whipped the chain
  }
}

// ---------------------------------------------------------------------------------------------
// Anime face shadows (SDF-style, procedural). Meshes exported with a _FACEMASK attribute get head-space
// shading in toon mode: the light's angle around the head moves one clean shadow boundary across the
// face (curved toward the far side at brow and chin), instead of normal-based blotches.
// ---------------------------------------------------------------------------------------------
export function makeFaceRig(root) {
  let mesh = null, head = null;
  root.traverse((o) => {
    if (o.isSkinnedMesh && o.geometry.attributes._facemask) mesh = o;
    if (o.isBone && o.name === 'head') head = o;
  });
  if (!mesh || !head) return null;
  root.updateMatrixWorld(true);  // called at load: bones are still in their rest pose
  const pos = mesh.geometry.attributes.position, mask = mesh.geometry.attributes._facemask;
  const pts = [], v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    if (mask.getX(i) < 0.5) continue;
    pts.push(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).clone());  // (packed: only the bones scale the raw numbers)
    c.add(pts[pts.length - 1]);
  }
  c.divideScalar(pts.length);
  const F = new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.getWorldQuaternion(new THREE.Quaternion()));  // glTF front = +Z
  const U = new THREE.Vector3(0, 1, 0), R = new THREE.Vector3().crossVectors(U, F).normalize();
  let sx = 1e-3, sy = 1e-3;
  for (const p of pts) { sx = Math.max(sx, Math.abs(p.clone().sub(c).dot(R))); sy = Math.max(sy, Math.abs(p.clone().sub(c).dot(U))); }
  const inv = head.getWorldQuaternion(new THREE.Quaternion()).invert();
  const V3 = () => new THREE.Vector3();
  return {
    head, centre: c.clone().applyMatrix4(head.matrixWorld.clone().invert()),
    F: F.applyQuaternion(inv), R: R.applyQuaternion(inv), U: U.clone().applyQuaternion(inv),
    uniforms: { uFaceCentre: { value: V3() }, uFaceF: { value: V3() }, uFaceR: { value: V3() }, uFaceU: { value: V3() },
      uFaceSize: { value: new THREE.Vector2(sx, sy) }, uFaceLight: { value: new THREE.Vector3(0, 1, 1).normalize() } },
  };
}

export function updateFaceRig(rig, lightDir) {
  const u = rig.uniforms, q = rig.head.getWorldQuaternion(new THREE.Quaternion());
  u.uFaceCentre.value.copy(rig.centre).applyMatrix4(rig.head.matrixWorld);
  u.uFaceF.value.copy(rig.F).applyQuaternion(q);
  u.uFaceR.value.copy(rig.R).applyQuaternion(q);
  u.uFaceU.value.copy(rig.U).applyQuaternion(q);
  u.uFaceLight.value.copy(lightDir);
}

const FACE_VERT = `
  #ifdef FACE_SDF
    vFaceMask = _facemask;
    vFaceWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #endif`;
const FACE_FRAG = `
  #ifdef FACE_SDF
  if (vFaceMask > 0.5) {
    vec3 L = normalize(uFaceLight), F = normalize(uFaceF), R = normalize(uFaceR), U = normalize(uFaceU);
    vec3 Lh = L - U * dot(L, U);
    float phi = atan(dot(Lh, R), dot(Lh, F));                 // 0 = light in front of the face
    vec3 p = vFaceWorld - uFaceCentre;
    float x = dot(p, R) / uFaceSize.x, y = dot(p, U) / uFaceSize.y;
    float farSide = -sign(phi) * x;                            // 1 at the cheek turned away from the light
    float edge = cos(phi) * 1.1 + 0.22 * y * y - 0.08 * y;     // boundary bends round brow and chin
    float lit = length(Lh) < 0.05 ? step(0.0, dot(L, F)) : smoothstep(-0.05, 0.05, edge - farSide);
    vec3 nW = normalize(F * 0.35 + mix(-L, L, lit));          // synthetic normal -> exactly lit / shadow band
    normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
  }
  #endif`;

// stride per clip cycle in leg lengths (from blender/build_character.py walk_keys / run_keys swings)
export const LOCO = { Walk: 1.75, Run: 2.48 };

// hip -> knee -> ankle length of a glTF character (bone names lose their dots in three.js)
export function legLength(root) {
  const b = {};
  root.traverse((o) => { if (o.isBone && /^(thighL|shinL|footL)$/.test(o.name)) b[o.name] = o; });
  root.updateMatrixWorld(true);
  if (!b.thighL || !b.shinL || !b.footL) return 0.8;
  const p = (o) => o.getWorldPosition(new THREE.Vector3());
  return p(b.thighL).distanceTo(p(b.shinL)) + p(b.shinL).distanceTo(p(b.footL));
}

export class Viewer {
  constructor(canvas, { preserveDrawingBuffer = false, controls = true, ground = true } = {}) {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer }));
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100);
    this.pmrem = new THREE.PMREMGenerator(r);
    this.envTex = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.lightGroup = new THREE.Group();
    this.scene.add(this.lightGroup);
    this.clock = new THREE.Clock();
    this.mixer = null;
    this.clips = [];
    this.model = null;
    this.ticks = [];   // (dt) => ..., every frame: what else moves in the scene
    this.target = new THREE.Vector3(0, 0.9, 0);
    this.viewAngle = VIEWS.three_quarter;
    this.distance = 5;

    if (ground) {
      const g = new THREE.Mesh(
        new THREE.CircleGeometry(2.2, 64),
        new THREE.MeshStandardMaterial({ color: '#6b6258', roughness: 0.92, metalness: 0 }),
      );
      g.rotation.x = -Math.PI / 2;
      g.receiveShadow = true;
      g.material.userData.outlineParameters = NO_OUTLINE;
      this.ground = g;
      this.scene.add(g);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.2, 2.35, 64),
        new THREE.MeshStandardMaterial({ color: '#8a7b62', roughness: 0.8 }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.material.userData.outlineParameters = NO_OUTLINE;
      ring.position.y = 0.001;
      this.scene.add(ring);
    }
    if (controls) {
      this.controls = new OrbitControls(this.camera, canvas);
      this.controls.enableDamping = true;
      this.controls.target.copy(this.target);
      this.controls.addEventListener('start', () => { if (this.cine) this.cine.user = true; });  // a drag takes over
    }
    this.setPreset('studio');
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || this.canvas.width;
    const h = this.canvas.clientHeight || this.canvas.height;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setPreset(name) {
    const p = PRESETS[name];
    this.presetName = name;
    const gone = (o) => { this.lightGroup.remove(o); o.geometry?.dispose(); o.material?.dispose(); if (o.isLight) o.dispose(); };  // (a light holds its shadow map)
    [...this.lightGroup.children].forEach(gone);
    this.scene.background?.dispose?.();
    this.flickers = [];
    const [top, bottom] = p.bg;
    this.scene.background = gradientTexture(top, bottom);
    const fs = this.sceneMode ? 3 : 1; // arena is ~10x bigger than the portrait set
    this.scene.fog = p.fog ? new THREE.Fog(p.fog[0], p.fog[1] * fs, p.fog[2] * fs) : null;
    this.scene.environmentIntensity = p.env;
    this.renderer.toneMappingExposure = p.exposure;
    for (const L of p.lights) {
      let light;
      if (L.type === 'dir') {
        light = new THREE.DirectionalLight(L.color, L.intensity);
        light.position.set(...L.pos);
        light.target.position.set(0, 0.9, 0);
        this.lightGroup.add(light.target);
      } else if (L.type === 'point') {
        light = new THREE.PointLight(L.color, L.intensity, L.distance, 1.6);
        light.position.set(...L.pos);
        const flame = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color: L.color }));
        flame.position.copy(light.position);
        this.lightGroup.add(flame);
        if (L.flicker) this.flickers.push({ light, base: L.intensity, seed: Math.random() * 10 });
      } else if (L.type === 'hemi') {
        light = new THREE.HemisphereLight(L.sky, L.ground, L.intensity);
      }
      if (L.shadow) {
        light.castShadow = true;
        light.shadow.mapSize.set(2048, 2048);
        light.shadow.bias = -0.0004;
        light.shadow.normalBias = 0.02;
        if (light.shadow.camera.isOrthographicCamera) {
          const s = this.sceneMode ? 11 : 2.5;
          if (this.sceneMode) light.position.multiplyScalar(4);
          Object.assign(light.shadow.camera, { left: -s, right: s, top: this.sceneMode ? s : 3, bottom: this.sceneMode ? -s : -1, near: 0.1, far: this.sceneMode ? 60 : 15 });
          light.shadow.camera.updateProjectionMatrix();
        }
      }
      this.lightGroup.add(light);
    }
    if (this.sceneMode && name === 'night') {
      // swap the portrait torches for the arena's four braziers (Blender (x,y,z) -> glTF (x,z,-y))
      this.lightGroup.children.filter((o) => o.isPointLight || (o.isMesh && o.material.isMeshBasicMaterial)).forEach(gone);
      this.flickers = [];
      for (let k = 0; k < 4; k++) {
        const a = (Math.PI / 2) * k + Math.PI / 4;
        const light = new THREE.PointLight('#ff8a3d', 22, 14, 1.6);
        light.position.set(6.2 * Math.cos(a), 1.6, -6.2 * Math.sin(a));
        if (k < 2) {
          light.castShadow = true;
          light.shadow.mapSize.set(1024, 1024);
          light.shadow.bias = -0.002;
        }
        this.lightGroup.add(light);
        this.flickers.push({ light, base: 22, seed: k * 3.1 });
      }
    }
    this._fitShadow();
  }

  // A single model: the shadow map covers it and room for its moves, not the whole set, so the shadow of a lock of hair on a cheek has a clean edge.
  _fitShadow() {
    if (this.sceneMode || !this.model) return;
    const box = new THREE.Box3().setFromObject(this.model).expandByScalar(0.42 * this.modelHeight), corner = new THREE.Vector3();
    box.min.y = Math.max(box.min.y, -0.05);
    for (const light of this.lightGroup.children) {
      if (!light.isDirectionalLight || !light.castShadow) continue;
      const cam = light.shadow.camera, seen = new THREE.Box3();
      light.target.updateMatrixWorld();
      cam.position.copy(light.position);
      cam.lookAt(light.target.position);
      cam.updateMatrixWorld();
      for (let i = 0; i < 8; i++) seen.expandByPoint(cam.worldToLocal(corner.set(box[i & 1 ? 'max' : 'min'].x, box[i & 2 ? 'max' : 'min'].y, box[i & 4 ? 'max' : 'min'].z)));
      Object.assign(cam, { left: seen.min.x, right: seen.max.x, bottom: seen.min.y, top: seen.max.y });
      cam.updateProjectionMatrix();
      light.shadow.normalBias = 0.012;
    }
  }

  // the model on show stays until the new one has arrived; null = another one was asked for in the meantime (that one wins)
  async load(url, { targetHeight = null, faceYaw = 0 } = {}) {
    this.loading?.abort();
    const mine = (this.loading = new AbortController()), stale = () => this.loading !== mine;
    const gltf = await loadGLTF(url, null, mine.signal).catch((e) => { if (stale()) return null; throw e; });
    if (stale()) { disposeModel(gltf?.scene); return null; }
    this.unload();
    const root = new THREE.Group();
    const model = gltf.scene;
    model.rotation.y = THREE.MathUtils.degToRad(faceYaw);
    root.add(model);
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.material && o.material.map) o.material.map.anisotropy = 8;
      }
    });
    // normalise: feet on the ground, centred, optional uniform height
    root.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    if (targetHeight) root.scale.setScalar(targetHeight / size.y);
    root.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(root);
    const c = box.getCenter(new THREE.Vector3());
    if (model.userData.origin) box.min.y = 0;   // (made about its origin: an octopus at rest hangs in the air, blender/build_kraken.py)
    else root.position.set(-c.x, -box.min.y, -c.z);
    this.scene.add(root);
    this.model = root;
    this.gltf = gltf;
    this.stats = meshStats(root);

    const h = box.max.y - box.min.y;
    this.modelHeight = h;
    this.target.set(0, h * 0.5, 0);
    this.distance = h * 2.4 + 0.6;
    this.clips = gltf.animations || [];
    this.mixer = this.clips.length ? new THREE.AnimationMixer(model) : null;
    this.springs = new SpringBones(root);
    this.faceRigs = [];
    this._addFaceRig(root);
    this._applyMaterials();
    this._fitShadow();
    this.setView(this.viewKey || 'three_quarter');
    return this.stats;
  }

  unload() {
    if (!this.model) return;
    this.scene.remove(this.model);
    disposeModel(this.model);
    this.model = this.mixer = this.springs = null;
    this.clips = [];
    this.faceRigs = [];
  }

  // Scene mode: static environment (no normalisation) + several characters.
  async loadScene({ arena, characters = [], target = [0, 1.0, 0], distance = 9, height = 0.35 }) {
    this.sceneMode = true;
    this.setPreset(this.presetName);
    if (this.ground) this.ground.visible = false;
    this.scene.children.filter((o) => o.isMesh && o.geometry?.type === 'RingGeometry').forEach((o) => (o.visible = false));
    const env = (await loadGLTF(arena)).scene;
    env.traverse((o) => {
      if (o.isMesh) {
        o.material.userData.outlineParameters = NO_OUTLINE;
        o.receiveShadow = true;
        o.castShadow = !/sand|cliff/.test(o.name);
      }
    });
    this.scene.add(env);
    if (this.controls) Object.assign(this.controls, { maxPolarAngle: Math.PI / 2 - 0.02, minDistance: 1.2, maxDistance: 20 });  // above the ground, inside the cliffs
    await this.loadCast(characters);
    this.target.set(...target);
    this.distance = distance;
    this.sceneHeight = height;
    this.setView(this.viewKey || 'three_quarter');
  }

  // Replace the characters standing in the scene (arena stage); shading applies to them too. false = another cast was asked for
  // before this one had arrived.
  async loadCast(characters) {
    this.casting?.abort();
    const mine = (this.casting = new AbortController()), stale = () => this.casting !== mine;
    for (const c of this.cast || []) { this.scene.remove(c); disposeModel(c); }
    this.cast = [];
    this.mixers = [];  // one slot per cast member (null when it has no animation)
    this.castClips = [];
    this.castActions = [];
    this.castSprings = [];
    this.castHome = [];
    this.castLeg = [];
    this.castFlash = [];
    this.impacts = [];
    this.loco = null;
    this.spar = null;  // the render loop keeps running while the new cast downloads: no stale pairs
    this.cine = null;
    for (const f of this.fx || []) this.scene.remove(f.obj);
    this.fx = [];
    this.faceRigs = (this.faceRigs || []).filter((r) => this.model && r.root === this.model);
    const loaded = await Promise.all(characters.map((c) => loadGLTF(c.url, null, mine.signal).catch((e) => { if (stale()) return null; throw e; })));
    if (stale()) { for (const g of loaded) disposeModel(g?.scene); return false; }
    loaded.forEach((g, i) => {
      const c = characters[i];
      const m = g.scene;
      m.position.set(...c.pos);
      if (c.scale) m.scale.setScalar(c.scale);  // (modelled at another size)
      m.rotation.y = THREE.MathUtils.degToRad(c.yaw || 0);
      const flash = { value: 0 };
      m.traverse((o) => o.isMesh && ((o.castShadow = true), (o.receiveShadow = true), (o.userData.flash = flash)));
      this.castFlash.push(flash);
      this.scene.add(m);
      this.cast.push(m);
      this.castClips.push(g.animations);
      this.castSprings.push(new SpringBones(m));
      this._addFaceRig(m);
      this.mixers.push(g.animations.length ? new THREE.AnimationMixer(m) : null);
      this.castActions.push(null);
      this.castHome.push({ pos: m.position.clone(), yaw: m.rotation.y });
      this.castLeg.push(legLength(m));
    });
    this.playCastClip(this.castClip || 'Idle', 0);
    this._applyMaterials();
    return true;
  }

  // Every cast member plays the same clip (cross-faded); 'signature' = each character's own move.
  // Members without that clip fall back to Idle.
  playCastClip(name, fade = 0.3) {
    this.castClip = name;
    this._clearImpacts();
    if (name === 'spar') return this._startSpar();
    this.spar = null;
    this._endCine();
    (this.cast || []).forEach((m, i) => {
      const mx = this.mixers[i], clips = this.castClips[i];
      if (!mx || !clips.length) return;
      const pick = name === 'signature'
        ? clips.find((c) => !BASE_CLIPS.includes(c.name))
        : clips.find((c) => c.name === name);
      const next = mx.clipAction(pick || clips.find((c) => c.name === 'Idle') || clips[0]);
      const prev = this.castActions[i];
      if (next === prev) return;
      next.reset().setLoop(THREE.LoopRepeat, Infinity).setEffectiveWeight(1).setEffectiveTimeScale(1).play();
      if (prev && fade > 0) next.crossFadeFrom(prev, fade, false);
      else if (prev) prev.stop();
      this.castActions[i] = next;
    });
    this._startLoco(LOCO[name] ? name : null);
  }

  // Walk / Run on the stage move the cast round a circle in the arena instead of treading in place.
  // Every member shares one angular speed (no overtaking); each one's clip is time-scaled so the feet
  // match its own stride (short chibi legs pedal faster). Other clips walk everyone back to their marks.
  _startLoco(name) {
    const n = this.cast?.length || 0;
    const from = this.cast.map((m) => ({ pos: m.position.clone(), yaw: m.rotation.y }));
    if (!name || !n) {
      this.loco = this.loco && { ...this.loco, leaving: true, t: 0, from };
      return;
    }
    const speeds = this.cast.map((m, i) => {
      const clip = this.castActions[i]?.getClip();
      return clip ? (LOCO[name] * this.castLeg[i]) / clip.duration : 0;
    }).filter((v) => v > 0).sort((a, b) => a - b);
    const v = speeds.length ? speeds[Math.floor(speeds.length / 2)] : 1;  // median natural speed
    const R = THREE.MathUtils.clamp(0.25 * n + 1.0, 1.4, 2.2);  // stays inside the stage camera's frame
    const order = this.castHome.map((h, i) => [Math.atan2(h.pos.z, h.pos.x), i]).sort((a, b) => a[0] - b[0]);
    const theta = [];
    order.forEach(([, i], k) => { theta[i] = Math.PI / 2 + (2 * Math.PI * k) / n; });
    this.loco = { name, v, R, omega: v / R, theta, t: 0, from, leaving: false };
    this.cast.forEach((m, i) => {
      const a = this.castActions[i];
      const clip = a?.getClip();
      if (a && clip) a.setEffectiveTimeScale(THREE.MathUtils.clamp(v / ((LOCO[name] * this.castLeg[i]) / clip.duration), 0.5, 2.5));
    });
  }

  // play one clip on cast member i (cross-faded); once = play through and hold the last pose
  _castPlay(i, name, once = false, fade = 0.2) {
    const mx = this.mixers[i], clips = this.castClips[i];
    if (!mx || !clips.length) return null;
    const clip = (name === 'signature' ? clips.find((c) => !BASE_CLIPS.includes(c.name)) : clips.find((c) => c.name === name))
      || clips.find((c) => c.name === 'Idle') || clips[0];
    const next = mx.clipAction(clip), prev = this.castActions[i];
    next.reset().setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity).setEffectiveTimeScale(1).setEffectiveWeight(1);
    next.clampWhenFinished = once;
    next.play();
    if (prev && prev !== next) next.crossFadeFrom(prev, fade, false);
    this.castActions[i] = next;
    return clip;
  }

  // Sparring: neighbours pair up face to face; the attacker plays its signature move and the partner
  // reacts with Hit when it lands (the clip's `hit` time from the build, else 45% in), then they swap roles.
  _startSpar() {
    const n = this.cast?.length || 0;
    // pair similar sizes (leg length) -> in the style line-up each style's two characters face off
    const order = this.castLeg.map((l, i) => [l, i]).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
    const from = this.cast.map((m) => ({ pos: m.position.clone(), yaw: m.rotation.y }));
    const targets = this.castHome.map((h) => ({ pos: h.pos.clone(), yaw: h.yaw }));
    const pairs = Math.floor(n / 2);
    const homeZ = this.castHome.reduce((z, h) => z + h.pos.z, 0) / Math.max(1, n);
    this.spar = [];
    for (let p = 0; p < pairs; p++) {
      const a = order[2 * p], b = order[2 * p + 1];
      // one pair: centre stage; several: a two-column grid, big pairs at the back, small ones in front
      const row = Math.floor(p / 2), rows = Math.ceil(pairs / 2);
      const c = pairs === 1 ? new THREE.Vector3(0, this.castHome[a].pos.y, homeZ)
        : new THREE.Vector3(p % 2 ? 1.55 : -1.55, this.castHome[a].pos.y, -0.9 + (rows > 1 ? (1.6 * row) / (rows - 1) : 0));
      const d = 0.9 * (this.castLeg[a] + this.castLeg[b]) + 0.35;  // reach grows with body size
      targets[a] = { pos: c.clone().add(new THREE.Vector3(-d / 2, 0, 0)), yaw: Math.PI / 2 };
      targets[b] = { pos: c.clone().add(new THREE.Vector3(d / 2, 0, 0)), yaw: -Math.PI / 2 };
      this.spar.push({ pair: [a, b], attacker: p % 2, t: -0.6 - 0.35 * p, phase: 'wait' });
    }
    this.cast.forEach((m, i) => this._castPlay(i, 'Idle'));
    this.loco = { targets, t: 0, from, leaving: false };
    this._startCine(targets);
  }

  _updateSpar(dt) {
    for (const s of this.spar || []) {
      s.t += dt;
      const atk = s.pair[s.attacker], def = s.pair[1 - s.attacker];
      const move = this.castActions[atk];  // action time, not wall time: hit-stop pauses it
      if (!move) continue;
      if (s.phase === 'wait' && s.t >= 0) {
        this._cineCut(this.spar.indexOf(s));
        // the three strikes of its chain by turns (models without the other two repeat the first)
        s.nth = (s.nth ?? -1) + 1;
        const own = this.castClips[atk], strikes = ['signature', 'Combo2', 'Combo3'].filter((n) => n === 'signature' || own.some((c) => c.name === n));
        s.move = own.find((c) => !BASE_CLIPS.includes(c.name))?.name;
        s.clip = this._castPlay(atk, strikes[Math.floor(s.nth / 2) % strikes.length], true);
        this._castPlay(def, 'Idle');
        s.phase = 'attack';
      } else if (s.phase === 'attack' && s.clip && move.time >= (s.clip.userData?.hit ?? 0.45 * s.clip.duration)) {
        const ranged = RANGED[s.move];
        if (ranged) {  // the annotated frame is the release: the hit lands when the projectile arrives
          this._launch(atk, def, ranged, () => { this._castPlay(def, 'Hit', true, 0.08); this._impact(atk, def, ranged.color || '#ffe2b0'); });
        } else {
          this._castPlay(def, 'Hit', true, 0.08);
          this._impact(atk, def);
        }
        s.phase = 'recover';
      } else if (s.phase === 'recover' && move.time >= s.clip.duration - 1e-4) {
        s.t = 0;
        s.phase = 'rest';
      } else if (s.phase === 'rest' && s.t >= 0.5) {
        this._castPlay(atk, 'Idle');
        this._castPlay(def, 'Idle');
        s.attacker = 1 - s.attacker;
        s.t = -0.5;
        s.phase = 'wait';
      }
    }
    this._updateImpacts(dt);
  }

  // Sparring camera: moves in on the fighters and sways slowly round them; hits shake it a little.
  // Dragging the view hands control back to the viewer until the next sparring round.
  _startCine(targets) {
    if (!this.controls) return;  // interactive stage only: scene.html stills keep their fixed framing
    const c = new THREE.Vector3(), lo = new THREE.Vector3(1e9, 0, 1e9), hi = new THREE.Vector3(-1e9, 0, -1e9);
    targets.forEach((t) => { c.add(t.pos); lo.min(t.pos); hi.max(t.pos); });
    c.divideScalar(Math.max(1, targets.length));
    const tall = Math.max(...this.castLeg) * 2.3;               // head height of the tallest fighter
    const halfW = Math.max(hi.x - lo.x, hi.z - lo.z) / 2 + 0.7;  // fighters plus elbow room
    const tanV = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    // frame both ways, but never further out than the stage's own framing: on a tall canvas the width fit
    // would put the camera behind the arena wall
    const dist = Math.min(this.distance, 1.2 * Math.max((tall * 0.62) / tanV, halfW / (tanV * this.camera.aspect)));
    // `from` is taken on the first tick: a cast switch re-frames the stage right after loading
    // crowd already fills the frame: the camera then sits at the stage's own spot, outside the arena's ring of
    // pillars, and any sideways sway would put a pillar in the shot -> hold still (hits still shake it)
    const capped = dist >= this.distance - 1e-6;
    this.cine = { t: 0, shake: 9, user: false, from: null, centre: c.setY(tall * 0.5), dist, sway: capped ? 0 : 0.5 };
    // Crowd with several pairs: "director" mode instead of a frozen wide shot - each cut frames one pair
    // (camera inside the pillar ring), and the next attacking pair takes the shot after a short hold.
    if (capped && (this.spar?.length || 0) > 1) {
      this.cine.shots = this.spar.map((sp) => {
        const [a, b] = sp.pair.map((i) => targets[i].pos);
        const ttall = Math.max(this.castLeg[sp.pair[0]], this.castLeg[sp.pair[1]]) * 2.3;
        const half = a.distanceTo(b) / 2 + 0.25 + 0.3 * ttall;  // elbow room scales with body size
        const d = Math.min(6.5, 1.25 * Math.max((ttall * 0.62) / tanV, half / (tanV * this.camera.aspect)));
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const back = mid.z < c.z - 0.1;  // back-row pair: look over the front row from higher up
        return { centre: mid.setY(ttall * 0.5), dist: back ? Math.min(6.5, d * 1.15) : d, elev: back ? 0.42 : 0.12 };
      });
      this.cine.focus = 0;
      this.cine.lastCut = -9;
    }
  }

  // director mode: a new attack may take the shot once the current one has been held long enough
  _cineCut(pairIndex) {
    const C = this.cine;
    if (!C?.shots || C.focus === pairIndex || C.t - C.lastCut < 2.6) return;
    C.focus = pairIndex;
    C.lastCut = C.t;
  }

  _endCine() {
    if (!this.cine) return;
    this.cine = null;
    this.setView(this.viewKey);  // the stage's own framing (this.target) was never touched
  }

  _updateCine(dt) {
    const C = this.cine;
    if (!C || C.user) return;
    if (!C.from) {
      C.from = { pos: this.camera.position.clone(), target: (this.controls?.target || this.target).clone() };
      C.base = Math.atan2(C.from.pos.x - C.centre.x, C.from.pos.z - C.centre.z);
      return;
    }
    C.t += dt;
    C.shake += dt;
    if (C.shots) {  // director: glide to the focused pair's shot (critically damped follow, ~0.6 s)
      const S = C.shots[C.focus];
      const a = C.base + 0.18 * Math.sin(C.t * 0.3);
      const goal = new THREE.Vector3(S.centre.x + Math.sin(a) * S.dist, S.centre.y + S.dist * S.elev, S.centre.z + Math.cos(a) * S.dist);
      const k = Math.max(0, 1 - C.shake / 0.22) ** 2 * 0.012 * S.dist;
      goal.x += Math.sin(C.t * 91) * k;
      goal.y += Math.sin(C.t * 77 + 1) * k;
      const f = 1 - Math.exp(-dt * 3.2);
      C.look ??= C.from.target.clone();
      this.camera.position.lerp(goal, f);
      C.look.lerp(S.centre, f);
      this.camera.lookAt(C.look);
      if (this.controls) this.controls.target.copy(C.look);
      return;
    }
    const ease = THREE.MathUtils.smoothstep(C.t, 0, 1.2);
    const a = C.base + C.sway * Math.sin(C.t * 0.22);
    const goal = new THREE.Vector3(C.centre.x + Math.sin(a) * C.dist, C.centre.y + C.dist * 0.18, C.centre.z + Math.cos(a) * C.dist);
    const k = Math.max(0, 1 - C.shake / 0.22) ** 2 * 0.012 * C.dist;  // impact shake
    goal.x += Math.sin(C.t * 91) * k;
    goal.y += Math.sin(C.t * 77 + 1) * k;
    this.camera.position.lerpVectors(C.from.pos, goal, ease);
    const look = new THREE.Vector3().lerpVectors(C.from.target, C.centre, ease);
    this.camera.lookAt(look);
    if (this.controls) this.controls.target.copy(look);
  }

  _impact(atk, def, color = '#ffc56a') {
    if (this.cine) this.cine.shake = 0;
    const a = this.cast[atk].position, d = this.cast[def].position;
    const dir = new THREE.Vector3(d.x - a.x, 0, d.z - a.z).normalize();
    this.impacts = this.impacts.filter((k) => k.atk !== atk && k.def !== def);
    this.impacts.push({ atk, def, t: 0, dir, dist: 0.1 + 0.18 * this.castLeg[def] });  // bigger bodies slide further
    const at = this._chest(def).lerp(this._chest(atk), 0.25);
    this._sparks(at);
    this._flashLight(at, color);
  }

  // one reusable point light per scene: adding/removing lights would recompile every material mid-fight
  _flashLight(at, color) {
    if (!this.impactLight) {
      this.impactLight = new THREE.PointLight('#ffffff', 0, 3.5, 2);
      this.scene.add(this.impactLight);
      this.impactT = 1;
    }
    this.impactLight.position.copy(at);
    this.impactLight.color.set(color);
    this.impactT = 0;
  }

  _chest(i) {
    const b = this.cast[i].getObjectByName('chest');
    return b ? b.getWorldPosition(new THREE.Vector3()) : this.cast[i].position.clone().setY(this.castLeg[i] * 1.5);
  }

  // additive spark burst that falls and fades in under half a second
  _sparks(at, color = '#ffd27a') {
    const n = 44, pos = new Float32Array(n * 3), vel = [];
    for (let k = 0; k < n; k++) {
      pos.set([at.x, at.y, at.z], k * 3);
      vel.push(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.25, Math.random() - 0.5).normalize()
        .multiplyScalar(1.2 + 2.2 * Math.random()));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color, size: 0.12, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    mat.userData.outlineParameters = NO_OUTLINE;
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    (this.fx ??= []).push({ kind: 'sparks', obj: pts, vel, t: 0, life: 0.45 });
  }

  // ranged moves: a projectile flies from the attacker's right hand to the defender's chest
  _launch(atk, def, spec, onHit) {
    const hand = this.cast[atk].getObjectByName('handR');
    const from = hand ? hand.getWorldPosition(new THREE.Vector3()) : this._chest(atk);
    const to = this._chest(def);
    const len = { arrow: 0.55, tracer: 0.6, beam: 0.9, orb: 0 }[spec.kind];
    const glow = (c, o = 1) => {
      const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });
      m.userData.outlineParameters = NO_OUTLINE;
      return m;
    };
    const obj = new THREE.Group();
    if (spec.kind === 'arrow') {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, len, 6), new THREE.MeshStandardMaterial({ color: '#c9a36a' }));
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.06, 8), new THREE.MeshStandardMaterial({ color: '#cfd6de', metalness: 0.8 }));
      tip.position.y = len / 2 + 0.03;
      const trail = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.02, len * 1.6, 6), glow('#bfe9ff', 0.35));
      trail.position.y = -len * 0.9;
      obj.add(shaft, tip, trail);
    } else if (spec.kind === 'orb') {
      obj.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), glow(spec.color)),
        new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), glow(spec.color, 0.35)));
    } else {  // tracer / beam: a long glowing bolt
      obj.add(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, len, 8), glow(spec.color)),
        new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len * 1.1, 8), glow(spec.color, 0.3)));
    }
    const dir = to.clone().sub(from);
    const dist = dir.length();
    dir.normalize();
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);  // geometry runs along +Y
    obj.position.copy(from);
    this.scene.add(obj);
    (this.fx ??= []).push({ kind: 'proj', obj, from, dir, dist, speed: spec.speed, t: 0, life: dist / spec.speed, onHit,
      color: spec.color });
  }

  _updateFx(dt) {
    if (this.impactLight) {  // bright pop on the hit frame, gone in a quarter second
      this.impactT += dt;
      this.impactLight.intensity = 9 * Math.max(0, 1 - this.impactT / 0.25) ** 2;
    }
    for (const f of this.fx || []) {
      f.t += dt;
      if (f.kind === 'sparks') {
        const p = f.obj.geometry.attributes.position;
        f.vel.forEach((v, k) => {
          v.y -= 6 * dt;
          p.setXYZ(k, p.getX(k) + v.x * dt, p.getY(k) + v.y * dt, p.getZ(k) + v.z * dt);
        });
        p.needsUpdate = true;
        f.obj.material.opacity = Math.max(0, 1 - f.t / f.life);
      } else {
        f.obj.position.copy(f.from).addScaledVector(f.dir, Math.min(f.dist, f.t * f.speed));
        if (f.t >= f.life && f.onHit) { f.onHit(); f.onHit = null; if (f.color) this._sparks(f.obj.position, f.color); }
      }
    }
    for (const f of (this.fx || []).filter((x) => x.t >= x.life)) {
      this.scene.remove(f.obj);
      f.obj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    }
    this.fx = (this.fx || []).filter((x) => x.t < x.life);
  }

  // runs after _updateLoco has placed everyone on their marks: offsets the knocked-back defender,
  // drives its flash and freezes both fighters' animation during the hit-stop
  _updateImpacts(dt) {
    this._updateFx(dt);
    if (!this.impacts) return;  // single-model viewers have no stage cast
    const frozen = new Set();
    for (const k of this.impacts) {
      k.t += dt;
      const S = SPAR, t = k.t - S.hitstop;
      if (t < 0) frozen.add(k.atk).add(k.def);
      const push = t < 0 ? 0 : t < S.out ? 1 - (1 - t / S.out) ** 3
        : 1 - THREE.MathUtils.smoothstep(t, S.out + S.hold, S.out + S.hold + S.back);
      this.cast[k.def].position.addScaledVector(k.dir, k.dist * push);
      this.castFlash[k.def].value = S.flash * Math.max(0, 1 - k.t / S.flashFade) ** 2;  // pops on the impact frame, fades at once
    }
    this.impacts = this.impacts.filter((k) => k.t < SPAR.hitstop + SPAR.out + SPAR.hold + SPAR.back);
    (this.mixers || []).forEach((mx, i) => mx && (mx.timeScale = frozen.has(i) ? 0 : 1));
  }

  _clearImpacts() {
    this.impacts = [];
    (this.castFlash || []).forEach((f) => (f.value = 0));
    (this.mixers || []).forEach((mx) => mx && (mx.timeScale = 1));
  }

  _updateLoco(dt) {
    const L = this.loco;
    if (!L) return;
    L.t += dt;
    const blend = THREE.MathUtils.smoothstep(L.t, 0, 0.8);
    this.cast.forEach((m, i) => {
      let pos, yaw;
      if (L.leaving) {
        pos = this.castHome[i].pos; yaw = this.castHome[i].yaw;
      } else if (L.targets) {
        ({ pos, yaw } = L.targets[i]);
      } else {
        const th = L.theta[i] + L.omega * L.t;
        pos = new THREE.Vector3(L.R * Math.cos(th), this.castHome[i].pos.y, L.R * Math.sin(th));
        yaw = Math.atan2(-Math.sin(th), Math.cos(th));  // face along the counter-clockwise tangent
      }
      m.position.lerpVectors(L.from[i].pos, pos, blend);
      const d = Math.atan2(Math.sin(yaw - L.from[i].yaw), Math.cos(yaw - L.from[i].yaw));
      m.rotation.y = L.from[i].yaw + d * blend;
    });
    if (L.leaving && blend >= 1) this.loco = null;
  }

  playClip(name) {
    if (!this.mixer) return;
    this.mixer.stopAllAction();
    const clip = this.clips.find((c) => c.name === name);
    if (clip) this.mixer.clipAction(clip).play();
  }

  setView(key) {
    this.viewKey = key;
    const a = THREE.MathUtils.degToRad(VIEWS[key] ?? 0);
    this.camera.position.set(
      Math.sin(a) * this.distance,
      this.target.y + this.distance * (this.sceneHeight ?? 0.12),
      Math.cos(a) * this.distance,
    );
    this.camera.lookAt(this.target);
    if (this.controls) {
      this.controls.target.copy(this.target);
      this.controls.update();
    }
  }

  // 'pbr' (default) | 'toon': cel shading (toon ramp + inverted-hull outlines) for anime characters | 'ink' | 'line': the model's
  // own colours (light painted in) with a thin outline
  setShading(mode) {
    this.shading = mode;
    this.outline = LINE[mode] ? ((this.outlines ??= {})[mode] ??= new Outline(this.renderer, LINE[mode])) : null;
    if (LINE[mode]) this.renderer.toneMapping = mode === 'ink' ? THREE.NoToneMapping : THREE.NeutralToneMapping;
    else {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    }
    if (this.ground) {  // paper ground for ink, stone otherwise
      this.ground.material.color.set(mode === 'ink' ? '#e4d9c3' : '#6b6258');
    }
    this._applyMaterials();
  }

  _toonFor(m, mesh) { return toonMaterial(m, mesh?.userData.faceRig); }

  _inkFor(m) { return inkMaterial(m); }

  _applyMaterials() {
    for (const root of [this.model, ...(this.cast || [])].filter(Boolean)) root.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.orig ??= o.material;
      const m = o.userData.orig;
      const mode = this.debugMode || 'lit', own = [m, o.userData.toon, o.userData.ink];
      if (!own.includes(o.material)) o.material.dispose();  // (a debug view's)
      if (mode === 'albedo')
        o.material = new THREE.MeshBasicMaterial({ map: m.map || null, color: m.color, vertexColors: !!o.geometry.attributes.color });
      else if (mode === 'wire') o.material = new THREE.MeshBasicMaterial({ color: '#37e0c8', wireframe: true });
      else if (mode === 'clay')   // form only (no painted light): dents and bulges read as they are
        o.material = new THREE.MeshStandardMaterial({ color: '#cdbdb4', roughness: 0.55, metalness: 0, side: THREE.DoubleSide });
      else if (this.shading === 'toon') o.material = (o.userData.toon ??= this._toonFor(m, o));
      else if (this.shading === 'ink') o.material = (o.userData.ink ??= this._inkFor(m));
      else {
        o.material = m;
        // (no dark ring round the eyeballs, nor round the lashes)
        if (this.shading === 'line') m.userData.outlineParameters = /ocular|iris|eyelid|lash|clock/i.test(m.name || '') ? NO_OUTLINE : LINE.line;
      }
      if (mode !== 'lit') o.material.userData.outlineParameters = NO_OUTLINE;
      if (o.userData.flash) withFlash(o.material, o.userData.flash);
    });
  }

  setDebug(mode) {
    this.debugMode = mode;
    return this._applyMaterials();
  }

  renderOnce(dt = 0) {
    this.advance(dt);
    if (this.faceRigs?.length && this.shading === 'toon') {
      const L = this._keyLightDir();
      for (const r of this.faceRigs) updateFaceRig(r, L);
    }
    const t = performance.now() / 1000;
    // procedural blink for models exported with a 'Blink' morph target
    const blinkPhase = (t % 3.6) / 3.6;
    const blink = blinkPhase > 0.955 ? Math.sin(((blinkPhase - 0.955) / 0.045) * Math.PI) : 0;
    for (const root of [this.model, ...(this.cast || [])]) root?.traverse((o) => {
      const i = o.morphTargetDictionary?.Blink;
      if (i !== undefined) o.morphTargetInfluences[i] = blink;
    });
    for (const f of this.flickers)
      f.light.intensity = f.base * (0.85 + 0.15 * Math.sin(t * 13 + f.seed) * Math.sin(t * 7.3 + f.seed * 2));
    if (this.controls) this.controls.update();
    if (this.sceneMode && this.controls) {  // on the stage: whatever stands between the camera and the cast (a pillar, its banner) is cut away
      const c = this.camera, d = c.position.distanceTo(this.controls.target);
      c.near = THREE.MathUtils.clamp(Math.min(d * 0.42, c.position.y * 2.2), 0.05, 4);
      if (this.clearFront) {     // all of it up to clearFront metres before the middle, but none of the floor the picture ends on
        const half = THREE.MathUtils.degToRad(c.fov / 2), down = Math.asin(THREE.MathUtils.clamp((c.position.y - this.controls.target.y) / d, -1, 1)) + half;
        const floor = down > 0.02 ? (0.94 * c.position.y * Math.cos(half)) / Math.sin(down) : Infinity;
        c.near = Math.max(c.near, Math.min(d - this.clearFront, floor));
      }
      c.updateProjectionMatrix();
    }
    if (this.outline) this.outline.render(this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
  }

  _addFaceRig(root) {
    const rig = makeFaceRig(root);
    if (!rig) return;
    rig.root = root;
    root.traverse((o) => { if (o.isSkinnedMesh && o.geometry.attributes._facemask) o.userData.faceRig = rig; });
    this.faceRigs.push(rig);
  }

  // direction towards the key light for face shading: the shadow-casting directional light
  // (rim lights can be brighter than the key, so intensity alone picks the wrong one)
  _keyLightDir() {
    let best = null;
    const score = (l) => (l.castShadow ? 100 : 0) + l.intensity;
    this.lightGroup.traverse((l) => { if (l.isDirectionalLight && (!best || score(l) > score(best))) best = l; });
    const d = new THREE.Vector3(0.3, 1, 1);
    if (best) d.copy(best.getWorldPosition(new THREE.Vector3())).sub(best.target.getWorldPosition(new THREE.Vector3()));
    return d.normalize();
  }

  // animation + secondary motion without drawing (headless renders step to a clip time this way)
  advance(dt) {
    this._updateLoco(dt);
    this._updateSpar(dt);
    this._updateCine(dt);
    for (const f of this.ticks) f(dt);
    if (this.mixer) this.mixer.update(dt);
    for (const m of this.mixers || []) m?.update(dt);
    this.springs?.update(dt);
    for (const sp of this.castSprings || []) sp.update(dt);
  }

  // jump to `t` seconds into the current clip, simulating springs at 60 Hz on the way
  seek(t) {
    this.springs?.reset();
    for (const sp of this.castSprings || []) sp.reset();
    for (let k = 0, n = Math.round(t / STEP); k < n; k++) this.advance(STEP);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.getDelta();
    const gen = (this.gen = (this.gen || 0) + 1);  // stopped and started within a frame: still one loop
    const loop = () => {
      if (!this.running || gen !== this.gen) return;
      this.renderOnce(this.clock.getDelta());
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // (pinned: being recorded, goes on out of sight)
  stop() {
    if (!this.pinned) this.running = false;
  }
}

const RAMPS = {};

// Cel-shaded copy of a glTF material (3-band ramp + fresnel rim); `rig` (makeFaceRig) adds SDF face shadows.
export function toonMaterial(m, rig = null) {
  const t = new THREE.MeshToonMaterial({
    map: m.map || null, color: m.color ? m.color.clone() : new THREE.Color(1, 1, 1),
    emissive: m.emissive ? m.emissive.clone() : new THREE.Color(0, 0, 0), emissiveMap: m.emissiveMap || null,
    emissiveIntensity: m.emissiveIntensity ?? 1, gradientMap: (RAMPS.toon ??= toonRamp()), vertexColors: m.vertexColors,
  });
  // anime rim light: fresnel term added after lighting so dark clothes keep a readable silhouette
  t.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
      float rimF = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 4.0);
      vec3 rimC = min(0.42 * vec3(0.55, 0.6, 0.7) + 1.5 * diffuseColor.rgb, vec3(0.55, 0.6, 0.7));  // (in the cloth's own colour: no grey sheen on black)
      outgoingLight += rimC * smoothstep(0.40, 0.62, rimF) * 0.45 * (1.0 - FACE_MASK);
      #include <opaque_fragment>`);
    if (!rig) {
      sh.fragmentShader = '#define FACE_MASK 0.0\n' + sh.fragmentShader;
      return;
    }
    Object.assign(sh.uniforms, rig.uniforms);
    sh.vertexShader = '#define FACE_SDF\nattribute float _facemask;\nvarying float vFaceMask;\nvarying vec3 vFaceWorld;\n'
      + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + FACE_VERT);
    sh.fragmentShader = '#define FACE_SDF\n#define FACE_MASK step(0.5, vFaceMask)\nvarying float vFaceMask;\nvarying vec3 vFaceWorld;\n'
      + 'uniform vec3 uFaceCentre, uFaceF, uFaceR, uFaceU, uFaceLight;\nuniform vec2 uFaceSize;\n'
      + sh.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + FACE_FRAG)
        // anime faces take no cast shadows (hair bangs would smear the clean SDF boundary)
        .replace('#include <lights_fragment_begin>',
          THREE.ShaderChunk.lights_fragment_begin.replaceAll('&& receiveShadow )', '&& receiveShadow && vFaceMask < 0.5 )'));
  };
  t.customProgramCacheKey = () => (rig ? 'toon-face' : 'toon');
  return t;
}

// ink-wash: luminance -> ink tones, red accents kept, paper grain, toon bands
export function inkMaterial(m) {
  const t = new THREE.MeshToonMaterial({
    map: m.map || null, color: m.color ? m.color.clone() : new THREE.Color(1, 1, 1),
    gradientMap: (RAMPS.ink ??= inkRamp()), vertexColors: m.vertexColors,
    emissive: m.emissive ? m.emissive.clone().multiplyScalar(0.25) : new THREE.Color(0, 0, 0), emissiveMap: m.emissiveMap || null,
  });
  t.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        float redness = smoothstep(0.25, 0.4, diffuseColor.r - max(diffuseColor.g, diffuseColor.b));  // only true reds
        vec3 inkTone = mix(vec3(0.07, 0.07, 0.08), vec3(0.97, 0.95, 0.9), smoothstep(0.015, 0.6, lum));
        diffuseColor.rgb = mix(inkTone, vec3(0.72, 0.14, 0.11), redness);`)
      .replace('#include <opaque_fragment>', `
        float g = fract(sin(dot(floor(gl_FragCoord.xy * 0.75), vec2(12.9898, 78.233))) * 43758.5453);
        outgoingLight *= 0.9 + 0.1 * g;               // paper grain / dry brush
        outgoingLight = mix(outgoingLight, vec3(0.93, 0.9, 0.84), 0.06);
        #include <opaque_fragment>`);
  };
  return t;
}

export function meshStats(root) {
  let tris = 0, verts = 0, meshes = 0, bones = 0;
  const mats = new Set(), texs = new Set();
  root.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      const g = o.geometry;
      verts += g.attributes.position.count;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach((m) => {
        mats.add(m.uuid);
        ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'].forEach((k) => m[k] && texs.add(m[k].uuid));
      });
      if (o.isSkinnedMesh) bones = Math.max(bones, o.skeleton.bones.length);
    }
  });
  let physics = 0;  // spring chains + colliders (see SpringBones), counted apart from the 19-bone body rig
  root.traverse((o) => { if (o.isBone && /^(spring|col|cap)_/.test(o.name)) physics++; });
  return { triangles: Math.round(tris), vertices: verts, meshes, materials: mats.size, textures: texs.size,
    bones: bones && Math.max(0, bones - physics), physicsBones: physics };
}

export function gradientTexture(top, bottom) {
  const c = document.createElement('canvas');
  c.width = 2;
  c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, top);
  grd.addColorStop(1, bottom);
  g.fillStyle = grd;
  g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
