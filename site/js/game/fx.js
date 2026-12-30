// Hit effects for the game (same look as the comparison page's sparring: additive sparks, a one-frame light
// pop, glowing projectiles for the ranged signature moves).
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';

const glow = (c, o = 1) => {
  const m = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  m.userData.outlineParameters = NO_OUTLINE;
  return m;
};

// unlit, see-through, drawn over the ground without writing depth
function flat(color, opacity) {
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  m.userData.outlineParameters = NO_OUTLINE;
  return m;
}

// a puff of dust: a ragged soft blot
function puffTexture() {
  const S = 128, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d');
  for (let k = 0; k < 26; k++) {
    const a = k * 2.4, r = 5.2 * Math.sqrt(k), x = S / 2 + r * Math.cos(a), y = S / 2 + r * Math.sin(a), R = 34 - 0.7 * k, g = c.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, S, S);
  }
  return new THREE.CanvasTexture(cv);
}

// what broken bodies leave (debris): stone, slag, ice
export const shardMaterial = (color, emissive = '#000000') => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0.5, roughness: 0.55 });

// shockwave radius at progress u (0..1): fast out, easing at the rim (main.js tests hits with the same curve)
export const shockR = (R, u) => R * (1 - (1 - Math.min(1, u)) ** 2);

export class Fx {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.ground = () => 0;  // (x, z) => height; the game points it at the level's terrain
    // one reusable light: adding / removing lights would recompile every material mid-fight
    this.light = new THREE.PointLight('#ffffff', 0, 4, 2);
    this.lightT = 1;
    scene.add(this.light);
  }

  pop(at, color) {
    this.light.position.copy(at);
    this.light.color.set(color);
    this.lightT = 0;
  }

  // dust: a flat, slow, non-glowing puff kicked up by a dodge instead of bright sparks
  sparks(at, color = '#ffd27a', n = 40, power = 1, { dust = false } = {}) {
    const pos = new Float32Array(n * 3), vel = [];
    for (let k = 0; k < n; k++) {
      pos.set([at.x, at.y, at.z], k * 3);
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5);
      if (dust) v.y = 0.15 + Math.random() * 0.35;
      vel.push(v.normalize().multiplyScalar((1.2 + 2.4 * Math.random()) * power));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color, size: dust ? 0.22 : 0.12, transparent: true, depthWrite: false,
      opacity: dust ? 0.6 : 1, blending: dust ? THREE.NormalBlending : THREE.AdditiveBlending });
    mat.userData.outlineParameters = NO_OUTLINE;
    const obj = new THREE.Points(geo, mat);
    this.scene.add(obj);
    this.items.push({ kind: 'sparks', obj, vel, t: 0, life: dust ? 0.5 : 0.45, fade: dust ? 0.6 : 1, drag: dust ? 3 : 0 });
  }

  // a cloud of dust rolling out over the ground: n soft puffs that spread to R metres, swell and thin out
  billow(at, color, n, R, life = 1.1) {
    const pos = new Float32Array(n * 3), vel = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random(), s = 0.35 + 0.65 * Math.random();
      pos.set([at.x + Math.sin(a) * 0.3 * s, at.y + 0.15 + Math.random() * 0.4, at.z + Math.cos(a) * 0.3 * s], k * 3);
      vel.push(new THREE.Vector3(Math.sin(a) * s * R * 3.2, 1.2 + Math.random() * 2.2, Math.cos(a) * s * R * 3.2));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color, map: (this.puff ||= puffTexture()), size: 0.9, transparent: true, depthWrite: false, opacity: 0.8 });
    mat.userData.outlineParameters = NO_OUTLINE;
    const obj = new THREE.Points(geo, mat);
    obj.frustumCulled = false;
    this.scene.add(obj);
    this.items.push({ kind: 'billow', obj, vel, t: 0, life });
  }

  // a projectile flying along `dir` until `hitTest(point)` says it struck something or `range` runs out
  shoot(from, dir, spec, range, hitTest, onEnd) {
    const len = { arrow: 0.55, tracer: 0.6, beam: 0.9, orb: 0 }[spec.kind] ?? 0.5;
    const obj = new THREE.Group();
    if (spec.kind === 'blade') {  // a crescent of sword energy, flat and bulging forward (along +Y)
      obj.add(new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 32, 1, Math.PI / 2 - 1.05, 2.1), glow(spec.color, 0.9)),
        new THREE.Mesh(new THREE.RingGeometry(0.55, 1.08, 32, 1, Math.PI / 2 - 1.2, 2.4), glow(spec.color, 0.3)));
      for (const m of obj.children) m.material.side = THREE.DoubleSide;
    } else if (spec.kind === 'arrow') {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, len, 6), new THREE.MeshStandardMaterial({ color: '#c9a36a' }));
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.06, 8), new THREE.MeshStandardMaterial({ color: '#cfd6de', metalness: 0.8 }));
      tip.position.y = len / 2 + 0.03;
      const trail = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.02, len * 1.6, 6), glow('#bfe9ff', 0.35));
      trail.position.y = -len * 0.9;
      for (const m of [shaft, tip]) m.material.userData.outlineParameters = NO_OUTLINE;
      obj.add(shaft, tip, trail);
    } else if (spec.kind === 'orb') {
      obj.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), glow(spec.color)),
        new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), glow(spec.color, 0.35)));
    } else {
      obj.add(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, len, 8), glow(spec.color)),
        new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len * 1.1, 8), glow(spec.color, 0.3)));
    }
    if (spec.scale) obj.scale.setScalar(spec.scale);  // the hero's charged shot
    const d = dir.clone().normalize();
    if (spec.kind === 'blade') {  // keep the crescent level: its width (+X) stays horizontal
      const side = new THREE.Vector3(-d.z, 0, d.x).normalize(), n = new THREE.Vector3().crossVectors(side, d);
      obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, d, n));
    } else obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);  // geometry runs along +Y
    obj.position.copy(from);
    this.scene.add(obj);
    // the comparison page slows projectiles down to read on screen; a game needs them quicker
    // (opponents pass their own, slower fixedSpeed)
    const speed = spec.fixedSpeed ?? Math.max(12, spec.speed * 2.2);
    this.items.push({ kind: 'proj', obj, from: from.clone(), dir: d, speed, travelled: 0, range, hitTest, onEnd, color: spec.color || '#ffe2b0', t: 0, life: Infinity, tag: spec.tag });
  }

  // a pulsing red circle where the boss is about to land (or a shell to strike); returns the item (set
  // .life = 0 to remove it). grow > 0: the inner disc fills out over that many seconds, a countdown to impact
  target(at, r, grow = 0, color = '#ff3b24') {  // (the hero's skills mark theirs in gold)
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.86, r, 48), flat(color, 0.85));
    const fill = new THREE.Mesh(new THREE.CircleGeometry(r * 0.86, 48), flat(color, 0.18));
    const obj = new THREE.Group();
    obj.add(ring, fill);
    obj.rotation.x = -Math.PI / 2;
    obj.position.copy(at);
    if (grow) fill.scale.setScalar(0.01);
    this.scene.add(obj);
    const item = { kind: 'mark', obj, t: 0, life: Infinity, grow };
    this.items.push(item);
    return item;
  }

  // a marked area of any shape draped over the ground: at(u, v) -> [x, z] for u, v in 0..1, h(x, z) its height;
  // nu x nv cells, `edge` [du, dv] the outline's width. It fills along u over `grow` seconds: a countdown that
  // also shows which way the danger will come. Returns the item (set .life = 0 to remove it)
  area(origin, grow, at, h, nu, nv, edge, color = '#ff3b24', fill = 1) {
    const patch = (u0, u1, v0, v1, n, m, opacity) => {
      const pos = [], idx = [];
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const [x, z] = at(u0 + ((u1 - u0) * i) / n, v0 + ((v1 - v0) * j) / m);
        pos.push(x - origin.x, h(x, z) - origin.y, z - origin.z);
        if (i && j) { const a = i * (m + 1) + j, b = a - m - 1; idx.push(b - 1, a - 1, b, b, a - 1, a); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      return new THREE.Mesh(geo, flat(color, opacity));
    };
    const [du, dv] = edge, obj = new THREE.Group();
    obj.add(patch(0, 1, 0, 1, nu, nv, 0.12 * fill), patch(0, 1, 0, 1, nu, nv, 0.24 * fill),
      patch(0, 1, 0, dv, nu, 1, 0.85), patch(0, 1, 1 - dv, 1, nu, 1, 0.85), patch(0, du, 0, 1, 1, nv, 0.85), patch(1 - du, 1, 0, 1, 1, nv, 0.85));
    obj.position.copy(origin);
    this.scene.add(obj);
    const item = { kind: 'area', obj, t: 0, life: Infinity, grow, nu, row: nv * 6 };
    obj.children[1].geometry.setDrawRange(0, 0);
    this.items.push(item);
    return item;
  }

  // straight lanes out of one point, marked together (as `area`: it fills outward over `grow` seconds): yaws, from r0 to R,
  // w to each side
  fan(origin, grow, yaws, r0, R, w, h, color = '#ff3b24') {
    const nu = 22, quad = (list, n, opacity) => {              // list: [yaw, v0, v1, r0, r1]; ordered by u first, lane by lane within it
      const pos = [], idx = [];
      for (let i = 0; i <= n; i++) for (const [a, v0, v1, ra, rb] of list) for (const v of [v0, v1]) {
        const r = ra + ((rb - ra) * i) / n, x = origin.x + Math.sin(a) * r + Math.cos(a) * v, z = origin.z + Math.cos(a) * r - Math.sin(a) * v;
        pos.push(x - origin.x, h(x, z) - origin.y, z - origin.z);
      }
      const m = list.length * 2;
      for (let i = 1; i <= n; i++) for (let j = 0; j < list.length; j++) { const b = i * m + j * 2, a = b - m; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      const mat = flat(color, opacity);
      mat.side = THREE.DoubleSide;
      return new THREE.Mesh(geo, mat);
    };
    const all = yaws.map((a) => [a, -w, w, r0, R]), b = 0.05, obj = new THREE.Group();
    obj.add(quad(all, nu, 0.12), quad(all, nu, 0.26), quad(yaws.flatMap((a) => [[a, -w, b - w, r0, R], [a, w - b, w, r0, R]]), nu, 0.85), quad(yaws.map((a) => [a, -w, w, R - 0.1, R]), 1, 0.85));
    obj.position.copy(origin);
    this.scene.add(obj);
    const item = { kind: 'area', obj, t: 0, life: Infinity, grow, nu, row: yaws.length * 6 };
    obj.children[1].geometry.setDrawRange(0, 0);
    this.items.push(item);
    return item;
  }

  // a ribbon of light laid along the ground from `at` at `yaw`, L long, w to each side: bright, then gone in `life` seconds
  streak(at, yaw, L, w, life, color, h) {
    const pos = [], col = [], idx = [], C = new THREE.Color(color), n = 14;
    for (let i = 0; i <= n; i++) for (let j = -1; j <= 1; j++) {
      const r = (L * i) / n, k = w * (0.35 + 0.9 * Math.sin(Math.PI * Math.min(1, 0.12 + (0.88 * i) / n))) * j;
      const x = at.x + Math.sin(yaw) * r + Math.cos(yaw) * k, z = at.z + Math.cos(yaw) * r - Math.sin(yaw) * k, o = j ? 0 : 0.95, q = j ? 0 : 0.75;
      pos.push(x, h(x, z), z);
      col.push(C.r + (1 - C.r) * q, C.g + (1 - C.g) * q, C.b + (1 - C.b) * q, o);
      if (i && j > -1) { const a = i * 3 + j + 1, b = a - 3; idx.push(b - 1, a - 1, b, b, a - 1, a); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    geo.setIndex(idx);
    const mat = flat('#ffffff', 1);
    mat.vertexColors = true;
    mat.side = THREE.DoubleSide;
    const obj = new THREE.Mesh(geo, mat);
    this.scene.add(obj);
    this.items.push({ kind: 'streak', obj, t: 0, life });
  }

  // a streak of wind racing along `yaw`: a long thin blade of air, `L` metres
  gust(at, yaw, L, life, color) {
    const obj = new THREE.Mesh(new THREE.PlaneGeometry(0.075, L).rotateX(-Math.PI / 2), flat(color, 0.8));
    obj.material.side = THREE.DoubleSide;
    obj.position.copy(at);
    obj.rotation.y = yaw;
    this.scene.add(obj);
    this.items.push({ kind: 'gust', obj, t: 0, life, dx: Math.sin(yaw) * 16, dz: Math.cos(yaw) * 16, base: 0.8 });
  }

  // a wall of light standing on the line through `c` at `yaw`, L metres to each side, fading over `life` seconds
  curtain(c, yaw, L, up, life, color, h) {
    // colour: white-hot at the foot, `color` above, fading out at a ragged top
    const n = 28, pos = [], col = [], idx = [], C = new THREE.Color(color);
    for (let i = 0; i <= n; i++) {
      const l = L * ((2 * i) / n - 1), x = c.x + Math.sin(yaw) * l, z = c.z + Math.cos(yaw) * l, y = h(x, z) - c.y;
      const top = up * (0.75 + 0.25 * Math.sin(i * 2.4) * Math.sin(i * 5.1));
      for (const [dy, k, white] of [[0, 0.95, 0.75], [top * 0.35, 0.6, 0.15], [top, 0, 0]]) {
        pos.push(x - c.x, y + dy, z - c.z);
        col.push(C.r + (1 - C.r) * white, C.g + (1 - C.g) * white, C.b + (1 - C.b) * white, k);
      }
      if (i) for (let j = 0; j < 2; j++) { const a = i * 3 + j, b = a - 3; idx.push(b, a, b + 1, b + 1, a, a + 1); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    geo.setIndex(idx);
    const mat = flat('#ffffff', 1);  // (not additive: over sunlit stone that only burns out to white)
    mat.vertexColors = true;
    const obj = new THREE.Mesh(geo, mat);
    obj.position.copy(c);
    this.scene.add(obj);
    this.items.push({ kind: 'curtain', obj, t: 0, life });
    for (let i = -3; i <= 3; i++) {
      const x = c.x + (Math.sin(yaw) * L * i) / 3.3, z = c.z + (Math.cos(yaw) * L * i) / 3.3;
      this.sparks(new THREE.Vector3(x, h(x, z) + 0.3, z), color, 8, 1.1);
    }
  }

  // a pillar of flame shooting up from `at`: r wide at the foot, h high, gone after `life` seconds
  pillar(at, r, h, life, color) {
    const n = 20, rows = [[0, 1, 0.95, 0.55], [0.18, 1.12, 0.85, 0.15], [0.55, 0.62, 0.5, 0], [1, 0.12, 0, 0]], C = new THREE.Color(color);
    const pos = [], col = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, wob = 1 + 0.16 * Math.sin(a * 5) + 0.08 * Math.sin(a * 11);
      rows.forEach(([y, k, o, white], j) => {
        pos.push(Math.cos(a + y * 1.4) * r * k * wob, y * h * (0.85 + 0.15 * Math.sin(a * 3)), Math.sin(a + y * 1.4) * r * k * wob);
        col.push(C.r + (1 - C.r) * white, C.g + (1 - C.g) * white, C.b + (1 - C.b) * white, o);
        if (i && j) { const p = i * 4 + j, q = p - 4; idx.push(q - 1, p - 1, q, q, p - 1, p); }
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    geo.setIndex(idx);
    const mat = flat('#ffffff', 1);
    mat.vertexColors = true;
    const obj = new THREE.Mesh(geo, mat);
    obj.position.copy(at);
    this.scene.add(obj);
    this.items.push({ kind: 'pillar', obj, t: 0, life });
  }

  // a flat coloured disc (or ring) on the ground fading out over `life` seconds (the hero's skill areas)
  decal(at, r, life, color, { ring = false, opacity = 0.35 } = {}) {
    const obj = new THREE.Mesh(ring ? new THREE.RingGeometry(r * 0.82, r, 48) : new THREE.CircleGeometry(r, 48), flat(color, opacity));
    obj.rotation.x = -Math.PI / 2;
    obj.position.copy(at);
    this.scene.add(obj);
    const item = { kind: 'decal', obj, t: 0, life, base: opacity };
    this.items.push(item);
    return item;
  }

  // the slam's shockwave: a flat ring racing out to radius R over `dur` seconds, fading as it goes
  shockwave(at, R, dur, color = '#ffc27a') {
    const obj = new THREE.Mesh(new THREE.RingGeometry(0.74, 1, 64), glow(color, 1));
    obj.material.side = THREE.DoubleSide;
    obj.rotation.x = -Math.PI / 2;
    obj.position.copy(at);
    obj.scale.setScalar(0.01);
    this.scene.add(obj);
    this.items.push({ kind: 'shock', obj, t: 0, life: dur, R });
  }

  // a glowing shell dropping out of the sky onto `to` over `dur` seconds (the boss's barrage; main.js
  // times the blast itself)
  // head: 'shell' (glowing ball), 'arrow' (a thin streak), 'cube' (a solid block)
  fall(to, dur, color = '#ff8a3d', head = 'shell') {
    const obj = new THREE.Group();
    const trail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.16, 2.2, 10), glow(color, 0.35));
    trail.position.y = 1.2;  // streams out behind (above) the head
    if (head === 'cube') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
      box.castShadow = true;
      obj.add(box, trail);
    } else if (head === 'arrow') {
      obj.add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.7, 6), glow(color)), trail);
      trail.scale.set(0.3, 0.6, 0.3);
    } else {
      obj.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), glow('#ffd08a')),
        new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), glow(color, 0.6)), trail);
    }
    const from = new THREE.Vector3(to.x + 1.6, to.y + 15, to.z - 0.9);
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize());
    obj.position.copy(from);
    this.scene.add(obj);
    this.items.push({ kind: 'fall', obj, from, to: to.clone(), t: 0, life: dur });
  }

  // shards of a smashed urn / crate: tumbling chips of its material that bounce on the ground and fade
  debris(at, material, n, r, dir) {
    const mat = material.clone();
    mat.transparent = true;
    const geo = new THREE.TetrahedronGeometry(Math.max(0.07, r * 0.32));
    const obj = new THREE.Group(), parts = [];
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(at.x + (Math.random() - 0.5) * r, at.y + (Math.random() - 0.5) * r, at.z + (Math.random() - 0.5) * r);
      m.scale.setScalar(0.6 + Math.random() * 0.8);
      m.castShadow = true;
      const out = new THREE.Vector3(m.position.x - at.x, 0, m.position.z - at.z).normalize();
      const v = out.multiplyScalar(1.5 + Math.random() * 2).addScaledVector(dir || out, 1.5);
      v.y = 2 + Math.random() * 3.5;
      parts.push({ m, v, w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(14) });
      obj.add(m);
    }
    this.scene.add(obj);
    this.items.push({ kind: 'debris', obj, parts, mat, t: 0, life: 2.2 });
  }

  update(dt) {
    this.lightT += dt;
    this.light.intensity = 10 * Math.max(0, 1 - this.lightT / 0.25) ** 2;
    for (const f of this.items) {
      f.t += dt;
      if (f.kind === 'sparks') {
        const p = f.obj.geometry.attributes.position;
        f.vel.forEach((v, k) => {
          if (f.drag) v.multiplyScalar(Math.exp(-f.drag * dt));
          v.y -= (f.drag ? 1.5 : 6) * dt;
          p.setXYZ(k, p.getX(k) + v.x * dt, p.getY(k) + v.y * dt, p.getZ(k) + v.z * dt);
        });
        p.needsUpdate = true;
        f.obj.material.opacity = f.fade * Math.max(0, 1 - f.t / f.life);
      } else if (f.kind === 'billow') {
        const p = f.obj.geometry.attributes.position, u = f.t / f.life, k = Math.exp(-3.2 * f.t) * dt;
        f.vel.forEach((v, i) => p.setXYZ(i, p.getX(i) + v.x * k, p.getY(i) + v.y * k, p.getZ(i) + v.z * k));
        p.needsUpdate = true;
        f.obj.material.size = 0.9 + 1.9 * Math.sqrt(u);
        f.obj.material.opacity = 0.8 * Math.min(1, f.t * 20) * (1 - u) ** 1.3;
      } else if (f.kind === 'mark') {
        const k = 0.75 + 0.25 * Math.sin(f.t * 18);
        f.obj.children[0].material.opacity = 0.85 * k;
        f.obj.children[1].material.opacity = 0.12 + 0.12 * Math.min(1, f.t / 0.7);
        if (f.grow) f.obj.children[1].scale.setScalar(Math.max(0.01, Math.min(1, f.t / f.grow)));
      } else if (f.kind === 'area') {
        const k = 0.8 + 0.2 * Math.sin(f.t * 18);
        for (let i = 2; i < f.obj.children.length; i++) f.obj.children[i].material.opacity = 0.85 * k;
        f.obj.children[1].geometry.setDrawRange(0, Math.round(f.nu * Math.min(1, f.t / f.grow)) * f.row);
      } else if (f.kind === 'streak') {
        f.obj.material.opacity = (1 - f.t / f.life) ** 1.4;
      } else if (f.kind === 'gust') {
        f.obj.position.x += f.dx * dt;
        f.obj.position.z += f.dz * dt;
        f.obj.material.opacity = f.base * Math.sin(Math.PI * Math.min(1, f.t / f.life));
      } else if (f.kind === 'curtain') {
        const u = f.t / f.life;
        f.obj.material.opacity = (1 - u) ** 1.5;
        f.obj.scale.y = 0.4 + 0.6 * Math.min(1, u * 7);
      } else if (f.kind === 'pillar') {
        const u = f.t / f.life, k = 1 - 0.45 * u;
        f.obj.scale.set(k, 0.25 + 0.75 * Math.min(1, u * 5), k);
        f.obj.rotation.y = f.t * 7;
        f.obj.material.opacity = Math.min(1, 1.6 * (1 - u));
      } else if (f.kind === 'decal') {  // fade in quickly, hold, fade out over the last quarter
        f.obj.material.opacity = f.base * Math.min(1, f.t * 6, (f.life - f.t) / (f.life * 0.25));
      } else if (f.kind === 'fall') {
        f.obj.position.lerpVectors(f.from, f.to, Math.min(1, f.t / f.life));
      } else if (f.kind === 'debris') {
        for (const P of f.parts) {
          const p = P.m.position;
          P.v.y -= 18 * dt;
          p.addScaledVector(P.v, dt);
          P.m.rotation.x += P.w.x * dt;
          P.m.rotation.y += P.w.y * dt;
          P.m.rotation.z += P.w.z * dt;
          const g = this.ground(p.x, p.z) + 0.03;
          if (p.y < g) {  // bounce, lose energy, stop spinning
            p.y = g;
            P.v.y *= -0.3;
            P.v.x *= 0.55;
            P.v.z *= 0.55;
            P.w.multiplyScalar(0.5);
          }
        }
        f.mat.opacity = Math.min(1, (f.life - f.t) / 0.6);
      } else if (f.kind === 'shock') {
        const u = f.t / f.life;
        f.obj.scale.setScalar(Math.max(0.01, shockR(f.R, u)));
        f.obj.material.opacity = (1 - u) ** 1.2;
      } else if (f.kind === 'proj') {
        // march in small steps so fast bolts cannot tunnel through a pillar or a body
        const step = Math.min(0.2, f.speed * dt);
        let left = f.speed * dt, hit = null;
        while (left > 1e-6 && !hit) {
          const s = Math.min(step, left);
          left -= s;
          f.travelled += s;
          f.obj.position.copy(f.from).addScaledVector(f.dir, f.travelled);
          hit = f.hitTest(f.obj.position);
          if (f.travelled >= f.range) hit = hit || 'range';
        }
        if (hit) {
          f.life = 0;
          if (hit !== 'range') {
            this.sparks(f.obj.position, f.color, 30);
            this.pop(f.obj.position, f.color);
          }
          f.onEnd?.(hit, f.obj.position.clone());
        }
      }
    }
    for (const f of this.items.filter((x) => x.t >= x.life)) {
      this.scene.remove(f.obj);
      f.obj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    }
    this.items = this.items.filter((x) => x.t < x.life);
  }

  // the opponents' shots within r of (x, z) come to nothing
  hush(x, z, r) {
    for (const f of this.items) if (f.kind === 'proj' && f.tag === 'foe' && f.life && Math.hypot(f.obj.position.x - x, f.obj.position.z - z) < r) { f.life = 0; this.sparks(f.obj.position, '#ffe2a0', 12, 0.6); }
  }

  // drop every spark and projectile in flight (a new run starts clean)
  clear() {
    for (const f of this.items) {
      this.scene.remove(f.obj);
      f.obj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    }
    this.items = [];
    this.lightT = 1;
  }
}
