// 高筒球鞋: the last is one surface (last.js); every leather part is a pattern piece cut in its chart and laid on it (cut.js);
// the sole is one outline swept by section lines. Order below = order a factory works in: sole, upper, trim, laces, movement.
import * as K from '../../kit/index.js';
import sheet, { D, MARK, last as L, patterns as C, fit as F } from './sheet.js';
import { cut, seams, strew, stitch, band, along as pace } from './cut.js';
const { THREE, mat, mesh, merge, lerp, clamp, smooth, range, TAU } = K, sole = L.sole;
const COL = { white: '#cbc3b1', teal: '#17555a', orange: '#d5612a', lining: '#c4582a', thread: '#f5ecd6', tan: '#c9b48c' };
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), fine = 1 / Math.sqrt(detail);

  // ---------------------------------------------------------------- materials
  const leather = mat.leather('#ffffff', { vertexColors: true, roughness: 0.56, clearcoat: 0.22, clearcoatRoughness: 0.5, normalMap: K.bump('leather', { size: 1024, strength: 0.8 }, 5, 36), normalScale: new THREE.Vector2(0.6, 0.6) });
  const plain = leather.clone(); plain.normalScale.set(1.15, 1.15); // the pale shell needs a deeper grain than the dark panels to read at all
  const soft = mat.leather('#ffffff', { vertexColors: true, roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.6, normalMap: K.bump('leather', { size: 1024, strength: 0.8 }, 5, 36), normalScale: new THREE.Vector2(0.3, 0.3) });
  const cloth = (c, k = 0.5, o = {}) => mat.cloth(c, { normalMap: K.bump('weave', { strength: 1.4 }, 26), normalScale: new THREE.Vector2(k, k), side: THREE.FrontSide, ...o });
  const lining = cloth('#ffffff', 0.5, { vertexColors: true, sheenColor: new THREE.Color('#e8a070') }), nylon = cloth('#a89877', 0.45, { sheen: 0.15 }), tape = cloth('#17555a', 0.4), webbing = cloth(COL.orange, 0.7), lace = cloth('#e9e1d0', 0.6, { sheen: 0.3 });
  const thread = mat.cloth(COL.thread, { side: THREE.FrontSide, roughness: 0.7 }), threadTan = mat.cloth(COL.tan, { side: THREE.FrontSide, roughness: 0.7 });
  const pebble = K.bump('rough', { strength: 1.1 }, 9, 26, 3), rubber = (c, o = {}) => mat.rubber(c, { roughness: 0.62, normalMap: pebble, normalScale: new THREE.Vector2(0.35, 0.35), ...o });
  const mid = rubber('#dccfb0'), stripe = rubber(COL.orange, { roughness: 0.5 }), gum = rubber('#ffffff', { vertexColors: true, roughness: 0.48, clearcoat: 0.15, clearcoatRoughness: 0.4 });
  const brass = mat.brass({ color: '#c79a4e', roughness: 0.3 }), dark = mat.rubber('#15110d'), hard = mat.plastic('#1b6267', { roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15 });

  // ---------------------------------------------------------------- 1. bending: every part is weighted by z alone, so layers never slide through each other
  const X = D.flex, hinge = range(X.joints, (j) => lerp(X.from, X.to, (j + 0.5) / X.joints)), chains = [], rigid = [];
  function lay(name, opts, ...objs) { // like m.part, but the piece takes part in the bend
    const inner = m.part(name, opts, ...objs); let front = -Infinity; for (const o of objs) { o.geometry.computeBoundingBox(); front = Math.max(front, o.geometry.boundingBox.max.z); }
    if (front <= X.to) { rigid.push(inner); return inner; }
    const bones = [0, ...hinge].map((z, i) => { const b = new THREE.Bone(); b.name = `${name}_b${i}`; b.position.set(0, i ? (i === 1 ? X.y : 0) : 0, i > 1 ? z - hinge[i - 2] : z); return b; }); bones.forEach((b, i) => i && bones[i - 1].add(b)); inner.add(bones[0]); chains.push(bones); m.root.updateMatrixWorld(true); const skel = new THREE.Skeleton(bones);
    for (const o of objs) {
      const g = o.geometry, p = g.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) { const k = clamp((X.from - p.getZ(i)) / (X.from - X.to)) * X.joints, a = Math.min(X.joints - 1, Math.floor(k)), w = k - a; si.set([a, a + 1, 0, 0], i * 4); sw.set([1 - w, w, 0, 0], i * 4); }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); const s = new THREE.SkinnedMesh(g, o.material); s.name = o.name; s.frustumCulled = false; inner.remove(o); inner.add(s); s.updateMatrixWorld(true); s.bind(skel);
    } return inner;
  }
  function bend(k) { // k = 0..1
    const a = X.angle * Math.PI / 180 * k / X.joints, turn = ([y, z], [cy, cz], r) => [cy + (y - cy) * Math.cos(r) - (z - cz) * Math.sin(r), cz + (y - cy) * Math.sin(r) + (z - cz) * Math.cos(r)];
    for (const b of chains) b.forEach((q, i) => { if (i) q.rotation.x = a; });
    let o = [0, 0]; for (const z of hinge.slice().reverse()) o = turn(o, [X.y, z], a); for (const g of rigid) { g.rotation.x = a * X.joints; g.position.y += o[0]; g.position.z += o[1]; }
    const roll = 0.09 * k, [py, pz] = turn([0, 0], [0, X.from - 8], roll); m.rig.rotation.x = roll; m.rig.position.set(0, py, pz); // the toe spring rolls down onto the floor
  }

  // ---------------------------------------------------------------- 2. rough masses
  m.block(K.mould(sole.pts.filter((_, i) => i % 14 === 0), [[0, 2], [0, 30]]), K.loft([0.02, 0.14, 0.27, 0.4, 0.52, 0.64, 0.74, 0.84, 0.93].map((u) => range(16, (j) => L.S([u, -1 + 2 * (j + 0.5) / 16]))), { linear: true }));

  // ---------------------------------------------------------------- 3. the sole
  const E = range(n(230, 80), (i, N) => { const q = i / N * 280, a = Math.floor(q) % 280, P = (k) => sole.pts[(a + k + 280) % 280], f = q % 1, p = [lerp(P(0)[0], P(1)[0], f), lerp(P(0)[1], P(1)[1], f)], t = unit([P(1)[0] - P(0)[0] + P(2)[0] - P(-1)[0], P(1)[1] - P(0)[1] + P(2)[1] - P(-1)[1]]); return { p, n: [-t[1], t[0]].map((v) => -v) }; });
  { let s = 0; E.forEach((e, i) => { const b = E[(i + 1) % E.length]; e.s = s; s += Math.hypot(b.p[0] - e.p[0], b.p[1] - e.p[1]); }); if (E[0].n[1] > 0) E.forEach((e) => { e.n = e.n.map((v) => -v); }); } // heel first: outward there is -z
  const edge = (o, y) => E.map((e) => [e.p[0] + e.n[0] * o, y(e.p[1]), e.p[1] + e.n[1] * o]), spine = (z) => { const q = clamp(z, -112, 112); return [(sole.reach(q, 1) + sole.reach(q, -1)) / 2, q]; }, HUB = E.map((e) => spine(e.p[1]));
  const inwards = (o, y, k) => edge(o, y).map((p, i) => [lerp(p[0], HUB[i][0], k), p[1], lerp(p[2], HUB[i][1], k)]);
  const yGum = (k) => (z) => sole.floor(z) + D.gumTop * k, yMid = (k) => (z) => lerp(yGum(1)(z), sole.wall(z), k), bed = (d) => (z) => sole.wall(z) - D.tuck + d;
  const skin = (...groups) => K.orient(merge(...groups.map((rows) => K.grid(rows, { closeV: true, uv: (u, v, p) => [(p[0] * 0.6 + p[2]) / 40, (p[1] + p[0] * 0.6) / 40] })))), lineAt = (t) => K.table(t.map(([o, k]) => [k, o])), midO = lineAt(D.midLine);
  const notch = (k) => 1.2 * Math.exp(-(((k - D.groove) / 0.055) ** 2)), ks = [...range(n(46, 16), (i, N) => i / (N - 1))];
  const midsole = skin(
    [inwards(-0.6, yGum(1), 1), inwards(-0.6, yGum(1), 0.5), edge(-0.6, yGum(1))], ks.map((k) => edge(midO(k) - notch(k), yMid(k))),
    [edge(-3, yMid(1)), edge(-3.9, (z) => sole.wall(z) + 0.15), edge(-5, (z) => sole.wall(z) - 0.25), edge(-5.8, (z) => sole.wall(z) - 1.4), edge(-6.6, bed(0))], [edge(-6.6, bed(0)), inwards(-6.6, bed(0), 0.5), inwards(-6.6, bed(0), 1)]);
  lay('Midsole', { zh: '中底邊牆', step: 'form', tech: '沿鞋底外形掃一條剖面線', explode: [0, 40, 0], note: '剖面線與高度表都在三視圖的 D 裡；上緣縫線溝是剖面上真的凹槽' }, mesh(midsole, mid));
  const [s0, s1] = D.stripe, belt = skin([0, 0.06, 0.2, 0.5, 0.8, 0.94, 1].map((q) => { const k = lerp(s0, s1, q); return edge(midO(k) + 0.75 * Math.sqrt(Math.max(0, 1 - (2 * q - 1) ** 6)) - 0.1, yMid(k)); }));
  lay('Foxing', { zh: '橘色圍條', step: 'detail', tech: '同一條剖面線往外推 0.7 mm', explode: [0, 40, 0] }, mesh(belt, stripe));
  // the seam that holds the cup sole on, down in its groove; ribs on the toe bumper
  const wallFrame = (e, k, o) => { const z = e.p[1]; return { q: [e.p[0] + e.n[0] * o, yMid(k)(z), z + e.n[1] * o], n: [e.n[0], 0, e.n[1]] }; }, ringSeam = E.map((e) => wallFrame(e, D.groove, midO(D.groove) - 0.75)); ringSeam.push(ringSeam[0]);
  lay('SoleSeam', { zh: '邊牆縫線', step: 'detail', tech: '縫線陣列，嵌在溝裡', explode: [0, 40, 0] }, mesh(strew(stitch(3.7, 0.62), pace(ringSeam.map((f) => f.q), ringSeam.map((f) => f.n), 5), { slant: 0.05 }), threadTan));
  const toe = E.filter((e) => e.p[1] > 92).map((e) => wallFrame(e, 0.53, midO(0.53) - 0.15)), ribs = pace(toe.map((f) => f.q), toe.map((f) => f.n), 3.6).map((f) => ({ ...f, t: [0, 1, 0] }));
  lay('ToeRibs', { zh: '鞋頭防撞肋', step: 'detail', tech: '陣列', explode: [0, 40, 0] }, mesh(strew(K.xf(new THREE.CapsuleGeometry(0.85, 5, 3, 8), { r: [90, 0, 0] }), ribs, { slant: 0 }), mid));

  // outsole: gum rim, a floor 2.6 mm up, and the pattern standing down to the ground
  const gumO = lineAt(D.gumLine), recess = (z) => sole.floor(z) + D.tread, shade = (g, f) => K.tint(g, (p) => new THREE.Color('#c08850').multiplyScalar(f(p)));
  const rim = skin(range(n(14, 6), (i, N) => edge(gumO(i / (N - 1)), yGum(i / (N - 1)))), [edge(gumO(1), yGum(1)), inwards(-3, yGum(1), 0.5), inwards(-3, yGum(1), 1)], [edge(-9.4, recess), inwards(-9.4, recess, 0.5), inwards(-9.4, recess, 1)].reverse(), [edge(gumO(0), yGum(0)), edge(-8.6, yGum(0)), edge(-9.4, recess)].reverse());
  const lugs = [], lug = (path) => { // one zigzag bar: bottom face and two sloping sides, kept as separate strips so the edges stay crisp
    const w = D.chevron.w, side = path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], t = unit([b[0] - a[0], b[1] - a[1]]); return [-t[1], t[0]]; }), row = (k, y) => path.map((p, i) => [p[0] + side[i][0] * k, y(p[1] + side[i][1] * k), p[1] + side[i][1] * k]);
    const A = row(-w / 2, recess), B = row(-w * 0.34, sole.floor), c = row(w * 0.34, sole.floor), d = row(w / 2, recess); lugs.push(K.grid([A, B]), K.grid([B, c]), K.grid([c, d]));
  };
  { const H = D.chevron, c = D.pivot, ok = (x, z) => { const a = sole.reach(z, 1), b = sole.reach(z, -1); return Math.abs(z) < 142 && a !== null && b !== null && x < a - 6.4 && x > b + 6.4 && Math.hypot(x - c.x, z - c.z) > c.r + 0.4; }, fineX = H.wave / 8;
    for (let z = -152; z < 156; z += H.pitch) { let run = []; const end = () => { if (run.length > 2) lug(run); run = []; }; for (let x = -54; x <= 57; x += fineX) { const zz = z + H.amp * Math.abs((((x / H.wave) % 1) + 1) % 1 - 0.5) * 2; if (ok(x, zz)) run.push([x, zz]); else end(); } end(); } }
  const treads = merge(...lugs), pivotRings = []; { const c = D.pivot; for (let r = c.r; r > 5; r -= 5.2) pivotRings.push(K.warp(K.lathe([[r - 1.7, 0], [r - 1.1, 1], [r + 1.1, 1], [r + 1.7, 0]], { seg: n(72, 24) }), ([x, y, z]) => { const Z = z + c.z; return [x + c.x, recess(Z) - y * D.tread, Z]; }, 40)); }
  // strips hang downwards: make sure they face down
  const faceDown = (g) => { const p = g.attributes.position, q = g.index.array, N = g.attributes.normal; for (let k = 0; k < q.length; k += 3) { const [a, b, c] = [q[k], q[k + 1], q[k + 2]], y = (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a)); if (y > 0) { q[k + 1] = c; q[k + 2] = b; } } for (let i = 0; i < N.count; i++) if (N.getY(i) > 0) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); return g; };
  lay('Outsole', { zh: '生膠大底', step: 'form', tech: '剖面掃掠；花紋是真的凸條', explode: [0, 0, 0], note: '人字紋一條一條沿鞋形裁斷，前掌是同心圓轉向區' }, mesh(shade(rim, ([, y, z]) => 0.93 + 0.1 * smooth(0, 6, y - sole.floor(z))), gum), mesh(shade(faceDown(merge(treads, ...pivotRings)), ([, y, z]) => 0.6 + 0.58 * smooth(D.tread, 0, y - sole.floor(z))), gum));
  { const c = D.pivot, dot = K.xf(K.lathe([[0, 0], [2.6, 0], [3.4, 0.5], [3.6, 2.8]], { seg: 28 }), { p: [c.x, sole.floor(c.z) + 0.1, c.z] }); lay('PivotDot', { zh: '轉向圓心', step: 'detail', tech: '車削', explode: [0, 0, 0] }, mesh(dot, stripe)); }

  // insole: a thin cushion with a raised rim and a printed mark at the heel
  const PX = 2048 / 300, print = K.texture(K.canvas(1024, 2048, (g) => { // drawn at 1 mm = PX, toe at the top, so the wearer reads it looking down
    g.fillStyle = '#1b5a5f'; g.fillRect(0, 0, 1024, 2048); g.strokeStyle = '#2d7479'; g.lineWidth = 4; for (let i = 0; i < 40; i++) { g.beginPath(); for (let x = 0; x <= 1024; x += 50) g.lineTo(x, i * 52 + (x / 50 % 2 ? 20 : 0)); g.stroke(); }
    const cx = 512, cy = (150 + 78) * PX; g.fillStyle = '#1b5a5f'; g.beginPath(); g.ellipse(cx, cy, 21 * PX, 35 * PX, 0, 0, 7); g.fill(); g.strokeStyle = '#f0e3c8'; g.lineWidth = 7; g.stroke(); flame(g, cx, cy + 9 * PX, PX * 1.35, '#e2743a'); g.fillStyle = '#f0e3c8'; g.font = '800 40px "Noto Sans TC","Noto Sans CJK TC",sans-serif'; g.textAlign = 'center'; g.fillText('EMBER 85', cx, cy + 19 * PX); }), { color: true, wrap: false });
  const cup = (d) => (z) => bed(2.8 + d)(z), insoleUv = (u, v, p) => [clamp(0.5 - p[0] / 150), clamp((p[2] + 150) / 300)];
  const cushion = K.orient(merge(K.grid([inwards(-9, bed(0.4), 1), edge(-9, bed(0.4)), edge(-8.6, cup(4.6)), edge(-9.2, cup(5.2))], { closeV: true, uv: insoleUv }), K.grid([edge(-9.2, cup(5.2)), edge(-10.4, cup(4.6)), edge(-12.5, cup(2)), edge(-15.5, cup(0.4)), inwards(-15.5, cup(0.1), 0.4), inwards(-15.5, cup(0.1), 0.75), inwards(-15.5, cup(0.1), 1)], { closeV: true, uv: insoleUv })));
  lay('Insole', { zh: '鞋墊', tech: '外形往內偏移＋印花', explode: [0, 74, 0] }, mesh(cushion, mat.cloth('#ffffff', { map: print, side: THREE.FrontSide, normalMap: K.bump('weave', { strength: 1 }, 26), normalScale: new THREE.Vector2(0.3, 0.3) })));

  // ---------------------------------------------------------------- 4. the upper: pieces laid one over another
  const step = 2.4 * fine, grid = 3.4 * fine, O = { shell: [0, 118, 0] };
  const piece = (edges, o) => cut(L, edges, { step, mesh: grid, ...o });
  const shell = piece(C.base, { lift: -2.6, thick: 2.6, skirt: 0, edge: 1.3, color: COL.white, holes: F.perf, holeR: D.perf.r, mesh: 3.6 * fine });
  const inside = piece(C.base, { lift: -3.6, thick: 0.9, skirt: 0, edge: 0.6, color: COL.lining, back: COL.lining, step: step * 1.8, mesh: grid * 2.2 });
  const ankle = piece(C.ankle, { thick: 1.1, color: COL.white, puff: 0.5 }), guard = piece(C.toeGuard, { thick: 1.4, color: COL.teal }), counter = piece(C.heelCounter, { thick: 1.4, over: [ankle], color: COL.teal, puff: 0.4 });
  const flameL = piece(C.flameL, { thick: 1.3, over: [ankle, guard, counter], color: COL.orange, round: 2, step: step * 0.75 }), flameM = piece(C.flameM, { thick: 1.3, over: [ankle, guard, counter], color: COL.orange, round: 2, step: step * 0.75 });
  const stay = piece(C.eyestay, { thick: 1.5, over: [ankle], color: COL.teal, skirt: 0.6 }), strip = piece(C.backStrip, { thick: 1.2, over: [ankle, counter], color: COL.teal, step: step * 0.8 });
  const sew = (p, o) => strew(stitch(2.35, 0.4, 4), seams(p, { pitch: 3.1 * fine, ...o }));
  lay('Upper', { zh: '鞋面底片', step: 'form', tech: '鞋楦曲面上的一整張裁片，鞋頭真的打孔', explode: O.shell, note: '鞋楦由 23 個圍度截面放樣；裁片在曲面座標裡三角化，再依法線推出厚度' }, mesh(shell.geo, plain));
  lay('Lining', { zh: '橘色內裡', step: 'part', tech: '同一張裁片往內偏移 3.6 mm', explode: O.shell }, mesh(inside.geo, lining));
  const PIECES = [['Ankle', '腳踝片', ankle, [0, 124, -58], threadTan], ['ToeGuard', '包頭片', guard, [0, 112, 66], thread], ['HeelCounter', '後跟杯', counter, [0, 104, -92], thread], ['FlameOuter', '外側火焰片', flameL, [84, 118, 0], thread], ['FlameInner', '內側火焰片', flameM, [-84, 118, 0], thread], ['Eyestay', '鞋眼片', stay, [0, 158, 40], thread], ['BackStrip', '後縫條', strip, [0, 128, -124], thread]];
  for (const [name, zh, p, explode, yarn] of PIECES) { lay(name, { zh, tech: '沿鞋楦偏移的裁片，邊緣內捲', explode }, mesh(p.geo, p === ankle ? plain : leather)); lay(`${name}Seam`, { zh: `${zh}縫線`, step: 'detail', tech: '沿邊緣內 2.2 mm 排縫線', explode }, mesh(sew(p), yarn)); }

  const mark = piece(C.heelMark, { lift: 0, thick: 1, over: [counter], edge: 0.8, round: 1, step: step * 0.5, mesh: grid * 0.7, skirt: 0.2, color: COL.orange, wobble: 0 }); lay('HeelMark', { zh: '後跟火焰標', step: 'detail', tech: '沿鞋楦偏移的凸標', explode: [0, 104, -124] }, mesh(mark.geo, soft));

  // ---------------------------------------------------------------- 5. the padded collar: one closed cushion bent over the top edge
  const flip = (e) => e.pts.slice().reverse(), even = (pts, N) => { const S = [0]; for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(...sub(L.S(pts[i]), L.S(pts[i - 1])))); let k = 0; return range(N, (i) => { const s = S[S.length - 1] * i / (N - 1); while (k < S.length - 2 && S[k + 1] < s) k++; const f = clamp((s - S[k]) / (S[k + 1] - S[k] || 1)); return [0, 1].map((c) => lerp(pts[k][c], pts[k + 1][c], f)); }); };
  const half = n(62, 20), topEdge = [...even(flip(C.base[2]), half), ...even(flip(C.base[5]).map(([u, v]) => [u, v + 2]), half).slice(1)], lowEdge = [...even(flip(C.ankle[4]), half), ...even(flip(C.ankle[3]), half).slice(1)], outerMm = D.pieces.eyestay[D.pieces.eyestay.length - 1][1];
  const column = (j) => { // the cushion's section at column j: at(h, o), h mm below the collar edge, o mm off the last
    const a = topEdge[j], b = lowEdge[j], H = Math.hypot(...sub(L.S(a), L.S(b))), v = a[1] > 1 ? 2 - a[1] : a[1], show = smooth(outerMm - 5, outerMm + 9, v * L.girth(a[0], 1)), f = j / (topEdge.length - 1), rear = smooth(0.24, 0.4, f) * smooth(0.76, 0.6, f);
    return { H, show, at: (h, o) => L.lift([lerp(a[0], b[0], h / H), lerp(a[1], b[1], h / H)], o), rear };
  };
  const ribbed = (h) => Math.exp(-(((h - 13) / 1.9) ** 2)) + Math.exp(-(((h - 24) / 1.9) ** 2)), P = D.pad;
  const section = ({ H, show, rear }) => { const pts = [[H + 4, -0.6], [H + 0.5, 0.3], [H - 3, 2.4], [H - 8, P * 0.8], [H * 0.55, P], [H * 0.3, P], [5, P * 0.86], [-0.5, P * 0.5], [-2.6, -0.6], [-2.2, -4.4], [2, -8.2], [10, -9.8], [24, -9.6], [36, -7], [47, -3.9], [44, -3]]; return pts.map(([h, o]) => [show < 1 && h < 0 ? h * show + 0.6 * (1 - show) : h, o > -1 ? lerp(-1.4, o, show) : o]).map((q) => [...q, rear]); };
  const cushionRows = topEdge.map((_, j) => { const c = column(j), S = K.spline(section(c), true), N = n(52, 18); return range(N, (i) => { const [h, o] = S(i / N), g = o > 0 ? 2.3 * c.rear * ribbed(h) * smooth(0, 3, o) : 0; return c.at(h, o - g); }); });
  const padUv = (u, v) => [u * 7, v * 3.4], padG = K.orient(merge(K.grid(cushionRows, { closeV: true, uv: padUv }), K.fan(cushionRows[0]), K.fan(cushionRows[cushionRows.length - 1], true))); K.tint(padG, (p, q, [u, v]) => (v / 3.4 > 0.56 && v / 3.4 < 0.99 ? COL.lining : COL.teal));
  lay('Collar', { zh: '厚墊鞋領', step: 'form', tech: '沿領口掃一個封閉的墊子剖面', explode: [0, 186, -30], note: '後方兩道橫溝讓腳踝能彎' }, mesh(padG, soft));

  // ---------------------------------------------------------------- 6. tongue
  const tg = K.table(D.tongue), dU = range(190, (i) => L.along(F.vamp, i - 16)), uAt = (d) => { const q = clamp(d + 16, 0, 188.99), i = Math.floor(q); return lerp(dU[i], dU[i + 1], q - i); }, dOf = (u) => { let i = 0; while (i < 188 && dU[i + 1] < u) i++; return i - 16 + clamp((u - dU[i]) / (dU[i + 1] - dU[i] || 1)); };
  const crown = (d, V) => { const free = smooth(112, 134, d), gap = F.gap(L.S([uAt(d), 0])[1]) + 2.5, x = clamp(1 - (V / gap) ** 2), held = -4.4 + 3.4 * x * smooth(4, 24, d); return lerp(held, 0.8, free); }; // how high the tongue's face stands: pressed down under the eyestay, full in the gap, free above
  const onTongue = (d, V, o) => { const u = uAt(d), p = L.S(F.at(u, V)), c = L.S([u, 0]), f = L.frame([u, 0]), k = 0.5 * smooth(108, 146, d), e = sub(p, c), sag = e[1] * f.n[1] + e[2] * f.n[2], q = add(p, f.n, -sag * k), nn = unit(mix3(L.frame(F.at(u, V)).n, f.n, k)); return add(q, nn, o + tg(d)[2]); };
  const TOP = D.tongue[D.tongue.length - 1][0], ringT = (d, grow = 1) => { const [hw, th] = tg(d); return range(n(48, 20), (i, N) => { const a = i / N * TAU, c = Math.cos(a), s = Math.sin(a), V = hw * grow * Math.sign(c) * Math.abs(c) ** 0.62, y = Math.sign(s) * Math.abs(s) ** 0.75, top = crown(d, V); return onTongue(d, V, top - th * grow / 2 + th * grow / 2 * y); }); };
  const ds = [...range(n(34, 14), (i, N) => lerp(D.tongue[0][0], TOP, i / (N - 1))), TOP + 0.6, TOP + 1], tongueRows = ds.map((d, i) => ringT(Math.min(d, TOP + (d - TOP) * 1), d > TOP ? (d > TOP + 0.8 ? 0.45 : 0.86) : 1)), tongueG = K.orient(merge(K.grid(tongueRows, { closeV: true, uv: (u, v, p) => [p[0] / 34, ds[Math.round(u * (ds.length - 1))] / 34] }), K.fan(tongueRows[0]), K.fan(tongueRows[tongueRows.length - 1], true)));
  const hang = [0, 196, 78]; lay('Tongue', { zh: '鞋舌', step: 'form', tech: '沿楦脊放樣的軟墊', explode: hang }, mesh(tongueG, nylon));
  { const e = (s) => range(30, (i) => { const d = lerp(2, TOP - 3, i / 29), [hw, th] = tg(d); return onTongue(d, s * (hw + 0.2), crown(d, s * hw) - th / 2); }), over = range(15, (i) => { const x = lerp(1, -1, i / 14), [hw, th] = tg(TOP); return onTongue(TOP + 1.6 - 2 * Math.abs(x) ** 5, x * hw * 0.98, 0.8 - th / 2); });
    const wrapT = K.table([[0, 3.4], [0.25, 4.7], [0.37, 6], [0.405, 5.3], [0.425, 4.3], [0.5, 3.9]]); // always a little more than half the tongue's thickness, or the nylon shows through
    lay('TongueBinding', { zh: '鞋舌包邊', step: 'detail', tech: '掃掠：扁管包住邊緣', explode: hang }, mesh(K.sweep([...e(1), ...over, ...e(-1).reverse()], { shape: (t) => K.superellipse(2.4, wrapT(0.5 - Math.abs(t - 0.5)), 2.6, 12), r: 1, seg: n(150, 50), up: [1, 0, 0] }), tape)); }
  { const { up, w, h } = D.label, x0 = 0.92, art = K.texture(K.canvas(608, 400, (g) => { g.fillStyle = COL.orange; g.fillRect(0, 0, 608, 400); g.fillStyle = 'rgba(80,25,5,.16)'; for (let y = 0; y < 400; y += 6) g.fillRect(0, y, 608, 2.4); g.strokeStyle = '#f7ecd3'; g.lineWidth = 7; g.strokeRect(24, 24, 560, 352); flame(g, 304, 262, 9.4, '#f7ecd3'); g.fillStyle = '#17555a'; g.beginPath(); g.ellipse(306, 244, 17, 26, 0.1, 0, 7); g.fill(); g.fillStyle = '#f7ecd3'; g.font = '800 58px "Noto Sans TC","Noto Sans CJK TC",sans-serif'; g.textAlign = 'center'; g.fillText('EMBER 85', 304, 342); }), { color: true, wrap: false });
    const xs = [-1, -0.985, -0.95, ...range(9, (i) => lerp(-x0, x0, i / 8)), 0.95, 0.985, 1], rows = xs.map((a) => xs.map((b) => { const r = Math.max(Math.abs(a), Math.abs(b)), V = b * w / 2, d = up + a * h / 2; return onTongue(d, V, crown(d, V) + (r > 0.99 ? -0.4 : r > 0.97 ? 0.7 : 1)); })), g = K.grid(rows, { uv: (u, v) => [(xs[Math.round(v * (xs.length - 1))] + 1) / 2, (xs[Math.round(u * (xs.length - 1))] + 1) / 2] }); if (g.attributes.normal.getZ(112) < 0) { const q = g.index.array; for (let i = 0; i < q.length; i += 3) [q[i + 1], q[i + 2]] = [q[i + 2], q[i + 1]]; const N = g.attributes.normal; for (let i = 0; i < N.count * 3; i++) N.array[i] *= -1; }
    const lap = [], q = 0.93; for (const [a, b, c, d] of [[-q, -q, -q, q], [-q, q, q, q], [q, q, q, -q], [q, -q, -q, -q]]) for (let i = 0; i < 12; i++) { const s = lerp(a, c, i / 12), t = lerp(b, d, i / 12), D2 = up + s * h / 2, V = t * w / 2; lap.push([onTongue(D2, V, crown(D2, V) + 1.05), L.frame(F.at(uAt(D2), V)).n]); } lap.push(lap[0]);
    lay('Label', { zh: '鞋舌布標', step: 'detail', tech: '貼在鞋舌上的薄片＋程式畫的圖案', explode: [0, 196, 104] }, mesh(g, mat.cloth('#ffffff', { map: art, side: THREE.FrontSide, roughness: 0.8 })), mesh(strew(stitch(2.2, 0.36, 5), pace(lap.map((x) => x[0]), lap.map((x) => x[1]), 3)), thread)); }

  // ---------------------------------------------------------------- 7. eyelets and laces
  const seat = (p) => stay.offsetAt(p), eyeG = K.lathe([[D.eyelets.r - 0.7, -1.2], [D.eyelets.r - 0.55, 0.5], [D.eyelets.r, 0.95], [D.eyelets.r + 0.9, 0.8], [D.eyelets.r + 1.6, 0.2], [D.eyelets.r + 1.7, -0.3]].reverse(), { seg: n(26, 12), crease: 60 }), pit = K.lathe([[0, 0], [D.eyelets.r - 0.4, 0]], { seg: 16 });
  const eyes = F.eye.flat().map((p) => ({ q: L.lift(p, seat(p)), t: unit(L.frame(p).du), n: L.frame(p).n })), tie = [0, 214, 96];
  if (K.orient(eyeG).attributes.normal.getY(0) === undefined) throw new Error('eyelet'); for (const g of [pit]) if (g.attributes.normal.getY(0) < 0) K.xf(g, { r: [180, 0, 0] });
  lay('Eyelets', { zh: '黃銅鞋眼', tech: '車削＋陣列', explode: [0, 178, 64] }, mesh(strew(eyeG, eyes, { slant: 0 }), brass), mesh(strew(pit, eyes.map((e) => ({ ...e, q: add(e.q, e.n, 0.15) })), { slant: 0 }), dark));
  const W = D.lace.w, T = D.lace.t, laceG = [];
  /** One run of lace from eyelet a, over the tongue, to b. `over`: this is the upper band of the crossing. `dive` says how it arrives: under the eyestay, or into the knot; 'bar' = the first run, under the eyestay at both ends. */
  function strand(a, b, { over = false, dive = 'under', to = null } = {}) {
    const A = L.S(a), N = n(31, 14), ga = Math.abs(a[1]) * L.girth(a[0], a[1]), gb = Math.abs(b[1]) * L.girth(b[0], b[1]), sa = Math.sign(a[1]), sb = dive === 'knot' ? 0 : Math.sign(b[1]), path = [], wide = [], ws = [];
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), u = lerp(a[0], b[0], t), V = lerp(sa * ga, sb * gb, t), p = F.at(u, V), d = dOf(u), edgeMm = F.gap(L.S([u, 0])[1]), out = Math.abs(V) - edgeMm, fromA = Math.abs(V - sa * ga), low = crown(d, V) + tg(d)[2] + T * 0.62, high = seat(a) + 1.05 + T / 2;
      const near = V * sa > 0 && dive !== 'bar', climb = (high - low) * smooth(-0.75 * edgeMm, 0.5, out), centre = 1 - smooth(6.5, 11, Math.abs(V)); // a taut lace starts to climb well before the edge of the eyestay
      let o = near ? low + climb : low - 0.7 * smooth(-4, 1, out); // on its own side the lace lies on the eyestay, on the other it slips below
      if (over) o += (T * 1.12 + (near ? 0 : climb)) * centre; // two crossing bands overlap about 9 mm to each side of the ridge: the upper one stays clear of the lower one that far
      if (dive === 'knot') o = Math.max(o, lerp(o, to, smooth(0.35, 1, t)));
      const hole = dive === 'bar' ? 99 : fromA; o -= 2.9 * smooth(3.4, 0.4, hole); path.push(L.lift(p, o)); wide.push(L.frame(p).n); ws.push(lerp(D.eyelets.r * 1.3, W, smooth(1.5, 9, hole)));
    }
    const w2 = wide.map((nn, i) => cross(nn, unit(sub(path[Math.min(N - 1, i + 1)], path[Math.max(0, i - 1)])))); laceG.push(band(path, w2, { w: (k) => ws[Math.round(k * (N - 1))], t: T, uvLen: W * 1.6 }));
  }
  strand(F.eye[0][0], F.eye[0][1], { dive: 'bar' });
  for (let i = 0; i < F.eye.length - 1; i++) for (const s of [0, 1]) strand(F.eye[i][s], F.eye[i + 1][1 - s], { over: (i + s) % 2 === 1 });
  for (const s of [0, 1]) strand(F.eye[F.eye.length - 1][s], [F.knot, 0.0001], { dive: 'knot', to: 4.6 });
  lay('Laces', { zh: '交叉鞋帶', tech: '扁帶掃掠：從鞋眼穿出、壓過鞋舌、鑽進對側', explode: tie, note: '每一段一端在鞋眼片上面、另一端在下面，跟真的穿法一樣' }, mesh(merge(...laceG), lace));
  // the bow: the loops turn on edge at their tips, because a flat band cannot bend sideways
  const bowG = [], tips = [], up3 = unit(L.frame([F.knot, 0]).du), nK = L.frame([F.knot, 0]).n, KNOT = L.lift([F.knot, 0], 6.4);
  for (const key of ['loopL', 'loopM', 'endL', 'endM']) {
    const loop = key.startsWith('loop'), raw = F.bow[key], N = n(loop ? 76 : 46, 24), S = K.spline(raw.map(({ p, o }) => [...L.lift(p, o), ...L.frame(p).n])), pts = K.even(S.points(N * 3).map((q) => q), N), path = pts.map((q) => q.slice(0, 3)), nn = pts.map((q) => unit(q.slice(3))), s = key.endsWith('L') ? 1 : -1;
    const wide = path.map((p, i) => { const t = unit(sub(path[Math.min(N - 1, i + 1)], path[Math.max(0, i - 1)])), side = unit(cross(nn[i], t)), q = i / (N - 1), a = loop ? -s * 1.2 * smooth(0, 0.5, q) * (1 - 0.8 * smooth(0.6, 0.9, q)) : 0.25 * Math.sin(i / N * 5) * s; return side.map((v, c) => v * Math.cos(a) + nn[i][c] * Math.sin(a)); });
    const cutAt = loop ? N : N - Math.round(N * D.aglet * 0.8 / K.pathLength(path)); bowG.push(band(path.slice(0, cutAt + (loop ? 0 : 1)), wide, { w: (k) => W * (loop ? lerp(0.72, 1, smooth(0, 0.12, Math.min(k, 1 - k))) : lerp(1, 0.4, smooth(0.84, 0.99, k))), t: (k) => (loop ? T : lerp(T, 0.9, smooth(0.9, 0.99, k))), uvLen: W * 1.6 }));
    if (!loop) tips.push(K.sweep(K.even(path.slice(cutAt - 2), 8), { r: 1, shape: (t) => K.superellipse(2.5 - 0.5 * t, (1.35 - 0.1 * t) * (t > 0.97 ? 0.8 : 1), 2.2, 14), seg: n(14, 6), up: wide[cutAt] })); // K.sweep lays the section's first axis along `up`
  }
  const wrapN = n(30, 14), side3 = unit(cross(up3, nK)), loopRing = range(wrapN, (i) => { const a = i / wrapN * TAU; return add(add(KNOT, up3, Math.cos(a) * 5.6), nK, Math.sin(a) * 3.9 - 0.6); }); bowG.push(band(loopRing, loopRing.map((_, i) => add(side3, up3, 0.16 * Math.sin(i / wrapN * TAU))), { w: W * 1.08, t: 2, closed: true, uvLen: W * 1.6 }));
  const bowAway = [0, 236, 136]; lay('Bow', { zh: '蝴蝶結', tech: '扁帶掃掠，環尖側立', explode: bowAway }, mesh(merge(...bowG), lace)); lay('Aglets', { zh: '鞋帶頭', step: 'detail', tech: '掃掠', explode: bowAway }, mesh(merge(...tips), hard));

  // ---------------------------------------------------------------- 8. pull tab: webbing up the back of the collar, over, and down inside
  { const c = column((topEdge.length - 1) / 2), y1 = D.tab.y[1], outer = range(9, (i) => c.at(lerp(c.H - 5, 3, i / 8), P * lerp(0.93, 0.9, i / 8) + 1.9)), a = outer[8], air = [[a[1] + 8, a[2] - 0.6], [y1 - 7, a[2] + 0.4], [y1 - 1.6, a[2] + 3.4], [y1, a[2] + 7.6], [y1 - 2.4, a[2] + 11.8], [y1 - 9, a[2] + 13.8]].map(([y, z]) => [a[0], y, z]), down = [5, 12, 20].map((h) => c.at(h, -10.9)), path = K.even(K.spline([...outer, ...air, ...down]).points(120), n(70, 24)), box = [];
    for (const [h0, x0, h1, x1] of [[c.H - 7, -6.4, c.H - 7, 6.4], [c.H - 7, 6.4, c.H - 18, 6.4], [c.H - 18, 6.4, c.H - 18, -6.4], [c.H - 18, -6.4, c.H - 7, -6.4]]) for (let i = 0; i < 6; i++) { const p = c.at(lerp(h0, h1, i / 6), P * 0.93 + 2.85); box.push([[p[0] + lerp(x0, x1, i / 6), p[1], p[2]], [0, 0.15, -1]]); } box.push(box[0]);
    lay('PullTab', { zh: '後拉環', tech: '織帶掃掠', explode: [0, 206, -96] }, mesh(band(path, path.map(() => [1, 0, 0]), { w: D.tab.w, t: 1.9, uvLen: 9 }), webbing), mesh(strew(stitch(2.2, 0.4, 5), pace(box.map((x) => x[0]), box.map((x) => unit(x[1])), 2.9)), thread)); }

  // ---------------------------------------------------------------- 9. movement
  m.motion('Step', { zh: '踏步彎折', period: 3, hint: '後跟抬起，整隻鞋在蹠骨處彎' }, (t) => bend(smooth(0.3, 1.25, t) * (1 - smooth(1.6, 2.7, t))));
  m.control('Bend', { zh: '抬起鞋跟', part: ['HeelCounter', 'BackStrip', 'HeelMark'], kind: 'slide', hint: '按住後跟往上拖' }, (v) => { if (v) bend(v); });
  // assembly: every part travels along its own exploded-view line, a few at a time
  const ORDER = [['Outsole', 'PivotDot'], ['Midsole', 'Foxing', 'SoleSeam', 'ToeRibs'], ['Insole'], ['Upper', 'Lining'], ['Ankle', 'AnkleSeam'], ['Collar'], ['ToeGuard', 'ToeGuardSeam', 'HeelCounter', 'HeelCounterSeam', 'HeelMark'], ['FlameOuter', 'FlameOuterSeam', 'FlameInner', 'FlameInnerSeam', 'BackStrip', 'BackStripSeam'], ['PullTab', 'Tongue', 'TongueBinding', 'Label'], ['Eyestay', 'EyestaySeam', 'Eyelets'], ['Laces'], ['Bow', 'Aglets']], beat = 0.55, take = 1.1;
  const when = new Map(ORDER.flatMap((names, i) => names.map((q) => [q, i * beat]))), movers = m.parts.filter((p) => when.has(p.name));
  const lift = 1.0, near = 0.5; // it starts as a whole shoe, comes apart in one second to half the exploded distance (so it stays in the picture), then goes together in order
  m.motion('Assemble', { zh: '拆開再一層層組裝', period: lift + 0.4 + beat * (ORDER.length - 1) + take + 0.4, loop: false }, (t) => { for (const p of movers) { const k = near * smooth(0, lift, t) * (1 - smooth(0, 1, (t - lift - 0.4 - when.get(p.name)) / take)); p.inner.position.set(p.explode.x * k, p.explode.y * k, p.explode.z * k); } });
  return m;
}
/** The maker's mark on a canvas: k px per mm, standing on (x, y). */
function flame(g, x, y, k, color) { const P = MARK.map(([a, b]) => [x + a * k, y - b * k]), N = P.length, at = (i) => P[(i + N) % N]; g.fillStyle = color; g.beginPath(); g.moveTo(...P[0]); for (let i = 0; i < N; i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; g.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]); } g.fill(); }
