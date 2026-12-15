// The four arena braziers as live objects. The level GLB has them merged into its iron / brass / fire meshes,
// so those triangles are cut out at load and each brazier is rebuilt here (same shapes as
// blender/build_arena.py). Knock one over (a blow, a shot, a boss shell blast) and it topples away from the
// hit, spilling a patch of fire that burns opponents standing in it. It is the hero's fire: it never burns
// the player. The braziers stand back up, relit, at the start of each wave.
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';

export const FIRE = { R: 1.5, time: 7, tick: 0.4, dmg: 6 };
const RING = 6.2;      // build_arena.py: radius 6.2 at 45 deg + k * 90 deg
const TOPPLE = 0.5;    // seconds to fall
const LIE = 1.45;      // final tilt (rad): the rim rests on the floor
const PIVOT = 0.3;     // tips over the leading feet, 0.3 m out
const FLOOR = 0.06;    // arena tile top

export const brazierSpots = () => [0, 1, 2, 3].map((k) => {
  const a = (Math.PI / 2) * k + Math.PI / 4;
  return { x: RING * Math.cos(a), z: -RING * Math.sin(a) };
});

const mat = (color, rough, metal, emissive = null, ei = 0) => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  if (emissive) { m.emissive.set(emissive); m.emissiveIntensity = ei; }
  m.userData.outlineParameters = NO_OUTLINE;
  return m;
};
const glow = (c, o = 1) => {
  const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending });
  m.userData.outlineParameters = NO_OUTLINE;
  return m;
};

// a cylinder from a to b (CylinderGeometry runs along +Y)
function strut(a, b, r0, r1, material) {
  const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, d.length(), 6), material);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

function kit() {
  const cut = Math.acos(0.3);  // keep the half-ellipsoid below 0.06 m over its centre (the bowl's open top)
  return {
    iron: mat('#4a4744', 0.6, 0.8), brass: mat('#c9a045', 0.4, 0.9),
    fire: mat('#ff6a1a', 0.5, 0, '#ff6a1a', 2.2), core: mat('#ffc25a', 0.5, 0, '#ffc25a', 3.5),
    bowl: new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, cut, Math.PI - cut).scale(0.38, 0.2, 0.38).translate(0, 1.0, 0),
    rim: new THREE.TorusGeometry(0.37, 0.035, 6, 24).rotateX(Math.PI / 2).translate(0, 1.06, 0),
    flame: new THREE.ConeGeometry(0.26, 0.75, 10, 1, true).translate(0, 1.375, 0),
    flameCore: new THREE.ConeGeometry(0.15, 0.45, 8, 1, true).translate(0, 1.225, 0),
    tongue: new THREE.ConeGeometry(0.2, 1, 8, 1, true).translate(0, 0.5, 0),  // fire patch flames (scaled per flame)
    scorch: new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2),
  };
}

export class Braziers {
  // lights: the game's flicker entries { L, base } for the four braziers (same order)
  constructor(scene, level, fx, lights) {
    this.scene = scene;
    this.level = level;
    this.fx = fx;
    this.K = kit();
    this.fires = [];
    this.items = brazierSpots().map((s, k) => this._build(s, lights[k]));
    this._strip(level.scene);
  }

  // drop the static braziers' triangles from the merged level meshes
  _strip(root) {
    const spots = brazierSpots(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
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
    const K = this.K, outer = new THREE.Group(), inner = new THREE.Group();
    outer.position.set(s.x, 0, s.z);
    outer.add(inner);
    for (let j = 0; j < 3; j++) {
      const b = (2 * Math.PI * j) / 3;
      inner.add(strut(new THREE.Vector3(0.32 * Math.cos(b), 0, -0.32 * Math.sin(b)), new THREE.Vector3(0, 0.9, 0), 0.035, 0.03, K.iron));
    }
    const bowl = new THREE.Mesh(K.bowl, K.iron);
    bowl.material = K.iron.clone();
    bowl.material.side = THREE.DoubleSide;
    const flames = [new THREE.Mesh(K.flame, K.fire), new THREE.Mesh(K.flameCore, K.core)];
    inner.add(bowl, new THREE.Mesh(K.rim, K.brass), ...flames);
    inner.traverse((o) => { if (o.isMesh) { o.castShadow = !flames.includes(o); o.receiveShadow = true; } });
    this.scene.add(outer);
    // the level's own collider for this brazier (removed while it lies on the floor)
    const col = this.level.colliders.find((c) => c.type === 'cyl' && Math.hypot(c.x - s.x, c.z - s.z) < 0.05)
      || { type: 'cyl', x: s.x, z: s.z, r: 0.42, y0: 0, y1: 1.8 };
    return { ...s, outer, inner, flames, light, col, up: true, t: 0, dir: null, axis: null };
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

  _spill(it) {
    const x = it.x + it.dir.x * (PIVOT + 1.15), z = it.z + it.dir.z * (PIVOT + 1.15);
    const y = Math.max(FLOOR, this.level.terrain(x, z)) + 0.01;
    const obj = new THREE.Group(), tongues = [];
    const scorch = new THREE.Mesh(this.K.scorch, new THREE.MeshBasicMaterial({ color: '#1e120a', transparent: true, opacity: 0.5,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    scorch.material.userData.outlineParameters = NO_OUTLINE;
    scorch.scale.setScalar(FIRE.R);
    obj.add(scorch);
    for (let k = 0; k < 9; k++) {  // flame tongues scattered over the patch, each flickering on its own beat
      const a = k * 2.4 + Math.random(), r = k ? FIRE.R * (0.25 + 0.5 * Math.random()) : 0;
      const m = new THREE.Mesh(this.K.tongue, glow(k % 3 ? '#ff7a2a' : '#ffc25a', 0.85));
      m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      const h = 0.45 + Math.random() * 0.5 - r * 0.15;
      tongues.push({ m, h, w: 0.6 + Math.random() * 0.5, ph: Math.random() * 6, sp: 7 + Math.random() * 6 });
      obj.add(m);
    }
    obj.position.set(x, y, z);
    this.scene.add(obj);
    it.light.L.position.set(x, y + 0.7, z);
    it.light.base = 7;
    this.fx.sparks(new THREE.Vector3(x, y + 0.3, z), '#ff8a3d', 40, 1.1);
    this.fires.push({ x, y, z, R: FIRE.R, t: 0, tickT: 0, obj, tongues, it });
  }

  _endFire(f) {
    this.scene.remove(f.obj);
    for (const t of f.tongues) t.m.material.dispose();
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
      for (const m of it.flames) m.scale.setScalar(Math.max(0.01, 1 - it.t / 0.25));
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
        const s = Math.max(0.01, fade) * (0.75 + 0.35 * Math.abs(Math.sin(f.t * t.sp + t.ph)));
        t.m.scale.set(t.w * Math.max(0.01, fade), t.h * s, t.w * Math.max(0.01, fade));
      }
      f.obj.children[0].material.opacity = 0.5 * Math.min(1, (FIRE.time + 2 - f.t) / 2);
      if ((f.emberT = (f.emberT || 0) + dt) > 0.12 && fade > 0) {
        f.emberT = 0;
        const a = Math.random() * Math.PI * 2, r = Math.random() * f.R * 0.8;
        this.fx.sparks(new THREE.Vector3(f.x + Math.cos(a) * r, f.y + 0.4, f.z + Math.sin(a) * r), '#ff8a3d', 3, 0.4);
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
      for (const m of it.flames) m.scale.setScalar(1);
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
    for (const it of this.items) this.scene.remove(it.outer);
    this.items = [];
  }
}
