// The two picture strips, drawn here: twelve pictures each, the last leads back to the first. g is a 2D canvas; a picture is 100 × 100, y down.
const { PI, sin, cos, abs, max } = Math, TAU = PI * 2, INK = '#2b2320';
const tool = (g) => { const T = {
  fill: (c, line = 1.6) => { g.fillStyle = c; g.fill(); if (line) { g.lineWidth = line; g.strokeStyle = INK; g.stroke(); } },
  oval: (x, y, a, b, c, rot = 0, line) => { g.beginPath(); g.ellipse(x, y, a, b, rot, 0, TAU); T.fill(c, line); },
  poly: (p, c, line) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.lineJoin = 'round'; T.fill(c, line); },
  /** Limb or tail: a thick soft line with an outline. */
  limb: (p, w, c) => { for (const [k, q] of [[w + 3, INK], [w, c]]) { g.beginPath(); g.moveTo(...p[0]); if (p.length === 3) g.quadraticCurveTo(...p[1], ...p[2]); else if (p.length === 4) g.bezierCurveTo(...p[1], ...p[2], ...p[3]); else g.lineTo(...p[1]); g.lineCap = 'round'; g.lineWidth = k; g.strokeStyle = q; g.stroke(); } },
  line: (p, w = 1.6, c = INK) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineWidth = w; g.strokeStyle = c; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); },
}; return T; };
/** A clown keeps three balls in the air. Each ball is thrown from the left hand to the right and back again in twelve pictures. */
export function clown(g, t) {
  const T = tool(g), path = (p) => { p = ((p % 1) + 1) % 1; const half = p < 0.5 ? 0 : 1, q = (p % 0.5) * 2, s = half ? -1 : 1; if (q < 0.3) { const a = q / 0.3; return [50 - s * (25 - 8 * sin(a * PI / 2) ** 2 + 3 * sin(a * PI)), 56 + 5 * sin(a * PI)]; } const a = (q - 0.3) / 0.7; return [50 + s * (-17 + 42 * a), 56 - 47 * 4 * a * (1 - a)]; };
  g.fillStyle = '#f4e6c4'; g.fillRect(0, 0, 100, 100); g.fillStyle = '#c7a66a'; g.fillRect(0, 88, 100, 12); g.fillStyle = '#a8472f'; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(i * 20, 0); g.lineTo(i * 20 + 20, 0); g.lineTo(i * 20 + 10, 9); g.fill(); }
  const hand = (s) => { let best = null; for (let k = 0; k < 3; k++) { const p = (((t + k / 3) % 1) + 1) % 1, h = p < 0.5 ? -1 : 1, q = (p % 0.5) * 2; if (h === s && q < 0.3) best = path(p); } if (best) return [best[0], best[1] + 5]; const u = (((t * 3 + (s > 0 ? 0.5 : 0)) % 1) + 1) % 1; return [50 + s * (21 + 3 * cos(u * TAU)), 61 - 2 * sin(u * TAU)]; }, L = hand(-1), R = hand(1), bob = 1.2 * sin(t * 6 * PI);
  T.limb([[44, 76], [42, 90]], 7, '#2f5f8a'); T.limb([[56, 76], [58, 90]], 7, '#2f5f8a'); T.oval(39, 91.5, 7, 3.6, '#c0392b'); T.oval(61, 91.5, 7, 3.6, '#c0392b');
  T.poly([[38, 54 + bob], [62, 54 + bob], [66, 80], [34, 80]], '#e0a92e'); for (const [x, y] of [[43, 62], [55, 60], [49, 70], [60, 73], [39, 74]]) T.oval(x, y + bob, 2.6, 2.6, '#c0392b', 0, 0); T.limb([[40, 57 + bob], [29, 68], L], 5.6, '#e0a92e'); T.limb([[60, 57 + bob], [71, 68], R], 5.6, '#e0a92e');
  T.oval(38, 42 + bob, 6, 6, '#c8582c'); T.oval(62, 42 + bob, 6, 6, '#c8582c'); T.oval(50, 42 + bob, 11.5, 12, '#f8dcc0'); T.poly([[41, 33 + bob], [59, 33 + bob], [50 + 2 * sin(t * TAU), 17 + bob]], '#2f5f8a'); T.oval(50 + 2 * sin(t * TAU), 17 + bob, 3, 3, '#f4efe2'); const look = 2.2 * sin(t * TAU); T.oval(45.5, 39 + bob, 2.6, 3.2, '#ffffff', 0, 1); T.oval(54.5, 39 + bob, 2.6, 3.2, '#ffffff', 0, 1); T.oval(45.5 + look * 0.5, 37.8 + bob, 1.2, 1.4, INK, 0, 0); T.oval(54.5 + look * 0.5, 37.8 + bob, 1.2, 1.4, INK, 0, 0); T.oval(50, 44 + bob, 3.2, 3, '#d0312d', 0, 1); g.beginPath(); g.arc(50, 45 + bob, 6.5, 0.35, PI - 0.35); g.lineWidth = 2; g.strokeStyle = '#a02622'; g.stroke();
  T.poly([[40, 55 + bob], [50, 59 + bob], [40, 62 + bob]], '#4a8a5a'); T.poly([[60, 55 + bob], [50, 59 + bob], [60, 62 + bob]], '#4a8a5a'); T.oval(L[0], L[1], 4, 3.4, '#f8f4ea'); T.oval(R[0], R[1], 4, 3.4, '#f8f4ea');
  ['#d0312d', '#2f7f8f', '#f2f0e4'].forEach((c, k) => { const [x, y] = path(t + k / 3); T.oval(x, y, 5, 5, c); T.oval(x - 1.6, y - 1.8, 1.2, 0.9, 'rgba(255,255,255,0.75)', 0, 0); });
}
/** A cat jumps over a rolling ball of wool. */
export function cat(g, t) {
  const T = tool(g); g.fillStyle = '#dcebe4'; g.fillRect(0, 0, 100, 100); g.fillStyle = '#b9d3c4'; for (let i = 0; i < 6; i++) g.fillRect(i * 20 + 6, 0, 5, 84); g.fillStyle = '#9b6b43'; g.fillRect(0, 84, 100, 16); g.fillStyle = '#b98455'; g.fillRect(0, 84, 100, 3);
  const up = max(0, sin((t - 0.2) / 0.6 * PI)) * (t > 0.2 && t < 0.8 ? 1 : 0), h = 30 * up, tuck = up, sq = t <= 0.2 ? sin(t / 0.2 * PI) : t >= 0.8 ? sin((t - 0.8) / 0.2 * PI) : 0, y = 66 - h + 5 * sq, tilt = t > 0.2 && t < 0.8 ? 0.42 * cos((t - 0.2) / 0.6 * PI) : 0, bx = 116 - 132 * t, C = '#e08a3c', W = '#fbf3e4';
  // wool, with its thread
  T.line([[bx, 82], [bx + 14, 83], [130, 82]], 1.6, '#b02a3a'); T.oval(bx, 75, 8.5, 8.5, '#d8465a'); g.save(); g.translate(bx, 75); g.rotate(-t * 9); for (const a of [0, 1.05, 2.1]) { g.beginPath(); g.ellipse(0, 0, 8, 3, a, 0, TAU); g.lineWidth = 1.1; g.strokeStyle = '#94202f'; g.stroke(); } g.restore();
  g.fillStyle = 'rgba(60,30,10,0.28)'; g.beginPath(); g.ellipse(48, 87, 26 - 9 * up, 2.8, 0, 0, TAU); g.fill();
  g.save(); g.translate(48, y); g.rotate(-tilt); const wag = 8 * sin(t * TAU), leg = (x, d) => { const f = d * tuck; T.limb([[x, 6], [x + 9 * f, 13 - 4 * tuck - 3 * sq], [x + 15 * f, 19 - 8 * tuck - 5 * sq]], 5, C); T.oval(x + 15 * f + 1.6, 19.6 - 8 * tuck - 5 * sq, 4, 2.4, W); };
  T.limb([[-20, 0], [-33, -4], [-32 - wag * 0.4, -24], [-24 - wag, -30]], 5, C); leg(-14, -1); leg(-8, -1); T.oval(0, 0, 23, 11.5 + 1.5 * sq, C); for (const x of [-12, -5, 2]) T.line([[x, -10.6], [x + 1.5, -4]], 2.6, '#a85a1e'); T.oval(3, 6, 13, 4.6, W, 0, 0); leg(12, 1); leg(17, 1);
  T.poly([[17, -18], [18, -30], [26, -23]], C); T.poly([[29, -23], [37, -30], [38, -18]], C); T.oval(27.5, -13, 13, 11.5, C); T.oval(30, -8, 7, 5, W, 0, 0); const wide = 1 + 0.5 * tuck; T.oval(24, -15, 2.4, 2.7 * wide, '#f6f2c8', 0, 1); T.oval(33, -15, 2.4, 2.7 * wide, '#f6f2c8', 0, 1); T.oval(24.8, -14.6, 1, 2 * wide, INK, 0, 0); T.oval(33.8, -14.6, 1, 2 * wide, INK, 0, 0); T.poly([[28, -10.5], [31, -10.5], [29.5, -8.6]], '#d8465a', 0.8); T.line([[29.5, -8.4], [27.6, -6.4]], 1.1); T.line([[29.5, -8.4], [31.4, -6.4]], 1.1); for (const s of [-1, 1]) for (const d of [-1.6, 1]) T.line([[29.5 + s * 6, -9 + d * 0.5], [29.5 + s * 16, -10 + d * 2.4]], 0.8); g.restore(); void abs;
}
export const NAMES = ['小丑拋三顆球', '貓跳過毛線球'];
/** One strip on a canvas of w × h: picture k has its middle at (k + 0.5) / 12. Drawn the wrong way round, because the reader sees it in a mirror. */
export function strip(g, w, h, which) { const c = w / 12, k = (which ? cat : clown); for (let i = 0; i < 12; i++) { g.save(); g.beginPath(); g.rect(i * c, 0, c, h); g.clip(); g.translate((i + 1) * c, 0); g.scale(-c / 100, h / 100); k(g, i / 12); g.restore(); g.fillStyle = INK; g.fillRect(i * c - 1.2, 0, 2.4, h); } g.fillRect(w - 1.2, 0, 1.2, h); g.lineWidth = 5; g.strokeStyle = '#efe4cc'; g.strokeRect(0, 1, w, h - 2); }
