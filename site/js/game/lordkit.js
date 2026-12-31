// What the lords' moves are made of (lords.js, dragon.js): plays that run frame by frame, blows, landing places, fire.
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';

export const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const fwd = (yaw) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));

// run a move: `play` is a generator function. It is over when the play is, when the lord falls or the run ends, or when
// something else takes the lord out of its hands (it then leaves it alone)
export function perform(g, f, play) {
  f.vel.set(0, 0, 0);
  f.chargeT = Infinity;
  f._set('channel');
  const it = play(), mine = () => f.alive && g.mode === 'play' && (f.state === 'channel' || f.state === 'fly');
  let begun = false;
  g.zone({
    update: (dt) => {
      if (!mine()) return false;
      const { done } = begun ? it.next(dt) : it.next();
      begun = true;
      if (done && mine()) {
        f.a.anim.loco(0.3);
        f._set('move');
      }
      return !done;
    },
    dispose: () => it.return(),
  });
  return true;
}

// parts of a play: yield* them
export function* wait(sec, each) {
  for (let t = 0; t < sec;) { const dt = yield; t += dt; each?.(dt, Math.min(1, t / sec)); }
}

// a clip up to its blow (the frame noted in it) in `lead` seconds, coming about after the hero for the first `track` of them
export function* windUp(g, f, clip, lead, { track = 0.6, rate = 2.6, from = 0, each } = {}) {
  const c = f.a.anim.clip(clip), hit = c.userData?.hit ?? 0.45 * c.duration;
  const shot = f.a.anim.play(clip, { from, speed: (hit - from) / lead, fade: 0.18, hold: true });
  yield* wait(lead, (dt, u) => { if (u < track) face(g, f, rate, dt); each?.(dt, u); });
  shot.t = hit;
  shot.speed = 1;
  return shot;
}

export function face(g, f, rate, dt, yaw = Math.atan2(g.player.pos.x - f.pos.x, g.player.pos.z - f.pos.z)) {
  const d = turn(yaw - f.yaw);
  f.yaw += Math.sign(d) * Math.min(Math.abs(d), rate * dt);
  return Math.abs(d);
}

export const power = (f, dmg) => Math.round(dmg * (f.lordDmg ?? 1));

// a blow on the hero if `inside(P)`: true if it landed (a dodge goes through it)
export function strike(g, f, dmg, inside, from = f.pos) {
  const P = g.player;
  if (!P.alive || !inside(P)) return false;
  if (P.state === 'dodge') { g._evade(P); return false; }
  if (P.wardT > 0) { g.events.push({ type: 'block', at: P.a.bonePos('chest', 0.6) }); return false; }
  const x = P.pos.x - from.x, z = P.pos.z - from.z, d = Math.hypot(x, z) || 1;
  g._damage(P, f, new THREE.Vector3(x / d, 0, z / d), power(f, dmg), dmg >= 14);
  return true;
}

// what stands in the blow's way: pots and braziers go over
export function wreck(g, at, r) {
  for (const kind of g.props.blast(at.x, at.y, at.z, r)) g._broke(kind);
  if (g.braziers.blast(at.x, at.y, at.z, r)) g.events.push({ type: 'topple', at: at.clone() });
}

// ground height for a mark: over lava or cloud its surface, not the bed
export const over = (g, x, z, y) => Math.max(g.ground(x, z, y), g.level.lavaY ?? -99);

// nothing solid standing within `r` of (x, z), from knee height up
function clear(g, x, y, z, r) {
  for (let k = 0; k < 9; k++) {
    const q = k ? r : 0, a = k * 0.785;
    for (const h of [0.7, 1.8]) if (g.level.solidAt(x + Math.sin(a) * q, y + h, z + Math.cos(a) * q, 0.1)) return false;
  }
  return true;
}

// a place to come down, near the hero but not on them: dry, level and clear of anything solid for `r` round it
export function landing(g, f, near, far, r = 1.5) {
  const P = g.player.pos, L = g.level;
  let best = null, score = Infinity;
  for (let k = 0; k < 90; k++) {
    const a = k * 2.39996, d = near + ((far - near) * ((k * 0.618) % 1)), x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
    if (Math.hypot(x, z) > L.boundsR - 3 || !L.isDry(x, z, r)) continue;
    const y = g.ground(x, z, P.y + 1);
    if (Math.abs(y - P.y) > 1.4 || !clear(g, x, y, z, r)) continue;
    const s = Math.hypot(x, z) * 0.35 + Math.hypot(x - f.pos.x, z - f.pos.z) * 0.15 + Math.random();   // (rather toward the middle, and this side)
    if (s < score) { score = s; best = new THREE.Vector3(x, y, z); }
  }
  if (!best) {
    const [x, z] = L.drySpot(P.x, P.z, r);
    best = new THREE.Vector3(x, g.ground(x, z, P.y + 1), z);
  }
  f.lands = best.clone();                                   // (director.js watches the place it arrives at)
  return best;
}

