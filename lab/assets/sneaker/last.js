// The shoe last: ONE surface that everything on the upper is laid on. Both sheet.js (to project panel edges into the three
// views) and model.js (to cut and offset the leather) use it, so a line on the drawing and an edge on the model are the same line.
//
// It is a loft of girth sections, the way real lasts are measured: every section is a flat ring through a point T on the ridge
// (toe front -> vamp -> instep -> front of the ankle) and a point B on the underside (feather line -> back of the heel). The
// planes fan out at both ends, level at the toe, upright at the ball, level again at the collar, so neither toe nor heel has a pole.
//
// Chart: p = [u, v].  u 0..1 from the toe to above the collar.  v = 0 on the ridge, +1 at B going round the lateral side (+x),
// -1 at B going round the medial side.  |v| > 1 carries on round the heel onto the other side.
import { spline, table, clamp, lerp } from '../../kit/geo.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((x) => x / l); }, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const vec = { sub, add, dot, cross };

/** Sole edge in plan, evenly sampled, and the heights that depend on z. */
export function makeSole(D) {
  const f = spline(D.outline, true), pts = f.points(280), floor = table(D.floor), wall = table(D.wall);
  const reach = (z, side) => { let best = null; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] - z) * (b[1] - z) > 0 || a[1] === b[1]) continue; const x = lerp(a[0], b[0], (z - a[1]) / (b[1] - a[1])); if (best === null || (x - best) * side > 0) best = x; } return best; };
  return { pts, floor, wall, reach };
}

/** The maker's mark: a flame with one inner tongue, about 18 wide and 22 high, standing on 0. */
export const MARK = [[0, 0], [5, 0.6], [8.4, 4], [9, 8.4], [6.6, 13.4], [6.4, 17.6], [3.6, 15.4], [2.2, 12.6], [0.6, 17], [-0.6, 22], [-4.8, 17], [-8, 11], [-9, 6.4], [-6.6, 2], [-3, 0.2]];

