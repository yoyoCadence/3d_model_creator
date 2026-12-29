// The chiefs: each scene's monsters have one that leads them (models: blender/build_<kind>_elite.py on the same bones). It has its
// kind's moves, longer and with more fire to them, and one that nobody else has, written as a play (lordkit.js):
//   ember  炎冠石將  Rite  hauls up the ground: three lanes of fire run out from it - stand between them
//   frost  霜冕死王  Hurl  sends its scythe spinning down a lane and back - keep out of the lane until it has come home
//   magma  熔渣鬼王  Dive  up on its wings, down on the hero fists first - and there it sticks: hit it now, it hurts it half as much again
//   deep   珠冠蟹王  Spin  goes indoors and comes spinning after the hero, off the walls - it ends up giddy: that is the time
//   sky    緋面狐姬  Seal  a ring of paper charms closes on the hero - leave by the gap, or cut one of them down and leave there
// Fields besides a monster's (monsters.js): chief, scale (x the model), live(g, f): what goes on while it is up and about
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';
import { shardMaterial } from './fx.js';
import { seeker } from './boss.js';
import { MONSTERS, blast, cleave, froth, fwd, gob, lotus, on, power, reel, stuck, thrust, toHero, unmark } from './monsters.js';
import { blaze, burning, strike, turn, wait, windUp, wreck } from './lordkit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (u) => u * u * (3 - 2 * u);
const above = (g, y, up = 0.06) => (x, z) => g.ground(x, z, y + 0.6) + up;
const files = (id) => ({ id, url: `assets/game/monsters/${id}_lod1.glb`, lod: null, chief: true, monster: true });   // (the light model only: it is never the hero)
const growl = (g, f) => g.events.push({ type: 'growl', kind: f.a.spec.id, at: f.pos.clone() });

// ---- 炎冠石將 -------------------------------------------------------------------------------------------------------------------------
const RITE = { lead: 1.3, R: 8.4, W: 0.62, spread: 0.6, dmg: 14, n: 7, step: 0.1 };

function* rite(g, f) {
  const T = RITE.lead * g.RD.lead, aim = 0.42, y = f.pos.y;
  let mark = null, yaws = null, k = 0;
  growl(g, f);
  f.warning = true;
  try {
    yield* windUp(g, f, 'Rite', T, { track: aim, rate: 3, each: (dt, u) => {
      if (u >= aim && !mark) {                               // the lanes are laid: from here on they do not move
        yaws = [-1, 0, 1].map((s) => f.yaw + s * RITE.spread);
        mark = g.fx.fan(f.pos.clone(), T * (1 - aim), yaws, 1.0, RITE.R, RITE.W, above(g, y), '#ff2a0c');
      }
      if ((k += dt) > 0.05) { k = 0; g.fx.sparks(f.a.bonePos(Math.random() < 0.5 ? 'handL' : 'handR', 0.4), '#ff8a3d', 5, 0.6); }
    } });
    mark.life = 0;
    mark = null;
    f.warning = false;
    g.shake(f.pos, 0.34);
    g.events.push({ type: 'slam', at: f.pos.clone() });
    g.fx.shockwave(on(g, f.pos.clone()), 2.2, 0.35, '#ffb060');
    let hit = false;
    const from = f.pos.clone(), stone = shardMaterial('#54484a', '#4a1604');
    for (let i = 0; i < RITE.n; i++) g.later(i * RITE.step, () => {
      if (g.mode !== 'play') return;
      const r = 1.6 + ((RITE.R - 2.2) * i) / (RITE.n - 1);
      yaws.forEach((a, j) => {
        const at = V(from.x + Math.sin(a) * r, y, from.z + Math.cos(a) * r);
        if (Math.hypot(at.x, at.z) > g.level.boundsR || g.level.solidAt(at.x, y + 0.9, at.z, 0.1)) return;
        on(g, at);
        if (Math.abs(at.y - y) > 1.6) return;
        blaze(g, at, 2.3 + 0.12 * i, 0.75, { w: 1.15, fox: false });
        g.fx.sparks(at.clone().setY(at.y + 0.3), '#ff8a3d', 9, 1.3);
        if (i % 2 === j % 2) g.fx.debris(at.clone().setY(at.y + 0.2), stone, 4, 0.5);
        if (i === RITE.n - 1) burning(g, at, 0.8, 2.6);
        for (const kind of g.props.blast(at.x, at.y, at.z, 0.8)) g._broke(kind);
        if (!hit) hit = strike(g, f, RITE.dmg, (P) => Math.hypot(P.pos.x - at.x, P.pos.z - at.z) < RITE.W + 0.12 + P.a.radius * 0.5 && Math.abs(P.pos.y - at.y) < 1.5, at);
      });
      g.events.push({ type: 'bloom', at: V(from.x + Math.sin(yaws[1]) * r, y, from.z + Math.cos(yaws[1]) * r) });
    });
    yield* wait(0.95);
  } finally { f.warning = false; if (mark) mark.life = 0; }
}

