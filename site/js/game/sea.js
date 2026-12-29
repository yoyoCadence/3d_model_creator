// 沉珠海宮 (blender/build_deep.py): what being under water looks like. The web of light the surface throws on everything (fighters
// too), the glow of the pearl, shafts of light, kelp that sways, fish, jellies and mantas, the runes and gates of the currents
// (tide.js tells them what the water is doing). All of it is driven by one shared set of uniforms, SEA.
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';
import { noiseTexture } from './lava.js';

export const SEA = {
  uSea: { value: new THREE.Vector4(0, 1, 1, 0) },        // time, how strong the web of light, how bright the pearl; 0 = no sea here
  uPearl: { value: new THREE.Vector4(0, 2, -22, 1) },    // where it is, its radius
  uSun: { value: new THREE.Vector2(0, 0) },              // how far the light slants per metre of height
  uTide: { value: new THREE.Vector4(1, 0, 0, -99) },     // the current's way (towards its gate), how awake it is 0..1, how far its front has come
  uFlow: { value: 0 },                                   // how hard it runs just now
  uMap: { value: null },
};

const HEAD = `uniform vec4 uSea, uPearl; uniform vec2 uSun; uniform sampler2D uMap;
  vec3 seaAt(vec3 view) { return cameraPosition + view * mat3(viewMatrix); }
  float seaWeb(vec3 w) {
    vec2 p = w.xz - uSun * w.y; float t = uSea.x;
    p += 0.55 * (texture2D(uMap, p * 0.045 + t * 0.006).rr - 0.5);
    float a = texture2D(uMap, p * 0.052 + t * vec2(0.0075, 0.0050)).g, b = texture2D(uMap, p.yx * 0.071 - t * vec2(0.0062, 0.0088)).g;
    float web = pow(1.0 - min(a, b), 7.0) + 0.55 * pow(1.0 - 0.5 * (a + b), 5.0);
    return mix(1.0, 0.50 + 2.3 * web, uSea.y);
  }
`;
const LIGHTS = THREE.ShaderChunk.lights_fragment_begin
  .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n if (uSea.w > 0.0) directLight.color *= seaWeb(seaAt(geometryPosition));')
  + `
  #if defined( RE_Direct )
    if (uSea.w > 0.0) {
      vec3 to = uPearl.xyz - seaAt(geometryPosition); float far = length(to);
      directLight.color = vec3(1.0, 0.86, 0.74) * uSea.z * 8.0 / (6.5 + 0.5 * far * far) * smoothstep(17.0, 6.0, far);
      directLight.direction = normalize(mat3(viewMatrix) * to);
      directLight.visible = true;
      if (far > uPearl.w * 1.1) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    }
  #endif
`;
// lets a lit shader (standard, toon, Lambert) see the sea; does nothing while uSea.w is 0.
// living: a fighter, whose skin and cloth keep some of their own warmth in the blue
export function seaLit(s, living = false) {
  Object.assign(s.uniforms, { uSea: SEA.uSea, uPearl: SEA.uPearl, uSun: SEA.uSun, uMap: SEA.uMap });
  SEA.uMap.value ??= noiseTexture();
  s.fragmentShader = HEAD + s.fragmentShader.replace('#include <lights_fragment_begin>', LIGHTS);
  if (living) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'if (uSea.w > 0.0) outgoingLight *= vec3(1.15, 0.99, 0.95);\n#include <opaque_fragment>');
}
function patch(m, more = null, tag = '') {
  if (m.userData.sea) return;
  m.userData.sea = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey() + '+sea' + tag;
  m.onBeforeCompile = function (s, r) { prev.call(this, s, r); seaLit(s); more?.(s); };
  m.customProgramCacheKey = () => key;
  m.needsUpdate = true;
}

