// Growth and skin helpers used only by the bonsai: limbs with a coordinate system, a sparse mesher, twigs by space colonisation.
import * as THREE from 'three';
import { TAU, rng, spline, even, lerp, clamp, range } from '../../kit/geo.js';

/** Tiling gradient noise with its own period on each axis, about -1..1: streaks need far more cells across than along. */
export function noise2(seed = 1) {
  const r = rng(seed), G = range(1024, () => { const a = r() * TAU; return [Math.cos(a), Math.sin(a)]; }), P = range(1024, () => Math.floor(r() * 1024)), f = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const n = (x, y, px, py) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, at = (p, q) => { const g = G[P[(P[((i + p) % px + px) % px & 1023] + ((j + q) % py + py) % py) & 1023]]; return g[0] * (a - p) + g[1] * (b - q); }; return 1.5 * lerp(lerp(at(0, 0), at(1, 0), f(a)), lerp(at(0, 1), at(1, 1), f(a)), f(b)); };
  n.fbm = (x, y, px, py, oct = 4) => { let s = 0, a = 0.5, k = 1; for (let i = 0; i < oct; i++) { s += a * n(x * k, y * k, px * k, py * k); a *= 0.5; k *= 2; } return s; };
  return n;
}
/** Tiling Voronoi in nu x nv cells: fn(u, v) -> { edge: 0 on a border, id: 0..1 per cell, dx, dy: offset from the cell's point }. */
export function cells(nu, nv, seed, jitter = 0.85) {
  const r = rng(seed), P = range(nu * nv, () => [0.5 + (r() - 0.5) * jitter, 0.5 + (r() - 0.5) * jitter, r()]);
  return (u, v) => {
    const x = u * nu, y = v * nv, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, id = 0, dx = 0, dy = 0;
    for (let q = -1; q < 2; q++) for (let s = -1; s < 2; s++) { const c = P[((j + s + nv * 2) % nv) * nu + (i + q + nu * 2) % nu], ex = x - i - q - c[0], ey = y - j - s - c[1], d = Math.hypot(ex, ey); if (d < a) { b = a; a = d; id = c[2]; dx = ex; dy = ey; } else if (d < b) b = d; }
    return { edge: b - a, id, dx, dy };
  };
}

/**
 * A limb: a chain of round cones along a smooth line, with a coordinate system on its skin.
 * stations: [x, y, z, r]. around: how often the bark tile repeats round it. u grows by length / radius, so plates keep their shape as the limb thins.
 */
export function limb(name, stations, { n = 40, k = 1, around = 2 } = {}) {
  const P = even(spline(stations).points(n * 4), n), T = P.map((_, i) => V3(P[Math.min(n - 1, i + 1)]).sub(V3(P[Math.max(0, i - 1)])).normalize());
  let X = Math.abs(T[0].y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); const F = [], S = [0], U = [0];
  T.forEach((t, i) => { if (i) X.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(T[i - 1], t)); X.addScaledVector(t, -X.dot(t)).normalize(); F.push([X.clone(), new THREE.Vector3().crossVectors(t, X)]); });
  for (let i = 1; i < n; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); S.push(S[i - 1] + d); U.push(U[i - 1] + d * around * 2 / (TAU * (P[i][3] + P[i - 1][3]))); }
  return { name, P, T, F, S, U, k, around };
}
const V3 = (p) => new THREE.Vector3(p[0], p[1], p[2]);
function segment(L, i, x, y, z, out) { // distance to the skin of cone i of limb L; out receives the parameter along it
  const a = L.P[i], b = L.P[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz));
  if (out) out.t = t; return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - (a[3] + (b[3] - a[3]) * t);
}
/** Distance from a point to the skin of a limb. */
export function distTo(L, p) { let d = Infinity; for (let j = 0; j < L.P.length - 1; j++) d = Math.min(d, segment(L, j, p[0], p[1], p[2])); return d; }
/** Position of a point in a limb's own coordinates: { d: distance to the skin, s: length along, u, a: angle, r, c: centre } */
export function locate(L, p) {
  let d = Infinity, i = 0, t = 0; const o = {}; for (let j = 0; j < L.P.length - 1; j++) { const e = segment(L, j, p[0], p[1], p[2], o); if (e < d) { d = e; i = j; t = o.t; } }
  const mix = (q) => lerp(q[i], q[i + 1], t), c = [0, 1, 2, 3].map((k) => lerp(L.P[i][k], L.P[i + 1][k], t)), v = new THREE.Vector3(p[0] - c[0], p[1] - c[1], p[2] - c[2]), ax = L.F[i][0].clone().lerp(L.F[i + 1][0], t), ay = L.F[i][1].clone().lerp(L.F[i + 1][1], t);
  return { d, s: mix(L.S), u: mix(L.U), a: Math.atan2(v.dot(ay), v.dot(ax)), r: c[3], c };
}
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (a - b) / k); return lerp(a, b, h) - k * h * (1 - h); };

