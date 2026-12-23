// The photo studio: one light rig for the lab page and for the headless pictures, so what an agent checks is what people see.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { extent } from './sheet.js';
import { partOf } from './model.js';

/** Backdrops. Pick the one the material needs: bright for dark objects, dark for glass, metal and glowing parts. */
export const BACKDROPS = {
  paper: { in: '#f1eee7', out: '#d3cec3', env: 0.72, key: 2.2, shadow: 0.3 },
  flat: { in: '#f4f3ee', out: '#f4f3ee', env: 0.72, key: 2.2, shadow: 0 }, // the paper of the sheets, for drawing-against-model pictures
  slate: { in: '#8a949c', out: '#4a545d', env: 0.72, key: 2.6, shadow: 0.42 },
  night: { in: '#363d45', out: '#0f1317', env: 0.62, key: 2.6, shadow: 0.6 },
};
function vignette({ in: a, out: b }) { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = g.createRadialGradient(128, 150, 10, 128, 140, 190); r.addColorStop(0, a); r.addColorStop(1, b); g.fillStyle = r; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// Softboxes for reflections: a big one overhead, a tall one either side, a dim room.
function studioEnv() {
  const s = new THREE.Scene(), add = (w, h, color, k, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); s.add(m); };
  const room = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p; void main(){float y=normalize(p).y; gl_FragColor=vec4(mix(vec3(.16,.155,.15),mix(vec3(.42,.44,.47),vec3(.62,.66,.72),clamp(y,0.,1.)),smoothstep(-.35,.15,y)),1.);}' }));
  s.add(room);
  add(9, 9, '#fff6ea', 9, [2, 11, 3]); add(4, 10, '#eaf2ff', 7, [-11, 4, 3]); add(3, 9, '#fff1df', 6, [11, 3, 5]); add(12, 2, '#ffffff', 3.5, [0, 3, -13]);
  return s;
}

// transparent things take no part in the ambient occlusion, and neither does the backdrop (three would draw it as a plane in the scene)
const AO = class extends GTAOPass {
  restoreVisibility() { super.restoreVisibility(); this.scene.background = this._backdrop; }
  overrideVisibility() { super.overrideVisibility(); this._backdrop = this.scene.background; this.scene.background = null; this.scene.traverse((o) => { if (o.isMesh && !o.userData.floor && (o.material.transparent || o.material.transmission > 0)) { if (!this._visibilityCache.has(o)) this._visibilityCache.set(o, o.visible); o.visible = false; } }); }
};

