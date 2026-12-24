// 摩天輪 — three-view sheet. Drawn before the model; model.js reads every number, and every node of the steelwork, from here.
import { defineSheet } from '../../kit/sheet.js';

const TAU = Math.PI * 2, range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i)), mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);

export const D = { // metres
  base: { r: 13.4, y: 0.8 },                                                     // round plaza; y is the paving
  hub: { y: 18.65, flange: 1.35, axle: 0.3, bearing: 3.35 },                      // axle height; bearing: |z| of the two bearing housings
  wheel: { gondolas: 16, nodes: 64, z: 2, out: 13.15, in: 11.95, band: [13.24, 13.5], spoke: [1.2, 0.2], stations: [0, 0.12, 0.235, 0.35, 0.465, 0.58, 0.68, 0.77, 0.885, 1], tie: 7, mid: 4 },
  star: { tip: 5.3, short: 4.0, valley: 2.35, hole: 1.55, z: 2.2, rise: 0.34 },              // sunburst sign on both faces of the wheel
  // every rod in the steelwork is one of these: full thickness (w), and h when the section is flat
  rods: { rim: { w: 0.22 }, rim2: { w: 0.17 }, web: { w: 0.1 }, spoke: { w: 0.13 }, lace: { w: 0.07 }, ring: { w: 0.11 }, tie: { w: 0.12 }, pin: { w: 0.15 }, brace: { w: 0.045 }, cable: { w: 0.04 }, leg: { w: 0.2, h: 0.2 }, bar: { w: 0.11, h: 0.03 }, beam: { w: 0.15, h: 0.15 } },
  tower: { foot: [7.8, 1.55, 5.7], head: [0.85, 17.4, 3.35], half: [0.56, 0.3], panels: 14, cross: [6, 10], bays: 8 },
  // hanging from the pivot at y = 0; drawn and built at scale 1, hung at 'scale'
  gondola: { scale: 1.13, gores: 12, roof: [[0.1, -0.36], [0.24, -0.5], [0.5, -0.68], [0.86, -0.84], [1.18, -0.93], [1.42, -0.98]], scallop: 0.24, tub: [[0.34, -2.98], [0.62, -2.93], [0.92, -2.78], [1.14, -2.52], [1.24, -2.24], [1.24, -2.02], [1.2, -1.9]], rail: [1.2, -1.64], floor: -2.76, seat: -2.34 },
  drive: { angle: 17.5, r: 0.48, w: 0.3 },                                       // tyres under the rim, degrees either side of the bottom
  deck: { x: 5.4, z: [-4, 4.6], y: 2, rail: 1.05, stair: 2.6, exit: [-2.3, 1.8], run: 0.3, steps: 7, bay: 1.2 },
  cabin: { x: 3.9, z: 3.7, w: 1.7, d: 1.5, h: 2.25, roof: 0.85 },
  booth: { x: -7.4, z: 8.2, turn: -24, w: 2.3, d: 1.9, h: 2.5, roof: 1.15 },
  queue: [[[1.5, 7.2], [1.5, 11.8], [-4.2, 11.8]], [[-1.5, 7.2], [-1.5, 10.5], [-4.2, 10.5]]],   // [x, z]: from the booth to the stairs
  lamps: { r: 12.2, h: 4.3, at: [62, 119, 172, 232, 308, 8] },                   // degrees from +x towards the front
  trees: { r: 11.3, at: [[33, 3.5], [196, 3.8], [251, 3.4], [288, 3.7], [345, 3.3]] },
  benches: { r: 11.0, at: [48, 158, 20] },
  bunting: { y: 9.4 },                                                           // where the flag lines meet the legs
};

// ------------------------------------------------------------------ the space frame: nodes and members, no geometry
/** The drawing projects it, the model skins it, so both always agree. face: which way a flat bar or a gusset at that node looks. */
export class Frame {
  constructor() { this.nodes = []; this.members = []; this.gussets = []; }
  node(p) { this.nodes.push(p); return this.nodes.length - 1; }
  rod(a, b, kind, face = null) { this.members.push({ a, b, kind, face }); return this; }
  chain(ids, kind, { closed = false, face = null } = {}) { ids.forEach((a, i) => { if (closed || i < ids.length - 1) this.rod(a, ids[(i + 1) % ids.length], kind, face); }); return this; }
  /** Zigzag between two chords with the same number of nodes: A0-B1, B1-A2, A2-B3 … */
  lace(A, B, kind, face = null, start = 0) { for (let i = 0; i < A.length - 1; i++) (i + start) % 2 ? this.rod(B[i], A[i + 1], kind, face) : this.rod(A[i], B[i + 1], kind, face); return this; }
  /** Nodes along the straight line between two nodes; the ends are the nodes themselves. */
  between(a, b, ts) { return ts.map((t) => (t === 0 ? a : t === 1 ? b : this.node(mix(this.nodes[a], this.nodes[b], t)))); }
  /** Plate over a joint. along: direction of a chord that runs through the node without ending there. */
  gusset(id, face, reach, along = null) { this.gussets.push({ id, face, reach, along }); return this; }
}
export const polar = (r, a, z = 0) => [r * Math.cos(a), r * Math.sin(a), z];

/** The turning wheel, about the hub. Two lattice rims, 16 laced spokes a side, ties across. Nothing may cross the space a gondola turns through:
 *  a circle of about 3.45 m round each pivot, so the faces are tied only by the pivots themselves and at ring 'tie' and inwards. */
