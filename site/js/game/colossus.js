// 熔爐巨像, the lord of the ember ruins (model: blender/build_colossus.py). Its moves, how each is announced, and the way out:
//   smash    the right fist, on a red circle before it - step aside or back, dodge (enraged: the place keeps burning)
//   sweep    the left arm, tower and all, flat across in front of it - back, or dodge through; behind it is safe
//   quake    both fists: a circle, and rings that roll out over the ground after it - jump them (two; enraged three)
//   blast    the doors of its chest open and it draws breath: the wind pulls the hero in. Run from it, or stand behind a pillar;
//            then the fire comes, in the wedge that was marked. After that it is burnt out: on its knees, doors open. A blow that
//            lands while they stand open does nearly twice the harm (`open`, main.js)
//   hurl     it tears a block out of the floor and throws it at the marked circle
//   mortar   down on its elbows, the chimneys levelled over its head: slag on marked circles all round the hero
//   leap     the hero is out of reach: it comes down, fists first, on the marked circle
//   sun      (enraged) fists in the floor, and the sun under it takes light: spokes of fire that turn - walk round with them
import * as THREE from 'three';
import { perform, wait, windUp, face, fwd, turn, strike, wreck, over, landing, burning, bombard, Jet } from './lordkit.js';
import { shardMaterial } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const FIRE = '#ff8a2a', HOT = '#ffd08a', DUST = '#b79a78', OPEN = 1.8;
const size = (f) => f.a.model.scale.x;
const flat = (g, at, up = 0.05) => at.setY(over(g, at.x, at.z, at.y) + up);
const ahead = (f, d, side = 0) => V(f.pos.x + Math.sin(f.yaw) * d + Math.cos(f.yaw) * side, f.pos.y, f.pos.z + Math.cos(f.yaw) * d - Math.sin(f.yaw) * side);
const at = (f, bone) => f.a.bonePos(bone, 0.6);
const rubble = (g, p, n = 10, r = 0.45) => { g.fx.debris(p, shardMaterial('#b99d78', '#3a2414'), n, r); };
const growl = (g, f) => g.events.push({ type: 'growl', kind: 'golem', at: f.pos.clone() });
const gate = (g, f, k = 1) => g.events.push({ type: 'gate', at: at(f, 'mouth'), k });
function* about(g, f, T, rate = 3.4) { for (let t = 0, off = 1; t < T && off > 0.05;) { const dt = yield; t += dt; off = face(g, f, rate, dt); } }

// stone meets floor
function pound(g, f, p, R, k = 1) {
  g.fx.shockwave(p.clone().setY(p.y + 0.03), R + 0.6, 0.4, DUST);
  g.fx.sparks(p.clone().setY(p.y + 0.15), DUST, 34, 1.7, { dust: true });
  g.fx.sparks(p.clone().setY(p.y + 0.3), FIRE, 26, 1.5);
  rubble(g, p.clone().setY(p.y + 0.3), 7, 0.4);
  g.events.push({ type: 'stomp', at: p });
  g.shake(p, 0.3 * k);
  wreck(g, p, R);
}

function* smash(g, f) {
  const s = size(f), R = 1.3 * s, lead = 0.95 * g.RD.lead * (f.rage ? 0.86 : 1);
  growl(g, f);
  const spot = () => flat(g, ahead(f, 1.30 * s, -0.34 * s)), mark = g.fx.target(spot(), R, lead);
  try {
    yield* windUp(g, f, 'Smash', lead, { track: 0.62, rate: 2.6, each: () => mark.obj.position.copy(spot()) });
    const p = spot();
    pound(g, f, p, R);
    strike(g, f, 20, (P) => Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < R + P.a.radius * 0.5 && P.pos.y - f.pos.y < 1.8);
    if (f.rage) burning(g, p, 1.2, 3);
  } finally { mark.life = 0; }
  yield* wait(0.7);
}

