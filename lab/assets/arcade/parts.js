// Pieces with a life of their own: picture tube, joystick, push button, coin mechanism (and the path a coin takes through it), electronics.
import * as K from '../../kit/index.js';
import { circle } from './ink.js';
const { mat, mesh, group, at, xf, merge, TAU, range } = K;
const RAD = Math.PI / 180;

/** An invisible, generous touch area: a box a finger can hit, belonging to the part it is added to. Not a mesh, so it is neither drawn, measured nor exported. */
export class Touch extends K.THREE.Object3D {
  constructor(w, h, d, p) { super(); this.probe = new K.THREE.Mesh(new K.THREE.BoxGeometry(w, h, d).translate(...p)); this.material = {}; this.name = 'Touch'; }
  raycast(ray, hits) { this.probe.matrixWorld = this.matrixWorld; const l = []; this.probe.raycast(ray, l); for (const h of l) hits.push({ ...h, object: this }); }
}

// ---------------------------------------------------------------- picture tube, along its own axis: z = 0 is the crown of the face
export function tube(D, n) {
  const C = D.crt, [a, b] = [C.glass[0] / 2, C.glass[1] / 2], N = n(72, 28), ring = (p, q, e, z) => K.superellipse(p, q, e, N).map(([x, y]) => [x, y, typeof z === 'function' ? z(x, y) : z]), bulge = (x, y) => -(x * x + y * y) / (2 * C.R);
  const uv = (u, v, p) => [p[0] / 344 + 0.5, p[1] / 440 + 0.5], rows = range(n(13, 6), (i, k) => { const u = i / (k - 1); return ring(a * u, b * u, 7, bulge); });
  const face = K.grid(rows, { closeV: true, flip: false, uv }), rim = [[1, 0], [1.012, -5], [1.016, -14], [1.016, -C.rim]].map(([s, d]) => ring(a * s, b * s, 7, d > -20 && d > -C.rim ? (x, y) => bulge(x / s, y / s) + d : d)), back = [[0.95, -C.rim], [0.94, -40]].map(([s, d]) => ring(a * s, b * s, 7, d === -40 ? (x, y) => bulge(x, y) - 13 : d));
  const body = merge(K.grid([...rim, ...back], { closeV: true }), K.fan(back[1], false)); // the skirt and the inside of the faceplate
  // funnel: [half width, half height, squareness, z]; outside and inside make one closed shell
  const F = [[a * 1.016, b * 1.016, 7, -C.rim - 0.2], [a * 1.0, b * 0.99, 6.4, -78], [a * 0.93, b * 0.92, 5, -108], [a * 0.78, b * 0.77, 3.7, -146], [a * 0.58, b * 0.57, 2.8, -186], [a * 0.36, b * 0.34, 2.2, -226], [30, 34, 2, -258], [17, 17.5, 2, -276], [C.neck, C.neck, 2, C.at]];
  const cols = K.table(F.map(([p, q, e, z]) => [-z, p, q, e])), L = [-F[0][3], -C.at], M = n(34, 14), shellRow = (i, t) => { const s = K.lerp(L[0], L[1], i / (M - 1)), [p, q, e] = cols(s); return ring(p - t, q - t, e, -s); };
  const funnel = merge(K.grid(range(M, (i) => shellRow(i, 0)), { closeV: true }), K.grid(range(M, (i) => shellRow(i, 6)), { closeV: true, flip: true }), K.grid([shellRow(0, 6), shellRow(0, 0)], { closeV: true }), K.grid([shellRow(M - 1, 0), shellRow(M - 1, 6)], { closeV: true }));
  const dag = new K.THREE.Color('#1a1b1e'), glass = new K.THREE.Color('#6d7a78'); K.tint(funnel, ([, , z]) => (z > -84 || z < -262 ? glass : dag));
  const along = (g) => xf(g, { r: [-90, 0, 0] }); // a lathe stands on +y: lay it along -z
  const neck = along(K.lathe([[0, -C.at], [C.neck, -C.at], [C.neck, -C.end - 14], [C.neck - 3, -C.end - 8], [0, -C.end - 6]].map(([r, y]) => [r, y]), { seg: n(28, 12) })); const base = along(K.lathe([[0, -C.end - 8], [16, -C.end - 8], [16, -C.end + 6], [13, -C.end + 9], [0, -C.end + 9]], { seg: n(28, 12) }));
  // deflection yoke: a flared former, saddle windings with visible turns, clamp and purity rings
  const saddle = [0, 180].flatMap((c) => range(34, (i) => { const t = (c + 12 + i * 156 / 33) * RAD; return K.sweep([[73, 221], [73.5, 238], [63.5, 266], [50, 279], [38, 281]].map(([r, z]) => [r * Math.cos(t), r * Math.sin(t), -z]), { r: 2.7, seg: n(9, 4), ring: 6 }); }));
  const former = along(K.lathe([[62, 212], [78, 212], [79, 216], [73, 219], [64, 240], [48, 262], [34, 282], [31, 296], [36, 296], [36, 302], [18, 302], [16, 290], [30, 262], [48, 232], [62, 212]].map(([r, y]) => [r, y]), { seg: n(48, 20) })), core = along(K.lathe([[60, 238], [68, 240], [58, 268], [46, 276], [40, 270], [60, 238]], { seg: n(48, 20) }));
  const rings = merge(...range(3, (i) => along(K.lathe([[16, 312 + i * 9], [25, 312 + i * 9], [25, 317 + i * 9], [16, 317 + i * 9]], { seg: 26 }))), ...range(6, (i) => { const g = K.box(6, 13, 3.4, 1); return xf(g, { p: [Math.cos(i * 1.4) * 28, Math.sin(i * 1.4) * 28, -314.5 - (i % 3) * 9], r: [0, 0, i * 80 - 90] }); }));
  return { face, body, funnel, neck, base, former, core, windings: merge(...saddle), rings, ring, a, b };
}

