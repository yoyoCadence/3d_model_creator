// 打字機 — three-view sheet. D holds every size; the layout formulas below it (edge, KEYS, typeBar, paperPath) are shared by the
// drawing and the model, so a key or a type bar can never sit in one place on paper and in another in 3D.
import { defineSheet } from '../../kit/sheet.js';
import { table, range, lerp, clamp, smooth, roundPoly, RAD } from '../../kit/geo.js';
import { maker, strokeOutline } from './lettering.js';

export const D = {
  shell: { half: 150, front: 156, back: -142, y0: 9, rFront: 36, rBack: 26, leanFront: 13, lean: 4, roll: 7, flange: 5 }, // pressed lower body, widest at its foot
  // top edge of the side wall seen from the side [z, y]: high at the back, sweeping down along the keyboard
  edge: [[-142, 80], [-124, 86], [-74, 87], [-66, 89.5], [-58, 98], [-49, 104], [-12, 104], [2, 102], [16, 97], [30, 87], [44, 73], [62, 59], [86, 47], [112, 38.5], [130, 34.6], [156, 34]],
  cover: { half: 134, front: 41, back: -54, y0: 50, top: 104, scoop: 28, mouth: { half: 84, z: -30, front: 19, rear: 66 } }, // ribbon cover with the U-shaped mouth over the type basket
  drum: { x: 111, z: -9, r: 21.5, y0: 102, y1: 116 },                                                                   // ribbon drum covers
  post: [80, -47],                                                                                                      // ribbon guide posts [x, z]
  feet: { x: 118, zf: 118, zb: -112, r: 12, h: 10 },
  keys: {
    pitch: 19, r: 7.6, tilt: 12, travel: 10, lever: 24, pivot: [30, -104],                        // pivot of the key levers [y, z]
    // each row is offset by a different quarter pitch, so the levers of all four rows pass between each other
    rows: [
      { y: 72, z: 44, x0: -104.5, s: '1234567890-' }, { y: 63, z: 63.5, x0: -95, s: 'QWERTYUIOP½' },
      { y: 54, z: 83, x0: -90.25, s: "ASDFGHJKL;'" }, { y: 46, z: 102.5, x0: -80.75, s: 'ZXCVBNM,./' },
    ],
    extra: [{ row: 0, x: -123.5, s: 'BACK' }, { row: 0, x: 104.5, s: 'MAR' }, { row: 1, x: 114, s: 'TAB', red: true }, { row: 2, x: -109.25, s: 'LOCK' }, { row: 3, x: -107, s: 'SHIFT', w: 26 }, { row: 3, x: 117, s: 'SHIFT', w: 26 }],
    space: { y: 39, z: 124, w: 116, d: 11, h: 8 },
  },
  // type basket: every bar swings in a plane through one axis that passes the print point
  bars: { count: 43, print: [118, -65.6], alpha: 40, rho: 50, h: -5, psi: 44, theta: 56 },
  carriage: { x: 16, platen: { y: 118, z: -85, r: 17, half: 122 }, plate: 127, knob: [136, 166], knobR: 15, bed: [92, 98], rail: 88, railZ: [-66, -112], bail: { y: 137, z: -66.5 }, margins: [-26, 38], bell: 7 }, // x: where the carriage rests; margins: first and last column, counted from there; bell: columns before the end
  table: { half: 117, y: 157, lean: 33 },
  paper: { w: 216, l: 279, up: 122, wrap: 18 },                                                    // up: free height of the front leaf; wrap: where it leaves the platen, degrees above the print line
  lever: [[-131, 139, -84], [-143, 142, -79], [-158, 148, -58], [-169, 156, -26], [-176, 163, 8]], // carriage return lever, carriage coordinates
  name: { width: 68, y: 15.6 },
};

