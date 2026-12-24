// 九尾天狐, the lord of the shrine in the clouds (model: blender/build_tenko.py). Its moves, how each is announced, and the way out:
//   claw    a wedge under its forepaw - step back or round it, dodge (enraged: the other paw follows)
//   lash    nine tails thrown over its head, nine lanes in a fan: stand between two of them, or beside it
//           (enraged: a second fan, through the gaps of the first)
//   dash    it goes to blue fire and streaks down a marked lane, two or three times running: side-step each
//   fires   it sits, and the fire on each tail lets go: they hunt the hero; a blow or a shot puts one out
//   lotus   three rings about it open one after the other from the inside: walk in behind the first, or jump clear
//   leap    the hero is out of reach (on another island): it bounds over and comes down on the marked circle
//   gale    (enraged) a wind off its tails drives the hero to the brink: run against it, or stand behind a stone
//   stars   (enraged) nine stars fall about the hero
import * as THREE from 'three';
import { perform, wait, windUp, face, fwd, turn, strike, wreck, over, landing, burning, bombard } from './lordkit.js';
import { seeker } from './boss.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BLUE = '#6fb8ff', PALE = '#cfeaff', DEEP = '#3b5cff', MARK = '#5a9cff', WARN = '#ff3b24';
const size = (f) => f.a.model.scale.x;
const ahead = (f, d, side = 0) => V(f.pos.x + Math.sin(f.yaw) * d + Math.cos(f.yaw) * side, f.pos.y, f.pos.z + Math.cos(f.yaw) * d - Math.sin(f.yaw) * side);
const flat = (g, at, up = 0.05) => at.setY(over(g, at.x, at.z, at.y) + up);
const cry = (g, f, k = 1) => { g.events.push({ type: 'cry', at: f.a.bonePos('head', 0.5), k }); };
const onLand = (g, at) => !g.level.isLava(at.x, at.z, at.y);

// the tip of a tail, where its fire burns
function tip(f, k) {
  const m = f.a.model;
  let b = null;
  for (let j = 9; j >= 0 && !b; j--) b = m.getObjectByName(`tail${k}_${j}`) || null;
  b ||= m.getObjectByName(`tail${k}b`);
  return b ? b.getWorldPosition(V(0, 0, 0)) : f.a.bonePos('hips', 1);
}

// gone to blue fire, and back
function veil(g, f, on, k = 1) {
  const at = f.a.bonePos('chest', 0.5);
  f.a.root.visible = !on;
  g.fx.pillar(flat(g, f.pos.clone(), 0), 1.0 * k, 3.4 * k, 0.5, BLUE);
  g.fx.sparks(at, PALE, Math.round(46 * k), 1.7);
  g.events.push({ type: 'blink', at });
}

function* claw(g, f) {
  const s = size(f), R = 2.75 * s, arc = 0.98;
  g.events.push({ type: 'growl', kind: 'fox', at: f.pos.clone() });
  for (let n = 0; n < (f.rage ? 2 : 1); n++) {
    const lead = (n ? 0.55 : 0.78) * g.RD.lead * (f.rage ? 0.9 : 1);
    // the wedge turns with it until it commits
    let mark = null, seen = f.yaw;
    const draw = (left) => {
      const o = f.pos.clone(), y = f.yaw, r0 = 0.5 * s;
      seen = y;
      return g.fx.area(o, left, (u, v) => { const a = y + arc * (2 * v - 1), r = r0 + (R - r0) * u; return [o.x + Math.sin(a) * r, o.z + Math.cos(a) * r]; },
        (x, z) => over(g, x, z, o.y) + 0.05, 8, 26, [0.03, 0.012]);
    };
    for (let t = 0, off = 1; t < 0.3 && off > 0.06;) { const dt = yield; t += dt; off = face(g, f, 5, dt); }
    mark = draw(lead);
    try {
      yield* windUp(g, f, 'Swipe', lead, { track: 0 });
      const o = f.pos;
      g.events.push({ type: 'sweep', at: o.clone() });
      for (let k = -2; k <= 2; k++) {
        const a = seen + k * 0.4, at = flat(g, V(o.x + Math.sin(a) * R * 0.72, o.y, o.z + Math.cos(a) * R * 0.72), 0.35);
        g.fx.sparks(at, k % 2 ? PALE : BLUE, 9, 1.2);
        wreck(g, at, 0.8);
      }
      g.shake(o, 0.14);
      strike(g, f, 15, (P) => {
        const x = P.pos.x - o.x, z = P.pos.z - o.z, d = Math.hypot(x, z);
        return d < R + P.a.radius * 0.4 && P.pos.y - o.y < 1.6 && (d < 0.8 * s || Math.abs(turn(Math.atan2(x, z) - seen)) < arc + 0.08);
      });
    } finally { mark.life = 0; }
    yield* wait(0.32);
  }
  yield* wait(0.3);
}

