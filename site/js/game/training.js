// The training ground (練習): no waves and no defeat. A straw partner (model: blender/build_dummy.py) that always gets up again, ten short
// lessons that go through every move there is, and after them free practice with the damage counted.
//   game.train = new Training(game)   while a run of this mode is on (main.js newRun), else null
//   lessons    LESSONS: what is asked, how often (`need`), `say(k)` in the words of the keys in hand (k: game.html caps())
//   settings   fights (the partner hits back), n (how many partners: 1 or 3), endless (skill and burst refill at once)
// The page (game.html, "drill") only draws what is in here; main.js tells it of every blow (`hit`) and calls `update` each frame.
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';
import { Actor } from './actor.js';
import { Player } from './player.js';
import { cleave, unmark } from './monsters.js';

export const TRAIN = { hp: 300, heal: 45, healAfter: 1.4, refill: 3.5, bout: 3, tick: 1.0, near: 0.95, leash: 4.2, every: [2.0, 3.0], sprint: 12 };

export const LESSONS = [
  { id: 'move', name: '移動', need: 2, unit: '處', say: (k) => `用 ${k.move} 走進金色光圈；${k.look} 轉視角。` },
  { id: 'sprint', name: '衝刺', need: TRAIN.sprint, unit: '公尺', say: (k) => `${k.sprint} 往前跑，跑滿 ${TRAIN.sprint} 公尺。` },
  { id: 'combo', name: '三段連擊', need: 3, unit: '下', say: (k) => `走到稻草教頭面前，連按 ${k.attack} 三下。第三下最重，能把對手打退。` },
  { id: 'charged', name: '蓄力重擊', need: 1, unit: '次', say: (k) => `${k.hold} 蓄力，全身發出金光時放開，打中稻草教頭。` },
  { id: 'plunge', name: '下落重擊', need: 1, unit: '次', say: (k) => `按 ${k.jump} 跳起來，在空中按 ${k.attack}，往稻草教頭身上砸。` },
  { id: 'dodge', name: '閃避', need: 2, unit: '次', fights: true, say: (k) => `換它出手了。它全身發紅、木刀揮下的瞬間按 ${k.dodge}，直接從刀下穿過去。` },
  { id: 'dash', name: '閃避反擊', need: 1, unit: '次', say: (k) => `按 ${k.dodge} 衝向稻草教頭，馬上接 ${k.attack}，打中它。` },
  { id: 'lock', name: '鎖定', need: 1, unit: '次', say: (k) => `按 ${k.lock} 鎖定稻草教頭。鏡頭會跟著它，招式都往它身上打。` },
  { id: 'skill', name: '角色技能', need: 1, unit: '次', say: (k, s) => `按 ${k.skill} 使出「${s}」。每位角色都不一樣，用過要等它恢復。` },
  { id: 'burst', name: '爆發', need: 1, unit: '次', say: (k) => `打中和被打中都會累積爆發量表。這次先幫你加滿：按 ${k.ult}！` },
];

// its two moves, both easy to see coming
export const DUMMY = {
  id: 'dummy', name: '稻草教頭', role: '練習對手', url: 'assets/game/monsters/dummy.glb', lod: null, shading: 'pbr', monster: true,
  stands: 1.85, radius: 0.42, hold: 1.5, ring: '#ffd27a', stun: '#fff2a0',
  strikes: {
    Chop: { max: 1.7, lead: 1.15, w: 2, warn: true, run: (g, f) => { unmark(f); cleave(g, f, { R: 2.1, arc: 50, dmg: 9, color: '#ffd9a0' }); } },
    Combo2: { max: 1.7, lead: 1.15, w: 1, warn: true, run: (g, f) => { unmark(f); cleave(g, f, { R: 2.0, arc: 110, dmg: 9, color: '#ffd9a0' }); } },
  },
};

const rnd = ([a, b]) => a + Math.random() * (b - a);

// stands on its spot and turns with the hero; allowed to, it waddles up and strikes; shoved away, it waddles home
class DummyBrain {
  constructor(me, game, home) { Object.assign(this, { me, game, home, cool: 1.2, idle: 0 }); }

