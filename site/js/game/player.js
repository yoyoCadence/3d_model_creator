// Character controller shared by the player and the opponents (their AI feeds it the same kind of input):
// camera-relative movement, jump with clip phase driven by the vertical velocity, landing recovery,
// signature-move attack with its annotated hit frame, dodge dash (untouchable while it lasts), emote,
// stagger, knock-down.
import * as THREE from 'three';
import { JUMP } from './actor.js';

export const PHYS = {
  gravity: 22,     // m/s^2, a little heavier than real for snappy jumps
  jumpV: 7.2,      // -> ~1.2 m jump: enough for the low arena wall and the fallen lintel, not the dais in one go
  step: 0.36,      // stairs, the arena floor lip, the dais steps
  snap: 0.32,      // stay glued to the ground walking down slopes and steps
};

// dodge: a low dash where the stick points (a hop back with no stick); blows and shots pass through it
export const DODGE = { time: 0.3, speed: 13, cool: 0.8 };  // ~2.6 m
// grip on ice (rates for the velocity chase above; normal ground: accel 9, brake 13, attack 16, hurt 5)
export const ICE = { accel: 2.4, brake: 1.2, attack: 3, hurt: 1.3 };
// burst (the hero's meter move): a short crouch, a leap straight up, a shockwave on landing (main.js);
// untouchable from the press until just after touch-down
export const BURST = { full: 100, wind: 0.2, vy: 7.5, guard: 1.3 };
// the hero's heavier versions of the signature move:
//  charged - keep the attack button held after a swing: wind up (held pose, glowing), let go once charged
//            (`full` s; letting go sooner throws a normal swing)
//  plunge  - attack in the air: dive straight down, strike on landing (main.js: a small shockwave)
//  dash    - attack within `dashWin` s of a dodge ending: a quick lunging strike (ranged: a three-shot fan)
export const HEAVY = { start: 0.3, full: 0.65, max: 4, plungeVy: -16, dashWin: 0.3, dashGo: 2.4 };

// turning toward the stick: eases in for small corrections, capped (~750 deg/s) for big ones, so a reversal
// takes about a quarter second instead of snapping 40 deg in its first frame; an attack's auto-aim turns at
// `snap` (a quick swivel, done well before the blow lands)
export const TURN = { ease: 14, rate: 13, air: 5, snap: 26 };

const hitOf = (clip) => clip.userData?.hit ?? 0.45 * clip.duration;  // seconds into the clip its blow lands
const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const angleTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
// rotate a toward b by at most `rate` rad/s, easing (`ease` /s) over the last part
const turnCapped = (a, b, ease, rate, dt) => {
  const d = angleTo(a, b), w = Math.min(Math.abs(d) * ease, rate);
  return a + Math.sign(d) * Math.min(Math.abs(d), w * dt);
};

export class Player {
  constructor(actor, level) {
    this.a = actor;
    this.level = level;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.yaw = 0;
    this.grounded = true;
    this.state = 'move';
    this.stateT = 0;
    this.visY = 0;
    this.animSpeed = 0;
    this.onHit = null;  // (fighter, clip) => void, at the signature move's annotated hit frame
    this.team = 'hero';
    this.hp = this.maxHp = 100;
    this.invuln = 0;      // seconds of i-frames left after a hit
    this.strikeName = this.strike = this.carry = null;  // monsters: the move picked, under way, and what bears it along
    this.lead = 0.42;     // press -> blow lands (opponents telegraph theirs longer)
    this.speedScale = 1;
    this.tilt = 0;        // knock-down: fall backwards about the body's x axis
    this.lean = 0;        // forwards into a charge (the mecha boss, boss.js)
    this.gone = false;    // fully faded after a knock-down
    this.turnRate = null; // a lord comes about no faster than this (rad/s; lords.js)
    this.blown = new THREE.Vector3();  // a wind on this fighter (m/s), set afresh every frame it blows
    this.fly = new THREE.Vector3();  // ...and on the wing (state 'fly') this carries it (m/s), set by its move
    this.dodgeCd = 0;     // seconds until the next dodge
    this.dodgeK = this.coolK = 1;  // blessings (boons.js): the hero's dodge and E skill are ready again sooner
    this.buf = null;      // a press made a little too early: { k, t }
    this.aim = null;      // (input) => yaw | null: the hero's auto-aim, asked when the attack starts
    this.onLand = null;   // (fighter, fromLeap) => void
    this.armor = false;   // the boss: blows hurt but do not stagger
    this.leaping = false;
    this.chain = 0;       // hero combo: 1, 2, 3 (finisher), then back to 1
    this.chainT = 9;      // seconds since the last attack started
    this.chainWin = 0;    // ...and how long the next press may wait to continue the chain
    this.power = 0;       // seconds of ember burning left (faster attacks; main.js adds damage)
    this.burst = 0;       // burst meter (0..BURST.full), filled by main.js as blows land and are taken
    this.lunge = null;    // { x, z, stop }: melee auto-aim target to step in toward (set by main.js)
    this.lungeT = 0;
    this.lungeV = new THREE.Vector3();
    this.faceTo = null;   // attack aim the body is still swivelling to
    this.holdT = 0;       // seconds the attack button has been held (hero)
    this.sinceDodge = 9;  // seconds since the last dodge ended (dash attack window)
    this.charged = false; // winding up and fully charged
    this.plunging = false;
    this.onAction = null; // (fighter, kind) => void: 'windup', 'full' (charged), and the heavy blows 'charged', 'dash', 'plunge'
    this.ranged = false;  // the signature move is a shot (set by main.js)
    // E skill (hero): skills.js def set by main.js; onSkill(fighter, def) runs it. While it plays the hero is in
    // 'skill': not staggered by blows (still hurt), moved by skillVel or steerable at skillMobile x run speed
    this.skillDef = null;
    this.onSkill = null;
    this.skillCd = 0;
    this.skillDur = 0;
    this.skillVel = null;
    this.skillMobile = 0;
  }

