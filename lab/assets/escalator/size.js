// Sizes of the escalator in centimetres, and the closed paths everything runs on. No three.js here.
// x along the stairs (up to the right), y up, z across. y = 0 is the floor of the pit.
import { TAU, RAD, lerp, clamp, smooth, range } from '../../kit/geo.js';
export { TAU, RAD, lerp, clamp, smooth, range };
const { sin, cos, asin, atan2, hypot, PI, sqrt, max, min } = Math;

export const SLOPE = 30 * RAD, SPEED = 50;   // cm per second
export const D = {
  floor: 110, rise: 220,                      // lower floor above the pit; from floor to floor
  step: { pitch: 40, half: 40, gap: 0.7, tread: [-35.3, 4], top: 8, trail: [-28, -24.5], wheel: 3.4, plate: 1.3, groove: 1, ribs: 32 },
  chain: { links: 3, z: 44.5, r: 3.8, teeth: 16 }, trailZ: 36.2, finish: 3,
  bend: { low: 100, high: 150 },              // radii of the steps' path
  rail: { y: 95, back: 15, z: 54, newel: 40, w: 8, h: 3.4 },   // handrail over the tread line, and its way back under the deck
  skirt: { z: 40.4, up: 19, down: -4.4 }, deck: 22, glass: [25, 88], truss: 66, clad: 72.5,
  steps: 45,
};
export const LINK = D.step.pitch / D.chain.links, SPROCKET = LINK / 2 / sin(PI / D.chain.teeth), ROLL = LINK * D.chain.teeth / TAU;   // pitch radius, and the radius that counts for speed (whole links per turn)

// ---------------------------------------------------------------- a closed belt round directed circles
/** circles: [{ c: [x, y], r, turn: +1 left / -1 right, roll }] in the order of travel. Lines are the common tangents. roll: length per radian on that arc, default r. */
export function belt(circles) {
  const n = circles.length, line = circles.map((a, i) => { const b = circles[(i + 1) % n], dx = b.c[0] - a.c[0], dy = b.c[1] - a.c[1], L = hypot(dx, dy), t = atan2(dy, dx) - asin((b.turn * b.r - a.turn * a.r) / L), nx = -sin(t), ny = cos(t); return { t, p: [a.c[0] - nx * a.turn * a.r, a.c[1] - ny * a.turn * a.r], q: [b.c[0] - nx * b.turn * b.r, b.c[1] - ny * b.turn * b.r] }; });
  const seg = []; let s = 0; for (let i = 0; i < n; i++) { const a = circles[i], from = line[(i + n - 1) % n], to = line[i]; let sweep = (to.t - from.t) * a.turn; sweep = ((sweep % TAU) + TAU) % TAU; if (sweep > TAU - 1e-6) sweep = 0; seg.push({ arc: true, i, s, L: sweep * (a.roll ?? a.r), c: a.c, r: a.r, turn: a.turn, k: a.roll ?? a.r, t: from.t, sweep }); s += seg.at(-1).L; const L = hypot(to.q[0] - to.p[0], to.q[1] - to.p[1]); seg.push({ i, s, L, p: to.p, t: to.t }); s += L; }
  const wrap = (x) => ((x % s) + s) % s, find = (x) => { let lo = 0, hi = seg.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (seg[m].s <= x) lo = m; else hi = m - 1; } return seg[lo]; };
  /** Point at distance x along the belt: [x, y, heading], and on which circle's arc (or -1). */
  const at = (x) => { const u = wrap(x), g = find(u), d = u - g.s; if (!g.arc) return [g.p[0] + cos(g.t) * d, g.p[1] + sin(g.t) * d, g.t, -1]; const t = g.t + g.turn * d / g.k; return [g.c[0] + sin(t) * g.turn * g.r, g.c[1] - cos(t) * g.turn * g.r, t, g.i]; };
  return { length: s, seg, at, wrap };
}

// ---------------------------------------------------------------- the steps' path, for the axle that hangs on the chain
const S = D.step, B = D.bend, Y0 = D.floor - S.top, incline = (D.rise - (B.low + B.high) * (1 - cos(SLOPE))) / sin(SLOPE);
const flat = (D.steps * S.pitch - 2 * ((B.low + B.high) * SLOPE + incline) - TAU * ROLL) / 2;   // both level stretches together: what makes the loop a whole number of steps
export const LOW = flat / 2 - 5, HIGH = flat / 2 + 5;
const X0 = -(LOW + HIGH + (B.low + B.high) * sin(SLOPE) + incline * cos(SLOPE)) / 2 - 12;
export const X = (() => { const a = X0, b = a + LOW, c = b + B.low * sin(SLOPE), d = c + incline * cos(SLOPE), e = d + B.high * sin(SLOPE); return { tail: a, foot: b, slope: c, top: d, crest: e, head: e + HIGH }; })();
export const TAIL = [X.tail, Y0 - SPROCKET], HEAD = [X.head, Y0 + D.rise - SPROCKET];
export const track = belt([
  { c: TAIL, r: SPROCKET, turn: -1, roll: ROLL }, { c: [X.foot, Y0 + B.low], r: B.low, turn: 1 }, { c: [X.crest, Y0 + D.rise - B.high], r: B.high, turn: -1 },
  { c: HEAD, r: SPROCKET, turn: -1, roll: ROLL }, { c: [X.crest, Y0 + D.rise - 2 * SPROCKET - B.high], r: B.high, turn: 1 }, { c: [X.foot, Y0 - 2 * SPROCKET + B.low], r: B.low, turn: -1 },
]);
export const START = track.seg[1].s;   // here the axle leaves the tail sprocket and the step lies level
/** Round a sprocket: the axle goes round while the small wheel stays on its straight rail as long as it can reach it; then it swings over. d: angle the axle has turned, 0 to PI. */
export const HOLD = [1.6, 2.6];
function swing(d) { const [u, v] = S.trail, w = hypot(u, v), drop = SPROCKET * (1 - cos(d)), held = asin(clamp((drop + v) / w, -1, 1)) + atan2(-v, -u); return lerp(held, d, smooth(HOLD[0], HOLD[1], d)); }
/** How a step is turned: level on the way up, upside down on the way back. */
export function lean(s) { const p = track.at(s), u = track.wrap(s); if (p[3] === 0) return PI - swing((u - track.seg[0].s) / ROLL); if (p[3] === 3) return -swing((u - track.seg[6].s) / ROLL); return u >= track.seg[6].s ? -PI : 0; }
/** Step axle at distance s: place and turn; and a point of the step in the world. */
export const stepAt = (s) => { const p = track.at(s); return { x: p[0], y: p[1], a: lean(s) }; };
export const onStep = (q, [u, v]) => [q.x + u * cos(q.a) - v * sin(q.a), q.y + u * sin(q.a) + v * cos(q.a)];
/** The front of a step (riser): the path that the back edge of the next lower step takes past it, a circle with the pitch as radius. t = slope between the two, 0 to 30 degrees. */
export const riser = (t) => [S.tread[1] - S.pitch * cos(t) + S.gap, S.top - S.pitch * sin(t)];

