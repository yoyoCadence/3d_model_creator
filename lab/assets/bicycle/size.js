// Road bicycle: frame geometry in millimetres, the chain roller by roller, and changing gear. No three.js here.
// x forward, y up, z to the rider's right (the side with the chain). Seen from +z the wheels turn clockwise, so angles get smaller.
export const TAU = Math.PI * 2, RAD = Math.PI / 180, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i, n));
const { sin, cos, sqrt, PI, abs, atan2, hypot, floor, round, max, min, acos } = Math;

export const D = {
  wheel: 339, tyre: 28, rim: 311, drop: 72, stay: 403.6, base: 978, stack: 544, reach: 384, head: 137, headA: 73, seatA: 74, rake: 44, crank: 172.5, stem: 100, bar: 400, q: 74,
  lift: 14, pitch: 12.7, roller: 3.85, rings: [50, 34], ringZ: [47.6, 38.8], cogs: [11, 13, 15, 17, 19, 21, 24, 28], cogZ: 59.5, cogGap: 4.8, cogT: 1.8, jockey: 11, cage: 70, links: 108,
};
export const BB = [0, D.wheel - D.drop + D.lift], REAR = [-D.stay, D.wheel + D.lift], HT = [D.reach, BB[1] + D.stack], ha = D.headA * RAD, sa = D.seatA * RAD, HD = [cos(ha), -sin(ha)], HB = [HT[0] + D.head * HD[0], HT[1] + D.head * HD[1]], FRONT = [D.base - D.stay, D.wheel + D.lift], SD = [-cos(sa), sin(sa)];
export const pr = (z) => D.pitch / 2 / sin(PI / z), cogZ = (k) => D.cogZ - D.cogGap * k, ratio = (f, r) => D.rings[f] / D.cogs[r], ROUND = TAU * D.wheel / 1000;

