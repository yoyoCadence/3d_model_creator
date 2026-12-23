// 獨角仙 — three-view sheet. Drawn before the model; model.js reads every number from D.
// Body numbers are in the BODY frame (z = 0 at the elytra shoulders, y = 0 on the side line); world() pitches them onto the bark.
import { defineSheet } from '../../kit/sheet.js';
import { table, range, lerp, rng, noise } from '../../kit/geo.js';

export const D = {
  y: 26.5, pitch: 8,                                    // height of the side line above the ground, nose-up angle
  // one closed skin, tail to neck: [z, half width, dorsal height, ventral depth]. Every plate is cut from it.
  body: [
    [-25.8, 0.02, -2.2, 2.22], [-25.5, 2.7, 0.2, 3.3], [-24.6, 5.2, 2.7, 4.3], [-22.8, 8.0, 5.3, 5.3], [-19.6, 10.8, 8.2, 6.4], [-15.5, 12.7, 10.5, 7.3], [-10, 13.6, 11.8, 7.8], [-4, 13.35, 11.6, 7.8],
    [0, 12.75, 10.9, 7.7], [3.2, 12.0, 10.0, 7.5], [4.2, 11.8, 9.9, 7.4], [7, 12.0, 10.6, 7.2], [9.5, 11.6, 10.5, 6.8], [12, 10.2, 9.1, 6.1], [14.5, 8.0, 6.6, 5.1], [16.8, 5.7, 3.7, 4.0], [18, 4.8, 2.6, 3.4],
  ],
  square: 2.25,                                         // section exponent: 2 = ellipse, higher = squarer shoulders
  elytra: { front: 3.5, tip: -25.2, margin: 103, hinge: [7.6, 6.6, 2.4], thick: 0.5 },
  scutellum: { front: 4.0, tip: -1.6, half: 2.9 },
  pronotum: { rear: 4.0, front: 16.6, margin: 112 },
  ventrites: [-3.4, -7.4, -11.2, -14.8, -18.2, -21.4, -24.6], // borders between the belly plates
  head: { at: [0, -0.7, 18.5], r: [4.8, 3.7, 5.0], clypeus: [3.3, -1.9, 23.0], eye: [4.25, -0.7, 17.9], eyeR: 1.75 },
  // head horn [x, y, z, r]: stem, then a fork, and each arm forks again
  horn: {
    stem: [[0, 0.6, 19.4, 3.1], [0, 2.4, 22.6, 2.25], [0, 5.2, 27.0, 1.75], [0, 9.2, 31.4, 1.5], [0, 14.0, 35.0, 1.42], [0, 18.8, 37.2, 1.5]],
    arm: [[0, 18.8, 37.2, 1.5], [2.5, 21.3, 38.4, 1.25], [5.0, 23.0, 38.9, 0.98]],
    outer: [[5.0, 23.0, 38.9, 0.98], [7.8, 24.4, 38.6, 0.8], [10.6, 24.8, 37.2, 0.32]],
    inner: [[5.0, 23.0, 38.9, 0.98], [5.7, 25.4, 39.9, 0.8], [5.5, 28.0, 40.0, 0.3]],
  },
  // thoracic horn: short, leans forward, one small fork that hooks down
  spine: { stem: [[0, 9.0, 7.6, 2.3], [0, 12.4, 9.8, 1.45], [0, 14.9, 12.7, 1.08], [0, 16.0, 15.8, 0.88]], tine: [[0, 16.0, 15.8, 0.84], [1.15, 16.3, 17.5, 0.7], [2.7, 15.9, 19.2, 0.28]] },
  antenna: { root: [3.4, -2.3, 20.4], elbow: [7.6, -1.4, 23.2], club: [10.4, -3.0, 26.4] },
  // legs, left side: hip in the body frame, the rest in the world [x, y, z]; toe = where the claws grip
  legs: [
    { key: 'Front', hip: [4.2, -5.6, 10.4], knee: [14.0, 25.6, 16.6], ankle: [19.0, 14.6, 22.4], toe: [23.0, 11.2, 30.6], femur: 3.3, tibia: [1.7, 3.0], teeth: [[0.5, 1.4], [0.74, 1.9], [0.96, 2.3]] },
    { key: 'Mid', hip: [5.2, -6.6, 1.2], knee: [18.0, 25.0, 3.6], ankle: [24.4, 13.3, 0.4], toe: [30.0, 7.6, -7.6], femur: 3.4, tibia: [1.7, 2.7], teeth: [[0.42, 0.9], [0.7, 1.2], [0.97, 1.6]] },
    { key: 'Hind', hip: [5.8, -6.4, -5.4], knee: [17.6, 22.6, -12.4], ankle: [22.2, 14.0, -24.0], toe: [26.6, 9.0, -34.4], femur: 3.9, tibia: [1.9, 3.1], teeth: [[0.4, 1.0], [0.68, 1.3], [0.97, 1.8]] },
  ],
  tarsus: { r: 0.62, claw: 2.6 },
  wing: { span: 47, chord: 18.5, fold: 0.53 },          // hind wing, unfolded; it folds at 53% of the span
  moss: [[-24, -31, 5.6], [-16, -37, 3.8], [25, 17, 4.6], [22, -34, 3.6], [-27, 8, 3.4], [6, 27, 4], [-11, 29, 3]], // [x, z, radius]
  bark: {
    tail: -42, nose: 33, top: 15, drop: 9.3, half: 33, thick: 5.4,           // an arched piece of bark: highest along the middle
    left: [[-42, 27], [-34, 31.5], [-26, 30], [-14, 33], [0, 31.4], [12, 33.2], [24, 30.4], [33, 26]], right: [[-42, -25], [-35, -30], [-27, -31.8], [-16, -30.2], [-3, -33], [10, -31], [22, -32.4], [33, -27.5]],
    front: [[-33, 29], [-24, 32.6], [-15, 29.6], [-6, 33], [4, 30.4], [13, 32.8], [22, 28.6], [33, 30.5]], back: [[-33, -37], [-22, -41.6], [-12, -38.5], [-2, -42], [9, -39.5], [19, -41.6], [33, -36]],
  },
};

