// The scenes' own monsters (models: blender/build_monsters.py). Not playable: they fight beside the rival characters,
// each at home in one scene. A monster has moves of its own instead of the shared chain: `strikes`, by clip name:
//   min, max   how far the hero's edge may be (m) for the AI to choose it; clear: needs a clear line
//   lead       press -> blow lands (s; the difficulty scales it); cool: before it may be chosen again; w: how often
//   start(g, f)  the wind-up begins: marks on the ground, `f.carry` = { t0, t1, x, z } to be borne along (m/s)
//   run(g, f)    the blow lands (or the shot leaves). A mark put in f.mark goes away by itself if the blow is cut short
//   warn       a red flicker while it winds up
//   play       (elites.js) instead of all that: the whole move as a generator, run by lordkit.js perform()
// Others: hp and speed (x the wave's), radius, stands (as in ROSTER), hold (how near it comes, m), rest (x the pause
// between blows), guard (only heavy blows stagger it), fireproof (lava and spilled coals do nothing to it), swarm
// (how many come for each place in the wave), blink (steps out of the world when crowded), fall(g, f): how it goes.
import * as THREE from 'three';
import { shardMaterial } from './fx.js';
import { lob } from './skills.js';
import { seeker } from './boss.js';
import { blaze } from './lordkit.js';

// (elites.js: each kind's chief, with moves of its own besides these)
export const fwd = (yaw) => new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
export const power = (f, dmg) => Math.round(dmg * (f.dmg ? f.dmg / 10 : 1));   // (endless mode's growing damage: DAMAGE.foe is 10)
export const toHero = (g, f) => { const P = g.player.pos, x = P.x - f.pos.x, z = P.z - f.pos.z, d = Math.hypot(x, z) || 1e-3; return { x: x / d, z: z / d, d }; };
export const on = (g, at, up = 0.05) => at.setY(g.ground(at.x, at.z, at.y) + up);
export const unmark = (f) => { if (f.mark) f.mark.life = 0; f.mark = null; };

// a swing: whoever is within R of the monster (their edge) and `arc` degrees to either side of its front
export function cleave(g, f, { R, arc, dmg, color }) {
  const F = f.a.forward();
  let landed = false;
  for (const t of g.opponents(f)) {
    const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z, d = Math.hypot(dx, dz) || 1e-3, dy = t.pos.y - f.pos.y;
    if (d - t.a.radius > R || dy > Math.max(0.9, f.a.height * 0.6) || dy < -t.a.height) continue;
    if (arc < 180 && (dx * F.x + dz * F.z) / d < Math.cos((arc * Math.PI) / 180)) continue;
    if (t.state === 'dodge') { g._evade(t); continue; }
    g._damage(t, f, new THREE.Vector3(dx / d, 0, dz / d), power(f, dmg), dmg >= 14);
    landed = true;
  }
  if (!landed) g.fx.sparks(f.pos.clone().addScaledVector(F, R * 0.8).setY(f.pos.y + f.a.height * 0.4), color, 10, 0.5);
}

// a blast on the ground: everyone within R of `at` (`all`: the monster's own side too, much harder)
export function blast(g, f, at, R, dmg, { all = 0, up = 1.6 } = {}) {
  const hit = (t, amount) => {
    const dx = t.pos.x - at.x, dz = t.pos.z - at.z, d = Math.hypot(dx, dz) || 1e-3;
    if (d - t.a.radius > R || Math.abs(t.pos.y - at.y) > up) return;
    if (t.state === 'dodge') return void g._evade(t);
    g._damage(t, f, new THREE.Vector3(dx / d, 0, dz / d), amount, true);
  };
  if (g.player.alive) hit(g.player, power(f, dmg));
  if (all) for (const t of g.enemies.filter((e) => e.alive && e !== f)) hit(t, all);
}

