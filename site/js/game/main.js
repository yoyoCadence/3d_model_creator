// 餘燼遺跡 Ember Ruins — third-person game prototype on the comparison page's characters and the
// blender/build_level.py level. Rendering, sky, input and the frame loop live here.
import * as THREE from 'three';
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RANGED, NO_OUTLINE } from '../viewer.js';
import { Level } from './level.js';
import { Actor } from './actor.js';
import { Player } from './player.js';
import { FollowCam } from './camera.js';
import { Fx } from './fx.js';

export const ROSTER = [
  { id: 'anvil', name: '鐵砧・布蘭', role: '重裝先鋒', group: '奇幻', url: 'assets/models/blender/anvil.glb', shading: 'pbr' },
  { id: 'verdant', name: '翠羽・萊拉', role: '秘法遊俠', group: '奇幻', url: 'assets/models/blender/verdant.glb', shading: 'pbr' },
  { id: 'sora', name: '蒼嵐・ソラ', role: '風之弓手', group: '動漫', url: 'assets/models/anime-blender/sora.glb', shading: 'toon' },
  { id: 'kai', name: '緋槍・カイ', role: '炎之槍士', group: '動漫', url: 'assets/models/anime-blender/kai.glb', shading: 'toon' },
  { id: 'pudding', name: '布丁', role: '甜點魔法少女', group: 'Q版', url: 'assets/models/chibi/pudding.glb', shading: 'pbr' },
  { id: 'cocoa', name: '可可', role: '巧克力小騎士', group: 'Q版', url: 'assets/models/chibi/cocoa.glb', shading: 'pbr' },
  { id: 'ironhawk', name: '鐵鷹 MK-II', role: '重裝機甲', group: '機甲', url: 'assets/models/mecha/ironhawk.glb', shading: 'pbr' },
  { id: 'nightowl', name: '夜梟 RX-9', role: '隱形狙擊機', group: '機甲', url: 'assets/models/mecha/nightowl.glb', shading: 'pbr' },
  { id: 'cuberanger', name: '方塊遊俠', role: '探險家', group: '體素', url: 'assets/models/voxel/cuberanger.glb', shading: 'pbr' },
  { id: 'witch', name: '方塊魔女', role: '藥水魔女', group: '體素', url: 'assets/models/voxel/witch.glb', shading: 'pbr' },
  { id: 'mobai', name: '墨白', role: '水墨劍客', group: '水墨', url: 'assets/models/ink/mobai.glb', shading: 'ink' },
  { id: 'qinglian', name: '青蓮', role: '撐傘俠女', group: '水墨', url: 'assets/models/ink/qinglian.glb', shading: 'ink' },
];

// late-afternoon haze over the ruins: the fog takes the horizon colour so the far rim melts into the sky
const SKY = { zenith: '#4c6aa3', horizon: '#efbf8e', ground: '#8a6a52', sun: '#fff0d2' };
const SUN_DIR = new THREE.Vector3(-0.5, 0.55, 0.48).normalize();  // low sun from the south-west: lights the player's front on the opening view north

