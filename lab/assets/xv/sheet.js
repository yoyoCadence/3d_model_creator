// 氣動開關閥 (XV) — three-view sheet. Drawn before the model; model.js reads every number from D.
// Heights called "above CL" are measured from the pipe centre line, which lies D.cl above the floor.
import { defineSheet } from '../../kit/sheet.js';

export const D = {
  cl: 165,                                                                        // pipe centre line above the floor
  pipe: { od: 114.3, id: 102.26, stub: 92 },                                      // NPS 4 sch 40
  fl: { od: 254, t: 31.8, rf: 157.2, bc: 200.2, n: 8, hole: 22.2, bolt: 19.1, hub: 146, len: 85.9, gasket: 3.2 }, // ASME B16.5 class 300
  valve: { ff: 305, bore: 100, ball: 160, cavity: 83, split: 52, splitR: 122, closure: 74, studs: 107, stud: 16 },
  // cast body outside, [x, radius], from the left end flange to the body joint
  body: [[-121, 84], [-117, 77], [-109, 73.5], [-99, 75], [-86, 84], [-72, 94.5], [-52, 100.5], [-24, 102.5], [4, 103], [14, 106], [20, 114], [22, 122], [52, 122]],
  // closure outside, from its joint flange to the right end flange
  tail: [[74, 92], [78, 87], [88, 79.5], [99, 75], [109, 73.5], [117, 77], [121, 84]],
  seat: { id: 102, od: 129, back: 69 },                                           // PTFE ring, touches the ball 45 degrees off the flow axis
  stem: { r: 15, collar: 23, box: 21.5, boxY: [104, 134], top: 192, square: 22 },  // above CL
  pad: { y: 136, half: 48, pcd: 102 },                                            // ISO 5211 F10
  bracket: { y0: 136, y1: 216, w: 112, d: 100, t: 8 },
  coupling: { r: 25, y0: 168 },
  act: { y: 313, up: 95, down: 97, w: 87, rTop: 52, rBot: 36, body: 150, end: 213, bore: 160, shaft: 30, screw: [61.9, 69.9], stop: 236 },
  gear: { m: 4, z: 14, face: 40 },                                                // pitch radius 28 -> piston travel 28 x pi/2 = 44
  piston: { face: 58, rim: 26, web: 14 },                                         // inner face from the middle when closed, rim and web thickness
  spring: { n: 6, ring: 47, r: 17.5, wire: 5, turns: 8, to: 203 },
  box: { y: 454, w: 146, d: 108, h: 52, lid: 34, r: 16, dome: 36, domeH: 46 },    // limit switch box, y above CL
  sov: { x: 48, y: 22, z0: 87, z1: 129, port: 26, portZ: 112, coil: [58, 126], coilY: 27, coilZ: [90, 146], spool: 6 },
  afr: { x: -132, y: 200, z: 112, half: 24, port: 34, bonnet: 74, knob: 92, bowl: 88, drain: 99, gauge: 23, gaugeZ: 176 },
  air: { x: -238, half: 20, lever: 52, end: -296 },                               // isolation valve on the air supply
  shoe: { x: 288, w: 90, d: 168, t: 10 },
};
const { cl, act: A, fl: F, valve: V, pipe: P, box: B, afr: R, sov: S } = D;
export const TRAVEL = D.gear.m * D.gear.z / 2 * Math.PI / 2;                      // rack travel for exactly 90 degrees
export const FACE = V.ff / 2 + F.gasket;                                          // face of the mating flange
export const END = FACE + F.len + P.stub;                                         // cut end of the pipe
const TOP = cl + B.y + B.h + B.lid + B.domeH;

