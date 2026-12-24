// 熔鱗飛龍, the lord of the magma altar (model: blender/build_dragon.py). Its moves, how each is announced, and the way out:
//   bite    a red circle under its jaws - step aside or back, dodge
//   tail    the hero is behind or beside it: a red crescent there - jump it, dodge, step out; its front is the safe side
//   slam    it rears up: the wings come down and a ring rolls out over the ground - jump or dodge it; under it is worst
//   breath  a wedge: fire until it runs out of breath, puddles left burning. Beside it, behind it, or behind a pillar is safe.
//           Enraged: it swings the fire from side to side
//   swoop   up it goes: fireballs, each with its circle, then a marked lane and it comes down it. Side-step the lane, and
//           there it lands, out of breath: the time to hit back
//   pounce  the hero is out of reach (across the lava): it flies over and comes down on the marked circle
//   rain    (enraged) it calls the mountain's fire down all round the hero
import * as THREE from 'three';
import { perform, wait, windUp, face, fwd, turn, strike, wreck, over, landing, burning, Jet } from './lordkit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const size = (f) => f.a.model.scale.x;

// where its fire comes from: just inside the snout
function mouth(f) {
  const b = f.a.model.getObjectByName('head');
  return b ? b.localToWorld(V(0, 0.80, -0.02)) : f.a.bonePos('chest', 1.0);
}
const ahead = (f, d, side = 0) => V(f.pos.x + Math.sin(f.yaw) * d + Math.cos(f.yaw) * side, f.pos.y, f.pos.z + Math.cos(f.yaw) * d - Math.sin(f.yaw) * side);
const flat = (g, at, up = 0.05) => at.setY(over(g, at.x, at.z, at.y) + up);
const roar = (g, f, k = 1) => { g.events.push({ type: 'roar', at: mouth(f), k }); };

function dust(g, f, R, n = 40) {
  const at = f.pos.clone();
  g.fx.shockwave(at.clone().setY(at.y + 0.08), R, 0.5, '#d8b48c');
  g.fx.sparks(at.setY(at.y + 0.15), '#8d7c6c', n, 1.9, { dust: true });
}

function* bite(g, f) {
  const s = size(f), R = 1.05 * s, lead = 0.8 * g.RD.lead * (f.rage ? 0.85 : 1);
  g.events.push({ type: 'growl', kind: 'dragon', at: f.pos.clone() });
  const spot = () => flat(g, ahead(f, 2.35 * s));
  const mark = g.fx.target(spot(), R, lead);
  try {
    yield* windUp(g, f, 'Bite', lead, { track: 0.7, rate: 3, each: () => mark.obj.position.copy(spot()) });
    const at = spot();
    g.fx.sparks(at.clone().setY(at.y + 0.5), '#ff8a3d', 26, 1.3);
    g.fx.sparks(at.clone().setY(at.y + 0.1), '#8d7c6c', 18, 1.1, { dust: true });
    g.events.push({ type: 'stomp', at });
    g.shake(at, 0.2);
    wreck(g, at, R);
    strike(g, f, 18, (P) => Math.hypot(P.pos.x - at.x, P.pos.z - at.z) < R + P.a.radius * 0.6 && P.pos.y - f.pos.y < 2 * s);
  } finally { mark.life = 0; }
  yield* wait(0.55);
}