const A = Math.PI / 180, C = Math.cos(D.pitch * A), S = Math.sin(D.pitch * A), body = table(D.body);
/** Body frame -> world. */
export const world = ([x, y, z]) => [x, D.y + y * C + z * S, z * C - y * S];
/** The skin: station z, angle in degrees from the back's middle line (90 = side line, 180 = belly). lift pushes it outward. */
export function skin(z, deg, lift = 0) {
  const [w, t, b] = body(z), a = deg * A, s = Math.sin(a), c = Math.cos(a), h = Math.max(0.01, c > 0 ? t : b), e = D.square, r = (Math.abs(s / Math.max(w, 0.01)) ** e + Math.abs(c / h) ** e) ** (-1 / e) + lift;
  return [r * s, r * c, z];
}
const bk = D.bark, [bl, br, bf, bb] = [bk.left, bk.right, bk.front, bk.back].map(table);
/** Bark, u back to front, v right to left -> [x, z]; and its smooth height. */
const splinter = noise(17);
export const barkAt = (u, v) => { // the broken outline is splintered: teeth across the grain at the two ends, chips along the sides
  const q = lerp(bk.tail, bk.nose, u), ends = (2 * u - 1) ** 8, flanks = (2 * v - 1) ** 8, x = lerp(br(q), bl(q), v) + flanks * 1.1 * splinter(q * 0.42, 3 * Math.sign(v - 0.5)), z = lerp(bb(x), bf(x), u);
  return [x, z + ends * (2.4 * splinter(x * 0.5, 9 * Math.sign(u - 0.5)) + 1.1 * splinter(x * 1.3, 5))];
};
export const barkY = (x, z) => bk.top - bk.drop * (x / bk.half) ** 2 - 0.9 * ((z + 8) / 42) ** 2;

// ------------------------------------------------------------------ drawing helpers
const rnd = rng(5), jitter = range(400, () => rnd());
const front = (p) => { const [x, y] = world(p); return [x, y]; }, side = (p) => { const [, y, z] = world(p); return [z, y]; }, top = (p) => { const [x, , z] = world(p); return [x, -z]; };
const line = (z0, z1, a, n = 24, lift = 0) => range(n, (i) => skin(lerp(z0, z1, i / (n - 1)), typeof a === 'function' ? a(i / (n - 1)) : a, lift));
const ringAt = (z, a0, a1, n = 40) => range(n, (i) => skin(z, lerp(a0, a1, i / (n - 1))));
const sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a.reduce((s, v, k) => s + v * b[k], 0), mix = (a, b, t) => a.map((v, k) => lerp(v, b[k], t));

