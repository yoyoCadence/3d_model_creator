// A game controller: reads whichever pad was touched last (the browser's "standard" layout), gives its sticks a round
// dead zone, and walks the menu cards with it. The frame round an artifact may refuse gamepads: then there is just none.
export const BTN = { jump: 0, dodge: 1, attack: 2, skill: 3, lock: 4, hit2: 5, sprint: 6, ult: 7, back: 8, start: 9, run: 10, lock2: 11,
  up: 12, down: 13, left: 14, right: 15 };
const NAME = Object.fromEntries(Object.entries(BTN).map(([k, i]) => [i, k]));
const DEAD = 0.17;

// what is printed on the buttons, by maker (the layout goes by place: "jump" is the lowest of the four everywhere)
const FACE = {
  xbox: { jump: 'A', dodge: 'B', attack: 'X', skill: 'Y', lock: 'LB', sprint: 'LT', ult: 'RT', start: '☰', back: '⧉', stick: 'R3' },
  sony: { jump: '✕', dodge: '○', attack: '□', skill: '△', lock: 'L1', sprint: 'L2', ult: 'R2', start: 'OPTIONS', back: 'CREATE', stick: 'R3' },
  nintendo: { jump: 'B', dodge: 'A', attack: 'Y', skill: 'X', lock: 'L', sprint: 'ZL', ult: 'ZR', start: '＋', back: '－', stick: 'R3' },
};
export const maker = (id = '') => (/054c|sony|dualshock|dualsense|playstation/i.test(id) ? 'sony'
  : /057e|nintendo|switch|joy-?con/i.test(id) ? 'nintendo' : 'xbox');

const round = (x = 0, y = 0) => {  // a round dead zone, the rest stretched back to 0..1
  const l = Math.hypot(x, y);
  if (l < DEAD) return { x: 0, y: 0 };
  const k = Math.min(1, (l - DEAD) / (0.95 - DEAD)) / l;
  return { x: x * k, y: y * k };
};

export class Pad {
  constructor() {
    this.index = -1;
    this.down = new Set();   // buttons held now, by name
    this.hits = new Set();   // pressed since the last poll
    this.move = { x: 0, y: 0 };  // left stick, y = up
    this.look = { x: 0, y: 0 };  // right stick, y = down
    this.used = false;       // touched in this poll
    this.face = FACE.xbox;
  }

  static all() { try { return [...(navigator.getGamepads?.() || [])].filter((g) => g?.connected && g.buttons.length >= 10 && g.axes.length >= 2); } catch { return []; } }

  // true while a pad is there
  poll() {
    const pads = Pad.all(), was = this.down;
    this.hits.clear();
    this.used = false;
    if (!pads.length) { this.index = -1; this.down = new Set(); this.move = { x: 0, y: 0 }; this.look = { x: 0, y: 0 }; return false; }
    const busy = (g) => g.buttons.some((b) => b.pressed || b.value > 0.5) || g.axes.slice(0, 4).some((a) => Math.abs(a) > 0.35);
    const cur = pads.find((g) => g.index === this.index), g = (cur && busy(cur) ? cur : pads.find(busy)) || cur || pads[0];
    if (g.index !== this.index) { this.index = g.index; this.face = FACE[maker(g.id)]; }
    this.pad = g;
    this.down = new Set();
    g.buttons.forEach((b, i) => { if (NAME[i] && (b.pressed || b.value > 0.5)) this.down.add(NAME[i]); });
    for (const k of this.down) if (!was.has(k)) this.hits.add(k);
    const L = round(g.axes[0], g.axes[1]);
    this.move = { x: L.x, y: -L.y || 0 };
    this.look = round(g.axes[2], g.axes[3]);
    this.used = busy(g);
    return true;
  }

  rumble(strong, weak, ms) {
    try { this.pad?.vibrationActuator?.playEffect?.('dual-rumble', { strongMagnitude: strong, weakMagnitude: weak, duration: ms, startDelay: 0 })?.catch?.(() => {}); } catch { /* no motor */ }
  }
}

// the cards: D-pad or left stick moves the focus to the next control that way, the lowest button presses it, the right-hand one goes
// back; on a slider left / right change it; the right stick scrolls
export class PadMenu {
  constructor(pad, card, { back, start }) {
    Object.assign(this, { pad, card, back, start, wait: 0, dir: null });
  }

  controls() {
    return [...this.card.querySelectorAll('button, input')].filter((e) => !e.disabled && e.offsetParent !== null);
  }

  go(dx, dy) {
    const all = this.controls(), at = document.activeElement;
    if (!all.includes(at)) { (all.find((e) => e.classList.contains('primary')) || all[0])?.focus(); return; }
    if (dx && at.type === 'range') {
      at[dx > 0 ? 'stepUp' : 'stepDown']();
      for (const t of ['input', 'change']) at.dispatchEvent(new Event(t, { bubbles: true }));
      return;
    }
    const a = at.getBoundingClientRect(), gap = (lo, hi, lo2, hi2) => Math.max(0, lo2 - hi, lo - hi2);
    let best = null, least = Infinity;
    for (const e of all) {
      if (e === at) continue;
      const b = e.getBoundingClientRect();
      const along = dx ? (b.left + b.right - a.left - a.right) / 2 * dx : (b.top + b.bottom - a.top - a.bottom) / 2 * dy;
      if (along < 6) continue;
      const off = dx ? gap(a.top, a.bottom, b.top, b.bottom) : gap(a.left, a.right, b.left, b.right);
      if (dx && off > 0 && e.closest('.plate') === at.closest('.plate')) continue;  // sideways stays in the row, or goes over to another panel
      const mid = dx ? 0 : Math.abs(b.left + b.right - a.left - a.right) / 2, s = along + off * 1.5 + mid * 0.12;
      if (s < least) { least = s; best = e; }
    }
    best?.focus();
    best?.scrollIntoView({ block: 'nearest' });
  }

  update(dt) {
    const P = this.pad, m = P.move;
    const dir = P.down.has('up') ? 'u' : P.down.has('down') ? 'd' : P.down.has('left') ? 'l' : P.down.has('right') ? 'r'
      : Math.hypot(m.x, m.y) < 0.55 ? null : Math.abs(m.x) > Math.abs(m.y) ? (m.x > 0 ? 'r' : 'l') : m.y > 0 ? 'u' : 'd';
    this.wait -= dt;
    if (dir !== this.dir || (dir && this.wait <= 0)) {
      this.wait = dir === this.dir ? 0.12 : 0.38;
      this.dir = dir;
      if (dir) this.go({ l: -1, r: 1 }[dir] || 0, { u: -1, d: 1 }[dir] || 0);
    }
    if (P.look.y) this.card.firstElementChild.scrollTop += P.look.y * 900 * dt;
    if (P.hits.has('jump')) {
      const at = document.activeElement;
      if (this.controls().includes(at)) at.click(); else this.go(0, 1);
    } else if (P.hits.has('dodge')) this.back();
    else if (P.hits.has('start')) this.start();
  }
}
