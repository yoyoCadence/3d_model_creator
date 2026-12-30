// Gameplay geometry of the level (assets/game/level/*.json, packed from what blender/build_level.py writes):
// a heightmap for the ground plus simple cylinders / rotated boxes for everything solid.
// Characters are vertical capsules: a circle of `radius` in XZ spanning [feet, feet + height].
import * as THREE from 'three';
import { loadGLTF, NO_OUTLINE } from '../viewer.js';
import { lavaMaterial } from './lava.js';
import { breathing, lavaGlow } from './glow.js';
import { cloudSeaMaterial, cumulusMaterial, leafMaterial, waterMaterial } from './clouds.js';
import { seaMaterials } from './sea.js';
import { THIN } from './thinice.js';

const prep = (s) => (s.type === 'box' ? { ...s, c: Math.cos(s.rot), s: Math.sin(s.rot) } : { ...s });

// one shared look for the ice sheets: pale blue, glossy, a frosted rim and a few white cracks
let iceMat = null;
function iceMaterial() {
  if (iceMat) return iceMat;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const c = cv.getContext('2d'), g = c.createRadialGradient(128, 128, 30, 128, 128, 128);
  g.addColorStop(0, '#82bdeb'); g.addColorStop(0.72, '#acd6f5'); g.addColorStop(1, '#f2f8ff');
  c.fillStyle = g; c.fillRect(0, 0, 256, 256);
  let s = 5;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 1.6;
  for (let k = 0; k < 9; k++) {  // cracks: short zigzags out from near the middle
    let x = 128 + (rnd() - 0.5) * 90, y = 128 + (rnd() - 0.5) * 90, a = rnd() * Math.PI * 2;
    c.beginPath(); c.moveTo(x, y);
    for (let j = 0; j < 5; j++) { a += (rnd() - 0.5) * 1.2; x += Math.cos(a) * 18; y += Math.sin(a) * 18; c.lineTo(x, y); }
    c.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  iceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.88,
    emissive: '#2c5d92', emissiveIntensity: 0.35, envMapIntensity: 2.0, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
  iceMat.name = 'ice_sheet';
  iceMat.userData.outlineParameters = NO_OUTLINE;
  return iceMat;
}

// an irregular disc that follows the ground under it (the arena floor, or terrain off it)
function iceSheet(level, p) {
  const n = 30, pos = [0, 0, 0], uv = [0.5, 0.5], idx = [];
  const ph = [Math.random() * 6, Math.random() * 6];
  for (let k = 0; k <= n; k++) {
    const a = (k / n) * Math.PI * 2, rr = p.r * (0.9 + 0.07 * Math.sin(a * 3 + ph[0]) + 0.05 * Math.sin(a * 5 + ph[1]));
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
    pos.push(x, level.groundAt(p.x + x, p.z + z, p.y + 0.2, 0.2, 0) - p.y, z);
    uv.push(0.5 + x / (2 * p.r), 0.5 - z / (2 * p.r));
    if (k) idx.push(0, k + 1, k);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, iceMaterial());
  m.position.set(p.x, p.y + 0.012, p.z);
  m.receiveShadow = true;
  m.name = 'ice_sheet';
  return m;
}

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
    // lava (theme.lava.y: its surface): wherever the heightmap is lower than that. It is solid to stand on - the
    // game burns whoever does (main.js _lava)
    // (theme.lava.kind 'cloud': a sea of cloud instead, far below the brink: whoever falls in is hurt and thrown back up)
    this.lavaY = this.theme?.lava?.y ?? null;
    this.hazard = this.lavaY === null ? null : this.theme.lava.kind || 'lava';
    this.brink = this.theme?.lava?.brink ?? null;   // ground lower than this is no ground: the edge is sheer
    this.open = !!this.theme?.open;                 // no cliffs round it: the camera may look in from outside
    this.sea = this.theme?.sea || null;             // it lies under water (sea.js; its currents: theme.tide, tide.js)
    this.braziers = data.braziers || null;          // where they stand, if not at the usual four corners: [x, z]
    this.vents = data.vents || [];                  // wind from below: [x, y, z, r] (clouds.js Vents, main.js _wind)
    this.lavaMats = [];
    this.flames = data.flames || [];  // fires for flames.js: [x, y, z, height]
    this.grass = data.grass || null;  // what grows on its meadows (grass.js)
    scene.traverse((o) => {
      if (!o.isMesh) return;
      if (/^lava/.test(o.material.name)) {
        o.material.dispose();
        o.material = lavaMaterial(/fall/.test(o.material.name));
        this.lavaMats.push(o.material);
        o.castShadow = o.receiveShadow = false;
        return;
      }
      const shaded = { cloudsea: () => cloudSeaMaterial(this.theme), water: () => waterMaterial(this.theme), water_fall: () => waterMaterial(this.theme, true), far_cloud: () => cumulusMaterial(this.theme) }[o.material.name];
      if (shaded) {
        o.material.dispose();
        this.lavaMats.push((o.material = shaded()));
        o.castShadow = o.receiveShadow = false;
        o.renderOrder = { far_cloud: -0.6, cloudsea: -0.5 }[o.material.name] ?? -0.4;   // before whatever else is see-through
        return;
      }
      if (this.hazard === 'cloud' && o.material.name === 'far') {   // daylight and haze are painted on
        o.material.dispose();
        o.material = Object.assign(new THREE.MeshBasicMaterial({ vertexColors: true }), { name: 'far' });
      }
      if (o.material.name === 'leaf') this.lavaMats.push(leafMaterial(o.material));
      o.material.userData.outlineParameters = NO_OUTLINE;
      if (this.lavaY !== null && /rune|_fire/.test(o.material.name)) this.lavaMats.push(breathing(o.material));
      o.receiveShadow = !/far|fire/.test(o.material.name);
      if (/^far/.test(o.material.name) && !this.sea) o.material.fog = false;  // (their haze is painted on: three ranges, each paler)
      // ground, sky-line mountains and flames cast nothing (and the shadow map stays sharp near the player)
      o.castShadow = !/ground|far|fire|rim|rune|petal/.test(o.material.name) && !(this.sea && /glow_|lamp|weed|brass|slate|rose|shellwork|pearl|mantle|gate/.test(o.material.name));   // (inlays and small shells: 90 000 triangles nobody would miss)
    });
    if (this.sea) seaMaterials(this);
    if (this.hazard === 'lava') this.glow = lavaGlow(this);  // its light on the rock
    // frozen puddles (theme.ice: [x, z, r]): slippery ground, see onIce(); the sheets ride with the level scene
    this.ice = (this.theme?.ice || []).map(([x, z, r]) => ({ x, z, r, y: this.groundAt(x, z, 10, 0, 0) }));
    for (const p of this.ice) scene.add(p.sheet = iceSheet(this, p));
    this.holes = [];                               // where one is broken just now (thinice.js): water, `deep` below the ice
  }

  // standing on one of the ice sheets (feet on its surface, not on a ledge above or below it)
  onIce(x, z, feet) {
    if (this.inHole(x, z)) return false;
    for (const p of this.ice) {
      if ((x - p.x) ** 2 + (z - p.z) ** 2 < (p.r * 0.9) ** 2 && Math.abs(feet - p.y) < 0.15) return true;
    }
    return false;
  }

  // in the water of a broken sheet (thinice.js)
  inHole(x, z) {
    for (const h of this.holes) if ((x - h.x) ** 2 + (z - h.z) ** 2 < h.wet ** 2) return h;
    return null;
  }

  // nothing but lava under (x, z) for someone whose feet are at `feet` (a bridge above it counts as dry)
  isLava(x, z, feet = 50) {
    return this.lavaY !== null && this.bed(x, z) < this.lavaY && this.groundAt(x, z, feet, 0.36, 0) <= this.lavaY + 0.01;
  }

  // is (x, z) dry and open, with `clear` metres of the same all round it?
  isDry(x, z, clear = 0.6) {
    if (this.lavaY === null) return true;
    if (Math.hypot(x, z) > this.boundsR - 1 || this.isLava(x, z)) return false;
    for (let k = 0; k < 8; k++) if (this.isLava(x + Math.cos(k * 0.785) * clear, z + Math.sin(k * 0.785) * clear)) return false;
    return !this.solidAt(x, this.groundAt(x, z, 50, 0, 0) + 0.7, z, Math.min(clear, 0.5));
  }

  // the nearest such place to (x, z): [x, z]
  drySpot(x, z, clear = 0.6) {
    for (let r = 0; r < 9; r += 0.35) {
      const n = r ? Math.ceil(r * 8) : 1;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (this.isDry(px, pz, clear)) return [px, pz];
      }
    }
    return [this.spawns.player[0], this.spawns.player[2]];
  }

  // ground height as something to stand on: the terrain, or the lava over it
  terrain(x, z) {
    const g = this.bed(x, z);
    return this.lavaY !== null && g < this.lavaY ? this.lavaY : g;
  }

  // bilinear height of the heightmap; rows run along z, columns along x, both from -size/2
  bed(x, z) {
    const n = this.res, h = this.size / 2;
    const fx = THREE.MathUtils.clamp((x + h) / this.cell, 0, n - 1.0001);
    const fz = THREE.MathUtils.clamp((z + h) / this.cell, 0, n - 1.0001);
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const a = this.hm[j * n + i], b = this.hm[j * n + i + 1], c = this.hm[(j + 1) * n + i], d = this.hm[(j + 1) * n + i + 1];
    const y = (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
    return this.brink !== null && y < this.brink ? -99 : y;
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
    if (this.holes?.length) {
      const h = this.inHole(x, z);
      if (h && Math.abs(g - h.y) < 0.25) return g - THIN.deep;
    }
    return g;
  }

  // push a capsule out of everything it cannot step onto; returns true when something was hit
  pushOut(pos, radius, height, step) {
    let hit = false;
    const feet = pos.y + (this.holes.length && this.inHole(pos.x, pos.z) ? THIN.deep : 0);   // (whoever jumps up out of a hole in the ice is not beside the floor)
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
    if (!this.open && Math.hypot(x, z) > this.boundsR + 2.5) return true;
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
