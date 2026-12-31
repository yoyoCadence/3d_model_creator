// The arc a weapon draws through the air: a ribbon between two points of the weapon, laid down frame by frame and
// fading behind it. It shows only while the weapon is quick (measured, not timed), so every move - swings, spins,
// the plunge - gets the arc it earns.
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';

// the weapon's bone (three.js drops the dot of `hand.R`) and, in its space, where the edge starts and ends
export const WEAPON = {
  anvil: { bone: 'hammer', base: [0, -0.42, 0], tip: [0, -1.02, 0], color: '#ffb066' },
  kai: { bone: 'spear', base: [0, 0.45, 0], tip: [0, 1.1, 0], color: '#ff6a4a' },
  pudding: { bone: 'staff', base: [0, 0.16, 0], tip: [0, 0.47, 0], color: '#ff9fd0' },
  cocoa: { bone: 'sword', base: [0, 0.05, 0], tip: [0, 0.365, 0], color: '#ffd9a0' },
  cuberanger: { bone: 'handR', base: [0, 0.05, -0.16], tip: [0, 0.06, -0.47], color: '#8fe0ff' },
  mobai: { bone: 'handR', base: [0, 0.22, -0.04], tip: [0, 0.905, -0.235], color: '#15171c', ink: true },
  qinglian: { bone: 'handR', base: [0.16, 0.03, 0.33], tip: [0.4, 0.016, 0.85], color: '#1f4a44', ink: true },
  verdant: { bone: 'staff', base: [0, 0.4, 0], tip: [0, 0.86, 0], color: '#a8ff8a' },
  witch: { bone: 'broom', base: [0, -0.25, 0], tip: [0, -0.73, 0], color: '#c08bff' },
  kraken: { bone: 'arm1jR', base: [0, 0.35, 0], tip: [0, 1.30, 0], color: '#8fe9ff' },
  crab: { bone: 'handL', base: [-0.75, 0.355, 0.022], tip: [-1.45, 0.355, 0.022], color: '#a8f4ff' },
  crab_elite: { bone: 'handL', base: [-0.75, 0.355, 0.022], tip: [-1.45, 0.355, 0.022], color: '#ffe2a0' },
  reaper: { bone: 'scythe', base: [0.02, 0.87, 0.12], tip: [0.279, 0.512, 0.63], color: '#9fe3ff' },
  reaper_elite: { bone: 'scythe', base: [0.02, 0.87, 0.12], tip: [0.32, 0.42, 0.74], color: '#c9a8ff' },
  dummy: { bone: 'handR', base: [-0.049, -0.031, -0.284], tip: [-0.128, -0.15, -0.775], color: '#ffe2a8' },
  rinne: { bone: 'handR', base: [0.09, 0.041, -0.11], tip: [0.206, 0.041, -0.282], color: '#9fe3ff' },
};

