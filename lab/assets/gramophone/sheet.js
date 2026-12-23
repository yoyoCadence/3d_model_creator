// 留聲機 — three-view sheet. Drawn before the model; model.js reads every number from D.
import { defineSheet } from '../../kit/sheet.js';

export const D = {
  box: { w: 360, d: 360, y0: 22, y1: 150, plinth: 380, lid: 386, lidY: 168 },   // case: carcase, plinth under it, moulded lid on top
  feet: { r: 17, h: 22, at: 160 },
  disc: { x: 0, z: 28, r: 127, label: 50, y: 184, platter: 134 },               // 10 inch record on a turntable
  elbow: { z: -168, y: 168 },                                                   // where the horn's bracket stands on the lid
  // horn centre line [z, y, radius], from the bracket to the mouth
  horn: [[-168, 214, 13], [-182, 262, 16], [-176, 322, 22], [-146, 378, 33], [-98, 424, 50], [-40, 462, 78], [22, 497, 124], [62, 520, 178], [84, 533, 236]],
  petals: 8,
  arm: { from: [0, 214, -150], to: [58, 206, 92] },                             // tone arm: bracket to soundbox
  crank: { y: 92, z: 40, out: 236, drop: 74, knob: 30 },
};
const H = D.horn, end = H[H.length - 1], tilt = 30; // the mouth leans back 30 degrees
const s30 = Math.sin(tilt * Math.PI / 180), c30 = Math.cos(tilt * Math.PI / 180), R = end[2];