  get alive() { return this.state !== 'dead'; }

  // the part of the body nearest (x, z) on the ground plan: a long beast is several circles along its spine (actor.js body)
  nearest(x, z) {
    let best = { x: this.pos.x, z: this.pos.z, r: this.a.radius }, edge = Infinity;
    for (const [at, r] of this.a.body || []) {
      const px = this.pos.x + Math.sin(this.yaw) * at, pz = this.pos.z + Math.cos(this.yaw) * at, e = Math.hypot(x - px, z - pz) - r;
      if (e < edge) { edge = e; best = { x: px, z: pz, r }; }
    }
    return best;
  }

  // how far (x, z) is from its skin (< 0: inside)
  edge(x, z) { const q = this.nearest(x, z); return Math.hypot(x - q.x, z - q.z) - q.r; }

  // off the ground on its own wings: nothing pulls it down and nothing is in its way until touchDown
  takeWing() {
    this.vel.set(0, 0, 0);
    this.fly.set(0, 0, 0);
    this.vy = 0;
    this.grounded = false;
    this._set('fly');
  }

  touchDown() {
    this.pos.y = this.level.groundAt(this.pos.x, this.pos.z, this.pos.y + 1, PHYS.step, this.a.radius * 0.5);
    this.visY = this.pos.y;
    this.grounded = true;
    this.vel.set(0, 0, 0);
    this._set('channel');
  }

  // another body for the same fighter (the hero changing character in mid-run): health, meters and everyone's hold on this fighter
  // stay, what the old body was doing does not (a burst paid for but not yet landed is paid back)
  wear(actor) {
    this.a = actor;
    if (this.bursting) this.burst = BURST.full;
    this.atk = this.buf = this.faceTo = this.lunge = this.aimTarget = null;
    this.lungeT = this.animSpeed = this.chain = 0;
    this.chainT = 9;
  }

  // drop = metres above the ground (opponents arrive by leaping in)
  spawn(x, y, z, yaw = 0, drop = 0) {
    this.pos.set(x, y, z);
    this.pos.y = this.level.groundAt(x, z, y + 1, PHYS.step, this.a.radius * 0.5) + drop;
    this.visY = this.pos.y;
    this.vel.set(0, 0, 0);
    this.vy = 0;
    this.yaw = yaw;
    this.grounded = true;
    this.leaping = this.hopping = this.lofted = false;
    this.molten = this.fallen = false;
    this.clear = null;        // (see offCliff)
    this.bursting = false;
    this.plunging = this.charged = false;
    this.holdT = 0;
    this.buf = null;          // (a press just before a restart is not carried over)
    this.sinceDodge = 9;
    this.skillVel = null;
    this.skillMobile = 0;
    this.tilt = this.lean = 0;
    this.gone = false;
    this._set('move');
    this.a.anim.loco(0);
    if (drop > 0) this._leaveGround(0);
    this._apply();
    this.a.root.updateMatrixWorld(true);
    this.a.springs.reset();
  }

  _set(state) {
    this.state = state;
    this.stateT = 0;
  }

