// Shapes of everything in and around the pot. The trap itself is only a skin over the formulas of size.js.
import * as K from '../../kit/index.js';
import { D, TAU, RAD, TRAP, TEETH, LEAVES, FLY, ANT, along, reach, thick, bend, line, point, frame, rib, stalk, wing, inPlant, unit, sub, cross, lerp, clamp, smooth, range } from './size.js';
const { THREE, lathe, merge, sweep, grid, xf, mat4 } = K, { sin, cos, abs, hypot, min, max, PI } = Math;
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);

// ---------------------------------------------------------------- lobes
/** Both faces of a lobe and its edges, in the trap's own frame. uv = (q along the edge, w outwards). */
export function lobe(state, side, nq, nw, scale = 1) {
  const Q = range(nq + 1, (i) => i / nq), W = range(nw + 1, (j) => (j / nw) ** 0.9), F = Q.map((q) => { const s = along(q), l = line(state, s); return W.map((w) => ({ p: point(state, s, w, side, l, scale), s, w })); });
  const inner = grid(F.map((r) => r.map((f) => f.p)), { flip: side < 0, uv: (u, v, p) => [u, v] }), uvs = (g, r0 = 0) => { const a = g.attributes.uv; for (let i = 0; i <= nq; i++) for (let j = 0; j <= nw; j++) a.setXY(r0 + i * (nw + 1) + j, Q[i], W[j]); return g; }; uvs(inner);
  // which way does the inner face look? towards the other lobe when shut; the skin is pushed the other way
  const N = inner.attributes.normal, look = (() => { const i = Math.floor(nq / 2) * (nw + 1) + Math.floor(nw / 2), f = frame(state, along(0.5), W[Math.floor(nw / 2)], side); return N.getX(i) * f.face[0] + N.getY(i) * f.face[1] + N.getZ(i) * f.face[2]; })();
  if (look < 0) { const x = inner.index.array; for (let k = 0; k < x.length; k += 3) [x[k + 1], x[k + 2]] = [x[k + 2], x[k + 1]]; for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; }
  const under = F.map((r, i) => r.map((f, j) => { const k = i * (nw + 1) + j, t = thick(f.s, f.w) * scale; return [f.p[0] - N.getX(k) * t, f.p[1] - N.getY(k) * t, f.p[2] - N.getZ(k) * t]; })), outer = uvs(grid(under, { flip: side > 0 === look > 0 ? false : true }));
  { const M = outer.attributes.normal, k = Math.floor(nq / 2) * (nw + 1) + Math.floor(nw / 2); if (M.getX(k) * N.getX(k) + M.getY(k) * N.getY(k) + M.getZ(k) * N.getZ(k) > 0) { const x = outer.index.array; for (let i = 0; i < x.length; i += 3) [x[i + 1], x[i + 2]] = [x[i + 2], x[i + 1]]; for (let i = 0; i < M.array.length; i++) M.array[i] *= -1; } }
  // the rounded rim: from the inner face over the edge to the outer one, all the way round
  const loop = [...range(nw + 1, (j) => [0, j]), ...range(nq - 1, (i) => [i + 1, nw]), ...range(nw + 1, (j) => [nq, nw - j])], rim = loop.map(([i, j]) => { const a = F[i][j].p, b = under[i][j], i2 = clamp(i, 1, nq - 1), inn = F[i2][max(0, j - 1)].p, o = unit(add(sub(a, inn), i === 0 || i === nq ? sub(F[i][j].p, F[i === 0 ? 1 : nq - 1][j].p) : [0, 0, 0])), h = hypot(...sub(a, b)) / 2, c = add(a, b).map((v) => v / 2), n = unit(sub(a, b)); return range(5, (k) => { const t = k / 4 * PI; return add(add(c, n, h * cos(t)), o, h * sin(t) * 0.9); }); });
  const e = grid(rim), uv = e.attributes.uv; loop.forEach(([i, j], r) => { for (let k = 0; k < 5; k++) uv.setXY(r * 5 + k, Q[i], W[j]); }); fixOut(e, F[Math.floor(nq / 2)][Math.floor(nw / 2)].p);
  return { inner, outer, edge: e };
}
/** Turns a thin strip so that it faces away from a point. */
function fixOut(g, c) { const p = g.attributes.position, n = g.attributes.normal; let s = 0; for (let i = 0; i < p.count; i += 5) { const k = i + 2; s += (p.getX(k) - c[0]) * n.getX(k) + (p.getY(k) - c[1]) * n.getY(k) + (p.getZ(k) - c[2]) * n.getZ(k); } if (s < 0) { const x = g.index.array; for (let k = 0; k < x.length; k += 3) [x[k + 1], x[k + 2]] = [x[k + 2], x[k + 1]]; for (let i = 0; i < n.array.length; i++) n.array[i] *= -1; } }

