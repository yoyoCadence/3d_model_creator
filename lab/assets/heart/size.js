// The heart as distance fields, no three.js. Millimetres, x to the patient's left (the viewer's right), y up, z towards the viewer.
// Chambers are chains of balls; the wall is the same chain with the wall thickness added; the openings are cut by curved sheets.
export const TAU = Math.PI * 2, RAD = Math.PI / 180;
const { sqrt, min, max, abs, hypot, sin, cos } = Math;
export const range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i)), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mid = (a, b, t = 0.5) => [0, 1, 2].map((k) => lerp(a[k], b[k], t));

// ---- the four rings the valves hang in: centre, direction of the blood, radius (circumference 88 to 94 mm for the two big ones)
export const RING = { mit: { p: [29, 8, -12], n: unit([0.36, -0.88, 0.3]), r: 14.5 }, tri: { p: [-25, -2, 3], n: unit([0.55, -0.76, 0.33]), r: 14.5 }, aor: { p: [1, 15, 0], n: unit([-0.2, 0.97, 0.06]), r: 11.6 }, pul: { p: [15, 31, 25], n: unit([0.12, 0.97, -0.22]), r: 11.6 } };
export const APEX = [49, -61, 16], AXIS = unit(sub(APEX, [22, 6, -8]));                      // long axis of the left ventricle, base to tip

// ---- chains [x, y, z, radius]
export const C = {
  lv: [[18, 1, -6, 16], [24, -12, -3, 22.5], [31, -26, 2, 24], [38, -39, 7, 20], [44, -50, 11.5, 12.5], [47.5, -57, 14.5, 4]], lvIn: [[29, 9, -12, 14.5], [27.5, -4, -9.5, 18]], lvOut: [[1, 16, 0, 11.4], [12, 2, -3, 13.5]],
  rv: [[-25, -2, 3, 14.5], [-20, -14, 10, 21], [-9, -27, 18, 22.5], [6, -39, 22, 19.5], [21, -50, 23, 13], [32, -58, 23, 6.5]], rvOut: [[-8, -20, 20, 19], [2, -3, 26.5, 16], [11, 15, 29, 12.5], [15, 32, 25, 11.6]],
  ra: [[-46, 24, -9, 20], [-46, 6, -9, 20.5], [-37, 12, -4, 17], [-26, -1, 2.5, 14]], raEar: [[-44, 26, 6, 11], [-37, 30, 13, 8.2], [-31, 31, 17, 5]], svc: [[-44, 78, -13, 9.5], [-44, 30, -11, 10]], ivc: [[-46, -35, -20, 11.5], [-46, 0, -14, 12]],
  la: [[34, 30, -20, 21], [44, 33, -24, 18.5], [24, 34, -26, 17.5], [30, 14, -14, 14.5]], laEar: [[48, 34, -6, 9.5], [47, 30, 6, 7.5], [42, 24, 14, 5]],
  pv1: [[50, 42, -28, 7.5], [80, 48, -32, 6.5]], pv2: [[50, 27, -30, 7.5], [80, 24, -34, 6.5]], pv3: [[18, 40, -34, 7.5], [-14, 47, -47, 6.5]], pv4: [[18, 27, -34, 7.5], [-14, 26, -47, 6.5]],
  aor: [[1, 14, 0, 11.6], [0, 21, 0.4, 14.4], [-2, 28, 0.8, 13.6], [-4, 34, 1, 12.6], [-7, 50, 0, 13], [-6, 64, -4, 13], [2, 76, -11, 12.6], [14, 80, -19, 12], [24, 77, -28, 11.4], [30, 69, -36, 11], [32, 58, -44, 10.6]], br1: [[-3, 80, -9, 6], [-12, 104, -8, 5.4]], br2: [[7, 86, -15, 4.2], [5, 107, -15, 3.8]], br3: [[17, 87, -22, 4.6], [21, 107, -24, 4.2]],
  pul: [[15, 30, 25.2, 11.6], [16, 36, 24, 13.8], [17, 42, 22, 13], [20, 52, 16, 12.4], [22, 60, 6, 12]], lpa: [[24, 61, 4, 10.4], [40, 62, -6, 9], [72, 60, -14, 7.4]], rpa: [[20, 58, 0, 9], [4, 52, -21, 9], [-20, 54, -31, 8.6], [-68, 54, -34, 7.4]],
};
export const WALL = { lv: 9, rv: 4, ra: 3, la: 3.2, aor: 2.9, pul: 2.7, vein: 2.5 };              // mm; atria are nearer 2 in life
/** Where the pipes end: a flat cut. name: [end point, direction outwards, radius] */
const tail = (k, i, t) => { const a = C[k].at(i - 1), b = C[k].at(i); return { p: mid(a, b, t), n: unit(sub(b, a)), r: b[3] }; };
export const ENDS = { svc: { p: [-44, 74, -12.6], n: [0, 1, 0], r: 9.5 }, ivc: { p: [-46, -31, -19.5], n: unit([0, -1, -0.12]), r: 11.5 }, ...Object.fromEntries([['pv1', 0.85], ['pv2', 0.85], ['pv3', 0.88], ['pv4', 0.88], ['br1', 0.8], ['br2', 0.8], ['br3', 0.8], ['lpa', 0.88], ['rpa', 0.88], ['aor', 0.6]].map(([k, t]) => [k, tail(k, -1, t)])) };

