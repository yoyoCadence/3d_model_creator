// Bodies that need more than a lathe or an extrusion: tubes that bend with the beam model, the hooped case, the manifold casting, the ball valve.
import * as K from '../../kit/index.js';
import { castMesh } from '../../kit/cast.js';
import { D, X, caseHalf } from './sheet.js';
import { PATH, L } from './physics.js';
const { THREE, eng, merge, lathe, xf, range, clamp, smooth, lerp, TAU, RAD } = K;

// ------------------------------------------------------------------------------------------------ the tube line in the world
/** Point of the tube axis at s (mm from the middle of the bend, negative = inlet), its direction downstream and the in-plane normal that points out of the loop. */
export function axis(s) { const q = PATH.at(Math.abs(s)), k = s < 0 ? -1 : 1; return { p: [k * q.x, D.cl + q.y], t: s < 0 ? [q.tx, -q.ty] : [q.tx, q.ty], n: [k * q.ty, -q.tx] }; }
/** Stations along the tube, closer together in the bends. */
export const stations = (n) => { const w = (s) => (Math.abs(s) > PATH.flat && Math.abs(s) < PATH.flat + PATH.arc ? 2 : 1), M = 2000, c = [0]; for (let i = 1; i <= M; i++) c.push(c[i - 1] + w((2 * (i - 0.5) / M - 1) * L)); let j = 0; return range(n, (i) => { const x = c[M] * i / (n - 1); while (j < M - 1 && c[j + 1] < x) j++; return (2 * (j + (x - c[j]) / (c[j + 1] - c[j])) / M - 1) * L; }); };

/** Pipe wall along the tube axis as one closed solid. Returns { g, s }: s[i] is the station of vertex i, for the bones. */
export function tubeSolid(z, ro, ri, S, ring) {
  const skin = (r, flip) => K.grid(S.map((s) => { const { p, n } = axis(s); return range(ring, (j) => { const a = j / ring * TAU; return [p[0] + n[0] * r * Math.cos(a), p[1] + n[1] * r * Math.cos(a), z + r * Math.sin(a)]; }); }), { closeV: true, flip });
  const end = (s, flip) => { const { p, n } = axis(s), row = (r) => range(ring, (j) => { const a = j / ring * TAU; return [p[0] + n[0] * r * Math.cos(a), p[1] + n[1] * r * Math.cos(a), z + r * Math.sin(a)]; }); return K.grid([row(ro), row(ri)], { closeV: true, flip }); };
  const g = merge(skin(ro, false), skin(ri, true), end(S[0], true), end(S[S.length - 1], false)), W = ring + 1;
  return { g, s: [...S.flatMap((s) => Array(W).fill(s)), ...S.flatMap((s) => Array(W).fill(s)), ...Array(2 * W).fill(S[0]), ...Array(2 * W).fill(S[S.length - 1])] };
}
/** A wire that runs along the tube at distance d from its axis, turned by angle a (0 = outside of the loop, 90 = front). path: [[s, d, a], …]; then loose points [x, y, z] may follow. */
export function wire(z, path, loose, r = 0.95) {
  const pts = [], st = []; path.forEach(([s, d, a], i) => { const q = path[i + 1], n = q ? Math.max(4, Math.round(Math.abs(q[0] - s) / 10)) : 1; for (let k = 0; k < n; k++) { const u = k / n, S = q ? lerp(s, q[0], u) : s, e = q ? lerp(d, q[1], smooth(0, 1, u)) : d, b = (q ? lerp(a, q[2], smooth(0, 1, u)) : a) * RAD, { p, n: m } = axis(S); pts.push([p[0] + m[0] * e * Math.cos(b), p[1] + m[1] * e * Math.cos(b), z + e * Math.sin(b)]); st.push(S); } });
  const end = st[st.length - 1]; if (loose) { const c = K.spline([pts[pts.length - 1], ...loose]); for (let k = 1; k <= 14; k++) { pts.push(c(k / 14)); st.push(Math.sign(end) * L); } } // the free end hangs in the still air of the spacer
  const ring = 6, g = K.sweep(pts, { r, ring, raw: true }); return { g, s: [...st.flatMap((s) => Array(ring + 1).fill(s)), ...Array(ring + 2).fill(st[0]), ...Array(ring + 2).fill(st[st.length - 1])] };
}

