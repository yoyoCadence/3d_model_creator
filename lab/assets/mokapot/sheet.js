// 摩卡壺: stovetop moka pot on a small gas burner, with a cup. Sizes in size.js, what happens inside in physics.js. Millimetres. Spout to -x, handle to +x, burner knob to +z.
import { defineSheet } from '../../kit/sheet.js';
import { spline } from '../../kit/geo.js';
import { BED, BOILER, D, EAR, FUNNEL, GRIP, LIP, PI, TOP, TANK, cupIn, facet, spout } from './size.js';
export { D };
const S = D.stove, Y = S.top, C = D.cup, up = (pts) => pts.map(([x, y]) => [x, y + Y]), w18 = PI / D.facets;
const outB = BOILER.slice(2, 15), outT = TOP.slice(0, 14), H = Y + D.height;

export default defineSheet({
  id: 'mokapot', title: '摩卡壺', sub: '三杯份的爐上咖啡壺；壺身連蓋鈕高一百六十公釐', unit: 'mm', grid: 20,
  bounds: { x: [D.board.at[0] - D.board.w / 2, 96], y: [0, H], z: [-S.w / 2 - 21, S.knob[2] + 19.3] },
  palette: [
    { key: 'alu', name: '鑄鋁', hex: '#d4d8da' }, { key: 'shade', name: '鋁的暗面', hex: '#aeb4b8' }, { key: 'wood', name: '木把手', hex: '#7b4a2a' }, { key: 'brass', name: '黃銅安全閥', hex: '#d6a448' },
    { key: 'enamel', name: '琺瑯爐身', hex: '#e9e0cb' }, { key: 'iron', name: '鑄鐵爐架', hex: '#2b2c2e' }, { key: 'china', name: '白瓷', hex: '#f6f3ec' }, { key: 'cut', name: '剖面', hex: '#c9442c' }, { key: 'water', name: '水', hex: '#7cc3ec' },
  ],
  notes: ['十個平面的壺身，下壺寬 90、總高 160 公釐', `下壺裝水 ${TANK.ml(TANK.y(130)).toFixed(0)} 毫升，水面在安全閥下方`, `粉杯裝 16 公克咖啡粉，粉層厚 ${(BED.y1 - BED.y0).toFixed(0)} 公釐`, '前半邊可以整塊拿開，紅色是剖面', '上壺用螺紋鎖在下壺上，螺距 3 公釐'],
  views: { front, side, top },
});
const cone = (p, pts, k, f) => p.shape([...pts.map(([r, y, q]) => [r * (q ? k : 1), y + Y]), ...pts.slice().reverse().map(([r, y, q]) => [-r * (q ? k : 1), y + Y])], { f });
function burnerFront(p, knob) { const w = S.w / 2; for (const s of [-1, 1]) p.rect(s * 64 - 9.4, 0, s * 64 + 9.4, 7.6, { f: 'iron' }); p.rect(-w, S.y0, w, S.y1, { f: 'enamel' }, 3).rect(-S.burner - 1, S.y1, S.burner + 1, S.head + 2.1, { f: 'shade' }); p.rect(-79.6, S.y1, 79.6, S.y1 + 4, { f: 'iron' }, 1); for (const k of [-1, 1]) p.shape([[k * 11, Y], [k * 51, Y], [k * 55.5, Y - 3], [k * 58, S.y1], [k * 51, S.y1], [k * 50, Y - 8], [k * 46, Y - 7], [k * 13, Y - 5.4]], { f: 'iron' }); if (knob) p.circle(0, S.knob[1], S.knobR + 3, { f: 'shade' }).circle(0, S.knob[1], S.knobR, { f: 'iron' }).line([[0, S.knob[1] + 3], [0, S.knob[1] + 11]], { w: 1.6, s: 'enamel' }); }
const B = D.board;
function boardFront(p) { const [x] = B.at, [w, h] = B.base, y = B.y0 + B.h / 2; p.rect(x - w / 2, 0, x + w / 2, h, { f: 'wood' }, 2); for (const s of [-1, 1]) p.rect(x + s * 34 - 2.6, h, x + s * 34 + 2.6, B.y0, { f: 'brass' }); p.rect(x - B.w / 2, B.y0, x + B.w / 2, B.y0 + B.h, { f: 'enamel' }, 9); for (const s of [-1, 1]) { p.circle(x + s * B.dx, y, B.r + 2.2, { f: 'brass' }).circle(x + s * B.dx, y, B.r - 0.8, { f: 'china' }); const a = (s < 0 ? (20 / 150 * 2 - 1) : -1) * B.sweep; p.line([[x + s * B.dx, y], [x + s * B.dx + 19 * Math.sin(a), y + 19 * Math.cos(a)]], { w: 1.4, s: 'cut' }); } }
function cupShape(p, x) { const o = []; for (let i = 0; i <= 8; i++) { const y = C.y0 + (C.h - C.y0) * i / 8; o.push([Math.min(C.r, cupIn(y + 1.4) + 2), y]); } p.shape([[x - C.saucer, 9.6], [x - C.saucer, 10.5], [x + C.saucer, 10.5], [x + C.saucer, 9.6], [x + 26, 1.4], [x + 25, 0], [x - 25, 0], [x - 26, 1.4]], { f: 'china' }).shape([...o.map(([r, y]) => [x + r, y]), ...o.slice().reverse().map(([r, y]) => [x - r, y])], { f: 'china' }).shape(ear.map(([a, y]) => [x + a, y]), { f: 'china' }); }
/** Outline of a bent bar: middle line and half thickness. */
const bar = (path, half, from = -1e9) => { const c = spline(path), q = []; for (let i = 0; i <= 40; i++) { const p = c(i / 40), a = c(Math.max(0, i / 40 - 0.01)), b = c(Math.min(1, i / 40 + 0.01)), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (p[0] > from || p[1] < 112) q.push([p, [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], half(i / 40)]); } return [...q.map(([p, n, h]) => [p[0] + n[0] * h, p[1] + n[1] * h]), ...q.slice().reverse().map(([p, n, h]) => [p[0] - n[0] * h, p[1] - n[1] * h])]; };
const grip = bar(GRIP.path, GRIP.half, GRIP.from), ear = bar(EAR, (t) => 1.9 + 0.7 * Math.abs(2 * t - 1) ** 3);
function front(p) {
  const x = C.at[0]; boardFront(p); burnerFront(p, true); cupShape(p, x); p.shape(up([[44.6, 104], [44.6, 119], [68, 119.6], [68, 114.6], [58, 114.6], [49, 110], [46.4, 104]]), { f: 'shade' }).shape(up(grip), { f: 'wood' });
  cone(p, outB, 1, 'alu'); p.shape(up([...outT.map(([r, y]) => [r, y]), ...outT.slice().reverse().map(([r, y]) => [-r - spout(PI, y), y])]), { f: 'alu' });
  p.shape(up([[47.7, 128.2], [47.7, 130], [46.4, 131.6], [40, 134.4], [28, 138.9], [16, 142.4], [8.4, 144.6], [7.6, 146], [-7.6, 146], [-8.4, 144.6], [-16, 142.4], [-28, 138.9], [-42, 134], [LIP[0] - 1, 131], [LIP[0] - 1.3, 128.2]]), { f: 'alu' }).shape(up([[46, 121.5], [52.6, 127.6], [52.4, 131.8], [46, 133]]), { f: 'shade' });
  p.shape(up([[4.6, 146], [4.6, 149], [6.8, 150.4], [8.6, 155], [7.4, 158.2], [4.6, 159.7], [-4.6, 159.7], [-7.4, 158.2], [-8.6, 155], [-6.8, 150.4], [-4.6, 149], [-4.6, 146]]), { f: 'wood' });
  const v = D.valve.y; p.rect(-41.4, Y + v - 7.8, -40, Y + v + 7.8, { f: 'brass' }).rect(-46.6, Y + v - 6.8, -41.4, Y + v + 6.8, { f: 'brass' }).rect(-52.3, Y + v - 4.7, -46.6, Y + v + 4.7, { f: 'brass' });
  for (const [r0, y0, r1, y1] of [[45, 5, 38.5, 48], [36.9, 75, 46.6, 124]]) for (const a of [0, 1, 2, 3, 4]) { const q = (a + 0.5) * 2 * w18, k = 1 / Math.cos(w18); p.line([[r0 * k * Math.cos(q), y0 + Y], [r1 * k * Math.cos(q), y1 + Y]], { w: 0.7 }); }
  p.line(up(FUNNEL.slice(13, 19).map(([r, y]) => [r, y])), { w: 0.8, dash: '3 3' }).line(up([[-5.4, 6.5], [-5.4, 31], [-8, 34], [-26, 43.6], [-27.9, 45], [-28.2, 65]]), { w: 0.8, dash: '3 3' }).line(up([[28, 45], [28.2, 65]]), { w: 0.8, dash: '3 3' }).line(up([[-41, TANK.y(130)], [41, TANK.y(130)]]), { w: 1, s: 'water' });
  p.dim([100, Y], [100, H], '160 mm', -6).dim([-45, Y], [45, Y], '90 mm', 0).note([-52, Y + v], [-78, 124], '安全閥').note([80, Y + 100], [96, 40], '木把手').note([B.at[0], B.y0 + B.h], [-160, 140], '水溫與壓力').note([0, Y + 55], [-96, 176], '粉杯與吸水管（虛線）').note([LIP[0], Y + 126], [-110, 206], '壺嘴');
}
function side(p) {
  // seen from -x: h = z
  { const z = B.at[2], [, h, d] = B.base; p.rect(z - d / 2, 0, z + d / 2, h, { f: 'wood' }, 2).rect(z - 2.4, h, z + 2.4, B.y0, { f: 'brass' }).rect(z - 2.5, B.y0, z + 2.5, B.y0 + B.h, { f: 'enamel' }).rect(z + 2.4, B.y0 + 4, z + 6.2, B.y0 + B.h - 4, { f: 'brass' }); }
  burnerFront(p, false); p.rect(S.knob[2], S.knob[1] - S.knobR - 3, S.knob[2] + 1.2, S.knob[1] + S.knobR + 3, { f: 'shade' }).rect(S.knob[2], S.knob[1] - S.knobR, S.knob[2] + 2.8, S.knob[1] + S.knobR, { f: 'iron' }).shape([[S.knob[2] + 2, S.knob[1] - S.knobR + 1.6], [S.knob[2] + 17, S.knob[1] - S.knobR + 3], [S.knob[2] + 19, S.knob[1] - S.knobR + 5], [S.knob[2] + 19, S.knob[1] + S.knobR - 5], [S.knob[2] + 17, S.knob[1] + S.knobR - 3], [S.knob[2] + 2, S.knob[1] + S.knobR - 1.6]], { f: 'iron' });
  const w = -S.w / 2; p.rect(w - 5, 20, w, 34, { f: 'brass' }).rect(w - 21, 22.4, w - 5, 31.6, { f: 'brass' });
  const k = facet(PI / 2, 1); cone(p, outB, k, 'alu'); cone(p, outT, k, 'alu'); cone(p, [[47.7 * k, 128.2], [47.7 * k, 130], [46.4 * k, 131.6], [40 * k, 134.4], [28 * k, 138.9], [16 * k, 142.4], [8.4, 144.6], [7.6, 146]], 1, 'alu'); p.shape(up([[4.6, 146], [4.6, 149], [6.8, 150.4], [8.6, 155], [7.4, 158.2], [4.6, 159.7], [-4.6, 159.7], [-7.4, 158.2], [-8.6, 155], [-6.8, 150.4], [-4.6, 149], [-4.6, 146]]), { f: 'wood' });
  p.circle(0, Y + D.valve.y, 7.8, { f: 'brass' }).circle(0, Y + D.valve.y, 1.7, { f: 'iron' }); cupShape2(p); p.note([0, Y + D.valve.y], [70, 80], '安全閥').note([0, 60], [-78, 120], '杯子在前面');
}
function cupShape2(p) { const o = []; for (let i = 0; i <= 8; i++) { const y = C.y0 + (C.h - C.y0) * i / 8; o.push([Math.min(C.r, cupIn(y + 1.4) + 2), y]); } p.shape([[-C.saucer, 9.6], [-C.saucer, 10.5], [C.saucer, 10.5], [C.saucer, 9.6], [26, 1.4], [25, 0], [-25, 0], [-26, 1.4]], { f: 'china' }).shape([...o, ...o.slice().reverse().map(([r, y]) => [-r, y])], { f: 'china' }); }
function top(p) {
  // v = -z
  const w = S.w / 2, x = C.at[0]; p.rect(-w, -w, w, w, { f: 'enamel' }, 24).rect(-7, w, 7, w + 5, { f: 'brass' }).rect(-5.4, w + 5, 5.4, w + 21, { f: 'brass' }).rect(-S.knobR - 3, -w - 1.2, S.knobR + 3, -w, { f: 'shade' }).rect(-S.knobR + 1.6, -w - 19, S.knobR - 1.6, -w, { f: 'iron' }, 3);
  { const [bx, , bz] = B.at; p.rect(bx - B.base[0] / 2, -bz - B.base[2] / 2, bx + B.base[0] / 2, -bz + B.base[2] / 2, { f: 'wood' }, 5).rect(bx - B.w / 2, -bz - 2.5, bx + B.w / 2, -bz + 2.5, { f: 'enamel' }).rect(bx - B.dx - B.r - 2.2, -bz - 6.2, bx + B.dx + B.r + 2.2, -bz - 2.4, { f: 'brass' }).line([[bx + 2, -bz + 17], [bx + 18, -bz + 33], [bx + 50, -bz + 25], [bx + 59, -bz - 12], [bx + 67, -bz - 24]], { w: 1.6 }); }
  p.circle(0, 0, 79.6, { f: 'iron' }).circle(0, 0, 72.4, { f: 'enamel' }); for (const a of [45, 135, 225, 315]) { const c = Math.cos(a * PI / 180), s = Math.sin(a * PI / 180); p.shape([[20 * c - 2.5 * s, 20 * s + 2.5 * c], [76 * c - 2.5 * s, 76 * s + 2.5 * c], [76 * c + 2.5 * s, 76 * s - 2.5 * c], [20 * c + 2.5 * s, 20 * s - 2.5 * c]], { f: 'iron' }); }
  p.circle(x, 0, C.saucer, { f: 'china' }).circle(x, 0, C.r, { f: 'china' }).circle(x, 0, C.r - 2.4, { f: 'shade' }).rect(x + 30, -3.6, x + 47.6, 3.6, { f: 'china' }, 2);
  p.rect(44, -6.6, 61, 6.6, { f: 'shade' }).rect(60, -7.6, 92, 7.6, { f: 'wood' }, 6); const o = []; for (let i = 0; i < 80; i++) { const a = i / 80 * 2 * PI, r = 47.7 * facet(a, 1) + spout(a, 127.8); o.push([r * Math.cos(a), r * Math.sin(a)]); } p.shape(o, { f: 'alu' }).rect(46, -8, 53, 8, { f: 'shade' }).circle(0, 0, 8.6, { f: 'wood' });
  p.dim([-w, w], [w, w], '172 mm', 10).note([x, 20], [-170, 84], '杯碟').note([LIP[0], 0], [-88, -60], '壺嘴');
}
