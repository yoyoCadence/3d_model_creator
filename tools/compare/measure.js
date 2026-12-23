// How far a picture of a model is from a drawing. Plain arrays in and out: no DOM, so the page, a test and node can all use it.
// Pictures are RGBA bytes, row by row from the top. Masks are bytes, 1 = figure.

const LIN = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

/** CIELAB (D65) of an RGBA picture, three numbers a pixel */
export function toLab(px) {
  const n = px.length / 4, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = LIN[px[i * 4]], g = LIN[px[i * 4 + 1]], b = LIN[px[i * 4 + 2]];
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    out[i * 3] = 116 * y - 16; out[i * 3 + 1] = 500 * (x - y); out[i * 3 + 2] = 200 * (y - z);
  }
  return out;
}

/** mean over a (2r+1) square of a picture with c numbers a pixel; only pixels of the mask count, if there is one */
export function blur(a, w, h, c, r, mask) {
  if (!r) return a;
  const out = new Float32Array(a.length), sum = new Float64Array((w + 1) * (h + 1) * (c + 1)), row = (w + 1) * (c + 1);
  for (let y = 0; y < h; y++) {
    const run = new Float64Array(c + 1);
    for (let x = 0; x < w; x++) {
      const i = y * w + x, on = !mask || mask[i];
      if (on) { for (let k = 0; k < c; k++) run[k] += a[i * c + k]; run[c]++; }
      for (let k = 0; k <= c; k++) sum[(y + 1) * row + (x + 1) * (c + 1) + k] = sum[y * row + (x + 1) * (c + 1) + k] + run[k];
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r) * row, y1 = Math.min(h, y + r + 1) * row, s = c + 1;
    const at = (k) => sum[y1 + x1 * s + k] - sum[y0 + x1 * s + k] - sum[y1 + x0 * s + k] + sum[y0 + x0 * s + k], n = at(c);
    for (let k = 0; k < c; k++) out[(y * w + x) * c + k] = n ? at(k) / n : a[(y * w + x) * c + k];
  }
  return out;
}

/** distance of every pixel to the nearest pixel of the mask (exact, Felzenszwalb) */
export function distance(mask, w, h) {
  const INF = 1e12, d = new Float64Array(w * h), n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n), o = new Float64Array(n);
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? 0 : INF;
  const line = (len, get, set) => {
    for (let q = 0; q < len; q++) g[q] = get(q);
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); }
      v[++k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; o[q] = (q - v[k]) ** 2 + g[v[k]]; }
    for (let q = 0; q < len; q++) set(q, o[q]);
  };
  for (let x = 0; x < w; x++) line(h, (q) => d[q * w + x], (q, t) => { d[q * w + x] = t; });
  for (let y = 0; y < h; y++) line(w, (q) => d[y * w + q], (q, t) => { d[y * w + q] = t; });
  return Float32Array.from(d, Math.sqrt);
}

/** pixels of the mask with a neighbour outside it */
export function outline(m, w, h) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (m[i] && (!x || !y || x === w - 1 || y === h - 1 || !m[i - 1] || !m[i + 1] || !m[i - w] || !m[i + w])) out[i] = 1;
  }
  return out;
}

function label(on, w, h) {   // connected pieces (4 neighbours): a number a pixel, and the size of each
  const id = new Int32Array(w * h), size = [0], todo = new Int32Array(w * h);
  for (let s = 0; s < on.length; s++) {
    if (!on[s] || id[s]) continue;
    const n = size.length; let head = 0, tail = 0; todo[tail++] = s; id[s] = n;
    while (head < tail) {
      const i = todo[head++], x = i % w;
      if (x && on[i - 1] && !id[i - 1]) { id[i - 1] = n; todo[tail++] = i - 1; }
      if (x < w - 1 && on[i + 1] && !id[i + 1]) { id[i + 1] = n; todo[tail++] = i + 1; }
      if (i >= w && on[i - w] && !id[i - w]) { id[i - w] = n; todo[tail++] = i - w; }
      if (i < w * (h - 1) && on[i + w] && !id[i + w]) { id[i + w] = n; todo[tail++] = i + w; }
    }
    size.push(tail);
  }
  return { id, size };
}

/** the figures on a sheet: own = the number of the figure a pixel belongs to (1 .., 0 = paper), their boxes from left to right and
 *  the colour of the paper. The paper may be shaded, but it must be plain. gaps: paper-coloured spots inside a figure are holes
 *  (between the hair and the neck), not white cloth; by default only where the paper is not white. */
