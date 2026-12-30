// Colours and surfaces. The skin is one white wet material with colours baked into the corners; the panel is drawn on a canvas.
import * as K from '../../kit/index.js';
import { cav, fat, meat, aorO, pulO, veinO, outer, hollow, DESK, COLS, BAR, CHART, GATES, clamp, smooth, lerp } from './size.js';
const FONT = '"Noto Sans TC", "Noto Sans CJK TC", sans-serif', { THREE, mat } = K, { min, abs } = Math, hex = (h) => new THREE.Color(h);
const N1 = K.noise(11), N2 = K.noise(23), T = { muscle: hex('#a23b33'), dark: hex('#7c2a28'), atrium: hex('#b4554b'), fat: hex('#e9c36c'), fat2: hex('#f3dda0'), aorta: hex('#cf4a3c'), pulm: hex('#5a7fb8'), vein: hex('#6a83b4'), pv: hex('#c9584c'), endoL: hex('#cf7464'), endoR: hex('#b9686f'), endoA: hex('#d98c7c'), intima: hex('#ecc9a8'), intimaB: hex('#b9bcd0'), cut: hex('#bb4a40'), cut2: hex('#9c332e'), rim: hex('#e7b79c'), string: hex('#f3e6cf') };
/** Colour of a skin corner: which layer it lies on decides. */
export function skinColour(x, y, z) {
  const h = hollow(x, y, z), o = outer(x, y, z), n = N1.fbm(x * 0.05, y * 0.05, z * 0.05, 4), m = N2(x * 0.22, y * 0.22, z * 0.22), c = new THREE.Color();
  if (abs(h) < abs(o) - 0.15) { const d = { lv: cav.lv(x, y, z), rv: cav.rv(x, y, z), ra: cav.ra(x, y, z), la: cav.la(x, y, z), aor: cav.aor(x, y, z), pul: cav.pul(x, y, z) }; let b = 1e9, k = 'lv'; for (const q in d) if (d[q] < b) { b = d[q]; k = q; } c.copy({ lv: T.endoL, rv: T.endoR, ra: T.endoA, la: T.endoA, aor: T.intima, pul: T.intimaB }[k]).lerp(T.dark, clamp(0.16 + 0.5 * n + 0.12 * m)); return c; }
  const a = aorO(x, y, z), p = pulO(x, y, z), v = veinO(x, y, z), w = meat(x, y, z), pipe = min(a, p, v); c.copy(T.muscle).lerp(T.dark, clamp(0.25 + 0.9 * n)).lerp(T.atrium, smooth(8, 24, y + 0.15 * abs(x)) * 0.75);
  const lone = smooth(-0.4, 2.2, w - pipe); if (lone > 0) c.lerp(new THREE.Color().copy(pipe === a ? T.aorta : pipe === p ? T.pulm : (z < -20 && y > 20 && x > -24) || x > 40 ? T.pv : T.vein).lerp(hex('#ffffff'), 0.06 + 0.1 * m), lone);
  const f = fat(x, y, z), g = clamp(smooth(0.18, 0.62, f + 0.34 * n + 0.1 * m)); if (g > 0) c.lerp(new THREE.Color().copy(T.fat).lerp(T.fat2, clamp(0.5 + m * 0.6)), g * 0.92); const scraps = smooth(0.24, 0.42, N1.fbm(x * 0.035 + 7, y * 0.06, z * 0.035, 3)) * (1 - lone) * smooth(26, 10, abs(y + 2)) ; return c.lerp(T.fat, scraps * 0.55);
}
/** Cut faces: muscle with fibres that run round the chamber, a pale line along both skins. */
export function cutColour(x, y, z) { const h = -hollow(x, y, z), o = -outer(x, y, z), d = min(abs(h), abs(o)), t = h / (abs(h) + abs(o) + 0.01), n = N2(x * 0.2, y * 0.2, t * 3), c = new THREE.Color().copy(T.cut).lerp(T.cut2, clamp(0.4 + 0.75 * n)); const w = meat(x, y, z); if (w > 0.8) c.copy(T.rim).lerp(T.cut, 0.25); if (abs(o) < 3 && fat(x, y, z) > 0.45) c.lerp(T.fat, 0.85); return c.lerp(T.rim, smooth(2.6, 0.2, d) * 0.7); }
/** Leaflets: thin, pearly, a little pink at the hinge. */
export const leafColour = (v, u = 0) => new THREE.Color().copy(T.string).lerp(T.endoA, 0.12 + 0.6 * (1 - v) ** 2 + 0.16 * N2(u * 26, v * 2.2, 3)).multiplyScalar(0.94 + 0.12 * N1(u * 40, v * 1.4, 9));

