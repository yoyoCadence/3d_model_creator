// What lies in wait in the scenes (models: blender/build_traps.py). The two here; the ponds of 霜月古城 that break are in thinice.js, the temple
// bells of 雲海神苑 in bell.js: both extend this class.
//
//   clam    大硨磲, the drowned palace: it lies open, a pearl in its cup. Whoever stands in it has a moment (the mantle flares) before it
//           shuts on them and holds them - opponents long, the hero shortly (any button struggles free sooner). The pearl heals the hero who
//           takes it, once a wave: in, and out again with a dodge - or with an opponent close behind.
//   geyser  熔岩泉, the magma altar: every now and then one of them seethes (a ring on the ground says how far) and spouts: burnt and thrown,
//           whoever stands there. Struck, it goes off at once, and what the hero sets off hurts opponents only (the ring is gold).
//
// This file moves them and says what they did; what it costs whom is settled in main.js (_traps).
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF, NO_OUTLINE } from '../viewer.js';
import { noiseTexture } from './lava.js';

export const CLAM = { warn: 0.42, shut: 0.09, hero: 9, foe: 28, boss: 16, hold: 1.1, stun: 2.3, stay: 2.4, heal: 16, wise: 0.3, a: 0.92, b: 0.52 };   // a, b: half its length, half its width
export const GEYSER = { first: 11, every: [9, 16], warn: 1.9, set: 0.75, run: 1.25, R: 2.1, hero: 15, foe: 40, boss: 24, up: 8.8, rest: 9, wise: 0.5, tall: 6.2 };
const JET = { v: 13.6, g: 17, run: 0.95 };                    // the spout: how fast it goes up, what pulls it down, how long it pours
const OPEN = 56, REST = 66, HELD = 21;                        // how far each valve leans out (degrees): as modelled, at rest, closed on somebody
// [x, z, which way it lies] / [x, z, size]
const SPOTS = {
  deep: { file: 'clam', at: [[6.35, 0.35, 1.45], [-6.35, -0.35, 1.70], [-13.9, 9.4, 0.5], [9.8, -14.3, 2.5]] },
  magma: { file: 'geyser', at: [[2.45, -5.15, 0.84], [-2.45, 5.15, 0.84], [16.6, -11.6, 1.0], [-15.6, -12.3, 1.0], [-1.2, 18.2, 1.0]] },
};
const X = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), RAD = Math.PI / 180;

// an opponent's input, bent round (x, z) by the nearer side if the way it is going leads within R of it; undefined: nothing in the way
export function steer(me, inp, x, z, R) {
  const l = Math.hypot(inp.x || 0, inp.y || 0);
  if (l < 0.01) return undefined;
  const dx = me.pos.x - x, dz = me.pos.z - z, ux = inp.x / l, uz = -inp.y / l, ahead = -(dx * ux + dz * uz), off = dx * uz - dz * ux;     // how far along its path it lies, and to which side
  if (ahead < 0.1 || ahead > 2.4 || Math.abs(off) > R) return undefined;
  const s = off >= 0 ? 1 : -1, k = 1 - Math.abs(off) / R + 0.35, vx = ux + uz * s * k * 1.6, vz = uz - ux * s * k * 1.6, n = Math.hypot(vx, vz);
  return { ...inp, x: (vx / n) * l, y: (-vz / n) * l };
}

export class Traps {
  static async load(id, onProgress) {
    const S = SPOTS[id];
    return S ? loadGLTF(`assets/game/level/${S.file}.glb`, onProgress) : null;
  }

  constructor(scene, level, fx, id, gltf) {
    Object.assign(this, { scene, level, fx, kind: gltf ? SPOTS[id].file : null, items: [] });
    if (!gltf) return;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.u = { t: { value: 0 }, map: { value: noiseTexture() } };
    this[this.kind === 'clam' ? '_clams' : '_geysers'](SPOTS[id].at, gltf.scene);
    level.traps = this.items;                               // (no pots on them: props.js)
    this.reset();
  }

  _ground(x, z) { return this.level.groundAt(x, z, 3, 0, 0); }

