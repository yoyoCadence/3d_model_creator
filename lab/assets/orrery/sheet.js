// Table orrery: a turned drum, a cage with 18 wheels, eight tubes one inside the other, six planets. Everything the model needs is in D
// (tooth counts and angles come from train.js). Centimetres. y = 0 is the table.
import { defineSheet } from '../../kit/sheet.js';
import { PLANETS, MOON, SHAFTS, spot, pose, wheels, LEAN } from './train.js';

const layer = (i) => 12 + 0.88 * i;
export const D = {
  base: { feet: 2.3, top: 10.8,
    out: [[18.4, 2.3], [20.4, 2.3], [20.7, 2.7], [20.7, 3.5], [20.1, 4], [19.7, 4.2], [19.35, 4.6], [19.2, 5.2], [19.2, 8.3], [19.4, 8.7], [19.9, 9], [20.2, 9.5], [20.1, 10.1], [19.5, 10.5], [18.6, 10.8], [16.6, 10.8]] },
  foot: { R: 17.2, r: 1.75, a: [45, 135, 225, 315] },
  floor: { r: 16.4, y: [10.8, 11.2] }, layer, wheel: 0.4,
  pillar: { R: 15.4, a0: 0.5, n: 6, y: [11.2, 20.55] },
  dial: { r: 16.6, in: 11.7, hub: 3.1, y: [20.55, 20.95], spoke: 1.5, a0: -29.5 },
  bridge: { y: layer(4), w: 1.5, t: 0.4 },
  tubes: { post: [0, 0.2], mercury: [0.24, 0.36], venus: [0.4, 0.52], earth: [0.56, 0.68], fixed: [0.72, 0.86], mars: [0.9, 1.04], jupiter: [1.08, 1.22], saturn: [1.26, 1.4], date: [1.44, 1.58] },   // bore and outside radius
  arm: { date: 21.3, saturn: 22.3, jupiter: 23.25, mars: 24.2, low: 25, A: 25.55, B: 26.1, C: 26.65, earth: 27.25, venus: 28.5, mercury: 29.35, moon: 29.5, t: 0.3 },
  globe: 34, sun: 2.5, moon: MOON,
  ring: { in: 2.3, out: 3.6, tilt: 26.7 }, moons: [[2.6, 110], [2.95, 200], [3.3, 290], [3.65, 160]],   // moons of Jupiter: radius, angle from the arm
  crank: { y: 7.2, x: 22.9, r: 3.5, grip: 4.4 },
  plaque: { w: 15, h: 2.7, y: 6.75, r: 19.25 },
};

const at = Object.fromEntries(Object.keys(PLANETS).map((k) => [k, spot(k, 0)])), W = wheels().filter((w) => w.frame === 'cage');
export const moonAt = (y) => { const q = pose(y), a = q.cage.earth + q.arm.moon, [x, z] = spot('earth', y); return [x + MOON.R * Math.cos(a), z - MOON.R * Math.sin(a)]; };
export const joveMoons = (y) => { const a = pose(y).cage.jupiter, [x, z] = spot('jupiter', y); return D.moons.map(([r, d]) => [x + r * Math.cos(a + d * Math.PI / 180), z - r * Math.sin(a + d * Math.PI / 180)]); };
const polar = (r, deg) => [r * Math.cos(deg * Math.PI / 180), -r * Math.sin(deg * Math.PI / 180)];

export default defineSheet({
  id: 'orrery', title: '太陽系儀', sub: '手搖式，六行星＋月亮；行星停在 2027 年夏至的位置', unit: 'cm', grid: 5,
  bounds: { x: [-22.6, 32], y: [0, 36.5], z: [-20.7, 20.7] },
  palette: [
    { key: 'wood', name: '桃花心木', hex: '#6a2f1f' }, { key: 'brass', name: '黃銅', hex: '#cfa24a' }, { key: 'dial', name: '錶盤（鍍銀）', hex: '#d8d4c6' }, { key: 'steel', name: '藍鋼', hex: '#34465e' }, { key: 'sun', name: '太陽燈', hex: '#ffcf73' },
    { key: 'sea', name: '海', hex: '#2f6a92' }, { key: 'rust', name: '火星', hex: '#b5573a' }, { key: 'cream', name: '木星', hex: '#d9b98c' }, { key: 'ivory', name: '象牙', hex: '#ece3cd' }, { key: 'ebony', name: '黑檀', hex: '#241d1a' },
  ],
  notes: ['31 個齒輪，齒數由真實公轉週期搜尋而來', '搖 12 圈＝一年；百年後水星只差 7°', '月亮 19 年 235 個月（默冬週期）', '地軸永遠朝同一個方向，月亮白面永遠朝太陽', '錶盤：月份、日、黃道十二宮'],
  views: { front: (p) => elevation(p, ([x]) => x), side: (p) => elevation(p, ([, z]) => z), top },
});

