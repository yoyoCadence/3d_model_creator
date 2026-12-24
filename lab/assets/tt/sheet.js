// 溫度傳送器 — three-view sheet (plus a rear view with the terminal cover off). Drawn before the model; model.js reads every number from D.
import { defineSheet } from '../../kit/sheet.js';

// Everything hangs on one vertical axis (x = 0, z = 0): tip of the sensor at the bottom, transmitter on top. mm.
export const D = {
  pipe: { r: 57.15, ri: 51.13, y: 107, half: 130, hole: 13.5 },                    // NPS 4 Sch 40, runs along x
  wool: { r: 86, x: -40 }, jacket: { r: 87, x: -57 },                              // insulation on the left end only, layers stepped back
  shoe: { x: [-28, 104], base: [110, 8], web: 8, rib: 74 },                        // welded pipe shoe: base width and thickness, web, cross ribs
  olet: { h: 33.3, top: 22.2, base: 25.4 },                                        // threadolet NPS 1 x 4, Class 3000
  well: { thread: [179, 204], r: 16.7, hex: [204, 232], af: 34.9, stem: [11, 8], tip: 97, bore: 3.3, tipT: 6.4 }, // 1 NPT outside, 1/2 NPT inside
  nipple: { y: [218, 282], r: 10.67, ri: 6.95 },                                   // NPS 1/2 Sch 80 x 64
  union: { y: [268, 320], low: 29.5, nut: [279, 309], af: 42.9, thread: 18.2, tail: 27.6 },
  hexNipple: { y: [306, 356], hex: [324, 338], af: 22.2, bore: 6.6 },              // spring-loaded adapter: holds the sensor
  sensor: { r: 3, tip: 103.6, collar: 322, seat: 350, travel: 8, sleeve: [366, 384], element: 15 },
  head: { y: 408, barrel: 43, flange: 47.5, z: [-24, 28], neck: [15.5, 18.5], conduit: { x: 56, y: -12, r: 16 }, bore: 37, wall: [10, 14] },
  cover: { r: 48, lug: 2.2, lugs: 10, rear: [-25, -51], front: [29, 79], window: 36.5, pitch: 1.5, turns: 7.5 },
  block: { r: 34, chord: 1, t: 13, sensor: { y: 10, x: [24, 12, 0, -12, -24] }, loop: { y: 24.5, x: [14, 0, -14] } }, // terminal block, seen from behind: 1 is on the viewer's left
  gland: { len: 31, cable: 4.5, end: 316, x: 121 }, plug: 11,
  range: { lo: 0, hi: 250, pv: 183.6, cold: 25, hot: 270 },
};

const { pipe: P, well: W, nipple: N, union: U, hexNipple: X, head: H, cover: C, sensor: S } = D;
const TAU = Math.PI * 2, cos30 = Math.cos(Math.PI / 6), top = P.y + P.r + D.olet.h;
const ring = (R, r, cx = 0, cy = 0) => { // a disc with a hole: the inner circle runs the other way round
  const k = 0.5522847, c = (q, s) => [['M', cx + q, cy], ['C', cx + q, cy + s * k * q, cx + k * q, cy + s * q, cx, cy + s * q], ['C', cx - k * q, cy + s * q, cx - q, cy + s * k * q, cx - q, cy], ['C', cx - q, cy - s * k * q, cx - k * q, cy - s * q, cx, cy - s * q], ['C', cx + k * q, cy - s * q, cx + q, cy - s * k * q, cx + q, cy], ['Z']];
  return [...c(R, 1), ...c(r, -1)];
};
const zig = (g, r, y0, y1, p, f) => { const n = Math.max(2, Math.round((y1 - y0) / p)), R = [], L = []; for (let i = 0; i <= n * 2; i++) { const y = y0 + (y1 - y0) * i / (n * 2), q = r - (i % 2 ? 0 : 1.1); R.push([q, y]); L.push([-q, y]); } g.shape([...R, ...L.reverse()], { f, w: 0.9 }); for (let i = 1; i < n * 2; i += 2) g.line([[-r, y0 + (y1 - y0) * i / (n * 2)], [r, y0 + (y1 - y0) * i / (n * 2)]], { w: 0.5, s: '#5c666e' }); };
// a hexagon seen on its corners (front) or on its flats (side): chamfered top and bottom, inner edges drawn
const hex = (g, af, y0, y1, f, flat = false) => { const r = flat ? af / 2 : af / 2 / cos30, c = 1.6; g.shape([[-r + c, y0], [r - c, y0], [r, y0 + c], [r, y1 - c], [r - c, y1], [-r + c, y1], [-r, y1 - c], [-r, y0 + c]], { f }); if (flat) g.line([[0, y0 + 1], [0, y1 - 1]], { w: 1 }); else for (const k of [-1, 1]) g.line([[k * r / 2, y0 + 1], [k * r / 2, y1 - 1]], { w: 1 }); };

