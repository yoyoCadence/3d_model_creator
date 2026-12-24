// Proof of the movement, without a browser: node lab/assets/pavilion/check.mjs
// Builds the real model with a stubbed canvas, reads the pins back from their matrices and the teeth from their nodes, and compares them with the notes.
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
const DIR = process.env.THREE_DIR || '/tmp/web/node_modules/three';
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: '${pathToFileURL(DIR + '/build/three.module.js')}', shortCircuit: true }; if (s.startsWith('three/addons/')) return { url: '${pathToFileURL(DIR + '/examples/jsm/')}' + s.slice(13), shortCircuit: true }; return n(s, c); }`)}`);
const any = () => new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4 * 2048 * 2048) : any()), set: () => true, apply: () => any() });
globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => any() }), createElementNS: () => ({ style: {} }) };
const THREE = await import('three'), { build } = await import('./model.js'), { D, RELEASE, TIP, toothX, lidPoint } = await import('./sheet.js'), { NOTES, TEETH, T } = await import('./score.js'), M = await import('./mech.js');
const m = build({ detail: 1 }); m.finish?.(); const mo = m.motions.find((x) => x.name === 'Play'), RAD = Math.PI / 180, out = [], say = (ok, text) => out.push([ok, text]), box = (o) => new THREE.Box3().setFromObject(o);
const cyl = m.root.getObjectByName('Cylinder'), pins = cyl.getObjectByName('Pins'), v = new THREE.Vector3(), mat = new THREE.Matrix4();
const pose = (t) => { m.pose('Play', t); m.root.updateMatrixWorld(true); }, tip = (k) => { pins.getMatrixAt(k, mat); return v.set(0, D.cyl.R + D.cyl.pin, 0).applyMatrix4(mat).applyMatrix4(pins.matrixWorld); };