export function figures(px, w, h, gaps = null) {
  const n = w * h; let clear = 0, tone = [217, 217, 220];
  for (let i = 0; i < n; i++) if (px[i * 4 + 3] < 128) clear++;
  let mask = new Uint8Array(n);
  if (clear > n * 0.05) for (let i = 0; i < n; i++) mask[i] = px[i * 4 + 3] >= 128 ? 1 : 0;
  else {
    // the paper: a coarse picture of it, from what the edge of the sheet looks like, filled inwards
    const sharp = toLab(px), lab = blur(sharp, w, h, 3, 1), B = Math.max(8, Math.round(Math.min(w, h) / 24)), bw = Math.ceil(w / B), bh = Math.ceil(h / B);
    const cell = new Float32Array(bw * bh * 3), rough = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const c = [[], [], []];
      for (let j = y * B; j < Math.min(h, (y + 1) * B); j += 2) for (let i = x * B; i < Math.min(w, (x + 1) * B); i += 2) for (let k = 0; k < 3; k++) c[k].push(lab[(j * w + i) * 3 + k]);
      for (let k = 0; k < 3; k++) { c[k].sort((a, b) => a - b); cell[(y * bw + x) * 3 + k] = c[k][c[k].length >> 1]; }
      rough[y * bw + x] = c[0][Math.floor(c[0].length * 0.95)] - c[0][Math.floor(c[0].length * 0.05)];
    }
    const edge = []; for (let i = 0; i < bw * bh; i++) { const x = i % bw, y = (i / bw) | 0; if (!x || !y || x === bw - 1 || y === bh - 1) edge.push(i); }
    const mid = [0, 1, 2].map((k) => { const s = edge.map((i) => cell[i * 3 + k]).sort((a, b) => a - b); return s[s.length >> 1]; });
    const far = (i, m) => Math.hypot(cell[i * 3] - m[0], cell[i * 3 + 1] - m[1], cell[i * 3 + 2] - m[2]);
    const paper = new Uint8Array(bw * bh), q = edge.filter((i) => far(i, mid) < 14 && rough[i] < 12); q.forEach((i) => { paper[i] = 1; });
    for (let a = 0; a < q.length; a++) { const i = q[a], x = i % bw, m = [cell[i * 3], cell[i * 3 + 1], cell[i * 3 + 2]]; for (const j of [x && i - 1, x < bw - 1 && i + 1, i - bw, i + bw]) if (j > 0 && j < bw * bh && !paper[j] && rough[j] < 8 && far(j, m) < 3.5) { paper[j] = 1; q.push(j); } }
    if (!q.length) { paper[0] = 1; cell.set(mid, 0); }
    const known = distanceTo(paper, bw, bh), bg = new Float32Array(bw * bh * 3);
    for (let i = 0; i < bw * bh; i++) for (let k = 0; k < 3; k++) bg[i * 3 + k] = cell[known[i] * 3 + k];
    const soft = blur(bg, bw, bh, 3, 1), off = new Float32Array(n), own = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = Math.min(bw - 1, Math.max(0, (x + 0.5) / B - 0.5)), v = Math.min(bh - 1, Math.max(0, (y + 0.5) / B - 0.5)), a = u | 0, b = v | 0, a1 = Math.min(bw - 1, a + 1), b1 = Math.min(bh - 1, b + 1), s = u - a, t = v - b;
      let d = 0, e = 0;
      for (let k = 0; k < 3; k++) { const p = (soft[(b * bw + a) * 3 + k] * (1 - s) + soft[(b * bw + a1) * 3 + k] * s) * (1 - t) + (soft[(b1 * bw + a) * 3 + k] * (1 - s) + soft[(b1 * bw + a1) * 3 + k] * s) * t; d += (lab[(y * w + x) * 3 + k] - p) ** 2; e += (sharp[(y * w + x) * 3 + k] - p) ** 2; }
      off[y * w + x] = Math.sqrt(d); own[y * w + x] = Math.sqrt(e);
    }
    // the noise of the paper sets the limit
    const near = []; for (let i = 0; i < n; i += 7) if (paper[((i / w / B) | 0) * bw + (((i % w) / B) | 0)]) near.push(off[i]);
    near.sort((a, b) => a - b); const limit = Math.min(14, Math.max(5, (near[Math.floor(near.length * 0.98)] || 0) * 2));
    gaps ??= mid[0] < 94;
    const like = new Uint8Array(n); for (let i = 0; i < n; i++) like[i] = off[i] < limit || own[i] < limit * 0.6 ? 1 : 0;
    const { id, size } = label(like, w, h), out = new Uint8Array(size.length);
    for (let x = 0; x < w; x++) out[id[x]] = out[id[(h - 1) * w + x]] = 1;
    for (let y = 0; y < h; y++) out[id[y * w]] = out[id[y * w + w - 1]] = 1;
    if (gaps) size.forEach((s, k) => { if (s > Math.max(24, n * 0.00003)) out[k] = 1; }); out[0] = 0;   // gaps between an arm and the body are paper too
    for (let i = 0; i < n; i++) mask[i] = out[id[i]] ? 0 : 1;
    // so far the soft rim of the figure is in it; the edge belongs where a pixel is half figure, half paper
    for (let pass = 0; pass < 3; pass++) {
      const drop = [];
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x; if (!mask[i] || (mask[i - 1] && mask[i + 1] && mask[i - w] && mask[i + w])) continue;
        let m = 0; for (let v = Math.max(0, y - 2); v <= Math.min(h - 1, y + 2); v++) for (let u = Math.max(0, x - 2); u <= Math.min(w - 1, x + 2); u++) m = Math.max(m, own[v * w + u]);
        if (own[i] < m * 0.5) drop.push(i);
      }
      for (const i of drop) mask[i] = 0; if (!drop.length) break;
    }
    const c = [[], [], []]; for (let i = 0; i < n; i += 97) if (!mask[i]) for (let k = 0; k < 3; k++) c[k].push(px[i * 4 + k]);
    tone = c.map((v) => v.sort((a, b) => a - b)[v.length >> 1] ?? 217);
  }
  const { id, size } = label(mask, w, h), box = size.map(() => [w, h, 0, 0]);
  for (let i = 0; i < n; i++) { const b = box[id[i]], x = i % w, y = (i / w) | 0; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x >= b[2]) b[2] = x + 1; if (y >= b[3]) b[3] = y + 1; }
  const tall = Math.max(0, ...box.slice(1).map((b) => b[3] - b[1])), main = [];
  box.forEach((b, k) => { if (k && b[3] - b[1] > tall * 0.45 && size[k] > n * 0.002) main.push(k); });
  main.sort((a, b) => box[a][0] - box[b][0]);
  const boxes = main.map((k) => [...box[k]]);
  // loose pieces beside a figure (a ribbon, a hand prop) join it; specks and far ones are dropped
  const keep = new Uint8Array(size.length); main.forEach((k, i) => { keep[k] = i + 1; });
  box.forEach((b, k) => {
    if (!k || keep[k] || size[k] < n * 0.00002) return;
    const i = boxes.findIndex((m) => b[0] < m[2] + 4 && b[2] > m[0] - 4 && b[1] < m[3] && b[3] > m[1]);
    if (i >= 0) { keep[k] = i + 1; const m = boxes[i]; m[0] = Math.min(m[0], b[0]); m[1] = Math.min(m[1], b[1]); m[2] = Math.max(m[2], b[2]); m[3] = Math.max(m[3], b[3]); }
  });
  for (let i = 0; i < n; i++) mask[i] = keep[id[i]];
  return { own: mask, boxes, tone, gaps: gaps ?? true };
}

