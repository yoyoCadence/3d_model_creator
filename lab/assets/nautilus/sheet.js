// Three views of the nautilus over its piece of reef. h, v in centimetres; the bottom of the rock is 0.
import { defineSheet } from '../../kit/sheet.js';
import { D, R, TAU, range, lerp, clamp, rOf, side, onShell, onSeptum, onTube, SEPTA, lip, world, fromHead } from './size.js';
import { TENT, EYE, FUNNEL, head } from './body.js'; import { POST, TWIGS, ground } from './scene.js';
export * from './size.js';
const { sin, cos, PI, max, min, hypot } = Math, B = D.base;
/** Points of a surface seen along an axis → an outline: widest reach left and right at every height. */
const envelope = (pts, step = 0.35) => { const L = new Map(); for (const [h, v] of pts) { const k = Math.round(v / step), e = L.get(k); if (!e) L.set(k, [h, h]); else { e[0] = min(e[0], h); e[1] = max(e[1], h); } } const K = [...L.keys()].sort((a, b) => a - b); return [...K.map((k) => [L.get(k)[1], k * step]), ...K.reverse().map((k) => [L.get(k)[0], k * step])]; };
const SHELL = range(150, (i) => range(27, (j) => { const v = j / 26; return [-1, 1].map((s) => world(onShell(lerp(-TAU, lip(v), i / 149), v, s))); })).flat(2);
const HEAD = (() => { const o = []; for (let i = 0; i <= 44; i++) for (let j = 0; j <= 40; j++) for (let k = 0; k <= 20; k++) { const p = [lerp(-3, 4.9, i / 44), lerp(-3.9, 5.2, j / 40), lerp(0, 4.2, k / 20)]; if (head(p) < 0.02) o.push(world(fromHead(p)), world(fromHead([p[0], p[1], -p[2]]))); } return o; })();
const arms = TENT.map((T) => { const up = [0, 1, 0], sd = [T.dir[1] * up[2] - T.dir[2] * up[1], T.dir[2] * up[0] - T.dir[0] * up[2], T.dir[0] * up[1] - T.dir[1] * up[0]], full = T.sheath * 0.92 + T.len; return range(7, (i) => { const x = full * i / 6, q = (x / full) ** 2 * full; return world(fromHead(T.p.map((v, k) => v + T.dir[k] * x + (k === 1 ? T.bend * q * 0.42 : 0) + sd[k] * (T.veer ?? 0) * q * 0.3))); }); }), eye = [-1, 1].map((s) => world(fromHead([EYE[0], EYE[1], s * EYE[2]]))), fun = [0, 1, 2, 3.9].map((x) => world(fromHead([FUNNEL[0] + x, FUNNEL[1] - 0.18 * sin(x / 3.9 * PI), 0])));
const rock = (k, h, w) => { k.shape([[h - w * 0.98, B.h - 1], [h - w, 4.4], [h - w * 0.86, 7.2], [h - w * 0.4, 9.7], [h + w * 0.4, 9.7], [h + w * 0.86, 7.2], [h + w, 4.4], [h + w * 0.98, B.h - 1]], { f: 'rock' }); };
const reef = (k, h, r, P, S, stones) => { k.shape([[h - r * 0.9, 0], [h + r * 0.9, 0], [h + r, 1.0], [h + r * 0.98, 1.35], [h + r * 0.72, B.h], [h - r * 0.72, B.h], [h - r * 0.98, 1.35], [h - r, 1.0]], { f: 'sand' }); for (const [x, w, y] of stones) k.shape([[x - w, B.h - 1], [x - w * 0.95, y * 0.78], [x - w * 0.5, y], [x + w * 0.5, y], [x + w * 0.95, y * 0.78], [x + w, B.h - 1]], { f: 'rock' }); rock(k, P, 3.6); for (const [x, y, t, a, q] of S) k.shape([[x - q * 0.8, y - 0.4], [x + q * 0.8, y - 0.4], [x + sin(a) * t + q * cos(a), y + cos(a) * t - q * sin(a)], [x + sin(a) * t - q * cos(a), y + cos(a) * t + q * sin(a)]], { f: 'sponge' }); };
const paint = (k, ax, pts) => pts.map((p) => [p[ax] * (ax === 2 ? 1 : 1), p[1]]);
function front(k) {
  reef(k, B.x, B.rx, POST[0], [[-1.5, 8.2, 5.4, -0.16, 0.62], [-2.4, 7.4, 3.9, -0.35, 0.5], [-0.7, 8.6, 4, 0.05, 0.52], [9.9, 3.6, 3.6, 0.14, 0.55], [10.8, 3.3, 2.7, 0.31, 0.46], [-10.2, 4, 2.9, -0.14, 0.5]], [[-9.6, 3.0, 4.7], [10.4, 2.8, 4.3], [8.6, 1.8, 3.4], [-11.5, 1.6, 3.1]]);
  for (const [p, w] of TWIGS) k.line(p.map((q) => [q[0], q[1]]), { s: 'fan', t: w * 1.9 });
  for (const a of arms) k.curve(a.map((p) => [p[0], p[1]]), { s: 'skin', t: 0.3 }); k.shape(envelope(HEAD.map((p) => [p[0], p[1]])), { f: 'skin' }); k.curve(fun.map((p) => [p[0], p[1]]), { s: 'skin', t: 1.9 });
  k.shape([...range(90, (i) => world(onShell(lerp(-TAU, lip(1), i / 89), 1))).map((p) => [p[0], p[1]]), ...range(20, (i) => world(onShell(lip(1 - i / 19), 1 - i / 19))).map((p) => [p[0], p[1]])], { f: 'shell' }); k.line(range(120, (i) => world(onShell(-TAU - i / 119 * TAU * 1.2, 1))).map((p) => [p[0], p[1]]), { s: 'stripe', w: 1 }); for (const t of SEPTA.slice(0, 18)) k.line(range(9, (i) => world(onSeptum(t, i / 8, 1))).map((p) => [p[0], p[1]]), { s: 'stripe', w: 1 }); k.circle(eye[1][0], eye[1][1], 1.2, { f: 'eye' });
  const l = world(onShell(-PI + lip(1), 1)), r = world(onShell(lip(1), 1)); k.dim([l[0], l[1]], [r[0], r[1]], `殼寬 ${D.across} cm`, -3.2); k.note([-3, 23], [-13, 27], '31 片隔板，約 30 格'); k.note([eye[1][0], eye[1][1]], [16, 24], '針孔眼');
}
function sideView(k) {
  reef(k, B.z, B.rz, POST[1], [[POST[1] + 0.9, 8.2, 5.4, 0, 0.62], [POST[1] + 1.5, 8.6, 4, 0, 0.52], [-6.6, 3.6, 3.6, 0, 0.55], [-8, 4, 2.9, 0, 0.5]], [[-8.2, 2.9, 4.4], [-7, 2.8, 4.3], [3.8, 1.8, 3.4], [1.4, 1.6, 3.1]]);
  for (const [p, w] of TWIGS) k.line(p.map((q) => [q[2], q[1]]), { s: 'fan', t: w * 1.9 }); k.shape(envelope(SHELL.map((p) => [p[2], p[1]])), { f: 'shell' }); k.shape(envelope(HEAD.map((p) => [p[2], p[1]])), { f: 'skin' }); for (const e of eye) k.ellipse(e[2], e[1], 0.5, 1.2, { f: 'eye' }); for (const a of arms) k.curve(a.map((p) => [p[2], p[1]]), { s: 'skin', t: 0.3 }); k.circle(fun[3][2], fun[3][1], 0.8, { f: 'skin' });
}
function top(k) {
  const V = (z) => -z; k.shape(range(60, (i) => [B.x + B.rx * cos(i * TAU / 60), V(B.z + B.rz * sin(i * TAU / 60))]), { f: 'sand' }); k.circle(POST[0], V(POST[1]), 3.6, { f: 'rock' }); for (const [x, z, r] of [[-9.6, -8.2, 3], [10.4, -7, 2.5], [8.6, 3.8, 1.6], [-11.5, 1.4, 1.4]]) k.circle(x, V(z), r, { f: 'rock' }); k.shape(envelope(HEAD.map((p) => [p[0], V(p[2])])), { f: 'skin' }); for (const a of arms) k.curve(a.map((p) => [p[0], V(p[2])]), { s: 'skin', t: 0.3 }); k.shape(envelope(SHELL.map((p) => [p[0], V(p[2])])), { f: 'shell' });
}
void paint; void rOf; void side; void onTube; void clamp; void hypot; void R; void ground;
export default defineSheet({
  id: 'nautilus', title: '鸚鵡螺', sub: '每多轉一圈，殼就放大三倍，樣子永遠不變', unit: 'cm', grid: 5,
  bounds: { x: [-17.6, 17.6], y: [0, 25.7], z: [-17.4, 10.6] },
  palette: [{ key: 'shell', name: '殼底色', hex: '#f4ead8' }, { key: 'stripe', name: '火焰紋', hex: '#a8481f' }, { key: 'skin', name: '頭罩與觸手', hex: '#c98b62' }, { key: 'eye', name: '眼睛', hex: '#6d4326' }, { key: 'rock', name: '礁石', hex: '#8a8070' }, { key: 'sand', name: '沙', hex: '#b9ac90' }, { key: 'sponge', name: '海綿', hex: '#d8a53a' }, { key: 'fan', name: '海扇', hex: '#c43f5c' }],
  notes: ['殼寬 16.8 公分，每圈放大 3 倍', '隔板 31 片，每 22.5 度一片', '觸手 42 根，每邊 21 根', '繞礁石倒著游一圈約 6 秒'],
  views: { front, side: sideView, top },
});
