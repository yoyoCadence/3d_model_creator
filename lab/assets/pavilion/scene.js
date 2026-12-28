// The little world on the turntable: hexagonal tea pavilion, crane, paper boats, lotus. Every function returns a group standing on y = 0.
import * as K from '../../kit/index.js';
import { D } from './sheet.js';
import { facets } from './parts.js';
const { xf, merge, mesh, group, range, lerp, clamp, TAU } = K;
const hex = (r, a0 = 0) => range(6, (i) => [r * Math.cos(a0 + i * TAU / 6), r * Math.sin(a0 + i * TAU / 6)]);

/** One roof as a function: v runs round the hexagon, u from the top (0) to the eave (1). Corners reach out and turn up. */
const R0 = 0.9, EAVE = 14.3, RISE = 9.6, OUT = 10.9;
function roof(u, v, lift = 0) {
  const a = v * TAU, q = ((a / (TAU / 6)) % 1 + 1) % 1, side = Math.cos(Math.PI / 6) / Math.cos((q - 0.5) * TAU / 6), corner = Math.abs(q - 0.5) * 2; // corner: 1 on a hip, 0 in the middle of a side
  const r = lerp(R0, OUT * side + 0.9 * corner ** 6 * u ** 5, u ** 0.92), y = EAVE + RISE * (1 - u) ** 1.75 + 2.5 * corner ** 3.4 * u ** 5;
  return [r * Math.cos(a), y + lift, r * Math.sin(a)];
}
export function pavilion(M, n) {
  const g = group(), P = D.tea, col = hex(7.6), rail = [], post = [];
  g.add(mesh(merge(K.mould(K.roundPoly(hex(P.r), 0.5, 2), [[-0.3, 0], [0, 0.25], [0, 1.2], [-0.35, 1.5]]), K.mould(K.roundPoly(hex(P.r - 1.1), 0.4, 2), [[0, 1.55], [0, 2.5], [-0.3, 2.8]]), ...[0, 1].map((k) => xf(K.box(3.4, 0.9 - k * 0.1, 1.2, 0.12), { r: [0, -30, 0], p: [(9.6 - k * 1.1) * Math.cos(TAU / 12), 0.5 + k * 0.95, (9.6 - k * 1.1) * Math.sin(TAU / 12)] }))), M.stone));
  // columns with a base stone and a carved bracket; railings on five sides, the sixth is the way in
  const column = K.lathe([[0, 2.7], [0.85, 2.7], [0.85, 3.1], [0.52, 3.35], [0.5, 13.1], [0.78, 13.5], [0.78, 13.9], [0, 13.9]], { seg: n(12, 6) });
  g.add(K.instances(column, M.red, col.map(([x, z]) => K.mat4({ p: [x, 0, z] })), 'Columns'));
  const bar = (a, b, y, w) => { const d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...d); return xf(K.box(L, w, w * 0.8), { r: [0, -Math.atan2(d[1], d[0]) / K.RAD, 0], p: [(a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2] }); };
  range(6, (i) => { const a = col[i], b = col[(i + 1) % 6]; post.push(bar(a, b, 13.2, 0.62), bar(a, b, 12.1, 0.3)); for (const k of [0.25, 0.5, 0.75]) post.push(xf(K.box(0.22, 0.9, 0.2), { p: [lerp(a[0], b[0], k), 12.65, lerp(a[1], b[1], k)] })); if (i === 0) return; rail.push(bar(a, b, 5.4, 0.42), bar(a, b, 3.5, 0.3)); for (let k = 1; k < 7; k++) rail.push(xf(K.box(0.2, 1.9, 0.2), { p: [lerp(a[0], b[0], k / 7), 4.4, lerp(a[1], b[1], k / 7)] })); });
  g.add(mesh(merge(...rail, ...post), M.red));
  // roof: a real shell, tile ribs that follow its slope, six gilt hips that curl up, knob
  const nu = n(16, 7), nv = n(24, 6) * 6; g.add(mesh(K.shell((u, v) => roof(u, v), nu, nv, 0.42, { closeV: true, flip: true }), M.roof));
  const ribs = range(6, (s) => range(9, (k) => { const v = (s + (k + 0.5) / 9) / 6; return K.sweep(range(8, (i) => roof(lerp(0.2 + 0.32 * Math.abs(k - 4) / 4, 1, i / 7), v, 0.1)), { r: 0.24, seg: n(9, 4), ring: 5 }); })).flat(); g.add(mesh(merge(...ribs), M.roof));
  const hips = range(6, (s) => { const p = range(12, (i) => roof(lerp(0.04, 1, i / 11), s / 6, 0.22)), e = p[11], a = s * TAU / 6; return K.sweep([...p, [e[0] + 0.9 * Math.cos(a), e[1] + 0.95, e[2] + 0.9 * Math.sin(a)], [e[0] + 0.9 * Math.cos(a), e[1] + 1.9, e[2] + 0.9 * Math.sin(a)]], { r: (t) => 0.42 - 0.22 * t * t, seg: n(26, 10), ring: n(8, 5) }); });
  const edge = K.sweep(range(72, (i) => roof(1, i / 72, 0.02)), { r: 0.24, closed: true, seg: n(120, 36), ring: 6 });
  const knob = K.lathe([[0, 23.4], [1.5, 23.4], [1.7, 23.9], [1.2, 24.4], [0.6, 24.7], [0.95, 25.2], [1.0, 25.6], [0.6, 26.1], [0.32, 26.5], [0.12, 27.1], [0, 27.2]], { seg: n(20, 8) }); g.add(mesh(merge(...hips, edge, knob), M.gilt));
  g.add(mesh(xf(K.cyl(8.4, 0.35, { seg: 6 }), { p: [0, 13.95, 0] }), M.dark)); // ceiling
  // tea table: round top on one foot, pot with spout and handle, two cups
  const pot = merge(K.lathe([[0, 6], [0.8, 6], [1.35, 6.5], [1.4, 7], [0.9, 7.6], [0.55, 7.7], [0.3, 7.85], [0.22, 8.15], [0, 8.2]], { seg: n(18, 8) }), K.sweep([[1.2, 6.7, 0], [1.9, 7, 0], [2.15, 7.6, 0]], { r: (t) => 0.3 - 0.13 * t, seg: 8, ring: 6 }), K.sweep([[-1.1, 7.4, 0], [-1.95, 7.5, 0], [-1.9, 6.7, 0], [-1.2, 6.5, 0]], { r: 0.15, seg: 10, ring: 5 })), cup = K.lathe([[0, 6], [0.35, 6], [0.62, 6.75], [0.52, 6.75], [0.3, 6.2], [0, 6.2]], { seg: 12 });
  g.add(mesh(K.lathe([[0, 2.8], [1.6, 2.8], [1.5, 3.1], [0.5, 3.4], [0.45, 5.3], [1, 5.6], [2.9, 5.65], [3, 5.85], [2.9, 6], [0, 6]], { seg: n(24, 10) }), M.dark), mesh(merge(pot, xf(cup.clone(), { p: [1.4, 0, 1.6] }), xf(cup, { p: [-0.9, 0, 1.9] })), M.white));
  // lanterns under the six corners: ribbed paper, gilt caps, a tassel
  const lamp = K.surface((u, v) => { const y = lerp(-1.5, 1.5, u), r = (0.52 + 0.92 * Math.sqrt(Math.max(0, 1 - (y / 1.72) ** 2))) * (1 - 0.05 * Math.abs(Math.cos(v * TAU * 5))); return [r * Math.cos(v * TAU), y, r * Math.sin(v * TAU)]; }, n(9, 5), n(30, 10), { closeV: true, flip: true }), cap = merge(...[-1.62, 1.38].map((y) => xf(K.cyl(0.62, 0.26, { seg: 10 }), { p: [0, y, 0] })), xf(K.cyl(0.07, 1.6, { seg: 5 }), { p: [0, 1.6, 0] }), xf(K.lathe([[0, 0], [0.12, 0], [0.26, -1.15], [0, -1.15]].reverse(), { seg: 7 }), { p: [0, -1.6, 0] }));
  const at = hex(9.7).map(([x, z]) => K.mat4({ p: [x, 11.5, z] })); g.add(K.instances(K.orient(lamp), M.lamp, at, 'Lanterns'), K.instances(cap, M.gilt, at, 'LanternCaps')); return g;
}

