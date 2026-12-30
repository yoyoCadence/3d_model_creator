// Three views of the radio with the card on top. h, v in centimetres; the table is 0.
import { defineSheet } from '../../kit/sheet.js';
import { D, TAU, range, shape } from './size.js'; import { CARD } from './look.js';
export * from './size.js';
const { sin, cos, PI } = Math, B = D.box, box = (k, x0, y0, x1, y1, r, o) => k.rect(x0, y0, x1, y1, o, r);
const mat = (k, X) => box(k, -X, 0, X, 0.2, 0, { f: 'lace' });
function front(k) {
  mat(k, 25); box(k, -18.5 - 1.1, 0.1, -18.5 + 1.1, 0.6, 0, { f: 'felt' }); box(k, 17.4, 0.1, 19.6, 0.6, 0, { f: 'felt' }); k.line([[-24.8, 0.3], [-20.5, 0.3]], { s: 'cord', t: 0.4 }); box(k, -26.4, 0.1, -24.4, 1.45, 0.4, { f: 'knob' }); box(k, -21.7, 0.46, 21.7, 1.5, 0.2, { f: 'dark' }); k.shape(shape(-0.12), { f: 'wood' });
  k.shape([[-19.2, 5.5], [-1.6, 5.5], [-1.6, 24.5], ...range(9, (i) => [-12 + 7.2 * cos(PI / 2 + i / 8 * PI / 2), 17.3 + 7.2 * sin(PI / 2 + i / 8 * PI / 2)])], { f: 'cloth' }); for (const y of [-4.4, 0, 4.4]) box(k, -19.8, D.cloth.y + y - 0.57, -1, D.cloth.y + y + 0.57, 0.5, { f: 'wood' }); box(k, D.dial.x0, D.dial.y0, D.dial.x1, D.dial.y1, 0.9, { f: 'dial' }); k.line([[D.dial.from, 13], [D.dial.from, 20.4]], { s: 'red', t: 0.16 }); k.circle(...D.eye.p, D.eye.r * 0.86, { f: 'eye' }); for (const n of ['Volume', 'Tone', 'Tune']) k.circle(D.knobs[n], D.knobs.y, D.knobs.r, { f: 'knob' });
  box(k, CARD.x0, CARD.y, CARD.x1, CARD.y + CARD.h, 0.2, { f: 'card' }); k.dim([-21.1, 1], [21.1, 1], '寬 42 cm', -3); k.dim([21.1, 0.98], [21.1, 27.1], '高 26 cm', -4); k.note([10.5, 23.5], [24, 31], '電眼'); k.note([3, 17], [-27, 31], '指針'); k.note([17, 4.4], [25, 7.4], '選台：4.8 圈走完');
}
function side(k) {
  mat(k, 14.6); for (const z of [-8.6, 8.6]) box(k, z - 1.1, 0.1, z + 1.1, 0.6, 0, { f: 'felt' }); box(k, -11.7, 0.46, 11.7, 1.5, 0.2, { f: 'dark' }); box(k, B.z0 - 0.12, 0.9, B.z1 + 0.12, 27.1, 0.1, { f: 'wood' }); box(k, 11, D.knobs.y - 1.75, 12.6, D.knobs.y + 1.75, 0.3, { f: 'knob' }); for (const y of [-4.4, 0, 4.4]) box(k, 11, D.cloth.y + y - 0.57, 11.7, D.cloth.y + y + 0.57, 0.1, { f: 'wood' }); k.line([[-10.6, 5.4], [-12.6, 5.0], [-14.4, 1.2], [-14.6, 0.5]], { s: 'cord', t: 0.4 }); box(k, -0.35, CARD.y, 0.25, CARD.y + CARD.h, 0.05, { f: 'card' }); box(k, -2.0, CARD.y, 2.0, CARD.y + 0.6, 0.1, { f: 'dark' }); k.dim([-11.1, 27.1], [11.1, 27.1], '深 22 cm', 11);
}
function top(k) { k.shape(range(80, (i) => { const a = i / 80 * TAU, c = cos(a), s = sin(a); return [25 * Math.sign(c) * Math.abs(c) ** 0.62, 14.6 * Math.sign(s) * Math.abs(s) ** 0.62]; }), { f: 'lace' }); k.line([[-16.4, 10.4], [-16.5, 12.6], [-17.4, 14.5], [-21, 14.2], [-24.2, 10.5], [-25.2, 4]], { s: 'cord', t: 0.4 }); box(k, -26.4, 0.5, -24.4, 4, 0.3, { f: 'knob' }); box(k, -21.7, -11.7, 21.7, 11.7, 1.2, { f: 'dark' }); box(k, -21.1, -11.1, 21.1, 11.1, 0.3, { f: 'wood' }); for (const n of ['Volume', 'Tone', 'Tune']) box(k, D.knobs[n] - 1.75, -12.6, D.knobs[n] + 1.75, -11, 0.2, { f: 'knob' }); box(k, CARD.x0, -0.25, CARD.x1, 0.35, 0, { f: 'card' }); }
export default defineSheet({
  id: 'radio', title: '真空管收音機', sub: '轉旋鈕，拉線帶動可變電容，指針走到對的位置才收得到台', unit: 'cm', grid: 5,
  bounds: { x: [-26.5, 25.5], y: [0, 36.7], z: [-14.9, 14.9] },
  palette: [{ key: 'wood', name: '胡桃木', hex: '#7a4526' }, { key: 'dark', name: '深色底座', hex: '#40210f' }, { key: 'cloth', name: '喇叭布', hex: '#8a6638' }, { key: 'dial', name: '刻度板', hex: '#e8c988' }, { key: 'red', name: '指針', hex: '#c7281c' }, { key: 'eye', name: '電眼', hex: '#46ff7a' }, { key: 'knob', name: '旋鈕', hex: '#3a1d12' }, { key: 'lace', name: '鉤花墊', hex: '#f3ecdc' }, { key: 'cord', name: '電源線', hex: '#6b4a2b' }, { key: 'felt', name: '腳墊', hex: '#2b2320' }, { key: 'card', name: '電台圖卡', hex: '#23382f' }],
  notes: ['機身 42 × 26 × 22 公分', '五支放大用的燈管加一支電眼', '指針走 15 公分，旋鈕轉 4.8 圈', '可變電容 15 到 415 pF，兩聯同軸'],
  views: { front, side, top },
});
