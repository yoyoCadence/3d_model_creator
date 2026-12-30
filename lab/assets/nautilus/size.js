// The shell as numbers, in centimetres. Everything hangs on one rule: a third of a turn or a whole one, the shell only gets bigger, never changes shape.
// Measured (one adult Nautilus pompilius, computed tomography): 16.7 cm across, whorl expansion near 3.0, width 0.53 of the diameter, siphuncle about 0.47 of
// the way up, about eight chambers to half a turn; about 30 chambers in all; living chamber 85 to 117 degrees. Soft parts are estimates from photographs.
const { sin, cos, PI, pow, log, hypot, min, max, abs, exp } = Math;
export const TAU = PI * 2, RAD = PI / 180, range = (n, f = (i) => i) => Array.from({ length: n }, (_, i) => f(i)), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => min(b, max(a, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const D = { across: 16.8, W: 3.0, wide: 0.53, end: -60 * RAD, living: 112 * RAD, septa: 31, step: 22.5 * RAD, siph: 0.45, wall: 0.0115, lap: 9.8, at: [0, 20, 4.8], base: { x: 0, z: -3.2, rx: 17, rz: 13.5, h: 2.6 } };
/** Radius of the outer edge at the mouth: the mouth and the point half a turn before it make up the width of the shell. */
export const R = D.across / (1 + 1 / Math.sqrt(D.W));
/** Radius of the keel line after turning by t from the mouth (t < 0 is older shell). */
export const grow = (t) => pow(D.W, t / TAU), rOf = (t) => R * grow(t);
/** Outline of one side, from the navel (v = 0) over the flank to the keel (v = 1): distance from the axis and from the middle plane, as parts of r. */
const PTS = [[0.045, 0.118], [0.046, 0.2], [0.062, 0.29], [0.115, 0.362], [0.2, 0.4], [0.32, 0.419], [0.45, 0.415], [0.58, 0.386], [0.7, 0.342], [0.81, 0.283], [0.9, 0.21], [0.96, 0.138], [0.992, 0.062], [1, 0]];
const CURVE = (() => { const P = [], n = 24, at = (i) => PTS[clamp(i, 0, PTS.length - 1)]; for (let i = 0; i < PTS.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; P.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); } P.push([1, 0]); const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return { P, L: L.map((x) => x / L.at(-1)) }; })();
export function side(v) { const { P, L } = CURVE; let a = 0, b = L.length - 1; v = clamp(v); while (b - a > 1) { const m = (a + b) >> 1; if (L[m] <= v) a = m; else b = m; } const f = (v - L[a]) / (L[b] - L[a] || 1); return [lerp(P[a][0], P[b][0], f), lerp(P[a][1], P[b][1], f)]; }
/** Outward direction of that outline. */
export function sideNormal(v) { const a = side(v - 0.004), b = side(v + 0.004), t = [b[0] - a[0], b[1] - a[1]], l = hypot(...t) || 1; return v > 0.999 ? [1, 0] : [-t[1] / l, t[0] / l]; }
/** Point of the shell: t turned from the mouth, v on the outline, s = +1 near side, −1 far side, deep = how far under the outer face (parts of r). */
export function onShell(t, v, s = 1, deep = 0) { const r = rOf(t), p = side(v), n = deep ? sideNormal(v) : [0, 0], a = (p[0] - n[0] * deep) * r, z = max(0, p[1] - n[1] * deep) * r * s, q = D.end + t; return [a * cos(q), a * sin(q), z]; }
/** The lip is not straight: it runs back under the funnel and beside the eyes. */
export const lip = (v) => 0.07 * exp(-(((v - 0.22) / 0.16) ** 2)) - 0.05 * exp(-(((v - 0.5) / 0.13) ** 2)) + 0.05 * exp(-(((v - 0.76) / 0.12) ** 2)) - 0.17 * smooth(0.84, 1, v);
/** Angles of the walls between the chambers, the newest first. The last two stand closer together, as in a grown animal. */
export const SEPTA = (() => { const out = []; let t = -D.living; for (let i = 0; i < D.septa; i++) { out.push(t); t -= i === 0 ? D.step * 0.62 : i === 1 ? D.step * 0.84 : i > D.septa - 6 ? D.step * 1.25 : D.step; } return out; })(), BORN = SEPTA.at(-1) - 0.5;
/** A wall: s from the older turn (0) to the keel side (1), v along the outline, side as above. It bulges back into the shell. */
export function onSeptum(t, s, v, k = 1, back = 0) { const o = side(v), n = sideNormal(v), w = D.wall * 1.02, i = [o[0] / D.W + n[0] * 0.002, o[1] / D.W + n[1] * 0.002], a = [o[0] - n[0] * w, max(0, o[1] - n[1] * w)], e = smooth(-0.05, 0.4, v), h = 4 * s * (1 - s), x = lerp(i[0], a[0], s), z = lerp(i[1], a[1], s), dt = -0.37 * h * e - back, r = rOf(t), q = D.end + t + dt, g = grow(dt * 0.0); return [x * r * g * cos(q), x * r * g * sin(q), z * r * k]; }
/** The tube through all chambers, in the middle plane. */
export const onTube = (t, h = D.siph) => { const a = lerp(1 / D.W, 1 - D.wall, h) * rOf(t), q = D.end + t; return [a * cos(q), a * sin(q), 0]; };
/** Volume of the shell space between two angles, cm³ (cross-section between a turn and the one before). */
export const AREA = (() => { let a = 0; const n = 800; for (let i = 0; i < n; i++) { const p = side(i / n), q = side((i + 1) / n); a += (q[0] - p[0]) * (p[1] + q[1]) / 2 * 1; } return a * 2; })();
export function volume(t0, t1, n = 200) { let V = 0; const c = 0.52; for (let i = 0; i < n; i++) { const t = lerp(t0, t1, (i + 0.5) / n), r = rOf(t); V += AREA * (1 - 1 / D.W ** 2) * r * r * r * c * (t1 - t0) / n; } return V; }
/** Signed distance (cm, about) from a point in the frame of the shell to its outer face; behind the mouth only. t: angle from the mouth. */
export function deep(x, y, z) { let t = Math.atan2(y, x) - D.end; while (t > PI) t -= TAU; while (t < -PI) t += TAU; const r = rOf(min(t, 0)), a = hypot(x, y) / r, b = abs(z) / r; let d = 9, inside = false; for (let i = 0; i < PTS.length - 1; i++) { const [px, py] = PTS[i], [qx, qy] = PTS[i + 1], ex = qx - px, ey = qy - py, u = clamp(((a - px) * ex + (b - py) * ey) / (ex * ex + ey * ey)), dx = a - px - ex * u, dy = b - py - ey * u; d = min(d, dx * dx + dy * dy); } let k = 0; while (k < PTS.length - 1 && !(a >= PTS[k][0] && a < PTS[k + 1][0])) k++; if (k < PTS.length - 1) inside = b < lerp(PTS[k][1], PTS[k + 1][1], (a - PTS[k][0]) / (PTS[k + 1][0] - PTS[k][0])); return { t, d: Math.sqrt(d) * r * (inside ? -1 : 1) }; }
/** The soft body has a frame of its own at the mouth: f forward out of the shell, d towards the coil, z across. */
export const SOMA = { rho: 0.635 * R, turn: 30 * RAD }, somaAt = [SOMA.rho * cos(D.end), SOMA.rho * sin(D.end), 0];
/** From the frame of the shell at rest to the scene. */
export const world = ([x, y, z]) => [x + D.at[0], y + D.at[1], z + D.at[2]];
/** From the frame of the head to the frame of the shell. */
export const fromHead = ([x, y, z]) => { const c = cos(SOMA.turn), s = sin(SOMA.turn); return [somaAt[0] + x * c - y * s, somaAt[1] + x * s + y * c, z]; };
void log; void abs;
