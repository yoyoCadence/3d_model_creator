// Shapes of the gyroscope. Things that belong to the spinning body are made round its own middle (axle along y).
import * as K from '../../kit/index.js';
import { D, POST, TAU, WHEEL, cos, sin } from './size.js';
import { RACK } from './sheet.js';
const { THREE, range, lerp } = K, W = D.wheel, T = D.tray, R = D.rack;
export const join = (...g) => K.merge(...g.flat(9).filter(Boolean));

// ---------------------------------------------------------------- the wheel
const upperSide = WHEEL, rimAt = 5;                                      // points 0-4 hub and web, 4-7 rim
/** Heavy rim and hub, bare metal, turned: fine grooves on the outside. */
export const rim = () => { const h = W.w / 2, half = [[W.rim, W.web / 2], ...upperSide.slice(rimAt - 1), [W.r, h - 1.1], [W.r - 0.35, h - 1.35], [W.r - 0.35, h - 1.75], [W.r, h - 2]]; return K.lathe([...half.map(([r, y]) => [r, -y]), ...half.slice().reverse()], { seg: 192, crease: 28 }); };
export const hub = () => K.lathe([[W.bore, -W.hubW / 2], [W.hub - 0.4, -W.hubW / 2], [W.hub, -W.hubW / 2 + 0.4], [W.hub, W.hubW / 2 - 0.4], [W.hub - 0.4, W.hubW / 2], [W.bore, W.hubW / 2]], { seg: 48 });
/** The thin web, painted. */
export const web = () => { const half = [[W.hub - 0.2, W.web / 2 + 0.75], [W.hub + 0.6, W.web / 2 + 0.45], [W.hub + 1.6, W.web / 2 + 0.24], [W.rim - 1.6, W.web / 2], [W.rim - 0.6, W.web / 2 + 0.14], [W.rim + 0.1, W.web / 2 + 0.6]]; return join(K.lathe(half.map(([r, y]) => [r, -y]), { seg: 96 }), K.lathe(half.slice().reverse(), { seg: 96 })); };
/** Marks by which one sees it turn: a curved arrow and three dots, on both faces. */
export const marks = () => { const y = W.web / 2 + 0.05, r0 = 15.2, r1 = 17.8, n = 14, a = 1.15, arc = (r, k) => [r * cos(a * k), r * sin(a * k)], arrow = [...range(n + 1, (i) => arc(r1, i / n)), [20 * cos(a), 20 * sin(a)], [16.5 * cos(a + 0.3), 16.5 * sin(a + 0.3)], [13 * cos(a), 13 * sin(a)], ...range(n + 1, (i) => arc(r0, 1 - i / n))], one = (o) => K.extrude(o, 0.16), dots = range(3, (i) => one(K.circlePts(1.5, 18, 16.5 * cos(2.4 + i * 0.95), 16.5 * sin(2.4 + i * 0.95)))), g = join(one(arrow), dots); return join(K.xf(g.clone(), { r: [-90, 0, 0], p: [0, y + 0.1, 0] }), K.xf(g, { r: [90, 0, 0], p: [0, -y - 0.1, 0] })); };
/** What is left of the marks when it spins too fast for the eye: pale rings. */
export const blur = () => join(...[1, -1].map((s) => K.xf(new THREE.RingGeometry(13, 20, 96, 1), { r: [-90 * s, 0, 0], p: [0, s * (W.web / 2 + 0.16), 0] })));
export const axle = () => { const A = D.axle, e = A.tip - A.cone; return K.lathe([[0, -A.tip], [0.35, -A.tip + 0.05], [A.r, -e], [A.r, e], [0.35, A.tip - 0.05], [0, A.tip]], { seg: 32 }); };

