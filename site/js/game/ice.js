// Every crystal of ice in one draw call: spikes thrust up out of the ground, lances that fly, and - one mesh each - the walls of
// northern light (the stag's, stag.js).
//   ice.thrust(at, { h, r, lean, T, delay })   a spike comes up at `at`, stands T seconds and breaks
//   const c = ice.hold({ h, r }); c.p, c.d (direction of its point), c.k (0..1 of its size); ice.drop(c)      one that is carried
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';

const MAX = 260, UP = new THREE.Vector3(0, 1, 0);
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), SPIN = new THREE.Quaternion(), POS = new THREE.Vector3();

// six-sided, thickest low down, its point a little off the middle; foot at 0, tip at 1
function crystal() {
  const rings = [[-0.08, 0.7], [0.06, 1], [0.62, 0.72]], p = [], n = 6;
  const at = (j, i) => { const [y, r] = rings[j], a = (i / n) * Math.PI * 2 + 0.2 * Math.sin(i * 2.7), k = r * (0.86 + 0.14 * Math.sin(i * 4.1 + 1)); return [Math.cos(a) * k, y + (j === 2 ? 0.07 * Math.sin(i * 1.9) : 0), Math.sin(a) * k]; };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 2; j++) { const a = at(j, i), b = at(j, i + 1), c = at(j + 1, i), d = at(j + 1, i + 1); p.push(...a, ...c, ...b, ...b, ...c, ...d); }
    p.push(...at(2, i), 0.12, 1, 0.08, ...at(2, i + 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}

export class Ice {
  constructor(scene) {
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.16, metalness: 0, flatShading: true });
    mat.onBeforeCompile = (s) => {     // deep at the foot, white where it is thin, light caught along its edges
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = position.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float up = clamp(vUp, 0.0, 1.0);
          diffuseColor.rgb = mix(mix(vec3(0.02, 0.15, 0.42), vec3(0.16, 0.52, 0.86), smoothstep(0.0, 0.45, up)), vec3(0.80, 0.94, 1.0), smoothstep(0.4, 1.0, up));`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0);
          totalEmissiveRadiance += vec3(0.10, 0.45, 0.85) * (0.10 + 0.55 * rim) + vec3(0.25, 0.45, 0.55) * 0.35 * smoothstep(0.55, 1.0, up);`);
    };
    mat.userData.outlineParameters = NO_OUTLINE;
    this.mesh = new THREE.InstancedMesh(crystal(), mat, MAX);
    this.mesh.name = 'ice';
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.items = [];
  }

  hold({ h = 1, r = 0.12, spin = Math.random() * 6.3 } = {}) {
    const c = { p: new THREE.Vector3(), d: new THREE.Vector3(0, 1, 0), h, r, spin, k: 0, held: true };
    if (this.items.length < MAX) this.items.push(c);
    return c;
  }

  drop(c) {
    const i = this.items.indexOf(c);
    if (i >= 0) this.items.splice(i, 1);
  }

  // lean: which way its point hangs over (metres at its tip per metre of height); on: when it is up; off: when it breaks
  thrust(at, { h = 1.5, r = 0.17, lean = [0, 0], T = 1.1, delay = 0, on = null, off = null } = {}) {
    const c = { ...this.hold({ h, r }), held: false, t: -delay, T, on, off };
    this.items.pop();
    if (this.items.length >= MAX) return null;
    c.p.copy(at);
    c.d.set(lean[0], 1, lean[1]).normalize();
    this.items.push(c);
    return c;
  }

  // a tuft of them: one tall in the middle, others leaning out round it
  burst(at, R, { n = 5, h = 1.5, r = 0.15, T = 1.1, delay = 0, on, off, ground } = {}) {
    const a0 = Math.random() * 6.3, y = (x, z) => (ground ? ground(x, z) : at.y) - 0.03;
    this.thrust(POS.set(at.x, y(at.x, at.z), at.z), { h: h * (0.92 + 0.2 * Math.random()), r: r * 1.15, T, delay, on, off, lean: [(Math.random() - 0.5) * 0.25, (Math.random() - 0.5) * 0.25] });
    for (let i = 1; i < n; i++) {
      const a = a0 + (i / (n - 1)) * 6.283 + (Math.random() - 0.5) * 0.5, q = R * (0.45 + 0.5 * Math.random()), x = at.x + Math.sin(a) * q, z = at.z + Math.cos(a) * q, l = 0.35 + 0.45 * Math.random();
      this.thrust(POS.set(x, y(x, z), z), { h: h * (0.38 + 0.36 * Math.random()), r: r * (0.6 + 0.4 * Math.random()), T: T + 0.12 * Math.random(), delay: delay + 0.03 * i * Math.random(), lean: [Math.sin(a) * l, Math.cos(a) * l] });
    }
  }

  clear() { this.items.length = 0; this._write(); }

  update(dt) {
    if (!this.items.length && !this.mesh.count) return;
    for (const c of this.items) {
      if (c.held) continue;
      const before = c.t;
      c.t += dt;
      if (before < 0 && c.t >= 0) c.on?.(c);
      const up = c.t / 0.11, end = (c.t - c.T) / 0.16;
      c.k = c.t < 0 ? 0 : up < 1 ? 1.12 * up : 1 + 0.12 * Math.max(0, 1 - (up - 1) * 1.6);
      if (end > 0) c.k *= Math.max(0, 1 - end * end);
      if (end > 0 && !c.gone) { c.gone = true; c.off?.(c); }
      c.done = end >= 1;
    }
    this.items = this.items.filter((c) => !c.done);
    this._write();
  }

  _write() {
    let n = 0;
    for (const c of this.items) {
      if (c.k <= 0) continue;
      Q.setFromUnitVectors(UP, c.d).multiply(SPIN.setFromAxisAngle(UP, c.spin));
      S.set(c.r * Math.min(1, 0.5 + 0.5 * c.k), c.h * c.k, c.r * Math.min(1, 0.5 + 0.5 * c.k));
      this.mesh.setMatrixAt(n++, M.compose(c.p, Q, S));
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// A wall of northern light across the floor, 2 L wide and `up` high, parted for `gap` metres at `mid`: position it with `.place(x, z, yaw)`
export class Aurora {
  constructor(g, { L = 8, up = 2.6, mid = 0, gap = 2.8 } = {}) {
    this.g = g;
    const geo = new THREE.PlaneGeometry(L * 2, 1, 90, 1).translate(0, 0.5, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { time: { value: Math.random() * 9 }, k: { value: 0 }, up: { value: up }, L: { value: L }, mid: { value: mid }, gap: { value: gap / 2 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: `
        uniform float time, up, L, mid, gap, k; varying vec2 vP;
        void main() {
          vec3 p = position; vP = vec2(p.x, uv.y);
          float w = sin(p.x * 1.3 + time * 2.1) * 0.16 + sin(p.x * 3.1 - time * 3.3) * 0.07;
          p.z += w * (0.25 + 0.75 * uv.y);
          p.y = -0.3 + uv.y * (up * (0.72 + 0.28 * sin(p.x * 0.9 + time * 1.3) * sin(p.x * 2.3 - time)) + 0.3) * k;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform float time, L, mid, gap, k; varying vec2 vP;
        void main() {
          float ray = 0.55 + 0.45 * sin(vP.x * 9.0 + sin(vP.x * 2.3 + time) * 2.0 + time * 2.6), y = vP.y;
          float open = smoothstep(gap - 0.10, gap + 0.10, abs(vP.x - mid)), end = smoothstep(L, L - 1.2, abs(vP.x));
          float post = exp(-pow((abs(vP.x - mid) - gap - 0.16) / 0.13, 2.0));
          vec3 c = mix(vec3(0.10, 1.0, 0.62), vec3(0.10, 0.55, 1.0), smoothstep(0.10, 0.55, y)); c = mix(c, vec3(0.62, 0.25, 1.0), smoothstep(0.5, 0.95, y));
          c = mix(c, vec3(0.9, 1.0, 1.0), max(smoothstep(0.16, 0.02, y) * 0.8, post * 0.85));
          float a = (smoothstep(1.0, 0.25, y) * (0.40 + 0.45 * ray) + post * smoothstep(1.0, 0.4, y) * 0.7) * open * end * k;
          if (a < 0.01) discard;
          gl_FragColor = vec4(c, min(0.92, a));
          #include <colorspace_fragment>
        }`,
    });
    mat.userData.outlineParameters = NO_OUTLINE;
    this.u = mat.uniforms;
    this.obj = new THREE.Mesh(geo, mat);
    this.obj.renderOrder = 4;
    this.obj.frustumCulled = false;
    g.scene.add(this.obj);
  }

  place(x, y, z, yaw) { this.obj.position.set(x, y, z); this.obj.rotation.y = yaw; }

  dispose() { this.g.scene.remove(this.obj); this.obj.geometry.dispose(); this.obj.material.dispose(); }
}
