// 彈簧式安全閥 — sheet of a 2J3 spring-loaded pressure safety valve with balanced bellows, on the nozzle of a small vessel. Drawn before the model.
// D is the only place where sizes live. Heights inside the valve are measured from the inlet gasket face; D.y0 is how high that face stands.
// Turned parts are closed half profiles [r, y]: the section drawing mirrors them, the lathes of model.js turn them, check.mjs measures them.
import { defineSheet } from '../../kit/sheet.js';
import { flangeDim, PIPE } from '../../kit/eng.js';
import { P, SPRING, COMPRESSION, ringGap } from './physics.js';

const LIP = 111, SEAT = 113, SPRING0 = 243.1, SEATED = SPRING0 + P.free - COMPRESSION; // under side of the disc holder; seat; lower and upper spring seat with the bolt as the shop left it
export const D = {
  y0: 158, A: 136.5, B: 123.8, seat: SEAT, lip: LIP, spring0: SPRING0, springTop: SEATED, gasket: 3.2,
  inlet: { ...flangeDim(2, 300), y: [11.15, 33], nozzle: 11 }, outlet: { ...flangeDim(3, 150), bore: 77.9 },
  // ---- casting, see cast.js
  body: { neck: 44, bowl: [4, 131, 61, 58, 60], tube: 47.5, top: [79, 183, 204], bc: 66, studs: 6, hole: 7.4, cavity: [45, 78, 184], ledge: [53, 184], bore: 31.05, wall: 183,
    pin: { y: 91.5, r: 13, x: 68 }, drain: { y: 85, r: 15.5, out: 73, turn: 32 } },
  bonnet: { r: 79, y: [205.6, 224], barrel: 50, inside: 41, roof: [350, 372], top: [46, 391, 403.2], out: [[50, 344], [47, 362], [34, 378], [28, 383], [28, 385], [33, 391]], hollow: [[41, 350], [33, 366], [22, 372]], thread: 14.2, vent: { y: 262, r: 15.5, x: 62 } },
  // ---- trim
  nozzle: [[24.65, 0], [45.5, 0], [46.05, 0.6], [46.05, 11], [30.8, 11], [30.8, 76], [30, 77], [25, 77], [25, 105], [20.6, 109.4], [19.87, 110.3], [19.87, SEAT], [18.16, SEAT], [P.bore / 2, 112.1], [P.bore / 2, 86], [18.3, 70], [20.6, 45], [23.4, 20], [24.65, 7]],
  ring: [[25.15, -26], [31.4, -26], [32, -25.4], [32, -14], [30, -11.5], [30, -0.4], [29.6, 0], [28.4, 0], [25.9, -4.2], [25.15, -5]], // heights from its top edge, which stands LIP − gap high
  slot: { r: 28.8, y: [-26, -14.6], w: 4 },
  disc: [[0, 114.3], [17.2, 114.3], [17.8, SEAT + 0.12], [20.5, SEAT + 0.12], [21, 113.7], [21, 118.7], [20.1, 118.7], [20.1, 120.5], [21, 120.5], [21, 123], [0, 123]],
  clip: [[20.2, 118.85], [22.1, 118.85], [22.1, 120.35], [20.2, 120.35]],
  holder: [[0, 123.15], [21.15, 123.15], [21.15, 120.55], [22.2, 120.55], [22.2, 118.65], [21.15, 118.65], [21.15, 117.4], [27.4, 115.7], [28.5, 114.6], [28.5, LIP], [31.2, LIP], [31.7, LIP + 0.5], [31.7, 121], [29.5, 125], [24, 128], [15, 129.2], [15, 154.5], [12.6, 154.5], [12.6, 214.5], [12.1, 215], [9.8, 215], [9.8, 138.5], [9.3, 136], [8, 133.6], [6, 131.9], [3.2, 130.75], [0, 130.4]],
  tail: [[15.1, 133.5], [21.5, 133.5], [22, 134], [22, 140.6], [15.1, 140.6]],
  bellows: { r0: 16.3, r1: 21.75, y0: 140.7, y1: 185.6, turns: 9, t: 0.55, flange: [[16.3, 185.6], [52.7, 185.6], [52.7, 189.6], [16.3, 189.6]] },
  gaskets: [[[45.5, 184.1], [52.6, 184.1], [52.6, 185.5], [45.5, 185.5]], [[44, 189.7], [52.6, 189.7], [52.6, 191.1], [44, 191.1]], [[43, 204.1], [56.5, 204.1], [56.5, 205.5], [43, 205.5]]],
  guide: [[12.71, 164], [15.4, 164], [15.4, 191.2], [52.7, 191.2], [52.7, 204], [24, 204], [20.5, 207], [20.5, 215.5], [20, 216], [12.71, 216]],
  spindle: [[0, 130.55], [2.6, 130.95], [4.8, 132.05], [6.5, 133.75], [7.6, 135.9], [8, 138.4], [8, 222], [12.6, 225.5], [12.6, 232], [8, 232], [8, 441], [6, 443.5], [6, 496.2], [5.2, 497], [0, 497]],
  low: [[8.3, 232.15], [16, 232.15], [36.9, 238.6], [37.4, 239.2], [37.4, SPRING0 - 0.1], [25.4, SPRING0 - 0.1], [25, 248.4], [24, 249.4], [8.3, 249.4]],
  // from here on heights count from the upper spring seat, because these pieces travel with the bolt
  up: [[8.8, -7.4], [24, -7.4], [25, -6.4], [25.4, 0.1], [37.4, 0.1], [37.4, 4], [36.9, 4.6], [17.5, 12.6], [14.6, 13], [9.6, 7.9], [8.8, 7.6]],
  bolt: { bottom: [[8.6, 8.4], [9.8, 8.7], [13.1, 12.2], [14, 15]], r: 14, bore: 8.6, y1: 72, hex: [24, 72, 88] },
  lock: { af: 41, y: [403.35, 417] },
  // ---- cap, lever, plug, gag (heights from the inlet face again)
  cap: [[25.2, 404.5], [45.4, 404.5], [46, 405.1], [46, 413], [45, 414], [33.5, 414], [31.4, 416], [31.4, 427], [33, 433], [38, 441], [38, 491], [35.5, 500], [28, 507.4], [19.6, 510.2], [18.2, 511.6], [18.2, 523], [17.2, 524], [8.1, 524], [8.1, 506], [22, 504.4], [29, 498.6], [31.5, 490], [31.5, 444.5], [25.2, 431.5]],
  capGasket: [[25.6, 403.3], [36, 403.3], [36, 404.4], [25.6, 404.4]], capScrews: { r: 40, n: 4, d: 7 },
  release: { af: 22, y: [474, 485], lock: [485.2, 491] },
  shaft: { y: 468.4 - 0, z: -P.fork, r: 5.5, x: [-82, 28], box: [13, -54], gland: [24, -54.2, -64], lever: [-79, -70] },
  plug: { r: 7.95, y: [510.5, 524.1], hex: [22, 525.6, 534] },
  gag: { y: [497.05, 546], hex: [22, 546, 557] },
  spring: { od: SPRING.od, wire: P.wire, coil: P.coil, total: P.total },
  // ---- what it stands on: a piece cut out of the top of the vessel, and its small connections
  shell: { top: 54, R: 610, t: 10, hx: 225.5, hz: 145, round: 26, pad: 64, padT: 9, weld: 8 }, support: { x: 208, r: 12, band: [198, 218] },
  outPipe: { od: PIPE[3].od, id: 77.9, end: 262 }, neck: { od: 60.3, id: 49.25 },
  gauge: { at: [-152, 205, 58], r: 52, max: 16 }, back: { x: 232, y: 396, r: 26, max: 6 }, panel: { at: [-175, 386, -66], w: 165, h: 124, d: 30, post: 13.4 },
  feed: { at: [166, 48], y: 96, wheel: 168, r: 31 }, vent: { at: [62, 112], y: 92 },
};
/** Height of the top of the shell at a distance x from its crown. */
export const shellY = (x, R = D.shell.R, top = D.shell.top) => top - (R - Math.sqrt(R * R - x * x));
export const ringTop = (notch) => D.lip - ringGap(notch);
/** Centre line of the bellows wall: [r, y] for u in 0..1. */
export const bellowsAt = (u) => { const b = D.bellows, w = Math.cos(u * b.turns * 2 * Math.PI), k = Math.sign(w) * Math.abs(w) ** 0.6; return [(b.r0 + b.r1) / 2 - k * (b.r1 - b.r0) / 2, b.y0 + (b.y1 - b.y0) * u]; };