// ---- 霜冕死王 -------------------------------------------------------------------------------------------------------------------------
const HURL = { lead: 1.05, over: 2.4, min: 5, max: 9.5, W: 1.15, time: 1.54, dmg: 13, spin: 15, up: 1.0, mid: 0.46 };
const EDGE = V(0.279, 0, 0.63).normalize(), SHAFT = V(0, 1, 0), FLAT = EDGE.clone().cross(SHAFT);   // the scythe's own axes (its bone)
const HOME = new THREE.Matrix4().makeBasis(EDGE, SHAFT, FLAT).transpose();

function* hurl(g, f) {
  const T = HURL.lead * g.RD.lead, aim = 0.5, scythe = f.a.model.getObjectByName('scythe');
  let mark = null, L = 0, dir = null, away = false;
  const kept = [scythe.position.clone(), scythe.quaternion.clone(), scythe.scale.clone()];
  growl(g, f);
  f.warning = true;
  try {
    yield* windUp(g, f, 'Hurl', T, { track: aim, rate: 3.4, each: (dt, u) => {
      if (u < aim || mark) return;
      const h = toHero(g, f), y = f.pos.y + HURL.up;
      dir = fwd(f.yaw);
      for (L = 1.2; L < Math.min(HURL.max, Math.max(HURL.min, h.d + HURL.over)); L += 0.2) if (g.level.solidAt(f.pos.x + dir.x * (L + 0.6), y, f.pos.z + dir.z * (L + 0.6), 0.2)) break;
      mark = g.fx.fan(f.pos.clone(), T * (1 - aim), [f.yaw], 0.7, L + 0.8, HURL.W, above(g, f.pos.y), '#b06bff');
    } });
    f.warning = false;
    away = f.loose = true;
    // out, a moment turning at the far end, and home again
    const M = new THREE.Matrix4(), W = new THREE.Matrix4(), P0 = V(0, 0, 0), S = V(1, 1, 1), Q = new THREE.Quaternion(), a = V(0, 0, 0), b = V(0, 0, 0), n = V(0, 0, 0), C = V(0, 0, 0);
    const from = f.pos.clone(), hand = f.a.bonePos('handR', 0.7), yaw0 = f.yaw;
    let t = 0, last = 0, cool = 0, frost = 0;
    while (t < HURL.time) {
      const dt = yield, u = Math.min(1, (t += dt) / HURL.time);
      const k = u < 0.42 ? 1 - (1 - u / 0.42) ** 2 : u < 0.58 ? 1 : 1 - ((u - 0.58) / 0.42) ** 2, r = 0.8 + (L - 0.8) * k, near = 1 - Math.min(1, k * 4);
      C.set(from.x + dir.x * r, 0, from.z + dir.z * r);
      C.y = THREE.MathUtils.lerp(Math.max(g.ground(C.x, C.z, from.y), from.y - 0.6) + HURL.up, hand.y, near);
      const th = yaw0 + t * HURL.spin;
      a.set(Math.sin(th), 0.32 * Math.sin(th - yaw0), Math.cos(th)).normalize();     // (it spins aslant, so that it is seen from behind and above)
      b.set(Math.cos(th), 0.32 * Math.cos(th - yaw0), -Math.sin(th));
      n.crossVectors(b, a).normalize();
      b.crossVectors(a, n);
      Q.setFromRotationMatrix(M.makeBasis(b, a, n).multiply(HOME));
      scythe.parent.updateWorldMatrix(true, false);
      scythe.parent.matrixWorld.decompose(P0, W.q ??= new THREE.Quaternion(), S);
      M.compose(P0.copy(C).addScaledVector(a, -HURL.mid * S.y), Q, S);
      M.premultiply(W.copy(scythe.parent.matrixWorld).invert()).decompose(scythe.position, scythe.quaternion, scythe.scale);
      if (t - last > 6.283 / HURL.spin / 2) { last = t; g.events.push({ type: 'swing', team: 'foe', at: C.clone(), big: true }); }
      if ((frost += dt) > 0.05) { frost = 0; g.fx.sparks(C.clone(), '#c9a8ff', 4, 0.6); }
      cool -= dt;
      if (cool <= 0 && strike(g, f, HURL.dmg, (P) => Math.hypot(P.pos.x - C.x, P.pos.z - C.z) < HURL.W + P.a.radius * 0.5 && P.pos.y < C.y + 0.25 && P.pos.y + P.a.height > C.y - 0.35, C)) cool = 0.6;
      for (const kind of g.props.blast(C.x, C.y - 0.6, C.z, 0.7)) g._broke(kind);
    }
    away = f.loose = false;
    [scythe.position, scythe.quaternion, scythe.scale].forEach((q, i) => q.copy(kept[i]));
    mark.life = 0;
    mark = null;
    g.events.push({ type: 'block', at: f.a.bonePos('handR', 0.7) });
    yield* wait(0.45);
  } finally {
    f.warning = f.loose = false;
    if (mark) mark.life = 0;
    if (away) [scythe.position, scythe.quaternion, scythe.scale].forEach((q, i) => q.copy(kept[i]));
  }
}

// ---- 熔渣鬼王 -------------------------------------------------------------------------------------------------------------------------
const DIVE = { up: 0.75, drop: 0.52, h: 4.8, R: 1.75, dmg: 18, open: 1.5, gobs: 5 };

