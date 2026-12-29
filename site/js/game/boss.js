// The bosses' newer specials (ai.js picks them; the leap, the barrage, the orb ring and the pools are in
// main.js). Each marks the ground first, for long enough to read, and has its own way out:
//   sweep  mecha: a cutting beam swings across a wedge, slanting down from the gun - dodge through it, stand
//          behind something solid, step out of the wedge, or get in close under it. Enraged: and back again
//   rush   mecha: a thruster charge down a marked lane - step aside; bait it into a wall and it stuns itself.
//          Enraged: a second one straight after (not after a crash)
//   star   witch: three crossing lanes burst into walls of light - stand between them. Enraged: three more
//          through the first ones' gaps
//   hunt   witch: slow orbs that home in on the hero - outrun, dodge through, or strike / shoot them down
// Each returns how long it keeps the boss busy (s), or 0 when it cannot be done from here (nothing started).
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';

export const SWEEP = { dmg: 18, warn: 0.95, time: 1.15, arc: 1.95, r0: 3, past: 2.5, r1: 13, pause: 0.3 };
export const RUSH = { dmg: 22, warn: 0.75, again: 0.55, speed: 17, max: 13, stun: 1.9 };
export const STAR = { dmg: 16, warn: 1.1, L: 7, W: 1.15, second: 0.75, up: 3 };
export const HUNT = { dmg: 10, n: 3, rageN: 4, speed: 4.2, turn: 1.5, life: 5.5, gap: 0.28, r: 0.26 };

const UP = new THREE.Vector3(0, 1, 0), RED = '#ff3b24', VIOLET = '#c78bff';
const glow = (color, opacity) => {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
  m.userData.outlineParameters = NO_OUTLINE;
  return m;
};
const dispose = (scene, obj) => {
  scene.remove(obj);
  obj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
};
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const busy = (g, f) => f.alive && g.mode === 'play' && f.state === 'channel';

