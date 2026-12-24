// 電競滑鼠 — three-view sheet. Drawn before the model; skin.js and model.js read every number from D.
// D.* of the mouse itself is in the mouse's own frame: x = its left (thumb side), y = up from the mat, z = its nose.
import { defineSheet } from '../../kit/sheet.js';

export const D = {
  mat: { w: 250, d: 200, t: 3, r: 10 },
  at: [0, 3, -20],                                             // where the mouse stands on the mat
  // plan of the shell at its widest line, [x, z], nose first, then down the thumb side, round the tail, up the ring-finger side
  plan: [[0, 62.5], [15, 61.6], [25, 57], [28.2, 47], [27.6, 32], [26.4, 14], [27, -2], [29.4, -20], [29.6, -36], [24.5, -50], [13.5, -59.8], [0, -62.5], [-13, -59.6], [-24.2, -50], [-30.4, -35], [-31.6, -18], [-30.4, 0], [-29.4, 16], [-29.2, 32], [-28.4, 47], [-25, 57], [-15, 61.6]],
  // sections of the top surface: [z, crest height, crest x, height at x = +28, height at x = -28]
  top: [[-78, -22, 0, -28, -30], [-62, 15, 1, 9.5, 8], [-50, 30.4, 2.5, 24, 20.5], [-35, 39.4, 4, 31.6, 26.4], [-20, 42, 5, 34.4, 28.6], [-5, 39.6, 4.5, 33, 28], [15, 33.4, 3, 29, 25.2], [35, 26.4, 2, 23.6, 21], [50, 20.8, 1, 18.8, 17.2], [64, 15.6, 0, 14, 13.2], [80, 10, 0, 9, 8]],
  // lower edge of the pale canopy: the character line. [z, thumb side, ring-finger side]
  edge: [[-62, 10, 10], [-50, 14, 12.8], [-35, 20.4, 17.6], [-20, 24.4, 20.8], [-5, 25, 21.4], [15, 22.6, 19.6], [35, 17.8, 16.2], [50, 13.8, 13.2], [62, 11.2, 11.2]],
  rest: { out: 10.5, y: 2.5, h: 5.4, z: -6, reach: 40 },        // thumb rest: how far the side flares out, where
  waist: { in: 3.4, y: 14.5, h: 6 },                            // hollow above it
  base: { y0: 0.7, y1: 4.2, t: 1.8 },
  gap: 0.4, wall: 1.7,
  spine: [[-6, 6.4], [6, 6.6], [18, 7], [34, 7.6], [50, 6.6], [63, 5]], // half width of the strip between the buttons
  split: { z: -5, bow: 4 },                                     // shut line between buttons and palm cover
  wheel: { z: 34, y: 17.2, r: 12, w: 7.4, notches: 24, slot: [20.6, 47.4, 5.1] },
  dpi: { z: 7.5 }, mode: { z: 14.8 }, leds: { z: 0.2, n: 5, pitch: 2.1 },
  thumb: { z: [[4.4, 24], [-15.6, 4.4]], h: 7 },                // two thumb buttons under the character line
  strip: { h: 1.5, from: 30 },                                  // light strip between canopy and body, round the tail
  socket: { y: 7.4, w: 9.0, h: 3.2, depth: 7.4 },
  door: { z: [-47, -19], w: 44 }, slug: { af: 9.4, h: 3, grams: 3.6, n: 5 }, empty: 82, // five hexagonal tungsten slugs under a door
  sensor: { z: 3 },
  // things on the mat, in the sheet's own frame
  coil: { x: -84, z: 36, r: 25, wire: 1.9 }, plug: { x: 18, z: 71, turn: 64 }, tail: { x: -102, z: -38 },
  box: { x: 82, z: 44, w: 72, d: 25, h: 8.5, lid: 5 },
};

