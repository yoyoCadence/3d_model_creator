// 霜冕鹿王, the lord of the frost city (model: blender/build_stag.py). Its moves, how each is announced, and the way out:
//   gore     the crown swept through a wedge before it - step back, round it, or dodge
//   kick     both hind feet straight back, at whoever has got behind it
//   stomp    up on its hind legs, down with both hooves: lines of ice run out from them (three; enraged five) - stand between two;
//            and a short wave in the ground to jump
//   charge   head down, a long lane: side-step it. If it meets a pillar it knocks itself silly: that is the time to hit it
//            (enraged: twice)
//   lances   spears of ice form over its crown and let fly one after the other, each down the line it showed
//   aurora   walls of northern light come across the floor, each parted somewhere: go through the gap (or dodge through the wall)
//   nova     ice breaks out all round and under it: get clear
//   leap     the hero is out of reach: it bounds over and comes down on the marked circle
//   blizzard (enraged) spikes come up where the hero stands, again and again: keep moving
import * as THREE from 'three';
import { perform, wait, windUp, face, fwd, turn, strike, wreck, over, landing } from './lordkit.js';
import { shardMaterial } from './fx.js';
import { Aurora } from './ice.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ICE = '#8fdcff', PALE = '#e6f8ff', WARN = '#ff3b24';
const size = (f) => f.a.model.scale.x;
const flat = (g, at, up = 0.05) => at.setY(over(g, at.x, at.z, at.y) + up);
const low = (g, y) => (x, z) => over(g, x, z, y);
const call = (g, f, k = 1) => { g.events.push({ type: 'bugle', at: f.a.bonePos('head', 0.5), k }); };
const crown = (f, x = 0, y = 0.9, z = -0.1) => { const b = f.a.model.getObjectByName('head'), s = size(f); return b.getWorldPosition(V(0, 0, 0)).add(V(Math.cos(f.yaw) * x * s - Math.sin(f.yaw) * -z * s, y * s, -Math.sin(f.yaw) * x * s - Math.cos(f.yaw) * -z * s)); };
const chips = (g, at, n = 10, r = 0.4) => { const m = shardMaterial('#cfeefc', '#1c4a66'); g.fx.debris(at, m, n, r); g.events.push({ type: 'shatter', at }); };
const lane = (o, d, r0, r1, w) => (u, v) => { const r = r0 + (r1 - r0) * u, q = 2 * w * (v - 0.5); return [o.x + d.x * r + d.z * q, o.z + d.z * r - d.x * q]; };
function* about(g, f, T, rate = 4) { for (let t = 0, off = 1; t < T && off > 0.05;) { const dt = yield; t += dt; off = face(g, f, rate, dt); } }

function* gore(g, f) {
  const s = size(f), R = 3.0 * s, arc = 0.95, lead = 0.85 * g.RD.lead * (f.rage ? 0.88 : 1);
  g.events.push({ type: 'growl', kind: 'stag', at: f.pos.clone() });
  yield* about(g, f, 0.35, 4);
  const o = f.pos.clone(), y = f.yaw;
  const mark = g.fx.area(o, lead, (u, v) => { const a = y + arc * (2 * v - 1), r = 0.5 * s + (R - 0.5 * s) * u; return [o.x + Math.sin(a) * r, o.z + Math.cos(a) * r]; }, (x, z) => over(g, x, z, o.y) + 0.05, 8, 26, [0.03, 0.012]);
  try {
    yield* windUp(g, f, 'Gore', lead, { track: 0 });
    mark.life = 0;
    g.events.push({ type: 'sweep', at: o });
    for (let k = -2; k <= 2; k++) {
      const a = y + k * 0.36, at = flat(g, V(o.x + Math.sin(a) * R * 0.75, o.y, o.z + Math.cos(a) * R * 0.75), 0.3);
      g.fx.sparks(at, k % 2 ? ICE : PALE, 9, 1.3);
      wreck(g, at, 0.9);
    }
    g.shake(o, 0.16);
    strike(g, f, 17, (P) => {
      const x = P.pos.x - o.x, z = P.pos.z - o.z, d = Math.hypot(x, z);
      return d < R + P.a.radius * 0.4 && P.pos.y - o.y < 1.8 && (d < 0.7 * s || Math.abs(turn(Math.atan2(x, z) - y)) < arc + 0.08);
    });
  } finally { mark.life = 0; }
  yield* wait(0.55);
}

