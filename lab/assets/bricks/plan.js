// The rules of the system, whatever is built: do the bricks fit (check), in which order can they be laid (order), when and along
// which way does each one fly (schedule). Works on any placement list written for bricks.js.
import { T, turn, MM } from './bricks.js';

const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
/** Overlap area of two convex outlines. */
function common(A, B) { let out = area(A) < 0 ? A.slice().reverse() : A; const C = area(B) < 0 ? B.slice().reverse() : B; for (let i = 0; i < C.length && out.length; i++) { const [ax, ay] = C[i], [bx, by] = C[(i + 1) % C.length], f = ([x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax), next = []; out.forEach((p, k) => { const q = out[(k + 1) % out.length], a = f(p), b = f(q); if (a >= 0) next.push(p); if ((a >= 0) !== (b >= 0)) next.push([p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)]); }); out = next; } return out.length > 2 ? Math.abs(area(out)) : 0; }

/** Solids of every brick in the grid, with bounding boxes. */
export function place(list) {
  return list.map((b) => { const k = T(b.t), solids = k.solids.map((s) => ({ poly: s.poly.map((p) => { const [x, z] = turn(p, b.r); return [x + b.x, z + b.z]; }), y0: b.y + s.y0, y1: b.y + s.y1 })), xs = solids.flatMap((s) => s.poly.map((p) => p[0])), zs = solids.flatMap((s) => s.poly.map((p) => p[1])); return { b, k, solids, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], y0: b.y, y1: b.y + k.h }; });
}
const near = (A, B) => A.box[0] < B.box[1] - 0.03 && B.box[0] < A.box[1] - 0.03 && A.box[2] < B.box[3] - 0.03 && B.box[2] < A.box[3] - 0.03;
const shadow = (A, B) => near(A, B) && A.solids.some((s) => B.solids.some((t) => common(s.poly, t.poly) > 0.02)); // do they cover each other seen from above

/** Overlaps, unsupported bricks, studs that hit something, loose groups. An empty `bad` list means it can really be built. */
export function check(list) {
  const P = place(list), bad = [], key = (x, z, y) => `${Math.round(x * 100)},${Math.round(z * 100)},${Math.round(y * 100)}`, studs = new Map(), joints = new Map(); let grips = 0, relief = 0, pairs = 0;
  for (const p of P) { for (const s of p.k.studs) { const [x, z] = turn(s, p.b.r); studs.set(key(x + p.b.x, z + p.b.z, p.y1), p); } if (p.k.joint) joints.set(p.k.joint + key(p.b.x, p.b.z, p.y1), p); }
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const A = P[i], B = P[j]; if (A.y0 >= B.y1 - 0.01 || B.y0 >= A.y1 - 0.01 || !near(A, B)) continue; pairs++; const o = Math.max(0, ...A.solids.flatMap((s) => B.solids.map((t) => (Math.min(s.y1, t.y1) - Math.max(s.y0, t.y0) > 0.02 ? common(s.poly, t.poly) : 0)))); if (o > 0.02) bad.push(`overlap ${o.toFixed(2)}: #${A.b.id} ${A.b.t} (${A.b.part}) with #${B.b.id} ${B.b.t} (${B.b.part})`); }
  const root = P.map((_, i) => i), find = (i) => (root[i] === i ? i : (root[i] = find(root[i]))), index = new Map(P.map((p, i) => [p, i]));
  for (const p of P) {
    if (p.b.y < 0) continue; const on = new Set(), sock = new Set(p.k.sockets.map((s) => { const [x, z] = turn(s, p.b.r); return key(x + p.b.x, z + p.b.z, p.b.y); }));
    for (const s of sock) { const q = studs.get(s); if (q) { on.add(q); grips++; } } if (p.k.grip) { const q = joints.get(p.k.grip + key(p.b.x, p.b.z, p.b.y)); if (q) { on.add(q); grips++; } }
    if (!on.size) bad.push(`not on any stud: #${p.b.id} ${p.b.t} (${p.b.part}) at ${p.b.x},${p.b.z} y ${p.b.y}`); for (const q of on) root[find(index.get(p))] = find(index.get(q)); p.on = on;
    for (let x = Math.floor(p.box[0]) + 0.5; x < p.box[1]; x++) for (let z = Math.floor(p.box[2]) + 0.5; z < p.box[3]; z++) { const s = key(x, z, p.b.y); if (!studs.has(s) || sock.has(s)) continue; const c = [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]].map(([a, d]) => [x + a, z + d]); if (p.solids.some((q) => q.y0 < p.b.y + 0.5 && common(q.poly, c) > 0.01)) { if (p.k.relief) relief++; else bad.push(`stud under a wall: #${p.b.id} ${p.b.t} (${p.b.part})`); } }
  }
  const groups = new Set(P.map((_, i) => find(i))).size; if (groups > 1) bad.push(`${groups} separate groups`); return { bad, bricks: list.length, types: new Set(list.map((b) => b.t)).size, grips, relief, pairs };
}

