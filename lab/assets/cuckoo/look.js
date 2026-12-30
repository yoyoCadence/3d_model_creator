// Woods, paint, metals. No files; all lettering is drawn here.
import * as K from '../../kit/index.js';
import { range, TAU, PIPE } from './size.js';
const { mat, THREE } = K, SERIF = '"Noto Serif TC","Noto Serif CJK TC","Songti TC","Noto Sans CJK TC",serif', tex = (c, o = {}) => K.texture(c, { color: true, wrap: false, ...o });
export const HOURS_ZH = ['十二', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一'];
/** Ring of the dial: dark ground, cream figures standing upright, a leaf between them. */
function face(R0, R1) {
  return K.canvas(1536, 1536, (g, w) => { const C = w / 2, px = C / R1, mid = (R0 + R1) / 2 * px; g.fillStyle = '#2b1a10'; g.fillRect(0, 0, w, w); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f4e8cb';
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = C + mid * Math.sin(a), y = C - mid * Math.cos(a), t = HOURS_ZH[i]; if (t.length === 1) { g.font = `900 ${10.6 * px}px ${SERIF}`; g.fillText(t, x, y + 0.3 * px); } else { g.font = `900 ${7.0 * px}px ${SERIF}`; g.fillText(t[0], x, y - 3.4 * px); g.fillText(t[1], x, y + 3.6 * px); } }
    g.fillStyle = '#c98a3a'; for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU, x = C + (R1 - 2.2) * px * Math.sin(a), y = C - (R1 - 2.2) * px * Math.cos(a); g.beginPath(); g.arc(x, y, 0.55 * px, 0, 7); g.fill(); } });
}
/** End grain: rings and a crack. */
const rings = () => K.canvas(128, 128, (g, w) => { g.fillStyle = '#e2bd86'; g.fillRect(0, 0, w, w); for (let i = 1; i < 9; i++) { g.strokeStyle = 'rgba(140,90,40,.55)'; g.lineWidth = 2.4; g.beginPath(); g.arc(62, 66, i * 7.4, 0, 7); g.stroke(); } });
export function makeLook() {
  const logs = K.wood({ base: '#8a5327', dark: '#552d11', light: '#b07a43', seed: 7, rings: 5, streak: 0.55, size: [512, 256] }), dark = K.wood({ base: '#55301a', dark: '#2e170a', light: '#7a4a2a', seed: 19, rings: 6, streak: 0.4, size: [512, 256] }), pale = K.wood({ base: '#d8b37c', dark: '#b28650', light: '#efd3a2', seed: 41, rings: 5, streak: 0.35, size: [384, 192] }), shingle = K.wood({ base: '#7d6a58', dark: '#4c3d31', light: '#a8937c', seed: 3, rings: 4, streak: 0.8, size: [384, 192] }), base = K.wood({ base: '#4a2a18', dark: '#28140a', light: '#6d4126', seed: 29, rings: 7, streak: 0.4, size: [768, 384] });
  const brass = mat.brass({ color: '#f2c670', roughness: 0.36, envMapIntensity: 1.5 }), leafy = (c) => mat.lacquer(c, { roughness: 0.46, clearcoat: 0.35 }), paint = (c, r = 0.55) => mat.paint(c, { roughness: r });
  return {
    logs: mat.lacquer('#ffffff', { map: logs, roughness: 0.5, clearcoat: 0.3 }), dark: mat.lacquer('#ffffff', { map: dark, roughness: 0.42, clearcoat: 0.4 }), pale: mat.lacquer('#ffffff', { map: pale, roughness: 0.5, clearcoat: 0.25 }), inner: mat.paint('#ffffff', { map: pale, roughness: 0.75 }), shingle: mat.paint('#ffffff', { map: shingle, roughness: 0.82, vertexColors: true }), stand: mat.lacquer('#ffffff', { map: base, roughness: 0.32, clearcoat: 0.7 }),
    brass, brass2: mat.brass({ color: '#dcae5a', roughness: 0.36, envMapIntensity: 1.35 }), plate: mat.brass({ color: '#ecc57c', metalness: 0.94, roughness: 0.42, envMapIntensity: 1.6 }), steel: mat.steel({ color: '#d3d8dd', roughness: 0.27, envMapIntensity: 1.3 }), blued: mat.steel({ color: '#5a6f97', roughness: 0.3, envMapIntensity: 1.4 }), wire: mat.steel({ color: '#c9cdd2', roughness: 0.32 }), iron: mat.metal('#6e5038', { roughness: 0.46, metalness: 0.75, envMapIntensity: 1.2 }), chain: mat.brass({ color: '#c79a4c', roughness: 0.36 }), gong: mat.steel({ color: '#8a7f74', roughness: 0.4 }),
    leaves: [leafy('#c23a22'), leafy('#e08a2a'), leafy('#8f2a2c')], vine: paint('#5d3a20', 0.7), fruit: paint('#7a5a2c', 0.7), ivory: mat.lacquer('#f3e8d0', { roughness: 0.36, clearcoat: 0.5 }), face: mat.paint('#ffffff', { map: tex(face(23.4, 37.6)), roughness: 0.5 }), heart: leafy('#c23a22'),
    skin: mat.paint('#efe6d3', { roughness: 0.85, side: THREE.DoubleSide }), lead: mat.metal('#8d9196', { roughness: 0.62 }), glow: mat.paint('#ffcf7a', { roughness: 0.5, emissive: '#ff9d35', emissiveIntensity: 0.55 }), shutter: leafy('#35604a'), rail: mat.lacquer('#ffffff', { map: pale, roughness: 0.48, clearcoat: 0.3, color: '#e9c594' }),
    fir: mat.paint('#2f5b3c', { roughness: 0.78 }), grass: mat.paint('#7f9a3e', { roughness: 0.8 }), turf: mat.paint('#566f2e', { roughness: 0.92 }), bark: paint('#6a4527', 0.85), ends: mat.paint('#ffffff', { map: tex(rings()), roughness: 0.8 }), fur: mat.paint('#25211f', { roughness: 0.78 }), white: paint('#f2ebdc', 0.6), snout: paint('#a98a68', 0.7), black: mat.lacquer('#121212', { roughness: 0.25 }),
    bird: mat.lacquer('#ffffff', { vertexColors: true, roughness: 0.5, clearcoat: 0.25 }), wing: leafy('#46596d'), line: paint('#dfe5e8', 0.5), beak: leafy('#e3a52c'), jaw: leafy('#c8851f'), eye: leafy('#f0c030'),
  };
}
void range; void PIPE;