  think(dt) {
    const me = this.me, g = this.game, P = g.player, inp = { x: 0, y: 0, face: null, aimYaw: null, walk: true };
    this.cool -= dt;
    if (!me.alive || !P || ['hurt', 'attack', 'air'].includes(me.state)) return inp;
    this.idle = me.sinceHit ?? 9;
    const dx = P.pos.x - me.pos.x, dz = P.pos.z - me.pos.z, d = Math.hypot(dx, dz) || 1e-3, edge = d - P.a.radius;
    const hx = this.home.x - me.pos.x, hz = this.home.z - me.pos.z, off = Math.hypot(hx, hz);
    inp.face = Math.atan2(dx, dz);
    if (g.train?.fighting && Math.hypot(P.pos.x - this.home.x, P.pos.z - this.home.z) < TRAIN.leash + 2.2) {
      if (edge < 1.55 && this.cool <= 0 && g.attackers() < 1 && Math.abs(P.pos.y - me.pos.y) < 1.2) {
        me.strikeName = Math.random() < 0.67 ? 'Chop' : 'Combo2';
        this.cool = rnd(TRAIN.every);
        return Object.assign(inp, { attack: true, aimYaw: inp.face });
      }
      if (edge > 1.2 && off < TRAIN.leash) { inp.x = dx / d; inp.y = -dz / d; }
    } else if (off > 0.3 && this.idle > 1.1) {
      // home again, round whatever stands in the way (first by one side, then by the other); no getting there at all: put back
      this.farT = (this.farT || 0) + dt;
      if (this.farT > 0.6) {
        if (this.was && Math.hypot(me.pos.x - this.was.x, me.pos.z - this.was.z) < 0.18) { this.side = this.round > 0 ? this.side : -(this.side || 1); this.round = 1.1; this.stuck = (this.stuck || 0) + 1; }
        this.was = { x: me.pos.x, z: me.pos.z };
        this.farT = 0;
      }
      this.round = (this.round || 0) - dt;
      if (this.stuck > 7) { this.stuck = 0; g.train?.place(me, this.home); return inp; }
      const a = this.round > 0 ? 1.35 * this.side : 0, m = Math.min(1, off + 0.3) / off, c = Math.cos(a), n = Math.sin(a);
      inp.x = (hx * c - hz * n) * m; inp.y = -(hx * n + hz * c) * m;
    } else this.stuck = this.farT = this.round = 0;
    if (inp.x || inp.y) for (const o of g.enemies) {           // not through one another
      if (o === me) continue;
      const ox = me.pos.x - o.pos.x, oz = me.pos.z - o.pos.z, q = Math.hypot(ox, oz) || 1e-3, R = me.a.radius + o.a.radius + 0.4;
      if (q < R) { inp.x += (ox / q) * (R - q) * 2; inp.y -= (oz / q) * (R - q) * 2; }
    }
    return inp;
  }
}

