// The maker's name as pen strokes, so it needs no font: the sheet draws the strokes, the model lays them on the metal as gold leaf.
// Units: x-height = 10, capital = 23, baseline at 0. The slant is added at the end.
import { spline } from '../../kit/geo.js';

const E = [[12.6, 19.2], [11.6, 22.2], [7.6, 23.2], [3.8, 20.6], [4.2, 16.4], [8.4, 13.6], [10.2, 14.4], [8.6, 15], [4.6, 12.4], [1, 8], [0.8, 3], [4.4, -0.4], [9.6, 0.6], [14, 4.6], [18, 9.2]];
const M = [[18, 9.2], [19.6, 10.2], [20.4, 8.6], [20.2, 0]], M2 = [[20.2, 0.6], [20.8, 5.4], [23.6, 9.8], [26, 9], [26.2, 0]], M3 = [[26.2, 0.6], [26.8, 5.4], [29.6, 9.8], [32, 9], [32, 2.6], [33.4, 0], [36, 1.6], [38.4, 6]];
const B = [[38.4, 6], [41.6, 13.4], [43.2, 20], [41.6, 23], [39.6, 19.4], [39.2, 9], [39.6, 2], [42, -0.2], [45.2, 2], [45.8, 6.6], [43.6, 9.6], [44.8, 8.2], [48.6, 7.6]];
const E2 = [[48.6, 7.6], [51.2, 5.4], [53.6, 7.4], [52.8, 10], [50.2, 9.4], [48.8, 5.6], [49.6, 1.4], [52.4, -0.2], [55.6, 1.8], [58.6, 6.4]];
const R = [[58.6, 6.4], [60, 11.4], [61.4, 10], [63.6, 9.4], [64.4, 8.2], [63.8, 3], [65.2, 0], [68.2, 1.4], [71.6, 6.4]];
const SWASH = [[76, -2.6], [58, -4.6], [36, -3.8], [16, -4.4], [3, -6.6], [-2, -5.4], [1, -3.8], [11, -4.6]];

/**
 * Strokes of the name: [{ p: [[x, y], …], w: [half width, …] }], centred on x = 0 and scaled to a total width.
 * Broad-nib rule: a stroke is thick going down and thin going up or sideways.
 */
export function maker(width, { slant = 0.26, thick = 1.15, thin = 0.34, steps = 7 } = {}) {
  const k = width / 78;
  return [E, M, M2, M3, B, E2, R, SWASH].map((s, i) => {
    const f = spline(s), n = (s.length - 1) * steps + 1, raw = Array.from({ length: n }, (_, j) => f(j / (n - 1)));
    const p = raw.map(([x, y]) => [(x + y * slant - 38) * k, y * k]);
    const w = raw.map((_, j) => {
      const a = raw[Math.max(0, j - 1)], b = raw[Math.min(n - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, down = Math.max(0, (a[1] - b[1]) / l), t = j / (n - 1), end = Math.min(1, t * 6, (1 - t) * 6);
      return i === 7 ? (0.16 + 0.85 * Math.sin(t * Math.PI) ** 2) * k : (thin + (thick - thin) * down ** 1.3) * k * (0.45 + 0.55 * end);
    });
    return { p, w };
  });
}
/** Outline of one stroke as a closed polygon, for the drawing. */
export function strokeOutline({ p, w }) {
  const side = (s) => p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - (b[1] - a[1]) / l * w[i] * s, q[1] + (b[0] - a[0]) / l * w[i] * s]; });
  return [...side(1), ...side(-1).reverse()];
}
