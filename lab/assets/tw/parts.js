// Shape helpers for the thermowell: lathe texture coordinates, one-piece threads, TIG beads, the pipe with a window, stamped letters, beam frequency.
import * as K from '../../kit/index.js';
import { D } from './sheet.js';
const { range, lathe, surface, merge, xf, eng, THREE, TAU, RAD } = K;

export const NPT = { p: 1.814, h: 1.35, taper: 1 / 32 }; // 1/2 NPT: pitch, thread height, radius change per mm

/** Colour that shows where the section view cuts this mesh. */
const cutMats = new WeakMap(); // the stage keeps one cut colour per material, so every other colour needs its own copy of the material
export const cut = (m, color) => { m.userData.cut = color; const by = cutMats.get(m.material) ?? { first: color }; cutMats.set(m.material, by); if (by.first !== color) m.material = by[color] ??= m.material.clone(); return m; };
/** Extra points on long straight runs of a profile, so that bones have something to bend. */
export const divide = (p, step) => p.flatMap((a, i) => { const b = p[i + 1]; if (!b) return [a]; const k = Math.max(1, Math.ceil(Math.abs(b[1] - a[1]) / step)); return range(k, (j) => [K.lerp(a[0], b[0], j / k), K.lerp(a[1], b[1], j / k)]); });
/** Texture coordinates for lathe marks: once round = u, along the profile = v (mm per tile). */
export function turned(g, tile = 24) { const p = g.attributes.position, t = g.attributes.uv; for (let i = 0; i < p.count; i++) t.setXY(i, t.getY(i), (p.getY(i) + Math.hypot(p.getX(i), p.getZ(i))) / tile); return g; }
/** Splits a geometry by a test on the middle of each triangle: [passes, rest]. */
export function split(g, test) {
  const p = g.attributes.position, x = g.index.array, a = [], b = [];
  for (let k = 0; k < x.length; k += 3) (test([0, 1, 2].map((j) => (p.getComponent(x[k], j) + p.getComponent(x[k + 1], j) + p.getComponent(x[k + 2], j)) / 3)) ? a : b).push(x[k], x[k + 1], x[k + 2]);
  return [a, b].map((list) => { const o = g.clone(); o.setIndex(list); return o; });
}
/** Turns an open skin round if it faces away from the direction dir(point) asks for. */
export function facing(g, dir) {
  const p = g.attributes.position, n = g.attributes.normal, i = g.index.array; let s = 0;
  for (let k = 0; k < p.count; k++) { const d = dir([p.getX(k), p.getY(k), p.getZ(k)]); s += d[0] * n.getX(k) + d[1] * n.getY(k) + d[2] * n.getZ(k); }
  if (s < 0) { for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]; for (let k = 0; k < n.array.length; k++) n.array[k] *= -1; } return g;
}
const outward = ([x, , z]) => [x, 0, z];

/** Saw-tooth profile of a tapered pipe thread, from the open end inwards. r0: major radius at the mouth. clear: makes the male part a little smaller. */
export const nptRows = (r0, y0, turns, clear = 0) => range(turns, (k) => { const s = (k + 0.5) * NPT.p; return [[r0 - s * NPT.taper - clear, y0 - s], [r0 - s * NPT.taper - NPT.h - clear, y0 - s - NPT.p / 2]]; }).flat();
/** The inside of every well, downwards from the mouth: 1/2 NPT, tap drill, bore, 118 degree drill point. */
export function wellBore(mouth, end) { const b = D.well.bore / 2, r = D.well.npt / 2, rows = nptRows(r + 0.1, mouth, 9), low = rows.at(-1)[1]; return [[r + 1, mouth], ...rows, [8.7, low - 1.5], [8.7, low - 4], [b, low - 4 - (8.7 - b) * 0.6], [b, end + b * 0.6], [0, end]]; }
/** Outside thread as a skin without end caps: eng.thread closes its ends, which leaves hidden faces inside a one-piece part. */
export const helix = (r, L, { pitch, h, taper = 0, seg = 40 }) => facing(surface((u, v) => { const y = u * L, w = ((y / pitch - v) % 1 + 1) % 1, k = 1 - Math.abs(2 * w - 1), end = K.clamp(Math.min(y, L - y) / (pitch * 0.8)), q = r + taper * y - h * (1 - k * end), a = v * TAU; return [q * Math.cos(a), y, q * Math.sin(a)]; }, Math.ceil(L / pitch * 5) + 1, seg, { closeV: true }), outward);
/** Hexagon skin with a hole of radius r left open at both ends. */
export const hexSkin = (af, h, r, seg = 48) => split(eng.hexNut(af, h, 2 * r, { seg }), ([x, , z]) => Math.hypot(x, z) > r + 0.02)[0];

/**
 * Weld metal round the y axis. section(angle) -> closed list of [radius, y] or [radius, y, ripple, nr, ny, phase]: points with ripple > 0
 * carry the crescents of overlapping puddles. cap() below makes such points.
 */
