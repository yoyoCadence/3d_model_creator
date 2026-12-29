// Which feather sits on which joint, and the fleshy arm that carries them. Everything lies flat, as in a spread wing seen from above.
import * as K from '../../kit/index.js';
import { D } from './size.js';
const { lerp, clamp, smooth, RAD } = K, { sin, cos, PI, max, min, abs, sign } = Math, W = D.wing, S = D.shoulder;
const spot = ([r, c]) => [S[0] + c, S[2] + r];
const mid = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
/** The long feathers of the left wing and the left half of the tail: { joint, kind, args of quill }. */
export const LONG = [
  ...W.primaries.map((q, i) => ({ joint: `P${10 - i}`, kind: 'flight', from: spot(q), to: spot(q.slice(2)), half: q[4], o: { y: S[1] - 0.35 + i * 0.075, lead: i === 0 ? 0.2 : lerp(0.24, 0.36, i / 9), bow: i === 0 ? 0.075 : lerp(0.06, 0.03, i / 9), point: lerp(0.62, 0.72, i / 9), r: lerp(0.3, 0.17, i / 9) } })),
  ...W.secondaries.map((q, i) => ({ joint: `S${i + 1}`, kind: 'flight', from: spot(q), to: spot(q.slice(2)), half: q[4], o: { y: S[1] + 0.4 + i * 0.075, lead: 0.4, bow: 0.02, point: 0.74, r: 0.15 } })),
  ...D.tail.feathers.map(([l, a, w], i) => { const [x, y] = D.tail.root, z = 0.25 + i * 0.42; return { joint: `T${i + 1}`, kind: i === 0 ? 'middle' : 'tail', from: [x, z], to: [x + l * cos(a * RAD), z + l * sin(a * RAD)], half: w, o: { y: y + 0.35 - i * 0.09, lead: 0.62, bow: -0.018, point: i ? 0.5 + 0.05 * i : 0.7, r: 0.22, dome: 0.03, root: 0.5 } }; }),
];
/** Coverts: one short feather over the root of every flight feather, above and below; and two long ones over each side of the tail. */
export const COVERTS = LONG.filter((f) => f.kind === 'flight').flatMap((f, i) => [[0.17, 1, 0.46], [0.27, 0.5, 0.36], [-0.17, 1, 0.5]].map(([y, k, len]) => ({ joint: f.joint, kind: y > 0 ? 'over' : 'under', from: mid(f.from, f.to, y > 0 ? -0.02 : 0.02), to: mid(f.from, f.to, min(0.62, len * (i < 10 ? lerp(0.74, 1.15, i / 9) : 1.2))), half: f.half * 0.9, o: { y: f.o.y + y, lead: 0.42, bow: 0.02, point: 0.6, r: 0.09, dome: 0.07, root: 0.7 } })));
/** Skin of the arm: r = out from the shoulder (-2 … 17), a around it (0 = above, a quarter turn = the trailing side). */
const ARM = K.table([[-2, -0.6, 5.6, 1.7], [0, -1.0, 5.9, 1.6], [4, -1.25, 5.3, 1.3], [7.6, -1.15, 4.1, 1.05], [11, -0.95, 3.0, 0.8], [14, -0.8, 2.0, 0.55], [17.6, -0.55, 0.5, 0.25]]);
export const REACH = [-2, 17.6];
export function arm(r, a, d = 0) { const [f, b, h] = ARM(clamp(r, ...REACH)), m = (f + b) / 2, w = (b - f) / 2, c = cos(a), s = sin(a); return [S[0] + m + (w + d) * s, S[1] + 0.05 + (h + d) * c * (c > 0 ? 1 : 0.8) + 0.25 * s, S[2] + r]; }
/** Which joints move a point of the arm. */
export const armJoints = (side) => { const t = side > 0 ? 'L' : 'R'; return ([, , z]) => { const r = abs(z) - S[2], e = smooth(1.4, 4.6, r), h = smooth(6.4, 9.0, r); return [[`Arm${t}`, 1 - e], [`Fore${t}`, e - h], [`Hand${t}`, h]].filter(([, w]) => w > 1e-4); }; };
/** The long feather whose root is nearest to a place r out on the arm: [joint without side, its angle in the spread wing]. The small feathers turn with it when the wing is folded. */
const ROOTS = [...W.primaries.map((q, i) => [`P${10 - i}`, q]), ...W.secondaries.map((q, i) => [`S${i + 1}`, q])];
export const neighbour = (r) => { let best = null, d = 1e9; for (const [j, q] of ROOTS) if (Math.abs(q[0] - r) < d) { d = Math.abs(q[0] - r); best = [j, Math.atan2(q[3] - q[1], q[2] - q[0]) / RAD]; } return best; };
