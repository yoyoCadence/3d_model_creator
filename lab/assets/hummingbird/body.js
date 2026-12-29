// What is under the feathers: skull, neck, chest with its deep keel, the two flight muscles, the arm, the legs, the bill and the tongue with its horns.
// Every function returns pieces for Rig.coat: { g, w } with w the joint (or weights) it follows. Bird frame, body level.
import * as K from '../../kit/index.js';
import { D } from './size.js';
import { spine, road, links, ROPE } from './pose.js';
import { arm, armJoints, REACH } from './wing.js';
import { skin, flip, mirrorZ } from './plumage.js';
const { sdf, lerp, smooth, clamp, TAU, RAD } = K, { sin, cos, PI, hypot, max, min, abs } = Math, S = D.shoulder, W = D.wing;
const bothSides = (make) => [1, -1].flatMap((s) => make(s, s > 0 ? 'L' : 'R')), at = ([r, c], y = 0, s = 1) => [S[0] + c, S[1] + y, s * (S[2] + r)];
const rod = (pts, r, o = {}) => K.sweep(pts, { r, ring: o.ring ?? 7, seg: o.seg ?? max(6, pts.length * 4), ...o });

/** Keep a form inside the plumage: at least d below the outline of the body. */
const RING = K.table(D.body), within = (f, d) => (p) => { const [cy, h, w] = RING(p[0]), k = hypot((p[1] - cy) / (h - d), p[2] / (w - d)); return max(f(p), (k - 1) * (min(h, w) - d)); };
export function skull(n) {
  const cell = 0.34 / clamp(n, 0.6, 1), eye = [-25.0, 3.6, 3.75], f = sdf.cut(sdf.cut(sdf.blend(1.2, sdf.ellipsoid([-23.4, 3.35, 0], [4.0, 3.65, 3.75]), sdf.capsule([-26.5, 2.7, 0], [-31.5, 1.95, 0], 1.75, 0.95), sdf.ellipsoid([-22.2, 1.6, 0], [2.4, 1.9, 2.4])), sdf.sphere(eye, 2.35), 0.35), sdf.sphere([eye[0], eye[1], -eye[2]], 2.35), 0.35);
  const hollow = sdf.cut(f, sdf.ellipsoid([-22.7, 3.75, 0], [2.75, 2.6, 2.95]), 0.2), core = K.xf(K.lathe([[0, 0], [0.55, 0.3], [0.6, 6], [0.4, 12], [0, 14]], { seg: 10 }), { r: [0, 0, 90], p: [-30.6, 2.25, 0] });
  return [{ g: K.sdfMesh(within(hollow, 0.75), [[-33, -18.5], [-1, 7.6], [-4.2, 4.2]], cell), w: 'Head' }, { g: core, w: 'Head' }];
}
export function eyes(n) { const out = []; for (const s of [1, -1]) out.push({ g: K.xf(K.ball(2.12, n(28, 12)), { p: [-25.2, 3.5, s * 3.72] }), w: 'Head' }); return out; }
/** Ring of bare skin around the eye. */
export const eyelids = () => bothSides((s) => [{ g: K.xf(K.torus(1.46, 0.2, { seg: 26, ring: 7 }), { r: [0, s * -6, 0], p: [-25.2, 3.5, s * 5.12] }), w: 'Head' }]);
/** The dark skin that closes the gap between the eyeball and the first feathers; on the left it comes off with the plumage. */
export function lid(s, n) {
  const [ex, ey] = D.head.eye, g = K.surface((u, v) => { const r = lerp(1.38, 2.7, v), a = TAU * u, x = ex + r * cos(a), y = ey + r * sin(a), [cy, h, w] = RING(x), out = lerp(0.16, -0.3, v ** 0.6); return [x, y, s * (w + out) * Math.sqrt(max(0, 1 - ((y - cy) / (h + out)) ** 2))]; }, n(30, 14), n(6, 4));
  return { g: s > 0 ? flip(g) : g, w: s > 0 ? 'HeadC' : 'Head' };
}