/** The frame a tooth grows in at q: the edge, turned by the tooth angle of the state. */
export function root(state, q, side, scale = 1) { const s = along(q), f = frame(state, s, 1, side, scale), a = bend(state, s).tooth * RAD, out = add(f.out.map((v) => v * cos(a)), f.face, -sin(a)); return { p: add(f.p, f.face, -thick(s, 1) * scale / 2), out, on: f.on, face: unit(cross(out, f.on).map((v) => v * -side)) }; }
/** All teeth of one lobe: tapering, a little flattened, tips curling in. uv.x = q. */
export function teeth(state, side, scale = 1, ring = 7, rows = 8) {
  return merge(...TEETH.at[side > 0 ? 0 : 1].map((t, k) => { const f = root(state, t.q, side, scale), L = t.len * scale, r0 = 0.62 * scale * lerp(0.75, 1, t.len / TRAP.tooth), lean = sin(k * 2.4) * 0.05; const g = grid(range(rows, (i) => { const u = i / (rows - 1), y = lerp(-0.35 * scale, L, u), r = i === rows - 1 ? 0 : r0 * (1 - u) ** 0.62 * (1 + 0.55 * (1 - smooth(0, 0.16, u))), c = add(add(add(f.p, f.out, y), f.face, L * 0.12 * u * u), f.on, L * lean * u); return range(ring, (j) => { const a = TAU * j / ring; return add(add(c, f.on, r * cos(a)), f.face, r * 0.66 * sin(a)); }); }), { closeV: true }); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, t.q, 1); return K.orient(g); }));
}
/** Trigger hair, root at the origin, along +y. It bends at a joint just above its foot. */
export const hair = (s = 1) => merge(lathe([[0, -0.3], [0.3, -0.3], [0.26, 0.12], [0.13, 0.34], [0, 0.34]].map(([r, y]) => [r * s, y * s]), { seg: 10, crease: 60 }), lathe([[0, 0.3], [0.12, 0.34], [0.17, 0.5], [0.1, 1.3], [0, TRAP.hair]].map(([r, y]) => [r * s, y * s]), { seg: 10, crease: 60 }));
/** The thick rib under the hinge. */
export const ribBody = (scale = 1) => { const n = 22; return sweep(range(n + 1, (i) => { const r = rib(i / n); return [0, (r.u - 0.72) * scale, r.a * scale]; }), { r: (t) => scale * lerp(1.45, 0.62, t ** 1.6), ring: 12 }); };

/** A whole trap that never moves, in the plant's frame. */
export function stillTrap(L) {
  const M = seatMatrix(L), out = { inner: [], outer: [], teeth: [], hairs: [] }, k = L.size, nq = L.young ? 12 : 26, nw = L.young ? 5 : 10;
  for (const side of [1, -1]) { const g = lobe(L.state, side, nq, nw); out.inner.push(g.inner); out.outer.push(g.outer, g.edge); out.teeth.push(teeth(L.state, side, 1, 5, 6)); if (!L.young) for (const [s, w] of TRAP.hairs) { const f = frame(L.state, s, w, side); out.hairs.push(xf(hair(), { p: f.p }).applyMatrix4(turnTo(f.p, f.face))); } }
  void k; out.rib = [ribBody()]; return Object.fromEntries(Object.entries(out).map(([n, l]) => [n, l.length ? merge(...l).applyMatrix4(M) : null]));
}
const turnTo = (p, up) => { const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...up)), a = new THREE.Vector3(...p); return new THREE.Matrix4().makeTranslation(a).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(a.clone().negate())); };
export const seatMatrix = (L) => { const f = stalk(L, 1), v = (a) => new THREE.Vector3(...a); return new THREE.Matrix4().makeBasis(v(f.side), v(f.up), v(f.on)).scale(new THREE.Vector3(L.size, L.size, L.size)).setPosition(v(f.p)); };

