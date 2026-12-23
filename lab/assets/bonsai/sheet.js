// 黑松盆栽 — three-view sheet. The trunk line and the foliage pads are drawn by hand here; everything finer grows from them by rule.
// model.js uses the same D and the same clumps() / tufts(), so drawing and model can only differ in how a needle is made.
import { defineSheet } from '../../kit/sheet.js';
import { TAU, RAD, rng, spline, noise, lerp, clamp, range } from '../../kit/geo.js';

export const D = {
  stand: { w: 47, d: 32, h: 9, slab: 1.5, waist: 0.8, apron: 1.7, leg: 2.6, inset: 1.5 },   // 花几: slab, waist, cloud apron, cabriole legs
  pot: { w: 40, d: 26, y0: 9, y1: 16, foot: 1.2, corner: 3.4, wall: 1.1, draft: 1.9 },       // draft: how far the wall leans in towards the foot
  soil: { edge: 15.3, mounds: [[-6, -0.6, 2.3, 6.5], [10, 1.5, 1.2, 4.5]] },                 // [x, z, height, spread]
  stone: { x: 11, z: 2.6, r: 2.7, h: 3.2 },                                                  // the one feature stone, under the falling branch
  // trunk centre line [x, y, z, radius]: leans right, swings back left, then right again. The taper is uneven on purpose.
  trunk: [[-6.0, 14.4, -0.6, 4.7], [-5.5, 17.6, -0.5, 3.75], [-3.7, 21.8, 0.2, 3.1], [-0.8, 25.8, 0.9, 2.95], [0.8, 30.0, 0.9, 2.65], [-0.6, 34.2, 0.0, 2.25], [-4.0, 37.7, -1.0, 2.1], [-7.0, 41.4, -1.4, 1.9],
    [-7.8, 45.4, -0.6, 1.5], [-6.0, 49.4, 0.6, 1.25], [-3.6, 52.9, 1.4, 0.95], [-2.6, 56.4, 1.8, 0.6]],
  // surface roots [bearing in degrees (0 = +x, 90 = front), reach, radius, bend]
  roots: [[172, 9.2, 1.45, 14], [128, 7.4, 1.15, -18], [78, 6.4, 1.2, 16], [30, 8.2, 1.25, -14], [-12, 9.4, 1.4, 12], [-62, 6.0, 1.1, 10], [-118, 6.6, 1.2, -12]],
  // dead wood: jin (a bleached broken branch) and shari (the strip where the bark is gone); shari: [height, bearing, half width in degrees]
  jin: { path: [[-2.2, 23.6, 1.4], [-5.2, 25.6, 3.0], [-8.4, 26.4, 4.2], [-11.0, 25.7, 5.0], [-13.0, 26.3, 5.6]], r: [1.15, 0.8, 0.55, 0.34, 0.1] },
  shari: [[17.8, 120, 3], [19.6, 118, 13], [22, 111, 21], [24.5, 106, 27], [27, 92, 20], [29.5, 77, 13], [32.2, 64, 2]],
  // pads: the branch leaves the trunk at height y, runs through path, and carries a flat cloud of foliage.
  //   c = middle of the pad's flat underside, rx/rz = plan size, h = dome height, slope = [dy/dx, dy/dz], lobes = plan outline (factor every 45 degrees from +x towards the front)
  pads: [
    { id: 'Drop', zh: '落枝', y: 30.4, path: [[5.6, 32.9, 2.2], [11.0, 31.6, 3.4], [15.8, 27.9, 4.0]], r: [1.25, 0.55], c: [20.2, 25.6, 3.8], rx: 8.9, rz: 6.8, h: 4.7, slope: [-0.09, 0], lobes: [1.0, 0.9, 1.04, 0.92, 1.0, 0.94, 1.03, 0.9], seed: 11 },
    { id: 'Lap', zh: '前右枝', y: 33.8, path: [[3.4, 35.3, 3.2], [6.8, 34.9, 5.4]], r: [0.8, 0.36], c: [10.2, 33.8, 7.0], rx: 5.7, rz: 4.8, h: 3.5, slope: [-0.05, 0], lobes: [1.04, 0.92, 1, 0.9, 0.95, 0.92, 1, 0.94], seed: 12 },
    { id: 'Back', zh: '後枝', y: 36.0, path: [[-0.2, 38.4, -4.4], [2.2, 38.9, -8.4]], r: [1.0, 0.48], c: [4.2, 38.2, -11.0], rx: 8.3, rz: 6.3, h: 4.4, slope: [0, 0.04], lobes: [1, 0.93, 0.98, 0.92, 1.02, 0.92, 1.02, 0.95], seed: 13 },
    { id: 'Left', zh: '左枝', y: 41.4, path: [[-11.2, 43.6, -0.6], [-15.4, 42.1, 0.8]], r: [1.05, 0.48], c: [-19.0, 39.9, 1.6], rx: 8.6, rz: 6.7, h: 4.5, slope: [0.08, 0], lobes: [0.96, 0.92, 1.02, 0.94, 1.0, 0.92, 1.0, 0.93], seed: 14 },
    { id: 'RightUp', zh: '右上枝', y: 47.2, path: [[-2.8, 49.3, 0.8], [2.0, 48.6, 1.8]], r: [0.85, 0.4], c: [6.6, 46.9, 2.4], rx: 7.3, rz: 5.9, h: 4.2, slope: [-0.08, 0], lobes: [1.02, 0.94, 1, 0.92, 0.94, 0.93, 1, 0.92], seed: 15 },
    { id: 'LeftUp', zh: '左上枝', y: 45.8, path: [[-10.4, 49.0, -1.6], [-12.8, 49.7, -2.6]], r: [0.75, 0.36], c: [-15.6, 48.9, -3.2], rx: 6.1, rz: 5.3, h: 3.9, slope: [0.07, 0], lobes: [0.94, 0.93, 1, 0.94, 1.02, 0.92, 1, 0.92], seed: 16 },
    { id: 'Front', zh: '前枝', y: 50.0, path: [[-5.0, 52.3, 3.6]], r: [0.6, 0.32], c: [-3.8, 51.9, 7.4], rx: 5.9, rz: 4.9, h: 3.6, slope: [0, -0.05], lobes: [1, 0.94, 1.02, 0.94, 1, 0.92, 0.95, 0.92], seed: 17 },
    { id: 'BackUp', zh: '後上枝', y: 50.8, path: [[-6.8, 53.6, -2.4]], r: [0.6, 0.32], c: [-8.4, 53.5, -5.8], rx: 6.0, rz: 5.2, h: 3.8, slope: [0.04, 0.03], lobes: [0.96, 0.92, 0.96, 0.94, 1.02, 0.94, 1.02, 0.92], seed: 18 },
    { id: 'Crown', zh: '樹冠', y: 55.0, path: [], r: [0.62, 0.45], c: [-2.0, 57.4, 1.6], rx: 7.2, rz: 6.3, h: 6.4, slope: [-0.03, 0], lobes: [1, 0.93, 1, 0.94, 1.03, 0.92, 1, 0.94], seed: 19 },
  ],
  clump: { r: 3.0, h: 2.7 },       // a pad is a cloud of small domes, each this big (needle tips included)
  needle: 1.95,                    // needle length
};

