// 孔板流量計組: B16.36 flange pair, four interchangeable orifice plates, root valves, differential gauge, skid.
// Pipe axis along x at height D.axis; flow towards +x. Built once for the downstream (+x) side; the upstream side is the same part turned 180 degrees.
import * as K from '../../kit/index.js';
import sheet, { D, faceX, backX, hubEnd, hubLine, WELD, opening } from './sheet.js';
import { alongX, facing, plateFace, drum, holeWall, turnHex, hexRows, nipple, arcSlab, stamp, rings } from './machine.js';
import { streamPoint, speed, clock, eddy, hasEddy, dp, RANGE } from './flow.js';
import { rootValve } from './valve.js';
const { mat, mesh, group, xf, merge, lathe, grid, range, eng, smooth, lerp, clamp, TAU, RAD, THREE } = K;

const F = D.flange, P = D.plate, G = D.gasket, V = D.valve, U = D.gauge, R = D.rack, S = D.saddle, A = D.axis;
const PITCH = 2.54, OPEN = 5, CONTACT = 2 * (faceX + F.rise) + D.jack.tip - faceX - F.rise; // jack thread 3/4-10; half gap when open (shown generously); travel until the tip meets the other flange
const SIDES = [['U', -1, '上游'], ['D', 1, '下游']], side = (g, s) => (s > 0 ? g : xf(g.clone(), { r: [0, 180, 0] }));

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b);
  const cut = (o, color) => { o.traverse((q) => { if (q.isMesh) q.userData.cut = color; }); return o; }; // flat colour of the cut face

  // ================================================================ materials
  const ringMap = rings(1024, 170, 0.45), faced = (color, o = {}) => mat.metal(color, { roughness: 0.36, normalMap: ringMap, normalScale: new THREE.Vector2(0.2, 0.2), ...o });
  const rough = (o) => ({ normalMap: K.bump('rough', { size: 256, strength: 0.7, repeat: [2, 2] }, 21, 16, 4), normalScale: new THREE.Vector2(0.5, 0.5), ...o });
  const machined = faced('#aeb5bb'), bored = mat.metal('#8d959c', { roughness: 0.42 }), forged = mat.metal('#71787f', rough({ roughness: 0.56, metalness: 0.9 }));
  const valveMetal = mat.metal('#7c848b', rough({ roughness: 0.52, metalness: 0.9 })), bonnetMetal = valveMetal.clone(), weldMetal = mat.metal('#8b8f95', { roughness: 0.34 });
  const stainless = mat.metal('#d3d8db', { roughness: 0.26 }), plateMetal = faced('#d4dade', { roughness: 0.27 }), brass = mat.brass({ color: '#c79a4a', roughness: 0.34 });
  const b7 = mat.metal('#4d5257', { roughness: 0.46, metalness: 0.92 }), h2 = mat.metal('#5b6066', { roughness: 0.4, metalness: 0.92 }), black = mat.lacquer('#23282d', { roughness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.25 });
  const stand = mat.lacquer('#3f474f', rough({ roughness: 0.6, clearcoat: 0.5, clearcoatRoughness: 0.35, normalScale: new THREE.Vector2(0.18, 0.18) })), rubber = mat.rubber('#202225'), graphite = mat.rubber('#2a2c2f', { roughness: 0.7 }), green = mat.paint('#2f8f5b', { roughness: 0.45 });
  const CUT = { U: '#a9c0d4', D: '#93aec6', pipe: '#dcc27a', weld: '#4f5a66', plate: '#c4452f', valve: '#9fb0a6', bonnet: '#c3cfc6', trim: '#d8b45e', fit: '#d5dbdf', nipple: '#7f93a6', block: '#b7c4ce', stand: '#59636c' };

  // ================================================================ rough masses
  m.block(...SIDES.flatMap(([, s]) => [side(alongX(K.cyl(D.pipe.od / 2, D.pipe.end - 90), 90), s), side(alongX(K.cyl(F.od / 2, F.t), faceX), s), side(alongX(K.cyl(F.hub / 2, 58, { r2: D.pipe.od / 2 }), backX), s), side(alongX(K.cyl(V.wheelR, 10), D.tap.x + V.wheel - 5).translate(0, V.y, 0), s), side(alongX(K.cyl(18, 90), D.tap.x).translate(0, V.y, 0), s), xf(K.cyl(16, 200), { p: [s * D.tap.x, 120, 0] }), xf(K.box(S.w, 90, 110), { p: [s * S.x, -100, 0] })].map((g) => g.translate(0, A, 0))),
    ...[-1, 1].map((k) => xf(K.box(2 * D.rail.x, D.rail.s, D.rail.s), { p: [0, D.rail.y + D.rail.s / 2, k * D.rail.z] })), xf(K.box(U.w, U.y1 - U.y0, U.d), { p: [0, A + (U.y0 + U.y1) / 2, 0] }), xf(K.cyl(U.r, U.z1 - U.z0), { r: [90, 0, 0], p: [0, A + U.y, U.z0] }), ...[1, 2, 3].map((k) => xf(K.cyl(P.od / 2, 3), { r: [90, 0, 0], p: [R.x, R.y, R.z + R.step * k] })));

  // ================================================================ 1. orifice flanges: one skin, real tap holes, real bolt holes
  const X = faceX, od = F.od / 2, ro = od - 1.2, bore = D.pipe.id / 2, seg = n(80, 32), T = F.t, uc = D.tap.x, boltAt = range(F.n, (i) => (i + 0.5) / F.n * TAU);
  const holesZY = boltAt.map((f) => K.circlePts(F.hole / 2, 24, F.bc / 2 * Math.sin(f), F.bc / 2 * Math.cos(f))), jackZY = K.circlePts(D.jack.d / 2 + 0.2, 24, -F.bc / 2, 0), ringZY = (r) => K.circlePts(r, seg);
  const grooves = n(12, 6), face = lathe([[bore, 0], ...range(grooves, (i) => { const r = bore + 2 + (F.rf / 2 - bore - 4) * i / grooves, w = (F.rf / 2 - bore - 4) / grooves; return [[r, 0], [r + w * 0.55, 0.32]]; }).flat(), [F.rf / 2 - 1.2, 0], [F.rf / 2, 0.8], [F.rf / 2, F.rise]], { seg, crease: 12 });
  const rim = drum(od, X + 3.2, X + T - 1.2, { xc: uc, hole: 10.9, n: seg }), inside = drum(bore, X, X + 44, { xc: uc, hole: D.tap.bore / 2, sign: -1, n: seg });
  const mach = merge(alongX(face, X), alongX(lathe([[ro, F.rise], [od, 3.2]], { seg }), X), alongX(lathe([[od, T - 1.2], [ro, T]], { seg }), X), plateFace(X + F.rise, -1, ringZY(ro), [...holesZY, jackZY, ringZY(F.rf / 2)]), plateFace(X + T, 1, ringZY(ro), [...holesZY, jackZY, ringZY(hubLine()[0][0])]));
  const walls = merge(...boltAt.map((f) => alongX(lathe([[F.hole / 2, T], [F.hole / 2, F.rise]], { seg: 24 }), X).translate(0, F.bc / 2 * Math.cos(f), F.bc / 2 * Math.sin(f))), alongX(lathe([[D.jack.d / 2 + 0.2, T], [D.jack.d / 2 + 0.2, F.rise]], { seg: 24 }), X).translate(0, 0, -F.bc / 2),
    ...[0, Math.PI].map((c) => merge(holeWall(c, uc, rim.thetas, [[od, 10.9], [od - 1.2, 10.72], [105, 10.02], [101.5, D.tap.bore / 2 + 0.02], [90, D.tap.bore / 2]]), holeWall(c, uc, inside.thetas, [[bore, D.tap.bore / 2], [70, D.tap.bore / 2], [90, D.tap.bore / 2]]))),
    inside.geo, alongX(lathe([[bore, F.len], [bore, 44]], { seg }), X));
  const hub = alongX(lathe([...hubLine(), [bore + WELD.land, F.len], [bore, F.len]], { seg }), X); K.boxUV(hub, 60);
  // rim: fine turning lines, marking hard-stamped as B16.36 asks (size, class, standard, schedule, material, heat)
  const mark = stamp(4096, 176, (g, W, H) => { g.font = '700 38px Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center'; for (const f of [62, -62]) { g.fillText('4   300   B16.36   RF   S40', (f / 360 + 1) % 1 * W, H * 0.68); g.fillText('A105N    HT 7K42    ID 102.26', (f / 360 + 1) % 1 * W, H * 0.28); } }, { depth: 2.4, blur: 1.1, ink: '#565d63', grain: (x, y) => 0.06 * Math.sin(y * 1.9) + 0.04 * Math.sin(y * 0.83 + 1) });
  const rimMetal = mat.metal('#b3bac0', { roughness: 0.34, map: mark.map, normalMap: mark.normalMap, normalScale: new THREE.Vector2(0.7, 0.7) });
  const parts = { U: [], D: [] }; // everything that moves away with its own flange when the joint opens
  const add = (key, p) => { parts[key].push([p, p.position.x]); return p; };
  for (const [key, s, zh] of SIDES) add(key, m.part(`Flange${key}`, { zh: `${zh}孔板法蘭`, step: 'form', tech: '車削＋徑向鑽孔接合', at: [0, A, 0], explode: [s * 120, 0, 0], note: 'ASME B16.36 Class 300 焊頸：厚 38.1 mm，比 B16.5 的 31.8 mm 厚，才有肉鑽 1/2 NPT 取壓孔。取壓孔中心距孔板面 25.4 mm' },
    cut(group(mesh(side(mach, s), machined.clone()), mesh(side(walls, s), bored.clone()), mesh(side(rim.geo, s), rimMetal.clone()), mesh(side(hub, s), forged.clone())), CUT[key])));

  // ================================================================ 2. pipe stubs, weld, paint
  const po = D.pipe.od / 2, x0 = hubEnd, x1 = hubEnd + WELD.gap, xe = D.pipe.end, xp = D.pipe.paint;
  const bare = merge(alongX(lathe([[bore, x1], [bore + WELD.land, x1], [po, x1 + WELD.bevel], [po, xp]], { seg })), alongX(lathe([[po - 0.8, xe - 0.4], [po - 1.4, xe], [bore, xe], [bore, x1]], { seg }))), coat = alongX(lathe([[po, xp], [po + 0.2, xp + 0.15], [po + 0.2, xe - 1.1], [po - 0.8, xe - 0.4]], { seg }));
  { const p = coat.attributes.position, uv = coat.attributes.uv, q = Math.round(p.count / (seg + 1)); for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - xp) / (xe - xp), 1 - (((i % (seg + 1)) / seg + 0.5) % 1.0001)); void q; }
  const paintMap = (turn) => K.texture(K.canvas(1024, 2048, (g, W, H) => {
    g.fillStyle = '#d9a41c'; g.fillRect(0, 0, W, H); const k = [W / (xe - xp), H / (TAU * po)];
    for (const deg of [58, 302]) { g.save(); g.translate(W * (turn ? 0.27 : 0.29), deg / 360 * H); g.scale(k[0], k[1]); if (turn) g.rotate(Math.PI); g.fillStyle = '#17191b'; g.beginPath(); for (const [x, y] of [[-34, -5], [10, -5], [10, -12], [30, 0], [10, 12], [10, 5], [-34, 5]]) g.lineTo(x, y); g.fill(); g.font = '700 11px Arial, "Noto Sans CJK TC", sans-serif'; g.textAlign = 'center'; g.fillText('氣體 GAS', -4, deg < 180 !== turn ? 24 : -16); g.restore(); }
  }), { color: true });
  const ripple = facing(grid(range(8, (i) => { const w = i / 3.5 - 1; return range(n(240, 60), (j) => { const f = TAU * j / n(240, 60), r = po + 0.15 + 1.75 * (1 - w * w) ** 0.8 + 0.22 * Math.sin(f * 60 + 2.2 * w * w) * (1 - w ** 4); return [(x0 + x1) / 2 + w * (WELD.gap / 2 + WELD.bevel + 1.6), r * Math.cos(f), r * Math.sin(f)]; }); }), { closeV: true }), ([, y, z]) => [0, y, z], false);
  const bead = merge(ripple, alongX(lathe([[po + 0.15, x0 - WELD.bevel - 1.6], [po + 0.12, x0 - WELD.bevel], [bore + 1.7, x0 + 0.1], [bore - 0.4, x0 - 0.8]].reverse(), { seg })), alongX(lathe([[bore - 0.4, x0 - 0.8], [bore - 0.5, x1 + 0.8]].reverse(), { seg })), alongX(lathe([[bore - 0.5, x1 + 0.8], [bore + 1.7, x1 - 0.1], [po + 0.12, x1 + WELD.bevel], [po + 0.15, x1 + WELD.bevel + 1.6]].reverse(), { seg })));
  for (const [key, s, zh] of SIDES) {
    add(key, m.part(`Pipe${key}`, { zh: `${zh}短管`, step: 'form', tech: '車削', at: [0, A, 0], explode: [s * 215, 0, 0], note: 'NPS 4 Sch 40，展示用只留短段；實際直管段要長得多' }, cut(group(mesh(side(bare, s), forged.clone()), mesh(side(coat, s), mat.lacquer('#ffffff', { map: paintMap(s < 0), roughness: 0.5, clearcoat: 0.8, clearcoatRoughness: 0.18 }))), CUT.pipe)));
    add(key, m.part(`Weld${key}`, { zh: `${zh}對接銲道`, step: 'detail', tech: '車削＋魚鱗紋起伏', at: [0, A, 0], explode: [s * 168, 0, 0], note: '單邊 37.5° V 形坡口；內壁銲道要磨平，不能凸進流道' }, cut(mesh(side(bead, s), weldMetal.clone()), CUT.weld)));
  }

  // ================================================================ 3. four orifice plates
  // local frame: handle up (+y), upstream face looks to -x. Openings are drawn as installed (handle at 45 degrees), so turn them back.
  const back = (pts, d = -P.turn) => { const c = Math.cos(d * RAD), q = Math.sin(d * RAD); return pts.map(([z, y]) => [z * c + y * q, y * c - z * q]); }, w2 = P.width / 2, cutY = 100, half = P.t / 2, ch = 0.3;
  const rO = P.od / 2, a0 = Math.asin(w2 / rO), discArc = range(97, (i) => { const f = a0 + (TAU - 2 * a0) * i / 96; return [rO * Math.sin(f), rO * Math.cos(f)]; }), tip = K.roundPoly([[-w2, cutY], [-w2, P.tip], [w2, P.tip], [w2, cutY]], [0, 4, 4, 0], 5), hang = K.circlePts(3.5, 20, 0, P.tip - 9);
  const inset = (pts, d) => pts.map((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; return [p[0] - ty / l * d, p[1] + tx / l * d]; });
  const contour = [...discArc, ...tip], sgn = contour.reduce((q, p, i) => { const b = contour[(i + 1) % contour.length]; return q + p[0] * b[1] - b[0] * p[1]; }, 0) > 0 ? 1 : -1;
  const names = ['A', 'B', 'C', 'D'], kinds = { con: '同心', ecc: '偏心', seg: '弓形' }, plates = D.bores.map((b, k) => {
    const up = back(opening(k)), down = back(opening(k, P.t - P.edge)), drain = b.kind === 'con' ? [back(K.circlePts(P.drain / 2, 14, 0, -P.drainR))] : [], disc = inset(discArc, ch * sgn), at = (x, pts) => pts.map(([z, y]) => [x, y, z]);
    const skirt = facing(grid([at(-half, inset(contour, ch * sgn)), at(-half + ch, contour), at(half - ch, contour), at(half, inset(contour, ch * sgn))], { closeV: true }), ([, y, z]) => (y > cutY - 6 ? [0, (y - 150) * 0.2, z] : [0, y, z]), false);
    const hole = (rows, inner) => facing(grid(rows, { closeV: true }), ([, y, z]) => { const c = inner.reduce((q, p) => [q[0] + p[0] / inner.length, q[1] + p[1] / inner.length], [0, 0]); return [0, c[1] - y, c[0] - z]; }, false);
    const base = [[-w2 + ch, cutY], [w2 - ch, cutY]], lid = [...disc, ...base];
    const body = merge(plateFace(-half, -1, lid, [up, ...drain], 200), plateFace(half, 1, [...disc, ...inset(tip, ch * sgn)], [down, ...drain, hang], 200), K.soften(skirt, 30), hole([at(-half, up), at(half - (P.t - P.edge), up)], up), hole([at(half - (P.t - P.edge), up), at(half, down)], down), ...drain.map((d) => hole([at(-half, d), at(half, d)], d)), hole([at(-half, hang), at(half, hang)], hang));
    // handle, upstream side: stamped data
    const label = plateFace(-half, -1, inset(tip, ch * sgn).map(([z, y]) => [z, y]), [hang]); { const p = label.attributes.position, uv = label.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getY(i) - cutY) / (P.tip - cutY), 0.5 - p.getZ(i) / P.width); }
    const st = stamp(1024, 283, (g) => { g.font = '700 47px "Courier New", monospace'; g.textBaseline = 'middle'; const L = [[`FE-201${names[k]}`, 'INLET'], [b.kind === 'seg' ? `SEG h ${b.h.toFixed(1)}` : `d ${b.d.toFixed(2)}${b.kind === 'ecc' ? ' ECC' : ''}`, ''], [b.kind === 'seg' ? 'm 0.360' : `BETA ${b.beta.toFixed(3)}`, ''], ['316SS 4-300 S40', '']]; L.forEach(([q, r], i) => { g.fillText(q, 318, 44 + i * 65, 520); if (r) { g.font = '700 47px "Courier New", monospace'; g.fillText(r, 660, 44 + i * 65); g.lineWidth = 4; g.strokeRect(648, 18, 164, 54); } }); }, { base: '#d4dade', ink: '#3c4348', depth: 3, blur: 1.2, grain: (x, y) => 0.22 * Math.sin(y * 2.1 + Math.sin(x * 0.01)) });
    const inUse = k === 0, zk = R.z + R.step * k, g = m.part(`Plate${k}`, { zh: `${kinds[b.kind]}孔板 ${b.kind === 'seg' ? 'm 0.36' : `β ${b.beta}`}`, step: inUse ? 'form' : 'part', tech: '輪廓填面＋斜邊放樣', explode: inUse ? [0, 0, 0] : [70, 0, -90 - 26 * k], note: ['上游緣直角銳利、下游 45° 斜邊，刃厚 1.6 mm。底部小孔讓冷凝液流走', '開孔較小：同樣流量，差壓約 5.7 倍', '開孔貼近管底：氣中帶液、液中帶渣時不積在板前', '弓形開口在管底：漿料、髒流體用；精度較差'][k] },
      cut(group(mesh(body, plateMetal.clone()), mesh(label, mat.metal('#ffffff', { map: st.map, normalMap: st.normalMap, roughness: 0.32 }))), CUT.plate)); return { g, k, zk };
  });

  // ================================================================ 4. spiral wound gaskets
  const gt = G.t - 0.12, rg = (r0, r1, t, c = 0.25) => alongX(lathe([[r0, -t / 2], [r1 - c, -t / 2], [r1, -t / 2 + c], [r1, t / 2 - c], [r1 - c, t / 2], [r0, t / 2], [r0, -t / 2]], { seg: n(72, 24) })), turns = 6, step = (G.windOut - G.windIn) / 2 / turns;
  const chevron = (r, w) => alongX(lathe([[r, -gt / 2], [r + w, -gt / 2], [r + w + 0.5, 0], [r + w, gt / 2], [r, gt / 2], [r + 0.5, 0], [r, -gt / 2]], { seg: n(48, 24), crease: 20 }));
  const windS = merge(...range(turns, (i) => chevron(G.windIn / 2 + 0.05 + i * step, step * 0.42))), windG = merge(...range(turns, (i) => chevron(G.windIn / 2 + 0.05 + (i + 0.46) * step, step * 0.44)));
  const gaskets = SIDES.map(([key, s, zh]) => m.part(`Gasket${key}`, { zh: `${zh}纏繞墊片`, tech: '車削（V 形繞帶）', at: [s * (half + G.t / 2), A, 0], explode: [s * 42, 0, 0], note: '316 鋼帶＋石墨，外環定位、內環護住管徑。綠色是 316 的色碼。墊片拆過一定換新' },
    cut(group(mesh(rg(G.windOut / 2 + 0.7, G.od / 2, 3), green.clone())), '#2f8f5b'), cut(group(mesh(windS.clone(), stainless.clone())), '#e6eaec'), cut(group(mesh(windG.clone(), graphite.clone())), '#2b2d30'), cut(group(mesh(rg(G.id / 2, G.windIn / 2 - 0.1, 3), stainless.clone())), '#aeb8bf')));

  // ================================================================ 5. studs and nuts: every nut is its own node, because it really turns
  const studGeo = alongX(xf(eng.thread({ d: D.stud.d, L: D.stud.len, pitch: 3.2, seg: 12 }), { p: [0, -D.stud.len / 2, 0] })), nutGeo = alongX(xf(eng.hexNut(D.stud.af, D.stud.d, D.stud.d - 1.6, { seg: 24 }), { p: [0, -D.stud.d / 2, 0] })), nutX = backX + D.stud.d / 2 + 0.1;
  const handle = P.turn * RAD, isFront = (f) => Math.cos(f - handle) > 0, bolts = [], boltPart = {};
  for (const [key, zh, ex] of [['Front', '手柄側螺柱（要抽掉）', [0, 70, 170]], ['Rear', '另一側螺柱（留著托住孔板）', [0, -40, -170]]]) boltPart[key] = m.part(`Studs${key}`, { zh, tech: '螺旋掃面', at: [0, A, 0], explode: ex, note: 'A193 B7 螺柱、A194 2H 重型六角螺帽，3/4 in × 135 mm；抽孔板只要拿掉手柄這一側的 4 支' });
  boltAt.forEach((f, i) => { const p = boltPart[isFront(f) ? 'Front' : 'Rear'], y = F.bc / 2 * Math.cos(f), z = F.bc / 2 * Math.sin(f), b = { front: isFront(f), y, z, r0: i * 23 * RAD, stud: mesh(studGeo, b7, `Stud${i}`), nut: SIDES.map(([key, s]) => { const q = mesh(nutGeo, h2, `Nut${i}${key}`); q.position.set(s * nutX, y, z); q.rotation.x = (i * 23 + (s > 0 ? 11 : 0)) * RAD; return q; }) }; b.stud.position.set(0, y, z); p.add(b.stud, ...b.nut); bolts.push(b); });

  // ================================================================ 6. jack screws: 90 degrees from the taps, one in each flange
  const J = D.jack, jackLen = J.out - J.head - J.tip, jackGeo = alongX(merge(xf(eng.thread({ d: J.d, L: jackLen, pitch: PITCH, seg: 16 }), { p: [0, J.tip, 0] }), xf(eng.hexNut(J.af, J.head - 0.1, 0, { chamfer: 'top', seg: 30 }), { p: [0, J.out - J.head + 0.1, 0] }))), lockGeo = alongX(xf(eng.hexNut(J.af, 12, J.d - 1.4, { seg: 30 }), { p: [0, backX + 0.1, 0] }));
  const jacks = SIDES.map(([key, s, zh]) => { const screw = mesh(side(jackGeo, s), h2, `Screw${key}`), lock = mesh(side(lockGeo, s), h2, `Lock${key}`), p = m.part(`Jack${key}`, { zh: `${zh}頂絲`, tech: '螺旋掃面', at: [0, A, -s * F.bc / 2], explode: [s * 150, 0, -s * 60], note: '旋進去就頂住對面法蘭，把接頭撐開。每轉一圈前進 2.54 mm' }, screw, lock); return { p, screw, lock, s }; });

  // ================================================================ 7. taps: nipple up to the root valve, plug below
  const nip = xf(nipple({ L: D.nipple.to - D.nipple.from, seg: n(24, 12) }), { p: [0, D.nipple.from, 0] }), plug = xf(merge(eng.thread({ d: 20.9, L: 17, pitch: 1.814, seg: 20, taper: 1 / 32 }), xf(eng.hexNut(22.2, 10.5, 0, { chamfer: 'top' }), { p: [0, 17.1, 0] })), { r: [180, 0, 0], p: [0, -111, 0] });
  const rv = rootValve(2.2 / Math.sqrt(clamp(detail, 0.3, 1))), vy = A + V.y, wheels = [], trims = [];
  for (const [key, s, zh] of SIDES) {
    const tx = s * D.tap.x, vv = (g) => side(g.clone(), s), hl = s < 0 ? 'H（高壓側）' : 'L（低壓側）';
    add(key, m.part(`Tap${key}`, { zh: `${zh}取壓短管 ${hl}`, tech: '螺旋掃面', at: [tx, A, 0], explode: [s * 120, 70, 0] }, cut(mesh(nip.clone(), forged.clone()), CUT.nipple)));
    add(key, m.part(`Plug${key}`, { zh: `${zh}備用孔絲堵`, tech: '螺旋掃面', at: [tx, A, 0], explode: [s * 120, -80, 0], note: '每片法蘭兩個取壓孔，不用的一個用 1/2 NPT 絲堵封住' }, cut(mesh(plug.clone(), b7.clone()), '#77818a')));
    add(key, m.part(`Root${key}`, { zh: `${zh}根部閥體`, tech: '距離場（內部流道是真的）', at: [tx, vy, 0], explode: [s * 120, 130, 0], note: '1/2 in Class 800 鍛鋼閘閥；閥桿朝外，兩個手輪不會互卡' }, cut(mesh(vv(rv.body), valveMetal.clone()), CUT.valve), cut(mesh(vv(rv.seats), stainless.clone()), CUT.trim)));
    add(key, m.part(`Bonnet${key}`, { zh: `${zh}閥帽與軛`, step: 'detail', tech: '距離場', at: [tx, vy, 0], explode: [s * 165, 130, 0] }, cut(mesh(vv(rv.bonnet), bonnetMetal.clone()), CUT.bonnet), cut(mesh(vv(merge(rv.washer, rv.packing)), graphite.clone()), '#2b2d30'), cut(mesh(vv(rv.gland), stainless.clone()), '#d3d9dd'), cut(mesh(vv(rv.yokeNut), brass.clone()), CUT.trim)));
    const bp = add(key, m.part(`BonnetBolts${key}`, { zh: `${zh}閥帽螺栓`, step: 'detail', tech: '螺旋掃面', at: [tx, vy, 0], explode: [s * 200, 130, 0] }, mesh(vv(merge(rv.bolts, rv.eyes)), h2)));
    const tr = m.part(`Trim${key}`, { zh: `${zh}閥桿與閘板`, step: 'detail', tech: '車削＋擠出', at: [tx, vy, 0], explode: [s * 165, 130, 0], whole: true, note: '明桿：手輪轉，閥桿只上下不轉。圖中是全開' }, mesh(vv(rv.stem), stainless), mesh(vv(rv.wedge), brass)); trims.push([tr, s, tx, key]);
    const wh = m.part(`Handwheel${key}`, { zh: `${zh}根部閥手輪`, tech: '掃掠＋環面', at: [tx, vy, 0], explode: [s * 225, 130, 0], whole: true }, mesh(vv(rv.wheel[0]), black), mesh(vv(rv.wheel[1]), h2)); wheels.push([wh, s, tx, key]); void bp;
  }

  // ================================================================ 8. tubing, gauge block with equalising valve, differential gauge
  const yb = V.y + V.half, lift = 46; // the gauge comes off upwards when the tube nuts are undone
  const conn = turnHex([[5.2, -13], [10.0, -13], [10.5, 0.3], ...hexRows(25.4, 0.4, 10), [8.6, 10.1], [8.6, 21.5], [6.5, 22], [6.5, 8], [5.2, 8], [5.2, -13]]), tubeNut = turnHex([[8.75, 12.2], ...hexRows(25.4, 12.2, 28.4), [8.4, 28.5], [8.0, 32], [6.5, 32.2], [6.5, 26.6], [8.75, 26.4], [8.75, 12.2]]);
  const ferrule = lathe([[6.45, 22.2], [8.3, 22.4], [7.6, 24.6], [6.45, 24.6], [6.45, 22.2]], { seg: 28 }), ferrule2 = lathe([[6.45, 24.8], [7.6, 24.8], [8.4, 26.2], [6.45, 26.3], [6.45, 24.8]], { seg: 28 });
  for (const [key, s, zh] of SIDES) add(key, m.part(`Connector${key}`, { zh: `${zh}卡套接頭本體`, step: 'detail', tech: '車削＋六角', at: [s * D.tap.x, A + yb, 0], explode: [s * 105, 185, 0] }, cut(mesh(conn.clone(), stainless.clone()), CUT.fit)));
  const tubeLen = [yb + 8.3, U.y0 + 8], tubeG = merge(lathe([[4.6, tubeLen[0]], [6.35, tubeLen[0]], [6.35, tubeLen[1]], [4.6, tubeLen[1]], [4.6, tubeLen[0]]], { seg: 28 })), topNut = turnHex([[6.5, U.y0 - 14.5], ...hexRows(25.4, U.y0 - 14.5, U.y0 - 0.3), [6.5, U.y0 - 0.3], [6.5, U.y0 - 14.5]]);
  const gaugeParts = []; const addG = (p) => { gaugeParts.push([p, p.position.y]); return p; };
  addG(m.part('Tubes', { zh: '導壓管 1/2 in', tech: '車削', at: [0, A, 0], explode: [0, 205, 0], note: '氣體：由取壓孔一路向上到差壓表，凝結液會自己流回管內' }, ...SIDES.map(([, s]) => cut(group(mesh(tubeG.clone().translate(s * D.tap.x, 0, 0), stainless.clone())), '#e6eaec')), ...SIDES.map(([, s]) => cut(group(mesh(merge(tubeNut.clone().translate(0, yb, 0), topNut.clone()).translate(s * D.tap.x, 0, 0), stainless.clone())), CUT.fit)), ...SIDES.map(([, s]) => cut(group(mesh(merge(ferrule.clone(), ferrule2.clone()).translate(s * D.tap.x, yb, 0), brass.clone())), CUT.trim))));
  const ym = 336, bh = (U.y1 - U.y0) / 2, bc = (U.y0 + U.y1) / 2, sd = K.sdf, rodY = (x, r, a, b) => (p) => Math.max(Math.hypot(p[0] - x, p[2]) - r, a - p[1], p[1] - b), rodX = (r, a, b) => (p) => Math.max(Math.hypot(p[1] - ym, p[2]) - r, a - p[0], p[0] - b), rodZ = (r, a, b) => (p) => Math.max(Math.hypot(p[0], p[1] - ym) - r, a - p[2], p[2] - b);
  const block = K.boxUV(K.sdfMesh(sd.cut(sd.box([0, bc, 0], [U.w / 2, bh, U.d / 2], 2.4), sd.union(rodY(-D.tap.x, 4.2, 300, ym + 2), rodY(D.tap.x, 4.2, 300, ym + 2), rodY(-D.tap.x, 6.9, 300, U.y0 + 9), rodY(D.tap.x, 6.9, 300, U.y0 + 9), rodX(3.4, -D.tap.x, D.tap.x), rodZ(4.4, -7, 40), rodY(-12, 2.6, ym, 370), rodY(12, 2.6, ym, 370))), [[-U.w / 2 - 2, U.w / 2 + 2], [U.y0 - 2, U.y1 + 2], [-U.d / 2 - 2, U.d / 2 + 2]], 2 / Math.sqrt(clamp(detail, 0.3, 1))), 40);
  const toZ = (g, z = 0) => xf(g, { r: [90, 0, 0], p: [0, ym, z] });
  addG(m.part('GaugeBlock', { zh: '表座', tech: '距離場', at: [0, A, 0], explode: [0, 245, 0], note: '左邊接高壓側 H，右邊接低壓側 L，中間一條橫孔由平衡閥隔開' }, cut(mesh(block, mat.metal('#b9c0c6', { roughness: 0.4 })), CUT.block), mesh(toZ(turnHex([[3.6, 0], ...hexRows(20, 0, 8), [6.8, 8.2], [6.8, 11], [3.6, 11.2]]), U.d / 2 + 0.1), brass)));
  const HL = K.canvas(512, 96, (g) => { g.fillStyle = '#b9c0c6'; g.fillRect(0, 0, 512, 96); g.fillStyle = '#1b1f23'; g.font = '700 62px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 34, 50); g.fillText('L', 480, 50); g.font = '700 30px "Noto Sans CJK TC", Arial'; g.fillText('平衡閥', 256, 80); }); { const p = xf(new THREE.PlaneGeometry(82, 15.4), { p: [0, ym - 1, U.d / 2 + 0.12] }); addG(m.part('PortMarks', { zh: 'H／L 標記', step: 'detail', tech: '貼圖', at: [0, A, 0], explode: [0, 245, 0] }, mesh(p, mat.metal('#ffffff', { map: K.texture(HL, { color: true, wrap: false }), roughness: 0.42, metalness: 0.7 })))); }
  const eqGeo = toZ(merge(lathe([[0, -9], [1.2, -8], [3.2, -3], [3.2, U.d / 2 + 24], [2.6, U.d / 2 + 25], [0, U.d / 2 + 25]], { seg: 24 }))), bar = merge(xf(K.cyl(2.7, 44, { seg: 18, bevel: 1 }), { r: [0, 0, 90], p: [22, ym, U.d / 2 + 20.5] }), toZ(lathe([[3.3, 0], [5.4, 0], [5.8, 0.8], [5.8, 8.2], [5.2, 9], [3.3, 9], [3.3, 0]], { seg: 28 }), U.d / 2 + 16));
  bar.translate(0, -ym, 0); eqGeo.translate(0, -ym, 0); const eq = addG(m.part('Equaliser', { zh: '平衡閥把手', tech: '車削', at: [0, A + ym, 0], explode: [0, 245, 60], whole: true, note: '打開後兩側壓力相等，指針歸零；校零與拆表前一定要開' }, mesh(eqGeo, stainless), mesh(bar, black)));
  // gauge: case, movement capsule, dial with a linear and a square-root scale
  const zz = (g, z = 0) => xf(g, { r: [90, 0, 0], p: [0, U.y, z] }), case_ = lathe([[0, U.z0], [U.r - 6, U.z0], [U.r - 2, U.z0 + 2], [U.r - 1, U.z0 + 6], [U.r - 1, U.z1 - 9.2], [U.r - 4, U.z1 - 9.2], [U.r - 4, U.z0 + 5], [U.r - 7, U.z0 + 2.6], [0, U.z0 + 2.6]], { seg: n(96, 32) }), bezel = lathe([[U.r - 4, U.z1 - 9], [U.r, U.z1 - 9], [U.r + 0.5, U.z1 - 8], [U.r + 0.5, U.z1 - 1.6], [U.r - 1, U.z1], [U.r - 4.5, U.z1], [U.r - 6, U.z1 - 1.5], [U.r - 6, U.z1 - 3], [U.r - 4, U.z1 - 3], [U.r - 4, U.z1 - 9]], { seg: n(96, 32) });
  const neck = lathe([[2.7, U.y1 + 0.1], [12, U.y1 + 0.1], [12, U.y - U.r + 1], [2.7, U.y - U.r + 1], [2.7, U.y1 + 0.1]], { seg: 28 }), capsule = merge(...[[-1.5, 0], [5.5, 1]].map(([z]) => zz(lathe([[0, z], [6, z], [22, z + 1], [23, z + 2.6], [22, z + 4.4], [6, z + 5.6], [0, z + 5.6]], { seg: 40 }))));
  const DEG = (k) => 225 - 270 * k, dial = K.canvas(1024, 1024, (g) => {
    g.fillStyle = '#f5f3ec'; g.fillRect(0, 0, 1024, 1024); g.translate(512, 512); g.textAlign = 'center'; g.textBaseline = 'middle'; const pt = (k, r) => [r * Math.cos(DEG(k) * RAD), -r * Math.sin(DEG(k) * RAD)], tick = (k, r0, r1, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(...pt(k, r0)); g.lineTo(...pt(k, r1)); g.stroke(); };
    for (let i = 0; i <= 50; i++) tick(i / 50, 488, i % 10 ? (i % 2 ? 466 : 452) : 432, i % 10 ? 4 : 9, '#15181b'); g.fillStyle = '#15181b'; g.font = '700 60px Arial'; for (let i = 0; i <= 25; i += 5) g.fillText(i, ...pt(i / 25, 380));
    g.strokeStyle = '#b3301f'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 300, -DEG(0) * RAD, -DEG(1) * RAD); g.stroke(); for (let q = 0; q <= 10; q++) tick((q / 10) ** 2, 300, q % 2 ? 284 : 272, q % 2 ? 4 : 6, '#b3301f'); g.fillStyle = '#b3301f'; g.font = '700 36px Arial'; for (const q of [0, 4, 6, 8, 10]) g.fillText(q * 10, ...pt((q / 10) ** 2, 240));
    g.font = '600 30px Arial, "Noto Sans CJK TC"'; g.fillText('流量 %（開平方）', 0, 215); g.fillStyle = '#15181b'; g.font = '700 58px Arial'; g.fillText('kPa', 0, -120); g.font = '600 36px "Noto Sans CJK TC", Arial'; g.fillText('差壓 DIFFERENTIAL', 0, 280); g.font = '700 34px Arial'; g.fillText('FI-201', 0, 400);
  }), dialG = K.flat(K.circlePts(U.r - 4.2, 72)); { const p = dialG.attributes.position, uv = dialG.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * (U.r - 4.2)) + 0.5, p.getY(i) / (2 * (U.r - 4.2)) + 0.5); dialG.translate(0, U.y, U.z1 - 11.5); }
  const dialBack = facing(K.flat(K.circlePts(U.r - 4.2, 72)).translate(0, U.y, U.z1 - 13), () => [0, 0, -1]);
  addG(m.part('Gauge', { zh: '差壓表 0–25 kPa', step: 'form', tech: '車削＋貼圖', at: [0, A, 0], explode: [0, 290, 0], whole: true, note: '黑字是差壓，線性；紅字是流量，開平方刻度，愈靠近零愈擠' }, cut(mesh(zz(case_), black.clone()), '#5b646c'), cut(mesh(zz(bezel), stainless.clone()), '#d5dbdf'), cut(mesh(neck, stainless.clone()), CUT.fit), cut(mesh(capsule, brass.clone()), CUT.trim), mesh(dialG, mat.paint('#ffffff', { map: K.texture(dial, { color: true, wrap: false }), roughness: 0.6 })), mesh(dialBack, mat.paint('#e6e3da')), mesh(zz(K.cyl(U.r - 5.8, 1.2, { seg: 64 }), U.z1 - 4.4), mat.pane('#eef6f6', { opacity: 0.1 }))));
  const needleG = merge(xf(K.extrude([[-1.1, -12], [1.1, -12], [1.5, 0], [0.35, 41], [-0.35, 41], [-1.5, 0]], 0.7), { p: [0, 0, 0] }), xf(K.cyl(3.4, 2.4, { seg: 24, bevel: 0.5 }), { r: [90, 0, 0], p: [0, 0, 0] })), needle = addG(m.part('Needle', { zh: '指針', step: 'detail', tech: '擠出', at: [0, A + U.y, U.z1 - 10.2], explode: [0, 290, 34], whole: true }, mesh(needleG, mat.paint('#a92a1c', { roughness: 0.4 }))));
  needle.rotation.z = (DEG(0) - 90) * RAD;

  // ================================================================ 9. skid: rails, saddles, U bolts, rack for the spare plates
  const railG = xf(K.extrude(K.rrect(D.rail.s, D.rail.s, 3.2), 2 * D.rail.x, { holes: [K.rrect(D.rail.s - 6, D.rail.s - 6, 1.6)] }), { r: [0, 90, 0] }), ends = merge(...[-1, 1].map((s) => xf(K.box(3, D.rail.s - 0.6, D.rail.s - 0.6, 1.2), { p: [s * (D.rail.x + 1.2), 0, 0] }))), foot = lathe([[0, 0], [12, 0], [13, 1], [12, 5.5], [8, 6.6], [8, 8], [0, 8]], { seg: 28 });
  m.part('Rails', { zh: '方管滑軌', tech: '擠出', explode: [0, -120, 0] }, ...[-1, 1].map((k) => cut(group(mesh(railG.clone().translate(0, D.rail.y + D.rail.s / 2, k * D.rail.z), stand), mesh(ends.clone().translate(0, D.rail.y + D.rail.s / 2, k * D.rail.z), rubber)), CUT.stand)), K.instances(foot, rubber, [-1, 1].flatMap((k) => [-(D.rail.x - 30), -70, 70, D.rail.x - 30].map((x) => K.mat4({ p: [x, 0, k * D.rail.z] })))));
  const y0 = D.rail.y + D.rail.s, r2 = po + S.liner, r3 = r2 + S.cradle, a = S.arc * RAD, low = -r3 * Math.cos(a), ez = r3 * Math.sin(a), up = A - y0;
  const web = [[-46, -up + 10], [46, -up + 10], [40, -up + 26], [40, -up + 34], [ez - 2, low - 4.2], ...range(25, (i) => { const f = a - 2 * a * i / 24, r = r3 + 0.1; return [r * Math.sin(f) * 0.985, -r * Math.cos(f)]; }), [-ez + 2, low - 4.2], [-40, -up + 34], [-40, -up + 26]];
  const cradle = merge(arcSlab(r2 + 0.1, r3, S.x - S.w / 2, S.x + S.w / 2, Math.PI - a, Math.PI + a), xf(K.extrude(web, 9, { bevel: 0.6 }), { r: [0, 90, 0], p: [S.x, 0, 0] }), ...[-1, 1].map((s) => xf(K.box(S.w / 2 - 8.5, up - r3 - 10.4, 9, 0.8), { p: [S.x + s * (S.w / 4 + 0.7), (-up + 10 - r3) / 2, 0] })), xf(K.box(S.w, 10, S.foot, 1.4), { p: [S.x, -up + 5, 0] }), ...[-1, 1].map((s) => xf(K.box(S.w, 8, 83 - ez - 0.4, 1.2), { p: [S.x, low, s * (83 + ez + 0.4) / 2] })));
  const liner = arcSlab(po + 0.3, r2, S.x - S.w / 2 - 2, S.x + S.w / 2 + 2, Math.PI - a, Math.PI + a), rb = po + 5.2, ubolt = K.sweep([[S.x, low - 17, rb], [S.x, 0, rb], ...range(17, (i) => [S.x, rb * Math.sin(Math.PI * (i + 1) / 18), rb * Math.cos(Math.PI * (i + 1) / 18)]), [S.x, 0, -rb], [S.x, low - 17, -rb]], { r: 5, raw: true, ring: 12 }), un = merge(...[-1, 1].flatMap((s) => [low + 4.1, low - 12.1].map((y) => xf(eng.hexNut(17, 8, 9.4, { seg: 24 }), { p: [S.x, y, s * rb] }))), ...[-1, 1].flatMap((s) => [-18, 18].map((x) => xf(eng.hexNut(16, 7, 0, { chamfer: 'top', seg: 24 }), { p: [S.x + x, -up + 10.1, s * D.rail.z] }))));
  for (const [key, s, zh] of SIDES) { m.part(`Saddle${key}`, { zh: `${zh}管鞍`, tech: '擠出＋弧板', at: [0, A, 0], explode: [s * 60, -75, 0] }, cut(mesh(side(cradle, s), stand.clone()), CUT.stand), cut(mesh(side(liner, s), rubber.clone()), '#2b2d30')); m.part(`UBolt${key}`, { zh: `${zh}U 形螺栓`, tech: '掃掠', at: [0, A, 0], explode: [s * 215, 60, 0], note: '不要鎖死，管子要能在鞍上滑動，頂絲才撐得開' }, mesh(side(ubolt, s), mat.steel({ roughness: 0.4 })), mesh(side(un, s), mat.steel({ roughness: 0.42 }))); }
  const slots = range(4, (k) => R.z + R.step * k), comb = [[-75.2, 12], [-137, 12], [-137, 76], ...slots.slice().reverse().flatMap((z) => [[z - 2.1, 76], [z - 2.1, 51], [z + 2.1, 51], [z + 2.1, 76]]), [-86, 76], [-86, 40], [-75.2, 40]];
  m.part('Rack', { zh: '備用孔板架', tech: '擠出', explode: [70, -120, -60], note: '四個槽：線上那片的槽是空的' }, cut(mesh(merge(...[-1, 1].map((s) => xf(K.extrude(comb.map(([z, y]) => [-z, y]), 8, { bevel: 0.6 }), { r: [0, 90, 0], p: [R.x + s * R.comb, 0, 0] })), xf(K.box(2 * R.comb - 8.2, 14, 6, 1), { p: [R.x, 25, -133] })), stand.clone()), CUT.stand), mesh(merge(...[-1, 1].map((s) => xf(eng.hexNut(13, 5, 0, { chamfer: 'top', seg: 24 }), { r: [90, 0, 0], p: [R.x + s * R.comb, 26, -44.9] }))), mat.steel()));
  const np = eng.nameplate({ w: 92, h: 25, title: 'FE-201　孔板流量計組', rows: [['LINE', '4"-NG-1021-300'], ['D / d / β', '102.26 / 61.36 / 0.600'], ['ΔP', '25 kPa @ 100 %']], t: 1 }); np.position.set(0, y0 - D.rail.s / 2, D.rail.z + D.rail.s / 2 + 0.6); m.part('Nameplate', { zh: '銘牌', step: 'detail', tech: '貼圖', explode: [0, -120, 50] }, np);

  // ================================================================ 10. flow picture: hidden until the flow is opened
  const lineMat = new THREE.MeshPhysicalMaterial({ color: '#2f86c8', emissive: '#1f6fb0', emissiveIntensity: 0.5, transparent: true, opacity: 0.6, depthWrite: false, roughness: 0.6 }), dropMat = mat.plastic('#38a4e6', { emissive: '#1779bb', emissiveIntensity: 0.55 }), slowMat = mat.plastic('#e58a2a', { emissive: '#a9560d', emissiveIntensity: 0.4 });
  const seeds = [[0, 0.95], [0, 0.64], [0, 0.3], [0, -0.3], [0, -0.64], [0, -0.95], [-0.62, 0.62], [-0.62, -0.62], [-0.88, 0]], PER = 6, clocks = D.bores.map((_, k) => clock(k));
  const lines = m.part('Streamlines', { zh: '流線（教學示意）', step: 'detail', tech: '掃掠：沿連續方程式算出的流線', at: [0, A, 0], explode: [0, 0, 0], whole: true, note: '實物看不到。最窄的地方在板後約 0.55 D，就是縮流斷面' }), fields = D.bores.map((_, k) => mesh(merge(...seeds.map(([z, y]) => K.sweep(range(39, (i) => { const t = i / 38 * 2 - 1, x = Math.sign(t) * Math.abs(t) ** 1.7 * RANGE[1]; return streamPoint(k, z, y, x); }), { r: 0.65, raw: true, ring: 4 })), ...[1, -1].filter((q) => hasEddy(k, q)).map((q) => { const e = eddy(k, q); return K.sweep(range(28, (i) => [e.x + e.a * Math.cos(TAU * i / 28), e.y + e.b * Math.sin(TAU * i / 28), 0]), { r: 0.45, raw: true, closed: true, ring: 5 }); })), lineMat, `Field${k}`)); lines.add(...fields);
  const drop = alongX(lathe([[0, -7], [0.8, -4], [1.7, 0], [2.0, 2.4], [1.5, 4.4], [0, 5.6]], { seg: 8 })), drops = m.part('Drops', { zh: '流動質點（教學示意）', step: 'detail', tech: '節點沿流線走', at: [0, A, 0], explode: [0, 0, 0], whole: true, note: '間距拉開＝流速變快；橘色是板後迴流' }), beads = seeds.flatMap((q, i) => range(PER, (j) => { const o = mesh(drop, dropMat, `Drop${i}_${j}`); o.userData.noShadow = true; drops.add(o); return { o, q, f: (j + 0.02 + (i * 0.37) % 1) / PER }; })), swirls = [1, -1].flatMap((q) => range(3, (j) => { const o = mesh(drop, slowMat, `Swirl${q > 0 ? 'A' : 'B'}${j}`); drops.add(o); return { o, q, f: j / 3 }; }));
  const HIDE = 1e-4; for (const o of [...fields, ...beads.map((b) => b.o), ...swirls.map((b) => b.o)]) o.scale.setScalar(HIDE);

  // ================================================================ one pose function for motions and controls together
  const REST = { RootValve: 0, Equalise: 0, Nuts: 0, Jack: 0, Plate: 0, Bore: 0, Flow: 0, spin: 0, phase: null }, s2 = Math.SQRT1_2, qx = new THREE.Quaternion(), qy = new THREE.Quaternion(), ax = new THREE.Vector3(1, 0, 0), ay = new THREE.Vector3(0, 1, 0), OUT = 262;
  let phase = 0, held = 0, mot = null; const reset = m.reset.bind(m); m.reset = () => { reset(); mot = null; }; // a motion's own share of the pose is forgotten on every reset
  const road = K.spline([[0, A + OUT * s2, OUT * s2], [120, 425, 270], [350, 450, 170], [425, 450, -20], [330, 445, -100], [R.x, R.y + 230, -110]]); // from the operator's hand round the pipe end to above the rack
  function placePlate({ g, k, zk }, t, spin) { // t: 0 in the hand, 1 in its rack slot
    let p, yaw, roll; if (t < 0.78) { const u = smooth(0, 0.78, t) * 1; p = road(u); p[2] = lerp(p[2], zk, smooth(0.7, 1, u)); yaw = 90 * smooth(0.12, 0.62, u); roll = lerp(P.turn, R.fan[k], smooth(0.3, 0.95, u)); } else { const u = smooth(0.78, 1, t); p = [R.x, R.y + 230 * (1 - u), zk]; yaw = 90; roll = R.fan[k]; }
    g.position.set(...p); g.quaternion.copy(qy.setFromAxisAngle(ay, yaw * RAD)).multiply(qx.setFromAxisAngle(ax, roll * RAD)); if (spin) g.quaternion.multiply(qy.setFromAxisAngle(ay, spin * TAU));
  }
  function apply(v) {
    const q = { ...REST, ...v }, flowing = q.Flow > 0.004;
    // root valves: 17 mm of stem travel, thread pitch 2.6 mm, wheel stays where it is
    for (const [p, s, x] of trims) p.position.x = x - s * V.lift * q.RootValve; for (const [p, s] of wheels) p.rotation.x = -s * V.lift * q.RootValve / 2.6 * TAU;
    // tube nuts first, then every nut backs off, then the four studs on the handle side come out
    const up_ = lift * smooth(0, 0.28, q.Nuts), back_ = 7 * smooth(0.18, 0.55, q.Nuts), off = smooth(0.5, 0.8, q.Nuts), draw = smooth(0.62, 1, q.Nuts);
    for (const [p, y] of gaugeParts) p.position.y = y + up_;
    // jack screws turn in; the flanges only move once the tips touch
    const travel = q.Jack * (CONTACT + 2 * OPEN), gap = clamp((travel - CONTACT) / 2, 0, OPEN), turn = travel / PITCH * TAU;
    for (const [key, s] of SIDES) for (const [p, x] of parts[key]) p.position.x = x + s * gap;
    for (const [p, s, x] of trims) p.position.x += s * gap; for (const [p, s, x] of wheels) p.position.x = x + s * gap;
    for (const j of jacks) { j.p.position.x = j.s * gap; j.screw.position.x = -j.s * travel; j.screw.rotation.x = -j.s * turn; const free = 26 * smooth(0, 0.12, q.Jack); j.lock.position.x = j.s * Math.min(free, D.jack.out - D.jack.head - backX - 12.4 - travel); j.lock.rotation.x = -j.s * 26 * smooth(0, 0.12, q.Jack) / PITCH * TAU; }
    for (const b of bolts) { b.stud.position.x = b.front ? 150 * draw : 0; b.nut.forEach((o, i) => { const s = i ? 1 : -1, r = (b.r0 + (i ? 11 * RAD : 0)), out = b.front ? (i ? 150 * draw + back_ : back_ + 78 * off) : back_; o.position.x = s * (nutX + out); o.rotation.x = r + s * (back_ + (b.front && !i ? 78 * off : 0)) / PITCH * TAU; }); }
    // gaskets leave first and wait on the left, so the plate has a free way to the right
    const place = [[1, smooth(0, 0.4, q.Plate), smooth(0.36, 0.56, q.Plate), -176], [0, smooth(0.2, 0.6, q.Plate), smooth(0.52, 0.72, q.Plate), -128]]; for (const [i, s, l, x] of place) gaskets[i].position.set(lerp((i ? 1 : -1) * (half + G.t / 2 + gap / 2), x, l), A + OUT * s2 * s, OUT * s2 * s);
    const kNow = Math.floor(q.Bore + 1e-6), u = q.Bore - kNow, slide = smooth(0.55, 1, q.Plate);
    for (const e of plates) {
      const mine = e.k === kNow ? (u < 1e-5 ? 0 : clamp(u / 0.48)) : e.k === kNow + 1 && u > 1e-5 ? clamp((1 - u) / 0.48) : 1;
      if (mine === 0 && q.Plate < 1) { e.g.position.set(70 * Math.sin(Math.PI * clamp(q.spin)) ** 0.5 * (q.spin ? 1 : 0), A + OUT * s2 * slide, OUT * s2 * slide); e.g.quaternion.setFromAxisAngle(ax, P.turn * RAD); } else placePlate(e, mine, 0);
      if (mine === 0 && q.spin) { e.g.position.x = 72 * smooth(0, 0.18, q.spin) * (1 - smooth(0.82, 1, q.spin)); e.g.quaternion.setFromAxisAngle(ax, P.turn * RAD).multiply(qy.setFromAxisAngle(ay, TAU * smooth(0.12, 0.88, q.spin))); }
    }
    // equalising valve and pointer. A shut root valve traps the last reading until the equaliser is opened
    eq.position.z = 6 * q.Equalise; eq.rotation.z = q.Equalise * TAU * 2; const live = dp(clamp(kNow, 0, 3), q.Flow); if (q.RootValve < 0.5) held = live; const read = held * (1 - q.Equalise); needle.rotation.z = (DEG(clamp(read / U.max, 0, 1.03)) - 90) * RAD;
    // flow picture
    const ph = q.phase ?? phase, k = clamp(kNow, 0, 3); fields.forEach((o, i) => o.scale.setScalar(flowing && i === k ? 1 : HIDE));
    for (const b of beads) { if (!flowing) { b.o.scale.setScalar(HIDE); continue; } const t = (b.f + ph) % 1, x = clocks[k](t), p = streamPoint(k, b.q[0], b.q[1], x), p2 = streamPoint(k, b.q[0], b.q[1], x + 1), fade = smooth(0, 0.03, t) * (1 - smooth(0.97, 1, t)), long = clamp(0.45 + 0.55 * Math.sqrt(speed(k, x) * (0.15 + 0.85 * q.Flow)), 0.5, 2.6); b.o.position.set(...p); b.o.rotation.set(0, -Math.atan2(p2[2] - p[2], 1), Math.atan2(p2[1] - p[1], 1)); b.o.scale.set(Math.max(HIDE, 1.25 * long * fade), Math.max(HIDE, 1.25 * fade), Math.max(HIDE, 1.25 * fade)); }
    for (const b of swirls) { if (!flowing || !hasEddy(k, b.q)) { b.o.scale.setScalar(HIDE); continue; } const e = eddy(k, b.q), t = -b.q * (b.f + ph) * TAU; b.o.position.set(e.x + e.a * Math.cos(t), e.y + e.b * Math.sin(t), 0); b.o.rotation.set(0, 0, Math.atan2(-b.q * e.b * Math.cos(t), b.q * e.a * Math.sin(t))); b.o.scale.setScalar(0.62); }
  }
  // controls add to what a motion is doing (whichever is further along)
  const work = (v, values) => { const q = { ...REST, ...(mot ?? {}) }; for (const k of Object.keys(values)) q[k] = Math.max(q[k] ?? 0, values[k]); apply(q); }, near = (x, y) => Math.abs(x - y) < 0.01;

  // ================================================================ motions
  m.motion('Flow', { zh: '流動與壓降', period: 6, trigger: 'Gauge', hint: '切開來看最清楚：縮流斷面在板後', when: (v) => v.Nuts + v.Jack + v.Plate < 0.01, why: '接頭還開著，先裝回孔板、收回頂絲、鎖上螺帽' }, (t) => { mot = { Flow: 1, phase: t / 6 }; apply(mot); });
  const seq = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
  m.motion('Change', { zh: '換孔板全程', period: 21, trigger: 'JackU', hint: '關根部閥、鬆螺帽、頂開、抽板、看背面、裝回去', when: (v) => v.Flow < 0.01 && v.Nuts + v.Jack + v.Plate < 0.01, why: '先把流量關到 0，並把接頭裝回去', sounds: [{ t: 0.3, kind: 'ratchet' }, { t: 2.8, kind: 'ratchet' }, { t: 5.2, kind: 'ratchet' }, { t: 7.3, kind: 'slide' }, { t: 13.8, kind: 'slide' }, { t: 15.4, kind: 'thud' }, { t: 17.2, kind: 'ratchet' }] },
    (t) => { mot = { RootValve: seq(t, 0.1, 1.9, 19.2, 20.9), Equalise: seq(t, 1.6, 2.4, 18.8, 19.4), Nuts: clamp(K.clamp((t - 2.2) / 3) * (1 - clamp((t - 16.2) / 3))), Jack: clamp((t - 5) / 2) * (1 - clamp((t - 15) / 1.4)), Plate: clamp((t - 6.9) / 3) * (1 - clamp((t - 12.4) / 2.7)), spin: t > 9.9 && t < 12.4 ? (t - 9.9) / 2.5 : 0 }; apply(mot); });

  // ================================================================ hand controls with the interlocks a plant has
  m.control('Flow', { zh: '流量', part: ['PipeU', 'PipeD'], kind: 'slide', when: (v) => v.Nuts < 0.01 && v.Jack < 0.01 && v.Plate < 0.01, why: '接頭還開著，不能送氣。先裝回孔板、收回頂絲、鎖上螺帽', hint: '差壓跟流量的平方走' }, work);
  m.control('RootValve', { zh: '根部閥', part: ['HandwheelU', 'HandwheelD'], time: 1.8, when: (v) => v.Nuts < 0.01, why: '導壓管已經拆開，先鎖回去才能開根部閥', sound: 'ratchet', names: ['關閉', '打開'] }, work);
  m.control('Equalise', { zh: '平衡閥', part: ['Equaliser', 'GaugeBlock'], time: 0.9, sound: 'click', names: ['打開', '關閉'], hint: '打開後指針歸零' }, work);
  m.control('Nuts', { zh: '螺帽與螺柱', part: ['StudsFront', 'StudsRear'], time: 3, when: (v) => v.Flow < 0.01 && v.RootValve > 0.99 && v.Jack < 0.01, why: '先把流量關到 0、關根部閥、收回頂絲，才能動螺帽', sound: 'ratchet', sound2: 'clack', names: ['鬆開', '鎖上'] }, work);
  m.control('Jack', { zh: '頂絲', part: ['JackU', 'JackD'], time: 2, when: (v) => v.Nuts > 0.99 && v.Plate < 0.01, why: '螺帽鬆開以後才能頂；孔板裝回去以後才能收', sound: 'ratchet', names: ['頂開', '收回'], hint: '誇大顯示：實際開 3～5 mm 就夠' }, work);
  m.control('Plate', { zh: '孔板', part: ['Plate0', 'Plate1', 'Plate2', 'Plate3', 'GasketU', 'GasketD'], time: 2.6, when: (v) => v.Jack > 0.99 && near(v.Bore, Math.round(v.Bore)), why: '法蘭還夾著，先用頂絲撐開', sound: 'slide', sound2: 'thud', names: ['抽出', '裝回'] }, work);
  m.control('Bore', { zh: '換另一片', part: 'Rack', kind: 'step', steps: 3, time: 3.4, when: (v) => v.Plate > 0.99, why: '先把線上的孔板抽出來', sound: 'slide', sound2: 'clack', hint: '同心 0.6 → 同心 0.4 → 偏心 → 弓形' }, work);
  m.play({ zh: '流量開著時質點會一直流' }, (dt, { values }) => { if (values.Flow > 0.004) { phase = (phase + dt / 5 * (0.12 + 0.88 * values.Flow)) % 1; work(0, values); } });
  apply({});
  return m;
}
