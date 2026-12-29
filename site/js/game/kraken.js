// 碧環海魔, the lord of the drowned palace (model: blender/build_kraken.py). The blue rings on its hide flare up before every blow.
// Its moves, how each is announced, and the way out:
//   slam      the anchor over its head and down along a marked lane - step out of it sideways (enraged: the left arm follows at once)
//   whip      the left arm, whole length, a narrower lane and quicker
//   clasp     the hero is right under it: all its arms shut on the marked circle - out of it, or dodge
//   whirl     the anchor held low and swung right round, twice (enraged three times): jump it each time it comes by, like a skipping
//             rope. Close in, under its arms, it goes over you
//   reach     four arms into the floor: they come up under the hero, one marked circle after another. Meanwhile it cannot move
//   ink       the water goes black; only its rings are to be seen, and it shoots along marked lanes, two, enraged three
//   maelstrom it opens like a flower and breathes the sea in: the whole court turns and draws the hero to it. Run outward, dodge; then
//             it claps shut on all that is in the circle. After that it is out of breath: blows count nearly twice (`open`, main.js)
//   tide      it calls one of the scene's own currents, down the way nearest the hero (tide.js; it does not mind them itself)
//   leap      the hero is out of reach: it lets itself down on the marked circle
import * as THREE from 'three';
import { perform, wait, windUp, face, fwd, turn, strike, wreck, over, landing, Jet } from './lordkit.js';
import { shardMaterial } from './fx.js';
import { Tentacles, Whirl, Dusk } from './tentacles.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const RING = '#4fd0ff', PALE = '#d8fbff', INK = '#0a0b16', SAND = '#a7bfb8', OPEN = 1.8;
const size = (f) => f.a.model.scale.x;
const flat = (g, at, up = 0.05) => at.setY(over(g, at.x, at.z, at.y) + up);
const ahead = (f, d, side = 0) => V(f.pos.x + Math.sin(f.yaw) * d + Math.cos(f.yaw) * side, f.pos.y, f.pos.z + Math.cos(f.yaw) * d - Math.sin(f.yaw) * side);
const at = (f, bone) => f.a.bonePos(bone, 0.5);
const lane = (o, d, r0, r1, w) => (u, v) => { const r = r0 + (r1 - r0) * u, q = 2 * w * (v - 0.5); return [o.x + d.x * r + d.z * q, o.z + d.z * r - d.x * q]; };
const rubble = (g, p, n = 10, r = 0.4) => { g.fx.debris(p, shardMaterial('#8fa6a0', '#04161c'), n, r); };
const growl = (g, f) => g.events.push({ type: 'growl', kind: 'kraken', at: f.pos.clone() });
function* about(g, f, T, rate = 4) { for (let t = 0, off = 1; t < T && off > 0.05;) { const dt = yield; t += dt; off = face(g, f, rate, dt); } }

// what hangs about it as long as it is there: its rings (f.glow: how bright they are to be) and the arms it can put up elsewhere
const CALM = 0.55, HOT = 2.7;
function kit(g, f) {
  if (f.arms) return f.arms;
  const mats = [];
  f.a.model.traverse((o) => { if (o.isMesh && o.material.emissiveMap) mats.push(o.material); });
  f.glow = CALM;
  let k = CALM, t = 0;
  g.zone({ update(dt) {
    t += dt;
    k += (f.glow - k) * Math.min(1, dt * (f.glow > k ? 14 : 5));
    const beat = k > 1 ? 0.16 * Math.sin(t * 27) : 0.10 * Math.sin(t * 1.9);
    for (const m of mats) m.emissiveIntensity = Math.max(0, k * (1 + beat));
    return g.enemies.includes(f) || !f.gone;
  } });
  return (f.arms = new Tentacles(g));
}
const flare = (f, u) => { f.glow = CALM + (HOT - CALM) * Math.min(1, 0.35 + u); };
const bubbles = (g, p, n = 10, k = 1) => g.fx.sparks(p, PALE, n, k, { dust: Math.random() < 0.5 });

// iron on stone: where the anchor (or an arm) comes down
function crash(g, f, p, R, { iron = true, k = 1 } = {}) {
  g.fx.shockwave(p.clone().setY(p.y + 0.03), R + 0.7, 0.38, RING);
  g.fx.sparks(p.clone().setY(p.y + 0.15), SAND, 30, 1.7, { dust: true });
  bubbles(g, p.clone().setY(p.y + 0.4), 22, 1.3);
  rubble(g, p.clone().setY(p.y + 0.3), iron ? 8 : 4, 0.4);
  g.events.push({ type: iron ? 'anchor' : 'slap', at: p });
  g.shake(p, 0.32 * k);
  wreck(g, p, R);
}

