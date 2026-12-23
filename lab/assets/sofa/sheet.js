// 拉扣皮沙發 — three-view sheet. Drawn before the model; model.js reads every number and both construction curves from here.
import { defineSheet } from '../../kit/sheet.js';

export const D = {
  w: 210, d: 92, h: 76,
  inner: { x: 78, z: -19, y0: 22, lean: 8 },          // seat side of the arms (x) and of the back (z) at seat height; it leans out 8 degrees
  roll: { o: 15.5, y: 64.5, r: 11.5, from: 172, to: -76 }, // the scroll: o = distance outward from the seat side, angles in degrees, over the top
  outside: [[19.6, 56], [19.9, 42], [19.4, 28], [18.8, 14]], // plain outside panel under the scroll, [o, y]
  // tufting lattice. Columns run round the U: arm, corner, back, corner, arm. A button sits where column + row is even.
  tuft: { arm: 5, corner: 4, back: 16, rows: 7, row0: 18, pitch: 9.1, frontZ: 36, cornerL: 12, depth: 3.3, button: 1.25 },
  corner: { r: 3, grow: 0.8 },                        // plan radius of the corner = r + grow * o: crisp inside, full outside
  front: { z: 46, round: 3 },                         // the arms end here, with a rounded, pleated edge
  // scroll panel on the arm fronts, [o, y], clockwise from the bottom inside
  facing: { left: [[1.6, 16], [2.7, 26], [4.2, 38], [5.8, 50], [7.0, 58]], head: 8.1, a0: 206, a1: -48, right: [[17.6, 54.6], [16.1, 49], [15.5, 40], [15.2, 28], [14.8, 16]] },
  rail: { y0: 14, y1: 31.5, z: 41.5, channels: 12, buttonY: 23 },
  cushion: { n: 3, y0: 31, y1: 46.4, z0: -18.4, z1: 43.4, crown: 3.4, gap: 0.5, r: 5 },
  leg: { h: 14, x: 88, zf: 33, zb: -30, r: 4 },
  nail: { r: 0.62, pitch: 1.95 },
  // wool throw over the left arm, [o, y]: from the seat, up the tufting, over the scroll, hanging free outside
  throw: { z0: -2, z1: 28, thick: 0.6, path: [[-13, 50.6], [-5, 50.2], [-0.4, 51.6], [1.9, 57], [3.2, 66], [6.6, 73.2], [12.4, 76.4], [18.6, 76.2], [24.8, 72], [27.7, 65], [27.7, 50], [28.2, 38], [27.7, 25]] },
};

// ---------------------------------------------------------------- construction curves (the drawing and the model share them)
const RAD = Math.PI / 180, R = D.roll, T = D.tuft, sin = Math.sin, cos = Math.cos;
export const COLS = 2 * T.arm + 2 * T.corner + T.back;
/** The one cross-section, by length s in cm: seat side, over the scroll, tucked under. { o, y } and the outward normal { no, ny }. */
export const SECTION = (() => {
  const a0 = R.from * RAD, p1 = [R.o + R.r * cos(a0), R.y + R.r * sin(a0)], dir = [sin(a0), -cos(a0)], straight = (p1[1] - D.inner.y0) / dir[1], L = straight + (R.from - R.to) * RAD * R.r;
  const at = (s) => { if (s <= straight) { const k = s - straight; return { o: p1[0] + dir[0] * k, y: p1[1] + dir[1] * k, no: -dir[1], ny: dir[0] }; } const a = a0 - (s - straight) / R.r; return { o: R.o + R.r * cos(a), y: R.y + R.r * sin(a), no: cos(a), ny: sin(a) }; };
  return { at, L, straight, angle: (deg) => straight + (R.from - deg) * RAD * R.r };
})();
/** Plan of the U: column u, offset o outward -> { x, z, nx, nz } with n pointing outward. */
export function plan(u, o) {
  if (u > COLS / 2) { const p = plan(COLS - u, o); return { ...p, x: -p.x, nx: -p.nx }; }
  const armP = (T.frontZ - (D.inner.z + T.cornerL)) / T.arm, backP = 2 * (D.inner.x - T.cornerL) / T.back;
  if (u <= T.arm) return { x: -D.inner.x - o, z: T.frontZ - armP * u, nx: -1, nz: 0 };
  if (u >= T.arm + T.corner) return { x: -D.inner.x + T.cornerL + backP * (u - T.arm - T.corner), z: D.inner.z - o, nx: 0, nz: -1 };
  // straight, fillet, straight; eased so that the column pitch flows into the arm's and the back's
  const leg = T.cornerL + o, r = Math.min(leg, D.corner.r + D.corner.grow * Math.max(0, o)), st = leg - r, arc = r * Math.PI / 2, len = 2 * st + arc, m0 = Math.min(2.6, armP * T.corner / len), m1 = Math.min(2.6, backP * T.corner / len);
  const k = (u - T.arm) / T.corner, f = ((m0 + m1 - 2) * k + 3 - 2 * m0 - m1) * k * k + m0 * k, q = f * len, X = -D.inner.x - o, Z = D.inner.z - o;
  if (q < st) return { x: X, z: Z + leg - q, nx: -1, nz: 0 };
  if (q > st + arc) return { x: X + r + (q - st - arc), z: Z, nx: 0, nz: -1 };
  const a = (q - st) / r; return { x: X + r - r * cos(a), z: Z + r - r * sin(a), nx: -cos(a), nz: -sin(a) };
}
/** Point of the tufted shell's envelope (the line over the pillow tops) at lattice (column, row). */
export function envelope(u, v) { const s = SECTION.at(T.row0 + v * T.pitch), p = plan(u, s.o); return { p: [p.x, s.y, p.z], n: [p.nx * s.no, s.ny, p.nz * s.no] }; }
/** Outline of the arm front, [o, y]: seat side up, over the scroll, tucked, outside down. */
export const ARM_FRONT = [[-2.9, 14], ...Array.from({ length: 60 }, (_, i) => { const s = SECTION.at(SECTION.L * i / 59); return [s.o, s.y]; }), ...D.outside];
export const FACING = [...D.facing.left, ...Array.from({ length: 25 }, (_, i) => { const a = (D.facing.a0 + (D.facing.a1 - D.facing.a0) * i / 24) * RAD; return [R.o + D.facing.head * cos(a), R.y + D.facing.head * sin(a)]; }), ...D.facing.right];

