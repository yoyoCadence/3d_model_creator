// Everything printed on the cabinet: side panels, marquee, bezel, control panel, front, cards. Drawn once in millimetres with the pen of
// ink.js; sheet.js prints it on the drawings and model.js on canvases, so the sheet and the model cannot disagree.
// One picture tells the game: the keeper's lamp, its beam, the fog monster that hates it, the boats that need it.
import { INK, circle, rect, smooth, wedge, curl, sea, rounded } from './ink.js';
const { navy, teal, over, cream, yellow, red } = INK, TAU = Math.PI * 2;
const star = (b, x, y, r, c = cream) => b.fill([[0, r], [r * 0.22, r * 0.22], [r, 0], [r * 0.22, -r * 0.22], [0, -r], [-r * 0.22, -r * 0.22], [-r, 0], [-r * 0.22, r * 0.22]].map(([p, q]) => [x + p, y + q]), c);

// ---------------------------------------------------------------- the cast
/** Lighthouse: lamp at (0, 0), tower going down h, half widths a (top) and b (foot). */
export function lighthouse(b, h, a = 44, w = 86, { line = 6 } = {}) {
  const at = (y) => a + (w - a) * ((-62 - y) / (h - 62)) ** 1.25, tower = [...Array.from({ length: 13 }, (_, i) => { const y = -62 - (h - 62) * i / 12; return [-at(y), y]; }), ...Array.from({ length: 13 }, (_, i) => { const y = -h + (h - 62) * i / 12; return [at(y), y]; })];
  b.fill(tower, cream);
  b.clip(tower, () => {
    const step = (h - 62) / 4.6; for (let i = 0; i < 3; i++) { const y = -62 - step * (0.62 + i * 1.5); b.fill([[-w, y + 16], [w, y - 16], [w, y - 16 - step * 0.72], [-w, y + 16 - step * 0.72]], red); }
    for (let i = 0; i < 46; i++) { const y = -62 - (h - 62) * i / 45, x = at(y); b.line([[-x, y], [-x * (0.38 + 0.12 * (i % 2)), y]], navy, (h - 62) / 45 * 0.62); } // shade as a line screen, the way a print shop does it
    for (const [x, y, s] of [[14, -62 - step * 0.36, 1], [8, -62 - step * 1.86, 1.1], [16, -62 - step * 3.36, 1.2]]) { b.fill([...rect(x - 8 * s, y - 13 * s, x + 8 * s, y + 8 * s).slice(0, 2), ...circle(x, y + 8 * s, 8 * s, 8 * s, 12).slice(0, 7)], navy); b.fill(rect(x - 4 * s, y - 9 * s, x + 4 * s, y + 6 * s), yellow); }
    b.fill([[-18, -h], [-18, -h + 46], ...circle(0, -h + 46, 18, 18, 24).slice(0, 13).reverse(), [18, -h]], navy);
  });
  b.line(tower, navy, line, true);
  b.fill([[-a - 26, -50], [a + 26, -50], [a + 18, -64], [a + 2, -76], [-a - 2, -76], [-a - 18, -64]], navy); b.line([[-a - 24, -30], [a + 24, -30]], navy, 5); for (let i = 0; i <= 8; i++) { const x = (-1 + i / 4) * (a + 22); b.line([[x, -50], [x, -30]], navy, 3.4); }
  b.fill(rect(-a + 10, -50, a - 10, 40), yellow, line); b.fill(circle(0, -2, 24), cream); for (const x of [-0.36, 0.36]) b.line([[x * a, -50], [x * a, 40]], navy, 4);
  b.fill([[-a - 6, 38], [a + 6, 38], [a * 0.86, 62], [a * 0.42, 84], [9, 94], [9, 104], [-9, 104], [-9, 94], [-a * 0.42, 84], [-a * 0.86, 62]], red, line); b.fill(circle(0, 112, 11), yellow, line * 0.8); b.line([[0, 122], [0, 152]], navy, 5);
}

