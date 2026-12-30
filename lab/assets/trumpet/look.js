// Materials and the printed desk of the trumpet.
import * as K from '../../kit/index.js';
import { D, L0, need, range, RAD } from './size.js';
import { DESK, DESKL, RULER, STAFF, DIAL, staffV } from './parts.js';
const { mat, THREE } = K;
export const HUE = ['#d0493c', '#e9a21d', '#3a9a5c'], AIR = '#2f74c8';               // valve 1, 2, 3, and the tube that is always there

export function makeLook() {
  const lacq = (o) => mat.brass({ color: '#f2c25e', roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.08, envMapIntensity: 1.35, side: THREE.DoubleSide, ...o });
  const tint = (c, op) => mat.pane(c, { opacity: op, roughness: 0.05 });
  return {
    brass: lacq({}), bell: lacq({ color: '#f5c766', roughness: 0.18 }), silver: mat.metal('#d9dcdf', { roughness: 0.2, side: THREE.DoubleSide }), nickel: mat.metal('#d6d7d4', { roughness: 0.24, envMapIntensity: 1.3, side: THREE.DoubleSide }), monel: mat.metal('#dadad4', { roughness: 0.32, side: THREE.DoubleSide }), port: mat.copper({ color: '#c98a58', roughness: 0.32, side: THREE.DoubleSide }),
    spring: mat.steel({ roughness: 0.28 }), guide: mat.plastic('#e9e4d6'), felt: HUE.map((c) => mat.cloth(c)), black: mat.cloth('#22211f'), plate: mat.brass({ color: '#ffffff', roughness: 0.42, metalness: 0.55, map: plate() }), cut: mat.metal('#8a5f1e', { roughness: 0.5 }), cork: mat.paint('#c99a63', { roughness: 0.9 }), pearl: mat.lacquer('#f2efe6', { roughness: 0.25, sheen: 0.8, sheenColor: new THREE.Color('#bfe0ea'), iridescence: 0.7, iridescenceIOR: 1.6 }),
    walnut: mat.lacquer('#ffffff', { map: K.wood({ base: '#6b4a30', dark: '#2f1c10', light: '#9a7049', seed: 21, rings: 9, streak: 0.7 }), roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.3 }), rubber: mat.rubber(), card: mat.paint('#ffffff', { map: desk(), roughness: 0.7 }), ink: mat.lacquer('#1b1a1c', { roughness: 0.4 }), red: mat.lacquer('#c8362b'), hue: HUE.map((c) => mat.lacquer(c, { roughness: 0.4 })), air: mat.lacquer(AIR, { roughness: 0.4 }),
    glass: tint('#9cc6d6', 0.3), glassHue: HUE.map((c) => tint(c, 0.32)), glassMain: tint('#8fb8e8', 0.34), bead: [AIR, ...HUE].map((c) => mat.paint(c, { roughness: 0.35, emissive: c, emissiveIntensity: 0.25 })), wave: mat.glow('#f3d58a', { emissiveIntensity: 1.1 }),
  };
}
/** Paper on the desk: ruler, staff, dial. Drawn at 4 dots to the millimetre. */
function desk() {
  const W = DESK.x1 - DESK.x0, H = DESKL, q = 4, c = K.canvas(Math.round(W * q), Math.round(H * q), (g, w, h) => {
    const X = (u) => (u - DESK.x0) * q, V = (v) => h - v * q, ink = '#26221d', font = (s, b = '') => { g.font = `${b} ${s * q}px "Noto Sans TC", "Noto Sans CJK TC", sans-serif`; }, line = (a, b, t, s = ink) => { g.strokeStyle = s; g.lineWidth = t * q; g.beginPath(); g.moveTo(X(a[0]), V(a[1])); g.lineTo(X(b[0]), V(b[1])); g.stroke(); }, text = (t, u, v, s, al = 'center', b = '', col = ink) => { font(s, b); g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(t, X(u), V(v)); };
    g.fillStyle = '#f4ecd8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(120,90,40,${0.02 + 0.03 * ((i * 7919) % 97) / 97})`; g.fillRect(((i * 7907) % 9973) / 9973 * w, ((i * 6311) % 9967) / 9967 * h, 3, 3); }
    g.strokeStyle = '#8d6a35'; g.lineWidth = 0.7 * q; g.strokeRect(2 * q, 2 * q, w - 4 * q, h - 4 * q);
    // the ruler: the tube pulled straight, one to five; a mark for the length each of the seven notes ought to have
    const R = RULER, y = R.v + R.h; line([R.x, y + 0.4], [R.x + need(6) / D.scale + L0 / D.scale + 6, y + 0.4], 0.35); for (let cm = 0; cm <= 210; cm += 10) { const u = R.x + cm * 10 / D.scale; line([u, y + 0.4], [u, y + (cm % 50 ? 1.6 : 2.8)], 0.5); if (cm % 50 === 0 && cm < 150) text(`${cm}`, u, y + 5.4, 4.2); }
    range(7, (i) => { const u = R.x + (L0 + need(i)) / D.scale; line([u, R.v - 1.2], [u, y + 3.2], 0.9, '#b3402a'); text(['0', '−1', '−2', '−3', '−4', '−5', '−6'][i], u, y + 6, 4.6, 'center', 'bold', '#b3402a'); }); text('把管子拉直（1:5，公分）', R.x + 150, y + 5.4, 4.2, 'center'); text('降半音數', R.x + (L0 + need(6)) / D.scale + 5, y + 6, 4, 'left', '', '#b3402a');
    // the staff
    const x0 = -232, x1 = -58; for (const s of [2, 4, 6, 8, 10]) line([x0, staffV(s)], [x1, staffV(s)], 0.62); line([x1, staffV(2)], [x1, staffV(10)], 0.9); for (const s of [0, -2, -4, 12, 14]) line([STAFF.x - 6.4, staffV(s)], [STAFF.x + 6.4, staffV(s)], 0.4, 'rgba(38,34,29,0.5)');
    { // treble clef
      const p = (u, s) => [X(-219 + u), V(staffV(s))]; g.strokeStyle = ink; g.lineWidth = 1.5 * q; g.lineCap = 'round'; g.beginPath(); g.moveTo(...p(0.6, 4)); g.bezierCurveTo(...p(-2.6, 4.2), ...p(-2.4, 6.4), ...p(0.6, 6.2)); g.bezierCurveTo(...p(5, 5.8), ...p(4.4, 2), ...p(0.2, 2)); g.bezierCurveTo(...p(-6.4, 2.1), ...p(-6.6, 6), ...p(-2, 8)); g.bezierCurveTo(...p(3.4, 10.4), ...p(2.8, 13), ...p(1.2, 13.2)); g.bezierCurveTo(...p(-1.6, 13), ...p(-1.4, 9.4), ...p(-0.4, 6)); g.lineTo(...p(1.4, -0.4)); g.bezierCurveTo(...p(1.6, -2), ...p(-1.6, -2.2), ...p(-2, -0.8)); g.stroke(); g.fillStyle = ink; g.beginPath(); g.arc(...p(-1.3, -0.6), 1.3 * q, 0, 7); g.fill(); }
    // usual fingering of one octave
    const names = [['C', '○○○'], ['D', '●○●'], ['E', '●●○'], ['F', '●○○'], ['G', '○○○'], ['A', '●●○'], ['B', '○●○'], ['C', '○○○']]; text('常用按法', -36, staffV(12.8), 5, 'left', 'bold'); names.forEach(([n, f], i) => { const u = -30 + i * 15.4; text(n, u, staffV(9), 6.4, 'center', 'bold'); [...f].forEach((k, j) => { g.beginPath(); g.arc(X(u), V(staffV(6 - j * 2.3)), 2.2 * q, 0, 7); g.fillStyle = k === '●' ? HUE[j] : '#f4ecd8'; g.fill(); g.strokeStyle = ink; g.lineWidth = 0.5 * q; g.stroke(); }); });
    // the tuner
    const C = DIAL; g.strokeStyle = ink; g.lineWidth = 0.7 * q; g.beginPath(); g.arc(X(C.x), V(C.v), (C.r + 1) * q, -Math.PI * 5 / 6, -Math.PI / 6); g.stroke(); g.strokeStyle = 'rgba(58,154,92,0.55)'; g.lineWidth = 3 * q; g.beginPath(); g.arc(X(C.x), V(C.v), (C.r - 1) * q, (-90 - 5) * RAD, (-90 + 5) * RAD); g.stroke();
    for (let k = -60; k <= 60; k += 10) { const a = k * RAD, s = Math.sin(a), z = Math.cos(a), long = k % 20 === 0; line([C.x + s * (C.r - (long ? 4 : 2)), C.v + z * (C.r - (long ? 4 : 2))], [C.x + s * (C.r + 1), C.v + z * (C.r + 1)], long ? 0.9 : 0.55); } for (const [k, t] of [[-60, '−60'], [0, '0'], [60, '60']]) text(t, C.x + Math.sin(k * RAD) * (C.r + 6), C.v + Math.cos(k * RAD) * (C.r + 5), 4.6); text('太低', C.x - 22, C.v + 1, 4.6); text('太高', C.x + 22, C.v + 1, 4.6); text('音準（分）', 112, staffV(12.8), 5, 'center', 'bold');
  });
  return K.texture(c, { color: true, wrap: false });
}
/** Name plate on the back of the desk. */
function plate() { return K.texture(K.canvas(944, 176, (g, w, h) => { g.fillStyle = '#d9b25c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#4a3310'; g.lineWidth = 5; g.strokeRect(14, 14, w - 28, h - 28); g.fillStyle = '#3a270b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 62px "Noto Serif TC", "Noto Sans TC", "Noto Sans CJK TC", serif'; g.fillText('降 B 調小號', w / 2, 66); g.font = '40px "Noto Sans TC", "Noto Sans CJK TC", sans-serif'; g.fillText('空管 148 公分，全按多 55 公分', w / 2, 126); }), { color: true, wrap: false }); }
