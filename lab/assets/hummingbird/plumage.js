// Feathers: small ones laid over the body in rows like tiles, and long ones with a shaft and two vanes for wings and tail.
import * as K from '../../kit/index.js';
import { D } from './size.js';
import { spine, cover } from './pose.js';
import { arm, neighbour, REACH } from './wing.js';
const { THREE, lerp, clamp, smooth, TAU } = K, { sin, cos, max, min, abs, PI, hypot, sqrt } = Math;
const rows = K.table(D.body), X0 = D.body[0][0], X1 = D.body.at(-1)[0];
/** Point on the outside of the plumage: x along the body, a around it (0 = back, a quarter turn = left side). */
export function skin(x, a, d = 0) { const [cy, h, w] = rows(clamp(x, X0, X1)), c = cos(a), s = sin(a), e = 0.94; return [x, cy + (h + d) * Math.sign(c) * abs(c) ** e, (w + d) * Math.sign(s) * abs(s) ** e]; }
const V = (p) => new THREE.Vector3(...p), hex = (c) => new THREE.Color(c).toArray(), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * clamp(t));
const C = { green: hex('#1c7a41'), gold: hex('#758a26'), teal: hex('#0d6a52'), dusk: hex('#4d5b45'), black: hex('#0c0d0c'), ruby: hex('#e00a34'), fire: hex('#ff4a1c'), wine: hex('#8c0430'), white: hex('#eceae0'), grey: hex('#a9a99c'), buff: hex('#c9bfa2') };
const n1 = K.noise(5), n2 = K.noise(9);
/** What grows at a place of the skin: which coat, its colour, how long the feathers are. */
export function coat(x, a) {
  const [, y, z] = skin(x, a), up = cos(a), eye = D.head.eye, spot = D.head.spot, wob = n1(x * 0.35, a * 2.1) * 0.8;
  if (hypot(x - spot[0], (y - spot[1]) * 1.25) < 0.85 && abs(z) > 2) return { coat: 'pale', color: C.white };                    // the small white spot behind the eye
  if (x < -29.3 && y < 2.9) return { coat: 'dark', color: C.black };
  const throat = x < -16.4 + wob * 0.7 && y < lerp(0.9, -0.9, smooth(-24.5, -16, x)) + wob * 0.25;
  if (throat) { const f = clamp(0.35 + n2(x * 0.5, a * 3) * 0.7); return { coat: 'ruby', color: mix(C.ruby, f > 0.62 ? C.fire : C.wine, abs(f - 0.45) * 0.9) }; }
  if (x < lerp(-20.4, -21.8, smooth(1, 4, y)) && y < eye[1] + 0.75 && abs(z) > 1.4) return { coat: 'dark', color: mix(C.black, C.dusk, 0.12) };
  const low = -up + 0.12 * wob;                                                                                     // -1 on the back, 1 on the belly
  if (x < -9.5 && x > -19.5 && low > lerp(0.12, 0.42, smooth(-17, -10, x))) return { coat: 'pale', color: mix(C.white, C.grey, 0.12 + 0.25 * abs(wob)) };   // the white half collar below the ruby
  const side = smooth(0.3, 0.78, low + 0.3 * smooth(-3, -10, x)); if (side > 0.55) return { coat: 'pale', color: mix(mix(C.grey, C.white, clamp(0.25 + smooth(0.6, 0.98, low) * 0.6 + (x > 11 ? 0.5 : 0))), C.dusk, 0.35 * (1 - smooth(0.55, 0.95, side))) };
  const g = clamp(0.5 + 0.55 * n2(x * 0.22, a * 1.3)); return { coat: 'green', color: mix(mix(C.green, mix(C.gold, C.teal, smooth(-13, -21, x + 3 * wob)), g * 0.7), C.dusk, side * 0.8) };
}
const LONG = K.table([[-33.4, 0.9], [-31, 0.85], [-28, 1.4], [-22, 1.85], [-16, 2.1], [-9, 3.0], [0, 3.6], [8, 3.6], [15, 3.3], [19.4, 3.0]]);
/** One tile: rooted at p, lying along t (towards the tail) with the face n, length l, half width w, round at the end. soft: how far the light follows the body and not the tile. */
function tile(out, p, t, n, l, w, col, lift, seg, soft = 0.5) {
  const b = new THREE.Vector3().crossVectors(t, n), base = out.pos.length / 3, dark = mix(col, [0.02, 0.025, 0.02], 0.6), S = seg > 2 ? [-1, -0.5, 0, 0.5, 1] : [-1, 0, 1], M = S.length;
  for (let i = 0; i <= seg; i++) { const u = i / seg, half = w * (0.5 + 0.5 * smooth(0, 0.45, u)) * (1 - 0.12 * u * u);
    for (const s of S) { const c = l * (u - 0.42 * s * s * u * u), h = l * (lift * u - 0.1 * u * u) - half * 0.2 * s * s, slope = lift - 0.2 * u, o = p.clone().addScaledVector(t, c).addScaledVector(b, s * half).addScaledVector(n, h), nn = n.clone().addScaledVector(t, -slope * (1 - soft)).addScaledVector(b, s * 0.4 * (1 - soft)).normalize(); out.pos.push(o.x, o.y, o.z); out.nor.push(nn.x, nn.y, nn.z); out.col.push(...mix(dark, col, smooth(0.08, 0.55, u) * (1 - 0.12 * abs(s)))); out.uv.push((s + 1) / 2, u); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < M - 1; j++) { const q = base + i * M + j; out.idx.push(q, q + 1, q + M, q + 1, q + M + 1, q + M); }
}
const empty = () => ({ pos: [], nor: [], col: [], uv: [], idx: [] });
export function build(o) { if (!o.pos.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3)); g.setIndex(o.idx); return g; }
/** The whole coat, split down the middle: { L: { green, ruby, pale, dark }, R: … }, each a list of pieces for Rig.coat. */
export function dress(detail) {
  const R = K.rng(17), out = { L: {}, R: {} }, seg = detail > 0.7 ? 4 : 2, eye = D.head.eye; let x = X1 + 0.6, row = 0;
  const get = (s, c) => out[s][c] ??= empty();
  while (x > X0 + 0.15) {                                                                              // from the tail to the bill: every row covers the roots of the one behind it
    const l = LONG(x) / max(0.62, detail ** 0.5), [, h, w] = rows(clamp(x, X0, X1)), wide = l * 0.44, count = max(5, Math.round(PI * (h + w) / (wide * 1.22)));
    for (let i = 0; i < count; i++) {
      const a = TAU * (i + (row % 2) * 0.5 + (R() - 0.5) * 0.3) / count, xx = clamp(x + (R() - 0.5) * l * 0.16, X0, X1), q = coat(xx, a), p = V(skin(xx, a, -0.12)), back = V(skin(min(X1, xx + 0.5), a)), t = back.sub(V(skin(xx - 0.5, a))).normalize(), round = V(skin(xx, a + 0.03)).sub(V(skin(xx, a - 0.03))).normalize(), n = new THREE.Vector3().crossVectors(round, t).normalize(); if (n.dot(V([0, p.y - rows(xx)[0], p.z])) < 0) n.negate();
      const de = hypot(p.x - eye[0], p.y - eye[1]); if (abs(p.z) > 2.6 && de < D.head.eyeR * 0.92) continue; if (xx > 14 && abs(p.y) < 0.1) continue;
      const f = q.coat === 'ruby', w = q.coat === 'pale', small = de < 3.2 ? 0.72 : 1, L = l * small * (f ? 1.12 : w ? 1.3 : 1.08) * (0.9 + 0.2 * R()) * (xx > 14 ? (w ? 0.75 : lerp(1, 1.9, smooth(14, 17, xx))) : 1), vary = w ? 0.16 : 0.3, tw = (R() - 0.5) * 0.24, dir = t.clone().addScaledVector(round, tw).normalize();
      tile(get(p.z >= 0 ? 'L' : 'R', q.coat), p, dir, n, L, L * (f ? 0.5 : w ? 0.36 : 0.43), q.color.map((c) => c * (1 - vary / 2 + vary * R())), (w ? 0.21 : 0.2) + 0.05 * R(), seg, w ? 0.55 : f ? 0.12 : 0.3);
    }
    x -= l * 0.4; row++;
  }
  return Object.fromEntries(Object.entries(out).map(([s, m]) => [s, Object.fromEntries(Object.entries(m).map(([c, o]) => [c, [{ g: build(o), w: s === 'L' ? cover : spine }]]))]));
}
/** The skin below the feathers, one half, coloured like them, so that no light shows between the tiles. */
export function lining(side, n) {
  const g = K.surface((u, v) => skin(lerp(X0, X1, u), side * PI * v, -0.42), n(40, 14), n(18, 8), {}), P = g.attributes.position; if (side < 0) K.orient(g);
  return K.tint(g, ([x, y, z]) => { const a = Math.atan2(z / rows(x)[2], (y - rows(x)[0]) / rows(x)[1]), q = coat(x, a); return new THREE.Color(...mix(q.color, [0.02, 0.025, 0.02], 0.55)); });
}