function* kick(g, f) {
  const s = size(f), R = 3.3 * s, arc = 0.6, lead = 0.62 * g.RD.lead, o = f.pos.clone(), y = f.yaw + Math.PI;
  const mark = g.fx.area(o, lead, (u, v) => { const a = y + arc * (2 * v - 1), r = 0.5 * s + (R - 0.5 * s) * u; return [o.x + Math.sin(a) * r, o.z + Math.cos(a) * r]; }, (x, z) => over(g, x, z, o.y) + 0.05, 8, 20, [0.03, 0.015]);
  try {
    yield* windUp(g, f, 'Combo2', lead, { track: 0 });
    mark.life = 0;
    const at = V(o.x + Math.sin(y) * R * 0.7, o.y + 1, o.z + Math.cos(y) * R * 0.7);
    g.events.push({ type: 'sweep', at });
    g.fx.sparks(at, PALE, 16, 1.4);
    wreck(g, at.setY(o.y), 1.1);
    strike(g, f, 18, (P) => {
      const x = P.pos.x - o.x, z = P.pos.z - o.z, d = Math.hypot(x, z);
      return d > 0.4 * s && d < R + P.a.radius * 0.4 && P.pos.y - o.y < 2 && Math.abs(turn(Math.atan2(x, z) - y)) < arc + 0.08;
    });
  } finally { mark.life = 0; }
  yield* wait(0.5);
}

// a bound backwards, for room: only if there is a clear, level place behind it
function* away(g, f, near = 4.2) {
  const P = g.player, x = f.pos.x - P.pos.x, z = f.pos.z - P.pos.z, d = Math.hypot(x, z) || 1, s = size(f);
  if (d > near) return;
  let to = null;
  for (const turnBy of [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5]) {
    for (const far of [6.5, 5.2, 4]) {
      const a = Math.atan2(x, z) + turnBy, at = V(f.pos.x + Math.sin(a) * far, f.pos.y, f.pos.z + Math.cos(a) * far);
      at.y = g.ground(at.x, at.z, f.pos.y + 0.6);
      if (!to && Math.abs(at.y - f.pos.y) < 0.7 && Math.hypot(at.x, at.z) < g.level.boundsR - 3 && landing.clear(g, at.x, at.y, at.z, 1.1 * s)) to = at;
    }
    if (to) break;
  }
  if (!to) return;
  const o = f.pos.clone(), T = 0.5, clip = f.a.anim.clip('Jump'), shot = f.a.anim.play('Jump', { from: 6 / 24, speed: 1.4, fade: 0.1, hold: true });
  yield* wait(0.2);
  f.takeWing();
  g.fx.sparks(flat(g, o.clone(), 0.2), PALE, 22, 1.3, { dust: true });
  try {
    yield* wait(T, (dt, u) => {
      const y = o.y + (to.y - o.y) * u + 4 * 0.8 * u * (1 - u);
      f.fly.set((o.x + (to.x - o.x) * u - f.pos.x) / dt, (y - f.pos.y) / dt, (o.z + (to.z - o.z) * u - f.pos.z) / dt);
      shot.t = Math.min(clip.duration, (13 + 14 * u) / 24);
      shot.speed = 0;
      face(g, f, 5, dt);
    });
    f.pos.copy(to);
  } finally { if (f.alive) f.touchDown(); }
  f.a.anim.play('Jump', { from: 27 / 24, speed: 1.4, fade: 0.08, hold: true });
  yield* wait(0.18);
}

// lines of ice running out from its hooves
function* stomp(g, f) {
  const s = size(f), n = f.rage ? 5 : 3, fan = f.rage ? 0.40 : 0.46, w = f.rage ? 0.54 : 0.62, R = 11, lead = 1.15 * g.RD.lead * (f.rage ? 0.9 : 1);
  g._cast(f, '裂地霜蹄');
  yield* about(g, f, 0.5, 4.5);
  const o = f.pos.clone().addScaledVector(fwd(f.yaw), 0.75 * s), y0 = f.yaw, yaws = Array.from({ length: n }, (_, k) => y0 + (k - (n - 1) / 2) * fan);
  const mark = g.fx.fan(o, lead, yaws, 0.9, R, w, (x, z) => over(g, x, z, o.y) + 0.06, WARN);
  try {
    yield* windUp(g, f, 'Combo3', lead, { track: 0 });
  } finally { mark.life = 0; }
  g.quake(f, flat(g, o.clone(), 0), { R: 4.2, time: 0.55, dmg: 11, color: ICE });
  g.shake(o, 0.32);
  strike(g, f, 20, (P) => Math.hypot(P.pos.x - o.x, P.pos.z - o.z) < 1.15 * s && P.pos.y - o.y < 1.2);
  // the front of the ice: 17 m a second
  let t = 0, next = 1.0, hit = false;
  g.zone({ update(dt) {
    const r0 = 0.5 + 17 * t;
    t += dt;
    const r1 = 0.5 + 17 * t;
    for (; next < Math.min(r1, R); next += 0.85) {
      yaws.forEach((a, k) => {
        const at = V(o.x + Math.sin(a) * next, o.y, o.z + Math.cos(a) * next);
        if (g.level.solidAt(at.x, o.y + 0.6, at.z, 0.2)) return;
        flat(g, at, 0);
        g.ice.burst(at, 0.42, { n: 4, h: 1.0 + 0.55 * Math.random() + next * 0.03, r: 0.15, T: 0.95 + 0.1 * Math.random(), ground: low(g, o.y), off: k === (n >> 1) && Math.round(next / 0.85) % 4 === 0 ? () => g.events.push({ type: 'shatter', at }) : null });
        g.fx.sparks(at, PALE, 3, 0.9, { dust: true });
        if (Math.round(next / 0.85) % 2) wreck(g, at, 0.8);
      });
    }
    if (!hit && f.alive) hit = strike(g, f, 16, (P) => {
      const x = P.pos.x - o.x, z = P.pos.z - o.z, d = Math.hypot(x, z);
      if (d < r0 - 0.6 || d > r1 + 0.2 || Math.abs(P.pos.y - o.y) > 1.3) return false;
      return yaws.some((a) => { const q = turn(Math.atan2(x, z) - a); return Math.abs(q) < 1 && Math.abs(Math.sin(q)) * d < w + P.a.radius * 0.35; });
    }, o);
    return r1 < R;
  } });
  yield* wait(1.05);
}

