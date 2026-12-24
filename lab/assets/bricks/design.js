// The lighthouse as a list of bricks. This file is the only place that knows WHAT is built; bricks.js knows the parts, plan.js the rules.
//
// A placement is { t: type, c: colour key, x, z: middle of the brick in studs (rings: the ring's centre), y: underside in plates above the
// sea plate, r: quarter turns, part: which assembly it belongs to }. Write one by hand with
//   put('Jetty', 'plate 2x4', 'wood', 1, 3, 3, 1)    part, type, colour, LEFT-BACK CORNER CELL x and z after turning, y, quarter turns
//   mid('Boat', 'keel', 'red', 9, 7, 1)              the same, but x and z are the middle
// or let a generator write many: masonry() fills any outline with staggered bricks, wall() lays a rectangular course with corners that
// alternate, ring() a round one. All of them look at the course below and keep the joints apart.
import { rng, range } from '../../kit/index.js';
import { D } from './sheet.js';
import { T, RING, turn } from './bricks.js';

export function design() {
  const list = [], r = rng(20), key = (x, z, y) => `${x},${z},${y}`, studs = new Map(), full = new Map(); // studs on offer and cells taken, for the generators
  const free = (x, z, y) => studs.has(key(x, z, y)) && !full.has(key(x, z, y)) && !full.has(key(x, z, y + 1));
  function mid(part, t, c, x, z, y, q = 0) {
    const k = T(t), id = list.length; list.push({ id, part, t, c, x, z, y, r: ((q % 4) + 4) % 4 });
    for (const s of k.studs) { const [a, b] = turn(s, q); studs.set(key(Math.floor(x + a), Math.floor(z + b), y + k.h), id); }
    const cells = k.L && k.d ? range(Math.ceil(k.L) * Math.ceil(k.d), (i) => [i % Math.ceil(k.L) - k.L / 2 + 0.5, Math.floor(i / Math.ceil(k.L)) - k.d / 2 + 0.5]) : k.sockets;
    for (const s of cells) { const [a, b] = turn(s, q); for (let h = 0; h < k.h; h++) full.set(key(Math.floor(x + a), Math.floor(z + b), y + h), id); } return id;
  }
  function put(part, t, c, x, z, y, q = 0) { const k = T(t), odd = q % 2; return mid(part, t, c, x + (odd ? k.d : k.L) / 2, z + (odd ? k.L : k.d) / 2, y, q); }
  const below = (x, z, y) => full.get(key(x, z, y - 1));

  // ------------------------------------------------------------------ generators
  const SIZES = [[2, 6], [2, 4], [2, 3], [2, 2], [1, 4], [1, 3], [1, 2], [1, 1]];
  /** Fills a set of cells with one course of bricks. Prefers big ones that tie several bricks of the course below together. */
  function masonry(part, cells, y, colour, kind = 'brick') {
    const todo = new Set(cells.map(([x, z]) => key(x, z, 0))), has = (x, z) => todo.has(key(x, z, 0));
    for (const [x, z] of cells.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
      if (!has(x, z)) continue; let best = null;
      for (const [d, L] of SIZES) for (const q of [0, 1]) {
        if (d === L && q) continue; const w = q ? d : L, e = q ? L : d; let ok = true, grip = 0, cut = 0; const under = new Set();
        for (let i = 0; i < w && ok; i++) for (let k = 0; k < e; k++) { if (!has(x + i, z + k)) { ok = false; break; } const b = below(x + i, z + k, y); if (studs.has(key(x + i, z + k, y))) { grip++; under.add(b); } }
        if (!ok || !grip) continue;
        for (let k = 0; k < e; k++) for (const a of [x, x + w]) if (below(a - 1, z + k, y) !== below(a, z + k, y)) cut++; for (let i = 0; i < w; i++) for (const a of [z, z + e]) if (below(x + i, a - 1, y) !== below(x + i, a, y)) cut++; // joints that run on from below
        const s = w * e * 1.1 + Math.min(3, under.size - 1) * 1.6 - cut * 0.7 + r() * 1.5; if (!best || s > best.s) best = { s, d, L, q, w, e };
      }
      if (!best) continue; for (let i = 0; i < best.w; i++) for (let k = 0; k < best.e; k++) todo.delete(key(x + i, z + k, 0)); put(part, `${kind} ${best.d}x${best.L}`, colour(x, z), x, z, y, best.q);
    }
  }
  /** Splits a run of n cells into lengths so that joints miss the ones below; before(i) = is there a joint below before cell i. */
  function split(n, before, sizes = [4, 3, 2, 1, 6]) {
    let best = null; (function go(i, cost, out) { if (best && cost >= best.cost) return; if (i === n) { best = { cost, out }; return; } for (const s of sizes) if (i + s <= n) go(i + s, cost + 1 + (s === 1 ? 0.9 : 0) + (i + s < n && before(i + s) ? 4 : 0) + r() * 0.5, [...out, s]); })(0, 0, []); return best?.out ?? [];
  }
  /** One course of a rectangular wall one stud thick. Openings: [side, from, to] in cells from the left/back end; sides f b l r. */
  function wall(part, x0, z0, w, d, y, c, odd, openings = []) {
    const sides = { f: [x0, z0 + d - 1, 1, 0, w], b: [x0, z0, 1, 0, w], l: [x0, z0, 0, 1, d], r: [x0 + w - 1, z0, 0, 1, d] };
    for (const [side, [x, z, ax, az, n]] of Object.entries(sides)) {
      const long = (side === 'f' || side === 'b') !== odd, from = long ? 0 : 1, to = long ? n : n - 1, gaps = openings.filter((o) => o[0] === side); let a = from;
      while (a < to) { const g = gaps.find((o) => a >= o[1] && a < o[2]); if (g) { a = g[2]; continue; } const b = Math.min(to, ...gaps.filter((o) => o[1] > a).map((o) => o[1])), at = a; let i = a; for (const s of split(b - a, (k) => below(x + ax * (at + k - 1), z + az * (at + k - 1), y) !== below(x + ax * (at + k), z + az * (at + k), y))) { put(part, `brick 1x${s}`, c, x + ax * i, z + az * i, y, az); i += s; } a = b; }
    }
  }
  /** One course of a round wall. first: number of the stud after a joint; sizes: studs per piece; whole pieces are turned, never bent. */
  function ring(part, R, y, h, c, first, sizes, make = (s, n) => `arc ${R} ${s} ${n} ${h}`) { const [cx, cz] = [D.tower.x, D.tower.z], q = RING[R].cells.length; let i = first; for (const n of sizes) { const t = Math.floor(i / q); mid(part, make(i - t * q, n), c, cx, cz, y, -t); i += n; } }

  // ------------------------------------------------------------------ 0. the sea
  mid('Sea', 'base 20x28', 'sea', 0, 0, -1);

  // ------------------------------------------------------------------ 1. the island: three courses out of the map in D.island
  const at = (x, z) => D.island[z + 10]?.[x + 14] ?? '.', level = (x, z) => ({ '.': 0, c: 2 }[at(x, z)] ?? +at(x, z)), C = D.cottage, W = D.tower, J = D.jetty;
  const inCottage = (x, z) => x >= C.x && x < C.x + C.w && z >= C.z && z < C.z + C.d, onStack = (x, z) => x >= C.chimney.x && x < C.chimney.x + 2 && z >= C.chimney.z && z < C.chimney.z + 2;
  const path = (x, z) => x >= 1 && x <= 3 && z >= 0 && z <= 3, tower = (x, z) => Math.hypot(x + 0.5 - W.x, z + 0.5 - W.z) < 4.4 || (z === W.porch.z && x >= W.porch.x && x < W.porch.x + 4);
  const keepFlat = (x, z) => inCottage(x, z) || onStack(x, z) || path(x, z) || tower(x, z);
  const arch = (x, z) => z === 3 && x >= -9 && x <= -6;
  for (let k = 1; k <= 3; k++) {
    const y = 3 * k - 3, part = `Rock${k}`, solid = (x, z) => level(x, z) >= k && !(k === 1 && at(x, z) === 'c'), taken = new Set(), id = (x, z) => key(x, z, 0);
    const colour = () => (r() < 0.2) !== (k === 2) ? 'stone' : 'rock', open = (x, z) => solid(x, z) && level(x, z) === k && !keepFlat(x, z) && !(k === 2 && arch(x, z));
    if (k === 2) { put(part, 'arch 1x4', 'rock', -9, 3, 3); for (let x = -9; x <= -6; x++) taken.add(id(x, 3)); }
    const use = (cells) => cells.every(([x, z]) => solid(x, z) && !taken.has(id(x, z))) && cells.forEach(([x, z]) => taken.add(id(x, z))) === undefined;
    const every = (fn) => { for (let z = -10; z < 10; z++) for (let x = -14; x < 14; x++) fn(x, z); };
    // outer corners first, then the straight edges, both as 45 degree slopes; what is left gets plain bricks
    every((x, z) => { if (!open(x, z)) return; [[1, 1], [1, -1], [-1, -1], [-1, 1]].forEach(([a, b], q) => { if (solid(x + a, z) || solid(x, z + b) || !open(x - a, z) || !open(x, z - b)) return; if (use([[x, z], [x - a, z], [x, z - b], [x - a, z - b]])) put(part, 'corner 2x2', colour(), Math.min(x, x - a), Math.min(z, z - b), y, q); }); });
    [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(([a, b], q) => every((x, z) => {
      const edge = (i) => { const u = x + i * Math.abs(b), v = z + i * Math.abs(a); return open(u, v) && !solid(u + a, v + b) && solid(u - a, v - b) && !taken.has(id(u, v)) && !taken.has(id(u - a, v - b)); };
      let n = 0; while (n < 4 && edge(n)) n++; if (n < 1 || (n === 4 && r() < 0.3)) n = Math.min(n, 2); if (!n || r() < 0.07) return;
      if (use(range(n, (i) => [[x + i * Math.abs(b), z + i * Math.abs(a)], [x + i * Math.abs(b) - a, z + i * Math.abs(a) - b]]).flat())) put(part, `slope 2x${n}`, colour(), Math.min(x, x - a), Math.min(z, z - b), y, q);
    }));
    const rest = []; every((x, z) => { if (solid(x, z) && !taken.has(id(x, z))) rest.push([x, z]); }); masonry(part, rest, y, colour);
  }

  // ------------------------------------------------------------------ 2. the tower: rings of quarter pieces around a column of round bricks
  for (let y = 9; y < 63; y += 9) mid('Core', 'round 2x2 9', 'stone', W.x, W.z, y); mid('Core', 'round 2x2', 'stone', W.x, W.z, 63);
  const wins = W.windows.map(([y, a]) => ({ y, from: a === 90 ? 2 : 11 }));
  let joints = new Set(); const spare = (n, sizes = [3, 4, 2]) => { const all = []; (function go(k, out) { if (k === 0) all.push(out); for (const s of sizes) if (s <= k) go(k - s, [...out, s]); })(n, []); return all; };
  W.rings.forEach(([y, h, r0, r1, c], i) => {
    if (r0 !== r1) { ring(r0 > r1 ? 'TowerFoot' : 'Gallery', r0, y, h, c, 0, Array(4).fill(RING[r0].cells.length), () => `flare ${r0} ${r1} ${h}`); joints = new Set([0, 3, 6, 9]); return; }
    if (r0 === 4) return ring('TowerFoot', 4, y, h, c, i % 2 ? 2 : 4, [5, 5, 5, 5]);
    const part = y < 45 ? 'ShaftLow' : 'ShaftHigh', w = wins.find((q) => y >= q.y && y < q.y + 6); let best = null;
    if (w && y === w.y) ring(part, 3, y, 6, c, w.from, [2], (s, n) => `arcwin 3 ${s} 6`);
    for (let s = 0; s < (w ? 1 : 3); s++) for (const sizes of w ? spare(10) : [[3, 3, 3, 3]]) { const first = w ? w.from + 2 : s, cuts = []; let a = first; for (const n of sizes) { cuts.push(a % 12); a += n; } cuts.push(a % 12); const cost = [...new Set(cuts)].filter((q) => joints.has(q)).length * 3 + sizes.length + r(); if (!best || cost < best.cost) best = { cost, first, sizes, cuts }; }
    ring(part, 3, y, h, c, best.first, best.sizes); joints = new Set(best.cuts);
  });
  const P = W.porch; for (const y of [9, 12, 15]) for (const x of [P.x, P.x + 3]) put('TowerFoot', 'brick 1x1', 'white', x, P.z, y); put('TowerDoor', 'door 1x2', 'white', P.x + 1, P.z, 9); put('TowerFoot', 'cheese 1x4', 'red', P.x, P.z, 18);
  for (let t = 0; t < 4; t++) { mid('Gallery', 'gallery', 'rock', W.x, W.z, 66, t); mid('Gallery', 'rail', 'rock', W.x, W.z, 67, t); } ring('Gallery', 2, 67, 3, 'white', 1, [2, 2, 2, 2]);
  mid('Gallery', 'round 2x2', 'white', W.x, W.z, 67); mid('Gallery', 'turn', 'rock', W.x, W.z, 70); mid('Lamp', 'lens', 'rock', W.x, W.z, 71);
  for (let t = 0; t < 4; t++) mid('Lantern', 'pane', 'rock', W.x, W.z, 70, t); mid('Lantern', 'dot 4x4', 'rock', W.x, W.z, W.cap); mid('Lantern', 'roof', 'red', W.x, W.z, W.roof.y); mid('Lantern', 'cone 2x2', 'red', W.x, W.z, W.spire); mid('Lantern', 'finial', 'yellow', W.x, W.z, W.ball);

  // ------------------------------------------------------------------ 3. the cottage: four courses, door and windows, chimney, what is inside, and a roof that lifts off
  const [cx, cz, cy] = [C.x, C.z, C.y], door = ['f', C.door - cx, C.door - cx + 2], win = ['f', C.window - cx, C.window - cx + 2], back = ['b', 3, 5], side = ['r', 3, 5];
  range(4, (k) => { if (k === 0) put('CottageDoor', 'door 1x2', 'white', C.door, cz + 5, cy); if (k === 1) { put('Cottage', 'window 1x2', 'rock', C.window, cz + 5, cy + 3); put('Cottage', 'window 1x2', 'rock', cx + 3, cz, cy + 3, 2); put('Cottage', 'window 1x2', 'rock', cx + 7, cz + 3, cy + 3, 1); } wall('Cottage', cx, cz, C.w, C.d, cy + 3 * k, 'white', k % 2 === 1, [...(k < 3 ? [door] : []), ...(k === 1 || k === 2 ? [win, back, side] : [])]); });
  for (let y = cy; y < C.chimney.top; y += 3) put('Chimney', 'brick 2x2', (y - cy) % 9 === 3 ? 'stone' : 'rock', C.chimney.x, C.chimney.z, y); put('Chimney', 'round 1x1 1', 'red', C.chimney.x, C.chimney.z + 1, C.chimney.top); put('Chimney', 'round 1x1 1', 'red', C.chimney.x + 1, C.chimney.z, C.chimney.top);
  put('Inside', 'plate 2x3', 'wood', 5, -5, cy); put('Inside', 'tile 2x2', 'red', 5, -5, cy + 1); put('Inside', 'tile 1x2', 'white', 7, -5, cy + 1, 1); put('Inside', 'round 1x1', 'wood', 3, -4, cy); put('Inside', 'coin 2x2', 'wood', 2, -5, cy + 3); put('Inside', 'dot 1x1', 'red', 4, -3, cy); put('Inside', 'brick 1x1', 'rock', 7, -3, cy); put('Inside', 'coin 1x1', 'yellow', 7, -3, cy + 3);
  const ry = C.roofY, row = (sizes, y, z, q, kind, c = 'red') => { let x = cx; for (const s of sizes) { put('Roof', `${kind} 2x${s}`, c, x, z, y, q); x += s; } };
  row([6, 2], ry, cz - 1, 0, 'plate', 'rock'); row([2, 6], ry, cz + 1, 0, 'plate', 'rock'); row([6, 2], ry, cz + 3, 0, 'plate', 'rock'); row([2, 6], ry, cz + 5, 0, 'plate', 'rock');
  [[4, 4], [3, 2, 3], [4, 4]].forEach((s, k) => { const y = ry + 1 + 3 * k; row(s, y, cz + 5 - k, 0, 'slope'); row(s, y, cz - 1 + k, 2, 'slope'); if (k < 2) for (const x of [cx, cx + C.w - 1]) put('Roof', `brick 1x${4 - 2 * k}`, 'white', x, cz + 1 + k, y, 1); }); row([3, 2, 3], ry + 10, cz + 2, 0, 'ridge');

  // ------------------------------------------------------------------ 4. the jetty
  const [jx, jz, jy] = [J.x, J.z, J.y]; for (const z of [5, 8]) for (const x of [jx, jx + 2]) put('Jetty', 'round 1x1', 'wood', x, z, 0);
  put('Jetty', 'plate 1x1', 'wood', jx, jz, jy); put('Jetty', 'plate 1x6', 'wood', jx, jz + 1, jy, 1); put('Jetty', 'plate 2x4', 'wood', jx + 1, jz, jy, 1); put('Jetty', 'plate 2x3', 'wood', jx + 1, jz + 4, jy, 1);
  for (let i = 0; i < J.l; i++) put('Jetty', i % 3 ? 'tile 1x3' : i ? 'plate 1x3' : 'tile 1x3', 'wood', jx, jz + i, jy + 1); for (const z of [jz + 3, jz + 6]) for (const x of [jx, jx + 2]) put('Jetty', 'round 1x1', 'wood', x, z, jy + 2); put('Gull', 'gull', 'white', jx + 2, jz + 6, jy + 5);

  // ------------------------------------------------------------------ 5. the boat, on a ball joint
  const b = D.boat; mid('Water', 'ball', 'aqua', b.x, b.z, 0); mid('Boat', 'keel', 'red', b.x, b.z, 1);
  put('Boat', 'plate 2x4', 'yellow', 5, 5, 2, 1); put('Boat', 'plate 2x4', 'yellow', 7, 5, 2, 1); put('Boat', 'plate 1x4', 'yellow', 9, 5, 2, 1); put('Boat', 'bow 4x3', 'yellow', 10, 5, 2);
  put('Boat', 'brick 1x4', 'yellow', 5, 5, 3); put('Boat', 'brick 1x1', 'yellow', 9, 5, 3); put('Boat', 'brick 1x1', 'yellow', 5, 8, 3); put('Boat', 'brick 1x4', 'yellow', 6, 8, 3); put('Boat', 'brick 1x2', 'yellow', 5, 6, 3, 1);
  put('Boat', 'brick 2x2', 'white', 7, 6, 3); put('Boat', 'tile 1x2', 'wood', 6, 6, 3, 1); put('Boat', 'tile 1x2', 'wood', 9, 6, 3, 1); put('Boat', 'window 1x2', 'white', 7, 7, 6); put('Boat', 'window 1x2', 'white', 7, 6, 6, 2); put('Boat', 'tile 2x2', 'red', 7, 6, 12);
  put('Boat', 'tile 1x4', 'white', 5, 8, 6); put('Boat', 'tile 1x4', 'white', 5, 5, 6); put('Boat', 'tile 1x2', 'white', 9, 5, 6); put('Boat', 'tile 1x2', 'white', 9, 8, 6); put('Boat', 'tile 1x2', 'white', 5, 6, 6, 1); put('Boat', 'flag', 'red', 10, 6, 6); put('Boat', 'coin 1x1', 'rock', 10, 7, 6); put('Boat', 'coin 1x1', 'white', 11, 7, 6); put('Boat', 'coin 1x1', 'white', 11, 6, 6);

  // ------------------------------------------------------------------ 6. foam, waves, steps, a fence, something green
  const clear = (x, z, w, d, y) => range(w * d, (i) => free(x + (i % w), z + Math.floor(i / w), y) && !(y > 0 && tower(x + (i % w), z + Math.floor(i / w)))).every(Boolean) && !(y === 0 && z + d > 4 && x + w > 4 && x < 14 && z > 3); // the boat needs the water around it
  for (const [x, z, n] of [[-13, 3, 3], [-12, 9, 4], [-8, 7, 3], [-3, 8, 3], [11, 1, 2], [-4, -10, 3], [6, -10, 4], [-14, -5, 2], [-7, 9, 2], [12, -7, 2]]) if (clear(x, z, n, 1, 0)) put('Water', `plate 1x${n}`, 'aqua', x, z, 0);
  for (const [x, z, q] of [[-13, 0, 0], [-10, 7, 0], [-3, 5, 0], [-6, 6, 0], [11, 3, 0], [-1, 9, 0]]) if (clear(x, z, 2, 1, 0)) put('Water', 'wave', r() < 0.55 ? 'aqua' : 'white', x, z, 0, q);
  const shore = []; for (let z = -10; z < 10; z++) for (let x = -14; x < 14; x++) if (!level(x, z) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, c]) => level(x + a, z + c))) shore.push([x, z]);
  for (const [x, z] of shore) if (r() < 0.36 && clear(x, z, 1, 1, 0)) put('Water', 'dot 1x1', r() < 0.7 ? 'white' : 'aqua', x, z, 0);
  put('Garden', 'tile 1x2', 'stone', 2, 0, cy); put('Garden', 'tile 1x2', 'stone', 2, 1, cy); put('Garden', 'tile 1x2', 'stone', 2, 2, 3); if (clear(5, 0, 4, 1, cy)) put('Garden', 'fence', 'white', 5, 0, cy);
  // grass on whatever studs are still free on the rock: a plate or two, most with a tuft on it, more at the front than at the back
  const spots = []; for (let z = -9; z < 7; z++) for (let x = -13; x < 13; x++) for (const y of [3, 6, 9]) if (level(x, z) * 3 === y && !path(x, z) && !tower(x, z) && free(x, z, y)) spots.push([x, z, y, r() + z * 0.035]); spots.sort((a, c) => c[3] - a[3]);
  let g = 0; for (const [d, L, tuft] of [[2, 2, 2], [1, 3, 1], [2, 2, 1], [1, 2, 1], [1, 3, 1], [1, 2, 0], [2, 2, 1], [1, 2, 1], [1, 1, 1], [1, 2, 1]]) {
    const q = g++ % 2, [w, e] = q ? [d, L] : [L, d], s = spots.find(([x, z, y]) => clear(x, z, w, e, y)); if (!s) continue; const [x, z, y] = s; put('Garden', `plate ${d}x${L}`, 'green', x, z, y, q); for (let i = 0; i < tuft; i++) put('Garden', 'tuft', 'green', x + (i ? w - 1 : 0), z + (i ? e - 1 : 0), y + 1);
  }
  for (let i = 0; i < 2; i++) { const s = spots.filter(([, z]) => z < -4).find(([x, z, y]) => clear(x, z, 2, 2, y)) ; if (s) { put('Garden', 'round 2x2', 'green', s[0], s[1], s[2]); put('Garden', 'cone 2x2', 'green', s[0], s[1], s[2] + 3); } }
  return list;
}
