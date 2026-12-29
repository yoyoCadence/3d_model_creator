// The scenes' own bosses, "lords" (models: blender/build_monsters.py): great beasts, one to a scene, in place of the
// giant mecha / witch queen in the story and first in line in endless mode. This file has what they share; each lord
// has a file of its own (dragon.js). A lord is a spec like a monster's (monsters.js) with, besides:
//   body     [[metres ahead of the middle, radius], ...]: circles along the spine - what a blow has to reach
//   gait     its own walk and run { walk, run (m/s), walkStride, runStride (m) } at scale 1
//   turn     how fast it can come about (rad/s): slowly enough to get round behind it
//   (a move may set me.open while it leaves itself open: blows then count that many times over; main.js _damage)
//   lies     how long it lies there once felled (s)
//   enter    the move it arrives with; roar: the one it answers half health with
//   moves    name -> { run(g, f), w (how often), cool (s before it may come again), rest (s of quiet after it),
//            works(S): whether it makes sense now - S: { edge, dist, off, dy, clear, rage, stuck }, see LordBrain }
// A move is a little play written as a generator: it yields once a frame and gets that frame's dt back, so waits, marks
// and blows read from top to bottom; `finally` tidies up however it ends (lordkit.js: perform).
import { Brain } from './ai.js';
import { turn } from './lordkit.js';
import { DRAGON } from './dragon.js';
import { TENKO } from './tenko.js';
import { STAG } from './stag.js';
import { COLOSSUS } from './colossus.js';
import { KRAKEN } from './kraken.js';

export const LORDS = { magma: DRAGON, sky: TENKO, frost: STAG, ember: COLOSSUS, deep: KRAKEN };

export class LordBrain extends Brain {
  constructor(me, game) {
    super(me, game);
    this.cool = 0.6;
    this.wait = {};
    this.last = null;
    this.stuck = 0;
    this.came = this.roared = false;
  }

  think(dt) {
    const me = this.me, g = this.game, P = g.player, spec = me.a.spec, inp = { x: 0, y: 0, face: null, aimYaw: null };
    for (const k in this.wait) this.wait[k] -= dt;
    if (!me.alive || !P || me.state !== 'move') return inp;
    if (!this.came) { this.came = true; this._do(spec.enter); return inp; }
    if (!me.grounded) return inp;
    if (me.rage && !this.roared) { this.roared = true; this._do(spec.roar); this.cool = 0.4; return inp; }
    this.cool -= dt;
    if (!P.alive) return inp;
    const dx = P.pos.x - me.pos.x, dz = P.pos.z - me.pos.z, yaw = Math.atan2(dx, dz);
    const S = { dist: Math.hypot(dx, dz), edge: me.edge(P.pos.x, P.pos.z) - P.a.radius, off: Math.abs(turn(yaw - me.yaw)), dy: P.pos.y - me.pos.y,
      clear: this._clear(P), rage: !!me.rage, stuck: this.stuck > 0.8 };
    if (this.cool <= 0) {
      const can = Object.entries(spec.moves).filter(([n, m]) => m.w && !(this.wait[n] > 0) && m.works(S));
      const fresh = can.filter(([n]) => n !== this.last), from = fresh.length ? fresh : can;
      let r = Math.random() * from.reduce((a, [, m]) => a + m.w, 0);
      const pick = from.find(([, m]) => (r -= m.w) <= 0) || from[0];
      if (pick && this._do(pick[0])) return inp;
    }
    // come about, then walk at them; it stops short, and at the edge of anything it cannot walk over
    inp.face = yaw;
    const go = S.edge > (spec.hold ?? 1.2) && S.off < 0.7;
    this.stuck = (go && Math.hypot(me.vel.x, me.vel.z) < 0.25) || (S.edge > 5 && !S.clear) ? this.stuck + dt : Math.max(0, this.stuck - 2 * dt);
    if (go) {
      const k = S.edge > 4 ? 1 : 0.45;
      inp.x = Math.sin(yaw) * k;
      inp.y = -Math.cos(yaw) * k;
    }
    return inp;
  }

  _do(name) {
    const m = this.me.a.spec.moves[name];
    if (!m.run(this.game, this.me)) return false;
    const rest = this.game.RD.rest * (this.me.rage ? 0.65 : 1);
    this.last = name;
    this.stuck = 0;
    this.wait[name] = (m.cool ?? 0) * rest * (0.85 + 0.3 * Math.random());
    this.cool = (m.rest ?? 1.2) * rest;       // (counted once it is back on its feet: think)
    return true;
  }
}
