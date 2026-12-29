// A playable character: the GLB, its materials (PBR / toon / ink like the comparison page), spring bones,
// and a small animation controller (locomotion blend space + one-shot moves with cross-fades).
import { seaLit } from './sea.js';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF, SpringBones, makeFaceRig, updateFaceRig, toonMaterial, inkMaterial, withFlash, legLength,
  LOCO, BASE_CLIPS, NO_OUTLINE, LINE } from '../viewer.js';

// a steady colour mixed in after lighting (uTint.a = strength): the enraged boss glows red, a burning hero
// orange. Applied before the hit flash so a flash still reads white on top of it.
function withTint(mat, u) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey() + '+tint';
  mat.onBeforeCompile = function (sh, renderer) {
    prev.call(this, sh, renderer);
    sh.uniforms.uTint = u;
    seaLit(sh, true);  // (the light under water: nothing on dry land)
    sh.fragmentShader = 'uniform vec4 uTint;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight = mix(outgoingLight, uTint.rgb, uTint.a);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => key;
  mat.userData.sea = true;
  mat.needsUpdate = true;
}

// downloads are shared: several opponents can be the same character, each gets its own skinned copy
const CACHE = new Map();
export function loadModel(url, onProgress) {
  if (!CACHE.has(url)) CACHE.set(url, loadGLTF(url, onProgress).catch((e) => { CACHE.delete(url); throw e; }));
  return CACHE.get(url);
}

// the player's own models are the big ones: the last few stay, one looked at longer ago gives its memory back
// (chosen again, it comes out of the browser's cache)
const KEEP = 3, recent = [];
export function keepModel(url) {
  if (recent.includes(url)) recent.splice(recent.indexOf(url), 1);
  recent.unshift(url);
  for (const old of recent.splice(KEEP)) {
    const gone = CACHE.get(old);
    CACHE.delete(old);
    gone?.then(({ scene }) => scene.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [o.material].flat()) for (const v of Object.values(m || {})) if (v?.isTexture) v.dispose();
    }));
  }
}

// Jump clip landmarks (blender/build_character.py jump_keys, 24 fps): take-off f13, apex f19, falling f26,
// touch-down ~f28, landing absorbed by f30, settled at f40
export const JUMP = { takeoff: 13 / 24, apex: 19 / 24, fall: 26 / 24, touch: 28 / 24, end: 40 / 24 };

const smooth = (t) => t * t * (3 - 2 * t);

// Weights of every playing layer always add up to 1, so the mixer never blends towards the bind pose.
// Layers: 'loco' (Idle / Walk / Run blended by speed, Walk and Run phase-locked) or one clip played once.
export class Animator {
  constructor(root, clips) {
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = new Map(clips.map((c) => [c.name, c]));
    this.actions = new Map();
    for (const c of clips) {
      const a = this.mixer.clipAction(c);
      a.setLoop(THREE.LoopRepeat, Infinity);
      a.play();
      a.setEffectiveTimeScale(0);  // times are driven here, not by the mixer
      a.setEffectiveWeight(0);
      this.actions.set(c.name, a);
    }
    this.w = new Map([['loco', 1]]);
    this.fade = null;
    this.shot = null;
    this.phase = 0;
    this.idleT = 0;
    this.freeze = 0;  // hit-stop: seconds left with every clip held still
  }

  has(name) { return this.clips.has(name); }
  clip(name) { return this.clips.get(name); }

  _fadeTo(key, dur) {
    if (!this.w.has(key)) this.w.set(key, 0);
    this.fade = { key, t: 0, dur: Math.max(dur, 1e-3), from: new Map(this.w) };
  }

  // play a clip once; speed 0 = the caller drives shot.t itself (jump airtime); events fire as t passes them
  play(name, { fade = 0.12, speed = 1, from = 0, to = null, events = [], hold = false } = {}) {
    const clip = this.clips.get(name);
    if (!clip) return null;
    const key = 'clip:' + name;
    this._fadeTo(key, fade);
    this.shot = { key, name, clip, t: from, speed, to: to ?? clip.duration, events: events.map((e) => ({ ...e })), hold, done: false };
    return this.shot;
  }

  loco(fade = 0.18) {
    if (!this.shot) return;
    this.shot = null;
    this._fadeTo('loco', fade);
  }

