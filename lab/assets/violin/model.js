// 小提琴: two plates grown from one outline (plate.js), ribs that follow the same outline, neck / pegbox / scroll as one skin from
// pairs of points, a bow, a stand. All numbers come from D in sheet.js. The violin's own origin is the bottom edge of its body.
import * as K from '../../kit/index.js';
import sheet, { D, bodyOutline, fSlit, fOutline, longArch, fieldHalf, crossArch, boardZ, boardHalf, turnAt, spiral, bowAt } from './sheet.js';
import { inset, insetClean, distanceTo, field, plate, wall } from './plate.js';
import { spruce, back as backWood, strip, plateUV, TILE } from './wood.js';
const { mat, mesh, group, at, xf, merge, range, lerp, clamp, smooth, TAU, RAD, THREE } = K;

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), fine = 1 / Math.sqrt(detail);
  const B = D.body, S = D.scroll, T = D.stand, LIFT = [0, D.lift, 0];
  const violin = (name, o, ...parts) => m.part(name, { ...o, at: LIFT }, ...parts); // drawn in the violin's coordinates

  // ---------------------------------------------------------------- 1. fields: everything about the body comes from the distance to its outline
  const out = bodyOutline(1.7 * fine), exact = distanceTo(out), BOX = [-110, 110, -4, 376];
  const dist = field(exact, BOX, 1), holeAt = (x, y) => fSlit(Math.abs(x), y);
  // long arch x cross arch, faded out before the edge, then blurred: the blur melts the creases where the two bouts meet
  const arch = [0, 1].map((side) => { const f = field((x, y) => longArch(y)[side] * crossArch(Math.abs(x) / fieldHalf(y)) * smooth(4, 13, dist(x, y)), BOX, 1.5, 3); return (x, y) => f(x, y) * smooth(2.5, 8, dist(x, y)); });
  const LIP = 1.9, lip = (d) => (d >= LIP ? 0 : -1.7 * (1 - Math.sqrt(Math.max(0, 1 - (1 - Math.max(0, d) / LIP) ** 2)))); // rounded edge
  const groove = (d) => -B.channel * smooth(LIP, 6.4, d); // the channel; the arch rises out of it, which is the recurve
  const ribAt = (y) => lerp(B.ribs[0], B.ribs[1], clamp(y / B.length));
  const near = (x, y) => { const d = dist(x, y); return d > 12 ? d : exact(x, y); }; // the slow exact distance only where it shows
  const topZ = (x, y) => { const d = near(x, y); return B.edge + lip(d) + groove(d) + arch[0](x, y); };
  const NB = D.neck.button, outB = withButton(out), exactB = distanceTo(outB); // the back carries the button that the heel is glued to
  const backZ = (x, y) => -(ribAt(y) + B.edge + (near(x, y) > 12 ? 0 : lip(exactB(x, y))) + groove(near(x, y)) + arch[1](x, y));
  function withButton(P) { const h = NB.half, c = NB.top - h * 0.86, cap = range(25, (i) => { const a = Math.PI * i / 24; return [h * Math.cos(a), c + (NB.top - c) * Math.sin(a)]; }), i0 = P.findIndex((p, i) => p[1] > 340 && p[0] < h + 0.4), i1 = P.findLastIndex((p) => p[1] > 340 && p[0] > -h - 0.4); return [...P.slice(0, i0), [h, P[i0][1]], [h, (P[i0][1] + c) / 2], ...cap, [-h, (P[i0][1] + c) / 2], [-h, P[i1][1]], ...P.slice(i1 + 1)]; }

  // ---------------------------------------------------------------- 2. materials
  const hairs = K.noise(51);
  const varnish = { roughness: 0.46, clearcoat: 1, clearcoatRoughness: 0.09, normalScale: new THREE.Vector2(0.5, 0.5) }, tiger = strip();
  const M = {
    top: mat.lacquer('#ffffff', { map: spruce(dist, holeAt), roughness: 0.5, clearcoatRoughness: 0.1 }), back: mat.lacquer('#ffffff', { ...backWood(dist), ...varnish }), maple: mat.lacquer('#ffffff', { ...tiger, ...varnish, vertexColors: true }),
    ebony: mat.plastic('#17120f', { roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.28 }), polished: mat.plastic('#140f0d', { roughness: 0.34, clearcoat: 0.9, clearcoatRoughness: 0.12 }), black: mat.paint('#0d0806', { roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.1 }), white: mat.paint('#d8b47c', { roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.1 }),
    bare: mat.paint('#ffffff', { map: K.wood({ base: '#d9b27c', dark: '#b98650', light: '#ecd0a0', seed: 6, rings: 12, streak: 0.6 }), roughness: 0.55 }), raw: mat.paint('#6b3f1f', { roughness: 0.85 }), inside: mat.paint('#a9764a', { roughness: 0.95, aoMap: K.texture(K.pixels(4, 4, () => 0.1)) }),
    label: mat.paint('#ffffff', { roughness: 0.9 }), gold: mat.gold({ color: '#dcae52', roughness: 0.24 }), brass: mat.brass({ color: '#c9a055', roughness: 0.26 }), silver: mat.metal('#d3d6d9', { roughness: 0.24 }), wound: mat.metal('#c4c9cf', { roughness: 0.34 }), steel: mat.metal('#dfe3e8', { roughness: 0.2 }), silk: mat.paint('#4b3b86', { roughness: 0.6 }), cork: mat.paint('#a5764a', { roughness: 0.95 }), leather: mat.leather('#2a1a14', { roughness: 0.62 }), pearl: mat.lacquer('#eae6e4', { roughness: 0.25, metalness: 0.15, iridescence: 0.8, iridescenceIOR: 1.6 }),
    walnut: mat.lacquer('#ffffff', { map: K.wood({ base: '#54301d', dark: '#2a150c', light: '#76472b', seed: 9, rings: 4 }), roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.5 }), stick: mat.lacquer('#ffffff', { map: K.wood({ base: '#74301a', dark: '#3e140a', light: '#94482a', seed: 12, rings: 5 }), clearcoatRoughness: 0.14 }), hair: mat.paint('#ffffff', { roughness: 0.5, map: K.texture(K.pixels(128, 8, (u) => { const k = hairs(u * 60, 1) * 0.5 + 0.5, q = 0.62 + 0.3 * k * k + 0.1 * hairs(u * 9, 4); return [q, q * 0.95, q * 0.82]; }), { color: true }) }),
  };

  for (const k of Object.values(M)) k.toJSON = () => undefined; // the lab keeps each mesh's material in userData; without this the exporter writes it, pictures and all, into the GLB as text

  // ---------------------------------------------------------------- 3. helpers for skins made of rings
  const white = (g) => K.tint(g, () => '#ffffff');
  /** Closed rings -> body, texture in millimetres so the flame keeps its real spacing. crease in degrees, null = smooth. */
  function skin(rows, { cap = true, crease = null } = {}) {
    const mid = rows.map((r) => [0, 1, 2].map((k) => r.reduce((s, p) => s + p[k], 0) / r.length)), L = [0]; for (let i = 1; i < mid.length; i++) L.push(L[i - 1] + Math.hypot(...mid[i].map((v, k) => v - mid[i - 1][k])));
    const g = K.grid(rows, { closeV: true, uv: (u, v) => [L[Math.round(u * (rows.length - 1))] / TILE[0], v] }), all = K.orient(cap ? merge(g, K.fan(rows[0]), K.fan(rows.at(-1), true)) : g); return crease ? K.soften(all, crease) : all;
  }
  const half = (ring) => [...ring, ...ring.slice().reverse().filter((p) => Math.abs(p[0]) > 1e-6).map(([x, ...r]) => [-x, ...r])]; // right half of a ring -> whole ring
  const place = (g, fn) => K.warp(g, fn, 40);

  // ---------------------------------------------------------------- 4. rough masses
  m.block(xf(K.extrude(bodyOutline(8), 42), { p: [0, D.lift, -16] }), xf(K.box(24, 270, 10), { p: [0, D.lift + 350, 18], r: [-6.9, 0, 0] }), xf(K.box(24, 130, 14), { p: [0, D.lift + 430, -5], r: [-6.9, 0, 0] }), xf(K.box(20, 66, 24), { p: [0, D.lift + 522, -18] }), xf(K.cyl(21, 34), { r: [0, 0, 90], p: [17, D.lift + 573, S.z] }),
    xf(K.box(40, 5, 33), { p: [0, D.lift + 161, 31] }), xf(K.box(T.base.w, T.base.h, T.base.d), { p: [T.base.x, 10, T.base.z] }), xf(K.cyl(3.5, D.lift + T.post.top), { p: [0, 0, T.post.z] }), xf(K.box(8, 745, 9), { r: [0, 0, D.bow.lean], p: [...bowAt(16, 372), D.bow.cup[2]] }));

  // ---------------------------------------------------------------- 5. top plate and back plate
  const holeR = fOutline(0.45 * fine), holeL = holeR.slice().reverse().map(([x, y]) => [-x, y]), holes = [holeR, holeL], PF = B.purfling, RINGS = [0.15, 0.45, 0.95, LIP, 2.9, ...PF, 6.4, 8, 10.4], stripe = (x, y) => { const d = exact(x, y); return d > PF[0] && d < PF[3] ? (d > PF[1] && d < PF[2] ? 2 : 1) : 0; };
  const underside = inset(out, 3.6), edgeWall = (P, z, dir) => K.soften(wall(P, [[0, z(2.3)], [0, z(1.2)], [0.35, z(0.4)], [1.1, z(0)], [3.6, z(0)]], { flip: dir < 0 }), 55);
  const [topSkin, topBlack, topWhite] = plate({ outline: out, holes, rings: RINGS, step: 3.3 * fine, inside: exact, hole: holeAt, height: topZ, split: stripe, uv: plateUV });
  const topWall = edgeWall(out, (z) => z, 1), topInside = plate({ outline: underside, holes, rings: [3], holeRings: [2], step: 7 * fine, inside: (x, y) => dist(x, y) - 3.6, hole: holeAt, height: arch[0], down: true })[0];
  const paint = (g) => { const p = g.attributes.position, t = g.attributes.uv; for (let i = 0; i < p.count; i++) t.setXY(i, ...plateUV(p.getX(i), p.getY(i))); return g; }; // edge walls take the colour of the plate above them
  violin('TopPlate', { zh: '面板（雲杉）', step: 'form', tech: '由輪廓長出拱面：距離場＋三角剖分', explode: [0, 0, 120], note: '高度＝長拱 × 橫拱，離邊 6 mm 內改成凹槽與圓邊；f 孔是真的開孔' },
    mesh(merge(topSkin, paint(topWall)), M.top), mesh(topInside, M.inside), mesh(merge(...holes.map((h) => K.soften(wall(h, [[0, (x, y) => topZ(x, y)], [0, (x, y) => arch[0](x, y)]], { flip: true }), 45))), M.raw));
  const inner = { of: out, inside: exact, at: RINGS.slice(5) }, nearButton = (x, y) => exactB(x, y) > 5 && (exact(x, y) > 12 || exact(x, y) < 2.4);
  const [backSkin, backBlack, backWhite] = plate({ outline: outB, rings: RINGS.slice(0, 5), more: [inner], fill: nearButton, step: 3.3 * fine, inside: exactB, height: backZ, split: stripe, uv: plateUV, down: true });
  const low = (z) => (x, y) => -ribAt(y) - z, backInside = plate({ outline: underside, rings: [3], step: 7 * fine, inside: (x, y) => dist(x, y) - 3.6, height: (x, y) => -ribAt(y) - arch[1](x, y) })[0];
  violin('BackPlate', { zh: '背板（虎紋楓木）', step: 'form', tech: '由輪廓長出拱面', explode: [0, 0, -95], note: '兩片對拼；虎紋同時畫進底層法線，清漆層保持平滑，轉動時條紋會跟著動' }, mesh(merge(backSkin, paint(edgeWall(outB, low, -1))), M.back), mesh(backInside, M.inside));
  violin('Purfling', { zh: '三層鑲線', step: 'detail', tech: '同一張剖分依離邊距離切出來', explode: [0, 0, 120], note: '和面板共用頂點，沒有縫也不會互相穿插' }, mesh(topBlack, M.black), mesh(topWhite, M.white));
  violin('PurflingBack', { zh: '背板鑲線', step: 'detail', tech: '同一張剖分依離邊距離切出來', explode: [0, 0, -95] }, mesh(backBlack, M.black), mesh(backWhite, M.white));

  // ---------------------------------------------------------------- 6. ribs, linings, blocks, sound post, bass bar, label
  const rib = insetClean(out, B.overhang, exact), C = [...rib.corners, rib.length], runs = range(C.length - 1, (i) => range(C[i + 1] - C[i] + 1, (k) => rib[(C[i] + k) % rib.length]));
  const bottom = (x, y) => -ribAt(y), RU = (s, p) => [s / TILE[0], p[2] / TILE[1]], ribs = runs.map((r) => merge(wall(r, [[0, 0], [0, (x, y) => -ribAt(y) / 2], [0, bottom]], { closed: false, uv: RU })));
  const inside = insetClean(out, B.overhang + 1.2, exact), CI = inside.corners, shelf = (z0, dir) => wall(inside, [[-1.2, (x, y) => z0(y)], [2, (x, y) => z0(y)], [2, (x, y) => z0(y) - dir * 7], [0, (x, y) => z0(y) - dir * 8.5]], { flip: dir > 0 });
  violin('Ribs', { zh: '側板', step: 'form', tech: '輪廓內縮 2.8 mm 後立起', explode: [0, 0, 0], note: '六片在琴角相接，面板與背板各多出 2.8 mm' }, mesh(white(merge(...ribs)), M.maple), mesh(wall(inside, [[0, (x, y) => -ribAt(y)], [0, 0]]), M.inside));
  const blocks = [[[-25, 7], [-12, 4.6], [12, 4.6], [25, 7], [25, 13], [18, 18], [-18, 18], [-25, 13]], [[-26, 346], [-13, 350.6], [13, 350.6], [26, 346], [26, 341], [19, 336], [-19, 336], [-26, 341]]], k0 = Math.round(15 / 1.7 / fine);
  const cornerAt = [1, 3, 6, 8].map((c) => range(2 * k0 + 2, (k) => inside[CI[c] - k0 + k])); // the corner of the ribs, closed by a straight cut
  violin('Blocks', { zh: '襯條與木塊', tech: '沿輪廓的階梯剖面＋擠出', explode: [0, 0, 0] }, mesh(merge(shelf(() => -0.05, 1), shelf((y) => -ribAt(y) + 0.05, -1)), M.bare), mesh(merge(...[...blocks, ...cornerAt].map((p) => xf(K.extrude(p, 30), { p: [0, 0, -15.5] }))), M.bare));
  const bar = skin(range(30, (i) => { const y = lerp(44, 292, i / 29), h = 2 + 9 * Math.sin(Math.PI * i / 29) ** 0.7, z = arch[0](-15, y) + 0.3; return [[-17.6, z], [-12.4, z], [-13, z - h], [-17, z - h]].map(([x, q]) => [x, y, q]); }), { crease: 30 }), post = xf(K.cyl(3.1, ribAt(155) + arch[0](17, 155) + arch[1](17, 155), { seg: 20 }), { r: [90, 0, 0], p: [17, 155, -ribAt(155) - arch[1](17, 155)] });
  violin('BassBar', { zh: '低音梁', tech: '放樣', explode: [0, 0, 60] }, mesh(bar, M.bare)); violin('SoundPost', { zh: '音柱', tech: '車削', explode: [0, 0, 30] }, mesh(post, M.bare));
  M.label.map = K.texture(K.canvas(512, 320, (g, w, h) => { g.fillStyle = '#d9c79c'; g.fillRect(0, 0, w, h); g.strokeStyle = g.fillStyle = '#2c1a0e'; g.lineWidth = 5; g.strokeRect(16, 16, w - 32, h - 32); g.lineWidth = 1.5; g.strokeRect(26, 26, w - 52, h - 52); g.textAlign = 'center'; g.font = 'italic 700 46px Georgia, serif'; g.fillText('Asset Lab', w / 2, 112); g.font = '32px Georgia, serif'; g.fillText('fecit ex mensuris', w / 2, 174); g.font = 'italic 36px Georgia, serif'; g.fillText('Anno 2026', w / 2, 240); }), { color: true, wrap: false });
  violin('Label', { zh: '琴內標籤', step: 'detail', tech: '貼圖', explode: [0, 0, -95] }, mesh(K.surface((u, v) => { const x = lerp(-59, -15, u), y = lerp(127, 154.5, v); return [x, y, -ribAt(y) - arch[1](x, y) + 0.25]; }, 8, 6), M.label));

  // ---------------------------------------------------------------- 7. neck with heel: rings between a front line and a back line
  const N = D.neck, tab = (l) => K.spline(l), nf = tab(N.front), nb = tab(N.back), nHalf = [12, 13.3, 14.6, 15.6, 16.6, 15.6, 14, 12.4, N.heel], nh = tab(nHalf.map((v) => [v])), U = n(22, 10);
  const neck = skin(range(n(80, 24), (i, N2) => { const t = i / (N2 - 1), [fy, fz] = nf(t), [by, bz] = nb(t), [w] = nh(t); return range(U, (k) => { const a = Math.PI * k / (U - 1), c = Math.cos(a), s = Math.sin(a), d = s ** 0.86; return [w * Math.sign(c) * Math.abs(c) ** 0.82 * lerp(1, 0.86, smooth(0.5, 1, t) * d), lerp(fy, by, d), lerp(fz, bz, d)]; }); }), { crease: 50 });
  violin('Neck', { zh: '琴頸與琴踵', step: 'form', tech: '放樣：前緣線＋後緣線之間的 U 形截面', explode: [0, 46, 0] }, mesh(K.tint(neck, ([, y]) => new THREE.Color('#ffffff').lerp(new THREE.Color('#ffd9a8'), smooth(380, 420, y) * smooth(490, 460, y))), M.maple)); // the hand has worn the neck lighter

  // ---------------------------------------------------------------- 8. pegbox and scroll: one skin. Every ring is a front point, a back point and two half widths
  const P = D.pegbox, stations = [...P.front.map(([fy, fz], i) => [fy, fz, ...P.back[i], P.half[i], P.half[i], 1]), ...range(30, (i) => { const a = 12 + i * (888 / 29), [r, edge, foot] = turnAt(a), q = Math.max(0.5, turnAt(a + 360)[0] - 1.2); const [fz, fy] = spiral(a, Math.min(q, r - 1)), [bz, by] = spiral(a, r); return [fy, fz, by, bz, foot, edge, 0]; })];
  const st = K.spline(stations), rowsN = n(300, 90), depthAt = (y) => 13.5 * smooth(P.hollow[0], P.hollow[0] + 2.4, y) * smooth(P.hollow[1] + 2, P.hollow[1] - 6, y);
  const headRows = range(rowsN, (i) => {
    const [fy, fz, by, bz, wf, wb, box] = st(i / (rowsN - 1)), L = Math.hypot(by - fy, bz - fz), dy = (by - fy) / L, dz = (bz - fz) / L, dep = box > 0.5 ? Math.min(depthAt(fy), L - 5) : 0, wi = Math.max(1, wf - P.wall + 0.6 * smooth(500, 490, fy)), fl = Math.min(1.25, wb * 0.13), c = Math.min(1, L * 0.2), dish = box > 0.5 ? 0 : 0.7 * Math.min(1, L / 8);
    const ring = [[0, dep], [wi - 0.9, dep], [wi, Math.max(0, dep - 0.9)], [wi, Math.min(dep, 0.4)], [wi + 0.35, 0], [wf - 0.6, 0], [wf, Math.min(0.6, L * 0.1)], [lerp(wf, wb, 0.45) - dish, L * 0.45], [wb - 0.1, L - c * 1.15], [wb, L - c], [wb - c * 0.9, L - 0.05], [wb * 0.78, L - fl * 0.72], [wb * 0.52, L - fl], [wb * 0.25, L - fl * 0.66], [0, L + 0.1]];
    return half(ring.map(([x, t]) => [x, fy + dy * t, fz + dz * t]));
  });
  const solid = (g) => { const p = g.attributes.position, t = g.attributes.uv; for (let i = 0; i < p.count; i++) t.setXY(i, p.getY(i) / TILE[0], (p.getZ(i) + p.getX(i)) / TILE[1]); return g; }; // carved from one block: the flame runs straight through instead of following the spiral
  const head = skin(headRows, { crease: 34 }), eyeCap = (s) => xf(K.lathe([[0, -8], [S.eye, -8], [S.eye, 0], [S.eye - 0.7, 0.7], [1.6, 1.0], [1.5, 0.75], [1.2, 1.05], [0, 1.15]], { seg: n(40, 16) }), { r: [0, 0, -90 * s], p: [s * S.turn.at(-1)[2], S.y, S.z] });
  const shade = new THREE.Color('#5e2a12'), one = new THREE.Color('#ffffff');
  const edgeInk = (g) => K.tint(g, ([x, y, z]) => { const r = Math.hypot(y - S.y, z - S.z), a = (Math.atan2(y - S.y, -(z - S.z)) / RAD + 360) % 360; let k = 0; if (y > 548 && r < 23) for (let t = a; t <= 900; t += 360) { const [R, e] = turnAt(t); k = Math.max(k, smooth(1.9, 0.8, Math.abs(r - R + 0.45) + Math.abs(Math.abs(x) - e + 0.45) * 0.8)); } return one.clone().lerp(shade, k * 0.9); }); // makers ink the edge of the volute
  violin('Scroll', { zh: '弦軸箱與渦捲', step: 'form', tech: '螺旋掃掠：半徑越小、寬度越大', explode: [0, 46, 0], note: '同一張皮從弦軸箱走到渦眼，共兩圈半；每圈的外緣比外面那圈的底高 5～11 mm' }, mesh(edgeInk(solid(merge(head, eyeCap(1), eyeCap(-1)))), M.maple));

  // ---------------------------------------------------------------- 9. fingerboard, nut, saddle, bridge
  const crown = (x, r = D.board.radius) => r - Math.sqrt(r * r - x * x), arcs = range(9, (i) => i / 8), FB = D.board;
  const boardRing = (y, z, w, side, scoop) => half([[0, z], ...arcs.slice(1).map((k) => { const x = k * (w - 0.5); return [x, z - crown(x)]; }), [w, z - crown(w) - 0.6], [w - 0.1, z - crown(w) - side + 0.6], [w - 0.7, z - crown(w) - side], [w * 0.55, z - crown(w) - side + scoop * 0.75], [0, z - crown(w) - side + scoop]].map(([x, q]) => [x, y, q]));
  const free = N.front[5][0], boardRows = [[FB.from, 0], [450, 0], [410, 0], [372, 0], [free, 0], [free - 1, 2.6], [320, 2.8], [280, 2.8], [240, 2.8], [FB.to + 0.6, 2.8]].map(([y, sc]) => boardRing(y, boardZ(y), boardHalf(y), FB.side, sc)); boardRows.push(boardRing(FB.to, boardZ(FB.to) - 0.6, boardHalf(FB.to) - 0.6, FB.side - 1.2, 2.8));
  violin('Fingerboard', { zh: '指板（烏木）', tech: '放樣：弧面 R42，底面挖空', explode: [0, 60, 165], note: '面朝琴橋仰 7°' }, mesh(skin(boardRows, { crease: 30 }), M.ebony));
  const NZ = D.nut.z - 0.6, nut = skin([[486.4, 0], [488.6, 0], [490.2, 0.5], [491.4, 1.8], [492, 4]].map(([y, d]) => half([...arcs.map((k) => [k * 11.6, y, NZ + 0.2 - d - crown(k * 11.6) * 0.8]), [12, y, NZ - 3 - d], [12, y, -5], [0, y, -5]])), { crease: 40 });
  violin('Nut', { zh: '上弦枕', tech: '放樣', explode: [0, 90, 165] }, mesh(nut, M.ebony));
  const SZ = D.strings, bx = D.bridge, plateTop = topZ(0, bx.y), rim = K.spline(SZ.bridge.map((x, i) => [x, SZ.top[i] - SZ.r[i] * 0.4])), topCurve = K.table(range(41, (i) => rim(i / 40))), curve = (p, k = 5) => K.spline(p).points(p.length * k);
  const side = (s) => [ // right (s = 1) or left half of a French bridge, from the arch between the feet up to the shoulder; height above the plate
    ...curve([[0.01, 10.4], [3.6, 9.7], [6.4, 7.7], [8, 4.8], [8.4, 2], [9.2, 0]]), ...curve([[9.4, 0], [15, 0], [20.4, 0]], 2), ...curve([[20.8, 0.5], [20.5, 1.7], [17.8, 3.3], [16.2, 5.4], [15.8, 8], [16.7, 10.3], [18.4, 11.9], [18.9, 13.3], [17.6, 14.4]], 4), ...curve([[17.4, 14.5], [14.9, 14.2], [12.7, 15.2], [11.7, 17.1], [12.2, 19.2], [13.8, 19.9], [15.2, 18.9], [15.5, 17.4]], 4), ...curve([[16.3, 17.1], [18.4, 18], [19.8, 20], [19.7, 22.4], [18.6, 24.6], [17.9, 26.6]], 4), [17.5, topCurve(s * 17) - plateTop - 0.4],
  ].map(([x, y]) => [x * s, y]);
  const heart = [[0, 16.2], [2, 18.2], [3.9, 20.7], [4.2, 22.8], [3, 24.4], [1.3, 24.2], [0.5, 22.9], [0, 22.2]], hole = [...curve(heart, 3), ...curve(heart, 3).slice(1, -1).reverse().map(([x, y]) => [-x, y])], crownLine = range(21, (i) => { const x = lerp(16.8, -16.8, i / 20); return [x, topCurve(x) - plateTop]; });
  let bridge = K.extrude([...side(1), ...crownLine, ...side(-1).reverse().slice(0, -1)], bx.foot, { bevel: 0.35, holes: [hole, K.circlePts(1.5, 14, 0, 13.2)] });
  bridge = K.boxUV(place(xf(bridge, { r: [90, 0, 0] }), ([x, y, h]) => { const k = lerp(1, bx.top / bx.foot, smooth(2, 33, h) ** 0.8), f = 1 - smooth(0, 7, h), q = bx.foot / 2; return [x, bx.y - q + (y + q) * k, plateTop + h + f * (topZ(x, bx.y) - plateTop)]; }), 40); // tail side flat, front side thins to the top; the feet are carved to the arch
  violin('Bridge', { zh: '琴橋', tech: '擠出＋變薄，腳底貼合拱面', explode: [0, 0, 200] }, mesh(bridge, M.bare));
  violin('Saddle', { zh: '下弦枕', tech: '擠出', explode: [0, -20, 165] }, mesh(xf(K.extrude(K.roundPoly([[-16, 3.4], [16, 3.4], [14, 8.2], [-14, 8.2]], [0, 0, 2.4, 2.4]), 6.4, { bevel: 0.7 }), { r: [90, 0, 0], p: [0, 3.4, 0] }), M.ebony));

  // ---------------------------------------------------------------- 10. tailpiece, tail gut, end button, fine tuners
  const TP = D.tail, tpHalf = K.table(TP.half), tpZ = (x, y) => lerp(TP.z[0], TP.z[1], (y - TP.y[0]) / (TP.y[1] - TP.y[0])) - TP.crown * (tpHalf(y) / 20.7) * (Math.abs(x) / tpHalf(y)) ** 1.55;
  const tailRing = (y, k = 1, dz = 0) => { const w = tpHalf(y) * k, e = tpZ(tpHalf(y), y); return half([...arcs.map((a) => [a * (w - 0.5), y, tpZ(a * (w - 0.5) / k, y) - dz]), [w, y, e - 0.7 - dz], [w - 0.3, y, e - TP.side + dz], [w * 0.6, y, e - TP.side + 0.6 + dz], [0, y, e - TP.side + 1 + dz]]); };
  const tp = skin([tailRing(6, 0.9, 0.8), tailRing(6.8), ...range(n(16, 6), (i, c) => tailRing(lerp(8, 112, i / (c - 1)))), tailRing(113.2), tailRing(114, 0.965, 0.8)], { crease: 32 }), fret = K.sweep(range(21, (i) => { const x = lerp(-18.6, 18.6, i / 20); return [x, TP.fret, tpZ(x, TP.fret) + 0.3]; }), { r: 0.95, seg: 24, ring: 8 });
  const incl = Math.atan2(TP.z[1] - TP.z[0], TP.y[1] - TP.y[0]) / RAD, knob = merge(K.lathe([[0, 0], [1.5, 0], [1.5, 3], [2.6, 3.2], [2.9, 3.6]], { seg: 16 }), K.surface((u, v) => { const r = 2.9 + 0.16 * Math.cos(v * TAU * 18); return [r * Math.cos(v * TAU), lerp(3.6, 7.2, u), -r * Math.sin(v * TAU)]; }, 2, 73, { closeV: false, flip: true }), K.lathe([[2.9, 7.2], [2.5, 7.8], [0.9, 8], [0.8, 7.7], [0, 7.7]], { seg: 20 })), lever = K.sweep([[0, 1, 0], [0, -4.6, 0], [0, -6, -2.6], [0, -5.6, -8], [0, -4, -11]], { r: 1.05, seg: 18, ring: 6 });
  violin('Tailpiece', { zh: '拉弦板', tech: '放樣：中脊微凸', explode: [0, 0, 200] }, mesh(tp, M.polished), mesh(fret, M.polished));
  const tuners = SZ.fret.map((x) => { const g = group(mesh(knob, M.gold)); g.position.set(x, TP.fret - 10, tpZ(x, TP.fret - 10) - 0.4); g.rotation.x = (90 - incl) * RAD; return g; });
  const tunerSet = violin('FineTuners', { zh: '微調器', step: 'detail', tech: '車削＋滾花', explode: [0, 0, 230] }); tunerSet.add(...tuners); for (const x of SZ.fret) { const l = mesh(lever, M.gold); l.position.set(x, TP.fret - 10, tpZ(x, TP.fret - 10) - 0.4); l.rotation.x = (90 - incl) * RAD; tunerSet.add(l); }
  const eb = D.button.z, button = xf(K.lathe([[0, -3], [4.4, -3], [4.4, 0], [6.7, 0], [6.9, 0.9], [6.4, 1.8], [4.6, 2.6], [4.3, 4.2], [5.2, 6], [6.1, 8.6], [6.1, 11], [5, 13.2], [3, 14], [0, 14.2]], { seg: n(40, 16) }), { r: [180, 0, 0], p: [0, B.overhang - 0.2, eb] });
  const gut = [1, -1].map((s) => [[s * 3, 16, 9.4], [s * 3.2, 6, 8.7], [s * 3.8, 2.4, 8.9], [s * 4.4, -0.6, 7.2], [s * 5, -1.6, 0], [s * 5.2, -1.5, eb + 4]]), loop = [...gut[0], ...range(9, (i) => { const a = Math.PI * i / 8; return [5.2 * Math.cos(a), -1.4, eb - 5.2 * Math.sin(a)]; }).slice(1, -1), ...gut[1].slice().reverse()];
  violin('EndButton', { zh: '尾鈕與尾繩', tech: '車削＋掃掠', explode: [0, -34, 30] }, mesh(button, M.polished), mesh(K.sweep(loop, { r: 1.05, seg: n(90, 30), ring: 8 }), M.black), mesh(xf(K.lathe([[0, 14.1], [2.2, 14.1], [1.8, 14.7], [0, 14.9]], { seg: 20 }), { r: [180, 0, 0], p: [0, B.overhang - 0.2, eb] }), M.pearl));

  // ---------------------------------------------------------------- 11. chin rest: the plate builder again, with another outline and another height
  const CH = D.chin, chOut = K.even(K.spline(CH.outline, true).points(400), n(190, 60), true), chD = distanceTo(chOut), round = (d, r, h) => (d >= r ? 0 : h * (1 - Math.sqrt(Math.max(0, 1 - (1 - Math.max(0, d) / r) ** 2)))), bowl = (x, y) => 1 - smooth(0.05, 1, Math.hypot((x + 60) / 33, (y - 25) / 28));
  const chTop = (x, y) => CH.rim - 1.6 * smooth(-22, 6, x) - 6.6 * bowl(x, y) - round(chD(x, y), 3, 2.6), chLow = (x, y) => CH.z - 2.6 * bowl(x, y) + round(chD(x, y), 5, 3.6), chR = { rings: [0.2, 0.7, 1.6, 3, 5], step: 4.2 * fine, inside: chD, outline: chOut };
  const chin = merge(plate({ ...chR, height: chTop })[0], plate({ ...chR, height: chLow, down: true })[0], wall(chOut, [[0, chTop], [0, chLow]]));
  const footPad = (x, z0, z1, k) => xf(K.extrude(K.superellipse(7.4 * k, 4.2 * k, 3, 28), z1 - z0, { bevel: 0.6 }), { p: [x, 3.6, (z0 + z1) / 2] }), clampRod = xf(K.lathe([[0, 0], [1.4, 0], [1.4, 15], [2.4, 15.6], [2.9, 17], [2.9, 21], [2.4, 22.4], [2.4, 33], [2.9, 34.4], [2.9, 38.4], [2.4, 39.8], [1.4, 40.4], [1.4, 57.4]], { seg: n(24, 10) }), { r: [90, 0, 0], p: [0, -5.4, -37.6] });
  const clamps = merge(...[-1, 1].map((s) => xf(clampRod.clone(), { p: [s * CH.clamp, 0, 0] })), xf(K.extrude(K.rrect(56, 15, 4), 1.7, { bevel: 0.5 }), { p: [0, -0.8, -38.6] }), ...[-1, 1].map((s) => xf(K.lathe([[0, 0], [2.6, 0], [2.6, 1.2], [1.9, 2], [0, 2.1]], { seg: 16 }), { r: [-90, 0, 0], p: [s * CH.clamp, -5.4, -39.2] })));
  violin('ChinRest', { zh: '腮托', tech: '由輪廓長出曲面（同面板的做法）', explode: [0, -30, 215] }, mesh(chin, M.polished), mesh(merge(...[-20, 21].map((x) => footPad(x, 5.2, CH.z + 1, 1))), M.ebony), mesh(merge(...[-20, 21].map((x) => footPad(x, 3.6, 5.6, 1.04)), xf(K.box(52, 8, 1.6, 0.6), { p: [0, 3.2, -36.9] })), M.cork));
  violin('ChinClamp', { zh: '腮托夾', step: 'detail', tech: '車削＋擠出', explode: [0, -60, 120] }, mesh(clamps, M.gold));

  // ---------------------------------------------------------------- 12. pegs and strings
  const PG = D.peg, headRing = K.spline([[21, 3.4, 3.4], [23.4, 3.7, 3.4], [26, 5.6, 3.8], [29, 8.8, 4.3], [32.5, PG.half, 4.5], [36, 9.6, 4.2], [39, 6.8, 3.4], [40.7, 3.2, 2], [PG.out, 0.6, 0.5]]);
  const pegGeo = merge(xf(K.lathe([[0, -15], [PG.r[0] - 0.4, -15], [PG.r[0], -14.4], [PG.r[1], 18], [4.6, 18.4], [5.9, 18.8], [PG.collar, 19.6], [5.9, 20.4], [4.3, 21], [3.4, 21.4]], { seg: n(32, 12) }), { r: [0, 0, -90] }), skin(headRing.points(n(26, 10)).map(([s, a, b]) => range(28, (k) => { const t = TAU * k / 28, c = Math.cos(t); return [s, a * c, b * Math.sin(t) * (0.6 + 0.4 * c * c + 0.2 * Math.abs(c))]; }))));
  const pegDots = merge(...[1, -1].map((s) => xf(K.lathe([[0, 0.5], [1.7, 0.4], [1.9, 0]].reverse(), { seg: 16 }), { r: [90 * s, 0, 0], p: [32.5, 0, s * 2.6] })), xf(K.ball(1.5, 12), { p: [PG.out + 0.4, 0, 0] })), turns = [14, -24, 32, -12];
  const stringPart = violin('Strings', { zh: '四條弦', step: 'detail', tech: '掃掠：每條粗細不同', explode: [0, 0, 262] }), pegs = [];
  const NODES = 12, strung = [], shake = (i, amp, t) => { const y = (k) => amp * Math.sin(Math.PI * k / NODES) * Math.sin(t * TAU * (6.3 + i * 0.9)); strung[i].forEach((b, k) => { if (k) b.position.x = b.userData.x0 + y(k) - y(k - 1); }); };
  D.pegs.forEach(([py, pz, s], order) => {
    const i = [0, 3, 1, 2][order], r = SZ.r[i], pin = [0, 0, 0], R = lerp(...PG.r, 0.45) + r, wx = s * [3.6, 3.4, 2.4, 2.2][order]; void pin;
    const peg = violin(`Peg${SZ.names[i]}`, { zh: `弦軸 ${SZ.names[i]}`, tech: '車削＋放樣', explode: [s * 46, 46, 0] }), g = group(mesh(s > 0 ? pegGeo : K.mirrorX(pegGeo), M.polished), mesh(s > 0 ? pegDots : K.mirrorX(pegDots), M.pearl)); g.position.set(0, py, pz); g.rotation.x = turns[order] * RAD; peg.add(g); pegs[i] = [g, turns[order] * RAD];
    // the string: tail fret, bridge, nut, then down to the front of its peg and round it
    const tail = [SZ.fret[i], TP.fret, tpZ(SZ.fret[i], TP.fret) + 1.2 + r], hook = [SZ.fret[i], TP.fret - 5.4, tpZ(SZ.fret[i], TP.fret - 5.4) - 0.6], over = [SZ.bridge[i], bx.y - 1.4, SZ.top[i]], end = [SZ.nut[i], 488.4, NZ + 0.5 - crown(SZ.nut[i]) * 0.8 + r], a = Math.atan2(end[2] - pz, end[1] - py) + Math.acos(clamp(R / Math.hypot(end[1] - py, end[2] - pz), -1, 1)), touch = (k) => [wx + s * (r * 2.05) * k / TAU, py + Math.cos(a - k) * R, pz + Math.sin(a - k) * R];
    const at01 = (k) => over.map((v, q) => lerp(v, end[q], k)), run = K.sweep([hook, [hook[0], TP.fret - 1.2, tail[2] - 0.3], tail, over], { r, raw: true, ring: 7 }), windings = range(n(70, 30), (k, c) => touch(TAU * 4.2 * k / (c - 1))), back = [end, [lerp(end[0], wx, 0.12), 491.4, end[2] - 1.5], ...windings];
    const live = K.skinned(K.sweep(range(33, (k) => at01(k / 32)), { r, raw: true, ring: 7 }), i === 3 ? M.steel : M.wound, range(NODES + 1, (k) => at01(k / NODES)), `String${SZ.names[i]}`); strung[i] = live.bones; live.bones.forEach((q) => { q.userData.x0 = q.position.x; }); // the sounding length hangs on bones, so it can swing
    stringPart.add(live.mesh, mesh(run, i === 3 ? M.steel : M.wound), mesh(K.sweep(back, { r: r + 0.12, raw: true, ring: 6 }), M.silk), mesh(K.sweep([tail, tail.map((v, k) => lerp(v, over[k], 0.42))], { r: r + 0.14, raw: true, ring: 7, seg: 2 }), M.silk), mesh(xf(K.ball(1.5, 12), { p: hook }), M.gold));
  });

  // ---------------------------------------------------------------- 13. bow, in its own frame: x away from the hair, y from screw to tip
  const W = D.bow, bw = K.table(W.line), br = K.table(W.r), bow = m.part('Bow', { zh: '琴弓', step: 'part', tech: '掃掠：八角漸變為圓的彎桿', at: [...bowAt(0, 0), W.cup[2]], explode: [30, 40, -235], note: '演奏時移到弦上；弓毛的高度由四條弦的支撐函數算出，不會穿過弦' }), stickAt = (u, a, r) => [bw(u) + r * Math.cos(a), u, r * Math.sin(a)];
  const lean = W.lean * RAD, restX = new THREE.Vector3(-Math.cos(lean), -Math.sin(lean), 0), restY = new THREE.Vector3(-Math.sin(lean), Math.cos(lean), 0); // leaning behind the violin, hair up
  bow.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(restX, restY, new THREE.Vector3(0, 0, -1)));
  const oct = (t, r) => { const k = smooth(0.2, 0.34, t); return range(24, (i) => { const a = TAU * i / 24, q = TAU / 8, h = ((a % q) + q) % q - q / 2, o = r * Math.cos(q / 2) / Math.cos(h) * 1.03; return [Math.cos(a) * lerp(o, r, k), Math.sin(a) * lerp(o, r, k)]; }); };
  bow.add(mesh(K.soften(K.sweep(range(60, (i) => { const u = lerp(13, 724, i / 59); return [bw(u), u, 0]; }), { r: (t) => br(lerp(13, 724, t)), shape: oct, seg: n(110, 40), up: [1, 0, 0], uvLen: 260 }), 28), M.stick));
  const headShape = K.even([...K.spline([[24.0, 716], [24.2, 723], [20.5, 733], [13, 740], [6, 743.6], [0.8, 745]]).points(20), ...K.spline([[0.8, 714], [6, 713.6], [11, 712.4], [15.6, 708.6], [18.4, 702]]).points(16), [22, 704]], 60, true);
  bow.add(mesh(place(K.boxUV(K.extrude(headShape, 10, { bevel: 1.6, bevelSeg: 3 }), 60), ([x, y, z]) => [x, y, z * lerp(1, 0.46, smooth(2, 22, x))]), M.stick), mesh(xf(K.extrude([[-0.7, 713.8], [1, 713.8], [1, 744.8], [-0.7, 746]], 10.2, { bevel: 0.3 }), {}), M.pearl));
  const FR = W.frog, frog = K.even([[19.4, FR[0]], [1.2, FR[0] + 0.8], [0.4, FR[1]], ...K.spline([[9, FR[1] + 1], [12.4, FR[1] - 5], [15, FR[1] - 5.6], [17, FR[1] - 1], [19.6, FR[1] + 2]]).points(20)], 80, true), slot = (z) => xf(K.lathe([[0, 0.5], [2.6, 0.5], [2.6, 0.7], [3.4, 0.7], [3.6, 0.3]].reverse(), { seg: 28 }), { r: [90 * z, 0, 0], p: [9.8, 41, z * 4.75] });
  bow.add(mesh(place(K.extrude(frog, 10, { bevel: 0.9 }), ([x, y, z]) => [x, y, z * lerp(1, 0.74, smooth(8, 20, x))]), M.polished), mesh(merge(slot(1), slot(-1), xf(K.box(0.9, 34, 6.6, 0.3), { p: [0.6, 41, 0] })), M.pearl), mesh(merge(xf(K.extrude(K.roundPoly([[-0.7, -5.4], [2.5, -5.4], [8.4, -4], [8.4, 4], [2.5, 5.4], [-0.7, 5.4]], [0.6, 2, 2.4, 2.4, 2, 0.6]).map(([a, b]) => [b, a]), 11, { bevel: 0.4 }), { r: [90, 0, 0] }).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0))).translate(0, FR[1] + 4.4, 0), ...[1, -1].map((s) => K.torus(3.6, 0.45, { seg: 28, ring: 6 }).translate(9.8, 41, s * 4.9)), xf(K.box(17.6, 1.2, 9.4, 0.4), { p: [10.4, FR[0] + 0.1, 0] })), M.silver));
  const cap = (list) => K.lathe(list, { seg: 28 }), screw = group(mesh(merge(cap([[0, 0], [3.3, 0], [4.1, 0.8], [4.1, 3.6]]), cap([[4.1, 8.2], [4.2, 8.6], [4.2, 11.6], [3.6, 12.4], [0, 12.6]])), M.silver), mesh(cap([[4, 3.6], [4.05, 5.9], [4, 8.2]]), M.polished)); screw.position.set(bw(6), 0, 0); bow.add(screw);
  const wrap = (u0, u1, r, ripple, count) => K.surface((u, v) => stickAt(lerp(u0, u1, u), v * TAU, r(u) + ripple * Math.abs(Math.sin(u * Math.PI * count))), count * 4 + 1, 20, { closeV: true });
  bow.add(mesh(wrap(90, 128, () => 4.55, 0.3, n(38, 12)), M.silver), mesh(wrap(FR[1] + 3, 90.5, (u) => 4.4 + 0.9 * Math.sin(clamp(u, 0.02, 0.98) * Math.PI) ** 0.35, 0, 8), M.leather), mesh(xf(K.box(0.7, W.hair[1] - W.hair[0], W.width - 0.4, 0.2), { p: [0.35, (W.hair[0] + W.hair[1]) / 2, 0] }), M.hair));

  // ---------------------------------------------------------------- 14. display stand
  const b = T.base, H = b.h, foot = K.rrect(b.w, b.d, b.r, 12), low0 = (g) => xf(g, { p: [b.x, 0, b.z] });
  m.part('Base', { zh: '胡桃木底座', tech: '線腳', explode: [0, -46, -80] }, mesh(K.boxUV(low0(K.mould(foot, [[-2.5, 0], [-0.6, 0.5], [0, 2], [0, 5.6], [-1.2, 7.2], [-4, 7.6], [-4.6, 8.4], [-4.6, 13.6], [-3.4, 14.6], [-1.8, 15], [-1.4, 16], [-1.4, 18], [-2.4, 19.3], [-4.6, H]])), 300), M.walnut));
  m.part('BaseInlay', { zh: '底座銅線', step: 'detail', tech: '掃掠', explode: [0, -46, -80] }, mesh(low0(K.sweep(K.rrect(b.w - 8.6, b.d - 8.6, b.r - 4, 12).map(([x, z]) => [x, 8.6, z]), { r: 0.9, closed: true, raw: true, ring: 6 })), M.brass));
  const postTop = D.lift + T.post.top, pr = T.post.r, post2 = K.lathe([[0, H], [11, H], [11, H + 1.6], [9, H + 3], [5.4, H + 4.2], [4.6, H + 7], [pr, H + 11], [pr, D.lift - 34], [pr + 1.6, D.lift - 33], [pr + 2.2, D.lift - 31], [pr + 2.2, D.lift - 17], [pr + 1.6, D.lift - 15], [pr, D.lift - 14], [pr * 0.86, D.lift + T.yoke.y - 9], [pr + 1.4, D.lift + T.yoke.y - 8], [pr + 2, D.lift + T.yoke.y - 6], [pr + 2, D.lift + T.yoke.y + 5], [pr, D.lift + T.yoke.y + 6.4], [2.4, D.lift + T.yoke.y + 8], [2.4, postTop], [3.6, postTop + 0.8]], { seg: n(32, 12) });
  const cz = T.cradle, arms = [1, -1].map((s) => K.sweep([[0, -24, T.post.z], [s * 20, -23, T.post.z + 6], [s * 42, -12, T.post.z + 16], [s * cz.x, 1, -46], [s * cz.x, cz.y - 1, -32], [s * cz.x, cz.y, 0], [s * cz.x, cz.y + 3, 9.5], [s * cz.x, cz.lip, 12]].map(([x, y, z]) => [x, y + D.lift, z]), { r: (t) => lerp(3, 2.3, t), seg: n(70, 24), ring: n(12, 6) })), tips = [1, -1].map((s) => xf(K.ball(3.4, 16), { p: [s * cz.x, D.lift + cz.lip + 1, 12.2] }));
  const yk = T.yoke, forkPath = [[yk.half, yk.tip], [yk.half, -5], [12.6, -14.4], [0, -18.4], [-12.6, -14.4], [-yk.half, -5], [-yk.half, yk.tip]].map(([x, z]) => [x, D.lift + yk.y, z]);
  m.part('Post', { zh: '黃銅立柱、托架與琴頸叉', tech: '車削＋掃掠', explode: [0, 0, -165] }, mesh(merge(post2, xf(K.ball(6, 24), { p: [0, postTop + 5, 0] })).translate(0, 0, T.post.z), M.brass), mesh(merge(...arms, ...tips, K.sweep([[0, D.lift + yk.y, T.post.z], [0, D.lift + yk.y, -19]], { r: 2.2, seg: 4, ring: 12 }), xf(K.lathe([[0, 0], [3.6, 0], [3.9, 1.4], [2.6, 5]], { seg: 20 }), { r: [-90, 0, 0], p: [0, D.lift + yk.y, -21.4] }), ...[1, -1].map((s) => xf(K.ball(3.3, 16), { p: [s * yk.half, D.lift + yk.y, yk.tip + 1.4] }))), M.brass));
  m.part('StandPads', { zh: '皮革護套', step: 'detail', tech: '掃掠', explode: [0, 0, -165] }, mesh(merge(K.sweep(forkPath, { r: 2.8, seg: n(50, 18), ring: 12 }), ...[1, -1].map((s) => K.sweep([[s * cz.x, D.lift + cz.y - 0.9, -38], [s * cz.x, D.lift + cz.y - 0.2, -16], [s * cz.x, D.lift + cz.y + 0.3, 5]], { r: 3.1, seg: 14, ring: 12 }))), M.leather));
  const cup = K.lathe([[0, H], [11.6, H], [11.6, H + 1.4], [9.6, H + 2.4], [9, H + 4], [9.4, H + 8], [10, H + 10.4], [9, H + 11], [8.2, H + 10.4], [7.6, H + 3], [0, H + 3]], { seg: n(36, 14) });
  let uh = 380; for (let k = 0; k < 8; k++) uh += bowAt(bw(uh), uh)[0] / Math.sin(lean); // where the stick passes the post
  const hook = bowAt(bw(uh), uh), hz = W.cup[2], fork = [[5.4, -5.6], [5.8, 0], [4, 4.6], [0, 6.4], [-4, 4.6], [-5.8, 0], [-5.4, -5.6]].map(([q, z]) => [hook[0] - Math.cos(lean) * q, hook[1] - Math.sin(lean) * q, hz + z]);
  m.part('BowRest', { zh: '弓座與弓叉', tech: '車削＋掃掠', explode: [0, 0, -165] }, mesh(merge(xf(cup, { p: [W.cup[0], 0, hz] }), K.sweep(fork, { r: 1.5, seg: 36, ring: 8 }), K.sweep([[hook[0], hook[1], hz + 6], [0, hook[1], T.post.z]], { r: 1.8, seg: 4, ring: 8 }), xf(K.lathe([[pr, -4.4], [pr + 1.5, -3.8], [pr + 1.5, 3.8], [pr, 4.4]], { seg: 24 }), { p: [0, hook[1], T.post.z] })), M.brass));

  // ---------------------------------------------------------------- 15. motion: a slow bow stroke
  // The hair is a flat ribbon. For any tilt its height is the highest string measured along the ribbon's normal (a support function),
  // so it always lies on one string, or on two while crossing, and never cuts one.
  const PLAY = 186, along = new THREE.Vector3(0, 1, (NZ - 47) / 327).normalize(), ey = new THREE.Vector3(1, 0, 0).cross(along).normalize(), over2 = SZ.bridge.map((x, i) => { const t = (PLAY - bx.y) / (488 - bx.y); return new THREE.Vector3(lerp(x, SZ.nut[i], t), PLAY + D.lift, lerp(SZ.top[i], NZ + 0.5 - crown(SZ.nut[i]) * 0.8 + SZ.r[i], t)); });
  const slope = (i, j) => Math.atan2(over2[j].clone().sub(over2[i]).dot(ey), over2[j].x - over2[i].x), onA = (slope(1, 2) + slope(2, 3)) / 2, onD = (slope(0, 1) + slope(1, 2)) / 2;
  const basis = new THREE.Matrix4(), nrm = new THREE.Vector3(), dir = new THREE.Vector3(), wide = new THREE.Vector3(), mid = over2[1].clone().add(over2[2]).multiplyScalar(0.5);
  function lay(tilt, hairAt) {
    dir.set(-Math.cos(tilt), 0, 0).addScaledVector(ey, -Math.sin(tilt)); nrm.set(-Math.sin(tilt), 0, 0).addScaledVector(ey, Math.cos(tilt)); wide.crossVectors(nrm, dir);
    const h = Math.max(...over2.map((p, i) => p.dot(nrm) + SZ.r[i])) + 0.02; bow.quaternion.setFromRotationMatrix(basis.makeBasis(nrm, dir, wide)); bow.position.copy(mid).addScaledVector(nrm, h - mid.dot(nrm)).addScaledVector(dir, -hairAt);
  }
  // from the stand round the violin's left side to the strings: way points of the bow's middle, turned with a slerp between poses
  const MID = 372, START = 610, homeP = bow.position.clone(), homeQ = bow.quaternion.clone(), mids = (q, p) => p.clone().addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(q), MID), v3 = new THREE.Vector3(), q2 = new THREE.Quaternion();
  const tiltAt = (s) => lerp(onA, onD, smooth(-0.6, 0.6, s)); lay(tiltAt(0), START); const onP = bow.position.clone(), onQ = bow.quaternion.clone(), hover = mids(onQ, onP).add(new THREE.Vector3(0, 14, 70)); bow.position.copy(homeP); bow.quaternion.copy(homeQ);
  const way = K.spline([mids(homeQ, homeP), mids(homeQ, homeP).add(new THREE.Vector3(26, 14, -90)), new THREE.Vector3(270, 392, -190), new THREE.Vector3(430, 380, 20), new THREE.Vector3(330, 330, 190), hover, mids(onQ, onP)].map((p) => p.toArray()));
  const carry = (k) => { q2.copy(homeQ).slerp(onQ, smooth(0.3, 0.86, k)); bow.quaternion.copy(q2); bow.position.fromArray(way(k)).sub(v3.set(0, MID, 0).applyQuaternion(q2)); };
  const FETCH = 3.4, STROKE = 7.2, soft = (t) => t * t * (3 - 2 * t);
  m.motion('Play', { zh: '取弓演奏', period: 2 * FETCH + STROKE, loop: false, trigger: 'Bow', hint: '點琴弓：從架上取下，拉一趟來回弓，換一次弦，再放回去', sounds: [{ t: 0.1, kind: 'click', gain: 0.4 }, { t: FETCH, kind: 'note', f: 440, gain: 0.5 }, { t: FETCH, kind: 'note', f: 293.7, gain: 0.5 }, { t: FETCH + 1, kind: 'note', f: 293.7, gain: 0.7 }, { t: FETCH + 4.6, kind: 'note', f: 440, gain: 0.7 }, { t: 2 * FETCH + STROKE - 0.2, kind: 'clack', gain: 0.4 }] }, (t) => {
    if (t <= FETCH) carry(soft(t / FETCH)); else if (t >= FETCH + STROKE) carry(soft(Math.max(0, 2 * FETCH + STROKE - t) / FETCH));
    else { const k = (t - FETCH) / STROKE * TAU, s = Math.sin(k), on = smooth(0, 0.4, t - FETCH) * smooth(0, 0.4, FETCH + STROKE - t); lay(tiltAt(s), 380 + (START - 380) * Math.cos(k)); shake(1, 0.45 * on * clamp(s * 3), t); shake(2, 0.45 * on * clamp(-s * 3), t); }
  });
  // plucking: the string swings sideways in its first mode and dies away (slowed down so that it can be seen)
  m.motion('Pluck', { zh: '撥弦', period: 2.6, loop: false, trigger: 'Strings', runs: 4, hint: '每點一次撥一條弦：G、D、A、E', sounds: (run) => [{ t: 0.02, kind: 'note', f: [196, 293.7, 440, 659.3][run], gain: 1 }] }, (t, run) => shake(run, 2.6 * Math.exp(-2.1 * t) * smooth(2.6, 2.1, t), t));
  m.control('Pegs', { zh: '轉弦軸', part: SZ.names.map((q) => `Peg${q}`), kind: 'step', steps: 4, time: 0.7, sound: 'ratchet', hint: '依序轉緊 G、D、A、E 弦軸，微調器跟著補一點' }, (v) => { pegs.forEach(([g, r0], i) => { g.rotation.x = r0 - 0.62 * smooth(i, i + 1, v); }); tuners.forEach((g, i) => { g.children[0].rotation.y = -1.6 * smooth(i + 0.4, i + 1, v); }); });
  return m;
}