function* sweep(g, f) {
  const s = size(f), R = 2.9 * s, arc = 1.15, lead = 0.95 * g.RD.lead * (f.rage ? 0.86 : 1);
  growl(g, f);
  yield* about(g, f, 0.35);
  const o = f.pos.clone(), y = f.yaw;
  const mark = g.fx.area(o, lead, (u, v) => { const a = y + arc * (1 - 2 * v), r = 0.7 * s + (R - 0.7 * s) * u; return [o.x + Math.sin(a) * r, o.z + Math.cos(a) * r]; }, (x, z) => over(g, x, z, o.y) + 0.05, 8, 30, [0.03, 0.01]);
  try {
    yield* windUp(g, f, 'Combo2', lead, { track: 0 });
    mark.life = 0;
    g.events.push({ type: 'sweep', at: o });
    for (let k = -3; k <= 3; k++) {
      const a = y - k * 0.34, p = flat(g, V(o.x + Math.sin(a) * R * 0.78, o.y, o.z + Math.cos(a) * R * 0.78), 0.2);
      g.later((k + 3) * 0.022, () => g.fx.sparks(p, k % 2 ? FIRE : DUST, 9, 1.4, { dust: !(k % 2) }));
      wreck(g, p, 1.0);
    }
    g.shake(o, 0.22);
    strike(g, f, 18, (P) => {
      const x = P.pos.x - o.x, z = P.pos.z - o.z, d = Math.hypot(x, z);
      return d < R + P.a.radius * 0.4 && P.pos.y - o.y < 2 && (d < 0.9 * s || Math.abs(turn(Math.atan2(x, z) - y)) < arc + 0.06);
    });
  } finally { mark.life = 0; }
  yield* wait(0.65);
}

function* quake(g, f) {
  const s = size(f), R = 1.75 * s, n = f.rage ? 3 : 2, lead = 1.2 * g.RD.lead * (f.rage ? 0.88 : 1);
  g._cast(f, '崩山雙拳');
  yield* about(g, f, 0.4);
  const p = flat(g, ahead(f, 1.30 * s)), mark = g.fx.target(p, R, lead);
  try {
    yield* windUp(g, f, 'Combo3', lead, { track: 0 });
  } finally { mark.life = 0; }
  pound(g, f, p, R, 1.5);
  strike(g, f, 24, (P) => Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < R + P.a.radius * 0.5 && P.pos.y - f.pos.y < 1.6, p);
  for (let k = 0; k < n; k++) g.later(k * 0.86, () => {
    if (!f.alive || g.mode !== 'play') return;
    if (k) { g.events.push({ type: 'stomp', at: p }); g.shake(p, 0.14); }
    g.quake(f, p.clone(), { R: 9, time: 0.95, dmg: 13, color: k % 2 ? HOT : FIRE });
  });
  yield* wait(0.86 * (n - 1) + 0.75);
}

// hangs open-chested on its knees: `T` seconds in which it can be hurt
function* spent(g, f, T) {
  const c = f.a.anim.clip('Daze'), shot = f.a.anim.play('Daze', { speed: 1, fade: 0.25, hold: true });
  f.open = OPEN;
  let puff = 0;
  try {
    yield* wait(T, (dt, u) => {
      if (shot.t > 38 / 24 && u < 0.7) shot.t -= 28 / 24;                                    // (breathes hard, again and again)
      if (u > 0.86) f.open = 0;
      if ((puff -= dt) < 0 && u < 0.85) { puff = 0.09; g.fx.sparks(at(f, 'mouth'), Math.random() < 0.4 ? FIRE : '#6b5d54', 4, 0.6, { dust: Math.random() < 0.6 }); }
    });
    gate(g, f, 0.7);
    shot.t = Math.max(shot.t, 60 / 24);
    yield* wait(Math.max(0.1, c.duration - shot.t));
  } finally { f.open = 0; }
}