  // speed: current ground speed (m/s); gait: { walk, run } speeds and strides from the actor
  update(dt, speed, gait) {
    const frozen = this.freeze > 0;
    this.freeze = Math.max(0, this.freeze - dt);
    const adt = frozen ? 0 : dt;
    if (this.fade) {
      const f = this.fade;
      f.t += dt;
      const k = smooth(Math.min(1, f.t / f.dur));
      for (const [key, w0] of f.from) this.w.set(key, key === f.key ? w0 + (1 - w0) * k : w0 * (1 - k));
      if (k >= 1) {
        for (const key of [...this.w.keys()]) if (key !== f.key) this.w.delete(key);
        this.fade = null;
      }
    }
    // one-shot clip time + events
    const S = this.shot;
    if (S && !S.done) {
      const prev = S.t;
      S.t += adt * S.speed;
      for (const e of S.events) if (!e.fired && prev <= e.t && S.t >= e.t) { e.fired = true; e.fn(); }
      if (S.speed > 0 && S.t >= S.to) {
        S.t = S.to;
        S.done = true;
        if (!S.hold) this.loco(0.22);
      }
    }
    // locomotion blend space: idle -> walk -> run, walk/run share one phase so the feet never skip
    const a = THREE.MathUtils.clamp(speed / gait.walk, 0, 1);
    const b = THREE.MathUtils.clamp((speed - gait.walk) / (gait.run - gait.walk), 0, 1);
    const stride = THREE.MathUtils.lerp(gait.walkStride, gait.runStride, b);
    this.phase = (this.phase + (adt * Math.max(speed, 0.6 * gait.walk)) / stride) % 1;
    this.idleT += adt;
    const loco = this.w.get('loco') || 0;
    const set = (name, weight, time) => {
      const act = this.actions.get(name);
      if (!act) return;
      act.time = time;
      act.setEffectiveWeight(weight);
    };
    for (const act of this.actions.values()) act.setEffectiveWeight(0);
    const idle = this.clips.get('Idle'), walk = this.clips.get('Walk'), run = this.clips.get('Run');
    if (idle) set('Idle', loco * (1 - a), this.idleT % idle.duration);
    if (walk) set('Walk', loco * a * (1 - b), this.phase * walk.duration);
    if (run) set('Run', loco * a * b, this.phase * run.duration);
    for (const [key, w] of this.w) {
      if (key === 'loco' || w <= 0) continue;
      const name = key.slice(5), act = this.actions.get(name);
      const t = key === this.shot?.key ? this.shot.t : act.time;  // fading-out clips hold their last time
      set(name, w, Math.min(t, this.clips.get(name).duration - 1e-4));
    }
    this.mixer.update(dt);
  }
}

export class Actor {
  // url: the full model for the player, LOD1 for opponents (smaller download, same rig and clips)
  // scale: the boss is the same model, bigger (speeds, reach and the collision capsule follow the size)
  static async load(spec, onProgress, url = spec.url, scale = 1) {
    return new Actor(await loadModel(url, onProgress), spec, scale);
  }

