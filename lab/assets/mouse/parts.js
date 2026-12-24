// Small bought-in parts of the mouse and what is printed on things. Each returns plain geometry or a group, standing on y = 0.
import * as K from '../../kit/index.js';
const { THREE, mat, mesh, group, at, xf, merge, range, TAU } = K;

const box = (w, h, d, r = 0) => K.box(w, h, d, r, 1);
export const hexPts = (af, a0 = 30) => range(6, (i) => [af / Math.sqrt(3) * Math.cos((a0 + i * 60) * K.RAD), af / Math.sqrt(3) * Math.sin((a0 + i * 60) * K.RAD)]);
export const stadium = (w, h, seg = 8) => [...range(seg + 1, (i) => { const a = -Math.PI / 2 + Math.PI * i / seg; return [w / 2 - h / 2 + h / 2 * Math.cos(a), h / 2 * Math.sin(a)]; }), ...range(seg + 1, (i) => { const a = Math.PI / 2 + Math.PI * i / seg; return [-w / 2 + h / 2 + h / 2 * Math.cos(a), h / 2 * Math.sin(a)]; })];
export const moved = (pts, x, z) => pts.map(([a, b]) => [a + x, b + z]);
/** Level plate from an outline in plan ([x, z] points) between two heights. */
export const slab = (outline, y0, y1, { holes = [], bevel = 0, bevelSeg = 2 } = {}) => { const f = (L) => L.map(([x, z]) => [x, -z]); return xf(K.extrude(f(outline), y1 - y0, { bevel, bevelSeg, holes: holes.map(f) }), { r: [-90, 0, 0], p: [0, (y0 + y1) / 2, 0] }); };
/** Tube with a stadium section along +z, open at both ends: plug shells and sockets. */
export const sleeve = (w, h, t, len) => xf(K.extrude(stadium(w, h), len, { holes: [stadium(w - 2 * t, h - 2 * t)], bevel: 0.12, bevelSeg: 1 }), { p: [0, 0, len / 2] });

// ---------------------------------------------------------------- print
export const FONT = '"Noto Sans TC","Noto Sans CJK TC","PingFang TC","Microsoft JhengHei",sans-serif';
/** Flat print: a w x h mm plane facing +z with a drawing on it; k = pixels per mm. The pen's unit is a millimetre, origin at the top left. */
export function print(w, h, draw, { k = 24, o = {} } = {}) {
  const t = K.texture(K.canvas(Math.round(w * k), Math.round(h * k), (g) => { g.scale(k, k); g.textBaseline = 'middle'; draw(g); }), { color: true, wrap: false });
  const x = mesh(new THREE.PlaneGeometry(w, h), mat.paint('#ffffff', { map: t, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, ...o })); x.userData.noShadow = true; return x;
}
export const text = (g, s, x, y, size, color, align = 'left', weight = 600) => { g.fillStyle = color; g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.fillText(s, x, y); };
/** Puts a print on a surface: right and up are the reading directions of the text, in the parent's frame. */
export function lay(o, p, right, up) { const X = new THREE.Vector3(...right), Y = new THREE.Vector3(...up); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y))); o.position.set(...p); return o; }

