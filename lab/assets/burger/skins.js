// Painted skins for the food: colour and relief come from the same function, so a pore that is dark is also deep.
import * as K from '../../kit/index.js';
import { cells } from './layers.js';
const { TAU, clamp, smooth, lerp, mix, rgb } = K;

/** One pass over a square: fn(u, v) -> [colour rgb 0..1, height 0..1]. v runs upward, like uv. Returns { map, normalMap }. */
function skin(size, strength, fn) {
  const H = new Float32Array(size * size), map = K.texture(K.pixels(size, size, (u, v) => { const [c, h] = fn(u, 1 - v); H[Math.round(v * size) * size + Math.round(u * size)] = h; return c; }), { color: true, wrap: false });
  const normalMap = K.texture(K.normals(size, size, (u, v) => H[Math.round(v * size) % size * size + Math.round(u * size) % size], strength), { wrap: false }); return { map, normalMap };
}
const polar = (u, v) => { const x = u * 2 - 1, y = v * 2 - 1; return [Math.hypot(x, y), Math.atan2(y, x)]; };

/** Cut face of a bun: pores of three sizes, toasted on the griddle: browner where it touched, and in a ring near the edge. */
export function crumb(seed, toast = 0.5) {
  const n = K.noise(seed), c = cells(seed), [pale, gold, brown, dark] = ['#f3dca6', '#e2ab58', '#b36a26', '#7a4014'].map(rgb);
  const pore = (x, y, f, lo, hi) => { const q = c(x * f, y * f, 0.5), s = lerp(lo, hi, q.id); return 1 - smooth(s * 0.55, s, q.d); };
  return skin(768, 5, (u, v) => {
    const [k, a] = polar(u, v), w = n.fbm(u * 9, v * 9, 1, 3) * 0.05, x = u + w, y = v + w * 0.7, big = pore(x, y, 17, 0, 0.5) * 0.9, mid = pore(x, y, 38, 0.05, 0.5) * 0.65, tiny = pore(x, y, 85, 0.1, 0.5) * 0.4, hole = Math.max(big, mid, tiny);
    const t = clamp(toast + n.fbm(u * 5, v * 5, 4, 4) * 1.1 + 0.42 * smooth(0.6, 0.9, k) + 0.4 * smooth(0.95, 1, k) + 0.05 * Math.sin(a * 5)), grain = n(u * 160, v * 160, 2) * 0.1;
    let col = mix(mix(pale, gold, smooth(0.1, 0.5, t)), brown, smooth(0.5, 1.05, t)); col = mix(col, pale, hole * 0.5 * smooth(0.3, 0.7, t)); col = mix(col, dark, smooth(0.45, 0.95, hole) * 0.38);
    return [col.map((q) => q * (1 + grain)), 0.8 - hole * 0.75 + grain * 0.8];
  });
}

/** Tomato slice: skin, wall with pale fibres, seed chambers full of jelly, pale core. */
export function tomato(seed, chambers = 7) {
  const n = K.noise(seed), r = K.rng(seed), [rind, wall, fibre, jelly, amber, core, pip] = ['#a5150a', '#d5341d', '#ee7a58', '#b52a10', '#d98427', '#f3b295', '#f3dda0'].map(rgb);
  const C = K.range(chambers, (i) => ({ a: (i + 0.5 + r.range(-0.12, 0.12)) / chambers * TAU, w: r.range(0.3, 0.37), k: r.range(0.53, 0.58), l: r.range(0.2, 0.24) }));
  const pips = C.flatMap((c) => K.range(9, (i) => { const s = i % 2 ? 1 : -1, t = i / 8; const k = c.k + lerp(-c.l, c.l, t) * 0.78 + r.range(-0.02, 0.02), a = c.a + s * c.w * lerp(0.25, 0.62, Math.sin(t * Math.PI)) * 0.55 / k + r.range(-0.04, 0.04); return { x: k * Math.cos(a), y: k * Math.sin(a), t: a + s * 1 + r.range(-0.5, 0.5) }; }));
  return skin(768, 3.2, (u, v) => {
    const [k, a] = polar(u, v), wob = n.fbm(u * 7, v * 7, 0, 3) * 0.12; let inside = 0;
    for (const c of C) { const d = Math.atan2(Math.sin(a - c.a), Math.cos(a - c.a)) * k / 0.55, e = Math.hypot(Math.abs(d + wob * 0.3) / c.w * 1.05, (k + wob * 0.4 - c.k) / c.l) ; inside = Math.max(inside, 1 - smooth(0.84, 1.02, e)); }
    const streak = 0.5 + 0.5 * n(Math.cos(a) * 9, Math.sin(a) * 9, k * 2.5), grain = n(u * 70, v * 70, 5);
    let col = mix(wall, fibre, clamp(0.25 + 0.55 * streak * smooth(0.98, 0.72, k) + 0.16 * grain)), h = 0.7 + grain * 0.06; col = mix(col, core, smooth(0.36, 0.1, k + wob) * 0.85);
    const gel = mix(jelly, amber, clamp(0.35 + n.fbm(u * 12, v * 12, 3, 3) * 1.3)); col = mix(col, gel, inside); h -= inside * 0.34 - inside * 0.12 * n(u * 22, v * 22, 7);
    if (inside > 0.2) for (const p of pips) { const x = u * 2 - 1 - p.x, y = v * 2 - 1 - p.y; if (Math.abs(x) > 0.07 || Math.abs(y) > 0.07) continue; const c = Math.cos(p.t), s = Math.sin(p.t), q = x * c + y * s, w = -x * s + y * c, e = Math.hypot(q / 0.047, w / (0.027 * (1 - q * 6))), on = 1 - smooth(0.75, 1, e), halo = 1 - smooth(1, 1.7, e); col = mix(mix(col, amber, halo * 0.5), pip, on); h += on * 0.3; }
    col = mix(col, rind, smooth(0.93, 0.975, k)); return [col, h];
  });
}

