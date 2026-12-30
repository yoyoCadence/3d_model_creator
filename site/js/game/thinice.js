// The frozen ponds of 霜月古城 give way. A heavy blow (the end of a combo, a charged blow, a dive, a skill, a burst, a falling column, a boss
// that comes down hard) cracks the sheet it lands on; the next one breaks it - or somebody big does, by standing on it. What was ice is then
// a hole full of black water: an opponent who is in it when it breaks, or walks in later, is frozen stiff (and brittle: a heavy blow then
// hurts more), and everybody wades slowly. After a while the frost closes it again from the rim.
// The sheets themselves are laid by level.js; what falling in costs whom is settled in main.js (_traps).
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';
import { noiseTexture } from './lava.js';
import { steer, Traps } from './traps.js';

export const THIN = { hero: 7, foe: 20, boss: 14, freeze: 2.3, slow: 3, brittle: 1.5, open: 8, close: 3.2, deep: 0.30, part: 0.84, keep: 24, load: 0.45, wise: 0.4 };   // part: how much of the sheet goes
const MAX = 26, UP = new THREE.Vector3(0, 1, 0);

// the sheet's own material, with the cracks, the water and the floes drawn over it from where it was struck
function thin(base, u) {
  const m = base.clone();
  m.userData.outlineParameters = NO_OUTLINE;
  m.customProgramCacheKey = () => 'thinice';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D uN; uniform vec4 uS, uH; varying vec2 vP;     // uS: where it was struck, how far the cracks have run, how white; uH: hole (m), sheet (m), time, seed
      float gWet, gLine; vec2 gSlope;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      {
        vec2 nq = vP * 0.30 + uH.w, nz = texture2D(uN, nq).rg;
        float broad = texture2D(uN, vP * 0.11 + uH.w * 1.7).r;
        vec2 a = vP - uS.xy; float da = length(a);
        float on = smoothstep(uS.z, uS.z - 0.5, da + 0.9 * (broad - 0.5)) * uS.w;
        float w = abs(fract((atan(a.y, a.x) + 1.1 * (broad - 0.5) + 0.35 * (nz.r - 0.5)) * 1.7507 + uH.w) - 0.5) * da / 1.75;   // eleven long rays
        gLine = on * max(smoothstep(0.10, 0.02, nz.g), smoothstep(0.022, 0.006, w));
        gLine = max(gLine, on * 0.8 * smoothstep(0.30, 0.05, da));                 // crushed white where the blow fell
        float dl = length(vP) + 0.26 * (broad - 0.5) * uH.y + 0.12 * (nz.r - 0.5), open = step(0.01, uH.x);
        float hole = smoothstep(uH.x + 0.015, uH.x - 0.015, dl) * open;
        vec2 drift = vP + 0.05 * vec2(sin(uH.z * 0.7 + uH.w), cos(uH.z * 0.55));
        vec2 fz = texture2D(uN, drift * 0.30 + uH.w).rg;                           // floes: bits of the old pattern, shrunk apart
        float some = texture2D(uN, drift * 0.17 + 0.31 + uH.w).r, floe = smoothstep(0.36, 0.42, fz.g) * smoothstep(0.51, 0.53, some);
        gWet = hole * (1.0 - floe);
        vec2 t1 = vP * 0.55 + vec2(uH.z * 0.045, -uH.z * 0.03), t2 = vP * 0.9 - vec2(uH.z * 0.05, uH.z * 0.06);
        const float e = 0.02;
        float h0 = texture2D(uN, t1).r + 0.6 * texture2D(uN, t2).r;
        gSlope = vec2(texture2D(uN, t1 + vec2(e, 0.0)).r + 0.6 * texture2D(uN, t2 + vec2(e, 0.0)).r - h0, texture2D(uN, t1 + vec2(0.0, e)).r + 0.6 * texture2D(uN, t2 + vec2(0.0, e)).r - h0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.98, 1.0), 0.85 * gLine);
        vec3 water = mix(vec3(0.006, 0.040, 0.070), vec3(0.020, 0.120, 0.165), smoothstep(0.55, 1.15, h0));
        water = mix(water, vec3(0.16, 0.42, 0.55), 0.75 * smoothstep(0.17, 0.0, uH.x - dl));                       // the thickness of the ice, seen through the water
        vec3 ice = mix(vec3(0.62, 0.82, 0.93), vec3(0.95, 0.99, 1.0), smoothstep(0.60, 0.40, fz.g));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(ice, water, gWet / max(hole, 1e-3)), hole);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 1.0, 1.0), open * smoothstep(0.075, 0.02, abs(dl - uH.x - 0.02)));   // its broken edge
        diffuseColor.a = mix(diffuseColor.a, 1.0, max(hole, 0.7 * gLine));
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.6, gLine), 0.05, gWet);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, (viewMatrix * vec4(normalize(vec3(-gSlope.x * 3.2, 1.0, -gSlope.y * 3.2)), 0.0)).xyz, gWet));')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(0.004, 0.014, 0.020), gWet) + vec3(0.10, 0.16, 0.20) * gLine * (1.0 - gWet);');
  };
  return m;
}