// ------------------------------------------------------------------------------------------------ drawing helpers
const ink = '#1d2733', shade = { f: '#0b1620', s: 'none', o: 0.17, sil: false }, light = { f: '#ffffff', s: 'none', o: 0.26, sil: false }, Y = D.y0, thin = { w: 0.8 };
function drum(g, r, y0, y1, f, r2 = r, h = 0) { g.shape([[h - r, y0], [h + r, y0], [h + r2, y1], [h - r2, y1]], { f }); g.shape([[h + r * 0.5, y0], [h + r, y0], [h + r2, y1], [h + r2 * 0.5, y1]], shade); g.shape([[h - r * 0.7, y0], [h - r * 0.46, y0], [h - r2 * 0.46, y1], [h - r2 * 0.7, y1]], light); }
function log(g, h0, h1, v, r, f) { g.rect(h0, v - r, h1, v + r, { f }); g.rect(h0, v - r, h1, v - r * 0.5, shade); g.rect(h0, v + r * 0.42, h1, v + r * 0.68, light); }
const nut = (g, x, y, w, h, f = 'bolt') => { g.rect(x - w / 2, y, x + w / 2, y + h, { f, w: 1 }, 1.4); for (const k of [-0.24, 0.24]) g.line([[x + w * k, y + 0.8], [x + w * k, y + h - 0.8]], { w: 0.7 }); };
const nutH = (g, x, y, w, h) => { g.rect(x, y - w / 2, x + h, y + w / 2, { f: 'bolt', w: 1 }, 1.4); for (const k of [-0.24, 0.24]) g.line([[x + h * 0.06, y + w * k], [x + h * 0.94, y + w * k]], { w: 0.7 }); };
const hexFace = (g, x, y, r, f = 'bolt') => g.shape([0, 1, 2, 3, 4, 5].map((k) => [x + r * Math.cos(k * Math.PI / 3), y + r * Math.sin(k * Math.PI / 3)]), { f, w: 1 });
/** Outside of the body casting as the front view sees it. */
const BODY = [[-D.inlet.od / 2, 11], [D.inlet.od / 2, 11], [D.inlet.od / 2, 33], [47, 33], [44.5, 40], [47, 58], [56, 80], [70, 88], [86, 89], [99, 82], [99.9, 41.3], [121.8, 41.3], [121.8, 231.7], [99.9, 231.7], [99, 190], [92, 183.5], [79, 183], [79, 204], [-79, 204], [-79, 183], [-64, 180], [-59, 168], [-58, 130], [-60, 106], [-68, 104.5], [-68, 78.5], [-56, 77], [-47, 58], [-44.5, 40], [-47, 33], [-D.inlet.od / 2, 33]];
const BONNET = ((h) => [...h, ...h.slice().reverse().map(([r, y]) => [-r, y])])([[79, 205.6], [79, 224], [56, 224], [50, 230], ...D.bonnet.out, [46, 391], [46, 403.2]]);
const up = (l, dy = Y) => l.map(([h, v]) => [h, v + dy]);
/** The outside of a turned part, both sides: the profile's points on the hull of each height. */
const outside = (loop) => { const top = loop.reduce((k, p, i) => (p[1] > loop[k][1] ? i : k), 0), o = loop.slice(0, top + 1); return [...o, ...o.slice().reverse().map(([r, y]) => [-r, y])]; };

