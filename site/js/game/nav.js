// Finding a way round lava (only levels that have some get a Nav). The brains (ai.js) head straight for the hero;
// guard() turns that into a walk over the bridges, and keeps any other step - strafing, backing off, a dodge -
// out of the lava. A half-metre grid holds what can be walked on; every 0.3 s the walking distance to the hero
// is flooded out from where they stand.
const CELL = 0.5, STEP = 0.4, EVERY = 0.3;

export class Nav {
  constructor(level) {
    this.level = level;
    this.R = level.boundsR;
    const n = (this.n = Math.ceil((2 * this.R) / CELL) + 1), size = n * n;
    this.h = new Float32Array(size);
    this.cost = new Float32Array(size);        // metres per metre walked: dearer near the lava; 0 = not walkable
    this.dist = new Float64Array(size).fill(Infinity);   // not 32-bit: compared with the queue's own numbers
    this.lava = [];                            // [x, z] of lava cells (bubbles and sparks: main.js)
    this.t = 0;
    this.solids = level.colliders.filter((c) => !c.prop);
    const wet = new Uint8Array(size);
    for (let k = 0; k < size; k++) {
      const [x, z] = this.at(k);
      this.h[k] = level.groundAt(x, z, 50, 0, 0);
      if (Math.hypot(x, z) > this.R - 0.4) continue;
      if (level.isLava(x, z)) { wet[k] = 1; this.lava.push([x, z]); continue; }
      this.cost[k] = this.walled(x, z, this.h[k], 0.3) ? 0 : 1;
    }
    for (let k = 0; k < size; k++) {
      if (!this.cost[k]) continue;
      const i = k % n, j = (k / n) | 0;
      let d = 9;
      for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) {
        const u = i + a, v = j + b;
        if (u >= 0 && v >= 0 && u < n && v < n && wet[v * n + u]) d = Math.min(d, Math.hypot(a, b) * CELL);
      }
      if (d < 1.6) this.cost[k] = 1 + 2.5 * (1 - d / 1.6);
    }
  }

  at(k) { return [(k % this.n) * CELL - this.R, ((k / this.n) | 0) * CELL - this.R]; }

  cell(x, z) {
    const i = Math.round((x + this.R) / CELL), j = Math.round((z + this.R) / CELL);
    return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i;
  }

  // the walkable cell nearest (x, z), within 1.6 m, with no wall or kerb between
  near(x, z) {
    const c = this.cell(x, z);
    if (c >= 0 && this.cost[c]) return c;
    const all = [];
    for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) {
      const k = this.cell(x + a * CELL, z + b * CELL);
      if (k < 0 || !this.cost[k]) continue;
      const [kx, kz] = this.at(k), d = Math.hypot(kx - x, kz - z);
      if (d < 1.6) all.push([d, k, kx, kz]);
    }
    all.sort((p, q) => p[0] - q[0]);
    const free = all.find(([d, k, kx, kz]) => {
      for (let s = 0.1; s < d; s += 0.1) if (this.walled(x + ((kx - x) * s) / d, z + ((kz - z) * s) / d, this.h[k])) return false;
      return true;
    });
    return (free || all[0] || [0, -1])[1];
  }

  // is (x, z) inside something solid, for someone standing at height g?
  walled(x, z, g, margin = 0) {  // (colliders cannot be stepped onto however low: the bridges' kerbs are walls)
    return this.solids.some((s) => s.y1 > g + 0.05 && s.y0 < g + 1.2 && this.level.constructor.inside(s, x, z, margin));
  }

  // refresh the distances to the hero (kept as they are while the hero is somewhere unreachable)
  update(dt, hero) {
    if ((this.t -= dt) > 0) return;
    this.t = EVERY;
    const from = this.near(hero.x, hero.z);
    if (from < 0) return;
    const { n, h, cost, dist } = this;
    dist.fill(Infinity);
    dist[from] = 0;
    const heap = [[0, from]];
    const push = (e) => {
      let i = heap.push(e) - 1;
      while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; }
      heap[i] = e;
    };
    const pop = () => {
      const top = heap[0], e = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[c][0] >= e[0]) break;
          heap[i] = heap[c]; i = c;
        }
        heap[i] = e;
      }
      return top;
    };
    while (heap.length) {
      const [d, k] = pop();
      if (d > dist[k]) continue;
      const i = k % n, j = (k / n) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!a && !b) continue;
        const u = i + a, v = j + b;
        if (u < 0 || v < 0 || u >= n || v >= n) continue;
        const q = v * n + u;
        if (!cost[q] || h[k] - h[q] > STEP) continue;       // walked from q to k: no climbing more than a step
        if (a && b && (!cost[j * n + u] || !cost[v * n + i])) continue;  // no cutting corners
        const e = d + CELL * (a && b ? 1.414 : 1) * (cost[k] + cost[q]) * 0.5;
        if (e < dist[q]) { dist[q] = e; push([e, q]); }
      }
    }
  }

  // no lava on the straight line from (x, z), `len` metres along the unit vector (dx, dz)
  dry(x, z, dx, dz, len) {
    for (let s = 0.3; s < len + 0.29; s += 0.3) {
      const t = Math.min(s, len);
      if (this.level.isLava(x + dx * t, z + dz * t)) return false;
    }
    return true;
  }

  // dry, and nothing in the way either (the first half metre may touch a wall: that is where they are)
  open(x, z, dx, dz, len) {
    for (let s = 0.5; s < len; s += 0.25) {
      const c = this.cell(x + dx * s, z + dz * s);
      if (c < 0 || !this.cost[c]) return false;
    }
    return this.dry(x, z, dx, dz, len);
  }

  // a direction along the shortest walk to the hero, or null (standing nowhere sensible, or no way there)
  route(x, z) {
    const n = this.n;
    let k = this.near(x, z);
    if (k < 0 || this.dist[k] === Infinity) return null;
    let aim = this.at(k);
    for (let s = 0; s < 6; s++) {              // look a few cells ahead for a smoother line
      let best = k;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const u = (k % n) + a, v = ((k / n) | 0) + b, q = v * n + u;
        if (u < 0 || v < 0 || u >= n || v >= n || !this.cost[q] || this.h[q] - this.h[k] > STEP) continue;
        if (this.dist[q] < this.dist[best]) best = q;
      }
      if (best === k) break;
      k = best;
      const [ax, az] = this.at(k), d = Math.hypot(ax - x, az - z);
      if (d > 1e-3 && s > 0 && !this.open(x, z, (ax - x) / d, (az - z) / d, d)) break;
      aim = [ax, az];
    }
    const d = Math.hypot(aim[0] - x, aim[1] - z);
    return d > 0.05 ? [(aim[0] - x) / d, (aim[1] - z) / d] : null;
  }

  // can `me` head that way? The way is dry, and so is where a wall or a kerb would shove them on the first step
  safe(me, dx, dz, len) {
    const { x, y, z } = me.pos;
    if (!this.dry(x, z, dx, dz, len)) return false;
    const at = { x: x + dx * 0.3, y, z: z + dz * 0.3 };
    this.level.pushOut(at, me.a.radius, me.a.height * 0.9, 0.36);
    const mx = at.x - x, mz = at.z - z, m = Math.hypot(mx, mz);
    return m < 0.02 || this.dry(x, z, mx / m, mz / m, m + 0.15);
  }

  // an opponent's input for this frame, kept off the lava (their camera yaw is 0: x = +x, y = -z)
  guard(me, inp, hero) {
    const l = Math.hypot(inp.x, inp.y);
    if (!me.grounded || (l < 0.05 && !inp.dodge)) return inp;
    const { x, z } = me.pos, hx = hero.x - x, hz = hero.z - z, hd = Math.max(1e-3, Math.hypot(hx, hz));
    let mx = inp.x / Math.max(l, 1e-3), mz = -inp.y / Math.max(l, 1e-3), len = inp.dodge ? 2.9 : 0.55 + me.a.radius * 0.6, k = l;
    // lava between, or a rail or a wall: by the shortest way round
    if (!inp.dodge && l > 0.4 && (mx * hx + mz * hz) / hd > 0.6 && (!this.dry(x, z, hx / hd, hz / hd, hd) || (hd > 1.8 && !this.open(x, z, hx / hd, hz / hd, hd - 0.8)))) {
      const r = this.route(x, z);
      if (r) { [mx, mz] = r; k = Math.max(l, 0.9); len = 0.5; }
    }
    if (this.safe(me, mx, mz, len)) return Object.assign(inp, { x: mx * k, y: -mz * k });
    for (const a of [0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6]) {
      const c = Math.cos(a), s = Math.sin(a), ax = mx * c - mz * s, az = mx * s + mz * c;
      if (this.safe(me, ax, az, len)) return Object.assign(inp, { x: ax * k, y: -az * k, jump: false });
    }
    return Object.assign(inp, { x: 0, y: 0, dodge: false, jump: false });
  }
}