/**
 * Building order. rank(brick) says when you would like to lay it (stage number plus a fraction); the result respects gravity whatever
 * you wish: a brick comes after everything that lies under any part of it, so nothing is ever pushed into a closed space.
 * Returns { seq: indices in order, under: for every brick the list of bricks it must wait for }.
 */
export function order(list, rank) {
  const P = place(list), n = P.length, under = P.map(() => []), over = P.map(() => []), want = list.map(rank), left = new Int32Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && P[j].y0 >= P[i].y1 - 0.01 && shadow(P[i], P[j])) { under[j].push(i); over[i].push(j); left[j]++; }
  const seq = [], ready = list.map((_, i) => i).filter((i) => !left[i]);
  while (ready.length) { let k = 0; for (let i = 1; i < ready.length; i++) if (want[ready[i]] < want[ready[k]]) k = i; const i = ready.splice(k, 1)[0]; seq.push(i); for (const j of over[i]) if (!--left[j]) ready.push(j); }
  return { seq, under, P };
}

/**
 * When and along which way each brick flies.
 *   list, seq, under   from order()
 *   from(i), to(i)     centre of the brick lying on the table, and at its place (mm); size(i) = its half diagonal
 *   groups             { part: [dx, dy, dz] }: assemblies built on a mat beside the model, that far from their place, then set in place whole
 *   pace(k, n)         seconds between two landings
 * Returns { fly: [{ t0, t1, c: four Bezier points }], sets: { part: { t0, t1 } }, end }. The way is chosen so that a brick clears what
 * already stands, and the other bricks in the air.
 */