/** A tapering body through 2D points with a radius at each. */
function horn2(g, pts, o) {
  const up = [], dn = []; pts.forEach(([h, v, r], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l * r, (b[0] - a[0]) / l * r]; up.push([h + n[0], v + n[1]]); dn.push([h - n[0], v - n[1]]); });
  g.blob([...up, ...dn.reverse()], o);
}
/** Several tapering bodies that read as one: all the outlines first, then all the fills. */
const union = (g, list, o) => { for (const p of list) horn2(g, p, { ...o, w: (o.w ?? 1.4) * 2, s: 'ink' }); for (const p of list) horn2(g, p, { ...o, s: 'none', sil: false }); for (const p of list) g.circle(p[p.length - 1][0], p[p.length - 1][1], p[p.length - 1][2], { ...o, s: 'none', sil: false }); };
const dense = (P, n = 14) => { const t = table(P.map((p, i) => [i / (P.length - 1), ...p])); return range(n, (i) => t(i / (n - 1))); };
function hornView(g, proj, o, hi) {
  const go = (P, m = 1) => dense(P).map(([x, y, z, r]) => [...proj([x * m, y, z]), r]);
  const all = [go(D.horn.stem), ...[1, -1].flatMap((m) => ['outer', 'inner', 'arm'].map((k) => go(D.horn[k], m)))];
  union(g, all, o); g.curve(go(D.horn.stem).slice(1, 13).map(([h, v, r]) => [h - r * 0.3, v + r * 0.35]), { s: hi, w: 2.2, o: 0.8 });
  for (const m of [1, -1]) g.curve(go(D.horn.arm, m).map(([h, v, r]) => [h, v + r * 0.3]), { s: hi, w: 1.6, o: 0.7 });
}
/** One limb segment between two world points: widths [[t, width]], teeth on the outer edge. */
function limb(g, p, q, out, widths, o, teeth = []) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], n = [-d[1], d[0]], k = n[0] * out[0] + n[1] * out[1] >= 0 ? 1 : -1, at = (t, w) => [p[0] + d[0] * L * t + n[0] * w * k, p[1] + d[1] * L * t + n[1] * w * k], w = table(widths);
  const outer = [], inner = []; for (let i = 0; i <= 12; i++) { const t = i / 12; for (const [u, h] of teeth) if (u - 0.09 > (i - 1) / 12 && u - 0.09 <= t) outer.push(at(u - 0.1, w(u) / 2), at(u + 0.035, w(u) / 2 + h), at(u + 0.03, w(Math.min(1, u + 0.03)) / 2)); if (!teeth.some(([u]) => Math.abs(u - 0.03 - t) < 0.075)) outer.push(at(t, w(t) / 2)); inner.push(at(t, -w(t) / 2)); }
  g.shape([...outer, ...inner.reverse()], o);
}
function leg(g, L, proj, m = 1) {
  const flip = ([x, y, z]) => [x * m, y, z], P = [world(L.hip), L.knee, L.ankle, L.toe].map(flip), [hip, knee, ankle, toe] = P.map(proj);
  const bend = sub(P[1], mix(P[0], P[2], 0.5)), o3 = [0, 0, 0], out = sub(proj(bend), proj(o3)), f = { f: 'limb', w: 1.3 };
  // tarsus: five beads and the two hooks
  const mid = mix(P[2], P[3], 0.5); mid[1] -= 0.7; const ts = (t) => proj(mix(mix(P[2], mid, t), mix(mid, P[3], t), t));
  for (let i = 0; i < 5; i++) { const a = ts(i / 5.4), b = ts((i + 0.92) / 5.4); limb(g, a, b, out, [[0, 0.75], [0.7, 1.35 - i * 0.06], [1, 1.1]], f); }
  const e = ts(0.9), n = ts(1), d = [n[0] - e[0], n[1] - e[1]], l = Math.hypot(...d) || 1; for (const s of [-1, 1]) g.curve([[n[0], n[1]], [n[0] + d[0] / l * 0.9 - d[1] / l * s * 0.75, n[1] + d[1] / l * 0.9 + d[0] / l * s * 0.75], [n[0] + d[0] / l * 1.9 - d[1] / l * s * 1.05, n[1] + d[1] / l * 1.9 + d[0] / l * s * 1.05], [n[0] + d[0] / l * 2.7 - d[1] / l * s * 0.75, n[1] + d[1] / l * 2.7 + d[0] / l * s * 0.75]], { s: 'limb', t: 0.42 });
  limb(g, knee, ankle, out, [[0, L.tibia[0] * 0.9], [0.12, L.tibia[0]], [0.55, (L.tibia[0] + L.tibia[1]) / 2], [0.92, L.tibia[1]], [1, L.tibia[1] * 0.86]], f, L.teeth);
  limb(g, hip, knee, out, [[0, L.femur * 0.6], [0.35, L.femur], [0.7, L.femur * 0.9], [0.94, L.femur * 0.62], [1, L.femur * 0.5]], f);
  g.circle(...knee, L.tibia[0] * 0.55, { f: 'limb', w: 1 });
  const h1 = mix(P[0], P[1], 0.2), h2 = mix(P[0], P[1], 0.85); g.line([proj(h1), proj(h2)].map(([h, v]) => [h, v + 0.55]), { s: 'red', w: 2, o: 0.9 }); g.line([proj(mix(P[1], P[2], 0.15)), proj(mix(P[1], P[2], 0.88))], { s: 'red', w: 1.4, o: 0.8 });
}
function antenna(g, proj, m = 1) {
  const f = ([x, y, z]) => proj([x * m, y, z]), a = D.antenna; g.line([f(a.root), f(a.elbow)], { s: 'red', t: 0.75 });
  for (let i = 1; i < 6; i++) g.circle(...f(mix(a.elbow, a.club, i / 7.5)), 0.42, { f: 'red', w: 0.8 });
  const c = f(a.club), e = f(a.elbow), rot = Math.atan2(c[1] - e[1], c[0] - e[0]) / A; for (const k of [-1, 0, 1]) g.at(...f(mix(a.elbow, a.club, 0.8)), { rot: rot + k * 13 }, (q) => q.ellipse(1.7, 0, 1.75, 0.44, { f: 'hair', w: 0.8 }));
}
const fringe = (g, pts, dir, len, seed = 0) => pts.forEach(([h, v], i) => { const j = jitter[(i * 7 + seed) % 400]; g.line([[h, v], [h + (dir[0] + (j - 0.5) * 0.7) * len * (0.6 + j * 0.6), v + dir[1] * len * (0.6 + j * 0.6)]], { s: 'hair', w: 1.2, o: 0.95 }); });
const dots = (g, pts, r = 0.13) => pts.forEach(([h, v]) => g.circle(h, v, r, { f: 'ink', s: 'none', sil: false, o: 0.6 }));

