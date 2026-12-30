// Shapes of the praxinoscope. Everything that turns with the drum is drawn round the y axis at its true height.
import * as K from '../../kit/index.js';
import { A, BELT, D, EYE, FACE, N, PI, RAD, RS, TAU, Y0, angle, cos, max, sin, tan } from './size.js';
import { COLUMN, POST } from './sheet.js';
const { THREE, range } = K, B = D.base, L = D.lamp, M = D.mirror, R = D.drum.r;
export const join = (...g) => K.merge(...g.flat(9).filter(Boolean));
const plan = (o, y0, y1, opt = {}) => K.xf(K.extrude(o, y1 - y0, opt), { r: [-90, 0, 0], p: [0, (y0 + y1) / 2, 0] });   // outline [x, -z]
const up = (r, y0, y1, seg = 28, bevel = 0.3) => K.cyl(r, y1 - y0, { seg, bevel }).translate(0, y0, 0);

// ---------------------------------------------------------------- stand
export const board = () => K.boxUV(boardShape(), 620); const boardShape = () => { const d = B.x, t = Math.acos((B.r - B.r2) / d), o = [...range(49, (i) => { const a = t + (TAU - 2 * t) * i / 48; return [B.r * cos(a), B.r * sin(a)]; }), ...range(25, (i) => { const a = -t + 2 * t * i / 24; return [d + B.r2 * cos(a), B.r2 * sin(a)]; })]; return join(plan(o, B.y0, B.y0 + 4.4, { bevel: 1 }), plan(o.map(([x, y]) => { const c = x > d / 2 ? [d, 0] : [0, 0], l = Math.hypot(x - c[0], y - c[1]); return [c[0] + (x - c[0]) * (l - 3) / l, c[1] + (y - c[1]) * (l - 3) / l]; }), B.y0 + 4.2, B.y1, { bevel: 2.4, bevelSeg: 4 })); };
/** The turner's profile, with the curves between its points filled in. */
const even = (p) => { const c = K.spline(p.slice(2, -2)), n = 40; return [...p.slice(0, 2), ...range(n + 1, (i) => c(i / n)), ...p.slice(-2)]; };
export const feet = () => join([[-60, 0], [30, 58], [30, -58], [B.x + 20, 0]].map(([x, z]) => K.lathe([[0, 0], [7, 0], [8, 1.4], [7, B.y0 + 0.2], [0, B.y0 + 0.2]], { seg: 24 }).translate(x, 0, z)));
export const column = () => K.lathe([[0, B.y1 - 0.2], ...even(COLUMN), [0, 97]], { seg: 110 }); export const post = () => K.lathe([[0, B.y1 - 0.2], ...even(POST), [0, 97]], { seg: 84 }).translate(B.x, 0, 0);
export const spindle = () => join(up(5, 96, 204, 24), K.lathe([[5, 97], [15, 97], [15, 98.6], [5, 98.6]], { seg: 40 }), K.lathe([[4, 97], [8, 97], [8, 98.4], [4, 98.4]], { seg: 32 }).translate(B.x, 0, 0), up(4, 96, 113.5).translate(B.x, 0, 0), K.lathe([[4, 111.6], [8, 111.6], [8, 113], [6, 116], [3, 118], [0, 118.4]], { seg: 28 }).translate(B.x, 0, 0));

