// Shapes of the umbrella. Frame parts are made in the frame of the umbrella (y = 0 at the rib pivots); wires along +y from their pivot.
import * as K from '../../kit/index.js';
import { D, HALF, PI, RAD, TAU, abs, cos, hypot, max, min, sin } from './size.js';
import { HEM, K as ACROSS, ROWS, WIDTH } from './cloth.js';
import { OPEN } from './frame.js';
const { THREE, range, lerp, clamp, smooth } = K, { shaft: SH, crown: C, runner: R, handle: H } = D;
export const join = (...g) => K.merge(...g.flat(9).filter(Boolean));
const lieX = (g) => K.xf(g, { r: [0, 0, -90] });

/** Rod from y = 0 to y = len with an eye at both ends (pins across). */
export function link(len, r, flat = 0.75) { const rod = K.lathe([[0, 0], [r, 0], [r, len], [0, len]], { seg: 12 }), eye = (y, k = 1.5) => K.extrude(K.circlePts(r * k, 18), r * 1.5, { bevel: 0.25 }).translate(0, y, 0); void flat; return join(rod, eye(0), eye(len, 1.2)); }
export const pin = (l, r = 0.9) => K.xf(K.cyl(r, l, { seg: 12, bevel: 0.2 }), { r: [0, 0, 90], p: [l, 0, 0] });