// a splinter of the sheet: flat, five-sided, its edge pale
function splinter() {
  const p = [], n = 5, at = (i, y) => { const a = (i / n) * Math.PI * 2, r = 0.72 + 0.28 * Math.sin(i * 2.3 + 1); return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  for (let i = 0; i < n; i++) p.push(0, 0.5, 0, ...at(i + 1, 0.5), ...at(i, 0.5), 0, -0.5, 0, ...at(i, -0.5), ...at(i + 1, -0.5), ...at(i, 0.5), ...at(i + 1, 0.5), ...at(i, -0.5), ...at(i, -0.5), ...at(i + 1, 0.5), ...at(i + 1, -0.5));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

export class ThinIce extends Traps {
  static async load() { return null; }

  constructor(scene, level, fx, id) {
    super(scene, level, fx, id, null);
    this.kind = 'ice';
    this.items = level.ice;
    this.group = new THREE.Group();
    scene.add(this.group);
    for (const [k, it] of this.items.entries()) {
      it.u = { uN: { value: noiseTexture() }, uS: { value: new THREE.Vector4() }, uH: { value: new THREE.Vector4(0, it.r, 0, 0.37 * k) } };
      it.sheet.material = thin(it.sheet.material, it.u);
    }
    const mat = new THREE.MeshStandardMaterial({ color: '#cfeaff', roughness: 0.12, metalness: 0, emissive: '#3b78a8', emissiveIntensity: 0.35, flatShading: true });
    mat.userData.outlineParameters = NO_OUTLINE;
    this.bits = new THREE.InstancedMesh(splinter(), mat, MAX);
    this.bits.frustumCulled = false;
    this.bits.castShadow = true;
    this.bits.visible = false;
    this.group.add(this.bits);
    level.traps = this.items;
    this.reset();
  }

  // a blow at (x, z): the first one cracks it, the next one breaks it
  strike(it, by, big = false, x = it.x, z = it.z) {
    if (!big || it.t < 0.3) return false;
    const at = new THREE.Vector3(x, it.y + 0.05, z);
    if (it.state === 'whole') {
      Object.assign(it, { state: 'cracked', t: 0, by, grow: 0, load: 0 });
      it.u.uS.value.set(x - it.x, z - it.z, 0, 1);
      this.fx.sparks(at, '#eef9ff', 26, 0.8, { dust: true });
      this.out.push({ type: 'icecrack', it, at });
      return true;
    }
    if (it.state !== 'cracked') return false;
    this._break(it, by);
    return true;
  }

  _break(it, by) {
    Object.assign(it, { state: 'open', t: 0, by, hits: new Set() });
    const at = new THREE.Vector3(it.x, it.y + 0.1, it.z), c = it.u.uS.value;
    this.fx.billow(at, '#dff3ff', 26, it.r * 1.1);
    this.fx.sparks(at.clone().setY(it.y + 0.4), '#bfe9ff', 40, 1.7);
    this.shards = Array.from({ length: MAX }, (_, k) => {
      const a = Math.random() * 6.283, q = it.r * 0.8 * Math.sqrt(Math.random()), x = it.x + Math.cos(a) * q, z = it.z + Math.sin(a) * q, dx = x - it.x - c.x, dz = z - it.z - c.y, d = Math.hypot(dx, dz) || 1, v = 0.8 + 1.5 * Math.random();
      return { p: new THREE.Vector3(x, it.y, z), v: new THREE.Vector3(dx / d * v, 2.6 + 3.2 * Math.random() * (1 - 0.4 * d / it.r), dz / d * v), q: new THREE.Quaternion().setFromAxisAngle(UP, a * 3),
        ax: new THREE.Vector3(Math.random() - 0.5, 0.3 * (Math.random() - 0.5), Math.random() - 0.5).normalize(), w: 4 + 9 * Math.random(), r: 0.10 + 0.20 * Math.random() ** 1.5, y: it.y, k, on: true };
    });
    this.bits.visible = true;
    this.out.push({ type: 'icebreak', it, at, by });
  }

  update(dt, { bodies }) {
    const out = this.out; this.out = [];
    this.time = (this.time || 0) + dt;
    this.level.holes.length = 0;
    for (const it of this.items) {
      const S = it.u.uS.value, H = it.u.uH.value;
      it.t += dt;
      H.z = this.time;
      if (it.state === 'cracked') {
        S.z = it.grow = Math.min(it.grow + dt * 9, it.r * 2.6);
        const heavy = bodies.some((f) => f.alive && f.grounded && (f.boss || f.armor || (f.a.spec.mob && f.a.height > 2.2)) && Math.hypot(f.pos.x - it.x, f.pos.z - it.z) < it.r * 0.7 && Math.abs(f.pos.y - it.y) < 0.3);
        it.load = heavy ? it.load + dt : 0;                   // it groans, and then ...
        if (it.load > THIN.load && it.t > 0.8) this._break(it, it.by);
        else if (it.t > THIN.keep) { it.state = 'healing'; it.t = 0; }
      } else if (it.state === 'healing') {
        S.w = Math.max(0, 1 - it.t / 1.5);
        if (!S.w) it.state = 'whole';
      } else if (it.state === 'open') {
        it.hole = Math.min(1, it.t / 0.14);
        S.w = 1;
        if (it.t > THIN.open) { it.state = 'closing'; it.t = 0; }
      } else if (it.state === 'closing') {
        const k = Math.min(1, it.t / THIN.close);
        it.hole = 1 - k * k * (3 - 2 * k);
        S.w = 1 - k;
        if (k === 1) { it.state = 'whole'; it.hole = 0; }
      }
      H.x = it.hole * it.r * THIN.part;
      if (it.hole < 0.2) continue;
      it.wet = H.x * 0.96;
      this.level.holes.push(it);
      for (const f of bodies) {
        if (f.gone || !f.grounded || f.state === 'dodge' || Math.hypot(f.pos.x - it.x, f.pos.z - it.z) > it.wet || f.pos.y > it.y + 0.12) continue;
        if (f.alive && it.state === 'open' && !it.hits.has(f)) { it.hits.add(f); out.push({ type: 'plunged', it, f, at: f.pos.clone().setY(it.y + 0.1), by: it.by, first: it.t < 0.3 }); }
        else if (f.vel.x ** 2 + f.vel.z ** 2 > 1.2 && (f.wadeT = (f.wadeT || 0) + dt) > 0.17) { f.wadeT = 0; this.fx.sparks(f.pos.clone().setY(it.y + 0.06), '#d5f0ff', 6, 0.5, { dust: true }); }
      }
    }
    this._fly(dt);
    return out;
  }

  // the splinters fly up and drop back into the water or onto the floor
  _fly(dt) {
    if (!this.shards) return;
    const M = this._m ??= new THREE.Matrix4(), Q = this._q ??= new THREE.Quaternion(), S = this._s ??= new THREE.Vector3();
    let live = 0;
    for (const b of this.shards) {
      if (b.on) {
        b.v.y -= 13 * dt;
        b.p.addScaledVector(b.v, dt);
        b.q.premultiply(Q.setFromAxisAngle(b.ax, b.w * dt));
        if (b.v.y < 0 && b.p.y < b.y - 0.05) b.on = false;
        else live++;
      }
      const r = b.on ? b.r : 0;
      this.bits.setMatrixAt(b.k, M.compose(b.p, b.q, S.set(r, 0.045, r).multiplyScalar(b.on ? 1 : 1e-5)));
    }
    this.bits.instanceMatrix.needsUpdate = true;
    if (!live) { this.shards = null; this.bits.visible = false; }
  }

  // only what is heavy counts, and only where it comes down
  hitMelee(att, reach, fwd, wide, arc, big = false) {
    if (!big) return 0;
    const s = wide ? 0 : Math.min(reach * 0.55, 1.3);
    return this.blast(att.pos.x + fwd.x * s, att.pos.y, att.pos.z + fwd.z * s, 0.7, att, true);
  }

  blast(x, y, z, r, by, big = true) {
    let n = 0;
    for (const it of this.items) {
      const dx = x - it.x, dz = z - it.z, d = Math.hypot(dx, dz), k = Math.min(1, (it.r * 0.8) / (d || 1));
      if (d > it.r * 0.92 + r * 0.6 || Math.abs(it.y - y) > 1.2) continue;
      if (this.strike(it, by, big, it.x + dx * k, it.z + dz * k)) n++;
    }
    return n;
  }

  graze() {}

  // some of the opponents mind the hole
  aside(me, inp) {
    if (!this.level.holes.length || me.boss || me.stunT > 0 || !me.grounded || !['move', 'land', 'emote'].includes(me.state)) return inp;
    me.trapWise ??= Math.random() < THIN.wise;
    if (!me.trapWise) return inp;
    for (const it of this.level.holes) {
      if (Math.hypot(me.pos.x - it.x, me.pos.z - it.z) < it.wet) continue;       // (in it already: straight on and out)
      const round = steer(me, inp, it.x, it.z, it.wet + 0.4);
      if (round) return round;
    }
    return inp;
  }

  // the next wave: what was only cracked has frozen over
  restore() { for (const it of this.items) if (it.state === 'cracked') { it.state = 'healing'; it.t = 0; } }

  reset() {
    this.out = [];
    this.level.holes = [];
    for (const it of this.items) {
      Object.assign(it, { state: 'whole', t: 9, hole: 0, wet: 0, load: 0, grow: 0, by: null, hits: new Set() });
      it.u.uS.value.set(0, 0, 0, 0);
      it.u.uH.value.x = 0;
    }
    this.shards = null;
    if (this.bits) this.bits.visible = false;
  }
}