/** Outline of the actuator extrusion in (z, y), y from the bore axis. grooves: false = plain (end caps). */
export function profile({ grooves = true, grow = 0, arc = 10 } = {}) {
  const w = A.w + grow, up = A.up + grow, dn = A.down + grow, rt = A.rTop + grow, rb = A.rBot + grow, pts = [], N = [];
  const corner = (cz, cy, r, a0) => { for (let i = 0; i <= arc; i++) { const a = (a0 + 90 * i / arc) * Math.PI / 180; pts.push([cz + r * Math.cos(a), cy + r * Math.sin(a)]); N.push([Math.cos(a), Math.sin(a)]); } };
  corner(w - rt, up - rt, rt, 0); corner(-w + rt, up - rt, rt, 90); corner(-w + rb, -dn + rb, rb, 180); corner(w - rb, -dn + rb, rb, 270);
  if (!grooves) return pts;
  // walk round the outline by length and sink a rounded slot wherever one is due
  const n = pts.length, L = [0]; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const at = (q) => { const s = ((q % L[n]) + L[n]) % L[n]; let i = 0; while (i < n - 1 && L[i + 1] < s) i++; const t = (s - L[i]) / (L[i + 1] - L[i]), a = pts[i], b = pts[(i + 1) % n], u = N[i], v = N[(i + 1) % n], m = [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t], l = Math.hypot(...m); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, m[0] / l, m[1] / l]; };
  const mid = (c) => (L[c * (arc + 1)] + L[c * (arc + 1) + arc]) / 2, slots = [];   // corners 0..3: top front, top back, bottom back, bottom front
  for (const c of [0, 1]) for (const k of [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5]) slots.push(mid(c) + k * 12.4);
  for (const c of [2, 3]) for (const k of [-2, -1, 0, 1, 2]) slots.push(mid(c) + k * 12.4);
  const cuts = slots.map((s) => (s + L[n]) % L[n]).sort((a, b) => a - b), W = 3.3, deep = 5, inSlot = (s) => cuts.some((c) => Math.abs(s - c) < W + 0.8);
  const marks = [...L.slice(0, n).filter((s) => !inSlot(s)).map((s) => [s, 0]), ...cuts.flatMap((c) => [[c - W - 0.7, 0], [c - W, 0.7], [c - W + 0.5, deep - 1.6], [c - W + 1.9, deep], [c + W - 1.9, deep], [c + W - 0.5, deep - 1.6], [c + W, 0.7], [c + W + 0.7, 0]])].sort((a, b) => a[0] - b[0]);
  return marks.map(([s, d]) => { const [z, y, nz, ny] = at(s); return [z - nz * d, y - ny * d]; });
}

// ---------------------------------------------------------------- the drawing
const up = (y) => cl + y, yc = up(A.y), rev = (rows) => [...rows.map(([x, r]) => [x, cl + r]), ...rows.slice().reverse().map(([x, r]) => [x, cl - r])], rv = (rows) => [...rows, ...rows.slice().reverse().map(([x, r]) => [x, -r])];
const stations = (n, r, off = 0.5) => [...new Set(Array.from({ length: n }, (_, i) => Math.round(r * Math.sin((i + off) / n * 2 * Math.PI) * 10) / 10))];
const HUB = [[FACE + F.t, F.hub / 2 + 3], [FACE + F.t + 4, F.hub / 2], [FACE + F.len - 16, P.od / 2 + 2], [FACE + F.len, P.od / 2]];
const CAP = (k, w0, w1) => { const b = A.body, e = A.end; return [[k * b, w0], [k * (e - 14), w0 + 3], [k * (e - 4), w0 + 9], [k * e, w0 + 22], [k * e, w1 - 22], [k * (e - 4), w1 - 9], [k * (e - 14), w1 - 3], [k * b, w1]]; };
const dome = (g, t) => { const r = B.dome, h = t + B.domeH; g.rect(-r - 4, t, r + 4, t + 6, { f: 'black' }, 2); g.path([['M', -r, t + 5], ['L', -r, t + 34], ['Q', -r, h, -r + 13, h], ['L', r - 13, h], ['Q', r, h, r, t + 34], ['L', r, t + 5], ['Z']], { f: '#3a4148' }); };
const filterBody = (g, x) => { // bonnet, bowl and drain look the same from the front and the side
  g.shape([[x - 22, up(R.y + 22)], [x + 22, up(R.y + 22)], [x + 21, up(R.y + 52)], [x + 12, up(R.y + R.bonnet)], [x - 12, up(R.y + R.bonnet)], [x - 21, up(R.y + 52)]], { f: 'alu' }); g.rect(x - 5, up(R.y + R.bonnet), x + 5, up(R.y + R.knob), { f: 'steel', w: 1 });
  g.path([['M', x - 22, up(R.y - 22)], ['L', x - 22, up(R.y - 72)], ['Q', x - 22, up(R.y - R.bowl), x - 8, up(R.y - R.bowl)], ['L', x + 8, up(R.y - R.bowl)], ['Q', x + 22, up(R.y - R.bowl), x + 22, up(R.y - 72)], ['L', x + 22, up(R.y - 22)], ['Z']], { f: 'alu' }); g.rect(x - 5, up(R.y - R.drain), x + 5, up(R.y - R.bowl), { f: 'bronze', w: 1 });
};
const boltRows = (g, n, bc, c) => { for (const k of [-1, 1]) for (const v of stations(n, bc / 2)) { const i = V.ff / 2 - F.t, o = FACE + F.t; for (const [a, b] of [[i - 19, i], [o, o + 19]]) g.rect(k * a, c + v - 15.9, k * b, c + v + 15.9, { f: 'steel', w: 1 }, 2); for (const [a, b] of [[i - 24, i - 19], [o + 19, o + 24]]) g.rect(k * a, c + v - 9.5, k * b, c + v + 9.5, { f: 'steel', w: 1 }); } };

