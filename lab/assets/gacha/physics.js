// The heap of capsules and the way out, simulated once with a fixed step and a seeded rng. The model only reads the tables.
// Heap: spheres, position based (contacts first, then friction on the velocities). Way out: one sphere, a chute, a hinged flap, a tray.
import { rng, clamp, lerp } from '../../kit/geo.js';

const G = 9810, FPS = 30, H = 1 / 420;                     // mm and seconds; the heap is stored at 30 frames a second
export const TURN = 2.5, HEAP = 3.9;                       // seconds: one turn of the knob, and turn + settling as stored

/** Share of the turn (0..1) after t seconds. Two strokes of the wrist, with a short pause where the hand takes a new grip. */
export function turnAt(t) {
  const u = clamp(t / TURN), s = (x) => x * x * (3 - 2 * x);
  return u < 0.46 ? 0.5 * s(u / 0.46) : u < 0.54 ? 0.5 : 0.5 + 0.5 * s((u - 0.54) / 0.46);
}
/** The time at which the turn has reached a share: for the clicks of the ratchet. */
export function whenAt(share) { let a = 0, b = TURN; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (turnAt(m) < share) a = m; else b = m; } return (a + b) / 2; }

const spin = (q, wx, wy, wz, h) => { // quaternion + half omega x quaternion
  const [x, y, z, w] = q, k = h / 2; q[0] += k * (wx * w + wy * z - wz * y); q[1] += k * (wy * w + wz * x - wx * z); q[2] += k * (wz * w + wx * y - wy * x); q[3] += k * (-wx * x - wy * y - wz * z);
  const l = Math.hypot(...q); for (let i = 0; i < 4; i++) q[i] /= l;
};

/** Distance from the wheel's axis to the wall of the bin (a rectangle with rounded corners) in the direction (dx, dz). */
export function reach(D, dx, dz) {
  const P = D.hopper, l = Math.hypot(dx, dz), ux = Math.abs(dx) / l, uz = dz / l, zw = (uz > 0 ? P.z1 : P.z0) - D.wheel.z, far = Math.min(ux > 1e-9 ? P.x / ux : 1e9, Math.abs(uz) > 1e-9 ? zw / uz : 1e9), cx = P.x - P.r, cz = zw - Math.sign(uz) * P.r;
  if (ux * far <= cx || Math.abs(uz) * far <= Math.abs(cz)) return far; const b = ux * cx + uz * cz; return b + Math.sqrt(Math.max(0, b * b - cx * cx - cz * cz + P.r * P.r));
}
/** Height of the funnel: round at the wheel, level along the wall, so its slope is different in every direction. */
export const funnelY = (D, dx, dz) => D.wheel.y1 + (D.hopper.edge - D.wheel.y1) * (Math.hypot(dx, dz) - 92) / (reach(D, dx, dz) - 92);