function distanceTo(seed, w, h) {   // the nearest seed of every cell (steps, not exact: only used for the paper)
  const from = new Int32Array(w * h).fill(-1), q = []; seed.forEach((s, i) => { if (s) { from[i] = i; q.push(i); } });
  for (let a = 0; a < q.length; a++) { const i = q[a], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && from[j] < 0) { from[j] = from[i]; q.push(j); } }
  return from;
}

/** overlap of two masks, 0 .. 1 */
export function iou(a, b) { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { if (a[k] && b[k]) i++; if (a[k] || b[k]) u++; } return u ? i / u : 0; }

export const GONE = 45;   // what a missing or an extra pixel counts for, next to the colour difference of the others

/**
 * One view: `ref` and `mod` are { px: RGBA, mask }, of the same size; tall = height of the drawn figure in px.
 * iou: overlap of the silhouettes. edge: mean distance between the outlines, % of the height. dE: mean colour difference (CIE76) where
 * both show the figure, over 3 x 3 px and not at the very edge. err: error a pixel (missing or extra = GONE), 0 outside both.
 */
export function measure(ref, mod, w, h, tall) {
  const A = ref.lab ??= blur(toLab(ref.px), w, h, 3, 1, ref.mask), B = blur(toLab(mod.px), w, h, 3, 1, mod.mask), a = ref.mask, b = mod.mask;
  const ea = outline(a, w, h), eb = outline(b, w, h), da = ref.toEdge ??= distance(ea, w, h), db = distance(eb, w, h), n = w * h;
  let s1 = 0, n1 = 0, s2 = 0, n2 = 0, sum = 0, cnt = 0;
  const err = new Float32Array(n), diff = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    if (ea[i]) { s1 += db[i]; n1++; } if (eb[i]) { s2 += da[i]; n2++; }
    if (a[i] && b[i]) {
      const L = B[i * 3] - A[i * 3], p = B[i * 3 + 1] - A[i * 3 + 1], q = B[i * 3 + 2] - A[i * 3 + 2], e = Math.sqrt(L * L + p * p + q * q);
      diff[i * 3] = L; diff[i * 3 + 1] = p; diff[i * 3 + 2] = q; err[i] = e;
      if (da[i] > 1 && db[i] > 1) { sum += e; cnt++; }
    } else if (a[i] || b[i]) err[i] = GONE;
  }
  return { iou: iou(a, b), edge: n1 && n2 ? ((s1 / n1 + s2 / n2) / 2 / tall) * 100 : NaN, dE: cnt ? sum / cnt : NaN, err, diff };
}