// ---------------------------------------------------------------- electronics
const pin = mat.gold({ roughness: 0.3 }), blk = mat.plastic('#17191c'), steel = mat.steel();
/** Micro switch 12.8 x 5.8 x 6.5 mm, long side along z. The plunger is its own mesh: move it down by its travel. */
export function microSwitch(color = '#e8622a') {
  const plunger = mesh(xf(box(2.6, 1.6, 1.5, 0.25), { p: [0, 6.5, -1.4] }), mat.plastic('#f3efe6'));
  return { group: group(mesh(xf(box(5.8, 3.1, 12.8, 0.25), { p: [0, 1.6, 0] }), blk), mesh(merge(xf(box(5.7, 3.3, 12.7, 0.35), { p: [0, 4.85, 0] }), xf(box(5.76, 0.5, 3, 0.1), { p: [0, 4.2, 4.2] })), mat.plastic(color)), mesh(merge(...[-5, 0, 5].map((z) => xf(box(0.6, 1.6, 0.9), { p: [0, -0.5, z] }))), pin), plunger), plunger };
}
/** USB-C socket, mouth towards +z at z = 0. */
export const socket = () => group(mesh(xf(sleeve(9, 3.2, 0.28, 7.6), { p: [0, 0, -7.6] }), steel), mesh(xf(box(8.4, 2.6, 0.8), { p: [0, 0, -7.3] }), blk), mesh(xf(box(6.6, 0.7, 5.6, 0.15), { p: [0, 0, -4.2] }), blk), mesh(merge(...[-1, 1].flatMap((s) => range(10, (i) => xf(box(0.28, 0.06, 4), { p: [(i - 4.5) * 0.6, s * 0.37, -3.9] })))), pin));
/** USB-C plug pointing towards -z, the front face of its body at z = 0. Hollow shell, so it really goes over the tongue of the socket. */
export function plug(amber, dark) {
  const body = K.loft([[0, 11.2, 5.9], [1, 11.6, 6.2], [4, 11.6, 6.2], [15, 11.2, 6.1], [18.6, 9.6, 5.7], [20, 7.2, 5]].map(([z, w, h]) => K.superellipse(w / 2, h / 2, 3.6, 40).map(([x, y]) => [x, y, z])), { n: 26 });
  const boot = K.lathe([[0, 19.5], [2.7, 19.5], ...range(5, (i) => [[2.75 - i * 0.1, 20.2 + i * 1.7], [2.75 - i * 0.1, 21.1 + i * 1.7], [2.2 - i * 0.05, 21.2 + i * 1.7], [2.2 - i * 0.05, 21.85 + i * 1.7]]).flat(), [2.05, 29], [0, 29]], { seg: 24 });
  const ring = K.loft([[2.2, 11.72, 6.32], [3.9, 11.72, 6.32]].map(([z, w, h]) => K.superellipse(w / 2, h / 2, 3.6, 40).map(([x, y]) => [x, y, z])), { linear: true });
  return group(mesh(body, dark), mesh(xf(boot, { r: [90, 0, 0] }), dark), mesh(ring, amber), mesh(xf(sleeve(8.25, 2.42, 0.32, 6.7), { p: [0, 0, -6.5] }), steel), mesh(merge(...[-1, 1].map((s) => xf(box(6.8, 0.35, 5), { p: [0, s * 0.72, -2.6] }))), blk), mesh(xf(K.extrude(range(6, (i) => { const a = TAU * i / 6; return [2 * Math.cos(a), 2 * Math.sin(a)]; }), 0.2, { bevel: 0.08 }), { r: [90, 0, 0], p: [0, 3.12, 10] }), amber));
}
/** USB-A host plug lying flat, metal end towards -z. */
export const hostPlug = (amber, dark) => group(mesh(K.loft([[0, 14.6, 7], [1, 15.2, 7.4], [22, 15, 7.4], [28, 12, 6.8], [30, 8.4, 5.6]].map(([z, w, h]) => K.superellipse(w / 2, h / 2, 4.5, 40).map(([x, y]) => [x, y, z])), { n: 24 }), dark), mesh(xf(K.extrude(K.rrect(12, 4.5, 0.5), 12, { holes: [K.rrect(11.4, 3.9, 0.3)], bevel: 0.1, bevelSeg: 1 }), { p: [0, 0, -6] }), steel), mesh(xf(box(11, 1.7, 11), { p: [0, 0.9, -5.6] }), blk), mesh(K.loft([[3, 15.36, 7.56], [4.6, 15.36, 7.56]].map(([z, w, h]) => K.superellipse(w / 2, h / 2, 4.5, 40).map(([x, y]) => [x, y, z])), { linear: true }), amber));
/** Pan-head screw, head top at y = 0, shank downwards. */
export const screw = (r = 1.7, len = 6) => merge(K.lathe([[0, -len], [r * 0.42, -len], [r * 0.52, -len + 1], [r * 0.52, -0.95], [r, -0.95], [r, -0.35], [r * 0.8, 0], [r * 0.5, 0], [r * 0.42, -0.55], [0, -0.55]], { seg: 20 }), ...range(3, (i) => xf(box(r * 0.9, 0.1, r * 0.22), { r: [0, i * 60, 0], p: [0, -0.5, 0] })));
/** Pouch cell w x d x h with its folded top seam; the label is printed on top. */
export function battery(w, d, h) {
  const L = print(w - 3, d - 5, (g) => { const W = w - 3, H = d - 5; g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, W, H); g.fillStyle = '#f2762e'; g.fillRect(0, 0, W, 4.6); text(g, 'LITHIUM POLYMER', 1.4, 2.4, 2.5, '#fff', 'left', 800); text(g, '3.7 V  500 mAh', 1.4, 8.4, 3.5, '#1b1e22', 'left', 800); text(g, '1.85 Wh', 1.4, 12.4, 2.5, '#1b1e22'); text(g, '請勿拆解、擠壓、投入火中', 1.4, 16.2, 1.9, '#4b5057', 'left', 500); text(g, '＋ 紅　－ 黑', 1.4, 19.6, 2, '#4b5057', 'left', 500); g.strokeStyle = '#1b1e22'; g.lineWidth = 0.35; g.strokeRect(W - 7.6, 11, 6, 6); g.beginPath(); g.moveTo(W - 6.8, 11.8); g.lineTo(W - 2.4, 16.2); g.moveTo(W - 2.4, 11.8); g.lineTo(W - 6.8, 16.2); g.stroke(); }, { k: 20, o: { transparent: false, depthWrite: true } });
  return group(mesh(xf(K.box(w, h, d, 1.9, 4), { p: [0, h / 2, 0] }), mat.metal('#c9ced4', { roughness: 0.34 })), mesh(xf(box(w - 1.5, 0.35, 3, 0.1), { p: [0, h * 0.62, d / 2 + 0.6] }), mat.paint('#d9a13a', { roughness: 0.4 })), lay(L, [0, h + 0.05, -0.6], [1, 0, 0], [0, 0, -1]));
}
/** The main board seen from above: solder mask, traces, vias, silkscreen. */
export function boardMap(w, h) {
  const r = K.rng(12); return K.texture(K.canvas(640, Math.round(640 * h / w), (g, W, H) => {
    g.fillStyle = '#17493f'; g.fillRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < 90; i++) { let x = r() * W, y = r() * H; g.strokeStyle = r() < 0.5 ? '#246355' : '#1f594c'; g.lineWidth = 2 + r() * 3; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { const L = 25 + r() * 90, a = Math.floor(r() * 8) * Math.PI / 4; x += Math.cos(a) * L; y += Math.sin(a) * L; g.lineTo(x, y); } g.stroke(); g.fillStyle = '#c9a24a'; g.beginPath(); g.arc(x, y, 3.4, 0, 7); g.fill(); g.fillStyle = '#0d2a24'; g.beginPath(); g.arc(x, y, 1.4, 0, 7); g.fill(); }
    g.strokeStyle = '#e9ece6'; g.lineWidth = 1.6; g.fillStyle = '#e9ece6'; g.font = `600 17px ${FONT}`; for (const [s, x, y] of [['SW1', 60, 90], ['SW2', 530, 90], ['ENC', 60, 330], ['U1', 90, 640], ['BT1', 430, H - 40], ['AL-M1  REV C', 230, H - 18]]) g.fillText(s, x, y);
  }), { color: true, wrap: false });
}
