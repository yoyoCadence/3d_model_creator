// Opponent brains: produce the same input a player would (move stick + attack button) for a Player
// controller driven with camera yaw 0 (stick up = world -z). Melee fighters close in and swing; ranged
// ones (bow / rifles / spells) keep their distance, strafe, fire when they can see the player, and now and
// then dodge away from a swing at close range.
import * as THREE from 'three';
import { RANGED } from '../viewer.js';

export class Brain {
  constructor(me, game) {
    this.me = me;
    this.game = game;
    this.cool = 1.0 + Math.random() * 1.2;   // first swing comes a moment after landing
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.sideT = 2 + Math.random() * 2;
    this.ranged = !!RANGED[me.a.move?.name];
    this.check = { t: 0, from: me.pos.clone() };
    this.detour = 0;
    this.dodgeT = 2 + Math.random() * 2;    // seconds until the next dodge is considered
  }

  think(dt) {
    const me = this.me, P = this.game.player, inp = { x: 0, y: 0, face: null, aimYaw: null };
    this.cool -= dt;
    this.dodgeT -= dt;
    if (!me.a.move || !me.alive || ['hurt', 'attack', 'air', 'dodge'].includes(me.state) || !P || !P.alive) return inp;
    const dx = P.pos.x - me.pos.x, dz = P.pos.z - me.pos.z, dist = Math.max(1e-3, Math.hypot(dx, dz));
    const tx = dx / dist, tz = dz / dist;
    inp.face = Math.atan2(tx, tz);
    const reach = this.game.reach(me) + P.a.radius;
    // a shooter caught at close range by a winding-up hero: dash away (back and a little to the side)
    if (this.ranged && dist < 3.2 && P.state === 'attack' && this.dodgeT <= 0 && me.dodgeCd <= 0) {
      if (Math.random() < 0.4) {
        const ax = -tx - tz * this.side * 0.5, az = -tz + tx * this.side * 0.5, l = Math.hypot(ax, az);
        Object.assign(inp, { x: ax / l, y: -az / l, dodge: true });
        this.dodgeT = 5 + Math.random() * 3;
        return inp;
      }
      this.dodgeT = 1.2;  // decided not to: do not re-roll every frame of the same swing
    }
    let mx = 0, mz = 0, want = 0;
    if (this.ranged) {
      this.sideT -= dt;
      if (this.sideT < 0) { this.side = -this.side; this.sideT = 2 + Math.random() * 2; }
      if (dist > 11) [mx, mz, want] = [tx, tz, 1];
      else if (dist < 3.5) [mx, mz, want] = [-tx, -tz, 0.5];  // give ground slowly: a chaser can still catch them
      else [mx, mz, want] = [-tz * this.side, tx * this.side, 0.3];
    } else if (dist > reach * 0.85) [mx, mz, want] = [tx, tz, 1];

    // attack when in range, rested, and not more than two opponents swinging at once
    // shooters do not fire point-blank: a hero who closes in has earned the hit
    const inRange = this.ranged ? dist > 2.2 && dist < 13 && this._clear(P) : dist < reach;
    if (inRange && this.cool <= 0 && this.game.attackers() < 2 && P.state !== 'dead') {
      inp.attack = true;
      inp.aimYaw = inp.face;
      this.cool = this.ranged ? 3.0 + Math.random() * 1.5 : 1.9 + Math.random() * 1.4;
      return inp;
    }
    // keep apart from the other opponents
    let sx = 0, sz = 0;
    for (const o of this.game.enemies) {
      if (o === me || !o.alive) continue;
      const ox = me.pos.x - o.pos.x, oz = me.pos.z - o.pos.z, d = Math.hypot(ox, oz), R = me.a.radius + o.a.radius + 0.6;
      if (d < R && d > 1e-3) { sx += (ox / d) * (R - d); sz += (oz / d) * (R - d); }
    }
    mx += sx * 1.5;
    mz += sz * 1.5;
    // stuck on a wall: walk round it for a while (no navmesh; the level is mostly open)
    this.check.t += dt;
    if (this.check.t > 0.5) {
      const moved = me.pos.distanceTo(this.check.from);
      if (want > 0.5 && moved < 0.25 * me.a.gait.run * me.speedScale * this.check.t) this.detour = 0.9;
      this.check = { t: 0, from: me.pos.clone() };
    }
    if (this.detour > 0) {
      this.detour -= dt;
      const a = 1.2 * this.side;
      [mx, mz] = [mx * Math.cos(a) - mz * Math.sin(a), mx * Math.sin(a) + mz * Math.cos(a)];
      want = Math.max(want, 0.8);
    }
    const l = Math.hypot(mx, mz);
    if (l > 1e-3 && (want > 0 || l > 0.2)) {
      const k = Math.min(1, Math.max(want, l)) / l;
      inp.x = mx * k;   // camera yaw 0: stick right = +x, stick up = -z
      inp.y = -mz * k;
    }
    return inp;
  }

  // line of fire from my chest to the player's
  _clear(P) {
    const a = this.me.pos.clone().setY(this.me.pos.y + this.me.a.height * 0.6);
    const b = P.pos.clone().setY(P.pos.y + P.a.height * 0.6);
    const n = Math.ceil(a.distanceTo(b) / 0.5), p = new THREE.Vector3();
    for (let i = 1; i < n; i++) {
      p.lerpVectors(a, b, i / n);
      if (this.game.level.solidAt(p.x, p.y, p.z, 0)) return false;
    }
    return true;
  }
}

// The boss (a giant mecha): walks in to mid range and circles, fires its beam, and every few seconds
// crouches and leaps onto the player's spot; the landing sends out a shockwave ring (jump or dodge it).
// It never retreats or dodges, and blows do not stagger it (Player.armor).
export class BossBrain extends Brain {
  constructor(me, game) {
    super(me, game);
    this.slamCool = 2.5 + Math.random() * 1.5;
    this.cool = 1.5;
  }

  think(dt) {
    const me = this.me, P = this.game.player, inp = { x: 0, y: 0, face: null, aimYaw: null };
    this.cool -= dt;
    this.slamCool -= dt;
    if (!me.alive || me.state !== 'move' || !me.grounded || !P || !P.alive) return inp;
    const dx = P.pos.x - me.pos.x, dz = P.pos.z - me.pos.z, dist = Math.max(1e-3, Math.hypot(dx, dz));
    const tx = dx / dist, tz = dz / dist;
    inp.face = Math.atan2(tx, tz);
    const under = dist < me.a.radius + 2.2;   // the hero is right at its feet: stomp in place soon
    if (under) this.slamCool = Math.min(this.slamCool, 0.5);
    if (this.slamCool <= 0 && dist < 16) {
      const at = under ? me.pos : P.pos;
      this.game.bossSlam(me, at.x, at.z);
      this.slamCool = 5 + Math.random() * 2.5;
      this.cool = Math.max(this.cool, 1.4);
      return inp;
    }
    if (this.cool <= 0 && !under && dist < 18 && this.game.attackers() < 2 && this._clear(P)) {
      inp.attack = true;
      inp.aimYaw = inp.face;
      this.cool = 2.2 + Math.random() * 1.3;
      return inp;
    }
    this.sideT -= dt;
    if (this.sideT < 0) { this.side = -this.side; this.sideT = 2.5 + Math.random() * 2; }
    const [mx, mz, want] = dist > 7 ? [tx, tz, 0.85] : [-tz * this.side, tx * this.side, 0.3];
    inp.x = mx * want;
    inp.y = -mz * want;
    return inp;
  }
}
