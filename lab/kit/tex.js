// Procedural textures and ready materials. Everything is drawn at load time: no image files.
import * as THREE from 'three';
import { noise, clamp, lerp, range, rng } from './geo.js';

export function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
/** Canvas from a per-pixel function: fn(u, v) -> [r, g, b] or one grey number, 0..1 (sRGB). u right, v down. */
export function pixels(w, h, fn) {
  return canvas(w, h, (g) => { const im = g.createImageData(w, h), d = im.data; for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) { const c = fn(x / w, y / h), a = Array.isArray(c); d[k] = clamp(a ? c[0] : c) * 255; d[k + 1] = clamp(a ? c[1] : c) * 255; d[k + 2] = clamp(a ? c[2] : c) * 255; d[k + 3] = 255; } g.putImageData(im, 0, 0); });
}
/** Canvas -> texture. color: true for albedo and emissive maps, false for normal, roughness, bump. repeat: [u, v]. */
export function texture(cv, { color = false, repeat = [1, 1], wrap = true } = {}) {
  const t = new THREE.CanvasTexture(cv); t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.repeat.set(...repeat); t.anisotropy = 8; return t;
}
/** Height function (0..1, tiling) -> tangent-space normal map canvas. */
export function normals(w, h, height, strength = 2) {
  const H = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = height(x / w, y / h);
  const at = (x, y) => H[((y + h) % h) * w + ((x + w) % w)];
  return canvas(w, h, (g) => { const im = g.createImageData(w, h), d = im.data; for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) { const nx = (at(x - 1, y) - at(x + 1, y)) * strength, ny = (at(x, y + 1) - at(x, y - 1)) * strength, l = Math.hypot(nx, ny, 1); d[k] = (nx / l * 0.5 + 0.5) * 255; d[k + 1] = (ny / l * 0.5 + 0.5) * 255; d[k + 2] = (1 / l * 0.5 + 0.5) * 255; d[k + 3] = 255; } g.putImageData(im, 0, 0); });
}
const rgb = (hex) => { const c = new THREE.Color(hex).getRGB({}, THREE.SRGBColorSpace); return [c.r, c.g, c.b]; };
export const mix = (a, b, t) => a.map((v, k) => lerp(v, b[k], clamp(t)));
export { rgb };

