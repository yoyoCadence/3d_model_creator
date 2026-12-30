// What moves and what may be worked. hand = where the visitor left every control, S = the running simulation, film = a scripted motion on top.
// pose() is the only place that writes node transforms; controls and motions just change what it reads, so their order does not matter.
import * as K from '../../kit/index.js';
import { D, shellY, ringTop } from './sheet.js';
import * as F from './physics.js';
const { clamp, lerp, smooth, TAU, RAD } = K, { P, ATM } = F, Y = D.y0;
const ease = (a, b, x) => smooth(a, b, x), g = (pa) => Math.max(0, pa - ATM);
export const NOTCH = 2, FLAT = 1 / 6; // one press turns the ring two notches, the bolt one flat of its hexagon
export const notchOf = (v) => clamp(P.ring - NOTCH * v, 1, P.notches), turnsOf = (v) => clamp(v * FLAT, -2, 2);

/** Which hand operations are possible: v = controls, p = vessel pressure bar(g), set = pressure at which it would pop now. '' means yes, otherwise the reason. Used by the page and by check.mjs. */
export const RULES = {
  Lever: (v, p, set) => (v.Cap ? '帽拆下來了，揚桿碰不到螺帽' : v.Gag ? '試驗夾壓著閥桿，拉揚桿會把閥桿壓彎' : p < P.mayLift * set ? `現在只有設定壓力的 ${Math.round(p / set * 100)} %（要 ${P.mayLift * 100} % 以上）：硬拉要 ${Math.round(F.handForce(p, turnsOf(v.Bolt ?? 0)))} N，會傷閥座和閥桿` : ''),
  Gag: (v) => (v.Cap ? '要先把帽裝回去，試驗夾是鎖在帽頂的' : v.Lever ? '先放開揚桿' : ''),
  Seal: (v) => (v.Seal < 0.5 ? '' : v.Cap ? '帽還沒裝回去' : v.Lock ? '鎖緊螺帽沒鎖緊，不可以加鉛封' : v.Pin ? '環銷還沒裝回去' : v.Gag ? '試驗夾還在，不可以加鉛封' : ''),
  Cap: (v) => (v.Seal < 0.5 ? '帽上有鉛封：先剪開' : v.Gag ? '先拆下試驗夾' : v.Lever ? '先放開揚桿' : ''),
  Lock: (v) => (v.Cap < 0.5 ? '鎖緊螺帽在帽裡面：先拆帽' : ''),
  Bolt: (v) => (v.Cap < 0.5 ? '調整螺栓在帽裡面：先拆帽' : v.Lock < 0.5 ? '先鬆開鎖緊螺帽' : ''),
  Pin: (v, p, set) => (v.Seal < 0.5 ? '環銷也有鉛封：先剪開' : p > 0.9 * set ? '先把壓力降到設定值的 90 % 以下：手伸過去時閥可能突然起跳' : ''),
  Ring: (v, p, set) => (v.Pin < 0.5 ? '環銷卡在齒槽裡，環轉不動：先拆環銷' : p > 0.9 * set ? '先把壓力降到設定值的 90 % 以下，轉環時閥可能突然起跳' : ''),
};

