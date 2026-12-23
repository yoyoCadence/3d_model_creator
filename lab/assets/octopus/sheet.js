// 章魚 — three-view sheet. The pose lives in D as arm centre lines; the drawing projects them, the model skins them.
import { defineSheet } from '../../kit/sheet.js';
import { makeArm, suckers, section, flatness, webPoint, webEdge, ringPairs, dot, range, lerp, clamp, smooth } from './arms.js';

export const D = {
  // soft body: a chain of balls [x, y, z, radius] from the mouth to the tip of the mantle, melted together
  body: [[0, 12.9, 1.2, 4.7], [0, 16.2, 1.8, 4.9], [0.1, 19.4, -1.2, 4.7], [0.3, 23.6, -5.0, 6.6], [0.6, 27.4, -8.2, 7.4], [0.9, 30.8, -10.8, 6.0], [1.1, 33.2, -12.8, 3.7]],
  melt: [0, 2.4, 1.2, 2.4, 2.4, 2.4],                                 // how softly each ball joins the ones before it; the hard joint is the collar of the mantle
  brow: { x: 4.3, y: 18.9, z: 3.3, r: 2.75 },                         // bump that carries the eye
  eye: { x: 5.2, y: 19.4, z: 4.35, r: 1.95, az: 44, el: 5, slit: [1.24, 0.33] },
  siphon: [[4.2, 16.4, -1.4, 1.75], [6.2, 16.9, -3.0, 1.4], [7.9, 18.0, -4.2, 1.1], [9.1, 19.6, -4.8, 1.0]],
  crown: { x: 0, y: 12.8, z: 1.4, ring: 3.3 },                        // where the eight arms leave the body
  arm: { root: 2.35, tip: 0.12, taper: 1.0 }, web: { edge: 15, mid: 9.6, sag: 1.3 },
  sucker: { start: 7.8, size: 0.35, pitch: 1.2, row: 0.44, min: 0.09 }, // size and row are fractions of the arm's radius
  // az: direction it leaves the crown (0 = front, + = the animal's left). p: centre line. coil: spiral tip. grip: what the suckers turn to
  arms: [
    { id: 'L1', zh: '左一', az: 20, p: [[2.6, 10.9, 8.8], [4.6, 7.6, 12.6], [5.8, 2.9, 16.0], [5.0, 1.2, 20.8], [1.4, 1.0, 24.6]], coil: { turns: 1.35, r0: 2.7, r1: 0.55, curl: -1, tilt: 52, lift: 0.6 } },
    { id: 'L2', zh: '左二', az: 64, p: [[7.4, 12.3, 3.9], [12.0, 9.2, 3.3]], wrap: { x: 17.6, z: 8.4, r: 3.65, a0: -95, a1: 158, y0: 5.0, y1: 8.0 }, q: [[13.6, 10.6, 7.6], [14.7, 13.2, 6.0]], coil: { turns: 0.75, r0: 1.7, r1: 0.8, curl: 1, tilt: 0, lift: 0 }, grip: { x: 17.6, z: 8.4, from: 0.16, to: 0.33, off: 0.82 } },
    { id: 'L3', zh: '左三', az: 112, p: [[8.4, 14.8, -1.6], [13.6, 19.2, -3.6], [19.6, 21.6, -5.6], [25.0, 19.6, -7.0], [29.2, 17.8, -6.4]], coil: { turns: 1.3, r0: 3.2, r1: 0.6, curl: -1, tilt: 16, lift: 0.8 } },
    { id: 'L4', zh: '左四', az: 157, p: [[4.2, 11.6, -6.4], [8.6, 9.3, -10.2], [14.0, 5.6, -12.0], [18.6, 1.9, -11.2], [23.4, 1.1, -12.4], [27.4, 1.0, -15.4]], coil: { turns: 1.25, r0: 2.6, r1: 0.6, curl: -1, tilt: 58, lift: 0.4 } },
    { id: 'R4', zh: '右四', az: -157, p: [[-3.6, 11.4, -6.6], [-5.6, 9.2, -11.4], [-4.6, 4.2, -15.6], [0.4, 1.3, -18.8], [6.4, 1.0, -21.0], [10.8, 0.9, -23.4]], coil: { turns: 1.1, r0: 2.4, r1: 0.5, curl: -1, tilt: 74, lift: 0.4 } },
    { id: 'R3', zh: '右三', az: -110, p: [[-8.4, 11.4, -2.4], [-13.2, 8.6, -5.4], [-16.6, 3.6, -9.4], [-20.4, 1.3, -13.4], [-26.6, 1.3, -14.4]], coil: { turns: 1.4, r0: 3.6, r1: 0.6, curl: -1, tilt: 10, lift: 0.9 } },
    { id: 'R2', zh: '右二', az: -66, p: [[-8.4, 10.6, 4.6], [-13.4, 7.9, 6.2], [-17.8, 3.2, 6.0], [-22.4, 1.2, 3.6], [-27.2, 1.1, 2.8], [-30.4, 1.1, 5.2]], coil: { turns: 1.05, r0: 2.6, r1: 0.6, curl: -1, tilt: -72, lift: 0.3 } },
    { id: 'R1', zh: '右一', az: -22, p: [[-4.2, 12.6, 9.4], [-8.8, 12.6, 14.0], [-14.2, 15.4, 16.4], [-18.4, 20.4, 16.2], [-20.2, 25.8, 14.2]], coil: { turns: 1.4, r0: 3.0, r1: 0.55, curl: 1, tilt: -14, lift: 1.0 } },
  ],
  // boulder: ellipsoids [x, y, z, rx, ry, rz], cut off at the sea bed
  rock: [[-1.2, 1.6, -1.6, 13.8, 8.7, 12.0], [4.4, 1.0, 4.2, 8.2, 7.0, 8.9], [-9.4, 0.4, 3.4, 8.0, 5.8, 7.4], [4.6, 1.2, -9.6, 8.6, 6.0, 6.8]],
  jar: { x: 17.6, z: 8.4, r: 3.55, y1: 9.6, neck: 2.35, y2: 12.0, lip: 2.75, y3: 12.7, cork: 2.15, y4: 14.6 },
};
export const ARMS = D.arms.map((a) => makeArm(a, D));

