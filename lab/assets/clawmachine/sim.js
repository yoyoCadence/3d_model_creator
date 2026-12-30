// The game: a claw on a cable and a heap of soft toys, position based, fixed steps of 1/240 s. Plain numbers in, plain numbers out, no three.js.
// A toy is a cloud of balls held in shape (Müller's shape matching). The claw has one freedom of its own, the angle a of its three fingers, driven
// by the force of a coil: how hard it grips is never set, it comes out of that force, the lever and what is in the way.
// Only + - * / and sqrt are used, so the same game gives the same bits in every browser.
import { D, DIRS, HOME, TOYS, POWER, slideHeight, lever, dsin, dcos } from './size.js';
export const H = 1 / 240; const G = 9810, C = D.claw, SQ = Math.sqrt, N1 = 1e6;               // 1 newton in g mm / s2
const INERTIA = 2.6e6, SPRING = 1.4 * N1, MU = { claw: 0.42, toy: 0.45, wall: 0.3, floor: 0.5 };     // fingers, sleeve and plunger together; the spring that opens them

/** Boxes the toys lie on or bump into: [x0, y0, z0, x1, y1, z1]. */
const K = D.chute, A = D.half, SOLIDS = [[K.x, -60, -A - 50, A + 50, 0, A + 50], [-A - 50, -60, -A - 50, K.x, 0, K.z], [K.x - K.t, K.bottom - 200, K.z, K.x, K.wall, A + 40], [-A - 40, K.bottom - 200, K.z - K.t, K.x, K.wall, K.z]];
const SL = SQ(1 + K.slope * K.slope), SN = [0, 1 / SL, K.slope / SL];                                        // the slide at the bottom of the chute
const slideY = slideHeight;