export default defineSheet({
  id: 'beetle', title: '獨角仙（雄）', sub: '體長 50 mm（不含角）　·　頭角 33 mm，末端分岔兩次　·　停在一片拱形樹皮上，前身抬高 8°', unit: 'mm', grid: 5, layout: 'tall',
  bounds: { x: [-33.2, 33.2], y: [0, 60.2], z: [-43, 37.6] },
  palette: [
    { key: 'shell', name: '鞘翅 暗紅棕', hex: '#4a1c14' }, { key: 'dark', name: '前胸、角 近黑', hex: '#26100d' }, { key: 'red', name: '透紅高光', hex: '#a04a2b' }, { key: 'limb', name: '足 黑褐', hex: '#1d0f0d' },
    { key: 'hair', name: '剛毛、觸角 橘褐', hex: '#c9782e' }, { key: 'wing', name: '後翅膜 琥珀', hex: '#dfa552' }, { key: 'bark', name: '樹皮 風化灰褐', hex: '#a08c74' }, { key: 'groove', name: '樹皮裂溝', hex: '#665240' }, { key: 'moss', name: '苔', hex: '#7d9646' }, { key: 'ink', name: '輪廓、複眼', hex: '#120a09' },
  ],
  notes: ['整隻身體先是一張封閉曲面，再裁出前胸、小盾片、兩片鞘翅、六節腹板', '頭角長過前胸加頭；第一次分岔在全長八成處，每支再分一次', '鞘翅最寬處在中後段；中縫筆直，前端讓給三角形小盾片', '腿節粗、脛節扁且帶齒、跗節五節加雙爪，全部踩在樹皮上', '橘褐色剛毛只長在下緣與接縫', '樹皮是配角：顏色比蟲淺、對比低'],
  views: {
    front(g) {
      // bark, seen on its broken end
      const arch = (o) => range(25, (i) => { const x = lerp(-33, 33, i / 24); return [x, barkY(x, -8) - o - (o > 5 ? 0.8 : 0) + (i % 2 ? 0.35 : -0.25) * (o ? 0.6 : 1)]; });
      g.shape([...arch(0), ...arch(bk.thick).reverse().map(([x, y]) => [x * 0.985, Math.max(0, y)])], { f: 'bark' });
      for (const k of [1.7, 3.3]) g.curve(arch(k).map(([x, y]) => [x * 0.98, y]), { s: 'groove', w: 1.2, o: 0.7 }); for (const x of [-27, -21.5, -13, -6, 2.5, 9, 16, 24, 29]) g.line([[x, barkY(x, -8)], [x * 0.99 + 0.4, barkY(x, -8) - 2.4]], { s: 'groove', w: 2 });
      for (const [x, w] of [[-25, 4], [-11, 3], [6, 4], [25, 4.6]]) g.blob(range(9, (i) => { const q = x + (i / 8 - 0.5) * w * 2; return [q, barkY(q, -8) + (i % 2 ? 0.75 : 0.25)]; }).concat([[x + w, barkY(x + w, -8) - 0.8], [x, barkY(x, -8) - 1.4], [x - w, barkY(x - w, -8) - 0.8]]), { f: 'moss', w: 0.8 });
      g.mirror((q) => { leg(q, D.legs[2], ([x, y]) => [x, y]); leg(q, D.legs[1], ([x, y]) => [x, y]); });
      // abdomen and elytra behind the pronotum
      g.shape(ringAt(-10, 0, 360, 80).map(front), { f: 'dark' }); g.shape([...ringAt(-10, 0, 103).map(front), ...ringAt(-10, -103, 0).map(front)], { f: 'shell' }); g.line([front(skin(-10, 0)), front(skin(3, 0))], { s: 'ink', w: 2 });
      fringe(g, ringAt(2, 108, 178, 26).map(front), [0.1, -1], 1.5); fringe(g, ringAt(2, -178, -108, 26).map(front), [-0.1, -1], 1.5, 90);
      // pronotum: a second dome in front
      const pr = [...ringAt(7, -112, 112, 60)].map(front); g.shape(pr, { f: 'dark', w: 1.8 }); g.shape(ringAt(12.5, -112, 112, 50).map(front), { f: '#34150f', w: 0.9, s: 'red', sil: false }); g.shape(ringAt(16.4, -112, 112, 40).map(front), { f: 'ink', w: 1, sil: false });
      g.mirror((q) => { q.blob([[4.6, 34.6], [7.6, 32.6], [9.6, 29.6], [8.8, 29.8], [6.6, 32.2], [4.2, 33.8]], { f: 'red', s: 'none', o: 0.75, sil: false }); });
      dots(g, range(70, (i) => { const a = (jitter[i] - 0.5) * 190, z = 7.6 + jitter[i + 90] * 6; return front(skin(z, a)); }));
      // thoracic horn, end on
      const sp = (P, m = 1) => dense(P, 8).map(([x, y, z, r]) => [...front([x * m, y, z]), r]); union(g, [sp(D.spine.stem), sp(D.spine.tine), sp(D.spine.tine, -1)], { f: 'dark' });
      // head
      g.mirror((q) => { leg(q, D.legs[0], ([x, y]) => [x, y]); q.circle(...front(D.head.eye), D.head.eyeR, { f: 'ink' }); q.circle(front(D.head.eye)[0] + 0.5, front(D.head.eye)[1] + 0.6, 0.4, { f: '#8fa0ad', s: 'none', sil: false }); });
      const hc = front(D.head.at), cl = D.head.clypeus; g.ellipse(hc[0], hc[1], D.head.r[0] - 0.3, D.head.r[1], { f: 'dark', w: 1.6 }); const c2 = front(cl); g.shape([[-cl[0], c2[1] + 1.3], [cl[0], c2[1] + 1.3], [cl[0] * 0.92, c2[1] - 0.6], [1, c2[1] - 0.15], [-1, c2[1] - 0.15], [-cl[0] * 0.92, c2[1] - 0.6]], { f: '#34150f' });
      g.mirror((q) => fringe(q, range(9, (i) => [lerp(0.4, 2.7, i / 8), c2[1] - 0.4]), [-0.35, -1], 2.2, 30));
      g.mirror((q) => antenna(q, front)); hornView(g, front, { f: 'dark', w: 1.5 }, 'red');
      const tipO = front(D.horn.outer[2]), sideY = front(skin(-10, 90));
      g.dim([-13.6, sideY[1]], [13.6, sideY[1]], '鞘翅寬 27', -31).dim([-tipO[0], tipO[1]], [tipO[0], tipO[1]], '角尖距 21', 7.4).dim([-33.2, 0], [-33.2, 60.2], '60', 4).note([24.4, 13.3], [27, 30], '脛節帶齒').note([4.2, 57], [17, 57.5], '第二次分岔').note([1.5, 44.5], [14, 46], '胸角小分岔');
    },
    side(g) {
      const edge = (o, n = 40) => range(n, (i) => { const z = lerp(-42, 32.4, i / (n - 1)); return [z, barkY(0, z) - o + (jitter[i] - 0.5) * 1.1 * (o ? 0.4 : 1)]; }), low = range(30, (i) => { const z = lerp(-35, 26, i / 29); return [z, i % 3 ? 0 : 0.5]; });
      g.shape([...edge(0), [33.4, 10], [32.6, 5], [29.5, 1.6], ...low.reverse(), [-39, 1.8], [-42, 5], [-43, 10]], { f: 'bark' });
      for (const [o, d] of [[2.6, 0], [5.2, 2], [7.8, 1], [10.6, 3]]) g.curve(range(16, (i) => [lerp(-40 + d, 30 - d, i / 15), 14.2 - o - 0.8 * ((lerp(-40, 30, i / 15) + 8) / 42) ** 2 + (jitter[i * 3 + d] - 0.5) * 1.1]), { s: 'groove', w: 1.6, o: 0.75 });
      for (const [z, w] of [[-32, 6], [8, 3.6], [28, 3.2]]) g.blob(range(11, (i) => { const q = z + (i / 10 - 0.5) * w * 2; return [q, barkY(23, q) + (i % 2 ? 1.5 : 0.7)]; }).concat([[z + w * 0.8, 8.4], [z + w * 0.3, 6.9], [z - w * 0.3, 7.6], [z - w * 0.8, 8.6]]), { f: 'moss', w: 0.8 });
      // belly plates, then the hard shells over them
      const E = D.elytra, P = D.pronotum;
      g.shape([...line(18, -25.8, 0, 60, -0.4), ...line(-25.8, 18, 180, 60)].map(side), { f: 'dark' });
      for (const z of D.ventrites) g.curve(range(8, (i) => side(skin(z + 0.5 * Math.sin(i / 7 * Math.PI), lerp(104, 178, i / 7)))), { s: 'red', w: 1.2, o: 0.9 });
      fringe(g, line(2, -23, 107, 60).map(side), [-0.35, -1], 1.7); fringe(g, line(15, 4, 118, 30).map(side), [-0.2, -1], 1.9, 50);
      const tail = range(10, (i) => skin(lerp(-24.6, E.tip, i / 9), lerp(E.margin, 40, i / 9)));
      g.shape([...line(E.front, E.tip, 0, 60), ...tail.slice().reverse(), ...line(-24.6, E.front, E.margin, 40)].map(side), { f: 'shell', w: 1.8 });
      g.curve(line(2.6, -24.4, (t) => E.margin - 9 + t * 3, 20).map(side), { s: 'ink', w: 1.1 }); for (const a of [22, 42, 62]) g.curve(line(0.5, -20.5, (t) => a + 6 * t, 16).map(side), { s: 'ink', w: 0.9, o: 0.55 });
      g.shape([...line(0, -20, 14, 20), ...line(-20, 0, (t) => 22 + 9 * Math.sin(t * Math.PI), 20)].map(side), { f: 'red', s: 'none', sil: false, o: 0.7 }); g.shape([...line(-5, -18, 27, 12), ...line(-18, -5, 32, 12)].map(side), { f: '#d98a62', s: 'none', sil: false, o: 0.6 });
      dots(g, range(150, (i) => side(skin(lerp(2, -22, jitter[i]), 12 + jitter[i + 150] * 82))), 0.12);
      g.shape([...line(P.rear, P.front, 0, 30), ...ringAt(P.front, 0, P.margin, 12), ...line(P.front, P.rear, P.margin, 24), ...ringAt(P.rear, P.margin, 0, 20)].map(side), { f: 'dark', w: 1.8 });
      g.curve([...line(P.rear + 0.7, P.front - 0.6, P.margin - 8, 20)].map(side), { s: 'red', w: 1.2 }); g.curve(ringAt(P.rear + 0.7, 4, P.margin - 8, 20).map(side), { s: 'red', w: 1.2 }); g.shape([...line(5.5, 13, 34, 14), ...line(13, 5.5, (t) => 42 + 9 * Math.sin(t * Math.PI), 14)].map(side), { f: 'red', s: 'none', sil: false, o: 0.75 });
      dots(g, range(70, (i) => side(skin(lerp(5, 15.5, jitter[i + 40]), 20 + jitter[i + 200] * 78))), 0.13); fringe(g, ringAt(16.4, 10, 105, 18).map(side), [1, -0.2], 1.2, 12);
      const sp = (Q) => dense(Q, 10).map(([x, y, z, r]) => [...side([x, y, z]), r]); horn2(g, [...sp(D.spine.stem), ...sp(D.spine.tine).slice(1)], { f: 'dark', w: 1.6 }); g.curve(sp(D.spine.stem).map(([h, v, r]) => [h - r * 0.4, v + r * 0.2]), { s: 'red', w: 1.8 });
      const H = D.head, c = side(H.at), cl = side(H.clypeus); g.at(c[0], c[1], { rot: D.pitch }, (q) => q.ellipse(0, 0, H.r[2], H.r[1], { f: 'dark', w: 1.6 })); g.shape([[c[0] + 1, c[1] + 2.4], [cl[0], cl[1] + 0.9], [cl[0] + 0.5, cl[1] - 0.3], [cl[0] - 0.6, cl[1] - 1.1], [c[0], c[1] - 2.9]], { f: 'dark' });
      fringe(g, range(14, (i) => [lerp(c[0] - 1, cl[0] - 0.3, i / 13), lerp(c[1] - 3, cl[1] - 0.8, i / 13)]), [0.35, -1], 2.3, 60); g.circle(...side(H.eye), H.eyeR, { f: 'ink' }); g.circle(side(H.eye)[0] + 0.5, side(H.eye)[1] + 0.6, 0.42, { f: '#8fa0ad', s: 'none', sil: false });
      antenna(g, side); hornView(g, side, { f: 'dark', w: 1.5 }, 'red');
      for (const L of [D.legs[2], D.legs[1], D.legs[0]]) leg(g, L, ([, y, z]) => [z, y]);
      const t0 = side([0, 0, -25.8]), h0 = side([0, 0, 23.6]); g.dim([t0[0], 37], [h0[0], 37], '體長 50', 14).dim([-43, 0], [33.4, 0], '樹皮 76', -5).note(side(skin(-17, 0)), [-34, 43], '鞘翅整片圓拱').note(side([0, 5.2, 27]), [36, 34], '頭角先平後翹').note([-34, 9.5], [-38, 27], '後足向後撐');
    },
    top(g) {
      const out = [...range(30, (i) => barkAt(i / 29, 1)), ...range(24, (i) => barkAt(1, 1 - i / 23)), ...range(30, (i) => barkAt(1 - i / 29, 0)), ...range(24, (i) => barkAt(0, i / 23))].map(([x, z]) => [x, -z]); g.shape(out, { f: 'bark', w: 1.6 });
      for (let k = 0; k < 13; k++) { const v = 0.06 + k * 0.075; g.curve(range(9, (i) => { const [x, z] = barkAt(0.03 + 0.94 * i / 8, v + (jitter[k * 9 + i] - 0.5) * 0.035); return [x, -z]; }), { s: 'groove', w: k % 3 ? 1.3 : 2.4, o: 0.7 }); }
      for (const [x, z, r] of D.moss) g.blob(range(12, (i) => { const a = i / 12 * 6.283, q = r * (0.75 + 0.4 * jitter[i + Math.round(r * 9)]); return [x + q * Math.cos(a), -z + q * Math.sin(a)]; }), { f: 'moss', w: 0.8, sil: false });
      g.mirror((q) => { for (const L of D.legs) leg(q, L, ([x, , z]) => [x, -z]); });
      const E = D.elytra, P = D.pronotum, sc = D.scutellum;
      g.shape(range(40, (i) => skin(lerp(-24, -25.8, 1 - Math.abs(i / 19.5 - 1)), i < 20 ? 90 : -90)).map(top), { f: 'dark' });
      for (const m of [1, -1]) {
        const seam = line(sc.tip, E.tip, 0, 30), apex = range(8, (i) => skin(lerp(E.tip, -24.2, i / 7), m * lerp(12, 88, i / 7))), rim = line(-24.2, E.front, m * 90, 40);
        g.shape([...seam, ...apex, ...rim, skin(E.front, m * 15), skin(E.front - 0.5, m * 14)].map(top), { f: 'shell', w: 1.7 });
        g.curve(line(1.6, -23.6, m * 81, 24).map(top), { s: 'ink', w: 1 }); g.curve(line(sc.tip - 0.4, -23.4, m * 4.4, 20).map(top), { s: 'ink', w: 0.9, o: 0.8 }); for (const a of [19, 36, 54]) g.curve(line(1.5, -21, (t) => m * (a + 3 * Math.sin(t * 3)), 16).map(top), { s: 'ink', w: 0.9, o: 0.5 });
        g.shape([...line(-1, -20, m * 26, 16), ...line(-20, -1, (t) => m * (34 + 7 * Math.sin(t * Math.PI)), 16)].map(top), { f: 'red', s: 'none', sil: false, o: m > 0 ? 0.75 : 0.45 }); if (m > 0) g.shape([...line(-4, -16, 29, 10), ...line(-16, -4, 33, 10)].map(top), { f: '#d98a62', s: 'none', sil: false, o: 0.65 });
        dots(g, range(110, (i) => top(skin(lerp(1.5, -22.5, jitter[i + 30 * (m + 1)]), m * (8 + jitter[i + 190] * 76)))), 0.12);
      }
      g.blob([[-sc.half, sc.front], [0, sc.front + 0.2], [sc.half, sc.front], [1.5, 0.6], [0, sc.tip], [-1.5, 0.6]].map(([x, z]) => top([x, 10, z])), { f: 'dark', w: 1.3 });
      const rear = range(21, (i) => { const a = lerp(-90, 90, i / 20); return skin(P.rear - 0.5 * Math.cos(a * A) ** 4, a); }); g.shape([...rear, ...line(P.rear, P.front, 90, 24), ...range(15, (i) => { const a = lerp(90, -90, i / 14); return skin(P.front - 0.9 * Math.cos(a * A) ** 2, a); }), ...line(P.front, P.rear, -90, 24)].map(top), { f: 'dark', w: 1.8 });
      g.mirror((q) => { q.curve(line(P.rear + 0.6, P.front - 0.6, 78, 20).map(top), { s: 'red', w: 1.1 }); q.shape([...line(6, 13, 38, 12), ...line(13, 6, (t) => 46 + 9 * Math.sin(t * Math.PI), 12)].map(top), { f: 'red', s: 'none', sil: false, o: 0.7 }); }); g.curve(rear.map(([x, y, z]) => top([x * 0.96, y, z + 0.7])), { s: 'red', w: 1.1 });
      dots(g, range(90, (i) => top(skin(lerp(5, 15.5, jitter[i + 11]), (jitter[i + 220] - 0.5) * 160))), 0.13);
      const H = D.head, hc = top(H.at), cl = top(H.clypeus); g.mirror((q) => { q.circle(...top(H.eye), H.eyeR, { f: 'ink' }); antenna(q, top); }); g.blob([[-4.2, hc[1] + 2], [4.2, hc[1] + 2], [4.5, hc[1] - 0.6], [H.clypeus[0], cl[1] + 0.3], [1.2, cl[1] - 0.1], [-1.2, cl[1] - 0.1], [-H.clypeus[0], cl[1] + 0.3], [-4.5, hc[1] - 0.6]], { f: 'dark', w: 1.4 });
      const sp = (Q, m = 1) => dense(Q, 8).map(([x, y, z, r]) => [...top([x * m, y, z]), r]); union(g, [sp(D.spine.stem).slice(1), sp(D.spine.tine), sp(D.spine.tine, -1)], { f: 'dark', w: 1.5 }); g.curve(sp(D.spine.stem).slice(1).map(([h, v, r]) => [h - r * 0.35, v]), { s: 'red', w: 1.8 });
      hornView(g, top, { f: 'dark', w: 1.5 }, 'red');
      const w = barkAt(0.5, 1); g.dim([-33.2, 43], [33.2, 43], '樹皮 66', 3).dim([-30, 7.6], [30, 7.6], '中足跨距 60', -49).note(top(skin(1, 0)), [36.5, 5], '三角形小盾片').note(top(skin(-15, 0)), [36.5, 27], '中縫');
      // detail in the empty corner: the hind wing spread out, same scale
      const W = D.wing, ox = 57, oy = -22.6, q = { sil: false }, wp = wingOutline(W); g.blob(wp.map(([a, b]) => [ox + a, oy + b]), { f: 'wing', w: 1.6, ...q, o: 0.8 });
      for (const V of wingVeins(W)) g.curve(V.pts.map(([a, b]) => [ox + a, oy + b]), { s: '#7a3f18', w: V.r * 5.2 });
      g.line([[ox + W.span * W.fold, oy + 3.4], [ox + W.span * W.fold - 1.5, oy - 16]], { s: '#b3402a', w: 1.4, dash: '6 5' }); g.dim([ox, oy + 2], [ox + W.span, oy + 2], '後翅展開 47（同比例）', 5).note([ox + W.span * W.fold - 1, oy - 11], [ox + 36, oy - 17], '橫向摺線：收起時翅端往內折');
    },
  },
});

