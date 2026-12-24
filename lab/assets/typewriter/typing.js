// The typist: what a typewriter remembers while somebody works it. Page only; the GLB carries the Type motion instead.
// A press sinks a key; the bar follows the key (model.js), so it reaches the paper exactly when the key reaches the bottom. The letter is
// printed at that moment, and the carriage steps when the key comes back up half way: the escapement of a real machine.
import { D, CHAR, LINE } from './sheet.js';
import { smooth, clamp, lerp } from '../../kit/geo.js';

/** What the upper letter on each slug is; letters simply become capitals. */
export const SHIFTED = { 1: '!', 2: '"', 3: '#', 4: '$', 5: '%', 6: '_', 7: '&', 8: "'", 9: '(', 0: ')', '-': '*', '½': '¼', ';': ':', "'": '@', ',': '?', '/': '+' };
const DOWN = 0.055, RISE = 0.12, TOP = 34, CODES = { Minus: '-', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backquote: '½', Space: 'space', Backspace: 'BACK', Tab: 'TAB', Enter: 'return', NumpadEnter: 'return', CapsLock: 'LOCK' };

export function typist({ rest, KEYS, keyOf, page, upMax }) {
  const [LEFT, RIGHT] = D.carriage.margins, BELL = RIGHT - D.carriage.bell, s = rest(), noises = [], held = new Map();
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') CODES[`Key${c}`] = c; for (const c of '0123456789') CODES[`Digit${c}`] = c;
  let col = 0, extra = 0, lock = false, once = false, shiftKeys = false, upTo = s.up, back = null, sheet = null, bell = 9, idle = 9, typed = false; const waiting = [];
  const say = (kind, gain = 1, f) => noises.push({ kind, gain, f }), wake = () => { me.live = true; idle = 0; }, busy = () => sheet || (back && !back.home);
  /** A letter is on its way until the carriage has stepped; whatever comes meanwhile waits its turn, in order. */
  const flying = () => [...held.values()].some((h) => h.types && !h.blocked && !h.stepped), later = (now, act) => { wake(); if (now || !(busy() || flying() || waiting.length)) return false; for (const h of held.values()) h.go = false; if (waiting.length < 40) waiting.push(act); return true; };
  /** A key goes down. Function keys act at once; a letter waits for the bottom of the stroke. */
  function press(i, cap = shiftKeys !== lock || once, now = false) {
    if (i === null || i === undefined) return; if (later(now, () => press(i, cap, true))) return; const name = i === 'space' ? ' ' : KEYS[i].s; let blocked = false;
    if (name === 'SHIFT') { once = !once; say('click', 0.5); } else if (name === 'LOCK') { lock = !lock; say('clack', 0.5); } else if (name === 'MAR') { extra = 5; say('click', 0.6); }
    else if (name === 'BACK') { if (col > LEFT) col--; say('clack', 0.5); } else if (name === 'TAB') { col = Math.min(RIGHT, (Math.floor((col - LEFT) / 8) + 1) * 8 + LEFT); say('slide', 0.7); }
    else if (col >= RIGHT + extra) { blocked = true; say('clack', 0.6); } // at the right margin the keys lock
    for (const [k, h] of held) if (k !== i) h.go = false; // one bar at a time, or they jam
    held.set(i, { d: s.down.get(i) ?? 0, age: 0, go: true, hit: false, blocked, cap, types: name.length === 1 });
  }
  const me = {
    state: s, live: false, codes: [...Object.keys(CODES), 'ShiftLeft', 'ShiftRight'], press,
    /** The loop asks for the machine back: at its start, or once the visitor has been still for a while. True when it is handed over. */
    release(t) { if (!me.live || busy() || idle < (t < 0.1 ? 0.6 : 3)) return false; me.live = false; s.down.clear(); held.clear(); if (typed) { typed = false; upTo = s.up = Math.min(upMax, upTo + LINE); } col = 0; return true; },
    return(now = false) { if (!later(now, () => me.return(true))) back = { t: 0, from: col, long: 0.35 + (col - LEFT) * CHAR / 420 }; },
    newSheet(now = false) { if (!later(now, () => me.newSheet(true))) sheet = { t: 0, from: upTo }; },
    tick(dt, { keys, pressed, values }, pointed) {
      idle += dt; shiftKeys = ['ShiftLeft', 'ShiftRight'].some((c) => keys.has(c) || pressed.has(c)); if (waiting.length && !busy() && !flying()) waiting.shift()();
      for (const c of pressed) { const n = CODES[c]; if (n === 'return') { me.return(); say('ratchet', 0.8); } else if (n) press(n === 'space' ? n : keyOf.get(n)); }
      if (shiftKeys) wake(); const capital = [...held.values()].some((h) => h.cap && !h.hit) || shiftKeys !== lock || once; s.shift += clamp((capital ? 1 : 0) - s.shift, -dt / 0.07, dt / 0.07);
      const onKeys = new Set([...keys].map((c) => CODES[c]).filter(Boolean).map((n) => (n === 'space' ? n : keyOf.get(n)))); if (values.Keys > 0.01) onKeys.add(pointed);
      for (const [i, h] of held) {
        h.age += dt; const want = (h.go && onKeys.has(i)) || (!h.hit && h.types && !h.blocked) || h.age < DOWN ? (h.blocked ? 0.35 : 1) : 0; h.d += clamp(want - h.d, -dt / RISE, dt / DOWN);
        if (h.types && !h.blocked && !h.hit && h.d >= 0.999) { h.hit = true; if (i === 'space') say('clack', 0.6); else { const c = KEYS[i].s; typed = true; page.print(h.cap ? SHIFTED[c] ?? c : c.toLowerCase(), col, upTo); say('snap', 0.9); s.reelTo = (s.reelTo ?? 0) + 0.16; } once = false; }
        if (h.hit && !h.stepped && h.d < 0.5) { h.stepped = true; col++; say('click', 0.35); if (col === BELL) { bell = 0; say('note', 0.8, 1980); say('note', 0.35, 2950); } }
        if (h.d <= 0 && h.age > DOWN) { held.delete(i); s.down.delete(i); } else s.down.set(i, h.d);
      }
      const lk = keyOf.get('LOCK'); if (lock) s.down.set(lk, 0.7); else if (!held.has(lk)) s.down.delete(lk);
      for (const [i, k] of KEYS.entries()) if (k.s === 'SHIFT' && !held.has(i)) { if (shiftKeys || once) s.down.set(i, s.shift); else s.down.delete(i); }
      s.reel += ((s.reelTo ?? 0) - s.reel) * Math.min(1, dt * 14); bell += dt; s.hammer = bell < 0.4 ? 0.16 * Math.sin(bell * 40) * Math.exp(-bell * 12) : 0;
      if (back) { // the lever takes up a line first, then drags the carriage home
        const b = back; b.t += dt; s.lever = smooth(0, 0.16, b.t) * (1 - smooth(b.long + 0.2, b.long + 0.42, b.t)); if (!b.fed && b.t > 0.06) { b.fed = true; if (upTo + page.knob() + LINE > upMax) b.full = true; else upTo += LINE; say('ratchet', 0.4); }
        if (!b.slid && b.t > 0.18) { b.slid = true; say('slide', 0.9); } const k = smooth(0.16, 0.16 + b.long, b.t), x = -CHAR * (b.from + (LEFT - b.from) * k); s.x = x; if (!b.home && k >= 1) { b.home = true; typed = false; col = LEFT; extra = 0; say('thud', 0.8); } if (b.t > b.long + 0.42) { back = null; s.lever = 0; if (b.full) me.newSheet(); }
      } else s.x += clamp(-CHAR * col - s.x, -Math.max(dt * 90, dt * 9 * Math.abs(-CHAR * col - s.x)), Math.max(dt * 90, dt * 9 * Math.abs(-CHAR * col - s.x)));
      if (sheet) { // the old page is pulled up and away, a clean one is wound in from behind
        const q = sheet; q.t += dt; s.out = q.t < 0.62 ? smooth(0, 0.62, q.t) : 0; if (!q.swapped && q.t >= 0.62) { q.swapped = true; page.clear(); say('ratchet', 0.6); } if (q.swapped) { upTo = lerp(-46, TOP - page.knob(), smooth(0.62, 1.4, q.t)); s.up = upTo; } if (q.t > 1.4) { sheet = null; col = LEFT; typed = false; }
      } else s.up += clamp(upTo - s.up, -dt * 60, dt * 60);
      return noises.splice(0);
    },
  };
  return me;
}
