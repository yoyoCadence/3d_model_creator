// Every fire in the game in one draw call: torches and bowls of the level (level.json "flames"), the arena's
// braziers and what they spill (braziers.js). Each flame is a billboard that turns round its upright axis; a
// shader draws the tongues from scrolling noise. With them, in two more calls: sparks that rise off the fires
// and the light they throw on the ground.
//   const h = flames.add({ x, y, z, h: height, w: width })       a fixed flame at its foot
//   ... { fox: true }: blue fox-fire (told to the shaders by a seed of 1 or more)
//   const h = flames.add({ on: object3D, h, w })                 one that follows an object (its position, scale, visibility)
//   h.k = 0.5  dims it; flames.remove(h)
// Big ones (the leaping flames of a move) burn finer and redder; the ones that stand between the camera and `u.hero`
// (x, y, z of its feet, w = 1) go thin, so that whoever is fighting there can still be seen.
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';

const MAX = 96, SPARKS = 5;
const NOISE = `
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
  }`;

export class Flames {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.time = 0;
    this.group = new THREE.Group();
    this.group.name = 'flames';
    scene.add(this.group);
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);   // foot, strength
    this.size = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);  // width, height, seed
    this.u = { time: { value: 0 }, spill: { value: 0.35 }, hero: { value: new THREE.Vector4() } };
    this.group.add(this._flames(), this._sparks(), this._pools());
  }

  _mesh(geo, vertexShader, fragmentShader, extra = {}) {
    const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader, fragmentShader, transparent: true, depthWrite: false, fog: false, ...extra });
    m.userData.outlineParameters = NO_OUTLINE;
    const o = new THREE.Mesh(geo, m);
    o.frustumCulled = false;
    return o;
  }

  _inst(base) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    for (const k of ['position', 'uv', 'aK']) if (base.attributes[k]) g.setAttribute(k, base.attributes[k]);
    g.setAttribute('iPos', this.pos);
    g.setAttribute('iSize', this.size);
    g.instanceCount = 0;
    return g;
  }

  _flames() {
    // colour is laid over what is behind it (its hot parts hide the wall), the glow is added
    this.flameMesh = this._mesh(this._inst(new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0)), `
      uniform vec4 hero; attribute vec4 iPos; attribute vec3 iSize; varying vec2 vP; varying vec2 vS; varying float vBig;
      void main() {
        vP = vec2(position.x * 1.5, position.y * 1.45 - 0.22); vS = vec2(iPos.w, iSize.z);
        vBig = smoothstep(1.2, 2.6, iSize.y);
        vec2 way = hero.xz - cameraPosition.xz, at = iPos.xz - cameraPosition.xz; float far = max(length(way), 1e-3); way /= far;
        float off = abs(at.x * way.y - at.y * way.x), near = 1.0 - smoothstep(far + 0.1, far + 0.9, dot(at, way));
        vS.x *= 1.0 - 0.78 * hero.w * near * (1.0 - smoothstep(iSize.x * 0.5 + 0.35, iSize.x * 0.9 + 1.0, off)) * smoothstep(0.7, 1.3, iSize.y);
        vec3 eye = cameraPosition - iPos.xyz, up = vec3(0.0, 1.0, 0.0);
        vec3 side = normalize(cross(up, vec3(eye.x, 0.0, eye.z) + 1e-4));
        up = normalize(up - normalize(eye) * dot(up, normalize(eye)) * 0.55);         // leans to the camera when seen from above
        vec3 p = iPos.xyz + side * vP.x * iSize.x + up * vP.y * iSize.y + normalize(eye) * iSize.x * 0.35;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`, `
      uniform float time; varying vec2 vP; varying vec2 vS; varying float vBig;` + NOISE + `
      void main() {
        float s = vS.y * 17.0, y = clamp(vP.y, 0.0, 1.0), t = time * 1.25 + s;
        float n = vn(vec2(vP.x * 1.8 + s, vP.y * 1.9 - t * 1.9)) * 0.55 + vn(vec2(vP.x * 4.2 - s, vP.y * 4.0 - t * 3.3)) * 0.45;
        if (vBig > 0.0) n = mix(n, n * 0.55 + vn(vec2(vP.x * 8.0 + s, vP.y * 5.5 - t * 4.2)) * 0.27 + vn(vec2(vP.x * 17.0 - s, vP.y * 11.0 - t * 6.5)) * 0.18, vBig);
        float x = vP.x + (n - 0.5) * 0.95 * smoothstep(0.0, 0.9, vP.y);
        float d = -4.0;                                         // three tongues, each rising and dying on its own beat
        for (int i = 0; i < 3; i++) {
          float f = float(i), beat = 0.72 + 0.28 * sin(t * (2.1 + f * 0.7) + f * 2.4 + s), at = (f - 1.0) * 0.30 + 0.07 * sin(t * 1.3 + f * 4.0);
          float top = (i == 1 ? 1.0 : 0.68) * beat, h = max(vP.y, -0.2) / top;
          float w = (i == 1 ? 0.42 : 0.30) * sqrt(max(h + 0.22, 0.0)) * pow(max(1.0 - h, 0.0), 0.8) * smoothstep(-0.20, -0.04, vP.y);
          d = max(d, 1.0 - abs(x - at * (1.0 - 0.75 * h)) / max(w, 1e-3));
        }
        float body = smoothstep(0.0, 0.42 - 0.10 * vBig, d + (n - 0.60 + 0.05 * vBig) * (0.35 + 1.0 * y + 1.1 * vBig));
        float core = smoothstep(0.30 + 0.16 * vBig, 0.95 + 0.25 * vBig, d + (n - 0.55) * (0.8 + 1.3 * vBig) - 0.60 * y);
        vec3 c = mix(vec3(0.80, 0.10, 0.01), vec3(1.0, 0.40 - 0.14 * vBig, 0.05 - 0.03 * vBig), body);
        c = mix(c, vec3(1.0, 0.82, 0.36), core);
        float heat = 0.0;
        if (vBig > 0.0) {
          float lick = vn(vec2(x * 13.0 + s, vP.y * 2.6 - t * 3.4)) * 0.6 + vn(vec2(x * 27.0 - s, vP.y * 5.0 - t * 5.2)) * 0.4;      // (streaks that run up it)
          heat = clamp(0.25 + 0.62 * d + (lick - 0.5) * 1.15 + (n - 0.5) * 0.7 - 0.62 * y, 0.0, 1.0);
          vec3 hot = mix(vec3(0.50, 0.03, 0.0), vec3(1.0, 0.20, 0.015), smoothstep(0.0, 0.42, heat));
          hot = mix(mix(hot, vec3(1.0, 0.47, 0.07), smoothstep(0.38, 0.70, heat)), vec3(1.0, 0.80, 0.34), smoothstep(0.70, 1.0, heat));
          c = mix(c, hot, vBig);
        }
        float fox = step(1.0, vS.y);
        c = mix(c, mix(mix(vec3(0.02, 0.05, 0.62), vec3(0.03, 0.28, 0.95), mix(body, smoothstep(0.05, 0.6, heat), vBig)), vec3(0.50, 0.86, 1.0), mix(core, smoothstep(0.6, 1.0, heat), vBig)), fox);
        float glow = (0.17 - 0.10 * vBig) * exp(-3.2 * dot(vP - vec2(0.0, 0.25), vP - vec2(0.0, 0.25))) * smoothstep(1.45, 0.7, length(vP - vec2(0.0, 0.3)));
        float k = vS.x;
        gl_FragColor = vec4((c * body * (0.9 + (0.5 - 0.4 * vBig) * core) + mix(vec3(1.0, 0.42, 0.12), vec3(0.06, 0.22, 0.7), fox) * glow) * k, body * mix(mix(0.75, 0.96, fox), 1.0, vBig) * k);
        #include <colorspace_fragment>
      }`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
    this.flameMesh.renderOrder = 3;
    return this.flameMesh;
  }

  _sparks() {
    const n = MAX * SPARKS, g = new THREE.BufferGeometry();
    this.sparkPos = new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.sparkSize = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('iPos', this.sparkPos);
    g.setAttribute('iSize', this.sparkSize);
    g.setDrawRange(0, 0);
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `
        uniform float time; attribute vec4 iPos; attribute vec3 iSize; varying float vK; varying float vF;` + NOISE + `
        void main() {
          float s = fract(iSize.z), life = fract(time * (0.28 + 0.22 * h21(vec2(s, 1.0))) + h21(vec2(s, 2.0)));
          vec3 p = iPos.xyz;
          float a = s * 40.0, r = iSize.x * (0.35 + 1.1 * life);
          p += vec3(cos(a + 2.2 * life) * r + 0.12 * sin(time * 2.0 + s * 9.0) * life, iSize.y * (0.45 + 2.3 * life), sin(a + 1.7 * life) * r);
          vF = step(1.0, iSize.z);
          vK = iPos.w * smoothstep(0.0, 0.12, life) * (1.0 - life) * step(0.35, h21(vec2(s, floor(time * 0.3 + s)))) ;
          vec4 q = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * q;
          gl_PointSize = clamp(projectionMatrix[1][1] * 9.0 * sqrt(iSize.y) / -q.z, 0.0, 9.0) * (1.0 - 0.6 * life);
        }`,
      fragmentShader: `varying float vK; varying float vF; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
          gl_FragColor = vec4(mix(vec3(1.0, 0.55, 0.18), vec3(0.35, 0.70, 1.0), vF) * (1.0 - d * d) * vK * 1.6, 1.0); }` });
    m.userData.outlineParameters = NO_OUTLINE;
    this.sparkMesh = new THREE.Points(g, m);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.renderOrder = 4;
    return this.sparkMesh;
  }

  _pools() {
    const g = this._inst(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2));
    this.ground = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage);  // height of the ground under each
    g.setAttribute('iGround', this.ground);
    this.poolMesh = this._mesh(g, `
      uniform float time; attribute vec4 iPos; attribute vec3 iSize; attribute float iGround; varying vec2 vP; varying float vK; varying float vF;
      void main() {
        vP = position.xz; vF = step(1.0, iSize.z);
        float lift = max(iPos.y - iGround, 0.2), r = 1.1 + 1.15 * lift;
        vK = iPos.w * (0.86 + 0.10 * sin(time * 9.0 + iSize.z * 50.0) + 0.06 * sin(time * 23.0 + iSize.z * 9.0)) * step(lift, 4.0) / (0.6 + 0.4 * lift);
        gl_Position = projectionMatrix * viewMatrix * vec4(iPos.x + vP.x * r, iGround + 0.07, iPos.z + vP.y * r, 1.0);
      }`, `
      uniform float spill; varying vec2 vP; varying float vK; varying float vF;
      void main() { float d = 1.0 - min(1.0, length(vP)); gl_FragColor = vec4(mix(vec3(1.0, 0.42, 0.13), vec3(0.05, 0.20, 0.60), vF) * d * d * vK * spill, 1.0); }`,
    { blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 });
    this.poolMesh.renderOrder = 2;
    return this.poolMesh;
  }

  add(o) {
    const it = { k: 1, w: o.w ?? o.h * 0.42, seed: (this.items.length * 0.37 + 0.13) % 1, ...o };
    this.items.push(it);
    return it;
  }

  remove(it) { const i = this.items.indexOf(it); if (i >= 0) this.items.splice(i, 1); }

  // the fires of a new level: [[x, y, z, height], ...]; spill: how strong their light lies on the ground
  setLevel(level) {
    this.items = this.items.filter((i) => !i.level);
    this.level = level;
    this.u.spill.value = level.theme?.fire?.spill ?? 0.22;
    for (const [x, y, z, h] of level.flames) this.add({ x, y, z, h, level: true, ground: level.groundAt(x, z, y, 0, 0) });
  }

  update(dt) {
    this.u.time.value = this.time = (this.time + dt) % 3600;
    const P = this.pos.array, S = this.size.array, G = this.ground.array, SP = this.sparkPos.array, SS = this.sparkSize.array, v = new THREE.Vector3(), q = new THREE.Vector3();
    let n = 0;
    for (const it of this.items) {
      let { x, y, z, k } = it, s = 1, g = it.ground;
      if (it.on) {
        let o = it.on;
        while (o && o.visible) o = o.parent;
        if (o) continue;                                     // something above it is hidden
        it.on.updateWorldMatrix(true, false);
        v.setFromMatrixPosition(it.on.matrixWorld);
        s = q.setFromMatrixScale(it.on.matrixWorld).y;
        ({ x, y, z } = v);
        g = this.level ? this.level.groundAt(x, z, y + 0.3, 0, 0) : 0;
      }
      if (k * s < 0.02 || n >= MAX) continue;
      P.set([x, y, z, Math.min(1, k)], n * 4);
      const fox = it.fox ? 1 : 0;
      S.set([it.w * s, it.h * s, it.seed + fox], n * 3);
      G[n] = g ?? y - 9;                                       // (no ground given: no light on it either)
      for (let j = 0; j < SPARKS; j++) {
        SP.set([x, y, z, Math.min(1, k)], (n * SPARKS + j) * 4);
        SS.set([it.w * s, it.h * s, ((it.seed + j * 0.618) % 1) + fox], (n * SPARKS + j) * 3);
      }
      n++;
    }
    for (const a of [this.pos, this.size, this.ground, this.sparkPos, this.sparkSize]) a.needsUpdate = true;
    this.flameMesh.geometry.instanceCount = this.poolMesh.geometry.instanceCount = n;
    this.sparkMesh.geometry.setDrawRange(0, n * SPARKS);
  }
}