export function bead(section, { ripples = 64, amp = 0.16, per = 5 } = {}) {
  const n = ripples * per;
  return K.soften(K.orient(K.grid(range(n, (i) => { const a = i / n * TAU; return section(a).map(([r, y, f = 0, nr = 1, ny = 0, ph = 0]) => { const w = (a / TAU * ripples + ph) % 1, k = f * amp * (1 - 2 * w * w), R = r + nr * k; return [R * Math.cos(a), y + ny * k, R * Math.sin(a)]; }); }), { closeU: true, closeV: true })), 60);
}
/** Capping passes laid side by side from p to q ([radius, y]): convex beads with a groove between them, ripples curved like crescents. */
export const cap = (p, q, passes, bulge = 0.9) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), nr = (q[1] - p[1]) / L, ny = -(q[0] - p[0]) / L, per = 7; return range(passes * per + 1, (i) => { const t = i / (passes * per), u = (i % per) / per * 2 - 1, k = i % (passes * per) ? 0.35 + 0.65 * (1 - u * u) : 0, h = bulge * k; return [K.lerp(p[0], q[0], t) + nr * h, K.lerp(p[1], q[1], t) + ny * h, i % (passes * per) ? 1 - 0.7 * u * u : 0, nr, ny, 0.9 * (1 - u * u) + Math.floor(i / per) * 0.37]; }); };

const P = D.pipe, W = D.window, Ro = P.od / 2, Ri = Ro - P.wall;
/** Height of the pipe's back above a point x beside the centre line. */
export const onHeader = (x) => P.cy + Math.sqrt(Ro * Ro - x * x);
/**
 * The header pipe: outer and inner skin with a rounded window and a round branch hole, the cut edges and bevelled ends; together a closed solid.
 * Angles are degrees above the horizontal on the -x side. Every strip between two angles knows the z range that the hole takes out of it.
 */
export function header(n) {
  const E = 0.8, BEV = 5, LAND = 1.6, h0 = D.nozzle.hole / 2, pt = (r, a, z) => [-r * Math.cos(a * RAD), P.cy + r * Math.sin(a * RAD), z], deg = (mm) => mm / Ro / RAD;
  const win = (a, e) => { const a0 = W.a0 - deg(e), a1 = W.a1 + deg(e), r = W.r + e; if (a <= a0 || a >= a1) return null; const d = Math.min(a - a0, a1 - a) / deg(1), c = d < r ? r - Math.sqrt(Math.max(0, r * r - (r - d) ** 2)) : 0; return [W.z0 - e + c, W.z1 + e - c]; };
  const branch = (a, r) => { const x = r * Math.cos(a * RAD); return Math.sin(a * RAD) > 0 && Math.abs(x) < h0 ? [-Math.sqrt(h0 * h0 - x * x), Math.sqrt(h0 * h0 - x * x)] : null; };
  const skin = (r, e, z0, z1, inner) => {
    const w0 = W.a0 - deg(e), w1 = W.a1 + deg(e), rr = deg(W.r + e), cuts = [-180, w0, w1, 180];
    for (let i = 0; i <= 6; i++) { const k = rr * (1 - Math.cos(i / 6 * Math.PI / 2)); cuts.push(w0 + k, w1 - k); }
    for (let i = 0; i <= 24; i++) cuts.push(Math.acos(Math.cos(i / 24 * Math.PI) * h0 / r) / RAD); for (let i = 1; i < n; i++) cuts.push(-180 + 360 * i / n);
    const A = cuts.sort((p, q) => p - q).filter((v, i, l) => !i || v - l[i - 1] > 1e-3), pos = [], nor = [], uv = [], idx = [], s = inner ? -1 : 1;
    const quad = (a, b, p, q) => { const k = pos.length / 3; for (const [g, z] of [[a, p[0]], [a, p[1]], [b, q[1]], [b, q[0]]]) { pos.push(...pt(r, g, z)); nor.push(-s * Math.cos(g * RAD), s * Math.sin(g * RAD), 0); uv.push(g * RAD * r / 60, z / 60); } idx.push(...(inner ? [k, k + 2, k + 1, k, k + 3, k + 2] : [k, k + 1, k + 2, k, k + 2, k + 3])); };
    for (let i = 0; i < A.length - 1; i++) { const [a, b] = [A[i], A[i + 1]], m = (a + b) / 2, f = win(m, e) ? (q) => win(K.clamp(q, w0 + 1e-6, w1 - 1e-6), e) : branch(m, r) ? (q) => branch(q, r) ?? [0, 0] : null; if (!f) { quad(a, b, [z0, z1], [z0, z1]); continue; } const p = f(a), q = f(b); quad(a, b, [z0, p[0]], [z0, q[0]]); quad(a, b, [p[1], z1], [q[1], z1]); }
    const g = new THREE.BufferGeometry(); for (const [k, v, w] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, w)); g.setIndex(idx); return g;
  };
  const loop = (r, e) => K.roundPoly([[W.a0 * RAD * Ro - e, W.z0 - e], [W.a1 * RAD * Ro + e, W.z0 - e], [W.a1 * RAD * Ro + e, W.z1 + e], [W.a0 * RAD * Ro - e, W.z1 + e]], W.r + e, 6).flatMap((p, i, l) => { const q = l[(i + 1) % l.length], k = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 8)); return range(k, (j) => [K.lerp(p[0], q[0], j / k), K.lerp(p[1], q[1], j / k)]); }).map(([s, z]) => pt(r, s / Ro / RAD, z));
  const mid = pt(Ro, (W.a0 + W.a1) / 2, (W.z0 + W.z1) / 2), edge = facing(K.soften(K.grid([loop(Ro, E), loop(Ro - E, 0), loop(Ri, 0)], { closeV: true }), 30), (p) => p.map((x, k) => mid[k] - x));
  const hole = facing(K.grid([Ri, Ro].map((r) => range(48, (j) => { const a = j / 48 * TAU, x = h0 * Math.cos(a); return [x, P.cy + Math.sqrt(r * r - x * x), h0 * Math.sin(a)]; })), { closeV: true }), ([x, , z]) => [-x, 0, -z]);
  const ring = (rows, z) => facing(xf(lathe(rows, { seg: n }), { r: [90, 0, 0], p: [0, P.cy, 0] }), () => [0, 0, z]);
  return { outer: skin(Ro, E, P.z0 + BEV, P.z1 - BEV, false), inner: skin(Ri, 0, P.z0, P.z1, true), edge, hole, ends: merge(ring([[Ro, P.z1 - BEV], [Ri + LAND, P.z1], [Ri, P.z1]], 1), ring([[Ri, P.z0], [Ri + LAND, P.z0], [Ro, P.z0 + BEV]], -1)) };
}