export function schedule(list, { seq, under, P }, { from, to, size, groups = {}, pace, hover = 11, lead = 0.6 }) {
  const n = list.length, fly = new Array(n), sets = {}, left = {}, CELL = 8, W = 110, H = new Float32Array(W * W), cell = (v) => Math.max(0, Math.min(W - 1, Math.floor(v / CELL) + W / 2)); let clock = lead, end = 0; const air = [];
  for (const b of list) if (groups[b.part]) left[b.part] = (left[b.part] ?? 0) + 1;
  const raise = (i, d) => { const p = P[i], top = (p.y1 + 1) * MM.y + 2 + d[1]; for (let x = cell(p.box[0] * 8 + d[0] + 0.5); x <= cell(p.box[1] * 8 + d[0] - 0.5); x++) for (let z = cell(p.box[2] * 8 + d[2] + 0.5); z <= cell(p.box[3] * 8 + d[2] - 0.5); z++) H[z * W + x] = Math.max(H[z * W + x], top); };
  const none = [0, 0, 0], free = {}; // when a set assembly is in place
  seq.forEach((i, k) => {
    const b = list[i], g = groups[b.part], d = g ?? none, A = from(i), Z = to(i).map((v, q) => v + d[q]), r = Math.min(20, size(i)); clock += pace(k, n);
    let ready = clock; for (const j of under[i]) { const w = groups[list[j].part] && list[j].part !== b.part ? free[list[j].part] : fly[j].t1; ready = Math.max(ready, w + 0.24); }
    const high = Math.max(0, Z[1] - A[1]), far = Math.hypot(Z[0] - A[0], Z[2] - A[2]), dur = 0.95 + Math.min(0.55, far / 900 + high / 700), nx = -(Z[2] - A[2]) / (far || 1), nz = (Z[0] - A[0]) / (far || 1), base = Math.max(Z[1], A[1]); let best = null;
    search: for (const wait of [0, 0.16, 0.34]) for (const lift of [64, 100, 160, 250]) for (const side of [0, 45, -45, 100, -100, 160, -160]) {
      const t0 = Math.max(0.15, ready + wait - dur), t1 = Math.max(ready + wait, t0 + 0.8), c = [A, [A[0] + nx * side * 0.2, base + lift, A[2] + nz * side * 0.2], /* straight up out of the heap first */ [Z[0] + nx * side, Z[1] + 26 + (lift - 64) * 0.8, Z[2] + nz * side], [Z[0], Z[1] + hover, Z[2]]]; let cost = Math.abs(side) * 0.02 + (lift - 64) * 0.03 + wait * 14;
      if (best && cost >= best.cost) continue;
      for (let q = 1; q < 24; q++) { const p = bezier(c, q / 24); if (Math.hypot(p[0] - Z[0], p[2] - Z[2]) < r + 4 && p[1] >= Z[1] + hover * 0.7) continue; let hi = 0; for (let x = cell(p[0] - r); x <= cell(p[0] + r); x++) for (let z = cell(p[2] - r); z <= cell(p[2] + r); z++) hi = Math.max(hi, H[z * W + x]); if (hi > p[1] - r) cost += (hi - p[1] + r) * 2; }
      for (const o of air) { if (o.t1 < t0 || o.t0 > t1) continue; for (let t = Math.max(t0, o.t0); t < Math.min(t1, o.t1); t += 0.06) { const u = along((t - t0) / (t1 - t0)), v = along((t - o.t0) / (o.t1 - o.t0)); if (u > 0.96 && v > 0.96) continue; /* neighbours settling side by side */ const p = bezier(c, u), q = bezier(o.c, v), m = r + o.r - Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (m > 0) cost += m; } }
      if (!best || cost < best.cost) best = { cost, c, t0, t1 }; if (best.cost < 1.2 + wait * 14) break search;
    }
    const { t0, t1 } = best; clock = Math.max(clock, t1 - 0.5);
    fly[i] = { t0, t1, c: best.c, cost: best.cost }; air.push({ t0, t1, c: best.c, r }); while (air.length > 60) air.shift(); raise(i, d); end = Math.max(end, t1);
    if (g && !--left[b.part]) { let s0 = t1 + 0.3; for (let j = 0; j < n; j++) if (list[j].part === b.part) for (const u of under[j]) if (list[u].part !== b.part) s0 = Math.max(s0, (fly[u]?.t1 ?? 0) + 0.2); sets[b.part] = { t0: s0, t1: s0 + 1.9 }; free[b.part] = s0 + 1.9; for (let j = 0; j < n; j++) if (list[j].part === b.part) raise(j, none); end = Math.max(end, s0 + 1.9); }
  });
  return { fly, sets, end };
}
export const bezier = (c, u) => { const v = 1 - u, a = v * v * v, b = 3 * v * v * u, d = 3 * v * u * u, e = u * u * u; return [0, 1, 2].map((k) => a * c[0][k] + b * c[1][k] + d * c[2][k] + e * c[3][k]); };
/** Share of the way along the curve after a share u of the flight; the last fifth is spent above the studs and pressing down. */
export const TRAVEL = 0.8;
export const along = (u) => { const x = Math.min(1, u / TRAVEL); return x * x * x * (x * (x * 6 - 15) + 10); };
/** Height above the seat while pressing down: drop, touch the studs, a short resistance, snap. */
export const press = (u, hover) => { const v = Math.max(0, (u - TRAVEL) / (1 - TRAVEL)); return v < 0.5 ? hover - (hover - 1.9) * 4 * v * v : v < 0.74 ? 1.9 - (v - 0.5) * 0.8 : v < 0.88 ? 1.7 * (1 - (v - 0.74) / 0.14) : 0; };
