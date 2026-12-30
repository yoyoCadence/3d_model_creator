// Colours and pictures of the plant: glands and flush of the inner face, veins of the outer, burnt clay, moss.
import * as K from '../../kit/index.js';
import { TRAP, smooth, clamp, lerp } from './size.js';
const { THREE, mat, mix, rgb } = K, { abs, sin, hypot, max, PI } = Math;
export const INK = { leaf: '#6f9c3a', out: '#8fae48', in: '#a81f2b', edge: '#aebf58', clay: '#b5623c', moss: '#8f9d45', soil: '#4a3527', bulb: '#efe9cf', water: '#a9c4c4', tag: '#f3efe2', fly: '#3a3d42' };
export const FONT = "'Noto Serif TC','Noto Serif CJK TC','Songti TC',serif";

/** Fields over the face of a lobe, u along the edge, w from the midrib outwards: worked out once, coloured three times. Glands are splashed on as small round bumps. */
const W = 512, H = 256;
function fields(seed) {
  const n = K.noise(seed), r = K.rng(seed + 4), N = W * H, zone = new Float32Array(N), flush = new Float32Array(N), vein = new Float32Array(N), gland = new Float32Array(N), nu = 116, nv = 58;
  for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k++) { const u = x / W, w = 1 - y / H; zone[k] = smooth(0.7, 0.86, w + n.fbm(u * 6, w * 4, 1, 2, 6) * 0.12); flush[k] = 0.5 + n.fbm(u * 5, w * 5, 5, 3, 5) * 0.9; vein[k] = 1 - smooth(0, 0.16, abs(sin((u * 17 + n(u * 4, w * 3, 3, 4) * 0.25) * PI))); }
  const du = W / nu, dv = H / nv; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const cx = (i + 0.25 + r() * 0.5) * du, cy = (j + 0.25 + r() * 0.5) * dv, R = 0.36 * du * (0.6 + r() * 0.4) + 0.4; for (let y = Math.floor(cy - R); y <= cy + R + 1; y++) for (let x = Math.floor(cx - R); x <= cx + R + 1; x++) { if (y < 0 || y >= H) continue; const k = y * W + ((x + W) % W); gland[k] = max(gland[k], 1 - hypot(x - cx, y - cy) / R); } }
  return { zone, flush, vein, gland };
}
const each = (fn) => K.canvas(W, H, (g) => { const im = g.createImageData(W, H); for (let k = 0; k < W * H; k++) { const c = fn(k, 1 - Math.floor(k / W) / H); for (let i = 0; i < 3; i++) im.data[k * 4 + i] = clamp(c[i]) * 255; im.data[k * 4 + 3] = 255; } g.putImageData(im, 0, 0); });
function makeFace(F, normal) { return (style) => { const [deep, red, rim, gland, nect] = style.c.map(rgb); return mat.paint('#ffffff', { map: K.texture(each((k, w) => { const z = F.zone[k]; let c = mix(mix(deep, red, clamp(F.flush[k] * 0.8 + w * 0.35)), rim, z); c = mix(c, deep, F.vein[k] * 0.22 * (1 - z)); c = mix(c, [rim[0] * 0.62, rim[1] * 0.72, rim[2] * 0.6], F.vein[k] * z * 0.45 * clamp(1.4 - w)); c = mix(c, red, clamp(F.flush[k] * 1.3 - 0.62) * z * 0.5); c = mix(c, gland, smooth(0.1, 0.7, F.gland[k]) * 0.75 * (1 - z)); return mix(c, nect, smooth(0.93, 0.97, w) * 0.5); }), { color: true, wrap: false }), normalMap: normal, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4, sheen: 0.2 }); }; }
function makeBack(seed) {
  const n = K.noise(seed), w0 = 256, h0 = 128, ridge = new Float32Array(w0 * h0), f = new Float32Array(w0 * h0); for (let y = 0, k = 0; y < h0; y++) for (let x = 0; x < w0; x++, k++) { const u = x / w0, w = 1 - y / h0; ridge[k] = 1 - smooth(0, 0.3, abs(sin((u * 17 + n(u * 4, w * 2, 3, 4) * 0.3) * PI))); f[k] = n.fbm(u * 5, w * 4, 2, 3, 5); }
  const at = (u, y) => Math.min(h0 - 1, Math.round(y * h0)) * w0 + Math.min(w0 - 1, Math.round(u * w0)), normal = K.texture(K.normals(w0, h0, (u, y) => ridge[at(u, y)] * 0.5 * y + n(u * 24, y * 12, 8, 24) * 0.12, 1.6), { wrap: false });
  return (style) => { const [low, high, blush] = style.b.map(rgb); return mat.paint('#ffffff', { map: K.texture(K.pixels(w0, h0, (u, y) => { const k = at(u, y), w = 1 - y; let c = mix(low, high, clamp(w * 0.9 + f[k] * 0.6)); c = mix(c, high, ridge[k] * 0.4 * (1 - w)); return mix(c, blush, clamp(smooth(0.55, 1, w) * 0.4 + f[k] * 0.3)); }), { color: true, wrap: false }), normalMap: normal, roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.45 }); };
}
const STYLES = {
  red: { seed: 11, c: ['#7d0f1f', '#c9303a', '#7f9a3c', '#e2596a', '#a3ad55'], b: ['#6b9638', '#a9bd55', '#b5823f'] },
  pale: { seed: 23, c: ['#a33a34', '#d8705a', '#a9c04c', '#f0a08a', '#cfd277'], b: ['#5f8f36', '#94b44c', '#9aa248'] },
  dead: { seed: 31, c: ['#1f1712', '#33251b', '#4a3823', '#3b2c20', '#5a4529'], b: ['#33271b', '#54402a', '#2a2018'] },
};