export function sweep(g, f) {
  const P = g.player, rage = !!f.rage, warn = SWEEP.warn * (rage ? 0.8 : 1), time = SWEEP.time * (rage ? 0.85 : 1);
  const mid = Math.atan2(P.pos.x - f.pos.x, P.pos.z - f.pos.z), side = Math.random() < 0.5 ? -1 : 1;
  // it comes down to the ground a little way past the hero: low enough there to catch even a chibi
  const R1 = Math.min(Math.max(Math.hypot(P.pos.x - f.pos.x, P.pos.z - f.pos.z) + SWEEP.past, 6.5), SWEEP.r1);
  const total = warn + time + (rage ? SWEEP.pause + time : 0), clip = f.a.move, aim = (clip.userData?.hit ?? 0.45 * clip.duration) - 0.12;  // (just before the recoil)
  // the gun comes up during the warning and stays up while the beam burns
  f.channel(total + 0.15, clip.name, 1);
  f.a.anim.play(clip.name, { to: aim, speed: aim / warn, fade: 0.15, hold: true });
  const h = (x, z) => g.ground(x, z, f.pos.y) + 0.05;
  // the wedge fills from the side the beam starts on, at the pace of the warning
  const mark = g.fx.area(f.pos, warn, (u, v) => {
    const a = mid + side * SWEEP.arc * (u - 0.5), r = SWEEP.r0 + (R1 - SWEEP.r0) * v;
    return [f.pos.x + Math.sin(a) * r, f.pos.z + Math.cos(a) * r];
  }, h, 40, 12, [0.006, 0.012], RED, 0.7);
  const beam = new THREE.Group();
  beam.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8), glow('#fff2d8', 1)), new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 1, 10), glow('#ff6a3a', 0.5)));
  beam.visible = false;
  g.scene.add(beam);
  g.events.push({ type: 'charge', at: f.pos.clone() });
  g._cast(f, '掃射光束');
  let t = 0, lit = 0, fx = 0;
  const cut = [false, false], at = f.pos.clone(), from = new THREE.Vector3(), to = new THREE.Vector3(), dir = new THREE.Vector3(), q = new THREE.Vector3();
  g.zone({
    update: (dt) => {
      if (!busy(g, f)) return false;
      t += dt;
      fx += dt;
      from.copy(f.a.bonePos('handR', 0.8)).add(q.set(Math.sin(f.yaw), 0.05, Math.cos(f.yaw)).multiplyScalar(1.1));  // the muzzle
      if (t < warn) {
        f.yaw += angle(mid - side * SWEEP.arc / 2 - f.yaw) * (1 - Math.exp(-9 * dt));
        if (fx > 0.05) { fx = 0; g.fx.sparks(from, '#ff8a5a', 3, 0.35); }
        return true;
      }
      // where along the wedge: once across, and (enraged) after a breath back again
      const s = t - warn, pass = s < time + SWEEP.pause / 2 ? 0 : 1;
      const u = pass ? 1 - (s - time - SWEEP.pause) / time : s / time;
      if (u < 0 || (u > 1 && !rage)) return false;
      beam.visible = u <= 1;
      if (!beam.visible) return true;
      if (lit <= pass) { lit = pass + 1; g.events.push({ type: 'laser', at: f.pos.clone(), dur: time }); g.cam.shake = Math.max(g.cam.shake, 0.08); }
      const a = mid + side * SWEEP.arc * (u - 0.5);
      f.yaw = a;
      to.set(at.x + Math.sin(a) * R1, 0, at.z + Math.cos(a) * R1);
      to.y = g.ground(to.x, to.z, f.pos.y);
      dir.subVectors(to, from);
      const full = dir.length();
      dir.divideScalar(full);
      let L = 0.1;
      while (L < full && !g.level.solidAt(from.x + dir.x * L, from.y + dir.y * L, from.z + dir.z * L, 0)) L += 0.12;
      L = Math.min(L, full);
      beam.position.copy(from).addScaledVector(dir, L / 2);
      beam.quaternion.setFromUnitVectors(UP, dir);
      beam.scale.set(1 + 0.25 * Math.sin(g.time * 70), L, 1 + 0.25 * Math.sin(g.time * 70));
      q.copy(from).addScaledVector(dir, L - 0.05);
      if (fx > 0.04) {
        fx = 0;
        g.fx.sparks(q, '#ffb070', 7, 1);
        g.fx.decal(new THREE.Vector3(q.x, g.ground(q.x, q.z, q.y) + 0.045, q.z), 0.2, 1.1, '#ff7a3a', { opacity: 0.5 });
        for (const kind of g.props.blast(q.x, q.y, q.z, 0.4)) g._broke(kind);
        if (g.braziers.blast(q.x, q.y, q.z, 0.3)) g.events.push({ type: 'topple', at: q.clone() });
      }
      // the hero: near the beam's line on the ground plan, and tall enough for its height there
      if (cut[pass] || !P.alive) return true;
      const flat = Math.hypot(dir.x, dir.z), px = P.pos.x - from.x, pz = P.pos.z - from.z;
      const along = (px * dir.x + pz * dir.z) / flat, off = Math.abs(px * dir.z - pz * dir.x) / flat;
      const y = from.y + (dir.y / flat) * along;
      if (along < 0 || along / flat > L + P.a.radius || off > P.a.radius + 0.1 || y < P.pos.y - 0.15 || y > P.pos.y + Math.max(P.a.height, 1.35)) return true;
      if (P.state === 'dodge') { g._evade(P); return true; }
      cut[pass] = true;
      if (P.wardT > 0) g.events.push({ type: 'block', at: P.a.bonePos('chest', 0.6) });
      else g._damage(P, f, new THREE.Vector3(px / Math.hypot(px, pz), 0, pz / Math.hypot(px, pz)), SWEEP.dmg);
      return true;
    },
    dispose: () => { mark.life = 0; dispose(g.scene, beam); },
  });
  return total;
}

// how far the mecha can charge along (dx, dz): { L, crash } - crash: something solid ends it
function lane(g, f, dx, dz, max) {
  let y = f.pos.y;
  for (let L = 0.4; L < max; L += 0.3) {
    const x = f.pos.x + dx * L, z = f.pos.z + dz * L, to = g.ground(x, z, y);
    if (g.level.isLava(x, z, y) || to < y - 1.2) return { L: L - 1.2, crash: false };  // stop short of a brink
    if (g.level.solidAt(x, Math.max(y, to) + 0.9, z, f.a.radius * 0.55)) return { L: L - 0.3, crash: true };
    y = to;
  }
  return { L: max, crash: false };
}

