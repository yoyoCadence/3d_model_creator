// Shapes of the moka pot, the burner and the cup. The castings are made in halves: back (z < 0) and front (z > 0), with their cut faces, so that the pot opens like a cutaway model.
import * as K from '../../kit/index.js';
import { AX, BED, BOILER, COLUMN, CUP, D, EAR, FUNNEL, GASKET, GRIP, JUG, LIP, PI, PLATE, RAD, SIEVE, TANK, TAU, TOP, abs, columnOut, cos, cupIn, facet, funnelOut, hypot, inBoiler, inTop, max, min, sin, spout, FLOOR, STEM } from './size.js';
const { THREE, range, lerp, clamp, smooth } = K;
export const join = (...g) => K.merge(...g.flat(9).filter(Boolean)), mir = (g) => K.xf(g.clone(), { s: [1, 1, -1] });
const fine = (loop, y0, step) => loop.flatMap((p, i) => { const q = loop[(i + 1) % loop.length], n = min(p[1], q[1]) > y0 ? Math.ceil(abs(p[1] - q[1]) / step) : 1; return range(n, (k) => p.map((v, j) => lerp(v, q[j], k / n))); });
/** Angles round the back half, a = 180..360 degrees: a rounded edge at every corner of the facets. from, to: leave a window. */
const angles = (n, from = PI, to = TAU, corners = true) => { const w = TAU / D.facets, c = corners ? range(D.facets, (i) => w * (i + 0.5)).filter((a) => a > PI) : [], edge = c.flatMap((a) => [-1.5, -0.9, 0, 0.9, 1.5].map((d) => a + d * RAD)); return [...range(n + 1, (i) => lerp(from, to, i / n)).filter((a) => c.every((b) => abs(a - b) > 2.2 * RAD)), ...edge].filter((a) => a >= from - 1e-9 && a <= to + 1e-9).sort((a, b) => a - b); };
/** Back half of a turned or faceted body. loop: closed outline [r, y, facet share]. beak: takes the spout. Returns the skin and the two cut faces (left = -x, right = +x). */
export function half(loop, { n = 44, beak = 0, crease = 30, from = PI, to = TAU, holes = [] } = {}) {
  const p = beak ? fine(loop, 96, 3) : loop, at = (a) => p.map(([r, y, f = 0]) => { const q = r * facet(a, f) + (beak && r > 20 ? beak * spout(a, y) : 0); return [q * cos(a), y, q * sin(a)]; }), body = K.grid(angles(n, from, to, p.some((q) => q[2])).map(at), { closeV: true });
  const area = p.reduce((s, [r, y], i) => { const [r2, y2] = p[(i + 1) % p.length]; return s + r * y2 - r2 * y; }, 0), skin = K.soften(area > 0 ? flip(body) : body, crease), ring = (s, a) => at(a).map(([x, y]) => [s * abs(x), y]), faces = from === PI && to === TAU ? [K.flat(ring(1, TAU)), K.flat(ring(-1, PI), holes)] : [];
  const uv = skin.attributes.uv, q = skin.attributes.position; for (let i = 0; i < q.count; i++) uv.setXY(i, Math.atan2(q.getZ(i), q.getX(i)) / TAU * 6, q.getY(i) / 40);
  return { skin, cut: faces.length ? join(faces) : null };
}
const flip = (g) => { const i = g.index; for (let k = 0; k < i.count; k += 3) { const t = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, t); } g.computeVertexNormals(); return g; };
/** Screw ridge on [a0, a1] (the back half: 180..360), as many turns as fit, ends run out. base: radius at the root, crest: at the top. */
function ridge(root, crest, y0, turns, side) {
  const p = D.thread.pitch, all = turns * TAU, out = [], caps = []; for (let k = -1; k <= Math.ceil(turns) * 2; k++) { const s = k * PI, e = s + PI, a = max(0, s), b = min(all, e); if (b - a < 0.02 || ((k % 2 + 2) % 2 === 0) === (side < 0)) continue;
    const sect = (t) => { const f = smooth(0, 0.35, t) * smooth(0, 0.35, all - t), y = y0 + p * t / TAU, r = lerp(root, crest, max(f, 0.02)); return [[root, y - 0.95], [r, y - 0.25], [r, y + 0.25], [root, y + 0.95]].map(([q, h]) => [-q * sin(t + PI / 2), h, -q * cos(t + PI / 2)]); };
    const n = max(2, Math.round((b - a) / PI * 40)); out.push(K.soften(K.orient(K.loft(range(n + 1, (i) => sect(lerp(a, b, i / n))), { linear: true, n: n + 1, caps: false })), 25)); for (const t of [a, b]) if (abs(t / PI - Math.round(t / PI)) < 1e-6 && t > 0) caps.push(K.flat(sect(t).map(([x, y]) => [x, y]))); }
  return { skin: join(out), cut: caps.length ? join(caps) : null };
}
export const T = D.thread, FEMALE0 = T.y0 + T.pitch / 2;
export const male = (side) => ridge(...T.male.map((r, i) => (i ? r : r - 0.05)), T.y0, T.turns, side), female = (side) => ridge(...T.female.map((r, i) => (i ? r : r + 0.05)), FEMALE0, T.turns, side);

