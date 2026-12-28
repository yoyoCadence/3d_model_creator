// The pinwheel calculator, as mechanism and as arithmetic. Lengths in mm; angles in degrees, from the front (+z) upwards (+y), as seen from the right.
// One turn of the crank: the pins that stand out push the number wheels on (rotor at 140…220), then the carry pins of places 1, 2, 3 … come by one after the other (232…340).
const { sin, cos, min, max, abs, sqrt, PI } = Math; export const RAD = PI / 180, TAU = 2 * PI, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const PITCH = 10, SET = 7, RES = 11, CNT = 4;                         // distance of the places; digits of setting, result, counter (= positions of the carriage)
export const ROTOR = { y: 62, z: -12, r: 24.6, tip: 28.3, lever: 38.4 }, STEP = 10;   // STEP: rotor angle from pin to pin, and per digit of a lever
export const X = (j) => 52 - PITCH * j, XC = (j) => -88 - PITCH * j, BELL = -68;     // rotor places of result and counter, and the bell between them
export const polar = (o, r, a) => ({ y: o.y + r * sin(a * RAD), z: o.z + r * cos(a * RAD) });
export const CONTACT = -42, AXES = 41.8, MID = { n: 18, r: 13.5, tip: 14.6, ...polar(ROTOR, AXES, CONTACT) }, TOWARDS = -14, NUM = { n: 10, r: 7.5, drum: 10.4, ...polar(MID, 21, TOWARDS) };   // middle gears; number wheels (carriage)

// ---------------------------------------------------------------- where things sit on the rotor (local angles), and when they meet the middle gear
export const pinAt = (n) => CONTACT + 180 + 40 - STEP * (n - 1), carryAt = (j, dir) => CONTACT + 180 - dir * (52.5 + 11.9 * (j - 1)), leverAt = (d) => 96 - STEP * d;
const wrap = (a) => (a % 360 + 360) % 360, near = (a) => wrap(a + 180) - 180;
export const meets = (a, dir) => wrap(dir * (CONTACT - a));
/** How far pin n stands out when its lever is at v (0…9): the step in the setting ring passes one pin after the other. */
export const pinOut = (n, v) => ease(n - 0.95, n - 0.05, v);
/** Teeth a single pin has pushed the middle gear on when it is q degrees past the line of centres. Up to 4° measured from the shapes of the teeth (check.mjs does it again); then the click spring takes over. */
const LAW = [0, 0.014, 0.117, 0.217, 0.314, 0.406, 0.5, 0.59, 0.675];         // q = -4 … 4
export const push = (q) => { if (q <= -4) return 0; if (q < 4) { const i = Math.floor(q + 4); return LAW[i] + (LAW[i + 1] - LAW[i]) * (q + 4 - i); } const t = clamp((q - 4) / 2.6), a = 0.325, m = 0.083 * 2.6; return 0.675 + a * t * t * (3 - 2 * t) + m * t * (1 - t) * (1 - t); };

// ---------------------------------------------------------------- the carry: a lobe on the number wheel throws a hammer, the hammer pushes the carry pin of the next place sideways into the gear's plane
export const HAMMER = { ...polar(ROTOR, 41, CONTACT - 38), head: 28.5, half: 8, face: 1.05, nose: 0.8, noseR: 7.4, noseA: 124 }, LOBE = { base: 5.4, tip: 8.3, half: 14, at: 126 };   // LOBE.at: where the lobe stands half-way between 9 and 0. Found by search: throws early in both directions, never steeper than 0.6 degrees per degree, and lets the carriage out at 0 as well as at 9
const lobeR = (v) => abs(v) >= LOBE.half ? LOBE.base : LOBE.base + (LOBE.tip - LOBE.base) * ease(1, 0.05, abs(v) / LOBE.half);
export const lobeShape = (n = 1) => { const p = []; for (let a = -180; a < 180; a += abs(a) < LOBE.half + 1 ? 1 / n : 6) p.push([lobeR(a) * cos(a * RAD), lobeR(a) * sin(a * RAD)]); return p; };
/** Angle by which the hammer has to give way when the lobe stands at A: the nose is a small circle that swings round the hammer's shaft. */
const giveWay = (() => { const n0 = [NUM.z + HAMMER.noseR * cos(HAMMER.noseA * RAD) - HAMMER.z, NUM.y + HAMMER.noseR * sin(HAMMER.noseA * RAD) - HAMMER.y], pts = Array.from({ length: 4 * LOBE.half + 1 }, (_, i) => i / 2 - LOBE.half).map((a) => [lobeR(a), a]);
  const free = (q, A) => { const c = cos(q * RAD), s = sin(q * RAD), z = HAMMER.z + n0[0] * c - n0[1] * s - NUM.z, y = HAMMER.y + n0[0] * s + n0[1] * c - NUM.y, r = sqrt(z * z + y * y); return r > lobeR(near(Math.atan2(y, z) / RAD - A)) && r - LOBE.base >= HAMMER.nose && pts.every(([R, a]) => { const t = (A + a) * RAD; return (z - R * cos(t)) ** 2 + (y - R * sin(t)) ** 2 >= HAMMER.nose ** 2; }); };
  return (A) => { if (free(0, A)) return 0; let a = 0, b = 8; for (let i = 0; i < 22; i++) { const c = (a + b) / 2; if (free(c, A)) b = c; else a = c; } return b; }; })();
