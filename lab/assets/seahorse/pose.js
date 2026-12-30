// Where the head sits on the neck, and the way round the sea grass. No three.js here.
import { D, Q, RAD, HOLD, chain, add } from './size.js';
const { sin, cos } = Math;
/** Angle between neck and head, degrees; the snout points a little down. */
export const HEADTILT = (() => { const n = chain(HOLD.hip, HOLD.joints).neck.q, lean = 2 * Math.atan2(n[2], n[3]) / RAD; return -14 - lean; })();
export const headFrame = (neck, up = 0, turn = 0) => { const q = Q.mul(neck.q, Q.mul(Q.z(HEADTILT * RAD + up), Q.y(turn))); return { p: add(neck.p, Q.rot(neck.q, [0.02, 0.32, 0])), q }; };
/** Free swimming: a ring of radius `lap` round the held stem. way in cm; the hip leans forward. */
export const START = Math.PI;
export const onLap = (way, y = 9.6, lean = 26) => { const a = START - way / D.lap; return { p: [D.lap * cos(a), y, D.lap * sin(a)], q: Q.mul(Q.y(-a + Math.PI / 2), Q.z(-lean * RAD)), a }; };
void sin;