  // ---- the clams
  _clams(spots, model) {
    model.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material.userData.outlineParameters = NO_OUTLINE; } });
    for (const [x, z, yaw] of spots) {
      const obj = SkeletonUtils.clone(model), y = this._ground(x, z);
      obj.traverse((o) => { if (o.isMesh) o.material = o.material.clone(); });
      obj.position.set(x, y - 0.03, z);
      obj.rotation.y = yaw;
      this.group.add(obj);
      obj.updateMatrixWorld(true);
      const bone = {}, mats = [];
      obj.traverse((o) => { if (o.isBone) bone[o.name.replace('.', '')] = o; if (o.isMesh) mats.push(o.material); });
      const it = { x, y, z, yaw, obj, bone, mats, c: Math.cos(yaw), s: Math.sin(yaw), ph: spots.indexOf(spots.find((q) => q[0] === x)) * 1.7 };
      // the hinge runs along the clam's own x: a turn about it, in the bone's own terms
      const q0 = new THREE.Quaternion(), all = obj.getWorldQuaternion(new THREE.Quaternion()).invert();
      for (const k of ['valveL', 'valveR']) {
        const b = bone[k];
        b.parent.getWorldQuaternion(q0).premultiply(all);
        it[k] = { b, rest: b.quaternion.clone(), axis: X.clone().applyQuaternion(q0.clone().invert()), sign: k === 'valveL' ? 1 : -1 };
      }
      this.items.push(it);
    }
  }

  // [along, across] of a spot, in the clam's own terms
  _in(it, x, z) { const dx = x - it.x, dz = z - it.z; return [dx * it.c - dz * it.s, dx * it.s + dz * it.c]; }
  inside(it, f, grow = 0) {
    const [a, b] = this._in(it, f.pos.x, f.pos.z), r = f.a.radius * 0.35 + grow;
    return (a / (CLAM.a + r)) ** 2 + (b / (CLAM.b + r)) ** 2 < 1 && f.pos.y - it.y < 0.75;
  }

  _lean(it, deg) {
    it.lean = deg;
    for (const k of ['valveL', 'valveR']) { const v = it[k]; v.b.quaternion.setFromAxisAngle(v.axis, v.sign * (OPEN - deg) * RAD).multiply(v.rest); }
  }

  _clam(it, dt, bodies, out) {
    it.t += dt;
    const glow = (k) => { for (const m of it.mats) m.emissiveIntensity = k; };
    if (it.state === 'open') {
      const breath = Math.sin(this.time * 1.1 + it.ph);
      this._lean(it, it.lean + (REST + 2.2 * breath - it.lean) * Math.min(1, dt * 3));
      glow(1 + 0.18 * breath);
      const hero = bodies[0];
      if (it.pearl && hero.alive && hero.hp < hero.maxHp && Math.hypot(hero.pos.x - it.x, hero.pos.z - it.z) < 0.62 && hero.pos.y - it.y < 1.1) {
        it.pearl = false;
        it.bone.pearl.scale.setScalar(0.001);
        out.push({ type: 'pearl', it, at: new THREE.Vector3(it.x, it.y + 0.6, it.z) });
      }
      const inside = bodies.some((f) => f.alive && !f.gone && f.state !== 'fly' && this.inside(it, f));
      if (!inside) it.armed = true;
      if (it.armed && inside) { it.state = 'warn'; it.t = 0; it.by = null; out.push({ type: 'clamwarn', it, at: new THREE.Vector3(it.x, it.y + 0.5, it.z) }); }
    } else if (it.state === 'warn') {                         // the mantle draws in, its lights race
      this._lean(it, REST - 9 * Math.min(1, it.t / 0.18) + 1.6 * Math.sin(it.t * 75));
      glow(1.4 + 1.4 * Math.sin(it.t * 40) ** 2);
      if (it.t >= CLAM.warn) {
        it.state = 'shut'; it.t = 0;
        it.held = bodies.filter((f) => f.alive && !f.gone && !['dodge', 'fly', 'air'].includes(f.state) && this.inside(it, f, 0.05));
        out.push({ type: 'snap', it, caught: it.held.slice(), at: new THREE.Vector3(it.x, it.y + 0.6, it.z) });
        it.held = it.held.filter((f) => !f.boss);
        this.fx.sparks(new THREE.Vector3(it.x, it.y + 0.7, it.z), '#d9fbff', 26, 1.1, { dust: true });
      }
    } else if (it.state === 'shut') {
      it.held = it.held.filter((f) => f.alive && !f.gone && (f.clamT = Math.max(0, (f.clamT || 0) - dt)) > 0);
      const to = it.held.length ? HELD + 1.5 * Math.sin(it.t * 23) : 2;
      this._lean(it, it.t < CLAM.shut ? REST - 9 + (to - REST + 9) * (it.t / CLAM.shut) ** 2 : to);
      glow(0.55);
      for (const f of it.held) {                              // drawn to the middle of it, and there they stay
        const [a, b] = this._in(it, f.pos.x, f.pos.z), k = Math.min(1, dt * 12), da = (THREE.MathUtils.clamp(a, -0.45, 0.45) - a) * k, db = -b * k;
        f.pos.x += da * it.c + db * it.s;
        f.pos.z += -da * it.s + db * it.c;
        f.vel.set(0, 0, 0);
      }
      if (!it.held.length && it.t > (it.got ? 0.35 : CLAM.stay)) { it.state = 'opening'; it.t = 0; }
      if (it.held.length) it.got = true;
    } else if (it.state === 'opening') {
      const k = Math.min(1, it.t / 1.1);
      this._lean(it, 2 + (REST - 2) * k * k * (3 - 2 * k));
      glow(0.55 + 0.45 * k);
      if (k === 1) { it.state = 'open'; it.t = 0; it.armed = it.got = false; }
    }
  }

  // ---- the geysers
  _geysers(spots, model) {
    model.updateMatrixWorld(true);
    let src = null;
    model.traverse((o) => { if (o.isMesh) src = o; });
    this.light = new THREE.PointLight('#ff7a2a', 0, 11, 1.6);
    this.group.add(this.light);
    this.jet = this._jet();
    this.group.add(this.jet);
    this.blobs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 0.15, 0.012) }), 60);
    this.blobs.material.userData.outlineParameters = NO_OUTLINE;
    this.blobs.frustumCulled = false;
    this.blobs.visible = false;
    this.group.add(this.blobs);
    for (const [k, [x, z, size]] of spots.entries()) {
      const m = src.material.clone(), y = this._ground(x, z), mesh = new THREE.Group(), body = new THREE.Mesh(src.geometry, m);
      m.userData.outlineParameters = NO_OUTLINE;
      src.matrixWorld.decompose(body.position, body.quaternion, body.scale);   // (packed vertices: their scale is in the node)
      mesh.add(body);
      mesh.position.set(x, y - 0.05, z);
      mesh.rotation.y = k * 2.1;
      mesh.scale.setScalar(size);
      body.castShadow = body.receiveShadow = true;
      this.group.add(mesh);
      this.items.push({ x, y, z, size, mesh, mats: [m] });
      this.level.colliders.push({ type: 'cyl', x, z, r: 0.60 * size, y0: -1, y1: y + 0.5 * size });
    }
  }

  // the spout: jets of molten rock, each a tube along the arc its drops would fly, seen from the first drop out to the last one down.
  // (all in the shader: `a` = which way, how fast outwards, how fast up; `b` = how thick, how late, a seed)
  _jet() {
    const N = 17, geo = new THREE.InstancedBufferGeometry(), tube = new THREE.CylinderGeometry(1, 1, 1, 9, 34, true).translate(0, 0.5, 0), a = [], b = [];
    geo.index = tube.index;
    for (const k of ['position', 'uv']) geo.setAttribute(k, tube.attributes[k]);
    for (let i = 0; i < N; i++) {
      const c = i < 6, w = i * 2.39996, r = (n) => (Math.sin(i * 127.1 + n * 311.7) * 43758.5453) % 1, u = (n) => Math.abs(r(n));
      a.push(Math.cos(w), Math.sin(w), c ? 0.10 + 0.32 * u(1) : 0.75 + 1.25 * u(1), c ? JET.v * (0.90 + 0.10 * u(2)) : JET.v * (0.52 + 0.34 * u(2)));
      b.push(c ? 0.21 + 0.07 * u(3) : 0.085 + 0.075 * u(3), (c ? 0.05 : 0.22) * u(4), u(5));
    }
    geo.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
    geo.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(b), 3));
    geo.instanceCount = N;
    const vert = `attribute vec4 a; attribute vec3 b; uniform float age; varying vec2 vUv; varying float vAge, vK, vRim, vOff;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        float T = 2.0 * a.w / ${JET.g.toFixed(1)}, s = uv.y * T, on = age - b.y;                 // s: how long this drop has flown
        float rim = min(smoothstep(on, on - 0.16, s), smoothstep(on - ${JET.run.toFixed(2)} - 0.02, on - ${JET.run.toFixed(2)} + 0.28, s));
        vec3 c = vec3(a.x * a.z * s, a.w * s - ${(JET.g / 2).toFixed(1)} * s * s, a.y * a.z * s), d = normalize(vec3(a.x * a.z, a.w - ${JET.g.toFixed(1)} * s, a.y * a.z));
        vec3 side = normalize(cross(d, vec3(a.y, 0.0, -a.x))), up = cross(side, d);
        float w = (s - age) * 21.0 + b.z * 40.0, r = b.x * rim * (1.0 - 0.45 * uv.y) * (1.0 + 0.24 * sin(w) + 0.15 * sin(w * 2.3 + position.x * 2.0));
        c += (side * sin(w * 0.55) + up * cos(w * 0.47)) * 0.10 * uv.y;                          // it wavers more the longer it flies
        vec3 n = side * position.x + up * position.z;
        vec4 mvPosition = modelViewMatrix * vec4(c + n * r, 1.0);
        vUv = vec2(uv.x + b.z, (s - age) * 1.35 + b.z); vAge = uv.y; vK = rim; vOff = b.x;
        vRim = abs(dot(normalize(normalMatrix * n), normalize(-mvPosition.xyz)));
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`;
    const frag = `uniform sampler2D map; varying vec2 vUv; varying float vAge, vK, vRim, vOff;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        float n = 0.6 * texture2D(map, vUv * vec2(1.0, 0.8)).r + 0.4 * texture2D(map, vUv * vec2(2.0, 2.1) + 0.37).r;
        if (vK < 0.03 || n < mix(-0.2, 0.62, smoothstep(0.38, 1.0, vAge)) - 0.12 * vRim) discard;   // it tears into gouts
        float heat = 1.15 * n + 0.42 * vRim * vRim + 0.9 * vOff - 0.62 * vAge - 0.36;
        vec3 c = mix(vec3(0.16, 0.012, 0.004), vec3(0.95, 0.10, 0.010), smoothstep(0.14, 0.46, heat));
        c = mix(c, vec3(1.7, 0.30, 0.028), smoothstep(0.40, 0.76, heat));
        c = mix(c, vec3(3.4, 1.35, 0.20), smoothstep(0.78, 1.15, heat));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`;
    this.age = { value: 0 };
    const m = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide, fog: true });
    Object.assign(m.uniforms, { age: this.age, map: this.u.map });
    m.userData.outlineParameters = NO_OUTLINE;
    const obj = new THREE.Mesh(geo, m);
    obj.frustumCulled = false;
    obj.visible = false;
    return obj;
  }

  // one starts to seethe; by: who struck it (left out: of its own accord)
  _seethe(it, by = null) {
    it.state = 'warn';
    it.t = 0;
    it.by = by;
    it.need = by ? GEYSER.set : GEYSER.warn;
    if (it.mark) it.mark.life = 0;
    it.mark = this.fx.target(new THREE.Vector3(it.x, Math.max(it.y, this._ground(it.x + 1.5, it.z)) + 0.05, it.z), GEYSER.R, it.need, by?.team === 'hero' ? '#ffd27a' : '#ff3b24');
  }

  _geyser(it, dt, bodies, out) {
    it.t += dt;
    const at = (h) => new THREE.Vector3(it.x, it.y + h * it.size, it.z), glow = (k) => { it.mats[0].emissiveIntensity = k; };
    if (it.state === 'calm') { glow(0.75 + 0.15 * Math.sin(this.time * 1.7 + it.x)); return; }
    if (it.state === 'spent') { glow(0.12 + 0.6 * Math.min(1, it.t / GEYSER.rest) ** 2); if (it.t > GEYSER.rest) { it.state = 'calm'; it.t = 0; } return; }
    if (it.state === 'warn') {
      const k = Math.min(1, it.t / it.need);
      glow(1 + 2.2 * k * (0.75 + 0.25 * Math.sin(it.t * 38)));
      this.light.position.copy(at(1.2));
      this.light.intensity = 26 * k * k;
      if ((it.fxT = (it.fxT || 0) + dt) > 0.13 - 0.07 * k) { it.fxT = 0; this.fx.sparks(at(0.55), Math.random() < 0.3 ? '#5a4a48' : '#ff9a3a', Math.round(5 + 9 * k), 0.6 + 0.8 * k, { dust: Math.random() < 0.3 }); }
      if (it.t < it.need) return;
      it.state = 'run';
      it.t = 0;
      it.hits = new Set();
      if (it.mark) { it.mark.life = 0; it.mark = null; }
      this._spout(it);
      out.push({ type: 'spout', it, at: at(1) });
    }
    if (it.state === 'run') {
      const k = it.t / GEYSER.run;
      for (const f of bodies) {
        if (it.hits.has(f) || !f.alive || f.gone) continue;
        const q = f.nearest(it.x, it.z), d = Math.hypot(q.x - it.x, q.z - it.z) - (f.a.body ? q.r : 0), up = f.pos.y - it.y;
        if (it.t < 0.35 ? d > GEYSER.R || up > 2.2 : d > 0.85 || up > GEYSER.tall * 0.8) continue;   // (the burst reaches out; after it only the column itself burns)
        it.hits.add(f);
        out.push({ type: 'burnt', it, f, by: it.by });
      }
      glow(3.2 - 2.4 * k);
      this.light.intensity = 60 * Math.max(0, 1 - k) * (0.85 + 0.15 * Math.sin(it.t * 50));
      this.light.position.copy(at(2.2));
      if (k >= 1) { it.state = 'spent'; it.t = 0; it.by = null; this.light.intensity = 0; }
    }
  }

  // the jet goes up over `it`, and what it throws comes down round it
  _spout(it) {
    this.up = { it, t: 0 };
    this.jet.position.set(it.x, it.y + 0.12, it.z);
    this.jet.rotation.y = Math.random() * 6;
    this.jet.visible = this.blobs.visible = true;
    this.drops = Array.from({ length: this.blobs.count }, (_, k) => {
      const a = Math.random() * Math.PI * 2, out = 0.5 + 2.9 * Math.random() ** 0.8;
      return { p: new THREE.Vector3(it.x, it.y + 0.4, it.z), v: new THREE.Vector3(Math.cos(a) * out, 7.5 + 7 * Math.random(), Math.sin(a) * out), t: -0.85 * Math.random(), r: 0.028 + 0.07 * Math.random() ** 2, k };
    });
    this.fx.shockwave(new THREE.Vector3(it.x, it.y + 0.12, it.z), GEYSER.R, 0.32, '#ff9a4a');
    this.fx.sparks(new THREE.Vector3(it.x, it.y + 0.8, it.z), '#ffb35a', 60, 2.4);
    this.fx.billow(new THREE.Vector3(it.x, it.y + 0.1, it.z), '#7a6058', 22, 2.0);
  }

  _fountain(dt) {
    if (!this.up) return;
    const U = this.up; U.t += dt;
    const M = this._m ??= new THREE.Matrix4(), Q = this._q ??= new THREE.Quaternion(), S = this._s ??= new THREE.Vector3();
    this.age.value = U.t;
    this.jet.visible = U.t < JET.run + 1.9;
    let live = 0;
    for (const d of this.drops) {
      d.t += dt;
      if (d.t > 0 && d.r > 0) {
        d.v.y -= 17 * dt;
        d.p.addScaledVector(d.v, dt);
        const g = this._ground(d.p.x, d.p.z);
        if (d.v.y < 0 && d.p.y < g + 0.05) { if (d.k % 3 === 0) this.fx.sparks(d.p.clone().setY(g + 0.08), '#ff9a3a', 5, 0.5); d.r = 0; }
        live++;
      }
      const r = d.t > 0 ? d.r : 0;
      const v = d.v.length();                                   // (drawn out the way it flies)
      M.compose(d.p, Q.setFromUnitVectors(UP, V.copy(d.v).divideScalar(v || 1)), S.set(r, r * (1 + 0.16 * v), r).addScalar(1e-5));
      this.blobs.setMatrixAt(d.k, M);
    }
    this.blobs.instanceMatrix.needsUpdate = true;
    if (!this.jet.visible && !live) { this.up = null; this.blobs.visible = false; }
  }

  // ---- both
  // bodies: the hero first, then the opponents. Returns what happened in this step
  update(dt, { calm, bodies }) {
    const out = [];
    if (!this.kind) return out;
    this.time = (this.time || 0) + dt;
    this.u.t.value = this.time;
    if (this.kind === 'clam') for (const it of this.items) this._clam(it, dt, bodies, out);
    else {
      if (!this.items.some((it) => it.state === 'warn' || it.state === 'run')) this.wait -= dt;
      if (calm) this.wait = Math.max(this.wait, 5);
      if (this.wait <= 0) {                                   // the one nearest the fight, as a rule
        const ready = this.items.filter((it) => it.state === 'calm'), P = bodies[0].pos;
        ready.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z));
        const it = ready[Math.random() < 0.7 ? 0 : Math.floor(Math.random() * ready.length)];
        this.wait = GEYSER.every[0] + Math.random() * (GEYSER.every[1] - GEYSER.every[0]);
        if (it) { this._seethe(it); out.push({ type: 'seethe', it, at: new THREE.Vector3(it.x, it.y + 0.8, it.z) }); }
      }
      for (const it of this.items) this._geyser(it, dt, bodies, out);
      this._fountain(dt);
    }
    return out;
  }

  // a blow on one (big: a heavy one): a clam shuts, a geyser goes off. Returns whether it did anything
  strike(it, by, big = false) {
    if (this.kind === 'geyser') {
      if (it.state !== 'calm') return false;
      this._seethe(it, by);
      return true;
    }
    if (it.state !== 'open') return false;
    it.state = 'warn';
    it.t = CLAM.warn - 0.12;
    return true;
  }

  hitMelee(att, reach, fwd, wide, arc, big = false) {
    let n = 0;
    for (const it of this.items) {
      const dx = it.x - att.pos.x, dz = it.z - att.pos.z, d = Math.hypot(dx, dz);
      if (d - 0.6 > reach || Math.abs(att.pos.y - it.y) > 1.3 || (!wide && d > 0.7 && (dx * fwd.x + dz * fwd.z) / d < arc)) continue;
      if (this.kind === 'clam' && this.inside(it, att)) continue;   // (from inside there is nothing to strike)
      if (this.strike(it, att, big)) n++;
    }
    return n;
  }

  // a shot on its way at p: over the mouth of a geyser it lights it, on the rim of a clam it shuts it; it flies on
  graze(p, by) {
    const G = this.kind === 'geyser';
    for (const it of this.items) if (it.state === (G ? 'calm' : 'open') && p.y < it.y + (G ? 1.7 : 1.3) && Math.hypot(p.x - it.x, p.z - it.z) < (G ? 0.7 * it.size : 0.8)) this.strike(it, by);
  }

  blast(x, y, z, r, by, big = true) {
    let n = 0;
    for (const it of this.items) if (Math.hypot(it.x - x, it.z - z) < r + 0.5 && Math.abs(it.y - y) < 2 && this.strike(it, by, big)) n++;
    return n;
  }

  // an opponent's input: some of them know these things (their camera yaw is 0: x = +x, y = -z)
  aside(me, inp) {
    if (!this.kind || me.boss || me.stunT > 0 || !me.grounded || !['move', 'land', 'emote'].includes(me.state)) return inp;
    const W = this.kind === 'clam' ? CLAM.wise : GEYSER.wise;
    me.trapWise ??= Math.random() < W;
    for (const it of this.items) {
      if (this.kind === 'geyser' && (it.state !== 'warn' || it.t < 0.45)) continue;
      if (!me.trapWise && !(this.kind === 'geyser' && it.by === null && it.t > 1.5)) continue;   // (by then the ground shakes: the others run too, too late as a rule)
      const dx = me.pos.x - it.x, dz = me.pos.z - it.z, d = Math.hypot(dx, dz) || 1e-3, R = (this.kind === 'clam' ? 1.35 : GEYSER.R) + 0.45;
      if (d < R && this.kind === 'geyser') return { ...inp, x: dx / d, y: -dz / d, attack: false, dodge: false, sprint: false, walk: false };
      if (this.kind === 'geyser') {                           // (it does not walk into one that is about to go)
        const l = Math.hypot(inp.x || 0, inp.y || 0), ahead = l < 0.01 ? 0 : (-dx * inp.x + dz * inp.y) / l, off = l < 0.01 ? 9 : (-dx * inp.y - dz * inp.x) / l;
        if (ahead > 0 && ahead < R + 0.6 && Math.abs(off) < R) return { ...inp, x: 0, y: 0, sprint: false };
        continue;
      }
      const round = steer(me, inp, it.x, it.z, R);
      if (round) return round;
    }
    return inp;
  }

  // the next wave: every pearl is back
  restore() { if (this.kind === 'clam') for (const it of this.items) { it.pearl = true; it.bone.pearl.scale.setScalar(1); } }

  reset() {
    for (const it of this.items) {
      if (it.mark) { it.mark.life = 0; it.mark = null; }
      Object.assign(it, { state: this.kind === 'clam' ? 'open' : 'calm', t: 0, armed: true, got: false, held: [], by: null });
      if (this.kind === 'clam') this._lean(it, REST);
    }
    this.wait = GEYSER.first;
    this.up = null;
    if (this.jet) { this.jet.visible = this.blobs.visible = false; this.light.intensity = 0; }
    this.restore();
  }

  dispose() {
    if (!this.group) return;
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) o.material[k]?.dispose(); o.material.dispose(); });
    this.blobs?.dispose();
  }
}