// ---------------------------------------------------------------- drum
const groove = (r, h = 5) => [[r, -h], [r + 2.4, -h], [r + 2.4, -2.6], [r + 0.2, 0], [r + 2.4, 2.6], [r + 2.4, h], [r, h]];
export const pulley = () => K.lathe([[5.2, 99], ...groove(D.pulley.r, 5.6).map(([r, y]) => [r - 0.6, D.belt + y]), [5.2, 112]], { seg: 64 }); export const hub = () => K.lathe([[5.2, 112.02], [18, 112.02], [20, 113], [20, D.drum.y0 - 0.02], [5.2, D.drum.y0 - 0.02]], { seg: 48 });
export const drum = () => K.lathe([[5.2, D.drum.y0], [R - 1.6, D.drum.y0], [R, D.drum.y0 + 1.6], [R, D.drum.top], [R - D.drum.wall, D.drum.top], [R - D.drum.wall, D.drum.floor], [5.2, D.drum.floor]], { seg: 216, crease: 28 });
/** Printed paper round the outside. */
export const wrap = () => { const g = K.grid([D.drum.y0 + 4, D.drum.top - 4].map((y) => range(145, (i) => { const a = i / 144 * TAU; return [(R + 0.12) * sin(a), y, (R + 0.12) * cos(a)]; }))), uv = g.attributes.uv; for (let j = 0; j < 2; j++) for (let i = 0; i < 145; i++) uv.setXY(j * 145 + i, i / 144 * 3, j); return face(g, 1); };
/** Makes the faces of a round skin look outwards (1) or inwards (-1). */
const face = (g, s) => { const p = g.attributes.position, n = g.attributes.normal; if ((p.getX(3) * n.getX(3) + p.getZ(3) * n.getZ(3)) * s < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); } return g; };
export const rims = () => join(K.torus(R - 0.55, 1.35, { seg: 216, ring: 12 }).rotateX(PI / 2).translate(0, D.drum.top + 0.2, 0), K.torus(R + 0.1, 0.9, { seg: 216, ring: 10 }).rotateX(PI / 2).translate(0, D.drum.y0 + 3, 0));

// ---------------------------------------------------------------- mirrors: twelve plates round a core
const round12 = (r, k0 = 0.5) => range(N, (k) => { const a = angle(k + k0); return [r * sin(a), -r * cos(a)]; }), OUT = (d) => (A + d) / cos(PI / N);
export const core = () => plan(round12(OUT(-M.t - 0.32)).reverse(), D.drum.floor + 0.02, M.y1, { holes: [K.circlePts(5.4, 28)] });
export const plates = () => join(range(N, (k) => K.xf(K.box(FACE - 0.9, M.y1 - M.y0, M.t, 0).translate(0, (M.y0 + M.y1) / 2, A - M.t / 2 - 0.3), { r: [0, angle(k) / RAD, 0] })));
/** The silvered faces; mirror k has the k-th column of the picture that optics.js paints. */
export const glass = () => join(range(N, (k) => { const g = new THREE.PlaneGeometry(FACE - 0.9, M.y1 - M.y0), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (k + 0.5 + (uv.getX(i) - 0.5) * (FACE - 0.9) / FACE) / N); return K.xf(g.translate(0, (M.y0 + M.y1) / 2, A), { r: [0, angle(k) / RAD, 0] }); }));
export const beads = () => join(range(N, (k) => { const a = angle(k + 0.5), r = OUT(0); return up(0.95, M.y0, M.y1, 10, 0).translate(r * sin(a), 0, r * cos(a)); }));
export const cover = () => plan(round12(OUT(2.4)).reverse(), M.y1 + 0.02, 202, { bevel: 0.8, holes: [K.circlePts(5.4, 28)] }); export const label = () => K.xf(new THREE.RingGeometry(12, 50, 72, 1), { r: [-90, 0, 0], p: [0, 202.05, 0] });