/** Crane facing +x on one leg. Returns the nodes that move: body (pivot at the hip), wings and their outer halves. */
export function crane(M, n) {
  const hip = [0, 9.6, 0], root = group(), body = group(); body.position.set(...hip); root.add(body); const L = (p) => p.map((v, i) => v - hip[i]);
  // stations along the bird: x, y, half height, half width
  const S = [[-6.6, 9.7, 0.12, 0.2], [-5, 10, 0.75, 0.8], [-2.6, 10.6, 1.65, 1.6], [0, 11.3, 2.15, 1.95], [2.1, 12.3, 1.95, 1.7], [3.3, 13.7, 1.25, 1.15], [3.5, 15.3, 0.78, 0.74], [3.2, 17, 0.6, 0.58], [3.5, 18.7, 0.58, 0.56], [4.4, 19.75, 0.82, 0.68], [5.5, 19.75, 0.55, 0.45], [6.2, 19.5, 0.22, 0.2]], f = K.spline(S);
  const ring = (t) => { const [x, y, a, b] = f(t), p = f(Math.max(0, t - 0.01)), q = f(Math.min(1, t + 0.01)), l = Math.hypot(q[0] - p[0], q[1] - p[1]), tx = (q[0] - p[0]) / l, ty = (q[1] - p[1]) / l; return range(n(22, 10), (j) => { const w = TAU * j / n(22, 10), c = Math.cos(w), s = Math.sin(w); return L([x - ty * a * c, y + tx * a * c, b * s]); }); };
  const skin = K.loft(range(n(64, 24), (i, N) => ring(i / (N - 1))), { linear: true }), white = '#f6f3ea', black = '#1b1c20', red = '#c42a20';
  K.tint(skin, ([x, y0]) => { const y = y0 + hip[1]; if (y > 19.95 && x > 3.6 && x < 5.2) return red; if (y > 14.4 && y < 19.6 && x < 4.4) return black; if (y > 18.4 && x >= 4.4 && y < 19.35) return black; return white; }); body.add(mesh(skin, M.bird));
  const bill = K.sweep([[5.9, 19.6, 0], [7.4, 19.3, 0], [9.2, 18.85, 0]].map(L), { r: (t) => 0.3 * (1 - t) + 0.05, seg: 10, ring: 7 }), eye = [1, -1].map((s) => xf(K.ball(0.16, 8), { p: L([5, 19.9, s * 0.58]) })); body.add(mesh(bill, M.horn), mesh(merge(...eye), M.ink));
  // legs: the standing one holds the push rod, the other is folded
  root.add(mesh(merge(K.sweep([[0.15, 0, 0.5], [0.05, 5, 0.45], [0, 10.2, 0.3]], { r: (t) => 0.27 + 0.1 * Math.exp(-(((t - 0.5) / 0.07) ** 2)) + 0.25 * t ** 6, seg: n(24, 8), ring: 7 }), ...[-0.5, 0, 0.5].map((a) => K.sweep([[0.15, 0.2, 0.5], [0.15 + 1.5 * Math.cos(a), 0.14, 0.5 + 1.5 * Math.sin(a)]], { r: (t) => 0.2 - 0.1 * t, seg: 3, ring: 5 }))), M.ink));
  body.add(mesh(K.sweep([[0.6, 10, -0.7], [2.2, 8.1, -0.75], [3.7, 7.1, -0.75], [2.9, 5.9, -0.75], [1.4, 4.9, -0.75], [0.7, 4.7, -0.75]].map(L), { r: (t) => 0.3 - 0.12 * t, seg: n(22, 8), ring: 6 }), M.ink));
  // feather: a thin blade with a slight curl, root at the origin, pointing to -x
  const feather = (len, w, curl = 0.05) => { const o = range(17, (i) => { const a = Math.PI * i / 16; return [-len * (0.5 - 0.5 * Math.cos(a)), w / 2 * Math.sin(a) ** 0.7]; }), g = K.extrude([...o, ...o.slice(1, -1).reverse().map(([x, y]) => [x, -y])], 0.14, { bevel: 0.03, bevelSeg: 1 }); return K.warp(xf(g, { r: [90, 0, 0] }), ([x, y, z]) => [x, y - curl * x * x / len, z], 30); };
  body.add(mesh(merge(...range(7, (i) => xf(feather(5.6 - 0.5 * Math.abs(i - 3), 1.2, 0.09), { r: [(i - 3) * 9, (i - 3) * 8, 12], p: L([-3.4, 10.9 - 0.06 * Math.abs(i - 3), (i - 3) * 0.3]) }))), M.ink)); // the drooping black plumes
  const wings = [1, -1].map((s) => {
    const inner = group(), outer = group(); inner.position.set(...L([1.3, 12.6, 1.35 * s])); outer.position.set(-0.4, 0, 6 * s); inner.add(outer); body.add(inner); const flip = (g) => (s > 0 ? g : xf(g, { s: [1, 1, -1] }));
    const arm = (z0, z1, c0, c1) => K.loft(range(6, (i) => { const u = i / 5, z = lerp(z0, z1, u), c = lerp(c0, c1, u) * (u > 0.99 ? 0.5 : 1); return range(14, (j) => { const a = TAU * j / 14; return [-c * 0.28 + c * 0.5 * Math.cos(a), 0.34 * Math.sin(a) * (1 - 0.45 * u), z]; }); }), { linear: true });
    // two layers on the inner half (black secondaries under white coverts), primaries fanned out on the outer half
    inner.add(mesh(flip(merge(arm(-0.6, 6.2, 3.8, 3), ...range(8, (i) => xf(feather(4.1, 1.35), { p: [-0.9, 0.12, 0.2 + i * 0.8], r: [0, 5 - i * 2, 0] })))), M.bird1), mesh(flip(merge(...range(8, (i) => xf(feather(6.6 - 0.1 * i, 1.35), { p: [-1, -0.08, 0.2 + i * 0.82], r: [0, 6 - i * 3, 0] })))), M.ink));
    outer.add(mesh(flip(merge(arm(-0.3, 4.6, 2.9, 1.3), ...range(8, (i) => { const u = i / 7; return xf(feather(lerp(6.4, 7.6, u), 1.25, 0.03), { p: [-0.5 - 0.1 * u, -0.02 - 0.03 * i, lerp(0.3, 4.4, u)], r: [0, -lerp(2, 74, u ** 1.15), 0] }); }), ...range(6, (i) => { const u = i / 5; return xf(feather(3.4, 1.1), { p: [-0.6, 0.14, lerp(0.2, 4, u)], r: [0, -lerp(0, 58, u), 0] }); }))), M.bird1));
    return { s, inner, outer };
  });
  const set = (k) => { for (const w of wings) { w.inner.rotation.set(-w.s * lerp(0.42, 0.98, k), 0, 0); w.outer.rotation.set(-w.s * lerp(-0.12, 0.32, k), 0, 0); } body.rotation.z = lerp(0.03, -0.07, k); body.position.y = hip[1] + 0.35 * k; }; // k: how far the rod is up
  set(0); return { root, set };
}

