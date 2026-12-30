// Three views of the flytrap, drawn from the same numbers and formulas as the model. h, v in mm.
import { defineSheet } from '../../kit/sheet.js';
import { D, TAU, LEAVES, TEETH, TRAP, along, point, line, stalk, wing, inPlant, rib, lerp, range } from './size.js';
const { sin, cos, hypot } = Math, P = D.pot, S = D.saucer;
export * from './size.js';
const see = { front: (p) => [p[0], p[1]], side: (p) => [p[2], p[1]], top: (p) => [p[0], -p[2]] }, deep = { front: (p) => p[2], side: (p) => p[0], top: (p) => p[1] };
/** Every leaf as small patches, the far ones first. */
function plant(k, view) {
  const at = see[view], z = deep[view], list = [], put = (ps, f, o = {}) => list.push({ d: ps.reduce((s, p) => s + z(p), 0) / ps.length, ps: ps.map(at), f, o });
  for (const L of LEAVES) {
    const N = 16, rim = range(N + 1, (i) => { const q = i / N, f = stalk(L, q), b = wing(L, q); return [-1, 1].map((s) => f.p.map((v, j) => v + f.side[j] * b * s + f.up[j] * b * 0.2)); });
    for (let i = 0; i < N; i++) put([rim[i][0], rim[i][1], rim[i + 1][1], rim[i + 1][0]], L.old ? 'dead' : 'leaf'); { const n = 10; for (let i = 0; i < n; i++) { const a = stalk(L, i / n).p, b = stalk(L, (i + 1) / n).p; list.push({ d: z(a) - 0.5, l: [at(a), at(b)], t: 2.4, f: L.old ? 'dead' : 'leaf' }); } }
    for (let i = 0; i < 6; i++) { const [a, b] = [i / 6, (i + 1) / 6].map((v) => { const r = rib(v); return inPlant(L, [0, r.u - 0.5, r.a]); }); list.push({ d: z(a) - (view === 'top' ? 30 : 0), l: [at(a), at(b)], t: 2 * L.size, f: L.old ? 'dead' : 'leaf' }); }
    const nq = L.young ? 6 : 12, nw = 5; for (const side of [1, -1]) { const F = range(nq + 1, (i) => { const s = along(i / nq), l = line(L.state, s); return range(nw + 1, (j) => inPlant(L, point(L.state, s, j / nw, side, l))); });
      for (let i = 0; i < nq; i++) for (let j = 0; j < nw; j++) put([F[i][j], F[i + 1][j], F[i + 1][j + 1], F[i][j + 1]], L.old ? 'dead' : L.state > 1 ? 'out' : 'in');
      for (const t of TEETH.at[side > 0 ? 0 : 1]) { const s = along(t.q), l = line(L.state, s), a = point(L.state, s, 1, side, l), b = point(L.state, s, 0.9, side, l), n = hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), e = a.map((v, j) => v + (v - b[j]) / n * t.len); const A = inPlant(L, a), B = inPlant(L, e); list.push({ d: z(B), l: [at(A), at(B)], t: 0.62 * L.size, f: L.old ? 'dead' : 'edge' }); } }
  }
  list.sort((a, b) => a.d - b.d); for (const q of list) q.l ? k.line(q.l, { f: q.f, s: q.f, t: q.t }) : k.shape(q.ps, { f: q.f, s: q.f, w: 0.6, ...q.o });
}
const vessel = (k) => { k.shape([[-S.r + 6, 0], [S.r - 6, 0], [S.r, S.h - 1], [S.r - 0.6, S.h], [-S.r + 0.6, S.h], [-S.r, S.h - 1]], { f: 'clay' }); k.shape([[-P.r0, S.h - 5], [P.r0, S.h - 5], [P.r1, P.rim.y], [-P.r1, P.rim.y]], { f: 'clay' }); k.shape([[-P.r1, P.rim.y], [P.r1, P.rim.y], [P.rim.r, P.rim.y + 0.6], [P.rim.r + 0.3, P.y1 - 2], [P.rim.r - 1.5, P.y1], [-P.rim.r + 1.5, P.y1], [-P.rim.r - 0.3, P.y1 - 2], [-P.rim.r, P.rim.y + 0.6]], { f: 'clay' }); }, tagF = (k) => k.rect(D.tag.x - D.tag.w / 2, 58, D.tag.x + D.tag.w / 2, D.tag.y + D.tag.h, { f: 'tag' }, 2);
const LO = [-82, 92], HI = [0, 143];
export default defineSheet({
  id: 'flytrap', title: '捕蠅草', sub: '十片葉子，最前面的大夾子會動', unit: 'mm', grid: 50,
  bounds: { x: LO, y: HI, z: [-73, 94] },
  palette: [{ key: 'leaf', hex: '#7fa544', name: '葉柄' }, { key: 'in', hex: '#b7303a', name: '內面' }, { key: 'out', hex: '#9ab44e', name: '外面' }, { key: 'edge', hex: '#b9c65a', name: '葉緣的刺' }, { key: 'dead', hex: '#4a3823', name: '枯掉的夾子' }, { key: 'clay', hex: '#b5623c', name: '陶土' }, { key: 'moss', hex: '#98a24d', name: '水苔' }, { key: 'tag', hex: '#f3efe2', name: '名牌' }],
  notes: ['大夾子：中肋長 30，葉片寬 20，刺最長 7.6', '每片葉緣 17 根刺、內面 3 根感覺毛', '20 秒內碰兩次才闔上；共五次左右才開始消化', '葉柄、陶盆與水盤的尺寸是估計'],
  views: {
    front: (k) => { k.ellipse(0, 61, 34, 5, { f: 'moss' }); tagF(k); vessel(k); plant(k, 'front'); k.dim([-P.rim.r, P.y1], [P.rim.r, P.y1], '81', -84); k.dim([-S.r, 0], [-S.r, S.h], '11', 10); },
    side: (k) => { k.ellipse(0, 61, 34, 5, { f: 'moss' }); k.rect(D.tag.z - 0.6, 58, D.tag.z + 0.6, D.tag.y + D.tag.h, { f: 'tag' }); vessel(k); plant(k, 'side'); k.dim([P.rim.r, 0], [P.rim.r, P.y1], '64', -26); },
    top: (k) => { k.circle(0, 0, S.r, { f: 'clay' }); k.circle(0, 0, P.rim.r + 0.3, { f: 'clay' }); k.circle(0, 0, P.rim.r - 5, { f: 'moss' }); k.rect(D.tag.x - D.tag.w / 2, -D.tag.z - 0.5, D.tag.x + D.tag.w / 2, -D.tag.z + 0.5, { f: 'tag' }); plant(k, 'top'); k.dim([-S.r, 0], [S.r, 0], '106', -60); },
  },
});
void TAU; void sin; void cos; void lerp; void TRAP;