export function simulate(D, { runs = 6, seed = 5 } = {}) {
  const N = D.capsule.count, R = D.capsule.r, W = D.wheel, P = D.hopper, rand = rng(seed);
  const hole = [0, W.z - W.at], step = Math.PI * 2 / W.pockets, X = new Float64Array(N * 3), V = new Float64Array(N * 3), O = new Float64Array(N * 3), Q = Array.from({ length: N }, () => [0, 0, 0, 1]), prev = new Float64Array(N * 3), live = new Uint8Array(N).fill(1);
  const pocket = (k, turn) => { const a = Math.PI + step * k + turn; return [Math.sin(a) * W.at, W.z + Math.cos(a) * W.at]; };

  // four full pockets (the one over the outlet has been emptied by the last customer), the rest rains in from above
  for (let k = 1; k < W.pockets; k++) { const [x, z] = pocket(k, 0); X.set([x, D.deck.y1 + R, z], (k - 1) * 3); }
  for (let i = W.pockets - 1; i < N; i++) { const j = i - W.pockets + 1, c = j % 16; X.set([-78 + (c % 4) * 52 + rand.range(-5, 5), 345 + Math.floor(j / 16) * 54 + rand.range(0, 8), -98 + Math.floor(c / 4) * 52 + rand.range(-5, 5)], i * 3); }

  let turn = 0, omega = 0, pairs = [], age = 0; const cont = []; // cont: i, j (-1 = fixed), normal, normal impulse, velocity of the fixed surface
  const push = (i, nx, ny, nz, depth, vx = 0, vz = 0) => { X[i * 3] += nx * depth; X[i * 3 + 1] += ny * depth; X[i * 3 + 2] += nz * depth; cont.push(i, -1, nx, ny, nz, depth / H, vx, vz); };
  function solids(i) {
    const k = i * 3; let x = X[k], y = X[k + 1], z = X[k + 2];
    if (x > P.x - R) push(i, -1, 0, 0, x - P.x + R); else if (x < R - P.x) push(i, 1, 0, 0, R - P.x - x);
    if (z > P.z1 - R) push(i, 0, 0, -1, z - P.z1 + R); else if (z < P.z0 + R) push(i, 0, 0, 1, P.z0 + R - z);
    const dx = X[k], dz = X[k + 2] - W.z, rho = Math.hypot(dx, dz) || 1e-6; y = X[k + 1];
    if (rho > 92 - R && y < P.edge + R + 4) { // funnel: slope and direction from the height of the surface under the point of contact
      const q = Math.max(rho, 94) / rho, gx = dx * q, gz = dz * q, h0 = funnelY(D, gx, gz), sx = (funnelY(D, gx + 0.5, gz) - h0) * 2, sz = (funnelY(D, gx, gz + 0.5) - h0) * 2, l = Math.hypot(1, sx, sz), d = (y - h0 + (gx - dx) * sx + (gz - dz) * sz) / l;
      if (d < R && d > -R && rho + d * Math.hypot(sx, sz) / l > 92) push(i, -sx / l, 1 / l, -sz / l, R - d);
    }
    // the wheel: a disc with five holes
    if (rho < 92 + R && y < W.y1 + R) {
      let best = 1e9, cx = 0, cz = 0; for (let q = 0; q < W.pockets; q++) { const [a, b] = pocket(q, turn), l = Math.hypot(X[k] - a, X[k + 2] - b); if (l < best) { best = l; cx = a; cz = b; } }
      const vx = omega * dz, vz = -omega * dx, ux = (cx - X[k]) / (best || 1), uz = (cz - X[k + 2]) / (best || 1), M = W.hole + W.chamfer;
      if (best >= M) { if (y > W.y0 + 17) push(i, 0, 1, 0, W.y1 + R - y, vx, vz); }
      else for (const [r0, y0, r1, y1] of [[M, W.y1, W.hole, W.y1 - 7], [W.hole, W.y1 - 7, W.hole, W.y0]]) { // chamfer, then the straight wall of the pocket
        const s = clamp(((best - r0) * (r1 - r0) + (y - y0) * (y1 - y0)) / ((r1 - r0) ** 2 + (y1 - y0) ** 2)), er = r0 + (r1 - r0) * s - best, ey = y - y0 - (y1 - y0) * s, l = Math.hypot(er, ey); if (l < R && l > 1e-6) push(i, ux * er / l, ey / l, uz * er / l, R - l, vx, vz);
      }
    }
    y = X[k + 1]; // the plate under the wheel, with the outlet
    if (y < D.deck.y1 + R) { const hx = X[k] - hole[0], hz = X[k + 2] - hole[1], l = Math.hypot(hx, hz), s = D.deck.hole - l; if (s <= 0) push(i, 0, 1, 0, D.deck.y1 + R - y); else if (y > D.deck.y1) { const m = Math.hypot(s, y - D.deck.y1); if (m < R) push(i, -hx / (l || 1) * s / m, (y - D.deck.y1) / m, -hz / (l || 1) * s / m, R - m); } else if (s < R) push(i, -hx / (l || 1), 0, -hz / (l || 1), R - s); }
    { const t = clamp((y - 268) / 28), r = lerp(21, 10, t) + R, cy = 268 + 28 * t, l = Math.hypot(rho, y - cy); if (l < r) push(i, dx / l, (y - cy) / l, dz / l, r - l, omega * dz * 0.5, -omega * dx * 0.5); } // agitator cone
    if (y > 286) { // tunnel over the outlet: a piece of a ring, 80 degrees long
      let a = Math.atan2(X[k], X[k + 2] - W.z); if (a < 0) a += Math.PI * 2; a = clamp(a, Math.PI - 0.7, Math.PI + 0.7); const tx = Math.sin(a) * W.at, tz = W.z + Math.cos(a) * W.at, ex = X[k] - tx, ey = y - 265, ez = X[k + 2] - tz, l = Math.hypot(ex, ey, ez); if (l < 30.5 + R) push(i, ex / l, ey / l, ez / l, 30.5 + R - l);
    }
  }
  function advance() {
    cont.length = 0; if (age-- <= 0) { age = 7; pairs = []; for (let i = 0; i < N; i++) if (live[i]) for (let j = i + 1; j < N; j++) if (live[j]) { const a = X[i * 3] - X[j * 3], b = X[i * 3 + 1] - X[j * 3 + 1], c = X[i * 3 + 2] - X[j * 3 + 2]; if (a * a + b * b + c * c < (2 * R + 14) ** 2) pairs.push(i, j); } }
    for (let i = 0; i < N; i++) if (live[i]) { const k = i * 3; V[k + 1] -= G * H; for (let q = 0; q < 3; q++) { prev[k + q] = X[k + q]; X[k + q] += V[k + q] * H; } }
    for (let p = 0; p < pairs.length; p += 2) { const i = pairs[p] * 3, j = pairs[p + 1] * 3, a = X[i] - X[j], b = X[i + 1] - X[j + 1], c = X[i + 2] - X[j + 2], l = Math.hypot(a, b, c); if (l < 2 * R && l > 1e-6) { const s = (2 * R - l) / 2 / l; X[i] += a * s; X[i + 1] += b * s; X[i + 2] += c * s; X[j] -= a * s; X[j + 1] -= b * s; X[j + 2] -= c * s; cont.push(pairs[p], pairs[p + 1], a / l, b / l, c / l, s * l / H, 0, 0); } }
    for (let i = 0; i < N; i++) if (live[i]) solids(i);
    for (let i = 0; i < N; i++) if (live[i]) for (let k = i * 3; k < i * 3 + 3; k++) V[k] = (X[k] - prev[k]) / H;
    for (let c = 0; c < cont.length; c += 8) { // friction turns the capsules and holds the heap together
      const i = cont[c] * 3, j = cont[c + 1] * 3, nx = cont[c + 2], ny = cont[c + 3], nz = cont[c + 4], fixed = j < 0;
      // speed of the surface at the contact, v + w x (-R n)
      let ax = V[i] - R * (O[i + 1] * nz - O[i + 2] * ny) - cont[c + 6], ay = V[i + 1] - R * (O[i + 2] * nx - O[i] * nz), az = V[i + 2] - R * (O[i] * ny - O[i + 1] * nx) - cont[c + 7];
      if (!fixed) { ax -= V[j] + R * (O[j + 1] * nz - O[j + 2] * ny); ay -= V[j + 1] + R * (O[j + 2] * nx - O[j] * nz); az -= V[j + 2] + R * (O[j] * ny - O[j + 1] * nx); }
      const vn = ax * nx + ay * ny + az * nz; ax -= vn * nx; ay -= vn * ny; az -= vn * nz; const vt = Math.hypot(ax, ay, az); if (vt < 1e-9) continue;
      const J = -Math.min(vt / (fixed ? 3 : 6), 0.22 * cont[c + 5]) / vt; ax *= J; ay *= J; az *= J; const I = 2 / R; // inertia 0.5 m r^2: a shell with something inside
      V[i] += ax; V[i + 1] += ay; V[i + 2] += az; O[i] -= I * (ny * az - nz * ay); O[i + 1] -= I * (nz * ax - nx * az); O[i + 2] -= I * (nx * ay - ny * ax);
      if (!fixed) { V[j] -= ax; V[j + 1] -= ay; V[j + 2] -= az; O[j] -= I * (ny * az - nz * ay); O[j + 1] -= I * (nz * ax - nx * az); O[j + 2] -= I * (nx * ay - ny * ax); }
    }
    for (let i = 0; i < N; i++) if (live[i]) { const k = i * 3, slow = Math.hypot(V[k], V[k + 1], V[k + 2]) < 14 ? 0.9 : 0.9985; for (let q = 0; q < 3; q++) { V[k + q] = clamp(V[k + q] * slow, -1500, 1500); O[k + q] *= slow * 0.996; } spin(Q[i], O[k], O[k + 1], O[k + 2], H); }
  }
  for (let s = 0; s < 3 / H; s++) advance();

  const snap = () => { const f = new Float32Array(N * 7); for (let i = 0; i < N; i++) f.set([X[i * 3], X[i * 3 + 1], X[i * 3 + 2], ...Q[i]], i * 7); return f; };
  const out = [], frames = Math.round(HEAP * FPS), per = Math.round(1 / FPS / H); V.fill(0); O.fill(0);
  let last = snap();
  for (let run = 0; run < runs; run++) {
    const table = [last]; let fell = -1, way = null;
    for (let f = 1; f <= frames; f++) {
      for (let s = 0; s < per; s++) {
        const t = (f - 1) / FPS + s * H; omega = step * (turnAt(t + H) - turnAt(t)) / H; turn = step * (run + turnAt(t + H)); advance();
        for (let i = 0; i < N; i++) if (live[i] && X[i * 3 + 1] < D.deck.y0 - 4) { live[i] = 0; age = 0; fell = i; way = wayOut(D, [X[i * 3], X[i * 3 + 1], X[i * 3 + 2]], [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]], [O[i * 3], O[i * 3 + 1], O[i * 3 + 2]], [...Q[i]], rng(seed * 100 + run)); way.t0 = t + H; }
      }
      table.push(snap());
    }
    // a capsule that hardly moved during this run keeps its place exactly: nothing trembles, and the exported clip stays small
    const end = table[frames], moved = []; for (let i = 0; i < N; i++) { let far = 0; for (const f of table) far = Math.max(far, Math.hypot(f[i * 7] - last[i * 7], f[i * 7 + 1] - last[i * 7 + 1], f[i * 7 + 2] - last[i * 7 + 2])); if (far > 0.8 || i === fell) moved.push(i); else for (const f of table) for (let q = 0; q < 7; q++) f[i * 7 + q] = last[i * 7 + q]; }
    out.push({ fell, way, table, moved }); last = end; V.fill(0); O.fill(0);
  }
  return { N, start: out[0].table[0], runs: out };
}

