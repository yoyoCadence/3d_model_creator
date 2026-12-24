// The printing shop: a tiny vector pen that prints the same artwork on the three-view sheet (SVG) and on the model's canvases, plus the
// cabinet's own block lettering. All shapes are lists of [x, y] in millimetres, y up; five flat inks and one overprint, no gradients.
export const INK = { navy: '#131b38', teal: '#1b7f88', over: '#164d61', cream: '#f6e8c6', yellow: '#f7b02b', red: '#de4127' };
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- outlines
export const circle = (x, y, r, ry = r, n = 40, a0 = 0) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(a0 + TAU * i / n), y + ry * Math.sin(a0 + TAU * i / n)]);
export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** Polygon [x, y, r] with rounded corners (r = distance from the corner where the curve starts). */
export const rounded = (p, n = 8) => p.flatMap(([x, y, r = 0], i) => { if (!r) return [[x, y]]; const N = p.length, to = (q) => { const l = Math.hypot(q[0] - x, q[1] - y), k = Math.min(r, l / 2) / l; return [x + (q[0] - x) * k, y + (q[1] - y) * k]; }, a = to(p[(i + N - 1) % N]), c = to(p[(i + 1) % N]); return Array.from({ length: n + 1 }, (_, k) => { const t = k / n; return [0, 1].map((d) => (1 - t) ** 2 * a[d] + 2 * t * (1 - t) * [x, y][d] + t * t * c[d]); }); });
/** Catmull-Rom through the points, sampled. closed: a smooth outline. */
export function smooth(p, closed = false, n = 9) {
  const N = p.length, at = (i) => (closed ? p[(i + N) % N] : p[Math.max(0, Math.min(N - 1, i))]), out = [];
  for (let i = 0; i < (closed ? N : N - 1); i++) for (let k = 0; k < n; k++) { const u = k / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * u + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * u ** 3))); }
  if (!closed) out.push(p[N - 1]); return out;
}
/** A wedge of light from a lamp: angle and half angle in degrees, 0 = +x. */
export const wedge = (x, y, a, half, r0, r1) => [[r0, a - half], [r1, a - half], [r1, a + half], [r0, a + half]].map(([r, t]) => [x + r * Math.cos(t * TAU / 360), y + r * Math.sin(t * TAU / 360)]);
/** A curl, as on carved clouds. */
export const curl = (x, y, r, turns = 1.5, a0 = 0, dir = 1, n = 26) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = a0 + dir * turns * TAU * t, q = r * (1 - 0.86 * t); return [x + q * Math.cos(a), y + q * Math.sin(a)]; });
/** Sea: a trochoid, the true shape of a steep wave. steep 0..1. */
export const sea = (x0, x1, y, len, amp, phase = 0, steep = 0.82) => { const out = [], n = Math.ceil((x1 - x0 + 2 * len) / len * 14); for (let i = 0; i <= n; i++) { const t = (i / 14 + phase) * TAU, x = x0 - len + (t - phase * TAU) / TAU * len; out.push([x - steep * len / TAU * Math.sin(t), y - amp * Math.cos(t)]); } return out; };
/** A stroke of constant width as a polygon with mitred corners and square ends (ext lengthens the ends). */
export function ribbon(p, w, ext = 0) {
  const h = w / 2, N = p.length, dir = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, L = [], R = [];
  p.forEach((q, i) => {
    const u = dir(p[Math.max(0, i - 1)], p[i ? i : 1]), v = i < N - 1 ? dir(q, p[i + 1]) : u, a = i ? u : v; let nx = -(a[1] + v[1]), ny = a[0] + v[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const k = h / Math.max(0.45, nx * -a[1] + ny * a[0]), e = i === 0 ? -ext : i === N - 1 ? ext : 0; L.push([q[0] + nx * k + a[0] * e, q[1] + ny * k + a[1] * e]); R.push([q[0] - nx * k + a[0] * e, q[1] - ny * k + a[1] * e]);
  }); return [...L, ...R.reverse()];
}

// ---------------------------------------------------------------- lettering: skeletons on a 100 x 100 square, y down
const HAN = {
  守: { w: 12, s: [[[50, 1], [50, 17]], [[11, 40], [11, 21], [89, 21], [89, 40]], [[13, 54], [87, 54]], [[63, 36], [63, 92], [44, 92]], [[29, 65], [42, 82]]] },
  燈: { w: 8.6, s: [[[7, 30], [13, 48]], [[39, 26], [32, 46]], [[23, 5], [23, 52], [5, 95]], [[23, 56], [38, 82]], [[45, 11], [63, 11], [43, 41]], [[47, 21], [57, 29]], [[70, 3], [97, 41]], [[89, 6], [79, 16]], [[99, 17], [88, 27]], [[55, 40], [86, 40]], [[52, 53], [90, 53], [90, 71], [52, 71], [52, 49]], [[59, 77], [63, 89]], [[83, 77], [79, 89]], [[43, 95], [99, 95]]] },
  人: { w: 13, s: [[[49, 4], [48, 36], [36, 66], [8, 95]], [[47, 38], [62, 70], [92, 95]]] },
};
const LATIN = { // 62 x 100
  A: [[[4, 100], [31, 2], [58, 100]], [[14, 70], [48, 70]]], C: [[[56, 22], [44, 6], [18, 6], [6, 22], [6, 78], [18, 94], [44, 94], [56, 78]]], E: [[[56, 6], [7, 6], [7, 94], [56, 94]], [[7, 49], [48, 49]]], F: [[[56, 6], [7, 6], [7, 100]], [[7, 50], [46, 50]]], G: [[[56, 22], [44, 6], [18, 6], [6, 22], [6, 78], [18, 94], [44, 94], [56, 80], [56, 54], [34, 54]]], H: [[[6, 0], [6, 100]], [[56, 0], [56, 100]], [[6, 50], [56, 50]]],
  I: [[[31, 0], [31, 100]]], K: [[[7, 0], [7, 100]], [[56, 0], [10, 56]], [[24, 42], [57, 100]]], L: [[[7, 0], [7, 94], [55, 94]]], M: [[[5, 100], [5, 3], [31, 56], [57, 3], [57, 100]]], N: [[[6, 100], [6, 3], [56, 97], [56, 0]]], O: [[[6, 22], [18, 6], [44, 6], [56, 22], [56, 78], [44, 94], [18, 94], [6, 78], [6, 20]]],
  P: [[[7, 100], [7, 6], [44, 6], [56, 18], [56, 42], [44, 54], [7, 54]]], R: [[[7, 100], [7, 6], [44, 6], [56, 18], [56, 40], [44, 52], [7, 52]], [[32, 52], [57, 100]]], S: [[[55, 18], [44, 6], [18, 6], [7, 18], [7, 38], [18, 48], [44, 52], [55, 62], [55, 82], [44, 94], [18, 94], [6, 82]]], T: [[[2, 6], [60, 6]], [[31, 6], [31, 100]]], Y: [[[5, 0], [31, 48], [57, 0]], [[31, 46], [31, 100]]],
};
/** Lays a word out: { strokes: [{ pts, w }], width }, lower left corner at 0, 0, height h. fat adds to every stroke's width (in the same units as h = 100). */
export function word(str, h, { gap = null, latin = 13 } = {}) {
  const k = h / 100, out = []; let x = 0;
  for (const ch of str) { const g = HAN[ch], l = LATIN[ch]; if (!g && !l) { x += 34 * k; continue; } for (const s of g ? g.s : l) out.push({ pts: s.map(([a, b]) => [x + a * k, (100 - b) * k]), w: (g ? g.w : latin) * k }); x += ((g ? 100 : ch === 'I' ? 62 : 62) + (gap ?? (g ? 10 : 18))) * k; }
  return { strokes: out, width: x - (gap ?? (HAN[str.at(-1)] ? 10 : 18)) * k };
}

// ---------------------------------------------------------------- the pen
/** back: { path(list of points, { fill, stroke, width, close }), clip(points) → undo, text(…) }. */
function pen(back) {
  let M = [1, 0, 0, 1, 0, 0]; const T = ([x, y]) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]], size = () => Math.sqrt(Math.abs(M[0] * M[3] - M[1] * M[2]));
  const b = {
    fill(p, color, line = 0, ink = INK.navy) { back.path(p.map(T), { fill: color, ...(line ? { stroke: ink, width: line * size() } : {}), close: true }); return b; },
    line(p, color, width, close = false) { back.path(p.map(T), { stroke: color, width: width * size(), close }); return b; },
    clip(p, fn) { const undo = back.clip(p.map(T)); fn(b); undo(); return b; },
    /** Local axes: moved to p, turned rot degrees, slanted, scaled by s (number or [sx, sy]). */
    local({ p = [0, 0], rot = 0, s = 1, slant = 0 }, fn) { const old = M, [sx, sy] = Array.isArray(s) ? s : [s, s], c = Math.cos(rot * TAU / 360), d = Math.sin(rot * TAU / 360), L = [c * sx, d * sx, (c * slant - d) * sy, (d * slant + c) * sy, p[0], p[1]]; M = [M[0] * L[0] + M[2] * L[1], M[1] * L[0] + M[3] * L[1], M[0] * L[2] + M[2] * L[3], M[1] * L[2] + M[3] * L[3], M[0] * L[4] + M[2] * L[5] + M[4], M[1] * L[4] + M[3] * L[5] + M[5]]; fn(b); M = old; return b; },
    text(str, x, y, h, color, { align = 'center', weight = 800 } = {}) { back.text(str, T([x, y]), h * size(), color, align, weight, [...M]); return b; },
    /** Block letters. fat: extra stroke width in mm (for outlines and shadows). */
    word(str, x, y, h, color, { fat = 0, align = 'center', slant = 0, latin = 13, gap = null } = {}) { const w = word(str, h, { gap, latin }); b.local({ p: [x - (align === 'center' ? w.width / 2 : align === 'right' ? w.width : 0), y], slant }, () => { for (const s of w.strokes) b.fill(ribbon(s.pts, s.w + fat, fat / 2), color); }); return b; },
  }; return b;
}
const FONT = "'Noto Sans TC','Noto Sans CJK TC','PingFang TC','Microsoft JhengHei',sans-serif";
/** Pen on a canvas context: scale px per mm, (ox, oy) = where 0, 0 lies in px. */
export function onCanvas(g, scale, ox, oy) {
  const P = ([x, y]) => [ox + x * scale, oy - y * scale], trace = (p, close) => { g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...P(q)) : g.moveTo(...P(q)))); if (close) g.closePath(); }; g.lineJoin = 'round'; g.lineCap = 'round';
  return pen({ path(p, o) { trace(p, o.close); if (o.fill) { g.fillStyle = o.fill; g.fill(); } if (o.stroke) { g.strokeStyle = o.stroke; g.lineWidth = o.width * scale; g.stroke(); } }, clip(p) { g.save(); trace(p, true); g.clip(); return () => g.restore(); },
    text(str, p, h, color, align, weight, m) { const [x, y] = P(p), k = Math.hypot(m[0], m[1]); g.save(); g.translate(x, y); g.transform(m[0] / k, -m[1] / k, -m[2] / k, m[3] / k, 0, 0); g.font = `${weight} ${h * scale}px ${FONT}`; g.textAlign = align; g.fillStyle = color; g.fillText(str, 0, 0); g.restore(); } });
}
let clips = 0;
/** Pen on a view of the three-view sheet (kit/sheet.js Pen). Nothing printed counts as silhouette. */
export function onSheet(g) {
  if (g.mode !== 'color') { const none = {}; for (const k of ['fill', 'line', 'text', 'word', 'clip', 'local']) none[k] = () => none; return none; }
  const n = (v) => v.toFixed(1), /* short relative steps, straight runs dropped */ r1 = (v) => Math.round(v * 10) / 10, thin = (l) => { const o = [l[0]]; for (let i = 1; i < l.length - 1; i++) { const [a, b, c] = [o.at(-1), l[i], l[i + 1]], ex = c[0] - a[0], ey = c[1] - a[1], q = Math.hypot(ex, ey) || 1; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.5 && Math.abs((b[0] - a[0]) * ey - (b[1] - a[1]) * ex) / q > 0.12) o.push(b); } if (l.length > 1) o.push(l.at(-1)); return o; },
    d = (p, close) => { let last = null; return thin(p.map((q) => g._p(q).map(r1))).map((q) => { const s = last ? `${r1(q[0] - last[0])} ${r1(q[1] - last[1])}` : `M${q.join(' ')}l`; last = q; return s; }).join(' ').replace('l ', 'l').replace(/ -/g, '-') + (close ? 'z' : ''); }, k = g._scale();
  return pen({ path(p, o) { g.out.push(`<path d="${d(p, o.close)}" fill="${o.fill ?? 'none'}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${n(o.width * k)}" stroke-linejoin="round" stroke-linecap="round"` : ''}/>`); }, clip(p) { const id = `ink${clips++}`; g.out.push(`<clipPath id="${id}"><path d="${d(p, true)}"/></clipPath><g clip-path="url(#${id})">`); return () => g.out.push('</g>'); },
    text(str, p, h, color, align, weight, m) { const [x, y] = g._p(p), q = Math.hypot(m[0], m[1]); g.out.push(`<text transform="matrix(${[m[0], -m[1], -m[2], m[3]].map((v) => (v / q).toFixed(3)).join(' ')} ${n(x)} ${n(y)})" font-size="${n(h * k)}" font-weight="${weight}" text-anchor="${{ center: 'middle', left: 'start', right: 'end' }[align]}" fill="${color}">${str}</text>`); } });
}
