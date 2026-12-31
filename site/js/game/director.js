// director.js: now and then the camera leaves the player's hands for a moment and tells the story:
//   enter  - a boss arrives: a low view of the place it comes to, its name on the screen (any button cuts it short)
//   fell   - the blow that brings a boss down, in slow motion, seen from the side
//   burst  - the hero's burst: a glance at the face while they crouch for the leap
//   last   - the last opponent of a wave falls: a breath of slow motion, the camera stays where it is
//   won / lost - the hero, seen from the front / from above, until the run is over
// It runs on real time and hands the game a slower clock (pace). While a shot is on nobody acts: the hero cannot be hurt, the
// opponents wait (holds). The page draws the bars and the name (`card`), see game.html. show = 'all' | 'boss' (no burst, no last) |
// 'off'; it stays out of a game that is stepped by hand (the checks) unless `force` is set.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = (u) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
export const FILM = {
  enter: { read: 2.3, most: 8, skip: 0.6, back: 0.6 },     // seconds the name stays / at the very most / before a button counts / to come back
  fell: { slow: 0.14, hold: 0.85, ease: 0.7, T: 2.6, skip: 1.2, back: 0.7 },
  burst: { slow: 0.3, T: 0.75, back: 0.14 },
  last: { slow: 0.3, hold: 0.28, ease: 0.3 },
  lost: { slow: 0.3, hold: 0.7, ease: 0.8 },
};
// what stands under a boss's name
const LATIN = { dragon: 'LORD OF THE BURNING DEEP', tenko: 'KEEPER OF THE CLOUD SHRINE', stag: 'KING OF THE FROSTBOUND CITY', colossus: 'HEART OF THE EMBER RUINS',
  kraken: 'SOVEREIGN OF THE SUNKEN PALACE', witch: 'QUEEN OF HEXES', ironhawk: 'WAR ENGINE', nightowl: 'WAR ENGINE' };

export class Director {
  constructor(game) {
    this.g = game;
    this.show = 'all';
    this.force = false;
    this.shot = null;
    this.debut = null;              // a boss that has just come (it takes a step until it knows where it will stand)
    this.drag = null;               // slow motion without a shot: { slow, hold, ease, t }
    this.w = 0;                     // how much of the picture is the director's (1 = all; falls to 0 on the way back)
    this.fov = 55;
    this.look = V();
    this.eye = V();
  }

  get live() { return this.show !== 'off' && (this.g.running || this.force); }
  // a shot has the reins (the hero stands, nobody is hurt, the opponents wait)
  get on() { return !!this.shot; }
  // where the shadows are to be sharp, if that is not round the hero
  get subject() { return this.shot && this.shot.kind !== 'burst' ? this.shot.at : null; }

  reset() {
    this.shot = this.drag = this.debut = null;
    this._home();
  }

  // the camera is the follow camera's again
  _home() {
    const cam = this.g.camera;
    this.w = 0;
    if (cam.fov === this.lens) return;
    cam.fov = this.lens;
    cam.updateProjectionMatrix();
  }

  // ---- the occasions (main.js) -------------------------------------------------------------------------------
  enter(f) {
    if (!this.live) return;
    const g = this.g, S = f.a.spec, [over, name] = S.lord ? S.title.split('・') : f.witch ? ['首領', f.bossName] : ['巨型機甲', S.name];
    const at = (f.lands || f.pos).clone();
    if (!S.lord) at.y = g.level.groundAt(at.x, at.z, at.y, 0.3, 0);                    // (it is still on its way down)
    this._roll({ kind: 'enter', f, at, size: this._size(f), card: { over, name, latin: LATIN[S.id] || '', hint: S.lord ? S.hint || '' : '' } });
    this._ahead();
  }

  // the way back ends behind the hero, with the boss ahead
  _ahead() {
    const g = this.g, p = g.player, at = this.shot.at;
    g.cam.yaw = Math.atan2(p.pos.x - at.x, p.pos.z - at.z);
    g.cam.swing = null;
  }

  fell(f) {
    if (!this.live || this.shot?.kind === 'fell') return;
    const p = this.g.player, mid = f.pos.clone().lerp(p.pos, Math.min(0.4, 2.2 / (f.pos.distanceTo(p.pos) + 0.01)));
    this._roll({ kind: 'fell', f, at: mid, size: this._size(f), away: Math.atan2(p.pos.x - f.pos.x, p.pos.z - f.pos.z), card: { over: '擊破', name: f.bossName || f.a.spec.name, fell: true } });
    this.g.events.push({ type: 'felled' });
  }

  burst(p) {
    if (!this.live || this.show !== 'all' || this.shot) return;
    this._roll({ kind: 'burst', f: p, at: p.pos.clone(), size: p.a.height, card: null });
  }

