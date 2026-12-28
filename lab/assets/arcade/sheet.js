// 街機 — three-view sheet. Drawn before the model; model.js reads every number from D, and the printed art comes from the same art.js.
import { defineSheet } from '../../kit/sheet.js';
import { onSheet, rounded, circle, INK } from './ink.js';
import { sideArt, marqueeArt, bezelArt, panelArt, frontArt, howCard, scoreCard, pricePlate, stillArt } from './art.js';

// Three tilted planes carry everything the player sees. A frame is { z, y, tilt }: local x = x, local y runs up the plane, local z sticks out
// of it; tilt = degrees the plane leans back from vertical.
export const D = {
  w: 620, ply: 18, inner: 584,
  // side panel in (z, y, corner radius), from the back foot round the front to the top
  side: [[-400, 14, 10], [296, 14, 10], [296, 764, 60], [398, 868, 30], [398, 948, 26], [262, 1000, 60], [92, 1466, 60], [198, 1541, 26], [224, 1750, 34], [-246, 1750, 46], [-400, 1556, 50]],
  mould: 3.6,                                                                 // how far the T-moulding stands out of the edge
  art: { lamp: [-84, 1190], beam: 70, monster: [-118, 1566], size: 0.95, title: [-52, 104] },
  bezel: { z: 131, y: 1219, tilt: 20, half: 266, card: [92, 128], cards: [[-233, -128], [233, -128]] },
  crt: { w: 336, h: 432, open: [350, 446, 26], glass: [372, 468], R: 1150, apex: -14, rim: 58, neck: 14.5, at: -282, end: -400 },   // 22 inch, standing on its short side; z along its own axis
  deck: { z: 302.6, y: 948, tilt: 76.7, half: 81, lip: 74, stick: [-172, -4], ball: [17.5, 62], buttons: [[78, 22], [136, 33], [194, 29], [78, -34], [136, -23], [194, -27]], start: [[-34, 50], [18, 50]] },
  speaker: { z: 118, y: 1510, tilt: -62, half: 86, w: 200, h: 92 },
  marquee: { z: 200, y: 1642, tilt: -7.1, w: 584, h: 184 },
  front: { z: 280, y0: 32, y1: 776, kick: 128 },
  door: { y: 500, w: 296, h: 346, slot: [62, 112], lock: [0, 6], cup: [62, -96] },   // slots, lock and return cups measured from its middle
  mech: { a: [[258, 594], [186, 570]], b: [[156, 533], [206, 516]], chute: [207, 236, 512, 462], r: 13 },   // ramps in (z, y), in the plane of the slot
  box: { z: [88, 240], x: 118, y: [334, 446], heap: 16.5, out: 170 },
  back: { z: -392, door: [500, 212, 1330], vents: 9 },
  feet: { x: 262, z: [-350, 246], r: 21, h: 14 },
  cord: [[-60, 120, -392], [-60, 96, -418], [-52, 24, -430], [-20, 4, -444], [70, 4, -456], [150, 4, -446], [214, 4, -432]],   // [x, y, z]
};
const RAD = Math.PI / 180, F = (f, v, n = 0) => { const s = Math.sin(f.tilt * RAD), c = Math.cos(f.tilt * RAD); return [f.z - s * v + c * n, f.y + c * v + s * n]; }; // a point of a tilted plane in (z, y)
const out = rounded(D.side), box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], none = { sil: false };

function tubeSide(g, o) { // the hidden picture tube
  const T = { ...D.bezel }, C = D.crt, h = C.glass[1] / 2, P = (v, n) => F(T, v, n + C.apex);
  g.shape([P(-h, -30), P(-h, -C.rim), P(-h * 0.62, -150), P(-60, -240), P(-15, C.at), P(-15, C.end), P(15, C.end), P(15, C.at), P(60, -240), P(h * 0.62, -150), P(h, -C.rim), P(h, -30)], o); g.curve([P(-h, -28), P(-h * 0.5, -8), P(0, 0), P(h * 0.5, -8), P(h, -28)], o);
}
const hidden = { s: INK.cream, w: 1.3, dash: '7 5', ...none };

