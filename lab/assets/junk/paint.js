// Everything that is painted on the junk: canvases drawn at load time. No image files.
import * as K from '../../kit/index.js';
const { canvas, pixels, texture, noise, rng, clamp, lerp, range, smooth, TAU } = K;
export const FONT = '"Noto Serif TC","Noto Serif CJK TC","Songti TC",PMingLiU,serif';
const INKS = { red: '#b5301f', deep: '#7d1f17', gold: '#e0a83a', green: '#2f7a5c', blue: '#2b5f8c', pale: '#f1e9d6', white: '#f6f1e4', ink: '#2b1c14', pink: '#d9705f', teal: '#3c8f8c' };

/** Worn paint for a multiply map: nearly white, brush streaks along u, a few chips where wood shows. */
export function wornPaint(seed = 5, chips = 0.5) {
  const n = noise(seed);
  return texture(pixels(512, 512, (u, v) => {
    const brush = n(u * 4, v * 90, 1, 0) * 0.05 + n.fbm(u * 5, v * 5, 3, 4, 5) * 0.12, chip = smooth(0.34, 0.42, n.fbm(u * 6, v * 24, 7, 4, 0)) * chips, k = 0.95 + brush;
    return [lerp(k, 0.56, chip), lerp(k, 0.42, chip), lerp(k, 0.3, chip)];
  }), { color: true });
}
/** Three-strand rope: colour and normal map share one height field. */
const strand = (u, v) => Math.abs(Math.sin((u * 2 + v * 1) * Math.PI * 2));
export const ropeMap = () => texture(pixels(64, 64, (u, v) => { const k = 0.62 + 0.38 * strand(u, v); return [k, k * 0.97, k * 0.9]; }), { color: true });
export const ropeNormal = () => texture(K.normals(64, 64, strand, 3));

/** Sail cloth: strips sewn side by side, sun-bleached towards the peak, patched. panels = number of panels, cloths = strips across. */
export function sailCloth({ seed, panels, cloths, size = 1024 }) {
  const n = noise(seed), r = rng(seed), tone = range(cloths, () => r.range(-1, 1)), panelTone = range(panels, () => r.range(-1, 1));
  const small = pixels(420, 420, (u, y) => {
    const v = 1 - y, c = u * cloths, i = Math.min(cloths - 1, Math.floor(c)), b = v * panels, fb = b % 1, edge = Math.min(fb, 1 - fb);
    let k = 1 + tone[i] * 0.07 + panelTone[Math.min(panels - 1, Math.floor(b))] * 0.055 + n.fbm(u * 5, v * 5, 1, 4) * 0.34 ;
    const damp = smooth(0.16, 0, edge) * (0.12 + 0.12 * n(u * 22, b, 5)), run = smooth(0.1, 0.5, n(u * 60, b * 0.6, 9)) * smooth(1, 0.35, fb) * 0.12; k -= damp + run; // dirt gathers along the bamboo and runs down from it
    const sun = clamp(v * 0.5 + (u > 0.8 ? (u - 0.8) * 1.4 : 0) + n.fbm(u * 3, v * 3, 8, 3) * 0.5);
    return [lerp(0.47, 0.67, sun) * k, lerp(0.195, 0.355, sun) * k, lerp(0.125, 0.235, sun) * k];
  });
  const cv = canvas(size, size, (g) => { g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, size, size); const slub = pixels(256, 256, (u, v) => 0.5 + n(u * 24, v * 96, 2, 0) * 0.16 + n(u * 90, v * 30, 4, 0) * 0.14); g.globalCompositeOperation = 'soft-light'; g.fillStyle = g.createPattern(slub, 'repeat'); g.fillRect(0, 0, size, size); g.globalCompositeOperation = 'source-over'; });
  const g = cv.getContext('2d'), S = size, px = S / 1024;
  for (let i = 1; i < cloths; i++) { const x = i / cloths * S; g.fillStyle = 'rgba(52,18,8,.42)'; g.fillRect(x - 1.6 * px, 0, 3.2 * px, S); g.fillStyle = 'rgba(236,170,120,.35)'; g.fillRect(x + 2 * px, 0, 1.2 * px, S); g.strokeStyle = 'rgba(240,205,160,.5)'; g.lineWidth = 1.1 * px; g.setLineDash([5 * px, 5 * px]); g.beginPath(); g.moveTo(x - 4 * px, 0); g.lineTo(x - 4 * px, S); g.moveTo(x + 5 * px, 0); g.lineTo(x + 5 * px, S); g.stroke(); }
  g.setLineDash([]);
  const cloth = ['rgba(150,82,50,.9)', 'rgba(98,42,28,.9)', 'rgba(158,112,76,.86)', 'rgba(126,60,38,.95)'];
  for (let k = 0; k < Math.round(panels * 0.9); k++) { // patches sit inside one panel, slightly askew
    const p = Math.floor(r() * panels), w = r.range(0.05, 0.11) * S, h = r.range(0.3, 0.62) / panels * S, x = r.range(0.06, 0.86) * S, y = S - (p + 0.5) / panels * S + r.range(-0.12, 0.12) / panels * S;
    g.save(); g.translate(x, y); g.rotate(r.range(-0.12, 0.12)); g.fillStyle = 'rgba(40,14,6,.35)'; g.fillRect(-w / 2 + 2 * px, -h / 2 + 3 * px, w, h); g.fillStyle = r.pick(cloth); g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = 'rgba(0,0,0,.07)'; for (let q = 0; q < w; q += 5 * px) g.fillRect(-w / 2 + q, -h / 2, 2 * px, h);
    g.strokeStyle = 'rgba(244,214,170,.85)'; g.lineWidth = 1.8 * px; g.setLineDash([6 * px, 5 * px]); g.strokeRect(-w / 2 + 4 * px, -h / 2 + 4 * px, w - 8 * px, h - 8 * px); g.restore();
  }
  return texture(cv, { color: true, wrap: false });
}