// ------------------------------------------------------------------ rules shared with the model
export const trunkLine = spline(D.trunk);
/** Trunk parameter at a height (the line always climbs). */
export function trunkAt(y) { let a = 0, b = 1; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (trunkLine(m)[1] < y) a = m; else b = m; } return (a + b) / 2; }
/** Branch centre line from inside the trunk to the pad's entry point: [x, y, z, r] stations. */
export function branchLine(P) {
  const [x, y, z] = trunkLine(trunkAt(P.y)), c = P.c, last = P.path.at(-1) ?? [x, y, z];
  const entry = P.id === 'Crown' ? [lerp(x, c[0], 0.6), c[1] + 0.2, lerp(z, c[2], 0.6)] : [lerp(last[0], c[0], 0.42), lerp(last[1], c[1] + 0.9, 0.55), lerp(last[2], c[2], 0.42)], pts = [[x, y, z], ...P.path, entry];
  return pts.map((p, i) => [...p, lerp(P.r[0], P.r[1], (i / (pts.length - 1)) ** 0.8)]);
}
/** The domes that make up one pad: a ring round the hand-drawn outline, a second tier inside, one or two on top. */
export function clumps(P) {
  const q = rng(P.seed), lobe = spline(P.lobes.map((v) => [v]), true), out = [], { r: R, h: H } = D.clump;
  const put = (a, k) => { // k = 1: touching the outline, 0: middle
    const r = R * q.range(0.86, 1.1), h = Math.min(H * q.range(0.9, 1.1), P.h), o = lobe(a / TAU)[0], dx = Math.cos(a) * (P.rx * o - r) * k, dz = Math.sin(a) * (P.rz * o - r) * k;
    out.push({ c: [P.c[0] + dx, P.c[1] + (P.h - h) * (1 - k * k) + (k > 0.9 ? q.range(0, 0.35) : 0) + dx * P.slope[0] + dz * P.slope[1], P.c[2] + dz], r, h });
  };
  const len = (k) => TAU * k * Math.sqrt(((P.rx - R) ** 2 + (P.rz - R) ** 2) / 2), ring = (k, gap, a0) => { const n = Math.max(3, Math.round(len(k) / gap)); for (let i = 0; i < n; i++) put(a0 + TAU * i / n + q.range(-0.16, 0.16), k); };
  ring(1, R * 1.2, q() * 6); if (P.rx > 6.4) ring(P.h > 6 ? 0.64 : 0.5, R * 1.25, q() * 6); put(0, 0); return out;
}
/** Where the shoots end: points spread over every dome, minus those buried in a neighbour. { p, dir, lit } lit = 0 deep .. 1 on top. */
export function tufts(P, density = 1) {
  const C = clumps(P), q = rng(P.seed + 100), out = [], N = Math.round(17 * density), L = D.needle;
  C.forEach((c, i) => {
    const turn = q() * TAU, core = [c.r - L * 0.78, c.h - L * 0.74];
    for (let j = 0; j < N; j++) {
      const s = lerp(-0.05, 1, ((j + 0.5) / N) ** 1.15), a = turn + j * 2.39996, k = Math.sqrt(Math.max(0, 1 - s * s)), d = [Math.cos(a) * k, Math.max(s, 0.02), Math.sin(a) * k];
      const p = [c.c[0] + d[0] * core[0], c.c[1] + 0.35 + d[1] * core[1], c.c[2] + d[2] * core[0]].map((v) => v + q.range(-0.16, 0.16));
      if (C.some((b, m) => m !== i && p[1] > b.c[1] && ((p[0] - b.c[0]) ** 2 + (p[2] - b.c[2]) ** 2) / (b.r - L * 0.62) ** 2 + ((p[1] - b.c[1]) / (b.h - L * 0.45)) ** 2 < 1)) continue;
      const l = Math.hypot(d[0], s * 0.9 + 0.42, d[2]); // shoots of a pine turn up to the light
      out.push({ p, dir: [d[0] / l, (s * 0.9 + 0.42) / l, d[2] / l], lit: clamp(0.25 + 0.55 * s + 0.35 * (p[1] - P.c[1]) / P.h) });
    }
  });
  return out;
}
/** One surface root: leaves the flare, snakes outward and dives. */
export function rootLine([deg, reach, r, bend]) {
  const b = D.trunk[1], dir = (a, d, y, rad) => [b[0] + Math.cos(a * RAD) * d, y, b[2] + Math.sin(a * RAD) * d, rad];
  return [dir(deg, 1.4, 18.6, r * 1.25), dir(deg + bend * 0.3, 3.8, 17.5, r * 1.12), dir(deg + bend, reach * 0.7, 16.9, r * 0.85), dir(deg + bend * 0.4, reach, 15.9, r * 0.6), dir(deg - bend * 0.2, reach + 2.2, 14.2, r * 0.4)];
}
export const soilY = (x, z) => D.soil.edge + D.soil.mounds.reduce((s, [mx, mz, h, w]) => s + h * Math.exp(-((x - mx) ** 2 + (z - mz) ** 2) / (2 * w * w)), 0);

