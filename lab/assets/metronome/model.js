// 機械節拍器. Sizes: size.js. Swing, spring and escapement: works.js. Shapes: parts.js. Surfaces: look.js.
// Every moving thing is placed by apply(state); motions, controls and the running metronome only fill in the state.
import * as K from '../../kit/index.js';
import sheet from './sheet.js';
import { A, D, LEAN, MARKS, POINT, RAD, TERMS, TILT, TIP, Z, half, inertia, toWorld } from './size.js';
import * as W from './works.js';
import * as P from './parts.js';
import { makeLook } from './look.js';
const { THREE, Model, mesh, lerp, clamp, smooth, range } = K, { PI, sin, cos, abs, max, min, floor, round, sqrt } = Math, { put, join } = P;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), ZZ = new THREE.Vector3(0, 0, 1), ONE = new THREE.Vector3(1, 1, 1);
const TOP = W.PLACES[0], BOTTOM = W.PLACES.at(-1), GRIP = 22 * RAD, HALFWAY = W.SPRING.turns / 2;   // GRIP: how far a hand draws the rod aside before letting go
/** The nick nearest to a height of the slider, 0 = 208 at the bottom, 1 = 40 at the top. */
export const nick = (v) => { const x = lerp(BOTTOM, TOP, v); let k = 0; W.PLACES.forEach((p, i) => { if (abs(p - x) < abs(W.PLACES[k] - x)) k = i; }); return k; };

