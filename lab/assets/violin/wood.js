// The two varnished woods. Colour follows the plate: the distance to the edge darkens the varnish, the grain follows the joint.
// The flame of maple is not only a colour: the fibres really wave under the varnish. So the stripes also go into the normal
// map of the wood, while the clear coat above it stays smooth. That is what makes the stripes move when the violin turns.
import { noise, smooth, clamp } from '../../kit/geo.js';
import { pixels, texture, normals, mix, rgb } from '../../kit/tex.js';

export const FRAME = { x: -106, y: -2, w: 212, h: 376 }; // part of the plate the textures cover, mm
export const plateUV = (x, y) => [(x - FRAME.x) / FRAME.w, (y - FRAME.y) / FRAME.h];
const mm = (u, v) => [FRAME.x + u * FRAME.w, FRAME.y + (1 - v) * FRAME.h];

const HONEY = rgb('#dd8a2e'), AMBER = rgb('#c4631b'), RED = rgb('#7a2408'), LATE = rgb('#8a3a10'), DARK = rgb('#3c1005');

/** Spruce top: straight grain, narrow at the joint and wider toward the flanks; honey in the middle, red-brown at the edge. */
export function spruce(dist, hole) {
  const n = noise(21);
  return texture(pixels(1024, 1536, (u, v) => {
    const [x, y] = mm(u, v), a = Math.abs(x), s = x < 0 ? 40 : 0, d = dist(x, y), w = n(a * 0.02 + s, y * 0.006, 1) * 2.2, p = (a + w) / (1.02 + 0.0045 * a);
    const line = (0.5 + 0.5 * Math.cos(p * Math.PI * 2)) ** 3, year = n(Math.floor(p + 0.5) * 0.71 + s, 3.3) * 0.5 + 0.5, broad = n(a * 0.045 + s, y * 0.004, 7), silk = clamp(n(a * 0.5 + s, y * 0.055, 9) * 1.6 - 0.55);
    let c = mix(HONEY, AMBER, clamp(0.34 + broad * 0.5 + smooth(60, 12, d) * 0.42)); c = mix(c, LATE, line * (0.2 + 0.34 * year)); c = mix(c, HONEY, silk * 0.3);
    c = mix(c, RED, smooth(30, 3, d) * 0.62 + smooth(7.5, 3, d) * 0.16); c = mix(c, DARK, smooth(3.4, 0, d) * 0.4 + smooth(3.2, 0, hole(a, y)) * 0.4); if (a < 0.16) c = mix(c, LATE, 0.5);
    return c;
  }), { color: true, wrap: false });
}

/** Height of the waves in flamed maple: about 6 mm apart, each a little different. x is measured from the joint. */
function flames(seed) { const n = noise(seed); return (a, s, side = 0) => { const w = n(a * 0.022 + side, s * 0.03, 2) * 4.2 + n(a * 0.09 + side, s * 0.05, 5) * 1.1, k = (s + w) / 6.1, amp = 0.55 + 0.45 * smooth(-0.35, 0.35, n(a * 0.035 + side, s * 0.045, 11)); return (0.5 + 0.5 * Math.sin(k * Math.PI * 2)) * amp + 0.12 * n(a * 0.2, s * 0.8, 3); }; }
const mapleColour = (h, d, tone) => { let c = mix(mix(AMBER, RED, 0.42), HONEY, clamp(h * 1.05)); c = mix(c, AMBER, clamp(0.25 + tone * 0.5)); c = mix(c, RED, smooth(34, 3, d) * 0.5 + smooth(7.5, 3, d) * 0.16); return mix(c, DARK, smooth(3.4, 0, d) * 0.42); };

/** Two-piece back: the stripes climb away from the joint, mirrored. Returns { map, normalMap }. */
export function back(dist) {
  const f = flames(33), n = noise(8), h = (x, y) => f(Math.abs(x), y - Math.abs(x) * 0.17, x < 0 ? 60 : 0);
  const map = texture(pixels(1024, 1536, (u, v) => { const [x, y] = mm(u, v), a = Math.abs(x), pore = clamp(n(a * 2.2, y * 0.12, 4) * 2.2 - 0.9); let c = mapleColour(h(x, y), dist(x, y), n(a * 0.02, y * 0.01, 6)); c = mix(c, RED, pore * 0.4); if (a < 0.18) c = mix(c, DARK, 0.5); return c; }), { color: true, wrap: false });
  return { map, normalMap: texture(normals(512, 768, (u, v) => h(...mm(u, v)), 1.5), { wrap: false }) };
}
/** Tiling strip for ribs, neck and scroll: 96 mm along the grain by 48 mm across, stripes across the length. */
export const TILE = [96, 48];
export function strip() {
  const n = noise(17), h = (u, v) => { const w = n(u * 4, v * 2, 1, 4) * 0.42 + n(u * 8, v * 4, 3, 8) * 0.14, amp = 0.6 + 0.4 * smooth(-0.3, 0.3, n(u * 8, v * 2, 5, 8)); return (0.5 + 0.5 * Math.sin((u * 16 + v * 0 + w * 2.2) * Math.PI * 2)) * amp; };
  return { map: texture(pixels(768, 384, (u, v) => { const pore = clamp(n(u * 8, v * 96, 4, 8) * 2 - 0.8); return mix(mapleColour(h(u, v), 16, n(u * 2, v * 2, 6, 2)), RED, pore * 0.35); }), { color: true }), normalMap: texture(normals(512, 256, h, 1.6)) };
}