/** One capsule from the outlet to the tray: closest points on the floor line [z, y], side walls, a hinged flap that it has to lift. */
function wayOut(D, x, v, w, q, rand) {
  const h = 1 / 1500, R = D.capsule.r, T = D.tray, F = D.outlet, line = [...D.chute.floor, [T.z0 + 3, 80], [T.z0 + 4, T.y], [T.z1, T.y], [T.z1, 104]], hinge = [108, F.hinge], L = 64, path = [];
  let flap = 0, wf = 0, still = 0, t = 0, hit = null; const bangs = []; v[0] += rand.range(-60, 60);
  const bump = (nx, ny, nz, depth, bounce) => {
    x[0] += nx * depth; x[1] += ny * depth; x[2] += nz * depth; const vn = v[0] * nx + v[1] * ny + v[2] * nz; if (vn >= 0) return; if (vn < -260) bangs.push([t, -vn]);
    const jn = -vn * (1 + (vn < -120 ? bounce : 0)); v[0] += nx * jn; v[1] += ny * jn; v[2] += nz * jn;
    let ax = v[0] - R * (w[1] * nz - w[2] * ny), ay = v[1] - R * (w[2] * nx - w[0] * nz), az = v[2] - R * (w[0] * ny - w[1] * nx); const k = ax * nx + ay * ny + az * nz; ax -= k * nx; ay -= k * ny; az -= k * nz;
    const vt = Math.hypot(ax, ay, az) || 1, J = -Math.min(vt / 3, 0.35 * jn) / vt; ax *= J; ay *= J; az *= J; v[0] += ax; v[1] += ay; v[2] += az; w[0] -= 2 / R * (ny * az - nz * ay); w[1] -= 2 / R * (nz * ax - nx * az); w[2] -= 2 / R * (nx * ay - ny * ax);
  };
  for (let n = 0; n < 4 / h && still < 0.15; n++, t += h) {
    if (n % 25 === 0) path.push([...x, ...q, flap]); // 60 a second
    v[1] -= G * h; for (let k = 0; k < 3; k++) x[k] += v[k] * h;
    const side = x[2] < T.z0 ? D.chute.w / 2 - 1.2 : T.w / 2 - 2; if (x[0] > side - R) bump(-1, 0, 0, x[0] - side + R, 0.35); else if (x[0] < R - side) bump(1, 0, 0, R - side - x[0], 0.35);
    for (let i = 0; i < line.length - 1; i++) { const [a, b] = [line[i], line[i + 1]], dz = b[0] - a[0], dy = b[1] - a[1], s = clamp(((x[2] - a[0]) * dz + (x[1] - a[1]) * dy) / (dz * dz + dy * dy)), ez = x[2] - a[0] - dz * s, ey = x[1] - a[1] - dy * s, l = Math.hypot(ez, ey); if (l < R && l > 1e-6) bump(0, ey / l, ez / l, R - l, 0.32); }
    // flap: a pendulum; the capsule lifts it and loses the speed that takes
    wf += (-1.5 * G / L * Math.sin(flap) - 5 * wf) * h; flap += wf * h; if (flap < 0) { flap = 0; wf = Math.abs(wf) > 1 ? -0.25 * wf : 0; }
    const dz = x[2] - hinge[0], dy = hinge[1] - x[1], l = Math.hypot(dz, dy), a = Math.atan2(dz, dy), half = Math.asin(Math.min(1, (R + 1.4) / l)), reach = Math.sqrt(Math.max(0, l * l - R * R));
    if (reach < L && a - half < flap && a + half > flap) {
      if (a < flap + 0.02 && dz < 20) { const to = a + half, nz = Math.cos(to), ny = Math.sin(to), un = v[2] * nz + v[1] * ny - wf * reach; if (un > 0) { if (!hit) hit = t; const m = 0.45 * L * L / 3 / (reach * reach), J = un / (1 + 1 / m); v[2] -= J * nz; v[1] -= J * ny; wf += J / m / reach; } flap = to; }
      else { const nz = Math.cos(flap), ny = Math.sin(flap); if (flap > 0.01) { flap = Math.max(0, a - half); wf = Math.min(wf, 0); } else bump(0, ny, nz, Math.max(0, R + 1.4 - (dz * nz - dy * ny)), 0.2); }
    }
    if (x[2] > T.z0 && x[1] < T.y + R + 1) { const s = Math.hypot(v[0], v[2]), k = Math.max(0, 1 - 420 * h / (s + 1e-6)); v[0] *= k; v[2] *= k; for (let i = 0; i < 3; i++) w[i] *= k; still = s < 4 && flap < 0.01 ? still + h : 0; }
    spin(q, ...w, h);
  }
  path.push([...x, ...q, flap]); return { path, hit, bangs, time: t };
}
/** Pose from a table of rows [x, y, z, qx, qy, qz, qw, …], with straight blending between two frames. */
export function sample(rows, i, frame, out) {
  const f = clamp(frame, 0, rows.length - 1), a = rows[Math.floor(f)], b = rows[Math.min(rows.length - 1, Math.floor(f) + 1)], u = f - Math.floor(f), o = i * 7; let dot = 0; for (let k = 3; k < 7; k++) dot += a[o + k] * b[o + k];
  for (let k = 0; k < 7; k++) out[k] = a[o + k] + ((k > 2 && dot < 0 ? -b[o + k] : b[o + k]) - a[o + k]) * u; const l = Math.hypot(out[3], out[4], out[5], out[6]); for (let k = 3; k < 7; k++) out[k] /= l; return out;
}
export const HEAP_FPS = FPS;