// nine lanes in a fan from its feet
const FAN = { gap: 0.215, w: 0.40, r0: 1.5, R: 9.0 };
function* lash(g, f) {
  const s = size(f), o = f.pos.clone(), hit = (yaw0, n) => {
    for (let k = 0; k < n; k++) {
      const a = yaw0 + (k - (n - 1) / 2) * FAN.gap;
      for (let r = FAN.r0 + 0.8; r < FAN.R; r += 1.9) {
        const at = flat(g, V(o.x + Math.sin(a) * r, o.y, o.z + Math.cos(a) * r), 0.1);
        g.fx.sparks(at, (k + Math.round(r)) % 2 ? BLUE : PALE, 4, 1.1);
        if (Math.round(r) % 3 === 0) wreck(g, at, 0.8);
      }
      const end = flat(g, V(o.x + Math.sin(a) * FAN.R * 0.93, o.y, o.z + Math.cos(a) * FAN.R * 0.93), 0);
      g.fx.pillar(end, 0.42, 1.9, 0.45, BLUE);
      g.fx.streak?.(V(o.x + Math.sin(a) * FAN.r0, o.y, o.z + Math.cos(a) * FAN.r0), a, FAN.R - FAN.r0, FAN.w, 0.35, BLUE, (x, z) => over(g, x, z, o.y) + 0.07);
    }
    g.events.push({ type: 'lash', at: o.clone() });
    g.shake(o, 0.24);
    strike(g, f, 17, (P) => {
      const x = P.pos.x - o.x, z = P.pos.z - o.z, d = Math.hypot(x, z);
      if (d > FAN.R + 0.2 || Math.abs(P.pos.y - o.y) > 1.3) return false;
      if (d < FAN.r0) return Math.abs(turn(Math.atan2(x, z) - yaw0)) < 0.95;
      for (let k = 0; k < n; k++) if (Math.abs(turn(Math.atan2(x, z) - yaw0 - (k - (n - 1) / 2) * FAN.gap)) * d < FAN.w + P.a.radius * 0.35) return true;
      return false;
    });
  };
  const draw = (yaw0, n, lead) => g.fx.fan(o, lead, Array.from({ length: n }, (_, k) => yaw0 + (k - (n - 1) / 2) * FAN.gap), FAN.r0, FAN.R, FAN.w, (x, z) => over(g, x, z, o.y) + 0.06, WARN);
  for (let t = 0, off = 1; t < 0.5 && off > 0.05;) { const dt = yield; t += dt; off = face(g, f, 4.5, dt); }
  const yaw0 = f.yaw, lead = 1.15 * g.RD.lead * (f.rage ? 0.9 : 1);
  g._cast(f, '九尾鞭');
  let mark = draw(yaw0, 9, lead);
  try {
    yield* windUp(g, f, 'Combo2', lead, { track: 0 });
    mark.life = 0;
    hit(yaw0, 9);
    if (f.rage) {                                            // and through the gaps
      yield* wait(0.25);
      mark = draw(yaw0, 8, 0.8 * g.RD.lead);
      yield* windUp(g, f, 'Combo2', 0.8 * g.RD.lead, { track: 0, from: 0.2 });
      hit(yaw0, 8);
    }
  } finally { mark.life = 0; }
  yield* wait(0.75);
}