// ---------------------------------------------------------------- shared layout
/** Height of the side wall's top edge at depth z. */
export const edge = table(D.edge);
/** Foot outline of the shell in plan, [x, z], from the middle of the back round to the middle of the back. */
export function shellPlan(seg = 9) { const S = D.shell; return roundPoly([[-S.half, S.back], [S.half, S.back], [S.half - 3, S.front], [-S.half + 3, S.front]], [S.rBack, S.rBack, S.rFront, S.rFront], seg); }
/** Top of the ribbon cover: nearly flat, with a scoop in the middle of the front that shows the type bars. */
export const coverTop = (x, z) => D.cover.top - 0.00012 * x * x - 2.5 * smooth(-6, 30, z) - D.cover.scoop * smooth(-22, 18, z) * (1 - smooth(16, 92, Math.abs(x)));
/** Mouth of the ribbon cover, [x, z], from rear left round the front to rear right. */
export function mouth(n = 61) { const M = D.cover.mouth, B = D.cover.back; return range(n, (i) => { const t = i / (n - 1), a = Math.PI * (1.17 - 1.34 * t), c = Math.cos(a), s = Math.sin(a); return s > 0 ? [M.half * c, M.z + (M.front - M.z) * s ** 0.92] : [Math.sign(c) * lerp(M.half, M.rear, smooth(0, 0.52, -s)), lerp(M.z, B + 3, Math.min(1, -s / 0.51))]; }); }
/** All round keys: { s, x, y, z, row, bar } — bar is the index of its type bar, or null for the function keys. */
export const KEYS = (() => {
  const K = D.keys, chars = K.rows.flatMap((r, row) => [...r.s].map((s, i) => ({ s, row, x: r.x0 + i * K.pitch, y: r.y, z: r.z })));
  chars.slice().sort((a, b) => a.x - b.x || a.row - b.row).forEach((k, i) => { k.bar = i; }); // bars follow the keys from left to right
  return [...chars, ...K.extra.map((e) => ({ ...e, y: K.rows[e.row].y, z: K.rows[e.row].z, bar: null }))];
})();
/** Type bar i: pivot and head at rest, swing axis (tangent of the pivot circle), swing angle, fan angle. */
export function typeBar(i) {
  const B = D.bars, a = [0, Math.sin(B.alpha * RAD), Math.cos(B.alpha * RAD)], d = [0, -a[2], a[1]], th = lerp(-B.theta, B.theta, i / (B.count - 1)) * RAD, P = [0, B.print[0], B.print[1]];
  const out = [Math.sin(th), d[1] * Math.cos(th), d[2] * Math.cos(th)], tan = [Math.cos(th), -d[1] * Math.sin(th), -d[2] * Math.sin(th)], L = Math.hypot(B.rho, B.h), psi = B.psi * RAD;
  const pivot = P.map((p, k) => p + a[k] * B.h + out[k] * B.rho), dir = a.map((v, k) => v * Math.cos(psi) + out[k] * Math.sin(psi)), head = pivot.map((p, k) => p + dir[k] * L), up = P.map((p, k) => (p - pivot[k]) / L);
  return { th, L, pivot, head, dir, up, tan, out, axis: a, swing: Math.acos(dir[0] * up[0] + dir[1] * up[1] + dir[2] * up[2]) };
}
/**
 * The sheet of paper seen from the side, with `up` mm of it standing above the platen. at(q) -> [z, y], q measured from the top edge of
 * the page; print = q at the print line. The page feeds by changing `up`: it slides along the tail, the wrap and the front leaf.
 */
