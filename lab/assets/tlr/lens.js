// The lens: a Cooke triplet (three single glasses, crown · flint · crown), 75 mm, f/3.5. All lengths in mm.
// Distances here run along the axis from the film (s = 0) towards the subject. The well-known 50 mm textbook triplet, made half as large again.
const { sqrt, abs } = Math, S = 1.5;
/** Surfaces from the subject side to the film: radius (+ = bulges towards the subject), distance to the next one, glass behind it. */
export const RAW = [[22.01359, 3.25896, 1.62041], [-435.76044, 6.00755, 1], [-22.21328, 0.99997, 1.62004], [20.29192, 4.75041, 1], [79.6836, 2.95208, 1.62041], [-18.39533, 42.20778, 1]].map(([r, t, n]) => ({ r: r * S, t: t * S, n }));
export const FAST = 3.5, STOPS = [3.5, 4, 5.6, 8, 11, 16, 22], SPEEDS = [1, 2, 4, 8, 15, 30, 60, 125, 250, 500];

/** One ray from p in direction d through the glasses. Axis = z, light goes -z; vertices at the given heights. null when it misses. */
const ray = (p, d, surf, stop) => { let n0 = 1; const path = [p]; let through = null;
  for (const s of surf) { const c = s.z - s.r, oz = p[2] - c, b = p[0] * d[0] + p[1] * d[1] + oz * d[2], q = p[0] ** 2 + p[1] ** 2 + oz * oz - s.r * s.r, disc = b * b - q; if (disc < 0) return null;
    const t0 = -b - sqrt(disc), t1 = -b + sqrt(disc), pick = [t0, t1].filter((t) => abs(p[2] + t * d[2] - s.z) < abs(s.r)).sort((x, y) => abs(p[2] + x * d[2] - s.z) - abs(p[2] + y * d[2] - s.z))[0]; if (pick == null) return null;
    if (stop != null && !through && p[2] > stop && p[2] + pick * d[2] < stop) { const k = (stop - p[2]) / d[2]; through = [p[0] + k * d[0], p[1] + k * d[1]]; }
    p = [p[0] + pick * d[0], p[1] + pick * d[1], p[2] + pick * d[2]]; path.push(p); let nx = p[0] / s.r, ny = p[1] / s.r, nz = (p[2] - c) / s.r, cos = -(d[0] * nx + d[1] * ny + d[2] * nz); if (cos < 0) { nx = -nx; ny = -ny; nz = -nz; cos = -cos; }
    const m = n0 / s.n, k = 1 - m * m * (1 - cos * cos); if (k < 0) return null; const w = m * cos - sqrt(k); d = [m * d[0] + w * nx, m * d[1] + w * ny, m * d[2] + w * nz]; n0 = s.n; }
  return { p, d, path, through }; };
const place = (back) => { let z = back + RAW.slice(0, 5).reduce((a, s) => a + s.t, 0); return RAW.map((s) => { const q = { ...s, z }; z -= s.t; return q; }); };
const at0 = place(0), thin = ray([0.01, 0, 100], [0, 0, -1], at0);
/** Focal length, and how far the last glass stands from the film at infinity (both from a ray close to the axis). */
export const F = 0.01 / (-thin.d[0] / -thin.d[2]), BACK = thin.p[0] / (-thin.d[0] / -thin.d[2]);
export const SURF = place(BACK), LENGTH = SURF[0].z - SURF[5].z, STOP = SURF[4].z + 3.2, EDGE = [13, 13, 10.4, 10.4, 12, 12];
/** Any ray through the lens standing at ext; film = where it meets the film. */
export const trace = (p, d, ext = 0, stop = STOP) => { const r = ray(p, d, SURF.map((s) => ({ ...s, z: s.z + ext })), stop + ext); if (!r) return null; const k = -r.p[2] / r.d[2]; return { ...r, film: [r.p[0] + k * r.d[0], r.p[1] + k * r.d[1]] }; };
// the same glasses seen from the film side, for the front principal plane
const front = (() => { let z = LENGTH; const rs = []; for (let i = 5; i >= 0; i--) { rs.push({ r: -RAW[i].r, z, n: i ? RAW[i - 1].n : 1 }); if (i) z -= RAW[i - 1].t; } const r = ray([0.01, 0, 100], [0, 0, -1], rs); return (r.p[0] / (-r.d[0] / -r.d[2])); })();
/** Distance between the two principal planes, front one towards the subject. */
export const GAP = BACK + LENGTH + front - F - F;
/** Lens travel that makes a subject at distance u (from the film) sharp. */
export const travel = (u) => { if (!isFinite(u)) return 0; let e = 0; for (let i = 0; i < 40; i++) e = F * F / (u - e - F - GAP - F); return e; };
export const NEAR = 1000, REACH = travel(NEAR), distance = (e) => e < 1e-6 ? Infinity : F * F / e + e + 2 * F + GAP;
/** Blur disc on the film, mm, for a subject whose sharp travel is es, with the lens at e and stopped to N. */
export const blur = (es, e, N) => F / N * abs(e - es) / (F + es);
/** Radius of the iris hole for f/N: the bundle that enters 1/N of the focal length wide, measured where it crosses the stop. */
const cross = trace([F / FAST / 2, 0, 200], [0, 0, -1]); const squeeze = cross.through[0] / (F / FAST / 2);
export const hole = (N) => F / N / 2 * squeeze;