// ---------------------------------------------------------------- the pot
const VB = [[-36, D.valve.y - D.valve.r], [-43, D.valve.y - D.valve.r], [-43, D.valve.y + D.valve.r], [-36, D.valve.y + D.valve.r]];
/** Cut face of the boiler on the valve side: in two pieces, above and below the shank. */
function boilerCut() { const y = D.valve.y, r = D.valve.r, L = BOILER, k = L.map(([a, b]) => [-a, b]), at = (pts, h) => { for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]]; if ((a[1] - h) * (b[1] - h) <= 0) return [lerp(a[0], b[0], (h - a[1]) / (b[1] - a[1])), h]; } return pts[0]; };
  const out = k.slice(2, 15), inn = k.slice(18, 29), low = [...k.slice(0, 2), ...out.filter((p) => p[1] < y - r), at(out, y - r), at(inn, y - r), ...inn.filter((p) => p[1] < y - r)], high = [at(out, y + r), ...out.filter((p) => p[1] > y + r), ...k.slice(15, 18), ...inn.filter((p) => p[1] > y + r), at(inn, y + r)]; return join(K.flat(low), K.flat(high), K.flat(L.map(([a, b]) => [a, b]))); }
export const boiler = () => ({ skin: half(BOILER).skin, cut: boilerCut() }); void VB;
export const funnel = () => half(FUNNEL, { n: 36 }), gasket = () => half(GASKET, { n: 36 });
export function top() {
  const w = Math.asin(D.slot.half / 6), body = half(TOP, { beak: 1 }), low = half(COLUMN.low, { n: 24 }), cap = half(COLUMN.cap, { n: 24 }), mid = half(COLUMN.mid, { n: 14, from: PI + w, to: TAU - w }), walls = [PI + w, TAU - w].map((a, i) => { const g = K.grid([COLUMN.mid[0], COLUMN.mid[1]].map(([r, y], k) => [r, COLUMN.mid[k ? 2 : 3][0]].map((q) => [q * cos(a), y, q * sin(a)])), { flip: !i }); return g; });
  return { skin: join(body.skin, low.skin, cap.skin, mid.skin, walls), cut: join(body.cut, low.cut, cap.cut) };
}
/** Pressed plate with a hexagonal field of holes; half of it. */
export function sieve({ r, y, t }, pitch, hole, detail = 1) {
  const c = [], R = r - 1.6; for (let j = 1; j < 20; j++) for (let i = -20; i < 20; i++) { const x = (i + (j % 2) / 2) * pitch, z = (j - 0.42) * pitch * 0.866; if (hypot(x, z) < R - hole && z > hole + 0.35) c.push([x, z]); }
  const o = [...range(49, (i) => [r * cos(i / 48 * PI), r * sin(i / 48 * PI)])], g = K.extrude(o, t, { bevel: 0, holes: c.map(([x, z]) => K.circlePts(hole, max(6, Math.round(8 * detail)), x, z).reverse()) }); return { g: K.xf(g, { r: [-90, 0, 0], p: [0, y + t / 2, 0] }), holes: c };
}
export const BEAK = 1;
export function lid() {
  const loop = [[44.4, 128, 0], [46.8, 128, 1], [47.7, 128.5, 1], [47.7, 130, 1], [46.4, 131.6, 1], [40, 134.4, 1], [28, 138.9, 1], [16, 142.4, 0.8], [9.2, 144, 0.3], [8.4, 144.6, 0], [7.6, 146, 0], [AX, 146, 0], [AX, 142.6, 0], [9, 141.8, 0], [27, 137.2, 0], [39, 132.8, 0], [44, 130, 0]], p = loop, w = angles(44), at = (a) => p.map(([r, y, f]) => { const q = r * facet(a, f) + spout(a, 127.8) * clamp((r - 26) / 20) ** 1.4; return [q * cos(a), y - (r > 40 ? 0 : 0), q * sin(a)]; }), g = K.soften(K.orient(K.grid(w.map(at), { closeV: true })), 30); return join(g, mir(g));
}
export const HINGE = [50.6, 129.6];
export const knob = () => ({ wood: K.lathe([[0, 149], [4.6, 149], [6.8, 150.4], [8.4, 153], [8.6, 155.6], [7.4, 158.2], [4.6, 159.7], [0, 160]], { seg: 40 }), ring: K.lathe([[0, 145.4], [4.8, 145.4], [5.3, 146], [5.3, 146.8], [3.4, 147.4], [3.2, 148.2], [4.4, 148.8], [4.4, 149.2], [0, 149.2]], { seg: 32 }) });
/** Hinge: lugs on the body, leaf on the lid, a pin through both. */
export function hinge() { const [x, y] = HINGE, eye = (z0, z1, r = 2.5) => K.xf(K.cyl(r, z1 - z0, { seg: 20, bevel: 0.25 }), { r: [90, 0, 0], p: [x, y, z0] }); const arm = (z, w, pts) => K.extrude(pts, w, { bevel: 0.2 }).translate(0, 0, z); return { body: join(eye(-8, -4.2), eye(4.2, 8), [-6.1, 6.1].map((z) => arm(z, 3.6, [[45, 121.5], [47.6, 121.5], [52.6, 127.6], [52.2, 130.4], [49.8, 131], [48, 128.6], [46.6, 126.6]]))), leaf: join(eye(-4, 4), arm(0, 7.6, [[44.5, 131.2], [48.4, 131], [50.6, 127.4], [52.6, 128.6], [52.2, 131.6], [49.6, 133], [45, 133.6]])), pin: join(eye(-9.2, 9.2, 1.1), [[-9.6, -8.9], [8.9, 9.6]].map(([a, b]) => eye(a, b, 1.7))) }; }
/** Handle: a strap riveted to the body, a wooden grip on it. */
export function handle() {
  const c = K.spline(GRIP.path), r = (t) => 0.94 + 0.12 * sin(t * PI) + 0.1 * smooth(0.6, 0.9, t) - 0.14 * smooth(0.93, 1, t), grip = K.soften(K.sweep(K.even(c.points(80), 60).filter((p) => p[0] > GRIP.from || p[1] < 112), { raw: true, seg: 56, shape: (t) => { const k = r(t), e = smooth(0, 0.035, t) * 0.25 + 0.75, u = 0.72 + 0.28 * smooth(0, 0.06, 1 - t); return K.superellipse(4.7 * k * e * u, 7.4 * k * e * u, 3.1, 28); }, up: [0, 0, 1] }), 40);
  const strap = K.sweep([[45, 111.4, 0], [48.4, 112.6, 0], [58, 116.6, 0], [68, 117.2, 0]], { seg: 18, shape: () => K.rrect(3, 11, 1), up: [0, 0, 1] }), plate = K.xf(K.extrude(K.rrect(15, 13, 3), 2.2, { bevel: 0.4 }), { r: [0, 90, 14], p: [44.6, 111, 0] }), pins = [-4.6, 4.6].map((z) => K.xf(K.lathe([[0, -0.2], [1.8, -0.2], [1.7, 0.5], [1.1, 1.1], [0, 1.3]], { seg: 14 }), { r: [0, 0, -76], p: [45.8, 106.7, z] }));
  return { grip, strap: join(strap, plate), pins: join(pins) };
}
/** Safety valve, made upright (outwards = +y) and laid along -x. y = 0 is the outside of the boiler. */
const V = D.valve, hexR = (a) => 1 / cos(((a % (PI / 3)) + PI / 3) % (PI / 3) - PI / 6), WALLX = 40.35, lay = (g) => K.xf(g, { r: [0, 0, 90], p: [-WALLX, V.y, 0] });
export const VALVE = { seat: 3.1, x: (h) => -WALLX - h };
export function valve() {
  const body = [[V.r, -5.2, 0], [V.r, 0, 0], [7.8, 0, 0], [7.8, 1, 0], [6.4, 1.05, 1], [6.4, 5.8, 1], [5.9, 6.3, 1], [4.9, 6.5, 0], [4.9, 11.2, 0], [4.2, 12, 0], [1.7, 12, 0], [1.7, 11.2, 0], [3.1, 11.1, 0], [3.1, 3.4, 0], [V.bore, 1.8, 0], [V.bore, -5.2, 0]], n = 48, at = (a) => body.map(([r, y, h]) => { const q = r * (h ? min(hexR(a - PI), 1.12) : 1); return [q * cos(a), y, q * sin(a)]; }), skin = K.soften(K.orient(K.grid(range(n + 1, (i) => at(PI + PI * i / n)), { closeV: true })), 28), cut = join([PI, TAU].map((a) => K.flat(at(a).map(([x, y]) => [x, y]))));
  return { skin: lay(skin), cut: lay(cut).translate(0, 0, 0.03), ball: K.ball(V.ball, 24), spring: (() => { const L = 5.4, t = 6.5; return K.sweep(range(t * 14 + 1, (i) => { const a = i / 14 * TAU, y = clamp((i / 14 - 0.6) / (t - 1.2)) * L; return [2.3 * cos(a), y, 2.3 * sin(a)]; }), { r: 0.36, ring: 7, raw: true, seg: t * 14 }); })() };
}