// ---- outlines read off the tables, for the pen only
const lin = (rows, x, c) => { let i = 0; while (i < rows.length - 2 && x > rows[i + 1][0]) i++; const [a, b] = [rows[i], rows[i + 1]], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))); return a[c] + (b[c] - a[c]) * t; };
const [MX, MY, MZ] = D.at, zs = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
const half = (z, k) => { const P = D.plan, S = k > 0 ? P.slice(0, 12) : [P[0], ...P.slice(11).reverse()]; let i = 0; while (i < S.length - 2 && z < S[i + 1][1]) i++; const [a, b] = [S[i], S[i + 1]], t = (a[1] - z) / (a[1] - b[1]); return a[0] + (b[0] - a[0]) * t; };
const flare = (z) => D.rest.out * Math.exp(-(((z - D.rest.z) / D.rest.reach) ** 4)) - 1.6; // how far the foot of the thumb side stands out in plan
const hex = (x, y, r) => Array.from({ length: 6 }, (_, i) => [x + r * Math.cos((i + 0.5) * Math.PI / 3), y + r * Math.sin((i + 0.5) * Math.PI / 3)]);
const slugs = Array.from({ length: D.slug.n }, (_, i) => D.box.x + (i - 2) * 13);
const coil = (r) => Array.from({ length: 40 }, (_, i) => [D.coil.x + r * Math.cos(i / 40 * Math.PI * 2), -D.coil.z + r * Math.sin(i / 40 * Math.PI * 2)]);

