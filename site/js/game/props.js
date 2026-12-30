// Breakable clay urns and wooden crates around the ruins, and the orbs they drop.
// Placement is deterministic: next to pillars and walls, on open ground,
// away from the spawn points. Each prop registers a cylinder collider with the level while it stands.
//   heal orb (green): +20 HP.  ember orb (orange): 8 s of burning — 1.5x damage, quicker attacks.
import * as THREE from 'three';
import { loadGLTF, NO_OUTLINE } from '../viewer.js';

export const DROPS = { heal: { color: '#38d860', halo: '#8dffa8', hp: 20 }, ember: { color: '#ff6a1a', halo: '#ffb070', time: 8 } };
const COUNT = 14;

// small seeded PRNG (mulberry32): the same layout every run
function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const glow = (c, o = 1) => {
  const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });
  m.userData.outlineParameters = NO_OUTLINE;
  return m;
};
const solid = (color, rough = 0.85) => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0 });
  m.userData.outlineParameters = NO_OUTLINE;
  return m;
};

// the models of everything that stands about and breaks or topples (blender/build_props.py), by name; loaded once
let KIT = null;
export async function loadKit() {
  if (KIT) return KIT;
  const { scene } = await loadGLTF('assets/game/level/props.glb');
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.material.userData.outlineParameters = NO_OUTLINE;
    o.castShadow = o.receiveShadow = true;
  });
  KIT = { shard: { clay: solid('#b4633b'), wood: solid('#8c6743') } };
  for (const o of scene.children) KIT[o.name] = o;
  return KIT;
}
export const kitPiece = (name) => KIT[name].clone();
// what a spot can hold: collision radius and height, what it breaks into
const KINDS = {
  urn: { r: 0.29, h: 0.70, shard: 'clay' }, jar: { r: 0.25, h: 0.80, shard: 'clay' },
  crate: { r: 0.40, h: 0.62, shard: 'wood' }, barrel: { r: 0.32, h: 0.76, shard: 'wood' },
};

export class Props {
  constructor(scene, level, fx) {
    this.scene = scene;
    this.level = level;
    this.fx = fx;
    this.items = [];   // breakables
    this.orbs = [];    // dropped pickups
    this.spots = this._place();
    this.rand = rng(99);
  }

  // candidate spots beside pillars and walls; keep the ones on open, flat ground
  _place() {
    const L = this.level, R = rng(7), out = [];
    const avoid = [L.spawns.player, ...L.spawns.enemies.map((s) => [s[0] * 0.72, 0, s[2] * 0.72])];
    const anchors = L.colliders.filter((c) => (c.type === 'cyl' ? c.r >= 0.35 : true) && Math.hypot(c.x, c.z) < 21);
    for (let tries = 0; tries < 600 && out.length < COUNT; tries++) {
      const a = anchors[Math.floor(R() * anchors.length)], ang = R() * Math.PI * 2;
      const off = (a.type === 'cyl' ? a.r : Math.max(a.hx, a.hz)) + 0.55 + R() * 0.5;
      const x = a.x + Math.cos(ang) * off, z = a.z + Math.sin(ang) * off;
      const g = L.groundAt(x, z, 10, 0, 0);
      if (!L.isDry(x, z, 0.6) || L.vents.some(([vx, , vz, r]) => Math.hypot(vx - x, vz - z) < r + 0.7)) continue;
      if (L.traps?.some((t) => Math.hypot(t.x - x, t.z - z) < 2.3)) continue;
      if (L.theme?.tide?.ways.some(([dx, dz]) => Math.abs(x * dz - z * dx) < L.theme.tide.half + 0.5)) continue;   // (the currents would take it)
      if (Math.hypot(x, z) > 21 || Math.abs(g - L.terrain(x, z)) > 0.12) continue;          // on the ground, not a ledge
      if (Math.abs(L.terrain(x + 0.4, z) - L.terrain(x - 0.4, z)) > 0.15) continue;          // flat enough
      if (L.solidAt(x, g + 0.5, z, 0.4)) continue;                                            // room to stand
      if (avoid.some((s) => Math.hypot(s[0] - x, s[2] - z) < 3.2)) continue;
      if (out.some((s) => Math.hypot(s.x - x, s.z - z) < 1.8)) continue;
      const wood = R() < 0.3;
      out.push({ x, z, y: g, kind: (wood ? ['crate', 'barrel'] : ['urn', 'jar'])[out.length % 2], s: 0.85 + R() * 0.3, rot: R() * Math.PI * 2 });
    }
    return out;
  }

  _build(spot) {
    const K = KINDS[spot.kind], obj = kitPiece(spot.kind);
    obj.position.set(spot.x, spot.y, spot.z);
    obj.rotation.y = spot.rot;
    obj.scale.setScalar(spot.s);
    this.scene.add(obj);
    const r = K.r * spot.s, h = K.h * spot.s;
    const col = { type: 'cyl', x: spot.x, z: spot.z, r, y0: spot.y, y1: spot.y + h, prop: true };
    this.level.colliders.push(col);
    return { spot, obj, col, r, h, alive: true, mat: KIT.shard[K.shard], wood: K.shard === 'wood' };
  }

  // a fresh set for a new run; restock() puts back the broken ones between waves
  reset() {
    for (const it of this.items) this._remove(it);
    for (const o of this.orbs) this._dropOrb(o);
    this.orbs = [];
    this.items = this.spots.map((s) => this._build(s));
  }

  // the level is being swapped out: take everything off the scene
  dispose() {
    for (const it of this.items) this.scene.remove(it.obj);
    for (const o of this.orbs) this._dropOrb(o);
    this.items = [];
    this.orbs = [];
  }

