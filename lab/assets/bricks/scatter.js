// Joins the design to the physics: which chunks the model breaks into, how hard they are knocked, and the final tidy-up that lays every
// brick exactly flat on the table. The heap this gives is both the end of "Break" and the start of "Build".
import { rng } from '../../kit/index.js';
import { D } from './sheet.js';
import { T, turn, MM } from './bricks.js';
import { tumble } from './fall.js';

export const HALF = Math.SQRT1_2, QUARTER = [[0, 0, 0, 1], [0, HALF, 0, HALF], [0, 1, 0, 0], [0, HALF, 0, -HALF]];
export const home = (b) => [b.x * MM.x, (b.y + 1) * MM.y, b.z * MM.x];
/** Empty places on the table: the base plate, and one mat for each assembly that is built beside it. dx, dy, dz: from its home to the mat; clear: how high above its home it is carried (over the chimney, over the lamp). */
export const MATS = { Roof: { dx: 118, dy: -(D.cottage.roofY + 1) * MM.y, dz: -8, clear: 72, rect: [100, 197, -72, 8] }, Boat: { dx: -22, dy: -2 * MM.y, dz: 60, clear: 40, rect: [14, 90, 70, 138] }, Lantern: { dx: -26, dy: -(D.tower.glass.y + 1) * MM.y, dz: 142, clear: 46, rect: [-92, -40, 70, 144] } };

/** The part of the table the loose bricks may use: a little more at the back than at the front, so the camera sees them all. */
export const FIELD = [-345, 345, -290, 272];
export const HUB = [-26, 4];