const horn = (() => { // outline of the horn seen from the side
  const up = [], dn = []; H.forEach(([z, y, r], i) => { const a = H[Math.max(0, i - 1)], b = H[Math.min(H.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; up.push([z + nx * r, y + ny * r]); dn.push([z - nx * r, y - ny * r]); });
  return [...up, ...dn.reverse()];
})();

export default defineSheet({
  id: 'gramophone', title: '牽牛花喇叭留聲機', sub: '約 1905 年的手搖留聲機　·　全高 740 mm　·　箱體 360 × 360 mm　·　10 吋唱片', unit: 'mm', grid: 50, layout: 'tall',
  bounds: { x: [-240, 268], y: [0, 740], z: [-200, 204] },
  palette: [
    { key: 'claret', name: '喇叭外側 酒紅漆', hex: '#7c1f2d' }, { key: 'throat', name: '喇叭內側', hex: '#a5323a' }, { key: 'gold', name: '描金與黃銅', hex: '#d6a448' },
    { key: 'walnut', name: '箱體 胡桃木', hex: '#7a4a2a' }, { key: 'dark', name: '線腳 深胡桃', hex: '#4e2c18' }, { key: 'black', name: '蟲膠唱片', hex: '#17181a' }, { key: 'felt', name: '轉盤絨布', hex: '#2f5b46' },
  ],
  notes: ['喇叭是主角：八瓣、喉部細、口部外翻，佔全高一半以上', '喇叭中心線後仰 30°，口緣八個尖瓣', '箱體三層：底座、箱身、線腳上蓋，層層外擴', '唱片、轉盤、搖柄、唱臂都要能動', '金線只畫在瓣縫、口緣與箱面，不要到處貼'],
  views: {
    front(g) {
      const B = D.box;
      g.mirror(() => g.rect(D.feet.at - D.feet.r, 0, D.feet.at + D.feet.r, D.feet.h, { f: 'gold' }, 6));
      g.rect(-B.plinth / 2, B.y0, B.plinth / 2, 40, { f: 'dark' }, 4); g.rect(-B.w / 2, 40, B.w / 2, B.y1, { f: 'walnut' });
      g.rect(-B.w / 2 + 26, 58, B.w / 2 - 26, 134, { s: 'gold', w: 2, sil: false }, 10); g.ellipse(0, 96, 42, 22, { s: 'gold', w: 1.6 });
      g.rect(-B.lid / 2, B.y1, B.lid / 2, B.lidY, { f: 'dark' }, 7);
      g.rect(-D.disc.platter, B.lidY, D.disc.platter, D.disc.y - 4, { f: 'gold' }); g.rect(-D.disc.r, D.disc.y - 4, D.disc.r, D.disc.y, { f: 'black' });
      g.shape([[-15, 168], [15, 168], [13, 330], [-13, 330]], { f: 'gold' });
      g.curve([[6, 214], [26, 226], [48, 226], [58, 206]], { f: 'gold', s: 'gold', t: 14 }); // tone arm, end on (added after the first silhouette check found it missing)
      // crank on the object's left (+x)
      g.rect(B.w / 2, D.crank.y - 6, D.crank.out, D.crank.y + 6, { f: 'gold' }, 3); g.rect(D.crank.out - 9, D.crank.y - D.crank.drop, D.crank.out, D.crank.y + 8, { f: 'gold' }, 4); g.rect(D.crank.out, D.crank.y - D.crank.drop - 10, D.crank.out + D.crank.knob, D.crank.y - D.crank.drop + 12, { f: 'dark' }, 8);
      // mouth: an ellipse, because it leans back
      const cy = end[1], rim = (k, lobes) => Array.from({ length: 96 }, (_, i) => { const a = i / 96 * Math.PI * 2, r = R * k * (1 + lobes * Math.cos(a * 8)); return [Math.cos(a) * r, cy + Math.sin(a) * r * c30]; });
      g.shape(rim(0.985, 0.022), { f: 'claret', w: 2 }); g.shape(rim(0.93, 0.02), { f: 'throat', s: 'gold', w: 2, sil: false }); g.shape(rim(0.52, 0.012).map(([x, y]) => [x, y - 18]), { f: 'claret', w: 1, sil: false }); g.shape(rim(0.2, 0).map(([x, y]) => [x, y - 34]), { f: 'black', w: 1, sil: false });
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; g.curve([[Math.cos(a) * R * 0.2, cy - 34 + Math.sin(a) * R * 0.2 * c30], [Math.cos(a) * R * 0.52, cy - 18 + Math.sin(a) * R * 0.52 * c30], [Math.cos(a) * R * 0.96, cy + Math.sin(a) * R * 0.96 * c30]], { s: 'gold', w: 1.6 }); }
      g.dim([-R, cy], [R, cy], '喇叭口 Ø 472', 0).dim([-B.w / 2, 0], [B.w / 2, 0], '360', -34).dim([-240, 0], [-240, 740], '740', 22).note([160, 158], [300, 210], '線腳上蓋').note([D.crank.out + 20, 20], [300, 60], '搖柄');
    },
    side(g) {
      const B = D.box, z = D.disc.z;
      for (const k of [-1, 1]) g.rect(k * D.feet.at - D.feet.r, 0, k * D.feet.at + D.feet.r, D.feet.h, { f: 'gold' }, 6);
      g.rect(-B.plinth / 2, B.y0, B.plinth / 2, 40, { f: 'dark' }, 4); g.rect(-B.d / 2, 40, B.d / 2, B.y1, { f: 'walnut' }); g.rect(-B.d / 2 + 26, 58, B.d / 2 - 26, 134, { s: 'gold', w: 2 }, 10); g.rect(-B.lid / 2, B.y1, B.lid / 2, B.lidY, { f: 'dark' }, 7);
      g.rect(z - D.disc.platter, B.lidY, z + D.disc.platter, D.disc.y - 4, { f: 'gold' }); g.rect(z - D.disc.r, D.disc.y - 4, z + D.disc.r, D.disc.y, { f: 'black' }); g.rect(z - 4, D.disc.y, z + 4, D.disc.y + 9, { f: 'gold' });
      g.curve([[-160, 214], [-90, 226], [10, 224], [84, 214]], { s: 'gold', t: 15 }); g.circle(92, 206, 20, { f: 'gold' });
      g.shape([[D.elbow.z - 26, 168], [D.elbow.z + 26, 168], [D.elbow.z + 17, 216], [D.elbow.z - 17, 216]], { f: 'gold' });
      g.blob(horn, { f: 'claret', w: 2 });
      g.curve(H.map(([a, b, r], i) => [a - r * 0.25 * (i / 8), b + r * 0.38 * (i / 8)]), { s: 'gold', w: 1.6 }); g.curve(H.map(([a, b, r], i) => [a + r * 0.25 * (i / 8), b - r * 0.42 * (i / 8)]), { s: 'gold', w: 1.6 });
      g.line([[end[0] - s30 * R, end[1] + c30 * R], [end[0] + s30 * R, end[1] - c30 * R]], { s: 'gold', w: 5 });
      g.circle(D.crank.z, D.crank.y, 12, { f: 'gold' }); // its handle hangs on the far side
      g.dim([-B.d / 2, 0], [B.d / 2, 0], '360', -34).dim([z - 127, 184], [z + 127, 184], '唱片 Ø 254', 30).note([end[0] + s30 * R - 4, end[1] - c30 * R + 6], [214, 300], '口緣外翻').note([-180, 290], [-206, 420], '喉部 Ø 30');
    },
    top(g) {
      const B = D.box, z = -D.disc.z; // v = -z: the front points down
      g.rect(-B.lid / 2, -B.lid / 2, B.lid / 2, B.lid / 2, { f: 'dark' }, 12); g.rect(-B.w / 2 + 6, -B.w / 2 + 6, B.w / 2 - 6, B.w / 2 - 6, { f: 'walnut', sil: false }, 8);
      g.circle(0, z, D.disc.platter, { f: 'felt' }); g.circle(0, z, D.disc.r, { f: 'black' }); for (const r of [112, 96, 80, 64]) g.circle(0, z, r, { s: '#55585c', w: 0.8 }); g.circle(0, z, D.disc.label, { f: 'claret' });
      g.rect(B.w / 2, -D.crank.z - 6, D.crank.out, -D.crank.z + 6, { f: 'gold' }, 3); g.rect(D.crank.out - 9, -D.crank.z - 9, D.crank.out, -D.crank.z + 9, { f: 'gold' }, 3); g.rect(D.crank.out, -D.crank.z - 11, D.crank.out + D.crank.knob, -D.crank.z + 11, { f: 'dark' }, 8);
      // horn from above: the mouth is a narrow ellipse, 30 degrees of lean
      const wide = H.map(([q, , r]) => [r, -q]); g.blob([...wide, ...wide.slice().reverse().map(([a, b]) => [-a, b])], { f: 'claret', w: 2, o: 0.94 });
      g.ellipse(0, -end[0], R, R * s30, { f: 'claret', s: 'gold', w: 3 });
      g.note([90, -100], [150, -196 - 40], '唱片在喇叭下方偏前').dim([-B.lid / 2, B.lid / 2], [B.lid / 2, B.lid / 2], '386', 24);
    },
  },
});