export default defineSheet({
  id: 'xv', title: '氣動開關閥 XV／SDV', sub: 'NPS 4 Class 300 全通徑浮動球閥　·　彈簧復歸齒條齒輪執行機構（失氣關 FC）　·　面對面 305 mm　·　總高 751 mm', unit: 'mm', grid: 50, layout: 'tall',
  bounds: { x: [-END, END], y: [0, TOP], z: [-F.od / 2, R.gaugeZ] },
  palette: [
    { key: 'valve', name: '閥體 銀灰漆', hex: '#98a2a8' }, { key: 'act', name: '執行機構 鋁擠型', hex: '#2a629b' }, { key: 'cap', name: '端蓋 鑄鋁', hex: '#1f4a78' }, { key: 'pipe', name: '管線與配對法蘭', hex: '#6d757b' },
    { key: 'steel', name: '不鏽鋼（支架、管件、螺栓）', hex: '#c3c8cc' }, { key: 'black', name: '極限開關盒、線圈', hex: '#2b2f34' }, { key: 'red', name: '指示器 關 SHUT', hex: '#c92a20' }, { key: 'yellow', name: '指示器 開 OPEN', hex: '#f3b90a' },
    { key: 'alu', name: '電磁閥體、調壓過濾器', hex: '#a9afb3' }, { key: 'bronze', name: '消音器 燒結青銅', hex: '#a9824a' }, { key: 'dial', name: '壓力表面', hex: '#f4f4f0' },
  ],
  notes: ['由下往上五層：管線、球閥、ISO 5211 支架、執行機構、開關盒', '附件分區：左前過濾器、正前電磁閥、右前線圈、上方開關盒', '擠型截面有散熱溝與四個螺栓凸角，不是方盒', '小齒輪節圓半徑 28：行程 28 × π/2 = 44.0 mm，剛好 90°', '虛線是內部（關閉位置）：球、閥座、活塞與齒條、小齒輪', '消音器朝下，雨水進不去'],
  views: {
    front(g) {
      const hid = { s: '#22384d', w: 1.1, dash: '5 4' };
      for (const k of [-1, 1]) { const x = k * D.shoe.x, w = D.shoe.w / 2; g.rect(x - w, 0, x + w, D.shoe.t, { f: 'pipe' }); g.rect(x - w + 8, D.shoe.t, x + w - 8, cl - P.od / 2, { f: 'pipe' }); g.line([[x - w + 16, D.shoe.t], [x - w + 16, 100]], { w: 0.8 }); g.line([[x + w - 16, D.shoe.t], [x + w - 16, 100]], { w: 0.8 }); }
      for (const k of [-1, 1]) {
        g.rect(k * (FACE + F.len - 1), cl - P.od / 2, k * END, cl + P.od / 2, { f: 'pipe' }); g.shape(rev(HUB.map(([x, r]) => [k * x, r])), { f: 'pipe' });
        g.rect(k * (V.ff / 2 - 2), cl - F.rf / 2, k * (FACE + 3), cl + F.rf / 2, { f: 'steel', w: 1 }); g.rect(k * (FACE + 2), cl - F.od / 2, k * (FACE + F.t), cl + F.od / 2, { f: 'pipe' }, 1.5);
      }
      // valve: body, closure, end flanges, body studs
      g.shape(rev(D.body), { f: 'valve', w: 1.6 }); g.shape(rev([[V.split, V.splitR], [V.closure, V.splitR], ...D.tail]), { f: 'valve', w: 1.6 });
      for (const k of [-1, 1]) g.rect(k * (V.ff / 2 - F.t), cl - F.od / 2, k * (V.ff / 2 - 2), cl + F.od / 2, { f: 'valve', w: 1.6 }, 1.5);
      for (const y of stations(8, V.studs, 0)) { g.rect(V.closure, cl + y - 13, V.closure + 16, cl + y + 13, { f: 'steel', w: 1 }, 1); g.rect(V.closure + 16, cl + y - 8, V.closure + 21, cl + y + 8, { f: 'steel', w: 1 }); }
      boltRows(g, 8, F.bc, cl);
      g.shape([[-46, up(92)], [46, up(92)], [40, up(108)], [48, up(118)], [48, up(136)], [-48, up(136)], [-48, up(118)], [-40, up(108)]], { f: 'valve', w: 1.4 });
      g.rect(-36, cl - 20, 26, cl + 20, { f: 'steel', w: 1 }, 2); for (const y of [11, 1, -9]) g.line([[-29, cl + y], [18, cl + y]], { w: y === 11 ? 3 : 1.2 }); g.rect(-19, cl - 113, 11, cl - 98, { f: 'valve', w: 1.2 }, 2); g.rect(-13, cl - 121, 5, cl - 113, { f: 'steel', w: 1 }, 1);
      // bracket (open to the front), gland, stem, coupling
      const K = D.bracket, w = K.w / 2; g.rect(-w, up(K.y0), w, up(K.y1), { f: 'steel' }, 7); g.rect(-w + K.t, up(K.y0 + K.t), w - K.t, up(K.y1 - K.t), { f: '#59636b', w: 1 }, 4);
      for (const x of [-36, 36]) g.rect(x - 7.5, up(144), x + 7.5, up(150), { f: '#aab0b5', w: 0.8 }); g.rect(-34, up(146), 34, up(155), { f: 'steel', w: 1 }, 1); for (const x of [-26, 26]) g.rect(x - 6.5, up(155), x + 6.5, up(164), { f: 'steel', w: 1 }); g.rect(-15, up(155), 15, up(170), { f: 'steel', w: 1 }); g.rect(-D.coupling.r, up(D.coupling.y0), D.coupling.r, up(208), { f: '#aeb5ba' });
      // actuator: extrusion with its ribs, end caps, stop screws
      const b = A.body, e = A.end; g.rect(-b, yc - A.down, b, yc + A.up, { f: 'act', w: 1.6 }); for (const y of [84, 76, 65, 53, 41, 31, -38, -50, -63, -77, -88]) g.line([[-b, yc + y], [b, yc + y]], { s: '#173c62', w: 1.6 });
      for (const k of [-1, 1]) {
        g.shape(CAP(k, yc - A.down, yc + A.up), { f: 'cap', w: 1.6 }); g.rect(k * e, yc - 12, k * (e + 9), yc + 12, { f: 'steel', w: 1 }, 1.5); g.rect(k * (e + 9), yc - 6.5, k * A.stop, yc + 6.5, { f: 'steel', w: 1 });
        for (const y of [A.screw[1], -A.screw[1]]) { g.rect(k * 164, yc + y - 13, k * (e - 8), yc + y + 13, { f: '#173a60', w: 1 }, 8); g.rect(k * 164, yc + y - 6.5, k * 173, yc + y + 6.5, { f: 'steel', w: 1 }, 1); }
      }
      // hidden lines, closed position
      g.circle(0, cl, V.ball / 2, hid); g.circle(0, cl, V.bore / 2, hid); for (const k of [-1, 1]) for (const y of [50, -50]) g.line([[k * 62, cl + y], [k * V.ff / 2, cl + y]], hid);
      const p = D.piston; for (const k of [-1, 1]) { g.rect(k * p.face, yc - 79, k * (p.face + p.rim), yc + 79, hid); g.rect(k * p.face, yc - 20, -k * 54, yc + 20, hid); } g.rect(-28, yc - 22, 28, yc + 22, hid);
      // nameplate, solenoid valve, coil, silencers
      g.rect(-141, yc - 19, -67, yc + 19, { f: 'steel', w: 1 }, 2); for (const y of [11, 3, -5, -13]) g.line([[-135, yc + y], [-76, yc + y]], { w: y === 11 ? 3 : 1.2 });
      g.rect(-S.x, yc - S.y, S.x, yc + S.y, { f: 'alu' }, 4); g.rect(-S.x - 9, yc - 15, -S.x, yc + 15, { f: 'black' }, 3); g.rect(S.x, yc - 17, S.coil[0], yc + 17, { f: 'alu' }); g.circle(-22, yc + 1, 7.5, { f: 'bronze', w: 1 }); g.line([[-27, yc + 1], [-17, yc + 1]], { w: 2 });
      g.rect(S.coil[0], yc - S.coilY, S.coil[1], yc + S.coilY, { f: 'black' }, 9); g.rect(S.coil[1], yc - 11, S.coil[1] + 7, yc + 11, { f: 'steel', w: 1 }, 2);
      for (const x of [-S.port, S.port]) { g.rect(x - 8, yc - S.y - 7, x + 8, yc - S.y, { f: 'steel', w: 1 }); g.rect(x - 7, yc - S.y - 30, x + 7, yc - S.y - 7, { f: 'bronze', w: 1 }, 5); }
      // switch box on its bridge, beacon
      const y0 = up(B.y), h = B.w / 2, t = y0 + B.h + B.lid; g.shape([[-47, yc + A.up], [47, yc + A.up], [47, yc + A.up + 4], [38, yc + A.up + 4], [38, y0], [-38, y0], [-38, yc + A.up + 4], [-47, yc + A.up + 4]], { f: 'steel' }); g.rect(-34, yc + A.up + 4, 34, y0 - 4, { f: '#59636b', w: 0.8 }, 3); g.rect(-13, yc + A.up, 13, yc + A.up + 30, { f: 'steel', w: 1 }); g.rect(-9, yc + A.up + 30, 9, y0, { f: 'steel', w: 1 });
      g.rect(-h, y0, h, y0 + B.h, { f: 'black' }, 7); g.rect(-h - 2, y0 + B.h, h + 2, y0 + B.h + 8, { f: '#3a4047' }, 2); g.rect(-h, y0 + B.h + 8, h, t, { f: 'black' }, 9);
      g.rect(-h - 18, y0 + 11, -h, y0 + 41, { f: 'yellow' }, 4); g.rect(h, y0 + 11, h + 14, y0 + 41, { f: 'steel' }, 2);
      dome(g, t); g.rect(-22, t + 9, 22, t + 36, { f: 'red', w: 1 }, 2); g.line([[-14, t + 22], [14, t + 22]], { s: '#ffffff', w: 5 });
      g.curve([[98, yc + 26], [100, yc + 60], [113, yc + 105], [124, y0 + 8], [112, y0 + 26], [h + 12, y0 + 26]], { f: 'black', s: '#3a4046', t: 17 }); // flexible conduit
      // air supply: isolation valve, filter regulator with gauge, tube up to the solenoid valve
      g.line([[R.x + 30, up(R.y)], [-22, up(R.y)], [-6, up(R.y + 4)], [0, up(R.y + 20)], [0, yc - S.y]], { s: 'steel', t: 9.5 }); g.line([[R.x - 30, up(R.y)], [D.air.end, up(R.y)]], { s: 'steel', t: 9.5 });
      const a = D.air; g.rect(a.x - a.half - 12, up(R.y) - 9, a.x + a.half + 12, up(R.y) + 9, { f: 'steel', w: 1 }, 2); g.circle(a.x, up(R.y), 13, { f: 'steel', w: 1 }); g.rect(a.x - 4, up(R.y + 12), a.x + 4, up(R.y + 20), { f: 'steel', w: 1 }); g.rect(a.x - 8, up(R.y + 18), a.x + a.lever, up(R.y + 25), { f: 'yellow' }, 3);
      for (const [q, c] of [[R.x - R.port - 24, R.x - R.port], [R.x + R.port, R.x + R.port + 24]]) g.rect(q, up(R.y) - 9, c, up(R.y) + 9, { f: 'steel', w: 1 }, 2); g.rect(-9, yc - S.y - 24, 9, yc - S.y, { f: 'steel', w: 1 }, 2);
      g.rect(-84, up(176), -w, up(212), { f: 'steel', w: 1 }); g.rect(R.x - R.port, up(R.y) - 14, R.x + R.port, up(R.y) + 14, { f: 'alu' }, 4); g.rect(R.x - R.half, up(R.y) - 22, R.x + R.half, up(R.y) + 22, { f: 'alu' }, 5); filterBody(g, R.x);
      g.circle(R.x, up(R.y), R.gauge, { f: 'steel' }); g.circle(R.x, up(R.y), R.gauge - 3.5, { f: 'dial', w: 1 }); g.line([[R.x, up(R.y)], [R.x + 9, up(R.y) + 11]], { s: 'red', w: 2 });
      g.dim([-V.ff / 2, cl - 127], [V.ff / 2, cl - 127], '面對面 305', -16).dim([-END, 0], [-END, TOP], `總高 ${TOP}`, 24)
        .note([B.dome - 6, t + 30], [150, t + 34], '開關指示器').note([h - 20, y0 + 70], [170, t - 6], '極限開關盒').note([S.coil[1] - 8, yc - 14], [252, yc - 40], '電磁閥線圈').note([34, yc - S.y - 24], [252, yc - 78], '消音器').note([w - 3, up(176)], [252, up(170)], 'ISO 5211 支架').note([V.closure + 10, cl + V.studs], [252, up(144)], '分體螺栓').note([a.x, up(R.y + 21)], [-250, up(R.y + 60)], '氣源隔離閥').note([R.x - 20, up(R.y - 60)], [-236, up(R.y - 60)], '調壓過濾器');
    },
    side(g) { // seen from -x: the front of the valve (z+) is on the right
      const ring = (r, o) => g.circle(0, cl, r, o), y0 = up(B.y), h = B.d / 2, t = y0 + B.h + B.lid, z = R.z;
      g.rect(-D.pad.half, up(90), D.pad.half, up(D.pad.y), { f: 'valve' }, 3); g.rect(-D.bracket.d / 2, up(136), D.bracket.d / 2, up(216), { f: 'steel' }, 2); g.rect(-20, up(172), 88, up(212), { f: 'steel', w: 1 });
      ring(F.od / 2, { f: 'pipe', w: 1.8 }); ring(F.od / 2 - 3, { s: '#4d555b', w: 0.8 });
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * 2 * Math.PI, q = F.bc / 2 * Math.cos(a), y = cl + F.bc / 2 * Math.sin(a); g.shape(Array.from({ length: 6 }, (_, k) => [q + 18.3 * Math.cos(a + k * Math.PI / 3), y + 18.3 * Math.sin(a + k * Math.PI / 3)]), { f: 'steel', w: 1 }); g.circle(q, y, 9.5, { f: '#aab0b5', w: 1 }); }
      g.rect(-D.shoe.d / 2, 0, D.shoe.d / 2, D.shoe.t, { f: 'pipe' }); g.shape([[-46, D.shoe.t], [46, D.shoe.t], [58, 126], [-58, 126]], { f: 'pipe' });
      const arc = (r, a0, a1) => Array.from({ length: 25 }, (_, i) => { const a = (a0 + (a1 - a0) * i / 24) * Math.PI / 180; return [r * Math.cos(a), cl + r * Math.sin(a)]; }); g.shape([...arc(64, 205, 335), ...arc(57.5, 335, 205)], { f: 'pipe' });
      ring(F.hub / 2, { f: '#7b848a', w: 1.2 }); ring(P.od / 2, { f: 'steel', w: 1.4 }); ring(P.id / 2, { f: '#3a4148', w: 1.2 }); ring(46, { f: '#8d959b', w: 0.8 });
      // switch box on its bridge
      g.rect(-24, yc + A.up, 24, y0, { f: 'steel' }); g.curve([[118, yc + 26], [119, yc + 62], [106, yc + 104], [70, y0 + 10], [36, y0 + 26]], { f: 'black', s: '#3a4046', t: 17 });
      g.rect(-h, y0, h, y0 + B.h, { f: 'black' }, 7); g.rect(-h - 2, y0 + B.h, h + 2, y0 + B.h + 8, { f: '#3a4047' }, 2); g.rect(-h, y0 + B.h + 8, h, t, { f: 'black' }, 9); g.circle(18, y0 + 26, 15, { f: 'yellow' }); g.circle(-22, y0 + 26, 15, { f: 'steel' }); g.circle(-22, y0 + 26, 7, { f: '#8b9298', w: 1 }); dome(g, t);
      // actuator end: extrusion outline behind the cap
      g.rect(S.coilZ[0], yc - S.coilY, S.coilZ[1], yc + S.coilY, { f: 'black' }, 8); g.rect(S.z0, yc - S.y, S.z1, yc + S.y, { f: 'alu' }, 3); g.rect(S.z0 + 6, yc - 15, S.z1 - 6, yc + 15, { f: 'black', w: 1 }, 3); g.rect(S.portZ - 7, yc - S.y - 30, S.portZ + 7, yc - S.y, { f: 'bronze', w: 1 }, 5);
      const line = (o, st) => g.shape(profile(o).map(([a, y]) => [a, yc + y]), st); line({}, { f: 'act', w: 1.2 }); line({ grooves: false, grow: -3 }, { f: 'cap', w: 1.4 }); line({ grooves: false, grow: -20 }, { s: '#143452', w: 1 });
      for (const a of [1, -1]) for (const b of [1, -1]) { g.circle(a * A.screw[0], yc + b * A.screw[1], 12.5, { f: '#173a60', w: 1 }); g.circle(a * A.screw[0], yc + b * A.screw[1], 6.5, { f: 'steel', w: 1 }); g.circle(a * A.screw[0], yc + b * A.screw[1], 3, { f: '#5a6167', w: 0.6 }); }
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 2; g.circle(D.spring.ring * Math.cos(a), yc + D.spring.ring * Math.sin(a), D.spring.r, { s: '#6f97bf', w: 1, dash: '5 4' }); } g.circle(0, yc, 12, { f: 'steel', w: 1 }); g.circle(0, yc, 6.5, { f: '#aab0b5', w: 1 });
      // filter regulator, gauge to the front, isolation valve nearest
      g.rect(z - R.half + 2, up(R.y) - 22, z + R.half, up(R.y) + 22, { f: 'alu' }, 5); filterBody(g, z); g.rect(z + R.half, up(R.y) - 7, z + R.half + 14, up(R.y) + 7, { f: 'steel', w: 1 }); g.rect(z + R.half + 13, up(R.y) - R.gauge, R.gaugeZ, up(R.y) + R.gauge, { f: 'steel' }, 4); g.circle(z, up(R.y), 13, { f: 'steel', w: 1 }); g.rect(z - 6, up(R.y + 18), z + 6, up(R.y + 25), { f: 'yellow' }, 2); g.circle(z, up(R.y), 4.7, { f: '#5a6167', w: 1 });
      g.dim([-F.od / 2, cl], [F.od / 2, cl], '法蘭 Ø 254', -186).dim([-A.w, yc + A.up], [A.w, yc + A.up], '174', 26).dim([-F.od / 2, 0], [-F.od / 2, cl], '管中心 165', 20).note([-84, yc + 56], [-112, yc + 128], '散熱溝');
    },
    top(g) { // front is down
      for (const k of [-1, 1]) { g.rect(k * (D.shoe.x - D.shoe.w / 2), -D.shoe.d / 2, k * (D.shoe.x + D.shoe.w / 2), D.shoe.d / 2, { f: 'pipe' }); for (const v of [70, -70]) g.circle(k * D.shoe.x, v, 6, { f: '#4a5157', w: 0.8 }); }
      for (const k of [-1, 1]) { g.rect(k * (FACE + F.len - 1), -P.od / 2, k * END, P.od / 2, { f: 'pipe' }); g.shape(rv(HUB.map(([x, r]) => [k * x, r])), { f: 'pipe' }); g.rect(k * (V.ff / 2 - 2), -F.rf / 2, k * (FACE + 3), F.rf / 2, { f: 'steel', w: 1 }); g.rect(k * (FACE + 2), -F.od / 2, k * (FACE + F.t), F.od / 2, { f: 'pipe' }, 1.5); g.rect(k * (V.ff / 2 - F.t), -F.od / 2, k * (V.ff / 2 - 2), F.od / 2, { f: 'valve' }, 1.5); }
      g.shape(rv(D.body), { f: 'valve', w: 1.6 }); g.shape(rv([[V.split, V.splitR], [V.closure, V.splitR], ...D.tail]), { f: 'valve', w: 1.6 });
      for (const v of stations(8, V.studs, 0)) { g.rect(V.closure, v - 13, V.closure + 16, v + 13, { f: 'steel', w: 1 }); g.rect(V.closure + 16, v - 8, V.closure + 21, v + 8, { f: 'steel', w: 1 }); } boltRows(g, 8, F.bc, 0);
      const w = A.w, e = A.end; g.rect(-A.body, -w, A.body, w, { f: 'act', w: 1.6 }); for (const v of [82, 74, 63, 52, 42, 36]) for (const q of [v, -v]) g.line([[-A.body, q], [A.body, q]], { s: '#173c62', w: 1.6 });
      for (const k of [-1, 1]) { g.shape(CAP(k, -w, w), { f: 'cap', w: 1.6 }); for (const v of [A.screw[0], -A.screw[0]]) { g.rect(k * 164, v - 13, k * (e - 8), v + 13, { f: '#173a60', w: 1 }, 8); g.rect(k * 164, v - 6.5, k * 173, v + 6.5, { f: 'steel', w: 1 }, 1); } g.rect(k * e, -12, k * (e + 9), 12, { f: 'steel', w: 1 }, 1.5); g.rect(k * (e + 9), -6.5, k * A.stop, 6.5, { f: 'steel', w: 1 }); }
      // accessories along the front
      const a = D.air, z = -R.z; g.rect(-150, -88, -56, -84, { f: 'steel', w: 1 }); g.line([[a.end, z], [0, z]], { s: 'steel', t: 9.5 }); g.rect(a.x - a.half - 12, z - 9, a.x + a.half + 12, z + 9, { f: 'steel', w: 1 }, 2); g.circle(a.x, z, 13, { f: 'steel', w: 1 }); g.rect(a.x - 8, z - 6, a.x + a.lever, z + 6, { f: 'yellow' }, 4);
      g.rect(-S.x, -S.z1, S.x, -S.z0, { f: 'alu' }, 3); g.rect(-S.x - 9, -S.z1 + 6, -S.x, -S.z0 - 6, { f: 'black' }, 3); g.rect(S.x, -S.z1 + 4, S.coil[0], -S.z0 - 4, { f: 'alu' }); g.rect(S.coil[0], -S.coilZ[1], S.coil[1], -S.coilZ[0], { f: 'black' }, 9); g.rect(S.coil[1], -130, S.coil[1] + 7, -108, { f: 'steel', w: 1 }, 2);
      for (const [q, c] of [[R.x - R.port - 24, R.x - R.port], [R.x + R.port, R.x + R.port + 24]]) g.rect(q, z - 9, c, z + 9, { f: 'steel', w: 1 }, 2); g.rect(R.x - R.port, z - 14, R.x + R.port, z + 14, { f: 'alu' }, 4); g.rect(R.x - R.half, z - R.half, R.x + R.half, z + R.half - 2, { f: 'alu' }, 5); g.circle(R.x, z, 22, { f: 'alu' }); g.circle(R.x, z, 12, { w: 1 }); g.circle(R.x, z, 5, { f: 'steel', w: 1 });
      g.rect(R.x - 7, z - R.half - 14, R.x + 7, z - R.half, { f: 'steel', w: 1 }); g.rect(R.x - R.gauge, -R.gaugeZ, R.x + R.gauge, z - R.half - 13, { f: 'steel' }, 4);
      // switch box, beacon, conduit
      const h = B.w / 2, d = B.d / 2; g.rect(-h - 2, -d - 2, h + 2, d + 2, { f: 'black' }, 16); g.rect(-h + 5, -d + 5, h - 5, d - 5, { s: '#59626a', w: 1 }, 12); for (const p of [1, -1]) for (const q of [1, -1]) g.circle(p * (h - 12), q * (d - 12), 5, { f: 'steel', w: 1 });
      g.circle(0, 0, B.dome + 4, { f: 'black', s: '#59626a' }); g.circle(0, 0, B.dome, { f: '#1c2024', s: '#79828a', w: 1 }); for (const [s, c] of [[-133, 'red'], [47, 'red'], [-43, 'yellow'], [137, 'yellow']]) { const q = Array.from({ length: 13 }, (_, i) => (s + 86 * i / 12) * Math.PI / 180); g.shape([...q.map((t) => [30 * Math.cos(t), 30 * Math.sin(t)]), ...q.slice().reverse().map((t) => [18 * Math.cos(t), 18 * Math.sin(t)])], { f: c, w: 0.8 }); }
      g.rect(-h - 18, -33, -h, -3, { f: 'yellow' }, 4); g.rect(-h - 14, 7, -h, 37, { f: 'steel' }, 2); g.rect(h, -33, h + 14, -3, { f: 'steel' }, 2); g.curve([[98, -118], [100, -119], [113, -106], [124, -70], [112, -26], [h + 12, -18]], { f: 'black', s: '#3a4046', t: 17 });
      g.dim([-A.body, w], [A.body, w], '擠型本體 300', 50).dim([-e, w], [e, w], '執行機構 426', 74).note([R.x + 14, -R.gaugeZ + 6], [40, -R.gaugeZ - 22], '壓力表朝前');
    },
  },
});
