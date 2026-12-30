// The currents of 沉珠海宮. Four sea gates stand on the diagonals (blender/build_deep.py: theme.tide); every now and then the runes
// along one way light up, and a few seconds later the sea comes through its gate, straight across the court and out by the one
// facing it. Whoever stands in the way is struck once and swept along - heroes and opponents alike - unless they step aside or
// stand behind one of the keel-shaped stones that part the water.
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';
import { noiseTexture } from './lava.js';
import { SEA } from './sea.js';

export const TIDE = { first: 9, every: [15, 24], warn: 2.8, speed: 19, last: 2.7, push: 9.5, top: 2.5, lee: 4.2, hero: 9, foe: 34, boss: 22, wise: 0.4 };
const LEE = 0.95;     // half the width of the shelter right behind a stone

// (xy: across the way in half widths, along it in metres from the middle, + = where the water comes from)
const STREAM = `uniform vec4 uSea; uniform float front, tail, level, half_, keel, lee; uniform sampler2D map; varying vec2 vQ; varying float vH;
  float shelter(vec2 q) {                                    // 1 behind a stone
    float k = 0.0;
    for (int i = 0; i < 2; i++) {
      float d = (i == 0 ? keel : -keel) - q.y;
      k = max(k, step(-1.4, d) * smoothstep(${LEE.toFixed(2)} * (1.0 - 0.75 * max(d, 0.0) / lee) + 0.25, ${LEE.toFixed(2)} * (1.0 - 0.75 * max(d, 0.0) / lee) - 0.15, abs(q.x) * half_) * smoothstep(lee, lee - 1.0, d));
    }
    return k;
  }`;

export class Tide {
  constructor(scene, level, fx) {
    this.scene = scene;
    this.level = level;
    this.fx = fx;
    const T = level.theme.tide;
    Object.assign(this, { half: T.half, gate: T.gate, keel: T.keel, ways: T.ways });
    this.u = { uSea: SEA.uSea, map: { value: noiseTexture() }, front: { value: 99 }, tail: { value: 99 }, level: { value: 0 }, half_: { value: T.half }, keel: { value: T.keel }, lee: { value: TIDE.lee } };
    this.group = new THREE.Group();
    this.group.add(this._ground(), this._water(1, 1), this._water(0.62, 0.72));
    this.group.visible = false;
    scene.add(this.group);
    this.reset();
  }

  reset() {
    this.state = 'calm';
    this.t = TIDE.first;
    this.k = -1;
    this.hits = new Set();
    this.group.visible = false;
    SEA.uTide.value.z = SEA.uFlow.value = 0;
  }

  // a strip along the way (x across, z along; the group is turned to the gate)
  _strip(nx, nz, at) {
    const P = [], Q = [], H = [], idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const s = -this.gate + (2 * this.gate * j) / nz, [x, y, h] = at(i / nx);
      P.push(x, y, s); Q.push(x / this.half, s); H.push(h);
      if (i && j) { const a = j * (nx + 1) + i; idx.push(a - nx - 2, a - nx - 1, a, a - nx - 2, a, a - 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 2));
    g.setAttribute('aH', new THREE.Float32BufferAttribute(H, 1));
    g.setIndex(idx);
    return g;
  }