/** One skin over all limbs (the first is the trunk, each later one melts into it over its own k). Only blocks near the skin are sampled. */
export function skin(limbs, bounds, cell) {
  const B = 8, [nx, ny, nz] = bounds.map(([a, b]) => Math.ceil((b - a) / cell / B) * B + 1), o = bounds.map(([a]) => a), at = (i, j, k) => i + nx * (j + ny * k), F = new Float32Array(nx * ny * nz).fill(NaN), id = new Int32Array(nx * ny * nz).fill(-1), active = [], half = B * cell * 0.87, kmax = Math.max(...limbs.map((l) => l.k));
  for (let K = 0; K < nz - 1; K += B) for (let J = 0; J < ny - 1; J += B) for (let I = 0; I < nx - 1; I += B) {
    const c = [I, J, K].map((v, d) => o[d] + (v + B / 2) * cell); let m = Infinity; const near = [];
    limbs.forEach((L) => { let best = Infinity; const seg = []; for (let i = 0; i < L.P.length - 1; i++) { const d = segment(L, i, ...c); if (d < half + kmax) seg.push([i, d]); best = Math.min(best, d); } m = Math.min(m, best); if (seg.length) near.push([L, seg.filter(([, d]) => d < best + 2 * half).map(([i]) => i)]); });
    if (m > half + kmax * 0.3 || m < -half * 1.6 || !near.length) continue; active.push([I, J, K]);
    for (let k = K; k <= K + B; k++) for (let j = J; j <= J + B; j++) for (let i = I; i <= I + B; i++) {
      const q = at(i, j, k); if (F[q] === F[q]) continue; const x = o[0] + i * cell, y = o[1] + j * cell, z = o[2] + k * cell; let f = Infinity;
      for (const [L, seg] of near) { let d = Infinity; for (const s of seg) d = Math.min(d, segment(L, s, x, y, z)); f = f === Infinity ? d : smin(f, d, L.k); }
      F[q] = f;
    }
  }
  const pos = [], idx = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], each = (fn) => { for (const [I, J, K] of active) for (let k = K; k < K + B; k++) for (let j = J; j < J + B; j++) for (let i = I; i < I + B; i++) fn(i, j, k); }, c = new Float32Array(8);
  each((i, j, k) => {
    let s = 0; for (let q = 0; q < 8; q++) { c[q] = F[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]; if (c[q] < 0) s++; } if (s === 0 || s === 8) return;
    let a0 = 0, a1 = 0, a2 = 0, m = 0; for (const [p, q] of E) if ((c[p] < 0) !== (c[q] < 0)) { const t = c[p] / (c[p] - c[q]); a0 += lerp(p & 1, q & 1, t); a1 += lerp((p >> 1) & 1, (q >> 1) & 1, t); a2 += lerp(p >> 2, q >> 2, t); m++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(o[0] + (i + a0 / m) * cell, o[1] + (j + a1 / m) * cell, o[2] + (k + a2 / m) * cell);
  });
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (fl) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  each((i, j, k) => {
    if (!i || !j || !k) return; const v = F[at(i, j, k)] < 0;
    if (v !== F[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !v);
    if (v !== F[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !v);
    if (v !== F[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !v);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/**
 * Cuts a mesh along mask = 0 and gives each side its own texture coordinates. mask[i] per vertex; coords(p, limbs index) -> [u, v] with v in tiles round
 * the limb (it may jump by `around`; the jump is unwrapped per triangle). owner[i]: which limb a vertex belongs to. keep(i, j, t) blends extra attributes.
 * Returns [{ geometry (position, normal, uv), from: source of each vertex [i, j, t] }, …] for mask < 0 and mask > 0.
 */
export function splitSkin(g, mask, owner, limbs) {
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index.array, side = [0, 1].map(() => ({ pos: [], nor: [], uv: [], idx: [], from: [], seen: new Map() })), memo = new Map();
  const at = (i, j, t) => [0, 1, 2].map((k) => lerp(p.array[i * 3 + k], p.array[j * 3 + k], t)), nat = (i, j, t) => { const v = [0, 1, 2].map((k) => lerp(n.array[i * 3 + k], n.array[j * 3 + k], t)), l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const place = (key, P, w) => { const k = `${key}/${w}`; if (!memo.has(k)) { const q = locate(limbs[w], P); memo.set(k, [q.u, q.a / TAU * limbs[w].around]); } return memo.get(k); };
  const tri = (sd, vs) => { // vs: three [i, j, t]
    const S = side[sd], w = owner[vs[0][2] < 0.5 ? vs[0][0] : vs[0][1]], A = limbs[w].around, key = vs.map(([i, j, t]) => (t === 0 ? `${i}` : `${i}_${j}`)), P = vs.map((v) => at(...v)), T = P.map((q, k) => place(key[k], q, w)), v0 = T[0][1];
    for (let k = 0; k < 3; k++) { const wrap = Math.round((v0 - T[k][1]) / A) * A, id = `${key[k]}/${w}/${wrap}`; let q = S.seen.get(id); if (q === undefined) { q = S.pos.length / 3; S.seen.set(id, q); S.pos.push(...P[k]); S.nor.push(...nat(...vs[k])); S.uv.push(T[k][0], T[k][1] + wrap); S.from.push(vs[k]); } S.idx.push(q); }
  };
  for (let k = 0; k < ix.length; k += 3) {
    const v = [ix[k], ix[k + 1], ix[k + 2]], m = v.map((i) => mask[i] > 0), c = m.filter(Boolean).length;
    if (c === 0 || c === 3) { tri(c ? 1 : 0, v.map((i) => [i, i, 0])); continue; }
    const lone = m.indexOf(c === 1), [a, b, d] = [v[lone], v[(lone + 1) % 3], v[(lone + 2) % 3]], cut = (i, j) => { const [x, y] = i < j ? [i, j] : [j, i]; return [x, y, clamp(mask[x] / (mask[x] - mask[y]), 1e-4, 1 - 1e-4)]; }, ab = cut(a, b), ad = cut(a, d), s = m[lone] ? 1 : 0;
    tri(s, [[a, a, 0], ab, ad]); tri(1 - s, [ab, [b, b, 0], [d, d, 0]]); tri(1 - s, [ab, [d, d, 0], ad]);
  }
  return side.map((S) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(S.pos, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(S.nor, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(S.uv, 2)); q.setIndex(S.idx); return { geometry: q, from: S.from }; });
}

/**
 * Twigs by space colonisation: from `spine` (first points of the branch, [x, y, z]) every target pulls the nearest twig towards itself until it is reached.
 * low(x, z): height of the pad's underside; far targets are first approached along it, which gives the flat fan of twigs one sees from below.
 * Returns chains [[x, y, z, r], …], thick to thin. Radii follow the pipe rule: r^e of the parent = sum of the children.
 */
export function twigs(spine, targets, { step = 0.75, reach = 0.8, tip = 0.055, root = 0.4, low, seed = 1, e = 2.2 } = {}) {
  const q = rng(seed), N = spine.map((p, i) => ({ p, up: i - 1, kids: [], load: 0 })); N.forEach((n, i) => i && N[i - 1].kids.push(i)); let open = targets.map((t) => ({ t, best: 0, d: Infinity })), from = 0;
  const add = (p, up) => { N.push({ p, up, kids: [], load: 0 }); N[up].kids.push(N.length - 1); return N.length - 1; }, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (let it = 0; it < 90 && open.length; it++) {
    for (const o of open) for (let i = from; i < N.length; i++) { const d = dist(N[i].p, o.t); if (d < o.d) { o.d = d; o.best = i; } } from = N.length;
    open = open.filter((o) => { if (o.d > reach) return true; let up = o.best; N[add(o.t, up)].load = 1; return false; });
    const pull = new Map(); for (const o of open) { const n = N[o.best].p, far = clamp((Math.hypot(o.t[0] - n[0], o.t[2] - n[2]) - 0.6) / 2.4), y = lerp(o.t[1], low(o.t[0], o.t[2]) + 0.35, far), v = [o.t[0] - n[0], y - n[1], o.t[2] - n[2]], l = Math.hypot(...v) || 1, s = pull.get(o.best) ?? [0, 0, 0]; for (let k = 0; k < 3; k++) s[k] += v[k] / l; pull.set(o.best, s); }
    for (const [i, s] of pull) { const l = Math.hypot(...s); if (l < 1e-3) continue; const v = s.map((x) => x / l * step + q.range(-0.13, 0.13)), p = N[i].p.map((x, k) => x + v[k]); if (N[i].kids.some((c) => dist(N[c].p, p) < 0.25)) { const o = open.filter((w) => w.best === i).sort((a, b) => a.d - b.d)[0]; if (o) { N[add(o.t, i)].load = 1; open.splice(open.indexOf(o), 1); } continue; } add(p, i); }
  }
  for (let i = N.length - 1; i > 0; i--) { if (!N[i].kids.length && !N[i].load) N[i].load = 0.4; N[N[i].up].load += N[i].load; }
  const full = N[0].load, rad = (n) => Math.max(tip, root * (n.load / full) ** (1 / e)), chains = [];
  const run = (i, start) => { const c = start ? [start] : []; for (;;) { const n = N[i]; c.push([...n.p, rad(n)]); if (!n.kids.length) break; const [main, ...rest] = n.kids.slice().sort((a, b) => N[b].load - N[a].load); for (const k of rest) run(k, [...n.p, Math.min(rad(n), rad(N[k]) * 1.15)]); i = main; } if (c.length > 1) chains.push(c); };
  run(0); return chains;
}