// a ring of light on the floor with a veil of it standing over: here
function beacon(r) {
  const u = { time: { value: 0 }, on: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float time, on; varying vec2 vUv;
      void main() {
        float h = vUv.y, a = vUv.x * 6.2832, k = 0.62 * pow(1.0 - h, 1.9) * (0.62 + 0.20 * sin(a * 9.0 + time * 1.3) + 0.18 * sin(a * 5.0 - time * 2.1));
        k += 0.35 * smoothstep(0.03, 0.0, abs(h - fract(time * 0.45))) * pow(1.0 - h, 1.5);
        gl_FragColor = vec4(mix(vec3(1.0, 0.56, 0.10), vec3(1.0, 0.86, 0.52), k), min(1.0, k) * on);
        #include <colorspace_fragment>
      }` });
  const floor = new THREE.MeshBasicMaterial({ color: '#ffb84a', transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4 });
  mat.userData.outlineParameters = floor.userData.outlineParameters = NO_OUTLINE;
  const g = new THREE.Group(), veil = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 2.1, 48, 1, true), mat), ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.88, r, 56), floor);
  veil.position.y = 1.05;
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  g.add(veil, ring);
  g.visible = false;
  return { g, u, floor };
}

// level ground to stand on: dry, flat and clear for `room` metres round (x, z)
function clear(level, traps, x, z, room) {
  if (!level.isDry(x, z, Math.min(room, 0.9))) return false;
  const y = level.groundAt(x, z, level.terrain(x, z) + 0.15, 0, 0);   // (the paved round of the arena lies a hand above the ground)
  if (level.solidAt(x, y + 0.8, z, 0.45) || level.groundAt(x, z, y + 0.2, 0.7, 0) - y > 0.05) return false;
  for (const it of traps || []) if (Math.hypot(it.x - x, it.z - z) < (it.sheet ? it.r + Math.min(0.4, room - 0.9) : room + 1.3)) return false;   // (thin ice does not break here, it only is slippery: nobody stands on it)
  for (let r = Math.min(0.9, room); r <= room; r += 0.8) for (let k = 0; k < 10; k++) {
    const px = x + Math.cos(k * 0.6283) * r, pz = z + Math.sin(k * 0.6283) * r;
    if (Math.abs(level.groundAt(px, pz, y + 0.2, 0.7, 0) - y) > 0.12 || level.isLava(px, pz) || level.solidAt(px, y + 0.35, pz, 0.08) || level.solidAt(px, y + 0.9, pz, 0.1)) return false;
  }
  return true;
}

// can one walk straight from a to b?
function open(level, a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.45);
  let y = level.terrain(a.x, a.z);
  for (let i = 1; i <= n; i++) {
    const x = a.x + ((b.x - a.x) * i) / n, z = a.z + ((b.z - a.z) * i) / n, h = level.terrain(x, z);
    if (Math.abs(h - y) > 0.3 || level.isLava(x, z) || level.solidAt(x, h + 0.7, z, 0.35)) return false;
    y = h;
  }
  return true;
}

// where to set up: some way in from the gate, with room for three; and two spots to walk to on the way there
export function yard(level, from, traps = []) {
  let best = null;
  for (let x = -15; x <= 15; x++) for (let z = -15; z <= 15; z++) {
    const d = Math.hypot(x - from.x, z - from.z);
    if (d < 4.4 || d > 26) continue;
    const room = clear(level, traps, x, z, 3.4) ? 3.4 : clear(level, traps, x, z, 2.5) ? 2.5 : 0;
    if (!room) continue;
    const cost = 0.6 * Math.abs(d - 7) + (3.4 - room) * 3 + 0.6 * Math.hypot(x, z) + (open(level, from, { x, z }) ? 0 : 5);
    if (!best || cost < best.cost) best = { x, z, cost, room };
  }
  const home = best || { x: 0, z: 0, room: 2.5 }, spots = [], back = { x: from.x - home.x, z: from.z - home.z }, L = Math.hypot(back.x, back.z) || 1;
  // one ahead and off to a side, the other across from it: looking about is part of the lesson
  for (const [along, side] of [[0.55, 3.0], [0.30, -3.4]]) {
    const want = { x: home.x + back.x * along - (back.z / L) * side, z: home.z + back.z * along + (back.x / L) * side }, was = spots.at(-1) || from;
    let pick = null;
    for (let r = 0; r < 6 && !pick; r += 0.5) for (let k = 0; k < Math.max(1, r * 8); k++) {
      const a = (k / Math.max(1, r * 8)) * 6.2832, p = { x: want.x + Math.cos(a) * r, z: want.z + Math.sin(a) * r };
      if (Math.hypot(p.x - home.x, p.z - home.z) > 1.8 && Math.hypot(p.x - was.x, p.z - was.z) > 3.6 && clear(level, traps, p.x, p.z, 0.9) && open(level, was, p)) { pick = p; break; }
    }
    spots.push(pick || { x: home.x + back.x * along, z: home.z + back.z * along });
  }
  return { home, spots };
}

export class Training {
  constructor(game, { lessons = true } = {}) {
    this.game = game;
    this.at = lessons ? 0 : LESSONS.length;    // which lesson; past the last: free practice
    this.got = 0;                              // how much of what it asks
    this.doneT = -1;                           // counts down after a lesson is through
    this.fights = false;
    this.n = 1;
    this.endless = true;
    this.kind = null;
    this.bout = null;                          // the blows since the last pause: { hits, sum, top, t0, t1 }
    this.record = 0;
    this.quiet = 9;                            // s since the hero was hurt
    const p = game.player.pos;
    this.yard = yard(game.level, { x: p.x, z: p.z }, game.traps?.items);
    this.lamp = beacon(TRAIN.near);
    game.scene.add(this.lamp.g);
    this._fetch(1);
    this._begin();
  }

  get free() { return this.at >= LESSONS.length; }
  get lesson() { return LESSONS[this.at] || null; }
  get fighting() { return this.free ? this.fights : !!this.lesson.fights && this.doneT < 0; }
  // where to go, if that is what is asked (the page points an arrow at it)
  get goal() { return this.lesson?.id === 'move' && this.doneT < 0 ? this.yard.spots[Math.min(this.got, 1)] : null; }
  get dps() { const b = this.bout; return b ? b.sum / Math.max(1, b.t1 - b.t0) : 0; }

  dispose() {
    this.over = true;
    this.game.scene.remove(this.lamp.g);
    this.lamp.g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    if (this.game.player) this.game.player.deathless = false;
  }

  // ---- partners ------------------------------------------------------------------------------------------------------------------------
  _fetch(tries) {
    const want = this.n, g = this.game;
    this.fetching = true;
    Promise.all(Array.from({ length: want - g.enemies.length }, () => Actor.load(DUMMY, null, DUMMY.url, 1))).then((actors) => {
      this.fetching = false;
      if (this.over) return actors.forEach((a) => a.dispose());
      g._warm(actors);
      actors.forEach((a) => (g.enemies.length < this.n ? this._place(a, g.enemies.length) : a.dispose()));
    }).catch((e) => {
      if (this.over) return;
      if (tries === 1) g.events.push({ type: 'error', message: `${e.message}，重試中…` });
      setTimeout(() => { if (!this.over) this._fetch(tries + 1); }, Math.min(8000, 1200 * tries));
    });
  }

  _spot(i) {
    const { home } = this.yard, p = this.from ??= { x: this.game.level.spawns.player[0], z: this.game.level.spawns.player[2] };
    const x = p.x - home.x, z = p.z - home.z, l = Math.hypot(x, z) || 1, side = [0, 1, -1][i] * Math.min(2.6, home.room - 0.4), back = i ? -0.7 : 0;
    return { x: home.x - (z / l) * side + (x / l) * back, z: home.z + (x / l) * side + (z / l) * back };
  }

  _place(actor, i) {
    const g = this.game, f = new Player(actor, g.level), at = this._spot(i), P = g.player.pos;
    Object.assign(f, { team: 'foe', hp: TRAIN.hp, maxHp: TRAIN.hp, lead: 1, speedScale: 1, baseSpeed: 1, lordDmg: 1, deathless: true, sinceHit: 9 });
    f.onHit = (a, clip) => g._onHit(a, clip);
    f.onStrike = (a, st) => { if (st.warn) g.events.push({ type: 'creak', at: a.pos.clone() }); st.start?.(g, a); };
    actor.marker(DUMMY.ring);
    g.scene.add(actor.root);
    f.spawn(at.x, 0, at.z, Math.atan2(P.x - at.x, P.z - at.z), 3.5);
    f.brain = new DummyBrain(f, g, at);
    g.enemies.push(f);
    g.fx.sparks(new THREE.Vector3(at.x, f.pos.y - 3.2, at.z), '#e8c77a', 26, 0.9, { dust: true });
  }

  // back to where it belongs, with a drop
  place(f, at) {
    const P = this.game.player.pos;
    f.spawn(at.x, 0, at.z, Math.atan2(P.x - at.x, P.z - at.z), 1.5);
    this.game.fx.sparks(new THREE.Vector3(at.x, f.pos.y - 1.2, at.z), '#e8c77a', 26, 0.9, { dust: true });
  }

  // ---- settings of the free practice ------------------------------------------------------------------------------------------------------
  toggle(what) {
    const g = this.game;
    if (what === 'fights') this.fights = !this.fights;
    else if (what === 'endless') this.endless = !this.endless;
    else if (what === 'n') {
      this.n = this.n === 1 ? 3 : 1;
      if (this.n > g.enemies.length) { if (!this.fetching) this._fetch(1); }
      else for (const f of g.enemies.splice(this.n)) {
        if (g.lock === f) g.setLock(null);
        g.fx.sparks(f.pos.clone().setY(f.pos.y + 0.6), '#e8c77a', 26, 0.9, { dust: true });
        unmark(f);
        f.a.dispose();
      }
    }
  }

  // ---- lessons ---------------------------------------------------------------------------------------------------------------------------
  _begin() {
    const g = this.game, p = g.player, L = this.lesson;
    this.got = 0;
    this.doneT = -1;
    this.last = p.pos.clone();
    this.kind = null;
    if (L?.id === 'lock') g.setLock(null);
    if (L?.id === 'skill') p.skillCd = 0;
    if (L?.id === 'burst') { p.burst = 100; g.events.push({ type: 'ready' }); }
  }

  again() { this.at = 0; this._begin(); }

  // on to the next one, learnt or not
  skip() {
    if (this.free) return;
    this.at++;
    if (this.free) this.game.events.push({ type: 'trained' });
    this._begin();
  }

  _count(n = 1) {
    if (this.free || this.doneT >= 0) return;
    this.got = Math.min(this.lesson.need, this.got + n);
    if (this.got < this.lesson.need) { if (n >= 1) this.game.events.push({ type: 'lesson', part: true }); return; }
    this.doneT = TRAIN.tick;
    this.game.events.push({ type: 'lesson', id: this.lesson.id });
  }

  // ---- told by main.js ---------------------------------------------------------------------------------------------------------------------
  // a blow of the hero's on a partner (soft: one of a skill's many small ones); kind: how it was struck (player.js atk.kind)
  hit(t, dmg, { soft = false } = {}) {
    const now = this.game.time;
    t.sinceHit = 0;
    if (!this.bout || now - this.bout.t1 > TRAIN.bout) this.bout = { hits: 0, sum: 0, top: 0, t0: now, t1: now };
    const b = this.bout;
    b.hits++;
    b.sum += dmg;
    b.t1 = now;
    b.top = Math.max(b.top, dmg);
    if (b.t1 - b.t0 > 2) this.record = Math.max(this.record, this.dps);
    if (soft) return;
    const id = this.lesson?.id, k = this.kind && now - this.kind.t < 1.3 ? this.kind.k : null;
    if (id === 'combo') { if (this.doneT < 0) { this.got = Math.min(3, this.game.combo.n) - 1; this._count(1); } }
    else if (id && id === k) this._count();
  }

  // the hero lets go a blow of this kind (charged, dash, plunge): the next hit is put down to it
  blow(kind) { if (kind) this.kind = { k: kind, t: this.game.time }; }

  update(dt) {
    const g = this.game, p = g.player, id = this.lesson?.id;
    p.deathless = true;
    // nobody goes down here
    for (const f of g.enemies) {
      f.sinceHit = (f.sinceHit ?? 9) + dt;
      if (f.hp <= 1) {
        f.hp = f.maxHp;
        g.fx.sparks(f.a.bonePos('chest', 0.4), '#e8c77a', 60, 1.7, { dust: true });
        g.events.push({ type: 'refill', at: f.pos.clone() });
      } else if (f.sinceHit > TRAIN.refill) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.7 * dt);
    }
    this.quiet = p.hp < (this._hp ?? p.hp) ? 0 : this.quiet + dt;
    if (this.quiet > TRAIN.healAfter) p.hp = Math.min(p.maxHp, p.hp + TRAIN.heal * dt);
    this._hp = p.hp;
    if (this.free && this.endless) { p.skillCd = Math.min(p.skillCd, 0.6); if (!p.bursting && p.state !== 'burst') p.burst = Math.min(100, p.burst + 40 * dt); }
    // the lesson
    for (const e of g.events) {
      if (e.seen) continue;
      e.seen = true;
      if (id === 'dodge' && e.type === 'evade' && e.team === 'hero') this._count();
      else if (id === 'skill' && e.type === 'skill' && e.team === 'hero') this._count();
    }
    if (id === 'burst' && p.bursting) this._count();
    if (id === 'lock' && g.lock) this._count();
    if (id === 'sprint' && this.doneT < 0) {
      const d = Math.hypot(p.pos.x - this.last.x, p.pos.z - this.last.z);
      if (p.state === 'move' && p.grounded && d < 1 && d > p.a.gait.run * 1.12 * dt) this._count(Math.min(d, 0.5));
    }
    this.last.copy(p.pos);
    const at = this.goal, u = this.lamp.u;
    if (at) {
      if (this._lit !== at) { this._lit = at; this.lamp.g.position.set(at.x, g.level.groundAt(at.x, at.z, 50, 0, 0), at.z); u.on.value = 0; }
      if (Math.hypot(p.pos.x - at.x, p.pos.z - at.z) < TRAIN.near) this._count();
    } else this._lit = null;
    u.time.value += dt;
    u.on.value = THREE.MathUtils.clamp(u.on.value + (this._lit ? 2.5 : -4) * dt, 0, 1);
    this.lamp.floor.opacity = 0.9 * u.on.value * (0.8 + 0.2 * Math.sin(u.time.value * 5));
    this.lamp.g.visible = u.on.value > 0;
    if (this.doneT >= 0 && (this.doneT -= dt) < 0) {
      this.at++;
      if (this.free) g.events.push({ type: 'trained' });
      this._begin();
    }
  }
}