// ------------------------------------------------------------------ drawing helpers
const TONE = { glazeLit: '#6d97a6', glazeDark: '#1d3a4b', woodDark: '#371a12', woodLit: '#93573d', gravel: '#bdb5a6' }; // shades used only by the drawing
const VIEW = { front: { p: ([x, y, z]) => [x, y], near: ([, , z]) => z }, side: { p: ([x, y, z]) => [z, y], near: ([x]) => -x }, top: { p: ([x, y, z]) => [x, -z], near: ([, y]) => y } };
/** Outline of a tapered limb from stations [x, y, z, r]. */
function limb(stations, p, n = 60) {
  const s = spline(stations), P = s.points(n).map((q) => [...p(q), q[3]]), up = [], dn = [];
  P.forEach(([h, v, r], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; up.push([h + nx * r, v + ny * r]); dn.push([h - nx * r, v - ny * r]); });
  return { out: [...up, ...dn.reverse()], P, side: (i, k) => { const m = up.length; return [lerp(up[i][0], dn[m - 1 - i][0], k), lerp(up[i][1], dn[m - 1 - i][1], k)]; } };
}
const rough = noise(5);

/** The whole tree in one view, painted from back to front. */
function tree(g, view) {
  const { p, near } = VIEW[view], items = [];
  // roots and trunk, with plated bark: rows of irregular plates, narrower towards the edges so that the trunk reads as round
  items.push([view === 'top' ? 20 : 0.2, () => {
    for (const r of D.roots) { const L = limb(rootLine(r).slice(0, 4), p, 24); g.blob(L.out.filter((_, i) => i % 3 === 0), { f: 'bark', w: 1.6 }); if (view !== 'top') for (let i = 6; i < 20; i += 3) g.line([L.side(i, 0.06), L.side(i + 1, 0.34), L.side(i, 0.6)], { s: 'barkDark', w: 0.9 }); }
    const n = 90, L = limb(D.trunk, p, n); g.shape(L.out, { f: 'barkDark', w: 2 });
    if (view === 'top') return;
    const q = rng(view === 'front' ? 3 : 8), rows = 34, edges = range(rows + 1, (i) => Math.round((i / rows) ** 0.86 * (n - 1)));
    for (let i = 0; i < rows; i++) { const cols = i < 22 ? 5 : 4, off = (i % 2) * 0.5; for (let k = -1; k < cols + 1; k++) {
      const f = (t) => 0.5 + 0.5 * Math.sin((clamp((t + off - 0.25) / cols) - 0.5) * Math.PI), a = f(k + 0.07), b = f(k + 0.93); if (b - a < 0.035) continue;
      const i0 = edges[i], i1 = Math.max(edges[i] + 1, edges[i + 1]), mid = (a + b) / 2, j = () => q.range(-0.018, 0.018), S = (ii, kk) => L.side(clamp(ii, 0, n - 1), clamp(kk + j(), 0.03, 0.97));
      g.shape([S(i0, a + 0.02), S(i0, b - 0.03), S(i1, b - 0.01), S(i1, a + 0.01)].map((v, m) => (m % 2 ? v : v)), { f: q() < 0.3 ? 'barkLit' : mid > 0.72 ? '#5c4a3e' : 'bark', s: 'barkDark', w: 1, sil: false });
    } }
    if (view === 'front') { // shari: the bare strip up the front
      const at = (y, deg) => { const t = trunkAt(y), i = Math.round(t * (n - 1)); return L.side(i, clamp(0.5 + 0.5 * Math.cos(deg * RAD), 0.02, 0.98)); }, mid = D.shari;
      g.blob([...mid.map(([y, a, w]) => at(y, a + w)), ...mid.slice().reverse().map(([y, a, w]) => at(y, a - w))], { f: 'dead', s: 'barkDark', w: 1.6, sil: false });
      for (const k of [-0.5, 0, 0.45]) g.curve(mid.slice(1, -1).map(([y, a, w]) => at(y, a + w * k)), { s: '#a2937c', w: 1 });
    }
  }]);
  // jin
  items.push([near(D.jin.path[2]) * 0.2 + (view === 'top' ? 26 : view === 'side' ? 2 : 1), () => {
    const L = limb(D.jin.path.map((a, i) => [...a, D.jin.r[i]]), p, 30); g.blob(L.out.filter((_, i) => i % 2 === 0), { f: 'dead', w: 1.6 });
    for (const k of [0.3, 0.6]) g.curve(range(8, (i) => L.side(2 + i * 3, k)), { s: '#a2937c', w: 1 });
    const [a, b] = [D.jin.path[2], D.jin.path[3]].map(p); g.curve([a, [lerp(a[0], b[0], 0.6), a[1] + 1.4], [b[0] + (view === 'front' ? 0.6 : 0.2), b[1] + 2.6]], { s: 'dead', t: 0.42 });
  }]);
  // branches and pads
  for (const P of D.pads) {
    items.push([near(P.c) - 0.01, () => { const L = limb(branchLine(P), p, 40); g.shape(L.out, { f: 'bark', w: 1.5 }); if (view !== 'top') for (let i = 4; i < 36; i += 4) g.line([L.side(i, 0.15), L.side(i + 1, 0.5), L.side(i, 0.85)], { s: 'barkDark', w: 0.8 }); }]);
    items.push([near(P.c), () => pad(g, P, view)]);
  }
  items.sort((a, b) => a[0] - b[0]).forEach(([, fn]) => fn());
}
/** A pad: dark cloud outline, lit tiers, then fans of needles at the real shoot positions. */
function pad(g, P, view) {
  const { p, near } = VIEW[view], C = clumps(P).sort((a, b) => near(a.c) - near(b.c)), q = rng(P.seed), T = tufts(P);
  const shape = (c, k, dy) => { const [h, v] = p(c.c), n = k > 0.9 ? 16 : 11; return range(n, (i) => { const a = TAU * i / n, w = 1 + 0.05 * rough(h + i * 0.9, v, i); if (view === 'top') return [h + Math.cos(a) * c.r * k * w, v + Math.sin(a) * c.r * k * w]; const s = Math.sin(a); return [h + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.8 * c.r * k * w, v + dy + (s > 0 ? s * c.h * k * w : s * 0.3)]; }); };
  for (const c of C) g.blob(shape(c, 1, 0), { f: 'needleDark', w: 3.4 });
  for (const c of C) { g.blob(shape(c, 0.985, 0), { f: 'needleDark', s: 'none', sil: false }); if (view !== 'top') g.blob(shape(c, 0.8, c.h * 0.22), { f: 'needle', s: 'none', sil: false, o: 0.75 }); else g.blob(shape(c, 0.72, 0), { f: 'needle', s: 'none', sil: false, o: 0.7 }); }
  const seen = T.filter((t) => (view === 'top' ? t.dir[1] > 0.45 : near(t.dir) > -0.25 || t.dir[1] > 0.85)), fans = [[], [], []];
  seen.forEach((t, i) => { if (i % 3 === 2) return; const o = p(t.p), d = p(t.dir), l = Math.hypot(...d), a0 = l > 0.25 ? Math.atan2(d[1], d[0]) : q() * TAU, wide = lerp(3.1, 1.15, clamp(l)), n = 5; for (let k = 0; k < n; k++) { const a = a0 + wide * (k / (n - 1) - 0.5) * 2 * 0.62 + q.range(-0.06, 0.06), L = D.needle * q.range(0.72, 1); fans[t.lit > 0.72 ? 2 : t.lit > 0.45 ? 1 : 0].push(['M', ...o], ['L', o[0] + Math.cos(a) * L, o[1] + Math.sin(a) * L]); } });
  fans.forEach((f, i) => f.length && g.path(f, { s: ['#1d3524', '#5d8045', 'tip'][i], w: [1, 1, 1.1][i] }));
  if (view !== 'top') seen.filter((t, i) => t.lit > 0.8 && i % 9 === 0).forEach((t) => { const o = p(t.p); g.line([[o[0], o[1] + 1.1], [o[0] + 0.1, o[1] + 2.0]], { s: 'candle', w: 3 }); });
}