export function createWorld(kinds, poses = null) {
  const toys = [], X = [], V = [], P = [], R = [], W = [], ID = [];
  kinds.forEach((kind, k) => {
    const T = TOYS[kind], vol = T.s.reduce((a, s) => a + s[3] * s[3] * s[3], 0), m = T.s.map((s) => T.g * (s[3] * s[3] * s[3] / vol * 0.6 + 0.4 / T.s.length)), c = [0, 1, 2].map((q) => T.s.reduce((a, s, i) => a + s[q] * m[i], 0) / T.g);
    const t = { kind, g: T.g, i0: R.length, n: T.s.length, m, off: T.s.map((s) => [s[0] - c[0], s[1] - c[1], s[2] - c[2]]), com: c, p: poses ? poses[k].slice(0, 3) : [0, 0, 0], q: poses ? poses[k].slice(3, 7) : [0, 0, 0, 1], out: false, still: 0, rad: 0 }; toys.push(t);
    t.rad = Math.max(...t.off.map((o, i) => SQ(o[0] * o[0] + o[1] * o[1] + o[2] * o[2]) + T.s[i][3])); for (const [i, s] of T.s.entries()) { X.push(0, 0, 0); V.push(0, 0, 0); P.push(0, 0, 0); R.push(s[3]); W.push(1 / m[i]); ID.push(k); }
  });
  const w = { toys, X, V, R, ID, t: 0, claw: { T: [HOME[0], HOME[1]], L: D.rest, h: [HOME[0], D.pulley - D.rest - C.head, HOME[1]], ph: [0, 0, 0], v: [0, 0, 0], a: 0, pa: 0, w: 0, slack: 0, load: 0, touch: 0 }, coil: 0, grip: 0 };
  const rot = (q, v, o) => { const [x, y, z, s] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); o[0] = v[0] + s * a + y * c - z * b; o[1] = v[1] + s * b + z * a - x * c; o[2] = v[2] + s * c + x * b - y * a; return o; }, tmp = [0, 0, 0];
  w.place = (t) => { for (let i = 0; i < t.n; i++) { rot(t.q, t.off[i], tmp); const j = (t.i0 + i) * 3; for (let k = 0; k < 3; k++) { X[j + k] = t.p[k] + tmp[k]; V[j + k] = 0; } } }; toys.forEach(w.place);
  /** Takes a toy out of the game, and puts it anywhere else. */
  w.drop = (k, p, q = [0, 0, 0, 1]) => { const t = toys[k]; t.out = false; t.p = p.slice(); t.q = q.slice(); w.place(t); };

  const slip = (i, nx, ny, nz, lam, wi, sx, sy, sz, mu) => { let a = X[i] - P[i] - sx, b = X[i + 1] - P[i + 1] - sy, c = X[i + 2] - P[i + 2] - sz; const n = a * nx + b * ny + c * nz; a -= n * nx; b -= n * ny; c -= n * nz; const l = SQ(a * a + b * b + c * c); if (l < 1e-9) return 0; const k = Math.min(1, mu * lam * wi / l); X[i] -= a * k; X[i + 1] -= b * k; X[i + 2] -= c * k; return k; };
  function wall(i, nx, ny, nz, depth, mu) { X[i] += nx * depth; X[i + 1] += ny * depth; X[i + 2] += nz * depth; slip(i, nx, ny, nz, depth, 1, 0, 0, 0, mu); }
  function solids(b) {
    const i = b * 3, r = R[b]; if (X[i] > A - r) wall(i, -1, 0, 0, X[i] - A + r, MU.wall); else if (X[i] < r - A) wall(i, 1, 0, 0, r - A - X[i], MU.wall); if (X[i + 2] > A - r) wall(i, 0, 0, -1, X[i + 2] - A + r, MU.wall); else if (X[i + 2] < r - A) wall(i, 0, 0, 1, r - A - X[i + 2], MU.wall);
    if (X[i + 1] < K.wall + r) for (const s of SOLIDS) { const x = X[i], y = X[i + 1], z = X[i + 2], cx = x < s[0] ? s[0] : x > s[3] ? s[3] : x, cy = y < s[1] ? s[1] : y > s[4] ? s[4] : y, cz = z < s[2] ? s[2] : z > s[5] ? s[5] : z, dx = x - cx, dy = y - cy, dz = z - cz, q = dx * dx + dy * dy + dz * dz; if (q >= r * r) continue; if (q > 1e-9) { const l = SQ(q); wall(i, dx / l, dy / l, dz / l, r - l, dy > 0.7 * l ? MU.floor : MU.wall); } else if (s[1] === -60) wall(i, 0, 1, 0, s[4] + r - y, MU.floor); }
    if (X[i + 1] < K.bottom + 330) { const d = (X[i + 1] - slideY(X[i + 2])) * SN[1] - r; if (d < 0) wall(i, SN[0], SN[1], SN[2], -d, 0.18); }
  }
  // the outline of a finger as three bars, for the angle a: filled anew in every pass
  const bars = [[0, 0], [0, 0], [0, 0], [0, 0]], shape = (a) => { const s = dsin(a), c = dcos(a), put = (o, r, y) => { o[0] = C.pivot + r * c - y * s; o[1] = r * s + y * c; }; put(bars[0], 0, 0); put(bars[1], C.knee[0], C.knee[1]); put(bars[2], C.tip[0], C.tip[1]); put(bars[3], C.lip[0], C.lip[1]); };
  function claw(b) {
    const c = w.claw, i = b * 3, r = R[b]; let x = X[i] - c.h[0], y = X[i + 1] - c.h[1], z = X[i + 2] - c.h[2]; if (x * x + z * z > 240 * 240 || y < -190 - r || y > C.head + r) return;
    if (y > -4) { const l = SQ(x * x + z * z), d = l - 46 - r; if (y > 0 && y < C.head && d < 0 && l > 1e-6) { X[i] -= x / l * d; X[i + 2] -= z / l * d; c.touch++; return; } }
    { const cy = y < 4 ? 4 : y > C.head ? C.head : y, q = SQ(x * x + z * z), k = q > 40 ? 40 / q : 1, dx = x - x * k, dz = z - z * k, dy = y - cy, l = SQ(dx * dx + dy * dy + dz * dz); if (l < r && l > 1e-6) { const wh = 1 / C.mass, lam = (r - l) / (W[b] + wh); X[i] += dx / l * lam * W[b]; X[i + 1] += dy / l * lam * W[b]; X[i + 2] += dz / l * lam * W[b]; c.h[1] -= dy / l * lam * wh; c.touch++; } }
    for (let f = 0; f < 3; f++) { const u = DIRS[f]; for (let k = 0; k < 3; k++) {
      x = X[i] - c.h[0]; y = X[i + 1] - c.h[1]; z = X[i + 2] - c.h[2]; const a = x * u[0] + z * u[1], s = -x * u[1] + z * u[0]; if (a < -40 - r) break; const p = bars[k], e = bars[k + 1], ex = e[0] - p[0], ey = e[1] - p[1]; let t = ((a - p[0]) * ex + (y - p[1]) * ey) / (ex * ex + ey * ey); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const pr = p[0] + ex * t, py = p[1] + ey * t, wd = k === 2 ? C.narrow : C.width, ps = s < -wd ? -wd : s > wd ? wd : s, dr = a - pr, dy = y - py, ds = s - ps, q = dr * dr + dy * dy + ds * ds, m = r + C.thick; if (q >= m * m || q < 1e-9) continue; const l = SQ(q), nr = dr / l, ny = dy / l, ns = ds / l;
      const gr = -py, gy = pr - C.pivot, g = nr * gr + ny * gy, wh = 1 / C.mass, wa = g * g / INERTIA, lam = (m - l) / (W[b] + wh + wa), nx = nr * u[0] - ns * u[1], nz = nr * u[1] + ns * u[0]; X[i] += nx * lam * W[b]; X[i + 1] += ny * lam * W[b]; X[i + 2] += nz * lam * W[b]; c.h[0] -= nx * lam * wh; c.h[1] -= ny * lam * wh; c.h[2] -= nz * lam * wh; c.a -= g * lam / INERTIA; c.touch++; w.grip += lam;
      const da = c.a - c.pa, sr = gr * da, sx = c.h[0] - c.ph[0] + sr * u[0], sy = c.h[1] - c.ph[1] + gy * da, sz = c.h[2] - c.ph[2] + sr * u[1], bx = X[i], by = X[i + 1], bz = X[i + 2]; if (slip(i, nx, ny, nz, lam, W[b] + wh, sx, sy, sz, MU.claw)) { const k2 = wh / (W[b] + wh); c.h[0] += (bx - X[i]) * k2; c.h[1] += (by - X[i + 1]) * k2; c.h[2] += (bz - X[i + 2]) * k2; }
    } }
  }
  function hold(t) { // shape matching: where the toy is as a stiff body, and its balls back to their places
    let cx = 0, cy = 0, cz = 0; for (let i = 0; i < t.n; i++) { const j = (t.i0 + i) * 3, m = t.m[i]; cx += X[j] * m; cy += X[j + 1] * m; cz += X[j + 2] * m; } cx /= t.g; cy /= t.g; cz /= t.g;
    let a0 = 0, a1 = 0, a2 = 0, b0 = 0, b1 = 0, b2 = 0, c0 = 0, c1 = 0, c2 = 0; for (let i = 0; i < t.n; i++) { const j = (t.i0 + i) * 3, m = t.m[i], x = (X[j] - cx) * m, y = (X[j + 1] - cy) * m, z = (X[j + 2] - cz) * m, o = t.off[i]; a0 += x * o[0]; a1 += y * o[0]; a2 += z * o[0]; b0 += x * o[1]; b1 += y * o[1]; b2 += z * o[1]; c0 += x * o[2]; c1 += y * o[2]; c2 += z * o[2]; }
    const q = t.q; for (let it = 0; it < 3; it++) { const [x, y, z, s] = q, r0 = 1 - 2 * (y * y + z * z), r1 = 2 * (x * y + s * z), r2 = 2 * (x * z - s * y), s0 = 2 * (x * y - s * z), s1 = 1 - 2 * (x * x + z * z), s2 = 2 * (y * z + s * x), u0 = 2 * (x * z + s * y), u1 = 2 * (y * z - s * x), u2 = 1 - 2 * (x * x + y * y);
      const wx = r1 * a2 - r2 * a1 + s1 * b2 - s2 * b1 + u1 * c2 - u2 * c1, wy = r2 * a0 - r0 * a2 + s2 * b0 - s0 * b2 + u2 * c0 - u0 * c2, wz = r0 * a1 - r1 * a0 + s0 * b1 - s1 * b0 + u0 * c1 - u1 * c0, d = r0 * a0 + r1 * a1 + r2 * a2 + s0 * b0 + s1 * b1 + s2 * b2 + u0 * c0 + u1 * c1 + u2 * c2, k = 0.5 / ((d < 0 ? -d : d) + 1e-6), ox = wx * k, oy = wy * k, oz = wz * k;
      if (ox * ox + oy * oy + oz * oz < 1e-16) break; q[0] = x + ox * s + oy * z - oz * y; q[1] = y + oy * s + oz * x - ox * z; q[2] = z + oz * s + ox * y - oy * x; q[3] = s - ox * x - oy * y - oz * z; const l = SQ(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]); q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l; }
    t.p[0] = cx; t.p[1] = cy; t.p[2] = cz; for (let i = 0; i < t.n; i++) { rot(q, t.off[i], tmp); const j = (t.i0 + i) * 3; X[j] = cx + tmp[0]; X[j + 1] = cy + tmp[1]; X[j + 2] = cz + tmp[2]; }
  }
  let pairs = [], age = 0; const near = () => { pairs = []; for (let i = 0; i < toys.length; i++) for (let j = i + 1; j < toys.length; j++) { const a = toys[i], b = toys[j]; if (a.out || b.out) continue; const x = a.p[0] - b.p[0], y = a.p[1] - b.p[1], z = a.p[2] - b.p[2], r = a.rad + b.rad + 25; if (x * x + y * y + z * z < r * r) pairs.push(a, b); } };
  /** One step. coil: force of the coil in newtons (0: the spring opens the claw). The trolley (claw.T) and the length of the cable (claw.L) are moved by the caller. */
  w.step = (coil = w.coil) => {
    const c = w.claw; w.coil = coil; w.grip = 0; c.touch = 0; if (age-- <= 0) { near(); age = 6; } for (let i = 0; i < 3; i++) c.ph[i] = c.h[i]; c.pa = c.a;
    for (const t of toys) if (!t.out) for (let j = t.i0 * 3; j < (t.i0 + t.n) * 3; j += 3) { V[j + 1] -= G * H; for (let k = 0; k < 3; k++) { P[j + k] = X[j + k]; X[j + k] += V[j + k] * H; } }
    c.v[1] -= G * H; for (let i = 0; i < 3; i++) c.h[i] += c.v[i] * H; const tq = lever(c.a) * (coil ? coil * N1 : -SPRING); c.w -= tq / INERTIA * H; const wm = 5; c.w = c.w > wm ? wm : c.w < -wm ? -wm : c.w; c.a += c.w * H;
    for (let it = 0; it < 2; it++) {
      for (let k = 0; k < pairs.length; k += 2) { const a = pairs[k], b = pairs[k + 1]; for (let i = a.i0; i < a.i0 + a.n; i++) for (let j = b.i0; j < b.i0 + b.n; j++) { const p = i * 3, q = j * 3, x = X[p] - X[q], y = X[p + 1] - X[q + 1], z = X[p + 2] - X[q + 2], r = R[i] + R[j], d = x * x + y * y + z * z; if (d >= r * r || d < 1e-9) continue; const l = SQ(d), W2 = W[i] + W[j], lam = (r - l) / W2, nx = x / l, ny = y / l, nz = z / l; X[p] += nx * lam * W[i]; X[p + 1] += ny * lam * W[i]; X[p + 2] += nz * lam * W[i]; X[q] -= nx * lam * W[j]; X[q + 1] -= ny * lam * W[j]; X[q + 2] -= nz * lam * W[j];
        let ax = X[p] - P[p] - X[q] + P[q], ay = X[p + 1] - P[p + 1] - X[q + 1] + P[q + 1], az = X[p + 2] - P[p + 2] - X[q + 2] + P[q + 2]; const n = ax * nx + ay * ny + az * nz; ax -= n * nx; ay -= n * ny; az -= n * nz; const s = SQ(ax * ax + ay * ay + az * az); if (s > 1e-9) { const f = Math.min(1, MU.toy * lam * W2 / s) / W2; X[p] -= ax * f * W[i]; X[p + 1] -= ay * f * W[i]; X[p + 2] -= az * f * W[i]; X[q] += ax * f * W[j]; X[q + 1] += ay * f * W[j]; X[q + 2] += az * f * W[j]; } } }
      shape(c.a); for (const t of toys) if (!t.out) { const x = t.p[0] - c.h[0], z = t.p[2] - c.h[2], y = t.p[1] - c.h[1], near = x * x + z * z < (t.rad + 140) * (t.rad + 140) && y > -190 - t.rad && y < C.head + t.rad; for (let b = t.i0; b < t.i0 + t.n; b++) { if (near) claw(b); solids(b); } }
      if (c.a < 0) c.a = 0; if (c.a > C.open) c.a = C.open; const x = c.h[0] - c.T[0], y = c.h[1] + C.head - D.pulley, z = c.h[2] - c.T[1], l = SQ(x * x + y * y + z * z); c.slack = c.L - l; if (l > c.L) { const k = c.L / l; c.h[0] = c.T[0] + x * k; c.h[1] = D.pulley - C.head + y * k; c.h[2] = c.T[1] + z * k; } { const lo = -C.lip[1] + 8; if (c.h[1] < lo) c.h[1] = lo; }
      for (const t of toys) if (!t.out) hold(t);
    }
    for (const t of toys) if (!t.out) { let s = 0; for (let j = t.i0 * 3; j < (t.i0 + t.n) * 3; j++) { V[j] = (X[j] - P[j]) / H * 0.9985; s += V[j] * V[j]; } if (s / t.n < 300) for (let j = t.i0 * 3; j < (t.i0 + t.n) * 3; j++) V[j] *= 0.5; }
    for (let i = 0; i < 3; i++) c.v[i] = (c.h[i] - c.ph[i]) / H; c.v[0] *= 0.996; c.v[2] *= 0.996; c.w = (c.a - c.pa) / H; w.t += H;
  };
  return w;
}

