// Every number of the mill, in metres. The drawing, the model, the wind calculation and the checks all read this table.
// Ground is y = 0 (the display base lies below it), the wind comes from +z, x is the mill's left. az: angle about the y axis, 0 = front.
const { sin, cos, tan, atan2, hypot, max, min, abs, PI, sqrt } = Math, RAD = PI / 180;
export const D = {
  yard: { r: 8.9, h: 0.5 },
  base: { r0: 4.66, r1: 4.36, top: 5.42, wall: 0.42 },                                              // brick octagon: distance from the axis to a face, bottom and top
  stage: { y: 5.7, r: 7.35, plank: 0.07, rail: 1.05, foot: 3.25 },                                   // foot: height where the struts leave the wall
  smock: { y0: 5.86, y1: 14.84, thatch: 0.25, board: 0.03, soft: 16,                                // soft: how sharp the eight corners of the thatch are
    out: [[5.86, 4.78], [6.5, 4.47], [8, 4.1], [10.5, 3.62], [13, 3.14], [15.12, 2.74]] },            // height, distance from the axis to the outside of the thatch
  floors: { meal: 5.7, stone: 8.55, bin: 11.35, dust: 13.1 },
  curb: { y: 15.12, r: 2.42, h: 0.2, skirt: [2.98, 14.86, 15.5] },
  // stations of the cap from the back to the front: z, half width, ridge height above the eaves
  cap: { y: 15.42, thatch: 0.24, st: [[-3.15, 1.5, 1.35], [-2.7, 2.15, 1.85], [-1.6, 2.75, 2.45], [0, 3.05, 2.86], [1.5, 2.98, 3.02], [2.75, 2.72, 3.06]], front: 2.75 },
  shaft: { hub: 16.45, z: 4.15, tilt: 12, r: 0.29, tail: -1.95 },                                   // where the stocks cross the shaft
  sail: { R: 10.25, from: 1.95, to: 10.1, bars: 26, wide: 1.98, lead: 0.44, stock: [0.36, 0.2], gap: 0.4, rest: 45 },
  brake: { cogs: 61, pitch: 0.145, face: 0.17, cog: [0.066, 0.115, 0.16], rim: 0.24 },               // cog: along the pitch, across it, length
  wallower: { cogs: 32, y: 14.32 },
  king: { r: 0.235, top: 14.98, foot: 10.24 },
  spur: { cogs: 96, pitch: 0.105, y: 10.72, h: 0.17, cog: [0.05, 0.12, 0.12] },
  nut: { staves: 24, h: 0.3 },
  stone: { az: [35, 145], r: 0.7, bed: 0.28, run: 0.3, gap: 0.012, casing: 0.86, hood: 0.78, eye: 0.13 },
  hoist: { x: 2.26, z: 0.24, y: 13.72, wheel: 0.4, at: 0.6, ring: 14.12, drum: 0.24, hatch: 0.94, sack: [0.27, 0.86] },
  open: { faces: [1, 2, 3], turn: 135, out: [0.5, 0.37] },                                          // walls that slide round to the back: how far out while moving, and when parked
  door: { w: 2.1, h: 2.75 }, port: { w: 0.96, h: 1.95 },                                             // cart doors in the base, door to the stage
  hopper: 2.74, bin: [0.88, 0.6],                                                                 // distance of hoppers and bins from the axis; size and height of a bin
  brakeRope: [0.55, 16.1, -4.4],                                                                   // end of the brake pole behind the cap
  tail: { long: [6.0, 15.72, 0.35], short: [3.1, 15.72, -2.45], root: [0, 15.95, -3.22], foot: [0, 6.55, -6.62], w: 0.26 },
};
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), mul = (a, k) => a.map((v) => v * k), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => hypot(...a), unit = (a) => mul(a, 1 / len(a)), mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const table = (rows) => (x) => { let i = 0; while (i < rows.length - 2 && x > rows[i + 1][0]) i++; const [a, b] = [rows[i], rows[i + 1]], t = clamp((x - a[0]) / (b[0] - a[0])); return a.slice(1).map((v, k) => lerp(v, b[k + 1], t)); };
/** Smooth curve through a table (Catmull-Rom on the values). */
const curve = (rows) => (x) => { let i = 0; while (i < rows.length - 2 && x > rows[i + 1][0]) i++; const h = rows[i + 1][0] - rows[i][0], t = clamp((x - rows[i][0]) / h), m = (k, c) => { const a = rows[max(0, k - 1)], b = rows[min(rows.length - 1, k + 1)]; return (b[c] - a[c]) / (b[0] - a[0]); };
  return rows[i].slice(1).map((v, k) => { const c = k + 1, w = rows[i + 1][c], t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * h * m(i, c) + (3 * t2 - 2 * t3) * w + (t3 - t2) * h * m(i + 1, c); }); };