  // ready for a new action (attack / jump / emote): free movement, a landing past its first frames,
  // or an attack past its cancel point
  get free() {
    const S = this.a.anim.shot;
    if (this.state === 'move' || this.state === 'emote') return true;
    if (this.state === 'hurt' || this.state === 'dead') return false;
    if (this.state === 'land') return this.stateT > (this.hardLanding ? 0.25 : 0.06);
    if (this.state === 'attack') return S && S.name === this.atk.clip.name && S.t >= this.atk.cancelAt;
    return false;
  }

  update(dt, inp, camYaw) {
    const A = this.a, G = A.gait, L = this.level, anim = A.anim;
    this.stateT += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.chainT += dt;
    this.sinceDodge += dt;
    this.skillCd = Math.max(0, this.skillCd - dt);
    this.power = Math.max(0, this.power - dt);
    if (this.clamT > 0 && this.team === 'hero') {              // a clam has hold of them (traps.js): every press pulls a little
      if (['attack', 'jump', 'dodge', 'ult', 'skill'].some((k) => inp[k])) this.clamT -= 0.2;
      if (this.clamT <= 0) this.invuln = Math.max(this.invuln, 0.5);
      inp = { x: 0, y: 0 };
      this.buf = null;
    }
    if (this.state === 'dead') inp = { x: 0, y: 0 };
    if (this.state === 'fly') {
      this.pos.addScaledVector(this.fly, dt);
      this.vel.set(this.fly.x, 0, this.fly.z);
      this.visY = this.pos.y;
      this.animSpeed = 0;
      return this._apply();
    }
    const yaw0 = this.yaw;
    // camera-relative intent: forward = away from the camera on the ground plane
    const mag = Math.min(1, Math.hypot(inp.x, inp.y));
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    let dx = 0, dz = 0;
    if (mag > 0.08) {
      dx = fx * inp.y - fz * inp.x;
      dz = fz * inp.y + fx * inp.x;
      const l = Math.hypot(dx, dz);
      dx /= l;
      dz /= l;
    }
    const wantsMove = mag > 0.08;
    // remember a press made a moment too early (mid-dodge, landing, attack recovery) for 0.2 s
    for (const k of ['attack', 'jump', 'dodge', 'ult', 'skill']) if (inp[k]) this.buf = { k, t: 0.2 };
    const want = (k) => this.buf?.k === k && ((this.buf = null), true);
    const hero = this.team === 'hero';
    this.holdT = inp.hold ? this.holdT + dt : 0;

    // --- actions -----------------------------------------------------------------------------------
    if (this.state === 'windup') this._windupTick(dt, inp, dx, dz, wantsMove, want);
    else if (this.grounded && this.free) {
      if (this.buf?.k === 'dodge' && this.dodgeCd <= 0 && want('dodge')) this._dodge(dx, dz, wantsMove);
      else if (this.buf?.k === 'ult' && this.burst >= BURST.full && want('ult')) this._burst();
      else if (this.buf?.k === 'skill' && this.skillDef && this.skillCd <= 0 && want('skill')) this._skill(inp);
      else if (want('jump')) this._jump();
      else if (A.move && want('attack')) {
        this._attack(wantsMove ? Math.atan2(dx, dz) : null, inp.aimYaw ?? this.aim?.(inp), hero && this.sinceDodge < HEAVY.dashWin ? 'dash' : null);
      } else if (hero && A.move && inp.hold && this.holdT >= HEAVY.start) this._windup();
      else if (inp.wave && anim.has('Wave') && this.state !== 'emote') {
        anim.play('Wave', { speed: 1.15, fade: 0.2 });
        this._set('emote');
      } else if (wantsMove && this.state !== 'move') {  // moving cancels a landing, an attack's recovery, an emote
        anim.loco(this.state === 'attack' ? 0.16 : 0.12);
        this._set('move');
      }
    } else if (hero && A.move && this.state === 'air' && !this.leaping && want('attack')) this._plunge();
    if (this.buf && (this.buf.t -= dt) <= 0) this.buf = null;
    if (this.state === 'emote' && anim.shot?.name !== 'Wave') this._set('move');
    if (this.state === 'attack' && (!anim.shot || anim.shot.name !== this.atk.clip.name)) this._set('move');
    if (this.state === 'land' && (!anim.shot || anim.shot.done)) this._set('move');
    if (this.state === 'charge' && this.stateT >= this.chargeT) this._leap();
    if (this.state === 'channel' && this.stateT >= this.chargeT) {
      anim.loco(0.2);
      this._set('move');
    }
    if (this.state === 'dodge' && this.stateT >= DODGE.time) {
      anim.loco(0.15);
      this._set('move');
      this.sinceDodge = 0;
    }
    if (this.state === 'skill' && this.stateT >= this.skillDur) {
      anim.loco(0.15);
      this._set('move');
      this.skillVel = null;
      this.skillMobile = 0;
    }
    if (this.state === 'hurt' && (anim.shot?.name !== 'Hit' || this.stateT > 0.5)) {
      if (anim.shot?.name === 'Hit') anim.loco(0.15);
      this._set('move');
    }
    if (this.state === 'move' && !wantsMove && inp.face !== undefined && inp.face !== null) {  // AI: square up to the target
      this.yaw = this.turnRate ? turnCapped(this.yaw, inp.face, 5, this.turnRate, dt) : turnTo(this.yaw, inp.face, 1 - Math.exp(-8 * dt));
    }

    // --- horizontal motion ---------------------------------------------------------------------------
    const mobile = this.state === 'move' || this.state === 'air' || this.state === 'emote' || (this.state === 'skill' && this.skillMobile > 0);
    const wade = this.wading = this.grounded && this.level.holes.length > 0 && !!this.level.inHole(this.pos.x, this.pos.z);   // (a broken pond, thinice.js)
    const top = (inp.walk ? G.walk : inp.sprint ? G.sprint : G.run) * this.speedScale * (wade ? 0.6 : 1);
    // pivot: a sharp change of direction eases the runner off a little while the body comes round (80% at a
    // full reversal) instead of sliding sideways at full speed; more than that made escaping a slam sluggish
    const pivot = wantsMove && this.grounded ? 0.8 + 0.2 * Math.sqrt((1 + Math.cos(angleTo(this.yaw, Math.atan2(dx, dz)))) / 2) : 1;
    const target = mobile && wantsMove ? mag * top * pivot * (this.state === 'skill' ? this.skillMobile : 1) : 0;
    // ice (霜月古城's frozen puddles): little grip, so starting, stopping and turning all drift
    const ice = this.onIce = this.grounded && L.onIce(this.pos.x, this.pos.z, this.pos.y);
    let k;
    if (!this.grounded) k = this.lofted === 'carried' ? 0 : this.lofted ? 3.6 : 2.2;  // a little air control
    else if (this.state === 'hurt' || this.state === 'dead') k = ice ? ICE.hurt : 5;  // slide out the knock-back
    else if (this.state === 'attack') k = ice ? ICE.attack : 16;  // plant the feet
    else if (target > this.vel.length()) k = ice ? ICE.accel : 9;  // accelerate
    else k = ice ? ICE.brake : 13;                     // brake
    const f = 1 - Math.exp(-k * dt);
    if (this.state === 'dodge') {  // fast out, easing to a stop (on ice it keeps sliding afterwards)
      const v = DODGE.speed * (1 - (ice ? 0.55 : 1) * (this.stateT / DODGE.time) ** 2) * this.speedScale;
      this.vel.set(this.dodge.x * v, 0, this.dodge.z * v);
    } else if (this.state === 'skill' && this.skillVel) {  // a skill carrying the hero along (a dash)
      this.vel.copy(this.skillVel);
    } else if (this.state === 'attack' && this.carry && this.stateT >= this.carry.t0 && this.stateT < this.carry.t1) {  // a monster's glide or leap
      this.vel.set(this.carry.x, 0, this.carry.z);
    } else if (this.state === 'attack' && this.lungeT > 0) {  // step-in at the start of a swing
      this.lungeT -= dt;
      this.vel.copy(this.lungeV);
    } else if (this.leaping) {
      // ballistic: keep the launch velocity, no air control
    } else {
      this.vel.x += (dx * target - this.vel.x) * f;
      this.vel.z += (dz * target - this.vel.z) * f;
    }
    if (wantsMove && (this.state === 'move' || this.state === 'air' || (this.state === 'skill' && this.skillMobile > 0))) {
      this.yaw = this.grounded ? turnCapped(this.yaw, Math.atan2(dx, dz), TURN.ease, this.turnRate ?? TURN.rate, dt)
        : turnTo(this.yaw, Math.atan2(dx, dz), 1 - Math.exp(-TURN.air * dt));
    }
    if (this.faceTo !== null && (this.state === 'attack' || this.state === 'skill')) {  // the attack's aim: swivel round quickly
      this.yaw = turnCapped(this.yaw, this.faceTo, 40, TURN.snap, dt);
      if (Math.abs(angleTo(this.yaw, this.faceTo)) < 0.01) this.faceTo = null;
    } else this.faceTo = null;
    const x0 = this.pos.x, z0 = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    const wind = this.blown.lengthSq() > 0 && this.alive;
    if (wind) { this.pos.x += this.blown.x * dt; this.pos.z += this.blown.z * dt; }
    if (!(this.hopping && this.through)) L.pushOut(this.pos, A.radius, A.height * 0.9, this.grounded ? PHYS.step : 0.05);
    this.offCliff();
    // opponents simply walking stop at the brink of lava; a blow, a dodge or a lunge does carry them in
    // (so do they at a ledge they would drop off with lava just beyond: no steering in the air)
    if (this.team === 'foe' && this.grounded && this.state === 'move' && L.lavaY !== null) {
      const { x, y, z } = this.pos;
      if (L.isLava(x, z, y) || (L.groundAt(x, z, y, PHYS.step, A.radius * 0.5) < y - PHYS.snap && L.isLava(x + this.vel.x * 0.35, z + this.vel.z * 0.35, y))) {
        this.pos.x = x0;
        this.pos.z = z0;
      }
    }
    const moved = Math.hypot(this.pos.x - x0, this.pos.z - z0) / Math.max(dt, 1e-4);
    if (this.grounded) {  // walls eat velocity: sliding along them keeps only the tangential part
      this.vel.x = (this.pos.x - x0) / Math.max(dt, 1e-4) - this.blown.x;
      this.vel.z = (this.pos.z - z0) / Math.max(dt, 1e-4) - this.blown.z;
    }

    this.blown.set(0, 0, 0);

    // --- vertical motion -------------------------------------------------------------------------------
    const margin = A.radius * 0.5;
    if (this.grounded) {
      const g = L.groundAt(this.pos.x, this.pos.z, this.pos.y, PHYS.step, margin);
      if (g >= this.pos.y - PHYS.snap) this.pos.y = g;
      else this._leaveGround(0);
    } else {
      this.vy -= PHYS.gravity * dt;
      this.pos.y += this.vy * dt;
      const g = L.groundAt(this.pos.x, this.pos.z, this.pos.y, PHYS.step, margin);
      if (this.pos.y <= g && this.vy <= 0) {
        this.pos.y = g;
        this._land();
      } else if (anim.shot?.name === 'Jump' && anim.shot.speed === 0) {
        // airborne pose follows the vertical velocity: take-off -> apex (tucked) -> falling
        const u = THREE.MathUtils.clamp((PHYS.jumpV - this.vy) / (2 * PHYS.jumpV), 0, 1);
        anim.shot.t = THREE.MathUtils.lerp(JUMP.takeoff, JUMP.fall, u);
      }
    }

    // --- animation speed + apply -------------------------------------------------------------------------
    // (a great beast coming about on the spot walks round: its feet do not swivel)
    const ground = this.grounded && this.state === 'move' ? moved + (this.turnRate ? Math.abs(angleTo(yaw0, this.yaw)) / Math.max(dt, 1e-4) * 0.55 : 0) : 0;
    this.animSpeed += (ground - this.animSpeed) * (1 - Math.exp(-14 * dt));
    if (this.grounded) {  // smooth step-ups (snap down at once so feet never float)
      this.visY = this.pos.y > this.visY ? this.visY + (this.pos.y - this.visY) * (1 - Math.exp(-22 * dt)) : this.pos.y;
    } else this.visY = this.pos.y;
    this._apply();
  }