// a blow down a lane in front of it: [clip, how long the warning, r0, r1, half its width, damage]
function* down(g, f, clip, lead, r0, r1, W, dmg, { track = 0.55, rate = 3.0, iron = true, side = 0, fade } = {}) {
  const s = size(f), h = (x, z) => over(g, x, z, f.pos.y) + 0.06;
  let mark = null, o = null, d = null;
  try {
    yield* windUp(g, f, clip, lead, { track, rate, each: (dt, u) => {
      flare(f, u);
      if (u < track || mark) return;                          // (it is drawn once it has made up its mind)
      o = ahead(f, 0, side * s); d = fwd(f.yaw);
      mark = g.fx.area(o, lead * (1 - track), lane(o, d, r0 * s, r1 * s, W * s), h, 18, 3, [0.015, 0.05]);
    } });
    mark.life = 0;
    f.glow = CALM;
    const p = flat(g, ahead(f, r1 * s * 0.84, side * s));
    crash(g, f, p, W * s + 0.2, { iron });
    for (let r = r0 + 0.4; r < r1; r += 0.6) g.fx.sparks(flat(g, ahead(f, r * s, side * s), 0.15), SAND, 7, 1.0, { dust: true });
    strike(g, f, dmg, (P) => { const x = P.pos.x - o.x, z = P.pos.z - o.z, al = x * d.x + z * d.z; return Math.abs(x * d.z - z * d.x) < W * s + P.a.radius * 0.4 && al > r0 * s - 0.2 && al < r1 * s + P.a.radius * 0.5 && P.pos.y - o.y < 1.7; }, o);
  } finally { if (mark) mark.life = 0; f.glow = CALM; }
}

function* slam(g, f) {
  const lead = 1.15 * g.RD.lead * (f.rage ? 0.88 : 1);
  growl(g, f);
  g._cast(f, '沉錨');
  yield* about(g, f, 0.3);
  yield* down(g, f, 'Slam', lead, 0.9, 4.2, 0.62, 22, { side: 0.07 });
  if (f.rage) {
    yield* wait(0.22);
    yield* down(g, f, 'Combo2', 0.85 * g.RD.lead, 0.8, 3.3, 0.46, 16, { track: 0.42, rate: 4.2, iron: false });
    yield* wait(0.55);
  } else yield* wait(0.85);
}

function* whip(g, f) {
  growl(g, f);
  yield* about(g, f, 0.25, 5);
  yield* down(g, f, 'Combo2', 0.88 * g.RD.lead * (f.rage ? 0.88 : 1), 0.7, 3.3, 0.46, 16, { track: 0.5, rate: 3.6, iron: false });
  yield* wait(0.5);
}

function* clasp(g, f) {
  const s = size(f), R = 1.75 * s, lead = 1.05 * g.RD.lead * (f.rage ? 0.88 : 1), spot = () => flat(g, ahead(f, 0.55 * s));
  growl(g, f);
  const mark = g.fx.target(spot(), R, lead);
  try {
    yield* windUp(g, f, 'Maw', lead, { track: 0.6, rate: 3.0, each: (dt, u) => { flare(f, u); mark.obj.position.copy(spot()); } });
    shut(g, f, spot(), R, 18);
  } finally { mark.life = 0; f.glow = CALM; }
  yield* wait(0.8);
}

// all its arms, together
function shut(g, f, p, R, dmg) {
  g.fx.shockwave(p.clone().setY(p.y + 0.05), R, 0.34, RING);
  bubbles(g, p.clone().setY(p.y + 1.0), 46, 2.0);
  g.fx.sparks(p.clone().setY(p.y + 0.2), SAND, 34, 1.8, { dust: true });
  g.events.push({ type: 'clasp', at: p });
  g.shake(p, 0.36);
  wreck(g, p, R);
  return strike(g, f, dmg, (P) => Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < R + P.a.radius * 0.35 && P.pos.y - p.y < 2.2);
}