function* dash(g, f) {
  const s = size(f), W = 0.85 * s, n = f.rage ? 3 : 2, P = g.player;
  let mark = null;
  g._cast(f, n === 3 ? '瞬身三連' : '瞬身連');
  try {
    f.a.anim.play('Jump', { to: 9 / 24, speed: 1, fade: 0.15, hold: true });
    for (let i = 0; i < n; i++) {
      // through the hero and on to firm ground beyond them
      const y0 = f.pos.y, x = P.pos.x + P.vel.x * 0.25 - f.pos.x, z = P.pos.z + P.vel.z * 0.25 - f.pos.z, d = Math.hypot(x, z) || 1;
      let to = null;
      for (const far of [5.5, 4.5, 3.5, 2.5, 1.6]) {
        const at = V(f.pos.x + (x / d) * (d + far), P.pos.y, f.pos.z + (z / d) * (d + far));
        at.y = g.ground(at.x, at.z, P.pos.y + 1);
        if (g.level.isDry(at.x, at.z, 0.7) && Math.abs(at.y - P.pos.y) < 1.4 && Math.hypot(at.x, at.z) < g.level.boundsR - 1.5 && landing.clear(g, at.x, at.y, at.z, 0.6 * s)) { to = at; break; }
      }
      to ||= landing(g, f, 3, 7, 0.9 * s);
      const o = f.pos.clone(), dx = to.x - o.x, dz = to.z - o.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, yaw = Math.atan2(dx, dz), base = Math.max(y0, to.y);
      const lead = (i ? 0.62 : 0.85) * g.RD.lead * (f.rage ? 0.88 : 1);
      mark = g.fx.area(o, lead, (u, v) => [o.x + ux * L * u + uz * 2 * W * (v - 0.5), o.z + uz * L * u - ux * 2 * W * (v - 0.5)], (px, pz) => over(g, px, pz, base) + 0.06, 30, 4, [0.012, 0.05]);
      yield* wait(lead, (dt, u) => {
        face(g, f, 9, dt, yaw);
        if (Math.random() < 0.3 + u) g.fx.sparks(f.a.bonePos('chest', 0.5), PALE, 3, 0.9);
      });
      f.yaw = yaw;
      f.a.anim.play('Leap', { speed: 1, fade: 0.06, hold: true });
      f.takeWing();
      veil(g, f, true, 0.7);
      f.a.root.visible = true;
      f.a.tint?.value.set(0.35, 0.72, 1, 0.8);
      g.events.push({ type: 'rush', at: o });
      let hit = false, drop = 0;
      const T = Math.max(0.16, L / 30);
      yield* wait(T, (dt, u) => {
        const k = u * u * (3 - 2 * u);
        const nx = o.x + dx * k, nz = o.z + dz * k, ny = o.y + (to.y - o.y) * k + 0.35 * Math.sin(Math.PI * u);
        f.fly.set((nx - f.pos.x) / dt, (ny - f.pos.y) / dt, (nz - f.pos.z) / dt);
        const c = V(f.pos.x, f.pos.y + 0.9 * s, f.pos.z);
        g.fx.sparks(c, BLUE, 10, 0.8);
        if ((drop += dt) > 0.045) { drop = 0; const p = flat(g, f.pos.clone(), 0); if (onLand(g, p)) g.fx.pillar(p, 0.35, 1.3, 0.4, BLUE); }
        if (f.pos.y - base < 2) wreck(g, f.pos, W);
        if (!hit) {
          hit = strike(g, f, 14, (H) => {
            const px = H.pos.x - o.x, pz = H.pos.z - o.z, al = px * ux + pz * uz;
            return Math.abs(px * uz - pz * ux) < W + H.a.radius * 0.4 && al > 0 && al < L * k + 0.8 * s && al > L * k - 2.2 * s && Math.abs(H.pos.y - f.pos.y) < 1.7;
          });
        }
      });
      f.a.tint?.value.set(0, 0, 0, 0);
      mark.life = 0;
      f.pos.copy(to);
      f.touchDown();
      g.fx.shockwave(flat(g, to.clone(), 0.08), 2.4, 0.4, PALE);
      f.a.anim.play('Jump', { from: 28 / 24, speed: 1.2, fade: 0.1, hold: true });
      yield* wait(0.24, (dt) => face(g, f, 8, dt));
    }
    yield* wait(0.85);
  } finally {
    if (mark) mark.life = 0;
    f.a.root.visible = true;
    f.a.tint?.value.set(0, 0, 0, 0);
    if (f.state === 'fly' && f.alive) f.touchDown();
  }
}

// sits down with its tails a wheel behind it; back on its feet at the end
function* seated(g, f, sec, each) {
  const clip = f.a.anim.clip('Cast'), hit = clip.userData?.hit ?? 0.5 * clip.duration, shot = f.a.anim.play('Cast', { speed: 1.25, fade: 0.2, hold: true });
  yield* wait(sec, (dt, u) => { if (shot.t > hit) { shot.t = hit; shot.speed = 0; } each?.(dt, u); });
  shot.speed = 1.15;
  yield* wait(Math.max(0.1, (clip.duration - shot.t) / 1.15));
}