function shellFront(g) { const S = D.shell, n = 24, top = Array.from({ length: n + 1 }, (_, i) => { const x = -S.hx + 2 * S.hx * i / n; return [x, shellY(x)]; }), low = top.map(([x]) => [x, shellY(x, S.R - S.t, S.top - S.t)]).reverse(); g.shape([...top, ...low], { f: 'cutred' }); g.line(top, { w: 2.2 }); }
function studs(g, xs, y0, h, w, tail = 6) { for (const x of xs) { g.rect(x - w * 0.29, y0, x + w * 0.29, y0 + h + tail, { f: 'steel', w: 0.8 }); nut(g, x, y0, w, h); } }
function gaugeFace(g, x, y, r, max = D.gauge.max, p = 8) { g.circle(x, y, r + 3, { f: 'steel' }); g.circle(x, y, r * 0.93, { f: '#fbfbf7', w: 0.8 }); const at = (k, q) => { const t = (225 - q * 270) * Math.PI / 180; return [x + r * k * Math.cos(t), y + r * k * Math.sin(t)]; }; for (let i = 0; i <= max; i++) g.line([at(i % 2 ? 0.76 : 0.7, i / max), at(0.84, i / max)], { w: i % 2 ? 0.7 : 1.2 }); if (max > 10) g.curve([11, 12, 13, 14, 15, 16].map((q) => at(0.88, q / max)), { s: '#c22f22', w: 2.6 }); g.line([[x, y], at(0.7, p / max)], { w: r / 26 }); g.circle(x, y, r * 0.08, { f: ink }); }
function panel(g, x, y) { const p = D.panel; g.rect(x - p.w / 2, y - p.h / 2, x + p.w / 2, y + p.h / 2, { f: 'panel' }, 7); g.rect(x - p.w / 2 + 9, y - p.h / 2 + 9, x + p.w / 2 - 9, y + p.h / 2 - 9, { f: '#101d1b', w: 0.8 }, 3); for (let i = 0; i < 5; i++) { g.line([[x - 62, y + 38 - i * 19], [x - 22, y + 38 - i * 19]], { s: '#8fb7ac', w: 1.6 }); g.line([[x + 8, y + 38 - i * 19], [x + 58, y + 38 - i * 19]], { s: '#d9fff0', w: 3 }); } }