/** Small feathers on the arm: green above, grey below. Rows run along the arm, each covers the roots of the row behind it. */
export function sleeve(side, inner, detail) {
  const R = K.rng(23), sets = new Map(), seg = detail > 0.7 ? 4 : 2, t0 = side > 0 ? 'L' : 'R', lines = [[82, 2.3], [58, 2.4], [32, 2.4], [6, 2.2], [-22, 1.9], [-50, 1.5], [-76, 1.2], [98, 3.0], [126, 2.6], [156, 2.2], [188, 1.9], [222, 1.5], [252, 1.1]];
  for (const [deg, l0] of lines) {
    const a = deg * K.RAD, top = cos(a) > 0, n = Math.round(24 * max(0.6, detail)); for (let i = 0; i < n; i++) {
      const r = lerp(REACH[0] + 0.2, REACH[1] - 0.6, (i + 0.5 + (R() - 0.5) * 0.4) / n), far = 1 - 0.45 * smooth(6, 17, r), l = l0 * far * (0.9 + 0.2 * R()), p = V(arm(r, a, 0)), out1 = V(arm(r + 0.1, a, 0)).sub(V(arm(r - 0.1, a, 0))).normalize(), around = V(arm(r, a + 0.05, 0)).sub(V(arm(r, a - 0.05, 0))).normalize(), nn = new THREE.Vector3().crossVectors(out1, around).normalize(); if (nn.y * cos(a) + nn.x * sin(a) < 0) nn.negate();
      const [joint, angle] = neighbour(r), way = lerp(angle, 86, 0.35) * K.RAD, t = new THREE.Vector3(sin(way), 0, cos(way)); t.addScaledVector(nn, -nn.dot(t)).normalize(); const c = top ? mix(mix(C.green, C.gold, 0.25 + 0.3 * R()), C.dusk, smooth(9, 17, r) * 0.75) : mix(C.dusk, C.green, 0.25 + 0.2 * R()).map((v) => v * 0.75);
      const key = (r < 2.2 ? inner : joint + t0) + (top ? '+' : '-'); if (!sets.has(key)) sets.set(key, empty()); tile(sets.get(key), p, t, nn, l, l * 0.42, c.map((v) => v * (0.85 + 0.3 * R())), 0.22, seg, 0.5);
    }
  }
  return ['+', '-'].map((top) => [...sets].filter(([k]) => k.endsWith(top)).map(([k, o]) => { const g = build(o); if (side < 0) mirrorZ(g); return { g, w: k.slice(0, -1) }; }));
}

