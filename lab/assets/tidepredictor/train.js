// The wheelwork: every shaft with its axis and its rate, every wheel with its teeth, and the angle each wheel has to be put on at so that teeth meet gaps. No three.js in here.
import { D, UNITS, TRAIN, FULL, DRUM, corner, TAU } from './size.js';
const { atan2, PI } = Math, Z = D.line, R = D.bevel.r;

// ---- shafts. dir: the axis; at: a point on it; rate: turns for one turn of the long shaft (half a day), + is right-handed about dir
export const SHAFTS = {}, WHEELS = [], MESH = [];
const shaft = (id, dir, at, rate, from, to) => { SHAFTS[id] = { id, dir, at, rate, from, to }; return id; };
/** kind spur or bevel; c: its middle; n teeth; m module; for a bevel, tip: which way along the shaft its small end points. */
const wheel = (on, n, m, along, o = {}) => { const s = SHAFTS[on], c = s.at.slice(); c['xyz'.indexOf(s.dir)] = along; const w = { on, n, m, c, dir: s.dir, r: n * m / 2, kind: 'spur', tooth: 0, ...o }; WHEELS.push(w); return w; };
const mesh = (a, b, u, v = u.map((k) => -k)) => MESH.push({ a, b, u, v });                         // u: direction from the axis of a to the place where they touch, v: the same from the axis of b
const spur = (a, b) => { const d = b.c.map((v, i) => v - a.c[i]), l = Math.hypot(...d); mesh(a, b, d.map((v) => v / l)); };

shaft('main', 'x', [0, D.mid, Z], 1, D.post - 12, UNITS[9].x + 44);
shaft('post', 'y', [D.post, 0, Z], 1, 240, D.mid - 8);
shaft('low', 'x', [0, D.drum.gear, Z], -1, D.post - 12, DRUM.x + 60);
shaft('cross', 'x', [0, D.hand.y, Z], -1, D.post - 12, D.hand.x - 9);
shaft('hand', 'z', [D.hand.x, D.hand.y, 0], -1, Z + 9, D.hand.z + 14);
shaft('drum', 'y', [DRUM.x, 0, DRUM.z], -1 / D.drum.wheel, 240, 700);

/** A pair of mitre wheels where two shafts cross at point o. da, db: from the crossing, the side on which each wheel sits along its own shaft (+1 or -1). */
const AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, mm = 2 * R / D.bevel.n;
function mitre(a, b, o, da, db) {
  const A = SHAFTS[a], B = SHAFTS[b], ia = 'xyz'.indexOf(A.dir), ib = 'xyz'.indexOf(B.dir), wa = wheel(a, D.bevel.n, mm, o[ia] + da * R, { kind: 'bevel', tip: -da }), wb = wheel(b, D.bevel.n, mm, o[ib] + db * R, { kind: 'bevel', tip: -db });
  mesh(wa, wb, AX[B.dir].map((k) => k * db), AX[A.dir].map((k) => k * da));
}
mitre('main', 'post', [D.post, D.mid, Z], 1, -1); mitre('post', 'low', [D.post, D.drum.gear, Z], 1, 1); mitre('post', 'cross', [D.post, D.hand.y, Z], 1, 1); mitre('cross', 'hand', [D.hand.x, D.hand.y, Z], -1, 1);

// ---- ten trains between the long shaft and the cranks. M4 has its first wheel in the second layer, because that wheel is too big to stand beside its neighbours
export const TRAINS = UNITS.map((u) => {
  const [a, b, c, d, p] = TRAIN[u.id], q = FULL - p, swap = u.id === 'M4', [L1, L2] = swap ? [D.layer[1], D.layer[0]] : [D.layer[0], D.layer[1]], side = u.id === 'M4' ? -1 : u.s;
  const A = [u.x, D.mid], C = [u.x, u.y], S = corner(A, C, p, q, side), m1 = 2 * p / (a + b), m2 = 2 * q / (c + d), rate = a * c / (b * d);
  shaft(`arbor${u.i}`, 'z', [u.x, D.mid, 0], -1, Z + 9, -1); shaft(`stud${u.i}`, 'z', [...S, 0], a / b, D.back.z, -11); shaft(`axle${u.i}`, 'z', [...C, 0], -rate, D.back.z - 6, 12);
  mitre('main', `arbor${u.i}`, [u.x, D.mid, Z], 1, 1);
  const wa = wheel(`arbor${u.i}`, a, m1, L1), wb = wheel(`stud${u.i}`, b, m1, L1), wc = wheel(`stud${u.i}`, c, m2, L2), wd = wheel(`axle${u.i}`, d, m2, L2); spur(wa, wb); spur(wc, wd); return { ...u, stud: S, rate, m: [m1, m2] };
});