// ---- rear derailleur: a parallelogram that swings on a slanted axis. K: its moving knuckle, the guide pulley hangs 28 further in
const norm = (v) => { const l = hypot(...v); return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const need = (k) => pr(D.cogs[k]) + 36, y0 = -need(0), y7 = -need(7), z0 = cogZ(0), z7 = cogZ(7), chord = hypot(y7 - y0, z7 - z0);
export const RD = { L: 36, in: 28, e2: norm([0, y7 - y0, z7 - z0]), hanger: [REAR[0] + 7, REAR[1] - 28, 68] };
RD.e1 = (() => { const v = [0.94, 0, 0]; const w = cross(RD.e2, [1, 0, 0]); return norm(add(v, w, 0.22 * -1)); })();
RD.axis = cross(RD.e1, RD.e2); RD.C = (() => { const m = [REAR[0] + 9, REAR[1] + (y0 + y7) / 2, (z0 + z7) / 2 + RD.in]; return add(m, RD.e1, -sqrt(RD.L ** 2 - (chord / 2) ** 2)); })();
/** Knuckle for a chain line z: the angle of the links and where the guide pulley is. */
export function swing(z) { const s = (z + RD.in - RD.C[2]), a = RD.e1[2], b = RD.e2[2], R = RD.L * hypot(a, b), g = atan2(b, a), t = acos(clamp(s / R, -1, 1)), f = [g + t, g - t].map((x) => atan2(sin(x), cos(x))).sort((p, q) => abs(p) - abs(q))[0]; const K = add(add(RD.C, RD.e1, RD.L * cos(f)), RD.e2, RD.L * sin(f)); return { f, K, P: [K[0], K[1], K[2] - RD.in] }; }

// ---- the chain's line: arcs and straights. dir -1 clockwise, +1 counterclockwise
/** Tangent from circle a to circle b, running with the turning of both. Returns the two touching points. */
function tangent(a, b) { const dx = b.c[0] - a.c[0], dy = b.c[1] - a.c[1], d = hypot(dx, dy), t = atan2(dy, dx), k = (a.dir * a.r - b.dir * b.r) / d, q = acos(clamp(k, -1, 1)); // normal n with n·(b-a) = sa ra - sb rb
  const pick = [t + q, t - q].map((g) => { const n = [cos(g), sin(g)], p = [a.c[0] + n[0] * a.dir * a.r, a.c[1] + n[1] * a.dir * a.r], e = [b.c[0] + n[0] * b.dir * b.r, b.c[1] + n[1] * b.dir * b.r], run = [e[0] - p[0], e[1] - p[1]], fwd = -n[1] * run[0] + n[0] * run[1]; return { p, e, fwd }; }); return pick[0].fwd > pick[1].fwd ? pick[0] : pick[1]; }
const ang = (c, p) => atan2(p[1] - c[1], p[0] - c[0]);
const cw = (a, b) => (((a - b) % TAU) + TAU) % TAU, on = (C, q) => [C.c[0] + C.r * cos(q), C.c[1] + C.r * sin(q)], dot = (p) => ({ c: p, r: 0, dir: -1 });
/** The chain coming from circle `pre`, round wheel W, on to circle `post`. */
const plain = (pre, W, post, tag) => { const i = tangent(pre, W), o = tangent(W, post); return { inn: i, out: o, parts: [{ C: W, a: ang(W.c, i.e), n: cw(ang(W.c, i.e), ang(W.c, o.p)), tag }] }; };
/** The same while the chain changes over on two wheels of one axle: it already comes in on N(ew) and still goes out on O(ld). v: how far the place where it leaves or meets the larger wheel has turned since it began. */
export function change(pre, N, O, post, v) {
  const up = N.r > O.r, B = up ? N : O, s = up ? O : N, q = acos(s.r / B.r), old = plain(pre, O, post).parts[0], C = B.c;
  // where a straight line p -> e first or last meets the larger circle
  const meet = (p, e, last) => { const d = [e[0] - p[0], e[1] - p[1]], f = [p[0] - C[0], p[1] - C[1]], A = d[0] ** 2 + d[1] ** 2, h = f[0] * d[0] + f[1] * d[1], k = f[0] ** 2 + f[1] ** 2 - B.r ** 2, w = sqrt(max(0, h * h - A * k)), t = (last ? -h + w : -h - w) / A; return atan2(f[1] + d[1] * t, f[0] + d[0] * t); };
  const tIn = tangent(pre, up ? O : N), tOut = tangent(up ? O : N, post), bigIn = tangent(pre, B), bigOut = tangent(B, post), u0 = up ? meet(tIn.p, tIn.e, false) : ang(C, bigIn.e), end = up ? cw(u0, ang(C, bigOut.p)) : cw(u0, meet(tOut.p, tOut.e, true)), u = u0 - v; void old;
  // sideways the chain cannot jump either: the lone corner on the big wheel, and the place where the small one lets go, ease over
  const at = (p, q0, za, zb) => lerp(za, zb, clamp(hypot(p[0] - q0.p[0], p[1] - q0.p[1]) / hypot(q0.e[0] - q0.p[0], q0.e[1] - q0.p[1]))), len = (t) => hypot(t.e[0] - t.p[0], t.e[1] - t.p[1]), ease = (t) => smooth(0, 1, t); let kin = null, kout = null;
  const parts = []; let inn, out;
  if (up) { const a = cw(u0, ang(C, bigIn.e)) % 6; if (v > a) { inn = bigIn; parts.push({ C: B, a: ang(C, bigIn.e), n: v - a, tag: 'new' }); } else { inn = tangent(pre, dot(on(B, u))); parts.push({ C: B, a: u, n: 0, tag: 'new', z: lerp(at(on(B, u), tIn, pre.z, s.z), B.z, ease(v / a)) }); } const z = cw(u0, ang(C, tOut.p)); if (v + q < z) { parts.push({ C: s, a: u - q, n: z - v - q, tag: 'old' }); out = tOut; } else { out = tangent(dot(on(B, u)), post); const d = len(tOut), H = len(out); kout = { t: clamp(1 - d / H), dz: (s.z - lerp(B.z, post.z, clamp(1 - d / H))) * (1 - ease((v + q - z) / 0.5)) }; } }
  else { const a = cw(u0, ang(C, tIn.e)); if (v - q > a) { inn = tIn; parts.push({ C: s, a: ang(C, tIn.e), n: v - q - a, tag: 'new' }); } else { inn = tangent(pre, dot(on(B, u))); const d = len(tIn), H = len(inn), w = min(0.5, a + q); kin = { t: clamp(d / H), dz: (s.z - lerp(pre.z, B.z, clamp(d / H))) * ease((v - (a + q - w)) / w) }; } const z = cw(u0, ang(C, bigOut.p)); if (v < z) { parts.push({ C: B, a: u, n: z - v, tag: 'old' }); out = bigOut; } else { parts.push({ C: B, a: u, n: 0, tag: 'old', z: lerp(B.z, at(on(B, u), tOut, s.z, post.z), ease((v - z) / (end - z))) }); out = tangent(dot(on(B, u)), post); } }
  return { inn, out, parts, u0, end, u, kin, kout };
}
/** Whole line as points [x, y, z] about every 2 mm. S: { f, r: ring and cog; z: where the rear derailleur stands; cf, cr: { from, v } while the chain is changing over to f or r }. */
export function line(S, beta) {
  const W = swing(S.z), zg = W.P[2], G = { c: [W.P[0], W.P[1]], r: pr(D.jockey), dir: 1, z: zg }, T = { c: [W.P[0] + D.cage * cos(beta), W.P[1] + D.cage * sin(beta)], r: pr(D.jockey), dir: -1, z: zg }, ring = (i) => ({ c: BB, r: pr(D.rings[i]), dir: -1, z: D.ringZ[i] }), cog = (i) => ({ c: REAR, r: pr(D.cogs[i]), dir: -1, z: cogZ(i) });
  const F = ring(S.f), R = cog(S.r), Fo = S.cf ? ring(S.cf.from) : F, Ro = S.cr ? cog(S.cr.from) : R, pts = [], tags = [], put = (p, z, tag) => { pts.push([p[0], p[1], z]); tags.push(tag); };
  const front = S.cf ? change(Ro, F, Fo, T, S.cf.v) : plain(Ro, F, T, 'new'), rear = S.cr ? change(G, R, Ro, F, S.cr.v) : plain(G, R, F, 'new'), fIn = S.cr ? (S.cf ? front.inn : { p: rear.out.p, e: rear.out.e }) : front.inn;
  const pieces = (Q, base) => Q.parts.forEach((p, i) => { if (i) { const l = pts.at(-1), e = on(p.C, p.a); mid(l, e, p.z ?? p.C.z); } const n = p.n < 1e-6 ? 0 : max(1, Math.ceil(p.n * p.C.r / 1.6)); for (let j = 0; j <= n; j++) put(on(p.C, p.a - min(p.n, j * 1.6 / p.C.r)), p.z ?? p.C.z, base + (p.tag === 'old' ? 1 : 0)); });
  // a free run: straight from the side, and seen from above it leaves each wheel in line with it and bends over within some 45 mm (the teeth guide the plates)
  const mid = (p, e, zb, k = null) => { const za = p[2], H = hypot(e[0] - p[0], e[1] - p[1]), n = max(2, Math.ceil(H / 8)), w = min(0.5, 45 / H), g = (u) => (u < w ? u * u / (2 * w) : u > 1 - w ? 1 - w - (1 - u) ** 2 / (2 * w) : u - w / 2) / (1 - w); for (let i = 1; i < n; i++) put([lerp(p[0], e[0], i / n), lerp(p[1], e[1], i / n)], lerp(za, zb, g(i / n)) + (k ? k.dz * (i / n < k.t ? i / n / k.t : (1 - i / n) / (1 - k.t || 1)) : 0), 0); };
  // the ring's part must begin where the run from the cogs really arrives
  if (S.cr) { const a1 = ang(BB, fIn.e), p0 = front.parts[0], d = cw(a1, p0.a); front.parts[0] = { ...p0, a: a1, n: p0.n + (d > PI ? d - TAU : d) }; }
  const arcs = (C, a, b, tag) => { const sw = C.dir < 0 ? -cw(a, b) : cw(b, a), n = max(2, Math.ceil(abs(sw) * C.r / 1.6)); for (let i = 0; i <= n; i++) put(on(C, a + Math.sign(sw) * min(abs(sw), i * 1.6 / C.r)), zg, tag); };
  pieces(front, 1); const t3 = tangent(T, G), aT = ang(T.c, front.out.e); mid(pts.at(-1), front.out.e, zg, front.kout); arcs(T, aT, ang(T.c, t3.p), 5); mid(pts.at(-1), t3.e, zg); arcs(G, ang(G.c, t3.e), ang(G.c, rear.inn.p), 6); mid(pts.at(-1), on(rear.parts[0].C, rear.parts[0].a), rear.parts[0].z ?? rear.parts[0].C.z, rear.kin); pieces(rear, 3); mid(pts.at(-1), on(front.parts[0].C, front.parts[0].a), front.parts[0].z ?? front.parts[0].C.z, front.kin ?? rear.kout);
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2])); return { pts, tags, L, W, G, T, front, rear };
}
/** Lays N rollers along the line, each one pitch (measured straight, in space) from the last, starting s0 along it. */
export function lay(C, s0, N = D.links) {
  const { pts, L } = C, n = pts.length, P = (i) => pts[i % n], out = []; let i = 0; while (i < n - 2 && L[i + 1] < s0) i++; let f = (s0 - L[i]) / max(1e-9, L[i + 1] - L[i]), q = pts[i].map((v, k) => lerp(v, pts[i + 1][k], f)), turn = 0, s = s0; const p2 = D.pitch ** 2, d2 = (p) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; out.push({ p: q, tag: C.tags[i], s });
  for (let k = 1; k <= N; k++) { let j = i, g = 0; while (d2(P(j + 1)) < p2 && g++ < 400) { j++; } const a = j === i ? q : P(j), b = P(j + 1), ab = b.map((v, m) => v - a[m]), aq = a.map((v, m) => v - q[m]), A = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2, B = aq[0] * ab[0] + aq[1] * ab[1] + aq[2] * ab[2], E = aq[0] ** 2 + aq[1] ** 2 + aq[2] ** 2 - p2, t = A < 1e-12 ? 0 : (-B + sqrt(max(0, B * B - A * E))) / A; q = a.map((v, m) => v + ab[m] * t); if (j >= n) { j -= n; turn++; } const la = j === i && a !== P(j) ? null : L[j]; s = turn * C.total + (la === null ? s + t * sqrt(A) : la + t * sqrt(A)); i = j; out.push({ p: q, tag: C.tags[i], s }); } return out;
}
const close = (C) => { const n = C.pts.length, a = C.pts[n - 1], b = C.pts[0]; C.total = C.L[n - 1] + hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); return C; };
/** Chain on its wheels. th: how far the crank has gone (clockwise); it holds the chain by the teeth of ring `hold`. Finds the angle of the cage that uses up the whole chain. n: teeth gone by since th = 0. */
export const OFF = { ring: [0, 0], cog: D.cogs.map(() => 0) };
export function chain(S, th, guess = -80 * RAD, hold = S.f) {
  const old = S.cf && hold !== S.f, tooth = TAU / D.rings[hold], f = (b) => {
    const C = close(line(S, b)), k = C.front.parts.findIndex((p) => p.tag === (old ? 'old' : 'new')), P = C.front.parts[k], a0 = P.a, d = a0 - (OFF.ring[hold] - th), n = floor(d / tooth), s0 = (d - n * tooth) * P.C.r; let base = 0; if (k > 0 || P.C.z !== C.pts[0][2]) { const i = C.tags.indexOf(old ? 2 : 1); base = C.L[i]; } const o = lay(C, (base + s0) % C.total); return { C, o, n: n + 0, e: o[D.links].s - o[0].s - C.total };
  };   // e > 0: the line is too short for the chain
  let b0 = guess, r0 = f(b0), b1 = guess + 0.003, r1 = f(b1); for (let i = 0; i < 14 && abs(r1.e) > 5e-5; i++) { let b = b1 - r1.e * (b1 - b0) / (r1.e - r0.e || 1e-9); b = clamp(b, b1 - 0.35, b1 + 0.35); b0 = b1; r0 = r1; b1 = b; r1 = f(b1); } return { beta: b1, rollers: r1.o.slice(0, D.links), C: r1.C, err: r1.e, n: r1.n };
}

