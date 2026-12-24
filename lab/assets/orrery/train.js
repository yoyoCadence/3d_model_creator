// The wheelwork of the orrery: tooth counts, where every wheel sits, and the angle of every shaft for a given date. No three.js here,
// so the numbers can be checked on their own (node). Lengths in cm. Angles are counter-clockwise seen from above (north), 0 = +x,
// which is also ecliptic longitude 0; a point at angle a and radius r lies at x = r cos a, z = -r sin a.
export const TAU = Math.PI * 2, YEAR = 365.25636, REST = '2027-06-21';
const { cos, sin, atan2, hypot, PI } = Math;

// mean longitude at J2000 (degrees) and sidereal period (days); R arm, r globe
export const PLANETS = {
  mercury: { zh: '水星', L: 252.2503, T: 87.9691, R: 6, r: 0.55 }, venus: { zh: '金星', L: 181.9791, T: 224.7008, R: 9.2, r: 0.9 }, earth: { zh: '地球', L: 100.4646, T: YEAR, R: 14, r: 1.25 },
  mars: { zh: '火星', L: 355.4466, T: 686.9796, R: 18.5, r: 0.78 }, jupiter: { zh: '木星', L: 34.3964, T: 4332.589, R: 24, r: 2.2 }, saturn: { zh: '土星', L: 49.9542, T: 10759.22, R: 31.5, r: 1.8 },
};
export const MOON = { L: 218.3165, T: 27.321661, R: 2.7, r: 0.38 };
export const days = (iso) => Date.parse(iso + 'T00:00Z') / 864e5 - Date.UTC(2000, 0, 1, 12) / 864e5;
export const longitude = (p, d) => (p.L / 360 + d / p.T) * TAU;                     // where the sky has it (mean motion, circular orbit)

// both side arbors stand 7.2 from the middle, opposite each other, turned so that no pillar hides them from the front
const A = 7.2, SIDE = 29.5 * PI / 180, fPos = [A * cos(SIDE), A * sin(SIDE)], lPos = fPos.map((v) => -v), pPos = [fPos[0] + Math.sqrt((0.11 * 127 / 2) ** 2 - fPos[1] ** 2), 0];
// arbor F (fast) is turned by the crank through 11/116: twelve turns of the crank are one year. shaft: who the wheel turns with; layer: floor in the cage.
export const PAIRS = [
  { a: ['P', 11], b: ['F', 116], layer: 0 }, { a: ['F', 135], b: ['mercury', 37], layer: 1 }, { a: ['F', 60], b: ['venus', 42], layer: 2 }, { a: ['F', 58], b: ['earth', 66], layer: 3 },
  { a: ['F', 57], b: ['mars', 122], layer: 5 }, { a: ['mars', 34], b: ['L', 124], layer: 6 }, { a: ['L', 48], b: ['jupiter', 83], layer: 7 }, { a: ['L', 34], b: ['saturn', 146], layer: 8 }, { a: ['F', 58], b: ['date', 66], layer: 9 },
];
export const SHAFTS = { P: pPos, F: fPos, L: lPos };                                 // everything else turns about the middle: [0, 0]

// on the arm of the earth, in its own frame (x along the arm). fixed wheels stand on a tube that never turns.
const m1 = 0.1, d1 = m1 * (94 + 19) / 2, m2 = (14 - d1) * 2 / (50 + 2 * 49 + 20), m3 = 14 / 139;
export const ARM = [
  { a: ['fixed', 94, 0], b: ['lunar1', 19, d1], m: m1, floor: 'B' }, { a: ['lunar1', 50, d1], b: ['lunar2', 49, d1 + m2 * 99 / 2], m: m2, floor: 'C' }, { a: ['lunar2', 49, d1 + m2 * 99 / 2], b: ['moon', 20, 14], m: m2, floor: 'C' },
  { a: ['fixed', 40, 0], b: ['idle1', 33, m3 * 36.5], m: m3, floor: 'A' }, { a: ['idle1', 33, m3 * 36.5], b: ['idle2', 33, 7], m: m3, floor: 'A' }, { a: ['idle2', 33, 7], b: ['idle3', 33, 14 - m3 * 36.5], m: m3, floor: 'A' }, { a: ['idle3', 33, 14 - m3 * 36.5], b: ['axis', 40, 14], m: m3, floor: 'A' },
];
// on the arm of the moon: 16-11-16 keeps the white half of the moon towards the sun
export const LUNA = [{ a: ['armed', 16, 0], b: ['mid', 11, 1.35], m: 0.1 }, { a: ['mid', 11, 1.35], b: ['face', 16, 2.7], m: 0.1 }];

