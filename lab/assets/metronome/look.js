// Colours and surfaces of the metronome, all drawn here.
import * as K from '../../kit/index.js';
import { D, MARKS, POINT, TERMS } from './size.js';
import { PLACES } from './works.js';
const { sin, abs, PI } = Math, { mix, rgb, clamp } = K, fold = (u) => abs(2 * u - 1);   // folded, so that the pattern meets itself at the edges

/** Mahogany: long dark pores, a slow ribbon of light and dark, a little figure across the grain. Grain along u. */
function wood({ dark, base, light, seed = 3, size = 1024, bands = 5, pore = 0.8 }) {
  const n = K.noise(seed), [Dk, B, L] = [dark, base, light].map(rgb), slow = new Float32Array(129 * 129); for (let j = 0; j < 129; j++) for (let i = 0; i < 129; i++) slow[j * 129 + i] = n.fbm(fold(i / 128) * 1.6, fold(j / 128) * 3.4, 2, 3);
  const at = (u, v) => { const x = u * 128, y = v * 128, i = Math.min(127, x | 0), j = Math.min(127, y | 0), a = x - i, b = y - j, s = slow; return (s[j * 129 + i] * (1 - a) + s[j * 129 + i + 1] * a) * (1 - b) + (s[(j + 1) * 129 + i] * (1 - a) + s[(j + 1) * 129 + i + 1] * a) * b; };
  const H = new Float32Array(size * size), cv = K.pixels(size, size, (u, v) => { const w = at(u, v), f = fold(v), g = fold(u), ring = 0.5 + 0.5 * sin((f * bands + w * 1.5) * PI * 2), fibre = n(g * 7, f * 120 + w * 5, 5), p = clamp(n(g * 26, f * 420, 9) * 2.8 - 0.95), fig = n(g * 9 + w * 2, f * 3.5, 12) * 0.5 + 0.5; H[Math.min(size - 1, Math.round(v * size)) * size + Math.min(size - 1, Math.round(u * size))] = 1 - p * 0.9 + fibre * 0.12; return mix(mix(mix(B, Dk, ring * 0.62), L, clamp(fibre * 0.55 + 0.1) * 0.6 + fig * ring * 0.16), Dk, p * pore); });
  return { map: K.texture(cv, { color: true }), rough: K.texture(K.normals(512, 512, (u, v) => H[Math.min(size - 1, Math.round(v * size)) * size + Math.min(size - 1, Math.round(u * size))], 0.6)) };
}
/** The printed scale: a fine line at every mark, the numbers left and right in turn (the slow ones, a millimetre apart, in two ranks), the Italian words along the edges. px: dots to a millimetre. */
export function scalePlate(px = 15) {
  const S = D.scale, W = Math.ceil(S.a0 * 2 * px), H = Math.ceil((S.y1 - S.y0) * px), X = (x) => W / 2 + x * px, Y = (y) => H - (y - S.y0) * px, ink = '#2a211b', red = '#8c2f22', wide = (y) => S.a0 + (S.a1 - S.a0) * (y - S.y0) / (S.y1 - S.y0), n = K.noise(8);
  return K.canvas(W, H, (g) => {
    g.fillStyle = '#efe6d0'; g.fillRect(0, 0, W, H); for (let i = 0; i < 260; i++) { const q = n(i * 3.1, 7.7), y = (i * 137.5) % H, x = (i * 71.3) % W; g.fillStyle = `rgba(120,86,40,${0.012 + 0.02 * abs(q)})`; g.beginPath(); g.arc(x, y, px * (0.6 + 2.6 * abs(n(i, 2.2))), 0, 7); g.fill(); }
    g.strokeStyle = ink; const edge = (d, w) => { g.lineWidth = w * px; g.beginPath(); [[-1, S.y0 + d], [1, S.y0 + d], [1, S.y1 - d], [-1, S.y1 - d]].forEach(([k, y], i) => g[i ? 'lineTo' : 'moveTo'](X(k * (wide(y) - d)), Y(y))); g.closePath(); g.stroke(); }; edge(0.7, 0.22); edge(1.25, 0.09);
    g.textBaseline = 'middle'; MARKS.forEach((b, i) => { const y = PLACES[i] + POINT, s = i % 2 ? 1 : -1, slow = b < 76, far = slow && (i >> 1) % 2, x0 = 2.1, x1 = far ? 6.7 : 3, bold = [60, 120].includes(b); g.lineWidth = (bold ? 0.2 : 0.13) * px; g.strokeStyle = bold ? red : ink; g.beginPath(); g.moveTo(X(-s * 2.2), Y(y)); g.lineTo(X(-s * 2.9), Y(y)); g.moveTo(X(s * x0), Y(y)); g.lineTo(X(s * x1), Y(y)); g.stroke(); g.fillStyle = bold ? red : ink; g.font = `600 ${(slow ? 2.3 : 3) * px}px "Noto Serif", Georgia, serif`; g.textAlign = s > 0 ? 'left' : 'right'; g.fillText(String(b), X(s * (x1 + 0.35)), Y(y) + 0.1 * px); });
    TERMS.forEach(([word, a, b], i) => { const y = (q) => PLACES[MARKS.indexOf(q)] + POINT, ya = y(b), yb = y(a), mid = (ya + yb) / 2, s = i % 2 ? 1 : -1, x = s * (wide(mid) - 2.3), len = Math.min(2.7, (yb - ya - 0.6) / word.length * 1.75); g.save(); g.translate(X(x), Y(mid)); g.rotate(-PI / 2 + s * 0.05); g.font = `italic 600 ${Math.max(1.5, len) * px}px "Noto Serif", Georgia, serif`; g.textAlign = 'center'; g.fillStyle = red; g.fillText(word, 0, 0); g.restore(); g.strokeStyle = red; g.lineWidth = 0.1 * px; for (const q of [ya, yb]) { g.beginPath(); g.moveTo(X(s * (wide(q) - 3.6)), Y(q)); g.lineTo(X(s * (wide(q) - 1.3)), Y(q)); g.stroke(); } });
  });
}
/** Engraving on the front plate. */
const plateArt = () => { const W = 750, H = 330; return K.canvas(W, H, (g) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); g.fillStyle = '#3a2a14'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 74px "Noto Serif", Georgia, serif'; g.fillText('METRONOME', W / 2, 148); g.font = '600 34px "Noto Serif TC", "Noto Serif CJK TC", "Noto Sans CJK TC", serif'; g.fillText('四十至二百零八拍', W / 2, 218); g.fillRect(W / 2 - 150, 182, 300, 3); }); };

export function makeLook() {
  const m = K.mat, case_ = wood({ dark: '#2a1009', base: '#653019', light: '#a05c36', seed: 4 }), pale = wood({ dark: '#a97b45', base: '#d3ab70', light: '#ecd2a0', seed: 9, size: 512, bands: 3, pore: 0.35 }), brushed = K.bump('brushed', { strength: 0.55, repeat: [0.05, 0.05] });
  const lacquer = (w, o = {}) => m.lacquer('#ffffff', { map: w.map, normalMap: w.rough, normalScale: new K.THREE.Vector2(0.1, 0.1), roughness: 0.46, clearcoat: 0.85, clearcoatRoughness: 0.13, ...o });
  return {
    case: lacquer(case_), bare: m.paint('#d9c3a0', { map: pale.map, roughness: 0.86 }), pale: m.paint('#ffffff', { map: pale.map, roughness: 0.7 }),
    line: m.brass({ color: '#f0c878', roughness: 0.4 }), brass: m.brass({ roughness: 0.22 }), lip: m.metal('#dfe3e8', { roughness: 0.42 }), satin: m.brass({ color: '#cda04c', roughness: 0.36, normalMap: brushed, normalScale: new K.THREE.Vector2(0.4, 0.4) }), old: m.brass({ color: '#b98a3c', roughness: 0.42 }), nickel: m.metal('#cdc8ba', { roughness: 0.34, normalMap: brushed, normalScale: new K.THREE.Vector2(0.1, 0.1) }), steel: m.steel({ roughness: 0.24 }), dark: m.steel({ color: '#7d848c', roughness: 0.38 }), blue: m.metal('#27408f', { roughness: 0.22 }), spring: m.metal('#8494b0', { roughness: 0.34 }), felt: m.cloth('#3c4a36'),
    scale: m.paint('#ffffff', { map: K.texture(scalePlate(), { color: true, wrap: false }), roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.25 }), plate: m.brass({ color: '#f0cc80', roughness: 0.44, map: K.texture(plateArt(), { color: true, wrap: false }) }),
  };
}