function* fires(g, f) {
  const n = f.rage ? 9 : 5, P = g.player, order = [4, 3, 5, 2, 6, 1, 7, 0, 8].slice(0, n);
  g._cast(f, '九尾狐火');
  g.events.push({ type: 'inhale', at: f.pos.clone() });
  let next = 0.75, k = 0;
  const gap = f.rage ? 0.17 : 0.24;
  let t = 0;
  yield* seated(g, f, 0.75 + n * gap + 0.25, (dt) => {
    t += dt;
    if (t < 0.75) for (const q of order) if (Math.random() < 0.18) g.fx.sparks(tip(f, q), PALE, 2, 0.35);
    face(g, f, 1.2, dt);
    if (k < n && t > next) {
      next += gap;
      const pos = tip(f, order[k]), yaw = Math.atan2(P.pos.x - pos.x, P.pos.z - pos.z) + (order[k] - 4) * 0.28;
      seeker(g, f, { pos, yaw, speed: f.rage ? 5.0 : 4.5, turn: 1.45, life: 5.2, r: 0.24, dmg: Math.round(9 * (f.lordDmg ?? 1)), color: BLUE, core: '#eaf6ff', phase: k });
      k++;
    }
  });
  yield* wait(0.2);
}

const RINGS = [[0.9, 3.1], [3.1, 5.6], [5.6, 8.4]];
function* lotus(g, f) {
  const o = f.pos.clone(), lead = 1.35 * g.RD.lead * (f.rage ? 0.9 : 1), beat = f.rage ? 0.52 : 0.62, order = f.rage ? [0, 1, 2, 1, 0] : [0, 1, 2];
  g._cast(f, '狐火蓮華');
  const marks = [], draw = (k, T) => {
    const [r0, r1] = RINGS[k];
    return g.fx.area(o, T, (u, v) => { const a = u * Math.PI * 2, r = r0 + (r1 - r0) * v; return [o.x + Math.sin(a) * r, o.z + Math.cos(a) * r]; }, (x, z) => over(g, x, z, o.y) + 0.05 + k * 0.004, 56, 4, [0.001, 0.05]);
  };
  const open = (k) => {
    const [r0, r1] = RINGS[k], rm = (r0 + r1) / 2, n = 6 + 5 * k;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + k * 0.4, at = flat(g, V(o.x + Math.sin(a) * rm, o.y, o.z + Math.cos(a) * rm), 0);
      if (!onLand(g, at)) continue;
      g.fx.pillar(at, 0.62, 2.0 + 0.4 * (i % 2), 0.5, i % 3 ? BLUE : DEEP);
      if (i % 2) g.fx.sparks(at.clone().setY(at.y + 0.4), PALE, 8, 1.1);
      wreck(g, at, 1.0);
    }
    g.fx.shockwave(o.clone().setY(o.y + 0.08), r1 + 0.3, 0.35, PALE);
    g.events.push({ type: 'bloom', at: o.clone() });
    g.shake(o, 0.18);
    strike(g, f, 15, (P) => { const d = Math.hypot(P.pos.x - o.x, P.pos.z - o.z); return d > r0 - 0.1 && d < r1 + 0.1 && Math.abs(P.pos.y - o.y) < 1.5; }, o);
  };
  try {
    order.slice(0, 3).forEach((k, i) => marks.push(draw(k, lead + i * beat)));
    let t = 0, i = 0;
    yield* seated(g, f, lead + (order.length - 1) * beat + 0.15, (dt) => {
      t += dt;
      while (i < order.length && t >= lead + i * beat) {
        marks[i].life = 0;
        open(order[i]);
        i++;
        if (i + 2 > 3 && i + 1 < order.length && marks.length < order.length) marks.push(draw(order[marks.length], beat * 2));
      }
    });
  } finally { for (const m of marks) m.life = 0; }
  yield* wait(0.4);
}