/** Hind wing, unfolded: outline and veins as [along the span, towards the front edge]. Shared by the drawing and the model. */
export function wingOutline({ span: s, chord: c }) {
  return [[0, 0.6], [0.1, 1.3], [0.3, 1.9], [0.5, 1.8], [0.7, 1.9], [0.86, 1.0], [0.97, -1.6], [1, -4.6], [0.95, -8], [0.84, -10.6], [0.7, -11.6], [0.58, -12.2], [0.46, -14.6], [0.32, -16.4], [0.18, -15.6], [0.07, -11], [0.015, -5]].map(([a, b]) => [a * s, b * c / 18.5]);
}
export function wingVeins({ span: s, chord: c }) {
  const k = c / 18.5, V = (r, ...p) => ({ r, pts: p.map(([a, b]) => [a * s, b * k]) });
  return [
    V(0.42, [0, 0.4], [0.1, 1.0], [0.3, 1.6], [0.52, 1.5]), V(0.34, [0.52, 1.5], [0.7, 1.55], [0.85, 0.7], [0.94, -1.2]), V(0.36, [0, -0.2], [0.14, -0.5], [0.34, 0], [0.52, 0.2]), V(0.24, [0.52, 0.2], [0.64, 0.1], [0.76, -1], [0.86, -3.4]),
    V(0.28, [0, -0.8], [0.12, -2.2], [0.3, -3.4], [0.45, -3.6], [0.5, -2.2], [0.44, -1.4]), V(0.22, [0.45, -3.6], [0.51, -5.4], [0.54, -8.6], [0.55, -11.6]), V(0.22, [0.54, -4.2], [0.68, -4.6], [0.82, -6.4], [0.93, -7.6]), V(0.24, [0, -1.2], [0.1, -4.4], [0.26, -8.6], [0.42, -14.4]), V(0.2, [0.13, -5.4], [0.3, -7.2], [0.46, -10], [0.52, -12.6]),
    V(0.2, [0.05, -3.4], [0.12, -8], [0.22, -12.4], [0.27, -15.8]), V(0.18, [0.02, -3], [0.05, -7], [0.1, -11.4]), V(0.16, [0.6, -5], [0.68, -8], [0.72, -11.2]),
  ];
}