function* tail(g, f) {
  const s = size(f), lead = 0.85 * g.RD.lead * (f.rage ? 0.85 : 1), back = f.yaw + Math.PI, r0 = 0.7 * s, r1 = 3.5 * s, arc = 1.95;
  const o = f.pos.clone();
  const mark = g.fx.area(o, lead, (u, v) => {
    const a = back + arc * (2 * u - 1), r = r0 + (r1 - r0) * v;
    return [o.x + Math.sin(a) * r, o.z + Math.cos(a) * r];
  }, (x, z) => over(g, x, z, o.y) + 0.05, 40, 6, [0.006, 0.03]);
  g._cast(f, '甩尾');
  try {
    yield* windUp(g, f, 'Combo2', lead, { track: 0 });
    g.events.push({ type: 'sweep', at: o });
    for (let k = -3; k <= 3; k++) {
      const a = back + k * 0.5, at = flat(g, V(o.x + Math.sin(a) * r1 * 0.75, o.y, o.z + Math.cos(a) * r1 * 0.75), 0.15);
      g.fx.sparks(at, k % 2 ? '#ff8a3d' : '#8d7c6c', 9, 1.3, { dust: !(k % 2) });
      wreck(g, at, 0.9);
    }
    g.shake(o, 0.18);
    strike(g, f, 16, (P) => {
      const x = P.pos.x - o.x, z = P.pos.z - o.z, d = Math.hypot(x, z);
      return d < r1 + P.a.radius * 0.5 && P.pos.y - o.y < 0.75 && Math.abs(turn(Math.atan2(x, z) - back)) < arc;
    });
  } finally { mark.life = 0; }
  yield* wait(0.6);
}

function* slam(g, f) {
  const s = size(f), R = 1.75 * s, lead = 1.15 * g.RD.lead * (f.rage ? 0.88 : 1);
  g._cast(f, '震翼');
  roar(g, f, 0.6);
  const at = flat(g, ahead(f, 0.75 * s)), mark = g.fx.target(at, R, lead);
  try {
    yield* windUp(g, f, 'Combo3', lead, { track: 0 });
    g.quake(f, at.clone().setY(f.pos.y), { R: 9, time: 0.85, dmg: 16, color: '#ff8a3a' });
    wreck(g, at, R);
    strike(g, f, 24, (P) => Math.hypot(P.pos.x - at.x, P.pos.z - at.z) < R + P.a.radius * 0.6 && P.pos.y - f.pos.y < 1.2);
    if (f.rage) for (const q of [-1, 1]) burning(g, flat(g, ahead(f, 1.6 * s, 1.5 * s * q)), 1.1, 2.6);
  } finally { mark.life = 0; }
  yield* wait(0.8);
}

