// The printing on the tin. Every sheet is drawn unrolled, the way the plate was printed before pressing; pin() puts a drawing at (s, y) in mm on the form.
import * as K from '../../kit/index.js';
const FONT = '"Noto Sans TC","Noto Sans CJK TC","PingFang TC","Microsoft JhengHei",sans-serif', SLAB = 'Rockwell, "Roboto Slab", Georgia, "Noto Serif", serif';
export const INK = { teal: '#1f8f89', deep: '#15736f', cream: '#f3e3bd', red: '#cc3421', gold: '#e6ab30', dark: '#1d2a33', tin: '#aeb5b6', blush: '#ee9a80', blue: '#2b5f8c', white: '#fffaf0' };
const T = Math.PI * 2, tex = (w, h, draw) => K.texture(K.canvas(w, h, draw), { color: true, wrap: false });
const text = (g, s, x, y, size, color = INK.dark, { font = FONT, weight = 900, align = 'center' } = {}) => { g.font = `${weight} ${size}px ${font}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, x, y); };
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, T); g.fill(); }, ring = (g, x, y, r, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, T); g.stroke(); };
const rr = (g, x, y, w, h, r, c, line = 0) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (line) { g.strokeStyle = c; g.lineWidth = line; g.stroke(); } else { g.fillStyle = c; g.fill(); } };
const star = (g, x, y, r, c, n = 5) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r * 0.42 : r; g.lineTo(x + q * Math.cos(a), y + q * Math.sin(a)); } g.fill(); };
/** Coarse dots of an old halftone screen, fading towards the edge. */
const dots = (g, x, y, r, c, pitch = 0.62) => { g.fillStyle = c; for (let i = -40; i <= 40; i++) for (let j = -40; j <= 40; j++) { const u = (i + (j % 2) / 2) * pitch, v = j * pitch * 0.87, d = Math.hypot(u, v) / r; if (d < 1) { g.beginPath(); g.arc(x + u, y + v, pitch * 0.5 * (1 - d * 0.62), 0, T); g.fill(); } } };
const arcText = (g, s, R, mid, size, color, inside = false) => { g.font = `900 ${size}px ${FONT}`; const w = [...s].map((c) => g.measureText(c).width + size * 0.12), all = w.reduce((a, b) => a + b, 0), k = inside ? -1 : 1; let a = mid - k * all / 2 / R; [...s].forEach((c, i) => { a += k * w[i] / 2 / R; g.save(); g.rotate(a); g.translate(0, inside ? R : -R); text(g, c, 0, 0, size, color); g.restore(); a += k * w[i] / 2 / R; }); };

/** Plate for one half of a form. draw(g, pin, band): pin(s, y, fn) works in mm round a point, band(y0, y1, colour) is a stripe all the way across. */
function plate(F, base, px, draw, seed = 5) {
  const Q = F.ring(F.tAt(F.rows.reduce((a, r) => (r[1] > a[1] ? r : a))[0])).quarter, W = Math.round(2 * Q * px), H = Math.round(F.len * px);
  return tex(W, H, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, W, H); const Y = (y) => (1 - F.tAt(y)) * H;
    const pin = (s, y, fn) => { const q = F.ring(F.tAt(y)).quarter; g.save(); g.translate((s / q + 1) / 2 * W, Y(y)); g.scale(W / 2 / q, H / F.len); fn(g); g.restore(); }, band = (y0, y1, c) => { g.fillStyle = c; g.fillRect(0, Y(y1), W, Y(y0) - Y(y1)); };
    draw(g, pin, band);
    // wear: bare metal flecks where the sheet was bent, a few hairline scratches, and a warm film of old varnish
    const r = K.rng(seed); for (let i = 0; i < 170; i++) { const low = r() < 0.6, x = low ? r() * W : (r() < 0.5 ? r() ** 3 * 0.02 : 1 - r() ** 3 * 0.02) * W, y = low ? H - r() ** 3 * H * 0.035 : r() * H; g.fillStyle = r() < 0.75 ? 'rgba(196,201,200,.85)' : 'rgba(70,60,48,.55)'; g.beginPath(); g.ellipse(x, y, r.range(1, 6), r.range(0.8, 2.6), r() * 3, 0, T); g.fill(); }
    g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H, a = r() * T, l = r.range(8, 60); g.strokeStyle = `rgba(255,250,235,${r.range(0.06, 0.2)})`; g.lineWidth = r.range(0.6, 1.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    g.fillStyle = 'rgba(214,160,60,.045)'; g.fillRect(0, 0, W, H);
  });
}
/** A dial about 11 mm across: scale, coloured arc, needle, name. */
const dial = (g, name, turn) => { disc(g, 0, 0, 6.3, INK.dark); disc(g, 0, 0, 5.9, INK.gold); disc(g, 0, 0, 5.2, INK.cream); g.lineWidth = 0.9; for (const [a, b, c] of [[-2.5, -1.4, '#5a9b57'], [-1.4, -0.5, INK.gold], [-0.5, 0.35, INK.red]]) { g.strokeStyle = c; g.beginPath(); g.arc(0, 0.4, 4.1, a - 0.5, b - 0.5); g.stroke(); } g.strokeStyle = INK.dark; g.lineWidth = 0.22; for (let i = 0; i <= 8; i++) { const a = -3 + i * 0.356; g.beginPath(); g.moveTo(3.2 * Math.cos(a), 0.4 + 3.2 * Math.sin(a)); g.lineTo(4.6 * Math.cos(a), 0.4 + 4.6 * Math.sin(a)); g.stroke(); } text(g, name, 0, 3, 1.7); g.save(); g.translate(0, 0.4); g.rotate(turn); g.fillStyle = INK.red; g.beginPath(); g.moveTo(-0.45, 0.9); g.lineTo(0, -4); g.lineTo(0.45, 0.9); g.fill(); g.restore(); disc(g, 0, 0.4, 0.75, INK.dark); };

export function bodyFront(F, D) {
  return plate(F, INK.teal, 14, (g, pin, band) => {
    band(50.7, 64.3, INK.dark); band(51.1, 63.9, INK.gold); band(52, 63, INK.cream); band(46.6, 49.6, INK.deep); band(109.6, 110.5, INK.gold); band(111.4, 111.8, INK.gold);
    // belt: the lever's window, the name, chevrons
    pin(-15, 61, (g) => { rr(g, -8.2, -2.5, 16.4, 9.8, 1.4, INK.dark); rr(g, -7.8, -2.1, 7.6, 9, 1, INK.red); rr(g, 0.2, -2.1, 7.6, 9, 1, '#3f8f58'); text(g, '停', -4, 4.4, 3.5, INK.white); text(g, '走', 4, 4.4, 3.5, INK.white); });
    pin(10.5, 57.5, (g) => { text(g, 'TOCK', 0, 0.3, 7.4, INK.gold, { font: SLAB }); text(g, 'TOCK', -0.35, -0.1, 7.4, INK.red, { font: SLAB }); }); pin(27, 57.5, (g) => { disc(g, 0, 0, 4.4, INK.red); text(g, '46', 0, 0.35, 5, INK.white, { font: SLAB }); });
    for (const k of [0, 1, 2, 3, 4]) pin(37 + k * 4, 57.5, (g) => { g.fillStyle = INK.red; g.beginPath(); g.moveTo(-2.4, 4.4); g.lineTo(-0.6, 4.4); g.lineTo(2.4, -4.4); g.lineTo(0.6, -4.4); g.fill(); });
    for (const k of [0, 1, 2, 3, 4, 5]) pin(-31 - k * 4, 57.5, (g) => { g.fillStyle = INK.red; g.beginPath(); g.moveTo(2.4, 4.4); g.lineTo(0.6, 4.4); g.lineTo(-2.4, -4.4); g.lineTo(-0.6, -4.4); g.fill(); });
    // frame printed round the door, dials and lamps beside it
    pin(0, 87.5, (g) => { rr(g, -26, -24.4, 52, 48.8, 7, INK.gold, 0.6); rr(g, -24.6, -23, 49.2, 46, 6, INK.deep); });
    pin(34, 97, (g) => dial(g, '發條', 0.9)); pin(-34, 97, (g) => dial(g, '火花', -0.7));
    for (const s of [-1, 1]) { pin(s * 34, 82, (g) => { rr(g, -5.4, -6, 10.8, 13.4, 2, INK.dark); rr(g, -4.9, -5.5, 9.8, 12.4, 1.7, INK.cream); [[INK.red, -2.9], [INK.gold, 0.7], ['#5a9b57', 4.3]].forEach(([c, y]) => { disc(g, -2.4, y, 1.45, INK.dark); disc(g, -2.4, y, 1.15, c); disc(g, -2.8, y - 0.4, 0.32, INK.white); g.fillStyle = INK.dark; g.fillRect(0, y - 0.7, 3.6, 0.4); g.fillRect(0, y + 0.3, 2.6, 0.4); }); }); pin(s * 34, 70.5, (g) => star(g, 0, 0, 2.6, INK.gold)); }
  });
}
export function bodyBack(F, D) {
  return plate(F, INK.teal, 11, (g, pin, band) => {
    band(50.7, 64.3, INK.dark); band(51.1, 63.9, INK.gold); band(52, 63, INK.cream); band(46.6, 49.6, INK.deep); band(109.6, 110.5, INK.gold); band(111.4, 111.8, INK.gold);
    for (let k = -14; k <= 14; k++) if (Math.abs(k) > 4) pin(k * 4, 57.5, (g) => { g.fillStyle = INK.red; g.beginPath(); g.moveTo(2.4, 4.4); g.lineTo(0.6, 4.4); g.lineTo(-2.4, -4.4); g.lineTo(-0.6, -4.4); g.fill(); });
    pin(0, 57.5, (g) => text(g, '順時針上緊', 0, 0.4, 5.4, INK.red));
    pin(0, D.arbor, (g) => { // which way to turn, printed round the key
      disc(g, 0, 0, 17.4, INK.gold); disc(g, 0, 0, 16.7, INK.cream); ring(g, 0, 0, 9.4, 0.5, INK.gold); for (const o of [0, Math.PI]) { g.save(); g.rotate(o); g.strokeStyle = INK.red; g.lineWidth = 2.4; g.lineCap = 'butt'; g.beginPath(); g.arc(0, 0, 13, -2.7, -0.75); g.stroke(); g.rotate(-0.72); g.fillStyle = INK.red; g.beginPath(); g.moveTo(10.2, -0.6); g.lineTo(15.8, -0.6); g.lineTo(13, 4); g.fill(); g.restore(); } });
    for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) pin(s * 33, 76 + i * 5, (g) => rr(g, -8, -1.1, 16, 2.2, 1.1, INK.dark)); pin(s * 33, 70.4, (g) => star(g, 0, 0, 2, INK.gold)); }
  }, 8);
}
export function door() { // 46 x 43 mm, the window in the middle
  return tex(1012, 946, (g) => {
    g.scale(22, 22); g.fillStyle = INK.cream; g.fillRect(0, 0, 46, 43); rr(g, 1.5, 1.5, 43, 40, 3.8, INK.red, 1.1); rr(g, 2.9, 2.9, 40.2, 37.2, 3, INK.gold, 0.4); g.translate(23, 21.8);
    for (const [x, y] of [[-17.6, -16], [17.6, -16], [-17.6, 14.6], [17.6, 14.6]]) star(g, x, y, 2.5, INK.red); disc(g, 0, 0, 19.2, INK.teal); ring(g, 0, 0, 19.2, 0.4, INK.dark);
    g.fillStyle = 'rgba(214,160,60,.06)'; g.fillRect(-23, -22, 46, 44);
  });
}
export function face(F, D) {
  return plate(F, INK.teal, 15, (g, pin, band) => {
    band(159.8, 160.5, INK.gold); band(121.5, 122.6, INK.gold);
    pin(0, 140.6, (g) => { rr(g, -26, -19.4, 52, 38, 10.2, INK.dark); rr(g, -25.6, -19, 51.2, 37.2, 9.9, INK.gold); rr(g, -24.8, -18.2, 49.6, 35.6, 9.2, INK.cream); });
    for (const s of [-1, 1]) { // brows that tilt up on the outside, freckle bolts, rosy cheeks in halftone
      pin(s * D.eye.x, 156, (g) => { g.scale(s, 1); g.strokeStyle = INK.red; g.lineWidth = 1.9; g.lineCap = 'round'; g.beginPath(); g.moveTo(-6.4, 1.4); g.quadraticCurveTo(-0.4, -2.4, 7.4, 0.6); g.stroke(); });
      pin(s * 20.4, 131, (g) => dots(g, 0, 0, 4.5, INK.red, 0.8));
    }
    pin(0, 135.6, (g) => { disc(g, 0, 0, 1.9, INK.dark); disc(g, 0, 0, 1.55, INK.red); disc(g, -0.5, -0.5, 0.42, INK.white); });
    pin(0, D.mouth.y, (g) => { const w = D.mouth.w / 2 + 0.7; g.fillStyle = INK.dark; g.beginPath(); g.moveTo(-w, -4.4); g.quadraticCurveTo(0, 0.6, w, -4.4); g.quadraticCurveTo(w * 0.8, 6.6, 0, 6.6); g.quadraticCurveTo(-w * 0.8, 6.6, -w, -4.4); g.fill(); });
  }, 11);
}
export const headBack = (F) => plate(F, INK.teal, 9, (g, pin, band) => { band(159.8, 160.5, INK.gold); band(121.5, 122.6, INK.gold); for (let i = 0; i < 5; i++) pin(0, 132 + i * 4.6, (g) => rr(g, -13, -1, 26, 2, 1, INK.dark)); pin(0, 126.4, (g) => text(g, 'TOCK 46', 0, 0, 3.4, INK.gold, { font: SLAB })); }, 14);
export const eye = () => tex(384, 384, (g) => { // looks a little to one side: that is what makes it curious
  g.translate(192, 192); disc(g, 0, 0, 192, INK.white); g.strokeStyle = 'rgba(80,60,40,.16)'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 172, 0, T); g.stroke(); const x = -18, y = -4; disc(g, x, y, 128, INK.dark); disc(g, x, y, 119, INK.teal); g.strokeStyle = INK.deep; g.lineWidth = 5; for (let i = 0; i < 28; i++) { const a = i / 28 * T; g.beginPath(); g.moveTo(x + 84 * Math.cos(a), y + 84 * Math.sin(a)); g.lineTo(x + 112 * Math.cos(a), y + 112 * Math.sin(a)); g.stroke(); } disc(g, x, y, 82, INK.dark); disc(g, x - 38, y - 46, 31, INK.white); disc(g, x + 40, y + 42, 12, INK.white);
});
export const sparkDisc = () => tex(512, 512, (g) => { g.translate(256, 256); disc(g, 0, 0, 256, INK.gold); for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * T / 8); g.fillStyle = i % 2 ? INK.red : INK.blue; g.beginPath(); g.moveTo(50, 0); g.quadraticCurveTo(150, 10, 232, 88); g.arc(0, 0, 246, 0.36, 0.74); g.quadraticCurveTo(110, 90, 38, 30); g.fill(); g.restore(); } ring(g, 0, 0, 250, 12, INK.dark); disc(g, 0, 0, 62, INK.cream); ring(g, 0, 0, 62, 6, INK.dark); });
