// What stands in front of the camera, and what the camera makes of it. Three flat layers at three distances; each is blurred by the lens
// setting (lens.js), then the light that got through is turned into a print. All sizes on the film in mm (the frame is 56 x 56).
import { travel, blur, FAST } from './lens.js';
import { over } from './works.js';
import { rng, lerp, clamp } from '../../kit/geo.js';
const { sin, cos, PI, max, min, log2, sqrt, abs, round } = Math, TAU = PI * 2;
export const FRAME = 56, LAYERS = [{ id: 'far', u: Infinity }, { id: 'shop', u: 4000 }, { id: 'cat', u: 1500 }].map((l) => ({ ...l, sharp: travel(l.u) }));
/** Hazy sun, film of ISO 100: right at exposure value 13.9 (f/22 and 1/30). */
export const CAT_SPEED = 2;                                                                    // the cat never sits still: its picture creeps 2 mm a second over the film

const board = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d', { willReadFrequently: true })]; };
/** The layers, painted once, upright and the right way round. Unit: the picture is 100 wide. */
function paint(n) {
  const K = n / 100, L = {}, make = (id, fn) => { const [c, g] = board(n); g.scale(K, K); fn(g); L[id] = g.getImageData(0, 0, n, n); }, poly = (g, p, f) => { g.fillStyle = f; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); }, oval = (g, x, y, a, b, f, t = 0) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, a, b, t, 0, TAU); g.fill(); };
  make('far', (g) => { const r = rng(5), s = g.createLinearGradient(0, 0, 0, 70); s.addColorStop(0, '#86b4d8'); s.addColorStop(0.7, '#dbe6e6'); s.addColorStop(1, '#f0e6d0'); g.fillStyle = s; g.fillRect(0, 0, 100, 100);
    for (const [x, y, w] of [[18, 14, 13], [74, 9, 17], [50, 22, 9]]) for (let i = 0; i < 9; i++) oval(g, x + (r() - 0.5) * w * 1.7, y + (r() - 0.5) * 3, w * (0.25 + r() * 0.25), 1.6 + r() * 2, 'rgba(255,255,255,.55)');
    const ridge = (y0, h, f, k) => { const p = [[0, 100]]; for (let x = 0; x <= 100; x += 1) p.push([x, y0 - h * (0.5 + 0.5 * sin(x * 0.07 * k + k * 9)) - h * 0.4 * abs(sin(x * 0.19 * k + k)) - h * 0.08 * sin(x * 0.9)]); p.push([100, 100]); poly(g, p, f); };
    ridge(52, 17, '#a7bccb', 1); ridge(57, 13, '#7f9dac', 1.7); ridge(63, 9, '#5e8178', 2.3);
    for (let i = 0; i < 6; i++) { const w = 4.2 - i * 0.5, y = 45 - i * 3.1; poly(g, [[80 - w, y], [80 + w, y], [80 + w * 0.55, y - 1.5], [80 - w * 0.55, y - 1.5]], '#5b3b33'); g.fillStyle = '#cdb79b'; g.fillRect(80 - w * 0.5, y, w, 1.7); } g.fillStyle = '#5b3b33'; g.fillRect(79.8, 25.4, 0.4, 3);
    g.fillStyle = '#6f8a5d'; g.fillRect(0, 62, 100, 40); });
  make('shop', (g) => { const r = rng(9); g.fillStyle = '#b9a988'; g.fillRect(0, 74, 100, 26); for (let i = 0; i < 90; i++) { g.fillStyle = r() > 0.5 ? 'rgba(90,70,45,.14)' : 'rgba(255,245,220,.16)'; g.fillRect(r() * 100, 75 + r() * 24, 3 + r() * 9, 0.5); }
    g.fillStyle = '#a3573f'; g.fillRect(-1, 34, 65, 41); for (let y = 0; y < 21; y++) for (let x = -1; x < 14; x++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,190,150' : '60,15,10'},${0.05 + r() * 0.13})`; g.fillRect(x * 4.7 + (y & 1) * 2.35, 34 + y * 2, 4.5, 1.8); } g.fillStyle = 'rgba(235,215,190,.35)'; for (let y = 0; y < 21; y++) g.fillRect(-1, 35.8 + y * 2, 65, 0.2);
    poly(g, [[-2, 34.5], [67.5, 34.5], [62, 25], [-2, 25]], '#4c5358'); for (let x = 0; x < 34; x++) { g.fillStyle = x & 1 ? '#5d666b' : '#3b4246'; poly(g, [[x * 2, 34.5], [x * 2 + 1.1, 34.5], [x * 1.82 + 1, 25], [x * 1.82, 25]], g.fillStyle); } g.fillStyle = '#2c3235'; g.fillRect(-2, 34, 69.5, 1.2); g.fillRect(-2, 24.4, 64.4, 1.3);
    g.fillStyle = '#2f2119'; g.fillRect(33, 47, 17, 28); g.fillStyle = '#e8c98a'; g.fillRect(34.5, 48.5, 14, 15); g.fillStyle = '#5a3a24'; for (const x of [38, 41.5, 45]) g.fillRect(x, 48.5, 0.8, 15); g.fillRect(34.5, 55.5, 14, 0.8);
    g.fillStyle = '#5a3a24'; g.fillRect(7, 47, 19, 16); g.fillStyle = '#cfe0dc'; g.fillRect(8.3, 48.3, 7.8, 13.4); g.fillRect(17, 48.3, 7.8, 13.4); g.fillStyle = '#fff8'; poly(g, [[9, 61], [14, 49], [16, 49], [11, 61]], '#ffffff88');
    g.fillStyle = '#1f3d33'; g.fillRect(29.5, 37.4, 24, 7.6); g.strokeStyle = '#d7b765'; g.lineWidth = 0.5; g.strokeRect(30.1, 38, 22.8, 6.4); g.fillStyle = '#f0d587'; g.font = '700 5.4px "Noto Serif CJK TC","Songti TC",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('雙月茶舖', 41.5, 41.4);
    for (const x of [30, 55]) { g.strokeStyle = '#333'; g.lineWidth = 0.3; g.beginPath(); g.moveTo(x, 45); g.lineTo(x, 48); g.stroke(); oval(g, x, 51, 2.5, 3, '#c8402c'); g.fillStyle = '#e8b25a'; g.fillRect(x - 1.3, 47.8, 2.6, 0.7); g.fillRect(x - 1.3, 53.6, 2.6, 0.7); }
    g.fillStyle = '#6b4a30'; g.fillRect(83.5, 40, 3, 36); for (let i = 0; i < 260; i++) { const a = r() * TAU, d = sqrt(r()); oval(g, 85 + cos(a) * d * 14, 34 + sin(a) * d * 13, 1.5 + r(), 0.9 + r() * 0.6, ['#4f7a45', '#6b9452', '#3c6139', '#88ab5d'][r() * 4 | 0], r() * 3); } });
  make('cat', (g) => { const r = rng(21); g.fillStyle = '#8f8f8a'; g.fillRect(0, 88, 100, 12); g.fillStyle = '#b8b7ae'; g.fillRect(0, 86.5, 100, 2.6); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() > 0.5 ? '255,255,250' : '40,40,36'},${0.06 + r() * 0.12})`; g.fillRect(r() * 100, 86.6 + r() * 13, 0.3 + r(), 0.3 + r() * 0.6); }
    const o = '#d98b3d', d = '#a85a1f', w = '#f7ead6'; g.lineCap = 'round'; g.strokeStyle = o; g.lineWidth = 4.4; g.beginPath(); g.moveTo(80, 83); g.bezierCurveTo(92, 87, 95, 74, 89, 68); g.stroke(); g.strokeStyle = d; g.lineWidth = 4.4; for (const [a, b, c, e] of [[90.6, 81.6, 91.4, 80.8], [92, 74.6, 91.8, 73.8]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, e); g.stroke(); }
    oval(g, 72, 74, 11, 13.6, o); oval(g, 78, 81, 7.4, 6.3, o); oval(g, 67.5, 77, 5, 9.5, w); for (const y of [66, 70.5, 75, 79.5]) { g.strokeStyle = d; g.lineWidth = 1.3; g.beginPath(); g.moveTo(82.4, y); g.quadraticCurveTo(79, y - 0.6, 76.4, y + 1.6); g.stroke(); }
    oval(g, 64.4, 85, 3.3, 2.1, w); oval(g, 70.6, 85.4, 3.3, 2, w); poly(g, [[58, 52.5], [57.2, 41.4], [65, 47.4]], o); poly(g, [[70, 47], [77.6, 41], [77, 52.5]], o); poly(g, [[59.2, 50], [58.6, 44], [63, 47.6]], '#e8a99a'); poly(g, [[72, 47.4], [76.4, 43.8], [75.9, 50]], '#e8a99a');
    oval(g, 67.4, 54.6, 10.6, 9.2, o); oval(g, 67, 59, 5.8, 4.3, w); for (const [x0, y0, x1, y1] of [[67.4, 46, 67.4, 50], [64.4, 46.4, 65, 49.6], [70.4, 46.4, 69.8, 49.6], [57.4, 55.4, 60.4, 55.8], [77.4, 55.4, 74.4, 55.8]]) { g.strokeStyle = d; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
    for (const x of [62.8, 71.6]) { oval(g, x, 54, 2.5, 2.6, '#cfd86a'); oval(g, x, 54.1, 1.05, 2.2, '#17130f'); oval(g, x + 0.6, 53.1, 0.55, 0.55, '#fff'); } poly(g, [[66, 57.2], [68.4, 57.2], [67.2, 58.7]], '#c4605a'); g.strokeStyle = '#7b4a2c'; g.lineWidth = 0.4; g.beginPath(); g.moveTo(67.2, 58.7); g.quadraticCurveTo(66.6, 60.8, 64.6, 60.3); g.moveTo(67.2, 58.7); g.quadraticCurveTo(67.8, 60.8, 69.8, 60.3); g.stroke();
    g.strokeStyle = '#fffaf0'; g.lineWidth = 0.28; for (const s of [-1, 1]) for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(67.2 + s * 4, 58.8 + k * 0.7); g.lineTo(67.2 + s * 13, 58 + k * 2.2); g.stroke(); } g.strokeStyle = '#2f6fa8'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(60.4, 63.2); g.quadraticCurveTo(67, 67.4, 74, 63.2); g.stroke(); oval(g, 67, 66.4, 1.1, 1.2, '#e6c04a'); });
  return L;
}
const cache = {}, layers = (n) => cache[n] ??= paint(n);

/** Even blur of a layer: three box passes come close to a soft disc with the same spread (sigma = diameter / 4). side: extra smear sideways, pixels. */
function soften(src, n, d, side = 0) {
  const A = new Float32Array(n * n * 4), B = new Float32Array(n * n * 4), s = src.data; for (let i = 0; i < n * n; i++) { const a = s[i * 4 + 3] / 255; for (let k = 0; k < 3; k++) A[i * 4 + k] = (s[i * 4 + k] / 255) ** 2.2 * a; A[i * 4 + 3] = a; }   // light adds up linearly
  const pass = (I, O, w, stride, line) => { const h = (w - 1) / 2, f = Math.floor(h), e = h - f; for (let q = 0; q < n; q++) for (let k = 0; k < 4; k++) { const at = (i) => I[(q * line + min(n - 1, max(0, i)) * stride) * 4 + k]; let sum = 0; for (let i = -f; i <= f; i++) sum += at(i); for (let i = 0; i < n; i++) { O[(q * line + i * stride) * 4 + k] = (sum + e * (at(i - f - 1) + at(i + f + 1))) / w; sum += at(i + f + 1) - at(i - f); } } };
  let X = A, Y = B; const w = sqrt(1 + 4 * (d / 4) ** 2); if (d > 0.3) for (let i = 0; i < 3; i++) { pass(X, Y, w, 1, n); pass(Y, X, w, n, 1); } if (side > 0.5) { pass(X, Y, side + 1, 1, n); [X, Y] = [Y, X]; } return X;
}
/** Light on the film (or the ground glass), linear, upright: n x n x 3. ext: lens travel, N: stop, t: seconds. */
export function expose(n, ext, N, t = 0) { const L = layers(n), px = n / FRAME, O = new Float32Array(n * n * 3); for (const l of LAYERS) { const S = soften(L[l.id], n, blur(l.sharp, ext, N) * px, l.id === 'cat' ? CAT_SPEED * t * px : 0); for (let i = 0; i < n * n; i++) { const a = 1 - S[i * 4 + 3]; for (let k = 0; k < 3; k++) O[i * 3 + k] = O[i * 3 + k] * a + S[i * 4 + k]; } } return O; }

/** The ground glass: in colour, dimmer towards the corners, left and right swapped by the mirror, with the focusing grid. */
export function finder(ctx, n, ext) { const O = expose(n, ext, FAST), im = ctx.createImageData(n, n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + n - 1 - x, j = (y * n + x) * 4, r2 = ((x / n - 0.5) ** 2 + (y / n - 0.5) ** 2) * 2, f = 1.02 - 0.55 * r2; for (let k = 0; k < 3; k++) im.data[j + k] = 255 * (O[i * 3 + k] * f) ** (1 / 2.2); im.data[j + 3] = 255; } ctx.putImageData(im, 0, 0); ctx.strokeStyle = 'rgba(20,20,20,.45)'; ctx.lineWidth = max(1, n / 300); ctx.beginPath(); for (const k of [1, 2, 3, 4]) { ctx.moveTo(n * k / 5, 0); ctx.lineTo(n * k / 5, n); ctx.moveTo(0, n * k / 5); ctx.lineTo(n, n * k / 5); } ctx.stroke(); }

/** Paper tone 0…1 for light h (1 = full sun white at the right exposure): the S-shaped answer of film and paper. */
export const tone = (h) => { const g = 1.3, m = 0.34; return h <= 0 ? 0 : h ** g / (h ** g + m ** g) * 1.2; };
/** The photograph on warm-black paper. shot = { ext, N, speed }. Returns a canvas n x n. */
export function develop(n, { ext, N, speed }) { const O = expose(n, ext, N, 1 / speed), [c, g] = board(n), im = g.createImageData(n, n), e = 2 ** over(N, speed), r = rng(33); for (let i = 0; i < n * n; i++) { const h = (O[i * 3] * 0.32 + O[i * 3 + 1] * 0.5 + O[i * 3 + 2] * 0.18) * e, v = clamp(tone(h)), q = clamp(v + (r() + r() - 1) * 0.075 * sqrt(v * (1 - v) * 4)); im.data[i * 4] = lerp(24, 250, q); im.data[i * 4 + 1] = lerp(20, 244, q); im.data[i * 4 + 2] = lerp(17, 230, q); im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); return c; }
/** What a teacher would pencil under the print. */
export const speedName = (s) => s === 1 ? '1 秒' : `1/${s}`;
export function verdict({ ext, N, speed }) { const o = round(over(N, speed) * 2) / 2, c = blur(LAYERS[2].sharp, ext, N), h = blur(0, ext, N), smear = CAT_SPEED / speed, ok = 0.19, light = abs(o) < 0.75 ? '曝光剛好' : o > 0 ? `過曝 ${o} 級` : `不足 ${-o} 級`, sharp = o >= 3.5 ? '洗白了' : o <= -3.5 ? '太暗了' : smear > 0.2 ? '貓動了' : c < ok && h < ok ? '遠近都清楚' : c < ok ? '貓清楚、遠山柔' : h < ok ? '遠山清楚、貓糊' : blur(LAYERS[1].sharp, ext, N) < ok ? '茶舖清楚' : '沒對到焦'; return `${light} · ${sharp}`; }