const rotate = ([x, y, z, w], v) => { const a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const unit = (q) => { const e = Math.hypot(...q); return q.map((v) => v / e); };
/** Tips a brick over until a side of its box lies on the table: the nearest one, but never one it would fall off again. dims = size of the box. */
const wobbly = (k, dims) => Math.min(dims[(k + 1) % 3], dims[(k + 2) % 3]) < dims[k] * 0.5;
function upright(q, dims) { let best = null, top = -9; [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((a, k) => { const v = rotate(q, a), s = v[1] < 0 ? -1 : 1, score = v[1] * s - (wobbly(k, dims) ? 1 : 0); if (score > top) { top = score; best = v.map((c) => c * s); } }); const [x, y, z] = best; return unit(mul([-z, 0, x, 1 + y], q)); } // the turn that takes best to up
/** The few points of a brick that can touch a table: for each level, the furthest ones in eight directions. */
function feet(k) { const levels = new Map(), out = new Set(); for (const p of [...k.points, ...k.tips]) { const y = Math.round(p[1] * 10); if (!levels.has(y)) levels.set(y, []); levels.get(y).push(p); } for (const l of levels.values()) for (const [a, b] of [[1, 0.41], [0.41, 1], [-0.41, 1], [-1, 0.41], [-1, -0.41], [-0.41, -1], [0.41, -1], [1, -0.41]]) out.add(l.reduce((m, p) => (p[0] * a + p[2] * b > m[0] * a + m[2] * b ? p : m))); return [...out]; }

export function setup(list) {
  const r = rng(8), idx = list.map((_, i) => i).filter((i) => list[i].y >= 0), names = new Map();
  // chunks: tower in slabs of two or three courses, walls by side, roof in halves; one brick in five is loose from the start
  const group = (b) => { const s = b.x + b.z * 0.6 > { Roof: 3 }[b.part] ? 'a' : 'b'; if (r() < 0.2) return `one${b.id}`; if (/Shaft|TowerFoot|Core/.test(b.part)) return `tower${Math.floor(b.y / 9)}`; if (b.part === 'Roof') return `roof${b.z < -3 ? 1 : 2}${b.x < 5 ? 1 : 2}`; if (/^Cottage/.test(b.part)) return `wall${b.z > -2 ? 'f' : b.z < -5 ? 'b' : b.x < 5 ? 'l' : 'r'}${b.y < 12 ? 1 : 2}`; if (/Rock/.test(b.part)) return `${b.part}${Math.floor((b.x + 14) / 7)}${Math.floor((b.z + 10) / 7)}`; if (/Water|Garden|Inside/.test(b.part)) return `one${b.id}`; return b.part + (b.part === 'Boat' ? '' : s); };
  const items = idx.map((i) => { const b = list[i], k = T(b.t), g = group(b); if (!names.has(g)) names.set(g, names.size); return { lo: k.lo, hi: k.hi, pts: feet(k), studs: k.studs.length > 0, p: home(b), q: QUARTER[b.r], mass: Math.max(0.3, (k.hi[0] - k.lo[0]) * (k.hi[1] - k.lo[1]) * (k.hi[2] - k.lo[2]) / 1200), chunk: names.get(g) }; });
  const keep = [[-112, 112, -80, 80, true], ...Object.values(MATS).map((m) => m.rect)], hub = HUB;
  // the knock comes from below and spreads: everything jumps, what stands high leans out furthest
  const kick = (l, [x, y, z], q) => { const a = x - hub[0] + q.range(-38, 38), c = z - hub[1] + q.range(-34, 34), d = Math.sqrt(a * a + c * c) || 1, high = Math.min(1, y / 240), v = q.range(190, 430) + high * 130; return { v: [a / d * v * 1.2, q.range(420, 760) * (1 - 0.35 * high), c / d * v], w: [c / d * q.range(1, 6), q.range(-3, 3), -a / d * q.range(1, 6)] }; };

  // ---- while they are still sliding: where can every brick lie flat, one layer deep, touching nothing? Shortest way there for all.
  const report = { chunks: names.size, down: 0, side: 0 }; let goal = null;
  const level = (q, pts, dims) => { // turns it so that the points it stands on share one level
    for (let pass = 0; pass < 5; pass++) {
      const w = pts.map((p) => rotate(q, p)), low = Math.min(...w.map((p) => p[1])), base = w.filter((p) => p[1] < low + 1.6 - pass * 0.3), m = [0, 1, 2].map((k) => base.reduce((a, p) => a + p[k], 0) / base.length);
      let xx = 1e-6, zz = 1e-6, xz = 0, xy = 0, zy = 0; for (const p of base) { const a = p[0] - m[0], b = p[1] - m[1], c = p[2] - m[2]; xx += a * a; zz += c * c; xz += a * c; xy += a * b; zy += c * b; }
      const det = xx * zz - xz * xz, thin = det < 1e-3 * xx * zz + 1e-6, sx = thin ? xy / (xx + zz) : (xy * zz - zy * xz) / det, sz = thin ? zy / (xx + zz) : (zy * xx - xy * xz) / det, l = Math.sqrt(1 + (sx * sx + sz * sz) / 4); // slope of the plane through them
      q = unit(mul([sz / 2 / l, 0, -sx / 2 / l, 1 / l], q)); if (pass === 0) { const ups = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((a) => Math.abs(rotate(q, a)[1])), k = ups.indexOf(Math.max(...ups)); if (thin || Math.hypot(sx, sz) > 0.12 || wobbly(k, dims)) q = upright(q, dims); }
    }
    return q;
  };
  const lay = (poses) => {
    const flat = poses.map(({ p, q: q0 }, n) => {
      const i = idx[n], b = items[n], q = level(q0, b.pts, b.lo.map((v, k) => b.hi[k] - v)), all = T(list[i].t), w = [...all.points, ...all.tips].map((v) => rotate(q, v)), up = rotate(q, [0, 1, 0])[1], mid = b.lo.map((v, k) => (v + b.hi[k]) / 2), a = rotate(q0, mid), c = rotate(q, mid);
      if (up < -0.7) report.down++; else if (up < 0.7) report.side++; return { i, x: p[0] + a[0] - c[0], z: p[2] + a[2] - c[2], y: -Math.min(...w.map((v) => v[1])), q, up, hull: hull([0, 1, 2, 3, 4, 5, 6, 7].map((m) => { const v = rotate(q, [0, 1, 2].map((k) => (m >> k & 1 ? b.hi : b.lo)[k])); return [v[0], v[2]]; })) }; // outline of the box: that is what the simulation bumps into
    });
    report.moved = spread(flat, keep); return (goal = flat.map((f) => ({ p: [f.x, f.y, f.z], q: f.q, up: f.up })));
  };
  const sim = tumble(items, { plate: [112, 80, MM.y + D.sys.studH], keep, hub, kick, field: FIELD, time: 3.5, aim: { t: 1.8, plan: lay } }), rest = list.map(() => null); idx.forEach((i, n) => { rest[i] = goal[n]; });
  const off = sim.rest.map((s, n) => Math.hypot(...s.p.map((v, k) => v - goal[n].p[k]))).sort((a, b) => b - a); report.missed = off.filter((d) => d > 1.5).length; report.furthest = off.filter((_, i) => i % 40 === 0).map((d) => Math.round(d * 10) / 10); // how far the simulated end is from that place (mm)
  return { sim, idx, rest, keep, report };
}

/** Outline of a cloud of points, counter-clockwise. */
function hull(pts) { const P = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (l) => { const h = []; for (const p of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 1e-6) h.pop(); h.push(p); } h.pop(); return h; }; return [...half(P), ...half(P.reverse())]; }
/** Slides the outlines apart on the table until none touch, nothing lies on the plate or a mat. Returns how far the furthest one went. */
function spread(l, keep, gap = 0.5) {
  for (const f of l) { f.r = Math.max(...f.hull.map((p) => Math.hypot(...p))); f.ax = f.hull.map((p, k) => { const q = f.hull[(k + 1) % f.hull.length], n = [q[1] - p[1], p[0] - q[0]], e = Math.hypot(...n) || 1; return [n[0] / e, n[1] / e]; }); f.x0 = f.x; f.z0 = f.z; }
  let lo = 0, hi = 0; const project = (f, a, b) => { lo = 1e9; hi = -1e9; const h = f.hull; for (let i = 0; i < h.length; i++) { const d = h[i][0] * a + h[i][1] * b; if (d < lo) lo = d; if (d > hi) hi = d; } const o = f.x * a + f.z * b; lo += o; hi += o; };
  let flip = false; const overlap = (A, B, a) => { project(A, a[0], a[1]); const p = lo, q = hi; project(B, a[0], a[1]); const d1 = q - lo, d2 = hi - p; flip = d2 < d1; return flip ? d2 : d1; };
  let left = 0, pairs = []; for (let it = 0; it < 1200; it++) {
    left = 0; if (it % 20 === 0) { const S = l.slice().sort((a, b) => a.x - a.r - (b.x - b.r)); pairs = []; for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length && S[j].x - S[j].r < S[i].x + S[i].r + 5; j++) if (Math.hypot(S[i].x - S[j].x, S[i].z - S[j].z) < S[i].r + S[j].r + 5) pairs.push([S[i], S[j], null]); }
    for (let k = 0; k < pairs.length; k++) {
      const P = pairs[k], A = P[0], B = P[1], dx = A.x - B.x, dz = A.z - B.z, rr = A.r + B.r + gap; if (dx * dx + dz * dz > rr * rr || (P[2] && overlap(A, B, P[2]) < -gap)) continue; // still apart along the axis that parted them before
      let best = 1e9, n = null; for (const side of [A.ax, B.ax]) { let out = false; for (const a of side) { const d = overlap(A, B, a); if (d < -gap) { P[2] = a; n = null; out = true; break; } if (d < best) { best = d; n = flip ? [-a[0], -a[1]] : a; } } if (out) break; }
      if (!n || best + gap < 0.03) continue; left++; const m = (best + gap) * (0.4 + 0.5 * ((it * 7 + k * 3) % 11) / 10), w = B.r / (A.r + B.r); A.x -= n[0] * m * w; A.z -= n[1] * m * w; B.x += n[0] * m * (1 - w); B.z += n[1] * m * (1 - w);
    }
    for (const f of l) { project(f, 1, 0); const a = lo, b = hi; project(f, 0, 1); const c = lo, d = hi; for (const [x0, x1, z0, z1] of keep) { const o = [b - x0 + 2, x1 - a + 2, d - z0 + 2, z1 - c + 2], e = Math.min(...o); if (e <= 0) continue; const k = o.indexOf(e); if (k < 2) f.x += k ? e : -e; else f.z += k === 3 ? e : -e; if (e > 0.03) left++; } if (a < FIELD[0]) f.x += FIELD[0] - a; if (b > FIELD[1]) f.x -= b - FIELD[1]; if (c < FIELD[2]) f.z += FIELD[2] - c; if (d > FIELD[3]) f.z -= d - FIELD[3]; }
    if (!left) break;
  }
  const far = l.map((f) => Math.hypot(f.x - f.x0, f.z - f.z0)).sort((a, b) => b - a); let worst = 0; for (const [A, B] of pairs) { let d = 1e9; for (const a of [...A.ax, ...B.ax]) d = Math.min(d, overlap(A, B, a)); worst = Math.max(worst, d); } return { still: left, worst: Math.round(worst * 100) / 100, max: far[0] | 0, over10: far.filter((d) => d > 10).length };
}