// ------------------------------------------------------------------ brush helpers
const leaf = (g, x, y, a, L, W, fill, edge, vein = null, lw = 3) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(L * 0.25, -W, L * 0.8, -W * 0.9, L, 0); g.bezierCurveTo(L * 0.8, W * 0.9, L * 0.25, W, 0, 0); g.fillStyle = fill; g.fill(); if (edge) { g.strokeStyle = edge; g.lineWidth = lw; g.stroke(); } if (vein) { g.beginPath(); g.moveTo(L * 0.08, 0); g.lineTo(L * 0.86, 0); g.strokeStyle = vein; g.lineWidth = lw * 0.8; g.stroke(); } g.restore(); };
/** Auspicious cloud: a curl with two smaller curls and a trailing line. */
function cloud(g, x, y, s, flip, line, fill = null) { g.save(); g.translate(x, y); g.scale(flip ? -s : s, s); g.lineWidth = 9; g.lineCap = 'round'; g.strokeStyle = line; const curl = (cx, cy, r) => { g.beginPath(); for (let i = 0; i <= 26; i++) { const t = i / 26, a = -0.4 + t * 5.2, q = r * (1 - 0.72 * t); g.lineTo(cx + Math.cos(a) * q, cy - Math.sin(a) * q); } if (fill) { g.save(); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fillStyle = fill; g.fill(); g.restore(); } g.stroke(); }; curl(0, 0, 46); curl(-66, 16, 32); curl(62, 18, 34); g.beginPath(); g.moveTo(-120, 50); g.quadraticCurveTo(0, 74, 170, 40); g.stroke(); g.restore(); }
/** Rows of overlapping wave scales. */
function waves(g, x0, x1, y0, rows, R, tones) { for (let j = 0; j < rows; j++) for (let x = x0 - R; x < x1 + R; x += R * 2) { const cx = x + (j % 2 ? R : 0), cy = y0 + j * R * 0.55; for (const [k, c] of [[1, tones[0]], [0.76, tones[1]], [0.5, tones[0]], [0.26, tones[1]]]) { g.beginPath(); g.arc(cx, cy, R * k, Math.PI, 0); g.closePath(); g.fillStyle = c; g.fill(); } } }
const planks = (g, w, h, step, dark = 'rgba(30,14,6,.55)') => { for (let y = step; y < h; y += step) { g.fillStyle = dark; g.fillRect(0, y - 2, w, 4); g.fillStyle = 'rgba(255,240,210,.14)'; g.fillRect(0, y + 2, w, 2); } };
function weather(g, w, h, seed, amount = 0.35) {
  const n = noise(seed), paint = (fn) => canvas(360, 360, (q) => { const im = q.createImageData(360, 360); for (let y = 0, k = 0; y < 360; y++) for (let x = 0; x < 360; x++, k += 4) { const c = fn(x / 360, y / 360); for (let i = 0; i < 4; i++) im.data[k + i] = c[i]; } q.putImageData(im, 0, 0); });
  const dirt = paint((u, v) => { const f = clamp(1 + (n.fbm(u * 6, v * 6, 1, 4) * 0.5 - 0.12 - smooth(0.1, 0.55, n(u * 34, v * 1.6, 6)) * 0.28 * v) * amount * 1.4) * 255; return [f, f, f, 255]; }), chips = paint((u, v) => [112, 78, 50, 255 * clamp(smooth(0.3, 0.36, n.fbm(u * 16, v * 9, 8, 4)) * amount * 1.6)]);
  g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = 'multiply'; g.drawImage(dirt, 0, 0, w, h); g.globalCompositeOperation = 'source-over'; g.drawImage(chips, 0, 0, w, h);
}