// ---------------------------------------------------------------- strips, tray, belt, crank
/** The strip as a ring standing on its foot at y = 0: pictures inside, blank paper outside. */
export const strip = () => { const n = 240, ring = (r, y) => range(n + 1, (i) => { const a = -(i / n * N - 0.5) * TAU / N; return [r * sin(a), y, r * cos(a)]; }), g = K.grid([ring(RS - D.strip.t / 2, 0), ring(RS - D.strip.t / 2, D.strip.w)]), uv = g.attributes.uv; for (let j = 0; j < 2; j++) for (let i = 0; i <= n; i++) uv.setXY(j * (n + 1) + i, i / n, j); const o = face(K.grid([ring(RS + D.strip.t / 2, 0), ring(RS + D.strip.t / 2, D.strip.w)]), 1), w = o.attributes.uv; for (let j = 0; j < 2; j++) for (let i = 0; i <= n; i++) w.setXY(j * (n + 1) + i, 1 - i / n, j); return { pictures: face(g, -1), back: o, edges: join(edge(D.strip.w, 1), edge(0, -1)) }; };
const edge = (y, s) => K.xf(new THREE.RingGeometry(RS - D.strip.t / 2, RS + D.strip.t / 2, 240, 1), { r: [-90 * s, 0, 0], p: [0, y, 0] });
export const tray = () => K.lathe([[0, 0], [109, 0], [110, 1], [110, 6], [107.6, 6], [107.6, 4.6], [0, 4.6]], { seg: 128 }).translate(D.park.x, 0, 0); export const trayFelt = () => K.lathe([[0, 4.7], [107.4, 4.7]].reverse(), { seg: 96 }).translate(D.park.x, 0, 0);
export const belt = () => K.sweep(range(160, (i) => { const [x, z] = BELT.at(i / 160); return [x, D.belt, z]; }), { closed: true, raw: true, r: 1.5, ring: 8 }); export const joint = () => K.box(9, 3.6, 3.6, 0.8);
export const wheel = () => { const o = D.wheel; return join(K.lathe([...groove(o.r, 5.6).map(([r, y]) => [r - 0.6, D.belt + y]), [o.r - 6, D.belt + 5.6], [o.r - 7, D.belt + 4], [o.r - 7, D.belt - 4], [o.r - 6, D.belt - 5.6], [o.r - 0.6, D.belt - 5.6]], { seg: 110 }), range(5, (i) => K.xf(K.box(24, 5, 6, 1.4).translate(19, D.belt, 0), { r: [0, i * 72, 0] })), K.lathe([[4.2, 99.4], [9, 99.4], [10, 101], [10, 109.6], [9, 111.4], [4.2, 111.4]], { seg: 36 })); };
export const pin = () => join(up(2.4, D.belt + 2, 140, 20).translate(D.wheel.arm, 0, 0), K.lathe([[2.4, 107.4], [5, 107.4], [5, 110.6], [4, 112.4], [2.4, 112.4]], { seg: 24 }).translate(D.wheel.arm, 0, 0)); const soft = (p, n = 22) => { const c = K.spline(p); return range(n + 1, (i) => c(i / n)).map(([r, y]) => [max(0, r), y]); };
export const knob = () => K.lathe([[2.6, 113.4], ...soft([[4.6, 113.4], [5.4, 115], [5, 118], [7, 124], [8, 132], [7, 139], [4, 142.4], [0, 143]])], { seg: 44, crease: 45 });