const SPIN = { r0: 1.25, R: 4.35, w: 0.34, T: 1.5, dmg: 17, up: 0.55 };
function* whirl(g, f) {
  const s = size(f), P = g.player, lead = 1.25 * g.RD.lead, n = f.rage ? 3 : 2;
  g._cast(f, '旋錨');
  growl(g, f);
  yield* about(g, f, 0.3);
  const o = f.pos.clone(), r0 = SPIN.r0 * s, R = SPIN.R * s, y0 = f.yaw;
  const mark = g.fx.area(o, lead, (u, v) => { const r = r0 + (R - r0) * u, a = y0 + 6.2832 * v; return [o.x + Math.sin(a) * r, o.z + Math.cos(a) * r]; }, (x, z) => over(g, x, z, o.y) + 0.05, 7, 60, [0.02, 0.0]);
  try {
    const shot = yield* windUp(g, f, 'Spin', lead, { track: 0, each: (dt, u) => flare(f, u) });
    mark.life = 0;
    const W = (f.whirl = { o, r0, R, a: f.yaw, rate: 0 });      // (where the anchor is and how fast it comes: for whoever has to jump it)
    let cool = 0, puff = 0, went = 0;
    f.swing = null;
    g.events.push({ type: 'sweep', at: o });
    for (let round = 0, gone = 0; gone < n * 6.2832;) {
      const dt = yield;
      const w = (6.2832 / (SPIN.T * Math.max(0.8, g.RD.lead))) * (f.rage ? 1.12 : 1) * Math.min(1, 0.55 + went * 1.5) * Math.min(1, 0.30 + (n * 6.2832 - gone) / 1.6);
      went += dt;
      W.rate = w;
      const step = w * dt, was = f.yaw;
      gone += step;
      f.yaw = W.a = turn(f.yaw + step);
      if (shot.t > 27 / 24) shot.t -= 14 / 24;
      const r = Math.floor(gone / 6.2832);
      if (r > round && r < n) { round = r; g.events.push({ type: 'sweep', at: o }); }
      if ((puff -= dt) < 0) {
        puff = 0.03;
        const q = R * (0.72 + 0.26 * Math.random()), p = flat(g, V(o.x + Math.sin(f.yaw) * q, o.y, o.z + Math.cos(f.yaw) * q), 0.25);
        g.fx.sparks(p, SAND, 6, 1.2, { dust: true });
        g.fx.gust(p.setY(p.y + 0.25 * Math.random()), f.yaw + Math.PI / 2, 1.5, 0.22, PALE);
        wreck(g, p, 0.8);
      }
      g.cam.shake = Math.max(g.cam.shake, 0.045);
      if ((cool -= dt) > 0 || !P.alive) continue;
      const x = P.pos.x - o.x, z = P.pos.z - o.z, d = Math.hypot(x, z), q = turn(Math.atan2(x, z) - was);
      const half = (SPIN.w * s + P.a.radius * 0.3) / Math.max(d, 1);
      if (d < r0 || d > R + P.a.radius * 0.3 || q < -half || q > step + half) continue;
      if (P.pos.y - over(g, P.pos.x, P.pos.z, P.pos.y) > SPIN.up) { g.events.push({ type: 'evade', at: P.a.bonePos('chest', 0.9) }); cool = 0.4; continue; }
      if (strike(g, f, SPIN.dmg, () => true)) cool = 0.9; else cool = 0.4;
    }
    f.whirl = null;
    f.glow = CALM;
    shot.t = Math.max(shot.t, 28 / 24);
    yield* wait(0.85);
  } finally { mark.life = 0; f.whirl = null; f.glow = CALM; }
}