  _apply() {
    if (this.state === 'dead' && this.a.spec.lies) {  // a lord goes down by itself (its own clip), and stays longer
      this.sink = this.molten ? 0 : Math.max(0, this.stateT - this.a.spec.lies) * 0.6;
      this.gone = this.stateT > this.a.spec.lies + 3.2;
    } else if (this.state === 'dead') {  // topple backwards, lie still, sink away
      const t = this.stateT;
      this.tilt = (Math.PI / 2) * Math.min(1, Math.max(0, (t - 0.15) / 0.45)) ** 2;
      this.sink = this.molten ? Math.max(0, t - 0.35) * 0.8 : this.team === 'foe' ? Math.max(0, t - 1.8) * 0.5 : 0;  // (the lava takes them quickly; the hero stays)
      this.gone = t > 3.2;
    } else {
      this.sink = 0;
      // dodge: lean into the dash (or back from a hop back), about the feet
      this.tilt = this.state === 'dodge' ? (this.dodge.back ? 0.12 : -0.3) * Math.sin(Math.PI * Math.min(1, this.stateT / DODGE.time)) : -this.lean;
    }
    this.a.root.position.set(this.pos.x, this.visY - (this.sink || 0), this.pos.z);
    this.a.root.rotation.set(-this.tilt, this.yaw, 0);
    if (this.a.ring) this.a.ring.visible = this.state !== 'fly';
    if (this.a.ring) this.a.ring.rotation.x = -Math.PI / 2 + this.tilt;  // the ground ring stays flat while the body leans
  }

