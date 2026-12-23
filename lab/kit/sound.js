// Small mechanical noises and notes, all synthesised, so a mechanism can be heard as well as seen.
// Kinds: click clack snap ratchet coin pop thud slide whirr beep note
const lerp = (c, a, b, t, d) => { a.setValueAtTime(b, t); a.exponentialRampToValueAtTime(0.0001, t + d); };

export function createSound() {
  let ctx = null, out = null, noise = null;
  const S = {
    muted: false,
    /** Browsers allow sound only after a click: call this from the handler. */
    wake() { if (!ctx) { try { ctx = new (window.AudioContext ?? window.webkitAudioContext)(); } catch { return false; } out = ctx.createGain(); out.gain.value = 0.5; const k = ctx.createDynamicsCompressor(); out.connect(k); k.connect(ctx.destination); const n = ctx.sampleRate; noise = ctx.createBuffer(1, n, n); const d = noise.getChannelData(0); let s = 7; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823 - 1; } } if (ctx.state === 'suspended') ctx.resume(); return true; },
    play(kind, { f = 440, gain = 1, at = 0 } = {}) { if (S.muted || !ctx || !kind) return; const t = ctx.currentTime + at; (KINDS[kind] ?? KINDS.click)(t, f, gain); },
  };
  const tone = (t, f, d, g, type = 'sine', f2 = f) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + d); lerp(ctx, a.gain, g, t, d); o.connect(a); a.connect(out); o.start(t); o.stop(t + d + 0.02); };
  const hiss = (t, d, g, f, q = 1, type = 'bandpass', f2 = f) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = noise; b.type = type; b.frequency.setValueAtTime(f, t); if (f2 !== f) b.frequency.exponentialRampToValueAtTime(f2, t + d); b.Q.value = q; lerp(ctx, a.gain, g, t, d); s.connect(b); b.connect(a); a.connect(out); s.start(t, (t * 7.13) % 0.5, d + 0.05); };
  const KINDS = {
    click: (t, f, g) => { hiss(t, 0.02, 0.5 * g, 3800, 2); tone(t, 2100, 0.018, 0.12 * g, 'square'); },
    clack: (t, f, g) => { hiss(t, 0.05, 0.6 * g, 1500, 1.5); tone(t, 420, 0.06, 0.25 * g, 'triangle', 260); },
    snap: (t, f, g) => { hiss(t, 0.03, 0.7 * g, 2600, 1); tone(t + 0.012, 900, 0.04, 0.25 * g, 'triangle', 500); },
    ratchet: (t, f, g) => { for (let i = 0; i < 4; i++) { hiss(t + i * 0.055, 0.025, 0.45 * g, 2300 + i * 130, 3); tone(t + i * 0.055, 640, 0.03, 0.12 * g, 'square', 420); } },
    coin: (t, f, g) => { for (const [k, d] of [[3150, 0], [4720, 0.01], [3980, 0.09], [5210, 0.1], [3560, 0.2]]) tone(t + d, k, 0.35, 0.09 * g); },
    pop: (t, f, g) => { tone(t, 320, 0.09, 0.5 * g, 'sine', 980); hiss(t, 0.03, 0.35 * g, 1800, 1); },
    thud: (t, f, g) => { tone(t, 150, 0.14, 0.6 * g, 'sine', 62); hiss(t, 0.05, 0.25 * g, 500, 1, 'lowpass'); },
    slide: (t, f, g) => hiss(t, 0.35, 0.18 * g, 900, 0.8, 'bandpass', 2400),
    whirr: (t, f, g) => { tone(t, 90, 0.8, 0.12 * g, 'sawtooth', 130); hiss(t, 0.8, 0.07 * g, 1200, 1); },
    beep: (t, f, g) => tone(t, f, 0.09, 0.16 * g, 'square'),
    // a plucked steel tooth: fundamental, a stiff-bar overtone, a tiny attack
    note: (t, f, g) => { tone(t, f, 1.5, 0.3 * g); tone(t, f * 2.76, 0.35, 0.08 * g); tone(t, f * 5.4, 0.09, 0.04 * g); hiss(t, 0.008, 0.12 * g, 5000, 1); },
  };
  return S;
}
