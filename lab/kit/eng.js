// Parts shared by process-plant models: ASME flanges and bolting, pipe, threads, hex hardware, transmitter housings, nameplates.
// All sizes in mm. Tables are typed from ASME B16.5 / B36.10M / B18.2.2 values for modelling, not for fabrication.
import * as THREE from 'three';
import { TAU, RAD, range, flat, soften, clamp, lathe, extrude, surface, merge, xf, mat4, circlePts, cyl, sdf, sdfMesh, sweep, box, torus, boxUV } from './geo.js';
import { mat, texture, canvas, bump } from './tex.js';
import { mesh, group, instances } from './model.js';

const IN = 25.4;
/** Pipe outside diameter and wall by schedule (B36.10M). */
export const PIPE = { '1/2': { od: 21.3, 40: 2.77, 80: 3.73 }, '3/4': { od: 26.7, 40: 2.87, 80: 3.91 }, 1: { od: 33.4, 40: 3.38, 80: 4.55 }, '1-1/2': { od: 48.3, 40: 3.68, 80: 5.08 }, 2: { od: 60.3, 40: 3.91, 80: 5.54 }, 3: { od: 88.9, 40: 5.49, 80: 7.62 }, 4: { od: 114.3, 40: 6.02, 80: 8.56 }, 6: { od: 168.3, 40: 7.11, 80: 10.97 }, 8: { od: 219.1, 40: 8.18, 80: 12.7 }, 10: { od: 273, 40: 9.27, 80: 15.09 } };
// [outside dia, thickness with the 2 mm raised face, raised face dia, bolt circle, bolts, hole dia, bolt dia, hub dia at the disc, length through hub] in inches
const F = {
  150: { '1/2': [3.5, 0.44, 1.38, 2.38, 4, 0.62, 0.5, 1.19, 1.88], '3/4': [3.88, 0.5, 1.69, 2.75, 4, 0.62, 0.5, 1.5, 2.06], 1: [4.25, 0.56, 2, 3.12, 4, 0.62, 0.5, 1.94, 2.19], '1-1/2': [5, 0.69, 2.88, 3.88, 4, 0.62, 0.5, 2.56, 2.44], 2: [6, 0.75, 3.62, 4.75, 4, 0.75, 0.625, 3.06, 2.5], 3: [7.5, 0.94, 5, 6, 4, 0.75, 0.625, 4.25, 2.75], 4: [9, 0.94, 6.19, 7.5, 8, 0.75, 0.625, 5.31, 3], 6: [11, 1, 8.5, 9.5, 8, 0.88, 0.75, 7.56, 3.5], 8: [13.5, 1.12, 10.62, 11.75, 8, 0.88, 0.75, 9.69, 4] },
  300: { '1/2': [3.75, 0.56, 1.38, 2.62, 4, 0.62, 0.5, 1.5, 2.06], '3/4': [4.62, 0.62, 1.69, 3.25, 4, 0.75, 0.625, 1.88, 2.25], 1: [4.88, 0.69, 2, 3.5, 4, 0.75, 0.625, 2.12, 2.44], '1-1/2': [6.12, 0.81, 2.88, 4.5, 4, 0.88, 0.75, 2.75, 2.69], 2: [6.5, 0.88, 3.62, 5, 8, 0.75, 0.625, 3.31, 2.75], 3: [8.25, 1.12, 5, 6.62, 8, 0.88, 0.75, 4.62, 3.12], 4: [10, 1.25, 6.19, 7.88, 8, 0.88, 0.75, 5.75, 3.38], 6: [12.5, 1.44, 8.5, 10.62, 12, 0.88, 0.75, 8.12, 3.88], 8: [15, 1.62, 10.62, 13, 12, 1, 0.875, 10.25, 4.38] },
};
/** Flange dimensions in mm: { od, t, rf, bc, n, hole, bolt, hub, len }. t includes the raised face. */
export function flangeDim(nps, cls = 150) { const [od, t, rf, bc, n, hole, bolt, hub, len] = F[cls][nps], k = (x) => Math.round(x * IN * 10) / 10; return { od: k(od), t: k(t), rf: k(rf), bc: k(bc), n, hole: k(hole), bolt: k(bolt), hub: k(hub), len: k(len) }; }
export const PLUG_AF = { 12.7: 22.2, 15.9: 27, 19.1: 31.8, 22.2: 36.5 }; // heavy hex nut across flats, by bolt diameter

