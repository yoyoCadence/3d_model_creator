// Leather work on a curved surface: cut a pattern piece in the chart of the last, give it a thickness and rolled edges, lay it on
// the surface (over whatever is already there) and sew along its edges. Nothing here knows about shoes: it needs a surface L with
// S(p), frame(p) -> { du, dv, n }, walk(p, step) and flat(p), so it works as well for bags, saddles, helmets or upholstery.
import * as THREE from 'three';
import { clamp, smooth, range, noise, rng } from '../../kit/geo.js';
import { vec, len, handOf } from './last.js';
const { sub, add, dot, cross } = vec, dist = (a, b) => len(sub(a, b)), unit = (a) => { const l = len(a) || 1; return a.map((x) => x / l); };
export const WEAVE = 34; // mm of leather per repeat of the grain texture

/** Delaunay triangles of 2D points (sweep in x, closed triangles leave the list). */
export function delaunay(pts) {
  const n = pts.length, order = range(n).sort((a, b) => pts[a][0] - pts[b][0]), P = pts.slice(), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), big = 20 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)), mx = (Math.max(...xs) + Math.min(...xs)) / 2, my = (Math.max(...ys) + Math.min(...ys)) / 2;
  P.push([mx - big, my - big], [mx, my + big], [mx + big, my - big]);
  const ring = (a, b, c) => { const [ax, ay] = P[a], [bx, by] = P[b], [cx, cy] = P[c], d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)); if (Math.abs(d) < 1e-12) return { a, b, c, x: 0, y: 0, r: Infinity }; const A = ax * ax + ay * ay, B = bx * bx + by * by, C = cx * cx + cy * cy, x = (A * (by - cy) + B * (cy - ay) + C * (ay - by)) / d, y = (A * (cx - bx) + B * (ax - cx) + C * (bx - ax)) / d; return { a, b, c, x, y, r: (ax - x) ** 2 + (ay - y) ** 2 }; };
  let open = [ring(n, n + 1, n + 2)]; const done = [];
  for (const i of order) {
    const [x, y] = P[i], edges = new Map(), keep = [];
    for (const t of open) { const dx = x - t.x, d = dx * dx + (y - t.y) ** 2; if (dx > 0 && dx * dx > t.r) { done.push(t); continue; } if (d > t.r) { keep.push(t); continue; } for (const [p, q] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) { const k = p < q ? p * 1e6 + q : q * 1e6 + p; edges.has(k) ? edges.set(k, null) : edges.set(k, [p, q]); } }
    open = keep; for (const e of edges.values()) if (e) open.push(ring(e[0], e[1], i));
  }
  return [...done, ...open].filter((t) => t.a < n && t.b < n && t.c < n).map((t) => { const [a, b, c] = [P[t.a], P[t.b], P[t.c]]; return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 ? [t.a, t.b, t.c] : [t.a, t.c, t.b]; });
}
const inPoly = (p, poly) => { let k = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) k = !k; } return k; };
const toPoly = (p, poly) => { let m = Infinity; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[j], b = poly[i], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)), e = (p[0] - a[0] - dx * t) ** 2 + (p[1] - a[1] - dy * t) ** 2; if (e < m) m = e; } return Math.sqrt(m); };

/**
 * Cuts a piece and lays it down. edges: closed ring of { pts: chart points, stitch: rows of thread }.
 *   lift    how far above the surface its underside lies (mm)         thick   leather thickness
 *   skirt   how far the cut edge reaches down below the underside     over    pieces already in place: this one climbs over them
 *   edge    radius of the rolled edge   puff  padding in the middle   round   passes of corner rounding
 *   step    spacing of points along the edge, mesh inside             holes   chart points to punch, holeR their radius
 *   color, back   leather colour and the colour of its flesh side     wobble  slow unevenness of the hide, mm
 * Returns { geo, offsetAt(p, d), rows, … }; pass it to sew() and to later pieces' `over`.
 */
