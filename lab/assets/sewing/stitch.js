// The lockstitch, worked out. No three.js here. Millimetres; y up from the table, z towards the person sewing, x to the right.
// turn: stitches since rest, 1 = one turn of the arm shaft; 0 = needle at its highest. Shafts turn about x, from the top towards +z.
const { sin, cos, sqrt, hypot, atan2, PI, max, min, floor } = Math;
export const TAU = PI * 2, RAD = PI / 180;
export const M = {
  needle: -120,                                   // x of the needle
  arm: 215, bed: 70, cloth: 1.6, plate: 2.5,      // height of the arm shaft, top of the bed, thickness of the two layers of cloth, of the needle plate
  bar: { crank: 15.5, rod: 34 },                  // needle bar: crank pin and connecting rod: a stroke of 31
  hook: { r: 14.5, top: 59.5, rise: 2.2, below: 1.6 }, // path of the hook's point; it comes when the needle has risen 2.2 again and the eye is 1.6 below the point
  gears: { top: [36, 24], low: [32, 24], m: 1.2, column: 95, crank: [18, 54], mc: 1.25 },   // 36/24 × 32/24 = 2: the hook turns twice for one stitch
  feed: { pitch: 3, half: 75 * RAD, rise: 0.7 },  // the dog carries the cloth while the arm shaft is within 75° of the needle's highest point
  // take-up lever: rides on a second pin of the same crank, swung by a link. The eight numbers come out of a search for the least slack (see check.mjs).
  take: { pin: 9.8, lead: 0.07, pivot: [18.3, 7.1], arm: 19, link: 11.9, eye: [55.1, 30.5] },
  guide: { tension: [-113, 158, 31], head: [-117, 139, 28.5], needle: 38 }, // where the thread leaves the tension discs; wire guide on the head; guide on the needle clamp, above the eye
};
export const HOOK_Y = M.hook.top - M.hook.r, HOLE = [M.needle, M.bed - 1, 0];
const wrap = (a) => ((a % TAU) + TAU) % TAU, lerp = (a, b, t) => a + (b - a) * t, clamp = (t) => min(1, max(0, t)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- needle bar
export const clampY = (a) => M.arm + M.bar.crank * cos(a) - sqrt(M.bar.rod ** 2 - (M.bar.crank * sin(a)) ** 2);
export const EYE = clampY(PI) - (M.hook.top - M.hook.below - M.hook.rise);   // the eye hangs this far under the clamp pin
export const eyeY = (a) => clampY(a) - EYE;
/** Angle of the arm shaft when the hook meets the needle. */
export const MEET = (() => { let a = PI, b = 1.4 * PI; for (let i = 0; i < 60; i++) { const c = (a + b) / 2; if (eyeY(c) - eyeY(PI) < M.hook.rise) a = c; else b = c; } return a; })();
/** Angle of the hook's point, 0 = at the needle (top). */
export const hookAngle = (turn) => 2 * (turn * TAU - MEET);

// ---- take-up lever, a four-bar linkage in the y-z plane
export function takeUp(a, T = M.take) {
  const P = [M.arm + T.pin * cos(a + T.lead), T.pin * sin(a + T.lead)], Q = [M.arm + T.pivot[0], T.pivot[1]], d = hypot(Q[0] - P[0], Q[1] - P[1]), x = (T.arm ** 2 - T.link ** 2 + d * d) / (2 * d), h = sqrt(T.arm ** 2 - x * x), u = [(Q[0] - P[0]) / d, (Q[1] - P[1]) / d];
  const J = [P[0] + u[0] * x - u[1] * h, P[1] + u[1] * x + u[0] * h], c = (J[0] - P[0]) / T.arm, s = (J[1] - P[1]) / T.arm;
  return { P, J, Q, angle: atan2(s, c), E: [P[0] + c * T.eye[0] - s * T.eye[1], P[1] + s * T.eye[0] + c * T.eye[1]] };   // [y, z] pairs
}

// ---- cloth: where the needle holes are
const travel = (a) => { const w = wrap(a + PI) - PI, h = M.feed.half; return (sin(max(-h, min(h, w))) / sin(h) + 1) / 2; };   // share of one stitch the cloth has moved, a round 0
export const feedAt = (turn) => { const k = floor(turn + 0.5); return M.feed.pitch * (k + travel((turn - k) * TAU)); };   // way of the cloth, towards -z
export const REST_FEED = feedAt(0);
/** Feed dog: [height of its teeth over the plate, z]. */
export const dog = (turn) => { const a = turn * TAU, h = M.feed.half; return [M.feed.rise * (cos(a) - cos(h)) / (1 - cos(h)), -M.feed.pitch / 2 * sin(a) / sin(h)]; };

// ---- thread below the needle plate
const d3 = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); export const length = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += d3(p[i - 1], p[i]); return s; };
export const LEG = 7, FRONT = -134.5, REAR = -117.9, CLEAR = 13.3;      // pieces of thread per leg; where the legs run; radius that keeps clear of the bobbin case
/** Loop from the needle (its eye, or the hole once the eye is above the plate: height y0) round the hook at angle f and up to the hole.
 *  Seen from the end both legs are straight; the front leg stays in front of the bobbin case between the two points where that line crosses the case. */