/**
 * Flange, axis = y. The sealing face is at y = 0 and looks towards -y; the hub rises to +y. Turn it with xf / a group.
 * type: 'wn' welding neck, 'so' slip-on (low hub), 'blind', 'lap' plate only. bore: inner diameter (default: pipe of schedule sch). t: other thickness (orifice flanges).
 * It is a closed solid with a real bore and real bolt holes (straddling the centre lines), so it can be sectioned.
 */
export function flange({ nps = 4, cls = 150, type = 'wn', sch = 40, bore = null, t = null, seg = 64, serrated = true } = {}) {
  const d = flangeDim(nps, cls), T = t ?? d.t, R = 2, p = PIPE[nps], b = type === 'blind' ? 0 : (bore ?? p.od - 2 * p[sch]) / 2, holes = range(d.n, (i) => { const a = (i + 0.5) / d.n * TAU; return circlePts(d.hole / 2, 18, d.bc / 2 * Math.cos(a), d.bc / 2 * Math.sin(a)); });
  // one skin all round, no hidden inner faces: a section view then shows clean solid metal
  const neck = Math.max(b, type === 'wn' ? p.od / 2 : type === 'so' ? d.hub / 2 - 2 : b), h = d.hub / 2, ri = Math.max(d.rf / 2, type === 'blind' || type === 'lap' ? 0 : h + 3.5), ro = d.od / 2 - 1.2, L = type === 'wn' ? d.len + (T - d.t) * 0.5 : T + 9;
  const n = serrated ? Math.max(4, Math.round((d.rf / 2 - b - 4) / 1.7)) : 0, face = [...(b ? [[b, 0]] : [[0, 0]]), ...range(n, (i) => { const r = b + 2 + (d.rf / 2 - b - 4) * i / n; return [[r, 0], [r + 0.8, 0.45]]; }).flat(), [d.rf / 2 - 1, 0], [d.rf / 2, 0.6], [d.rf / 2, R], ...(ri > d.rf / 2 + 0.01 ? [[ri, R]] : [])];
  const top = type === 'wn' ? [[ri, T], [h + 3.5, T], [h + 1.2, T + 1.1], [h, T + 4], [neck + 1.5, L - 16], [neck, L - 11], [neck, L - 4], [b + 2, L], [b, L]] : type === 'so' ? [[ri, T], [h + 3.5, T], [h + 1.2, T + 1.1], [h, T + 3], [h - 1, L - 1.5], [h - 3, L], [b, L]] : [[ri, T], [b, T]];
  const plate = flat(circlePts(ro, seg), [...holes, circlePts(ri, seg)]), wall = lathe([[d.hole / 2, T], [d.hole / 2, R]], { seg: 18 });
  return merge(lathe(face, { seg, crease: 20 }), lathe([[ro, R], [d.od / 2, R + 1.2], [d.od / 2, T - 1.2], [ro, T]], { seg }), lathe(top, { seg }), ...(b ? [lathe([[b, type === 'wn' || type === 'so' ? L : T], [b, 0]], { seg })] : []),
    xf(plate.clone(), { r: [-90, 0, 0], p: [0, T, 0] }), xf(plate, { r: [90, 0, 0], p: [0, R, 0] }), ...holes.map((_, i) => { const a = (i + 0.5) / d.n * TAU; return xf(wall.clone(), { p: [d.bc / 2 * Math.cos(a), 0, d.bc / 2 * Math.sin(a)] }); }));
}
/** Studs and nuts for a flanged joint, axis = y, centred on y = 0. grip: distance between the two nut bearing faces. Returns { studs, nuts } instanced meshes. */
export function bolting({ nps, cls = 150, grip, material = null, nutMaterial = null } = {}) {
  const d = flangeDim(nps, cls), D = d.bolt, af = PLUG_AF[D] ?? D * 1.75, L = grip + 2 * D + 9, at = range(d.n, (i) => { const a = (i + 0.5) / d.n * TAU; return [d.bc / 2 * Math.cos(a), d.bc / 2 * Math.sin(a), a]; }), m = material ?? mat.metal('#8d8f92', { roughness: 0.42 }), nm = nutMaterial ?? m;
  const nut = hexNut(af, D, D), stud = xf(thread({ d: D, L, pitch: D > 17 ? 3.4 : 3 }), { p: [0, -L / 2, 0] });
  return { studs: instances(stud, m, at.map(([x, z]) => mat4({ p: [x, 0, z] })), 'Studs'), nuts: instances(nut, nm, at.flatMap(([x, z, a], i) => [mat4({ p: [x, grip / 2 + 0.15, z], r: [0, -a / RAD + i * 23, 0] }), mat4({ p: [x, -grip / 2 - D - 0.15, z], r: [0, -a / RAD + i * 37, 0] })]), 'Nuts') };
}