const BLAST = { half: 0.62, R: 7.2, dmg: 25, pull: 4.0 };
function* blast(g, f) {
  const s = size(f), P = g.player, rage = !!f.rage, lead = 1.9 * g.RD.lead * (rage ? 0.88 : 1), burn = 1.15;
  g._cast(f, '熔爐吐納');
  yield* about(g, f, 0.55, 3.6);
  const o = f.pos.clone(), yaw = f.yaw, half = BLAST.half + (rage ? 0.14 : 0);
  const hidden = () => {                                      // something solid between the furnace and the hero
    const a = at(f, 'mouth').setY(o.y + 1.1), b = P.pos, n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25);
    for (let k = 3; k < n - 1; k++) if (g.level.solidAt(a.x + ((b.x - a.x) * k) / n, o.y + 1.1, a.z + ((b.z - a.z) * k) / n, 0)) return true;
    return false;
  };
  const mark = g.fx.area(o, lead, (u, v) => { const r = 1.0 * s + (BLAST.R - 1.0 * s) * u, a = yaw + half * (2 * v - 1); return [o.x + Math.sin(a) * r, o.z + Math.cos(a) * r]; }, (x, z) => over(g, x, z, o.y) + 0.05, 22, 18, [0.012, 0.012]);
  let jet = null, straw = 0, opened = false;
  try {
    g.events.push({ type: 'inhale', at: o, dur: lead });
    yield* windUp(g, f, 'Blast', lead, { track: 0, each: (dt, u) => {
      if (!opened && u > 0.32) { opened = true; f.open = OPEN; gate(g, f); }
      if (!opened) return;
      const m = at(f, 'mouth'), x = f.pos.x - P.pos.x, z = f.pos.z - P.pos.z, d = Math.hypot(x, z) || 1, k = Math.min(1, (u - 0.32) * 5);
      if (P.alive && P.state !== 'dodge' && d > 1.4 * s && d < 12 && Math.abs(turn(Math.atan2(-x, -z) - yaw)) < 1.0 && !hidden()) P.blown.set((x / d) * BLAST.pull * k, 0, (z / d) * BLAST.pull * k);
      if ((straw -= dt) < 0) {                                // air going in, and what it carries
        straw = 0.03;
        const a = yaw + (Math.random() - 0.5) * 1.5, r = 3 + Math.random() * 6, q = V(o.x + Math.sin(a) * r, o.y + 0.3 + Math.random() * 1.8, o.z + Math.cos(a) * r);
        g.fx.gust(q, Math.atan2(m.x - q.x, m.z - q.z), 1.6 + Math.random(), 0.34, '#ffdcae');
      }
      if (Math.random() < 0.5) g.fx.sparks(m, HOT, 2, 0.35);
      f.a.tint.value.set(1, 0.42, 0.1, 0.05 * u);
    } });
    mark.life = 0;
    jet = new Jet(g, { rise: 0.9 });
    g.events.push({ type: 'breath', at: at(f, 'mouth'), dur: burn });
    g.shake(o, 0.3);
    g.fx.shockwave(flat(g, ahead(f, 1.4 * s), 0.08), 3.4, 0.4, FIRE);
    let cool = 0, drop = 0.1;
    const from = V(0, 0, 0), dir = V(0, 0, 0);
    yield* wait(burn, (dt, u) => {
      from.copy(at(f, 'mouth'));
      for (let k = 0; k < 4; k++) {
        const a = yaw + half * (Math.random() * 1.7 - 0.85);
        dir.set(Math.sin(a), -0.16 - 0.10 * Math.random(), Math.cos(a)).normalize();
        jet.emit(Math.round(dt * 58), from, dir, { spread: 0.12, speed: 13.5, life: 0.62, size: 1.35 });
      }
      f.a.tint.value.set(1, 0.42, 0.1, 0.05 * (1 - u));
      g.cam.shake = Math.max(g.cam.shake, 0.08);
      if ((drop -= dt) < 0) {
        drop = 0.22;
        const a = yaw + half * (Math.random() * 1.6 - 0.8), r = 2.4 * s + Math.random() * (BLAST.R - 3 * s), p = flat(g, V(o.x + Math.sin(a) * r, o.y, o.z + Math.cos(a) * r), 0);
        if (rage || u > 0.5) burning(g, p, 0.9, 2.6);
        wreck(g, p, 1.4);
      }
      if ((cool -= dt) > 0) return;
      if (strike(g, f, BLAST.dmg, () => {
        const x = P.pos.x - o.x, z = P.pos.z - o.z, d = Math.hypot(x, z), y = P.pos.y - o.y;
        return d < Math.min(BLAST.R, 2 + 14 * u * burn) && y < 2.2 && y > -1.6 && Math.abs(turn(Math.atan2(x, z) - yaw)) < half + (P.a.radius / Math.max(d, 1)) * 0.5 && !hidden();
      })) cool = 0.9;
    });
  } finally {
    mark.life = 0;
    jet?.end();
    f.open = 0;
    f.a.tint.value.w = 0;
  }
  yield* spent(g, f, rage ? 2.8 : 3.6);
}