export async function build({ detail = 1 } = {}) {
  const m = new Model(sheet, { detail }), L = makeLook(), B = D.body, S = D.strip;
  // ---------------------------------------------------------------- where things belong: the case stands on the table, the works sit in the frame of the board
  const FRAME = new THREE.Matrix4().compose(new THREE.Vector3(...A), new THREE.Quaternion().setFromAxisAngle(X, -TILT), ONE), I = new THREE.Matrix4(), body = [];
  /** A part that goes along when the case is tipped. board: true = made in the frame of the board. */
  const piece = (name, o, ...a) => { const g = m.part(name, o, ...a), it = { g, base: o.board ? FRAME : I, local: new THREE.Matrix4() }; body.push(it); return it; };
  const lines = (...g) => join(g);

  // ---------------------------------------------------------------- block
  { const n = [[0, D.feet.h, D.base / 2 * Math.SQRT2], [0, 18, D.base / 2 * Math.SQRT2]], box = K.box(D.base, 13, D.base).translate(0, 11.5, 0), pyr = K.xf(K.cyl(B.a0 * Math.SQRT2, B.y1 - B.y0, { r2: B.a1 * Math.SQRT2, seg: 4 }), { r: [0, 45, 0], p: [0, B.y0, 0] }), top = K.box(45, 12, 45).translate(0, 211, 0), key = K.box(20, 28, 5).translate(54, 66, -18); void n; m.block(box, pyr, top, key, K.box(S.w, S.h, S.l).translate(S.x, S.h / 2, 0)); }

  // ---------------------------------------------------------------- the case
  const KEY = toWorld([0, W.BARREL[1], W.BARREL[2]]), hole = K.circlePts(4, 28, KEY[2], KEY[1]).reverse();
  const door = piece('Door', { zh: '左側板', step: 'form', tech: '擠出、貼到斜面', explode: [-95, 0, 0], note: '這裡做成門，才看得到機芯；真的節拍器側板是黏死的' }, mesh(P.sideWall(-1, [], 1.2), L.case), mesh(P.lining(-1), L.bare));
  piece('SideKey', { zh: '右側板', step: 'form', tech: '擠出、貼到斜面', explode: [80, 0, 0] }, mesh(P.sideWall(1, [hole]), L.case), mesh(P.lining(1, [hole]), L.bare));
  piece('Back', { zh: '背板與出聲孔', step: 'form', tech: '擠出', explode: [0, 0, -95] }, mesh(P.backWall(), L.case), mesh(P.lining(0, P.HOLES()), L.bare));
  piece('FrontPanel', { zh: '下前板', step: 'form', tech: '擠出', explode: [0, -8, 85], board: true }, mesh(P.frontPanel(), L.case));
  piece('ScaleBoard', { zh: '面板（也是共鳴板）', step: 'form', tech: '擠出', explode: [0, 14, 22], board: true, note: '機芯鎖在它背後，滴答聲靠它放大' }, mesh(P.scaleBoard(), L.case), mesh(P.lining(2), L.bare));
  piece('Plinth', { zh: '底座', step: 'form', tech: '線腳', explode: [0, -50, 0] }, mesh(P.plinth(), L.case));
  piece('Cap', { zh: '頂蓋', step: 'form', tech: '線腳', explode: [0, 40, 0] }, mesh(P.cap(), L.case));
  { const f = P.foot(), at = range(4, (i) => K.mat4({ p: [(i & 1 ? 1 : -1) * D.feet.at, 0, (i & 2 ? 1 : -1) * D.feet.at] })); piece('Feet', { zh: '黃銅腳與毛氈', step: 'part', tech: '車削', explode: [0, -72, 0] }, K.instances(f.bun, L.brass, at, 'Buns'), K.instances(f.felt, L.felt, at, 'Felts')); }
  piece('Inlay', { zh: '嵌銅線', step: 'detail', tech: '擠出、貼到斜面', explode: [0, 0, 0], note: '銅線嵌進木頭裡，只露出一點點' }, mesh(P.sideLine(1), L.line));
  const doorLine = piece('InlayDoor', { zh: '嵌銅線（左側板）', step: 'detail', tech: '擠出、貼到斜面', explode: [-95, 0, 0] }, mesh(P.sideLine(-1), L.line));
  { const w = (y) => P.wide(y, Z.face); piece('InlayFront', { zh: '嵌銅線（下前板）', step: 'detail', tech: '擠出', explode: [0, -8, 85], board: true }, mesh(lines(P.frame((y) => w(y) - 7, -40.5, D.lower - 7, Z.face), P.frame((y) => w(y) - 9.4, -38.1, D.lower - 9.4, Z.face, 0.35)), L.line)); }
  piece('Finial', { zh: '頂鈕', step: 'detail', tech: '車削', explode: [0, 58, 0] }, mesh(P.finial(), L.brass));
  { const q = P.plaque(), g = q.plate, uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 50 + 0.5, p.getY(i) / 22 + 0.5); const pins = q.pins.map(([x, y, z]) => P.screwZ(x, y, z, 1.1, x)), at = [0, -18.5, Z.face]; piece('Plaque', { zh: '銅牌', step: 'detail', tech: '擠出、程式貼圖', explode: [0, -8, 105], board: true }, mesh(put(g, at), L.plate), mesh(put(q.rim, at), L.brass), mesh(put(join(pins.map((s) => s.head)), at), L.brass), mesh(put(join(pins.map((s) => s.slot)), at), L.dark)); }
  { const s = D.scale, g = K.extrude([[-s.a0, s.y0], [s.a0, s.y0], [s.a1, s.y1], [-s.a1, s.y1]], 0.8, { bevel: 0.15, center: false }).translate(0, 0, Z.board), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / s.a0 / 2 + 0.5, (p.getY(i) - s.y0) / (s.y1 - s.y0)); const pins = [[-s.a0 + 2.6, s.y0 + 2.4], [s.a0 - 2.6, s.y0 + 2.4]].map(([x, y]) => P.screwZ(x, y, Z.board + 0.8, 0.95, x)); piece('Scale', { zh: '刻度板', step: 'part', tech: '程式貼圖', explode: [0, 14, 40], board: true, note: '每一格的位置都由公式與模擬算出，不是等分' }, mesh(g, L.scale), mesh(join(pins.map((q) => q.head)), L.brass), mesh(join(pins.map((q) => q.slot)), L.dark)); }
  piece('Escutcheon', { zh: '鑰匙孔銅圈', step: 'detail', tech: '車削', explode: [100, 0, 0] }, mesh(K.xf(P.escutcheon(), { r: [0, 0, Math.atan(0.1727) / RAD] }).translate(half(KEY[1]) - 0.05, KEY[1], KEY[2]), L.brass));
  { const leaf = [0.24, 0.76].map((u) => { const y = lerp(B.y0, B.y1, u), a = half(y); return put(K.cyl(1.5, 13, { seg: 16, bevel: 0.3 }).translate(0, -6.5, 0), [-a - 0.4, y, -a - 0.4], [9.8, 0, -9.8]); }); piece('Hinges', { zh: '側板鉸鏈', step: 'detail', tech: '車削', explode: [-60, 0, -60] }, mesh(join(leaf), L.brass)); }

  // ---------------------------------------------------------------- cover and strip: they stand on the table
  const c = P.cover(), lid = m.part('Cover', { zh: '前蓋', step: 'part', tech: '擠出、放樣', explode: [0, 10, -150] }, mesh(c.shell, L.case), mesh(c.line, L.line), mesh(c.knob, L.brass));
  const strip = m.part('Strip', { zh: '墊腳木條', step: 'detail', tech: '擠出', explode: [45, 0, 0], at: [S.x, 0, 0], note: '塞到腳下，桌子就像不平' }, mesh(P.grain(K.box(S.w, S.h, S.l, 0.5, 2).translate(0, S.h / 2, 0), (q) => q[2], (q) => q[0] + q[1], [0.4, 0.2]), L.pale));

  // ---------------------------------------------------------------- the pendulum
  const swing = (name, o, ...a) => piece(name, { ...o, board: true, whole: true }, ...a), rod = swing('Rod', { zh: '擺桿', step: 'part', tech: '擠出', explode: [0, 14, 74], note: '兩側每一格有一個小缺口，滑塊的彈片會卡住' }, mesh(P.rod(W.PLACES), L.steel));
  const bobG = P.bob(), bob = swing('Bob', { zh: '固定錘', step: 'part', tech: '車削', explode: [0, -10, 60], note: '藏在下前板後面，比滑塊重四倍多' }, mesh(bobG.shell, L.satin), mesh(bobG.rings, L.brass));
  const sl = P.slider(), slider = swing('Slider', { zh: '滑塊', step: 'part', tech: '擠出、車削', explode: [0, 14, 96], note: '上緣對準的數字就是每分鐘拍數' }, mesh(sl.front, L.satin), mesh(sl.ribs, L.brass), mesh(sl.clip, L.steel), mesh(sl.groove, L.dark));
  const ax = P.axle(), axle = swing('Axle', { zh: '擺軸', step: 'part', tech: '車削', explode: [0, 0, -30] }, mesh(ax.steel, L.steel), mesh(ax.boss, L.brass)), disc = swing('Disc', { zh: '缺口圓盤', step: 'part', tech: '放樣', explode: [0, 0, -30], note: '缺口兩邊各有一片往後彎的斜唇，齒從斜唇滑過去，就推擺桿一把' }, mesh(P.disc(detail), L.lip));

  piece('Bush', { zh: '擺軸銅套', step: 'detail', tech: '車削', explode: [0, 14, 30], board: true, note: '只留下一點點空隙，擺軸在裡面幾乎不費力' }, mesh(P.bush(), L.brass));

  // ---------------------------------------------------------------- the movement behind the board
  const EX = [-60, 20, -20], cock = P.cocks(), PL = P.PLATE, posts = Object.values(P.POST), xs = PL.left - PL.t;
  { const heads = posts.map(([y, z], i) => P.screwX(y, z, xs, -1, 2.5, 0.5 + i * 1.3)), tail = posts.map(([y, z], i) => P.screwX(y, z, PL.right + PL.t, 1, 2.5, 1.1 + i)), nut = P.screwZ(0, 0, E(), 2.3, 0.9), b = P.feet();
    piece('Plate', { zh: '機芯夾板', step: 'part', tech: '擠出', explode: [70, 20, -20], board: true }, mesh(P.backPlate(), L.nickel), mesh(P.barrelCock(), L.nickel), mesh(join(b), L.nickel));
    piece('Pillars', { zh: '支柱', step: 'part', tech: '車削', explode: [30, 20, -20], board: true, whole: true }, mesh(join(P.pillars()), L.brass));
    piece('Cocks', { zh: '擒縱輪與發條盒的壓板', step: 'part', tech: '擠出', explode: [-88, 20, -20], board: true }, mesh(join(cock.wheel, cock.barrel), L.nickel)); piece('AxleCock', { zh: '擺軸後軸承', step: 'part', tech: '擠出', explode: [0, 0, -52], board: true }, mesh(cock.axle, L.nickel));
    piece('Screws', { zh: '燒藍螺絲', step: 'detail', tech: '車削', explode: [-104, 20, -20], board: true, whole: true }, mesh(join(heads.map((q) => q.head), tail.map((q) => q.head)), L.blue), mesh(join(heads.map((q) => q.slot), tail.map((q) => q.slot)), L.dark)); void nut; }
  const arb = P.arbors(), wheel = piece('EscapeWheel', { zh: `擒縱輪，兩排各 ${W.E.teeth} 齒`, step: 'part', tech: '擠出、車削', explode: EX, board: true, whole: true }, mesh(P.escapeWheel(), L.brass), mesh(P.pinion(), L.steel), mesh(arb.wheel, L.steel));
  const barrel = piece('Barrel', { zh: `發條盒 ${W.T.barrel} 齒`, step: 'part', tech: '漸開線、車削', explode: [20, 20, -60], board: true }, mesh(P.barrel(), L.brass));
  const arbor = piece('Arbor', { zh: '發條軸與棘輪', step: 'part', tech: '車削', explode: [-30, 20, -60], board: true, whole: true }, mesh(arb.barrel, L.steel), mesh(P.ratchet(), L.dark)), key = piece('Key', { zh: '發條鑰匙', step: 'part', tech: '曲線擠出、車削', explode: [105, 0, 0], board: true, whole: true }, mesh(P.key().wing, L.brass));
  // the spring: coils lie packed on the arbor and against the drum, a loose spiral joins the two packs. One drawn coil stands for two real ones.
  const COILS = 17, LOOSE = 3, TH = W.SPRING.t * 2.1, coilR = (i) => 4 + i * 0.8, spring = piece('Spring', { zh: '發條', step: 'part', tech: '車削、骨架蒙皮', explode: [45, 20, -60], board: true, whole: true, note: '上緊時一圈圈收到軸上，走的時候又攤回盒壁' }), coils = range(COILS, (i) => { const q = mesh(P.coil(coilR(i)), L.spring, `Coil${i}`), n = K.group(q); spring.g.add(n); return n; });
  const spiral = (() => { const N = m.n(40 * LOOSE), pos = [], idx = [], si = [], sw = [], h = W.SPRING.b / 2; for (let i = 0; i <= N; i++) { const u = i / N, a = u * LOOSE * 2 * PI, k = TH * 0.42 / lerp(6, 13, u); for (const [r, x] of [[1 - k, -h], [1 + k, -h], [1 + k, h], [1 - k, h]]) { pos.push(x, r * sin(a), r * cos(a)); si.push(0, 1, 0, 0); sw.push(1 - u, u, 0, 0); } if (i < N) for (let q = 0; q < 4; q++) { const j = i * 4 + q, l = i * 4 + (q + 1) % 4; idx.push(j, j + 4, l, l, j + 4, l + 4); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); K.orient(g); const flat = K.soften(g, 30); void flat; g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); const bones = [0, 1].map((i) => { const b = new THREE.Bone(); b.name = `Spiral_${i}`; return b; }), q = new THREE.SkinnedMesh(g, L.spring); q.name = 'Spiral'; q.add(...bones); q.updateMatrixWorld(true); q.bind(new THREE.Skeleton(bones)); q.frustumCulled = false; spring.g.add(q); return bones; })();
  { const C = P.CLICK, [y, z] = C.at, s = P.screwX(y, z, C.x - 0.9, -1, 1.7, 2.2); piece('ClickSpring', { zh: '棘爪彈簧', step: 'detail', tech: '掃掠', explode: [-104, 20, -60], board: true, whole: true }, mesh(join(s.head), L.blue), mesh(s.slot, L.dark), mesh(P.clickSpring(), L.steel)); }
  const click = piece('Click', { zh: '棘爪', step: 'detail', tech: '擠出', explode: [-104, 20, -60], board: true, whole: true, note: '上發條時一格格跳過，放手就卡住，不讓發條倒轉' }, mesh(P.click(), L.steel));
  const hk = P.hook(), hook = piece('Hook', { zh: '固定擺桿的鉤子', step: 'detail', tech: '擠出、車削', explode: [0, 34, 50], board: true }, mesh(hk.arm, L.brass), mesh(hk.pin, L.brass)); piece('HookLug', { zh: '鉤子座', step: 'detail', tech: '方盒', explode: [0, 34, 30], board: true }, mesh(P.hookLug(), L.brass));

  // ================================================================ one state, one function
  // a: angle of the rod (+ towards +x) · x: middle of the slider · wheel, wound: from works.js · turned: turns the key has made · hook, door, cover, strip: 0..1
  const rest = () => ({ a: 0, x: BOTTOM, beats: 0, s: 0, wound: HALFWAY, turned: 0, hook: 0, door: 0, cover: 0, strip: 0 });
  let Q = rest(), G = rest(); const wipe = m.reset.bind(m); m.reset = () => { Q = rest(); G = rest(); wipe(); };   // G: what the motion wants; controls add to it
  const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), tip = new THREE.Matrix4(), q1 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), PIVOT = new THREE.Matrix4().makeTranslation(TIP.x, 0, 0), UNPIVOT = new THREE.Matrix4().makeTranslation(-TIP.x, 0, 0);
  const turnAt = (it, p, axis, a) => it.local.compose(v1.set(...p), q1.setFromAxisAngle(axis, a), ONE);
  // the door turns about its slanting rear edge
  const edge0 = new THREE.Vector3(-B.a0, B.y0, -B.a0), edge = new THREE.Vector3(B.a0 - B.a1, B.y1 - B.y0, B.a0 - B.a1).normalize();
  // the cover: from the back wall, over the top, down in front, in
  const leanQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(...LEAN.up), new THREE.Vector3(...LEAN.out))), frameQ = new THREE.Quaternion().setFromAxisAngle(X, -TILT), n = [0, sin(TILT), cos(TILT)], off = (k, up = 0) => [0, A[1] + n[1] * k + up, A[2] + n[2] * k];
  const PATH = [[0, LEAN.at, leanQ], [0.16, [0, LEAN.at[1] + 4, LEAN.at[2] - 26], leanQ], [0.42, [0, 216, -78], q1.clone().slerpQuaternions(leanQ, frameQ, 0.3)], [0.6, [0, 216, 84], q1.clone().slerpQuaternions(leanQ, frameQ, 0.85)], [0.82, off(46), frameQ], [1, off(0.02), frameQ]];
  const lidPath = K.spline(PATH.map((p) => p[1]));
  function placeLid(u) { let i = 0; while (i < PATH.length - 2 && u > PATH[i + 1][0]) i++; const t = clamp((u - PATH[i][0]) / (PATH[i + 1][0] - PATH[i][0])); lid.position.set(...(i === 0 || i === PATH.length - 2 ? PATH[i][1].map((a, k) => lerp(a, PATH[i + 1][1][k], t)) : lidPath((i + t) / (PATH.length - 1)))); lid.quaternion.slerpQuaternions(PATH[i][2], PATH[i + 1][2], t); }
  /** Radii of the two packs of coils with w turns wound (area of the strip stays the same). */
  function packs(w) { const s = W.SPRING, inTurns = (s.set + w) * 0.86 + 1, ri = s.in + inTurns * TH * 0.98 / 2.1, all = (s.out ** 2 - s.in ** 2) / 2, ro = sqrt(max(ri * ri, s.out ** 2 - (all - (ri ** 2 - s.in ** 2)))); return [ri, ro]; }
  function apply(s) {
    // tipping: a hand lifts the side a little too high, pushes the strip under, lets go
    const lift = TIP.a * (1.35 * smooth(0, 0.3, s.strip) - 0.35 * smooth(0.8, 1, s.strip)), slide = smooth(0.3, 0.8, s.strip); tip.copy(PIVOT).multiply(M2.makeRotationZ(lift)).multiply(UNPIVOT); strip.position.set(lerp(S.x, D.feet.at, slide), 0, 0);
    turnAt(rod, [0, 0, 0], ZZ, -s.a); for (const it of [bob, axle, disc]) it.local.copy(rod.local); slider.local.copy(rod.local).multiply(M2.makeTranslation(0, s.x, 0));
    const wa = W.wheelAngle(s), ba = W.barrelAngle(s), ka = -(HALFWAY + s.turned) * 2 * PI; turnAt(wheel, W.WHEEL, X, wa); turnAt(barrel, W.BARREL, X, ba); turnAt(arbor, W.BARREL, X, ka); turnAt(key, W.BARREL, X, ka); turnAt(spring, [P.SPRINGX, W.BARREL[1], W.BARREL[2]], X, ka);
    const [ri, ro] = packs(s.wound), n1 = (ri - W.SPRING.in) / TH; coils.forEach((g, i) => { const j = COILS - 1 - i, inn = W.SPRING.in + TH * (i + 0.5), out = max(ro + TH * 0.5, W.SPRING.out - TH * (j + 0.5)), r = lerp(out, inn, smooth(-0.5, 0.5, n1 - i - 0.5)); g.scale.set(1, r, r); }); spiral[0].scale.set(1, ri, ri); spiral[1].scale.set(1, ro, ro);
    turnAt(click, [P.CLICK.x, ...P.CLICK.at], X, P.clickLift(ka)); turnAt(hook, P.HOOK.at, Y, -P.HOOK.open * s.hook);
    q1.setFromAxisAngle(edge, -160 * RAD * s.door); door.local.makeTranslation(edge0).multiply(M.makeRotationFromQuaternion(q1)).multiply(M2.makeTranslation(-edge0.x, -edge0.y, -edge0.z)); doorLine.local.copy(door.local);
    for (const it of body) { M.multiplyMatrices(tip, it.base).multiply(it.local); M.decompose(it.g.position, it.g.quaternion, v2); }
    placeLid(s.cover);
  }
  const run = (s) => { Object.assign(Q, s); apply(Q); }, play = (s) => { run(s); G = { ...Q }; };

  // ================================================================ motions: worked out once, step by step, then looked up
  /** Runs works.js along a script. cue(t) -> { hold, x, wind, ... }: hold = the rod is held at this angle (null = free). speed: how much faster the works run than the film. */
  function film(T, cue, { speed = 1, wound = HALFWAY } = {}) {
    const fps = 100, q = W.start({ wound }), out = [], sounds = []; let turned = 0, tellT = -9; for (let i = 0; i <= T * fps; i++) { const t = i / fps, c = cue(t); if (i) { const k = Math.ceil(speed * 1000 / fps); for (let j = 0; j < k; j++) { const x0 = c.x, b = W.step(q, speed / fps / k, { x: x0, hold: c.hold }); if (b && t - tellT > 0.02) { sounds.push({ t, kind: b.side > 0 ? 'clack' : 'click', gain: clamp(0.35 + b.hit / 400, 0.35, 0.8) }); tellT = t; } } if (c.wind > turned) { q.wound = min(W.SPRING.turns, q.wound + c.wind - turned); turned = c.wind; } } out.push({ a: q.a, x: c.x, beats: q.beats, s: q.s, wound: q.wound, turned, hook: c.hook ?? 0, door: c.door ?? 0 }); }
    return { sounds, at(t) { const u = clamp(t * fps, 0, out.length - 1), i = min(out.length - 2, floor(u)), f = u - i, a = out[i], b = out[i + 1], r = {}; for (const k in a) r[k] = k === 's' && b.beats !== a.beats ? (f < 0.5 ? a.s : b.s) : k === 'beats' ? (f < 0.5 ? a.beats : b.beats) : lerp(a[k], b[k], f); return r; } };
  }
  const at = (b) => W.PLACES[MARKS.indexOf(b)], ease = (a, b, t0, t1, t) => lerp(a, b, smooth(t0, t1, t));
  /** The hand that opens the hook, draws the rod aside and lets go at t1; catches it at t2 and hooks it up again. */
  const hand = (t, t0, t1, t2 = 1e9, from = 0) => (t < t0 ? 0 : t < t1 ? GRIP * smooth(t0 + 0.45, t1 - 0.15, t) : t < t2 ? null : from * (1 - smooth(t2, t2 + 0.5, t))), hooked = (t, t0, t2 = 1e9) => smooth(t0, t0 + 0.45, t) * (1 - smooth(t2 + 0.55, t2 + 1, t));
  /** A hand stops the rod as it comes through the middle: run the script without the catch, find the crossing nearest before each of the times, and run it again. */
  function caught(T, stops, cue, o) { const c = stops.map(() => 1e9); stops.forEach((t2, i) => { const f = film(T, (t) => cue(t, ...c), o); c[i] = t2; for (let t = t2; t > t2 - 3; t -= 0.01) if (f.at(t).a * f.at(t - 0.01).a <= 0) { c[i] = t; break; } }); return film(T, (t) => cue(t, ...c), o); }
  const show = caught(27, [23.6], (t, t2) => ({ x: t < 6 ? ease(BOTTOM, at(60), 0.2, 1.7, t) : t < 20 ? ease(at(60), at(120), 12.2, 13.6, t) : ease(at(120), BOTTOM, 25.2, 26.6, t), hold: hand(t, 1.9, 3.4, t2), hook: hooked(t, 1.9, t2) }));
  const SLOW = 1 / 14, slow = film(27, (t) => ({ x: at(120), hold: t < 3.4 ? GRIP * smooth(1.2, 3.2, t) : t < 24 ? null : 0, hook: 1, door: 1 }), { speed: SLOW });
  const slowly = (t) => { const s = slow.at(min(t, 23.4)), k = smooth(23.4, 25, t), d = smooth(0, 1.6, t) * (1 - smooth(25.2, 27, t)); return { ...s, a: s.a * (1 - k), x: ease(BOTTOM, at(120), 0, 1.1, t) + ease(0, BOTTOM - at(120), 23.6, 25, t), door: d, hook: smooth(0.6, 1.1, t) * (1 - smooth(25, 25.6, t)) }; };
  const dying = caught(31, [14.8, 28.6], (t, t1, t2) => ({ x: ease(BOTTOM, at(100), 0.2, 1.4, t) + ease(0, BOTTOM - at(100), 29.8, 30.9, t), hold: t > t1 && t < 20.8 ? GRIP * smooth(19.2, 20.6, t) : hand(t, 1.5, 2.9, t2), hook: hooked(t, 1.5, t2), wind: 1.5 * (smooth(15, 16, t) + smooth(16.6, 17.6, t)) }), { wound: 0.0165 });
  m.motion('Show', { zh: '示範：從 60 拍調到 120 拍', period: 27, loop: false, hint: '滑塊往下移，擺桿就變快', sounds: show.sounds }, (t) => play(show.at(t)));
  m.motion('Slow', { zh: '慢動作看擒縱', period: 27, loop: false, hint: '放慢 14 倍：齒滑過斜唇，推圓盤一把', sounds: slow.sounds.filter((s) => s.t < 23.4) }, (t) => play(slowly(t)));
  m.motion('Dying', { zh: '發條走完再上緊', period: 31, loop: false, hint: '越擺越小，推不動了就停；轉鑰匙再開始', sounds: [...dying.sounds, ...[15, 16.6].flatMap((t) => range(4, (i) => ({ t: t + 0.12 + i * 0.22, kind: 'ratchet', gain: 0.5 })))] }, (t) => { const s = dying.at(t); play({ ...s, wound: s.wound, turned: s.turned }); });

  // ================================================================ controls, and the metronome that runs by itself
  const live = { on: false, q: W.start({ wound: HALFWAY }), x: BOTTOM, run: 0, wind: 0, free: false, from: 0, tells: '', gaps: [], left: 0, right: 0, idle: 0, click: 0 }, tiltOf = (v) => TIP.a * v;   // tipped to the left the rod hangs towards +x of the case
  const slid = (v) => W.PLACES[nick(v)];
  m.control('Run', { zh: '擺桿', part: ['Rod', 'Hook', 'Bob'], kind: 'toggle', time: 1.3, names: ['放開', '扣住'], sound: 'click', when: (v) => !(v.Cover > 0.01), why: '先把前蓋拿下來' }, (v) => run({ a: G.a + (v < 1 ? GRIP * smooth(0.35, 0.95, v) : GRIP) * (G.hook ? 0 : 1), hook: max(G.hook, smooth(0, 0.35, v)) }));
  m.control('Height', { zh: '滑塊高度', part: 'Slider', kind: 'slide', hint: '越高越慢' }, (v) => run({ x: v > 0 ? slid(v) : G.x }));
  m.control('Wind', { zh: '上發條', part: ['Key', 'Escutcheon'], kind: 'step', time: 0.9, sound: 'ratchet', when: () => live.q.wound < W.SPRING.turns - 0.98, why: '發條上緊了，再轉會被止擋頂住' }, (v) => run({ turned: G.turned + v, wound: min(W.SPRING.turns, G.wound + v) }));
  m.control('Door', { zh: '左側板', part: ['Door', 'InlayDoor', 'Hinges'], kind: 'toggle', time: 1.6, names: ['打開看機芯', '關上'], sound: 'slide', sound2: 'thud' }, (v) => run({ door: max(G.door, v) }));
  m.control('Strip', { zh: '墊歪桌子', part: 'Strip', kind: 'toggle', time: 1.8, names: ['塞木條', '拿掉木條'], sound: 'slide', sound2: 'thud' }, (v) => run({ strip: max(G.strip, v) }));
  m.control('Cover', { zh: '前蓋', part: 'Cover', kind: 'toggle', time: 2.6, names: ['蓋上', '拿下'], sound: 'slide', sound2: 'thud', when: (v) => !(v.Run > 0.01), why: '擺桿還在擺，先扣住' }, (v) => run({ cover: max(G.cover, v) }));
  const word = (b) => (TERMS.find(([, a, c]) => b >= a && b < c) ?? TERMS.at(-1))[0];
  m.play({ zh: '放開擺桿它就開始走；移動滑塊、轉鑰匙、塞木條，拍子都會真的跟著變' }, (dt, { values: v }) => {
    const out = [], q = live.q; dt = min(dt, 0.1); live.on = true;
    const x = slid(v.Height), k = nick(v.Height); if (x !== live.x) { q.w *= inertia(live.x) / inertia(x); live.x = x; live.gaps = []; out.push({ kind: 'click', gain: 0.18 }); }   // sliding the weight keeps the spin
    if (v.Wind > live.wind) q.wound = min(W.SPRING.turns, q.wound + v.Wind - live.wind); live.wind = v.Wind;
    let hold = null; if (v.Run < 0.999) { if (live.free) { live.free = false; live.from = q.a; live.gaps = []; } hold = v.Run > live.run || !live.from ? GRIP * smooth(0.35, 0.95, v.Run) : live.from * smooth(0.45, 1, v.Run); if (v.Run === 0) live.from = 0; } else live.free = true; live.run = v.Run;
    const n = max(1, Math.ceil(dt * 1000)); for (let i = 0; i < n; i++) { const b = W.step(q, dt / n, { x, tilt: tiltOf(v.Strip), hold }); if (b) { out.push({ kind: b.side > 0 ? 'clack' : 'click', gain: clamp(0.3 + b.hit / 400, 0.3, 0.8) }); if (hold === null) { live.gaps.push(b); if (live.gaps.length > 9) live.gaps.shift(); } live.idle = 0; } } live.idle += dt;
    const g = live.gaps.slice(1), mean = (s) => { const l = g.filter((b) => b.side === s); return l.reduce((u, b) => u + b.gap, 0) / l.length; }, both = (mean(1) + mean(-1)) / 2, b = MARKS[k], left = `發條剩 ${q.wound.toFixed(1)} 圈`;
    let text, tone = 'ok'; if (v.Run < 0.5) { text = `${word(b)}　${b} 拍\n擺桿扣住了，${left}`; } else if (live.idle > 3.2 && live.free) { text = q.wound <= 0 ? '發條走完了\n轉鑰匙，再放開擺桿' : `停了\n${left}，再放開一次擺桿`; tone = 'bad'; } else if (g.length < 6 || !both) text = `${word(b)}　${b} 拍\n${left}`; else { const lame = abs(mean(1) - mean(-1)) / both > 0.06; text = `${word(b)}　${b} 拍，量到 ${(60 / both).toFixed(1)}\n${lame ? `左 ${mean(-1).toFixed(2)} 秒、右 ${mean(1).toFixed(2)} 秒，拍子瘸了` : `擺幅 ${round(q.amp / RAD)} 度，${left}`}`; tone = lame ? 'warn' : 'ok'; }
    if (text !== live.tells) { live.tells = text; out.push({ kind: 'tell', text, tone }); } return out;
  });
  const pose = m.pose.bind(m); m.pose = (name, t = 0, rn = 0) => { pose(name, t, rn); if (!live.on || name) return; const q = live.q; Object.assign(Q, { a: q.a, beats: q.beats, s: q.s, wound: q.wound }); apply(Q); };
  apply(Q); m.test = { apply, run, rest, live, body, lid, strip, packs, coils, show, slow, slowly, dying, TOP, BOTTOM, GRIP, tiltOf, items: { door, rod, bob, slider, axle, disc, wheel, barrel, arbor, key, spring, click, hook } }; void POINT; void cos; return m;
}
const E = () => W.E.z - 6.9;