// ---- fast distance to a chain of tapered capsules
export const chain = (...lists) => tubes(13, ...lists);
/** reach: farther than this from the box round the chain the answer is only a lower bound, which is all a grid needs. */
function tubes(reach, ...lists) {
  const A = []; for (const L of lists) for (let i = 0; i + 1 < L.length; i++) { const [a, b] = [L[i], L[i + 1]], d = sub(b, a); A.push(...a, ...d, b[3] - a[3], 1 / (dot(d, d) || 1)); } const F = Float64Array.from(A), n = F.length, B = lists.flat().reduce((b, c) => [0, 1, 2].map((k) => min(b[k], c[k] - c[3])).concat([0, 1, 2].map((k) => max(b[k + 3], c[k] + c[3]))), [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
  return (x, y, z) => { const u = max(B[0] - x, 0, x - B[3]), v = max(B[1] - y, 0, y - B[4]), w = max(B[2] - z, 0, z - B[5]); if (u + v + w > reach && u * u + v * v + w * w > reach * reach) return sqrt(u * u + v * v + w * w); let m = 1e9; for (let i = 0; i < n; i += 9) { const px = x - F[i], py = y - F[i + 1], pz = z - F[i + 2]; let t = (px * F[i + 4] + py * F[i + 5] + pz * F[i + 6]) * F[i + 8]; t = t < 0 ? 0 : t > 1 ? 1 : t; const a = px - F[i + 4] * t, b = py - F[i + 5] * t, c = pz - F[i + 6] * t, d = sqrt(a * a + b * b + c * c) - F[i + 3] - F[i + 7] * t; if (d < m) m = d; } return m; };
}
export const melt = (a, b, k) => { const h = k - abs(a - b); return min(a, b) - (h > 0 ? h * h / (4 * k) : 0); }, melted = (k, ...f) => (x, y, z) => { let m = f[0](x, y, z); for (let i = 1; i < f.length; i++) m = melt(m, f[i](x, y, z), k); return m; }, carve = (a, b, k) => -melt(-a, b, k);
// smooth chains: each capsule melted into the next would be slow, so the lists above are close together instead
const fine = (L, n) => { if (L.length < 3) return L; const o = []; for (let i = 0; i + 1 < L.length; i++) { const p = L[Math.max(0, i - 1)], a = L[i], b = L[i + 1], q = L[Math.min(L.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push(a.map((_, d) => 0.5 * (2 * a[d] + (b[d] - p[d]) * t + (2 * p[d] - 5 * a[d] + 4 * b[d] - q[d]) * t2 + (3 * a[d] - p[d] - 3 * b[d] + q[d]) * t3))); } } o.push(L.at(-1)); return o; };
const RAW = Object.fromEntries(Object.entries(C).map(([k, l]) => [k, chain(fine(l, k[0] === 'r' && k[1] === 'v' ? 6 : k === 'lv' ? 4 : 3))]));
const endOf = (k, x, y, z) => { if (!ENDS[k]) return -1e9; const { p, n, r } = ENDS[k], a = x - p[0], b = y - p[1], c = z - p[2], u = a * n[0] + b * n[1] + c * n[2]; return u < -4 || u > r * 2.4 || a * a + b * b + c * c - u * u > (r + 7) ** 2 ? -1e9 : u; };
/** The blood side of a chain: open pipes run one millimetre past the cut so that nothing closes them. */
const F = Object.fromEntries(Object.keys(C).map((k) => [k, ENDS[k] ? (x, y, z) => { const d = RAW[k](x, y, z); return d > 8 ? d : max(d, endOf(k, x, y, z) - 1); } : RAW[k]]));
const skin = (k, w) => (x, y, z) => { const d = RAW[k](x, y, z) - w; return d > 8 ? d : max(d, endOf(k, x, y, z)); };
const E1 = unit(cross(AXIS, [0, 0, 1])), E2 = cross(AXIS, E1);
/** Little muscle ridges on the inside of the ventricles, only towards the tip. */
const ridge = (x, y, z) => { const u = dot([x - APEX[0], y - APEX[1], z - APEX[2]], AXIS), t = clamp((-u - 4) / 58), w = smooth(1, 0.45, t) * 1; if (w <= 0) return 0; const e1 = dot([x, y, z], E1), e2 = dot([x, y, z], E2), a = sin(e1 * 0.62 + 1.5 * sin(u * 0.17 + e2 * 0.12)) + 0.8 * sin(e2 * 0.58 + 1.4 * sin(u * 0.13 - e1 * 0.1)) + 0.5 * sin(u * 0.3 + e1 * 0.3); return w * 1.6 * max(0, a - 0.3); };
/** Comb-like ridges on the outer side of the right atrium and in its ear. */
const comb = (x, y, z) => { const w = smooth(-44, -56, x) + smooth(4, 12, z) * smooth(20, 27, y); return w <= 0 ? 0 : min(1, w) * 1.5 * max(0, sin(y * 0.95 + 0.5 * z + 0.8 * sin(z * 0.2)) - 0.1); };
// papillary muscles: foot on the wall, tip under the valve
export const PAP = { m1: { foot: [27, -48, -13], tip: [35.7, -22.5, -15], r: [8.4, 3.6] }, m2: { foot: [58, -40, -5], tip: [40.6, -17.5, -9.6], r: [8, 3.6] }, t1: { foot: [12, -56, 16], tip: [-2, -31, 9], r: [5, 2.7] }, t2: { foot: [-24, -36, 6], tip: [-14, -26, 3.5], r: [4.4, 2.5] }, t3: { foot: [2, -14, 6], tip: [-5, -15, 7.5], r: [3.6, 2.2] } };
export const lvPap = chain(...['m1', 'm2'].map((k) => [[...PAP[k].foot, PAP[k].r[0]], [...PAP[k].tip, PAP[k].r[1]]])), rvPap = chain(...['t1', 't2', 't3'].map((k) => [[...PAP[k].foot, PAP[k].r[0]], [...PAP[k].tip, PAP[k].r[1]]]), [[3, -39, 9, 2.6], [-6, -46, 26, 2.8]]);
/** The same without the band that crosses the right ventricle: only these ride with the valve plane. */
export const rvTips = chain(...['t1', 't2'].map((k) => [[...PAP[k].foot, PAP[k].r[0]], [...PAP[k].tip, PAP[k].r[1]]]));
const lvC = melted(9, F.lv, F.lvIn, F.lvOut), lvOuter = (x, y, z) => lvC(x, y, z) - WALL.lv + 3.4 * smooth(-6, 14, y - 0.2 * x);        // the wall thins towards the base
/** Cavities. Each is negative where there is blood. Neighbours that do not talk to each other are kept a wall apart. */
const aorC = (x, y, z) => melt(F.aor(x, y, z), min(F.br1(x, y, z), F.br2(x, y, z), F.br3(x, y, z)), 4), pulC = (x, y, z) => max(melt(F.pul(x, y, z), min(F.lpa(x, y, z), F.rpa(x, y, z)), 6), 4.6 - aorC(x, y, z)), clear = (d, x, y, z) => max(d, 5.2 - aorC(x, y, z), 5 - pulC(x, y, z));
export const cav = {
  lv: (x, y, z) => { const d = lvC(x, y, z); return d > 3 ? d : carve(d + ridge(x, y, z), lvPap(x, y, z), 2.4); },
  rv: (x, y, z) => { const d = max(carve(melt(F.rv(x, y, z), F.rvOut(x, y, z), 9), lvOuter(x, y, z), 5), 4.6 - aorC(x, y, z)); return d > 3 ? d : carve(d + 0.9 * ridge(x, y, z), rvPap(x, y, z), 2); },
  ra: (x, y, z) => clear(comb(x, y, z) + melt(melt(F.ra(x, y, z), F.raEar(x, y, z), 6), min(F.svc(x, y, z), F.ivc(x, y, z)), 5), x, y, z), la: (x, y, z) => clear(melt(melt(F.la(x, y, z), F.laEar(x, y, z), 5), min(F.pv1(x, y, z), F.pv2(x, y, z), F.pv3(x, y, z), F.pv4(x, y, z)), 4), x, y, z), aor: aorC, pul: pulC,
};
export const lvWall = lvOuter;
const lvFar = melted(9, ...['lv', 'lvIn', 'lvOut'].map((k) => tubes(1e9, fine(C[k], k === 'lv' ? 4 : 3))));
/** True distance from the outside of the left ventricle, however far away. */
export const fromLeft = (x, y, z) => lvFar(x, y, z) - WALL.lv + 3.4 * smooth(-6, 14, y - 0.2 * x);
/** Depth into the wall as if there were no papillary muscles. */
export const plainWall = (x, y, z) => min(lvC(x, y, z), max(melt(F.rv(x, y, z), F.rvOut(x, y, z), 9), -lvOuter(x, y, z)));
/** Everything hollow, everything solid. fat: a soft yellow roll along the grooves where the coronary vessels run. */
export const hollow = (x, y, z) => min(cav.lv(x, y, z), cav.rv(x, y, z), cav.ra(x, y, z), cav.la(x, y, z), cav.aor(x, y, z), cav.pul(x, y, z));
const W = WALL, veins = ['svc', 'ivc', 'pv1', 'pv2', 'pv3', 'pv4'].map((k) => skin(k, W.vein)), aO = [skin('aor', W.aor), ...['br1', 'br2', 'br3'].map((k) => skin(k, W.aor - 0.4))], pO = [skin('pul', W.pul), skin('lpa', W.pul), skin('rpa', W.pul)];
export const meat = (x, y, z) => { const ven = melt(lvOuter(x, y, z), melt(F.rv(x, y, z), F.rvOut(x, y, z), 9) - W.rv, 7), atr = melt(melt(F.ra(x, y, z), F.raEar(x, y, z), 6) - W.ra, melt(F.la(x, y, z), F.laEar(x, y, z), 5) - W.la, 3); return melt(ven, atr, 4); };
export const aorO = (x, y, z) => melt(aO[0](x, y, z), min(aO[1](x, y, z), aO[2](x, y, z), aO[3](x, y, z)), 4), pulO = (x, y, z) => melt(pO[0](x, y, z), min(pO[1](x, y, z), pO[2](x, y, z)), 6), veinO = (x, y, z) => { let v = 1e9; for (const f of veins) v = min(v, f(x, y, z)); return v; };
/** The right lung artery runs behind everything: it always stays with the back. */
export const behind = (x, y, z) => (x < 4 ? pO[2](x, y, z) : 9);
export const pipes = (x, y, z) => min(veinO(x, y, z), aorO(x, y, z), pulO(x, y, z));
const bare = (x, y, z) => melt(meat(x, y, z), pipes(x, y, z), 5);
/** Walks a point onto a field's surface. */
export const land = (f, p, off = 0, n = 7) => { let q = p; for (let i = 0; i < n; i++) { const e = 0.4, d = f(...q) - off, g = [f(q[0] + e, q[1], q[2]) - f(q[0] - e, q[1], q[2]), f(q[0], q[1] + e, q[2]) - f(q[0], q[1] - e, q[2]), f(q[0], q[1], q[2] + e) - f(q[0], q[1], q[2] - e)], l = hypot(...g) || 1, m = max(0.55, l / (2 * e)); q = q.map((v, k) => v - g[k] / l * d / m); } return q; };
const along = (P, n) => { const L = fine(P.map((p) => [...p, 0]), n).map((p) => p.slice(0, 3)); return L; };
/** Coronary vessels, laid on the skin: [points, radius at the start, at the end, artery or vein]. */
const LAID = {
  rca: [[[-9, 20, 13], [-17, 15, 22], [-27, 5, 26], [-39, -10, 20], [-46, -18, 4], [-42, -20, -14], [-26, -20, -26], [-10, -26, -24]], 2.1, 1.5], pda: [[[-10, -26, -24], [2, -34, -22], [18, -46, -14], [32, -58, -6]], 1.4, 0.7], acute: [[[-42, -14, 14], [-30, -30, 26], [-14, -44, 34], [4, -55, 34]], 1.3, 0.6], conus: [[[-18, 14, 22], [-8, 8, 34], [4, 4, 42]], 0.9, 0.5],
  lad: [[[26, 17, 18], [31, 10, 24], [34, -8, 32], [37, -28, 34], [44, -48, 30], [51, -64, 22], [50, -72, 12]], 2, 0.8], diag: [[[34, -4, 31], [44, -14, 28], [54, -30, 20], [58, -44, 12]], 1.2, 0.6], sept: [[[36, -24, 34], [26, -36, 40], [20, -48, 40]], 0.8, 0.45], d2: [[[37, -26, 34], [46, -34, 27], [54, -48, 15]], 0.9, 0.4], r2: [[[-30, 1, 26], [-18, -10, 34], [-4, -22, 39]], 0.8, 0.4], r3: [[[-37, -8, 21], [-24, -20, 30], [-8, -34, 36]], 0.8, 0.4], p2: [[[10, -40, -18], [24, -36, -22], [38, -34, -22]], 0.8, 0.4], p3: [[[46, -3, -31], [48, -20, -26], [50, -38, -16]], 1, 0.45], circ: [[[31, 16, 15], [41, 13, 13], [52, 8, 6], [58, 4, -10], [50, 0, -28], [34, -4, -38]], 1.7, 1], obt: [[[59, 0, -3], [62, -12, 0], [60, -34, 2], [56, -52, 4]], 1.3, 0.6],
  gcv: [[[46, -52, 30], [40, -30, 35], [37.5, -8, 32], [37, 8, 25], [44, 13, 13], [56, 6, 3], [61, 0, -11], [52, -5, -30], [34, -9, -40], [14, -8, -36], [-8, -8, -30]], 0.9, 3.2, 'vein'], mcv: [[[34, -56, -9], [20, -42, -18], [4, -29, -25], [-4, -14, -29]], 0.8, 1.8, 'vein'], scv: [[[4, -58, 30], [-16, -47, 30], [-32, -33, 22], [-46, -22, 0], [-38, -20, -18]], 0.6, 1.2, 'vein'],
};
export const ROADS = Object.fromEntries(Object.entries(LAID).map(([k, [P, a, b, kind = 'artery']]) => { let L = along(P, 6).map((p) => land(bare, p)); for (let i = 0; i < 6; i++) L = L.map((p, j) => (j && j < L.length - 1 ? land(bare, mid(mid(L[j - 1], L[j + 1]), p, 0.35), 0, 2) : p)); return [k, { p: L, a, b, kind }]; }));
const fatC = chain(...['rca', 'lad', 'circ', 'pda'].map((k) => ROADS[k].p.map((p, i, L) => [...p, (k === 'pda' ? 2.4 : k === 'lad' ? lerp(3.4, 1.4, i / L.length) : 3.6) - 1.4])));
/** Fat along the grooves: how near, 0..1. */
export const fat = (x, y, z) => clamp(1 - fatC(x, y, z) / 4.5);
export const outer = (x, y, z) => { const o = bare(x, y, z); return o > 6 ? o : melt(o, fatC(x, y, z), 5); };
export const heart = (x, y, z) => { const o = outer(x, y, z); return o > 3 ? o : max(o, -hollow(x, y, z)); };

// ---- where the model comes apart. The front lid ends on the sheet z = lid(x, y), the middle piece on z = core(x, y).
const plane = (x, y) => -2.3 - 0.206 * x - 0.461 * y, near2 = (L) => (x, y) => { let m = 1e9, z = 0; for (let i = 0; i + 1 < L.length; i++) { const [a, b] = [L[i], L[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)), d = hypot(x - a[0] - dx * t, y - a[1] - dy * t); if (d < m) { m = d; z = lerp(a[2], b[2], t); } } return [m, z]; };
const coneP = near2([[2, -6, 25], [11, 15, 28], [15, 32, 25], [17, 42, 22]]), rootP = near2([[1, 6, 0], [-2, 28, 0.8], [-6, 52, 0]]), cone = (x, y) => { const [d, z] = coneP(x, y); return [smooth(21, 15.5, d), z]; }, root = (x, y) => { const [d, z] = rootP(x, y); return [smooth(20, 15.5, d), z]; };
export const TOP = 58;                                                                         // above this height nothing opens: arch and branches stay whole
export const core = (x, y) => { const [w, z] = root(x, y); return lerp(plane(x, y), z, w); };
export const lid = (x, y) => { const [w, z] = cone(x, y), [q] = root(x, y), c = core(x, y); return max(c, lerp(c + 24 * smooth(0.4, 0.95, q) * smooth(6, 12, y), z, w)); };
/** Which piece a point belongs to. */
export const pieceOf = (x, y, z) => (y > TOP || z < core(x, y) ? 'back' : z < lid(x, y) ? 'core' : 'lid');

// ---- roads of the blood [x, y, z, half width], from pipe to pipe
export const WAY = {
  right: { in: [[[-44, 73, -12, 6], [-45, 32, -10, 12], [-40, 10, -6, 14], [-25, -2, 3, 9]], [[-46, -30, -19, 8], [-46, 2, -13, 13], [-39, 8, -5, 13], [-25, -2, 3, 9]]], mid: [[-25, -2, 3, 9], [-17, -17, 10, 13], [-5, -32, 21, 11], [5, -31, 27.5, 5.4], [2, -13, 28, 7.6], [11, 12, 28.5, 8.5], [15, 31, 25, 8.5]], out: [[[15, 31, 25, 8.5], [17, 44, 21, 9], [21, 57, 9, 9], [40, 62, -6, 6], [67, 60, -12.6, 5]], [[15, 31, 25, 8.5], [17, 44, 21, 9], [19, 56, 6, 9], [2, 53, -21, 6], [-20, 54, -31, 6], [-61, 54, -33.7, 5]]] },
  left: { in: [['pv1', 0.8, [52, 42, -28, 6]], ['pv2', 0.8, [52, 27, -30, 6]], ['pv3', 0.8, [16, 39, -33, 6]], ['pv4', 0.8, [16, 28, -33, 6]]].map(([k, t, q]) => [[...mid(C[k][0], C[k][1], t), 4.4], q, [36, 32, -21, 14], [30, 15, -14, 11], [29, 8, -12, 9]]), mid: [[29, 8, -12, 9], [32, -10, -6, 12], [37, -32, 3, 11], [40, -46, 9, 7], [33, -38, 6, 9], [24, -18, 0, 10], [11, 3, -3, 8.5], [1, 15, 0, 8.5]], out: [[[1, 15, 0, 8.5], [-3, 32, 1, 9], [-7, 50, 0, 9], [-5, 65, -4, 9], [6, 78, -13, 9], [22, 78, -26, 8], [31.3, 64.5, -39, 8]], ...['br1', 'br2', 'br3'].map((k) => [[1, 15, 0, 8.5], [-3, 32, 1, 9], [-7, 50, 0, 9], [-5, 65, -4, 9], [...C[k][0].slice(0, 3), C[k][0][3] * 0.6], [...mid(C[k][0], C[k][1], 0.75), C[k][1][3] * 0.6]])] },
};
/** The stand: a plinth, a rod and a sloped desk with the pressure gauges. */
export const STAND = { y0: -145, w: 200, d: 150, h: 14, z: 20, rod: [10, -20], desk: { w: 188, len: 78, tilt: 38, y: -130, z: 92 } };
export const DESK = (() => { const D = STAND.desk, c = cos(D.tilt * RAD), s = sin(D.tilt * RAD); return { ...D, at: (u, v, n = 0) => [u + 4, D.y + (v + D.len / 2) * s + n * c + 2, D.z - (v + D.len / 2) * c + n * s] }; })();
export const COLS = [{ k: 'ra', u: -84, max: 40 }, { k: 'rv', u: -67, max: 40 }, { k: 'pa', u: -50, max: 40 }, { k: 'la', u: -28, max: 140 }, { k: 'lv', u: -11, max: 140 }, { k: 'sa', u: 6, max: 140 }], BAR = { v0: -17, h: 40, w: 7 }, GATES = [{ k: 'tri', u: -75.5 }, { k: 'pul', u: -58.5 }, { k: 'mit', u: -19.5 }, { k: 'aor', u: -2.5 }], CHART = { u0: 25, u1: 88, v0: -17, h: 40, max: 140 };
