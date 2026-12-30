// Shape of one case half, without three.js: sheet.js draws it, parts.js skins it, check.mjs measures against it.
// It is a height field over the seam plane: a round hoop that follows the tubes, a flat pressed recess in the middle with one constant
// foot radius, and on top a straight collar that laps over the manifold body, with a clear ledge where the collar meets the hoop.
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smax = (a, b, k) => { const h = clamp(0.5 + 0.5 * (a - b) / k); return lerp(b, a, h) + k * h * (1 - h); }, smin = (a, b, k) => -smax(-a, -b, k);

/** D: dimensions of the sheet, P: half path of the tube. Heights y are measured from the pipe centre line, x is mirrored. */
export function caseShape(D, P) {
  const { r: R, web, lap, ledge, slope, foot, top } = D.hoop, T = D.tube, b = P.at(P.L), c = [P.flat, T.bottom + T.R], dir = [b.tx, b.ty], out = [b.ty, -b.tx]; // out: normal of the leg, away from the loop
  const COL = { x: D.body.x + 3, a: 37, z: D.body.z + 3 };              // the collar: straight front, elliptic ends in plan, 3 mm larger than the body
  /** Signed distance to the tube axis, + outside the loop. */
  const line = (x, y) => { const X = Math.abs(x), leg = (X - c[0]) * out[0] + (y - c[1]) * out[1], low = c[1] - y, u = (X - c[0]) * dir[0] + (y - c[1]) * dir[1]; if (leg <= 0 && low <= 0) return Math.max(leg, low) - T.R; if (X <= c[0] && low > 0) return low - T.R; if (u >= 0) return leg - T.R; return Math.hypot(X - c[0], y - c[1]) - T.R; };
  // the recess: a triangle with rounded corners. Its edge is where the round hoop has come down to the height of the web
  const d0 = Math.sqrt(R * R - web * web), at = (d, y) => { const k = (y - b.y) / b.ty; return b.x + b.tx * k - d / out[0]; }, in0 = d0 + foot, yb = T.bottom + in0, yt = top - foot, V = [[at(in0, yb), yb], [at(in0, yt), yt]]; // skeleton: the edge moved in by its corner radius
  const near = (x, y) => { // nearest point of the skeleton; null inside it
    const X = Math.abs(x), s = x < 0 ? -1 : 1, seg = (p, q) => { const ux = q[0] - p[0], uy = q[1] - p[1], t = clamp(((X - p[0]) * ux + (y - p[1]) * uy) / (ux * ux + uy * uy)); return [p[0] + ux * t, p[1] + uy * t]; };
    if (y >= yb && y <= yt && (X - V[0][0]) * out[0] + (y - V[0][1]) * out[1] <= 0) return null;
    return [seg([0, yb], V[0]), seg(V[0], V[1]), seg([0, yt], V[1])].map((q) => [s * q[0], q[1], Math.hypot(X - q[0], y - q[1])]).sort((p, q) => p[2] - q[2])[0];
  };
  /** Square of the height, negative outside the outline (a square root has no slope to work with at the seam). */
  const hoop = (x, y) => { const s = line(x, y); if (s >= 0) return R * R - s * s; const q = near(x, y), d = q ? Math.max(0, d0 + foot - q[2]) : d0 + foot; return R * R - d * d; }; // inside the loop the distance to the recess counts: the same round flank all the way, and a flat crown where corners leave room
  const collar = (x, y) => { const t = -ledge - y, m = (t + Math.sqrt(t * t + 6)) / 2 / slope, u = Math.min(1, (COL.x + m - Math.abs(x)) / (COL.a + m)); return (COL.z + m) ** 2 * (1 - (1 - u) ** 2); }; // below the ledge line it runs out sideways
  const sq = (x, y) => { const h = smin(hoop(x, y), collar(x, y), 1500); return line(x, y) < -40 ? smax(Math.sqrt(Math.max(0, h)), web, 15) ** 2 : h; };
  const z = (x, y) => Math.sqrt(Math.max(0, sq(x, y)));
  /** Outward normal of the skin, from the field itself: the light then shows the shape and not the mesh. */
  const normal = (x, y) => { const e = 0.2, h = z(x, y), a = -(sq(x + e, y) - sq(x - e, y)) / (2 * e), q = -(sq(x, y + e) - sq(x, y - e)) / (2 * e), l = Math.hypot(a, q, 2 * h) || 1; return [a / l, q / l, 2 * h / l]; };
  /** Half width of the outline at height y (only on the collar, the ledge and the upper leg). */
  const wide = (y) => { let a = 150, e = 330; for (let i = 0; i < 40; i++) { const mid = (a + e) / 2; if (sq(mid, y) > 0) a = mid; else e = mid; } return a; };
  /** The crest: where the ledge has reached the hoop. q = -1 … 1 across the case; returns [x, y]. */
  function crest(q) { let y = -ledge - 6; for (let k = 0; k < 12; k++) { const x = Math.abs(q) * wide(y); let a = -ledge, e = -ledge - 24; for (let i = 0; i < 30; i++) { const mid = (a + e) / 2; if (collar(x, mid) < hoop(x, mid)) a = mid; else e = mid; } y = a; } return [q * wide(y), y]; }
  /** The welded seam seen from the front, right half: from the collar over the ledge and round to the middle of the bottom. n points on the part that follows the tube; low: start below the ledge. */
  function half(n = 60, low = false) {
    const o = [], y0 = low ? crest(1)[1] : -lap; for (let y = y0; y > -128; y -= y > -56 ? 4 : y > -90 ? 1 : 4) o.push([wide(y), y]);
    let s0 = P.L; while (P.at(s0).y - P.at(s0).tx * R > o[o.length - 1][1] - 3) s0 -= 1; for (let i = 0; i <= n; i++) { const q = P.at(s0 * (1 - i / n)); o.push([q.x + q.ty * R, q.y - q.tx * R]); } return o;
  }
  /** Edge of the recess, right half from the middle of the top to the middle of the bottom. */
  const recess = (n = 24) => { const turn = Math.atan2(out[1], out[0]), arc = (p, a0, a1) => Array.from({ length: n }, (_, i) => { const a = lerp(a0, a1, i / (n - 1)); return [p[0] + foot * Math.cos(a), p[1] + foot * Math.sin(a)]; }); return [[0, top], ...arc(V[1], Math.PI / 2, turn), ...arc(V[0], turn, -Math.PI / 2), [0, yb - foot]]; };
  return { z, normal, half, wide, crest, recess, near, foot, collar: COL, mid: [0, (yb + yt) / 2 - 20] };
}