  restock() {
    this.items = this.items.map((it) => {
      if (it.alive) return it;
      const n = this._build(it.spot);
      this.fx.sparks(new THREE.Vector3(it.spot.x, it.spot.y + 0.3, it.spot.z), '#ffe2b0', 10, 0.5);
      return n;
    });
  }

  _remove(it) {
    if (!it.alive) return;
    it.alive = false;
    this.scene.remove(it.obj);
    const i = this.level.colliders.indexOf(it.col);
    if (i >= 0) this.level.colliders.splice(i, 1);
  }

  // shatter: debris, maybe an orb. Returns the drop kind (or null).
  smash(it, dir) {
    this._remove(it);
    const at = new THREE.Vector3(it.spot.x, it.spot.y + it.h * 0.5, it.spot.z);
    this.fx.debris(at, it.mat, it.wood ? 9 : 12, it.r, dir);
    this.fx.sparks(at, it.wood ? '#d8b98c' : '#d98a5f', 14, 0.6, { dust: true });
    const roll = this.rand();
    const kind = roll < 0.4 ? 'heal' : roll < 0.6 ? 'ember' : null;
    if (kind) this._spawnOrb(kind, at);
    return kind;
  }

  // melee: everything within reach in front of the attacker (all round for spinning moves)
  hitMelee(att, reach, fwd, wide, arcCos) {
    const out = [];
    for (const it of this.items) {
      if (!it.alive) continue;
      const dx = it.spot.x - att.pos.x, dz = it.spot.z - att.pos.z, d = Math.hypot(dx, dz);
      if (d - it.r > reach || Math.abs(it.spot.y - att.pos.y) > 1) continue;
      if (!wide && d > 1e-3 && (dx * fwd.x + dz * fwd.z) / d < arcCos) continue;
      out.push(this.smash(it, new THREE.Vector3(dx, 0, dz).normalize()));
    }
    return out;
  }

  // a blast on the ground (the boss's shells): everything standing within r of (x, z) shatters outward
  // also: called with every such blast but the quiet ones (cracked columns, pillars.js)
  blast(x, y, z, r, quiet = false) {
    const out = [];
    if (!quiet) this.also?.(x, y, z, r);
    for (const it of this.items) {
      if (!it.alive || Math.abs(it.spot.y - y) > 1.2) continue;
      const dx = it.spot.x - x, dz = it.spot.z - z, d = Math.hypot(dx, dz);
      if (d - it.r > r) continue;
      out.push(this.smash(it, d > 1e-3 ? new THREE.Vector3(dx / d, 0, dz / d) : new THREE.Vector3(0, 0, 1)));
    }
    return out;
  }

  // a projectile point inside a standing prop
  at(p) {
    return this.items.find((it) => it.alive && p.y >= it.col.y0 && p.y <= it.col.y1 + 0.05
      && Math.hypot(p.x - it.spot.x, p.z - it.spot.z) <= it.r + 0.05) || null;
  }

  _spawnOrb(kind, at) {
    // a solid coloured core (additive alone washes out to white on the sunlit sand) inside a glowing halo
    const D = DROPS[kind], obj = new THREE.Group(), core = new THREE.MeshBasicMaterial({ color: D.color, transparent: true });
    core.userData.outlineParameters = NO_OUTLINE;
    obj.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), core), new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), glow(D.halo, 0.35)));
    obj.position.copy(at);
    this.scene.add(obj);
    // pops up and lands a little to the side
    const a = this.rand() * Math.PI * 2, vel = new THREE.Vector3(Math.cos(a) * 1.4, 4.2, Math.sin(a) * 1.4);
    const [x, z] = this.level.drySpot(at.x + vel.x * 0.65, at.z + vel.z * 0.65);  // (~0.65 s in the air)
    if (x !== at.x + vel.x * 0.65 || z !== at.z + vel.z * 0.65) vel.set((x - at.x) / 0.65, 4.2, (z - at.z) / 0.65);  // out of the lava
    this.orbs.push({ kind, obj, vel, t: 0, life: 20, rest: false });
  }

  _dropOrb(o) {
    this.scene.remove(o.obj);
    o.obj.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); });
  }

  // bob, fall, drift to a nearby player, collect. Returns the kinds collected this step.
  update(dt, player) {
    const got = [], L = this.level;
    for (const o of this.orbs) {
      o.t += dt;
      const p = o.obj.position, chest = player.pos.y + player.a.height * 0.5;
      const dx = player.pos.x - p.x, dz = player.pos.z - p.z, dy = chest - p.y, d = Math.hypot(dx, dy, dz);
      if (player.alive && o.t > 0.5 && d < 2.4) {  // magnet
        const k = Math.min(1, (9 * dt) / Math.max(d, 1e-3));
        p.x += dx * k; p.y += dy * k; p.z += dz * k;
        if (d < 0.55) { o.t = o.life; got.push(o.kind); }
        continue;
      }
      const g = L.groundAt(p.x, p.z, p.y + 0.5, 0.36, 0) + 0.45;
      if (!o.rest) {
        o.vel.y -= 14 * dt;
        p.addScaledVector(o.vel, dt);
        if (p.y <= g && o.vel.y < 0) { p.y = g; o.rest = true; o.base = g; }
      } else p.y = o.base + Math.sin(o.t * 3) * 0.08;
      o.obj.rotation.y += dt * 2;
      const fade = o.life - o.t < 3 ? (Math.sin(o.t * 20) > 0 ? 1 : 0.25) : 1;  // blink before it goes
      o.obj.children[0].material.opacity = fade;
      o.obj.children[1].material.opacity = 0.35 * fade;
    }
    for (const o of this.orbs.filter((x) => x.t >= x.life)) this._dropOrb(o);
    this.orbs = this.orbs.filter((x) => x.t < x.life);
    return got;
  }
}
