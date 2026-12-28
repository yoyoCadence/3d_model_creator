// 守燈人 (Lampkeeper) — the original little game inside the cabinet. No DOM and no three.js: step(input) advances 1/60 s, paint() fills
// `pixels`, sounds come out as events. It runs in Node too, which is how it was balanced.
//
// You keep a lighthouse. Boats sail blind towards the harbour; only a boat in the light sees the rocks and steers round them. Fog creatures
// hunt boats in the dark and burn away in the beam. Three boats lost and the night is over.
//
// Picture: every pixel is a palette number. The beam is not drawn, it is a mask that switches the same pixels from the dark to the lit
// palette, the way arcade boards of the time did it.
import { FACE, HAN16 } from './font.js';
import { word, ribbon } from './ink.js';

export const W = 224, H = 288, STEP = 1 / 60;
const LAMP = [112, 214], TOP = 22, FLOOR = 268, PORTS = [[22, 238], [202, 238]], REACH = 196, TAU = Math.PI * 2;

// ---------------------------------------------------------------- palettes: name, dark, lit (one colour = never changes)
const INKS = [['none', '#000000'], ['sea', '#0b1334', '#17727c'], ['wave', '#162352', '#4fb7b4'], ['core', '#0b1334', '#2f9a98'], ['rock', '#1a2145', '#6a4a4e'], ['rockMid', '#262f5a', '#b18468'], ['rockTop', '#37427a', '#ffdca0'], ['foam', '#2b3a74', '#fff6dc'],
  ['hull', '#6d2b48', '#ff5230'], ['cabin', '#7f86ad', '#fff6dc'], ['keel', '#2a2350', '#8c2320'], ['wood', '#4c3a5a', '#d98a3e'], ['glass', '#ffd45a'], ['fog', '#5570b8', '#fff6dc'], ['fogDeep', '#3a4f94', '#ffc23c'], ['eye', '#ff4a32', '#d3210f'], ['ink', '#070b20'],
  ['white', '#f8efd6'], ['red', '#ff5230'], ['yellow', '#ffc93f'], ['cyan', '#4fd0d0'], ['dim', '#4c5fa8'], ['land', '#0d1024'], ['land2', '#1d2347'], ['stone', '#565f8c'], ['bandRed', '#d93d26'], ['cream', '#f3e2bc'], ['green', '#57e08a'], ['logoTop', '#6473b8', '#fff6dc'], ['logoLow', '#4757a4', '#ffc93f'], ['logoRim', '#0a0f28', '#de4127']];
const C = Object.fromEntries(INKS.map(([n], i) => [n, i])), abgr = (h) => (0xff000000 | parseInt(h.slice(5), 16) << 16 | parseInt(h.slice(3, 5), 16) << 8 | parseInt(h.slice(1, 3), 16)) >>> 0;
const DARK = Uint32Array.from(INKS, ([, a]) => abgr(a)), LIT = Uint32Array.from(INKS, ([, a, b]) => abgr(b ?? a)), CORE = Uint32Array.from(LIT); CORE[C.sea] = LIT[C.core]; CORE[C.wave] = abgr('#a5e2d2');
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// ---------------------------------------------------------------- sprites
const KEY = { '.': 0, r: C.hull, c: C.cabin, d: C.keel, w: C.wood, y: C.glass, g: C.fog, s: C.fogDeep, e: C.eye, k: C.ink, b: C.rock, m: C.rockMid, h: C.rockTop, f: C.foam, R: C.red, W: C.white, Y: C.yellow };
const sprite = (t) => { const r = t.trim().split('\n').map((l) => l.trim()), w = Math.max(...r.map((l) => l.length)); return { w, h: r.length, px: r.flatMap((l) => [...l.padEnd(w, '.')].map((c) => KEY[c])) }; };
const TRAWLER = sprite(`
........c..........
.......cc..........
.....yyyc..........
......yyc..........
........c....y.....
....rrrrrrr..c.....
....ccccccc..c...rr
....ckyckyc..c..rrr
....ccccccc.cccrrr.
.rrrrrrrrrrrrrrrrr.
.rcccccccccccccrr..
..rrrrrrrrrrrrrr...
..dddddddddddddd...
...dddddddddddd....`), JUNK = sprite(`
.........y.........
....ccccrw.........
...cccccrw.........
...wwwwwwww........
..ccccccrw.........
..ccccccrw..c......
..wwwwwwwww.cc.....
.cccccccrw..ccc....
.cccccccrw..cccc...
.wwwwwwwwww.w......
w........w..w...ww.
wwwwwwwwwwwwwwwwww.
.wrrrrrrrrrrrrrrw..
..wwwwwwwwwwwwww...`);
const WISP = [sprite(`
.....gggg......
...ggssssg..g..
..gsgggggsggsg.
.ggggggggggggg.
.keeggggggeekg.
.gkeeeggeeekgg.
.ggkeeggeekggg.
.gggggggggggsg.
..kckckckckgg..
..gkkkkkkkggg..
...gckckcggs.g.
....ggggggg.gg.
...g..ggg......
....g..........`), sprite(`
.....gggg..gg..
...ggssssggsg..
..gsggggggggg..
.gggggggggggg..
.keeggggggeekg.
.gkeeeggeeekgg.
.ggkeeggeekgsg.
.ggggggggggggg.
..kckckckckgg..
..gckckckcgsg..
...ggggggggg...
.g..ggggg..g...
..gg..g........
...............`)];
const ROCK = sprite(`
.........hh...........
........hhmm..........
.......hhmmbb.........
......hhmmmbb..h......
.....hhmmmbbb.hhm.....
....hhmmmmbbbhhmmb....
...hhmmhmmbbbhmmbb....
...hmmhhmmbbbmmmbbb...
..hhmmhmmmmbbbmmbbbb..
..hmmmmmmmbbbbmmbbbb..
.fhmmmmmmbbbbbmbbbbbf.
ffffmmmmbbbbbbbbbbffff
.ffffffbbbbbbbffffff..
....ffffffffffff......`), REEF = sprite(`
......hh......
.....hhmb.....
....hhmmb.h...
...hhmmbbhmb..
..hhmmmbbmmbb.
.fhmmmbbbmbbbf
fffmmbbbbbbfff
..ffffffffff..`), CASK = sprite(`
..wwwww..
.whwwwbw.
.kkkkkkk.
.whwwwbw.
.whwwwbw.
.kkkkkkk.
.whwwwbw.
f.wwwww.f
.fffffff.`), ICON = { boat: sprite('....W....\n....WW...\n.RRRRRRR.\n..RRRRR..'), horn: sprite('......Y\nY..YYYY\nYYYYYYY\nYYYYYYY\nY..YYYY\n......Y'), flare: sprite('.W.W.\n..Y..\nWYYYW\n..Y..\n.W.W.'), moon: sprite('..YY..\n.YYY..\nYYY...\nYYY...\n.YYYYY\n..YYY.') };