function* charge(g, f) {
  const s = size(f), W = 0.80 * s, P = g.player;
  let mark = null;
  yield* away(g, f);
  try {
    for (let n = 0; n < (f.rage ? 2 : 1); n++) {
      if (!n) g._cast(f, '霜蹄衝鋒');
      const lead = (n ? 0.8 : 1.25) * g.RD.lead * (f.rage ? 0.92 : 1);
      f.a.anim.play('Paw', { speed: 33 / 24 / (lead + 0.45), fade: 0.2, hold: true });
      yield* about(g, f, 0.45, 5);
      // as far as the way is clear: to something solid (that will hurt), or the edge of the floor
      const o = f.pos.clone(), yaw = f.yaw, d = fwd(yaw);
      let L = 2.5, wall = null;
      for (let r = 1.2 * s; r < 19; r += 0.25) {
        const x = o.x + d.x * r, z = o.z + d.z * r, y = g.ground(x, z, o.y + 0.6);
        if (Math.hypot(x, z) > g.level.boundsR - 1.4 || Math.abs(y - o.y) > 1.0 || g.level.isLava(x, z, y)) break;
        for (const q of [0, 0.55, -0.55]) if (!wall && g.level.solidAt(x + d.z * q * W, y + 1.0, z - d.x * q * W, 0.12)) wall = V(x + d.z * q * W, y + 1.4, z - d.x * q * W);
        if (wall) break;
        L = Math.max(L, r - 0.6 * s);
      }
      mark = g.fx.area(o, lead, lane(o, d, 0.6, L + 0.9 * s, W), (x, z) => over(g, x, z, o.y) + 0.06, 34, 4, [0.01, 0.05]);
      yield* wait(lead, () => { if (Math.random() < 0.35) g.fx.sparks(crown(f, (Math.random() - 0.5) * 0.4, 0, -0.5), PALE, 2, 0.5, { dust: true }); });
      f.takeWing();
      f.a.anim.play('Run', { loop: true, speed: 2.1, fade: 0.1 });
      g.events.push({ type: 'rush', at: o });
      const T = L / 12.5;
      let hit = false, drop = 0;
      yield* wait(T, (dt, u) => {
        const k = u < 0.15 ? (u * u) / 0.27 : (u - 0.075) / 0.925 , r = L * Math.min(1, k), x = o.x + d.x * r, z = o.z + d.z * r, y = g.ground(x, z, o.y + 0.6);
        f.fly.set((x - f.pos.x) / dt, (y - f.pos.y) / dt, (z - f.pos.z) / dt);
        wreck(g, V(x + d.x * s, y, z + d.z * s), W);
        g.cam.shake = Math.max(g.cam.shake, 0.09);
        if ((drop -= dt) < 0) {
          drop = 0.055;
          for (const q of [-1, 1]) { const at = flat(g, V(x + d.z * W * q, y, z - d.x * W * q), 0); g.ice.thrust(at, { h: 0.45 + 0.6 * Math.random(), r: 0.10, lean: [d.z * q * 0.5, -d.x * q * 0.5], T: 0.6 }); }
          g.fx.sparks(flat(g, V(x, y, z), 0.2), PALE, 8, 1.1, { dust: true });
        }
        if (!hit) hit = strike(g, f, 21, (H) => {
          const px = H.pos.x - o.x, pz = H.pos.z - o.z, al = px * d.x + pz * d.z;
          return Math.abs(px * d.z - pz * d.x) < W + H.a.radius * 0.35 && al > r - 0.8 * s && al < r + 1.5 * s && Math.abs(H.pos.y - y) < 1.8;
        });
      });
      f.touchDown();
      mark.life = 0;
      if (wall) {                                            // head first into stone
        g.events.push({ type: 'crash', at: wall });
        g.shake(wall, 0.5);
        chips(g, wall, 14, 0.45);
        chips(g, wall.clone().setY(wall.y + 0.9), 12, 0.35);
        g.fx.sparks(wall, PALE, 50, 2.0);
        g.fx.shockwave(flat(g, wall.clone(), 0.08), 2.8, 0.4, ICE);
        const shot = f.a.anim.play('Daze', { speed: 1, fade: 0.08, hold: true });
        let star = 0;
        yield* wait(shot.clip.duration, (dt, u) => { if ((star -= dt) < 0 && u < 0.8) { star = 0.22; g.fx.sparks(crown(f, (Math.random() - 0.5) * 1.2, 0.5, 0), PALE, 4, 0.4); } });
        return;
      }
      f.a.anim.play('Jump', { from: 28 / 24, speed: 0.8, fade: 0.12, hold: true });
      g.fx.sparks(flat(g, f.pos.clone(), 0.2), '#ffffff', 26, 1.5, { dust: true });
      yield* wait(n || !f.rage ? 0.8 : 0.35);
    }
  } finally {
    if (mark) mark.life = 0;
    if (f.state === 'fly' && f.alive) f.touchDown();
  }
}