export function paperPath(up = D.paper.up) {
  const A = D.paper, P = D.carriage.platen, r = P.r + 0.35, wrap = (A.wrap + 180 - D.table.lean) * RAD, W = wrap * r, curl = table([[0, 78], [18, 58], [40, 36], [70, 23], [122, A.wrap], [300, A.wrap]]);
  const round = (d) => { const a = A.wrap * RAD - wrap * clamp(d / W); return [P.z + r * Math.cos(a), P.y + r * Math.sin(a)]; }, leaf = [round(0)], tail = [round(W)];
  for (let d = 0; d < up; d++) { const a = (A.wrap + (curl(up - d) - A.wrap) * smooth(0, 52, d) + 5 * smooth(90, 220, d)) * RAD, [z, y] = leaf[leaf.length - 1]; leaf.push([z - Math.sin(a), y + Math.cos(a)]); }
  for (let d = 0; d < A.l; d++) { const a = (D.table.lean + 7 * smooth(40, 200, d)) * RAD, [z, y] = tail[tail.length - 1]; tail.push([z - Math.sin(a), y + Math.cos(a)]); }
  const pick = (l, d) => { const i = Math.max(0, Math.min(l.length - 2, Math.floor(d))), t = d - i; return l[i].map((v, k) => lerp(v, l[i + 1][k], t)); };
  return { at: (q) => (q < up ? pick(leaf, up - q) : q < up + W ? round(q - up) : pick(tail, q - up - W)), print: up + A.wrap * RAD * r, W };
}
/** What is typed. The last line is the one the motion types. Pica: 2.54 mm a letter, 6.35 mm a line. */
export const TEXT = ['', '                                    Harbour Road', '                                    4 March', '', 'Dear Margaret,', '', 'The kettle is on and the rain has let up. This machine came', 'back from the workshop today: every key answers, and the bell', 'rings clear at the end of each line.', '', 'I have put the green lamp by the window and begun the long', 'letter I promised you. The first page took an hour.', '', 'Come by on Sunday if the road is dry.', '', '', ''];
export const TYPED = 'warm regards', CHAR = 2.54, LINE = 6.35;

// ---------------------------------------------------------------- drawing helpers
const S = D.shell, C = D.carriage, PL = C.platen, CV = D.cover, R = D.drum, PP = paperPath(), path = range(140, (i) => PP.at(D.paper.l * i / 139));
const bars = range(D.bars.count, typeBar);
/** Lettering on the drawing: the pen has no text of its own. Not part of the silhouette. */
function label(g, h, v, s, size, color = '#1b1e20', k = 1) { if (g.mode !== 'color') return; const [x, y] = g._p([h, v]); g.out.push(`<text transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(1 ${k})" text-anchor="middle" dominant-baseline="central" font-family="Arial, sans-serif" font-weight="700" font-size="${(size * g.S).toFixed(1)}" fill="${color}">${s.replace(/[&<]/g, (c) => ({ '&': '&amp;', '<': '&lt;' }[c]))}</text>`); }
const name = (g, y, w, color = 'gold') => maker(w).forEach((s) => g.shape(strokeOutline(s).map(([a, b]) => [a, b * 0.82 + y]), { f: color, s: 'none', sil: false }));
const knob = (g, x0, x1, y, r) => { g.rect(x0, y - r, x1, y + r, { f: 'rubber' }, 3); for (let i = -5; i <= 5; i++) g.line([[x0 + 5, y + r * Math.sin(i / 5.6 * 1.45)], [x1 - 3, y + r * Math.sin(i / 5.6 * 1.45)]], { s: '#55585c', w: 0.7 }); g.rect(x0, y - r * 0.8, x0 + 3.4, y + r * 0.8, { f: 'nickel', w: 0.8 }); };

