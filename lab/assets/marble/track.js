// Track maths, plain arrays, no three.js: the sheet, the model and the physics all read the same curves.
// A track is the path of the BALL'S CENTRE. The two rails are found from it: they lie on the side the ball presses on.
export const G = 9810, BALL = 7, WIRE = 1.2, GAUGE = 9;                      // mm, s: gravity, ball radius, rail radius, distance between the rails' centre lines
export const REACH = Math.sqrt((BALL + WIRE) ** 2 - (GAUGE / 2) ** 2);        // ball centre to the plane of the rails: 6.85
export const RE = BALL * REACH / (BALL + WIRE);                               // rolling radius on two rails: 5.85, not 7
export const K = 1 / (1 + 0.4 * (BALL / RE) ** 2);                            // share of gravity that is left for moving: 0.636 (5/7 only holds on a flat floor)

export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mixv = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const DEG = Math.PI / 180;

function catmull(P, per) { // dense points through P
  const at = (i) => (i < 0 ? add(P[0], add(P[0], P[1], -1)) : i >= P.length ? add(P[P.length - 1], add(P[P.length - 1], P[P.length - 2], -1)) : P[i]), out = [];
  for (let i = 0; i < P.length - 1; i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; for (let j = 0; j < per; j++) { const u = j / per; out.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3))); } }
  out.push(P[P.length - 1]); return out;
}
/** Evenly spaced points, about ds apart. */
function evenly(P, ds) {
  const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + len(add(P[i], P[i - 1], -1)));
  const total = L[L.length - 1], n = Math.max(2, Math.round(total / ds)), out = []; let j = 0;
  for (let i = 0; i <= n; i++) { const s = total * i / n; while (j < P.length - 2 && L[j + 1] < s) j++; out.push(mixv(P[j], P[j + 1], (s - L[j]) / (L[j + 1] - L[j] || 1))); }
  return out;
}
/** Gaussian blur along the line. Ends stay put (the line is continued by point reflection). */
function blur(A, sigma) {
  if (sigma <= 0) return A; const w = Math.ceil(sigma * 3), g = []; for (let i = -w; i <= w; i++) g.push(Math.exp(-i * i / 2 / sigma / sigma)); const sum = g.reduce((a, b) => a + b, 0), N = A.length - 1;
  const at = (i) => (i < 0 ? add(A[0], add(A[0], A[Math.min(N, -i)], -1)) : i > N ? add(A[N], add(A[N], A[Math.max(0, 2 * N - i)], -1)) : A[i]);
  return A.map((_, i) => { let v = [0, 0, 0]; for (let k = -w; k <= w; k++) v = add(v, at(i + k), g[k + w] / sum); return v; });
}

/**
 * points: the ball's path. soft: blur in mm (makes the curvature continuous). v0: design speed at the start, mm/s; with mu it gives the speed
 * everywhere, and the speed gives the bank: the rails always stand square to what the ball feels (gravity minus the pull of the curve).
 */
