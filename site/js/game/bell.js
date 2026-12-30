// The two temple bells of 雲海神苑 (model: blender/build_traps.py --char bell). Any blow makes one ring, whoever deals it, and so does any
// blast: its voice goes out in a ring and holds every opponent it passes for a moment, and their shots in the air come to nothing. The hero it does
// no harm. It is never quite the same twice in a row: until it has swung out it only clanks (small lights at the lotus say it is ready).
// What the ring costs whom is settled in main.js (_traps).
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF, NO_OUTLINE } from '../viewer.js';
import { Traps } from './traps.js';

export const BELL = { R: 6.4, great: 8.4, v: 15, foe: 14, boss: 12, stun: 1.9, rest: 10 };   // how far it is heard (great: after a heavy blow), how fast (m/s)
const AT = [[8.18, -5.31], [-8.18, 5.31]];
const X = new THREE.Vector3(1, 0, 0);

// the sound made visible: thin shells that swell out of the bell, brightest where one looks along them
function shell() {
  const m = new THREE.ShaderMaterial({
    uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    vertexShader: `varying vec3 vN, vV; varying float vY;
      void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; vY = position.y; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float k; varying vec3 vN, vV; varying float vY;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 6.0), foot = smoothstep(0.10, 0.0, vY);
        float a = (rim * 0.85 + foot * 0.45) * smoothstep(-0.02, 0.02, vY) * (1.0 - k) * smoothstep(0.0, 0.06, k);
        gl_FragColor = vec4(mix(vec3(1.0, 0.62, 0.20), vec3(1.0, 0.92, 0.66), rim), a);
        #include <colorspace_fragment>
      }` });
  m.userData.outlineParameters = NO_OUTLINE;
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), m);
  o.visible = false;
  o.frustumCulled = false;
  o.renderOrder = 5;
  return o;
}

export class Bells extends Traps {
  static load(id, onProgress) { return loadGLTF('assets/game/level/bell.glb', onProgress); }