// ---------------------------------------------------------------- what is inside
const ringFace = (out, inn, a0, a1, n) => K.grid(range(n + 1, (i) => { const a = lerp(a0, a1, i / n); return [[inn * cos(a), 0, inn * sin(a)], [out * cos(a), 0, out * sin(a)]]; }));
/** Water or coffee as a pile of thin rings: each piece is stretched in height, the top one partly. in/out: radius at height y. Pieces: skin of the back half and its cut face. */
export function pile(y0, y1, count, out, inn, cutFace = true) { const h = (y1 - y0) / count; return { h, slabs: range(count, (i) => { const y = y0 + i * h, o = [out(y + 0.01) - 0.12, out(y + h) - 0.12], q = [inn(y + 0.01) + 0.02, inn(y + h) + 0.02], wall = K.grid(range(33, (k) => { const a = lerp(PI, TAU, k / 32); return [[o[0] * cos(a), 0, o[0] * sin(a)], [o[1] * cos(a), 1, o[1] * sin(a)]]; }), {}), side = [-1, 1].map((s) => K.flat(s > 0 ? [[q[0], 0], [o[0], 0], [o[1], 1], [q[1], 1]] : [[-o[0], 0], [-q[0], 0], [-q[1], 1], [-o[1], 1]])); return { y, g: cutFace ? join(K.orient(wall), side) : wall }; }) }; }
/** Surface of radius 1; the hole for the stem is closed by the stem itself. */
export const level = (a0 = PI, a1 = TAU) => ringFace(1, 0.02, a0, a1, 40);
export const rod = (r) => { const g = K.lathe([[r, 0], [r, 1]], { seg: 20, arc: PI }), c = K.flat([[-r, 0], [r, 0], [r, 1], [-r, 1]]); return { round: g, face: c }; };
/** Halves of turned fillings with one unit of height: grounds, dry or wet. */
export const slab = (r0, r1) => { const g = K.grid(range(41, (k) => { const a = lerp(PI, TAU, k / 40); return [[r0 * cos(a), 0, r0 * sin(a)], [r1 * cos(a), 1, r1 * sin(a)], [0.01 * cos(a), 1, 0.01 * sin(a)]]; }), {}); const o = K.soften(join(flip(g), K.flat([[-r0, 0], [r0, 0], [r1, 1], [-r1, 1]])), 30); const p = o.attributes.position, uv = o.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 36, p.getZ(i) < -0.01 && p.getY(i) > 0.99 ? p.getZ(i) / 36 : p.getY(i) * 0.57); return o; };