  last() {
    if (this.live && this.show === 'all' && !this.shot) this.drag = { ...FILM.last, t: 0 };
  }

  lost(p) {
    if (!this.live) return;
    this.drag = { ...FILM.lost, t: 0 };
    this._roll({ kind: 'lost', f: p, at: p.pos.clone(), size: p.a.height, card: null });
  }

  won(p) {
    if (!this.live) return;
    this._roll({ kind: 'won', f: p, at: p.pos.clone(), size: p.a.height, card: null });
    if (this.shot?.eye) p.yaw = Math.atan2(this.shot.eye.x - p.pos.x, this.shot.eye.z - p.pos.z);
  }

  // ---- every step ----------------------------------------------------------------------------------------------
  // the game's seconds for `dt` real ones
  pace(dt) {
    let k = 1;
    const slow = (S, t) => (t < S.hold ? S.slow : S.slow + (1 - S.slow) * smooth((t - S.hold) / S.ease));
    if (this.drag) {
      k = slow(this.drag, this.drag.t);
      if ((this.drag.t += dt) > this.drag.hold + this.drag.ease) this.drag = null;
    }
    const S = this.shot;
    if (S?.kind === 'fell') k = Math.min(k, slow(FILM.fell, S.t));
    else if (S?.kind === 'burst') k = Math.min(k, FILM.burst.slow);
    return dt * k;
  }

  // the player's hands are off while a shot is on; a button ends one that can be cut short
  take(inp) {
    const S = this.shot;
    if (!S) return inp;
    if (S.kind === 'won' && !S.waved && S.t > 0.35 && S.f.state === 'move') { S.waved = true; return { x: 0, y: 0, wave: true }; }
    const F = FILM[S.kind], press = inp.jump || inp.dodge || (S.kind === 'enter' && (inp.attack || inp.tap || inp.skill || inp.ult));
    if (F?.skip && S.t > F.skip && press) this.cut();
    return { x: 0, y: 0 };
  }

  // may this opponent act? (a lord arriving goes through with it: that is a move under way, not a decision)
  holds(f) { return this.on && !(this.shot.kind === 'enter' && this.shot.f === f && f.a.spec.lord && !f.brain.came); }

  cut() {
    const S = this.shot;
    if (!S) return;
    if (S.kind === 'enter') this._ahead();
    this.shot = null;
    this.back = FILM[S.kind]?.back ?? 0.5;
    this.g.player.invuln = Math.max(this.g.player.invuln, 0.8);
    const c = this.g.cam;          // (something stands on the way back: a cut)
    if (!this._between(c.target, this.eye, this.g.player)) this._home();
  }

