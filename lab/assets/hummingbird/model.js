// 蜂鳥: tiled plumage and single flight feathers on 87 joints, the anatomy below them, and a flower with nectar at the bottom. Sizes from size.js, wing strokes from flight.js.
import * as K from '../../kit/index.js';
import sheet, { D, REST } from './sheet.js';
import { Rig, still, apply, placeTip, before, spine, cover, BEAT_FEED } from './pose.js';
import { BEAT, WEIGHT, wingAt, force, mean } from './flight.js';
import { dress, lining, sleeve, quill, vanePaint, skin } from './plumage.js';
import { LONG, COVERTS, armJoints } from './wing.js';
import * as B from './body.js';
import * as G from './green.js';
import * as P from './plant.js';
import { chord } from './size.js';
const { THREE, mat, mesh, lerp, clamp, smooth, TAU, RAD } = K, { sin, cos, PI, max, min, abs, hypot } = Math;

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), n = (a, b) => m.n(a, b), rig = new Rig(m.rig), pal = G.paints(), F = P.FLOWERS[0], L = 'L', R = 'R';
  let now = { ...still(), at: [...REST.at] }; apply(rig, now);

  // ---------------------------------------------------------------- 1. rough masses
  const put = (j, p) => rig.point(j, p).toArray(), belly = put('Bird', [-1, -1.5, 0]), head = put('Head', [-24.5, 2.5, 0]);
  m.block(K.xf(K.ball(1, 20), { s: [16, 8, 7.5], r: [0, 0, -D.hover.pitch], p: belly }), K.xf(K.ball(5.8, 18), { p: head }), K.sweep([put('Head', [-30, 1.9, 0]), put('Head', [-47.5, 1.9, 0])], { r: 1, ring: 8 }), ...[1, -1].map((s) => K.extrude([put(`P10${s > 0 ? L : R}`, [-7.3, 3.6, s * 49]), put(`P3${s > 0 ? L : R}`, [4.5, 3.6, s * 28]), put(`S6${s > 0 ? L : R}`, [0.7, 3.6, s * 6.3]), put(`Arm${s > 0 ? L : R}`, [-9, 3.6, s * 6])].map(([x, y]) => [x, y]), 1).translate(0, 0, s * 13)),
    K.sweep([put('Bird', [16, 1, 0]), put('T1L', [40, 1, 0])], { r: (u) => 2 + 5 * u, ring: 10 }), K.xf(K.lathe([[2.5, 0], [4, 14], [9, 56], [15, 60]], { seg: 20 }), { r: [0, 0, -90 - D.flower.tilt], p: D.flower.base }), K.sweep(D.branch.map((p) => p.slice(0, 3)), { r: (u) => lerp(9, 3.5, u) }), K.sweep(D.twig.map((p) => p.slice(0, 3)), { r: (u) => lerp(4, 1, u) }), K.xf(K.cyl(D.base.r, D.base.h), { p: [D.base.at[0], 0, 0] }));

  // ---------------------------------------------------------------- 2. the stage: base, branch, shoot, leaves
  m.part('Base', { zh: '胡桃木底座', step: 'form', tech: '車削', explode: [0, -34, 0] }, mesh(G.base(n), pal.walnut));
  const lit = G.litter(n(900, 200)); m.part('Moss', { zh: '苔與卵石', step: 'detail', tech: '起伏面＋陣列', explode: [0, -14, 0] }, mesh(G.moss(n), pal.moss), K.instances(lit.blade, K.mat.paint('#ffffff', { roughness: 0.9, side: THREE.DoubleSide }), lit.tufts), mesh(lit.stones, pal.stone));
  m.part('Branch', { zh: '枯枝與停棲的細枝', step: 'form', tech: '掃掠＋雜訊', explode: [0, 0, 0] }, mesh(G.wood(n), pal.bark));
  m.part('Shoot', { zh: '攀緣莖與氣根', tech: '掃掠：繞著枯枝走', explode: [-10, 0, 26], note: '凌霄靠莖上的小氣根抓住樹皮，自己站不起來' }, mesh(G.shoot(n), pal.stem));
  const lv = G.leaves(n(32, 16), n(6, 4)); m.part('Leaves', { zh: '羽狀複葉', tech: '曲面：鋸齒是輪廓函數', explode: [-46, 6, -30] }, mesh(lv.blades, pal.leaf), mesh(lv.stalks, pal.stem));

  // ---------------------------------------------------------------- 3. flowers
  const fu = n(22, 10), fv = n(80, 30), open = P.FLOWERS.filter((q) => q.kind === 'open'), buds = P.FLOWERS.filter((q) => q.kind === 'bud');
  m.part('FlowerFar', { zh: '花冠（後半）', step: 'form', tech: '曲面：筒＋五片反捲的裂片', explode: [0,0,-26] }, mesh(G.corolla(F, PI, TAU, fu, fv >> 1), pal.petal));
  const near = m.part('FlowerNear', { zh: '花冠（前半，可以拿下）', step: 'form', tech: '曲面：筒＋五片反捲的裂片', explode: [-6,-44,46] }, mesh(G.corolla(F, 0, PI, fu, fv >> 1), pal.petal));
  const st = G.stamens(F); m.part('Stamens', { zh: '雄蕊與雌蕊', step: 'detail', tech: '掃掠', explode: [4,30,0], note: '兩長兩短貼著上側花冠壁；鳥把頭伸進來時，花粉正好沾在頭頂' }, mesh(st.thread, pal.thread), mesh(st.pollen, pal.pollen), mesh(st.stigma, pal.stigma));
  m.part('Nectar', { zh: '花蜜', step: 'detail', tech: '曲面', explode: [0,-20,0] }, mesh(G.nectar(F), pal.nectar));
  const cv = n(40, 20), cu = n(12, 7); m.part('Calyx', { zh: '花萼與花梗', tech: '曲面＋掃掠', explode: [-30,4,0] }, mesh(K.merge(...P.FLOWERS.map((q) => G.calyx(q, cu, cv)), ...P.stalks.map(G.stalkGeo)), pal.calyx));
  const drop = G.fallen(), others = [...open, drop].map((q) => ({ q, s: G.stamens(q) })); m.part('Flowers', { zh: '其他的花與花苞', tech: '同一套曲面換框架', explode: [-30,36,0] }, mesh(K.merge(...open.map((q) => G.corolla(q, 0, TAU, n(16, 8), n(60, 26))), G.corolla(drop, 0, TAU, n(13, 8), n(50, 24)), ...buds.map((q) => G.bud(q, n))), pal.petal), mesh(K.merge(...others.slice(0, 2).map((o) => o.s.thread)), pal.thread), mesh(K.merge(...others.slice(0, 2).map((o) => o.s.pollen)), pal.pollen), mesh(K.merge(...others.slice(0, 2).map((o) => o.s.stigma)), pal.stigma));

  // ---------------------------------------------------------------- 4. the bird: what is under the feathers
  const V2 = (a) => new THREE.Vector2(a, a), rough = K.bump('rough', { size: 256, strength: 0.35 }), phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const bone = mat.paint('#e6dcc3', { roughness: 0.55 }), sinew = mat.paint('#eee9df', { roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  const no3 = K.noise(3), fibre = K.texture(K.normals(256, 256, (u, v) => 0.5 + 0.5 * no3(u * 4, v * 40, 2), 2.2)), flesh = (c, o) => phys({ color: c, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.35, normalMap: fibre, normalScale: V2(0.7), ...o });
  const grain = (list, dir) => { for (const { g } of list) { const p = g.attributes.position, t = g.attributes.uv; for (let i = 0; i < p.count; i++) { const [a, b] = dir([p.getX(i), p.getY(i), p.getZ(i)]); t.setXY(i, a, b); } } return list; };
  const root = m.part('Joints', { zh: '關節', step: 'form', explode: [0, 0, 0], tech: '87 支骨頭' }); root.add(rig.root);
  const coat = (material, list, name) => rig.coat(material, list, name);
  m.part('Skull', { zh: '頭骨', step: 'form', tech: '距離場', explode: [0,56,0], note: '眼窩佔掉頭的一大半' }, coat(bone, B.skull(detail), 'Skull'));
  m.part('Spine', { zh: '頸椎、背椎與骨盆', tech: '陣列', explode: [58,52,0] }, coat(bone, B.spineBones(), 'Spine'));
  m.part('Chest', { zh: '龍骨突、肋骨與叉骨', step: 'form', tech: '擠出＋掃掠', explode: [112,56,0], note: '胸骨下緣那片深板就是龍骨突，飛行肌全掛在上面' }, coat(bone, B.chest(), 'Chest'));
  m.part('Organs', { zh: '腦、心臟、肝與胃', tech: '橢球', explode: [164,50,0] }, coat(flesh('#8f1d22'), B.organs(n), 'Heart'), coat(flesh('#5a2a1f', { normalScale: V2(0.2) }), B.liver(n), 'Liver'), coat(flesh('#d9a49a', { normalScale: V2(0.35) }), B.brain(), 'Brain'));
  const along = ([x, y, z]) => [(y * 0.7 + x * 0.35) * 0.16, (x - y * 0.8 + abs(z)) * 0.12]; const pec = (s, t) => m.part(`Pectoral${t}`, { zh: s > 0 ? '胸大肌（左，可以拿下）' : '胸大肌（右）', step: 'form', tech: '距離場', explode: [s > 0 ? 52 : 0, -56, s * 10], note: '把翅膀往前拉；連同下面那塊，飛行肌佔體重約四分之一' }, coat(flesh('#a32f2c'), grain(B.pectoral(s, detail), along), `Pectoral${t}`)); pec(1, L); pec(-1, R);
  m.part('Lifters', { zh: '喙上肌與它的肌腱', tech: '距離場＋掃掠', explode: [96,-52,0], note: '長在下面卻負責把翅膀抬起來：肌腱穿過肩膀繞到上臂頂面，像繞過滑輪的繩子' }, coat(flesh('#c0544a'), grain([1, -1].flatMap((s) => B.lifter(s, detail)), along), 'Lifters'), coat(sinew, [1, -1].flatMap(B.tendon), 'Tendons'));
  m.part('ArmBones', { zh: '上臂、前臂與手的骨頭', tech: '掃掠', explode: [150,-50,0], note: '上臂只有 3 mm，手比上臂加前臂還長：整片翅膀幾乎都掛在手上' }, coat(bone, [1, -1].flatMap(B.armBones), 'ArmBones'));
  m.part('Tongue', { zh: '分叉的舌頭', step: 'detail', tech: '掃掠＋薄片', explode: [-14,40,0], note: '舌尖兩側的穗邊在花蜜裡張開，抽出來時捲起，把花蜜關在裡面' }, coat(mat.plastic('#e9c9b8', { roughness: 0.3, side: THREE.DoubleSide }), B.tongue(n), 'Tongue'));
  m.part('Horns', { zh: '舌骨的兩支角', step: 'detail', tech: '掃掠：十四節的繩子', explode: [6,74,0], note: '從喉嚨繞過頭骨後面、越過頭頂到額前；往前滑，舌頭就伸出去' }, coat(sinew, B.horns(), 'Horns'));

  // ---------------------------------------------------------------- 5. the bird: outside
  const horn = mat.plastic('#141416', { roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.25 });
  m.part('Bill', { zh: '喙', step: 'form', tech: '曲面：上下兩半的薄殼', explode: [-26,58,0] }, coat(horn, B.bill(n), 'Bill'));
  m.part('Eyes', { zh: '眼睛', step: 'detail', tech: '球＋眼圈', explode: [-4,66,26] }, coat(phys({ color: '#0b0808', roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02 }), B.eyes(n), 'Eyes'), coat(mat.paint('#1b1817', { roughness: 0.7 }), B.eyelids(), 'Eyelids'));
  const legs = [1, -1].map(B.leg); m.part('Legs', { zh: '腳', step: 'detail', tech: '掃掠', explode: [24,-34,0], note: '腳只夠抓住細枝：蜂鳥不走路，連在枝上挪一步也要飛起來' }, coat(mat.plastic('#2a2523', { roughness: 0.6 }), legs.flatMap((l) => l.foot), 'Feet'), coat(horn, legs.flatMap((l) => l.claws), 'Claws'), coat(bone, legs.flatMap((l) => l.bones), 'LegBones'));
  const tileN = K.texture(K.normals(64, 128, (u, v) => { const s = abs(u - 0.5) * 2; return 0.5 + 0.3 * sin((v * 14 - s * 5) * TAU) * smooth(0, 0.2, s) + (s < 0.08 ? 0.7 : 0); }, 0.7)), sheen = (o) => phys({ color: '#ffffff', vertexColors: true, normalMap: tileN, normalScale: V2(0.35), side: THREE.DoubleSide, ...o });
  const coats = { green: sheen({ metalness: 0.5, roughness: 0.4, sheen: 0.6, sheenRoughness: 0.35, sheenColor: new THREE.Color('#5c7a12') }), ruby: sheen({ metalness: 0.6, roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.3, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color('#ff2a10') }), pale: sheen({ roughness: 0.95, normalScale: V2(0.2) }), dark: sheen({ roughness: 0.7, metalness: 0.1 }) };
  const suit = dress(detail), under = mat.paint('#ffffff', { vertexColors: true, roughness: 0.9 }), lids = mat.paint('#14110f', { roughness: 0.8, side: THREE.DoubleSide }), hide = mat.paint('#c99a8c', { roughness: 0.7 }), ZH = { green: '背羽', ruby: '喉羽', pale: '胸腹羽', dark: '臉羽' };
  const plumage = (s, t) => m.part(`Plumage${t}`, { zh: s > 0 ? '羽衣（左半，可以拿下）' : '羽衣（右半）', step: 'part', tech: '羽片沿曲面一列疊一列', explode: s > 0 ? [54, 2, 20] : [0, 0, 0], note: s > 0 ? '近八百片羽毛各自彎曲；喉部的紅只有對著光才亮' : '' }, ...Object.entries(suit[t]).map(([c, list]) => coat(coats[c], list, `${c}${t}`)), coat(under, [{ g: lining(s, n), w: s > 0 ? cover : spine }], `Lining${t}`), coat(hide, [{ g: B.inside(s, n), w: s > 0 ? cover : spine }], `Skin${t}`), coat(lids, [B.lid(s, n)], `Lid${t}`)); plumage(1, L); plumage(-1, R);
  const paint = vanePaint(), vaneN = K.texture(paint.normalMap), vaneMat = phys({ map: paint.map, normalMap: vaneN, normalScale: V2(0.6), roughness: 0.5, metalness: 0.1, iridescence: 0.35, iridescenceIOR: 1.6, iridescenceThicknessRange: [260, 260], side: THREE.DoubleSide }), backMat = phys({ map: K.texture(K.pixels(64, 128, (u, v) => { const l = 0.5 + 0.5 * sin((v * 40 - abs(u - 0.5) * 14) * TAU); return [0.12 + 0.05 * l, 0.42 + 0.12 * l, 0.22 + 0.05 * l]; }), { color: true }), normalMap: vaneN, normalScale: V2(0.5), roughness: 0.4, metalness: 0.45, side: THREE.DoubleSide }), shaftMat = mat.plastic('#3a3032', { roughness: 0.4 });
  const wingN = n(16, 8), make = (list, s, o = {}) => list.map((f) => { const q = quill(f.from, f.to, f.half, { side: s, n: wingN, across: detail > 0.7 ? 3 : 2, ...f.o, ...o }); return { ...q, w: f.joint + (s > 0 ? L : R) }; }), vanes = (l) => l.map((q) => ({ g: q.vane, w: q.w })), shafts = (l) => l.map((q) => ({ g: q.shaft, w: q.w }));
  for (const [s, t] of [[1, L], [-1, R]]) {
    const zh = s > 0 ? '左' : '右', pri = make(LONG.filter((f) => f.joint[0] === 'P'), s), sec = make(LONG.filter((f) => f.joint[0] === 'S'), s), cov = make(COVERTS, s, { n: n(9, 5), across: 2 }), own = (p) => armJoints(s)(p).map(([j, w]) => [j.startsWith('Arm') ? `Scap${t}` : s > 0 ? `${j.slice(0, -1)}C` : j, w]), [g1, g2] = sleeve(s, `Scap${t}`, detail);
    m.part(`Primaries${t}`, { zh: `${zh}翅初級飛羽 ×10`, step: 'form', tech: '羽片曲面，一根一支關節', explode: [s > 0 ? 104 : 164, 2, s * 12], note: s > 0 ? '長在手上，是翅膀的推進面；最外一根彎成刀形' : '' }, coat(vaneMat, vanes(pri), `Primaries${t}`), coat(shaftMat, shafts(pri), `Rachis${t}`));
    m.part(`Secondaries${t}`, { zh: `${zh}翅次級飛羽 ×6`, tech: '羽片曲面', explode: [s > 0 ? 96 : 156, -14, s * 10] }, coat(vaneMat, vanes(sec), `Secondaries${t}`), coat(shaftMat, shafts(sec), `Quills${t}`));
    m.part(`Coverts${t}`, { zh: `${zh}翅覆羽`, step: 'detail', tech: '羽片曲面＋羽片陣列', explode: [s > 0 ? 100 : 160, 24, s * 10] }, coat(backMat, vanes(cov.filter((_, i) => COVERTS[i].kind === 'over')), `Over${t}`), coat(vaneMat, vanes(cov.filter((_, i) => COVERTS[i].kind === 'under')), `Under${t}`), coat(coats.green, g1, `Sleeve${t}`), coat(coats.pale, g2, `Lining2${t}`), coat(mat.paint('#1d2419', { roughness: 0.9 }), B.armSkin(s, n, own), `ArmSkin${t}`));
  }
  const tails = [1, -1].flatMap((s) => make(LONG.filter((f) => f.joint[0] === 'T'), s)), mid = tails.filter((q) => q.w.startsWith('T1')), rest = tails.filter((q) => !q.w.startsWith('T1'));
  m.part('Tail', { zh: '尾羽 ×10', step: 'form', tech: '羽片曲面', explode: [30,-20,0], note: '雄鳥的尾分叉，外側的羽毛尖' }, coat(vaneMat, vanes(rest), 'Rectrices'), coat(backMat, vanes(mid), 'MiddlePair'), coat(shaftMat, shafts(tails), 'TailShafts'));

  // ---------------------------------------------------------------- 6. the wings as the eye sees them: how long the wing covers each spot, taken from the stroke
  const [S0, S1] = [BEAT.mid - BEAT.swing / 2 - 14, BEAT.mid + BEAT.swing / 2 + 14], NW = 128, NR = 48, seen = new Float32Array(NW * NR);
  for (let k = 0; k < 1600; k++) { const q = wingAt(k / 1600, BEAT); for (let j = 0; j < NR; j++) { const r = lerp(3, D.wing.tip, (j + 0.5) / NR), [f, b] = chord(r), half = (b - f) / 2 * abs(cos(q.pitch * RAD)) / r / RAD, i0 = Math.ceil((q.swing - half - S0) / (S1 - S0) * NW - 0.5), i1 = Math.floor((q.swing + half - S0) / (S1 - S0) * NW - 0.5); for (let i = max(0, i0); i <= min(NW - 1, i1); i++) seen[j * NW + i] += 1 / 1600; } }
  const haze = K.canvas(NW, NR, (g) => { const im = g.createImageData(NW, NR); for (let j = 0; j < NR; j++) for (let i = 0; i < NW; i++) { const k = ((NR - 1 - j) * NW + i) * 4, a = clamp(seen[j * NW + i] * 1.5); im.data.set([96, 88, 94, 255 * a], k); } g.putImageData(im, 0, 0); }), hazeMap = K.texture(haze, { color: true, wrap: false });
  const veil = (s, k) => { const half = BEAT.swing / 2; const g = K.surface((u, v) => { const deg = lerp(S0, S1, u), r = lerp(3, D.wing.tip, v), c = clamp((BEAT.mid - deg) / half, -1, 1), up = D.air.lift * 0.5 * (2 * c * c - 1) * RAD, [f, b] = chord(r); return [D.shoulder[0] - sin(deg * RAD) * r, D.shoulder[1] + sin(up) * r - (b - f) * sin(D.air.down * RAD) * k, s * (D.shoulder[2] + cos(deg * RAD) * r)]; }, n(40, 16), n(10, 5)); return g; };
  const veilMat = new THREE.MeshStandardMaterial({ map: hazeMap, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.8 }); m.part('Veil', { zh: '眼睛看到的翅膀', step: 'final', tech: '曲面：濃淡由揮翅計算', explode: [0, 0, 0], note: '每個位置的濃淡＝一拍裡翅膀遮住它的時間' }, coat(veilMat, [1, -1].flatMap((s) => [0, 0.55].map((k) => ({ g: veil(s, k), w: 'Veil' }))), 'Veil'));

  // ---------------------------------------------------------------- 7. arrows: weight, lift at this moment, and the way of the wing tip
  const glow = (c) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.45, roughness: 0.5 }), MM = 14, arrow = (c) => { const shaft = mesh(K.cyl(0.62, 1, { seg: 12 }), glow(c)), tip = mesh(K.xf(K.lathe([[0, 0], [1.9, 0], [0, 4.4]], { seg: 16 }), {}), shaft.material), g = K.group(shaft, tip); for (const o of [shaft, tip]) o.userData.shadow = false; return { g, set(at, x, y) { const l = max(0.4, hypot(x, y)); g.position.set(...at); g.rotation.set(0, 0, Math.atan2(-x, y)); shaft.scale.set(1, max(0.1, l - 4.4), 1); tip.position.y = max(0.1, l - 4.4); tip.scale.setScalar(min(1, l / 4.4)); } }; };
  const lift = arrow('#2fae66'), weight = arrow('#d8452e'), tipLine = K.range(97, (i) => { const q = wingAt(i / 96, BEAT), r = D.wing.tip * 0.985, u = q.rise * RAD, a = q.swing * RAD, t = BEAT.lean * RAD, x = -sin(a) * cos(u) * r, y = sin(u) * r; return { p: [x * cos(t) - y * sin(t), x * sin(t) + y * cos(t), cos(a) * cos(u) * r], f: force(i / 96, BEAT).lift / WEIGHT }; });
  const trail = (s) => K.tint(K.sweep(tipLine.slice(0, 96).map(({ p }) => [p[0], p[1], s * (p[2] + D.shoulder[2])]), { r: 0.5, ring: 7, seg: 97, closed: true, raw: true }), (_, __, [u]) => new THREE.Color('#2b5f8f').lerp(new THREE.Color('#ffd23c'), clamp(tipLine[Math.round(u * 96) % 96].f / 2.9)));
  const trailMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.06 }), trails = mesh(K.merge(trail(1), trail(-1)), trailMat); trails.userData.shadow = false;
  const forces = m.part('Forces', { zh: '力的箭頭與翼尖的路線', step: 'final', tech: '由計算驅動', explode: [0, 0, 0], note: '綠箭頭是這一刻的升力，紅箭頭是體重，同一個比例；路線的顏色越黃，翅膀那時出的力越大' }, lift.g, weight.g, trails);
  forces.scale.setScalar(0.0001);

  // ---------------------------------------------------------------- 8. moving
  const rest0 = () => ({ ...still(), at: [...REST.at], arrows: 0, flower: 0, phase: 0, fan: 0 }); now = rest0();
  const show = (S) => {
    now = S; const P0 = { ...S, u: S.u + S.phase, tail: lerp(S.tail, 1.15, S.fan) }; apply(rig, P0);
    const k = max(0.0001, S.arrows); forces.scale.setScalar(k); const c = put('Bird', [-4, -0.5, 0]); forces.position.set(...c.map((v) => v * (1 - k))); const sh = put('Bird', [D.shoulder[0], D.shoulder[1], 0]), f = S.blur ? { ahead: 0, up: WEIGHT } : S.fold[0] > 0.05 ? { ahead: 0, up: 0.02 * WEIGHT } : force(((P0.u % 1) + 1) % 1, S.K), w = MM / WEIGHT, by = (p) => p.map((v, i) => v), z = 13;
    lift.set(by([sh[0], sh[1] + 9, 0]), -f.ahead * w, f.up * w); weight.set([c[0], c[1] - 9, z * 0], 0, -MM); trails.position.set(sh[0], sh[1], sh[2]); trails.rotation.set(0, S.yaw * RAD, 0);
    const o = smooth(0, 1, S.flower); near.position.set(10 * o, -30 * o, 46 * o); near.rotation.set(0, 0, 0);
    return rig;
  };
  const reset = m.reset.bind(m); m.reset = () => { reset(); now = rest0(); };
  const START = D.hover.start, ease = (a, b, t) => smooth(a, b, t), key = (t, list) => { let i = 0; while (i < list.length - 2 && t > list[i + 1][0]) i++; const [a, x] = list[i], [b, y] = list[i + 1], k = smooth(a, b, t); return Array.isArray(x) ? x.map((v, j) => lerp(v, y[j], k)) : lerp(x, y, k); };
  const keep = (S) => ({ ...S, arrows: now.arrows, flower: now.flower, phase: 0, fan: now.fan, off: now.off, bare: now.bare });

  const SLOW = 3.2; m.motion('Hover', { zh: '懸停（慢 80 倍）', period: SLOW, trigger: ['PlumageR', 'PrimariesL'], fps: 30, hint: '真的翅膀每秒拍 50 下；這裡 1.6 秒拍一下，看翅膀怎麼翻面' }, (t) => { const a = TAU * t / SLOW; show(keep({ ...rest0(), u: START + 2 * t / SLOW, at: P.add(REST.at, [0.35 * sin(a), 0.25 * (1 - cos(a)), 0]), tail: 0.5 + 0.08 * sin(a * 2), gape: 0 })); });

  // real time: the wings are a haze. The bill goes along the axis of the flower until the tongue reaches the nectar
  const FEED = 10, LICK = 13, IN = [2.1, 6.0], DEEP = -21, drift = (t, k) => [0.8 * sin(t * 2.1) * k, 0.6 * sin(t * 2.9 + 1) * k - 0.6 * sin(1) * k, 1.1 * sin(t * 1.7) * k];
  const spin = (t, a, b) => (t < a ? START + (t / a) ** 2 * 3 : t > b ? START + 4 - ((FEED - t) / (FEED - b)) ** 2 * 3 : START);
  m.motion('Drink', { zh: '吸花蜜（真實速度）', period: FEED, trigger: ['FlowerFar', 'Bill'], fps: 60, hint: '喙只有 17.5 mm，花有 58 mm 深：剩下的路靠舌頭，每秒舔 13 下', sounds: [...K.range(11, (i) => ({ t: 0.5 + i * 0.8, kind: 'whirr', gain: 0.5 }))] }, (t) => {
    const S = rest0(), blur = t > 0.55 && t < FEED - 0.55, gap = key(t, [[0, D.gap], [0.7, D.gap], [1.8, DEEP], [6.2, DEEP], [7.3, D.gap + 7], [8.4, D.gap + 3], [9.4, D.gap], [FEED, D.gap]]), inn = smooth(D.gap, 0, gap), lick = t > IN[0] && t < IN[1] ? 0.5 - 0.5 * cos(TAU * LICK * (t - IN[0])) : 0, flick = t > 7.6 && t < 7.9 ? 0.35 * sin(PI * (t - 7.6) / 0.3) : 0;
    Object.assign(S, { blur: blur ? 1 : 0, u: spin(t, 0.55, FEED - 0.55), K: { ...BEAT, mid: lerp(BEAT.mid, BEAT_FEED.mid, inn) }, pitch: D.hover.pitch - 5 * inn, tongue: lick + flick, fork: lick > 0.75 ? 1 : 0, gape: 0.15 * lick, tail: 0.5 + 0.35 * Math.exp(-(((t - 6.6) / 0.35) ** 2)) + 0.06 * sin(t * 9) * smooth(0.6, 1, t) * smooth(9.4, 9, t), look: 16 * smooth(7.4, 7.7, t) * smooth(8.8, 8.4, t) });
    placeTip(rig, S, before(gap)); S.at = P.add(S.at, drift(t - 0.7, smooth(0.7, 1.1, t) * smooth(9.4, 9, t) * (1 - inn))); if (t === 0 || t === FEED) S.at = [...REST.at]; show(keep(S)); });

  // down to the twig and back
  const REST_AT = REST.at, grip = P.twig, spot = (() => { let u = 0, d = 1e9; for (let i = 0; i <= 400; i++) { const p = grip.at(i / 400), e = hypot(...P.sub(p, D.perch.at)); if (e < d) { d = e; u = i / 400; } } return { at: grip.at(u), dir: grip.dir(u) }; })(), YAW = Math.atan2(spot.dir[0], spot.dir[2]) / RAD, ROLL = -Math.asin(spot.dir[1]) / RAD, PERIOD = 11;
  const settle = (S) => { const h = D.leg.hip, c = (t) => put(`Foot${t}`, [h[0], h[1] - D.leg.shank - D.perch.r - 0.46, t === L ? h[2] : -h[2]]); S.at = [0, 0, 0]; apply(rig, S); const a = c(L), b = c(R); return P.sub(spot.at, a.map((v, i) => (v + b[i]) / 2)); };
  const seat = settle({ ...rest0(), yaw: YAW, roll: ROLL, pitch: D.perch.pitch, bill: 6, leg: 1, fold: [1, 1] });
  m.test = { show, rest: rest0, rig, spot };                                                        // for check.mjs
  m.motion('Perch', { zh: '停到細枝上', period: PERIOD, trigger: ['Branch', 'Legs'], fps: 40, hint: '落枝、收翅、左右看，再飛回花前', sounds: [...K.range(4, (i) => ({ t: 0.5 + i * 0.72, kind: 'whirr', gain: 0.5 })), { t: 3.05, kind: 'click', gain: 0.3 }, ...K.range(3, (i) => ({ t: 8.0 + i * 0.8, kind: 'whirr', gain: 0.5 }))] }, (t) => {
    const S = rest0(), T0 = 0.55, DOWN = 3.0, UP = 8.0, END = PERIOD - 0.55, go = smooth(0.8, DOWN, t) * (1 - smooth(UP + 0.1, END - 0.3, t)), sit = t >= DOWN && t <= UP ? 1 : 0, arc = sin(PI * go), folded = smooth(DOWN + 0.05, DOWN + 0.45, t) * (1 - smooth(UP - 0.35, UP - 0.02, t)), near1 = smooth(0.75, 1, go);
    const looks = key(t, [[0, 0], [3.6, 0], [3.8, 34], [4.6, 34], [4.75, -38], [5.6, -38], [5.75, 12], [7.2, 12], [7.4, 0], [PERIOD, 0]]);
    Object.assign(S, { blur: (t > T0 && t < DOWN) || (t > UP && t < END) ? 1 : 0, u: t <= T0 ? START + (t / T0) ** 2 * 3 : t >= END ? START + 4 - ((PERIOD - t) / T0) ** 2 * 3 : START + 0.12 * (sit ? 1 : 0), yaw: YAW * go, roll: ROLL * go, pitch: lerp(D.hover.pitch, D.perch.pitch, go), bill: lerp(D.hover.bill, 6, go), leg: near1, fold: [folded, folded], look: looks, tilt: key(t, [[0, 0], [5.8, 0], [6.1, 14], [6.9, 14], [7.1, 0], [PERIOD, 0]]), tail: lerp(0.5, 0.12, folded) + 0.3 * near1 * (1 - folded) + 0.18 * Math.exp(-(((t - 4.2) / 0.12) ** 2)), lift: 6 * Math.exp(-(((t - 4.2) / 0.14) ** 2)) - 6 * folded, tongue: t > 6.3 && t < 6.75 ? 0.4 * sin(PI * (t - 6.3) / 0.45) ** 2 : 0 });
    const from = REST_AT, to = seat; S.at = [lerp(from[0], to[0], go) + 9 * arc, lerp(from[1], to[1], go) + 7 * arc + 0.0 * sit, lerp(from[2], to[2], go) - 3 * arc]; show(keep(S)); });

  // ---------------------------------------------------------------- 9. by hand
  m.control('Coat', { zh: '拿下左半身羽衣', part: ['PlumageL'], kind: 'step', steps: 2, time: 0.9, hint: '第一下拿下羽衣，第二下拿下胸大肌，第三下穿回去', sound: 'slide' }, (v) => { const k = ((v % 3) + 3) % 3, back = k > 2 ? 3 - k : 1; show({ ...now, off: min(1, k) * back, bare: clamp(k - 1) * back }); });
  m.control('Flower', { zh: '剖開花', part: ['FlowerNear'], kind: 'toggle', time: 0.8, names: ['拿下前半', '裝回'], sound: 'slide', hint: '看喙停在哪裡、舌頭伸到哪裡' }, (v) => show({ ...now, flower: v }));
  m.control('Arrows', { zh: '力的箭頭', part: ['Forces'], kind: 'toggle', time: 0.5, names: ['顯示', '收起'], sound: 'click', hint: '綠：這一刻的升力；紅：體重。一拍平均下來一樣長' }, (v) => show({ ...now, arrows: v }));
  m.control('Beat', { zh: '翅膀在一拍裡的位置', part: ['PrimariesR'], kind: 'slide', hint: '拉到哪停到哪：前半是往前揮，後半翻面往回揮' }, (v) => show({ ...now, phase: v }));
  m.control('Fan', { zh: '張開尾羽', part: ['Tail'], kind: 'slide' }, (v) => show({ ...now, fan: v }));
  show(now); return m;
}
