// Cracked columns (and, in the lava scene, obsidian steles): a few of the arena's columns have had their day. One light blow makes such a column shed its mortar and lean, a second one -
// or a heavy blow, a blast, a boss's shell - brings it down the way it was struck, on whoever stands there. The lane where it will land is marked
// while it falls: gold when the hero felled it (it then hurts opponents only), red when a boss did (it then hurts the hero).
// The drums crumble soon after; the column stands again at the start of the next wave.
//
// There is no model for this. The standing column stays part of the level's one big stone mesh; at load its triangles are found and sorted into
// drums (each drum of a shaft ends a few millimetres short of the next; a stele is one block and is sawn up here, `cut`), and the first blow
// swaps them for loose pieces of the same stone.
import * as THREE from 'three';
import { NO_OUTLINE } from '../viewer.js';

export const PILLAR = { fall: 1.15, half: 0.8, dmg: 60, hurt: 20, stun: 1.1, lie: 0.85 };   // seconds to come down; half the lane's width (m); damage to opponents / to the hero
// which columns, [x, z] (whole ones, without banners or chains); foot: where the shaft begins; hinge: how far out the edge is that it tips over;
// mats: what it is made of, main first; sleeve: the cracks round it [bottom, top, radius there, radius up there]; chips and dust; and
// ice: what the frost in it does to whoever is under it; fire: it carries one, which spills. sides 4: square, turned by `turn`
const COLUMN = { foot: 0.505, hinge: 0.3, mats: ['stone', 'snow', 'ice'], sleeve: [0.53, 3.23, 0.424, 0.385], stump: 0.385, sides: 32, turn: 0 };
const KIND = {
  ember: { ...COLUMN, at: [[3.31, -7.94], [-7.94, -3.31], [-3.31, 7.94], [7.94, 3.31]], chip: '#b39a78', dust: '#e2cfae' },
  frost: { ...COLUMN, at: [[3.31, -7.94], [-7.94, -3.31], [-3.31, 7.94], [7.94, 3.31]], chip: '#a9bdd2', dust: '#f0f7ff', ice: { stun: 1.7, stunColor: '#9fe3ff', slow: 3.5 } },
  magma: { at: [[3.195, -7.714], [-7.714, -3.195], [-3.195, 7.714]], foot: 0.36, hinge: 0.44, mats: ['obsidian', 'rune', 'brass', 'iron', 'coals', 'coal', 'crack_fire'], cut: [1.22, 2.12, 2.95],
    sleeve: [0.40, 3.40, 0.696, 0.534], stump: 0.66, sides: 4, turn: Math.PI / 8, chip: '#4a3f58', dust: '#a08d84', glow: true, fire: true },
};
const G = 11, UP = new THREE.Vector3(0, 1, 0);