/** The machine's own rules: what the motors do after the coin, move by move. */
export function createGame(world, { power = 1 } = {}) {
  const c = world.claw, g = { world, mode: 'idle', t: 0, power, time: 0, won: null, tries: 0, wins: 0, grabbed: 0, note: '' }, V = { side: 190, down: 330, up: 230 };
  const go = (m) => { g.mode = m; g.t = 0; }, to = (k, x, s = V.side) => { const d = x - c.T[k], q = s * H; c.T[k] = d > q ? c.T[k] + q : d < -q ? c.T[k] - q : x; return c.T[k] === x; };
  g.coin = () => { if (g.mode !== 'idle') return false; g.time = 20; g.won = null; g.tries++; go('move'); return true; };
  g.grab = () => { if (g.mode === 'move') go('open'); };
  /** One step. dx, dz: -1, 0, 1, where the stick points. */
  g.step = (dx = 0, dz = 0) => {
    const p = POWER[g.power]; g.t += H; let coil = 6;                       // closed at rest, only just
    if (g.mode === 'move') { g.time -= H; for (const [k, v] of [[0, dx], [1, dz]]) if (v) to(k, v * D.travel); if (g.time <= 0) go('open'); }
    if (g.mode === 'open') { coil = 0; if (g.t > 0.35) go('down'); }
    else if (g.mode === 'down') { coil = 0; c.L += V.down * H; if (c.slack > 10 || c.h[1] < -C.lip[1] + 9) go('dig'); }
    else if (g.mode === 'dig') { coil = 0; if (g.t > 0.12) go('close'); }
    else if (g.mode === 'close') { coil = p.grab; if (g.t > 0.7) go('up'); }
    else if (g.mode === 'up') { coil = g.t < 0.35 ? p.grab : p.hold; c.L -= V.up * H; if (c.L <= D.rest) { c.L = D.rest; go('top'); } }
    else if (g.mode === 'top') { coil = p.hold; if (g.t > 0.4) go('back'); }
    else if (g.mode === 'back') { coil = p.hold; const a = to(1, HOME[1]), b = to(0, HOME[0]); if (a && b && g.t > 0.5) go('over'); }
    else if (g.mode === 'over') { coil = p.hold; if (g.t > 0.7) go('let'); }
    else if (g.mode === 'let') { coil = 0; if (g.t > 1.6) go('end'); }
    else if (g.mode === 'end') { if (g.t > 0.6) { for (const [k, t] of world.toys.entries()) if (!t.out && t.p[1] < -80) { g.won = k; } if (g.won !== null) g.wins++; go('idle'); } }
    if (g.mode === 'idle') { to(0, HOME[0]); to(1, HOME[1]); } world.step(coil); g.held = null; if (['up', 'top', 'back', 'over'].includes(g.mode)) for (const [k, t] of world.toys.entries()) if (!t.out) { const x = t.p[0] - c.h[0], y = t.p[1] - c.h[1], z = t.p[2] - c.h[2]; if (y > -230 && y < 0 && x * x + z * z < 1e4 && t.p[1] - t.rad > -40) g.held = k; }
  };
  return g;
}

