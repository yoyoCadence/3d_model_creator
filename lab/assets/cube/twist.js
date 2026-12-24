// The puzzle itself, without any graphics: 26 pieces as exact integer rotations, the six turns, and a two-phase solver.
// Axes: x = R, y = U, z = F. A turn is [face, k]: k = 1 clockwise seen from outside, 2 half, 3 counter-clockwise.
export const FACES = ['U', 'D', 'L', 'R', 'F', 'B'];
export const NORMAL = { U: [0, 1, 0], D: [0, -1, 0], L: [-1, 0, 0], R: [1, 0, 0], F: [0, 0, 1], B: [0, 0, -1] };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mul = (m, v) => [0, 3, 6].map((i) => m[i] * v[0] + m[i + 1] * v[1] + m[i + 2] * v[2]);
const mm = (a, b) => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const r = i - i % 3, c = i % 3; return a[r] * b[c] + a[r + 1] * b[c + 3] + a[r + 2] * b[c + 6]; });
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** Clockwise quarter turn seen from outside the face: minus 90 degrees about the outward normal. */
const quarter = (f) => { const [x, y, z] = NORMAL[f], c = [[x * x, x * y, x * z], [y * x, y * y, y * z], [z * x, z * y, z * z]], k = [[0, -z, y], [z, 0, -x], [-y, x, 0]]; return c.flatMap((r, i) => r.map((v, j) => v - k[i][j] + 0)); };
const TURN = Object.fromEntries(FACES.map((f) => { const q = quarter(f); return [f, [I, q, mm(q, q), mm(q, mm(q, q))]]; }));

/** Home slots: 8 corners, 12 edges, 6 centres. names in the solver's order. */
const CN = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'], EN = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
const sum = (n) => [...n].reduce((s, c) => s.map((v, i) => v + NORMAL[c][i]), [0, 0, 0]);
export const PIECES = [...CN, ...EN, ...FACES].map((name) => ({ name, home: sum(name) }));

export const solved = () => PIECES.map(() => I);
export const inLayer = (state, i, face) => dot(mul(state[i], PIECES[i].home), NORMAL[face]) > 0.5;
/** One turn: the nine pieces now in that layer are rotated about its axis. Returns a new state. */
export const turn = (state, [f, k]) => state.map((m, i) => (inLayer(state, i, f) ? mm(TURN[f][k], m) : m));
export const apply = (state, moves) => moves.reduce(turn, state);
/** Solved = every corner and edge stands as it was made (a turned centre cannot be seen). */
export const isSolved = (state) => state.every((m, i) => i >= 20 || m.every((v, k) => v === I[k]));
/** Adds a turn to a list and cancels what cancels: R R -> R2, R R' -> nothing. Used for the turn counter. */
export const scramble = (rand, n = 20) => { const out = []; while (out.length < n) { const f = FACES[Math.floor(rand() * 6)], a = out.at(-1)?.[0], b = out.at(-2)?.[0]; if (f === a || (f === b && dot(NORMAL[f], NORMAL[a]) === -1)) continue; out.push([f, 1 + Math.floor(rand() * 3)]); } return out; };
export const notation = (moves) => moves.map(([f, k]) => f + ['', '', '2', "'"][k]).join(' ');

// ------------------------------------------------------------------------------------------- solver
// Two phases (Kociemba's idea): first bring the cube into the group that U, D, L2, R2, F2, B2 can solve, then finish inside it.
// Each phase is a depth-first search that deepens, cut short by tables of exact distances. Tables take about half a second to fill.
const N18 = FACES.flatMap((f) => [1, 2, 3].map((k) => [f, k])), PHASE2 = N18.map(([f, k], i) => (f === 'U' || f === 'D' || k === 2 ? i : -1)).filter((i) => i >= 0);
const slots = (names) => names.map((n) => ({ at: sum(n), ways: [...n].map((c) => NORMAL[c]) })), CS = slots(CN), ES = slots(EN), same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
/** Rotations -> permutation and orientation arrays: who sits in slot s, and which way its first sticker looks. */
function cubies(state) {
  const cp = [], co = [], ep = [], eo = [];
  for (let i = 0; i < 20; i++) { const S = i < 8 ? CS : ES, h = i < 8 ? i : i - 8, s = S.findIndex((q) => same(q.at, mul(state[i], S[h].at))), w = mul(state[i], S[h].ways[0]), o = S[s].ways.findIndex((q) => same(q, w)); if (i < 8) { cp[s] = h; co[s] = o; } else { ep[s] = h; eo[s] = o; } }
  return { cp, co, ep, eo };
}
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
function rank(p, a, n) { let r = 0; for (let i = 0; i < n; i++) { let k = 0; for (let j = i + 1; j < n; j++) if (p[a + j] < p[a + i]) k++; r += k * FACT[n - 1 - i]; } return r; }
function unrank(r, n) { const left = Array.from({ length: n }, (_, i) => i), p = []; for (let i = 0; i < n; i++) { const f = FACT[n - 1 - i]; p.push(left.splice(Math.floor(r / f), 1)[0]); r %= f; } return p; }
const digits = (v, base, n) => { const o = []; let s = 0; for (let i = 0; i < n - 1; i++) { o.push(v % base); s += v % base; v = Math.floor(v / base); } o.push((base * n - s) % base); return o; };
const number = (o, base) => { let v = 0; for (let i = o.length - 2; i >= 0; i--) v = v * base + o[i]; return v; };
const MASKS = [], MASK_AT = new Int16Array(4096).fill(-1); for (let m = 0; m < 4096; m++) { let c = 0; for (let b = m; b; b &= b - 1) c++; if (c === 4) { MASK_AT[m] = MASKS.length; MASKS.push(m); } }
const maskOf = (ep) => { let m = 0; for (let i = 0; i < 12; i++) if (ep[i] >= 8) m |= 1 << i; return MASK_AT[m]; };

