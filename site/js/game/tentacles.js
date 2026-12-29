// The kraken's arms where the rest of it is not (kraken.js): they break out of the floor, sway, and are drawn in again. One mesh
// (blender/build_kraken.py: recipe_tentacle), as many copies as are up, bent in the vertex shader. And the whirlpool it breathes in.
//   const T = new Tentacles(g);  T.burst(at, { yaw, h, T, delay, curl })   up at `at`, suckers toward `yaw`, h times its size, for T s
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';
import { loadModel } from './actor.js';
import { seaLit } from './sea.js';
import { noiseTexture } from './lava.js';

export const TENTACLE = 'assets/game/monsters/tentacle.glb';
const MAX = 24, LONG = 3.15, ROOT = 0.55;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// aArm: how far out (0..1), curl (radians from foot to tip), beat, how much it writhes
const BEND = `attribute vec4 aArm; uniform float uT;
  float lean(float l) { float u = l / ${LONG.toFixed(2)}; return aArm.y * (2.1 * u * u * u - 0.62 * sin(min(u * 1.5, 1.0) * 3.1416)) + aArm.w * sin(l * 2.3 - uT * 6.0 + aArm.z) * (0.10 + 0.55 * u); }
  void bendArm(inout vec3 p, inout vec3 n) {
    float l = p.y - (1.0 - aArm.x) * ${(LONG - ROOT + 0.35).toFixed(2)}, y = min(l, 0.0), z = 0.0, a = 0.0;
    if (l > 0.0) { float d = l / 9.0; for (int i = 0; i < 9; i++) { a = lean((float(i) + 0.5) * d); y += cos(a) * d; z += sin(a) * d; } a = lean(l); }
    float side = 0.40 * aArm.w * sin(max(l, 0.0) * 1.7 - uT * 4.3 + aArm.z * 1.9) * max(l, 0.0) / ${LONG.toFixed(2)};
    float c = cos(a), s = sin(a);
    p = vec3(p.x + side, y - p.z * s, z + p.z * c);
    n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
  }`;

export class Tentacles {
  constructor(g) {
    this.g = g;
    this.list = [];
    this.u = { value: 0 };
    this.gone = false;
    this.ready = loadModel(TENTACLE).then(({ scene }) => { if (!this.gone) this._make(scene); }).catch(() => {});
    g.zone({ update: (dt) => this._step(dt), dispose: () => this.dispose() });
  }

