// Three-view sheets. A sheet is the design SOURCE: it is drawn first, in real units, and the model reads its numbers.
// Every filled shape counts towards the silhouette that tools/check.mjs later compares the finished model with.
//
// Views (third-angle, +y up, the object's front faces +z):
//   front  seen from +z   h = +x        v = +y
//   side   seen from -x   h = +z        v = +y      (the front of the object points right)
//   top    seen from +y   h = +x        v = -z      (the front of the object points down)
//          with topAlong: 'z'           h = +z        v = +x      (long objects: lines up under the side view)
//   back   seen from -z   h = -x        v = +y      (optional)

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n = (v) => (Math.round(v * 100) / 100).toString();

export const INK = '#1d2733', PAPER = '#f4f3ee', RULE = '#d9dcd6', RULE2 = '#c3c9c6', DIM = '#b3402a';

/** Closed or open Catmull-Rom through points, as a cubic Bezier path in px. */
function smoothPath(p, closed) {
  const N = p.length, at = (i) => (closed ? p[(i + N) % N] : p[Math.max(0, Math.min(N - 1, i))]);
  let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 0; i < (closed ? N : N - 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return d + (closed ? 'Z' : '');
}

/** The pen a view is drawn with. All coordinates are [h, v] in the sheet's unit; see the table above for what h and v are. */
class Pen {
  constructor(sheet, S, ox, oy, mode) { Object.assign(this, { sheet, S, ox, oy, mode, out: [], over: [], m: [1, 0, 0, 1, 0, 0] }); }
  _p([h, v]) { const [a, b, c, d, e, f] = this.m, x = a * h + c * v + e, y = b * h + d * v + f; return [this.ox + x * this.S, this.oy - y * this.S]; }
  _scale() { const [a, b, c, d] = this.m; return Math.sqrt(Math.abs(a * d - b * c)) * this.S; }
  _style(o = {}, open = false) {
    const pal = (c) => this.sheet.colors[c] ?? c;
    const solid = o.t !== undefined; // t: a real thickness in units (wire, rope, twig) instead of a pen line
    const filled = !open && o.f !== undefined && o.f !== 'none';
    if (this.mode === 'sil') {
      if (o.sil === false || (!filled && !solid)) return null;
      return `${filled ? 'fill="#000"' : 'fill="none"'}${solid ? ` stroke="#000" stroke-width="${n(o.t * this._scale())}" stroke-linecap="round" stroke-linejoin="round"` : ''}`;
    }
    const line = this.mode === 'line';
    const fill = filled && !line ? `fill="${esc(pal(o.f))}"` : 'fill="none"';
    const s = solid ? pal(o.s ?? o.f ?? INK) : pal(o.s ?? INK), w = solid ? Math.max(1, o.t * this._scale()) : (o.w ?? 1.4);
    const stroke = o.s === 'none' && !solid ? (line && filled ? `stroke="${INK}" stroke-width="1"` : '') : `stroke="${esc(line ? INK : s)}" stroke-width="${n(line && solid ? 1.2 : w)}" stroke-linejoin="round" stroke-linecap="round"`;
    return `${fill} ${stroke}${o.o !== undefined ? ` opacity="${o.o}"` : ''}${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}`;
  }
  _add(tag, attrs, o, open) { const s = this._style(o, open); if (s !== null) this.out.push(`<${tag} ${attrs} ${s}/>`); return this; }
  /** Straight-edged closed outline. */
  shape(pts, o) { return this._add('path', `d="M${pts.map((p) => this._p(p).map(n).join(' ')).join('L')}Z"`, o); }
  /** Smooth closed outline through the points. */
  blob(pts, o) { return this._add('path', `d="${smoothPath(pts.map((p) => this._p(p)), true)}"`, o); }
  /** Straight open line. Give t for a real thickness. */
  line(pts, o) { return this._add('path', `d="M${pts.map((p) => this._p(p).map(n).join(' ')).join('L')}"`, o, true); }
  /** Smooth open line. Give t for a real thickness. */
  curve(pts, o) { return this._add('path', `d="${smoothPath(pts.map((p) => this._p(p)), false)}"`, o, true); }
  /** Free path: [['M',h,v],['L',h,v],['Q',h1,v1,h,v],['C',h1,v1,h2,v2,h,v],['Z']]. */
  path(cmds, o) {
    const d = cmds.map(([c, ...a]) => { let s = c; for (let i = 0; i < a.length; i += 2) s += this._p([a[i], a[i + 1]]).map(n).join(' ') + ' '; return s; }).join('');
    return this._add('path', `d="${d}"`, o, !(o && o.f));
  }
  /** Circle or ellipse; rot in degrees, counter-clockwise. */
  ellipse(h, v, rh, rv, o, rot = 0) {
    const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180), k = 0.5522847;
    const q = (a, b) => [h + a * rh * c - b * rv * s, v + a * rh * s + b * rv * c].flat();
    return this.path([['M', ...q(1, 0)], ['C', ...q(1, k), ...q(k, 1), ...q(0, 1)], ['C', ...q(-k, 1), ...q(-1, k), ...q(-1, 0)], ['C', ...q(-1, -k), ...q(-k, -1), ...q(0, -1)], ['C', ...q(k, -1), ...q(1, -k), ...q(1, 0)], ['Z']], o ?? {});
  }
  circle(h, v, r, o) { return this.ellipse(h, v, r, r, o); }
  /** Rectangle between two corners, r = corner radius. */
  rect(h0, v0, h1, v1, o, r = 0) {
    const [a, b, c, d] = [Math.min(h0, h1), Math.min(v0, v1), Math.max(h0, h1), Math.max(v0, v1)];
    if (!r) return this.shape([[a, b], [c, b], [c, d], [a, d]], o);
    return this.path([['M', a + r, b], ['L', c - r, b], ['Q', c, b, c, b + r], ['L', c, d - r], ['Q', c, d, c - r, d], ['L', a + r, d], ['Q', a, d, a, d - r], ['L', a, b + r], ['Q', a, b, a + r, b], ['Z']], o ?? {});
  }
  /** Draws fn twice: as is, and mirrored left-right about h = 0. */
  mirror(fn) { fn(this, 1); const m = this.m; this.m = [-m[0], -m[1], m[2], m[3], m[4], m[5]].map((x) => x); fn(this, -1); this.m = m; return this; }
  /** Draws fn in a local frame: moved to [h, v], turned rot degrees, scaled. */
  at(h, v, { rot = 0, scale = 1, flip = false } = {}, fn) {
    const old = this.m, c = Math.cos(rot * Math.PI / 180) * scale, s = Math.sin(rot * Math.PI / 180) * scale, k = flip ? -1 : 1;
    const [a, b, cc, d, e, f] = old, L = [c * k, s * k, -s, c, h, v];
    this.m = [a * L[0] + cc * L[1], b * L[0] + d * L[1], a * L[2] + cc * L[3], b * L[2] + d * L[3], a * L[4] + cc * L[5] + e, b * L[4] + d * L[5] + f];
    fn(this); this.m = old; return this;
  }
  /** Dimension line from a to b, pushed off sideways by off units; the text defaults to the measured length. */
  dim(a, b, text, off = 0) {
    if (this.mode !== 'color') return this;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / L * off, ny = (b[0] - a[0]) / L * off;
    const [p, q, p2, q2] = [a, b, [a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny]].map((x) => this._p(x));
    const ang = Math.atan2(q2[1] - p2[1], q2[0] - p2[0]), mid = [(p2[0] + q2[0]) / 2, (p2[1] + q2[1]) / 2];
    const tick = ([x, y], k) => `M${n(x + k * 7 * Math.cos(ang - 0.35))} ${n(y + k * 7 * Math.sin(ang - 0.35))}L${n(x)} ${n(y)}L${n(x + k * 7 * Math.cos(ang + 0.35))} ${n(y + k * 7 * Math.sin(ang + 0.35))}`;
    let deg = ang * 180 / Math.PI; if (deg > 90.5 || deg < -89.5) deg += 180;
    const label = text ?? `${n(L)} ${this.sheet.unit}`;
    this.over.push(`<path d="M${n(p[0])} ${n(p[1])}L${n(p2[0])} ${n(p2[1])}M${n(q[0])} ${n(q[1])}L${n(q2[0])} ${n(q2[1])}" stroke="${DIM}" stroke-width=".7" opacity=".55" fill="none"/><path d="M${n(p2[0])} ${n(p2[1])}L${n(q2[0])} ${n(q2[1])}${tick(p2, 1)}${tick(q2, -1)}" stroke="${DIM}" stroke-width="1" fill="none"/>`
      + `<text transform="translate(${n(mid[0])} ${n(mid[1])}) rotate(${n(deg)})" y="-4" text-anchor="middle" font-size="12.5" fill="${DIM}" stroke="${PAPER}" stroke-width="3.5" paint-order="stroke">${esc(label)}</text>`);
    return this;
  }
  /** Leader line from a point on the drawing to a label. */
  note(at, to, text) {
    if (this.mode !== 'color') return this;
    const p = this._p(at), q = this._p(to), left = q[0] < p[0];
    this.over.push(`<circle cx="${n(p[0])}" cy="${n(p[1])}" r="2.4" fill="${INK}"/><path d="M${n(p[0])} ${n(p[1])}L${n(q[0])} ${n(q[1])}h${left ? -10 : 10}" stroke="${INK}" stroke-width=".8" fill="none"/>`
      + `<text x="${n(q[0] + (left ? -14 : 14))}" y="${n(q[1] + 4)}" text-anchor="${left ? 'end' : 'start'}" font-size="13" fill="${INK}" stroke="${PAPER}" stroke-width="3.5" paint-order="stroke">${esc(text)}</text>`);
    return this;
  }
}