// ---- where the chain can change over so that its rollers fall into the teeth of both wheels (real cogs have ramps at such places)
const memo = new Map();
/** How far, in mm along the rim, the rollers miss the gaps of the old wheel when the chain meets the larger wheel at angle a of that pair. */
export function miss(zn, zo, dz, a) {
  const up = zn > zo, N = pr(zn), O = pr(zo), q = acos(min(N, O) / max(N, O)), aN = up ? a : a + q, aO = up ? a - q : a, pts = [], push = (r, x, z) => pts.push([r * cos(x), r * sin(x), z]), tN = TAU / zn, g0 = Math.ceil(aN / tN) * tN + tN;
  for (let x = g0; x > aN; x -= 0.03) push(N, x, 0); push(N, aN, 0); const from = pts.at(-1), to = [O * cos(aO), O * sin(aO), dz]; for (let i = 1; i < 6; i++) pts.push(from.map((v, k) => lerp(v, to[k], i / 6))); for (let i = 0; i < 40; i++) push(O, aO - i * 0.03, dz);
  let j = 0, p = pts[0], last = null; for (let n = 0; n < 24; n++) { while (j < pts.length - 2 && hypot(...pts[j + 1].map((v, k) => v - p[k])) < D.pitch) j++; if (j >= pts.length - 2) break; let l = 0, h = 1; const A = j === 0 && n === 0 ? pts[0] : pts[j]; for (let i = 0; i < 24; i++) { const m = (l + h) / 2, t = A.map((v, k) => lerp(v, pts[j + 1][k], m)); if (hypot(...t.map((v, k) => v - p[k])) < D.pitch) l = m; else h = m; } p = A.map((v, k) => lerp(v, pts[j + 1][k], l)); if (p[2] === dz || abs(p[2] - dz) < 1e-6) last = p; if (last) { const x = atan2(last[1], last[0]), t = TAU / zo, e = x / t; return (e - round(e)) * t * O; } } return 9;
}
/** Good places for a pair, as angles that turn with the wheels. */
export function ramps(zn, zo, dz) { const k = `${zn},${zo}`; if (memo.has(k)) return memo.get(k); const all = range(240, (i) => { const a = i * TAU / 240; return { a, m: miss(zn, zo, dz, a) }; }), good = all.filter((x, i) => abs(x.m) < 0.15 && abs(x.m) <= abs(all[(i + 1) % 240].m) && abs(x.m) <= abs(all[(i + 239) % 240].m)); const out = good.length ? good : [all.reduce((p, x) => (abs(x.m) < abs(p.m) ? x : p))]; memo.set(k, out); return out; }

