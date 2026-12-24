// How the cube moves: a pose is always computed from (exact state, the turn under way, lift, yaw). Two ways in:
//   table  motions and controls as pure functions of time and values, for pictures and the GLB
//   live   on the page: a queue. Controls only report "face F has gone up by one"; the queue does the turns one after another, so the order of
//          clicks and keys is the order of turns, and a motion always starts from the cube as it stands at that moment.
import { solved, turn, apply, isSolved, scramble, solve, FACES } from './twist.js';
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }, clamp = (x) => Math.min(1, Math.max(0, x));
export const LIFT = 16, LOW = new Set(['D', 'L', 'B']); // the three faces that meet in the corner the cube stands on
/** Angle of a turn, 0..1 -> 0..1: quick start, 3 degrees too far, back into the detent. */
export const swing = (u) => (u < 0.7 ? 1.035 * smooth(u / 0.7) : 1.035 - 0.035 * smooth((u - 0.7) / 0.3));
const degrees = (k) => (k === 3 ? -90 : k * 90), down = (u) => (u >= 1 ? 0 : u < 0.72 ? 1 - smooth(u / 0.72) : 0.05 * Math.sin((u - 0.72) / 0.28 * Math.PI)); // sets down, one small bounce

/** moves with their own times, and the exact state before each of them. */
function timeline(start, moves, { settle, period, yaw }) {
  const states = [start]; for (const m of moves) states.push(turn(states.at(-1), m.mv)); const last = moves.at(-1)?.t1 ?? 0.45;
  return { start, moves, states, end: states.at(-1), period, first: moves.find((m) => !m.quick)?.t0 ?? 0.45, last,
    at(t) { const i = moves.findIndex((m) => t < m.t1), m = moves[i]; return { state: i < 0 ? this.end : states[i], turning: m && t > m.t0 ? { f: m.mv[0], a: swing((t - m.t0) / (m.t1 - m.t0)) * degrees(m.mv[1]) } : null, lift: LIFT * (t < last + 0.1 ? smooth(t / 0.4) : down((t - last - 0.1) / settle)), yaw: yaw(t, last) }; },
    /** where the cube stands if a hand interrupts at t: the turn under way is finished */
    left(t) { const i = moves.findIndex((m) => t <= m.t0); return i < 0 ? this.end : states[i]; } };
}
const run = (list, t0, slot, quick) => list.map((mv, i) => ({ mv, t0: t0 + i * slot, t1: t0 + (i + 1) * slot, quick }));
export const SCRAMBLE = 4.2, SOLVE = 6.8;
export const scrambleLine = (start, moves) => timeline(start, run(moves, 0.45, 0.15), { settle: 0.5, period: SCRAMBLE, yaw: (t, end) => 24 * Math.sin(Math.PI * 2 * smooth((t - 0.2) / (end - 0.2))) });
/** warm: a few quick turns first, when somebody asks to solve a cube that is already solved. */
export function solveLine(start, answer, warm = []) { const t0 = 0.45 + warm.length * 0.1; return timeline(start, [...run(warm, 0.45, 0.1, true), ...run(answer, t0, Math.min(0.25, (5.95 - t0) / Math.max(1, answer.length)))], { settle: 0.5, period: SOLVE, yaw: (t, end) => 360 * smooth((t - 0.25) / (end - 0.15)) }); }

// ------------------------------------------------------------------ taking it apart: caps, screws, seats, edges, corners. No piece ever has to bend.
export const APART = 10.4; const OUT = 5.4, HOLD = 6.3;
/** Offsets in mm outward for every kind of piece at time t, i = place in the queue of its kind; screw: turns undone. */
export function apartAt(t) {
  const u = t <= OUT ? t : t < HOLD ? OUT : OUT * (APART - t) / (APART - HOLD), go = (t0, d) => smooth((u - t0) / d);
  return { lift: 22 * smooth(u / 0.55), cap: (i) => 46 * go(0.5 + i * 0.07, 0.4), screw: (i) => 7 * clamp((u - 1.2 - i * 0.08) / 0.85) + 35 * go(2.0 + i * 0.08, 0.4), turns: (i) => 9 * clamp((u - 1.2 - i * 0.08) / 0.85), seat: (i) => 20 * go(2.75 + i * 0.07, 0.42), edge: (i) => 24 * go(3.25 + i * 0.07, 0.45), corner: (i) => 30 * go(4.3 + i * 0.07, 0.5) };
}
const back = (u) => APART - u * (APART - HOLD) / OUT;
export const apartSounds = [...[0, 1, 2, 3, 4, 5].flatMap((i) => [{ t: 0.52 + i * 0.07, kind: 'pop', gain: 0.35 }, { t: back(0.52 + i * 0.07), kind: 'snap', gain: 0.6 }]), { t: 1.2, kind: 'ratchet', gain: 0.35 }, { t: 1.5, kind: 'ratchet', gain: 0.35 }, { t: 1.8, kind: 'ratchet', gain: 0.35 }, { t: back(2), kind: 'ratchet', gain: 0.35 }, { t: back(1.6), kind: 'ratchet', gain: 0.35 }, ...Array.from({ length: 12 }, (_, i) => [{ t: 3.27 + i * 0.07, kind: 'click', gain: 0.35 }, { t: back(3.27 + i * 0.07), kind: 'click', gain: 0.6 }]).flat(), ...Array.from({ length: 8 }, (_, i) => [{ t: 4.32 + i * 0.07, kind: 'click', gain: 0.3 }, { t: back(4.32 + i * 0.07), kind: 'click', gain: 0.6 }]).flat(), { t: APART - 0.12, kind: 'thud', gain: 0.4 }];