// ---------------------------------------------------------------- controls. Local z sticks out of the panel, 0 = its surface
const up = (g) => xf(g, { r: [90, 0, 0] }); // lathe axis +y -> +z
export function joystick(D, n) {
  const [r, h] = D.deck.ball; return {
    ball: xf(K.ball(r, n(32, 14)), { p: [0, 0, h] }), shaft: up(K.lathe([[0, -34], [6, -34], [6, -26], [5, -24], [5, h - 24], [6.4, h - 22], [6.4, h - 14], [0, h - 14]], { seg: n(20, 10) })), washer: up(K.lathe([[5.4, 0.5], [24, 0.5], [24, 1.4], [22, 2.1], [8, 2.3], [5.4, 2.3], [5.4, 0.5]], { seg: n(40, 16) })), collar: up(K.lathe([[5.2, 2.4], [9, 2.4], [9, 5], [6.4, 11], [5.2, 11]], { seg: n(24, 12) })),
    // under the panel: plate, gate, four microswitches round the actuator
    plate: at(mesh(K.extrude(K.rrect(96, 66, 5), 2.4, { holes: [circle(0, 0, 14)], bevel: 0.4 }), null), [0, 0, -4.4]), gate: xf(K.extrude(K.rrect(58, 58, 6), 20, { holes: [circle(0, 0, 15)], bevel: 1 }), { p: [0, 0, -16] }), actuator: up(K.lathe([[6.2, -33], [11, -33], [11.5, -28], [6.2, -22]], { seg: 20 })),
    switches: range(4, (i) => K.mat4({ p: [Math.cos(i * TAU / 4) * 24, Math.sin(i * TAU / 4) * 24, -32], r: [0, 0, i * 90] })),
  };
}
/** Long American push button: rim, concave plunger, threaded barrel and nut below. */
export function pushButton(n, r = 12, R = 16.6) {
  const seg = n(36, 14); return {
    rim: up(K.lathe([[r + 0.4, -28], [r + 3, -28], [r + 3, 0.2], [R, 0.2], [R, 2.2], [R - 1.4, 4.6], [R - 3, 5.2], [r + 1, 4.8], [r + 0.4, 3.8], [r + 0.4, -28]], { seg })), plunger: up(K.lathe([[0, -30], [r - 4, -30], [r - 4, -16], [r, -16], [r, 6.6], [r - 0.7, 7.8], [r - 2, 8.1], [r - 5, 7.2], [r - 9, 6.5], [0, 6.3]], { seg, crease: 45 })),
    nut: up(K.lathe([[r + 3.2, -12], [R + 2, -12], [R + 2, -5.4], [r + 3.2, -5.4], [r + 3.2, -12]], { seg: 6 })), box: xf(K.box(20, 10, 16, 1), { p: [0, 0, -40] }),
  };
}