/** Which bounds a view spans, as [h0, h1, v0, v1]. */
export function extent(sheet, view) {
  const { x, y, z } = sheet.bounds;
  if (view === 'front') return [x[0], x[1], y[0], y[1]];
  if (view === 'back') return [-x[1], -x[0], y[0], y[1]];
  if (view === 'side') return [z[0], z[1], y[0], y[1]];
  return sheet.topAlong === 'z' ? [z[0], z[1], x[0], x[1]] : [x[0], x[1], -z[1], -z[0]];
}

export function defineSheet(s) {
  const colors = Object.fromEntries((s.palette ?? []).map((c) => [c.key, c.hex]));
  return { unit: 'mm', layout: 'tall', topAlong: 'x', notes: [], ...s, colors };
}

/** One view alone, exactly filling its bounds plus pad (a fraction of the larger side). mode: 'color' | 'sil' | 'line'. */
export function renderView(sheet, view, { mode = 'color', size = 1000, pad = 0.06 } = {}) {
  const [h0, h1, v0, v1] = extent(sheet, view), big = Math.max(h1 - h0, v1 - v0), p = big * pad, S = size / (big + 2 * p);
  const W = (h1 - h0 + 2 * p) * S, H = (v1 - v0 + 2 * p) * S, pen = new Pen(sheet, S, (p - h0) * S, (v1 + p) * S, mode);
  sheet.views[view](pen);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(W)} ${n(H)}" width="${n(W)}" height="${n(H)}" font-family="'Noto Sans TC','Noto Sans CJK TC','PingFang TC','Microsoft JhengHei',sans-serif">${pen.out.join('')}${mode === 'color' ? pen.over.join('') : ''}</svg>`;
}