/** Outside thread as a real helix, axis y from 0 to L, closed ends. taper: radius change per mm (NPT: 1/32). */
export function thread({ d, L, pitch = 2.5, depth = null, seg = 20, taper = 0, chamfer = true }) {
  const h = depth ?? pitch * 0.5, rows = Math.ceil(L / pitch * 2.0) + 1, g = surface((u, v) => { const y = u * L, w = ((y / pitch - v) % 1 + 1) % 1, k = 1 - Math.abs(2 * w - 1), end = chamfer ? clamp(Math.min(y, L - y) / (pitch * 0.8)) : 1, r = d / 2 + taper * (y - L / 2) - h * (1 - k * end), a = v * TAU; return [r * Math.cos(a), y, r * Math.sin(a)]; }, Math.max(rows, 4) * 2, seg, { closeV: true });
  const e = d / 2 - h; return merge(flipIf(g), lathe([[0, 0], [e, 0]], { seg }), lathe([[e, L], [0, L]], { seg }));
}
function flipIf(g) { const p = g.attributes.position, n = g.attributes.normal; let s = 0; for (let i = 0; i < p.count; i += 7) s += p.getX(i) * n.getX(i) + p.getZ(i) * n.getZ(i); if (s < 0) { const x = g.index.array; for (let k = 0; k < x.length; k += 3) [x[k + 1], x[k + 2]] = [x[k + 2], x[k + 1]]; for (let k = 0; k < n.array.length; k++) n.array[k] *= -1; } return g; }

/** Hexagon body with the curved chamfers a real nut has. Axis y, from 0 to h. bore 0 = bolt head / solid hex bar. */
export function hexNut(af, h, bore = 0, { chamfer = 'both', seg = 48 } = {}) {
  const hex = (a) => { const s = TAU / 6, q = ((a % s) + s) % s - s / 2; return af / 2 / Math.cos(q); }, corner = af / 2 / Math.cos(Math.PI / 6), dc = (corner - af / 2) * 0.62 + 0.02 * af, cone = (y) => { const t = chamfer === 'both' ? Math.min(y, h - y) : chamfer === 'top' ? h - y : chamfer === 'bottom' ? y : 1e9; return af / 2 * 0.97 + t / dc * (corner - af / 2 * 0.97); };
  const ys = [0, 0.33, 0.66, 1].map((k) => k * dc).concat([h - dc, h - 0.66 * dc, h - 0.33 * dc, h]), body = surface((u, v) => { const y = ys[Math.round(u * (ys.length - 1))], a = v * TAU, r = Math.min(hex(a), cone(y)); return [r * Math.cos(a), y, r * Math.sin(a)]; }, ys.length, seg, { closeV: true }), b = bore / 2;
  const R0 = Math.min(af / 2 * 0.97, af), caps = [lathe([[b, 0], [R0, 0]], { seg }), lathe([[R0, h], [b, h]], { seg })]; if (b) caps.push(lathe([[b, h], [b, 0]], { seg: 24 })); return merge(softHex(flipIf(body)), ...caps);
}
const softHex = (g) => soften(g, 24); // flats stay flat, the chamfer blends
/** Hex head bolt, head on top: shank from y = -L to 0, head from 0 to h. */
export const hexBolt = (d, L, { af = d * 1.6, h = d * 0.66, pitch = 2 } = {}) => merge(hexNut(af, h, 0, { chamfer: 'top' }), xf(thread({ d, L, pitch }), { p: [0, -L, 0] }));
/** Socket head cap screw, same convention. */
export const capScrew = (d, L) => merge(lathe([[d * 0.45, d * 0.45], [d * 0.45, d], [d * 0.72, d], [d * 0.75, d * 0.95], [d * 0.75, 0], [0, 0]].reverse(), { seg: 28 }), lathe([[0, d * 0.45], [d * 0.45, d * 0.45]], { seg: 6 }), xf(cyl(d / 2, L, { seg: 14 }), { p: [0, -L, 0] }));