  // the warning on the ground: chevrons running with the water that is to come; none where a stone gives shelter
  _ground() {
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: `attribute vec2 aQ; attribute float aH; varying vec2 vQ; varying float vH;
        void main() { vQ = aQ; vH = aH; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: STREAM + `
        void main() {
          float t = uSea.x, e = abs(vQ.x), chev = fract((vQ.y + 1.6 * (1.0 - e)) / 2.6 + t * 1.35), safe = shelter(vQ);
          float k = smoothstep(0.0, 0.10, chev) * smoothstep(0.42, 0.30, chev) * (1.0 - smoothstep(0.80, 0.86, e));
          float rim = smoothstep(0.90, 0.94, e) * smoothstep(1.0, 0.975, e);
          float lit = min(1.0, k + rim), a = (0.46 + 0.44 * lit) * smoothstep(1.0, 0.985, e) * level;
          vec3 c = mix(vec3(0.0, 0.10, 0.17), vec3(0.30, 1.0, 0.92), lit);
          float edge = safe * (1.0 - safe) * 4.0;                                               // behind a stone: calm, ringed in gold
          c = mix(mix(c, vec3(0.62, 0.40, 0.10), safe), vec3(1.0, 0.82, 0.36), edge); a = mix(a, (0.22 + 0.6 * edge) * level, max(safe, edge));
          a *= smoothstep(${(this.gate).toFixed(1)}, ${(this.gate - 2).toFixed(1)}, abs(vQ.y)) * smoothstep(front - 1.0, front + 0.5, -vQ.y + 0.0);
          gl_FragColor = vec4(c, a);
          #include <colorspace_fragment>
        }`,
    });
    m.userData.outlineParameters = NO_OUTLINE;
    this.ground = new THREE.Mesh(this._strip(8, 90, (q) => [(q * 2 - 1) * this.half, 0.02, 0]), m);
    this.ground.renderOrder = 1;
    return this.ground;
  }

  // the water itself: an arch over the way (and a lower one inside it), streaked, white at its front
  _water(size, dense) {
    const m = new THREE.ShaderMaterial({
      uniforms: { ...this.u, dense: { value: dense } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec2 aQ; attribute float aH; uniform vec4 uSea; uniform float front; uniform sampler2D map; varying vec2 vQ; varying float vH, vF;
        void main() {
          vQ = aQ; vH = aH; vec3 p = position; float s = -aQ.y;
          float n = texture2D(map, vec2(aQ.y * 0.045 + uSea.x * 0.75, aQ.x * 0.12 + aH * 0.1)).r, n2 = texture2D(map, vec2(aQ.y * 0.13 + uSea.x * 1.9, aQ.x * 0.3)).r;
          float swell = 0.55 + 0.62 * n + 0.28 * n2 + 0.24 * smoothstep(3.5, 0.6, front - s);
          p.xy *= vec2(0.90 + 0.18 * n, swell);
          vec4 w = modelMatrix * vec4(p, 1.0); vec3 out_ = normalize(mat3(modelMatrix) * vec3(aQ.x, aH + 0.02, 0.0));
          vF = pow(1.0 - abs(dot(out_, normalize(cameraPosition - w.xyz))), 1.4);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: STREAM + `
        uniform float dense; varying float vF;
        void main() {
          float s = -vQ.y, t = uSea.x, q = vH * 1.7 + vQ.x * 0.9;
          float wake = smoothstep(front, front - 0.8, s + 0.5 * texture2D(map, vec2(q * 0.6, t * 0.7)).r) * smoothstep(tail - 2.5, tail + 2.5, s);
          if (wake < 0.01) discard;
          float a = texture2D(map, vec2(vQ.y * 0.040 + t * 0.80, q * 0.42)).r, b = texture2D(map, vec2(vQ.y * 0.095 + t * 1.75, q * 0.95 + 0.3)).r;
          float web = 1.0 - texture2D(map, vec2(vQ.y * 0.060 + t * 1.15, q * 0.55)).g;
          float foam = smoothstep(0.50, 0.80, 0.6 * a + 0.5 * b) + smoothstep(4.0, 0.2, front - s) * (0.35 + 0.8 * b) + smoothstep(0.14, 0.0, vH) * 0.35 + pow(web, 6.0) * 0.55;
          foam = clamp(foam, 0.0, 1.0);
          vec3 c = mix(mix(vec3(0.02, 0.27, 0.38), vec3(0.10, 0.55, 0.62), vF), vec3(0.74, 0.98, 0.96), foam);
          float k = wake * (0.20 + 0.36 * vF + 0.50 * foam) * dense * (1.0 - 0.92 * shelter(vQ));
          k *= smoothstep(${(this.gate + 0.2).toFixed(1)}, ${(this.gate - 1.2).toFixed(1)}, abs(vQ.y));
          gl_FragColor = vec4(c, k);
          #include <colorspace_fragment>
        }`,
    });
    m.userData.outlineParameters = NO_OUTLINE;
    const w = this.half * 0.98 * size, o = new THREE.Mesh(this._strip(14, 100, (q) => { const a = Math.PI * q; return [-Math.cos(a) * w, Math.sin(a) ** 0.75 * TIDE.top * size, Math.sin(a)]; }), m);
    o.renderOrder = 3;
    return o;
  }

  // [along (0 = the middle, + = towards the gate the water comes from), across] of a spot
  on(x, z) { const [dx, dz] = this.way; return [x * dx + z * dz, x * dz - z * dx]; }
  get way() { return this.ways[Math.max(0, this.k)]; }

  // is (x, z) on the way of the water that is coming or running, with nothing to hide behind?
  inWay(x, z, grow = 0) {
    if (this.state === 'calm') return false;
    const [s, q] = this.on(x, z);
    return Math.abs(q) < this.half + grow && Math.abs(s) < this.gate && !this.sheltered(s, q);
  }

  sheltered(s, q) {
    for (const k of [this.keel, -this.keel]) { const d = k - s; if (d > -0.4 && d < TIDE.lee && Math.abs(q) < LEE * (1 - (0.75 * Math.max(0, d)) / TIDE.lee)) return true; }
    return false;
  }

  // wakes one: the way (0-3) or, left out, one near where somebody stands
  start(k = null, at = null) {
    if (k === null) {
      const d = this.ways.map(([dx, dz]) => (at && Math.random() < 0.7 ? Math.abs(at.x * dz - at.z * dx) : 9 * Math.random()) + 2 * Math.random());
      k = d.indexOf(Math.min(...d));
    }
    this.k = k;
    this.state = 'warn';
    this.t = 0;
    this.n = (this.n || 0) + 1;
    this.hits.clear();
    const [dx, dz] = this.way, L = this.level;
    this.group.rotation.y = Math.atan2(dx, dz);
    this.group.updateMatrixWorld();
    // the strip lies on the ground it runs over
    const v = new THREE.Vector3();
    for (const [i, o] of this.group.children.entries()) {
      const P = o.geometry.attributes.position, Q = o.geometry.attributes.aQ, H = o.geometry.attributes.aH, size = [0, 1, 0.62][i];
      for (let j = 0; j < P.count; j++) {
        v.set(P.getX(j), 0, P.getZ(j)).applyMatrix4(this.group.matrixWorld);
        P.setY(j, L.groundAt(v.x, v.z, 3, 0, 0) + (i ? H.getX(j) ** 0.75 * TIDE.top * size : 0.03));
      }
      P.needsUpdate = true;
      o.frustumCulled = false;
    }
    this.group.visible = true;
  }

  // one step: moves the water and whoever is in it. `strike(f, dir)` is called for each the first time it takes them.
  // Returns 'warn' or 'run' on the step it begins to.
  update(dt, { calm, fighters, hero, strike }) {
    this.t += this.state === 'calm' ? -dt : dt;
    let said = null;
    if (this.state === 'calm') {
      if (calm) this.t = Math.max(this.t, 4);
      if (this.t <= 0) { this.start(null, hero.pos); said = 'warn'; }
    } else if (this.state === 'warn' && this.t > TIDE.warn) {
      this.state = 'run';
      this.t = 0;
      said = 'run';
    } else if (this.state === 'run' && TIDE.speed * (this.t - TIDE.last) > 2 * this.gate + 4) {
      this.reset();
      const [a, b] = TIDE.every;
      this.t = a + Math.random() * (b - a);
    }
    if (this.state === 'calm') return said;
    const [dx, dz] = this.way, run = this.state === 'run', U = SEA.uTide.value;
    const front = run ? -this.gate + TIDE.speed * this.t : -99, tail = run ? front - TIDE.speed * TIDE.last : -99;
    const wake = run ? Math.min(1, Math.max(0, (this.gate + 6 - tail) / 8)) : Math.min(1, this.t / 0.5);
    this.u.front.value = front;
    this.u.tail.value = tail;
    this.u.level.value = run ? 0.8 : (0.55 + 0.45 * Math.sin(this.t * (5 + 3 * this.t)) ** 2) * Math.min(1, this.t / 0.35);
    U.set(dx, dz, wake, front);
    SEA.uFlow.value += ((run ? wake : 0) - SEA.uFlow.value) * Math.min(1, dt * 3);
    if (!run) return said;
    this._spray(dt, front, tail);
    for (const f of fighters) {
      if (!f.alive || f.gone || f.a.spec.seaborn) continue;     // (the kraken is at home in it)
      const [s, q] = this.on(f.pos.x, f.pos.z), along = -s;
      if (Math.abs(q) > this.half + f.a.radius * 0.3 || along > front || along < tail || Math.abs(s) > this.gate + 1 || this.sheltered(s, q)) continue;
      if (f.pos.y - this.level.groundAt(f.pos.x, f.pos.z, f.pos.y, 0.3, 0) > TIDE.top) continue;
      if (!this.hits.has(f)) { this.hits.add(f); strike(f, new THREE.Vector3(-dx, 0, -dz)); }
      const k = TIDE.push * (f.boss ? 0.25 : f.armor ? 0.5 : 1) * Math.min(1, (this.half + 0.4 - Math.abs(q)) / 0.6);
      f.blown.x -= dx * k;
      f.blown.z -= dz * k;
    }
    return said;
  }

  // foam: at the front, over the stones it breaks on, and where it goes out
  _spray(dt, front, tail) {
    if ((this.sprayT = (this.sprayT || 0) + dt) < 0.05) return;
    this.sprayT = 0;
    const [dx, dz] = this.way, at = (along, q, y) => {
      const x = -dx * along + dz * q, z = -dz * along - dx * q;
      return new THREE.Vector3(x, this.level.groundAt(x, z, 3, 0, 0) + y, z);
    };
    if (front < this.gate) for (let k = 0; k < 2; k++) this.fx.sparks(at(front + 0.3, (Math.random() * 2 - 1) * this.half, 0.3 + Math.random() * 1.2), '#eafffb', 6, 1.0, { dust: true });
    for (const k of [-this.keel, this.keel]) if (front > k && tail < k) this.fx.sparks(at(k - 1.6, (Math.random() - 0.5) * 0.8, 0.6 + Math.random()), '#eafffb', 4, 0.9, { dust: true });
  }

  // an opponent's input: many of them get out of the way of what is coming, and wait beside it until it has gone by
  // (their camera yaw is 0: x = +x, y = -z)
  aside(me, inp) {
    if (this.state === 'calm' || me.boss || me.stunT > 0 || !me.grounded) return inp;
    if (me.tideN !== this.n) { me.tideN = this.n; me.tideWise = Math.random() < TIDE.wise; }
    if (!me.tideWise || (this.state === 'warn' && this.t < 0.7) || !['move', 'land', 'emote'].includes(me.state)) return inp;
    if (!this.inWay(me.pos.x, me.pos.z, 0.5)) {
      const l = Math.hypot(inp.x || 0, inp.y || 0);
      return l > 0.01 && this.inWay(me.pos.x + inp.x / l, me.pos.z - inp.y / l, 0.5) ? { ...inp, x: 0, y: 0, sprint: false } : inp;
    }
    const [dx, dz] = this.way, [, q] = this.on(me.pos.x, me.pos.z), o = q >= 0 ? 1 : -1;
    return { ...inp, x: dz * o, y: dx * o, attack: false, dodge: false, sprint: false, walk: false };
  }

  dispose() {
    this.scene.remove(this.group);
    for (const o of this.group.children) { o.geometry.dispose(); o.material.dispose(); }
    SEA.uTide.value.z = SEA.uFlow.value = 0;
  }
}