export function wheelFrame() {
  const W = D.wheel, f = new Frame(), step = TAU / W.nodes, per = W.nodes / W.gondolas, sides = [];
  for (const s of [1, -1]) {
    const z = s * W.z, face = [0, 0, s];
    const out = range(W.nodes, (i) => f.node(polar(W.out, i * step, z))), inn = range(W.nodes, (i) => f.node(polar(W.in, (i + 0.5) * step, z)));
    f.chain(out, 'rim', { closed: true }).chain(inn, 'rim2', { closed: true });
    inn.forEach((n, i) => { f.rod(out[i], n, 'web').rod(n, out[(i + 1) % W.nodes], 'web').gusset(n, face, 0.21); });
    out.forEach((n, i) => f.gusset(n, face, i % per ? 0.2 : 0.36));
    // each spoke is two chords that open from the hub to the two rim nodes beside the pivot
    const spokes = range(W.gondolas, (k) => { const a = k * per * step, off = Math.asin(W.spoke[1] / W.spoke[0]); return [-1, 1].map((q) => { const n = f.node(polar(W.spoke[0], a + q * off, z)), e = inn[(k * per + (q < 0 ? -1 : 0) + W.nodes) % W.nodes]; f.rod(n, e, 'spoke'); return f.between(n, e, W.stations); }); });
    spokes.forEach(([A, B], k) => { f.lace(A, B, 'lace', null, k % 2); const next = spokes[(k + 1) % W.gondolas][0]; for (const j of [W.mid, W.tie]) { f.rod(A[j], B[j], 'ring').rod(B[j], next[j], 'ring'); const dir = polar(1, k * per * step); f.gusset(A[j], face, 0.2, dir).gusset(B[j], face, 0.2, dir); } });
    // crossed cables to the middle of each bay
    range(W.gondolas, (k) => { const a = (k + 0.5) * per * step; for (const q of [-1, 1]) f.rod(f.node(polar(W.spoke[0], a + q * 0.62, z)), inn[k * per + (q < 0 ? 2 : 1)], 'cable'); });
    sides.push({ out, spokes });
  }
  const [F, B] = sides; range(W.gondolas, (k) => {
    f.rod(F.out[k * per], B.out[k * per], 'pin'); const n = (k + 1) % W.gondolas, a = F.spokes, b = B.spokes, j = W.tie;
    for (const q of [0, 1]) f.rod(a[k][q][j], b[k][q][j], 'tie'); f.rod(a[k][0][W.mid], b[k][1][W.mid], 'tie');
    f.rod(a[k][1][j], b[n][0][j], 'brace').rod(b[k][1][j], a[n][0][j], 'brace');
  });
  return f;
}
/** One A-frame. s: +1 front, -1 back. Four lattice columns' worth of nodes from two foot-to-head lines, and two cross beams. */
export function towerFrame(s) {
  const T = D.tower, f = new Frame(), norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const legs = [-1, 1].map((q) => {
    const foot = [q * T.foot[0], T.foot[1], s * T.foot[2]], head = [q * T.head[0], T.head[1], s * T.head[2]], d = norm(foot.map((v, k) => head[k] - v));
    const u = norm([q - q * d[0] * d[0], -q * d[0] * d[1], -q * d[0] * d[2]]), z = [0, 0, s], w = norm(z.map((v, k) => v - dot(z, d) * d[k] - dot(z, u) * u[k])); // u: outward in the plane of the A, w: away from the wheel
    const at = (i, a, b) => { const t = i / T.panels, h = T.half[0] + (T.half[1] - T.half[0]) * t; return mix(foot, head, t).map((v, k) => v + u[k] * h * a + w[k] * h * b); };
    const c = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => range(T.panels + 1, (i) => f.node(at(i, a, b)))), faces = [w, u.map((v) => -v), w.map((v) => -v), u];
    c.forEach((A, k) => { const B = c[(k + 1) % 4], n = faces[k]; f.rod(A[0], A[T.panels], 'leg', w).lace(A, B, 'bar', n, k % 2); for (let i = 0; i <= T.panels; i += 2) f.rod(A[i], B[i], 'bar', n); });
    return c;
  });
  for (const j of T.cross) { // cross beams run between the inner corners of the two legs
    const L = legs[0], R = legs[1], n = [0, 0, s], ts = range(T.bays + 1, (i) => i / T.bays), rows = [1, 2].map((c) => [0, 1].map((d) => { f.rod(L[c][j + d], R[c][j + d], 'beam', n); return f.between(L[c][j + d], R[c][j + d], ts); }));
    rows.forEach(([lo, hi]) => { f.lace(lo, hi, 'bar', n); for (let i = 1; i < T.bays; i += 2) f.rod(hi[i], lo[i], 'bar', n); }); for (const d of [0, 1]) f.lace(rows[0][d], rows[1][d], 'bar', [0, 1, 0]);
    for (const leg of legs) for (const d of [0, 1]) f.gusset(leg[1][j + d], n, 0.5, f.nodes[leg[1][T.panels]].map((v, k) => v - f.nodes[leg[1][0]][k]));
  }
  return f;
}