// ------------------------------------------------------------------ projection helpers
const VIEW = { // [h, v, depth towards the viewer] and the direction that faces the viewer
  front: { p: ([x, y, z]) => [x, y, z], eye: [0, 0, 1] }, side: { p: ([x, y, z]) => [z, y, -x], eye: [-1, 0, 0] }, top: { p: ([x, y, z]) => [x, -z, y], eye: [0, 1, 0] },
};
/** Outline of balls or ellipses melted together, traced by rays from a point inside. */
function outline(balls, melt, from, count = 72) {
  const f = (h, v) => { let m = Infinity; for (let i = 0; i < balls.length - 1; i++) { const [a, b] = [balls[i], balls[i + 1]], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((h - a[0]) * dx + (v - a[1]) * dy) / (dx * dx + dy * dy || 1)), d = Math.hypot(h - a[0] - dx * t, v - a[1] - dy * t) - lerp(a[2], b[2], t); if (m === Infinity) m = d; else { const k = Array.isArray(melt) ? melt[i] : melt, q = clamp(0.5 + 0.5 * (d - m) / k); m = lerp(d, m, q) - k * q * (1 - q); } } return m; };
  return range(count, (i) => { const a = i / count * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); let r = 26; while (r > 0.2 && f(from[0] + c * r, from[1] + s * r) > 0) r -= 0.25; for (let q = 0.125; q > 0.004; q /= 2) r += f(from[0] + c * r, from[1] + s * r) > 0 ? -q : q; return [from[0] + c * r, from[1] + s * r]; });
}
/** Outline of the union of ellipses, clipped at v = floor. */
const lump = (E, from, floor = -99, count = 80) => range(count, (i) => { const a = i / count * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); let r = 30; const inside = (h, v) => v >= floor && E.some(([x, y, rx, ry]) => ((h - x) / rx) ** 2 + ((v - y) / ry) ** 2 < 1); while (r > 0.3 && !inside(from[0] + c * r, from[1] + s * r)) r -= 0.12; const wob = 1 + 0.012 * Math.sin(a * 9) + 0.01 * Math.sin(a * 17 + 1); return [from[0] + c * r * wob, Math.max(floor, from[1] + s * r * wob)]; });
const hash = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/** One arm as short pieces, each with its own depth, so that arms can pass in front of and behind each other. */
function armPieces(arm, view, SK) {
  const V = VIEW[view], items = [], N = 110; let i0 = 0;
  while (i0 < N) {
    let i1 = i0 + 1, bend = 0; while (i1 < N && (i1 - i0) / N * arm.len < 3.2 && bend < 1.1) { const a = arm.T(i1 / N), b = arm.T((i1 + 1) / N); bend += Math.acos(clamp(dot(a, b), -1, 1)); i1++; }
    const from = i0, to = i1, mid = arm.C((from + to) / 2 / N); i0 = i1;
    items.push({ d: V.p(mid)[2], draw(g) {
      // widest reach of the section either side of the projected centre line
      const row = range(to - from + 2, (k) => { const t = Math.min(1, (from + k - (k ? 0 : 0.35)) / N), c = V.p(arm.C(t)), a = V.p(arm.T(t)), l = Math.hypot(a[0], a[1]), n = l > 1e-4 ? [-a[1] / l, a[0] / l] : [1, 0], r = arm.r(t), f = flatness(arm, t), o = V.p(arm.O(t)), s = V.p(arm.S(t)); let hi = 0, lo = 0; for (let q = 0; q < 16; q++) { const [x, y] = section(q / 16 * Math.PI * 2, f), w = ((s[0] * x + o[0] * y) * n[0] + (s[1] * x + o[1] * y) * n[1]) * r; hi = Math.max(hi, w); lo = Math.min(lo, w); } return { c, n, r, hi, lo, l, oral: o[0] * n[0] + o[1] * n[1], face: dot(arm.O(t), V.eye) }; });
      const strip = (e) => [...row.map((q) => [q.c[0] + q.n[0] * (q.hi + e), q.c[1] + q.n[1] * (q.hi + e)]), ...row.slice().reverse().map((q) => [q.c[0] + q.n[0] * (q.lo - e), q.c[1] + q.n[1] * (q.lo - e)])];
      const ink = 0.1; if (row.some((q) => q.l < 0.45)) for (const q of [row[0], row[row.length - 1]]) g.circle(q.c[0], q.c[1], q.r + ink, { f: 'line', s: 'none', sil: false }).circle(q.c[0], q.c[1], q.r, { f: 'skin', s: 'none' });
      g.shape(strip(ink), { f: 'line', s: 'none', sil: false }).shape(strip(0), { f: 'skin', s: 'none' });
      // cream sucker side: as much of the width as is turned to the viewer
      const cream = row.map((q) => { const w = clamp(0.62 + q.face * 0.75), k = Math.sign(q.oral || 1), edge = k > 0 ? q.hi : q.lo, back = k > 0 ? q.lo : q.hi; const side = lerp(edge * 0.98, back * 0.8, clamp(q.face > 0 ? w * smooth(-0.1, 0.9, q.face) + 0.18 : 0.19 * smooth(-0.97, -0.5, q.face))); return [edge * 0.97, side]; });
      if (row.some((q) => q.face > -0.9)) g.shape([...row.map((q, i) => [q.c[0] + q.n[0] * cream[i][0], q.c[1] + q.n[1] * cream[i][0]]), ...row.map((q, i) => [q.c[0] + q.n[0] * cream[i][1], q.c[1] + q.n[1] * cream[i][1]]).reverse()], { f: 'cream', s: 'none', sil: false });
      for (const u of SK) { if (u.t < from / N || u.t >= to / N || u.R < 0.2) continue; const r = arm.r(u.t), f = flatness(arm, u.t), face = dot(arm.O(u.t), V.eye); if (face < -0.3) continue; const c = V.p(arm.C(u.t)), o = V.p(arm.O(u.t)), s = V.p(arm.S(u.t)), h = (1 - 0.34 * f) * 0.93 * r + u.R * 0.2, b = [c[0] + o[0] * h + s[0] * u.side * D.sucker.row * r, c[1] + o[1] * h + s[1] * u.side * D.sucker.row * r], a = Math.atan2(o[1], o[0]) * 180 / Math.PI + 90, sq = Math.max(0.42, Math.abs(face)); g.ellipse(b[0], b[1], u.R, u.R * sq, { f: 'cup', s: 'line', w: 0.9 }, a); if (face > 0.25 && u.R > 0.3) g.ellipse(b[0], b[1], u.R * 0.42, u.R * 0.42 * sq, { f: 'hole', s: 'none', sil: false }, a); }
      // dark mottles on the skin side
      if (row[0].face < 0.35) for (let k = 0; k < 2; k++) { const h = hash(from * 7.3 + k * 3.1 + arm.az), q = row[Math.floor(h * (row.length - 1))], w = lerp(q.oral > 0 ? q.lo : q.lo * 0.3, q.oral > 0 ? q.hi * 0.3 : q.hi, hash(from + k * 5.7 + arm.az)) * 0.7; g.circle(q.c[0] + q.n[0] * w, q.c[1] + q.n[1] * w, q.r * (0.13 + 0.12 * h), { f: 'dark', s: 'none', sil: false, o: 0.6 }); }
    } });
  }
  return items;
}

