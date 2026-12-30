// Bodies that need more than a lathe or an extrusion: tubes that bend with the beam model, the hooped case, the manifold casting, the ball valve.
import * as K from '../../kit/index.js';
import { castMesh } from '../../kit/cast.js';
import { D, X, CASE, caseHalf } from './sheet.js';
import { PATH, L } from './physics.js';
const { THREE, eng, merge, lathe, xf, range, clamp, smooth, lerp, TAU, RAD } = K;

// ------------------------------------------------------------------------------------------------ the tube line in the world
/** Point of the tube axis at s (mm from the middle of the bend, negative = inlet), its direction downstream and the in-plane normal that points out of the loop. */
export function axis(s) { const q = PATH.at(Math.abs(s)), k = s < 0 ? -1 : 1; return { p: [k * q.x, D.cl + q.y], t: s < 0 ? [q.tx, -q.ty] : [q.tx, q.ty], n: [k * q.ty, -q.tx] }; }
/** Stations along the tube, closer together in the bends. */
export const stations = (n) => { const w = (s) => (Math.abs(s) > PATH.flat && Math.abs(s) < PATH.flat + PATH.arc ? 2 : 1), M = 2000, c = [0]; for (let i = 1; i <= M; i++) c.push(c[i - 1] + w((2 * (i - 0.5) / M - 1) * L)); let j = 0; return range(n, (i) => { const x = c[M] * i / (n - 1); while (j < M - 1 && c[j + 1] < x) j++; return (2 * (j + (x - c[j]) / (c[j + 1] - c[j])) / M - 1) * L; }); };

