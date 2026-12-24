// 超音波流量計 — three-view sheet. Flow runs along +x; the front (+z) is the side the display looks at.
// D and the two port functions are the only source of numbers: drawing, body drilling, transducers and beams all call port().
import { defineSheet } from '../../kit/sheet.js';

const RAD = Math.PI / 180;
export const D = {
  H: 205,                                                              // centre line above the floor
  nps: 6, cls: 150, sch: 40, R: 77.05,                                 // full bore: same as schedule 40 pipe, 154.1 mm
  L: 400,                                                              // meter face to face
  flange: { t: 25.4, od: 279.4, rf: 215.9, bc: 241.3, n: 8, bolt: 19.1, hub: 192, len: 88.9, neck: 168.3 }, // B16.5, repeated here for the drawing only
  gasket: { gap: 3.2, id: 182.6, seal: 209.6, ring: 222.3 },
  body: { ro: 100, half: 109.4, cone: 84, pad: 107, padW: 118, padD: 88 },
  // the path table. h: chord height as a fraction of R; dir: which side (z) the downstream end is on; w: weight of the chord in the flow sum
  angle: 60,
  paths: [{ id: 'A', h: 0.809, dir: 1, w: 0.1382 }, { id: 'B', h: 0.309, dir: -1, w: 0.3618 }, { id: 'C', h: -0.309, dir: 1, w: 0.3618 }, { id: 'D', h: -0.809, dir: -1, w: 0.1382 }],
  td: { face: 10, stem: 11, hole: 11.4, inside: 52, boss: 22.5, seat: 2, af: 41, nut: 15, barrel: 14.5, barrelL: 30, cap: 17.5, capL: 17 }, // transducer, measured outward from its face
  tap: { angle: 30, boss: 19, out: 118, bore: 3, hex: 26, hexL: 24, stem: 6.5, bar: [160, 24, 3.6] }, // pressure tap with its bleed valve: degrees above the horizontal, towards the front; bar: distance out, half length, radius
  arrow: { x0: -60, neck: -14, x1: 18, y: -20, w: 8, head: 17 },       // cast on the front of the body, heights from the centre line
  box: { w: 150, d: 86, y0: 119, y1: 177, r: 9 },                      // junction box, heights above the centre line
  post: { r: 20, y0: 177, y1: 203 },
  head: { r: 46, half: 34, neck: [22, 64], bossAt: 66, bossY: -4 },    // transmitter housing (kit), its axis sits at post.y1 + neck
  hoist: { x: 187.3, r: 15, top: 60, half: 27 },
  stub: 80,                                                            // plain pipe beyond the mating flange
  stand: { x: 334, w: 52, base: [92, 176, 10], ear: -46, earZ: 122, ub: 92, rod: 12 },
};
export const HEAD_Y = D.H + D.post.y1 + D.head.neck[1];
export const END_X = D.L / 2 + D.gasket.gap + D.flange.len + D.stub;

/** Axis of one port. k: path index, end: +1 downstream, -1 upstream. face: middle of the transducer window; dir: outward unit vector; wall: where the axis leaves the bore. */
export function port(k, end) {
  const p = D.paths[k], a = D.angle * RAD, y = p.h * D.R, half = Math.sqrt(D.R ** 2 - y * y), sz = p.dir * end, dir = [Math.cos(a) * end, 0, Math.sin(a) * sz], wall = [half / Math.tan(a) * end, y, half * sz];
  // the window is a flat disc and the bore is round: pull it back until its whole edge is behind the bore wall
  let s0 = 0; for (let i = 0; i < 72; i++) { const t = i * 5 * RAD, yy = y + D.td.face * Math.sin(t), z = half + D.td.face * Math.cos(t) * Math.cos(a), need = Math.sqrt(Math.max(0, (D.R + 0.6) ** 2 - yy * yy)); s0 = Math.max(s0, (need - z) / Math.sin(a)); }
  const at = (s) => wall.map((v, i) => v + dir[i] * (s0 + s) + (i === 1 ? D.H : 0)); // s mm out from the window, in model space
  return { ...p, k, end, side: sz, y, half, s0, dir, at, face: at(0), upper: k < 2, wall: [wall[0], wall[1] + D.H, wall[2]] };
}
/** Acoustic path length between the two windows. */
export const pathLength = (k) => 2 * (port(k, 1).half / Math.sin(D.angle * RAD) + port(k, 1).s0);
export const PORTS = [0, 1, 2, 3].flatMap((k) => [port(k, -1), port(k, 1)]);