export default defineSheet({
  id: 'typewriter', title: '可攜式打字機', sub: '1930 年代手動打字機　·　機身 300 × 298 mm　·　滑架 332 mm　·　43 支字桿　·　鍵距 19 mm', unit: 'mm', grid: 50, layout: 'tall',
  bounds: { x: [-160, 182], y: [0, 228], z: [-160, 156] },
  palette: [
    { key: 'enamel', name: '機身 墨綠烤漆', hex: '#1f5f4c' }, { key: 'crinkle', name: '色帶蓋 皺紋漆', hex: '#29493f' }, { key: 'nickel', name: '鍍鎳', hex: '#c9ced1' }, { key: 'steel', name: '字桿 鋼', hex: '#8f979d' }, { key: 'dark', name: '機芯 發黑鋼', hex: '#1a1d1f' },
    { key: 'rubber', name: '滾筒 橡膠', hex: '#2b2c2f' }, { key: 'ivory', name: '鍵面 象牙白', hex: '#efe5cb' }, { key: 'gold', name: '描金', hex: '#d9a840' }, { key: 'paper', name: '信紙', hex: '#f8f3e6' }, { key: 'red', name: '跳格鍵、色帶', hex: '#a8352d' },
  ],
  notes: ['四排圓鍵各錯開不同的 1/4 鍵距，槓桿才能互相穿過', '43 支字桿的擺動平面都通過打字點，靜止時排成半碗形', '側板上緣一條 S 線：後高前低，把鍵盤抱住', '色帶蓋前緣下凹，讓人看見字桿籃', '滑架比機身寬，靜止時偏右 16 mm，打字時往左走', '焦點只有三個：鍵盤、字桿籃、滑架上的信紙'],
  views: {
    front(g) {
      const X = C.x, inner = S.half - S.lean - S.roll - S.flange;
      // ---- carriage, behind the body
      g.rect(X - D.table.half, 100, X + D.table.half, D.table.y, { f: 'enamel' }, 12); g.rect(X - D.table.half + 4, 104, X + D.table.half - 4, D.table.y - 4, { s: 'gold', w: 1 }, 9);
      g.rect(X - PL.half, PL.y - PL.r, X + PL.half, PL.y + PL.r, { f: 'rubber' });
      const pw = D.paper.w / 2, topY = path[0][1]; g.rect(X - pw, 100, X + pw, topY, { f: 'paper' }, 0.6); g.rect(X - pw, topY - 7, X + pw, topY, { f: '#e6decb', s: 'none', sil: false });
      const yAt = (q) => PP.at(q)[1];
      TEXT.forEach((t, i) => { const y = yAt(PP.print - (TEXT.length - i) * LINE); for (const w of t.matchAll(/\S+/g)) { const x = X - pw + 26 + w.index * CHAR; g.line([[x, y], [x + w[0].length * CHAR - 1, y]], { s: '#3a3d44', w: 1.9 }); } });
      g.rect(X - pw + 26 + 37 * CHAR, PL.y + 6, X - pw + 26 + 41 * CHAR, PL.y + 7, { f: '#3a3d44', s: 'none', sil: false });
      g.rect(X - 124, C.bail.y - 3.5, X + 124, C.bail.y + 4.5, { f: 'nickel' }, 1.5); for (let i = -45; i <= 45; i++) g.line([[X + i * CHAR, C.bail.y - 3], [X + i * CHAR, C.bail.y - (i % 5 ? 1 : -1)]], { s: '#30343a', w: 0.7 });
      for (const k of [-1, 1]) g.rect(X + k * 58 - 7, C.bail.y - 6, X + k * 58 + 7, C.bail.y + 6, { f: 'rubber' }, 2.5);
      for (const k of [-1, 1]) { g.rect(X + k * 122, 92, X + k * 130, PL.y + 20, { f: 'crinkle' }, 3); g.rect(X + k * 130, PL.y - 4, X + k * 137, PL.y + 4, { f: 'nickel' }); }
      g.rect(X - 135.5, PL.y - 13, X - 131.5, PL.y + 13, { f: 'steel' }); knob(g, X + 136, X + 166, PL.y, C.knobR); knob(g, X - 166, X - 136, PL.y, C.knobR);
      g.curve(D.lever.map(([x, y]) => [x + X, y]), { s: 'nickel', t: 6 }); g.curve(D.lever.map(([x, y]) => [x + X, y + 3]), { s: '#5e666c', w: 0.9 }); g.rect(X - 137, 134, X - 125, 144, { f: 'nickel' }, 3);
      // ---- body seen end on: walls, cover, dark basket
      g.rect(-inner, 40, inner, 103, { f: 'dark' });
      for (const b of bars) g.line([b.pivot.slice(0, 2), b.head.slice(0, 2)], { s: 'steel', w: 1.6 }); for (const b of bars) g.circle(b.head[0], b.head[1], 1.9, { f: 'nickel', w: 0.8 });
      for (const k of [-1, 1]) g.shape([[k * 92, 104], [k * 12, 103.5], [k * 12, 114.5], [k * 92, 115]], { f: 'dark', w: 0.8 }); g.rect(-12, 103, 12, 115, { f: 'nickel' }, 1.5); g.rect(-9, 105, 9, 110, { f: 'dark' }); g.rect(-9, 110, 9, 113, { f: 'red', w: 0.6 }); g.shape([[-5, 112], [-2, 112], [-1.6, 119], [1.6, 119], [2, 112], [5, 112], [3.5, 124], [-3.5, 124]], { f: 'nickel', w: 1 });
      g.mirror(() => { g.rect(R.x - R.r, 101, R.x + R.r, R.y1, { f: 'nickel' }, 3); g.line([[R.x - R.r, R.y1 - 4], [R.x + R.r, R.y1 - 4]], { s: '#7c858b', w: 1 }); });
      const crest = range(61, (i) => { const x = lerp(-CV.half, CV.half, i / 60); return [x, coverTop(x, 20)]; }); g.shape([[-CV.half, 44], ...crest, [CV.half, 44]], { f: 'crinkle' }); g.line(crest.map(([x, y]) => [x, y - 3]), { s: 'nickel', w: 2 });
      g.rect(-inner, 22, inner, 56, { f: 'dark' });
      g.mirror(() => g.shape([[S.half, S.y0], [S.half - 1, 40], [S.half - S.lean, 97], [S.half - S.lean - 3, 103], [S.half - S.lean - 8, 104], [inner, 102], [inner, 24], [S.half - 14, 24]], { f: 'enamel' }));
      // ---- keyboard, far row first
      for (const r of [0, 1, 2, 3]) {
        for (const k of KEYS.filter((q) => q.row === r)) { const w = (k.w ?? D.keys.r * 2) / 2; g.rect(k.x - 1.2, 22, k.x + 1.2, k.y - 4, { f: 'steel', w: 0.8 }); g.rect(k.x - w, k.y - 5.2, k.x + w, k.y - 1, { f: 'nickel', w: 1 }, 2); g.ellipse(k.x, k.y - 0.6, w - 0.4, 2.3, { f: 'nickel', w: 1 }); g.ellipse(k.x, k.y - 0.5, w - 1.5, 1.6, { f: k.red ? 'red' : 'ivory', s: 'none', sil: false }); }
      }
      const sp = D.keys.space; g.rect(-sp.w / 2, sp.y - sp.h, sp.w / 2, sp.y, { f: 'rubber' }, 3.5);
      // ---- apron with the maker's name
      g.path([['M', -S.half, S.y0], ['L', S.half, S.y0], ['L', S.half - 1.5, 28], ['Q', S.half - 3, 34, S.half - 16, 34], ['L', -S.half + 16, 34], ['Q', -S.half + 3, 34, -S.half + 1.5, 28], ['Z']], { f: 'enamel', w: 1.8 });
      g.line([[-138, 30.5], [138, 30.5]], { s: '#6fae97', w: 1 }); g.rect(-S.half, S.y0, S.half, S.y0 + 2.4, { f: 'nickel', w: 0.8 });
      name(g, D.name.y, D.name.width); g.mirror(() => g.line([[48, 20], [134, 20]], { s: 'gold', w: 1.2 }));
      g.mirror(() => g.rect(D.feet.x - D.feet.r, 0, D.feet.x + D.feet.r, D.feet.h, { f: 'rubber' }, 2.5));
      g.dim([-S.half, 0], [S.half, 0], '300', -20).dim([X - 166, PL.y], [X + 166, PL.y], '滑架 332', 128).dim([-160, 0], [-160, 163], '163', 20).note([X + pw - 6, 200], [160, 212], '信紙').note([48, 88], [196, 74], '字桿籃').note([111, 112], [196, 96], '色帶盒').note([X - 165, 154], [-162, 182], '回車桿');
    },
    side(g) {
      // far things first
      g.curve(path, { s: '#d9cfb6', t: 1.6 }); g.curve(path, { s: '#8d8570', w: 1 });
      const ls = Math.sin(D.table.lean * RAD), lc = Math.cos(D.table.lean * RAD), tb = [-101, 104]; g.line([[tb[0] + 4, tb[1] - 6], tb, [tb[0] - 58 * ls, tb[1] + 58 * lc], [tb[0] - 58 * ls - 3, tb[1] + 58 * lc + 2]], { s: 'enamel', t: 2.6 });
      g.rect(-124, 92, -70, 98, { f: 'steel' }); g.rect(-128, 97, -121, 106, { f: 'nickel' }, 1);
      g.circle(PL.z, PL.y, PL.r, { f: 'rubber' }); g.rect(C.bail.z - 5, C.bail.y - 5, C.bail.z + 5, C.bail.y + 5, { f: 'nickel' }, 4);
      g.path([['M', -116, 92], ['L', -68, 92], ['Q', -63, 104, -66, 116], ['Q', -70, 132, -78, 137], ['Q', -88, 140, -96, 135], ['Q', -108, 124, -116, 104], ['Z']], { f: 'crinkle', w: 1.6 });
      g.circle(PL.z, PL.y, 13.5, { f: 'steel' }); g.circle(PL.z, PL.y, C.knobR, { f: 'rubber' }); for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; g.line([[PL.z + 13 * Math.cos(a), PL.y + 13 * Math.sin(a)], [PL.z + 15 * Math.cos(a), PL.y + 15 * Math.sin(a)]], { s: '#6a6e73', w: 1 }); } g.circle(PL.z, PL.y, 8, { f: 'nickel' }); g.circle(PL.z, PL.y, 3, { s: '#5e666c', w: 1 });
      g.curve(D.lever.map(([, y, z]) => [z, y]), { s: 'nickel', t: 6 }); g.circle(D.lever[0][2], D.lever[0][1], 5, { f: 'nickel' }); g.path([['M', -10, 154], ['L', 8, 158.5], ['L', 9, 165.5], ['L', -8, 162], ['Z']], { f: 'nickel', w: 1 });
      g.rect(-66, 104, -28, 115, { f: 'dark' }); g.rect(D.post[1] - 2.5, 101, D.post[1] + 2.5, 118, { f: 'nickel' }, 1.5); g.rect(R.z - R.r, 98, R.z + R.r, R.y1, { f: 'nickel' }, 3); g.line([[R.z - R.r, R.y1 - 4], [R.z + R.r, R.y1 - 4]], { s: '#7c858b', w: 1 });
      for (const r of D.keys.rows) { g.at(r.z, r.y, { rot: -D.keys.tilt }, () => { g.rect(-7.6, -4.6, 7.6, 0, { f: 'nickel' }, 2); g.ellipse(0, -0.2, 6, 0.9, { f: 'ivory', w: 0.7, sil: false }); }); g.rect(r.z - 1.4, r.y - 16, r.z + 1.4, r.y - 4, { f: 'steel', w: 0.8 }); }
      const sp = D.keys.space; g.rect(sp.z - sp.d / 2, sp.y - sp.h, sp.z + sp.d / 2, sp.y, { f: 'rubber' }, 3.5);
      // ---- the side wall
      const top = range(80, (i) => { const z = lerp(S.back + 4, S.front - S.leanFront - 4, i / 79); return [z, edge(z)]; });
      g.shape([[S.back, S.y0], [S.back, 72], [S.back + 1.5, 78], ...top, [S.front - S.leanFront + 1.5, 32], [S.front - 9, 27], [S.front - 1, S.y0 + 4], [S.front, S.y0]], { f: 'enamel', w: 2 });
      const inset = (d) => top.filter(([z]) => z > S.back + 12 && z < 124).map(([z, y]) => [z, y - d * smooth(134, 60, z) - d * 0.45 * smooth(60, 134, z)]); g.curve(inset(12), { s: 'gold', w: 1.5 }); g.curve(inset(15), { s: 'gold', w: 0.8 });
      for (let i = 0; i < 7; i++) { const z = -118 + i * 9.5; g.at(z, 45, { rot: -14 }, () => { g.rect(-2.3, -16, 2.3, 16, { f: 'dark', w: 1 }, 2.2); g.line([[-2.6, -15], [-2.6, 15]], { s: '#6fae97', w: 1.1 }); }); }
      for (const [z, y] of [[-128, 22], [-40, 22], [60, 22], [128, 20]]) { g.circle(z, y, 3, { f: 'nickel', w: 1 }); g.line([[z - 2, y - 1], [z + 2, y + 1]], { s: '#30343a', w: 1 }); }
      g.rect(S.back, S.y0, S.front, S.y0 + 2.4, { f: 'nickel', w: 0.8 }); for (const z of [D.feet.zf, D.feet.zb]) g.rect(z - D.feet.r, 0, z + D.feet.r, D.feet.h, { f: 'rubber' }, 2.5);
      g.circle(S.back - 5, 46, 0.1, { s: 'none', sil: false }); g.rect(S.back - 9, 27, S.back, 65, { f: 'nickel' }, 4);
      g.dim([S.back, 0], [S.front, 0], '298', -20).dim([D.keys.rows[3].z, 45], [D.keys.rows[2].z, 54], '19.5', 17).note([PL.z, PL.y + 6], [20, 178], '滾筒 Ø 34').note([-107, 214], [-60, 214], '信紙往後捲').note([30, 87], [84, 104], 'S 形上緣').note([S.back - 8, 60], [-156, 122], '鈴');
    },
    top(g) {
      const X = C.x, plan = shellPlan().map(([x, z]) => [x, -z]), ins = (d) => roundPoly([[-S.half + d, -S.back - d], [S.half - d, -S.back - d], [S.half - d - 3, -S.front + d + 9], [-S.half + d + 3, -S.front + d + 9]], [18, 18, 26, 26], 8);
      g.rect(-20, 140, 20, -S.back + 9, { f: 'nickel' }, 4);
      g.shape(plan, { f: 'enamel', w: 2 }); g.shape(ins(8), { s: '#6fae97', w: 1 }); g.shape(ins(16), { f: 'dark', sil: false });
      // keyboard
      for (const k of KEYS) g.rect(k.x - 1.1, -k.z, k.x + 1.1, -30, { f: '#4a5056', s: 'none', sil: false });
      const sp = D.keys.space; g.rect(-sp.w / 2, -sp.z - sp.d / 2, sp.w / 2, -sp.z + sp.d / 2, { f: 'rubber' }, 5); g.line([[-52, -sp.z + 2], [52, -sp.z + 2]], { s: '#5b5f64', w: 1.4 });
      for (const k of KEYS) {
        if (k.w) { g.rect(k.x - k.w / 2, -k.z - 7.6, k.x + k.w / 2, -k.z + 7.6, { f: 'nickel' }, 7.5); g.rect(k.x - k.w / 2 + 1.5, -k.z - 6.1, k.x + k.w / 2 - 1.5, -k.z + 6.1, { f: 'ivory', w: 0.8 }, 6); } else { g.circle(k.x, -k.z, D.keys.r, { f: 'nickel' }); g.circle(k.x, -k.z, 6.1, { f: k.red ? 'red' : 'ivory', w: 0.8 }); }
        label(g, k.x, -k.z, k.s, k.s.length > 1 ? (k.w ? 5 : 4) : 8, k.red ? '#f8f3e6' : '#1b1e20');
      }
      // ribbon cover, mouth, type basket
      const m = mouth().map(([x, z]) => [x, -z]); g.rect(-CV.half, -CV.front, CV.half, -CV.back, { f: 'crinkle' }, 9); g.shape([...m, [CV.mouth.rear, 60], [-CV.mouth.rear, 60]], { f: 'dark', s: 'none' }); g.line(m, { s: 'nickel', w: 3 });
      for (const b of bars) g.line([[b.pivot[0], -b.pivot[2]], [b.head[0], -b.head[2]]], { s: 'steel', w: 2 }); for (const b of bars) g.at(b.head[0], -b.head[2], { rot: b.th / RAD * 0.8 }, () => g.rect(-1.5, -4, 1.5, 4, { f: 'nickel', w: 0.7 }));
      g.curve(bars.map((b) => [b.pivot[0], -b.pivot[2]]), { s: 'nickel', t: 7, sil: false }); g.curve(bars.map((b) => [b.pivot[0] * 1.09, -b.pivot[2] - 3]), { s: '#5e666c', w: 1 });
      for (const k of [-1, 1]) { g.line([[k * (R.x - 16), 26], [k * D.post[0], -D.post[1]], [k * 10, 67]], { s: 'red', w: 2.6 }); g.circle(k * D.post[0], -D.post[1], 3, { f: 'nickel' }); g.at(k * R.x, -R.z, {}, () => { g.circle(0, 0, R.r, { f: 'nickel' }); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + Math.PI / 2, q = (r, d) => [r * Math.cos(a + d), r * Math.sin(a + d)]; g.blob([q(8, -0.35), q(16.5, -0.42), q(17.4, 0), q(16.5, 0.42), q(8, 0.35)], { f: 'dark', w: 1, sil: false }); } g.circle(0, 0, 4.5, { f: 'steel' }); }); }
      g.rect(-CV.half, 52, CV.half, 136, { f: 'dark', sil: false }, 4); for (const z of C.railZ) g.rect(-CV.half, -z - 3, CV.half, -z + 3, { f: 'nickel', w: 1 });
      // carriage
      g.rect(X - 127, 70, X + 127, 124, { f: 'steel' }); g.rect(X - D.table.half, 100, X + D.table.half, 137, { f: 'enamel' }, 5); g.rect(X - 137, 81, X + 137, 89, { f: 'nickel' }); g.rect(X - PL.half, -PL.z - PL.r, X + PL.half, -PL.z + PL.r, { f: 'rubber' });
      for (const k of [-1, 1]) g.rect(X + k * 122, 65, X + k * 130, 116, { f: 'crinkle' }, 3); g.rect(X - 135.5, 72, X - 131.5, 98, { f: 'steel' }); knob(g, X + 136, X + 166, -PL.z, C.knobR); knob(g, X - 166, X - 136, -PL.z, C.knobR);
      const pw = D.paper.w / 2, far = -path[path.length - 1][0], lip = -path[0][0]; g.rect(X - pw, 104, X + pw, far, { f: '#e9e1ce' }); g.rect(X - pw, 68, X + pw, lip, { f: 'paper' });
      TEXT.slice(1, -3).forEach((t, i) => { const q = PP.at(PP.print - (TEXT.length - i - 1) * LINE); for (const w of t.matchAll(/\S+/g)) { const x = X - pw + 26 + w.index * CHAR; g.line([[x, -q[0]], [x + w[0].length * CHAR - 1, -q[0]]], { s: '#6a6d74', w: 1 }); } });
      g.rect(X - 124, -C.bail.z - 1, X + 124, -C.bail.z + 3, { f: 'nickel' }, 1.5); for (const k of [-1, 1]) g.rect(X + k * 58 - 7, -C.bail.z - 4, X + k * 58 + 7, -C.bail.z + 4, { f: 'rubber' }, 2.5);
      g.curve(D.lever.map(([x, , z]) => [x + X, -z]), { s: 'nickel', t: 7 }); g.circle(X - 131, 84, 6, { f: 'nickel' });
      g.dim([-S.half, -S.front], [S.half, -S.front], '300', -26).dim([D.keys.rows[0].x0, -44], [D.keys.rows[0].x0 + 19, -44], '19', -98).note([20, -4], [206, 14], '字桿籃').note([111, 12], [206, 44], '色帶盒').note([sp.w / 2 - 8, -sp.z], [206, -120], '空白鍵').note([X - 162, 40], [-158, 2], '回車桿');
    },
  },
});
