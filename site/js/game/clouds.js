// 雲海神苑 (blender/build_sky.py): the sea of cloud, the pond and its fall, leaves that stir, and the wind that comes up
// out of the vents. Every one of these is a shader on a mesh of the level, driven by uniforms.time (level.lavaMats).
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';
import { noiseTexture } from './lava.js';

const fogged = (extra) => THREE.UniformsUtils.merge([THREE.UniformsLib.fog, extra]);
const quiet = (m, name) => { m.name = name; m.userData.outlineParameters = NO_OUTLINE; return m; };

// how high the cloud heaps at p: wide swells, round heads some 6 m across on them, smaller heads on those (fine = near the eye)
const HEAP = `      float heap(vec2 p, float fine) {
        vec2 w = p + 5.0 * (texture2D(map, p * 0.013 + time * 0.0004).rr - 0.5);
        float a = texture2D(map, w * 0.0062).r, b = sqrt(texture2D(map, w * 0.0165 + 0.2).g), c = sqrt(texture2D(map, w * 0.047 + 0.7).g);
        float h = a * 0.62 + b * 0.30 + c * 0.13;
        return fine > 0.0 ? h + fine * 0.05 * (sqrt(texture2D(map, w * 0.15 + 0.1).g) - 0.7) : h;
      }`;