function front(g) {
  const F = D.inlet, O = D.outlet, L = D.outPipe, cl = Y + D.A;
  // behind the valve first
  const q = D.panel; g.rect(q.at[0] - q.post, shellY(q.at[0]) - 2, q.at[0] + q.post, q.at[1], { f: 'steel' }); panel(g, q.at[0], q.at[1]);
  // vessel piece, nozzle, companion flange, bolts
  shellFront(g); g.shape([[-72, shellY(72)], [72, shellY(72)], [64, 61], [-64, 61]], { f: 'vessel' }); drum(g, 30.2, 60, 88, 'vessel'); drum(g, 42, 86, 132.4, 'vessel', 42); g.shape([[-30.2, 85], [30.2, 85], [42, 124], [42, 132.4], [-42, 132.4], [-42, 124]], { f: 'vessel' }); drum(g, F.od / 2, 132.4, 152.8, 'vessel'); g.rect(-46, 152.8, 46, 158, { f: 'gasket' });
  const bx = [22.5, 67.5].map((a) => F.bc / 2 * Math.cos(a * Math.PI / 180)); for (const s of [-1, 1]) for (const b of bx) { nut(g, s * b, 116.5, 27, 15.9); g.rect(s * b - 7.9, 111, s * b + 7.9, 116.5, { f: 'steel', w: 0.8 }); }
  // outlet pipe with its flange
  log(g, 196, L.end, cl, L.od / 2, 'vessel'); g.shape([[150.9, cl - 54], [150.9, cl + 54], [172, cl + 48], [197, cl + 44.4], [197, cl - 44.4], [172, cl - 48]], { f: 'vessel' }); log(g, 129, 150.9, cl, O.od / 2, 'vessel'); g.rect(121.8, cl - 63.5, 129, cl + 63.5, { f: 'gasket' });
  for (const s of [-1, 1]) { nutH(g, 151, cl + s * 53.9, 27, 15.9); nutH(g, 84, cl + s * 53.9, 27, 15.9); }
  support(g, 1, cl); { const b = D.back; g.rect(b.x - 5, cl + 40, b.x + 5, b.y - 24, { f: 'brass' }); nut(g, b.x, cl + 45, 16, 9); gaugeFace(g, b.x, b.y, b.r, b.max, 0); }
  // valve
  const B = up(BODY); g.shape(B, { f: 'body' }); g.shape(up([[20, 33], [44.5, 40], [47, 58], [56, 80], [60, 88], [59, 168], [64, 180], [79, 183], [79, 204], [40, 204], [40, 180], [30, 90]]), shade); g.shape(up([[-50, 100], [-42, 92], [-40, 165], [-48, 172]]), light); g.rect(-F.od / 2, Y + 11, F.od / 2, Y + 33, { f: 'body' }); g.rect(40, Y + 11, F.od / 2, Y + 33, shade); g.rect(99.9, Y + 41.3, 121.8, Y + 231.7, { f: 'body' }); g.rect(99.9, Y + 41.3, 121.8, Y + 90, shade); g.line(up([[-79, 183], [79, 183]]), thin); g.rect(-46, Y, 46, Y + 11, { f: 'steel' });
  for (const s of [-1, 1]) for (const b of bx) { nut(g, s * b, Y + 33, 27, 15.9); g.rect(s * b - 7.9, Y + 48.9, s * b + 7.9, Y + 54, { f: 'steel', w: 0.8 }); }
  log(g, -82, -68, Y + D.body.pin.y, 9.5, 'steel'); const dx = Math.sin(D.body.drain.turn * Math.PI / 180) * D.body.drain.out; g.circle(dx, Y + D.body.drain.y, 13.5, { f: 'body' }); hexFace(g, dx, Y + D.body.drain.y, 10);
  g.rect(-56.5, Y + 204, 56.5, Y + 205.6, { f: 'gasket', w: 0.6 }); g.shape(up(BONNET), { f: 'body' }); g.shape(up([[24, 224], [50, 230], [50, 344], [47, 362], [34, 378], [28, 383], [14, 383], [24, 350]]), shade); g.shape(up([[-36, 232], [-28, 232], [-28, 345], [-36, 345]]), light); g.rect(-79, Y + 205.6, 79, Y + 224, { f: 'body' }); g.rect(40, Y + 205.6, 79, Y + 224, shade); g.rect(-46, Y + 391, 46, Y + 403.2, { f: 'body' });
  studs(g, [-66, -33, 33, 66], Y + 224, 13, 22); vent(g, 1); g.rect(-36, Y + 276, 36, Y + 334, { f: '#d5d8da' }, 2); g.rect(-34, Y + 321, 34, Y + 332, { f: ink, sil: false }); for (let i = 0; i < 5; i++) g.line([[-31, Y + 313 - i * 8], [31 - (i % 2) * 16, Y + 313 - i * 8]], { w: 1 });
  capFront(g); lever(g); seal(g);
  // small connections in front
  gaugeSet(g, D.gauge.at[0]); feed(g); bleed(g);
  // dimensions and notes
  g.dim([0, cl], [D.B, cl], `${D.B}`, 14); g.dim([-46, Y], [-46, cl], `${D.A}`, 24); g.dim([D.outPipe.end, Y], [D.outPipe.end, Y + 534], '534', -26); g.dim([-46, 0], [-46, Y + 534], `全高 ${Y + 534}`, 230);
  g.dim([-F.od / 2, Y + 20], [F.od / 2, Y + 20], `入口 2 in. 300#　Ø ${F.od}`, -206); g.note([48, Y + 300], [92, Y + 340], '閥帽（內有彈簧）'); g.note([30, Y + 470], [84, Y + 500], '填料式揚桿帽'); g.note([72, Y + 214], [118, Y + 268], '螺樁 6 支'); g.note([203, cl - 58], [190, cl - 98], '管要另有支撐');
}
function vent(g, s) { const v = D.bonnet.vent; log(g, -s * 74 < 0 ? -76 : 50, -s * 74 < 0 ? -50 : 76, Y + v.y, 12, 'steel'); g.shape(up([[-90, 236], [-66, 236], [-66, 250], [-70, 274], [-82, 274], [-90, 266]]), { f: 'steel' }); g.rect(-91, Y + 230, -65, Y + 238, { f: 'bolt' }, 1); }
function capFront(g) { const c = up(outside(D.cap)); g.shape(c, { f: 'body' }); g.shape(up([[16, 414], [31.4, 416], [31.4, 427], [33, 433], [38, 441], [38, 491], [35.5, 500], [28, 507], [12, 508], [20, 440]]), shade); g.shape(up([[-28, 443], [-21, 443], [-21, 496], [-28, 492]]), light); g.line(up([[-46, 414], [46, 414]]), thin); for (const x of [-28.3, 28.3]) g.rect(x - 6.5, Y + 414, x + 6.5, Y + 422, { f: 'steel' }, 1); nut(g, 0, Y + 525.6, 25, 8.4); g.rect(-13, Y + 524, 13, Y + 525.6, { f: 'gasket', w: 0.6 }); }
function lever(g) { const s = D.shaft; log(g, -54, -34, Y + s.y, 13, 'body'); log(g, -64, -54.2, Y + s.y, 13.5, 'bolt'); log(g, -83, -64, Y + s.y, 5.5, 'steel'); g.rect(-79, Y + s.y - P.hand - 12, -70, Y + s.y + 12, { f: 'handle' }, 3); }
function seal(g) { g.curve(up([[-28, 418], [-10, 409], [12, 404], [30, 396], [36, 384]]), { s: 'lead', w: 1.6 }); g.circle(37, Y + 377, 7, { f: 'lead' }); }
function gaugeSet(g, x) { const y0 = shellY(D.gauge.at[0]) - 1, c = D.gauge.at; drum(g, 14, y0, y0 + 24, 'vessel', 14, x); g.rect(x - 15, y0 + 24, x + 15, y0 + 76, { f: 'steel' }, 3); log(g, x + 15, x + 34, y0 + 52, 4, 'steel'); g.rect(x + 34, y0 + 40, x + 40, y0 + 64, { f: 'handle' }, 2); nut(g, x, y0 + 77, 22, 16); g.rect(x - 7, y0 + 93, x + 7, c[1] - c[2] * 0 - D.gauge.r, { f: 'brass' }); gaugeFace(g, x, c[1], D.gauge.r); }
function support(g, s, cl) { const S = D.support, x = s * S.x, y0 = shellY(S.x); g.shape([[x - 13, y0 - 5], [x + 13, y0 - 5 - s * 0], [x + 13, y0 + 10], [x - 13, y0 + 10]], { f: 'steel' }); drum(g, S.r, y0 + 6, 176, 'vessel', S.r, x); drum(g, 7, 176, cl - 49, 'steel', 7, x); nut(g, x, 176, 34, 14); g.rect(x - 11, cl - 56, x + 11, cl - 44, { f: 'steel' }); g.rect(s * S.band[0], cl - 47.6, s * S.band[1], cl + 47.6, { f: 'steel' }); }
function feed(g) { const [x] = D.feed.at, y0 = shellY(x) - 1, y = D.feed.y; drum(g, 17, y0, y - 24, 'vessel', 17, x); log(g, x + 18, D.outPipe.end, y, 13.4, 'vessel'); g.rect(x - 19, y - 24, x + 19, y + 18, { f: 'valve' }, 5); g.rect(x + 14, y - 17, x + 30, y + 17, { f: 'valve' }, 2); nut(g, x, y + 18, 30, 12); g.rect(x - 4.5, y + 30, x + 4.5, D.feed.wheel, { f: 'steel' }); g.rect(x - D.feed.r, D.feed.wheel - 5, x + D.feed.r, D.feed.wheel + 5, { f: 'wheel' }, 5); nut(g, x, D.feed.wheel + 5, 12, 7); }
function bleed(g) { const [x] = D.vent.at, y0 = shellY(x) - 1, y = D.vent.y; drum(g, 14, y0, y0 + 20, 'vessel', 14, x); g.rect(x - 14, y0 + 20, x + 14, y + 16, { f: 'steel' }, 3); g.circle(x, y, 9, { f: 'bolt' }); g.rect(x - 6, y - 5, x + 66, y + 5, { f: 'handleY' }, 4); g.shape([[x - 11, y + 16], [x + 11, y + 16], [x + 11, y + 22], [x + 30, y + 22], [x + 30, y + 44], [x + 4, y + 44], [x - 11, y + 36]], { f: 'steel' }); }