// stands with the crown lowered at the hero; back up at the end
function* aim(g, f, sec, each) {
  const clip = f.a.anim.clip('Cast'), hit = clip.userData?.hit ?? 0.5 * clip.duration, shot = f.a.anim.play('Cast', { speed: 1.2, fade: 0.2, hold: true });
  yield* wait(sec, (dt, u) => { if (shot.t > hit + 1.2) shot.t = hit; each?.(dt, u); });
  shot.t = Math.max(shot.t, 47 / 24);
  yield* wait(Math.max(0.1, (clip.duration - shot.t) / 1.2));
}

function* lances(g, f) {
  yield* away(g, f, 3.4);
  const n = f.rage ? 8 : 5, P = g.player, all = [], gap = f.rage ? 0.34 : 0.44, form = 0.7, show = 0.55 * g.RD.lead;
  g._cast(f, '冰晶槍陣');
  g.events.push({ type: 'rune', at: f.pos.clone() });
  let t = 0, next = 0;
  try {
    yield* aim(g, f, form + show + (n - 1) * gap + 0.3, (dt) => {
      t += dt;
      face(g, f, 1.6, dt);
      while (all.length < n && t > (all.length + 1) * (form / n)) {
        const k = all.length, x = (k - (n - 1) / 2) * 0.42, c = g.ice.hold({ h: 1.9, r: 0.14 });
        all.push({ c, x, y: 1.85 - 0.10 * Math.abs(k - (n - 1) / 2), t: 0, state: 'wait' });
        g.fx.sparks(crown(f, x, 1.5, 0.3), PALE, 5, 0.4);
      }
      if (next < all.length && t > form + next * gap) {      // its line: where the hero is now
        const q = all[next++], from = crown(f, q.x, q.y, 0.3), to = P.pos.clone().addScaledVector(P.vel, 0.12), dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz);
        const L = Math.min(d + 1.2, 17), foot = V(from.x, f.pos.y, from.z);
        Object.assign(q, { state: 'aim', from, t: 0, to: V(from.x + (dx / d) * L, over(g, from.x + (dx / d) * L, from.z + (dz / d) * L, to.y) + 0.05, from.z + (dz / d) * L), d: { x: dx / d, z: dz / d }, y0: P.pos.y,
          mark: g.fx.area(foot, show, lane(foot, fwd(yaw), 1.4, L + 0.4, 0.36), (x, z) => over(g, x, z, to.y) + 0.06, 20, 2, [0.015, 0.1]) });
      }
      for (const q of all) {
        q.t += dt;
        const c = q.c;
        c.k = Math.min(1, c.k + dt * 4.5);
        if (q.state === 'wait') { c.p.copy(crown(f, q.x, q.y - 0.5 + 0.04 * Math.sin(t * 5 + q.x * 4), 0.3)); c.d.lerp(fwd(f.yaw).setY(-0.25).normalize(), Math.min(1, dt * 6)).normalize(); }
        else if (q.state === 'aim') {
          c.d.lerp(q.to.clone().sub(q.from).normalize(), Math.min(1, dt * 12)).normalize();
          c.p.copy(q.from).addScaledVector(c.d, -0.75 - 0.35 * Math.min(1, q.t / show));
          if (q.t > show) { q.state = 'go'; q.t = 0; q.mark.life = 0; g.events.push({ type: 'swing', at: q.from.clone(), kind: 'foe' }); g.fx.sparks(q.from, ICE, 8, 0.8); }
        }
      }
      fly(dt);
    });
    for (let t2 = 0; t2 < 1.2 && all.some((q) => q.state === 'go'); t2 += 1 / 60) { const dt = yield; fly(dt); }
  } finally { for (const q of all) { g.ice.drop(q.c); if (q.mark) q.mark.life = 0; } }

  function fly(dt) {
    for (const q of all) {
      if (q.state !== 'go') continue;
      const D = q.to.clone().sub(q.from), L = D.length(), r0 = q.t * 30;
      q.t += dt;
      const r = q.t * 30;
      D.divideScalar(L);
      q.c.d.copy(D);
      q.c.p.copy(q.from).addScaledVector(D, r - 1.2);
      if (!q.hit) q.hit = strike(g, f, 11, (H) => {
        const px = H.pos.x - q.from.x, pz = H.pos.z - q.from.z, al = px * q.d.x + pz * q.d.z, h = Math.hypot(D.x, D.z);
        return al > r0 * h - 0.3 && al < r * h + 0.3 && Math.abs(px * q.d.z - pz * q.d.x) < 0.36 + H.a.radius * 0.3 && Math.abs(H.pos.y - q.y0) < 1.3;
      }, q.from);
      if (r >= L) {
        q.state = 'done';
        g.ice.drop(q.c);
        g.ice.burst(q.to, 0.35, { n: 5, h: 0.8, r: 0.09, T: 0.5, ground: low(g, q.to.y) });
        chips(g, q.to.clone().setY(q.to.y + 0.2), 5, 0.25);
        wreck(g, q.to, 0.6);
      }
    }
  }
}