// a gob of slag thrown from `from` to `to`: the circle shows where, and what is left there burns for a while
export function gob(g, f, from, to, { R = 1.15, T = 0.85, dmg = 8 } = {}) {
  const mark = g.fx.target(to.clone().setY(to.y - 0.06), R, T);
  mark.life = T;
  g.events.push({ type: 'spit', at: from.clone() });
  lob(g, from, to, T, '#ff7a2a', () => {
    const at = to.clone().setY(to.y - 0.07);
    g.fx.shockwave(at.clone(), R + 0.2, 0.28, '#ff8a3a');
    g.fx.sparks(to, '#ff9a4a', 30, 1.3);
    g.events.push({ type: 'splat', at });
    blast(g, f, at, R, dmg);
    g.fx.decal(at, R * 0.85, 2.4, '#ff6a1c', { opacity: 0.55 });
    let t = 0, tick = 0.45, k = 0;
    g.zone({ update(dt) {
      t += dt;
      if ((k += dt) > 0.12) { k = 0; g.fx.sparks(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * R, 0.06, (Math.random() - 0.5) * R)), '#ff9a4a', 3, 0.35); }
      if ((tick -= dt) <= 0) {
        tick = 0.5;
        const P = g.player;
        if (P.alive && P.grounded && P.state !== 'dodge' && Math.hypot(P.pos.x - at.x, P.pos.z - at.z) < R * 0.85 && Math.abs(P.pos.y - at.y) < 0.5) g.singe(P, 3);
      }
      return t < 2.2;
    } });
  });
}

// the hero's feet and places in rings round them ([how many, how far off] each): every circle blossoms into a pillar of fire, one by
// one. This is the marking and the flowering of a strike (start, run)
export function lotus({ rings = [[4, 2.15]], r = 1.05, dmg = 11, gap = 0.13, h = 2.8, color = '#9fd0ff', mark = '#5a9cff', fox = true } = {}) {
  return {
    start(g, f) {
      const P = g.player.pos, T = this.lead * g.RD.lead, a0 = Math.random() * 6.283, spots = [new THREE.Vector3(P.x, P.y, P.z)];
      for (const [n, R] of rings) for (let k = 0; k < n; k++) spots.push(new THREE.Vector3(P.x + Math.cos(a0 + (k * 6.283) / n) * R, P.y, P.z + Math.sin(a0 + (k * 6.283) / n) * R));
      f.spots = spots.map((at) => on(g, at)).filter((at) => Math.abs(at.y - P.y) < 1.2 && !g.level.isLava(at.x, at.z));
      const marks = f.spots.map((at, k) => g.fx.target(at.clone(), r, T + k * gap, mark));
      f.mark = { set life(v) { for (const m of marks) m.life = v; } };
    },
    run(g, f) {
      const spots = f.spots, marks = f.mark;
      f.mark = null;   // (each circle goes as its flower opens)
      spots.forEach((at, k) => g.later(k * gap, () => {
        if (g.mode !== 'play') return void (marks.life = 0);
        blaze(g, at, h, 0.62, { w: h * 0.45, fox });
        g.fx.shockwave(at.clone(), r + 0.2, 0.28, color);
        g.fx.sparks(at.clone().setY(at.y + 0.4), color, 16, 1.2);
        g.events.push({ type: 'bloom', at });
        blast(g, f, at, r, dmg);
        if (k === spots.length - 1) marks.life = 0;
      }));
    },
  };
}

