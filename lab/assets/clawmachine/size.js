// Claw machine: sizes, the claw's linkage and the toys. Nothing here needs three.js.
// Lengths in mm. The play field has its own origin: the middle of its floor. x right, y up, z towards the player.
export const D = {
  w: 800, d: 860, h: 1900,            // cabinet
  floorY: 800,                        // height of the play field's floor above the ground
  half: 350,                          // the play field is 700 x 700 inside the glass
  glassTop: 1610,                     // where the glass ends and the sign begins
  chute: { x: -118, z: 118, wall: 190, t: 6, bottom: -560, slope: 0.42 },   // the way out takes the front left corner
  hatch: { y0: 175, y1: 410, w: 210 },  // the flap of the prize door, in cabinet heights
  rail: 742, pulley: 742,             // height of the bridge's rails and of the cable's pulley above the field's floor
  travel: 232,                        // how far the trolley can go from the middle
  rest: 100,                          // cable let out when the claw hangs at the top
  claw: { mass: 950, head: 118, pivot: 40, knee: [58, -52], tip: [-22, -158], lip: [-33, -163], width: 10, narrow: 5.5, thick: 4, open: 0.66, horn: [-22, 5], sleeve: 14, link: 46 },
};
export const HOME = [-234, 234];      // over the chute
export const TAU = Math.PI * 2, RAD = Math.PI / 180, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i, n));

// Series instead of Math.sin and Math.cos: these give the same bits in every browser, so a recorded game ends the same way everywhere. Good for |x| < 1.
export const dsin = (x) => { const q = x * x; let v = 1; for (const k of [210, 156, 110, 72, 42, 20, 6]) v = 1 - q / k * v; return x * v; };
export const dcos = (x) => { const q = x * x; let v = 1; for (const k of [182, 132, 90, 56, 30, 12, 2]) v = 1 - q / k * v; return v; };

const S3 = Math.sqrt(3) / 2;
/** The three fingers look in these directions (x, z); the first one points at the player. */
export const DIRS = [[0, 1], [S3, -0.5], [-S3, -0.5]];
/** A point of a finger, given from its pivot at rest (closed), when the finger is open by angle a: [distance from the middle, height]. */
export function fingerAt([r, y], a) { const s = dsin(a), c = dcos(a); return [D.claw.pivot + r * c - y * s, r * s + y * c]; }
/** Height of the sleeve that all three links hang from. The coil pulls it up: the horns go up and the fingers close. */
export function sleeveAt(a) { const C = D.claw, [r, y] = fingerAt(C.horn, a), dx = r - C.sleeve; return y + Math.sqrt(C.link * C.link - dx * dx); }
/** How much the sleeve moves for a small turn of the fingers, mm per radian: force of the coil times this is the torque. */
export const lever = (a) => (sleeveAt(a - 0.001) - sleeveAt(a + 0.001)) / 0.002;

// ---- the toys: balls that stand for the stuffing [x, y, z, r], and the weight in grams
export const TOYS = {
  rabbit: { zh: '長耳兔', g: 160, s: [[0, -36, 0, 48], [0, 38, 2, 46], [-22, 92, -2, 15], [-27, 122, -4, 14], [22, 92, -2, 15], [27, 122, -4, 14], [-52, -22, 12, 18], [52, -22, 12, 18], [-28, -76, 20, 22], [28, -76, 20, 22]] },
  bear: { zh: '大熊', g: 420, s: [[0, -40, 0, 66], [0, 50, 6, 56], [-44, 96, 0, 20], [44, 96, 0, 20], [-70, -14, 16, 26], [70, -14, 16, 26], [-44, -92, 28, 31], [44, -92, 28, 31]] },
  chick: { zh: '圓小雞', g: 110, s: [[26, 0, 0, 50], [-26, 0, 0, 50], [0, 26, 0, 50], [0, -26, 0, 50], [0, 0, 26, 50], [0, 0, -26, 50], ...[-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x * 15, y * 15, z * 15, 50])))] },
  octopus: { zh: '章魚', g: 170, s: [[0, 30, 0, 62], ...[[60, 0], [30, 52], [-30, 52], [-60, 0], [-30, -52], [30, -52]].map(([x, z]) => [x, -40, z, 21])] },
  whale: { zh: '鯨魚', g: 230, s: [[-34, 0, 0, 58], [26, -2, 0, 50], [76, 8, 0, 30], [112, 28, 20, 16], [112, 28, -20, 16], [-14, -34, 58, 14], [-14, -34, -58, 14]] },
  onigiri: { zh: '飯糰', g: 130, s: [[0, 50, 0, 32], [-46, -34, 0, 34], [46, -34, 0, 34], [0, -34, 0, 38], [-24, 8, 0, 36], [24, 8, 0, 36]] },
};
export const KINDS = Object.keys(TOYS);
/** What the heap is made of. */
export const HEAP = ['bear', 'rabbit', 'chick', 'whale', 'octopus', 'onigiri', 'rabbit', 'chick', 'bear', 'octopus', 'onigiri', 'whale', 'chick', 'rabbit', 'octopus', 'onigiri'];
/** The three strengths the owner can set: force of the coil in newtons while it grabs, and later while it carries. */
export const POWER = [{ zh: '弱', grab: 16, hold: 8 }, { zh: '中', grab: 28, hold: 18 }, { zh: '強', grab: 54, hold: 46 }];
/** Height of the slide under the way out, above the play field's floor. */
export const slideHeight = (z) => D.chute.bottom - (z - D.half) * D.chute.slope;