export function rush(g, f, again = f.rage) {
  const P = g.player, dx0 = P.pos.x - f.pos.x, dz0 = P.pos.z - f.pos.z, d = Math.hypot(dx0, dz0) || 1, dx = dx0 / d, dz = dz0 / d;
  const { L, crash } = lane(g, f, dx, dz, Math.min(Math.max(d + 3.5, 7), RUSH.max));
  if (L < Math.min(5, d - 1)) return 0;
  const warn = again === 'second' ? RUSH.again : RUSH.warn, W = f.a.radius * 2 + 0.5, x0 = f.pos.x, z0 = f.pos.z;
  f.yaw = Math.atan2(dx, dz);
  f.channel(warn + 0.2, 'Jump', 0);
  f.a.anim.play('Jump', { from: 9 / 24, speed: 0, fade: 0.15, hold: true });  // crouched, arms swept back
  const mark = g.fx.area(f.pos, warn, (u, v) => [x0 + dx * L * u + dz * W * (v - 0.5), z0 + dz * L * u - dx * W * (v - 0.5)],
    (x, z) => g.ground(x, z, f.pos.y) + 0.05, Math.ceil(L * 2), 4, [0.09 / L, 0.05]);
  g.events.push({ type: 'charge', at: f.pos.clone() });
  g._cast(f, '推進衝撞');
  let t = 0, go = false, hit = false, fx = 0;
  g.zone({
    update: (dt) => {
      if (!f.alive || g.mode !== 'play') return false;
      t += dt;
      fx += dt;
      const back = f.pos.clone().addScaledVector(new THREE.Vector3(dx, 0, dz), -f.a.radius).setY(f.pos.y + f.a.height * 0.45);
      if (!go) {
        if (f.state !== 'channel') return false;
        if (fx > 0.05) { fx = 0; g.fx.sparks(back, '#ff9a4a', 4, 0.5); }
        if (t < warn) return true;
        go = true;
        f._set('skill');
        f.skillDur = L / RUSH.speed;
        f.skillVel = new THREE.Vector3(dx * RUSH.speed, 0, dz * RUSH.speed);
        f.lean = 0.35;
        g.events.push({ type: 'rush', at: f.pos.clone() });
      } else if (f.state !== 'skill') {  // arrived (or was thrown out of it by the lava)
        f.lean = 0;
        f.vel.multiplyScalar(0.2);
        if (crash && f.state === 'move') stagger(g, f, dx, dz);
        else if (again && again !== 'second') g.later(0.3, () => { if (f.alive && f.state === 'move') rush(g, f, 'second'); });
        return false;
      }
      if (fx > 0.03) {
        fx = 0;
        g.fx.sparks(back, '#ff9a4a', 8, 0.9);
        g.fx.sparks(f.pos.clone().setY(f.pos.y + 0.1), '#cbb497', 5, 1, { dust: true });
        for (const kind of g.props.blast(f.pos.x, f.pos.y, f.pos.z, f.a.radius + 0.4)) g._broke(kind);
        if (g.braziers.blast(f.pos.x, f.pos.y, f.pos.z, f.a.radius + 0.4)) g.events.push({ type: 'topple', at: f.pos.clone() });
      }
      const px = P.pos.x - f.pos.x, pz = P.pos.z - f.pos.z, pd = Math.hypot(px, pz) || 1;
      if (hit || !P.alive || pd > f.a.radius + P.a.radius + 0.25 || Math.abs(P.pos.y - f.pos.y) > f.a.height * 0.6) return true;
      if (P.state === 'dodge') { g._evade(P); return true; }
      hit = true;
      g._damage(P, f, new THREE.Vector3(px / pd, 0, pz / pd), RUSH.dmg);
      return true;
    },
    dispose: () => { mark.life = 0; f.lean = 0; },
  });
  return warn + L / RUSH.speed + (again && again !== 'second' && !crash ? 1.6 : 0);
}