/** Bones side by side along one tube (not one after the other: each gets its place straight from the beam model). */
export function bones(name, z, n) {
  const S = range(n, (i) => (2 * i / (n - 1) - 1) * L), list = S.map((s, i) => { const b = new THREE.Bone(), { p } = axis(s); b.name = `${name}_${i}`; b.position.set(p[0], p[1], z); return b; });
  const g = new THREE.Group(); g.name = `${name}_bones`; g.add(...list); g.updateMatrixWorld(true); return { S, list, group: g, skeleton: new THREE.Skeleton(list), rest: list.map((b) => b.position.clone()) };
}
/** Hangs a body with known stations on those bones, shared between the two nearest. */
export function onBones({ g, s }, material, B, name) {
  const N = g.attributes.position.count, si = new Uint16Array(N * 4), sw = new Float32Array(N * 4), n = B.S.length; if (s.length !== N) throw new Error(`${name}: ${s.length} stations for ${N} vertices`);
  for (let i = 0; i < N; i++) { const x = clamp((s[i] / L + 1) / 2 * (n - 1), 0, n - 1), a = Math.min(n - 2, Math.floor(x)); si[i * 4] = a; si[i * 4 + 1] = a + 1; sw[i * 4] = 1 - (x - a); sw[i * 4 + 1] = x - a; }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const m = new THREE.SkinnedMesh(g, material); m.name = name; m.bind(B.skeleton, new THREE.Matrix4()); m.frustumCulled = false; return m;
}

