// 手搖縫紉機: hollow casting on a wooden box, take-up, needle bar, rotary hook and feed dog timed by stitch.js. Every size is in D or M.
// Millimetres. y = 0 is the table, z towards the person sewing, needle on the left, wheel on the right.
import { defineSheet } from '../../kit/sheet.js';
import { M, HOOK_Y, takeUp, eyeY } from './stitch.js';

export const D = {
  box: { w: 400, d: 190, r: 10, h: 62, wall: 9 }, feet: 4, hinge: { y: 65, z: -85, open: 78 },
  bed: { x: 188, z: 82, y: [62, 70], r: 14, notch: { x: -96, z: 26 } },
  column: { x: 95, hx: 34, hz: 27, r: 14, y: [70, 236] }, arm: [[95, 219, 28], [8, 222, 22.5], [-100, 217, 24]],   // centres and radii along the arm
  head: { x: [-142, -98], y: [137, 245], z: 24, r: 9 }, wall: 5, slot: { x: [-117.4, -109.1], y: [206, 252] },
  wheel: { x: 144, r: 62, rim: 7.5 }, gears: { x: 163, t: 7, drop: 45 }, post: { x: [170, 177] },
  crank: { x: [181, 187], r: 60, grip: [188, 230], fat: 8.5 },
  spool: { x: 22, z: -4, r: 15, y: [247, 292], pin: 299 },
  bars: { needle: 3.3, presser: 3.3, x: -132, back: -13, top: 262 }, disc: { x: -113, y: 158, r: 11 }, bush: 134.6,
  foot: { w: 15, z: [-9, 19] }, plate: { x: [-134, -96], z: 26 }, slide: { x: [-188, -134.4], open: 44 },
  cloth: { x: [-134, -48], z: [-46, 44] }, hook: { r: 17, x: [-117.4, -112.4] }, case: { r: 12.4, x: [-132, -121.6] }, bobbin: { r: 10.2, w: 8.6 },
  rock: { y: 40, z: 34, arm: 16 }, eccentric: { x: [69.3, 73.2], r: 10 },
};
const { box: B, bed, head: H, wheel: W, crank: C, spool: S, column: K } = D, drop = M.arm - D.gears.drop, big = M.gears.crank[1] * M.gears.mc / 2, small = M.gears.crank[0] * M.gears.mc / 2;

export default defineSheet({
  id: 'sewing', title: '手搖縫紉機', sub: '鎖式線跡：旋梭、挑線、送布的時間差都是算出來的', unit: 'mm', grid: 50,
  bounds: { x: [-200, 230], y: [0, 299], z: [-95, 95] },
  palette: [
    { key: 'enamel', name: '黑琺瑯鑄鐵', hex: '#17181b' }, { key: 'gold', name: '金箔花紋', hex: '#d2a24a' }, { key: 'nickel', name: '鍍鎳', hex: '#cfd2d4' }, { key: 'wood', name: '胡桃木', hex: '#6d4327' },
    { key: 'brass', name: '黃銅', hex: '#d0a045' }, { key: 'thread', name: '上線', hex: '#e2862c' }, { key: 'under', name: '下線', hex: '#f1ead8' }, { key: 'cloth', name: '靛藍棉布', hex: '#33456b' },
  ],
  notes: ['針桿行程 31，旋梭轉速是主軸的 2 倍', '挑線桿：四連桿，尺寸由程式搜尋', '搖柄 1 圈＝3 針（54：18 齒）', '針距 3 mm', '機身鑄件是空的，剖開看得到主軸、立軸、旋梭'],
  views: { front, side, top },
});

