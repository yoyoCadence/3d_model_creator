// Spring bones as the game runs them: the model at game scale, moving through the world (render.html only
// plays clips on the spot, which hides the drag of real locomotion).
//
//   THREE_DIR=.../node_modules/three node tools/render/spring_probe.mjs probe.json
//   probe.json = { "model": "assets/models/rinne/rinne.glb", "scale": 1.66, "runs": [
//     { "name": "run", "clip": "Run", "speed": 5.2, "sec": 1.5, "every": 6, "from": 0.8,
//       "turn": 0, "stop": null, "shot": "/abs/out.png", "view": "side", "zoom": 0.6, "focus": 0.6,
//       "dump": "/abs/prefix", "meshes": ["Capelet", "Blouse"], "off": ["cape"] } ] }
//   speed m/s forward, turn rad/s, stop = second at which it halts (clip -> Idle), rate = clip speed,
//   off = spring presets held at rest. Prints per chain family the swing from the rest direction
//   (deg, over the sampled frames) and the cost of one spring step; dump writes posed vertices
//   (model units, body frame) as float32 per mesh: <prefix>_<mesh>.f32 = frames x verts x 3.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((res) => srv.stdout.on('data', (d) => res(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
const size = cfg.size || [560, 640];
const q = new URLSearchParams({ model: '/' + cfg.model, w: size[0], h: size[1], view: 'side' });
await page.goto(`${url}site/render.html?${q}`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 180000 });
const err = await page.evaluate(() => window.__error);
if (err) { console.error(err); process.exit(1); }

for (const run of cfg.runs) {
  const out = await page.evaluate(async ({ run, scale }) => {
    const THREE = await import('three');
    const v = window.__viewer, root = v.model, S = v.springs, dt = 1 / 60;
    root.scale.setScalar(scale); root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
    const all = S.allJoints || (S.allJoints = S.joints);
    const family = (j) => j.bone.name.match(/^spring_([a-z]+[A-Z]?[a-z]*)/)[1];
    S.joints = all.filter((j) => !(run.off || []).includes(j.bone.name.match(/^spring_([a-z]+)/)[1]));
    for (const j of all) j.bone.quaternion.copy(j.rest);
    v.playClip(run.clip); v.mixer.timeScale = run.rate || 1;
    v.mixer.update(1e-4); S.reset();
    const meshes = {}; root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; if (o.isMesh) (meshes[o.name] ||= []).push(o); });
    const want = (run.meshes || []).map((n) => [n, (meshes[n.replace(/ /g, '_')] || meshes[n] || [])[0]]);
    const dump = Object.fromEntries(want.map(([n]) => [n, []]));
    const swing = {}, a = new THREE.Vector3(), b = new THREE.Vector3(), w = new THREE.Quaternion();
    const n = Math.round(run.sec / dt); let ms = 0, steps = 0, speed = run.speed || 0, idle = false;
    for (let i = 1; i <= n; i++) {
      const t = i * dt;
      if (run.stop != null && t >= run.stop) { speed = 0; if (!idle) { v.playClip('Idle'); idle = true; } }
      root.rotation.y += (run.turn || 0) * dt;
      root.position.x += Math.sin(root.rotation.y) * speed * dt;
      root.position.z += Math.cos(root.rotation.y) * speed * dt;
      v.mixer.update(dt);
      const t0 = performance.now(); S.update(dt); ms += performance.now() - t0; steps++;
      if (t < (run.from || 0) || i % (run.every || 6)) continue;
      root.updateMatrixWorld(true);
      for (const j of S.joints) {
        j.bone.getWorldPosition(a); j.child.getWorldPosition(b); b.sub(a).normalize();
        j.bone.parent.getWorldQuaternion(w).multiply(j.rest);
        const deg = THREE.MathUtils.radToDeg(b.angleTo(a.copy(j.axis).applyQuaternion(w)));
        (swing[family(j)] ||= []).push(deg);
      }
      const inv = root.matrixWorld.clone().invert(), p = new THREE.Vector3();
      for (const [name, m] of want) {
        if (!m) continue;
        const pos = m.geometry.attributes.position, arr = new Float32Array(pos.count * 3);
        m.skeleton?.update();
        for (let k = 0; k < pos.count; k++) { m.getVertexPosition(k, p).applyMatrix4(m.matrixWorld).applyMatrix4(inv); p.toArray(arr, k * 3); }
        dump[name].push(arr);
      }
    }
    if (run.shot) {
      v.target.set(root.position.x, scale * (run.focus ?? 0.5), root.position.z);
      v.distance = 2.6 * scale * (run.zoom ?? 1);
      v.setView(run.view || 'side');
      const a0 = THREE.MathUtils.degToRad(({ front: 0, three_quarter: -35, side: -90, back: 180 })[run.view || 'side'] + (run.yaw || 0)) + root.rotation.y;
      v.camera.position.set(root.position.x + Math.sin(a0) * v.distance, v.target.y + v.distance * 0.12, root.position.z + Math.cos(a0) * v.distance);
      v.camera.lookAt(v.target);
      v.renderer.render(v.scene, v.camera);
    }
    const b64 = (arrs) => { let s = ''; for (const f of arrs) { const u = new Uint8Array(f.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); } return btoa(s); };
    const idx = Object.fromEntries(want.filter(([, m]) => m).map(([k, m]) => [k, b64([new Uint32Array(m.geometry.index.array)])]));
    S.joints = all;
    return { swing: Object.fromEntries(Object.entries(swing).map(([k, d]) => { d.sort((x, y) => x - y); return [k, [d[d.length >> 1], d[Math.floor(d.length * 0.95)], d[d.length - 1]].map((x) => +x.toFixed(1))]; })),
      ms: +(ms / steps).toFixed(3), joints: all.length, frames: Object.values(dump)[0]?.length || 0,
      dump: run.dump ? Object.fromEntries(Object.entries(dump).map(([k, f]) => [k, b64(f)])) : null, idx, clip: !!v.gltf.animations.find((c) => c.name === run.clip) };
  }, { run, scale: cfg.scale || 1 });
  if (run.shot) await page.locator('#c').screenshot({ path: run.shot });
  if (out.dump) for (const [k, s] of Object.entries(out.dump)) {
    fs.writeFileSync(`${run.dump}_${k.replace(/ /g, '_')}.f32`, Buffer.from(s, 'base64'));
    if (out.idx[k]) fs.writeFileSync(`${run.dump}_${k.replace(/ /g, '_')}.idx`, Buffer.from(out.idx[k], 'base64'));
  }
  console.log(`${run.name}${out.clip ? '' : ' (NO CLIP)'}: swing deg median/p95/max ${JSON.stringify(out.swing)}  ${out.ms} ms/step, ${out.joints} joints`);
}
await browser.close(); srv.kill();