// walls of light, one after the other, each parted somewhere else
const LIGHT = { L: 8.5, gap: 2.7, v: 5.4, far: 19, every: 1.45 };
function* aurora(g, f) {
  const P = g.player, n = f.rage ? 4 : 3, S = LIGHT;
  yield* away(g, f);
  g._cast(f, '極光流幕');
  yield* about(g, f, 0.4, 4);
  const clip = f.a.anim.clip('Wave'), shot = f.a.anim.play('Wave', { speed: 1.1, fade: 0.2, hold: true });
  yield* wait(0.55);
  call(g, f, 0.8);
  const o = f.pos.clone().addScaledVector(fwd(f.yaw), -1.0), yaw = f.yaw, d = fwd(yaw), y = f.pos.y, walls = [];
  let mid = (P.pos.x - o.x) * d.z - (P.pos.z - o.z) * d.x;
  const live = () => f.alive && g.mode === 'play';
  for (let k = 0; k < n; k++) {
    // the next gap: a few steps to one side of the last, never out over the edge of the wall
    let to = mid + (Math.random() < 0.5 ? -1 : 1) * (2.2 + 1.2 * Math.random());
    if (Math.abs(to) > S.L - 3) to = mid - Math.sign(to) * (2.2 + 1.2 * Math.random());
    mid = to;
    const w = { a: new Aurora(g, { L: S.L, mid, gap: S.gap }), mid, r: -0.5, hit: false, t: -k * S.every * (f.rage ? 0.9 : 1) };
    walls.push(w);
    w.a.obj.visible = false;
    g.zone({
      update(dt) {
        w.t += dt;
        if (w.t < 0) return live();
        const r0 = w.r;
        w.r += S.v * dt;
        w.a.obj.visible = true;
        w.a.u.time.value += dt;
        w.a.u.k.value = Math.min(1, w.t * 2.5, (S.far - w.r) * 0.6);
        w.a.place(o.x + d.x * w.r, y, o.z + d.z * w.r, yaw);
        if (!w.hit && live()) {
          w.hit = strike(g, f, 14, (H) => {
            const x = H.pos.x - o.x, z = H.pos.z - o.z, al = x * d.x + z * d.z, lat = x * d.z - z * d.x;
            return al > 0.8 && al > r0 - 0.15 && al < w.r + 0.15 && Math.abs(lat) < S.L - 0.3 && Math.abs(lat - w.mid) > S.gap / 2 - 0.12 && Math.abs(H.pos.y - y) < 2.1;
          }, V(H0(P, d).x, y, H0(P, d).z));
        }
        return w.r < S.far && live();
      },
      dispose: () => w.a.dispose(),
    });
  }
  g.events.push({ type: 'aurora', at: o });
  yield* wait(Math.max(0.1, (clip.duration - shot.t) / 1.1));
  yield* wait((n - 1) * S.every * 0.45);
}
const H0 = (P, d) => V(P.pos.x - d.x, 0, P.pos.z - d.z);        // (the wall pushes the way it goes)