// a block of the floor, thrown
let blockGeo = null;
function blockMesh(hot) {
  if (!blockGeo) {
    blockGeo = new THREE.IcosahedronGeometry(1, 1);
    const p = blockGeo.attributes.position, seen = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
      if (!seen.has(k)) seen.set(k, 0.80 + 0.34 * Math.random());
      const q = seen.get(k), m = Math.max(Math.abs(p.getX(i)), Math.abs(p.getY(i)), Math.abs(p.getZ(i)));
      p.setXYZ(i, (p.getX(i) * q) / (0.45 + 0.55 * m), (p.getY(i) * q * 0.82) / (0.45 + 0.55 * m), (p.getZ(i) * q) / (0.45 + 0.55 * m));
    }
    blockGeo.computeVertexNormals();
  }
  const m = new THREE.Mesh(blockGeo, new THREE.MeshStandardMaterial({ color: '#a98d68', roughness: 0.95, flatShading: true, emissive: hot ? '#ff5a10' : '#000000', emissiveIntensity: hot ? 0.55 : 0 }));
  m.castShadow = true;
  return m;
}

function* hurl(g, f) {
  const s = size(f), P = g.player, R = 1.55, clip = f.a.anim.clip('Hurl'), lead = 1.35 * g.RD.lead * (f.rage ? 0.9 : 1), hit = clip.userData?.hit ?? 26 / 24, T = 0.62;
  g._cast(f, '擲柱');
  yield* about(g, f, 0.35);
  const rock = blockMesh(f.rage), dir = V(0, 0, 0);
  rock.visible = false;
  g.scene.add(rock);
  let mark = null, thrown = false;
  const dispose = () => { if (rock.parent) { g.scene.remove(rock); rock.material.dispose(); } if (mark) mark.life = 0; };
  try {
    let dug = false, to = null;
    const pick = 10 / 24 / hit, show = 0.62;
    yield* windUp(g, f, 'Hurl', lead, { track: 0.95, rate: 2.4, each: (dt, u) => {
      if (u > pick && !dug) {                                 // out it comes
        dug = true;
        rock.visible = true;
        const p = flat(g, at(f, 'grip'), 0.1);
        rubble(g, p, 10, 0.4);
        g.fx.sparks(p, DUST, 30, 1.4, { dust: true });
        g.events.push({ type: 'stomp', at: p });
        g.shake(p, 0.16);
      }
      if (dug) { const b = at(f, 'grip'); rock.position.copy(b); rock.scale.setScalar(0.52 * s * Math.min(1, (u - pick) * 9 + 0.35)); rock.rotation.set(u * 2, u, 0); }
      if (u > show && !mark) { to = flat(g, P.pos.clone().addScaledVector(P.vel, 0.25)); mark = g.fx.target(to, R, (1 - show) * lead + T); }
    } });
    const from = rock.position.clone(), end = to.clone().setY(to.y + 0.35);
    thrown = true;
    g.events.push({ type: 'swing', at: from.clone(), kind: 'foe' });
    let t = 0;
    g.zone({
      update(dt) {
        t += dt;
        const u = Math.min(1, t / T);
        rock.position.lerpVectors(from, end, u);
        rock.position.y += 4 * 0.7 * u * (1 - u);
        rock.rotation.x += dt * 9;
        rock.rotation.z += dt * 5;
        g.fx.sparks(rock.position, f.rage ? FIRE : DUST, 2, 0.4, { dust: !f.rage });
        if (u < 1) return g.mode === 'play';
        rubble(g, end, 16, 0.6);
        pound(g, f, to, R, 0.8);
        if (f.rage) burning(g, to, 1.3, 3.2);
        if (f.alive) strike(g, f, 19, (H) => Math.hypot(H.pos.x - to.x, H.pos.z - to.z) < R + H.a.radius * 0.5 && Math.abs(H.pos.y - to.y) < 1.6, to);
        return false;
      },
      dispose,
    });
  } finally { if (!thrown) dispose(); }
  yield* wait(0.8);
}