function side(g) {
  const F = D.inlet, O = D.outlet, S = D.shell, cl = Y + D.A, q = D.panel;
  g.rect(-S.hz, shellY(S.hx, S.R - S.t, S.top - S.t), S.hz, S.top, { f: 'vessel' }); g.rect(-S.hz, shellY(S.hx, S.R - S.t, S.top - S.t), S.hz, shellY(S.hx), { f: 'cutred', sil: false });
  g.circle(0, cl, O.od / 2, { f: 'vessel' }); for (const a of [45, 135, 225, 315]) hexFace(g, O.bc / 2 * Math.cos(a * Math.PI / 180), cl + O.bc / 2 * Math.sin(a * Math.PI / 180), 15);
  drum(g, 30.2, 60, 88, 'vessel'); g.shape([[-30.2, 85], [30.2, 85], [42, 124], [42, 132.4], [-42, 132.4], [-42, 124]], { f: 'vessel' }); drum(g, F.od / 2, 132.4, 152.8, 'vessel'); g.rect(-46, 152.8, 46, 169, { f: 'steel' });
  const bx = [22.5, 67.5].map((a) => F.bc / 2 * Math.cos(a * Math.PI / 180));
  feed2(g); bleed2(g);
  for (const s of [-1, 1]) for (const b of bx) { nut(g, s * b, 116.5, 27, 15.9); g.rect(s * b - 7.9, 111, s * b + 7.9, 116.5, { f: 'steel', w: 0.8 }); }
  g.blob(up([[-47, 36], [47, 36], [48, 60], [58, 90], [60, 130], [59, 165], [70, 190], [-70, 190], [-59, 165], [-60, 130], [-58, 90], [-48, 60]]), { f: 'body' }); g.shape(up([[20, 36], [46, 38], [58, 90], [60, 130], [58, 168], [36, 180], [36, 100]]), shade); g.circle(0, Y + D.body.pin.y, 13, { f: 'body' }); hexFace(g, 0, Y + D.body.pin.y, 11);
  drum(g, F.od / 2, Y + 11, Y + 33, 'body'); drum(g, 79, Y + 183, Y + 204, 'body'); g.shape(up(BONNET), { f: 'body' }); g.shape(up([[24, 224], [50, 230], [50, 344], [47, 362], [34, 378], [28, 383], [14, 383], [24, 350]]), shade); drum(g, 79, Y + 205.6, Y + 224, 'body'); for (const s of [-1, 1]) for (const b of bx) { nut(g, s * b, Y + 33, 27, 15.9); g.rect(s * b - 7.9, Y + 48.9, s * b + 7.9, Y + 54, { f: 'steel', w: 0.8 }); }
  log(g, 56, 70, Y + D.body.drain.y, 12, 'body'); studs(g, [-57, 0, 57], Y + 224, 13, 22); g.rect(50, Y + 276, 52, Y + 334, { f: '#d5d8da' }); g.circle(0, Y + D.bonnet.vent.y, 13, { f: 'steel' }); g.rect(-12, Y + 236, 12, Y + 262, { f: 'steel' }); g.rect(-13, Y + 230, 13, Y + 238, { f: 'bolt' }, 1);
  capFront(g); const s = D.shaft; g.circle(s.z, Y + s.y, 13.5, { f: 'bolt' }); g.shape(up([[s.z - 11, s.y + 4], [s.z - 6, s.y + 12], [s.z + 6, s.y + 12], [s.z + 11, s.y + 4], [s.z + 8, s.y - P.hand + 6], [s.z + 10, s.y - P.hand - 8], [s.z, s.y - P.hand - 14], [s.z - 10, s.y - P.hand - 8], [s.z - 8, s.y - P.hand + 6]]), { f: 'handle' }); hexFace(g, s.z, Y + s.y, 7);
  g.rect(q.at[2] - q.post, S.top - 3, q.at[2] + q.post, q.at[1] - 20, { f: 'steel' }); g.shape([[q.at[2] - 6, q.at[1] - 63.5], [q.at[2] + 23.5, q.at[1] - 59.3], [q.at[2] + 6, q.at[1] + 63.5], [q.at[2] - 23.5, q.at[1] + 59.3]], { f: 'panel' });
  const z = D.gauge.at[2], y0 = shellY(D.gauge.at[0]) - 1; drum(g, 14, y0, y0 + 24, 'vessel', 14, z); g.rect(z - 15, y0 + 24, z + 15, y0 + 76, { f: 'steel' }, 3); g.circle(z, y0 + 52, 12, { f: 'handle' }); nut(g, z, y0 + 77, 22, 16); g.rect(z - 7, y0 + 93, z + 7, 160, { f: 'brass' }); g.rect(z - 14, D.gauge.at[1] - 55, z + 16, D.gauge.at[1] + 55, { f: 'steel' }, 5); g.rect(z + 11, D.gauge.at[1] - 52, z + 16, D.gauge.at[1] + 52, { f: '#e6ecee', w: 0.8 }, 2);
  g.dim([-O.od / 2, cl], [O.od / 2, cl], `出口 3 in. 150#　Ø ${O.od}`, -334); g.note([s.z, Y + s.y - 120], [-104, Y + s.y - 60], '揚桿（往自己拉）'); g.note([0, Y + D.body.pin.y], [122, Y + 128], '環銷'); g.note([10, Y + 236], [112, Y + 262], '閥帽排氣孔，要保持通暢');
}
function feed2(g) { const z = D.feed.at[1], y0 = shellY(D.feed.at[0]) - 1, y = D.feed.y; drum(g, 17, y0, y - 24, 'vessel', 17, z); g.rect(z - 19, y - 24, z + 19, y + 18, { f: 'valve' }, 5); g.rect(z - 4.5, y + 30, z + 4.5, D.feed.wheel, { f: 'steel' }); nut(g, z, y + 18, 30, 12); g.rect(z - D.feed.r, D.feed.wheel - 5, z + D.feed.r, D.feed.wheel + 5, { f: 'wheel' }, 5); nut(g, z, D.feed.wheel + 5, 12, 7); }
function bleed2(g) { const z = D.vent.at[1], y0 = shellY(D.vent.at[0]) - 1, y = D.vent.y; drum(g, 14, y0, y0 + 20, 'vessel', 14, z); g.rect(z - 14, y0 + 20, z + 14, y + 16, { f: 'steel' }, 3); g.rect(z + 13, y - 6, z + 24, y + 6, { f: 'handleY' }, 3); g.rect(z - 11, y + 16, z + 11, y + 44, { f: 'steel' }, 6); g.rect(z + 19, y - 4.5, z + 23, y + 4.5, { f: 'handleY' }); }

