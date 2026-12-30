// The sums. A machine is four columns of eight digits; each calculation is worked out wheel by wheel, the way the parts do it, including every carry. No three.js here.
import { N, H, T0, F0, finger } from './size.js'; import { warnLift, pushed, resetLift, advance, SWING } from './contact.js';
const { max, min } = Math;
export const digits = (v) => { let x = BigInt(v) % 10n ** BigInt(N); if (x < 0n) x += 10n ** BigInt(N); return Array.from({ length: N }, () => { const d = Number(x % 10n); x /= 10n; return d; }); };
export const number = (d) => d.reduce((s, x, i) => s + x * 10 ** i, 0);
/** A value kept as a complement: 99995095 stands for -4905. */
export const signed = (d) => { const v = number(d); return v >= 5 * 10 ** (N - 1) ? v - 10 ** N : v; };
export const text = (d) => d.slice().reverse().join('');

/** What can be tabulated. f gives the exact value in units of the last wheel, for whole x. */
export const PROGRAMS = [
  { id: 'cube', zh: '立方表', rule: 'x³', f: (x) => x ** 3, from: 0 },
  { id: 'prime', zh: 'x²+x+41', rule: 'x²＋x＋41', f: (x) => x * x + x + 41, from: -1 },
  { id: 'sine', zh: '正弦表', rule: 'sin x', start: [0, 1745240, -3, -530], from: 0 },
  { id: 'fall', zh: '落下的球', rule: '20 m − ½gt²', f: (k) => 2000000 - 4905 * k * k, from: 0 },
];
/** The four numbers to set before the crank is turned. The second difference is the one before, because the two halves of a calculation overlap. */
export function start(p) { const q = PROGRAMS[p]; if (q.start) return q.start.map(digits); const f = (k) => q.f(q.from + k), d1 = (k) => f(k + 1) - f(k), d2 = (k) => d1(k + 1) - d1(k); return [f(0), d1(0), d2(-1), d2(0) - d2(-1)].map(digits); }

/** Adds column a into column b (digits) and returns the wheels and which levers were warned. carry = false: the levers are held away from the wheels. */
export function add(b, a, carry = true) { const sum = b.map((x, i) => x + a[i]), warned = []; let c = 0; for (let i = 0; i < N; i++) { const v = sum[i] + (carry ? c : 0); warned[i] = v > 9; c = carry && warned[i] ? 1 : 0; sum[i] = v % 10; } return { sum, warned }; }
export function next(s, carry = true) { const [T, D1, D2, D3] = s, t = add(T, D1, carry).sum, d2 = add(D2, D3, carry).sum; return [t, add(D1, d2, carry).sum, d2, D3]; }

/**
 * Where everything stands at the time t (T0 to T0 + 50) of a calculation that began with the digits s.
 * wheel[c][i] and sector[k][i] in teeth from zero; lever[c][i] = { swing (degrees), warn (0 to 1), adv } for the lever that carries from wheel i to i + 1.
 */
export function pose(s, t, carry = true) {
  const second = t >= H + T0, mid = second ? next(s, carry) : null, wheel = [], sector = [], lever = [[], [], [], []];
  // the numbers at the start of the half that is running
  const at = second ? [mid[0], s[1], mid[2], s[3]] : s, g = second ? t - H : t, f = finger(g), given = g < 9;
  for (let c = 0; c < 4; c++) {
    const gives = (c % 2 === 1) !== second;
    if (gives) { sector[c] = at[c].map((v) => (given ? max(0, v - f) : min(v, max(0, F0 - f)))); wheel[c] = at[c].map((v, i) => v - sector[c][i]); for (let i = 0; i < N - 1; i++) lever[c][i] = { swing: 0, warn: 0, adv: 0 }; continue; }
    sector[c] = at[c].map(() => 0);
    if (c === 3) { wheel[c] = at[c].slice(); continue; }
    const from = at[c + 1], w = []; let inn = 0;
    for (let i = 0; i < N; i++) { const p = at[c][i] + (given ? max(0, from[i] - f) : from[i]) + inn; w[i] = p; if (i === N - 1) break;
      if (!carry) { lever[c][i] = { swing: 0, warn: 0, adv: 0 }; inn = 0; continue; }
      const up = warnLift(p), q = pushed(i, g), swing = p >= 10 - 1e-9 ? q : 0; lever[c][i] = { swing, warn: p >= 10 - 1e-9 ? resetLift(i, g) : up, adv: 0 }; inn = p >= 10 - 1e-9 ? advance(i, g) : 0; lever[c][i].adv = inn; }
    wheel[c] = w;
  }
  return { wheel, sector, lever, swing: SWING };
}