/** The fog monster: a bank of cloud with a face. Colours are given, so that the part caught in the beam can be printed in other inks. */
export function monster(b, { body = teal, shade = over, line = navy, eye = cream, iris = red, tooth = cream } = {}, arms = true) {
  const lobes = [[-196, -40, 86], [-176, 78, 92], [-84, 142, 92], [32, 150, 88], [136, 92, 82], [168, -14, 74]];
  if (arms) for (const p of [smooth([[-214, -70], [-262, -190], [-226, -318], [-176, -384], [-136, -362]]), smooth([[172, -40], [206, -128], [176, -212], [118, -232]])]) { b.line(p, line, 92); b.line(p, body, 78); b.line(p.map(([x, y]) => [x - 13, y - 9]), shade, 26); }
  for (const [x, y, r] of lobes) b.fill(circle(x, y, r + 7), line);
  const jaw = smooth([[-214, 20], [-206, -84], [-128, -158], [-6, -172], [104, -146], [170, -74], [178, 20], [60, 120], [-110, 110]], true); b.fill(jaw, line, 14, line);
  for (const [x, y, r] of lobes) b.fill(circle(x, y, r), body); b.fill(jaw, body);
  for (const [x, y, r, t, a, d] of [[-196, -34, 62, 1.6, 2.6, -1], [-172, 84, 68, 1.7, 1.9, -1], [-80, 150, 68, 1.6, 1.2, 1], [38, 156, 64, 1.6, 1.4, -1], [140, 98, 58, 1.6, 0.5, 1]]) { b.line(curl(x + 5, y - 7, r, t, a, d), shade, 15); b.line(curl(x, y, r, t, a, d), line, 7.5); }
  // the mouth is wide open and roaring at the lamp below it
  const mouth = smooth([[-132, -44], [-60, -22], [30, -18], [112, -34], [104, -88], [44, -130], [-52, -136], [-118, -98]], true); b.fill(mouth, line, 9, line);
  b.clip(mouth, () => { b.fill(smooth([[-70, -140], [-40, -98], [10, -92], [52, -110], [70, -146]], true), iris); for (let i = 0; i < 7; i++) { const x = -124 + i * 36; b.fill([[x, -8], [x + 34, -8], [x + 19 + (i % 2) * 3, -58 + (i % 3) * 6]], tooth); } for (let i = 0; i < 5; i++) { const x = -96 + i * 38; b.fill([[x, -150], [x + 30, -150], [x + 15, -112 + (i % 2) * 7]], tooth); } });
  for (const [x, y, s] of [[-84, 46, 1], [58, 52, -1]]) b.local({ p: [x, y], s: [s, 1], rot: 0 }, () => { const e = smooth([[-58, 24], [-34, -20], [12, -30], [54, -6], [44, 12], [0, 14]], true); b.fill(e, line, 20, line); b.fill(e, eye); b.clip(e, () => { b.fill(circle(8, -8, 19), iris); b.fill(circle(9, -8, 7.5, 13), line); }); b.line([[-72, 46], [58, 12]], line, 17); });
}
/** Claw coming out of the end of an arm at (0, 0), fingers towards -y. */
function claw(b, c = {}) { const { body = teal, line = navy, tooth = cream } = c; for (const [x, a] of [[-34, -20], [0, 0], [34, 20]]) b.local({ p: [x * 0.5, 0], rot: a }, () => { b.line([[0, 6], [0, -40]], line, 40); b.fill([[-15, -46], [15, -46], [0, -92]], line, 12, line); b.line([[0, 6], [0, -40]], body, 27); b.fill([[-13, -46], [13, -46], [0, -88]], tooth); }); }

/** Fishing boat about 150 long, waterline at y = 0, bow to +x. */
export function boat(b, { line = 6 } = {}) {
  b.line([[-20, 60], [-20, 142]], navy, 13); b.line([[-20, 60], [-20, 142]], cream, 5); b.fill([[-17, 142], [-17, 112], [-68, 126]], yellow, line * 0.8); b.line([[-18, 138], [70, 62]], cream, 2.6);
  b.fill(rect(-50, 34, 16, 82), cream, line); b.fill([[-60, 82], [28, 82], [22, 96], [-54, 96]], red, line); b.fill(rect(-38, 52, -18, 72), navy); b.fill(rect(-10, 52, 8, 72), navy); b.fill(rect(-34, 56, -22, 68), yellow);
  const hull = smooth([[-86, 46], [-60, 38], [10, 36], [60, 46], [96, 66], [84, 24], [58, -12], [-62, -12], [-82, 14]], true, 5); b.fill(hull, red, line); b.clip(hull, () => { b.fill([[-100, 30], [20, 26], [70, 38], [110, 62], [110, 46], [70, 24], [20, 13], [-100, 16]], cream); b.fill(rect(-100, -30, 100, 2), navy); }); b.line(hull, navy, line, true); b.fill(circle(50, 74, 7), yellow, line * 0.6);
}
/** A row of waves with foam: body from the crest line down to y1. */
function waves(b, x0, x1, y, y1, len, amp, phase, body, { foam = cream, vein = null } = {}) {
  const c = sea(x0, x1, y, len, amp, phase); b.fill([...c, [x1 + len, y1], [x0 - len, y1]], body);
  if (vein) for (const [d, t, a] of [[amp * 1.15, 0.1, 0.72], [amp * 2.1, 0.19, 0.48]]) b.line(sea(x0, x1, y - d, len, amp * a, phase + t, 0.7), vein, amp * 0.17);
  if (foam) { b.line(c.map(([x, z]) => [x, z - amp * 0.16]), foam, amp * 0.36); const n = Math.round((x1 - x0) / len) + 2; for (let i = -1; i < n; i++) { const x = x0 + (i - phase) * len + len / 2; for (const [p, q, r] of [[-0.12, 0.5, 0.1], [-0.2, 0.24, 0.07], [0.13, 0.4, 0.06]]) b.fill(circle(x + p * len, y + amp * q + amp * 0.12, amp * r * 1.35, undefined, 12), foam); } }
}