/** show(view) poses the nodes; clock(seconds, lamp) draws the timer. rand: seeded. runs: number of prepared scrambles. */
export function createPlay({ show, clock, rand, runs }) {
  const mix = Array.from({ length: runs }, () => scramble(rand, 20)), warm = scramble(rand, 10);
  const table = { Scramble: mix.map((s) => scrambleLine(solved(), s)) }; table.Solve = table.Scramble.map((l) => solveLine(l.end, solve(l.end, { good: 21 })));
  const S = { live: false, state: solved(), queue: [], cur: null, lift: 0, idle: 9, act: null, noise: [], seen: Object.fromEntries(FACES.map((f) => [f, 0])), base: null, view: null, time: 0, going: false, ready: false, armed: 0, held: false, turns: 0, same: 0, pageT: -1 };
  const rest = table.Solve[0].last - table.Solve[0].first; // what the timer shows before anything has happened: the time of the first prepared solve

  // -------------------------------------------------------------- tables
  const still = (state, lift = 0) => ({ state, turning: null, lift, yaw: 0 });
  function tableMotion(name, t, r) {
    if (name === 'Apart') { S.base = solved(); show({ ...still(S.base), apart: apartAt(t) }); clock(rest); return; }
    const l = table[name][r]; S.base = l.end; show(l.at(t)); clock(name === 'Solve' ? Math.min(l.last, Math.max(l.first, t)) - l.first : 0);
  }
  /** All controls at once: whole turns first, face by face, then the one that is only part of the way. */
  function tableValues(values) {
    if (!FACES.some((f) => values[f])) return; // the kit goes on calling a control that was once used, after the motion; at 0 it has nothing to say
    let state = S.base ?? solved(), part = null; for (const f of FACES) { const v = values[f] ?? 0, n = Math.floor(v + 1e-6), e = v - n; if (n % 4) state = turn(state, [f, (n % 4 + 4) % 4]); if (e > 1e-5) part = [f, e]; }
    if (!part) return show(still(state)); const [f, e] = part, low = LOW.has(f);
    show({ state, turning: { f, a: 90 * swing(low ? clamp((e - 0.25) / 0.5) : e) }, lift: low ? LIFT * (e < 0.5 ? smooth(e / 0.25) : down((e - 0.75) / 0.25)) : 0, yaw: 0 });
  }

  // -------------------------------------------------------------- live
  const interrupt = () => { const a = S.act; if (a && !a.done && !a.over) { S.state = a.line ? a.line.left(a.t) : S.state; S.lift = a.lift ?? 0; S.idle = 0; } if (a) a.over = true; };
  function begin(name, r) {
    interrupt(); S.cur = null; S.queue.length = 0; let line = null;
    if (name === 'Scramble') { line = scrambleLine(S.state, mix[r]); S.time = 0; S.going = false; }
    if (name === 'Solve') { const w = isSolved(S.state) ? warm : [], from = apply(S.state, w); line = solveLine(S.state, solve(from, { good: 21, effort: 150000 }), w); S.going = S.ready = false; }
    S.act = { name, r, line, t: 0, period: name === 'Scramble' ? SCRAMBLE : name === 'Solve' ? SOLVE : APART, done: false, over: false, turns: S.turns };
  }
  /** The page does not know that a hand has taken over, so its button first says stop and then carries on from the middle. Carrying on means: begin again from here, on a clock of our own. */
  const paused = () => S.same > 2;
  function liveMotion(name, t, r) {
    const resumed = paused() && t > S.pageT; S.same = t === S.pageT ? S.same + 1 : 0; S.pageT = t; if (resumed && S.act?.over && S.act.name === name) { begin(name, r); S.act.own = true; return; } if (S.act?.own && S.act.name === name && S.act.r === r && t >= 0.06) return;
    let a = S.act; const restart = t < 0.06; if (!a || a.name !== name || a.r !== r || (restart && (a.over || a.done))) { begin(name, r); a = S.act; a.t = t; } if (!a.over) advance(a, t);
  }
  function advance(a, t) {
    const name = a.name;
    if (a.line && t > a.t && t - a.t < 0.2) for (const m of a.line.moves) if (m.t0 >= a.t && m.t0 < t) S.noise.push({ kind: 'click', gain: 0.55 + 0.25 * rand() });
    if (a.done && t < a.period) { if (a.turns !== S.turns) return; a.done = false; if (a.line) S.state = a.line.start; } // the time slider was pulled back
    a.t = t; if (a.line && name === 'Solve') S.time = Math.min(a.line.last, Math.max(a.line.first, t)) - a.line.first;
    if (t >= a.period && !a.done) { a.done = true; if (a.line) S.state = a.line.end; S.lift = 0; S.ready = name === 'Scramble'; if (name !== 'Apart') S.noise.push({ kind: 'clack', gain: 0.4 }); }
  }
  /** Every frame on the page. Returns the sounds to make. */
  function tick(dt, { keys, pressed, values }) {
    S.live = true; const ask = [];
    for (const f of FACES) { const v = values[f] ?? 0; while (v - S.seen[f] > 0.08) { ask.push([f, 1]); S.seen[f]++; } while (S.seen[f] - v > 0.08) { ask.push([f, 3]); S.seen[f]--; } }
    const shift = keys.has('ShiftLeft') || keys.has('ShiftRight'); for (const f of FACES) if (pressed.has(`Key${f}`)) ask.push([f, shift ? 3 : 1]);
    if (ask.length) { if (S.act && !S.act.over && !S.act.done) S.noise.push({ kind: 'stop' }); interrupt(); S.queue.push(...ask); }
    const a = S.act; if (a?.own && !a.over && !a.done && (!paused() || S.pageT >= a.period)) advance(a, a.t + dt);
    timer(dt, (values.Timer ?? 0) > 0.5 || keys.has('Space'), (values.Reset ?? 0) > 0.5 || pressed.has('Escape')); free(dt); draw(); return S.noise.splice(0);
  }
  function free(dt) {
    if (S.act && !S.act.over && !S.act.done) return; const next = S.cur?.mv ?? S.queue[0], up = next ? S.lift > 0.5 || LOW.has(next[0]) || S.queue.some((q) => LOW.has(q[0])) : S.lift > 0 && S.idle < 0.6;
    const before = S.lift; S.lift += ((up ? LIFT : 0) - S.lift) * (1 - Math.exp(-dt * (up ? 26 : 11))); if (!up && S.lift < 0.25 && before > 0) { S.lift = 0; if (before >= 0.25) S.noise.push({ kind: 'clack', gain: 0.4 }); }
    if (!S.cur && S.queue.length && (!LOW.has(S.queue[0][0]) || S.lift > 12)) { S.cur = { mv: S.queue.shift(), t: 0 }; S.noise.push({ kind: 'snap', gain: 0.7 }); if (S.ready) { S.ready = false; S.time = 0; S.going = true; } }
    if (!S.cur) { S.idle += dt; return; } S.idle = 0; S.cur.t += dt / (S.queue.length > 2 ? 0.11 : 0.18);
    if (S.cur.t >= 1) { S.state = turn(S.state, S.cur.mv); S.cur = null; S.turns++; if (S.going && isSolved(S.state)) { S.going = false; S.noise.push({ kind: 'beep', f: 1320, gain: 0.8 }); } }
  }
  /** Like the real thing: hold until green, let go to start, slap to stop. */
  function timer(dt, held, reset) {
    if (reset) { S.going = false; S.time = 0; S.ready = false; }
    if (held && !S.held) { S.noise.push({ kind: 'thud', gain: 0.35 }); S.armed = S.going ? -1 : 0; S.going = false; } if (held && S.armed >= 0) S.armed += dt; if (!held && S.held && S.armed > 0.45) { S.time = 0; S.going = true; S.ready = false; S.noise.push({ kind: 'beep', f: 980, gain: 0.7 }); }
    S.held = held; if (S.going) S.time += dt;
  }
  function draw() {
    const a = S.act, on = a && !a.over && !a.done; let v;
    if (on && a.line) v = a.line.at(a.t); else if (on) { const k = apartAt(a.t); v = { ...still(S.state), apart: k }; } else v = { ...still(S.state, S.lift), turning: S.cur ? { f: S.cur.mv[0], a: swing(S.cur.t) * degrees(S.cur.mv[1]) } : null };
    if (on) a.lift = v.apart ? v.apart.lift : v.lift; show(v, S.held); clock(S.time, S.held ? (S.armed > 0.45 ? 'go' : 'wait') : S.going ? 'go' : '');
  }
  return { S, table, tick, draw, rest: () => { show(still(solved())); clock(rest); }, motion: (name, t, r = 0) => (S.live ? liveMotion(name, t, r) : tableMotion(name, t, r)), values: (v) => { if (!S.live) tableValues(v); } };
}