function* dive(g, f) {
  const lead = g.RD.lead, P = g.player, U = DIVE.up * lead, D = DIVE.drop * lead, s = 1 / 24;
  let mark = null;
  growl(g, f);
  f.warning = true;
  try {
    const shot = f.a.anim.play('Dive', { from: 0, speed: 1.15, fade: 0.12, hold: true });
    yield* wait(9.5 * s / 1.15);
    const from = f.pos.clone(), hop = (to) => { const [x, z] = g.level.drySpot(to.x, to.z, 0.6); return V(x, Math.max(g.ground(x, z, to.y + 0.8), to.y - 2), z); };
    f.takeWing();
    g.events.push({ type: 'heavy', team: 'foe', at: from });
    g.fx.sparks(from.clone().setY(from.y + 0.1), '#8d7c6c', 26, 1.4, { dust: true });
    // up, and over them: a shadow on the ground says where
    shot.speed = (26 * s - shot.t) / U;
    let to = hop(P.pos), k = 0;
    mark = g.fx.target(to.clone().setY(to.y + 0.06), DIVE.R, U + D);
    yield* wait(U, (dt, u) => {
      if (u < 0.92) { const q = hop(P.pos); to.lerp(q, 1 - Math.exp(-dt * 9)); mark.obj.position.set(to.x, to.y + 0.06, to.z); }
      const e = ease(Math.min(1, u * 1.15));
      f.pos.set(from.x + (to.x - from.x) * e * 0.86, from.y + (to.y - from.y) * e + DIVE.h * Math.sin(Math.min(1, u * 1.25) * Math.PI / 2), from.z + (to.z - from.z) * e * 0.86);
      f.yaw = Math.atan2(to.x - f.pos.x, to.z - f.pos.z);
      if ((k += dt) > 0.06) { k = 0; g.fx.sparks(f.pos.clone().setY(f.pos.y + 0.4), '#ff7a2a', 4, 0.5); }
    });
    const top = f.pos.clone();
    shot.speed = (38 * s - shot.t) / D;
    g.events.push({ type: 'dive', team: 'foe', at: top.clone() });
    yield* wait(D, (dt, u) => {
      const q = Math.max(0, (u - 0.3) / 0.7) ** 2;            // (wings folded; then all at once)
      f.pos.lerpVectors(top, to, q);
      f.pos.y += 0.35 * Math.sin(Math.min(1, u / 0.3) * Math.PI) * (1 - q);
      if ((k += dt) > 0.03) { k = 0; g.fx.sparks(f.pos.clone().setY(f.pos.y + 0.5), '#ff8a3d', 6, 0.7); }
    });
    f.pos.copy(to);
    f.touchDown();
    f.warning = false;
    mark.life = 0;
    mark = null;
    shot.speed = 1;
    const at = on(g, to.clone());
    g.fx.shockwave(at.clone(), DIVE.R + 0.4, 0.34, '#ff9a4a');
    g.fx.decal(at, DIVE.R * 0.8, 2.2, '#ff6a1c', { opacity: 0.5 });
    g.fx.sparks(at.clone().setY(at.y + 0.3), '#ff8a3d', 60, 2);
    g.fx.debris(at.clone().setY(at.y + 0.2), shardMaterial('#4a3c38', '#6a2006'), 14, 0.42);
    g.shake(at, 0.42);
    g.events.push({ type: 'blast', at });
    for (const kind of g.props.blast(at.x, at.y, at.z, DIVE.R)) g._broke(kind);
    blast(g, f, at, DIVE.R, DIVE.dmg);
    const a0 = Math.random() * 6.283;                        // what it threw up comes down round about
    for (let i = 0; i < DIVE.gobs; i++) {
      const a = a0 + (i * 6.283) / DIVE.gobs, r = 2.9 + (i % 2) * 1.1, x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r;
      if (Math.hypot(x, z) > g.level.boundsR - 1 || g.level.isLava(x, z, at.y)) continue;
      gob(g, f, at.clone().setY(at.y + 0.5), on(g, V(x, at.y, z), 0.12), { R: 0.95, T: 0.8 + 0.07 * i, dmg: 8 });
    }
    f.open = DIVE.open;                                      // both fists in the floor
    yield* wait(1.0, () => { if (Math.random() < 0.15) g.fx.sparks(f.a.bonePos('head', 0.6), '#fff2a0', 3, 0.3); });
    f.open = 0;
    yield* wait(0.4);
  } finally {
    f.warning = false;
    f.open = 0;
    if (mark) mark.life = 0;
    if (f.state === 'fly' && f.alive) f.touchDown();
  }
}

// ---- 緋面狐姬 -------------------------------------------------------------------------------------------------------------------------
const SEAL = { lead: 1.1, n: 21, gap: 5, R: 3.7, fly: 0.42, close: 1.75, r1: 0.8, touch: 0.3, dmg: 9, boom: 16, Rb: 1.7, turn: 0.32 };
let CHARM = null;