const NECK = K.spline([[-20.6, 1.0, 0], [-18.2, -0.6, 0], [-15.8, -0.9, 0], [-13.9, 0.6, 0], [-12.3, 2.2, 0], [-10.4, 3.0, 0]]), BACK = K.spline([[-10.4, 3.0, 0], [-6, 3.7, 0], [0, 3.8, 0], [6, 3.2, 0], [11, 2.0, 0], [15.4, 1.1, 0], [18.2, 0.9, 0]]);
export function spineBones() {
  const out = [], one = (p, d, r, l, w) => { const a = Math.atan2(d[1], d[0]) / RAD, parts = [K.xf(K.cyl(r * 0.62, l * 0.86, { seg: 7 }), { r: [0, 0, 90], p: [l * 0.43, 0, 0] }), K.xf(K.box(l * 0.5, r * 1.5, 0.22), { p: [0, r * 0.75, 0] }), K.xf(K.box(l * 0.42, 0.28, r * 2.7), { p: [0, r * 0.2, 0] })]; out.push({ g: K.xf(K.merge(...parts), { r: [0, 0, a], p }), w }); };
  for (let i = 0; i < 13; i++) { const u = (i + 0.5) / 13, p = NECK(u), q = NECK(min(1, u + 0.02)), o = NECK(max(0, u - 0.02)); one(p, [q[0] - o[0], q[1] - o[1]], 0.95, 1.05, spine); }
  for (let i = 0; i < 15; i++) { const u = (i + 0.5) / 15, p = BACK(u), q = BACK(min(1, u + 0.02)), o = BACK(max(0, u - 0.02)); one(p, [q[0] - o[0], q[1] - o[1]], i > 11 ? 0.8 : 1.0, 1.75, i > 12 ? 'Tail' : 'Bird'); }
  out.push({ g: K.xf(K.extrude(K.roundPoly([[0, 0.2], [2.6, 1.7], [3.4, 0.6], [2.9, -0.8], [0.4, -0.5]], 0.3), 0.4, { bevel: 0.08 }), { p: [17.2, 0.4, 0] }), w: 'Tail' });
  // the plate of the hips
  out.push(...bothSides((s) => [{ g: K.shell((u, v) => { const x = lerp(1.5, 12.5, u), b = BACK(clamp((x + 10.4) / 28.6)), o = v * lerp(3.1, 1.9, u) * (0.55 + 0.45 * sin(PI * min(1, u * 1.2 + 0.15))); return [x, b[1] + 0.5 - 0.42 * o * o * 0.55, s * (o + 0.2)]; }, 12, 7, 0.28, { flip: s > 0 }), w: 'Bird' }]));
  return out;
}
const BREAST = K.table([[-9, -2.6, 0.9], [-6.5, -3.1, 1.9], [-2, -3.4, 2.7], [3, -3.0, 3.2], [7.6, -2.2, 3.0]]), KEEL = K.table([[-9, -3.0], [-8.3, -6.2], [-6, -8.0], [-2, -8.35], [2, -7.6], [5.5, -5.2], [7.6, -2.6]]);
/** Breast bone with its keel, ribs, wishbone, shoulder blades and the props of the shoulder. */
export function chest() {
  const plate = K.shell((u, v) => { const x = lerp(-9, 7.6, u), [y, w] = BREAST(x), k = v * 2 - 1; return [x, y + 0.9 * k * k * (w / 3), k * w]; }, 20, 13, 0.28, { flip: true });
  const edge = K.range(17, (i) => { const x = lerp(-9, 7.6, i / 16); return [x, KEEL(x)]; }), top = K.range(9, (i) => { const x = lerp(7.6, -9, i / 8); return [x, BREAST(x)[0] + 0.05]; }), keel = K.extrude([...edge, ...top.slice(1, -1)], 0.34, { bevel: 0.06, bevelSeg: 1 });
  const out = [{ g: plate, w: 'Bird' }, { g: keel, w: 'Bird' }];
  for (const s of [1, -1]) {
    for (let i = 0; i < 8; i++) { const x = -8.4 + i * 1.95, b = BACK(clamp((x + 10.4) / 28.6)), wide = lerp(4.2, 5.0, sin(PI * (i + 1) / 9)), lo = min(7.2, x + 2.2 + i * 0.12), [y, w] = BREAST(lo); out.push({ g: K.xf(rod([[x, b[1] - 0.1, s * 0.5], [x + 0.35, b[1] - 0.1, s * wide * 0.72], [x + 1.0, 1.2, s * wide], [x + 1.9, -1.0, s * wide * 0.93], [lo, y + 0.8, s * w * 0.98]], 0.21, { ring: 6, seg: 14 }), {}), w: 'Bird' }); }
    const j = [S[0], S[1] - 0.2, s * (S[2] - 1.3)];
    out.push({ g: rod([[-7.8, -2.4, s * 1.3], [-8.6, 0.4, s * 2.9], j], (u) => 0.62 - 0.12 * sin(PI * u)), w: 'Bird' });                                         // coracoid
    out.push({ g: rod([[S[0] + 0.3, S[1] + 0.5, s * (S[2] - 1.9)], [-4, 4.3, s * 3.3], [2, 3.7, s * 3.4], [6.2, 2.7, s * 3.1]], (u) => 0.42 - 0.2 * u), w: 'Bird' });    // shoulder blade
  }
  const f = (s) => [[S[0] - 0.5, S[1] + 0.2, s * (S[2] - 1.6)], [-10.2, 0.9, s * 3.0], [-10.9, -2.2, s * 1.6]]; out.push({ g: rod([...f(1), [-10.9, -3.6, 0], ...f(-1).reverse()], 0.3, { seg: 26 }), w: 'Bird' });   // wishbone
  return out;
}
/** Heart, liver and the crop: they fill what the muscles leave. */
export const brain = () => [{ g: K.sdfMesh(sdf.cut(sdf.blend(0.5, sdf.ellipsoid([-22.8, 3.85, 0], [2.4, 2.2, 2.6]), sdf.sphere([-20.7, 2.9, 0], 1.15)), sdf.box([-22.8, 6.2, 0], [2.6, 0.7, 0.05], 0.05), 0.3), [[-25.6, -19.2], [1.2, 6.4], [-2.9, 2.9]], 0.36), w: 'Head' }];
export const organs = (n) => [{ g: K.xf(K.ball(1, n(18, 10)), { s: [3.0, 2.0, 2.1], r: [0, 0, -18], p: [-4.6, 0.1, 0] }), w: 'Bird' }];
export const liver = (n) => [{ g: K.xf(K.ball(1, n(18, 10)), { s: [3.9, 2.0, 3.4], r: [0, 0, 8], p: [3.4, 0.1, 0] }), w: 'Bird' }, { g: K.xf(K.ball(1, n(16, 10)), { s: [3.6, 2.6, 2.9], r: [0, 0, 14], p: [10.4, -1.0, 0] }), w: 'Bird' }];