// ---- tiling height fields, u and v in 0..1 -> about 0..1
export const height = {
  /** Straight grain along u: stretch it with repeat. */
  grain: (seed = 3, lines = 24) => { const n = noise(seed); return (u, v) => { const w = n(u * 2, v * 4, 0, 4) * 0.35; return 0.5 + 0.5 * Math.sin((v * lines + w * 3) * Math.PI * 2) * 0.5 + n.fbm(u * 4, v * 64, 1, 3, 4) * 0.5; }; },
  leather: (seed = 5, cells = 22) => { const r = rng(seed), P = range(cells * cells, () => [r(), r()]); return (u, v) => { const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let s = -1; s < 2; s++) { const c = P[((j + s + cells) % cells) * cells + ((i + q + cells) % cells)], d = Math.hypot(i + q + c[0] - x, j + s + c[1] - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return clamp((b - a) * 2.2); }; },
  brushed: (seed = 7) => { const n = noise(seed); return (u, v) => 0.5 + n(u * 3, v * 160, 0, 0) * 0.35 + n(u * 9, v * 320, 4) * 0.15; },
  weave: (count = 40) => (u, v) => { const x = u * count, y = v * count, over = (Math.floor(x) + Math.floor(y)) % 2, fx = x % 1, fy = y % 1; return over ? Math.sin(fx * Math.PI) * 0.6 + Math.sin(fy * Math.PI) * 0.4 : Math.sin(fy * Math.PI) * 0.6 + Math.sin(fx * Math.PI) * 0.4; },
  rough: (seed = 9, scale = 8, oct = 5) => { const n = noise(seed); return (u, v) => 0.5 + n.fbm(u * scale, v * scale, 0, oct, scale) * 0.9; },
  /** Crumpled foil: sharp facets. */
  crumple: (seed = 11, scale = 6) => { const n = noise(seed); return (u, v) => { let s = 0, a = 0.5, f = scale; for (let i = 0; i < 4; i++) { s += a * (1 - Math.abs(n(u * f, v * f, i * 7, f)) * 2); a *= 0.5; f *= 2; } return s; }; },
};
const normalCache = new Map();
/** Normal map from one of the height fields above: bump('leather', { repeat: [3, 3], strength: 2 }, seed, …). Shared between materials. */
export function bump(kind, { size = 512, strength = 2, repeat = [1, 1] } = {}, ...args) {
  const key = JSON.stringify([kind, size, strength, args]); if (!normalCache.has(key)) normalCache.set(key, normals(size, size, height[kind](...args), strength * size / 256));
  return texture(normalCache.get(key), { repeat });
}
/** Colour map of streaked wood, grain along u. */
export function wood({ base = '#8a5a34', dark = '#4e2c16', light = '#b98350', seed = 3, rings = 7, size = [1024, 512], repeat = [1, 1], streak = 0.5 } = {}) {
  const n = noise(seed), [B, D, L] = [base, dark, light].map(rgb);
  return texture(pixels(...size, (u, v) => {
    const w = n.fbm(u * 2, v * 3, 2, 3, 0), ring = 0.5 + 0.5 * Math.sin((v * rings + w * 1.6) * Math.PI * 2), fine = n(u * 6, v * 190, 5), pore = clamp(n(u * 22, v * 260, 9) * 2 - 0.7);
    return mix(mix(mix(B, D, ring * 0.55 * streak * 2), L, clamp(fine * 0.5 + 0.15) * streak), D, pore * 0.8);
  }), { color: true, repeat });
}

// ---- materials: thin wrappers with sensible numbers; pass any MeshPhysicalMaterial option to override
const M = (o) => new THREE.MeshPhysicalMaterial(o);
export const mat = {
  metal: (color = '#c9ccd1', o = {}) => M({ color, metalness: 1, roughness: 0.28, ...o }),
  brass: (o = {}) => M({ color: '#d6a448', metalness: 1, roughness: 0.24, ...o }),
  gold: (o = {}) => M({ color: '#f0c05a', metalness: 1, roughness: 0.18, ...o }),
  copper: (o = {}) => M({ color: '#c8714a', metalness: 1, roughness: 0.28, ...o }),
  steel: (o = {}) => M({ color: '#b9bec4', metalness: 1, roughness: 0.32, ...o }),
  iron: (o = {}) => M({ color: '#3b3d41', metalness: 0.85, roughness: 0.5, ...o }),
  /** Glossy lacquer over a colour or a map. */
  lacquer: (color = '#ffffff', o = {}) => M({ color, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.08, ...o }),
  paint: (color, o = {}) => M({ color, roughness: 0.5, ...o }),
  plastic: (color, o = {}) => M({ color, roughness: 0.36, clearcoat: 0.3, clearcoatRoughness: 0.3, ...o }),
  rubber: (color = '#1b1c1e', o = {}) => M({ color, roughness: 0.86, ...o }),
  cloth: (color, o = {}) => M({ color, roughness: 0.92, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.4), side: THREE.DoubleSide, ...o }),
  leather: (color, o = {}) => M({ color, roughness: 0.52, clearcoat: 0.25, clearcoatRoughness: 0.45, ...o }),
  /** Clear solid (gems, glass blocks): give it thickness in units for refraction. */
  glass: (color = '#ffffff', o = {}) => M({ color, roughness: 0.03, transmission: 1, ior: 1.5, thickness: 0.5, ...o }),
  /** Cheap thin glass (panes, domes): plain transparency, sorts and exports well. */
  pane: (color = '#dfeef2', o = {}) => M({ color, roughness: 0.04, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6, ...o }),
  glow: (color, o = {}) => M({ color: '#111111', emissive: color, emissiveIntensity: 1.6, ...o }),
};