/** Pickle slice: dark skin, translucent flesh, seeds in three lobes. */
export function pickle(seed) {
  const n = K.noise(seed), [rind, flesh, clear, heart, pip] = ['#3f4d12', '#8f9a35', '#b3b957', '#8c8a34', '#dcdc9e'].map(rgb), r = K.rng(seed), pips = K.range(26, (i) => { const a = (Math.floor(i / 9) + r.range(0.14, 0.86)) * TAU / 3, k = r.range(0.16, 0.5); return { x: k * Math.cos(a), y: k * Math.sin(a), t: a + r.range(-0.4, 0.4) }; });
  return skin(384, 2, (u, v) => {
    const [k, a] = polar(u, v), g = n(u * 40, v * 40), lobe = 0.5 + 0.5 * Math.cos(a * 3 + Math.PI), z = smooth(0.62, 0.5, k + 0.08 * (1 - lobe)); let col = mix(flesh, clear, clamp(smooth(0.96, 0.62, k) + g * 0.2)), h = 0.6 + g * 0.08; col = mix(col, heart, z * (0.35 + 0.45 * lobe));
    for (const p of pips) { const x = u * 2 - 1 - p.x, y = v * 2 - 1 - p.y; if (Math.abs(x) > 0.1 || Math.abs(y) > 0.1) continue; const q = x * Math.cos(p.t) + y * Math.sin(p.t), w = -x * Math.sin(p.t) + y * Math.cos(p.t), on = 1 - smooth(0.7, 1, Math.hypot(q / 0.085, w / 0.036)); col = mix(col, pip, on * 0.8); h += on * 0.25; }
    return [mix(col, rind, smooth(0.86, 0.95, k + g * 0.02)), h];
  });
}

/** Lettuce leaf, heading up from its stem at (0.5, LEAF.foot). Veins are strokes that branch; the same strokes, wider and softer, make the relief. */
export const LEAF = { foot: 0.1, size: 190 };                    // the stem's v, and how many mm the square covers
export function leaf(seed) {
  const S = 1024, r = K.rng(seed), n = K.noise(seed), strokes = [];
  const grow = (x, y, a, len, w, deep) => { const pts = [[x, y]], N = 14; let q = a; for (let i = 0; i < N; i++) { q += r.range(-0.1, 0.1) + (deep ? (Math.PI / 2 - q) * 0.018 : 0); x += Math.cos(q) * len / N; y += Math.sin(q) * len / N; pts.push([x, y]); if (deep < 3 && i > 1 && (deep || i % 2)) { const s = i % 4 < 2 ? 1 : -1; if (r() < (deep ? 0.55 : 1)) grow(x, y, q + s * r.range(0.45, 0.85), len * (1 - i / N * 0.6) * r.range(0.3, 0.62) * (deep ? 0.8 : 1), w * 0.52 * (1 - i / N * 0.4), deep + 1); } } strokes.push({ pts, w }); };
  for (let i = -4; i <= 4; i++) grow(0.5, LEAF.foot, Math.PI / 2 + i * 0.36 + r.range(-0.05, 0.05), i ? 0.62 - Math.abs(i) * 0.04 : 0.8, i ? 0.011 : 0.026, i ? 1 : 0);
  for (const s of [-1, 1]) grow(0.5, LEAF.foot, Math.PI / 2 + s * 2.2, 0.3, 0.009, 1);
  const draw = (g, passes) => { g.lineCap = g.lineJoin = 'round'; for (const [k, add, color] of passes) { g.strokeStyle = color; for (const { pts, w } of strokes) for (let i = 1; i < pts.length; i++) { g.lineWidth = Math.max(0.7, (w * k * (1 - i / pts.length * 0.75) + add) * S); g.beginPath(); g.moveTo(pts[i - 1][0] * S, (1 - pts[i - 1][1]) * S); g.lineTo(pts[i][0] * S, (1 - pts[i][1]) * S); g.stroke(); } } };
  const [pale, light, mid, deep] = ['#dde6a2', '#a9c653', '#74a22c', '#417621'].map(rgb);
  // between the drawn veins runs a fine net: the seams of a cell pattern, at two sizes
  const c = cells(seed), Z = 640, net = (u, v) => { const x = u + 0.012 * n(u * 14, v * 14, 2), y = v + 0.012 * n(u * 14, v * 14, 5), a = 1 - smooth(0.02, 0.16, c(x * 26, y * 26, 0.5).gap), b = 1 - smooth(0.02, 0.2, c(x * 58, y * 58, 3.5).gap); return Math.max(a, b * 0.5); };
  const N = new Float32Array(Z * Z); for (let j = 0; j < Z; j++) for (let i = 0; i < Z; i++) N[j * Z + i] = net(i / Z, j / Z);
  const base = K.pixels(Z, Z, (u, v) => { const d = Math.hypot(u - 0.5, (1 - v - LEAF.foot) * 0.95), t = d * 1.7 + n.fbm(u * 6, v * 6, 0, 4) * 0.42, m = n.fbm(u * 34, v * 34, 3, 2) * 0.35; return mix(mix(mix(mix(pale, light, smooth(0.02, 0.3, t)), mid, smooth(0.3, 0.72, t)), deep, smooth(0.75, 1.25, t + m)), light, N[Math.round(v * Z) * Z + Math.round(u * Z)] * 0.5 * smooth(0.1, 0.4, t)); });
  const map = K.canvas(S, S, (g) => { g.drawImage(base, 0, 0, S, S); draw(g, [[2.6, 0.004, 'rgba(200,220,120,.07)'], [1.5, 0.001, 'rgba(214,230,142,.13)'], [0.7, 0, 'rgba(222,234,164,.26)']]); });
  const relief = K.canvas(S / 2, S / 2, (g) => { g.scale(0.5, 0.5); g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, S, S); draw(g, [[4.5, 0.012, 'rgba(30,30,30,.14)'], [2.6, 0.006, 'rgba(120,120,120,.2)'], [1.6, 0.002, 'rgba(200,200,200,.3)'], [0.8, 0, 'rgba(255,255,255,.55)']]); }), d = relief.getContext('2d').getImageData(0, 0, S / 2, S / 2).data;
  const normalMap = K.texture(K.normals(S / 2, S / 2, (u, v) => { const x = Math.round(u * S / 2), y = Math.round(v * S / 2); return d[(y * S / 2 + x) * 4] / 255 + n(u * 30, v * 30, 6) * 0.25 - 0.3 * N[Math.min(Z - 1, Math.round(v * Z)) * Z + Math.min(Z - 1, Math.round(u * Z))]; }, 3), { wrap: false });
  return { map: K.texture(map, { color: true, wrap: false }), normalMap };
}