landing.clear = clear;

// things that fall out of the sky all round the hero, each on its marked circle, one after the other
export function bombard(g, f, { n = 9, R = 1.5, T = 1.25, gap = 0.15, dmg = 14, color = '#ff7a2a', spark = color, burn = true, after = null } = {}) {
  const P = g.player, spots = [];
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + Math.random(), r = k ? 1.8 + Math.random() * 5 : 0, x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
    if (Math.hypot(x, z) > g.level.boundsR - 2 || spots.some((s) => Math.hypot(s.x - x, s.z - z) < 2)) continue;
    spots.push(new THREE.Vector3(x, over(g, x, z, P.pos.y), z));
  }
  spots.forEach((to, i) => g.later(i * gap, () => {
    if (!f.alive || g.mode !== 'play') return;
    const at = to.clone().setY(to.y + 0.05), mark = g.fx.target(at, R, T);
    g.later(T - 0.45, () => g.fx.fall(at, 0.45, color));
    g.later(T, () => {
      mark.life = 0;
      if (!f.alive || g.mode !== 'play') return;
      g.fx.shockwave(at, R + 0.3, 0.32, spark);
      g.fx.sparks(at.clone().setY(at.y + 0.3), spark, 34, 1.6);
      g.events.push({ type: 'shell', at });
      g.shake(at, 0.16);
      wreck(g, at, R);
      strike(g, f, dmg, (H) => Math.hypot(H.pos.x - at.x, H.pos.z - at.z) < R + H.a.radius * 0.5 && Math.abs(H.pos.y - at.y) < 1.4, at);
      if (burn && i % 2 === 0 && !g.level.isLava(at.x, at.z, at.y)) burning(g, at, 0.95, 2.4);
      after?.(at);
    });
  }));
}

// a flame that leaps up at `at`, h high, and is gone in `T` seconds (fox: blue fox-fire)
export function blaze(g, at, h, T = 0.55, { w = h * 0.42, fox = true } = {}) {
  const f = g.flames.add({ x: at.x, y: at.y + 0.02, z: at.z, h, w, k: 0, fox });
  let t = 0;
  g.zone({
    update: (dt) => {
      t += dt;
      const u = t / T;
      f.k = Math.min(1, u * 7, (1 - u) * 2.6);
      f.h = h * (0.45 + 0.55 * Math.min(1, u * 5)) * (1 - 0.35 * u);
      return u < 1;
    },
    dispose: () => g.flames.remove(f),
  });
}

// fire that stays on the ground for `T` seconds: real flames (flames.js), a glowing patch, a small burn every half second
export function burning(g, at, R, T, dmg = 3, color = '#ff6a1c') {
  const fox = color !== '#ff6a1c';
  const lit = [0, 1, 2].map((k) => {
    const a = k * 2.1 + Math.random(), r = k ? R * 0.55 : 0, x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r;
    return g.flames.add({ x, y: g.ground(x, z, at.y) + 0.02, z, h: (k ? 0.55 : 0.8) * Math.min(1.3, R), w: 0.42 * Math.min(1.3, R), fox });
  });
  g.fx.decal(at.clone().setY(at.y + 0.04), R, T, color, { opacity: 0.5 });
  let t = 0, tick = 0.3;
  g.zone({
    update: (dt) => {
      t += dt;
      for (const h of lit) if (h) h.k = Math.min(1, t * 5, (T - t) * 2);
      const P = g.player;
      if (dmg && (tick -= dt) <= 0) {
        tick = 0.5;
        if (P.alive && P.grounded && P.state !== 'dodge' && !(P.wardT > 0) && Math.hypot(P.pos.x - at.x, P.pos.z - at.z) < R * 0.9 && Math.abs(P.pos.y - at.y) < 0.6) g.singe(P, dmg);
      }
      return t < T;
    },
    dispose: () => lit.forEach((h) => h && g.flames.remove(h)),
  });
}