export function cut(L, edges, { lift = 0, thick = 1.3, skirt = 0.5, over = [], edge = 1.2, puff = 0, puffIn = 8, round = 4, step = 2.4, mesh = 3.6, holes = [], holeR = 1, color = '#ffffff', back = null, wobble = 0.22, seam = 2.2, gauge = 2.6, seed = 3 } = {}) {
  const hand = handOf(L, edges), wrap = edges.some((e) => e.pts.some((p) => p[1] > 1.0001)), nz = noise(seed);
  // ---- 1. the outline, evenly spaced on the surface, corners softened
  let P = [], tag = []; for (const e of edges) { const Q = e.pts.map(L.S), run = [0]; for (let i = 1; i < Q.length; i++) run.push(run[i - 1] + dist(Q[i], Q[i - 1])); const n = Math.max(2, Math.round(run[run.length - 1] / step)); let k = 0; for (let i = 0; i < n; i++) { const s = run[run.length - 1] * i / n; while (k < Q.length - 2 && run[k + 1] < s) k++; const f = clamp((s - run[k]) / (run[k + 1] - run[k] || 1)); P.push([0, 1].map((c) => e.pts[k][c] + (e.pts[k + 1][c] - e.pts[k][c]) * f)); tag.push(e.stitch ?? 0); } }
  const N = P.length; for (let k = 0; k < round; k++) P = P.map((p, i) => { const a = P[(i + N - 1) % N], b = P[(i + 1) % N]; return [0, 1].map((c) => p[c] * 0.5 + (a[c] + b[c]) * 0.25); });
  const at = P.map(L.S), frames = P.map(L.frame), inward = P.map((p, i) => { const t = unit(sub(at[(i + 1) % N], at[(i + N - 1) % N])); return unit(cross(frames[i].n, t)).map((v) => v * hand); });
  const inset = (i, d) => L.walk(P[i], inward[i].map((v) => v * d));
  // ---- 2. how far each point may move in before it meets the other side (thin tips)
  const depth = seam + gauge + 1.4, deep = tag.some((t) => t > 1) ? depth : seam + 1.4, room = P.map((_, i) => { let r = deep; for (let d = 0.6; d <= deep; d += 0.4) { const q = L.S(inset(i, d)); let m = Infinity; for (const a of at) { const e = (a[0] - q[0]) ** 2 + (a[1] - q[1]) ** 2 + (a[2] - q[2]) ** 2; if (e < m) m = e; } if (Math.sqrt(m) < d * 0.9) { r = Math.max(0.35, d - 0.5); break; } } return r; });
  for (let k = 0; k < 2; k++) { const r = room.slice(); r.forEach((v, i) => { room[i] = Math.min(v, (r[(i + N - 1) % N] + v + r[(i + 1) % N]) / 3 + 0.2); }); }
  // ---- 3. height of the top face at chart point p, d mm in from the edge
  const under = over.map((o) => ({ ring: o.ring.map(L.flat), wrap: o.wrap, of: o })), side = (p, w) => (w && p[1] < 0 ? [p[0], p[1] + 2] : !w && p[1] > 1 ? [p[0], p[1] - 2] : p);
  const ground = (p) => { let h = lift; for (const u of under) { const q = L.flat(side(p, u.wrap)), sd = toPoly(q, u.ring) * (inPoly(q, u.ring) ? 1 : -1); if (sd > -1.8) h = Math.max(h, lift + (u.of.topAt(p) - lift) * smooth(-1.8, 1.2, sd)); } return h; };
  const bump = (p) => { const q = L.flat(p); return wobble * nz.fbm(q[0] / 26, q[1] / 26, seed, 2); };
  const profile = (d, rows) => { const x = clamp(d / edge); let h = -skirt + (thick + skirt) * Math.sqrt(1 - (1 - x) ** 2); for (let k = 0; k < rows; k++) h -= 0.26 * Math.exp(-(((d - seam - k * gauge) / 0.55) ** 2)); return h + puff * smooth(edge, puffIn, d); };
  const offsetAt = (p, d = 99, rows = 0) => ground(p) + profile(d, rows) + bump(p);
  // ---- 4. points: rings along the edge, then an even scatter inside, then the punched holes
  const D = [0, 0.07, 0.28, 0.62, 1.15, seam - 0.5, seam, seam + 0.55, seam + 1.3, ...(deep > seam + 1.5 ? [seam + gauge - 0.5, seam + gauge, seam + gauge + 0.55, depth] : [])].filter((d, i, a) => !i || d > a[i - 1] + 0.05), R = D.length;
  const pt = [], off = [], shade = [], put = (p, o, s = 1) => { pt.push(p); off.push(o); shade.push(s); return pt.length - 1; };
  const rings = D.map((d) => range(N, (i) => { const e = Math.min(d, room[i]), p = d ? inset(i, e) : P[i]; return put(p, ground(p) + profile(e, tag[i]) + bump(p), 1 - 0.3 * Math.exp(-e / 0.55)); }));
  // the rolled edge drops almost straight down: carry the grain round it by true length, or it smears into ribs
  const spill = new Map(); for (let i = 0; i < N; i++) { const a = L.flat(pt[rings[0][i]]), b = L.flat(pt[rings[4][i]]), l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (l > 0.05) for (let k = 0; k < 4; k++) { const e = (profile(D[4], 0) - profile(D[k], 0)) / l; spill.set(rings[k][i], [(a[0] - b[0]) * e, (a[1] - b[1]) * e]); } }
  const last = rings[R - 1], uniq = [], mapTo = new Map(); for (const i of last) { const f = L.flat(pt[i]), hit = uniq.find((u) => Math.hypot(u.f[0] - f[0], u.f[1] - f[1]) < 0.22); if (hit) mapTo.set(i, hit.i); else uniq.push({ f, i }); }
  const loop = last.map((i) => L.flat(pt[i])), cloud = uniq.map((u) => [u.f, u.i]), r = rng(seed * 77 + N), xs = loop.map((p) => p[0]), ys = loop.map((p) => p[1]), punched = [];
  for (const h of holes) { const f = L.frame(h), a = unit(f.du), b = unit(cross(f.n, a)), rim = (q, o, s) => range(10, (i) => { const t = i / 10 * Math.PI * 2, p = L.walk(h, a.map((v, c) => (v * Math.cos(t) + b[c] * Math.sin(t)) * q)); return put(p, ground(p) + thick + bump(p) + o, s); }); const A = rim(holeR + 0.4, 0, 0.95), B = rim(holeR, -0.22, 0.7), C = rim(holeR * 0.92, -1.1, 0.12); punched.push({ A, B, C, poly: A.map((i) => L.flat(pt[i])), c: L.flat(h) }); for (const i of A) cloud.push([L.flat(pt[i]), i]); }
  const inv = (q) => { let p = [clamp(q[0] / L.LU), 0]; const g1 = L.girth(p[0], q[1]), g2 = L.girth(p[0], -1); p[1] = q[1] > g1 && wrap ? 1 + (q[1] - g1) / g2 : q[1] / g1; return p; };
  const back0 = pt.length; for (let y = Math.min(...ys) + 0.7, j = 0; y < Math.max(...ys); y += mesh * 0.87, j++) for (let x = Math.min(...xs) + (j % 2) * mesh / 2; x < Math.max(...xs); x += mesh) { const q = [x + r.range(-0.12, 0.12) * mesh, y + r.range(-0.12, 0.12) * mesh]; if (!inPoly(q, loop) || toPoly(q, loop) < mesh * 0.55 || punched.some((h) => Math.hypot(h.c[0] - q[0], h.c[1] - q[1]) < holeR + 1.3)) continue; const p = inv(q), d = puff ? toPoly(q, loop) + deep : 99; cloud.push([q, put(p, ground(p) + profile(d, 0) + bump(p))]); }
  // ---- 5. triangles
  const idx = [], quad = (A, B, flip) => { for (let i = 0; i < N; i++) { const j = (i + 1) % N, [a, b, c, d] = [A[i], A[j], B[j], B[i]]; flip ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c); } }, fwd = hand > 0;
  for (let k = 0; k < R - 1; k++) quad(rings[k], rings[k + 1], fwd);
  const inner = delaunay(cloud.map((c) => c[0])).filter((t) => { const c = [0, 1].map((k) => (cloud[t[0]][0][k] + cloud[t[1]][0][k] + cloud[t[2]][0][k]) / 3); return inPoly(c, loop) && !punched.some((h) => inPoly(c, h.poly)); }).map((t) => t.map((i) => cloud[i][1]));
  for (const [a, b, c] of inner) idx.push(a, c, b); // the chart is left-handed seen from outside
  for (const h of punched) for (const [A, B] of [[h.A, h.B], [h.B, h.C]]) for (let i = 0; i < 10; i++) { const j = (i + 1) % 10; idx.push(A[i], B[j], B[i], A[i], A[j], B[j]); }
  for (const h of punched) for (let i = 1; i < 9; i++) idx.push(h.C[0], h.C[i + 1], h.C[i]);
  // ---- 6. the flesh side: the same cut, turned over, so a piece lifted off the shoe is a real piece of leather
  const flesh = new Map(), under1 = (i) => { if (!flesh.has(i)) flesh.set(i, put(pt[i], ground(pt[i]) - skirt, -1)); return flesh.get(i); };
  const top = pt.length; quad(rings[0].map(under1), last.map(under1), !fwd); for (const [a, b, c] of inner) if (a < top && b < top && c < top) idx.push(under1(a), under1(b), under1(c));
  // ---- 7. geometry
  const M = pt.length, pos = new Float32Array(M * 3), uv = new Float32Array(M * 2), col = new Float32Array(M * 3), face = new THREE.Color(color), flesh2 = new THREE.Color(back ?? new THREE.Color(color).lerp(new THREE.Color('#b59a78'), 0.55));
  for (let i = 0; i < M; i++) { const f = L.frame(pt[i]), q = add(L.S(pt[i]), f.n, off[i]), t = L.flat(pt[i]); pos.set(q, i * 3); const w = spill.get(i) ?? [0, 0]; uv.set([(t[0] + w[0]) / WEAVE, (t[1] + w[1]) / WEAVE], i * 2); const s = shade[i], v = s < 0 ? 1 : s * (1 + 0.05 * nz.fbm(t[0] / 14, t[1] / 14, 9, 3)), c = s < 0 ? flesh2 : face; col.set([c.r * v, c.g * v, c.b * v], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return { geo: g, ring: P, wrap, lift, thick, topAt: (p) => ground(p) + thick, offsetAt, inset, room, tag, N, seam, gauge, L };
}

/** Points along the seams of a piece: evenly pitched, each with its position, direction and surface normal. inOut: extra lift. */
export function seams(piece, { pitch = 3, sink = 0.1 } = {}) {
  const { L, N, tag, room, inset, offsetAt, seam, gauge } = piece, out = [];
  for (let k = 0; k < 2; k++) {
    const d = seam + k * gauge, ok = (i) => tag[(i + N) % N] > k && room[(i + N) % N] > d + 0.1; if (!range(N).some(ok)) continue; let start = range(N).find((i) => ok(i) && !ok(i - 1)) ?? 0;
    for (let i = start, run = [], c = 0; c <= N; i++, c++) { if (ok(i) && c < N) { run.push(inset((i + N) % N, d)); continue; } if (run.length > 2) { if (c === N && start === 0 && ok(0)) run.push(run[0]); out.push(...pace(run.map((p) => ({ p, n: L.frame(p).n, q: L.lift(p, offsetAt(p, d, tag[(i + N - 1) % N]) - sink) })), pitch)); } run = []; }
  }
  return out;
}
function pace(run, pitch) { const S = [0]; for (let i = 1; i < run.length; i++) S.push(S[i - 1] + dist(run[i].q, run[i - 1].q)); const L = S[S.length - 1], n = Math.floor(L / pitch); let k = 0; return range(n, (i) => { const s = (i + 0.5) * L / n; while (k < S.length - 2 && S[k + 1] < s) k++; const f = (s - S[k]) / (S[k + 1] - S[k] || 1); return { q: run[k].q.map((v, c) => v + (run[k + 1].q[c] - v) * f), t: unit(sub(run[k + 1].q, run[k].q)), n: run[k].n }; }); }
/** Frames for a run of thread along any line of points [x, y, z] with normals: for seams that belong to no piece. */
export const along = (pts, normals, pitch) => pace(pts.map((q, i) => ({ q, n: normals[i] })), pitch);

/** One stitch: a grain of thread along z, its ends dipping into the leather. */
export function stitch(length = 2.3, r = 0.42, seg = 6) { const rows = [-0.5, -0.38, 0, 0.38, 0.5].map((x) => { const k = Math.sqrt(1 - (2 * x) ** 2 * 0.93), y = -0.5 * r * (2 * x) ** 2; return range(seg, (j) => { const a = j / seg * Math.PI * 2; return [Math.cos(a) * r * k, y + Math.sin(a) * r * k * 0.85, x * length]; }); }), pos = rows.flat(2), idx = []; for (let i = 0; i < 4; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; idx.push(a, b, b + seg, a, b + seg, a + seg); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
/** Copies one geometry to many frames { q, t, n } and welds the lot into one (so it can be skinned). slant tilts every stitch a little. */
export function strew(g, frames, { slant = 0.12, scale = null } = {}) {
  const V = g.attributes.position.count, K = frames.length, pos = new Float32Array(V * K * 3), nor = new Float32Array(V * K * 3), uv = new Float32Array(V * K * 2), I = g.index.array, idx = new Uint32Array(I.length * K), P = g.attributes.position.array, Q = g.attributes.normal.array, T = g.attributes.uv?.array;
  frames.forEach((f, k) => { const n = f.n, x0 = unit(cross(n, f.t)), z0 = cross(x0, n), c = Math.cos(slant), s = Math.sin(slant), x = x0.map((v, i) => v * c - z0[i] * s), z = z0.map((v, i) => v * c + x0[i] * s), S = scale ? scale(k) : 1; for (let i = 0; i < V; i++) for (let a = 0; a < 3; a++) { pos[(k * V + i) * 3 + a] = f.q[a] + (x[a] * P[i * 3] + n[a] * P[i * 3 + 1] + z[a] * P[i * 3 + 2]) * S; nor[(k * V + i) * 3 + a] = x[a] * Q[i * 3] + n[a] * Q[i * 3 + 1] + z[a] * Q[i * 3 + 2]; } if (T) uv.set(T, k * V * 2); for (let i = 0; i < I.length; i++) idx[k * I.length + i] = I[i] + k * V; });
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); o.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); o.setIndex(new THREE.BufferAttribute(idx, 1)); return o;
}
/** Flat woven band. path: points, wide: direction across the band at each point; w and t may be functions of 0..1. closed joins the ends. */
export function band(path, wide, { w = 8, t = 1.5, closed = false, uvLen = 8 } = {}) {
  const n = path.length, f = (x, k) => (typeof x === 'function' ? x(k) : x), sec = [[-1, 0], [-0.94, 0.62], [-0.7, 1], [0, 0.86], [0.7, 1], [0.94, 0.62], [1, 0], [0.94, -0.62], [0.7, -1], [0, -0.86], [-0.7, -1], [-0.94, -0.62]], m = sec.length, S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + dist(path[i], path[i - 1]));
  const pos = [], uv = [], idx = [], C = closed ? n + 1 : n;
  for (let q = 0; q < C; q++) { const i = q % n, k = i / (n - 1), a = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], T = unit(sub(b, a)), W0 = wide[i], W = unit(sub(W0, T.map((v) => v * dot(W0, T)))), U = cross(T, W); for (let j = 0; j <= m; j++) { const [x, y] = sec[j % m]; pos.push(...path[i].map((v, c) => v + W[c] * x * f(w, k) / 2 + U[c] * y * f(t, k) / 2)); uv.push((q === n ? S[n - 1] + dist(path[0], path[n - 1]) : S[i]) / uvLen, j / m * 2); } }
  for (let i = 0; i < C - 1; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, b + 1, a + 1, a, b, b + 1); }
  if (!closed) for (const [r, fl] of [[0, 1], [n - 1, 0]]) for (let j = 1; j < m - 1; j++) { const a = r * (m + 1); fl ? idx.push(a, a + j, a + j + 1) : idx.push(a, a + j + 1, a + j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  // the seam between the first and last column of the section shares its normals
  const N = g.attributes.normal; for (let i = 0; i < C; i++) { const a = i * (m + 1), b = a + m, v = unit([0, 1, 2].map((c) => N.array[a * 3 + c] + N.array[b * 3 + c])); N.array.set(v, a * 3); N.array.set(v, b * 3); } return g;
}
