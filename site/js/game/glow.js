// The light a level's lava throws on the rock round it. No lamp could do this: the source is a ring and two rivers.
// So a map of the ground is made once - how much lava lies about each spot, and which way - and the level's own
// materials read it: faces turned to the lava, and low down by it, glow orange.
import * as THREE from 'three';

const N = 128;  // texels over the whole level

function bake(level) {
  const size = level.size, step = size / N;
  const lava = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) lava[j * N + i] = level.isLava((i + 0.5) * step - size / 2, (j + 0.5) * step - size / 2) ? 1 : 0;
  const blur = (src, metres) => {
    const s = metres / step, R = Math.ceil(s * 2.5), K = [];
    for (let k = -R; k <= R; k++) K.push(Math.exp(-0.5 * (k / s) ** 2));
    const sum = K.reduce((a, b) => a + b);
    const pass = (a, dx, dy) => {
      const out = new Float32Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        let v = 0;
        for (let k = -R; k <= R; k++) {
          const x = Math.min(N - 1, Math.max(0, i + k * dx)), y = Math.min(N - 1, Math.max(0, j + k * dy));
          v += a[y * N + x] * K[k + R];
        }
        out[j * N + i] = v / sum;
      }
      return out;
    };
    return pass(pass(src, 1, 0), 0, 1);
  };
  const near = blur(lava, 0.9), wide = blur(lava, 2.6), data = new Uint8Array(N * N * 4);
  const at = (i, j) => wide[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const gx = at(i + 1, j) - at(i - 1, j), gz = at(i, j + 1) - at(i, j - 1), l = Math.max(0.02, Math.hypot(gx, gz));
    data.set([127.5 + 127.5 * gx / l, 127.5 + 127.5 * gz / l, 255 * Math.min(1, 1.2 * near[j * N + i]), 255 * Math.min(1, 1.6 * wide[j * N + i])], (j * N + i) * 4);
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// lights every material of the level that is neither lava, sky line nor glowing itself; returns the map (dispose it with the level)
export function lavaGlow(level, strength = 1.0) {
  const map = bake(level), done = new Set();
  const uniforms = { glowMap: { value: map }, glowAt: { value: new THREE.Vector3(level.size, level.lavaY, strength) } };
  level.scene.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !m.isMeshStandardMaterial || /^lava|far|fire|rune|coals/.test(m.name) || done.has(m)) return;
    done.add(m);
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvGlow = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow; uniform sampler2D glowMap; uniform vec3 glowAt;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec4 g = texture2D(glowMap, vGlow.xz / glowAt.x + 0.5);
          vec2 way = g.rg * 2.0 - 1.0;
          float up = max(0.0, vGlow.y - glowAt.y);
          vec3 n = inverseTransformDirection(normal, viewMatrix);
          float face = max(0.0, 0.38 + 0.62 * dot(n, normalize(vec3(way.x, -0.25 - 0.22 * up, way.y))));  // from the side and below
          float lit = g.b * exp(-1.5 * up) * (0.12 + 0.88 * face) * 1.5 + g.a * exp(-0.36 * up) * face * 1.1;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.20, 0.025) * lit * glowAt.z * 4.6;
        }`);
    };
    m.customProgramCacheKey = () => 'glow';
    m.needsUpdate = true;
  });
  return map;
}

// What glows of itself (runes, cracks in the ground, embers): vertex colours shade the glow, and it breathes slowly.
// Returns the material as something with uniforms.time, like the lava's.
export function breathing(m) {
  const uniforms = { time: { value: 0 } };
  m.onBeforeCompile = (s) => {
    s.uniforms.time = uniforms.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float time;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef USE_COLOR
          totalEmissiveRadiance *= vColor.rgb;
        #endif
        #ifdef USE_COLOR_ALPHA
          totalEmissiveRadiance *= vColor.rgb;
        #endif
        totalEmissiveRadiance *= 1.0 + 0.28 * sin(time * 1.3 + dot(vAt, vec3(0.55, 0.8, 0.45)));
        diffuseColor.rgb = vec3(0.012, 0.010, 0.012);  // (burnt, and with no sheen on it)
        metalnessFactor = 1.0;
        roughnessFactor = 1.0;`);
  };
  m.customProgramCacheKey = () => 'breathing';
  m.needsUpdate = true;
  return { uniforms };
}