// small seeded PRNG (mulberry32): the same fracture every run
const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// lines that branch and fork over a strip that closes on itself, for a sleeve round the shaft
function crackTexture(glow) {
  const W = 512, H = 512, cv = document.createElement('canvas'), R = rng(12);
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const crack = (x, y, a, w, n) => {
    const P = [[x, y]];
    for (let k = 0; k < n; k++) {
      a += (R() - 0.5) * 1.3;
      const s = 14 + R() * 20;
      x += Math.cos(a) * s; y += Math.sin(a) * s;
      P.push([x, y]);
      if (w > 2.5 && R() < 0.42) crack(x, y, a + (R() < 0.5 ? -1 : 1) * (0.6 + R() * 0.7), w * 0.55, Math.round(n * 0.5));
    }
    for (const [dx, dy, col, k] of glow ? [[0, 0, 'rgba(255,70,10,0.30)', 2.6], [0, 0, 'rgba(255,150,50,0.95)', 0.9]] : [[2, 2, 'rgba(255,240,214,0.5)', 0.8], [0, 0, 'rgba(24,14,8,0.95)', 1]]) for (const wrap of [-W, 0, W]) {   // a lit lip, then the dark of the crack
      for (let i = 1; i < P.length; i++) {
        c.strokeStyle = col; c.lineWidth = Math.max(0.8, w * k * (1 - (0.8 * i) / P.length)); c.lineCap = 'round';
        c.beginPath(); c.moveTo(P[i - 1][0] + wrap + dx, P[i - 1][1] + dy); c.lineTo(P[i][0] + wrap + dx, P[i][1] + dy); c.stroke();
      }
    }
  };
  for (let k = 0; k < (glow ? 3 : 4); k++) { const x = (k + 0.3 + 0.4 * R()) * (W / 4), y = H * (0.40 + 0.2 * R()); crack(x, y, 1.2 + R(), 11, 13); crack(x, y, -1.2 - R(), 11, 13); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export class Pillars {
  constructor(scene, level, fx, id, flames) {
    Object.assign(this, { scene, level, fx, flames, kind: KIND[id] || null });
    this.items = this.kind ? this._find(this.kind.at) : [];
    this.shard = new THREE.MeshStandardMaterial({ color: this.kind?.chip || '#fff', roughness: 0.95 });
    this.shard.userData.outlineParameters = NO_OUTLINE;
    if (!this.items.length) return;
    // the sign that a column is not to be trusted
    const K = this.kind, look = { map: crackTexture(K.glow), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 };
    const mat = K.glow ? new THREE.MeshBasicMaterial({ ...look, color: new THREE.Color(2.0, 1.4, 1.1), blending: THREE.AdditiveBlending }) : new THREE.MeshStandardMaterial({ ...look, roughness: 1 });
    const quiet = K.glow ? mat.clone() : mat;                // (a stele that has not been struck yet only smoulders, so that its signs can be read)
    if (K.glow) { quiet.color.setRGB(1.0, 0.55, 0.35); quiet.userData.outlineParameters = NO_OUTLINE; }
    const [s0, s1, r0, r1] = K.sleeve, slope = (r1 - r0) / (s1 - s0);
    mat.userData.outlineParameters = NO_OUTLINE;
    this.cracks = new THREE.InstancedMesh(new THREE.CylinderGeometry(r1, r0, s1 - s0, K.sides, 1, true, K.turn), quiet, this.items.length);
    this.cracks.receiveShadow = !K.glow;
    this.cracks.frustumCulled = false;
    this.items.forEach((it, i) => {
      this._sign(it, i, true);
      for (const p of it.pieces) if (p.h > 0.6) {      // ...and it stays on the drums once they are loose, round each of them
        const y0 = p.y - p.h / 2, h = K.sides === 4 ? Math.min(p.h, s1 + 0.1 - y0) : p.h;      // (not over the bowl on top)
        const g = K.sides === 4 ? new THREE.CylinderGeometry(r0 + slope * (y0 + h - s0), r0 + slope * (y0 - s0), h, 4, 1, true, K.turn).translate(0, (h - p.h) / 2, 0) : new THREE.CylinderGeometry(p.r + 0.004, p.r + 0.012, p.h, 24, 1, true), uv = g.attributes.uv;
        for (let q = 0; q < uv.count; q++) uv.setY(q, (uv.getY(q) * h + p.y) / (s1 - s0));
        const m = new THREE.Mesh(g, mat);
        m.receiveShadow = !K.glow;
        p.obj.add(m);
      }
    });
    this.loose = mat;
    scene.add(this.cracks);
  }

  _sign(it, i, on) {
    this.cracks.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(it.x, (this.kind.sleeve[0] + this.kind.sleeve[1]) / 2, it.z), new THREE.Quaternion().setFromAxisAngle(UP, this.kind.sides === 4 ? i * Math.PI / 2 : i * 1.9), new THREE.Vector3(1, 1, 1).multiplyScalar(on ? 1 : 0)));
    this.cracks.instanceMatrix.needsUpdate = true;
  }

  // one walk over the level's stone: the triangles of each column above its base, sorted into drums from the bottom up
  _find(spots) {
    const K = this.kind, main = K.mats[0], found = spots.map(() => []), P = [0, 1, 2].map(() => new THREE.Vector3());
    this.level.scene.updateMatrixWorld(true);
    this.level.scene.traverse((o) => {
      if (!o.isMesh || !K.mats.includes(o.material.name)) return;
      const pos = o.geometry.attributes.position, idx = o.geometry.index.array;
      for (let i = 0; i < idx.length; i += 3) {
        P[0].fromBufferAttribute(pos, idx[i]).applyMatrix4(o.matrixWorld);
        const k = spots.findIndex(([x, z]) => Math.abs(P[0].x - x) < 0.9 && Math.abs(P[0].z - z) < 0.9);
        if (k < 0) continue;
        for (const j of [1, 2]) P[j].fromBufferAttribute(pos, idx[i + j]).applyMatrix4(o.matrixWorld);
        const cx = (P[0].x + P[1].x + P[2].x) / 3 - spots[k][0], cz = (P[0].z + P[1].z + P[2].z) / 3 - spots[k][1], y = P.map((p) => p.y);
        if (Math.hypot(cx, cz) < 0.9 && Math.min(...y) > K.foot - 0.004) found[k].push({ o, i, y0: Math.min(...y), y1: Math.max(...y) });
      }
    });
    return found.map((tris, k) => {
      const [x, z] = spots[k], col = this.level.colliders.find((c) => c.type === 'cyl' && !c.prop && Math.hypot(c.x - x, c.z - z) < 0.12);
      if (!col || !tris.length) return null;
      tris.sort((a, b) => a.y0 - b.y0);
      const groups = (K.cut || []).length ? [K.foot, ...K.cut].map((y0, i) => ({ y0, y1: K.cut[i] ?? tris.reduce((m, t) => Math.max(m, t.y1), 0), tris: [], sawn: true })) : [];
      if (K.cut) for (const t of tris) for (const g of groups) if (t.y1 > g.y0 + 1e-4 && t.y0 < g.y1 - 1e-4) g.tris.push(t);
      if (!K.cut) {
      for (const t of tris) if (t.o.material.name === main) {
        const g = groups.at(-1);
        if (g && t.y0 < g.y1 + 0.003) { g.tris.push(t); g.y1 = Math.max(g.y1, t.y1); } else groups.push({ y0: t.y0, y1: t.y1, tris: [t] });
      }
      for (let i = groups.length - 1; i > 0; i--) if (groups[i].y1 - groups[i].y0 < 0.12 || groups[i - 1].y1 - groups[i - 1].y0 < 0.12) {   // (a sliver is part of its neighbour)
        const [g] = groups.splice(i, 1), h = groups[i - 1];
        h.tris.push(...g.tris);
        h.y1 = Math.max(h.y1, g.y1);
      }
      for (const t of tris) if (t.o.material.name !== main) {   // snow lies across the joints: each scrap goes with the drum it is on
        const y = (t.y0 + t.y1) / 2;
        groups.reduce((b, g) => (Math.max(g.y0 - y, y - g.y1) < Math.max(b.y0 - y, y - b.y1) ? g : b)).tris.push(t);
      }
      }
      const top = groups.at(-1).y1, R = rng(31 + k);
      const it = { x, z, col, high: col.y1, foot: K.foot, top, state: 'up', strain: 0, t: 0, tris, pieces: groups.map((g) => this._piece(g, x, z, R)), stump: this._stump(tris.find((t) => t.o.material.name === main).o, x, z, R) };
      it.ways = this._ways(it);
      const f = K.fire && this.flames?.items.find((f) => !f.on && Math.hypot(f.x - x, f.z - z) < 0.2);   // the fire it carries: goes with the topmost piece
      if (f) {
        const p = it.pieces.at(-1), on = new THREE.Object3D();
        on.position.y = f.y - p.y;
        p.obj.add(on);
        it.fire = { still: f, k: f.k ?? 1, loose: this.flames.add({ on, h: f.h, w: f.w }) };
        it.fire.loose.k = 0;
      }
      return it;
    }).filter(Boolean);
  }

  // the triangles of one drum as geometry of its own, about its middle, closed at both ends with broken stone
  _piece(g, x, z, R) {
    const K = this.kind, yc = (g.y0 + g.y1) / 2, by = new Map(), v = new THREE.Vector3(), n = new THREE.Vector3(), N = new THREE.Matrix3(), parts = [], size = { lo: 0, hi: 0 };
    for (const t of g.tris) by.set(t.o, [...(by.get(t.o) || []), t]);
    let r = 0;
    for (const [o, tris] of by) {
      const A = o.geometry.attributes, idx = o.geometry.index.array, out = { position: [], normal: [], uv: [], color: [] };
      N.getNormalMatrix(o.matrixWorld);
      let lo = 0, hi = 0, tint = [0, 0, 0], cnt = 0;
      for (const { i } of tris) {
        let poly = [0, 1, 2].map((j) => {                    // a corner: place, normal, uv, colour
          const q = idx[i + j];
          v.fromBufferAttribute(A.position, q).applyMatrix4(o.matrixWorld);
          n.fromBufferAttribute(A.normal, q).applyMatrix3(N).normalize();
          return [v.x, v.y, v.z, n.x, n.y, n.z, A.uv?.getX(q) ?? 0, A.uv?.getY(q) ?? 0, A.color?.getX(q) ?? 1, A.color?.getY(q) ?? 1, A.color?.getZ(q) ?? 1];
        });
        if (g.sawn) poly = saw(saw(poly, g.y0, 1), g.y1, -1);
        for (let j = 1; j + 1 < poly.length; j++) for (const c of [poly[0], poly[j], poly[j + 1]]) {
          out.position.push(c[0] - x, c[1] - yc, c[2] - z);
          out.normal.push(c[3], c[4], c[5]);
          if (A.uv) out.uv.push(c[6], c[7]);
          if (A.color) out.color.push(c[8], c[9], c[10]);
          for (let m = 0; m < 3; m++) tint[m] += c[8 + m];
          cnt++;
          const d = Math.hypot(c[0] - x, c[2] - z);
          if (c[1] < g.y0 + 0.03) lo = Math.max(lo, d);
          if (c[1] > g.y1 - 0.03) hi = Math.max(hi, d);
        }
      }
      if (!out.position.length) continue;
      tint = tint.map((w) => (cnt ? w / cnt : 1) * (K.glow ? 0.35 : 0.8));
      if (o.material.name === K.mats[0]) {
        Object.assign(size, { lo, hi: hi || lo * 0.8 });
        r = Math.max(lo, hi) * (K.sides === 4 ? Math.SQRT1_2 : 1);
        for (const [y, d, up] of [[g.y0 - yc, lo * 0.98, -1], [g.y1 - yc, hi * 0.98, 1]]) if (d > 0.1) broken(out, d, y, up, tint, R, K);
      }
      parts.push(new THREE.Mesh(geometry(out), o.material));
    }
    const obj = new THREE.Group();
    for (const m of parts) { m.castShadow = m.receiveShadow = !/rune|fire|coal/.test(m.material.name); obj.add(m); }
    obj.visible = false;
    this.scene.add(obj);
    return { obj, y: yc, h: g.y1 - g.y0, ...size, r: Math.min(r || 0.38, 0.62), v: new THREE.Vector3(), w: new THREE.Vector3() };
  }

  // what is left standing when the shaft has gone: a jagged rim on the base
  _stump(o, x, z, R) {
    const out = { position: [], normal: [], uv: [], color: [] };
    broken(out, this.kind.stump, 0.05, 1, this.kind.glow ? [0.30, 0.28, 0.30] : [0.72, 0.70, 0.68], R, this.kind, 0.16, 0.10);
    const m = new THREE.Mesh(geometry(out), o.material);
    m.position.set(x, this.kind.foot, z);
    m.visible = false;
    m.castShadow = m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }

  // the ways it may fall (yaws): nothing tall in the lane, level ground, inside the bounds. A column of the ring has its neighbours either side
  _ways(it) {
    const L = it.top - it.foot, out = [];
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
      let ok = true;
      for (let s = 0.9; s < L + 0.5 && ok; s += 0.3) {
        const x = it.x + dx * s, z = it.z + dz * s;
        ok = Math.hypot(x, z) < this.level.boundsR - 1 && Math.abs(this.level.terrain(x, z)) < 0.8 && !this.level.isLava(x, z) && !this.level.colliders.some((c) => c !== it.col && !c.prop && c.y1 > 1.9 && near(c, x, z) < 0.45);
      }
      if (ok) out.push(a);
    }
    return out;
  }

  // the static column out of (or back into) the level's mesh: its triangles folded to nothing
  _show(it, on) {
    const touched = new Set();
    for (const t of it.tris) {
      const idx = t.o.geometry.index;
      t.was ??= [idx.array[t.i], idx.array[t.i + 1], idx.array[t.i + 2]];
      for (let j = 0; j < 3; j++) idx.array[t.i + j] = on ? t.was[j] : t.was[0];
      touched.add(idx);
    }
    for (const idx of touched) idx.needsUpdate = true;
  }

  // which of its two flames is lit: the one that stands on it, the one that goes down with it, or neither
  _burn({ fire }, which) { if (fire) for (const k of ['still', 'loose']) fire[k].k = k === which ? fire.k : 0; }

  standing(it) { return it.state === 'up' || it.state === 'cracked'; }

  // struck toward dir. by: who did it (a boss brings it down on the hero, the hero on everyone else). True if it felt it
  strike(it, dir, big, by) {
    if (!this.standing(it)) return false;
    const d = new THREE.Vector3(dir.x, 0, dir.z);
    if (d.lengthSq() < 1e-6) d.set(it.x, 0, it.z);
    d.normalize();
    if (it.state === 'up') {   // the mortar goes
      it.state = 'cracked';
      this._show(it, false);
      this._sign(it, this.items.indexOf(it), false);
      it.stump.visible = true;
      this._burn(it, 'loose');
      const R = rng(7);
      for (const p of it.pieces) { p.obj.visible = true; p.off = [(R() - 0.5) * 0.035, (R() - 0.5) * 0.035, (R() - 0.5) * 0.10]; }
      it.lean = 0;
    }
    it.dir = d;
    it.jolt = 0.3;
    this._dust(it, big ? 26 : 14);
    if ((it.strain += big ? 2 : 1) >= 2) this._fell(it, d, by);
    else this._pose(it, 0.012);
    return true;
  }

  _fell(it, d, by) {
    const want = Math.atan2(d.x, d.z), off = (a) => Math.abs(Math.atan2(Math.sin(a - want), Math.cos(a - want)));
    const yaw = it.ways.length ? it.ways.reduce((b, a) => (off(a) < off(b) ? a : b)) : Math.atan2(it.x, it.z);
    it.dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    Object.assign(it, { state: 'falling', t: 0, from: it.lean || 0.012, by, yaw, end: this._rest(it) });
    it.col.y1 = it.foot + 0.12;
    const L = it.top - it.foot, far = L * Math.sin(Math.min(it.end, Math.PI / 2)) + 0.55;
    it.a = new THREE.Vector3(it.x, 0, it.z).addScaledVector(it.dir, 0.9);
    it.b = new THREE.Vector3(it.x, 0, it.z).addScaledVector(it.dir, far - 0.3);
    for (const p of [it.a, it.b]) p.y = this._ground(p.x, p.z);
    const o = new THREE.Vector3(it.x, this._ground(it.x + it.dir.x, it.z + it.dir.z) + 0.06, it.z);
    it.mark = this.fx.fan(o, PILLAR.fall, [yaw], 0.62, far, PILLAR.half, (x, z) => this._ground(x, z) + 0.06, by?.team === 'foe' ? '#ff3b24' : '#ffc84a');
  }

  _ground(x, z) { return this.level.groundAt(x, z, 1.0, 0.2, 0); }

  // how far it can tip before it lies on something: on the ground, or across the seats with its head down
  _rest(it) {
    const L = it.top - it.foot, r = 0.36, k = this.kind.hinge;
    for (let q = 0.4; q < 2.3; q += 0.02) for (let s = 0.7; s <= L; s += 0.3) {
      const h = -k * Math.cos(q) + s * Math.sin(q) + k, v = k * Math.sin(q) + s * Math.cos(q);
      if (h > 0.6 && it.foot + v - r * Math.sin(q) < this._ground(it.x + it.dir.x * h, it.z + it.dir.z * h)) return q;
    }
    return 1.7;
  }

  // the pieces as one stiff shaft, tipped by q about the leading edge of its foot
  _pose(it, q) {
    it.lean = q;
    const k = this.kind.hinge, turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(it.dir.z, 0, -it.dir.x), q), e = new THREE.Vector3();
    for (const p of it.pieces) {
      e.set(-k * it.dir.x + p.off[0], p.y - it.foot, -k * it.dir.z + p.off[1]).applyQuaternion(turn);
      p.obj.position.set(it.x + k * it.dir.x + e.x, it.foot + e.y, it.z + k * it.dir.z + e.z);
      p.obj.quaternion.copy(turn).multiply(new THREE.Quaternion().setFromAxisAngle(UP, p.off[2]));
    }
  }

  _dust(it, n, y = null) {
    for (const p of it.pieces) this.fx.sparks(new THREE.Vector3(it.x, y ?? p.y - p.h / 2, it.z), this.kind.dust, Math.ceil(n / it.pieces.length) + 2, 0.45, { dust: true });
  }

  // everything within reach of the hero's swing (see Braziers.hitMelee)
  hitMelee(att, reach, fwd, wide, arcCos, big) {
    let n = 0;
    for (const it of this.items) {
      const dx = it.x - att.pos.x, dz = it.z - att.pos.z, d = Math.hypot(dx, dz);
      if (d - 0.75 > reach || att.pos.y > 3 || (!wide && d > 1e-3 && (dx * fwd.x + dz * fwd.z) / d < arcCos)) continue;
      if (this.strike(it, { x: dx, z: dz }, big, att)) n++;
    }
    return n;
  }

  // a shot inside a standing column
  at(p) { return this.items.find((it) => this.standing(it) && p.y > 0 && p.y < it.top && Math.hypot(p.x - it.x, p.z - it.z) < 0.55) || null; }

  // a blast on the ground: the columns within r of it fall away from it (a small one only cracks them)
  blast(x, y, z, r, by, big = true) {
    let n = 0;
    for (const it of this.items) if (Math.abs(y) < 3 && Math.hypot(it.x - x, it.z - z) < r + 0.42 && this.strike(it, { x: it.x - x, z: it.z - z }, big, by)) n++;
    return n;
  }

  // returns the columns that came down this step: { it, a, b, by } - they landed along a..b
  update(dt, bodies = []) {
    const down = [];
    for (const it of this.items) {
      if (it.state === 'cracked') {
        it.jolt = Math.max(0, it.jolt - dt);
        this._pose(it, 0.026 * Math.min(1, 1.2 - it.jolt * 2) + 0.012 * it.jolt * Math.sin(it.jolt * 60));
        if ((it.t += dt) > 0.9) { it.t = 0; this.fx.sparks(new THREE.Vector3(it.x, it.pieces[1 + (Math.random() * (it.pieces.length - 1) | 0)].y, it.z), this.kind.dust, 4, 0.25, { dust: true }); }
      } else if (it.state === 'falling') {
        it.t += dt;
        const u = Math.min(1, it.t / PILLAR.fall);
        this._pose(it, it.from + (it.end - it.from) * u ** 2.7);
        if (u >= 1) { this._land(it); down.push(it); }
      } else if (it.state === 'down') this._tumble(it, dt);
      else if (it.state === 'due' && !bodies.some((f) => f.alive && Math.hypot(f.pos.x - it.x, f.pos.z - it.z) < f.a.radius + 0.6)) this._raise(it);
    }
    return down;
  }

  // it strikes the ground: the joints open, each drum jumps and rolls on its own
  _land(it) {
    it.state = 'down';
    it.t = 0;
    it.mark.life = 0;
    this._burn(it, null);
    const speed = (2.7 * (it.end - it.from)) / PILLAR.fall, side = new THREE.Vector3(it.dir.z, 0, -it.dir.x);
    it.pieces.forEach((p, k) => {
      const s = p.y - it.foot;
      p.v.copy(it.dir).multiplyScalar(0.25 + 0.28 * k + Math.random() * 0.4).addScaledVector(side, (Math.random() - 0.5) * 1.3);
      p.v.y = Math.min(2.6, 0.24 * speed * s) * (0.7 + 0.5 * Math.random());
      p.w.copy(side).multiplyScalar((Math.random() - 0.4) * 1.6).addScaledVector(it.dir, (Math.random() - 0.5) * 3.4).addScaledVector(UP, (Math.random() - 0.5) * 1.8);
      p.gone = PILLAR.lie + 0.13 * k;
    });
  }

  _tumble(it, dt) {
    it.t += dt;
    let left = 0;
    for (const p of it.pieces) {
      if (!p.obj.visible) continue;
      left++;
      const q = p.obj.position, floor = this._ground(q.x, q.z), up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.obj.quaternion).y;
      const half = Math.abs(up) * (p.h / 2) + Math.sqrt(Math.max(0, 1 - up * up)) * p.r * 0.94;    // how high its middle lies when it rests as it is turned
      p.v.y -= G * dt;
      q.addScaledVector(p.v, dt);
      const turn = p.w.length() * dt;
      if (turn > 1e-5) p.obj.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(p.w.clone().normalize(), turn));
      if (q.y < floor + half) {
        q.y = floor + half;
        if (p.v.y < -0.8) this.fx.sparks(new THREE.Vector3(q.x, floor + 0.1, q.z), this.kind.dust, 8, 0.7, { dust: true });
        p.v.y = p.v.y < -0.8 ? -0.28 * p.v.y : 0;
        p.v.x *= 0.72; p.v.z *= 0.72;
        p.w.multiplyScalar(0.70);
      }
      if (it.t > p.gone) {
        p.obj.visible = false;
        const at = q.clone();
        this.fx.debris(at, this.shard, 9, 0.62, null);
        this.fx.billow(at.setY(floor), this.kind.dust, 12, 0.9, 0.9);
      }
    }
    if (!left) it.state = 'gone';
  }

  _raise(it) {
    if (it.state === 'cracked' || it.state === 'falling' || it.state === 'down' || it.state === 'gone' || it.state === 'due') {
      if (it.mark) it.mark.life = 0;
      for (const p of it.pieces) p.obj.visible = false;
      it.stump.visible = false;
      this._show(it, true);
      this._burn(it, 'still');
      this._sign(it, this.items.indexOf(it), true);
      it.col.y1 = it.high;
      if (it.state !== 'cracked') this._dust(it, 30);
    }
    Object.assign(it, { state: 'up', strain: 0, t: 0, lean: 0, by: null, mark: null });
  }

  // a new wave: whole again (one that somebody stands in the middle of waits until they have moved)
  restore() { for (const it of this.items) if (it.state !== 'up') { if (it.mark) it.mark.life = 0; if (it.state === 'cracked') this._raise(it); else { for (const p of it.pieces) p.obj.visible = false; it.state = 'due'; } } }
  reset() { for (const it of this.items) if (it.state !== 'up') this._raise(it); }

  dispose() {
    for (const it of this.items) {
      for (const p of it.pieces) { this.scene.remove(p.obj); p.obj.traverse((m) => m.geometry?.dispose()); }   // (their material is the level's)
      this.scene.remove(it.stump);
      if (it.fire) this.flames.remove(it.fire.loose);
      it.stump.geometry.dispose();
    }
    if (this.cracks) { this.scene.remove(this.cracks); this.cracks.geometry.dispose(); this.cracks.material.map.dispose(); this.cracks.material.dispose(); this.loose.dispose(); this.cracks.dispose(); }
    this.shard.dispose();
    this.items = [];
  }
}

