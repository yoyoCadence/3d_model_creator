// 高筒球鞋 — three-view sheet, drawn before the model. A LEFT shoe, EU 42: toe towards +z, outer (lateral) side +x, inner (medial) side -x.
// D holds every number. last.js turns the girth table into the surface of the last, and the panel edges below (drawn in the side view) are laid on it.
import { defineSheet } from '../../kit/sheet.js';
import { makeLast, cutPatterns, fittings, ringOf, handOf, MARK } from './last.js';
export { MARK };

export const D = {
  // sole edge seen from above [x, z], anticlockwise from the heel. The inner side (negative x) is straighter; the toe points inward
  outline: [[1, -150], [16, -147.5], [28, -139], [35.5, -124], [38.5, -102], [39.4, -76], [40.4, -48], [42.4, -20], [46.4, 10], [51.4, 38], [55.2, 62], [55.3, 84], [51.6, 107], [42, 127], [26.5, 142.5], [6, 149.2], [-13, 150], [-30, 145.5], [-43, 133], [-50.2, 113], [-52.6, 92], [-51, 70], [-46.4, 45], [-41, 20], [-37.8, -8], [-37, -36], [-37.6, -66], [-38, -94], [-36, -120], [-28.5, -138.5], [-14, -147.5]],
  floor: [[-150, 3.8], [-138, 0.9], [-124, 0], [42, 0], [80, 1.5], [115, 5.4], [150, 12]],              // underside [z, y]: toe spring in front, a small bevel at the heel
  wall: [[-150, 36.5], [-105, 34], [-45, 29.5], [25, 26.5], [80, 26.5], [118, 29.5], [150, 35.5]],       // top of the midsole side wall [z, y]
  gumTop: 6.5, tread: 2.6, wallThick: 5.5, tuck: 8,                                                      // outsole thickness, tread depth, side wall thickness, how far the upper sinks behind it
  // side wall in section: [mm outward from the sole edge, 0..1 of its height]; first the gum, then the midsole
  gumLine: [[-5, 0], [-2.2, 0.1], [-0.6, 0.35], [0.4, 0.7], [0.4, 1]], midLine: [[-0.6, 0], [0, 0.05], [0.1, 0.3], [-0.2, 0.6], [-1, 0.86], [-1.8, 0.96], [-3, 1]],
  stripe: [0.13, 0.27], groove: 0.8,                                                                     // foxing line and stitching groove, as parts of the wall's height
  pivot: { x: -4, z: 66, r: 28 }, chevron: { pitch: 6.4, wave: 13, amp: 4.4, w: 3 },                     // outsole: concentric turning circle under the ball, herringbone elsewhere
  // girth sections of the last: t = ridge point [z, y], b = underside [z, y] (null = on the sole), w = widest x [outer, inner], m = how far down the widest point is, p = roundness at the ridge, x = ridge offset
  last: [
    { t: [142.2, 28], b: [101, null], w: [45.5, -46.2], m: 0.96, p: 2.2, x: -11.5 }, { t: [141.9, 37], b: [98, null], w: [46.2, -46.8], m: 0.92, p: 2.25, x: -11.5 }, { t: [138.8, 47], b: [94, null], w: [47, -47.3], m: 0.86, p: 2.3, x: -11.5 },
    { t: [131, 55.5], b: [89, null], w: [47.9, -47.6], m: 0.8, p: 2.4, x: -11.2 }, { t: [118, 61.5], b: [83, null], w: [48.8, -47.5], m: 0.75, p: 2.45, x: -10.6 }, { t: [102, 66], b: [75, null], w: [49.6, -47], m: 0.71, p: 2.4, x: -9.8 },
    { t: [85, 71], b: [65, null], w: [49.8, -45.8], m: 0.7, p: 2.25, x: -8.5 }, { t: [67, 77.5], b: [52, null], w: [49, -43.6], m: 0.71, p: 2.1, x: -7 }, { t: [47, 87.2], b: [35, null], w: [47, -40.6], m: 0.74, p: 1.98, x: -5.5 },
    { t: [26, 100], b: [12, null], w: [43, -36.6], m: 0.77, p: 1.88, x: -4 }, { t: [7, 113.5], b: [-17, null], w: [39.6, -34.4], m: 0.78, p: 1.88, x: -2.5 }, { t: [-9, 126.8], b: [-52, null], w: [37.4, -33.8], m: 0.75, p: 1.92, x: -1.5 },
    { t: [-20.5, 138.5], b: [-90, null], w: [36.2, -34], m: 0.69, p: 2, x: -1 }, { t: [-28, 148], b: [-120, null], w: [35.6, -34.2], m: 0.62, p: 2.05, x: -0.5 }, { t: [-32, 154.5], b: [-138, null], w: [35.4, -34.4], m: 0.56, p: 2.1, x: 0 },
    { t: [-34.8, 159.8], b: [-145.6, 45], w: [35.2, -34.4], m: 0.52, p: 2.15, x: 0 }, { t: [-36.6, 164.2], b: [-147, 62], w: [34.8, -34], m: 0.51, p: 2.15, x: 0 }, { t: [-37.8, 168.6], b: [-143.8, 82], w: [34.4, -33.6], m: 0.5, p: 2.15, x: 0 },
    { t: [-38.8, 173.2], b: [-137.4, 104], w: [34, -33.3], m: 0.5, p: 2.15, x: 0 }, { t: [-39.6, 178.2], b: [-133, 126], w: [34, -33.3], m: 0.5, p: 2.15, x: 0 }, { t: [-40.4, 184], b: [-132.4, 148], w: [34.4, -33.7], m: 0.5, p: 2.15, x: 0 },
    { t: [-41, 191], b: [-135, 170], w: [35, -34.3], m: 0.5, p: 2.15, x: 0 }, { t: [-41.4, 199], b: [-138.5, 192], w: [35.6, -35], m: 0.5, p: 2.15, x: 0 },
  ],
  // panel edges in the side view [z, y], the same on both sides. throat and eyestay: [height of the ridge, mm away from it]
  pieces: {
    collarTop: [[-134.6, 168], [-126, 166.5], [-108, 162], [-86, 159], [-66, 160.5], [-52, 165], [-41, 171]],
    throat: [[80.5, 0], [81.2, 5], [84, 9.5], [91, 12], [108, 14.5], [130, 17], [150, 19.5], [176, 22]],
    eyestay: [[72.5, 0], [73.4, 10], [76.5, 19.5], [83, 27], [94, 31.5], [112, 34.5], [130, 36.5], [148, 38.5], [176, 41]],
    toeGuard: [[137.6, 48.5], [128, 50], [110, 48.5], [90, 44.5], [68, 39.5], [46, 33], [24, 23]],
    heelCounter: [[-34, 23], [-45, 40], [-61, 58], [-82, 74], [-108, 84.5], [-130, 88], [-142.8, 88]],
    ankleLow: [[-4, 97], [-26, 99], [-54, 96], [-84, 97], [-112, 101], [-137.4, 104]],
    ankleHigh: [[-22, 134], [-42, 128], [-74, 122.5], [-106, 124], [-133, 127.5]],
    backStrip: { y: [80, 129], w: [27, 20] },
    // a flame standing on the sole, its tongues blown back: runs between the sharp tips, through the round valleys
    flame: [[[46, 22], [45.5, 33], [40, 44], [29, 53], [18, 61.5], [11, 76]], [[11, 76], [9.5, 66], [5.5, 58.5], [-1.5, 57], [-11, 62.5], [-22, 75], [-31, 90], [-36, 108]], [[-36, 108], [-35.5, 93], [-37, 80], [-42, 73.5], [-50, 74.5], [-59, 81], [-68, 94]], [[-68, 94], [-65, 80], [-57, 64], [-46, 48], [-37, 34], [-31, 22]]],
  },
  perf: { rows: 7, from: 8, pitch: 5, half: [25, 21], r: 0.95 },                                         // toe box holes: rows counted forward from the eyestay
  heelMark: { y: 50, h: 24 },                                                                             // the flame again, raised on the heel counter
  // tongue along the ridge: [distance up from the end of the throat, half width, thickness, lean forward]
  tongue: [[-14, 22, 3.5, 0], [10, 25, 5, 0], [50, 28, 7, 0], [92, 31, 8.5, 0], [124, 35, 10, 1], [142, 38, 11, 5], [154, 36.5, 9.5, 10], [160, 31, 5, 12.5]],
  label: { up: 142, w: 38, h: 25 },
  eyelets: { n: 7, y: [88, 164], in: 8, r: 3 },         // pairs, range of ridge height, distance in from the throat edge, hole radius
  lace: { w: 8, t: 1.5 },
  // the bow, from the knot: [mm up the ridge, mm sideways (+ outer side), mm lifted off the last]
  bow: {
    at: 121,
    loopL: [[1, 2, 5], [6, 13, 11], [9, 27, 15.5], [7, 41, 17], [0, 52, 16], [-9, 57, 14], [-17, 54, 12], [-20, 45, 10.5], [-17, 32, 9.5], [-10, 16, 7.5], [0, 2, 4]],
    loopM: [[1, -2, 5], [7, -13, 11], [11, -27, 16], [10, -40, 17.5], [3, -51, 16.5], [-6, -56, 14.5], [-14, -53, 12.5], [-17, -43, 11], [-14, -30, 9.5], [-8, -15, 7.5], [0, -2, 4]],
    endL: [[-1, 1, 5], [-7, 9, 9], [-17, 20, 9.5], [-29, 31, 8], [-41, 40, 5], [-53, 47, 3.6], [-64, 53, 3.2]], endM: [[-1, -1, 5], [-8, -8, 9], [-20, -17, 9.5], [-34, -26, 8.4], [-47, -34, 5.4], [-59, -41, 3.8], [-69, -47, 3.4]],
  },
  aglet: 15, pad: 6.5,                                  // hard lace tip length; how far the collar pad stands proud
  tab: { w: 17, y: [137, 188] },                        // heel pull tab
  flex: { from: 96, to: 26, y: 8, joints: 5, angle: 34 }, // where the shoe bends in walking: z range under the ball, height of the hinge line, degrees
};