/** Straight pipe with a real bore, axis y from 0 to L. bevel: weld preparation at the ends. */
export function pipe({ nps, sch = 40, L, seg = 64, od = null, wall = null }) { const o = (od ?? PIPE[nps].od) / 2, i = o - (wall ?? PIPE[nps][sch]); return merge(lathe([[i, 0], [o - 0.6, 0], [o, 0.6], [o, L - 0.6], [o - 0.6, L], [i, L]], { seg }), lathe([[i, L], [i, 0]], { seg })); }
/** Instrument tubing through points. */
export const tubing = (path, od = 12.7, opts = {}) => sweep(path, { r: od / 2, ring: 14, ...opts });
/** Compression fitting on a tube, axis y: hex nut, body hex, stub. About 40 mm long. */
export const tubeFitting = (od = 12.7) => { const k = od / 12.7; return merge(xf(hexNut(22.2 * k, 17 * k, od), { p: [0, 14 * k, 0] }), xf(hexNut(23.8 * k, 9 * k, 0), { p: [0, 4 * k, 0] }), lathe([[0, 0], [10 * k, 0], [10 * k, 4 * k]], { seg: 24 }), lathe([[9 * k, 31 * k], [8 * k, 33 * k], [od / 2, 33.5 * k]], { seg: 24 })); };
/** Cable gland or conduit plug, axis y pointing out of the housing, thread hidden below y = 0. */
export const cableGland = (af = 27, cable = 9) => merge(xf(hexNut(af, 9, 0), {}), lathe([[af * 0.44, 9], [af * 0.44, 12], [af * 0.47, 12]], { seg: 28 }), xf(hexNut(af * 0.96, 13, 0, { chamfer: 'top' }), { p: [0, 12, 0] }), lathe([[af * 0.4, 25], [af * 0.34, 29], [cable / 2 + 1.4, 31], [cable / 2, 31]], { seg: 28 }));
export const conduitPlug = (af = 22) => merge(lathe([[0, 0], [af * 0.62, 0], [af * 0.62, 3], [af * 0.58, 4], [0, 4]], { seg: 28 }), xf(hexNut(af * 0.72, 7, 0, { chamfer: 'top' }), { p: [0, 4, 0] }));