const FIRE = { half: 0.40, R: 9.5, dmg: 16 };
function* breath(g, f) {
  const s = size(f), P = g.player, rage = !!f.rage, lead = 1.15 * g.RD.lead * (rage ? 0.88 : 1), burn = rage ? 2.3 : 1.35, side = Math.random() < 0.5 ? 1 : -1, wide = rage ? 0.5 : 0;
  g._cast(f, rage ? '烈焰橫掃' : '烈焰吐息');
  g.events.push({ type: 'inhale', at: f.pos.clone() });
  // come about first, so that the mark on the ground is where the fire will be
  for (let t = 0, off = 1; t < 0.45 && off > 0.05;) { const dt = yield; t += dt; off = face(g, f, 3.4, dt); }
  const mid = f.yaw, o = f.pos.clone(), half = FIRE.half + wide;
  const mark = g.fx.area(o, lead, (u, v) => {
    const r = 1.1 * s + (FIRE.R - 1.1 * s) * u, a = mid + half * (2 * v - 1);
    return [o.x + Math.sin(a) * r, o.z + Math.cos(a) * r];
  }, (x, z) => over(g, x, z, o.y) + 0.05, 26, 14, [0.01, 0.012]);
  let jet = null;
  try {
    const glow = V(0, 0, 0);
    yield* windUp(g, f, 'Breath', lead, { track: 0, each: (dt, u) => {
      f.a.tint.value.set(1, 0.42, 0.1, 0.035 * u);
      if (Math.random() < u * 0.8) g.fx.sparks(glow.copy(mouth(f)), '#ffb060', 3, 0.4);
    } });
    mark.life = 0;
    jet = new Jet(g);
    g.events.push({ type: 'breath', at: mouth(f), dur: burn });
    let cool = 0, drop = 0.2;
    const from = V(0, 0, 0), dir = V(0, 0, 0), to = V(0, 0, 0);
    yield* wait(burn, (dt, u) => {
      if (rage) f.yaw = mid - side * wide * Math.cos(u * Math.PI * 2) * Math.min(1, u * 6 + 0.2);
      else face(g, f, 0.14, dt);
      from.copy(mouth(f));
      to.copy(ahead(f, FIRE.R * 0.62));
      to.y = over(g, to.x, to.z, f.pos.y) + 0.1;
      dir.subVectors(to, from).normalize();
      jet.emit(Math.round(dt * 210), from, dir, { spread: 0.17, speed: 15, life: 0.62, size: 1.15 });
      g.cam.shake = Math.max(g.cam.shake, 0.06);
      if ((drop -= dt) < 0) {     // what it washes over keeps burning
        drop = rage ? 0.5 : 0.42;
        const at = flat(g, ahead(f, 3.6 * s + Math.random() * (FIRE.R - 4.4 * s), (Math.random() - 0.5) * 2.2), 0);
        if (!g.level.isLava(at.x, at.z, at.y)) burning(g, at, 0.95, 3);
        wreck(g, at, 1.2);
      }
      if ((cool -= dt) > 0) return;
      const hit = strike(g, f, FIRE.dmg, () => {
        const x = P.pos.x - f.pos.x, z = P.pos.z - f.pos.z, d = Math.hypot(x, z), y = P.pos.y - f.pos.y;
        if (d > FIRE.R || y > 1.7 || y < -1.6 || Math.abs(turn(Math.atan2(x, z) - f.yaw)) > FIRE.half * 0.9 + (P.a.radius / Math.max(d, 1)) * 0.6) return false;
        const c = P.a.bonePos('chest', 0.5), n = Math.ceil(from.distanceTo(c) / 0.25);         // something solid between: safe
        for (let k = 2; k < n - 1; k++) if (g.level.solidAt(from.x + ((c.x - from.x) * k) / n, from.y + ((c.y - from.y) * k) / n, from.z + ((c.z - from.z) * k) / n, 0)) return false;
        return true;
      });
      if (hit) cool = 0.9;
    });
  } finally {
    mark.life = 0;
    jet?.end();
    f.a.tint.value.w = 0;
  }
  if (f.a.anim.shot) f.a.anim.shot.hold = false;
  f.a.anim.loco(0.5);
  g.fx.sparks(mouth(f), '#6a5a52', 14, 0.5, { dust: true });
  yield* wait(0.7);
}

// ---- in the air ----
function flap(g, f, dt, rate = 1) {
  const clip = f.a.anim.clip('Fly');
  if (f.a.anim.shot?.name !== 'Fly') f.a.anim.play('Fly', { speed: 0, fade: 0.25, hold: true });
  const S = f.a.anim.shot, t = S.t + dt * rate;
  if (t >= clip.duration) g.events.push({ type: 'flap', at: f.pos.clone() });
  S.t = t % clip.duration;
}
// toward `to` at up to `speed`, slowing as it nears; returns how far off it still is
const want = V(0, 0, 0);
function steer(f, to, speed, dt, ease = 2.2) {
  want.subVectors(to, f.pos);
  const d = want.length();
  want.multiplyScalar(Math.min(speed / Math.max(d, 1e-3), ease));
  f.fly.lerp(want, 1 - Math.exp(-5 * dt));
  return d;
}

function* takeOff(g, f) {
  g._cast(f, '升空');
  f.a.anim.play('Jump', { to: 13 / 24, speed: 1.15, fade: 0.15, hold: true });
  yield* wait(0.5);
  dust(g, f, 4.5, 60);
  g.events.push({ type: 'flap', at: f.pos.clone() });
  g.shake(f.pos, 0.2);
  f.takeWing();
  f.fly.set(0, 7.5, 0);
}