// ---------------------------------------------------------------- side panel, in (z, y): the front of the cabinet is to the right
/** name: false leaves the logo out: it is its own decal on the model, because the picture is mirrored on the far side and lettering is not. */
export function sideArt(b, D, { name = true } = {}) {
  const A = D.art, out = rounded(D.side), [lx, ly] = A.lamp, inks = { body: cream, shade: yellow, line: red, eye: cream, iris: navy, tooth: cream };
  b.fill(rect(-420, 0, 420, 1770), navy);
  // sky: long rounded bars of fog, a moon ring
  for (const [x0, x1, y, t, c] of [[-420, -250, 1330, 26, over], [-420, -300, 1284, 14, over], [-420, -268, 1000, 30, over], [-420, -300, 950, 16, over], [-420, -230, 900, 12, over], [120, 420, 1130, 26, over], [150, 420, 1086, 14, over], [96, 420, 1010, 18, over], [70, 300, 760, 22, over], [120, 300, 720, 12, over], [-420, -260, 640, 20, over]]) b.line([[x0, y], [x1, y]], c, t);
  for (const [x, y, r] of [[-338, 1408, 13], [-300, 1190, 9], [150, 1230, 12], [200, 1180, 7], [-352, 1110, 8], [210, 905, 11], [-226, 760, 9], [268, 850, 7], [120, 900, 6], [-350, 800, 11], [330, 905, 7]]) star(b, x, y, r);
  const light = wedge(lx, ly, A.beam, 9.5, 30, 900), face = (inkset) => { b.local({ p: A.monster, s: A.size, rot: -7 }, () => monster(b, inkset)); };
  face(); b.local({ p: [lx - 178, ly + 44], rot: 74, s: 0.98 }, () => claw(b));
  // the beam, and what it catches: the same drawing printed in other inks
  b.fill(light, yellow); b.fill(wedge(lx, ly, A.beam, 4.2, 30, 900), cream); b.clip(light, () => face(inks)); b.line([light[0], light[1]], navy, 5); b.line([light[3], light[2]], navy, 5);
  b.fill(circle(lx, ly, 92), over); b.fill(circle(lx, ly, 74), yellow, 6);
  // the sea behind the rock
  waves(b, -420, 420, 470, 0, 176, 44, 0.2, over, { foam: teal, vein: null });
  b.local({ p: [168, 470], rot: 9, s: 1.0 }, () => boat(b));
  waves(b, -420, 420, 408, 0, 206, 52, 0.62, teal, { vein: over });
  b.local({ p: [lx, ly] }, () => lighthouse(b, 700));
  const rock = [[-250, 250], [-236, 380], [-196, 402], [-176, 470], [-128, 486], [-96, 520], [-30, 512], [18, 494], [36, 440], [74, 420], [96, 340], [120, 250]]; b.fill(rock, navy, 8, navy);
  for (const f of [[[-228, 372], [-196, 396], [-190, 330]], [[-168, 462], [-130, 478], [-140, 400], [-172, 380]], [[-94, 508], [-34, 500], [-52, 430], [-104, 420]], [[14, 484], [28, 436], [-10, 410]], [[66, 412], [84, 344], [44, 360]]]) b.fill(f, over);
  waves(b, -420, 420, 318, 0, 240, 58, 0.15, navy, { vein: teal });
  waves(b, -420, 420, 214, 0, 206, 40, 0.52, red, { foam: cream });
  b.fill(rect(-420, 0, 420, 176), red);
  // the name, on a red foot
  if (name) b.local({ p: A.title }, () => nameArt(b));
  inset(b, out, 15, 5, cream);
}
export const nameArt = (b) => title(b, '守燈人', 0, 0, 118, { sub: 'LAMPKEEPER' });
/** A thin line running round an outline at a distance, by printing a wide line and covering it again. */
function inset(b, out, d, w, c, cover = navy) { b.line(out, c, 2 * (d + w), true); b.line(out, cover, 2 * d, true); }