  // falling past a sheer edge: the rock is a wall (near the top a foot still finds the ledge). Whoever is in it, by their own way or
  // shoved by another body, goes back to where they last were clear of it.
  offCliff() {
    const { x, y, z } = this.pos, L = this.level;
    if (L.brink === null) return;
    if (L.terrain(x, z) <= y + 0.8) this.clear = { x, z };
    else if (!this.grounded && !this.hopping && this.clear) {
      this.pos.x = this.clear.x;
      this.pos.z = this.clear.z;
      this.vel.x = this.vel.z = 0;
    }
  }

  // stagger: face the blow, slide back, play Hit (interrupts an attack before its hit frame)
  hurt(dir, power = 4) {
    // a skill in progress is not knocked off; a guarded elite only by a heavy blow
    if (!this.alive || this.armor || this.state === 'skill' || (this.guard && power < 6)) return;
    this.plunging = this.charged = false;
    this.vel.set(dir.x * power, 0, dir.z * power);
    this.yaw = Math.atan2(-dir.x, -dir.z);
    this.a.anim.play('Hit', { fade: 0.05, speed: 1.25 });
    this._set('hurt');
  }

  die(dir, power = 5) {
    if (!this.alive) return;
    this.plunging = this.charged = false;
    this.vel.set(dir.x * power, 0, dir.z * power);
    this.yaw = Math.atan2(-dir.x, -dir.z);
    this.a.anim.play('Hit', { fade: 0.05, speed: 0.8, hold: true });
    this._set('dead');
  }