// a paper charm: a fox's face in ink, a red seal, a stroke of lightning (no writing on it)
function charm() {
  if (CHARM) return CHARM;
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = 96; c.height = 224;
  x.fillStyle = '#f4e6c4'; x.fillRect(0, 0, 96, 224);
  x.strokeStyle = '#c0261a'; x.lineWidth = 5; x.strokeRect(6, 6, 84, 212);
  x.lineCap = 'round';
  const line = (w, col, ...p) => { x.lineWidth = w; x.strokeStyle = col; x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); };
  const ink = '#1b1214';
  line(7, ink, 20, 24, 24, 54, 48, 82, 72, 54, 76, 24, 58, 38, 38, 38, 20, 24);           // a fox's face: ears, cheeks, chin
  line(6, ink, 31, 54, 41, 60); line(6, ink, 65, 54, 55, 60);
  x.lineWidth = 7; x.strokeStyle = '#c0261a'; x.beginPath(); x.arc(48, 108, 22, 0, 6.3); x.stroke();
  x.fillStyle = '#c0261a'; x.beginPath(); x.arc(48, 108, 8, 0, 6.3); x.fill();
  let px = 48, py = 138;
  for (let i = 0; i < 6; i++) { const nx = i % 2 ? 66 : 30, ny = py + 11; line(6, ink, px, py, nx, ny); px = nx; py = ny; }
  line(7, ink, px, py, 48, 212);
  CHARM = new THREE.CanvasTexture(c);
  CHARM.colorSpace = THREE.SRGBColorSpace;
  CHARM.anisotropy = 4;
  return CHARM;
}

function* seal(g, f) {
  const T = SEAL.lead * g.RD.lead, close = SEAL.close * g.RD.lead;
  growl(g, f);
  f.warning = true;
  try {
    yield* windUp(g, f, 'Seal', T, { track: 0.95, rate: 4, each: () => { if (Math.random() < 0.3) g.fx.sparks(f.a.bonePos('handR', 0.8), '#ff8a4a', 3, 0.4); } });
    f.warning = false;
    ring(g, f, close);
    yield* wait(1.0);
  } finally { f.warning = false; }
}

// the ring goes on by itself: papers fly out to their places, close in, and what is in the middle at the end burns
function ring(g, f, close) {
  const C = on(g, g.player.pos.clone(), 0), a0 = Math.random() * 6.283, from = f.a.bonePos('chest', 0.7), n = SEAL.n - SEAL.gap;
  const mat = new THREE.MeshBasicMaterial({ map: charm(), side: THREE.DoubleSide, transparent: true });
  mat.userData.outlineParameters = NO_OUTLINE;
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.8), mat, n);
  mesh.frustumCulled = false;
  g.scene.add(mesh);
  const papers = Array.from({ length: n }, (_, i) => ({ a: a0 + ((i + 0.5) * 6.283) / SEAL.n, pos: from.clone(), gone: false }));
  g.hunters.push(...papers);                                 // (a blow or a shot tears one)
  const mark = g.fx.target(C.clone().setY(C.y + 0.06), SEAL.Rb, SEAL.fly + close, '#ff5a3a');
  const rim = g.fx.decal(C.clone().setY(C.y + 0.05), SEAL.R, SEAL.fly + close, '#ff5a3a', { ring: true, opacity: 0.4 });
  g.events.push({ type: 'shoot', kind: 'orb', team: 'foe', at: from.clone() });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(1, 1, 1);
  let t = 0, cool = 0, k = 0;
  g.zone({
    update(dt) {
      t += dt;
      if (!f.alive || g.mode !== 'play') return false;
      const out = Math.min(1, t / SEAL.fly), u = Math.max(0, (t - SEAL.fly) / close), r = SEAL.R + (SEAL.r1 - SEAL.R) * ease(Math.min(1, u));
      rim.obj.scale.setScalar(r / SEAL.R);
      cool -= dt;
      papers.forEach((p, i) => {
        if (p.gone && !p.torn) { p.torn = true; g.fx.sparks(p.pos, '#ffb070', 14, 0.7); }
        const a = p.a + SEAL.turn * t, x = C.x + Math.sin(a) * r, z = C.z + Math.cos(a) * r, y = Math.max(g.ground(x, z, C.y + 0.6), C.y - 0.4) + 0.95 + 0.07 * Math.sin(t * 5 + i);
        const e = 1 - (1 - out) ** 2;
        p.pos.set(from.x + (x - from.x) * e, from.y + (y - from.y) * e + 0.9 * Math.sin(e * Math.PI), from.z + (z - from.z) * e);
        E.set(0.16 * Math.sin(t * 6 + i * 1.7), a + (1 - e) * 9, 0.14 * Math.sin(t * 4.3 + i), 'YXZ');
        mesh.setMatrixAt(i, M.compose(p.pos, Q.setFromEuler(E), p.gone ? S.setScalar(0) : S.setScalar(1)));
        if (!p.gone && out >= 1 && cool <= 0 && strike(g, f, SEAL.dmg, (H) => Math.hypot(H.pos.x - x, H.pos.z - z) < SEAL.touch + H.a.radius && Math.abs(H.pos.y - y + 0.95) < 1.3, C)) { cool = 0.7; p.gone = true; }
      });
      mesh.instanceMatrix.needsUpdate = true;
      if ((k += dt) > 0.05 && out >= 1) { k = 0; const p = papers[Math.floor(Math.random() * n)]; if (!p.gone) g.fx.sparks(p.pos.clone().setY(p.pos.y - 0.3), '#ff8a4a', 2, 0.25); }
      if (u < 1) return true;
      blaze(g, C, 3.8, 0.8, { w: 2.0, fox: false });
      for (let i = 0; i < 5; i++) blaze(g, V(C.x + Math.sin(i * 1.257) * 0.95, C.y, C.z + Math.cos(i * 1.257) * 0.95), 2.2, 0.6, { w: 1.0, fox: false });
      g.fx.shockwave(C.clone().setY(C.y + 0.07), SEAL.Rb + 0.4, 0.34, '#ffb070');
      g.fx.sparks(C.clone().setY(C.y + 0.6), '#ff8a4a', 50, 1.8);
      g.events.push({ type: 'blast', at: C.clone() });
      g.shake(C, 0.3);
      blast(g, f, C, SEAL.Rb, SEAL.boom);
      return false;
    },
    dispose() {
      mark.life = rim.life = 0;
      for (const p of papers) p.gone = true;
      g.hunters = g.hunters.filter((o) => !papers.includes(o));
      g.scene.remove(mesh);
      mesh.geometry.dispose();
      mat.dispose();
      mesh.dispose();
    },
  });
}