const STACKS = ['stack1', 'stack2', 'stack3'];
function* mortar(g, f) {
  const n = f.rage ? 11 : 7, gap = f.rage ? 0.17 : 0.22, clip = f.a.anim.clip('Mortar'), hit = clip.userData?.hit ?? 0.55;
  g._cast(f, '煙囪齊射');
  yield* about(g, f, 0.3);
  const shot = f.a.anim.play('Mortar', { speed: 1, fade: 0.2, hold: true });
  yield* wait(hit);
  bombard(g, f, { n, R: 1.45, T: 1.45 * Math.max(0.8, g.RD.lead), gap, dmg: 15, color: FIRE, spark: HOT });
  for (let k = 0; k < n; k++) {
    const p = at(f, STACKS[k % 3]);
    g.fx.sparks(p, k % 2 ? HOT : FIRE, 16, 1.9);
    g.fx.sparks(p, '#4a403a', 12, 1.3, { dust: true });
    g.events.push({ type: 'cough', at: p });
    g.cam.shake = Math.max(g.cam.shake, 0.07);
    lob(g, p, f.yaw);
    yield* wait(gap, () => { if (shot.t > 38 / 24) shot.t -= 16 / 24; });
  }
  shot.t = Math.max(shot.t, 43 / 24);
  yield* wait(Math.max(0.1, clip.duration - shot.t));
}

// a gout of slag on its way up and out of sight
function lob(g, from, yaw) {
  let t = 0;
  const v = V(Math.sin(yaw) * 3 + Math.random() - 0.5, 13, Math.cos(yaw) * 3 + Math.random() - 0.5), p = from.clone();
  g.zone({ update(dt) { t += dt; p.addScaledVector(v, dt); g.fx.sparks(p, HOT, 3, 0.3); return t < 0.55; } });
}

function* leap(g, f) {
  let mark = null;
  try {
    const s = size(f), R = 2.0 * s, to = landing(g, f, 0, 2.2, 1.3 * s);
    f.a.anim.play('Jump', { to: 13 / 24, speed: 0.9, fade: 0.15, hold: true });
    g._cast(f, '隕山');
    yield* wait(0.55, (dt) => face(g, f, 5, dt, Math.atan2(to.x - f.pos.x, to.z - f.pos.z)));
    const o = f.pos.clone(), L = Math.hypot(to.x - o.x, to.z - o.z), T = 0.9 + L * 0.035;
    mark = g.fx.target(to.clone().setY(over(g, to.x, to.z, to.y) + 0.05), R, T);
    f.takeWing();
    pound(g, f, flat(g, o.clone()), 1.4, 0.5);
    const c = f.a.anim.clip('Jump'), top = 2.6 + L * 0.1, yaw = Math.atan2(to.x - o.x, to.z - o.z), shot = f.a.anim.play('Jump', { from: 13 / 24, speed: 0, fade: 0.1, hold: true });
    yield* wait(T, (dt, u) => {
      const y = o.y + (to.y - o.y) * u + 4 * top * u * (1 - u);
      f.fly.set((o.x + (to.x - o.x) * u - f.pos.x) / dt, (y - f.pos.y) / dt, (o.z + (to.z - o.z) * u - f.pos.z) / dt);
      shot.t = Math.min(c.duration, (13 + 13 * u) / 24);
      if (L > 1) face(g, f, 7, dt, yaw);
      if (Math.random() < 0.6) g.fx.sparks(at(f, 'mouth'), FIRE, 2, 0.5);
    });
    f.pos.copy(to);
    f.touchDown();
    mark.life = 0;
    f.a.anim.play('Jump', { from: 27 / 24, speed: 0.9, fade: 0.05, hold: true });
    pound(g, f, flat(g, f.pos.clone()), R, 1.5);
    g.quake(f, f.pos.clone(), { R: 7.5, time: 0.8, dmg: 14, color: FIRE });
    strike(g, f, 24, (P) => Math.hypot(P.pos.x - f.pos.x, P.pos.z - f.pos.z) < R + P.a.radius * 0.5 && P.pos.y - f.pos.y < 1.4);
    yield* wait(1.0);
  } finally {
    if (mark) mark.life = 0;
    if (f.state === 'fly' && f.alive) f.touchDown();
  }
}