export default defineSheet({
  id: 'mouse', title: '六角・無線電競滑鼠', sub: '右手人體工學　·　125 × 68 × 42 mm　·　空載 82 g，配重 5 × 3.6 g　·　USB-C 充電', unit: 'mm', grid: 10, layout: 'tall',
  bounds: { x: [-125, 125], y: [0, 45], z: [-100, 100] },
  palette: [
    { key: 'shell', name: '上殼 銀灰金屬漆', hex: '#ccd0d5' }, { key: 'body', name: '側裙 炭黑橡膠', hex: '#2b2f35' }, { key: 'gloss', name: '中脊 亮黑', hex: '#15181c' },
    { key: 'amber', name: '光帶與點綴 橙', hex: '#ff7a2c' }, { key: 'metal', name: '滾輪、插頭 鋁', hex: '#a9b0b8' }, { key: 'tung', name: '配重 鎢合金', hex: '#6f747b' }, { key: 'mat', name: '桌墊', hex: '#2f3944' }, { key: 'pcb', name: '電路板', hex: '#1f5a4c' },
  ],
  notes: ['先做一張完整的主曲面，再用 0.4 mm 的縫切成八片', '銀色上殼的下緣是一條 S 形特徵線，光帶就藏在線下', '拇指側：腰線內收，下方外擴成拇指托', '按鍵鉸鏈在掌蓋下面，前端壓到真的微動開關', '底面艙門後有五個六角槽；配重盒每格底部印著拿走這顆之後的總重', '滾輪一圈 24 格；插頭直直滑進前端插座'],
  views: {
    front(g) {
      const M = D.mat, C = D.coil, B = D.box, dx = MX, y = MY;
      g.rect(-M.w / 2, 0, M.w / 2, M.t, { f: 'mat' }, 1.4); g.line([[-M.w / 2 + 3, 2.2], [M.w / 2 - 3, 2.2]], { s: 'amber', w: 1.2, dash: '5 3', sil: false });
      // mouse, seen on the nose: dark skirt with the thumb rest, canopy with its two shoulders, nose panel, spine and wheel
      const X = (p) => p.map(([h, v]) => [h + dx, v + y]);
      g.path([['M', dx - 31, y + 0.7], ['L', dx + 34.4, y + 0.7], ['Q', dx + 37, y + 1.4, dx + 36.4, y + 3.6], ['Q', dx + 32, y + 7.4, dx + 27, y + 12], ['L', dx + 28, y + 24], ['L', dx - 31, y + 20.6], ['Q', dx - 30, y + 12, dx - 32.8, y + 3], ['Q', dx - 33, y + 0.9, dx - 31, y + 0.7], ['Z']], { f: 'body' });
      g.blob(X([[-31.4, 20.4], [-30.6, 25], [-24, 31.4], [-12, 38], [3, 41.9], [16, 40.4], [25, 35.6], [29, 30], [29.2, 24.6], [27, 16], [25, 12.2], [0, 11.2], [-25, 12.2], [-28.6, 16]]), { f: 'shell' });
      g.curve(X([[-28.6, 17], [-22, 20.6], [-8, 25.2]]), { w: 1, sil: false }); g.curve(X([[28.4, 18.6], [21, 22.6], [8, 25.6]]), { w: 1, sil: false });
      g.shape(X([[-6.6, 25.4], [6.6, 25.8], [5, 11.4], [-5, 11.4]]), { f: 'gloss' });
      g.rect(dx - 3.7, y + 13, dx + 3.7, y + 29.2, { f: 'body' }, 1.6); for (let i = 0; i < 6; i++) g.line([[dx - 3.5, y + 15 + i * 2.5], [dx + 3.5, y + 15 + i * 2.5]], { s: '#7d8590', w: 1.2, sil: false });
      g.shape(X([[-24, 4.4], [24, 4.4], [23, 10.8], [-23, 10.8]]), { f: 'gloss' }); g.rect(dx - 4.5, y + 5.8, dx + 4.5, y + 9, { f: '#050607', s: 'metal', w: 2 }, 1.6); g.rect(dx - 3.3, y + 7, dx + 3.3, y + 7.8, { f: 'metal' }); g.circle(dx + 9.5, y + 7.4, 0.9, { f: 'amber' });
      for (const k of [-1, 1]) for (let i = 0; i < 4; i++) g.rect(dx + k * (13 + i * 2.6) - 0.6, y + 5.8, dx + k * (13 + i * 2.6) + 0.6, y + 9.4, { f: '#000' }, 0.5);
      // cable coil on the left of the picture, plug in front of the mouse, weight case on the right
      for (const k of [0, 1]) g.rect(C.x - 29 + k * 2, y + k * 3.3, C.x + 29 - k * 2, y + 3.8 + k * 3.3, { f: 'body' }, 1.9); g.rect(C.x - 24, y - 0.1, C.x - 13, y + 7.8, { f: 'amber' }, 1.5);
      for (let i = 0; i < 26; i++) g.line([[C.x - 29 + i * 2.3, y + 0.8], [C.x - 27.6 + i * 2.3, y + 3]], { s: '#79808a', w: 0.8, sil: false });
      g.rect(-2, y + 0.1, 21, y + 6.4, { f: 'body' }, 2); g.rect(17, y + 2, 26, y + 4.5, { f: 'metal' }, 1); g.line([[-50, y + 1.9], [-14, y + 1.9], [-2, y + 3.2]], { s: 'body', t: 3.8 });
      g.rect(B.x - B.w / 2, y, B.x + B.w / 2, y + B.h, { f: 'gloss' }, 1.8); g.rect(B.x - B.w / 2 + 1, y + B.h - 1.6, B.x + B.w / 2 - 1, y + B.h - 0.8, { f: 'amber', s: 'none' }); for (const x of slugs) g.rect(x - 4.7, y + B.h - 0.2, x + 4.7, y + B.h + 0.9, { f: 'tung' });
      g.dim([dx - 32.6, 0], [dx + 36.4, 0], '68（含拇指托）', -12).dim([-M.w / 2, 0], [M.w / 2, 0], '桌墊 250', -28).dim([dx + 46, y], [dx + 46, y + 42], '42', -4).note([dx + 34, y + 5], [dx + 62, y + 17], '拇指托').note([C.x, y + 6], [C.x + 12, y + 24], '編織線與束帶').note([dx, y + 7.4], [dx - 40, y + 36], 'USB-C 插座');
    },
    side(g) { // from the ring-finger side; the nose points right
      const M = D.mat, y = MY, Z = (p) => p.map(([z, v]) => [z + MZ, v + y]), top = zs(-62.4, 62.4, 40).map((z) => [z, lin(D.top, z, 1)]);
      g.rect(-M.d / 2, 0, M.d / 2, M.t, { f: 'mat' }, 1.4); g.line([[-M.d / 2 + 3, 2.2], [M.d / 2 - 3, 2.2]], { s: 'amber', w: 1.2, dash: '5 3', sil: false });
      const edge = zs(-61.5, 61.5, 24).map((z) => [z, lin(D.edge, z, 2)]);
      g.path([['M', ...Z([[-58, 0.7]])[0]], ['L', ...Z([[58, 0.7]])[0]], ['Q', ...Z([[62, 1]])[0], ...Z([[61, 11.4]])[0]], ['L', ...Z([[40, 17]])[0]], ['L', ...Z([[-10, 24]])[0]], ['L', ...Z([[-62, 11]])[0]], ['Q', ...Z([[-62.6, 0.9]])[0], ...Z([[-58, 0.7]])[0]], ['Z']], { f: 'body' });
      g.shape(Z([...edge, [62.6, 13], ...top.slice(1, -1).reverse(), [-62.2, 12.5]]), { f: 'shell', w: 1.8 });
      g.curve(Z([...edge.filter(([z]) => z < 31)].map(([z, v]) => [z, v - 0.8])), { s: 'amber', w: 3.4, sil: false }); g.curve(Z(edge), { w: 1.2, sil: false });
      g.curve(Z([[D.split.z - 1, lin(D.top, D.split.z, 1)], [D.split.z + 1.5, 31], [D.split.z + 0.5, 21.4]]), { w: 1.6, sil: false }); g.curve(Z([[58, 17], [30, 25.6], [2, 34.2]]), { w: 0.8, s: '#8d9196', sil: false });
      for (let r = 0; r < 5; r++) for (let i = 0; i < 27; i++) { const z = -24 + i * 2.6 + (r % 2) * 1.3, v = 6 + r * 2.25; if (v < lin(D.edge, z, 2) - 4) g.shape(hex(z + MZ, v + y, 1.15 * (0.55 + 0.45 * Math.sin(Math.PI * (i + 1) / 28))), { f: '#3d434b', s: 'none', sil: false }); }
      g.line(Z([[-60, 4.3], [61, 4.3]]), { w: 1, s: '#0c0e10', sil: false }); g.line(Z([[-28, 4.3], [-29, 17.6]]), { w: 1.2, s: '#0c0e10', sil: false }); g.line(Z([[50, 4.3], [51, 12.6]]), { w: 1.2, s: '#0c0e10', sil: false });
      const w = D.wheel; g.path([['M', ...Z([[w.z - 9.4, 28.2]])[0]], ['C', ...Z([[w.z - 5, 30]])[0], ...Z([[w.z + 4, 30.2]])[0], ...Z([[w.z + 9, 23.9]])[0]], ['Z']], { f: 'body' }); for (let i = 0; i < 6; i++) g.line(Z([[w.z - 6 + i * 2.4, 28.9 - i * 0.7], [w.z - 6.2 + i * 2.4, 27.2 - i * 0.7]]), { s: '#7d8590', w: 1, sil: false });
      for (const [a, b] of [[-54, -36], [34, 52]]) g.rect(a + MZ, y, b + MZ, y + 0.7, { f: '#e9e9e4' });
      // on the mat: coil, plug and its cable; the weight case is on the far side
      const C = D.coil; for (const k of [0, 1]) g.rect(C.z - 29 + k * 2, y + k * 3.3, C.z + 29 - k * 2, y + 3.8 + k * 3.3, { f: 'body' }, 1.9); for (let i = 0; i < 26; i++) g.line([[C.z - 29 + i * 2.3, y + 0.8], [C.z - 27.6 + i * 2.3, y + 3]], { s: '#79808a', w: 0.8, sil: false });
      g.rect(66, y + 0.1, 85, y + 6.4, { f: 'body' }, 2); g.curve([[60, y + 1.9], [80, y + 1.9], [95, y + 1.9]], { s: 'body', t: 3.8 });
      g.rect(-52, y, -18, y + 5.6, { f: 'body' }, 1.5); g.rect(-60, y + 1, -52, y + 4.6, { f: 'metal' }, 0.6);
      g.dim(Z([[-62.5, 0]])[0].map((v, i) => (i ? 0 : v)), Z([[62.5, 0]])[0].map((v, i) => (i ? 0 : v)), '125', -12).dim([MZ - 20, y], [MZ - 20, y + 42], '42', 50).note(Z([[-46, 15]])[0], [-96, 40], '光帶').note(Z([[D.split.z, 37]])[0], [30, 52], '按鍵與掌蓋的分模線');
      // below: the X-ray along the centre line, and the underside (neither counts towards the silhouette)
      const o = { sil: false }, U = (f, s) => ({ f, s: s ?? '#1d2733', w: 1, sil: false });
      if (g.mode === 'color') g.at(-22, -238, {}, (h) => {
        h.shape([...top, [62.5, 4], [58, 0.7], [-58, 0.7], [-62.4, 4]], { f: '#eceae3', w: 1.6, ...o }); h.curve(top.map(([z, v]) => [z * 0.965, v - 1.8]), { w: 0.8, ...o }); h.rect(-59, 0.7, 59, 2.5, U('body'));
        h.rect(-14, 5, 55, 6.2, U('pcb')); h.circle(w.z, w.y, w.r, U('body')); h.circle(w.z, w.y, 8, U('metal')); h.circle(w.z, w.y, 1.6, U('gloss')); h.rect(53, 5.8, 62, 9, U('metal')); h.rect(36.5, 6.2, 49.3, 12.7, U('gloss')); h.rect(40.2, 12.7, 42.2, 13.5, U('amber')); h.line([[41.2, 13.6], [41.2, 21.4]], { w: 3, ...o });
        h.rect(-3, 6.2, 9, 8.6, U('gloss')); h.shape([[-1, 5], [7, 5], [5.5, 1.4], [0.5, 1.4]], U('#bcd3dc')); h.rect(-47, 2.3, -19, 6.4, U('metal')); for (const z of [-38, -28]) h.rect(z - 4.4, 2.4, z + 4.4, 5.4, U('tung')); h.rect(-47, 0.7, -19, 2.1, U('amber')); h.rect(-50, 9, -21, 17, U('#c8ccd0')); h.line([[4, 31.8], [-13, 33.8]], { w: 3, ...o }); h.circle(-12, 31.5, 1.6, U('metal')); h.rect(-17, 8, -8, 29, U('#59616b'));
        h.note([-62, 24], [-66, 40], 'X 光透視').note([-12, 31.5], [2, 50], '按鍵鉸鏈').note([41, 13], [84, 32], '微動開關').note([57, 7.4], [84, 16], 'USB-C').note([-34, 13], [-74, 22], '電池').note([-33, 3.4], [-74, 8], '配重艙').note([3, 3], [18, -10], '感測器與透鏡').note([34, 27], [66, 46], '滾輪 24 格');
      });
    },
    top(g) { // the nose points down
      const M = D.mat, C = D.coil, B = D.box, V = (p) => p.map(([x, z]) => [x + MX, -(z + MZ)]);
      g.rect(-M.w / 2, -M.d / 2, M.w / 2, M.d / 2, { f: 'mat' }, M.r); g.rect(-M.w / 2 + 2.4, -M.d / 2 + 2.4, M.w / 2 - 2.4, M.d / 2 - 2.4, { s: 'amber', w: 1.4, dash: '6 4', sil: false }, M.r - 2);
      // cable: tail to the host plug, coil, free end to the USB-C plug
      const cab = { s: 'body', t: 3.8 }; g.curve([[C.x + 13.6, -C.z + 23.5], [-86, -4], [-100, 8], [D.tail.x, -D.tail.z - 20]], cab); g.rect(D.tail.x - 7.5, -D.tail.z - 20, D.tail.x + 7.5, -D.tail.z + 14, { f: 'body' }, 2); g.rect(D.tail.x - 6, -D.tail.z + 14, D.tail.x + 6, -D.tail.z + 22, { f: 'metal' }, 0.6);
      for (const r of [23, 27.2]) g.blob(coil(r), { s: '#4a515a', t: 3.9 }); g.at(C.x + 25 * Math.cos(2.3), -C.z + 25 * Math.sin(2.3), { rot: 2.3 * 57.3 }, (h) => h.rect(-6, -4.5, 6, 4.5, { f: 'amber' }, 2));
      g.curve([[C.x + 25.2, -C.z + 2], [-58, -62], [-47, -87], [-26, -93], [-8, -84]], cab);
      g.at(D.plug.x, -D.plug.z, { rot: 90 - D.plug.turn }, (h) => { h.line([[-29, 0], [-19, 0]], { s: 'body', t: 5 }); h.rect(0, -4.1, 6.5, 4.1, { f: 'metal' }, 1); h.rect(-20, -5.8, 0, 5.8, { f: 'body' }, 2.4); h.rect(-3, -5.8, -1.4, 5.8, { f: 'amber', s: 'none' }); });
      // weight case: tray in front, lid laid open behind it
      const v0 = -(B.z + B.d / 2), v1 = -(B.z - B.d / 2); g.rect(B.x - B.w / 2, v0, B.x + B.w / 2, v1, { f: 'gloss' }, 4); g.rect(B.x - B.w / 2, v1 + 1, B.x + B.w / 2, v1 + 1 + B.d, { f: 'body' }, 4); g.rect(B.x - B.w / 2 + 3, v1 + 4, B.x + B.w / 2 - 3, v1 + B.d - 2, { s: 'amber', w: 1, sil: false }, 2);
      for (const x of slugs) { g.shape(hex(x, v0 + 12.5, 6.1), { f: 'amber', w: 0.8, sil: false }); g.shape(hex(x, v0 + 12.5, 5.3), { f: 'tung', sil: false }); g.circle(x, v0 + 12.5, 1.1, { s: '#c4c9cf', w: 0.8, sil: false }); }
      // mouse
      const foot = zs(-52, 50, 22).map((z) => [half(z, 1) + flare(z), z]); g.blob(V([[0, 60], [22, 57], ...foot.reverse(), [0, -61]].concat(zs(-50, 50, 12).map((z) => [-half(z, 1) * 1.02 - 1.6, z]))), { f: 'body' });
      g.blob(V(D.plan), { f: 'shell', w: 2 });
      const sp = D.spine.filter(([z]) => z < 63), sL = sp.map(([z, x]) => [x, z]), cut = (k) => [6.4, 14, 22, 26.6].map((x) => [k * x, D.split.z - 1 + D.split.bow * (x / 28) ** 2]);
      g.shape(V([...sL, [5, 62.4], [-5, 62.4], ...sL.slice().reverse().map(([x, z]) => [-x, z])]), { f: 'gloss', sil: false }); for (const k of [-1, 1]) g.curve(V(cut(k)), { w: 1.8, sil: false }); g.line(V([[-6.4, -6], [6.4, -6]]), { w: 1.8, sil: false });
      for (const k of [-1, 1]) g.curve(V([[k * 17, 56], [k * 16.4, 38], [k * 15, 16]]), { w: 5, s: '#c3c5c8', sil: false });
      const w = D.wheel; g.rect(w.slot[2] * -1, -(w.slot[0] + MZ), w.slot[2], -(w.slot[1] + MZ), { f: '#000', sil: false }, 4); g.rect(-3.7, -(w.z - 9.6 + MZ), 3.7, -(w.z + 9.6 + MZ), { f: 'body', sil: false }, 1.6); for (let i = 0; i < 9; i++) g.line(V([[-3.4, w.z - 8 + i * 2], [3.4, w.z - 8 + i * 2]]), { s: '#7d8590', w: 1.2, sil: false });
      for (const z of [D.mode.z, D.dpi.z]) g.rect(-3.6, -(z - 2.4 + MZ), 3.6, -(z + 2.4 + MZ), { f: 'body', s: '#59616b', sil: false }, 1.6); for (let i = 0; i < 5; i++) g.rect((i - 2) * D.leds.pitch - 0.55, -(D.leds.z + 1.3 + MZ), (i - 2) * D.leds.pitch + 0.55, -(D.leds.z - 1.3 + MZ), { f: i < 2 ? 'amber' : '#59616b', s: 'none', sil: false }, 0.5);
      g.shape(hex(1.5, 34 - MZ, 7).map(([x, v]) => [x, v]), { s: '#aeb1b4', w: 1.6, sil: false });
      for (const [a, b] of D.thumb.z) g.curve(V([[half(b, 1) + 0.3, b - 1], [half((a + b) / 2, 1) + 0.4, (a + b) / 2], [half(a, 1) + 0.3, a + 1]]), { s: '#59616b', w: 3, sil: false });
      for (let r = 0; r < 3; r++) for (let i = 0; i < 20; i++) { const z = -32 + i * 2.8 + (r % 2) * 1.4, x = half(z, 1) + 1.6 + r * 2.4; if (x < half(z, 1) + flare(z) - 1) g.shape(hex(x, -(z + MZ), 1.1), { f: '#454c55', s: 'none', sil: false }); }
      g.dim(V([[0, -62.5]])[0], V([[0, 62.5]])[0], '125', -42).note(V([[34, -6]])[0], [66, 40], '拇指托').note(V([[0, D.dpi.z]])[0], [60, 64], 'DPI 與滾輪模式鍵').note([B.x, v0 + 12.5], [64, -88], '配重 5 × 3.6 g').note(V([[-16, 36]])[0], [-62, 18], '指溝').note([D.plug.x, -D.plug.z], [38, -92], 'USB-C 插頭');
    },
  },
});