export function makeTrack(name, points, { soft = 5, v0 = 150, vmin = 60, mu = 0.015, bankSoft = 9, ds = 1, bank = null } = {}) {
  const P = evenly(blur(evenly(catmull(points, 24), ds), soft / ds), ds), n = P.length, at = (i) => P[Math.max(0, Math.min(n - 1, i))];
  const T = P.map((_, i) => unit(add(at(i + 1), at(i - 1), -1))), step = len(add(P[1], P[0], -1));
  const C = blur(P.map((_, i) => { const a = T[Math.max(0, i - 2)], b = T[Math.min(n - 1, i + 2)], w = Math.min(n - 1, i + 2) - Math.max(0, i - 2); return add([0, 0, 0], add(b, a, -1), 1 / (w * step)); }), 2);
  const V = new Float64Array(n); V[0] = v0;
  for (let i = 1; i < n; i++) { const f = [C[i][0] * V[i - 1] ** 2, C[i][1] * V[i - 1] ** 2 + G, C[i][2] * V[i - 1] ** 2]; V[i] = Math.sqrt(Math.max(vmin ** 2, V[i - 1] ** 2 + 2 * step * K * (-G * T[i][1] - mu * len(add(f, T[i], -dot(f, T[i])))))); }
  if (bank !== null) V.fill(bank); // a queue stands here: banked for walking pace, not for a design run
  let N = P.map((_, i) => { const f = [C[i][0] * V[i] ** 2, C[i][1] * V[i] ** 2 + G, C[i][2] * V[i] ** 2], p = add(f, T[i], -dot(f, T[i])); return len(p) > G * 0.12 ? unit(p) : null; });
  for (let i = n - 2; i >= 0; i--) N[i] ??= N[i + 1]; for (let i = 1; i < n; i++) N[i] ??= N[i - 1]; // straight up or down: keep the side of the neighbour
  N = blur(N, bankSoft).map((v, i) => unit(add(v, T[i], -dot(v, T[i])))); const B = N.map((v, i) => cross(T[i], v));
  const lerpAt = (A, s) => { const x = Math.max(0, Math.min(n - 1, s / step)), i = Math.min(n - 2, Math.floor(x)); return mixv(A[i], A[i + 1], x - i); };
  return {
    name, n, step, length: step * (n - 1), P, T, C, N, B, V,
    p: (s) => lerpAt(P, s), t: (s) => unit(lerpAt(T, s)), n_: (s) => unit(lerpAt(N, s)), c: (s) => lerpAt(C, s),
    /** One rail as points: side +1 or -1, from s0 to s1, off: how far from the ball's centre (REACH for a rail). */
    rail(side, s0 = 0, s1 = step * (n - 1), every = 2, off = REACH, half = GAUGE / 2) { const k = Math.max(2, Math.round((s1 - s0) / every)), out = []; for (let i = 0; i <= k; i++) { const s = s0 + (s1 - s0) * i / k; out.push(add(add(lerpAt(P, s), unit(lerpAt(N, s)), -off), unit(lerpAt(B, s)), side * half)); } return out; },
    /** Nearest place to a point, looked for between s0 and s1. */
    near(p, s0 = 0, s1 = 1e9) { let b = 1e9, k = 0; for (let i = Math.max(0, Math.floor(s0 / step)), e = Math.min(n - 1, Math.ceil(s1 / step)); i <= e; i++) { const d = (P[i][0] - p[0]) ** 2 + (P[i][1] - p[1]) ** 2 + (P[i][2] - p[2]) ** 2; if (d < b) { b = d; k = i; } } return k * step + Math.max(-step, Math.min(step, dot(add(p, P[k], -1), T[k]))); },
  };
}

// ---- building bricks for control points
/** Level or rising arc round a vertical axis: angles in degrees from +x towards +z. */
export const turn = (cx, cz, r, a0, a1, y0, y1, k = 8, r1 = r) => Array.from({ length: k + 1 }, (_, i) => { const u = i / k, a = (a0 + (a1 - a0) * u) * DEG, q = r + (r1 - r) * u; return [cx + q * Math.cos(a), y0 + (y1 - y0) * u, cz + q * Math.sin(a)]; });
/** Loop in a vertical plane, running towards dir (-1 = -x). Teardrop: radius big at the bottom, small at the top. */
export function loop([x, y, z], { big, small, shift, dir = -1, k = 40 }) { const out = [], m = (big + small) / 2, d = (big - small) / 2; for (let i = 0; i <= k; i++) { const a = 2 * Math.PI * i / k; out.push([x + dir * (m * Math.sin(a) + d * (a / 2 + Math.sin(2 * a) / 4)), y + m * (1 - Math.cos(a)) + d * Math.sin(a) ** 2 / 2, z + shift * (i / k)]); } return out; }
/** A ramp that starts with an upward hook, so that a ball arriving the wrong way swings up and comes back. dir: the way the ramp runs. */
export function hook(x, y, z, { r, up = 72, dir, k = 7 }) { return Array.from({ length: k }, (_, i) => { const a = up * (1 - i / k) * DEG; return [x - dir * r * Math.sin(a), y + r * (1 - Math.cos(a)), z]; }); }