  _make(scene) {
    let src = null;
    scene.updateMatrixWorld(true);
    scene.traverse((o) => { if (o.isMesh) src ??= o; });
    const geo = src.geometry.clone(), q = geo.attributes.position, V = new THREE.Vector3(), at = new Float32Array(q.count * 3);
    for (let i = 0; i < q.count; i++) V.fromBufferAttribute(q, i).applyMatrix4(src.matrixWorld).toArray(at, i * 3);      // (packed: as fractions of its box)
    geo.setAttribute('position', new THREE.BufferAttribute(at, 3));
    const mat = src.material.clone(), deep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    this.arm = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aArm', this.arm);
    mat.onBeforeCompile = (s) => {
      s.uniforms.uT = this.u;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 armAt = position; bendArm(armAt, objectNormal);\n#ifdef USE_TANGENT\n vec3 armOff = position; bendArm(armOff, objectTangent);\n#endif')
        .replace('#include <begin_vertex>', 'vec3 transformed = armAt;');
      seaLit(s, true);
    };
    mat.customProgramCacheKey = () => 'tentacle';
    mat.userData.outlineParameters = NO_OUTLINE;
    deep.onBeforeCompile = (s) => {
      s.uniforms.uT = this.u;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND).replace('#include <begin_vertex>', 'vec3 transformed = position, armN = vec3(0.0, 1.0, 0.0); bendArm(transformed, armN);');
    };
    const m = (this.mesh = new THREE.InstancedMesh(geo, mat, MAX));
    m.name = 'tentacles';
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.customDepthMaterial = deep;
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    m.visible = false;
    this.g.scene.add(m);
  }

  burst(at, { yaw = Math.random() * 6.3, h = 1.25, T = 1.2, delay = 0, curl = 1.0, wild = 0.35, on = null } = {}) {
    const a = { p: at.clone(), yaw, h, T, t: -delay, curl, wild, on, beat: Math.random() * 6.3 };
    this.list.push(a);
    if (this.list.length > MAX) this.list.shift();
    return a;
  }

  // everything back under the floor
  end() { for (const a of this.list) a.T = Math.min(a.T, Math.max(0.2, a.t)); }

  _step(dt) {
    this.u.value = (this.u.value + dt) % 1000;
    for (const a of this.list) { const was = a.t; a.t += dt; if (was < 0 && a.t >= 0) a.on?.(a); }
    this.list = this.list.filter((a) => a.t < a.T + 0.5);
    const m = this.mesh;
    if (!m) return;
    let n = 0;
    for (const a of this.list) {
      if (a.t < 0) continue;
      const up = Math.min(1, a.t / 0.17), out = Math.min(1, Math.max(0, (a.t - a.T) / 0.5)), k = (1 - (1 - up) ** 3) * (1 - out * out);
      const whip = Math.min(1, Math.max(0, (a.t - 0.10) / 0.35));                                     // straight up, then over toward its suckers
      m.setMatrixAt(n, M.compose(a.p, Q.setFromAxisAngle(UP, a.yaw), S.setScalar(a.h)));
      this.arm.setXYZW(n++, k, a.curl * (-0.55 * (1 - whip) + whip * whip * (3 - 2 * whip)), a.beat, a.wild);
    }
    m.count = n;
    m.visible = n > 0;
    m.instanceMatrix.needsUpdate = this.arm.needsUpdate = true;
  }

  dispose() {
    this.gone = true;
    if (!this.mesh) return;
    this.g.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.customDepthMaterial.dispose();
    this.mesh.dispose();
  }
}