// ---- 珠冠蟹王 -------------------------------------------------------------------------------------------------------------------------
const SPIN = { lead: 1.15, time: 3.6, v: 7.4, turn: 0.95, R: 1.15, dmg: 13, again: 0.85, bounces: 4, open: 1.8, dizzy: 2.1 };
const F24 = 1 / 24;

// may the shell be at (x, z)? no wall, no ledge, nothing deadly
function free(g, x, z, y, r) {
  const h = g.ground(x, z, y + 0.6);
  if (Math.hypot(x, z) > g.level.boundsR - 1.2 || Math.abs(h - y) > 0.75 || g.level.isLava(x, z, h)) return false;
  for (let k = 0; k < 8; k++) if (g.level.solidAt(x + Math.sin(k * 0.785) * r, h + 0.95, z + Math.cos(k * 0.785) * r, 0.05)) return false;
  return true;
}

function* spin(g, f) {
  const T = SPIN.lead * g.RD.lead, P = g.player, s = f.a.model.scale.x;
  let mark = null, disc = null;
  growl(g, f);
  f.warning = true;
  try {
    const shot = yield* windUp(g, f, 'Spin', T, { track: 0.8, rate: 3, each: (dt, u) => {
      if (u > 0.35 && !mark) mark = g.fx.fan(f.pos.clone(), T * 0.65, [f.yaw], 0.4, 5.5, SPIN.R * 0.8, above(g, f.pos.y));
      if (u > 0.5 && Math.random() < 0.5) g.fx.sparks(on(g, f.pos.clone(), 0.15), '#d8cbb0', 5, 1.0, { dust: true });
    } });
    mark.life = 0;
    mark = null;
    f.takeWing();
    f.spinning = f.loose = true;                             // (the trident sticks out of the door, and cuts)
    let way = f.yaw, t = 0, hits = 0, cool = 0, k = 0, y = f.pos.y, wall = 0;
    disc = g.fx.decal(on(g, f.pos.clone(), 0.05), SPIN.R, SPIN.time + 1, '#5fe0ff', { ring: true, opacity: 0.55 });
    g.events.push({ type: 'spin', at: f.pos.clone(), dur: SPIN.time });
    while (t < SPIN.time && hits < SPIN.bounces) {
      const dt = yield;
      t += dt;
      wall -= dt;
      if (shot.t > 80 * F24) shot.t -= 360 / 38 * 5 * F24;    // (the same five times round, again)
      const home = Math.atan2(P.pos.x - f.pos.x, P.pos.z - f.pos.z), q = turn(home - way), v = SPIN.v * Math.min(1, 0.3 + t * 2.2) * Math.min(1, 0.35 + (SPIN.time - t) * 1.4);
      way += Math.sign(q) * Math.min(Math.abs(q), SPIN.turn * dt);
      let nx = f.pos.x + Math.sin(way) * v * dt, nz = f.pos.z + Math.cos(way) * v * dt;
      if (!free(g, nx, nz, y, 0.62 * s)) {                    // off the wall: the nearest way to the hero that is open for a stretch
        let best = null, score = Infinity;
        for (let i = 0; i < 16; i++) {
          const a = home + i * 0.3927, off = Math.abs(turn(a - home));
          let L = 0;
          while (L < 2.4 && free(g, f.pos.x + Math.sin(a) * (L + 0.3), f.pos.z + Math.cos(a) * (L + 0.3), y, 0.62 * s)) L += 0.3;
          const c = off + (2.4 - L) * 1.6;
          if (c < score) { score = c; best = a; }
        }
        way = best;
        [nx, nz] = [f.pos.x, f.pos.z];
        if (wall <= 0) {
          wall = 0.35;
          hits++;
          const at = f.pos.clone().setY(y + 0.8);
          g.events.push({ type: 'ward', at, wall: true });
          g.fx.sparks(at, '#fff0c8', 34, 1.6);
          g.shake(at, 0.2);
        }
      }
      y = THREE.MathUtils.lerp(y, g.ground(nx, nz, y + 0.6), 1 - Math.exp(-dt * 18));
      f.fly.set((nx - f.pos.x) / dt, (y - f.pos.y) / dt, (nz - f.pos.z) / dt);
      f.yaw += Math.sign(turn(home - f.yaw)) * Math.min(Math.abs(turn(home - f.yaw)), 3 * dt);    // (nobody can tell which way it faces; it comes out facing the hero)
      disc.obj.position.set(nx, y + 0.06, nz);
      if ((k += dt) > 0.05) { k = 0; g.fx.sparks(V(nx, y + 0.12, nz), '#d8cbb0', 6, 1.3, { dust: true }); g.fx.sparks(V(nx, y + 0.7, nz), '#bff4ff', 3, 0.9); }
      wreck(g, V(nx, y, nz), SPIN.R * 0.9);
      cool -= dt;
      if (cool <= 0 && strike(g, f, SPIN.dmg, (H) => Math.hypot(H.pos.x - nx, H.pos.z - nz) < SPIN.R + H.a.radius * 0.5 && Math.abs(H.pos.y - y) < 1.3, f.pos)) cool = SPIN.again;
    }
    // it runs down, falls back on its feet and does not know where it is
    f.touchDown();
    f.spinning = f.loose = f.warning = false;
    disc.life = 0;
    disc = null;
    shot.t = 88 * F24;
    yield* wait(0.62);
    g.events.push({ type: 'slap', at: on(g, f.pos.clone()) });
    f.open = SPIN.open;
    yield* wait(0.7);
    yield* reel(g, f, { open: SPIN.open, sec: SPIN.dizzy - 0.7 });
  } finally {
    f.warning = f.spinning = f.loose = false;
    f.open = 0;
    if (mark) mark.life = 0;
    if (disc) disc.life = 0;
    if (f.state === 'fly' && f.alive) f.touchDown();
  }
}

