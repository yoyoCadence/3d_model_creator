import * as K from '../../kit/index.js';
import sheet, { D } from './sheet.js';
import { A, run, press, letGo, REST, FILM } from './action.js';
import { strings, NOTES, LAST_DAMPER, noteOf } from './scale.js';
import { PIECES, SCALE, LONG, ring } from './music.js';
import { paints, joints } from './parts.js';
import { buildCase } from './case.js';
import { buildHarp, path } from './harp.js';
import { buildKeys } from './keys.js';
const { THREE, RAD, clamp } = K, { min, max, sin, exp, PI } = Math, smooth = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

// one touch of a key, worked out once: going down (and staying down), and let go
const FIELDS = ['key', 'wip', 'jack', 'lever', 'ham', 'damp'];
const down = run(press, 0.36), last = down.rows.at(-1), up = run(letGo, 0.34, { start: last }); export const HIT = down.blows[0].t;
const film = run(FILM.finger, FILM.long); export const BLOWS = film.blows.map((b) => b.t);
const look = (rows, t) => { const x = clamp(t * 1000, 0, rows.length - 1.001), i = x | 0, f = x - i, a = rows[i], b = rows[i + 1], o = {}; for (const k of FIELDS) o[k] = a[k] + (b[k] - a[k]) * f; return o; };
/** State of a note's pieces, t seconds after the finger came down and u after it left (null: still down). */
export const touch = (t, u = null) => t <= 0 ? null : u === null || u <= 0 ? look(down.rows, t) : u < 0.33 ? look(up.rows, u) : null;
const join = (a, b) => { if (!a || !b) return a ?? b; const o = {}; for (const k of FIELDS) o[k] = k === 'wip' ? min(a[k], b[k]) : max(a[k], b[k]); return o; };
const PEDAL = 0.1;                                                                                   // turn of the damper levers with the pedal down: 4.6 mm

// the computer keyboard as a piano: two rows, C4 to E6
const ROWS = [['Z', 'S', 'X', 'D', 'C', 'V', 'G', 'B', 'H', 'N', 'J', 'M'].map((k) => `Key${k}`).concat(['Comma', 'KeyL', 'Period', 'Semicolon', 'Slash']), ['KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU', 'KeyI', 'Digit9', 'KeyO', 'Digit0', 'KeyP']];
const HAND = new Map([[ROWS[0], noteOf('C4')], [ROWS[1], noteOf('C5')]].flatMap(([row, n]) => row.map((k, i) => [k, n + i])));

