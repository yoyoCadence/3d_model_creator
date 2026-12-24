// 測溫井: turned solids with real bores (well, insert, gasket), a pipe with a window, TIG beads, a connection head, and a rack with the rest of the family.
// Axis of the well = y at x = z = 0. Flow runs towards +z, so vortex shedding swings the shank along x.
import * as K from '../../kit/index.js';
import sheet, { D } from './sheet.js';
import { NPT, cut, divide, turned, split, facing, nptRows, wellBore, helix, hexSkin, bead, cap, header, onHeader, stamps, firstMode } from './parts.js';
import { family } from './family.js';
const { eng, mat, mesh, group, merge, xf, range, lathe, surface, TAU, RAD } = K;

const P = D.pipe, N = D.nozzle, F = D.flange, G = D.gasket, B = D.bolt, T = D.well, R = D.rtd, O = D.head;
const Ro = P.od / 2, FACE = N.face + G.t, BACK = FACE + F.t, HUB = BACK + T.hub, HB = HUB + R.neckH, TIP = FACE - T.U, GAP = 0.12;
const ST = 0.22;                                                     // Strouhal number used by PTC 19.3 TW for a rough estimate
const CUT = { well: '#cdd4da', flange: '#9fb0bf', weld: '#e08a3c', pipe: '#6f97a8', nozzle: '#86acbb', neck: '#c3a66a', sheath: '#53606b', mgo: '#f0e6cf', head: '#7ea6c6', ceramic: '#f3efe6' }; // section colours

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), V2 = (k) => new K.THREE.Vector2(k, k), rough = (seed, s, k) => ({ normalMap: K.bump('rough', { size: 256, strength: s }, seed, 12, 4), normalScale: V2(k) });

  // ---------------------------------------------------------------- materials
  const steel = mat.steel({ color: '#c6cace', roughness: 0.3, normalMap: K.bump('brushed', { size: 512, strength: 0.5 }, 7), normalScale: V2(0.55) });
  const forged = mat.steel({ color: '#a9aeb3', roughness: 0.44, ...rough(31, 0.4, 0.3) }), bright = mat.steel({ color: '#cfd3d7', roughness: 0.24 }), tig = mat.steel({ color: '#ffffff', roughness: 0.34, vertexColors: true });
  const paint = mat.lacquer('#3d5d6b', { roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.28, ...rough(17, 0.35, 0.28) }), inside = mat.metal('#7b8284', { metalness: 0.75, roughness: 0.6, ...rough(23, 0.6, 0.35) }), red = mat.paint('#c93c2a', { roughness: 0.42, clearcoat: 0.4 });
  const cast = mat.lacquer('#8f9aa2', { metalness: 0.35, roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.35, ...rough(41, 0.5, 0.35) }), black = mat.metal('#8a9097', { roughness: 0.5, metalness: 0.45, ...rough(53, 0.4, 0.25) }), bolt = mat.metal('#8b8f95', { roughness: 0.36 }), brass = mat.brass({ roughness: 0.27 });
  const rack = mat.paint('#2b2f35', { roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.4 }), rubber = mat.rubber('#1d1e20'), ceramic = mat.paint('#ece7db', { roughness: 0.7 });

  // ---------------------------------------------------------------- 1. rough masses
  m.block(xf(K.cyl(Ro, P.z1 - P.z0, { seg: 48 }), { r: [90, 0, 0], p: [0, P.cy, P.z0] }), xf(K.cyl(N.od / 2, N.face - P.cy - Ro), { p: [0, P.cy + Ro, 0] }), xf(K.cyl(F.od / 2, F.t * 2 + G.t), { p: [0, N.face - F.t, 0] }), xf(K.cyl(T.bar / 2, HB - BACK), { p: [0, BACK, 0] }), xf(K.cyl(O.r, O.top - 8), { p: [0, HB + 8, 0] }),
    xf(K.box(D.rack.x1 - D.rack.x0, 10, D.rack.depth), { p: [282, 5, 0] }), xf(K.box(D.rack.x1 - D.rack.x0, 6, 60), { p: [282, 259, 0] }), ...Object.values(D.family).map((a) => xf(K.cyl(9, 240, { r2: 13 }), { p: [a.x, 66, 0] })), ...D.saddle.z.map((z) => xf(K.box(150, 60, 8), { p: [0, 30, z] })));

  // ---------------------------------------------------------------- 2. header with its window
  const H = header(n(128, 40)), hc = (g, mt, name) => cut(mesh(g, mt, name), CUT.pipe);
  m.part('Header', { zh: '主管段 NPS 8', step: 'form', tech: '展開圖上挖窗，再捲回圓管', explode: [0, 0, 0], note: '外皮、內皮、窗緣、端面拼成一個封閉實體；窗緣塗紅是解剖模型的慣例' }, hc(H.outer, paint, 'HeaderOuter'), hc(H.inner, inside, 'HeaderInner'), hc(H.edge, red, 'WindowEdge'), hc(H.hole, inside, 'BranchHole'), hc(H.ends, bright, 'WeldBevels'));
  { const pt = (s, z) => { const a = 13 * RAD + s / Ro, r = Ro + 0.15; return [-r * Math.cos(a), P.cy + r * Math.sin(a), z]; }, z0 = P.z0 + 18, out = ([x, y]) => [x, y - P.cy, 0];
    const shaft = facing(surface((u, v) => pt(K.lerp(-8, 8, u), z0 + 34 * v), 8, 2), out), tip = facing(surface((u, v) => { const s = K.lerp(-16, 16, u); return pt(s, z0 + 34 + v * 24 * (1 - Math.abs(s) / 16)); }, 17, 2), out);
    m.part('FlowArrow', { zh: '流向箭頭', step: 'detail', tech: '貼著圓管的曲面', explode: [0, 0, 0] }, mesh(merge(shaft, tip), mat.paint('#eceee8', { roughness: 0.6 }))); }

  // ---------------------------------------------------------------- 3. nozzle: set-on stub, branch weld, butt weld, welding neck flange
  const neckEnd = N.face - F.neckLen, ro = N.od / 2, ri = N.hole / 2, seg = n(72, 24);
  const stub = K.soften(K.orient(K.grid(range(seg, (i) => { const a = i / seg * TAU; return [[ri, 1.7, 1], [ro, 1.7 + ro - ri, 1], [ro, neckEnd - 6], [ri + 2, neckEnd - 2], [ri, neckEnd - 2]].map(([r, y, rel]) => [r * Math.cos(a), rel ? onHeader(r * Math.cos(a)) + y : y, r * Math.sin(a)]); }), { closeU: true, closeV: true })), 35);
  const branch = bead((a) => { const y = (r) => onHeader(r * Math.cos(a)); return [[ri, y(ri) + GAP], ...cap([ro + 7.5, y(ro + 7.5) + 0.05], [ro + 0.03, y(ro) + 10], 2), [ro + 0.03, y(ro) + 1.6 + ro - ri], [ri, y(ri) + 1.6]]; }, { ripples: 80, amp: 0.2, per: n(4, 3) });
  const butt = bead(() => [[ri, neckEnd - 1.9], [ri + 2, neckEnd - 1.9], [ro + 0.03, neckEnd - 5.9], ...cap([ro + 0.03, neckEnd - 7], [ro + 0.03, neckEnd + 5], 2, 1.5), [ro + 0.03, neckEnd + 3.9], [ri + 2, neckEnd - 0.1], [ri, neckEnd - 0.1]], { ripples: 72, amp: 0.2, per: n(4, 3) });
  const [rf, body] = split(xf(eng.flange({ nps: '1-1/2', cls: 300, type: 'wn', bore: N.hole, seg: n(96, 32) }), { r: [180, 0, 0], p: [0, N.face, 0] }), ([x, y, z]) => y > N.face - F.rfh - 0.05 && Math.hypot(x, z) < F.rf / 2 + 0.2);
  const Y0 = [0, 40, 0];
  m.part('Nozzle', { zh: '管嘴短管', step: 'form', tech: '迴轉面，底緣貼合主管', explode: Y0, note: '坐式開孔（set-on）：底緣依主管弧面切成馬鞍形並開 45° 坡口' }, cut(mesh(stub, paint), CUT.nozzle));
  m.part('NozzleWelds', { zh: '開孔銲道與對接銲道', step: 'detail', tech: '迴轉面＋魚鱗起伏', explode: Y0 }, cut(mesh(branch, paint), CUT.weld), cut(mesh(butt, paint), CUT.weld));
  m.part('NozzleFlange', { zh: '長頸對焊法蘭 1-1/2″ 300# RF', step: 'form', tech: '車削＋真實螺孔（eng.flange）', explode: Y0 }, cut(mesh(body, paint), CUT.nozzle), cut(mesh(rf, bright), CUT.nozzle));

  // ---------------------------------------------------------------- 4. spiral wound gasket: V-shaped plies of strip and graphite inside a centring ring
  const gy = N.face, plies = 9, ply = (G.winding - G.id) / 2 / plies, vee = (a, b, k) => [[a, gy + 0.1], [b, gy + 0.1], [b + k, gy + G.t / 2], [b, gy + G.t - 0.1], [a, gy + G.t - 0.1], [a + k, gy + G.t / 2], [a, gy + 0.1]];
  const wound = (odd) => merge(...range(plies).filter((i) => i % 2 === odd).map((i) => lathe(vee(G.id / 2 + i * ply, G.id / 2 + (i + 1) * ply - 0.02, 0.55), { seg: n(72, 24), crease: 10 }))), w0 = G.winding / 2 + 0.85, o0 = G.od / 2;
  const centring = lathe([[w0, gy + 0.35], [o0 - 0.4, gy + 0.35], [o0, gy + 0.75], [o0, gy + G.t - 0.75], [o0 - 0.4, gy + G.t - 0.35], [w0, gy + G.t - 0.35], [w0 + 0.45, gy + G.t / 2], [w0, gy + 0.35]], { seg: n(72, 24) });
  m.part('Gasket', { zh: '纏繞墊片', tech: '車削：V 形層層相間', explode: [0, 82, 0], note: '金屬帶與石墨帶相間纏繞；外環綠色是 316L 金屬帶的色碼（ASME B16.20）' }, cut(mesh(wound(0), bright), '#dfe4e8'), cut(mesh(wound(1), mat.rubber('#2a2c2f', { roughness: 0.6 })), '#24272b'), cut(mesh(centring, mat.paint('#2f8452', { roughness: 0.4 })), '#2f8452'));

  // ---------------------------------------------------------------- 5. the well: bar stock through the flange, full penetration weld
  const up = [0, 215, 0], q = T.root / 2, v = T.tip / 2, br = T.bar / 2, sg = n(64, 24);
  const fillet = range(9, (i) => { const a = i / 8 * Math.PI / 2; return [q + T.fillet - T.fillet * Math.cos(a), FACE - T.fillet + T.fillet * Math.sin(a)]; }).filter(([r]) => r < br - 0.05);
  const outer = [[0, TIP], [v - 1.4, TIP], ...range(5, (i) => { const a = (i + 1) / 5 * Math.PI / 2; return [v - 1.4 + 1.4 * Math.sin(a), TIP + 1.4 - 1.4 * Math.cos(a)]; }), ...divide([[v, TIP + 1.5], [q, FACE - T.fillet]], 7).slice(1), ...fillet.slice(1), [br, FACE - 0.06], [br, HUB - 18]];
  // two flats are milled on the hub for the back-up spanner
  const hubR = (y, a) => Math.min(y > HUB - 0.1 ? br - 1.1 : br, y < HUB - 17.9 ? 1e9 : (T.flats / 2 - (y > HUB - 0.1 ? 0.3 : 0)) / Math.max(1e-3, Math.abs(Math.cos(a)))), hs0 = n(96, 48), ringAt = (y, fn) => range(hs0, (j) => { const a = j / hs0 * TAU, r = fn(a); return [r * Math.cos(a), y, r * Math.sin(a)]; });
  const hub = K.soften(facing(K.grid([HUB - 18, HUB - 17.4, HUB - 1.2, HUB].map((y) => ringAt(y, (a) => hubR(y, a))), { closeV: true }), ([x, , z]) => [x, 0, z]), 30), mouth = facing(K.grid([ringAt(HUB, (a) => hubR(HUB, a)), ringAt(HUB, () => T.npt / 2 + 1)], { closeV: true }), () => [0, 1, 0]);
  const joints = [BACK, FACE, ...range(8, (i) => FACE - T.U * (i + 1) / 8)].map((y) => [0, y, 0]), flex = [], bendy = (g, mt, name, color) => { const s = K.skinned(g, mt, joints, name); flex.push(s.bones); return cut(s.mesh, color); };
  const bar = turned(merge(lathe(outer, { seg: sg }), hub, mouth, lathe(divide(wellBore(HUB, TIP + T.tipT), 9), { seg: n(40, 16) })));
  m.part('WellShank', { zh: '井身：棒材鑽孔、推拔', step: 'form', tech: '實體車削：外形與內孔一條輪廓走完', explode: up, note: '316L 棒材；內孔 Ø 6.6，118° 鑽尖，尖端厚 6.4 mm，根部 R3 圓角' }, bendy(bar, steel, 'Shank', CUT.well));

  const land = br + 1.4, open = land + (F.t / 2 - 1) * Math.tan(30 * RAD), fs = n(96, 32), od = F.od / 2, hs = range(4, (i) => { const a = (i + 0.5) * TAU / 4; return [F.bc / 2 * Math.cos(a), F.bc / 2 * Math.sin(a)]; });
  const serr = [[open, FACE], ...range(Math.round((F.rf / 2 - open - 3) / 1.05), (i) => { const r = open + 1.8 + i * 1.05; return [[r, FACE], [r + 0.52, FACE + 0.42]]; }).flat(), [F.rf / 2 - 0.7, FACE], [F.rf / 2, FACE + 0.6], [F.rf / 2, FACE + F.rfh]];
  const plate = (r0) => K.flat(K.circlePts(od - 1.2, fs), [...hs.map(([x, y]) => K.circlePts(F.hole / 2, 24, x, y)), K.circlePts(r0, fs)]), wall = lathe([[F.hole / 2, BACK], [F.hole / 2, FACE + F.rfh]], { seg: 24 });
  const disc = merge(xf(plate(open), { r: [-90, 0, 0], p: [0, BACK, 0] }), xf(plate(F.rf / 2), { r: [90, 0, 0], p: [0, FACE + F.rfh, 0] }), lathe([[od - 1.2, FACE + F.rfh], [od, FACE + F.rfh + 1.2]], { seg: fs }), lathe([[od, BACK - 1.2], [od - 1.2, BACK]], { seg: fs }), ...hs.map(([x, z]) => xf(wall.clone(), { p: [x, 0, z] })), lathe([[open, BACK], [land, FACE + F.t / 2 + 1], [land, FACE + F.t / 2 - 1], [open, FACE]], { seg: fs }));
  // the rim carries the stamped marking on the 150 degrees that face the viewer
  const rh = F.t - F.rfh - 2.4, mid = -125 * RAD, half = 75 * RAD, rim = (a0, arc) => { const g = lathe([[od, FACE + F.rfh + 1.2], [od, BACK - 1.2]], { seg: n(60, 16), arc, start: a0 }), t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getY(i), t.getX(i)); return g; };
  const marked = mat.steel({ color: '#ffffff', roughness: 0.42, ...stamps(['TW-101 SA-182 F316/316L 1-1/2-300 RF', 'U=270 BORE 6.6 HT 7K2154 B16.5'], half * 2 * od, rh, '#a9aeb3'), normalScale: V2(1) });
  m.part('WellFlange', { zh: '井用法蘭 F316', step: 'form', tech: '車削＋真實螺孔、雙面坡口', explode: up, note: '凸面有同心細紋；周緣打鋼印' }, cut(mesh(turned(disc, 40), forged), CUT.flange), cut(mesh(rim(mid + half, TAU - 2 * half), forged), CUT.flange), cut(mesh(turned(lathe(serr, { seg: fs, crease: 20 }), 40), bright, 'SerratedFace'), CUT.flange));
  m.part('RimStamp', { zh: '周緣鋼印', step: 'detail', tech: '貼圖＋法線：字母逐個微偏', explode: up, note: '位號、材質、等級、U 長、內孔、爐號（示意）' }, cut(mesh(rim(mid - half, 2 * half), marked), CUT.flange));
  const c = FACE + F.t / 2, weld = bead(() => [[br + GAP, FACE + 0.02], [open - GAP, FACE + 0.02], [land - GAP, c - 1], [land - GAP, c + 1], [open - GAP, BACK], ...cap([open + 2, BACK + 0.05], [br + GAP, BACK + 8.6], 3, 0.8)], { ripples: 70, amp: 0.17, per: n(5, 3) });
  const [straw, blue, silver, col] = ['#a98a55', '#66769a', '#a4a8ac', '#000000'].map((x) => new K.THREE.Color(x));
  K.tint(weld, ([x, y, z]) => { const e = K.clamp((Math.hypot(x, z) - br) / (open + 2 - br)); return y < BACK ? silver : col.copy(silver).lerp(straw, 0.5 * Math.abs(Math.sin(e * 3 * Math.PI)) ** 3 * (0.6 + 0.4 * e)).lerp(blue, 0.4 * K.smooth(0.7, 1, e)).clone(); });
  m.part('FullPenetrationWeld', { zh: '全滲透銲道', step: 'detail', tech: '迴轉面＋魚鱗起伏＋回火色', explode: up, note: '雙面坡口焊透，密封面一側車平；剖面檢視看得到橘色的銲道金屬' }, cut(mesh(weld, tig), CUT.weld));

  // ---------------------------------------------------------------- 6. studs and nuts
  const jm = N.face + G.t / 2, nut = eng.hexNut(B.af, B.d, B.d + 0.2, { seg: n(48, 24) }), stud = eng.thread({ d: B.d, L: B.len, pitch: 2.54, depth: 1.4, seg: n(18, 12) }), rest = (i) => (12 + i * 23) * RAD;
  m.part('Studs', { zh: '雙頭螺栓 3/4″ B7', tech: '螺旋面＋陣列', explode: [0, 132, 0] }, K.instances(stud, bolt, hs.map(([x, z]) => K.mat4({ p: [x, jm - B.len / 2, z] })), 'Studs'));
  m.part('NutsBottom', { zh: '下側螺帽 2H', tech: '六角面切圓錐', explode: [0, -30, 0] }, K.instances(nut, black, hs.map(([x, z], i) => K.mat4({ p: [x, N.face - F.t - B.d - 0.15, z], r: [0, 20 + i * 37, 0] })), 'NutsBottom'));
  const top = m.part('NutsTop', { zh: '上側螺帽 2H', tech: '六角面切圓錐', explode: [0, 272, 0] }), nuts = hs.map(([x, z], i) => { const o = mesh(nut, black, `Nut_${i}`); o.position.set(x, BACK + 0.15, z); o.rotation.y = rest(i); top.add(o); return o; });

  // ---------------------------------------------------------------- 7. measuring insert: sheathed RTD hanging from a terminal block, pressed down by two spring screws
  const iUp = [-150, 235, 110], rs = R.sheath / 2, s0 = TIP + T.tipT + 1.3, sTop = HB + 24, e0 = s0 + 1.6, e1 = e0 + 16;
  const tube = [[0, s0], [rs - 1.3, s0], [rs - 0.4, s0 + 0.4], [rs, s0 + 1.3], ...divide([[rs, s0 + 1.4], [rs, sTop]], 9).slice(1), [rs - 0.5, sTop], ...divide([[rs - 0.5, sTop - 0.1], [rs - 0.5, s0 + 1.2]], 9).slice(1), [0, s0 + 0.9]];
  const rod = (r, a, b, z = 0) => xf(lathe([[0, a], [r, a], ...divide([[r, a + 0.01], [r, b]], 9).slice(1), [0, b]], { seg: n(20, 8) }), { p: [0, 0, z] });
  const insert = m.part('Insert', { zh: '量測內插件 Pt100', tech: '車削：套管、氧化鎂、鉑元件同心', explode: iUp, note: '套管 Ø 6.0 配內孔 Ø 6.6；尖端頂到鑽尖，縮短熱阻。剖面看得到鉑電阻、導線與氧化鎂' });
  insert.add(bendy(turned(lathe(tube, { seg: n(28, 12) }), 24), mat.steel({ color: '#9aa1a7', roughness: 0.35 }), 'Sheath', CUT.sheath), bendy(rod(rs - 0.6, s0 + 1.1, sTop - 1), mat.paint('#efe6d2', { roughness: 0.9 }), 'MgO', CUT.mgo), bendy(rod(1.35, e0, e1), mat.paint('#b8452f', { roughness: 0.6 }), 'PtElement', '#c8402e'), ...[-1.1, 1.1].map((z, i) => bendy(rod(0.42, e1 + 0.2, sTop - 1.2, z), mat.copper(), `Conductor_${i}`, '#b5652f')));
  // terminal block (heights from the underside of the head): plate, ceramic, four clamps, wires from the sheath
  const Y = (y) => HB + y, sz = R.screws / 2, pr = R.plate / 2, clampAt = [[10, 6.5], [10, -6.5], [-10, 6.5], [-10, -6.5]], plug0 = (r, holes) => K.flat(K.circlePts(r, 48), holes.map(([x, y, h]) => K.circlePts(h, 16, x, y))), slab = (r, y0, y1, holes) => merge(xf(plug0(r, holes), { r: [-90, 0, 0], p: [0, y1, 0] }), xf(plug0(r, holes), { r: [90, 0, 0], p: [0, y0, 0] }), lathe([[r, y0], [r, y1]], { seg: 48 }), ...holes.map(([x, y, h]) => xf(lathe([[h, y1], [h, y0]], { seg: 16 }), { p: [x, 0, -y] })));
  const bores = [[0, 0, rs + 0.35], [0, sz, 2.2], [0, -sz, 2.2]], block = m.part('TerminalBlock', { zh: '端子座與彈簧螺絲', tech: '車削＋擠出', explode: iUp, note: '兩支螺絲間距 33 mm（DIN 43735）；彈簧把整支內插件往下壓，讓尖端貼住井底' });
  block.add(cut(mesh(slab(pr, Y(20), Y(21.2), bores), steel), CUT.sheath), cut(mesh(merge(slab(pr - 1.4, Y(21.3), Y(30), bores)), ceramic), CUT.ceramic),
    K.instances(merge(K.box(8.6, 7, 9.4, 0.7), xf(eng.capScrew(4, 2), { p: [0, 3.5, 0] })), brass, clampAt.map(([x, z]) => K.mat4({ p: [x, Y(33.6), z] })), 'Clamps'),
    ...clampAt.map(([x, z], i) => mesh(K.sweep([[x * 0.09, Y(24), z * 0.12], [x * 0.12, Y(33), z * 0.2], [x * 0.3, Y(39.5), z * 0.6], [x * 0.55, Y(36.5), z], [x * 0.7, Y(34), z]], { r: 0.75, seg: n(24, 10), ring: 7 }), mat.plastic(i < 2 ? '#b8302a' : '#e9e5da', { roughness: 0.5 }), `InsertWire_${i}`)));
  const screw = m.part('SpringScrews', { zh: '彈簧螺絲 M4', step: 'detail', tech: '車削＋掃掠', explode: iUp }), spring = K.sweep(range(n(110, 50), (i, k) => { const t = i / (k - 1), a = t * TAU * 4.5; return [3.2 * Math.cos(a), 7.4 * t, 3.2 * Math.sin(a)]; }), { r: 0.45, raw: true, ring: 7 });
  for (const z of [sz, -sz]) screw.add(cut(mesh(xf(merge(lathe([[0, Y(14)], [2, Y(14)], [2, Y(39)], [4.1, Y(39)], [4.1, Y(41)], [3.2, Y(42.4)], [0, Y(42.4)]], { seg: 24 })), { p: [0, 0, z] }), bright), '#8c979f'), cut(mesh(xf(spring.clone(), { p: [0, Y(30.9), z] }), mat.steel({ color: '#d2d6da', roughness: 0.2 })), '#2f6fb0'));

  // ---------------------------------------------------------------- 8. neck nipple and connection head
  const hUp = [0, 330, 0], male = nptRows(T.npt / 2 + 0.1, HUB, 8, 0.16).reverse(), nr = R.neck / 2, lowY = male[0][1] - 0.8;
  const neck = merge(lathe([[7, lowY], [male[0][0] - 0.3, lowY], ...male, [9.2, HUB + 0.6], [9.2, HUB + 3]], { seg: 48 }), lathe([[9.2, HUB + 3], [nr, HUB + 3]], { seg: 48 }), xf(hexSkin(R.hex, 12, nr), { p: [0, HUB + 3, 0] }), lathe([[nr, HUB + 15], [nr, Y(11)], [nr - 0.8, Y(11.8)], [7, Y(11.8)]], { seg: 48 }), lathe([[7, Y(11.8)], [7, lowY]], { seg: 32 }));
  m.part('Neck', { zh: '延長頸 1/2 NPT', tech: '車削＋六角', explode: [0, 268, 0], note: '讓接線盒離開保溫層與高溫法蘭' }, cut(mesh(turned(neck), steel), CUT.neck));
  const cy = (r0, r1, y0, y1) => (p) => Math.max(Math.hypot(p[0], p[2]) - K.lerp(r0, r1, K.clamp((p[1] - y0) / (y1 - y0))), y0 - p[1], p[1] - y1), cz = (r, z0, z1, y) => (p) => Math.max(Math.hypot(p[0], p[1] - y) - r, z0 - p[2], p[2] - z1), S = K.sdf;
  const shell = S.blend(1.5, S.blend(6, cy(O.r - 6, O.r - 0.6, 13, O.rim), cy(O.boss, O.boss, 0, 18), cz(O.glandR, -O.glandZ, 0, O.gland)), cy(O.r + 0.8, O.r + 0.8, O.rim - 4, O.rim), S.box([-O.hinge + 3.5, O.rim - 4.5, 0], [6, 4.5, 6], 2), S.box([O.hinge - 3.5, O.rim - 3.5, 9], [6.5, 3.5, 3], 1.5), S.box([O.hinge - 3.5, O.rim - 3.5, -9], [6.5, 3.5, 3], 1.5));
  const cavity = S.union(cy(O.r - 9, O.r - 4.4, 17, O.rim + 5), cy(nr + 0.15, nr + 0.15, -3, 12), cy(8, 8, 11, 20), cz(8, -O.glandZ - 5, -20, O.gland), cz(2.1, -100, 100, 0)), bosses = S.union(...[sz, -sz].map((z) => (p) => Math.max(Math.hypot(p[0], p[2] - z) - 4.2, 14 - p[1], p[1] - 19.7)));
  const bowl = K.boxUV(K.sdfMesh(S.union(S.cut(shell, S.union(cy(O.r - 9, O.r - 4.4, 17, O.rim + 5), cy(nr + 0.15, nr + 0.15, -3, 12), cy(8, 8, 11, 20), cz(8, -O.glandZ - 5, -20, O.gland))), S.cut(bosses, S.union(...[sz, -sz].map((z) => (p) => Math.hypot(p[0], p[2] - z) - 2.15)))), [[-O.hinge - 8, O.hinge + 6], [-3, O.rim + 3], [-O.glandZ - 3, O.r + 5]], detail < 0.8 ? 1.9 : 1.15), 60);
  const head = m.part('HeadBody', { zh: '接線盒本體', step: 'form', tech: '距離場：碗、頸座、格蘭座融成一體', explode: hUp, note: '鋁鑄件噴漆；腔底兩個凸台鎖內插件' }, cut(mesh(xf(bowl, { p: [0, HB, 0] }), cast), CUT.head));
  head.add(mesh(xf(K.cyl(2, 25, { seg: 16 }), { r: [90, 0, 0], p: [O.hinge, Y(O.rim), -12.5] }), steel, 'HingePin'));
  // cover on its hinge; the origin of the part is the hinge axis
  const lr = O.lidR, dome = lathe([[lr - 3.4, 0.5], [lr - 0.5, 0.5], [lr, 1.1], [lr, 9], ...range(7, (i) => { const a = (i + 1) / 7 * Math.PI / 2; return [lr - 12 + 12 * Math.cos(a), 9 + 11.6 * Math.sin(a)]; }), [14, O.top - O.rim - 0.3], [0, O.top - O.rim]], { seg: n(80, 32) }), under = lathe([[0, 18.6], [24, 18], [lr - 7, 14], [lr - 3.4, 7], [lr - 3.4, 0.5]], { seg: n(80, 32) });
  const lid = m.part('HeadLid', { zh: '掀蓋', step: 'form', tech: '車削＋絞鏈耳', explode: [40, 410, 0], at: [O.hinge, Y(O.rim), 0], note: '一支不脫落螺絲；蓋內有 O 環' });
  lid.add(cut(mesh(xf(K.boxUV(merge(dome, under), 60), { p: [-O.hinge, 0, 0] }), cast), CUT.head), mesh(merge(xf(K.box(11, 9, 11, 2), { p: [-2, 4, 0] }), xf(K.box(13, 11.5, 13, 3), { p: [-2 * O.hinge + 2.5, 6.4, 0] })), cast), mesh(xf(K.torus(lr - 5.2, 1.5, { seg: 64, ring: 8 }), { r: [90, 0, 0], p: [-O.hinge, 1.2, 0] }), rubber, 'ORing'));
  const captive = mesh(merge(lathe([[0, -7], [2, -7], [2, 0], [4.2, 0], [4.2, 2.6], [3.6, 3.2], [0, 3.2]], { seg: 24 })), bright, 'CaptiveScrew'), slot = mesh(xf(K.box(8.6, 1, 1.2), { p: [0, 3, 0] }), black); const captiveG = group(captive, slot); captiveG.name = 'CaptiveScrewG'; captiveG.position.set(-2 * O.hinge, 12.2, 0); lid.add(captiveG);
  // gland, field cable and the loop wires that end in the clamps; they swing back when the insert has to come out
  const field = m.part('FieldWires', { zh: '現場電纜芯線', step: 'detail', tech: '掃掠', explode: hUp, at: [0, Y(O.gland), -30] });
  [[-10, -6.5, '#2b5fa8'], [-10, 6.5, '#e9e5da'], [10, -6.5, '#b8302a']].forEach(([x, z, color], i) => field.add(mesh(K.sweep([[x * 0.12, 0, -4], [x * 0.3, 3, 4], [x * 1.35, 9 + i * 0.4, 14 + z * 0.3], [x * 1.62, 10, 28 + z], [x * 1.42, 8.4, 30 + z]], { r: 1.0, seg: n(30, 12), ring: 8 }), mat.plastic(color, { roughness: 0.5 }), `FieldWire_${i}`)));
  const gb = 4.35, ringOf = (rows) => lathe([...rows, rows[0]], { seg: 32 });
  const out = { r: [-90, 0, 0], p: [0, Y(O.gland), -O.glandZ - 0.2] }, glandBody = merge(eng.hexNut(26, 9, 2 * gb), ringOf([[gb, 9.1], [11.4, 9.1], [11.8, 9.6], [11.8, 11.4], [11.4, 11.9], [gb, 11.9]]), xf(eng.hexNut(25, 13, 14.6), { p: [0, 12, 0] }), ringOf([[7.4, 25.1], [10.4, 25.1], [8.6, 29], [6.2, 30.8], [gb, 30.8], [gb, 28.6]]), ringOf([[gb, -12], [7.9, -12], [7.9, -0.1], [gb, -0.1]]));
  m.part('GlandAndCable', { zh: '電纜格蘭 M20 與電纜', tech: '六角＋車削（真的穿孔）＋掃掠', explode: [0, 330, -70] }, cut(mesh(xf(glandBody, out), bright), '#b9c2c9'), cut(mesh(xf(ringOf([[gb, 12.2], [7.1, 12.2], [7.1, 24.8], [gb, 24.8]]), out), rubber), '#2a2c30'), cut(mesh(K.sweep([[0, Y(O.gland), -33], [0, Y(O.gland), -52], ...O.cable.map(([x, y, z]) => [x, Y(y), z])], { r: 4, seg: n(56, 18), ring: 14 }), mat.rubber('#26282b', { roughness: 0.7 })), '#6a7076'));

  // ---------------------------------------------------------------- 9. plug on its chain
  const az = D.chain.az * RAD, at3 = ([r, y]) => [r * Math.sin(az), y, r * Math.cos(az)], path = K.even(K.spline(D.chain.path.map(at3)).points(200), 30), link = K.sweep(range(20, (i) => { const a = i / 20 * TAU; return [1.75 * Math.cos(a), (Math.sin(a) > 0 ? 1.15 : -1.15) + 1.75 * Math.sin(a), 0]; }), { r: 0.62, closed: true, raw: true, ring: 6 });
  const links = path.slice(0, -1).map((p, i) => { const e = path[i + 1], o = K.aim(e.map((x, k) => x - p[k]), [Math.cos(az), 0.02, -Math.sin(az)]).multiply(new K.THREE.Quaternion().setFromAxisAngle(new K.THREE.Vector3(0, 1, 0), i % 2 ? 0.9 : -0.68)); return K.mat4({ p: p.map((x, k) => (x + e[k]) / 2), q: o }); });
  const hang = at3(D.chain.path.at(-1)), pl = D.chain.plugLen, plug = merge(xf(eng.hexNut(20.6, 9), { p: [0, -10, 0] }), lathe([[0, -pl], [8, -pl], [8.4, -pl + 0.9]], { seg: n(40, 16) }), xf(helix(8.4 + NPT.h, pl - 10.9, { pitch: NPT.p, h: NPT.h, taper: NPT.taper, seg: n(40, 16) }), { p: [0, -pl + 0.9, 0] }), K.sweep(range(16, (i) => [2.6 * Math.cos(i / 16 * TAU), 1 + 2.6 * Math.sin(i / 16 * TAU), 0]), { r: 0.8, closed: true, raw: true, ring: 8 }));
  m.part('PlugAndChain', { zh: '保護螺塞與鏈條', step: 'detail', tech: '環節陣列＋螺旋面', explode: up, note: '內插件抽出不用時旋上螺塞，防止雜物與水進入內孔' }, K.instances(link, brass, links, 'Chain'), mesh(K.sweep(range(40, (i) => [(br + 0.9) * Math.cos(i / 40 * TAU), D.chain.path[0][1], (br + 0.9) * Math.sin(i / 40 * TAU)]), { r: 0.9, closed: true, raw: true, ring: 8 }), brass, 'NeckRing'), cut(mesh(xf(plug, { p: [hang[0], D.chain.plugTop - 1, hang[2]] }), brass, 'Plug'), '#c89c48'));

  // ---------------------------------------------------------------- 10. pipe stand with the wake frequency readout
  const Q = D.saddle, a0 = -90 - Q.reach, a1 = -90 + Q.reach, yoke = (r) => range(25, (i) => { const a = K.lerp(a1, a0, i / 24) * RAD; return [r * Math.cos(a), P.cy + r * Math.sin(a)]; }), web = K.extrude([[-70, Q.foot[2]], [70, Q.foot[2]], ...yoke(Ro + 3.2)], Q.t, { bevel: 0.8 });
  const pad = K.extrude([...yoke(Ro + 3.1).reverse(), ...yoke(Ro + 0.1)], Q.t + 8, { bevel: 0.5 }), foot = K.box(Q.foot[0], Q.foot[2], Q.foot[1], 1.6), rib = K.extrude([[-19, 0], [2, 0], [2, 24], [-3, 24]], 7, { bevel: 0.6 }), pw = D.panel;
  const stand = merge(...Q.z.flatMap((z) => [xf(web.clone(), { p: [0, 0, z] }), xf(foot.clone(), { p: [0, Q.foot[2] / 2, z] }), ...[-46, 46].map((x) => xf(rib.clone(), { r: [0, -90, 0], p: [x, Q.foot[2] - 0.2, z - 4] }))]), ...[-60, 60].map((x) => xf(K.cyl(4.5, Q.z[1] - Q.z[0]), { r: [90, 0, 0], p: [x, 20, Q.z[0]] })), ...[-44, 44].map((d) => xf(K.box(16, 14, 12, 1.2), { p: [-68, 20, pw.zc + d] })));
  m.part('Stand', { zh: '管架', tech: '擠出', explode: [0, -70, 0] }, mesh(K.boxUV(stand, 60), rack), mesh(merge(...Q.z.map((z) => xf(pad.clone(), { p: [0, 0, z] }))), rubber), K.instances(eng.capScrew(6, 5), steel, Q.z.flatMap((z) => [-72, 72].flatMap((x) => [-12, 12].map((d) => K.mat4({ p: [x, Q.foot[2] + 0.1, z + d] })))), 'FootScrews'));
  const od1 = (s) => K.lerp(T.root, T.tip, s), fn = Math.round(firstMode(od1)), vMax = Math.round(1.3 * fn * T.tip / 1000 / ST), gauge = readout({ w: pw.w - 8, h: pw.h - 8, fn, vMax });
  const glass = K.extrude(K.rrect(pw.w - 8, pw.h - 8, 1), 0.6), gp = glass.attributes.position, gt = glass.attributes.uv; for (let i = 0; i < gp.count; i++) gt.setXY(i, gp.getX(i) / (pw.w - 8) + 0.5, gp.getY(i) / (pw.h - 8) + 0.5);
  m.part('WakePanel', { zh: '渦頻核算顯示板', step: 'detail', tech: '畫布貼圖，隨流速重畫', explode: [-60, -70, 0], note: `由本模型的外形算出：第一固有頻率約 ${fn} Hz（理想固定端），渦頻取 St = 0.22` }, mesh(xf(K.extrude(K.rrect(pw.w, pw.h, 3), 6, { bevel: 0.8 }), { r: [0, -90, 0], p: [pw.x + 3, pw.y, pw.zc] }), mat.plastic('#c9cdcf', { roughness: 0.45 })), mesh(xf(glass, { r: [0, -90, 0], p: [pw.x - 0.2, pw.y, pw.zc] }), mat.plastic('#ffffff', { map: gauge.map, emissive: '#ffffff', emissiveMap: gauge.map, emissiveIntensity: 0.55, roughness: 0.3 }), 'Screen'));

  // ---------------------------------------------------------------- 11. the family rack
  const wells = family({ m, n, steel, rack, rubber, cutColor: CUT.well });

  // ---------------------------------------------------------------- 12. flow: velocity arrows upstream, vortices downstream
  const blueGlass = mat.pane('#7fd0ef', { opacity: 0.6, roughness: 0.25, emissive: '#2a8fb8', emissiveIntensity: 0.4 }), flow = m.part('FlowMarks', { zh: '流速箭頭與渦流（示意）', step: 'detail', tech: '捲曲面＋節點動畫', explode: [0, 0, 0], note: '通流或播放「渦流振動」時才出現；渦流在桿身兩側交替脫落' });
  const profile = [-72, -38, 0, 38, 72].map((h) => { const s = mesh(xf(K.cyl(1.7, 1, { seg: 12 }), { r: [90, 0, 0] }), blueGlass), t = mesh(xf(lathe([[0, 0], [4.6, 0], [0, 12]], { seg: 16 }), { r: [90, 0, 0] }), blueGlass), g = group(s, t); g.name = `Velocity_${h}`; g.position.set(0, P.cy + h, -112); g.scale.setScalar(0.001); flow.add(g); return { g, s, t, k: (1 - (Math.abs(h) / 101) ** 2) ** (1 / 5) }; });
  const spiral = K.sweep(range(n(34, 16), (i, k) => { const t = i / (k - 1), a = t * TAU * 1.75, r = 1.5 + 11 * t; return [r * Math.cos(a), 0, r * Math.sin(a)]; }), { r: 1.05, seg: n(34, 14), ring: 5 }), roll = merge(...[-30, -10, 10, 30].map((y) => xf(spiral.clone(), { p: [0, y, 0] })), xf(K.cyl(0.8, 72, { seg: 8 }), { p: [0, -36, 0] })), rolls = range(8, (i) => { const g = mesh(i % 2 ? K.mirrorX(roll) : roll, blueGlass, `Vortex_${i}`); g.scale.setScalar(0.001); g.position.set(0, TIP + 46, 0); flow.add(g); return g; });
  for (const g of [...rolls, ...profile.flatMap((p) => [p.s, p.t])]) g.userData.noShadow = true;
  /** Vortex street after cyc shedding cycles: one roll from each side per cycle, gone after 2.2 cycles. */
  const street = (cyc, strength = 1) => rolls.forEach((g, i) => { const age = (((cyc - i / 2) % 4) + 4) % 4 / 2.2, side = i % 2 ? -1 : 1; if (age >= 1 || strength < 0.02) { g.scale.setScalar(0.001); g.position.set(side * 12, TIP + 46, 10); g.rotation.y = 0; return; } const k = Math.max(0.001, Math.sin(Math.PI * Math.min(1, age * 1.02)) ** 0.6 * strength); g.scale.set(k * (0.7 + 0.5 * age), k, k * (0.7 + 0.5 * age)); g.position.set(side * (12 + 9 * age), TIP + 46, 10 + 112 * age); g.rotation.y = side * age * TAU * 1.2; });
  street(0, 0);
  const arrows = (speed) => profile.forEach(({ g, s, t, k }) => { const L = 84 * speed * k; g.scale.setScalar(speed > 0.02 ? 1 : 0.001); s.scale.z = Math.max(0.1, L); t.position.z = L; });
  arrows(0);
  // first bending mode of a cantilever, shared out over the joints: dx across the flow, dz along it (mm at the tip)
  const beta = 1.8751, sig = 0.7341, slope = (s) => { const x = beta * s; return beta * (Math.sinh(x) + Math.sin(x) - sig * (Math.cosh(x) - Math.cos(x))) / 2; }, mids = joints.map((_, i) => (i ? slope(Math.min(1, (i - 0.5) / 8)) : 0)), turn = mids.map((s, i) => (i ? s - mids[i - 1] : 0));
  const bend = (dx, dz = 0) => { for (const bones of flex) bones.forEach((b, i) => { b.rotation.z = dx / T.U * turn[i]; b.rotation.x = -dz / T.U * turn[i]; }); };

  // ---------------------------------------------------------------- motions and controls
  m.motion('Wake', { zh: '渦流振動（誇大顯示）', period: 4, trigger: 'FlowArrow', hint: '尖端位移放大數百倍、頻率放慢數百倍' }, (t) => { bend(13 * Math.sin(TAU * t)); street(t); });

  const inner = (k) => m.parts.find((p) => p.name === k).inner, base = new Map(), liftBy = (o, y) => { if (!base.has(o)) base.set(o, o.position.y); o.position.y = base.get(o) + y; };
  const wellGroup = ['WellShank', 'WellFlange', 'RimStamp', 'FullPenetrationWeld', 'Neck', 'HeadBody', 'HeadLid', 'GlandAndCable', 'FieldWires', 'PlugAndChain'].map(inner), insertGroup = ['Insert', 'TerminalBlock', 'SpringScrews'].map(inner), lidPart = inner('HeadLid'), wires = inner('FieldWires');
  // nuts are set down behind the wells, on the base of the rack
  const LIFT = 290, OUT = 402, tracks = hs.map(([x, z], i) => K.spline([[x, BACK + 24.2, z], [x * 1.9, BACK + 60, z * 2.1], [70 + i * 30, BACK + 90, z > 0 ? 120 : -110], [210 + i * 30, 400, z > 0 ? 60 : -100], [206 + i * 42, 320, -86], [206 + i * 42, 90, -84], [206 + i * 42, 16, -44], [206 + i * 42, D.rack.base + 0.1, -26]]));
  /** One place that turns the state of all controls into positions, so that they never disagree. */
  const place = (s) => {
    const y = LIFT * K.smooth(0, 1, s.Well), out = K.smooth(0, 1, s.Insert);
    for (const o of wellGroup) liftBy(o, y); for (const o of insertGroup) liftBy(o, y + OUT * K.smooth(0.12, 1, out) + 3 * K.smooth(0, 0.1, out)); wires.rotation.x = -78 * RAD * K.smooth(0, 0.12, out);
    lidPart.rotation.z = -118 * RAD * K.smooth(0.3, 1, s.Lid); captiveG.position.y = 12.2 + 5 * K.smooth(0, 0.28, s.Lid); captiveG.rotation.y = K.smooth(0, 0.28, s.Lid) * TAU * 3;
    nuts.forEach((o, i) => { const u = K.clamp(s.Nuts * 1.45 - i * 0.15), off = K.smooth(0, 0.42, u); if (u <= 0.42) { o.position.set(hs[i][0], BACK + 0.15 + 24.05 * off, hs[i][1]); o.rotation.y = rest(i) + 24.05 * off / 2.54 * TAU; } else { const e = K.smooth(0.42, 1, u); o.position.set(...tracks[i](e)); o.rotation.y = rest(i) + 24.05 / 2.54 * TAU + e * 2; } }); // 2.54 mm rise per turn: 10 threads per inch
  };
  let shown = -1; const show = (k) => { if (Math.abs(k - shown) > 0.002) { shown = k; gauge.draw(k * vMax); } };
  const works = (name, opts, extra = null) => m.control(name, opts, (k, s) => { const now = { Flow: 0, Lid: 0, Insert: 0, Nuts: 0, Well: 0, ...s, [name]: k }; place(now); extra?.(k); });
  works('Flow', { zh: '流速', part: ['FlowArrow', 'WakePanel'], kind: 'slide', time: 2, when: (s) => s.Nuts < 0.02 && s.Well < 0.02, why: '法蘭還開著，先把測溫井裝回去並鎖緊螺帽', hint: '看顯示板：渦頻接近固有頻率時桿身會共振', sound: 'slide' }, (k) => { arrows(k); street(1.3, K.smooth(0.01, 0.12, k)); show(k); }); // the wake stands still here, the live loop makes it run
  works('Lid', { zh: '接線盒蓋', part: 'HeadLid', kind: 'toggle', time: 1.6, when: (s) => s.Insert < 0.02, why: '內插件還在外面，先插回去', names: ['打開', '蓋上'], sound: 'ratchet', sound2: 'clack' });
  works('Insert', { zh: '抽出內插件（不必停車）', part: ['Insert', 'TerminalBlock', 'SpringScrews'], kind: 'slide', time: 2, when: (s) => s.Lid > 0.98, why: '先打開接線盒蓋', hint: '管內有流體也能換感測元件，這就是裝測溫井的理由', sound: 'slide' });
  works('Nuts', { zh: '上側四個螺帽', part: 'NutsTop', kind: 'toggle', time: 4.5, when: (s) => s.Flow < 0.02 && s.Well < 0.02, why: '要先停流洩壓，而且測溫井要在位', names: ['鬆開取下', '裝回鎖緊'], sound: 'ratchet', sound2: 'clack' });
  works('Well', { zh: '抽出整支測溫井', part: ['WellFlange', 'WellShank', 'RimStamp', 'FullPenetrationWeld'], kind: 'slide', time: 2.4, when: (s) => s.Nuts > 0.98, why: '四個螺帽還鎖著', hint: '井身是承壓件：抽出前必須停車洩壓', sound: 'slide' });
  m.control('Pick', { zh: '從架上取一支看', part: ['Threaded', 'SocketWeld', 'VanStone', 'Straked'], kind: 'step', steps: 5, time: 1.4, hint: '螺紋 → 承插焊 → 凡斯通 → 螺旋翼 → 全部放回', sound: 'click' }, (k) => { const p = ((k % 5) + 5) % 5; wells.forEach((o, i) => { const e = K.smooth(0, 1, Math.max(0, 1 - Math.abs(p - i - 1))); o.position.y = 236 * e; o.rotation.y = e * TAU * 0.5; }); });

  // live: shedding frequency follows the slider; in-line resonance near half the natural frequency, transverse resonance near one
  let cyc = 0, along = 0, on = false;
  m.play({ zh: '拉動「流速」：f_s = 0.22·V／尖徑。約 0.5 倍固有頻率時沿流向振動，接近 1 倍時橫向共振' }, (dt, { values }) => {
    const V = values.Flow * vMax, r = ST * V / (T.tip / 1000) / fn; show(values.Flow);
    if (values.Flow < 0.01) { if (on) { bend(0); street(0, 0); on = false; } return; } on = true;
    const near = (x, c0, w) => 1 / Math.sqrt(1 + ((x - c0) / w) ** 2), lock = r > 0.85 && r < 1.12 ? 1 : r; // within the lock-in band the wake follows the shank
    cyc = (cyc + dt * (0.3 + 1.3 * r)) % 4; along = (along + 2 * dt * (0.3 + 1.3 * r)) % 1; bend(13.5 * near(lock, 1, 0.05) * Math.sin(TAU * cyc), 5 * near(r, 0.5, 0.025) * Math.sin(TAU * along)); street(cyc, K.smooth(0.01, 0.12, values.Flow));
  });
  return m;
}