const canvasTexture = (cv) => K.texture(cv, { color: true, wrap: false });
/** The desk: six columns with their scales and the chart of one beat. rows: recorded pressures. */
export function deskFace(rows, T1) {
  const P = 10, W = DESK.w * P, H = DESK.len * P, X = (u) => (u + DESK.w / 2) * P, Y = (v) => (DESK.len / 2 - v) * P;
  return canvasTexture(K.canvas(W, H, (g) => {
    g.fillStyle = '#f1ead9'; g.fillRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round'; const txt = (s, u, v, size, col = '#33343a', al = 'center', w = 600) => { g.fillStyle = col; g.font = `${w} ${size * P}px ${FONT}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, X(u), Y(v)); };
    for (const [u0, u1, col] of [[-93, -41, '#dfe6f2'], [-37, 15, '#f6ded6'], [18, 93, '#fbf7ec']]) { g.fillStyle = col; g.beginPath(); g.roundRect(X(u0), Y(36.5), (u1 - u0) * P, 73 * P, 26); g.fill(); }
    txt('右邊：送去肺', -67, 31.6, 4.6, '#33528c'); txt('左邊：送去全身', -11, 31.6, 4.6, '#9c2f25'); txt('左心一下的壓力', 55.5, 31.6, 4.6);
    const names = { ra: '右心房', rv: '右心室', pa: '肺動脈', la: '左心房', lv: '左心室', sa: '主動脈' };
    for (const c of COLS) { g.fillStyle = 'rgba(40,36,34,.82)'; g.beginPath(); g.roundRect(X(c.u - BAR.w / 2 - 0.7), Y(BAR.v0 + BAR.h + 0.7), (BAR.w + 1.4) * P, (BAR.h + 1.4) * P, 10); g.fill(); txt(names[c.k], c.u, -31.5, 3.9); }
    for (const [u, mx, st, col] of [[-93, 40, 10, '#33528c'], [-37, 140, 20, '#9c2f25']]) for (let q = 0; q <= mx; q += st) { const v = BAR.v0 + q / mx * BAR.h; g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.moveTo(X(u + 4.0), Y(v)); g.lineTo(X(u + 5.0), Y(v)); g.stroke(); txt(String(q), u + 3.5, v, 2.1, col, 'right'); }
    for (const q of GATES) { g.strokeStyle = 'rgba(60,50,46,.35)'; g.lineWidth = 6; g.beginPath(); g.moveTo(X(q.u - 4.6), Y(-26.4)); g.lineTo(X(q.u + 4.6), Y(-26.4)); g.stroke(); }
    const CX = (t) => X(lerp(CHART.u0, CHART.u1, t / T1)), CY = (p) => Y(CHART.v0 + p / CHART.max * CHART.h); g.strokeStyle = 'rgba(90,80,70,.25)'; g.lineWidth = 2; for (let p = 0; p <= 140; p += 20) { g.beginPath(); g.moveTo(CX(0), CY(p)); g.lineTo(CX(T1), CY(p)); g.stroke(); txt(String(p), CHART.u0 - 1.2, CHART.v0 + p / CHART.max * CHART.h, 2.2, '#6a635a', 'right'); }
    const open = (k, col) => { g.fillStyle = col; let a = null; rows.forEach((r, i) => { const on = r.z[k] > 0.5; if (on && a === null) a = r.t; if ((!on || i === rows.length - 1) && a !== null) { g.fillRect(CX(a), CY(140), CX(r.t) - CX(a), CY(0) - CY(140)); a = null; } }); }; open('mit', 'rgba(222,140,120,.18)'); open('aor', 'rgba(190,40,30,.16)');
    for (const [k, col, w] of [['la', '#e08a72', 7], ['sa', '#d23b2c', 7], ['lv', '#5b1f1c', 9]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); rows.forEach((r, i) => (i ? g.lineTo(CX(r.t), CY(r.p[k])) : g.moveTo(CX(r.t), CY(r.p[k])))); g.stroke(); }
    txt('主動脈', 78, 20.5, 3.1, '#d23b2c'); txt('左心室', 80, 2, 3.1, '#5b1f1c'); txt('左心房', 76, -11.2, 3.1, '#c56a52'); txt('底色：瓣膜開著的時候', 56.5, -23.6, 2.9, '#6a635a'); txt('單位：毫米汞柱', 56.5, -31.5, 3.1, '#6a635a');
  }));
}
export function makeLook(rows, T1) {
  const grain = (r, s) => K.bump('rough', { repeat: [r, r], strength: s }, 9, 14, 4), wet = (o = {}) => mat.paint('#ffffff', { vertexColors: true, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.22, normalMap: grain(1, 1.6), normalScale: new THREE.Vector2(0.4, 0.4), ...o });
  return { skin: wet(), cut: wet({ roughness: 0.55, clearcoat: 0.3 }), leaf: mat.paint('#ffffff', { vertexColors: true, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.25, side: THREE.DoubleSide, sheen: 0.4, sheenColor: hex('#fff2df') }), ring: mat.paint('#ead9bd', { roughness: 0.5, clearcoat: 0.3 }), string: mat.paint('#f4ead6', { roughness: 0.4, clearcoat: 0.4 }), artery: mat.paint('#c2261d', { roughness: 0.34, clearcoat: 0.6 }), vein: mat.paint('#46629c', { roughness: 0.36, clearcoat: 0.6 }), nerve: mat.paint('#f0d24a', { roughness: 0.5 }), spark: mat.glow('#ffe75e', { emissiveIntensity: 2.2 }), red: mat.paint('#d9261c', { roughness: 0.35, clearcoat: 0.4 }), blue: mat.paint('#3a4fa3', { roughness: 0.35, clearcoat: 0.4 }), wood: mat.lacquer('#ffffff', { map: K.wood({ base: '#6b4328', dark: '#3f2414', light: '#8d5f3a', repeat: [1, 1] }), roughness: 0.4, clearcoat: 0.5 }), brass: mat.brass({ roughness: 0.3 }), steel: mat.steel({ roughness: 0.28 }), dark: mat.paint('#2a2a2e', { roughness: 0.6 }), desk: mat.paint('#ffffff', { map: deskFace(rows, T1), roughness: 0.62 }), barR: mat.glow('#d8362a', { color: '#b8261b', emissiveIntensity: 0.55 }), barB: mat.glow('#4a72cc', { color: '#34559f', emissiveIntensity: 0.55 }), dotV: mat.paint('#5b1f1c'), dotA: mat.paint('#d23b2c'), dotL: mat.paint('#e08a72'), pane: mat.pane('#ffffff', { opacity: 0.1 }) };
}