// The cloud: a disc of rings, heaped up by slow noise and shaded as if the heaps stood in each other's light. Colour
// red = how far from the rock (it thins out there), green = how near the horizon.
export function cloudSeaMaterial(theme) {
  const m = new THREE.ShaderMaterial({
    uniforms: fogged({ map: { value: null }, time: { value: 0 }, sun: { value: new THREE.Vector3(...theme.sunDir).normalize() },
      lit: { value: new THREE.Color('#fffdf8') }, dim: { value: new THREE.Color('#a3c1ec') }, haze: { value: new THREE.Color(theme.sky.horizon) } }),
    vertexShader: `attribute vec4 color; uniform sampler2D map; uniform float time;
      varying vec3 vP; varying vec2 vD;
      #include <fog_pars_vertex>
${HEAP}
      void main() {
        vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
        vec2 q = p.xz + time * vec2(0.30, 0.13);
        p.y += (heap(q, 0.0) - 0.62) * mix(2.6, 9.0, smoothstep(0.0, 0.5, color.g)) * smoothstep(0.1, 0.9, color.r);
        vP = p; vD = color.rg;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D map; uniform float time; uniform vec3 sun, lit, dim, haze;
      varying vec3 vP; varying vec2 vD;
      #include <common>
      #include <fog_pars_fragment>
${HEAP}
      void main() {
        vec2 q = vP.xz + time * vec2(0.30, 0.13), s = normalize(sun.xz);
        float far = length(vP - cameraPosition), e = 0.5 + far * 0.012, near = 1.0 - smoothstep(14.0, 60.0, far);
        float h = heap(q, near), hs = heap(q + s * e, near);
        float slope = (h - hs) / e;                         // rising away from the sun = in the light
        float light = clamp(0.60 + slope * 2.1 + (h - 0.62) * 1.15, 0.0, 1.0);
        vec3 c = mix(dim, lit, smoothstep(0.10, 0.78, light));
        c = mix(c, haze, smoothstep(34.0, 150.0, far) * 0.85);
        float a = smoothstep(0.02, 0.55, vD.x + (h - 0.62) * 0.7);
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    fog: true, transparent: true, depthWrite: true, side: THREE.DoubleSide,
  });
  m.uniforms.map.value = noiseTexture();
  return quiet(m, 'cloudsea');
}

// Banks of cumulus: light is in their vertex colours; here they get smaller curls, and a rim that melts into the sky.
export function cumulusMaterial() {
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: noiseTexture() }, time: { value: 0 } },
    vertexShader: `attribute vec4 color; varying vec3 vC, vN, vP;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vP = w.xyz; vC = color.rgb; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `uniform sampler2D map; uniform float time; varying vec3 vC, vN, vP;
      void main() {
        vec3 v = normalize(cameraPosition - vP), n = normalize(vN);
        float s = 1.0 / (6.0 + 0.12 * length(cameraPosition - vP));
        vec2 p = vec2(vP.x * 0.7 + vP.z * 0.7, vP.y * 1.1) * s + time * 0.0012;
        float k = sqrt(texture2D(map, p * 0.55).g) * 0.6 + texture2D(map, p * 0.9 + 0.3).r * 0.4;
        float face = dot(n, v) + (k - 0.62) * 0.75;
        vec3 c = vC * (0.90 + 0.20 * k);
        gl_FragColor = vec4(c, smoothstep(0.02, 0.42, face));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: true, fog: false,
  });
  return quiet(m, 'far_cloud');
}

// The pond (red: depth, green: the brook that runs out westward), or with fall = true the water going over the edge
// (uv: metres across and down; red: middle to edge, green: how far it has blown apart).
export function waterMaterial(theme, fall = false) {
  const m = new THREE.ShaderMaterial({
    uniforms: fogged({ map: { value: null }, time: { value: 0 }, sun: { value: new THREE.Vector3(...theme.sunDir).normalize() },
      sky: { value: new THREE.Color(theme.sky.zenith) }, horizon: { value: new THREE.Color(theme.sky.horizon) } }),
    defines: fall ? { FALL: 1 } : {},
    vertexShader: `attribute vec4 color; varying vec3 vP; varying vec2 vD, vUv2;
      #include <fog_pars_vertex>
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vP = w.xyz; vD = color.rg; vUv2 = uv;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D map; uniform float time; uniform vec3 sun, sky, horizon;
      varying vec3 vP; varying vec2 vD, vUv2;
      #include <common>
      #include <fog_pars_fragment>
      float rip(vec2 p) { return texture2D(map, p * 0.21 + time * vec2(0.012, 0.016)).r + 0.6 * texture2D(map, p * 0.47 - time * vec2(0.022, 0.010)).r; }
      void main() {
        #ifdef FALL
          vec2 p = vec2(vUv2.x * 1.5, 1.0 - vUv2.y);          // (glTF turns v over)
          float n = texture2D(map, vec2(p.x * 0.55, p.y * 0.075 - time * 0.26)).r, k = texture2D(map, vec2(p.x * 1.3 + 0.3, p.y * 0.16 - time * 0.41)).r;
          float foam = smoothstep(0.38, 0.72, 0.55 * n + 0.55 * k + 0.22 * vD.y);
          vec3 c = mix(vec3(0.40, 0.68, 0.80), vec3(1.0), foam);
          float a = (0.42 + 0.58 * foam) * smoothstep(0.0, 0.35, vD.x + (n - 0.5) * 0.5) * (1.0 - 0.95 * vD.y);
          gl_FragColor = vec4(c, a);
        #else
          vec2 q = vP.xz + vec2(time * 0.55, 0.0) * vD.y;      // the brook runs west
          float h = rip(q), e = 0.10;
          vec3 n = normalize(vec3((h - rip(q + vec2(e, 0.0))) * 0.9, 1.0, (h - rip(q + vec2(0.0, e))) * 0.9));
          vec3 v = normalize(cameraPosition - vP), r = reflect(-v, n);
          float f = 0.04 + 0.96 * pow(1.0 - max(dot(v, n), 0.0), 5.0);
          vec3 deep = mix(vec3(0.20, 0.42, 0.36), vec3(0.018, 0.115, 0.125), smoothstep(0.0, 0.75, vD.x));
          vec3 c = mix(deep, mix(horizon, sky, pow(max(r.y, 0.0), 0.6)), clamp(f + 0.10, 0.0, 1.0));
          c += vec3(1.0, 0.95, 0.85) * pow(max(dot(r, sun), 0.0), 420.0) * 5.0;
          float t = texture2D(map, q * vec2(0.13, 0.17) + time * vec2(0.006, 0.0)).r, k = texture2D(map, q * vec2(0.10, 0.42) + time * vec2(0.02, 0.0)).r;
          float foam = smoothstep(0.22, 0.0, vD.x + (t - 0.5) * 0.40 + 0.03 * sin(time * 1.1 + q.x * 2.0)) * 0.60 + vD.y * smoothstep(0.50, 0.72, k) * 0.7;
          c = mix(c, vec3(0.92, 0.97, 0.98), foam);
          gl_FragColor = vec4(c, clamp(0.55 + vD.x * 1.4 + foam, 0.0, 0.94));
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  m.uniforms.map.value = noiseTexture();
  return quiet(m, fall ? 'water_fall' : 'water');
}

// Leaves: the level's own material, with the wind in it. The cards are lit as the round heads they make up, whichever
// side one sees, and let a little light through.
export function leafMaterial(m) {
  const uniforms = { time: { value: 0 } };
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = (s) => {
    s.uniforms.time = uniforms.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float gust = 0.6 + 0.4 * sin(time * 0.6 + position.x * 0.20 - position.z * 0.13);
          vec3 w = vec3(sin(time * 1.9 + position.x * 1.7 + position.y * 2.3), sin(time * 2.3 + position.z * 2.1), cos(time * 1.6 + position.z * 1.5 + position.y * 1.9));
          transformed += w * vec3(0.040, 0.022, 0.040) * gust;
        }`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.16;')
      .replace('#include <alphatest_fragment>', `{  // (a card seen edge on is no leaf: it goes)
          vec3 g = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          diffuseColor.a *= smoothstep(0.10, 0.38, abs(dot(g, normalize(vViewPosition))));
        }
        #include <alphatest_fragment>`);
  };
  m.customProgramCacheKey = () => 'leaf';
  m.userData.outlineParameters = NO_OUTLINE;
  m.needsUpdate = true;
  return { uniforms };
}

// ---- the vents (level.json "vents": [x, y, z, r]): a column of air twisting up out of each, one mesh for them all
export class Vents {
  constructor(scene, vents) {
    this.scene = scene;
    this.list = vents.map(([x, y, z, r]) => ({ x, y, z, r, puff: 9 }));
    const pos = [], uv = [], puff = [], idx = [], N = 26, H = [0, 0.35, 0.9, 1.7, 2.7, 3.9];
    vents.forEach(([x, y, z, r], v) => {
      for (const [k, s] of [[0, 1], [1, 0.62]]) {              // a wide sleeve and a narrow one in it
        const base = pos.length / 3;
        H.forEach((h) => {
          for (let i = 0; i <= N; i++) {
            const a = (i / N) * Math.PI * 2, w = r * s * (0.92 + 0.12 * h);
            pos.push(x + Math.cos(a) * w, y + 0.06 + h * (k ? 0.8 : 1), z + Math.sin(a) * w);
            uv.push(i / N + k * 0.37 + v * 0.13, h / 3.9);
            puff.push(v);
          }
        });
        for (let j = 0; j < H.length - 1; j++) for (let i = 0; i < N; i++) {
          const a = base + j * (N + 1) + i, b = a + N + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aVent', new THREE.Float32BufferAttribute(puff, 1));
    g.setIndex(idx);
    const n = vents.length;
    const m = (this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: noiseTexture() }, time: { value: 0 }, puff: { value: new Float32Array(n).fill(9) } },
      defines: { VENTS: n },
      vertexShader: `attribute float aVent; uniform float puff[VENTS]; varying vec2 vU; varying float vPuff, vEdge;
        void main() {
          vU = uv; vPuff = puff[int(aVent + 0.5)];
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vEdge = smoothstep(0.6, 2.6, -mv.z);                 // (gone when the camera stands in it)
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform sampler2D map; uniform float time; varying vec2 vU; varying float vPuff, vEdge;
        void main() {
          float burst = exp(-vPuff * 3.2), up = time * 0.42 + vU.y * 0.9;
          vec2 p = vec2(vU.x * 2.0 - vU.y * 0.55 + time * 0.05, vU.y * 0.34 - time * 0.34);
          float n = texture2D(map, p * vec2(1.0, 0.5)).r, k = texture2D(map, p * vec2(2.0, 0.55) + 0.31).r;
          float streak = smoothstep(0.52, 0.80, 0.55 * n + 0.55 * k + 0.10 * sin(vU.x * 18.85 + up * 9.0) + 0.14 * burst);
          float a = streak * smoothstep(0.0, 0.10, vU.y) * pow(1.0 - vU.y, 1.4 - 0.9 * burst) * (0.42 + 0.9 * burst) * vEdge;
          a += (1.0 - smoothstep(0.0, 0.16, vU.y)) * (0.10 + 0.5 * burst) * vEdge;
          gl_FragColor = vec4(mix(vec3(0.78, 0.95, 1.0), vec3(1.0), streak), a);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
    quiet(m, 'vents');
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  // the vent somebody standing at (x, y, z) stands in, or null
  under(x, y, z) {
    return this.list.find((v) => (x - v.x) ** 2 + (z - v.z) ** 2 < v.r * v.r && Math.abs(y - v.y) < 0.4) || null;
  }

  update(dt, time) {
    this.mat.uniforms.time.value = time;
    this.list.forEach((v, i) => { v.puff += dt; this.mat.uniforms.puff.value[i] = v.puff; });
  }

  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mat.dispose(); }
}