function top(g) { // h = x, v = −z
  const S = D.shell, F = D.inlet, O = D.outlet, L = D.outPipe, q = D.panel; g.rect(-S.hx, -S.hz, S.hx, S.hz, { f: 'vessel' }, S.round); g.circle(0, 0, 72, { f: 'vessel' }); g.circle(0, 0, 64, thin); g.rect(D.support.band[0], -47.6, D.support.band[1], 47.6, { f: 'steel' }); g.circle(0, 0, F.od / 2, { f: 'vessel' });
  const [gx, , gz] = D.gauge.at; { const [x, z] = D.feed.at; log(g, x + 16, L.end, -z, 13.4, 'vessel'); g.circle(x, -z, 19, { f: 'valve' }); g.circle(x, -z, D.feed.r, { f: 'wheel' }); g.circle(x, -z, D.feed.r - 8, { f: 'vessel' }); for (let k = 0; k < 4; k++) g.line([[x, -z], [x + 24 * Math.cos(k * 1.571), -z + 24 * Math.sin(k * 1.571)]], { s: 'wheel', w: 5 }); hexFace(g, x, -z, 7); }
  { const [x, z] = D.vent.at; g.circle(x, -z, 14, { f: 'steel' }); g.rect(x - 11, -z - 11, x + 30, -z + 11, { f: 'steel' }, 4); g.rect(x - 7, -z - 23, x + 66, -z - 18, { f: 'handleY' }, 1); }
  log(g, 196, L.end, 0, L.od / 2, 'vessel'); g.shape([[150.9, -54], [150.9, 54], [172, 48], [197, 44.4], [197, -44.4], [172, -48]], { f: 'vessel' }); log(g, 129, 150.9, 0, O.od / 2, 'vessel'); g.rect(121.8, -63.5, 129, 63.5, { f: 'gasket' }); for (const s of [-1, 1]) { nutH(g, 151, s * 53.9, 27, 15.9); nutH(g, 84, s * 53.9, 27, 15.9); } g.shape([[0, -56], [99.9, -50], [99.9, -95.2], [121.8, -95.2], [121.8, 95.2], [99.9, 95.2], [99.9, 50], [0, 56]], { f: 'body' });
  { const b = D.back; g.rect(b.x - b.r, -9, b.x + b.r, 9, { f: 'steel' }, 3); }
  g.circle(0, 0, 79, { f: 'body' }); for (let k = 0; k < 6; k++) hexFace(g, 66 * Math.cos(k * Math.PI / 3), 66 * Math.sin(k * Math.PI / 3), 12.6); g.circle(0, 0, 50, { f: 'body' }); log(g, -82, -68, 0, 9.5, 'steel'); g.rect(-90, -12, -50, 12, { f: 'steel' }, 4); { const a = D.body.drain.turn * Math.PI / 180, r = D.body.drain.out; g.circle(r * Math.sin(a), -r * Math.cos(a), 12, { f: 'body' }); }
  g.circle(0, 0, 46, { f: 'body' }); for (const [x, y] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.circle(28.3 * x, 28.3 * y, 6.5, { f: 'steel' }); g.circle(0, 0, 38, { f: 'body' }); g.circle(0, 0, 17, { f: 'body' }); hexFace(g, 0, 0, 12.7);
  const s = D.shaft; log(g, -54, -28, -s.z, 13, 'body'); log(g, -64, -54.2, -s.z, 13.5, 'bolt'); g.rect(-79, -s.z - 11, -70, -s.z + 11, { f: 'handle' }, 2); log(g, -83, -79, -s.z, 5.5, 'steel');
  g.rect(q.at[0] - q.w / 2, -q.at[2] - 22, q.at[0] + q.w / 2, -q.at[2] + 16, { f: 'panel' }, 4); g.rect(gx - 55, -gz - 16, gx + 55, -gz + 14, { f: 'steel' }, 5); g.rect(gx - 52, -gz - 16, gx + 52, -gz - 11, { f: '#e6ecee', w: 0.8 }, 2); g.dim([-S.hx, -S.hz], [S.hx, -S.hz], `容器殼板（切下一塊）${2 * S.hx}`, -24);
}

/** Cut along the plane through inlet and outlet, seen from behind like every back view: the outlet is on the left. */
function section(g) {
  const F = D.inlet, O = D.outlet, S = D.shell, B = D.body, N = D.bonnet, cl = Y + D.A, gasC = { f: 'gas', s: 'none' }, cut = (loop, f, o = {}) => { for (const s of [-1, 1]) g.shape(up(loop).map(([r, y]) => [s * r, y]), { f, w: 1, ...o }); };
  shellFront(g); for (const s of [-1, 1]) { g.shape([[s * 24.6, 44], [s * 30.2, 44], [s * 30.2, 85], [s * 42, 124], [s * 42, 132.4], [s * F.od / 2, 132.4], [s * F.od / 2, 152.8], [s * 46, 152.8], [s * 46, 154.8], [s * 24.6, 154.8]], { f: 'vessel' }); g.rect(s * 24.6, 154.9, s * 46, 157.9, { f: 'gasket', w: 0.6 }); }
  g.rect(-24.6, 40, 24.6, 158, gasC);
  // body: right (inlet side) wall and left (outlet) wall
  const low = [[B.bore, 11.2], [F.od / 2, 11.2], [F.od / 2, 33], [47, 33], [44.5, 40], [47, 58], [56, 77]];
  g.shape(up([...low, [68, 78.5], [68, 104.5], [60, 106], [58, 130], [59, 168], [64, 180], [79, 183], [79, 204], [53, 204], [53, 184], [45, 184], [45, 92], [42, 81], [36, 78], [B.bore, 78]]), { f: 'bodyCut' });
  g.shape(up([...low, [70, 88], [86, 89], [99, 82], [99.9, 41.3], [121.8, 41.3], [121.8, 73], [123.8, 73], [123.8, D.A - 39], [58, D.A - 39], [48, 90], [42, 81], [36, 78], [B.bore, 78]]).map(([x, y]) => [-x, y]), { f: 'bodyCut' });
  g.shape(up([[79, 183], [92, 183.5], [99, 190], [99.9, 231.7], [121.8, 231.7], [121.8, 200], [123.8, 200], [123.8, D.A + 39], [58, D.A + 39], [45, 184], [53, 184], [53, 204], [79, 204]]).map(([x, y]) => [-x, y]), { f: 'bodyCut' });
  g.shape(up([[45, 184], [45, 92], [42, 81], [36, 78], [-36, 78], [-42, 81], [-48, 90], [-58, D.A - 39], [-123.8, D.A - 39], [-123.8, D.A + 39], [-58, D.A + 39], [-45, 184]]), gasC);
  for (const s of [-1, 1]) { g.shape([[-127, cl + s * 39], [-262, cl + s * 39], [-262, cl + s * 44.4], [-197, cl + s * 44.4], [-172, cl + s * 48], [-150.9, cl + s * 54], [-150.9, cl + s * 95.2], [-129, cl + s * 95.2], [-129, cl + s * 63.5], [-127, cl + s * 63.5]], { f: 'vessel' }); g.rect(-126.9, cl + s * 39, -123.9, cl + s * 63.5, { f: 'gasket', w: 0.6 }); } g.rect(-262, cl - 39, -123.8, cl + 39, gasC);
  support(g, -1, cl);
  // trim
  g.shape(up([[-24.6, 0], [24.6, 0], [23.4, 20], [20.6, 45], [18.3, 70], [17.5, 86], [17.5, SEAT], [-17.5, SEAT], [-17.5, 86], [-18.3, 70], [-20.6, 45], [-23.4, 20]]), gasC); cut(D.nozzle, 'nozzle'); const rt = ringTop(P.ring); cut(D.ring.map(([r, y]) => [r, y + rt]), 'ring'); g.shape(up([[29, 89.7], [66, 88], [66, 95], [29, 93.3]]), { f: 'steel', w: 1 }); nutH(g, 68, Y + B.pin.y, 19, 14);
  cut(D.holder, 'holder'); cut(D.disc, 'disc'); cut(D.clip, 'steel', { w: 0.5 }); cut(D.tail, 'holder'); for (const s of [-1, 1]) g.line(Array.from({ length: 19 }, (_, i) => bellowsAt(i / 18)).map(([r, y]) => [s * r, y + Y]), { s: 'bellows', w: 2.6 }); cut(D.bellows.flange, 'bellows'); cut(D.guide, 'guide'); for (const l of D.gaskets) cut(l, 'gasket', { w: 0.5 });
  // bonnet
  const wall = [[N.inside, N.y[0]], [N.r, N.y[0]], [N.r, N.y[1]], [56, 224], [50, 230], ...N.out, [46, 391], [46, N.top[2]], [N.thread, N.top[2]], [N.thread, N.roof[1]], ...N.hollow.slice().reverse()]; for (const s of [-1, 1]) g.shape(up(wall).map(([r, y]) => [s * r, y]), { f: 'bodyCut' });
  g.rect(41, Y + 253, 62, Y + 271, { f: PAPERY, w: 0.8 }); g.shape(up([[62, 250], [76, 250], [76, 230], [90, 230], [90, 266], [82, 274], [62, 274]]), { f: 'steel' });
  for (const s of [-1, 1]) { g.rect(s * 59, Y + 187, s * 73, Y + 243, { f: 'steel', w: 1 }); nut(g, s * 66, Y + 224, 22, 13); }
  // spindle, spring, washers, bolt
  cut(D.low, 'washer'); const st = D.springTop, n = P.total, y0 = SPRING0, w = P.wire; for (let i = 0; i <= n; i++) { const yy = (t) => { const L = st - y0 - w, k = Math.min(1, Math.max(0, (t - 1) / (n - 2))); return Y + y0 + w / 2 + L * k; }; if (i < n) g.line([[-P.coil / 2, yy(i)], [P.coil / 2, yy(i + 0.5)]], { t: w, s: 'springDk' }); } for (let i = 0; i < n; i++) for (const [s, d] of [[-1, 0], [1, 0.5]]) { const k = Math.min(1, Math.max(0, (i + d - 1) / (n - 2))); g.circle(s * P.coil / 2, Y + y0 + w / 2 + (st - y0 - w) * k, w / 2, { f: 'spring', w: 1 }); }
  g.shape(up(outside(D.spindle)), { f: 'steel' }); cut(D.up.map(([r, y]) => [r, y + st]), 'washer'); const b = D.bolt; cut([...b.bottom, [b.r, b.y1], [b.bore, b.y1]].map(([r, y]) => [r, y + st]), 'bolt'); cut([[b.bore, b.hex[1]], [12.6, b.hex[1]], [12.6, b.hex[2]], [b.bore, b.hex[2]]].map(([r, y]) => [r, y + st]), 'bolt'); cut([[14.1, D.lock.y[0]], [22, D.lock.y[0]], [22, D.lock.y[1]], [14.1, D.lock.y[1]]], 'bolt');
  // cap
  cut(D.cap, 'bodyCut'); g.rect(-8, Y + 510.5, 8, Y + 526, { f: 'steel' }); nut(g, 0, Y + 525.6, 25, 8.4); g.rect(-12.7, Y + 474, 12.7, Y + 485, { f: 'bolt' }); g.rect(-12.7, Y + 485.2, 12.7, Y + 491, { f: 'bolt' }); g.rect(-24, Y + 463, 24, Y + 473, { f: 'handle' }, 4);
  g.path([['M', 0, 70], ['C', 0, 130, 0, 200, 0, Y + 96]], { s: '#1f5fae', w: 3 }); g.curve([[-22, Y + 113], [-26, Y + 109], [-38, Y + 104], [-52, cl - 22], [-90, cl - 4], [-150, cl], [-232, cl]], { s: '#1f5fae', w: 3 }); g.shape([[-250, cl], [-230, cl - 6], [-230, cl + 6]], { f: '#1f5fae', s: 'none' });
  g.note([19, Y + 113], [120, Y + 62], '閥座 Ø 38（平面密封）'); g.note([-31, Y + 100], [-100, Y - 14], '調整環，30 齒'); g.note([-20, Y + 163], [-126, Y + 262], '波紋管'); g.note([-30, Y + 119], [-140, Y + 246], '閥盤與閥盤座'); g.note([30, Y + 197], [118, Y + 176], '導套'); g.note([33, Y + 300], [104, Y + 318], `彈簧 ${P.active}＋2 圈`); g.note([-22, Y + 410], [-74, Y + 432], '鎖緊螺帽'); g.note([-12, Y + 435], [-74, Y + 466], '調整螺栓'); g.note([10, Y + 480], [72, Y + 496], '揚升螺帽與撥叉'); g.note([80, Y + 235], [112, Y + 226], '排氣');
  g.note([13, Y + 160], [112, Y + 130], `導套下緣是揚程限位：${P.lift} mm`);
}
const PAPERY = '#f4f3ee';

const sheet = defineSheet({
  id: 'psv', title: '彈簧式安全閥', sub: '2J3　入口 300 RF × 出口 150 RF　·　平衡波紋管、封閉閥帽、填料式揚桿　·　設定 10.0 bar(g)', unit: 'mm', grid: 50, layout: 'tall',
  bounds: { x: [-257.5, 262], y: [0, Y + 534], z: [-145, 145] },
  palette: [
    { key: 'body', name: '閥體、閥帽 安全紅', hex: '#a8352a' }, { key: 'bodyCut', name: '剖面：鑄件', hex: '#e3a092' }, { key: 'nozzle', name: '剖面：噴嘴（閥座）', hex: '#5b9bd5' }, { key: 'ring', name: '剖面：調整環', hex: '#e8833a' }, { key: 'disc', name: '剖面：閥盤', hex: '#7b5ea7' }, { key: 'holder', name: '剖面：閥盤座', hex: '#57a773' }, { key: 'guide', name: '剖面：導套', hex: '#9fb4c0' }, { key: 'bellows', name: '波紋管（鎳合金）', hex: '#b07a2c' }, { key: 'spring', name: '彈簧 黃漆', hex: '#efc13a' }, { key: 'steel', name: '不鏽鋼、機加工面', hex: '#c6ccd0' }, { key: 'bolt', name: '螺栓螺帽', hex: '#9a9fa3' }, { key: 'vessel', name: '容器與管線（示意）', hex: '#8d9694' }, { key: 'panel', name: '教學讀數牌', hex: '#33414f' }, { key: 'brass', name: '黃銅', hex: '#c9a04c' }],
  notes: ['閥盤上三個力：入口壓力×閥座面積、蓄壓室壓力×外圈面積、彈簧', '調整環往上：縫變小，起跳乾脆，回座壓差變大', '波紋管有效直徑＝閥座平均直徑，背壓上下抵消', '揚桿靠撥叉抬螺帽，平時留 ' + P.play + ' mm 間隙，不會頂住閥', '藍線：氣體由下往上，過閥座後轉彎由側邊排出'],
  views: { front, side, top, back: section },
});
Object.assign(sheet.colors, { gas: '#dbe6ee', gasket: '#c9713a', handle: '#2c3238', wheel: '#2f5fa3', valve: '#7f8a90', handleY: '#d9a521', lead: '#8d9197', washer: '#8896a3', springDk: '#b8901c', cutred: '#b9b6ad' }); // pen colours that need no line in the legend
export default sheet;