// no muscle comes nearer to the outside of the feathers than d
const humerus = (r, y, s) => at([r, lerp(0.2, 1.4, clamp(r / 3))], y, s);
/** The big muscle that pulls the wing forward and down: from the keel and the wishbone to the under side of the upper arm. */
export function pectoral(s, n) {
  const f = sdf.blend(1.6, sdf.ellipsoid([-2.6, -4.6, s * 3.7], [8.6, 3.9, 3.1]), sdf.ellipsoid([-5.8, -1.6, s * 4.7], [4.0, 3.2, 1.9]), sdf.capsule([-6.2, 0.2, s * 5.2], humerus(1.5, -0.75, s), 1.5, 0.45)), g = within(sdf.cut(f, (p) => p[2] * s - 1.95 + 0.35 * max(0, -p[1] - 6.5), 0.4), 1.25);
  const z = s > 0 ? [0.8, 9] : [-9, -0.8]; return [{ g: K.sdfMesh(g, [[-12.5, 7], [-9.2, 4.6], z], 0.46 / clamp(n, 0.6, 1)), w: s > 0 ? 'PecL' : 'PecR' }];
}
/** The muscle below it that lifts the wing: it lies on the keel, but its tendon runs up through the shoulder and comes down on top of the arm. */
export function lifter(s, n) {
  const f = sdf.blend(0.9, sdf.ellipsoid([-1.6, -5.0, s * 1.02], [7.6, 2.75, 0.86]), sdf.capsule([-6.5, -3.6, s * 1.2], [-8.2, -1.6, s * 2.1], 0.95, 0.45)), z = s > 0 ? [0, 3.2] : [-3.2, 0];
  return [{ g: K.sdfMesh(sdf.cut(f, (p) => p[2] * s - 0.24), [[-10, 6.6], [-8.2, 0.4], z], 0.42 / clamp(n, 0.6, 1)), w: s > 0 ? 'SupL' : 'SupR' }];
}
export function tendon(s) { const t = s > 0 ? 'L' : 'R', p = [[-8.0, -1.9, s * 2.0], [-9.3, 0.6, s * 3.0], [S[0] - 0.9, S[1] + 0.3, s * (S[2] - 1.9)], [S[0] - 0.35, S[1] + 1.05, s * (S[2] - 0.6)], humerus(0.9, 0.85, s), humerus(1.9, 0.6, s)]; return [{ g: rod(p, (u) => lerp(0.42, 0.26, u), { seg: 30, ring: 8 }), w: ([, , z]) => { const u = smooth(S[2] - 0.7, S[2] + 0.6, abs(z)); return u < 1e-4 ? [['Bird', 1]] : u > 0.9999 ? [[`Arm${t}`, 1]] : [['Bird', 1 - u], [`Arm${t}`, u]]; } }]; }