function* reach(g, f) {
  const P = g.player, arms = kit(g, f), clip = f.a.anim.clip('Cast'), hit = clip.userData?.hit ?? 15 / 24, n = f.rage ? 9 : 6, gap = f.rage ? 0.36 : 0.46, T = 1.05 * Math.max(0.8, g.RD.lead), R = 1.25;
  g._cast(f, '海觸');
  growl(g, f);
  yield* about(g, f, 0.35);
  const shot = yield* windUp(g, f, 'Cast', 0.8, { track: 0, each: (dt, u) => flare(f, u * 0.5) });
  const floor = flat(g, ahead(f, 1.35 * size(f)));
  g.fx.sparks(floor, SAND, 40, 1.8, { dust: true });
  rubble(g, floor.clone().setY(floor.y + 0.2), 8, 0.35);
  g.events.push({ type: 'erupt', at: floor });
  g.shake(floor, 0.25);
  const hold = () => { if (shot.t > 43 / 24) shot.t -= 14 / 24; };
  const spots = [];
  const up = (p, last) => {
    const mark = g.fx.target(p, R, T);
    let dust = 0;
    g.zone({ update(dt) { mark.t < T && f.alive && (dust -= dt) < 0 && (dust = 0.12, g.fx.sparks(V(p.x + (Math.random() - 0.5) * R, p.y + 0.05, p.z + (Math.random() - 0.5) * R), SAND, 5, 0.6, { dust: true })); return mark.life > 0 && mark.t < T; } });
    g.later(T, () => {
      mark.life = 0;
      if (!f.alive || g.mode !== 'play') return;
      arms.burst(p.clone().setY(p.y - 0.05), { yaw: Math.atan2(P.pos.x - p.x, P.pos.z - p.z), h: 1.15 + 0.25 * Math.random(), T: last ? 1.4 : 0.95 + 0.3 * Math.random(), curl: 1.2 + 0.7 * Math.random() });
      g.fx.shockwave(p.clone().setY(p.y + 0.03), R + 0.3, 0.3, RING);
      g.fx.sparks(p.clone().setY(p.y + 0.3), SAND, 26, 1.8, { dust: true });
      bubbles(g, p.clone().setY(p.y + 0.6), 20, 1.6);
      rubble(g, p.clone().setY(p.y + 0.2), 4, 0.3);
      g.events.push({ type: 'erupt', at: p });
      g.shake(p, 0.2);
      wreck(g, p, R);
      if (strike(g, f, 15, (H) => Math.hypot(H.pos.x - p.x, H.pos.z - p.z) < R + H.a.radius * 0.4 && Math.abs(H.pos.y - p.y) < 1.9, p) && P.alive) P.vy = 0;
    });
  };
  try {
    for (let k = 0; k < n; k++) {
      flare(f, 0.6);
      const p = P.pos.clone().addScaledVector(P.vel, 0.3 + 0.25 * Math.random()), l = Math.hypot(p.x, p.z), lim = g.level.boundsR - 1.6;
      if (l > lim) { p.x *= lim / l; p.z *= lim / l; }
      up(flat(g, p), k === n - 1);
      spots.push(p);
      yield* wait(gap, hold);
    }
    if (f.rage) {                                             // to end with, a ring of them round where the hero is: out before it closes, or stand in the middle
      const c = P.pos.clone();
      for (let k = 0; k < 6; k++) { const a = k * 1.0472 + 0.5, p = V(c.x + Math.sin(a) * 3.0, c.y, c.z + Math.cos(a) * 3.0); if (Math.hypot(p.x, p.z) < g.level.boundsR - 1.4) up(flat(g, p), true); }
    }
    yield* wait(T + 0.35, hold);
  } finally { f.glow = CALM; }
  shot.t = Math.max(shot.t, 44 / 24);
  yield* wait(Math.max(0.1, clip.duration - shot.t));
}

// it lets its ink go
function cloud(g, f, n = 90) {
  const jet = new Jet(g, { hot: '#2c2546', mid: '#15112a', cold: '#07060f', rise: 0.25 }), p = at(f, 'hips').setY(f.pos.y + 0.9 * size(f));
  for (let k = 0; k < n; k++) { const a = (k * 2.4) % 6.283; jet.emit(1, p, V(Math.sin(a), 0.15 + 0.5 * Math.random(), Math.cos(a)).normalize(), { spread: 0.3, speed: 2.5 + 6 * Math.random(), life: 1.7, size: 2.3 }); }
  jet.end();
}