/** Engraved or printed plate facing +z, centred. rows: [[label, value], …]. Returns a group: plate and rivets. */
export function nameplate({ w = 60, h = 30, title = '', rows = [], bg = '#c9ccce', ink = '#16181a', band = null, rivets = true, t = 0.8, px = 12, metal = 0.6 } = {}) {
  const cv = canvas(Math.round(w * px), Math.round(h * px), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = ink; g.lineWidth = px * 0.25; g.strokeRect(px * 0.8, px * 0.8, W - px * 1.6, H - px * 1.6); let y = px * 1.6; const fs = (H - px * 3.2) / (rows.length + (title ? 1.7 : 0)); g.textBaseline = 'middle'; if (title) { if (band) { g.fillStyle = band; g.fillRect(px * 0.8, px * 0.8, W - px * 1.6, fs * 1.55); } g.fillStyle = band ? '#ffffff' : ink; g.font = `700 ${fs * 0.98}px Arial, "Noto Sans CJK TC", sans-serif`; g.textAlign = 'center'; g.fillText(title, W / 2, y + fs * 0.62, W - px * 5); y += fs * 1.6; } g.fillStyle = ink; for (const [a, b] of rows) { g.textAlign = 'left'; g.font = `500 ${fs * 0.66}px Arial, "Noto Sans CJK TC", sans-serif`; g.fillText(a, px * 2.4, y + fs / 2, W * 0.4); g.font = `700 ${fs * 0.72}px "Courier New", "Noto Sans Mono CJK TC", monospace`; g.fillText(b, W * 0.42, y + fs / 2, W * 0.54); y += fs; } });
  const g = extrude([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], t, { bevel: Math.min(0.25, t / 3) }), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  const o = group(mesh(g, mat.metal('#ffffff', { map: texture(cv, { color: true, wrap: false }), metalness: metal, roughness: 0.42 }), 'Nameplate')); if (rivets) { const r = Math.min(w, h) * 0.028; o.add(instances(lathe([[r, 0], [r * 0.8, r * 0.5], [0, r * 0.7]], { seg: 12 }), mat.steel(), [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, y]) => mat4({ p: [x * (w / 2 - r * 2.6), y * (h / 2 - r * 2.6), t / 2], y: [0, 0, 1] })))); } return o;
}

/**
 * Dual-compartment field transmitter housing: the painted casting used on pressure, temperature and flow transmitters.
 * Axis of the drum = z (window cover towards +z, terminal cover towards -z), origin = middle of the drum, neck pointing down.
 *   r: drum radius, half: half length of the casting without covers, neck: [radius, distance from the axis down to its end]
 *   display: { value, unit, tag, bar } draws a lit LCD behind the window; null = blank front cover
 * Returns { body, front, rear, display, screws, ports: { left, right, neck }, material } — meshes and groups to put into your own parts.
 * The casting is hollow with a wall between the two chambers, so it can be sectioned. ports are the conduit mouths (centre points; they face +x / -x).
 */