function scene(g, view) {
  const V = VIEW[view], items = ARMS.flatMap((a) => armPieces(a, view, suckers(a, D)));
  // web between the arm roots
  for (const [A, B] of ringPairs(ARMS)) { const edge = range(9, (i) => webPoint(A, B, i / 8, webEdge(i / 8, D), D)), a = range(5, (i) => webPoint(A, B, 0, D.web.edge * i / 4, D)), b = range(5, (i) => webPoint(A, B, 1, D.web.edge * i / 4, D)), all = [...a, ...edge.slice(1, -1), ...b.reverse()].map(V.p); items.push({ d: all.reduce((s, p) => s + p[2], 0) / all.length - 2.6, draw: (q) => { q.shape(all, { f: 'web', w: 1.2 }); for (const s of [0.25, 0.5, 0.75]) q.curve(range(4, (i) => V.p(webPoint(A, B, s, webEdge(s, D) * (0.4 + 0.18 * i), D))), { s: 'dark', w: 0.8 }); } }); }
  // rock
  const E = D.rock.map(([x, y, z, a, b, c]) => (view === 'front' ? [x, y, a, b] : view === 'side' ? [z, y, c, b] : [x, -z, a, c])), floor = view === 'top' ? -99 : 0;
  items.push({ d: view === 'top' ? 4 : view === 'front' ? -3 : -1, draw(q) {
    const mid = view === 'side' ? [-1, 3] : view === 'front' ? [-1, 3] : [0, 0]; q.shape(lump(E, mid, floor), { f: 'rock', w: 1.6 });
    E.forEach(([x, y, a, b], i) => { for (const k of [0.82, 0.6]) { const pts = range(9, (j) => { const t = (0.12 + 0.76 * j / 8 + i * 0.07) * Math.PI; return [x + Math.cos(t) * a * k, y + Math.sin(t) * b * k + (view === 'top' ? 0 : 0.4)]; }).filter(([, v]) => v > floor); if (pts.length > 3) q.curve(pts, { s: 'crack', w: 1 }); } });
    for (let i = 0; i < 16; i++) { const e = E[i % E.length], t = (0.15 + 0.7 * hash(i)) * Math.PI, k = 0.35 + 0.5 * hash(i + 40), h = e[0] + Math.cos(t) * e[2] * k, v = e[1] + Math.sin(t) * e[3] * k; if (v > floor + 0.8) q.ellipse(h, v, 0.7, 0.45, { f: 'crust', s: 'none', sil: false, o: 0.7 }); }
  } });
  // body: mantle, head, siphon, eyes
  const at = V.p([D.crown.x, D.crown.y, D.crown.z])[2];
  items.push({ d: at + (view === 'top' ? 3.5 : 1), draw(q) {
    const balls = D.body.map(([x, y, z, r]) => [...V.p([x, y, z]).slice(0, 2), r]), sip = D.siphon.map(([x, y, z, r]) => [...V.p([x, y, z]).slice(0, 2), r]);
    const siphon = () => { q.curve(sip.map(([h, v]) => [h, v]), { f: 'none', s: 'line', t: sip[1][2] * 1.75 + 0.2 }); q.curve(sip.map(([h, v]) => [h, v]), { s: 'web', t: sip[1][2] * 1.75 }); q.circle(sip[3][0], sip[3][1], sip[3][2] * 0.85, { f: 'web', w: 1.2 }); q.circle(sip[3][0], sip[3][1], sip[3][2] * 0.5, { f: 'pupil', s: 'none', sil: false }); };
    if (view !== 'top') siphon();
    const mid = balls[view === 'top' ? 3 : 3], edge = outline(balls, D.melt, mid.slice(0, 2)); q.blob(edge, { f: 'skin', w: 1.8 });
    if (view === 'top') siphon();
    // pale belly light and mottles, kept inside the outline
    for (let i = 0; i < 46; i++) { const a = hash(i) * Math.PI * 2, k = Math.sqrt(hash(i + 90)) * 0.86, e = edge[Math.floor(a / Math.PI / 2 * edge.length)], h = mid[0] + (e[0] - mid[0]) * k, v = mid[1] + (e[1] - mid[1]) * k, s = 0.22 + 0.42 * hash(i + 33); if (i % 3 === 0) q.circle(h, v, s * 1.9, { f: 'pale', s: 'none', o: 0.55 }); q.circle(h, v, s, { f: 'dark', s: 'none', o: 0.75 }); }
    if (view === 'top') q.ellipse(balls[4][0] - 1.6, balls[4][1] + 1, 2.4, 1.5, { f: 'pale', s: 'none', o: 0.5 }, 30); else q.ellipse(balls[4][0] - 2, balls[4][1] + 2.4, 2.6, 1.5, { f: 'pale', s: 'none', o: 0.5 }, 30);
    for (const k of view === 'side' ? [-1] : [-1, 1]) {
      const b = V.p([k * D.brow.x, D.brow.y, D.brow.z]), e = V.p([k * D.eye.x, D.eye.y, D.eye.z]), A = D.eye.az * Math.PI / 180, turned = view === 'front' ? Math.cos(A) : Math.sin(A), off = view === 'front' ? k * Math.sin(A) : Math.cos(A), R = D.eye.r;
      q.circle(b[0], b[1], D.brow.r, { f: 'skin', w: 1.4 });
      if (view === 'top') { q.at(e[0], e[1], { rot: k * (90 - D.eye.az) - 90 * k + (k > 0 ? 0 : 0) }, (w) => { w.circle(0, 0, R, { f: 'skin', w: 1.4 }); w.path([['M', -R * 0.85, -R * 0.45], ['Q', 0, -R * 1.5, R * 0.85, -R * 0.45], ['Q', 0, -R * 0.75, -R * 0.85, -R * 0.45], ['Z']], { f: 'iris', w: 1 }); }); continue; }
      const h = e[0] + off * R * 0.42; q.ellipse(h, e[1], R * lerp(0.75, 1.02, turned), R * 0.9, { f: 'dark', w: 1.4 }); q.ellipse(h, e[1], R * lerp(0.62, 0.9, turned), R * 0.72, { f: 'iris', w: 1.2, sil: false }); q.rect(h - D.eye.slit[0] * turned * 1.05, e[1] - D.eye.slit[1], h + D.eye.slit[0] * turned * 1.05, e[1] + D.eye.slit[1], { f: 'pupil', s: 'none', sil: false }, 0.25); q.circle(h - 0.55, e[1] + 0.62, 0.24, { f: 'glint', s: 'none', sil: false });
      q.curve(range(7, (i) => { const t = (0.12 + 0.76 * i / 6) * Math.PI; return [h + Math.cos(t) * R * 1.02, e[1] + 0.1 + Math.sin(t) * R * 0.98]; }), { s: 'line', w: 3 });
    }
  } });
  // jar
  const J = D.jar, c = V.p([J.x, 0, J.z]); items.push({ d: view === 'top' ? 8.5 : c[2], draw(q) {
    if (view === 'top') { q.circle(c[0], c[1], J.r, { f: 'glass', w: 1.4, o: 0.75 }); q.circle(c[0], c[1], J.lip, { f: 'glass', w: 1.2 }); q.circle(c[0], c[1], J.cork, { f: 'cork', w: 1.4 }); q.ellipse(c[0] - 0.5, c[1] + 0.5, 0.5, 0.3, { f: 'crack', s: 'none' }); return; }
    q.path([['M', c[0] - J.r + 0.5, 0], ['L', c[0] + J.r - 0.5, 0], ['Q', c[0] + J.r, 0, c[0] + J.r, 0.6], ['L', c[0] + J.r, J.y1 - 1.4], ['Q', c[0] + J.r, J.y1, c[0] + J.neck, J.y1 + 1], ['L', c[0] + J.neck, J.y2], ['L', c[0] - J.neck, J.y2], ['L', c[0] - J.neck, J.y1 + 1], ['Q', c[0] - J.r, J.y1, c[0] - J.r, J.y1 - 1.4], ['L', c[0] - J.r, 0.6], ['Q', c[0] - J.r, 0, c[0] - J.r + 0.5, 0], ['Z']], { f: 'glass', w: 1.5, o: 0.72 });
    q.rect(c[0] - J.cork, J.y2, c[0] + J.cork, J.y4, { f: 'cork', w: 1.4 }, 0.3); q.rect(c[0] - J.lip, J.y2 - 0.1, c[0] + J.lip, J.y3, { f: 'glass', w: 1.4 }, 0.3);
    q.circle(c[0] + 0.2, 2.2, 1.75, { f: 'shell', w: 1.2 }); q.curve(range(16, (i) => { const a = i * 0.62, r = 1.6 * Math.exp(-i * 0.13); return [c[0] + 0.2 + Math.cos(a) * r, 2.2 + Math.sin(a) * r]; }), { s: 'dark', w: 1 }); q.line([[c[0] - J.r + 0.7, 1.6], [c[0] - J.r + 0.7, J.y1 - 1.8]], { s: 'glint', w: 2.4 });
  } });
  items.sort((a, b) => a.d - b.d); for (const i of items) i.draw(g);
}