/** From the housing down to the pipe; the same from the front and from the side except for the hexagons. */
function column(g, flat) {
  const y0 = P.y + P.r - 3, y1 = top, B = D.olet.base, T = D.olet.top, low = flat ? 5 : 0;
  g.shape([[-B - 7, y0 - low], [-B - 2, y0 + 7], [-B, y0 + 11], [-T, y1 - 6], [-T, y1], [T, y1], [T, y1 - 6], [B, y0 + 11], [B + 2, y0 + 7], [B + 7, y0 - low]], { f: 'forged' });
  g.curve([[-B - 5, y0 + 4], [0, y0 + (flat ? 9 : 5)], [B + 5, y0 + 4]], { w: 1 });
  zig(g, W.r, y1, W.hex[0], 2.2, 'steel'); hex(g, W.af, ...W.hex, 'steel', flat);
  zig(g, N.r, W.hex[1], W.hex[1] + 4.5, 1.8, 'steel'); g.rect(-N.r, W.hex[1] + 4.5, N.r, U.y[0], { f: 'steel' });
  hex(g, U.low, U.y[0], U.nut[0] + 1, 'forged', flat); g.rect(-U.tail / 2 - 0.8, U.nut[1] - 1, U.tail / 2 + 0.8, U.y[1], { f: 'forged' }, 1); hex(g, U.af, ...U.nut, 'forged', flat);
  zig(g, N.r, U.y[1], X.hex[0], 1.8, 'steel'); hex(g, X.af, ...X.hex, 'steel', flat); zig(g, N.r, X.hex[1], H.y - 66, 1.8, 'steel');
}
function neck(g, half, f) { const b = H.y - 66; g.shape([[-H.neck[0], b], [H.neck[0], b], [H.neck[0], b + 3], [H.neck[1], b + 14], [half, b + 28], [-half, b + 28], [-H.neck[1], b + 14], [-H.neck[0], b + 3]], { f }); g.rect(-H.neck[0], b, H.neck[0], b + 2, { f: 'steel', w: 1 }); }
const lugs = (r, k) => Array.from({ length: 240 }, (_, i) => { const a = i / 240 * TAU, w = Math.cos(a * C.lugs), q = Math.min(1, Math.max(0, (w + 0.15) / 0.5)); return [(r + k * q) * Math.sin(a), H.y + (r + k * q) * Math.cos(a)]; });
export const cable = [[H.conduit.x + D.gland.len - 2, H.y - 12], [100, H.y - 13], [113, H.y - 20], [120, H.y - 38], [D.gland.x, H.y - 62], [D.gland.x, D.gland.end + 6]];