function* comeDown(g, f, to, { quake = false } = {}) {
  let t = 0;
  while (f.pos.y - to.y > 0.12 && t < 4) {
    const dt = yield;
    t += dt;
    const d = Math.hypot(to.x - f.pos.x, to.z - f.pos.z);
    want.set(to.x, to.y - 0.6 + Math.min(4, d * 0.8), to.z);
    steer(f, want, quake ? 15 : 9, dt, 3);
    face(g, f, 2.6, dt);
    flap(g, f, dt, 1.15);
    if (f.pos.y < to.y) f.pos.y = to.y;
  }
  f.pos.set(f.pos.x, over(g, f.pos.x, f.pos.z, f.pos.y), f.pos.z);
  f.touchDown();
  f.a.anim.play('Jump', { from: 27 / 24, speed: 1.1, fade: 0.12, hold: true });
  dust(g, f, 4, 50);
  g.events.push({ type: 'stomp', at: f.pos.clone() });
  g.shake(f.pos, quake ? 0.34 : 0.22);
}

// a ball of fire from its mouth to `to` (marked): a blast, and a patch left burning
function fireball(g, f, to, { speed = 13, R = 1.5, dmg = 14 } = {}) {
  const from = mouth(f), T = from.distanceTo(to) / speed, mark = g.fx.target(to.clone().setY(to.y + 0.05), R, T), jet = new Jet(g);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshBasicMaterial({ color: '#fff0b8', fog: false })), dir = to.clone().sub(from).normalize();
  core.position.copy(from);
  g.scene.add(core);
  g.events.push({ type: 'spit', at: from.clone() });
  let t = 0;
  g.zone({
    update: (dt) => {
      t += dt;
      core.position.lerpVectors(from, to, Math.min(1, t / T));
      jet.emit(Math.round(dt * 130), core.position, dir, { spread: 0.5, speed: 1.6, life: 0.42, size: 0.75 });
      if (t < T) return true;
      const at = to.clone().setY(to.y + 0.05);
      g.fx.shockwave(at, R + 0.4, 0.35, '#ff9a4a');
      g.fx.sparks(at.clone().setY(at.y + 0.3), '#ff8a3d', 44, 1.7);
      jet.emit(26, at.clone().setY(at.y + 0.3), V(0, 1, 0), { spread: 1.5, speed: 4.5, life: 0.6, size: 1.3 });
      g.events.push({ type: 'blast', at });
      g.shake(at, 0.22);
      wreck(g, at, R);
      if (f.alive && g.mode === 'play') {
        strike(g, f, dmg, (P) => Math.hypot(P.pos.x - at.x, P.pos.z - at.z) < R + P.a.radius * 0.5 && Math.abs(P.pos.y - at.y) < 1.5, at);
        if (!g.level.isLava(at.x, at.z, at.y)) burning(g, at, 1.0, 2.4);
      }
      return false;
    },
    dispose: () => { mark.life = 0; jet.end(); g.scene.remove(core); core.geometry.dispose(); core.material.dispose(); },
  });
  return T;
}

// a lane past the hero with the fewest things standing in it: { from, to, dx, dz, L }
function lane(g, f) {
  const P = g.player.pos, L = 17;
  let best = null, score = Infinity;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a), from = V(P.x - dx * 8.5, P.y, P.z - dz * 8.5);
    let bad = Math.hypot(from.x - f.pos.x, from.z - f.pos.z) * 0.12;
    for (let u = 0; u <= 1; u += 0.05) {
      const x = from.x + dx * L * u, z = from.z + dz * L * u;
      if (Math.hypot(x, z) > g.level.boundsR - 2) bad += 2;
      for (const y of [1.2, 2.6]) if (g.level.solidAt(x, P.y + y, z, 0.7)) bad += 1;
    }
    if (bad < score) { score = bad; best = { from, dx, dz, L }; }
  }
  return best;
}