export function transmitterHead({ r = 41, half = 33, neck = [22, 74], paint = '#2f5f8f', coverPaint = null, display = { value: '4.217', unit: 'bar', tag: 'PT-101', bar: 0.62 }, cell = 1.7, boss = 17, bossAt = 60, bossY = -4, lugs = 8 } = {}) {
  const D = sdf, cz = (R, z0, z1) => (p) => Math.max(Math.hypot(p[0], p[1]) - R, z0 - p[2], p[2] - z1), cx = (R, x0, x1, y, k = 3) => (p) => { const a = Math.hypot(p[1] - y, p[2]) - R, b = Math.max(x0 - p[0], p[0] - x1); return Math.min(Math.max(a, b) + k, 0) + Math.hypot(Math.max(a + k, 0), Math.max(b + k, 0)) - k; }, cy = (R, R2, y0, y1) => (p) => { const t = clamp((p[1] - y0) / (y1 - y0)); return Math.max(Math.hypot(p[0], p[2]) - (R + (R2 - R) * t), y0 - p[1], p[1] - y1); };
  const outer = D.blend(9, cz(r - 2, -half, half), cx(boss, -bossAt, bossAt, bossY), cy(neck[0], neck[0] + 5, -neck[1], 0)), ring = D.union(cz(r + 1.5, half - 9, half), cz(r + 1.5, -half, -half + 9)), solid = D.blend(3, outer, ring, D.box([0, r * 0.92, 0], [9, 7, half * 0.55], 4));
  const inner = D.union(cz(r - 7, 4, half + 9), cz(r - 7, -half - 9, -4), cx(9.5, -bossAt - 9, bossAt + 9, bossY, 0.1), cy(neck[0] - 7, neck[0] - 7, -neck[1] - 9, -6)), field = D.cut(solid, inner);
  const M = mat.lacquer(paint, { roughness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.3, normalMap: bump('rough', { size: 256, strength: 0.5, repeat: [2, 2] }, 21, 18, 3), normalScale: new THREE.Vector2(0.35, 0.35) }), C = coverPaint ? M.clone() : M; if (coverPaint) C.color.set(coverPaint);
  const body = mesh(boxUV(sdfMesh(field, [[-bossAt - 3, bossAt + 3], [-neck[1] - 3, r + 9], [-half - 3, half + 3]], cell), 60), M, 'Housing');
  const R = r + 5, H = 27, lug = xf(box(9, 5, H - 9, 2), { p: [0, R + 0.6, H / 2 - 1] }), ringOf = (hole, L) => [lathe([[r - 1, 0], [R - 1, 0], [R, 1], [R, L - 5], [R - 1.5, L - 2], [R - 5, L], ...(hole ? [[hole + 2, L], [hole, L - 2], [hole, L - 9], [r - 6, L - 9], [r - 6, 0], [r - 1, 0]] : [[R - 11, L + 1.5], [0, L + 2.2]])], { seg: 72 }), ...(hole ? [] : [lathe([[0, L - 5], [r - 6, L - 5], [r - 6, 0], [r - 1, 0]], { seg: 72 })]), ...range(lugs, (i) => xf(lug.clone(), { r: [0, 0, 360 * i / lugs + 180 / lugs] })).map((g) => xf(g, { r: [-90, 0, 0] }))]; // turned about y, laid along z below
  const lay = (g, s) => xf(g, { r: [s > 0 ? 90 : -90, 0, 0], p: [0, 0, s * (half - 1)] }), front = group(mesh(lay(merge(...ringOf(display ? r - 10 : 0, H)), 1), C, 'FrontCover')), rear = group(mesh(lay(merge(...ringOf(0, H - 6)), -1), C, 'RearCover')); let screen = null;
  if (display) {
    front.add(mesh(xf(cyl(r - 9.5, 5, { seg: 64 }), { r: [90, 0, 0], p: [0, 0, half + H - 15] }), mat.pane('#e6f2f0', { opacity: 0.16 }), 'Window'));
    const cv = canvas(512, 512, (g) => { g.fillStyle = '#23282b'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#b9c7ad'; g.beginPath(); g.roundRect(96, 150, 320, 206, 14); g.fill(); g.fillStyle = '#1b231b'; g.textAlign = 'center'; g.font = '700 92px "Courier New", monospace'; g.fillText(display.value, 256, 248, 296); g.font = '600 36px Arial, sans-serif'; g.fillText(display.unit, 256, 296); g.fillRect(120, 314, 272 * (display.bar ?? 0.5), 14); g.strokeStyle = '#1b231b'; g.lineWidth = 3; g.strokeRect(120, 314, 272, 14); g.fillStyle = '#dfe5e4'; g.font = '600 34px Arial, sans-serif'; g.fillText(display.tag ?? '', 256, 122); for (const [x, s] of [[196, '▲'], [316, '▼']]) { g.beginPath(); g.arc(x, 404, 22, 0, 7); g.fillStyle = '#4b5458'; g.fill(); g.fillStyle = '#e8ecec'; g.font = '26px Arial'; g.fillText(s, x, 413); } }), face = xf(cyl(r - 8, 3, { seg: 64 }), { r: [90, 0, 0] }), p = face.attributes.position, u = face.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / (2 * (r - 8)) + 0.5, p.getY(i) / (2 * (r - 8)) + 0.5);
    const T = texture(cv, { color: true, wrap: false }); screen = mesh(face, mat.plastic('#ffffff', { map: T, emissive: '#ffffff', emissiveMap: T, emissiveIntensity: 0.22, roughness: 0.5 }), 'Display'); screen.position.z = half + 3;
  }
  const screws = instances(capScrew(3.4, 5), mat.steel(), [1, -1].map((s) => mat4({ p: [r * 0.72, -r * 0.72, s * (half - 4)], y: [0.7, -0.7, 0] })), 'LockScrews');
  return { body, front, rear, display: screen, screws, material: M, ports: { left: [bossAt, bossY, 0], right: [-bossAt, bossY, 0], neck: [0, -neck[1], 0] } };
}
