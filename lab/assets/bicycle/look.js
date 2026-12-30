// Materials of the bicycle and the card on the floor.
import * as K from '../../kit/index.js';
import { D, ROUND, ratio } from './size.js';
import { CARD, cardAt } from './parts.js';
const { mat, THREE } = K;
export function makeLook() {
  const steel = (c, r, o = {}) => mat.metal(c, { roughness: r, envMapIntensity: 1.25, ...o });
  return {
    paint: mat.lacquer('#1c4a6e', { roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05 }), lug: mat.lacquer('#173d5c', { roughness: 0.32, clearcoat: 1 }), cream: mat.lacquer('#efe6cf', { roughness: 0.35 }), gold: mat.gold({ color: '#dcb65c', roughness: 0.3 }), chrome: steel('#e4e7ea', 0.13), alloy: steel('#dfe2e4', 0.2), dark: steel('#8e9398', 0.36), spoke: steel('#dfe2e4', 0.22), cog: steel('#c9ccce', 0.28), ring: steel('#e4e6e7', 0.2), black: mat.plastic('#1c1d20'), rubber: mat.rubber('#222224', { side: THREE.DoubleSide, normalMap: K.bump('weave', { size: 256, strength: 1.2, repeat: [360, 6] }), normalScale: new THREE.Vector2(0.7, 0.7) }), tan: mat.rubber('#b98a55', { roughness: 0.75, side: THREE.DoubleSide }), leather: mat.leather('#6e3a1c', { side: THREE.DoubleSide, normalMap: K.bump('leather', { size: 256, strength: 0.6, repeat: [6, 6] }), normalScale: new THREE.Vector2(0.4, 0.4) }), tape: mat.leather('#7a4320', { roughness: 0.7 }), pad: mat.rubber('#2b2b2d'),
    plateIn: steel('#aeb2b5', 0.3), plateOut: steel('#d8dbdd', 0.22), roller: steel('#8f9498', 0.3), red: mat.lacquer('#d6382c', { roughness: 0.4 }), jockey: mat.plastic('#232528'), bottle: mat.plastic('#e8e4da', { roughness: 0.5 }), band: mat.lacquer('#1c4a6e'), floor: mat.lacquer('#ffffff', { map: K.wood({ base: '#5b3a26', dark: '#2c190f', light: '#7f5739', seed: 21, rings: 9, streak: 0.7 }), roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.35 }), ringIn: steel('#54585d', 0.3), stand: mat.lacquer('#2a2d31', { roughness: 0.4 }), card: mat.paint('#ffffff', { map: card(), roughness: 0.7 }),
  };
}
/** For every gear: how many metres one turn of the pedals takes you. */
function card() {
  const W = CARD.x1 - CARD.x0, H = CARD.z1 - CARD.z0, q = 3; return K.texture(K.canvas(W * q, H * q, (g, w, h) => {
    const X = (x) => (x - CARD.x0) * q, Y = (z) => (z - CARD.z0) * q, text = (t, x, z, s, b = '', c = '#26221d', al = 'center') => { g.font = `${b} ${s * q}px "Noto Sans TC", "Noto Sans CJK TC", sans-serif`; g.fillStyle = c; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(t, X(x), Y(z)); };
    g.fillStyle = '#f4eedd'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1c4a6e'; g.lineWidth = 2 * q; g.strokeRect(5 * q, 5 * q, w - 10 * q, h - 10 * q); text('踩一圈，車子走幾公尺', 0, CARD.z0 + 17, 13, 'bold', '#1c4a6e');
    D.cogs.forEach((z, r) => text(`後 ${z}`, cardAt(0, r)[0], CARD.z0 + 37, 10, 'bold')); D.rings.forEach((z, f) => { text(`前 ${z}`, CARD.x0 + 46, cardAt(f, 0)[1], 13, 'bold'); D.cogs.forEach((_, r) => { const [x, y] = cardAt(f, r), v = ratio(f, r) * ROUND, t = Math.min(1, Math.max(0, (v - 2) / 8)); g.fillStyle = `rgb(${Math.round(30 + 160 * t)},${Math.round(90 - 45 * t)},${Math.round(135 - 100 * t)})`; g.beginPath(); g.arc(X(x), Y(y), 17 * q, 0, 7); g.fill(); text(v.toFixed(1), x, y, 12, 'bold', '#fffaf0'); }); });
  }), { color: true, wrap: false });
}