export function makeLook() {
  const F = fields(11), fn = K.noise(19), face = makeFace(F, K.texture(K.normals(W, H, (u, y) => { const k = Math.min(H - 1, Math.round(y * H)) * W + Math.min(W - 1, Math.round(u * W)); return smooth(0, 0.8, F.gland[k]) * (1 - F.zone[k]) * 0.8 + fn(u * 30, y * 15, 8, 30) * 0.12; }, 1.5), { wrap: false })), back = makeBack(20);
  const n = K.noise(5), leafMap = K.pixels(160, 400, (u, v) => { const x = abs(u - 0.5) * 2, f = n.fbm(u * 4, v * 9, 1, 4, 4), vein = 1 - smooth(0, 0.35, abs(sin((v * 13 + x * 1.7 + n(u * 3, v * 5, 4, 3) * 0.2) * PI))); let c = mix(rgb('#4f7d2c'), rgb('#86ac46'), clamp(0.45 + f * 1.1)); c = mix(c, rgb('#a9bf5c'), clamp(1 - x * 9) * 0.7 + vein * 0.16); return mix(c, rgb('#9a5a34'), smooth(0.9, 1, x) * 0.35); });
  const clayN = K.noise(41), clay = K.pixels(400, 200, (u, v) => { const f = clayN.fbm(u * 6, v * 5, 1, 4, 6), g = clayN(u * 90, v * 60, 4, 90), bloom = clamp(clayN.fbm(u * 5, v * 4, 9, 3, 5) * 2 + 0.1) * (0.35 + 0.65 * max(smooth(0.42, 0.2, v), smooth(0.6, 0.85, v))); return mix(mix(mix(rgb('#8c4d36'), rgb('#ad7152'), clamp(0.5 + f)), rgb('#6b3422'), clamp(g * 0.5)), rgb('#dcc7b0'), bloom * 0.65); });
  const soil = K.pixels(256, 256, (u, v) => { const f = n.fbm(u * 12, v * 12, 3, 4, 12), g = n(u * 60, v * 60, 7, 60); return mix(mix(rgb('#33241a'), rgb('#6b4c35'), clamp(0.45 + f)), rgb('#a08563'), clamp(g * 2 - 1.1)); });
  const tag = K.canvas(256, 512, (g, W, H) => { g.fillStyle = INK.tag; g.fillRect(0, 0, W, H); g.fillStyle = '#2f3b2a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 66px ${FONT}`; g.fillText('捕蠅草', W / 2, 92); g.font = `italic 500 29px ${FONT}`; g.fillText('Dionaea', W / 2, 160); g.fillText('muscipula', W / 2, 194); g.fillStyle = '#7a2f2a'; g.fillRect(40, 222, W - 80, 3); });
  const soft = { roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.5 };
  return {
    face: { red: face(STYLES.red), pale: face(STYLES.pale), dead: face(STYLES.dead) }, back: { red: back(STYLES.red), pale: back(STYLES.pale), dead: back(STYLES.dead) },
    tooth: mat.paint('#8ca548', soft), toothDead: mat.paint('#3f3122', { roughness: 0.8 }), rib: mat.paint('#8eac4c', soft), ribDead: mat.paint('#46351f', { roughness: 0.8 }), hair: mat.paint('#5a1420', { roughness: 0.5 }),
    leaf: mat.paint('#ffffff', { map: K.texture(leafMap, { color: true }), roughness: 0.46, clearcoat: 0.3, clearcoatRoughness: 0.45, normalMap: K.bump('rough', { size: 256, strength: 0.6, repeat: [2, 6] }, 6, 10, 3) }),
    clay: mat.paint('#ffffff', { map: K.texture(clay, { color: true, repeat: [1, 1] }), roughness: 0.9, normalMap: K.bump('rough', { size: 256, strength: 0.8, repeat: [3, 2] }, 8, 14, 4) }), soil: mat.paint('#ffffff', { map: K.texture(soil, { color: true }), roughness: 1 }),
    moss: mat.paint('#ffffff', { vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, sheen: 0.4, sheenColor: new THREE.Color('#d9e08a') }), grit: mat.paint('#f1eee6', { roughness: 0.95 }), bulb: mat.paint(INK.bulb, { roughness: 0.6 }), root: mat.paint('#2b2019', { roughness: 0.9 }),
    water: mat.pane('#4f6a5c', { opacity: 0.6, roughness: 0.03 }), tag: mat.plastic('#ffffff', { map: K.texture(tag, { color: true, wrap: false }), roughness: 0.55 }), plastic: mat.plastic(INK.tag, { roughness: 0.55 }),
    fly: mat.paint('#ffffff', { vertexColors: true, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.3 }), eye: mat.paint('#7a1d16', { roughness: 0.22, clearcoat: 1 }), leg: mat.paint('#15161a', { roughness: 0.5 }), wing: mat.pane('#d6dde0', { opacity: 0.38, roughness: 0.15 }), vein: mat.paint('#33302b', { roughness: 0.6 }), husk: mat.paint('#6d6052', { roughness: 0.95 }), ant: mat.paint('#2a1512', { roughness: 0.3, clearcoat: 0.7 }), straw: mat.paint('#d8bd7c', { roughness: 0.7 }),
  };
}
void TRAP; void lerp;
