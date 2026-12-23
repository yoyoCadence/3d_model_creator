// 登月艇 — three-view sheet. The cabin is an irregular polyhedron, so the source is a vertex list: the three views below are
// projections of the same points, and model.js skins exactly the same faces. Heights are measured from the soil (footpads at 0).
import { defineSheet } from '../../kit/sheet.js';

const TAU = Math.PI * 2, V3 = (a, b, f) => a.map((v, i) => f(v, b[i]));
const add = (a, b) => V3(a, b, (x, y) => x + y), sub = (a, b) => V3(a, b, (x, y) => x - y), mul = (a, k) => a.map((v) => v * k), lerp3 = (a, b, t) => V3(a, b, (x, y) => x + (y - x) * t);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1));

export const D = {
  ground: 0.2, disc: 5.1,                                                     // the soil's level above the stand's underside, stand radius
  // descent stage: an octagon with short flats at the legs (0.73 half width) and long diagonal bays between them
  descent: { half: 2.1, flat: 0.73, y0: 1.55, y1: 3.2 },
  bell: [[0.2, 1.5], [0.23, 1.36], [0.36, 1.12], [0.52, 0.86], [0.64, 0.6], [0.71, 0.4]],   // descent engine [radius, y]
  // one leg, in its own plane: [distance from the axis, y]
  leg: { top: [2.95, 3.0], foot: [4.23, 0.25], knee: 0.5, lat: 0.62, hi: 3.06, lo: 1.72, padR: 0.47, padH: 0.17, rOut: 0.072, rIn: 0.052, probe: 1.5 },
  ladder: { half: 0.2, off: 0.17, rungs: 9, from: 0.03, to: 0.73 },
  porch: { y: 3.34, z0: 1.66, z1: 3.0, half: 0.4 },
  // ascent stage, part 1: the crew cabin as a vertex list (right half; "-a1" is a1 mirrored). The window facet a2-b-c-d is a true plane.
  cabin: {
    p: { a1: [0.54, 3.42, 1.58], a2: [0.40, 4.32, 1.58], b: [0.28, 5.30, 1.80], c: [1.16, 5.16, 1.10], d: [1.06, 4.36, 1.071], e: [1.02, 3.50, 1.00], c2: [1.23, 5.16, 0.35], d2: [1.23, 4.36, 0.35], e2: [1.08, 3.48, 0.35], t1: [0.36, 5.80, 1.16], t2: [0.93, 5.60, 0.84], t3: [0.42, 5.88, 0.35], t4: [0.95, 5.66, 0.35] },
    // face, tone of the +x side, tone of the -x side (mirror: true), cuts = extra panel lines along the first / second edge
    f: [
      { v: '-a1 a1 a2 -a2', key: 'hatch', tone: 'silver' }, { v: '-a2 a2 b -b', key: 'nose', tone: 'black', cut: [[], [0.45]] },
      { v: 'a2 d c b', key: 'window', tone: ['grey', 'grey'], mirror: true }, { v: 'a1 e d a2', key: 'cheek', tone: ['black', 'grey'], mirror: true, cut: [[], [0.5]] },
      { v: 'e e2 d2 d', key: 'flankLow', tone: ['grey', 'black'], mirror: true }, { v: 'd d2 c2 c', key: 'flank', tone: ['silver', 'silver'], mirror: true, cut: [[0.55], []] },
      { v: '-b b t1 -t1', key: 'brow', tone: 'grey' }, { v: 'b c t2 t1', key: 'browSide', tone: ['silver', 'black'], mirror: true }, { v: 'c c2 t4 t2', key: 'shoulder', tone: ['black', 'grey'], mirror: true },
      { v: 't1 t2 t4 t3', key: 'roofSide', tone: ['grey', 'silver'], mirror: true }, { v: '-t1 t1 t3 -t3', key: 'roof', tone: 'black' }, { v: 'e -e -e2 e2', key: 'floor', tone: 'amber', cut: [[0.5], []] }, { v: 'a1 -a1 -e e', key: 'chin', tone: 'black' },
    ],
  },
  window: { tri: [[0.13, 0.16], [0.17, 0.86], [0.83, 0.80]], depth: 0.075 },  // [along a2>d, along a2>b] of the window facet: low corner, upper inner, upper outer
  hatch: { w: 0.78, h: 0.76, y: 3.86 },
  // parts 2-5: cross-sections [x, y] at a list of z. They differ left and right on purpose: the light fuel tank hangs further out.
  mid: { z: [0.35, -1.1], s: [[1.08, 3.42], [1.17, 4.4], [1.15, 5.2], [0.94, 5.66], [0.48, 5.94], [-0.48, 5.94], [-0.94, 5.66], [-1.15, 5.2], [-1.17, 4.4], [-1.08, 3.42]], tones: ['grey', 'grey', 'black', 'silver', 'grey', 'black', 'silver', 'grey', 'grey', 'amber'], front: 'black', back: 'black', cut: [[], [0.5]] },
  fuel: { z: [0.80, 0.34, -0.72, -1.04], grow: [0.66, 1, 1, 0.74], pivot: [1.1, 4.3], s: [[1.06, 3.42], [1.60, 3.48], [2.05, 4.0], [2.05, 4.74], [1.64, 5.2], [1.08, 5.36]],
    tones: [['black', 'black', 'grey', 'grey', 'silver', 'black'], ['amber', 'black', 'silver', 'silver', 'grey', 'black'], ['black', 'black', 'silver', 'grey', 'grey', 'black']], front: 'silver', back: 'grey', cut: [[], [0.5]] },
  oxid: { z: [0.62, 0.22, -0.66, -0.92], grow: [0.52, 1, 1, 0.8], pivot: [-1.1, 4.45], s: [[-1.06, 3.42], [-1.40, 3.5], [-1.70, 3.96], [-1.70, 4.62], [-1.46, 5.02], [-1.08, 5.2]],
    tones: [['black', 'grey', 'silver', 'silver', 'black', 'black'], ['amber', 'black', 'grey', 'black', 'silver', 'grey'], ['black', 'black', 'grey', 'grey', 'grey', 'black']], front: 'grey', back: 'black', cut: [[], [0.6]] },
  aft: { z: [-1.36, -1.86, -1.96], grow: [1, 1, 0.92], pivot: [0, 4.45], s: [[1.20, 3.56], [1.32, 3.8], [1.32, 4.98], [1.06, 5.36], [-0.86, 5.36], [-1.32, 4.86], [-1.32, 3.8], [-1.20, 3.56]],
    tones: [['black', 'silver', 'grey', 'silver', 'grey', 'silver', 'black', 'amber'], ['silver', 'silver', 'silver', 'silver', 'silver', 'silver', 'silver', 'silver']], front: 'black', back: 'grey', cut: [[], []] },
  tunnel: { z: -0.32, r: 0.43, y0: 5.9, y1: 6.26 },
  quad: { x: 1.62, y: 4.72, z: 1.5, body: 0.1, bell: [0.03, 0.078, 0.24] },   // thruster clusters at (+-x, +-z); bell: throat radius, exit radius, length
  deflector: [[2.0, 4.02], [2.04, 3.82], [2.14, 3.64], [2.31, 3.51], [2.52, 3.44]],  // along the diagonal [distance, y]
  radar: { p: [0.02, 6.14, 1.02], r: 0.33, foot: [0.02, 5.8, 0.86] },
  sband: { p: [-1.62, 6.22, 0.42], r: 0.36, dir: [-0.42, 0.5, 0.76], foot: [-1.0, 5.52, 0.1] },
  whip: { p: [-0.62, 5.8, -0.72], top: 7.0 }, vhf: [[1.5, 5.3, 0.16], [-1.02, 5.4, -1.62]],
  // foil layout on the eight faces of the descent stage: [u0, v0, u1, v1, tone], u left to right seen from outside, v bottom to top
  faces: ['F', 'FL', 'L', 'BL', 'B', 'BR', 'R', 'FR'],
  foil: {
    F: [[0, 0, 1, 0.3, 'amber'], [0, 0.3, 0.5, 0.74, 'black'], [0.5, 0.3, 1, 0.74, 'copper'], [0, 0.74, 1, 1, 'black']],
    FL: [[0, 0, 1, 0.2, 'gold'], [0, 0.2, 0.16, 0.84, 'amber'], [0.84, 0.2, 1, 0.84, 'amber'], [0, 0.84, 0.55, 1, 'black'], [0.55, 0.84, 1, 1, 'silver']],
    L: [[0, 0, 0.55, 0.42, 'gold'], [0.55, 0, 1, 0.42, 'amber'], [0, 0.42, 1, 0.76, 'gold'], [0, 0.76, 1, 1, 'black']],
    BL: [[0, 0, 0.6, 0.5, 'amber'], [0.6, 0, 1, 0.5, 'gold'], [0, 0.5, 0.36, 0.86, 'gold'], [0.36, 0.5, 1, 0.86, 'amber'], [0, 0.86, 1, 1, 'silver']],
    B: [[0, 0, 1, 0.34, 'amber'], [0, 0.34, 0.44, 0.76, 'copper'], [0.44, 0.34, 1, 0.76, 'black'], [0, 0.76, 1, 1, 'black']],
    BR: [[0, 0, 0.42, 0.62, 'gold'], [0.42, 0, 1, 0.3, 'amber'], [0.42, 0.3, 1, 0.62, 'gold'], [0, 0.62, 1, 0.86, 'amber'], [0, 0.86, 1, 1, 'black']],
    R: [[0, 0, 1, 0.38, 'amber'], [0, 0.38, 0.45, 0.76, 'gold'], [0.45, 0.38, 1, 0.76, 'copper'], [0, 0.76, 1, 1, 'black']],
    FR: [[0, 0, 0.5, 0.46, 'amber'], [0.5, 0, 1, 0.46, 'gold'], [0, 0.46, 0.68, 0.84, 'gold'], [0.68, 0.46, 1, 0.84, 'copper'], [0, 0.84, 0.4, 1, 'silver'], [0.4, 0.84, 1, 1, 'black']],
  },
  bay: { u: [0.16, 0.84], v: [0.2, 0.84], depth: 0.55, tray: 0.78, drop: 24 },   // equipment bay in face FL; the tray hangs 24 degrees below level
  craters: [[-2.5, -2.9, 0.8, 0.11], [3.55, 2.75, 0.62, 0.1], [2.7, -3.5, 0.46, 0.08], [-4.1, 1.55, 0.42, 0.075], [-1.7, 3.95, 0.36, 0.09], [1.55, 4.35, 0.24, 0.06], [4.35, -1.4, 0.3, 0.07], [-3.45, -1.2, 0.22, 0.05], [-0.95, -4.4, 0.28, 0.06]],  // [x, z, radius, depth]
  rocks: [[2.35, 3.75, 0.2], [2.72, 3.95, 0.1], [-3.75, -2.6, 0.26], [-3.4, -2.95, 0.12], [3.5, -2.35, 0.17], [-4.45, 0.75, 0.13], [4.5, 1.05, 0.12], [1.65, -2.95, 0.14], [1.2, -4.4, 0.16], [-2.3, 4.1, 0.09], [4.05, -2.5, 0.08], [0.95, 3.35, 0.06]],
  probeTurn: [null, 112, 126, -118],                                            // which way the folded sensing probes lie (the front leg has none)
  station: { p: [-2.95, 0, 2.75], yaw: -28 },                                 // small seismometer the crew has set out
};

