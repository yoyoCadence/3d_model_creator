// Puts the balls, the screw, the switch, the beam and the bars where they belong: from the table while the motion Run plays (so the time slider
// can go both ways), from the same physics running live as soon as a hand touches the crank, the gate or the lever, or when Run is stopped.
import * as K from '../../kit/index.js';
import { Machine, H, FPS, record } from './machine.js';
import { D, tracks } from './sheet.js';

const { THREE, TAU, RAD, clamp } = K, TEETH = 16, RING = 1.6; // teeth of the ratchet; how long a bar is seen to shiver
export { TEETH };

/** n: { balls[12], turners[], rocker, beam, bars[8], pawl, pin, lever } are the groups to move. */
export function drive(m, n) {
  const R = record(D, tracks, D.start), N = R.n + 1, half = R.half, q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), per = 1 / D.beat, wrap = (t) => ((t % R.round) + R.round) % R.round;
  const barY = n.bars.map((b) => b.position.y), pinY = n.pin.position.y, hands = { lever: 0, gate: 0 };

  // ---------------------------------------------------------------- posing
  /** The parts that follow from the angle of the crank alone: screw, crank, ratchet wheel, and the pawl that climbs over its teeth. */
  function turned(phi) { for (const o of n.turners) o.rotation.y = -TAU * phi; const u = 1 - ((-TEETH * phi) % 1 + 1) % 1; n.pawl.rotation.y = 0.2 * (u < 0.9 ? u / 0.9 : (1 - u) * 10); }
  /** A bar that has been struck shivers on its felts and is still again after a second and a half. */
  const shiver = (i, y) => { n.bars[i].position.y = barY[i] + y; n.bars[i].rotation.z = y * 0.02; };
  const wave = (age, v) => (age < 0 || age > RING ? 0 : -0.95 * v * Math.exp(-age * 5.5) * Math.cos(TAU * 13 * age) * (1 - age / RING));
  function fromTable(t) {
    t = wrap(t); const x = t * FPS;
    n.balls.forEach((o, k) => { const j = k % half, y = (k < half ? x : x + R.n / 2) % R.n, i = Math.floor(y), f = y - i, a = (j * N + i) * 3, b = (j * N + i) * 4, P = R.pos, Q = R.rot; o.position.set(P[a] + (P[a + 3] - P[a]) * f, P[a + 1] + (P[a + 4] - P[a + 1]) * f, P[a + 2] + (P[a + 5] - P[a + 2]) * f); o.quaternion.copy(q0.fromArray(Q, b)).slerp(q1.fromArray(Q, b + 4), f); });
    const i = Math.floor(x), f = x - i, at = (A) => A[i] + (A[Math.min(R.n, i + 1)] - A[i]) * f; n.rocker.rotation.z = at(R.psi); n.beam.rotation.z = at(R.tau); turned(R.phi + t * per);
    const sum = barY.map(() => 0); for (const h of R.hits) sum[h.bar] += wave(wrap(t - h.t), h.v); sum.forEach((y, k) => shiver(k, y));
  }
  function fromLive() { live.balls.forEach((b, k) => { n.balls[k].position.set(...b.p); n.balls[k].quaternion.set(...b.q); }); n.rocker.rotation.z = live.psi; n.beam.rotation.z = live.tau; turned(live.phi + slip); struck.forEach((s, k) => shiver(k, wave(clock - s.t, s.v))); }

  // ---------------------------------------------------------------- the live machine
  let live = null, clock = 0, spare = 0, todo = 0, slip = 0, hand = 0, tableAt = 0, handAt = 0, playing = false, ticked = false, frozen = true; const struck = barY.map(() => ({ t: -9, v: 0 }));
  /** Continue as a simulation from exactly what is on the stage now. */
  function takeOver() {
    const t = wrap(tableAt), k = Math.floor(t * 4 + 1e-6); live = new Machine(D, tracks).load(R.saves[Math.min(k, R.saves.length - 1)]); live.run(Math.round((t - k / 4) / H), H * per); live.balls.forEach((b, i) => { b.q = n.balls[i].quaternion.toArray(); });
    live.ring = (i, v) => { struck[i] = { t: clock, v: clamp(v / 750, 0.15, 0.9) }; }; live.log = []; spare = 0; struck.forEach((s) => { s.t = -9; });
  }
  m.play({ zh: '→ 鍵按住：用手搖曲柄', keys: ['ArrowRight'] }, (dt, { keys, values }) => {
    ticked = true; const out = [], lever = [0, -1, 1][Math.round(values.Lever ?? 0) % 3], gate = (values.Gate ?? 0) > 0.5 ? 1 : 0, by = (values.Hand ?? 0) - hand; hand = values.Hand ?? 0; clock += dt;
    if (by > 0) todo = Math.min(5, todo + by); else if (by < 0 && slip === 0) { slip = -1e-6; out.push({ kind: 'clack', gain: 0.5 }); } // backwards: the pawl holds after a few degrees
    if (slip < 0) { slip -= dt * 0.12; if (slip < -0.022) slip = 0; }
    const key = keys.has('ArrowRight'), changed = lever !== hands.lever || gate !== hands.gate; hands.lever = lever; hands.gate = gate;
    if (!live && (todo > 0 || key || changed || (playing && (lever || gate)) || !frozen && !playing)) takeOver();
    if (!live) return out;
    let turn = playing ? per * dt : 0; if (key) turn += 0.6 * dt; if (todo > 0) { const k = Math.min(todo, 0.75 * dt); todo -= k; turn += k; } turn = Math.min(turn, 0.8 * dt);
    spare += dt; const steps = Math.floor(spare / H), before = Math.floor(live.phi * TEETH); spare -= steps * H; if (steps) { live.log.length = 0; live.run(steps, turn / steps, hands); out.push(...live.log); if (Math.floor(live.phi * TEETH) > before) out.push({ kind: 'click', gain: 0.07 }); }
    fromLive(); return out;
  });
  // The page poses the model once after every tick. A pose that comes without a tick is somebody moving the time slider: back to the table.
  const base = m.pose.bind(m); let last = 0;
  m.pose = (name, t = 0, run = 0) => {
    const run1 = name === 'Run', d = run1 ? t - last : 0; if (run1) last = t; if (!ticked) { if (run1 && d !== 0) { live = null; todo = 0; frozen = true; handAt = hand; } playing = false; } else { const go = run1 && d > 0; if (go) frozen = false; playing = go; } ticked = false; // stopped: the balls roll on by themselves
    if (run1) tableAt = t; base(name, t, run); if (live) { fromLive(); }
  };

  const ticks = Array.from({ length: Math.round(R.round * per * TEETH) }, (_, i) => ({ t: ((i + 1 - (R.phi * TEETH) % 1) / TEETH) * D.beat, kind: 'click', gain: 0.07 })), sounds = [...R.sounds.map(({ t, kind, gain, f }) => ({ t, kind, gain, f })), ...ticks].sort((a, b) => a.t - b.t);
  m.motion('Run', { zh: '轉動曲柄', period: R.round, loop: true, fps: 60, trigger: ['Crank', 'Ratchet', 'Screw'], sounds: () => (live ? [] : sounds), hint: '每轉一圈送上一顆，左一顆、右一顆' }, (t) => fromTable(t));
  m.control('Hand', { zh: '用手搖一圈', part: ['CrankKnob'], kind: 'step', time: 1.6, hint: '一圈，一顆。想連續搖就按住 → 鍵' }, (v) => { if (!live && v !== handAt) fromTable(tableAt + (v - handAt) * D.beat); });
  m.control('Gate', { zh: '擋珠銷', part: ['GatePin'], time: 0.35, names: ['放下', '拉起'], sound: 'click', sound2: 'clack', hint: '銷子放下，鋼珠在後面排隊，升降機空轉' }, (v) => { n.pin.position.y = pinY - D.gate.up * v; });
  m.control('Lever', { zh: '岔口撥桿：自動、全左、全右', part: ['Lever'], kind: 'step', steps: 2, time: 0.3, sound: 'click', hint: '自動、全走左邊、全走右邊，一按換一種' }, (v) => { n.lever.rotation.z = (v <= 1 ? -v : -1 + (v - 1) * 2) * 26 * RAD; });
  fromTable(0); return R;
}