  constructor(scene, level, fx, id, gltf) {
    super(scene, level, fx, id, null);
    this.kind = 'bell';
    this.group = new THREE.Group();
    scene.add(this.group);
    gltf.scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material.userData.outlineParameters = NO_OUTLINE; } });
    for (const [x, z] of AT) {
      const obj = SkeletonUtils.clone(gltf.scene), y = this._ground(x, z) - 0.02, yaw = Math.atan2(-x, -z), c = Math.cos(yaw), s = Math.sin(yaw);
      obj.position.set(x, y, z);
      obj.rotation.y = yaw;                                   // (it faces the middle of the court)
      this.group.add(obj);
      let bone = null;
      obj.traverse((o) => { if (o.isBone && o.name === 'bell') bone = o; });
      obj.updateMatrixWorld(true);
      const all = obj.getWorldQuaternion(new THREE.Quaternion()).invert(), up = bone.parent.getWorldQuaternion(new THREE.Quaternion()).premultiply(all);
      this.items.push({ x, y, z, yaw, obj, bone, rest0: bone.quaternion.clone(), axis: X.clone().applyQuaternion(up.invert()), shells: [shell(), shell(), shell()] });
      for (const q of this.items.at(-1).shells) { q.position.set(x, y + 0.9, z); this.group.add(q); }
      const at = (a) => ({ x: x + a * c, z: z - a * s });      // along the frame
      for (const a of [-0.77, 0.77]) level.colliders.push({ type: 'cyl', ...at(a), r: 0.13, y0: -1, y1: y + 2.1 });
      level.colliders.push({ type: 'cyl', x, z, r: 0.36, y0: y + 0.3, y1: y + 2.1 });
      level.platforms.push({ type: 'box', x, z, hx: 1.10, hz: 0.56, rot: yaw, c, s, y0: -1, y1: y + 0.12 });
    }
    level.traps = this.items;
    this.reset();
  }

  strike(it, by, big = false) {
    if (it.wait > 0) {                                        // not swung out yet: a clank
      if (it.t > 0.4) { it.w += 0.5 * this._way(it, by); it.t = 0; this.out.push({ type: 'clank', it, at: new THREE.Vector3(it.x, it.y + 1.1, it.z) }); }
      return false;
    }
    Object.assign(it, { t: 0, wait: BELL.rest, wave: 0, far: big ? BELL.great : BELL.R, big, heard: new Set() });
    it.w = (big ? 2.7 : 2.0) * this._way(it, by);
    this.out.push({ type: 'toll', it, big, by, at: new THREE.Vector3(it.x, it.y + 1.1, it.z) });
    return true;
  }

  // which way it swings: away from whoever struck it
  _way(it, by) { return by && (by.pos.x - it.x) * Math.sin(it.yaw) + (by.pos.z - it.z) * Math.cos(it.yaw) < 0 ? -1 : 1; }

  update(dt, { bodies }) {
    const out = this.out; this.out = [];
    this.time = (this.time || 0) + dt;
    for (const it of this.items) {
      it.t += dt;
      if (it.wait > 0 && (it.wait -= dt) <= 0) this.fx.sparks(new THREE.Vector3(it.x, it.y + 1.0, it.z), '#ffe2a0', 16, 0.4);
      if (it.a || it.w) {                                     // it swings, and slowly comes to rest
        it.w += (-11.5 * Math.sin(it.a) - 0.42 * it.w) * dt;
        it.a += it.w * dt;
        if (Math.abs(it.a) < 0.002 && Math.abs(it.w) < 0.004) it.a = it.w = 0;
        it.bone.quaternion.setFromAxisAngle(it.axis, it.a).multiply(it.rest0);
      }
      if (it.wait <= 0 && (it.glint = (it.glint || 0) + dt) > 0.55) {   // ready: a light or two where it is struck
        it.glint = 0;
        const s = Math.random() < 0.8 ? 1 : -1;
        this.fx.sparks(new THREE.Vector3(it.x + s * 0.40 * Math.sin(it.yaw), it.y + 0.95, it.z + s * 0.40 * Math.cos(it.yaw)), '#ffe2a0', 2, 0.16);
      }
      if (it.wave !== null) {
        it.wave += BELL.v * dt;
        for (const f of bodies.slice(1)) {
          if (!f.alive || f.gone || it.heard.has(f) || Math.abs(f.pos.y - it.y) > 6 || f.edge(it.x, it.z) > Math.min(it.wave, it.far)) continue;
          it.heard.add(f);
          out.push({ type: 'tolled', it, f });
        }
        this.fx.hush(it.x, it.z, Math.min(it.wave, it.far));
        const T = it.far / BELL.v;
        for (const [k, o] of it.shells.entries()) {
          const q = (it.wave / BELL.v - k * 0.11) / (T * 1.35);
          o.visible = q > 0 && q < 1;
          o.scale.setScalar(Math.max(0.01, it.far * 1.08 * (1 - (1 - q) ** 1.7)));
          o.material.uniforms.k.value = q;
        }
        if (it.wave > it.far * 1.35 + BELL.v * 0.25) { it.wave = null; for (const o of it.shells) o.visible = false; }
      }
    }
    return out;
  }

  // a shot that strikes the bell itself
  graze(p, by) {
    for (const it of this.items) if (p.y > it.y + 0.6 && p.y < it.y + 1.8 && Math.hypot(p.x - it.x, p.z - it.z) < 0.5) this.strike(it, by);
  }

  aside(me, inp) { return inp; }
  restore() {}

  reset() {
    this.out = [];
    for (const it of this.items) {
      Object.assign(it, { t: 9, wait: 0, a: 0, w: 0, wave: null, heard: new Set() });
      it.bone?.quaternion.copy(it.rest0);
      for (const o of it.shells || []) o.visible = false;
    }
  }
}