// ---------------------------------------------------------------- cloth: one gore as a net of patches, tied to its joints
export const TILE = 6;
/** Position on the flat gore of joint (row, side, k): across -1..1 -> metres on the bind net. */
export function gore(detail = 1) {
  const nu = max(12, Math.round(30 * detail)), nk = max(1, Math.round(3 * detail)), pos = [], uv = [], sky = [], rim = [], idx = [], si = [], sw = [], J = ACROSS + 1, id = (row, side, k) => row * 2 * J + side * J + k, cols = ACROSS * nk;
  for (const side of [0, 1]) { const base = pos.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= cols; j++) {
    const t = j / cols, x = side ? t : t, dip = 1 - (1 - HEM(x)) * smooth(0.1, 1, i / nu), s = (i / nu) ** 0.9 * dip, w = WIDTH(s); let r = 0; while (r < ROWS.length - 2 && s > ROWS[r + 1]) r++; const f = (s - ROWS[r]) / (ROWS[r + 1] - ROWS[r]), k = min(ACROSS - 1, Math.floor(t * ACROSS + 1e-9)), g = t * ACROSS - k;
    const out = (side ? -1 : 1) * w * (1 - t); pos.push(out, -s * D.rib, 0); uv.push((side ? 1 - t * 0.5 : t * 0.5), 1 - s); const ang = -Math.atan2(out, D.R * s * cos(HALF) + 1e-6); sky.push([s, ang]); rim.push(j < cols ? max(0.15, min(1, w / 28)) : 0.1); si.push(id(r, side, k), id(r, side, k + 1), id(r + 1, side, k), id(r + 1, side, k + 1)); sw.push((1 - f) * (1 - g), (1 - f) * g, f * (1 - g), f * g);
    if (i < nu && j < cols) { const a = base + i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1; side ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); } } }
  // the lip: when it is rolled up the two halves of the fold end a layer apart; this strip closes them on the outside
  const lip = []; for (let i = 0; i < nu; i++) { const a = i * (cols + 1) + cols, c = a + cols + 1, o = (nu + 1) * (cols + 1), b = a + o, d = c + o; lip.push(a, b, c, b, d, c, a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  /** Where each joint sits on the flat gore, same order as id(). */
  const flat = ROWS.flatMap((s) => [0, 1].flatMap((side) => range(J, (k) => [(side ? -1 : 1) * WIDTH(s) * (1 - k / ACROSS), -s * D.rib, 0]))); return { g, sky, flat, rim, lip };
}

// ---------------------------------------------------------------- ribs and wires
export const RB = 13;                                                  // joints along a rib
export function rib(detail = 1) {
  const n = Math.round(44 * detail), L = D.rib, seg = 10, pos = [], nor = [], uv = [], idx = [], si = [], sw = []; for (let i = 0; i <= n; i++) { const s = i / n, r = D.wire.rib * (1 - 0.18 * s), x = s * (RB - 1), k = min(RB - 2, Math.floor(x)), f = x - k; for (let j = 0; j <= seg; j++) { const a = j / seg * TAU; pos.push(r * cos(a), -s * L, r * sin(a)); nor.push(cos(a), 0, sin(a)); uv.push(j / seg, s * 20); si.push(k, k + 1, 0, 0); sw.push(1 - f, f, 0, 0); if (i < n && j < seg) { const p = i * (seg + 1) + j, q = p + seg + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return g;
}
/** Knob on the end of a rib, the cloth is sewn to it. Origin at the end, the rib comes from +y. */
export const tip = () => K.lathe([[0, -7], [1.6, -6.7], [2.7, -5.4], [2.8, -4], [2, -2.8], [1.9, -1.4], [2.5, -0.6], [2.5, 7], [2.1, 8], [1.7, 8]], { seg: 18 });
/** Clip that holds the stretcher on the rib. */
export const clip = () => join(K.lathe([[1.8, -8], [2.7, -7.6], [2.7, 7.6], [1.8, 8]], { seg: 16 }), K.xf(pin(D.beside + 2.2, 1.1), { r: [0, -90, 0] }));

// ---------------------------------------------------------------- shaft, crown, runners
/** Slotted wheel the wires hang in. */
const wheel = (r, y0, y1, hole, slot, turn = 0, off = 0) => { const o = range(D.ribs, (i) => { const a = i / D.ribs * TAU + turn, w0 = off - slot / 2, w1 = off + slot / 2, q = (x, z) => [x * cos(a) - z * sin(a), x * sin(a) + z * cos(a)], b0 = Math.asin(w0 / r), b = Math.asin(w1 / r), e = TAU / D.ribs; return [q(r * cos(b0), w0), q(r - 5.2, w0), q(r - 5.2, w1), q(r * cos(b), w1), ...range(5, (k) => { const g = a + b + (e - b + b0) * (k + 1) / 6; return [r * cos(g), r * sin(g)]; })]; }).flat(); return K.xf(K.extrude(o, y1 - y0, { bevel: 0.35, holes: [K.circlePts(hole, 32).reverse()] }), { r: [90, 0, 0], p: [0, (y0 + y1) / 2, 0] }); };
export const shaft = () => K.lathe([[5.9, SH.bottom], [SH.r, SH.bottom], [SH.r, SH.top], [5.9, SH.top], [5.9, SH.bottom]], { seg: 32 });
export function crown() { const y = D.ferrule.top; return { hub: join(wheel(C.r + 3.6, -4.6, 3.4, SH.r + 0.02, 4.2, HALF), K.lathe([[SH.r, -12], [10.4, -12], [10.8, -11], [10.8, -4.6], [SH.r, -4.6]], { seg: 32 })), cap: K.lathe([[SH.r, 5.4], [18.4, 4.2], [18.6, 5], [16, 8.4], [11, 12], [8.6, 15], [8.2, 18], [SH.r, 18]], { seg: 48 }), ferrule: K.lathe([[0, 16], [8, 16], [8.6, 17], [8.6, 21], [7.4, 22.4], [6.6, 26], [5.4, y - 14], [6.4, y - 13], [6.6, y - 5], [5.4, y - 1.4], [3, y], [0, y]], { seg: 36 }) }; }
const sleeve = (y0, y1) => K.lathe([[SH.r + 0.25, y0], [R.tube, y0], [R.tube, y1], [SH.r + 0.25, y1], [SH.r + 0.25, y0]], { seg: 32 });
export const upper = () => join(wheel(R.flange, -4.4, 4.4, SH.r + 0.25, 7.4, HALF, 1.5), K.lathe([[SH.r + 0.25, 4.4], [R.r, 4.4], [R.r, R.up - 1], [R.r - 1, R.up], [SH.r + 0.25, R.up]], { seg: 32 }), K.lathe([[SH.r + 0.25, -R.down], [R.r - 1, -R.down], [R.r, -R.down + 1], [R.r, -4.4], [SH.r + 0.25, -4.4]], { seg: 32 }));
/** Lower runner with the grip ring and the long sleeve; a window for the catch at the height of the button when it is shut. */
export const WINDOW = 67;                                             // below the pivot plane
export function lower() { const w = 3.2, a = Math.asin(w / R.tube), tube = (y0, y1, g) => K.lathe([[SH.r + 0.25, y0], [R.tube, y0], [R.tube, y1], [SH.r + 0.25, y1], [SH.r + 0.25, y0]], { seg: 40, arc: TAU - 2 * g, start: 0 }); void tube; const cut = K.grid(range(41, (i) => { const b = PI / 2 + a + (TAU - 2 * a) * i / 40; return [[SH.r + 0.25, -WINDOW - 5], [R.tube, -WINDOW - 5], [R.tube, -WINDOW + 5], [SH.r + 0.25, -WINDOW + 5]].map(([r, y]) => [r * sin(b), y, r * cos(b)]); }), { closeV: true });
  return { body: join(wheel(R.flange, -4.4, 4.4, SH.r + 0.25, 4.4, HALF), sleeve(-WINDOW + 5, -4), sleeve(-R.sleeve, -WINDOW - 5), K.soften(K.orient(cut), 30)), grip: K.lathe([[R.tube, -34], [12.4, -33.4], [13, -32], [12.7, -30.6], ...range(6, (i) => [[12, -30 + i * 3.1], [12.5, -29.2 + i * 3.1], [12.5, -28.3 + i * 3.1], [12, -27.5 + i * 3.1]]).flat(), [13, -10.6], [12.4, -9.4], [R.tube, -9]], { seg: 40 }) }; }
/** Coil round the shaft: its height is stretched between two joints (0 bottom, 1 top), the wire keeps its shape. */
export function coil(turns = 30, r = 7.95, w = 0.6) {
  const n = turns * 18, seg = 7, pos = [], nor = [], uv = [], idx = [], si = [], sw = []; for (let i = 0; i <= n; i++) { const t = i / n, a = t * turns * TAU, f = clamp((t * turns - 0.8) / (turns - 1.6)); for (let j = 0; j <= seg; j++) { const b = j / seg * TAU, q = r + w * cos(b); pos.push(q * sin(a), w * sin(b), q * cos(a)); nor.push(cos(b) * sin(a), sin(b), cos(b) * cos(a)); uv.push(t, j / seg); si.push(0, 1, 0, 0); sw.push(1 - f, f, 0, 0); if (i < n && j < seg) { const p = i * (seg + 1) + j, k = p + seg + 1; idx.push(p, k, p + 1, p + 1, k, k + 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return g;
}
/** The little pawl in the shaft that holds the runner up; pivot at its lower end, pointing up. */
export const PAWL = { y: -OPEN - R.down - 19 };
export const pawl = () => K.extrude([[-0.9, -2], [0.9, -2], [1, 4], [4.2, 17.4], [3.4, 18.6], [-0.9, 18.6]], 2.6, { bevel: 0.3 });

// ---------------------------------------------------------------- handle
const HT = H.top, HB = H.bend;
/** Collar in two halves (side = ±1 on z) so that the catch can be seen; the button sits in front (+z)... on the side of +x. */
const SLOT = 0.36, OPENING = 4.7;                                      // half angle of the slot the lever rocks in; half height of the hole for the button
export function collar(side) {
  const o = H.outer, foot = HT - 43.4, b = BUTTON.y - 6.9, p0 = HT - 12, full = (y0, y1) => [...(y0 === null ? [[7.4, HT - 41.8], [7.4, foot], [o - 1.2, foot], [o - 0.8, foot + 0.5], [o - 0.8, HT - 41], [o, HT - 39]] : [[10.2, y0], [o, y0]]), ...(y1 === null ? [...[7.6, 4.6].flatMap((y) => [[o, HT - y], [o - 0.6, HT - y + 0.3], [o - 0.6, HT - y + 1.1], [o, HT - y + 1.4]]), [o, HT - 1.2], [o - 1.4, HT], [10.2, HT]] : [[o, y1], [10.2, y1]]), ...(y0 === null ? [[10.2, HT - 41.4]] : [])];
  const wall = [[14.3, b + OPENING], [o, b + OPENING], [o, p0], [14.3, p0]], foots = [[7.4, HT - 41.8], [7.4, foot], [o - 1.2, foot], [o - 0.8, foot + 0.5], [o - 0.8, b - OPENING], [14.3, b - OPENING], [14.3, HT - 41.8]], top = full(p0, null), all = full(null, null), sg = side, at = (prof, a) => prof.map(([r, y]) => [r * cos(a), y, sg * r * sin(a)]);
  const body = (prof, a0, a1, n) => K.soften(K.orient(K.grid(range(n + 1, (i) => at(prof, lerp(a0, a1, i / n))), { closeV: true })), 30), face = (prof, a) => { const g = K.flat(prof), p = g.attributes.position, nn = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x * cos(a), y, sg * x * sin(a)); nn.setXYZ(i, sin(a), 0, -sg * cos(a)); } return g; };
  const both = (g) => { const q = g.clone(), ix = q.index; if (ix) for (let k = 0; k < ix.count; k += 3) { const x = ix.getX(k + 1); ix.setX(k + 1, ix.getX(k + 2)); ix.setX(k + 2, x); } return q; };
  return { skin: join(body(all, SLOT, PI, 26), body(top, 0, SLOT, 4), body(wall, 0, SLOT, 4), body(foots, 0, SLOT, 4), face(all, SLOT), both(face(all, SLOT))), cut: join([[top, 0], [wall, 0], [foots, 0], [all, PI]].flatMap(([p, a]) => { const g = face(p, a); return [g, both(g)]; })) };
}
/** Wooden crook, bends to +x. */
export function crook() { const r = H.hook, path = [[0, HT - 44, 0], [0, HB + 8, 0], ...range(15, (i) => { const a = PI + PI * i / 14; return [r + r * cos(a), HB + r * sin(a), 0]; }), [2 * r, HB + 12, 0], [2 * r + 1.5, HB + 26, 0]]; return K.sweep(K.even(path, 90), { raw: true, seg: 130, ring: 28, r: (t) => H.r * (1 + 0.1 * smooth(0.8, 0.95, t)) * (t > 0.955 ? max(0.05, 1 - ((t - 0.955) / 0.045) ** 2.6) ** 0.5 : 1) }); }
export const cuff = () => K.lathe([[H.r - 0.2, HT - 46.5], [H.r + 1.2, HT - 46], [H.r + 1.4, HT - 44.6], [H.r + 0.8, HT - 43.8], [H.r - 0.2, HT - 43.6]], { seg: 36 });
/** Button with its lever and hook: rocks about a pin below. Pivot at the origin; button outward along +x, hook reaches in at the top. */
export const BUTTON = { x: 10.9, y: HT - 29.6 }, PRESS = 0.23;
export function button() { const lever = K.extrude([[-0.4, -11.2], [1.2, -11.2], [1.3, 0], [0.4, 11], [-3.2, 11], [-3.3, 7.9], [-1, 7.4], [-1, -1], [-0.4, -2]], 5, { bevel: 0.25 }), w = 3.6, c = 1.2, cap = K.xf(K.extrude([[-w + c, -w], [w - c, -w], [w - c * 0.3, -w + c * 0.3], [w, -w + c], [w, w - c], [w - c * 0.3, w - c * 0.3], [w - c, w], [-w + c, w], [-w + c * 0.3, w - c * 0.3], [-w, w - c], [-w, -w + c], [-w + c * 0.3, -w + c * 0.3]], 4.6, { bevel: 0.6 }), { r: [0, 90, 0], p: [4.9, -6.6, 0] }); return { lever, cap, pivot: K.xf(K.cyl(1, 7, { seg: 12 }), { r: [90, 0, 0], p: [0, 0, -3.5] }) }; }

// ---------------------------------------------------------------- strap, stand
export const SB = 14, STRAP = { s: 0.66, len: 215, w: 17 };
export function strap() { const n = 56, pos = [], nor = [], uv = [], idx = [], si = [], sw = [], T = 0.5, L = STRAP.len, W = STRAP.w / 2, ring = [[-W, T], [W, T], [W, T], [W, -T], [W, -T], [-W, -T], [-W, -T], [-W, T]], N = [[0, 1], [0, 1], [1, 0], [1, 0], [0, -1], [0, -1], [-1, 0], [-1, 0]]; for (let i = 0; i <= n; i++) { const s = i / n, x = s * (SB - 1), k = min(SB - 2, Math.floor(x)), f = x - k, q = i === n ? 0.6 : i === n - 1 ? 0.9 : 1; ring.forEach(([a, b], j) => { pos.push(s * L, a * q, b); nor.push(0, ...N[j]); uv.push(s * L / 20, a / 20 + 0.5); si.push(k, k + 1, 0, 0); sw.push(1 - f, f, 0, 0); if (i < n && j % 2 === 0) { const p = i * 8 + j, u = p + 8; idx.push(p, u, p + 1, p + 1, u, u + 1); } }); } const e = n * 8; idx.push(e, e + 4, e + 2, e, e + 5, e + 4);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); return g; }
const ST = D.stand;
export function stand() { const [, pz] = ST.post, y = ST.y + ST.clip; return { base: K.lathe([[0, 0], [ST.base - 3, 0], [ST.base, 2], [ST.base, ST.h - 3], [ST.base - 1.2, ST.h - 0.4], [ST.base - 3, ST.h], [ST.base - 9, ST.h], [ST.base - 10, ST.h - 1], [ST.base - 10, ST.h - 4], [0, ST.h - 4]], { seg: 96 }), stone: K.xf(new THREE.CircleGeometry(ST.base - 9.8, 96), { r: [-90, 0, 0], p: [0, ST.h - 0.8, 0] }), ring: K.lathe([[ST.base + 0.05, 4.5], [ST.base + 0.9, 5], [ST.base + 0.9, 8], [ST.base + 0.05, 8.5]], { seg: 96 }), post: join(K.lathe([[0, ST.h - 2], [15, ST.h - 2], [15, ST.h + 3], [11, ST.h + 5], [8, ST.h + 9], [7, ST.h + 16], [7, y + 16], [6, y + 18], [0, y + 18]], { seg: 32 }).translate(0, 0, pz)), arm: join(K.box(9, 10, abs(pz) - H.r - 1.5, 2).translate(0, y, pz + (abs(pz) - H.r - 1.5) / 2), K.lathe([[H.r + 0.15, y - 8], [H.r + 3.6, y - 8], [H.r + 4, y - 7], [H.r + 4, y + 7], [H.r + 3.6, y + 8], [H.r + 0.15, y + 8], [H.r + 0.15, y - 8]], { seg: 40 }), K.xf(K.lathe([[0, 0], [5, 0], [5, 5], [3.8, 6.4], [0, 7]], { seg: 24 }), { r: [0, 0, 90], p: [-H.r - 3, y, 0] })) }; }
/** A drop of rain, falling along -y, and a round one. */
export const drop = () => K.lathe([[0, -2.4], [1.6, -1.8], [2.2, -0.2], [1.6, 2], [0.7, 5.4], [0, 9]], { seg: 10 });
void lieX; void hypot; void RAD;