// ---- riding. th crank, psi cogs, phi wheel: all clockwise and never reset
export const start = (f = 0, r = 3) => { const S = { f, r, z: cogZ(r), zf: D.ringZ[f], cf: null, cr: null, hold: f, th: 0, psi: 0, phi: 0, w: 0, K: 0, beta: -80 * RAD, wf: f, wr: r, n: 0 }; const c = chain(S, 0, S.beta, S.hold); S.beta = c.beta; S.n = c.n; S.psi = phase(S, c); S.phi = 0; return S; };
/** Angle of the cogs, read from the rollers that sit on them. */
export function phase(S, c, near = S.psi) { const old = S.cr && S.cr.v < c.C.rear.end / 2, tag = old ? 4 : 3, i = old ? S.cr.from : S.r, o = c.rollers.filter((x) => x.tag === tag), m = o[floor(o.length / 2)]; if (!m) return near; const t = TAU / D.cogs[i], a = -ang(REAR, m.p), k = round((near - a) / t); return a + k * t; }
const passed = (list, a, b) => { let best = null; for (const { a: g } of list) { const k = Math.ceil((a - g) / TAU), x = g + k * TAU; if (x >= a && x < b && (best === null || x < best)) best = x; } return best; };
/** One small step: w = speed of the crank, rad/s; f, r = the gear asked for; brake 0..1. */
export function ride(S, dt, w, f = S.wf, r = S.wr, brake = 0) {
  S.wf = clamp(f, 0, 1); S.wr = clamp(r, 0, 7); S.th += w * dt; const nr = S.cr || S.cf ? S.r : S.r + Math.sign(S.wr - S.r), nf = S.cr || S.cf ? S.f : S.wf, tz = cogZ(S.cr ? S.r : nr), tf = D.ringZ[S.cf ? S.f : nf]; S.z += clamp(tz - S.z, -30 * dt, 30 * dt); if (S.wr === S.r || S.cf) S.zf += clamp(tf - S.zf, -40 * dt, 40 * dt);
  const go = w * dt * D.rings[S.hold] / D.cogs[S.cr ? S.cr.from : S.r]; if (S.cf) S.cf.v = max(S.cf.v, S.cf.u0 + S.th - S.cf.hit); if (S.cr) S.cr.v = max(S.cr.v, S.cr.u0 + S.psi + go - S.cr.hit);   // the corner of the chain rides on one fixed tooth
  let c = chain(S, S.th, S.beta, S.hold); if (S.cr) S.cr.u0 = c.C.rear.u0; if (S.cf) S.cf.u0 = c.C.front.u0; { const a = S.cr && S.cr.v >= c.C.rear.end, b = S.cf && S.cf.v >= c.C.front.end && S.hold === S.f; if (a) S.cr = null; if (b) S.cf = null; if (a || b) c = chain(S, S.th, S.beta, S.hold); } S.beta = c.beta; S.n = c.n; const was = S.psi; S.psi = phase(S, c, was + w * dt * D.rings[S.hold] / D.cogs[S.cr && S.cr.v < c.C.rear.end / 2 ? S.cr.from : S.r]); const dp = S.psi - was;
  if (S.cf) { const mid = S.cf.v > c.C.front.end / 2; if (mid && S.hold !== S.f) rehold(S, c, S.f); }
  else if (!S.cr && nr !== S.r && abs(S.z - tz) < 0.02 && w > 0) { const t = { ...S, r: nr, cr: { from: S.r, v: 0 } }, u0 = line(t, S.beta).rear.u0, hit = passed(ramps(D.cogs[nr], D.cogs[S.r], cogZ(S.r) - cogZ(nr)), u0 + was, u0 + S.psi); if (hit !== null) { S.cr = { from: S.r, v: max(1e-6, u0 + S.psi - hit), u0, hit }; S.r = nr; } }
  else if (!S.cr && nf !== S.f && nr === S.r && abs(S.zf - tf) < 0.02 && w > 0) { const t = { ...S, f: nf, cf: { from: S.f, v: 0 } }, u0 = line(t, S.beta).front.u0, hit = passed(ramps(D.rings[nf], D.rings[S.f], D.ringZ[S.f] - D.ringZ[nf]), u0 + S.th - w * dt, u0 + S.th); if (hit !== null) { S.cf = { from: S.f, v: max(1e-6, u0 + S.th - hit), u0, hit }; const o = S.hold; S.f = nf; S.hold = o; } }
  const drive = w > 1e-6 ? dp / dt : 0; S.w = max(drive, S.w - (0.25 + S.w * 0.05) * dt - brake * 14 * dt, 0); if (S.w < 0.02 && drive <= 0) S.w = 0; S.phi += S.w * dt; return S;
}
/** The chain is now held by the teeth of another ring: keep the number of every link. */
function rehold(S, c, to) { const n = D.links, a = c.rollers, b = chain({ ...S }, S.th, S.beta, to), p = b.rollers[floor(n / 2)].p; let k = 0, m = 1e9; a.forEach((x, i) => { const d = hypot(x.p[0] - p[0], x.p[1] - p[1]); if (d < m) { m = d; k = i; } }); S.K += (k - c.n) - (floor(n / 2) - b.n); S.hold = to; S.n = b.n; S.beta = b.beta; }
/** Number of the link at place i of the list. */
export const linkAt = (S, n, i) => (((i - n + S.K) % D.links) + D.links) % D.links;
export const speed = (S) => S.w * D.wheel * 3.6 / 1000;                             // km/h