const L = makeLast(D), C = cutPatterns(L, D), F = fittings(L, D), sole = L.sole, range = (n, f) => Array.from({ length: n }, (_, i) => f(i, n)), clip = (x, a, b) => Math.min(b, Math.max(a, x));
export const last = L, patterns = C, fit = F; // the model lays its leather on the very same surface

// ---- drawing helpers: a ring in the chart, folded so that only the half you can see is left, looked at from one side
const turn = (v) => (v > 1 ? v - 2 : v), bend = { // keep a point of a piece on the visible side
  side: (p, wrap) => [!wrap && p[1] > 0 ? Math.min(p[0], L.onRidge(171)) : p[0], clip(wrap ? p[1] - 2 : p[1], -1, 0)],
  top: (p) => { const v = turn(p[1]), b = L.brim(p[0], v); return [p[0], clip(v, -b, b)]; },
  back: (p) => { const v = turn(p[1]), b = L.brim(p[0], v); return [p[0], v < 0 ? Math.min(v, -b) : Math.max(v, b)]; },
  front: (p) => [p[0], turn(p[1])],
}, look = { side: (s) => [s[2], s[1]], top: (s) => [s[2], s[0]], front: (s) => [s[0], s[1]], back: (s) => [-s[0], s[1]] };
const HIDE = '#8f8673';
function piece(g, view, name, fill, { lines = true } = {}) {
  const e = C[name], ring = ringOf(e), hand = handOf(L, e), wrap = ring.some((p) => p[1] > 1), put = (p) => look[view](L.S(bend[view](p, wrap))); g.shape(ring.map(put), { f: fill, w: 1.5 });
  if (!lines) return;
  for (const q of e) for (let k = 0; k < q.stitch; k++) { // rows of thread, inside the edge
    const row = q.pts.map((p, i, a) => { const A = L.S(a[Math.max(0, i - 1)]), B = L.S(a[Math.min(a.length - 1, i + 1)]), n = L.frame(p).n, t = B.map((v, c) => v - A[c]), l = Math.hypot(...t) || 1, d = hand * (2.2 + k * 2.6) / l, w = L.walk(p, [(n[1] * t[2] - n[2] * t[1]) * d, (n[2] * t[0] - n[0] * t[2]) * d, (n[0] * t[1] - n[1] * t[0]) * d]); return { w, seen: Math.abs(bend[view](w, wrap)[1] - (wrap && view === 'side' ? w[1] - 2 : turn(w[1]))) < 0.01 }; });
    let runs = []; for (const r of row) { if (r.seen) runs.push(put(r.w)); else { if (runs.length > 2) g.line(runs, { s: 'thread', w: 1, dash: '3 2', sil: false }); runs = []; } } if (runs.length > 2) g.line(runs, { s: 'thread', w: 1, dash: '3 2', sil: false });
  }
}
/** Outline of the last between two values of u, seen straight on (front or back): widest x at every height. */
function hull(u0, u1, view, y0 = 0, grow = () => 0) { const w = new Map(); for (let i = Math.round(u0 * 400); i <= u1 * 400; i++) for (let j = -80; j <= 80; j++) { const s = look[view](L.S([i / 400, j / 80])), k = Math.round(s[1] / 2.5); if (s[1] < y0) continue; const e = w.get(k) ?? [0, 0]; e[0] = Math.min(e[0], s[0] - grow(s[1])); e[1] = Math.max(e[1], s[0] + grow(s[1])); w.set(k, e); } const k = [...w.keys()].sort((a, b) => a - b); return [...k.map((q) => [w.get(q)[0], q * 2.5]), ...k.reverse().map((q) => [w.get(q)[1], q * 2.5])]; }
const puff = (k) => (y) => D.pad * k * Math.sqrt(Math.max(0, Math.sin(Math.PI * clip((y - 125) / 46, 0, 1)))); // how far the padded collar swells at height y
const T = [...D.tongue.slice(0, 6), [150, 37.6, 10.4, 8.2], [157, 34.5, 8, 11.2], [160, 29, 5, 12.5]].map(([d, h, th, lean]) => { const u = L.along(F.vamp, d), s = L.S([u, 0]), n = L.frame([u, 0]).n; return { s, n, h, th, lean, u }; });
const lifted = ({ p, o }) => L.lift(p, o);
function laces(g, view) {
  const at = (p, o = 3) => look[view](L.lift(p, o)), W = D.lace.w, band = (a, b) => { g.line([a, b], { s: '#b3a98f', t: W, sil: false }); g.line([a, b], { s: 'thread', t: W - 0.9, sil: false }); };
  band(at(F.eye[0][0]), at(F.eye[0][1])); for (let i = 0; i < F.eye.length - 1; i++) for (const s of i % 2 ? [0, 1] : [1, 0]) band(at(F.eye[i][s]), at(F.eye[i + 1][1 - s]));
  for (const e of F.eye) for (const p of e) { g.circle(...at(p), D.eyelets.r + 1.2, { f: 'brass', w: 1, sil: false }); g.circle(...at(p), D.eyelets.r * 0.6, { f: '#6b4c1c', s: 'none', sil: false }); }
}
function bow(g, view) {
  const W = D.lace.w, wide = view === 'side' ? 0.75 : 0.85, draw = (k) => { const pts = F.bow[k].map(lifted).map(look[view]); g.curve(pts, { s: HIDE, t: W * wide + 0.9 }); g.curve(pts, { s: 'thread', t: W * wide }); return pts; };
  for (const k of ['endM', 'endL', 'loopM', 'loopL']) { const p = draw(k); if (k.startsWith('end')) g.line([p[p.length - 2], p[p.length - 1]].map((q, i, a) => (i ? q : q.map((v, c) => v + (a[1][c] - v) * 0.1))), { s: 'teal', t: 3.4 }); }
  const k = look[view](L.lift([F.knot, 0], 8)); g.ellipse(k[0], k[1], 6.4, 5.4, { f: 'thread', s: HIDE, w: 1.2 });
}
function flameMark(g, h, v, size, f, rot = 0) { g.at(h, v, { rot, scale: size / 22 }, (q) => q.blob(MARK, { f, s: 'none', sil: false })); }
/** Edge of the sole at height share k of the midsole (or of the gum), seen from the side. */
const zs = range(90, (i) => -150 + 300 * i / 89), band = { gum: (k) => (z) => sole.floor(z) + D.gumTop * k, mid: (k) => (z) => sole.floor(z) + D.gumTop + (sole.wall(z) - sole.floor(z) - D.gumTop) * k };
function wallShape(g, line, f, style) { // side view of one layer, its two ends following the section line
  const up = line.map(([o, k]) => [150 + o, f(k)(150)]), dn = line.slice().reverse().map(([o, k]) => [-150 - o, f(k)(-150)]), inner = (y) => zs.slice(3, -3).map((z) => [z, y(z)]); g.shape([...inner(f(0)), ...up, ...inner(f(1)).reverse(), ...dn], style);
}
const groundAt = (x, far) => { let y = null; for (let z = far ? -150 : 0; z <= (far ? 0 : 150); z += 1.5) if ((sole.reach(z, 1) ?? -99) >= x && (sole.reach(z, -1) ?? 99) <= x) { const q = z; if (y === null || (far ? q < y : q > y)) y = q; } return y ?? 0; }; // z of the nearest sole edge at x
function endOn(g, view) { // sole seen from the front or the back
  const far = view === 'back', [x0, x1] = far ? [-37.6, 39] : [-52.6, 55.3], xs = range(45, (i) => x0 + (x1 - x0) * i / 44), h = (x) => (far ? -x : x), low = (x) => Math.min(...range(100, (i) => (far ? -150 + i : i * 1.5)).filter((z) => (sole.reach(z, 1) ?? -99) >= x && (sole.reach(z, -1) ?? 99) <= x).map(sole.floor), 40), foot = (x) => { const y = low(x); return y > 39 ? 0 : y; };
  const line = (k, f = band.mid) => xs.map((x) => [h(x), f(k)(groundAt(x, far))]); g.shape([...xs.map((x) => [h(x), foot(x)]), ...line(1).reverse()], { f: 'mid', w: 1.6 }); g.shape([...xs.map((x) => [h(x), foot(x)]), ...line(1, band.gum).reverse()], { f: 'gum', w: 1.5 });
  g.line(line((D.stripe[0] + D.stripe[1]) / 2), { s: 'orange', w: 3, sil: false }); g.line(line(D.groove), { s: 'thread', w: 1.6, dash: '4 2.4', sil: false });
}

