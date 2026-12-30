// The three castings of the pump end (volute casing, frame adapter, bearing frame) as distance fields.
// Coordinates: origin on the shaft where the discharge centre line crosses it, x to the motor, y up, z to the front.
// The angle th runs from +z over the top to -z: with the shaft turning clockwise seen from the motor, that is the sense of rotation, so the volute grows with th.
import * as K from '../../kit/index.js';
import { castFast } from './mesher.js';
import { D, volA, volR } from './sheet.js';
const { sdf, TAU, clamp } = K;

const cylX = (r, x0, x1, y = 0, z = 0) => (p) => Math.max(Math.hypot(p[1] - y, p[2] - z) - r, x0 - p[0], p[0] - x1);
const cylY = (r, y0, y1, x = 0, z = 0) => (p) => Math.max(Math.hypot(p[0] - x, p[2] - z) - r, y0 - p[1], p[1] - y1);
const cylZ = (r, z0, z1, x = 0, y = 0) => (p) => Math.max(Math.hypot(p[0] - x, p[1] - y) - r, z0 - p[2], p[2] - z1);
/** Disc with rounded rims, axis x. */
const pillX = (r, x0, x1, k) => (p) => { const a = Math.hypot(p[1], p[2]) - r + k, b = Math.abs(p[0] - (x0 + x1) / 2) - (x1 - x0) / 2 + k; return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - k; };
const box = (x, y, z, k = 0) => sdf.box([(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2], [(x[1] - x[0]) / 2, (y[1] - y[0]) / 2, (z[1] - z[0]) / 2], k);
const lineAt = (rows, x) => { let i = 0; while (i < rows.length - 2 && x > rows[i + 1][0]) i++; const [a, b] = [rows[i], rows[i + 1]]; return a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0])); };

