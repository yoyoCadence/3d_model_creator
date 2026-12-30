// The castings as distance fields: body, bonnet, cap, and the piece of vessel wall. The passages come first (the sand cores), the outside is those cores plus a wall.
// Flange faces, bolt holes and threaded bores are left open here (keep) and closed by turned and drilled pieces in model.js, so machined surfaces stay truly round.
import * as K from '../../kit/index.js';
import { D } from './sheet.js';
const { castMesh, sdf, roundPoly } = K;

const ON = 0.09; // a triangle this close to a machined plane lies in it: a turned piece replaces it
const cylY = (r, y0, y1, x = 0, z = 0) => (p) => Math.max(Math.hypot(p[0] - x, p[2] - z) - r, y0 - p[1], p[1] - y1);
const cylX = (r, x0, x1, y, z = 0) => (p) => Math.max(Math.hypot(p[1] - y, p[2] - z) - r, x0 - p[0], p[0] - x1);
const roundCyl = (r, y0, y1, k) => (p) => { const a = Math.hypot(p[0], p[2]) - r + k, b = Math.abs(p[1] - (y0 + y1) / 2) - (y1 - y0) / 2 + k; return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - k; };
/** Solid of revolution from a closed outline [r, y]: exact distance to the outline, negative inside. */
function turned(loop) {
  const E = loop.map((a, i) => { const b = loop[(i + 1) % loop.length], e = [b[0] - a[0], b[1] - a[1]]; return [a[0], a[1], e[0], e[1], e[0] ** 2 + e[1] ** 2 || 1, b[1]]; });
  return (p) => { const r = Math.hypot(p[0], p[2]), y = p[1]; let d = 1e9, s = 1; for (const [ax, ay, ex, ey, L, by] of E) { const wx = r - ax, wy = y - ay, t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / L)), q = (wx - ex * t) ** 2 + (wy - ey * t) ** 2; if (q < d) d = q; if ((ay > y) !== (by > y) && r < ax + ex * (y - ay) / ey) s = -s; } return s * Math.sqrt(d); };
}

/** Cuts a mesh exactly at a plane (axis k, position at) and keeps the side where s·(coordinate − at) ≤ 0: a turned bore can then start right there, without a gap that would show in the section. */
function slice(g, k, at, s) {
  const A = ['position', 'normal', 'uv'].map((n) => g.attributes[n]), V = A.map((a) => [...a.array]), size = [3, 3, 2], ix = g.index.array, out = [], d = (i) => s * (V[0][i * 3 + k] - at);
  const mix = (i, j) => { const t = d(i) / (d(i) - d(j)); V.forEach((v, q) => { for (let c = 0; c < size[q]; c++) v.push(v[i * size[q] + c] + (v[j * size[q] + c] - v[i * size[q] + c]) * t); }); return V[0].length / 3 - 1; };
  for (let i = 0; i < ix.length; i += 3) { const t = [ix[i], ix[i + 1], ix[i + 2]], p = []; for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3]; if (d(a) <= 0) p.push(a); if (d(a) < 0 !== d(b) < 0 && d(a) * d(b) < 0) p.push(mix(a, b)); } for (let e = 2; e < p.length; e++) out.push(p[0], p[e - 1], p[e]); }
  const G = new K.THREE.BufferGeometry(); ['position', 'normal', 'uv'].forEach((n, q) => G.setAttribute(n, new K.THREE.Float32BufferAttribute(V[q], size[q]))); G.setIndex(out); return G;
}
/** Grid size and start so that two machined planes a < b both lie just outside a grid layer. A plane in the middle of a cell loses pieces of its edge. */
const fit = (a, b, cell) => { const n = Math.round((b - a - 0.3) / cell) || 1; return { cell: (b - a - 0.3) / n, from: (y) => a + 0.15 - Math.ceil((a + 0.15 - y) / ((b - a - 0.3) / n)) * (b - a - 0.3) / n }; };

/** Body in valve coordinates: inlet face y = 0, axis x = z = 0, outlet towards +x. */
export function bodyGeo(cell) {
  const B = D.body, O = D.outlet, back = D.B - O.t, [ri, y0, y1] = B.cavity, pin = B.pin, dr = B.drain, c = Math.sin(dr.turn * K.RAD), s = Math.cos(dr.turn * K.RAD);
  const cores = sdf.blend(12, roundCyl(ri, y0, y1 + 40, 9), cylX(O.bore / 2, 0, 200, D.A)), hole = sdf.capsule([0, dr.y, 0], [100 * c, dr.y, 100 * s], 7.5);
  const bowl = roundCyl(B.bowl[3], 58, 210, 26), tube = cylX(O.bore / 2 + 11, 0, 200, D.A), neck = cylY(B.neck - 2, 0, 100);
  const skin = sdf.blend(20, sdf.blend(26, bowl, neck), tube), bosses = sdf.union(cylX(pin.r, -pin.x, -40, pin.y), (p) => Math.max(Math.hypot(p[0] * s - p[2] * c, p[1] - dr.y) - dr.r, 20 - (p[0] * c + p[2] * s), p[0] * c + p[2] * s - dr.out));
  const slabs = sdf.union((p) => p[1] - D.inlet.y[1], (p) => back - p[0]), outer = sdf.blend(8, sdf.blend(9, skin, bosses, cylY(B.top[0], B.top[1], B.top[2])), slabs);
  const cavities = sdf.union(cores, hole, cylY(B.bore, -50, 90), cylY(B.ledge[0], B.ledge[1], 400), cylX(5.2, -90, -30, pin.y)), solid = (p) => Math.max(outer(p), p[1] - B.top[2], -cavities(p));
  const q = fit(B.top[1], B.top[2], cell), c1 = q.cell;
  return slice(castMesh(solid, [[-85, back + 3 * c1], [q.from(27), B.top[2] + 6], [-88, 88]], c1, { keep: (x, y, z) => y < B.top[2] - ON && (y > D.inlet.y[1] + 0.4 || (y > D.inlet.y[1] - 0.4 && Math.hypot(x, z) < 53 && Math.hypot(x, z) > B.bore + 1)) && (x < back - 0.4 || Math.hypot(y - D.A, z) < O.bore / 2 + 0.6 || (x < back + 0.4 && Math.hypot(y - D.A, z) < 62.5)) }), 0, back + 0.03, 1);
}

