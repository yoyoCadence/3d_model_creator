// The four arena braziers as live objects (model: blender/build_props.py; their fire: flames.js). A level that
// still has them merged into its iron / brass / fire meshes loses those triangles at load. Knock one over (a blow, a shot, a boss shell blast) and it topples away from the
// hit, spilling a patch of fire that burns opponents standing in it. It is the hero's fire: it never burns
// the player. The braziers stand back up, relit, at the start of each wave.
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';
import { kitPiece } from './props.js';

export const FIRE = { R: 1.5, time: 7, tick: 0.4, dmg: 6 };
const RING = 6.2;      // build_arena.py: radius 6.2 at 45 deg + k * 90 deg
const TOPPLE = 0.5;    // seconds to fall
const LIE = 1.45;      // final tilt (rad): the rim rests on the floor
const PIVOT = 0.3;     // tips over the leading feet, 0.3 m out
const FLOOR = 0.06;    // arena tile top

export const brazierSpots = (level) => level?.braziers?.map(([x, z]) => ({ x, z })) || [0, 1, 2, 3].map((k) => {
  const a = (Math.PI / 2) * k + Math.PI / 4;
  return { x: RING * Math.cos(a), z: -RING * Math.sin(a) };
});

export class Braziers {
  // lights: the game's flicker entries { L, base } for the four braziers (same order)
  constructor(scene, level, fx, lights, flames) {
    this.scene = scene;
    this.level = level;
    this.fx = fx;
    this.flames = flames;
    this.scorch = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
    this.fires = [];
    this.cold = level.theme?.fire?.cold ? 1 : 0;   // (fire that burns under water is blue)
    this.items = brazierSpots(level).map((s, k) => this._build(s, lights[k]));
    this._strip(level.scene);
  }