export default defineSheet({
  id: 'octopus', title: '章魚與玻璃罐', sub: '淺海真蛸，外套膜長約 18 cm，八腕展開約 68 cm　·　姿勢：坐在礁石上，左二腕纏住罐子、右一腕舉起', unit: 'cm', grid: 5, layout: 'tall',
  bounds: { x: [-34, 34], y: [0, 37.2], z: [-26, 27] },
  palette: [
    { key: 'skin', name: '背側皮膚 鏽紅', hex: '#b4532f' }, { key: 'dark', name: '色素斑 深褐紅', hex: '#61220f' }, { key: 'pale', name: '亮斑 沙橙', hex: '#e0a273' }, { key: 'web', name: '蹼膜與漏斗', hex: '#8f3c26' }, { key: 'cream', name: '腹側 奶油', hex: '#ecccaa' }, { key: 'cup', name: '吸盤', hex: '#f6e3cd' },
    { key: 'iris', name: '虹膜 金', hex: '#d9a02e' }, { key: 'rock', name: '礁石', hex: '#7d8583' }, { key: 'crust', name: '珊瑚藻', hex: '#a9808c' }, { key: 'glass', name: '玻璃罐', hex: '#a9d3cd' }, { key: 'cork', name: '軟木塞', hex: '#b98d5c' }, { key: 'shell', name: '罐裡的螺', hex: '#efd9b0' },
  ].concat([['line', '#4a1a10'], ['hole', '#a8654c'], ['pupil', '#17100f'], ['glint', '#ffffff'], ['crack', '#59615f']].map(([key, hex]) => ({ key, hex, name: { line: '輪廓墨線', hole: '吸盤凹口', pupil: '瞳孔', glint: '高光', crack: '石縫' }[key] }))),
  notes: ['認得出來靠三點：鼓起的外套膜、橫向瞳孔的大眼、八條收尖的腕', '腕長一律約 45 cm，只靠彎曲擺姿勢；粗細 4.7 → 0.2 cm', '吸盤兩排交錯，越往尖端越小，永遠在內側', '兩條腕舉起（右一、左三），一條纏罐，五條貼地', '腕根之間有蹼，邊緣往內凹'],
  views: {
    front(g) { scene(g, 'front'); g.dim([-34, 0], [34, 0], '展幅 68 cm', -3.4).dim([-34, 0], [-34, 37.2], '高 37 cm', 2.4).note([5.8, 19.4], [13, 33], '橫向瞳孔').note([-6, 29], [-15, 35], '外套膜').note([19, 8.5], [30, 6], '纏住玻璃罐').note([8.6, 19], [16, 27.5], '漏斗'); },
    side(g) { scene(g, 'side'); g.dim([-17.6, 33.6], [-6.4, 18.4], '外套膜 約 20 cm', -3.4).dim([-26, 0], [27, 0], '深 53 cm', -3.4).note([11, 12.2], [22, 9.5], '蹼膜').note([16, 21], [25, 33], '右一腕：吸盤朝外'); },
    top(g) { scene(g, 'top'); g.dim([-34, -27], [34, -27], '68 cm', -2.4).note([-24, -11], [-30, -20], '右二腕').note([26, 6], [31, 16], '左三腕'); },
  },
});