function bosses(g, dir = 1) { // conduit entries: gland and cable on the object's left (+x), plug on the other side
  const y = H.y + H.conduit.y, r = H.conduit.r, c = H.conduit.x;
  for (const s of [1, -1]) { g.rect(s * 34, y - r, s * (c - 1.2), y + r, { f: 'paint' }, 3); g.rect(s * (c - 2), y - r + 1.2, s * c, y + r - 1.2, { f: 'steel', w: 1 }); }
  const q = (a, b, k, f) => g.rect(dir * (c + a), y - k, dir * (c + b), y + k, { f }, 1);
  g.curve(cable.map(([a, b]) => [a * dir, b]), { f: 'black', s: 'black', t: D.gland.cable * 2 });
  for (const [k, col] of [[-1.7, 'brown'], [1.7, 'loop']]) g.line([[dir * (D.gland.x + k), D.gland.end + 5], [dir * (D.gland.x + k), D.gland.end - 5]], { s: col, t: 2.4 });
  q(0, 9, 14.8, 'nickel'); q(9, 12, 12.5, 'nickel'); q(12, 25, 14.2, 'nickel'); q(25, 30, 9.6, 'nickel');
  g.rect(-dir * c, y - 13.6, -dir * (c + 4), y + 13.6, { f: 'nickel' }, 1); g.rect(-dir * (c + 4), y - 9, -dir * (c + 11), y + 9, { f: 'nickel' }, 1);
}
function tag(g, dir = 1) { g.line([[-dir * 15, H.y - 58], [-dir * 35.6, H.y - 74]], { s: 'steel', t: 1.1 }); g.shape([[-54, -69.5], [-17, -72], [-18, -88.5], [-55, -86]].map(([a, b]) => [a * dir, H.y + b]), { f: 'steel' }); }
function shoeFront(g) { const s = D.shoe; g.rect(s.x[0], 0, s.x[1], s.base[1], { f: 'shoe' }); g.rect(s.x[0] + 10, s.base[1], s.x[1] - 10, P.y - P.r + 1, { f: 'shoe' }); for (const x of [s.x[0] + 10, s.x[1] - 10]) g.rect(x - 4, s.base[1], x + 4, P.y - P.r + 14, { f: 'shoe' }); }

