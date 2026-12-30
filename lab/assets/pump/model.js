// 離心泵 — ASME B73.1 end-suction pump with back pull-out, motor, baseplate, pipe work and a control station.
// cast.js: the castings; parts.js: turned and assembled pieces; site.js: what stands round it; flow.js: water; physics.js: behaviour; screen.js: the panel.
import * as K from '../../kit/index.js';
import sheet, { D } from './sheet.js';
import { casting, rotationArrow } from './cast.js';
import * as P from './parts.js';
import * as Site from './site.js';
import { Flow, poseStreak } from './flow.js';
import { PumpSet, PUMP, MOTOR, SLOW, report } from './physics.js';
import { draw, SIZE, tellOf } from './screen.js';
const { THREE, eng, mat, mesh, group, instances, mat4, xf, merge, TAU, RAD, range, clamp, lerp, smooth } = K;

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), fine = 1 / Math.sqrt(detail), S = D.S;
  /** Part whose own frame has its origin on the shaft under the discharge nozzle. */
  const part = (name, o, ...x) => m.part(name, { ...o, at: [0, S, 0] }, ...x), floor = (name, o, ...x) => m.part(name, o, ...x);

  // ---------------------------------------------------------------- materials; userData.cut = colour of the cut face in the section
  const inCut = (q, c) => { q.userData.cut = c; return q; }, solid = (g, M, name = '') => { const q = mesh(g, M, name); if (M.userData.cut) q.userData.cut = M.userData.cut; return q; };
  const rough = (k, r = 1.4) => ({ normalMap: K.bump('rough', { size: 256, strength: 0.7, repeat: [r, r] }, 21, 20, 3), normalScale: new THREE.Vector2(k, k) });
  const sand = (color, o = {}) => mat.metal(color, { metalness: 0.62, roughness: 0.54, ...rough(0.55), ...o }), coat = (color, o = {}) => mat.lacquer(color, { roughness: 0.46, clearcoat: 0.5, clearcoatRoughness: 0.28, ...rough(0.32), ...o });
  const wet = inCut(sand('#bdb9b0'), '#9fb6c6'), spool = inCut(mat.metal('#aeaca6', { metalness: 0.7, roughness: 0.46 }), '#c9c4b4'), pipe = inCut(mat.metal('#aeaca6', { metalness: 0.7, roughness: 0.46 }), '#c9c4b4'), valveS = inCut(sand('#b3b0a8'), '#c9c4b4');
  const impM = inCut(sand('#cfc8ba', { metalness: 0.75, roughness: 0.36, ...rough(0.16, 2.2) }), '#e7a83c'), coverM = inCut(sand('#bdb9b0'), '#62aaa6'), blue = inCut(coat('#1f4c7c'), '#5d8fc4'), grey = coat('#7e909c'), base = inCut(coat('#8b948e', { roughness: 0.55 }), '#8b948e'), grout = inCut(mat.plastic('#a7a49b', { roughness: 0.95, clearcoat: 0 }), '#cfcabd');
  const steel = mat.metal('#c9ced2', { roughness: 0.26 }), bright = mat.metal('#dfe3e6', { roughness: 0.14 }), bolt = mat.metal('#90959a', { roughness: 0.4 }), dark = inCut(mat.metal('#4c5157', { roughness: 0.5 }), '#6a7077'), race = inCut(mat.metal('#d3d8dc', { roughness: 0.18 }), '#8794a0'), brass = mat.brass({ color: '#c9a04c', roughness: 0.34 }), bronze = inCut(mat.brass({ color: '#b98a45', roughness: 0.36 }), '#c79a4c');
  const arrowM = mat.lacquer('#e8541c', { roughness: 0.45 }), packing = inCut(mat.rubber('#2a2c30'), '#191b1e'), carbon = inCut(mat.plastic('#22252a', { roughness: 0.3 }), '#2c3138'), sic = inCut(mat.plastic('#51605f', { roughness: 0.22 }), '#cf4a3a'), sealS = inCut(mat.metal('#d6dadd', { roughness: 0.2 }), '#e58a76'), glandM = inCut(mat.metal('#ced2d5', { roughness: 0.24 }), '#b98ac0'), rubber = inCut(mat.rubber('#2a2c30'), '#191b1e'), ptfe = inCut(mat.plastic('#f0ede2', { roughness: 0.5 }), '#f4f1e6'), cageM = mat.plastic('#d9cfae', { roughness: 0.5 });
  const yellow = inCut(mat.lacquer('#f0b000', { roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.2 }), '#d59b00'), red = mat.lacquer('#bf2219', { roughness: 0.38, clearcoat: 0.7 }), green = inCut(coat('#3a5a4e'), '#5f8272'), black = mat.plastic('#1b1e22'), white = mat.lacquer('#dcdfdb', { roughness: 0.5, clearcoat: 0.35 });
  const oilS = inCut(mat.plastic('#c98312', { roughness: 0.15 }), '#eaa52a'), oilM = inCut(mat.pane('#e09a22', { opacity: 0.82, roughness: 0.1, side: THREE.FrontSide, depthWrite: true }), '#e8a126'), pane = mat.pane('#f3e8cf', { opacity: 0.2 }), lens = mat.pane('#e6f0f0', { opacity: 0.14 }), water = mat.pane('#4aa9e8', { opacity: 0.62, roughness: 0.12, side: THREE.FrontSide }), drop = mat.plastic('#2f8fe0', { roughness: 0.25, emissive: '#1b6fc0', emissiveIntensity: 0.55 }), bubble = mat.plastic('#ffffff', { roughness: 0.1, emissive: '#ffffff', emissiveIntensity: 0.5 });
  const { stud, nut, screwHead, along } = P.small, xStud = (list, g, M, name) => instances(g, M, list.map(([x, y, z]) => mat4({ p: [x, y, z], r: [0, 0, -90] })), name);

  // ---------------------------------------------------------------- 1. rough masses
  const M = D.motor, Bs = D.base, Pn = D.panel, dis = D.pipe.discharge, suc = D.pipe.suction, up = (g, p, r) => xf(g, { p, r }), lie = [0, 0, -90];
  m.block(up(K.box(Bs.x[1] - Bs.x[0], Bs.lip, Bs.w * 2), [(Bs.x[0] + Bs.x[1]) / 2, Bs.lip / 2, 0]), up(K.cyl(126, 60), [-26, S, 0], lie), up(K.cyl(134, 18), [34, S, 0], lie), up(K.cyl(52, 80), [-101, S, 0], lie), up(K.cyl(95, 24), [-102, S, 0], lie), up(K.cyl(124, 72, { r2: 76 }), [52, S, 0], lie), up(K.box(146, 130, 106), [206, S - 15, 0]), up(K.box(196, 220, 126), [397, S - 44, 0]), up(K.cyl(M.r, 288), [M.front, S, 0], lie), up(K.box(154, 100, 230), [628, S - 64, 0]),
    up(K.cyl(56, 330), [suc.end, S + suc.y, 0], lie), up(K.cyl(114, 104), [-431, S + suc.y, 0], lie), up(K.cyl(63, 36), [0, S + 148, 0]), up(K.cyl(31, dis.end - 180), [0, S + 180, 0]), up(K.cyl(76, 100), [0, S + 370, 0]), up(K.cyl(76, 44), [0, S + 622, 0]), up(K.cyl(60, 160), [0, S + 460, 0]), up(K.cyl(100, 18), [0, S + 539.7, 253], [90, 0, 0]), up(K.cyl(12, 200), [0, S + 539.7, 60], [90, 0, 0]), up(K.box(Pn.x[1] - Pn.x[0], Pn.y[1] - Pn.y[0], 120), [Pn.cx, (Pn.y[0] + Pn.y[1]) / 2, -128]), up(K.box(50, Pn.y[1] - 40, 50), [Pn.post, Pn.y[1] / 2 - 20, -218]), up(K.box(40, 560, 40), [0, 280, -215]), ...[D.gauge.s, D.gauge.d].map(([x, y]) => up(K.cyl(52, 40), [x, S + y, -6], [90, 0, 0])), up(K.box(22, 200, 20), [-378, S + 95, 150]), up(K.box(30, 150, 100), [D.stand.x, 75, 0]));

  // ---------------------------------------------------------------- 2. baseplate and foundation
  const bp = Site.baseplate(), ground = [0, -190, 0];
  floor('Baseplate', { zh: '底座（含集液溝與排液口）', step: 'form', tech: '擠出＋環形輪廓', explode: ground, note: '安裝面高出集液盤；滴漏順著邊溝流向泵端的排液口' }, solid(merge(bp.shell, bp.deck), base), solid(bp.foot, base), solid(bp.pads, base), solid(bp.drain, pipe), ...bp.holes.map((p) => K.at(mesh(K.cyl(24, 0.6, { seg: 32 }), black), p, [90, 0, 0])));
  floor('Grout', { zh: '無收縮水泥灌漿', step: 'detail', tech: '方塊', explode: [0, -300, 0], note: '底座底下灌滿才有剛性；空心底座是對心跑掉的常見原因' }, solid(bp.grout, grout));
  floor('AnchorBolts', { zh: '基礎螺栓', step: 'detail', tech: '陣列', explode: ground }, instances(xf(Site.anchor(), {}), bolt, Site.anchorAt.map((p) => mat4({ p }))));

  // ---------------------------------------------------------------- 3. casing: stays on its foot and its pipes
  const C = D.casing, left = [-230, 0, 0], casingMesh = solid(casting.casing(fine), wet, 'CasingCast');
  part('Casing', { zh: '泵殼（渦殼）', step: 'form', tech: '距離場：渦線、吐出彎頸與加工面', explode: left, note: '渦殼從舌部（θ≈35°）起逐漸變大，順著轉向繞一圈到喉部' }, casingMesh);
  part('RotationArrow', { zh: '轉向箭頭（鑄在渦殼上）', step: 'detail', tech: '沿鑄件表面取點', explode: left, note: '從馬達端看是順時針；渦殼順著箭頭方向變大，葉片往反方向彎' }, mesh(rotationArrow(), arrowM));
  const ringN = range(C.n, (i) => { const a = i / C.n * TAU; return [C.bc * Math.sin(a), C.bc * Math.cos(a)]; });
  const inPlane = ([, z]) => Math.abs(z) < 1; for (const w of [false, true]) part(w ? 'CasingStudsPlane' : 'CasingStuds', { zh: w ? '泵殼螺樁（剖面上的兩支）' : '泵殼螺樁 1/2″×8', step: 'detail', tech: '陣列', explode: [-130, 0, 0], whole: w }, xStud(ringN.filter((p) => inPlane(p) === w).map(([y, z]) => [19.4, y, z]), stud(C.stud, 48.6, 31.6), bolt));
  part('FrontFootBolts', { zh: '前腳螺栓 1/2″×2', step: 'detail', tech: '陣列', explode: [-230, -60, 0] }, instances(merge(xf(stud(12.7, 32, 14), {}), xf(nut(20, 11), { p: [0, 14.4, 0] }), xf(K.cyl(13, 1.6, { seg: 24 }), { p: [0, 12.8, 0] })), bolt, [-1, 1].map((s) => mat4({ p: [D.foot, -D.b73.D + 0.2, s * D.b73.E1 / 2] }))));
  const valve = (at, parent, axis) => { const v = P.ballValve(n), lever = group(mesh(v.lever, red), mesh(v.nut, bolt)), g = K.at(group(mesh(v.body, brass), lever), at, axis === 'z' ? [0, -90, 0] : [0, 0, 0]); lever.rotation.y = Math.PI / 2; return { g, lever }; };
  const drainV = valve([-1, C.drain[0], C.drain[3] + 23], null, 'z'), dz = C.drain[3];
  const drainPart = part('DrainValve', { zh: '泵殼排放閥 1/2″', tech: '車削＋板件', explode: [-230, -40, 150], note: '接在渦殼最低處；拆檢前要排空' }, mesh(merge(P.rod([-1, C.drain[0], dz - 12], [-1, C.drain[0], dz + 8], 7.4, 16), K.sweep([[-1, C.drain[0], dz + 40], [-1, C.drain[0], dz + 48], [-1, C.drain[0] - 4, dz + 55], [-1, C.drain[0] - 12, dz + 57], [-1, C.drain[0] - 30, dz + 57]], { r: 7, seg: 18, ring: 12 })), brass), drainV.g);

  // ---------------------------------------------------------------- 4. suction line
  const sL = [-350, 0, 0], F3 = D.F3, F4 = D.F4, r4 = 57.15, w4 = eng.PIPE[4][40];
  const suctionG = merge(P.flangeAt(n, 3, 'wn', '-x', [suc.wn, 0, 0]), P.reducer(n, suc.red[1], suc.red[0], r4, 44.45, w4, 5.49, suc.y, 0), P.pipeX(n, 4, suc.face + 1, suc.red[1] - 0.1, suc.y), P.flangeAt(n, 4, 'so', '+x', [suc.face, suc.y, 0]), P.rod([suc.tap, 42, 0], [suc.tap, 58, 0], 12, 24));
  const spoolMesh = solid(suctionG, spool, 'SuctionSpool');
  part('SuctionSpool', { zh: '吸入短管與 4×3 偏心大小頭', step: 'form', tech: '車削＋放樣', explode: sL, note: '平邊朝上：頂部沒有會積氣的高點' }, spoolMesh, solid(P.tube(39, F3.rf / 2, -D.gasket + C.x0 + 0.1, C.x0 - 0.1), packing));
  part('SuctionStub', { zh: '吸入管（上游）', tech: '車削', explode: [-450, 0, 0] }, solid(merge(P.flangeAt(n, 4, 'so', '-x', [suc.face2, suc.y, 0]), P.pipeX(n, 4, suc.end, suc.face2 - 1, suc.y)), pipe));
  const bf = P.butterfly(n), sucLever = group(mesh(bf.disc, steel), mesh(bf.stem, steel), mesh(bf.lever, bolt), mesh(bf.grip, red));
  part('SuctionValveBody', { zh: '吸入蝶閥 4″（對夾式）', tech: '車削＋擠出', explode: [-400, 0, 0] }, solid(bf.body, green), solid(bf.liner, rubber), solid(bf.neck, green), mesh(bf.teeth, bolt));
  const sucPart = part('SuctionLever', { zh: '吸入閥把手與閥盤', tech: '擠出', explode: [-400, 0, 90], note: '把手與管子平行＝全開；閥盤固定在同一支閥桿上' }, sucLever); sucLever.position.set(bf.X, suc.y, 0);
  part('PipeBolts', { zh: '吸入側法蘭螺栓', step: 'detail', tech: '陣列', explode: [-350, 60, 0] }, P.joint(3, suc.wn - F3.t, C.x0 + F3.t, 'x', 0, bolt), P.joint(4, suc.face2 - F4.t, suc.face + F4.t, 'x', suc.y, bolt));
  // ---------------------------------------------------------------- 5. discharge line
  const dU = [-230, 200, 0], dU2 = [-230, 290, 0], r2 = 30.15, F2 = D.F2, F15 = D.F15;
  part('DischargeSpool', { zh: '吐出短管與 2×1½ 同心大小頭', step: 'form', tech: '車削', explode: dU }, solid(merge(P.flangeAt(n, '1-1/2', 'wn', '+y', [0, dis.wn, 0]), P.reducer(n, dis.red[0], dis.red[1], 24.15, r2, 3.68, 3.91, 0, 0, 'y'), P.pipeY(n, 2, dis.red[1] + 0.1, dis.face - 1), P.flangeAt(n, 2, 'so', '-y', [0, dis.face, 0]), P.rod([-46, dis.tap, 0], [-28, dis.tap, 0], 12, 20)), pipe), solid(P.tube(20.6, F15.rf / 2, D.b73.X + 0.1, dis.wn - 0.1, {}, 'y'), rubber));
  const wf = P.wafer(n), flaps = [wf.right, wf.left].map((g) => mesh(g, steel)), flapG = K.at(group(...flaps, mesh(wf.pin, bolt)), [0, wf.y, 0]);
  part('CheckValve', { zh: '對夾雙瓣逆止閥 2″', tech: '車削', explode: [-230, 245, 0], note: '停機瞬間擋住回流；流速還大時硬停，兩片閥瓣會猛然關上' }, solid(wf.body, green), flapG);
  const gl = P.globe(n, fine), wheelTurn = group(mesh(gl.wheel, red), mesh(gl.top, bright)), GL = dis.globe; wheelTurn.position.set(0, gl.c, D.wheel.z);
  part('GlobeValve', { zh: '吐出球體閥 2″', step: 'form', tech: '距離場＋車削', explode: dU2 }, mesh(gl.body, valveS), mesh(gl.bonnet, valveS), mesh(gl.gland, bolt), instances(merge(nut(13, 7), xf(K.cyl(4, 10, { seg: 12 }), {})), bolt, gl.bolts.map((p) => mat4({ p, r: [90, 0, 0] }))));
  const wheelPart = part('Handwheel', { zh: '出口閥手輪', tech: '圓環＋掃掠', explode: [-230, 290, 110], note: '逆時針開；升桿式，手輪跟著閥桿往外退' }, wheelTurn);
  part('DischargeStub', { zh: '吐出管（下游）', tech: '車削', explode: [-230, 370, 0] }, solid(merge(P.flangeAt(n, 2, 'so', '+y', [0, dis.face2, 0]), P.pipeY(n, 2, dis.face2 + 1, dis.end)), pipe));
  part('PipeBolts2', { zh: '吐出側法蘭螺栓', step: 'detail', tech: '陣列', explode: [-230, 240, 60] }, P.joint('1-1/2', D.b73.X - F15.t, dis.wn + F15.t, 'y', 0, bolt), P.joint(2, dis.face - F2.t, GL[0] + 17, 'y', 0, bolt), P.joint(2, GL[1] - 17, dis.face2 + F2.t, 'y', 0, bolt));
  const ventV = valve([D.gauge.d[0], 284, 0]); ventV.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0))); // axis upright, lever in front
  const ventPart = part('VentValve', { zh: '排氣閥 1/2″ 與排氣管', tech: '車削＋掃掠', explode: [-230, 200, -150], note: '接在吐出壓力錶的三通下面；灌泵時打開，看到穩定出水才關' }, ventV.g, mesh(Site.ventTube(n), steel));
  const gS = P.gauge(n, { zf: D.gauge.s[2], lo: -1, hi: 1.5, step: 0.5, minor: 0.1, unit: 'bar' }), gD = P.gauge(n, { zf: D.gauge.d[2], lo: 0, hi: 4, step: 1, minor: 0.1, unit: 'bar', red: [3, 4] }), needleM = mat.paint('#15181b', { roughness: 0.4 });
  const dial = (g, [x, y, zf]) => { g.N.add(mesh(g.needle, needleM)); return K.at(group(mesh(g.case, steel), K.at(mesh(new THREE.CircleGeometry(D.gauge.r - 5.2, 56), mat.plastic('#ffffff', { map: K.texture(g.face, { color: true, wrap: false }), roughness: 0.6 })), [0, 0, zf - 3.9]), g.N, mesh(g.glass, lens), mesh(g.stem, brass)), [x, y, 0]); };
  part('SuctionGauge', { zh: '吸入壓力錶（複合錶 −1～1.5 bar）', tech: '車削＋畫布貼圖', explode: [-350, 90, 40] }, dial(gS, D.gauge.s), K.at(mesh(P.needleValve(56, 104), steel), [suc.tap, 0, 0]));
  part('DischargeGauge', { zh: '吐出壓力錶（0～4 bar）', tech: '車削＋畫布貼圖', explode: [-230, 200, 60] }, dial(gD, D.gauge.d), mesh(merge(P.rod([-44, dis.tap, 0], [D.gauge.d[0], dis.tap, 0], 6.5, 16), up(K.box(24, 24, 24, 3), [D.gauge.d[0], dis.tap, 0]), P.rod([D.gauge.d[0], dis.tap - 24, 0], [D.gauge.d[0], dis.tap + 26, 0], 6.5, 16), up(K.box(26, 21, 22, 3), [-66, dis.tap, 0]), P.rod([-66, dis.tap, 11], [-66, dis.tap, 27], 4, 12), P.rod([-77, dis.tap, 25], [-55, dis.tap, 25], 2, 8), along(nut(17, 8), -46, dis.tap, 0, -1)), steel));
  const sup = Site.supports(n); floor('PipeStand', { zh: '吸入管支架（可調高）', step: 'detail', tech: '擠出', explode: [-420, 0, 0], note: '管重由支架承受，不能掛在泵的管口上' }, solid(sup.stand, dark)); floor('PipeRack', { zh: '吐出管支架與 U 形管夾', step: 'detail', tech: '方管＋掃掠', explode: [-230, 0, -220] }, mesh(sup.rack, dark), mesh(sup.clamp, bolt));

  // ---------------------------------------------------------------- 6. back pull-out unit: everything that comes out in one piece
  const unit = [], spin = [], pull = (name, o, ...x) => { const g = part(name, o, ...x); unit.push(g); return g; }, rotor = (name, o, ...x) => { const g = pull(name, { whole: false, ...o }, ...x); spin.push(g); return g; };
  const im = P.impeller(n), wheel = rotor('Impeller', { zh: '半開式葉輪（6 葉，後彎）', step: 'form', tech: '車削＋曲面厚片', explode: [-90, 0, 0], note: '葉片往轉向的反方向彎；前緣與泵殼只留 0.38 mm，背面還有排出葉片降低軸向力' }, solid(im.disc, impM), solid(im.vanes, impM), solid(im.back, impM), solid(xf(K.torus(16.6, 1.3, { seg: 32, ring: 8 }), { r: [0, 90, 0], p: [16.2, 0, 0] }), ptfe));
  pull('Cover', { zh: '後蓋（密封腔）', step: 'form', tech: '車削', explode: [0, 0, 0], note: '後拉時跟著轉子一起出來；大口徑密封腔讓液體帶走密封面的熱' }, solid(P.turn(D.cover, { seg: n(96, 48) }), coverM), solid(P.tube(105, 111.6, 33.95, 34.15), rubber));
  const se = P.seal(n), gn = P.gland(n);
  rotor('SealRotating', { zh: '機械軸封：旋轉部（石墨環、彈簧、軸套）', tech: '車削＋掃掠', explode: [60, 0, 0], note: '石墨環跟著軸轉，彈簧把它壓在固定環上' }, solid(se.sleeve, sealS), solid(se.ring, carbon), solid(se.collar, sealS), solid(se.thrust, sealS), mesh(se.springs, steel), mesh(se.sleeveScrews, dark), mesh(se.rings, rubber));
  pull('SealSeat', { zh: '機械軸封：固定環（碳化矽）', tech: '車削', explode: [92, 0, 0], note: '密封面在 x＝63 mm：兩個鏡面之間只有一層水膜' }, solid(se.seat, sic));
  pull('Gland', { zh: '軸封壓蓋（含沖洗孔）', tech: '車削', explode: [122, 0, 0] }, solid(gn.plate, glandM), mesh(gn.boss, glandM), solid(se.gasket, rubber), xStud(P.glandBolts(n).map(([y, z]) => [58, y, z]), merge(stud(9.5, 44, 32), xf(nut(16, 9), { p: [0, 30, 0] })), bolt));
  pull('Adapter', { zh: '軸承架轉接座', step: 'form', tech: '距離場：圓錐殼開兩個窗', explode: [230, 0, 0], note: '兩側開窗，看得到軸封也拆得到沖洗管' }, solid(casting.adapter(fine), blue));
  pull('AdapterBolts', { zh: '轉接座螺栓', step: 'detail', tech: '陣列', explode: [262, 0, 0] }, xStud([45, 135, 225, 315].map((a) => [137.2, 66 * Math.sin(a * RAD), 66 * Math.cos(a * RAD)]), merge(nut(17, 8), xf(K.cyl(5, 1, { seg: 12 }), { p: [0, 7.6, 0] })), bolt));
  pull('BearingFrame', { zh: '軸承座（油浴）', step: 'form', tech: '距離場：圓筒融合油槽', explode: [470, 0, 0], note: '下半是油槽；油面要在最低滾珠的中心' }, solid(casting.frame(fine), blue));
  const Rb = P.bearing(n, D.bearing.rad), th = D.bearing.thr, Tb = P.bearing(n, th, { rows: [-th.row, th.row] }), sh = [310, -200, 60];
  pull('RadialBearing', { zh: '徑向軸承 6207（單列，自由端）', tech: '車削＋陣列', explode: sh, note: '外環可在孔內軸向滑動，讓軸受熱伸長' }, solid(Rb.outer, race));
  pull('ThrustBearing', { zh: '止推軸承 5306（雙列，固定端）', tech: '車削＋陣列', explode: sh }, solid(Tb.outer, race));
  rotor('Shaft', { zh: '泵軸', step: 'form', tech: '車削', explode: sh, whole: true, note: '葉輪端 3/4-10 螺紋：正轉越轉越緊，反轉會鬆脫' }, mesh(P.shaft(n), bright), mesh(up(K.box(34, 4.76, 4.76, 0.4), [321, 11.1, 0]), dark));
  rotor('InnerRaces', { zh: '軸承內環與鎖緊螺帽', step: 'detail', tech: '車削', explode: sh }, solid(Rb.inner, race), solid(Tb.inner, race), solid(P.lockNut(n), dark));
  const cage = pull('Cages', { zh: '滾珠與保持器', step: 'detail', tech: '陣列', explode: sh, whole: true, note: '保持器轉速約是軸的 0.4 倍' }, instances(Rb.balls.geo, bright, Rb.balls.at), instances(Tb.balls.geo, bright, Tb.balls.at), mesh(Rb.cage, cageM), mesh(Tb.cage, cageM));
  const iso = P.isolators(n); pull('Isolators', { zh: '迷宮式油封（固定部）', step: 'detail', tech: '車削', explode: [400, -200, 60] }, solid(iso.stator, bronze)); rotor('IsolatorRotors', { zh: '迷宮式油封（旋轉部）', step: 'detail', tech: '車削', explode: [430, -200, 60] }, solid(iso.rotor, bronze));
  pull('ThrustHousing', { zh: '止推軸承套（葉輪間隙調整）', tech: '車削＋陣列', explode: [600, 0, 0], note: '三支頂、三支拉：前後移動整支軸，調出葉輪與泵殼的 0.38 mm' }, solid(P.thrustHousing(n), blue), xStud(range(6, (i) => { const a = (i * 60 + 30) * RAD; return [291, 49 * Math.sin(a), 49 * Math.cos(a)]; }), merge(nut(12, 6), xf(K.cyl(4, 4, { seg: 12 }), { p: [0, 5.6, 0] })), bolt), solid(xf(K.torus(41, 1.4, { seg: 40, ring: 8 }), { r: [0, 90, 0], p: [262, 0, 0] }), rubber));
  pull('Oil', { zh: '潤滑油（ISO VG 68）', step: 'detail', tech: '擠出', explode: [470, -120, 0] }, solid(P.oilBody(), oilS));
  const ol = P.oiler(n); pull('Oiler', { zh: '定液位注油杯', tech: '車削', explode: [470, -20, 120], note: '油面下降時瓶裡的油自動補到設定高度' }, mesh(ol.pipe, steel), mesh(ol.cup, bolt), mesh(ol.oil, oilM), mesh(ol.glass, pane), mesh(ol.cap, bolt));
  const si = P.sight(n); pull('SightGlass', { zh: '油窗', tech: '車削', explode: [470, -20, 90] }, mesh(si.ring, brass), mesh(si.back, white), mesh(si.oil, oilM), mesh(si.glass, lens), mesh(si.dot, red));
  pull('Breather', { zh: '通氣加油蓋與油槽塞', step: 'detail', tech: '車削', explode: [470, 80, 0] }, mesh(K.at(mesh(P.turn([[0, 57.6], [9, 57.6], [9, 62], [12, 62], [13, 63], [13, 76], [11, 78.5], [0, 79]], { seg: 28 }, 'y')), [0, 0, 0]).geometry, dark), xf2(mesh(merge(nut(14, 7), xf(K.cyl(9, 1.6, { seg: 20 }), { p: [0, -1, 0] })), bolt), [160, D.frame.sump[2] + 15, 61], [90, 0, 0]));
  D.frame.breather && (m.parts.at(-1).inner.children[0].position.x = D.frame.breather);
  pull('RearFoot', { zh: '軸承座支腳', tech: '擠出', explode: [470, -110, 0], note: '只有一支螺栓：熱膨脹時不會把軸頂歪' }, solid(P.rearFoot(), blue), instances(xf(nut(14, 6), { r: [180, 0, 0] }), bolt, [-26, 26].map((z) => mat4({ p: [165, -95.6, z] }))));
  rotor('PumpHub', { zh: '泵端聯軸器輪轂', tech: '車削', explode: [455, 0, 0] }, solid(P.hub(n, 11.2, P.JOINT.hubP, 1), dark));

  // ---------------------------------------------------------------- 7. what has to come off first: guard, spacer, flush tube, nuts
  const gd = P.guard(), warn = K.canvas(256, 256, (g) => { g.fillStyle = '#f0b000'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#17191b'; g.beginPath(); g.moveTo(128, 24); g.lineTo(240, 222); g.lineTo(16, 222); g.closePath(); g.fill(); g.fillStyle = '#f0b000'; g.beginPath(); g.moveTo(128, 62); g.lineTo(208, 204); g.lineTo(48, 204); g.closePath(); g.fill(); g.fillStyle = '#17191b'; g.fillRect(119, 104, 18, 56); g.beginPath(); g.arc(128, 180, 11, 0, 7); g.fill(); });
  const guard = part('Guard', { zh: '聯軸器護罩', step: 'form', tech: '折板：條狀厚片留出槽孔', explode: [470, 290, 0], note: '拆下護罩，控制盤就不給啟動' }, solid(gd.sheet, yellow), solid(gd.feet, yellow), instances(merge(nut(13, 6), xf(K.cyl(9, 1.4, { seg: 20 }), { p: [0, -1.2, 0] })), bolt, gd.bolts.map((p) => mat4({ p }))), K.at(mesh(new THREE.PlaneGeometry(40, 40), mat.plastic('#ffffff', { map: K.texture(warn, { color: true, wrap: false }), roughness: 0.5 })), [397, -98, D.guard.w + 0.4]));
  const J = P.JOINT, link = part('Spacer', { zh: '隔離短管與疊片（撓性元件）', tech: '車削＋擠出', explode: [575, 0, 0], note: '長 88.9 mm：拿掉它，泵側就有空間往後退，不必動馬達' }, solid(P.spacer(n), dark), solid(merge(P.discPack(J.packP), P.discPack(J.packM)), race), mesh(P.couplingBolts(), bolt)); spin.push(link);
  const flush = part('FlushTube', { zh: '軸封沖洗管（Plan 11）', tech: '掃掠', explode: [40, 60, 170], note: '從吐出口取一點水沖密封面：帶走熱量，也防止密封腔積氣' }, mesh(Site.flushTube(n), steel));
  const nuts = ringN.map(([y, z]) => K.at(group(mesh(xf(nut(22.2, 11), { r: [0, 0, -90] }), bolt)), [52.3, y, z])); for (const w of [false, true]) part(w ? 'CasingNutsPlane' : 'CasingNuts', { zh: w ? '泵殼螺帽（剖面上的兩個）' : '泵殼螺帽', step: 'detail', tech: '陣列', explode: [285, 0, 0], whole: w }, ...nuts.filter((_, i) => inPlane(ringN[i]) === w));
  const footBolt = part('RearFootBolt', { zh: '後腳螺栓（單支）', step: 'detail', tech: '車削', explode: [470, -60, 70], whole: true }, K.at(mesh(merge(nut(19, 9), P.rod([0, -30, 0], [0, 0, 0], 6.2, 12), xf(K.cyl(13, 1.6, { seg: 24 }), { p: [0, -1.5, 0] })), bolt), [D.foot + D.b73.F, -D.b73.D + D.foot2.h + 1.7, 0]));

  // ---------------------------------------------------------------- 8. motor and control station
  const mo = P.motor(n), mR = [700, 0, 0];
  part('Motor', { zh: '馬達 3 HP 4P 182T（TEFC）', step: 'form', tech: '擠出散熱片＋車削', explode: mR, whole: true }, mesh(mo.body, grey), mesh(mo.cowl, grey), mesh(mo.eye, bolt), instances(merge(nut(15, 9), xf(K.cyl(6, 12, { seg: 12 }), {}), xf(K.cyl(11, 1.5, { seg: 20 }), {})), bolt, mo.bolts.map((p) => mat4({ p }))),
    K.at(eng.nameplate({ w: 82, h: 46, title: '3-PHASE INDUCTION MOTOR', px: 10, rows: [['HP / P', '3 / 4P'], ['FRAME', '182T TEFC'], ['V / Hz', '460 / 60'], ['A / RPM', '3.97 / 1750'], ['EFF / SF', '89.5 % / 1.15']] }), [631, 10, M.r + 0.6]), mesh(up(K.box(86, 50, 14, 2), [631, 10, M.r - 7.2]), grey));
  const motorShaft = part('MotorShaft', { zh: '馬達軸與鍵', tech: '車削', explode: [670, 0, 0], whole: true }, mesh(mo.shaft, bright), mesh(mo.key, dark)), motorHub = part('MotorHub', { zh: '馬達端聯軸器輪轂', tech: '車削', explode: [630, 0, 0] }, solid(P.hub(n, 14.35, J.hubM, -1), dark)); spin.push(motorShaft, motorHub);
  const swapPart = part('TerminalBox', { zh: '馬達接線盒', tech: '方塊', explode: [700, 0, -90], whole: true, note: '任兩相對調，馬達就反轉：第一次送電要先點動確認轉向' }, mesh(mo.box, grey), mesh(mo.board, black), instances(xf(nut(9, 5), { r: [-90, 0, 0] }), brass, mo.studs.map((x) => mat4({ p: [x, 4, mo.studZ - 2.6] })))), lid = K.at(group(mesh(mo.lid, grey)), mo.hinge), leads = ['#b8302a', '#e6e4dc', '#2c5fb0'].map((c, i) => K.at(group(mesh(mo.lead, mat.rubber(c))), [mo.studs[i], 0, mo.studZ])); swapPart.add(lid, ...leads);
  const pn = Site.panel(n), pB = [700, 40, -160], cv = K.canvas(...SIZE, () => {}), g2d = cv.getContext('2d'), tex = K.texture(cv, { color: true, wrap: false }), scr = mat.plastic('#101010', { map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.95, roughness: 0.25 });
  const words = K.canvas(1400, 130, (g) => { g.fillStyle = '#eef0ec'; g.fillRect(0, 0, 1400, 130); g.fillStyle = '#1b1f23'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 62px "Noto Sans TC","Microsoft JhengHei",sans-serif'; ['啟動', '停止', '頻率', '復歸'].forEach((w, i) => g.fillText(w, 700 + (pn.at[i][0] - pn.cx) * 5, 68)); });
  floor('Panel', { zh: '現場控制盤（變頻器＋畫面）', step: 'form', tech: '擠出', explode: pB, whole: true }, mesh(pn.cabinet, white), mesh(pn.door, white), mesh(pn.bezel, black), mesh(pn.post, dark), mesh(pn.hinges, bolt), mesh(pn.lock, bolt), mesh(pn.conduit, bolt), instances(pn.collar, bolt, pn.at.map((p) => mat4({ p, r: [90, 0, 0] }))), K.at(mesh(new THREE.PlaneGeometry(280, 26), mat.plastic('#ffffff', { map: K.texture(words, { color: true, wrap: false }), roughness: 0.5 })), [pn.cx, pn.at[0][1] - 38, pn.front + 0.4]), K.at(eng.nameplate({ w: 124, h: 20, title: 'P-101A  PROCESS PUMP', rows: [], px: 8, rivets: false }), [pn.cx, pn.at[0][1] + 34, pn.front + 0.3]));
  floor('Screen', { zh: '控制盤畫面：泵曲線與運轉點', step: 'detail', tech: '畫布貼圖', explode: pB, whole: true }, K.at(mesh(new THREE.PlaneGeometry(...Pn.scr), scr), pn.screen));
  const lamp = (c) => mat.lacquer(c, { emissive: c, emissiveIntensity: 0.05, roughness: 0.3 }), greenL = lamp('#1fa04c'), redL = lamp('#c9281e'), push = ['StartButton', 'StopButton', 'SpeedKnob', 'ResetButton'].map((k, i) => K.at(floor(k, { zh: ['啟動按鈕', '停止按鈕', '頻率旋鈕', '復歸按鈕'][i], step: 'detail', tech: '車削', explode: pB, whole: true }, xf2(mesh(i === 2 ? pn.knob : pn.button, [greenL, redL, black, white][i]), [0, 0, 0], [90, 0, 0])), pn.at[i]));

  // ---------------------------------------------------------------- 9. water: level while filling, streaks, bubbles at the vane inlets, jets
  const FL = 60, streakG = K.ball(1, 8).scale(2, 9.5, 2), streaks = range(FL, () => mesh(streakG, drop)), bubbles = range(24, () => mesh(K.ball(2.6, 10), bubble)), level = mesh(K.box(1, 1, 1), water), jetV = mesh(xf(K.cyl(1, 1, { seg: 12, r2: 0.8 }), { p: [0, -1, 0] }), water), jetD = mesh(xf(K.cyl(1, 1, { seg: 12, r2: 0.8 }), { p: [0, -1, 0] }), water), tiny = (o) => { o.scale.setScalar(0.001); return o; };
  for (const o of [...streaks, ...bubbles, level, jetV, jetD]) { o.userData.noShadow = true; o.userData.shadow = false; tiny(o); } jetV.position.set(...Site.VENT_END); jetD.position.set(-1, C.drain[0] - 31, dz + 57);
  part('Water', { zh: '水流示蹤與液面', step: 'detail', tech: '節點動畫', explode: left, whole: true, note: '沿真實流道走：吸入口 → 兩片葉片之間 → 渦殼 → 喉部 → 吐出口' }, ...streaks, level, jetV, jetD);
  const cav = part('Bubbles', { zh: '汽蝕氣泡', step: 'detail', tech: '節點動畫', explode: left, whole: true, note: '長在葉片進口的背壓面，流到高壓區就潰滅' }, ...bubbles); spin.push(cav);

  // ================================================================ behaviour
  // One state S, one show(): controls, both procedures and the live simulation only fill in S.
  const REST = { suction: 0, vent: 0, discharge: 0, drain: 0, speed: 0, guard: 0, start: 0, stop: 0, reset: 0, swap: 0, angle: 0, ps: 0, pd: 0, jet: 0, drip: 0, level: 0, flap: 0, cav: 0, t: 0, lit: 0, slip: 0, pull: 0, hand: 0, loop: -1, live: 0 }, s = { ...REST }, sim = new PumpSet(), flow = new Flow(FL), X = new THREE.Vector3(1, 0, 0), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new THREE.Vector3(), home = new THREE.Vector3(0, S, 0);
  let loop = null, moving = null, posing = false; const tour = () => (loop ??= Flow.loop(FL, { Q: duty().Q, n: duty().n }));
  /** Phases of the pull-out, on its own clock 0..15 (the way back runs the same clock down). */
  const stage = (t, a, b) => smooth(a, b, t);
  function show(s) {
    // rotor (clockwise from the motor side = negative about x); the balls and cages follow at 0.4 of the shaft speed
    const p = s.pull, back = 80 * stage(p, 8.6, 11.2), out = stage(p, 11.2, 13.8), turn = stage(p, 12.9, 14.9), yaw = 52 * RAD * turn, T = v1.set(back - 60 * turn, 130 * Math.sin(out * Math.PI / 2), 330 * out), piv = new THREE.Vector3(120, 0, 0), a = s.angle + s.hand;
    q2.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw); const pos = piv.clone().applyQuaternion(q2).negate().add(piv).add(home).add(T);
    for (const g of unit) { g.position.copy(pos); g.quaternion.copy(q2); } for (const g of spin) { q1.setFromAxisAngle(X, -(unit.includes(g) || g === cav ? a : s.angle)); if (unit.includes(g)) g.quaternion.copy(q2).multiply(q1); else g.quaternion.copy(q1); } cage.quaternion.copy(q2).multiply(q1.setFromAxisAngle(X, -0.4 * a)); cav.position.copy(home);
    if (s.slip) wheel.position.x -= 0.36 * s.slip; // unscrewed by reverse rotation: it creeps forward until it rubs
    // guard: up, forward, down onto the floor
    const G = Math.max(s.guard, stage(p, 0, 2)), lift = smooth(0, 0.45, G), away = smooth(0.3, 0.8, G), down = smooth(0.65, 1, G); guard.position.set(70 * away, S + 150 * lift - (150 + D.base.deck + 6) * down, 350 * away);
    const L = stage(p, 2.2, 4.4), L1 = smooth(0, 0.35, L), L2 = smooth(0.3, 1, L); link.position.set(-165 * L2, S + 95 * L1 * (1 - L2) - (S - 38.2) * L2, 330 * L2); const fl = stage(p, 4.2, 5.8); flush.position.set(20 * fl, S - 258 * smooth(0.45, 1, fl), 235 * smooth(0, 0.7, fl));
    nuts.forEach((o, i) => { // off the stud, out, round to the front, down in a row on the deck
      const u = stage(p, 5.4 + i * 0.16, 7.4 + i * 0.16), [y, z] = ringN[i], a0 = Math.atan2(y, z), a1 = -0.62, w = smooth(0.5, 0.82, u), g = smooth(0.78, 1, u), r = C.bc + 74 * smooth(0.3, 0.52, u), a = lerp(a0 < a1 - Math.PI + 0.1 ? a0 + TAU : a0, a1, w);
      o.position.set(lerp(52.3 + 26 * smooth(0, 0.34, u), 96 + i * 27, g), lerp(r * Math.sin(a), D.base.deck - S + 11.2, g), lerp(r * Math.cos(a), 156, g)); o.rotation.x = -smooth(0, 0.34, u) * TAU * 3; });
    const fb = stage(p, 7.4, 8.6); footBolt.position.set(0, S + 40 * smooth(0, 0.5, fb), 130 * smooth(0.4, 1, fb)); 
    // valves
    sucLever.rotation.z = Math.PI / 2 * s.suction; // parallel to the pipe = open, pointing away from the pump
    ventV.lever.rotation.y = Math.PI / 2 * (1 - s.vent); drainV.lever.rotation.y = Math.PI / 2 * (1 - s.drain); wheelTurn.rotation.z = TAU * 4.5 * s.discharge; wheelTurn.position.z = D.wheel.z + 18 * s.discharge; const f = 1.25 * s.flap; flaps[0].rotation.z = f; flaps[1].rotation.z = -f;
    gS.N.rotation.z = gS.angle(s.ps); gD.N.rotation.z = gD.angle(s.pd);
    { const k = smooth(0.3, 0.7, s.swap), [a, b] = [mo.studs[1], mo.studs[2]]; lid.rotation.y = 115 * RAD * smooth(0, 0.3, s.swap) * (1 - smooth(0.7, 1, s.swap)); leads[1].position.set(lerp(a, b, k), 0, mo.studZ - 24 * Math.sin(Math.PI * k)); leads[2].position.set(lerp(b, a, k), 0, mo.studZ - 12 * Math.sin(Math.PI * k)); } // lid off, two leads change places, lid on
    push[0].position.z = pn.at[0][2] - 4 * s.start; push[1].position.z = pn.at[1][2] - 4 * s.stop; push[3].position.z = pn.at[3][2] - 4 * s.reset; push[2].rotation.z = 4.4 * s.speed; greenL.emissiveIntensity = 0.05 + 1.5 * s.lit; redL.emissiveIntensity = 0.05 + 1.3 * (1 - s.lit) * (s.live ? 1 : 0.4);
    // water
    const jet = (o, k, h) => (k > 0.01 ? o.scale.set(3.4 * Math.sqrt(k), h, 3.4 * Math.sqrt(k)) : tiny(o)); jet(jetV, s.jet, 100); jet(jetD, s.drip, 14);
    if (s.level > 0.015 && s.level < 0.97) { const y = lerp(-118, 160, s.level), half = y < 100 ? Math.sqrt(Math.max(200, 121 ** 2 - y * y)) : 19; level.position.set(-1, y, y < 100 ? 0 : lerp(50, 0, clamp((y - 100) / 45))); level.scale.set(y < 100 ? 22 : 34, 1.6, half * 2); } else tiny(level);
    if (s.loop >= 0) streaks.forEach((o, i) => poseStreak(o, tour().at(i, s.loop), THREE)); else streaks.forEach((o, i) => poseStreak(o, flow.p[i], THREE, s.live));
    bubbles.forEach((o, i) => { const k = (s.t * 2.2 + i * 0.381) % 1, r = 36 + 20 * k, u = i % 6, size = s.cav * Math.sin(Math.PI * k ** 0.7) * (0.6 + 0.4 * ((i * 7) % 5) / 4); if (size < 0.02) { tiny(o); return; } const th = P.vaneAngle(r) + u * TAU / 6 - 5.2 / r; o.position.set(-6 - D.imp.slope * (D.imp.r - r) + 3 + ((i / 6 | 0) % 4) * 3.4, r * Math.sin(th), r * Math.cos(th)); o.scale.setScalar(size * 1.5); });
  }
  const setCase = (v) => { for (const [M0, o, low] of [[wet, casingMesh, 0.16], [spool, spoolMesh, 0.14], [packing, spoolMesh, 0.1]]) { const clear = v > 0.01; if (M0.transparent !== clear) { M0.transparent = clear; M0.needsUpdate = true; } M0.opacity = lerp(1, low, v); M0.depthWrite = v < 0.5; o.castShadow = v < 0.3; } };
  /** Fills in S and shows it; inside m.pose() the showing waits until every control has had its say. */
  const put = (fn) => (...a) => { if (posing) fn(...a); else { Object.assign(s, REST); fn(...a); show(s); } };
  const hand = (key) => put((v) => { if (!moving) s[key] = v; }), pose0 = m.pose.bind(m);
  const readSim = () => Object.assign(s, { angle: sim.angle, ps: sim.showPs ?? 0, pd: sim.showPd ?? 0, jet: sim.ventJet, level: sim.fill, flap: clamp(sim.Q / 16), cav: sim.cav ?? 0, t: sim.t, lit: sim.run ? 1 : 0, slip: sim.loose, live: clamp((sim.n - 60) / 200) * (sim.dry ? 0 : 1) });
  m.pose = (name, t = 0, run = 0) => { moving = m.motions.some((x) => x.name === name) ? name : null; posing = true; Object.assign(s, REST); if (!moving) { readSim(); s.drip = m.values.Drain * clamp(sim.fill * 4); if (shown) paint(input(m.values)); } pose0(name, t, run); posing = false; show(s); };

  // ---------------------------------------------------------------- 10. controls, in the order of the procedure
  const idle = () => !sim.turning && !sim.run, why = (o, fn) => Object.defineProperty(o, 'why', { get: fn, enumerable: true });
  m.control('Suction', { zh: '① 吸入閥', part: ['SuctionLever', 'SuctionValveBody'], kind: 'slide', hint: '把手與管子平行＝全開' }, hand('suction'));
  m.control('Vent', { zh: '② 排氣閥', part: 'VentValve', time: 0.5, sound: 'click', names: ['關', '開'], hint: '灌泵：等排氣管穩定出水再關' }, hand('vent'));
  m.control('Start', why({ zh: '③ 啟動', part: 'StartButton', kind: 'press', sound: 'click', when: (v) => v.Guard < 0.01 && !sim.tripped && !sim.burnt }, () => (sim.tripped || sim.burnt ? (idle() ? '有故障：先按「復歸」' : '有故障：先按 ⑤ 停止，停下來再按「復歸」') : '護罩沒裝回去，連鎖不給啟動')), hand('start'));
  m.control('Discharge', { zh: '④ 出口閥', part: 'Handwheel', kind: 'slide', hint: '轉速上來、壓力建立後慢慢開' }, hand('discharge'));
  m.control('Stop', { zh: '⑤ 停止', part: 'StopButton', kind: 'press', sound: 'click' }, hand('stop'));
  m.control('Speed', { zh: '變頻降速', part: 'SpeedKnob', kind: 'slide', hint: '設定頻率 60 → 24 Hz' }, hand('speed'));
  m.control('SeeThrough', { zh: '透視泵殼', part: 'Casing', time: 0.7, sound: 'slide', names: ['關', '開'] }, (v) => { setCase(v); });
  m.control('Guard', { zh: '聯軸器護罩', part: 'Guard', time: 1.6, sound: 'slide', sound2: 'thud', names: ['裝好', '拆下'], when: () => idle(), why: '泵還在轉，不能拆護罩' }, hand('guard'));
  m.control('Drain', { zh: '排放閥', part: 'DrainValve', time: 0.5, sound: 'click', names: ['關', '開'], when: () => idle(), why: '先停機再排放' }, hand('drain'));
  m.control('Swap', { zh: '兩相對調', part: 'TerminalBox', time: 2.4, sound: 'ratchet', sound2: 'clack', names: ['正確', '接反'], when: () => idle(), why: '停機才能改接線' }, hand('swap'));
  m.control('Reset', { zh: '復歸', part: 'ResetButton', kind: 'press', hint: '換軸封、把葉輪鎖回去、清除跳脫', sound: 'beep', when: () => idle(), why: '先按 ⑤ 停止，等泵停下來' }, hand('reset'));

  // ---------------------------------------------------------------- 11. scripted procedures
  const A = [[0.4, 1.9], [1.4, 1.9], [7.9, 8.4], [9, 9.4], [15, 21], [28, 32], [33, 33.4], [40.4, 41.9], [42, 42.5], [45, 45.5]], END = 46; // suction open, vent open, vent shut, start, discharge open, shut, stop, suction shut, drain open, drain shut
  const inputs = (t) => ({ suction: smooth(...A[0], t) - smooth(...A[7], t), vent: smooth(...A[1], t) - smooth(...A[2], t), discharge: 0.75 * (smooth(...A[4], t) - smooth(...A[5], t)), drain: smooth(...A[8], t) - smooth(...A[9], t), hz: 60 }), bump1 = ([a, b], t) => Math.sin(Math.PI * clamp((t - a) / (b - a)));
  const SCREEN = ['n', 'f', 'line', 'Q', 'H', 'amps', 'power', 'turning', 'npsha', 'npshr', 'T', 'seal', 'fill', 'showPs', 'showPd', 'code'], still = (z, u) => ({ u, ...Object.fromEntries(SCREEN.map((k) => [k, z[k]])) }); let shown = null; let told = null; const display = (f) => { told = report(f, f.u); if (f !== shown) { shown = f; draw(g2d, f, f.u); tex.needsUpdate = true; } }; // the panel tells the truth during the scripted runs too
  let film = null; const filmOf = () => { if (film) return film; const z = new PumpSet(), FPS = 30, rows = [], stills = []; z.line = 1; let on = false, off = false; for (let i = 0; i <= END * 60; i++) { const t = i / 60; if (!on && t > 9.2) { on = true; z.start(); } if (!off && t > 33.2) { off = true; z.stop(); } z.step(1 / 60, inputs(t)); if (i % 2 === 0) rows.push([z.angle, z.showPs, z.showPd, z.ventJet, z.fill, z.Q, z.run ? 1 : 0, z.n]); if (i % 15 === 0) stills.push(still(z, inputs(t))); } const turns = Math.round(rows.at(-1)[0] / TAU / 5) * 5 * TAU / rows.at(-1)[0]; for (const r of rows) r[0] *= turns; return (film = { FPS, rows, stills }); };
  m.motion('Startup', { zh: '標準啟動程序', period: END, loop: false, trigger: null, fps: 12, when: (v) => idle() && v.Suction < 0.01 && v.Discharge < 0.01 && v.Guard < 0.01 && v.Drain < 0.01, why: '先停機、關上兩個閥、裝回護罩', hint: '開吸入閥 → 排氣灌泵 → 閉閥啟動 → 慢開出口閥；停機先關出口閥', sounds: [{ t: 0.5, kind: 'slide' }, { t: 1.5, kind: 'click' }, { t: 7.9, kind: 'click' }, { t: 9.1, kind: 'click' }, ...range(30, (i) => ({ t: 9.6 + i * 0.8, kind: 'whirr', gain: 0.8 })), { t: 33.1, kind: 'click' }, { t: 40.5, kind: 'slide' }, { t: 42, kind: 'click' }, { t: 45, kind: 'click' }] }, put((t) => {
    const { FPS, rows, stills } = filmOf(), k = Math.min(t * FPS, rows.length - 1), i = Math.floor(k), a = rows[i], b = rows[Math.min(i + 1, rows.length - 1)], r = a.map((v, j) => lerp(v, b[j], k - i)), fade = 1 - smooth(END - 0.6, END, t); Object.assign(s, inputs(t), { angle: r[0], ps: r[1] * fade, pd: r[2] * fade, jet: r[3], level: r[4] * fade, flap: clamp(r[5] / 16), lit: r[6], start: bump1(A[3], t), stop: bump1(A[6], t), drip: (smooth(...A[8], t) - smooth(...A[9], t)) * clamp(r[4] * 4) }); display(stills[Math.min(stills.length - 1, Math.floor(t * 4))]);
  }));
  const STAGES = [[0.02, '停機、排空、上鎖掛牌', '開始拆之前，先確認電源鎖好、泵殼排空'], [2, '拆聯軸器護罩', '鬆開四支固定螺栓，放到旁邊'], [4, '拆隔離短管', '拿掉 88.9 mm 的短管，馬達不必動'], [5.6, '拆沖洗管', '軸封的 Plan 11 管路先脫開'], [8.5, '拆泵殼螺帽與後腳螺栓', '螺帽排在底座上，墊片要換新'], [15, '整組轉子往後抽', '泵殼、吸入管、吐出管都留在原位'], [99, '檢查葉輪與軸封', '看葉片前緣磨耗、軸封面、軸承間隙']], OUT = 15, HOLD = 18.6, PERIOD = 30, stepOf = (t) => { // the caption of the strip-down, also played backwards
    const p = t < OUT ? t : t < HOLD ? 99 : OUT * (1 - (t - HOLD) / (PERIOD - HOLD)), back = t >= HOLD, [, state, why] = STAGES.find(([k]) => p <= k), done = back && p <= 0.02; return { tone: done ? 'ok' : '', readings: [], state: done ? '裝回完成' : back ? `裝回：${state.replace(/^整組|往後抽$|^拆/g, '')}` : state, why: done ? '重新對心，灌泵後再啟動' : back ? '照相反的順序，換新墊片' : why }; };
  m.motion('PullOut', { zh: '後拉式拆檢', period: PERIOD, loop: false, fps: 15, when: (v) => idle() && v.Suction < 0.01 && v.Discharge < 0.01 && v.Guard < 0.01 && sim.fill < 0.05, why: '先停機、關上兩個閥，再開排放閥排空', hint: '護罩 → 短管 → 沖洗管 → 泵殼螺帽 → 整組往後抽；泵殼、管線、馬達不動（懸空為示意，現場用吊帶）', sounds: [{ t: 0.1, kind: 'clack' }, { t: 1.9, kind: 'thud' }, { t: 2.3, kind: 'ratchet' }, { t: 4.3, kind: 'click' }, ...range(4, (i) => ({ t: 5.7 + i * 0.4, kind: 'ratchet' })), { t: 7.5, kind: 'ratchet' }, { t: 8.7, kind: 'slide' }, { t: 11, kind: 'thud' }, { t: 21.6, kind: 'slide' }, { t: 23.4, kind: 'thud' }, ...range(4, (i) => ({ t: 24.2 + i * 0.3, kind: 'ratchet' })), { t: 29.9, kind: 'thud' }] }, put((t) => {
    s.pull = t < OUT ? t : t < HOLD ? OUT : OUT * (1 - (t - HOLD) / (PERIOD - HOLD)); s.hand = Math.PI * 0.9 * Math.sin(Math.PI * clamp((t - OUT + 0.4) / (HOLD - OUT + 0.2))); told = stepOf(t);
  }));
  let steady = null; const duty = () => { if (steady) return steady; const z = new PumpSet(), u = { suction: 1, vent: 0, discharge: 0.75, drain: 0, hz: 60 }; z.prime(); z.start(); for (let i = 0; i < 900; i++) z.step(1 / 60, u); return (steady = { Q: z.Q, n: z.n, showPs: z.showPs, showPd: z.showPd, still: still(z, u) }); };
  const TT = 5 * SLOW * 60 / duty().n; m.motion('Flow', { zh: '水流慢動作', period: TT, loop: true, hint: '慢 36 倍：水在葉片之間被甩出，順著轉向繞渦殼一圈', fps: 20 }, put((t) => { const k = t / TT; Object.assign(s, { suction: 1, discharge: 0.75, angle: 5 * TAU * k, loop: t, ps: duty().showPs, pd: duty().showPd, flap: 1, lit: 1 }); display(duty().still); }));

  // ---------------------------------------------------------------- 12. the running simulation (page only)
  let was = {}, drawn = 1, noise = 0, seen = null; const input = (v) => ({ suction: v.Suction, vent: v.Vent, discharge: v.Discharge, drain: v.Drain, swap: v.Swap > 0.5, hz: MOTOR.fmax * (1 - 0.6 * v.Speed) }), paint = (u) => { shown = null; draw(g2d, sim, u); tex.needsUpdate = true; }; paint({ suction: 0, discharge: 0, hz: 60 });
  m.play({ zh: '照 ①～⑤ 操作；螢幕上看運轉點。想看錯誤後果：不排氣就啟動、運轉中關小吸入閥、關著出口閥一直轉', keys: [] }, (dt, { values: v }) => {
    const say = [], edge = (k) => (v[k] ?? 0) > 0.5 && !(was[k] > 0.5);
    if (moving) { const now = JSON.stringify(['Suction', 'Vent', 'Discharge', 'Drain', 'Guard', 'Start', 'Stop', 'Speed'].map((k) => Math.round((v[k] ?? 0) * 100))); if (seen && seen !== now) say.push({ kind: 'stop' }); seen = now; was = { ...v }; if (told) say.push(tellOf(told)); return say; } seen = null;
    if (edge('Start')) { if (v.Guard < 0.01 && sim.start(v.Swap > 0.5)) say.push({ kind: 'thud', gain: 0.5 }); else say.push({ kind: 'clack' }); } if (edge('Stop')) { sim.stop(); say.push({ kind: 'clack', gain: 0.6 }); } if (edge('Reset')) sim.repair(); was = { ...v };
    const u = input(v), slam0 = sim.slam, n0 = sim.tripped; { const k = Math.max(1, Math.ceil(dt / 0.02)); for (let i = 0; i < k; i++) sim.step(dt / k, u); } if (sim.slam > slam0 + 0.1) say.push({ kind: 'thud', gain: 1.4 }); if (sim.tripped && !n0) say.push({ kind: 'clack', gain: 1.4 });
    flow.step(Math.min(dt, 0.05), { Q: sim.dry ? 0 : sim.Q, n: Math.max(sim.n, 1), angle: sim.angle, rate: 0 });
    noise -= dt; if (sim.turning && noise <= 0) { noise = 0.5; say.push({ kind: 'whirr', gain: 0.25 + 0.8 * sim.n / MOTOR.n }); if ((sim.cav ?? 0) > 0.1) say.push({ kind: 'ratchet', gain: 0.5 + sim.cav }); if (sim.code === 'reverse' || sim.code === 'dry') say.push({ kind: 'ratchet', gain: 0.35 }); }
    Object.assign(s, REST); readSim(); Object.assign(s, { suction: v.Suction, vent: v.Vent, discharge: v.Discharge, drain: v.Drain, speed: v.Speed, guard: v.Guard, start: v.Start, stop: v.Stop, reset: v.Reset, swap: v.Swap, drip: v.Drain * clamp(sim.fill * 4) }); show(s);
    if ((drawn += dt) > 0.12) { drawn = 0; paint(u); told = report(sim, u); } if (told) say.push(tellOf(told)); return say;
  });
  show(s);
  m.pump = { sim, state: s, show, input, unit, flow, tour, nuts }; void sucPart; void ventPart; void drainPart; void wheelPart; void PUMP;
  return m;
}
/** Places a mesh and hands it back. */
function xf2(o, p, r) { o.position.set(...p); o.rotation.set(...r.map((a) => a * RAD)); return o; }