/** Bones of the arm and the hand: a very short upper arm, a hand as long as both. */
export function armBones(s) {
  const t = s > 0 ? 'L' : 'R', [e, w, f] = [W.elbow, W.wrist, W.finger], p = (q, y = 0) => at(q, y - 0.15, s);
  return [
    { g: rod([p([-0.35, 0.05]), p([0.6, 0.3]), p([2.2, 1.0]), p(e)], (u) => 0.5 + 0.26 * abs(2 * u - 1) ** 2), w: `Arm${t}` }, { g: K.xf(K.ball(0.62, 10), { p: p(e) }), w: `Arm${t}` },
    { g: rod([p([e[0] + 0.1, e[1] - 0.35]), p([(e[0] + w[0]) / 2, 0.45]), p([w[0], w[1] - 0.15])], 0.26), w: `Fore${t}` }, { g: rod([p([e[0] + 0.1, e[1] + 0.3]), p([(e[0] + w[0]) / 2, 1.65]), p([w[0], w[1] + 0.35])], (u) => 0.4 - 0.1 * u), w: `Fore${t}` },
    { g: rod([p(w), p([10.2, 0.05]), p([12.6, 0.1])], (u) => 0.46 - 0.12 * u), w: `Hand${t}` }, { g: rod([p([w[0] + 0.3, w[1] + 0.3]), p([10.2, 0.95]), p([12.6, 0.45])], 0.2), w: `Hand${t}` }, { g: rod([p([12.6, 0.2]), p([14.4, 0.2]), p(f)], (u) => 0.36 - 0.2 * u), w: `Hand${t}` }, { g: rod([p([8.4, -0.15]), p([9.6, -0.7])], (u) => 0.24 - 0.12 * u), w: `Hand${t}` },
  ];
}
/** The arm as one sees it, skin and flesh; own: the joints of the sleeve that can be taken off. */
export function armSkin(s, n, joints) { const g = K.surface((u, v) => arm(lerp(...REACH, u), TAU * v, -0.12), n(18, 8), n(18, 8), { closeV: true }); K.orient(g); if (s < 0) mirrorZ(g); return [{ g, w: joints }]; }

export function bill(n) {
  const [bx, by] = D.bill.base, L = D.bill.length, [r0, r1] = D.bill.r, back = 3.4, R = (u) => lerp(r1, r0, u ** 0.8) * (u < 0.06 ? 0.42 + 0.58 * Math.sqrt(u / 0.06) : 1), out = [];
  for (const up of [1, -1]) {
    const f = (u, v, d = 0) => { const x = bx - L + (L + back) * u, r = R(min(1, u * 1.02)) - d, a = PI * v, tall = up > 0 ? 1.0 : 0.72, feather = 1 + 0.25 * smooth(0.8, 1, u); return [x, by + up * (0.02 + r * tall * sin(a)) - (up < 0 ? 0 : 0) + (up > 0 && u > 0.8 ? 0.25 * smooth(0.8, 1, u) : 0), r * feather * cos(a)]; };
    out.push({ g: K.shell((u, v) => f(u, v), n(30, 12), n(11, 7), (u) => lerp(0.13, 0.3, u), { flip: up > 0 }), w: up > 0 ? 'Head' : 'Jaw' });
  }
  return out;
}
/** Tongue: a double tube whose two tips are fringed on the outside; behind it the two horns that run around the skull. */
export function tongue(n) {
  const T = D.tongue, piece = (q0, q1, side, r, seg) => rod(K.range(seg + 1, (i) => { const q = lerp(q0, q1, i / seg), [x, y] = road(q); return [x, y, side(q)]; }), r, { seg: seg + 1, ring: 7, raw: true });
  const mark = (side) => ([x, y, z]) => { let best = 0, d = 1e9; for (let q = 0; q <= ROPE; q += 0.25) { const [a, b] = road(q), e = (a - x) ** 2 + (b - y) ** 2; if (e < d) { d = e; best = q; } } return links(best); };
  const out = []; for (const s of [1, -1]) {
    out.push({ g: piece(0.05, T.fork, (q) => s * 0.13 * smooth(0, 1, q), (u) => lerp(0.07, 0.15, u), 10), w: s > 0 ? 'ForkL' : 'ForkR' });
    out.push({ g: K.shell((u, v) => { const q = lerp(0.2, T.fork, u), [x, y] = road(q); return [x, y + lerp(-0.12, 0.12, v) + 0.06 * sin(PI * v), s * (0.16 + 0.17 * sin(PI * v) * sin(PI * min(1, u + 0.25)))]; }, 24, 4, 0.03, { flip: s < 0 }), w: s > 0 ? 'ForkL' : 'ForkR' });
    out.push({ g: piece(T.fork, 20, () => s * 0.125, 0.15, 22), w: mark(s) });
  }
  return out;
}
export function horns() { return [1, -1].map((s) => ({ g: rod(K.range(41, (i) => { const q = lerp(19, ROPE - 0.1, i / 40), [x, y] = road(q); return [x, y, s * lerp(0.15, 1.5, smooth(19, 27, q)) * lerp(1, 0.45, smooth(34, 42, q))]; }), (u) => lerp(0.3, 0.16, u), { seg: 41, ring: 7, raw: true }), w: ([x, y]) => { let best = 19, d = 1e9; for (let q = 19; q <= ROPE; q += 0.25) { const [a, b] = road(q), e = (a - x) ** 2 + (b - y) ** 2; if (e < d) { d = e; best = q; } } return links(best); } })); }

