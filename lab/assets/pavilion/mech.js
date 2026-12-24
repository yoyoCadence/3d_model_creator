// How the movement moves, as numbers: every angle and height at a given second. No three.js, so node can check it.
// Angles are three.js rotations (right-handed about +x or +y). The front of the cylinder (towards the comb) moves up, so it turns negative about x.
import { D, RELEASE, TIP, toothRoot } from './sheet.js';
import { NOTES, TEETH, T } from './score.js';

export const TAU = Math.PI * 2, W = TAU / T;                          // W: speed of the cylinder
const G = D.gear, Rp = D.cyl.R + D.cyl.pin, mod = (a, n) => ((a % n) + n) % n;
export const TRAIN = { arbor2: G.great.N / G.pin2.N, arbor3: G.great.N / G.pin2.N * G.wheel2.N / G.pin3.N, table: G.bevel.N / G.bevel.n };
TRAIN.fan = TRAIN.arbor3 * G.worm.N / G.worm.starts;
TRAIN.planet = TRAIN.table * G.sun.N / G.planet.N;                    // crane against the table: the planet rolls round the fixed sun
/** Distances between axes that the tooth counts ask for. */
export const DIST = { a2: (G.great.N + G.pin2.N) * G.great.m / 2, a3: (G.wheel2.N + G.pin3.N) * G.wheel2.m / 2, worm: G.worm.N * G.worm.m / 2 + G.worm.r };
export const AT = { arbor2: -DIST.a2, arbor3: -DIST.a2 - DIST.a3, fan: -DIST.a2 - DIST.a3 - DIST.worm }; // z of each axis
export const LEAD = Math.PI * G.worm.m * G.worm.starts;

/** Where pin k stands on the cylinder: angle from the horizontal towards the comb, upwards positive, at t = 0. */
export const pinAngle = (note) => RELEASE - W * note.t;

// a pin meets the tooth where its tip reaches the underside, lifts it, and lets go at RELEASE
export const TOUCH = Math.asin(TIP / Rp), HOLD = (RELEASE - TOUCH) / W;                                  // seconds a tooth rides on its pin
const byTooth = TEETH.map((_, i) => NOTES.filter((n) => n.tooth === i).map((n) => n.t).sort((a, b) => a - b));
/** Height of a tooth's tip above rest. The ringing is slowed to about 12 beats a second so that eyes can follow it. */
export function toothLift(i, t) {
  let since = Infinity, until = Infinity; for (const n of byTooth[i]) { since = Math.min(since, mod(t - n, T)); until = Math.min(until, mod(n - t, T)); }
  const f = 9 + 7 * i / TEETH.length, ring = 0.75 * D.cyl.lift * Math.cos(TAU * f * since) * Math.exp(-since / (0.42 - 0.2 * i / TEETH.length));
  if (until < HOLD && until > 0) return Math.max(ring, Rp * Math.sin(RELEASE - W * until) - TIP); return since === 0 ? D.cyl.lift : ring;
}
export const toothAngle = (i, t) => Math.asin(toothLift(i, t) / (toothRoot(i) - D.cyl.reach));

/** Height of the two tracks of the fixed cam above their lowest line. a: angle from +x towards +z. */
export const camLift = (track, a) => track.lift * (0.5 - 0.5 * Math.cos(track.waves * a));

/** All turning parts at second t. */
export function pose(t) {
  const c = W * t, table = c * TRAIN.table; // rotation +y takes +x towards -z, so the angle from +x towards +z falls
  return { cylinder: -c, barrel: c, arbor2: c * TRAIN.arbor2, arbor3: -c * TRAIN.arbor3, fan: c * TRAIN.fan, table, crane: table * G.sun.N / G.planet.N, craneCam: camLift(D.cam.crane, Math.atan2(D.crane.at[1], D.crane.at[0]) - table), boats: D.boats.map((a) => [camLift(D.cam.boats, a * TAU / 360 - table), D.cam.boats.lift * D.cam.boats.waves / 2 * Math.sin(D.cam.boats.waves * (a * TAU / 360 - table)) / D.cam.boats.r]) };
}
/** The finger in the fan can only hold a blade that lies against it: the next such moment (at most 0.07 s later). */
const HALF = T / TRAIN.fan / 2, LEAN = 92.6 / 180;
export const caughtAt = (t) => (Math.ceil(t / HALF - LEAN) + LEAN) * HALF;

/** Tooth of wheel B that fits wheel A. Angles in the plane of the wheels; a: one tooth of A, dir: from A to B. */
export const meshes = (a, Na, Nb, dir) => { const s = (a - dir) * Na / Nb; return dir + Math.PI - s + Math.PI / Nb; };