  // after the follow camera has taken its place: put the camera where the shot wants it
  place(dt) {
    const g = this.g, cam = g.camera, D = this.debut;
    if (D && (!D.a.spec.lord || D.lands)) { this.debut = null; if (D.alive) this.enter(D); }
    const S = this.shot;
    if (S) {
      S.t += dt;
      if (!g.player || (S.kind !== 'won' && S.kind !== 'lost' && g.mode !== 'play' || g.travelling || (S.kind === 'lost' && g.player.alive))) this.reset();
      else this._play(S, dt);
    }
    if (!this.shot) {
      if (!this.w) return;
      if ((this.w -= dt / this.back) <= 0) return this._home();
    }
    const k = this.shot ? 1 : smooth(this.w), q = cam.quaternion.clone(), was = this.lens;
    cam.position.lerp(this.eye, k);
    const M = new THREE.Matrix4().lookAt(this.eye, this.look, cam.up), to = new THREE.Quaternion().setFromRotationMatrix(M);
    if (this.aside) to.multiply(new THREE.Quaternion().setFromAxisAngle(cam.up, Math.atan(this.aside * Math.tan(this.fov * Math.PI / 360) * cam.aspect)));
    cam.quaternion.copy(q).slerp(to, k);
    cam.fov = was + (this.fov - was) * k;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  get lens() { return this.g.camera.aspect < 1 ? 68 : 55; }

  // ---- inside --------------------------------------------------------------------------------------------------
  _size(f) { return Math.max(f.a.height, ...(f.a.body || []).map(([at, r]) => (Math.abs(at) + r) * 1.15)); }   // (a beast is longer than tall)

  _roll(S) {
    this.shot = null;
    const g = this.g, p = g.player, H = S.size, tall = S.tall = S.f.a.height;
    Object.assign(S, { t: 0, seen: -1 });
    S.out = 1;
    this.fov = this.lens * { enter: 0.8, fell: 0.82, burst: 0.62, won: 0.66, lost: 0.8 }[S.kind];
    const half = Math.tan(this.fov * Math.PI / 360), wide = Math.min(1, g.camera.aspect * 0.95);
    const far = (need) => need / half / wide;
    let V0 = null;
    if (S.kind === 'enter') {
      S.want = Math.atan2(p.pos.x - S.at.x, p.pos.z - S.at.z);
      V0 = this._stand(S.f, S.at, tall * 0.5, S.want, far(H * 0.86), -0.16 * tall, [0.5, 1.25], [-0.2, 1.18]);
    } else if (S.kind === 'fell') {
      const d = S.f.pos.distanceTo(p.pos);
      V0 = this._stand(S.f, S.at, tall * 0.42, S.away + Math.PI / 2, far(Math.max(H * 0.76, d * 0.46 + 0.6)), 0.08 * tall, [0, 0.9], [0.16, 1.1], true);
    } else if (S.kind === 'won') {                // (what was felled lies behind the hero)
      const B = g.enemies.find((e) => e.boss);
      V0 = this._stand(S.f, S.at, H * 0.55, B ? Math.atan2(p.pos.x - B.pos.x, p.pos.z - B.pos.z) : p.yaw, far(H * 0.64), -0.14 * H, [B ? 0.3 : 0.15, 2.6]);
    } else if (S.kind === 'lost') V0 = this._stand(S.f, S.at, H * 0.4, p.yaw, far(H * 0.55), H * 0.7, [0.35, 2.6]);
    else V0 = this._stand(S.f, S.at, H * 0.66, p.yaw, far(H * 0.52), -0.12 * H, [0.35, 2.4]);
    if (!V0) {                                    // nowhere to stand: the name alone, from where the camera is
      if (S.kind !== 'enter' && S.kind !== 'fell') return;
      V0 = { eye: g.camera.position.clone(), a: 0, d: 0 };
      S.still = true;
    }
    Object.assign(S, V0, { far });
    this.shot = S;
    this.aside = S.kind === 'enter' && g.camera.aspect > 1.2 && !S.still ? 0.3 : 0;    // (the name stands on the left)
    this.w = 1;
    this.back = 0.5;
    this.look.copy(S.at).setY(S.at.y + tall * 0.5);
    this.eye.copy(S.eye);
  }

  // a clear place `D` away from `at` (looking at `lift` above it, `up` above that), its bearing `off[0]` to `off[1]` to either side of
  // `want` (sides: whole turns are as good), and clear all along the way it will go from there (`turn` round, from `far` times as
  // far off); null when everything is in the way
  _stand(who, at, lift, want, D, up, [near, wide], [turn, far] = [0, 1], sides = false) {
    const from = at.clone().setY(at.y + lift), feet = at.clone().setY(at.y + Math.min(lift * 0.35, 0.6) + 0.25);   // (a brazier hides legs only)
    let best = null, score = Infinity;
    for (const back of sides ? [0, Math.PI] : [0]) for (const side of [1, -1]) for (let i = 0; i <= 6; i++) for (const k of [1, 0.84, 0.68]) {
      const off = near + (wide - near) * i / 6, a = want + back + side * off, d = D * k, s = (off - near) + (1 - k) * 2.2 + (side < 0 ? 0.05 : 0);
      if (s >= score) continue;
      const eye = this._at(from, a, d, up);
      if ([[0, 1], [0, far], [side * turn, 1], [side * turn, far]].every(([r, m]) => { const e = this._at(from, a + r, d * m, up); return this._roomy(e) && this._between(from, e, who) && this._between(feet, e, who); })) { best = { eye, a, d, side, up, lift }; score = s; }
    }
    return best;
  }

  _at(from, a, d, up) {
    const L = this.g.level, e = V(from.x + Math.sin(a) * d, from.y + up, from.z + Math.cos(a) * d);
    e.y = Math.max(e.y, L.terrain(e.x, e.z) + 0.4, L.groundAt(e.x, e.z, from.y + 1, 0, 0) + 0.4, this.g.cam.floor);
    return e;
  }

  // elbow room for the camera: a lantern's roof reaches further than the post one bumps into
  _roomy(e) {
    for (let k = 0; k < 6; k++) if (this.g.level.solidAt(e.x + Math.sin(k * 1.047) * 0.75, e.y + 0.1, e.z + Math.cos(k * 1.047) * 0.75, 0.05)) return false;
    return true;
  }

  // nothing solid from a to b, and nobody but `who`? (the first bit does not count: a body may stand against a wall)
  _between(a, b, who = null) {
    const L = this.g.level, d = a.distanceTo(b), p = V();
    const flat = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / flat, uz = (b.z - a.z) / flat;
    for (const f of [this.g.player, ...this.g.enemies]) {
      if (!f || f === who || f.buried) continue;
      const x = f.pos.x - a.x, z = f.pos.z - a.z, on = x * ux + z * uz;
      if (on > 0.4 && on < flat + this._size(f) * 0.8 && Math.abs(x * uz - z * ux) < Math.max(f.a.radius, this._size(f) * 0.5) + 0.2) return false;
    }
    for (let s = Math.min(0.8, d * 0.3); s <= d; s += 0.25) { p.lerpVectors(a, b, s / d); if (L.solidAt(p.x, p.y, p.z, 0.22)) return false; }
    return !L.solidAt(b.x, b.y, b.z, 0.22);
  }

  _play(S, dt) {
    const g = this.g, f = S.f, H = S.size, to = f.a.bonePos('chest', 0.55), ease = (k) => 1 - Math.exp(-k * dt);
    g.player.invuln = Math.max(g.player.invuln, 0.3);
    let turn = 0, close = 1;
    if (S.kind === 'enter') {
      // the name comes up when there is something to see
      const there = f.a.root.visible && !f.buried && Math.hypot(f.pos.x - S.at.x, f.pos.z - S.at.z) < H * 1.4;
      if (there && S.seen < 0 && (f.a.spec.lord || f.grounded)) {
        S.seen = S.t;
        g.events.push({ type: 'reveal', at: S.at.clone(), boss: f.a.spec.id });
        if (!f.a.spec.lord) {                       // one of the giants: the ground feels it, and it shows what it can do
          g.shake(S.at, 0.34);
          g.fx.shockwave(S.at.clone().setY(S.at.y + 0.08), H * 1.3, 0.6, f.witch ? '#c9a0ff' : '#ffd27a');
          g.fx.sparks(S.at.clone().setY(S.at.y + 0.1), '#cbb497', 46, 1.5, { dust: true });
          g.later(0.35, () => { if (this.shot === S && f.alive && f.a.move) f.a.anim.play(f.a.move.name, { fade: 0.2 }); });
        }
      }
      const neck = f.a.bonePos('head', 0.9).y, head = neck + 0.22 * S.tall + Math.max(0, neck - S.at.y - S.tall) * 0.9;   // (from the ground to the crown; howling, the muzzle is higher still)
      S.out += (THREE.MathUtils.clamp(S.far((head - S.at.y) * 0.7) / (S.d || 1), 1, 1.4) - S.out) * ease(3);    // (a neck thrown back needs more room)
      to.y = Math.max((S.at.y + head) / 2, to.y - 0.12 * S.tall, S.at.y + S.tall * 0.42);
      turn = -0.2 * smooth(S.t / 5);
      close = 1.18 - 0.2 * smooth(S.t / 4.5);
      const done = !f.a.spec.lord || (f.brain.came && f.state === 'move');
      if (!f.alive || S.t > FILM.enter.most || (S.seen >= 0 && done && S.t > S.seen + FILM.enter.read)) return this.cut();
    } else if (S.kind === 'fell') {
      to.y = Math.max(to.y, S.at.y + S.tall * 0.42);
      to.lerp(g.player.a.bonePos('chest', 0.55), 0.3);
      turn = 0.16 * smooth(S.t / FILM.fell.T);
      close = 1.1 - 0.14 * smooth(S.t / 1.2);
      if (S.seen < 0 && S.t > 0.5) S.seen = S.t;
      f.a.flash.value = Math.max(0, f.a.flash.value - dt * 5);          // (the flash of the blow runs on real time)
      if (S.t > FILM.fell.T) return this.cut();
    } else if (S.kind === 'burst') {
      to.copy(f.a.root.position).y += H * 0.68;
      close = 1.12 - 0.2 * smooth(S.t / FILM.burst.T);
      if (S.t > FILM.burst.T || !f.bursting || f.vy > 0) return this.cut();
    } else {
      turn = 0.055 * S.t;
      if (S.kind === 'lost') { to.y = f.a.root.position.y + H * 0.3 * (1 - smooth(S.t / 1.6)) + 0.15; close = 1 + 0.28 * smooth(S.t / 7); }
    }
    if (!S.still) {
      const from = S.at.clone().setY(S.at.y + S.lift), e = this._at(from, S.a + S.side * turn, S.d * close * S.out, S.up + (S.kind === 'lost' ? H * 0.4 * smooth(S.t / 7) : 0));
      if (S.t <= dt * 1.5 || this._between(from, e, f)) this.eye.copy(e);
    }
    if (S.t <= dt * 1.5) this.look.copy(to); else this.look.lerp(to, ease(S.kind === 'enter' ? 5 : 8));
    const shake = g.cam.shake > 0 ? (g.cam.shake / 0.25) ** 2 * 0.05 * g.cam.shakeScale : 0;
    if (shake) this.eye.y += Math.sin(S.t * 77) * Math.min(0.12, shake);
  }
}
