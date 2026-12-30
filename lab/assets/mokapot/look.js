// Surfaces of the moka pot, the burner and the cup.
import * as K from '../../kit/index.js';
import { D } from './size.js';
const { THREE } = K, { PI, sin, cos } = Math;
/** Face of a dial: a mark every small step, a number every big one, a coloured arc for the good range. */
function face({ lo, hi, big, small, title, unit, good, bad, show = (x) => String(x) }) {
  const N = 512, c = N / 2, A = (x) => -PI / 2 + ((x - lo) / (hi - lo) * 2 - 1) * D.board.sweep; return K.canvas(N, N, (g) => { g.fillStyle = '#f8f3e6'; g.fillRect(0, 0, N, N); const arc = ([a, b], col) => { g.strokeStyle = col; g.lineWidth = 20; g.beginPath(); g.arc(c, c, 214, A(a), A(b)); g.stroke(); }; arc(good, '#6f9a5a'); arc(bad, '#c9442c'); g.strokeStyle = '#2b2620'; g.fillStyle = '#2b2620'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = Math.round((hi - lo) / small); for (let i = 0; i <= n; i++) { const x = lo + i * small, a = A(x), m = Math.abs(x / big - Math.round(x / big)) < 1e-6; g.lineWidth = m ? 6 : 3; g.beginPath(); g.moveTo(c + 226 * cos(a), c + 226 * sin(a)); g.lineTo(c + (m ? 190 : 205) * cos(a), c + (m ? 190 : 205) * sin(a)); g.stroke(); if (m) { g.font = '600 40px "Noto Sans", Arial, sans-serif'; g.fillText(show(x), c + 154 * cos(a), c + 154 * sin(a)); } }
    g.font = '600 44px "Noto Sans TC", "Noto Sans CJK TC", sans-serif'; g.fillText(title, c, c + 98); g.font = '600 36px "Noto Sans", Arial, sans-serif'; g.fillText(unit, c, c + 148); });
}
/** Enamel: cream with fine specks. */
const speck = () => { const n = K.noise(4), a = K.rgb('#e9e0cb'), b = K.rgb('#d9cdb2'), c = K.rgb('#8d7b5c'); return K.pixels(512, 512, (u, v) => { const s = n(u * 130, v * 130, 2), q = n(u * 210, v * 210, 6); return s > 0.52 ? K.mix(a, c, (s - 0.52) * 6) : K.mix(a, b, Math.max(0, q) * 0.45 + 0.2 * Math.max(0, n(u * 3, v * 3, 1, 3, 3))); }); };
/** Lettering on the front of the pot. */
const badge = () => K.canvas(512, 256, (g) => { g.fillStyle = '#e9e6de'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#7b2c1d'; g.lineWidth = 10; g.beginPath(); g.ellipse(256, 128, 236, 110, 0, 0, 7); g.stroke(); g.fillStyle = '#7b2c1d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 84px "Noto Sans TC", "Noto Sans CJK TC", sans-serif'; g.fillText('三杯份', 256, 104); g.font = '600 46px "Noto Sans", Arial, sans-serif'; g.fillText('130 ml', 256, 178); });
export function makeLook() {
  const m = K.mat, cast = K.bump('rough', { size: 256, strength: 0.5, repeat: [2.4, 1.6] }, 21, 16, 3), v2 = (k) => new THREE.Vector2(k, k);
  const grounds = (a, b, seed) => { const n = K.noise(seed), A = K.rgb(a), B = K.rgb(b); return { map: K.texture(K.pixels(256, 256, (u, v) => K.mix(A, B, n(u * 60, v * 60, 1) * 0.9 + 0.5 * n(u * 24, v * 24, 4) + 0.4)), { color: true }), normalMap: K.bump('rough', { size: 256, strength: 3, repeat: [3, 3] }, 5, 40, 2) }; };
  const clear = (color, opacity, o = {}) => m.pane(color, { opacity, roughness: 0.08, side: THREE.FrontSide, ...o });
  const dry = grounds('#3d2415', '#6b452b', 3), wet = grounds('#1d0f08', '#38200f', 7);
  const wood = K.wood({ base: '#7b4a2a', dark: '#472514', light: '#a56a3f', seed: 6, rings: 5, streak: 0.5, size: [512, 256] });
  return {
    alu: m.metal('#e6e8e8', { metalness: 0.94, roughness: 0.36, normalMap: cast, normalScale: v2(0.12) }), sheet: m.metal('#e2e4e4', { roughness: 0.46 }), cut: m.paint('#c9442c', { roughness: 0.6 }), steel: m.steel({ roughness: 0.22 }), brass: m.brass({ roughness: 0.28 }), brassCut: m.paint('#e3a93c', { roughness: 0.55 }),
    rubber: m.rubber('#d8d3c6', { roughness: 0.7 }), wood: m.lacquer('#ffffff', { map: wood, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
    badge: m.lacquer('#ffffff', { map: K.texture(badge(), { color: true, wrap: false }), roughness: 0.35, clearcoat: 0.7 }), temp: m.paint('#ffffff', { map: K.texture(face({ lo: 0, hi: 150, big: 30, small: 10, title: '水溫', unit: '°C', good: [70, 100], bad: [115, 150] }), { color: true, wrap: false }), roughness: 0.6 }), bar: m.paint('#ffffff', { map: K.texture(face({ lo: 0, hi: 3.5, big: 0.5, small: 0.1, title: '壓力', unit: 'bar', good: [0.1, 0.6], bad: [3, 3.5], show: (x) => x.toFixed(1).replace('.0', '') }), { color: true, wrap: false }), roughness: 0.6 }), lens: m.pane('#eef4f6', { opacity: 0.12 }), foam: m.plastic('#b98547', { roughness: 0.45 }),
    enamel: m.lacquer('#ffffff', { map: K.texture(speck(), { color: true }), roughness: 0.36, clearcoat: 0.8, clearcoatRoughness: 0.12 }), bowl: m.metal('#b8b9b6', { roughness: 0.4 }), iron: m.metal('#2b2c2e', { metalness: 0.55, roughness: 0.62, normalMap: cast, normalScale: v2(0.5) }), port: m.plastic('#141313', { roughness: 0.9 }), knob: m.plastic('#26241f', { roughness: 0.42 }), mark: m.paint('#f3ead6', { roughness: 0.5 }), foot: m.rubber('#2a2a2a'),
    china: m.lacquer('#f6f3ec', { roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }), band: m.lacquer('#a5402b', { roughness: 0.3, clearcoat: 0.8 }),
    dry: m.paint('#ffffff', { ...dry, roughness: 0.95 }), wet: m.paint('#ffffff', { ...wet, roughness: 0.5 }), coffee: m.plastic('#1e0d06', { roughness: 0.3, clearcoat: 0.25, clearcoatRoughness: 0.15, envMapIntensity: 0.55 }), crema: m.plastic('#7a431b', { roughness: 0.22 }), blond: m.plastic('#a8682c', { roughness: 0.22 }),
    water: clear('#5fb2e6', 0.5, { side: THREE.DoubleSide }), surface: clear('#c4e9fb', 0.5, { side: THREE.DoubleSide }), bubble: clear('#ffffff', 0.5), steam: m.pane('#ffffff', { opacity: 0.035, roughness: 1, depthWrite: false }), jet: m.pane('#ffffff', { opacity: 0.07, roughness: 1, depthWrite: false }),
    blue: m.pane('#2f7dff', { opacity: 0.5, roughness: 1, emissive: new THREE.Color('#1c5bff'), emissiveIntensity: 1.6, depthWrite: false }), core: m.pane('#bfe6ff', { opacity: 0.75, roughness: 1, emissive: new THREE.Color('#8fd0ff'), emissiveIntensity: 1.5, depthWrite: false }),
  };
}