const WHEEL = { n: 3, R: 9.5, w: 0.42, T: 6.2, turn: 0.52, dmg: 14 };
function* sun(g, f) {
  const s = size(f), P = g.player, S = WHEEL, clip = f.a.anim.clip('Sun'), hit = clip.userData?.hit ?? 0.63, lead = 1.35 * g.RD.lead, way = Math.random() < 0.5 ? 1 : -1;
  g._cast(f, '日輪');
  yield* about(g, f, 0.3);
  const o = f.pos.clone(), r0 = 1.5 * s, a0 = f.yaw + Math.PI / S.n;                          // (none of them starts on the hero)
  const mark = g.fx.fan(o, lead, Array.from({ length: S.n }, (_, k) => a0 + (k * 2 * Math.PI) / S.n), r0, S.R, S.w, (x, z) => over(g, x, z, o.y) + 0.06);
  const jets = [];
  try {
    const shot = yield* windUp(g, f, 'Sun', lead, { track: 0 });
    mark.life = 0;
    f.open = OPEN;
    pound(g, f, flat(g, ahead(f, 0.8 * s)), 1.8, 1.2);
    gate(g, f);
    g.fx.shockwave(flat(g, o.clone(), 0.08), S.R, 0.6, HOT);
    g.events.push({ type: 'breath', at: o, dur: S.T });
    for (let k = 0; k < S.n; k++) jets.push(new Jet(g, { rise: 1.6 }));
    const dir = V(0, 1, 0), p = V(0, 0, 0);
    let a = a0, cool = 0, glow = 0;
    f.wheel = { o, n: S.n, a };                               // (where the spokes are: for whoever wants to keep between them)
    yield* wait(S.T, (dt, u) => {
      if (shot.t > 63 / 24 && u < 0.9) shot.t -= 48 / 24;
      f.wheel.a = a += way * S.turn * Math.min(1, u * 8) * (f.rage ? 1.15 : 1) * dt;
      const R = S.R * Math.min(1, u * 9);
      jets.forEach((j, k) => {
        const b = a + (k * 2 * Math.PI) / S.n;
        for (let q = 0; q < 5; q++) {
          const r = r0 + (R - r0) * Math.random(), c = (Math.random() - 0.5) * 0.5;
          p.set(o.x + Math.sin(b) * r + Math.cos(b) * c, 0, o.z + Math.cos(b) * r - Math.sin(b) * c).setY(over(g, p.x, p.z, o.y) + 0.1);
          if (Math.abs(p.y - o.y) < 1.5) j.emit(Math.random() < dt * 118 ? 1 : 0, p, dir, { spread: 0.25, speed: 2.1, life: 0.5, size: 0.85 });
        }
      });
      if ((glow -= dt) < 0) { glow = 0.12; for (let k = 0; k < S.n; k++) { const b = a + (k * 2 * Math.PI) / S.n; for (const r of [2.6, 4.6, 6.6, 8.6]) if (r < R) g.fx.decal(flat(g, V(o.x + Math.sin(b) * r, o.y, o.z + Math.cos(b) * r)), 0.9, 0.5, FIRE, { opacity: 0.3 }); } }
      g.cam.shake = Math.max(g.cam.shake, 0.035);
      if ((cool -= dt) > 0 || !P.alive) return;
      const x = P.pos.x - o.x, z = P.pos.z - o.z, d = Math.hypot(x, z);
      if (d < r0 || d > R + 0.2 || P.pos.y - over(g, P.pos.x, P.pos.z, P.pos.y) > 0.65) return;
      for (let k = 0; k < S.n; k++) {
        const q = turn(Math.atan2(x, z) - a - (k * 2 * Math.PI) / S.n);
        if (Math.abs(q) < 1 && Math.abs(Math.sin(q)) * d < S.w + P.a.radius * 0.3 && strike(g, f, S.dmg, () => true)) { cool = 1.1; break; }
      }
    });
    f.open = 0;
    f.wheel = null;
    jets.forEach((j) => j.end());
    gate(g, f, 0.7);
    shot.t = Math.max(shot.t, 64 / 24);
    yield* wait(Math.max(0.1, clip.duration - shot.t));
  } finally { mark.life = 0; f.open = 0; f.wheel = null; jets.forEach((j) => j.end()); }
}

