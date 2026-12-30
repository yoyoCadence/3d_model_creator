// 科氏力質量流量計 — three-view sheet. Drawn before the model; model.js, physics.js and check.mjs read every number from D.
// Unit mm. The pipe runs along x, flow from -x to +x. Heights in D.tube, D.case, D.body are measured from the pipe centre line D.cl.
import { defineSheet } from '../../kit/sheet.js';
import { halfPath } from './tube.js';
import { caseShape } from './case.js';

export const D = {
  cl: 560,
  f2f: 581, drop: 498, width: 726, thick: 175, neck: 145,                    // published envelope of the class: face to face, drop below the centre line, width and thickness of the case, sensor neck
  pipe: { od: 60.3, id: 52.5 },                                              // NPS 2 schedule 40
  fl: { od: 152.4, t: 19.1, rf: 92.1, bc: 120.7, hub: 77.7, len: 63.5, bolt: 15.9, hole: 19.1, n: 4 }, // ASME B16.5 class 150 welding neck
  gasket: 3,
  tube: { od: 29.5, id: 26.9, z: 36, bottom: -410.5, corner: 356.3, R: 88.5, top: [114, -62], length: 1270 }, // two of them, at z = ±36. bend = 3 diameters
  brace: { at: [70.4, 153.1], t: 5, w: 38, hold: 25 },                       // distance along the leg from the manifold; plate across the leg; metal beyond each tube axis
  drive: { up: 39, kg: 0.292, cup: [19, 15.5, 42, 4], pole: 7, bob: [13, 9, 45], plate: 16, saddle: 22 },   // axis above the tube; cup: outer r, inner r, length, bottom; bobbin: outer r, inner r, length
  pick: { up: 33, kg: 0.09, cup: [13, 10.4, 34, 3], pole: 4.4, bob: [8.4, 6.2, 45], plate: 11.5, saddle: 14 },
  hoop: { r: 87.5, t: 2, web: 40, foot: 30, top: -150, lap: 44, ledge: 60, slope: 0.3 }, // case: round hoop round both tubes, two pressed halves; web: height of the flat recess, foot: corner radius of its edge, top: its upper edge; lap: edge of the collar on the body, ledge: where the collar turns out into the hoop
  body: { x: 184, y: 62, z: 66, wall: 7.5, r: 24 },                            // manifolds and spacer: half length, half height, half depth
  head: { r: 50, half: 36, neck: [24, 74], boss: 70 },
  run: { left: 125, spool: 110, stub: 35, stand: 61 },                       // free pipe lengths; stand: distance of the pipe support from the hub end
  valve: { f2f: 178, ball: 38, port: 25, r: 56, stem: 102, lever: 188 },     // NPS 2 class 150 ball valve, short pattern
  scope: { x: 606, y: 262, z: 46, w: 316, h: 214, d: 46, tilt: 12 },         // teaching panel on a stand
};
/** Places along the run, derived once. */
export const X = (() => {
  const face = D.f2f / 2, mate = face + D.gasket, hub = mate + D.fl.len, v0 = hub + D.run.spool + D.fl.len + D.gasket, v1 = v0 + D.valve.f2f;
  return { face, mate, hub, left: -(hub + D.run.left), stand: [-(hub + D.run.stand), hub + D.run.stand - 5], spoolFace: v0 - D.gasket, v0, v1, valve: (v0 + v1) / 2, out: v1 + D.gasket + D.fl.len, right: v1 + D.gasket + D.fl.len + D.run.stub };
})();
const P = halfPath(D.tube);
/** Centre line of a tube, inlet to outlet, n points: [x, y above the floor]. */
export const tubeLine = (n = 80) => Array.from({ length: n }, (_, i) => { const s = (2 * i / (n - 1) - 1) * P.L, q = P.at(Math.abs(s)); return [Math.sign(s) * q.x, D.cl + q.y]; });
export const CASE = caseShape(D, P);
/** Outline of the case seen from the front (its welded seam), right half from the collar at the body down and round to the middle: [x, y from the centre line]. */
export const caseHalf = CASE.half;
export const caseOutline = (n = 60) => { const h = caseHalf(n); return [...h, ...h.slice(0, -1).reverse().map(([x, y]) => [-x, y])]; };

