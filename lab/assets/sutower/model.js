// 水運儀象台. The building is in tower.js, the water wheel and its train in engine.js, globe and armillary in sky.js, the reporting figures in folk.js; every number that moves comes from works.js.
import * as K from '../../kit/index.js';
import sheet, { D, half } from './sheet.js';
import { shapes, paints, buildTower, V } from './tower.js';
import { buildEngine, poseEngine } from './engine.js';
import { buildSky, poseSky } from './sky.js';
import { buildFolk, poseFolk, armAt } from './folk.js';
import { START, NOON, DAY, escapement, strikes, since, until, trip } from './works.js';
const { THREE } = K, { PI, min, max, sin, floor } = Math, TAU = PI * 2, ease = K.smooth, lerp = K.lerp;

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), H = shapes(m), M = paints(), b = D.body;
  m.block(K.box(2 * D.ground.half, 8, 2 * D.ground.half).translate(0, 4, 0), K.loft([[8, b.half[0]], [208, b.half[1]]].map(([y, r]) => [[-r, y, r], [r, y, r], [r, y, -r], [-r, y, -r]]), { n: 2, linear: true }), K.box(180, 3, 180).translate(0, 206, 0), K.box(122, 112, 122).translate(0, 264, 0), K.extrude([[-86, 317], [86, 317], [0, 356]], 168).rotateY(PI / 2));
  const T = buildTower(m, M, H), E = buildEngine(m, M, H), S = buildSky(m, M, H), F = buildFolk(m, M, H, E), IDLE = { shake: 0, drum: 12, bell: 12, gong: 12 };

  /** The whole train follows the great wheel; t is the clock in scoops since midnight. */
  const run = ({ t = START, share, fast = false, arms = IDLE, follow = false }) => {
    const s = fast ? { ...escapement(floor(t), 0.5), d: (t - floor(t)) * 10, turn: t * 10 } : escapement(t, share), go = s.turn / 10, teeth = go / 6 + 0.5, sky = (go - NOON) / DAY * TAU; m.root.userData.clock = go;
    poseEngine(E, s, { column: teeth / 90, day: go / DAY }, fast); poseFolk(F, go / DAY, arms); poseSky(S, { a: sky, hub: teeth / 24, idler: teeth / 60, sight: follow ? sky : (START - NOON) / DAY * TAU });
  };
  const LOW = -6.43 * K.RAD, lift = (a, on = false) => { E.high.rotation.z = -a; E.low.rotation.z = LOW + a; E.wet(on); };
  run({}); lift(0);

  // ---------------------------------------------------------------- what can be watched
  const click = trip.struck / trip.long, land = trip.arrived / trip.long, FILL = 3.2, SLOW = 6.4, one = (t, k) => START + k + (t < FILL ? t / FILL * 0.5 : 0.5 + min(1, (t - FILL) / SLOW) * 0.5);
  m.motion('Tick', { zh: '走一格（慢動作）', period: FILL + SLOW, loop: false, runs: 6, trigger: ['GreatWheel', 'Stop', 'Fork', 'Beam', 'Tongue'], fps: 30, hint: '水滿 → 斗落 → 撥牙打關舌 → 天關抬起 → 放過一輻', sounds: [{ t: 0.3, kind: 'whirr', gain: 0.18 }, { t: FILL + SLOW * click, kind: 'click', gain: 0.8 }, { t: FILL + SLOW * trip.opened / trip.long, kind: 'ratchet', gain: 0.4 }, { t: FILL + SLOW * land, kind: 'thud', gain: 0.7 }] }, (t, k) => run({ t: one(t, k), share: 0.5 }));
  const BEAT = 1.35, noon = 12, at = (T) => (T - START) * BEAT; const near = (list, t) => list.map((e) => t - at(e)).reduce((a, u) => Math.abs(u) < Math.abs(a) ? u : a, 99);
  m.motion('Noon', { zh: '午正報時', period: noon * BEAT, loop: false, trigger: ['Drummer', 'BellMan', 'Pavilion'], fps: 24, hint: '先擊鼓報四刻，再扣鐘報午正；第二層門裡是「午正」的牌子', sounds: [...K.range(noon, (i) => ({ t: (i + 0.55 + 0.45 * land) * BEAT, kind: 'clack', gain: 0.22 })), { t: at(NOON - 6), kind: 'thud', gain: 1 }, { t: at(NOON - 6) + 0.02, kind: 'pop', gain: 0.5 }, { t: at(NOON), kind: 'note', f: 262, gain: 1 }, { t: at(NOON) + 0.01, kind: 'note', f: 524, gain: 0.4 }] }, (t) => run({ t: START + min(noon - 1e-6, t / BEAT), share: 0.45, arms: { ...IDLE, drum: armAt(near([NOON - 6], t)), bell: armAt(near([NOON], t)) } }));
  const LONG = 48, rate = DAY / LONG, wave = (list, T, shake) => { const a = since(list, T) / rate, u = until(list, T) / rate; return armAt(u < a ? -u * 1.7 : a * 1.7, shake); };
  m.motion('Day', { zh: '一天（縮成 48 秒）', period: LONG, loop: false, trigger: ['Globe', 'DayNest', 'SightNest'], fps: 12, hint: '樞輪轉一百圈，機輪、渾象、渾儀都轉一圈；望筒跟著太陽', sounds: strikes.bell.map((e) => ({ t: ((e - START + DAY) % DAY) / rate, kind: 'note', f: 262, gain: 0.5 })) }, (t) => { const c = START + min(DAY - 1e-6, t * rate), T = c % DAY; run({ t: t <= 0 ? START : c, fast: t > 0 && t < LONG, follow: true, arms: t <= 0 || t >= LONG ? IDLE : { shake: wave(strikes.shake, T, true), drum: wave(strikes.drum, T), bell: wave(strikes.bell, T), gong: wave(strikes.gong, T) } }); });
  m.motion('Raise', { zh: '踩河車、提水', period: 12, loop: true, fps: 12, trigger: ['LiftHigh', 'LiftLow'], hint: '兩個輪子接力，把退水壺的水送回天池', sounds: K.range(8, (i) => ({ t: 0.4 + i * 1.5, kind: 'whirr', gain: 0.14 })) }, (t) => { run({}); lift(t / 12 * TAU, true); });

  // ---------------------------------------------------------------- what can be taken off
  const q = new THREE.Quaternion(), carry = (g, a, z, u, mid) => { const c = 1 - u; g.position.set(0, 0, 0); for (const [p, w] of [[a.p, c * c * c], [mid[0], 3 * c * c * u], [mid[1], 3 * c * u * u], [z.p, u * u * u]]) g.position.addScaledVector(p, w); g.quaternion.copy(a.q).slerp(z.q, ease(0.1, 0.9, u)); };
  m.control('Boards', { zh: '東側牆板', part: 'Boards', kind: 'toggle', time: 3.2, names: ['裝上', '拆下'], sound: 'slide', sound2: 'thud', hint: '五塊板，裝上就看不到水輪了' }, (v) => T.boards.forEach((B, i) => { const u = ease(i * 0.1, i * 0.1 + 0.6, v); carry(B.g, B.off, B.on, u, [V(-420, 40, -420), V(420, 30, -420)]); }));
  const lay = (s) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0, 0, s), V(-Math.cos(0.17), sin(0.17), 0), V(-s * sin(0.17), -s * Math.cos(0.17), 0))), flat = new THREE.Quaternion();
  m.control('Roof', { zh: '脫摘屋板', part: ['Roof', 'House'], kind: 'toggle', time: 4, names: ['拆下', '蓋回'], sound: 'slide', sound2: 'clack', hint: '要觀測時，屋頂是一塊塊拆下來的' }, (v) => {
    for (const p of T.panels) { const k = (p.s > 0 ? 0 : 1) * 5 + p.i, u = ease(0.05 + k * 0.035, 0.6 + k * 0.035, v), z = { p: V((p.s > 0 ? -116 : -124.5), 47.5, -68 + p.i * 34), q: lay(p.s) }; carry(p.g, { p: p.home, q: flat }, z, u, [V(p.home.x - 10, 540 + k * 5, p.home.z), V(-290, 400, z.p.z)]); }
    const u = ease(0, 0.5, v); carry(T.ridge, { p: V(0, D.roof.ridge + 0.5, 0), q: flat }, { p: V(-142, 2, 0), q: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), PI / 2) }, u, [V(0, 560, 0), V(-330, 400, 0)]);
  });
  m.control('Sight', { zh: '望筒', part: ['Tube'], kind: 'slide', hint: '從正午的太陽，轉到北極' }, (v) => { const a = S.sight.rotation.y; S.tube.quaternion.setFromEuler(new THREE.Euler(S.sight.rotation.x, a, 0)).multiply(q.setFromAxisAngle(V(1, 0, 0), -v * PI / 2)); });
  m.T = T; m.E = E; m.S = S; m.F = F; return m;
}