function* swoop(g, f) {
  const P = g.player, rage = !!f.rage, s = size(f);
  let mark = null, jet = null;
  try {
    yield* takeOff(g, f);
    // round the hero, out of reach, spitting
    const shots = rage ? 5 : 3, y0 = P.pos.y;
    let a = Math.atan2(f.pos.x - P.pos.x, f.pos.z - P.pos.z), next = 0.95, n = 0;
    const way = Math.random() < 0.5 ? 1 : -1, at = V(0, 0, 0);
    for (let t = 0; n < shots || t < next - 0.15;) {
      const dt = yield;
      t += dt;
      a += way * dt * 0.42;
      at.set(P.pos.x + Math.sin(a) * 8, y0 + 4.6 + 0.3 * Math.sin(t * 2.2), P.pos.z + Math.cos(a) * 8);
      steer(f, at, 7.5, dt);
      face(g, f, 3, dt);
      flap(g, f, dt);
      if (n < shots && t > next) {
        n++;
        next = t + (rage ? 0.5 : 0.68);
        const lead = 0.45 * (n % 2), to = V(P.pos.x + P.vel.x * lead, P.pos.y, P.pos.z + P.vel.z * lead);
        to.y = over(g, to.x, to.z, P.pos.y);
        fireball(g, f, to);
      }
    }
    // line up...
    const W = 1.35 * s, q = lane(g, f), up = V(q.from.x, P.pos.y + 4.4, q.from.z), yaw = Math.atan2(q.dx, q.dz), base = P.pos.y;
    for (let t = 0, far = 9; t < 1.6 && far > 1;) {
      const dt = yield;
      t += dt;
      far = steer(f, up, 13, dt, 3.5);
      face(g, f, 4, dt, yaw);
      flap(g, f, dt, 1.2);
    }
    const warn = 0.95 * g.RD.lead * (rage ? 0.85 : 1), x0 = q.from.x, z0 = q.from.z;
    mark = g.fx.area(V(x0, base, z0), warn, (u, v) => [x0 + q.dx * q.L * u + q.dz * 2 * W * (v - 0.5), z0 + q.dz * q.L * u - q.dx * 2 * W * (v - 0.5)],
      (x, z) => over(g, x, z, base) + 0.06, 40, 4, [0.008, 0.04]);
    g._cast(f, '焚天俯衝');
    roar(g, f, 0.8);
    yield* wait(warn, (dt) => { steer(f, up, 6, dt, 4); face(g, f, 7, dt, yaw); flap(g, f, dt, 1.4); });
    // ...and down it
    f.yaw = yaw;
    f.a.anim.play('Dive', { from: 0, speed: 1, fade: 0.2, hold: true });
    const T = q.L / 16.5, start = f.pos.clone();
    g.events.push({ type: 'rush', at: f.pos.clone() });
    let hit = false, drop = 0;
    if (rage) jet = new Jet(g);
    yield* wait(T, (dt, u) => {
      const h = base + 0.35 + 4.0 * (2 * u - 1) ** 2 * (u < 0.5 ? 1 : 0.75), x = x0 + q.dx * q.L * u, z = z0 + q.dz * q.L * u, k = Math.min(1, u * 5);
      f.fly.set((start.x + (x - start.x) * k - f.pos.x) / dt, (start.y + (h - start.y) * k - f.pos.y) / dt, (start.z + (z - start.z) * k - f.pos.z) / dt);
      g.fx.sparks(V(f.pos.x, over(g, f.pos.x, f.pos.z, base) + 0.1, f.pos.z), '#8d7c6c', 4, 1.3, { dust: true });
      if (f.pos.y - base < 2) wreck(g, f.pos, W);
      if (rage) {
        jet.emit(3, mouth(f), V(q.dx * 0.5, -0.9, q.dz * 0.5), { spread: 0.3, speed: 6, life: 0.6, size: 1.2 });
        if ((drop += dt) > 0.13 && f.pos.y - base < 2.4) { drop = 0; const p = V(f.pos.x, base, f.pos.z); flat(g, p, 0); if (!g.level.isLava(p.x, p.z, p.y)) burning(g, p, 0.95, 2.6); }
      }
      if (!hit) hit = strike(g, f, 22, (H) => f.edge(H.pos.x, H.pos.z) < H.a.radius + 0.35 && f.pos.y < H.pos.y + H.a.height + 0.2 && f.pos.y + f.a.height > H.pos.y);
    });
    mark.life = 0;
    // down again somewhere near, winded
    const to = landing(g, f, 4.5, 9);
    yield* comeDown(g, f, to);
    yield* wait(0.55);
    f.a.anim.loco(0.3);
    yield* wait(0.5);
  } finally {
    if (mark) mark.life = 0;
    jet?.end();
    if (f.state === 'fly' && f.alive) f.touchDown();
  }
}

