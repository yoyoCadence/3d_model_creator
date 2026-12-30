// The game: one steel ball in the plan, always the same small time step, so the same start gives the same game everywhere. No three.js here.
import { D, FLIP, BUMP, BUMP_R, LANES, LANE_V, LINES, POSTS, DROP, STAND, HOLE, SPIN, GATE, DRAIN, START, LANE, MID, WX, R, G, RAD, TAU, clamp, range } from './size.js';
const { hypot, min, max, abs, sin, cos, sign, sqrt, floor, PI } = Math;
export const H = 1 / 1200, BALLS = 3, VMAX = 520;
/** Bounce back and grip of each surface: guesses that look right. */
export const STUFF = { wall: [0.45, 0.12], steel: [0.4, 0.08], post: [0.55, 0.15], rubber: [0.72, 0.25], sling: [0.72, 0.2], flip: [0.55, 0.25], target: [0.35, 0.1], gate: [0.3, 0.05] };
export const POINTS = { bump: 100, sling: 10, lane: 500, drop: 500, bank: 5000, stand: 200, spin: 100, hole: 3000 };
const SEG = LINES.flatMap((l) => l.p.slice(1).map((b, i) => ({ a: l.p[i], b, r: l.r, kind: l.kind, id: l.id, s: l.s }))).concat(POSTS.map((q) => ({ a: q.p, b: q.p, r: q.r, kind: 'rubber', id: 'post' })));
for (const s of SEG) { s.x0 = min(s.a[0], s.b[0]) - s.r - R; s.x1 = max(s.a[0], s.b[0]) + s.r + R; s.y0 = min(s.a[1], s.b[1]) - s.r - R; s.y1 = max(s.a[1], s.b[1]) + s.r + R; s.dx = s.b[0] - s.a[0]; s.dy = s.b[1] - s.a[1]; s.L2 = s.dx * s.dx + s.dy * s.dy || 1; }
/** Small repeatable random numbers. */
const lcg = (seed) => { let x = seed >>> 0 || 1; return () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296); };