/** A puff with a soft edge: five shells inside one another. */
export const puff = () => join(range(5, (i) => K.ball(1 - i * 0.17, 12)));

// ---------------------------------------------------------------- burner
const S = D.stove;
export function stove() {
  const o = K.rrect(S.w, S.w, 24, 8), P = (off, y) => [off, y], body = K.mould(o, [P(-6, S.y0), P(-2, S.y0 + 0.4), P(0, S.y0 + 2.4), P(0, S.y1 - 5), P(-1, S.y1 - 2), P(-3.4, S.y1 - 0.4), P(-6, S.y1)], { cap: 'bottom' }), rim = K.xf(K.extrude(K.rrect(S.w - 11.9, S.w - 11.9, 18, 8), 0.6, { bevel: 0, holes: [K.circlePts(S.bowl, 72).reverse()] }), { r: [-90, 0, 0], p: [0, S.y1 - 0.3, 0] });
  const bowl = K.lathe([[S.bowl, S.y1], [S.bowl - 1.6, S.y1 - 0.5], [S.bowl - 3.4, S.y1 - 3.4], [S.bowl - 6, S.y1 - 5], [30, S.y1 - 6], [20, S.y1 - 6]].reverse(), { seg: 72 }), feet = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => K.lathe([[0, 0], [8.5, 0], [9.4, 1], [8.6, S.y0 + 0.6], [0, S.y0 + 0.6]], { seg: 24 }).translate(a * 64, 0, b * 64));
  return { body: K.boxUV(body, 80), rim: K.boxUV(rim, 80), bowl: K.orient(bowl), feet: join(feet) };
}
export const PORTS = 24;
export function burner() {
  const r = S.burner, y = S.head, base = K.lathe([[13, S.y1 - 6], [13, y - 8], [r - 3, y - 6.4], [r, y - 5], [r, y - 1.4], [r - 0.8, y - 0.8], [0, y - 0.8]], { seg: 60 }), cap = K.lathe([[r - 1.4, y - 0.8], [r + 0.4, y - 0.7], [r + 1, y + 0.2], [r, y + 1.2], [r - 5, y + 2], [r - 9, y + 2.1], [r - 11, y + 1.4], [0, y + 1.2]], { seg: 60 }), port = range(PORTS, (i) => { const a = (i + 0.5) / PORTS * TAU; return K.xf(K.box(0.9, 2.4, 2.1), { r: [0, -a / RAD, 0], p: [(r - 0.1) * cos(a), y - 3, (r - 0.1) * sin(a)] }); });
  return { base, cap, port: join(port), pilot: join(K.cyl(1.6, 9, { seg: 14 }).translate(18.5, S.y1 - 6, 18.5), K.sweep([[18.5, S.y1 + 3, 18.5], [18.5, S.y1 + 6, 18.5], [17, S.y1 + 8, 17]], { r: 0.5, seg: 8 })) };
}
/** Cast grate: four fingers on a ring. Tops at y = S.top. */
export function grate() {
  const arm = K.extrude(K.roundPoly([[15, S.top - 0.02], [70, S.top - 0.02], [77, S.top - 3], [79.5, S.y1], [74.5, S.y1], [72.4, S.top - 8], [66, S.top - 7], [18, S.top - 5.4], [15, S.top - 3]], [1, 3, 5, 0.6, 0.6, 4, 3, 2, 1], 4), 5, { bevel: 0.7, bevelSeg: 2 }), ring = K.lathe([[72.4, S.y1 + 0.1], [79.6, S.y1 + 0.1], [79.2, S.y1 + 3], [77.6, S.y1 + 4], [74.4, S.y1 + 4], [72.8, S.y1 + 3], [72.4, S.y1 + 0.1]], { seg: 72 });
  return join(range(4, (i) => K.xf(arm.clone(), { r: [0, 45 + 90 * i, 0] })), ring);
}
export function dial() { const r = D.stove.knobR, g = K.lathe([[0, 0], [r, 0], [r, 2], [r - 1.4, 3.4], [r - 2.2, 5], [r - 3.2, 17], [r - 4.4, 18.6], [0, 19]], { seg: 48 }), ribs = range(20, (i) => { const a = i / 20 * TAU; return K.xf(K.cyl(0.9, 11, { seg: 8, bevel: 0.3 }), { p: [(r - 2.5) * cos(a), 5.4, (r - 2.5) * sin(a)] }); }); return { grip: K.xf(join(g, ribs), { r: [90, 0, 0] }), mark: K.box(1.7, 8.6, 0.5, 0.2).translate(0, 6.6, 19), collar: K.xf(K.lathe([[r - 1, -0.6], [r + 3, -0.6], [r + 3, 0.6], [r + 2, 1.2], [r + 0.4, 1.2]], { seg: 48 }), { r: [90, 0, 0] }) }; }
/** Little flames beside the knob: small = low, large = high. */
export const signs = () => join([[-1, 0.62], [1, 1]].map(([s, k]) => { const o = K.spline([[0, -4], [3, -2.4], [3, 0.6], [1.2, 3.4], [0.6, 6], [-1.4, 3.6], [-3, 0.8], [-2.8, -2.4]].map((p) => p.map((q) => q * k)), true).points(40); return K.extrude(o.slice(0, -1), 0.3, { bevel: 0 }).translate(s * 30, 0, 0); }));
export const barb = () => K.xf(K.lathe([[0, 0], [7, 0], [7, 5], [4.6, 5.4], ...range(3, (i) => [[4.2, 6 + i * 5], [5.4, 7 + i * 5], [4.2, 10.6 + i * 5]]).flat(), [3.6, 21], [0, 21]], { seg: 24 }), { r: [-90, 0, 0] });
/** One tongue of flame: root at the origin, leaning out along +x. */
export function flame(k = 1) { const c = K.spline([[0, 0, 0], [3.4 * k, 1.4, 0], [6.4, 5.2, 0], [8, 10.4, 0]]); return K.sweep(c.points(10), { raw: true, seg: 12, ring: 10, r: (t) => max(0.05, 2.1 * k * sin(PI * (0.16 + 0.84 * t)) ** 0.8 * (1 - 0.35 * t)) }); }