function* leap(g, f) {
  let mark = null;
  try {
    const s = size(f), R = 1.7 * s, to = landing(g, f, 0, 3.0, 1.1 * s);
    f.a.anim.play('Jump', { to: 13 / 24, speed: 1.0, fade: 0.15, hold: true });
    g._cast(f, '天狐躍');
    yield* wait(0.5, (dt) => face(g, f, 7, dt, Math.atan2(to.x - f.pos.x, to.z - f.pos.z)));
    const o = f.pos.clone(), L = Math.hypot(to.x - o.x, to.z - o.z), T = 0.75 + L * 0.032;
    mark = g.fx.target(to.clone().setY(over(g, to.x, to.z, to.y) + 0.05), R, T);
    f.takeWing();
    g.fx.shockwave(flat(g, o.clone(), 0.08), 2.6, 0.4, PALE);
    f.a.anim.play('Leap', { speed: 1, fade: 0.15, hold: true });
    const top = 2.6 + L * 0.1, yaw = Math.atan2(to.x - o.x, to.z - o.z);
    let puff = 0, down = false;
    yield* wait(T, (dt, u) => {
      const y = o.y + (to.y - o.y) * u + 4 * top * u * (1 - u);
      f.fly.set((o.x + (to.x - o.x) * u - f.pos.x) / dt, (y - f.pos.y) / dt, (o.z + (to.z - o.z) * u - f.pos.z) / dt);
      if (L > 1) face(g, f, 8, dt, yaw);
      if ((puff += dt) > 0.05) { puff = 0; g.fx.sparks(f.a.bonePos('hips', 0.3), PALE, 5, 0.6); }     // (a wake of fire: it treads the air)
      if (u > 0.72 && !down) { down = true; const c = f.a.anim.clip('Combo3'), h = c.userData?.hit ?? 0.6; f.a.anim.play('Combo3', { from: Math.max(0, h - 0.28 * T), speed: 1, fade: 0.14, hold: true }); }
    });
    f.pos.copy(to);
    f.touchDown();
    mark.life = 0;
    const at = flat(g, f.pos.clone(), 0.08);
    wreck(g, f.pos, R);
    g.events.push({ type: 'stomp', at });
    g.fx.sparks(at, '#ffffff', 40, 1.7, { dust: true });
    for (let k = 0; k < 7; k++) { const p = flat(g, V(at.x + Math.sin(k * 0.898) * R * 0.8, at.y, at.z + Math.cos(k * 0.898) * R * 0.8), 0); if (onLand(g, p)) g.fx.pillar(p, 0.4, 1.7, 0.45, BLUE); }
    g.quake(f, f.pos.clone(), { R: 6.5, time: 0.7, dmg: 12, color: BLUE });
    g.shake(f.pos, 0.3);
    strike(g, f, 20, (P) => Math.hypot(P.pos.x - f.pos.x, P.pos.z - f.pos.z) < R + P.a.radius * 0.5 && P.pos.y - f.pos.y < 1.2);
    yield* wait(0.85);
  } finally {
    if (mark) mark.life = 0;
    if (f.state === 'fly' && f.alive) f.touchDown();
  }
}

// it cries to the sky, the nine tails wide
function* howl(g, f, { k = 1 } = {}) {
  const clip = f.a.anim.play('Wave', { speed: 1, fade: 0.25, hold: true }).clip;
  let ring = 0, called = false;
  yield* wait(clip.duration, (dt, u) => {
    if (u > 0.24 && !called) { called = true; cry(g, f, k); }
    if (u < 0.26 || u > 0.74) return;
    g.cam.shake = Math.max(g.cam.shake, 0.1);
    if ((ring += dt) > 0.18) { ring = 0; g.fx.shockwave(f.pos.clone().setY(f.pos.y + 0.1), 6.5, 0.6, BLUE); for (let q = 0; q < 9; q += 2) g.fx.sparks(tip(f, q), PALE, 4, 0.9); }
  });
}