  _dodge(dx, dz, moving) {
    if (moving) this.yaw = Math.atan2(dx, dz);  // dash where the stick points
    const s = moving ? 1 : -1;                   // no stick: hop straight back, still facing the fight
    this.dodge = { x: Math.sin(this.yaw) * s, z: Math.cos(this.yaw) * s, back: !moving };
    this.dodgeCd = DODGE.cool * this.dodgeK;
    this.evaded = false;
    // the Jump clip's crouch (f9: knees bent, arms swept back) reads as a low dash
    this.a.anim.play('Jump', { from: 9 / 24, speed: 0, fade: 0.05, hold: true });
    this._set('dodge');
  }

  // the boss's slam: crouch for `wind` seconds (the landing spot is marked meanwhile), then leap onto (x, z)
  slam(x, z, wind = 0.75, vy = 9.5) {
    this.slamTo = { x, z };
    this.leapVy = vy;
    this.yaw = Math.atan2(x - this.pos.x, z - this.pos.z) || this.yaw;
    this.vel.set(0, 0, 0);
    this.chargeT = wind;
    this.a.anim.play('Jump', { from: 9 / 24, speed: 0, fade: 0.15, hold: true });
    this._set('charge');
  }

  // the boss calling in its barrage: stand still and play `clip` for `t` seconds
  channel(t, clip, speed = 1) {
    this.vel.set(0, 0, 0);
    this.chargeT = t;
    this.a.anim.play(clip, { speed, fade: 0.15, hold: true });
    this._set('channel');
  }

  _leap() {
    const vy = this.leapVy ?? 9.5, T = (2 * vy) / PHYS.gravity;  // boss: ~0.86 s in the air, ~2 m high
    const dx = this.slamTo.x - this.pos.x, dz = this.slamTo.z - this.pos.z, d = Math.hypot(dx, dz);
    const v = Math.min(d / T, 16);
    this.vel.set(d > 1e-3 ? (dx / d) * v : 0, 0, d > 1e-3 ? (dz / d) * v : 0);
    this.grounded = false;
    this.vy = vy;
    this.leaping = true;
    this.a.anim.play('Jump', { from: JUMP.takeoff, speed: 0, fade: 0.05, hold: true });
    this._set('air');
  }

  // out of the lava: whatever was under way is dropped, a leap onto (x, z), `rise` metres above here (through =
  // nothing stops it)
  hopOut(x, z, rise = 0, through = false, vy = 7.5) {
    const dx = x - this.pos.x, dz = z - this.pos.z, T = (vy + Math.sqrt(Math.max(1, vy * vy - 2 * PHYS.gravity * rise))) / PHYS.gravity;
    this.plunging = this.charged = this.bursting = false;
    this.skillVel = null;
    this.skillMobile = this.lungeT = 0;
    this.buf = null;
    this.vel.set(dx / T, 0, dz / T);
    this.vy = vy;
    this.grounded = false;
    this.leaping = this.hopping = true;
    this.through = through;
    this.a.anim.play('Jump', { from: JUMP.takeoff, speed: 0, fade: 0.05, hold: true });
    this._set('air');
  }

