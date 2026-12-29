// The score, rendered without a sound card: every arena and mood through an OfflineAudioContext in headless Chromium, as the
// game would play it. Reports level, peaks and balance and fails (exit 1) on clipping, silence or errors.
//   node tools/render/music_check.mjs [outdir | ""] [scene:mood ...]      with an outdir: one WAV each, to listen to
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname);
const [out = '', ...pick] = process.argv.slice(2);
const list = pick.length ? pick : ['ember:title', 'ember:calm', 'ember:fight', 'frost:calm', 'frost:fight', 'magma:calm', 'magma:fight', 'sky:calm', 'sky:fight', 'sky:boss', 'deep:calm', 'deep:fight', 'ember:boss', 'ember:won', 'ember:lost'];
const srv = spawn('node', [path.join(HERE, 'shoot.mjs'), '/dev/null', '--serve'], { env: { THREE_DIR: '/tmp', ...process.env } });
const url = await new Promise((r) => srv.stdout.on('data', (d) => r(String(d).trim())));
const browser = await chromium.launch();
let bad = 0;
const one = async (page, what) => {
  const [scene, mood, part = ''] = what.split(':');
  const r = await page.evaluate(async ([scene, mood, part, SEC]) => {
    const { Music, tuneUp } = await import('/site/js/game/music.js'), SR = 44100;
    const run = async () => {
      const ctx = new OfflineAudioContext(2, SR * SEC, SR), m = new Music(ctx), slices = [];
      let t0 = performance.now(), most = 0, notes = 0;
      await tuneUp(async () => { slices.push(performance.now() - t0); t0 = performance.now(); });
      await m.build();
      m.setVolume(1, 0);
      m.scene(scene, 0);
      m.mood(mood, 0);
      if (part) for (const [k, p] of Object.entries(m.parts)) if (k !== part) { p.in.disconnect(); }
      if (part && part !== 'air') m.air.disconnect();
      const play = m.play.bind(m);
      m.play = (...a) => { play(...a); notes++; most = Math.max(most, m.ends.length); };
      m.schedule(0.5);                                       // as in the game: a little ahead at a time
      for (let t = 0.25; t < SEC; t += 0.25) ctx.suspend(t).then(() => { m.schedule(Math.min(SEC, t + 0.5)); ctx.resume(); });
      const t1 = performance.now(), buf = await ctx.startRendering();
      return { buf, build: slices.reduce((a, b) => a + b, 0), slice: Math.max(0, ...slices), render: performance.now() - t1, most, notes };
    };
    const { buf, ...info } = await run(), L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length;
    let peak = 0, sum = 0, corr = 0, l2 = 0, r2 = 0, clip = 0;
    const secs = [];
    for (let s = 0; s < SEC; s++) { let e = 0; for (let i = s * SR; i < (s + 1) * SR; i++) e += (L[i] ** 2 + R[i] ** 2) / 2; secs.push(10 * Math.log10(e / SR + 1e-12)); sum += e; }
    for (let i = 0; i < n; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); peak = Math.max(peak, a); if (a >= 0.999) clip++; corr += L[i] * R[i]; l2 += L[i] ** 2; r2 += R[i] ** 2; }
    // balance: how much lies under 150 Hz, 150-1000, 1-4 k, over 4 k
    const band = [0, 0, 0, 0], ends = [150, 1000, 4000], st = [0, 0, 0];
    for (let i = 0; i < n; i++) { let x = L[i] + R[i], last = 0; ends.forEach((f, k) => { st[k] += (1 - Math.exp(-2 * Math.PI * f / SR)) * (x - st[k]); band[k] += (st[k] - last) ** 2; last = st[k]; }); band[3] += (x - last) ** 2; }
    const all = band.reduce((a, b) => a + b, 0), pcm = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) { pcm[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
    const b64 = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(new Blob([pcm])); });
    return { ...info, peak, clip, rms: 10 * Math.log10(sum / n), quiet: Math.min(...secs.slice(1, -2)), loud: Math.max(...secs), wide: 1 - corr / Math.sqrt(l2 * r2), band: band.map((b) => Math.round(100 * b / all)), b64 };
  }, [scene, mood, part, +(process.env.SEC || 48)]);
  const ok = r.clip === 0 && r.peak < 0.6 && r.rms > -44 && r.rms < -18;
  if (!ok) bad++;
  console.log(`${ok ? 'ok ' : 'BAD'} ${what.padEnd(16)} rms ${r.rms.toFixed(1)} dB (${r.quiet.toFixed(0)}..${r.loud.toFixed(0)})  peak ${r.peak.toFixed(2)}  bands ${r.band.join('/')}%  wide ${r.wide.toFixed(2)}  notes ${r.notes} (${r.most} at once)  build ${Math.round(r.build)} ms (${Math.round(r.slice)} at a time)  render ${Math.round(r.render)} ms`);
  if (out) {
    const pcm = Buffer.from(r.b64, 'base64'), h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
    h.writeUInt32LE(44100, 24); h.writeUInt32LE(176400, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, `${what.replace(/:/g, '_')}.wav`), Buffer.concat([h, pcm]));
  }
};
await Promise.all([0, 1, 2].map(async (k) => {
  const page = await browser.newPage();
  page.on('pageerror', (e) => { bad++; console.log('ERROR', e.message); });
  await page.route('**/blank', (r) => r.fulfill({ body: '<!doctype html>', contentType: 'text/html' }));
  await page.goto(`${new URL(url).origin}/blank`);
  for (const w of list.filter((_, i) => i % 3 === k)) await one(page, w).catch((e) => { bad++; console.log('BAD', w, e.message.split('\n')[0]); });
}));
await browser.close();
srv.kill();
process.exit(bad ? 1 : 0);