// ------------------------------------------------------------------ the eight-sided bodies
/** Radius of an octagon with softened corners in the direction az (radians); k large = sharp. */
export const octa = (az, apothem, k = 400) => { let s = 0; for (let i = 0; i < 8; i++) { const c = cos(az - i * PI / 4); if (c > 0) s += c ** k; } return apothem / s ** (1 / k); };
const OUT = curve(D.smock.out);
export const apothem = (y) => OUT(y)[0];
/** Outside of the thatch; d deeper inside. */
export const smock = (az, y, d = 0) => { const r = octa(az, apothem(y) - d, D.smock.soft); return [r * sin(az), y, r * cos(az)]; };
export const brick = (az, y, d = 0) => { const B = D.base, r = octa(az, lerp(B.r0, B.r1, y / B.top) - d); return [r * sin(az), y, r * cos(az)]; };
export const ring = (y, a, n = 8, turn = PI / 8) => Array.from({ length: n }, (_, i) => { const t = i * 2 * PI / n + turn, r = a / cos(PI / n); return [r * sin(t), y, r * cos(t)]; });
export const polar = (az, r, y) => [r * sin(az), y, r * cos(az)];

// ------------------------------------------------------------------ the cap: a boat turned upside down
const ST = curve(D.cap.st), ARCH = curve([[0, 1], [0.12, 0.985], [0.35, 0.9], [0.6, 0.72], [0.8, 0.47], [0.93, 0.22], [1, 0]]);
/** Point on the outside of the cap: z along it, t across (-1 = right eave, 0 = ridge, 1 = left eave); d deeper inside. */
export const cap = (z, t, d = 0) => { const [w, h] = ST(z), a = abs(t), x = (1 - (1 - a) ** 1.35) * 0.5 + a * 0.5; return [Math.sign(t) * (w - d) * x, D.cap.y + (h - d) * ARCH(x)[0], z]; };

// ------------------------------------------------------------------ shaft, wheels
const T = D.shaft.tilt * RAD;
export const AXIS = [0, sin(T), cos(T)], HUB = [0, D.shaft.hub, D.shaft.z], UPP = [0, cos(T), -sin(T)];          // UPP: straight up in the plane of the sails
/** Point of the windshaft, s metres in front of the crossing of the stocks. */
export const onShaft = (s) => add(HUB, AXIS, s);
export const BRAKE = (() => {
  const B = D.brake, r = B.cogs * B.pitch / (2 * PI), rw = D.wallower.cogs * B.pitch / (2 * PI);
  // the pitch point of both wheels: in front of the king post, at the height of the wallower. Find the place on the shaft whose wheel passes through it.
  const P = [0, D.wallower.y, rw], s = dot(sub(P, HUB), AXIS), C = onShaft(s); return { r, rw, s, center: C, reach: len(sub(P, C)), pitchPoint: P };
})();
export const SPUR = (() => { const r = D.spur.cogs * D.spur.pitch / (2 * PI), rn = D.nut.staves * D.spur.pitch / (2 * PI); return { r, rn, a: r + rn }; })();
/** Outline of a cog, w along the pitch, l from root to tip. The flanks lean in towards the tip, or the cogs would catch each other coming and going. */
export const cogShape = (w, l) => [[-w / 2, 0], [w / 2, 0], [w * 0.5, l * 0.36], [w * 0.36, l * 0.72], [w * 0.17, l], [-w * 0.17, l], [-w * 0.36, l * 0.72], [-w * 0.5, l * 0.36]];
export const RATIO = { king: D.brake.cogs / D.wallower.cogs, stone: D.brake.cogs / D.wallower.cogs * D.spur.cogs / D.nut.staves };

// ------------------------------------------------------------------ straight timbers: { a, b, w, t, up } — w across, t along up
export const beam = (a, b, w, t = w, up = [0, 1, 0], o = {}) => ({ a, b, w, t, up, ...o });
export const axes = ({ a, b, up }) => { const z = unit(sub(b, a)); let x = cross(up, z); if (len(x) < 1e-4) x = cross([0, 0, 1], z); if (len(x) < 1e-4) x = [1, 0, 0]; x = unit(x); return [x, cross(z, x), z]; };
export const corners = (B) => { const [x, y] = axes(B), out = []; for (const [p, k] of [[B.a, 1], [B.b, B.end ?? 1]]) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push(add(add(p, x, i * B.w * k / 2), y, j * B.t * k / 2)); return out; };

