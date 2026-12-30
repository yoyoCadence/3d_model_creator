// What it does: walking, stopping, bowing to a bone, losing its tail, being put together. Everything is a function of time that returns one state.
import * as S from './size.js';
import * as G from './gait.js';
const { sin, cos, PI, min, max, hypot, range, lerp, clamp, smooth, add, sub, turn, qmul, qinv, rz, TAU } = S, I = G.INDEX;
export const V = S.STRIDE / G.PERIOD, STANDX = 5.55, Y0 = G.HIPY;                                    // speed of the belt, where the feet stand
const flat = (x, m) => ({ x, y: 0, z: G.GAUGE * m, lean: 0.5, peel: 0, curl: 0, down: true });
/** The bone it picks up: middle, half length, radius; the point between the teeth that takes it, in the frame of the skull. */
export const SNACK = { r: 0.62, half: 6.2, y: 4.3, grip: [11.6, S.SKULL.bottom(11.6) - 1.02 - 0.62, 0], kg: 25, open: 0.74 };
let CROUCH = 4, SINK = 0; const NOD = 0, BACK = 1.9;                                            // tuck 0..1: head drawn back over the feet, the jaws behind the bone
/** Way of the head, 0..1: down behind the bone with the neck drawn back, then forward with the jaws on either side of it. -> [how low, how far drawn back] */
const OUT = 0.7, LIFT = 1.7, path = (g) => [smooth(0, 0.8, g), smooth(0.05, 0.5, g) - (1 + OUT) * smooth(0.78, 0.95, g), LIFT * smooth(0.4, 0.75, g) * (1 - smooth(0.9, 1, g))];
/** Standing. o: bow, look, jaw, off, extra, idle (seconds, for the small swaying of the tail) */
export function stand(o = {}, feet = [flat(STANDX, 1), flat(STANDX, -1)], cz = 0) {
  const g = o.bow ?? 0, b = o.raw ? g : path(g)[0], k = o.raw ? o.tuck ?? 0 : path(g)[1], up = o.raw ? 0 : path(g)[2], i = o.idle ?? 0, P = { hip: [0, Y0 - CROUCH * b - SINK * k + up, 0], pitch: -0.17 * b, feet, bow: b, look: o.look ?? 0, jaw: o.jaw ?? 0, tilt: o.tilt ?? 0, sway: 0.3 * sin(i * 1.3), wave: 0.35 * sin(i * 1.3 - 0.9), lift: 0.12 * sin(i * 2.1), nod: NOD, tuck: k, rise: 0.35 * b, arm: 0.5 * b, swing: 0 };
  return G.balance(P, G.CX - BACK * max(0, k), cz, { off: o.off ?? null, extra: o.extra ?? [] });
}
{ let lo = 0, hi = 9; const y = (c) => { CROUCH = c; const r = stand({ bow: 1, raw: 1 }); return add(r.W[I.Skull], turn(r.R[I.Skull], SNACK.grip))[1]; }; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (y(m) > SNACK.y) lo = m; else hi = m; } CROUCH = (lo + hi) / 2; }
export const crouch = CROUCH;
{ let lo = -6, hi = 6; for (let i = 0; i < 24; i++) { SINK = (lo + hi) / 2; const r = stand({ bow: 1, tuck: 1, raw: 1 }); if (add(r.W[I.Skull], turn(r.R[I.Skull], SNACK.grip))[1] > SNACK.y) lo = SINK; else hi = SINK; } }
{ const r = stand({ bow: 1 }), g = add(r.W[I.Skull], turn(r.R[I.Skull], SNACK.grip)); SNACK.x = g[0]; SNACK.y = g[1]; }