function front(p) {
  p.rect(-B.w / 2, 0, B.w / 2, B.h, { f: 'wood' }, 4).line([[-B.w / 2, 12], [B.w / 2, 12]], { w: 1 }).rect(-bed.x, ...[bed.y[0]], bed.x, bed.y[1], { f: 'enamel' }, 3);
  p.rect(S.x - 2, 240, S.x + 2, S.pin, { f: 'nickel' }).rect(S.x - S.r, S.y[0], S.x + S.r, S.y[1], { f: 'thread' }, 3);
  // wheel, gears, post, crank
  p.rect(120, M.arm - 6, C.x[0], M.arm + 6, { f: 'nickel' }).rect(W.x - W.rim, M.arm - W.r, W.x + W.rim, M.arm + W.r, { f: 'nickel' }, W.rim).rect(D.gears.x - 3.5, drop - big - 1, D.gears.x + 3.5, drop + big + 1, { f: 'brass' }).rect(D.gears.x - 3.5, M.arm - small - 1, D.gears.x + 3.5, M.arm + small + 1, { f: 'nickel' });
  p.shape([[D.post.x[0], M.arm + 13], [D.post.x[1], M.arm + 13], [D.post.x[1], 78], [186, 74], [186, 70], [156, 70], [156, 74], [D.post.x[0], 78]], { f: 'enamel' }).rect(C.x[0], drop - C.r - 8, C.x[1], drop + 10, { f: 'nickel' }, 3).rect(C.grip[0], drop - C.r - C.fat, C.grip[1], drop - C.r + C.fat, { f: 'wood' }, 7);
  // casting
  const [a, b, c] = D.arm; p.path([['M', K.x + K.hx + 6, 70], ['L', K.x + K.hx, 84], ['L', K.x + K.hx, 215], ['Q', K.x + K.hx, a[1] + a[2] + 1, a[0], a[1] + a[2]], ['L', b[0], b[1] + b[2]], ['L', -104, H.y[1] - 2], ['Q', -142, H.y[1] + 1, H.x[0], H.y[1] - 12], ['L', H.x[0], H.y[0] + 7], ['Q', H.x[0], H.y[0], H.x[0] + 8, H.y[0]], ['L', H.x[1] - 8, H.y[0]], ['Q', H.x[1], H.y[0], H.x[1], H.y[0] + 8], ['L', H.x[1], 184], ['Q', -96, 193, -84, 194], ['L', b[0], b[1] - b[2]], ['Q', 54, 197, 60, 176], ['L', K.x - K.hx, 84], ['L', K.x - K.hx - 6, 70], ['Z']], { f: 'enamel' });
  p.rect(H.x[0] - 2.6, H.y[0] + 8, H.x[0], H.y[1] - 9, { f: 'nickel' });
  // bars, foot, tension, take-up, needle, cloth
  p.rect(D.bars.x - 3.3, H.y[1] - 4, D.bars.x + 3.3, D.bars.top, { f: 'nickel' }).rect(D.bars.x - 3.3, 88, D.bars.x + 3.3, H.y[0], { f: 'nickel' }).rect(D.bars.x - 4.5, 88, M.needle + 4.5, 98, { f: 'nickel' }).rect(M.needle - 3.3, eyeY(0) + 36, M.needle + 3.3, H.y[0], { f: 'nickel' }).rect(M.needle - 5.5, eyeY(0) + 34, M.needle + 7.5, eyeY(0) + 48, { f: 'nickel' }, 2).line([[M.needle, eyeY(0) - 3], [M.needle, eyeY(0) + 36]], { s: 'nickel', t: 1.6 });
  p.rect(D.cloth.x[0], 70, D.cloth.x[1], 71.6, { f: 'cloth' }).rect(M.needle - D.foot.w / 2, 71.6, M.needle + D.foot.w / 2, 75, { f: 'nickel' }).rect(M.needle - 4.5, 74, M.needle + 4.5, 92, { f: 'nickel' });
  p.circle(D.disc.x, D.disc.y, D.disc.r, { f: 'nickel' }); const { E } = takeUp(0); p.rect(-114.8, 214, -112.2, E[0] + 3, { f: 'nickel' });
  p.dim([-B.w / 2, 0], [B.w / 2, 0], '400 mm', -22).dim([-155, 71], [-155, H.y[0]], '67', 12).note([D.disc.x, D.disc.y], [-176, 176], '夾線器').note([-113.5, E[0]], [-170, 262], '挑線桿').note([W.x, M.arm + 40], [178, 290], '手輪').note([C.grip[0] + 20, drop - C.r], [214, 146], '搖柄');
}

