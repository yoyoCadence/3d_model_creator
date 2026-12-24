// 滾珠軌道 — three-view sheet. Drawn before the model. D holds every number; track.js turns the points into curves, and the drawing,
// the wires (frame.js), the physics (machine.js) and the model all use those same curves.
import { defineSheet } from '../../kit/sheet.js';
import { buildTracks, BALL, WIRE } from './track.js';
import { buildFrame, rodPoints, hoopLine, stopLine, guardLines } from './frame.js';

export const D = {
  balls: 12, lead: 10, beat: 2,                                                          // twelve balls, one taken by the lift every two seconds: 24 s for a full round
  friction: { mu: 0.015, drag: 0.02 },
  base: { w: 420, d: 238, z: -11, h: 34, foot: 6, plate: [128, 10.5] },
  lift: { x: -150, z: 5, az: 55, d: 22, foot: 57, top: 388, pitch: 56.5, wireR: 20, wire: 1.6, flareR: 25.2, flare: 18, shaft: 4, pillar: 32, pillars: [150, 235, 325], bridge: 400, crank: 34, rings: [128, 214, 344, 374] }, // az: the side where the ball rides, degrees from +x to +z
  top: [[-118, 387, 42], [-96, 385.6, 48], [-50, 383, 49], [0, 380.4, 49], [30, 378.8, 47], [49, 377.6, 37], [58, 376.8, 23], [60, 376.3, 10]],
  switch: { x: 60, y: 350, z: 0, in: 9.5, out: 27, high: 13, fin: 18, droop: 8, tilt: 18, inertia: 700, top: 2.2, bias: 4 },
  a1: [[91, 349.5, 0], [105, 348.6, -0.5], [122, 347.6, -2.5]],
  funnel: { x: 135, z: -55, r: 50, y: 341, slope: 0.35, fall: 1.375, neck: 7, exit: 252, mu: 0.02, rim: 60, rimY: 337.8 },
  b1: {
    drop: [[29, 349.5, 0], [16, 348, 1], [4, 342, 5], [-8, 328, 11], [-20, 306, 17], [-30, 282, 23], [-40, 258, 29], [-50, 244, 32]],
    loop: [-62, 240, 33], shape: { big: 44, small: 26, shift: 18 },
    orbit: { r: 46, y1: 329.5 }, back: [[-130, 330.5, -44], [-105, 330.5, -51], [-70, 329.8, -55], [-20, 328.3, -55], [30, 326.6, -55], [58, 325.4, -55]],
  },
  zig: [{ hook: [78, 306, -55], r: 20, line: [[43, 302.5, -55], [8, 299, -55]] }, { hook: [-14, 280, -55], r: 20, line: [[22, 276.5, -55], [58, 273, -55]] }, { hook: [80, 254, -55], r: 20, line: [[44, 250.5, -55], [8, 247, -55]] },
    { hook: [-14, 228, -55], r: 20, line: [[30, 229, -55], [70, 230.6, -55], [98, 231.2, -55], [116, 230.4, -55], [130, 227.6, -55]] }],
  c: { x: 143, z: -1.5, r: 53.5, y0: 225, y1: 221.4, end: [[135, 221.2, 52], [128, 221.1, 52]] },
  bars: { x: 114, y: 201, z: 52, pitch: 24, drop: 13.2, count: 8, wide: 17, thick: 5, bounce: 0.55, long: [41, 66], notes: [2093, 1760, 1568, 1396.9, 1318.5, 1174.7, 1046.5, 784] },
  beam: { x: -66, y: 87, z: 52, near: 6, high: 11.5, fall: 4, stop: 50, long: 54, free: 13, tip: 24, weight: 3.3, cx: 34, cy: 4, inertia: 6600, stand: 13.5, disc: [7.6, 21] },
  stopper: { x: -130.4, y: 95, z: 70 },
  ret: { start: [[-120, 69.5, 52], [-128, 66.4, 52], [-139, 64.8, 52]], r0: 46, r1: 42, y0: 64, y1: 58.2, bank: 230 },
  gate: { back: 9.5, up: 11, knob: 147 }, tie: 17,
  start: 1205 / 120, turned: 0.0208, tilted: 18.0, still: [[-137.4, 338.2, 23], [-137.4, 281.7, 23], [-137.4, 225.2, 23], [-137.4, 168.7, 23], [-137.4, 112.2, 23], [-137.4, 57, 23], [-122, 95, 52], [-108, 96, 52], [50.7, 191.1, 52], [125.3, 313.4, -44.2], [-66.9, 307.6, 43], [-130.4, 387.9, 32.2]], // where the balls stand in the drawing and at the start of the table
  frame: {
    orbit: [[150, 495], [235, 556], [325, 628]],                                // arms from the lift's pillars to the climbing track: [pillar, place]
    masts: [{ x: 14, z: -86, bend: 318, over: [[13, 354, -66], [10, 365.5, -20], [8, 368, 24], [7.5, 369.7, 49]], arms: [['b1', 14], ['z2', 16], ['z3', 14], ['z4', 16], ['c', 14]] },
      { x: 74, z: -92, bend: 312, over: [[73, 342, -78], [66, 351, -44], [60, 350, -12]], arms: [['b1', 52], ['z2', 72], ['z3', 52], ['z4', 74], ['c', 74]] }],
    posts: [['b1', 372, -93, 34], ['b1', 172, -74, 30], ['b1', 92, -12, 2], ['c', 236, 194, -31], ['c', 300, 193, 34], ['c', 350, 146, 52]],
    low: [14, 62, 108, 154, 200, 244], funnel: [{ at: -35, x: 189, z: -96 }, { at: -118, x: 104, z: -117 }],
  },
};