function* pounce(g, f, { enter = false } = {}) {
  let mark = null;
  try {
    if (enter) {                   // the arrival: in over the rim, a long glide down
      const to = landing(g, f, 7, 10), out = V(to.x - g.player.pos.x, 0, to.z - g.player.pos.z).normalize();
      f.takeWing();
      f.pos.set(to.x + out.x * 15, to.y + 13, to.z + out.z * 15);
      f.yaw = Math.atan2(-out.x, -out.z);
      f.invuln = 3.5;
      f.fly.set(-out.x * 9, -4, -out.z * 9);
      roar(g, f, 0.8);
      yield* comeDown(g, f, to);
      f.invuln = 0;
      yield* wait(0.45);
      yield* cry(g, f);
      return;
    }
    yield* takeOff(g, f);
    yield* wait(0.45, (dt) => { f.fly.y *= Math.exp(-3 * dt); flap(g, f, dt, 1.2); });
    const R = 2.2 * size(f), to = landing(g, f, 0, 3.4);
    mark = g.fx.target(to.clone().setY(over(g, to.x, to.z, to.y) + 0.05), R, 1.2);
    g._cast(f, '天降');
    const high = V(0, 0, 0);
    for (let t = 0; t < 1.6;) {
      const dt = yield;
      t += dt;
      high.set(to.x, to.y + 5.2, to.z);
      const d = steer(f, high, 17, dt, 3.5);
      face(g, f, 4, dt, Math.atan2(to.x - f.pos.x, to.z - f.pos.z));
      flap(g, f, dt, 1.3);
      if (d < 0.9 && t > 0.75) break;
    }
    yield* comeDown(g, f, to, { quake: true });
    mark.life = 0;
    wreck(g, f.pos, R);
    g.quake(f, f.pos.clone(), { R: 7, time: 0.7, dmg: 14, color: '#ff8a3a' });
    strike(g, f, 22, (P) => Math.hypot(P.pos.x - f.pos.x, P.pos.z - f.pos.z) < R + P.a.radius * 0.5 && P.pos.y - f.pos.y < 1.2);
    yield* wait(0.8);
  } finally {
    if (mark) mark.life = 0;
    if (f.state === 'fly' && f.alive) f.touchDown();
  }
}

// it rears and roars: the air shakes; pots and braziers near it go over
function* cry(g, f) {
  const clip = f.a.anim.play('Wave', { speed: 1, fade: 0.25, hold: true }).clip;
  let ring = 0, called = false;
  yield* wait(clip.duration, (dt, u) => {
    if (u > 0.26 && !called) { called = true; roar(g, f, 1.3); wreck(g, f.pos, 3); }
    if (u < 0.28 || u > 0.72) return;
    g.cam.shake = Math.max(g.cam.shake, 0.16);
    if ((ring += dt) > 0.16) { ring = 0; const m = mouth(f); g.fx.shockwave(f.pos.clone().setY(f.pos.y + 0.1), 7, 0.6, '#ffb070'); g.fx.sparks(m, '#ff9a4a', 10, 1.5); }
  });
}