export default defineSheet({
  id: 'arcade', title: '直立式街機「守燈人」', sub: '1980 年代直立機台的尺寸　·　1750 × 620 × 800 mm　·　22 吋直放映像管　·　遊戲與圖案皆為原創', unit: 'mm', grid: 100, layout: 'tall',
  bounds: { x: [-312, 312], y: [0, 1754], z: [-462, 402] },
  palette: [{ key: 'navy', name: '印刷 夜藍', hex: INK.navy }, { key: 'teal', name: '印刷 霧青', hex: INK.teal }, { key: 'cream', name: '印刷 米白', hex: INK.cream }, { key: 'yellow', name: '印刷 燈黃', hex: INK.yellow }, { key: 'red', name: '印刷 朱紅、T 型飾條', hex: INK.red }, { key: 'metal', name: '投幣門 烤漆鋼板', hex: '#24262b' }, { key: 'steel', name: '不鏽鋼踢板', hex: '#9aa2aa' }, { key: 'ply', name: '夾板內面', hex: '#c69a63' }],
  notes: ['側板輪廓是主角：額頭探出、螢幕後傾 20°、操作台往前伸', '五色平塗，像網版印刷；燈塔的光束切過霧怪的臉', '朱紅飾條沿整條曲線走一圈，正面看是兩道框', '虛線：映像管往後斜插，尾端離後門 10 公分', '投幣口、兩段斜軌、直槽、錢箱在同一個平面上', '搖桿與按鈕在光束裡：搖桿就是燈'],
  views: {
    front(g) {
      const b = onSheet(g), X = D.inner / 2, sq = (f) => Math.cos(f.tilt * RAD), B = D.bezel, K = D.deck, d = D.door, M = D.marquee;
      g.mirror(() => g.rect(D.feet.x - D.feet.r, 0, D.feet.x + D.feet.r, D.feet.h, { f: '#33363c' }, 3));
      g.rect(-310, 14, 310, 1750, { f: 'navy' }, 8); g.mirror(() => g.rect(X, 14, 310, 1750, { f: 'red' }, 6));
      b.clip(box(-X, D.front.y0, X, 776), () => frontArt(b, D)); g.rect(-X, D.front.y0, X, D.front.kick, { f: 'steel', ...none }); for (let i = 0; i < 26; i++) g.line([[-280 + i * 22.4, 60 + (i % 2) * 34], [-272 + i * 22.4, 66 + (i % 2) * 34]], { s: '#6d757d', w: 1.6 });
      // coin door
      g.rect(-d.w / 2 - 14, d.y - d.h / 2 - 14, d.w / 2 + 14, d.y + d.h / 2 + 14, { f: '#17181c', ...none }, 8); g.rect(-d.w / 2, d.y - d.h / 2, d.w / 2, d.y + d.h / 2, { f: 'metal', s: '#5a5f68', ...none }, 5);
      g.mirror(() => { const [x, y] = d.slot, [u, v] = d.cup; g.rect(x - 24, d.y + y - 34, x + 24, d.y + y + 34, { f: '#c3c8ce', ...none }, 5); g.rect(x - 2, d.y + y - 15, x + 2, d.y + y + 15, { f: '#08090b', ...none }); g.rect(x - 15, d.y + 28, x + 15, d.y + 58, { f: 'red', ...none }, 4); g.rect(u - 36, d.y + v - 30, u + 36, d.y + v + 30, { f: '#0b0c0f', s: '#8d939b', ...none }, 6); }); g.circle(0, d.y + d.lock[1], 12, { f: '#c3c8ce', ...none }); g.line([[0, d.y + 1], [0, d.y + 11]], { w: 2 });
      b.local({ p: [0, d.y + 112] }, () => pricePlate(b, 56, 72));
      // control panel: the deck is seen almost edge on, the lip in full
      const deck0 = F(K, -K.half)[1], deck1 = F(K, K.half)[1]; b.local({ p: [0, K.y], s: [1, sq(K)] }, () => b.clip(box(-X, -K.half, X, K.half), () => panelArt(b, D))); b.local({ p: [0, deck0 + K.half + 6], s: [1, 1] }, () => b.clip(box(-X, -K.half - 54, X, -K.half - 2), () => panelArt(b, D))); g.rect(-X, deck0 - 48, X, deck1, { w: 1.2 }); g.rect(-X, 776, X, deck0 - 48, { f: '#0c1022', ...none });
      // screen, glass and cards
      b.local({ p: [0, B.y], s: [1, sq(B)] }, () => { b.clip(box(-X, -B.half, X, B.half), () => bezelArt(b, D)); b.clip(rounded(box(-175, -223, 175, 223).map((p) => [...p, 26])), () => stillArt(b, 344, 440)); b.local({ p: B.cards[0] }, () => howCard(b, ...B.card)); b.local({ p: B.cards[1] }, () => scoreCard(b, ...B.card)); });
      // stick and buttons
      const at = ([x, y], n = 0) => [x, F(K, y, n)[1]], [sx, sy] = at(K.stick), [, by] = at(K.stick, K.ball[1]); g.line([[sx, sy], [sx, by]], { s: '#aab0b6', t: 10 }); g.circle(sx, by, K.ball[0], { f: 'red' });
      K.buttons.forEach((p, i) => { const [x, y] = at(p, 5); g.ellipse(x, y, 16.5, 6, { f: ['red', 'cream', 'teal'][i % 3], ...none }); }); K.start.forEach((p) => { const [x, y] = at(p, 4); g.ellipse(x, y, 13, 5, { f: 'cream', ...none }); });
      // head
      g.rect(-X, 1469, X, 1548, { f: '#0c1022', ...none }); for (let r = 0; r < 4; r++) for (let i = 0; i < 17; i++) g.circle(-88 + i * 11, 1492 + r * 11, 2.6, { f: '#3a4157', s: 'none', ...none });
      b.local({ p: [0, M.y], s: [1, sq(M)] }, () => b.clip(box(-X, -M.h / 2, X, M.h / 2), () => marqueeArt(b, M.w, M.h))); g.rect(-X, 1738, X, 1750, { f: '#3a3d44', ...none }); g.rect(-X, 1540, X, 1552, { f: '#3a3d44', ...none });
      g.dim([-310, 14], [310, 14], '620', -52).dim([312, 0], [312, 1754], '1750', -34).dim([-168, 1400], [168, 1400], '畫面 336 × 432', 22).note([K.stick[0], by], [-352, 1090], '球頭搖桿').note([194, 960], [352, 1040], '六顆按鈕').note([62, 612], [352, 640], '投幣口').note([0, 506], [352, 500], '鎖').note([-250, 80], [-352, 130], '踢板');
    },
    side(g) {
      const b = onSheet(g); g.curve(D.cord.map(([, y, z]) => [z, y]), { s: '#26282d', t: 7 }); for (const z of D.feet.z) g.rect(z - D.feet.r, 0, z + D.feet.r, D.feet.h, { f: '#33363c' }, 3);
      const K = D.deck, [z0, y0] = F(K, K.stick[1]), [z1, y1] = F(K, K.stick[1], K.ball[1]); g.line([[z0, y0], [z1, y1]], { s: '#aab0b6', t: 10 }); g.circle(z1, y1, K.ball[0], { f: 'red' });
      g.shape(out, { f: 'navy' }); b.clip(out, () => sideArt(b, D)); g.line([...out.slice(9), ...out.slice(0, 1)], { s: 'red', t: 2 * D.mould });
      tubeSide(g, hidden); for (const r of [D.mech.a, D.mech.b]) g.line(r, { ...hidden, w: 2.4 }); const [c0, c1, c2, c3] = D.mech.chute; for (const z of [c0, c1]) g.line([[z, c2], [z, c3]], hidden); g.shape(box(D.box.z[0], D.box.y[0], D.box.z[1], D.box.y[1]), hidden); g.circle(272, D.door.y + D.door.slot[1], 13, hidden);
      g.dim([-400, 14], [398, 14], '798', -52).dim(F(D.bezel, -D.bezel.half, 40), F(D.bezel, D.bezel.half, 40), '螢幕後傾 20°', -74).note(F(D.bezel, 0, -330), [-440, 1150], '22 吋映像管').note([150, 390], [430, 400], '錢箱').note([190, 552], [430, 552], '兩段斜軌').note([-396, 1640 - 110], [-430, 1640], '上緣斜切散熱');
    },
    top(g) {
      const b = onSheet(g), X = D.inner / 2; g.curve(D.cord.map(([x, , z]) => [x, -z]), { s: '#26282d', t: 7 });
      g.rect(-310, -398, 310, 400, { f: 'navy' }, 8); g.mirror(() => g.rect(X, -398, 310, 400, { f: 'red' }, 6));
      g.rect(-X, -224, X, 246, { f: '#1b2036', ...none }); g.rect(-X, 246, X, 392, { f: '#2a3150', ...none }); for (let i = 0; i < 12; i++) g.rect(-170, 262 + i * 9.6, 170, 266 + i * 9.6, { f: '#0a0d1a', s: 'none', ...none }, 2);
      const K = D.deck, s = Math.sin(K.tilt * RAD); b.local({ p: [0, -K.z], s: [1, s] }, () => b.clip(box(-X, -K.half, X, K.half), () => panelArt(b, D))); g.rect(-X, -388, X, -224, { w: 1.2 });
      const [zb] = F(K, K.stick[1], K.ball[1]); g.circle(K.stick[0], -zb, K.ball[0], { f: 'red', ...none }); K.buttons.forEach(([x, y], i) => { const v = -F(K, y)[0]; g.circle(x, v, 16.5, { f: '#1a1c22', ...none }); g.circle(x, v, 12, { f: ['red', 'cream', 'teal'][i % 3], ...none }); }); K.start.forEach(([x, y]) => { const v = -F(K, y)[0]; g.circle(x, v, 13.5, { f: '#1a1c22', ...none }); g.circle(x, v, 10, { f: 'cream', ...none }); });
      g.dim([-310, 400], [310, 400], '620', 28).note([0, 310], [345, 300], '散熱孔').note([194, -330], [345, -330], '操作台前伸');
    },
    back(g) { // h = -x. Solid lines: the rear wall. Dashed: what stands behind the service door
      const [w, y0, y1] = D.back.door, X = D.inner / 2, dash = { ...hidden, s: '#5a3c1c' }; g.rect(-310, 14, 310, 1750, { f: 'navy' }, 8); g.mirror(() => g.rect(X, 14, 310, 1750, { f: 'red' }, 6)); g.mirror(() => g.rect(D.feet.x - D.feet.r, 0, D.feet.x + D.feet.r, 14, { f: '#33363c' }, 3));
      g.rect(-X, 32, X, 1556, { f: '#b98d57' }); g.rect(-X, 1556, X, 1738, { f: '#a57a48' }); for (let i = 0; i < 12; i++) g.rect(-170, 1580 + i * 11, 170, 1585 + i * 11, { f: '#2a1c0e', s: 'none' }, 2);
      g.rect(-w / 2, y0, w / 2, y1, { f: '#c69a63', w: 2 }, 6); for (const v of [y1 - 150, y0 + 60]) for (let i = 0; i < D.back.vents; i++) g.rect(-150, v + i * 11, 150, v + 5 + i * 11, { f: '#2a1c0e', s: 'none' }, 2); g.circle(-w / 2 + 34, 780, 13, { f: '#c3c8ce' });
      const c = F(D.bezel, 0, D.crt.end)[1]; g.circle(0, c, 15, dash); g.circle(0, c + 36, 62, dash); g.rect(-D.crt.glass[0] / 2, 990, D.crt.glass[0] / 2, 1300, dash, 40); g.rect(-190, 520, 190, 800, dash); g.rect(-230, 250, -60, 380, dash); g.rect(40, 250, 200, 400, dash);
      g.note([0, c], [330, c], '管尾').note([150, 760], [330, 720], '主機板').note([150, 330], [330, 330], '變壓器').note([-150, 330], [-330, 400], '電源供應').dim([-w / 2, y0], [w / 2, y0], '後門 500', -40);
    },
  },
});