  // a gust from below (a wind vent): straight up, steering as in a jump but better
  launch(vy, carried = false) {
    this.skillVel = null;
    this.skillMobile = this.lungeT = 0;
    this.grounded = this.leaping = this.hopping = false;
    this.lofted = carried ? 'carried' : true;
    this.vy = vy;
    this.a.anim.play('Jump', { from: JUMP.takeoff, speed: 0, fade: 0.08, hold: true });
    this._set('air');
  }

  // the hero's burst: spend the meter, crouch, leap straight up (main.js sends the shockwave on landing)
  _burst() {
    this.burst = 0;
    this.invuln = Math.max(this.invuln, BURST.guard);
    this.slam(this.pos.x, this.pos.z, BURST.wind, BURST.vy);
    this.bursting = true;
  }

  _jump() {
    this.grounded = false;
    this.vy = PHYS.jumpV;
    this.a.anim.play('Jump', { from: JUMP.takeoff, speed: 0, fade: 0.06, hold: true });
    this._set('air');
  }

  _leaveGround(vy) {  // walked off an edge
    this.grounded = false;
    this.vy = vy;
    if (this.state !== 'attack' && this.state !== 'hurt' && this.state !== 'dead') {
      this.a.anim.play('Jump', { from: JUMP.apex, speed: 0, fade: 0.2, hold: true });
      this._set('air');
    }
  }

  _land() {
    const impact = -this.vy, leap = this.leaping, hop = this.hopping;
    this.grounded = true;
    this.vy = 0;
    this.leaping = this.hopping = this.lofted = false;
    if (leap) this.vel.set(0, 0, 0);
    if (this.plunging) {  // the dive lands: main.js strikes round the spot, the move plays out from its blow
      this.plunging = false;
      this.vel.set(0, 0, 0);
      this.onLand?.(this, false, true);
      if (!this.alive || this.state === 'hurt') return;
      const clip = this.a.strikes[2], hitT = hitOf(clip);
      this.atk = { clip, hitT, speed: 1.3, cancelAt: hitT + 0.35 * (clip.duration - hitT), kind: 'plunge' };
      this.a.anim.play(clip.name, { from: hitT, speed: 1.3, fade: 0.04 });
      this._set('attack');
      return;
    }
    this.onLand?.(this, leap && !hop);  // (a hop out of the lava is nobody's slam)
    const anim = this.a.anim;
    if (this.state === 'attack' || this.state === 'hurt' || this.state === 'dead') return;
    this.hardLanding = impact > 12;
    if (anim.shot?.name === 'Jump') {  // continue the same clip: touch-down -> absorb -> settle
      anim.shot.t = Math.max(anim.shot.t, JUMP.touch);
      anim.shot.speed = this.hardLanding ? 1.1 : 1.7;
      anim.shot.hold = false;
    } else {
      anim.play('Jump', { from: JUMP.touch, speed: 1.7, fade: 0.08 });
    }
    this._set('land');
  }

  // strike: face the stick direction (or the camera's aim), speed the clip up so the blow lands
  // ~0.4 s after the press, fire onHit at the annotated frame
  // E skill: face the aim, play the def's clip (the signature move or Wave), start the cooldown; main.js
  // (onSkill) times the effect itself
  _skill(inp) {
    const def = this.skillDef, aim = inp.aimYaw ?? this.aim?.(inp);
    this.lunge = null;
    if (aim !== null && aim !== undefined) this.faceTo = aim;
    const name = def.clip === 'Wave' && this.a.anim.has('Wave') ? 'Wave' : this.a.move.name;
    const foe = this.team === 'foe';  // an elite: slower, readable, and less often
    this.a.anim.play(name, { fade: 0.08, speed: (def.speed ?? 1) * (foe ? 0.75 : 1) });
    this.vel.multiplyScalar(0.3);
    this.skillCd = def.cd * (foe ? 1.4 : this.coolK);
    this.skillDur = def.dur / (foe ? 0.75 : 1);
    this.skillVel = null;
    this.skillMobile = def.mobile ?? 0;
    this._set('skill');
    this.onSkill?.(this, def);
  }

  // the charged attack's wind-up: the move's pose part-way to the blow, held while the button stays down
  _windup() {
    const clip = this.a.strikes[2], hitT = hitOf(clip);
    this.charged = false;
    this.a.anim.play(clip.name, { from: hitT * 0.45, speed: 0, fade: 0.12, hold: true });
    this.vel.multiplyScalar(0.3);
    this._set('windup');
    this.onAction?.(this, 'windup');
  }