// A jet of fire: puffs that leave the mouth hot and small, swell, redden and go to smoke. One draw call; `emit` as many
// as are wanted each frame, `update` moves them; it puts itself away once the last has gone (after `end`)
const PUFFS = 280;
export class Jet {
  constructor(g, { hot = '#fff0b8', mid = '#ff8a24', cold = '#b0200a', rise = 1.2 } = {}) {
    this.g = g;
    this.rise = rise;
    this.next = this.left = 0;
    this.ended = false;
    this.p = Array.from({ length: PUFFS }, () => ({ v: new THREE.Vector3(), t: 9, life: 1, size: 1 }));
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.age = new THREE.BufferAttribute(new Float32Array(PUFFS * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);   // age 0..1, size, seed
    geo.setAttribute('position', this.pos);
    geo.setAttribute('puff', this.age);
    const col = (c) => ({ value: new THREE.Color(c) });
    const mat = new THREE.ShaderMaterial({
      uniforms: { hot: col(hot), mid: col(mid), cold: col(cold) }, transparent: true, depthWrite: false, fog: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `
        attribute vec3 puff; varying vec2 vA;
        void main() {
          vec4 q = viewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * q;
          vA = vec2(puff.x, puff.z);
          gl_PointSize = puff.x >= 1.0 ? 0.0 : min(260.0, projectionMatrix[1][1] * HALF * puff.y * (0.35 + 1.5 * sqrt(puff.x)) / -q.z);
        }`,
      fragmentShader: `
        uniform vec3 hot; uniform vec3 mid; uniform vec3 cold; varying vec2 vA;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 p = gl_PointCoord * 2.0 - 1.0; float a = vA.x, s = vA.y * 40.0;
          float n = vn(p * 2.2 + s + a * 2.0) * 0.65 + vn(p * 5.0 - s) * 0.35;
          float k = smoothstep(1.0, 0.25, length(p) + (n - 0.5) * 1.1 + a * 0.25);
          if (k < 0.01) discard;
          float heat = pow(1.0 - a, 0.8) * (0.25 + 1.0 * n) * (0.35 + 0.65 * k);
          vec3 c = mix(cold * 0.55, cold, smoothstep(0.02, 0.2, heat));
          c = mix(c, mid, smoothstep(0.16, 0.42, heat)); c = mix(c, hot, smoothstep(0.52, 0.95, heat));
          float o = k * smoothstep(0.0, 0.06, a) * smoothstep(1.0, 0.55, a);
          gl_FragColor = vec4(c * o * 0.86, o * 0.72);
          #include <colorspace_fragment>
        }`,
    });
    mat.defines = { HALF: (g.renderer.domElement.height / 2).toFixed(1) };
    mat.userData.outlineParameters = NO_OUTLINE;
    this.obj = new THREE.Points(geo, mat);
    this.obj.frustumCulled = false;
    this.obj.renderOrder = 5;
    g.scene.add(this.obj);
    g.zone({
      update: (dt) => { this._step(dt); return !(this.ended && this.left === 0); },
      dispose: () => { g.scene.remove(this.obj); geo.dispose(); mat.dispose(); },
    });
  }

  emit(n, from, dir, { spread = 0.12, speed = 12, life = 0.7, size = 0.5 } = {}) {
    for (let k = 0; k < n; k++) {
      const i = this.next, p = this.p[i];
      this.next = (i + 1) % PUFFS;
      const wob = () => (Math.random() + Math.random() - 1) * spread;
      p.v.set(dir.x + wob(), dir.y + wob(), dir.z + wob()).multiplyScalar(speed * (0.8 + 0.4 * Math.random()));
      p.t = 0;
      p.life = life * (0.75 + 0.5 * Math.random());
      p.size = size * (0.7 + 0.6 * Math.random());
      const lead = Math.random() / 60;       // (spread along the frame, or the jet comes in pulses)
      this.pos.setXYZ(i, from.x + p.v.x * lead, from.y + p.v.y * lead, from.z + p.v.z * lead);
      this.age.setXYZ(i, 0, p.size, Math.random());
    }
  }

  end() { this.ended = true; }

  _step(dt) {
    this.left = 0;
    for (let i = 0; i < PUFFS; i++) {
      const p = this.p[i];
      if (p.t >= p.life) { if (this.age.getX(i) < 1) this.age.setX(i, 1); continue; }
      this.left++;
      p.t += dt;
      const drag = Math.exp(-1.6 * dt), x = this.pos.getX(i) + p.v.x * dt, z = this.pos.getZ(i) + p.v.z * dt;
      let y = this.pos.getY(i) + p.v.y * dt;
      p.v.multiplyScalar(drag);
      p.v.y += this.rise * dt * 3;
      const floor = this.g.ground(x, z, y) + 0.12;   // it washes over the ground
      if (y < floor) { y = floor; p.v.y = Math.abs(p.v.y) * 0.15; }
      this.pos.setXYZ(i, x, y, z);
      this.age.setX(i, Math.min(1, p.t / p.life));
    }
    this.pos.needsUpdate = this.age.needsUpdate = true;
  }
}