const near = (c, x, z) => {
  if (c.type === 'cyl') return Math.hypot(c.x - x, c.z - z) - c.r;
  const dx = x - c.x, dz = z - c.z, u = Math.abs(dx * c.c - dz * c.s), v = Math.abs(dx * c.s + dz * c.c);   // (as Level does for its boxes)
  return Math.hypot(Math.max(0, u - c.hx), Math.max(0, v - c.hz));
};

// a rough end of broken stone at height y, radius d: rings of a disc pushed up and down; wall: how far a side hangs below its rim (a stump)
function broken(out, d, y, up, tint, R, { sides, turn }, rough = 0.045, wall = 0) {
  const seg = 24, rings = 4, square = sides === 4, ph = [R() * 6, R() * 6, R() * 6], pt = [];
  for (let i = 0; i <= rings; i++) for (let k = 0; k < seg; k++) {
    const b = (k / seg) * Math.PI * 2, a = b + turn;
    const r = ((d * i) / rings) * (square ? Math.SQRT1_2 / Math.max(Math.abs(Math.cos(b + Math.PI / 4)), Math.abs(Math.sin(b + Math.PI / 4))) : 1);
    const j = Math.sin(a * 2 + ph[0]) * 0.5 + Math.sin(a * 5 + ph[1]) * 0.3 + Math.sin(a * 9 + ph[2] + i) * 0.35;
    pt.push([r * Math.sin(a), y + (wall ? rough * (0.6 + j) * (0.35 + (0.65 * i) / rings) : i === rings ? 0 : -up * rough * (0.7 + j * 0.8)), r * Math.cos(a)]);
  }
  const tris = [];
  for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) {
    const a = i * seg + k, b = i * seg + ((k + 1) % seg), c = a + seg, e = b + seg;
    tris.push(up > 0 ? [a, c, e] : [a, e, c]);
    if (i) tris.push(up > 0 ? [a, e, b] : [a, b, e]);
  }
  if (wall) {
    const n = pt.length;
    for (let k = 0; k < seg; k++) pt.push([pt[rings * seg + k][0] * 1.03, y - wall, pt[rings * seg + k][2] * 1.03]);
    for (let k = 0; k < seg; k++) { const a = rings * seg + k, b = rings * seg + ((k + 1) % seg); tris.push([a, n + k, n + ((k + 1) % seg)], [a, n + ((k + 1) % seg), b]); }
  }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (const t of tris) {                                  // flat faces: it is broken, not turned on a lathe
    A.fromArray(pt[t[0]]); B.fromArray(pt[t[1]]).sub(A); C.fromArray(pt[t[2]]).sub(A);
    const n = B.cross(C).normalize();
    for (const q of t) { out.position.push(...pt[q]); out.normal.push(n.x, n.y, n.z); out.uv.push(pt[q][0] / 1.5, pt[q][2] / 1.5); out.color.push(...tint); }
  }
}

// what is left of a polygon above (keep 1) or below (keep -1) the height h
function saw(poly, h, keep) {
  const out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], da = (a[1] - h) * keep, db = (b[1] - h) * keep;
    if (da >= 0) out.push(a);
    if (da * db < 0) out.push(a.map((v, m) => v + (b[m] - v) * (da / (da - db))));
  });
  return out;
}

function geometry(out) {
  const g = new THREE.BufferGeometry(), n = out.position.length / 3;
  for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) if (out[k].length === n * w) g.setAttribute(k, new THREE.Float32BufferAttribute(out[k], w));
  return g;
}