/** Pipe wall along the tube axis as one closed solid (ri = 0: a full rod, the water in it). Returns { g, s }: s[i] is the station of vertex i, for the bones. */
export function tubeSolid(z, ro, ri, S, ring) {
  const skin = (r, flip) => K.grid(S.map((s) => { const { p, n } = axis(s); return range(ring, (j) => { const a = j / ring * TAU; return [p[0] + n[0] * r * Math.cos(a), p[1] + n[1] * r * Math.cos(a), z + r * Math.sin(a)]; }); }), { closeV: true, flip });
  const end = (s, flip) => { const { p, n } = axis(s), row = (r) => range(ring, (j) => { const a = j / ring * TAU; return [p[0] + n[0] * r * Math.cos(a), p[1] + n[1] * r * Math.cos(a), z + r * Math.sin(a)]; }); return K.grid([row(ro), row(ri)], { closeV: true, flip }); };
  const W = ring + 1, two = (x) => Array(2 * W).fill(x); if (!ri) return { g: merge(skin(ro, false), end(S[0], true), end(S[S.length - 1], false)), s: [...S.flatMap((s) => Array(W).fill(s)), ...two(S[0]), ...two(S[S.length - 1])] };
  const g = merge(skin(ro, false), skin(ri, true), end(S[0], true), end(S[S.length - 1], false));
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
export const caseZ = CASE.z;
/** Points of a polyline spread out by length, and closer together where it turns (turn: mm of length that one radian counts for). */
function spread(pts, n, turn) {
  const w = [0], len = (a, b) => Math.hypot(...a.map((x, k) => b[k] - x)); for (let i = 1; i < pts.length; i++) { let bend = 0; if (i > 1) { const a = pts[i - 2], b = pts[i - 1], c = pts[i], p = len(a, b), q = len(b, c); if (p > 1e-6 && q > 1e-6) bend = Math.acos(clamp(b.reduce((t, x, k) => t + (x - a[k]) * (c[k] - x), 0) / p / q, -1, 1)); } w.push(w[i - 1] + len(pts[i - 1], pts[i]) + turn * bend); }
  let j = 0; return range(n, (i) => { const x = w[w.length - 1] * i / (n - 1); while (j < w.length - 2 && w[j + 1] < x) j++; const t = clamp((x - w[j]) / (w[j + 1] - w[j] || 1)); return [j + t, pts[j].map((a, k) => lerp(a, pts[j + 1][k], t))]; });
}
/** One half of the case in its own frame: seam plane z = 0, heights from the pipe centre line, bulging to +z. Two patches, so that every edge of the pressing is a line of the mesh:
 *  1. collar and ledge, in rows down to the crest;  2. from the crest and the seam straight to the nearest point of the recess, then flat to the middle. */
export function caseShell(nu, nv) {
  const C = CASE.collar, T = D.hoop.t, nTop = Math.round(nu * 0.34), across = range(nTop, (i) => { const u = i / (nTop - 1) * 2 - 1, a = Math.min(1, (1 - Math.abs(u)) / 0.4), k = C.a / C.x; return Math.sign(u) * (a < 1 ? 1 - k * (1 - Math.cos(a * Math.PI / 2)) : (1 - k) * Math.abs(u) / 0.6); });
  /** Outer and inner skin over a grid of [x, y]; the normals come from the height field. seam(r, i): this point lies in the seam plane. */
  const skins = (xy, seam, closeV, flip) => {
    const nor = xy.map((row) => row.map(([x, y]) => CASE.normal(x, y))), rows = xy.map((row, r) => row.map(([x, y], i) => [x, y, seam(r, i) ? 0.1 : Math.max(0.1, CASE.z(x, y))])), inside = rows.map((row, r) => row.map((p, i) => { const q = nor[r][i], s = seam(r, i); return [p[0] - q[0] * T, p[1] - (r || closeV ? q[1] * T : 0), s ? 0.1 : Math.max(0.1, p[2] - q[2] * T)]; }));
    const paint = (g, sign) => { const a = g.attributes.normal, n = xy[0].length, W = closeV ? n + 1 : n; for (let r = 0; r < xy.length; r++) for (let i = 0; i < W; i++) a.setXYZ(r * W + i, ...nor[r][i % n].map((v) => sign * v)); return g; };
    return { rows, inside, g: merge(paint(K.grid(rows, { closeV, flip }), 1), paint(K.grid(inside, { closeV, flip: !flip }), -1)) };
  };
  const crest = across.map((q) => CASE.crest(q)), levels = [0, 0.55, 0.85, 1], up = [0.25, 0.5, 0.75, 1], low = -D.hoop.ledge, wide = K.table(range(40, (i) => { const y = -D.hoop.lap - i; return [i, CASE.wide(y)]; }));
  const A = skins([...levels.map((f) => across.map((q) => { const y = lerp(-D.hoop.lap, low + 1.5, f); return [q * wide(-D.hoop.lap - y), y]; })), ...up.map((f) => across.map((q, i) => { const y = lerp(low + 1.5, crest[i][1], f); return f === 1 ? crest[i] : [q * wide(-D.hoop.lap - y), y]; }))], (r, i) => i === 0 || i === nTop - 1, false, false);
  const nSide = nu - nTop + 2, right = spread(CASE.half(160, true), (nSide + 1) >> 1, 30).map((q) => q[1]), side = [...right, ...right.slice(0, -1).reverse().map(([x, y]) => [-x, y])], rim = [...side, ...crest.slice(1, -1)], n = rim.length, inner = 9; // the last bent row lies 9 mm inside the edge of the recess
  const ends = rim.map(([x, y]) => { const [a, b, d] = CASE.near(x, y), k = (CASE.foot - inner) / d; return [a + (x - a) * k, b + (y - b) * k]; }), N = 160, U = range(N + 1, (k) => (k / N) ** 1.5), pt = (i, e) => { const x = lerp(rim[i][0], ends[i][0], e), y = lerp(rim[i][1], ends[i][1], e); return [x, y, CASE.z(x, y)]; };
  let E = rim.map((_, i) => spread(U.map((e) => pt(i, e)), nv, 26).map(([j]) => lerp(U[Math.floor(j)], U[Math.min(N, Math.floor(j) + 1)], j % 1)));
  for (let k = 0; k < 3; k++) E = E.map((_, i) => range(nv, (r) => [-1, 0, 1].reduce((t, o) => t + E[(i + o + n) % n][r] / 3, 0))); // even out between neighbours
  const B = skins([...range(nv, (r) => range(n, (i) => (r ? pt(i, E[i][r]).slice(0, 2) : rim[i]))), range(n, () => CASE.mid)], (r, i) => r === 0 && i < side.length, true, false), col = (S, i) => S.map((row) => row[i]), m = side.length;
  const g = merge(A.g, B.g, K.grid([A.rows[0], A.inside[0]], { flip: true }), K.grid([col(A.rows, 0), col(A.inside, 0)], {}), K.grid([col(A.rows, nTop - 1), col(A.inside, nTop - 1)], { flip: true }), K.grid([B.rows[0].slice(0, m), B.inside[0].slice(0, m)], { flip: true }));
  return { g, side: CASE.half(60).flatMap(([x, y], i, a) => [[x, y]]).concat(CASE.half(60).slice(0, -1).reverse().map(([x, y]) => [-x, y])), top: A.rows[0] };
}

// ------------------------------------------------------------------------------------------------ manifolds and spacer in one casting
/** Axis of the passage in the right manifold, from the flange bore to the mouth of the tube. */
export const branch = K.spline([[210, 0, 0], [184, 0, 7], [156, 0, 24], [130, -2, 34], [108, -15, D.tube.z], [102, -36, D.tube.z], [D.tube.top[0], D.tube.top[1], D.tube.z]]).points(40);
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
const near = (x, y, z) => { let m = 1e9; for (let i = 0; i < branch.length - 1; i++) { const a = branch[i], b = branch[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = clamp(((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz)), d = (x - a[0] - t * ux) ** 2 + (y - a[1] - t * uy) ** 2 + (z - a[2] - t * uz) ** 2; if (d < m) m = d; } return Math.sqrt(m); }, DIR = [0.57, -0.8217];
const toMouth = (x, y) => (x - D.tube.top[0]) * DIR[0] + (y - D.tube.top[1]) * DIR[1]; // distance past the plane across the leg where the tube is welded in
/** The Y-shaped passage of the right manifold: one bore that becomes two. */
const passage = (x, y, z, rx = Math.hypot(y, z), q = near(x, y, z)) => smin(q - D.tube.id / 2, Math.max(rx - D.pipe.id / 2, 176 - x), 10);
/** What fills that passage, 1.3 mm smaller than the bore because its mesh is coarser, up to the flange face. */
export const manifoldWater = (cell) => castMesh((p) => Math.max(passage(p[0], p[1], Math.abs(p[2])) + 1.3, Math.min(toMouth(p[0], p[1]) + 0.3, 150 - p[0]), p[0] - X.face), [[86, X.face + cell], [-90, 32], [-56, 56]], cell);
export function bodyGeo(cell) {
  const B = D.body, w = B.wall, ex = 34, flat = B.x - ex, rb = D.tube.id / 2, bore = D.pipe.id / 2, end = X.face - D.fl.len - 15, stub = 37;
  const S = K.sdf, plan = (x, z, o, ox) => { const a = ex - ox, b = B.z - o; if (x <= flat) return z - b; const X1 = (x - flat) / a, Z1 = z / b, q = Math.hypot(X1, Z1); return q < 1e-6 ? -a : (q - 1) * q / Math.hypot(X1 / a, Z1 / b) * 1; };
  const block = (p, o, r, ox = o) => { const a = plan(p[0], Math.abs(p[2]), o, ox) + r, b = Math.abs(p[1]) * (p[1] < 0 ? 0 : 1) - (B.y - o) + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
  const f = (p) => {
    const [x, y] = p, z = Math.abs(p[2]), rx = Math.hypot(y, z), q = near(x, y, z), cut = toMouth(x, y);
    const cone = Math.max(rx - lerp(50, stub, smooth(170, end, x)), 150 - x), outer = smin(block(p, 0, B.r), cone, 14), cavity = block(p, w, B.r - w, 18), /* the ends are thicker: the wall must stay wider than a cell of the mesh */ box = Math.max(outer, -cavity, -B.y - y), boss = Math.max(Math.hypot(x - 46, y - 4) - 19, B.z - 23 - p[2], p[2] - B.z + 5); // threaded bosses for the purge plugs
    const pipes = smin(Math.max(q - rb - 9, cut), Math.max(rx - bore - 7, 158 - x, x - end), 12), metal = Math.max(smin(smin(box, boss, 5), pipes, 5), x - end);
    const flow = passage(x, y, z, rx, q), top = Math.max(Math.hypot(x, z) - 17, 20 - y), purge = Math.max(Math.hypot(x - 46, y - 4) - 10.3, 40 - p[2]);
    return Math.max(metal, -flow, -top, -purge, -x);
  };
  const g = castMesh(f, [[-cell, end + cell], [-90, B.y + 4], [-B.z - 4, B.z + 4]], cell, { keep: (x) => x > 0.3 }), q = g.attributes.position; for (let i = 0; i < q.count; i++) if (q.getX(i) < 0.3) q.setX(i, 0); // the cut at x = 0 is left open and closed by the mirror image
  const prep = xf(lathe([[bore, 0.1], [stub, 0.1], ...range(8, (i) => [lerp(stub, D.pipe.od / 2, smooth(0, 1, i / 7)), 0.6 + i / 7 * 13.4]), [D.pipe.od / 2, 14.9], [bore, 14.9], [bore, 0.1]], { seg: 44, crease: 60 }), { r: [0, 0, -90], p: [end, 0, 0] }); // turned down to the pipe size: 3.9 mm of wall is too thin for the cells of the casting
  return K.both(merge(g, prep));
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