// ------------------------------------------------------------------------------------------------ the case
const HR = D.hoop.r, line = range(90, (i) => { const s = (L + 0) * i / 89, q = PATH.at(s); return [q.x, q.y]; }); line.push([line[89][0] - 0.57 * 130, line[89][1] + 0.82 * 130]);
/** Distance to the tube axis (right half) and on which side of it: inside the loop or outside. */
function toLine(x, y) { let best = 1e9, side = 1; const X0 = Math.abs(x); for (let i = 0; i < line.length - 1; i++) { const [ax, ay] = line[i], bx = line[i + 1][0] - ax, by = line[i + 1][1] - ay, t = clamp(((X0 - ax) * bx + (y - ay) * by) / (bx * bx + by * by)), dx = X0 - ax - t * bx, dy = y - ay - t * by, d = Math.hypot(dx, dy); if (d < best) { best = d; side = bx * dy - by * dx; } } return [best, side > 0]; }
const smax = (a, b, k) => { const h = clamp(0.5 + 0.5 * (a - b) / k); return lerp(b, a, h) + k * h * (1 - h); };
const rimPts = caseHalf(70), rimDist = (x, y) => { let b = 1e9; const X0 = Math.abs(x); for (let i = 0; i < rimPts.length - 1; i++) { const [ax, ay] = rimPts[i], bx = rimPts[i + 1][0] - ax, by = rimPts[i + 1][1] - ay, t = clamp(((X0 - ax) * bx + (y - ay) * by) / (bx * bx + by * by)); b = Math.min(b, Math.hypot(X0 - ax - t * bx, y - ay - t * by)); } return b; };
const LAP = { x: D.body.x + 3, a: 37, z: D.body.z + 3 }; // the top edge laps over the body: straight front, elliptic ends in plan
/** Height of the case skin above the seam plane at a point of the front view (y from the pipe centre line). Towards the middle the hoop runs out in a sloping flank: a pressed sheet has no vertical walls. */
export function caseZ(x, y) {
  const [d, inside] = toLine(x, y), c = Math.sqrt(Math.max(0, HR * HR - d * d)), knee = HR * 0.85, flank = HR * 0.5268 - (d - knee) * 1.614, hoop = inside ? smax(d < knee ? c : flank, D.hoop.web, 18) : c, u = clamp((LAP.x - Math.abs(x)) / LAP.a), lap = LAP.z * Math.sqrt(1 - (1 - u) ** 2);
  const dr = rimDist(x, y), low = smooth(-76, -150, y), edge = Math.sqrt(Math.max(0, 1 - (1 - clamp(dr / 46)) ** 2)), w = smooth(-64, -130, y); return lerp(lap * lerp(1, edge, smooth(-64, -84, y)), hoop * lerp(edge, 1, low), w);
}
/** One half of the case in its own frame: seam plane z = 0, heights from the pipe centre line, bulging to +z. Points run from the rim to the middle of the web, close together at the rim where the wall is steep. */
export function caseShell(nu, nv) {
  const right = K.even(rimPts, Math.round(nu * 0.36)), side = [...right, ...right.slice(0, -1).reverse().map(([x, y]) => [-x, y])], nTop = nu - side.length;
  const top = range(nTop, (i) => { const u = (i + 1) / (nTop + 1) * 2 - 1, a = Math.min(1, (1 - Math.abs(u)) / 0.3); /* round the elliptic corner first, then straight across */ const x = a < 1 ? LAP.x - LAP.a * (1 - Math.cos(a * Math.PI / 2)) : (LAP.x - LAP.a) * (Math.abs(u) / 0.7); return [Math.sign(u) * x, -D.hoop.lap]; });
  const rim = [...side, ...top], C = [0, -255], at = (p, i, e) => { const x = lerp(p[0], C[0], e), y = lerp(p[1], C[1], e); return [x, y, e === 0 && i < side.length ? 0.1 : Math.max(0.1, caseZ(x, y))]; };
  // walk from the rim to the middle and set the rows at equal steps along the skin, so the steep parts get their share; then even the steps out between neighbours, or a corner of the rim shows as a scratch
  let E = rim.map((p, i) => { const N = 120, q = range(N + 1, (k) => at(p, i, (k / N) ** 1.6)), s = [0]; for (let k = 1; k <= N; k++) s.push(s[k - 1] + Math.hypot(...[0, 1, 2].map((a) => q[k][a] - q[k - 1][a]))); let j = 0; return range(nv + 1, (r) => { const w = s[N] * r / nv; while (j < N - 1 && s[j + 1] < w) j++; return ((j + clamp((w - s[j]) / (s[j + 1] - s[j] || 1))) / N) ** 1.6; }); });
  for (let k = 0; k < 6; k++) E = E.map((_, i) => range(nv + 1, (r) => [-2, -1, 0, 1, 2].reduce((t, o) => t + E[(i + o + nu) % nu][r] / 5, 0)));
  const rows = rim.map((p, i) => E[i].map((e) => at(p, i, e))), fn = (u, v) => rows[Math.round(u * nu) % nu][Math.round(v * nv)];
  return { g: K.shell((a, b) => fn(b, a), nv, nu, D.hoop.t, { closeV: true }), side: side.map(([x, y]) => [x, y, 0]), top: [side[side.length - 1], ...top, side[0]].map(([x, y]) => [x, y, caseZ(x, y)]) };
}