/** Stand seen from the front or from the side: w = its width in that view. */
function stand(g, w) {
  const S = D.stand, y1 = S.h - S.slab, y2 = y1 - S.waist, half = w / 2 - S.inset;
  // legs: knee out, ankle in, scroll foot out
  g.mirror(() => g.blob([[half - 3.4, y2], [half + 0.4, y2], [half + 0.75, y2 - 1.5], [half - 0.5, 3.4], [half - 0.7, 1.8], [half + 0.6, 0.9], [half + 0.7, 0.02], [half - 1.8, 0.02], [half - 2.6, 1.2], [half - 2.3, 3.0], [half - 2.9, 4.6]], { f: 'wood', w: 1.7 }));
  const ap = y2 - S.apron, m = half - 2.6; // apron with a cloud edge
  g.path([['M', -m, y2], ['L', m, y2], ['L', m, ap - 1.2], ['C', m - 1.4, ap - 1.3, m - 1.5, ap + 0.1, m - 3, ap], ['C', m * 0.5, ap - 0.1, m * 0.45, ap + 0.1, 4.6, ap], ['C', 3.6, ap, 3.6, ap - 0.9, 2.5, ap - 0.8], ['C', 1.4, ap - 0.7, 1.4, ap - 1.5, 0, ap - 1.5], ['C', -1.4, ap - 1.5, -1.4, ap - 0.7, -2.5, ap - 0.8], ['C', -3.6, ap - 0.9, -3.6, ap, -4.6, ap], ['C', -m * 0.45, ap + 0.1, -m * 0.5, ap - 0.1, -m + 3, ap], ['C', -m + 1.5, ap + 0.1, -m + 1.4, ap - 1.3, -m, ap - 1.2], ['Z']], { f: 'wood', w: 1.6 });
  g.mirror(() => { g.curve([[0.3, ap - 0.6], [1.3, ap + 0.1], [2.4, ap + 0.2], [2.9, ap + 0.75], [2.3, ap + 1.15], [1.8, ap + 0.8]], { s: TONE.woodLit, w: 1.6 }); g.curve([[m - 0.6, ap - 0.4], [m - 1.6, ap + 0.7], [m - 2.9, ap + 0.9], [m - 3.3, ap + 0.4], [m - 2.7, ap + 0.15]], { s: TONE.woodLit, w: 1.6 }); });
  g.rect(-half + 0.4, y2, half - 0.4, y1, { f: TONE.woodDark, w: 1.4 });
  g.path([['M', -w / 2 + 0.7, y1], ['L', w / 2 - 0.7, y1], ['C', w / 2 - 0.3, y1 + 0.4, w / 2, y1 + 0.5, w / 2, S.h - 0.55], ['C', w / 2, S.h - 0.1, w / 2 - 0.3, S.h, w / 2 - 0.8, S.h], ['L', -w / 2 + 0.8, S.h], ['C', -w / 2 + 0.3, S.h, -w / 2, S.h - 0.1, -w / 2, S.h - 0.55], ['C', -w / 2, y1 + 0.5, -w / 2 + 0.3, y1 + 0.4, -w / 2 + 0.7, y1], ['Z']], { f: 'wood', w: 1.8 });
  g.line([[-w / 2 + 0.6, S.h - 0.85], [w / 2 - 0.6, S.h - 0.85]], { s: TONE.woodLit, w: 1.2 });
}
/** Pot: cloud feet, leaning wall, belt, rolled lip. */
function pot(g, w) {
  const B = D.pot, p = w / 2, b = p - B.draft, yf = B.y0 + B.foot;
  g.mirror(() => g.path([['M', b - 5.2, yf + 0.2], ['C', b - 4.6, yf - 0.8, b - 3.8, B.y0 + 0.9, b - 3.1, B.y0], ['L', b - 0.5, B.y0], ['C', b, B.y0 + 0.5, b + 0.1, yf - 0.3, b, yf + 0.3], ['Z']], { f: 'clay', w: 1.6 }));
  g.path([['M', -b, yf], ['L', b, yf], ['C', b + 0.5, yf + 1.2, p - 0.9, B.y1 - 2.4, p - 0.75, B.y1 - 1.1], ['L', p, B.y1 - 0.85], ['C', p + 0.2, B.y1 - 0.5, p + 0.1, B.y1, p - 0.4, B.y1], ['L', -p + 0.4, B.y1], ['C', -p - 0.1, B.y1, -p - 0.2, B.y1 - 0.5, -p, B.y1 - 0.85], ['L', -p + 0.75, B.y1 - 1.1], ['C', -p + 0.9, B.y1 - 2.4, -b - 0.5, yf + 1.2, -b, yf], ['Z']], { f: 'glaze', w: 2 });
  g.line([[-p + 0.8, B.y1 - 1.1], [p - 0.8, B.y1 - 1.1]], { s: TONE.glazeDark, w: 2 }); g.line([[-p + 0.2, B.y1 - 0.35], [p - 0.2, B.y1 - 0.35]], { s: TONE.glazeLit, w: 1.6 }); g.line([[-b - 0.35, yf + 0.9], [b + 0.35, yf + 0.9]], { s: TONE.glazeLit, w: 1.4 }); g.line([[-b, yf + 0.25], [b, yf + 0.25]], { s: 'clay', w: 3 });
}
/** Moss, soil and the feature stone above the rim. axis: 'x' for the front view, 'z' for the side. */
function ground(g, axis) {
  const w = (axis === 'x' ? D.pot.w : D.pot.d) / 2 - 1, top = (h) => Math.max(...range(9, (i) => { const o = lerp(-1, 1, i / 8) * ((axis === 'x' ? D.pot.d : D.pot.w) / 2 - 2); return axis === 'x' ? soilY(h, o) : soilY(o, h); })), hs = range(41, (i) => lerp(-w, w, i / 40));
  g.shape([[-w, D.pot.y1 - 0.1], ...hs.map((h, i) => [h, Math.max(D.pot.y1 - 0.1, top(h) + 0.25 * Math.abs(Math.sin(i * 1.3)))]), [w, D.pot.y1 - 0.1]], { f: 'moss', w: 1.4 });
  const s = D.stone, h = axis === 'x' ? s.x : s.z, y = soilY(s.x, s.z) - 0.5; g.shape([[h - s.r, y], [h - s.r * 0.86, y + s.h * 0.45], [h - s.r * 0.3, y + s.h], [h + s.r * 0.35, y + s.h * 0.82], [h + s.r * 0.8, y + s.h * 0.4], [h + s.r, y]], { f: 'stone', w: 1.6 }); g.line([[h - s.r * 0.3, y + s.h], [h - 0.1, y + s.h * 0.4], [h + 0.5, y]], { s: 'barkDark', w: 1 });
}

