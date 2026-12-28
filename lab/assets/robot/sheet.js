// 發條鐵皮機器人 — three views plus the clockwork seen from behind. D is the only place for sizes; model.js, tin.js and clockwork.js read it.
import { defineSheet } from '../../kit/sheet.js';
import { table, range } from '../../kit/geo.js';

export const D = {
  // pressed forms: [y, half width, half depth, squareness], bottom to top
  body: [[46, 39, 26.6, 2.7], [48.4, 37.6, 25.8, 2.7], [53, 36.8, 25.4, 2.7], [62, 37.4, 26.5, 2.7], [75, 39.6, 28.3, 2.8], [88, 41.5, 29.6, 2.8], [98, 41.8, 29.9, 2.8], [105, 40.3, 28.7, 2.7], [110.5, 37, 25.4, 2.6], [114.4, 29.6, 20.2, 2.4], [116.8, 20, 14.2, 2.2], [118, 10, 9, 2]],
  head: [[120.4, 23, 18.6, 2.6], [121.6, 26.8, 21.8, 2.8], [124.6, 28.8, 23.4, 3], [132, 30.2, 24.6, 3.1], [142, 30.8, 25, 3.1], [150, 30.2, 24.4, 3], [156, 27.8, 22.2, 2.8], [160.6, 22.4, 17.4, 2.5], [163.6, 13.8, 10.6, 2.2], [164.6, 5, 4.4, 2]],
  boot: [[3.2, -20.8, 35.2, 15.6], [5, -21.6, 36, 16.3], [8.5, -21.8, 36, 16.5], [11.6, -21, 34, 16], [14.4, -19.4, 29.6, 14.9], [17, -17.3, 22.4, 13.3], [19.4, -14.8, 15.6, 11.8], [21.4, -13.2, 13.2, 10.9], [23, -11.6, 11.6, 9.9], [25.2, -11.4, 11.4, 9.4]], // [y, heel z, toe z, half width] about the ankle
  leg: [[12, 13.4], [13.6, 12.8], [15.4, 11.3], [17, 10.7], [18.5, 12.7], [20, 10.7], [21.5, 12.7], [23, 10.7], [24.5, 12.7], [26, 10.7], [27.5, 12.7], [29, 10.9], [31, 11.8], [34, 12.4], [36.4, 12.2], [38.2, 11.2]], // [distance above the ankle, radius]: bell, ridged knee, thigh
  foot: { x: 21, ankle: 13 }, roll: 2.7, pace: 0.96,                          // degrees of lean on to the standing foot; governed speed in crank turns a second
  hip: { y: 62, gap: 11 }, crank: 4.4, slotY: 84,                              // two crankshafts 11 apart, throw 4.4, fixed pins for the slotted links
  gears: { main: 40, mMain: 0.9, crownPinion: 16, crown: 32, crankPinion: 16, mCrown: 0.55, thirdPinion: 10, front: 40, discPinion: 20, mFront: 0.75, couple: 15, mCouple: 0.6, ratchet: 12, star: 12 },
  arbor: 87.2, third: [20.25, 97], idler: 7.124,
  spring: { r0: 2.7, R: 16.3, r1: 11.4, pitch: 1.15, joints: 64, bridge: 44, t: 0.5, w: 7, max: 3, z: -21.6 },
  disc: { r: 12.5, z: 18 }, plates: { back: -16.1, front: 12 },
  armShaft: { y: 106, z: 2, lever: 7.5 }, eccentric: { e: 2.6, rod: 44, x: 12 }, headCam: { e: 2.4, arm: 8 },
  arm: { x: 42.4, path: [[11.5, 3, 0], [11.5, -10, 0], [11.5, -21, 0.4], [11.5, -29, 3.6], [11.5, -37.5, 11], [11.5, -45, 18.5]], hand: [11.5, -52, 25.6], claw: 9.2 },
  door: { s: 23, y0: 66, y1: 109, hole: [-21, 21, 68, 107], window: 15.5 },
  lever: { x: -15, y: 74, z: 15.6, foot: 61, reach: 29.6 }, flint: [-16, 101],
  eye: { x: 12.4, y: 143.4, r: 8 }, mouth: { y: 129.6, w: 26, h: 8 }, ear: { y: 142, r: 10.4 },
  antenna: { y0: 164.4, coil: 2.7, y1: 180.6, ball: 3.6 },
  key: { z0: -30, z1: -42, lobe: 10.4, at: 11.6, hole: 5.4, zc: -50.5 }, tabs: [53, 65, 77, 89],
};
const RAD = Math.PI / 180, STRIDE = 14.2, SWING = 20.3; // rest pose: left foot and right arm forward, both soles on the floor
const lift = 183.7 + D.antenna.ball;
/** The stations joined by the same smooth line the model uses. */
const fine = (rows, n = 60) => { const L = [0]; for (let i = 1; i < rows.length; i++) L.push(L[i - 1] + Math.hypot(rows[i][0] - rows[i - 1][0], rows[i][1] - rows[i - 1][1])); const f = table(rows.map((r, i) => [L[i], ...r])); return range(n + 1, (i) => f(L[L.length - 1] * i / n)); };
const side = (raw, k, rows = fine(raw)) => [...rows.map((r) => [r[k], r[0]]), ...rows.slice().reverse().map((r) => [-r[k], r[0]])];
const egg = (a, b, e, n = 72) => Array.from({ length: n }, (_, i) => { const t = i / n * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t); return [a * Math.sign(c) * Math.abs(c) ** (2 / e), b * Math.sign(s) * Math.abs(s) ** (2 / e)]; });
const swing = ([x, y, z], deg) => { const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD); return [x + D.arm.x, D.armShaft.y + y * c - z * s, D.armShaft.z + y * s + z * c]; }; // turn about the shoulder shaft
const legPts = (tilt) => { const L = D.leg.map(([u, r]) => [r, u]), c = Math.cos(tilt * RAD), s = Math.sin(tilt * RAD); return [...L, ...L.slice().reverse().map(([r, u]) => [-r, u])].map(([a, u]) => [a * c + u * s, D.foot.ankle - a * s + u * c]); };
const BOOT = fine(D.boot, 40), bootSide = (o) => [...BOOT.map(([y, , t]) => [t + o, y]), ...BOOT.slice().reverse().map(([y, h]) => [h + o, y])];