export function build({ detail = 1 } = {}) {
  const m = new K.Model(sheet, { detail }), M = paints(), C = buildCase(m, M), H = buildHarp(m, M), Q = buildKeys(m, M), G = Q.demo;
  m.block(C.block());
  // sounding strings: a thin veil as high as the string swings, one per note, flat when silent
  const veil = joints('Wave', strings.map((q) => { const p = q.at(q.L * (0.5 - q.r)); return [p[0], (path(q, 0)[1][1] + path(q, 0)[2][1]) / 2, p[1]]; })), sheer = K.mat.paint('#e9edf2', { transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.2 });
  veil.coat(sheer, (i) => { const q = strings[i], c = m.n(12, 6), high = 1.1 + 2.6 * (q.L / 1285) ** 0.7; return K.merge(...K.range(q.count, (k) => { const [, a, b] = path(q, k); return K.grid(K.range(c + 1, (j) => { const t = j / c, y = a[1] + (b[1] - a[1]) * t, h = high * sin(PI * t) + 0.01, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t; return [[x, y - h, z], [x, y + h, z]]; })); })); }, 'waves'); m.part('Waves', { zh: '振動中的弦', step: 'final', tech: '半透明紡錘面', note: '振幅放大了數倍', explode: [0, 330, 0] }, veil.root, ...veil.meshes);

  // how everything stands before anyone touches it
  C.lid.rotation.z = D.lid.open * RAD; C.flap.rotation.x = -PI; Q.ham.bones.forEach((b) => { b.rotation.x = REST; }); G.ham.rotation.x = REST; veil.bones.forEach((b) => { b.scale.y = 0.001; });

  // ---- everything that moves is first noted here, then set in one go
  const S = { pose: new Array(NOTES + 1), wave: new Float32Array(NOTES + 1), pedal: 0, foot: 0, soft: 0, held: new Set() }, live = { t: 0, on: new Map(), pedal: 0, last: 0, mute: false };
  const setNote = (n, p) => { const i = n - 1; Q.key.bones[i].rotation.x = p.key; Q.wip.bones[i].rotation.x = p.wip; Q.jack.bones[i].rotation.x = p.jack; Q.lever.bones[i].rotation.x = p.lever; Q.ham.bones[i].rotation.x = p.ham; };
  const MOVES = ['keys', 'wippens', 'hammers', 'frame', 'rails', 'pins'].map((k) => Q.parts[k]);
  function settle() {
    for (let n = 1; n <= NOTES; n++) { const p = S.pose[n]; if (p) setNote(n, p); if (n <= LAST_DAMPER) { const turn = max(p ? p.damp : 0, S.pedal * PEDAL, S.foot * PEDAL, S.held.has(n) ? 0.085 : 0); if (turn > 1e-5) { H.levers.bones[n - 1].rotation.x = -turn; H.heads.bones[n - 1].position.y = H.heads.at[n - 1][1] + (A.damper.wire - A.damper.pivot[0]) * turn; } } if (S.wave[n] > 0.004) veil.bones[n - 1].scale.y = S.wave[n]; }
    C.pedals[2].rotation.x = 0.085 * max(S.pedal, S.foot); if (S.soft) for (const p of MOVES) p.position.x = 2.5 * S.soft;
  }
  const clear = () => { S.pose.fill(null); S.wave.fill(0); S.pedal = S.foot = S.soft = 0; S.held.clear(); }, calm = m.reset.bind(m); m.reset = () => { calm(); clear(); };             // the page and the GLB export both start every picture with reset()
  /** Swing of a string, a seconds after the blow; free: the damper is still up. */
  const swing = (n, a, off) => { if (a < 0) return 0; const fade = 0.5 + 5 * (n / 88) ** 1.6, v = exp(-a * fade); return off <= 0 ? v : v * exp(-off * 16); };
  /** Sets all notes of a list as they are at time t. */
  function sound(list, t, pedal = []) {
    const lift = (x) => { let v = 0; for (const [a, b] of pedal) v = max(v, smooth(a, a + 0.12, x) * (1 - smooth(b, b + 0.1, x))); return v; }; S.pedal = max(S.pedal, lift(t));
    for (const [a, d, n] of list) { if (t < a || t > a + d + 6) continue; const stop = pedal.find(([p, q]) => a + d > p && a + d < q), end = stop ? stop[1] + 0.05 : n > LAST_DAMPER ? 1e9 : a + d; S.pose[n] = join(S.pose[n], touch(t - a, t > a + d ? t - a - d : null)); S.wave[n] = max(S.wave[n], swing(n, t - a - HIT, t - end)); }
    settle();
  }
  const music = PIECES.map((p) => p.list.flatMap(([t, d, n, g]) => ring(n, t + HIT, g, d)).sort((a, b) => a.t - b.t)), steps = SCALE.list.flatMap(([t, d, n, g]) => ring(n, t + HIT, g, d));
  const open = (v) => v.Fallboard < 0.02 && v.Pull < 0.02, WHY = '先打開鍵盤蓋，並把擊弦機推回去';
  m.motion('Play', { zh: '自動彈一首', period: LONG, loop: false, runs: 2, trigger: 'Keys', fps: 30, sounds: (r) => music[r ?? 0], when: open, why: WHY, hint: '〈給愛麗絲〉與〈小星星〉輪流' }, (t, r = 0) => sound(PIECES[r].list, t, PIECES[r].pedal));
  m.motion('Scale', { zh: '八十八鍵跑一遍', period: SCALE.long, loop: false, trigger: 'Hammers', fps: 30, sounds: steps, when: open, why: WHY }, (t) => sound(SCALE.list, t));
  const SLOW = 14; m.motion('Slow', { zh: '單鍵慢動作', period: FILM.long * SLOW, loop: true, trigger: 'DemoModel', fps: 20, sounds: BLOWS.flatMap((t) => ring(noteOf('C5'), t * SLOW, 0.7, 1)), hint: '放慢十四倍：第二下時琴鍵只回來一半' }, (t) => { const p = look(film.rows, t / SLOW); G.key.rotation.x = p.key; G.wip.rotation.x = p.wip; G.jack.rotation.x = p.jack; G.lever.rotation.x = p.lever; G.ham.rotation.x = p.ham; G.under.rotation.x = -p.damp; G.damp.position.y += (A.damper.wire - A.damper.pivot[0]) * p.damp; });

  // ---- by hand
  m.control('Lid', { zh: '琴蓋', kind: 'toggle', time: 3.2, part: ['Lid', 'LidProp'], names: ['蓋上', '掀開'], sound: 'slide', sound2: 'thud', hint: '譜架先放平，支桿收下，再蓋' }, (v) => {
    C.desk.rotation.x = C.lean + (-PI / 2 - C.lean) * smooth(0, 0.16, v); const u = 1 + 0.045 * smooth(0.08, 0.18, v) - 1.045 * smooth(0.36, 0.76, v); C.lid.rotation.z = D.lid.open * RAD * u; C.prop.quaternion.slerpQuaternions(C.up, C.down, smooth(0.19, 0.36, v)); C.flap.rotation.x = -PI * (1 - smooth(0.72, 1, v));
  });
  m.control('Fallboard', { zh: '鍵盤蓋', kind: 'toggle', time: 1, part: 'FallBoard', names: ['蓋上', '打開'], sound: 'slide', sound2: 'clack', when: (v) => v.Pull < 0.02, why: '先把擊弦機推回去' }, (v) => { C.fall.rotation.x += PI / 2 * smooth(0, 1, v); });
  m.control('Pull', { zh: '抽出擊弦機', kind: 'toggle', time: 4.2, part: ['KeySlip', 'CheekBlocks', 'ActionFrame'], names: ['抽出', '推回'], sound: 'slide', sound2: 'clack', when: (v) => v.Fallboard < 0.02, why: '先打開鍵盤蓋', hint: '先拆前緣木板和鍵盤蓋，再整組往外拉' }, (v) => {
    const a = smooth(0, 0.14, v), away = 300 * a; C.bench.position.z += away; Q.demoRoot.position.z += away;
    const go = (o, t0, dz, dy) => { const f = smooth(t0, t0 + 0.12, v), g = smooth(t0 + 0.12, t0 + 0.26, v); o.position.z += dz * f; o.position.y -= dy * g; return g; };
    go(C.slip, 0.08, 276, 663.8); const raise = 15 * smooth(0.2, 0.26, v); C.fall.position.y += raise; C.strip.position.y += raise; go(C.strip, 0.26, 428, 728.4 + raise); go(C.cheeks, 0.16, 462, 680.8); C.fall.rotation.x = -PI / 2 * go(C.fall, 0.26, 394, D.fall.y - 7.4 + raise); for (const p of MOVES) p.position.z = 300 * smooth(0.54, 1, v);
  });
  m.control('Sustain', { zh: '延音踏板', kind: 'press', part: 'SustainPedal', sound: 'thud', hint: '抬起全部制音器' }, (v) => { S.foot = v; settle(); });
  m.control('Sostenuto', { zh: '持音踏板', kind: 'press', part: 'SostenutoPedal', sound: 'click', hint: '只留住踩下時按著的音' }, (v) => { C.pedals[1].rotation.x = 0.085 * v; });
  m.control('Soft', { zh: '柔音踏板', kind: 'press', part: 'SoftPedal', sound: 'slide', hint: '整組鍵盤右移，少打一根弦', when: (v) => v.Pull < 0.02, why: '先把擊弦機推回去' }, (v) => { C.pedals[0].rotation.x = 0.085 * v; S.soft = v; settle(); });

  // ---- played on the computer keyboard
  const base = m.pose.bind(m); m.pose = (name, t = 0, r = 0) => { base(name, t, r); if (live.on.size || live.pedal || live.keep) { hand(); settle(); } };
  function hand() { S.pedal = max(S.pedal, live.pedal); for (const n of live.keep ?? []) S.held.add(n); for (const [n, k] of live.on) { const p = touch(live.t - k.t, k.off === null ? null : live.t - k.off); if (p) S.pose[n] = join(S.pose[n], p); S.wave[n] = max(S.wave[n], swing(n, live.t - k.t - HIT, k.mute === null ? 0 : live.t - k.mute)); } }
  m.play({ zh: '用電腦鍵盤彈：Z 到 / 是中央 C 起的一個八度多，Q 到 P 高八度，S D G H J 與 2 3 5 6 7 是黑鍵，空白鍵踩延音踏板', keys: [...HAND.keys(), 'Space'] }, (dt, { keys, pressed, values: v }) => {
    live.t += dt; const out = [], ok = open(v); if (ok && [...pressed].some((k) => HAND.has(k))) out.push({ kind: 'stop' }); const foot = keys.has('Space') ? 1 : 0; live.pedal = clamp(live.pedal + (foot > live.pedal ? 1 : -1) * dt / 0.07, 0, 1); const up1 = live.pedal > 0.4 || v.Sustain > 0.4;
    for (const k of ok ? pressed : []) { const n = HAND.get(k); if (!n) continue; live.on.set(n, { t: live.t, off: null, mute: null, k }); for (const q of ring(n, HIT, 0.75, 0.6)) out.push({ ...q, at: q.t }); }
    const st = v.Sostenuto > 0.5; if (st && !live.keep) live.keep = new Set([...live.on].filter(([, k]) => k.off === null).map(([n]) => n)); if (!st) live.keep = null;
    for (const [n, k] of live.on) { if (k.off === null && !(keys.has(k.k) && ok)) k.off = max(live.t, k.t + 0.09); if (k.off !== null && live.t > k.off && k.mute === null && !up1 && !live.keep?.has(n) && n <= LAST_DAMPER) k.mute = live.t; if (k.off !== null && live.t > k.off + 0.4 && (k.mute !== null || live.t > k.t + 6)) live.on.delete(n); }
    return out;
  });
  m.T = { setNote }; return m;
}