/** Moulding of the base: [offset from the edge, height], bottom to top. */
export const baseProfile = [[0, 6], [0, 10], [-0.8, 12], [-3.6, 13.2], [-5, 14.6], [-5, 28.4], [-5.8, 30.8], [-8, 33], [-11, 34]];
export const tracks = buildTracks(D), frame = buildFrame(D, tracks);

const RAD = Math.PI / 180, TAU = Math.PI * 2, range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
/** The inside of the funnel, [radius, height] from the rim down: the ball's path pushed out by one ball radius. */
export function funnelProfile() {
  const F = D.funnel, k = F.fall - 1, out = [[F.rim + 1.5, F.rimY + 1.2]];
  for (let i = 0; i <= 26; i++) { const r = F.r + 3 - (F.r + 3 - F.neck - 0.8) * (i / 26) ** 0.8, m = F.slope * (F.r / r) ** F.fall, q = Math.sqrt(1 + m * m), y = F.y - F.slope * F.r / k * ((F.r / r) ** k - 1); out.push([r + BALL * m / q, y - BALL / q]); }
  const e = out[out.length - 1]; for (let i = 1; i <= 7; i++) { const u = i / 7; out.push([e[0] + (9.6 - e[0]) * Math.min(1, u * 1.6) ** 0.7, e[1] + (F.exit - 2 - e[1]) * u]); } return even(out, 27);
}
/** Points at even distances: the rings of the funnel. */
function even(P, n) { const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); let j = 0; return range(n, (i) => { const s = L[L.length - 1] * i / (n - 1); while (j < P.length - 2 && L[j + 1] < s) j++; const t = (s - L[j]) / (L[j + 1] - L[j]); return [P[j][0] + (P[j + 1][0] - P[j][0]) * t, P[j][1] + (P[j + 1][1] - P[j][1]) * t]; }); }
/** Helix of the lift: angle and height; turned by the crank it lifts the ball at D.lift.az. */
export const helix = (y0, y1, step = 10) => { const S = D.lift, turns = (y1 - y0) / S.pitch, n = Math.round(turns * 360 / step); return range(n + 1, (i) => [i / n * turns * TAU, y0 + (y1 - y0) * i / n]); };

