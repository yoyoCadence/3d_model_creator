// The people who work the lock: feet at the origin, looking along +z. Legs turn at the hip, arms at the shoulder, the upper body leans from the hip.
import * as K from '../../kit/index.js';
import { lerp } from './size.js';
const { merge, xf, sweep, lathe, box } = K, limb = (p, r, seg = 10) => sweep(p, { r, ring: 9, seg }), egg = (r, p, s = 16) => xf(K.ball(1, s), { s: r, p });
export const HIP = 0.86, SHOULDER = [0.185, 0.5];   // shoulder measured from the hip
export function folk() {
  const leg = limb([[0, 0.03, 0], [0, -0.38, 0.015], [0, -0.77, -0.01]], (t) => lerp(0.085, 0.05, t)), boot = merge(xf(box(0.095, 0.09, 0.25, 0.035, 2), { p: [0, -0.805, 0.045] }), limb([[0, -0.66, 0], [0, -0.78, 0]], 0.062, 5));
  const coat = xf(lathe([[0, -0.1], [0.165, -0.1], [0.178, -0.06], [0.155, 0.1], [0.16, 0.24], [0.185, 0.42], [0.165, 0.52], [0.08, 0.585], [0, 0.59]], { seg: 24, crease: 60 }), { s: [1.08, 1, 0.72] }), belt = xf(lathe([[0.158, 0.02], [0.166, 0.025], [0.166, 0.06], [0.158, 0.065]], { seg: 24 }), { s: [1.08, 1, 0.72] });
  const arm = limb([[0, 0.02, 0], [0, -0.26, 0.01], [0, -0.3, 0.02], [0, -0.52, 0.07]], (t) => lerp(0.06, 0.042, t)), hand = egg([0.042, 0.055, 0.045], [0, -0.565, 0.09], 12);
  const head = merge(limb([[0, 0.55, 0], [0, 0.68, 0.01]], 0.05, 5), egg([0.088, 0.115, 0.1], [0, 0.755, 0.015]), egg([0.016, 0.02, 0.02], [0, 0.75, 0.115], 8), egg([0.014, 0.03, 0.022], [0.088, 0.75, 0.01], 8), egg([0.014, 0.03, 0.022], [-0.088, 0.75, 0.01], 8)), eyes = merge(...[-1, 1].map((k) => egg([0.01, 0.014, 0.008], [k * 0.034, 0.77, 0.107], 8)));
  const hair = egg([0.094, 0.1, 0.1], [0, 0.785, -0.012], 14), cap = merge(xf(lathe([[0, 0.83], [0.1, 0.815], [0.112, 0.84], [0.1, 0.885], [0.05, 0.905], [0, 0.91]].map(([r, y]) => [r, y]), { seg: 20 }), {}), xf(box(0.15, 0.014, 0.1, 0.006, 1), { p: [0, 0.826, 0.115], r: [8, 0, 0] })), brim = xf(lathe([[0, 0.835], [0.175, 0.825], [0.18, 0.835], [0.1, 0.85], [0.095, 0.93], [0.06, 0.945], [0, 0.94]], { seg: 24 }), {});
  return { leg, boot, coat, belt, arm, hand, head, eyes, hair, cap, brim };
}