// rears up, doors thrown wide, every stack alight
function* bellow(g, f, { k = 1 } = {}) {
  const clip = f.a.anim.play('Wave', { speed: 1, fade: 0.25, hold: true }).clip;
  let ring = 0, called = false;
  yield* wait(clip.duration, (dt, u) => {
    if (u > 0.29 && !called) { called = true; g.events.push({ type: 'bellow', at: at(f, 'head'), k }); gate(g, f); f.open = OPEN; }
    if (u > 0.8) f.open = 0;
    if (u < 0.3 || u > 0.78) return;
    g.cam.shake = Math.max(g.cam.shake, 0.10);
    if ((ring += dt) > 0.15) {
      ring = 0;
      g.fx.shockwave(flat(g, f.pos.clone(), 0.08), 7, 0.6, FIRE);
      for (const b of STACKS) { g.fx.sparks(at(f, b), HOT, 9, 1.5); g.fx.sparks(at(f, b), '#4a403a', 6, 1.2, { dust: true }); }
      g.fx.sparks(at(f, 'mouth'), FIRE, 14, 1.4);
    }
  });
  f.open = 0;
}

// its fires: the beacon on the tower and the three stacks burn for as long as it stands
function kindle(g, f) {
  const lit = [['beacon', 0.95, 0.62], ['stack1', 0.62, 0.34], ['stack2', 0.52, 0.32], ['stack3', 0.45, 0.28]].map(([b, h, w]) => { const on = f.a.model.getObjectByName(b); return on && g.flames.add({ on, h: h * size(f), w: w * size(f), k: 0 }); }).filter(Boolean);
  let t = 0;
  g.zone({ update(dt) { t += dt; for (const h of lit) h.k = f.alive ? Math.min(1, t * 0.8) : Math.max(0, h.k - dt * 0.7); return f.alive || lit.some((h) => h.k > 0); }, dispose: () => lit.forEach((h) => g.flames.remove(h)) });
}

// the floor heaves; fists first, it climbs out of what is under it
function* enter(g, f) {
  const s = size(f), to = landing(g, f, 7, 9.5, 1.4 * s), P = g.player, deep = 3.6 * s;
  f.invuln = 6;
  f.pos.copy(to);
  f.touchDown();
  f.yaw = Math.atan2(P.pos.x - to.x, P.pos.z - to.z);
  f.takeWing();
  f.pos.y = to.y - deep;
  f.buried = f.climbing = true;                                            // (nobody can aim at it yet)
  try {
    f.a.anim.play('Jump', { from: 19 / 24, speed: 0, fade: 0, hold: true });
    const T = 1.5;
    let next = 0;
    g.fx.decal(flat(g, to.clone()), 2.2 * s, T + 1.6, '#ff6a1c', { opacity: 0.55 });
    yield* wait(T, (dt, u) => {                               // the warning: it is under there
      if ((next -= dt) > 0) return;
      next = 0.24 - 0.12 * u;
      const a = Math.random() * 6.3, r = Math.random() * 1.8 * s, p = flat(g, V(to.x + Math.sin(a) * r, to.y, to.z + Math.cos(a) * r), 0.1);
      g.fx.sparks(p, DUST, 16, 1.0 + u, { dust: true });
      g.fx.sparks(p, FIRE, 8, 1.2 + u);
      if (Math.random() < 0.45) rubble(g, p, 3, 0.3);
      g.events.push({ type: 'stomp', at: p });
      g.shake(to, 0.12 + 0.12 * u);
    });
    f.buried = false;
    pound(g, f, flat(g, to.clone()), 2.4 * s, 1.4);
    rubble(g, to.clone().setY(to.y + 0.5), 22, 1.2);
    g.events.push({ type: 'blast', at: to });
    const shot = f.a.anim.play('Jump', { from: 19 / 24, speed: 0, fade: 0, hold: true });
    yield* wait(0.75, (dt, u) => {
      const y = to.y - deep + (deep + 0.9) * Math.sin(u * Math.PI * 0.62) / Math.sin(0.62 * Math.PI) - 0.9 * u * u;
      f.fly.set(0, (y - f.pos.y) / dt, 0);
      shot.t = (19 + 8 * u * u) / 24;
      if (Math.random() < 0.7) g.fx.sparks(flat(g, to.clone(), 0.2), DUST, 10, 1.8, { dust: true });
    });
    f.pos.copy(to);
    f.touchDown();
    f.climbing = false;
    f.a.anim.play('Jump', { from: 27 / 24, speed: 0.9, fade: 0.05, hold: true });
    pound(g, f, flat(g, to.clone()), 2.2 * s, 1.5);
    kindle(g, f);
    yield* wait(0.8);
    f.invuln = 0;
    yield* bellow(g, f);
  } finally { f.invuln = 0; f.buried = f.climbing = false; if (f.state === 'fly' && f.alive) { f.pos.copy(to); f.touchDown(); } }
}

