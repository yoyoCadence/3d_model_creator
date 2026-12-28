// 滾珠軌道. Everything is bent wire: the centre lines come from track.js (rails) and frame.js (rods), the numbers from sheet.js,
// the motion from machine.js through run.js. This file only gives the lines a body and a material.
import * as K from '../../kit/index.js';
import sheet, { D, tracks as T, frame as F, funnelProfile, baseProfile, gateAt } from './sheet.js';
import { REACH, WIRE, GAUGE, BALL } from './track.js';
import { rodPoints, hoopLine, stopLine, guardLines } from './frame.js';
import { Machine } from './machine.js';
import { drive, TEETH } from './run.js';

const { THREE, TAU, RAD, range, lerp, smooth } = K, V = (p) => new THREE.Vector3(...p);

// ---------------------------------------------------------------- drawn surfaces
/** Engraved brass plate: the letters are darker and duller than the metal. */
function plateMaps() {
  const [w, h] = D.base.plate, W = 1280, Hh = Math.round(W * h / w), draw = (bg, ink) => K.canvas(W, Hh, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, W, Hh); c.strokeStyle = c.fillStyle = ink; c.lineWidth = 3; c.strokeRect(14, 14, W - 28, Hh - 28); c.textBaseline = 'middle'; c.textAlign = 'center';
    c.font = '700 58px "Noto Serif CJK TC", "Noto Serif TC", serif'; [...'周而復始'].forEach((s, i) => c.fillText(s, 236 + i * 74, Hh / 2 + 2)); c.font = '500 34px Georgia, "DejaVu Serif", serif'; [...'ROLLING BALL SCULPTURE'].forEach((s, i) => c.fillText(s, 556 + i * 27.5, Hh / 2 + 3));
  });
  return { map: K.texture(draw('#ffffff', '#4a3412'), { color: true, wrap: false }), roughnessMap: K.texture(draw('#5a5a5a', '#d0d0d0'), { wrap: false }) };
}
/** Polished ball with one fine turned line and a few faint grinding marks: enough to see that it really rolls. */
function ballMaps() {
  const rnd = K.rng(5), marks = range(26, () => [rnd() * 1024, 60 + rnd() * 392, 30 + rnd() * 120, rnd() * 2 - 1, rnd()]), draw = (bg, ink, faint) => K.canvas(1024, 512, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, 1024, 512); c.lineCap = 'round'; for (const [x, y, l, s, a] of marks) for (const o of [-1024, 0, 1024]) { c.strokeStyle = faint; c.globalAlpha = 0.25 + a * 0.5; c.lineWidth = 2 + a * 2; c.beginPath(); c.arc(x + o, y + s * 200, 200 + l * 0.2, -Math.PI / 2 - l / 420, -Math.PI / 2 + l / 420); c.stroke(); }
    c.globalAlpha = 1; c.strokeStyle = ink; c.lineWidth = 7; c.beginPath(); for (let x = -8; x <= 1032; x += 8) c.lineTo(x, 256 + 118 * Math.sin(x / 1024 * TAU)); c.stroke();
  }); return { map: K.texture(draw('#ffffff', '#6d747b', '#a9afb5'), { color: true }), roughnessMap: K.texture(draw('#2a2a2a', '#b0b0b0', '#707070')) };
}