// ------------------------------------------------------------------ drawing helpers
const FLAT = { front: ([x, y]) => [x, y], side: ([, y, z]) => [z, y], top: ([x, , z]) => [x, -z] };
const PEN = { rim: 'red', rim2: 'red', pin: 'steel', cable: 'steel', brace: 'steel', leg: 'teal', bar: 'teal', beam: 'teal' }; // everything else is cream
/** Projects a frame: all members of one kind become one path, thin kinds first; an ink line round each kind keeps crossings readable. */
function steel(g, frame, view, { at = [0, 0, 0], keep = () => true, edge = 0.045 } = {}) {
  const P = frame.nodes.map((p) => FLAT[view](p.map((v, k) => v + at[k]))), kinds = [...new Set(frame.members.map((m) => m.kind))].sort((a, b) => D.rods[a].w - D.rods[b].w);
  for (const k of kinds) { const path = frame.members.filter((m) => m.kind === k && keep(frame.nodes[m.a], frame.nodes[m.b])).flatMap((m) => [['M', ...P[m.a]], ['L', ...P[m.b]]]); if (!path.length) continue; if (D.rods[k].w > 0.05) g.path(path, { s: '#4a5560', t: D.rods[k].w + edge, sil: false }); g.path(path, { s: PEN[k] ?? 'cream', t: D.rods[k].w }); }
  if (view === 'front') for (const { id, reach } of frame.gussets) if (keep(frame.nodes[id], frame.nodes[id])) g.circle(...P[id], reach * 0.78, { f: frame === wheel ? 'cream' : 'teal', w: 0.7 });
}
const COLORS = ['red', 'mustard', 'teal2', 'blue'], profile = (rows, h, v) => [...rows.map(([r, y]) => [h + r, v + y]), ...rows.slice().reverse().map(([r, y]) => [h - r, v + y])];
/** A gondola in elevation, hanging from [h, v]. */
function gondola(g, x0, y0, color, phase = 0) { g.at(x0, y0, { scale: D.gondola.scale }, () => hanging(g, 0, 0, color, phase)); }
function hanging(g, h, v, color, phase) {
  const G = D.gondola, gore = TAU / G.gores, x = (r, a) => h + r * Math.sin(a), up = [...G.roof].reverse(), last = G.roof[G.roof.length - 1], lip = G.tub[G.tub.length - 1];
  g.shape([[h - 0.16, v + 0.02], [h + 0.16, v + 0.02], [h + 0.1, v - 0.42], [h - 0.1, v - 0.42]], { f: 'gold' }); phase ? g.rect(h - 0.46, v - 0.17, h + 0.46, v + 0.17, { f: 'gold' }, 0.06) : g.circle(h, v, 0.17, { f: 'steel' });
  g.rect(h - 0.05, v + G.floor, h + 0.05, v - 0.9, { f: 'gold', w: 0.8 }); for (const q of phase ? [0, 1.04] : [0.6, 1.2]) for (const k of [-1, 1]) g.line([[h + k * q, v + lip[1]], [h + k * q * 1.03, v - 0.95]], { s: 'gold', t: 0.052 }); for (let i = 0; i < 7; i++) g.line([[x(1.2, (i - 3) * gore), v + lip[1]], [x(1.2, (i - 3) * gore), v + G.rail[1]]], { s: 'gold', t: 0.026 });
  g.rect(h - 0.92, v + G.seat, h + 0.92, v - 1.78, { f: 'leather', w: 0.8 }, 0.1);
  g.shape(profile(G.tub, h, v), { f: color, w: 1.2 }); // tub, its cream drape and its ribs
  const drape = range(7, (i) => (i - 3.5) * gore); for (let i = 0; i < 6; i++) { const [a, b] = [drape[i], drape[i + 1]].map((q) => q + gore / 2), c = (a + b) / 2; g.path([['M', x(1.2, a), v + lip[1]], ['L', x(1.23, a), v - 2.03], ['Q', x(1.25, c), v - 2.34, x(1.23, b), v - 2.03], ['L', x(1.2, b), v + lip[1]], ['Z']], { f: 'cream', w: 0.8, sil: false }); }
  for (let i = 0; i < 6; i++) { const a = drape[i] + gore / 2; g.curve(G.tub.map(([r, y]) => [x(r, a), v + y]), { s: 'gold', w: 1, sil: false }); }
  g.line([[h - lip[0], v + lip[1]], [h + lip[0], v + lip[1]]], { s: 'gold', t: 0.09 }); g.line([[h - G.rail[0], v + G.rail[1]], [h + G.rail[0], v + G.rail[1]]], { s: 'gold', t: 0.06 });
  for (let i = -3; i <= 3; i++) { const a = Math.max(-Math.PI / 2, (i - 0.5) * gore), b = Math.min(Math.PI / 2, (i + 0.5) * gore), c = (a + b) / 2, low = v + last[1]; // canopy, one gore at a time
    g.path([['M', x(up[0][0], a), low], ...up.map(([r, y]) => ['L', x(r, a), v + y]), ...G.roof.map(([r, y]) => ['L', x(r, b), v + y]), ['L', x(last[0], b), low - 0.06], ['Q', x(last[0], c), low - G.scallop * 1.75, x(last[0], a), low - 0.06], ['Z']], { f: (i + phase + 8) % 2 ? 'cream' : color, w: 1 }); }
}
/** Tent roof on a square plan: hipped, a little hollow, with a scalloped edge. */
const tent = (g, h, v, half, rise, n, a = 'red') => { const e = [[1, 0], [0.62, 0.22], [0.3, 0.52], [0.06, 1]]; for (let i = 0; i < n; i++) { const [p, q] = [i, i + 1].map((k) => 2 * k / n - 1); g.path([['M', h + p * half, v], ...e.map(([k, y]) => ['L', h + p * half * k, v + y * rise]), ...e.slice().reverse().map(([k, y]) => ['L', h + q * half * k, v + y * rise]), ['L', h + q * half, v - 0.08], ['Q', h + (p + q) / 2 * half, v - 0.36, h + p * half, v - 0.08], ['Z']], { f: i % 2 ? 'cream' : a, w: 0.9 }); } g.circle(h, v + rise + 0.08, 0.12, { f: 'gold' }); };
const tree = (g, h, y, t) => { g.rect(h - 0.55, y, h + 0.55, y + 0.5, { f: 'stone' }, 0.06); g.rect(h - 0.08, y + 0.5, h + 0.08, y + t * 0.5, { f: 'wood' }); g.blob([[-1, 0.64], [-0.84, 0.86], [-0.35, 0.99], [0.3, 1], [0.84, 0.86], [1, 0.64], [0.72, 0.48], [0, 0.43], [-0.72, 0.48]].map(([a, b]) => [h + a * t * 0.31, y + b * t]), { f: 'leaf' }); };
const lamp = (g, h, y) => { const L = D.lamps.h; g.rect(h - 0.2, y, h + 0.2, y + 0.35, { f: 'iron' }, 0.05); g.rect(h - 0.06, y + 0.3, h + 0.06, y + L - 0.45, { f: 'iron' }); g.circle(h, y + L - 0.24, 0.27, { f: 'glow' }); };
export const spot = ({ r }, deg) => [r * Math.cos(deg * TAU / 360), r * Math.sin(deg * TAU / 360)]; // [x, z]
const flags = (g, a, b, sag) => { const p = range(16, (i) => { const t = i / 15, q = mix(a, b, t); return [q[0], q[1] - sag * 4 * t * (1 - t)]; }); g.line(p, { s: 'iron', w: 1 }); for (let i = 1; i < 15; i++) g.shape([[p[i][0] - 0.17, p[i][1]], [p[i][0] + 0.17, p[i][1]], [p[i][0], p[i][1] - 0.45]], { f: COLORS[i % 4], w: 0.6 }); };
/** Where a flag line meets the leg nearest to it: [x, y, z]. */
export const legAt = (x, z, y = D.bunting.y) => { const T = D.tower, t = (y - T.foot[1]) / (T.head[1] - T.foot[1]), p = mix(T.foot, T.head, t); return [Math.sign(x) * p[0], y, Math.sign(z) * p[2]]; };
const Y = D.base.y, HY = D.hub.y, W = D.wheel, tyreR = W.band[1] + D.drive.r, da = D.drive.angle * TAU / 360, drive = [tyreR * Math.sin(da), HY - tyreR * Math.cos(da)];
const pivots = range(W.gondolas, (k) => { const [x, y] = polar(W.out, k * TAU / W.gondolas - TAU / 4); return { x, y: HY + y, c: COLORS[k % 4] }; });
const wheel = wheelFrame(), towers = [towerFrame(1), towerFrame(-1)];