// ---------------------------------------------------------------- the cage
const hoop = ({ r, w, t }, seg = 96) => { const a = r - t / 2, b = r + t / 2, h = w / 2, c = 0.3; return K.lathe([[a, -h + c], [a + c, -h], [b - c, -h], [b, -h + c], [b, h - c], [b - c, h], [a + c, h], [a, h - c], [a, -h + c]], { seg, crease: 50 }); };
export const equator = () => hoop(D.equator, 180);
export const meridian = () => K.xf(hoop(D.meridian, 180), { r: [90, 0, 0] });
export const rivets = () => join([-1, 1].map((s) => K.xf(join(K.cyl(1.9, 1.06, { seg: 20 }).translate(0, D.equator.r + D.equator.t / 2 - 0.02, 0), K.lathe([[0, 0], [1.9, 0], [1.8, 0.5], [1.3, 0.95], [0, 1.15]].map(([r, y]) => [r, y + D.meridian.r + D.meridian.t / 2 - 0.02]), { seg: 24 })), { r: [0, 0, s * -90] })));
/** Cup screw in the outer hoop with its lock nut; the point of the axle runs in the hollow cone. sign: +1 top, −1 foot. */
export const screw = (sign) => { const B = D.boss, g = join(K.lathe([[0, 32.75], [2.9, B.in], [B.r - 0.4, B.in], [B.r, B.in + 0.4], [B.r, 36], [3.2, B.out], [0, B.out]], { seg: 40 }), K.xf(K.extrude(range(6, (i) => [5.3 * cos(i * TAU / 6), 5.3 * sin(i * TAU / 6)]), 2.2, { bevel: 0.3, holes: [K.circlePts(4.2, 28).reverse()] }), { r: [90, 0, 0], p: [0, D.meridian.r + D.meridian.t / 2 + 1.15, 0] })); return sign > 0 ? g : K.xf(g, { r: [180, 0, 0] }); };
export const foot = () => { const F = D.foot, y = F.y, n = Math.sqrt(F.r ** 2 - F.neck ** 2), a1 = Math.asin(F.neck / F.r); return K.lathe([...range(20, (i) => { const a = lerp(0, Math.PI - a1, i / 19); return [F.r * sin(a), y - F.r * cos(a)]; }), [F.neck, y + n + 0.2], [F.neck, -D.boss.out + 0.02]], { seg: 32, crease: 40 }); };
export const pin = () => K.lathe([[D.top.r, D.boss.out - 0.02], [D.top.r, D.top.y - 1.9], [1.7, D.top.y - 1], [1.1, D.top.y - 0.3], [0, D.top.y]], { seg: 28, crease: 40 });
/** Brass collar, origin at its lower face. */
export const collar = () => { const { r, h, hole } = D.weight; return K.lathe([[hole, 0], [r - 0.5, 0], [r, 0.5], [r, h - 2.4], [r - 0.45, h - 2.1], [r - 0.45, h - 1.6], [r, h - 1.3], [r, h - 0.5], [r - 0.5, h], [5.4, h], [5, h - 0.4], [4, h - 0.4], [3.6, h], [hole, h], [hole, 0]], { seg: 48 }); };

/** Flat ring on the collar that carries the lettering. */
export const badge = () => K.xf(new THREE.RingGeometry(5.5, 8.4, 64, 1), { r: [-90, 0, 0], p: [0, D.weight.h + 0.03, 0] });
/** Loose end of the string with a loop to put a finger through. Origin at the foot of the reel. */
export const tail = () => { const p = [[6.2, 9, 0.6], [8.2, 7.4, 3], [9.6, 3.2, 6], [10.6, 1.1, 8.4], [13.6, 0.8, 9.4], [17, 0.8, 8], [18.2, 0.8, 4.6], [16, 0.8, 2.4], [13.2, 0.9, 3.4], [11.8, 1.4, 6.6], [11.2, 2, 9]]; return K.sweep(range(61, (i) => K.spline(p)(i / 60)), { r: D.string.r, ring: 8, seg: 90 }); };