/** Fills the machine: the toys are put in more or less upright, layer by layer, and come to rest. heap.js keeps the result, so that nobody has to wait for it. */
export function rain(kinds, seed = 25405) {
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 - 0.5; }, w = createWorld(kinds), at = [[150, 180], [180, -60], [30, -210], [-200, -200], [-220, 0]];
  kinds.forEach((_, i) => { const q = [rnd() * 0.7 - 0.25, rnd() * 0.9, rnd() * 0.7, 1], l = SQ(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]), c = at[i % 5]; w.drop(i, [c[0] + rnd() * 40, 150 + Math.floor(i / 5) * 270, c[1] + rnd() * 40], q.map((x) => x / l)); });
  for (let i = 0; i < 240 * 16; i++) w.step(6); return w.toys.map((t) => [...t.p.map((x) => Math.round(x * 100) / 100), ...t.q.map((x) => Math.round(x * 1e5) / 1e5)]);
}
/** Plays one round by itself: steers over (x, z) and grabs. Returns how it ended. */
export function autoplay(g, [x, z], each = null, wait = 0) { g.coin(); let n = 0; while (g.mode !== 'idle' && n++ < 240 * 40) { if (g.mode === 'move') { const a = x - g.world.claw.T[0], b = z - g.world.claw.T[1], u = (v) => (v > 1 ? 1 : v < -1 ? -1 : 0); g.step(u(a), u(b)); if (!u(a) && !u(b) && n > wait) g.grab(); } else g.step(); each?.(n); } return g.won; }