/** Gear drawn as a toothed ring (drawing only). */
function cog(g, x, y, z, m, f, o = {}) { const R = z * m / 2, p = []; for (let i = 0; i < z; i++) for (const [q, r] of [[-0.3, R - m * 1.1], [-0.16, R + m * 0.9], [0.16, R + m * 0.9], [0.3, R - m * 1.1]]) { const a = (i + q) / z * Math.PI * 2; p.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } g.shape(p, { f, w: 0.8, sil: false, ...o }); g.circle(x, y, 1.2, { f: 'dark', sil: false }); }

export default defineSheet({
  id: 'robot', title: '發條鐵皮機器人', sub: '1950 年代風格的上發條鐵皮玩具，原創造型　·　全高 187 mm（頭頂 165 mm）　·　後視圖切開看機芯', unit: 'mm', grid: 20, layout: 'tall',
  bounds: { x: [-63, 63], y: [0, lift], z: [-61.5, 52] },
  palette: [
    { key: 'teal', name: '身體 湖水綠琺瑯', hex: '#2f9c95' }, { key: 'red', name: '靴子、耳朵、肩膀 朱紅', hex: '#d3402c' }, { key: 'cream', name: '印刷底色 象牙白', hex: '#f2e4c4' }, { key: 'gold', name: '印刷線條 芥末黃', hex: '#e8b23c' },
    { key: 'tin', name: '馬口鐵 捲邊、夾手、鑰匙', hex: '#c4cacd' }, { key: 'brass', name: '機芯 黃銅齒輪', hex: '#d3a24a' }, { key: 'blue', name: '發條 藍鋼', hex: '#34506e' }, { key: 'dark', name: '油墨、開口', hex: '#22303a' },
  ],
  notes: ['認得出來的三點：大圓眼與微笑格柵、胸口看得到火花盤的圓窗、背後的大鑰匙', '鑰匙 1 圈 → 曲柄 5 圈 → 10 步，每步 28.4 mm', '40／16 齒 × 面齒輪 32／16 齒 = 5；火花盤 40／10 × 40／20 = 8 倍', '每腳兩根開槽連桿，相隔 11 mm 平行，所以鞋底永遠是平的', '偏心輪經連桿帶手臂，發條軸上的慢偏心輪帶頭', '前後兩片外殼用舌片穿槽折合，邊緣全部捲起'],
  views: {
    front(g) {
      for (const s of [1, -1]) { // legs and boots: the left foot (on the right of the drawing) is forward
        const x = s * D.foot.x; g.shape(legPts(0).map(([a, y]) => [a + x, y]), { f: 'teal' }); for (const [u, r] of D.leg.filter(([u, r]) => r === 12.7 && u < 29)) g.rect(x - r, D.foot.ankle + u - 1, x + r, D.foot.ankle + u + 1, { f: 'tin', w: 0.8, sil: false }, 0.9);
        g.rect(x - 16.8, 0, x + 16.8, 3, { f: 'tin' }, 1); g.shape([...BOOT.map(([y, , , w]) => [x + w, y]), ...BOOT.slice().reverse().map(([y, , , w]) => [x - w, y])], { f: 'red' }); g.curve([[x - 16, 7], [x - 13, 13.4], [x, 16.2], [x + 13, 13.4], [x + 16, 7]], { s: 'tin', w: 2.4 });
      }
      const B = D.body; g.shape(side(B, 1), { f: 'teal', w: 1.8 }); g.rect(-40, 45.2, 40, 47, { f: 'tin' }, 0.9);
      g.rect(-36.6, 51.4, 36.6, 63.6, { f: 'cream', w: 0.8, sil: false }); for (let i = 0; i < 9; i++) g.shape([[4 + i * 3.4, 54], [6 + i * 3.4, 54], [8 + i * 3.4, 61], [6 + i * 3.4, 61]], { f: 'red', s: 'none', sil: false });
      g.rect(-22, 59.8, -8, 62.2, { f: 'dark', sil: false }, 1); g.circle(D.lever.x - 3, 61, 2.6, { f: 'red' });
      g.rect(-D.door.s + 0.4, D.door.y0, D.door.s - 0.4, D.door.y1, { f: 'cream', w: 1.6, sil: false }, 5); g.rect(-D.door.s + 2.6, D.door.y0 + 2.2, D.door.s - 2.6, D.door.y1 - 2.2, { s: 'red', w: 1.6 }, 3.6);
      g.circle(0, D.arbor, 18, { f: 'tin', w: 1.4, sil: false }); g.circle(0, D.arbor, D.door.window, { f: 'dark', sil: false }); cog(g, 9.5, 93, 26, 0.75, 'brass'); g.circle(0, D.arbor, D.disc.r - 0.6, { f: 'gold', sil: false }); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = (r, t) => [r * Math.cos(a + t), D.arbor + r * Math.sin(a + t)]; g.shape([q(2.5, 0), q(11.5, 0.12), q(11.5, 0.46), q(2.5, 0.3)], { f: 'red', s: 'none', sil: false }); } g.circle(0, D.arbor, 2.2, { f: 'tin', sil: false });
      for (const y of [72, 103]) g.rect(D.door.s - 0.6, y - 3, D.door.s + 2, y + 3, { f: 'tin', w: 0.9, sil: false }, 0.8);
      g.mirror(() => { g.circle(32, 96, 5.6, { f: 'cream', sil: false }); g.line([[32, 96], [34.6, 99.4]], { s: 'red', w: 1.8 }); g.circle(31, 80, 4.6, { f: 'gold', sil: false }); });
      // arms: the right one (left of the drawing) swings forward
      for (const s of [1, -1]) { const a = s * SWING, p = D.arm.path.map((q) => swing(q, a)).map(([x, y]) => [x * s, y]); const h = swing(D.arm.hand, a), cl = swing([11.5, -45 - 13.5, 18.5 + 13.2], a); g.line([p[5], h.map((v, i) => (i ? v : v * s)).slice(0, 2)], { s: 'tin', t: 5 }); g.ellipse(h[0] * s, (h[1] * 2 + cl[1]) / 3 + 1, D.arm.claw, D.arm.claw * 0.78, { f: 'tin' }); g.ellipse(h[0] * s, (h[1] * 2 + cl[1]) / 3 - 0.5, 5.2, 4.4, { f: 'dark', sil: false }); g.curve(p.slice(1), { s: 'dark', t: 15.6 }); g.curve(p.slice(1), { s: 'teal', t: 14.4 }); g.ellipse(p[5][0], p[5][1], 8.8, 6.6, { f: 'red' }); for (const k of [-1.5, 0, 1.5]) g.rect(p[3][0] - 8.2, p[3][1] + k * 2.2 - 0.9, p[3][0] + 8.2, p[3][1] + k * 2.2 + 0.9, { f: 'tin', w: 0.8, sil: false }, 0.8); g.blob([[s * 40, 97], [s * 40, 115], [s * 50, 116.4], [s * 58.4, 111], [s * 60, 104], [s * 58.6, 97], [s * 50, 95.6]], { f: 'red' }); }
      g.rect(-9, 117, 9, 121.4, { f: 'tin' }, 0.8); const H = D.head; g.mirror((q, s) => { g.rect(29, D.ear.y - D.ear.r, 33.4, D.ear.y + D.ear.r, { f: 'red' }, 1.6); g.rect(33.4, D.ear.y - 7, 36.6, D.ear.y + 7, { f: 'tin' }, 1.4); g.rect(36.6, D.ear.y - 3.4, 39.6, D.ear.y + 3.4, { f: 'red' }, 1.4); });
      g.shape(side(H, 1), { f: 'teal', w: 1.8 }); g.rect(-25, 122.6, 25, 158, { f: 'cream', w: 1.2, sil: false }, 9);
      g.mirror(() => { const E = D.eye; g.circle(E.x, E.y, E.r + 1.6, { f: 'tin', sil: false }); g.circle(E.x, E.y, E.r - 0.6, { f: '#fffaf0', sil: false }); g.circle(E.x - 0.8, E.y - 0.2, 5.2, { f: 'teal', w: 0.6, sil: false }); g.circle(E.x - 0.8, E.y - 0.2, 3.5, { f: 'dark', sil: false }); g.curve([[5.6, 154.8], [12, 157], [20, 154.6]], { s: 'red', w: 4 }); g.circle(20.4, 131.4, 3.2, { f: '#f0a48c', s: 'none', sil: false }); });
      const M = D.mouth; g.blob([[-M.w / 2, M.y + 3.4], [0, M.y + 1.4], [M.w / 2, M.y + 3.4], [M.w / 2 - 3, M.y - 2.6], [0, M.y - 5.4], [-M.w / 2 + 3, M.y - 2.6]], { f: 'tin', sil: false }); for (let i = -4; i <= 4; i++) g.line([[i * 2.4, M.y + 1 + 0.05 * i * i], [i * 2.4, M.y - 3.8 + 0.08 * i * i]], { s: 'dark', w: 2.6 });
      const N = D.antenna; g.rect(-5, N.y0 - 0.6, 5, N.y0 + 2.6, { f: 'red' }, 1); for (let i = 0; i < 7; i++) g.line([[-N.coil, N.y0 + 2.8 + i * 1.9], [N.coil, N.y0 + 3.8 + i * 1.9]], { s: 'tin', t: 0.9 }); g.circle(0, N.y1 + 3, N.ball, { f: 'red' });
      g.dim([-62, 0], [-62, 165], '165', 14).dim([-37.5, 0], [37.5, 0], '兩腳外寬 75', -12).note([14, 148], [38, 176], '眼睛是印的，外圈是衝壓框').note([D.lever.x - 3, 61], [-43, 34], '開關').note([16, 78], [70, 66], '圓窗後面：火花盤');
    },
    side(g) {
      const z0 = D.armShaft.z, far = { o: 0.92 };
      const armS = (a) => { const p = D.arm.path.map((q) => swing(q, a)).map(([, y, z]) => [z, y]), h = swing(D.arm.hand, a); g.circle(h[2], h[1], D.arm.claw, { f: 'tin' }); g.circle(h[2] + 1, h[1] - 1, 5.2, { f: 'dark', sil: false }); g.curve(p, { s: 'dark', t: 15.6 }); g.curve(p, { s: 'teal', t: 14.4 }); g.circle(p[5][0], p[5][1], 8, { f: 'red', ...far }); for (const k of [2, 3, 4]) { const [u, v] = [p[k], p[Math.min(5, k + 1)]], q = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2], l = Math.hypot(v[0] - u[0], v[1] - u[1]), n = [-(v[1] - u[1]) / l * 8.2, (v[0] - u[0]) / l * 8.2]; if (k < 4) g.line([[u[0] - n[0], u[1] - n[1]], [u[0] + n[0], u[1] + n[1]]], { s: 'tin', w: 5 }); g.line([[q[0] - n[0], q[1] - n[1]], [q[0] + n[0], q[1] + n[1]]], { s: 'tin', w: k < 4 ? 5 : 0.1 }); } g.circle(z0, D.armShaft.y, 10.4, { f: 'red' }); g.circle(z0, D.armShaft.y, 3, { f: 'tin', sil: false }); };
      const legS = (k) => { const o = k * STRIDE; g.shape(legPts(-k * 11.3).map(([a, y]) => [a - k * 0 + o * 0 + (k * STRIDE), y]).map(([z, y]) => [z, y]), { f: 'teal' }); g.shape([[o - 22.4, 0], [o + 36.6, 0], [o + 36.6, 3], [o - 22.4, 3]], { f: 'tin' }); g.shape(bootSide(o), { f: 'red' }); g.curve([[o + 17, 4], [o + 18.6, 12], [o + 21, 17.2]], { s: 'tin', w: 2.4 }); g.circle(o, D.foot.ankle, 1.8, { f: 'tin', sil: false }); };
      // far side first
      armS(SWING); legS(1);
      const K = D.key; g.rect(K.zc + 6, D.arbor - 2.6, K.z0 + 1, D.arbor + 2.6, { f: 'tin' }); for (const s of [1, -1]) { g.circle(K.zc, D.arbor + s * K.at, K.lobe, { f: 'tin' }); } g.rect(K.zc - 4, D.arbor - 6, K.zc + 7, D.arbor + 6, { f: 'tin', s: 'none' }); for (const s of [1, -1]) g.circle(K.zc, D.arbor + s * K.at, K.hole, { f: '#f4f3ee', sil: false });
      legS(-1);
      g.shape(side(D.body, 2), { f: 'teal', w: 1.8 }); g.rect(-27.2, 45.2, 27.2, 47, { f: 'tin' }, 0.9); g.rect(-25.2, 51.4, 25.2, 63.6, { f: 'cream', w: 0.8, sil: false }); g.line([[0, 47], [0, 118]], { s: 'dark', w: 1.6 }); for (const y of D.tabs) g.rect(-4.6, y - 2.6, 0, y + 2.6, { f: 'tin', w: 0.9, sil: false }, 0.8);
      g.rect(27, D.door.y0, 30.6, D.door.y1, { f: 'cream' }, 1.6); g.rect(29.4, D.arbor - 18, 32.4, D.arbor + 18, { f: 'tin' }, 1); g.circle(D.lever.reach - 0.4, 61, 2.6, { f: 'red' });
      // the walking linkage, dashed: crank circles, slotted links, fixed pins
      for (const s of [-1, 1]) { const z = s * D.hip.gap / 2; g.circle(z, D.hip.y, D.crank, { s: 'dark', w: 1, dash: '3 2' }); g.circle(z, D.slotY, 1, { f: 'dark', sil: false }); g.line([[z + 1.7, D.slotY + 8], [z - 4.4, D.hip.y], [z - 14.2, D.foot.ankle]], { s: 'dark', w: 1.2, dash: '5 3' }); }
      armS(-SWING);
      g.rect(-9, 117, 9, 121.4, { f: 'tin' }, 0.8); g.shape(side(D.head, 2), { f: 'teal', w: 1.8 }); g.line([[0, 121], [0, 164]], { s: 'dark', w: 1.4 }); g.rect(24, D.eye.y - 9.6, 27, D.eye.y + 9.6, { f: 'tin' }, 1); g.rect(23.6, 126, 26, 134.6, { f: 'tin' }, 0.8);
      g.circle(0, D.ear.y, D.ear.r, { f: 'red' }); g.circle(0, D.ear.y, 7, { f: 'tin', sil: false }); g.circle(0, D.ear.y, 3.4, { f: 'red', sil: false });
      const N = D.antenna; g.rect(-5, N.y0 - 0.6, 5, N.y0 + 2.6, { f: 'red' }, 1); for (let i = 0; i < 7; i++) g.line([[-N.coil, N.y0 + 2.8 + i * 1.9], [N.coil, N.y0 + 3.8 + i * 1.9]], { s: 'tin', t: 0.9 }); g.circle(0, N.y1 + 3, N.ball, { f: 'red' });
      g.dim([-STRIDE, 0], [STRIDE, 0], '一步 28.4', -13).dim([-61, 109], [-61, 65.4], '鑰匙 44', -10).note([-14, 38], [-62, 34], '波紋膝蓋').note([-2, 82], [-70, 128], '舌片穿槽折平').note([5.5, 84], [64, 92], '固定銷：連桿在這裡滑動');
    },
    top(g) { // v = -z
      for (const s of [1, -1]) { const o = s * STRIDE; g.blob(egg(16.8, 29.6, 2.7, 40).map(([x, z]) => [x * (1 + 0.05 * z / 29) + s * D.foot.x, -(z + 7.1 + o)]), { f: 'tin' }); g.blob(egg(16.3, 28.8, 2.7, 40).map(([x, z]) => [x * (1 + 0.05 * z / 29) + s * D.foot.x, -(z + 7.1 + o)]), { f: 'red', w: 1 }); g.curve([[s * 21 - 15.6, -(o + 16)], [s * 21, -(o + 19.4)], [s * 21 + 15.6, -(o + 16)]], { s: 'tin', w: 2.4 }); }
      const K = D.key; g.rect(-1.4, -K.zc + K.lobe, 1.4, -K.zc - K.lobe, { f: 'tin' }, 1); g.rect(-2.6, 30, 2.6, 44, { f: 'tin' });
      for (const s of [1, -1]) { const a = s * SWING, p = D.arm.path.map((q) => swing(q, a)).map(([x, , z]) => [x * s, -z]), h = swing(D.arm.hand, a), c2 = swing([11.5, -57.5, 31], a); g.ellipse(h[0] * s, -(h[2] + c2[2]) / 2, D.arm.claw, 7.6, { f: 'tin' }); g.curve(p, { s: 'dark', t: 15.6 }); g.curve(p, { s: 'teal', t: 14.4 }); g.circle(p[5][0], p[5][1], 8.2, { f: 'red' }); g.rect(s * 40, -D.armShaft.z - 10.2, s * 60, -D.armShaft.z + 10.2, { f: 'red' }, 7); }
      g.shape(egg(41.8, 29.9, 2.8), { f: 'teal', w: 1.8 }); g.shape(egg(36.5, 25, 2.6), { s: 'dark', w: 0.8 }); g.rect(-23, -31.6, 23, -27.6, { f: 'cream' }, 1.4); g.circle(D.lever.x - 3, -D.lever.reach + 0.4, 2.6, { f: 'red' });
      g.mirror(() => { g.rect(29, -D.ear.r, 33.4, D.ear.r, { f: 'red' }, 1.4); g.rect(33.4, -7, 36.6, 7, { f: 'tin' }, 1); g.rect(36.6, -3.4, 39.6, 3.4, { f: 'red' }, 1); g.rect(D.eye.x - 9.6, -27, D.eye.x + 9.6, -23, { f: 'tin' }, 1); });
      g.shape(egg(30.8, 25, 3.1), { f: 'teal', w: 1.8 }); for (const k of [0.8, 0.5]) g.shape(egg(30.8 * k, 25 * k, 2.8), { s: 'dark', w: 0.6 }); g.line([[-30, 0], [30, 0]], { s: 'dark', w: 1 }); g.circle(0, 0, 5, { f: 'red' }); g.circle(0, 0, D.antenna.ball, { f: 'red', w: 1.6 });
      g.dim([-42, 30], [42, 30], '84', 40).note([0, -42], [66, -52], '左腳在前').note([0, 50], [40, 58], '鑰匙直立');
    },
    back(g) { // h = -x; the shell is drawn cut away
      const f = (x) => -x, B = D.body, A = D.arbor, G = D.gears, H = D.hip.y;
      g.mirror((q, s) => { g.shape(legPts(0).map(([a, y]) => [a + D.foot.x, y]), { f: 'teal', o: 0.5 }); g.shape([...BOOT.map(([y, , , w]) => [21 + w, y]), ...BOOT.slice().reverse().map(([y, , , w]) => [21 - w, y])], { f: 'red', o: 0.6 }); g.rect(21 - 16.8, 0, 21 + 16.8, 3, { f: 'tin' }, 1); g.rect(29, D.ear.y - D.ear.r, 33.4, D.ear.y + D.ear.r, { f: 'red', o: 0.6 }, 1.6); });
      g.shape(side(B, 1), { f: '#cfe3df', s: 'teal', w: 3.4 }); g.shape(side(D.head, 1), { f: 'teal', o: 0.55 }); g.rect(-9, 117, 9, 121.4, { f: 'tin' }, 0.8); g.line([[0, 164], [0, 184]], { s: 'tin', w: 4 }); g.circle(0, 183.6, 3.6, { f: 'red' });
      g.shape([[-31, 110], [31, 110], [33, 62], [8, 60], [7, 54], [-7, 54], [-8, 60], [-33, 62]], { f: 'tin', o: 0.55 });
      g.mirror(() => { g.rect(19, 13, 23, 92, { f: 'dark', o: 0.65 }, 1.6); g.circle(21, 84, 1.2, { f: 'tin' }); g.rect(16, H - 5.2, 17.4, H + 5.2, { f: 'brass' }); g.rect(10.8, 65, 13, 106, { f: 'gold', w: 0.8 }, 1); g.circle(12, H, 6, { f: 'gold', w: 1 }); }); g.line([[-24, H], [24, H]], { s: 'dark', w: 3 }); g.line([[-41, 106], [41, 106]], { s: 'dark', w: 3 });
      cog(g, f(D.third[0]), D.third[1], G.front, G.mFront, '#e7c680'); cog(g, 0, A, G.main, G.mMain, 'brass'); cog(g, 0, H, G.crown, G.mCrown, 'brass'); cog(g, 0, H, G.crownPinion, G.mMain, 'tin'); cog(g, f(D.third[0]), D.third[1], G.thirdPinion, G.mMain, 'tin'); g.rect(-8.8 - 1.4, H - 4.6, -8.8 + 1.4, H + 4.6, { f: 'tin', w: 1 });
      g.circle(0, A, 17.2, { f: '#e9ecec', w: 1.6 }); const sp = []; for (let i = 0; i <= 260; i++) { const t = i / 260, a = t * 4.6 * Math.PI * 2, r = t < 0.12 ? 2.7 + t / 0.12 * 8.6 : 11.3 + (t - 0.12) / 0.88 * 4.9; sp.push([r * Math.cos(a), A + r * Math.sin(a)]); } g.line(sp, { s: 'blue', w: 2 }); g.circle(0, A, 2.7, { f: 'tin' });
      g.note([0, A + 12], [40, 128], '發條：外端固定在鼓上').note([-8.8, H], [-46, 40], '面齒輪帶動曲柄軸').note([12, 100], [48, 100], '手臂連桿').note([f(D.third[0]), D.third[1]], [-48, 126], '三輪軸 → 火花盤').note([21, 70], [48, 56], '開槽連桿');
    },
  },
});