// ---------------------------------------------------------------- one painter for all three views: every wire is a 3D line, sorted by depth
const VIEW = { front: [(p) => [p[0], p[1]], (p) => p[2]], side: [(p) => [p[2], p[1]], (p) => -p[0]], top: [(p) => [p[0], -p[2]], (p) => p[1]] };
const every = (P, k) => P.filter((_, i) => i % k === 0 || i === P.length - 1);
function draw(g, view) {
  const [to, depth] = VIEW[view], S = D.lift, B = D.base, list = [], put = (d, fn) => list.push([d, fn]), wire = (pts, t, f, w = 0) => { for (let i = 0; i < pts.length - 1; i += 12) { const c = pts.slice(i, i + 13); put(c.reduce((s, p) => s + depth(p), 0) / c.length + w, () => { g.line(c.map(to), { s: 'ink', t: t + 0.7, sil: false }); g.line(c.map(to), { s: f, t }); }); } };
  for (const r of frame.rods) wire(rodPoints(r, 8), r.r * 2, 'iron');
  for (const r of frame.rails) wire(tracks[r.track].rail(r.side, r.a, r.b, 5), WIRE * 2, 'brass');
  for (const t of frame.ties) { const T = tracks[t.track], p = T.p(t.s), n = T.n_(t.s), b = T.B[Math.round(t.s / T.step)] ?? T.B[T.n - 1], e = (h, o) => [0, 1, 2].map((k) => p[k] - n[k] * o + b[k] * h); wire([e(-4.8, 7.6), e(-3, 9.4), e(0, 10), e(3, 9.4), e(4.8, 7.6)], 1.6, 'brass'); }
  // funnel
  const F = D.funnel; funnelProfile().forEach(([r, y], i) => { const ring = range(37, (k) => [F.x + r * Math.cos(k / 36 * TAU), y, F.z + r * Math.sin(k / 36 * TAU)]); wire(ring, i ? 1.6 : 3, i ? 'steel' : 'brass'); });
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.42; wire(funnelProfile().map(([r, y]) => [F.x + (r + 1.6) * Math.cos(a), y - 0.6, F.z + (r + 1.6) * Math.sin(a)]), 1.9, 'brass'); } if (view !== 'top') put(depth([F.x, 0, F.z + (view === 'front' ? 12 : 0)]), () => { const q = to([F.x, 0, F.z]); g.rect(q[0] - 12.4, F.exit - 3, q[0] + 12.4, F.exit + 2, { f: 'brass' }, 0.6); });
  // lift: shaft, helix, rings, bridge, crank
  wire([[S.x, B.h, S.z], [S.x, 200, S.z], [S.x, S.bridge + 14, S.z]], S.shaft * 2, 'steel');
  const y0 = S.foot - 12, y1 = S.top - 8; wire(helix(y0, y1).map(([a, y]) => { const q = -a + S.az * RAD + D.turned * TAU, R = y > y1 - S.flare ? S.wireR + (S.flareR - S.wireR) * ((y - y1 + S.flare) / S.flare) : S.wireR; return [S.x + R * Math.cos(q), y, S.z + R * Math.sin(q)]; }), S.wire * 2, 'brass');
  for (const y of S.rings) wire(range(37, (k) => [S.x + S.pillar * Math.cos(k / 36 * TAU), y, S.z + S.pillar * Math.sin(k / 36 * TAU)]), 2.4, 'iron');
  const c = to([S.x, 0, S.z]), solid = (p, fn) => put(depth(p), fn);
  solid([S.x, S.bridge, S.z], () => { if (view === 'top') { g.circle(c[0], c[1], 13, { f: 'brass' }); return; } g.rect(c[0] - 37, S.bridge - 2.4, c[0] + 37, S.bridge + 3.2, { f: 'iron' }, 2); g.rect(c[0] - 13, S.bridge + 3, c[0] + 13, S.bridge + 8, { f: 'brass' }, 1); });
  const arm1 = (r, y) => [S.x + r * Math.cos(D.turned * TAU), y, S.z + r * Math.sin(D.turned * TAU)]; wire([arm1(0, S.bridge + 13.5), arm1(S.crank / 2, S.bridge + 14.4), arm1(S.crank, S.bridge + 13)], view === 'top' ? 8 : 4, 'brass', 40);
  solid([S.x, B.h, S.z + 14], () => (view === 'top' ? null : g.rect(c[0] - 16.2, B.h, c[0] + 16.2, S.foot - 3.2, { f: 'brass' }, 1.5))); solid([S.x, S.bridge + 1, S.z], () => (view === 'top' ? null : g.shape([[-7.4, S.bridge + 8], [7.4, S.bridge + 8], [7.4, S.bridge + 14], [5.2, S.bridge + 17.4], [5.2, S.bridge + 19.4], [-5.2, S.bridge + 19.4], [-5.2, S.bridge + 17.4], [-7.4, S.bridge + 14]].map(([x, y]) => [c[0] + x, y]), { f: 'brass' })));
  solid(add3(arm1(S.crank, S.bridge + 60), 60), () => { const k = to(arm1(S.crank, S.bridge + 15.3)); view === 'top' ? g.circle(k[0], k[1], 7.5, { f: 'walnut' }) : g.blob([[k[0] - 5, k[1]], [k[0] + 5, k[1]], [k[0] + 8, k[1] + 12], [k[0] + 5, k[1] + 20], [k[0], k[1] + 21.5], [k[0] - 5, k[1] + 20], [k[0] - 8, k[1] + 12]], { f: 'walnut' }); });
  // switch
  const W = D.switch, arm = (x, y) => { const a = D.tilted * RAD; return [W.x + x * Math.cos(a) - y * Math.sin(a), W.y + x * Math.sin(a) + y * Math.cos(a), W.z]; };
  for (const z of [-4.5, 4.5]) wire([[-W.out - 2, 3.2], [-W.in, 5.8], [0, 6.2], [W.in, 5.8], [W.out + 2, 3.2]].map(([x, y]) => add3(arm(x, y), z)), 2.4, 'brass', 3); wire([[0, 0], [0, 9], [0, W.fin]].map(([x, y]) => arm(x, y)), view === 'side' ? 11 : 2.4, 'steel', 4); wire([[W.x, W.y, W.z - 14], [W.x, W.y, W.z], [W.x, W.y, W.z + 17]], 4.6, 'iron', 5); wire(rodPoints({ pts: hoopLine(W) }), 2.2, 'iron'); wire(rodPoints({ pts: stopLine(W) }), 2.2, 'iron'); for (const k of [-1, 1]) { const U2 = guardLines(D.bars, k); wire(rodPoints({ pts: U2.rail }), 1.8, 'brass'); for (const q of U2.posts) wire(rodPoints({ pts: q }), 1.6, 'brass'); } wire([[W.x, W.y, W.z + 13], [W.x, W.y - 12, W.z + 14], [W.x, W.y - 21, W.z + 14.4]], 2.4, 'brass', 6); wire([[W.x, W.y - 20.5, W.z + 14.4], [W.x, W.y - 24, W.z + 14.4], [W.x, W.y - 28, W.z + 14.4]], 6, 'walnut', 7);
  // bars and beam
  const A = D.bars; for (let i = 0; i < A.count; i++) { const x = A.x - A.pitch * i, y = A.y - A.drop * i, L = A.long[0] + (A.long[1] - A.long[0]) * i / (A.count - 1); solid([x, y, A.z], () => { const w = A.wide / 2, l = L / 2; view === 'front' ? g.rect(x - w, y - A.thick, x + w, y, { f: 'steel' }, 1.2) : view === 'side' ? g.rect(A.z - l, y - A.thick, A.z + l, y, { f: 'steel' }, 1.2) : g.rect(x - w, -A.z - l, x + w, -A.z + l, { f: 'steel' }, 1.2); }); }
  const E = D.beam, sl = Math.tan(E.fall * RAD); for (const z of [-4.5, 4.5]) wire([[E.x + 6, E.y + 1.5, E.z + z], [E.x + 2, E.y + 4.4, E.z + z], [E.x - 30, E.y + E.high - 6.85 - 24 * sl, E.z + z], [E.x - E.long - 6, E.y + E.high - 6.85 - E.long * sl, E.z + z]], 2.4, 'brass', 8);
  wire([[E.x, E.y, E.z], [E.x + 14, E.y + 2.6, E.z], [E.x + E.cx, E.y + E.cy, E.z]], 3.4, 'brass'); solid([E.x + E.cx, E.y, E.z + 9], () => { const q = to([E.x + E.cx, E.y + E.cy, E.z]); view === 'front' ? g.circle(q[0], q[1], E.disc[0], { f: 'brass' }) : g.rect(q[0] - (view === 'side' ? E.disc[1] / 2 : E.disc[0]), q[1] - (view === 'side' ? E.disc[0] : E.disc[1] / 2), q[0] + (view === 'side' ? E.disc[1] / 2 : E.disc[0]), q[1] + (view === 'side' ? E.disc[0] : E.disc[1] / 2), { f: 'brass' }, 1); });
  // gate
  const G2 = gateAt(); wire([[G2[0], S.foot + 10, G2[2]], [G2[0], 90, G2[2]], [G2[0], 140, G2[2]]], 2.2, 'steel', 8); solid([G2[0], D.gate.knob, G2[2] + 9], () => { const q = to([G2[0], D.gate.knob, G2[2]]); g.circle(q[0], q[1], 6, { f: 'walnut' }); });
  for (const p of D.still) solid(p, () => { const q = to(p); g.circle(q[0], q[1], BALL, { f: 'ball', w: 1.2 }); g.ellipse(q[0] - 2, q[1] + 2.4, 1.8, 1.3, { f: '#ffffff', s: 'none', sil: false }, 40); });
  // base first, then everything from far to near
  if (view === 'top') { g.rect(-B.w / 2, -B.z - B.d / 2, B.w / 2, -B.z + B.d / 2, { f: 'walnutDark' }, 14); g.rect(-B.w / 2 + 9, -B.z - B.d / 2 + 9, B.w / 2 - 9, -B.z + B.d / 2 - 9, { f: 'walnut', sil: false }, 9); for (const y of [-92, -60, -22, 18, 52, 88]) g.curve([[-198, y], [-80, y + 6], [60, y - 5], [198, y + 3]], { s: '#6a4026', w: 1 }); }
  else g.at(view === 'front' ? 0 : B.z, 0, {}, () => {
    const w = view === 'front' ? B.w / 2 : B.d / 2; for (const k of [-1, 1]) g.rect(k * (w - 44), 0, k * (w - 22), B.foot, { f: 'brass' }, 2);
    g.shape([...baseProfile.map(([o, y]) => [w + o, y]), ...baseProfile.slice().reverse().map(([o, y]) => [-w - o, y])], { f: 'walnut' }); g.line([[-w + 5, 14.6], [w - 5, 14.6]], { s: 'walnutDark', w: 1.4 }); g.line([[-w + 6, 30.8], [w - 6, 30.8]], { s: 'walnutDark', w: 1.2 });
    if (view === 'front') g.rect(-B.plate[0] / 2, 21.5 - B.plate[1] / 2, B.plate[0] / 2, 21.5 + B.plate[1] / 2, { f: 'brass' }, 2);
  });
  for (const f of frame.feet) solid([f.x, B.h, f.z], () => { const q = to([f.x, B.h, f.z]); view === 'top' ? g.circle(q[0], q[1], 4.7, { f: 'brass' }) : g.shape([[-4.7, 0], [4.7, 0], [4.7, 1.2], [2.9, 2.3], [2.6, 4.4], [-2.6, 4.4], [-2.9, 2.3], [-4.7, 1.2]].map(([x, y]) => [q[0] + x, B.h + y]), { f: 'brass' }); });
  list.sort((a, b) => a[0] - b[0]).forEach(([, fn]) => fn());
}
const add3 = (p, z) => [p[0], p[1], p[2] + z];
/** Where the pin of the gate comes down. */
export const gateAt = () => tracks.ret.p(tracks.ret.length - D.gate.back);