// ---------------------------------------------------------------- points derived from D (shared with model.js)
export const vert = (n) => { const s = n[0] === '-', p = D.cabin.p[s ? n.slice(1) : n]; return s ? [-p[0], p[1], p[2]] : p; };
const normal = (P) => { let n = [0, 0, 0]; P.forEach((p, i) => { n = add(n, cross(p, P[(i + 1) % P.length])); }); return unit(n); };
export { normal as faceNormal };
const outward = (P, c) => (dot(normal(P), sub(mul(P.reduce(add), 1 / P.length), c)) < 0 ? P.slice().reverse() : P);
/** Every face of a body as { key, pts (counter-clockwise from outside), tone, cut }. */
export function faces(name) {
  const B = D[name];
  if (name === 'cabin') return B.f.flatMap((f) => { const t = [f.tone].flat(), make = (v, tone, side) => ({ key: f.key + side, pts: outward(v.split(' ').map(vert), [0, 4.5, 0.6]), tone, cut: f.cut ?? [[], []] }); return f.mirror ? [make(f.v, t[0], 'L'), make(f.v.split(' ').map((n) => (n[0] === '-' ? n.slice(1) : `-${n}`)).join(' '), t[1], 'R')] : [make(f.v, t[0], '')]; });
  const ring = (i) => B.s.map(([x, y]) => { const k = B.grow?.[i] ?? 1, [px, py] = B.pivot ?? [0, 0]; return [px + (x - px) * k, py + (y - py) * k, B.z[i]]; }), out = [], c = [B.s.reduce((s, p) => s + p[0], 0) / B.s.length, 4.4, (B.z[0] + B.z[B.z.length - 1]) / 2];
  for (let i = 0; i < B.z.length - 1; i++) { const a = ring(i), b = ring(i + 1), T = Array.isArray(B.tones[0]) ? B.tones[i] : B.tones; B.s.forEach((_, j) => { const k = (j + 1) % B.s.length; if (B.pivot && B.pivot[0] !== 0 && j === B.s.length - 1) return; out.push({ key: `${name}${i}${j}`, pts: outward([a[j], b[j], b[k], a[k]], c), tone: T[j], cut: i === (B.z.length > 2 ? 1 : 0) ? B.cut : [[], []] }); }); }
  for (const [i, k] of [[0, 'front'], [B.z.length - 1, 'back']]) if (B[k]) out.push({ key: name + k, pts: outward(ring(i), c), tone: B[k], cut: [[], []], cap: true });
  return out;
}
/** One face of the descent stage: corners bottom-left, bottom-right, top-right, top-left seen from outside. */
export function bayFace(i) {
  const { half: h, flat: f, y0, y1 } = D.descent, at = (k) => { const a = ((k % 8) + 8) % 8; return [[-f, h], [f, h], [h, f], [h, -f], [f, -h], [-f, -h], [-h, -f], [-h, f]][a]; }, [a, b] = [at(i), at(i + 1)];
  return [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]];
}
export const onFace = (P, u, v) => lerp3(lerp3(P[0], P[1], u), lerp3(P[3], P[2], u), v);
/** Points of leg k (0 front, 1 the object's left, 2 back, 3 right). */
export function leg(k) {
  const L = D.leg, a = k * Math.PI / 2, dir = [Math.sin(a), 0, Math.cos(a)], side = [Math.cos(a), 0, -Math.sin(a)], at = (r, y, l = 0) => [dir[0] * r + side[0] * l, y, dir[2] * r + side[2] * l], h = D.descent.half;
  const top = at(...L.top), foot = at(...L.foot);
  return { dir, side, top, foot, knee: lerp3(top, foot, L.knee), hi: [-1, 1].map((s) => at(h, L.hi, s * L.lat)), lo: [-1, 1].map((s) => at(h, L.lo, s * L.lat)), axis: unit(sub(foot, top)), out: unit(sub(at(1, 0), mul(unit(sub(foot, top)), dot(at(1, 0), unit(sub(foot, top)))))) };
}
export const vec = { add, sub, mul, lerp: lerp3, cross, dot, unit };

