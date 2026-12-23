// Tufts of dry grass over the level's meadows (level.json "grass"), one instanced draw call. They lean in the
// wind and bend away from whoever walks through them. Where they grow follows the same rule that tints the
// ground there (meadow() in blender/build_level.py).
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';

const step = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function meadow(x, y) {   // (y: Blender's, = -z)
  const g = 0.5 + 0.5 * Math.sin(x * 0.31 + 2) * Math.sin(y * 0.27 - 1), r = Math.hypot(x, y);
  return step(g, 0.35, 0.8) * step(r, 11.5, 17) * (1 - step(r, 25, 29)) * step(Math.min(Math.abs(x), Math.abs(y)), 1.6, 2.8);
}
// a level with a map of its own (grass.map: 100 x 100 digits over the arena, row by row along z)
function mapped(map) {
  const n = Math.round(Math.sqrt(map.length));
  return (x, y) => { const i = Math.floor((x / 50 + 0.5) * n), j = Math.floor((-y / 50 + 0.5) * n); return i < 0 || j < 0 || i >= n || j >= n ? 0 : +map[j * n + i] / 9; };
}
function rng(s) { return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0) >>> 0) / 4294967296; }

// a tuft: curved blades fanned round the middle, each two quads and a point
function tuft(R, blades = 6) {
  const pos = [], tip = [], idx = [];
  for (let k = 0; k < blades; k++) {
    const a = (k / blades) * Math.PI * 2 + R() * 0.7, out = 0.02 + R() * 0.10, lean = 0.18 + R() * 0.42, h = 0.6 + R() * 0.4, w = 0.016 + R() * 0.010;
    const c = Math.cos(a), s = Math.sin(a), n = pos.length / 3;
    for (const [t, ww] of [[0, 1], [0.45, 0.8], [0.8, 0.45], [1, 0]]) {
      const d = out + lean * t * t * h, y = h * t * (1 - 0.18 * t * lean);
      for (const q of ww ? [-1, 1] : [0]) { pos.push(c * d - s * w * ww * q, y, s * d + c * w * ww * q); tip.push(t); }
    }
    idx.push(n, n + 1, n + 3, n, n + 3, n + 2, n + 2, n + 3, n + 5, n + 2, n + 5, n + 4, n + 4, n + 5, n + 6);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));   // lit like the ground it stands on
  g.setIndex(idx);
  return g;
}

export class Grass {
  constructor(level, count) {
    const G = level.grass, R = rng(77), n = Math.round(count * G.n), grown = G.map ? mapped(G.map) : meadow;
    this.u = { uTime: { value: 0 }, uFoot: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -99, 0, 0)) },
      uBase: { value: new THREE.Color(G.base) }, uTip: { value: new THREE.Color(G.tip) } };
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    m.userData.outlineParameters = NO_OUTLINE;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute float aTip; uniform float uTime; uniform vec4 uFoot[4]; varying float vTip; varying float vTone;`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <project_vertex>', `
          vec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
          vec2 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
          float gust = 0.55 + 0.45 * sin(uTime * 0.7 + root.x * 0.16 - root.y * 0.11);
          vec2 lean = vec2(0.8, -0.35) * (0.10 + 0.10 * sin(uTime * 2.6 + root.x * 1.3 + root.y * 0.9)) * gust;
          for (int i = 0; i < 4; i++) {
            vec2 d = root - uFoot[i].xz; float l = length(d);
            lean += d / max(l, 0.05) * 0.45 * smoothstep(uFoot[i].w, 0.0, l) * step(abs(wp.y - uFoot[i].y), 1.0);
          }
          float bend = aTip * aTip; wp.xz += lean * bend; wp.y -= dot(lean, lean) * 0.5 * bend;
          vTip = aTip; vTone = fract(sin(dot(root, vec2(12.9, 78.2))) * 43758.5);
          vec4 mvPosition = viewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 uBase, uTip; varying float vTip; varying float vTone;`)
        .replace('#include <color_fragment>', 'diffuseColor.rgb = mix(uBase * 0.55, uTip, vTip) * (0.78 + 0.40 * vTone);')
        .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    const mesh = (this.mesh = new THREE.InstancedMesh(tuft(R), m, n));
    mesh.name = 'grass';
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), S = new THREE.Vector3();
    let k = 0;
    for (let tries = 0; tries < n * 40 && k < n; tries++) {
      // clumps: a few tufts round each spot, most where the meadow is thick, the odd one elsewhere
      const a = R() * Math.PI * 2, r = 9 + 19 * Math.sqrt(R()), cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      const thick = grown(cx, -cz);
      if (R() > thick * 0.95 + (G.map ? 0 : 0.035)) continue;
      for (let j = 0; j < (thick > 0.3 ? 5 : 2) && k < n; j++) {
        const x = cx + (R() - 0.5) * 1.3, z = cz + (R() - 0.5) * 1.3, y = level.terrain(x, z);
        if (G.map ? !grown(x, -z) : Math.min(Math.abs(x), Math.abs(z)) < 1.75 && Math.hypot(x, z) < 26) continue;    // (the paths)
        if (level.groundAt(x, z, 10, 0, 0) - y > 0.03 || level.solidAt(x, y + 0.2, z, 0.12)) continue;
        const h = G.h * (0.6 + 0.75 * R()) * (0.65 + 0.45 * thick);
        mesh.setMatrixAt(k++, M.compose(p.set(x, y - 0.02, z), Q.setFromAxisAngle(up, R() * 6.28), S.set(h * 1.25, h, h * 1.25)));
      }
    }
    mesh.count = k;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.frustumCulled = false;
  }

  // walkers: whoever stands or runs on the ground, the nearest four bend it
  update(dt, walkers, eye) {
    this.u.uTime.value = (this.u.uTime.value + dt) % 3600;
    const near = walkers.map((w) => [w, (w.pos.x - eye.x) ** 2 + (w.pos.z - eye.z) ** 2]).sort((a, b) => a[1] - b[1]);
    this.u.uFoot.value.forEach((v, i) => { const w = near[i]?.[0]; if (w) v.set(w.pos.x, w.pos.y, w.pos.z, 0.45 + w.a.radius); else v.y = -99; });
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