/** Turns of every shaft per year, read from the tooth counts. */
export const RATE = (() => {
  const w = { P: 12 }; for (const { a, b } of PAIRS) if (w[b[0]] === undefined) w[b[0]] = -w[a[0]] * a[1] / b[1]; else throw new Error('driven twice: ' + b[0]);
  const e = w.earth, r = { fixed: -e }; for (const { a, b } of ARM) r[b[0]] ??= -r[a[0]] * a[1] / b[1];      // as seen from the arm of the earth
  const u = { armed: -r.moon }; for (const { a, b } of LUNA) u[b[0]] ??= -u[a[0]] * a[1] / b[1];              // as seen from the arm of the moon
  return { cage: w, arm: r, luna: u };
})();

/** Angles (radians) of everything, y years after the day it is set to. cage: absolute; arm: relative to the earth's arm; luna: to the moon's arm. */
const D0 = days(REST), START = Object.fromEntries(Object.entries(PLANETS).map(([k, p]) => [k, longitude(p, D0) % TAU])), M0 = (longitude(MOON, D0) - longitude(PLANETS.earth, D0)) % TAU;
export function pose(y) {
  const turn = (o, s = {}) => Object.fromEntries(Object.entries(o).map(([k, w]) => [k, (s[k] ?? 0) + w * y * TAU]));
  return { cage: turn(RATE.cage, { ...START, date: START.earth }), arm: turn(RATE.arm, { moon: M0 }), luna: turn(RATE.luna) };
}
export const spot = (k, y, R = PLANETS[k].R) => { const a = pose(y).cage[k]; return [R * cos(a), -R * sin(a)]; };
/** direction the north pole of the earth leans to: longitude 90, always */
export const LEAN = PI / 2;

/** All wheels with centre, module, layer and the angle of one tooth at rest, set so that teeth meet gaps. */
export function wheels() {
  const out = [], put = (list, centre, frame) => {
    const tooth = new Map();
    for (const { a, b, m, layer, floor } of list) {
      const ca = centre(a), cb = centre(b), mod = m ?? 2 * hypot(cb[0] - ca[0], cb[1] - ca[1]) / (a[1] + b[1]), th = atan2(-(cb[1] - ca[1]), cb[0] - ca[0]), key = (w) => `${w[0]}/${w[1]}/${layer ?? floor ?? ''}`;
      const oa = tooth.get(key(a)) ?? 0; if (!tooth.has(key(a))) out.push({ frame, shaft: a[0], teeth: a[1], m: mod, at: ca, layer: layer ?? floor, tooth: oa }); tooth.set(key(a), oa);
      const ob = (th + PI + TAU / b[1] * (0.5 - a[1] * (oa - th) / TAU)) % (TAU / b[1]); tooth.set(key(b), ob); out.push({ frame, shaft: b[0], teeth: b[1], m: mod, at: cb, layer: layer ?? floor, tooth: ob });
    }
  };
  put(PAIRS, (w) => SHAFTS[w[0]] ?? [0, 0], 'cage'); put(ARM, (w) => [w[2], 0], 'arm'); put(LUNA, (w) => [w[2], 0], 'luna'); return out;
}