function skyDome() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      zenith: { value: new THREE.Color(SKY.zenith) }, horizon: { value: new THREE.Color(SKY.horizon) },
      ground: { value: new THREE.Color(SKY.ground) }, sun: { value: new THREE.Color(SKY.sun) }, sunDir: { value: SUN_DIR },
    },
    vertexShader: `varying vec3 vDir;
      void main() { vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 zenith, horizon, ground, sun, sunDir; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = h > 0.0 ? mix(horizon, zenith, pow(h, 0.55)) : mix(horizon, ground, pow(min(1.0, -h * 3.0), 0.7));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        c += sun * (pow(s, 900.0) * 3.0 + pow(s, 12.0) * 0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  mat.userData.outlineParameters = NO_OUTLINE;
  const m = new THREE.Mesh(new THREE.SphereGeometry(150, 32, 16), mat);
  m.frustumCulled = false;
  m.renderOrder = -1;
  return m;
}

// ------------------------------------------------------------------------------------------------
// input: keyboard + mouse (pointer lock where allowed, drag otherwise); edges are consumed per frame
// ------------------------------------------------------------------------------------------------
class Input {
  constructor(canvas, cam) {
    this.keys = new Set();
    this.edge = new Set();
    this.walkToggle = false;
    this.cam = cam;
    this.canvas = canvas;
    const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left',
      KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'sprint', ShiftRight: 'sprint', Space: 'jump', KeyJ: 'attack',
      KeyK: 'jump', KeyE: 'wave', KeyC: 'walk' };
    addEventListener('keydown', (e) => {
      const k = KEYMAP[e.code];
      if (!k || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) {
        this.edge.add(k);
        if (k === 'walk') this.walkToggle = !this.walkToggle;
      }
      this.keys.add(k);
    });
    addEventListener('keyup', (e) => { const k = KEYMAP[e.code]; if (k) this.keys.delete(k); });
    addEventListener('blur', () => this.keys.clear());
    // mouse: locked -> move = look, click = attack; unlocked -> drag = look, a click without drag = attack
    this.locked = false;
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
    // touch: a floating stick on the left 45% of the screen; look-drag elsewhere (two fingers pinch-zoom);
    // HUD buttons call press() / hold()
    this.stick = null;
    this.stickEl = document.getElementById('stick');
    const looks = new Map();
    const gap = () => { const [a, b] = [...looks.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    canvas.addEventListener('pointerdown', (e) => {
      if (this.locked) {
        if (e.button === 0) this.edge.add('attack');
        return;
      }
      canvas.setPointerCapture(e.pointerId);
      if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.45 && !this.stick) {
        this.stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
        this._drawStick();
        return;
      }
      looks.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), far: false });
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.locked) return this.cam.rotate(e.movementX, e.movementY);
      if (this.stick?.id === e.pointerId) {
        const R = 56, dx = e.clientX - this.stick.ox, dy = e.clientY - this.stick.oy, l = Math.hypot(dx, dy);
        const k = l > R ? R / l : 1;
        this.stick.x = (dx * k) / R;
        this.stick.y = (-dy * k) / R;
        return this._drawStick();
      }
      const L = looks.get(e.pointerId);
      if (!L) return;
      if (looks.size >= 2) {
        const d0 = gap();
        L.x = e.clientX;
        L.y = e.clientY;
        const d1 = gap();
        if (d0 > 1 && d1 > 1) this.cam.zoom(d0 / d1);
        L.far = true;
        return;
      }
      this.cam.rotate(e.clientX - L.x, e.clientY - L.y);
      L.x = e.clientX;
      L.y = e.clientY;
      if (Math.hypot(e.clientX - L.sx, e.clientY - L.sy) > 8) L.far = true;
    });
    const up = (e) => {
      if (this.stick?.id === e.pointerId) {
        this.stick = null;
        return this._drawStick();
      }
      const L = looks.get(e.pointerId);
      if (!L) return;
      if (!L.far && performance.now() - L.t < 350 && e.pointerType === 'mouse' && e.button === 0) this.edge.add('attack');
      looks.delete(e.pointerId);
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', (e) => {
      if (this.stick?.id === e.pointerId) { this.stick = null; this._drawStick(); }
      looks.delete(e.pointerId);
    });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.cam.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  _drawStick() {
    const el = this.stickEl, S = this.stick;
    if (!el) return;
    el.hidden = !S;
    if (!S) return;
    el.style.transform = `translate(${S.ox}px, ${S.oy}px)`;
    el.firstElementChild.style.transform = `translate(${S.x * 56}px, ${-S.y * 56}px)`;
  }

  // HUD buttons (touch): one-shot actions, or held ones (sprint) while the finger stays down
  press(name) { this.edge.add(name); }
  hold(name, on) { if (on) this.keys.add(name); else this.keys.delete(name); }

  lock() {
    if (matchMedia('(pointer: fine)').matches && this.canvas.requestPointerLock) {
      try {
        const p = this.canvas.requestPointerLock();
        p?.catch?.(() => {});
      } catch { /* not allowed in this frame: drag to look instead */ }
    }
  }

  // one frame of intent; scripted tests can pass their own
  read() {
    const k = this.keys, e = this.edge;
    let x = (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0), y = (k.has('up') ? 1 : 0) - (k.has('down') ? 1 : 0);
    if (this.stick) {  // analog: a small push walks, a full push runs
      x = this.stick.x;
      y = this.stick.y;
    }
    const s = {
      x, y,
      sprint: k.has('sprint'), walk: this.walkToggle,
      jump: e.has('jump'), attack: e.has('attack'), wave: e.has('wave'),
    };
    e.clear();
    return s;
  }
}

// ------------------------------------------------------------------------------------------------
export class Game {
  constructor(canvas, hud) {
    this.canvas = canvas;
    this.hud = hud;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true }));
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = (this.scene = new THREE.Scene());
    scene.fog = new THREE.Fog(SKY.horizon, 26, 95);
    scene.add((this.sky = skyDome()));
    const pmrem = new THREE.PMREMGenerator(r);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.35;
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);

    const sun = (this.sun = new THREE.DirectionalLight('#ffd9a8', 3.0));
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 90 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    scene.add(new THREE.HemisphereLight('#bcd0ff', '#6a4a32', 0.75));
    // the four arena braziers (blender/build_arena.py: radius 6.2 at 45 deg + k * 90 deg)
    this.flicker = [];
    for (let k = 0; k < 4; k++) {
      const a = (Math.PI / 2) * k + Math.PI / 4;
      const L = new THREE.PointLight('#ff8a3d', 6, 9, 1.6);
      L.position.set(6.2 * Math.cos(a), 1.55, -6.2 * Math.sin(a));
      scene.add(L);
      this.flicker.push({ L, base: 6, seed: k * 3.1 });
    }
    this.fx = new Fx(scene);
    this.time = 0;
    this.clock = new THREE.Clock();
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // portrait phones: widen the horizontal view a little
    this.camera.fov = w < h ? 68 : 55;
    this.camera.updateProjectionMatrix();
  }

  async init(progress) {
    this.level = await Level.load('assets/level/level', (n) => progress('level', n));
    this.scene.add(this.level.scene);
    this.cam = new FollowCam(this.camera, this.level);
    this.input = new Input(this.canvas, this.cam);
  }

  async setCharacter(id, progress, keep = null) {
    const spec = ROSTER.find((c) => c.id === id) || ROSTER[0];
    const actor = await Actor.load(spec, (n) => progress('char', n));
    const prev = this.player;
    if (prev) prev.a.dispose();
    this.spec = spec;
    this.scene.add(actor.root);
    const p = (this.player = new Player(actor, this.level));
    p.onHit = (pl, clip) => this._onHit(pl, clip);
    const at = keep || prev?.pos || new THREE.Vector3(...this.level.spawns.player);
    p.spawn(at.x, at.y, at.z, keep?.yaw ?? prev?.yaw ?? Math.PI);
    this.cam.frame(actor.height);
    if (!prev && !keep) this.cam.snap(p);
    // toon / ink characters get the comparison page's outline pass (the level has none)
    this.outline = spec.shading === 'pbr' ? null : new OutlineEffect(this.renderer, spec.shading === 'ink'
      ? { defaultThickness: 0.0065, defaultColor: [0.05, 0.05, 0.06] }
      : { defaultThickness: 0.0035, defaultColor: [0.12, 0.08, 0.1] });
    return spec;
  }

  // signature move lands: melee = sparks at the weapon hand; ranged = a bolt / arrow / orb flies forward
  _onHit(pl, clip) {
    const A = pl.a, fwd = A.forward();
    const ranged = RANGED[clip.name];
    const hand = A.bonePos('handR', 0.6);
    if (ranged) {
      const from = hand.clone().addScaledVector(fwd, 0.2);
      from.y = Math.max(from.y, A.root.position.y + A.height * 0.45);
      this.fx.shoot(from, fwd, ranged, 22, (p) => (this.level.solidAt(p.x, p.y, p.z, 0) ? 'wall' : null));
    } else {
      const at = A.root.position.clone().addScaledVector(fwd, A.radius + A.height * 0.32);
      at.y = hand.y;
      this.fx.sparks(at, '#ffd27a', 26, 0.7);
      this.fx.pop(at, '#ffc56a');
    }
  }

  // one simulation step (also used by headless tests with a fixed dt and scripted input)
  step(dt, inp) {
    const p = this.player;
    if (!p) return;
    this.time += dt;
    p.update(dt, inp, this.cam.yaw);
    const moving = Math.hypot(inp.x, inp.y) > 0.1;
    const L = new THREE.Vector3().copy(SUN_DIR);
    p.a.update(dt, p.animSpeed, L, this.time);
    this.cam.update(dt, p, moving);
    this.sky.position.copy(this.camera.position);
    this.fx.update(dt);
    // the sun's shadow box follows the player, snapped to its texels so edges do not crawl
    const c = p.a.root.position, texel = 30 / 2048;
    const sx = Math.round(c.x / texel) * texel, sz = Math.round(c.z / texel) * texel;
    this.sun.target.position.set(sx, c.y, sz);
    this.sun.position.set(sx, c.y, sz).addScaledVector(SUN_DIR, 40);
    for (const f of this.flicker)
      f.L.intensity = f.base * (0.85 + 0.15 * Math.sin(this.time * 13 + f.seed) * Math.sin(this.time * 7.3 + f.seed * 2));
  }

  render() {
    if (this.outline) this.outline.render(this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.getDelta();
    const loop = () => {
      if (!this.running) return;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const inp = this.input.read();
      // physics in <= 1/60 s slices so a slow frame cannot tunnel through a pillar
      const n = Math.ceil(dt / (1 / 60));
      for (let i = 0; i < n; i++) this.step(dt / n, i === 0 ? inp : { ...inp, jump: false, attack: false, wave: false });
      this.render();
      this.hud?.(this);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