/** The panel's picture: numbers and a bar with the zones of the frequency check. */
function readout({ w, h, fn, vMax }) {
  const px = 12, k = h * px / 264, X = w * px / k, Y = 264, cv = K.canvas(w * px, h * px, () => {}), g = cv.getContext('2d'), map = K.texture(cv, { color: true, wrap: false }), sans = '"Noto Sans CJK TC", "Noto Sans TC", sans-serif', zones = [[0, 0.4, '#2f9e63'], [0.4, 0.6, '#d9902f'], [0.6, 0.8, '#b9b13a'], [0.8, 1.3, '#c8402e']];
  const draw = (V) => {
    g.setTransform(k, 0, 0, k, 0, 0); const fs = ST * V / (T.tip / 1000), r = fs / fn, bar = (x) => 40 + (X - 80) * Math.min(1.3, x) / 1.3; g.fillStyle = '#16222b'; g.fillRect(0, 0, X, Y); g.textBaseline = 'middle';
    g.fillStyle = '#e9f1f3'; g.textAlign = 'left'; g.font = `700 56px ${sans}`; g.fillText(`流速 ${V.toFixed(1)} m/s`, 40, 46); g.textAlign = 'right'; g.fillText(`渦頻／固有頻率 ${r.toFixed(2)}`, X - 40, 46);
    for (const [a, b, color] of zones) { g.fillStyle = color; g.fillRect(bar(a), 100, bar(b) - bar(a) - 4, 40); } g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(bar(r), 104); g.lineTo(bar(r) - 18, 78); g.lineTo(bar(r) + 18, 78); g.fill(); g.fillRect(bar(r) - 3, 96, 6, 48);
    g.font = `500 30px ${sans}`; g.fillStyle = '#9fb3bd'; g.textAlign = 'center'; for (const x of [0.4, 0.6, 0.8]) g.fillText(x.toFixed(1), bar(x), 164);
    const say = V < 0.05 ? ['停流', '#9fb3bd'] : r < 0.4 ? ['合格：遠離共振', '#6fe0a0'] : r < 0.6 ? ['沿流向共振區：需核算', '#ffc06a'] : r <= 0.8 ? ['未超過 0.8，沿流向應力要通過', '#e8e07a'] : ['超過 0.8：不可用', '#ff8f7c'];
    g.textAlign = 'left'; g.font = `600 44px ${sans}`; g.fillStyle = say[1]; g.fillText(say[0], 40, 218); g.textAlign = 'right'; g.fillStyle = '#cfdbe0'; g.font = `500 38px ${sans}`; g.fillText(`${fs.toFixed(0)}／${fn} Hz`, X - 40, 218); map.needsUpdate = true;
  };
  draw(0); return { map, draw };
}