// ---------------------------------------------------------------- the two dials
const BD = D.board;
export function board() {
  const [bw, bh, bd] = BD.base, y = BD.y0 + BD.h / 2, base = K.mould(K.rrect(bw, bd, 6, 5), [[-1.5, 0], [0, 1], [0, bh - 3], [-1, bh - 1], [-3, bh]]), plate = K.extrude(K.rrect(BD.w, BD.h, 9, 6), 5, { bevel: 0.9, bevelSeg: 3 }).translate(0, y, 0), posts = join([-1, 1].map((s) => K.lathe([[0, bh - 0.5], [4.4, bh - 0.5], [4.4, bh + 1.6], [2.6, bh + 2.6], [2.3, BD.y0 - 2], [3.4, BD.y0 - 0.6], [3.4, BD.y0 + 0.4], [0, BD.y0 + 0.4]], { seg: 24 }).translate(s * 34, 0, 0)));
  const rim = join([-1, 1].map((s) => K.xf(K.lathe([[BD.r - 0.8, 0], [BD.r + 2.2, 0], [BD.r + 2.2, 2.4], [BD.r + 1.2, 3.6], [BD.r - 0.2, 3.8], [BD.r - 0.8, 1.2], [BD.r - 0.8, 0]], { seg: 60 }), { r: [90, 0, 0], p: [s * BD.dx, y, 2.4] }))), screws = join([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => K.xf(K.lathe([[0, 0], [2, 0], [1.8, 0.7], [1, 1.1], [0, 1.2]], { seg: 16 }), { r: [90, 0, 0], p: [a * (BD.w / 2 - 4.6), y + b * (BD.h / 2 - 4.6), 2.4] })));
  const wire = K.sweep([[0, 6, -bd / 2 + 1], [0, 5, -bd / 2 - 8], [18, 2.6, -bd / 2 - 16], [50, 1.6, -bd / 2 - 8], [59, 1.6, 12], [61, 14, 24], [67, 20, 24]], { r: 1.5, seg: 60, ring: 8 }); return { base: K.boxUV(base, 90), plate: K.boxUV(plate, 80), posts, rim, screws, wire };
}
/** Needle about the origin, pointing up, with its counterweight. */
export const needle = () => join(K.extrude([[-1.1, -6], [1.1, -6], [0.35, BD.r - 5.5], [-0.35, BD.r - 5.5]], 0.6, { bevel: 0.1 }), K.xf(K.cyl(2.7, 1.4, { seg: 24, bevel: 0.4 }), { r: [90, 0, 0], p: [0, 0, -0.3] }));