/** the places with the largest sum of errors: centre and half size in px, and what is wrong there */
export function worst(m, ref, mod, w, h, tall, most = 6) {
  const r = Math.max(4, Math.round(tall * 0.035)), W = w + 1, sum = new Float64Array(W * (h + 1)), out = [];
  for (let y = 0; y < h; y++) { let run = 0; for (let x = 0; x < w; x++) { run += Math.max(0, m.err[y * w + x] - 4); sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + run; } }
  const all = [], step = Math.max(2, r >> 1);
  for (let y = r; y < h - r; y += step) for (let x = r; x < w - r; x += step) all.push([sum[(y + r) * W + x + r] - sum[(y - r) * W + x + r] - sum[(y + r) * W + x - r] + sum[(y - r) * W + x - r], x, y]);
  all.sort((a, b) => b[0] - a[0]);
  for (const [score, x, y] of all) {
    if (out.length === most || score <= 0) break;
    if (out.some((o) => Math.abs(o.x - x) < 2 * r && Math.abs(o.y - y) < 2 * r)) continue;
    let gone = 0, extra = 0, colour = 0, k = 0; const mean = [0, 0, 0];
    for (let j = y - r; j < y + r; j++) for (let i = x - r; i < x + r; i++) {
      const p = j * w + i, a = ref.mask[p], b = mod.mask[p];
      if (a && !b) gone += GONE; else if (b && !a) extra += GONE; else if (a) { colour += m.err[p]; k++; for (let c = 0; c < 3; c++) mean[c] += m.diff[p * 3 + c]; }
    }
    out.push({ x, y, r, score: score / (4 * r * r), gone, extra, colour, mean: mean.map((v) => (k ? v / k : 0)) });
  }
  return out;
}

/** in words (zh-Hant) what is wrong at such a place */
export function words(p) {
  const all = p.gone + p.extra + p.colour, out = [];
  if (p.gone > all * 0.3) out.push('模型少了一塊'); if (p.extra > all * 0.3) out.push('模型多了一塊');
  if (p.colour > all * 0.4) {
    const [L, a, b] = p.mean, tone = [];
    if (Math.abs(L) > 3) tone.push(L > 0 ? '太亮' : '太暗'); if (Math.abs(a) > 4) tone.push(a > 0 ? '偏紅' : '偏綠'); if (Math.abs(b) > 4) tone.push(b > 0 ? '偏黃' : '偏藍');
    out.push(tone.length ? tone.join('、') : '花紋或明暗的位置不同');
  }
  return out.join('，') || '形狀和顏色都有差';
}

/** the shift and size of the model that make two small masks overlap most: the point (x, y) of the drawing shows the model's
 *  point ((x - cx - dx) / s + cx, (y - cy - dy) / s + cy). fixed: a size that must not change; first: the largest step in px. */
export function fit(ref, mod, w, h, { start = {}, fixed = null, first = Math.max(2, Math.round(h / 24)) } = {}) {
  const cx = w / 2, cy = h / 2;
  const score = ({ dx, dy, s }) => {
    let i = 0, u = 0;
    for (let y = 0; y < h; y++) { const v = Math.round((y - cy - dy) / s + cy) * w, in_ = v >= 0 && v < w * h; for (let x = 0; x < w; x++) { const a = ref[y * w + x], c = Math.round((x - cx - dx) / s + cx), b = in_ && c >= 0 && c < w ? mod[v + c] : 0; if (a && b) i++; if (a || b) u++; } }
    return u ? i / u : 0;
  };
  let best = { dx: 0, dy: 0, s: fixed ?? 1, ...start }; if (fixed) best.s = fixed; best.iou = score(best);
  for (let step = first; step >= 0.5; step /= 2) for (let again = true, k = 0; again && k < 20; k++) {
    again = false;
    for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], ...(fixed ? [] : [[0, 0, 1], [0, 0, -1], [0, 1, 1], [0, -1, -1], [0, -1, 1], [0, 1, -1]])]) {
      const t = { dx: best.dx + a * step, dy: best.dy + b * step, s: best.s * (1 + (c * step * 2) / h) }; t.iou = score(t);
      if (t.iou > best.iou + 1e-6) { best = t; again = true; }
    }
  }
  return best;
}