// a wind off its nine tails: blows the hero away from it as long as nothing solid stands between
const GALE = { push: 4.3, T: 2.7, R: 15 };
function* gale(g, f) {
  const P = g.player, lead = 1.0 * g.RD.lead;
  g._cast(f, '神風');
  for (let t = 0, off = 1; t < 0.5 && off > 0.05;) { const dt = yield; t += dt; off = face(g, f, 4.5, dt); }
  const clip = f.a.anim.clip('Wave'), hit = clip.userData?.hit ?? 0.5 * clip.duration, shot = f.a.anim.play('Wave', { speed: hit / lead, fade: 0.2, hold: true });
  yield* wait(lead, () => { if (Math.random() < 0.5) g.fx.sparks(tip(f, Math.floor(Math.random() * 9)), PALE, 2, 0.5); });
  shot.speed = 0;
  shot.t = hit;
  cry(g, f, 1.1);
  g.events.push({ type: 'gale', at: f.pos.clone() });
  let puff = 0, cut = 0;
  yield* wait(GALE.T, (dt, u) => {
    shot.t = hit + 0.12 * Math.sin(u * 34) * (1 - u);
    f.yaw += turn(Math.atan2(P.pos.x - f.pos.x, P.pos.z - f.pos.z) - f.yaw) * Math.min(1, dt * 1.2);
    const ramp = Math.min(1, u * 6, (1 - u) * 6), x = P.pos.x - f.pos.x, z = P.pos.z - f.pos.z, d = Math.hypot(x, z) || 1;
    let open = P.alive && d < GALE.R && P.pos.y - f.pos.y < 4 && P.state !== 'dodge';
    for (let r = 1.2; open && r < d - 0.4; r += 0.3) if (g.level.solidAt(f.pos.x + (x / d) * r, P.pos.y + 0.9, f.pos.z + (z / d) * r, 0.12)) open = false;
    if (open) P.blown.set((x / d) * GALE.push * ramp, 0, (z / d) * GALE.push * ramp);
    g.cam.shake = Math.max(g.cam.shake, 0.05 * ramp);
    if ((puff -= dt) < 0) {                                  // the wind made visible: streaks racing past
      puff = 0.03;
      const a = f.yaw + (Math.random() - 0.5) * 1.5, r = 1.5 + Math.random() * 6, y = f.pos.y + 0.3 + Math.random() * 1.8;
      g.fx.gust(V(f.pos.x + Math.sin(a) * r, y, f.pos.z + Math.cos(a) * r), a, 2.0 + Math.random() * 1.6, 0.36, '#e6f4ff');
    }
    if ((cut -= dt) < 0) {                                   // and blades of it, one at a time, down marked lanes
      cut = 0.62;
      if (u < 0.75) blade(g, f, Math.atan2(x, z) + (Math.random() - 0.5) * 0.3);
    }
  });
  shot.speed = 1;
  yield* wait(0.6);
}

// a crescent of wind down a lane, marked a moment before
function blade(g, f, yaw) {
  const o = f.pos.clone(), d = fwd(yaw), L = 13, W = 0.5, T = 0.6 * g.RD.lead;
  const mark = g.fx.area(o, T, (u, v) => { const r = 1.2 + (L - 1.2) * u; return [o.x + d.x * r + d.z * 2 * W * (v - 0.5), o.z + d.z * r - d.x * 2 * W * (v - 0.5)]; }, (x, z) => over(g, x, z, o.y) + 0.06, 24, 2, [0.01, 0.08]);
  g.later(T, () => {
    mark.life = 0;
    if (!f.alive || g.mode !== 'play') return;
    for (let r = 1.5; r < L; r += 1.6) g.fx.gust(flat(g, V(o.x + d.x * r, o.y, o.z + d.z * r), 0.7), yaw, 2.4, 0.4, PALE);
    g.events.push({ type: 'sweep', at: o });
    strike(g, f, 9, (P) => {
      const x = P.pos.x - o.x, z = P.pos.z - o.z, al = x * d.x + z * d.z;
      return al > 0.5 && al < L && Math.abs(x * d.z - z * d.x) < W + P.a.radius * 0.4 && Math.abs(P.pos.y - o.y) < 1.5;
    });
  });
}

function* stars(g, f) {
  g._cast(f, '九星墜');
  yield* seated(g, f, 0.7, null);
  cry(g, f, 0.8);
  bombard(g, f, { n: 9, R: 1.45, T: 1.2, dmg: 13, color: BLUE, burn: false, after: (at) => { if (onLand(g, at)) g.fx.pillar(at, 0.55, 2.4, 0.5, BLUE); } });
  yield* wait(1.1);
}