export async function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), S = D.lift, B = D.base, W = D.switch, A = D.bars, E = D.beam, U = D.funnel, G = gateAt();
  const probe = new Machine(D, T), wood = (o = {}) => K.mat.lacquer('#ffffff', { map: K.wood({ base: '#744526', dark: '#3a2010', light: '#a06a3e', seed: 11, rings: 11, streak: 0.6, ...o }), roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.22 });
  const M = { brass: K.mat.brass({ color: '#d9a650', roughness: 0.2 }), satin: K.mat.brass({ color: '#c89745', roughness: 0.36 }), iron: K.mat.iron({ color: '#4a4f56', roughness: 0.34 }), steel: K.mat.steel({ color: '#c6ccd2', roughness: 0.2 }), bar: K.mat.steel({ color: '#cfd7de', roughness: 0.27, normalMap: K.bump('brushed', { strength: 0.18 }) }), wood: wood(), knob: wood({ seed: 4, rings: 4, base: '#7d4a28' }), felt: K.mat.cloth('#5a1f22') };

  // ---------------------------------------------------------------- small vocabulary of wire
  const wire = (pts, r, ring = 10) => K.sweep(pts, { r, ring: m.n(ring, 5), raw: true }), dot = (p, r, seg = 10) => K.xf(K.ball(r, m.n(seg, 6)), { p }), move = (g, p) => K.xf(g, { p });
  const thin = (P, k) => P.filter((_, i) => i % k === 0 || i === P.length - 1);
  /** Both rails of a track, with rounded ends. */
  const rails = (k) => F.rails.filter((r) => r.track === k).flatMap((r) => { const P = T[k].rail(r.side, r.a, r.b, 2.6); return [wire(P, WIRE), dot(P[0], WIRE * 1.04, 8), dot(P[P.length - 1], WIRE * 1.04, 8)]; });
  /** The cross-tie: a small stirrup under the ball, soldered to both rails. Local axes: x across, y towards the ball. */
  const stirrup = K.merge(K.sweep([[-GAUGE / 2 - 0.3, -REACH - 1.3, 0], [-3.4, -REACH - 2.7, 0], [0, -REACH - 3.3, 0], [3.4, -REACH - 2.7, 0], [GAUGE / 2 + 0.3, -REACH - 1.3, 0]], { r: 0.8, seg: m.n(10, 5), ring: m.n(6, 4) }), [-1, 1].map((s) => K.xf(K.ball(1.25, m.n(8, 5)), { p: [s * (GAUGE / 2 + 0.2), -REACH - 0.9, 0], s: [1, 0.8, 1.25] })));
  const frameAt = (k, s) => { const t = T[k], y = V(t.n_(s)), z = V(t.t(s)).negate(), x = new THREE.Vector3().crossVectors(y, z).normalize(); return new THREE.Matrix4().makeBasis(x, y, z.crossVectors(x, y)).setPosition(...t.p(s)); };
  const ties = (...ks) => K.instances(stirrup, M.brass, F.ties.filter((t) => ks.includes(t.track)).map((t) => frameAt(t.track, t.s)));
  const line = (...ks) => [K.mesh(K.merge(...ks.flatMap(rails)), M.brass), ties(...ks)];
  /** Rods of one assembly, with a drop of solder at the end and a collar where an arm leaves its post. */
  const rods = (name) => { const L = F.rods.filter((r) => r.name === name), g = L.map((r) => wire(rodPoints(r, r.pts.length > 4 ? 9 : 7), r.r, 10)); for (const r of L) { const e = r.pts[r.pts.length - 1]; g.push(dot(e, r.r * 1.25)); if (r.r < 1.4 && r.pts[0][1] > B.h + 2) { const [x, y, z] = r.pts[0]; g.push(move(K.cyl(3, 6, { seg: m.n(18), bevel: 0.6 }), [x, y - 3, z])); } } return K.merge(...g); };
  const foot = K.lathe([[0, 0], [4.7, 0], [4.7, 1.2], [4.1, 2], [2.9, 2.3], [2.6, 4.2], [0, 4.6]], { seg: m.n(20) }), feet = (test) => K.instances(foot, M.satin, F.feet.filter(test).map((f) => K.mat4({ p: [f.x, B.h, f.z] })));
  const near = (name) => (f) => F.rods.some((r) => r.name === name && Math.hypot(r.pts[0][0] - f.x, r.pts[0][2] - f.z) < 0.1 && r.pts[0][1] < B.h + 1);

  // ---------------------------------------------------------------- 1. rough masses
  m.block(move(K.box(B.w, B.h - B.foot, B.d), [0, (B.h + B.foot) / 2, B.z]), move(K.cyl(S.pillar, S.top - B.h, { seg: 24 }), [S.x, B.h, S.z]), move(K.cyl(12, U.rimY - U.exit, { r2: U.rim, seg: 32 }), [U.x, U.exit, U.z]), K.xf(K.box(200, 6, 60), { p: [30, 155, A.z], r: [0, 0, Math.atan(A.drop / A.pitch) / RAD] }), move(K.box(130, 80, 12), [32, 278, -55]), K.xf(K.torus(38, 6, { seg: 30, ring: 8 }), { p: [-76, 280, 40] }), move(K.box(190, 6, 12), [-30, 376, 48]), move(K.cyl(50, 8, { seg: 28 }), [S.x, 50, S.z]));

  // ---------------------------------------------------------------- 2. base
  const edge = K.rrect(B.w, B.d, 16, 8), inlay = K.rrect(B.w - 40, B.d - 40, 9, 6);
  m.part('Base', { zh: '胡桃木底座', step: 'form', tech: '輪廓放樣', explode: [0, -90, 0] }, K.at(K.mesh(move(K.boxUV(move(K.mould(edge, baseProfile), [215, 0, 122]), 430), [-215, 0, -122]), M.wood), [0, 0, B.z]));
  m.part('Inlay', { zh: '嵌線與銅腳', step: 'detail', tech: '掃掠＋車削', explode: [0, -90, 0] },
    K.mesh(K.xf(K.sweep(inlay.map(([x, z]) => [x, 0, z]), { r: 1, ring: m.n(6, 4), closed: true, raw: true }), { p: [0, B.h - 0.35, B.z] }), M.satin),
    K.instances(K.lathe([[0, 0], [10, 0], [11, 1], [11, 3.4], [9.6, 4.6], [9.6, 6.4], [0, 6.4]], { seg: m.n(36) }), M.brass, [-1, 1].flatMap((x) => [-1, 1].map((z) => K.mat4({ p: [x * (B.w / 2 - 33), 0, B.z + z * (B.d / 2 - 33)] })))));
  const face = B.z + B.d / 2 - 5; m.part('Plate', { zh: '刻字銅牌「周而復始」', step: 'detail', tech: '擠出＋畫布刻字', explode: [0, -90, 60] },
    K.at(K.mesh(K.box(...B.plate, 1.4, 0.5), M.satin), [0, 21.5, face + 0.5]), K.at(K.mesh(new THREE.PlaneGeometry(B.plate[0] - 1.4, B.plate[1] - 1.4), K.mat.brass({ color: '#d2a24e', roughness: 1, ...plateMaps() })), [0, 21.5, face + 1.22]),
    K.instances(K.lathe([[0, 0], [1.5, 0], [1.4, 0.5], [0.8, 0.9], [0, 1]], { seg: 14 }), M.steel, [-1, 1].map((s) => K.mat4({ p: [s * (B.plate[0] / 2 - 5), 21.5, face + 1.2], r: [90, 0, 0] }))));

  // ---------------------------------------------------------------- 3. lift: screw, bearing, pillars, bridge
  const y0 = probe.y0, y1 = probe.yEnd, turns = (y1 - y0) / S.pitch, steps = Math.round(turns * m.n(44, 16)), spiral = range(steps + 1, (i) => { const u = i / steps, a = S.az * RAD - u * turns * TAU, y = lerp(y0, y1, u), r = probe.wireRadius(y); return [r * Math.cos(a), y, r * Math.sin(a)]; });
  const spokes = range(Math.floor(turns * 2) - 1, (i) => { const u = (i + 0.72) / (turns * 2), y = lerp(y0, y1, u), a = S.az * RAD - u * turns * TAU, r = probe.wireRadius(y); return [r * Math.cos(a), y, r * Math.sin(a)]; }).filter((p) => p[1] > S.foot + 1);
  const screw = m.part('Screw', { zh: '螺旋與中軸', step: 'form', tech: '螺旋掃掠', at: [S.x, 0, S.z], explode: [-60, 0, 40], whole: true, note: '每轉一圈，鋼珠升高 56.5 mm' },
    K.mesh(K.lathe([[0, B.h - 2], [S.shaft, B.h - 2], [S.shaft, S.bridge + 20], [S.shaft - 0.8, S.bridge + 20.8], [0, S.bridge + 20.8]], { seg: m.n(28) }), M.steel), K.mesh(K.merge(wire(spiral, S.wire, 12), dot(spiral[0], S.wire * 1.02), dot(spiral[steps], S.wire * 1.02)), M.brass),
    K.mesh(K.merge(...spokes.flatMap((p) => [K.sweep([[0, p[1], 0], p], { r: 0.9, seg: 2, ring: 7 }), move(K.cyl(S.shaft + 1.3, 5, { seg: m.n(20), bevel: 0.7 }), [0, p[1] - 2.5, 0])])), M.satin));
  m.part('Bearing', { zh: '下軸承座', tech: '車削', explode: [-60, -40, 40], note: '頂緣剛好托住等在軌道盡頭的那一顆' }, K.at(K.mesh(K.lathe([[S.shaft + 0.3, B.h], [16.2, B.h], [16.2, B.h + 2.4], [14.8, B.h + 3.6], [14.8, B.h + 15.5], [16.2, B.h + 16.6], [16.2, S.foot - 3.9], [15.4, S.foot - 3.2], [S.shaft + 0.3, S.foot - 3.2]], { seg: m.n(44) }), M.satin), [S.x, 0, S.z]));
  const guides = S.rings.flatMap((y) => [-1, 1].map((side) => { const s = y - S.foot, p = T.top.rail(side, s, s + 1, 1)[0], a = Math.atan2(p[2] - S.z, p[0] - S.x); return dot([lerp(p[0], S.x + S.pillar * Math.cos(a), 0.55), y, lerp(p[2], S.z + S.pillar * Math.sin(a), 0.55)], 1.9); }));
  const disc = K.xf(K.extrude(K.circlePts(S.pillar + 4.5, m.n(64)), 5, { bevel: 0.8, holes: S.pillars.map((a, i) => { const b = S.pillars[(i + 1) % 3] + (i === 2 ? 360 : 0), lo = -(a + 17) * RAD, hi = -(b - 17) * RAD; return [...range(12, (k) => [25 * Math.cos(lerp(lo, hi, k / 11)), 25 * Math.sin(lerp(lo, hi, k / 11))]), ...range(8, (k) => [13.5 * Math.cos(lerp(hi, lo, k / 7)), 13.5 * Math.sin(lerp(hi, lo, k / 7))])]; }) }), { p: [S.x, S.bridge + 0.5, S.z], r: [-90, 0, 0] });
  m.part('LiftFrame', { zh: '升降機立柱與箍圈', tech: '掃掠＋擠出', explode: [-110, 20, -30] }, K.mesh(K.merge(rods('LiftFrame'), disc, S.rings.map((y) => K.xf(K.torus(S.pillar, 1.3, { seg: m.n(64), ring: m.n(8, 5) }), { p: [S.x, y, S.z], r: [90, 0, 0] }))), M.iron), K.mesh(K.merge(...guides), M.brass), feet(near('LiftFrame')),
    K.instances(K.lathe([[0, 0], [3.1, 0], [3.1, 1.4], [2.6, 2.6], [1.4, 3.6], [0, 4]], { seg: m.n(20) }), M.brass, S.pillars.map((a) => K.mat4({ p: [S.x + S.pillar * Math.cos(a * RAD), S.bridge + 3, S.z + S.pillar * Math.sin(a * RAD)] }))));

  // ---------------------------------------------------------------- 4. crank, ratchet and pawl
  const wheel = K.extrude(range(TEETH * 4, (i) => { const k = i % 4, a = (Math.floor(i / 4) + [0, 0.33, 0.66, 0.985][k]) / TEETH * TAU, r = 13.2 - 2.4 * [0, 0.33, 0.66, 1][k]; return [r * Math.cos(-a), r * Math.sin(-a)]; }).reverse(), 3.2, { bevel: 0.25 });
  const ratchet = m.part('Ratchet', { zh: '棘輪', step: 'detail', tech: '擠出', at: [S.x, 0, S.z], explode: [-20, 60, 20], whole: true, note: '16 齒，只能往上送' }, K.mesh(K.merge(K.xf(wheel, { p: [0, S.bridge + 5.4, 0], r: [-90, 0, 0] }), move(K.cyl(7, 2, { seg: m.n(28), bevel: 0.4 }), [0, S.bridge + 7, 0])), M.brass));
  const crank = m.part('Crank', { zh: '曲柄', step: 'part', tech: '扁掃掠＋車削', at: [S.x, 0, S.z], explode: [-20, 100, 20], whole: true }, K.mesh(K.merge(
    K.sweep([[0, S.bridge + 13.5, 0], [S.crank * 0.35, S.bridge + 14.6, 0], [S.crank * 0.7, S.bridge + 14.2, 0], [S.crank, S.bridge + 13, 0]], { seg: m.n(24, 8), up: [0, 1, 0], shape: (t) => K.superellipse(1.7, lerp(4.6, 3.4, t), 3, m.n(20, 10)) }), move(K.lathe([[0, 0], [7.4, 0], [7.4, 5], [6, 7.4], [5.2, 8], [5.2, 10], [0, 10]], { seg: m.n(32) }), [0, S.bridge + 9.2, 0]), move(K.cyl(4.6, 5, { seg: m.n(24), bevel: 0.8 }), [S.crank, S.bridge + 10.4, 0])), M.brass));
  const knobShape = [[0, 0], [2.6, 0], [2.8, 1.4], [4.4, 3], [6.4, 6.4], [7.4, 10.4], [7, 14.6], [5, 18], [2.4, 19.7], [0, 20]];
  const knob = m.part('CrankKnob', { zh: '曲柄木把手', tech: '車削', at: [S.x, 0, S.z], explode: [-20, 130, 20], whole: true }, K.at(K.mesh(K.lathe(K.spline(knobShape).points(26), { seg: m.n(32), crease: 60 }), M.knob), [S.crank, S.bridge + 16, 0]), K.at(K.mesh(K.lathe([[0, 0], [3.2, 0], [3.2, 0.9], [0, 0.9]], { seg: 20 }), M.brass), [S.crank, S.bridge + 15.3, 0]));
  const pawlAt = [S.x - 16.4, S.bridge + 5.4, S.z + 11.5], pawl = m.part('Pawl', { zh: '棘爪與彈簧片', step: 'detail', tech: '擠出', at: pawlAt, explode: [10, 60, -20] },
    K.mesh(K.xf(K.extrude([[2.6, 0], [1.8, 1.9], [0, 2.6], [-3, 2], [-9.5, -0.2], [-10.6, -2.6], [-8.6, -2.3], [-3.4, -2], [0, -2.6], [1.8, -1.9]].map(([x, y]) => [x, -y]), 2.6, { bevel: 0.3 }), { r: [-90, 0, 0] }), M.steel), K.mesh(move(K.cyl(1.5, 4.2, { seg: 16, bevel: 0.3 }), [0, -2.6, 0]), M.brass));
  pawl.children.forEach((o) => { o.rotation.y = -1.94; o.scale.set(1.13, 1, 1.13); }); // its tip leans on the wheel where the teeth come from, so they can pass one way only

  // ---------------------------------------------------------------- 5. rails
  m.part('TopRail', { zh: '導桿與頂軌（同一對線）', step: 'form', tech: '沿路徑掃掠', explode: [-20, 90, 60] }, line('top'));
  m.part('FunnelRail', { zh: '進漏斗的短軌', tech: '沿路徑掃掠', explode: [70, 70, 30] }, line('a1'));
  m.part('LoopRail', { zh: '俯衝、環圈與盤升', step: 'form', tech: '沿路徑掃掠', explode: [-90, 50, 100], note: '環圈是水滴形，頂端半徑小，球才壓得住軌' }, line('b1'));
  m.part('ZigRails', { zh: '三段折返坡', step: 'form', tech: '沿路徑掃掠', explode: [20, 60, -90] }, line('z2', 'z3', 'z4'));
  m.part('SlowRail', { zh: '慢彎', step: 'form', tech: '沿路徑掃掠', explode: [110, 10, 30] }, line('c'));
  m.part('ReturnRail', { zh: '回程與排隊軌', step: 'form', tech: '沿路徑掃掠', explode: [-90, -40, 60] }, line('ret'));

  // ---------------------------------------------------------------- 6. rods that carry them
  m.part('Masts', { zh: '兩支主桿', tech: '掃掠', explode: [0, 40, -120] }, K.mesh(rods('Masts'), M.iron), feet(near('Masts')));
  m.part('Uprights', { zh: '鵝頸支桿', tech: '掃掠', explode: [40, -20, 40] }, K.mesh(rods('Uprights'), M.iron), feet(near('Uprights')));
  m.part('ReturnPosts', { zh: '回程短柱', step: 'detail', tech: '掃掠', explode: [-90, -60, 60] }, K.mesh(rods('ReturnPosts'), M.iron), feet(near('ReturnPosts')));

  // ---------------------------------------------------------------- 7. switch: rocker with a leaning fin, stop hoop, lever with a hairpin spring
  const armLine = (side, z) => [[W.out + 2, 0], [W.in, 1], [3, 1]].map(([x]) => [side * x, W.high - Math.tan(W.droop * RAD) * (x - W.in) - REACH / Math.cos(W.droop * RAD), z]);
  const rocker = m.part('Rocker', { zh: '翻板岔口', tech: '掃掠＋擠出', at: [W.x, W.y, W.z], explode: [20, 110, 40], whole: true, note: '每一顆把它壓向自己這邊，下一顆就走另一邊' }, K.mesh(K.merge(...[-1, 1].flatMap((z) => { const P = [...armLine(-1, z * GAUGE / 2), ...armLine(1, z * GAUGE / 2).reverse()]; return [K.sweep(P, { r: WIRE, seg: m.n(40, 12), ring: m.n(10, 6) }), dot(P[0], WIRE * 1.04, 8), dot(P[5], WIRE * 1.04, 8), K.sweep([[0, 0, z * GAUGE / 2], [0, 7, z * GAUGE / 2]], { r: 1, seg: 2, ring: 8 })]; }), K.xf(K.cyl(2.6, 12, { seg: m.n(20), bevel: 0.6 }), { p: [0, 0, -6], r: [90, 0, 0] })), M.brass),
    K.mesh(K.merge(K.xf(K.extrude(K.roundPoly([[-5.4, 4], [5.4, 4], [3.2, W.fin - 1.5], [-3.2, W.fin - 1.5]], 1.4), 1.3, { bevel: 0.3 }), { r: [0, 90, 0] }), K.xf(K.cyl(1.4, 6.4, { seg: 14, bevel: 0.6 }), { p: [0, W.fin - 1.4, -3.2], r: [90, 0, 0] })), M.steel));
  m.part('SwitchStop', { zh: '擋圈與軸', tech: '掃掠', explode: [20, 110, -10] }, K.mesh(K.merge(K.sweep(hoopLine(W), { r: 1.1, seg: m.n(44, 14), ring: m.n(8, 5) }), K.sweep(stopLine(W), { r: 1.1, seg: m.n(16, 6), ring: m.n(8, 5) }), K.sweep([[W.x - 13, W.y - 4, -11.4], [W.x, W.y - 1, -12], [W.x + 13, W.y - 4, -11.4]], { r: 1.1, seg: 14, ring: 8 }), K.xf(K.cyl(1.7, 32, { seg: 18, bevel: 0.5 }), { p: [W.x, W.y, -14.5], r: [90, 0, 0] })), M.iron));
  const lever = m.part('Lever', { zh: '方向撥桿', tech: '掃掠＋車削', at: [W.x, W.y, W.z + 13], explode: [-30, 60, 120], whole: true, note: '往左或往右撥，彈簧就把翻板壓在那一邊' }, K.mesh(K.merge(K.xf(K.cyl(3.6, 4.4, { seg: m.n(24), bevel: 0.6 }), { p: [0, 0, -2.2], r: [90, 0, 0] }), K.sweep([[0, 0, 0], [0, -12, 1.2], [0, -21, 1.4]], { r: 1.2, seg: 10, ring: 9 })), M.brass), K.at(K.mesh(K.lathe(K.spline([[0, 0], [2.2, 0.4], [3.4, 3], [2.9, 7], [1.8, 10], [0, 10.4]]).points(16), { seg: 20, crease: 60 }), M.knob), [0, -30, 1.4]),
    K.mesh(K.sweep(range(44, (i) => { const a = i / 43 * TAU * 3.25; return i < 41 ? [4.6 * Math.cos(a), 4.6 * Math.sin(a), -2.4 - i * 0.09] : [4.6 * Math.cos(a) + (i - 40) * 1.6, 4.6 * Math.sin(a) + (i - 40) * 1.2, -6]; }), { r: 0.45, raw: true, ring: 5 }), M.steel));

  // ---------------------------------------------------------------- 8. funnel of stacked rings
  const prof = funnelProfile(), nor = prof.map((_, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); return [-d[1] / l, d[0] / l]; }), centre = prof.map(([r, y], i) => (i ? [r + nor[i][0] * 0.8, y + nor[i][1] * 0.8] : [r, y])); // the balls touch the inside of the wires, so the wires sit half a thickness out
  m.part('Funnel', { zh: '漩渦漏斗', step: 'form', tech: '圓環堆疊', at: [U.x, 0, U.z], explode: [70, 90, -50], note: '口緩底陡，越往中間轉得越快' }, K.mesh(K.merge(...centre.slice(1).map(([r, y]) => K.xf(K.torus(r, 0.8, { seg: m.n(24 + r * 0.95, 14), ring: m.n(7, 4) }), { p: [0, y, 0], r: [90, 0, 0] }))), M.steel),
    K.mesh(K.merge(K.xf(K.torus(centre[0][0], 1.5, { seg: m.n(96), ring: m.n(9, 5) }), { p: [0, centre[0][1], 0], r: [90, 0, 0] }), range(6, (k) => { const a = k / 6 * TAU + 0.42; return K.sweep(centre.map(([r, y], i) => { const q = r + nor[i][0] * (i ? 1.7 : 0), h = y + nor[i][1] * (i ? 1.7 : 0); return [q * Math.cos(a), h, q * Math.sin(a)]; }), { r: 0.95, raw: true, ring: m.n(7, 4) }); }), move(K.lathe([[10.6, 0], [12.4, 0], [12.4, 5], [10.6, 5]], { seg: m.n(40) }), [0, U.exit - 3, 0])), M.brass));
  m.part('FunnelStand', { zh: '漏斗支架', tech: '掃掠', explode: [70, 20, -110] }, K.mesh(rods('FunnelStand'), M.iron), feet(near('FunnelStand')));

  // ---------------------------------------------------------------- 9. eight bars on felt
  const longAt = (i) => lerp(...A.long, i / (A.count - 1)), node = (i) => 0.276 * longAt(i);
  const barsPart = m.part('Bars', { zh: '八根音條', step: 'form', tech: '圓角方塊', explode: [70, 0, 110], note: '越下面越長，音越低；墊在離端 22% 的節點上' }), bars = range(A.count, (i) => { const g = K.at(K.group(K.mesh(K.xf(K.box(A.wide, A.thick, longAt(i), 1.3, m.n(3, 1)), { p: [0, -A.thick / 2, 0] }), M.bar)), [A.x - A.pitch * i, A.y - A.drop * i, A.z]); g.name = `Bar${i + 1}`; barsPart.add(g); return g; });
  const pins = range(A.count, (i) => [-1, 1].map((s) => [A.x - A.pitch * i, A.y - A.drop * i, A.z + s * node(i)])).flat();
  m.part('BarPins', { zh: '毛氈墊與銷釘', step: 'detail', tech: '車削陣列', explode: [70, -14, 110] }, K.instances(K.cyl(3.3, 2.2, { seg: m.n(16), bevel: 0.5 }), M.felt, pins.map(([x, y, z]) => K.mat4({ p: [x, y - A.thick - 2.25, z] }))), K.instances(K.lathe([[0, 0], [2.1, 0], [2.1, 0.5], [1.4, 1.2], [0, 1.4]], { seg: m.n(16) }), M.brass, pins.map(([x, y, z]) => K.mat4({ p: [x, y + 0.05, z] }))));
  const guard = (side) => { const g = guardLines(A, side); return [K.sweep(g.rail, { r: 0.9, seg: m.n(50, 12), ring: m.n(8, 5) }), ...g.posts.map((p) => K.sweep(p, { r: 0.8, seg: 8, ring: 7 }))]; };
  m.part('BarFrame', { zh: '音條架與護線', tech: '掃掠', explode: [70, -40, 100] }, K.mesh(rods('BarFrame'), M.iron), K.mesh(K.merge(...guard(-1), ...guard(1)), M.brass), feet(near('BarFrame')));

  // ---------------------------------------------------------------- 10. the beam that counts to three
  const slope = Math.tan(E.fall * RAD), onBeam = (w, z) => [-(w + E.near), E.high - slope * w - REACH / Math.cos(E.fall * RAD), z], tie = (w) => { const [x, y] = onBeam(w, 0); return new THREE.Matrix4().makeRotationY(Math.PI / 2).premultiply(new THREE.Matrix4().makeRotationZ(E.fall * RAD)).setPosition(x, y + REACH, 0); };
  const beam = m.part('Beam', { zh: '數到三的斜樑', tech: '掃掠＋車削', at: [E.x, E.y, E.z], explode: [-40, -10, 130], whole: true, note: '兩顆壓不動配重，第三顆一到就翻' }, K.mesh(K.merge(...[-1, 1].flatMap((s) => { const z = s * GAUGE / 2, P = [[6, 1.5, z], [2, 4.4, z], onBeam(0, z), onBeam(20, z), onBeam(40, z), onBeam(E.long + 1, z)]; return [K.sweep(P, { r: WIRE, seg: m.n(40, 12), ring: m.n(10, 6) }), dot(P[5], WIRE * 1.04, 8)]; }), K.sweep([[0, 0, 0], [14, 2.6, 0], [E.cx, E.cy, 0]], { r: 1.7, seg: 12, ring: 10 }), K.xf(K.cyl(3.4, 17, { seg: m.n(24), bevel: 0.7 }), { p: [0, 0, -8.5], r: [90, 0, 0] })), M.brass), K.instances(stirrup, M.brass, [8, 24, 40, 52].map(tie)),
    K.mesh(K.xf(K.lathe([[0, 0], [E.disc[0] - 1, 0], [E.disc[0], 1], [E.disc[0], 6.4], [E.disc[0] - 0.8, 7], [E.disc[0], 7.6], [E.disc[0], E.disc[1] - 7.6], [E.disc[0] - 0.8, E.disc[1] - 7], [E.disc[0], E.disc[1] - 6.4], [E.disc[0], E.disc[1] - 1], [E.disc[0] - 1, E.disc[1]], [0, E.disc[1]]], { seg: m.n(40) }), { p: [E.cx, E.cy, -E.disc[1] / 2], r: [90, 0, 0] }), M.satin), K.mesh(K.xf(K.cyl(1.5, E.stand * 2 + 5, { seg: 16, bevel: 0.5 }), { p: [0, 0, -E.stand - 2.5], r: [90, 0, 0] }), M.steel));
  m.part('BeamStand', { zh: '斜樑軸架與擋弓', tech: '掃掠', explode: [-40, -40, 120] }, K.mesh(K.merge(rods('BeamStand'), [-1, 1].map((s) => K.xf(K.torus(2.6, 1.1, { seg: m.n(24), ring: 8 }), { p: [E.x, E.y, E.z + s * E.stand] }))), M.iron), feet(near('BeamStand')));

  // ---------------------------------------------------------------- 11. gate: a pin that slides through the lowest ring of the lift
  const out = V([G[0] - S.x, 0, G[2] - S.z]).normalize(), pinLow = S.foot + 10.6;
  const pin = m.part('GatePin', { zh: '擋珠銷', tech: '車削', at: [G[0], 0, G[2]], explode: [20, 0, 90], whole: true, note: '壓下去，後面的鋼珠就過不來' }, K.mesh(K.lathe([[0, pinLow], [0.7, pinLow + 0.3], [1.15, pinLow + 1.4], [1.15, D.gate.knob - 5], [0, D.gate.knob - 5]], { seg: m.n(14) }), M.steel), K.mesh(K.merge(K.lathe([[1.1, 141], [2.6, 141], [2.6, 142.6], [1.1, 142.6]], { seg: 18 })), M.brass), K.at(K.mesh(K.ball(5.6, m.n(24)), M.knob), [0, D.gate.knob, 0]));
  m.part('GateGuide', { zh: '銷子導套', step: 'detail', tech: '車削', explode: [20, -10, 70] }, K.mesh(K.merge(...[92, S.rings[0]].map((y) => move(K.lathe([[1.4, -3.4], [2.5, -3.4], [2.8, -2.8], [2.8, 2.8], [2.5, 3.4], [1.4, 3.4]], { seg: m.n(18) }), [G[0], y, G[2]])), ...[-1, 1].map((s) => { const p = T.top.rail(s, 92 - S.foot, 93 - S.foot, 1)[0]; return K.sweep([[G[0] + out.x * 1.6, 92, G[2] + out.z * 1.6], [lerp(G[0], p[0], 0.6) + out.x * 1.8, 92, lerp(G[2], p[2], 0.6) + out.z * 1.8], [p[0] + out.x * 0.7, 92, p[2] + out.z * 0.7]], { r: 0.9, seg: 6, ring: 7 }); })), M.brass));

  // ---------------------------------------------------------------- 12. balls
  const maps = ballMaps(), chrome = K.mat.steel({ color: '#e6eaee', roughness: 0.62, ...maps }), gold = K.mat.brass({ color: '#e0a63f', roughness: 0.66, ...maps }), sphere = K.ball(BALL, m.n(34, 14));
  const ballPart = m.part('Balls', { zh: '十二顆鋼珠（一顆是銅的）', step: 'form', tech: '球體＋轉動圖', explode: [0, 0, 0], whole: true, note: '盯著銅色那顆看，24 秒繞完一圈' }), balls = range(D.balls, (i) => { const g = K.group(K.mesh(sphere, i === D.lead ? gold : chrome)); g.name = `Ball${i + 1}`; ballPart.add(g); return g; });

  drive(m, { balls, turners: [screw, ratchet, crank, knob], rocker, beam, bars, pawl, pin, lever });
  return m;
}