function* ink(g, f) {
  const s = size(f), W = 0.85 * s, n = f.rage ? 3 : 2, P = g.player;
  growl(g, f);
  g._cast(f, '墨潮');
  let mark = null, dusk = null;
  try {
    f.a.anim.play('Jump', { to: 11 / 24, speed: 0.8, fade: 0.15, hold: true });
    yield* wait(0.5, (dt, u) => { face(g, f, 5, dt); flare(f, u); });
    cloud(g, f);
    g.events.push({ type: 'ink', at: f.pos.clone() });
    dusk = new Dusk(g);
    f.a.anim.play('Lunge', { speed: 0.6, fade: 0.35, hold: true });
    yield* wait(0.55, (dt) => face(g, f, 5, dt));
    for (let k = 0; k < n; k++) {
      const lead = (k ? 0.80 : 1.0) * g.RD.lead * (f.rage ? 0.92 : 1), swim = f.a.anim.play('Lunge', { speed: 0.6, fade: 0.2, hold: true });
      const churn = () => { if (swim.t > 16.5 / 24) swim.t -= 16 / 24; };
      yield* wait(0.42, (dt) => { face(g, f, 6.5, dt); churn(); flare(f, 0.3); });
      const o = f.pos.clone(), d = fwd(f.yaw);
      let L = 2;
      for (let r = 1.0; r < 16; r += 0.25) {                  // as far as the way is clear
        const x = o.x + d.x * r, z = o.z + d.z * r, y = g.ground(x, z, o.y + 0.6);
        if (Math.hypot(x, z) > g.level.boundsR - 2.4 || Math.abs(y - o.y) > 1.2 || g.level.isLava(x, z, y) || [0, 0.6, -0.6].some((q) => g.level.solidAt(x + d.z * q * W, y + 1.0, z - d.x * q * W, 0.12))) break;
        L = Math.max(L, r - 0.8 * s);
      }
      L = Math.min(L, Math.hypot(P.pos.x - o.x, P.pos.z - o.z) + 4.5);
      mark = g.fx.area(o, lead, lane(o, d, 0.8, L + 2.7 * s, W), (x, z) => over(g, x, z, o.y) + 0.06, 30, 4, [0.01, 0.05]);
      yield* wait(lead, (dt, u) => { churn(); flare(f, u); });
      f.takeWing();
      g.events.push({ type: 'surge', at: o });
      const T = Math.max(0.35, L / 15);
      let hit = false, drop = 0;
      yield* wait(T, (dt, u) => {
        churn();
        swim.speed = 1.6;
        const r = L * Math.min(1, u < 0.2 ? (u * u) / 0.36 : (u - 0.1) / 0.9), x = o.x + d.x * r, z = o.z + d.z * r, y = g.ground(x, z, o.y + 0.6);
        f.fly.set((x - f.pos.x) / dt, (y - f.pos.y) / dt, (z - f.pos.z) / dt);
        wreck(g, V(x + d.x * 2 * s, y, z + d.z * 2 * s), W);
        g.cam.shake = Math.max(g.cam.shake, 0.08);
        if ((drop -= dt) < 0) { drop = 0.04; const q = V(x + (Math.random() - 0.5) * 1.5, y + 0.4 + Math.random() * 1.4, z + (Math.random() - 0.5) * 1.5); g.fx.gust(q, f.yaw + Math.PI, 2.2, 0.3, RING); bubbles(g, q, 5, 0.9); }
        if (!hit) hit = strike(g, f, 19, (H) => { const px = H.pos.x - o.x, pz = H.pos.z - o.z, al = px * d.x + pz * d.z; return Math.abs(px * d.z - pz * d.x) < W + H.a.radius * 0.35 && al > r - 0.6 * s && al < r + 2.9 * s && Math.abs(H.pos.y - y) < 2.0; });
      });
      f.touchDown();
      mark.life = 0;
      f.glow = CALM;
      yield* wait(0.25, churn);
    }
    dusk.want = 0;
    f.a.anim.play('Jump', { from: 27 / 24, speed: 0.8, fade: 0.25, hold: true });
    yield* wait(0.9);
  } finally {
    if (mark) mark.life = 0;
    if (dusk) dusk.want = 0;
    f.glow = CALM;
    if (f.state === 'fly' && f.alive) f.touchDown();
  }
}

// lies back and gasps: `T` seconds in which it can be hurt
function* spent(g, f, T) {
  const clip = f.a.anim.clip('Daze'), shot = f.a.anim.play('Daze', { speed: 1, fade: 0.25, hold: true });
  f.open = OPEN;
  f.stateT = 0;                                               // (a phase of its own)
  f.glow = 0.12;                                              // (its rings go out)
  let puff = 0;
  try {
    yield* wait(T, (dt, u) => {
      if (shot.t > 40 / 24 && u < 0.75) shot.t -= 28 / 24;
      if (u > 0.9) f.open = 0;
      if ((puff -= dt) < 0 && u < 0.9) { puff = 0.14; bubbles(g, at(f, 'beak1'), 5, 0.7); }
    });
    f.open = 0;
    shot.t = Math.max(shot.t, 40 / 24);
    yield* wait(Math.max(0.1, clip.duration - shot.t));
  } finally { f.open = 0; f.glow = CALM; }
}

