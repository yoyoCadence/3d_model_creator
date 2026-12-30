// Shapes used many times: toothed wheels, sectors, levers, fingers, bevels, racks. Geometry only. Outlines are drawn in (u, w) seen from above; slab() lays them flat.
import * as K from '../../kit/index.js';
import { D, N, STEP, RAD, TAU, EV } from './size.js'; import { TOOTH, FINGER, PAWL, PIVOT, P, NOSE, NIB, RESET, resetLift } from './contact.js';
const { cos, sin, PI, max, min, hypot } = Math, { range, xf, lathe, THREE } = K;
export const join = (...g) => K.merge(...g.flat(9).filter(Boolean));
export const BRASS = [0.72, 0.44, 0.125], GILT = [0.8, 0.53, 0.18], STEEL = [0.5, 0.53, 0.56], BRIGHT = [0.62, 0.65, 0.68], BRONZE = [0.56, 0.27, 0.105], GREY = [0.2, 0.225, 0.245], RED = [0.5, 0.075, 0.035];   // linear colours for the shared metal
export const paint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const polar = (r, a) => [r * cos(a * RAD), r * sin(a * RAD)];
export const arc = (r, a, b, n) => range(n, (i) => polar(r, a + (b - a) * i / (n - 1)));
const area = (o) => o.reduce((s, p, i) => { const q = o[(i + 1) % o.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), ccw = (o) => (area(o) < 0 ? o.slice().reverse() : o);
/** A flat piece with its outline in (u, w), from the height a to b. */
export const slab = (outline, a, b, { holes = [], bevel = 0, crease = 24 } = {}) => K.extrude(ccw(outline), b - a, { holes: holes.map((h) => ccw(h)), bevel, bevelSeg: 1, crease }).rotateX(-PI / 2).translate(0, (a + b) / 2, 0);
/** A flat piece standing in the x-y plane, z from a to b. */
export const plate = (outline, a, b, o = {}) => K.extrude(ccw(outline), b - a, { bevelSeg: 1, crease: 24, ...o, holes: (o.holes ?? []).map((h) => ccw(h)) }).translate(0, 0, (a + b) / 2);
/** A flat piece standing across the machine: outline [z, y], x from a to b. */
export const cross = (outline, a, b, o = {}) => plate(outline.map(([z, y]) => [-z, y]), a, b, { ...o, holes: (o.holes ?? []).map((h) => h.map(([z, y]) => [-z, y])) }).rotateY(PI / 2);
export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
export const block = (x0, y0, z0, x1, y1, z1, r = 0) => K.box(x1 - x0, y1 - y0, z1 - z0, r, 1).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
/** Round bar standing up, or along x or z. */
export const rod = (x, z, y0, y1, r, seg = 14, bevel = 0.5) => K.cyl(r, y1 - y0, { seg, bevel }).translate(x, y0, z);
export const along = (dir, at, a, b, r, seg = 14, bevel = 0.5) => { const g = K.cyl(r, b - a, { seg, bevel }); if (dir === 'x') g.rotateZ(-PI / 2).translate(a, at[0], at[1]); else g.rotateX(PI / 2).translate(at[0], at[1], a); return g; };
export const ring = (r0, r1, a, b, seg = 24) => lathe([[r0, a], [r1, a], [r1, b], [r0, b], [r0, a]], { seg });
export const mirror = (g) => xf(g.clone(), { s: [-1, 1, 1] }), flip = (g) => xf(g.clone(), { s: [1, 1, -1] });
const teeth = (r, m, centres, step, [wr, wt] = TOOTH) => centres.flatMap((c) => [[r - 1.12 * m, -wr], [r + 0.92 * m, -wt], [r + 0.92 * m, wt], [r - 1.12 * m, wr]].map(([q, f]) => polar(q, c + f * step)));

// ---------------------------------------------------------------- figure wheel, digits rising with +rotation.y; digit d stands to the front when the wheel has turned d teeth
const W = D.wheel;
/** Angle round the wheel of the zeroing fingers' first peg, and of the foot of the lever. */
export const PEG = 45, FOOT = 90;
const wedge = (a0, a1, a2, r0, r1, y, h) => { const at = (r, a, z) => { const [u, w] = polar(r, a); return [u, z, -w]; }, S = [[a0, 0], [a1, h], [a2, h], [a2, 0]]; return K.soften(K.orient(join(K.grid([r0, r1].map((r) => S.map(([a, z]) => at(r, a, y + z))), { closeV: true }), ...[r0, r1].map((r, k) => K.fan(S.map(([a, z]) => at(r, a, y + z)), !!k)))), 20); };
export function figureWheel() {
  const n = 4, holes = range(n, (i) => { const a = i * 90 + 45, b = a + 90, o = W.wall - 3.2; return [...arc(o, a + 5, b - 5, 7), ...arc(W.hub + 2, a + 13, b - 13, 3).reverse()]; });
  const disc = slab(teeth(W.r, W.m, range(W.n, (i) => i * STEP), STEP), W.y0, W.y1, { holes: [...holes, K.circlePts(W.bore, 20)] });
  const drum = lathe([[W.wall, W.y1], [W.drum + 0.7, W.y1], [W.drum + 0.7, W.y1 + 0.9], [W.drum, W.y1 + 1.5], [W.drum, W.top - 1.5], [W.drum + 0.7, W.top - 0.9], [W.drum + 0.7, W.top], [W.wall, W.top], [W.wall, W.y1]], { seg: 36 });
  const tip = 90 - (NIB.foot + NIB.free) - 9 * STEP, nibs = range(4, (k) => wedge(tip + k * 90, tip - NIB.ramp + k * 90, tip - NIB.ramp - NIB.flat + k * 90, W.wall + 0.2, W.drum, W.top - 0.2, W.nib + 0.2)), [p0, p1] = D.axle.nib, pt = D.axle.nib[2] / 32 / RAD;
  const pegs = range(4, (k) => slab([polar(p0, PEG + k * 90 - pt), polar(p0, PEG + k * 90), polar(p1, PEG + k * 90), polar(p1, PEG + k * 90 - pt)], ...D.axle.ny));
  return join(paint(join(disc, drum, ring(W.bore, W.hub, W.y1 - 0.1, 6, 16)), BRASS), paint(join(nibs), RED), paint(join(pegs), STEEL));
}
/** The band of figures for a column of this side, to be covered by look.digits(): upper half of the picture for falling figures, lower half for rising ones. */
export function band(side) { const a = W.y1 + 1.6, b = W.top - 1.6, r = W.drum + 0.12, n = 40; const g = K.grid(range(n + 1, (i) => { const [u, w] = polar(r, -90 - side * (i - 0.5) * STEP); return [[u, a, -w], [u, b, -w]]; }), {}); const uv = g.attributes.uv; for (let i = 0; i <= n; i++) for (let j = 0; j < 2; j++) uv.setXY(i * 2 + j, side > 0 ? 1 - i / n : i / n, (side > 0 ? 0.5 : 0) + j / 2); g.userData.open = true; return outward(g); }
/** Turns an open band of faces so that it is seen from outside. */
const outward = (g) => { const p = g.attributes.position, q = g.attributes.normal; if (p.getX(0) * q.getX(0) + p.getZ(0) * q.getZ(0) < 0) { const I = g.index; for (let i = 0; i < I.count; i += 3) { const t = I.getX(i); I.setX(i, I.getX(i + 1)); I.setX(i + 1, t); } for (let i = 0; i < q.count; i++) q.setXYZ(i, -q.getX(i), -q.getY(i), -q.getZ(i)); } return g; };
/** Bracket that carries a wheel: a sleeve round the axle and an arm to the post behind. */
export function bracket() { const { u, w } = D.post, l = hypot(u, w), n = [-w / l, u / l], at = (d, s) => [u * d + n[0] * s, w * d + n[1] * s], o = [...range(12, (i) => { const a = Math.atan2(w, u) / RAD + 28 + i * (304 / 11); return polar(17, a); }), at(0.32, -4.5), at(0.86, -4), ...range(9, (i) => { const a = Math.atan2(w, u) / RAD - 120 + i * 30, [x, y] = polar(10, a); return [u + x, w + y]; }), at(0.86, 4), at(0.32, 4.5)]; return join(slab(o, -9, -4.9, { holes: [K.circlePts(8, 16)] }), ring(7.6, 9.8, -9, 5.4, 14), ring(D.post.r - 0.05, 10, -14, -4.5, 12).translate(u, 0, -w)); }

// ---------------------------------------------------------------- axle with its zeroing fingers, one per wheel; at rotation 0 they stand where digit 0 is
export function fingers() { const [a, b] = D.axle.fy, t = D.axle.fw / 32 / RAD, r = D.axle.fr; return range(N, (i) => join(paint(join(ring(D.axle.r - 0.1, 11, a, b, 12), ...[0, 180].map((k) => slab([polar(10, PEG + k - 20), polar(24, PEG + k), polar(r, PEG + k), polar(r, PEG + k + t), polar(10, PEG + k + t + 20)], a, b))), STEEL)).translate(0, i * D.pitch, 0)); }
export const pinion = (n, m, a, b, r = 5) => slab(teeth(n * m / 2, m, range(n, (i) => -90 + i * 360 / n), 360 / n), a, b, { holes: r ? [K.circlePts(r, 12)] : [] });

// ---------------------------------------------------------------- sector, for a giver whose digits rise with +rotation.y; k = 0 is the one that sets the type
const S = D.sector;
const arcPiece = (a, b) => { const c = []; for (let x = Math.ceil((a - 4.5) / STEP) * STEP + 4.5; x <= b; x += STEP) c.push(x); return c; };
export function sector(type = false) {
  const m = 14, arcs = type ? [[-97 + 4, 110]] : [[-81 - m, m], [99 - m, 180 + m]], o = []; const core = 23;
  arcs.forEach(([a, b], k) => { const c = arcPiece(a, b), a1 = c[0] - 4, b1 = c.at(-1) + 4; o.push(polar(core, a1 - (type ? 30 : 8)), polar(W.rf, a1), ...teeth(S.r, W.m, c, STEP), polar(W.rf, b1), polar(core, b1 + (type ? 30 : 8))); if (type) { const from = b1 + 30, to = a1 - 30 + 360; for (let q = from + 15; q < to; q += 15) o.push(polar(core, q)); } else { const from = b1 + 8, to = (k ? arcPiece(...arcs[0])[0] + 360 : arcPiece(...arcs[1])[0]) - 4 - 8; for (let q = from + 12; q < to; q += 12) o.push(polar(core, q)); } });
  const windows = arcs.flatMap(([a, b]) => { const c = arcPiece(a, b), a1 = c[0], b1 = c.at(-1), n = type ? 5 : 3, w = (b1 - a1) / n; return range(n, (i) => { const p = a1 + i * w, q = p + w; return [...arc(40, p + 3.4, q - 3.4, 4), ...arc(25.5, p + 6.5, q - 6.5, 2).reverse()]; }); });
  const skirt = (a, b, y0, y1) => { const c = arcPiece(a, b); return slab([...arc(43, c[0] - 3, c.at(-1) + 3, 9).reverse(), ...teeth(S.r, W.m, c, STEP)], y0, y1); };
  const extra = type ? [skirt(-97 + 4, m, S.right[0], S.left[0]), skirt(-7, 110, S.left[1], S.front[1])] : [skirt(-81 - m, m, S.right[0], S.left[0])];
  const t = 4 / 19 / RAD, peg = slab([polar(16.5, PEG - t), polar(16.5, PEG), polar(21.5, PEG), polar(21.5, PEG - t)], 2.9, 11);
  return join(paint(join(slab(o, ...S.left, { holes: [...windows, K.circlePts(S.axle + 0.2, 16)] }), extra, ring(S.axle + 0.2, S.hub, -5, -2.9, 16), ring(S.axle + 0.2, 11.5, 2.9, 4, 16)), BRONZE), paint(peg, STEEL));
}
export function sectorFingers() { const t = 4 / 19 / RAD, r = 21.5; return range(N, (i) => paint(join(ring(S.axle - 0.1, 11, 4.6, 10.4, 12), slab([polar(9, PEG - 20), polar(13, PEG), polar(r, PEG), polar(r, PEG + t), polar(9, PEG + t + 25)], 4.6, 10.4), ring(S.axle - 0.1, 10, -8, -5.2, 12)), STEEL).translate(0, i * D.pitch, 0)); }

// ---------------------------------------------------------------- carry lever, its pawl, the fingers of a carry axle
const chain = (pts, n = 10) => { const out = [], back = []; pts.forEach(([x, y, r], i) => { const a = pts[max(0, i - 1)], b = pts[min(pts.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; if (i > 0 && i < pts.length - 1) { out.push([x + nx * r, y + ny * r]); back.push([x - nx * r, y - ny * r]); } else { const c = Math.atan2(i ? ny : ny, nx) / RAD, cap = range(n / 2 + 1, (k) => { const [u, w] = polar(r, c + (i ? -1 : 1) * 180 * k / (n / 2)); return [x + u, y + w]; }); if (i) out.push(...cap); else out.unshift(...cap.slice().reverse()); } }); return [...out, ...back.reverse()]; };
/** Height of the catch that holds a lever up once the nib has gone by: a pin with a spring behind it, in the hub, and two grooves in the spindle. */
export const CATCH = 46.5;
/** Lever with its pivot at the origin (the spindle), heights from the wheel it is warned by; swing is a negative rotation.y. */
export function lever() {
  const rel = ([u, w]) => [u - P[0], w - P[1]], foot = rel([0, 42.5]), top = D.pitch, piv = rel(PIVOT), nose = rel(NOSE), hw = NIB.foot * RAD * 42.5;
  const arm = (pts, a, b) => slab(chain(pts, 6), a, b, { holes: [K.circlePts(4.4, 14)] }), hub = lathe([[4.4, 24], [6.2, 24], [6.2, 57], [4.4, 57], [4.4, 24]], { seg: 16 });
  const lug = slab([[6.2, -3], [8.4, 8], [10, nose[1] - 6], [10, nose[1] + 5.4], [7.4, nose[1] + 5.4], [5.7, nose[1] + 1], ...arc(D.carry.nose, 30, 270, 8).slice(0, -1).map(([u, w]) => [u, w + nose[1]]), [0, nose[1] - D.carry.nose], [4, nose[1] - 7], [3, 4]], 32, 36);
  return join(paint(join(hub, arm([[0, 0, 5.5], [0, foot[1] * 0.5, 3.6], [0, foot[1] - 1.5, 3]], 24.2, 28), slab([[-hw, foot[1] - 3.4], [hw, foot[1] - 3.4], [hw, foot[1] + 2.4], [-hw, foot[1] + 2.4]], W.top + D.lever.gap, 24.4), lug, arm([[0, 0, 5.8], [piv[0] * 0.5, piv[1] * 0.5, 4], [...piv, 4.6]], top + 4.6, top + 8.4)), BRIGHT), paint(lathe([[0, top + 3], [2, top + 3], [2, top + 10], [0, top + 10]], { seg: 10 }).translate(piv[0], 0, -piv[1]), BRASS), paint(lathe([[0, 0], [0.9, 0.7], [2.1, 0.7], [2.1, 5.4], [1.3, 6], [0, 6]], { seg: 8 }).rotateZ(PI / 2).translate(-4.3, CATCH, 0), GILT), paint(xf(K.sweep([[0, 0, 0], [6, 0, 3.5], [11, 0, 3], [15, 0, 0]].map(([x, y, z]) => [piv[0] - x + 2, top + 1.5, -piv[1] - 5.5 - z * 0.6]), { r: 0.45, ring: 5 }), {}), BRASS)); }
export const pawl = () => paint(slab(chain(PAWL.map(([u, w, r]) => [u - PIVOT[0], w - PIVOT[1], r]), 12), -3, 3), GILT);
/** Finger of a carry axle with the slope behind it that puts the lever back, first touch at angle 0; the axle turns with +rotation.y. */
export function carryFinger() { const [y0, y1] = D.carry.y, last = FINGER.at(-1), curve = FINGER.filter((_, i) => i % 2 === 0 || i === 24).map(([a, r]) => polar(r, a)), blade = slab([polar(5, 60), polar(12, 14), polar(FINGER[0][1] - 9, 2.5), ...curve, polar(last[1] - 9, last[0] - 1.5), polar(12, last[0] - 22), polar(5, last[0] - 50)], y0, y1);
  const n = 10, a0 = -RESET[0] + 1.2, a1 = -RESET[1] - 7, wide = 6.4, r0 = 34, r1 = 43.2, low = (a) => 36.25 + D.lever.warn * resetLift(0, (-a - wide) * 50 / 720 + EV.carry) + 0.12, rows = range(n + 1, (i) => { const a = a0 + (a1 - a0) * i / n, b = low(a), at = (r, y) => { const [u, w] = polar(r, a); return [u, y, -w]; }; return [at(r0, b), at(r1, b), at(r1, y1 + 0.3), at(r0, y1 + 0.3)]; });
  const tab = K.soften(K.orient(join(K.grid(rows, { closeV: true }), K.fan(rows[0]), K.fan(rows.at(-1), true))), 25), web = slab([polar(5, a0 - 2 + 35), polar(r0 + 1, a0 - 1), polar(r0 + 1, a1 + 1), polar(5, a1 - 35)], y0 + 1.6, y1 + 0.15); return join(paint(join(blade, tab), RED), paint(join(web, ring(5.9, 10.5, y0 - 3, y1 + 1.5, 16)), BRASS)); }

// ---------------------------------------------------------------- bevel wheels, racks, wedges
/** Bevel wheel round z, big end at z = 0, teeth running to a point at z = H (the pitch radius of its partner); tooth 0 at +x. */
export function bevel(n, m, H, { face = 0.32, bore = 0, hub = 9 } = {}) { const R = n * m / 2, L = hypot(R, H) * face * H / hypot(R, H), g = K.extrude(teeth(R, m, range(n, (i) => i * 360 / n), 360 / n, [0.27, 0.07]), L, { crease: 24, holes: R > 30 ? range(6, (i) => [...arc(R * 0.78, i * 60 + 6, i * 60 + 54, 6), ...arc(hub + 4, i * 60 + 16, i * 60 + 44, 4).reverse()]) : [] }); const s = H / R;
  K.warp(g, ([x, y, z]) => { const u = z + L / 2, k = 1 - u / H, r = hypot(x, y), d = r - R; return r > R * 0.72 ? [x * k, y * k, u + max(-1.4 * m, d) * k * min(1, 1 / s) * 0.6] : [x, y, u < L / 2 ? -1.4 * m * 0.6 : min(L, 4)]; }, 30); return join(g, xf(K.cyl(hub, L + 7, { seg: 18, bevel: 0.6 }), { r: [90, 0, 0], p: [0, 0, -6] })); }
/** Puts a bevel where its pitch cone ends in `apex`; dir: unit vector from the wheel to the apex, to: unit vector from its axle to the partner's side; a tooth stands there, or a gap. */
export function seat(g, apex, dir, to, H, turn = 0) { const z = new THREE.Vector3(...dir), x = new THREE.Vector3(...to), y = new THREE.Vector3().crossVectors(z, x); g.rotateZ(turn); return g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, z)).translate(...apex.map((v, i) => v - dir[i] * H)); }
/** Teeth of a rack along x with its pitch line at z = 0, pointing to -z; places: x of the tooth middles. */
export const rackTeeth = (m, places, y0, y1, back = 3) => { const p = PI * m, o = places.flatMap((x) => [[-0.31, -1.12], [-0.13, 0.92], [0.13, 0.92], [0.31, -1.12]].map(([f, h]) => [x + f * p, h * m])); const a = places[0] - p / 2, b = places.at(-1) + p / 2; return slab([[a, -1.12 * m - back], [a, -1.12 * m], ...o, [b, -1.12 * m], [b, -1.12 * m - back]], y0, y1); };
/** Wedge on a bar: rises to +x from height 0 at x = -4.5, high enough for the lift; dir = -1 mirrors it. */
export const ramp = (lift, dir, y, z0, z1) => { const h = lift + 9; z0 += 1.3; z1 -= 1.3; const o = [[-4.5, 0], [-4.5 + h, h], [-4.5 + h + 5, h], [-4.5 + h + 5, 0]].map(([x, v]) => [x * dir, v + y]); return plate(o, z0, z1); };
/** The shoe that rides on it. */
export const shoe = (dir, y, z0, z1) => plate([[-4.5, 0], [4.5, 9], [4.5, 12], [-4.5, 12]].map(([x, v]) => [x * dir, v + y]), z0, z1);
/** Coil spring from 0 to 1 along x, radius r (scaled in x when it is pressed). */
export const spring = (L, r, turns = 9, t = 0.7) => K.sweep(range(turns * 10 + 1, (i) => { const a = i / 10 * TAU; return [L * i / (turns * 10), r * cos(a), r * sin(a)]; }), { r: t, ring: 5, raw: true });
export const screw = (x, y, z, r = 3.4, a = 0.4) => join(xf(lathe([[0, 0], [r, 0], [r, r * 0.35], [r * 0.75, r * 0.62], [0, r * 0.68]], { seg: 12 }), { r: [90, 0, 0], p: [x, y, z] }), xf(K.box(r * 1.5, r * 0.24, 0.3), { r: [0, 0, a * 180 / PI], p: [x, y, z + r * 0.68] }));
export const project = (g, w, h = w, cx = 0, cy = 0, [u0, v0, u1, v1] = [0, 0, 1, 1]) => { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = u0 + (u1 - u0) * ((p.getX(i) - cx) / w + 0.5); uv[i * 2 + 1] = v0 + (v1 - v0) * ((p.getY(i) - cy) / h + 0.5); } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
