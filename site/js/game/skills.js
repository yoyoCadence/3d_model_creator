// The hero's E skills: one per character, built from the character's own move clip (or the shared Wave)
// plus effects. A def: name, cd (cool-down, s), clip ('move' | 'Wave') and its speed, dur (s the hero stays
// busy in Player's 'skill' state), fire (s after the press the effect starts; defaults to the move's hit
// frame), mobile (steer at this x run speed while it lasts), run(g, f): the effect, g being the Game.
//
// The Game helpers used here (main.js): skillArea(f, at, R, dmg, opts) -> foes hit (opts: hitSet, stun,
// stunColor, slow, soft = no stagger / hit-stop), skillHit(f, t, dir, dmg, opts), skillTarget(f, max),
// later(s, fn), zone({ update(dt) -> keep?, dispose() }), ground(x, z, y), shieldUp(f, hp, s), markColor(f), fx, scene.
// Elite opponents cast these too (team 'foe': their target is the hero); `range` is how close the hero must
// be for the AI to cast, `self` = needs no line of sight.
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';

const glow = (c, o = 1) => {
  const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  m.userData.outlineParameters = NO_OUTLINE;
  return m;
};
const dispose = (scene, obj) => {
  scene.remove(obj);
  obj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
};

// where a skill aims: the nearest opponent in front within `max` (its feet), else `d` metres straight ahead
function aimAt(g, f, max, d) {
  const t = g.skillTarget(f, max);
  const at = t ? t.pos.clone() : new THREE.Vector3(f.pos.x + Math.sin(f.yaw) * d, f.pos.y, f.pos.z + Math.cos(f.yaw) * d);
  at.y = g.ground(at.x, at.z, f.pos.y);
  return at;
}

// a glowing ball thrown in an arc (about 2.4 m high at the top) from `from` to `to`; `done` on landing
export function lob(g, from, to, dur, color, done) {
  const obj = new THREE.Group();
  obj.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), glow('#ffffff', 0.9)), new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), glow(color, 0.6)));
  obj.position.copy(from);
  g.scene.add(obj);
  let t = 0, trail = 0;
  g.zone({
    update: (dt) => {
      t += dt;
      const u = Math.min(1, t / dur);
      obj.position.lerpVectors(from, to, u);
      obj.position.y += 2.4 * 4 * u * (1 - u);
      if ((trail += dt) > 0.04) { trail = 0; g.fx.sparks(obj.position, color, 3, 0.25); }
      if (u < 1) return true;
      done();
      return false;
    },
    dispose: () => dispose(g.scene, obj),
  });
}

const fromChest = (f) => f.a.bonePos('chest', 0.6);
const fwd = (yaw) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));