// 1. every pin: when does its tip slip past the end of its tooth? Found by bisection on the posed model, then compared with the sound list
pose(0); const sounds = mo.sounds(), reach = (k, t) => { pose(t); const p = tip(k); return Math.atan2(p.y - D.axis, p.z) - RELEASE; }; let worst = 0, side = 0;
NOTES.forEach((n, k) => { let a = n.t - 0.4, b = n.t + 0.4; const f = (t) => reach(k, ((t % T) + T) % T); for (let i = 0; i < 22; i++) { const c = (a + b) / 2; if (f(c) < 0) a = c; else b = c; } const s = sounds.filter((q) => Math.abs(q.f - TEETH[n.tooth].f) < 0.01).reduce((q, r) => Math.min(q, Math.abs(r.t - a)), 9); worst = Math.max(worst, s); pose(n.t); side = Math.max(side, Math.abs(tip(k).x - toothX(n.tooth))); });
say(worst < 0.02, `pin leaves its tooth and the note sounds within ${(worst * 1000).toFixed(2)} ms (${NOTES.length} pins, ${sounds.length} notes); sideways ${side.toFixed(3)} mm`);
// 2. every tooth: highest just before its note, back near rest just after, still between notes
let low = 9, far = 0, jump = 9; NOTES.forEach((n) => { const g = () => m.root.getObjectByName(`Tooth_${n.tooth + 1}`).rotation.x; pose(Math.max(0, n.t - 0.004)); const up = g(); pose(n.t + 0.04); low = Math.min(low, up / M.toothAngle(n.tooth, n.t)); jump = Math.min(jump, up - g()); pose(((n.t - 0.6) % T + T) % T); far = Math.max(far, Math.abs(g()) / M.toothAngle(n.tooth, n.t)); });
say(low > 0.9 && jump > 0, `each tooth is lifted to at least ${(low * 100).toFixed(0)} % 4 ms before its note and falls at once after it; 0.6 s before a note at most ${(far * 100).toFixed(0)} % is left`);
// 3. ratios read from the nodes, not from the table of ratios
const G = D.gear, node = (n) => m.root.getObjectByName(n), turn = (o, k, t1) => { pose(0); const a = o.rotation[k]; pose(t1); return (o.rotation[k] - a); }, c1 = turn(cyl, 'x', 1), r = { barrel: turn(node('Barrel'), 'x', 1) / c1, arbor2: turn(node('Arbor2'), 'x', 1) / c1, arbor3: turn(node('Arbor3'), 'x', 1) / c1, fan: turn(node('Fan'), 'y', 1) / -c1, table: turn(node('Pond'), 'y', 1) / -c1 };
const want = { barrel: -1, arbor2: -G.great.N / G.pin2.N, arbor3: (G.great.N / G.pin2.N) * (G.wheel2.N / G.pin3.N), fan: 5 * 5 * G.worm.N / G.worm.starts, table: G.bevel.N / G.bevel.n };
say(Object.keys(want).every((k) => Math.abs(r[k] - want[k]) < 1e-3), 'ratios to the cylinder ' + Object.keys(want).map((k) => `${k} ${r[k].toFixed(2)}`).join(', '));
// 4. centre distances against tooth counts
say(Math.abs(D.gear.drive.N * D.gear.drive.m + D.barrel.z) < 1e-6 && Math.abs((G.sun.N + G.planet.N) * G.sun.m / 2 - Math.hypot(...D.crane.at)) < 0.02, `centres: drive ${G.drive.N * G.drive.m} mm, second arbor ${M.DIST.a2}, third ${M.DIST.a3}, worm ${M.DIST.worm.toFixed(2)}, planet ${Math.hypot(...D.crane.at).toFixed(2)}`);
// 5. nothing on the pond reaches the shut lid's ceiling, at any angle; boats and pavilion stay inside the rim
let topY = 0, rad = 0; for (let t = 0; t < T; t += 0.35) { pose(t); for (const n of ['Pavilion', 'Crane', 'Boats']) { const b = box(node(n)); topY = Math.max(topY, b.max.y); } } for (const n of ['Pavilion', 'Crane', 'Boats']) node(n).traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 3) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.y > 58) rad = Math.max(rad, Math.hypot(v.x - D.table.x, v.z)); } });
say(topY < D.box.rim + D.lid.mirror, `scene tops out at ${topY.toFixed(1)} mm, mirror of the shut lid at ${(D.box.rim + D.lid.mirror).toFixed(1)}; farthest from the axis ${rad.toFixed(1)} of ${D.table.r}`);
// 6. fan against its neighbours, finger only in the way when the lever is over; stay long enough
const F = D.fan, fanZ = M.AT.fan; say(-fanZ + F.r < 47.2 - 1.8, `fan clears its post by ${(47.2 - 1.8 + fanZ - F.r).toFixed(1)} mm`);
const L0 = (deg) => Math.hypot(...lidPoint(...D.stay.lid, deg).map((q, i) => q - D.stay.pin[i])); say(L0(105) < D.stay.slot && L0(0) > 19, `stay: ${L0(0).toFixed(1)} mm shut … ${L0(105).toFixed(1)} mm open, slot 19 … ${D.stay.slot - 1.6}`);
// 7. freeze: with the lever over, the pose does not change and there is no sound; afterwards notes and pins agree again
m.values.Lever = 1; let q0; for (let t = 5; t < 9; t += 0.05) { pose(t); q0 ??= cyl.rotation.x; } const held = Math.abs(cyl.rotation.x - q0) < 0.02, quiet = mo.sounds().length === 0; m.values.Lever = 0; pose(9.05); pose(9.1); const shifted = mo.sounds(), kk = NOTES.findIndex((n) => n.t > 6), when = shifted[kk].t; for (let t = 9.1; t < when; t += 0.02) pose(t); const err = reach(kk, when) * T / (Math.PI * 2); m.values.Lever = 0;
say(held && quiet && Math.abs(err) < 0.02, `lever: held ${held}, silent ${quiet}, after 4 s pause pin and note differ by ${(Math.abs(err) * 1000).toFixed(1)} ms`);
// 8. the same pause while the clock runs round its end, for a clock that starts again at 0 and for one that keeps counting: no jump, and pins and notes still agree
const turnDiff = (a, b) => { const d = (((a - b) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d); };
for (const wraps of [true, false]) {
  let clock = 19.95, leap = 0, angle = null; const go = (n, over) => { m.values.Lever = over; for (let i = 0; i < n; i++) { clock += 0.05; pose(wraps ? clock % T : clock); if (angle !== null) leap = Math.max(leap, turnDiff(cyl.rotation.x, angle)); angle = cyl.rotation.x; } };
  m.pose(null); go(60, 0); const stop = angle; go(200, 1); const slip = turnDiff(angle, stop); go(700, 0);
  const heard = mo.sounds(), W = 2 * Math.PI / T, late = Math.max(...NOTES.map((n, k) => turnDiff(angle - (heard[k].t - clock) * W, -W * n.t) / W));
  say(leap < 0.05 && slip < 0.05 && late < 0.02, `10 s pause across the end of the loop (${wraps ? 'clock restarts' : 'clock counts on'}): largest step ${leap.toFixed(3)} rad, pins and notes differ by ${(late * 1000).toFixed(1)} ms`);
}
for (const [ok, t] of out) console.log(ok ? 'ok   ' : 'FAIL ', t); process.exit(out.every(([ok]) => ok) ? 0 : 1);