export default defineSheet({
  id: 'bonsai', title: '黑松盆栽', sub: '模樣木　·　樹與盆高約 55 cm，連花几 64 cm　·　樹冠寬 57 cm　·　盆 40 × 26 cm', unit: 'cm', grid: 5, layout: 'tall',
  bounds: { x: [-27.6, 29.2], y: [0, 63.8], z: [-17.2, 16] },
  palette: [
    { key: 'needleDark', name: '內層針葉', hex: '#28432c' }, { key: 'needle', name: '針葉', hex: '#41653a' }, { key: 'tip', name: '受光的葉尖', hex: '#93a957' }, { key: 'candle', name: '新芽', hex: '#dccb92' },
    { key: 'bark', name: '樹皮', hex: '#75614f' }, { key: 'barkLit', name: '樹皮高處', hex: '#94826d' }, { key: 'barkDark', name: '皮溝', hex: '#2f241d' }, { key: 'dead', name: '神枝與舍利', hex: '#ddd3c1' },
    { key: 'moss', name: '苔', hex: '#71893c' }, { key: 'stone', name: '景石', hex: '#8b8d8a' }, { key: 'glaze', name: '盆 海鼠釉', hex: '#2f566b' }, { key: 'clay', name: '露胎', hex: '#7d4a35' }, { key: 'wood', name: '花几 紅木', hex: '#5a2c1e' },
  ],
  notes: ['樹幹是主角：S 形、下粗上細，粗細不均，根部外張', '九個葉片層層分開，片與片之間要看得到天空', '葉片上緣圓、下緣平；從下面看得到小枝', '枝條從彎的外側長出；最長的落枝往右下垂', '一處神枝、一條舍利，灰白色，只放在下段正面', '盆淺、偏右留白，樹種在左側三分之一處'],
  views: {
    front(g) {
      stand(g, D.stand.w); tree(g, 'front'); ground(g, 'x'); pot(g, D.pot.w);
      g.dim([-27.6, 0], [-27.6, 63.8], '63.8', 2.2).dim([-D.pot.w / 2, 9], [D.pot.w / 2, 9], '盆寬 40', -9 - 2.2).dim([-D.stand.w / 2, 0], [D.stand.w / 2, 0], '花几 47', -4.1);
      g.note([20, 25.8], [21, 20.4], '落枝：下緣平').note([-12.4, 26.2], [-16, 31.5], '神枝').note([-4.4, 22.5], [-16, 20.5], '舍利').note([9.6, 40.6], [19.5, 42.4], '後枝，補深度').note([3.4, 60], [11, 61.2], '樹冠').note([-2.9, 34], [-13, 35.4], '板狀樹皮');
    },
    side(g) {
      stand(g, D.stand.d); tree(g, 'side'); ground(g, 'z'); pot(g, D.pot.d);
      g.dim([-D.pot.d / 2, 9], [D.pot.d / 2, 9], '盆深 26', -9 - 2.2).dim([-D.stand.d / 2, 0], [D.stand.d / 2, 0], '花几 32', -4.1).dim([16.4, 9], [16.4, 16], '7', -2);
      g.note([10, 53], [13, 58.5], '前枝').note([-13.6, 40.4], [-14.5, 48], '後枝').note([5.4, 26.5], [11, 31.4], '神枝朝左前');
    },
    top(g) {
      const S = D.stand, B = D.pot, r = B.corner; g.rect(-S.w / 2, -S.d / 2, S.w / 2, S.d / 2, { f: 'wood', w: 2 }, 1.2); g.rect(-S.w / 2 + 2.4, -S.d / 2 + 2.4, S.w / 2 - 2.4, S.d / 2 - 2.4, { s: TONE.woodLit, w: 1.4 }, 0.6); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.line([[a * (S.w / 2 - 0.4), b * (S.d / 2 - 0.4)], [a * (S.w / 2 - 2.5), b * (S.d / 2 - 2.5)]], { s: TONE.woodDark, w: 1.4 });
      g.rect(-B.w / 2, -B.d / 2, B.w / 2, B.d / 2, { f: 'glaze', w: 2 }, r); g.rect(-B.w / 2 + B.wall, -B.d / 2 + B.wall, B.w / 2 - B.wall, B.d / 2 - B.wall, { f: 'moss', w: 1.6 }, r - 1);
      const q = rng(4); for (let i = 0; i < 90; i++) { const x = q.range(-18, 18), z = q.range(-11, 11); if (Math.abs(x) < 15 && Math.abs(z) < 8.6) continue; g.circle(x, z, q.range(0.2, 0.42), { f: TONE.gravel, s: 'barkDark', w: 0.6, sil: false }); }
      g.blob(range(9, (i) => [D.stone.x + Math.cos(i / 9 * TAU) * D.stone.r * (1 + 0.12 * Math.sin(i * 5)), -D.stone.z + Math.sin(i / 9 * TAU) * D.stone.r * 0.8]), { f: 'stone', w: 1.4 });
      tree(g, 'top'); g.dim([-27.6, 17.4], [29.1, 17.4], '樹冠寬 56.7', 1.8).note([-21, -14.6], [-14, -19.4], '花几 47 × 32').note([14, -11], [17, -19.5], '盆緣與碎石');
    },
  },
});