// ---------------------------------------------------------------- coin
export const coinGeo = (n, r = 13) => K.lathe([[0, -1], [r - 0.6, -1], [r, -0.5], [r, 0.5], [r - 0.6, 1], [r - 1.6, 1], [r - 2, 0.72], [5.2, 0.72], [4.6, 1.05], [0, 1.05]], { seg: n(26, 12), crease: 50 });
/** Rolls a coin through the mechanism: a disc against the two ramps and the walls, in the plane of the slot (z, y). Slower than life, so that the eye can follow. */
export function coinPath(D) {
  const M = D.mech, r = M.r, FLOOR = D.box.y[0] + D.box.heap - 1, [c0, c1, c2, c3] = M.chute, walls = [[[300, 598.6], [258, 594.6]], M.a, [[155, 620], [155, 533]], M.b, [[c0, c2 + 4], [c0, c3]], [[c1, 560], [c1, c3]], [[100, FLOOR], [238, FLOOR]]], g = 3300, dt = 1 / 600;
  let [z, y] = [271, 611.8], [vz, vy, w, a] = [-150, 0, -150 / r, 0]; const out = [], hits = []; let quiet = 0;
  for (let i = 0; i < 600 * 3 && quiet < 60; i++) {
    vy -= g * dt; z += vz * dt; y += vy * dt; a += w * dt;
    for (const [k, [p, q]] of walls.entries()) {
      const d = [q[0] - p[0], q[1] - p[1]], L = d[0] ** 2 + d[1] ** 2, t = K.clamp(((z - p[0]) * d[0] + (y - p[1]) * d[1]) / L), cx = z - p[0] - d[0] * t, cy = y - p[1] - d[1] * t, l = Math.hypot(cx, cy); if (l >= r || l < 1e-6) continue;
      const nz = cx / l, ny = cy / l; z += nz * (r - l); y += ny * (r - l); const v = vz * nz + vy * ny; if (v < 0) { if (v < -70) hits.push({ t: i * dt, v: -v, k }); vz -= 1.28 * v * nz; vy -= 1.28 * v * ny; }
      const tz = -ny, ty = nz, slip = vz * tz + vy * ty + w * r, j = K.clamp(-slip / 3, -40, 40); vz += tz * j; vy += ty * j; w += 2 * j / r; // friction turns sliding into rolling (disc: I = m r² / 2)
    }
    if (i % 10 === 0) out.push([z, y, a]); quiet = y < FLOOR + 18 && Math.abs(vy) < 40 ? quiet + 1 : 0;
  }
  return { path: out, hits, end: out.at(-1) };
}
/** One coin mechanism in the plane x = 0, z and y as on the cabinet: ramps, stop, chute, side plates. */
export function coinMech(D) {
  const M = D.mech, [c0, c1, c2, c3] = M.chute, bar = ([a, b], t, w = 3.6) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nz = (b[1] - a[1]) / l * t, ny = -(b[0] - a[0]) / l * t, s = ny > 0 ? -1 : 1; return across([a, b, [b[0] + nz * s, b[1] + ny * s], [a[0] + nz * s, a[1] + ny * s]], w); };
  const plate = [[262, 640], [150, 640], [150, 516], [200, 500], [c0 - 5, 500], [c0 - 5, c3 - 3], [c1 + 5, c3 - 3], [c1 + 5, 560], [262, 572]];
  return { rails: merge(bar(M.a, 3), bar(M.b, 3), across([[151, 533], [155, 533], [155, 622], [151, 622]], 3.6), across([[c0 - 3, c3], [c0, c3], [c0, c2 - 1], [c0 - 3, c2 - 1]], 3.6), across([[c1, c3], [c1 + 3, c3], [c1 + 3, 562], [c1, 562]], 3.6), across([[262, 595], [276, 596.4], [276, 593.4], [262, 592]], 3.6)),
    solid: xf(across(plate, 1.6), { p: [-2.8, 0, 0] }), clear: xf(across(plate, 1.6), { p: [2.8, 0, 0] }), magnet: xf(K.cyl(9, 7, { seg: 24, bevel: 1 }), { r: [0, 0, 90], p: [-3.6, 556, 226] }), wheel: xf(K.lathe([[0, 0], [15, 0], [16, 1], [16, 3], [6, 3], [5, 6], [0, 6]], { seg: 28 }), { r: [0, 0, 90], p: [-3.6, 605, 178] }) };
}
/** A board or rail that runs across the cabinet: its (z, y) outline stretched w wide along x. */
export function across(pts, w, o = {}) { return xf(K.extrude(pts, w, o), { r: [0, -90, 0] }); }

// ---------------------------------------------------------------- electronics
/** Game board drawn on canvas: tracks, pads, legends. w x h in mm. */
export const boardMap = (w, h) => K.texture(K.canvas(w * 3, h * 3, (g, W, H) => {
  const r = K.rng(12); g.fillStyle = '#17553c'; g.fillRect(0, 0, W, H); g.lineWidth = 2.4; g.strokeStyle = '#2f8a5e'; for (let i = 0; i < 260; i++) { let x = Math.round(r() * W / 9) * 9, y = Math.round(r() * H / 9) * 9; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { const l = r.range(20, 130) * r.sign(); if (k % 2) { x += l; g.lineTo(x, y); } else { y += l * 0.6; g.lineTo(x, y); } } g.stroke(); g.fillStyle = '#c9b26a'; g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); } g.strokeStyle = '#e9efe2'; g.fillStyle = '#e9efe2'; g.lineWidth = 2; g.font = '600 20px monospace'; for (let i = 0; i < 30; i++) g.fillText(`U${i + 1}`, r() * W, r() * H);
}), { color: true, wrap: false });
export function chip(w, h) { const legs = range(Math.round(w / 2.54) - 1, (i) => { const x = -w / 2 + 2.54 * (i + 1); return merge(xf(K.box(0.7, 0.9, 3.6), { p: [x, h / 2 + 0.6, 1.2] }), xf(K.box(0.7, 0.9, 3.6), { p: [x, -h / 2 - 0.6, 1.2] })); }); return { body: xf(K.box(w, h, 3.6, 0.5, 1), { p: [0, 0, 3] }), legs: merge(...legs) }; }
export const wire = (pts, r = 1.4, seg = 26) => K.sweep(pts, { r, seg, ring: 6 });
