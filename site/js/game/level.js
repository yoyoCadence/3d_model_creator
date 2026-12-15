// Gameplay geometry of the level (assets/level/level.json, written by blender/build_level.py):
// a heightmap for the ground plus simple cylinders / rotated boxes for everything solid.
// Characters are vertical capsules: a circle of `radius` in XZ spanning [feet, feet + height].
import * as THREE from 'three';
import { loadGLTF, NO_OUTLINE } from '../viewer.js';

const prep = (s) => (s.type === 'box' ? { ...s, c: Math.cos(s.rot), s: Math.sin(s.rot) } : { ...s });

export class Level {
  static async load(base, onProgress) {
    const [data, gltf] = await Promise.all([
      fetch(base + '.json').then((r) => {
        if (!r.ok) throw new Error(`level data not found: ${base}.json`);
        return r.json();
      }),
      loadGLTF(base + '.glb', onProgress),
    ]);
    return new Level(data, gltf.scene);
  }

  constructor(data, scene) {
    this.scene = scene;
    this.size = data.size;
    this.res = data.res;
    this.cell = data.size / (data.res - 1);
    this.hm = Float32Array.from(data.heightmap);
    this.colliders = data.colliders.map(prep);
    this.platforms = data.platforms.map(prep);
    this.boundsR = data.bounds_r;
    this.spawns = data.spawns;
    this.theme = data.theme || null;  // sky / lights / fog for the game (build_level.py --theme); none = the default look
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.material.userData.outlineParameters = NO_OUTLINE;
      o.receiveShadow = !/far|fire/.test(o.material.name);
      // ground, sky-line mountains and flames cast nothing (and the shadow map stays sharp near the player)
      o.castShadow = !/ground|far|fire/.test(o.material.name);
    });
  }

  // bilinear ground height; rows run along z, columns along x, both from -size/2
  terrain(x, z) {
    const n = this.res, h = this.size / 2;
    const fx = THREE.MathUtils.clamp((x + h) / this.cell, 0, n - 1.0001);
    const fz = THREE.MathUtils.clamp((z + h) / this.cell, 0, n - 1.0001);
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const a = this.hm[j * n + i], b = this.hm[j * n + i + 1], c = this.hm[(j + 1) * n + i], d = this.hm[(j + 1) * n + i + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }

  // shape-local offset of a point (boxes: undo the rotation about +y)
  static local(s, x, z) {
    const dx = x - s.x, dz = z - s.z;
    return s.type === 'box' ? [dx * s.c - dz * s.s, dx * s.s + dz * s.c] : [dx, dz];
  }

  static inside(s, x, z, margin) {
    const [lx, lz] = Level.local(s, x, z);
    if (s.type === 'cyl') return lx * lx + lz * lz <= (s.r + margin) ** 2;
    return Math.abs(lx) <= s.hx + margin && Math.abs(lz) <= s.hz + margin;
  }

  // highest walkable surface under (x, z) that a character with feet at `feet` can reach by stepping
  groundAt(x, z, feet, step, margin) {
    let g = this.terrain(x, z);
    for (const p of this.platforms) {
      if (p.y1 > g && p.y1 <= feet + step && Level.inside(p, x, z, margin)) g = p.y1;
    }
    return g;
  }

  // push a capsule out of everything it cannot step onto; returns true when something was hit
  pushOut(pos, radius, height, step) {
    let hit = false;
    const feet = pos.y;
    for (let it = 0; it < 3; it++) {
      let moved = false;
      for (const list of [this.colliders, this.platforms]) {
        const climb = list === this.platforms ? step : 0.02;
        for (const s of list) {
          if (s.y1 <= feet + climb || s.y0 >= feet + height) continue;
          if (this._resolve(s, pos, radius)) moved = hit = true;
        }
      }
      if (!moved) break;
    }
    const r = Math.hypot(pos.x, pos.z), R = this.boundsR - radius;
    if (r > R) {
      pos.x *= R / r;
      pos.z *= R / r;
      hit = true;
    }
    return hit;
  }

  _resolve(s, pos, radius) {
    const [lx, lz] = Level.local(s, pos.x, pos.z);
    let ox, oz;  // push in shape-local space
    if (s.type === 'cyl') {
      const d = Math.hypot(lx, lz), r = s.r + radius;
      if (d >= r) return false;
      const k = d > 1e-6 ? (r - d) / d : 0;
      [ox, oz] = d > 1e-6 ? [lx * k, lz * k] : [r, 0];
    } else {
      const cx = THREE.MathUtils.clamp(lx, -s.hx, s.hx), cz = THREE.MathUtils.clamp(lz, -s.hz, s.hz);
      const dx = lx - cx, dz = lz - cz, d = Math.hypot(dx, dz);
      if (d >= radius) return false;
      if (d > 1e-6) {
        ox = (dx / d) * (radius - d);
        oz = (dz / d) * (radius - d);
      } else {  // centre inside the box: leave by the nearest face
        const px = s.hx - Math.abs(lx), pz = s.hz - Math.abs(lz);
        [ox, oz] = px < pz ? [Math.sign(lx || 1) * (px + radius), 0] : [0, Math.sign(lz || 1) * (pz + radius)];
      }
    }
    if (s.type === 'box') [ox, oz] = [ox * s.c + oz * s.s, -ox * s.s + oz * s.c];
    pos.x += ox;
    pos.z += oz;
    return true;
  }

  // is a point inside solid level geometry: terrain, any shape grown by `pad`, or the ring of rim cliffs
  // (big rocks past bounds_r with no colliders of their own). thin = false lets the camera pass torch posts.
  solidAt(x, y, z, pad, thin = true) {
    if (y < this.terrain(x, z) + pad) return true;
    if (Math.hypot(x, z) > this.boundsR + 2.5) return true;
    for (const list of [this.colliders, this.platforms]) {
      for (const s of list) {
        if (!thin && s.type === 'cyl' && s.r < 0.2) continue;
        if (y > s.y1 + pad || y < s.y0 - pad) continue;
        if (Level.inside(s, x, z, pad)) return true;
      }
    }
    return false;
  }
}