export function createStage(canvas, { backdrop = 'slate', ao = true, controls = true, pixelRatio = Math.min(2, globalThis.devicePixelRatio || 1) } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(pixelRatio); renderer.shadowMap.enabled = true; renderer.localClippingEnabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(studioEnv(), 0.015).texture;
  const key = new THREE.DirectionalLight('#fff3e2', 2.5); key.position.set(2.6, 4.6, 3.4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 0.5, far: 14 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.006; key.shadow.radius = 5;
  const rim = new THREE.DirectionalLight('#cfe0ff', 0.9); rim.position.set(-3, 2.5, -4); scene.add(key, key.target, rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.ShadowMaterial({ opacity: 0.4 })); floor.userData.floor = true; floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  // the model is scaled so that its largest side is 2, and stands on the floor
  const holder = new THREE.Group(); scene.add(holder);
  const persp = new THREE.PerspectiveCamera(30, 1, 0.02, 60), ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -20, 40); let camera = persp, model = null, scale = 1, center = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(2, 2, 2), W = 1, H = 1;
  const orbit = controls ? new OrbitControls(persp, canvas) : null; if (orbit) { orbit.enableDamping = true; orbit.dampingFactor = 0.08; orbit.maxPolarAngle = Math.PI * 0.94; orbit.minDistance = 0.4; orbit.maxDistance = 14; }
  let caps = [], cut = false, twins = null;
  let composer = null, aoPass = null; const buildComposer = () => { composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })); composer.addPass(new RenderPass(scene, persp)); aoPass = new AO(scene, persp, 1, 1); aoPass.updateGtaoMaterial({ radius: 0.16, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 12 }); aoPass.updatePdMaterial({ radius: 6, rings: 2, samples: 12 }); aoPass.blendIntensity = 0.85; composer.addPass(aoPass); composer.addPass(new OutputPass()); composer.setPixelRatio(pixelRatio); composer.setSize(W, H); };
  const st = {
    THREE, renderer, scene, floor, holder, orbit, persp, ortho, key,
    get model() { return model; }, get scale() { return scale; }, ao,
    backdrop(name) { const b = BACKDROPS[name] ?? BACKDROPS.slate; scene.background?.dispose?.(); scene.background = vignette(b); floor.material.opacity = b.shadow; scene.environmentIntensity = b.env; key.intensity = b.key; return st; },
    resize(w, h) { W = w; H = h; renderer.setSize(w, h, false); persp.aspect = w / h; persp.updateProjectionMatrix(); composer?.setSize(w, h); return st; },
    /** Swaps the model on the stand (a finished Model). */
    show(m) {
      st.section(null); if (model) { holder.remove(model.root); st.dispose(model); } model = m; scale = 1; holder.scale.setScalar(1); holder.position.set(0, 0, 0); if (!m) return st;
      const b = m.bounds, s = b.getSize(new THREE.Vector3()); scale = 2 / Math.max(s.x, s.y, s.z); holder.scale.setScalar(scale); const c = b.getCenter(new THREE.Vector3()); holder.position.set(-c.x * scale, -b.min.y * scale + (m.sheet.lift ?? 0) * scale, -c.z * scale); holder.add(m.root); size = s.multiplyScalar(scale); center = new THREE.Vector3(0, size.y / 2, 0); return st;
    },
    dispose(m) { m.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); const mt = o.userData.mat ?? o.material; for (const v of Object.values(mt)) if (v?.isTexture) v.dispose(); mt.dispose(); } }); },
    /**
     * Section view: hides everything on the + side of a plane and fills the cut faces with flat colour. { axis: 'x' | 'y' | 'z', at: units, flip } or null.
     * Closed solids look solid; parts registered with whole: true are left uncut. Call it after model.step(), which resets materials.
     */
    section(o) {
      for (const [c, m, old] of caps) { if (c) c.removeFromParent(); if (m) m.material = old; } caps = []; twins = null; cut = !!o; if (!o || !model) return st;
      const i = 'xyz'.indexOf(o.axis ?? 'x'), n = new THREE.Vector3().setComponent(i, o.flip ? 1 : -1), plane = new THREE.Plane(n, (o.flip ? -1 : 1) * ((o.at ?? 0) * scale + holder.position.getComponent(i))), front = new Map(), back = new Map(), list = [];
      for (const p of model.parts) if (!p.whole && p.outer.visible) p.outer.traverse((q) => { if (q.isMesh && !q.userData.cap) list.push(q); });
      for (const q of list) {
        const m = q.material; if (!front.has(m)) { const f = m.clone(); f.clippingPlanes = [plane]; f.clipShadows = true; front.set(m, f); const c = new THREE.Color(q.userData.cut ?? (m.map || m.vertexColors ? '#b9a58c' : m.color)); if (c.getHSL({}).l < 0.16) c.lerp(new THREE.Color('#ffffff'), 0.16); back.set(m, new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide, clippingPlanes: [plane] })); }
        if (!m.transparent && m.side !== THREE.DoubleSide) { const g = q.geometry, k = q.isInstancedMesh ? new THREE.InstancedMesh(g, back.get(m), q.count) : q.isSkinnedMesh ? new THREE.SkinnedMesh(g, back.get(m)) : new THREE.Mesh(g, back.get(m)); if (q.isInstancedMesh) k.instanceMatrix = q.instanceMatrix; if (q.isSkinnedMesh) k.bind(q.skeleton, q.bindMatrix); k.userData.cap = true; k.frustumCulled = false; q.add(k); /* a child, so it follows the piece in a motion */ caps.push([k, q, m]); } else caps.push([null, q, m]);
        q.material = front.get(m);
      } twins = front; return st;
    },
    /** Free camera. az: degrees from the front towards the object's left (+x), el: height angle, zoom: 1 = whole model, at: [x, y, z] in units. */
    look({ az = 35, el = 18, zoom = 1, at = null, fov = 30 } = {}) {
      camera = persp; persp.fov = fov; const R = Math.max(size.length() / 2, 0.6) * 0.93, t = at ? new THREE.Vector3(...at).multiplyScalar(scale).add(holder.position) : center.clone(), half = Math.min(1, W / H), d = R / Math.sin(Math.atan(Math.tan(fov * Math.PI / 360) * half)) / zoom, a = az * Math.PI / 180, e = el * Math.PI / 180;
      persp.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(d).add(t); persp.near = Math.max(0.01, d / 200); persp.far = d + 40; persp.up.set(0, 1, 0); persp.lookAt(t); persp.updateProjectionMatrix(); if (orbit) { orbit.enabled = true; orbit.target.copy(t); orbit.update(); } return st;
    },
    /** Straight-on camera matching a view of the sheet, exactly as renderView(sheet, view, { pad }) frames it. */
    align(view, pad = 0.06) {
      camera = ortho; const sh = model.sheet, [h0, h1, v0, v1] = extent(sh, view), p = Math.max(h1 - h0, v1 - v0) * pad, along = sh.topAlong === 'z';
      const dir = { front: [0, 0, 1], back: [0, 0, -1], side: [-1, 0, 0], top: [0, 1, 0] }[view], up = view === 'top' ? (along ? [1, 0, 0] : [0, 0, -1]) : [0, 1, 0];
      const right = new THREE.Vector3(...up).cross(new THREE.Vector3(...dir)), mid = right.clone().multiplyScalar((h0 + h1) / 2).addScaledVector(new THREE.Vector3(...up), (v0 + v1) / 2).multiplyScalar(scale).add(holder.position), w = (h1 - h0 + 2 * p) * scale, h = (v1 - v0 + 2 * p) * scale;
      ortho.up.set(...up); ortho.position.copy(mid).addScaledVector(new THREE.Vector3(...dir), 12); ortho.lookAt(mid); let hw = w / 2, hh = h / 2; if (hw / hh < W / H) hw = hh * W / H; else hh = hw * H / W; Object.assign(ortho, { left: -hw, right: hw, top: hh, bottom: -hh }); ortho.updateProjectionMatrix(); if (orbit) orbit.enabled = false; return { width: w / (2 * hw), height: h / (2 * hh) };
    },
    render() {
      if (twins) for (const [m, f] of twins) if (m.emissive) f.emissiveIntensity = m.emissiveIntensity;
      if (orbit && camera === persp) orbit.update(); const flat = camera === ortho; floor.visible = !flat && camera.position.y > 0.01;
      if (st.ao && !flat && !cut) { if (!composer) buildComposer(); composer.render(); } else renderer.render(scene, camera); return st;
    },
    /** Part name under a point given in 0..1 of the canvas. */
    pick(x, y) { const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), camera); const h = model && r.intersectObject(holder, true).find((q) => { let o = q.object; if (o.material.clippingPlanes?.some((p) => p.distanceToPoint(q.point) < 0)) return false; while (o) { if (!o.visible) return false; o = o.parent; } return true; }); return h ? partOf(h.object) : null; },
  };
  return st.backdrop(backdrop);
}