// nine fires come down out of the sky in a ring, one after the other; they flare, and there it stands
function* enter(g, f) {
  const to = landing(g, f, 6, 9, 1.2 * size(f)), P = g.player;
  f.a.root.visible = false;
  f.invuln = 5;
  f.pos.copy(to);
  f.touchDown();
  f.yaw = Math.atan2(P.pos.x - to.x, P.pos.z - to.z);
  try {
    for (let k = 0; k < 9; k++) {
      const a = f.yaw + Math.PI + (k - 4) * 0.62, at = flat(g, V(to.x + Math.sin(a) * 2.1, to.y, to.z + Math.cos(a) * 2.1), 0);
      g.fx.fall(at, 0.4, BLUE);
      g.later(0.4, () => { g.fx.sparks(at.clone().setY(at.y + 0.3), PALE, 12, 0.9); g.events.push({ type: 'bloom', at }); });
      burning(g, at, 0.5, 2.6 - k * 0.12, 0, BLUE);
      yield* wait(0.13);
    }
    yield* wait(0.55);
    f.a.root.visible = true;
    f.a.anim.play('Cast', { from: 0.5, speed: 0.0, fade: 0, hold: true });
    g.fx.pillar(flat(g, to.clone(), 0), 1.9, 6.5, 0.9, BLUE);
    g.fx.shockwave(flat(g, to.clone(), 0.08), 7, 0.7, PALE);
    g.fx.sparks(f.a.bonePos('chest', 0.5), PALE, 90, 2.2);
    g.events.push({ type: 'blast', at: to });
    g.shake(to, 0.3);
    yield* wait(0.35);
    f.invuln = 0;
    yield* howl(g, f);
  } finally { f.a.root.visible = true; f.invuln = 0; }
}

const move = (play, o = {}) => ({ run: (g, f) => perform(g, f, () => play(g, f, o.with)), ...o });

export const TENKO = {
  id: 'tenko', name: '九尾天狐', title: '雲宮之主・九尾天狐', role: '神苑首領', monster: true, lord: true,
  url: 'assets/game/monsters/tenko_lod1.glb', lod: 'assets/game/monsters/tenko_lod1.glb', shading: 'pbr',
  scale: 1.2, stands: 2.0, radius: 0.62, body: [[0.55, 0.42], [0.0, 0.42], [-0.6, 0.42]],
  gait: { walk: 1.15, run: 3.6, walkStride: 0.87, runStride: 2.78 }, turn: 3.2, hold: 1.4, hp: 1.0, lies: 4.4, ring: BLUE, stun: PALE,
  hint: '尾鞭之間有空隙；狐火可以打掉；別讓神風把你吹下雲海',
  enter: 'enter', roar: 'roar',
  moves: {
    enter: move(enter),
    roar: move(howl, { with: { k: 1.2 } }),
    claw: move(claw, { w: 6, cool: 1.4, rest: 0.9, works: (S) => S.edge < 2.2 && S.off < 1.2 && S.dy < 1.5 }),
    lash: move(lash, { w: 5, cool: 6, rest: 1.3, works: (S) => S.dist < 8.6 && S.off < 1.4 && Math.abs(S.dy) < 1.2 }),
    dash: move(dash, { w: 5, cool: 9, rest: 1.5, works: (S) => S.dist > 2.5 && S.dist < 12 && Math.abs(S.dy) < 2 }),
    fires: move(fires, { w: 4, cool: 11, rest: 1.2, works: (S) => S.dist > 3 && S.dist < 15 }),
    lotus: move(lotus, { w: 4, cool: 10, rest: 1.3, works: (S) => S.dist < 7 && Math.abs(S.dy) < 1.4 }),
    leap: move(leap, { w: 6, cool: 4, rest: 1.4, works: (S) => S.stuck || S.dist > 9 }),
    gale: move(gale, { w: 4, cool: 18, rest: 1.0, works: (S) => S.rage && S.clear && S.dist < 11 && Math.abs(S.dy) < 1.5 }),
    stars: move(stars, { w: 3, cool: 16, rest: 1.0, works: (S) => S.rage && S.dist < 16 }),
  },
  // it lies down, the tails close over it, and it goes up in stars
  fall(g, f) {
    f.a.anim.play('Fall', { fade: 0.2, speed: 1, hold: true });
    cry(g, f, 0.7);
    let t = 0, k = 0;
    g.zone({ update(dt) {
      t += dt;
      if ((k += dt) > 0.09 && t > 1.6) { k = 0; const p = f.a.bonePos('hips', 0.3); p.x += (Math.random() - 0.5) * 2.2; p.z += (Math.random() - 0.5) * 2.2; g.fx.sparks(p, Math.random() < 0.5 ? BLUE : PALE, 5, 0.7); }
      if (t > 0.9 && !f.thud) { f.thud = true; g.fx.sparks(flat(g, f.pos.clone(), 0.15), '#ffffff', 40, 1.6, { dust: true }); g.events.push({ type: 'stomp', at: f.pos.clone() }); g.shake(f.pos, 0.2); }
      return t < 6.5;
    } });
  },
};