// ---------------------------------------------------------------- pedestal, tray, rack
export const post = () => { const F = D.foot.r + 0.02, y = D.post.h, a = Math.asin(D.post.rim / F), p = K.spline(POST.slice(3, -2).map(([r, h]) => [r, h])), mid = range(29, (i) => p(i / 28)); return K.lathe([[0, 0], ...POST.slice(0, 3), ...mid, POST.at(-2), [D.post.rim + 0.25, y - 3.16], ...range(8, (i) => { const b = a * (1 - i / 7); return [F * sin(b), y - F * cos(b)]; })], { seg: 56, crease: 26 }).translate(0, T.floor, 0); };
export const collarRing = () => K.lathe([[13.2, 7.2], [14.4, 7.6], [14.8, 8.8], [13.6, 9.8], [11.2, 9.8]].map(([r, y]) => [r - 1.4, y]), { seg: 56 }).translate(0, T.floor, 0);
export const tray = () => K.lathe([[0, 0], [T.r - 6, 0], [T.r - 1, 3], [T.r, 8], [T.r, T.rim - 4], [T.r - 0.8, T.rim - 1.4], [T.r - 3, T.rim], [T.in + 3, T.rim], [T.in + 0.8, T.rim - 1.2], [T.in, T.rim - 3], [T.in, T.floor - 1]], { seg: 180, crease: 30 });
const disk = (r0, r1, y) => { const g = r0 ? new THREE.RingGeometry(r0, r1, 128, 1) : new THREE.CircleGeometry(r1, 96); return K.xf(g, { r: [-90, 0, 0], p: [0, y, 0] }); };
export const felt = () => disk(0, T.in + 0.2, T.floor); export const dial = () => disk(T.dial[0], T.dial[1], T.floor + 0.06);
export const rack = () => join(K.box(R.w, R.h, R.d, 2.4).translate(0, R.h / 2, 0));
export const pegs = () => join(R.pegs.map((x) => K.lathe([[0, R.h - 1], [RACK.peg, R.h - 1], [RACK.peg, R.h + 13], [1.1, R.h + 14], [0, R.h + 14]], { seg: 20 }).translate(x, 0, 0)), K.lathe([[0, R.h - 1], [1.6, R.h - 1], [1.6, R.h + 3], [0, R.h + 3.4]], { seg: 16 }).translate(R.bobbin, 0, 0));
/** Card with the rule on it, in a slot of the rack: [holder, card face]. Origin at the top of the rack. */
export const CARD = { x: 9, w: 27, h: 19, tilt: -14 };
export const card = () => { const { w, h, tilt } = CARD, stand = (g) => K.xf(g, { r: [tilt, 0, 0], p: [CARD.x, R.h + 0.8, 0] }); return { back: stand(K.box(w, h, 0.9, 0.4).translate(0, h / 2, -0.5)), face: stand(new THREE.PlaneGeometry(w - 1.2, h - 1.2).translate(0, h / 2, 0.0)), foot: K.box(w + 3, 2.4, 6, 0.7).translate(CARD.x, R.h + 1.18, 0) }; };
/** Inlaid brass line on the rim of the tray. */
export const inlay = () => K.lathe([[T.r - 6.4, T.rim - 0.3], [T.r - 5, T.rim - 0.3], [T.r - 5, T.rim + 0.05], [T.r - 6.4, T.rim + 0.05]], { seg: 128 });
/** Wooden reel for the string, standing; origin at its foot. */
export const bobbin = () => { const b = RACK.bobbin; return K.lathe([[1.8, 0], [b.r - 0.6, 0], [b.r, 0.6], [b.r, 3.2], [b.r - 0.8, 4], [b.core, 4.4], [b.core, 16.6], [b.r - 0.8, 17], [b.r, 17.8], [b.r, 20.4], [b.r - 0.8, 21], [3.2, 21.6], [2.8, 23.4], [4, 26], [3.7, 28.6], [2.2, 29.8], [0, 30]], { seg: 40, crease: 32 }); };
/** String wound on something: a stack of turns, radius 1 height 1 (scaled to size). */
export const wound = (turns = 14) => K.lathe(range(turns * 6 + 1, (i) => { const t = i / 6, y = i / (turns * 6); return [1 - 0.07 * (0.5 + 0.5 * cos(t * TAU)), y]; }), { seg: 28, crease: 60 });
export const thread = () => K.cyl(D.string.r, 1, { seg: 8 });
/** One short piece of the red line the top draws: radius 1, from y = 0 to 1. */
export const dash = () => K.cyl(1, 1, { seg: 10 });