// ---- between walking and standing: one shorter step. It stops while the right foot carries (phase U0) and starts off with the left foot
export const U0 = G.DUTY - 0.5, U1 = 0.5, TSTOP = 1.0, TGO = 1.15;
const mixP = (a, b, k) => { const o = { ...a }; for (const n of ['pitch', 'yaw', 'roll', 'sway', 'wave', 'lift', 'nod', 'swing', 'arm', 'look', 'jaw']) o[n] = lerp(a[n] ?? 0, b[n] ?? 0, k); o.hip = [0, lerp(a.hip[1], b.hip[1], k), 0]; return o; };
const herm = (t, a, va, b, vb) => (2 * t ** 3 - 3 * t * t + 1) * a + (t ** 3 - 2 * t * t + t) * va + (3 * t * t - 2 * t ** 3) * b + (t ** 3 - t * t) * vb;
export const STOPRUN = (() => { const w = G.walk(U0); return w.P.feet[0].x - STANDX; })(), GORUN = (() => { const w = G.walk(U1); return STANDX - w.P.feet[0].x; })();
export function change(k, go, o = {}) {
  const w = G.walk(go ? U1 : U0, o), s = stand(o), e = smooth(0, 1, k), a = go ? s : w, b = go ? w : s, P = mixP(a.P, b.P, e), [fa, fb] = [a.P.feet, b.P.feet], T = go ? TGO : TSTOP, x = herm(k, fa[0].x, go ? 0 : -V * T, fb[0].x, go ? -V * T : 0), R = { ...flat(x, 1), lean: lerp(fa[0].lean, fb[0].lean, e) };
  const t0 = go ? 0.3 : 0, t1 = go ? 1 : 0.72, t = clamp((k - t0) / (t1 - t0)), h = smooth(0, 1, t), pre = go ? smooth(0, 0.3, k) * 0.6 : 0, peel = go ? pre * smooth(0.6, 0, t) : fa[1].peel * smooth(0.5, 0, t), air = t > 0 && t < 1, x0 = go ? STANDX : fa[1].x - 3.2 * (1 - cos(fa[1].peel)), L = { x: lerp(x0, fb[1].x, h) + 3.2 * (1 - cos(peel)), y: 3.2 * sin(peel) + (air ? 2.9 * sin(PI * t) ** 1.4 : 0), z: -G.GAUGE - (air ? 0.5 * sin(PI * t) : 0), peel, curl: air ? 0.9 * sin(PI * t) : 0, lean: lerp(fa[1].lean, fb[1].lean, h) + (air ? 0.35 * sin(PI * t) : 0), down: go ? !air : t >= 1 };
  if (go) L.x += (k < t0 ? -(STANDX - x) : 0) - (k >= t0 ? (1 - h) * (STANDX - herm(t0, fa[0].x, 0, fb[0].x, -V * T)) : 0);
  P.feet = [R, L]; const za = a.c.p[2], zb = b.c.p[2], over = 1.0, cz = go ? lerp(lerp(za, over, smooth(0, 0.28, k)), zb, smooth(0.45, 1, k)) : lerp(lerp(za, over, smooth(0, 0.3, k)), zb, smooth(0.74, 1, k)), r = G.balance(P, G.CX, cz, { off: o.off ?? null }); r.run = go ? STANDX - x : fa[0].x - x; return r;
}

// ---- without a tail: the animal tips over the tips of its toes like a felled tree, until a padded post takes the breastbone
const still = stand(), none = G.centre(still, { off: { tail: 1 } }), edge = max(...G.stood(still).map((p) => p[0]));
export const TIP = { edge, com: none.p, kg: none.kg, x: none.p[0] - edge, breast: add(still.W[I.D2], turn(still.R[I.D2], [3.7, -9.35, 0])), stop: 6.2 * PI / 180, slide: 5, drop: 1.6 };
const inertia = (off) => { let s = 0; for (const m of G.MASS) { if (off?.[m.kind]) continue; const p = add(still.W[m.n], turn(still.R[m.n], m.at)); s += m.kg * ((p[0] - edge) ** 2 + p[1] ** 2 + 6); } return s; }, IN = inertia({ tail: 1 }), IT = inertia(null), GR = 98.1;
/** One small step of the tipping: angle a, speed w, tail share j (1 = on). */
export function tip(st, dt, tail) { const m = tail ? G.LIVE.kg : TIP.kg, c = tail ? still.c.p : TIP.com, x = c[0] - edge, y = c[1], M = m * GR * (x * cos(st.a) + y * sin(st.a)), J = tail ? IT : IN; st.w += M / J * dt; st.w *= 1 - 0.25 * dt; st.a += st.w * dt; st.hit = 0; if (st.a >= TIP.stop) { st.hit = st.w; st.a = TIP.stop; st.w = st.w > 0.05 ? -0.28 * st.w : 0; } if (st.a <= 0) { if (st.w < 0) st.hit = -st.w; st.a = 0; st.w = 0; } return st; }
export const tipped = (r, a) => { if (!a) return r; const q = r.q.slice(), t = rz(-a), hip = add([edge, 0, 0], turn(t, sub(r.P.hip, [edge, 0, 0]))); q[0] = qmul(t, r.q[0]); const P = { ...r.P, hip }, w = G.places(P, q); return { ...r, P, q, ...w, c: G.centre(w), a }; };
export const PAD = (() => { const p = add([edge, 0, 0], turn(rz(-TIP.stop), sub(TIP.breast, [edge, 0, 0]))); return [p[0], p[1] - 0.3]; })();
/** Where the loose tail lies: slid back and let down on two forks. d: 0 on the animal … 1 on the forks */
export const REST = [-15, -31]; export const tailAt = (d) => { const u = smooth(0, 0.75, d), v = smooth(0.55, 1, d); return add(still.W[I.T1], [-TIP.slide * u, -TIP.drop * v, 0]); }, tailTurn = still.R[I.T1];
export const forkY = REST.map((x) => { const L = S.TAIL.map((v, i) => [still.W[I[v.id]][0] - TIP.slide, still.W[I[v.id]][1] - TIP.drop, i]).sort((a, b) => Math.abs(a[0] - x) - Math.abs(b[0] - x))[0], v = S.TAIL[L[2]]; const i = L[2], w = S.chevron(i).at(-1), t = add([L[0], L[1], 0], turn(still.R[I[v.id]], w[2])); return { x: t[0], y: t[1] - w[4] - 0.03, z: 0, i }; });

