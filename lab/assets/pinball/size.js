// Pinball machine, 1 = one centimetre. No three.js here: the cabinet and the plan of the playfield.
// Plan: x to the right, v up the slope from the front edge. The playfield is centred on x = 0, the part where the ball is in play on x = MID.
export const TAU = Math.PI * 2, RAD = Math.PI / 180;
export const range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i)), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const { sin, cos, PI, hypot } = Math;

/** Cabinet of a solid state era machine: 131.5 × 56, 40 high in front and 60.5 behind; head 73 × 73 × 25; 193 altogether. */
export const D = {
  cab: { w: 56, l: 131.5, front: 40, back: 60.5, y: 50, t: 1.9, z1: 65 }, head: { w: 73, h: 73, d: 25, y: 120 }, leg: { w: 5.2, t: 0.3 },
  field: { w: 51.4, l: 107, t: 1.3, slope: 6.5, y: 79.5, z: 53 }, glass: { t: 0.48 }, ball: { r: 1.35, m: 0.08 },
  flip: { L: 6.6, r1: 0.95, r2: 0.62, rest: -30, up: 24, h: 2.4, wUp: 42, wDown: 22 },
};
export const WX = D.field.w / 2, ARC_V = D.field.l - WX, LANE = 22, MID = (-WX + LANE - 0.25) / 2, HALF = LANE - 0.25 - MID, R = D.ball.r;
/** Mirrors about the middle of the play: side -1 or 1, a = distance from the middle. */
export const at = (s, a, v) => [MID + s * a, v];
export const FLIP = [-1, 1].map((s) => ({ s, p: at(s, 8.9, 13) }));
export const BUMP = [[MID - 8, 69], [MID + 8, 69], [MID, 57.6]], BUMP_R = 3.35;
export const LANES = [-5.6, 0, 5.6].map((a) => MID + a), LANE_V = [86.2, 91.2];
export const SLING = [[16.2, 31.4], [16.2, 22.8], [9.5, 18.6]];
export const DROP = { x: -21.2, v: [46.2, 50.2, 54.2, 58.2], w: 3.5, back: -23.3 };
export const STAND = { x: 20.9, v: [45.5, 50.5], w: 3.6 };
export const HOLE = { p: [16.6, 66.5], r: 1.75 }, SPIN = { v: 73, x0: -WX, x1: -20.9 }, GATE = [[LANE, 74.6], [WX, 78.6]], DRAIN = 5.2, START = [(LANE + 0.25 + WX) / 2, 6.6];

// ---------------------------------------------------------------- walls: [from, to, half thickness, kind]
const arc = (c, r, a0, a1, n) => range(n + 1, (i) => { const a = lerp(a0, a1, i / n); return [c[0] + r * cos(a), c[1] + r * sin(a)]; });
export const ARCH = arc([0, ARC_V], WX, 0, PI, 40);
/** Polylines of the plan. kind: wall (wood), steel (guide rail), rubber, sling. */
export const LINES = [
  { id: 'right', kind: 'wall', r: 0, p: [[WX, 0], [WX, ARC_V]] }, { id: 'arch', kind: 'steel', r: 0, p: ARCH }, { id: 'left', kind: 'wall', r: 0, p: [[-WX, ARC_V], [-WX, 0]] },
  { id: 'lane', kind: 'wall', r: 0.25, p: [[LANE, 0], [LANE, 74.6]] },
  ...LANES.flatMap((x, i) => (i ? [] : [x - 2.8])).concat(LANES.map((x) => x + 2.8)).map((x, i) => ({ id: `top${i}`, kind: 'post', r: 0.42, p: [[x, LANE_V[0]], [x, LANE_V[1]]] })),
  ...[-1, 1].flatMap((s) => [{ id: `out${s}`, kind: 'steel', r: 0.2, p: [at(s, 20.3, 31), at(s, 20.3, 20.9), at(s, 10.35, 14.5)] }, { id: `apron${s}`, kind: 'wall', r: 0.2, p: [at(s, HALF, 13.6), at(s, 4.6, 4.2)] },
    { id: `sling${s}`, kind: 'sling', r: 0.42, p: [at(s, ...SLING[2]), at(s, ...SLING[0])], s }, { id: `slinga${s}`, kind: 'rubber', r: 0.42, p: [at(s, ...SLING[0]), at(s, ...SLING[1]), at(s, ...SLING[2])] }]),
  { id: 'dropTop', kind: 'steel', r: 0.2, p: [[-WX, 66.4], [-20.9, 61.4], [-20.9, 60.4]] }, { id: 'dropBack', kind: 'rubber', r: 0.3, p: [[DROP.back, 61], [DROP.back, 44.4]] }, { id: 'dropLow', kind: 'steel', r: 0.2, p: [[DROP.back, 45.2], [-20.9, 43.8], [-20.9, 42.6], [-WX, 37.4]] },
  { id: 'spin', kind: 'steel', r: 0.2, p: [[-20.7, 77.5], [-20.7, 70.6]] },
  { id: 'hole', kind: 'steel', r: 0.2, p: [[LANE, 73.6], [19.6, 69.6], [18.9, 67.2], [19.2, 64.8], [18.2, 62.8], [18.6, 60.6], [LANE, 57]] },
  { id: 'stand', kind: 'steel', r: 0.2, p: [[LANE, 55], [20.6, 53.2], [20.6, 52.7]] }, { id: 'stand2', kind: 'steel', r: 0.2, p: [[20.6, 48.2], [20.6, 47.8]] }, { id: 'stand3', kind: 'steel', r: 0.2, p: [[20.6, 43.4], [20.6, 42.6], [LANE, 40]] },
];
export const POSTS = [[MID - 14.2, 81], [MID + 14.2, 80.4], [MID - 13.6, 62.5], [MID + 12.6, 61.4], ...[-1, 1].map((s) => at(s, 20.3, 31))].map((p) => ({ p, r: 0.62 }));
/** Point of the plan in the frame of the playfield: x, height above the wood, z towards the player. */
export const local = (x, v, h = 0) => [x, h, -v];
/** Height of the playfield's surface and place along the machine. */
export const world = (x, v, h = 0) => { const t = D.field.slope * RAD; return [x, D.field.y + v * sin(t) + h * cos(t), D.field.z - v * cos(t) + h * sin(t)]; };
export const G = 981 * sin(D.field.slope * RAD) * 5 / 7;      // a ball that rolls: 5/7 of g sin
void hypot;