/** The logo: outline, thrown shadow, split face. */
export function title(b, str, x, y, h, { sub = null, align = 'center', slant = 0.1, face = yellow, rim = navy, drop = navy, cut = true } = {}) {
  const o = { slant, align }, k = h / 100;
  for (let i = 9; i >= 0; i--) b.word(str, x + i * 0.95 * k, y - i * 0.95 * k, h, drop, { ...o, fat: 9 * k });
  b.word(str, x, y, h, rim, { ...o, fat: 9 * k }); b.word(str, x, y, h, face, o);
  if (cut) b.clip(rect(x - 900, y + h * 0.5, x + 900, y + h * 1.3), () => b.word(str, x, y, h, cream, o));
  if (sub) { const s = h * 0.3; for (let i = 4; i >= 0; i--) b.word(sub, x + i * k, y - s * 1.62 - i * k, s, drop, { slant, latin: 17, fat: 6 * k }); b.word(sub, x, y - s * 1.62, s, cream, { slant, latin: 17 }); }
}

// ---------------------------------------------------------------- marquee, centred on (0, 0)
export function marqueeArt(b, W, H) {
  const x = -W / 2, y = -H / 2; b.fill(rect(x, y, -x, -y), navy);
  for (const [x0, x1, v, t] of [[60, 330, 62, 9], [150, 330, 44, 5], [-330, -190, 70, 7], [-60, 60, 78, 5]]) b.line([[x0, v], [x1, v]], over, t);
  const L = [x + 62, 14]; b.local({ p: [W / 2 - 62, 8], s: [0.46, 0.46], rot: -4 }, () => monster(b, {}, false));
  const beam = wedge(...L, -1, 12.5, 14, 700); b.fill(wedge(...L, -1, 16, 14, 700), over); b.fill(beam, yellow); b.fill(wedge(...L, -1, 5, 14, 700), cream); b.clip(beam, () => b.local({ p: [W / 2 - 62, 8], s: [0.46, 0.46], rot: -4 }, () => monster(b, { body: cream, shade: yellow, line: red, iris: navy, tooth: cream }, false)));
  for (const [a, c, r] of [[-150, 66, 5], [-95, 76, 3.4], [30, 74, 4], [118, 72, 3]]) star(b, a, c, r);
  waves(b, x, -x, y + 40, y - 20, 74, 15, 0.3, teal, { vein: over }); b.fill(circle(...L, 38), over); b.fill(circle(...L, 30), yellow, 3);
  b.local({ p: L, s: 0.34 }, () => lighthouse(b, 330, 44, 74, { line: 8 })); waves(b, x, -x, y + 20, y - 20, 62, 12, 0.7, red, {});
  title(b, '守燈人', -8, -30, 100, { rim: navy, drop: red }); b.word('LAMPKEEPER', -10, -66, 20, navy, { latin: 18, slant: 0.1, fat: 9 }); b.word('LAMPKEEPER', -10, -66, 20, cream, { latin: 18, slant: 0.1 });
  inset(b, rect(x, y, -x, -y), 3, 2.4, cream);
}

