// Everything drawn on a canvas: the painted mirror, the engraved plates, velvet, the letter.
import * as K from '../../kit/index.js';
const { canvas, texture, TAU } = K;

/** One plum flower, five round petals. */
function plum(g, x, y, r, fill, line, turn = 0) { g.save(); g.translate(x, y); g.rotate(turn); g.lineWidth = r * 0.07; for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * TAU / 5; g.beginPath(); g.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.48, r * 0.43, a, 0, TAU); g.fillStyle = fill; g.fill(); g.strokeStyle = line; g.stroke(); } g.strokeStyle = '#b98a3a'; for (let i = 0; i < 9; i++) { const a = i * TAU / 9; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42); g.stroke(); g.beginPath(); g.arc(Math.cos(a) * r * 0.44, Math.sin(a) * r * 0.44, r * 0.06, 0, TAU); g.fillStyle = '#e8c263'; g.fill(); } g.restore(); }

/** Painted mirror. paint(g, look) runs twice with the same shapes: once for colour, once for roughness (green) and metalness (blue). */
export function mirrorMaps(w, h) {
  const W = 1536, H = Math.round(W * h / w), k = W / w; // k: pixels per mm
  const draw = (rough) => canvas(W, H, (g) => {
    const skin = (color, r, m) => (rough ? `rgb(0,${Math.round(r * 255)},${Math.round(m * 255)})` : color), r = K.rng(12);
    const sky = g.createLinearGradient(0, 0, 0, H); for (const [t, c] of [[0, '#5f7896'], [0.5, '#93a9bd'], [1, '#d9dfe0']]) sky.addColorStop(t, skin(c, 0.09, 1)); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // stars, moon with leaf seams and a frosted halo
    for (let i = 0; i < 90; i++) { g.fillStyle = skin('#f6efd2', 0.4, 1); g.beginPath(); g.arc(r() * W, r() ** 1.5 * H * 0.7, k * r.range(0.12, 0.34), 0, TAU); g.fill(); }
    const mx = W * 0.67, my = H * 0.36, R = 20 * k; if (!rough) for (let i = 9; i > 0; i--) { g.fillStyle = `rgba(240,230,190,${0.035})`; g.beginPath(); g.arc(mx, my, R * (1 + i * 0.055), 0, TAU); g.fill(); }
    g.save(); g.beginPath(); g.arc(mx, my, R, 0, TAU); g.clip(); g.fillStyle = skin('#efd994', 0.34, 1); g.fillRect(mx - R, my - R, 2 * R, 2 * R); const leaf = 9.5 * k; for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) { g.fillStyle = skin(['#e9cf83', '#f3e0a2', '#edd68e'][Math.floor(r() * 3)], r.range(0.26, 0.42), 1); g.fillRect(mx + i * leaf + 2, my + j * leaf + 2, leaf - 2, leaf - 2); }
    if (!rough) { g.globalAlpha = 0.16; g.fillStyle = '#a8894a'; for (const [x, y, q] of [[-0.35, -0.2, 0.34], [0.1, 0.25, 0.42], [0.42, -0.34, 0.24], [-0.12, -0.55, 0.2]]) { g.beginPath(); g.ellipse(mx + x * R, my + y * R, q * R, q * R * 0.7, 0.4, 0, TAU); g.fill(); } g.globalAlpha = 1; } g.restore();
    // far hills in frosted silver, three depths, and reeds of mist between them
    for (const [base, amp, c, ro, seed] of [[0.74, 0.12, '#8ea2b4', 0.5, 3], [0.82, 0.1, '#6f879b', 0.46, 7], [0.9, 0.08, '#4d6679', 0.42, 11]]) { const q = K.noise(seed); g.fillStyle = skin(c, ro, 0.75); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 6) g.lineTo(x, H * (base - amp * Math.max(-0.4, q.fbm(x / W * 5, seed, 0, 5)) * 1.9)); g.lineTo(W, H); g.fill(); }
    // clouds in the old style: bands with curled ends
    const cloud = (x, y, s) => { g.strokeStyle = skin('#eef3f4', 0.55, 0.35); g.lineCap = 'round'; for (const [dx, dy, l] of [[0, 0, 24], [5, 2.1, 20], [-5, 4.2, 22], [2, 6.3, 13]]) { g.lineWidth = 0.95 * k * s; g.beginPath(); const x0 = x + (dx - l / 2) * k * s, x1 = x + (dx + l / 2) * k * s, yy = y + dy * k * s; g.moveTo(x0, yy); g.lineTo(x1, yy); g.arc(x1, yy - 1.05 * k * s, 1.05 * k * s, Math.PI / 2, -Math.PI * 0.9, true); g.stroke(); } }; cloud(mx - 15 * k, my + 11 * k, 1.05); cloud(mx + 20 * k, my - 7 * k, 0.8); cloud(W * 0.3, H * 0.5, 0.9); cloud(W * 0.12, H * 0.3, 0.6);
    // plum branch in black lacquer from the top left corner, flowers in white and pink
    const limb = (p, w0, w1) => { const f = K.spline(p.map(([x, y]) => [x * k, y * k])); for (let i = 0; i < 160; i++) { const t = i / 159, [x, y] = f(t), q = 0.16 * Math.sin(i * 0.9) + 0.12 * Math.sin(i * 0.37); g.fillStyle = skin('#21181a', 0.32, 0); g.beginPath(); g.arc(x, y, (K.lerp(w0, w1, t) + q) * k * 0.5, 0, TAU); g.fill(); } };
    limb([[-3, 6], [14, 13], [26, 12.5], [40, 20], [55, 20], [70, 27]], 3, 0.8); limb([[14, 13], [21, 24], [32, 32], [36, 41]], 2, 0.6); limb([[40, 20], [47, 29], [58, 34]], 1.3, 0.5); limb([[26, 12.5], [36, 6], [49, 6.5], [60, 3]], 1.4, 0.5); limb([[21, 24], [12, 34], [10, 45]], 1.2, 0.4);
    for (const [x, y, s, t] of [[17, 16, 4.6, 0], [31, 13, 4, 0.5], [44, 21.5, 4.8, 0.2], [58, 20.5, 3.8, 0.9], [25, 28, 4.4, 0.4], [34, 35.5, 3.6, 0.1], [50, 31, 3.6, 0.7], [40, 6, 3.6, 0.3], [11, 37, 3.4, 0.2], [69, 27, 2.8, 0.6]]) plum(g, x * k, y * k, s * k, skin(['#fbf0ec', '#f3d3d2'][Math.floor(x + y) % 2], 0.4, 0), skin('#c98f92', 0.4, 0), t); for (const [x, y] of [[52, 5.6], [60, 3.2], [36.5, 42], [10, 46], [58.5, 34.5], [64, 23]]) { g.fillStyle = skin('#e6a9ab', 0.4, 0); g.beginPath(); g.arc(x * k, y * k, 1.1 * k, 0, TAU); g.fill(); }
    // etched double line round the edge
    g.strokeStyle = skin('#eef2f2', 0.6, 0.6); for (const [d, lw] of [[2.6, 0.5], [3.9, 0.22]]) { g.lineWidth = lw * k; g.strokeRect(d * k, d * k, W - 2 * d * k, H - 2 * d * k); }
  });
  return { map: texture(draw(false), { color: true, wrap: false }), rm: texture(draw(true), { wrap: false }) };
}
/** Engraved brass label: words cut dark into brushed metal. */
export const label = (w, h, words) => texture(canvas(Math.round(w * 24), Math.round(h * 24), (g, W, H) => { g.fillStyle = '#e2bd6c'; g.fillRect(0, 0, W, H); g.fillStyle = '#3a2410'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [s, x, y, px, turn] of words) { g.save(); g.translate(x * W, y * H); g.rotate((turn ?? 0) * K.RAD); g.font = `600 ${px * 24}px "Noto Serif CJK TC","Noto Serif TC","Songti TC",serif`; g.fillText(s, 0, 0); g.restore(); } }), { color: true, wrap: false });
/** Handwritten-looking lines for the letter in the drawer. */
export const letter = () => texture(canvas(420, 300, (g) => { g.fillStyle = '#f1e6cc'; g.fillRect(0, 0, 420, 300); const r = K.rng(5); g.strokeStyle = 'rgba(178,60,40,.5)'; g.lineWidth = 1.5; for (let x = 40; x < 400; x += 40) { g.beginPath(); g.moveTo(x, 18); g.lineTo(x, 282); g.stroke(); } g.strokeStyle = '#2b2a2c'; g.lineCap = 'round'; for (let x = 60; x < 390; x += 40) for (let y = 34; y < (x > 340 ? 120 : 260); y += 24) for (let i = 0; i < 4; i++) { g.lineWidth = r.range(1.5, 3); g.beginPath(); const a = x + r.range(-8, 8), b = y + r.range(-7, 7); g.moveTo(a, b); g.lineTo(a + r.range(-8, 8), b + r.range(-3, 7)); g.stroke(); } }), { color: true, wrap: false });
/** Clouds embroidered in the four corners of the velvet, a gold cord round the pond; size: mm across the picture, r: radius of the pond in its middle. */
export const embroidery = (size, r) => texture(canvas(1536, 1536, (g, W) => {
  const k = W / size, rnd = K.rng(8); g.fillStyle = '#0d1733'; g.fillRect(0, 0, W, W); g.translate(W / 2, W / 2); g.lineCap = 'round';
  // every line is a row of short stitches that vary in tone
  const stitch = (pts, tone, w) => { const f = K.spline(pts); let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); const n = Math.ceil(L / 0.7); for (let i = 0; i < n; i++) { const a = f(i / n), b = f(Math.min(1, (i + 0.9) / n)); g.strokeStyle = tone[Math.floor(rnd() * tone.length)]; g.lineWidth = w * k; g.beginPath(); g.moveTo(a[0] * k, a[1] * k); g.lineTo(b[0] * k, b[1] * k); g.stroke(); } };
  const silver = ['#8fa3cc', '#a9b9da', '#7a8fbd'], gold = ['#c79b4a', '#dcb262', '#b0853a'], curl = (x, y, q, a0, s) => K.range(16, (i) => { const a = a0 + s * i / 15 * 8.2, d = q * (1 - i / 17); return [x + d * Math.cos(a), y + d * Math.sin(a)]; }); // spiral inwards from angle a0
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { g.save(); g.scale(sx, sz);
    stitch([[7, 48], [16, 47.6], [21, 48.6], [25.4, 49.4], [29, 47.4], ...curl(26, 44.4, 3.1, 0.3, -1)], silver, 0.6); stitch([[35.6, 20.5], [35.2, 28], [36.2, 33], [36.6, 37.5], [35, 40.6], ...curl(32.4, 37.4, 3, 1.1, 1)], silver, 0.6); stitch([[29.6, 47.2], [33, 47.4], [35.7, 44.8], [35.6, 41]], silver, 0.6);
    stitch([[13, 45.4], [19, 45], [22.4, 46]], gold, 0.42); stitch([[33.4, 25.5], [32.9, 30], [33.6, 33.4]], gold, 0.42); g.restore(); }
  for (let i = 0; i < 170; i++) { const a = i * TAU / 170; g.strokeStyle = gold[i % 3]; g.lineWidth = 0.45 * k; g.beginPath(); g.arc(0, 0, (r + 3.4) * k, a, a + 0.028); g.stroke(); }
}), { color: true, wrap: false });
