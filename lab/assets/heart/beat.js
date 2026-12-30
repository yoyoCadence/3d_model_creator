// How the walls move. Eight bones: still, the long axis of the ventricles, the squeeze of the left and of the right one,
// the two valve planes that are pulled down towards the tip, and the two atria. The same weights move skin, vessels, valves and blood.
import { AXIS, APEX, RING, C, PAP, chain, cav, lvWall, fromLeft, lvPap, rvTips, plainWall, dot, sub, add, unit, cross, clamp, smooth, lerp } from './size.js';
const { sqrt, min, max, hypot, cbrt } = Math;
export const BONES = ['still', 'long', 'left', 'right', 'planeL', 'planeR', 'atrL', 'atrR'], REST = { lv: 121, rv: 147, la: 104, ra: 62 };   // ml at the start of a beat: the shape that is meshed
export const HUB = { la: [36, 33, -21], ra: [-46, 14, -9] };
const X1 = unit(cross([0, 0, 1], AXIS)), X2 = cross(AXIS, X1); export const FRAME = { x: X1, y: AXIS, z: X2 };       // y runs along the long axis, base to tip
const height = (p) => -dot(sub(p, APEX), AXIS);                                                // 0 at the tip, about 80 at the valves
const laC = (x, y, z) => cav.la(x, y, z), raC = (x, y, z) => cav.ra(x, y, z);
/** Weights of the eight bones at a point of the resting shape; they add up to 1, at most four are used. */
export function weights(x, y, z) {
  const p = [x, y, z], h = height(p), w = new Float64Array(8), up = smooth(66, 82, h - 0.12 * (x + 5) * (x < -5 ? -1 : 0)), roof = smooth(90, 122, h), L0 = lvWall(x, y, z), L = L0 > 2 ? fromLeft(x, y, z) : L0;
  // below the valves: long axis for everybody, squeeze on top of it, full on the inside of the left ventricle
  const inside = clamp(-L / 9), right = smooth(2, 17, L), v = 1 - up; let l = v * lerp(0.28 * (1 - right), 1, smooth(0, 1, inside)), r = v * right, a = v - l - r;
  // papillary muscles go with the valve plane, not with the wall: that keeps the strings at one length
  if (v > 0.02) { const dl = lvPap(x, y, z), dr = rvTips(x, y, z), d = min(dl, dr); if (d < 7) { let best = 0; for (const k in PAP) { if (k === 't3' || (k[0] === 'm') !== (dl < dr)) continue; const { foot, tip } = PAP[k], e = sub(tip, foot), t = clamp(dot(sub(p, foot), e) / dot(e, e)), q = add(foot, e, t); if (hypot(...sub(p, q)) < 14) best = max(best, smooth(0.2, 0.95, t)); } const k = best * smooth(7, 0.4, d) * smooth(2, 0.4, plainWall(x, y, z)); l *= 1 - k; r *= 1 - k; a *= 1 - k; w[dl < dr ? 4 : 5] += v * k; } }
  w[1] = max(0, a); w[2] = l; w[3] = r;
  // above them: the plane fades out towards the roof; the atria change size about their own middle
  const side = smooth(-6, 10, x - 0.1 * y), g = up * (1 - roof); let pl = g * side, pr = g * (1 - side), s = up * roof;
  const nearL = up * smooth(9, 2, laC(x, y, z)) * smooth(82, 98, h) * smooth(-2, 14, x), nearR = up * smooth(9, 2, raC(x, y, z)) * smooth(84, 98, h) * smooth(-14, -28, x) * smooth(60, 46, y) * smooth(-34, -18, y); const kl = 0.75 * nearL, kr = 0.75 * nearR, rest = 1 - kl - kr;
  w[4] += pl * rest; w[5] += pr * rest; w[0] += s * rest; w[6] += (pl + pr + s) * kl; w[7] += (pl + pr + s) * kr;
  const o = [...w].map((q, i) => [q, i]).sort((c, d) => d[0] - c[0]).slice(0, 4), sum = o.reduce((c, [q]) => c + q, 0); return o.map(([q, i]) => [i, q / sum]);
}
/** Volumes -> how far each bone goes. The valve planes come down by up to 13 and 18 mm. */
export function shape(v) {
  const dl = 13 * clamp((REST.lv - v.lv) / 70, -0.3, 1.25), dr = 18 * clamp((REST.rv - v.rv) / 68, -0.3, 1.2), al = 1 - dl / 80, ar = 1 - dr / 84;
  const left = sqrt(max(0.12, (v.lv + 6) / (REST.lv + 6)) / al), right = 1 - 0.2 * clamp((REST.rv - v.rv) / 68, -0.3, 1.2), la = 1 + 0.5 * (cbrt(max(0.3, (v.la - 0.42 * (REST.lv - v.lv)) / REST.la)) - 1), ra = 1 + 0.5 * (cbrt(max(0.3, (v.ra - 0.32 * (REST.rv - v.rv)) / REST.ra)) - 1);
  return { dl, dr, al, ar, left, right, la, ra };
}
const scaleAbout = (p, o, a, s) => { const q = sub(p, o), t = dot(q, AXIS); return [0, 1, 2].map((k) => o[k] + AXIS[k] * t * a + (q[k] - AXIS[k] * t) * s); }, about = (p, o, s) => p.map((v, k) => o[k] + (v - o[k]) * s);
const MOVE = [(p) => p, (p, s) => scaleAbout(p, APEX, s.al, 1), (p, s) => scaleAbout(p, APEX, s.al, s.left), (p, s) => scaleAbout(p, APEX, s.ar, s.right), (p, s) => add(p, AXIS, s.dl), (p, s) => add(p, AXIS, s.dr), (p, s) => about(p, HUB.la, s.la), (p, s) => about(p, HUB.ra, s.ra)];
export const moved = (p, s, w = weights(...p)) => { const o = [0, 0, 0]; for (const [i, q] of w) { const r = MOVE[i](p, s); for (let k = 0; k < 3; k++) o[k] += q * r[k]; } return o; };
void RING; void C; void chain;