/** Out of the loop and round the lift, rising all the way: the height follows a smooth step, so the ball is never thrown off a crest. */
function climb(D) { const S = D.lift, B = D.b1, x0 = B.loop[0] - Math.PI * (B.shape.big - B.shape.small) / 2, z = S.z + B.orbit.r, flat = x0 - S.x, L = flat + Math.PI * B.orbit.r, n = 16; return Array.from({ length: n }, (_, i) => { const u = (i + 1) / (n + 1), l = u * L, y = B.loop[1] + (B.orbit.y1 - B.loop[1]) * u * u * (3 - 2 * u), a = Math.PI / 2 + Math.max(0, l - flat) / B.orbit.r; return l < flat ? [x0 - l, y, z] : [S.x + B.orbit.r * Math.cos(a), y, S.z + B.orbit.r * Math.sin(a)]; }); }

/** Every curve of the machine, from the numbers of the sheet. */
export function buildTracks(D) {
  const S = D.lift, a = S.az * DEG, u = [Math.cos(a), Math.sin(a)], out = (rho, y) => [S.x + u[0] * rho, y, S.z + u[1] * rho], bend = 10;
  const top = [out(S.d, S.foot), ...[0.2, 0.4, 0.6, 0.8, 0.94].map((k) => out(S.d, S.foot + (S.top - bend - S.foot) * k)), ...[0, 18, 36, 54, 72, 88].map((q) => out(S.d + bend * (1 - Math.cos(q * DEG)), S.top - bend + bend * Math.sin(q * DEG)))];
  // the return track ends in an arc that leaves the big circle and runs straight at the screw: tangent to both, so its radius follows from the two
  const r1 = D.ret.r1, q = (r1 * r1 - S.d * S.d) / (2 * r1), lead = Math.asin(q / (r1 - q)) / DEG, cx = (r1 - q) * Math.cos(a - lead * DEG), cz = (r1 - q) * Math.sin(a - lead * DEG), swing = (90 + lead) / 90;
  const T = { // order of the ball's journey
    top: makeTrack('top', [...top, ...D.top], { soft: 2.5, v0: 40, vmin: 40, bankSoft: 6 }),
    a1: makeTrack('a1', D.a1, { v0: 300 }),
    b1: makeTrack('b1', [...D.b1.drop, ...loop(D.b1.loop, D.b1.shape), ...climb(D), ...D.b1.back], { soft: 6, v0: 300, bankSoft: 11 }),
    z2: makeTrack('z2', [...hook(...D.zig[0].hook, { r: D.zig[0].r, dir: -1 }), D.zig[0].hook, ...D.zig[0].line], { soft: 3, v0: 0 }),
    z3: makeTrack('z3', [...hook(...D.zig[1].hook, { r: D.zig[1].r, dir: 1 }), D.zig[1].hook, ...D.zig[1].line], { soft: 3, v0: 0 }),
    z4: makeTrack('z4', [...hook(...D.zig[2].hook, { r: D.zig[2].r, dir: -1 }), D.zig[2].hook, ...D.zig[2].line], { soft: 3, v0: 0 }),
    c: makeTrack('c', [...hook(...D.zig[3].hook, { r: D.zig[3].r, dir: 1 }), D.zig[3].hook, ...D.zig[3].line, ...turn(D.c.x, D.c.z, D.c.r, -90, 90, D.c.y0, D.c.y1, 12), ...D.c.end], { soft: 4, v0: 0, vmin: 260 }),
    ret: makeTrack('ret', [...D.ret.start, ...turn(S.x, S.z, D.ret.r0, 100, 360 + S.az - lead - 6, D.ret.y0, D.ret.y1, 24, r1), ...[0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => { const w = a - lead * DEG + k * Math.PI / 2 * swing; return [S.x + cx + q * Math.cos(w), D.ret.y1 + (S.foot - D.ret.y1) * (0.1 + 0.9 * k), S.z + cz + q * Math.sin(w)]; })], { soft: 2.5, bank: D.ret.bank, bankSoft: 6 }),
  };
  return T;
}