const move = (play, o = {}) => ({ run: (g, f) => perform(g, f, () => play(g, f, o.with)), ...o });

export const COLOSSUS = {
  id: 'colossus', name: '熔爐巨像', title: '餘燼遺跡之心・熔爐巨像', role: '遺跡首領', monster: true, lord: true,
  url: 'assets/game/monsters/colossus_lod1.glb', lod: 'assets/game/monsters/colossus_lod1.glb', shading: 'pbr',
  scale: 1.2, stands: 2.7, radius: 0.95, body: [[0.30, 0.80], [-0.35, 0.72]],
  gait: { walk: 1.15, run: 3.6, walkStride: 1.03, runStride: 2.30 }, turn: 2.2, hold: 1.4, hp: 1.2, lies: 4.4, ring: FIRE, stun: HOT,
  hint: '爐門打開時傷害加倍；它吸氣時往外跑或躲到柱子後；日輪轉起來就跟著繞',
  enter: 'enter', roar: 'roar',
  moves: {
    enter: move(enter),
    roar: move(bellow, { with: { k: 1.2 } }),
    smash: move(smash, { w: 6, cool: 1.4, rest: 0.95, works: (S) => S.edge < 1.6 && S.off < 1.0 && S.dy < 1.8 }),
    sweep: move(sweep, { w: 6, cool: 2.2, rest: 1.0, works: (S) => S.edge < 2.2 && S.off < 1.7 && S.dy < 1.8 }),
    quake: move(quake, { w: 5, cool: 7, rest: 1.2, works: (S) => S.edge < 5 && S.off < 1.4 && Math.abs(S.dy) < 1.4 }),
    blast: move(blast, { w: 6, cool: 12, rest: 0.8, works: (S) => S.dist < 10 && S.clear && Math.abs(S.dy) < 1.4 }),
    hurl: move(hurl, { w: 5, cool: 5, rest: 1.0, works: (S) => S.dist > 3.5 && S.dist < 17 && S.clear }),
    mortar: move(mortar, { w: 4, cool: 11, rest: 1.0, works: (S) => S.dist < 18 }),
    leap: move(leap, { w: 6, cool: 4, rest: 1.4, works: (S) => S.stuck || S.dist > 10 }),
    sun: move(sun, { w: 6, cool: 17, rest: 1.0, works: (S) => S.rage && S.dist < 9 && Math.abs(S.dy) < 1.2 }),
  },
  // the fire goes out of it, and with the fire what held it together
  fall(g, f) {
    f.open = 0;
    f.a.anim.play('Fall', { fade: 0.2, speed: 1, hold: true });
    g.events.push({ type: 'bellow', at: at(f, 'head'), k: 0.6 });
    let t = 0, k = 0;
    g.zone({ update(dt) {
      t += dt;
      if (t < 0.7 && Math.random() < 0.7) g.fx.sparks(at(f, 'mouth'), FIRE, 8, 1.6);
      if (t > 0.85 && !f.thud) { f.thud = true; const p = flat(g, ahead(f, 1.0 * size(f)), 0.15); g.fx.sparks(p, DUST, 70, 2.2, { dust: true }); rubble(g, p, 14, 0.9); g.fx.shockwave(p, 5, 0.6, DUST); g.events.push({ type: 'stomp', at: p }); g.shake(p, 0.5); }
      if (t > 1.2 && t < 4.4 && (k -= dt) < 0) { k = 0.16; const b = at(f, ['mouth', 'stack1', 'stack2', 'chest', 'beacon'][Math.floor(Math.random() * 5)]); g.fx.sparks(b, '#5a504a', 7, 0.7, { dust: true }); if (Math.random() < 0.3) { rubble(g, b, 2, 0.25); g.events.push({ type: 'crumble', at: b }); } }
      return t < 6;
    } });
  },
};