// into the wall: it reels, open to blows for a couple of seconds
function stagger(g, f, dx, dz) {
  const at = f.pos.clone().add(new THREE.Vector3(dx, 0, dz).multiplyScalar(f.a.radius)).setY(f.pos.y + f.a.height * 0.5);
  f.channel(RUSH.stun, 'Hit', 0.5);
  f.stunT = RUSH.stun;
  f.stunColor = '#ffe08a';
  g.fx.sparks(at, '#ffd08a', 50, 1.8);
  g.fx.sparks(at.clone().setY(f.pos.y + 0.2), '#cbb497', 40, 1.6, { dust: true });
  g.fx.shockwave(f.pos.clone().setY(f.pos.y + 0.08), 2.6, 0.35, '#cbb497');
  g.cam.shake = Math.max(g.cam.shake, 0.3);
  g.stats.crashes = (g.stats.crashes || 0) + 1;
  g.events.push({ type: 'crash', at });
}

export function star(g, f) {
  const P = g.player, c = P.pos.clone(), turn = Math.random() * Math.PI, warn = STAR.warn * (f.rage ? 0.9 : 1);
  f.channel(0.9, 'Wave', 1.1);
  g._cast(f, '六芒星陣');
  const set = (offset) => {
    const lanes = [0, 1, 2].map((k) => turn + offset + (k * Math.PI) / 3);
    const marks = lanes.map((a) => {
      const sx = Math.sin(a), sz = Math.cos(a);
      return g.fx.area(c, warn, (u, v) => {
        const l = STAR.L * (2 * u - 1), w = STAR.W * (v - 0.5);
        return [c.x + sx * l + sz * w, c.z + sz * l - sx * w];
      }, (x, z) => g.ground(x, z, c.y + 0.6) + 0.05, 28, 3, [0.006, 0.07], VIOLET);
    });
    g.events.push({ type: 'rune', at: c.clone() });
    g.later(warn, () => {
      for (const m of marks) m.life = 0;
      if (!f.alive || g.mode !== 'play') return;
      for (const a of lanes) g.fx.curtain(c, a, STAR.L, STAR.up, 0.6, '#a24bff', (x, z) => g.ground(x, z, c.y + 0.6));
      g.events.push({ type: 'starburst', at: c.clone() });
      g.cam.shake = Math.max(g.cam.shake, 0.16);
      let T = 0;  // the light burns for a moment; one hit at most
      g.zone({ update: (dt) => {
        T += dt;
        if (!P.alive || !f.alive) return false;
        const x = P.pos.x - c.x, z = P.pos.z - c.z, d = Math.hypot(x, z);
        const inside = d < STAR.L + 0.2 && P.pos.y - c.y < STAR.up && P.pos.y - c.y > -2
          && lanes.some((a) => Math.abs(x * Math.cos(a) - z * Math.sin(a)) < STAR.W / 2 + P.a.radius * 0.35);
        if (inside && P.state === 'dodge') g._evade(P);
        else if (inside) {
          g._damage(P, f, d > 0.1 ? new THREE.Vector3(x / d, 0, z / d) : new THREE.Vector3(0, 0, 1), STAR.dmg);
          return false;
        }
        return T < 0.22;
      } });
    });
  };
  set(0);
  if (f.rage) g.later(STAR.second, () => { if (f.alive && g.mode === 'play') set(Math.PI / 6); });
  return 0.9;
}

export function hunt(g, f) {
  const P = g.player, n = f.rage ? HUNT.rageN : HUNT.n, speed = HUNT.speed * (f.rage ? 1.12 : 1);
  f.channel(0.55 + n * HUNT.gap, 'Wave', 0.8);
  g._cast(f, '追魂法球');
  for (let i = 0; i < n; i++) g.later(0.45 + i * HUNT.gap, () => {
    if (!busy(g, f)) return;
    const pos = f.a.bonePos('chest', 0.5).setY(f.pos.y + Math.min(f.a.height * 0.75, 2));
    const yaw = Math.atan2(P.pos.x - pos.x, P.pos.z - pos.z) + (i - (n - 1) / 2) * 0.75;
    seeker(g, f, { pos, yaw, out: f.a.radius + 0.3, speed, turn: HUNT.turn, life: HUNT.life, r: HUNT.r, dmg: HUNT.dmg, phase: i });
  });
  return 0.55 + n * HUNT.gap;
}