/** Front and side differ only in which way a point on the ground plan is read. */
function elevation(p, h) {
  const B = D.base, front = h([1, 0]) === 1, c = D.crank;
  for (const a of D.foot.a) { const [x, z] = polar(D.foot.R, a); p.circle(h([x, z]), D.foot.r, D.foot.r, { f: 'brass' }); }
  if (front) p.rect(19, c.y - 0.35, c.x, c.y + 0.35, { f: 'steel' }).rect(c.x - 0.3, c.y - c.r - 0.7, c.x + 0.3, c.y + 0.8, { f: 'brass' }, 0.25).rect(c.x + 0.3, c.y - c.r - 0.65, c.x + 0.5 + c.grip, c.y - c.r + 0.65, { f: 'ebony' }, 0.5);
  p.shape([...B.out, ...B.out.map(([r, y]) => [-r, y]).reverse()], { f: 'wood' });
  if (front) p.rect(-D.plaque.w / 2, D.plaque.y - D.plaque.h / 2, D.plaque.w / 2, D.plaque.y + D.plaque.h / 2, { f: 'brass' }, 0.4);
  // cage
  p.rect(-D.floor.r, D.floor.y[0], D.floor.r, D.floor.y[1], { f: 'brass' });
  for (const w of W) { const x = h(w.at), r = w.teeth * w.m / 2 + w.m, y = D.layer(w.layer); p.rect(x - r, y - D.wheel / 2, x + r, y + D.wheel / 2, { f: 'brass', w: 0.8 }); }
  for (const k of ['F', 'L']) p.line([[h(SHAFTS[k]), 11], [h(SHAFTS[k]), 20.6]], { s: 'steel', t: 0.5 }); p.line([[h(SHAFTS.P), 11], [h(SHAFTS.P), 12.4]], { s: 'steel', t: 0.5 });
  const [bx, bz] = polar(D.pillar.R, D.pillar.a0); p.rect(-h([bx, bz]), D.bridge.y - 0.2, h([bx, bz]), D.bridge.y + 0.2, { f: 'brass' });
  p.line([[0, 11], [0, 20.6]], { s: 'brass', t: 2.6 });
  for (let i = 0; i < D.pillar.n; i++) { const x = h(polar(D.pillar.R, D.pillar.a0 + 60 * i)); p.shape([[0.85, 0], [0.85, 0.5], [0.45, 1], [0.38, 2.4], [0.62, 4.2], [0.62, 5.1], [0.38, 7], [0.45, 8.35], [0.85, 8.85], [0.85, 9.35]].flatMap(([r, y]) => [[x + r, 11.2 + y]]).concat([[0.85, 9.35], [0.85, 8.85], [0.45, 8.35], [0.38, 7], [0.62, 5.1], [0.62, 4.2], [0.38, 2.4], [0.45, 1], [0.85, 0.5], [0.85, 0]].map(([r, y]) => [x - r, 11.2 + y])), { f: 'brass' }); }
  p.rect(-D.dial.r, D.dial.y[0], D.dial.r, D.dial.y[1], { f: 'dial' });
  // tubes, arms, stems, globes
  p.shape([[-1.6, 21], [-1.6, 21.6], [-1.4, 22.5], [-1.22, 23.5], [-1.04, 24.4], [-0.86, 25.2], [-0.86, 26.4], [-0.68, 27.4], [-0.52, 28.7], [-0.36, 29.5], [-0.2, 29.6], [-0.2, 32], [0.2, 32], [0.2, 29.6], [0.36, 29.5], [0.52, 28.7], [0.68, 27.4], [0.86, 26.4], [0.86, 25.2], [1.04, 24.4], [1.22, 23.5], [1.4, 22.5], [1.6, 21.6], [1.6, 21]], { f: 'brass' });
  const A = D.arm, g = D.globe, dt = polar(15, pose(0).cage.date * 180 / Math.PI); p.line([[0, A.date], [h(dt), A.date]], { s: 'steel', t: 0.2 });
  const order = Object.keys(PLANETS).sort((a, b) => (front ? at[a][1] - at[b][1] : at[b][0] - at[a][0])), sun = () => p.circle(0, g, D.sun, { f: 'sun' }).shape([[-1.5, 31.2], [1.5, 31.2], [1.1, 32.3], [-1.1, 32.3]], { f: 'brass' }); let lit = false;
  for (const k of order) {
    const P = PLANETS[k], x = h(at[k]); if (!lit && (front ? at[k][1] > 0 : at[k][0] < 0)) { sun(); lit = true; }
    p.line([[0, A[k]], [x, A[k]]], { s: 'brass', t: A.t }); p.line([[x, A[k]], [x, g]], { s: 'brass', t: 0.3 });
    if (k === 'earth') {
      const dir = h([Math.cos(pose(0).cage.earth), -Math.sin(pose(0).cage.earth)]), row = (r0, r1, y, t) => p.rect(dir * r0, y - t / 2, dir * r1, y + t / 2, { f: 'brass', w: 0.8 }), wide = (r, y) => p.rect(-r, y - 0.15, r, y + 0.15, { f: 'brass', w: 0.8 });
      if (Math.abs(dir) > 0.5) { row(-1.2, 14.8, A.low, 0.25); row(-2, 16.1, A.A, 0.3); row(-4.8, 6.7, A.B, 0.3); row(3.1, 15, A.C, 0.3); } else { wide(0.7, A.low); wide(2.1, A.A); wide(4.8, A.B); wide(2.6, A.C); }
      const mx = h(moonAt(0)); p.line([[x, A.moon], [mx, A.moon]], { s: 'brass', t: 0.3 }).line([[mx, A.moon], [mx, g]], { s: 'brass', t: 0.2 }).circle(mx, g, MOON.r, { f: 'ivory' });
      const n = h([Math.cos(LEAN), -Math.sin(LEAN)]) * Math.sin(23.44 * Math.PI / 180) * 1.75, u = Math.cos(23.44 * Math.PI / 180) * 1.75; p.line([[x - n, g - u], [x + n, g + u]], { s: 'steel', t: 0.12 });
    }
    if (k === 'saturn') { const t = D.ring.tilt * Math.PI / 180, o = D.ring.out; if (front) p.ellipse(x, g, o, o * Math.sin(t), { f: 'ivory' }); else p.line([[x + o * Math.cos(t), g - o * Math.sin(t)], [x - o * Math.cos(t), g + o * Math.sin(t)]], { s: 'ivory', t: 0.12 }); }
    p.circle(x, g, P.r, { f: { mercury: 'ivory', venus: 'ivory', earth: 'sea', mars: 'rust', jupiter: 'cream', saturn: 'cream' }[k] });
    if (k === 'jupiter') { for (const q of joveMoons(0)) p.circle(h(q), g, 0.16, { f: 'ivory' }); for (const y of [-0.9, 0.7]) p.line([[x - Math.sqrt(P.r ** 2 - y * y) + 0.1, g + y], [x + Math.sqrt(P.r ** 2 - y * y) - 0.1, g + y]], { s: 'rust', w: 5 }); }
  }
  if (!lit) sun();
  if (front) p.dim([-D.base.out[2][0], 0], [D.base.out[2][0], 0], '底座 41.4 cm', -3).dim([33.5, 0], [33.5, 36.5], '36.5 cm', -2.5).note([h(at.earth), 34.4], [-9, 30], '地球').note([0, A.B], [-13, 26.5], '地軸與月亮的輪系').note([D.crank.x + 3, c.y - c.r], [29, 11], '搖柄：12 圈一年');
}