// ---------------------------------------------------------------- leaf stalks
/** Winged stalk: a leaf blade with a soft keel below and a wavy rim. */
export function stalkBody(L, nq = 40, nv = 9) {
  const wave = (q, v, sd) => 0.5 * sin(q * 17 + sd + (v > 0 ? 1.6 : 0)) * smooth(0.12, 0.6, q) * v * v * (L.wide / 8);
  return K.orient(grid(range(nq + 1, (i) => { const q = i / nq, f = stalk(L, q), b = wing(L, q), tip = q > 0.93 ? 1 : 0, put = (x, y) => add(add(f.p, f.side, x), f.up, y); void tip; const lift = (v) => b * 0.2 * abs(v) ** 1.5 + wave(q, v, L.az); const th = 0.34, keel = lerp(1.7, 1.25, q) * (L.young ? 0.6 : 1); return [...range(nv, (j) => { const v = -1 + 2 * j / (nv - 1); return put(v * b, lift(v) + (abs(v) === 1 ? 0 : th * 0.5) - 0.5 * smooth(0.96, 1, q)); }), ...range(nv - 2, (j) => { const v = 1 - 2 * (j + 1) / (nv - 1); return put(v * b, lift(v) - th - keel * Math.exp(-((v * b / 1.5) ** 2))); })]; }), { closeV: true, uv: (u, v) => { const k = v * (2 * nv - 2); return [k <= nv - 1 ? k / (nv - 1) : 1 - (k - nv + 1) / (nv - 1), u]; } }));
}

// ---------------------------------------------------------------- pot, saucer, ground
const P = D.pot, SA = D.saucer, rAt = (y) => lerp(P.r0, P.r1, (y - P.y0) / (P.rim.y - P.y0));
/** Clay is thrown on a wheel: the picture goes round once and up by height. */
const round = (g) => { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getY(i), (p.getY(i) + hypot(p.getX(i), p.getZ(i)) * 0.35) / 82); return g; };
export const pot = () => round(lathe([[P.hole, P.y0 + 3.6], [P.hole, P.y0], [P.r0 - 1.2, P.y0], [P.r0, P.y0 + 1.2], [P.r1, P.rim.y], [P.rim.r - 1, P.rim.y], [P.rim.r, P.rim.y + 1], [P.rim.r + 0.3, P.y1 - 2.2], [P.rim.r - 1.6, P.y1], [P.rim.r - 3.4, P.y1], [P.rim.r - 4.6, P.y1 - 1.6], [P.rim.r - 5, P.rim.y + 2], [rAt(P.rim.y) - P.wall, P.rim.y - 1], [P.r0 - P.wall + 0.6, P.y0 + 4.4], [P.r0 - P.wall - 0.6, P.y0 + 3.6], [P.hole, P.y0 + 3.6]], { seg: 88, crease: 40 }));
export const saucer = () => round(lathe([[0, 0], [SA.r - 6, 0], [SA.r - 4.5, 0.8], [SA.r, SA.h - 1], [SA.r - 0.6, SA.h], [SA.r - 1.8, SA.h], [SA.r - 2.6, SA.h - 1], [SA.r - 6.6, SA.floor + 0.8], [SA.r - 8, SA.floor - 0.02], [0, SA.floor - 0.02]], { seg: 88, crease: 40 }));
export const water = () => lathe([[P.r0 + (SA.water - P.y0) * 0.18 + 0.2, SA.water], [SA.r - 4.05, SA.water]].reverse(), { seg: 72 });
export const ground = (r) => { const R = P.rim.r - 5.3; return D.soil.y + D.soil.dome * (1 - (r / R) ** 2); };
/** The body of peat, with a hollow just large enough for the stem. */
export function soil() { const R = P.rim.r - 5.3, B = D.bulb, top = range(10, (i) => { const r = lerp(R, 0, i / 9); return [r, ground(r)]; }), hole = range(17, (i) => { const y = lerp(B.y0 - 0.4, B.y1 + 0.4, i / 16); return [i === 0 || i === 16 ? 0 : bulbR(clamp(y, B.y0 + 0.2, B.y1)) + 0.4, y]; }), o = lathe([[0, P.y0 + 4], [P.r0 - P.wall - 1, P.y0 + 4], [P.r0 - P.wall + 0.2, P.y0 + 5], [rAt(P.rim.y) - P.wall - 0.4, P.rim.y - 1], [R, P.rim.y + 2.2], ...top], { seg: 72, crease: 50 }), i = lathe(hole.reverse(), { seg: 40, crease: 60 }); return K.boxUV(merge(o, i), 60); }
const bulbR = (y) => { const B = D.bulb, t = clamp((y - B.y0) / (B.y1 - B.y0)); return B.r * sin(PI * clamp(0.02 + t * 0.86)) ** 0.7; };
/** White underground stem, in overlapping scales; the leaves come out of its top. */
export function bulb() { const B = D.bulb, core = lathe(range(19, (i) => { const y = lerp(B.y0, B.y1, i / 18); return [i === 0 || i === 18 ? 0 : bulbR(y) * 0.86, y]; }), { seg: 30, crease: 60 }); const scale = (a, y0, y1, w) => K.shell((u, v) => { const y = lerp(y0, y1, u), h = w * sin(PI * clamp(0.12 + u * 0.88)) ** 0.8 * (v - 0.5) * 2, r = bulbR(y) * (0.9 + 0.08 * (1 - abs(v * 2 - 1))) + 0.05; return [r * cos(a + h), y, r * sin(a + h)]; }, 10, 7, 0.4); return merge(core, ...range(11, (i) => K.orient(scale(i * 2.4, B.y0 + 1 + i * 0.7, B.y0 + 11 + i * 0.62, 0.75)))); }
export const roots = () => { const n = K.rng(8); return merge(...range(9, (i) => { const a = i / 9 * TAU + n() * 0.5, L = 24 + n() * 12, r0 = 3 + n() * 3; return sweep(range(9, (k) => { const u = k / 8, r = min(20, r0 + 13 * u ** 0.7), b = a + sin(u * 5 + i) * 0.35 * u; return [r * cos(b), D.bulb.y0 + 2 - L * u, r * sin(b)]; }), { r: (t) => lerp(0.75, 0.25, t), ring: 7, seg: 22 }); })); };

