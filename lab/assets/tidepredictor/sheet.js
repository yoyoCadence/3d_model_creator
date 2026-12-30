// Tide-predicting machine — the three-view sheet. Every place comes from size.js, train.js and draw.js; the pulleys and the line on the paper are drawn as they stand after one month of the tide at Kaohsiung.
import { defineSheet } from '../../kit/sheet.js';
import { D, UNITS, GUIDE, DRUM, SHEET, TRAIN, strand, onPaper, RAD } from './size.js'; import { WHEELS, TRAINS } from './train.js'; import * as W from './draw.js';
export { D };
const { sin, cos, PI, abs } = Math, range = (n, f) => Array.from({ length: n }, (_, i) => f(i, n));
export const REST = 24 * 29.5, SET = W.setting(0, 0), RUN = [{ t0: 0, t1: REST, set: SET, key: W.keyOf(0, 0) }];
const P = D.plate, S = D.side, C = D.crown, y0 = D.plinth.y1;
/** Openings of the cast end frames, [z, y] outlines: round above, square below. */
export const OPENINGS = [[282, 688], [726, 1168], [1212, 1624]].map(([a, b]) => { const z0 = S.z0 + 30, z1 = S.z1 - 32, r = (z1 - z0) / 2; return [[z0, a], [z1, a], ...range(13, (i) => [(z0 + z1) / 2 + r * cos(i * PI / 12), b - r + r * sin(i * PI / 12)])]; });
/** Pediment on top of the machine: a low arch between two scrolls. */
export const PEDIMENT = (() => { const h = range(25, (i) => { const u = i / 24, x = 352 * (1 - u); return [x, C.y1 + 14 + 66 * (0.5 - 0.5 * cos(PI * Math.min(1, u * 1.25))) + (u < 0.12 ? 10 * sin(u / 0.12 * PI) : 0)]; }); return [[352, C.y1], ...h, ...h.slice(0, -1).reverse().map(([x, y]) => [-x, y]), [-352, C.y1]]; })();
const pulley = (k) => UNITS[k].pulley + W.rise(SET, k, REST), penY = D.paper.mid + W.pen(SET, REST);
export const CARD = { x: -70, z: 296, w: 206, h: 128, y: 92, lean: 24 };

const base = (g, side) => { const [a, b, c, d] = side ? [-D.board.d / 2, D.board.d / 2, D.plinth.z - D.plinth.d / 2, D.plinth.z + D.plinth.d / 2] : [-D.all.w / 2, D.all.w / 2, -D.plinth.w / 2, D.plinth.w / 2]; for (const s of side ? [-320, 320] : [-436, 436]) g.rect(s - D.foot.r, 0, s + D.foot.r, D.foot.h, { f: 'brass' }); g.rect(a, D.board.y0, b, D.board.y1, { f: 'wood' }, 6); g.rect(c, D.plinth.y0, d, D.plinth.y1, { f: 'wood' }, 3); };