function top(p) {
  const v = ([x, z]) => [x, -z], c = D.crank, d = D.dial;
  p.circle(0, 0, D.base.out[2][0], { f: 'wood' }).circle(0, 0, D.floor.r, { f: 'brass' }).rect(19, -0.35, c.x, 0.35, { f: 'steel' }).rect(c.x - 0.3, -0.8, c.x + 0.3, 0.8, { f: 'brass' }, 0.3).rect(c.x + 0.3, -0.65, c.x + 0.5 + c.grip, 0.65, { f: 'ebony' }, 0.5);
  for (const w of W) p.circle(...v(w.at), w.teeth * w.m / 2 + w.m, { f: 'brass', w: 0.8 });
  p.circle(0, 0, (d.r + d.in) / 2, { s: 'dial', t: d.r - d.in }).circle(0, 0, d.r, {}).circle(0, 0, 14.2, {}).circle(0, 0, d.in, {});
  for (let i = 0; i < 6; i++) p.line([v(polar(1, d.a0 + 60 * i)), v(polar(d.in + 0.4, d.a0 + 60 * i))], { s: 'dial', t: d.spoke });
  for (let i = 0; i < 12; i++) { const a = i * 30; p.line([v(polar(d.in, a)), v(polar(d.r, a))], { w: 0.8 }); }
  p.circle(0, 0, d.hub, { f: 'dial' });
  for (const k of ['saturn', 'jupiter', 'mars', 'earth', 'venus', 'mercury']) p.line([[0, 0], v(at[k])], { s: 'brass', t: 0.9 });
  p.circle(0, 0, D.sun, { f: 'sun' });
  for (const k of Object.keys(PLANETS)) { if (k === 'saturn') p.ellipse(...v(at[k]), D.ring.out, D.ring.out * Math.cos(D.ring.tilt * Math.PI / 180), { f: 'ivory' }); p.circle(...v(at[k]), PLANETS[k].r, { f: { mercury: 'ivory', venus: 'ivory', earth: 'sea', mars: 'rust', jupiter: 'cream', saturn: 'cream' }[k] }); }
  for (const q of joveMoons(0)) p.circle(...v(q), 0.16, { f: 'ivory' });
  const [mx, mz] = moonAt(0); p.line([v(at.earth), [mx, -mz]], { s: 'brass', t: 0.4 }).circle(mx, -mz, MOON.r, { f: 'ivory' });
  p.note([at.saturn[0], -at.saturn[1]], [22, 21], '土星 29.4 年').note([at.jupiter[0], -at.jupiter[1]], [-14, 21], '木星 11.9 年').note([at.mars[0], -at.mars[1]], [-19, -15], '火星 1.88 年').note([at.earth[0], -at.earth[1]], [8, -17.5], '地球＋月亮');
}
