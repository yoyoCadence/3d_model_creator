// Eleven leaflets, no three.js. Each is a sheet with a closed shape and an open one; its strips keep their length on the way.
// Control points in a small grid move the skin; the strings of the two big valves run from the leaflet edge to the papillary muscles.
import { RING, PAP, cav, dot, sub, add, unit, cross, clamp, lerp, range, RAD } from './size.js';
const { sin, cos, abs, hypot, PI, sqrt, max, min } = Math;
/** Local frame of a ring: x towards `to`, z with the blood. */
const frame = (k, to) => { const { p, n, r } = RING[k], d = sub(to, p), x = unit(add(d, n, -dot(d, n))), y = cross(n, x); return { p, n, r, x, y, at: (a, b, c) => [0, 1, 2].map((i) => p[i] + x[i] * a + y[i] * b + n[i] * c) }; };
export const FR = { mit: frame('mit', RING.aor.p), tri: frame('tri', [6, -10, 8]), aor: frame('aor', [-10, 24, 20]), pul: frame('pul', [15, 30, -10]) };
const CAV = { mit: (p) => max(min(cav.lv(...p), cav.la(...p))), tri: (p) => min(cav.rv(...p), cav.ra(...p)), aor: (p) => min(cav.aor(...p), cav.lv(...p)), pul: (p) => min(cav.pul(...p), cav.rv(...p)) };
/** Distance from the axis of a ring to the wall. */
export const wall = (k, phi, h) => { const f = FR[k], a = cos(phi), b = sin(phi); let r = f.r * 0.6; for (let i = 0; i < 40; i++) { const d = -CAV[k](f.at(a * r, b * r, h)); if (d < 0.03 || r > f.r * 1.45) break; r += max(0.05, d * 0.7); } return min(r, f.r * 1.45); };
const NU = 7, V = { flap: [0, 0.42, 0.78, 1], cusp: [0, 0.4, 0.75, 1] };
export const LEAFS = [
  { k: 'mit', name: 'A2', kind: 'flap', a: -64, b: 64, lap: 5.5, paps: ['m2', 'm1'] }, { k: 'mit', name: 'P2', kind: 'flap', a: 64, b: 296, lap: 5, paps: ['m1', 'm2'], loose: true },
  { k: 'tri', name: 'S', kind: 'flap', a: -60, b: 60, lap: 3.5, paps: ['t3', 't1'] }, { k: 'tri', name: 'A', kind: 'flap', a: 60, b: 180, lap: 5, paps: ['t1', 't1'] }, { k: 'tri', name: 'P', kind: 'flap', a: 180, b: 300, lap: 4, paps: ['t2', 't2'] },
  ...['aor', 'pul'].flatMap((k) => [0, 1, 2].map((i) => ({ k, name: 'LRN'[i], kind: 'cusp', a: i * 120 - 60, b: i * 120 + 60, lap: 2.2 }))),
];
const RISE = 13;                                                                               // height of the posts between two cusps
/** Closed shape. u along the ring 0..1, v from the wall to the free edge 0..1, in ring coordinates. */
function shut(L, u, v) {
  const f = FR[L.k], w = 2 * u - 1, s = abs(w), phi = lerp(L.a, L.b, u) * RAD, vv = V[L.kind], bend = vv[2], A0 = (L.kind === 'cusp' ? RISE * s ** 1.7 : 0), R = L.rim[Math.round(u * 24)] ?? f.r, A = [R * cos(phi), R * sin(phi), A0], g = 0.45 * (1 - s ** 6);
  let E; if (L.k === 'mit') { const q = 64 * RAD, m = f.r, t = L.name === 'A2' ? u : 1 - u, c = t * 2 - 1, yy = c * m * sin(q), xx = lerp(-0.3 * m, m * cos(q), c * c); E = [xx + (L.name === 'A2' ? g : -g), yy, 4.5 * (1 - c * c) + 0.6]; }
  else { const ray = (w < 0 ? L.a : L.b) * RAD, m = (lerp(L.a, L.b, 0.5)) * RAD, r = f.r * s; E = [r * cos(ray) + g * cos(m), r * sin(ray) + g * sin(m), L.kind === 'cusp' ? RISE * lerp(0.62, 1, s ** 1.5) : 5 * (1 - s * s) + 0.6]; }
  const tip = [E[0], E[1], E[2] + (L.kind === 'cusp' ? 1.0 : 1) * L.lap * (1 - s ** 3)];
  if (v >= bend) { const t = (v - bend) / (1 - bend); return E.map((q, i) => lerp(q, tip[i], t)); }
  const t = v / bend, bulge = sin(PI * t) * (1 - s ** 2.5); return A.map((q, i) => lerp(q, E[i], t) + (i === 2 ? (L.kind === 'cusp' ? -3.6 : -1.7) * bulge : 0));
}
/** Direction each strip wants to take when the valve is wide open. */
const wide = (L, u, v) => { const f = FR[L.k], phi = lerp(L.a, L.b, u) * RAD, R = L.rim[Math.round(u * 24)], s = abs(2 * u - 1); if (L.kind === 'cusp') { const r = lerp(R, f.r * 0.93, v); return [r * cos(phi), r * sin(phi), RISE * s ** 1.7 + L.len[Math.round(u * 24)] * v]; } const len = L.len[Math.round(u * 24)], r = lerp(R, L.k === 'tri' && L.name === 'S' ? 9.6 : L.k === 'mit' ? (L.loose ? 10.4 : 11.6) : 12.4, L.loose ? v ** 0.6 : v); return [r * cos(phi), r * sin(phi), len * v]; };
for (const L of LEAFS) { L.rim = range(25, (i) => { const u = i / 24, s = abs(2 * u - 1); return min(wall(L.k, lerp(L.a, L.b, u) * RAD, L.kind === 'cusp' ? RISE * s ** 1.7 : 0), FR[L.k].r * 1.3) + 0.4; }); L.len = range(25, (i) => { let d = 0, p = shut(L, i / 24, 0); for (let k = 1; k <= 12; k++) { const q = shut(L, i / 24, k / 12); d += hypot(...sub(q, p)); p = q; } return d; }); }
const HU = (i) => i / (NU - 1);
/** Control points [column][row] in ring coordinates. open 0..1; flail 0..1 throws the middle of the loose leaflet back into the atrium. */
export function control(L, open, flail = 0) {
  const vv = V[L.kind]; return range(NU, (i) => { const u = i === 0 ? 0.012 : i === NU - 1 ? 0.988 : HU(i), C = vv.map((v) => shut(L, u, v)); if (flail > 0 && L.loose) { const q = flail * max(0, 1 - ((u - 0.5) / 0.36) ** 2); if (q > 0) for (let k = 1; k < 4; k++) { const up = [0, 0.35, 0.8, 1][k]; C[k] = [lerp(C[k][0], C[k][0] - 1.5 * up * q, 1), C[k][1], C[k][2] - q * up * (k === 3 ? 19 : 12)]; } }
    const O = vv.map((v) => wide(L, u, v)), P = [C[0]]; for (let k = 1; k < 4; k++) { const long = L.length?.[i]?.[k] ?? hypot(...sub(C[k], C[k - 1])), d = [0, 1, 2].map((q) => lerp(C[k][q] - C[k - 1][q], O[k][q] - O[k - 1][q], open)), l = hypot(...d) || 1; P.push(P[k - 1].map((q, j) => q + d[j] / l * long)); } return P; });
}
for (const L of LEAFS) L.length = range(NU, (i) => range(4, (k) => { if (!k) return 0; const u = i === 0 ? 0.012 : i === NU - 1 ? 0.988 : HU(i), a = shut(L, u, V[L.kind][k - 1]), b = shut(L, u, V[L.kind][k]); return hypot(...sub(b, a)); }));
export const world = (L, p) => FR[L.k].at(...p);
/** Strings: leaflet, column, row, which muscle. Their length is the distance with the valve closed. */
export const STRINGS = LEAFS.flatMap((L, l) => (L.kind === 'flap' ? range(5, (i) => i + 1).flatMap((i) => [3, 2].filter((r) => r === 3 || i % 2 === 0).map((row) => { const pap = L.paps[i < 3 ? 0 : i > 3 ? 1 : (row === 3 ? 0 : 1)], tip = PAP[pap].tip, end = world(L, control(L, 0)[i][row]); const spread = [((i * 7 + row * 3) % 5 - 2) * 0.55, 0.6 + ((i * 3 + row) % 3) * 0.4, ((i * 5 + row * 2) % 5 - 2) * 0.55]; const root = add(tip, spread); return { l, i, row, pap, root, len: hypot(...sub(end, root)), torn: !!L.loose && i >= 2 && i <= 4 }; })) : []));
export { NU, V, shut, wide };
void sqrt; void clamp;
