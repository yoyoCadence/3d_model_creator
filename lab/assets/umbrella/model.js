// 自動傘. Sizes: size.js. Frame and spring: frame.js. Cloth: cloth.js. Shapes: parts.js. Surfaces: look.js.
// Every moving thing is placed by apply(state); motions, controls and rain only fill in the state.
import * as K from '../../kit/index.js';
import sheet from './sheet.js';
import { D, HALF, PI, RAD, TAU } from './size.js';
import * as F from './frame.js';
import * as C from './cloth.js';
import * as P from './parts.js';
import { makeLook } from './look.js';
const { THREE, Model, mesh, group, lerp, clamp, smooth, range } = K, { sin, cos, max, min, floor, abs, hypot, atan2 } = Math;
const Y = D.stand.y, NONE = 1e-4, J = C.K + 1, JOINT = D.joint / D.rib;

export async function build({ detail = 1 } = {}) {
  const m = new Model(sheet, { detail }), L = makeLook(), ST = D.stand;
  /** A part in the frame of the umbrella (crown at 0). */
  const part = (name, o, ...a) => m.part(name, { ...o, at: [0, Y, 0] }, ...a), ribs = range(D.ribs, (i) => -(i * 2 - 1) * HALF), gores = range(D.ribs, (i) => -i * 2 * HALF);   // turn about y
  // ---------------------------------------------------------------- block
  { const q = F.curve(F.TABLE.at(-1).c), dome = K.lathe(q.filter((_, i) => i % 4 === 0).map(([r, y]) => [r, y]).reverse(), { seg: 8, start: HALF }); m.block(dome.translate(0, Y, 0), K.cyl(7, 660).translate(0, Y - 655, 0), K.cyl(8, 62, { r2: 4 }).translate(0, Y, 0), K.cyl(148, 16), K.cyl(12, 80).translate(0, Y - 730, 0), K.xf(K.torus(34, 12, { arc: PI }), { r: [180, 0, 0], p: [34, Y - 732, 0] })); }

  // ---------------------------------------------------------------- stand
  const st = P.stand(); m.part('Base', { zh: '鋪石底座', step: 'form', tech: '車削、貼圖', explode: [0, -60, 0], note: '傘自己站不住，底座是為了展示加的' }, mesh(st.base, L.stand), mesh(st.stone, L.stone), mesh(st.ring, L.brass)); m.part('Post', { zh: '支架與夾環', step: 'part', tech: '車削、方盒', explode: [0, -30, -110] }, mesh(st.post, L.post), mesh(st.arm, L.post));

  // ---------------------------------------------------------------- shaft and handle
  part('Shaft', { zh: '傘軸', step: 'form', tech: '車削', explode: [0, 0, 0], whole: true, note: '直徑 14 公釐的鋼管' }, mesh(P.shaft(), L.shaft)); const cr = P.crown(); part('Crown', { zh: '傘頭', step: 'part', tech: '擠出、車削', explode: [0, 40, 0], note: '有八個槽，每支傘骨的頭穿在槽裡' }, mesh(cr.hub, L.nylon)); part('Ferrule', { zh: '傘頂蓋與傘尖', step: 'part', tech: '車削', explode: [0, 430, 0] }, mesh(cr.cap, L.nylon), mesh(cr.ferrule, L.tip));
  part('Crook', { zh: '木彎把', step: 'form', tech: '掃掠', explode: [0, -60, 0], whole: true }, mesh(P.crook(), L.wood), mesh(P.cuff(), L.brass));
  const cb = P.collar(-1), cf = P.collar(1); part('CollarBack', { zh: '手把上段（後半）', step: 'part', tech: '旋轉體', explode: [0, 0, -60] }, mesh(cb.skin, L.black), mesh(cb.cut, L.cut)); const cover = part('CollarFront', { zh: '手把上段（前半）', step: 'part', tech: '旋轉體', explode: [0, 0, 80], note: '拿下來可以看到勾住滑套的扣鉤' }, mesh(cf.skin, L.black), mesh(cf.cut, L.cut));
  const bu = P.button(), button = m.part('Button', { zh: '按鈕與扣鉤', step: 'part', tech: '擠出、車削', explode: [70, 0, 0], whole: true, at: [P.BUTTON.x, Y + P.BUTTON.y, 0], note: '按下面，上面的鉤子就退出滑套的窗' }, mesh(bu.lever, L.wire), mesh(bu.cap, L.button)); part('ButtonPin', { zh: '按鈕的軸', step: 'detail', tech: '車削', explode: [45, 0, 0], whole: true }, K.at(mesh(bu.pivot, L.wire), [P.BUTTON.x, P.BUTTON.y, 0]));

  // ---------------------------------------------------------------- runners and spring
  const upper = part('UpperRunner', { zh: '上滑套', step: 'part', tech: '擠出、車削', explode: [0, -40, 0], note: '八支撐骨從這裡往外推' }, mesh(P.upper(), L.nylon)), lo = P.lower(), lower = part('LowerRunner', { zh: '下滑套', step: 'part', tech: '擠出、車削', explode: [0, -170, 0], note: '收傘時長管插進手把，被扣鉤勾住' }, mesh(lo.body, L.nylon), mesh(lo.grip, L.black));
  const skinned = (g, M, bones, name) => { const s = new THREE.SkinnedMesh(g, M); s.name = name; s.frustumCulled = false; void bones; return s; }, bone = (n, p = [0, 0, 0]) => { const b = new THREE.Bone(); b.name = n; b.position.set(...p); return b; };
  const coilG = P.coil(30), cBones = [bone('Coil0'), bone('Coil1')], coilM = skinned(coilG, L.spring, cBones, 'Coil'), coilP = part('Spring', { zh: '開傘彈簧', step: 'part', tech: '螺旋、骨架蒙皮', explode: [0, 0, 0], whole: true, note: '收傘時拉長到 53 公分，按下按鈕就把滑套往上拉' }, coilM, ...cBones); coilP.updateMatrixWorld(true); coilM.bind(new THREE.Skeleton(cBones));
  const pawl = part('Pawl', { zh: '傘軸上的擋片', step: 'detail', tech: '擠出', explode: [30, 0, 0], whole: true, note: '撐開後彈出來托住上滑套；收傘先按它' }, mesh(P.pawl(), L.wire)); pawl.position.set(D.shaft.r - 1.2, Y + P.PAWL.y, 0); pawl.rotation.y = 0;

  // ---------------------------------------------------------------- eight times: rib, stretcher, brace, clip, tip
  const ribG = P.rib(detail), stG = P.link(D.stretcher, D.wire.stretcher), brG = P.link(D.brace.len, D.wire.brace), clG = P.clip(), tipG = P.tip(), wheelOf = (name, o, make) => { const g = part(name, o), list = ribs.map((a, i) => { const h = K.at(group(), [0, 0, 0], [0, a / RAD, 0]), q = make(i); h.add(...[q].flat()); g.add(h); return q; }); return list; };
  const ribB = []; { const g = part('Ribs', { zh: '傘骨', step: 'form', tech: '骨架蒙皮', explode: [0, 110, 0], whole: true, note: '玻璃纖維，撐開時被傘布拉彎，收起來又變直' }); ribs.forEach((a, i) => { const h = K.at(group(), [0, 0, 0], [0, a / RAD, 0]), b = range(P.RB, (k) => bone(`Rib${i}_${k}`, [0, -k / (P.RB - 1) * D.rib, 0])), s = skinned(ribG, L.glass, b, `Rib${i}`); h.add(s, ...b); g.add(h); g.updateMatrixWorld(true); s.bind(new THREE.Skeleton(b)); ribB.push(b); }); }
  const stretch = wheelOf('Stretchers', { zh: '撐骨', step: 'part', tech: '車削、陣列', explode: [0, -40, 0], whole: true, note: '上滑套往上推，它就把傘骨往外頂' }, () => mesh(stG, L.wire)), brace = wheelOf('Braces', { zh: '副撐骨', step: 'part', tech: '車削、陣列', explode: [0, -140, 0], whole: true, note: '把下滑套和撐骨連成三角形，風大時比較不會塌' }, () => mesh(brG, L.wire)), clips = wheelOf('Clips', { zh: '骨節', step: 'detail', tech: '車削、陣列', explode: [0, 110, 0], whole: true }, () => mesh(clG, L.wire)), tips = wheelOf('Tips', { zh: '傘珠', step: 'detail', tech: '車削、陣列', explode: [0, 110, 0], whole: true, note: '傘布縫在這八顆珠子上' }, () => mesh(tipG, L.tip));

  // ---------------------------------------------------------------- cloth: eight gores on their joints; the outside and the inside share them
  const go = P.gore(detail), nets = []; { const g = part('Canopy', { zh: '傘布', step: 'form', tech: '骨架蒙皮', explode: [0, 260, 0], note: '外面深綠，裡面是夏天的天空' }); gores.forEach((a, i) => { const h = K.at(group(), [0, 0, 0], [0, a / RAD, 0]), b = go.flat.map((p, k) => bone(`G${i}_${k}`, p)), gi = go.g.clone(), uv = gi.attributes.uv, ps = gi.attributes.position, nm = gi.attributes.normal, ix = gi.index; for (let k = 0; k < ps.count; k++) { ps.setZ(k, -0.35 * go.rim[k]); nm.setZ(k, -1); } for (let k = 0; k < ix.count; k += 3) { const x = ix.getX(k + 1); ix.setX(k + 1, ix.getX(k + 2)); ix.setX(k + 2, x); } go.sky.forEach(([s, t], k) => uv.setXY(k, 0.5 + 0.495 * s * cos(-a + t), 0.5 + 0.495 * s * sin(-a + t))); if (i === 0) go.g.setIndex([...go.g.index.array, ...go.lip]); const so = skinned(go.g, L.outer, b, `Outside${i}`), si = skinned(gi, L.inner, b, `Inside${i}`); si.userData.shadow = false; h.add(so, si, ...b); g.add(h); g.updateMatrixWorld(true); const sk = new THREE.Skeleton(b); so.bind(sk); si.bind(sk); nets.push(b); }); }
  const sG = P.strap(), sB = range(P.SB, (k) => bone(`Strap${k}`, [k / (P.SB - 1) * P.STRAP.len, 0, 0])), sM = skinned(sG, L.strap, sB, 'StrapBand'), snap = range(2, () => mesh(K.xf(K.lathe([[0, 0], [3.4, 0], [3.4, 0.5], [2.4, 1.2], [0, 1.3]], { seg: 20 }), { r: [90, 0, 0] }), L.brass)); { const g = part('Strap', { zh: '束帶與扣子', step: 'detail', tech: '骨架蒙皮', explode: [0, 275, 0] }, sM, ...sB); g.updateMatrixWorld(true); sM.bind(new THREE.Skeleton(sB)); g.add(snap[0]); snap[1].visible = false; }

  // ---------------------------------------------------------------- rain
  const rnd = K.rng(5), N = 90, dG = P.drop(), rain = range(N, () => { const r = 640 * Math.sqrt(rnd()), a = rnd() * TAU; return { g: K.at(mesh(dG, L.rain), [0, Y, 0], [0, 0, 0], NONE), x: r * cos(a), z: r * sin(a), r, p: rnd(), v: rnd.range(0.9, 1.15), s: rnd.range(0.7, 1.15) }; }), drips = range(D.ribs * 2, (i) => ({ g: K.at(mesh(dG, L.rain), [0, Y, 0], [0, 0, 0], NONE), i: i % D.ribs, p: frac(i * 0.381) })); m.part('Rain', { zh: '雨滴', step: 'detail', tech: '車削', explode: [0, 0, 0], whole: true }, rain.map((q) => q.g), drips.map((q) => q.g));

  // ================================================================ one state, one function
  // u: upper runner below the crown · blow: 0 … 1 inside out · wrap: folds rolled up · tie: strap round it · press: button · cut: handle open · rain · clock · shake
  const rest = () => ({ u: F.OPEN, blow: 0, wrap: 0, tie: 0, press: 0, cut: 0, rain: 0, clock: 0, pawl: 0 });
  let Q = rest(), G = rest(); const wipe = m.reset.bind(m); m.reset = () => { Q = rest(); G = rest(); wipe(); };
  const M4 = new THREE.Matrix4(), vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3(), quat = new THREE.Quaternion(); const straps = new Map();
  function apply(s) {
    const f = F.at(s.u), c = s.blow > 0 ? F.blown(s.blow) : f.c, q = F.curve(c), n = P.RB - 1; upper.position.y = Y - s.u; lower.position.y = Y - s.u - f.gap; cBones[0].position.y = -s.u + D.runner.up + 0.75; cBones[1].position.y = -12.8;
    pawl.rotation.z = -(s.pawl ? 0 : 0) + 0.24 * max(s.pawl, s.u > F.OPEN + 0.4 && s.u < F.OPEN + 34 ? 1 : 0); button.rotation.z = -P.PRESS * s.press; cover.position.z = 62 * smooth(0, 1, s.cut); cover.position.x = -34 * smooth(0.3, 1, s.cut);
    // ribs: joints on the bent line; half size along the rib makes the skin follow the curve instead of cutting or bulging
    range(P.RB, (k) => { const t = k / n, p = F.along(q, t), a = F.lean(c, t); for (const b of ribB) { b[k].position.set(p[0], p[1], 0); b[k].rotation.set(0, 0, a); b[k].scale.set(1, 0.5, 1); } });
    const A = F.along(q, JOINT), aA = F.lean(c, JOINT), end = q.at(-1), aE = F.lean(c, 1), ru = D.ru, dx = A[0] - ru, dy = A[1] + s.u, sa = -atan2(dx, dy), k = D.brace.at / D.stretcher, B = [ru + dx * k, -s.u + dy * k], low = -s.u - f.gap, ba = -atan2(B[0] - ru, B[1] - low);
    for (let i = 0; i < D.ribs; i++) { stretch[i].position.set(ru, -s.u, D.beside); stretch[i].rotation.z = sa; brace[i].position.set(ru, low, 0); brace[i].rotation.z = ba; clips[i].position.set(A[0], A[1], 0); clips[i].rotation.z = aA; tips[i].position.set(end[0], end[1], 0); tips[i].rotation.z = aE; }
    { const net = C.net(c, s.wrap); let j = 0; for (const row of net) for (const side of row) for (const o of side) { quat.setFromRotationMatrix(M4.makeBasis(vx.set(...o.x), vy.set(...o.y), vz.set(...o.z))); for (const b of nets) { b[j].position.set(...o.p); b[j].quaternion.copy(quat); b[j].scale.set(0.5, 0.5, 1); } j++; } }
    strapAt(s, c); rainAt(s, q);
  }
  /** The strap is sewn to the middle of one gore: it lies on the cloth while that is spread, hangs down once it folds, and goes round when it is tied. */
  function strapAt(s, c) {
    const S0 = P.STRAP.s, l = P.STRAP.len, hang = max(smooth(113, 240, s.u), s.wrap > 0 ? 1 : 0), g = s.wrap > 0 ? (1 - s.tie) * PI / 2 : hang * PI / 2, n = P.SB - 1, END = 0.965, key = `${s.u.toFixed(4)} ${s.blow.toFixed(5)} ${s.wrap.toFixed(5)} ${s.tie.toFixed(5)}`, kept = straps.get(key), pts = kept?.[0] ?? [], outs = kept?.[1] ?? [];
    if (!kept) { if (straps.size > 7) straps.delete(straps.keys().next().value); straps.set(key, [pts, outs]); }
    for (let i = 0; i <= n && !kept; i++) {
      const x = i / n * l, along = x * cos(g), down = S0 + x * sin(g) / D.rib, free = max(0, down - END) * D.rib;
      if (s.wrap > 0) { const [r, y, a0] = C.fold(c, s.wrap, min(END, down)), a = a0 + along / (r + 1.1), w = r + 1.1 + 0.9 * along / 60; pts.push([w * cos(a), y - free, w * sin(a)]); outs.push([cos(a), 0, sin(a)]); }
      else { const [p, up] = C.surf(c, min(END, down), along); pts.push(p.map((v, j) => v + up[j] * (1.5 + 1.8 * smooth(0.8, 0.9, down) + 1.5 * sin(2 * g) ** 2) - (j === 1 ? free : 0))); outs.push(up); }
    }
    for (let i = 0; i <= n; i++) { const p = pts[i], a = pts[max(0, i - 1)], b = pts[min(n, i + 1)]; vx.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); vz.set(...outs[i]); vy.crossVectors(vz, vx).normalize(); vz.crossVectors(vx, vy); quat.setFromRotationMatrix(M4.makeBasis(vx, vy, vz)); sB[i].position.set(...p); sB[i].quaternion.copy(quat); sB[i].scale.set(0.5, 1, 1); if (i === n - 1) { snap[0].position.set(...p).addScaledVector(vz, 0.75); snap[0].quaternion.copy(quat); } }
  }
  function rainAt(s, q) {
    const top = 1180, on = s.rain, c = s.clock, roof = (r) => { for (let i = 1; i < q.length; i++) if (q[i][0] >= r) { const f = (r - q[i - 1][0]) / (q[i][0] - q[i - 1][0]); return Y + lerp(q[i - 1][1], q[i][1], f) + 4; } return -1; };
    for (const d of rain) { const u = frac(d.p + c * 0.9 * d.v), y = top - u * 1230, h = max(roof(d.r), d.r < D.stand.base ? D.stand.h : 0); if (on < 0.02 || y < h + 2) { d.g.position.set(0, Y, 0); d.g.scale.setScalar(NONE); } else { d.g.position.set(d.x, y, d.z); d.g.scale.set(d.s * on, d.s * on * 2.2, d.s * on); } }
    for (const d of drips) { const u = frac(d.p + c * 0.55), a = (d.i * 2 - 1) * HALF, e = q.at(-1), run = 0.35; let r, y, k = 1.5 * on; if (u < run) { const t = 0.55 + 0.45 * u / run, p = F.along(q, t); r = p[0]; y = p[1] + 5; } else { const t = (u - run) / (1 - run); r = e[0] + 2; y = e[1] - 9 - 900 * t * t; } if (on < 0.02 || y < -Y + 4 || s.u > 250) { d.g.position.set(0, Y, 0); d.g.scale.setScalar(NONE); } else { d.g.position.set(r * cos(a), Y + y, r * sin(a)); d.g.scale.setScalar(k); } }
  }
  const run = (s) => { Object.assign(Q, s); apply(Q); }, play = (s) => { Object.assign(Q, rest(), s); G = { ...Q }; apply(Q); };

  // ================================================================ motions
  const REL = F.release(), openAt = (t) => { const x = clamp(t * 1000, 0, REL.length - 1.001), i = floor(x); return lerp(REL[i][1], REL[i + 1][1], x - i); }, SHUT = F.CLOSED, whole = (t, a, b) => lerp(F.OPEN, SHUT, smooth(a, b, t));
  const pop = (t0, slow = 1) => [{ t: t0, kind: 'click', gain: 0.8 }, { t: t0 + 0.1 * slow, kind: 'slide', gain: 0.9 }, { t: t0 + 0.25 * slow, kind: 'snap', gain: 1 }];
  m.motion('Close', { zh: '收傘，再按一下打開', period: 16, loop: false, fps: 10, trigger: ['UpperRunner', 'LowerRunner', 'Canopy'], hint: '拉下來扣住、捲好、束起來，然後彈開', sounds: [{ t: 0.4, kind: 'click', gain: 0.5 }, { t: 1, kind: 'slide', gain: 0.6 }, { t: 3.6, kind: 'clack', gain: 0.8 }, { t: 5, kind: 'slide', gain: 0.4 }, { t: 7.7, kind: 'click', gain: 0.4 }, { t: 9.4, kind: 'click', gain: 0.4 }, ...pop(13)] }, (t) => play({ clock: t, pawl: smooth(0.2, 0.5, t) * (1 - smooth(1.2, 1.4, t)), u: t < 13 ? whole(t, 0.6, 3.6) : openAt(t - 13), wrap: smooth(4.1, 6.9, t) * (1 - smooth(10.1, 12.2, t)), tie: smooth(6.9, 7.8, t) * (1 - smooth(9.3, 10.1, t)), press: smooth(12.7, 12.95, t) * (1 - smooth(13.4, 13.7, t)) }));
  m.motion('Slow', { zh: '慢動作看傘骨張開', period: 13, loop: false, fps: 10, trigger: 'Button', hint: '放慢 24 倍：扣鉤退開，彈簧拉著滑套往上衝', sounds: [{ t: 0.6, kind: 'slide', gain: 0.6 }, { t: 2.4, kind: 'clack', gain: 0.8 }, { t: 4, kind: 'click', gain: 0.8 }, { t: 6.5, kind: 'slide', gain: 0.7 }, { t: 10, kind: 'snap', gain: 0.9 }] }, (t) => play({ clock: t, cut: smooth(2.4, 3.2, t) * (1 - smooth(11.6, 12.8, t)), pawl: smooth(0.1, 0.3, t) * (1 - smooth(0.8, 1, t)), u: t < 4 ? whole(t, 0.4, 2.4) : lerp(openAt((t - 4) / 24), F.OPEN, smooth(10.5, 11.5, t)), press: smooth(3.5, 4, t) * (1 - smooth(10.6, 11, t)) }));
  const gust = (t) => t < 1.2 ? 0.06 * sin(t * 9) ** 2 * smooth(0, 0.8, t) : t < 2.6 ? 0.22 * smooth(1.2, 2.5, t) + 0.025 * sin(t * 17) * smooth(1.2, 2, t) : t < 2.74 ? lerp(0.22, 0.72, (t - 2.6) / 0.14) : t < 5.6 ? 0.72 + 0.28 * smooth(2.74, 3.3, t) + 0.05 * sin(t * 13) * (1 - smooth(2.8, 4.4, t)) : t < 6.4 ? lerp(1, 0.68, smooth(5.6, 6.4, t)) : t < 6.55 ? lerp(0.68, 0.16, (t - 6.4) / 0.15) : 0.16 * (1 - smooth(6.55, 7.1, t)) * cos((t - 6.55) * 14) ** 2;
  m.motion('Gust', { zh: '被風吹翻', period: 8, loop: false, fps: 14, hint: '風把傘面頂過去，傘骨反折；玻璃纖維彎得動，壓回來還能用', sounds: [{ t: 0.3, kind: 'slide', gain: 0.5 }, { t: 1.4, kind: 'slide', gain: 0.8 }, { t: 2.62, kind: 'snap', gain: 1 }, { t: 2.7, kind: 'thud', gain: 0.6 }, { t: 6.45, kind: 'snap', gain: 0.8 }] }, (t) => play({ clock: t, blow: clamp(gust(t)) }));
  m.motion('Shower', { zh: '下一場雨', period: 9, loop: false, fps: 12, hint: '雨打在傘面，順著八支傘骨滴下來', sounds: range(34, (i) => ({ t: 0.6 + i * 0.22, kind: 'click', gain: 0.08 + 0.05 * abs(sin(i * 5.1)) })) }, (t) => play({ clock: t, rain: smooth(0.1, 0.8, t) * (1 - smooth(8, 8.9, t)) }));

  // ================================================================ controls
  m.control('Pull', { zh: '收傘', part: ['UpperRunner', 'LowerRunner', 'Stretchers', 'Braces'], kind: 'slide', hint: '拉到底會扣住' }, (v) => run({ u: v > 0 ? max(G.u, lerp(F.OPEN, SHUT, v)) : G.u }));
  m.control('Roll', { zh: '捲傘布', part: ['Canopy', 'Ribs'], kind: 'toggle', time: 2.2, names: ['捲起來', '抖開'], sound: 'slide', when: (v) => v.Pull > 0.995 && !(v.Tie > 0.01), why: '先把傘收到底，束帶也要鬆開' }, (v) => run({ wrap: max(G.wrap, v * smooth(0.9, 1, (Q.u - F.OPEN) / (SHUT - F.OPEN))) }));
  m.control('Tie', { zh: '束帶', part: 'Strap', kind: 'toggle', time: 0.9, names: ['束起來', '鬆開'], sound2: 'click', when: (v) => v.Roll > 0.99, why: '先把傘布捲好' }, (v) => run({ tie: max(G.tie, v) }));
  m.control('Cut', { zh: '手把', part: ['CollarFront', 'CollarBack'], kind: 'toggle', time: 0.9, names: ['打開看扣鉤', '蓋回去'], sound: 'slide' }, (v) => run({ cut: max(G.cut, v) }));
  m.control('Rain', { zh: '雨', part: ['Rain', 'Base'], kind: 'toggle', time: 0.8, names: ['下雨', '雨停'] }, (v) => run({ rain: max(G.rain, v) }));
  let clock = 0, told = ''; m.play({ zh: '往下拉滑套把傘收起來，再捲、再束；下雨時雨滴會照真的時間落' }, (dt, { values: v }) => { clock += min(dt, 0.1); const o = []; if (v.Rain > 0.01) run({ clock }); const u = Q.u, text = `${u < F.OPEN + 1 ? '撐開了' : u > SHUT - 1 ? (v.Tie > 0.9 ? '束好了' : v.Roll > 0.9 ? '捲好了，還沒束' : '收到底，扣住了') : '收傘中'}\n手要用的力 ${F.force(clamp(u, F.OPEN + 2, SHUT - 2)).toFixed(0)} 牛頓　彈簧長 ${(u - D.runner.up - 12).toFixed(0)} mm`; if (text !== told) { told = text; o.push({ kind: 'tell', text, tone: 'ok' }); } return o; });
  apply(rest()); m.test = { apply: play, run, REL, nets, ribB }; void hypot; void PI; return m;
}
function frac(x) { return x - Math.floor(x); }
