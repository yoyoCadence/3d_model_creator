// The works of the tower, no three.js in here. Lengths in Song inches (寸, about 3.1 cm), angles in degrees, real time in seconds.
// Source of the numbers marked "book": 蘇頌《新儀象法要》 (1092), 四庫全書 text. Plane of the great wheel: x east, y up, seen from the south.
const { PI, sin, cos, min, max, abs, floor, sqrt, atan2, hypot } = Math, RAD = PI / 180, TAU = PI * 2;
export const CUN = 0.031;                                        // metres in one 寸
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- the day
export const TICK = 24, KE = 36, DAY = 3600;                     // one scoop = 24 s; 36 scoops = one turn = 1 刻; 100 刻 = a day (book: 樞輪一轉，機輪六牙；六百牙為百刻)
export const NOON = 1800, START = NOON - 8;                      // ticks since midnight (子正). At rest the clock stands 8 scoops before noon
const HOURS = '子丑寅卯辰巳午未申酉戌亥', NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
/** The 24 half hours: 初 (red) and 正 (purple). Half hour h starts at tick 150 h; h = 0 is 子正. */
export const halves = Array.from({ length: 24 }, (_, h) => ({ at: h * 150, name: HOURS[floor((h + 1) / 2) % 12] + (h % 2 ? '初' : '正'), dress: h % 2 ? 'red' : 'purple' }));
/** The 96 quarters: four in every half hour (book: 除時初外以刻言之，其司辰九十六人). */
export const quarters = halves.flatMap((q) => [1, 2, 3, 4].map((j) => ({ at: q.at + j * KE, name: `${q.name}${NUM[j]}刻`, short: `${NUM[j]}刻`, dress: 'green' })));
/** The night reports, 38 of them, on the arrow for the equinox: sunset 酉正, dusk 2.5 刻 later, 25 watches-fifths, ten 刻 of waiting for dawn (the tenth is daybreak), sunrise. */
export const night = (() => {
  const set = 18 * 150, dusk = set + 2.5 * KE, rise = 30 * 150, dawn = rise - 2.5 * KE, wait = dawn - 10 * KE, f = (wait - dusk) / 25, out = [{ at: set, name: '日入', dress: 'red' }, { at: dusk, name: '昏', dress: 'green' }];
  for (let i = 0; i < 25; i++) out.push({ at: dusk + f * (i + 1), name: `${NUM[floor(i / 5) + 1]}更${NUM[i % 5 + 1]}籌`, dress: i % 5 ? 'green' : 'red' });
  for (let j = 1; j <= 10; j++) out.push({ at: wait + j * KE, name: j < 10 ? `待旦${NUM[j]}` : '曉', dress: 'green' });
  out.push({ at: rise, name: '日出', dress: 'red' }); return out.map((e) => ({ ...e, at: e.at % DAY }));
})();
/** What sounds in the top storey: 緋 shakes the hand bell at 時初 (left = east), 綠 beats the drum at every 刻, 紫 strikes the bell at 時正 (right = west). The gong of the fourth storey goes with the night reports. */
export const strikes = { shake: halves.filter((q) => q.dress === 'red').map((q) => q.at), drum: quarters.map((q) => q.at), bell: halves.filter((q) => q.dress === 'purple').map((q) => q.at), gong: night.map((q) => q.at) };
/** Ticks since the last / until the next event of a sorted-by-day list. */
export const since = (list, T) => min(...list.map((a) => ((T - a) % DAY + DAY) % DAY)), until = (list, T) => min(...list.map((a) => ((a - T) % DAY + DAY) % DAY));

// ---------------------------------------------------------------- the train: every wheel moves on by the same number of teeth (book: 樞輪軸一牙上動天柱一牙距乃上轉天運環一距)
export const TEETH = { ground: 6, column: 90, day: 600, hub: 24, idler: 60, ring: 600 };
/** Turns made in T ticks, signed about the axis named: ground hub (-z), column (+y), day wheels (-y), rear and front sky hubs (-z), sky ring and globe (towards the south pole), idler (+y). */
export const turns = (T) => { const teeth = T / KE * TEETH.ground; return { wheel: T / KE, column: teeth / TEETH.column, day: teeth / TEETH.day, hub: teeth / TEETH.hub, ring: teeth / TEETH.ring, idler: teeth / TEETH.idler }; };

