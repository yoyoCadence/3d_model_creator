// 打字機: a pressed-steel shell with an S-shaped edge, 43 keys and 43 type bars laid out by formula, a carriage that carries the paper.
// Sections: 1 materials, 2 shell, 3 ribbon cover, 4 keyboard, 5 type basket, 6 ribbon, 7 carriage, 8 rear, 9 trim, 10 mechanism.
// Everything that moves is posed by one function, apply(state); the Type motion and the visitor's own typing (typing.js) only make states.
import * as K from '../../kit/index.js';
import sheet, { D, KEYS, TEXT, TYPED, CHAR, LINE, edge, shellPlan, coverTop, mouth, typeBar, paperPath } from './sheet.js';
import { maker } from './lettering.js';
import { typist, SHIFTED } from './typing.js';
const { mat, mesh, group, at, xf, merge, TAU, RAD, range, lerp, smooth, clamp } = K, { Vector3, Matrix4, Color, Group } = K.THREE;

/** Flat strip laid along a line on a surface: gold leaf, pinstripes. pts and normals in 3D, w = half width per point. */
function inlay(pts, normals, w, lift = 0.16) {
  const V = (p) => new Vector3(...p), rows = [[], []];
  pts.forEach((p, i) => { const a = V(pts[Math.max(0, i - 1)]), b = V(pts[Math.min(pts.length - 1, i + 1)]), n = V(normals[i]).normalize(), side = n.clone().cross(b.sub(a).normalize()).normalize(), c = V(p).addScaledVector(n, lift), h = typeof w === 'number' ? w : w[i]; rows[0].push(c.clone().addScaledVector(side, h).toArray()); rows[1].push(c.clone().addScaledVector(side, -h).toArray()); });
  return K.grid(rows);
}
/** Vertex colour as plain brightness: deep parts are painted darker, because a studio light has no idea they sit in a hole. */
const shade = (g, fn) => { const c = new Color(); return K.tint(g, (p, n, t) => c.setScalar(fn(p, n, t)).clone()); };
/** Gives every vertex the same texture coordinate: a flat swatch in an atlas. */
const swatch = (g, u, v) => { const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, u, v); return g; };

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), S = D.shell, C = D.carriage, PL = C.platen;

  // ================================================================ 1. materials
  // wrinkle finish: a tangle of rounded ridges, two sizes
  const N = K.noise(21), wrinkle = K.normals(384, 384, (u, v) => { const w = N.fbm(u * 6, v * 6, 3, 2, 6) * 0.5, a = 1 - Math.abs(N(u * 34 + w * 3, v * 34, 0, 34)) * 2.6, b = 1 - Math.abs(N(u * 22, v * 22 + w * 3, 7, 22)) * 2.6; return clamp(Math.max(a, b)) ** 0.7; }, 2);
  const both = K.THREE.DoubleSide, enamel = mat.lacquer('#0b3b2d', { roughness: 0.38, clearcoatRoughness: 0.05, side: both });
  const crinkle = mat.paint('#112f26', { roughness: 0.46, clearcoat: 0.35, clearcoatRoughness: 0.35, normalMap: K.texture(wrinkle), side: both });
  const nickel = mat.metal('#d3d4d2', { roughness: 0.17 }), steel = mat.steel({ roughness: 0.34 }), inner = mat.steel({ color: '#c2c6c9', roughness: 0.36, vertexColors: true });
  const dark = mat.iron({ color: '#15181a', roughness: 0.62 }), rubber = mat.rubber('#242527', { roughness: 0.7 }), bakelite = mat.plastic('#141415', { roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.18 });
  const leaf = mat.gold({ color: '#f0b94e', roughness: 0.42, metalness: 0.55, side: both }), felt = mat.cloth('#7c2420'), segSteel = mat.steel({ color: '#a9adb0', roughness: 0.42, vertexColors: true }), ribbonMat = mat.cloth('#ffffff', { vertexColors: true, sheen: 0.2 });

  // ================================================================ 2. shell: one wall that runs round the foot outline
  const plan = K.even(shellPlan(12), n(280, 90), true).map((p, i, a) => { const b = a[(i + 1) % a.length], c = a[(i + a.length - 1) % a.length], l = Math.hypot(b[0] - c[0], b[1] - c[1]); return { x: p[0], z: p[1], nx: (b[1] - c[1]) / l, nz: -(b[0] - c[0]) / l }; });
  const facing = (nz) => smooth(0.3, 0.95, nz), lean = (nz) => lerp(S.lean, S.leanFront, facing(nz));
  /** How far the wall stands in from the foot outline at height y, under a top edge at height H. */
  const inset = (y, H, nz) => { const f = facing(nz), t = clamp((y - S.y0) / (H - S.y0)); return lean(nz) * t ** lerp(2.4, 1, f) - 1.6 * (1 - f) * Math.sin(Math.PI * t) * smooth(30, 80, H - S.y0); };
  const onWall = (p, y) => { const H = edge(p.z), i = inset(y, H, p.nz), k = inset(y + 0.5, H, p.nz) - inset(y - 0.5, H, p.nz); return { p: [p.x - p.nx * i, y, p.z - p.nz * i], n: [p.nx, k, p.nz] }; };
  const sidePt = (s, z) => ({ x: s * (S.half - 3 * (z - S.back) / (S.front - S.back)), z, nx: s, nz: 0.01 }); // the straight part of a side
  function wall({ back = 0, top = true } = {}) { // back: distance behind the outer face; top: with the rolled edge and the flange
    return K.grid(plan.map((p) => {
      const H = edge(p.z), L = lean(p.nz), R = S.roll, y1 = H - R - (top ? 0 : 7), k = top ? 14 : 5, a = range(k, (i) => { const y = lerp(S.y0 + 0.3, y1, i / (k - 1)); return [inset(y, H, p.nz) + back, y]; }), q = [];
      if (top) {
        const from = a[k - 1]; for (let i = 1; i <= 6; i++) { const t = i / 6; q.push([(1 - t) ** 2 * from[0] + 2 * t * (1 - t) * L + t * t * (L + R), (1 - t) ** 2 * from[1] + 2 * t * (1 - t) * H + t * t * H]); }
        const w = L + R + S.flange; q.push([w - 1.6, H - 0.15], [w - 0.5, H - 0.6], [w, H - 1.6], [w, H - 9]); a.unshift([3, S.y0], [0.6, S.y0]);
      }
      return [...a, ...q].map(([i, y]) => [p.x - p.nx * i, y, p.z - p.nz * i]);
    }), { closeU: true, flip: back === 0 });
  }
  m.part('Shell', { zh: '機身外殼', step: 'form', tech: '放樣：剖面沿底部輪廓走一圈，高度讀側視圖的 S 線', explode: [0, 0, 0], note: '前緣後傾 13 mm，側面只收 4 mm；上緣捲邊再往內摺 5 mm，看得到鐵皮的厚度' }, mesh(K.boxUV(wall(), 60), enamel), mesh(wall({ back: 2.6, top: false }), dark));
  const footPlan = (d) => plan.map((p) => [p.x - p.nx * d, p.z - p.nz * d]);
  m.part('Base', { zh: '底板與腳墊', tech: '線腳＋車削', explode: [0, -64, 0] }, mesh(K.mould(footPlan(4), [[0, 7.6], [0, 9.4]]), dark),
    K.instances(K.lathe([[0, 0], [10.5, 0], [12, 1.4], [12, 6.4], [10.8, 8.4], [0, 8.4]], { seg: n(28, 12) }), rubber, [[1, D.feet.zf], [-1, D.feet.zf], [1, D.feet.zb], [-1, D.feet.zb]].map(([s, z]) => K.mat4({ p: [s * D.feet.x, 0, z] }))));
  m.part('FootTrim', { zh: '底緣鍍鎳條', step: 'detail', tech: '線腳', explode: [0, -28, 0] }, mesh(K.mould(footPlan(0.4), [[-0.6, 8.6], [1, 8.8], [1.7, 9.8], [1.7, 10.9], [1, 11.8], [-0.6, 12]], { cap: false }), nickel));

  // ================================================================ 3. ribbon cover: a pressed sheet between two outlines
  const CV = D.cover, cover = (() => {
    const P = K.roundPoly([[-CV.mouth.rear, CV.back], [-CV.half, CV.back], [-CV.half, CV.front], [CV.half, CV.front], [CV.half, CV.back], [CV.mouth.rear, CV.back]], [0, 9, 13, 13, 9, 0], 8), len = [0]; for (let i = 1; i < P.length; i++) len.push(len[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const total = len[len.length - 1], near = (x, z) => len[P.reduce((b, p, i) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(P[b][0] - x, P[b][1] - z) ? i : b), 0)], c1 = near(-CV.half, CV.back), c2 = near(-CV.half, CV.front);
    // which point of the mouth each point of the outline looks at: the corners are matched by hand, the rest is interpolated
    const match = K.table([[0, 0], [c1, 0.1], [c2, 0.29], [total / 2, 0.5], [total - c2, 0.71], [total - c1, 0.9], [total, 1]]), M = mouth(401), mAt = (t) => M[Math.round(clamp(t) * 400)], count = n(230, 80), O = K.even(P, count);
    return K.grid(O.map((o, j) => {
      const a = O[Math.max(0, j - 1)], b = O[Math.min(count - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, t = match(total * j / (count - 1)), q = mAt(t), qa = mAt(t - 0.01), qb = mAt(t + 0.01), ql = Math.hypot(qb[0] - qa[0], qb[1] - qa[1]) || 1, mx = -(qb[1] - qa[1]) / ql, mz = (qb[0] - qa[0]) / ql;
      const f = facing(nz), L = 12 * f, R = 4, r = 2, y0 = lerp(lerp(90, 78, smooth(0.3, 1, -nz)), CV.y0, f), A = [o[0] - nx * (L + R), o[1] - nz * (L + R)], B = [q[0] + mx * r, q[1] + mz * r], ya = coverTop(...A), yb = coverTop(...B), out = [];
      for (let i = 0; i < 6; i++) { const s = i / 5, d = L * s; out.push([o[0] - nx * d, lerp(y0, ya - R, s), o[1] - nz * d]); }
      for (let i = 1; i <= 5; i++) { const g = i / 5 * Math.PI / 2, d = L + R * (1 - Math.cos(g)); out.push([o[0] - nx * d, ya - R * (1 - Math.sin(g)), o[1] - nz * d]); }
      const Q = n(14, 5); for (let i = 1; i <= Q; i++) { const s = i / Q, x = lerp(A[0], B[0], s), z = lerp(A[1], B[1], s); out.push([x, coverTop(x, z), z]); }
      for (let i = 1; i <= 4; i++) { const g = i / 4 * Math.PI / 2, d = r * (1 - Math.sin(g)); out.push([q[0] + mx * d, yb - r * (1 - Math.cos(g)), q[1] + mz * d]); }
      out.push([q[0], yb - 9, q[1]]); return out;
    }));
  })();
  m.part('RibbonCover', { zh: '色帶蓋', step: 'form', tech: '衝壓面：外輪廓與開口之間逐點放樣', explode: [0, 118, 30], note: '前緣中央下凹 28 mm，讓坐著的人看得到字桿' }, mesh(K.boxUV(cover, 27), crinkle));
  m.part('MouthTrim', { zh: '開口鍍鎳邊', step: 'detail', tech: '掃掠', explode: [0, 118, 30] }, mesh(K.sweep(mouth(90).map(([x, z]) => [x, coverTop(x, z) - 0.6, z]), { r: 1.25, seg: n(150, 50), ring: n(10, 6) }), nickel));
  // the machine is black inside: bulkhead, deck under the carriage, fulcrum bar for the key levers
  const KD = D.keys, [py, pz] = KD.pivot;
  m.part('Deck', { zh: '內隔板、滑架台、槓桿軸', tech: '擠出', explode: [0, -30, -20] }, mesh(merge(xf(K.box(270, 34, 3), { p: [0, 59, -71] }), K.boxUV(xf(K.box(272, 3, 66, 1), { p: [0, 76, -104] }), 46), xf(K.box(272, 6, 12, 1), { p: [0, 22, pz] })), dark), mesh(xf(K.cyl(2, 266, { seg: 12 }), { r: [0, 0, -90], p: [-133, py, pz] }), steel));

  // ================================================================ 4. keyboard
  // one atlas for the whole keyboard: legends, plus two metal swatches, so a key is a single mesh with a single material
  const COLS = 8, ROWS = 7, CELL = 128, cellOf = (i) => [i % COLS, Math.floor(i / COLS)], sans = '"Helvetica Neue", Arial, "Liberation Sans", sans-serif';
  const legends = K.canvas(COLS * CELL, ROWS * CELL, (g, w, h) => {
    g.fillStyle = '#d6d7d4'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
    KEYS.forEach((k, i) => {
      const [cx, cy] = cellOf(i), x = cx * CELL, y = cy * CELL, o = [x + CELL / 2, y + CELL / 2]; g.save(); g.beginPath(); g.rect(x, y, CELL, CELL); g.clip(); g.fillStyle = k.red ? '#9c2a22' : '#efe4c8'; g.fillRect(x, y, CELL, CELL);
      const r = g.createRadialGradient(...o, 26, ...o, 66); r.addColorStop(0, 'rgba(96,66,20,0)'); r.addColorStop(1, 'rgba(96,66,20,.34)'); g.fillStyle = r; g.fillRect(x, y, CELL, CELL); // old paper under the glass yellows from the rim
      g.fillStyle = k.red ? '#f6ecd2' : '#1c1a17';
      if (k.s.length > 1) { g.translate(...o); g.scale(k.w ? 0.62 : 1, k.w ? 1.05 : 1); g.font = `700 ${k.w ? 40 : k.s.length > 3 ? 32 : 38}px ${sans}`; g.fillText(k.s === 'MAR' ? 'M·R' : k.s, 0, 2); }
      else if (SHIFTED[k.s]) { g.font = `700 50px ${sans}`; g.fillText(SHIFTED[k.s], o[0], o[1] - 24); g.fillText(k.s, o[0], o[1] + 27); }
      else { g.font = `700 74px ${sans}`; g.fillText(k.s, o[0], o[1] + 4); }
      g.restore();
    });
  });
  const surfaceMap = K.canvas(COLS * CELL, ROWS * CELL, (g, w, h) => { g.fillStyle = 'rgb(255,56,255)'; g.fillRect(0, 0, w, h); KEYS.forEach((k, i) => { const [x, y] = cellOf(i); g.fillStyle = 'rgb(255,120,0)'; g.fillRect(x * CELL, y * CELL, CELL, CELL); }); g.fillStyle = 'rgb(255,96,255)'; g.fillRect(7 * CELL, 6 * CELL, CELL, CELL); }); // green = roughness, blue = metalness
  const orm = K.texture(surfaceMap, { wrap: false }), keyMat = mat.metal('#ffffff', { map: K.texture(legends, { color: true, wrap: false }), roughness: 1, roughnessMap: orm, metalnessMap: orm, vertexColors: true, clearcoat: 0.9, clearcoatRoughness: 0.04 });
  const NICKEL = [6.5 / COLS, 0.5 / ROWS], STEEL = [7.5 / COLS, 0.5 / ROWS], rk = KD.r; // last row of the atlas (v runs upward)
  // nickel cup with a rolled lip; the glass sits inside it and is dished 0.8 mm
  const cupOutside = [[-6, -5.4], [-3, -5], [-1.1, -4], [-0.15, -2.6], [0, -1.6], [-0.1, -0.7], [-0.5, -0.15], [-0.95, 0], [-1.35, -0.2], [-1.5, -0.8]];
  const cupRound = K.lathe([[0, -5.4], ...cupOutside.map(([o, y]) => [rk + o, y])], { seg: n(32, 12), crease: 60 }), glassRound = K.lathe(range(6, (i) => { const r = (rk - 1.45) * (1 - i / 5); return [r, -0.75 - 0.8 * (1 - (r / (rk - 1.45)) ** 2)]; }), { seg: n(32, 12) });
  const legendUV = (g, i, w, d) => { const [cx, cy] = cellOf(i), p = g.attributes.position, t = g.attributes.uv; for (let k = 0; k < p.count; k++) t.setXY(k, (cx + 0.5 + p.getX(k) / w * 0.94) / COLS, 1 - (cy + 0.5 + p.getZ(k) / d * 0.94) / ROWS); return g; };
  function keyMesh(k, i) {
    const wide = k.w ? K.rrect(k.w, rk * 2, rk - 0.1, 8) : null, g = [];
    const cup = wide ? K.mould(wide, cupOutside, { cap: 'bottom', crease: 60 }) : cupRound.clone(), top = wide ? xf(K.flat(K.rrect(k.w - 2.9, rk * 2 - 2.9, rk - 1.5, 8)), { r: [-90, 0, 0], p: [0, -0.8, 0] }) : glassRound.clone();
    for (const q of [swatch(cup, ...NICKEL), legendUV(top, i, wide ? k.w - 2.9 : 2 * rk - 2.9, 2 * rk - 2.9)]) g.push(shade(xf(q, { r: [KD.tilt, 0, 0], p: [0, k.y - py, k.z - pz] }), () => 1));
    // stem: a round post with a collar, standing on the turned-up end of the lever
    g.push(shade(swatch(xf(K.lathe([[0, -15], [1.7, -15], [1.7, -10], [2.6, -9.6], [2.6, -8.4], [1.9, -8], [1.9, -4.5]], { seg: n(12, 6) }), { p: [0, k.y - py, k.z - pz] }), ...NICKEL), () => 0.8));
    const z = k.z - pz, y = KD.lever - py, up = k.y - py - 12; // lever: flat strip, eye at the fulcrum, cranked down, then forward under the other rows
    const strip = K.extrude([[-5, -1.5], [-3, 3.5], [4, 4], [44, y + 3], [z - 5, y + 3], [z - 1.7, y + 6], [z - 1.7, up], [z + 1.7, up], [z + 1.7, y - 0.5], [z - 0.8, y - 3], [42, y - 3], [4, -3.4], [-3, -4]], 1.5);
    g.push(shade(swatch(xf(strip, { r: [0, -90, 0] }), ...STEEL), ([, yy, zz]) => 0.1 + 0.55 * smooth(128, 200, zz) * smooth(y - 6, y + 22, yy) + 0.12 * smooth(110, 170, zz)));
    const o = mesh(merge(...g), keyMat, `Key_${i}`); o.position.set(k.x, py, pz); o.userData.part = `Key_${i}`; return o; // its own name for the pointer, inside the row's part
  }
  const keys = KEYS.map(keyMesh);
  [0, 1, 2, 3].forEach((r) => m.part(`KeyRow${r + 1}`, { zh: ['數字列', '上排鍵', '中排鍵', '下排鍵'][r], tech: '公式陣列：每個鍵連著自己的槓桿，樞軸在機身後方', explode: [0, 92 - r * 24, 60 + r * 34], note: '一張 1024 px 的貼圖放所有字樣，加兩格金屬色，一個鍵只要一個網格' }, KEYS.map((k, i) => (k.row === r ? keys[i] : null))));
  // space bar: a bakelite bar on two arms
  const sp = KD.space, bar = K.loft(range(17, (i) => { const u = Math.sin((i / 16 - 0.5) * Math.PI), q = Math.max(0.3, (1 - Math.abs(u) ** 14) ** 0.5); return K.superellipse(sp.d / 2 * q, sp.h / 2 * q, 3, n(20, 10)).map(([a, b]) => [u * sp.w / 2, b - sp.h / 2, a]); }), { linear: true });
  const space = m.part('SpaceBar', { zh: '空白鍵', tech: '放樣＋擠出', at: [0, py, pz], explode: [0, -6, 196] }), sz = sp.z - pz, sy = sp.y - py, low = KD.lever - 6 - py;
  space.add(mesh(xf(bar, { p: [0, sy, sz] }), bakelite), mesh(merge([-40.4, 40.4].map((x) => shade(xf(K.extrude([[0, -4], [0, 2], [46, low + 3], [sz - 6, low + 3], [sz - 2, low + 7], [sz - 2, sy - sp.h + 1], [sz + 2, sy - sp.h + 1], [sz + 2, low - 1], [sz - 2, low - 3], [44, low - 3]], 2.4), { r: [0, -90, 0], p: [x, 0, 0] }), ([, , z]) => 0.12 + 0.5 * smooth(150, 225, z)))), inner));

  // ================================================================ 5. type basket
  const BARS = range(D.bars.count, typeBar), axis = BARS[0].axis, down = [0, -axis[2], axis[1]], frame = (q, x, y, z) => q.applyMatrix4(new Matrix4().makeBasis(new Vector3(...x), new Vector3(...y), new Vector3(...z)));
  const SHIFT = 4.8; // the two letters of a slug are this far apart, and the basket drops by as much for a capital
  const typeBars = BARS.map((b, i) => {
    const L = b.L, perp = new Vector3(...b.tan).cross(new Vector3(...b.dir)).toArray(), sign = Math.sign(new Vector3(...b.dir).cross(new Vector3(...b.up)).dot(new Vector3(...b.tan)));
    const strip = frame(K.extrude([[-3.4, -1.8], [-1.8, -3.4], [1.8, -3.4], [7, -2.4], [L - 14, -1.7], [L - 3, -1.6], [L + 1, -1.4], [L + 1, 1.4], [L - 3, 1.6], [L - 14, 1.7], [9, 2.3], [2.6, 3.4], [-1.8, 3.4], [-3.4, 1.8]], 1.1), b.dir, perp, b.tan);
    // the slug is made square to the paper as it stands at the strike, then swung back to where the bar rests
    const block = xf(K.box(3, 9.4, 3, 0.35, 1), { p: [0, SHIFT / 2, 0.3] }), faces = [0, SHIFT].map((y) => xf(K.box(2.1, 2.9, 0.7), { p: [0, y, -1.5] })), back = new Matrix4().makeRotationAxis(new Vector3(...b.tan), -sign * b.swing), head = new Matrix4().makeTranslation(...b.up.map((v) => v * L));
    const o = mesh(merge(shade(strip, (p) => lerp(0.24, 0.95, smooth(2, L * 0.72, Math.hypot(...p)))), ...[shade(block, () => 1), ...faces.map((f) => shade(f, () => 0.3))].map((f) => f.applyMatrix4(head).applyMatrix4(back))), inner, `TypeBar_${i}`);
    o.position.set(...b.pivot); o.swing = { axis: new Vector3(...b.tan), angle: sign * b.swing }; return o;
  });
  const basket = [m.part('TypeBars', { zh: '字桿', tech: '公式陣列：樞軸排在圓弧上，擺動平面都通過打字點', explode: [0, 74, 20], note: '字塊先照打擊瞬間的方向建好，再轉回靜止位置，所以每支打到紙上都是正的' }, typeBars)];
  // segment: an arc with a slot for every bar
  const sector = (r0, r1, a) => { const q = range(41, (i) => lerp(-a, a, i / 40)); return [...q.map((t) => [r1 * Math.sin(t), -r1 * Math.cos(t)]), ...q.reverse().map((t) => [r0 * Math.sin(t), -r0 * Math.cos(t)])]; };
  const P0 = [0, D.bars.print[0], D.bars.print[1]], rho = D.bars.rho, am = 66 * RAD, onSegment = (g, z = 0) => frame(xf(g, { p: [0, 0, z + D.bars.h] }), [1, 0, 0], down.map((v) => -v), axis).translate(...P0);
  const step = 2 * D.bars.theta / (D.bars.count - 1), tooth = xf(K.box(0.95, 15, 7.5), { p: [0, -rho, 0.8] }), teeth = range(D.bars.count + 1, (i) => xf(tooth.clone(), { r: [0, 0, -D.bars.theta - step / 2 + i * step] }));
  const wire = K.sweep(range(30, (i) => { const t = lerp(-am, am, i / 29); return [(rho + 0.2) * Math.sin(t), -(rho + 0.2) * Math.cos(t), 4.2]; }), { r: 0.8, seg: n(60, 20), ring: 6 }), screwHead = K.lathe([[0, 0], [3.4, 0], [3.4, 0.8], [2.6, 1.7], [1.2, 2.1], [0, 2.2]], { seg: n(18, 8) }), screwCut = xf(K.box(5.6, 1, 0.8), { p: [0, 1.95, 0] });
  const segScrew = (g) => merge([-0.98, 0, 0.98].map((t) => onSegment(xf(g.clone(), { s: 0.6, r: [90, 0, 0], p: [(rho - 8.6) * Math.sin(t), -(rho - 8.6) * Math.cos(t), 0] }))));
  basket.push(m.part('Segment', { zh: '字桿座', tech: '擠出＋陣列：44 片隔齒', explode: [0, 38, -14] }, mesh(merge(shade(onSegment(K.extrude(sector(rho - 11, rho + 10, am), 6, { bevel: 0.7 }), -6), () => 0.62), shade(onSegment(K.extrude(sector(rho + 6.6, rho + 10, am), 8, { bevel: 0.6 }), 0.4), () => 0.5), shade(onSegment(merge(...teeth)), () => 0.42)), segSteel), mesh(merge(onSegment(wire), segScrew(screwCut)), dark), mesh(segScrew(screwHead), nickel)));
  // felt pad the heads rest on, and the pull wires that vanish into the dark
  const pad = BARS.map((b) => { const q = new Vector3(...b.tan).cross(new Vector3(...b.dir)), s = q.y > 0 ? -1 : 1; return b.head.map((v, k) => v + s * q.getComponent(k) * 4.4 - b.dir[k] * 7); });
  basket.push(m.part('BarRest', { zh: '字桿托與拉線', tech: '掃掠', explode: [0, 14, 26] }, mesh(K.sweep(pad, { seg: n(90, 30), shape: () => K.superellipse(2.2, 3.4, 3, 12) }), felt),
    mesh(merge(BARS.map((b) => shade(K.sweep([b.pivot.map((v, k) => v + b.dir[k] * 7), [b.pivot[0] * 1.5, 48, b.pivot[2] + 26], [b.pivot[0] * 2.2, 34, b.pivot[2] + 30]], { r: 0.55, seg: 6, ring: 5 }), ([, y]) => 0.1 + 0.5 * smooth(40, 84, y)))), inner)));

  // ================================================================ 6. ribbon: drums, guide posts, vibrator
  const R = D.drum, [gx, gz] = D.post, slot = Math.atan2(-(gz + 1 - R.z), gx - R.x); // lathe angle from the drum to its guide post
  const drumWall = K.lathe([[R.r - 1.2, 0], [R.r + 1, 0], [R.r + 1, 1.4], [R.r, 2], [R.r, 3.4], [R.r - 0.6, 4], [R.r - 0.6, 4.6], [R.r, 5.2], [R.r, 7.4], [R.r - 0.6, 8], [R.r - 0.6, 8.6], [R.r, 9.2], [R.r, 10.8], [R.r - 0.5, 12.6], [R.r - 1.9, 13.8], [R.r - 3.4, 14], [R.r - 4, 13.2]], { seg: n(56, 20), arc: TAU - 0.5, start: slot + 0.25 });
  const petal = (a) => K.roundPoly([[7, -0.42], [15.4, -0.5], [15.4, 0.5], [7, 0.42]].map(([r, t]) => [r * Math.cos(a + t), r * Math.sin(a + t)]), 2.2, 4), lidPlate = xf(K.extrude(K.circlePts(R.r - 2.6, 48), 1.6, { bevel: 0.4, holes: range(5, (i) => petal(TAU * i / 5 + 0.3)) }), { r: [-90, 0, 0], p: [0, 12.6, 0] });
  const nut = K.lathe([[0, 13], [5, 13], [5, 14.6], [4, 15.6], [2.2, 15.8], [2, 18], [0, 18.4]], { seg: n(24, 10) }), pack = K.lathe([[17.4, 1], [17.4, 9.4], ...range(14, (i) => [17 - i * 0.7, 9.4 + (i % 2) * 0.25]), [6, 9.6]], { seg: n(40, 16) });
  const wheel = xf(K.extrude(K.circlePts(18, 40), 0.7, { holes: range(6, (i) => K.circlePts(3.6, 14, 11.4 * Math.cos(TAU * i / 6), 11.4 * Math.sin(TAU * i / 6))) }), { r: [-90, 0, 0], p: [0, 10.2, 0] });
  const lidPart = m.part('DrumLids', { zh: '色帶盒蓋', tech: '擠出：五個鏤空', explode: [0, 192, 30] }), walls = m.part('Drums', { zh: '色帶盒', tech: '車削，留一道出帶的縫', explode: [0, 150, 30] }), spools = m.part('Spools', { zh: '色帶盤', tech: '車削＋擠出', explode: [0, 170, 30] }), lids = [], reels = [];
  for (const s of [-1, 1]) {
    walls.add(at(mesh(s > 0 ? drumWall : xf(drumWall.clone(), { s: [-1, 1, 1] }), nickel), [s * R.x, R.y0, R.z]));
    const lid = at(group(mesh(lidPlate.clone(), nickel), mesh(nut.clone(), steel)), [s * R.x, R.y0, R.z]), reel = at(group(mesh(pack.clone(), rubber), mesh(wheel.clone(), steel)), [s * R.x, R.y0, R.z]); lidPart.add(lid); lids.push(lid); spools.add(reel); reels.push(reel);
  }
  // two-colour ribbon: black above, red below, standing on edge
  const y0 = 103.6, band = 11, strip = (a, b) => merge(...[[0, 0.5, '#8e2a24'], [0.5, 1, '#131214']].map(([lo, hi, c]) => K.tint(K.grid([lo, hi].map((h) => range(7, (i) => [lerp(a[0], b[0], i / 6), y0 + band * h, lerp(a[1], b[1], i / 6)]))), () => c))), zr = -66.9;
  const post = K.lathe([[0, 0], [4.2, 0], [4.2, 1], [2, 1.4], [2, 13], [3.6, 13.4], [3.6, 14.2], [0, 15]], { seg: n(16, 8) }), ribbon = m.part('Ribbon', { zh: '色帶', step: 'detail', tech: '雙色條帶，隨字樁抬起', explode: [0, 150, 0] }), runs = [];
  for (const s of [-1, 1]) {
    ribbon.add(mesh(strip([s * (R.x + Math.cos(slot) * (R.r - 4)), R.z - Math.sin(slot) * (R.r - 4)], [s * gx, gz - 2]), ribbonMat));
    const run = group(mesh(strip([0, 0], [-s * (gx - 9.5), zr - (gz - 2)]).translate(0, -(y0 + band / 2), 0), ribbonMat)); run.position.set(s * gx, y0 + band / 2, gz - 2); ribbon.add(run); runs.push([run, new Vector3(-s * (gx - 9.5), 0, zr - gz + 2)]);
  }
  m.part('GuidePosts', { zh: '色帶導柱', step: 'detail', tech: '車削＋陣列', explode: [0, 134, 10] }, K.instances(post, nickel, [-1, 1].map((s) => K.mat4({ p: [s * gx, 103.6, gz + 0.4] }))));
  const vibrator = m.part('Vibrator', { zh: '色帶升降架', step: 'detail', tech: '擠出', explode: [0, 104, -10] }, mesh(strip([-9.6, zr], [9.6, zr]), ribbonMat), mesh(xf(K.extrude(K.roundPoly([[-11.5, 97], [11.5, 97], [11.5, 115], [8.6, 115], [8.6, 101.4], [-8.6, 101.4], [-8.6, 115], [-11.5, 115]], [2, 2, 1.2, 1.2, 1.5, 1.5, 1.2, 1.2], 3), 0.9, { bevel: 0.25 }), { p: [0, 0, -65.4] }), nickel), mesh(xf(K.box(5, 26, 1.2), { p: [0, 85, -65.2] }), steel));
  m.part('TypeGuide', { zh: '字桿導槽', step: 'detail', tech: '擠出', explode: [0, 62, -14] }, mesh(xf(K.extrude(K.roundPoly([[-4, 88], [4, 88], [4, 104], [5.4, 107], [4.2, 115.6], [2.4, 115.6], [2.1, 108.4], [-2.1, 108.4], [-2.4, 115.6], [-4.2, 115.6], [-5.4, 107], [-4, 104]], [1, 1, 2, 2, 0.9, 0.9, 1.4, 1.4, 0.9, 0.9, 2, 2], 3), 1.3, { bevel: 0.35 }), { p: [0, 0, -61.2] }), nickel));

  // ================================================================ 7. carriage: everything here rides sideways together
  const riding = [], ride = (name, opts, ...o) => { const g = m.part(name, { ...opts, at: [C.x, 0, 0] }, ...o); riding.push(g); return g; }, turn = (g) => xf(g, { r: [0, 0, -90] }); // turn: lathe axis to +x
  const plateOutline = K.roundPoly([[-116, 92], [-68, 92], [-62.5, 108], [-66, 126], [-77, 139], [-90, 139.5], [-103, 128], [-116, 106]], [4, 5, 12, 14, 9, 9, 16, 12], 6), sideways = (o, d, x, opts) => xf(K.extrude(o, d, opts), { r: [0, -90, 0], p: [x, 0, 0] });
  const bedHoles = range(7, (i) => K.rrect(24, 20, 7, 4).map(([x, y]) => [x + (i - 3) * 33, y]));
  ride('CarriageFrame', { zh: '滑架骨架', tech: '擠出', explode: [0, 128, -96] }, mesh(K.boxUV(merge([-1, 1].map((s) => sideways(plateOutline, 5, s * C.plate, { bevel: 1.2, bevelSeg: 3 }))), 46), crinkle),
    mesh(merge(xf(K.extrude(K.rrect(248, 44, 3), 2.6, { bevel: 0.4, holes: bedHoles }), { r: [-90, 0, 0], p: [0, 95, -96] }), xf(K.box(248, 6, 4, 0.8), { p: [0, 95, -74] }), xf(K.box(248, 7, 5, 0.8), { p: [0, 95.5, -118] })), steel));
  // platen, ratchet and knobs turn together
  const kl = C.knob[1] - C.knob[0], knob = (() => { // fluted grip: 30 flutes that fade out towards the rounded ends
    const f = K.spline([[0.55, 0], [0.86, 0.03], [0.97, 0.09], [1, 0.18], [1, 0.8], [0.96, 0.92], [0.86, 0.98], [0.62, 1]]);
    return K.surface((u, v) => { const [r, y] = f(u), a = v * TAU, k = smooth(0.1, 0.24, y) * (1 - smooth(0.76, 0.92, y)), q = C.knobR * r * (1 - 0.045 * k * (0.5 + 0.5 * Math.cos(a * 30))); return [q * Math.cos(a), y * kl, -q * Math.sin(a)]; }, n(20, 10), n(180, 60), { closeV: true, flip: true });
  })(), knobCap = K.lathe([[C.knobR * 0.64, kl - 0.6], [9.2, kl + 0.6], [8.4, kl + 1.2], [7.6, kl + 0.9], [3.4, kl + 0.7], [3.2, kl + 1.8], [0, kl + 2]], { seg: n(32, 12) }), collar = K.lathe([[4, -9], [4, -2], [9, -1.6], [9.6, 0], [9, 1.4], [4, 1.4]], { seg: n(28, 12) });
  const ratchet = xf(K.extrude(range(72, (i) => { const a = TAU * i / 72, r = [13.6, 12.2, 11.8][i % 3]; return [r * Math.cos(a), r * Math.sin(a)]; }), 3.4, { bevel: 0.3, holes: [K.circlePts(4, 16)] }), { r: [0, 90, 0], p: [-133.5, 0, 0] });
  const platen = new Group(); platen.position.set(0, PL.y, PL.z); platen.add(mesh(turn(K.lathe([[0, -PL.half], [PL.r - 0.8, -PL.half], [PL.r, 0.8 - PL.half], [PL.r, PL.half - 0.8], [PL.r - 0.8, PL.half], [0, PL.half]], { seg: n(72, 24) })), rubber), mesh(merge(turn(xf(K.cyl(3.6, 276, { seg: 20 }), { p: [0, -138, 0] })), ratchet), steel));
  for (const s of [-1, 1]) platen.add(at(group(mesh(turn(knob.clone()), bakelite), mesh(merge(turn(knobCap.clone()), turn(collar.clone())), nickel)), [s * C.knob[0], 0, 0], [0, s > 0 ? 0 : 180, 0]));
  ride('Platen', { zh: '滾筒與旋鈕', tech: '車削＋放樣（旋鈕凹槽）', explode: [0, 176, -78] }, platen);
  // paper table: one curved sheet behind the platen, rounded at the upper corners
  const T = D.table, tl = T.lean * RAD, tablePath = K.spline([[-88, 99.4], [-95, 100.4], [-100.4, 104.6], [-105.6, 112], [-100.4 - 40 * Math.sin(tl), 104.6 + 40 * Math.cos(tl)], [-100.4 - 56 * Math.sin(tl), 104.6 + 56 * Math.cos(tl)], [-136.8, T.y - 1.4], [-140.3, T.y - 0.4]]);
  const tableAt = (u, v) => { const [z, y] = tablePath(v), k = clamp((v - 0.6) / 0.4), w = T.half - 16 * (1 - Math.sqrt(1 - k * k * 0.96)); return [(u * 2 - 1) * w, y, z]; }, tw = 2 * T.half;
  const border = (d, flip) => { const top = 0.9 - d * 0.004, q = [...range(20, (i) => [d / tw, lerp(0.42, top, i / 19)]), ...range(40, (i) => [lerp(d / tw, 1 - d / tw, (i + 1) / 41), top]), ...range(20, (i) => [1 - d / tw, lerp(top, 0.42, i / 19)])]; return q.map(([u, v]) => K.frameAt(tableAt, u, v, flip)); };
  const lineOn = (f, w, lift) => inlay(f.map((q) => q.p), f.map((q) => q.n), w, lift);
  ride('PaperTable', { zh: '靠紙板', step: 'form', tech: '帶厚度的曲面', explode: [0, 168, -190] }, mesh(K.boxUV(K.shell(tableAt, n(40, 14), n(40, 14), 1.5), 60), enamel));
  // the name again, large, on the back of the table
  const backName = maker(96).map((s) => lineOn(s.p.map(([x, y]) => K.frameAt(tableAt, 0.5 - x / tw, 0.56 + y / 64 * 0.56, true)), s.w, 1.75));
  ride('TableGilding', { zh: '靠紙板描金', step: 'detail', tech: '貼面條帶', explode: [0, 168, -190] }, mesh(merge(lineOn(border(5, false), 0.5, 0.14), lineOn(border(5, true), 0.5, 1.7), ...backName), leaf));
  // two wires stand up behind the table and touch the tail of the page
  const tail = paperPath(), crest = tail.at(D.paper.l)[1] - 5, behind = (y, gap) => { let q = D.paper.up + tail.W; while (q < D.paper.l && tail.at(q)[1] < y) q += 0.5; return tail.at(q)[0] - gap; }, sheetZ = (y) => -100.4 - (y - 104.6) * Math.tan(tl);
  ride('PaperArms', { zh: '紙托鋼線', step: 'detail', tech: '掃掠', explode: [0, 196, -210] }, mesh(merge([-1, 1].flatMap((s) => [K.sweep([[s * 84, 122, sheetZ(122) - 3], [s * 84, 140, sheetZ(140) - 3], [s * 84, 158, sheetZ(158) - 3.4], [s * 84, crest - 17, behind(crest - 17, 2)], [s * 83, crest - 6, behind(crest - 6, 1.4)], [s * 78, crest - 1, behind(crest - 1, 1.4)], [s * 66, crest, behind(crest, 1.4)]], { r: 1.1, seg: n(60, 20), ring: 8 }), xf(K.cyl(3.2, 2.2, { seg: 16, bevel: 0.5 }), { r: [-90 - T.lean + 66, 180, 0], p: [s * 84, 124, sheetZ(124) - 1.4] })])), nickel));

  // ---- paper: one path from the side view, printed on the outer face only. lay(up) moves the page along the path
  const A = D.paper, PP = paperPath(), rowsP = n(150, 60), across = n(24, 8);
  const pageRows = (up, d) => { const P = paperPath(up), q = (i) => A.l * clamp(i / (rowsP - 1)); return range(rowsP, (i) => { const [z, y] = P.at(q(i)), a = P.at(q(i - 1)), b = P.at(q(i + 1)), l = Math.hypot(b[0] - a[0], b[1] - a[1]), nz = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, k = smooth(80, 0, q(i)) * smooth(0, 60, up - q(i)), tip = 3.4 * smooth(26, 0, q(i)); return { nz, ny, p: range(across, (j) => { const u = j / (across - 1) - 0.5, w = k * (1.6 * Math.cos(u * 7) - tip * Math.abs(u * 2) ** 4); return [u * A.w, y - ny * d + w * 0.35, z - nz * d + w * 0.8]; }) }; }); };
  const faces = [[0, false], [0.18, true]].map(([d, back]) => { const g = K.grid(pageRows(A.up, d).map((r) => r.p), { flip: back, uv: (u, v) => [v, 1 - u] }); g.boundingSphere = new K.THREE.Sphere(new Vector3(0, 180, -110), 420); return { d, g, s: back ? -1 : 1 }; });
  let laid = A.up;
  function lay(up) { if (Math.abs(up - laid) < 1e-3) return; laid = up; for (const { d, g, s } of faces) { const p = g.attributes.position, nn = g.attributes.normal; let k = 0; for (const r of pageRows(up, d)) for (const v of r.p) { p.setXYZ(k, ...v); nn.setXYZ(k++, 0, r.ny * s, r.nz * s); } p.needsUpdate = nn.needsUpdate = true; } }
  const PW = 1180, PH = Math.round(PW * A.l / A.w), px = PW / A.w, typeface = '"Courier New", "Liberation Mono", Courier, monospace', rnd = K.rng(8);
  const blank = (g) => { const r = K.rng(5); g.fillStyle = '#f6f0df'; g.fillRect(0, 0, PW, PH); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '120,96,50' : '255,255,255'},${0.02 + r() * 0.05})`; g.fillRect(r() * PW, r() * PH, 2 + r() * 16, 1 + r() * 2); } };
  /** Prints a letter, x from the middle of the page and q from its top edge, in mm: a hair off line and never twice as black. */
  const ink = (g, ch, x, q) => { g.save(); g.font = `400 ${(4.2 * px).toFixed(1)}px ${typeface}`; g.textAlign = 'center'; g.fillStyle = `rgba(28,30,38,${0.74 + rnd() * 0.22})`; g.translate((x + A.w / 2 + (rnd() - 0.5) * 0.12) * px, (q + 1.4 + (rnd() - 0.5) * 0.24) * px); g.rotate((rnd() - 0.5) * 0.02); g.fillText(ch, 0, 0); g.strokeStyle = g.fillStyle; g.lineWidth = 0.17 * px; g.strokeText(ch, 0, 0); g.restore(); };
  const pageCanvas = K.canvas(PW, PH, (g) => { blank(g); TEXT.forEach((line, i) => [...line].forEach((ch, j) => { if (ch !== ' ') ink(g, ch, 26 - A.w / 2 + (j + 0.5) * CHAR, PP.print - (TEXT.length - i) * LINE); })); }), pageTexture = K.texture(pageCanvas, { color: true, wrap: false });
  const page = ride('Paper', { zh: '信紙', step: 'form', tech: '沿側視圖的路徑成面，字打在貼圖上', explode: [0, 236, -40], note: '一張 216 × 279 mm 的信紙：前頁 122 mm、繞過滾筒、尾端靠在靠紙板上。轉旋鈕時整張紙沿同一條路徑往上走' }, mesh(faces[0].g, mat.paint('#ffffff', { map: pageTexture, roughness: 0.86 })), mesh(faces[1].g, mat.paint('#f1ead8', { roughness: 0.88 })));
  // the letters the motion types: one small quad each, waiting inside the platen
  const inkAtlas = K.texture(K.canvas(1024, 96, (g, w, h) => { const k = w / (TYPED.length * CHAR); g.font = `400 ${(4.2 * k).toFixed(1)}px ${typeface}`; g.textAlign = 'center'; g.fillStyle = '#1c1e26'; g.strokeStyle = '#1c1e26'; g.lineWidth = 0.17 * k; [...TYPED].forEach((ch, i) => { g.fillText(ch, (i + 0.5) * CHAR * k, h * 0.68); g.strokeText(ch, (i + 0.5) * CHAR * k, h * 0.68); }); }), { color: true, wrap: false });
  const inkMat = mat.paint('#ffffff', { map: inkAtlas, transparent: true, roughness: 0.8, depthWrite: false }), glyphH = 96 / 1024 * TYPED.length * CHAR, face = PL.z + PL.r + 0.5, hidden = -2;
  const letters = [...TYPED].map((ch, i) => { if (ch === ' ') return null; const o = mesh(K.grid([1, 0].map((v) => [0, 1].map((u) => [(u - 0.5) * CHAR, (v - 0.5) * glyphH, 0])), { uv: (v, u) => [(i + u) / TYPED.length, 1 - v] }), inkMat, `Letter_${i}`); o.position.set(-C.x + i * CHAR, PL.y, face + hidden); page.add(o); return o; });

  // ---- paper bail with the line scale
  const scale = K.texture(K.canvas(2048, 64, (g, w, h) => { g.fillStyle = '#d8d9d5'; g.fillRect(0, 0, w, h); g.fillStyle = '#15171a'; g.font = `700 25px ${sans}`; g.textAlign = 'center'; for (let i = 0; i <= 90; i++) { const x = 40 + i * (w - 80) / 90; g.fillRect(x - 1, h - (i % 10 ? (i % 5 ? 14 : 21) : 27), i % 10 ? 2 : 3, 28); if (i % 10 === 0) g.fillText(String(i), x, 28); } }), { color: true, wrap: false });
  const bz = C.bail.z + 1.2, by = C.bail.y, scaleFace = K.grid([1, 0].map((v) => [0, 1].map((u) => [(u - 0.5) * 232, (v - 0.5) * 7.2, 0.72])), { uv: (v, u) => [u, 1 - v] }), roller = turn(K.lathe([[0, -7], [4.4, -7], [5.1, -6.2], [5.1, 6.2], [4.4, 7], [0, 7]], { seg: n(28, 12) }));
  const arm = (s) => K.sweep([[s * 121.6, by, bz - 1.5], [s * 122.2, by - 1, bz - 8], [s * 122.4, by - 6, bz - 18], [s * 122.4, by - 12, bz - 27]], { shape: () => K.superellipse(3.2, 1, 3, 12), seg: n(24, 10), up: [0, 1, 0] });
  ride('Bail', { zh: '壓紙桿與行尺', tech: '擠出＋掃掠', explode: [0, 196, 22] }, mesh(xf(scaleFace, { r: [-24, 0, 0], p: [0, by, bz] }), mat.metal('#ffffff', { map: scale, roughness: 0.36, metalness: 0.7 })), mesh(merge(xf(K.box(244, 8, 1.4, 0.5), { r: [-24, 0, 0], p: [0, by, bz] }), turn(xf(K.cyl(1.7, 246, { seg: 14 }), { p: [0, -123, 0] })).translate(0, by - 0.6, bz - 2.6), arm(1), arm(-1)), nickel), K.instances(roller, rubber, [-1, 1].map((s) => K.mat4({ p: [s * 58, by - 0.6, bz - 2.6] }))));

  // ---- return lever: pivots on a post at the left end
  const lv = D.lever, lever = new Group(); lever.position.set(...lv[0]); ride('ReturnLever', { zh: '回車桿', tech: '掃掠：截面由圓變扁', explode: [-46, 178, -40] }, lever);
  lever.add(mesh(merge(K.sweep(lv.map((p) => p.map((v, k) => v - lv[0][k])), { seg: n(60, 20), up: [0, 1, 0], shape: (t) => K.superellipse(lerp(2.1, 1.3, smooth(0, 0.7, t)) * (1 - 0.6 * smooth(0.985, 1, t)), lerp(3.2, 7.2, smooth(0.45, 0.95, t)) * Math.sqrt(1 - smooth(0.9, 1.02, t) ** 2 * 0.8), 2.4, n(18, 10)) }), K.lathe([[0, -6], [5.4, -6], [5.8, -5.4], [5.8, 2.6], [5, 3.4], [3, 3.8], [2.8, 5], [0, 5.2]], { seg: n(28, 12) })), nickel));
  // margin rail with its stops, and the rack along the back
  const railY = 106, railZ = -124, stop = merge(K.box(9, 11, 8, 1.4), xf(K.extrude(K.roundPoly([[-5, 4], [5, 4], [6, 14], [-6, 14]], 2.5, 4), 1.6, { bevel: 0.5 }), { r: [-14, 0, 0], p: [0, 0, -3] }));
  const rackLine = [[-122, 4], ...range(97, (i) => { const x = -121 + i * 2.52; return [[x, 0], [x + 1.4, 0], [x + 1.7, 2.2], [x + 2.4, 2.2]]; }).flat(), [122, 4]];
  ride('MarginRail', { zh: '邊界尺與齒條', step: 'detail', tech: '擠出：97 齒', explode: [0, 118, -176] }, mesh(merge(turn(xf(K.cyl(2.2, 244, { seg: 14 }), { p: [0, -122, 0] })).translate(0, railY, railZ), ...[-1, 1].map((s) => xf(K.box(4, 14, 7, 1), { p: [s * 121, 101, -122.4] })), xf(K.extrude(rackLine, 3), { p: [0, 87.8, -121.4] })), steel), K.instances(stop, nickel, [-74, 86].map((x) => K.mat4({ p: [x, railY, railZ] }))));
  const hub = turn(K.lathe([[0, 0], [7.4, 0], [7.4, 1.4], [6, 2.4], [5, 2.6], [0, 2.6]], { seg: n(28, 12) })), latch = sideways(K.roundPoly([[-101, 124], [-96, 122], [-88, 143], [-84, 148], [-89, 150], [-94, 145]], [2, 2, 5, 2.4, 2.4, 5], 4), 2, 0, { bevel: 0.5 });
  ride('Latches', { zh: '滑架釋放鈕', step: 'detail', tech: '擠出', explode: [0, 150, -110] }, mesh(merge(hub.clone().translate(129.4, PL.y, PL.z), xf(hub.clone(), { r: [0, 180, 0], p: [-129.4, PL.y, PL.z] }), latch.clone().translate(131, 0, 0), latch.clone().translate(-122, 0, -2)), nickel));

  // ================================================================ 8. fixed parts at the back: rails, spring drum, bell
  const railRods = merge(C.railZ.map((z) => turn(xf(K.cyl(2.8, 268, { seg: 16 }), { p: [0, -134, 0] })).translate(0, C.rail, z))), blocks = C.railZ.flatMap((z) => [-126, 0, 126].map((x) => xf(K.box(9, 9, 9, 1.4), { p: [x, 82, z] })));
  const pinion = xf(K.extrude(range(64, (i) => { const a = TAU * i / 64, r = i % 4 < 2 ? 9.6 : 7.6; return [r * Math.cos(a), r * Math.sin(a)]; }), 3, { holes: [K.circlePts(2, 12)] }), { p: [0, 79.6, -121.4] }), springDrum = xf(K.lathe([[0, 0], [17, 0], [17, 2], [15.6, 2.6], [15.6, 6], [17, 6.6], [17, 8.2], [0, 8.2]], { seg: n(36, 14) }), { p: [-92, 77.6, -98] });
  m.part('Rails', { zh: '滑軌與捲簧', tech: '車削＋擠出', explode: [0, 72, -76] }, mesh(railRods, nickel), mesh(merge(...blocks, springDrum, pinion), steel));
  const rear = S.back - 0.2, gong = xf(K.lathe([[17.5, 0], [19, 0.4], [19.2, 1.2], [18, 4], [14.5, 6.8], [9, 8.6], [4.4, 9.2], [4.2, 9.8], [0, 9.8]], { seg: n(48, 18) }), { r: [-90, 0, 0], p: [0, 46, rear - 1.6] }), hammer = m.part('BellHammer', { zh: '鈴槌', step: 'detail', tech: '掃掠', at: [27, 25, rear - 4], explode: [0, 0, -96] });
  hammer.add(mesh(merge(K.sweep([[0, 0, 0], [1, 12, -1.5], [-1, 26, -2], [-3.4, 32, -2]], { r: 1.1, seg: n(20, 8), ring: 8 }), xf(K.ball(3, 16), { p: [-3.6, 32.6, -2] }), xf(K.cyl(3.4, 4, { seg: 16, bevel: 0.6 }), { r: [90, 0, 0] })), nickel));
  m.part('Bell', { zh: '鈴', tech: '車削', explode: [0, 0, -80] }, mesh(gong, mat.brass({ roughness: 0.2 })), mesh(xf(K.cyl(4, 2, { seg: 18, bevel: 0.6 }), { r: [-90, 0, 0], p: [0, 46, rear - 11] }), steel));

  // ================================================================ 9. trim: louvres, pinstripes, name, screws
  // louvre: the metal is pressed out over a dark slot
  const hood = K.surface((u, v) => { const t = u * 2 - 1, w = Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 5)); return [lerp(-2.6, 2.4, v) * lerp(0.4, 1, w), 2.4 * w * Math.sin(v * Math.PI * 0.62), t * 16]; }, n(20, 8), n(8, 4)), cut = xf(K.extrude(K.rrect(4.2, 30, 2, 4), 0.5), { r: [90, 0, 0], p: [2.6, 0.12, 0] }), one = new Vector3(1, 1, 1);
  const slots = [...[-1, 1].flatMap((s) => range(7, (i) => { const w = onWall(sidePt(s, -116 + i * 9.5), 45); return new Matrix4().compose(new Vector3(...w.p), K.aim(w.n, [0, -s * Math.cos(14 * RAD), s * Math.sin(14 * RAD)]), one); })), ...[-1, 1].flatMap((s) => range(4, (i) => { const w = onWall({ x: s * 80, z: S.back, nx: 0, nz: -1 }, 31 + i * 9.5); return new Matrix4().compose(new Vector3(...w.p), K.aim(w.n, [1, 0, 0]), new Vector3(1, 1, 1.7)); }))];
  m.part('Louvres', { zh: '散熱百葉', step: 'detail', tech: '壓出的葉片＋陣列', explode: [0, 0, 0] }, K.instances(hood, enamel, slots), K.instances(cut, dark, slots));
  const along = (q, w) => inlay(q.map((e) => e.p), q.map((e) => e.n), w), apron = (x, y) => onWall({ x, z: S.front, nx: 0, nz: 1 }, y);
  const pin = [-1, 1].flatMap((s) => [[13.4, 0.62], [16.4, 0.3]].map(([d, w]) => along(range(110, (i) => { const z = lerp(-114, 119, i / 109); return onWall(sidePt(s, z), edge(z) - d * lerp(1, 0.62, smooth(56, 119, z))); }), w)));
  const flourish = [-1, 1].map((s) => along(range(14, (i) => apron(s * lerp(48, 104, i / 13), 20)), range(14, (i) => lerp(0.75, 0.16, i / 13))));
  m.part('Gilding', { zh: '描金字與飾線', step: 'detail', tech: '貼面條帶：筆畫沿曲面取點', explode: [0, 0, 0], note: '字是自己寫的筆畫，不靠字型檔；往下的筆畫粗、往上的細' }, mesh(merge(...pin, ...flourish, ...maker(D.name.width).map((s) => along(s.p.map(([x, y]) => apron(x, D.name.y + y * 0.82)), s.w))), leaf));
  const sideScrews = [-1, 1].flatMap((s) => [[-112, 22, 20], [-34, 22, 70], [56, 22, 130], [112, 20, 40]].map(([z, y, r]) => { const w = onWall(sidePt(s, z), y); return new Matrix4().compose(new Vector3(...w.p), K.aim(w.n, [0, Math.cos(r * RAD), Math.sin(r * RAD)]), one); }));
  const coverScrews = [[-126, 14, 30], [126, 14, 100], [-122, -45, 60], [122, -45, 10]].map(([x, z, r]) => K.mat4({ p: [x, coverTop(x, z) - 0.2, z], r: [0, r, 0] }));
  m.part('Screws', { zh: '一字螺絲', step: 'detail', tech: '車削＋陣列', explode: [0, 0, 0] }, K.instances(screwHead, nickel, sideScrews), K.instances(screwCut, dark, sideScrews));
  m.part('CoverScrews', { zh: '蓋板螺絲', step: 'detail', tech: '車削＋陣列', explode: [0, 118, 30] }, K.instances(screwHead, nickel, coverScrews), K.instances(screwCut, dark, coverScrews));

  // rough masses for the 粗形 step
  m.block(xf(K.box(300, 24, 298), { p: [0, 21, 7] }), xf(K.box(292, 60, 190), { p: [0, 62, -47] }), xf(K.box(268, 22, 96), { p: [0, 92, -8] }), turn(xf(K.cyl(PL.r, 330), { p: [0, -165, 0] })).translate(C.x, PL.y, PL.z), xf(K.box(216, 124, 2), { r: [-14, 0, 0], p: [C.x, 166, -92] }), xf(K.box(250, 40, 46), { p: [C.x, 112, -92] }), ...KD.rows.map((r) => xf(K.box(212, 6, 15), { p: [2, r.y - 3, r.z] })));

  // ================================================================ 10. mechanism
  // A state: down = Map(key index or 'space' -> 0..1), x = carriage travel in mm, up = paper above the platen, lever, shift, reel, hammer, out = sheet pulled out.
  const rest = () => ({ down: new Map(), x: 0, up: A.up, lever: 0, shift: 0, reel: 0, hammer: 0, out: 0, letters: 0 }), v = new Vector3(), throwOf = (d) => d ** 1.8; // the bar gathers speed as the key goes down
  // a drum lid is lifted off and laid on the table beside the machine; the path keeps in front of the return lever
  const lidPath = K.spline([[R.x, R.y0, R.z], [R.x, R.y0 + 24, R.z + 12], [R.x + 40, R.y0 + 22, R.z + 58], [R.x + 84, 44, R.z + 72], [R.x + 86, -12.5, R.z + 72]]);
  const hand = { Knob: 0, Return: 0, Lids: 0, NewSheet: 0 }; // what the controls say
  const paperUp = (up) => clamp(up + hand.Knob * LINE / 2, -60, A.l - 12); // the knob can always turn; the page stops at its end
  function apply(s) {
    let lift = 0; const barUp = new Map();
    for (const [i, d] of s.down) if (i !== 'space' && KEYS[i].bar !== null) { barUp.set(KEYS[i].bar, throwOf(d)); lift = Math.max(lift, smooth(0.25, 0.95, d)); }
    keys.forEach((o, i) => { o.rotation.x = KD.travel / (KEYS[i].z - pz) * (s.down.get(i) ?? 0); }); space.rotation.x = KD.travel * 0.7 / sz * (s.down.get('space') ?? 0);
    typeBars.forEach((o, i) => { o.quaternion.setFromAxisAngle(o.swing.axis, o.swing.angle * (barUp.get(i) ?? 0)); }); for (const g of basket) g.position.y = -SHIFT * s.shift;
    vibrator.position.y = 9 * lift; for (const [run, d] of runs) run.quaternion.setFromAxisAngle(v.set(d.z, 0, -d.x).normalize(), -Math.asin(9 * lift / d.length()));
    for (const g of riding) g.position.x = C.x + s.x; page.position.y = 260 * s.out ** 2; page.position.z = -90 * s.out ** 2; letters.forEach((o, i) => { if (o) o.position.z = face + (i < s.letters ? 0 : hidden); });
    lay(paperUp(s.up)); platen.rotation.x = -(s.up + hand.Knob * LINE / 2 - A.up) / PL.r; lever.rotation.y = -0.62 * Math.max(s.lever, hand.Return); reels.forEach((o) => { o.rotation.y = s.reel; }); hammer.rotation.z = s.hammer;
    lids.forEach((o, i) => { const k = i ? 1 : -1, [x, y, z] = lidPath(hand.Lids), tip = Math.sin(Math.PI * hand.Lids) ** 2; o.position.set(k * x, y, z); o.rotation.set(0.5 * tip, 0, -k * 0.7 * tip); });
  }
  // the sentence that is typed in the loop
  const BEAT = 0.3, LEAD = 0.3, back0 = LEAD + TYPED.length * BEAT + 0.25, PERIOD = back0 + 1.4, keyOf = new Map(KEYS.map((k, i) => [k.s, i]));
  const strokes = [...TYPED].map((ch, i) => ({ t: LEAD + i * BEAT, key: ch === ' ' ? 'space' : keyOf.get(ch.toUpperCase()) })), pulse = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
  let shown = null, lastT = 0, carry = 0; // shown: state set by the motion since the last frame; carry: where the visitor left the carriage
  const typing = typist({ rest, KEYS, keyOf, upMax: A.l - PP.W - 14, page: { knob: () => hand.Knob * LINE / 2, clear: () => { blank(pageCanvas.getContext('2d')); pageTexture.needsUpdate = true; }, print: (ch, col, up) => { ink(pageCanvas.getContext('2d'), ch, col * CHAR - C.x, paperUp(up) + PP.print - A.up); pageTexture.needsUpdate = true; } } });
  m.motion('Type', { zh: '自動打一行', period: PERIOD, loop: true, hint: '字桿一支接一支甩上去，滑架一格一格往左走', sounds: [...strokes.flatMap((s) => [{ t: s.t + 0.1, kind: s.key === 'space' ? 'clack' : 'snap', gain: 0.8 }, { t: s.t + 0.2, kind: 'click', gain: 0.35 }]), { t: back0 - 0.02, kind: 'ratchet', gain: 0.7 }, { t: back0 + 0.2, kind: 'slide' }, { t: back0 + 0.92, kind: 'thud', gain: 0.7 }] }, (t) => {
    const s = rest(), r = t - back0; let steps = 0;
    for (const k of strokes) { const q = t - k.t; if (q > 0 && q < 0.28) s.down.set(k.key, q < 0.1 ? q / 0.1 : 1 - smooth(0.12, 0.27, q)); steps += smooth(0.17, 0.25, q); if (q >= 0.1 - 1e-6 && r < 0.55) s.letters++; }
    s.x = -CHAR * steps * (1 - smooth(0.18, 0.95, r)); s.lever = pulse(r, 0, 0.2, 0.9, 1.2); s.reel = TAU * steps / TYPED.length;
    const dt = Math.abs(t - lastT); lastT = t; if (dt > 1e-9 && typing.release(t)) carry = typing.state.x;
    if (typing.live) { shown = null; return; } carry *= Math.exp(-dt * 9); s.x += carry; s.up = typing.state.up; shown = s; apply(s);
  });
  // ---- by hand. The page calls these; typing.js keeps the state of the line, the page and the carriage
  const idle = () => ({ ...rest(), up: typing.state.up });
  const pose = () => apply(typing.live ? typing.state : shown ?? idle()), knobs = (name, o) => m.control(name, o, (x) => { hand[name] = x; pose(); });
  knobs('Return', { zh: '回車', part: 'ReturnLever', kind: 'press', hint: '回車並往上捲一行' }); onPress('Return', 'ratchet', () => typing.return());
  knobs('Knob', { zh: '滾筒旋鈕', part: ['Platen', 'Latches'], kind: 'step', time: 0.16, sound: 'click', hint: '半行一格，在旋鈕上滾動滑鼠滾輪也可以' });
  knobs('NewSheet', { zh: '換一張白紙', part: 'PaperArms', kind: 'press' }); onPress('NewSheet', 'slide', () => typing.newSheet());
  knobs('Lids', { zh: '色帶盒蓋', part: ['DrumLids', 'Drums'], kind: 'toggle', time: 0.8, names: ['掀開', '蓋上'], sound: 'click', sound2: 'clack' });
  // one control for the whole keyboard: `includes` is how the page asks which part is under the pointer, and `when` is called once per press
  const E = keyOf.get('E'); m.control('Keys', { zh: '', part: ['KeyRow1', 'KeyRow2', 'KeyRow3', 'KeyRow4', 'SpaceBar'], kind: 'press', when: () => { typing.press(pointed); return true; } }, (x) => { if (typing.live) { apply(typing.state); return; } const s = shown ?? idle(); shown = null; if (x > 0) s.down.set(E, x); apply(s); });
  let pointed = null; const board = m.controls[m.controls.length - 1]; board.used = true; board.part.includes = (name) => { pointed = name === 'SpaceBar' ? 'space' : /^Key_\d+$/.test(name) ? Number(name.slice(4)) : null; return pointed !== null; };
  // a quick click can fall between two frames; reading `sound` is the one thing the page does exactly when a press begins
  function onPress(name, sound, fn) { Object.defineProperty(m.controls.find((c) => c.name === name), 'sound', { get() { fn(); return sound; } }); }
  m.play({ zh: '直接用鍵盤打字：字母、數字、標點、空白鍵、Shift、Enter 回車、Backspace 退格', keys: typing.codes }, (dt, input) => typing.tick(dt, input, pointed));
  return m;
}