const pal = ['#7f9440', '#a3ad55', '#c2b562', '#a9683f', '#6d8a3a'].map((h) => new THREE.Color(h));
/** One head of peat moss: a star of small leaves, three storeys, on a short stem. Vertex colours: pale in the middle. */
export function mossHead() {
  const parts = []; for (const [n, r, y, dr, w, tw] of [[8, 3.7, 0.5, -1.2, 1.15, 0], [8, 2.9, 1.5, -0.6, 1, 0.5], [6, 1.9, 2.3, 0.1, 0.9, 0.2], [4, 1, 2.8, 0.7, 0.8, 0]]) for (let i = 0; i < n; i++) { const a = TAU * (i + tw) / n, g = grid(range(4, (k) => { const u = k / 3, x = lerp(0.1, r, u), h = y + 1.1 * sin(u * PI * 0.7) + dr * u * u, b = [0.42, 0.62, 0.5, 0.03][k] * w; return [[x, h, -b], [x, h + 0.3 * sin(u * PI), 0], [x, h, b]]; })); parts.push(xf(g, { r: [0, a / RAD, 0] })); }
  return K.tint(merge(...parts), (p) => { const t = clamp(hypot(p[0], p[2]) / 3.6); return new THREE.Color('#8f8a5e').lerp(new THREE.Color('#ffffff'), smooth(0.1, 0.75, t)).lerp(new THREE.Color('#f4e9b8'), smooth(0.7, 1, t) * 0.5); });
}
/** Does a leaf stalk pass low over this spot? */
const under = (x, z, r, top) => LEAVES.some((L) => range(40, (i) => i / 40).some((q) => { const f = stalk(L, q); return hypot(f.p[0] - x, f.p[2] - z) < wing(L, q) + r && f.p[1] - 2.4 < top; }));
/** Where the heads stand: a loose packing over the ground that leaves the stalks and the label alone. */
export function mossAt() {
  const n = K.rng(21), R = P.rim.r - 5.3, list = [], T = D.tag; let guard = 0;
  while (list.length < 210 && guard++ < 9000) { const s = 0.85 + n() * 0.5, r = (R - 3.75 * s) * Math.sqrt(n()), a = n() * TAU, x = r * cos(a), z = r * sin(a); if (r < 6) continue; if (abs(x - T.x) < T.w / 2 + 3.6 * s && abs(z - T.z) < 1 + 3.6 * s) continue; if (list.some((q) => hypot(q.x - x, q.z - z) < 2.05 * (q.s + s) * 0.66)) continue; const y = ground(r) - 0.5;
    if (under(x, z, 2.4 * s, y + 3.4 * s)) continue; list.push({ x, y, z, s, a: n() * TAU, c: pal[Math.floor(n() * n() * pal.length)].clone().offsetHSL((n() - 0.5) * 0.02, 0, (n() - 0.5) * 0.06), tx: (n() - 0.5) * 24, tz: (n() - 0.5) * 24 }); }
  return list;
}
export const grit = () => { const g = new THREE.IcosahedronGeometry(1.25, 1), p = g.attributes.position, n = K.noise(3); for (let i = 0; i < p.count; i++) { const k = 1 + n(p.getX(i), p.getY(i), p.getZ(i)) * 0.4; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k); } g.computeVertexNormals(); return K.soften(K.merge(g), 60); };
export const gritAt = (moss) => { const n = K.rng(77), R = P.rim.r - 7, out = []; let k = 0; while (out.length < 34 && k++ < 4000) { const r = R * Math.sqrt(n()), a = n() * TAU, x = r * cos(a), z = r * sin(a); if (r < 7 || moss.some((q) => hypot(q.x - x, q.z - z) < 1.7 * q.s + 1) || out.some((q) => hypot(q[0] - x, q[2] - z) < 2.4) || under(x, z, 1.6, ground(r) + 1.6) || (abs(x - D.tag.x) < 10.5 && abs(z - D.tag.z) < 2.4)) continue; out.push([x, ground(r) + 0.35, z, 0.6 + n() * 0.5, n() * 360]); } return out; };
const tagShape = () => { const T = D.tag; return [[-T.w / 2, T.h - 2], [-T.w / 2 + 2, T.h], [T.w / 2 - 2, T.h], [T.w / 2, T.h - 2], [T.w / 2, 26], [1, 0], [-1, 0], [-T.w / 2, 26]].reverse(); };
export const tag = () => xf(K.extrude(tagShape(), D.tag.t, { bevel: 0.2 }), { p: [D.tag.x, D.tag.y, D.tag.z] });
export const tagFace = () => { const T = D.tag, w = T.w - 1.4, h = 30, g = new THREE.PlaneGeometry(w, h); return xf(K.merge(g), { p: [T.x, T.y + T.h - 1 - h / 2, T.z + T.t / 2 + 0.31] }); };

