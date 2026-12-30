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
    this.pressT = 0;                         // shooters: seconds a hero has been on top of them
    this.skillWait = 3 + Math.random() * 2;  // elites: first skill a few seconds after landing
  }

  think(dt) {
    const me = this.me, P = this.game.player, inp = { x: 0, y: 0, face: null, aimYaw: null };
    this.cool -= dt;
    this.dodgeT -= dt;
    this.skillWait -= dt;
    if (!me.a.move || !me.alive || ['hurt', 'attack', 'dodge'].includes(me.state) || !P || !P.alive) return inp;
    const dx = P.pos.x - me.pos.x, dz = P.pos.z - me.pos.z, dist = Math.max(1e-3, Math.hypot(dx, dz));
    const tx = dx / dist, tz = dz / dist;
    if (me.state === 'air') {  // keep steering over whatever it jumped
      if (this.hopDir) [inp.x, inp.y] = [this.hopDir[0], -this.hopDir[1]];
      return inp;
    }
    this.hopDir = null;
    inp.face = Math.atan2(tx, tz);
    const reach = (me.a.spec.hold ?? this.game.reach(me)) + P.a.radius;
    if (this._first?.(dist)) return inp;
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
      // give ground slowly when pressed; a hero who keeps up for 2.5 s winds them: they stand for 1.2 s
      // (otherwise they back off a step during every swing and lead a melee hero round the ruins)
      this.pressT = dist < 3.5 ? this.pressT + dt : 0;
      if (this.pressT > 3.7) this.pressT = 0;
      // no line of fire for 1.5 s (a wall between): go and find one (over a low wall if need be) rather than
      // stand there - a hero outside the ring wall and a shooter inside it could otherwise wait forever
      this.blindT = dist < 13 && !this._clear(P) ? (this.blindT || 0) + dt : 0;
      if (dist > 11 || this.blindT > 1.5) [mx, mz, want] = [tx, tz, 1];
      else if (dist < 3.5) { if (this.pressT < 2.5) [mx, mz, want] = [-tx, -tz, 0.5]; }
      else [mx, mz, want] = [-tz * this.side, tx * this.side, 0.3];
    } else if (dist > reach * 0.85) [mx, mz, want] = [tx, tz, 1];

    // elites: their character's E skill when the hero is within its reach (skills.js `range`)
    const S = me.skillDef;
    // (a healing skill is also worth casting from afar once hurt)
    const wantSkill = dist < (S?.range ?? 6) || (S?.heal && me.hp < me.maxHp * 0.7);
    if (S && me.skillCd <= 0 && this.skillWait <= 0 && wantSkill && this.game.attackers() < 2 && (S.self || this._clear(P))) {
      this.skillWait = 2 + Math.random() * 2;
      return Object.assign(inp, { skill: true, aimYaw: inp.face });
    }
    if (this._strike(dist, reach, P)) {
      inp.attack = true;
      inp.aimYaw = inp.face;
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
    // and out of the spilled braziers' fire (they will still burn if knocked or lured into it)
    for (const f of this.game.braziers?.fires || []) {
      if (f.t > 7) continue;
      const ox = me.pos.x - f.x, oz = me.pos.z - f.z, d = Math.hypot(ox, oz), R = f.R + me.a.radius + 0.5;
      if (d < R && d > 1e-3) { mx += (ox / d) * (R - d) * 2.5; mz += (oz / d) * (R - d) * 2.5; }
    }
    // stuck (no navmesh; the level is mostly open): hop a low wall, otherwise walk round, trying the
    // other side if that fails too
    this.check.t += dt;
    if (this.check.t > 0.5) {
      const moved = me.pos.distanceTo(this.check.from);
      if (want > 0.5 && moved < 0.25 * me.a.gait.run * me.speedScale * this.check.t) {
        this.stuckN = (this.stuckN || 0) + 1;
        // a jar in the way (they can stand close enough to a pillar to wedge a fighter between): kick it over
        this.game.props?.blast(me.pos.x, me.pos.y, me.pos.z, me.a.radius + 0.12, true);
        if (this._lowAhead(mx, mz)) this.hop = true;
        else {
          this.detour = 1.2;
          if (this.stuckN % 2 === 0) this.side = -this.side;
        }
      } else this.stuckN = 0;
      this.check = { t: 0, from: me.pos.clone() };
    }
    if (this.detour > 0) {
      this.detour -= dt;
      const a = (this.stuckN > 3 ? 2.5 : 1.2) * this.side;   // (going round has not helped: back off first)
      [mx, mz] = [mx * Math.cos(a) - mz * Math.sin(a), mx * Math.sin(a) + mz * Math.cos(a)];
      want = Math.max(want, 0.8);
    }
    const l = Math.hypot(mx, mz);
    if (l > 1e-3 && (want > 0 || l > 0.2)) {
      const k = Math.min(1, Math.max(want, l)) / l;
      inp.x = mx * k;   // camera yaw 0: stick right = +x, stick up = -z
      inp.y = -mz * k;
    }
    if (this.hop && me.grounded && l > 1e-3) {
      inp.jump = true;
      this.hop = false;
      this.hopDir = [mx / l, mz / l];
    }
    return inp;
  }

  // strike now? when in range, rested, and not more than two opponents swinging at once (sets the rest that follows)
  _strike(dist, reach, P) {
    const me = this.me;
    if (this.cool > 0 || this.game.attackers() >= 2 || P.state === 'dead') return false;
    // shooters do not fire point-blank: a hero who closes in has earned the hit
    if (!(this.ranged ? dist > 2.2 && dist < 13 && this._clear(P) : dist < reach)) return false;
    this.cool = (this.ranged ? 3.0 + Math.random() * 1.5 : 1.9 + Math.random() * 1.4) * this.game.RD.rest * (me.restMul ?? 1);
    return true;
  }

  // something solid just ahead at knee height but clear at head-of-a-jump height: a wall worth hopping
  _lowAhead(mx, mz) {
    const me = this.me, l = Math.hypot(mx, mz);
    if (l < 1e-3) return false;
    const x = me.pos.x + (mx / l) * (me.a.radius + 0.45), z = me.pos.z + (mz / l) * (me.a.radius + 0.45), L = this.game.level;
    return L.solidAt(x, me.pos.y + 0.45, z, 0) && !L.solidAt(x, me.pos.y + 1.05, z, 0);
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

// A scene's monster (monsters.js): the same legs, but it picks among moves of its own by how far the hero is, each
// with its own pause; the fox steps out of the world when someone stays on top of it.
export class MonsterBrain extends Brain {
  constructor(me, game) {
    super(me, game);
    this.ranged = me.a.spec.reach === 'ranged';
    this.wait = {};
    this.blinkCool = 2;
    this.near = 0;
    this.last = null;
  }

  think(dt) {
    for (const k in this.wait) this.wait[k] -= dt;
    this.blinkCool -= dt;
    const P = this.game.player, me = this.me, spec = me.a.spec;
    if (spec.blink && P?.alive) this.near = Math.hypot(P.pos.x - me.pos.x, P.pos.z - me.pos.z) < spec.blink - 0.8 ? this.near + dt : Math.max(0, this.near - dt);
    return super.think(dt);
  }

  // crowded for a moment: gone, and back some way off
  _first() {
    if (!this.me.a.spec.blink || this.blinkCool > 0 || this.near < 0.9 || this.me.state !== 'move' || !this.me.grounded) return false;
    this.game.blink(this.me, { color: this.me.a.spec.wisp || '#8fc4ff', r0: 5, r1: 3 });
    this.blinkCool = 6 + Math.random() * 3;
    this.near = 0;
    this.cool = Math.min(this.cool, 0.9);
    return true;
  }

  _strike(dist, reach, P) {
    const me = this.me, g = this.game;
    if (this.cool > 0 || g.attackers() >= 2 || P.state === 'dead') return false;
    const edge = dist - P.a.radius, can = Object.entries(me.a.spec.strikes).filter(([n, s]) =>
      edge >= (s.min ?? 0) && edge <= s.max && !(this.wait[n] > 0) && Math.abs(P.pos.y - me.pos.y) < (s.clear ? 3 : 1.2) && (!s.clear || this._clear(P)));
    if (!can.length) return false;
    // (the last one again only if nothing else will do)
    const fresh = can.filter(([n]) => n !== this.last), from = fresh.length ? fresh : can;
    let r = Math.random() * from.reduce((a, [, s]) => a + s.w, 0);
    const [name, S] = from.find(([, s]) => (r -= s.w) <= 0) || from[0];
    me.strikeName = this.last = name;
    this.wait[name] = (S.cool ?? 0) * (0.8 + 0.4 * Math.random());
    this.cool = (this.ranged ? 2.6 + Math.random() * 1.4 : 1.7 + Math.random() * 1.3) * g.RD.rest * (me.restMul ?? 1);
    return true;
  }
}

// specials in turn: every one of the list once in a random order, then over again, never the same twice running
class Deck {
  constructor(names, first = null) {
    this.names = names;
    this.left = first ? [first, ...this._mix(names.filter((n) => n !== first))] : this._mix(names);
    this.last = null;
  }

  _mix(a) { return a.map((n) => [Math.random(), n]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); }

  // the next one that `works` right now (tried in turn; the ones passed over keep their place), or null
  draw(works) {
    for (let round = 0; round < 2; round++) {
      const i = this.left.findIndex(works);
      if (i >= 0) return (this.last = this.left.splice(i, 1)[0]);
      // none of those left: the used ones come back, the last one at the very end
      const back = this._mix(this.names.filter((n) => !this.left.includes(n) && n !== this.last));
      this.left.push(...back, ...(this.last && !this.left.includes(this.last) ? [this.last] : []));
    }
    return null;
  }
}

// The boss (a giant mecha): walks in to mid range and circles, fires its beam, and every few seconds uses a
// special, one of a shuffled deck: it crouches and leaps onto the player's spot (the landing sends out a
// shockwave ring: jump or dodge it; a player at its feet gets a stomp in place); raises an arm and calls a
// barrage of shells down around them (leave the red circles; a hugger gets free hits during the call, then
// must break off); swings a cutting beam across a wedge; charges down a lane (both in boss.js). Below half
// health it is enraged: specials come sooner, each slam is followed by a second leap (not the stomp in
// place), the barrage is bigger, the beam comes back, the charge is repeated. It never retreats or dodges,
// and blows do not stagger it (Player.armor).
export class BossBrain extends Brain {
  constructor(me, game) {
    super(me, game);
    this.slamCool = 2.5 + Math.random() * 1.5;
    this.sinceSlam = 9;
    this.cool = 1.5;
    this.deck = new Deck(['slam', 'barrage', 'sweep', 'rush'], 'slam');
    this.chain = 0;         // follow-up leaps left in this slam (enraged: one)
    this.again = false;
  }

  // called by the game when a leap lands
  landed() {
    if (this.chain > 0) {
      this.chain--;
      this.again = true;
    }
  }

  think(dt) {
    const me = this.me, P = this.game.player, inp = { x: 0, y: 0, face: null, aimYaw: null };
    this.cool -= dt;
    this.slamCool -= dt;
    this.sinceSlam += dt;
    if (!me.alive || me.state !== 'move' || !me.grounded || !P || !P.alive) return inp;
    const dx = P.pos.x - me.pos.x, dz = P.pos.z - me.pos.z, dist = Math.max(1e-3, Math.hypot(dx, dz));
    const tx = dx / dist, tz = dz / dist;
    inp.face = Math.atan2(tx, tz);
    if (this.again) {  // enraged: straight into a second leap at wherever the player went
      this.again = false;
      if (dist < 16) {
        this.game.bossSlam(me, P.pos.x, P.pos.z, 0.45);
        this.sinceSlam = 0;
        this.slamCool = Math.max(this.slamCool, 3.5 + Math.random() * 1.5);  // the rest counts from the last leap
        return inp;
      }
    }
    // the hero is right at its feet: stomp in place soon, but leave at least 2.6 s between slams so a melee
    // hero gets a window to hit back
    const under = dist < me.a.radius + 2.2;
    if (under && this.sinceSlam > 2.6) this.slamCool = Math.min(this.slamCool, 0.5);
    // far off (the player went round the outer ruins, the ring wall in the way; it has no path-finding):
    // close in with a leap that lands well short of them, marked like any other
    if (this.slamCool <= 0 && dist >= 16) {
      const L = Math.min(dist - 5, 13);
      this.game.bossSlam(me, me.pos.x + tx * L, me.pos.z + tz * L);
      this.sinceSlam = 0;
      this.chain = 0;
      this.slamCool = (2 + Math.random()) * this.game.RD.rest;
      this.cool = Math.max(this.cool, 1.4);
      return inp;
    }
    if (this.slamCool <= 0 && dist < 16) {
      const rest = (me.rage ? 3.5 + Math.random() * 1.5 : 5 + Math.random() * 2.5) * this.game.RD.rest;
      let took = 0;
      const pick = this.deck.draw((name) => {
        if (name === 'slam') return true;
        if (name === 'barrage') return true;  // right at its feet too: the first shell drops on the hugger
        if (!this._clear(P) || (name === 'sweep' && (under || dist > 11))) return false;  // (a hugger is under the beam)
        return (took = this.game.bossMove(me, name)) > 0;
      }) || 'slam';
      if (pick === 'barrage') this.game.bossBarrage(me);
      if (pick === 'slam') {
        const at = under ? me.pos : P.pos;
        this.game.bossSlam(me, at.x, at.z);
        this.sinceSlam = 0;
        this.chain = me.rage && !under ? 1 : 0;  // a stomp in place is not chased by a second leap
      }
      this.slamCool = rest + took;
      this.cool = Math.max(this.cool, 1.4);
      return inp;
    }
    if (this.cool <= 0 && !under && dist < 18 && this.game.attackers() < 2 && this._clear(P)) {
      inp.attack = true;
      inp.aimYaw = inp.face;
      this.cool = (2.2 + Math.random() * 1.3) * this.game.RD.rest;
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

// The witch queen (the second boss, a giant 方塊魔女): a caster who keeps 6-9 m away, circling. In turn she
// throws a slow ring of orbs out all round her (slip through a gap, jump it, dodge), marks poison pools round
// the hero, crosses three lanes of light on them, or sends homing orbs (both in boss.js), and fires bolts
// between them; anyone who gets in close is left behind by a blink (and the blink comes now and then anyway).
// Enraged below half health (main.js _phase): a second ring, a second star, more orbs, quicker spells.
export class WitchBrain extends Brain {
  constructor(me, game) {
    super(me, game);
    this.cool = 1.2;
    this.spell = 3 + Math.random();      // seconds to the next spell
    this.deck = new Deck(['ring', 'pools', 'star', 'hunt']);
    this.blinkCool = 4;
    this.close = 0;                      // seconds the hero has been inside 3.5 m
  }

  think(dt) {
    const me = this.me, P = this.game.player, inp = { x: 0, y: 0, face: null, aimYaw: null };
    const quick = (me.rage ? 0.7 : 1) * this.game.RD.rest;
    this.cool -= dt;
    this.spell -= dt;
    this.blinkCool -= dt;
    if (!me.alive || !P || !P.alive) return inp;
    const dx = P.pos.x - me.pos.x, dz = P.pos.z - me.pos.z, dist = Math.max(1e-3, Math.hypot(dx, dz));
    // (counted whatever she is doing: casting or swinging at a hugger does not reset it)
    this.close = dist < me.a.radius + 2.6 ? this.close + dt : 0;
    if (me.state !== 'move' || !me.grounded) return inp;
    const tx = dx / dist, tz = dz / dist;
    inp.face = Math.atan2(tx, tz);
    // at her skirts for a moment: blink away (a hugger gets ~1 s of hits in first)
    if (this.blinkCool <= 0 && (this.close > 0.9 || Math.random() < dt / 9)) {
      this.game.witchBlink(me);
      this.blinkCool = (5 + Math.random() * 2) * quick;
      this.close = 0;
      this.cool = Math.min(this.cool, 0.6);  // a bolt soon after she reappears
      return inp;
    }
    if (this.spell <= 0 && dist < 16) {
      const pick = this.deck.draw(() => true);
      if (pick === 'ring') this.game.witchRing(me);
      else if (pick === 'pools') this.game.witchPools(me);
      else this.game.bossMove(me, pick);
      this.spell = (4.5 + Math.random() * 2) * quick;
      this.cool = Math.max(this.cool, 1.3);
      return inp;
    }
    // bolts only from beyond arm's length: at her skirts her answer is the blink (like the other shooters,
    // she does not fire point-blank)
    if (this.cool <= 0 && dist > me.a.radius + 2.6 && dist < 16 && this.game.attackers() < 2 && this._clear(P)) {
      inp.attack = true;
      inp.aimYaw = inp.face;
      this.cool = (1.8 + Math.random() * 1.2) * quick;
      return inp;
    }
    // keep her distance: back off when pressed, come closer from afar, otherwise circle
    this.sideT -= dt;
    if (this.sideT < 0) { this.side = -this.side; this.sideT = 2.5 + Math.random() * 2; }
    const [mx, mz, want] = dist > 10 ? [tx, tz, 0.8] : dist < 5 ? [-tx, -tz, 0.6] : [-tz * this.side, tx * this.side, 0.35];
    inp.x = mx * want;
    inp.y = -mz * want;
    return inp;
  }
}
