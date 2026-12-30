// Colours and engraved faces: the figures round the wheels, the plates, the printed table. Everything is painted here, no files.
import * as K from '../../kit/index.js';
import { D, N, NAMES } from './size.js';
const SERIF = '"Noto Serif CJK TC","Songti TC","PMingLiU",serif', LATIN = 'Georgia,"Times New Roman",serif', INK = '#17191c';
const text = (w, h, draw) => K.texture(K.canvas(w, h, draw), { color: true, wrap: false });
const say = (g, s, x, y, px, { font = LATIN, weight = 700, align = 'center', color = INK, squeeze = 1 } = {}) => { g.save(); g.translate(x, y); g.scale(squeeze, 1); g.font = `${weight} ${px}px ${font}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, 0, 0); g.restore(); };
const silver = (g, w, h, seed = 1) => { const r = K.rng(seed); g.fillStyle = '#e2ded2'; g.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,250' : '120,116,104'},${0.02 + r() * 0.05})`; g.fillRect(r() * w, r() * h, 20 + r() * w * 0.4, 1); } };
/** Four times 0 to 9: falling to the right in the upper half, rising in the lower one. */
export const digits = () => text(2560, 192, (g, w) => { silver(g, w, 192, 4); for (let r = 0; r < 2; r++) for (let j = 0; j < 40; j++) { const x = (j + 0.5) * 64, d = r ? j % 10 : (39 - j) % 10; say(g, `${d}`, x, r * 96 + 51, 86, { squeeze: 0.98, color: d ? INK : '#9c2a1c' }); g.fillStyle = 'rgba(60,52,40,.55)'; g.fillRect(j * 64 - 1, r * 96 + 74, 2, 22); g.fillRect(j * 64 - 1, r * 96, 2, 10); } });
/** Names of the columns, one above the other. */
export const heads = () => text(512, 512, (g, w) => { silver(g, w, w, 7); NAMES.forEach((s, i) => { say(g, s, w / 2 - (i ? 30 : 0), i * 128 + 66, 76, { font: SERIF }); if (i) say(g, `Δ${['', '¹', '²', '³'][i]}`, w - 74, i * 128 + 62, 62, { weight: 600 }); g.strokeStyle = 'rgba(40,36,30,.6)'; g.lineWidth = 4; g.strokeRect(10, i * 128 + 10, w - 20, 108); }); });
export const title = () => text(1600, 128, (g, w, h) => { g.fillStyle = '#b98d3f'; g.fillRect(0, 0, w, h); const r = K.rng(3); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,235,180' : '80,50,10'},${r() * 0.09})`; g.fillRect(r() * w, r() * h, 60 + r() * 500, 1); } say(g, '差分機', 235, h / 2 + 3, 84, { font: SERIF, color: '#2a1c08' }); say(g, 'DIFFERENCE  ENGINE', 830, h / 2 + 4, 68, { color: '#2a1c08' }); say(g, '4 × 8', 1405, h / 2 + 4, 60, { color: '#2a1c08', weight: 600 }); });

/** Silvered strip in front of a column: which place each window shows. */
export const PLACES = ['個', '十', '百', '千', '萬', '十萬', '百萬', '千萬'];
export const strip = () => { const s = 5, w = D.strip.w * s, [y0, y1] = [D.bed.plate[1], D.top.plate[0]], h = (y1 - y0) * s; return text(w, h, (g) => { silver(g, w, h, 11); PLACES.forEach((q, i) => { const y = h - (D.z0 + i * D.pitch + 11.3 - y0) * s; say(g, q, w / 2 - 4, y, q.length > 1 ? 35 : 48, { font: SERIF }); g.fillStyle = '#9c2a1c'; g.beginPath(); g.moveTo(w - 16, y - 7); g.lineTo(w - 6, y); g.lineTo(w - 16, y + 7); g.fill(); }); g.strokeStyle = 'rgba(60,54,44,.7)'; g.lineWidth = 3; g.strokeRect(7, 7, w - 14, h - 14); }); };
/** Four cards one above the other: what is to be set for each table. */
export const cards = (list) => { const w = 1500, h = 186; return text(w, h * 4, (g) => list.forEach((c, i) => { const y = i * h; g.save(); g.translate(0, y); g.fillStyle = '#efe6cd'; g.fillRect(0, 0, w, h); const r = K.rng(i + 5); for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(140,110,60,${r() * 0.05})`; g.fillRect(r() * w, r() * h, r() * 300, 2); } g.strokeStyle = '#8c2f22'; g.lineWidth = 5; g.strokeRect(12, 12, w - 24, h - 24); say(g, c.zh, 40, 68, 66, { font: SERIF, align: 'left', color: '#8c2f22' }); say(g, c.rule, 40, 136, 54, { font: `${LATIN.split(',')[0]},${SERIF}`, align: 'left', weight: 600 }); c.set.forEach((s, k) => { const x = 440 + k * 262 + 120; say(g, NAMES[k], x, 58, 38, { font: SERIF, weight: 600, color: '#5a4a34' }); say(g, s, x, 122, 58); }); g.restore(); })); };

// ---------------------------------------------------------------- the printed table: 24 lines of paper in one picture, one under the other, used again and again
export const SLOTS = 24, LINE = [1116, 72]; const pitch = LINE[0] / D.paper.w * D.rod.step;
export function table(lines) {
  const cv = K.canvas(LINE[0], LINE[1] * SLOTS, () => {}), g = cv.getContext('2d'), map = K.texture(cv, { color: true, wrap: false });
  const line = (k, s) => { const [w, h] = LINE, y = k * h, r = K.rng(k * 7 + 3 + (s ? [...s].reduce((a, c) => a * 3 + c.charCodeAt(0), 1) % 991 : 0)); g.fillStyle = '#f3ecd9'; g.fillRect(0, y, w, h); for (let i = 0; i < 24; i++) { g.fillStyle = `rgba(150,120,70,${r() * 0.05})`; g.fillRect(r() * w, y + r() * h, r() * 160, 1); } if (!s) return;
    [...s].forEach((c, i) => { const x = w / 2 + (i - (N - 1) / 2) * pitch, dy = (r() - 0.5) * 3; say(g, c, x, y + h / 2 + 4 + dy, 66, { squeeze: 0.95, color: `rgba(24,24,40,${0.82 + r() * 0.16})` }); }); };
  lines.forEach((s, k) => line(k, s)); return { map, line: (k, s) => { line(k, s); map.needsUpdate = true; }, clear: () => { for (let k = 0; k < SLOTS; k++) line(k, null); map.needsUpdate = true; } };
}
/** The figures on a type wheel, read backwards as type must be: ten of them round the wheel. */
export const type = () => text(640, 96, (g, w, h) => { g.fillStyle = '#6b4a2a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 10; i++) { g.save(); g.translate((i + 0.5) * 64, 0); g.scale(-1, 1); say(g, `${i}`, 0, h / 2 + 3, 78, { color: '#e8c78c' }); g.restore(); } });

export const look = () => { const { mat } = K; return {
  works: mat.metal('#ffffff', { roughness: 0.3, vertexColors: true }), brass: mat.brass({ color: '#cf9f4c', roughness: 0.27 }), steel: mat.steel({ color: '#bcc2c8', roughness: 0.27 }), dull: mat.metal('#7d858b', { roughness: 0.42 }),
  iron: mat.lacquer('#22384c', { roughness: 0.5, clearcoat: 0.55, clearcoatRoughness: 0.28, envMapIntensity: 0.85 }), cam: mat.metal('#8b9298', { roughness: 0.38 }), wood: mat.lacquer('#a56a34', { roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 }), felt: mat.plastic('#20242c', { roughness: 0.95 }), paper: mat.paint('#f3ecd9', { roughness: 0.95 }),
  gold: mat.brass({ color: '#d8b060', roughness: 0.3 }),
}; };