export function bonnetGeo(cell) {
  const N = D.bonnet, v = N.vent, f1 = N.y[1];
  const out = turned(roundPoly([[0, 190], [N.barrel, 190], ...N.out, [N.top[0], N.top[1]], [N.top[0], N.top[2]], [0, N.top[2]]], [0, 0, 20, 16, 10, 5, 3, 0, 0, 0, 0], 4));
  const hollow = turned(roundPoly([[0, 150], [N.inside, 150], ...N.hollow, [0, N.roof[1]]], [0, 0, 14, 10, 3, 0], 4)), slab = (p) => p[1] - f1;
  const solid = (p) => Math.max(sdf.blend(8, sdf.blend(7, out, cylX(v.r, -v.x, -20, v.y)), slab)(p), -hollow(p), N.thread - Math.hypot(p[0], p[2]), -Math.max(Math.hypot(p[1] - v.y, p[2]) - 8, p[0] + 30));
  const q = fit(N.top[1], N.top[2], cell), c1 = q.cell;
  return slice(castMesh(solid, [[-70, 60], [q.from(f1 - 2.5 * c1), N.top[2] + 5], [-60, 60]], c1, { keep: (x, y, z) => { const r = Math.hypot(x, z); return y < N.top[2] - ON && (y > f1 + 0.4 || r < N.inside + 0.6 || (y > f1 - 0.4 && r < 57)) && !(r < N.thread + 0.3 && y > N.roof[1] + 0.4); } }), 1, f1 - 0.03, -1);
}

export function capGeo(cell) {
  // the neck is cast 3 mm thin: the turned collar in model.js gives it its size, so the coarse mesh never shows through
  const s = D.shaft, r = [0, 0, 0, 0, 0, 0, 4, 6, 6, 8, 10, 10, 8, 5, 3, 0, 0, 0, 0, 6, 8, 8, 8, 6], L = D.cap.map(([q, y]) => [y > 511 && q > 15 ? 15.4 : q, y]), out = turned(roundPoly([[0, L[0][1]], ...L.slice(1, 17), [0, 524]], [0, ...r.slice(1, 17), 0], 3)), hollow = turned(roundPoly([[0, 380], [25.2, 380], ...L.slice(19).reverse(), [0, L[18][1]]], [0, 0, 6, 8, 8, 8, 6, 0], 3));
  const boss = (p) => Math.max(Math.hypot(p[1] - s.y, p[2] - s.z) - s.box[0], s.box[1] - p[0], p[0]), bore = (p) => Math.max(Math.hypot(p[1] - s.y, p[2] - s.z) - s.r - 0.25, p[0] + 10);
  const solid = (p) => Math.max(sdf.blend(6, out, boss)(p), -hollow(p), -bore(p), p[1] > 505 ? 8.1 - Math.hypot(p[0], p[2]) : -1e3), y0 = L[0][1];
  return castMesh(solid, [[-60, 50], [y0 - 3, 527], [-50, 50]], cell, { keep: (x, y, z) => { const q = Math.hypot(x, z); return y > y0 + ON && !(Math.abs(y - 414) < ON && q > 34.2) && !(q > 44.6 && y < 414.6) && !(q < 9 && y > 505) && y < 515; } });
}

/** Piece of the vessel wall: a cylinder shell with rounded plan corners and the hole for the nozzle. Two meshes: the rolled skin and the sawn edges. */
export function shellGeo(cell) {
  const S = D.shell, cy = S.top - S.R, plan = sdf.box([0, 0, 0], [S.hx, 1e4, S.hz], S.round), ring = (p) => Math.abs(Math.hypot(p[0], p[1] - cy) - S.R + S.t / 2) - S.t / 2, hole = cylY(D.neck.od / 2 + 0.1, 0, 200);
  const solid = (p) => Math.max(ring(p), plan([p[0], 0, p[2]]), -hole(p)), box = [[-S.hx - 6, S.hx + 6], [-4, S.top + 5], [-S.hz - 6, S.hz + 6]], edge = (x, y, z) => plan([x, 0, z]) > -0.35;
  return [castMesh(solid, box, cell, { keep: (x, y, z) => !edge(x, y, z) }), castMesh(solid, box, cell, { keep: edge })];
}