// ---------------------------------------------------------------- lines that follow the stairs: height h over the noses, at the lower or upper landing and on the slope
export const NOSE = S.tread[0];   // the nose line is the axle path moved by [NOSE, top]
const noseLow = X.foot + NOSE, noseHigh = X.crest + NOSE;
/** Height of the nose line at x. */
export function nose(x) { const a = noseLow, b = a + B.low * sin(SLOPE), c = X.top + NOSE, d = noseHigh, y = D.floor; if (x <= a) return y; if (x < b) return y + B.low - sqrt(B.low ** 2 - (x - a) ** 2); if (x < c) return y + B.low * (1 - cos(SLOPE)) + (x - b) * Math.tan(SLOPE); if (x < d) return y + D.rise - B.high + sqrt(B.high ** 2 - (d - x) ** 2); return y + D.rise; }
export const COMB = [X.tail + 10, X.head - 42];   // tips of the comb plates: here a step is still, or already, level
export const ENDS = [X.tail - 62, X.head + 174];     // truss: the machine sits beyond the upper turn

// ---------------------------------------------------------------- the machine
export const TEETH = { main: 48, motor: 16, rail1: 24, rail2: 20, worm: 23 }, DRIVE = 3.81, pitchR = (n, p = DRIVE) => p / 2 / sin(PI / n);   // 1½ inch duplex drive chain
export const SHEAVE = ROLL * TEETH.rail2 / TEETH.rail1;   // this radius makes handrail and steps equally fast
const gearAt = (x) => [x, D.floor + D.rise - 52], chainOf = (g) => belt([{ c: HEAD, r: pitchR(TEETH.main), turn: -1, roll: TEETH.main * DRIVE / TAU }, { c: g, r: pitchR(TEETH.motor), turn: -1, roll: TEETH.motor * DRIVE / TAU }]);
export const DRIVE_LINKS = 88, GEAR = (() => { let lo = X.head + 60, hi = X.head + 140; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (chainOf(gearAt(m)).length < DRIVE_LINKS * DRIVE) lo = m; else hi = m; } return gearAt((lo + hi) / 2); })();   // the gearbox stands where the chain comes out as a whole number of links
export const drive = chainOf(GEAR), SHEAVE_AT = [X.head - 118, D.floor + D.rise - 42.6];

// ---------------------------------------------------------------- handrail: over the balustrade, round the newels, back under the deck, once round the driven sheave
const R = D.rail, h2 = D.floor + D.rise, midL = D.floor + (R.y + R.back) / 2, NR = (R.y - R.back) / 2, GUIDE = 7;
export const MARK = 100;   // the white dots on the handrail
const ring = (x1) => [
  { c: [X.tail - 16, midL], r: NR, turn: -1 }, { c: [noseLow, D.floor + R.y + B.low], r: B.low, turn: 1 }, { c: [noseHigh, h2 + R.y - B.high], r: B.high, turn: -1 }, { c: [x1, midL + D.rise], r: NR, turn: -1 },
  { c: [SHEAVE_AT[0] + SHEAVE + GUIDE + 1, h2 + R.back - GUIDE], r: GUIDE, turn: 1 }, { c: SHEAVE_AT, r: SHEAVE, turn: -1 }, { c: [SHEAVE_AT[0] - SHEAVE - GUIDE - 1, nose(SHEAVE_AT[0] - SHEAVE - GUIDE - 1) + R.back - GUIDE - 1.5], r: GUIDE, turn: 1 },
  { c: [noseLow, D.floor + R.back + B.low], r: B.low, turn: -1 },
];
// the upper newel stands where the handrail comes out as a whole number of metres
export const NEWEL = [X.tail - 16, (() => { const x0 = X.head + 8, want = Math.round(belt(ring(x0)).length / MARK) * MARK; let lo = x0 - 60, hi = x0 + 60; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (belt(ring(m)).length < want) lo = m; else hi = m; } return (lo + hi) / 2; })()];
export const RINGS = ring(NEWEL[1]), handrail = belt(RINGS);
export const LEVEL = [D.floor + D.finish, D.floor + D.rise + D.finish];   // finished floors, a little above the steps: the comb plates slope down to them
/** Bottom chord of the truss under x. On the slope the steps coming back hang lower than on the level, by two step lengths of slope. */
export const under = (x) => nose(x + 2 * NOSE) - 96;
void max; void min;