// ---- the two dials: a hand that goes round in 24 hours, and from it one that goes round in 365 days (73/20 x 70/14 x 70/14 x 60/15 = 365)
const X = D.dial.x, H = [X, D.dial.hour], Y = [X, D.dial.year], [LA, LB, LC] = D.layer, m = 1.25;
shaft('clock', 'z', [X, D.drum.gear, 0], -1, Z + 9, -11); mitre('low', 'clock', [X, D.drum.gear, Z], -1, 1);
const s0 = corner([X, D.drum.gear], H, 63, 75, 1), s1 = corner(H, [X + 24, 549.7], 58.125, 99.0, 1), s3 = corner(Y, H, 46.875, 151.6, -1), s2 = corner(s1, s3, 52.5, 52.5, -1);
shaft('d0', 'z', [...s0, 0], 36 / 48, LB - 8, -11); shaft('hour', 'z', [...H, 0], -0.5, LB - 8, 9);
spur(wheel('clock', 36, 1.5, LA), wheel('d0', 48, 1.5, LA)); spur(wheel('d0', 40, 1.5, LB), wheel('hour', 60, 1.5, LB));
const r1 = 0.5 * 20 / 73, r2 = r1 * 14 / 70, r3 = r2 * 14 / 70; shaft('d1', 'z', [...s1, 0], r1, LB - 8, -11); shaft('d2', 'z', [...s2, 0], -r2, LC - 8, -11); shaft('d3', 'z', [...s3, 0], r3, LC - 8, -11); shaft('year', 'z', [...Y, 0], -r3 * 15 / 60, LA - 8, 9);
spur(wheel('hour', 20, m, LA), wheel('d1', 73, m, LA)); spur(wheel('d1', 14, m, LB), wheel('d2', 70, m, LB)); spur(wheel('d2', 14, m, LC), wheel('d3', 70, m, LC)); spur(wheel('d3', 15, m, LA), wheel('year', 60, m, LA));
export const STUDS = { s0, s1, s2, s3 };

// ---- putting the wheels on: around each axis angles run right-handed from the first of these two directions
export const FRAME = { x: [[0, 1, 0], [0, 0, 1]], y: [[0, 0, 1], [1, 0, 0]], z: [[1, 0, 0], [0, 1, 0]] };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], ang = (w, u) => atan2(dot(u, FRAME[w.dir][1]), dot(u, FRAME[w.dir][0]));
/** Phase of a wheel's teeth at a direction, in teeth: 0 in the middle of a tooth, 0.5 in the middle of a gap. turn: angle of its shaft. */
export const phase = (w, u, turn = 0) => { const x = (ang(w, u) - w.tooth - turn) * w.n / TAU; return x - Math.floor(x); };
for (const { a, b, u, v } of MESH) { const same = SHAFTS[a.on].rate * SHAFTS[b.on].rate > 0 ? -1 : 1, want = 0.5 - phase(a, u) * same; b.tooth = 0; b.tooth = -(want - phase(b, v)) * TAU / b.n; if (same < 0) { b.tooth = 0; b.tooth = -(phase(a, u) + 0.5 - phase(b, v)) * TAU / b.n; } }
/** Angle of a shaft after t hours of tide. */
export const turn = (id, t) => SHAFTS[id].rate * t / 12 * TAU;
export const AXLE = UNITS.map((u) => SHAFTS[`axle${u.i}`].rate / 12 * TAU);                        // radians an hour of each crank, from the tooth numbers (negative: clockwise from the front)
