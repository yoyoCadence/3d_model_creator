// What a reader sees in the mirrors. No three.js. Everything in the frame of the drum (mm), so that strip and mirrors stand still and only the eye goes round.
import { A, D, FACE, N, RS, TAU, Y0, abs, angle, atan2, cos, floor, hypot, max, min, sin, sqrt } from './size.js';
const H = D.mirror.y1 - D.mirror.y0;
/** Mirror k: its middle line, the direction it faces and the direction along it. */
export const faces = Array.from({ length: N }, (_, k) => { const a = angle(k); return { a, n: [sin(a), 0, cos(a)], u: [cos(a), 0, -sin(a)] }; });
/** The picture of a point p in mirror k: as far behind the glass as p is in front of it. */
export const image = (p, k) => { const { n } = faces[k], d = p[0] * n[0] + p[2] * n[2] - A; return [p[0] - 2 * d * n[0], p[1], p[2] - 2 * d * n[2]]; };
/** A point on the strip: picture coordinate s (0 … 12 along the strip, whole numbers where two pictures meet), height h above its foot. */
export const onStrip = (s, h) => { const a = -(s - 0.5) * TAU / N; return [RS * sin(a), Y0 + h, RS * cos(a)]; };
/** Follows a ray from p along d to what it meets first. Returns [kind, s, h]: 0 strip, 1 wall above it, 2 floor, 3 out into the room. lift: how far the strip has been pulled up. */
export function meet(px, py, pz, dx, dy, dz, lift, out) {
  const a = dx * dx + dz * dz, b = px * dx + pz * dz, c = px * px + pz * pz - RS * RS, t = (-b + sqrt(max(0, b * b - a * c))) / a, y = py + dy * t;
  if (y < D.drum.floor) { const q = (D.drum.floor - py) / dy; out[0] = 2; out[1] = hypot(px + dx * q, pz + dz * q); return out; }
  if (y > max(D.drum.top, Y0 + lift + D.strip.w)) { out[0] = 3; out[1] = dy; return out; }
  const h = y - Y0 - lift; let s = 0.5 - atan2(px + dx * t, pz + dz * t) / TAU * N; if (s < 0) s += N; else if (s >= N) s -= N;
  if (h >= 0 && h <= D.strip.w) { out[0] = 0; out[1] = s; out[2] = h; return out; } if (y > D.drum.top) { out[0] = 3; out[1] = dy; return out; } out[0] = 1; out[1] = s; out[2] = y - D.drum.floor; return out;
}
/** The ray from eye e that strikes mirror k at (x along it, y): where it goes from there. */
export function follow(e, k, x, y, lift = 0) { const { n, u } = faces[k], p = [n[0] * A + u[0] * x, y, n[2] * A + u[2] * x], d = [p[0] - e[0], p[1] - e[1], p[2] - e[2]], q = 2 * (d[0] * n[0] + d[2] * n[2]); return meet(p[0], p[1], p[2], d[0] - q * n[0], d[1], d[2] - q * n[2], lift, [0, 0, 0]); }
/**
 * Paints what mirror k shows into rgba (w × h, first row at the top). e: the eye, or null with a fixed direction dir (parallel view).
 * film: { d, w, h } pixels of the strip, picture 0 at the left, top row first. light: how bright the strip is.
 */
export function paint(rgba, w, h, k, e, dir, film, lift, light, off = 0, stride = w) {
  const { n, u } = faces[k], { d: F, w: fw, h: fh } = film, foot = Y0 + lift, rim = max(D.drum.top, foot + D.strip.w), low = D.drum.floor;
  // seen from above, all rays of one column of pixels go the same way: where they meet the wall, and which picture, has to be worked out only once a column
  for (let i = 0; i < w; i++) {
    const x = ((i + 0.5) / w - 0.5) * FACE, px = n[0] * A + u[0] * x, pz = n[2] * A + u[2] * x; let dx = e ? px - e[0] : dir[0], dz = e ? pz - e[2] : dir[2]; const q = 2 * (dx * n[0] + dz * n[2]); dx -= q * n[0]; dz -= q * n[2];
    const a = dx * dx + dz * dz, b = px * dx + pz * dz, t = (-b + sqrt(max(0, b * b - a * (px * px + pz * pz - RS * RS)))) / a; let s = 0.5 - atan2(px + dx * t, pz + dz * t) / TAU * N; if (s < 0) s += N; else if (s >= N) s -= N; const fx = s / N * fw - 0.5, x0 = floor(fx), ax = fx - x0, ca = ((x0 + fw) % fw) * 4, cb = ((x0 + 1) % fw) * 4, edge = i < 1 || i > w - 2 ? 0.7 : 1;
    const row = H / h, step = row * (1 + t); let o = (i + off) * 4;
    for (let j = 0; j < h; j++, o += stride * 4) {
      const mid = D.mirror.y1 - (j + 0.5) / h * H, dy0 = e ? mid - e[1] : dir[1], ym = mid + dy0 * t, near = min(abs(ym - rim), abs(ym - D.drum.top), abs(ym - low), abs(ym - foot), abs(ym - foot - D.strip.w)) < step, S = near ? 4 : 1; let r = 0, g = 0, c = 0;   // four samples where two things meet, one elsewhere
      for (let q2 = 0; q2 < S; q2++) { const yy = mid + ((q2 + 0.5) / S - 0.5) * row, dy = e ? yy - e[1] : dir[1], y = yy + dy * t, v = y - foot;
        if (y >= low && v >= 0 && v <= D.strip.w) { const fy = max(0, min(fh - 1.001, (1 - v / D.strip.w) * fh - 0.5)), y0 = floor(fy), ay = fy - y0, p = y0 * fw * 4, z = p + fw * 4, k1 = (1 - ax) * (1 - ay), k2 = ax * (1 - ay), k3 = (1 - ax) * ay, k4 = ax * ay, f = light * (0.9 + 0.1 * v / D.strip.w); r += (F[p + ca] * k1 + F[p + cb] * k2 + F[z + ca] * k3 + F[z + cb] * k4) * f; g += (F[p + ca + 1] * k1 + F[p + cb + 1] * k2 + F[z + ca + 1] * k3 + F[z + cb + 1] * k4) * f; c += (F[p + ca + 2] * k1 + F[p + cb + 2] * k2 + F[z + ca + 2] * k3 + F[z + cb + 2] * k4) * f; }
        else if (y < low) { const m = (low - yy) / dy, d = (0.75 + 0.25 * hypot(px + dx * m, pz + dz * m) / RS) * light; r += 44 * d; g += 104 * d; c += 88 * d; } else if (y > D.drum.top) { r += 214; g += 208; c += 196; } else { r += 30 * light; g += 70 * light; c += 60 * light; } }
      rgba[o] = r / S * edge; rgba[o + 1] = g / S * edge; rgba[o + 2] = c / S * edge; rgba[o + 3] = 255; }
  }
}
/** Which mirrors an eye at e (drum frame) can see at all. */
export const seen = (e, k) => e[0] * faces[k].n[0] + e[2] * faces[k].n[2] > A;