/** Baked, egg-washed crust: soft dimples, a few long wrinkles. Tiles. */
export function crust(seed) { const n = K.noise(seed); return K.texture(K.normals(512, 512, (u, v) => { const wr = 1 - Math.abs(n(u * 7 + n(u * 5, v * 5, 1, 5) * 0.8, v * 7, 3, 7)) * 2; return n.fbm(u * 18, v * 18, 0, 3, 18) * 0.5 + smooth(0.9, 1, wr) * -0.07 + smooth(0.55, 0.8, n(u * 46, v * 46, 8, 46)) * -0.12; }, 2.1)); }

/** Round board glued from staves: every stave has its own tone and its own piece of grain. */
export function staves(count = 6) {
  const n = K.noise(17), r = K.rng(6), tone = K.range(count, () => r()), [light, base, dark] = ['#b98249', '#8a5429', '#4e2b13'].map(rgb), S = 1024;
  return K.texture(K.pixels(S, S, (u, v) => { const x = v * count + 0.006 * n(u * 3, 0), i = Math.min(count - 1, Math.floor(x)), f = x - i, z = i * 7.3, w = n.fbm(u * 1.6 + z, v * 5, z, 3) * 1.6, ring = 0.5 + 0.5 * Math.sin((f * 2.4 + tone[i] * 5 + w) * TAU), fine = n(u * 7 + z, v * 210, z), pore = clamp(n(u * 26, v * 300, z) * 2 - 0.75), seam = 1 - smooth(0.006, 0.02, Math.min(f, 1 - f)); return mix(mix(mix(mix(light, base, clamp(0.25 + tone[i] * 0.7)), dark, ring * 0.42), light, clamp(fine * 0.5)), dark, clamp(pore * 0.7 + seam * 0.75)); }), { color: true });
}

/** Blotches of melted fat: white where the clearcoat is wet, black where the meat is dry. Tiles. */
export function wet(seed) { const n = K.noise(seed); return K.texture(K.pixels(256, 256, (u, v) => smooth(0.4, 0.68, 0.5 + n.fbm(u * 5, v * 5, 0, 4, 5) * 1.1))); }

/** Deli paper: a printed check, one crossing per tile. */
export function check() { const [paper, one, two] = ['#efe4cb', '#d98a6c', '#bf4f38'].map(rgb); return K.texture(K.pixels(128, 128, (u, v) => { const b = (t) => smooth(0.23, 0.25, t) * smooth(0.77, 0.75, t), a = b(u) + b(v); return a > 1 ? mix(one, two, a - 1) : mix(paper, one, a * 0.8); }), { color: true }); }