// ---------------------------------------------------------------- drawing helpers
const PLEAT = (SECTION.L - T.row0) / T.pitch, ROW1 = T.rows - 1; // rows run on to PLEAT as straight pleats
/** Draws every pillow, fold and button that faces the viewer. proj: [x,y,z] -> [h, v]; face: normal -> how squarely it faces us. */
function tufts(g, proj, face, keep = () => true) {
  const P = (u, v) => proj(envelope(u, v).p), seen = (u, v) => { const e = envelope(u, v); return face(e.n) > 0.06 && keep(e.p, u); };
  const rows = []; for (let j = 0; j <= ROW1; j++) for (let i = -1; i <= COLS + 1; i++) if ((i + j) % 2) rows.push([i, j]);
  const inset = (i, j, k, lift) => { const c = [[-1, 0], [0, 1], [1, 0], [0, -1]], out = [], tip = (q) => [q[0], j + q[1] > ROW1 ? PLEAT - j : Math.max(-1, q[1])]; c.forEach((a, q) => { const b = tip(c[(q + 1) % 4]), A = tip(a), long = b[1] > 1 || A[1] > 1; for (let t = 0; t < 6; t++) { const w = t / 6; let x = A[0] + (b[0] - A[0]) * w, y = A[1] + (b[1] - A[1]) * w; if (long && y > 0) { x = Math.sign(A[0] + b[0]) * Math.min(1, (1 - (y / (PLEAT - j)) ** 6)); } out.push(P(i + x * k, j + y * k + lift)); } }); return out; };
  for (const [i, j] of rows) if (seen(i, j)) { g.blob(inset(i, j, 0.93, 0), { f: 'leather', s: 'valley', w: 1.1, sil: false }); g.blob(inset(i, j, 0.62, 0.1), { f: 'mid', s: 'none', sil: false }); g.blob(inset(i, j, 0.3, 0.18), { f: 'crest', s: 'none', sil: false }); }
  for (let j = 0; j <= ROW1; j++) for (let i = 0; i <= COLS; i++) if ((i + j) % 2 === 0 && seen(i, j)) { const [h, v] = P(i, j), q = Math.max(0.35, Math.abs(face(envelope(i, j).n))); g.circle(h, v, D.tuft.button * (0.6 + 0.4 * q), { f: 'button', s: 'valley', w: 1.2, sil: false }); g.circle(h - 0.35, v + 0.35, 0.4, { f: 'crest', s: 'none', sil: false }); }
}
const nails = (g, pts, pitch = D.nail.pitch) => { let acc = 0; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (acc < l) { g.circle(a[0] + (b[0] - a[0]) * acc / l, a[1] + (b[1] - a[1]) * acc / l, D.nail.r, { f: 'brass', s: 'wood', w: 0.6, sil: false }); acc += pitch; } acc -= l; } };
function leg(g, h) { // turned leg on a brass caster
  const side = (k) => [[2.6, 14], [2.7, 13], [2.1, 12.3], [3.6, 10.8], [3.9, 9.4], [3.1, 7.8], [2.0, 6.7], [2.3, 6.2], [1.7, 5.2]].map(([r, y]) => [h + k * r, y]);
  g.shape([...side(-1), ...side(1).reverse()], { f: 'wood' }); g.rect(h - 1.8, 3.6, h + 1.8, 5.6, { f: 'brass' }, 0.4); g.circle(h, 2.2, 2.2, { f: 'brass' }); g.circle(h, 2.2, 0.7, { f: 'wood', sil: false }); g.line([[h - 2.05, 12.4], [h + 2.05, 12.4]], { s: 'button', w: 1 });
}
const smoothed = (p) => { const at = (i) => p[Math.max(0, Math.min(p.length - 1, i))], out = []; for (let i = 0; i < p.length - 1; i++) for (let k = 0; k < 6; k++) { const t = k / 6, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); } return [...out, p[p.length - 1]]; };
const cw = 2 * (D.inner.x - 0.3) / D.cushion.n; // cushion pitch