const PASS = [1, -1].map((d) => { let m = 0; return Array.from({ length: 37 }, (_, v) => m = max(m, giveWay(LOBE.at + d * (v - 18)))); });      // a thrown hammer stays where it is until the rotor puts it back
export const THROW = min(PASS[0][36], PASS[1][36]);
/** Hammer (0 = at rest, 1 = thrown) when its wheel has turned v degrees of the step from 9 to 0 (dir = 1) or from 0 to 9 (-1). */
export const thrown = (v, dir) => { v = clamp(v, 0, 35.999); const i = Math.floor(v), l = PASS[dir > 0 ? 0 : 1]; return min(1, (l[i] + (l[i + 1] - l[i]) * (v - i)) / THROW); };
export const PLOUGH = [HAMMER.half, 4], REST = 1.95, IN = 0.2, THICK = 0.85, RESET = [7.5, 11.5], LOBE2 = 19.5;    // the wedge of the hammer's head works from 8° to 4° before the line of centres and moves the pin from REST to IN, measured across the gear's plane; THICK: half the thickness of pins and gears; the lobe behind the carry pin puts the hammer back

// ---------------------------------------------------------------- one turn
/** Everything one turn does. dials: digits of the number wheels (index 0 = units); set: digits on the pinwheels; shift: places the carriage stands to the right. one = true: the counter, which has a single fixed tooth. */
export function turn(dials, set, shift, dir, one = false) {
  const n = dials.length, steps = dials.map(() => []), hammers = [], out = dials.slice(); let carry = null;
  for (let j = 0; j + shift < n; j++) { const i = j + shift, list = []; if (one) { if (!j) list.push(180); } else for (let k = 1; k <= (set[j] ?? 0); k++) list.push(meets(pinAt(k), dir)); if (carry != null) list.push(meets(carryAt(j, dir), dir)); list.sort((a, b) => a - b); steps[i] = list;
    carry = null; list.forEach((f, k) => { const before = out[i]; out[i] = (before + dir + 10) % 10; if (dir > 0 ? before === 9 : before === 0) { carry = f; hammers[j] = { i, k }; } }); }
  return { at: dials.slice(), dials: out, steps, hammers, over: carry, dir, shift };
}
/** Position of wheel i, in digits (not wrapped), when the rotor has turned by f degrees. */
export const wheelAt = (T, i, f) => T.at[i] + T.dir * T.steps[i].reduce((s, g) => s + push(f - g), 0);
/** Hammer j (between places j and j + 1): 0 = clear of the rotor, 1 = thrown. */
export const hammerAt = (T, j, f) => { const h = T.hammers[j]; if (!h) return 0; const moved = T.dir * (wheelAt(T, h.i, f) - T.at[h.i]) - h.k, g = meets(carryAt(j + 1, T.dir), T.dir); return thrown(moved * 36, T.dir) * (1 - ease(g + RESET[0], g + RESET[1], f)); };
/** Carry pin of place j for direction side: 0 = beside the gears, 1 = in their plane. */
export const carryPin = (T, j, side, f) => { if (side !== T.dir) return 0; const h = hammerAt(T, j - 1, f); return h && h * clamp((PLOUGH[0] - abs(near(f - meets(carryAt(j, side), side)))) / (PLOUGH[0] - PLOUGH[1])); };

