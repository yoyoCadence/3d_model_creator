// Trumpet in B flat: sizes in millimetres, the way the air goes, and the notes. No three.js here.
// x forward (the bell), y up from the table, z to the player's right. Every tube length comes from a pitch: L = c / 2 f.
export const TAU = Math.PI * 2, RAD = Math.PI / 180, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i, n));
const { sin, cos, hypot, PI, log2, round, max, min } = Math;

// ---- the pitches
export const C = 345000, F1 = 440 * 2 ** (-23 / 12), L0 = C / 2 / F1;             // mm/s in the warm air of a player's breath (about 23 degrees); B flat 2, the note under the open tube; its length, 1480 mm
export const SEMI = [2, 1, 3], ADD = SEMI.map((s) => L0 * (2 ** (s / 12) - 1));   // semitones each valve takes the note down, and the tube it needs for that when it is pressed alone
export const need = (semis) => L0 * (2 ** (semis / 12) - 1);

// ---- the parts
export const D = {
  bore: 5.825, wall: 0.45, piston: 8.5, stroke: 16.5, casing: [8.62, 10], gap: 24, port: 5.6,
  top: 152, drop: 66, step: 8, legs: [-2, 20], leadZ: 20, bellZ: -22, slideZ: 22.5, xf: 165, xb: -190, rim: -310,
  body: [-7.4, 44], barrel: 76, seat: -32, crown: 84, button: 105, bend: 11, bellR: 61.5, bellK: 15.4, bellE: 0.7,
  base: { x: [-262, 262], z: [-88, 138], h: 18 }, pull3: 32, pullMain: 15, scale: 5,
};
export const Y = D.top - D.drop, VX = [-D.gap, 0, D.gap];                          // height of the in-port of the third valve; where valves 1 2 3 stand

// ---- polylines
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), len = (P) => { let s = 0; for (let i = 1; i < P.length; i++) s += hypot(...P[i].map((v, k) => v - P[i - 1][k])); return s; };
export const length = len;
const line = (a, b, n = 2) => range(n, (i) => a.map((v, k) => lerp(v, b[k], i / (n - 1))));
/** Part of a circle: from a, first going along t, turning towards u. */
const arc = (a, t, u, r, ang, n = 40) => range(n + 1, (i) => { const q = ang * i / n; return a.map((v, k) => v + r * (sin(q) * t[k] + (1 - cos(q)) * u[k])); });
const chain = (...P) => P.flatMap((p, i) => (i ? p.slice(1) : p));
/** Tube that leaves a along ta and arrives at b along tb (Hermite). */
const bridge = (a, ta, b, tb, k, n = 28) => range(n + 1, (i) => { const t = i / n, h = [2 * t ** 3 - 3 * t * t + 1, t ** 3 - 2 * t * t + t, 3 * t * t - 2 * t ** 3, t ** 3 - t * t]; return a.map((v, j) => h[0] * v + h[1] * k * ta[j] + h[2] * b[j] + h[3] * k * tb[j]); });

// ---- the piston: three passages. Its own frame: port 0 faces +x at height 0, port 8 faces -x, the slide is on the -z side
const R = D.piston, S = D.stroke, [hA, hB] = D.legs;
export const PASS = {
  open: bridge([R, 0, 0], [-1, 0, 0], [-R, D.step, 0], [-1, 0, 0], 15),                               // piston up: straight on
  low: bridge([R, S, 0], [-1, 0, 0], [0, hA + S, -R], [0, 0, -1], 13),                                // piston down: from port 0 to the lower leg of the slide
  high: bridge([0, hB + S, -R], [0, 0, 1], [-R, D.step + S, 0], [-1, 0, 0], 13),                      // and from the upper leg back to port 8
};
export const PORTS = { open: [[0, 0], [180, D.step]], low: [[0, S], [90, hA + S]], high: [[180, D.step + S], [90, hB + S]] };   // angle (90 = -z), height
const turn = (p, k) => [k === 1 ? -p[0] : p[0], p[1], k === 1 ? -p[2] : p[2]];    // the second valve is the same piece turned half round
/** Piston frame -> world; down: 0 to 1. */
export const inPiston = (k, P, down) => P.map((p) => add(turn(p, k), [VX[k], Y - S * down, 0]));

// ---- the slides. leg: length of the straight tube, solved from the pitch
const EL = 12, exit = D.casing[1] + 0.5;
const elbow = (k, h) => { const z = k === 1 ? 1 : -1, a = [VX[k], Y + h, z * R], b = [VX[k], Y + h, z * exit]; return k === 1 ? [a, b] : chain([a, b], arc(b, [0, 0, z], [k ? 1 : -1, 0, 0], EL, PI / 2, 14)); };   // from the piston to where the straight leg begins
const dir = (k) => (k === 1 ? [0, 0, 1] : [k ? 1 : -1, 0, 0]);
export function loop(k, leg, pull = 0) { const a = elbow(k, hA), b = elbow(k, hB), d = dir(k), e = add(a.at(-1), d, leg + pull); return chain(a, [a.at(-1), e], arc(e, d, [0, 1, 0], D.bend, PI, 30), [add(b.at(-1), d, leg + pull), b.at(-1)], b.slice().reverse()); }
const through = len(PASS.open), around = len(PASS.low) + len(PASS.high);
export const LEG = [0, 1, 2].map((k) => (ADD[k] + through - around - len(loop(k, 0))) / 2);
export const LOOP = [0, 1, 2].map((k) => loop(k, LEG[k]));