const KEEP = 14, SUB = 4, ROWS = (KEEP - 1) * SUB + 1;
const vert = `
  attribute vec2 at; varying vec2 vAt;
  void main() { vAt = at; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
// at.x: 0 at the grip's side .. 1 at the tip; at.y: how fresh and how quick
const frag = `
  uniform vec3 color; uniform float ink; varying vec2 vAt;
  void main() {
    float v = vAt.x, a = vAt.y;
    float body = a * a * (0.05 + 0.50 * v * v + 0.35 * smoothstep(0.90, 1.0, v)) * smoothstep(0.0, 0.25, v);
    // ink: a wash with the bristles' lines in it, running dry toward its end
    float line = 0.5 + 0.5 * sin(v * 61.0 + 2.0 * sin(v * 17.0)), wet = a * (0.30 + 0.70 * v);
    float wash = 0.30 * smoothstep(0.05, 0.60, wet) + 0.52 * smoothstep(0.25, 0.85, wet) * mix(line, 1.0, smoothstep(0.55, 1.0, a));
    vec3 c = mix(color, vec3(1.0), 0.8 * smoothstep(0.88, 1.0, v) * a);
    // light adds, but takes a little of what is behind it too: over a pale floor it would turn white otherwise
    gl_FragColor = vec4(mix(c * body, color * wash, ink), mix(body * 0.45, wash, ink));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const cr = (out, a, b, c, d, t) => {  // Catmull-Rom
  const t2 = t * t, t3 = t2 * t;
  for (const k of ['x', 'y', 'z']) {
    out[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3);
  }
  return out;
};

export class Trail {
  static for(actor, foe) {
    const w = WEAPON[actor.spec.id], bone = w && actor.model.getObjectByName(w.bone);
    return bone ? new Trail(actor, bone, w, foe) : null;
  }

  constructor(actor, bone, w, foe) {
    this.a = actor;
    this.bone = bone;
    this.base = new THREE.Vector3(...w.base);
    this.tip = new THREE.Vector3(...w.tip);
    this.at = [];  // the newest last: { b, t, age, k }
    const geo = this.geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('at', new THREE.BufferAttribute(new Float32Array(ROWS * 4), 2).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < ROWS - 1; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
    geo.setIndex(idx);
    const m = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { color: { value: new THREE.Color(foe ? '#ff6a3a' : w.color) }, ink: { value: w.ink && !foe ? 1 : 0 } } });
    m.userData.outlineParameters = NO_OUTLINE;
    this.mesh = new THREE.Mesh(geo, m);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.last = null;
  }

  // on: the fighter is striking; life: seconds the ribbon takes to fade
  update(dt, on, life = 0.17) {
    const A = this.a, L = this.at;
    for (const s of L) s.age += dt / life;
    while (L.length && L[0].age >= 1) L.shift();
    if (on) {
      this.bone.updateWorldMatrix(true, false);
      const b = this.base.clone().applyMatrix4(this.bone.matrixWorld), t = this.tip.clone().applyMatrix4(this.bone.matrixWorld);
      const root = A.root.position;
      if (this.last && dt > 0) {
        // the tip's own speed, in body heights a second: what the running or falling body adds does not count
        const v = Math.hypot(t.x - this.last.t.x - (root.x - this.last.r.x), t.y - this.last.t.y - (root.y - this.last.r.y), t.z - this.last.t.z - (root.z - this.last.r.z)) / dt / A.height;
        const k = Math.min(1, Math.max(0, (v - 1.6) / 3.4));
        if (v > 0.02 || !L.length) L.push({ b, t, age: 0, k: L.length ? 0.5 * (k + L[L.length - 1].k) : k });
        if (L.length > KEEP) L.shift();
      }
      this.last = { t, r: root.clone() };
    } else this.last = null;
    const seen = L.length > 1 && L.some((s) => s.k > 0.02);
    this.mesh.visible = seen;
    if (!seen) return;
    if (!this.mesh.parent) A.root.parent?.add(this.mesh);
    const P = this.geo.attributes.position, Q = this.geo.attributes.at, p = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i < L.length - 1; i++) {
      const s = [L[Math.max(0, i - 1)], L[i], L[i + 1], L[Math.min(L.length - 1, i + 2)]];
      for (let j = 0; j < SUB + (i === L.length - 2 ? 1 : 0); j++) {
        const u = j / SUB, f = (1 - (s[1].age + (s[2].age - s[1].age) * u)) * (s[1].k + (s[2].k - s[1].k) * u);
        cr(p, s[0].b, s[1].b, s[2].b, s[3].b, u);
        P.setXYZ(2 * n, p.x, p.y, p.z);
        cr(p, s[0].t, s[1].t, s[2].t, s[3].t, u);
        P.setXYZ(2 * n + 1, p.x, p.y, p.z);
        Q.setXY(2 * n, 0, f);
        Q.setXY(2 * n + 1, 1, f);
        n++;
      }
    }
    this.geo.setDrawRange(0, 6 * (n - 1));
    P.needsUpdate = Q.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.geo.dispose();
    this.mesh.material.dispose();
  }
}