export const MONSTERS = {
  // the ember ruins: a stone guard with a furnace for a heart
  ember: {
    id: 'golem', name: '燼石衛', role: '遺跡守衛', url: 'assets/game/monsters/golem.glb', lod: 'assets/game/monsters/golem_lod1.glb', shading: 'pbr',
    stands: 2.35, radius: 0.55, hp: 1.5, speed: 0.95, hold: 1.55, rest: 1.15, guard: true, ring: '#ff8a3d', stun: '#ffb060',
    hint: '輕擊打不斷它，重擊才行；倒下時會炸開，快離開紅圈',
    strikes: {
      // both the fist and the ground it lands on
      Smash: {
        max: 1.7, lead: 0.95, w: 3, warn: true,
        start(g, f) { f.mark = g.fx.target(on(g, f.pos.clone().addScaledVector(fwd(f.faceTo ?? f.yaw), 1.35)), 1.3, 0.9 * g.RD.lead); },
        run(g, f) {
          const at = on(g, f.pos.clone().addScaledVector(fwd(f.yaw), 1.35));
          unmark(f);
          g.fx.shockwave(at.clone(), 1.5, 0.3, '#ffb060');
          g.fx.sparks(at.clone().setY(at.y + 0.1), '#8d7c6c', 30, 1.3, { dust: true });
          g.fx.sparks(at.clone().setY(at.y + 0.15), '#ff8a3d', 18, 1.1);
          g.shake(at, 0.26);
          g.events.push({ type: 'stomp', at });
          for (const kind of g.props.blast(at.x, at.y, at.z, 1.1)) g._broke(kind);
          blast(g, f, at, 1.3, 16);
        },
      },
      Combo2: { max: 1.7, lead: 0.8, w: 2, run: (g, f) => cleave(g, f, { R: 2.0, arc: 85, dmg: 12, color: '#ffb060' }) },
      // the quake: a ring rolls out over the ground - jump it, dodge through, or stand up on something
      Combo3: {
        min: 1.2, max: 5, lead: 1.15, cool: 7, w: 4, warn: true, name: '震地',
        run(g, f) {
          const at = on(g, f.pos.clone().addScaledVector(fwd(f.yaw), 0.8), 0);
          g.quake(f, at, { R: 5.6, time: 0.85, dmg: power(f, 13), color: '#ff9a4a' });
        },
      },
    },
    // the furnace goes: a red circle, a second later everything in it is thrown about - the other monsters too
    fall(g, f) {
      const at = on(g, f.pos.clone()), R = 2.5, T = 1.15;
      const mark = g.fx.target(at.clone(), R, T);
      mark.life = T;
      let t = 0, k = 0;
      g.zone({ update(dt) {
        t += dt;
        f.a.tint.value.set(1, 0.35, 0.08, 0.25 + 0.35 * (t / T) * (1 + Math.sin(t * 26)) / 2);
        if ((k += dt) > 0.07) { k = 0; g.fx.sparks(f.a.bonePos('chest', 0.5), '#ff8a3d', 6, 0.7 + t); }
        if (t < T) return true;
        at.copy(f.pos);
        on(g, at);
        g.fx.shockwave(at.clone(), R + 0.4, 0.35, '#ff9a4a');
        g.fx.pop(at.clone().setY(at.y + 0.7), '#ffb060');
        g.fx.sparks(at.clone().setY(at.y + 0.5), '#ff8a3d', 60, 2);
        g.fx.debris(at.clone().setY(at.y + 0.6), shardMaterial('#5b4d43', '#7a2a08'), 16, 0.9);
        f.a.root.visible = false;
        g.shake(at, 0.35);
        g.events.push({ type: 'blast', at });
        for (const kind of g.props.blast(at.x, at.y, at.z, R * 0.8)) g._broke(kind);
        blast(g, f, at, R, 14, { all: 45 });
        return false;
      } });
    },
  },

  // the frost city: a skeleton under a torn cloak, both hands on a scythe of ice
  frost: {
    id: 'reaper', name: '霜骨鐮衛', role: '古城守陵人', url: 'assets/game/monsters/reaper.glb', lod: 'assets/game/monsters/reaper_lod1.glb', shading: 'pbr',
    stands: 1.95, radius: 0.34, hp: 0.95, speed: 1.1, hold: 1.9, ring: '#7fd0ff',
    hint: '鐮刀搆得很遠，旋身時別站在圈裡；它躍起時離開落點',
    strikes: {
      Reap: { max: 2.1, lead: 0.72, w: 3, run: (g, f) => cleave(g, f, { R: 2.35, arc: 80, dmg: 12, color: '#bfeaff' }) },
      // the whirl: gliding at the hero as it turns, the blade all the way round
      Combo2: {
        min: 1.0, max: 3.6, lead: 0.9, cool: 4.5, w: 3, warn: true, name: '霜旋',
        start(g, f) {
          const h = toHero(g, f), go = Math.min(2.6, Math.max(0, h.d - 1.5)) / 0.42;
          f.carry = { t0: 0.44, t1: 0.86, x: h.x * go, z: h.z * go };
        },
        run(g, f) {
          const at = on(g, f.pos.clone());
          g.fx.shockwave(at, 2.4, 0.3, '#9fe3ff');
          g.fx.sparks(at.clone().setY(at.y + 0.6), '#dff4ff', 26, 1.4);
          cleave(g, f, { R: 2.3, arc: 180, dmg: 13, color: '#bfeaff' });
        },
      },
      // up and over, the point coming down where the hero stood
      Combo3: {
        min: 2.8, max: 7.5, lead: 1.05, cool: 6, w: 4, warn: true, clear: true, name: '霜隕',
        start(g, f) {
          const h = toHero(g, f), d = Math.min(h.d, 7), go = Math.max(0, d - 1.25), T = 1.05 * g.RD.lead;
          const [x, z] = g.level.drySpot(f.pos.x + h.x * go, f.pos.z + h.z * go, 0.4);
          f.carry = { t0: T * 0.45, t1: T * 0.98, x: (x - f.pos.x) / (T * 0.53), z: (z - f.pos.z) / (T * 0.53) };
          f.strikeAt = on(g, new THREE.Vector3(x + h.x * 1.25, f.pos.y, z + h.z * 1.25));
          f.mark = g.fx.target(f.strikeAt.clone(), 1.5, T);
        },
        run(g, f) {
          const at = f.strikeAt;
          unmark(f);
          g.fx.shockwave(at.clone(), 1.8, 0.32, '#9fe3ff');
          g.fx.decal(at.clone().setY(at.y - 0.01), 1.5, 1.6, '#bfeaff', { opacity: 0.4 });
          g.fx.sparks(at.clone().setY(at.y + 0.3), '#e6f7ff', 40, 1.6);
          g.shake(at, 0.24);
          g.events.push({ type: 'shatter', at });
          for (const kind of g.props.blast(at.x, at.y, at.z, 1.2)) g._broke(kind);
          blast(g, f, at, 1.5, 17);
        },
      },
    },
    // it breaks like ice
    fall(g, f) {
      const at = f.a.bonePos('chest', 0.5);
      g.later(0.16, () => {
        f.a.root.visible = false;
        const ice = shardMaterial('#bfe2f4', '#1c4a66');
        for (const y of [0.35, 0.9, 1.4]) g.fx.debris(f.pos.clone().setY(f.pos.y + y), ice, 9, 0.55);
        g.fx.sparks(at, '#e6f7ff', 60, 1.7);
        g.events.push({ type: 'shatter', at });
      });
    },
  },

  // the magma altar: slag that got up and walked - in packs, and quite at home in the lava
  magma: {
    id: 'imp', name: '熔渣鬼', role: '熔淵小鬼', url: 'assets/game/monsters/imp.glb', lod: 'assets/game/monsters/imp_lod1.glb', shading: 'pbr',
    stands: 1.1, radius: 0.36, hp: 0.5, speed: 1.3, hold: 1.05, rest: 0.8, swarm: 1.5, fireproof: true, ring: '#ff5a2a',
    hint: '成群撲來，不怕熔岩；身子脆，趁早打散，別被包圍',
    strikes: {
      Rake: { max: 1.05, lead: 0.55, w: 3, run: (g, f) => cleave(g, f, { R: 1.25, arc: 70, dmg: 7, color: '#ff8a3a' }) },
      // a leap for the throat
      Combo2: {
        min: 1.3, max: 4.4, lead: 0.68, cool: 3, w: 3, clear: true, name: '撲咬',
        start(g, f) {
          const h = toHero(g, f), go = Math.min(4.6, Math.max(0, h.d - 0.75)) / 0.34;
          f.carry = { t0: 0.34, t1: 0.68, x: h.x * go, z: h.z * go };
        },
        run: (g, f) => cleave(g, f, { R: 1.15, arc: 75, dmg: 8, color: '#ff8a3a' }),
      },
      // a gob of slag, lobbed: the circle shows where, and what is left there burns for a while
      Combo3: {
        min: 3.6, max: 11, lead: 0.85, cool: 4.5, w: 2, clear: true, name: '熔渣彈',
        run: (g, f) => gob(g, f, f.a.bonePos('head', 0.8).addScaledVector(fwd(f.yaw), 0.3), on(g, g.player.pos.clone(), 0.12)),
      },
    },
    // a last splutter
    fall(g, f) {
      g.later(0.5, () => {
        const at = f.pos.clone().setY(f.pos.y + 0.3);
        f.a.root.visible = false;
        g.fx.sparks(at, '#ff8a3d', 34, 1.2);
        g.fx.sparks(at, '#4a3c36', 24, 0.9, { dust: true });
        g.fx.debris(at, shardMaterial('#2b2320', '#ff5a10'), 9, 0.4);
        g.events.push({ type: 'splat', at });
      });
    },
  },

  // the shrine in the clouds: a robe of blue fire under a white fox mask
  sky: {
    id: 'fox', name: '狐面靈', role: '神苑遊魂', url: 'assets/game/monsters/fox.glb', lod: 'assets/game/monsters/fox_lod1.glb', shading: 'pbr',
    stands: 1.8, radius: 0.32, reach: 'ranged', hp: 0.75, speed: 0.95, rest: 1.15, ring: '#7fb4ff', blink: 3.2,
    hint: '狐火會追人，可以打掉；貼近它，它會隱身遁走',
    strikes: {
      // three flames let go one after the other: they bend after the hero, a blow or a shot puts them out
      Foxfire: {
        min: 2.6, max: 13, lead: 0.95, cool: 2.5, w: 3, clear: true, name: '狐火',
        run(g, f) {
          for (let i = 0; i < 3; i++) {
            g.later(i * 0.16, () => {
              if (!f.alive || g.mode !== 'play') return;
              const pos = f.a.bonePos(`wisp${i}`, 0.7), h = toHero(g, f);
              pos.y = Math.max(pos.y, f.pos.y + 0.7);
              seeker(g, f, { pos, yaw: Math.atan2(h.x, h.z) + (i - 1) * 0.6, speed: 4.4, turn: 1.35, life: 4.6, r: 0.2, dmg: power(f, 7), color: '#6fb8ff', fox: true, phase: i });
            });
          }
        },
      },
      Combo2: { max: 1.7, lead: 0.6, w: 3, run: (g, f) => cleave(g, f, { R: 1.95, arc: 95, dmg: 9, color: '#9fd0ff' }) },
      // the hero's feet and four places round them: each circle blossoms into a pillar of blue fire, one by one
      Combo3: { min: 2.2, max: 10, lead: 1.1, cool: 7.5, w: 4, warn: true, name: '狐火蓮華', ...lotus() },
    },
    // it goes out like a candle
    fall(g, f) {
      g.later(0.22, () => {
        const at = f.a.bonePos('chest', 0.5);
        f.a.root.visible = false;
        blaze(g, on(g, f.pos.clone()), 2.8, 0.8, { w: 1.2 });
        g.fx.sparks(at, '#9fd0ff', 60, 1.3);
        g.events.push({ type: 'blink', at });
      });
    },
  },
};
for (const m of Object.values(MONSTERS)) m.monster = true;
