// The lava of 熔淵祭壇 (blender/build_magma.py): one shader for the surface and the falls. The mesh carries its
// own data: uv = metres on the surface, uv1 = flow (m/s), colour red = depth near the bank (0 at the edge).
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';

// a tiling 256 px texture: R soft noise, G distance to the nearest crack between crust plates
let tex = null;
export function noiseTexture() {
  if (tex) return tex;
  const N = 256, G = 9, data = new Uint8Array(N * N * 4);
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pts = [...Array(G * G)].map((_, i) => [((i % G) + 0.1 + 0.8 * rnd()) / G, (Math.floor(i / G) + 0.1 + 0.8 * rnd()) / G]);
  const grids = [4, 8, 16, 32].map((n) => ({ n, v: [...Array(n * n)].map(rnd) }));
  const soft = (t) => t * t * (3 - 2 * t);
  const value = ({ n, v }, x, y) => {
    const fx = x * n, fy = y * n, i = Math.floor(fx), j = Math.floor(fy), u = soft(fx - i), w = soft(fy - j);
    const at = (a, b) => v[(b % n) * n + (a % n)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w;
  };
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const px = x / N, py = y / N;
      let f = 0, a = 0.5;
      for (const g of grids) { f += value(g, px, py) * a; a *= 0.5; }
      const wx = px + (value(grids[1], px, py) - 0.5) * 0.05, wy = py + (value(grids[1], py, px) - 0.5) * 0.05;
      let d1 = 9, d2 = 9;  // two nearest plate centres, wrapping round the tile
      const ci = Math.floor(wx * G), cj = Math.floor(wy * G);
      for (let j = -2; j <= 2; j++) {
        for (let i = -2; i <= 2; i++) {
          const p = pts[((cj + j + G) % G) * G + ((ci + i + G) % G)];
          let dx = Math.abs(p[0] - wx), dy = Math.abs(p[1] - wy);
          dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy);
          const d = Math.hypot(dx, dy) * G;
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
      }
      data.set([255 * Math.min(1, f / 0.94), 255 * Math.min(1, (d2 - d1) / 0.9), 0, 255], (y * N + x) * 4);
    }
  }
  tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function lavaMaterial(fall = false) {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, time: { value: 0 } }]),
    defines: fall ? { FALL: 1 } : {},
    vertexShader: `attribute vec2 uv1; attribute vec4 color;
      varying vec2 vP, vF; varying float vD;
      #include <fog_pars_vertex>
      void main() {
        #ifdef FALL
          vP = uv; vF = uv1;
        #else
          vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; vF = uv1;
        #endif
        vD = color.r;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D map; uniform float time;
      varying vec2 vP, vF; varying float vD;
      #include <common>
      #include <fog_pars_fragment>
      // heat 0..1 of the crust at p: bright cracks between the plates, and open melt where the slow noise is high
      float heat(vec2 p) {
        vec2 a = texture2D(map, p * 0.085).rg, b = texture2D(map, p * 0.031 + 0.37).rg;
        float n = texture2D(map, p * 0.21 + 0.13).r;
        float crack = 1.0 - smoothstep(0.03, 0.34, a.g + (n - 0.5) * 0.28);
        float melt = smoothstep(0.52, 0.74, b.r * 0.75 + n * 0.3);
        return clamp(max(crack * (0.55 + 0.6 * b.r), melt) + 0.10 * n, 0.0, 1.0);
      }
      void main() {
        float h;
        #ifdef FALL
          vec2 p = vec2(vP.x * 2.3, vP.y * 0.20);
          h = heat(p + vec2(0.0, time * 1.1)) * 0.5 + heat(p * vec2(1.9, 1.3) + vec2(3.3, time * 1.9)) * 0.5;
          h = clamp(0.30 + 0.75 * h, 0.0, 1.0) * mix(0.45, 1.0, vD);
        #else
          // two copies carried along the flow, each fading out before it is stretched too far
          const float T = 5.0;
          vec2 f = vec2(vF.x, vF.y - 1.0);  // (glTF flips v: Blender's +y flow v arrives as 1 - v, i.e. three.js -z)
          float u0 = fract(time / T), u1 = fract(time / T + 0.5);
          h = mix(heat(vP - f * u0 * T), heat(vP + 3.7 - f * u1 * T), abs(1.0 - 2.0 * u0));
          h += 0.05 * sin(time * 0.9 + vP.x * 0.6 + vP.y * 0.4);
          h = max(h, 0.88 * (1.0 - smoothstep(0.01, 0.20, vD + (h - 0.4) * 0.08)));  // hottest where it meets the rock
        #endif
        vec3 c = mix(vec3(0.030, 0.010, 0.010), vec3(0.55, 0.045, 0.008), smoothstep(0.08, 0.42, h));
        c = mix(c, vec3(2.1, 0.42, 0.045), smoothstep(0.35, 0.72, h));
        c = mix(c, vec3(4.2, 1.75, 0.30), smoothstep(0.70, 1.0, h));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    fog: true, side: THREE.DoubleSide,
  });
  m.uniforms.map.value = noiseTexture();
  m.name = fall ? 'lava_fall' : 'lava';
  m.userData.outlineParameters = NO_OUTLINE;
  return m;
}