// ---------------------------------------------------------------- casing
const I = D.imp, V = D.vol, C = D.casing, TH = V.th * K.RAD;
/** Front edge of the vanes and the casing wall they run along (x at radius r). The open impeller seals against this wall with 0.38 mm of clearance. */
export const vaneFront = (r) => I.tip[0] - (I.r - r) * I.slope, wallAt = (r) => vaneFront(r) - I.gap * Math.hypot(1, I.slope);
/** 0 at the start of the volute, 1 after one turn. */
export const turnOf = (y, z) => { const a = (Math.atan2(y, z) - TH) / TAU; return a - Math.floor(a); };
const spiral = (p) => { const f = turnOf(p[1], p[2]); return Math.hypot(p[0] + 1, Math.hypot(p[1], p[2]) - volR(f)) - volA(f); };
/** Nozzle passage: spheres of growing size strung along the centre line; it leaves the volute as a tangent and turns up to the discharge flange. */
function nozzle(p) { const N = V.nozzle; let m = 1e9; for (let i = 0; i < N.length - 1; i++) { const [ay, az, ar] = N[i], [by, bz, br] = N[i + 1], dy = by - ay, dz = bz - az, t = clamp(((p[1] - ay) * dy + (p[2] - az) * dz) / (dy * dy + dz * dz)), d = Math.hypot(p[0] + 1 - (i > 6 ? (p[1] - 146) / 22 : 0), p[1] - ay - dy * t, p[2] - az - dz * t) - ar - (br - ar) * t; if (d < m) m = d; } return m; }
const passage = (p) => Math.min(spiral(p), nozzle(p));
/** Smooth union of two distances over k (written out: these fields are asked half a million times). */
const melt = (a, b, k) => { const h = 0.5 + 0.5 * (b - a) / k; return h <= 0 ? b : h >= 1 ? a : b + (a - b) * h - k * h * (1 - h); };
export function casingField() {
  const k = 1 / Math.hypot(1, I.slope), back = C.ring[1], Y0 = -D.b73.D, far = 60;
  const drain = cylZ(C.drain[1], 0, C.drain[3] + 9, -1, C.drain[0]), drainBoss = cylZ(C.drain[2], 30, C.drain[3], -1, C.drain[0]), tapBoss = sdf.capsule([-1, 124, 60], [-1, 131, 84], 13), tap = sdf.capsule([-1, 124, 56], [-1, 135, 99], 4.2);
  const pad = box([C.foot[0], C.foot[1]], [Y0, Y0 + 13], [-C.foot[2], C.foot[2]], 2), web1 = box([-44, 6], [Y0 + 4, -84], [-9, 9], 4), web2 = box([-30, -14], [Y0 + 4, -84], [-58, 58], 5), ring = pillX(C.ring[2], C.ring[0], C.ring[1], 1.2);
  const wet = (p, r) => { const a = r > 80 ? spiral(p) : far, b = p[1] > -30 && p[2] > -60 ? nozzle(p) : far; return Math.min(a, b); };
  const core = (p) => { const r = Math.hypot(p[1], p[2]), w = wallAt(r), chamber = Math.max(r - V.base, (w - p[0]) * k, p[0] - back - 9), eye = Math.max(r - C.bore, p[0] - 4); return melt(melt(chamber, wet(p, r), 2), eye, 3); };
  const outer = (p) => {
    const r = Math.hypot(p[1], p[2]), x = p[0], y = p[1], shell = Math.max(r - 117, (wallAt(Math.max(r, 30)) - 9.5 - x) * k, x - 27), neck = Math.max(r - C.neck - 3 * K.smooth(-70, -40, x), x + 8, C.x0 - x); // front wall and drum behind the volute; suction nozzle
    let d = melt(melt(shell, neck, 14), wet(p, r) - V.wall, 9), e = ring(p);
    if (y < -60) { e = Math.min(e, melt(melt(pad(p), web1(p), 8), web2(p), 8), drainBoss(p)); } if (y > 80) e = Math.min(e, tapBoss(p));
    d = melt(d, e, 8); const f = Math.min(Math.max(r - D.F3.od / 2, C.x0 - x, x - C.x0 - D.F3.t), Math.max(Math.hypot(x, p[2]) - D.F15.od / 2, D.b73.X - D.F15.t - y, y - D.b73.X)); return melt(d, f, 8);
  };
  const solid = (p) => {
    const [x, y, z] = p; let m = Math.max(outer(p), -core(p), Y0 + 0.2 - y, y - D.b73.X, C.x0 - x, x - back);
    if (y < -90) { m = Math.max(m, -drain(p)); if (z > 60 && Math.hypot(x + 1, y - C.drain[0]) < 20) m = Math.max(m, z - C.drain[3]); }
    if (y > 100 && z > 50) { m = Math.max(m, -tap(p)); if (z > 72 && Math.hypot(x + 1, (y - 131) * 0.96 - (z - 88) * 0.28) < 19) m = Math.max(m, (y - 131) * 0.28 + (z - 88) * 0.96); } return m; // spot-faced end of the flush tapping
  };
  return { outer, core, solid };
}

// ---------------------------------------------------------------- frame adapter: ring, cone with two hand windows, flange to the bearing frame
export function adapterField() {
  const A = D.adapter, [w0, w1] = A.win, half = 50 * K.RAD, W = A.wall / 2;
  const recess = cylX(112.2, A.ring[0] - 9, 41), register = cylX(41, 100, A.hub[1] + 9);
  return (p) => {
    const r = Math.hypot(p[1], p[2]), x = p[0], R = lineAt(A.cone, x), u = (r - R + W) * 0.8;
    const cone = Math.max(Math.abs(u) - W * 0.8, 42 - x, x - A.hub[1] + 3), ring = Math.max(r - A.ring[2], 92 - r, A.ring[0] - x, x - A.ring[1]), hub = Math.max(r - A.hub[2], 41 - r, A.hub[0] - x, x - A.hub[1]);
    const rib = Math.max(Math.abs(p[2]) - 5, Math.abs(u - 2) - 6, 46 - x, x - 118); // stiffener on the top and bottom arm
    const a = Math.asin(clamp(Math.abs(p[1]) / Math.max(r, 1))), k = 12, U = Math.abs(x - (w0 + w1) / 2) - (w1 - w0) / 2 + k, V2 = (a - half) * r + k, window = Math.hypot(Math.max(U, 0), Math.max(V2, 0)) + Math.min(Math.max(U, V2), 0) - k; // hand window on each side
    const solid = -melt(-melt(melt(melt(cone, ring, 9), hub, 10), rib, 8), window, 5);
    return Math.max(solid, -recess(p), -register(p), A.ring[0] - x, x - A.hub[1], r - A.ring[2]);
  };
}