  // drop the static braziers' triangles from the merged level meshes
  _strip(root) {
    const spots = brazierSpots(this.level), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || !/iron|brass|fire/.test(o.material.name)) return;
      const g = o.geometry, pos = g.attributes.position;
      const idx = g.index ? Array.from(g.index.array) : [...Array(pos.count).keys()];
      const keep = [];
      for (let i = 0; i < idx.length; i += 3) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, idx[i + k]).applyMatrix4(o.matrixWorld);
        const cx = (v[0].x + v[1].x + v[2].x) / 3, cy = (v[0].y + v[1].y + v[2].y) / 3, cz = (v[0].z + v[1].z + v[2].z) / 3;
        if (cy < 2 && spots.some((s) => Math.hypot(cx - s.x, cz - s.z) < 0.7)) continue;
        keep.push(idx[i], idx[i + 1], idx[i + 2]);
      }
      if (keep.length < idx.length) g.setIndex(keep);
    });
  }

  _build(s, light) {
    light.L.position.set(s.x, 1.55, s.z);
    light.L.color.set(this.cold ? '#4fb4ff' : '#ff8a3d');
    light.base = 6;
    const outer = new THREE.Group(), inner = kitPiece('brazier');
    outer.position.set(s.x, 0, s.z);
    outer.add(inner);
    const flame = this._flame(0.92, 0.46);  // (its anchor's scale is the fire's)
    flame.on.position.y = 1.0;
    inner.add(flame.on);
    this.scene.add(outer);
    // the level's own collider for this brazier (removed while it lies on the floor)
    const col = this.level.colliders.find((c) => c.type === 'cyl' && Math.hypot(c.x - s.x, c.z - s.z) < 0.05)
      || { type: 'cyl', x: s.x, z: s.z, r: 0.42, y0: 0, y1: 1.8 };
    return { ...s, outer, inner, flame, light, col, up: true, t: 0, dir: null, axis: null };
  }

  _flame(h, w) {
    const f = this.flames.add({ on: new THREE.Object3D(), h, w });
    f.seed += this.cold;
    return f;
  }

  // knocked over toward dir (a unit vector on the ground)
  topple(it, dir) {
    if (!it.up) return false;
    const d = new THREE.Vector3(dir.x, 0, dir.z);
    if (d.lengthSq() < 1e-6) d.set(it.x, 0, it.z);
    d.normalize();
    // the arena wall is right behind the ring of braziers: one knocked outward catches the wall's rim and
    // rolls off sideways, so the coals always land on the arena floor
    const rl = Math.hypot(it.x, it.z), rx = it.x / rl, rz = it.z / rl, out = d.x * rx + d.z * rz;
    if (out > 0) {
      const tx = d.x - out * rx, tz = d.z - out * rz, tl = Math.hypot(tx, tz);
      if (tl > 0.3) d.set(tx / tl, 0, tz / tl);
      else d.set(-rz, 0, rx).multiplyScalar(tx * -rz + tz * rx >= 0 ? 1 : -1);
    }
    it.up = false;
    it.t = 0;
    it.dir = d;
    it.axis = new THREE.Vector3(d.z, 0, -d.x);  // up x dir: rotating about it tips the top toward dir
    it.spilled = false;
    it.outer.position.set(it.x + d.x * PIVOT, 0, it.z + d.z * PIVOT);
    it.inner.position.set(-d.x * PIVOT, 0, -d.z * PIVOT);
    const i = this.level.colliders.indexOf(it.col);
    if (i >= 0) this.level.colliders.splice(i, 1);
    this.fx.sparks(new THREE.Vector3(it.x, 1.2, it.z), '#ffb070', 20, 0.8);
    return true;
  }

  // the hero's blow: every standing brazier within reach in front (all round for spinning moves)
  hitMelee(att, reach, fwd, wide, arcCos) {
    let n = 0;
    for (const it of this.items) {
      if (!it.up || Math.abs(att.pos.y - FLOOR) > 1.2) continue;
      const dx = it.x - att.pos.x, dz = it.z - att.pos.z, d = Math.hypot(dx, dz);
      if (d - it.col.r > reach) continue;
      if (!wide && d > 1e-3 && (dx * fwd.x + dz * fwd.z) / d < arcCos) continue;
      if (this.topple(it, new THREE.Vector3(dx, 0, dz))) n++;
    }
    return n;
  }

  // a projectile point inside a standing brazier (a little generous: shots leave from the hand, off centre)
  at(p) {
    return this.items.find((it) => it.up && p.y >= 0 && p.y <= 1.8 && Math.hypot(p.x - it.x, p.z - it.z) <= it.col.r + 0.12) || null;
  }

  // a blast on the ground (boss shells): braziers within r fall away from it
  blast(x, y, z, r) {
    let n = 0;
    for (const it of this.items) {
      if (!it.up || Math.abs(y - FLOOR) > 1.2 || Math.hypot(it.x - x, it.z - z) > r + it.col.r) continue;
      if (this.topple(it, new THREE.Vector3(it.x - x, 0, it.z - z))) n++;
    }
    return n;
  }

  // burning coals at (x, z), from something else than a brazier (a stele with a bowl on it, pillars.js): no light of its own
  spill(x, z) { this._spill({ light: { L: new THREE.Object3D(), base: 0 } }, x, z); }

  _spill(it, x = it.x + it.dir.x * (PIVOT + 1.15), z = it.z + it.dir.z * (PIVOT + 1.15)) {
    const y = Math.max(FLOOR, this.level.terrain(x, z)) + 0.01;
    const obj = new THREE.Group(), tongues = [];
    const scorch = new THREE.Mesh(this.scorch, new THREE.MeshBasicMaterial({ color: '#1e120a', transparent: true, opacity: 0.5,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    scorch.material.userData.outlineParameters = NO_OUTLINE;
    scorch.scale.setScalar(FIRE.R);
    obj.add(scorch);
    for (let k = 0; k < 9; k++) {  // flame tongues scattered over the patch, each flickering on its own beat
      const a = k * 2.4 + Math.random(), r = k ? FIRE.R * (0.25 + 0.5 * Math.random()) : 0;
      const h = 0.62 + Math.random() * 0.5 - r * 0.2, fl = this._flame(h, 0.34 + Math.random() * 0.12);
      fl.on.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      tongues.push({ fl, ph: Math.random() * 6, sp: 7 + Math.random() * 6 });
      obj.add(fl.on);
    }
    obj.position.set(x, y, z);
    this.scene.add(obj);
    it.light.L.position.set(x, y + 0.7, z);
    it.light.base = 7;
    this.fx.sparks(new THREE.Vector3(x, y + 0.3, z), this.cold ? '#6ac8ff' : '#ff8a3d', 40, 1.1);
    this.fires.push({ x, y, z, R: FIRE.R, t: 0, tickT: 0, obj, tongues, it });
  }

  _endFire(f) {
    this.scene.remove(f.obj);
    for (const t of f.tongues) this.flames.remove(t.fl);
    f.obj.children[0].material.dispose();
    f.it.light.base = 0;
  }

  // animate falls and fires; returns this frame's burns: [{ f: fighter, dmg, at }]
  update(dt, foes) {
    for (const it of this.items) {
      if (it.up) continue;
      it.t += dt;
      const u = Math.min(1, it.t / TOPPLE), land = it.t - TOPPLE;
      // falls like a stick (accelerating), then a small bounce on the rim
      const ang = LIE * u * u - (land > 0 && land < 0.25 ? 0.12 * Math.sin((Math.PI * land) / 0.25) : 0);
      it.outer.quaternion.setFromAxisAngle(it.axis, ang);
      it.flame.on.scale.setScalar(Math.max(0.01, 1 - it.t / 0.25));
      if (!it.spilled && u >= 1) {
        it.spilled = true;
        this._spill(it);
      }
    }
    const burns = [];
    for (const f of this.fires) {
      f.t += dt;
      const fade = Math.min(1, (FIRE.time - f.t) / 1.5);
      for (const t of f.tongues) {
        t.fl.on.scale.setScalar(Math.max(0.01, fade) * (0.85 + 0.2 * Math.abs(Math.sin(f.t * t.sp + t.ph))));
      }
      f.obj.children[0].material.opacity = 0.5 * Math.min(1, (FIRE.time + 2 - f.t) / 2);
      if ((f.emberT = (f.emberT || 0) + dt) > 0.12 && fade > 0) {
        f.emberT = 0;
        const a = Math.random() * Math.PI * 2, r = Math.random() * f.R * 0.8;
        this.fx.sparks(new THREE.Vector3(f.x + Math.cos(a) * r, f.y + 0.4, f.z + Math.sin(a) * r), this.cold ? '#6ac8ff' : '#ff8a3d', 3, 0.4);
      }
      if (f.t > FIRE.time) continue;
      if ((f.tickT += dt) < FIRE.tick) continue;
      f.tickT = 0;
      for (const e of foes) {
        if (!e.alive || Math.abs(e.pos.y - f.y) > 1) continue;
        if (Math.hypot(e.pos.x - f.x, e.pos.z - f.z) < f.R + e.a.radius * 0.5) burns.push({ f: e, dmg: FIRE.dmg, from: f });
      }
    }
    for (const f of this.fires.filter((x) => x.t > FIRE.time)) {
      if (f.t > FIRE.time + 2) this._endFire(f);  // the scorch mark lingers a moment after the flames
      else f.it.light.base = 7 * Math.max(0, 1 - (f.t - FIRE.time) / 0.6);
    }
    this.fires = this.fires.filter((x) => x.t <= FIRE.time + 2);
    return burns;
  }

  // stand every fallen brazier back up, lit (each wave); reset() also puts out the fires (a new run)
  relight() {
    for (const it of this.items) {
      if (it.up) continue;
      for (const f of this.fires.filter((x) => x.it === it)) this._endFire(f);
      this.fires = this.fires.filter((x) => x.it !== it);
      it.up = true;
      it.outer.position.set(it.x, 0, it.z);
      it.inner.position.set(0, 0, 0);
      it.outer.quaternion.identity();
      it.flame.on.scale.setScalar(1);
      it.light.L.position.set(it.x, 1.55, it.z);
      it.light.base = 6;
      if (!this.level.colliders.includes(it.col)) this.level.colliders.push(it.col);
      this.fx.sparks(new THREE.Vector3(it.x, 1.3, it.z), '#ffb070', 16, 0.5);
    }
  }

  reset() {
    this.relight();
    for (const f of this.fires) this._endFire(f);
    this.fires = [];
  }

  // the level is being swapped out
  dispose() {
    for (const f of this.fires) this._endFire(f);
    this.fires = [];
    for (const it of this.items) { this.scene.remove(it.outer); this.flames.remove(it.flame); }
    this.scorch.dispose();
    this.items = [];
  }
}