// ---------------------------------------------------------------- cup, saucer, stream
const C = D.cup;
export function cup() {
  const inner = range(15, (i) => { const y = lerp(C.h - 0.4, C.y0 + 3, (i / 14) ** 0.8); return [cupIn(y), y]; }), outer = [[0, C.y0 - 0.6], [15.5, C.y0 - 0.6], [16.5, C.y0 - 3.38], [18, C.y0 - 3.38], [18.4, C.y0 + 0.2], ...range(12, (i) => { const y = lerp(C.y0 + 1.6, C.h - 0.8, ((i + 1) / 12) ** 1.4); return [cupIn(y + 1.4) + 2.3 - 0.5 * i / 11, y]; }), [C.r - 0.9, C.h]], g = K.lathe([...outer, ...inner, [0, C.y0 + 3]], { seg: 72, crease: 50 });
  const ear = K.sweep(EAR, { seg: 34, shape: (t) => K.superellipse(1.9 + 0.3 * abs(2 * t - 1) ** 3, 3.6 + 0.6 * abs(2 * t - 1) ** 3, 2.3, 16), up: [0, 0, 1] }); return { body: join(g, ear), band: K.lathe([[C.r - 0.05, C.h - 7], [C.r + 0.06, C.h - 6.9], [C.r + 0.2, C.h - 5.1], [C.r + 0.16, C.h - 5]], { seg: 72 }) };
}
export function saucer() { const R = C.saucer; return { body: K.lathe([[0, 1.2], [21, 1.2], [22, 0], [25, 0], [26, 1.4], [36, 4], [R - 1, 9.2], [R, 9.8], [R - 0.2, 10.5], [R - 1.4, 10.6], [37, 6.2], [27, 3.8], [21, 2.6], [20, 2.1], [0, 2.1]], { seg: 80, crease: 50 }) }; }
/** Small spoon lying on the saucer. */
export function spoon() { const rows = range(29, (i) => { const u = i / 28, x = lerp(-13, 58, u), bowl = u < 0.36, w = max(0.15, 7.2 * Math.sqrt(max(0, 1 - ((u - 0.17) / 0.172) ** 2)) * (1 - 0.18 * smooth(0.1, 0.34, u)), u > 0.17 ? lerp(1.25, 3.4, smooth(0.45, 0.95, u)) * (u > 0.97 ? 0.6 : 1) : 0), y = bowl ? -2.6 * max(0, 1 - ((u - 0.17) / 0.2) ** 2) : 3.4 * sin(PI * clamp((u - 0.3) / 1.3)), t = bowl ? 0.7 : 1.1; return range(16, (k) => { const a = k / 16 * TAU, c = cos(a), q = c * w, dip = bowl ? 2.4 * (q / 7.5) ** 2 : 0; return [x, y + dip * (w / 7.5) + t * 0.5 * sin(a), q]; }); }); return K.soften(K.orient(K.loft(rows, { n: 57 })), 50); }
/** Coffee falling from the spout: from the origin down to -1, a little forward. */
export const stream = () => K.soften(K.orient(K.loft(range(17, (i) => { const t = i / 16, r = 1 - 0.38 * smooth(0, 0.7, t); return range(12, (k) => [-7 * Math.sqrt(t) + r * cos(k / 12 * TAU), -t, r * sin(k / 12 * TAU)]); }), { linear: true, n: 17 })), 60);
/** Coffee from a window of the column down to the pool (unit height), leaning on the column. */
export const trickle = (s) => { const g = K.grid(range(13, (i) => { const t = i / 12, y = 112 - t * 36, r = columnOut(max(78.5, y)) + (t < 0.05 ? -2 : 0.2), w = 0.6 * (1 - 0.45 * sin(min(1, t * 2.2) * PI / 2)) , d = 2.2 - 0.6 * t; return range(9, (k) => { const a = lerp(-w, w, k / 8), b = d * cos(lerp(-PI / 2, PI / 2, k / 8)); return [s * (r + b) * cos(a), y, (r + b) * sin(a)]; }); }), {}); return K.soften(s > 0 ? flip(g) : g, 60).translate(-s * 6, -112, 0); };
export { AX, CUP, FLOOR, JUG, LIP, STEM, TANK, funnelOut, inBoiler, inTop, SIEVE, PLATE, BED };