// ---------------------------------------------------------------- candle and shade; these stand still
export const holder = () => join(up(5, 204, L.dish - 5, 24), K.lathe([[5, 203], [12, 203], [12, 204.4], [8, 207], [5, 208]], { seg: 36 }), K.lathe([[0, L.dish - 6], [5, L.dish - 6], [20, L.dish - 5], [24, L.dish - 2.4], [24, L.dish], [22.6, L.dish], [19, L.dish - 2.8], [10, L.dish - 3], [10, L.dish + 9], [8.2, L.dish + 9], [8.2, L.dish - 1], [0, L.dish - 1]], { seg: 56 }));
export const rod = () => join(K.sweep([[21, L.dish - 3.6, 0], [L.rod - 42, L.dish + 6, 0], [L.rod - 42.5, 280, 0], [L.rod - 42.5, 340, 0], [L.rod - 43, L.shade1 - 6, 0]].map(([x, y]) => [x, y, 0]), { r: 1.4, ring: 10, seg: 40 }), K.torus(L.r1 - 0.9, 1.1, { seg: 48, ring: 8 }).rotateX(PI / 2).translate(0, L.shade1 - 0.4, 0), range(3, (i) => K.xf(K.box(L.r1 - 3, 1.4, 2.4, 0.4).translate((L.r1 - 3) / 2 + 2, L.shade1 - 0.4, 0), { r: [0, i * 120, 0] })), K.lathe([[0, L.shade1 - 3], [3.4, L.shade1 - 3], ...soft([[3.4, L.shade1 + 3], [2, L.shade1 + 6], [2.2, L.shade1 + 10], [4.6, L.shade1 + 14], [4.4, L.shade1 + 19], [2, L.top - 1], [0, L.top]])], { seg: 36, crease: 45 }));
export const candle = () => join(K.lathe([[0, L.dish - 0.9], [7.9, L.dish - 0.9], [7.8, L.candle - 3], [7, L.candle - 0.8], [5, L.candle - 1.6], [0, L.candle - 2.4]], { seg: 36 }), range(3, (i) => { const a = [0.4, 2.4, 4.3][i], h = [16, 9, 22][i]; return K.sweep([[7.6, L.candle - 3], [8.2, L.candle - h * 0.6], [8.3, L.candle - h]].map(([r, y]) => [r * cos(a), y, r * sin(a)]), { r: (t) => 0.7 + 0.5 * t, ring: 8, seg: 12 }); })); export const wick = () => K.sweep([[0, L.candle - 3, 0], [0.2, L.candle + 1.5, 0], [1.1, L.candle + 4, 0.2]], { r: 0.6, ring: 8, seg: 8 });
/** Flame, its foot at 0. */
export const flame = () => K.lathe([[0, -0.5], [2.2, 1], [3.6, 4], [3.8, 7], [2.8, 12], [1.4, 17], [0, 21]], { seg: 24, crease: 80 });
const turnUV = (g) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i)); return g; };
export const shade = () => ({ out: turnUV(K.lathe([[L.r0, L.shade0], [L.r1, L.shade1]], { seg: 144 })), inn: K.lathe([[L.r0 - 0.8, L.shade0], [L.r1 - 0.8, L.shade1]].reverse(), { seg: 96 }), trim: join(K.torus(L.r0 - 0.4, 1, { seg: 96, ring: 8 }).rotateX(PI / 2).translate(0, L.shade0, 0), K.torus(L.r1 - 0.2, 0.9, { seg: 64, ring: 8 }).rotateX(PI / 2).translate(0, L.shade1, 0)) });

// ---------------------------------------------------------------- how the light goes, for the reader's side
const T = tan(EYE * RAD); export const HEIGHTS = [9, 27, 45];
/** Three rays: from the picture at the near wall to the mirror and on to the eye. */
export const rays = () => join(HEIGHTS.map((h) => { const y = Y0 + h, m = y + A * T, end = 236; return [K.sweep([[0, y, RS - 0.5], [0, m, A + 0.6]], { r: 0.8, ring: 8, seg: 4 }), K.sweep([[0, m, A + 0.6], [0, y + end * T, end]], { r: 0.8, ring: 8, seg: 4 }), K.ball(1.9, 12).translate(0, m, A + 0.9), K.xf(K.lathe([[0, 0], [3, 0], [0, 9]], { seg: 14 }), { r: [90 - EYE, 0, 0], p: [0, y + (end - 2) * T, end - 2] })]; }));
/** Their straight continuation behind the glass, dashed, and the picture that seems to stand there. */
export const behind = () => join(HEIGHTS.map((h) => range(7, (i) => { const z = (y) => A - 3 - y * (A - 3) / 7, q = (d) => [0, Y0 + h + z(d) * T, z(d)]; return K.sweep([q(i), q(i + 0.6)], { r: 0.7, ring: 6, seg: 3 }); })));
export const ghost = () => { const n = 12, g = K.grid([0, D.strip.w].map((h) => range(n + 1, (i) => { const a = (i / n - 0.5) * TAU / N; return [RS * sin(a), Y0 + h, RS - RS * cos(a)]; }))), uv = g.attributes.uv; for (let j = 0; j < 2; j++) for (let i = 0; i <= n; i++) uv.setXY(j * (n + 1) + i, (1 - i / n) / N, j); const k = g.attributes.normal; if (k.getZ(3) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; for (let i = 0; i < k.count; i++) k.setXYZ(i, -k.getX(i), -k.getY(i), -k.getZ(i)); } return g; };
