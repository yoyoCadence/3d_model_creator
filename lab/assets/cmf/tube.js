// The bent measuring tube as a line and as a beam model. No three.js: the drawing, the physics, the model and check.mjs all use it.
//
// Out-of-plane vibration of a plane, bent tube = a "grillage": every node has a displacement w (across the plane of the tube)
// and two rotations rx, ry about the in-plane axes. Bending uses EI, twisting uses GJ. Only half the tube is solved: the drive mode is
// symmetric about the middle, the Coriolis twist is antisymmetric.

/** Centre line of one tube in its own plane, half of it: from the middle of the bend (x = 0) out round the corner and up the leg to the manifold.
 *  t: { bottom, corner, R, top: [x, y] }. Returns s => { x, y, tx, ty, bend } (s in mm from the middle) and the half length. */
export function halfPath({ bottom, corner, R, top }) {
  const dx = top[0] - corner, dy = top[1] - bottom, l = Math.hypot(dx, dy), lx = dx / l, ly = dy / l; // direction of the leg, upward
  const turn = Math.acos(lx), cut = R * Math.tan(turn / 2), flat = corner - cut, arc = R * turn, leg = l - cut, L = flat + arc + leg;
  const at = (s) => {
    if (s <= flat) return { x: s, y: bottom, tx: 1, ty: 0, bend: 0 };
    if (s <= flat + arc) { const a = (s - flat) / R; return { x: flat + R * Math.sin(a), y: bottom + R * (1 - Math.cos(a)), tx: Math.cos(a), ty: Math.sin(a), bend: 1 }; }
    const q = s - flat - arc; return { x: corner + lx * (cut + q), y: bottom + ly * (cut + q), tx: lx, ty: ly, bend: 0 };
  };
  return { at, L, flat, arc, leg };
}

const zeros = (n) => Array.from({ length: n }, () => new Float64Array(n));
/** Gauss elimination with partial pivoting; A and b are overwritten. */
function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let k = i + 1; k < n; k++) { const f = A[k][i] / A[i][i]; if (f) { for (let j = i; j < n; j++) A[k][j] -= f * A[i][j]; b[k] -= f * b[i]; } }
  }
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < n; j++) s -= A[i][j] * b[j]; b[i] = s / A[i][i]; } return b;
}

/** Stiffness, mass and Coriolis matrices of the half tube. SI units inside (m, kg, N).
 *  sec: { od, id } mm; mt: { E, G, rho }; fluid density rhoF; lumps: [{ s, kg }] on the half tube (halve what sits in the middle). */
function assemble(path, sec, mt, rhoF, lumps, marks, size) {
  const ro = sec.od / 2000, ri = sec.id / 2000, I = Math.PI / 4 * (ro ** 4 - ri ** 4), J = 2 * I, As = Math.PI * (ro ** 2 - ri ** 2), Af = Math.PI * ri ** 2, mL = As * mt.rho + Af * rhoF;
  // a thin tube flattens in a bend and gets softer there: flexibility factor k = 1.65 / h, h = t R / r² (ASME B31.3 appendix D)
  const t = ro - ri, rm = (ro + ri) / 2, h = t * path.R / 1000 / rm ** 2, soft = Math.max(1, 1.65 / h);
  // a node falls exactly on every place that matters: ends of the bend, brace bars, coils
  const stops = [...new Set([0, path.flat, path.flat + path.arc, path.L, ...marks].map((x) => Math.round(x * 1e4) / 1e4))].sort((a, b) => a - b), S = [0];
  for (let i = 1; i < stops.length; i++) { const k = Math.max(1, Math.round((stops[i] - stops[i - 1]) / size)); for (let j = 1; j <= k; j++) S.push(stops[i - 1] + (stops[i] - stops[i - 1]) * j / k); }
  const N = S.length - 1, n = 3 * (N + 1), K = zeros(n), M = zeros(n), C = zeros(n), nodes = S.map((x) => ({ s: x, ...path.at(x) })), near = (x) => { let b = 0; for (let i = 0; i <= N; i++) if (Math.abs(S[i] - x) < Math.abs(S[b] - x)) b = i; return b; };
  for (let e = 0; e < N; e++) {
    const a = nodes[e], b = nodes[e + 1], ex = (b.x - a.x) / 1000, ey = (b.y - a.y) / 1000, l = Math.hypot(ex, ey), c = ex / l, s = ey / l, mid = path.at((a.s + b.s) / 2), EI = mt.E * I / (mid.bend ? soft : 1), GJ = mt.G * J, k = EI / l ** 3, m = mL * l / 420, tr = As * mt.rho * (ro * ro + ri * ri) / 2 * l / 6;
    // local order: w, twist, slope dw/ds at each end
    const kl = [[12 * k, 0, 6 * l * k, -12 * k, 0, 6 * l * k], [0, GJ / l, 0, 0, -GJ / l, 0], [6 * l * k, 0, 4 * l * l * k, -6 * l * k, 0, 2 * l * l * k], [-12 * k, 0, -6 * l * k, 12 * k, 0, -6 * l * k], [0, -GJ / l, 0, 0, GJ / l, 0], [6 * l * k, 0, 2 * l * l * k, -6 * l * k, 0, 4 * l * l * k]];
    const ml = [[156 * m, 0, 22 * l * m, 54 * m, 0, -13 * l * m], [0, 2 * tr, 0, 0, tr, 0], [22 * l * m, 0, 4 * l * l * m, 13 * l * m, 0, -3 * l * l * m], [54 * m, 0, 13 * l * m, 156 * m, 0, -22 * l * m], [0, tr, 0, 0, 2 * tr, 0], [-13 * l * m, 0, -3 * l * l * m, -22 * l * m, 0, 4 * l * l * m]];
    // integral of N_i N_j' ds: the Coriolis load of a unit mass flow is -2 (dw/dt)' per length
    const cl = [[-0.5, 0, l / 10, 0.5, 0, -l / 10], [0, 0, 0, 0, 0, 0], [-l / 10, 0, 0, l / 10, 0, -l * l / 60], [-0.5, 0, -l / 10, 0.5, 0, l / 10], [0, 0, 0, 0, 0, 0], [l / 10, 0, l * l / 60, -l / 10, 0, 0]];
    // local -> global: twist = c rx + s ry, slope dw/ds = s rx - c ry   (w along +z; rx, ry are ordinary rotations about x and y)
    const T = [[1, 0, 0], [0, c, s], [0, s, -c]], id = [3 * e, 3 * e + 1, 3 * e + 2, 3 * e + 3, 3 * e + 4, 3 * e + 5], q = (i, r) => (Math.floor(i / 3) === Math.floor(r / 3) ? T[i % 3][r % 3] : 0);
    for (const [L, G] of [[kl, K], [ml, M], [cl, C]]) for (let r = 0; r < 6; r++) for (let u = 0; u < 6; u++) { let v = 0; for (let i = 0; i < 6; i++) { const g = q(i, r); if (g) for (let j = 0; j < 6; j++) { const w = q(j, u); if (w) v += g * L[i][j] * w; } } G[id[r]][id[u]] += v; }
  }
  for (const { s, kg } of lumps) { const i = near(s); M[3 * i][3 * i] += kg; }
  return { K, M, C, nodes, near, mL, soft, EI: mt.E * I, GJ: mt.G * J };
}

