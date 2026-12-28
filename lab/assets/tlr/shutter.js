// Iris and leaf shutter: flat blades that turn on pins around the hole. Outlines and angles are solved, not drawn by eye.
// A blade is described with its pin at (R, 0) seen from the front; blade i is the same one turned by i / N of a circle.
import { hole, STOPS } from './lens.js';
const { sin, cos, atan2, hypot, PI, asin, max, min } = Math, TAU = 2 * PI, RAD = PI / 180;
const arc = (cx, cy, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * cos(a), cy + r * sin(a)]; });
export const turnAbout = ([x, y], px, q) => { const u = x - px, c = cos(q), s = sin(q); return [px + u * c - y * s, u * s + y * c]; };
export const spin = ([x, y], q) => [x * cos(q) - y * sin(q), x * sin(q) + y * cos(q)];

/** Ten blades with a round inner edge. Turned by q about its pin, a blade's edge circle moves off centre and the hole closes to a rounded decagon. */
export const IRIS = { n: 10, R: 13.2, edge: 9.2, wide: 5, from: -9 * RAD, to: 122 * RAD };
const off = (q) => 2 * IRIS.R * sin(q / 2);
/** Hole left between n circles of radius a whose centres sit at distance e: area by its boundary r(angle). */
const holeAt = (e, w) => { let r = 1e9; for (let i = 0; i < IRIS.n; i++) { const b = w - i * TAU / IRIS.n; r = min(r, e * cos(b) + Math.sqrt(max(0, IRIS.edge ** 2 - (e * sin(b)) ** 2))); } return r; };
export const area = (q) => { let s = 0; const e = off(q), m = 720; for (let i = 0; i < m; i++) s += holeAt(e, i * TAU / m) ** 2 / 2 * TAU / m; return s; };
/** Angle of the blades at f/N: the hole has the area the lens needs. */
export const irisAngle = (N) => { const want = PI * hole(N) ** 2; let a = 0, b = 50 * RAD; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (area(m) > want) a = m; else b = m; } return (a + b) / 2; };
export const ANGLES = STOPS.map(irisAngle);
export const irisBlade = () => { const o = IRIS.edge + IRIS.wide, t = 1.1, end = IRIS.to, m = (IRIS.edge + o) / 2 - 0.2; return [...arc(0, 0, IRIS.edge, end, IRIS.from, 40), ...arc((IRIS.edge + o) / 2 * cos(IRIS.from), (IRIS.edge + o) / 2 * sin(IRIS.from), IRIS.wide / 2, IRIS.from - PI, IRIS.from, 10).slice(1, -1), ...arc(0, 0, o, IRIS.from, end - 0.12, 40), [m * cos(end + 0.02 * t), m * sin(end + 0.02 * t)]]; };

/** Five shutter blades. Shut, they cover the hole with some overlap; turned by `open` about their pins, all of them clear it. */
export const LEAF = { n: 5, R: 14.6, clear: 9.7, rim: 10.9, lap: -26 * RAD, pin: 1.7 };
LEAF.open = 2 * asin((LEAF.clear + 0.55) / (2 * LEAF.R));
/** Everything inside this circle (centre c, radius clear + 0.15) would still stand in the hole when the blade is open. */
const forbidden = (() => { const c = turnAbout([0, 0], LEAF.R, -LEAF.open); return { x: c[0], y: c[1], r: LEAF.clear + 0.15 }; })();
export const leafBlade = () => { const { x, y, r } = forbidden, back = atan2(-y, -x), end = back - PI / LEAF.n - LEAF.lap, start = 0;   // the sector opposite the circle's centre
  // where the last radial line meets the circle, close to the middle; and where the rim meets it beside the pin
  const meet = (a) => { const b = x * cos(a) + y * sin(a), d = b * b - (x * x + y * y - r * r); return d < 0 ? null : b + Math.sqrt(d); };
  const tip = meet(end) ?? 0.2, a1 = atan2(tip * sin(end) - y, tip * cos(end) - x), foot = [LEAF.R - LEAF.pin, 0]; let a0 = atan2(foot[1] - y, foot[0] - x); while (a0 - a1 > PI) a0 -= TAU; while (a1 - a0 > PI) a0 += TAU; a0 -= 0.32;
  const outer = Array.from({ length: 41 }, (_, i) => { const u = i / 40, w = end * u, v = min(1, u / 0.55), k = v * v * (3 - 2 * v), rr = LEAF.R + LEAF.pin - (LEAF.R + LEAF.pin - LEAF.rim) * k; return [rr * cos(w), rr * sin(w)]; });   // the outer edge runs in from the pin to just outside the hole
  return [...arc(x, y, r, a1, a0, 40), ...arc(LEAF.R, 0, LEAF.pin, PI, 0, 14), ...outer.slice(1)]; };
/** Outline of blade i, turned by q (0 = shut). */
export const leafAt = (i, q) => leafBlade().map((p) => spin(turnAbout(p, LEAF.R, q), i * TAU / LEAF.n));
export const irisAt = (i, q) => irisBlade().map((p) => spin(turnAbout(p, IRIS.R, q), i * TAU / IRIS.n));
export const inside = ([x, y], poly) => { let k = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i], [c, d] = poly[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) k = !k; } return k; };
export const reach = (poly) => max(...poly.map(([x, y]) => hypot(x, y)));