export default defineSheet({
  id: 'marble', title: '滾珠軌道', sub: '桌上型滾珠動態雕塑　·　寬 420　深 238　高 436 mm　·　鋼珠 Ø14 mm × 12　·　一圈 24 秒', unit: 'mm', grid: 50, layout: 'tall',
  bounds: { x: [-210, 210], y: [0, 436], z: [-130, 108] },
  palette: [{ key: 'brass', name: '軌道、螺旋、銅件', hex: '#c9973f' }, { key: 'iron', name: '立桿與支臂 黑鐵', hex: '#3a3f45' }, { key: 'steel', name: '音條、漏斗圈、軸 不鏽鋼', hex: '#b4bbc2' }, { key: 'ball', name: '鋼珠', hex: '#dfe4e9' }, { key: 'walnut', name: '胡桃木', hex: '#7d4c2c' }, { key: 'walnutDark', name: '胡桃木 線腳', hex: '#53301a' }, { key: 'ink', name: '輪廓線', hex: '#1d2733' }],
  notes: ['彎道的傾斜由速度算出來，不是手調', '曲線是「球心」走的路；兩條軌由球心往受力方向退 6.85 mm 得到', '一對銅線從左下彎到頂端：先當升降機的導桿，再當第一段軌道', '每 2 秒送上一顆；岔口輪流送左（環圈、折返坡）與右（漏斗）', '斜樑兩顆不動，第三顆才翻；十二顆剛好繞一圈', '直桿都在球路之外至少 0.5 mm，由程式量過'],
  views: {
    front(g) { draw(g, 'front'); g.dim([-210, 0], [210, 0], '420', -26).dim([-210, 0], [-210, 436], '436', 20).note([-116, 424], [-70, 444], '曲柄').note([-60, 385], [-30, 420], '導桿接第一段軌道').note([60, 366], [92, 408], '翻板岔口').note([188, 340], [170, 380], '漩渦漏斗').note([-40, 300], [-20, 392], '環圈').note([97, 318], [226, 296], '折返坡').note([194, 222], [226, 250], '慢彎').note([114, 201], [226, 180], '八音條').note([-104, 88], [20, 82], '三顆才翻的斜樑').note([-108, 52], [20, 50], '排隊的回程'); },
    side(g) { draw(g, 'side'); g.dim([-130, 0], [108, 0], '238', -26).note([34, 147], [112, 160], '擋珠銷').note([74, 113], [112, 92], '音條'); },
    top(g) { draw(g, 'top'); g.dim([-150, -108], [135, -108], '升降機軸到漏斗 285', -20); },
  },
});
