// Four relatives on a rack, same scale and same bore: threaded, socket weld, Van Stone, helical strakes. Any of them can be lifted out.
import * as K from '../../kit/index.js';
import { D } from './sheet.js';
import { cut, turned, wellBore, helix, hexSkin, facing } from './parts.js';
const { range, lathe, surface, merge, xf, mat, mesh, TAU } = K;

export function family({ m, n, steel, rack, rubber, cutColor }) {
  const A = D.family, Q = D.rack, T = D.well, y = Q.shelf + 0.1, seg = n(56, 20), cove = (r, y0, R = 3) => range(4, (i) => { const k = (i + 1) / 4 * Math.PI / 2; return [r + R - R * Math.cos(k), y0 + R * Math.sin(k)]; });
  const put = (name, o, zh, tech, note, ...g) => m.part(name, { zh, tech, note, explode: [300, 90, 0], at: [o.x, 0, 0] }, cut(mesh(turned(merge(...g)), steel), cutColor));
  const tipOf = (r, y0) => [[0, y0], [r - 1, y0], [r, y0 + 1]], boreOf = (y1, U) => lathe(wellBore(y1, y - U + T.tipT), { seg: n(32, 14) }), headTop = (r, y1) => [[r, y1 - 1.2], [r - 1.2, y1], [T.npt / 2 + 1, y1]], wells = [];
  { // hexagon bar, 1 NPT, stepped shank
    const a = A.threaded, y1 = y + a.hex, end = y - a.threadL - a.U, low = end + a.step, h = 1.75, root = a.thread / 2 - 0.4 - h, foot = root - a.threadL / 32;
    wells.push(put('Threaded', a, '螺紋式 1 NPT（階梯桿）', '六角棒車削＋螺旋面', '尖端 63.5 mm 縮成 Ø 12.7：反應快、受力面積小；不需要法蘭，低壓公用管線常見', xf(hexSkin(a.af, a.hex, T.npt / 2 + 1), { p: [0, y, 0] }), lathe([[T.npt / 2 + 1, y], [root, y]].reverse(), { seg: 48 }), xf(helix(foot + h, a.threadL, { pitch: 2.209, h, taper: 1 / 32, seg: n(48, 20) }), { p: [0, y - a.threadL, 0] }),
      lathe([...tipOf(a.v / 2, end), [a.v / 2, low - 3], ...cove(a.v / 2, low - 3), [a.q / 2 - 0.6, low], [a.q / 2, low + 0.6], [a.q / 2, y - a.threadL], [foot, y - a.threadL]], { seg }), boreOf(y1, a.threadL + a.U)));
  }
  { const a = A.socket, y1 = y + a.headL; wells.push(put('SocketWeld', a, '承插焊式 1″（直桿）', '車削', '頭部外徑同 1″ 管，插進承插座後填角焊；高壓小口徑用，拆不下來', lathe([...tipOf(a.q / 2, y - a.U), [a.q / 2, y - 1.5], [a.q / 2 + 1.5, y], [a.head / 2 - 1, y], [a.head / 2, y + 1], ...headTop(a.head / 2, y1)], { seg }), boreOf(y1, a.U))); }
  { const a = A.vanstone, y1 = y + a.lipT + a.headL, r = a.root / 2, L = a.lip / 2; wells.push(put('VanStone', a, '凡斯通式（搭接法蘭用）', '車削', '唇板夾在活套法蘭與管嘴法蘭之間，法蘭不接液，可用碳鋼；和本體同一種管嘴可互換', lathe([...tipOf(a.tip / 2, y - a.U), [r, y - 3], ...cove(r, y - 3), ...range(10, (i) => [[r + 7 + i * 1.5, y], [r + 7.8 + i * 1.5, y + 0.4]]).flat(), [L - 0.8, y], [L, y + 0.8], [L, y + a.lipT - 0.8], [L - 0.8, y + a.lipT], [a.head / 2 + 2, y + a.lipT], [a.head / 2 + 0.6, y + a.lipT + 0.6], [a.head / 2, y + a.lipT + 2], ...headTop(a.head / 2, y1)], { seg }), boreOf(y1, a.U))); }
  { // the strakes belong to the turned skin: radius = taper + a rib that winds round
    const a = A.strake, y1 = y + a.headL, y0 = y - a.U, ya = y - a.from, r = (s) => K.lerp(a.tip, a.root, (s - y0) / a.U) / 2;
    const skin = facing(surface((u, v) => { const s = K.lerp(y0 + 2, ya + 2, u), w = v * 3 - (s - y0) / a.pitch * 3, run = K.smooth(0, 5, s - y0 - 2) * (1 - K.smooth(-5, 2, s - ya)), k = v * TAU, q = r(s) + a.rib * run * (1 - K.smooth(0.075, 0.125, Math.abs((((w % 1) + 1.5) % 1) - 0.5))); return [q * Math.cos(k), s, q * Math.sin(k)]; }, n(100, 30), n(168, 60), { closeV: true }), ([x, , z]) => [x, 0, z]);
    wells.push(put('Straked', a, '螺旋翼式', '螺旋翼直接長在迴轉面上', '三條螺旋翼讓渦流沿長度不同步脫落，用在算不過的流速；翼高與節距為估計值', skin, lathe([...tipOf(r(y0 + 2), y0), [r(y0 + 2), y0 + 2]], { seg }), lathe([[r(ya + 2), ya + 2], [r(y - 2), y - 2], [r(y) + 2, y], [a.head / 2 - 1, y], [a.head / 2, y + 1], ...headTop(a.head / 2, y1)], { seg }), boreOf(y1, a.U)));
  }
  // shelf with one hole per well, base, posts, name strip on a sloped rest
  const cx = (Q.x0 + Q.x1) / 2, w = Q.x1 - Q.x0, holes = [[A.threaded, 17.2], [A.socket, 12.8], [A.vanstone, 17.6], [A.strake, 15.2]].map(([a, r]) => K.circlePts(r, 40, a.x - cx, 0));
  const shelf = K.extrude(K.rrect(w, 62, 9), Q.shelfT, { bevel: 0.8, holes }), base = K.extrude(K.rrect(w, Q.depth, 10), Q.base - 2.5, { bevel: 1.2 }), rest = xf(K.extrude([[0, 0], [18, 0], [10, 24], [7, 24]], w - 44, { bevel: 0.5 }), { r: [0, -90, 0] }), under = Q.shelf - Q.shelfT;
  const post = lathe([[0, Q.base], [9, Q.base], [9, Q.base + 2.5], [5.6, Q.base + 4], [Q.post / 2, Q.base + 6], [Q.post / 2, under - 5], [7, under - 3], [7, under - 0.1], [0, under - 0.1]], { seg: n(28, 12) });
  const names = [['螺紋 1 NPT', '階梯桿'], ['承插焊 1″', '直桿'], ['凡斯通', '搭接法蘭用'], ['螺旋翼', '抑制渦流振動']], xs = [A.threaded, A.socket, A.vanstone, A.strake].map((a) => a.x), pw = w - 12, px = 9;
  const label = K.texture(K.canvas(pw * px, Q.label * px, (g, X, Y) => { g.fillStyle = '#dfe2e1'; g.fillRect(0, 0, X, Y); g.fillStyle = '#20252b'; g.textAlign = 'center'; g.textBaseline = 'middle'; names.forEach(([a, b], i) => { const u = (xs[i] - cx + pw / 2) * px; g.font = `700 ${7.4 * px}px "Noto Sans CJK TC", "Noto Sans TC", sans-serif`; g.fillText(a, u, Y * 0.36); g.font = `400 ${5.4 * px}px "Noto Sans CJK TC", "Noto Sans TC", sans-serif`; g.fillText(b, u, Y * 0.74); if (i < 3) g.fillRect((((xs[i] + xs[i + 1]) / 2) - cx + pw / 2) * px - 2, Y * 0.2, 4, Y * 0.6); }); }), { color: true, wrap: false });
  const strip = K.extrude(K.rrect(pw, Q.label, 2), 2, { bevel: 0.4 }), sp = strip.attributes.position, st = strip.attributes.uv; for (let i = 0; i < sp.count; i++) st.setXY(i, sp.getX(i) / pw + 0.5, sp.getY(i) / Q.label + 0.5);
  m.part('Rack', { zh: '展示架', tech: '擠出＋車削', explode: [300, 0, 0] }, mesh(K.boxUV(merge(xf(shelf, { r: [-90, 0, 0], p: [cx, Q.shelf - Q.shelfT / 2, 0] }), xf(base, { r: [-90, 0, 0], p: [cx, 2.5 + (Q.base - 2.5) / 2, 0] }), xf(rest, { p: [cx, Q.base, 20.6] })), 60), rack), K.instances(post, steel, [Q.x0 + 12, Q.x1 - 12].map((x) => K.mat4({ p: [x, 0, 0] })), 'Posts'), K.instances(lathe([[0, 0], [7, 0], [7.6, 0.6], [7.6, 2.4], [0, 2.4]], { seg: 20 }), rubber, [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => K.mat4({ p: [cx + a * (w / 2 - 16), 0, b * (Q.depth / 2 - 14)] })), 'RubberFeet'));
  m.part('RackLabel', { zh: '名稱條', step: 'detail', tech: '貼圖', explode: [300, 0, 0] }, mesh(xf(strip, { r: [-18, 0, 0], p: [cx, Q.base + Q.label / 2 - 0.5, 38] }), mat.paint('#ffffff', { map: label, roughness: 0.55 })));
  return wells;
}
