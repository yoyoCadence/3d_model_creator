// A56: which meshes of a model can be drawn from the front only? The whole body from 24 directions, standing, running and in
// a jump; for each mesh the share of the body's pixels where leaving out its back faces opens a hole (the next surface is
// more than 1 % of the body's height further away; worst view). Near 0 = it has an inner side of its own, or nobody sees it.
//   THREE_DIR=.../node_modules/three node sidecheck.mjs <tree> [character id]
// tree: as for gameshot.mjs, but its assets/game file for the character must be the model before packing (parts unjoined)
import { spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const [tree, id = 'kurumi'] = process.argv.slice(2);
const srv = spawn('node', [path.join(tree, 'tools/render/shoot.mjs'), '/dev/null', '--serve'], { env: process.env });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 320, height: 240 } });
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
await page.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', (r) => r.fulfill({
  path: path.join(process.env.THREE_DIR, r.request().url().split('three@0.170.0/')[1]), contentType: 'text/javascript' }));
await page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ body: '', contentType: 'text/css' }));
await page.goto(`${url}game.html`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 110000 });
const out = await page.evaluate(async (id) => {
  const THREE = await import('three'), g = window.__game;
  g.stop(); g.paused = true; g.reset(); await g.setCharacter(id, () => {}); g.reset();
  const N = 480, target = new THREE.WebGLRenderTarget(N, N), px = new Uint8Array(N * N * 4), scene = new THREE.Scene();
  const deep = (side) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side, blending: THREE.NoBlending });
  const both = deep(THREE.DoubleSide), front = deep(THREE.FrontSide), H = g.player.a.height, FAR = 4 * H;
  const res = {}, cam = new THREE.OrthographicCamera(-0.56 * H, 0.56 * H, 0.56 * H, -0.56 * H, 0, FAR), shadows = g.renderer.shadowMap.enabled;
  g.renderer.shadowMap.enabled = false;
  // colour = number of the mesh where its back is what one sees, black elsewhere
  const named = (n) => {
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, color: new THREE.Color().setRGB((n + 1) * 4 / 255, 0, 0, THREE.LinearSRGBColorSpace) });
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', 'if (gl_FrontFacing) gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);'); };
    return m;
  };
  const draw = (clear) => {
    g.renderer.setRenderTarget(target); g.renderer.setClearColor(clear, 1); g.renderer.clear(); g.renderer.render(scene, cam);
    g.renderer.readRenderTargetPixels(target, 0, 0, N, N, px);
  };
  const depth = () => {
    draw('#fff');
    const d = new Float32Array(N * N);   // (1 = nothing there; three packs the high byte into red)
    for (let i = 0; i < d.length; i++) d[i] = px[4 * i] + px[4 * i + 1] / 256 + px[4 * i + 2] / 65536;
    return d;
  };
  for (const [pose, run] of [['standing', 0], ['running', 0.7], ['jump', 0.3]]) {
    for (let i = 0; i < run * 60; i++) g.step(1 / 60, { x: 0, y: 1, jump: pose === 'jump' && !i });
    const root = g.player.a.root, home = root.parent, meshes = [], c = root.position.clone();
    c.y += H / 2;
    scene.add(root); root.updateMatrixWorld(true);
    root.traverse((o) => { if (o.isMesh) meshes.push([o, o.material]); });
    const ids = meshes.map((_, n) => named(n)), wear = (f) => meshes.forEach(([m], n) => { m.material = f(n); });
    for (const up of [-0.6, 0, 0.6]) for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + 0.2, lost = new Array(meshes.length).fill(0);
      cam.position.set(c.x + Math.sin(a) * 2 * H, c.y + up * 2 * H, c.z + Math.cos(a) * 2 * H); cam.lookAt(c); cam.updateMatrixWorld();
      wear(() => both); const was = depth();
      wear(() => front); const now = depth();
      wear((n) => ids[n]); draw('#000');
      const body = was.reduce((s, v) => s + (v < 254), 0);
      for (let i = 0; i < was.length; i++) if (px[4 * i] && (now[i] - was[i]) / 256 * FAR > 0.01 * H) lost[Math.round(px[4 * i] / 4) - 1]++;
      meshes.forEach(([m, mat], n) => { const name = `${m.name} | ${mat.name}`; if (!(res[name]?.[0] >= lost[n] / body)) res[name] = [lost[n] / body, `yaw ${Math.round(a * 57.3)}, height ${up}, ${pose}`]; });
    }
    for (const [m, mat] of meshes) m.material = mat;
    g.renderer.setRenderTarget(null); home.add(root);
  }
  g.renderer.shadowMap.enabled = shadows;
  return res;
}, id);
for (const [k, v] of Object.entries(out).sort((a, b) => a[1][0] - b[1][0])) console.log((100 * v[0]).toFixed(2).padStart(6) + ' %', k, v[0] > 0.0005 ? ` (camera: ${v[1]})` : '');
await browser.close(); srv.kill();