/** Letters struck one by one with steel stamps: colour map and normal map from the same drawing. w, h in mm. */
export function stamps(lines, w, h, color) {
  const px = 10, draw = (ink, bg, blur) => K.canvas(Math.round(w * px), Math.round(h * px), (g, X, Y) => {
    const r = K.rng(5); g.fillStyle = bg; g.fillRect(0, 0, X, Y); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.filter = `blur(${blur}px)`;
    lines.forEach((t, k) => { const fs = 6.2 * px; g.font = `700 ${fs}px "DejaVu Sans Mono", "Courier New", monospace`; [...t].forEach((c, i) => { g.save(); g.translate(X / 2 + (i - (t.length - 1) / 2) * fs * 0.68 + r.range(-1.5, 1.5), Y * (k + 0.5) / lines.length + (k ? -4 : 4) + r.range(-2, 2)); g.rotate(r.range(-0.035, 0.035)); g.fillText(c, 0, 0); g.restore(); }); });
  });
  const cv = draw('#000000', '#ffffff', 1.6), X = cv.width, Y = cv.height, d = cv.getContext('2d').getImageData(0, 0, X, Y).data;
  return { map: K.texture(draw('#34383d', color, 0.6), { color: true, wrap: false }), normalMap: K.texture(K.normals(X, Y, (u, v) => d[(Math.min(Y - 1, Math.round(v * Y)) * X + Math.min(X - 1, Math.round(u * X))) * 4] / 255, 2.4), { wrap: false }) };
}

/**
 * First natural frequency (Hz) of the shank as an ideal cantilever, by Stodola iteration. od(s): outside diameter at s = 0 (root) … 1 (tip), mm.
 * Steel 316L, sensor mass included; no fluid mass and no give in the flange, so the real figure is a few per cent lower.
 */
export function firstMode(od, { U = D.well.U, bore = D.well.bore, tipT = D.well.tipT, E = 193e9, rho = 8000 } = {}) {
  const n = 200, h = U / n / 1000, node = range(n, (i) => { const s = (i + 0.5) / n, a = od(s) / 1000, b = s * U < U - tipT ? bore / 1000 : 0; return { ei: E * Math.PI / 64 * (a ** 4 - b ** 4), m: rho * Math.PI / 4 * (a * a - b * b) + 5000 * Math.PI / 4 * b * b * 0.8 }; });
  let y = node.map((_, i) => ((i + 1) / n) ** 2), w2 = 0;
  for (let k = 0; k < 30; k++) { const M = new Array(n).fill(0); let V = 0, mo = 0; for (let i = n - 1; i >= 0; i--) { V += node[i].m * y[i] * h; mo += V * h; M[i] = mo; } let t = 0, d = 0; const z = node.map((e, i) => { t += M[i] / e.ei * h; d += t * h; return d; }); w2 = y[n - 1] / z[n - 1]; const top = z[n - 1]; y = z.map((v) => v / top); w2 *= 1; if (k < 29) continue; }
  return Math.sqrt(w2) / TAU;
}