function* nova(g, f) {
  const s = size(f), R = 4.9 * s, lead = 1.25 * g.RD.lead * (f.rage ? 0.88 : 1), o = f.pos.clone();
  g._cast(f, '霜華綻放');
  const mark = g.fx.target(flat(g, o.clone()), R, lead);
  try {
    const c = f.a.anim.clip('Combo3'), hit = c.userData?.hit ?? 0.7;
    yield* wait(lead - 0.72, () => { if (Math.random() < 0.5) { const a = Math.random() * 6.3, r = Math.sqrt(Math.random()) * R; g.fx.sparks(flat(g, V(o.x + Math.sin(a) * r, o.y, o.z + Math.cos(a) * r), 0.1), PALE, 2, 0.35, { dust: true }); } });
    f.a.anim.play('Combo3', { from: 0.05, speed: (hit - 0.05) / 0.72, fade: 0.15, hold: true }).speed;
    yield* wait(0.72);
  } finally { mark.life = 0; }
  for (let k = 0; k < 26; k++) {                              // outward, like a flower
    const r = 0.9 + (R - 1.1) * Math.sqrt(k / 25), a = k * 2.39996, at = flat(g, V(o.x + Math.sin(a) * r, o.y, o.z + Math.cos(a) * r), 0), q = 0.25 + 0.45 * (r / R);
    g.ice.thrust(at, { h: (1.1 + 1.0 * (r / R)) * (0.8 + 0.4 * Math.random()), r: 0.17, lean: [Math.sin(a) * q, Math.cos(a) * q], T: 0.95 + 0.2 * Math.random(), delay: (r / R) * 0.12 });
    if (k % 4 === 0) wreck(g, at, 1.0);
  }
  g.later(1.0, () => g.events.push({ type: 'shatter', at: o }));
  g.fx.shockwave(flat(g, o.clone(), 0.08), R + 0.4, 0.35, PALE);
  g.fx.sparks(flat(g, o.clone(), 0.4), PALE, 60, 2.2);
  g.events.push({ type: 'slam', at: o });
  g.shake(o, 0.34);
  strike(g, f, 19, (P) => Math.hypot(P.pos.x - o.x, P.pos.z - o.z) < R + P.a.radius * 0.3 && P.pos.y - o.y < 1.5, o);
  yield* wait(0.95);
}

function* leap(g, f) {
  let mark = null;
  try {
    const s = size(f), R = 1.9 * s, to = landing(g, f, 0, 2.2, 1.2 * s);
    f.a.anim.play('Jump', { to: 13 / 24, speed: 1.0, fade: 0.15, hold: true });
    g._cast(f, '踏月');
    yield* wait(0.5, (dt) => face(g, f, 6, dt, Math.atan2(to.x - f.pos.x, to.z - f.pos.z)));
    const o = f.pos.clone(), L = Math.hypot(to.x - o.x, to.z - o.z), T = 0.8 + L * 0.032;
    mark = g.fx.target(to.clone().setY(over(g, to.x, to.z, to.y) + 0.05), R, T);
    f.takeWing();
    g.fx.shockwave(flat(g, o.clone(), 0.08), 2.6, 0.4, PALE);
    const c = f.a.anim.clip('Jump'), top = 2.2 + L * 0.1, yaw = Math.atan2(to.x - o.x, to.z - o.z), shot = f.a.anim.play('Jump', { from: 13 / 24, speed: 0, fade: 0.1, hold: true });
    let puff = 0;
    yield* wait(T, (dt, u) => {
      const y = o.y + (to.y - o.y) * u + 4 * top * u * (1 - u);
      f.fly.set((o.x + (to.x - o.x) * u - f.pos.x) / dt, (y - f.pos.y) / dt, (o.z + (to.z - o.z) * u - f.pos.z) / dt);
      shot.t = Math.min(c.duration, (13 + 13 * u) / 24);
      if (L > 1) face(g, f, 8, dt, yaw);
      if ((puff += dt) > 0.05) { puff = 0; g.fx.sparks(f.a.bonePos('hips', 0.3), PALE, 5, 0.6, { dust: true }); }
    });
    f.pos.copy(to);
    f.touchDown();
    mark.life = 0;
    f.a.anim.play('Jump', { from: 27 / 24, speed: 0.9, fade: 0.05, hold: true });
    const at = flat(g, f.pos.clone(), 0.08);
    wreck(g, f.pos, R);
    g.events.push({ type: 'stomp', at });
    for (let k = 0; k < 11; k++) { const a = k * 0.571, p = flat(g, V(at.x + Math.sin(a) * R * 0.92, at.y, at.z + Math.cos(a) * R * 0.92), 0); g.ice.thrust(p, { h: 1.0 + 0.6 * Math.random(), r: 0.15, lean: [Math.sin(a) * 0.6, Math.cos(a) * 0.6], T: 0.8 }); }
    g.quake(f, f.pos.clone(), { R: 6.5, time: 0.7, dmg: 12, color: ICE });
    g.shake(f.pos, 0.34);
    strike(g, f, 21, (P) => Math.hypot(P.pos.x - f.pos.x, P.pos.z - f.pos.z) < R + P.a.radius * 0.5 && P.pos.y - f.pos.y < 1.2);
    yield* wait(0.85);
  } finally {
    if (mark) mark.life = 0;
    if (f.state === 'fly' && f.alive) f.touchDown();
  }
}