// ---- the main tube
const yTop = D.top, dz = D.leadZ, rT = hypot(D.drop, dz) / 2, upT = [0, -D.drop / (2 * rT), -dz / (2 * rT)], drop1 = D.drop - D.step, rB = hypot(drop1, D.bellZ) / 2, upB = [0, drop1 / (2 * rB), D.bellZ / (2 * rB)];
export const BOW = { tuning: rT, bell: rB };
export const lead = (pull = 0) => { const a = [D.rim, yTop, dz], b = [D.xf + pull, yTop, dz]; return chain(line(a, b, 60), arc(b, [1, 0, 0], upT, rT, PI, 48), [[D.xf + pull, Y, 0], [VX[2] + R, Y, 0]]); };
const tail0 = [VX[0] - R, Y + D.step, 0], tailOf = (xe) => { const b = [D.xb, Y + D.step, 0], c = [D.xb, yTop, D.bellZ]; return chain(line(tail0, b, 24), arc(b, [-1, 0, 0], upB, rB, PI, 48), line(c, [xe, yTop, D.bellZ], 160)); };
const KN = [[[VX[2] - R, Y + D.step, 0], [VX[1] + R, Y + D.step, 0]], [[VX[1] - R, Y, 0], [VX[0] + R, Y, 0]]];
const rest = len(lead()) + 3 * through + len(KN[0]) + len(KN[1]);
export const XE = (() => { let a = 100, b = 500; for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (rest + len(tailOf(m)) < L0) a = m; else b = m; } return (a + b) / 2; })();   // where the bell has to end so that the open tube is exactly L0 long
export const TAIL = tailOf(XE), KNUCKLE = KN;

/** The way of the air: pieces in order, each { k: 'main' or valve number, P }. down: [0..1 x3]; pull: third slide, tuning slide, in mm. */
export function way(down = [0, 0, 0], pull3 = 0, main = 0) {
  const valve = (k) => { const q = down[k] > 0.5; if (!q) { const P = inPiston(k, PASS.open, 0); return [{ k: 'main', P: k === 1 ? P.slice().reverse() : P }]; } const lp = loop(k, LEG[k], k === 2 ? pull3 : 0), P = chain(inPiston(k, PASS.low, 1), lp, inPiston(k, PASS.high, 1)); return [{ k, P: k === 1 ? P.slice().reverse() : P }]; };
  return [{ k: 'main', P: lead(main) }, ...valve(2), { k: 'main', P: KN[0] }, ...valve(1), { k: 'main', P: KN[1] }, ...valve(0), { k: 'main', P: TAIL }];
}
export const tube = (down, pull3 = 0, main = 0) => L0 + [0, 1, 2].reduce((s, k) => s + (down[k] > 0.5 ? ADD[k] : 0), 0) + (down[2] > 0.5 ? 2 * pull3 : 0) + 2 * main;

// ---- radii along the way
export const bell = (s) => max(D.bore, D.bellR * (D.bellK / (D.bellK + max(0, s))) ** D.bellE);                     // s: how far in from the rim
export const pipe = (x) => lerp(4.4, D.bore, smooth(D.rim + 87, D.rim + 87 + 230, x));                            // the leadpipe opens slowly
// ---- notes. n: which harmonic the lips pick; semitones above B flat 2 of each
export const HARM = { 2: 12, 3: 19, 4: 24, 5: 28, 6: 31, 7: 34, 8: 36 }, LIPS = [2, 3, 4, 5, 6, 8];
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'], STEP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
export function note(n, down, pull3 = 0, main = 0) {
  const semis = [0, 1, 2].reduce((s, k) => s + (down[k] > 0.5 ? SEMI[k] : 0), 0), f = n * C / 2 / tube(down, pull3, main), midi = 46 + HARM[n] - semis, cents = 1200 * log2(f / (440 * 2 ** ((midi - 69) / 12))), w = midi + 2;   // trumpets are written a whole tone up
  return { f, midi, cents, written: w, name: NAMES[w % 12] + (Math.floor(w / 12) - 1), sharp: NAMES[w % 12].length > 1, step: STEP[w % 12] + 7 * (Math.floor(w / 12) - 5), semis };   // step: places on the staff above middle C
}
/** Written note (midi) -> lips and valves, the usual fingering. */
export const FINGER = { 0: [0, 0, 0], 1: [0, 1, 0], 2: [1, 0, 0], 3: [1, 1, 0], 4: [0, 1, 1], 5: [1, 0, 1], 6: [1, 1, 1] };
export function play(w) { const c = w - 2 - 46; for (const n of LIPS) { const s = HARM[n] - c; if (s >= 0 && s <= 6) return { n, down: FINGER[s] }; } return null; }
export const best3 = (semis, main = 0) => max(0, min(D.pull3, (L0 * (2 ** (semis / 12)) - tube(FINGER[semis])) / 2));   // how far the third slide has to go out to put a fingering right
void round;