  // spec.scale: a model built at another size (the Muse Kurumi is modelled 1 m tall)
  constructor(gltf, spec, scale = 1) {
    this.spec = spec;
    scale *= spec.scale || 1;
    this.root = new THREE.Group();  // position = feet, rotation.y = facing (glTF front is +Z)
    this.root.rotation.order = 'YXZ';  // yaw first, then a knock-down tilt about the body's own x axis
    this.model = cloneSkinned(gltf.scene);
    this.model.scale.setScalar(scale);
    this.root.add(this.model);
    this.flash = { value: 0 };
    this.tint = { value: new THREE.Vector4(1, 0.3, 0.1, 0) };  // rgb + strength
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.material = o.material.clone();  // per instance: the hit flash must not light up a twin
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;  // skinned bounds do not follow the animation
    });
    // size from the bind pose
    this.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.model);
    // (spec.stands: how tall the body is where something held up reaches higher - an umbrella is no head to hit)
    this.height = spec.stands ? spec.stands * scale : box.max.y - box.min.y;
    this.leg = legLength(this.model);
    this.radius = spec.radius ? spec.radius * scale : THREE.MathUtils.clamp(this.height * 0.17, 0.24, 0.5 * scale);
    this.faceRig = spec.shading === 'toon' ? makeFaceRig(this.model) : null;
    this._materials(spec.shading, spec.outline);
    this.anim = new Animator(this.model, gltf.animations);
    this.springs = new SpringBones(this.model);
    // signature move = the clip that is not one of the shared ones (Attack, Thrust, Shoot, Cast, ...); the other two strikes of
    // the chain are Combo2 and Combo3 (the heavy one: also the charged blow and the plunge)
    this.move = gltf.animations.find((c) => !BASE_CLIPS.includes(c.name)) || null;
    this.strikes = [this.move, this.anim.clip('Combo2') || this.move, this.anim.clip('Combo3') || this.move];
    const walk = this.anim.clip('Walk'), run = this.anim.clip('Run');
    const walkStride = LOCO.Walk * this.leg, runStride = LOCO.Run * this.leg;
    const natWalk = walk ? walkStride / walk.duration : 1.4, natRun = run ? runStride / run.duration : 3;
    // game speeds: a brisk jog by default (short chibi legs pedal faster rather than crawl)
    this.gait = {
      walk: Math.max(natWalk, 1.3),
      run: THREE.MathUtils.clamp(natRun * 1.55, 3.8, 6.2),
      walkStride, runStride,
    };
    if (spec.gait) for (const k in spec.gait) this.gait[k] = spec.gait[k] * scale;   // (a beast: legs of its own)
    this.gait.sprint = this.gait.run * 1.4;
    this.body = spec.body?.map(([at, r]) => [at * scale, r * scale]) || null;         // (see Player.nearest)
    this.blink = [];
    this.model.traverse((o) => { if (o.morphTargetDictionary?.Blink !== undefined) this.blink.push(o); });
  }

  // outline: a character can carry its own ink line (spec.outline) over its own materials; the eyes,
  // irises, lids and lashes never get one (a dark ring round the eyeballs)
  _materials(shading, outline) {
    const own = outline ? { thickness: outline.thickness, color: outline.color, alpha: 1, visible: true } : null;
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if (shading === 'toon') o.material = toonMaterial(m, o.isSkinnedMesh && o.geometry.attributes._facemask ? this.faceRig : null);
      else if (shading === 'ink') o.material = inkMaterial(m);
      const eye = /ocular|iris|eyelid|lash|clock/i.test(m.name || '');
      o.material.userData.outlineParameters = own && !eye ? own : LINE[shading] || NO_OUTLINE;
      withTint(o.material, this.tint);
      withFlash(o.material, this.flash);
    });
  }

  // world position of a bone (chest / hands) for effects
  bonePos(name, fallbackY = 0.6) {
    const b = this.model.getObjectByName(name);
    if (b) return b.getWorldPosition(new THREE.Vector3());
    return this.root.position.clone().add(new THREE.Vector3(0, this.height * fallbackY, 0));
  }

  forward() {
    const a = this.root.rotation.y;
    return new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
  }

  // still: nobody sees the cloth move this time (viewer.js, SpringBones.update)
  update(dt, speed, lightDir, time, still = false) {
    this.anim.update(dt, speed, this.gait);
    this.springs.update(dt, still);
    if (this.faceRig) updateFaceRig(this.faceRig, lightDir);
    const ph = (time % 3.6) / 3.6;
    const blink = ph > 0.955 ? Math.sin(((ph - 0.955) / 0.045) * Math.PI) : 0;
    for (const o of this.blink) o.morphTargetInfluences[o.morphTargetDictionary.Blink] = blink;
    this.flash.value = Math.max(0, this.flash.value - dt * 2.5);
  }

  // ground ring under the feet: ember red marks an opponent
  marker(color) {
    const r = this.radius * 1.7;
    const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.78, r, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }));
    m.material.userData.outlineParameters = NO_OUTLINE;
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.03;
    m.renderOrder = 1;
    this.root.add(m);
    this.ring = m;
  }

  // geometry and textures stay cached for the next copy; only per-instance materials go
  dispose() {
    this.trail?.dispose();  // (trail.js; it lies in the scene, not on the body)
    this.root.removeFromParent();
    this.model.traverse((o) => o.material?.dispose());
    this.ring?.geometry.dispose();
  }
}
