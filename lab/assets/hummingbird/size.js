// Every number of the design, in millimetres, life size. The drawing, the model and the flight calculation all read this table.
// Bird frame: forward is -x (the bill), y is up, z is the bird's left. The body is described lying level, wings spread flat.
export const D = {
  mass: 3.2, beat: 50,                                                                              // grams; wing beats per second
  // stations of the plumage: x, height of the middle, half height, half width
  body: [[-33.4, 1.78, 1.2, 1.25], [-31.6, 1.8, 1.75, 1.75], [-29.8, 1.98, 3.0, 2.85], [-27.2, 2.45, 4.7, 4.55], [-23.5, 2.7, 5.8, 5.65], [-19.6, 2.1, 6.0, 5.7], [-15.6, 0.8, 6.0, 5.6], [-11, -0.7, 7.0, 6.6], [-6, -1.6, 7.9, 7.7], [-0.5, -1.7, 7.9, 7.8], [4.8, -1.1, 6.8, 6.7], [9.6, -0.2, 5.1, 5.3], [13.8, 0.5, 3.4, 4.2], [17.2, 0.8, 1.9, 3.2], [19.4, 0.9, 0.7, 2.0]],
  neck: { base: [-11, 0.6], mid: [-16, 1.4], head: [-20.2, 2.2] },                                  // joints
  head: { eye: [-25.2, 3.5, 4.55], eyeR: 1.5, spot: [-22.3, 4.9] },
  bill: { base: [-30.0, 1.9], length: 17.5, r: [1.2, 0.46] },
  tongue: { r: 0.25, reach: 22.5, fork: 6 },
  shoulder: [-8.2, 3.1, 5.0],
  wing: {                                                                                           // [out from the shoulder, back from the leading edge]
    elbow: [3.0, 1.5], wrist: [7.6, 0.3], finger: [16, 0.3], tip: 43.6,
    // root, tip, half width: primaries 10 … 1, then secondaries 1 … 6
    primaries: [[13.4, 0.3, 43.5, 0.9, 1.9], [12.9, 0.4, 43.3, 2.6, 2.5], [12.3, 0.5, 41.7, 5.0, 3.0], [11.8, 0.6, 38.7, 7.3, 3.2], [11.2, 0.7, 35.0, 9.4, 3.3], [10.7, 0.8, 31.0, 11.1, 3.3], [10.1, 0.9, 26.8, 12.3, 3.2], [9.5, 0.9, 22.6, 13.0, 3.1], [8.9, 0.9, 18.7, 13.3, 3.0], [8.3, 0.9, 15.2, 13.2, 2.9]],
    secondaries: [[7.3, 1.1, 12.0, 12.9, 2.8], [6.4, 1.2, 9.3, 12.5, 2.7], [5.5, 1.4, 6.8, 12.0, 2.6], [4.6, 1.5, 4.6, 11.4, 2.5], [3.7, 1.6, 2.5, 10.4, 2.4], [2.8, 1.7, 0.7, 8.9, 2.2]],
  },
  tail: { root: [16.2, 0.9], feathers: [[23.5, 3, 2.7], [25.0, 9, 2.6], [26.6, 15, 2.4], [27.8, 21, 2.0], [28.6, 27, 1.7]] },   // from the middle pair outwards: length, angle when half spread, half width
  leg: { hip: [4.6, -6.0, 2.6], shank: 4.6, toe: 4.4 },
  hover: { pitch: 48, bill: 9, bend: [0.3, 0.3, 0.4], start: 0.99 },                              // the body hangs, the neck brings the bill nearly level again; where in the beat the wings stand at rest
  air: { rho: 1.2, down: 36, camber: 0.78, share: 0.7, flip: 0.24, lift: 7 },                       // kg/m3; pitch of the wing going forward; lift left when the camber works the wrong way; part of the weight carried by the forward stroke; part of a half beat spent on turning the wing; degrees the wing rises between the strokes
  // the plant, in the frame of the stage: right is +x, the camera looks from +z
  flower: { base: [-78, 118, 0], tilt: 9, corolla: 58, mouth: 9.2, lobe: 15.5, tube: [[0, 2.9], [5, 2.7], [11, 3.2], [20, 4.8], [32, 6.6], [44, 7.9], [53, 8.8], [58, 9.6]], calyx: 15, nectar: 18 },
  gap: 17,                                                                                          // from the flower's mouth to the tip of the bill when the bird waits
  branch: [[-32, 8, 0, 9.2], [-36, 26, 1, 7.4], [-47, 48, -1, 6.2], [-64, 74, -6, 5.1], [-81, 97, -8, 4.3], [-91, 114, -5, 3.5]],     // x, y, z, radius
  twig: [[-44, 42, -1, 4.4], [-28, 40, -11, 3.3], [-2, 41, -18, 2.6], [28, 44.5, -17, 2.0], [46, 47.4, -6, 1.6], [55, 48.2, 7, 1.4], [62, 48.4, 21, 1.3], [69, 51, 35, 1.1], [76, 57, 46, 0.8]],
  perch: { at: [57, 48.4, 10.5], r: 1.37, yaw: 28, pitch: 56 },
  base: { r: 56, h: 12, at: [-26, 0] },
};
const RAD = Math.PI / 180;
/** Leading and trailing edge of the spread wing at a distance r from the shoulder. */
export function chord(r) {
  const W = D.wing, tips = [...W.primaries, ...W.secondaries].map(([, , x, c]) => [x, c]).reverse(), E = [[-1, tips[0][1] - 1], ...tips, [W.tip + 0.1, 0.5]].filter(([x], i, l) => i === 0 || x > l[i - 1][0]);
  const i = Math.min(E.length - 2, Math.max(0, E.findIndex(([x]) => x > r) - 1)), [a, b] = [E[i], E[i + 1]]; return [-1.1 * Math.min(1, (W.tip + 0.4 - r) / 12), a[1] + (b[1] - a[1]) * (r - a[0]) / (b[0] - a[0])];
}
/** Direction the flower opens to, in the plane of the picture. */
export const axis = [Math.cos(D.flower.tilt * RAD), -Math.sin(D.flower.tilt * RAD)];
/** Point inside the flower, d from its bottom and off to the side (up, near). */
export const inFlower = (d, up = 0, near = 0) => { const [x, y, z] = D.flower.base; return [x + axis[0] * d - axis[1] * up, y + axis[1] * d + axis[0] * up, z + near]; };