// ------------------------------------------------------------------------------------------------ drawing helpers (h, v)
const CL = D.cl, F = D.fl, up = (pts) => pts.map(([x, y]) => [x, CL + y]);
/** Welding neck flange seen from the side; face at x, hub towards dir. */
function neckFlange(g, x, dir, f) {
  const k = (d) => x + dir * d, hub = F.hub / 2, p = D.pipe.od / 2;
  g.shape(up([[k(1.6), F.od / 2], [k(F.t), F.od / 2], [k(F.t), hub + 3], [k(F.t + 4), hub], [k(F.len - 16), p + 1.5], [k(F.len), p], [k(F.len), -p], [k(F.len - 16), -p - 1.5], [k(F.t + 4), -hub], [k(F.t), -hub - 3], [k(F.t), -F.od / 2], [k(1.6), -F.od / 2]]), { f });
  g.rect(k(0), CL - F.rf / 2, k(1.6), CL + F.rf / 2, { f, w: 1 });
}
function studs(g, x) { // joint centred at x: two studs in view, nuts on both sides
  const a = F.t + D.gasket / 2; for (const y of [1, -1]) { const v = CL + y * F.bc / 2 * Math.SQRT1_2; g.rect(x - a - 21, v - 7.5, x + a + 21, v + 7.5, { f: 'bolt', w: 1 }); for (const s of [1, -1]) { g.rect(x + s * a, v - 15, x + s * (a + 15.9), v + 15, { f: 'bolt' }); g.line([[x + s * a, v - 6], [x + s * (a + 15.9), v - 6]], { w: 0.8 }); g.line([[x + s * a, v + 6], [x + s * (a + 15.9), v + 6]], { w: 0.8 }); } }
  g.rect(x - 1.5, CL - 52, x + 1.5, CL + 52, { f: 'gasket', w: 0.8 });
}
function stand(g, x) { // seen from the front: base, post, saddle, U-bolt
  g.rect(x - 60, 0, x + 60, 8, { f: 'stand' }); g.shape([[x - 48, 8], [x - 22, 8], [x - 22, 60]], { f: 'stand', w: 1 }); g.shape([[x + 48, 8], [x + 22, 8], [x + 22, 60]], { f: 'stand', w: 1 }); g.rect(x - 22, 8, x + 22, CL - 44, { f: 'stand' }); g.rect(x - 28, CL - 44, x + 28, CL - 36, { f: 'stand' }); g.rect(x - 20, CL - 36, x + 20, CL - 12, { f: 'stand', w: 1 });
  g.rect(x - 5, CL - 58, x + 5, CL + 35, { f: 'bolt', w: 1 }, 5);
}
function lcd(g, x, y, k = 1) { const s = (v) => v * k; g.rect(x - s(27), y - s(17), x + s(27), y + s(17), { f: 'lcd', w: 1.2, sil: false }, s(2)); g.line([[x - s(20), y + s(6)], [x + s(12), y + s(6)]], { w: 3.4, s: '#1b231b' }); g.line([[x - s(20), y - s(3)], [x + s(4), y - s(3)]], { w: 1.8, s: '#1b231b' }); g.line([[x - s(20), y - s(10)], [x + s(10), y - s(10)]], { w: 1.8, s: '#1b231b' }); }