// the bell of the frost: a long call, and the ground answers it
function* bugle(g, f, { k = 1 } = {}) {
  const clip = f.a.anim.play('Wave', { speed: 1, fade: 0.25, hold: true }).clip;
  let ring = 0, called = false;
  yield* wait(clip.duration, (dt, u) => {
    if (u > 0.28 && !called) { called = true; call(g, f, k); }
    if (u < 0.3 || u > 0.78) return;
    g.cam.shake = Math.max(g.cam.shake, 0.09);
    if ((ring += dt) > 0.16) {
      ring = 0;
      const r = 1.6 + (u - 0.3) * 7;
      g.fx.shockwave(flat(g, f.pos.clone(), 0.08), 6.5, 0.6, ICE);
      for (let q = 0; q < 7; q++) { const a = q * 0.898 + u * 9, p = flat(g, V(f.pos.x + Math.sin(a) * r, f.pos.y, f.pos.z + Math.cos(a) * r), 0); g.ice.thrust(p, { h: 0.5 + 0.5 * Math.random(), r: 0.08, lean: [Math.sin(a) * 0.5, Math.cos(a) * 0.5], T: 0.55 }); }
      g.fx.sparks(crown(f), PALE, 8, 0.9);
    }
  });
}

function* blizzard(g, f) {
  const P = g.player, T = 4.6, every = 0.42, warn = 0.72 * g.RD.lead;
  g._cast(f, '暴風雪');
  yield* about(g, f, 0.3, 4);
  call(g, f, 1);
  g.events.push({ type: 'gale', at: f.pos.clone() });
  let next = 0.5, t = 0, puff = 0, k = 0;
  yield* aim(g, f, T, (dt) => {
    t += dt;
    face(g, f, 1.0, dt);
    if ((puff -= dt) < 0) {                                  // snow driven across the floor
      puff = 0.025;
      const a = Math.random() * 6.3, r = Math.random() * 8, x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
      g.fx.gust(V(x, over(g, x, z, P.pos.y) + 0.2 + Math.random() * 2.2, z), f.yaw + 0.7 + (Math.random() - 0.5) * 0.2, 1.6 + Math.random() * 1.6, 0.4, '#ffffff');
    }
    if (t > next && t < T - 0.4) {
      next += every;
      spike(g, f, P.pos.clone().addScaledVector(P.vel, k % 3 === 2 ? warn * 0.6 : 0), warn, k++);
    }
  });
  yield* wait(0.3);
}

function spike(g, f, at, warn, k) {
  if (Math.hypot(at.x, at.z) > g.level.boundsR - 1) return;
  flat(g, at);
  const R = 1.2, mark = g.fx.target(at, R, warn);
  g.later(warn, () => {
    mark.life = 0;
    if (!f.alive || g.mode !== 'play') return;
    g.ice.burst(at, R, { n: 8, h: 1.9, r: 0.19, T: 0.8, ground: low(g, at.y) });
    g.fx.sparks(at, PALE, 14, 1.3);
    g.events.push({ type: k % 2 ? 'shatter' : 'stomp', at });
    g.shake(at, 0.12);
    wreck(g, at, R);
    strike(g, f, 13, (P) => Math.hypot(P.pos.x - at.x, P.pos.z - at.z) < R + P.a.radius * 0.4 && Math.abs(P.pos.y - at.y) < 1.3, at);
  });
}

// a thicket of ice grows out of the floor; a light in it; it bursts, and there it stands
function* enter(g, f) {
  const to = landing(g, f, 7, 9.5, 1.3 * size(f)), P = g.player;
  f.a.root.visible = false;
  f.invuln = 5;
  f.pos.copy(to);
  f.touchDown();
  f.yaw = Math.atan2(P.pos.x - to.x, P.pos.z - to.z);
  try {
    const T = 1.75;
    for (let k = 0; k < 30; k++) {
      const r = 0.25 + 1.75 * Math.sqrt(k / 29), a = k * 2.39996, q = r * 0.17, at = flat(g, V(to.x + Math.sin(a) * r, to.y, to.z + Math.cos(a) * r), 0), t0 = 0.05 + (1 - r / 2) * 0.95 + 0.1 * Math.random();
      g.ice.thrust(at, { h: (4.7 - 1.5 * r) * (0.75 + 0.35 * Math.random()), r: 0.34, lean: [Math.sin(a) * q, Math.cos(a) * q], T: T - t0, delay: t0 });
      if (k % 5 === 0) g.later(t0, () => { g.events.push({ type: k ? 'shatter' : 'stomp', at }); g.fx.sparks(at, PALE, 14, 1.2, { dust: true }); g.shake(at, 0.12); });
    }
    yield* wait(T - 0.1);
    f.a.root.visible = true;
    f.a.anim.play('Wave', { from: 0.3, speed: 0, fade: 0, hold: true });
    yield* wait(0.1);
    for (let k = 0; k < 6; k++) { const a = k * 1.05, r = k % 2 ? 1.5 : 0.8; chips(g, V(to.x + Math.sin(a) * r, to.y + 0.6 + 0.45 * k, to.z + Math.cos(a) * r), 9, 0.42); }
    g.fx.shockwave(flat(g, to.clone(), 0.08), 8, 0.7, PALE);
    g.fx.sparks(f.a.bonePos('chest', 0.5), PALE, 110, 2.6);
    g.events.push({ type: 'blast', at: to });
    g.shake(to, 0.4);
    yield* wait(0.3);
    f.invuln = 0;
    yield* bugle(g, f);
  } finally { f.a.root.visible = true; f.invuln = 0; }
}