/** Thigh and shank bones inside, the bare foot outside: three toes forward, one back, closed around a twig. */
export function leg(s) {
  const t = s > 0 ? 'L' : 'R', [hx, hy, hz] = D.leg.hip, z = s * hz, foot = [hx, hy - D.leg.shank, z], R = D.perch.r + 0.36;
  const toe = (dz, dir, len, r) => { const p = K.range(9, (i) => { const a = i / 8 * len, k = D.perch.r + 0.04 + lerp(r, r * 0.55, i / 8); return [foot[0] - dir * k * sin(a), foot[1] - R - 0.1 + k * cos(a), z + dz * smooth(0, 0.35, i / 8)]; }); return { g: rod(p, (u) => lerp(r, r * 0.55, u), { ring: 7, seg: 14 }), w: `Foot${t}` }; };
  const claw = (dz, dir, len) => { const a = len, c = [foot[0] - dir * R * sin(a), foot[1] - R - 0.1 + R * cos(a), z + dz]; return { g: rod([c, [c[0] + dir * 0.45 * sin(a - 1.2), c[1] - 0.42 * Math.cos(a - 1.2) * 0.6, c[2]], [c[0] + dir * 0.75, c[1] + 0.02, c[2]]], (u) => lerp(0.17, 0.04, u), { ring: 6, seg: 7 }), w: `Foot${t}` }; };
  return { bones: [{ g: rod([[7.5, 1.6, s * 2.6], [5.6, -1.6, s * 4.0], [3.6, -3.4, s * 4.0]], 0.36), w: 'Bird' }, { g: rod([[3.6, -3.4, s * 4.0], [5.0, -4.7, s * 3.3], [hx, hy, z]], 0.3), w: 'Bird' }],
    foot: [{ g: rod([[hx, hy, z], [hx + 0.15, hy - D.leg.shank * 0.5, z], foot], (u) => 0.36 + 0.1 * u, { ring: 8 }), w: `Leg${t}` }, toe(0, 1, 2.35, 0.36), toe(0.75, 1, 2.1, 0.32), toe(-0.75, 1, 2.1, 0.32), toe(0, -1, 2.0, 0.34)], claws: [claw(0, 1, 2.35), claw(0.75, 1, 2.1), claw(-0.75, 1, 2.1), claw(0, -1, 2.0)] };
}
/** The inside of the plumage and the skin, seen when one half is taken off. */
export function inside(side, n) { const X = [D.body[0][0], D.body.at(-1)[0]], g = K.surface((u, v) => skin(lerp(...X, u), side * PI * v, -0.62), n(40, 14), n(18, 8)); K.orient(g); const c = g.attributes.position, m = c.count >> 1; const nn = g.attributes.normal; if (nn.getZ(Math.floor(m)) * side > 0) flip(g); return g; }
export { armJoints };