/** Platform, seen across h from h0 to h1. */
function platform(g, h0, h1) {
  const K = D.deck, y = K.y; g.rect(h0 + 0.12, Y, h1 - 0.12, y - 0.2, { f: 'teal', w: 1 }); for (let i = 0, n = Math.round((h1 - h0) / K.bay), q = (h1 - h0 - 0.24) / n; i < n; i++) { const a = h0 + 0.12 + i * q, b = a + q; g.line([[a, Y + 0.08], [b, y - 0.3]], { s: 'cream', w: 1.6, sil: false }).line([[a, y - 0.3], [b, Y + 0.08]], { s: 'cream', w: 1.6, sil: false }).line([[a, Y], [a, y - 0.24]], { s: 'cream', w: 2, sil: false }); }
  g.rect(h0, y - 0.24, h1, y, { f: 'red' }); g.line([[h0 + 0.05, y + K.rail], [h1 - 0.05, y + K.rail]], { s: 'cream', t: 0.07 }); g.line([[h0 + 0.05, y + 0.55], [h1 - 0.05, y + 0.55]], { s: 'cream', t: 0.045 }); for (let i = 0, n = Math.round((h1 - h0) / 1.2); i <= n; i++) { const h = h0 + 0.05 + (h1 - h0 - 0.1) * i / n; g.line([[h, y], [h, y + K.rail]], { s: 'cream', t: 0.07 }); }
}
/** Drive tyre on its stand, seen along the axle (wide) or edge on; the motor sits on the side away from the wheel. */
function driveUnit(g, h, v, wide) {
  for (const e of wide ? [-0.5, 0.5] : [-0.26, 0.26]) g.line([[h + e, D.deck.y], [h + (wide ? 0 : e), v]], { s: 'teal', t: 0.12 });
  if (wide) { g.circle(h, v, D.drive.r, { f: 'rubber' }); g.circle(h, v, 0.26, { f: 'gold' }); } else { const q = Math.sign(h); g.rect(h - D.drive.w / 2, v - D.drive.r, h + D.drive.w / 2, v + D.drive.r, { f: 'rubber' }, 0.08); g.rect(h + q * 0.26, v - 0.17, h + q * 1.36, v + 0.25, { f: 'iron' }, 0.05); }
}