export function loop(f, y0 = HOLE[1]) {
  const H = [HOLE[0], min(y0, HOLE[1]), 0], K = [REAR, HOOK_Y + M.hook.r * cos(f), M.hook.r * sin(f)], far = smooth(0.6, 1.4, min(f, TAU - f)), out = [];
  const u = K[1] - H[1], v = K[2] - H[2], w = H[1] - HOOK_Y, a = u * u + v * v || 1, mid = clamp(-(w * u) / a), q = mid * mid - (w * w - CLEAR ** 2) / a, h = q > 0 ? sqrt(q) : 0, A = max(0.05, mid - h), B = max(A, min(0.97, mid + h)), x = (t) => (t < A ? lerp(H[0], FRONT, t / A) : t > B ? lerp(FRONT, K[0], (t - B) / (1 - B)) : FRONT);
  for (const t of [0, A / 2, A, lerp(A, B, 1 / 3), lerp(A, B, 2 / 3), B, (B + 1) / 2, 1]) out.push([lerp(lerp(H[0], K[0], t), x(t), far), lerp(H[1], K[1], t), lerp(H[2], K[2], t)]);
  for (let i = 1; i <= LEG; i++) { const t = i / LEG; out.push([lerp(K[0], HOLE[0], t * t), lerp(K[1], HOLE[1], t), lerp(K[2], HOLE[2], t)]); }
  return out;
}
export const CAST = 192 * RAD;                    // hook angle at which the loop slips off
const SURFACE = M.bed + M.cloth, lastHole = (turn) => { const k = floor(turn + 0.5); return [M.needle, SURFACE, -(feedAt(turn) - feedAt(k - 0.5))]; };
/** Where the thread runs above the cloth: tension discs, take-up, needle clamp, eye. */
export function above(turn, T) { const a = turn * TAU, e = eyeY(a), { E } = takeUp(a, T); return [M.guide.tension, [-113.5, E[0], E[1]], M.guide.head, [M.needle, e + M.guide.needle, 3.4], [M.needle, e, 0.9]]; }
/** How much thread the needle and the hook ask for below the eye, without any slack. phase: 'sew' while a loop is on the hook. */
export function ask(turn) {
  const a = wrap(turn * TAU), e = [M.needle, eyeY(a), 0], hole = lastHole(turn), f = hookAngle(turn - floor(turn)); // f from -MEET·2 to …
  if (f >= 0 && f <= CAST) return { on: true, f, pts: [e, ...loop(f, e[1]), hole] };
  if (e[1] < SURFACE) return { on: false, f, pts: [e, [M.needle, HOLE[1], -0.5], hole] };
  return { on: false, f, pts: [e, hole] };
}
export const budget = (T) => { let L = 0, at = 0, near = 0; for (let i = 0; i < 720; i++) { const t = i / 720, s = length(above(t, T)) + length(ask(t).pts); L = max(L, s); if (i >= 40 && i < 180 && s > near) { near = s; at = i / 2; } } return { L, at }; };
export const { L: LENGTH, at: TIGHT } = budget();  // the whole length between the discs and the last stitch, and the angle at which the stitch is pulled tight
export const slack = (turn, T, L = LENGTH) => L - length(above(turn, T)) - length(ask(turn).pts);

/** The thread at any moment: 3D points from the tension discs to the last stitch. After the hook has let go, the loop is as large as the take-up leaves it. */
export function thread(turn) {
  const top = above(turn), q = ask(turn), a = wrap(turn * TAU) / RAD, spare = LENGTH - length(top) - length(q.pts), eye = [M.needle, eyeY(a * RAD), 0], hole = lastHole(turn), CASTOFF = (MEET + CAST / 2) / RAD;
  let low = q.pts, left = spare;
  if (!q.on && (a > CASTOFF || a < TIGHT)) {       // the loop is being drawn up: the same way round, past the far side of the case, by the length that is left
    const base = d3(eye, HOLE) + d3(HOLE, hole), want = LENGTH - length(top); if (want > base + 0.5) { let lo = CAST, hi = TAU - 1e-3; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (base + length(loop(m)) > want) lo = m; else hi = m; } low = [eye, ...loop(hi), hole]; left = 0; }
  }
  return { top, low, spring: max(0, left) };       // spring: slack the check spring has to take
}