export function createGame(seed = 7) {
  const rnd = lcg(seed), g = { t: 0, state: 'over', ball: null, no: 0, score: 0, best: 0, mult: 1, lanes: [0, 0, 0], drops: [0, 0, 0, 0], bank: 0, stands: [0, 0], flip: [0, 0].map(() => D.flip.rest * RAD), want: [0, 0], pull: 0, plunger: 0, rod: 0, bump: [0, 0, 0], sling: [0, 0], spin: 0, spinV: 0, hold: 0, held: false, wait: 0, tilt: 0, bob: [0, 0], bobV: [0, 0], shake: 0, tilted: false, gate: 0, events: [], turns: 0, last: '', still: 0, saved: 0 };
  const say = (kind, o = {}) => g.events.push({ kind, t: g.t, ...o }), add = (n, why) => { if (g.tilted) return; g.score += n * g.mult; g.last = why; };
  g.start = () => { g.score = 0; g.no = 0; g.tilted = false; next(); say('start'); };
  function next() { g.no++; g.saved = 0; if (g.no > BALLS) { g.state = 'over'; g.ball = null; g.best = max(g.best, g.score); say('over'); return; } g.state = 'lane'; g.ball = { p: [...START], v: [0, 0], w: 0 }; g.mult = 1; g.lanes = [0, 0, 0]; g.drops = [0, 0, 0, 0]; g.bank = 0; g.stands = [0, 0]; g.tilted = false; g.tilt = 0; g.held = false; say('ball'); }
  /** A shove from the side: moves the ball a little; the weight in the cabinet swings and ends the ball when it touches its ring. */
  g.nudge = (s) => { if (g.tilted || g.state === 'over') return; if (g.ball && !g.held) { g.ball.v[0] += s * 26; g.ball.v[1] += 9; } g.bobV[0] -= s * 21; g.shake = s; say('nudge'); };
  /** Bounces the ball off a surface with outward normal n that itself moves with u. Returns the speed of the hit. */
  const bounce = (b, nx, ny, deep, [e, mu], ux = 0, uy = 0) => { b.p[0] += nx * deep; b.p[1] += ny * deep; const vx = b.v[0] - ux, vy = b.v[1] - uy, vn = vx * nx + vy * ny; if (vn >= 0) return 0; const e1 = vn > -12 ? 0 : e / (1 + 0.0012 * -vn), j = -(1 + e1) * vn, tx = -ny, ty = nx, vt = vx * tx + vy * ty, jt = clamp(-vt * 2 / 7, -mu * j, mu * j); b.v[0] += j * nx + jt * tx; b.v[1] += j * ny + jt * ty; return -vn; };
  const near = (b, ax, ay, dx, dy, L2) => clamp(((b.p[0] - ax) * dx + (b.p[1] - ay) * dy) / L2);
  g.step = () => {
    g.t += H; const F = D.flip, on = g.state === 'play' || g.state === 'lane';
    const wf = [0, 0]; for (const i of [0, 1]) { const to = (on && !g.tilted && g.want[i] ? F.up : F.rest) * RAD, d = to - g.flip[i], w = d > 0 ? F.wUp : -F.wDown, st = w * H; if (abs(d) <= abs(st)) { g.flip[i] = to; } else { g.flip[i] += st; wf[i] = w; } }
    for (const i of [0, 1, 2]) g.bump[i] = max(0, g.bump[i] - H / 0.09); for (const i of [0, 1]) g.sling[i] = max(0, g.sling[i] - H / 0.1); g.gate = max(0, g.gate - H / 0.25);
    g.spinV *= Math.exp(-1.1 * H); if (abs(g.spinV) < 0.4) g.spinV = 0; const s0 = floor(g.spin / PI); g.spin += g.spinV * H; if (floor(g.spin / PI) !== s0) { add(POINTS.spin, '轉牌'); g.turns++; say('spin'); }
    // weight of the tilt switch: a pendulum about 12 cm long
    for (const k of [0, 1]) { g.bobV[k] += (-(981 / 12) * g.bob[k] - 1.6 * g.bobV[k]) * H; g.bob[k] += g.bobV[k] * H; } g.shake *= Math.exp(-9 * H); if (on && !g.tilted && hypot(...g.bob) > 3.2) { g.tilted = true; say('tilt'); }
    // plunger
    if (g.state === 'lane') { if (g.pull) g.plunger = min(1, g.plunger + H / 0.9); else if (g.plunger > 0) { const v = 95 + 265 * g.plunger; if (g.ball && g.ball.p[1] < START[1] + 1 && abs(g.ball.v[1]) < 5) { g.ball.v[1] = v * (0.985 + 0.03 * rnd()); say('launch', { v }); } g.plunger = 0; g.rod = 1; } } else g.plunger = max(0, g.plunger - H / 0.05); g.rod = max(0, g.rod - H / 0.12);
    if (g.wait > 0) { g.wait -= H; if (g.wait <= 0) next(); return; }
    const b = g.ball; if (!b) return;
    if (g.held) { g.hold -= H; if (g.hold <= 0) { g.held = false; b.v = [-120 - 25 * rnd(), -95]; g.free = 0.35; say('kick'); } return; } g.free = max(0, (g.free ?? 0) - H);
    b.v[1] -= G * H; const drag = 1 - 0.05 * H; b.v[0] *= drag; b.v[1] *= drag; const sp = hypot(...b.v); if (sp > VMAX) { b.v[0] *= VMAX / sp; b.v[1] *= VMAX / sp; } b.p[0] += b.v[0] * H; b.p[1] += b.v[1] * H;
    if (g.state === 'lane') { if (b.p[1] < START[1]) { b.p[1] = START[1]; if (b.v[1] < 0) b.v[1] = b.v[1] < -20 ? -0.25 * b.v[1] : 0; } if (b.p[0] < LANE - 1 || b.p[1] > 82) { g.state = 'play'; g.gate = 1; say('enter'); } }
    for (const s of SEG) { if (b.p[0] < s.x0 || b.p[0] > s.x1 || b.p[1] < s.y0 || b.p[1] > s.y1) continue; const t = near(b, s.a[0], s.a[1], s.dx, s.dy, s.L2), qx = s.a[0] + s.dx * t, qy = s.a[1] + s.dy * t, d = hypot(b.p[0] - qx, b.p[1] - qy), r = s.r + R; if (d >= r || d < 1e-9) continue; const nx = (b.p[0] - qx) / d, ny = (b.p[1] - qy) / d, hit = bounce(b, nx, ny, r - d, STUFF[s.kind]); if (hit > 25) say(s.kind === 'steel' ? 'tick' : s.kind === 'rubber' ? 'rub' : 'knock', { v: hit });
      if (s.kind === 'sling' && hit > 32 && t > 0.1 && t < 0.9 && !g.tilted) { b.v[0] += nx * 135; b.v[1] += ny * 135; g.sling[s.s < 0 ? 0 : 1] = 1; add(POINTS.sling, '彈弓'); say('sling', { i: s.s < 0 ? 0 : 1 }); } }
    // one-way gate over the shooter lane
    { const [a, c] = GATE, dx = c[0] - a[0], dy = c[1] - a[1], L = hypot(dx, dy), nx = -dy / L, ny = dx / L, side = (b.p[0] - a[0]) * nx + (b.p[1] - a[1]) * ny, along = ((b.p[0] - a[0]) * dx + (b.p[1] - a[1]) * dy) / L; if (g.state === 'play' && along > -0.3 && along < L + 0.3 && side < R && side > -R) bounce(b, nx, ny, R - side, STUFF.gate); }
    for (const [i, c] of BUMP.entries()) { const dx = b.p[0] - c[0], dy = b.p[1] - c[1], d = hypot(dx, dy); if (d < BUMP_R + R) { const nx = dx / d, ny = dy / d; bounce(b, nx, ny, BUMP_R + R - d, STUFF.rubber); if (!g.tilted) { const vn = b.v[0] * nx + b.v[1] * ny, add1 = max(0, 190 - vn) * 0.9; b.v[0] += nx * add1; b.v[1] += ny * add1; if (g.bump[i] < 0.5) { g.bump[i] = 1; add(POINTS.bump, '燈籠'); say('bump', { i }); } } } }
    // flippers: a tapered bar that turns
    for (const i of [0, 1]) { const f = FLIP[i], a = g.flip[i], ux = -f.s * cos(a), uy = sin(a), px = b.p[0] - f.p[0], py = b.p[1] - f.p[1], L = F.L, k = (F.r1 - F.r2) / L, al = px * ux + py * uy, ac = abs(-px * uy + py * ux), t = clamp((al - ac * k / sqrt(1 - k * k)) / L), r = F.r1 + (F.r2 - F.r1) * t + R, qx = px - ux * L * t, qy = py - uy * L * t, d = hypot(qx, qy); if (d >= r || d < 1e-9) continue; const nx = qx / d, ny = qy / d, w = wf[i] * -f.s, cx = px - nx * R, cy = py - ny * R, hit = bounce(b, nx, ny, r - d, STUFF.flip, -w * cy, w * cx); if (hit > 40) say('flipHit', { v: hit, i }); }
    if (!g.tilted) {
      for (const i of [0, 1, 2]) if (abs(b.p[0] - LANES[i]) < 1.6 && abs(b.p[1] - 88.6) < 0.7 && !g.lanes[i]) { g.lanes[i] = 1; add(POINTS.lane, '月光市'); say('lane', { i }); if (g.lanes.every(Boolean)) { g.mult = min(5, g.mult + 1); g.lanes = [0, 0, 0]; say('mult', { m: g.mult }); } }
      if (b.p[0] < -20.9 && abs(b.p[1] - SPIN.v) < 1 && abs(b.v[1]) > 20 && !g.inSpin) { g.spinV += -sign(b.v[1]) * -abs(b.v[1]) / 5; g.inSpin = true; } if (abs(b.p[1] - SPIN.v) > 2) g.inSpin = false;
    }
    for (const i of [0, 1, 2, 3]) if (!g.drops[i] && abs(b.p[1] - DROP.v[i]) < DROP.w / 2 + 0.3 && b.p[0] - R < DROP.x && b.p[0] > DROP.x - 0.6) { const hit = bounce(b, 1, 0, DROP.x + R - b.p[0], STUFF.target); if (hit > 18 && !g.tilted) { g.drops[i] = 1; add(POINTS.drop, '攤位'); say('drop', { i }); if (g.drops.every(Boolean)) { add(POINTS.bank, '四攤全倒'); g.bank = 0.9; say('bank'); } } }
    if (g.bank > 0) { g.bank -= H; if (g.bank <= 0 && b.p[0] > DROP.x + R + 0.1) { g.drops = [0, 0, 0, 0]; say('reset'); } else if (g.bank <= 0) g.bank = 0.1; }
    for (const i of [0, 1]) if (abs(b.p[1] - STAND.v[i]) < STAND.w / 2 + 0.4 && b.p[0] + R > STAND.x && b.p[0] < STAND.x + 0.6) { const hit = bounce(b, -1, 0, b.p[0] + R - STAND.x, STUFF.target); if (hit > 18 && !g.tilted) { add(POINTS.stand, '鑼'); g.stands[i] = 1; say('stand', { i }); } }
    if (!g.tilted && !g.free && hypot(b.p[0] - HOLE.p[0], b.p[1] - HOLE.p[1]) < 1.3 && hypot(...b.v) < 210) { b.p = [...HOLE.p]; b.v = [0, 0]; g.held = true; g.hold = 1.1; add(POINTS.hole, '許願井'); say('hole'); }
    if (hypot(...b.v) < 3 && g.state === 'play') { g.still += H; if (g.still > 2.5) { b.v[0] += (rnd() - 0.5) * 120; b.v[1] += 60; g.still = 0; g.saved++; say('free'); } } else g.still = 0;
    if (b.p[1] < DRAIN && g.state === 'play') { say('drain'); g.ball = null; g.state = 'wait'; g.wait = 1.1; }
  };
  g.run = (dt) => { for (let n = Math.round(dt / H); n > 0; n--) g.step(); };
  return g;
}
/** Plays by itself: flips when the ball comes near, lets it roll out along the bar first. Not a good player, but it keeps the ball alive for a while. */
export function robot(g, skill = 1) {
  const b = g.ball; if (!b || g.held) { g.want = [0, 0]; return; } const t = g.t; g.up ??= [0, 0]; for (const i of [0, 1]) {
    const f = FLIP[i], al = (b.p[0] - f.p[0]) * -f.s, dv = b.p[1] - f.p[1], soon = 0.028 * skill, y = dv + b.v[1] * soon, a = al - f.s * b.v[0] * soon, top = -0.5 * a + 2.4; if (g.up[i] > 0) { g.up[i] -= 1 / 60; g.want[i] = g.up[i] > 0 ? 1 : 0; continue; } const zone = a > 2.6 && a < 7.6 && y < top + 0.9 && y > -7 && b.v[1] < 40; if (zone) { g.up[i] = 0.16; g.want[i] = 1; } else g.want[i] = 0; }
  void t; void TAU; void PI; void WX; void MID; void LANE_V; void range;
}