// ---------------------------------------------------------------- visitors: nose to +z, feet on y = 0
const egg = (r, p, seg = 18, t = 0) => xf(K.ball(1, seg), { s: r, p, r: [t, 0, 0] });
export function fly() {
  const s = FLY.stand, c = (h) => new THREE.Color(h), body = K.tint(merge(egg([1.02, 0.98, 1.45], [0, s + 0.55, 0.55], 24), egg([0.85, 0.72, 0.6], [0, s + 0.72, -0.75], 14), xf(lathe([[0, -2], [0.45, -1.85], [0.95, -1.2], [1.18, -0.2], [1.08, 0.9], [0.6, 1.6], [0, 1.8]], { seg: 24, crease: 60 }), { r: [90, 0, 0], p: [0, s + 0.38, -1.9] })), (p) => { const x = p.x ?? p[0], y = p.y ?? p[1], z = p.z ?? p[2]; if (z > -0.8) { const st = smooth(0.35, 0.6, abs(Math.sin(x * 5.2))); return c('#24262a').lerp(c('#7d8288'), y > s + 0.6 ? st * 0.75 : 0.35); } return c('#17191d').lerp(c('#8d8a72'), smooth(0.2, 0.9, 0.5 + 0.5 * sin(z * 5.4)) * 0.65); });
  const head = merge(egg([0.92, 0.82, 0.62], [0, s + 0.5, 2.3], 18), xf(K.cyl(0.2, 0.7, { seg: 10 }), { p: [0, s - 0.75, 2.45] }), egg([0.36, 0.16, 0.3], [0, s - 0.8, 2.5], 12), ...[-1, 1].map((k) => sweep([[k * 0.16, s + 0.62, 2.84], [k * 0.2, s + 0.42, 3.08], [k * 0.24, s + 0.12, 3.12]], { r: 0.08, ring: 6, seg: 5 })));
  const eyes = merge(...[-1, 1].map((k) => egg([0.5, 0.66, 0.56], [k * 0.62, s + 0.62, 2.36], 18))), foot = [[2.4, 2.5], [2.9, -0.1], [2.2, -3]], hip = [1.25, 0.45, -0.25];
  const bristle = range(16, (i) => { const x = ((i % 4) - 1.5) * 0.42, z = 1.35 - Math.floor(i / 4) * 0.62, y = s + 0.55 + 0.96 * Math.sqrt(max(0, 1 - (x / 1.02) ** 2 - ((z - 0.55) / 1.45) ** 2)); return sweep([[x, y - 0.05, z], [x * 1.15, y + 0.42, z - 0.32]], { r: (t) => lerp(0.035, 0.008, t), ring: 4, seg: 2 }); });
  const legs = merge(...[-1, 1].flatMap((k) => foot.map(([fx, fz], i) => sweep([[k * 0.5, s, hip[i]], [k * (0.5 + fx * 0.32), s + 0.55, lerp(hip[i], fz, 0.35)], [k * fx * 0.78, 0.55, lerp(hip[i], fz, 0.75)], [k * fx, 0.09, fz], [k * (fx + 0.42), 0.08, fz + (i === 0 ? 0.3 : -0.25)]], { r: (t) => lerp(0.2, 0.06, t), ring: 7, seg: 16 }))), ...bristle);
  return { body, head, eyes, legs };
}
/** One wing lying back along the body, hinge at the origin; k = side. */
const WING = [[0, 0], [0.75, -0.6], [1.5, -2], [1.75, -3.4], [1.45, -4.9], [0.75, -5.7], [0.1, -5.5], [-0.25, -4.2], [-0.35, -2.4], [-0.22, -0.8]];
export function wingOf(k) { const o = K.even(WING, 40, true).map(([x, z]) => [k * x, 0.05 * sin(z * 1.4), z]), mid = [k * 0.55, 0.02, -2.9], skin = grid([o, o.map((p) => add(p, sub(mid, p), 0.5)), o.map(() => mid)], { closeV: true }), v = (l) => sweep(l.map(([x, z]) => [k * x, 0.02, z]), { r: (t) => lerp(0.07, 0.03, t), ring: 5, seg: 14 }); return { skin, veins: merge(v([[0, 0], [0.75, -0.6], [1.5, -2], [1.75, -3.4], [1.45, -4.9], [0.75, -5.7]]), v([[0, -0.1], [0.6, -1.5], [0.95, -3.2], [0.9, -5.3]]), v([[0, -0.1], [0.2, -1.8], [0.35, -3.6], [0.3, -5.4]]), v([[0.62, -1.6], [0.25, -2]]), v([[0.95, -3.3], [0.35, -3.7]])) }; }
export function ant() { const s = ANT.stand; return { body: merge(egg([0.3, 0.29, 0.36], [0, s + 0.1, 1.15], 14), egg([0.2, 0.22, 0.42], [0, s + 0.06, 0.38], 12), egg([0.09, 0.12, 0.12], [0, s + 0.02, -0.16], 8), egg([0.36, 0.36, 0.6], [0, s + 0.12, -0.8], 16)), legs: merge(...[-1, 1].flatMap((k) => [...[[1.1, 1.1], [1.3, 0.1], [1.15, -1.1]].map(([x, z], i) => sweep([[k * 0.12, s, 0.62 - i * 0.24], [k * x * 0.5, s + 0.38, lerp(0.38, z, 0.45)], [k * x, 0.04, z]], { r: 0.05, ring: 5, seg: 8 })), sweep([[k * 0.1, s + 0.2, 1.42], [k * 0.38, s + 0.5, 1.75], [k * 0.5, s + 0.2, 2.15]], { r: 0.04, ring: 5, seg: 8 })])) }; }
/** A dry stem of grass to touch the hairs with: tip at the origin, rising along +y. */
export const straw = () => merge(sweep([[0, 0, 0], [0.4, 14, 0], [1.6, 34, 0], [4.2, 62, 0]], { r: (t) => lerp(0.32, 0.8, t ** 0.5), ring: 9, seg: 24 }), xf(K.ball(1.05, 10), { p: [1.1, 27, 0], s: [1, 0.6, 1] }));
void inPlant; void reach; void mat4;