/** Drive mode and Coriolis response. brace: positions s (mm) where a brace bar holds w = 0; the end at the manifold is welded in.
 *  Returns { f (Hz), drive: [[w, rx, ry]…] with w = 1 at the middle, twist: the same per kg/s in ONE tube (in quadrature), nodes, fcf(s): kg/s per second for the pair with pickoffs at s }. */
export function tubeModes({ path, sec, mt, rhoF, lumps = [], brace = [], size = 14 }) {
  const { K, M, C, nodes, near, ...info } = assemble(path, sec, mt, rhoF, lumps, [...lumps.map((q) => q.s), ...brace], size), N = nodes.length - 1, held = brace.map((s) => 3 * near(s)).concat([0, 1, 2].map((k) => 3 * N + k));
  const free = (out) => { const o = []; for (let i = 0; i < 3 * (N + 1); i++) if (!held.includes(i) && !out.includes(i)) o.push(i); return o; }, sub = (A, d) => d.map((i) => Float64Array.from(d, (j) => A[i][j]));
  // symmetric: ry = 0 in the middle. Inverse iteration for the lowest mode.
  const S = free([2]), Ks = sub(K, S), Ms = sub(M, S); let v = S.map((i) => (i % 3 === 0 ? 1 - i / (3 * N) : 0)), w2 = 0;
  for (let it = 0; it < 12; it++) { const rhs = Ms.map((r) => r.reduce((a, x, j) => a + x * v[j], 0)), u = solve(Ks.map((r) => r.slice()), rhs.slice()), Mu = Ms.map((r) => r.reduce((a, x, j) => a + x * u[j], 0)); w2 = u.reduce((a, x, i) => a + x * rhs[i], 0) / u.reduce((a, x, i) => a + x * Mu[i], 0); v = u.map((x) => x / u[0]); }
  const om = Math.sqrt(w2), full = new Float64Array(3 * (N + 1)); S.forEach((i, k) => { full[i] = v[k]; });
  // antisymmetric: w = 0 and rx = 0 in the middle. (K - w² M) c = -2 q w C phi for q = 1 kg/s flowing from the middle towards the manifold
  const A = free([0, 1]), load = A.map((i) => -2 * om * C[i].reduce((a, x, j) => a + x * full[j], 0)), D = sub(K, A).map((r, a) => r.map((x, b) => x - w2 * M[A[a]][A[b]])), c = solve(D, load), tw = new Float64Array(3 * (N + 1)); A.forEach((i, k) => { tw[i] = c[k]; });
  const rows = (a) => nodes.map((_, i) => [a[3 * i], a[3 * i + 1], a[3 * i + 2]]), drive = rows(full), twist = rows(tw);
  const lerp = (t, s, k) => { let i = 0; while (i < N - 1 && nodes[i + 1].s < s) i++; const u = (s - nodes[i].s) / (nodes[i + 1].s - nodes[i].s); return t[i][k] + (t[i + 1][k] - t[i][k]) * u; };
  // w = a sin wt + b cos wt leads by b/(a w) seconds; the pickoffs of the two sides differ by twice that; each tube carries half the flow
  return { f: om / 2 / Math.PI, drive, twist, nodes, info, fcf: (s) => 1 / Math.abs(2 * 0.5 * lerp(twist, s, 0) / (lerp(drive, s, 0) * om)), lerp };
}
