// The slide bars: which pieces each one is made of, and what sits on it. Places are those of a bar at push 0. No three.js here.
import { D } from './size.js'; import { all, barY } from './cams.js';
const C = D.cam, B = D.bed, F = B.lane, G = [-F[1], -F[0]], F2 = [-B.lane2[1], -B.lane2[0]], xn = C.x - C.base, xf = C.x + C.base;
/** Shaft of the locks of a column, and the arm on it that a bar turns: the near bars take hold in front of the shaft, the far ones behind it. */
export const LOCK = { x: 20.1, z: 59.2, arm: 27 };
const SHAPE = {
  turn: (n) => ({ rails: [F, G], from: n ? 56 : -146, racks: n ? [[200, 1], [600, 1], [100, -1], [500, -1]] : [[0, 1], [400, 1], [-100, -1], [300, -1]] }),
  lock: (n) => ({ rails: [F], from: n ? 176 : -40, tabs: n ? [200, 600] : [0, 400] }), press: () => ({ rails: [F], from: -365.8 }),
  axle: (n) => ({ rails: [n ? F : G], from: n ? 180 : -20, ramps: n ? [200, 600] : [0, 400], lift: D.axle.up }), stack: (n) => ({ rails: [n ? F2 : G], from: n ? 180 : -20, ramps: n ? [200] : [0, 400], lift: D.lever.up }),
  sector: (n) => ({ rails: [n ? F : G], from: n ? 80 : -120, ramps: n ? [100, 500] : [-100, 300], lift: 2 * D.sector.up }),
};
/** { id, near, y, boxes: [[x0, x1, z0, z1]], racks, tabs, ramps, lift, roller: x, dir } */
export const LIST = all.map((b) => { const s = SHAPE[b.id](b.near), x1 = b.near ? xn + 8 : xf + 12, zs = s.rails.flat(), boxes = [...s.rails.map(([z0, z1]) => [s.from, x1, z0, z1]), [x1 - 20, x1, Math.min(-7, ...zs), Math.max(7, ...zs)]]; return { ...b, ...s, boxes, x1, roller: b.near ? xn : xf, dir: b.near ? 1 : -1 }; });
/** Springs that keep the rollers on their cams: from a guide plate (its middle at x = wall) to a lug on the bar, `gap` long with the bar at push 0. */
export const SPRINGS = [{ id: 'turn', near: true, wall: 550, gap: 40 }, { id: 'turn', near: false, wall: 350, gap: 40 }, { id: 'lock', near: true, wall: 350, gap: 22 }, { id: 'lock', near: false, wall: 550, gap: 22 }, { id: 'press', near: true, wall: 150, gap: 22 }];
/** Bars that lift something at x, by kind of motion. */
export const lifter = (id, x) => LIST.find((b) => b.id === id && b.ramps?.includes(x));
export { barY };