// The whirlpool: a sheet of water turning round (x, z), R out, drawn up to `top` over its middle. .k: how strong (0..1); .dispose()
export class Whirl {
  constructor(g, at, R, top, inner = 0.6) {
    this.g = g;
    const P = [], A = [], idx = [], nr = 22, na = 80;
    for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) {
      const u = i / nr, r = inner + (R - inner) * u, a = (j / na) * Math.PI * 2, y = 0.05 + (top - 0.05) * (1 - u) ** 3.2;
      P.push(Math.sin(a) * r, y, Math.cos(a) * r);
      A.push(j / na, u);
      if (i && j) { const q = i * (na + 1) + j, w = q - na - 1; idx.push(w - 1, q - 1, w, w, q - 1, q); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('aQ', new THREE.Float32BufferAttribute(A, 2));
    geo.setIndex(idx);
    this.u = { map: { value: noiseTexture() }, t: { value: 0 }, k: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec2 aQ; varying vec2 vQ; uniform float t, k; uniform sampler2D map;
        void main() { vQ = aQ; vec3 p = position; p.y *= 0.2 + 0.8 * k; p.y += 0.16 * (texture2D(map, vec2(aQ.x * 3.0 + t * 0.4, aQ.y - t * 0.2)).r - 0.4) * k; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `varying vec2 vQ; uniform float t, k; uniform sampler2D map;
        void main() {
          float r = vQ.y, turn = vQ.x + 0.55 * log(r + 0.12) - t * (0.10 + 0.05 / (r + 0.25));      // arms of the spiral, quicker further in
          float a = texture2D(map, vec2(turn * 3.0, r * 0.7 + t * 0.55)).r, b = texture2D(map, vec2(turn * 7.0, r * 1.6 + t * 0.95)).r;
          float arm = 0.5 + 0.5 * sin(turn * 6.2832 * 4.0 + 2.4 * a), web = pow(1.0 - texture2D(map, vec2(turn * 5.0, r * 1.1 + t * 0.7)).g, 6.0);
          float foam = clamp(smoothstep(0.52, 0.95, 0.55 * arm + 0.6 * b) + 0.6 * web, 0.0, 1.0);
          vec3 c = mix(mix(vec3(0.01, 0.06, 0.13), vec3(0.04, 0.38, 0.50), arm * (0.4 + 0.6 * r)), vec3(0.78, 0.98, 1.0), foam);
          float o = k * smoothstep(1.0, 0.86, r) * smoothstep(0.0, 0.10, r) * (0.24 + 0.22 * arm + 0.46 * foam);
          gl_FragColor = vec4(c, o);
          #include <colorspace_fragment>
        }`,
    });
    mat.userData.outlineParameters = NO_OUTLINE;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.copy(at);
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
    g.scene.add(this.mesh);
  }

  set(dt, k) { this.u.t.value += dt; this.u.k.value = k; }
  dispose() { this.g.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// Ink in the water: the light goes, and past `R` metres there is nothing to be seen but what shines by itself.
// const d = new Dusk(g); d.want = 1 .. 0; it is gone once it has cleared
export class Dusk {
  constructor(g, R = 13) {
    this.want = 1;
    this.k = 0;
    const { sun, hemi, ambient, scene } = g, fog = scene.fog, lv = g.levelId;
    const was = { sun: sun.intensity, hemi: hemi.intensity, ambient: ambient.intensity, env: scene.environmentIntensity, near: fog.near, far: fog.far, color: fog.color.clone() }, black = new THREE.Color('#04060d');
    const u = { map: { value: noiseTexture() }, t: { value: 0 }, k: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; uniform float t, k; uniform sampler2D map;
        void main() {
          vec3 p = normalize(vP); float a = atan(p.x, p.z) / 6.2832;
          float n = texture2D(map, vec2(a * 3.0 + t * 0.02, p.y * 0.8 - t * 0.05)).r * 0.6 + texture2D(map, vec2(a * 8.0 - t * 0.03, p.y * 2.1 - t * 0.09)).r * 0.4;
          float o = smoothstep(0.0, 0.55, k * 1.5 - 0.65 * n);
          gl_FragColor = vec4(mix(vec3(0.003, 0.004, 0.010), vec3(0.012, 0.012, 0.028), smoothstep(0.35, 0.75, n)), o);
          #include <colorspace_fragment>
        }`,
    });
    mat.userData.outlineParameters = NO_OUTLINE;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 24), mat);
    dome.frustumCulled = false;
    dome.renderOrder = 1;
    dome.position.copy(g.player.pos);
    scene.add(dome);
    const set = (k) => {
      const dim = 1 - 0.86 * k;
      sun.intensity = was.sun * dim; hemi.intensity = was.hemi * (1 - 0.80 * k); ambient.intensity = was.ambient * (1 - 0.80 * k);
      scene.environmentIntensity = was.env * dim;
      fog.near = was.near + (3.5 - was.near) * k; fog.far = was.far + (R + 4 - was.far) * k;
      fog.color.copy(was.color).lerp(black, k);
      g.inked = k;                                              // (sea.js: the pearl and the web of light)
    };
    g.zone({
      update: (dt) => {
        this.k += Math.sign(this.want - this.k) * Math.min(Math.abs(this.want - this.k), dt * (this.want ? 1.6 : 0.9));
        u.t.value += dt;
        u.k.value = this.k;
        dome.position.lerp(g.player.pos, 1 - Math.exp(-3 * dt));
        set(this.k);
        return this.want > 0 || this.k > 0;
      },
      dispose: () => { if (g.levelId === lv) set(0); g.inked = 0; scene.remove(dome); dome.geometry.dispose(); mat.dispose(); },
    });
  }
}