export default defineSheet({
  id: 'sofa', title: '拉扣皮沙發', sub: '三人座捲臂拉扣沙發　·　寬 210 × 深 92 × 高 76 cm　·　座高 49 cm　·　扶手與靠背同高', unit: 'cm', grid: 10, layout: 'tall',
  bounds: { x: [-105, 106.6], y: [0, 76], z: [-46, 46] },
  palette: [
    { key: 'leather', name: '皮面 干邑棕', hex: '#93501f' }, { key: 'mid', name: '皮面 受光', hex: '#aa6630' }, { key: 'crest', name: '枕峰 磨亮', hex: '#c98a4c' }, { key: 'valley', name: '摺谷 深棕', hex: '#3d1c0b' },
    { key: 'button', name: '包皮鈕扣', hex: '#7a3f18' }, { key: 'plain', name: '素面皮（外側、坐墊）', hex: '#8a4a1e' }, { key: 'brass', name: '銅釘與腳輪', hex: '#d0a04a' }, { key: 'wood', name: '車旋木腳 深桃花心', hex: '#3a1d12' }, { key: 'wool', name: '羊毛蓋毯', hex: '#e6dcc4' }, { key: 'stripe', name: '蓋毯條紋 墨綠', hex: '#2f4a3c' },
  ],
  notes: ['一個剖面走完整圈：座側 → 捲頂 → 收進外側，扶手與靠背同高', '菱形拉扣：扣距 17 cm，扣到枕峰落差 3.3 cm，摺線是銳利的谷', '最後一排扣以外，摺線改成直褶，跨過捲頂收進下緣', '扶手正面：皮料打褶收向渦形面板，銅釘一圈，釘距約 2 cm', '三個坐墊各自分開，中央隆起、不完全一樣高', '外側素面，讓拉扣是唯一的主角'],
  views: {
    front(g) {
      const c = D.cushion, X = D.inner.x;
      g.mirror(() => leg(g, D.leg.x));
      // back: the tufted wall seen between the arms
      g.shape([[-90, 30], [90, 30], [90, 74], [86, 76], [-86, 76], [-90, 74]], { f: 'valley' });
      tufts(g, ([x, y]) => [x, y], (n) => -n[2] * -1, ([x, , z]) => z < D.inner.z + 9 && Math.abs(x) < 92);
      // front rail: one row of buttons, straight pleats
      const rl = D.rail, p = 2 * X / rl.channels; g.rect(-X, rl.y0, X, rl.y1, { f: 'valley' });
      for (let i = 0; i < rl.channels; i++) { const x = -X + p * i; g.path([['M', x + 0.4, rl.y0], ['Q', x + 1.6, rl.buttonY, x + 0.4, rl.y1], ['L', x + p - 0.4, rl.y1], ['Q', x + p - 1.6, rl.buttonY, x + p - 0.4, rl.y0], ['Z']], { f: 'leather', s: 'valley', w: 1, sil: false }); g.rect(x + 3.4, 17, x + p - 3.4, 29.6, { f: 'mid', s: 'none', sil: false }, 2.4); }
      for (let i = 1; i < rl.channels; i++) g.circle(-X + p * i, rl.buttonY, 1.1, { f: 'button', s: 'valley', w: 1.1, sil: false });
      nails(g, [[-X + 1, rl.y0 + 0.8], [X - 1, rl.y0 + 0.8]]);
      // seat cushions
      for (let i = 0; i < c.n; i++) { const x0 = -X + 0.3 + cw * i + c.gap / 2, x1 = x0 + cw - c.gap, m = (x0 + x1) / 2, k = [0, -0.5, 0.3][i]; g.path([['M', x0 + 1, c.y0], ['Q', m, c.y0 - 0.4, x1 - 1, c.y0], ['Q', x1 + 0.4, 38, x1 - 0.6, c.y1], ['C', m + 14, c.y1 + c.crown * 1.25 + k, m - 14, c.y1 + c.crown * 1.25 + k, x0 + 0.6, c.y1], ['Q', x0 - 0.4, 38, x0 + 1, c.y0], ['Z']], { f: 'plain' }); for (const y of [c.y0 + 1.1, c.y1 - 1.1]) g.curve([[x0 + 0.6, y], [m, y + (y > 40 ? 1.3 : -0.1)], [x1 - 0.6, y]], { s: 'valley', w: 2.6 }).curve([[x0 + 0.6, y + 0.15], [m, y + (y > 40 ? 1.45 : 0.05)], [x1 - 0.6, y + 0.15]], { s: 'mid', w: 1.2 }); g.curve([[x0 + 6, 38.5], [m, 39.2], [x1 - 6, 38.5]], { s: 'mid', w: 2 }); }
      // arm fronts
      g.mirror((q, side) => { const A = ARM_FRONT.map(([o, y]) => [X + o, y]), F = FACING.map(([o, y]) => [X + o, y]);
        g.shape(A, { f: 'leather', w: 1.8 });
        const cx = X + R.o; for (let i = 0; i < 17; i++) { const a = (214 - i * 17) * RAD; g.curve([[cx + 8.4 * cos(a), R.y + 8.4 * sin(a)], [cx + 9.9 * cos(a + 0.03), R.y + 9.9 * sin(a + 0.03)], [cx + 11.3 * cos(a + 0.07), R.y + 11.3 * sin(a + 0.07)]], { s: 'valley', w: i % 4 ? 1.1 : 2.4 }); }
        g.blob(F, { f: 'plain', s: 'valley', w: 1.4, sil: false }); g.curve([[X + 9, 24], [X + 9.8, 42], [X + 11, 56], [X + 15, 63]], { s: 'mid', w: 3 });
        nails(g, F); });
      // throw over the left arm, seen edge on
      const drape = D.throw.path; for (const o of [-13, 27.7]) g.line([[X + o, o < 0 ? 50 : 25], [X + o + (o < 0 ? -4 : 0), o < 0 ? 49.6 : 20.5]], { s: 'wool', t: 0.7 });
      g.shape([...smoothed(drape), ...smoothed(drape.map(([o, y], i) => [o - (i > 8 ? 1.4 : i > 5 ? 0.7 : 0), y - (i < 9 ? 1.2 : 0)])).reverse()].map(([o, y]) => [X + o, y]), { f: 'wool', w: 1.2 });
      g.dim([-105, 0], [105, 0], '210', -9).dim([-105, 0], [-105, 76], '76', 7).dim([-X, 48], [X, 48], '座寬 156', 34).dim([-8.25, 57], [8.25, 57], '扣距 16.5', 0).note([X + 15.5, 64.5], [X + 6, 88], '渦形面板與銅釘').note([-X - 15, 75], [-X - 6, 88], '打褶收邊').note([24, 38.5], [36, 7], '坐墊滾邊').note([-88, 2.2], [-70, 7], '銅腳輪');
    },
    side(g) { // from -x: outside of the right arm; the front points right
      const F = D.front.z, zb = -D.d / 2;
      for (const z of [D.leg.zb, D.leg.zf]) leg(g, z);
      g.path([['M', F - 1.4, 14], ['L', F - 1.4, 58], ['L', zb + 6.6, 58], ['L', zb + 7.2, 14], ['Z']], { f: 'plain', w: 1.6 });
      g.curve([[F - 3.4, 15], [F - 3.4, 54]], { s: 'valley', w: 1 }).curve([[-34, 15], [-33.4, 40], [-34, 54]], { s: 'mid', w: 2 }).curve([[-20, 48], [4, 50], [30, 47]], { s: 'mid', w: 1.6 });
      nails(g, [[zb + 8.4, 14.9], [F - 2, 14.9]]);
      // the scroll: arm, and the back's own scroll rounding the corner at the left
      const e = R.y - R.r; g.path([['M', F - 2.6, e + 0.6], ['C', F + 0.5, e + 3, F, 60, F, R.y], ['C', F, 72, F - 0.6, 75.6, F - 3.4, 76], ['L', zb + 11.5, 76], ['C', zb + 4, 76, zb, 71, zb, R.y], ['C', zb, 58, zb + 4, e, zb + 9, e], ['Z']], { f: 'valley', w: 1.8 });
      tufts(g, ([, y, z]) => [z, y], (n) => -n[0], ([x, , z]) => x < 0 && z < 41);
      g.path([['M', 36.6, 54.4], ['L', F - 3, 54.6], ['Q', F - 0.4, 57, F - 0.4, R.y], ['Q', F - 0.4, 73, F - 3.6, 75.6], ['L', 37, 75.4], ['Q', 38.4, 65, 36.6, 54.4], ['Z']], { f: 'leather', s: 'valley', w: 1.1, sil: false });
      for (let i = 0; i < 9; i++) { const y = 56 + i * 2.25, k = (y - 65) / 11; g.curve([[39.4 + (i % 2) * 1.5, y - k], [42.6, y], [45.3 - Math.abs(k) * 1.6, y + k * 0.4]], { s: 'valley', w: i % 4 === 3 ? 2 : 1.1 }).curve([[40.4, y + 1.1 - k], [43, y + 1.1], [45 - Math.abs(k) * 1.6, y + 1.1]], { s: 'mid', w: 1.8 }); }
      g.dim([zb, 0], [F, 0], '92', -9).dim([F, 0], [F, 53.4], '53.4', -8).note([20, 56], [30, 88], '摺線收進捲頂下緣').note([-38, 66], [-30, 88], '轉角連續，不斷開').note([-6, 15], [-14, 6], '銅釘');
    },
    top(g) { // v = -z: the front points down
      const X = D.inner.x, c = D.cushion, F = D.front.z, O = (o) => { const out = []; for (let u = -1; u <= COLS + 1; u += 0.25) { const p = plan(u, o); out.push([p.x, -Math.min(p.z, F)]); } return out; };
      g.shape([...O(27), ...O(-1.5).reverse()], { f: 'valley', w: 1.8 });
      tufts(g, ([x, , z]) => [x, -z], (n) => n[1], ([, , z]) => z < 41);
      g.rect(-X, -F + 3, X, 0, { f: 'plain' });
      for (let i = 0; i < c.n; i++) { const x0 = -X + 0.3 + cw * i + c.gap / 2, x1 = x0 + cw - c.gap, m = (x0 + x1) / 2; g.rect(x0, -c.z1, x1, -c.z0, { f: 'plain', w: 1.6 }, c.r * 0.8); g.rect(x0 + 1, -c.z1 + 1, x1 - 1, -c.z0 - 1, { s: 'mid', w: 1.6 }, c.r * 0.7); g.blob([[x0 + 9, -34], [m, -37], [x1 - 9, -34], [x1 - 7, -12], [x1 - 10, 8], [m, 11], [x0 + 10, 8], [x0 + 7, -12]], { f: 'leather', s: 'none' }); g.blob([[x0 + 16, -26], [m, -29], [x1 - 16, -26], [x1 - 15, -12], [m, 0], [x0 + 15, -12]], { f: 'mid', s: 'none', o: 0.55 }); for (const k of [-1, 1]) g.curve([[m + k * 22, -40], [m + k * 18, -35], [m + k * 12, -33]], { s: 'valley', w: 0.9 }).curve([[m + k * 22, 15], [m + k * 17, 9], [m + k * 13, 6]], { s: 'valley', w: 0.9 }); }
      g.mirror(() => { for (let i = 0; i < 8; i++) g.curve([[X + 3 + i * 3.2, -40.5], [X + 3.2 + i * 3.2, -43], [X + 3 + i * 3.2, -45.5]], { s: 'crest', w: 1.4 }); });
      const t = D.throw; g.shape([[X - 12, -t.z1 - 1], [X + 6, -t.z1], [X + 28.4, -t.z1 + 1.4], [X + 28.4, -t.z0 - 1], [X + 6, -t.z0], [X - 12, -t.z0 + 1]], { f: 'wool', w: 1.4 }); for (const z of [2.5, 4, 22, 23.5]) g.line([[X - 11.8, -z], [X + 28.2, -z]], { s: 'stripe', w: 3 }); for (let i = 0; i < 15; i++) g.line([[X - 12, -t.z0 - i * 2.1], [X - 14, -t.z0 - i * 2.1 - 0.3]], { s: 'wool', w: 2.4 });
      g.dim([-X, -19], [-X, 19], '座深 62', -17).dim([-105, -46], [-105, 46], '92', 7).note([-96, 38], [-88, 56], '轉角四格：內密外疏').note([X + 12, -14], [X + 8, -58], '羊毛蓋毯');
    },
  },
});