function side(p) {   // from the needle end, z to the right
  p.rect(-B.d / 2, 0, B.d / 2, B.h, { f: 'wood' }, 4).line([[-B.d / 2, 12], [B.d / 2, 12]], { w: 1 }).rect(-bed.z, bed.y[0], bed.z, bed.y[1], { f: 'enamel' }, 3);
  p.rect(S.z - 2, 240, S.z + 2, S.pin, { f: 'nickel' }).rect(S.z - S.r, S.y[0], S.z + S.r, S.y[1], { f: 'thread' }, 3);
  p.circle(0, M.arm, W.r - W.rim, { s: 'nickel', t: 2 * W.rim }).circle(0, drop, big + 1, { f: 'brass' }).rect(-6, drop - C.r - 8, 6, drop + 10, { f: 'nickel' }, 5).circle(0, drop - C.r, C.fat, { f: 'wood' });
  p.shape([[-K.hz - 6, 70], [-K.hz, 84], [-K.hz, 222], [-20, 243], [0, 247], [20, 243], [K.hz, 222], [K.hz, 84], [K.hz + 6, 70]], { f: 'enamel' }).rect(-H.z, H.y[0], H.z, H.y[1], { f: 'enamel' }, 9).rect(-16, H.y[0] + 8, 16, H.y[1] - 9, { f: 'nickel' }, 14);
  p.rect(-3.3, eyeY(0) + 36, 3.3, H.y[0], { f: 'nickel' }).rect(D.bars.back - 3.3, 90, D.bars.back + 3.3, H.y[0], { f: 'nickel' }).rect(D.bars.back - 3.3, H.y[1] - 4, D.bars.back + 3.3, D.bars.top, { f: 'nickel' }).rect(-5, eyeY(0) + 34, 7, eyeY(0) + 48, { f: 'nickel' }, 2).line([[0, eyeY(0) - 3], [0, eyeY(0) + 36]], { s: 'nickel', t: 1.6 });
  p.shape([[-16, 92], [-9, 92], [-3, 78], [19, 76], [21, 79], [22, 78], [19, 71.6], [-9, 71.6], [-12, 76]], { f: 'nickel' }).rect(...[D.cloth.z[0], 70], D.cloth.z[1], 71.6, { f: 'cloth' });
  p.rect(23, D.disc.y - D.disc.r, 34, D.disc.y + D.disc.r, { f: 'nickel' }, 2).rect(34, D.disc.y - 6.5, 53, D.disc.y + 6.5, { f: 'nickel' }, 2); const { E, J } = takeUp(0); p.line([[J[1], J[0]], [E[1], E[0]]], { s: 'nickel', t: 5 });
  p.note([E[1], E[0]], [72, 268], '挑線桿').note([24, 77], [66, 104], '壓腳').dim([-B.d / 2, 0], [B.d / 2, 0], '190 mm', -22); void HOOK_Y;
}

function top(p) {
  p.rect(-B.w / 2, -B.d / 2, B.w / 2, B.d / 2, { f: 'wood' }, B.r).rect(-bed.x, -bed.z, bed.x, bed.z, { f: 'enamel' }, bed.r).rect(D.slide.x[0], -26, D.slide.x[1], 26, { f: 'nickel' }).rect(...[D.plate.x[0], -26], D.plate.x[1], 26, { f: 'nickel' }).rect(D.cloth.x[0], -D.cloth.z[1], D.cloth.x[1], -D.cloth.z[0], { f: 'cloth' });
  p.rect(120, -6, C.x[0], 6, { f: 'nickel' }).rect(W.x - W.rim, -W.r, W.x + W.rim, W.r, { f: 'nickel' }, W.rim).rect(D.gears.x - 3.5, -big, D.gears.x + 3.5, big, { f: 'brass' }).rect(156, -26, 186, 26, { f: 'enamel' }, 6).rect(D.gears.x - 3.5, -big, D.gears.x + 3.5, big, { f: 'brass' }).rect(C.x[0], -8, C.x[1], 8, { f: 'nickel' }, 3).rect(C.grip[0], -C.fat, C.grip[1], C.fat, { f: 'wood' }, 7);
  const [a, b, c] = D.arm; p.rect(K.x - K.hx - 6, -K.hz - 6, K.x + K.hx + 6, K.hz + 6, { f: 'enamel' }, 14).shape([[a[0], a[2]], [b[0], b[2]], [c[0], c[2] - 1], [H.x[0] + 4, H.z], [H.x[0], H.z - 5], [H.x[0], 5 - H.z], [H.x[0] + 4, -H.z], [c[0], 1 - c[2]], [b[0], -b[2]], [a[0], -a[2]]], { f: 'enamel' }).rect(H.x[0] - 2.6, -16, H.x[0], 16, { f: 'nickel' });
  p.circle(S.x, -S.z, S.r, { f: 'thread' }).circle(S.x, -S.z, 2, { f: 'nickel' }).circle(D.bars.x, -D.bars.back, 4, { f: 'nickel' }).rect(D.disc.x - D.disc.r, -34, D.disc.x + D.disc.r, -23, { f: 'nickel' }).rect(D.disc.x - 6.5, -53, D.disc.x + 6.5, -34, { f: 'nickel' }, 2).rect(-114.8, -takeUp(0).E[1] - 3, -112.2, -20, { f: 'nickel' });
  p.note([S.x, -S.z], [40, 74], '線軸').note([(D.slide.x[0] + D.slide.x[1]) / 2, 0], [-176, 112], '滑板：拉開看梭子');
}