// ------------------------------------------------------------------ stage: deck, joists, struts, railing
const S = D.stage, face = (k) => k * PI / 4, edge = (k) => face(k) + PI / 8;
export const STAGE = (() => {
  const joists = [], struts = [], rails = [], posts = [], y = S.y - S.plank, inn = D.base.r1, side = (r, k) => ring(0, r, 8, PI / 8).map(([x, , z]) => [x, z])[k];
  for (let k = 0; k < 8; k++) for (const o of [-0.5, 0.5]) {                                         // two joists and two struts to each face, at right angles to the wall
    const n = polar(face(k), 1, 0), e = [n[2], 0, -n[0]], at = (r, yy) => add([n[0] * r, yy, n[2] * r], e, o * 2.35); joists.push(beam(at(inn - 0.35, y - 0.11), at(S.r - 0.1, y - 0.11), 0.16, 0.2)); struts.push(beam(at(inn + 0.03 + (S.y - S.foot) * 0.055, S.foot), at(S.r - 0.55, y - 0.24), 0.15, 0.17));
  }
  const R = S.r - 0.12, hoop = (r, yy, w, t) => { const q = ring(yy, r); return q.map((p, i) => beam(p, q[(i + 1) % 8], w, t)); };
  joists.push(...hoop(S.r - 0.55, y - 0.31, 0.16, 0.18));
  const q = ring(0, R); for (let k = 0; k < 8; k++) for (let i = 0; i < 4; i++) { const p = mix(q[k], q[(k + 1) % 8], i / 4); posts.push(beam([p[0], S.y - 0.25, p[2]], [p[0], S.y + S.rail, p[2]], 0.09, 0.09, unit([p[0], 0, p[2]]))); }
  rails.push(...hoop(R, S.y + S.rail + 0.03, 0.15, 0.06), ...hoop(R, S.y + 0.55, 0.045, 0.1), ...hoop(R, S.y + 0.12, 0.04, 0.17)); return { joists, struts, posts, rails };
})();

// ------------------------------------------------------------------ tail: turns the cap
export const TAIL = (() => {
  const L = D.tail, m = (p) => [-p[0], p[1], p[2]], f = L.foot, up = add(f, unit(sub(L.root, f)), 0.55), sw = L.w;
  return { pole: [beam(L.root, f, sw, sw * 1.15, [0, 0, 1], { end: 0.8 })], braces: [beam(m(L.long), L.long, 0.28, 0.3), beam(m(L.short), L.short, 0.24, 0.26), ...[1, -1].flatMap((s) => [beam([s * (L.long[0] - 0.15), L.long[1], L.long[2]], [s * 0.1, up[1], up[2]], 0.17, 0.19, [0, 1, 0], { end: 0.75 }), beam([s * (L.short[0] - 0.12), L.short[1], L.short[2]], [s * 0.1, up[1] + 1.35, up[2] + 0.62], 0.15, 0.17, [0, 1, 0], { end: 0.75 })])] };
})();

// ------------------------------------------------------------------ one sail. Its own frame: y out along the stock, x away from the way it moves, z to the wind
let WEATHER = null; export const setWeather = (f) => { WEATHER = f; };
/** Point of a sail: r along the stock, t across it (positive = ahead, the way the sail moves), n in front of the lattice. */
export const sailPoint = (r, t, n = 0) => { const b = WEATHER(r), c = cos(b), s = sin(b); return [-(t * c - n * s), r, t * s + n * c]; };
/** From the frame of sail i (0…3) into the frame of the mill when the shaft has turned by a. Two stocks, one behind the other. */
export const sailFrame = (i, a = 0) => { const f = D.sail.rest * RAD + i * PI / 2 + a, rad = add(mul(UPP, cos(f)), [1, 0, 0], -sin(f)), x = add(mul(UPP, sin(f)), [1, 0, 0], cos(f)), o = onShaft(i % 2 ? -D.sail.gap / 2 : D.sail.gap / 2); return (p) => add(add(add(o, x, p[0]), rad, p[1]), AXIS, p[2]); };
export const bars = Array.from({ length: D.sail.bars }, (_, i) => lerp(D.sail.from, D.sail.to, i / (D.sail.bars - 1)));