// a glowing orb let go at `pos` toward `yaw` that bends after the hero, no faster than `turn` (rad/s): gone when it
// meets them, a wall, a dodge, a blow or shot of theirs (popHunters), or its time is up
export function seeker(g, f, { pos, yaw, out = 0, speed, turn, life, r, dmg, color = VIOLET, body = color === VIOLET ? '#a24bff' : color, core = '#f4e6ff', phase = 0, fox = false, skin = null }) {
  const P = g.player, dir = new THREE.Vector3(Math.sin(yaw), 0.25, Math.cos(yaw)).normalize(), obj = new THREE.Group();
  pos.addScaledVector(dir, out);
  if (skin) obj.add(skin);                                    // (a body of its own, shared: the crab's bubbles)
  else obj.add(new THREE.Mesh(new THREE.SphereGeometry(r / 2, 16, 12), glow(core, 1)), new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), glow(body, 0.55)));
  let fire = null;
  if (fox) {                                                 // fox-fire: a real blue flame ('red': an orange one) round a pale heart (light alone is lost against a bright sky)
    const [heart, halo] = obj.children, foot = new THREE.Object3D();
    heart.material.blending = halo.material.blending = THREE.NormalBlending;
    heart.material.color.set(fox === 'red' ? '#fff0c8' : '#e4f6ff');
    halo.material.color.set(fox === 'red' ? '#ff4a16' : '#2f7dff');
    foot.position.y = -r * 1.15;
    obj.add(foot);
    fire = g.flames.add({ on: foot, h: r * 5.2, w: r * 2.6, fox: fox !== 'red' });
  }
  g.scene.add(obj);
  g.events.push(skin ? { type: 'bubble', at: pos.clone() } : { type: 'shoot', kind: 'orb', team: 'foe', at: pos.clone() });
  const orb = { pos, gone: false };
  g.hunters.push(orb);
  let t = 0, trail = 0;
  const want = new THREE.Vector3(), axis = new THREE.Vector3();
  g.zone({
    update: (dt) => {
      t += dt;
      if (orb.gone || !f.alive || g.mode !== 'play' || t > life) return false;
      want.copy(P.a.bonePos('chest', 0.6)).sub(pos).normalize();
      const off = dir.angleTo(want);
      if (off > 1e-3) dir.applyAxisAngle(axis.crossVectors(dir, want).normalize(), Math.min(off, turn * dt)).normalize();
      pos.addScaledVector(dir, speed * dt);
      obj.position.copy(pos);
      obj.scale.setScalar(Math.min(1, t * 5, (life - t) * 2 + 0.2) * (1 + 0.12 * Math.sin(g.time * 14 + phase)));
      if ((trail += dt) > 0.05) { trail = 0; g.fx.sparks(pos, color, 2, 0.2); }
      if (g.level.solidAt(pos.x, pos.y, pos.z, 0)) return false;
      if (P.alive && Math.hypot(P.pos.x - pos.x, P.pos.z - pos.z) < P.a.radius + r && pos.y > P.pos.y - 0.2 && pos.y < P.pos.y + P.a.height + 0.2) {
        if (P.state === 'dodge') g._evade(P);  // (a dodge through one bursts it)
        else if (P.wardT > 0) g.events.push({ type: 'block', at: pos.clone() });
        else g._damage(P, f, dir.clone().setY(0).normalize(), dmg);
        return false;
      }
      return true;
    },
    dispose: () => {
      orb.gone = true;
      if (fire) g.flames.remove(fire);
      g.hunters = g.hunters.filter((o) => o !== orb);
      g.fx.sparks(pos, color, 22, 0.9);
      if (skin) g.scene.remove(obj);
      else dispose(g.scene, obj);
    },
  });
}

// the hero's blow or shot bursts the hunting orbs `inside(pos)` picks out; true if any
export function popHunters(g, inside) {
  const popped = g.hunters.filter((o) => !o.gone && inside(o.pos));
  for (const o of popped) {
    o.gone = true;
    g.events.push({ type: 'pop', at: o.pos.clone() });
  }
  return popped.length > 0;
}