export const SKILLS = {
  // anvil: the hammer splits the ground - four eruptions marching out ahead, each foe struck once
  anvil: {
    name: '地裂', cd: 7, clip: 'move', speed: 1.4, dur: 0.95, range: 5.5,
    run(g, f) {
      const o = f.pos.clone(), d = fwd(f.yaw), hit = new Set();
      g.cam.shake = Math.max(g.cam.shake, 0.3);
      for (let k = 0; k < 4; k++) {
        g.later(0.09 * k, () => {
          const at = o.clone().addScaledVector(d, 1.3 + 1.25 * k);
          at.y = g.ground(at.x, at.z, o.y);
          g.fx.shockwave(at.clone().setY(at.y + 0.05), 1.4, 0.32, '#e0a060');
          g.fx.sparks(at.clone().setY(at.y + 0.2), '#cbb497', 22, 1.7, { dust: true });
          g.fx.sparks(at.clone().setY(at.y + 0.3), '#ff9a4a', 14, 1.3);
          g.skillArea(f, at, 1.4, 38, { hitSet: hit });
          g.events.push({ type: 'blast', at });
        });
      }
    },
  },

  // verdant: a blessing of the grove - heals the hero and binds everyone close in vines for a moment
  verdant: {
    name: '森林祝福', cd: 11, clip: 'move', speed: 1.2, dur: 0.9, range: 3.4, self: true, heal: true,
    run(g, f) {
      const at = f.pos.clone(), heal = Math.min(25, f.maxHp - f.hp);
      f.hp += heal;
      g.events.push({ type: 'heal', n: 25, at: f.a.bonePos('chest', 0.9) });
      g.fx.shockwave(at.clone().setY(at.y + 0.06), 3.6, 0.45, '#8dffa8');
      g.fx.sparks(at.clone().setY(at.y + 0.5), '#8dffa8', 50, 1.4);
      g.fx.decal(at.clone().setY(at.y + 0.04), 3.6, 2.2, '#5fd17a', { ring: true, opacity: 0.6 });
      g.skillArea(f, at, 3.6, 18, { stun: 2.2, stunColor: '#8dffa8', soft: true });
    },
  },

  // sora: a volley loosed high - arrows rain over the target's spot for a second
  sora: {
    name: '箭雨', cd: 8, clip: 'move', speed: 1.4, dur: 0.85, range: 12,
    run(g, f) {
      const at = aimAt(g, f, 14, 7), R = 2.4;
      g.fx.target(at.clone().setY(at.y + 0.04), R, 0, g.markColor(f)).life = 1.5;
      for (let k = 0; k < 11; k++) {
        const a = Math.random() * Math.PI * 2, r = R * Math.sqrt(Math.random());
        const p = new THREE.Vector3(at.x + Math.cos(a) * r, 0, at.z + Math.sin(a) * r);
        p.y = g.ground(p.x, p.z, at.y);
        const when = 0.2 + k * 0.08;
        g.later(when, () => g.fx.fall(p.clone().setY(p.y + 0.02), 0.3, '#bfe9ff', 'arrow'));
        g.later(when + 0.3, () => {
          g.fx.sparks(p.clone().setY(p.y + 0.1), '#bfe9ff', 8, 0.6);
          g.skillArea(f, p, 1.0, 16, { soft: true });
        });
      }
    },
  },

  // kai: a burning charge - dashes ~6 m (untouchable), skewering everyone in the way
  kai: {
    name: '烈焰突進', cd: 6, clip: 'move', speed: 1.6, dur: 0.55, fire: 0.08, range: 7,
    run(g, f) {
      const t = g.skillTarget(f, 9), yaw = t ? Math.atan2(t.pos.x - f.pos.x, t.pos.z - f.pos.z) : f.yaw;
      f.yaw = yaw;
      f.faceTo = null;
      f.skillVel = fwd(yaw).multiplyScalar(17);
      f.invuln = Math.max(f.invuln, 0.5);
      const hit = new Set();
      let T = 0;
      g.zone({
        update: (dt) => {
          T += dt;
          g.fx.sparks(f.pos.clone().setY(f.pos.y + 0.5), '#ff7a3a', 5, 0.5);
          g.skillArea(f, f.pos, f.a.radius + 0.9, 44, { hitSet: hit });
          if (T < 0.34 && f.state === 'skill') return true;
          f.skillVel = null;
          return false;
        },
      });
    },
  },

  // pudding: a sugar whirlwind - spins for two seconds, steerable, nicking everything close every beat
  pudding: {
    name: '甜點旋風', cd: 10, clip: 'move', speed: 1.5, dur: 2.2, fire: 0.05, mobile: 0.75, range: 3, self: true,
    run(g, f) {
      let T = 0, beat = 0;
      const clip = f.a.move;
      g.zone({
        update: (dt) => {
          T += dt;
          if (f.state !== 'skill' || T > 2.1) return false;
          const S = f.a.anim.shot;
          if (!S || S.name !== clip.name || S.t > clip.duration * 0.92) f.a.anim.play(clip.name, { from: clip.duration * 0.15, speed: 1.5, fade: 0.05 });
          if ((beat -= dt) <= 0) {
            beat = 0.25;
            g.fx.sparks(f.pos.clone().setY(f.pos.y + 0.6), '#ffb3d9', 14, 1.2);
            g.skillArea(f, f.pos, g.reach(f) + 1.0, 12, { soft: true });
          }
          return true;
        },
      });
    },
  },

  // cocoa: a chocolate shield - soaks up 45 damage for 4 s, then bursts (or when broken), knocking foes back
  cocoa: {
    name: '巧克力護盾', cd: 11, clip: 'Wave', speed: 1.4, dur: 0.5, fire: 0.2, range: 6, self: true,
    run(g, f) {
      g.shieldUp(f, 45, 4);
      g.fx.sparks(fromChest(f), '#ffcf8a', 30, 1);
    },
  },

  // ironhawk: a sweeping beam - an 11 m ray swung across 70 degrees in front, burning through everyone it crosses
  ironhawk: {
    name: '光束掃射', cd: 9, clip: 'move', speed: 0.9, dur: 1.3, range: 10,
    run(g, f) {
      const yaw0 = f.yaw, L = 11, half = 0.62, dur = 0.6, hit = new Set();
      const pivot = new THREE.Group(), beam = new THREE.Group();
      for (const [r, o] of [[0.05, 1], [0.14, 0.35]]) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 10), glow('#6fe7ff', o));
        m.rotation.x = Math.PI / 2;
        beam.add(m);
      }
      pivot.add(beam);
      g.scene.add(pivot);
      let T = 0;
      g.zone({
        update: (dt) => {
          T += dt;
          const a = yaw0 - half + 2 * half * Math.min(1, T / dur), d = fwd(a), from = fromChest(f);
          // the ray stops at the first wall
          let len = L;
          for (let s = 0.5; s < L; s += 0.5) if (g.level.solidAt(from.x + d.x * s, from.y, from.z + d.z * s, 0)) { len = s; break; }
          pivot.position.copy(from);
          pivot.rotation.set(0, a, 0);
          beam.position.z = len / 2;
          beam.scale.set(1, 1, len);
          for (const t of g.opponents(f)) {
            if (hit.has(t)) continue;
            const rx = t.pos.x - from.x, rz = t.pos.z - from.z, along = rx * d.x + rz * d.z, off = Math.abs(rx * d.z - rz * d.x);
            if (along < 0 || along > len || off > t.a.radius + 0.3 || Math.abs(t.pos.y - f.pos.y) > 2) continue;
            hit.add(t);
            g.skillHit(f, t, d, 40);
          }
          return T < dur + 0.12 && f.alive;
        },
        dispose: () => dispose(g.scene, pivot),
      });
    },
  },

  // nightowl: a stun grenade - lobbed onto the target, bursts 2.6 m wide and leaves everyone dazed
  nightowl: {
    name: '震撼彈', cd: 8, clip: 'Wave', speed: 1.5, dur: 0.6, fire: 0.25, range: 10,
    run(g, f) {
      const to = aimAt(g, f, 12, 7);
      lob(g, f.a.bonePos('handR', 0.6), to.clone().setY(to.y + 0.15), 0.55, '#7dffb0', () => {
        g.fx.shockwave(to.clone().setY(to.y + 0.06), 2.6, 0.35, '#fff2a0');
        g.fx.sparks(to.clone().setY(to.y + 0.4), '#fff2a0', 40, 1.6);
        g.cam.shake = Math.max(g.cam.shake, 0.2);
        g.events.push({ type: 'blast', at: to });
        g.skillArea(f, to, 2.6, 40, { stun: 1.6, stunColor: '#fff2a0' });
      });
    },
  },

  // cuberanger: block drop - calls three blocks down on the nearest opponents (or ahead)
  cuberanger: {
    name: '方塊轟炸', cd: 9, clip: 'Wave', speed: 1.2, dur: 0.7, fire: 0.3, range: 10,
    run(g, f) {
      const foes = g.opponents(f).filter((t) => t.pos.distanceTo(f.pos) < 11).sort((a, b) => a.pos.distanceTo(f.pos) - b.pos.distanceTo(f.pos)).slice(0, 3);
      const spots = foes.map((t) => t.pos.clone());
      if (f.team === 'foe' && spots.length) {  // an elite's: one on the hero, one either side of them
        const s = new THREE.Vector3(Math.cos(f.yaw), 0, -Math.sin(f.yaw)).multiplyScalar(2);
        spots.push(spots[0].clone().add(s), spots[0].clone().sub(s));
      }
      while (spots.length < 3) {  // the rest land spread out ahead (left, middle, right)
        const k = spots.length;
        spots.push(f.pos.clone().addScaledVector(fwd(f.yaw + (k - 1) * 0.9), 4));
      }
      const colors = ['#5aa9e6', '#e6c35a', '#e66a5a'];
      spots.forEach((at, k) => {
        at.y = g.ground(at.x, at.z, f.pos.y);
        g.later(0.12 * k, () => {
          g.fx.target(at.clone().setY(at.y + 0.04), 1.5, 0.7, g.markColor(f)).life = 0.75;
          g.fx.fall(at.clone().setY(at.y + 0.35), 0.7, colors[k], 'cube');
        });
        g.later(0.12 * k + 0.7, () => {
          g.fx.shockwave(at.clone().setY(at.y + 0.06), 1.6, 0.3, colors[k]);
          g.fx.sparks(at.clone().setY(at.y + 0.2), '#cbb497', 24, 1.4, { dust: true });
          g.events.push({ type: 'blast', at });
          g.skillArea(f, at, 1.6, 45);
        });
      });
    },
  },

  // witch: a poison bog - the potion shatters into a pool that slows and eats at whoever stands in it
  witch: {
    name: '毒沼', cd: 10, clip: 'move', speed: 1.3, dur: 0.8, range: 10,
    run(g, f) {
      const at = aimAt(g, f, 12, 6), R = 2.5, life = 4.5;
      lob(g, f.a.bonePos('handR', 0.6), at.clone().setY(at.y + 0.15), 0.5, '#b07aff', () => {
        g.fx.decal(at.clone().setY(at.y + 0.04), R, life, '#7ad94a', { opacity: 0.38 });
        g.fx.sparks(at.clone().setY(at.y + 0.3), '#9cff6a', 30, 1.2);
        let T = 0, tick = 0, bub = 0;
        g.zone({
          update: (dt) => {
            T += dt;
            if ((bub -= dt) <= 0) {
              bub = 0.12;
              const a = Math.random() * Math.PI * 2, r = R * Math.sqrt(Math.random());
              g.fx.sparks(new THREE.Vector3(at.x + Math.cos(a) * r, at.y + 0.1, at.z + Math.sin(a) * r), '#9cff6a', 3, 0.3);
            }
            if ((tick -= dt) <= 0) {
              tick = 0.5;
              g.skillArea(f, at, R, 7, { soft: true, slow: 0.7 });
            }
            return T < life;
          },
        });
      });
    },
  },

  // mobai: an ink sword-wave - a crescent of sword energy flies 14 m, cutting through everyone in its line
  mobai: {
    name: '墨劍氣', cd: 6, clip: 'move', speed: 1.3, dur: 0.75, range: 12,
    run(g, f) {
      const t = g.skillTarget(f, 14), yaw = t ? Math.atan2(t.pos.x - f.pos.x, t.pos.z - f.pos.z) : f.yaw, d = fwd(yaw);
      const from = f.pos.clone().addScaledVector(d, 0.6).setY(f.pos.y + f.a.height * 0.5), hit = new Set();
      g.events.push({ type: 'shoot', kind: 'tracer', team: 'hero', at: from.clone() });
      g.fx.shoot(from, d, { kind: 'blade', color: '#e6eeff', fixedSpeed: 18, scale: 1.4 }, 14, (p) => {
        if (g.level.solidAt(p.x, p.y, p.z, 0)) return 'wall';
        const u = f.team === 'hero' && (g.props.at(p) || g.braziers.at(p) || g.pillars.at(p));
        if (f.team === 'hero') g.traps.graze(p, f);
        if (u) g._struck(u, d);
        for (const o of g.opponents(f)) {
          if (hit.has(o) || Math.hypot(o.pos.x - p.x, o.pos.z - p.z) > o.a.radius + 0.9 || Math.abs(o.pos.y - f.pos.y) > 2) continue;
          hit.add(o);
          g.skillHit(f, o, d, 52);
        }
        return null;
      });
    },
  },

  // kurumi: 刻々帝・七之彈 (the seventh bullet) - a slow golden shot that stops time for everyone it passes
  // through: each is frozen where they stand for 2.5 s, a clock dial at their feet
  kurumi: {
    name: '刻々帝・七之彈', cd: 9, clip: 'move', speed: 1.1, dur: 0.75, range: 13,
    run(g, f) {
      const t = g.skillTarget(f, 14), yaw = t ? Math.atan2(t.pos.x - f.pos.x, t.pos.z - f.pos.z) : f.yaw, d = fwd(yaw);
      const from = f.a.bonePos('handR', 0.6).addScaledVector(d, 0.15), hit = new Set();
      from.y = Math.max(from.y, f.pos.y + f.a.height * 0.5);
      g.events.push({ type: 'shoot', kind: 'tracer', team: f.team, at: from.clone() });
      g.fx.sparks(from, '#ffd27a', 20, 0.8);
      g.fx.shoot(from, d, { kind: 'orb', color: '#ffd27a', fixedSpeed: 12, scale: 1.6 }, 15, (p) => {
        if (g.level.solidAt(p.x, p.y, p.z, 0)) return 'wall';
        for (const o of g.opponents(f)) {
          if (hit.has(o) || Math.hypot(o.pos.x - p.x, o.pos.z - p.z) > o.a.radius + 0.5 || Math.abs(o.pos.y - f.pos.y) > 2) continue;
          hit.add(o);
          g.skillHit(f, o, d, 30, { stun: 2.5, stunColor: '#ffd27a' });
          const at = o.pos.clone().setY(o.pos.y + 0.05);
          g.fx.decal(at, o.a.radius + 0.55, 2.5, '#ffd27a', { ring: true, opacity: 0.7 });
          g.fx.shockwave(at, o.a.radius + 0.7, 0.3, '#ffd27a');
        }
        return null;
      });
    },
  },

  // rinne: 霜月・冰華綻放 (frost-moon bloom) - a ring of frost blooms under the target, then shatters:
  // everyone inside is frozen solid for a moment and slowed afterwards
  rinne: {
    name: '霜月・冰華綻放', cd: 9, clip: 'move', speed: 1.0, dur: 0.8, fire: 0.45, range: 11,
    run(g, f) {
      const to = aimAt(g, f, 11, 6), at = to.clone().setY(to.y + 0.05);
      g.fx.decal(at, 2.8, 0.55, '#9fe3ff', { ring: true, opacity: 0.8 });
      g.fx.sparks(f.a.bonePos('handR', 0.6), '#cfefff', 18, 0.7);
      g.later(0.45, () => {
        g.fx.shockwave(at, 2.8, 0.35, '#bfeaff');
        g.fx.sparks(at.clone().setY(at.y + 0.5), '#e6f7ff', 46, 1.5);
        g.fx.decal(at, 2.4, 2.2, '#9fe3ff', { opacity: 0.45 });
        g.cam.shake = Math.max(g.cam.shake, 0.15);
        g.events.push({ type: 'blast', at: to });
        g.skillArea(f, to, 2.8, 32, { stun: 1.4, stunColor: '#9fe3ff', slow: 3 });
      });
    },
  },

  // qinglian: the lotus umbrella - a spinning sweep that throws everyone close back, then for two seconds
  // turns aside every shot fired at her
  qinglian: {
    name: '蓮傘護體', cd: 9, clip: 'move', speed: 1.3, dur: 1.0, fire: 0.15, range: 3.2, self: true,
    run(g, f) {
      const at = f.pos.clone();
      f.wardT = 2.2;
      g.fx.shockwave(at.clone().setY(at.y + 0.06), 3.2, 0.35, '#ffc2dc');
      g.fx.shockwave(at.clone().setY(at.y + 0.08), 2.0, 0.25, '#ffffff');
      g.fx.sparks(at.clone().setY(at.y + 0.7), '#ffc2dc', 40, 1.5);
      g.skillArea(f, at, 3.2, 30);
      let T = 0, k = 0;
      g.zone({
        update: (dt) => {
          T += dt;
          k += dt * 9;
          const r = f.a.radius + 0.7;
          g.fx.sparks(new THREE.Vector3(f.pos.x + Math.cos(k) * r, f.pos.y + 0.9, f.pos.z + Math.sin(k) * r), '#ffc2dc', 2, 0.15);
          return T < 2.2 && f.alive;
        },
      });
    },
  },
};