// the pearl itself: milk with a skin of rose and sea green, brightest at its heart
function pearly(m) {
  patch(m, (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 v = normalize(vViewPosition), n = normalize(vNormal); float f = 1.0 - max(0.0, dot(n, v)), w = 0.5 + 0.5 * sin(6.0 * n.y + 3.0 * n.x + 5.0 * f + uSea.x * 0.25);
        totalEmissiveRadiance *= mix(vec3(0.44, 0.39, 0.36), mix(vec3(0.42, 0.13, 0.24), vec3(0.06, 0.34, 0.38), w), smoothstep(0.10, 0.80, f)) * uSea.z;
        diffuseColor.rgb *= mix(vec3(0.55), vec3(0.40, 0.36, 0.42), f);
      }`);
  }, 'pearl');
}

const SWAY = `
  vec3 sway(vec3 w, float give, float beat) {              // how far something that gives this much is carried (m)
    float a = 0.17 * give / (1.0 + 0.075 * give), t = uSea.x, q = t * 0.85 + beat * 6.28 + w.x * 0.21 + w.z * 0.17 - give * 0.38;
    vec3 o = vec3(sin(q) + 0.35 * sin(q * 1.9 + 1.0), 0.0, 0.6 * cos(q * 0.8 + 0.7)) * a;
    float off = abs(w.x * uTide.y - w.z * uTide.x);        // the current drags it along
    float pull = uFlow * smoothstep(7.0, 2.0, off) * give / (1.0 + 0.5 * give);
    o -= vec3(uTide.x, 0.0, uTide.y) * pull * (0.95 + 0.25 * sin(t * 7.0 + beat * 30.0));
    o.y -= 0.35 * dot(o.xz, o.xz) / (give + 0.4);
    return o;
  }`;
function swaying(m) {
  m.side = THREE.DoubleSide;
  patch(m, (s) => {
    Object.assign(s.uniforms, { uTide: SEA.uTide, uFlow: SEA.uFlow });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uSea, uTide; uniform float uFlow;' + SWAY)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(normal * 0.45 + vec3(0.0, 0.9, 0.0));')
      .replace('#include <project_vertex>', `vec4 wp = modelMatrix * vec4(transformed, 1.0); float give = (1.0 - uv.y) * (1.0 - uv.y);
        wp.xyz += sway(wp.xyz, give, uv.x);
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = wp;');
  }, 'weed');
}

// the runes along the ways of the water: asleep, then running towards you
function runes(m) {
  patch(m, (s) => {
    s.uniforms.uTide = SEA.uTide;
    s.fragmentShader = 'uniform vec4 uTide;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 w = seaAt(-vViewPosition); float along = dot(w.xz, uTide.xy);
        float mine = step(0.0, uTide.x * uTide.y * w.x * w.z) * uTide.z;
        float run = 0.5 + 0.5 * sin(along * 1.15 + uSea.x * 11.0);
        totalEmissiveRadiance *= 0.34 + 0.10 * sin(uSea.x * 1.1 + along * 0.6) + mine * (0.7 + 3.4 * run * run);
      }`);
  }, 'rune');
}

// what stands in the sea gates: still water with a slow whorl in it; awake, a mouth of light
function gateMaterial() {
  const m = new THREE.ShaderMaterial({
    uniforms: { uSea: SEA.uSea, uTide: SEA.uTide, uFlow: SEA.uFlow, map: { value: noiseTexture() } },
    vertexShader: `varying vec2 vQ; varying vec3 vP;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vQ = vec2(uv.x, 1.0 - uv.y) * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec4 uSea, uTide; uniform float uFlow; uniform sampler2D map; varying vec2 vQ; varying vec3 vP;
      void main() {
        float r = length(vQ), t = uSea.x, me = smoothstep(0.9, 0.99, dot(normalize(vP.xz), uTide.xy)) * uTide.z;
        float a = atan(vQ.y, vQ.x) + (1.0 - r) * (2.6 + 2.0 * me) + t * (0.25 + 1.9 * me);
        vec2 p = vec2(cos(a), sin(a)) * r;
        float n = texture2D(map, p * 0.34 + 0.5).r, k = 1.0 - texture2D(map, p * 0.42 + 0.3).g;
        vec3 c = mix(vec3(0.006, 0.10, 0.15), vec3(0.04, 0.42, 0.50), smoothstep(0.25, 1.0, r) * 0.7 + 0.4 * (n - 0.4));
        c += vec3(0.20, 0.75, 0.72) * pow(k, 5.0) * (0.35 + 1.2 * me);
        c = mix(c, vec3(0.62, 1.0, 0.95) * (0.65 + 0.7 * n), me * (0.30 + 0.60 * smoothstep(0.75, 0.0, r + 0.3 * (n - 0.5))));
        gl_FragColor = vec4(c, smoothstep(1.02, 0.97, r) * (0.80 + 0.15 * me));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  m.name = 'tidegate';
  m.userData.outlineParameters = NO_OUTLINE;
  return m;
}

// takes the level's materials over (level.js calls it when the theme has a sea)
export function seaMaterials(level) {
  const T = level.theme, [x, y, z, r] = T.sea.pearl, s = new THREE.Vector3(...T.sunDir).normalize();
  SEA.uPearl.value.set(x, y, z, r);
  SEA.uSun.value.set(s.x / s.y, s.z / s.y);
  SEA.uMap.value ??= noiseTexture();
  const done = new Set();
  level.scene.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material, n = m.name;
    if (n === 'tidegate') { m.dispose(); o.material = gateMaterial(); o.castShadow = o.receiveShadow = false; o.renderOrder = 1; return; }
    if (!m.isMeshStandardMaterial || /^life_/.test(n) || done.has(m)) return;
    done.add(m);
    if (n === 'weed') { swaying(m); o.castShadow = false; } else if (n === 'rune_tide') runes(m); else if (n === 'glow_moon') pearly(m); else patch(m);
  });
}
export function seaProp(m) { if (m?.isMeshStandardMaterial) patch(m); }