const MAEL = { R: 9.5, T: 3.7, pull: 3.3, spin: 2.0, dmg: 27 };
function* maelstrom(g, f) {
  const s = size(f), P = g.player, T = MAEL.T * Math.max(0.85, g.RD.lead) * (f.rage ? 0.95 : 1), R = 2.35 * s, way = Math.random() < 0.5 ? 1 : -1, pull = MAEL.pull * (f.rage ? 1.12 : 1);
  g._cast(f, '歸墟');
  growl(g, f);
  yield* about(g, f, 0.4);
  const o = f.pos.clone(), mark = g.fx.target(flat(g, o.clone()), R, T);
  const sheet = new Whirl(g, o, MAEL.R, 1.5 * s, 0.7 * s);
  sheet.mesh.scale.x = way;
  let k = 0, live = true;
  g.zone({ update(dt) { k += ((live ? 1 : 0) - k) * Math.min(1, dt * (live ? 1.8 : 5)); sheet.set(dt, k); return live || k > 0.02; }, dispose: () => sheet.dispose() });
  try {
    g.events.push({ type: 'maelstrom', at: o, dur: T });
    const shot = f.a.anim.play('Maw', { speed: 0.55, fade: 0.25, hold: true });
    let straw = 0;
    yield* wait(T - 0.16, (dt, u) => {
      if (shot.t > 19.5 / 24) shot.t -= 8 / 24;
      flare(f, u);
      f.yaw += way * 0.35 * dt;
      const x = f.pos.x - P.pos.x, z = f.pos.z - P.pos.z, d = Math.hypot(x, z) || 1, q = Math.min(1, u * 4) * Math.min(1, Math.max(0, (MAEL.R + 0.5 - d) / 1.5));
      if (P.alive && P.state !== 'dodge' && d > 0.9 * s) P.blown.set(((x / d) * pull + (z / d) * way * MAEL.spin) * q, 0, ((z / d) * pull - (x / d) * way * MAEL.spin) * q);
      g.cam.shake = Math.max(g.cam.shake, 0.03 + 0.04 * u);
      if ((straw -= dt) > 0) return;                          // what the water carries round and in
      straw = 0.03;
      const a = Math.random() * 6.283, r = 2 + Math.random() * 7, p = flat(g, V(o.x + Math.sin(a) * r, o.y, o.z + Math.cos(a) * r), 0.2 + Math.random() * 1.6);
      g.fx.gust(p, a + Math.PI - way * 0.95, 1.4 + Math.random(), 0.3, PALE);
    });
    shot.t = 20 / 24;
    shot.speed = 1;
    yield* wait(0.16);
    live = false;
    mark.life = 0;
    shut(g, f, flat(g, o.clone()), R, MAEL.dmg);
    g.fx.shockwave(flat(g, o.clone(), 0.1), R * 2.2, 0.6, PALE);
    f.glow = CALM;
    yield* wait(0.45);
  } finally { live = false; mark.life = 0; f.glow = CALM; }
  yield* spent(g, f, f.rage ? 3.0 : 3.8);
}

// draws itself up and calls: over the water, or for it
function* call(g, f, { k = 1, tide = false } = {}) {
  const clip = f.a.anim.play('Wave', { speed: 1, fade: 0.25, hold: true }).clip;
  let ring = 0, called = false;
  kit(g, f);
  yield* wait(clip.duration, (dt, u) => {
    if (u < 0.25) face(g, f, 3, dt);
    if (u > 0.27 && !called) {
      called = true;
      g.events.push({ type: 'deep', at: at(f, 'head'), k });
      if (tide && g.tide?.state === 'calm') {
        const P = g.player.pos, off = g.tide.ways.map(([dx, dz], i) => Math.abs(P.x * dz - P.z * dx) + (P.x * dx + P.z * dz < 0 ? 0.3 : 0) + 0.01 * i), w = off.indexOf(Math.min(...off));
        g.tide.start(w);
        const [dx, dz] = g.tide.way;
        g.events.push({ type: 'tide', phase: 'warn', at: V(dx * 9, 1, dz * 9) });
      }
    }
    f.glow = u > 0.25 && u < 0.8 ? HOT * 0.85 : CALM;
    if (u < 0.27 || u > 0.78) return;
    g.cam.shake = Math.max(g.cam.shake, 0.08);
    if ((ring += dt) > 0.16) { ring = 0; g.fx.shockwave(flat(g, f.pos.clone(), 0.08), 7.5, 0.7, RING); bubbles(g, at(f, 'beak1'), 14, 1.5); }
  });
  f.glow = CALM;
}