/** The stern: planks below, name board, then the phoenix over the sea. Canvas spans the panel's width and height; hAt(v) = where a height sits. */
export function sternPanel({ size = 2048, nameY, fieldY }) {
  const S = size, cx = S / 2, k = S / 2048;
  return canvas(S, S, (g) => {
    g.fillStyle = '#6d4526'; g.fillRect(0, 0, S, S); const n = noise(4); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${i % 3 ? '30,14,6' : '190,130,80'},.09)`; const y = (i * 61) % S; g.fillRect(((i * 379) % S) - 200, y, 300 + (i * 97) % 700, 2); } planks(g, S, S, 118 * k);
    const top = 0, bottom = fieldY * S; // painted field
    const G = g.createLinearGradient(0, top, 0, bottom); G.addColorStop(0, '#efe4c8'); G.addColorStop(1, '#f3ecda'); g.fillStyle = G; g.fillRect(0, top, S, bottom);
    g.save(); g.beginPath(); g.rect(0, top, S, bottom); g.clip(); g.scale(k, k); const B = bottom / k, y0 = B * 0.5;
    g.fillStyle = INKS.red; g.beginPath(); g.arc(1024, y0 - 210, 205, 0, TAU); g.fill(); g.strokeStyle = INKS.gold; g.lineWidth = 12; g.stroke();
    for (const [x, y, s, f] of [[330, 190, 1.15, 0], [1718, 190, 1.15, 1], [200, 430, 0.8, 0], [1848, 430, 0.8, 1]]) cloud(g, x, y, s, f, INKS.blue, '#dfe9e4');
    waves(g, 0, 2048, B - 130, 5, 74, [INKS.teal, '#e6efe6']);
    for (const f of [-1, 1]) { g.save(); g.translate(1024, y0); g.scale(f, 1); // the bird is drawn once and mirrored
      for (let i = 0; i < 4; i++) { // tail plumes sweep out over the waves
        const a = [[30, 120], [170 + i * 70, 300 - i * 34], [430 + i * 95, 330 - i * 74], [560 + i * 92, 170 - i * 96]], c = [INKS.red, INKS.green, INKS.blue, INKS.gold][i]; g.strokeStyle = INKS.ink; g.lineWidth = 34; g.lineCap = 'round'; const path = () => { g.beginPath(); g.moveTo(...a[0]); g.bezierCurveTo(...a[1], ...a[2], ...a[3]); g.stroke(); }; path(); g.strokeStyle = c; g.lineWidth = 26; path(); g.strokeStyle = INKS.pale; g.lineWidth = 4; path();
        for (let q = 0; q < 9; q++) { const t = 0.35 + q * 0.07, m = (u) => [0, 1].map((d) => (1 - u) ** 3 * a[0][d] + 3 * (1 - u) ** 2 * u * a[1][d] + 3 * (1 - u) * u * u * a[2][d] + u ** 3 * a[3][d]), p = m(t), e = m(t + 0.01), an = Math.atan2(e[1] - p[1], e[0] - p[0]); for (const s of [-1, 1]) leaf(g, p[0], p[1], an + s * 0.75, 62, 11, c, INKS.ink, null, 3); }
        g.save(); g.translate(...a[3]); g.rotate(-0.75 - i * 0.12); leaf(g, -44, 0, 0, 142, 52, c, INKS.ink, null, 6); leaf(g, -10, 0, 0, 92, 32, INKS.gold, INKS.ink, null, 4); g.fillStyle = INKS.blue; g.beginPath(); g.arc(36, 0, 17, 0, TAU); g.fill(); g.restore();
      }
      for (const [N, L, W, c, a0, a1, ox, oy] of [[9, 560, 40, INKS.blue, -0.18, -1.12, 150, -10], [8, 430, 38, INKS.green, -0.12, -1.2, 120, -10], [7, 300, 34, INKS.gold, -0.08, -1.26, 90, -14], [6, 175, 30, INKS.red, 0.02, -1.3, 60, -14]]) for (let i = 0; i < N; i++) { const t = i / (N - 1); leaf(g, ox - t * 40, oy - t * 30, lerp(a0, a1, t), L * (0.82 + 0.26 * Math.sin(Math.PI * (0.25 + t * 0.6))), W, c, INKS.ink, INKS.pale, 5); }
      g.restore(); }
    // body and head
    g.fillStyle = INKS.red; g.strokeStyle = INKS.ink; g.lineWidth = 8; g.beginPath(); g.moveTo(1024, y0 + 190); g.bezierCurveTo(910, y0 + 120, 890, y0 - 60, 985, y0 - 110); g.bezierCurveTo(1010, y0 - 190, 985, y0 - 230, 962, y0 - 268); g.bezierCurveTo(985, y0 - 330, 1075, y0 - 325, 1090, y0 - 262); g.bezierCurveTo(1098, y0 - 200, 1062, y0 - 170, 1070, y0 - 108); g.bezierCurveTo(1160, y0 - 60, 1138, y0 + 120, 1024, y0 + 190); g.fill(); g.stroke();
    for (let j = 0; j < 7; j++) for (let i = -2; i <= 2; i++) { const x = 1024 + i * 36 + (j % 2) * 18, y = y0 - 70 + j * 32; if (Math.abs(x - 1024) > 92 - Math.abs(j - 2.5) * 12) continue; g.beginPath(); g.arc(x, y, 17, 0.1, Math.PI - 0.1); g.strokeStyle = INKS.gold; g.lineWidth = 5; g.stroke(); }
    leaf(g, 985, y0 - 270, Math.PI - 0.12, 74, 13, INKS.gold, INKS.ink, null, 5); g.fillStyle = INKS.white; g.beginPath(); g.arc(1012, y0 - 278, 13, 0, TAU); g.fill(); g.fillStyle = INKS.ink; g.beginPath(); g.arc(1009, y0 - 278, 6, 0, TAU); g.fill();
    for (let i = 0; i < 4; i++) leaf(g, 1050 + i * 9, y0 - 306 + i * 12, -1.7 + i * 0.42, 92 - i * 8, 13, [INKS.gold, INKS.green, INKS.red, INKS.blue][i], INKS.ink, null, 4); g.fillStyle = INKS.deep; g.beginPath(); g.ellipse(998, y0 - 238, 11, 22, 0.2, 0, TAU); g.fill();
    for (const [x, y, s] of [[250, B - 190, 1], [1798, B - 190, 1]]) for (const [R, N, c] of [[112, 9, INKS.pink], [80, 8, '#e59483'], [50, 6, INKS.red]]) for (let i = 0; i < N; i++) { const a = i / N * TAU + R; g.beginPath(); g.ellipse(x + Math.cos(a) * R * 0.55 * s, y + Math.sin(a) * R * 0.5 * s, R * 0.44, R * 0.36, a, 0, TAU); g.fillStyle = c; g.fill(); g.strokeStyle = INKS.deep; g.lineWidth = 4; g.stroke(); }
    g.restore();
    // name board: a fair-wind blessing, not a ship's name
    const ny = nameY * S; g.fillStyle = INKS.red; g.fillRect(0, bottom, S, 2 * (ny - bottom)); g.fillStyle = INKS.gold; g.fillRect(0, bottom, S, 9 * k); g.fillRect(0, bottom + 2 * (ny - bottom) - 9 * k, S, 9 * k); g.font = `900 ${178 * k}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; [...'順風相送'].forEach((c, i) => g.fillText(c, cx + (i - 1.5) * 330 * k, ny + 6 * k));
    planks(g, S, bottom, 172 * k, 'rgba(50,26,12,.3)'); weather(g, S, S, 21, 0.3);
  });
}
/** The bow board: green brow with clouds, a flaming pearl on red, wave scales on white. */
export function bowBoard(size = 1024) {
  return canvas(size, size, (g) => { const S = size, k = S / 1024; g.scale(k, k); g.fillStyle = '#efe8d6'; g.fillRect(0, 0, 1024, 1024); waves(g, 0, 1024, 830, 5, 56, ['#2f7a72', '#e8efe4']);
    g.fillStyle = INKS.red; g.beginPath(); g.moveTo(0, 0); g.lineTo(1024, 0); g.lineTo(1024, 560); g.quadraticCurveTo(512, 860, 0, 560); g.fill(); g.strokeStyle = INKS.gold; g.lineWidth = 14; g.beginPath(); g.moveTo(0, 560); g.quadraticCurveTo(512, 860, 1024, 560); g.stroke();
    g.fillStyle = '#28664f'; g.beginPath(); g.moveTo(0, 0); g.lineTo(1024, 0); g.lineTo(1024, 300); g.quadraticCurveTo(512, 440, 0, 300); g.fill(); g.strokeStyle = INKS.white; g.lineWidth = 12; g.beginPath(); g.moveTo(0, 306); g.quadraticCurveTo(512, 446, 1024, 306); g.stroke();
    cloud(g, 312, 190, 0.86, false, INKS.white); cloud(g, 712, 190, 0.86, true, INKS.white);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.save(); g.translate(512, 540); g.rotate(a); g.beginPath(); g.moveTo(84, -26); g.quadraticCurveTo(128, -26, 150, 8); g.quadraticCurveTo(116, 4, 84, 26); g.fillStyle = INKS.gold; g.fill(); g.restore(); } g.fillStyle = INKS.gold; g.beginPath(); g.arc(512, 540, 92, 0, TAU); g.fill(); g.fillStyle = INKS.white; g.beginPath(); g.arc(512, 540, 74, 0, TAU); g.fill(); g.fillStyle = INKS.green; g.beginPath(); g.arc(512, 540, 74, -Math.PI / 2, Math.PI / 2); g.arc(512, 577, 37, Math.PI / 2, -Math.PI / 2, true); g.arc(512, 503, 37, Math.PI / 2, -Math.PI / 2); g.fill(); // pearl with a two-comma swirl
    g.setTransform(1, 0, 0, 1, 0, 0); planks(g, S, S, 96 * k, 'rgba(40,20,10,.38)'); weather(g, S, S, 8, 0.34); });
}
/** Pennant: red field, gold cloud line, white border. u runs from hoist to tail. */
export const pennant = () => canvas(1024, 192, (g, w, h) => { g.fillStyle = '#b22d20'; g.fillRect(0, 0, w, h); g.fillStyle = '#f0e6cf'; g.fillRect(0, 0, w, 16); g.fillRect(0, h - 16, w, 16); g.strokeStyle = '#e6b24a'; g.lineWidth = 9; g.beginPath(); for (let x = 0; x <= w; x += 6) g.lineTo(x, h / 2 + Math.sin(x / 34) * 26 * (1 - x / w * 0.5)); g.stroke(); g.fillStyle = '#e6b24a'; g.beginPath(); g.arc(70, h / 2, 40, 0, TAU); g.fill(); g.fillStyle = '#b22d20'; g.beginPath(); g.arc(70, h / 2, 26, 0, TAU); g.fill(); });
/** Red paper with brush writing, one character per row. */
export const couplet = (text, { gold = false } = {}) => canvas(128, 128 * text.length, (g, w, h) => { g.fillStyle = '#b8281c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e0a83a'; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = gold ? '#eec05a' : '#1c1210'; g.font = `900 92px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; [...text].forEach((c, i) => g.fillText(c, w / 2, 128 * (i + 0.5) + 4)); });
export const plaque = () => canvas(1024, 256, (g, w, h) => { g.fillStyle = '#d8ab55'; g.fillRect(0, 0, w, h); g.strokeStyle = g.fillStyle = '#3a2610'; g.lineWidth = 5; g.strokeRect(20, 20, w - 40, h - 40); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 104px ${FONT}`; g.fillText('戎 克 船', w / 2, 100); g.font = `600 42px ${FONT}`; g.fillText('臺灣海峽　十九世紀　三桅', w / 2, 194); });