// ---------------------------------------------------------------------------------------------- drawing helpers
const VIEW = { front: ([x, y, z]) => [x, y], side: ([x, y, z]) => [z, y], top: ([x, y, z]) => [x, -z] };
const DEPTH = { front: (p) => p[2], side: (p) => -p[0], top: (p) => p[1] };
function hull(p) { const s = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), h = []; for (const l of [s, s.slice().reverse()]) { const b = h.length; for (const q of l) { while (h.length >= b + 2 && c(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); } return h; }
/** Points of a ring of n corners about an axis. */
function ring(c, d, r, n = 28, a0 = 0) { const u = Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [1, 0, 0], l = Math.hypot(...u), U = u.map((v) => v / l), W = [d[1] * U[2] - d[2] * U[1], d[2] * U[0] - d[0] * U[2], d[0] * U[1] - d[1] * U[0]]; return Array.from({ length: n }, (_, i) => { const t = a0 + i / n * Math.PI * 2; return c.map((v, j) => v + r * (Math.cos(t) * U[j] + Math.sin(t) * W[j])); }); }
/** A turned part drawn in any view: profile [[radius, distance along the axis], …], farthest slice first so that the near end lies on top. */
function turned(g, view, at, dir, profile, o, n = 28) {
  const P = VIEW[view], rings = profile.map(([r, s]) => ring(at(s), dir, r, n)), away = DEPTH[view](rings[0][0].map((_, i) => dir[i])) < -0.01, order = rings.slice(1).map((_, i) => i); if (away) order.reverse();
  for (const i of order) { const [a, b] = [rings[i], rings[i + 1]]; if (Math.abs(profile[i][1] - profile[i + 1][1]) < 0.01) continue; g.shape(hull([...a, ...b].map(P)), typeof o === 'function' ? o(i) : o); }
  const end = away ? rings[0] : rings[rings.length - 1]; if (Math.abs(DEPTH[view](dir)) > 0.05) g.shape(hull(end.map(P)), { ...(typeof o === 'function' ? o(order[order.length - 1]) : o), w: 1 });
}
const T = D.td, S1 = T.inside, S2 = S1 + T.seat, S3 = S2 + T.nut, S4 = S3 + T.barrelL, S5 = S4 + T.capL;
export const STATIONS = { S1, S2, S3, S4, S5 };                        // boss end, seat ring, nut, barrel, cap
/** Way out of the cable gland: the upper transducer of a pair points up and out, the lower one sideways, so their cables never cross. */
export function glandDir(p) { const a = D.angle * RAD, e = [Math.sin(a) * p.end, 0, -Math.cos(a) * p.side]; const c = isUpper(p) ? 0.55 : 0.12, k = Math.sqrt(1 - c * c); return [e[0] * k, c, e[2] * k]; }
export const isUpper = (p) => p.k < 2;
/** Cable from a transducer gland to its gland on the end of the junction box. */
export function cable(p) {
  const g = glandDir(p), c = p.at(S3 + T.barrelL * 0.45), up = isUpper(p), from = c.map((v, i) => v + g[i] * (T.barrel + 15)), y = D.H + D.box.y0 + (up ? 17 : 41), z = p.side * 21, x = p.end * (D.box.w / 2 + 21), out = p.end * (up ? 122 : 138);
  return { from, dir: g, base: c, to: [p.end * D.box.w / 2, y, z], path: [from, from.map((v, i) => v + g[i] * 16), [out, from[1] + (up ? 34 : 60), p.side * (up ? 92 : 104)], [out + p.end * 2, y - (up ? 30 : 40), p.side * (up ? 62 : 66)], [out - p.end * (up ? 6 : 8), y - 3, p.side * 32], [x + p.end * 8, y, z], [x, y, z]] };
}

const bolts = Array.from({ length: 8 }, (_, i) => (i + 0.5) * 45 * RAD).map((a) => [D.flange.bc / 2 * Math.cos(a), D.flange.bc / 2 * Math.sin(a)]); // [z, y]
const F = D.flange, half = D.L / 2;

/** Round plate with the bore left open, so that the silhouette shows daylight through the pipe. */
function annulus(g, h, v, r, o, r0 = D.R) { const k = 0.5522847, c = (q, s) => [['M', h + q, v], ['C', h + q, v + s * k * q, h + k * q, v + s * q, h, v + s * q], ['C', h - k * q, v + s * q, h - q, v + s * k * q, h - q, v], ['C', h - q, v - s * k * q, h - k * q, v - s * q, h, v - s * q], ['C', h + k * q, v - s * q, h + q, v - s * k * q, h + q, v], ['Z']]; return g.path([...c(r, 1), ...c(r0, -1)], o); }

// a transducer as it looks outside the boss
const tdColour = (i) => ({ f: ['machined', 'steel', 'steel', 'steel', 'cap', 'cap'][i], w: 1.1 });
function transducer(g, view, p) {
  turned(g, view, p.at, p.dir, [[T.boss - 3, S1], [T.boss - 3, S2]], { f: 'machined' });
  turned(g, view, p.at, p.dir, [[T.af / 2 / Math.cos(30 * RAD), S2], [T.af / 2 / Math.cos(30 * RAD), S3]], { f: 'steel' }, 6);
  turned(g, view, p.at, p.dir, [[T.barrel, S3], [T.barrel, S4]], { f: 'steel' });
  turned(g, view, p.at, p.dir, [[T.cap, S4], [T.cap, S5 - 2], [T.cap - 2, S5]], { f: 'cap' });
  if (view === 'front' && p.side > 0) { const e = VIEW[view](p.at(S5)); g.ellipse(e[0], e[1], 10.5 * 0.866, 10.5, { f: 'light', w: 0.9 }); g.path([['M', e[0] - 2.4, e[1] - 4], ['L', e[0], e[1] + 4], ['L', e[0] + 2.4, e[1] - 4]], { w: 1.2 }); }
}
function boss(g, view, p) { turned(g, view, p.at, p.dir, [[T.boss + 7, S1 - 46], [T.boss + 1, S1 - 24], [T.boss, S1 - 2], [T.boss - 1.5, S1]], { f: 'petrol', w: 1 }); }
function wire(g, view, p) {
  const c = cable(p), P = VIEW[view], gl = (s) => c.base.map((v, i) => v + c.dir[i] * s);
  g.curve(c.path.map(P), { s: 'cable', t: 6.5 });
  turned(g, view, gl, c.dir, [[8.5, T.barrel - 2], [8.5, T.barrel + 8], [6.4, T.barrel + 9], [6.4, T.barrel + 15]], { f: 'machined', w: 0.9 });
  turned(g, view, (s) => [c.to[0] + p.end * s, c.to[1], c.to[2]], [p.end, 0, 0], [[9.5, 0], [9.5, 8], [8, 9], [8, 20]], { f: 'machined', w: 0.9 });
}
export const TAP = [0, Math.sin(D.tap.angle * RAD), Math.cos(D.tap.angle * RAD)];
function tapDraw(g, view) {
  const t = D.tap, at = (s) => [0, D.H + TAP[1] * s, TAP[2] * s], P = VIEW[view];
  turned(g, view, at, TAP, [[t.boss + 4, 94], [t.boss, 104], [t.boss, t.out]], { f: 'petrol' }); turned(g, view, at, TAP, [[t.hex / 1.732, t.out], [t.hex / 1.732, t.out + t.hexL]], { f: 'steel' }, 6); turned(g, view, at, TAP, [[t.stem, t.out + t.hexL], [t.stem, t.bar[0]]], { f: 'machined' }, 16);
  const c = at(t.bar[0]); g.line([[-t.bar[1], c[1], c[2]], [t.bar[1], c[1], c[2]]].map(P), { s: 'steel', t: t.bar[2] * 2 });
}
function hoist(g, view, x) {
  const h = D.hoist, y = D.H + F.od / 2; const P = VIEW[view];
  turned(g, view, (s) => [x, y + s, 0], [0, 1, 0], [[h.r - 2, -2], [h.r - 2, 3], [h.r - 3, 4], [h.r - 3, 15]], { f: 'hoist' });
  const u = [[0, 12, h.half - 9], [0, 12, h.half], [0, 30, h.half], [0, h.top - 14, h.half - 6], [0, h.top - 4, 12], [0, h.top - 4, -12], [0, h.top - 14, -h.half + 6], [0, 30, -h.half], [0, 12, -h.half], [0, 12, -h.half + 9]].map(([a, b, c]) => P([x + a, y + b, c]));
  g.curve(u, { s: 'hoist', t: 8 }); turned(g, view, (s) => [x, y + s, 0], [0, 1, 0], [[6, 15], [6, 23]], { f: 'machined' });
}

export default defineSheet({
  id: 'ft', title: '超音波流量計（四聲道內嵌式）', sub: 'NPS 6　Class 150 RF　·　面對面 400 mm　·　內徑 154.1 mm（全通徑）　·　四條弦向聲道，與管軸夾 60°　·　流向由左至右', unit: 'mm', grid: 50, layout: 'tall',
  bounds: { x: [-D.stand.x - 46, D.stand.x + 46], y: [0, HEAD_Y + 52], z: [-190, 190] },
  palette: [
    { key: 'petrol', name: '錶體與法蘭 石油藍環氧漆', hex: '#1d5a74' }, { key: 'pipe', name: '配管 淺灰漆', hex: '#a9b1b4' }, { key: 'light', name: '表頭與接線盒 淺灰粉體', hex: '#e2e5e3' }, { key: 'steel', name: '換能器外殼 316 不鏽鋼', hex: '#c2c8cc' },
    { key: 'machined', name: '機加工面、鍍鎳格蘭', hex: '#dfe3e5' }, { key: 'cap', name: '換能器後蓋 陽極黑', hex: '#3a4248' }, { key: 'cable', name: '同軸電纜', hex: '#24282b' }, { key: 'hoist', name: '旋轉吊環', hex: '#d8782a' },
    { key: 'gasket', name: '纏繞墊片定位環', hex: '#4b8f63' }, { key: 'stand', name: '管鞍', hex: '#565e65' }, { key: 'beam', name: '聲道（示意）', hex: '#12b5a6' },
  ],
  notes: ['八個斜凸座是主角：上下錯開、左右交叉，俯視呈 X 形', '聲道高度 ±0.309R、±0.809R（高斯－雅可比四弦積分）', '探頭端面退到管壁後面，不擋流、無壓損', '聲道面水平：氣泡在頂、沉渣在底，都不蓋住端面', '同一張聲道表算出鑽孔、換能器與聲束，三者一定對齊', '吊環用旋轉式（法蘭頂部攻牙孔），不可用一般吊環螺栓'],
  views: {
    front(g) {
      const H = D.H, B = D.body;
      const stand = (s) => { const x = s * D.stand.x, [bw, , bh] = D.stand.base, w = D.stand.w / 2; g.rect(x - bw / 2, 0, x + bw / 2, bh, { f: 'stand' }, 2); g.shape([[x - 7, bh], [x + 7, bh], [x + 7, H - F.neck / 2 - 10], [x - 7, H - F.neck / 2 - 10]], { f: 'stand' }); g.shape([[x - 32, bh], [x - 7, bh], [x - 7, 74]], { f: 'stand' }); g.shape([[x + 32, bh], [x + 7, bh], [x + 7, 74]], { f: 'stand' }); };
      const over = (s) => { const x = s * D.stand.x, w = D.stand.w / 2; g.rect(x - w, H - F.neck / 2 - 11, x + w, H + D.stand.ear, { f: 'stand' }, 2); g.rect(x - w, H + D.stand.ear - 9, x + w, H + D.stand.ear, { f: 'stand' }, 1); for (const k of [-13, 13]) { g.line([[x + k, H + D.stand.ear - 22], [x + k, H + 10]], { s: 'machined', t: 9 }); g.curve([[x + k, H + 10], [x + k, H + 60], [x + k, H + 88]], { s: 'machined', t: 9 }); g.rect(x + k - 8, H + D.stand.ear, x + k + 8, H + D.stand.ear + 9, { f: 'machined' }); } };
      for (const p of PORTS.filter((q) => q.side < 0)) { wire(g, 'front', p); boss(g, 'front', p); transducer(g, 'front', p); }
      for (const s of [-1, 1]) {
        stand(s);
        // stub pipe and mating flange, then the meter's own flange
        const X = (a) => s * a, j = half + D.gasket.gap, e = j + F.len;
        g.rect(X(e - 15), H - F.neck / 2, X(END_X), H + F.neck / 2, { f: 'pipe' }); for (const y of [40, 62]) g.line([[X(e + 4), H + y], [X(END_X - 2), H + y]], { s: '#ffffff', w: 1, o: 0.6 });
        const weld = (a, b, f) => g.shape([[X(a), H + F.neck / 2], [X(b), H + F.hub / 2], [X(b), H - F.hub / 2], [X(a), H - F.neck / 2]], { f });
        weld(e - 14, j + F.t + 3, 'pipe'); g.line([[X(e), H - F.neck / 2 - 1.5], [X(e), H + F.neck / 2 + 1.5]], { s: '#7e8689', w: 3 });
        g.rect(X(half), H - D.gasket.ring / 2, X(j), H + D.gasket.ring / 2, { f: 'gasket' });
        weld(half - F.len + 12, half - F.t - 3, 'petrol'); g.rect(X(half - F.len - 1), H - F.neck / 2, X(half - F.len + 14), H + F.neck / 2, { f: 'petrol', s: 'none' });
        for (const [a, b, f] of [[j + 2, j + F.t, 'pipe'], [half - 2, half - F.t, 'petrol']]) { g.rect(X(a), H - F.od / 2, X(b), H + F.od / 2, { f }, 2); g.rect(X(a), H - F.rf / 2, X(a < half ? half : j), H + F.rf / 2, { f: 'machined' }); }
        for (const [z, y] of bolts) if (z > 0) for (const [a, b] of [[half - F.t - F.bolt, half - F.t], [j + F.t, j + F.t + F.bolt]]) { const m = X((a + b) / 2) ; g.line([[X(half - 41), H + y], [X(j + 41), H + y]], { s: 'steel', t: 17 }); }
        for (const [z, y] of bolts) if (z > 0) for (const [a, b] of [[half - F.t - F.bolt, half - F.t], [j + F.t, j + F.t + F.bolt]]) { g.rect(X(a), H + y - 17.5, X(b), H + y + 17.5, { f: 'steel' }, 2.5); g.line([[X(a + 1), H + y - 8], [X(b - 1), H + y - 8]], { w: 0.8 }); g.line([[X(a + 1), H + y + 8], [X(b - 1), H + y + 8]], { w: 0.8 }); }
        g.rect(X(half - 2), H - F.od / 2, X(half - F.t), H + F.od / 2, { f: 'petrol' }, 2); g.rect(X(j + 2), H - F.od / 2, X(j + F.t), H + F.od / 2, { f: 'pipe' }, 2);
        hoist(g, 'front', s * D.hoist.x); over(s);
      }
      // spool body
      g.shape([[-B.half, H - F.neck / 2], [-B.cone, H - B.ro], [B.cone, H - B.ro], [B.half, H - F.neck / 2], [B.half, H + F.neck / 2], [B.cone, H + B.ro], [-B.cone, H + B.ro], [-B.half, H + F.neck / 2]], { f: 'petrol' });
      for (const s of [-1, 1]) g.line([[s * (half - F.len), H - F.neck / 2 - 1.5], [s * (half - F.len), H + F.neck / 2 + 1.5]], { s: '#15435a', w: 4 });
      g.line([[-B.half + 26, H + 90], [B.half - 26, H + 90]], { s: '#5b93aa', w: 1.4 });
      // hidden lines: bore and the four chords
      for (const y of [-D.R, D.R]) g.line([[-half, H + y], [half, H + y]], { s: '#0b2d3d', w: 1, dash: '7 5' });
      for (const p of PORTS.filter((q) => q.end > 0)) { const q = port(p.k, -1); g.line([[q.face[0], q.face[1]], [p.face[0], p.face[1]]], { s: 'beam', w: 2.2, dash: '9 4' }); }
      g.rect(-B.padW / 2, H + B.ro - 14, B.padW / 2, H + B.pad, { f: 'petrol' }, 3); g.rect(-B.padW / 2 + 2, H + B.pad, B.padW / 2 - 2, H + D.box.y0, { f: 'light' }, 2);
      for (const x of [-46, 46]) g.rect(x - 5, H + D.box.y0 - 5, x + 5, H + D.box.y0 + 1, { f: 'steel' });
      // pressure tap: 45 degrees up, towards the viewer
      tapDraw(g, 'front');
      // flow arrow, cast on the body
      { const a = D.arrow; g.shape([[a.x0, H + a.y - a.w], [a.neck, H + a.y - a.w], [a.neck, H + a.y - a.head], [a.x1, H + a.y], [a.neck, H + a.y + a.head], [a.neck, H + a.y + a.w], [a.x0, H + a.y + a.w]], { f: 'light', w: 1.2 }); }
      for (const p of PORTS.filter((q) => q.side > 0)) { boss(g, 'front', p); transducer(g, 'front', p); }
      // junction box, post, transmitter
      const b = D.box; g.rect(-b.w / 2, H + b.y0, b.w / 2, H + b.y1, { f: 'light' }, b.r); g.rect(-b.w / 2 + 7, H + b.y0 + 6, b.w / 2 - 7, H + b.y1 - 6, { w: 1 }, 6);
      for (const x of [-60, 60]) for (const y of [b.y0 + 13, b.y1 - 13]) g.circle(x, H + y, 3.6, { f: 'steel', w: 0.9 }); g.rect(-46, H + b.y0 + 12, 46, H + b.y1 - 12, { f: 'steel', w: 1 }, 2); for (let i = 0; i < 4; i++) g.line([[-40, H + b.y0 + 19 + i * 6.6], [i % 2 ? 24 : 36, H + b.y0 + 19 + i * 6.6]], { s: '#555d61', w: 1 });
      for (const p of PORTS.filter((q) => q.side > 0)) wire(g, 'front', p);
      g.rect(-D.post.r, H + D.post.y0, D.post.r, H + D.post.y1 + 4, { f: 'steel' }); g.rect(-D.post.r - 6, H + D.post.y0, D.post.r + 6, H + D.post.y0 + 7, { f: 'machined' }, 1.5);
      const h = D.head, y = HEAD_Y; g.shape([[-h.neck[0], y - h.neck[1]], [h.neck[0], y - h.neck[1]], [h.neck[0] + 5, y - 38], [-h.neck[0] - 5, y - 38]], { f: 'light' });
      for (const s of [-1, 1]) { g.rect(s * 30, y - 21, s * h.bossAt, y + 13, { f: 'light' }, 3); g.rect(s * h.bossAt, y - 17, s * (h.bossAt + (s > 0 ? 9 : 10)), y + 9, { f: 'machined' }, 1.5); } g.rect(h.bossAt + 9, y - 15, h.bossAt + 21, y + 7, { f: 'machined' }, 1.5); g.curve([[h.bossAt + 21, y - 4], [h.bossAt + 40, y - 6], [h.bossAt + 53, y - 22], [h.bossAt + 57, y - 48], [h.bossAt + 57, y - 70]], { s: 'cable', t: 9 });
      g.circle(0, y, h.r + 5, { f: 'petrol' }); for (let i = 0; i < 8; i++) g.at(0, y, { rot: 22.5 + i * 45 }, (q) => q.rect(h.r + 2, -4.5, h.r + 7.5, 4.5, { f: 'petrol', w: 1 }, 1)); g.circle(0, y, h.r - 8, { f: '#23282b' }); g.rect(-28, y - 19, 28, y + 21, { f: '#b9c7ad', w: 1 }, 2); g.rect(-22, y + 2, 22, y + 15, { f: '#263026', s: 'none', sil: false }, 1); for (let i = 0; i < 4; i++) g.rect(-22 + i * 11.6, y - 14, -13.6 + i * 11.6, y - 8 + [3, 5, 5, 3][i], { f: '#263026', s: 'none', sil: false });
      // dimensions and labels
      g.dim([-half, 0], [half, 0], '面對面 400', -30).dim([-END_X, 0], [END_X, 0], `${Math.round(END_X * 2)}`, -58).dim([-END_X, 0], [-END_X, HEAD_Y + 52], `${Math.round(HEAD_Y + 52)}`, 26).dim([END_X, 0], [END_X, H], `中心高 ${H}`, -24)
        .note([-88, H + 26], [-250, 392], '換能器 B1（八支，每聲道一對）').note([36, H + D.box.y0 + 40], [190, 424], '接線盒與名牌').note([0, H + TAP[1] * 150], [-190, 445], '取壓口與洩壓閥，水平以上 30°').note([D.hoist.x, H + F.od / 2 + 52], [262, 395], '旋轉吊環（成對）').note([-half - 1.6, H - 105], [-262, 62], '纏繞墊片');
    },
    side(g) {
      const H = D.H, o = [0, 0, 0];
      const [bw, bd, bh] = D.stand.base;
      for (const p of PORTS.filter((q) => q.end > 0)) { wire(g, 'side', p); boss(g, 'side', p); transducer(g, 'side', p); }
      for (const p of PORTS.filter((q) => q.end < 0)) { boss(g, 'side', p); transducer(g, 'side', p); wire(g, 'side', p); }
      // transmitter, post, box: the display looks right
      const b = D.box, h = D.head, y = HEAD_Y; g.rect(-b.d / 2, H + b.y0, b.d / 2, H + b.y1, { f: 'light' }, b.r); g.rect(b.d / 2 - 1, H + b.y0 + 6, b.d / 2 + 6, H + b.y1 - 6, { f: 'light' }, 2); g.rect(b.d / 2 + 6, H + b.y0 + 12, b.d / 2 + 8, H + b.y1 - 12, { f: 'steel' });
      for (const p of PORTS.filter((q) => q.end < 0)) { const c = cable(p); g.circle(c.to[2], c.to[1], 9.5, { f: 'machined' }); g.circle(c.to[2], c.to[1], 4, { f: 'cable' }); }
      g.rect(-D.body.padD / 2 + 2, H + D.body.ro - 20, D.body.padD / 2 - 2, H + b.y0, { f: 'petrol' }, 2);
      g.rect(-D.post.r, H + D.post.y0, D.post.r, H + D.post.y1 + 4, { f: 'steel' }); g.rect(-D.post.r - 6, H + D.post.y0, D.post.r + 6, H + D.post.y0 + 7, { f: 'machined' }, 1.5);
      g.shape([[-h.neck[0], y - h.neck[1]], [h.neck[0], y - h.neck[1]], [h.neck[0] + 5, y - 38], [-h.neck[0] - 5, y - 38]], { f: 'light' }); g.rect(-h.half, y - h.r, h.half, y + h.r, { f: 'light' }, 5); g.rect(-9, y + h.r - 6, 9, y + h.r + 3.5, { f: 'light' }, 3); g.circle(0, y - 4, 17, { f: 'light' }); g.circle(0, y - 4, 13, { f: 'steel' }); g.shape(hull(ring([0, y - 4, 0], [1, 0, 0], 8, 6).map(VIEW.side)), { f: 'machined' });
      g.rect(h.half - 1, y - h.r - 5, h.half + 26, y + h.r + 5, { f: 'petrol' }, 4); g.rect(-h.half + 1, y - h.r - 5, -h.half - 20, y + h.r + 5, { f: 'petrol' }, 4); for (const [a, c] of [[h.half + 5, h.half + 21], [-h.half - 16, -h.half - 5]]) for (const v of [-20, 20]) g.rect(a, y + v - 4.5, c, y + v + 4.5, { w: 1 }, 1);
      // end on: mating flange, bolts, pipe
      const P = VIEW.side; hoist(g, 'side', -D.hoist.x);
      annulus(g, 0, H, F.od / 2, { f: 'pipe', w: 1.8 }); g.circle(0, H, F.od / 2 - 4, { w: 0.8 }); g.circle(0, H, F.hub / 2 + 3, { w: 1 });
      for (const [z, v] of bolts) { g.shape(ring([0, 0, 0], [1, 0, 0], 17.6, 6, 0.5).map(([, a, c]) => [z + c, H + v + a]), { f: 'steel' }); g.circle(z, H + v, 9.5, { f: 'machined', w: 1 }); }
      annulus(g, 0, H, F.hub / 2, { f: 'pipe', w: 1 });
      // stand
      g.rect(-bd / 2, 0, bd / 2, bh, { f: 'stand' }, 2); g.shape([[-62, bh], [62, bh], [80, H + D.stand.ear - 9], ...Array.from({ length: 15 }, (_, i) => { const a = -0.62 - (Math.PI - 1.24) * i / 14; return [95 * Math.cos(a), H + 95 * Math.sin(a)]; }), [-80, H + D.stand.ear - 9]], { f: 'stand' });
      for (const s of [-1, 1]) { g.rect(s * 72, H + D.stand.ear - 9, s * D.stand.earZ, H + D.stand.ear, { f: 'stand' }, 1); g.circle(s * (bd / 2 - 16), 5, 3, { f: 'light', sil: false }); }
      const arc = (r, a0, a1, n = 30) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * RAD; return [r * Math.cos(a), H + r * Math.sin(a)]; }), a1 = Math.asin(-D.stand.ear / 94) / RAD;
      g.shape([...arc(95, 180 + a1, 360 - a1), ...arc(86.5, 360 - a1, 180 + a1)], { f: 'stand' });
      g.line([...[[-D.stand.ub, H + D.stand.ear - 22], [-D.stand.ub, H]], ...arc(D.stand.ub, 180, 0), [D.stand.ub, H + D.stand.ear - 22]], { s: 'machined', t: D.stand.rod });
      for (const s of [-1, 1]) { g.rect(s * D.stand.ub - 11, H + D.stand.ear, s * D.stand.ub + 11, H + D.stand.ear + 10, { f: 'steel' }); g.rect(s * D.stand.ub - 11, H + D.stand.ear - 19, s * D.stand.ub + 11, H + D.stand.ear - 9, { f: 'steel' }); }
      annulus(g, 0, H, F.neck / 2, { f: 'pipe', w: 1.8 }); g.circle(0, H, D.R, { f: '#30393e', w: 1.6, sil: false });
      // the four chords seen along the pipe
      for (const p of PORTS.filter((q) => q.end > 0)) { g.line([[-p.half, H + p.y], [p.half, H + p.y]], { s: 'beam', w: 2.6 }); g.line([[-p.half - 30, H + p.y], [-p.half, H + p.y]], { s: 'beam', w: 1, dash: '4 3' }); g.line([[p.half, H + p.y], [p.half + 30, H + p.y]], { s: 'beam', w: 1, dash: '4 3' }); }
      g.line([[-96, H], [96, H]], { s: '#8b979c', w: 0.8, dash: '12 4 3 4' }).line([[0, H - 96], [0, H + 96]], { s: '#8b979c', w: 0.8, dash: '12 4 3 4' });
      const yA = 0.809 * D.R, yB = 0.309 * D.R; g.dim([-46, H], [-46, H + yA], '0.809R', 0).dim([52, H], [52, H + yB], '0.309R', 0).dim([-F.od / 2, 0], [F.od / 2, 0], '法蘭 Ø 279.4', -30).dim([-187, 0], [187, 0], '374', -56).note([60, H - D.R + 18], [150, 96], '內徑 Ø 154.1').note([PORTS[1].at(S5)[2], PORTS[1].at(S5)[1]], [150, HEAD_Y - 92], '後蓋（刻聲道編號）').note([-82, H + 62], [-120, 440], '管端切面');
    },
    top(g) {
      const V = VIEW.top, B = D.body;
      for (const s of [-1, 1]) {
        const X = (a) => s * a, j = half + D.gasket.gap, e = j + F.len, [bw, bd] = D.stand.base, x = s * D.stand.x, st = D.stand;
        g.rect(x - bw / 2, -bd / 2, x + bw / 2, bd / 2, { f: 'stand' }, 3); for (const k of [-1, 1]) for (const q of [-1, 1]) g.circle(x + q * 30, k * (bd / 2 - 13), 5, { f: 'light', w: 1, sil: false }); g.rect(x - st.w / 2, -st.earZ, x + st.w / 2, st.earZ, { f: 'stand' }, 2);
        for (const k of [-13, 13]) for (const q of [-1, 1]) g.circle(x + k, q * st.ub, 9, { f: 'steel' });
        g.rect(X(e - 15), -F.neck / 2, X(END_X), F.neck / 2, { f: 'pipe' });
        for (const k of [-13, 13]) g.line([[x + k, -st.ub], [x + k, st.ub]], { s: 'machined', t: 9 });
        for (const [a, b, f] of [[e - 14, j + F.t + 3, 'pipe'], [half - F.len + 12, half - F.t - 3, 'petrol']]) g.shape([[X(a), F.neck / 2], [X(b), F.hub / 2], [X(b), -F.hub / 2], [X(a), -F.neck / 2]], { f });
        g.rect(X(half - F.len - 1), -F.neck / 2, X(half - F.len + 14), F.neck / 2, { f: 'petrol', s: 'none' }); g.line([[X(e), -F.neck / 2 - 1.5], [X(e), F.neck / 2 + 1.5]], { s: '#7e8689', w: 3 });
        g.rect(X(half), -D.gasket.ring / 2, X(j), D.gasket.ring / 2, { f: 'gasket' });
        for (const [z, y] of bolts) if (y > 0) { g.line([[X(half - 41), z], [X(j + 41), z]], { s: 'steel', t: 17 }); for (const [a, b] of [[half - F.t - F.bolt, half - F.t], [j + F.t, j + F.t + F.bolt]]) { g.rect(X(a), z - 17.5, X(b), z + 17.5, { f: 'steel' }, 2.5); g.line([[X(a + 1), z - 8], [X(b - 1), z - 8]], { w: 0.8 }); g.line([[X(a + 1), z + 8], [X(b - 1), z + 8]], { w: 0.8 }); } }
        g.rect(X(half - 2), -F.od / 2, X(half - F.t), F.od / 2, { f: 'petrol' }, 2); g.rect(X(j + 2), -F.od / 2, X(j + F.t), F.od / 2, { f: 'pipe' }, 2); hoist(g, 'top', s * D.hoist.x);
      }
      for (const p of PORTS.filter((q) => q.k > 1)) { boss(g, 'top', p); transducer(g, 'top', p); }
      g.shape([[-B.half, -F.neck / 2], [-B.cone, -B.ro], [B.cone, -B.ro], [B.half, -F.neck / 2], [B.half, F.neck / 2], [B.cone, B.ro], [-B.cone, B.ro], [-B.half, F.neck / 2]], { f: 'petrol' });
      for (const s of [-1, 1]) g.line([[s * (half - F.len), -F.neck / 2 - 1.5], [s * (half - F.len), F.neck / 2 + 1.5]], { s: '#15435a', w: 4 });
      for (const p of PORTS.filter((q) => q.k < 2)) { boss(g, 'top', p); transducer(g, 'top', p); }
      tapDraw(g, 'top');
      for (const z of [-D.R, D.R]) g.line([[-half, z], [half, z]], { s: '#0b2d3d', w: 1, dash: '7 5' });
      for (const p of PORTS) wire(g, 'top', p);
      const b = D.box, h = D.head; g.rect(-B.padW / 2, -B.padD / 2, B.padW / 2, B.padD / 2, { f: 'petrol' }, 4); g.rect(-b.w / 2, -b.d / 2, b.w / 2, b.d / 2, { f: 'light' }, b.r); g.rect(-b.w / 2 + 7, b.d / 2 - 1, b.w / 2 - 7, b.d / 2 + 6, { f: 'light' }, 2);
      g.rect(-h.bossAt, -17, h.bossAt, 17, { f: 'light' }, 3); g.rect(-h.r, -h.half, h.r, h.half, { f: 'light' }, 5); g.rect(-9, -19, 9, 19, { w: 1 }, 3); g.rect(-h.r - 5, h.half - 1, h.r + 5, h.half + 26, { f: 'petrol' }, 4); g.rect(-h.r - 5, -h.half + 1, h.r + 5, -h.half - 20, { f: 'petrol' }, 4); for (const x of [-34, -12, 12, 34]) { g.rect(x - 4.5, h.half + 5, x + 4.5, h.half + 21, { w: 1 }, 1); g.rect(x - 4.5, -h.half - 16, x + 4.5, -h.half - 5, { w: 1 }, 1); }
      g.rect(h.bossAt, -13, h.bossAt + 21, 13, { f: 'machined' }, 1.5); g.rect(-h.bossAt - 10, -13, -h.bossAt, 13, { f: 'machined' }, 1.5); g.curve([[h.bossAt + 21, 0], [h.bossAt + 40, 0], [h.bossAt + 57, 0]], { s: 'cable', t: 9 });
      // acoustic paths as centre lines, carried through the ports
      for (const k of [0, 1]) { const a = port(k, -1).at(S5 + 16), c = port(k, 1).at(S5 + 16); g.line([V(a), V(c)], { s: 'beam', w: 2, dash: '12 4 3 4' }); }
      const Y = -186; g.shape([[-60, Y - 4], [30, Y - 4], [30, Y - 11], [56, Y], [30, Y + 11], [30, Y + 4], [-60, Y + 4]], { f: 'beam', w: 1, sil: false });
      const e = port(0, 1).at(S5); g.curve([[60, 0], [52, -30], [30, -52]], { s: '#b3402a', w: 1.1 }); g.note([44, -41], [262, -196], '60°（聲道與管軸）').note([-40, Y], [-262, -196], '流向').note(V(port(0, 1).at(S5 - 6)), [262, -168], 'A2、C2（A 在上、C 在下）').note(V(port(1, 1).at(S5 - 6)), [262, 172], 'B2、D2').note(V(port(0, -1).at(S5 - 6)), [-262, 172], 'A1、C1（上游端）');
    },
  },
});
