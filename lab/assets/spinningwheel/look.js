// Woods, wool, leather and the linen of the hoop. No files; all lettering is drawn here.
import * as K from '../../kit/index.js';
import { FEEL, clamp, range } from './size.js';
const { mat, THREE } = K, FONT = '"Noto Sans TC","Noto Sans CJK TC",sans-serif', SERIF = '"Noto Serif TC","Noto Serif CJK TC","Noto Sans CJK TC",serif', tex = (c, o = {}) => K.texture(c, { color: true, wrap: false, ...o });
/** The three plies of colour in the wool: they make the twist visible. */
export const WOOL = ['#f3e8d2', '#2f8f8b', '#e2a13c'];
/** Embroidery hoop with the enlarged yarn. The scale runs from D0 to D1 turns per cm. */
export const HOOP = { p: [-60, 63, -6], R: 10.5, yarnY: 2.1, scaleY: -4.4, half: 6.6, d0: 0.1, d1: 1.0 };
export const scaleX = (d) => -HOOP.half + 2 * HOOP.half * clamp((d - HOOP.d0) / (HOOP.d1 - HOOP.d0));
function linen() {
  const R = HOOP.R; return K.canvas(1280, 1280, (g, w, h) => {
    const X = (x) => (x + R) / (2 * R) * w, Y = (y) => h - (y + R) / (2 * R) * h, px = w / (2 * R); g.fillStyle = '#efe4cd'; g.fillRect(0, 0, w, h); g.lineWidth = 1.5; for (let i = 0; i < 320; i++) { g.strokeStyle = i % 2 ? 'rgba(150,120,80,.16)' : 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(i * 4, 0); g.lineTo(i * 4, h); g.moveTo(0, i * 4); g.lineTo(w, i * 4); g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#4b2f1c'; g.font = `900 112px ${SERIF}`; g.fillText('線有多緊', X(0), Y(6.5)); const y = Y(HOOP.scaleY), t = 0.7 * px;
    for (const [a, b, c] of [[HOOP.d0, FEEL.weak, '#b9452f'], [FEEL.weak, FEEL.low, '#d9a441'], [FEEL.low, FEEL.high, '#3f8f5a'], [FEEL.high, FEEL.snarl, '#d9a441'], [FEEL.snarl, HOOP.d1, '#b9452f']]) { g.fillStyle = c; g.fillRect(X(scaleX(a)), y - t / 2, X(scaleX(b)) - X(scaleX(a)), t); }
    g.strokeStyle = '#4b2f1c'; g.lineWidth = 6; g.setLineDash([22, 12]); g.strokeRect(X(-HOOP.half) - 8, y - t / 2 - 8, 2 * HOOP.half * px + 16, t + 16); g.setLineDash([]); g.fillStyle = '#4b2f1c'; g.font = `800 82px ${FONT}`; g.fillText('太鬆', X(-5.2), y + t * 1.7); g.fillText('剛好', X(scaleX((FEEL.low + FEEL.high) / 2)), y + t * 1.7); g.fillText('太緊', X(5.0), y + t * 1.7); g.font = `700 58px ${FONT}`; g.fillText('放大三倍', X(0), Y(-0.9));
    g.strokeStyle = '#a8322a'; g.lineWidth = 7; for (const s of [-1, 1]) for (const i of range(4)) { const x = X(s * (5.0 + i * 0.75)), yy = Y(6.3 - i * 0.75); g.beginPath(); g.moveTo(x - 11, yy - 11); g.lineTo(x + 11, yy + 11); g.moveTo(x + 11, yy - 11); g.lineTo(x - 11, yy + 11); g.stroke(); }
  });
}
/** Painted flowers for the bench, on clear ground: a rose in the middle, tulips and scrolls to both sides. */
function flowers() {
  return K.canvas(1400, 600, (g, w, h) => {
    g.clearRect(0, 0, w, h); const RED = '#b83a2a', TEAL = '#1f6f6c', GOLD = '#e8b04a', CREAM = '#f5ead2', C = [w / 2, h / 2], blob = (x, y, a, l, b, c) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -b, l, 0); g.quadraticCurveTo(l * 0.45, b, 0, 0); g.fill(); g.restore(); }, vein = (x, y, a, l) => { g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = CREAM; g.lineWidth = 4; g.beginPath(); g.moveTo(l * 0.12, 0); g.lineTo(l * 0.82, 0); g.stroke(); g.restore(); }, dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    g.lineCap = 'round'; for (const s of [-1, 1]) for (const u of [-1, 1]) {
      const X = (x) => C[0] + s * x, Y = (y) => C[1] + u * y; g.strokeStyle = TEAL; g.lineWidth = 13; g.beginPath(); g.moveTo(X(110), Y(20)); g.bezierCurveTo(X(260), Y(190), X(420), Y(190), X(520), Y(70)); g.bezierCurveTo(X(570), Y(0), X(480), Y(-10), X(470), Y(60)); g.stroke();
      const an = (a) => Math.atan2(u * Math.sin(a), s * Math.cos(a)); for (const [x, y, a, l] of [[210, 125, 1.5, 110], [300, 160, 0.3, 120], [250, 140, -0.9, 90], [390, 150, 1.2, 85], [430, 130, -0.5, 90]]) { blob(X(x), Y(y), an(a), l, l * 0.42, TEAL); vein(X(x), Y(y), an(a), l); } for (const [x, y] of [[180, 190], [350, 225], [520, 150], [560, 100]]) { dot(X(x), Y(y), 15, GOLD); dot(X(x), Y(y), 6, CREAM); }
    }
    for (const s of [-1, 1]) { const x = C[0] + s * 560, d = s > 0 ? 0 : Math.PI; for (const [a, c, l, b] of [[-0.55, RED, 130, 48], [0.55, RED, 130, 48], [0, GOLD, 125, 40]]) blob(x - s * 20, C[1], d + a, l, b, c); vein(x - s * 20, C[1], d, 105); }
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; blob(C[0], C[1], a + 0.39, 165, 52, TEAL); } for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; blob(C[0], C[1], a, 150, 66, RED); vein(C[0] + 60 * Math.cos(a), C[1] + 60 * Math.sin(a), a, 80); } dot(C[0], C[1], 46, GOLD); for (let i = 0; i < 9; i++) dot(C[0] + 28 * Math.cos(i * 0.7), C[1] + 28 * Math.sin(i * 0.7), 6, RED); dot(C[0], C[1], 12, RED);
  });
}
/** Knitting: rows of V stitches, red with a cream pattern. */
function knitted() {
  const N = 16, P = ['................', '.......#........', '......###.......', '.....##.##......', '....##...##.....', '.....##.##......', '......###.......', '.......#........', '................', '................', '#..............#', '##............##', '................', '................', '................', '................']; return K.canvas(1024, 1024, (g, w, h) => {
    const s = w / N; g.fillStyle = '#7d2217'; g.fillRect(0, 0, w, h); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const on = P[j][i] === '#', x = (i + 0.5) * s, y = (j + 0.5) * s; for (const k of [-1, 1]) { g.save(); g.translate(x + k * s * 0.23, y); g.rotate(k * 0.5); g.fillStyle = on ? '#e2d3b3' : '#a8331f'; g.beginPath(); g.ellipse(0, 0, s * 0.24, s * 0.62, 0, 0, 7); g.fill(); g.fillStyle = on ? '#f7ecd3' : '#c54a35'; g.beginPath(); g.ellipse(-s * 0.03, -s * 0.05, s * 0.13, s * 0.46, 0, 0, 7); g.fill(); g.restore(); } }
  });
}
export function makeLook() {
  const oak = K.wood({ base: '#b0733c', dark: '#6f4019', light: '#d9a263', seed: 11, rings: 3, streak: 0.45, size: [768, 384] }), turned = K.wood({ base: '#a86a34', dark: '#6d3d17', light: '#cf955a', seed: 23, rings: 5, streak: 0.4, size: [384, 384] }), dark = K.wood({ base: '#6b3a1c', dark: '#3d1e0c', light: '#93592f', seed: 31, rings: 5, streak: 0.4, size: [384, 192] }), pale = K.wood({ base: '#dcb67f', dark: '#b58750', light: '#f0d5a6', seed: 41, rings: 5, streak: 0.35, size: [384, 192] }), knit = K.bump('weave', { size: 128, strength: 2.2, repeat: [3, 3] }), fluff = K.bump('rough', { size: 128, strength: 0.9 });
  return {
    oak: mat.lacquer('#ffffff', { map: oak, roughness: 0.42, clearcoat: 0.5 }), turned: mat.lacquer('#ffffff', { map: turned, roughness: 0.38, clearcoat: 0.6 }), dark: mat.lacquer('#ffffff', { map: dark, roughness: 0.36, clearcoat: 0.6 }), pale: mat.lacquer('#ffffff', { map: pale, roughness: 0.45, clearcoat: 0.4 }),
    iron: mat.iron({ color: '#3b3a3c' }), steel: mat.steel({ color: '#d3d6d8', roughness: 0.3 }), brass: mat.brass({ roughness: 0.28 }), leather: mat.leather ? mat.leather('#7a4524') : mat.paint('#7a4524', { roughness: 0.8 }), cord: mat.cloth('#efe6cf'), knot: mat.cloth('#c23a2b'),
    wool: WOOL.map((c) => mat.cloth(c, { normalMap: fluff })), stripe: mat.cloth('#ffffff', { vertexColors: true }), fluff: mat.cloth('#ffffff', { vertexColors: true, normalMap: fluff }), mitt: mat.cloth('#ffffff', { map: K.texture(knitted(), { color: true }), normalMap: knit }), ivory: mat.plastic('#f1e6cc', { roughness: 0.35 }), flowers: mat.paint('#ffffff', { map: tex(flowers()), transparent: true, roughness: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), cuff: mat.cloth('#f0e6cf'), inside: mat.cloth('#3a1712'),
    willow: mat.paint('#b98a4e', { roughness: 0.7 }), willow2: mat.paint('#8a5f30', { roughness: 0.75 }), linen: mat.cloth('#ffffff', { map: tex(linen()), side: THREE.DoubleSide }), back: mat.cloth('#e4d6ba'), red: mat.plastic('#c7281c'), balls: ['#2f8f8b', '#e2a13c', '#b9402f'].map((c) => mat.cloth(c, { normalMap: fluff })),
  };
}