export default defineSheet({
  id: 'tt', title: '溫度傳送器（直裝式，附彈簧壓接 RTD）', sub: '雙艙殼體＋六角短管—活接頭—短管延伸頸＋測溫井　·　NPS 4 管線，全高 458 mm　·　量程 0～250 °C', unit: 'mm', grid: 20, layout: 'tall',
  bounds: { x: [-130, 130], y: [0, 458.2], z: [-87.8, 87.8] },
  palette: [
    { key: 'paint', name: '殼體 藍色聚氨酯烤漆', hex: '#2b659c' }, { key: 'cap', name: '殼蓋 同色，防滑凸耳', hex: '#235684' }, { key: 'steel', name: '316 不鏽鋼 車製件', hex: '#b9c0c6' }, { key: 'forged', name: '鍛造活接頭與管座', hex: '#8e979e' },
    { key: 'nickel', name: '鍍鎳黃銅 格蘭與塞頭', hex: '#cbbf9f' }, { key: 'lcd', name: '液晶底色', hex: '#b7c6a8' }, { key: 'pipe', name: '製程管 碳鋼底漆', hex: '#6f7d7c' }, { key: 'shoe', name: '管鞋', hex: '#4c565c' },
    { key: 'wool', name: '岩棉保溫', hex: '#cdb06a' }, { key: 'jacket', name: '鋁皮外覆', hex: '#cdd3d7' }, { key: 'black', name: '端子座、電纜、O 環', hex: '#22262a' }, { key: 'red', name: 'RTD 紅線 ×2', hex: '#c8322b' }, { key: 'white', name: 'RTD 白線 ×2', hex: '#f1efe8' }, { key: 'brown', name: '迴路 ＋（棕）', hex: '#80502c' }, { key: 'loop', name: '迴路 －（藍）', hex: '#2f6fb5' },
  ],
  notes: ['所有零件共用一條中心線，從殼體一路串到感測尖端', '殼體寬 112、含顯示器深 130：扁而短，和壓力傳送器不同', '鬆開活接頭，傳送器連同感測器一起抽出，不必拆線', '彈簧裝在六角短管內，把感測器往下壓住井底', '後蓋以真螺紋旋出，露出端子座與紅白四線', '左端保溫層階梯切開，看得出延伸頸為什麼要高過保溫'],
  views: {
    front(g) {
      shoeFront(g);
      g.rect(-P.half, P.y - P.r, P.half, P.y + P.r, { f: 'pipe' }); g.rect(P.half - 3, P.y - P.r, P.half, P.y + P.r, { f: 'steel', w: 1, sil: false });
      g.rect(-P.half, P.y - D.wool.r, D.wool.x, P.y + D.wool.r, { f: 'wool' }); g.rect(-P.half, P.y - D.jacket.r, D.jacket.x, P.y + D.jacket.r, { f: 'jacket' });
      for (const x of [-118, -74]) g.rect(x - 6, P.y - D.jacket.r - 0.8, x + 6, P.y + D.jacket.r + 0.8, { f: 'steel', w: 1 });
      for (const x of [-64, -61]) g.line([[x, P.y - 87], [x, P.y + 87]], { w: 0.7 });
      column(g, false); tag(g); bosses(g); neck(g, 30, 'paint'); g.circle(0, H.y - 58, 5.6, { f: 'steel', sil: false }); g.circle(0, H.y - 58, 3.2, { f: 'nickel', sil: false }); // earth screw
      g.shape(lugs(C.r, C.lug), { f: 'cap', w: 1.8 }); g.circle(0, H.y, C.r - 1.5, { f: 'cap', w: 1, sil: false }); g.circle(0, H.y, 43, { f: 'paint', w: 1, sil: false });
      g.circle(0, H.y, C.window, { f: 'black', w: 1.6, sil: false }); g.rect(-26, H.y - 13, 26, H.y + 17, { f: 'lcd', w: 1, sil: false }, 2);
      g.line([[-18, H.y - 4], [-18, H.y + 11]], { s: '#1d251d', w: 2.6 }); // 183.6 in seven-segment strokes
      const seg = { 8: 'abcdefg', 3: 'abcdg', 6: 'acdefg' }, at = { a: [[0, 15], [6.4, 15]], b: [[6.4, 15], [6.4, 7.5]], c: [[6.4, 7.5], [6.4, 0]], d: [[0, 0], [6.4, 0]], e: [[0, 0], [0, 7.5]], f: [[0, 7.5], [0, 15]], g: [[0, 7.5], [6.4, 7.5]] };
      [[-14, 8], [-4, 3], [7, 6]].forEach(([x, n]) => { for (const k of seg[n]) g.line(at[k].map(([a, b]) => [x + a, H.y - 4 + b]), { s: '#1d251d', w: 2.6 }); }); g.circle(4.7, H.y - 4, 0.7, { f: '#1d251d', sil: false });
      g.rect(-20, H.y - 10, 20, H.y - 7, { s: '#1d251d', w: 0.8, sil: false }); g.rect(-20, H.y - 10, 9.4, H.y - 7, { f: '#1d251d', sil: false });
      g.dim([-H.conduit.x, H.y - 12], [H.conduit.x, H.y - 12], '112', 72).dim([-P.half, 0], [P.half, 0], '260', -24).dim([-P.half, 0], [-P.half, 458.2], '458', 16)
        .dim([P.half, W.hex[1]], [P.half, H.y - 66], '延伸頸 110', -8).dim([P.half, P.y - P.r], [P.half, P.y + P.r], 'NPS 4', -8)
        .note([-20, 295], [-50, 306], '活接頭').note([11, 331], [34, 328], '六角短管（內藏彈簧）').note([-15, 218], [-50, 226], '測溫井').note([24, 186], [52, 206], '管座 1″×4″').note([-92, 194], [-104, 238], '保溫');
    },
    side(g) { // from -x: the insulated end of the pipe looks at us, the display is on the right
      const s = D.shoe; g.rect(-s.base[0] / 2, 0, s.base[0] / 2, s.base[1], { f: 'shoe' }); g.shape([[-s.rib / 2, 8], [s.rib / 2, 8], [s.rib / 2, 49.8], [-s.rib / 2, 49.8]], { f: 'shoe' });
      column(g, true);
      g.path(ring(D.jacket.r + 0.8, P.r, 0, P.y), { f: 'jacket' }); g.path(ring(D.wool.r, P.r, 0, P.y), { f: 'wool', sil: false }); g.path(ring(P.r, P.ri, 0, P.y), { f: 'steel' });
      const R = W.stem; g.shape([[-R[0], P.y + P.ri], [-R[1], W.tip + 2], [-R[1] + 2, W.tip], [R[1] - 2, W.tip], [R[1], W.tip + 2], [R[0], P.y + P.ri]], { f: 'steel' }); // the well hangs in the open bore
      neck(g, 24, 'paint'); g.rect(H.neck[0] - 1, H.y - 64, H.neck[0] + 6, H.y - 52, { f: 'steel' }, 1);
      g.rect(H.z[0], H.y - H.barrel, H.z[1], H.y + H.barrel, { f: 'paint' }); for (const [a, b] of [[H.z[0], H.z[0] + 6], [H.z[1] - 6, H.z[1]]]) g.rect(a, H.y - H.flange, b, H.y + H.flange, { f: 'paint' }, 1.5);
      const R1 = C.r + C.lug, q = C.r;
      g.shape([[-25, H.y - q], [-29, H.y - R1], [-45, H.y - R1], [-49, H.y - q + 1], [-51, H.y - q + 6], [-51, H.y + q - 6], [-49, H.y + q - 1], [-45, H.y + R1], [-29, H.y + R1], [-25, H.y + q]], { f: 'cap' });
      g.shape([[29, H.y - q], [33, H.y - R1], [51, H.y - R1], [55, H.y - q], [74, H.y - q + 1], [79, H.y - q + 5], [79, H.y + q - 5], [74, H.y + q - 1], [55, H.y + q], [51, H.y + R1], [33, H.y + R1], [29, H.y + q]], { f: 'cap' });
      for (let i = -4; i <= 4; i++) { const a = i / C.lugs * TAU, y = H.y + (C.r + 1) * Math.sin(a), h = 4.5 * Math.cos(a) + 0.6; if (Math.abs(a) < 1.5) { g.rect(-46, y - h, -29, y + h, { f: 'cap', w: 1 }, 1.5); g.rect(33, y - h, 52, y + h, { f: 'cap', w: 1 }, 1.5); } }
      g.line([[72, H.y - 47], [72, H.y + 47]], { w: 1 });
      g.circle(0, H.y - 12, H.conduit.r, { f: 'paint' }); g.circle(0, H.y - 12, 13.6, { f: 'nickel' }); g.shape(Array.from({ length: 6 }, (_, i) => [9 / cos30 * Math.cos(i * TAU / 6), H.y - 12 + 9 / cos30 * Math.sin(i * TAU / 6)]), { f: 'nickel' });
      g.dim([-51, H.y + 50], [79, H.y + 50], '130（含顯示器）', 14).dim([-87, P.y - 87], [87, P.y - 87], 'Ø 174 保溫', -42).note([3, W.tip + 3], [60, 36], '井尖過管中心 10').note([-40, H.y - 46], [-54, H.y - 74], '端子艙蓋').note([68, H.y - 47], [74, H.y - 76], '顯示器蓋').note([10, 250], [50, 262], '短管 1/2″');
    },
    top(g) { // v = -z: the display points down
      const s = D.shoe; g.rect(s.x[0], -s.base[0] / 2, s.x[1], s.base[0] / 2, { f: 'shoe' });
      g.rect(-P.half, -P.r, P.half, P.r, { f: 'pipe' }); g.rect(-P.half, -D.wool.r, D.wool.x, D.wool.r, { f: 'wool' }); g.rect(-P.half, -D.jacket.r, D.jacket.x, D.jacket.r, { f: 'jacket' }); for (const x of [-118, -74]) g.rect(x - 6, -D.jacket.r - 0.8, x + 6, D.jacket.r + 0.8, { f: 'steel', w: 1 });
      g.circle(0, 0, D.olet.base + 7, { f: 'forged', w: 1 });
      const c = H.conduit.x, r = H.conduit.r; g.rect(-c, -r, c, r, { f: 'paint' }, 2);
      g.rect(c, -14.8, c + 9, 14.8, { f: 'nickel' }, 1); g.rect(c + 9, -12.5, c + 12, 12.5, { f: 'nickel' }); g.rect(c + 12, -14.2, c + 25, 14.2, { f: 'nickel' }, 1); g.rect(c + 25, -9.6, c + 30, 9.6, { f: 'nickel' }, 1); g.rect(c + 29, -4.5, 125.5, 4.5, { f: 'black' }, 4);
      g.rect(-c, -13.6, -c - 4, 13.6, { f: 'nickel' }, 1); g.rect(-c - 4, -10.4, -c - 11, 10.4, { f: 'nickel' }, 1);
      g.rect(-H.barrel, -H.z[1], H.barrel, -H.z[0], { f: 'paint' }); for (const [a, b] of [[H.z[0], H.z[0] + 6], [H.z[1] - 6, H.z[1]]]) g.rect(-H.flange, -a, H.flange, -b, { f: 'paint' }, 1.5);
      g.shape([[-48, 25], [-50, 29], [-50, 45], [-47, 49], [-42, 51], [42, 51], [47, 49], [50, 45], [50, 29], [48, 25]], { f: 'cap' }); g.shape([[-48, -29], [-50, -33], [-50, -51], [-48, -55], [-47, -74], [-43, -79], [43, -79], [47, -74], [48, -55], [50, -51], [50, -33], [48, -29]], { f: 'cap' });
      for (let i = -2; i <= 2; i++) { const a = i / C.lugs * TAU, x = (C.r + 1) * Math.sin(a), h = 4.5 * Math.cos(a) + 0.6; g.rect(x - h, 29, x + h, 46, { f: 'cap', w: 1 }, 1.5); g.rect(x - h, -33, x + h, -52, { f: 'cap', w: 1 }, 1.5); }
      g.rect(12, -16, 40, 16, { f: 'steel', w: 1, sil: false }, 1); for (let i = 0; i < 4; i++) g.line([[15, 10 - i * 6.5], [37, 10 - i * 6.5]], { w: 0.8 });
      g.dim([-P.half, -87], [D.wool.x, -87], '保溫段 90', -14).note([30, 6], [84, 74], '銘牌').note([20, -79], [70, -84], '顯示面朝前');
    },
    back(g) { // seen from behind with the terminal cover taken off: x runs to the left
      g.rect(-P.half, P.y - P.r, P.half, P.y + P.r, { f: 'pipe' }); g.rect(P.half, P.y - D.wool.r, -D.wool.x, P.y + D.wool.r, { f: 'wool' }); g.rect(P.half, P.y - D.jacket.r, -D.jacket.x, P.y + D.jacket.r, { f: 'jacket' });
      g.at(0, 0, { flip: true }, (q) => shoeFront(q)); column(g, false); tag(g, -1); bosses(g, -1); neck(g, 30, 'paint');
      g.circle(0, H.y, H.flange, { f: 'paint' }); g.circle(0, H.y, 44, { f: 'steel' }); g.circle(0, H.y, H.bore, { f: '#3f7bb0' });
      const B = D.block, a0 = Math.asin(B.chord / B.r), arc = Array.from({ length: 40 }, (_, i) => { const a = a0 + (Math.PI - 2 * a0) * i / 39; return [B.r * Math.cos(a), H.y + B.r * Math.sin(a)]; }); g.shape(arc, { f: 'black' });
      g.circle(0, H.y - 28, 5, { f: 'steel' });
      B.sensor.x.forEach((x, i) => { const X = -x, Y = H.y + B.sensor.y; g.rect(X - 4.6, Y - 4.6, X + 4.6, Y + 4.6, { f: 'steel', w: 1 }, 1); if (i < 4) g.curve([[-1.5 + i, H.y - 26], [X * 0.35, H.y - 14], [X, H.y - 4], [X, Y - 1]], { s: i < 2 ? 'red' : 'white', t: 2.4 }); g.circle(X, Y, 3.3, { f: 'nickel', w: 1 }); });
      B.loop.x.forEach((x, i) => { const X = -x, Y = H.y + B.loop.y; g.rect(X - 4.6, Y - 4.6, X + 4.6, Y + 4.6, { f: 'steel', w: 1 }, 1); g.circle(X, Y, 3.3, { f: 'nickel', w: 1 }); if (i < 2) g.curve([[-37, H.y - 12], [-34, H.y - 2 + i * 3], [-33 + i * 2, H.y + 12], [-26 + i * 4, H.y + 19 - i * 1.5], [X - 1, Y - (i ? 3 : 0)]], { s: i ? 'loop' : 'brown', t: 2.4 }); });
      g.note([24, H.y + 10], [60, H.y + 26], '5 空端子').note([14, H.y + 24], [60, H.y + 46], '測試端子').note([-14, H.y + 24.5], [-60, H.y + 52], '＋／－ 迴路').note([-24, H.y + 10], [-60, H.y + 26], '1～4 紅紅白白').note([0, H.y - 28], [56, H.y - 58], '感測線引入');
    },
  },
});
