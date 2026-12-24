// 魔術方塊: 26 pieces that hook into each other round a sprung core (shapes.js → nets.js), a stand cut to the cube's corner, a stack timer.
// The puzzle is a real permutation (twist.js); play.js turns clicks, keys and motions into exact states and one pose per frame.
import * as K from '../../kit/index.js';
import sheet, { D, HUE, AXES, CENTRE, flare, rim as rimAt } from './sheet.js';
import { PIECES, FACES, NORMAL, inLayer } from './twist.js';
import * as F from './shapes.js';
import { carve, rule } from './nets.js';
import { createPlay, apartSounds, APART, SCRAMBLE, SOLVE } from './play.js';
const { mat, mesh, group, xf, merge, TAU, RAD, THREE } = K, V3 = THREE.Vector3, Q4 = THREE.Quaternion;

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), CU = D.cube, CO = D.core, S = D.stand, W = D.timer, H = CU.half;

  // ---------------------------------------------------------------- materials
  const grain = K.bump('rough', { size: 256, strength: 0.5, repeat: [1, 1] }, 5, 26, 3); // fine moulded texture: takes the glassiness off the plastic
  const colour = Object.fromEntries(FACES.map((f) => [f, mat.plastic(HUE[f], { emissive: HUE[f], emissiveIntensity: f === 'U' ? 0.03 : 0.17, roughness: 0.36, clearcoat: 0.22, clearcoatRoughness: 0.42, normalMap: grain, normalScale: new THREE.Vector2(0.12, 0.12) })]));
  const nylon = mat.plastic('#343c44', { roughness: 0.5, clearcoat: 0.1, clearcoatRoughness: 0.5 }), ivory = mat.plastic('#e6dfcf', { roughness: 0.42 }), steel = mat.steel({ roughness: 0.24 }), magnetic = mat.metal('#d3d7da', { roughness: 0.18 });
  const alu = mat.metal('#c9ced2', { roughness: 0.38 }), rubber = mat.rubber('#1f2326', { roughness: 0.72 }), shellMat = mat.plastic('#262c32', { roughness: 0.46, clearcoat: 0.15 });

  // ---------------------------------------------------------------- 1. how the cube stands
  const stand = new Q4().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V3(...AXES.X), new V3(...AXES.Y), new V3(...AXES.Z))), centre = new V3(...CENTRE);

  // ---------------------------------------------------------------- 2. rough masses
  const lump = K.box(2 * H, 2 * H, 2 * H); lump.applyQuaternion(stand); lump.translate(...CENTRE);
  m.block(lump, K.cyl(S.r, S.h), xf(K.cyl(S.neck + 1, 16, { r2: S.crown }), { p: [0, S.h, 0] }), xf(K.box(W.w, 14, W.d), { p: [W.x, 8, W.z], r: [6, 0, 0] }));

  // ---------------------------------------------------------------- 3. the pieces: one corner, one edge, one centre
  // grid lines are dense at the bevels and steps, sparse on the flats
  const k = detail, inside = [[9.2, 9.66, 1], [9.66, 11.4, 3]], rim = [[26.75, 28.2, 5]], foot = [[5, 5.8, 1], [5.8, 7.4, 2], [7.4, 9.2, 1]];
  const BODY = rule(k, ...foot, ...inside, [11.4, 12.9, 2], [12.9, 17.4, 4], [17.4, 18.1, 1], [18.1, 21.5, 2], [21.5, 22.2, 1], [22.2, 23, 1], [23, 24.2, 1], [24.2, 25.4, 1], [25.4, 27, 1]);
  const SIDE = rule(k, ...inside, [11.4, 23.4, 4], [23.4, 24.1, 1], [24.1, 25.9, 2], [25.9, 26.75, 1], ...rim), UP = rule(k, [23.4, 24.1, 1], [24.1, 25.9, 1], [25.9, 26.75, 1], ...rim);
  const mirror = (l) => [...l.slice().reverse().map((x) => -x), ...l], half = rule(k, [0.9, 3, 1], [3, 4.4, 2], [4.4, 5.5, 2], [5.5, 7.4, 2], [7.4, 9, 4], [9, 9.4, 1]), LONG = mirror(half), WIDE = mirror(rule(k, [2, 7.3, 1], [7.3, 9, 4], [9, 9.4, 1]));
  const uv = (g) => K.boxUV(g, 9), P = {
    cornerBody: carve(F.cornerBody, BODY), cornerShell: uv(carve(F.cornerShell, SIDE, UP, SIDE)),
    edgeBody: carve(F.edgeBody, LONG, BODY, BODY), edgeShell: uv(carve(F.edgeShell, WIDE, UP, SIDE)),
    seat: carve(F.centreBody, mirror(rule(k, [0.7, 2.4, 2], [2.4, 4, 2], [4, 5.4, 2], [5.4, 7.4, 2], [7.4, 9, 3], [9, 9.4, 1])), rule(k, [12.4, 13.4, 1], [13.4, 14, 1], [14, 15.4, 3], [15.4, 19.5, 3], [19.5, 22, 2], [22, 23.4, 1], [23.4, 24.1, 1], [24.1, 25.8, 1], [25.8, 26.8, 1])),
    cap: uv(carve(F.centreCap, WIDE, UP)),
  };
  const slug = () => K.lathe([[0, 0], [D.magnet.r, 0], [D.magnet.r, 1.15], [D.magnet.r - 0.2, 1.35], [0, 1.35]], { seg: n(18, 8) }), a0 = CU.cut + CU.gap, q0 = D.magnet.at; // little disc magnets, 0.12 below the flank
  P.cornerMagnets = merge(...[[0, 0, 90], [180, 0, 0], [-90, 0, 0]].map((r, i) => xf(slug(), { r, p: [0, 1, 2].map((j) => (j === i ? a0 + 1.47 : q0)) })));
  const e0 = CU.cut - CU.gap - 1.47; P.edgeMagnets = merge(xf(slug(), { r: [0, 0, -90], p: [e0, q0, q0] }), xf(slug(), { r: [0, 0, 90], p: [-e0, q0, q0] }));

  // ---------------------------------------------------------------- 4. twenty-six of them, each with its own colours
  const spins = []; for (const [i, j, l] of [[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [2, 1, 0], [1, 0, 2]]) for (const a of [1, -1]) for (const b of [1, -1]) for (const c of [1, -1]) { const e = [0, 0, 0, 0, 0, 0, 0, 0, 0]; e[i * 3] = a; e[j * 3 + 1] = b; e[l * 3 + 2] = c; const M = new THREE.Matrix4().set(e[0], e[1], e[2], 0, e[3], e[4], e[5], 0, e[6], e[7], e[8], 0, 0, 0, 0, 1); if (M.determinant() > 0) spins.push(new Q4().setFromRotationMatrix(M)); }
  const send = (from, to) => spins.find((q) => new V3(...from).applyQuaternion(q).distanceTo(new V3(...to)) < 1e-6), faceOf = (v) => FACES.find((f) => v.distanceTo(new V3(...NORMAL[f])) < 1e-3), put = (g, mt, q, name) => { const o = mesh(g, mt, name); o.quaternion.copy(q); return o; };
  const nice = { U: '白', D: '黃', L: '橙', R: '紅', F: '綠', B: '藍' }, third = new Q4().setFromAxisAngle(new V3(1, 1, 1).normalize(), TAU / 3), swap = new Q4().setFromAxisAngle(new V3(0, 1, 1).normalize(), Math.PI);
  const ONE = new Q4(), nodes = [], far = (h, k0) => new V3(...h).multiplyScalar(k0).applyQuaternion(stand).add(new V3(0, 42, 0)).toArray();
  PIECES.forEach(({ name, home }, i) => {
    const kind = i < 8 ? 'corner' : i < 20 ? 'edge' : 'centre', q = send(kind === 'corner' ? [1, 1, 1] : kind === 'edge' ? [0, 1, 1] : [0, 1, 0], home), cs = [...name].map((c) => nice[c]).join('');
    if (kind === 'centre') {
      const seat = m.part(`Seat${name}`, { zh: `${cs}面中心座`, step: 'part', tech: '距離場', at: CENTRE, explode: far(home, 19), note: '六邊都壓在邊塊的勾腳上；圓柄裡放彈簧，底板讓螺絲穿過' }, put(P.seat, nylon, q));
      const cap = m.part(`Cap${name}`, { zh: `${cs}面中心蓋`, step: 'form', tech: '距離場', at: CENTRE, explode: far(home, 60), note: '點這一面的任何地方都會轉這一層' }, put(P.cap, colour[name], q));
      nodes.push({ i, home: new V3(...home), kind, parts: [[seat, 'seat', 19], [cap, 'cap', 60]] }); return;
    }
    const shells = kind === 'corner' ? [ONE, third, third.clone().multiply(third)] : [ONE, swap], g = kind === 'corner' ? P.cornerShell : P.edgeShell;
    const made = shells.map((s) => { const r = q.clone().multiply(s); return put(g, colour[faceOf(new V3(0, 1, 0).applyQuaternion(r))], r); });
    const node = m.part(`${kind === 'corner' ? 'Corner' : 'Edge'}${name}`, { zh: `${kind === 'corner' ? '角塊' : '邊塊'} ${cs}`, step: 'form', tech: '距離場', at: CENTRE, explode: far(home, 22), note: kind === 'corner' ? '石墨色本體空心，三片彩殼在稜線中央相接；勾腳伸到三個邊塊底下' : '勾腳伸到兩個中心座底下；兩端有對位磁鐵' }, ...made, put(kind === 'corner' ? P.cornerBody : P.edgeBody, nylon, q), put(kind === 'corner' ? P.cornerMagnets : P.edgeMagnets, magnetic, q));
    nodes.push({ i, home: new V3(...home), kind, parts: [[node, kind, 22]] });
  });

  // ---------------------------------------------------------------- 5. core, screws, springs
  const arm = K.lathe([[CO.screw - 0.05, 4.4], [5.4, 4.4], [4.9, 5.6], [3.9, 7.2], [CO.arm, 8.6], [CO.arm, CO.tip - 0.5], [CO.arm - 0.5, CO.tip], [CO.screw + 0.25, CO.tip], [CO.screw - 0.05, CO.tip - 0.3], [CO.screw - 0.05, 4.4]], { seg: n(28, 12) }), six = FACES.map((f) => send([0, 1, 0], NORMAL[f]));
  const coreNode = m.part('Core', { zh: '核心', step: 'part', tech: '車削', at: CENTRE, explode: [0, 42, 0], note: '一顆球、六支臂，臂端是螺孔；六個中心都鎖在它上面，自己從不轉動' }, mesh(merge(K.ball(CO.ball, n(32, 12)), ...six.map((q) => arm.clone().applyQuaternion(q))), ivory));
  const hex = K.circlePts(1.25, 6), head = merge(xf(K.extrude(K.circlePts(CO.head, n(32, 12)), 2.2, { bevel: 0.4, holes: [hex.slice().reverse()] }), { r: [-90, 0, 0], p: [0, CO.headY + 1.1, 0] }), xf(K.cyl(1.4, 0.3, { seg: 12 }), { p: [0, CO.headY + 0.35, 0] }));
  const thread = K.sweep(K.range(n(90, 30), (i) => { const t = i / (n(90, 30) - 1), a = t * TAU * 8; return [1.02 * Math.cos(a), 4.9 + t * 7.2, 1.02 * Math.sin(a)]; }), { r: 0.2, ring: 4, raw: true }), screw = merge(head, xf(K.cyl(1.05, CO.headY - 4.6, { seg: n(18, 8), bevel: 0.25 }), { p: [0, 4.7, 0] }), thread);
  const spring = K.sweep(K.range(n(110, 44), (i) => { const t = i / (n(110, 44) - 1), a = t * TAU * CO.turns, flat = t < 0.12 ? t * 0.3 : t > 0.88 ? 1 - (1 - t) * 0.3 : 0.036 + (t - 0.12) / 0.76 * 0.928; return [CO.spring * Math.cos(a), CO.floor + CO.wire + 0.05 + flat * (CO.headY - CO.floor - 2 * CO.wire - 0.1), CO.spring * Math.sin(a)]; }), { r: CO.wire, ring: n(7, 5), raw: true });
  const tension = FACES.map((f, i) => { const g = m.part(`Screw${f}`, { zh: `${nice[f]}面螺絲與彈簧`, step: 'part', tech: '車削＋掃掠', whole: true, at: CENTRE, explode: far(NORMAL[f], 43), note: '螺絲鎖進核心，彈簧把中心座往裡壓：轉緊手感變重，轉鬆容許更多切角' }); const inner = group(mesh(screw, steel), mesh(spring, magnetic)); inner.quaternion.copy(six[i]); g.add(inner); return { g, inner, axis: new V3(...NORMAL[f]), q: six[i], f }; });

  // ---------------------------------------------------------------- 6. stand
  m.part('Base', { zh: '底座', step: 'form', tech: '車削', explode: [0, 0, 0] }, mesh(K.lathe([[0, 0.5], [S.r - 3.4, 0.5], [S.r - 3, 0], [S.r - 1.2, 0], [S.r - 0.2, 0.9], [S.r - 0.2, 1.7], [S.r - 0.8, 2], [S.r - 0.8, 2.3], [S.r, 2.6], [S.r, S.h - 1.3], [S.r - 1.3, S.h], [18.2, S.h], [17.9, S.h - 0.45], [17.4, S.h - 0.45], [17.1, S.h], [14.4, S.h], [14.1, S.h - 0.3], [14.1, S.h - 1.2], [0, S.h - 1.2]], { seg: n(96, 32), crease: 20 }), alu));
  // one closed skin, profile by profile round the axis: outside wall, rounded lip at the height of the rim there, bowl. The rim is a function, so it has no teeth.
  const ring = n(168, 60), bowl = (y) => Math.SQRT2 * (y - D.pose.tip) + S.seat * Math.sqrt(3) + 0.9, cup = K.range(ring, (j) => {
    const az = j / ring * 360, top = rimAt(az), c = Math.cos(az * RAD), s = Math.sin(az * RAD), lip = 0.95, w = n(16, 6), R = flare(top - lip) - lip, deep = 10.6, r1 = Math.min(R - 0.9, bowl(top) - 0.3);
    const pts = [[flare(6), S.h - 1.1], ...K.range(w, (i) => { const y = K.lerp(S.h, top - lip, i / (w - 1)); return [flare(y), y]; }), ...K.range(6, (i) => { const a = (i + 1) / 6 * Math.PI / 2; return [R + lip * Math.cos(a), top - lip + lip * Math.sin(a)]; }), ...K.range(5, (i) => { const t = (i + 1) / 5; return [K.lerp(R, r1, t), top - 0.5 * t * t]; }), ...K.range(w, (i) => { const t = (i + 1) / w; return [K.lerp(r1, 1.2, t), K.lerp(top - 0.5, deep, 1 - (1 - t) ** 1.12)]; }), [0, deep - 0.1]];
    return pts.map(([r, y]) => [r * s, y, r * c]); });
  const skin = K.orient(K.grid(cup, { closeU: true }));
  m.part('Claws', { zh: '三爪托座', step: 'part', tech: '放樣', explode: [0, 9, 0], note: '車出來的杯，杯口的高度是角度的函式：三個高點托住三條稜，三個低點露出方塊的角' }, mesh(skin, alu));
  // silicone strips along the three lower edges; built on the cube's edge along +X from its lowest corner, then sent round the diagonal
  const strip = xf(K.extrude([[-1.25, -1.25], [2.6, -1.25], [2.6, -0.05], [-0.05, -0.05], [-0.05, 2.6], [-1.25, 2.6]], 6.4, { bevel: 0.25 }), { r: [0, 90, 0] }); xf(strip, { s: [1, 1, -1], p: [-H + 11.2, -H, -H] });
  m.part('Lining', { zh: '矽膠條', step: 'detail', tech: '擠出', at: CENTRE, explode: [0, 17, 0], note: '三條 V 形軟條墊在爪與稜之間，不刮塑膠' }, ...[0, 1, 2].map((i) => put(strip, rubber, stand.clone().multiply(new Q4().setFromAxisAngle(new V3(1, 1, 1).normalize(), i * TAU / 3)))));

  // ---------------------------------------------------------------- 7. stack timer: tray, board, face plate, pads, display
  const topY = (z) => K.lerp(W.back + W.lift - 0.4, W.h, (z + W.d / 2) / W.d), tilt = Math.atan((topY(-W.d / 2) - topY(W.d / 2)) / W.d) / RAD, mid = topY(0), local = (y = 0) => ({ at: [W.x, mid, W.z], r: [tilt, 0, 0], y });
  const outline = K.rrect(W.w, W.d, 9, n(8, 3)), tray = K.warp(K.mould(outline, [[-2.4, 0], [-1, 0], [0, 1.2], [0, 14.2], [-0.5, 15.5], [-1.5, 16], [-1.95, 16], [-2.05, 15.8], [-2.05, 2.6]], { crease: 30 }), ([x, y, z]) => [x + W.x, W.lift + y / 16 * (topY(z) - W.lift), z + W.z], 34);
  const flatOn = (g, y) => xf(g, { r: [-90, 0, 0], p: [0, y, 0] }), onTop = (name, o, ...g) => { const p = m.part(name, { at: [W.x, mid, W.z], ...o }, ...g); p.rotation.x = tilt * RAD; return p; }, foot4 = K.cyl(4, W.lift + 0.5, { seg: n(24, 10), bevel: 0.3 });
  m.part('TimerBody', { zh: '計時器外殼', step: 'form', tech: '線腳', explode: [16, 0, 26] }, mesh(tray, shellMat), K.instances(foot4, rubber, [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => K.mat4({ p: [W.x + x * 32, 0, W.z + z * 10] }))));
  onTop('TimerBoard', { zh: '電路板與電池', step: 'part', tech: '擠出＋車削', explode: [16, 14, 26] }, mesh(flatOn(K.extrude(K.rrect(74, 24, 4), 1.2, { bevel: 0.15 }), -5.6), mat.plastic('#1d5a43', { roughness: 0.45 })), mesh(xf(K.cyl(7, 2.6, { seg: n(32, 12), bevel: 0.4 }), { p: [0, -4.9, 0] }), steel), K.instances(K.box(2.6, 1, 2, 0.15, 1), mat.plastic('#17191b'), K.range(10, (i) => K.mat4({ p: [(i % 5) * 4.6 - 30 + (i > 4 ? 42 : 0), -4.5, i % 2 ? 5 : -5] }))));
  const holes = [...[-1, 1].map((s) => K.circlePts(W.pad + 0.3, n(48, 20), s * W.padX, 0)), K.rrect(W.lcd[0] + 3.6, W.lcd[1] + 3.6, 1.8).map(([x, y]) => [x, y + 2]), K.circlePts(2.2, n(20, 10), 0, -11.6), ...[-9, 9].map((x) => K.circlePts(1, 12, x, -11.6))].map((h) => h.slice().reverse());
  onTop('TimerPlate', { zh: '面板', step: 'part', tech: '擠出', explode: [16, 28, 26] }, mesh(flatOn(K.extrude(K.rrect(W.w - 4.3, W.d - 4.3, 7, n(8, 3)), 1.5, { bevel: 0.3, holes }), 0.05), alu));
  const ridge = K.lathe([[0, -3.4], [W.pad - 0.4, -3.4], [W.pad, -3], [W.pad, 0.5], [W.pad - 0.9, 1.35], ...K.range(5, (i) => 10 - i * 2).flatMap((r) => [[r + 0.35, 1.35], [r, 0.95], [r - 0.35, 1.35]]), [0.6, 1.35], [0, 1.35]], { seg: n(56, 20), crease: 25 });
  const pads = [-1, 1].map((s) => { const p = onTop(s < 0 ? 'PadLeft' : 'PadRight', { zh: s < 0 ? '左觸控墊' : '右觸控墊', step: 'part', tech: '車削', explode: [16 + s * 4, 40, 26], note: '按住到綠燈亮，放開就開始計時；再拍一下停' }); const g = mesh(ridge, rubber); g.position.x = s * W.padX; p.add(g); return g; });
  const [lw, lh] = W.lcd, screen = K.canvas(432, 184, () => {}), tex = K.texture(screen, { color: true, wrap: false }), lcd = mat.paint('#ffffff', { map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.16, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2 }), glass = new THREE.PlaneGeometry(lw, lh); xf(glass, { r: [-90, 0, 0], p: [0, 0.12, -2] });
  onTop('Display', { zh: '液晶與框', step: 'detail', tech: '擠出＋貼圖', explode: [16, 52, 26], note: '七段數字每次改變才重畫；畫面只在頁面裡動，匯出的檔案停在一個時間' }, mesh(flatOn(xf(K.extrude(K.rrect(lw + 3.2, lh + 3.2, 1.7), 2.4, { bevel: 0.3, holes: [K.rrect(lw, lh, 0.7).slice().reverse()] }), { p: [0, 2, 0] }), 0.25), shellMat), mesh(xf(K.box(lw + 1, 0.8, lh + 1), { p: [0, -0.35, -2] }), shellMat), mesh(glass, lcd));
  const red = mat.glow('#ff3b30', { color: '#5a1714', emissiveIntensity: 0.06 }), green = mat.glow('#36e07a', { color: '#13452a', emissiveIntensity: 0.06 }), dome = K.lathe([[0, -1], [0.85, -1], [0.85, 0.7], [0.6, 1.05], [0, 1.2]], { seg: 14 });
  onTop('Lamps', { zh: '紅綠燈', step: 'detail', tech: '車削', explode: [16, 40, 26] }, mesh(xf(dome.clone(), { p: [-9, 0, 11.6] }), red), mesh(xf(dome.clone(), { p: [9, 0, 11.6] }), green));
  const resetKey = mesh(K.lathe([[0, -1.6], [2, -1.6], [2, 1], [1.6, 1.4], [0, 1.55]], { seg: n(24, 10) }), colour.L); resetKey.position.z = 11.6; onTop('ResetKey', { zh: '歸零鈕', step: 'detail', tech: '車削', explode: [16, 46, 26] }, resetKey);

  // ---------------------------------------------------------------- 8. posing: one function for every way of moving
  const layer = new Q4(), body = new Q4(), rot = new Q4(), yawQ = new Q4(), pos = new V3(), out = new V3(), up = new V3(0, 1, 0), axis = new V3(), memo = new Map(), partAt = new Map(m.parts.map((p) => [p.inner, p]));
  const asQuat = (r) => { const key = r.join(); let q = memo.get(key); if (!q) memo.set(key, q = new Q4().setFromRotationMatrix(new THREE.Matrix4().set(r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0, 0, 0, 0, 1))); return q; };
  let whole = true; // false while pieces are pulled out: then a click means the piece, not the face
  function show({ state, turning, lift, yaw, apart = null }, held = false) {
    whole = !apart; body.copy(yawQ.setFromAxisAngle(up, yaw * RAD)).multiply(stand); pos.copy(centre); pos.y += apart ? apart.lift : lift;
    if (turning) layer.setFromAxisAngle(axis.set(...NORMAL[turning.f]), -turning.a * RAD);
    const rank = { corner: 0, edge: 0, centre: 0 };
    for (const nd of nodes) {
      rot.copy(asQuat(state[nd.i])); if (turning && inLayer(state, nd.i, turning.f)) rot.premultiply(layer); rot.premultiply(body); const order = rank[nd.kind]++; out.copy(nd.home).normalize().applyQuaternion(rot);
      const low = nd.kind === 'corner' && out.y < -0.95 ? 14 / 30 : 1; // the lowest corner stays above the claws
      for (const [node, key, spread] of nd.parts) { node.quaternion.copy(rot); node.position.copy(pos).addScaledVector(out, apart ? apart[key](order) * low : 0); partAt.get(node).explode.copy(out).multiplyScalar(spread * nd.home.length()).add(LIFTED); }
    }
    coreNode.quaternion.copy(body); coreNode.position.copy(pos);
    tension.forEach(({ g, inner, axis: a, q }, i) => { g.quaternion.copy(body); g.position.copy(pos).addScaledVector(out.copy(a).applyQuaternion(body), apart ? apart.screw(i) : 0); inner.quaternion.copy(q).multiply(rot.setFromAxisAngle(up, (apart ? apart.turns(i) : 0) * TAU)); });
    for (const p of pads) p.position.y = -0.7 * Math.max(held ? 1 : 0, m.values.Timer ?? 0); resetKey.position.y = -0.7 * (m.values.Reset ?? 0);
  }
  const LIFTED = new V3(0, 42, 0), SEG = { 0: 63, 1: 6, 2: 91, 3: 79, 4: 102, 5: 109, 6: 125, 7: 7, 8: 127, 9: 111 }; let shown = '';
  function clock(sec, lamp = '') {
    red.emissiveIntensity = lamp === 'wait' ? 2.4 : 0.06; green.emissiveIntensity = lamp === 'go' ? 2.2 : 0.06; const hund = Math.round(sec * 100), text = sec < 60 ? `${String(Math.floor(hund / 100)).padStart(2, '0')}.${String(hund % 100).padStart(2, '0')}` : `${Math.floor(sec / 60) % 10}:${String(Math.floor(sec % 60)).padStart(2, '0')}.${Math.floor(sec * 10) % 10}`; if (text === shown) return; shown = text;
    const g = screen.getContext('2d'); g.fillStyle = '#b4bfa6'; g.fillRect(0, 0, 432, 184); const h = 118, w = 60, t = 15; let x = 38;
    const bar = (a, b, c, d, on) => { g.fillStyle = on ? '#161d19' : 'rgba(40,52,42,.07)'; const v = a === c, s = 2; g.beginPath(); for (const [p, q] of v ? [[a, b + s], [a + t / 2, b + s + t / 2], [a + t / 2, d - s - t / 2], [a, d - s], [a - t / 2, d - s - t / 2], [a - t / 2, b + s + t / 2]] : [[a + s, b], [a + s + t / 2, b - t / 2], [c - s - t / 2, b - t / 2], [c - s, b], [c - s - t / 2, b + t / 2], [a + s + t / 2, b + t / 2]]) g.lineTo(p, q); g.fill(); };
    g.save(); g.transform(1, 0, -0.08, 1, 14, 0); for (const c of text) { if (c === '.' || c === ':') { g.fillStyle = '#161d19'; g.fillRect(x - 10, 143, 15, 15); if (c === ':') g.fillRect(x - 10, 62, 15, 15); x += 24; continue; } const y = 34, s = SEG[c]; [[x, y, x + w, y], [x + w, y, x + w, y + h / 2], [x + w, y + h / 2, x + w, y + h], [x, y + h, x + w, y + h], [x, y + h / 2, x, y + h], [x, y, x, y + h / 2], [x, y + h / 2, x + w, y + h / 2]].forEach((q, i) => bar(...q, s >> i & 1)); x += w + 27; } g.restore(); tex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- 9. a click anywhere on a face means that face: the hit is handed to its centre cap
  const local0 = new V3(), caps = Object.fromEntries(m.parts.filter((p) => p.name.startsWith('Cap')).map((p) => [p.name[3], p.inner.children[0]]));
  for (const nd of nodes) for (const [node, key] of nd.parts) if (key !== 'seat') node.traverse((o) => { if (o.isMesh) o.raycast = function (ray, hits) { const from = hits.length; THREE.Mesh.prototype.raycast.call(this, ray, hits); if (!whole) return; for (const h of hits.slice(from)) { coreNode.worldToLocal(local0.copy(h.point)); const a = local0.toArray(), i = a.reduce((b, x, j) => (Math.abs(x) > Math.abs(a[b]) ? j : b), 0); h.object = caps[FACES.find((f) => NORMAL[f][i] === Math.sign(a[i]))]; } }; });

  // ---------------------------------------------------------------- 10. controls and motions
  const play = createPlay({ show, clock, rand: K.rng(56), runs: 5 });
  // the queue needs the last word after the kit has posed the motion and the controls; pictures (model.set) go back to the tables
  const pose = m.pose.bind(m), set = m.set.bind(m), reset = m.reset.bind(m);
  m.reset = () => { play.S.base = null; reset(); if (!play.S.live) for (const nd of nodes) for (const [node, , spread] of nd.parts) partAt.get(node).explode.copy(nd.home).applyQuaternion(stand).multiplyScalar(spread).add(LIFTED); };
  m.pose = (...a) => { pose(...a); if (play.S.live) play.draw(); }; m.set = (v) => { play.S.live = false; return set(v); };
  for (const [f, zh] of Object.entries({ U: '白面 U', F: '綠面 F', R: '紅面 R', L: '橙面 L', D: '黃面 D', B: '藍面 B' })) m.control(f, { zh, part: `Cap${f}`, kind: 'step', time: 0.2 }, (v, values) => play.values(values));
  m.control('Timer', { zh: '計時器觸控墊（按住再放開）', part: ['PadLeft', 'PadRight'], kind: 'press' }, (v, values) => { if (!play.S.live) { for (const p of pads) p.position.y = -0.7 * v; red.emissiveIntensity = v > 0.5 ? 2.4 : 0.06; } });
  m.control('Reset', { zh: '計時器歸零', part: 'ResetKey', kind: 'press', sound: 'click' }, (v) => { if (!play.S.live) { resetKey.position.y = -0.7 * v; if (v > 0.5) clock(0); } });
  m.motion('Scramble', { zh: '打亂', period: SCRAMBLE, loop: false, runs: 5, hint: '20 步，從現在的樣子接著打亂' }, (t, r) => play.motion('Scramble', t, r));
  m.motion('Solve', { zh: '一鍵還原', period: SOLVE, loop: false, runs: 5, hint: '現算解法，不是倒帶' }, (t, r) => play.motion('Solve', t, r));
  m.motion('Apart', { zh: '拆開再裝回', period: APART, loop: false, sounds: apartSounds, hint: '蓋子、螺絲、中心座、邊塊、角塊' }, (t) => play.motion('Apart', t));
  m.play({ zh: '鍵盤 U D L R F B 轉面，加 Shift 反轉；空白鍵是計時器', keys: ['KeyU', 'KeyD', 'KeyL', 'KeyR', 'KeyF', 'KeyB', 'ShiftLeft', 'ShiftRight', 'Space', 'Escape'] }, play.tick);
  play.rest(); return m;
}