function* rain(g, f) {
  const P = g.player, spots = [];
  f.a.anim.play('Wave', { speed: 1.15, fade: 0.2, hold: true });
  g._cast(f, '隕火天降');
  yield* wait(0.5);
  roar(g, f, 1);
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4 + Math.random(), r = k ? 1.8 + Math.random() * 5 : 0, x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
    if (Math.hypot(x, z) > g.level.boundsR - 2 || spots.some((s) => Math.hypot(s.x - x, s.z - z) < 2)) continue;
    spots.push(V(x, over(g, x, z, P.pos.y), z));
  }
  spots.forEach((to, i) => g.later(i * 0.15, () => {
    if (!f.alive || g.mode !== 'play') return;
    const R = 1.5, T = 1.25, at = to.clone().setY(to.y + 0.05), mark = g.fx.target(at, R, T);
    g.later(T - 0.45, () => g.fx.fall(at, 0.45, '#ff7a2a'));
    g.later(T, () => {
      mark.life = 0;
      if (!f.alive || g.mode !== 'play') return;
      g.fx.shockwave(at, R + 0.3, 0.32, '#ff9a4a');
      g.fx.sparks(at.clone().setY(at.y + 0.3), '#ff8a3d', 34, 1.6);
      g.events.push({ type: 'shell', at });
      g.shake(at, 0.16);
      wreck(g, at, R);
      strike(g, f, 14, (H) => Math.hypot(H.pos.x - at.x, H.pos.z - at.z) < R + H.a.radius * 0.5 && Math.abs(H.pos.y - at.y) < 1.4, at);
      if (i % 2 === 0 && !g.level.isLava(at.x, at.z, at.y)) burning(g, at, 0.95, 2.4);
    });
  }));
  yield* wait(1.5);
}

const move = (play, o = {}) => ({ run: (g, f) => perform(g, f, () => play(g, f, o.with)), ...o });

export const DRAGON = {
  id: 'dragon', name: '熔鱗飛龍', title: '焚淵之主・熔鱗飛龍', role: '熔淵首領', monster: true, lord: true,
  url: 'assets/game/monsters/dragon_lod1.glb', lod: 'assets/game/monsters/dragon_lod1.glb', shading: 'pbr',
  scale: 1.3, stands: 2.15, radius: 0.92, body: [[0.7, 0.74], [-0.35, 0.72], [-1.5, 0.46], [1.75, 0.5]],
  gait: { walk: 1.0, run: 2.5, walkStride: 1.24, runStride: 1.96 }, turn: 1.9, hold: 1.5, hp: 1.2, fireproof: true, lies: 4.2, ring: '#ff4a1a', stun: '#ffb060',
  hint: '繞到側面打；它落地喘氣時最好下手',
  enter: 'enter', roar: 'roar',
  moves: {
    enter: move(pounce, { with: { enter: true } }),
    roar: move(cry),
    bite: move(bite, { w: 6, cool: 1.5, rest: 1.0, works: (S) => S.edge < 2.4 && S.edge > -0.4 && S.off < 0.55 && S.dy < 1.6 }),
    tail: move(tail, { w: 8, cool: 2.5, rest: 1.0, works: (S) => S.dist < 5 && S.off > 1.75 && S.dy < 1.2 }),
    slam: move(slam, { w: 3, cool: 6, rest: 1.4, works: (S) => S.edge < 3.2 && S.dy < 1.4 }),
    breath: move(breath, { w: 5, cool: 7, rest: 1.3, works: (S) => S.edge > 0.4 && S.dist < 9.5 && S.off < 0.8 && Math.abs(S.dy) < 1.5 }),
    swoop: move(swoop, { w: 2, cool: 20, rest: 2.2, works: (S) => S.dist < 14 }),
    pounce: move(pounce, { w: 5, cool: 4, rest: 1.6, works: (S) => S.stuck || S.dist > 9.5 }),
    rain: move(rain, { w: 2, cool: 17, rest: 1.2, works: (S) => S.rage && S.dist < 16 }),
  },
  // it goes down where it stands; the fire in it goes out
  fall(g, f) {
    f.a.anim.play('Fall', { fade: 0.2, speed: 1, hold: true });
    roar(g, f, 0.9);
    let t = 0, k = 0;
    g.zone({ update(dt) {
      t += dt;
      if ((k += dt) > 0.1 && t < 3.4) { k = 0; g.fx.sparks(f.a.bonePos('chest', 0.4), t < 1.5 ? '#ff8a3d' : '#5a4a44', 6, 1.1, { dust: t >= 1.5 }); }
      if (t > 0.85 && !f.thud) { f.thud = true; dust(g, f, 5, 70); g.events.push({ type: 'slam', at: f.pos.clone() }); g.shake(f.pos, 0.4); }
      return t < 3.6;
    } });
  },
};