// ---------------------------------------------------------------- bezel behind the glass, centred on the picture
/** The monster's hands hold the screen from above, the sea closes it below; everything else stays dark so that the picture glows. */
export function bezelArt(b, D) {
  const [w, h, r] = D.crt.open, X = D.inner / 2, Y = D.bezel.half, hole = rounded([[-w / 2, -h / 2, r], [w / 2, -h / 2, r], [w / 2, h / 2, r], [-w / 2, h / 2, r]]);
  b.fill(rect(-X, -Y, X, Y), navy); for (const [x0, x1, y, t] of [[-300, -214, 60, 12], [-300, -236, 38, 7], [214, 300, 96, 12], [240, 300, 74, 7], [-300, -230, -96, 9], [226, 300, -70, 9]]) b.line([[x0, y], [x1, y]], over, t);
  for (const [x, y, q] of [[-246, 6, 6], [252, 30, 6], [-210, -60, 4], [214, -20, 4], [-268, 108, 4], [268, 140, 4], [-206, 40, 3], [262, -110, 5]]) star(b, x, y, q);
  for (const k of [-1, 1]) b.local({ p: [k * 232, 246], s: [k, 1] }, () => { b.line(smooth([[90, 60], [40, 20], [2, -44]]), navy, 78); b.line(smooth([[90, 60], [40, 20], [2, -44]]), teal, 66); b.line(smooth([[82, 44], [30, 4], [0, -36]]), over, 20); b.line(curl(16, -8, 20, 1.4, 1, 1), navy, 5); b.local({ p: [-6, -46], rot: -58, s: 0.72 }, () => claw(b)); });
  waves(b, -X, X, -Y + 38, -Y - 10, 98, 16, 0.25, teal, { vein: over }); waves(b, -X, X, -Y + 12, -Y - 20, 80, 13, 0.6, red, {});
  b.fill(hole, navy); b.line(hole, navy, 2 * 11, true); b.line(hole, yellow, 2 * 8, true); b.line(hole, navy, 2 * 5, true);
}
// ---------------------------------------------------------------- control panel, unrolled: deck y -half…half, then the lip below it
export function panelArt(b, D) {
  const P = D.deck, X = D.inner / 2, [sx, sy] = P.stick, low = -P.half - P.lip; b.fill(rect(-X, low, X, P.half), navy);
  for (const [x0, x1, y, t] of [[-300, -236, 58, 8], [-300, -250, 44, 5], [250, 300, 64, 8], [-90, -46, 12, 6]]) b.line([[x0, y], [x1, y]], over, t);
  b.fill(wedge(sx, sy, 0.6, 11.5, 30, 700), yellow); b.fill(wedge(sx, sy, 0.6, 4, 30, 700), cream); // the stick is the lamp, the buttons stand in its light
  b.fill(circle(sx, sy, 52), over); b.fill(circle(sx, sy, 44), navy); b.line(circle(sx, sy, 48), cream, 2, true);
  for (const k of [-1, 1]) b.local({ p: [sx + k * 70, sy], s: [k, 1] }, () => { b.fill([[-8, 12], [12, 0], [-8, -12]], k < 0 ? yellow : red, 2.4); });
  for (const [k, y] of [[1, 62], [-1, -62]]) b.local({ p: [sx, sy + y], s: [1, k] }, () => b.fill([[-8, -5], [8, -5], [0, 8]], cream));
  const tag = (t, x, y, h) => { const w = ([...t].reduce((n, c) => n + (c > '~' ? 1 : 0.56), 0) * h) / 2 + h * 0.5; b.fill(rounded([[-w, -h * 0.36, h * 0.6], [w, -h * 0.36, h * 0.6], [w, h * 1.08, h * 0.6], [-w, h * 1.08, h * 0.6]].map(([a, c, r]) => [x + a, y + c, r])), navy); b.text(t, x, y, h, cream); };
  P.buttons.forEach(([x, y]) => { b.fill(circle(x, y, 21.5), navy); }); P.start.forEach(([x, y]) => b.fill(circle(x, y, 17), over));
  [['強光', 0], ['霧笛', 1], ['照明彈', 2]].forEach(([t, i]) => tag(t, P.buttons[i][0], -P.half + 6, 12.5));
  P.start.forEach(([x, y], i) => tag(`${i + 1}P 開始`, x, y - 29, 9.5));
  waves(b, -X, X, -P.half - P.lip * 0.52, low - 20, 64, 10, 0.3, red, {}); inset(b, rect(-X, -P.half - 6, X, P.half), 3, 1.6, cream);
}
// ---------------------------------------------------------------- lower front, y as on the cabinet: the sea of the side panels runs round the corner
export function frontArt(b, D) {
  const X = D.inner / 2; b.fill(rect(-X, 0, X, 820), navy); for (const [x0, x1, y, t] of [[-300, -206, 640, 20], [-300, -240, 600, 11], [210, 300, 560, 20], [240, 300, 520, 11], [-300, -220, 420, 13]]) b.line([[x0, y], [x1, y]], over, t);
  for (const [x, y, r] of [[-226, 700, 9], [232, 690, 7], [-262, 520, 7], [226, 450, 9], [200, 740, 5], [-180, 748, 5]]) star(b, x, y, r);
  waves(b, -X, X, 408 - 90, 0, 206, 48, 0.12, teal, { vein: over }); waves(b, -X, X, 318 - 70, 0, 220, 48, 0.55, navy, { vein: teal }); waves(b, -X, X, 214 - 30, 0, 206, 36, 0.52, red, {}); b.fill(rect(-X, 0, X, 140), red);
}
// ---------------------------------------------------------------- printed cards, all centred
export function howCard(b, w, h) {
  b.fill(rect(-w / 2, -h / 2, w / 2, h / 2), cream); b.fill(rect(-w / 2, h / 2 - 20, w / 2, h / 2), red); b.text('玩　法', 0, h / 2 - 14.6, 12.5, cream);
  [['1', '投代幣，按開始'], ['2', '搖桿轉動燈光'], ['3', '船照到光才會繞開暗礁'], ['4', '霧怪怕光，照到牠散掉'], ['5', '沉三艘船就結束']].forEach(([k, t], i) => { const y = h / 2 - 34 - i * 18.6; b.fill(circle(-w / 2 + 11, y + 2.4, 5.6), navy); b.text(k, -w / 2 + 11, y - 0.6, 8.6, cream); const l = t.length > 8 ? [t.slice(0, 7), t.slice(7)] : [t]; l.forEach((q, j) => b.text(q, -w / 2 + 20, y + (l.length > 1 ? 5.4 - j * 9 : 0), 8, navy, { align: 'left', weight: 700 })); });
  b.line(rect(-w / 2 + 1.6, -h / 2 + 1.6, w / 2 - 1.6, h / 2 - 1.6), navy, 1, true);
}
export function scoreCard(b, w, h) {
  b.fill(rect(-w / 2, -h / 2, w / 2, h / 2), cream); b.fill(rect(-w / 2, h / 2 - 20, w / 2, h / 2), teal); b.text('得　分', 0, h / 2 - 14.6, 12.5, cream);
  const row = (y, t, draw) => { b.local({ p: [-w / 2 + 25, y], s: 1 }, draw); b.text(t, w / 2 - 8, y - 4, 14, navy, { align: 'right' }); }, y = h / 2;
  row(y - 38, '100', () => b.local({ p: [2, -7], s: 0.17 }, () => boat(b, { line: 5 }))); row(y - 66, '50', () => b.local({ p: [0, 0], s: 0.066 }, () => monster(b, {}, false)));
  row(y - 94, '30', () => { b.fill(rect(-7, -9, 7, 9), red, 1.6); b.line([[-7, 3], [7, 3]], navy, 1.6); b.line([[-7, -4], [7, -4]], navy, 1.6); }); b.text('連續進港最多 ×5', 0, -h / 2 + 7, 8, navy, { weight: 700 }); b.line(rect(-w / 2 + 1.6, -h / 2 + 1.6, w / 2 - 1.6, h / 2 - 1.6), navy, 1, true);
}
export function pricePlate(b, w, h) { b.fill(rect(-w / 2, -h / 2, w / 2, h / 2), cream); b.fill(circle(0, h * 0.16, h * 0.27), red); b.text('1', 0, h * 0.03, h * 0.4, cream); b.text('每局一枚', 0, -h * 0.33, h * 0.15, navy); b.line(rect(-w / 2 + 1, -h / 2 + 1, w / 2 - 1, h / 2 - 1), navy, 0.8, true); }
/** A still for the drawing: what the picture tube shows. The real thing is game.js. */
export function stillArt(b, w, h) {
  b.fill(rect(-w / 2, -h / 2, w / 2, h / 2), '#0a1230'); const L = [0, -h * 0.27]; b.clip(rect(-w / 2, -h / 2, w / 2, h / 2), () => { b.fill(wedge(...L, 62, 11, 10, 330), teal); b.local({ p: [w * 0.2, h * 0.12], s: 0.42 }, () => boat(b)); b.local({ p: [-w * 0.24, h * 0.2], s: 0.5 }, () => boat(b)); b.local({ p: [-w * 0.2, -h * 0.02], s: 0.13 }, () => monster(b, {}, false)); b.local({ p: L, s: 0.3 }, () => lighthouse(b, 290, 44, 74, { line: 8 })); waves(b, -w / 2, w / 2, -h * 0.44, -h, 70, 10, 0.2, over, {}); });
  b.text('0004350', -w * 0.24, h * 0.43, 20, cream); b.text('0012000', w * 0.24, h * 0.43, 20, yellow);
}