/** Folded paper boat, bow and stern along x. */
export function boat(M) {
  const B = [-5.2, 2.8, 0], S = [5.2, 2.8, 0], a = [-2.7, 0, 0], b = [2.7, 0, 0], P = [0, 5, 0], half = (s) => { const G = [0, 2.2, 2.1 * s], c = [-2.7, 0, 0.5 * s], d = [2.7, 0, 0.5 * s], l = [[B, c, G], [c, d, G], [d, S, G], [B, a, c], [S, d, b], [a, b, d, c], [[-2.5, 2.35, 0], [0, 2.1, 1.75 * s], P], [[0, 2.1, 1.75 * s], [2.5, 2.35, 0], P]]; return s > 0 ? l : l.map((p) => p.slice().reverse()); };
  return group(mesh(facets([...half(1), ...half(-1)]), M.paper));
}

/** Lotus: pads that lie on the water and a flower. list: [x, z, r, turn]; flowers: [x, z, size]. */
export function lotus(M, n, pads, flowers) {
  const pad = (r, seed) => { const k = n(30, 12), q = K.noise(seed), f = (u, v) => { const a = lerp(0.16, TAU - 0.16, v), R = r * u * (1 + 0.05 * q(Math.cos(a) * 2, Math.sin(a) * 2)); return [R * Math.cos(a), 0.12 + 0.34 * u ** 3 + 0.07 * Math.cos(a * 9) * u, R * Math.sin(a)]; }; return K.shell(f, 6, k, 0.14, { flip: true }); };
  const petal = (len, w, up) => K.shell((u, v) => { const c = (v - 0.5) * 2, W = w * Math.sin(Math.PI * clamp(u * 0.86 + 0.1)) ** 0.9; return [len * u * Math.cos(up * (1 - 0.25 * u)), len * u * Math.sin(up * (1 - 0.25 * u)) + 0.35 * c * c * W, c * W]; }, 7, 6, 0.09, { flip: true }), bloom = (s) => merge(...[[8, 1.9, 0.75, 0.38], [8, 2, 0.72, 0.8], [6, 1.8, 0.6, 1.15]].flatMap(([c, l, w, up], k) => range(c, (i) => xf(petal(l * s, w * s, up), { r: [0, (i + k * 0.5) * 360 / c, 0] }))));
  return group(mesh(merge(...pads.map(([x, z, r, a], i) => xf(pad(r, i + 3), { r: [0, a, 0], p: [x, 0, z] }))), M.pad), mesh(merge(...flowers.map(([x, z, s]) => xf(bloom(s), { p: [x, 0.35, z] }))), M.petal), mesh(merge(...flowers.map(([x, z, s]) => xf(K.lathe([[0, 0], [0.35, 0], [0.5, 0.8], [0, 0.95]], { seg: 10 }), { p: [x, 0.5, z], s }))), M.gilt));
}
