// 差壓傳送器: castings (distance fields with real passages), turned valve parts, sensor module with an oil-filled capacitance cell, all bolted on a pipe stand.
import * as K from '../../kit/index.js';
import sheet, { D, leg, LETTER } from './sheet.js';
import { cut, cylX, cylY, cylZ, cone, casting, drilled, lugged, ribs, tubeWall, membrane, wavy, digits } from './parts.js';
const { eng, mat, mesh, group, at, xf, merge, lathe, sweep, range, smooth, clamp, lerp, sdf, TAU, RAD } = K;

const RANGE = 25; // kPa at 20 mA

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), cell = (c) => c / Math.sqrt(clamp(detail, 0.35, 1.5));
  const M = D.man, F = D.fl, S = D.mod, H = D.head, V = D.valve, P = D.pipe, Y = M.axis, zf = P.z + P.od / 2;

  // ---------------------------------------------------------------- materials
  const cast = (k, s = [2, 2]) => ({ normalMap: K.bump('rough', { size: 256, strength: 0.5, repeat: s }, 21, 18, 3), normalScale: new K.THREE.Vector2(k, k) });
  const paint = mat.lacquer('#24598f', { roughness: 0.5, clearcoat: 0.65, clearcoatRoughness: 0.28, ...cast(0.32) });
  const steel = mat.metal('#d9dde0', { roughness: 0.25 }), steel2 = mat.metal('#c0c7cc', { roughness: 0.3 }), body = mat.metal('#ccd2d6', { roughness: 0.36, ...cast(0.1, [1, 6]) }), castSS = mat.metal('#d2d2cb', { roughness: 0.5, ...cast(0.5, [3, 3]) });
  const bolt = mat.metal('#4d545a', { roughness: 0.44 }), galv = mat.metal('#b9c1c4', { roughness: 0.58, ...cast(0.3) }), black = mat.plastic('#1d2023', { roughness: 0.55 }), rubber = mat.rubber('#1b1d1f'), ptfe = mat.plastic('#ebe7db', { roughness: 0.6 });
  const pcb = mat.plastic('#1f6a45', { roughness: 0.5 }), chip = mat.plastic('#191b1d', { roughness: 0.45 }), brass = mat.brass(), glassy = mat.plastic('#7fa79a', { roughness: 0.2 }), oil = mat.plastic('#e2a32b', { roughness: 0.25 }), foil = mat.metal('#d3c7a6', { roughness: 0.3 });
  const red = mat.plastic('#c8502f'), blue = mat.plastic('#2c7fb8'), green = mat.plastic('#3f9a57'), fluidH = mat.plastic('#e08a72', { roughness: 0.6 }), fluidL = mat.plastic('#84b7dc', { roughness: 0.6 });

  // ---------------------------------------------------------------- 1. rough masses
  m.block(xf(K.cyl(44, 108), { r: [90, 0, 0], p: [0, H.y, H.rear] }), xf(K.box(104, 33, 33), { p: [0, H.y - 5, -17] }), xf(K.cyl(S.r, 65), { p: [0, S.y0, 0] }), xf(K.box(85, 93, 65), { p: [0, (M.y0 + S.y0 + 13) / 2, 0] }), xf(K.cyl(9, 220), { r: [0, 0, 90], p: [110, Y, 0] }), xf(K.cyl(9, 100), { r: [90, 0, 0], p: [0, Y, 0] }), xf(K.cyl(P.od / 2, P.y1), { p: [0, 0, P.z] }), xf(K.box(150, 10, 150), { p: [0, 5, P.z] }));

  // ---------------------------------------------------------------- 2. manifold: one block, bored on the three axes
  const pair = (f) => sdf.union(f(-1), f(1)), corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [a * D.bolt[0], b * D.bolt[1]]);
  const boltHoles = (a, b) => sdf.union(...corners.map((c) => cylY(5.9, a, b, c)));
  const seatX = 22.5, seatZ = 17.5; // where the block valves (x) and the equaliser (z) close
  const X = (s, r, a, b, c, k = 0.1) => cylX(r, s > 0 ? a : -b, s > 0 ? b : -a, c, k);
  // one side of the manifold, inlet to outlet. Used twice: cut out of the block, and 0.14 mm smaller as the fluid that fills it
  const lower = (s) => sdf.blend(1.6, cylY(9.4, M.y0 + 14, M.y0 + 18, [s * D.ports, 0], 1), sdf.capsule([s * 21, M.y0 + 16, 0], [s * 11, Y - 0.5, 0], 3), sdf.capsule([s * 11, Y, 0], [s * 24, Y, 0], 3), X(s, 8.1, seatX, 34, [Y, 0]), cylY(3.3, Y, M.y1 + 2, [s * D.ports, 0]),
    ...(s < 0 ? [sdf.capsule([-30, Y, 5], [-4, Y, 21], 2.6), cylZ(8.1, seatZ, 24, [0, Y])] : [sdf.capsule([30, Y, 5], [1, Y, 14.5], 2.6), cylZ(3, 12, 20, [0, Y])]));
  const upper = (s) => sdf.blend(1.6, cylY(13, F.y1 - 1.8, F.y1 + 2, [s * D.iso, 0], 0.6), sdf.capsule([s * D.iso, F.y1 - 1, 0], [s * D.ports, F.y0 - 2, 0], 3.2), sdf.capsule([s * 23, F.vent, 0], [s * 40, F.vent, 0], 2.5));
  const manifold = sdf.cut(sdf.box([0, (M.y0 + M.y1) / 2, 0], [M.w / 2, 26, M.d / 2], 3), sdf.union(lower(-1), lower(1), pair((s) => cylY(9.8, M.y0 - 2, M.y0 + 17, [s * D.ports, 0])), pair((s) => X(s, 8.1, 33, 50, [Y, 0])), pair((s) => cylY(12.4, M.y1 - 2.2, M.y1 + 2, [s * D.ports, 0])), // ports, bonnet threads, gasket recesses
    cylZ(8.1, 23, 40, [0, Y]), boltHoles(M.y0 - 2, M.y1 + 2), pair((s) => cylZ(4.6, -40, -20, [s * 14, Y - 6]))));
  const manBody = mesh(casting(manifold, [[-45, 45], [M.y0 - 3, M.y1 + 3], [-35, 35]], cell(1.9)), body);
  m.part('Manifold', { zh: '三閥組本體', step: 'form', tech: '距離場：實心塊減掉鑽孔', explode: [0, -10, 0], note: '每一側：製程接口→斜鑽孔→閥座→閥腔→出口；兩側閥腔之間由平衡閥隔開' }, cut(manBody, '#9fb0bb'));
  const gasket = lathe([[7, 0], [12.1, 0], [12.1, 2.15], [7, 2.15], [7, 0]], { seg: 40 });
  m.part('Gaskets', { zh: 'PTFE 墊片', step: 'detail', tech: '車削＋陣列', explode: [0, 9, 0] }, K.instances(gasket, ptfe, [-1, 1].map((s) => K.mat4({ p: [s * D.ports, M.y1 - 2.05, 0] }))), K.instances(lathe([[13.5, 0], [15.9, 0], [15.9, 1.1], [13.5, 1.1], [13.5, 0]], { seg: 40 }), ptfe, [-1, 1].map((s) => K.mat4({ p: [s * D.iso, F.y1 - 0.95, 0] }))));

  // ---------------------------------------------------------------- 3. coplanar flange: slanted passages from 54 mm centres to 33 mm centres
  const flangeF = sdf.cut(sdf.blend(3, sdf.box([0, (F.y0 + F.y1) / 2, 0], [F.w / 2 - 2, (F.y1 - F.y0) / 2, F.d / 2 - 0.5], 5), pair((s) => X(s, 11.5, 25, F.w / 2, [F.vent, 0], 1.2))), sdf.union(
    pair((k) => sdf.box([0, (F.y0 + F.y1) / 2, k * F.d / 2], [13.5, 8.6, 3.2], 3)), // shallow pockets, front and back
    upper(-1), upper(1), pair((s) => cylY(16.1, F.y1 - 1, F.y1 + 2, [s * D.iso, 0])), pair((s) => X(s, 6.4, 33, 50, [F.vent, 0])), boltHoles(F.y0 - 2, F.y1 + 2)));
  m.part('CoplanarFlange', { zh: '共平面法蘭', step: 'form', tech: '距離場：鑄件外形＋斜流道', explode: [0, 28, 0], note: '兩個隔離膜片朝下、在同一平面，所以叫共平面' }, cut(mesh(casting(flangeF, [[-45, 45], [F.y0 - 3, F.y1 + 3], [-35, 35]], cell(1.9)), castSS), '#c3b79f'));
  const letters = ['H', 'L'].map((c, i) => mesh(xf(K.extrude(LETTER[c], 1.6, { bevel: 0.3 }), { p: [(i ? 1 : -1) * D.ports, F.vent - 0.5, F.d / 2 - 0.2] }), i ? blue : red));
  m.part('SideMarks', { zh: 'H／L 標記', step: 'detail', tech: '擠出', explode: [0, 28, 0] }, letters);
  const studL = S.y0 + S.plate + 4.5 - M.y0, shank = merge(xf(eng.hexNut(15.9, 7, 0, { chamfer: 'bottom' }), { p: [0, -7.1, 0] }), lathe([[0, 0], [5.4, 0], [5.4, studL - 24]], { seg: 20 }), xf(eng.thread({ d: 11, L: 24, pitch: 1.7, seg: 16 }), { p: [0, studL - 24, 0] }));
  m.part('FlangeBolts', { zh: '法蘭螺栓 7/16-20 UNF ×4', tech: '車削＋螺紋＋陣列', explode: [0, -62, 0], note: '從三閥組底面穿過共平面法蘭，鎖進感測模組底板，並要露出板面' }, cut(K.instances(shank, bolt, corners.map(([x, z], i) => K.mat4({ p: [x, M.y0, z], r: [0, i * 17, 0] }))), '#59636b'));

  // ---------------------------------------------------------------- 4. valves (one design, three places). Local +y points out of the body
  const bonnetGeo = merge(lathe([[4.4, -10], [6.6, -10], ...ribs(7.95, -9.5, 0, 1.6, 0.6), [7.9, 0]], { seg: 28 }), eng.hexNut(V.hex, 9, 8.8, { chamfer: 'top' }), lathe([[9.5, 9], [9.5, 23], [8.8, 24], [7.2, 24], [7.2, 11], [4.4, 11], [4.4, -10]], { seg: 36 }));
  const nutGeo = merge(eng.hexNut(19.8, 10.8, 8.8), lathe([[4.4, 0], [4.4, -5], [6.9, -5], [6.9, 0]], { seg: 28 })), packing = merge(...range(4, (i) => lathe([[4.25, i * 1.9], [7.05, i * 1.9], [7.05, i * 1.9 + 1.75], [4.25, i * 1.9 + 1.75], [4.25, i * 1.9]], { seg: 28 })));
  const barGeo = lathe([[0, -V.bar / 2], [2.2, -V.bar / 2 + 0.3], [V.barR, -V.bar / 2 + 1.6], [V.barR, V.bar / 2 - 1.6], [2.2, V.bar / 2 - 0.3], [0, V.bar / 2]], { seg: 18, crease: 50 });
  function valve(name, zh, depth, cap, dir, face, tilt, explode) { // depth: from the body face to the seat
    const stem = lathe([[0, -depth - 1.6], [1.5, -depth - 1.6], [4.2, -depth + 1.1], [4.2, -depth + 4], [3.2, -depth + 5], ...ribs(4.05, -depth + 6, 9, 1.4, 0.5), [4, 10], [4, 57], [6, 57], [6.5, 58], [6.5, V.end - 1.2], [5.3, V.end], [2.2, V.end], [1.7, V.end - 0.9], [0, V.end - 0.9]], { seg: 28 });
    const sleeve = lathe([[4.1, 36.5], [8, 36.5], [8.5, 37], [8.5, 50], [7.6, 51], [4.1, 51], [4.1, 36.5]], { seg: 32 }), r = dir[2] ? [90, 0, 0] : [0, 0, dir[0] > 0 ? -90 : 90], p = dir.map((k, i) => k * face + (i === 1 ? Y : 0));
    m.part(`${name}Bonnet`, { zh: `${zh}閥帽與填料`, tech: '車削＋六角', explode: dir.map((k) => k * explode) }, at(group(cut(mesh(bonnetGeo, steel2), '#7f8d96'), at(cut(mesh(nutGeo, steel2), '#66747d'), [0, 24.2, 0]), at(cut(mesh(packing, ptfe), '#f4efdf'), [0, 11.1, 0])), p, r));
    const spin = group(cut(mesh(stem, steel), '#4f5b63'), cut(mesh(xf(barGeo.clone(), { r: [90, 0, 0], p: [0, V.barAt, 0] }), steel), '#4f5b63'), mesh(sleeve, cap)), base = (90 + tilt) * RAD;
    m.part(name, { zh, tech: '車削：閥桿、錐形閥尖、T 形把手', explode: dir.map((k) => k * (explode + 55)) }, at(group(spin), p, r));
    return (closed) => { spin.position.y = V.travel * (1 - closed); spin.rotation.set(0, base - closed * 2.5 * TAU, 0); }; // set all three: reset() leaves a wrapped Euler behind
  }
  const setH = valve('BlockH', '高壓側隔離閥', M.w / 2 - seatX, blue, [-1, 0, 0], M.w / 2, V.turns[0], 34), setL = valve('BlockL', '低壓側隔離閥', M.w / 2 - seatX, blue, [1, 0, 0], M.w / 2, V.turns[1], 34), setE = valve('Equalise', '平衡閥', M.d / 2 - seatZ, green, [0, 0, 1], M.d / 2, V.turns[2], 34);
  setH(0); setL(0); setE(1); // as left in service

  // ---------------------------------------------------------------- 5. vent / drain valves on the flange
  const ventBody = merge(lathe([[2.3, -8.5], [5.6, -8.5], ...ribs(6.3, -8, 0, 1.4, 0.5), [6.2, 0]], { seg: 24 }), eng.hexNut(17.5, 9, 8.6, { chamfer: 'top' }), lathe([[4.3, 9], [4.3, -5.4], [2.3, -6.8], [2.3, -8.5]], { seg: 24 }));
  const ventStem = merge(lathe([[0, -6.9], [1.6, -6.9], [3.4, -5.1], [3.4, -4], ...ribs(4.05, -3.5, 8, 1.4, 0.5), [4, 9], [4, 14.2], [0, 14.2]], { seg: 24 }), xf(eng.hexNut(10.6, 8.3, 0), { p: [0, 14.4, 0] })), spout = xf(tubeWall([[0, 0, 0], [0, -6, 0]], 2, 1.1, { seg: 2, ring: 14, raw: true }), { p: [0, F.vent - 7.6, 0] });
  const vents = [-1, 1].map((s) => { const r = [0, 0, -90 * s], p = [s * F.w / 2, F.vent, 0], spin = group(cut(mesh(ventStem, steel), '#4f5b63')); m.part(s < 0 ? 'VentH' : 'VentL', { zh: s < 0 ? '高壓側排放閥' : '低壓側排放閥', tech: '車削＋六角', explode: [s * 44, 28, 0] }, at(group(cut(mesh(ventBody, steel2), '#7f8d96'), spin), p, r), at(mesh(spout, steel2), [s * (F.w / 2 + 5), 0, 0])); return spin; });

  // ---------------------------------------------------------------- 6. sensor module: drilled base, can, oil, membranes, capacitance cell
  const recess = S.y0 + 3, top = S.y0 + S.plate, cellY = S.y0 + 29.5;
  m.part('ModuleBase', { zh: '感測模組底板', step: 'form', tech: '鑽孔板：膜片座與毛細孔', explode: [0, 62, 0] }, cut(mesh(drilled(M.w, M.d, 8, S.y0, top, 1, [...corners.map(([x, z]) => ({ x, z, prof: [[5.8, S.y0], [5.8, top]] })), ...[-1, 1].map((s) => ({ x: s * D.iso, z: 0, prof: [[12.7, S.y0], [12.7, recess], [1.3, recess], [1.3, top]] }))]), steel), '#aebac2'));
  const can = lathe([[24.3, top + 0.15], [26.5, top + 0.15], [27.3, top + 0.7], [27.3, top + 1.8], [26.5, top + 2.6], [26.5, S.shoulder - 4], [25.9, S.shoulder - 1.6], [24.4, S.shoulder], [S.neckR, S.neckY], [S.neckR, S.neckY + 2.5], [S.neckR - 1, S.neckY + 3], [S.neckR - 1, S.neckY + 5], [S.neckR, S.neckY + 5.6], [S.neckR, H.y - 37], [17, H.y - 37], [17, S.neckY + 0.6], [22.6, S.shoulder - 1.4], [24.3, S.shoulder - 4.4], [24.3, top + 0.15]], { seg: n(72, 28) });
  m.part('ModuleCan', { zh: '感測模組外殼', step: 'form', tech: '車削：焊道、肩部、頸部', explode: [0, 98, 0], note: '感測元件浮在油裡，跟製程法蘭的鎖緊力隔開' }, cut(mesh(can, steel), '#8fa0ab'));
  const etched = (w, h, draw, px = 12) => K.texture(K.canvas(w * px, h * px, (g, W, Q) => { g.fillStyle = '#c4c9cc'; g.fillRect(0, 0, W, Q); g.fillStyle = '#23282c'; draw(g, W, Q, px); }), { color: true, wrap: false });
  const text = (g, s, x, y, size, o = {}) => { g.font = `${o.w ?? 700} ${size}px ${o.f ?? 'Arial, "Noto Sans CJK TC", sans-serif'}`; g.textAlign = o.a ?? 'left'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  const canLabel = K.shell((u, v) => { const a = (u - 0.5) * 1.5; return [26.75 * Math.sin(a), top + 7.5 + 15 * v, 26.75 * Math.cos(a)]; }, 24, 2, 0.2);
  m.part('ModuleLabel', { zh: '模組雷射標示', step: 'detail', tech: '曲面貼片＋程式畫的文字', explode: [0, 98, 22] }, mesh(canLabel, mat.metal('#ffffff', { map: etched(40, 15, (g, W, Q, k) => { text(g, 'SENSOR MODULE  316L SST', k * 2, k * 2.8, k * 2.4); text(g, 'RANGE  0 – 25 kPa   URL 62 kPa', k * 2, k * 6.2, k * 2.1, { w: 500 }); text(g, 'STATIC  25 MPa MAX', k * 2, k * 9.2, k * 2.1, { w: 500 }); text(g, 'FILL  SILICONE OIL', k * 2, k * 12.2, k * 2.1, { w: 500 }); }), roughness: 0.45 })));
  // isolating diaphragms with the oil above them; the capillary oil is one solid from the recess to the middle of the cell
  const isoUp = [], cellParts = [], oils = [], tubes = [];
  for (const s of [-1, 1]) {
    const d = membrane(xf(wavy(12.5, 0.6, 0.15), {}), 12, foil, s < 0 ? 'IsolatorH' : 'IsolatorL'), o = membrane(lathe([...range(13, (i) => [12.5 * i / 12, 0.5]), [12.5, 1.9], [0, 1.9]], { seg: 40 }), 12, oil, s < 0 ? 'OilPadH' : 'OilPadL', (y) => y < 1);
    const w = membrane(lathe([[0, -1.85], [12.5, -1.85], ...range(13, (i) => [12.5 * (12 - i) / 12, -0.5])], { seg: 40 }), 12, s < 0 ? fluidH : fluidL, s < 0 ? 'FluidPadH' : 'FluidPadL', (y) => y > -1); cut(w.mesh, s < 0 ? '#e0765a' : '#6aa9d8'); w.mesh.position.set(s * D.iso, S.y0 + 1.05, 0);
    d.mesh.position.set(s * D.iso, S.y0 + 1.05, 0); o.mesh.position.set(s * D.iso, S.y0 + 1.05, 0); cut(d.mesh, '#101316'); isoUp.push([d, o, s, w]);
    const path = [[s * D.iso, recess - 0.05, 0], [s * D.iso, top, 0], [s * D.iso, cellY - 9, 0], [s * (D.iso - 0.6), cellY - 4.5, 0], [s * (D.iso - 3), cellY - 1, 0], [s * 11, cellY, 0], [s * 3, cellY, 0]];
    oils.push(sweep(path, { r: 0.95, seg: 50, ring: 10 })); tubes.push(tubeWall([[s * D.iso, top + 0.1, 0], [s * D.iso, cellY - 9, 0], [s * (D.iso - 0.6), cellY - 4.5, 0], [s * (D.iso - 3), cellY - 1, 0], [s * 6.9, cellY, 0]], 1.9, 1.05, { seg: 30, ring: 14 }));
    const turn = (g) => xf(g, { r: [0, 0, -90 * s], p: [0, cellY, 0] }), bowl = (r) => 1 + 2.1 * (1 - (r / 9.5) ** 2), q = range(9, (i) => 9.5 - (9.5 - 1.1) * i / 8);
    cellParts.push([turn(lathe([[9.7, 0.35], [12.4, 0.35], [12.4, 9], [11.4, 10], [2, 10], [2, 6.8], [9.7, 6.8], [9.7, 0.35]], { seg: 48 })), steel2, '#6f8290'], [turn(lathe([...q.map((r) => [r, bowl(r)]).reverse(), [9.5, 6.7], [1.1, 6.7], [1.1, bowl(1.1)]], { seg: 40 })), glassy, '#8fc2ae'], [turn(lathe([...q.slice(2).map((r) => [r, bowl(r) - 0.55]).reverse(), ...q.slice(2).map((r) => [r, bowl(r) - 0.08]), [1.1, bowl(1.1) - 0.55]], { seg: 40 })), brass, '#c9861a']);
    const lens = membrane(lathe([...range(13, (i) => [9.4 * i / 12, 0.32]), ...q.map((r) => [r, Math.max(0.4, bowl(r) - 0.62)]), [0, 2.4]], { seg: 32 }), 9.4, oil, s < 0 ? 'OilLensH' : 'OilLensL', (y) => y < 0.36); lens.mesh.rotation.z = -90 * s * RAD; lens.mesh.position.set(0, cellY, 0); isoUp.push([lens, null, s]);
  }
  m.part('IsolatingDiaphragms', { zh: '隔離膜片與填充油', tech: '薄片蒙皮：中心推、邊緣不動', explode: [0, 44, 0], note: '變形誇大顯示；實際位移只有百分之幾毫米' }, isoUp.filter((x) => x[1]).flatMap(([d, o, , w]) => [d.mesh, cut(o.mesh, '#efb23a'), w.mesh]));
  m.part('Capillaries', { zh: '毛細管（矽油）', step: 'detail', tech: '掃掠：空心管＋油柱', explode: [0, 62, 0] }, cut(mesh(merge(...tubes), steel), '#5d6b74'), cut(mesh(merge(...oils), oil), '#efb23a'));
  const sense = membrane(lathe([...range(13, (i) => [12.3 * i / 12, -0.25]), ...range(13, (i) => [12.3 * (12 - i) / 12, 0.25])], { seg: 48 }), 9.4, foil, 'SensingDiaphragm'); sense.mesh.rotation.z = -Math.PI / 2; sense.mesh.position.set(0, cellY, 0); cut(sense.mesh, '#101316');
  m.part('CapacitanceCell', { zh: '電容感測元件', tech: '車削：杯體、玻璃、電極', explode: [104, 96, 0], note: '感測膜片夾在兩片電極之間，偏向低壓側時一邊電容變大、一邊變小' }, cellParts.map(([g, a, c]) => cut(mesh(g, a), c)), isoUp.filter((x) => !x[1]).map(([l]) => cut(l.mesh, '#efb23a')), sense.mesh);
  const header = merge(lathe([[0, S.neckY + 13], [16.8, S.neckY + 13], [16.8, S.neckY + 15.6], [0, S.neckY + 15.6]], { seg: 40 }), ...range(8, (i) => xf(K.cyl(0.6, 9, { seg: 8 }), { p: [10 * Math.cos(TAU * i / 8), S.neckY + 9, 10 * Math.sin(TAU * i / 8)] })));
  const ic = (list) => merge(...list.map(([x, y, z, w, h, d]) => xf(K.box(w, h, d, 0.25, 1), { p: [x, y, z] })));
  m.part('SensorBoard', { zh: '感測模組電路與氣密端子', step: 'detail', tech: '車削＋方塊', explode: [104, 112, 0] }, cut(mesh(header, brass), '#b98a3a'), cut(mesh(xf(K.cyl(14.5, 1.6, { seg: 40 }), { p: [0, S.neckY + 1.5, 0] }), pcb), '#2f8f60'), mesh(ic([[-5, S.neckY + 4.2, 1, 7, 2, 7], [6, S.neckY + 4, -3, 5, 1.6, 4], [5, S.neckY + 3.9, 5, 3, 1.4, 3]]), chip));

  // ---------------------------------------------------------------- 7. process fluid: what fills the passages, coloured by side
  const flow = [-1, 1].map((s) => { const f = sdf.union((p) => Math.max(lower(s)(p) + 0.14, p[1] - M.y1 + 1, M.y0 + 17.1 - p[1], s * p[0] - 32.3, p[2] - 22.3), (p) => Math.max(upper(s)(p) + 0.14, p[1] - F.y1 + 0.75, F.y0 - 1 - p[1], s * p[0] - 33.8), cylY(6.8, M.y1 - 2.1, F.y0, [s * D.ports, 0])); return f; });
  const D0 = [0, 1].map((i) => leg(i, M.y0 + 17, D.tube.end + 2));
  m.part('ProcessFluid', { zh: '製程流體（紅 H、藍 L）', step: 'detail', tech: '距離場：把流道反過來當實體', explode: [150, 62, 0], note: '只在剖面看得到，用來看清楚每個閥座隔開了哪一段' }, flow.map((f, i) => cut(mesh(casting(f, i ? [[-6, 36], [M.y0 + 14, S.y0 + 3], [-15, 24]] : [[-36, 10], [M.y0 + 14, S.y0 + 3], [-15, 24]], cell(1.4)), i ? fluidL : fluidH), i ? '#6aa9d8' : '#e0765a')));

  // ---------------------------------------------------------------- 8. impulse tubing and fittings
  const wall = D0.map((_, i) => tubeWall(leg(i, M.y0 - 1), D.tube.od / 2, D.tube.id / 2, { seg: n(80, 24), ring: n(24, 10) }));
  m.part('ImpulseTubing', { zh: '導壓管 1/2" OD', tech: '掃掠：真的有管壁', explode: [-40, -46, 0], note: '向取壓口下斜 1:12，氣體管線裡的冷凝液會流回管線' }, cut(mesh(merge(...wall), steel), '#8494a0'), D0.map((q, i) => cut(mesh(sweep(q, { r: D.tube.id / 2 - 0.2, seg: n(60, 20), ring: 12 }), i ? fluidL : fluidH), i ? '#6aa9d8' : '#e0765a')));
  const conn = merge(lathe([[6.5, -13.2], [8.9, -13.2], [8.9, -10]], { seg: 28 }), xf(eng.hexNut(22.2, 9, 13.0, { chamfer: 'both' }), { p: [0, -10, 0] }), lathe([[10.4, -1], [10.4, 0], ...ribs(9.7, 0.4, 15.6, 1.8, 0.7), [8.8, 16.8], [4.8, 16.8], [4.8, -0.9], [6.5, -0.9]], { seg: 32 }), lathe([[6.5, -1], [6.5, -13.2]], { seg: 28 }));
  const tubeNut = merge(xf(eng.hexNut(22.2, 17, 12.9), { p: [0, -30.2, 0] }), lathe([[6.45, -33.2], [7.6, -33.2], [7.6, -30.2]], { seg: 28 }), lathe([[6.45, -30.2], [6.45, -33.2]], { seg: 28 }));
  m.part('Connectors', { zh: '卡套接頭 1/2 NPT', tech: '車削＋六角', explode: [0, -34, 0] }, [conn, tubeNut].map((g, i) => cut(K.instances(g, steel2, [-1, 1].map((s) => K.mat4({ p: [s * D.ports, M.y0, 0] }))), i ? '#66747d' : '#7f8d96')));
  const ends = [0, 1].map((i) => leg(i).at(-1)[1] + (-113 - D.tube.end) * D.tube.slope), clampGeo = merge(xf(K.box(18, ends[0] - ends[1] + 24, 9.6, 2.5), { p: [-113, (ends[0] + ends[1]) / 2, 5.2] }), xf(K.box(18, ends[0] - ends[1] + 24, 9.6, 2.5), { p: [-113, (ends[0] + ends[1]) / 2, -5.2] }));
  m.part('TubeClamp', { zh: '雙管管夾', step: 'detail', tech: '圓角方塊', explode: [-66, -46, 0] }, mesh(clampGeo, black), mesh(xf(eng.capScrew(5, 8), { r: [90, 0, 0], p: [-113, (ends[0] + ends[1]) / 2, 10.1] }), steel2));

  // ---------------------------------------------------------------- 9. stand and bracket
  m.part('PipeStand', { zh: '2" 管架', step: 'form', tech: '管件、擠出肋板、鑽孔底板', explode: [0, -30, -120] }, mesh(xf(drilled(D.base.w, D.base.w, 8, 0, D.base.t, 1, [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => ({ x: a * 55, z: b * 55, prof: [[7, 0], [7, D.base.t]] }))), { p: [0, 0, P.z] }), galv), at(mesh(eng.pipe({ nps: 2, L: P.y1 - D.base.t - 1, seg: n(64, 24) }), galv), [0, D.base.t + 0.2, P.z]),
    K.instances(K.extrude([[P.od / 2, 0], [62, 0], [62, 5], [P.od / 2 + 5, 46], [P.od / 2, 46]], 6, { bevel: 0.6 }), galv, [0, 90, 180, 270].map((a) => K.mat4({ p: [0, D.base.t, P.z], r: [0, a, 0] }))), K.instances(merge(lathe([[0, 0], [10, 0], [10, 2], [0, 2]], { seg: 28 }), xf(eng.hexNut(18, 7.5, 0), { p: [0, 2, 0] }), xf(eng.thread({ d: 10, L: 7, pitch: 1.8, seg: 14 }), { p: [0, 8.2, 0] })), bolt, [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => K.mat4({ p: [a * 55, D.base.t, P.z + b * 55] }))));
  m.part('PipeCap', { zh: '管端塞', step: 'detail', tech: '車削', explode: [0, 20, -120] }, at(mesh(lathe([[P.od / 2 + 0.2, -9], [P.od / 2 + 1.5, -9], [P.od / 2 + 1.5, 1], [P.od / 2 - 1.5, 4], [0, 5]], { seg: 48, crease: 50 }), black), [0, P.y1, P.z]));
  const W = D.bracket, zb = -M.d / 2 - 0.2, side = K.roundPoly([[-zb + W.t, W.y[0]], [-zb, W.y[0]], [-zb, W.y[1]], [-zf - W.t, W.y[1]], [-zf - W.t, W.y[2]], [-zf, W.y[2]], [-zf, W.y[1] + W.t], [-zb + W.t, W.y[1] + W.t]], [1, 1, 7, 2, 1, 1, 7, 2], 5);
  m.part('Bracket', { zh: 'Z 形支架', tech: '折板：側面輪廓擠出', explode: [0, -20, -62] }, mesh(K.boxUV(xf(K.extrude(side, W.w, { bevel: 0.8 }), { r: [0, 90, 0] }), 60), galv), K.instances(eng.hexBolt(9.4, 14, { af: 14.3, h: 6.4, pitch: 1.8 }), bolt, [-14, 14].map((x) => K.mat4({ p: [x, Y - 6, zb - W.t - 0.1], y: [0, 0, -1] }))));
  const u = 35.2, ring = [[u, W.u, zf + 26], ...range(25, (i) => [u * Math.cos(Math.PI * i / 24), W.u, P.z - u * Math.sin(Math.PI * i / 24)]), [-u, W.u, zf + 26]];
  m.part('UBolt', { zh: '2" U 形螺栓', tech: '掃掠＋六角', explode: [0, -20, -178] }, mesh(sweep(ring, { r: 4.7, raw: true, ring: 14 }), steel2), K.instances(merge(lathe([[4.8, 0], [9.6, 0], [9.6, 1.6], [4.8, 1.6]], { seg: 28 }), xf(eng.hexNut(14.3, 7.5, 9.5), { p: [0, 1.7, 0] })), bolt, [-u, u].map((x) => K.mat4({ p: [x, W.u, zf + W.t + 0.1], y: [0, 0, 1] }))));

  // ---------------------------------------------------------------- 10. the head. Every piece hangs on the neck axis, so the whole head can be turned
  const heads = [], onHead = (name, opt, ...o) => { const g = group(...o); heads.push(m.part(name, { ...opt, at: [0, H.y, 0] }, g)); return g; }, B = H.boss;
  const dir = (a, r) => [r * Math.cos(a * RAD), r * Math.sin(a * RAD)], earth = dir(-42, 1);
  const shellF = sdf.blend(3, sdf.blend(7, cylZ(H.r, H.z0, H.z1, [0, 0], 1), cylX(B.r, -B.x, B.x, [B.y, B.z], 1.6), cone(H.neckR, H.neckR + 5, H.neckY, -28)), cylZ(H.collar, H.z0, H.z0 + 8, [0, 0], 1.2), cylZ(H.collar, H.z1 - 8, H.z1, [0, 0], 1.2), cylY(H.neckR + 1.2, H.neckY, H.neckY + 6, [0, 0], 1), sdf.capsule([earth[0] * 30, earth[1] * 30, 8], [earth[0] * 38, earth[1] * 38, 8], 6.5));
  const cavity = sdf.union(cylZ(35.3, H.wall[1], 40), cylZ(35.3, -44, H.wall[0]), cylX(9.9, 28, 60, [B.y, B.z]), cylX(9.9, -60, -28, [B.y, B.z]), cylY(19.6, -56, -36), cylY(9, -38, -26, [0, 6.5]), cylZ(5.6, -12, 0, [0, 14]), (p) => Math.max(p[0] * earth[0] + p[1] * earth[1] - 60, 42 - p[0] * earth[0] - p[1] * earth[1], Math.hypot(p[2] - 8, p[0] * earth[1] - p[1] * earth[0]) - 9));
  onHead('Housing', { zh: '雙艙表頭鑄件', step: 'form', tech: '距離場：筒、導線座、頸部融成一體再挖空', explode: [0, 128, 0], note: '中間隔板把接線側和電子側分開' }, cut(mesh(casting(sdf.cut(shellF, cavity), [[-B.x - 3, B.x + 3], [H.neckY - 3, H.collar + 3], [H.z0 - 3, H.z1 + 3]], cell(1.9)), paint), '#7ea6cc'));
  const thread = (y0, y1) => ribs(35, y0, y1, 1.7, 0.75), Lf = H.front - H.z1, Lr = H.z0 - H.rear, oring = xf(K.torus(34.35, 0.9, { seg: 60, ring: 8 }), { r: [90, 0, 0], p: [0, -1, 0] });
  const frontGeo = lugged([[31.2, -10.5], [34.2, -10.5], ...thread(-10, -2.2), [33.4, -1.9], [33.4, 0.15], [42.4, 0.15], [43.5, 1.2, 1], [43.5, Lf - 8, 1], [42.8, Lf - 4.4, 1], [40.6, Lf - 1.6, 0.9], [37.6, Lf - 0.2, 0.5], [35.5, Lf], [31.4, Lf], [29.6, Lf - 2.6], [29.6, Lf - 5.2], [31.2, Lf - 5.2], [31.2, -10.5]]);
  const rearGeo = merge(lugged([[31.2, -10.5], [34.2, -10.5], ...thread(-10, -2.2), [33.4, -1.9], [33.4, 0.15], [42.4, 0.15], [43.5, 1.2, 1], [43.5, Lr - 6, 1], [42.6, Lr - 3, 1], [40, Lr - 0.8, 0.8], [37, Lr, 0.3], [31, Lr], [30, Lr - 0.9], [28, Lr - 0.9], [27, Lr], [0, Lr + 0.6]]), lathe([[0, Lr - 5], [31.2, Lr - 5], [31.2, -10.5]], { seg: 48 }));
  const frontCover = onHead('FrontCover', { zh: '顯示側視窗蓋', tech: '車削＋八個手指凸耳', explode: [0, 128, 150] }), rearCover = onHead('RearCover', { zh: '接線側蓋', tech: '車削＋八個手指凸耳', explode: [0, 128, -140] });
  frontCover.add(at(group(cut(mesh(frontGeo, paint), '#7ea6cc'), mesh(oring, rubber), mesh(xf(K.cyl(31, 6.6, { seg: 56 }), { p: [0, Lf - 11.9, 0] }), mat.pane('#e6f2f0', { opacity: 0.13 })), cut(mesh(lathe([[28.6, Lf - 14.6], [31, Lf - 14.6], [31, Lf - 12], [28.6, Lf - 12], [28.6, Lf - 14.6]], { seg: 56 }), black), '#33393d')), [0, 0, H.z1], [90, 0, 0]));
  rearCover.add(at(group(cut(mesh(rearGeo, paint), '#7ea6cc'), mesh(oring.clone(), rubber)), [0, 0, H.z0], [-90, 0, 0]));
  // display module: the reading is drawn on a canvas, the bar is a node so that it also moves in the GLB
  const zL = 41, cv = K.canvas(640, 640, () => {}), pen = cv.getContext('2d'), k = 640 / 54, lcdMap = K.texture(cv, { color: true, wrap: false });
  let shown = '';
  function draw(kPa, note = '') {
    const a = kPa.toFixed(2), key = a + note; if (key === shown) return; shown = key; const g = pen, X = (x) => 320 + x * k, Yy = (y) => 320 - y * k;
    g.fillStyle = '#262b2e'; g.fillRect(0, 0, 640, 640); g.strokeStyle = '#3b4246'; g.lineWidth = 3; g.beginPath(); g.arc(320, 320, 300, 0, 7); g.stroke(); g.fillStyle = '#b7c5a6'; g.beginPath(); g.roundRect(X(-21), Yy(13), 42 * k, 25.5 * k, 14); g.fill(); g.strokeStyle = '#14181a'; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#161d17'; g.strokeStyle = '#161d17'; digits(g, a.padStart(5, ' '), X(-17.6), Yy(10.6), 5.4 * k, 9 * k, 2.6 * k); text(g, 'kPa', X(19.4), Yy(3), 2.9 * k, { a: 'right' }); digits(g, (4 + 16 * kPa / RANGE).toFixed(2).padStart(5, ' '), X(-17.6), Yy(-4.8), 2.3 * k, 4.2 * k, 1.5 * k); text(g, 'mA', X(5.6), Yy(-7.6), 2.4 * k, { a: 'right' }); text(g, note || 'DP', X(19.4), Yy(-7.2), 2.6 * k, { a: 'right' });
    g.lineWidth = 2; g.strokeRect(X(-18), Yy(-0.1), 36 * k, 2.2 * k); for (const [i, x] of range(5, (i) => [i, -18 + 9 * i])) g.fillRect(X(x) - 1, Yy(-2.5), 2, (i % 4 ? 0.6 : 1) * k);
    g.fillStyle = '#dfe5e4'; text(g, 'PDT-101', 320, Yy(18.2), 3.2 * k, { a: 'center' }); for (const [x, s] of [[-7, '▲'], [7, '▼']]) { g.fillStyle = '#525c61'; g.beginPath(); g.arc(X(x), Yy(-18.4), 2.6 * k, 0, 7); g.fill(); g.fillStyle = '#e8ecec'; text(g, s, X(x), Yy(-18.3), 2.6 * k, { a: 'center' }); } lcdMap.needsUpdate = true;
  }
  draw(0);
  const disc = xf(K.flat(K.circlePts(27, 56)), {}); { const p = disc.attributes.position, t = disc.attributes.uv; for (let i = 0; i < p.count; i++) t.setXY(i, p.getX(i) / 54 + 0.5, p.getY(i) / 54 + 0.5); }
  const bar = mesh(xf(K.box(36, 1.9, 0.2), { p: [18, 0, 0] }), mat.plastic('#161d17')), lcd = onHead('Display', { zh: '液晶顯示', tech: '程式畫的七段字，跟著差壓走', explode: [0, 128, 104], note: '顯示差壓、4–20 mA 與百分比長條' }, cut(mesh(xf(lathe([[0, 22], [28.5, 22], [29.5, 23], [29.5, 39.6], [28.4, 40.9], [27, 40.9], [27, 40.6], [0, 40.6]], { seg: 56 }), { r: [90, 0, 0] }), black), '#4a5358'), at(mesh(disc, mat.plastic('#ffffff', { map: lcdMap, emissive: '#ffffff', emissiveMap: lcdMap, emissiveIntensity: 0.2, roughness: 0.45, clearcoat: 0.1 })), [0, 0, zL - 0.2]), bar);
  bar.position.set(-18, -1.2, zL); bar.scale.x = 0.001;
  // electronics side
  const rnd = K.rng(7), soup = (R, z, count, big) => ic([...big, ...range(count, () => { const a = rnd() * TAU, r = Math.sqrt(rnd()) * (R - 5), w = rnd.range(1.4, 4.2); return [r * Math.cos(a), r * Math.sin(a), z + 0.7, w, rnd.range(1.2, 3), 1.4]; })]), board = (R, z) => xf(K.cyl(R, 1.6, { seg: 56 }), { r: [90, 0, 0], p: [0, 0, z] });
  onHead('Electronics', { zh: '電子板組', tech: '圓板＋元件', explode: [0, 128, 62] }, cut(mesh(merge(board(32.5, 2.2), board(31, 12.4)), pcb), '#2f8f60'), mesh(merge(soup(32, 3.9, 34, [[-9, 6, 5, 11, 11, 2.2], [12, -8, 4.9, 8, 6, 2]]), soup(30, 14.1, 34, [[4, 4, 15.2, 13, 13, 2.2], [-15, -8, 15, 6, 9, 2]])), chip), K.instances(xf(K.cyl(3.1, 7, { seg: 20, bevel: 0.5 }), { r: [90, 0, 0] }), mat.metal('#c9a35c', { roughness: 0.4 }), [[18, 14, 4], [-20, -14, 4], [-14, 17, 14.1]].map((p) => K.mat4({ p }))), K.instances(xf(K.cyl(2, 1, { seg: 12 }), { r: [90, 0, 0] }), brass, [45, 135, 225, 315].flatMap((a) => { const [x, y] = dir(a, 27.5); return [[-2.9, 5], [3.9, 8.4], [14.1, 7.8]].map(([z, L]) => K.mat4({ p: [x, y, z], s: [1, 1, L] })); })));
  onHead('NeckRibbon', { zh: '感測模組排線', step: 'detail', tech: '掃掠：扁截面', explode: [0, 118, 40] }, mesh(sweep([[0, -40, 3], [0, -33, 6], [0, -29, 9], [0, -26, 13], [0, -23, 14.4]], { shape: () => K.rrect(1, 11, 0.4, 2), seg: 24, up: [0, 0, 1] }), mat.plastic('#c8a34a', { roughness: 0.5 })));
  // terminal side
  const labelT = xf(K.flat(K.rrect(38, 11, 1.5)), { r: [0, 180, 0], p: [0, -14, -15.9] }); { const p = labelT.attributes.position, t = labelT.attributes.uv; for (let i = 0; i < p.count; i++) t.setXY(i, -p.getX(i) / 38 + 0.5, (p.getY(i) + 14) / 11 + 0.5); }
  const posts = [[-13, 5], [0, 5], [13, 5]], screw = merge(lathe([[0, 0], [3.6, 0], [3.6, 2.6], [3, 3.2], [0, 3.2]], { seg: 24 }), xf(K.box(5.4, 0.7, 1.1), { p: [0, 3.3, 0] }));
  onHead('TerminalBlock', { zh: '端子台', tech: '車削底座＋隔片＋銅螺絲', explode: [0, 128, -74], note: '接線側：＋、－迴路端子與測試端子' }, cut(mesh(xf(lathe([[0, 8.2], [27, 8.2], [27, 14.5], [26, 15.6], [0, 15.6]], { seg: 48 }), { r: [-90, 0, 0] }), black), '#5a6469'), mesh(merge(...[-19.5, -6.5, 6.5, 19.5].map((x) => xf(K.box(1.4, 17, 7, 0.4), { p: [x, 5, -18.8] }))), black), K.instances(screw, brass, posts.map(([x, y], i) => K.mat4({ p: [x, y, -15.7], y: [0, 0, -1], up: [Math.sin(i + 1), Math.cos(i + 1), 0] }))), mesh(labelT, mat.plastic('#ffffff', { map: K.texture(K.canvas(760, 220, (g) => { g.fillStyle = '#f0efe8'; g.fillRect(0, 0, 760, 220); g.fillStyle = '#b3261e'; text(g, '＋', 124, 60, 78, { a: 'center' }); g.fillStyle = '#17191b'; text(g, '－', 380, 60, 78, { a: 'center' }); text(g, 'TEST', 636, 60, 52, { a: 'center' }); text(g, 'LOOP 24 V DC   4–20 mA', 380, 160, 48, { a: 'center' }); }), { color: true, wrap: false }), roughness: 0.6 })),
    mesh(sweep([[40, B.y + 2, B.z - 1], [31, B.y + 1, B.z - 3], [22, 2, -21], [13.5, 5, -19.6]], { r: 1.3, seg: 24, ring: 8 }), red), mesh(sweep([[40, B.y - 2, B.z - 1], [30, B.y - 5, B.z - 5], [16, -4, -24], [2, 2, -23], [0, 4.4, -19.6]], { r: 1.3, seg: 30, ring: 8 }), chip));
  onHead('Feedthrough', { zh: '隔板氣密接頭', step: 'detail', tech: '車削', explode: [0, 128, 26] }, cut(mesh(xf(lathe([[0, -8.2], [5.4, -8.2], [5.4, -2.8], [0, -2.8]], { seg: 28 }), { r: [90, 0, 0], p: [0, 14, 0] }), glassy), '#8fc2ae'), mesh(merge(...[-2, 0, 2].map((x) => xf(K.cyl(0.5, 8, { seg: 8 }), { r: [90, 0, 0], p: [x, 14, -9.5] }))), brass));
  onHead('Conduit', { zh: '電纜接頭與電纜', tech: '六角＋掃掠', explode: [62, 128, 0] }, at(mesh(eng.cableGland(27, 9), mat.metal('#b9b3a2', { roughness: 0.3 })), [B.x + 0.1, B.y, B.z], [0, 0, -90]), mesh(sweep(D.cable.map(([x, y]) => [x - 2, B.y + y, B.z]), { r: 4.5, seg: n(48, 16), ring: 14 }), rubber), (() => { const [a, b] = D.cable.slice(-2), l = Math.hypot(b[0] - a[0], b[1] - a[1]); return mesh(merge(...[-1.5, 1.5].map((q) => xf(K.cyl(1.1, 5, { seg: 10 }), { p: [b[0] - 2 + q, B.y + b[1] - 4.6, B.z] }))), mat.copper()); })());
  onHead('ConduitPlug', { zh: '導線口塞', tech: '車削＋六角', explode: [-52, 128, 0] }, at(mesh(merge(eng.conduitPlug(22), lathe([[12.76, 4], [0, 4]], { seg: 28 })), steel2), [-B.x - 0.1, B.y, B.z], [0, 0, 90]));
  const [ex, ey] = dir(-42, 42);
  onHead('EarthLug', { zh: '外部接地端子', step: 'detail', tech: '車削＋擠出', explode: [44, 104, 40] }, at(group(mesh(merge(lathe([[0, 0], [6, 0], [6, 1.2], [0, 1.2]], { seg: 24 }), xf(eng.hexNut(8, 4.2, 0), { p: [0, 2.9, 0] })), steel), mesh(xf(K.extrude([[-4.5, -5], [4.5, -5], [4.5, 7], [-4.5, 7]], 1.6, { bevel: 0.3 }), { r: [90, 0, 0], p: [0, 2.05, 0] }), brass)), [ex, ey, 8], [0, 0, -132]));
  const jam = [[-1, -1], [1, 1]].map(([s, e]) => { const [x, y] = dir(e > 0 ? -118 : -118, H.collar - 0.6); return K.mat4({ p: [x, y, e > 0 ? H.z1 - 4 : H.z0 + 4], y: [x, y, 0] }); });
  onHead('SetScrews', { zh: '鎖蓋螺絲與轉向止付螺絲', step: 'detail', tech: '內六角', explode: [0, 128, 0] }, K.instances(eng.capScrew(3.4, 4), steel, jam), at(mesh(eng.capScrew(3.4, 5), steel), [14, H.neckY + 3, Math.sqrt((H.neckR + 1.2) ** 2 - 196) - 0.6], [90, 0, 0]));
  const plateGeo = K.shell((u, v) => { const a = (u - 0.5) * 1.28, r = H.r + 1.1; return [r * Math.sin(a), r * Math.cos(a), 20 - 44 * v]; }, 28, 2, 0.9), dirs = [[0.04, 0.06], [0.96, 0.06], [0.04, 0.94], [0.96, 0.94]];
  onHead('Nameplate', { zh: '不鏽鋼銘牌', step: 'detail', tech: '彎曲薄片＋程式畫的文字', explode: [0, 176, 0] }, mesh(plateGeo, mat.metal('#ffffff', { map: etched(50, 44, (g, Wd, Q, k) => { g.fillStyle = '#1d4a78'; g.fillRect(k, k, Wd - 2 * k, k * 8); g.fillStyle = '#ffffff'; text(g, 'DP TRANSMITTER', Wd / 2, k * 5.2, k * 4.6, { a: 'center' }); g.fillStyle = '#23282c'; [['TAG', 'PDT-101'], ['RANGE', '0 – 25 kPa'], ['OUTPUT', '4–20 mA / 24 V DC'], ['MWP', '25 MPa'], ['WETTED', '316L SST'], ['FILL', 'SILICONE'], ['ENCL.', 'IP66 / TYPE 4X']].forEach(([a, b], i) => { text(g, a, k * 3, k * (12.6 + i * 4.3), k * 2.5, { w: 500 }); text(g, b, k * 16, k * (12.6 + i * 4.3), k * 3); }); g.strokeStyle = '#23282c'; g.lineWidth = 3; g.strokeRect(k, k, Wd - 2 * k, Q - 2 * k); }), roughness: 0.4 })), K.instances(lathe([[1.5, 0], [1.2, 0.8], [0, 1.1]], { seg: 14 }), steel, dirs.map(([a, b]) => { const q = (a - 0.5) * 1.28, r = H.r + 1.05; return K.mat4({ p: [r * Math.sin(q), r * Math.cos(q), 20 - 44 * b], y: [Math.sin(q), Math.cos(q), 0] }); })));
  const T = D.tag, tx = T.x, ty = T.y - H.y, loop = (x) => sweep([[tx + x, ty + 9, B.z], [tx + x * 0.5 + 6, ty + 20, B.z], ...range(15, (i) => { const a = 0.12 + i / 14 * 5.8; return [-48.4 - 0.5 * Math.cos(a), B.y - (B.r + 1.1) * Math.cos(a), B.z + (B.r + 1.1) * Math.sin(a)]; }), [tx + x * 0.4 + 8, ty + 21, B.z - 1]], { r: 0.5, seg: 90, ring: 6 });
  onHead('WireTag', { zh: '不鏽鋼掛牌', step: 'detail', tech: '薄板＋掃掠鐵絲', explode: [-90, 96, 0] }, at(eng.nameplate({ w: T.w, h: T.h, title: 'PDT-101', rows: [['SERVICE', 'FUEL GAS'], ['CALIB', '0–25 kPa']] }), [tx, ty, B.z]), at(mesh(K.box(T.w - 0.2, T.h - 0.2, 0.3), steel2), [tx, ty, B.z - 0.6]), mesh(merge(loop(-22), loop(22)), steel2));

  // ---------------------------------------------------------------- 11. how it behaves
  // the valve heads, the membranes, the bar and the figures all follow one state: h, l, e = 1 when that valve is shut (block) or open (equaliser)
  let seq = false, forced = null, held = 0; const reset = m.reset.bind(m); m.reset = () => { seq = false; forced = null; reset(); };
  const show = (dp, note) => { const d = clamp(dp, 0, 1); for (const [a, o, s, w] of isoUp) { if (o) for (const q of [a, o, w]) q.mid.position.y = -s * 0.95 * d; else a.mid.position.y = s * 0.75 * d; } sense.mid.position.y = 0.75 * d; bar.scale.x = Math.max(0.001, d); draw(d * RANGE, note); };
  /** Reading for a state of the manifold. A shut-in pressure stays where it was; the equaliser takes it to zero. */
  function reading(v) {
    const dp = forced ?? v.DP, through = smooth(0.95, 0.5, v.BlockH) * smooth(0.95, 0.5, v.BlockL), eq = Math.max(smooth(0.05, 0.4, v.Equalise), smooth(0.05, 0.6, v.Vent)); if (eq > 0.99) held = 0; else if (through > 0.99 && eq < 0.01) held = dp;
    show(lerp(held, dp, through) * (1 - eq), v.BlockH > 0.5 && v.BlockL > 0.5 && eq < 0.5 ? 'HOLD' : '');
  }
  const busy = (fn) => (v, all) => { if (!seq) { fn(v); reading(all); } };
  m.control('DP', { zh: '差壓', part: ['Display', 'CapacitanceCell'], kind: 'slide', hint: '0–25 kPa 對應 4–20 mA；切開剖面看膜片（變形誇大）' }, busy(() => {}));
  m.control('BlockH', { zh: '高壓側隔離閥', part: ['BlockH', 'BlockHBonnet'], time: 1.6, names: ['關閉', '打開'], sound: 'ratchet', sound2: 'thud', when: (v) => v.Vent < 0.5 && !(v.BlockH > 0.5 && v.BlockL < 0.5 && v.Equalise > 0.5), why: '平衡閥或排放閥還開著：先關上，否則製程流體會經閥組短路或噴出' }, busy(setH));
  m.control('BlockL', { zh: '低壓側隔離閥', part: ['BlockL', 'BlockLBonnet'], time: 1.6, names: ['關閉', '打開'], sound: 'ratchet', sound2: 'thud', when: (v) => v.Vent < 0.5 && !(v.BlockL > 0.5 && v.BlockH < 0.5 && v.Equalise > 0.5), why: '平衡閥或排放閥還開著：先關上，否則製程流體會經閥組短路或噴出' }, busy(setL));
  m.control('Equalise', { zh: '平衡閥', part: ['Equalise', 'EqualiseBonnet'], time: 1.6, names: ['打開', '關閉'], sound: 'ratchet', sound2: 'thud', when: (v) => v.Equalise > 0.5 || v.BlockH > 0.5 || v.BlockL > 0.5, why: '先關一個隔離閥：兩個都開著時打開平衡閥，高壓側會直接流到低壓側', hint: '打開後讀值應為 0，用來檢查零點' }, busy((v) => setE(1 - v)));
  m.control('Vent', { zh: '排放閥', part: ['VentH', 'VentL'], time: 1.2, names: ['打開洩壓', '關閉'], sound: 'ratchet', sound2: 'whirr', when: (v) => v.Vent > 0.5 || (v.BlockH > 0.5 && v.BlockL > 0.5), why: '兩個隔離閥都關好才可以洩壓' }, busy((v) => { for (const g of vents) { g.position.y = 2.6 * v; g.rotation.set(0, 2 * TAU * v, 0); } }));
  const unscrew = (g, s, v) => { const a = smooth(0, 0.62, v), b = smooth(0.52, 0.8, v), c = smooth(0.74, 1, v); g.rotation.set(0, s * 0.5 * c, s * 3.75 * TAU * a, 'YXZ'); g.position.set(-98 * s * c, 4 * c, s * (11 * a + 44 * b + 14 * c)); };
  m.control('RearCover', { zh: '接線側蓋', time: 2.6, names: ['旋開', '旋回'], sound: 'slide', sound2: 'clack', hint: '反時針旋出；防爆區帶電不可開蓋' }, (v) => unscrew(rearCover, -1, v));
  m.control('FrontCover', { zh: '顯示側視窗蓋', time: 2.6, names: ['旋開', '旋回'], sound: 'slide', sound2: 'clack' }, (v) => unscrew(frontCover, 1, v));
  m.control('TurnHead', { zh: '表頭轉向 0–180°', part: ['Housing', 'Nameplate'], kind: 'slide', hint: '先鬆頸部止付螺絲；超過 180° 會扯斷感測模組排線' }, (v) => { for (const g of heads) g.rotation.set(0, v * Math.PI, 0); });

  const DEMO = 0.62, all0 = { BlockH: 0, BlockL: 0, Equalise: 0, Vent: 0, DP: DEMO }, step = (t, a, b) => smooth(a, b, t), turns = (...ts) => ts.flatMap((t) => [{ t, kind: 'ratchet' }, { t: t + 1.7, kind: 'thud' }]);
  const stage = (t, end, h, l, e, dp, note) => { if (t < end) seq = true; setH(h); setL(l); setE(1 - e); show(dp, note); };
  m.motion('InService', { zh: '三閥組投用順序', period: 9, loop: false, leaves: all0, hint: '從隔離狀態開始：開高壓側 → 關平衡閥 → 開低壓側', sounds: turns(0.8, 3.4, 6) }, (t) => { const l = 1 - step(t, 6, 7.8); stage(t, 9, 1 - step(t, 0.8, 2.6), l, 1 - step(t, 3.4, 5.2), DEMO * step(t, 6.9, 8.4), t < 2.6 ? 'EQ' : ''); });
  m.motion('ZeroCheck', { zh: '線上零點檢查', period: 13, loop: false, leaves: all0, hint: '關低壓側 → 開平衡閥 → 讀值應為 0 → 關平衡閥 → 開低壓側', sounds: [...turns(0.6, 3, 7.6, 10), { t: 6, kind: 'beep' }] }, (t) => { stage(t, 13, 0, step(t, 0.6, 2.4) - step(t, 10, 11.8), step(t, 3, 4.8) - step(t, 7.6, 9.4), DEMO * (1 - step(t, 3.4, 4.6) + step(t, 10.9, 12.2)), t > 5 && t < 7.4 ? 'ZERO' : ''); });
  m.motion('Pressure', { zh: '差壓來回：膜片與輸出（變形誇大）', period: 8 }, (t) => { forced = 0.5 - 0.5 * Math.cos(t / 8 * TAU); show(forced); });
  return m;
}