const LABEL = { front: '前視 FRONT', side: '側視 SIDE', top: '俯視 TOP', back: '後視 BACK' };

/** The whole sheet: three views on one grid at one scale, palette, notes. */
export function renderSheet(sheet) {
  const names = ['front', 'side', 'top', 'back'].filter((v) => sheet.views[v]);
  const ext = Object.fromEntries(names.map((v) => { const e = extent(sheet, v); return [v, { w: e[1] - e[0], h: e[3] - e[2], e }]; }));
  const M = 90, GAP = 130, HEAD = 110, SIDEBAR = 330, long = sheet.layout === 'long';
  // long: [side ][front]      tall: [front][side]
  //       [top  ][notes]            [top  ][notes]
  const A = long ? 'side' : 'front', B = long ? 'front' : 'side';
  const colW = [Math.max(ext[A].w, ext.top.w), ext[B].w + (ext.back ? ext.back.w : 0)], rowH = [Math.max(ext[A].h, ext[B].h), ext.top.h];
  const S = Math.min((1720 - 2 * M - GAP * (ext.back ? 2 : 1)) / (colW[0] + colW[1]), (1500 - HEAD - M - GAP) / (rowH[0] + rowH[1]), 760 / rowH[0]);
  const x0 = M, x1 = M + colW[0] * S + GAP, y0 = HEAD + 40, y1 = y0 + rowH[0] * S + GAP;
  const W = Math.max(x1 + colW[1] * S + (ext.back ? GAP : 0) + M, x1 + SIDEBAR + M, 1100);
  const notesH = 60 + sheet.palette.length * 26 + sheet.notes.length * 24;
  const H = Math.max(y1 + rowH[1] * S + 96, y1 + notesH);
  const place = { [A]: [x0 + (colW[0] - ext[A].w) / 2 * S, y0], [B]: [x1, y0], top: [x0 + (colW[0] - ext.top.w) / 2 * S, y1] };
  if (ext.back) place.back = [x1 + ext[B].w * S + GAP, y0];
  const body = names.map((v) => {
    const [px, py] = place[v], { e } = ext[v], pen = new Pen(sheet, S, px - e[0] * S, py + e[3] * S, 'color');
    sheet.views[v](pen);
    const foot = v === 'top' ? '' : `<path d="M${n(px - 24)} ${n(py + e[3] * S)}H${n(px + ext[v].w * S + 24)}" stroke="${INK}" stroke-width="1.2" opacity=".55"/>`;
    return `<g>${foot}${pen.out.join('')}${pen.over.join('')}<text x="${n(px)}" y="${n(py + ext[v].h * S + 66)}" font-size="15" font-weight="700" fill="${INK}">${LABEL[v]}</text></g>`;
  }).join('\n');
  const g = sheet.grid * S, lines = [];
  for (let x = x0 % g, i = 0; x < W; x += g, i++) lines.push(`M${n(x)} 0V${n(H)}`);
  for (let y = (y0 + ext[A].e[3] * S) % g; y < H; y += g) lines.push(`M0 ${n(y)}H${n(W)}`);
  let ty = y1 + 6; const nx = x1;
  const side = [`<text x="${n(nx)}" y="${n(ty)}" font-size="15" font-weight="700" fill="${INK}">配色</text>`];
  for (const c of sheet.palette) { ty += 26; side.push(`<rect x="${n(nx)}" y="${n(ty - 14)}" width="34" height="18" rx="3" fill="${c.hex}" stroke="${INK}" stroke-width=".6"/><text x="${n(nx + 44)}" y="${n(ty)}" font-size="13" fill="${INK}">${esc(c.name)}　${c.hex}</text>`); }
  if (sheet.notes.length) { ty += 40; side.push(`<text x="${n(nx)}" y="${n(ty)}" font-size="15" font-weight="700" fill="${INK}">設計重點</text>`); }
  for (const t of sheet.notes) { ty += 24; side.push(`<text x="${n(nx)}" y="${n(ty)}" font-size="13.5" fill="${INK}">・${esc(t)}</text>`); }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(W)} ${n(H)}" width="${n(W)}" height="${n(H)}" font-family="'Noto Sans TC','Noto Sans CJK TC','PingFang TC','Microsoft JhengHei',sans-serif">
<title>${esc(sheet.title)}</title><rect width="${n(W)}" height="${n(H)}" fill="${PAPER}"/><path d="${lines.join('')}" stroke="${RULE}" stroke-width=".8" fill="none"/>
<text x="${x0}" y="56" font-size="30" font-weight="700" fill="${INK}">${esc(sheet.title)}</text><text x="${x0}" y="84" font-size="14.5" fill="#56616b">${esc(sheet.sub ?? '')}　·　1 格 = ${sheet.grid} ${sheet.unit}</text>
${body}
${side.join('')}
</svg>`;
}