export function makeLast(D) {
  const sole = makeSole(D), NU = 200, NV = 60, R = 90;
  // where the upper meets the sole, in plan: the sole edge moved in by the thickness of the side wall
  const foot = (z, s) => { const k = D.wallThick, a = sole.reach(clamp(z * (1 + k / 150), -149.5, 149.5), s); return a === null ? 1 : a - s * k; };
  // Just above the sole the upper is drawn in, so that it goes down INSIDE the lip whatever the table says. Moves a point back towards the middle of the plan
  function drawIn(p) {
    const h = p[1] - sole.wall(p[2]) + 1; if (h > 7) return p; const O = sole.pts; let best = Infinity, q = null, m = null, inside = false;
    for (let i = 0, j = O.length - 1; i < O.length; j = i++) { const a = O[j], b = O[i], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((p[0] - a[0]) * dx + (p[2] - a[1]) * dz) / (dx * dx + dz * dz)), e = Math.hypot(p[0] - a[0] - dx * t, p[2] - a[1] - dz * t); if (e < best) { best = e; q = [a[0] + dx * t, a[1] + dz * t]; const l = Math.hypot(dx, dz); m = [-dz / l, dx / l]; } if ((a[1] > p[2]) !== (b[1] > p[2]) && p[0] < (b[0] - a[0]) * (p[2] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside; }
    const over = (inside ? -best : best) + D.wallThick + 1.1 - 0.95 * Math.max(0, h), push = over < -1.5 ? 0 : over > 1.5 ? over : (over + 1.5) ** 2 / 6; if (!push) return p;
    const c = [0, clamp(p[2], -100, 100)], k = (c[0] - q[0]) * m[0] + (c[1] - q[1]) * m[1] > 0 ? 1 : -1; return [p[0] + m[0] * k * push, p[1], p[2] + m[1] * k * push];
  }
  const row = spline(D.last.map((r) => [r.t[0], r.t[1], r.b[0], r.b[1] ?? sole.wall(r.b[0]) - D.tuck, r.w[0], r.w[1], r.m, r.p, r.x, r.b[1] === null ? 1 : 0]));
  /** One girth half: points from T to B, evenly spaced by length. */
  function half(t, s) {
    const [tz, ty, bz, by, wl, wm, m, p, rx, onSole] = row(t), W = s > 0 ? wl : wm, end = lerp(0.6, foot(bz, s), clamp(onSole)), xb = s > 0 ? Math.max(end, 0.6) : Math.min(end, 0.6), raw = [];
    for (let i = 0; i <= R; i++) {
      const top = i <= R * 0.62, a = top ? i / (R * 0.62) * Math.PI / 2 : (i - R * 0.62) / (R * 0.38) * Math.PI / 2;
      const w = top ? m * (1 - Math.cos(a) ** (2 / p)) : m + (1 - m) * Math.sin(a) ** (2 / 2.3), x = top ? rx + (W - rx) * Math.sin(a) ** (2 / p) : xb + (W - xb) * Math.cos(a) ** (2 / 2.3);
      raw.push(drawIn([x, lerp(ty, by, w), lerp(tz, bz, w)]));
    }
    const L = [0]; for (let i = 1; i <= R; i++) L.push(L[i - 1] + dist(raw[i], raw[i - 1])); let k = 0;
    return { L: L[R], pts: Array.from({ length: NV + 1 }, (_, j) => { const q = L[R] * j / NV; while (k < R - 1 && L[k + 1] < q) k++; const f = (q - L[k]) / (L[k + 1] - L[k] || 1); return raw[k].map((v, c) => lerp(v, raw[k + 1][c], clamp(f))); }) };
  }
  // even out u by length along the side of the shoe
  const probe = Array.from({ length: 401 }, (_, i) => [half(i / 400, 1).pts, half(i / 400, -1).pts]), S0 = [0];
  for (let i = 1; i <= 400; i++) S0.push(S0[i - 1] + [15, 30, 45].reduce((q, j) => q + dist(probe[i][0][j], probe[i - 1][0][j]) + dist(probe[i][1][j], probe[i - 1][1][j]), 0) / 6);
  const LU = S0[400], tOf = (u) => { const q = u * LU; let i = 0; while (i < 399 && S0[i + 1] < q) i++; return (i + clamp((q - S0[i]) / (S0[i + 1] - S0[i]))) / 400; };
  const G = [], A = [], ridge = [], closed = [];
  for (let i = 0; i <= NU; i++) { const t = tOf(i / NU), a = half(t, 1), b = half(t, -1); G.push([...b.pts.slice(1).reverse(), ...a.pts]); A.push([b.L, a.L]); ridge.push(a.pts[0]); closed.push(dist(a.pts[NV], b.pts[NV]) < 1.5); }

  // ---- the surface: bicubic over the stored rings
  const cell = (i, j) => {
    if (i < 0) { const a = cell(0, j), b = cell(1, j); return a.map((v, k) => 2 * v - b[k]); } if (i > NU) { const a = cell(NU, j), b = cell(NU - 1, j); return a.map((v, k) => 2 * v - b[k]); }
    const r = G[i], n = 2 * NV; if (j >= 0 && j <= n) return r[j]; if (closed[i]) return r[(j + n) % n];
    const [a, b] = j < 0 ? [r[0], r[1]] : [r[n], r[n - 1]]; return a.map((v, k) => 2 * v - b[k]); // open at the bottom: run on straight
  };
  const h = (t) => [(-t + 2 * t * t - t * t * t) / 2, (2 - 5 * t * t + 3 * t * t * t) / 2, (t + 4 * t * t - 3 * t * t * t) / 2, (t * t * t - t * t) / 2];
  function S(p) {
    let v = p[1]; if (v > 1 + 1e-9) v -= 2; else if (v < -1 - 1e-9) v += 2;
    const x = clamp(p[0]) * NU, y = (v + 1) * NV, i = Math.min(NU - 1, Math.floor(x)), j = Math.min(2 * NV - 1, Math.floor(y)), a = h(x - i), b = h(y - j), o = [0, 0, 0];
    for (let q = 0; q < 4; q++) for (let r = 0; r < 4; r++) { const c = cell(i + q - 1, j + r - 1), w = a[q] * b[r]; o[0] += c[0] * w; o[1] += c[1] * w; o[2] += c[2] * w; }
    return o;
  }
  /** Length of a girth half at u, on the side of v. */
  const girth = (u, side = 1) => { const x = clamp(u) * NU, i = Math.min(NU - 1, Math.floor(x)), k = side < 0 ? 0 : 1; return lerp(A[i][k], A[i + 1][k], x - i); };
  /** Tangents (per unit of u and v) and the outward normal. */
  function frame(p) {
    const e = 0.0015, f = 0.006, a = clamp(p[0], e, 1 - e), v = p[1] > 1 ? p[1] - 2 : p[1] < -1 ? p[1] + 2 : p[1], shut = closed[Math.round(a * NU)], hi = shut ? v + f : Math.min(1, v + f), lo = shut ? v - f : Math.max(-1, v - f);
    const du = sub(S([a + e, v]), S([a - e, v])).map((x) => x / (2 * e)), dv = sub(S([p[0], hi]), S([p[0], lo])).map((x) => x / (hi - lo)); return { du, dv, n: unit(cross(dv, du)) };
  }
  /** Point lifted off the surface. */
  const lift = (p, o) => (o ? add(S(p), frame(p).n, o) : S(p));
  /** Moves a chart point by a 3D step that lies in the surface. */
  function walk(p, step) { const { du, dv } = frame(p), a = dot(du, du), b = dot(du, dv), c = dot(dv, dv), e = dot(du, step), f = dot(dv, step), d = a * c - b * b || 1; return [p[0] + (e * c - f * b) / d, p[1] + (a * f - b * e) / d]; }

  // ---- from the drawing onto the surface
  const segs = G.map((r) => [r[NV], [(r[0][0] + r[2 * NV][0]) / 2, (r[0][1] + r[2 * NV][1]) / 2, (r[0][2] + r[2 * NV][2]) / 2]]);
  /** Chart point under [z, y] of the side view, on side s (+1 lateral, -1 medial). */
  function onSide([z, y], s) {
    const f = (i) => { const [T, B] = segs[i]; return (B[2] - T[2]) * (y - T[1]) - (B[1] - T[1]) * (z - T[2]); }; let hit = null;
    for (let i = 0; i < NU; i++) { const a = f(i), b = f(i + 1); if (a * b <= 0 && a !== b) { const k = a / (a - b), T = segs[i][0].map((q, c) => lerp(q, segs[i + 1][0][c], k)), B = segs[i][1].map((q, c) => lerp(q, segs[i + 1][1][c], k)), w = ((z - T[2]) * (B[2] - T[2]) + (y - T[1]) * (B[1] - T[1])) / ((B[2] - T[2]) ** 2 + (B[1] - T[1]) ** 2); if (w > -0.35 && w < 1.35 && (!hit || Math.abs(w - 0.5) < Math.abs(hit[1] - 0.5))) hit = [(i + k) / NU, w]; } }
    if (!hit) throw new Error(`side point ${z},${y} is off the last`);
    const [u, w] = hit, T = S([u, 0]), B = S([u, 0.99999 * s]), B2 = S([u, -0.99999 * s]), Lz = (B[2] + B2[2]) / 2 - T[2], Ly = (B[1] + B2[1]) / 2 - T[1], q = Lz * Lz + Ly * Ly; let a = 0, b = 1;
    for (let k = 0; k < 26; k++) { const c = (a + b) / 2, P = S([u, s * c]); if (((P[2] - T[2]) * Lz + (P[1] - T[1]) * Ly) / q < w) a = c; else b = c; } return [u, s * (a + b) / 2];
  }
  /** Chart point on the ridge at height y (rising from the toe). */
  const onRidge = (y) => { let i = 0; while (i < NU - 1 && ridge[i + 1][1] < y) i++; return clamp((i + (y - ridge[i][1]) / (ridge[i + 1][1] - ridge[i][1])) / NU); };
  const run = [0]; for (let i = 1; i <= NU; i++) run.push(run[i - 1] + dist(ridge[i], ridge[i - 1]));
  /** Chart u after going mm along the ridge from u (positive = up towards the collar). */
  const along = (u, mm) => { const x = clamp(u) * NU, i = Math.min(NU - 1, Math.floor(x)), q = lerp(run[i], run[i + 1], x - i) + mm; let k = 0; while (k < NU - 1 && run[k + 1] < q) k++; return clamp((k + (q - run[k]) / (run[k + 1] - run[k])) / NU); };
  /** Chart v of the widest point of the girth at u: the edge of what can be seen from straight above, or from behind. */
  const widest = Array.from({ length: NU + 1 }, (_, i) => [-1, 1].map((s) => { let b = 0, x = -1; for (let j = 0; j <= NV; j++) { const q = G[i][NV + s * j][0] * s; if (q > x) { x = q; b = j / NV; } } return b; })), brim = (u, s) => widest[Math.round(clamp(u) * NU)][s < 0 ? 0 : 1];
  /** Chart point mm away from the ridge, at the height y of the ridge. */
  const fromRidge = (y, mm) => { const u = onRidge(y); return [u, mm / girth(u, mm)]; };
  /** Where the underside line passes z (on the sole) or, up the heel, the height y. */
  const onFeather = (z) => { let i = 0; while (i < NU - 1 && segs[i + 1][1][2] > z) i++; return clamp((i + (segs[i][1][2] - z) / (segs[i][1][2] - segs[i + 1][1][2])) / NU); };
  const onHeel = (y) => { let i = NU; while (i > 1 && segs[i - 1][1][1] > y) i--; return clamp((i - 1 + (y - segs[i - 1][1][1]) / (segs[i][1][1] - segs[i - 1][1][1])) / NU); };
  /** A flat picture of the chart, about true to size in mm: for triangulating and for texture coordinates. */
  const flat = (p) => { const v = p[1] < 0 ? p[1] : Math.min(p[1], 1), over = p[1] > 1 ? p[1] - 1 : 0; return [p[0] * LU, v * girth(p[0], v) + over * girth(p[0], -1)]; };
  return { S, frame, lift, walk, girth, along, brim, onSide, onRidge, fromRidge, onFeather, onHeel, flat, sole, LU, NU, ridge, back: segs.map((q) => q[1]) };
}

// ------------------------------------------------------------------ pattern pieces: outlines in the chart
// A piece is a closed ring of named edges: { pts: [p…], stitch: rows of thread (0, 1, 2) }.
const curve = (pts, n = 40) => spline(pts).points(n), rev = (e) => ({ ...e, pts: e.pts.slice().reverse() }), other = (e) => ({ ...e, pts: e.pts.map(([u, v]) => [u, -v]) });
export function cutPatterns(L, D) {
  const P = D.pieces, out = {}, side = (pts, s, n = 48) => curve(pts, n).map((q) => L.onSide(q, s)), foot = (u0, u1, v, n = 40) => ({ pts: Array.from({ length: n }, (_, i) => [lerp(u0, u1, i / (n - 1)), v]), stitch: 0 });
  // throat and eyestay: read as distance from the ridge, because the side view squashes everything near it
  const throat = (rows, s) => curve(rows, 60).map(([y, mm]) => L.fromRidge(y, s * mm));
  const topAt = (s) => side(P.collarTop, s, 90), clip = (line, s, mm) => line.filter(([u, v]) => Math.abs(v) * L.girth(u, s) >= mm); // collar edge, back to front, as far as mm from the ridge
  const inner = { pts: throat(P.throat, 1), stitch: 1 }, gapTop = P.throat[P.throat.length - 1][1], outerTop = P.eyestay[P.eyestay.length - 1][1];
  const heelU = topAt(1)[0][0];

  const top = { pts: clip(topAt(1), 1, gapTop), stitch: 0 };
  // stop the throat edge where it meets the collar edge
  const endU = top.pts[top.pts.length - 1][0], inTo = (e) => ({ ...e, pts: [...e.pts.filter(([u]) => u < endU - 0.004)] }), thr = inTo(inner);
  // In the chart the toe has two square corners at [0, ±1], but on the shoe the sole line runs straight through them. Cut them off: nothing is lost, and the inset never has to work where both tangents point the same way
  const TOE = [0.055, 0.8], bevel = (s) => [[TOE[0], s], [TOE[0] * 0.5, s * (1 + TOE[1]) / 2], [0, s * TOE[1]]], toe = { pts: [...bevel(-1), ...Array.from({ length: 58 }, (_, i) => [0, TOE[1] * (-1 + 2 * (i + 1) / 59)]), ...bevel(1).reverse()], stitch: 0 };
  out.base = [toe, foot(TOE[0], heelU, 1, 150), top, rev(thr), other(thr), rev(other(top)), foot(heelU, TOE[0], -1, 150)];

  const tg = P.toeGuard, tgEdge = (s) => ({ pts: side(tg, s), stitch: 2 }), a = tgEdge(1), b = tgEdge(-1), ua = a.pts[a.pts.length - 1][0], ub = b.pts[b.pts.length - 1][0];
  out.toeGuard = [a, foot(ua, TOE[0], 1), rev(toe), foot(TOE[0], ub, -1), rev(b)];

  // round the heel: v runs through 1 onto the other side. A slit along the underside keeps the two feather edges apart
  const wrap = (e) => ({ ...e, pts: e.pts.map(([u, v]) => [u, 2 + v]) }), slit = 0.035, uc = L.onHeel(L.sole.wall(-146) - 8);
  const heel = (pts, n) => { const l = { pts: side(pts, 1, n), stitch: n }, m = wrap({ pts: side(pts, -1, n), stitch: n }); return [l, m]; };
  { const [l, m] = heel(P.heelCounter, 60), u0 = l.pts[0][0], u1 = m.pts[0][0]; l.stitch = m.stitch = 2; out.heelCounter = [l, rev(m), foot(u1, uc, 1 + slit), foot(uc, u0, 1 - slit)]; }
  { const [l, m] = heel(P.ankleLow, 60), [c, d] = heel(P.ankleHigh, 60); l.stitch = m.stitch = 1; c.stitch = d.stitch = 2; const end = (x, y) => ({ pts: curve([x, y], 12), stitch: 0 }); out.ankle = [l, rev(m), end(m.pts[0], d.pts[0]), d, rev(c), end(c.pts[0], l.pts[0])]; }
  { const y0 = P.backStrip.y[0], y1 = P.backStrip.y[1], w = P.backStrip.w, at = (y, k) => { const u = L.onHeel(y); return [u, 1 + k * lerp(w[0], w[1], (y - y0) / (y1 - y0)) / 2 / L.girth(u, 1)]; }, ys = Array.from({ length: 30 }, (_, i) => lerp(y0, y1, i / 29)); out.backStrip = [{ pts: ys.map((y) => at(y, -1)), stitch: 1 }, { pts: [at(y1, -1), at(y1, 0), at(y1, 1)], stitch: 0 }, { pts: ys.map((y) => at(y, 1)).reverse(), stitch: 1 }, { pts: [at(y0, 1), at(y0, 0), at(y0, -1)], stitch: 1 }]; }

  { const t = { pts: clip(topAt(1), 1, gapTop).filter(([u, v]) => v * L.girth(u, 1) <= outerTop), stitch: 1 }, uo = t.pts[0][0] - 0.004, o = { pts: throat(P.eyestay, 1).filter(([u]) => u < uo), stitch: 2 }; out.eyestay = [o, t, rev(thr), other(thr), rev(other(t)), rev(other(o))]; out.eyestay[2].stitch = out.eyestay[3].stitch = 1; }
  { const M = D.heelMark, k = M.h / 22; out.heelMark = [{ pts: spline(MARK, true).points(80).map(([a, b]) => { const u = L.onHeel(M.y + b * k); return [u, 1 - a * k / L.girth(u, 1)]; }), stitch: 0 }]; }
  for (const s of [1, -1]) {
    const f = P.flame.map((g, i) => ({ pts: side(g, s, 34), stitch: 1 })), z0 = P.flame[0][0][0], last = P.flame[P.flame.length - 1], z1 = last[last.length - 1][0];
    out[s > 0 ? 'flameL' : 'flameM'] = [...f, { pts: Array.from({ length: 24 }, (_, i) => [L.onFeather(lerp(z1, z0, i / 23)), s * 0.985]), stitch: 0 }];
  }
  return out;
}
/** Places that several parts share: eyelets, laces, bow, tongue, perforations. All in the chart, lift in mm off the last. */
export function fittings(L, D) {
  const r = D.pieces.throat, gap = table([[60, 0], ...r.slice(1)]), vamp = L.onRidge(r[0][0]), E = D.eyelets;
  const at = (u, mm) => [u, mm / L.girth(u, mm || 1)], base = L.onRidge(E.y[0]), top = L.onRidge(E.y[1]);
  let span = 0; while (L.along(base, span) < top - 1e-4 && span < 300) span += 0.25;
  const eye = Array.from({ length: E.n }, (_, i) => { const u = L.along(base, span * i / (E.n - 1)), y = L.S([u, 0])[1]; return [1, -1].map((s) => at(u, s * (gap(y) + E.in))); });
  const knot = L.along(vamp, D.bow.at), bow = Object.fromEntries(['loopL', 'loopM', 'endL', 'endM'].map((k) => [k, D.bow[k].map(([d, mm, o]) => ({ p: at(L.along(knot, d), mm), o }))]));
  const perf = [], P = D.perf, front = L.onRidge(D.pieces.eyestay[0][0]);
  for (let i = 0; i < P.rows; i++) { const u = L.along(front, -(P.from + i * P.pitch)), half = lerp(P.half[0], P.half[1], i / (P.rows - 1)) * (1 - (i / (P.rows - 1)) ** 4 * 0.4); for (let k = -20; k <= 20; k++) { const mm = (k + (i % 2) / 2) * P.pitch * 1.08; if (Math.abs(mm) <= half) perf.push(at(u, mm)); } }
  return { gap, vamp, eye, knot, bow, perf, at };
}
/** All the points of a piece in order. */
export const ringOf = (edges) => edges.flatMap((e) => e.pts);
/** Which way to step off the outline to get inside the piece: +1 along (normal x direction of travel), or -1. */
export const handOf = (L, edges) => { const P = ringOf(edges).map(L.flat); return -Math.sign(P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)); };