// ---- putting it together: legs first, then ahead of the hips and behind them by turns, whichever keeps the weight over the feet
export const ORDER = (() => {
  const both = (...a) => ['R', 'L'].flatMap((s) => a.map((x) => x + s)), E = [], ev = (bones, nodes, tag) => E.push({ bones, nodes, tag });
  for (const i of [5, 4, 3, 2, 1]) { const l = S.TOES.filter((T) => T.L.length >= i).map((T) => T.id + i); ev(both(...l), i === 1 ? both('Ball') : [], 'foot'); }
  ev(both('MetaII', 'MetaIII', 'MetaIV', 'Spur'), both('Foot'), 'foot'); ev(both('Tibia', 'Fibula'), both('Shin'), 'leg'); ev(both('Femur'), both('Femur'), 'leg'); ev(both('Ilium'), [], 'hip'); ev(['Sacrum'], ['Hip'], 'hip'); ev(both('Pubis', 'Ischium'), [], 'hip');
  const front = [...S.CHEST.map((v, i) => ({ bones: [v.id, ...both(`Rib${13 - i}`)], nodes: [v.id], tag: 'chest' })), { bones: [...both('Scapula'), 'Wishbone'], nodes: [], tag: 'arm' }, { bones: both('Humerus', 'Forearm', 'Palm', 'F11', 'F12', 'F21', 'F22', 'F23'), nodes: both('Arm'), tag: 'arm' }, { bones: range(14, (i) => both(`Belly${i + 1}a`, `Belly${i + 1}b`)).flat(), nodes: [], tag: 'belly' }, ...S.NECK.map((v) => ({ bones: [v.id], nodes: [v.id], tag: 'neck' })), { bones: ['Skull', 'TeethUp'], nodes: ['Skull'], tag: 'skull' }, { bones: ['Jaw', 'TeethLow'], nodes: ['Jaw'], tag: 'skull' }];
  const rear = S.TAIL.map((v, i) => ({ bones: [v.id, ...(i >= S.CHEVRONS[0] && i < S.CHEVRONS[1] ? [`V${i + 1}`] : [])], nodes: [v.id], tag: 'tail' })), got = new Set(E.flatMap((e) => e.nodes)), com = (more = []) => { const N = new Set([...got, ...more]); let k = 0, x = 0; for (const m of G.MASS) if (N.has(m.id)) { k += m.kg; x += m.kg * add(still.W[m.n], turn(still.R[m.n], m.at))[0]; } return x / k; };
  while (front.length || rear.length) { let pick; if (!front.length) pick = rear; else if (!rear.length) pick = front; else pick = Math.abs(com(front[0].nodes) - G.CX) <= Math.abs(com(rear[0].nodes) - G.CX) ? front : rear; const e = pick.shift(); e.nodes.forEach((n) => got.add(n)); E.push(e); }
  let t = 0.6; for (const e of E) { e.t = t; e.dt = e.tag === 'tail' ? 0.75 : 0.95; t += { foot: 0.32, leg: 0.5, hip: 0.5, chest: 0.42, arm: 0.45, belly: 0.5, neck: 0.32, skull: 0.7, tail: 0.17 }[e.tag]; } E.end = t + 1.2; return E;
})();
const landed = ORDER.map((e) => e.t + e.dt * 0.9);
/** Centre of mass of what has been put together by time t. */
export const partial = (t) => { const N = new Set(); ORDER.forEach((e, i) => { if (t >= landed[i]) e.nodes.forEach((n) => N.add(n)); }); let k = 0, s = [0, 0, 0]; for (const m of G.MASS) if (N.has(m.id)) { s = add(s, add(still.W[m.n], turn(still.R[m.n], m.at)), m.kg); k += m.kg; } return k ? { p: s.map((v) => v / k), kg: k } : null; };
export { still }; void hypot; void clamp; void qinv; void TAU; void min;