export default defineSheet({
  id: 'tidepredictor', title: '潮汐預測機　十個成分', sub: `寬 ${D.all.w}　高 ${D.all.h}　深 ${D.all.d} mm　·　手輪一圈＝半天　·　紙筒一圈＝${D.drum.turn} 天　·　圖上是高雄 2027 年 1 月`, unit: 'mm', grid: 100,
  bounds: { x: [-500, 500], y: [0, D.all.h], z: [-385, 385] },
  palette: [
    { key: 'brass', name: '黃銅', hex: '#c9a052' }, { key: 'plate', name: '黑漆鐵板', hex: '#23292c' }, { key: 'frame', name: '鑄鐵側架 深綠', hex: '#1f3a33' }, { key: 'wood', name: '桃花心木', hex: '#6b3420' }, { key: 'paper', name: '記錄紙', hex: '#f2ead6' },
    { key: 'ink', name: '墨水', hex: '#24356f' }, { key: 'silver', name: '鍍銀刻度', hex: '#d8d6cc' }, { key: 'steel', name: '鋼', hex: '#a9b0b6' }, { key: 'cord', name: '絲繩', hex: '#efe3c4' }, { key: 'gilt', name: '描金', hex: '#d8b566' },
  ],
  notes: ['一條繩子繞過十個滑輪，筆走的是十個加起來的兩倍', `月亮 M2 的齒輪 ${TRAIN.M2[0]}/${TRAIN.M2[1]} × ${TRAIN.M2[2]}/${TRAIN.M2[3]}：轉一年只差 0.14 度`, '銷子推得越遠，那個成分的潮就越大；圓盤的角度是起點', '下排滑輪往下才是漲潮，所以下排的圓盤要倒著裝', '十個成分和左右順序，照 1872 年 Thomson 的第一台'],
  views: {
    front(g) {
      base(g, false); g.rect(-S.x - S.t / 2, S.y0, -S.x + S.t / 2, S.y1, { f: 'frame' }).rect(S.x - S.t / 2, S.y0, S.x + S.t / 2, S.y1, { f: 'frame' });
      g.rect(-436, 700, 436, 716, { f: 'frame' }); for (const s of [-1, 1]) g.rect(DRUM.x + s * D.roll.dx - D.roll.r, 262, DRUM.x + s * D.roll.dx + D.roll.r, 668, { f: 'brass' });
      g.shape([[-P.x, P.y0], [P.niche.x0, P.y0], [P.niche.x0, P.niche.y1], [P.x, P.niche.y1], [P.x, P.y1], [-P.x, P.y1]], { f: 'plate', w: 1.6 });
      for (const k of ['up', 'down']) g.rect(P.slots.x0, P.slots[k][0], P.slots.x1, P.slots[k][1], { f: '#3a3222', s: 'gilt', w: 2 }, 30);
      for (const t of TRAINS) { const w = WHEELS.filter((q) => q.on === `stud${t.i}`); for (const q of w) g.ellipse(q.c[0], q.c[1], q.r, q.r, { s: 'gilt', w: 0.8, dash: '4 3' }); }
      g.rect(-D.all.w / 2, C.y0, D.all.w / 2, C.y1, { f: 'wood' }, 8).shape(PEDIMENT, { f: 'wood' }); for (const s of [-1, 0, 1]) g.ellipse(s * 440, s ? 1744 : 1798, s ? 20 : 15, s ? 36 : 22, { f: 'brass' }); g.rect(-170, 1722, 170, 1764, { f: 'silver', w: 0.8 }, 6);
      for (const u of UNITS) { const y = u.y + W.rise(SET, u.i, REST), p = pulley(u.i), a = W.crankAngle(SET, u.i, REST), q = SET[u.i].A; g.circle(u.x, u.y, D.crank.ring[1], { f: 'silver' }).circle(u.x, u.y, D.crank.r, { f: 'brass' }); g.rect(u.x - 3.6, Math.min(p, u.y - u.s * 130), u.x + 3.6, Math.max(p, u.y - u.s * 130), { f: 'steel', w: 0.8 }); g.rect(u.x - D.yoke.half, y - 12, u.x + D.yoke.half, y + 12, { f: 'steel', w: 1 }, 6).circle(u.x - q * sin(a) * u.s, u.y + q * cos(a) * u.s, 6, { f: 'gilt', w: 1 }); g.circle(u.x, p, D.pulley.r + 3, { f: 'brass' }).circle(u.x, p, D.pulley.r - 6, { s: 'plate', w: 1 }); }
      g.circle(GUIDE.x, GUIDE.y, D.pulley.r + 3, { f: 'brass' });
      for (let j = 0; j <= 11; j++) { const y1 = j === 0 ? D.cord.tie : j === 11 ? GUIDE.y : pulley(j - 1), y2 = j === 10 ? GUIDE.y : j === 11 ? penY : pulley(j); g.line([[strand(j), y1], [strand(j), y2]], { t: 2.4, s: 'cord' }); }
      const h = D.hand; g.ellipse(h.x, h.y, h.r, h.r, { s: 'steel', t: 18 }); for (let i = 0; i < 6; i++) g.line([[h.x, h.y], [h.x + h.r * cos(i * PI / 3), h.y + h.r * sin(i * PI / 3)]], { t: 9, s: 'steel' }); g.circle(h.x, h.y, 22, { f: 'brass' }); g.rect(D.drive.x - 75, D.drive.y - 24, D.drive.x + 75, D.drive.y + 24, { f: 'brass' }, 6);
      for (const y of [D.dial.hour, D.dial.year]) g.circle(D.dial.x, y, D.dial.r + 7, { f: 'brass' }).circle(D.dial.x, y, D.dial.r, { f: 'silver' }).line([[D.dial.x, y], [D.dial.x + 30, y + 50]], { s: 'ink', w: 2 });
      g.rect(DRUM.x - 5, 236, DRUM.x + 5, 706, { f: 'steel' }).rect(DRUM.x - D.drum.r - 4, D.drum.y0 - 8, DRUM.x + D.drum.r + 4, D.drum.y1 + 8, { f: 'brass' }).rect(DRUM.x - D.drum.r, D.paper.y0, DRUM.x + D.drum.r, D.paper.y1, { f: 'paper' }).rect(DRUM.x - 77, 256, DRUM.x + 77, 270, { f: 'brass' });
      const pts = W.line(RUN, REST).map((q) => { const o = onPaper(REST - q.t); return o && cos(o[2]) > 0 && o[2] > SHEET.left.az ? [DRUM.x + o[0], D.paper.mid + q.h] : null; }).filter(Boolean); g.line(pts, { s: 'ink', w: 1 });
      for (const x of [398, 420]) g.rect(x - 4, 244, x + 4, 712, { f: 'steel', w: 0.8 }); g.rect(386, penY - 26, 436, penY + 26, { f: 'brass' }, 5);
      g.shape([[CARD.x - CARD.w / 2, 80], [CARD.x + CARD.w / 2, 80], [CARD.x + CARD.w / 2, CARD.y + CARD.h * cos(CARD.lean * RAD)], [CARD.x - CARD.w / 2, CARD.y + CARD.h * cos(CARD.lean * RAD)]], { f: 'silver' });
      g.dim([-500, 0], [500, 0], undefined, -64).dim([-500, 0], [-500, D.all.h], undefined, 60).dim([UNITS[0].x, 1660], [UNITS[2].x, 1660], undefined, 96).note([UNITS[0].x, pulley(0)], [-560, 1500], '滑輪').note([UNITS[0].x, UNITS[0].y], [-560, 1330], '曲柄').note([strand(11), 1100], [560, 1180], '繩子到筆').note([DRUM.x + 60, 600], [560, 640], '一個月的潮').note([D.dial.x + 40, D.dial.year], [560, 840], '年份盤 365 天');
    },
    side(g) {
      base(g, true); g.rect(S.z0, S.y0, S.z1, S.y0 + 46, { f: 'frame' }).rect(S.z0, S.y0, S.z0 + 30, S.y1, { f: 'frame' }).rect(S.z1 - 32, S.y0, S.z1, S.y1, { f: 'frame' }).rect(S.z0, 688, S.z1, 726, { f: 'frame' }).rect(S.z0, 1168, S.z1, 1212, { f: 'frame' }).rect(S.z0, 1624, S.z1, S.y1, { f: 'frame' });
      for (const [a, b] of [[688, 0], [1168, 0], [1624, 0]]) { const z0 = S.z0 + 30, z1 = S.z1 - 32, r = (z1 - z0) / 2, c = (z0 + z1) / 2; for (const s of [-1, 1]) g.shape([[c + s * r, a], [c, a], ...range(9, (i) => [c + s * r * sin(i * PI / 16), a - r + r * cos(i * PI / 16)])], { f: 'frame', w: 0.6 }); }
      for (const w of WHEELS) if (w.kind === 'spur') { const h = 3, q = w.r + w.m; g.rect(w.c[2] - h, w.c[1] - q, w.c[2] + h, w.c[1] + q, { f: 'brass', w: 0.6 }); } for (const s of [-1, 0, 1]) g.rect(D.back.z - D.back.t / 2, D.mid + s * D.reach - D.back.h / 2, D.back.z + D.back.t / 2, D.mid + s * D.reach + D.back.h / 2, { f: 'brass', w: 0.8 }).rect(D.back.z, D.mid + s * D.reach - 6, -8, D.mid + s * D.reach + 6, { f: 'steel', w: 0.6 }); g.rect(-118, 1184, -14, 1196, { f: 'steel', w: 0.8 }).rect(DRUM.z - D.drum.r - 4, D.drum.y0 - 8, DRUM.z + D.drum.r + 4, D.drum.y1 + 8, { f: 'brass' }).rect(DRUM.z - D.drum.r, D.paper.y0, DRUM.z + D.drum.r, D.paper.y1, { f: 'paper' }).rect(DRUM.z - 77, 256, DRUM.z + 77, 270, { f: 'brass' }).rect(DRUM.z + D.roll.dz - D.roll.r, 262, DRUM.z + D.roll.dz + D.roll.r, 668, { f: 'brass' }).rect(D.line - 6, 244, D.line + 6, 1190, { f: 'steel' });
      const lo = Math.min(...UNITS.map((u) => pulley(u.i))), hi = Math.max(...UNITS.map((u) => pulley(u.i))); for (const u of UNITS) { const y = u.y + W.rise(SET, u.i, REST); g.rect(0, u.y - 65, 2.5, u.y + 65, { f: 'silver', w: 0.6 }).rect(4, u.y - 50, 10, u.y + 50, { f: 'brass', w: 0.6 }).rect(14, y - 12, 22, y + 12, { f: 'steel', w: 0.6 }).rect(22, y - 5, 30, y + 5, { f: 'steel', w: 0.6 }); for (const s of [-1, 1]) g.rect(0, u.y + s * 78 - 8, 26, u.y + s * 78 + 8, { f: 'brass', w: 0.6 }); } g.rect(52, lo - 39, 64, 860, { f: 'brass' }).rect(52, 1520, 64, Math.max(hi, GUIDE.y) + 39, { f: 'brass' }).rect(10, lo - 5, 66, lo + 5, { f: 'brass' }).rect(10, hi - 5, 66, hi + 5, { f: 'brass' }).line([[58, lo], [58, hi]], { t: 2.4, s: 'cord' });
      g.rect(14, lo, 22, hi, { f: 'steel', w: 0.7 }); g.rect(0, D.hand.y - 9, 74, D.hand.y + 9, { f: 'steel' }).rect(D.hand.z - 9, D.hand.y - D.hand.r - 9, D.hand.z + 9, D.hand.y + D.hand.r + 9, { f: 'steel' }); for (const y of [D.dial.hour, D.dial.year]) g.rect(0, y - 87, 14, y + 87, { f: 'brass' });
      g.rect(58, 244, 74, 712, { f: 'steel', w: 0.7 }).rect(40, penY - 26, 84, penY + 26, { f: 'brass' });
      g.rect(-234, C.y0, 104, C.y1, { f: 'wood' }, 8).rect(26, C.y1, 52, 1786, { f: 'wood' }).ellipse(39, 1798, 15, 22, { f: 'brass' }).ellipse(39, 1744, 20, 36, { f: 'brass' });
      const a = CARD.lean * RAD, z = CARD.z, y = CARD.y; const h = CARD.h + 4, b = z + 30; g.shape([[b + 4, y], [b + 4 - h * sin(a), y + h * cos(a)], [b - 4 - h * sin(a), y + h * cos(a)], [b - 4, y]], { f: 'silver' }).shape([[z - 58, 80], [z - 24, 180], [z - 17, 178], [z - 50, 80]], { f: 'wood' }).rect(z - 43, 78, z + 31, 92, { f: 'wood' }).rect(b - 4, 88, b + 14, 98, { f: 'brass' });
      g.dim([-385, 0], [385, 0], undefined, -64).dim([S.z1, S.y0], [S.z1, S.y1], undefined, -150).note([-38, 1300], [-352, 1330], '兩層齒輪').note([D.line, 900], [-352, 900], '直軸').note([D.line, 1190], [-352, 1120], '長軸：半天一圈').note([DRUM.z, 420], [-352, 420], '紙筒').note([58, 1000], [330, 1040], '繩子');
    },
    top(g) {
      g.rect(-500, -385, 500, 385, { f: 'wood' }, 8).rect(-D.plinth.w / 2, -D.plinth.z - D.plinth.d / 2, D.plinth.w / 2, -D.plinth.z + D.plinth.d / 2, { f: 'wood' }, 3).circle(D.hand.x + D.hand.r, -140, 9, { f: 'wood' }).rect(D.hand.x - D.hand.r, -75, D.hand.x + D.hand.r, -57, { f: 'steel' });
      g.rect(CARD.x - CARD.w / 2, -CARD.z - 34, CARD.x + CARD.w / 2, -CARD.z + 40 + 18, { f: 'silver' }).rect(-500, -104, 500, 234, { f: 'wood' }, 8).rect(-352, -52, 352, -26, { f: 'wood' }); for (const s of [-1, 0, 1]) g.circle(s * 440, -39, s ? 20 : 15, { f: 'brass' });
      g.line([[-440, -D.line], [330, -D.line]], { w: 1.4, dash: '6 4', s: '#ffffff' }).ellipse(DRUM.x, -DRUM.z, D.drum.r, D.drum.r, { w: 1.4, dash: '6 4', s: '#ffffff' }); for (const s of [-1, 1]) g.circle(DRUM.x + s * D.roll.dx, -DRUM.z - D.roll.dz, D.roll.r, { w: 1.2, dash: '5 4', s: '#ffffff' });
      for (const u of UNITS) g.line([[u.x, 0], [u.x, -D.line]], { w: 1, dash: '3 3', s: '#ffffff' }); g.dim([-500, -385], [500, -385], undefined, -50).dim([500, -385], [500, 385], undefined, -50).note([DRUM.x, -DRUM.z], [560, 160], '紙筒在下面').note([-200, -D.line], [-560, 200], '長軸');
    },
  },
});