// ---- what lives there ---------------------------------------------------------------------------------------------------

const rng = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;

// a mesh of the level as plain floats in the level's own axes (packed ones are short integers under a node's scale)
function plain(o) {
  o.updateWorldMatrix(true, false);
  const g = o.geometry, n = g.attributes.position.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), U = new Float32Array(n * 2), v = new THREE.Vector3(), M = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(o.matrixWorld).toArray(P, i * 3);
    v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(M).normalize().toArray(N, i * 3);
    const c = g.attributes.color;
    if (c) C.set([c.getX(i), c.getY(i), c.getZ(i)], i * 3);
    U.set([g.attributes.uv.getX(i), 1 - g.attributes.uv.getY(i)], i * 2);
  }
  const out = new THREE.InstancedBufferGeometry();
  out.setIndex(g.index);
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  out.setAttribute('aCol', new THREE.BufferAttribute(C, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  return out;
}

// fish and mantas go round and round (aRing: centre and radius; aGait: where on it, how fast, how far off it, size)
function swimmer(manta) {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { sun: { value: new THREE.Vector3(0, 1, 0) } }]),
    defines: manta ? { MANTA: 1 } : {},
    vertexShader: `attribute vec3 aCol; attribute vec4 aRing, aGait; attribute vec3 aTint; uniform vec4 uSea; varying vec3 vC, vN, vW;
      #include <fog_pars_vertex>
      vec3 at(float t) {
        float a = aGait.x * 6.2832 + aGait.y * t, w = aGait.x * 40.0;
        #ifdef MANTA
          return aRing.xyz + vec3(cos(a) * aRing.w, 0.9 * sin(t * 0.21 + w), sin(a) * aRing.w * 0.62);
        #else
          vec3 c = aRing.xyz + vec3(sin(t * 0.11 + aRing.x), 0.5 * sin(t * 0.17 + aRing.z), cos(t * 0.09 + aRing.y)) * 1.2;
          float r = aRing.w * (0.72 + 0.28 * sin(a * 2.0 + aRing.x)) + aGait.z;
          return c + vec3(cos(a) * r, 0.45 * sin(a * 2.0 + t * 0.3) + aGait.z * 0.55 * sin(w), sin(a) * r * 0.8) + 0.12 * vec3(sin(t * 1.3 + w), sin(t * 1.7 + w * 2.0), cos(t * 1.1 + w));
        #endif
      }
      void main() {
        float t = uSea.x, w = aGait.x * 40.0;
        vec3 p = at(t), d = normalize(at(t + 0.12) - p), q = position, n = normal;
        #ifdef MANTA
          float x = abs(q.x), beat = sin(t * 1.15 + w - x * 1.3);
          q.y += beat * 0.40 * pow(x, 1.7); q.x *= 1.0 - 0.10 * x * abs(beat);
          n = normalize(n - vec3(sign(q.x) * beat * 0.6 * x, 0.0, 0.0));
          q.y += 0.05 * sin(t * 1.15 + w - 2.0) - 0.02 * sin(t * 1.4 + uv.x * 5.0) * max(0.0, uv.x - 0.5) * 3.0;
        #else
          float s = sin(t * (7.0 + 3.0 * fract(w)) + w - uv.x * 3.2) * 0.075 * uv.x * uv.x; q.x += s + 0.02 * s;
        #endif
        q *= aGait.w;
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), d)), up = cross(d, side);
        #ifdef MANTA
          side = normalize(side + up * 0.28 * sign(aGait.y)); up = cross(d, side);             // leaning into the turn
        #endif
        vec3 wp = p + side * q.x + up * q.y + d * q.z;
        vN = normalize(side * n.x + up * n.y + d * n.z); vC = aCol * aTint; vW = wp;
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 sun; varying vec3 vC, vN, vW;
      ${HEAD}
      #include <fog_pars_fragment>
      void main() {
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 l = mix(vec3(0.10, 0.20, 0.23), vec3(0.34, 0.55, 0.60), 0.5 + 0.5 * n.y) + vec3(0.95, 1.10, 1.02) * max(dot(n, sun), 0.0) * seaWeb(vW);
        gl_FragColor = vec4(vC * l, 1.0);
        #include <fog_fragment>
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    fog: true, side: THREE.DoubleSide,
  });
  Object.assign(m.uniforms, SEA);
  m.userData.outlineParameters = NO_OUTLINE;
  return m;
}

function jellyMaterial() {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...SEA },
    vertexShader: `attribute vec3 aCol; attribute vec4 aRing, aGait; attribute vec3 aTint; uniform vec4 uSea; varying vec3 vN, vW, vT; varying float vG;
      void main() {
        float t = uSea.x, ph = aGait.x * 6.2832, w = t * aGait.y + ph, down = uv.y, bell = smoothstep(0.12, 0.0, down);
        vec3 q = position; float beat = sin(w - down * 1.1);
        q.xz *= 1.0 + (0.17 * smoothstep(0.1, 0.5, uv.x) * bell + 0.12 * (1.0 - bell)) * beat;
        q.y += 0.09 * bell * smoothstep(0.5, 0.0, uv.x) * beat + 0.05 * sin(w * 2.0 - down * 4.0) * (1.0 - bell);
        q.xz += vec2(sin(t * 0.8 + down * 2.4 + ph + uv.x * 5.0), cos(t * 0.63 + down * 2.0 + ph)) * 0.085 * down;
        vec3 p = aRing.xyz + vec3(sin(t * 0.07 + ph) * aRing.w, 0.8 * sin(t * 0.13 + ph * 2.0) - 0.10 * cos(w), cos(t * 0.06 + ph * 1.7) * aRing.w);
        vec3 wp = p + q * aGait.w + vec3(0.22, 0.0, 0.10) * q.y * sin(t * 0.21 + ph);
        vN = normal; vW = wp; vT = aTint; vG = aCol.r;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: `uniform vec4 uSea; varying vec3 vN, vW, vT; varying float vG;
      void main() {
        vec3 v = cameraPosition - vW; float far = length(v), f = pow(1.0 - abs(dot(normalize(vN), v / far)), 1.8);
        float k = vG * (0.16 + 0.95 * f) * exp(-far * 0.021) * smoothstep(0.6, 2.5, far);
        gl_FragColor = vec4(mix(vT, vec3(1.0), 0.35 * f * vG) * k * 0.85, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  m.userData.outlineParameters = NO_OUTLINE;
  return m;
}

// shafts of light coming down from the surface: each a strip that turns to the camera about its own axis
function shafts(sun, n = 18) {
  const R = rng(5), P = [], A = [], B = [], idx = [];
  for (let k = 0; k < n; k++) {
    const a = k * 2.39996 + R() * 0.5, r = 4 + 21 * Math.sqrt((k + 0.4) / n), w = 0.7 + 2.0 * R(), c = [Math.cos(a) * r, -0.3, Math.sin(a) * r], s = R();
    const v = P.length / 3;
    for (const h of [0, 1]) for (const q of [-1, 1]) { P.push(...c); A.push(q, h); B.push(w, s); }
    idx.push(v, v + 1, v + 3, v, v + 3, v + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aQ', new THREE.Float32BufferAttribute(A, 2));
  g.setAttribute('aW', new THREE.Float32BufferAttribute(B, 2));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { ...SEA, sun: { value: sun } },
    vertexShader: `attribute vec2 aQ, aW; uniform vec3 sun; uniform vec4 uSea; varying vec2 vQ; varying float vS, vNear;
      void main() {
        vec3 b = position + vec3(sin(uSea.x * 0.05 + aW.y * 9.0), 0.0, cos(uSea.x * 0.043 + aW.y * 7.0)) * 1.4, p = b + sun * aQ.y * 21.0;
        vec3 side = normalize(cross(sun, cameraPosition - p));
        p += side * aQ.x * aW.x * (0.75 + 0.65 * aQ.y);
        vQ = aQ; vS = aW.y; vNear = smoothstep(2.0, 8.0, length((cameraPosition - b).xz)) * smoothstep(0.94, 0.62, abs(dot(normalize(cameraPosition - p), sun)));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform vec4 uSea; uniform sampler2D uMap; varying vec2 vQ; varying float vS, vNear;
      void main() {
        float t = uSea.x, n = texture2D(uMap, vec2(vQ.x * 0.21 + vS * 5.0 + t * 0.006, t * 0.013 + vS)).r;
        float k = pow(1.0 - vQ.x * vQ.x, 1.5) * smoothstep(0.0, 0.16, vQ.y) * (0.35 + 0.65 * vQ.y) * smoothstep(1.0, 0.62, vQ.y) * smoothstep(0.34, 0.72, n + 0.12 * sin(t * 0.33 + vS * 40.0));
        gl_FragColor = vec4(vec3(0.42, 0.88, 0.80) * k * 0.20 * vNear * uSea.y * uSea.y, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  m.userData.outlineParameters = NO_OUTLINE;
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 4;
  return mesh;
}

function halo([x, y, z, r]) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...SEA },
    vertexShader: `varying vec2 vQ; void main() { vQ = uv * 2.0 - 1.0; vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); c.xy += position.xy; c.z += 1.2; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform vec4 uSea; varying vec2 vQ;
      void main() { float r = length(vQ), k = exp(-3.6 * r) * smoothstep(1.0, 0.5, r) * smoothstep(0.10, 0.20, r); gl_FragColor = vec4(vec3(1.0, 0.84, 0.76) * k * 0.17 * uSea.z, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  m.userData.outlineParameters = NO_OUTLINE;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(r * 11, r * 11), m);
  o.position.set(x, y, z);
  o.renderOrder = 4;
  return o;
}

// strings of bubbles from cracks in the sea bed
const SPRINGS = [[2.9, -19.6], [-3.0, -20.2], [-18.4, -3.2], [-21.6, 5.4], [17.6, -1.0], [18.6, 5.2], [4.4, 13.0], [-8.4, 17.0], [11.6, -8.2], [-12.4, 8.6], [8.6, 20.5]];
function bubbles(level, each = 22) {
  const R = rng(9), P = [], A = [];
  for (const [x, z] of SPRINGS) for (let i = 0; i < each; i++) { P.push(x, level.groundAt(x, z, 9, 0, 0), z); A.push((i + R() * 0.7) / each, R(), 0.5 + R(), Math.floor(R() * 3)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('aB', new THREE.Float32BufferAttribute(A, 4));
  const m = new THREE.ShaderMaterial({
    uniforms: { ...SEA, scale: { value: 600 } },
    vertexShader: `attribute vec4 aB; uniform vec4 uSea; uniform float scale; varying float vK;
      void main() {
        float t = fract(aB.x + uSea.x * 0.085), h = t * 9.5, w = aB.y * 6.2832;             // (they rise in bursts: some of the string is always missing)
        float on = step(0.25, fract(sin(floor(aB.x + uSea.x * 0.085) * 12.9898 + position.x * 7.1 + aB.w) * 43758.5));
        vec3 p = position + vec3(sin(h * 1.6 + w) * (0.05 + 0.035 * h), h, cos(h * 1.3 + w * 2.0) * (0.05 + 0.035 * h));
        vK = on * smoothstep(0.0, 0.03, t) * smoothstep(1.0, 0.85, t);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(60.0, (0.035 + 0.05 * aB.z * aB.z) * (0.7 + 0.6 * t) * scale / -mv.z);
      }`,
    fragmentShader: `varying float vK;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q);
        float a = smoothstep(1.0, 0.88, r) * (0.10 + 0.75 * smoothstep(0.55, 0.92, r)) + smoothstep(0.30, 0.10, length(q - vec2(-0.35, -0.40))) * 0.9;
        gl_FragColor = vec4(vec3(0.70, 0.96, 0.96) * a * vK * 0.65, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  m.userData.outlineParameters = NO_OUTLINE;
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = 3;
  o.onBeforeRender = (r, s, cam) => { m.uniforms.scale.value = r.domElement.height * 0.5 * cam.projectionMatrix.elements[5]; };
  return o;
}

const SHOALS = [   // centre, radius, how many, speed, size, tint
  [[-20, 4.6, 0], 3.4, 34, 0.42, 0.95, '#ffffff'], [[19.5, 6.4, 1.5], 3.2, 30, -0.46, 0.85, '#8fd0ff'], [[2, 8.2, -20], 6.5, 46, 0.24, 1.0, '#ffe2a0'],
  [[0, 6.6, 0], 13.5, 40, -0.13, 1.1, '#a8f0e4'], [[4, 4.8, 21], 4.0, 24, 0.36, 0.8, '#ffb8d0'],
];
const JELLIES = [[-13, 7.5, -13, 2.2, '#7fd8ff'], [13.5, 8.2, 12, 1.8, '#ff9ae0'], [-24, 9, 9, 2.8, '#b49aff'], [24, 9.5, -12, 2.6, '#7fffe0'], [-9, 9.5, 21, 2.0, '#ff9ae0'], [9, 10.5, -27, 3.0, '#7fd8ff'], [-15, 5.8, 3.5, 1.1, '#ffb27a'], [27, 12, 8, 3.4, '#b49aff'], [-27, 12, -9, 3.2, '#7fffe0'], [0, 12, 28, 3.0, '#7fd8ff']];

export class SeaLife {
  constructor(scene, level) {
    this.scene = scene;
    this.group = new THREE.Group();
    const made = {}, sun = new THREE.Vector3(...level.theme.sunDir).normalize();
    level.scene.traverse((o) => { if (o.isMesh && /^life_/.test(o.material.name)) made[o.material.name] = o; });
    const R = rng(31), col = new THREE.Color();
    const school = (name, mat, rows) => {
      const src = made[name];
      if (!src) return;
      const g = plain(src), ring = [], gait = [], tint = [];
      for (const r of rows) { ring.push(...r.ring); gait.push(...r.gait); tint.push(...col.set(r.tint).toArray()); }
      g.setAttribute('aRing', new THREE.InstancedBufferAttribute(new Float32Array(ring), 4));
      g.setAttribute('aGait', new THREE.InstancedBufferAttribute(new Float32Array(gait), 4));
      g.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(tint), 3));
      g.instanceCount = rows.length;
      if (mat.uniforms.sun) mat.uniforms.sun.value.copy(sun);
      const m = new THREE.Mesh(g, mat);
      m.frustumCulled = false;
      this.group.add(m);
      src.removeFromParent();
      src.geometry.dispose();
      return m;
    };
    school('life_fish', swimmer(false), SHOALS.flatMap(([c, r, n, v, size, tint]) => Array.from({ length: n }, () => {
      const a = R();
      return { ring: [...c, r], gait: [(r > 10 ? 0.30 * a : a), v * (0.94 + 0.12 * R()), (R() - 0.5) * Math.min(2.2, r * 0.6), size * (0.75 + 0.5 * R())], tint };
    })));
    school('life_manta', swimmer(true), [
      { ring: [0, 11.5, -2, 23], gait: [0.1, 0.085, 0, 2.9], tint: '#ffffff' }, { ring: [3, 13.5, 1, 26], gait: [0.22, 0.080, 0, 2.2], tint: '#ffffff' }, { ring: [-6, 17, -8, 40], gait: [0.62, -0.06, 0, 4.6], tint: '#c8dce8' }]);
    const j = school('life_jelly', jellyMaterial(), JELLIES.map(([x, y, z, s, tint]) => ({ ring: [x, y, z, 1.6], gait: [R(), 1.1 + 0.5 * R(), 0, s], tint })));
    if (j) j.renderOrder = 3;
    this.group.add(shafts(sun), halo(level.theme.sea.pearl), bubbles(level));
    scene.add(this.group);
    SEA.uSea.value.set(0, 1, 1, 1);
  }

  update(dt, time, ink = 0) {                                // ink: how black the water is just now (tentacles.js: Dusk)
    const u = SEA.uSea.value;
    u.x = time % 7200;
    u.y = 1 - 0.85 * ink;
    u.z = (1 + 0.10 * Math.sin(time * 0.9) + 0.05 * Math.sin(time * 2.3)) * (1 - 0.72 * ink);
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => { if (o.isMesh || o.isPoints) { o.geometry.dispose(); o.material.dispose(); } });
    SEA.uSea.value.w = 0;
    SEA.uTide.value.z = SEA.uFlow.value = 0;
  }
}