export default defineSheet({
  id: 'cmf', title: '科氏力質量流量計', sub: 'NPS 2　Class 150 RF　雙彎管　面對面 581 mm　·　左進右出，管子朝下裝（液體）', unit: 'mm', grid: 100, layout: 'tall',
  bounds: { x: [X.left, X.right], y: [0, 843], z: [-100, 106] },
  palette: [
    { key: 'case', name: '外殼 不鏽鋼噴砂', hex: '#b9bfc2' }, { key: 'body', name: '岐管與撐距體 不鏽鋼鑄件', hex: '#9da6ab' }, { key: 'tube', name: '量測管 316L', hex: '#dfe3e4' }, { key: 'head', name: '表頭 淺灰粉體漆', hex: '#d3d7d6' },
    { key: 'cover', name: '表頭蓋 石墨', hex: '#3f474d' }, { key: 'pipe', name: '配管 灰漆', hex: '#8b9698' }, { key: 'accent', name: '流向箭頭、閥柄 橘', hex: '#e2701f' }, { key: 'copper', name: '線圈 漆包銅線', hex: '#b9683c' }, { key: 'brace', name: '支撐板', hex: '#76828a' },
    { key: 'bolt', name: '螺栓螺帽', hex: '#6b7177' }, { key: 'stand', name: '管架', hex: '#4a5157' }, { key: 'gasket', name: '墊片', hex: '#d0a03c' }, { key: 'lcd', name: '液晶', hex: '#b9c7ad' }, { key: 'screen', name: '示波器', hex: '#10202a' },
  ],
  notes: ['外殼是一圈 Ø175 的管狀殼，跟著彎管走，所以下寬上窄', '兩支彎管前後並排（虛線），展開長 1270 mm，彎曲半徑 3D', '每側兩片支撐板：從這裡以下才會振動', '驅動線圈在底部正中，兩個拾振器在管子最外側', '管架夾在配管上，不碰外殼', '下游用球閥，校零時才關得死'],
  views: {
    front(g) {
      const V = D.valve, vx = X.valve, S = D.scope;
      // pipe run
      g.rect(X.left, CL - D.pipe.od / 2, -X.hub, CL + D.pipe.od / 2, { f: 'pipe' }); g.rect(X.hub, CL - D.pipe.od / 2, X.hub + D.run.spool, CL + D.pipe.od / 2, { f: 'pipe' }); g.rect(X.out, CL - D.pipe.od / 2, X.right, CL + D.pipe.od / 2, { f: 'pipe' });
      stand(g, X.stand[0]); stand(g, X.stand[1]);
      neckFlange(g, -X.mate, -1, 'pipe'); neckFlange(g, X.mate, 1, 'pipe'); neckFlange(g, X.spoolFace, -1, 'pipe'); neckFlange(g, X.v1 + D.gasket, 1, 'pipe');
      neckFlange(g, -X.face, 1, 'body'); neckFlange(g, X.face, -1, 'body');
      // ball valve: flanges, barrel, neck, lever (open: along the pipe)
      for (const s of [-1, 1]) g.rect(vx + s * (V.f2f / 2 - 1.6), CL - F.od / 2, vx + s * (V.f2f / 2 - F.t), CL + F.od / 2, { f: 'case' });
      g.shape(up([[vx - 70, 41], [vx - 44, 44], [vx - 30, V.r], [vx + 30, V.r], [vx + 44, 44], [vx + 70, 41], [vx + 70, -41], [vx + 44, -44], [vx + 30, -V.r], [vx - 30, -V.r], [vx - 44, -44], [vx - 70, -41]]), { f: 'case' }); g.line([[vx + 24, CL + V.r], [vx + 24, CL - V.r]], { w: 1 });
      g.rect(vx - 19, CL + 50, vx + 19, CL + 80, { f: 'case' }); g.rect(vx - 24, CL + 76, vx + 24, CL + 84, { f: 'case' }, 2); g.rect(vx - 7, CL + 84, vx + 7, CL + V.stem + 9, { f: 'bolt' }); g.rect(vx - 15, CL + V.stem - 6, vx + 78, CL + V.stem, { f: 'bolt' }); g.rect(vx + 66, CL + V.stem - 12, vx + V.lever, CL + V.stem + 6, { f: 'accent' }, 7);
      for (const x of [-X.face - 1.5, X.face + 1.5, X.v0 - 1.5, X.v1 + 1.5]) studs(g, x);
      // case with the tubes behind it, dashed
      const out = up(caseOutline()); g.shape(out, { f: 'case', w: 2 }); g.curve(up(caseOutline(40)).map(([x, y]) => [x * 0.985, CL - 270 + (y - CL + 270) * 0.985]), { s: '#8c959a', w: 1.2 });
      const T = tubeLine(90), off = (d) => T.map((p, i) => { const a = T[Math.max(0, i - 1)], b = T[Math.min(T.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - (b[1] - a[1]) / l * d, p[1] + (b[0] - a[0]) / l * d]; });
      const web = CASE.recess(10); g.shape(up([...web, ...web.slice(1, -1).reverse().map(([x, y]) => [-x, y])]), { f: '#a7afb3', s: '#8c959a', w: 1.4, sil: false });
      g.shape([...off(D.tube.od / 2), ...off(-D.tube.od / 2).reverse()], { f: 'tube', s: '#56616b', w: 1.1, dash: '7 5', o: 0.92, sil: false });
      for (const b of D.brace.at) for (const s of [-1, 1]) { const q = P.at(P.L - b), a = Math.atan2(q.ty, q.tx) * 180 / Math.PI; g.at(s * q.x, CL + q.y, { rot: s > 0 ? a : 180 - a }, (k) => k.rect(-D.brace.t / 2, -D.brace.w / 2, D.brace.t / 2, D.brace.w / 2, { f: 'brace', w: 1, sil: false })); }
      const dy = CL + D.tube.bottom + D.drive.up; g.circle(0, dy, D.drive.cup[0], { f: 'copper', w: 1.2, sil: false }); g.circle(0, dy, D.drive.pole, { f: 'tube', w: 1, sil: false }); g.rect(-22, dy - 27, 22, dy + 20, { s: '#56616b', w: 1, dash: '4 4' }, 4);
      for (const s of [-1, 1]) { const q = P.at(P.flat + D.tube.R * Math.PI / 2), x = s * (q.x - D.pick.up); g.circle(x, CL + q.y, D.pick.cup[0], { f: 'copper', w: 1.2, sil: false }); g.circle(x, CL + q.y, D.pick.pole, { f: 'tube', w: 1, sil: false }); }
      // body, purge plugs, arrow, plate
      const B = D.body; g.shape(up([[-B.x, 40], [-B.x + 22, B.y], [B.x - 22, B.y], [B.x, 40], [X.face - F.len, D.pipe.od / 2], [X.face - F.len, -D.pipe.od / 2], [B.x, -40], [B.x, -B.y + 8], [-B.x, -B.y + 8], [-B.x, -40], [-X.face + F.len, -D.pipe.od / 2], [-X.face + F.len, D.pipe.od / 2]]), { f: 'body', w: 2 });
      g.line([[-B.x - 3, CL - D.hoop.lap], [B.x + 3, CL - D.hoop.lap]], { w: 2.4, s: '#6d777d' }); g.line([[-B.x - 3, CL - D.hoop.ledge], [B.x + 3, CL - D.hoop.ledge]], { w: 1.2, s: '#8c959a' });
      g.shape(up([[-150, 6], [-112, 6], [-112, 17], [-84, 0], [-112, -17], [-112, -6], [-150, -6]]), { f: 'accent', sil: false }); for (const x of [-46, 46]) { g.circle(x, CL + 4, 15, { f: 'case', sil: false }); g.shape(Array.from({ length: 6 }, (_, i) => [x + 10 * Math.cos(i * Math.PI / 3), CL + 4 + 10 * Math.sin(i * Math.PI / 3)]), { f: 'bolt', w: 1, sil: false }); }
      g.rect(78, CL - 22, 152, CL + 24, { f: '#d8dbdb', w: 1.2, sil: false }, 2); for (const y of [12, 3, -6, -14]) g.line([[86, CL + y], [142, CL + y]], { w: 1.2, s: '#56616b' });
      // neck and head
      const hy = CL + D.neck + D.head.neck[1]; g.shape(up([[-34, B.y], [34, B.y], [30, B.y + 6], [27, B.y + 14], [27, D.neck - 16], [38, D.neck - 14], [38, D.neck], [-38, D.neck], [-38, D.neck - 14], [-27, D.neck - 16], [-27, B.y + 14], [-30, B.y + 6]]), { f: 'case' });
      g.shape([[-25, CL + D.neck], [25, CL + D.neck], [32, hy - 34], [-32, hy - 34]], { f: 'head' }); g.rect(-D.head.boss, hy - 21, D.head.boss, hy + 13, { f: 'head' }, 5);
      g.rect(-D.head.boss - 12, hy - 15, -D.head.boss, hy + 7, { f: 'bolt' }, 2); g.rect(D.head.boss, hy - 17, D.head.boss + 28, hy + 9, { f: 'bolt' }, 3);
      g.curve([[D.head.boss + 28, hy - 4], [130, hy - 12], [170, hy - 44], [226, CL + 118], [268, CL + 80], [330, CL + 58], [372, CL + 32], [386, CL + 26], [446, CL + 26], [478, CL + 4], [512, CL - 96], [D.scope.x - 84, D.scope.y + 90]], { t: 9, s: '#22262a' });
      g.circle(0, hy, D.head.r + 6, { f: 'cover', w: 2 }); g.circle(0, hy, D.head.r - 9, { f: '#2a3034', w: 1.2, sil: false }); lcd(g, 0, hy + 1);
      // teaching panel
      g.rect(S.x - 80, 0, S.x + 80, 8, { f: 'stand' }); g.rect(S.x - 14, 8, S.x + 14, S.y - 60, { f: 'stand' }); const c = Math.cos(S.tilt * Math.PI / 180); g.rect(S.x - S.w / 2, S.y - S.h / 2 * c - 4, S.x + S.w / 2, S.y + S.h / 2 * c + 4, { f: 'cover', w: 2 }, 12); g.rect(S.x - S.w / 2 + 14, S.y - 80, S.x + S.w / 2 - 14, S.y + 92, { f: 'screen', w: 1, sil: false }, 4);
      const wave = (ph, y0, a) => Array.from({ length: 44 }, (_, i) => [S.x - 128 + i * 160 / 43, y0 + a * Math.sin(i / 43 * 12.6 + ph)]); g.curve(wave(0, S.y + 48, 28), { s: '#ffb14a', w: 2 }); g.curve(wave(0.35, S.y + 48, 28), { s: '#56c7ff', w: 2 }); g.line([[S.x - 118, S.y - 66], [S.x + 4, S.y]], { s: '#ffb14a', w: 2 }); g.line([[S.x - 96, S.y - 66], [S.x + 26, S.y]], { s: '#56c7ff', w: 2 }); for (const [y, w] of [[62, 5], [30, 5], [-4, 8], [-44, 6]]) g.line([[S.x + 62, S.y + y], [S.x + 130, S.y + y]], { s: '#cfe3ec', w });
      g.dim([-X.face, CL + F.od / 2], [X.face, CL + F.od / 2], '面對面 581', 26).dim([-D.width / 2, CL - 330], [D.width / 2, CL - 330], '外殼寬 726', -262).dim([-D.width / 2, CL - D.drop], [-D.width / 2, CL], '管中心下 498', 150).dim([X.v0, CL + F.od / 2], [X.v1, CL + F.od / 2], '178', 60);
      g.note([X.stand[0], 90], [-330, 32], '管架夾配管').note([0, dy], [-150, 300], '驅動線圈').note([-242, CL - 322], [-330, 420], '拾振器').note([vx, CL + 40], [vx + 60, 740], '截止球閥').note([-46, CL + 4], [-190, 690], '吹淨塞').note([S.x + 60, S.y - 40], [S.x + 90, 90], '示波器畫面');
    },
    side(g) { // seen from the inlet (-x): the front points right
      const B = D.body, S = D.scope, hy = CL + D.neck + D.head.neck[1], r = D.hoop.r, H = D.head, tl = S.tilt * Math.PI / 180;
      g.curve([[0, hy - 4], [-2, hy - 12], [-26, hy - 44], [-72, CL + 118], [-92, CL + 80], [-86, CL + 58], [-44, CL + 32]], { t: 9, s: '#22262a' }); for (const k of [-1, 1]) g.shape([[k * 48, 8], [k * 22, 8], [k * 22, 60]], { f: 'stand', w: 1 });
      g.rect(S.z - 70, 0, S.z + 60, 8, { f: 'stand' }); g.rect(S.z - 14, 8, S.z + 14, S.y - 90, { f: 'stand' }); g.at(S.z, S.y, { rot: S.tilt }, (k) => { k.rect(-S.d / 2, -S.h / 2 - 4, S.d / 2, S.h / 2 + 4, { f: 'cover' }, 8); });
      // case: collar on the body, ledge, straight sides, round bottom
      const bot = CL - D.drop + r, c = B.z + 3, le = CL - D.hoop.ledge; g.path([['M', -c, CL - D.hoop.lap], ['L', c, CL - D.hoop.lap], ['L', c, le], ['C', r - 4, le - 6, r, le - 9, r, le - 16], ['L', r, bot], ['C', r, bot - r * 0.5523, r * 0.5523, bot - r, 0, bot - r], ['C', -r * 0.5523, bot - r, -r, bot - r * 0.5523, -r, bot], ['L', -r, le - 16], ['C', -r, le - 9, -r + 4, le - 6, -c, le], ['Z']], { f: 'case', w: 2 }); g.line([[0, CL - 60], [0, CL - D.drop]], { w: 2, s: '#8c959a' });
      g.rect(-B.z, CL - D.hoop.lap, B.z, CL + B.y, { f: 'body', w: 2 }, 20); g.rect(-60, 0, 60, 8, { f: 'stand' }); g.rect(-22, 8, 22, CL - 44, { f: 'stand' }); g.rect(-55, CL - 44, 55, CL - 36, { f: 'stand' });
      for (const z of [-1, 1]) g.circle(z * D.tube.z, CL + D.tube.bottom, D.tube.od / 2, { s: '#56616b', w: 1.2, dash: '5 4' });
      g.shape([[-34, CL + B.y], [34, CL + B.y], [27, CL + B.y + 14], [27, CL + D.neck - 16], [38, CL + D.neck - 14], [38, CL + D.neck], [-38, CL + D.neck], [-38, CL + D.neck - 14], [-27, CL + D.neck - 16], [-27, CL + B.y + 14]], { f: 'case' });
      g.shape([[-25, CL + D.neck], [25, CL + D.neck], [31, hy - 30], [-31, hy - 30]], { f: 'head' }); g.rect(-H.half, hy - H.r, H.half, hy + H.r + 2, { f: 'head' }, 4); g.rect(H.half - 1, hy - H.r - 6, H.half + 25, hy + H.r + 6, { f: 'cover' }, 4); g.rect(-H.half - 20, hy - H.r - 6, -H.half + 1, hy + H.r + 6, { f: 'cover' }, 4); g.circle(0, hy - 4, 17, { f: 'bolt', sil: false });
      g.circle(0, CL, F.od / 2, { f: 'pipe', w: 2 }); for (const a of [45, 135, 225, 315]) { const c = Math.cos(a * Math.PI / 180) * F.bc / 2, s = Math.sin(a * Math.PI / 180) * F.bc / 2; g.shape(Array.from({ length: 6 }, (_, i) => [c + 15.4 * Math.cos(i * Math.PI / 3), CL + s + 15.4 * Math.sin(i * Math.PI / 3)]), { f: 'bolt' }); g.circle(c, CL + s, 7.9, { f: '#8d9399', w: 1 }); }
      g.circle(0, CL, F.hub / 2, { f: 'pipe' }); g.circle(0, CL, D.pipe.od / 2, { f: 'pipe' }); g.circle(0, CL, D.pipe.id / 2, { f: '#39424a' }); g.path([['M', -35, CL - 60], ['L', -35, CL], ['C', -35, CL + 46, 35, CL + 46, 35, CL], ['L', 35, CL - 60]], { t: 9, s: 'bolt' });
      g.dim([-r, CL - 300], [r, CL - 300], '175', -218).dim([B.z + 13, CL], [B.z + 13, CL + D.neck], '145', -40).dim([-100, 0], [-100, 843], '843', 26);
    },
    top(g) { // v = -z: the front points down
      const B = D.body, S = D.scope, V = D.valve, vx = X.valve, r = D.hoop.r, H = D.head, fl = (x, d, f) => { const k = (q) => x + d * q, p = D.pipe.od / 2, h = F.hub / 2; g.shape([[k(1.6), F.od / 2], [k(F.t), F.od / 2], [k(F.t), h + 3], [k(F.t + 4), h], [k(F.len - 16), p + 1.5], [k(F.len), p], [k(F.len), -p], [k(F.len - 16), -p - 1.5], [k(F.t + 4), -h], [k(F.t), -h - 3], [k(F.t), -F.od / 2], [k(1.6), -F.od / 2]], { f }); };
      for (const x of X.stand) g.rect(x - 60, -60, x + 60, 60, { f: 'stand' }, 4); g.rect(S.x - 80, -S.z - 60, S.x + 80, -S.z + 70, { f: 'stand' }, 6);
      g.rect(S.x - S.w / 2, -S.z - 42, S.x + S.w / 2, -S.z + 40, { f: 'cover' }, 9);
      g.rect(-D.width / 2, -r, D.width / 2, r, { f: 'case', w: 2 }, r - 0.5);
      for (const [a, b] of [[X.left, -X.hub], [X.hub, X.hub + D.run.spool], [X.out, X.right]]) g.rect(a, -30.2, b, 30.2, { f: 'pipe' });
      for (const x of X.stand) { g.rect(x - 28, -55, x + 28, 55, { f: 'stand', w: 1 }); g.rect(x - 20, -30, x + 20, 30, { f: 'pipe', s: 'none' }); g.rect(x - 5, -40, x + 5, 40, { f: 'bolt', w: 1 }, 5); }
      fl(-X.mate, -1, 'pipe'); fl(X.mate, 1, 'pipe'); fl(X.spoolFace, -1, 'pipe'); fl(X.v1 + D.gasket, 1, 'pipe'); fl(-X.face, 1, 'body'); fl(X.face, -1, 'body');
      for (const s of [-1, 1]) g.rect(vx + s * (V.f2f / 2 - 1.6), -F.od / 2, vx + s * (V.f2f / 2 - F.t), F.od / 2, { f: 'case' }); g.shape([[vx - 70, 41], [vx - 44, 44], [vx - 30, V.r], [vx + 30, V.r], [vx + 44, 44], [vx + 70, 41], [vx + 70, -41], [vx + 44, -44], [vx + 30, -V.r], [vx - 30, -V.r], [vx - 44, -44], [vx - 70, -41]], { f: 'case' });
      for (const x of [-X.face - 1.5, X.face + 1.5, X.v0 - 1.5, X.v1 + 1.5]) for (const v of [-1, 1]) { const y = v * F.bc / 2 * Math.SQRT1_2; for (const s of [-1, 1]) g.rect(x + s * 20.6, y - 15, x + s * 36.5, y + 15, { f: 'bolt', w: 1 }); g.rect(x - 41, y - 7.5, x + 41, y + 7.5, { f: 'bolt', w: 0.8 }); }
      g.circle(vx, 0, 24, { f: 'case' }); g.rect(vx - 14, -14, vx + 78, 14, { f: 'bolt' }, 4); g.rect(vx + 66, -11, vx + V.lever, 11, { f: 'accent' }, 8);
      g.rect(-B.x, -B.z, B.x, B.z, { f: 'body', w: 2 }, 34); g.shape([[B.x - 4, 48], [X.face - F.len, 30], [X.face - F.len, -30], [B.x - 4, -48]], { f: 'body' }); g.shape([[-B.x + 4, 48], [-X.face + F.len, 30], [-X.face + F.len, -30], [-B.x + 4, -48]], { f: 'body' });
      for (const z of [-1, 1]) g.line([[-114, z * 36], [114, z * 36]], { s: '#56616b', w: 1.1, dash: '6 5' });
      g.circle(0, 0, 38, { f: 'case' }); g.rect(-H.boss - 12, -11, H.boss + 28, 11, { f: 'bolt' }, 4); g.rect(-H.boss, -17, H.boss, 17, { f: 'head' }, 5); g.rect(-H.r, -H.half, H.r, H.half, { f: 'head' }, 5); g.rect(-H.r - 6, -H.half - 25, H.r + 6, -H.half + 1, { f: 'cover' }, 5); g.rect(-H.r - 6, H.half - 1, H.r + 6, H.half + 20, { f: 'cover' }, 5);
      g.curve([[H.boss + 28, 0], [150, 10], [208, 48], [244, 66], [280, 70]], { t: 9, s: '#22262a' });
      g.dim([-B.x, B.z], [B.x, B.z], '岐管＋撐距體 368', 40).note([vx + 150, 0], [vx + 90, 150], '閥柄順管＝開').note([S.x, -S.z - 20], [S.x - 250, -150], '示波器畫面');
    },
  },
});
