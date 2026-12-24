// Every piece of the puzzle as a distance field (negative inside), in cube coordinates: centre of the cube at 0, x = R, y = U, z = F.
// One corner (+ + +), one edge (0 + +) and one centre (0 + 0) are described; model.js turns copies into their places.
// The rule that makes it turn: against a neighbouring layer a piece may only show a plane x = const, a ball about 0, or a cylinder about an axis.
import { D } from './sheet.js';
const { half: H, cut: C, gap: G, lip, inner, skirt, wall } = D.cube, FT = D.feet, CO = D.core, IN = C + G, TOP = H - skirt, HAIR = 0.05;

/** Rounded intersection of any number of fields that meet at right angles. */
export const meet = (r, ...f) => { let s = 0, m = -Infinity; for (const x of f) { if (x > m) m = x; const e = x + r; if (e > 0) s += e * e; } return Math.min(m, -r) + Math.sqrt(s); };
const ball = (p) => Math.hypot(p[0], p[1], p[2]);

// ------------------------------------------------------------------ outlines before the inside is cut away
const block = {
  corner: ([x, y, z]) => meet(lip, meet(inner, IN - x, IN - y, IN - z), meet(lip, x - H, y - H, z - H)),
  edge: ([x, y, z]) => meet(lip, meet(inner, Math.abs(x) - C + G, IN - y, IN - z), meet(lip, y - H, z - H)),
  centre: ([x, y, z]) => meet(lip, meet(inner, Math.abs(x) - C + G, Math.abs(z) - C + G), y - H),
};
/** The hook: the part of the shell between two balls that belongs to this piece, hollowed from the core side, with a neck up to the body. */
function hook(p, planes, neck) {
  const r = ball(p), a = FT.cut + G, solid = meet(1.3, ...planes(p, a), r - FT.top, FT.bottom - r), cup = meet(1, ...planes(p, a + FT.wall), r - FT.top + FT.wall);
  return Math.min(Math.max(solid, -cup), meet(0.9, ...neck(p), r - FT.under - 2, FT.top - 1.6 - r));
}
const cornerPlanes = ([x, y, z], a) => [a - x, a - y, a - z], edgePlanes = ([x, y, z], a) => [Math.abs(x) - 2 * FT.cut + a, a - y, a - z];
/** Shallow panel in a hidden flank with a raised ring for the magnet; d: depth below the flank, a and b: coordinates in it. */
const panel = (d, a, b, r) => { const M = D.magnet; return Math.max(d - 0.4, meet(0.8, IN + 1.5 - a, a - TOP + 1.1, IN + 1.5 - b, b - TOP + 1.1), FT.under + 1.6 - r, M.r + 0.9 - Math.hypot(a - M.at, b - M.at)); };
const pocket = (d, a, b) => Math.max(d - 1.6, Math.hypot(a - D.magnet.at, b - D.magnet.at) - D.magnet.r - 0.06);

// ------------------------------------------------------------------ graphite bodies: hollow, stepped in where the coloured shells sit
/** zone: how far a point lies above the line where the shells end (positive = shell country). */
const body = (b, zone, r) => Math.max(meet(0.5, b, FT.under - r), Math.min(b + wall + 0.08, zone), -Math.max(b + wall + 1.7, FT.under + 1.8 - r));
export function cornerBody(p) {
  const [x, y, z] = p, r = ball(p), b = block.corner(p), z0 = Math.max(x, y, z) - TOP + HAIR; let s = body(b, z0, r);
  s = Math.max(s, -panel(x - IN, y, z, r), -panel(y - IN, x, z, r), -panel(z - IN, x, y, r), -pocket(x - IN, y, z), -pocket(y - IN, x, z), -pocket(z - IN, x, y));
  return Math.min(s, hook(p, cornerPlanes, ([u, v, w]) => [IN + 0.1 - u, IN + 0.1 - v, IN + 0.1 - w]));
}
export function edgeBody(p) {
  const [x, y, z] = p, r = ball(p), b = block.edge(p), z0 = Math.max(y, z) - TOP + HAIR, d = C - G - Math.abs(x);
  const s = Math.max(body(b, z0, r), -panel(d, y, z, r), -pocket(d, y, z));
  return Math.min(s, hook(p, edgePlanes, ([u, v, w]) => [Math.abs(u) - FT.cut + G + 0.1, IN + 0.1 - v, IN + 0.1 - w]));
}
/** The seat under a centre cap: a cup on a round stem, bored for the spring, with a floor the screw passes through. */
export function centreBody(p) {
  const [x, y, z] = p, r = ball(p), q = Math.hypot(x, z), b = block.centre(p), top = H - wall - 0.08, z0 = y - TOP + HAIR;
  const s = Math.max(meet(0.5, b, FT.under - r), Math.min(b + wall + 0.08, z0), y - top), stem = meet(0.5, q - CO.stem, FT.bottom + 0.2 - y, y - 22), dish = meet(0.8, Math.abs(x) - 6.2, Math.abs(z) - 6.2, CO.headY - 1.2 - y);
  return Math.max(Math.min(s, stem), -Math.max(q - CO.bore, CO.floor - y), -dish, CO.screw + 0.25 - q);
}

// ------------------------------------------------------------------ coloured shells: one per visible face, cut on the diagonal, so their joint runs along the middle of the bevel
const shell = (p, b, d, seams) => meet(0.12, b, d, -(b + wall), ...seams);
export const cornerShell = (p) => shell(p, block.corner(p), TOP - p[1], [(p[0] - p[1]) * Math.SQRT1_2 + HAIR, (p[2] - p[1]) * Math.SQRT1_2 + HAIR]);
export const edgeShell = (p) => shell(p, block.edge(p), TOP - p[1], [(p[2] - p[1]) * Math.SQRT1_2 + HAIR]);
export const centreCap = (p) => shell(p, block.centre(p), TOP - p[1], []);

/** The whole cube as one rounded block: for the stand that is shaped to it, and for the click on a face. */
export const whole = ([x, y, z]) => meet(lip, Math.abs(x) - H, Math.abs(y) - H, Math.abs(z) - H);

// ------------------------------------------------------------------ the stand's claws: a turned tulip, minus the cube, minus three round windows. World coordinates.
const S = D.stand, flare = (y) => { const t = (y - S.h) / (S.top - S.h); return S.neck + 1.6 * (1 - t) ** 3 + (S.crown - S.neck) * t ** 1.7; };
const windows = ([x, y, z]) => { let m = -Infinity; for (const a of [0, 120, 240]) { const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180), out = x * s + z * c, side = x * c - z * s; m = Math.max(m, out > 0 ? 11.8 - Math.hypot(side, y - S.top - 1.2) : -20); } return m; };
export const claws = (toCube) => (p) => meet(0.7, meet(0.7, Math.hypot(p[0], p[2]) - flare(p[1]), p[1] - S.top), S.h + 0.06 - p[1], Math.max(0.95 - whole(toCube(p)), windows(p)));
/** Silicone lining: the thin layer between claws and cube. */
export const lining = (toCube) => (p) => { const w = whole(toCube(p)); return Math.max(Math.hypot(p[0], p[2]) - flare(p[1]) + 0.35, p[1] - S.top + 0.3, S.h + 3 - p[1], windows(p) + 0.35, 0.06 - w, w - 0.88); };