  _windupTick(dt, inp, dx, dz, wantsMove, want) {
    if (wantsMove) this.yaw = turnCapped(this.yaw, Math.atan2(dx, dz), TURN.ease, TURN.rate * 0.6, dt);
    if (!this.charged && this.stateT >= HEAVY.full) {
      this.charged = true;
      this.onAction?.(this, 'full');
    }
    if (this.dodgeCd <= 0 && want('dodge')) return this._dodge(dx, dz, wantsMove);  // dodging throws the charge away
    if (!inp.hold || this.stateT >= HEAVY.max) this._attack(null, inp.aimYaw ?? this.aim?.(inp), this.charged ? 'charged' : null);
  }

  // plunge: dive from the air with the move's wind-up pose; _land() strikes
  _plunge() {
    const clip = this.a.strikes[2], hitT = hitOf(clip);
    this.plunging = true;
    this.vy = Math.min(this.vy, HEAVY.plungeVy);
    this.vel.multiplyScalar(0.25);
    this.a.anim.play(clip.name, { from: hitT * 0.45, speed: 0, fade: 0.06, hold: true });
    this._set('plunge');
    this.onAction?.(this, 'plunge');
  }

  _attack(yaw, aimYaw, kind = null) {
    // each strike of the chain is a move of its own; opponents throw any of the three
    const own = this.a.spec.strikes?.[this.strikeName];  // a monster's own move (monsters.js), picked by its brain
    if (own?.play) { this.lunge = null; return void this.onStrike?.(this, own); }   // (a chief's: a play of its own, elites.js)
    // lock-on wins over the raw stick; turned to over the first few frames (update), not in one
    if (aimYaw !== undefined && aimYaw !== null) this.faceTo = aimYaw;
    else if (yaw !== null) this.faceTo = yaw;
    // hero combo: a press soon after the last swing could be cancelled continues the chain; the third is a
    // heavier, slightly quicker finisher (main.js: more damage and knock-back)
    // (a heavy attack - charged / dash - stands outside the chain and starts it over)
    this.chain = kind ? 0 : this.team === 'hero' && this.chainT < this.chainWin ? (this.chain % 3) + 1 : 1;
    const finisher = this.chain === 3;
    const clip = own ? this.a.anim.clip(this.strikeName) : this.a.strikes[kind === 'charged' ? 2 : kind === 'dash' ? 1 : this.team === 'hero' ? this.chain - 1 : Math.floor(Math.random() * 3)];
    const hitT = hitOf(clip);
    // the charged blow starts from the wind-up pose and comes out fast; the dash strike is quick too; a chained one
    // skips the first frames out of the resting pose, so it flows from the last
    const from = kind === 'charged' ? hitT * 0.45 : this.chain > 1 || kind === 'dash' ? 0.1 : 0;
    const lead = own ? own.lead * this.lead : this.lead * (this.power > 0 ? 0.8 : 1) / (finisher ? 1.15 : 1) * (kind === 'charged' ? 0.5 : kind === 'dash' ? 0.7 : 1);
    const speed = THREE.MathUtils.clamp((hitT - from) / lead, own ? 0.5 : 0.8, 2.6);
    this.atk = { clip, hitT, speed, cancelAt: hitT + 0.35 * (clip.duration - hitT), finisher, kind };
    this.chainT = 0;
    this.chainWin = this.atk.cancelAt / speed + 0.45;
    this.lungeT = 0;
    const far = kind === 'dash' ? HEAVY.dashGo : 1.2;  // the dash strike carries much further
    if (this.lunge) {
      const dx = this.lunge.x - this.pos.x, dz = this.lunge.z - this.pos.z, d = Math.hypot(dx, dz), go = Math.min(far, d - this.lunge.stop);
      if (go > 0.05) {
        this.lungeT = 0.16;
        this.lungeV.set(dx / d, 0, dz / d).multiplyScalar(go / 0.16);
      }
    } else if (kind === 'dash' && !this.ranged) {  // nothing to aim at: lunge straight ahead
      const a = this.faceTo ?? this.yaw;
      this.lungeT = 0.16;
      this.lungeV.set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(1.6 / 0.16);
    }
    this.lunge = null;
    this.a.anim.play(clip.name, { from, fade: kind === 'charged' ? 0.04 : this.chain > 1 ? 0.11 : 0.08, speed, events: [{ t: hitT, fn: () => this.onHit?.(this, clip) }] });
    if (kind) this.onAction?.(this, kind);
    this.vel.multiplyScalar(0.3);
    this._set('attack');
    this.strike = own || null;
    this.carry = null;
    if (own) this.onStrike?.(this, own);
  }
}