// ---- who they are -----------------------------------------------------------------------------------------------------------------------
const { deep, ember, frost, magma, sky } = MONSTERS;

export const CHIEFS = {
  ember: {
    ...ember, ...files('golem_elite'), name: '炎冠石將', role: '石衛統領', scale: 1.08, stands: 2.35, radius: 0.58, hp: 2.7, speed: 1.0, hold: 1.7, rest: 1.0, ring: '#ffc23d',
    hint: '「炎柱祭」有三條火路，站到兩條中間；輕擊打不斷它',
    live(g, f) {                                             // the brazier on its shoulder
      const on_ = f.a.model.getObjectByName('beacon'), s = f.a.model.scale.x, lit = on_ && g.flames.add({ on: on_, h: 0.72 * s, w: 0.42 * s, k: 0 });
      if (!lit) return;
      let t = 0;
      g.zone({ update(dt) { t += dt; lit.k = f.alive ? Math.min(1, t) : Math.max(0, lit.k - dt); return f.alive || lit.k > 0; }, dispose: () => g.flames.remove(lit) });
    },
    strikes: {
      Smash: { ...ember.strikes.Smash, max: 1.9,
        start(g, f) { f.mark = g.fx.target(on(g, f.pos.clone().addScaledVector(fwd(f.faceTo ?? f.yaw), 1.5)), 1.5, 0.95 * g.RD.lead); },
        run(g, f) {
          const at = on(g, f.pos.clone().addScaledVector(fwd(f.yaw), 1.5));
          unmark(f);
          g.fx.shockwave(at.clone(), 1.8, 0.3, '#ffb060');
          g.fx.sparks(at.clone().setY(at.y + 0.15), '#ff8a3d', 34, 1.5);
          g.shake(at, 0.32);
          g.events.push({ type: 'stomp', at });
          for (const kind of g.props.blast(at.x, at.y, at.z, 1.3)) g._broke(kind);
          blast(g, f, at, 1.5, 17);
          if (!g.level.isLava(at.x, at.z, at.y)) burning(g, at, 1.05, 2.8);
        } },
      Combo2: { max: 1.9, lead: 0.8, w: 2, run: (g, f) => cleave(g, f, { R: 2.3, arc: 90, dmg: 13, color: '#ffb060' }) },
      Combo3: { ...ember.strikes.Combo3, max: 5.5, w: 3, name: '雙重震地',
        run(g, f) {
          const at = on(g, f.pos.clone().addScaledVector(fwd(f.yaw), 0.8), 0);
          g.quake(f, at, { R: 6.2, time: 0.9, dmg: power(f, 13), color: '#ff9a4a' });
          g.later(0.55, () => { if (f.alive && g.mode === 'play') g.quake(f, at, { R: 6.2, time: 0.9, dmg: power(f, 13), color: '#ff7a2a' }); });
        } },
      Rite: { max: 8.5, lead: RITE.lead, cool: 8, w: 6, name: '炎柱祭', play: rite },
    },
  },

  frost: {
    ...frost, ...files('reaper_elite'), name: '霜冕死王', role: '陵衛之王', scale: 1.13, hp: 1.9, speed: 1.12, hold: 2.1, rest: 0.95, ring: '#b48aff',
    hint: '「死鐮迴旋」會沿著路飛出去再飛回來，等它收回手上再靠近',
    strikes: {
      Reap: { max: 2.4, lead: 0.72, w: 3, run: (g, f) => cleave(g, f, { R: 2.75, arc: 85, dmg: 13, color: '#d9c4ff' }) },
      Combo2: { ...frost.strikes.Combo2, max: 4,
        run(g, f) {
          const at = on(g, f.pos.clone());
          g.fx.shockwave(at, 2.8, 0.3, '#c9a8ff');
          g.fx.sparks(at.clone().setY(at.y + 0.6), '#ece0ff', 30, 1.5);
          cleave(g, f, { R: 2.7, arc: 180, dmg: 14, color: '#d9c4ff' });
        } },
      // the point comes down and the ground answers with a ring
      Combo3: { ...frost.strikes.Combo3,
        run(g, f) {
          frost.strikes.Combo3.run(g, f);
          const at = f.strikeAt.clone();
          g.later(0.12, () => { if (g.mode === 'play') g.quake(f, at.setY(at.y - 0.05), { R: 4.6, time: 0.75, dmg: power(f, 10), color: '#c9a8ff' }); });
        } },
      Hurl: { min: 1.2, max: 10, lead: HURL.lead, cool: 7.5, w: 6, clear: true, name: '死鐮迴旋', play: hurl },
    },
    fall(g, f) {
      const at = f.a.bonePos('chest', 0.5);
      g.later(0.16, () => {
        f.a.root.visible = false;
        const ice = shardMaterial('#c9b2f4', '#4a1f9c');
        for (const y of [0.35, 0.9, 1.4, 1.9]) g.fx.debris(f.pos.clone().setY(f.pos.y + y), ice, 10, 0.7);
        g.fx.sparks(at, '#ece0ff', 80, 2);
        g.fx.shockwave(on(g, f.pos.clone()), 2.6, 0.4, '#c9a8ff');
        g.events.push({ type: 'shatter', at });
      });
    },
  },

  magma: {
    ...magma, ...files('imp_elite'), name: '熔渣鬼王', role: '小鬼的頭目', scale: 1.5, stands: 1.12, radius: 0.36, hp: 2.0, speed: 1.12, hold: 1.55, rest: 0.95, swarm: 1, guard: true, ring: '#ff3a1a',
    hint: '「墜焰」砸下來後拳頭會卡在地上，那時打它更痛',
    strikes: {
      Rake: { max: 1.6, lead: 0.62, w: 3, run: (g, f) => cleave(g, f, { R: 2.0, arc: 80, dmg: 12, color: '#ff8a3a' }) },
      Combo2: { ...magma.strikes.Combo2, max: 5, cool: 3.5,
        start(g, f) {
          const h = toHero(g, f), go = Math.min(5, Math.max(0, h.d - 1.1)) / 0.34;
          f.carry = { t0: 0.34, t1: 0.68, x: h.x * go, z: h.z * go };
        },
        run: (g, f) => cleave(g, f, { R: 1.75, arc: 80, dmg: 13, color: '#ff8a3a' }) },
      // three gobs: at the hero, and to either side
      Combo3: { min: 3.6, max: 11, lead: 0.9, cool: 5, w: 3, clear: true, warn: true, name: '三連熔渣',
        run(g, f) {
          const h = toHero(g, f), from = f.a.bonePos('head', 0.8).addScaledVector(fwd(f.yaw), 0.4), P = g.player.pos;
          [0, 1.9, -1.9].forEach((q, i) => {
            const x = P.x + h.z * q, z = P.z - h.x * q;
            if (!i || !g.level.isLava(x, z, P.y)) gob(g, f, from.clone(), on(g, V(x, P.y, z), 0.12), { T: 0.85 + 0.12 * i, dmg: 9 });
          });
        } },
      Dive: { max: 12, lead: 9.5 / 24 / 1.15 + DIVE.up + DIVE.drop, cool: 8, w: 6, name: '墜焰', play: dive },
    },
    // it goes up in its own fire
    fall(g, f) {
      const T = 0.7, at0 = f.pos.clone();
      let t = 0;
      g.zone({ update(dt) {
        t += dt;
        f.a.tint.value.set(1, 0.4, 0.1, (0.7 * t) / T);
        if (t < T) return true;
        const at = on(g, at0.copy(f.pos));
        f.a.root.visible = false;
        blaze(g, at, 3.2, 0.9, { w: 1.7, fox: false });
        g.fx.sparks(at.clone().setY(at.y + 0.6), '#ff8a3d', 70, 1.9);
        g.fx.debris(at.clone().setY(at.y + 0.5), shardMaterial('#3a2e2a', '#7a2606'), 22, 0.45);
        g.fx.shockwave(at.clone(), 2.2, 0.35, '#ff9a4a');
        g.events.push({ type: 'splat', at });
        return false;
      } });
    },
  },

  sky: {
    ...sky, ...files('fox_elite'), name: '緋面狐姬', role: '怨火纏身的狐靈', scale: 1.1, hp: 1.55, speed: 1.0, rest: 1.05, ring: '#ff5a3a', blink: 2.8, wisp: '#ffb070',
    hint: '「緋符陣」會縮進來：從缺口走出去，或打落一張符',
    strikes: {
      Foxfire: { ...sky.strikes.Foxfire, name: '緋狐火',
        run(g, f) {
          for (let i = 0; i < 5; i++) {
            g.later(i * 0.15, () => {
              if (!f.alive || g.mode !== 'play') return;
              const pos = i < 3 ? f.a.bonePos(`wisp${i}`, 0.7) : f.a.bonePos(i % 2 ? 'handL' : 'handR', 0.7), h = toHero(g, f);
              pos.y = Math.max(pos.y, f.pos.y + 0.7);
              seeker(g, f, { pos, yaw: Math.atan2(h.x, h.z) + (i - 2) * 0.5, speed: 4.6, turn: 1.4, life: 4.6, r: 0.2, dmg: power(f, 7), color: '#ff8a4a', fox: 'red', phase: i });
            });
          }
        } },
      Combo2: { max: 1.9, lead: 0.6, w: 3, run: (g, f) => cleave(g, f, { R: 2.2, arc: 100, dmg: 11, color: '#ffb070' }) },
      Combo3: { min: 2.2, max: 10, lead: 1.15, cool: 8, w: 4, warn: true, name: '緋蓮', ...lotus({ rings: [[4, 2.15], [6, 4.1]], gap: 0.09, dmg: 12, h: 3, color: '#ffb070', mark: '#ff5a3a', fox: false }) },
      Seal: { max: 12, lead: SEAL.lead, cool: 8.5, w: 6, name: '緋符陣', play: seal },
    },
    fall(g, f) {
      g.later(0.22, () => {
        const at = f.a.bonePos('chest', 0.5);
        f.a.root.visible = false;
        blaze(g, on(g, f.pos.clone()), 3.4, 0.9, { w: 1.6, fox: false });
        g.fx.sparks(at, '#ffb070', 80, 1.6);
        g.events.push({ type: 'blink', at });
      });
    },
  },

  deep: {
    ...deep, ...files('crab_elite'), name: '珠冠蟹王', role: '海宮禁衛長', scale: 1.22, stands: 1.75, radius: 0.72, hp: 1.75, speed: 1.05, hold: 1.95, rest: 0.95, lies: 2.4, ring: '#ffd27a',
    hint: '「旋螺」時打不動它：側身讓開，等它轉暈再打；平常一樣要用重擊破盾',
    ward: (f, dir, big) => (f.spinning ? { k: 0 } : deep.ward(f, dir, big)),
    warded(g, f, dir, ward) {
      if (ward.k) return deep.warded(g, f, dir, ward);
      if (g.time - (f.rang ?? -1) < 0.18) return;
      f.rang = g.time;
      const at = f.a.bonePos('chest', 0.6);
      g.events.push({ type: 'ward', at });
      g.fx.sparks(at, '#fff0c8', 18, 1.2);
    },
    strikes: {
      // the shell on its shield rings the floor: a wave runs out from it
      Smash: { ...deep.strikes.Smash, max: 1.9,
        start(g, f) { f.mark = g.fx.target(on(g, f.pos.clone().addScaledVector(fwd(f.faceTo ?? f.yaw), 1.5)), 1.5, 0.95 * g.RD.lead); },
        run(g, f) {
          const at = on(g, f.pos.clone().addScaledVector(fwd(f.yaw), 1.5));
          unmark(f);
          g.fx.shockwave(at.clone(), 1.7, 0.3, '#ffe2a0');
          g.fx.sparks(at.clone().setY(at.y + 0.1), '#d8cbb0', 34, 1.4, { dust: true });
          g.shake(at, 0.32);
          g.events.push({ type: 'slap', at });
          for (const kind of g.props.blast(at.x, at.y, at.z, 1.3)) g._broke(kind);
          blast(g, f, at, 1.5, 16);
          g.later(0.12, () => { if (f.alive && g.mode === 'play') g.quake(f, at.clone().setY(at.y - 0.05), { R: 4.8, time: 0.8, dmg: power(f, 10), color: '#7fe6ff' }); });
          stuck(g, f, 1.4, 0.7);
        } },
      Combo2: { ...deep.strikes.Combo2, max: 5.2, lead: 0.8,
        start(g, f) {
          const h = toHero(g, f), T = 0.8 * g.RD.lead, go = Math.min(3.8, Math.max(0, h.d - 2.0));
          f.carry = { t0: T * 0.60, t1: T * 0.98, x: (h.x * go) / (T * 0.38), z: (h.z * go) / (T * 0.38) };
          f.mark = g.fx.fan(f.pos.clone(), T, [Math.atan2(h.x, h.z)], 0.6, go + 3.2, 0.5, above(g, f.pos.y));
        },
        run(g, f) { unmark(f); thrust(g, f, { L: 3.1, W: 0.5, dmg: 14, color: '#ffe2a0' }); } },
      Combo3: { ...deep.strikes.Combo3, name: '珠沫', run: (g, f) => froth(g, f, { n: 9, gap: 0.085, wide: 0.7, speed: 3.1, r: 0.27, dmg: 6 }) },
      Spin: { min: 1.0, max: 12, lead: SPIN.lead, cool: 12, w: 5, name: '旋螺', play: spin },
    },
    // the strings break: pearls all over the floor
    fall(g, f) {
      deep.fall(g, f);
      const pearl = shardMaterial('#fbf4f2', '#6a5a66');
      for (const [t, n] of [[0.1, 12], [0.7, 12], [1.55, 18]]) g.later(t, () => { const at = f.a.bonePos('chest', 0.6); g.fx.debris(at, pearl, n, 0.16); g.fx.sparks(at, '#fff0d8', 14, 1.0); });
    },
  },
};
for (const k in CHIEFS) { CHIEFS[k].home = k; MONSTERS[k].chiefSpec = CHIEFS[k]; }