// ---------------------------------------------------------------- the great wheel and its escapement
export const WHEEL = { r: 55, scoops: 36, step: 10, pivot: 46.5, rims: [[24, 1.6], [46.5, 1.4], [53.2, 1.2]], spoke: 0.6, half: 5.7, scoop: { in: 0.9, out: 5.9, deep: 4, long: 10 }, lug: [7, 0.5], pin: [5.4, -0.3, 0.35], tilt: 25, depth: 2.8 };   // book: 徑一丈一尺, 七十二輻 = 36 pairs, 三輞, 36 壺 長一尺 闊五寸 深四寸
export const FORK = { x: 67, y: -3.2, tip: 52.9, tail: 80, thick: 1.1 }, TONGUE = { x: 72, y: -4.6, tip: 51.4, gap: 0.45, rod: 67.6, thick: 1 };
export const BEAM = { x: 58.5, y: 67, head: 6.3, rod: 68, tail: 78, lock: 26 }, STOP = { x: [5.45, 7.05], bottom: 53.65 };          // book: the beam's axle sits on the bar between the east posts, the locks on the bars of the east and west posts
export const LOCK_L = { x: 58.5, y: 54.5, tip: [15.0, 52.35], thick: 1.1 }, LOCK_R = { x: -58.5, y: 54.5, tip: [-5.65, 53.6], thick: 1.1 };
const turnCW = ([x, y], a) => { const c = cos(a * RAD), s = sin(a * RAD); return [x * c + y * s, -x * s + y * c]; };
/** A point of the scoop (given from its pivot, outward and up) in the plane of the wheel: position b degrees below the horizontal on the east side, tipped by t. */
export const onScoop = (p, b, t = 0) => { const q = turnCW(p, t); return turnCW([WHEEL.pivot + q[0], q[1]], b); };
export const spokeTip = (g) => { const w = WHEEL.spoke, r = WHEEL.r; return [[-w, r - 3], [w, r - 3], [w, r], [-w, r]].map((p) => turnCW(p, g)); };        // g: clockwise from the top
const about = (p, c, a) => { const q = turnCW([p[0] - c[0], p[1] - c[1]], a); return [q[0] + c[0], q[1] + c[1]]; };   // a: clockwise
const inside = (p, poly) => { let k = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) k ^= 1; } return !!k; };
const dense = (poly, n = 8) => poly.flatMap((a, i) => { const b = poly[(i + 1) % poly.length]; return Array.from({ length: n }, (_, k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); });
export const overlap = (A, B) => dense(A).some((p) => inside(p, B)) || dense(B).some((p) => inside(p, A));
const least = (free, top, n = 22) => { if (free(0)) return 0; let a = 0, b = top; for (let i = 0; i < n; i++) { const c = (a + b) / 2; if (free(c)) b = c; else a = c; } return b; };
// shapes in the plane of the wheel, at rest; turning them about their own axle gives the rest
export const scoopShape = (b, t) => { const S = WHEEL.scoop, d = S.deep / 2, [l, h] = WHEEL.lug; return [[S.in, -d], [l, -d], [l, -d + h], [S.out, -d + h], [S.out, d], [S.in, d]].map((p) => onScoop(p, b, t)); };
export const forkShape = (a = 0, t = FORK.thick) => { const y = -WHEEL.scoop.deep / 2, k = FORK.thick; return [[FORK.tip, y], [FORK.tip, y - t], [FORK.x, FORK.y - t], [FORK.tail, FORK.y - k / 2], [FORK.tail, FORK.y + k / 2], [FORK.x, FORK.y + k]].map((p) => about(p, [FORK.x, FORK.y], -a)); };       // a > 0: west end down
export const tongueShape = (a = 0, t = TONGUE.thick) => { const [, py, r] = WHEEL.pin, y = py - r - TONGUE.gap; return [[TONGUE.tip, y], [TONGUE.tip + 0.5, y - t], [TONGUE.x, TONGUE.y - t], [TONGUE.x + 1.6, TONGUE.y], [TONGUE.x, TONGUE.y + TONGUE.thick], [TONGUE.tip + 6, y]].map((p) => about(p, [TONGUE.x, TONGUE.y], -a)); };
export const lockShapeL = (a = 0) => { const L = LOCK_L, [x, y] = L.tip; return [[x, y], [x + 1.5, y - 0.4], [L.x, L.y - L.thick], [L.x + 1.4, L.y], [L.x, L.y + L.thick], [x + 0.3, y + 2.1]].map((p) => about(p, [L.x, L.y], a)); };          // a > 0: west end up
export const lockShapeR = (a = 0) => { const L = LOCK_R, [x, y] = L.tip; return [[x, y], [x - 0.3, y + 2.1], [L.x, L.y + L.thick], [L.x - 1.4, L.y], [L.x, L.y - L.thick], [x - 3.4, y + 0.7]].map((p) => about(p, [L.x, L.y], -a)); };            // a > 0: east end up
export const stopShape = (lift = 0) => { const [a, b] = STOP.x, y = STOP.bottom + lift; return [[a, y], [b, y], [b, y + 9], [a, y + 9]]; };

/** Water the scoop can hold (square 寸 of its section) with its floor tipped by a degrees, and where the surface then lies. */
export const holds = (a) => { const S = WHEEL.scoop, w = S.out - S.in, d = S.deep, t = Math.tan(max(0, min(89.9, a)) * RAD); return a >= 90 ? 0 : t * w < d ? w * d - w * w * t / 2 : d * d / 2 / t; };
export const FULL = (WHEEL.scoop.out - WHEEL.scoop.in) * WHEEL.depth;
/** Water left in the scoop that has gone j steps down from the spout: it never holds more than it could on the way. */
export const kept = (b, tilt = WHEEL.tilt) => b <= 0 ? 0 : min(FULL, holds(b + tilt));
/** Tip of an unattended scoop: its iron heel keeps an empty one against the back stop on the way down, and lets it hang forward on the way up. */
export const restTilt = (b) => { const c = ((b % 360) + 540) % 360 - 180; if (c > 1 && c < 90) return kept(c) > 0.06 * FULL ? WHEEL.tilt : 0; return abs(c) > 91 ? WHEEL.tilt : 0; };

// weights, in SI, estimated from the sizes and the kinds of wood and iron
export const LOAD = { water: FULL * WHEEL.scoop.long * CUN ** 3 * 1000, heel: 0.75, scoopI: 0.085, wheelI: 450, rub: 45, beamI: 17, beamM: 12 };
const G = 9.81, ratio = (() => { const f = (TONGUE.x - TONGUE.rod) / (BEAM.rod - BEAM.x); return f; })();
/** Beam angle (head up) for a tongue angle: the rod between them keeps its length. */
export const beamOf = (tongue) => { const pull = (TONGUE.x - TONGUE.rod) * sin(tongue * RAD); return Math.asin(clamp(pull / (BEAM.rod - BEAM.x), -1, 1)) / RAD; };
export const stopLift = (beam) => (BEAM.x - BEAM.head) * sin(beam * RAD), lockAngle = (beam) => beam;          // a link of fixed length joins two levers with their axles above each other: both turn alike
const pinAt = (b, t) => onScoop(WHEEL.pin, b, t), ring = (c, r) => Array.from({ length: 12 }, (_, i) => [c[0] + r * cos(TAU * i / 12), c[1] + r * sin(TAU * i / 12)]);
export const tongueFor = (b, t) => { const p = ring(pinAt(b, t), WHEEL.pin[2]); return least((a) => !overlap(p, tongueShape(a, 12)), 26); };
export const forkFor = (b, t) => { const s = scoopShape(b, t); return least((a) => !overlap(s, forkShape(a, 8)), 12); };
export const lockRFor = (d) => least((a) => [-15, -5].every((g) => !overlap(spokeTip(g + d), lockShapeR(a))), 16);
/** Torque of the loaded scoops about the axle, N m, when the wheel has gone d degrees past a rest. */
export const torque = (d) => { let m = 0; for (let j = 0; j < 9; j++) { const b = j * 10 + d; m += (j ? kept(b) : min(FULL, holds(d + WHEEL.tilt))) / FULL * LOAD.water * G * (WHEEL.pivot + 3.2) * CUN * cos(b * RAD); } return m; };

/** One trip, worked out step by step from the weights: scoop tips off the fork, its pin strikes the tongue, the rod pulls the beam, stop and left lock let one pair of spokes pass, the beam falls back in time. */
export const trip = (() => {
  const dt = 0.0005, rows = []; let t = 0, tip = 0, tipV = 0, d = 0, w = 0, beam = 0, beamV = 0, hit = false, left = null, arrived = null, opened = null, struck = null, bounce = 0;
  const list = (n, h, f) => { const a = Array.from({ length: n + 1 }, (_, i) => f(i * h)); return (x) => { const i = clamp(x / h, 0, n - 1e-6), k = floor(i); return a[k + 1] === 0 && a[k] > 0 ? (i - k < 0.5 ? a[k] : 0) : a[k] + (a[k + 1] - a[k]) * (i - k); }; };
  const byTip = list(50, WHEEL.tilt / 50, (x) => tongueFor(0, x)), byTurn = list(40, 0.25, (x) => tongueFor(x, WHEEL.tilt)), forks = list(50, WHEEL.tilt / 50, (x) => forkFor(0, x));   // contact angles, looked up below
  const arm = 3.4 * CUN, tongueAt = () => (tip < WHEEL.tilt ? byTip(tip) : byTurn(d)), rate = () => (byTip(tip + 0.4) - byTip(tip)) / 0.4;
  let tongue = 0, fork = 0;
  const push = () => rows.push({ t, tip, d: d + bounce, fork, tongue, beam, lockR: 0 });
  let next = 0; const need = spokeTip(5)[2][1] - STOP.bottom + 0.03;
  while (t < 2.2) {
    // scoop
    if (tip < WHEEL.tilt) {
      const lever = LOAD.water * G * arm * cos(tip * RAD) - LOAD.heel, on = byTip(tip); let I = LOAD.scoopI, M = lever;
      if (on > 0) { const k = rate() * ratio; I += LOAD.beamI * k * k; M -= LOAD.beamM * k; if (!hit) { hit = true; struck = t; tipV *= LOAD.scoopI / I; } }
      if (tip < 9) M -= forks(tip) > 0 ? 1.1 : 0;
      tipV += M / I * dt / RAD; tip = min(WHEEL.tilt, tip + tipV * dt);
    }
    // tongue and beam
    const held = left === null ? tongueAt() : 0; if (hit && left === null && held < tongue - 1e-4) left = t;       // the pin slides over the end of the tongue: from here on it falls by itself
    if (left === null) { tongue = held; const b = beamOf(tongue); beamV = (b - beam) / dt; beam = b; }
    else { beamV = beamV > 0 ? min(beamV, 25) : beamV; beamV -= LOAD.beamM / LOAD.beamI / RAD * dt; beam += beamV * dt; if (beam < 0) { beam = 0; beamV = beamV < -4 ? -beamV * 0.12 : 0; } tongue = Math.asin(clamp(sin(beam * RAD) / ratio, 0, 1)) / RAD; }
    fork = left === null && tip < WHEEL.tilt ? forks(tip) : 0;
    // wheel
    if (opened === null && stopLift(beam) > need) opened = t;
    if (opened !== null && arrived === null) { w += (torque(d) - LOAD.rub) / LOAD.wheelI / RAD * dt; d += w * dt; if (d >= WHEEL.step) { d = WHEEL.step; arrived = t; } }
    if (arrived !== null) { const u = t - arrived; bounce = -0.16 * abs(sin(u * 26)) * Math.exp(-u * 9); }
    if (t >= next - 1e-9) { push(); next += 0.01; } t += dt;
  }
  for (const r of rows) if (r.d < WHEEL.step) r.lockR = lockRFor(min(WHEEL.step, r.d));
  const at = (time) => { const i = clamp(time / 0.01, 0, rows.length - 1.001), k = floor(i), f = i - k, a = rows[k], b = rows[k + 1]; return Object.fromEntries(Object.keys(a).map((q) => [q, a[q] + (b[q] - a[q]) * f])); };
  return { rows, at, struck, opened, left, arrived, long: 1.8 };
})();
/** State of the escapement at tick time T (a whole number: a fresh scoop has just come under the spout). share: part of the tick taken by the trip, for a film that shortens the waiting. */
export function escapement(T, share = trip.long / TICK) {
  const k = floor(T + 1e-9), s = max(0, T - k), free = 1 - share, r = s < free ? { ...trip.rows[0] } : trip.at((s - free) / share * trip.long);
  return { ...r, k, turn: (k + r.d / WHEEL.step) * WHEEL.step, water: s < free ? s / free : 1, tripping: s >= free };
}