// ---------------------------------------------------------------- bearing frame: barrel over an oil sump
export function frameField() {
  const F = D.frame, [x0, x1] = F.x, [s0, s1, sy, sz] = F.sump, O = F.oiler, R = D.bearing.rad;
  const barrel = (p) => { const R = F.r + 8 * K.smooth(248, 268, p[0]), a = Math.hypot(p[1], p[2]) - R + 2, b = Math.abs(p[0] - (x0 + x1) / 2) - (x1 - x0) / 2 + 2; return (Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - 2) * 0.93; }, sump = (p) => { const w = sz - 7 * K.smooth(-20, sy, p[1]), a = Math.abs(p[0] - (s0 + s1) / 2) - (s1 - s0) / 2 + 13, b = Math.abs(p[1] - sy / 2) + sy / 2 + 13, c = Math.abs(p[2]) - w + 13; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - 13; }; // the sides lean in towards the bottom
  const out = sdf.blend(8, sdf.blend(14, barrel, sump), pillX(F.flange[2] + 2, F.flange[0], F.flange[1], 1.5), cylY(15, 40, 58, F.breather), cylZ(13, 30, 61, O[0], -44), cylZ(20, 30, 60, F.sight, D.oil), cylZ(12, 30, 60, 160, sy + 15), box([132, 176], [sy - 6, sy + 12], [-34, 34], 4));
  const hollow = sdf.union(cylX(24.1, x0 - 9, 140), cylX(30, 134, 150), cylX(R.D / 2 + 0.05, R.x - R.B / 2 - 0.05, 170), cylX(40, 163, 240), cylX(42.05, 236, x1 + 9), box([167, 234], [sy + 8, 2], [-sz + 9, sz - 9], 9), cylY(7, 30, 70, F.breather), cylZ(6, 20, 70, O[0], -44), cylZ(12.2, 20, 70, F.sight, D.oil), cylZ(5, 20, 70, 160, sy + 15));
  return (p) => Math.max(out(p), -hollow(p), x0 - p[0], p[0] - x1, -86 - p[1]);
}
/** Meshed castings; fine < 1 for close-ups, > 1 for quick looks. */
export const casting = {
  casing: (fine = 1) => castFast(casingField().solid, [[C.x0 - 3, C.ring[1] + 4], [-D.b73.D - 3, D.b73.X + 4], [-140, 140]], 4.35 * fine),
  adapter: (fine = 1) => castFast(adapterField(), [[D.adapter.ring[0] - 3, D.adapter.hub[1] + 4], [-137, 137], [-137, 137]], 4.9 * fine),
  frame: (fine = 1) => castFast(frameField(), [[D.frame.x[0] - 3, D.frame.x[1] + 4], [-90, 82], [-81, 81]], 4.75 * fine),
};

/** Raised arrow on the front of the volute, cast on so that nobody has to look for the sense of rotation: it follows the casing's own surface from th = a to th = b (degrees). */
export function rotationArrow(a = -40, b = 12, x0 = -3) {
  const { outer } = casingField(), N = 26, reach = (th, x) => { let lo = 105, hi = 160; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (outer([x, m * Math.sin(th), m * Math.cos(th)]) < 0) lo = m; else hi = m; } return lo; };
  const half = (t) => (t < 0.62 ? 4.6 : 11.5 * (1 - (t - 0.62) / 0.38) + 0.15), rows = (h) => K.range(N + 2, (i) => { const j = i <= 16 ? i / 16 * 0.62 : 0.62 + (i - 17) / (N - 16) * 0.38, w = i === 16 ? 4.6 : i === 17 ? 11.5 : half(j), th = (a + (b - a) * j) * K.RAD; return K.range(5, (k) => { const x = x0 + w * (k / 2 - 1), r = reach(th, x) + h; return [x, r * Math.sin(th), r * Math.cos(th)]; }); });
  const top = rows(1.6), low = rows(-1), rim = (R) => [...R.map((q) => q[0]), ...R[R.length - 1].slice(1), ...R.slice(0, -1).reverse().map((q) => q[4]), ...R[0].slice(1, 4).reverse()]; return K.orient(K.merge(K.grid(top), K.grid(low, { flip: true }), K.soften(K.grid([rim(low), rim(top)], { closeV: true }), 30)));
}