function* leap(g, f) {
  let mark = null;
  try {
    const s = size(f), R = 2.1 * s, to = landing(g, f, 0, 2.0, 1.3 * s);
    f.a.anim.play('Jump', { to: 12 / 24, speed: 0.85, fade: 0.15, hold: true });
    g._cast(f, '覆海');
    growl(g, f);
    yield* wait(0.55, (dt, u) => { face(g, f, 5, dt, Math.atan2(to.x - f.pos.x, to.z - f.pos.z)); flare(f, u); });
    const o = f.pos.clone(), L = Math.hypot(to.x - o.x, to.z - o.z), T = 1.05 + L * 0.035;
    mark = g.fx.target(to.clone().setY(over(g, to.x, to.z, to.y) + 0.05), R, T);
    f.takeWing();
    g.fx.sparks(flat(g, o.clone(), 0.2), SAND, 50, 2.0, { dust: true });
    bubbles(g, o.clone().setY(o.y + 0.6), 40, 2.2);
    g.events.push({ type: 'surge', at: o });
    const top = 2.8 + L * 0.1, yaw = Math.atan2(to.x - o.x, to.z - o.z);
    let shot = f.a.anim.play('Jump', { from: 13 / 24, speed: 0, fade: 0.1, hold: true }), fell = false, puff = 0;
    yield* wait(T, (dt, u) => {
      const q = u < 0.75 ? u * 0.8 : 0.6 + 0.4 * ((u - 0.75) / 0.25) ** 0.9, y = o.y + (to.y - o.y) * q + 4 * top * q * (1 - q);   // (hangs there, arms open; then drops)
      f.fly.set((o.x + (to.x - o.x) * q - f.pos.x) / dt, (y - f.pos.y) / dt, (o.z + (to.z - o.z) * q - f.pos.z) / dt);
      if (u > 0.55 && !fell) { fell = true; shot = f.a.anim.play('Pounce', { speed: 0, fade: 0.2, hold: true }); }
      shot.t = fell ? (1 + 11 * ((u - 0.55) / 0.45) ** 1.4) / 24 : (13 + 9 * Math.min(1, u / 0.5)) / 24;
      if (L > 1) face(g, f, 7, dt, yaw);
      if ((puff -= dt) < 0) { puff = 0.05; bubbles(g, at(f, 'hips'), 4, 0.8); }
    });
    f.pos.copy(to);
    f.touchDown();
    mark.life = 0;
    f.glow = CALM;
    shot.speed = 1;
    crash(g, f, flat(g, f.pos.clone()), R, { iron: false, k: 1.3 });
    if (f.rage) g.quake(f, f.pos.clone(), { R: 7.5, time: 0.85, dmg: 13, color: RING });
    strike(g, f, 23, (P) => Math.hypot(P.pos.x - f.pos.x, P.pos.z - f.pos.z) < R + P.a.radius * 0.5 && P.pos.y - f.pos.y < 1.6);
    yield* wait(1.15);
  } finally {
    if (mark) mark.life = 0;
    f.glow = CALM;
    if (f.state === 'fly' && f.alive) f.touchDown();
  }
}

// the floor breaks: arms first, a whole ring of them, then ink, and it comes up in the middle
function* enter(g, f) {
  const s = size(f), to = landing(g, f, 7, 9.5, 1.5 * s), P = g.player, deep = 5.2 * s, arms = kit(g, f);
  f.invuln = 7;
  f.pos.copy(to);
  f.touchDown();
  f.yaw = Math.atan2(P.pos.x - to.x, P.pos.z - to.z);
  f.takeWing();
  f.pos.y = to.y - deep;
  f.buried = f.climbing = true;
  try {
    f.a.anim.play('Jump', { from: 26 / 24, speed: 0, fade: 0, hold: true });
    yield* wait(0.15);
    g.fx.decal(flat(g, to.clone()), 2.6 * s, 3.4, INK, { opacity: 0.75 });
    for (let k = 0; k < 8; k++) {
      const a = f.yaw + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.785, p = flat(g, V(to.x + Math.sin(a) * 2.0 * s, to.y, to.z + Math.cos(a) * 2.0 * s), 0);
      arms.burst(p, { yaw: a + Math.PI, h: 1.35 + 0.2 * Math.random(), T: 2.5 - k * 0.15 + 0.2 * Math.random(), curl: 0.8, wild: 0.55 });
      g.fx.sparks(p.clone().setY(p.y + 0.2), SAND, 26, 1.7, { dust: true });
      rubble(g, p.clone().setY(p.y + 0.2), 4, 0.3);
      g.events.push({ type: 'erupt', at: p });
      g.shake(p, 0.18);
      yield* wait(0.17);
    }
    yield* wait(0.45, () => bubbles(g, flat(g, to.clone(), 0.2), 5, 1.4));
    f.buried = false;
    cloud(g, f, 110);
    g.events.push({ type: 'ink', at: to });
    crash(g, f, flat(g, to.clone()), 2.2 * s, { iron: false, k: 1.3 });
    const shot = f.a.anim.play('Jump', { from: 26 / 24, speed: 0, fade: 0, hold: true });
    yield* wait(0.95, (dt, u) => {
      const e = 1 - (1 - u) ** 2.4, y = to.y - deep + deep * e + 0.7 * Math.sin(Math.PI * u) * u;
      f.fly.set(0, (y - f.pos.y) / dt, 0);
      f.glow = HOT * u;
      shot.t = (26 - 6 * Math.sin(Math.PI * Math.min(1, u * 1.1))) / 24;
      if (Math.random() < 0.7) g.fx.sparks(flat(g, to.clone(), 0.2), SAND, 9, 1.7, { dust: true });
    });
    f.pos.copy(to);
    f.touchDown();
    f.climbing = false;
    f.a.anim.play('Jump', { from: 28 / 24, speed: 0.9, fade: 0.12, hold: true });
    crash(g, f, flat(g, to.clone()), 2.0 * s, { iron: false });
    yield* wait(0.55);
    f.invuln = 0;
    yield* call(g, f);
  } finally { f.invuln = 0; f.buried = f.climbing = false; if (f.state === 'fly' && f.alive) { f.pos.copy(to); f.touchDown(); } }
}