export default defineSheet({
  id: 'sneaker', title: '高筒球鞋「餘燼 85」', sub: '1980 年代籃球鞋風格的原創設計　·　左腳 EU 42　·　長 300 mm　·　最寬 108 mm　·　鞋領高 168 mm', unit: 'mm', grid: 20, layout: 'long', topAlong: 'z',
  bounds: { x: [-53, 56], y: [0, 194], z: [-150, 150] },
  palette: [
    { key: 'white', name: '鞋面 米白荔枝紋皮', hex: '#cbc3b1' }, { key: 'teal', name: '補強片 深青皮', hex: '#17555a' }, { key: 'orange', name: '火焰片、拉環、內裡 餘燼橘', hex: '#d5612a' },
    { key: 'mid', name: '中底 奶白', hex: '#dccfb0' }, { key: 'gum', name: '大底 生膠', hex: '#b9814a' }, { key: 'nylon', name: '鞋舌 沙色尼龍布', hex: '#b3a486' }, { key: 'thread', name: '縫線、鞋帶', hex: '#f8f2e2' }, { key: 'brass', name: '鞋眼 黃銅', hex: '#c9a25a' },
  ],
  notes: ['三個辨識點：厚墊高領、立起的鞋舌、厚邊牆包頭', '內側較直、鞋尖偏內：分得出左右腳', '裁片畫在側視圖上，再貼到同一個鞋楦曲面', '前掌翹起 12 mm，後跟倒角 3.8 mm', '花紋集中在火焰片與鞋帶，其餘留白'],
  views: {
    side(g) {
      const f = [], b = []; for (const t of T) { f.push([t.s[2] + t.n[2] * 1.5 + t.lean, t.s[1] + t.n[1] * 1.5]); b.push([t.s[2] - t.n[2] * t.th + t.lean, t.s[1] - t.n[1] * t.th]); }
      g.shape([...f, ...b.slice().reverse()], { f: 'nylon', w: 1.6 }); g.curve([...f.slice(1), b[b.length - 1]], { s: 'teal', w: 3.4, sil: false });
      piece(g, 'side', 'base', 'white', { lines: false });
      { // collar pad, standing proud of the last behind
        const hi = C.base[5].pts.map((p) => look.side(L.S(p))), lo = C.ankle[3].pts.map((p) => look.side(L.S([p[0], p[1] - 2]))), P = D.pad, back = [[-134.6 - P * 0.35, 167.4], [-133.4 - P * 0.8, 163], [-132.6 - P, 154], [-132.4 - P, 142], [-132.8 - P * 0.6, 132], [-133, 127.5]];
        g.shape([...hi, ...back, ...lo.slice().reverse()], { f: 'teal', w: 1.6 }); for (const [y, k] of [[143, 1], [153.5, 0.98]]) g.curve([[-132.4 - P * k, y], [-118, y - 3.5], [-98, y - 6.5]], { s: '#0b3538', w: 1.4, sil: false });
      }
      for (const [n, c] of [['ankle', 'white'], ['toeGuard', 'teal'], ['heelCounter', 'teal'], ['backStrip', 'teal'], ['flameM', 'orange'], ['eyestay', 'teal']]) piece(g, 'side', n, c);
      for (const p of F.perf) if (p[1] < 0) g.circle(...look.side(L.S(p)), D.perf.r, { f: '#5b564c', s: 'none', sil: false });
      F.eye.forEach((e, i, all) => { const u = e[0][0], s = L.S([u, 0]), n = L.frame([u, 0]).n; if (i < all.length - 1) g.line([[s[2] + n[2] * 0.5 + n[1] * 4.4, s[1] + n[1] * 0.5 - n[2] * 4.4], [s[2] + n[2] * 0.9 - n[1] * 4.4, s[1] + n[1] * 0.9 + n[2] * 4.4]], { s: 'thread', t: 2.6 }); const q = look.side(L.S(e[1])); g.circle(...q, D.eyelets.r + 1.2, { f: 'brass', w: 1, sil: false }); g.circle(...q, D.eyelets.r * 0.6, { f: '#6b4c1c', s: 'none', sil: false }); });
      { const [a, z] = D.tab.y; g.blob([[-138.4, a], [-140.6, a + 12], [-142.4, 160], [-142.8, z - 8], [-140, z - 1.6], [-134.5, z], [-129.2, z - 2.6], [-127.4, z - 9], [-127.6, 166], [-129.8, 166], [-129.8, z - 9], [-131.4, z - 4], [-135, z - 2.8], [-138.6, z - 5], [-139.6, z - 12], [-139.6, 160], [-138.6, a + 12]], { f: 'orange', w: 1.3 }); }
      bow(g, 'side');
      wallShape(g, D.gumLine, band.gum, { f: 'gum', w: 1.5 }); wallShape(g, D.midLine, band.mid, { f: 'mid', w: 1.6 });
      const w = (f) => zs.map((z) => [z, f(z)]); g.line(w(band.mid((D.stripe[0] + D.stripe[1]) / 2)), { s: 'orange', w: 3, sil: false }); g.line(w(band.mid(D.groove)), { s: '#b9ae95', w: 2.6, sil: false }); g.line(w(band.mid(D.groove)), { s: 'thread', w: 1.5, dash: '4 2.4', sil: false });
      for (let z = 96; z < 149; z += 3) g.line([[z, band.mid(0.38)(z)], [z, band.mid(0.68)(z)]], { s: '#b9ae95', w: 1, sil: false });
      for (let z = -146; z < 146; z += D.chevron.pitch) g.line([[z, sole.floor(z)], [z + 1.6, sole.floor(z) + D.tread]], { s: '#7d5128', w: 1, sil: false });
      g.dim([-150, 0], [150, 0], '300', -17).dim([-150, 0], [-150, 194], '194', 20).dim([146, 62], [146, 0], '鞋頭 62', 14).note([-21, 190], [16, 200], '鞋舌').note([22, 52], [62, 140], '火焰片').note([-100, 145], [-92, 200], '厚墊鞋領').note([-141, 170], [-150, 212], '拉環').note([103, 62], [96, 106], '透氣孔').note([118, 44], [128, 84], '包頭片');
    },
    front(g) {
      g.rect(-D.tab.w / 2, 158, D.tab.w / 2, D.tab.y[1], { f: 'orange' }, 2);
      g.shape(hull(0.62, L.onHeel(168), 'front', 96, puff(0.7)).filter(([, y]) => y < 170), { f: 'teal', w: 1.6 }); g.ellipse(0, 163, 31, 6, { f: '#7c3516', w: 1.2, sil: false });
      g.shape(hull(0.02, L.onRidge(126), 'front'), { f: 'white', w: 1.6 });
      piece(g, 'front', 'flameL', 'orange', { lines: false }); piece(g, 'front', 'flameM', 'orange', { lines: false });
      const e = T.slice(2); g.shape([...e.map((t) => [t.s[0] + t.h * 0.94, t.s[1] - t.lean * 0.2]), ...e.slice().reverse().map((t) => [t.s[0] - t.h * 0.94, t.s[1] - t.lean * 0.2])], { f: 'nylon', s: 'teal', w: 3.4 });
      piece(g, 'front', 'eyestay', 'teal');
      const y = L.S([L.along(F.vamp, D.label.up), 0])[1]; g.rect(-D.label.w / 2, y - D.label.h / 2, D.label.w / 2, y + D.label.h / 2, { f: 'orange', sil: false }, 2); flameMark(g, 0, y - 9.5, 19, 'thread');
      laces(g, 'front'); piece(g, 'front', 'toeGuard', 'teal'); for (const p of F.perf) g.circle(...look.front(L.S(p)), D.perf.r, { f: '#5b564c', s: 'none', sil: false });
      endOn(g, 'front'); for (let x = -46; x < 44; x += 3.1) { const z = groundAt(x); if (z > 100) g.line([[x, band.mid(0.38)(z)], [x, band.mid(0.68)(z)]], { s: '#b9ae95', w: 1, sil: false }); }
      bow(g, 'front'); g.dim([-52.6, 0], [55.3, 0], '108', -17);
    },
    top(g) {
      g.shape(sole.pts.map(([x, z]) => [z, x]), { f: 'mid', w: 1.8 });
      const rim = (s) => { const w = new Map(); for (let i = 0; i <= 400; i++) { const u = i / 400, q = L.S([u, s * L.brim(u, s)]), k = Math.round(q[2] / 3); if (q[1] > 172) break; if (!w.has(k) || w.get(k) * s < q[0] * s) w.set(k, q[0]); } const side = [...w].map(([k, x]) => [k * 3, x]).sort((a, b) => a[0] - b[0]).filter(([z]) => z < 100 && z > -146), toe = range(24, (i) => look.top(L.S([0.012, s * L.brim(0.012, s) * (1 - i / 24)]))); return [...side, ...toe]; };
      g.shape([[-147, 0.6], ...rim(1), ...rim(-1).reverse()], { f: 'white', w: 1.5 });
      for (const [n, c, l] of [['flameL', 'orange', false], ['flameM', 'orange', false], ['heelCounter', 'teal', false], ['toeGuard', 'teal', true]]) piece(g, 'top', n, c, { lines: l });
      const ring = [...C.base[2].pts, ...C.base[5].pts].map((p) => L.S(p)), grow = (k) => ring.map((s) => [-86 + (s[2] + 86) * k, s[0] * k]);
      g.shape(grow(1.12), { f: 'teal', w: 1.6 }); g.shape(grow(0.8), { f: 'orange', w: 1.4, sil: false }); g.shape(grow(0.62), { f: '#1d5f62', s: 'none', sil: false }); flameMark(g, -101, 0, 28, 'thread', -90);
      const e = T.map((t) => [t.h * 0.94, t.s[2] + t.lean, t.s[0]]); g.shape([...e.map(([h, z, x]) => [z, x + h]), ...e.slice().reverse().map(([h, z, x]) => [z, x - h])], { f: 'nylon', s: 'teal', w: 3.4 });
      piece(g, 'top', 'eyestay', 'teal'); laces(g, 'top'); bow(g, 'top'); g.rect(-142.6, -D.tab.w / 2, -127.6, D.tab.w / 2, { f: 'orange' }, 2);
      for (const p of F.perf) g.circle(...look.top(L.S(p)), D.perf.r, { f: '#5b564c', s: 'none', sil: false });
      g.dim([-150, -52.6], [150, -52.6], '300', -22).note([70, 55], [44, 70], '外側（小趾側）').note([40, -44], [8, -62], '內側較直').note([147, -11], [112, -62], '鞋尖偏內 12');
    },
    back(g) {
      g.shape(hull(0.42, L.onHeel(168), 'back', 20).filter(([, y]) => y < 150), { f: 'white', w: 1.6 });
      g.shape(hull(0.62, L.onHeel(168), 'back', 126, puff(0.8)).filter(([, y]) => y < 170), { f: 'teal', w: 1.6 }); for (const y of [142, 153]) g.curve([[-37, y - 7], [-22, y - 2], [0, y], [22, y - 2], [37, y - 7]], { s: '#0b3538', w: 1.4, sil: false });
      piece(g, 'back', 'ankle', 'white'); piece(g, 'back', 'heelCounter', 'teal'); piece(g, 'back', 'backStrip', 'teal'); flameMark(g, 0, D.heelMark.y, D.heelMark.h, 'orange'); g.rect(-D.tab.w / 2, D.tab.y[0], D.tab.w / 2, D.tab.y[1], { f: 'orange' }, 2); g.line([[-6, D.tab.y[0] + 3], [6, D.tab.y[0] + 3]], { s: 'thread', w: 1, dash: '3 2' });
      const e = T.slice(5); g.shape([...e.map((t) => [t.h * 0.94, t.s[1] + 0.5]), ...e.slice().reverse().map((t) => [-t.h * 0.94, t.s[1] + 0.5]), [-31, 170], [31, 170]], { f: 'nylon', s: 'teal', w: 3 }); g.rect(-D.tab.w / 2, 168, D.tab.w / 2, D.tab.y[1], { f: 'orange' }, 2);
      endOn(g, 'back'); outsole(g); g.dim([-39, 0], [37.6, 0], '後跟 77', -17).dim([39, 0], [39, 168], '鞋領 168', -12);
    },
  },
});