/**
 * A flight feather in the plane of the wing. from, to: [x, z] of root and tip; half: half width; lead: share of the width in front of the shaft;
 * bow: how far the shaft curves to the tail (part of the length); y: height. at(u, w): point beside the shaft, width(u): half width there.
 */
export function plan(from, to, half, { lead = 0.34, bow = 0.04, y = 0, dome = 0.05, point = 0.5, root = 0 } = {}) {
  const d = [to[0] - from[0], to[1] - from[1]], l = hypot(...d), f = [d[0] / l, d[1] / l], b = [f[1], -f[0]], front = b[0] < 0 ? 1 : -1;     // front: towards the bill (-x)
  const at = (u, w) => { const e = front * (w - bow * l * 4 * u * (1 - u)); return [from[0] + f[0] * l * u + b[0] * e, y - dome * w * w + 0.012 * l * sin(PI * u), from[1] + f[1] * l * u + b[1] * e]; };
  const width = (u) => half * (root + (1 - root) * smooth(0.02, 0.24, u)) * sqrt(max(0, 1 - max(0, (u - point) / (1 - point)) ** 2.4)) + 0.02;
  return { at, width, l, lead, vane: (u, s) => at(u, 2 * width(u) * (s < 0.5 ? (1 - s * 2) * lead : -(s * 2 - 1) * (1 - lead))) };
}
export function quill(from, to, half, { side = 1, n = 14, across = 3, r = 0.2, ...o } = {}) {
  const F = plan(from, to, half, o), m = across * 2 + 1, k = max(4, n >> 1), g = K.grid(K.range(n + 1, (i) => K.range(m, (j) => F.vane(i / n, j / (m - 1)))), {}), uv = g.attributes.uv; for (let i = 0; i <= n; i++) for (let j = 0; j < m; j++) uv.setXY(i * m + j, j / (m - 1), i / n * F.l / 30);
  K.smoothNormals(g); if (g.attributes.normal.getY(Math.floor(g.attributes.normal.count / 2)) < 0) flip(g); if (side < 0) mirrorZ(g);
  return { vane: g, shaft: K.sweep(K.range(k + 1, (i) => { const p = F.at(i / k * 0.97, 0); return [p[0], p[1] + 0.01, p[2] * side]; }), { r: (u) => lerp(r, r * 0.22, u), seg: k, ring: 4 }) };
}
export function flip(g) { const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } const n = g.attributes.normal; for (let k = 0; k < n.count; k++) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k)); return g; }
export function mirrorZ(g) { const p = g.attributes.position, n = g.attributes.normal; for (let k = 0; k < p.count; k++) { p.setZ(k, -p.getZ(k)); n.setZ(k, -n.getZ(k)); } const i = g.index.array; for (let k = 0; k < i.length; k += 3) { const t = i[k]; i[k] = i[k + 1]; i[k + 1] = t; } return g; }

/** Barbs: fine slanting lines, a pale shaft line, darker towards the trailing half. */
export function vanePaint({ base = [0.17, 0.155, 0.16], edge = [0.30, 0.275, 0.28], gloss = [0.2, 0.17, 0.26], seed = 3 } = {}) {
  const no = K.noise(seed), W = 256, H = 512, line = (u, v) => { const s = abs(u - 0.5) * 2; return Math.sin((v * 90 - s * 17) * TAU * 0.5) * 0.5 + 0.5; };
  const map = K.texture(K.pixels(W, H, (u, v) => { const s = abs(u - 0.5) * 2, l = line(u, v), split = smooth(0.62, 0.86, no((v * 26 - s * 4.4), u > 0.5 ? 3 : 8)), t = clamp(0.25 * l + 0.55 * smooth(0.5, 1, s) + 0.5 * split * smooth(0.35, 1, s)); return mix(mix(base, gloss, 0.5 + 0.5 * no(u * 3, v * 5)), edge, t); }), { color: true });
  const bump = K.normals(W, H, (u, v) => line(u, v) * 0.5 + (abs(u - 0.5) < 0.012 ? 1.2 : 0), 1.2); return { map, normalMap: bump };
}