export function rig(m, N) {
  const names = ['Feed', 'Bleed', 'Lever', 'Gag', 'Seal', 'Cap', 'Lock', 'Bolt', 'Pin', 'Ring', 'Back', 'Tear'], zero = () => Object.fromEntries(names.map((k) => [k, 0]));
  let hand = zero(), film = null, age = 99, drift = 0, clock = 0, key = '', hissAt = 0, last = null, shown = null, refused = -9; const S = F.newState(), L0 = D.springTop - D.spring0, blen = D.bellows.y1 - D.bellows.y0;
  const popMemo = new Map(), popNow = (s) => { const k = [s.turns.toFixed(4), s.notch, s.back.toFixed(1), s.bellows].join(); if (!popMemo.has(k)) popMemo.set(k, F.popAt(s.turns, s.notch, s)); return popMemo.get(k); };
  const put = (o, x, y, z) => o.position.set(x, y, z), needle = (o, q) => { o.rotation.z = (135 - 270 * clamp(q, -0.02, 1.04)) * RAD; };

  // ---------------------------------------------------------------- pose
  const GAG = { p: [0, shellY(30) + 12, 88], tag: [-46, shellY(46) + 1.8, 121] }, PLUG = [26, shellY(26) + 10.4, 122];
  /** From a to b over a point high in front, so that nothing passes through the valve. */
  const carry = (a, b, t) => [0, 1, 2].map((k) => lerp(a[k], b[k], t) + (k === 2 ? 70 : k === 1 ? 26 : 0) * Math.sin(Math.PI * t));
  function pose() {
    let h = hand, s = S; if (film) ({ h = hand, s = S } = film(hand)); const x = clamp(s.x, 0, P.lift + 0.1), turns = s.turns, top = -turns * P.boltPitch;
    for (const [o, y] of [[N.disc, 0], [N.clip, 0], [N.holder, 0], [N.tail, 0], [N.spindle, 0], [N.low, 0], [N.release, 0]]) o.position.y = Y + y + x;
    N.bellows.scale.y = (blen - x) / blen; N.tear.scale.setScalar(Math.max(0.001, h.Tear)); N.tear.position.y = Y + 163 + x * 0.5;
    N.spring.position.y = Y + D.spring0 + x; N.spring.scale.y = (L0 + top - x) / L0; N.up.position.y = N.bolt.position.y = Y + D.springTop + top; N.bolt.rotation.y = -turns * TAU;
    N.lockNut.rotation.y = h.Lock * TAU * 1.5; N.lockNut.position.y = Y + D.lock.y[0] + h.Lock * 2.3;
    N.ring.position.y = Y + ringTop(s.notch); N.ring.rotation.y = -(s.notch - P.ring) / P.notches * TAU;
    { const q = ease(0.15, 1, h.Pin); N.ringPin.position.x = -D.body.pin.x - 52 * q; N.ringPin.rotation.x = 9 * TAU * h.Pin * 0.5; }
    // cap: screws out, lever swung back so that the fork clears the nut, lift, aside
    const a = ease(0, 0.22, h.Cap), b = ease(0.12, 0.4, h.Cap), up = ease(0.35, 0.75, h.Cap), aside = ease(0.68, 1, h.Cap), dx = 118 * aside, dy = 122 * up - 74 * aside;
    for (const [o, x0, y0, z0] of [[N.cap, 0, 0, 0], [N.capScrews, 0, 12 * a, 0], [N.shaft, 0, D.shaft.y, D.shaft.z], [N.lever, 0, D.shaft.y, D.shaft.z], [N.gland, 0, D.shaft.y, D.shaft.z]]) put(o, x0 + dx, Y + y0 + dy, z0);
    N.shaft.rotation.x = N.lever.rotation.x = (-P.turn * clamp(h.Lever) + 86 * b) * RAD;
    { const q = ease(0, 0.2, h.Gag), t = ease(0.16, 0.5, h.Gag), from = [0, Y + 524 + 26 * q, 0], p = carry(from, PLUG, t); if (h.Gag > 0) { put(N.plug, ...p); N.plug.rotation.set(Math.PI * t, 5 * TAU * q, 0); } else { put(N.plug, dx, Y + 524 + dy, 0); N.plug.rotation.set(0, 0, 0); } }
    { const t = ease(0.4, 0.82, h.Gag), q = ease(0.8, 1, h.Gag), p = carry(GAG.p, [0, Y + 531, 0], t); put(N.gag, p[0], p[1] - 34 * q, p[2]); N.gag.rotation.set(0, -5 * TAU * q, 90 * (1 - t) * RAD); const c = carry(GAG.tag, [0, Y + 546, 32], t); put(N.tag, c[0], c[1] - 34 * q, c[2]); N.tag.rotation.set(lerp(-90, -39.5, t) * RAD, 0, 0); }
    for (const [o, d] of [[N.seal, [26, -30, 46]], [N.sealPin, [-40, -30, 40]]]) { const v = h.Seal; put(o, d[0] * v, Y + d[1] * v * v, d[2] * v); o.scale.setScalar(Math.max(0.001, 1 - v * v)); }
    N.wheel.rotation.y = h.Feed * TAU * 2.25; N.wheel.position.y = D.feed.wheel + 5 * h.Feed; N.handle.rotation.z = h.Bleed * Math.PI / 2;
    needle(N.needle, g(s.p1a) / D.gauge.max); needle(N.needle2, g(s.pba) / D.back.max);
    const rated = F.RATED / 3600, blow = (j, f, k = 1) => { j.inner.scale.setScalar(f < 0.002 ? 0.001 : (0.3 + 0.7 * Math.sqrt(clamp(f, 0, 1.2))) * k); j.streaks.forEach((q, i) => { if (f < 0.002) { q.position.y = 0; q.scale.y = j.L; return; } const u = ((film ? film.t ?? clock : clock) * 3.1 + i * 0.37) % 1; q.position.y = j.L * 0.75 * u; q.scale.y = j.L * Math.sin(Math.PI * Math.min(1, u + 0.12)); }); };
    blow(N.jets.out, s.W / rated); blow(N.jets.vent, h.Tear > 0.5 ? clamp((s.pba - ATM) / 2) : 0); blow(N.jets.bleed, h.Bleed * clamp(g(s.p1a) / 8));
    shown = { s, h }; screen(s, h);
  }

  // ---------------------------------------------------------------- read-out
  const say = (s, h, set) => {
    const p = g(s.p1a), ph = F.phase(s);
    if (h.Gag > 0.9) return p > P.set * 1.1 ? ['容器超壓，閥被夾住！', '#ff5a48', '馬上關進氣、開洩壓，再拆試驗夾'] : ['試驗夾裝著：閥打不開', '#ff8a5c', '試驗完一定要拆下，掛回紅牌'];
    if (clock - refused < 4 && p < P.mayLift * set) return ['壓力太低，不可拉揚桿', '#ff8a5c', `現在是設定值的 ${Math.round(p / set * 100)} %，要 ${P.mayLift * 100} % 以上`];
    if (h.Lever > 0.3 && s.x > 0.3) return ['揚桿拉開', '#ffd166', `手的拉力約 ${Math.round(s.hand)} N，放手就回座`];
    if (ph === 'full' || ph === 'open') return [ph === 'full' ? '全揚程' : '起跳，排放中', '#ffd166', `額定排放量的 ${Math.round(s.W * 3600 / F.RATED * 100)} %，${p >= set ? `超壓 ${((p / set - 1) * 100).toFixed(0)} %` : '要降到回座壓力才關'}`];
    if (ph === 'simmer') return ['微漏（前洩）', '#9fd3ff', `已到起跳壓力的 ${Math.round(p / set * 100)} %，閥座開始鬆`];
    if (h.Tear > 0.5) return ['波紋管破裂', '#ff8a5c', s.back > 1 ? '背壓壓在閥盤上方，起跳壓力變高了' : '閥帽排氣孔冒氣就是警訊'];
    if (h.Cap > 0.05 || h.Lock > 0.5 || h.Pin > 0.5) return ['調整中', '#9fd3ff', h.Lock > 0.5 && h.Cap < 0.05 ? '鎖緊螺帽是鬆的：每跳一次，設定會跑掉' : h.Pin > 0.5 ? `環在接觸點下 ${s.notch} 齒` : `螺栓 ${turns3(s.turns)} 圈　起跳壓力 ${set.toFixed(2)} bar`];
    if (h.Seal > 0.5) return ['沒有鉛封：不算完成', '#ff8a5c', '檢查設定值，再加鉛封'];
    if (Math.abs(set - P.set) > 0.03 * P.set) return ['設定值和銘牌不符', '#ff8a5c', `銘牌寫 ${P.set.toFixed(1)} bar，容差 ±3 %`];
    return ['關閉，待命', '#8fe3b4', s.lastShut ? `上次 ${s.lastPop.toFixed(2)} 起跳，${s.lastShut.toFixed(2)} 回座（差 ${(100 * (1 - s.lastShut / s.lastPop)).toFixed(1)} %）` : `運轉壓力是設定值的 ${Math.round(p / set * 100)} %`];
  }, turns3 = (t) => `${t > 0.004 ? '+' : t < -0.004 ? '−' : ''}${Math.abs(t).toFixed(2)}`;
  /** The same words as the board, for the line the page writes over the stage: readable on a phone. U+2060 and U+00A0 keep label, number and unit on one line. */
  const tell = () => { const { s, h } = shown, set = popNow(s), [state, col, more] = say(s, h, set), item = (zh, v, u) => `${[...zh].join('\u2060')}\u00a0${v}\u00a0${u}`, x = Math.max(0, s.x); return { kind: 'tell', tone: { '#8fe3b4': 'ok', '#ff5a48': 'bad' }[col] ?? 'warn', text: `${state}\n${[item('容器', g(s.p1a).toFixed(2), 'bar'), item('起跳', set.toFixed(2), 'bar'), item('揚程', x < 0.0035 ? '0' : x < 0.1 ? x.toFixed(3) : x.toFixed(1), 'mm'), item('排放', Math.round(s.W * 360) * 10, 'kg/h')].join('　')}\n${more}` }; };
  function screen(s, h) {
    const set = popNow(s), p = g(s.p1a), x = clamp(s.x, 0, 99), up = Math.max(0, F.gasForce(s.p2a, s.pba, Math.max(0, x), s.notch)), down = F.preload(s.turns) + F.RATE * x, [a, col, b] = say(s, h, set), k = [p.toFixed(2), set.toFixed(2), x.toFixed(x < 0.1 ? 3 : 1), Math.round(s.W * 360), g(s.pba).toFixed(1), Math.round(up / 4), Math.round(down / 4), a, b, h.Seal > 0.5].join(); if (k === key) return; key = k;
    const c = N.screenCv.getContext('2d'), W = N.screenCv.width, H = N.screenCv.height, font = (w, z) => { c.font = `${w} ${z}px "Noto Sans TC", "Noto Sans CJK TC", "Microsoft JhengHei", Arial, sans-serif`; }, text = (t, X, Yy, z, color = '#cfe6df', al = 'left', w = 600) => { font(w, z); c.fillStyle = color; c.textAlign = al; c.fillText(t, X, Yy); };
    c.fillStyle = '#0c1614'; c.fillRect(0, 0, W, H); c.textBaseline = 'alphabetic'; text('PSV-101', 40, 66, 44, '#7fb3a4'); text(h.Seal > 0.5 ? '未加鉛封' : '已加鉛封', W - 40, 66, 40, h.Seal > 0.5 ? '#ff8a5c' : '#7fb3a4', 'right');
    text('容器壓力 bar(g)', 40, 128, 38, '#86a89f'); text(p.toFixed(2), 40, 246, 124, p > P.set * 1.105 ? '#ff5a48' : '#effff8', 'left', 700); text('現在會在這裡起跳', 560, 128, 38, '#86a89f'); text(set.toFixed(2), 560, 246, 124, '#ffd166', 'left', 700);
    const cell = (X, zh, val, u) => { text(zh, X, 322, 36, '#86a89f'); text(val, X + 82, 322, 50, '#effff8', 'left', 700); const w = c.measureText(val).width; text(u, X + 94 + w, 322, 34, '#86a89f'); };
    cell(40, '揚程', x < 0.0035 ? '0' : x < 0.1 ? x.toFixed(3) : x.toFixed(1), 'mm'); cell(390, '排放', String(Math.round(s.W * 360) * 10), 'kg/h'); cell(780, '背壓', g(s.pba).toFixed(1), 'bar');
    const bar = (Yy, zh, val, color) => { text(zh, 40, Yy + 36, 38, '#86a89f'); c.fillStyle = '#1b2b27'; c.fillRect(250, Yy, 560, 46); c.fillStyle = color; c.fillRect(250, Yy, 560 * clamp(val / 1800), 46); text(`${Math.round(val)} N`, W - 40, Yy + 40, 46, '#effff8', 'right', 700); };
    bar(372, '氣體往上', up, '#58a6e8'); bar(432, '彈簧往下', down, '#efc13a'); c.fillStyle = col; c.fillRect(0, 520, 16, H - 520); c.fillStyle = '#12211d'; c.fillRect(16, 520, W, H - 520); text(a, 48, 610, 76, col, 'left', 700); text(b, 48, 698, 44, '#cfe6df'); N.screenTex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- controls
  /** Without the running simulation (pictures, GLB) the hands alone decide: bolt, ring, back pressure, and the lever carries the disc as high as its fork reaches. */
  const still = () => { Object.assign(S, { turns: turnsOf(hand.Bolt), notch: notchOf(hand.Ring), back: 3 * hand.Back, bellows: hand.Tear > 0.5 ? 0 : 1, x: Math.max(0, hand.Cap > 0.01 ? 0 : F.forkRise(hand.Lever)) }); S.W = F.flow(S.p2a, S.x); S.pba = F.bodyA(S.W, S.back); S.hand = S.x > 0 ? F.handForce(g(S.p1a), S.turns) + F.RATE * S.x * P.fork / P.hand : 0; };
  const ctl = (name, o) => {
    let seen = zero(); const why = () => RULES[name](seen, g(S.p1a), popNow(S)); m.control(name, { ...(RULES[name] ? { when: (v) => { seen = { ...v }; return !why(); } } : {}), ...o }, (v) => { hand[name] = v; if (!S.live) still(); if (!S.live || name === 'Tear') pose(); }); // live, every control is called every frame: one pose at the end is enough
    if (RULES[name]) Object.defineProperty(m.controls[m.controls.length - 1], 'why', { get: () => { if (name === 'Lever') refused = clock; return why(); } }); // the reason depends on the pressure of the moment; the page asks for the lever's only when somebody pulls it
  };
  ctl('Feed', { zh: '進氣', part: ['Wheel', 'FeedValve'], kind: 'slide', time: 0.3, sound: 'whirr', hint: '開大進氣，看壓力上升、微漏、起跳；開小一點會一跳一停' });
  ctl('Bleed', { zh: '洩壓閥', part: ['BleedHandle', 'BleedValve'], time: 0.4, sound: 'click', names: ['開洩壓', '關洩壓'], hint: '手柄和管線平行＝開' });
  ctl('Lever', { zh: '拉揚桿', part: ['Lever', 'LiftShaft', 'Gland'], kind: 'press', time: 0.3, sound: 'clack', hint: '按住不放＝拉住；放手閥就回座' });
  ctl('Seal', { zh: '鉛封', part: ['Seal', 'SealPin'], time: 0.7, sound: 'snap', names: ['剪鉛封', '加鉛封'], hint: '重新加上鉛封，調整才算完成' });
  ctl('Cap', { zh: '帽', part: ['Cap', 'CapScrews'], time: 2.4, sound: 'ratchet', sound2: 'clack', names: ['拆帽', '裝帽'] });
  ctl('Lock', { zh: '鎖緊螺帽', part: 'LockNut', time: 0.8, sound: 'ratchet', names: ['鬆鎖帽', '鎖鎖帽'], hint: '真的做時用兩支扳手：一支固定螺栓' });
  ctl('Bolt', { zh: '調整螺栓', part: 'Bolt', kind: 'step', time: 0.5, sound: 'ratchet', hint: `一次轉六分之一圈，約 ${(F.PER_TURN * FLAT).toFixed(3)} bar；＋是順時針、壓力升高。真的做時夾住閥桿，別讓閥盤跟著轉` });
  ctl('Pin', { zh: '環銷', part: 'RingPin', time: 1, sound: 'ratchet', names: ['拆環銷', '裝環銷'] });
  ctl('Ring', { zh: '調整環', part: 'Ring', kind: 'step', time: 0.4, sound: 'click', hint: '＋把環升高 2 齒：回座壓差變大；－降低' });
  ctl('Gag', { zh: '試驗夾', part: ['Gag', 'Tag', 'Plug'], time: 2.4, sound: 'slide', sound2: 'thud', names: ['裝試驗夾', '拆試驗夾'], hint: '只有水壓試驗才用；裝著時閥不會開' });
  ctl('Back', { zh: '總管背壓', part: ['OutPipe', 'BackGauge'], time: 1.2, sound: 'slide', names: ['加背壓 3 bar', '背壓歸零'], hint: '假設排放總管裡有別的閥在排放' });
  ctl('Tear', { zh: '波紋管', part: ['Bellows', 'Tear', 'Vent'], time: 0.8, sound: 'snap', names: ['弄破波紋管', '換新波紋管'], hint: '破了以後再加背壓，比較起跳壓力' });

  // ---------------------------------------------------------------- scripted motions: the same simulation, run once and kept
  const calm = { when: (v) => !v.Cap && !v.Gag && !v.Lever && !v.Pin && !v.Lock && !v.Tear && !v.Back, why: '先復原：裝好帽、環銷、鎖帽，拆試驗夾，背壓歸零、換新波紋管' }, keepS = ({ x, p1a, p2a, pba, W, turns, notch, back, bellows, hand: hh, lastPop, lastShut }) => ({ x: Math.max(0, x), p1a, p2a, pba, W, turns, notch, back, bellows, hand: hh, lastPop, lastShut }), memo = new Map();
  const tableOf = (kind, h, make) => { const k = `${kind}|${h.Bolt}|${h.Ring}`; if (!memo.has(k)) memo.set(k, make(F.newState({ turns: turnsOf(h.Bolt), notch: notchOf(h.Ring) }))); return memo.get(k); };
  const at = (rows, u) => { const i = clamp(u, 0, rows.length - 1.001), k = Math.floor(i), a = rows[k], b = rows[k + 1], o = { ...a }; for (const q of ['x', 'p1a', 'p2a', 'pba', 'W', 'feed', 'bleed']) if (a[q] !== undefined) o[q] = lerp(a[q], b[q], i - k); return o; };
  const play = (fn, t) => { film = fn; film.t = t; age = 0; if (!S.live) pose(); };
  const T1 = 17;
  const relief = (h) => tableOf('relief', h, (s) => { // rise, simmer, pop, 10 % over, feed shut, reseat, back to the start
    const rows = [], ev = [], set = F.popAt(s.turns, s.notch); let stage = 0, f = 0, b = 0;
    for (let i = 0; i <= T1 * 60; i++) { const t = i / 60, p = g(s.p1a); if (stage === 0 && t > 0.6) stage = 1; if (stage === 1 && p > 0.955 * set) stage = 2; if (stage === 2 && s.open) stage = 3; if (stage === 3 && p > set * 1.1) stage = 4; if (stage === 4 && !s.open) stage = 5; if (stage === 5 && p < 8.02) stage = 6;
      const want = [0, 0.95, 0.42, 1, 0, 0, 0][stage]; f += clamp(want - f, -0.03, 0.03); b += clamp((stage === 5 ? 1 : 0) - b, -0.04, 0.04); s.feed = f; s.bleed = b; if (stage === 6) { s.p1a += (8 + ATM - s.p1a) * 0.12; } for (const e of F.step(s, 1 / 60)) ev.push({ t, e }); rows.push({ ...keepS(s), feed: f, bleed: b }); }
    const first = rows[0]; Object.assign(rows[rows.length - 1], { x: 0, W: 0, p1a: first.p1a, p2a: first.p2a, pba: first.pba, feed: 0, bleed: 0 }); rows.forEach((r, i) => { if (i < rows.length - 70) return; const q = (i - rows.length + 70) / 70; r.p1a = lerp(r.p1a, 8 + ATM, q); r.lastPop *= q < 1 ? 1 : 0; }); rows[0].p1a = 8 + ATM; rows[0].x = 0; rows[0].W = 0; return { rows, ev };
  });
  m.motion('Relief', { zh: '超壓起跳與回座', period: T1, loop: true, trigger: ['Gauge'], ...calm, hint: '開進氣：微漏 → 10 bar 起跳 → 超壓 10 % 全揚程 → 關進氣，約 9.2 bar 回座', sounds: () => relief(hand).ev.flatMap(({ t, e }) => (e === 'pop' ? [{ t, kind: 'pop', gain: 1.4 }, { t, kind: 'thud', gain: 1 }, ...K.range(26, (i) => ({ t: t + 0.05 + i * 0.24, kind: 'slide', gain: 1.5 }))] : [{ t, kind: 'clack', gain: 1 }])) }, (t) => play((h) => { const r = at(relief(h).rows, t * 60); return { s: r, h: { ...h, Feed: r.feed, Bleed: r.bleed } }; }, t));
  const SLOW = 40, pop = (h) => tableOf('pop', h, (s) => { const set = F.popAt(s.turns, s.notch); s.p1a = s.p2a = set - 0.012 + ATM; s.x = 0.01; s.feed = 0.6; let all = []; for (let i = 0; i < 1600; i++) { F.step(s, 0.0005); all.push({ ...keepS(s), feed: 0.6 }); } const k = all.findIndex((r) => r.x > 0.12); return { rows: all.slice(Math.max(0, k - 24), k + 170) }; });
  const T2 = 5.8; m.motion('PopSlow', { zh: `起跳慢動作（1/${SLOW}）`, period: T2, loop: false, ...calm, hint: `真的只要約 0.02 秒；這裡放慢 ${SLOW} 倍。看閥盤座唇緣一離開，縫裡的壓力就把它推上去`, sounds: [{ t: 0.55, kind: 'pop', gain: 1 }] }, (t) => play((h) => { const { rows } = pop(h), rest = F.newState({ turns: turnsOf(h.Bolt), notch: notchOf(h.Ring) }), k = ease(0, 0.4, t) * (1 - ease(T2 - 0.8, T2, t)), r = at(rows, (t - 0.4) / SLOW / 0.0005); const o = { ...rest, ...r }; for (const q of ['x', 'p1a', 'p2a', 'pba', 'W']) o[q] = lerp(rest[q], r[q], k); if (t < 0.4) o.x *= k; return { s: o, h: { ...h, Feed: 0.6 * k } }; }, t));
  const CH = 8, chat = (h) => tableOf('chatter', h, (s) => { const set = F.popAt(s.turns, s.notch); s.bad = 1; s.p1a = s.p2a = set - 0.05 + ATM; s.feed = 0.6; const all = []; for (let i = 0; i < 1400; i++) { F.step(s, 0.0005); all.push(keepS(s)); } const k = all.findIndex((r) => r.x > 0.12); return { rows: all.slice(Math.max(0, k - 40)) }; });
  const T3 = 4.6; m.motion('Chatter', { zh: `顫振慢動作（1/${CH}）`, period: T3, loop: false, ...calm, hint: '假設入口管又細又長：一開閥，閥前壓力掉得比回座壓差還多，閥立刻關上，再跳開，每秒十幾次', sounds: K.range(6, (i) => ({ t: 0.6 + i * 0.6, kind: 'thud', gain: 0.8 })) }, (t) => play((h) => { const { rows } = chat(h), rest = F.newState({ turns: turnsOf(h.Bolt), notch: notchOf(h.Ring) }), k = ease(0, 0.3, t) * (1 - ease(T3 - 0.5, T3, t)), r = at(rows, (t - 0.3) / CH / 0.0005), o = { ...rest, ...r }; for (const q of ['x', 'p1a', 'p2a', 'pba', 'W']) o[q] = lerp(rest[q], r[q], k); return { s: o, h: { ...h, Feed: 0.6 * k } }; }, t));
  const T4 = 15.5; m.motion('SetAdjust', { zh: '設定壓力調整', period: T4, loop: false, trigger: ['Bolt', 'LockNut'], ...calm, hint: '剪鉛封、拆帽、鬆鎖帽、順時針半圈（＋0.19 bar）、轉回、鎖緊、裝帽、加鉛封', sounds: [{ t: 0.2, kind: 'snap' }, { t: 1, kind: 'ratchet' }, { t: 4, kind: 'ratchet' }, { t: 5.1, kind: 'ratchet' }, { t: 5.9, kind: 'ratchet' }, { t: 7.8, kind: 'ratchet' }, { t: 8.6, kind: 'ratchet' }, { t: 10, kind: 'ratchet' }, { t: 13.6, kind: 'clack' }, { t: 14.6, kind: 'snap' }] }, (t) => play((h) => {
    const w = (a, b, c, d) => ease(a, b, t) * (1 - ease(c, d, t)), turn = 3 * (ease(4.9, 5.4, t) + ease(5.4, 6.0, t) + ease(6.0, 6.6, t)) / 3 * (1 - (ease(7.6, 8.4, t) + ease(8.4, 9.2, t)) / 2), H = { ...h, Seal: Math.max(h.Seal, w(0.1, 0.8, 14.3, 15.2)), Cap: w(0.9, 3.6, 11, 13.8), Lock: w(3.9, 4.7, 9.6, 10.5), Bolt: h.Bolt + turn }; return { s: { ...S, x: 0, W: 0, turns: turnsOf(H.Bolt), notch: notchOf(h.Ring) }, h: H };
  }, t));
  { const reset = m.reset.bind(m); m.reset = (...a) => { reset(...a); film = null; hand = zero(); }; } // the page calls this every frame: nothing that must last belongs here

  // ---------------------------------------------------------------- live
  m.play({ zh: '壓力、起跳、回座全部即時計算：開進氣就會自己發生', keys: [] }, (dt, { values: v }) => {
    const out = [], now = names.map((k) => v[k]); age++; clock += dt; for (const c of m.controls) c.used = true;
    if (age < 4 && last && now.some((q, i) => Math.abs(q - last[i]) > 1e-4)) { out.push({ kind: 'stop' }); age = 99; } last = now; if (age < 4) return [...out, tell()]; film = null; S.live = true;
    Object.assign(S, { feed: v.Feed, bleed: v.Bleed, lever: v.Cap > 0.01 ? 0 : v.Lever, gag: v.Gag > 0.92 ? 1 : 0, back: 3 * v.Back, bellows: v.Tear > 0.5 ? 0 : 1, lock: v.Lock > 0.5 ? 0 : 1, notch: notchOf(v.Ring), turns: turnsOf(v.Bolt) + drift });
    if (v.Lock < 0.5 && Math.abs(v.Bolt - Math.round(v.Bolt)) < 1e-3 && v.Seal < 0.5 && drift && v.Cap > 0.99) drift = 0;
    const base = turnsOf(v.Bolt); for (const e of F.step(S, dt)) out.push(...(e === 'pop' ? [{ kind: 'pop', gain: 1.4 }, { kind: 'thud', gain: 1.1 }] : [{ kind: 'clack', gain: 1 }, { kind: 'thud', gain: 0.5 }])); drift = clamp(S.turns - base, -0.6, 0);
    hissAt -= dt; const f = Math.max(S.W / (F.RATED / 3600), v.Bleed * 0.12 * clamp(g(S.p1a) / 4), v.Tear > 0.5 ? 0.1 * clamp(S.pba - ATM) : 0); if (hissAt <= 0 && f > 0.004) { hissAt = 0.2; out.push({ kind: 'slide', gain: 0.15 + 1.6 * Math.sqrt(f) }); }
    hand = Object.fromEntries(names.map((k) => [k, v[k]])); pose(); return [...out, tell()];
  });
  pose();
}