// ------------------------------------------------------------------------------------------------ manifolds and spacer in one casting
/** Axis of the passage in the right manifold, from the flange bore to the mouth of the tube. */
export const branch = K.spline([[210, 0, 0], [184, 0, 7], [156, 0, 24], [130, -2, 34], [108, -15, D.tube.z], [102, -36, D.tube.z], [D.tube.top[0], D.tube.top[1], D.tube.z]]).points(40);
export function bodyGeo(cell) {
  const B = D.body, w = B.wall, ex = 34, flat = B.x - ex, dir = [0.57, -0.8217], rb = D.tube.id / 2, bore = D.pipe.id / 2, neck = D.pipe.od / 2, end = X.face - D.fl.len;
  const S = K.sdf, plan = (x, z, o, ox) => { const a = ex - ox, b = B.z - o; if (x <= flat) return z - b; const X1 = (x - flat) / a, Z1 = z / b, q = Math.hypot(X1, Z1); return q < 1e-6 ? -a : (q - 1) * q / Math.hypot(X1 / a, Z1 / b) * 1; };
  const block = (p, o, r, ox = o) => { const a = plan(p[0], Math.abs(p[2]), o, ox) + r, b = Math.abs(p[1]) * (p[1] < 0 ? 0 : 1) - (B.y - o) + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
  const near = (x, y, z) => { let m = 1e9; for (let i = 0; i < branch.length - 1; i++) { const a = branch[i], b = branch[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = clamp(((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz)), d = (x - a[0] - t * ux) ** 2 + (y - a[1] - t * uy) ** 2 + (z - a[2] - t * uz) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
  const f = (p) => {
    const [x, y] = p, z = Math.abs(p[2]), rx = Math.hypot(y, z), q = near(x, y, z), cut = (x - D.tube.top[0]) * dir[0] + (y - D.tube.top[1]) * dir[1]; // plane across the leg at the mouth
    const cone = Math.max(rx - lerp(50, neck, smooth(172, end - 6, x)), 150 - x), outer = smin(block(p, 0, B.r), cone, 14), cavity = block(p, w, B.r - w, 18), /* the ends are thicker: the wall must stay wider than a cell of the mesh */ box = Math.max(outer, -cavity, -B.y - y), boss = Math.max(Math.hypot(x - 46, y - 4) - 16, 52 - p[2], p[2] - 70); // threaded bosses for the purge plugs
    const pipes = smin(Math.max(q - rb - 7.5, cut), Math.max(rx - bore - 7, 158 - x, x - end), 12), metal = Math.max(smin(smin(box, boss, 5), pipes, 5), x - end);
    const flow = smin(q - rb, Math.max(rx - bore, 176 - x), 10), top = Math.max(Math.hypot(x, z) - 17, 20 - y), purge = Math.max(Math.hypot(x - 46, y - 4) - 10.3, 40 - p[2]);
    return Math.max(metal, -flow, -top, -purge, -x);
  };
  const g = castMesh(f, [[-cell, end + cell], [-90, B.y + 4], [-B.z - 4, B.z + 4]], cell, { keep: (x) => x > 0.3 }), q = g.attributes.position; for (let i = 0; i < q.count; i++) if (q.getX(i) < 0.3) q.setX(i, 0); return merge(g, K.mirrorX(g)); // the cut at x = 0 is left open and closed by the mirror image
}

// ------------------------------------------------------------------------------------------------ ball valve, bore along x, stem up
export function valveBody(cell) {
  const V = D.valve, F = D.fl, h = V.f2f / 2, r0 = [[0, V.r], [22, V.r], [44, 44], [60, 41], [70, 41]], barrel = K.table(r0), smin = (a, b, k) => { const q = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - q * q * k / 4; };
  const f = ([x, y, z]) => {
    const a = Math.abs(x), r = Math.hypot(y, z), n = Math.hypot(x, z), bolt = Math.hypot(Math.abs(y) - F.bc / 2 * Math.SQRT1_2, Math.abs(z) - F.bc / 2 * Math.SQRT1_2);
    const disc = Math.max(r - F.od / 2, a - (h - 1.6), h - F.t - a), face = Math.max(r - F.rf / 2, a - h, h - 6 - a), tube = Math.max(r - barrel(Math.min(a, 70)), a - 80), neck = Math.max(n - 19, y - 78, -y), pad = Math.max(n - 25, 74 - y, y - 84);
    const metal = Math.min(smin(smin(tube, disc, 9), neck, 9), face, pad);
    const seat = Math.max(r - 36.4, a - 34), room = Math.hypot(a * 0.98, r) - (V.ball + 2.4), hole = Math.min(Math.max(r - V.port, -1e9), seat < 0 && a > 22 ? seat : 1e9, room, Math.max(n - 7.2, 30 - y), Math.max(n - 12, 58 - y));
    return Math.max(metal, -hole, -(Math.max(bolt - F.hole / 2, 55 - a)));
  };
  return castMesh(f, [[-h - cell, h + cell], [-F.od / 2 - cell, 88], [-F.od / 2 - cell, F.od / 2 + cell]], cell);
}
/** Ball with a through port along x. */
export const ballGeo = (n) => { const R = D.valve.ball, r = D.valve.port - 0.2, x = Math.sqrt(R * R - r * r); return xf(merge(lathe(range(17, (i) => { const y = -x + 2 * x * i / 16; return [Math.sqrt(R * R - y * y), y]; }), { seg: n, crease: 60 }), lathe([[r, x], [r, -x]], { seg: n })), { r: [0, 0, 90] }); };

// ------------------------------------------------------------------------------------------------ small things
/** Plate across a leg with two holes, made flat in x-z and turned to stand square on the tubes. */
export function bracePlate(z, w, hold, t, hole, seg) {
  const r = w / 2, out = K.roundPoly([[-r, -z - hold], [r, -z - hold], [r, z + hold], [-r, z + hold]], 15, 6); return xf(K.extrude(out, t, { bevel: 0.7, holes: [K.circlePts(hole, seg, 0, z).reverse(), K.circlePts(hole, seg, 0, -z).reverse()] }), { r: [90, 0, 0] });
}
/** Magnet cup, open side towards +y; bottom at y = 0. [outer r, inner r, length, bottom]; the magnet and its pole piece (radius pr) stand in the middle. */
export const cupGeo = ([R, r, h, b], seg) => lathe([[0, 0], [R - 0.8, 0], [R, 0.8], [R, h - 0.6], [R - 0.6, h], [r + 0.4, h], [r, h - 0.4], [r, b], [0, b]], { seg });
export const magnetGeo = ([, , h, b], pr, seg) => lathe([[0, b + 0.1], [pr, b + 0.1], [pr, h - 8], [0, h - 8]], { seg });
export const poleGeo = ([, , h], pr, seg) => lathe([[0, h - 7.9], [pr, h - 7.9], [pr, h - 2.4], [pr - 0.8, h - 1.6], [0, h - 1.6]], { seg });
/** Coil bobbin: a hollow former with a flange at the root and the winding near the tip, axis y, root at y = 0. */
export const bobbinGeo = ([R, r, h], root, seg) => lathe([[0, 0], [root, 0], [root, 2.4], [R - 2.2, 2.4], [R - 2.2, h - 17], [R, h - 17], [R, h - 15.6], [R - 2.2, h - 15.6], [R - 2.2, h - 1.6], [R, h - 1.6], [R, h], [r, h], [r, 2.4], [0, 2.4]], { seg });
export const windingGeo = ([R, , h], seg) => lathe([[R - 2.1, h - 15.5], [R - 0.3, h - 15.5], ...range(12, (i) => [R - 0.3 - (i % 2 ? 0.28 : 0), h - 15.2 + i * 1.12]), [R - 0.3, h - 1.7], [R - 2.1, h - 1.7], [R - 2.1, h - 15.5]], { seg, crease: 50 });
/** Stud with ring-shaped threads near both ends (a real helix on 16 studs costs 70 000 triangles and nobody can tell). Axis y, centred. */
export function studGeo(d, len, plain, pitch, seg) {
  const r = d / 2, h = len / 2, p = [[0, -h], [r - 1.3, -h], [r, -h + 1.3]]; for (let y = -h + 1.4; y < h - 1.4 - pitch * 0.4; y += pitch) if (Math.abs(y + pitch / 2) > plain / 2) p.push([r - 1.1, y + 0.05], [r, y + pitch * 0.5]); p.push([r, h - 1.3], [r - 1.3, h], [0, h]);
  return lathe(p, { seg, crease: 80 });
}
/** Lever stop: a pin of radius 3 on radius 21 at angle `at` (seen from above, lever open = 0), and the hub outline whose two shoulders meet it when the valve is open and when it is shut. */
export const STOP = { at: 225, r: 21, pin: 3 };
export function leverOutline() {
  const a = Math.asin((STOP.pin + 0.1) / STOP.r) / RAD, arc = (r, from, to, k) => range(k, (i) => { const q = lerp(from, to, i / (k - 1)) * RAD; return [r * Math.cos(q), r * Math.sin(q)]; });
  return [[80, 12], [21.9, 12], ...arc(25, 34, STOP.at - a, 22), ...arc(17.4, STOP.at - a, STOP.at + 90 + a, 14), ...arc(25, STOP.at + 90 + a, 331, 3), [21.9, -12], [80, -12]];
}