export function createGame({ seed = 5 } = {}) {
  const px = new Uint8Array(W * H), light = new Uint8Array(W * H), shown = new Uint32Array(W * H), last = new Uint32Array(W * H); let s = seed, tick = 0;
  const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, span = (a, b) => a + (b - a) * rnd();
  const G = { credits: 0, mode: 'title', since: 0, players: [], cur: 0, table: [['MEI', 12000], ['TAO', 9400], ['LIN', 7200], ['ANA', 5000], ['WEN', 3000]], rank: -1, world: null };
  let events = [], tune = [];
  const loud = () => G.mode === 'play' || G.mode === 'ready' || G.mode === 'clear' || G.mode === 'over', say = (kind, f = 440, gain = 1) => { if (loud()) events.push({ kind, f, gain }); };
  const song = (list, pace = 0.1) => { tune = list.flatMap((f, i) => (f ? [{ at: tick + i * pace * 60, f }] : [])); };

  // -------------------------------------------------------------- the night
  function newNight(night) {
    const rocks = [], count = Math.min(9, 4 + night); for (let i = 0; i < 400 && rocks.length < count; i++) { const big = rnd() < 0.62, x = span(24, 200), y = span(66, 186); if (rocks.every((r) => Math.hypot(r.x - x, (r.y - y) * 1.15) > 41) && Math.hypot(x - LAMP[0], y - LAMP[1]) > 50) rocks.push({ x, y, r: big ? 10 : 7, big, flip: rnd() < 0.5 }); }
    return { night, rocks, boats: [], fog: [], casks: [], flares: [], bits: [], notes: [], waves: Array.from({ length: 90 }, () => [span(2, 222), span(TOP + 4, 262), span(0, 6), span(3, 8)]), a: span(-0.5, 0.5), va: 0, wide: 0, boost: false, oil: 1, horns: 3, shells: 2, ring: -1, toCome: 4 + 2 * night, nextBoat: 0.4, nextFog: Math.max(2, 7 - night), nextCask: span(9, 14), combo: 0, lost: 0, flash: 0, t: 0 };
  }
  const goalDir = (b) => Math.atan2(PORTS[b.port][1] - b.y, PORTS[b.port][0] - b.x);
  /** Distance along a straight course to the first rock it would strike, or 0. */
  function strike(N, x, y, dir, far) { let best = 0; for (const r of N.rocks) { const dx = r.x - x, dy = r.y - y, along = dx * Math.cos(dir) + dy * Math.sin(dir), off = Math.abs(dy * Math.cos(dir) - dx * Math.sin(dir)); if (along > 0 && along < far && off < r.r + 5 && (!best || along < best)) best = along; } return best; }
  function launch(N) {
    let b; for (let i = 0; i < 24; i++) { b = { x: span(16, 208), y: TOP - 4, port: rnd() < 0.5 ? 0 : 1, kind: rnd() < 0.55 ? TRAWLER : JUNK, seen: 0, hot: 0, state: 'sail', t: 0, bob: span(0, 6), warned: 0 }; b.dir = goalDir(b); if (N.boats.every((q) => q.y > 70 || Math.abs(q.x - b.x) > 34) && (strike(N, b.x, b.y, b.dir, 300) || i > 16)) break; } N.boats.push(b);
  }
  /** Is a point in the light? 0 no, 1 yes, 2 burning bright. */
  function lit(N, x, y, slack = 0) {
    const dx = x - LAMP[0], dy = y - LAMP[1], along = dx * Math.sin(N.a) - dy * Math.cos(N.a), off = Math.abs(dx * Math.cos(N.a) + dy * Math.sin(N.a)); if (along > 0 && along < N.len && off < along * N.half + 3 + slack) return N.boost ? 2 : 1;
    return N.flares.some((f) => f.t > 0.6 && Math.hypot(f.x - x, f.y - y) < f.r + slack) ? 1 : 0;
  }
  const puff = (N, x, y, n, ink, v = 40) => { for (let i = 0; i < n; i++) { const a = span(0, TAU), q = span(0.2, 1) * v; N.bits.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q, t: span(0.3, 0.8), ink }); } };
  const gain = (N, P, points, x, y) => { P.score += points; N.notes.push({ x, y, t: 0, s: String(points) }); if (!P.bonus && P.score >= 5000) { P.bonus = true; P.lives++; song([660, 880, 1100, 1320], 0.08); } };

  function run(N, P, I) {
    const dt = STEP; N.t += dt; N.flash = Math.max(0, N.flash - dt);
    // the lamp
    const want = ((I.right ? 1 : 0) - (I.left ? 1 : 0)) * 2.2; N.va += Math.max(-0.32, Math.min(0.32, want - N.va)); N.a = Math.max(-1.5, Math.min(1.5, N.a + N.va * dt)); N.wide += (((I.down ? 1 : 0) - (I.up ? 1 : 0)) - N.wide) * 0.16;
    N.boost = !!I.fire && N.oil > 0.02; N.oil = Math.max(0, Math.min(1, N.oil + (N.boost ? -0.36 : 0.055) * dt)); if (I.fire && N.oil < 0.02) N.oil = 0;
    N.half = 0.158 + (N.wide > 0 ? 0.13 : 0.075) * N.wide; N.len = REACH * (1 - 0.3 * Math.max(0, N.wide)) + (N.wide < 0 ? 50 * -N.wide : 0); if (N.boost) { N.len += 26; if (tick % 9 === 0) say('beep', 150 + 40 * N.oil, 0.35); }
    if (I.horn && N.horns && N.ring < 0) { N.horns--; N.ring = 0; say('beep', 116, 1.6); say('beep', 87, 1.6); say('whirr', 440, 1.4); }
    if (N.ring >= 0) { N.ring += 260 * dt; if (N.ring > 270) N.ring = -1; }
    if (I.flare && N.shells) { N.shells--; let d = 140; const X = (q) => LAMP[0] + Math.sin(N.a) * q, Y = (q) => LAMP[1] - Math.cos(N.a) * q; while (d > 30 && (X(d) < 14 || X(d) > 210)) d -= 4; N.flares.push({ x: X(d), y: Y(d), t: 0, r: 34 }); say('pop'); say('slide', 440, 1.5); }
    for (const f of N.flares) { f.t += dt; f.y += 2.2 * dt; f.r = 34 * Math.min(1, (7 - f.t) / 1.2); } N.flares = N.flares.filter((f) => f.t < 7);
    // boats
    N.nextBoat -= dt; if (N.toCome && N.nextBoat <= 0) { launch(N); N.toCome--; N.nextBoat = Math.max(1.7, 4.4 - 0.32 * N.night) * span(0.8, 1.2); }
    const heave = Math.min(1.9, 1 + 0.07 * (N.night - 1));
    for (const b of N.boats) {
      b.t += dt; if (b.state !== 'sail') continue; const l = lit(N, b.x, b.y - 3, 3); if (l) { b.seen = 0.8; if (l > 1) b.hot = 0.8; } b.seen = Math.max(0, b.seen - dt); b.hot = Math.max(0, b.hot - dt);
      let dir = goalDir(b); if (b.seen) for (const r of N.rocks) { const dx = r.x - b.x, dy = r.y - b.y, along = dx * Math.cos(dir) + dy * Math.sin(dir), off = dx * -Math.sin(dir) + dy * Math.cos(dir), room = r.r + 11; if (along > -r.r && along < 46 && Math.abs(off) < room) dir -= Math.sign(off || 1) * (0.35 + 1.05 * (1 - Math.max(0, along) / 46)) * (1 - 0.4 * Math.abs(off) / room); const q = Math.hypot(dx, dy); if (q < r.r + 8) { b.x -= dx / q * 26 * dt; b.y -= dy / q * 26 * dt; } }
      const d = Math.atan2(Math.sin(dir - b.dir), Math.cos(dir - b.dir)); b.dir += Math.max(-1, Math.min(1, d * 4)) * (b.seen ? 2.6 : 0.8) * dt; const v = (b.hot ? 30 : b.seen ? 23 : 12.5) * heave; b.x += Math.cos(b.dir) * v * dt; b.y += Math.sin(b.dir) * v * dt;
      b.near = b.seen ? 0 : strike(N, b.x, b.y, b.dir, 48); if (b.near && !b.warned) { b.warned = 1; say('beep', 988, 0.9); } if (!b.near) b.warned = 0;
      if (N.rocks.some((r) => Math.hypot(r.x - b.x, (r.y - b.y) * 1.1) < r.r + 2)) { b.state = 'wreck'; b.t = 0; lose(N, P, b); }
      else if (Math.hypot(PORTS[b.port][0] - b.x, PORTS[b.port][1] - b.y) < 11) { b.state = 'home'; b.t = 0; N.combo = Math.min(5, N.combo + 1); gain(N, P, 100 * N.combo, b.x, b.y - 8); song([523, 659, 784, 1047].map((f) => f * (1 + 0.06 * (N.combo - 1))), 0.06); puff(N, b.x, b.y - 6, 10, C.yellow, 30); }
    }
    N.boats = N.boats.filter((b) => b.state === 'sail' || b.t < 1.4);
    // fog
    N.nextFog -= dt; if (N.nextFog <= 0 && (N.toCome || N.boats.length)) { const big = N.night > 2 && rnd() < 0.22, e = Math.floor(span(0, 3)); N.fog.push({ x: e === 0 ? -8 : e === 1 ? 232 : span(20, 204), y: e === 2 ? TOP - 8 : span(50, 150), hp: big ? 1.5 : 0.55, big, t: span(0, 6), kx: 0, ky: 0, hurt: 0, stun: 0 }); N.nextFog = Math.max(1.5, 6.2 - 0.6 * N.night) * span(0.7, 1.3); }
    for (const f of N.fog) {
      f.t += dt; let near = null, q = 1e9; for (const b of N.boats) if (b.state === 'sail') { const d = Math.hypot(b.x - f.x, b.y - f.y); if (d < q) { q = d; near = b; } }
      const l = lit(N, f.x, f.y, f.big ? 6 : 3); f.hurt = l ? 0.12 : Math.max(0, f.hurt - dt); if (l) { f.hp -= dt * (l > 1 ? 3.4 : 1); if (tick % 7 === 0) say('beep', 1500 + 900 * rnd(), 0.22); }
      if (N.ring > 0 && Math.abs(Math.hypot(f.x - LAMP[0], f.y - LAMP[1]) - N.ring) < 6) { const d = Math.hypot(f.x - LAMP[0], f.y - LAMP[1]) || 1; f.kx = (f.x - LAMP[0]) / d * 120; f.ky = (f.y - LAMP[1]) / d * 120; f.stun = 1.8; }
      f.stun = Math.max(0, f.stun - dt); f.kx *= 0.93; f.ky *= 0.93; const v = f.stun ? 0 : (f.big ? 9 : 13) * heave * (l ? 0.35 : 1), tx = near ? near.x : LAMP[0], ty = near ? near.y - 3 : 60, d = Math.hypot(tx - f.x, ty - f.y) || 1; f.x += ((tx - f.x) / d * v + Math.sin(f.t * 2.4) * 7 + f.kx) * dt; f.y += ((ty - f.y) / d * v + Math.cos(f.t * 1.9) * 5 + f.ky) * dt;
      if (f.hp <= 0) { gain(N, P, f.big ? 150 : 50, f.x, f.y - 6); puff(N, f.x, f.y, f.big ? 26 : 14, C.fog, 60); say('pop', 440, 0.9); } else if (near && q < (f.big ? 13 : 9) && !near.seen) { near.state = 'taken'; near.t = 0; f.hp = 0; puff(N, near.x, near.y, 18, C.fog, 30); lose(N, P, near); }
    }
    N.fog = N.fog.filter((f) => f.hp > 0);
    // casks of oil drift by; light one up to take it in
    N.nextCask -= dt; if (N.nextCask <= 0) { const l = rnd() < 0.5; N.casks.push({ x: l ? -6 : 230, y: span(80, 180), v: l ? 13 : -13, got: 0, t: 0 }); N.nextCask = span(13, 20); }
    for (const c of N.casks) { c.t += dt; c.x += c.v * dt; if (lit(N, c.x, c.y, 3)) { c.got += dt; if (c.got > 0.3) { c.got = 9; N.oil = Math.min(1, N.oil + 0.5); gain(N, P, 30, c.x, c.y - 6); song([880, 1175], 0.07); } } } N.casks = N.casks.filter((c) => c.got < 9 && c.x > -12 && c.x < 236);
    for (const b of N.bits) { b.t -= dt; b.x += b.vx * dt; b.y += b.vy * dt; } N.bits = N.bits.filter((b) => b.t > 0); for (const n of N.notes) n.t += dt; N.notes = N.notes.filter((n) => n.t < 1.1);
    const beat = Math.max(20, 54 - 4 * N.night - 5 * N.fog.length); if (tick % beat === 0) say('beep', (tick / beat) % 2 < 1 ? 73 : 65, 0.7);
  }
  function lose(N, P, b) { P.lives--; N.combo = 0; N.flash = 0.35; puff(N, b.x, b.y, 14, C.hull, 45); say('thud', 440, 1.4); say('clack'); song([330, 262, 196], 0.12); }

  // -------------------------------------------------------------- the machine: attract, credits, turns
  const go = (mode) => { G.mode = mode; G.since = 0; }, P = () => G.players[G.cur], top = () => Math.max(G.table[0][1], ...G.players.map((p) => p.score));
  /** Demo player: aims at whatever will go wrong first. */
  function pilot(N) {
    let best = null, u = 0; for (const b of N.boats) if (b.state === 'sail' && !(b.seen > 0.55)) { const d = strike(N, b.x, b.y, b.dir, 90), v = (d ? 3 - d / 40 : 0.4) + (b.y > 30 ? 0 : -1); if (v > u) { u = v; best = b; } } for (const f of N.fog) { let q = 90; for (const b of N.boats) q = Math.min(q, Math.hypot(b.x - f.x, b.y - f.y)); const v = 2.6 - q / 34; if (v > u) { u = v; best = f; } } for (const c of N.casks) if (0.9 > u) { u = 0.9; best = c; }
    if (!best) return {}; const d = Math.atan2(best.x - LAMP[0], LAMP[1] - best.y) - N.a; return { left: d < -0.05, right: d > 0.05, fire: best.hp > 0 && Math.abs(d) < 0.12 && N.oil > 0.3, horn: N.fog.filter((f) => N.boats.some((b) => Math.hypot(b.x - f.x, b.y - f.y) < 26)).length > 1 };
  }
  const demo = (score = 0) => { G.players = [{ score, lives: 3, night: 3, bonus: true }]; G.cur = 0; G.world = newNight(3); };
  function start(n) {
    if (G.credits < n || loud()) return false; G.credits -= n; G.players = Array.from({ length: n }, () => ({ score: 0, lives: 3, night: 1, bonus: false })); G.cur = 0; G.rank = -1; ready(); return true;
  }
  function ready() { G.world = newNight(P().night); go('ready'); song([392, 0, 392, 523, 0, 659, 784], 0.1); }
  function nextTurn() { for (let k = 1; k <= G.players.length; k++) { const i = (G.cur + k) % G.players.length; if (G.players[i].lives > 0) { G.cur = i; ready(); return; } } const best = Math.max(...G.players.map((p) => p.score)), i = G.table.findIndex(([, v]) => best > v); if (i >= 0) { G.table.splice(i, 0, ['YOU', best]); G.table.length = 5; G.rank = i; } G.world = null; go('table'); }
  const PAGES = { title: ['help', 7], help: ['demo', 7], demo: ['table', 18], table: ['title', 6] };
  /** One step of 1/60 s. I: { left, right, up, down, fire, horn, flare } as held; horn and flare count once per press. */
  function step(I = {}) {
    tick++; G.since += STEP; const once = { ...I, horn: I.horn && !G.was?.horn, flare: I.flare && !G.was?.flare }; G.was = { horn: I.horn, flare: I.flare };
    if (G.mode === 'play') { const p = P(), N = G.world; run(N, p, once); if (p.lives <= 0) { go('over'); song([392, 330, 262, 0, 196, 0, 131], 0.16); } else if (!N.toCome && !N.boats.length) { p.score += Math.round(N.oil * 30) * 10; go('clear'); song([523, 659, 784, 1047, 784, 1047, 1319], 0.09); } }
    else if (G.mode === 'ready') { G.world.t += STEP; if (G.since > 2.2) go('play'); }
    else if (G.mode === 'clear') { G.world.t += STEP; if (G.since > 3) { P().night++; nextTurn(); } }
    else if (G.mode === 'over') { G.world.t += STEP; for (const b of G.world.boats) b.t += STEP; if (G.since > 3.4) nextTurn(); }
    else { if (G.mode === 'demo') { run(G.world, P(), pilot(G.world)); if (P().lives <= 0) G.since = 99; } const [next, sec] = PAGES[G.mode]; if (G.since > sec) { if (next === 'demo') demo(); else if (G.mode === 'demo') { G.world = null; G.players = []; } go(next); } }
    while (tune.length && tune[0].at <= tick) { const n = tune.shift(); events.push({ kind: 'beep', f: n.f, gain: 0.9 }); }
  }

  // -------------------------------------------------------------- drawing: numbers into px
  const rect = (x, y, w, h, c) => { for (let j = Math.max(0, y | 0); j < Math.min(H, (y | 0) + h); j++) px.fill(c, j * W + Math.max(0, x | 0), j * W + Math.min(W, Math.max(0, (x | 0) + w))); }, dot = (x, y, c) => { x |= 0; y |= 0; if (x >= 0 && x < W && y >= 0 && y < H) px[y * W + x] = c; };
  const disc = (x, y, r, c) => { for (let j = -r; j <= r; j++) { const w = Math.floor(Math.sqrt(r * r - j * j)); rect(x - w, y + j, 2 * w + 1, 1, c); } }, ring = (x, y, r, c) => { const n = Math.ceil(r * 5); for (let i = 0; i < n; i++) dot(x + r * Math.cos(i / n * TAU), y + r * Math.sin(i / n * TAU), c); };
  const put = (q, x, y, { flip = false, cut = 0, tint = 0 } = {}) => { x = Math.round(x - q.w / 2); y = Math.round(y - q.h); for (let j = 0; j < q.h - cut; j++) for (let i = 0; i < q.w; i++) { const c = q.px[j * q.w + (flip ? q.w - 1 - i : i)]; if (c) dot(x + i, y + j + cut, tint || c); } };
  function text(t, x, y, c, k = 1, align = 0) { t = String(t); let q = Math.round(x - (align === 1 ? t.length * 6 * k - k : align === 0 ? 0 : (t.length * 6 * k - k) / 2)); for (const ch of t) { const f = FACE[ch]; if (f) f.forEach((row, j) => { for (let i = 0; i < 5; i++) if (row >> (4 - i) & 1) rect(q + i * k, y + j * k, k, k, c); }); q += 6 * k; } }
  function han(t, x, y, c, edge = 0) { const wide = [...t].reduce((n, ch) => n + (HAN16[ch] ? 17 : 12), -1); let q = Math.round(x - wide / 2); for (const ch of t) { const f = HAN16[ch]; if (f) { for (const [dx, dy, k] of edge ? [[1, 0, edge], [-1, 0, edge], [0, 1, edge], [0, -1, edge], [0, 0, c]] : [[0, 0, c]]) f.forEach((row, j) => { for (let i = 0; i < 16; i++) if (row >> (15 - i) & 1) dot(q + i + dx, y + j + dy, k); }); q += 17; } else { if (edge) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) text(ch, q + dx, y + 1 + dy, edge, 2); text(ch, q, y + 1, c, 2); q += 12; } } }
  // the title in the cabinet's own block letters, turned into pixels once
  const logo = (() => { const w = word('守燈人', 56), m = [], fat = [2.6, 0]; for (const f of fat) { const bits = []; for (const st of w.strokes) { const p = ribbon(st.pts, st.w * 1.05 + f, f / 2); for (let y = -4; y < 62; y++) for (let x = -4; x < w.width + 5; x++) { let n = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [x1, y1] = p[j], [x2, y2] = p[i]; if ((y1 > y + 0.5) !== (y2 > y + 0.5) && x + 0.5 < (x2 - x1) * (y + 0.5 - y1) / (y2 - y1) + x1) n += y2 > y1 ? 1 : -1; } if (n) bits.push([x, y]); } } m.push(bits); } return { w: w.width, rim: m[0], face: m[1] }; })();
  function drawLogo(x, y) { for (let k = 3; k >= 0; k--) for (const [a, b] of logo.rim) dot(x - logo.w / 2 + a + k, y + 56 - b + k, C.logoRim); for (const [a, b] of logo.face) dot(x - logo.w / 2 + a, y + 56 - b, b > 28 ? C.logoTop : C.logoLow); }
  function sea(N) { rect(0, 0, W, H, C.sea); for (const [x, y, p, w] of N.waves) { const k = Math.sin(N.t * 0.9 + p); if (k > -0.35) rect(x + k * 3, y, Math.round(w * (0.6 + 0.4 * k)), 1, C.wave); } }
  function lighthouse() {
    const [x, y] = LAMP; for (let j = 0; j < 40; j++) { const w = 7 + Math.floor(j * 0.11), band = Math.floor((j + 0) / 8) % 2; rect(x - w, y + 10 + j, 2 * w + 1, 1, band ? C.bandRed : C.cream); rect(x - w, y + 10 + j, 3 + (j % 2), 1, C.ink); } rect(x - 11, y + 7, 23, 3, C.stone); rect(x - 10, y + 5, 21, 1, C.dim); for (let i = -10; i <= 10; i += 4) rect(x + i, y + 4, 1, 3, C.dim);
    rect(x - 6, y - 6, 13, 12, C.yellow); rect(x - 3, y - 4, 7, 8, C.white); for (const i of [-6, -3, 3, 6]) rect(x + i, y - 6, 1, 12, C.ink); for (let j = 0; j < 7; j++) rect(x - 8 + j, y - 7 - j, 17 - 2 * j, 1, C.bandRed); rect(x, y - 17, 1, 4, C.yellow); rect(x - 2, y + 40, 5, 8, C.ink);
  }
  function shore() {
    for (let x = 0; x < W; x++) { const h = 6 + 5 * Math.sin(x * 0.021 + 1) + 3 * Math.sin(x * 0.09) + 13 * Math.max(0, 1 - Math.abs(x - 112) / 30); rect(x, FLOOR - h - 2, 1, 1, C.foam); rect(x, FLOOR - h - 1, 1, h + 2, C.land); }
    for (const [x, h, w] of [[4, 13, 10], [42, 9, 12], [58, 12, 9], [152, 10, 11], [170, 13, 9], [210, 11, 11]]) { rect(x, FLOOR - 9 - h, w, h + 8, C.land2); for (let i = 0; i < w / 2; i++) rect(x + i, FLOOR - 10 - h - i, w - 2 * i, 1, C.bandRed); rect(x + 3, FLOOR - 6 - h, 2, 3, C.yellow); rect(x + w - 4, FLOOR - 2 - h, 2, 3, C.yellow); }
    for (const [i, [x, y]] of PORTS.entries()) { rect(i ? x - 4 : x - 24, y + 5, 28, 3, C.stone); for (let k = 0; k < 4; k++) rect((i ? x : x - 20) + k * 7, y + 8, 2, 9, C.land2); rect(i ? x - 5 : x + 4, y - 7, 1, 12, C.stone); disc(i ? x - 5 : x + 4, y - 9, 2, tick % 60 < 40 ? C.green : C.land2); }
  }
  function monster(f) { const k = f.hurt ? C.fogDeep : C.fog, x = Math.round(f.x), y = Math.round(f.y), w = Math.sin(f.t * 3) * 1.5; for (const [a, b, r] of [[-9, 2, 6], [9, 2, 6], [-6, -6, 6], [5, -7, 7], [0, 3, 9]]) disc(x + a + (b < 0 ? w : 0), y + b, r, k); for (const [a, b] of [[-7, -7], [5, -8], [10, 1], [-10, 2]]) ring(x + a, y + b, 3, C.fogDeep); for (const q of [-1, 1]) for (let i = 0; i < 6; i++) rect(x + q * (2 + i) - (q < 0 ? 0 : 0), y - 2 + Math.floor((5 - i) / 2) - 1, 1, 3, i === 2 || i === 3 ? C.ink : C.eye); rect(x - 7, y + 4, 15, 5, C.ink); for (let i = 0; i < 5; i++) { rect(x - 7 + i * 3, y + 4, 2, 1, C.white); dot(x - 7 + i * 3, y + 5, C.white); rect(x - 5 + i * 3, y + 8, 1, 1, C.white); } }
  function scene(N, P) {
    sea(N); const all = [...N.rocks.map((r) => [r.y, () => put(r.big ? ROCK : REEF, r.x, r.y + (r.big ? 8 : 5), { flip: r.flip })]), ...N.casks.map((c) => [c.y, () => put(CASK, c.x, c.y + 4 + Math.sin(c.t * 3))]),
      ...N.boats.map((b) => [b.y, () => { const flip = Math.cos(b.dir) < 0, y = b.y + 5 + Math.sin(b.t * 2.6 + b.bob) * 0.9; if (b.state === 'sail') { put(b.kind, b.x, y, { flip }); for (const k of [-1, 1]) dot(b.x + k * 9, y + (tick >> 4 & 1), C.foam); if (b.near && tick % 16 < 10) { rect(b.x - 1, y - 24, 3, 5, C.red); rect(b.x - 1, y - 18, 3, 2, C.red); } } else if (b.state === 'home') { if (tick % 8 < 5) put(b.kind, b.x, y, { flip }); } else { const cut = Math.floor(b.t * 11); if (cut < 13) put(b.kind, b.x + (tick % 4 < 2 ? 1 : 0), y, { flip, cut, tint: b.state === 'taken' ? C.fogDeep : 0 }); ring(b.x, y, 4 + b.t * 10, C.foam); } }]),
      ...N.fog.map((f) => [f.y + 2, () => (f.big ? monster(f) : put(WISP[(tick >> 4) & 1], f.x, f.y + 7, { flip: Math.sin(f.t * 2.4) < 0, tint: 0 }))])]; for (const [, d] of all.sort((a, b) => a[0] - b[0])) d();
    for (const b of N.bits) rect(b.x, b.y, b.t > 0.35 ? 2 : 1, b.t > 0.35 ? 2 : 1, b.ink); for (const f of N.flares) if (f.t < 0.6) { const k = f.t / 0.6; for (let i = 0; i < 5; i++) dot(LAMP[0] + (f.x - LAMP[0]) * (k - i * 0.02), LAMP[1] + (f.y - LAMP[1]) * (k - i * 0.02), C.yellow); } else { disc(f.x, f.y, 1, C.white); if (tick % 6 < 3) ring(f.x, f.y, 3, C.yellow); }
    if (N.ring > 0) for (const k of [0, 5]) ring(LAMP[0], LAMP[1], Math.max(1, N.ring - k), C.cyan); shore(); lighthouse(); for (const n of N.notes) text(n.s, n.x, n.y - n.t * 10, C.yellow, 1, 2);
    // status line
    rect(0, FLOOR, W, H - FLOOR, C.ink); for (let i = 0; i < Math.min(5, Math.max(0, P.lives)); i++) put(ICON.boat, 8 + i * 11, 282); rect(66, 275, 44, 7, C.dim); rect(67, 276, 42, 5, C.ink); rect(67, 276, Math.round(42 * N.oil), 5, N.oil < 0.25 && tick % 20 < 10 ? C.red : C.yellow); put(ICON.horn, 126, 282); text(N.horns, 132, 275, C.white); put(ICON.flare, 152, 281); text(N.shells, 157, 275, C.white); put(ICON.moon, 178, 281); text(N.night, 184, 275, C.white); if (N.combo > 1) text(`x${N.combo}`, 206, 275, C.cyan);
  }
  function header() {
    rect(0, 0, W, TOP, C.ink); const [a, b] = G.players; text('1UP', 14, 2, G.players.length && G.cur === 0 && loud() && tick % 40 < 14 ? C.ink : C.red); text(String(a?.score ?? 0).padStart(6, '0'), 6, 12, C.white); text('HIGH SCORE', 112, 2, C.red, 1, 2); text(String(top()).padStart(6, '0'), 112, 12, C.white, 1, 2); if (b) { text('2UP', 210, 2, G.cur === 1 && tick % 40 < 14 ? C.ink : C.red, 1, 1); text(String(b.score).padStart(6, '0'), 218, 12, C.white, 1, 1); }
  }
  function footer() { rect(0, FLOOR, W, H - FLOOR, C.ink); text(`CREDIT ${String(G.credits).padStart(2, '0')}`, 218, 275, C.white, 1, 1); if (tick % 60 < 40) { if (G.credits) text('PUSH START', 8, 275, C.yellow); else text('INSERT COIN', 8, 275, C.yellow); } }
  /** Marks what the light falls on. */
  function shine(N) {
    light.fill(0); const sa = Math.sin(N.a), ca = Math.cos(N.a); for (let y = TOP; y < FLOOR; y++) for (let x = 0; x < W; x++) { const dx = x - LAMP[0], dy = y - LAMP[1], along = dx * sa - dy * ca; if (along <= 2 || along > N.len) continue; const off = Math.abs(dx * ca + dy * sa) / (along * N.half + 3); if (off > 1) continue; const f = Math.min((1 - along / N.len) * 3.4, (1 - off) * 7 + 0.35) * 16; if (f > BAYER[(y & 3) * 4 + (x & 3)]) light[y * W + x] = off < 0.42 || (N.boost && off < 0.8) ? 2 : 1; }
    for (const f of N.flares) if (f.t > 0.6) for (let y = Math.max(TOP, Math.floor(f.y - f.r)); y < Math.min(FLOOR, f.y + f.r); y++) for (let x = Math.max(0, Math.floor(f.x - f.r)); x < Math.min(W, f.x + f.r); x++) { const q = 1 - Math.hypot(x - f.x, y - f.y) / f.r; if (q * 60 > BAYER[(y & 3) * 4 + (x & 3)]) light[y * W + x] = Math.max(light[y * W + x], q > 0.6 ? 2 : 1); }
  }
  const idle = { ...newNight(1), rocks: [], a: 0, half: 0.17, len: 230 };
  /** Paints the current state. Returns false when not one pixel differs from the last picture. */
  function paint() {
    const N = G.world; let view = N;
    if (N && ['play', 'demo', 'ready', 'clear', 'over'].includes(G.mode)) {
      if (N.half === undefined) { N.half = 0.158; N.len = REACH; } scene(N, P()); header();
      if (G.mode === 'demo') { footer(); if (tick % 50 < 34) text('DEMO', 112, 30, C.white, 1, 2); } if (G.mode === 'ready') { if (G.players.length > 1) text(`PLAYER ${G.cur + 1}`, 112, 92, C.white, 2, 2); han(`第${N.night}夜`, 112, 118, C.yellow, C.ink); han(N.night > 2 ? '今晚霧很大' : '送船回家', 112, 142, C.white, C.ink); }
      if (G.mode === 'clear') { han(`第${N.night}夜平安`, 112, 108, C.yellow, C.ink); text(`OIL BONUS ${Math.round(N.oil * 30) * 10}`, 112, 132, C.white, 1, 2); } if (G.mode === 'over') { if (G.players.length > 1) text(`PLAYER ${G.cur + 1}`, 112, 96, C.white, 2, 2); han('遊戲結束', 112, 122, C.red, C.ink); text('GAME OVER', 112, 144, C.white, 1, 2); }
      if (N.flash > 0 && tick % 6 < 3) { rect(0, TOP, W, 2, C.red); rect(0, FLOOR - 2, W, 2, C.red); rect(0, TOP, 2, FLOOR - TOP, C.red); rect(W - 2, TOP, 2, FLOOR - TOP, C.red); }
    } else {
      view = idle; idle.t = (tick >> 2) / 15; idle.a = 0.92 * Math.sin((tick >> 1) / 30 * 0.62); idle.boost = false; sea(idle);
      if (G.mode === 'title') { drawLogo(110, 62); text('LAMPKEEPER', 112, 132, C.logoTop, 2, 2); shore(); lighthouse(); if (tick % 60 < 42) han(G.credits ? '按開始鍵' : '請投幣', 112, 172, C.yellow, C.ink); }
      else if (G.mode === 'help') { put(TRAWLER, 48, 74); han('照光送船回家', 134, 60, C.white); text('100', 48, 80, C.yellow, 1, 2); put(WISP[(tick >> 4) & 1], 48, 116); han('別讓霧靠近船', 134, 102, C.white); text('50', 48, 120, C.yellow, 1, 2); put(CASK, 48, 152); text('OIL', 48, 156, C.yellow, 1, 2); text('BURN BRIGHTER', 134, 146, C.white, 1, 2); shore(); lighthouse(); text('HOW TO PLAY', 112, 34, C.cyan, 1, 2); }
      else { han('最高分', 112, 40, C.yellow); G.table.forEach(([n, v], i) => { const c = i === G.rank ? (tick % 30 < 18 ? C.yellow : C.red) : C.white; text(i + 1, 44, 76 + i * 20, c, 2); text(n, 72, 76 + i * 20, c, 2); text(v, 190, 76 + i * 20, c, 2, 1); }); shore(); lighthouse(); }
      header(); footer();
    }
    shine(view); let changed = false; for (let i = 0; i < shown.length; i++) { const c = light[i] === 0 ? DARK[px[i]] : light[i] === 1 ? LIT[px[i]] : CORE[px[i]]; if (c !== last[i]) { last[i] = c; changed = true; } shown[i] = c; } return changed;
  }
  return { G, pixels: shown, step, paint, start, loud, credit() { G.credits = Math.min(9, G.credits + 1); events.push({ kind: 'beep', f: 1319, gain: 0.8 }); song([0, 1760], 0.08); }, canStart: (n) => G.credits >= n && !loud(), drain() { const e = events; events = []; return e; }, pilot: () => (G.world ? pilot(G.world) : {}),
    /** Runs the demo up to a given moment, for the picture on the sheet, the renders and the first seconds of the page. */
    showcase(seconds = 13) { demo(4120); go('demo'); for (let i = 0; i < seconds * 60; i++) step(); G.since = 0; events = []; tune = []; paint(); } };
}