// ---------------------------------------------------------------- the drawing
const PAL = { gold: '#dba33a', amber: '#b9722a', copper: '#8f4a22', black: '#2b2c30', silver: '#c3c8cd', grey: '#878d94', dark: '#1b1c1f', soil: '#8b8a86', soilD: '#6a6966', glass: '#26384a', white: '#e9e7df', blue: '#2f4a86' };
const LIGHT = unit([0.45, 0.75, 0.6]);
const shade = (hex, k) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), t = k > 0 ? 255 : 12; return '#' + c.map((v) => Math.round(v + (t - v) * Math.abs(k)).toString(16).padStart(2, '0')).join(''); };
const rand = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const VIEW = { front: { to: ([x, y, z]) => [x, y + D.ground], eye: [0, 0, 1] }, side: { to: ([x, y, z]) => [z, y + D.ground], eye: [-1, 0, 0] }, top: { to: ([x, y, z]) => [x, -z], eye: [0, 1, 0] } };

function draw(g, view) {
  const { to, eye } = VIEW[view], P = (l) => l.map(to), facing = (n) => dot(n, eye) > 0.02;
  const face = (pts, tone, o = {}) => { const n = normal(pts); if (!facing(n)) return false; g.shape(P(pts), { f: shade(PAL[tone] ?? tone, (dot(n, LIGHT) - 0.45) * 0.42), w: 1.1, ...o }); return true; };
  const tube = (a, b, r, tone, o = {}) => { g.line(P([a, b]), { s: '#1d2733', t: r * 2 + 0.012, ...o }); g.line(P([a, b]), { s: PAL[tone] ?? tone, t: r * 2, sil: false }); };
  const pipe = (pts, r, tone) => { g.curve(P(pts), { s: '#1d2733', t: r * 2 + 0.01 }); g.curve(P(pts), { s: PAL[tone] ?? tone, t: r * 2, sil: false }); };
  // a disc in space: centre, axis, radius
  const disc = (c, ax, r, o) => { const u = unit(cross(ax, Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(ax, u); g.shape(P(Array.from({ length: 40 }, (_, i) => add(c, add(mul(u, r * Math.cos(TAU * i / 40)), mul(v, r * Math.sin(TAU * i / 40)))))), o); };
  // creases: short bent strokes, seeded per panel, so the foil reads as foil in the drawing as well
  const creases = (q, tone, seed) => { const r = rand(seed * 7919 + 13), k = Math.max(3, Math.round(Math.hypot(...sub(q[1], q[0])) * Math.hypot(...sub(q[3], q[0])) * 12)); for (let i = 0; i < k; i++) { const u = 0.08 + r() * 0.72, v = 0.1 + r() * 0.75, l = [u + (r() - 0.3) * 0.22, v + (r() - 0.5) * 0.3], m = [l[0] + (r() - 0.3) * 0.2, l[1] + (r() - 0.5) * 0.26], cl = (x) => Math.min(0.96, Math.max(0.04, x)); g.line(P([[u, v], l, m].map(([a, b]) => onFace(q, cl(a), cl(b)))), { s: shade(PAL[tone], i % 2 ? 0.4 : -0.42), w: 0.8 }); } };
  const body = (name) => faces(name).forEach((f) => {
    if (!face(f.pts, f.tone, {})) return;
    if (f.pts.length !== 4) return; const q = f.pts, ink = { s: shade(PAL[f.tone], f.tone === 'black' ? 0.35 : -0.45), w: 0.8 };
    for (const u of f.cut[0]) g.line(P([onFace(q, u, 0), onFace(q, u, 1)]), ink); for (const v of f.cut[1]) g.line(P([onFace(q, 0, v), onFace(q, 1, v)]), ink);
    g.line(P([[0.06, 0.06], [0.94, 0.06], [0.94, 0.94], [0.06, 0.94], [0.06, 0.06]].map(([u, v]) => onFace(q, u, v))), { ...ink, w: 0.7, dash: '1.2 5' }); // rivet line
  });
  const descent = () => D.faces.forEach((k, i) => { const F = bayFace(i); if (!facing(normal(F))) return; face(F, 'dark'); D.foil[k].forEach(([u0, v0, u1, v1, tone], j) => { const q = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => onFace(F, u, v)); face(q, tone); creases(q, tone, i * 10 + j + 1); }); });
  const bayBox = () => { const F = bayFace(1), B = D.bay, n = normal(F), q = [[B.u[0], B.v[0]], [B.u[1], B.v[0]], [B.u[1], B.v[1]], [B.u[0], B.v[1]]].map(([u, v]) => onFace(F, u, v)); if (facing(n)) { face(q, 'dark', { w: 1.6 }); for (const [u0, v0, u1, v1, c] of [[0.2, 0.52, 0.42, 0.8, 'silver'], [0.46, 0.52, 0.8, 0.8, 'gold'], [0.24, 0.24, 0.5, 0.48, 'grey'], [0.56, 0.24, 0.78, 0.48, 'amber']]) face([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => onFace(F, u, v)), c, { w: 0.9 }); }
    const a = D.bay.drop * Math.PI / 180, dn = add(mul(n, Math.cos(a)), [0, -Math.sin(a), 0]), t = [q[0], q[1], add(q[1], mul(dn, B.tray)), add(q[0], mul(dn, B.tray))]; g.shape(P(t), { f: shade(PAL.silver, view === 'top' ? 0 : -0.2), w: 1.3 }); if (view === 'top') g.line(P([[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8], [0.2, 0.2]].map(([u, v]) => onFace(t, u, v))), { w: 0.9 }); g.line(P([t[2], q[2]]), { w: 0.9 }); g.line(P([t[3], q[3]]), { w: 0.9 }); };
  const oneLeg = (k) => {
    const L = leg(k), R = D.leg; for (const p of L.lo) tube(p, L.top, 0.024, 'grey'); for (const p of L.hi) tube(p, L.top, 0.04, 'gold'); for (const p of L.lo) { tube(p, L.knee, 0.03, 'silver'); tube(lerp3(p, L.knee, 0.12), lerp3(p, L.knee, 0.56), 0.042, 'amber'); }
    tube(lerp3(lerp3(L.lo[0], L.top, 0.5), lerp3(L.lo[1], L.top, 0.5), 0.5), lerp3(L.top, L.foot, 0.3), 0.018, 'grey'); // outrigger lock brace
    tube(L.knee, L.foot, R.rIn, 'silver'); tube(L.top, lerp3(L.top, L.foot, 0.62), R.rOut, 'gold'); for (const t of [0.14, 0.32, 0.5]) tube(lerp3(L.top, L.foot, t), lerp3(L.top, L.foot, t + 0.02), R.rOut + 0.012, 'black');
    const c = L.foot, H = R.padH; if (view === 'top') { g.circle(...to(c), R.padR, { f: 'amber' }); g.circle(...to(c), R.padR * 0.72, { s: '#5d3716', w: 1 }); g.circle(...to(c), 0.12, { f: 'silver' }); }
    else { const [h] = to(c), y = D.ground; g.path([['M', h - R.padR, y + H], ['C', h - R.padR * 0.9, y + 0.03, h - 0.3, y, h - 0.2, y], ['L', h + 0.2, y], ['C', h + 0.3, y, h + R.padR * 0.9, y + 0.03, h + R.padR, y + H], ['Q', h, y + H + 0.03, h - R.padR, y + H], ['Z']], { f: 'amber', w: 1.3 }); g.circle(h, y + 0.25, 0.09, { f: 'silver' }); }
    if (D.probeTurn[k] !== null) { const t = D.probeTurn[k] * Math.PI / 180, d = add(mul(L.dir, Math.cos(t)), mul(L.side, Math.sin(t))), s = add([c[0], 0.05, c[2]], mul(d, R.padR * 0.9)); g.line(P([s, add(s, mul(d, R.probe))]), { s: '#d8d5cb', t: 0.03 }); }
    if (k === 0) { const Q = D.ladder, off = mul(L.out, Q.off), at = (t, l) => add(add(lerp3(L.top, L.foot, t), off), mul(L.side, l)); for (let i = 0; i < Q.rungs; i++) { const t = Q.from + 0.03 + (Q.to - Q.from - 0.05) * i / (Q.rungs - 1); tube(at(t, -Q.half), at(t, Q.half), 0.014, 'white'); } for (const s of [-1, 1]) tube(at(Q.from, s * Q.half), at(Q.to, s * Q.half), 0.02, 'white'); }
  };
  const porch = () => { const Q = D.porch, y = Q.y; if (view === 'top') { g.shape(P([[-Q.half, y, Q.z0], [Q.half, y, Q.z0], [Q.half, y, Q.z1], [-Q.half, y, Q.z1]]), { f: 'grey' }); for (let i = 1; i < 9; i++) { const z = Q.z0 + (Q.z1 - Q.z0) * i / 9; g.line(P([[-Q.half, y, z], [Q.half, y, z]]), { w: 0.8 }); } } else g.shape(P(view === 'front' ? [[-Q.half, y - 0.05, 0], [Q.half, y - 0.05, 0], [Q.half, y, 0], [-Q.half, y, 0]] : [[0, y - 0.05, Q.z0], [0, y - 0.05, Q.z1], [0, y, Q.z1], [0, y, Q.z0]]), { f: 'grey' });
    if (view !== 'top') for (const s of [-1, 1]) { tube([s * 0.3, y - 0.04, Q.z1 - 0.12], [s * 0.05, 3.02, Q.z1 - 0.1], 0.018, 'grey'); tube([s * 0.3, y - 0.04, 2.3], [s * 0.45, D.leg.hi, 2.12], 0.018, 'grey'); }
    for (const s of [-1, 1]) pipe([[s * Q.half, y, Q.z0 + 0.2], [s * Q.half, y + 0.3, Q.z0 + 0.26], [s * Q.half, y + 0.36, Q.z0 + 0.55], [s * Q.half, y + 0.34, Q.z1 - 0.3], [s * Q.half, y, Q.z1 - 0.08]], 0.016, 'white'); };
  const quad = (sx, sz) => { const Q = D.quad, c = [sx * Q.x, Q.y, sz * Q.z], [r0, r1, l] = Q.bell; for (const [ay, dz] of [[0.18, 0], [-0.18, 0]]) tube([sx * 1.16, Q.y + ay, sz * (sz > 0 ? 0.86 : 1.4) + dz * 0.4], c, 0.022, 'grey');
    for (const d of [[0, 1, 0], [0, -1, 0], [sx, 0, 0], [0, 0, sz]]) { const n = dot(d, eye), a = add(c, mul(d, Q.body)), b = add(c, mul(d, Q.body + l)); if (Math.abs(n) > 0.9) { if (n > 0) { disc(b, d, r1, { f: 'silver', w: 1.1 }); disc(b, d, r1 * 0.72, { f: 'dark', w: 0.6, sil: false }); } continue; } const s = unit(cross(d, eye)); g.shape(P([add(a, mul(s, r0)), add(lerp3(a, b, 0.55), mul(s, r1 * 0.8)), add(b, mul(s, r1)), add(b, mul(s, -r1)), add(lerp3(a, b, 0.55), mul(s, -r1 * 0.8)), add(a, mul(s, -r0))]), { f: 'silver', w: 1.1 }); }
    const e = Q.body, o = view === 'front' ? [[-e, -e, 0], [e, -e, 0], [e, e, 0], [-e, e, 0]] : view === 'side' ? [[0, -e, -e], [0, -e, e], [0, e, e], [0, e, -e]] : [[-e, 0, -e], [e, 0, -e], [e, 0, e], [-e, 0, e]]; g.shape(P(o.map((p) => add(c, p))), { f: 'black', w: 1.2 }); };
  const deflector = (sx, sz) => { const L = Math.hypot(D.quad.x, D.quad.z), d = [sx * D.quad.x / L, 0, sz * D.quad.z / L], s = [d[2], 0, -d[0]], at = ([r, y], l) => [d[0] * r + s[0] * l, y, d[2] * r + s[2] * l], Q = D.deflector; for (const l of [-0.15, 0.15]) { tube(at([1.75, D.descent.y1], l), at(Q[1], l), 0.016, 'grey'); tube(at([1.85, 3.0], l), at(Q[3], l), 0.016, 'grey'); } g.shape(P([...Q.map((q) => at(q, -0.21)), ...Q.slice().reverse().map((q) => at(q, 0.21))]), { f: shade(PAL.silver, -0.18), w: 1.2 }); };
  const bell = () => { const B = D.bell; if (view === 'top') return; g.shape([...B.map(([r, y]) => [-r, y + D.ground]), ...B.slice().reverse().map(([r, y]) => [r, y + D.ground])], { f: 'black' }); for (const i of [2, 3, 4]) g.line([[-B[i][0], B[i][1] + D.ground], [B[i][0], B[i][1] + D.ground]], { s: '#6d7076', w: 1 }); };
  const tunnel = () => { const T = D.tunnel, c = [0, 0, T.z]; if (view === 'top') { g.circle(...to(c), T.r, { f: 'silver' }); g.circle(...to(c), T.r * 0.78, { f: 'grey' }); g.circle(...to(c), T.r * 0.2, { f: 'dark' }); } else { const [h] = to(c), y = D.ground; g.rect(h - T.r, T.y0 - 0.1 + y, h + T.r, T.y1 - 0.08 + y, { f: 'silver' }); g.rect(h - T.r - 0.03, T.y1 - 0.09 + y, h + T.r + 0.03, T.y1 + y, { f: 'grey' }, 0.02); } };
  const dish = (c, ax, r, tone) => { const n = unit(ax), k = Math.abs(dot(n, eye)), u = unit(cross(n, eye)), arc = Array.from({ length: 21 }, (_, i) => { const t = -1 + i / 10; return add(c, add(mul(u, r * t), mul(n, 0.33 * r * t * t))); }); g.shape(P(arc), { f: tone, w: 1.2 }); if (k > 0.05) disc(add(c, mul(n, 0.33 * r)), n, r, { f: dot(n, eye) > 0 ? tone : shade(PAL.grey, -0.2), w: 1.2 }); tube(c, add(c, mul(n, r * 0.74)), 0.012, 'black'); };
  const antennas = () => { const R = D.radar, S = D.sband, W = D.whip; tube(R.foot, R.p, 0.05, 'grey'); dish(R.p, [0, 0.16, 1], R.r, 'white'); pipe([S.foot, add(S.foot, [-0.32, 0.12, 0.08]), add(S.p, [0.05, -0.24, -0.1]), add(S.p, mul(unit(S.dir), -0.1))], 0.026, 'white'); dish(S.p, S.dir, S.r, 'gold'); const t = [W.p[0], W.top, W.p[2]]; g.line(P([W.p, t]), { s: '#3c4046', t: 0.022 }); const k = [t[0], W.top - 0.2, t[2]]; for (const a of [0, 1.05, 2.1]) g.line(P([add(k, [0.2 * Math.cos(a), -0.12, 0.2 * Math.sin(a)]), k, add(k, [-0.2 * Math.cos(a), -0.12, -0.2 * Math.sin(a)])]), { s: '#3c4046', t: 0.012 });
    for (const p of D.vhf) { if (view === 'top') g.circle(...to(p), 0.1, { f: 'white' }); else { const [h, v] = to(p); g.shape([[h - 0.09, v], [h + 0.09, v], [h + 0.03, v + 0.34], [h - 0.03, v + 0.34]], { f: 'white', w: 1 }); g.line([[h - 0.068, v + 0.12], [h + 0.068, v + 0.12]], { w: 0.8 }); g.line([[h - 0.05, v + 0.22], [h + 0.05, v + 0.22]], { w: 0.8 }); } } };
  const windows = () => { const W = faces('cabin').filter((f) => f.key.startsWith('window')); for (const f of W) { if (!facing(normal(f.pts))) continue; const T = windowTri(f.key.endsWith('L') ? 1 : -1), m = mul(T.reduce(add), 1 / 3); g.shape(P(T.map((p) => lerp3(m, p, 1.16))), { f: 'silver', w: 1.2 }); g.shape(P(T), { f: 'glass', w: 1.6 }); g.line(P([lerp3(m, T[1], 0.62), lerp3(m, T[2], 0.62)]), { s: '#7fa0bd', w: 1.6 }); } };
  const soil = () => { const g0 = D.ground; g.path([['M', -D.disc, 0], ['L', D.disc, 0], ['L', D.disc, 0.13], ['C', 4.4, 0.19, 3.8, g0 + 0.03, 3.1, g0], ['C', 1.6, g0 - 0.02, -1.2, g0 + 0.03, -2.6, g0], ['C', -3.6, g0 + 0.03, -4.4, 0.19, -D.disc, 0.13], ['Z']], { f: 'soil', w: 1.5 }); g.rect(-D.disc, 0, D.disc, 0.075, { f: 'dark', w: 1.2 }); };
  const between = () => { for (const [x, z] of [[0.92, 0.75], [-0.92, 0.75], [0.92, -0.95], [-0.92, -0.95]]) tube([x, 3.2, z], [x, 3.44, z], 0.05, 'silver'); const [h] = to([0, 0, -0.05]), y = D.ground; g.shape([[h - 0.29, 3.22 + y], [h + 0.29, 3.22 + y], [h + 0.12, 3.46 + y], [h - 0.12, 3.46 + y]], { f: 'black' }); };
  const scatter = () => { for (const [x, z, r] of D.rocks) { const [h] = to([x, 0, z]); g.ellipse(h, D.ground + r * 0.35, r * 1.05, r * 0.72, { f: '#77756f', w: 1 }); } const [h] = to(D.station.p), y = D.ground; g.shape([[h - 0.42, y + 0.05], [h - 0.12, y + 0.29], [h + 0.12, y + 0.29], [h + 0.42, y + 0.05]], { f: PAL.blue, w: 1 }); g.rect(h - 0.12, y, h + 0.12, y + 0.28, { f: 'gold', w: 1 }); };
  const backpack = () => { for (const y of [5.1, 4.4]) tube([0, y, -1.06], [0, y - 0.06, -1.4], 0.022, 'grey'); g.circle(...to([0, 5.5, -1.23]), 0.22, { f: 'gold' }); const [a, y] = to([0, 0, D.aft.z[2]]); g.rect(a - 0.16, y + 4.41, a, y + 5.03, { f: 'silver', w: 1 }); g.rect(a - 0.12, y + 4.13, a, y + 4.4, { f: 'grey', w: 1 }); };
  return { between, scatter, backpack, face, tube, pipe, body, descent, bayBox, oneLeg, porch, quad, deflector, bell, tunnel, antennas, windows, soil, P, to };
}
/** The window triangle on the facet of side s (+1 = +x), corners low, upper inner, upper outer. */
export function windowTri(s) { const [a, d, c, b] = ['a2', 'd', 'c', 'b'].map((n) => vert(s > 0 ? n : `-${n}`)); return D.window.tri.map(([u, v]) => lerp3(lerp3(a, d, u), lerp3(b, c, u), v)); }

export default defineSheet({
  id: 'lander', title: '登月艇', sub: '1969 年式兩段載人登月艇　·　全高 7.0 m　·　腳墊對角 9.4 m　·　下降段八角 4.2 m', unit: 'm', grid: 1, layout: 'tall',
  bounds: { x: [-D.disc, D.disc], y: [0, D.whip.top + D.ground], z: [-D.disc, D.disc] },
  palette: [
    { key: 'gold', name: '皺箔 金', hex: PAL.gold }, { key: 'amber', name: '皺箔 琥珀', hex: PAL.amber }, { key: 'copper', name: '皺箔 焦銅', hex: PAL.copper }, { key: 'black', name: '黑色隔熱板', hex: PAL.black }, { key: 'silver', name: '裸鋁板', hex: PAL.silver }, { key: 'grey', name: '灰色陽極板', hex: PAL.grey },
    { key: 'glass', name: '三角窗', hex: PAL.glass }, { key: 'white', name: '天線、梯子', hex: PAL.white }, { key: 'soil', name: '月壤', hex: PAL.soil }, { key: 'dark', name: '陰影與底座', hex: PAL.dark },
  ],
  notes: ['座艙是不規則多面體：先列頂點，三個視圖都由同一張頂點表投影', '左側（+x）燃料箱比右側氧化劑箱外凸 35 cm，左右不對稱', '三角窗外翻又下傾，窗頂比窗底前突，臉才會有表情', '下降段每一面拆成 4～6 片箔，色調、皺褶、膠帶各自不同', '四條腿細而長：主撐桿、兩根副撐桿、外伸架，接頭都要畫出來', '只有正面的腿有梯子與門廊；其餘三個腳墊帶觸地探針'],
  views: {
    front(g) {
      const d = draw(g, 'front'); d.scatter(); d.soil(); d.oneLeg(2); d.oneLeg(1); d.oneLeg(3); d.bell(); d.between(); d.descent(); d.bayBox(); for (const s of [-1, 1]) d.deflector(s, 1);
      d.body('aft'); d.body('fuel'); d.body('oxid'); d.body('mid'); d.tunnel(); d.body('cabin'); d.windows();
      const H = D.hatch, y = H.y + D.ground; g.rect(-H.w / 2, y - H.h / 2, H.w / 2, y + H.h / 2, { f: 'grey', w: 1.6 }, 0.07); g.rect(-H.w / 2 + 0.07, y - H.h / 2 + 0.07, H.w / 2 - 0.07, y + H.h / 2 - 0.07, { w: 0.9 }, 0.04); g.circle(0.02, y + 0.02, 0.06, { f: 'silver' }); g.rect(H.w / 2 - 0.02, y - 0.2, H.w / 2 + 0.03, y - 0.06, { f: 'dark' }); g.rect(H.w / 2 - 0.02, y + 0.08, H.w / 2 + 0.03, y + 0.22, { f: 'dark' });
      for (const s of [-1, 1]) d.quad(s, 1); d.antennas(); d.oneLeg(0); d.porch();
      g.dim([-4.7, 0], [4.7, 0], '腳墊對角 9.4', -0.5).dim([-D.disc, D.ground], [-D.disc, 7 + D.ground], '7.0', 0.28).dim([-2.1, 1.75], [2.1, 1.75], '4.2', -1.36);
      g.note([1.78, 5.0], [3.1, 6.0], '燃料箱外凸 2.05').note([-1.5, 4.6], [-2.9, 5.6], '氧化劑箱 1.70').note([0.68, 5.1], [2.3, 6.75], '三角窗').note([-1.62, 6.5], [-2.7, 6.9], '可動碟形天線').note([1.9, 3.1], [3.6, 4.0], '設備艙與托盤');
    },
    side(g) {
      const d = draw(g, 'side'); d.scatter(); d.soil(); d.oneLeg(1); d.bell(); d.between(); for (const s of [-1, 1]) d.deflector(1, s); d.oneLeg(2); d.oneLeg(0); d.bayBox(); d.descent(); for (const s of [-1, 1]) d.deflector(-1, s);
      d.backpack(); d.body('mid'); d.tunnel(); d.body('aft'); g.rect(1.58, 3.46 + D.ground, 1.68, 4.26 + D.ground, { f: 'silver', w: 1 }, 0.02); d.body('cabin'); d.windows(); d.porch(); d.body('oxid'); for (const s of [-1, 1]) d.quad(-1, s); d.antennas(); d.oneLeg(3);
      const y = D.ground; g.dim([-2.1, 1.75], [2.1, 1.75], '4.2', -1.36).dim([2.35, D.descent.y0 + y], [2.35, D.descent.y1 + y], '1.65', -0.25).dim([-2.45, 3.42 + y], [-2.45, 6.26 + y], '上升段 2.84', 0.45).note([1.75, 5.5], [3.2, 6.3], '窗頂前突').note([2.6, 3.7], [3.6, 5.0], '門廊與扶手').note([3.75, 2.0], [4.3, 3.4], '梯子 9 階').note([-1.9, 5.0], [-3.4, 5.9], '後設備架');
    },
    top(g) {
      const d = draw(g, 'top'), to = d.to; g.circle(0, 0, D.disc, { f: 'soil', w: 2 }); g.circle(0, 0, D.disc - 0.1, { w: 0.8, s: '#55544f' });
      for (const [x, z, r] of D.craters) { g.circle(x, -z, r, { f: '#7d7c78', s: '#5f5e5a', w: 1, sil: false }); g.circle(x + r * 0.1, -z - r * 0.1, r * 0.66, { f: PAL.soilD, s: 'none', sil: false }); }
      for (const [x, z, r] of D.rocks) g.shape([[-1, -0.2], [-0.5, 0.75], [0.35, 0.9], [1, 0.2], [0.6, -0.8], [-0.35, -0.9]].map(([a, b]) => [x + a * r, -z + b * r]), { f: '#5b5a57', w: 1 });
      const s = D.station, c = Math.cos(s.yaw * Math.PI / 180), q = Math.sin(s.yaw * Math.PI / 180), S = (a, b) => [s.p[0] + a * c + b * q, -(s.p[2] - a * q + b * c)]; g.shape([S(-0.42, -0.13), S(0.42, -0.13), S(0.42, 0.13), S(-0.42, 0.13)], { f: PAL.blue }); g.shape([S(-0.12, -0.17), S(0.12, -0.17), S(0.12, 0.17), S(-0.12, 0.17)], { f: 'gold' });
      for (let k = 0; k < 4; k++) if (k) d.oneLeg(k); d.bayBox();
      const { half: h, flat: f } = D.descent; g.shape([[f, h], [h, f], [h, -f], [f, -h], [-f, -h], [-h, -f], [-h, f], [-f, h]], { f: 'black', w: 1.6 }); g.shape([[f, h], [h, f], [h, -f], [f, -h], [-f, -h], [-h, -f], [-h, f], [-f, h]].map(([a, b]) => [a * 0.93, b * 0.93]), { s: 'gold', w: 1.1 });
      for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) d.deflector(a, b); d.oneLeg(0); d.porch(); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) d.quad(a, b);
      d.body('aft'); d.body('fuel'); d.body('oxid'); d.body('mid'); d.body('cabin'); d.tunnel(); d.antennas();
      g.dim([-h, h], [h, h], '4.2', 2.55).dim([-0.73, 2.1], [0.73, 2.1], '1.46', 1.05).note([1.95, 0.3], [3.4, 2.2], '左右不對稱').note(to([3.72, 0, -1.4]), [4.5, 3.6], '觸地探針').note([1.9, -1.95], [3.7, -4.2], '托盤');
    },
  },
});