let T = null;
/** Move tables and distance tables, made once and shared by every solve. */
function tables() {
  if (T) return T;
  const M = N18.map((mv) => cubies(turn(solved(), mv))), quarterOf = (i) => i - i % 3;
  const table = (size, moves, step) => { const t = new Uint16Array(size * 18); for (const i of moves.filter((x) => x % 3 === 0 || !moves.includes(quarterOf(x)))) for (let v = 0; v < size; v++) t[v * 18 + i] = step(v, M[i]); for (const i of moves) if (i % 3 && moves.includes(quarterOf(i))) for (let v = 0; v < size; v++) t[v * 18 + i] = t[t[v * 18 + i - 1] * 18 + quarterOf(i)]; return t; };
  const all = N18.map((_, i) => i), solvedMask = MASK_AT[0b111100000000];
  const twist = table(2187, all, (v, m) => { const o = digits(v, 3, 8); return number(m.cp.map((a, s) => (o[a] + m.co[s]) % 3), 3); });
  const flip = table(2048, all, (v, m) => { const o = digits(v, 2, 12); return number(m.ep.map((a, s) => (o[a] + m.eo[s]) % 2), 2); });
  const slice = table(495, all, (v, m) => { let q = 0; for (let s = 0; s < 12; s++) if (MASKS[v] >> m.ep[s] & 1) q |= 1 << s; return MASK_AT[q]; });
  const perms = Array.from({ length: 40320 }, (_, v) => unrank(v, 8));
  const cperm = table(40320, PHASE2, (v, m) => { const p = perms[v]; return rank(m.cp.map((a) => p[a]), 0, 8); });
  const eperm = table(40320, PHASE2, (v, m) => { const p = perms[v], q = []; for (let i = 0; i < 8; i++) q.push(p[m.ep[i]]); return rank(q, 0, 8); });
  const sperm = table(24, PHASE2, (v, m) => { const p = unrank(v, 4); return rank(m.ep.slice(8).map((a) => p[a - 8]), 0, 4); });
  const far = (A, a0, B, b0, nb, na, moves) => { const d = new Int8Array(na * nb).fill(-1), q = new Int32Array(na * nb); let h = 0, t = 1; q[0] = a0 * nb + b0; d[q[0]] = 0; while (h < t) { const v = q[h++], b = v % nb, a = (v - b) / nb, e = d[v] + 1; for (const i of moves) { const w = A[a * 18 + i] * nb + B[b * 18 + i]; if (d[w] < 0) { d[w] = e; q[t++] = w; } } } return d; };
  return (T = { twist, flip, slice, cperm, eperm, sperm, solvedMask, d1: far(twist, 0, slice, solvedMask, 495, 2187, all), d2: far(flip, 0, slice, solvedMask, 495, 2048, all), d3: far(cperm, 0, sperm, 0, 24, 40320, PHASE2), d4: far(eperm, 0, sperm, 0, 24, 40320, PHASE2), M });
}
const FACE_OF = (i) => (i - i % 3) / 3, clash = (i, last) => { if (last < 0) return false; const a = FACE_OF(i), b = FACE_OF(last); return a === b || (a >> 1 === b >> 1 && a < b); }; // never the same face twice, opposite faces in one order only
/** Solves any reachable state. Returns the shortest list of turns met: stops at `good` turns, or after `effort` search steps. */
export function solve(state, { good = 20, effort = 400000 } = {}) {
  if (isSolved(state)) return [];
  const t = tables(), c = cubies(state), path = []; let best = null, steps = 0;
  const two = (cp, ep, sp, left, last, tail) => {
    if (!left) return cp === 0 && ep === 0 && sp === 0; steps++;
    for (const i of PHASE2) { if (clash(i, last)) continue; const a = t.cperm[cp * 18 + i], b = t.eperm[ep * 18 + i], s = t.sperm[sp * 18 + i]; if (Math.max(t.d3[a * 24 + s], t.d4[b * 24 + s]) >= left) continue; tail.push(i); if (two(a, b, s, left - 1, i, tail)) return true; tail.pop(); } return false;
  };
  const finish = () => {
    let { cp, ep } = c; for (const i of path) { const m = t.M[i]; cp = m.cp.map((a) => cp[a]); ep = m.ep.map((a) => ep[a]); }
    const a = rank(cp, 0, 8), b = rank(ep, 0, 8), s = rank(ep, 8, 4), low = Math.max(t.d3[a * 24 + s], t.d4[b * 24 + s]), top = Math.min(11, (best ? best.length : 31) - path.length - 1);
    for (let d = low; d <= top; d++) { const tail = []; if (two(a, b, s, d, path.at(-1) ?? -1, tail)) { best = [...path, ...tail]; return; } }
  };
  const one = (tw, fl, sl, left, last) => {
    if (!left) { finish(); return best && best.length <= good; } if (best && steps > effort) return true; steps++;
    for (let i = 0; i < 18; i++) { if (clash(i, last)) continue; const a = t.twist[tw * 18 + i], b = t.flip[fl * 18 + i], s = t.slice[sl * 18 + i]; if (Math.max(t.d1[a * 495 + s], t.d2[b * 495 + s]) >= left) continue; path.push(i); if (one(a, b, s, left - 1, i)) return true; path.pop(); } return false;
  };
  const tw = number(c.co, 3), fl = number(c.eo, 2), sl = maskOf(c.ep);
  for (let d = Math.max(t.d1[tw * 495 + sl], t.d2[fl * 495 + sl]); d < 21; d++) { path.length = 0; if (one(tw, fl, sl, d, -1) || (best && d >= best.length)) break; }
  return best.map((i) => N18[i]);
}