const move = (play, o = {}) => ({ run: (g, f) => (o.when && !o.when(g) ? false : (kit(g, f), perform(g, f, () => play(g, f, o.with)))), ...o });

export const KRAKEN = {
  id: 'kraken', name: '碧環海魔', title: '沉宮之主・碧環海魔', role: '海宮首領', monster: true, lord: true,
  url: 'assets/game/monsters/kraken_lod1.glb', lod: 'assets/game/monsters/kraken_lod1.glb', needs: ['assets/game/monsters/tentacle.glb'], shading: 'pbr',
  scale: 1.15, stands: 2.9, radius: 0.85, body: [[0.05, 0.78], [-0.45, 0.62]], seaborn: true,
  gait: { walk: 0.95, run: 3.9, walkStride: 1.44, runStride: 2.48 }, turn: 2.6, hold: 1.5, hp: 1.15, lies: 5.0, ring: RING, stun: PALE,
  hint: '藍環一亮就要出手；錨貼地掃來就跳過去；漩渦要往外跑，牠喘氣時傷害加倍',
  enter: 'enter', roar: 'roar',
  moves: {
    enter: move(enter),
    roar: move(call, { with: { k: 1.2 } }),
    slam: move(slam, { w: 6, cool: 1.5, rest: 0.9, works: (S) => S.edge > 0.3 && S.edge < 3.4 && S.off < 1.0 && S.dy < 1.6 }),
    whip: move(whip, { w: 5, cool: 1.6, rest: 0.8, works: (S) => S.edge > 0.1 && S.edge < 2.5 && S.off < 1.3 && S.dy < 1.6 }),
    clasp: move(clasp, { w: 7, cool: 2.4, rest: 1.0, works: (S) => S.edge < 1.0 && S.dy < 1.8 }),
    whirl: move(whirl, { w: 5, cool: 8, rest: 1.0, works: (S) => S.edge > 0.4 && S.edge < 3.6 && Math.abs(S.dy) < 0.9 }),
    reach: move(reach, { w: 5, cool: 10, rest: 0.8, works: (S) => S.dist > 2.8 && S.dist < 16 }),
    ink: move(ink, { w: 5, cool: 15, rest: 1.1, works: (S) => S.dist > 3 && S.dist < 13 && S.clear && Math.abs(S.dy) < 1.3 }),
    maelstrom: move(maelstrom, { w: 6, cool: 16, rest: 0.8, works: (S) => S.dist < 7.5 && Math.abs(S.dy) < 1.3 }),
    tide: move(call, { w: 4, cool: 18, rest: 0.5, with: { tide: true, k: 0.9 }, when: (g) => g.tide?.state === 'calm', works: () => true }),
    leap: move(leap, { w: 6, cool: 5, rest: 1.3, works: (S) => S.stuck || S.dist > 9 }),
  },
  // the rings go out one last time, and it goes down in its own ink
  fall(g, f) {
    f.open = 0;
    f.glow = HOT;
    f.arms?.end();
    f.a.anim.play('Fall', { fade: 0.2, speed: 1, hold: true });
    g.events.push({ type: 'deep', at: at(f, 'head'), k: 0.7 });
    let t = 0, k = 0;
    g.zone({ update(dt) {
      t += dt;
      if (t < 0.6 && Math.random() < 0.6) bubbles(g, at(f, 'beak1'), 8, 1.5);
      if (t > 0.62 && !f.thud) { f.thud = true; cloud(g, f, 100); const p = flat(g, f.pos.clone(), 0.15); g.fx.sparks(p, SAND, 70, 2.2, { dust: true }); g.fx.shockwave(p, 5, 0.6, RING); g.events.push({ type: 'slap', at: p }, { type: 'ink', at: p }); g.shake(p, 0.5); }
      if (t > 0.7) f.glow = Math.max(0, 1.4 * (1 - (t - 0.7) / 2.6) * (Math.sin(t * 21) > -0.2 ? 1 : 0.2));
      if (t > 1.1 && t < 4.4 && (k -= dt) < 0) { k = 0.2; bubbles(g, at(f, ['beak1', 'sack', 'chest', 'siphon'][Math.floor(Math.random() * 4)]), 6, 0.8); }
      return t < 6;
    } });
  },
};