/** The underside at half scale, in the free corner of the sheet: herringbone, turning circle, flex line. */
function outsole(g) {
  g.at(-16, -92, { scale: 0.5 }, (q) => {
    const P = sole.pts.map(([x, z]) => [z, -x]), H = D.chevron, inside = (z, x, m) => { const a = sole.reach(z, 1), b = sole.reach(z, -1); return a !== null && b !== null && x < a - m && x > b + m && Math.abs(z) < 150 - m; };
    q.shape(P, { f: 'gum', w: 1.6 }); const c = D.pivot;
    for (let z = -152; z < 156; z += H.pitch) { let run = []; const cut = () => { if (run.length > 1) q.line(run, { s: '#6f451d', w: 1.8 }); run = []; }; for (let x = -54; x <= 56; x += H.wave / 4) { const k = Math.abs(((x / H.wave) % 1 + 1) % 1 - 0.5) * 2, zz = z + H.amp * k; if (inside(zz, x, 6) && Math.hypot(x - c.x, zz - c.z) > c.r + 2) run.push([zz, -x]); else cut(); } cut(); }
    for (let r = c.r; r > 3; r -= 5.2) q.circle(c.z, -c.x, r, { s: '#6f451d', w: 1.8 }); q.circle(c.z, -c.x, 3, { f: 'orange', w: 1 });
  });
  if (g.mode === 'color') g.note([-10, -118], [-30, -134], '大底：轉向圓＋人字紋（1:2）');
}