// ---------------------------------------------------------------- shapes of teeth: outlines [z, y] seen from the right, tooth 0 along +z
const gear = (n, prof) => { const p = []; for (let i = 0; i < n; i++) { const a = i * TAU / n; for (const [q, h] of prof) p.push([q * cos(a - h / q), q * sin(a - h / q)]); for (const [q, h] of [...prof].reverse()) p.push([q * cos(a + h / q), q * sin(a + h / q)]); } return p; };
export const midGear = () => gear(MID.n, [[11.7, 1.5], [12.6, 1.2], [13.5, 0.95], [14.1, 0.62], [MID.tip, 0.25]]), numGear = () => gear(NUM.n, [[5.7, 1.55], [6.6, 1.25], [7.5, 0.98], [8.1, 0.62], [8.6, 0.25]]);
export const PIN = { root: 14.5, half: 0.95, in: 3.9 }, pinShape = (r0 = PIN.root) => { const h = PIN.half, t = ROTOR.tip; return [[r0, -h], [t - 1.3, -h], [t - 0.4, -h * 0.85], [t, -0.5], [t, 0.5], [t - 0.4, h * 0.85], [t - 1.3, h], [r0, h]]; };
const arc = (r, a0, a1, k) => Array.from({ length: k }, (_, i) => { const a = (a0 + (a1 - a0) * i / (k - 1)) * RAD; return [r * cos(a), r * sin(a)]; }), ccw = (o) => o.reduce((q, a, i) => { const b = o[(i + 1) % o.length]; return q + a[0] * b[1] - b[0] * a[1]; }, 0) < 0 ? [...o].reverse() : o;
/** The slot in a setting ring, lever at 0: two radii with a step between them. Studs of pins that the step has passed run in the outer part. Its middle line is the way of the studs, STUD = [radius when in, when out, of the stud], 0.2 mm of air on either side. */
export const STUD = [PIN.root + 2.1 - PIN.in, PIN.root + 2.1, 0.75], grooveShape = (k = 1) => { const w = STUD[2] + 0.2, at = (a) => STUD[0] + (STUD[1] - STUD[0]) * pinOut(1, 1 + (a - 188) / 10), edge = (s) => { const p = []; for (let a = 90; a <= 274; a += a > 172 && a < 194 ? 0.5 / k : 6 / k) { let r = s > 0 ? 0 : 99; for (let d = -5; d <= 5; d += 0.1) { const c = at(a + d), h = w * w - (c * sin(d * RAD)) ** 2; if (h >= 0) r = s > 0 ? max(r, c * cos(d * RAD) + sqrt(h)) : min(r, c * cos(d * RAD) - sqrt(h)); } p.push([r * cos(a * RAD), r * sin(a * RAD)]); } return p; }; return ccw([...edge(1), ...edge(-1).reverse()]); };
/** Outlines of a hammer, [z, y] from its shaft: the wedge that pushes the pin, the stem, the arm that passes under the shaft of the middle gears, the nose on the lobe. */
export const hammerShape = (k = 9) => { const H = HAMMER, rel = (p) => [p.z - H.z, p.y - H.y], edge = (r, q) => Array.from({ length: q }, (_, i) => rel(polar(ROTOR, r, CONTACT - H.half - 0.2 + 2 * (H.half + 0.2) * i / (q - 1)))), nose = rel(polar(NUM, H.noseR, H.noseA)), out = rel(polar(NUM, H.noseR + 3.3, H.noseA)), top = rel(polar(ROTOR, H.head + 5, CONTACT));
  const bone = (pts, w) => { const L = [], R = []; pts.forEach((p, i) => { const a = pts[max(0, i - 1)], b = pts[min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = sqrt(dx * dx + dy * dy), o = [-dy / l * w[i], dx / l * w[i]]; L.push([p[0] + o[0], p[1] + o[1]]); R.push([p[0] - o[0], p[1] - o[1]]); }); return ccw([...L, ...R.reverse()]); };
  return { head: ccw([...edge(H.head, k), ...edge(H.head + 3.4, k).reverse()]), stem: bone([[0, 0], [top[0] * 0.55 + 1.2, top[1] * 0.5], top], [2.1, 1.5, 2.2]), arm: bone([[0, 0], [15, 2.6], [25, 5], out, nose], [2.1, 1.7, 1.4, 0.95, 0.45]), nose }; };
/** Turning of the gears, degrees, when a wheel stands at w digits: at rest a tooth of the middle gear faces the rotor, and the number gear's gap stands before a tooth of it. */
export const midTurn = (w) => CONTACT + 180 - w * 360 / MID.n, numTurn = (w) => NUM0 + w * 360 / NUM.n, NUM0 = (() => { const off = near((TOWARDS - midTurn(0)) * MID.n) / MID.n; return TOWARDS + 180 + 180 / NUM.n + off * MID.n / NUM.n; })();

// ---------------------------------------------------------------- the click springs: a small roller on a leaf drops between two teeth of every middle gear and finishes what a pin has begun
export const CLICK = { a: -52, roller: 1.1, long: 12, bend: 2.2 };
const teeth = (() => { const G = midGear(), k = 6; return G.flatMap((a, i) => { const b = G[(i + 1) % G.length]; return Array.from({ length: k }, (_, q) => [a[0] + (b[0] - a[0]) * q / k, a[1] + (b[1] - a[1]) * q / k]); }); })();
/** Does a roller at [z, y] from the middle gear's axis touch no tooth when a wheel stands at w digits? */
const misses = (z, y, w) => { const t = -midTurn(w) * RAD, c = cos(t), s = sin(t), u = z * c - y * s, v = z * s + y * c; return teeth.every(([a, b]) => (a - u) ** 2 + (b - v) ** 2 >= CLICK.roller ** 2); };
const least = (free, a, b) => { for (let i = 0; i < 24; i++) { const c = (a + b) / 2; if (free(c)) b = c; else a = c; } return b; }, dir = [cos(CLICK.a * RAD), sin(CLICK.a * RAD)], deep = least((r) => misses(r * dir[0], r * dir[1], 0), 12.5, 16);          // how far from the axis the roller lies between two teeth
Object.assign(CLICK, { z: MID.z + deep * dir[0] + CLICK.long * dir[1], y: MID.y + deep * dir[1] - CLICK.long * dir[0] });          // foot of the leaf: square to the way of the roller
/** Outline of the leaf, [z, y] from its foot, and the place of its roller. Bent away from the gear, so that it clears the next tooth. */
export const leafShape = (k = 12) => { const to = [MID.z + deep * dir[0] - CLICK.z, MID.y + deep * dir[1] - CLICK.y], at = (t, w) => { const b = CLICK.bend * sin(PI * t) + 0.85 * t ** 4 + w; return [to[0] * t + dir[0] * b, to[1] * t + dir[1] * b]; }, l = Array.from({ length: k }, (_, i) => i / (k - 1)); return { leaf: ccw([...l.map((t) => at(t, 0.2)), ...l.reverse().map((t) => at(t, -0.2))]), roller: to }; };
const GIVE = Array.from({ length: 41 }, (_, i) => { const { roller: [z, y] } = leafShape(2), free = (h) => { const c = cos(h * RAD), s = sin(-h * RAD); return misses(CLICK.z + z * c - y * s - MID.z, CLICK.y + z * s + y * c - MID.y, i / 40); }; return i % 40 ? least(free, 0, 14) : 0; });
/** Degrees by which the leaf gives way when a wheel stands at w digits. */
export const clickTurn = (w) => { const t = (w - Math.floor(w)) * 40, i = min(39, Math.floor(t)); return GIVE[i] + (GIVE[i + 1] - GIVE[i]) * (t - i); };

// ---------------------------------------------------------------- numbers
export const toDigits = (v, n) => { const d = []; for (let i = 0; i < n; i++) { d.push(v % 10); v = Math.floor(v / 10); } return d; }, toNumber = (d) => d.reduceRight((s, q) => s * 10 + q, 0);