const move = (play, o = {}) => ({ run: (g, f) => perform(g, f, () => play(g, f, o.with)), ...o });

export const STAG = {
  id: 'stag', name: '霜冕鹿王', title: '霜月古城之主・霜冕鹿王', role: '古城首領', monster: true, lord: true,
  url: 'assets/game/monsters/stag_lod1.glb', lod: 'assets/game/monsters/stag_lod1.glb', shading: 'pbr',
  scale: 1.12, stands: 2.6, radius: 0.62, body: [[0.62, 0.40], [0.05, 0.40], [-0.58, 0.40]],
  gait: { walk: 1.0, run: 3.9, walkStride: 1.10, runStride: 3.29 }, turn: 2.9, hold: 1.5, hp: 1.1, lies: 4.4, ring: ICE, stun: PALE,
  hint: '引牠衝撞石柱會暈；站在冰刺線之間；從極光的缺口走過去',
  enter: 'enter', roar: 'roar',
  moves: {
    enter: move(enter),
    roar: move(bugle, { with: { k: 1.2 } }),
    gore: move(gore, { w: 5, cool: 1.6, rest: 0.95, works: (S) => S.edge < 2.2 && S.off < 1.0 && S.dy < 1.6 }),
    kick: move(kick, { w: 9, cool: 2.5, rest: 0.9, works: (S) => S.edge < 2.4 && S.off > 2.3 && S.dy < 1.6 }),
    stomp: move(stomp, { w: 5, cool: 6, rest: 1.3, works: (S) => S.dist < 9.5 && S.off < 1.4 && Math.abs(S.dy) < 1.2 }),
    charge: move(charge, { w: 5, cool: 9, rest: 1.4, works: (S) => S.dist < 15 && S.clear && Math.abs(S.dy) < 0.9 }),
    lances: move(lances, { w: 4, cool: 10, rest: 1.1, works: (S) => S.dist < 15 && S.clear }),
    aurora: move(aurora, { w: 4, cool: 14, rest: 1.0, works: (S) => S.dist < 12 && Math.abs(S.dy) < 1.2 }),
    nova: move(nova, { w: 3, cool: 11, rest: 1.3, works: (S) => S.edge < 2.6 && Math.abs(S.dy) < 1.4 }),
    leap: move(leap, { w: 6, cool: 4, rest: 1.4, works: (S) => S.stuck || S.dist > 10 }),
    blizzard: move(blizzard, { w: 4, cool: 17, rest: 1.0, works: (S) => S.rage && S.dist < 16 }),
  },
  // its forelegs go, the crown strikes the ground and rings; it lies there while the frost takes it back
  fall(g, f) {
    f.a.anim.play('Fall', { fade: 0.2, speed: 1, hold: true });
    call(g, f, 0.6);
    let t = 0, k = 0;
    g.zone({ update(dt) {
      t += dt;
      if (t > 1.1 && !f.thud) { f.thud = true; g.fx.sparks(flat(g, f.pos.clone(), 0.15), '#ffffff', 50, 1.8, { dust: true }); chips(g, crown(f, 0, 0.3, -0.3), 18, 0.45); g.events.push({ type: 'stomp', at: f.pos.clone() }); g.shake(f.pos, 0.26); }
      if (t > 1.8 && t < 4.2 && (k += dt) > 0.10) { k = 0; const a = Math.random() * 6.3, r = 0.8 + Math.random() * 1.3, p = flat(g, V(f.pos.x + Math.sin(a) * r, f.pos.y, f.pos.z + Math.cos(a) * r), 0); g.ice.thrust(p, { h: 0.5 + Math.random(), r: 0.12, lean: [-Math.sin(a) * 0.4, -Math.cos(a) * 0.4], T: 5.2 - t }); }
      if (t > 5.2 && !f.burst) { f.burst = true; chips(g, f.a.bonePos('chest', 0.3), 16, 0.45);
        chips(g, f.a.bonePos('hips', 0.3), 12, 0.4); g.fx.sparks(f.a.bonePos('chest', 0.3), PALE, 60, 1.6); }
      return t < 6;
    } });
  },
};
