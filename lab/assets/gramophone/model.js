// 留聲機: case (moulded profiles), horn (petalled loft along a curve), turntable (lathe), arm and crank (sweeps).
import * as K from '../../kit/index.js';
import sheet, { D } from './sheet.js';
const { mat, mesh, group, at, xf, merge, TAU } = K;

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b);
  const B = D.box, tz = D.disc.z, [ez, ey] = [D.elbow.z, D.elbow.y];

  // ---------------------------------------------------------------- materials
  const walnut = mat.lacquer('#ffffff', { map: K.wood({ base: '#7a4a2a', dark: '#40220f', light: '#a06a3c', seed: 4, rings: 5, repeat: [1, 1] }), clearcoatRoughness: 0.16 });
  const dark = mat.lacquer('#ffffff', { map: K.wood({ base: '#4e2c18', dark: '#2a150a', light: '#6d4022', seed: 9, rings: 4 }), roughness: 0.55, clearcoat: 0.45, clearcoatRoughness: 0.32 });
  const brass = mat.brass({ roughness: 0.22 }), brassDull = mat.brass({ color: '#b98a3a', roughness: 0.42 }), steel = mat.steel();
  const claret = mat.lacquer('#6d1624', { metalness: 0.25, roughness: 0.34, side: K.THREE.DoubleSide }), throat = mat.lacquer('#ffffff', { vertexColors: true, metalness: 0.3, roughness: 0.42, clearcoat: 0.7, side: K.THREE.DoubleSide });
  const shellac = mat.plastic('#141517', { roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 }), felt = mat.cloth('#2c5844');

  // ---------------------------------------------------------------- 1. the horn's centre line
  // a frame along the centre line: position and the in-plane normal
  const H = D.horn, line = K.spline(H);
  function centre(t) { const c = line(t), a = line(Math.max(0, t - 0.01)), b = line(Math.min(1, t + 0.01)), l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { z: c[0], y: c[1], r: c[2], nz: -(b[1] - a[1]) / l, ny: (b[0] - a[0]) / l, tz: (b[0] - a[0]) / l, ty: (b[1] - a[1]) / l }; }
  // ---------------------------------------------------------------- 2. rough masses
  m.block(xf(K.box(B.plinth, 18, B.plinth), { p: [0, 31, 0] }), xf(K.box(B.w, 110, B.d), { p: [0, 95, 0] }), xf(K.box(B.lid, 18, B.lid), { p: [0, 159, 0] }), xf(K.cyl(D.disc.platter, 16), { p: [0, 168, tz] }),
    K.loft(H.filter((_, i) => i % 2 === 0).map(([z, y, r], i, a) => ring(centre(i / (a.length - 1)), r, 8, 0)), { n: 5, linear: true }), xf(K.box(56, 12, 12), { p: [208, 92, 40] }), xf(K.box(9, 84, 12), { p: [231, 55, 40] }));

  // ---------------------------------------------------------------- 3. the horn
  // petals grow from nothing at the throat to full at the mouth; seams sit in the valleys
  const petal = (a, t) => 1 + 0.05 * K.smooth(0.25, 1, t) * (2 * Math.abs(Math.cos(a * D.petals / 2)) ** 0.8 - 1.55);
  function point(t, a, inset = 0) {
    const c = centre(t), r = (c.r - inset) * petal(a, t), lip = K.smooth(0.93, 1, t), back = -10 * lip * lip - 5 * lip * (Math.abs(Math.cos(a * D.petals / 2)) - 0.5); // the rim curls back a little, more at the petal tips
    return [Math.cos(a) * r, c.y + Math.sin(a) * r * c.ny + back * c.ty, c.z + Math.sin(a) * r * c.nz + back * c.tz];
  }
  function ring(c, r, count, a0 = 0) { return K.range(count, (i) => { const a = a0 + TAU * i / count; return [Math.cos(a) * r, c.y + Math.sin(a) * r * c.ny, c.z + Math.sin(a) * r * c.nz]; }); }
  const ease = (u) => 1 - (1 - u) ** 1.25; // more rings near the mouth, where it flares
  const nu = n(90, 24), nv = n(192, 48);
  const outside = K.surface((u, v) => point(ease(u), v * TAU), nu, nv, { closeV: true }), inside = K.surface((u, v) => point(ease(u), v * TAU, 1.6), nu, nv, { closeV: true, flip: true });
  const deep = new K.THREE.Color('#1c0508'), mid = new K.THREE.Color('#7a1c28'), lit = new K.THREE.Color('#a2323a'), c = new K.THREE.Color();
  K.tint(inside, (p, q, [u]) => c.copy(deep).lerp(mid, K.smooth(0.25, 0.72, u)).lerp(lit, K.smooth(0.7, 1, u) * 0.75).clone());
  m.part('Horn', { zh: '喇叭', step: 'form', tech: '放樣：沿彎曲中心線的八瓣截面', explode: [0, 210, -70], note: '截面半徑與中心線直接讀三視圖的側視；瓣形由喉部的 0 漸增到口部' }, mesh(outside, claret), mesh(inside, throat));
  const seams = K.range(D.petals, (i) => { const a = (i + 0.5) / D.petals * TAU; return K.sweep(K.range(40, (k) => point(0.14 + 0.855 * k / 39, a, 0)), { r: (t) => 0.9 + 1.5 * t, seg: n(80, 20), ring: 6 }); });
  const seamsIn = K.range(D.petals, (i) => { const a = (i + 0.5) / D.petals * TAU; return K.sweep(K.range(30, (k) => point(0.5 + 0.495 * k / 29, a, 2.2)), { r: (t) => 0.6 + 1.2 * t, seg: n(60, 16), ring: 6 }); });
  const rim = K.sweep(K.range(160, (i) => point(1, TAU * i / 160, 0.6)), { r: 3.1, closed: true, seg: n(320, 96), ring: 8 });
  m.part('HornGilding', { zh: '瓣縫與口緣描金', step: 'detail', tech: '掃掠：沿曲面取線', explode: [0, 210, -70] }, mesh(merge(...seams, ...seamsIn, rim), brass));
  // collar where the horn slips over the bracket
  const c0 = centre(0), q = K.aim([0, c0.ty, c0.tz]).normalize();
  const collar = mesh(K.lathe([[13, -16], [19, -16], [20.5, -13], [18, -9], [16.5, -2], [16.5, 10], [18.5, 12], [18.5, 17], [15, 19], [14, 19]], { seg: n(40, 16) }), brass); collar.quaternion.copy(q); collar.position.set(0, c0.y, c0.z);
  m.part('HornCollar', { zh: '喇叭接環', tech: '車削', explode: [0, 120, -70] }, collar);

  // ---------------------------------------------------------------- 4. the case
  const out = (w) => K.rrect(w, w, 9);
  m.part('Carcase', { zh: '箱身', step: 'form', tech: '線腳：輪廓沿剖面擠出', explode: [0, 0, 0] }, mesh(K.boxUV(K.mould(out(B.w), [[0, 40], [0, B.y1]]), 380), walnut));
  m.part('Plinth', { zh: '底座線腳', step: 'form', tech: '線腳', explode: [0, -70, 0] }, mesh(K.boxUV(K.mould(out(B.w), [[10, 22], [10, 30], [8, 33], [8, 35], [4, 37], [2, 41], [0, 46]]), 380), dark));
  m.part('Lid', { zh: '線腳上蓋', step: 'form', tech: '線腳', explode: [0, 60, 0] }, mesh(K.boxUV(K.mould(out(B.w), [[0, 142], [2, 146], [6, 149], [7, 151], [7, 153], [11, 155], [13, 158.5], [13, 161], [11, 164.5], [8, 166], [4, 167], [2, 168]]), 380), dark));
  const foot = K.lathe([[0, 0], [12, 0], [16, 3], [17, 8], [15, 13], [9, 16], [9, 18], [13, 20], [13, 24], [0, 24]], { seg: n(28, 12) });
  m.part('Feet', { zh: '銅腳', tech: '車削＋陣列', explode: [0, -130, 0] }, K.instances(foot, brassDull, [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => K.mat4({ p: [x * D.feet.at, 0, z * D.feet.at] }))));
  // gilt line and medallion on every face, corner beads
  const frame = K.rrect(B.w - 52, 76, 10, 4).map(([x, y]) => [x, y + 96, B.w / 2]), inner = K.rrect(B.w - 66, 62, 7, 4).map(([x, y]) => [x, y + 96, B.w / 2]);
  const face = merge(K.sweep(frame, { r: 1.5, closed: true, raw: true, ring: 6 }), K.sweep(inner, { r: 0.7, closed: true, raw: true, ring: 5 }));
  m.part('Inlay', { zh: '箱面金線', step: 'detail', tech: '掃掠＋陣列', explode: [0, 0, 0] }, K.instances(face, brass, [0, 90, 180, 270].map((r) => K.mat4({ r: [0, r, 0] }))));
  const oval = K.range(48, (i) => [42 * Math.cos(TAU * i / 48), 22 * Math.sin(TAU * i / 48)]);
  const medal = merge(xf(K.extrude(oval, 3, { bevel: 1.1 }), { p: [0, 96, B.w / 2 + 1] }), K.sweep(oval.map(([x, y]) => [x * 0.86, 96 + y * 0.8, B.w / 2 + 2.8]), { r: 0.7, closed: true, raw: true, ring: 5 }));
  const lyre = K.sweep([[-9, 104, 0], [-13, 97, 0], [-9, 88, 0], [0, 84, 0], [9, 88, 0], [13, 97, 0], [9, 104, 0]].map(([x, y]) => [x, y, B.w / 2 + 3]), { r: 1.1, seg: 40, ring: 6 });
  m.part('Medallion', { zh: '銅牌', step: 'detail', tech: '擠出＋掃掠', explode: [0, 0, 90] }, mesh(medal, brass), mesh(merge(lyre, ...[-5, 0, 5].map((x) => K.sweep([[x, 86, B.w / 2 + 3], [x, 106, B.w / 2 + 3]], { r: 0.55, seg: 2, ring: 5, raw: true }))), mat.metal('#6b4a1c', { roughness: 0.5 })));

  // ---------------------------------------------------------------- 5. turntable and record (its own pivot, so it can spin)
  const R = D.disc.r, y0 = D.disc.y - 4 - B.lidY;
  const platter = K.lathe([[0, 0], [20, 0], [22, 3], [D.disc.platter - 6, 4], [D.disc.platter - 1, 5.5], [D.disc.platter, 8], [D.disc.platter - 1, y0 - 1.2], [D.disc.platter - 3, y0], [0, y0]], { seg: n(96, 32) });
  // a groove is a real ripple: 44 rings, 0.35 mm deep, enough for the light to run round the disc
  const groove = K.range(89, (i) => [R - 5 - i * (R - 5 - D.disc.label - 6) / 88, y0 + 3.4 + (i % 2 ? -0.35 : 0.1) * (i % 22 < 2 ? 0.2 : 1)]);
  const record = K.lathe([[0, y0], [R - 1, y0], [R, y0 + 1.2], [R, y0 + 2.6], [R - 1.2, y0 + 3.6], ...groove, [D.disc.label, y0 + 3.4], [0, y0 + 3.4]], { seg: n(128, 40), crease: 60 });
  const label = K.texture(K.canvas(512, 512, (g) => { g.fillStyle = '#7c1f2d'; g.fillRect(0, 0, 512, 512); g.translate(256, 256); g.strokeStyle = g.fillStyle = '#e8c477'; for (const r of [236, 222, 90]) { g.lineWidth = r === 236 ? 6 : 2; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } g.font = '700 40px Georgia, serif'; g.textAlign = 'center'; const s = 'ASSET LAB RECORDS'; [...s].forEach((ch, i) => { g.save(); g.rotate((i - (s.length - 1) / 2) * 0.165); g.fillText(ch, 0, -172); g.restore(); }); g.font = '600 30px Georgia, serif'; g.fillText('78 R.P.M.', 0, 142); g.font = 'italic 26px Georgia, serif'; g.fillText('Morning Glory', 0, 182); }), { color: true, wrap: false });
  const labelDisc = K.flat(K.circlePts(D.disc.label - 1.5, 64)); { const p = labelDisc.attributes.position, t = labelDisc.attributes.uv; for (let i = 0; i < p.count; i++) t.setXY(i, p.getX(i) / 99 + 0.5, p.getY(i) / 99 + 0.5); }
  xf(labelDisc, { r: [-90, 0, 0], p: [0, y0 + 3.75, 0] });
  const spin = m.part('Turntable', { zh: '轉盤與唱片', tech: '車削（溝槽是真的起伏）', at: [0, B.lidY, tz], explode: [0, 150, 60] });
  spin.add(mesh(platter, brass), mesh(xf(K.cyl(D.disc.platter - 4, 1), { p: [0, y0 - 0.6, 0] }), felt), mesh(record, shellac), mesh(labelDisc, mat.paint('#ffffff', { map: label, roughness: 0.6 })), mesh(xf(K.lathe([[0, 0], [3.4, 0], [3.4, 7], [2.4, 9.5], [0, 10.5]], { seg: 20 }), { p: [0, y0 + 3.4, 0] }), steel));

  // ---------------------------------------------------------------- 6. bracket, tone arm, soundbox
  const flange = K.lathe([[0, 0], [30, 0], [30, 3], [27, 6], [22, 8], [18, 14], [15.5, 24], [14.5, 34], [14.5, 40], [17, 42], [17, 48], [14, 50], [0, 50]], { seg: n(48, 20) });
  const bolt = K.lathe([[0, 0], [3.4, 0], [3.4, 2], [2.2, 3.4], [0, 3.8]], { seg: 14 });
  m.part('Bracket', { zh: '托架', tech: '車削', explode: [0, 60, -110] }, at(mesh(flange, brass), [0, ey, ez]), K.instances(bolt, steel, K.range(6, (i) => K.mat4({ p: [25 * Math.cos(TAU * i / 6), ey + 3.5, ez + 25 * Math.sin(TAU * i / 6)] }))));
  const pivot = [0, 206, ez + 10], arm = m.part('ToneArm', { zh: '唱臂', tech: '掃掠：變徑管', at: pivot, explode: [90, 110, 60] }), L = (p) => p.map((v, i) => v - pivot[i]);
  const to = D.arm.to, path = [[0, 206, ez + 8], [6, 214, ez + 40], [26, 226, -70], [48, 226, 10], [58, 216, 66], to].map(L);
  arm.add(mesh(K.sweep(path, { r: (t) => K.lerp(9.5, 6.2, t), seg: n(80, 24), ring: n(18, 8) }), brass));
  for (const t of [0.12, 0.9]) { const s = K.spline(path), p = s(t), a = s(t - 0.02), b = s(t + 0.02); const r = mesh(K.lathe([[7, -4], [K.lerp(12, 8.6, t), -4], [K.lerp(12.5, 9.2, t), 0], [K.lerp(12, 8.6, t), 4], [7, 4]], { seg: 24 }), brassDull); r.position.set(...p); r.quaternion.copy(K.aim(b.map((v, i) => v - a[i]))); arm.add(r); }
  const box = K.lathe([[0, -7], [17, -7], [20, -5], [20, 5], [18.5, 7], [15, 7], [14.4, 5.4], [0, 5.2]], { seg: n(48, 20) }), mica = K.lathe([[0, 5.6], [14.2, 5.6]], { seg: 32 });
  const sound = group(mesh(box, brass), mesh(mica, mat.pane('#e8e2cf', { opacity: 0.55 })), K.instances(bolt, steel, K.range(6, (i) => K.mat4({ p: [16.6 * Math.cos(TAU * i / 6), 6.6, 16.6 * Math.sin(TAU * i / 6)], s: 0.42 }))), mesh(K.sweep([[0, 8, 0], [0, 9.4, -7], [0, 7, -17], [0, 0, -24]], { r: 1.3, seg: 16, ring: 6 }), steel));
  sound.position.set(...L(to)); sound.rotation.set(0, 0, -Math.PI / 2 + 0.12); arm.add(sound);
  arm.add(mesh(K.sweep([L([60, 189, 92]), L([58, 184.4, 90])], { r: (t) => 0.9 - 0.6 * t, seg: 3, ring: 6 }), steel));

  // ---------------------------------------------------------------- 7. crank
  const cr = D.crank, crank = m.part('Crank', { zh: '搖柄', tech: '掃掠＋車削', at: [B.w / 2, cr.y, cr.z], explode: [110, 0, 0] }), X = cr.out - B.w / 2 - 5;
  crank.add(mesh(K.sweep([[0, 0, 0], [X - 12, 0, 0], [X - 2, -3, 0], [X, -14, 0], [X, -cr.drop, 0]], { r: 4.8, seg: n(50, 16), ring: n(14, 8) }), brass), at(mesh(K.lathe([[0, 0], [15, 0], [15, 3], [11, 6], [8, 7], [7, 11], [0, 11]], { seg: 32 }), brassDull), [0, 0, 0], [0, 0, -90]),
    at(mesh(K.lathe([[0, 0], [5, 0], [7, 4], [10, 14], [11, 22], [9.5, 29], [5, 32], [0, 32.6]], { seg: 28 }), dark), [X, -cr.drop, 0], [0, 0, -90]), at(mesh(K.ball(5.6, 16), brass), [X, -cr.drop, 0]));

  // ---------------------------------------------------------------- motions
  const T = 60 / 78; // one turn at 78 rpm
  m.motion('Play', { zh: '播放', period: T * 6, trigger: 'Turntable' }, (t) => { const k = t / (T * 6) * TAU; spin.rotation.y = -t / T * TAU; arm.rotation.y = -0.02 + 0.012 * Math.sin(k); arm.position.y = pivot[1] + 0.35 * Math.sin(k * 6); });
  m.motion('Wind', { zh: '上發條', period: 4, trigger: 'Crank', sounds: Array.from({ length: 12 }, (_, i) => ({ t: i / 3, kind: 'ratchet', gain: 0.5 })) }, (t) => { crank.rotation.x = -(t / 4) * TAU * 3; });
  // lift first, then swing: the needle must never drag across the record
  m.control('ToneArm', { zh: '唱臂', time: 1.1, sound: 'click', sound2: 'thud', names: ['抬起移開', '放回唱片'] }, (v) => { const up = Math.min(1, v * 2.5), out = Math.max(0, (v - 0.35) / 0.65), e = out * out * (3 - 2 * out); arm.rotation.set(-0.16 * up, -0.62 * e, 0); });
  return m;
}