export default defineSheet({
  id: 'ferris', title: '復古摩天輪', sub: '遊樂園老式摩天輪　·　全高 32 m　·　輪徑 27 m　·　16 個吊艙　·　圓形廣場 Ø 26.8 m', unit: 'm', grid: 2, layout: 'tall',
  bounds: { x: [-14.8, 14.8], y: [0, 32.2], z: [-13.4, 13.4] },
  palette: [
    { key: 'red', name: '輪圈、星芒、吊艙 一', hex: '#c93a2e' }, { key: 'mustard', name: '吊艙 二', hex: '#eaa52c' }, { key: 'teal2', name: '吊艙 三', hex: '#1f9490' }, { key: 'blue', name: '吊艙 四', hex: '#3566b0' },
    { key: 'cream', name: '輪幅與桁架 米白漆', hex: '#f1e7d0' }, { key: 'teal', name: '塔架 湖綠漆', hex: '#4f9d9a' }, { key: 'gold', name: '鍍金飾條', hex: '#d9a441' }, { key: 'glow', name: '暖白燈泡', hex: '#ffd98c' }, { key: 'stone', name: '石材', hex: '#b9ad9b' }, { key: 'paving', name: '廣場鋪面', hex: '#cdbfa8' },
    { key: 'steel', name: '鋼軸與鋼索', hex: '#8b949b' }, { key: 'leaf', name: '樹', hex: '#5f8f4e' }, { key: 'wood', name: '木板', hex: '#a5774a' }, { key: 'iron', name: '鑄鐵', hex: '#33413f' }, { key: 'rubber', name: '驅動輪胎', hex: '#2a2c2e' }, { key: 'leather', name: '座椅', hex: '#8a4b32' },
  ],
  notes: ['雙輪圈相距 4 m，中間只有吊艙軸；其他橫桿都在 9.5 m 半徑以內，吊艙轉一整圈都掃不到', '桿件分四級：輪圈 22、輪幅 13、斜撐 7～10、鋼索 4 公分', '輪子米白＋紅圈、塔架湖綠：轉的和不轉的一眼分開', '吊艙是魅力所在：傘頂 12 瓣扇形邊，桶身有垂幔、肋條、欄杆', '星芒蓋住 32 根輪幅匯集的地方，中心才不會亂', '最低的吊艙底離平台 11 公分，只有停在平台的那一艙能開門'],
  views: {
    front(g) {
      const K = D.deck, B = D.booth, R = D.base.r, back = (deg) => deg > 180;
      g.rect(-R, 0, R, 0.5, { f: 'stone' }, 0.1); g.rect(-R + 0.2, 0.5, R - 0.2, Y, { f: 'paving' }, 0.08);
      for (const [d, t] of D.trees.at) if (back(d)) tree(g, spot(D.trees, d)[0], Y, t); for (const d of D.lamps.at) if (back(d)) lamp(g, spot(D.lamps, d)[0], Y);
      for (const d of D.lamps.at) if (back(d)) { const [x, z] = spot(D.lamps, d), p = legAt(x, z); flags(g, [x, Y + D.lamps.h - 0.5], [p[0], p[1]], 1.1); }
      // the wheel, near side only: the far side lies exactly behind it
      steel(g, wheel, 'front', { at: [0, HY, 0], keep: (a, b) => a[2] > 0 && b[2] > 0 });
      const mid = (W.band[0] + W.band[1]) / 2, t = W.band[1] - W.band[0]; g.circle(0, HY, mid, { s: '#4a5560', t: t + 0.05, sil: false }); g.circle(0, HY, mid, { s: 'red', t }); for (let i = 0; i < 96; i++) { const [x, y] = polar(mid, (i + 0.5) / 96 * TAU); g.circle(x, HY + y, 0.075, { f: 'glow', s: 'none' }); }
      for (const p of pivots) gondola(g, p.x, p.y, p.c);
      const S = D.star; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, q = TAU / 32, r = i % 2 ? S.short : S.tip, P = (rad, b) => { const [x, y] = polar(rad, b); return [x, HY + y]; }; g.shape([P(S.hole, a), P(S.valley, a - q), P(r, a)], { f: i % 2 ? 'gold' : 'red', w: 1 }); g.shape([P(S.hole, a), P(r, a), P(S.valley, a + q)], { f: i % 2 ? 'cream' : '#a52a22', w: 1 }); }
      g.circle(0, HY, S.hole + 0.1, { f: 'gold' }); g.circle(0, HY, D.hub.flange, { f: 'cream' }); for (let i = 0; i < 16; i++) { const [x, y] = polar(S.hole + 0.02, (i + 0.5) / 16 * TAU); g.circle(x, HY + y, 0.08, { f: 'glow', s: 'none' }); }
      // platform with everything on it
      for (const q of [-1, 1]) driveUnit(g, q * drive[0], drive[1], true);
      platform(g, -K.x, K.x); g.shape([[K.x, Y], [K.x + K.steps * K.run, Y], [K.x, K.y]], { f: 'wood' });
      const C = D.cabin; g.rect(C.x - C.w / 2, K.y, C.x + C.w / 2, K.y + C.h, { f: 'cream' }); g.rect(C.x - C.w / 2, K.y, C.x + C.w / 2, K.y + 0.85, { f: 'blue' }); g.rect(C.x - 0.65, K.y + 1, C.x + 0.65, K.y + 1.95, { f: '#a9cdd0' }, 0.08); tent(g, C.x, K.y + C.h, C.w / 2 + 0.28, C.roof, 5, 'blue');
      g.rect(-K.stair / 2, Y, K.stair / 2, K.y, { f: 'wood' }); for (let i = 1; i < K.steps; i++) g.line([[-K.stair / 2, Y + i * (K.y - Y) / K.steps], [K.stair / 2, Y + i * (K.y - Y) / K.steps]], { w: 1 });
      steel(g, towers[0], 'front'); for (const [o, t] of [[0.24, 0.07], [0.86, 0.04]]) { const T = D.tower; g.line([[T.foot[0] - 0.55 + (T.half[0] + o) * 0.916, T.foot[1] + 1.2 + (T.half[0] + o) * 0.402], [T.head[0] + 0.2 + (T.half[1] + o) * 0.916, T.head[1] - 0.45 + (T.half[1] + o) * 0.402]], { s: 'cream', t }); } for (const q of [-1, 1]) { g.shape([[-1.15, 0], [1.15, 0], [0.8, 0.62], [-0.8, 0.62]].map(([x, y]) => [q * D.tower.foot[0] + x, Y + y]), { f: 'stone' }); g.shape([[-0.78, 0.62], [0.78, 0.62], [0.72, 0.92], [0.2, 1.72], [-0.98, 1.72], [-0.82, 0.95]].map(([x, y]) => [q * (D.tower.foot[0] + x), Y + y]), { f: 'teal' }); }
      const nj = D.tower.cross[0], ny = D.tower.foot[1] + (nj + 0.5) / D.tower.panels * (D.tower.head[1] - D.tower.foot[1]); g.rect(-2.9, ny - 0.62, 2.9, ny + 0.62, { f: 'red', s: 'gold', w: 3 }, 0.3); g.rect(-2.55, ny - 0.36, 2.55, ny + 0.36, { f: 'cream', w: 0.8 }, 0.2);
      g.shape([[-1.31, HY - 1.6], [1.31, HY - 1.6], [1.15, HY - 0.75], [-1.15, HY - 0.75]], { f: 'teal' }); g.blob([[-0.76, HY - 0.72], [0.76, HY - 0.72], [0.62, HY + 0.05], [0.4, HY + 0.52], [0, HY + 0.66], [-0.4, HY + 0.52], [-0.62, HY + 0.05]], { f: 'iron' }); g.circle(0, HY, 0.42, { f: 'gold' });
      // front of the plaza
      for (const d of D.lamps.at) if (!back(d)) { const [x, z] = spot(D.lamps, d), p = legAt(x, z); flags(g, [x, Y + D.lamps.h - 0.5], [p[0], p[1]], 1.1); }
      for (const [d, h] of D.trees.at) if (!back(d)) tree(g, spot(D.trees, d)[0], Y, h);
      for (const line of D.queue) for (let i = 0; i < line.length - 1; i++) { const [a, b] = [line[i], line[i + 1]]; for (const y of [0.55, 1]) g.line([[a[0], Y + y], [b[0], Y + y]], { s: 'gold', t: 0.05 }); const n = Math.max(1, Math.round(Math.abs(b[0] - a[0]) / 1.4)); for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n; g.line([[x, Y], [x, Y + 1.05]], { s: 'gold', t: 0.08 }); } }
      for (const d of D.benches.at) { const [x] = spot(D.benches, d); g.rect(x - 0.6, Y + 0.42, x + 0.6, Y + 0.9, { f: 'wood' }, 0.05); g.rect(x - 0.6, Y, x - 0.5, Y + 0.45, { f: 'iron' }); g.rect(x + 0.5, Y, x + 0.6, Y + 0.45, { f: 'iron' }); }
      for (const d of D.lamps.at) if (!back(d)) lamp(g, spot(D.lamps, d)[0], Y);
      const wide = 1.44; g.rect(B.x - wide, Y, B.x + wide, Y + B.h, { f: 'cream' }); g.rect(B.x - wide, Y, B.x + wide, Y + 0.95, { f: 'red' }); g.rect(B.x - 0.7, Y + 1.1, B.x + 0.7, Y + 2.1, { f: '#4b3a30' }, 0.3); g.rect(B.x - wide - 0.1, Y + 0.95, B.x + wide + 0.1, Y + 1.07, { f: 'wood' }); tent(g, B.x, Y + B.h, 1.97, B.roof, 8);
      g.dim([-W.band[1], HY], [W.band[1], HY], '輪徑 27.0 m', 14.6).dim([-14.8, 0], [-14.8, 32.15], '32 m', 1.2).dim([-T0(0), 0], [T0(0), 0], '塔腳 15.6 m', -1.3);
      g.note([-9.3, 27.8], [-10.6, 31.2], '吊艙間距 5.1 m').note([4.4, HY + 1.6], [15.2, 21.5], '星芒 Ø 10.6').note([-6.1, 5.8], [-13.4, 8.5], 'A 字塔架').note([drive[0], drive[1]], [10.2, 7.2], '驅動輪');
    },
    side(g) {
      const K = D.deck, B = D.booth, R = D.base.r, left = (deg) => deg > 90 && deg < 270; // the viewer stands at -x
      g.rect(-R, 0, R, 0.5, { f: 'stone' }, 0.1); g.rect(-R + 0.2, 0.5, R - 0.2, Y, { f: 'paving' }, 0.08);
      for (const [d, t] of D.trees.at) if (!left(d)) tree(g, spot(D.trees, d)[1], Y, t);
      for (const d of D.lamps.at) if (!left(d)) { const [x, z] = spot(D.lamps, d), p = legAt(x, z); lamp(g, z, Y); flags(g, [z, Y + D.lamps.h - 0.5], [p[2], p[1]], 1.1); }
      platform(g, ...K.z); for (let i = 0; i < K.steps; i++) g.rect(K.z[1] + i * K.run, Y, K.z[1] + (i + 1) * K.run, K.y - i * (K.y - Y) / K.steps, { f: 'wood', w: 0.8 });
      g.line([[K.z[1], K.y + K.rail], [K.z[1] + K.steps * K.run, Y + K.rail]], { s: 'cream', t: 0.07 }); g.line([[K.z[1] + K.steps * K.run, Y], [K.z[1] + K.steps * K.run, Y + K.rail]], { s: 'cream', t: 0.08 });
      const C = D.cabin; g.rect(C.z - C.d / 2, K.y, C.z + C.d / 2, K.y + C.h, { f: 'cream' }); g.rect(C.z - C.d / 2, K.y, C.z + C.d / 2, K.y + 0.85, { f: 'blue' }); g.rect(C.z - 0.52, K.y + 1, C.z + 0.52, K.y + 1.95, { f: '#a9cdd0' }, 0.08); tent(g, C.z, K.y + C.h, C.d / 2 + 0.28, C.roof, 5, 'blue');
      // wheel edge on
      steel(g, wheel, 'side', { at: [0, HY, 0], keep: (a) => a[0] <= 0.5 }); for (const q of [-1, 1]) { g.rect(q * W.z - 0.17, HY - W.band[1], q * W.z + 0.17, HY + W.band[1], { f: 'red' }); const S = D.star, zs = S.z + S.rise; g.shape([[S.z, -S.tip], [zs, -S.hole], [zs + 0.18, -S.hole - 0.2], [zs + 0.18, S.hole + 0.2], [zs, S.hole], [S.z, S.tip]].map(([z, y]) => [q * z, HY + y]), { f: 'gold' }); driveUnit(g, q * W.z, drive[1], false); }
      for (const p of [...pivots].sort((a, b) => b.x - a.x)) if (p.x < 0.5) gondola(g, 0, p.y, p.c, 1);
      { const F = D.hub.flange, z = W.z; g.rect(-3.9, HY - D.hub.axle, 3.9, HY + D.hub.axle, { f: 'steel' }, 0.08); g.shape([[-z + 0.06, -F], [-z + 0.1, -F + 0.12], [-0.6, -0.6], [0.6, -0.6], [z - 0.1, -F + 0.12], [z - 0.06, -F], [z + 0.06, -F], [z + 0.06, F], [z - 0.06, F], [z - 0.1, F - 0.12], [0.6, 0.6], [-0.6, 0.6], [-z + 0.1, F - 0.12], [-z + 0.06, F], [-z - 0.06, F], [-z - 0.06, -F]].map(([h, v]) => [h, HY + v]), { f: 'cream' }); }
      for (const t of towers) steel(g, t, 'side', { keep: (a) => a[0] < 0 || true });
      const nj = D.tower.cross[0], nt = (nj + 0.5) / D.tower.panels, ny = D.tower.foot[1] + nt * (D.tower.head[1] - D.tower.foot[1]), nz = D.tower.foot[2] + nt * (D.tower.head[2] - D.tower.foot[2]); g.rect(nz + 0.5, ny - 0.62, nz + 0.72, ny + 0.62, { f: 'red' }, 0.05);
      for (const q of [-1, 1]) { g.shape([[-1.15, 0], [1.15, 0], [0.8, 0.62], [-0.8, 0.62]].map(([x, y]) => [q * D.tower.foot[2] + x, Y + y]), { f: 'stone' }); g.shape([[-0.78, 0.62], [0.78, 0.62], [0.7, 0.95], [0.45, 1.72], [-0.75, 1.72], [-0.78, 0.95]].map(([x, y]) => [q * (D.tower.foot[2] + x), Y + y]), { f: 'teal' }); g.at(q * D.hub.bearing, 0, {}, (p) => { p.rect(-0.53, HY - 1.6, 0.53, HY - 0.67, { f: 'teal' }); p.rect(-0.31, HY - 0.72, 0.31, HY + 0.62, { f: 'iron' }, 0.08); p.rect(q * 0.31, HY - 0.44, q * 0.6, HY + 0.44, { f: 'gold' }, 0.1); }); }
      for (const d of D.lamps.at) if (left(d)) { const [x, z] = spot(D.lamps, d), p = legAt(x, z); flags(g, [z, Y + D.lamps.h - 0.5], [p[2], p[1]], 1.1); }
      for (const [d, t] of D.trees.at) if (left(d)) tree(g, spot(D.trees, d)[1], Y, t); for (const d of D.lamps.at) if (left(d)) lamp(g, spot(D.lamps, d)[1], Y);
      for (const y of [0.55, 1]) g.line([[7.2, Y + y], [11.8, Y + y]], { s: 'gold', t: 0.05 }); for (const z of [7.2, 8.7, 10.5, 11.8]) g.line([[z, Y], [z, Y + 1.05]], { s: 'gold', t: 0.08 });
      const wide = 1.34; g.rect(B.z - wide, Y, B.z + wide, Y + B.h, { f: 'cream' }); g.rect(B.z - wide, Y, B.z + wide, Y + 0.95, { f: 'red' }); tent(g, B.z, Y + B.h, 1.86, B.roof, 8);
      g.dim([-D.wheel.z, 32.2], [D.wheel.z, 32.2], '輪圈間距 4.0 m', 0.9).dim([-D.tower.foot[2], 0], [D.tower.foot[2], 0], '塔腳 11.4 m', -1.3).note([D.hub.bearing, 19.1], [8.6, 21.6], '軸承座').note([5.1, 5.6], [10.2, 13], '塔架向內傾 8°').note([-0.9, 9.4], [-9.2, 14], '橫桿在吊艙掃掠圈外');
    },
    top(g) {
      const K = D.deck, B = D.booth, R = D.base.r;
      g.circle(0, 0, R, { f: 'stone', w: 1.8 }); g.circle(0, 0, R - 0.45, { f: 'paving' });
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; g.shape([polar(3, a - 0.19), polar(R - 1.8, a), polar(3, a + 0.19)].map((p) => p.slice(0, 2)), { f: i % 2 ? '#b98a6a' : '#e2d7c3', w: 0.7, sil: false }); } for (const r of [R - 1.8, 9, 6.4]) g.circle(0, 0, r, { s: '#8f8371', w: 1 });
      for (const [d, t] of D.trees.at) { const [x, z] = spot(D.trees, d); g.circle(x, -z, 0.6, { f: 'stone' }); g.blob(range(16, (i) => { const p = polar(t * 0.31 * (i % 2 ? 0.93 : 1.05), i / 16 * TAU); return [x + p[0], -z + p[1]]; }), { f: 'leaf' }); }
      for (const d of D.benches.at) { const [x, z] = spot(D.benches, d); g.at(x, -z, { rot: -d + 90 }, (p) => p.rect(-0.8, -0.28, 0.8, 0.28, { f: 'wood' }, 0.06)); }
      for (const line of D.queue) { g.line(line.map(([x, z]) => [x, -z]), { s: 'gold', t: 0.08 }); line.forEach(([x, z]) => g.circle(x, -z, 0.13, { f: 'gold' })); }
      g.rect(-K.stair / 2, -K.z[1] - K.steps * K.run, K.stair / 2, -K.z[1], { f: 'wood' }); for (let i = 1; i < K.steps; i++) g.line([[-K.stair / 2, -K.z[1] - i * K.run], [K.stair / 2, -K.z[1] - i * K.run]], { w: 0.8 });
      g.rect(K.x, -K.exit[0] - K.exit[1] / 2, K.x + K.steps * K.run, -K.exit[0] + K.exit[1] / 2, { f: 'wood' }); for (let i = 1; i < K.steps; i++) g.line([[K.x + i * K.run, -K.exit[0] - K.exit[1] / 2], [K.x + i * K.run, -K.exit[0] + K.exit[1] / 2]], { w: 0.8 });
      g.rect(-K.x, -K.z[1], K.x, -K.z[0], { f: 'wood', s: 'cream', w: 3 }); for (let v = -K.z[1] + 0.3; v < -K.z[0]; v += 0.3) g.line([[-K.x, v], [K.x, v]], { s: '#7d5633', w: 0.7 });
      for (const x of [-1, 1]) for (const z of [-1, 1]) { g.rect(x * D.tower.foot[0] - 1.15, z * D.tower.foot[2] - 1.15, x * D.tower.foot[0] + 1.15, z * D.tower.foot[2] + 1.15, { f: 'stone' }, 0.1); g.rect(x * drive[0] - D.drive.r, z * W.z - D.drive.w / 2, x * drive[0] + D.drive.r, z * W.z + D.drive.w / 2, { f: 'rubber' }, 0.08); }
      const C = D.cabin, hip = (p, w, d, n, a) => { for (const [ax, bx, len] of [[[1, 0], [0, 1], [d, w]], [[-1, 0], [0, 1], [d, w]], [[0, 1], [1, 0], [w, d]], [[0, -1], [1, 0], [w, d]]]) for (let i = 0; i < n; i++) { const [s, t] = [i, i + 1].map((k) => (2 * k / n - 1) * len[0]); p.shape([[ax[0] * len[1] + bx[0] * s, ax[1] * len[1] + bx[1] * s], [ax[0] * len[1] + bx[0] * t, ax[1] * len[1] + bx[1] * t], [0, 0]], { f: i % 2 ? 'cream' : a, w: 0.8 }); } p.circle(0, 0, 0.13, { f: 'gold' }); };
      for (const t of towers) steel(g, t, 'top');
      steel(g, wheel, 'top', { at: [0, 0, 0], keep: (a, b) => a[1] >= -0.5 && b[1] >= -0.5 }); for (const q of [-1, 1]) g.rect(-W.band[1], q * W.z - 0.17, W.band[1], q * W.z + 0.17, { f: 'red' });
      g.rect(-0.6, -W.z, 0.6, W.z, { f: 'cream' }); g.rect(-D.hub.axle, -3.9, D.hub.axle, 3.9, { f: 'steel' }); for (const q of [-1, 1]) g.rect(-0.72, q * D.hub.bearing - 0.38, 0.72, q * D.hub.bearing + 0.38, { f: 'iron' }, 0.1);
      for (const p of [...pivots].sort((a, b) => a.y - b.y)) if (p.y >= HY - 0.1) { const G = D.gondola, r = 1.42 * G.scale; for (let i = 0; i < 12; i++) { const a = (i - 0.5) / 12 * TAU, b = (i + 0.5) / 12 * TAU; g.shape([[p.x, 0], [p.x + r * Math.cos(a), r * Math.sin(a)], [p.x + r * 1.03 * Math.cos((a + b) / 2), r * 1.03 * Math.sin((a + b) / 2)], [p.x + r * Math.cos(b), r * Math.sin(b)]], { f: i % 2 ? 'cream' : p.c, w: 0.9 }); } g.circle(p.x, 0, 0.2, { f: 'gold' }); }
      g.at(C.x, -C.z, {}, (p) => hip(p, C.w / 2 + 0.28, C.d / 2 + 0.28, 5, 'blue')); g.at(B.x, -B.z, { rot: B.turn }, (p) => hip(p, B.w / 2 + 0.4, B.d / 2 + 0.4, 7, 'red'));
      for (const d of D.lamps.at) { const [x, z] = spot(D.lamps, d), p = legAt(x, z); g.line([[x, -z], [p[0], -p[2]]], { s: 'iron', w: 1 }); for (let i = 1; i < 12; i++) { const q = mix([x, -z], [p[0], -p[2]], i / 12); g.circle(q[0], q[1], 0.09, { f: COLORS[i % 4], w: 0.5 }); } g.circle(x, -z, 0.27, { f: 'glow' }); }
      g.dim([-R, 0], [R, 0], '廣場 Ø 26.8 m', 14.3).note([-7.4, -8.2], [-13.4, -12], '售票亭').note([3.9, -3.7], [13.2, -11], '控制室').note([0, -6], [6, -14.2], '入口階梯').note([6.6, 2.3], [13.6, 8.6], '出口階梯');
    },
  },
});
function T0() { return D.tower.foot[0]; }
