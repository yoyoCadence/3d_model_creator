// Sound effects synthesised with WebAudio (no sound files to download or license): noise bursts through
// filters for swings and impacts, pitched sweeps for jumps and shots, a two-note horn for each wave.
// The context starts on the first click (browsers only allow audio after the player interacts).

// what a sound is worth over the music: feet and whooshes just heard, blows clear, the big ones not deafening
const TRIM = { boons: 1.4, riposte: 1.3, phoenix: 0.9, hit: 1.25, swing: 2, shoot: 2.2, jump: 1.8, land: 4, dodge: 3, click: 3, sizzle: 1.8, dive: 1.8, break: 2, pop: 1.8, heavy: 1.2, hurt: 1.15,
  slam: 0.7, burst: 0.75, crash: 0.8, topple: 0.8, growl: 1.8, spit: 2, splat: 1.8, bloom: 2, flap: 2, inhale: 1.3, cry: 1.1, bugle: 1.1, aurora: 2, bellow: 1, gate: 0.85, cough: 0.85, crumble: 4.5, lash: 1.2, gale: 1.2, tide: 0.7,
  snap: 1, spout: 0.8, seethe: 1.2, clamwarn: 1.6, ward: 1.1, bubble: 1.2, spin: 1.6, deep: 1, anchor: 0.85, slap: 1.1, clasp: 1, erupt: 1, ink: 1.6, surge: 1.6, maelstrom: 1.1, groan: 1.3, crush: 0.65,
  creak: 2.6, refill: 1.2, toll: 0.66, clank: 1.2, icecrack: 1.1, icebreak: 0.9, frozen: 1.4, splash: 1.6,
  reveal: 0.9, felled: 0.7 };

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 1;  // player setting, 0..1
    this.tonic = 147;  // Hz: horn and jingles sound in the key of the music
    this.onstart = null;  // (ctx) => ...: the first time sound is allowed
  }

  _level() { return this.muted ? 0 : 1.5 * this.volume; }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = this._level();
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      this.master = ctx.createGain();
      this.master.gain.value = this._level();
      const comp = ctx.createDynamicsCompressor();  // many hits at once must not clip
      this.master.connect(comp).connect(ctx.destination);
      const n = ctx.sampleRate;
      this.noise = ctx.createBuffer(1, n, n);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.onstart?.(ctx);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = this._level();
  }

  // ---- building blocks --------------------------------------------------------------------------
  _env(g, t, a, d, peak) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  _noise(t, { dur = 0.2, type = 'bandpass', f0 = 1000, f1 = f0, q = 1, vol = 0.5, attack = 0.005 } = {}) {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this._env(g, t, attack, dur, vol);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + attack + 0.05);
  }

  _tone(t, { dur = 0.2, type = 'sine', f0 = 440, f1 = f0, vol = 0.3, attack = 0.005, lp = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this._env(g, t, attack, dur, vol);
    let out = o;
    if (lp) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      out = o.connect(f);
    }
    out.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + attack + 0.05);
  }

  // ---- the game's sounds ------------------------------------------------------------------------
  // vol: 0..1 (callers fade far-away sounds); kind: projectile flavour for 'shoot'
  play(name, vol = 1, kind = '') {
    if (!this.ctx || this.muted || vol <= 0.01) return;
    const t = this.ctx.currentTime + 0.005, v = vol * (TRIM[name] || 1);
    switch (name) {
      case 'swing':  // whoosh
        this._noise(t, { dur: 0.2, f0: 700, f1: 2600, q: 1.4, vol: 0.35 * v, attack: 0.04 });
        break;
      case 'hit':  // crack + body thump (kind 'big': the combo finisher, deeper and longer)
        this._noise(t, { dur: 0.09, type: 'highpass', f0: 1800, vol: 0.5 * v });
        this._tone(t, { dur: 0.16, f0: 150, f1: 55, vol: 0.6 * v });
        if (kind === 'big') {
          this._tone(t, { dur: 0.4, f0: 95, f1: 32, vol: 0.7 * v });
          this._noise(t + 0.02, { dur: 0.3, type: 'lowpass', f0: 1200, f1: 150, vol: 0.4 * v });
        }
        break;
      case 'tock':  // a blow on the straw partner: the wooden post inside knocks, the straw rustles
        [410, 655].forEach((f, i) => this._tone(t + 0.002 * i, { dur: 0.075 - 0.02 * i, type: 'triangle', f0: f * (0.94 + 0.12 * Math.random()), f1: f * 0.86, vol: (0.34 - 0.12 * i) * v, attack: 0.001 }));
        this._noise(t, { dur: 0.13, type: 'bandpass', f0: 3600, f1: 1900, q: 0.7, vol: 0.20 * v });
        break;
      case 'creak':  // its rope and joints as it draws back
        [0, 0.09, 0.17, 0.24, 0.30].forEach((d, i) => this._tone(t + d, { dur: 0.045, type: 'sawtooth', f0: 210 + 34 * i, f1: 180 + 34 * i, vol: 0.07 * v, attack: 0.004 }));
        this._noise(t, { dur: 0.36, type: 'bandpass', f0: 700, f1: 1500, q: 3, vol: 0.12 * v, attack: 0.06 });
        break;
      case 'refill':  // knocked flat and up again: a wobble that dies down
        [0, 0.13, 0.24, 0.33].forEach((d, i) => this._tone(t + d, { dur: 0.10, type: 'triangle', f0: 300 - 30 * i, f1: 210 - 20 * i, vol: (0.26 - 0.05 * i) * v, attack: 0.002 }));
        this._noise(t, { dur: 0.4, type: 'bandpass', f0: 2600, f1: 900, q: 0.8, vol: 0.18 * v });
        break;
      case 'tick':  // one of several done
        this._tone(t, { dur: 0.18, type: 'sine', f0: 4 * this.tonic, vol: 0.14 * v, attack: 0.002 });
        break;
      case 'lesson':  // a lesson learnt: a fifth and the octave, bright
        [4, 6, 8].forEach((f, i) => this._tone(t + i * 0.075, { dur: 0.42, type: 'triangle', f0: f * this.tonic, vol: 0.13 * v, attack: 0.003 }));
        break;
      case 'break':  // clay / wood cracking apart, then a few pieces clattering down
        this._noise(t, { dur: 0.12, type: 'bandpass', f0: 1400, f1: 700, q: 0.8, vol: 0.55 * v });
        this._tone(t, { dur: 0.12, type: 'triangle', f0: 240, f1: 120, vol: 0.3 * v });
        for (let k = 0; k < 4; k++) {
          this._noise(t + 0.12 + k * 0.07 + Math.random() * 0.04, { dur: 0.04, type: 'bandpass', f0: 2400 + Math.random() * 1500, q: 3, vol: 0.18 * v });
        }
        break;
      case 'pickup':  // heal: two soft rising notes; ember: a brighter chord with a whoosh
        if (kind === 'ember') {
          [523, 784, 1047].forEach((f, i) => this._tone(t + i * 0.05, { dur: 0.4, type: 'triangle', f0: f, f1: f * 1.02, vol: 0.14 * v }));
          this._noise(t, { dur: 0.35, f0: 600, f1: 3000, q: 1, vol: 0.25 * v, attack: 0.05 });
        } else {
          [660, 990].forEach((f, i) => this._tone(t + i * 0.08, { dur: 0.25, type: 'sine', f0: f, f1: f * 1.05, vol: 0.18 * v }));
        }
        break;
      case 'hurt':  // heavier, duller: the player got hit
        this._noise(t, { dur: 0.22, type: 'lowpass', f0: 900, f1: 200, vol: 0.55 * v });
        this._tone(t, { dur: 0.25, type: 'triangle', f0: 110, f1: 40, vol: 0.6 * v });
        break;
      case 'kill':  // low boom with a falling tail
        this._tone(t, { dur: 0.6, f0: 90, f1: 30, vol: 0.6 * v });
        this._noise(t, { dur: 0.5, type: 'lowpass', f0: 600, f1: 80, vol: 0.4 * v, attack: 0.01 });
        break;
      case 'dodge':  // short low swish + scuff of the feet
        this._noise(t, { dur: 0.16, f0: 400, f1: 1400, q: 0.9, vol: 0.3 * v, attack: 0.02 });
        this._noise(t, { dur: 0.08, type: 'lowpass', f0: 700, f1: 250, vol: 0.2 * v });
        break;
      case 'evade':  // a blow passed through the dodge: bright glassy chime
        this._tone(t, { dur: 0.35, type: 'sine', f0: 1320, f1: 1310, vol: 0.16 * v });
        this._tone(t + 0.06, { dur: 0.4, type: 'sine', f0: 1980, f1: 1970, vol: 0.12 * v });
        break;
      case 'jump':
        this._tone(t, { dur: 0.12, type: 'triangle', f0: 260, f1: 480, vol: 0.18 * v });
        break;
      case 'land':
        this._noise(t, { dur: 0.1, type: 'lowpass', f0: 500, f1: 150, vol: 0.35 * v });
        break;
      case 'shoot':
        if (kind === 'arrow') this._noise(t, { dur: 0.12, f0: 3000, f1: 1200, q: 3, vol: 0.4 * v });
        else if (kind === 'orb') this._tone(t, { dur: 0.3, type: 'sine', f0: 520, f1: 980, vol: 0.25 * v });
        else this._tone(t, { dur: 0.18, type: 'sawtooth', f0: 1400, f1: 180, vol: 0.18 * v, lp: 3000 });  // beam / tracer zap
        break;
      case 'wave':  // war horn: two notes (the boss gets a low, falling third)
        if (kind === 'boss') {
          [[0, 147], [0.45, 139], [0.9, 98]].forEach(([d, f]) =>
            this._tone(t + d, { dur: 0.7, type: 'sawtooth', f0: f, f1: f * 0.98, vol: 0.26 * v, attack: 0.08, lp: 700 }));
          this._noise(t, { dur: 1.6, type: 'lowpass', f0: 200, f1: 60, vol: 0.25 * v, attack: 0.3 });
          break;
        }
        this._tone(t, { dur: 0.55, type: 'sawtooth', f0: this.tonic * 1.5, f1: this.tonic * 1.485, vol: 0.22 * v, attack: 0.06, lp: 900 });
        this._tone(t + 0.5, { dur: 0.8, type: 'sawtooth', f0: this.tonic * 2, f1: this.tonic * 1.98, vol: 0.22 * v, attack: 0.06, lp: 1000 });
        break;
      case 'charge':  // the boss crouching: a rising servo whine over a rumble
        this._tone(t, { dur: 0.75, type: 'sawtooth', f0: 90, f1: 360, vol: 0.14 * v, attack: 0.1, lp: 1200 });
        this._noise(t, { dur: 0.75, type: 'lowpass', f0: 150, f1: 400, vol: 0.2 * v, attack: 0.2 });
        break;
      case 'slam':  // landing: a deep boom and a gritty crash
        this._tone(t, { dur: 0.9, f0: 70, f1: 22, vol: 0.9 * v });
        this._noise(t, { dur: 0.7, type: 'lowpass', f0: 1800, f1: 90, vol: 0.6 * v, attack: 0.005 });
        break;
      case 'laser':  // the cutting beam: a harsh hum with a fizz on top, for about a second
        this._tone(t, { dur: 1.15, type: 'sawtooth', f0: 210, f1: 165, vol: 0.2 * v, attack: 0.03, lp: 1500 });
        this._tone(t, { dur: 1.15, type: 'square', f0: 318, f1: 262, vol: 0.08 * v, attack: 0.03, lp: 2200 });
        this._noise(t, { dur: 1.1, f0: 3200, f1: 2200, q: 1.2, vol: 0.2 * v, attack: 0.02 });
        break;
      case 'rush':  // thrusters: a roar that tears past
        this._noise(t, { dur: 0.75, type: 'lowpass', f0: 500, f1: 2600, vol: 0.55 * v, attack: 0.04 });
        this._tone(t, { dur: 0.7, type: 'sawtooth', f0: 70, f1: 150, vol: 0.22 * v, attack: 0.05, lp: 700 });
        break;
      case 'crash':  // armour into stone: a deep crunch, then the plates ringing
        this._tone(t, { dur: 0.6, f0: 85, f1: 26, vol: 0.8 * v });
        this._noise(t, { dur: 0.45, type: 'lowpass', f0: 2400, f1: 160, vol: 0.6 * v });
        [410, 655, 990].forEach((f, i) => this._tone(t + 0.03 * i, { dur: 0.7, type: 'triangle', f0: f, f1: f * 0.98, vol: 0.12 * v }));
        break;
      case 'rune':  // the star being drawn: thin glassy notes climbing
        [523, 622, 784, 932].forEach((f, i) => this._tone(t + i * 0.16, { dur: 0.5, type: 'sine', f0: f, f1: f * 1.02, vol: 0.09 * v, attack: 0.03 }));
        this._noise(t, { dur: 0.9, f0: 1500, f1: 5000, q: 2, vol: 0.07 * v, attack: 0.4 });
        break;
      case 'starburst':  // ...and going up: a bright shatter over a low thud
        this._noise(t, { dur: 0.4, type: 'highpass', f0: 1400, f1: 3600, vol: 0.34 * v });
        [1047, 1245, 1568].forEach((f) => this._tone(t, { dur: 0.6, type: 'triangle', f0: f, f1: f * 0.99, vol: 0.1 * v }));
        this._tone(t, { dur: 0.35, f0: 120, f1: 45, vol: 0.5 * v });
        break;
      case 'pop':  // a hunting orb struck down
        this._tone(t, { dur: 0.14, type: 'sine', f0: 900, f1: 240, vol: 0.22 * v });
        this._noise(t, { dur: 0.1, type: 'highpass', f0: 2600, vol: 0.2 * v });
        break;
      case 'barrage':  // the volley going up: a quick run of launch thumps under a rising hiss
        for (let k = 0; k < 6; k++) this._tone(t + k * 0.07, { dur: 0.09, type: 'square', f0: 210, f1: 70, vol: 0.16 * v, lp: 900 });
        this._noise(t, { dur: 0.6, f0: 500, f1: 4000, q: 0.7, vol: 0.3 * v, attack: 0.05 });
        break;
      case 'boom':  // a shell landing: sharp crack into a rolling low blast
        this._noise(t, { dur: 0.05, type: 'highpass', f0: 2500, vol: 0.4 * v });
        this._noise(t, { dur: 0.5, type: 'lowpass', f0: 2600, f1: 110, vol: 0.55 * v, attack: 0.004 });
        this._tone(t, { dur: 0.45, f0: 85, f1: 30, vol: 0.6 * v });
        break;
      case 'enrage':  // the boss at half health: a grinding two-voice roar over a rumble
        this._tone(t, { dur: 1.1, type: 'sawtooth', f0: 72, f1: 52, vol: 0.3 * v, attack: 0.06, lp: 650 });
        this._tone(t + 0.05, { dur: 1.0, type: 'sawtooth', f0: 109, f1: 77, vol: 0.22 * v, attack: 0.06, lp: 800 });
        this._noise(t, { dur: 1.2, type: 'lowpass', f0: 400, f1: 80, vol: 0.35 * v, attack: 0.1 });
        break;
      case 'topple':  // an iron brazier crashing over: a clang, then the coals whooshing out
        this._tone(t, { dur: 0.35, type: 'triangle', f0: 540, f1: 500, vol: 0.2 * v });
        this._tone(t, { dur: 0.25, type: 'square', f0: 830, f1: 790, vol: 0.06 * v, lp: 2500 });
        this._noise(t + 0.45, { dur: 0.6, type: 'lowpass', f0: 900, f1: 250, vol: 0.4 * v, attack: 0.05 });
        this._tone(t + 0.45, { dur: 0.3, f0: 120, f1: 50, vol: 0.4 * v });
        break;
      case 'sizzle':  // a burn tick
        this._noise(t, { dur: 0.14, type: 'highpass', f0: 2600, f1: 4000, vol: 0.14 * v, attack: 0.01 });
        break;
      case 'scald':  // into the lava and out again: a gulp, then a long fierce hiss
        this._tone(t, { dur: 0.22, f0: 150, f1: 55, vol: 0.5 * v });
        this._noise(t, { dur: 0.7, type: 'highpass', f0: 1800, f1: 3600, vol: 0.32 * v, attack: 0.02 });
        this._noise(t, { dur: 0.35, type: 'lowpass', f0: 1200, f1: 300, vol: 0.35 * v, attack: 0.01 });
        break;
      case 'plummet':  // down through the cloud, and the wind that brings one back
        this._noise(t, { dur: 0.55, f0: 1500, f1: 260, q: 0.8, vol: 0.34 * v, attack: 0.03 });
        this._tone(t, { dur: 0.35, f0: 240, f1: 70, vol: 0.32 * v, attack: 0.02 });
        this._noise(t + 0.28, { dur: 0.8, f0: 300, f1: 1900, q: 0.9, vol: 0.30 * v, attack: 0.22 });
        break;
      case 'gust':  // a wind vent: one breath of air, rising, with a flute's edge to it
        this._noise(t, { dur: 0.6, f0: 380, f1: 2300, q: 1.1, vol: 0.34 * v, attack: 0.05 });
        this._noise(t, { dur: 0.35, type: 'lowpass', f0: 700, f1: 160, vol: 0.30 * v, attack: 0.01 });
        this._tone(t + 0.03, { dur: 0.42, type: 'sine', f0: 392, f1: 784, vol: 0.07 * v, attack: 0.08 });
        break;
      case 'tidewarn':  // a current is about to wake: a shell horn far off, the runes ticking alight, the water drawing breath
        this._tone(t, { dur: 1.7, type: 'triangle', f0: this.tonic * 0.5, f1: this.tonic * 0.75, vol: 0.30 * v, attack: 0.35, lp: 700 });
        this._tone(t + 0.05, { dur: 1.6, type: 'sine', f0: this.tonic, f1: this.tonic * 1.5, vol: 0.12 * v, attack: 0.5 });
        [0, 0.16, 0.31, 0.45, 0.58, 0.70].forEach((d, i) => this._tone(t + d, { dur: 0.22, type: 'sine', f0: this.tonic * 4 * [1, 1.125, 1.25, 1.5, 1.6667, 2][i], f1: this.tonic * 4 * [1, 1.125, 1.25, 1.5, 1.6667, 2][i], vol: 0.09 * v }));
        this._noise(t + 0.6, { dur: 2.2, f0: 160, f1: 900, q: 1.2, vol: 0.26 * v, attack: 1.9 });
        break;
      case 'tide':  // ...and it comes: a weight of water through a stone mouth, near four seconds of it
        this._tone(t, { dur: 0.9, f0: 78, f1: 30, vol: 0.7 * v, attack: 0.02 });
        this._noise(t, { dur: 4.2, type: 'lowpass', f0: 900, f1: 380, vol: 0.62 * v, attack: 0.18 });
        this._noise(t + 0.1, { dur: 3.6, f0: 700, f1: 1500, q: 0.8, vol: 0.20 * v, attack: 0.8 });
        break;
      case 'clamwarn':  // a giant clam has felt a foot on it: its lights race, a wet creak
        [0, 0.07, 0.14, 0.21, 0.28].forEach((d, i) => this._tone(t + d, { dur: 0.06, type: 'sine', f0: this.tonic * (4 + i), f1: this.tonic * (4.4 + i), vol: 0.12 * v, attack: 0.008 }));
        this._noise(t, { dur: 0.36, f0: 240, f1: 620, q: 2.4, vol: 0.24 * v, attack: 0.2 });
        break;
      case 'snap':  // ...and shuts: shell on shell, the thud of it in the sand, water squeezed out
        this._noise(t, { dur: 0.05, type: 'highpass', f0: 1700, vol: 0.5 * v, attack: 0.001 });
        [310, 466, 702].forEach((f, i) => this._tone(t, { dur: 0.13 - i * 0.03, type: 'triangle', f0: f, f1: f * 0.92, vol: 0.26 * v, attack: 0.001 }));
        this._tone(t + 0.01, { dur: 0.38, f0: 116, f1: 38, vol: 0.75 * v });
        this._noise(t + 0.03, { dur: 0.5, type: 'lowpass', f0: 1500, f1: 240, vol: 0.34 * v, attack: 0.02 });
        for (let i = 0; i < 5; i++) { const f = 380 + 120 * ((i * 3) % 5); this._tone(t + 0.16 + i * 0.08, { dur: 0.06, type: 'sine', f0: f, f1: f * 1.8, vol: 0.10 * v, attack: 0.01 }); }
        break;
      case 'seethe':  // a geyser of fire about to go: the ground hums and climbs, bubbles bursting in the throat
        this._tone(t, { dur: 1.8, type: 'sawtooth', f0: 38, f1: 64, vol: 0.30 * v, attack: 0.5, lp: 260 });
        this._noise(t, { dur: 1.9, type: 'lowpass', f0: 180, f1: 700, vol: 0.42 * v, attack: 1.4 });
        for (let i = 0; i < 11; i++) this._tone(t + 0.2 + 1.5 * (i / 11) ** 0.7, { dur: 0.09, f0: 95 + 16 * ((i * 7) % 5), f1: 190 + 30 * ((i * 3) % 4), vol: (0.16 + 0.015 * i) * v, attack: 0.012 });
        break;
      case 'spout':  // ...and up it goes: a burst, the roar of the column, drops pattering down
        this._tone(t, { dur: 0.7, f0: 92, f1: 27, vol: 0.85 * v });
        this._noise(t, { dur: 0.10, type: 'highpass', f0: 1300, vol: 0.34 * v, attack: 0.002 });
        this._noise(t, { dur: 1.35, type: 'lowpass', f0: 3000, f1: 420, vol: 0.62 * v, attack: 0.03 });
        this._noise(t + 0.05, { dur: 1.1, f0: 520, f1: 240, q: 0.9, vol: 0.30 * v, attack: 0.1 });
        for (let i = 0; i < 9; i++) this._noise(t + 1.05 + 0.085 * i, { dur: 0.06, f0: 900 - 60 * i, f1: 340, q: 1.4, vol: (0.20 - 0.014 * i) * v });
        break;
      case 'swept':  // taken by it: a slap of water, then bubbles
        this._noise(t, { dur: 0.32, type: 'lowpass', f0: 1500, f1: 260, vol: 0.5 * v, attack: 0.01 });
        this._tone(t, { dur: 0.26, f0: 170, f1: 60, vol: 0.4 * v });
        for (let i = 0; i < 7; i++) { const f = 320 + 90 * ((i * 5) % 7); this._tone(t + 0.12 + i * 0.075, { dur: 0.07, type: 'sine', f0: f, f1: f * 1.9, vol: 0.13 * v, attack: 0.01 }); }
        break;
      case 'ready':  // burst meter full: a rising shimmer
        [659, 880, 1319].forEach((f, i) => this._tone(t + i * 0.07, { dur: 0.45, type: 'sine', f0: f, f1: f * 1.01, vol: 0.12 * v }));
        break;
      case 'boons':  // three blessings to choose from: a harp going up, each string left ringing
        [2, 2.52, 3, 4, 5.04].forEach((f, i) => this._tone(t + i * 0.085, { dur: 0.9, type: 'triangle', f0: f * this.tonic, vol: 0.11 * v, attack: 0.004 }));
        this._noise(t, { dur: 0.9, f0: 3200, f1: 6500, q: 2, vol: 0.05 * v, attack: 0.3 });
        break;
      case 'blessed':  // ...and one taken: a warm chord swelling, a bell on top
        [1, 1.5, 2, 2.52].forEach((f) => this._tone(t, { dur: 1.1, type: 'triangle', f0: f * this.tonic, f1: f * this.tonic * 1.004, vol: 0.11 * v, attack: 0.09 }));
        [6, 8].forEach((f, i) => this._tone(t + 0.1 + i * 0.09, { dur: 0.9, type: 'sine', f0: f * this.tonic, vol: 0.08 * v, attack: 0.003 }));
        break;
      case 'riposte':  // the blow after a clean dodge: a bright edge on it
        this._tone(t, { dur: 0.22, type: 'sine', f0: 1760, f1: 2350, vol: 0.13 * v, attack: 0.002 });
        this._noise(t, { dur: 0.14, type: 'highpass', f0: 4200, vol: 0.16 * v, attack: 0.002 });
        break;
      case 'thunder':  // thunder step: the crack, then the roll of it
        this._noise(t, { dur: 0.09, type: 'highpass', f0: 2200, vol: 0.55 * v, attack: 0.001 });
        this._noise(t + 0.03, { dur: 0.65, type: 'lowpass', f0: 900, f1: 110, vol: 0.5 * v, attack: 0.01 });
        this._tone(t, { dur: 0.3, f0: 140, f1: 40, vol: 0.45 * v });
        break;
      case 'phoenix':  // up again from the ashes: a rush of flame under a rising fifth
        this._noise(t, { dur: 1.1, f0: 260, f1: 2400, q: 0.7, vol: 0.5 * v, attack: 0.18 });
        [1, 1.5, 2, 3, 4].forEach((f, i) => this._tone(t + i * 0.1, { dur: 0.9, type: 'triangle', f0: f * this.tonic, vol: 0.15 * v, attack: 0.02 }));
        this._tone(t + 0.1, { dur: 0.7, f0: 90, f1: 34, vol: 0.6 * v });
        break;
      case 'burst':  // the burst landing: a deep boom under a bright major chord
        this._tone(t, { dur: 0.8, f0: 80, f1: 26, vol: 0.85 * v });
        this._noise(t, { dur: 0.6, type: 'lowpass', f0: 2400, f1: 120, vol: 0.55 * v, attack: 0.004 });
        [523, 659, 784, 1047].forEach((f) => this._tone(t + 0.02, { dur: 0.7, type: 'triangle', f0: f, f1: f * 1.005, vol: 0.1 * v, attack: 0.01 }));
        break;
      case 'won':
        [4, 5.04, 6, 8].forEach((f, i) => this._tone(t + i * 0.13, { dur: 0.35, type: 'triangle', f0: f * this.tonic, vol: 0.25 * v }));
        break;
      case 'lost':
        [3, 2.67, 2.38, 2].forEach((f, i) => this._tone(t + i * 0.22, { dur: 0.45, type: 'triangle', f0: f * this.tonic, vol: 0.22 * v }));
        break;
      case 'skill':  // an E skill: a rising airy sweep under a bright chime
        this._noise(t, { dur: 0.35, f0: 400, f1: 2600, q: 0.9, vol: 0.3 * v, attack: 0.06 });
        [784, 1175].forEach((f, i) => this._tone(t + 0.05 + i * 0.06, { dur: 0.35, type: 'triangle', f0: f, f1: f * 1.01, vol: 0.12 * v }));
        break;
      case 'blink':  // the witch queen vanishing / appearing: a glassy upward shimmer
        [988, 1480, 1976].forEach((f, i) => this._tone(t + i * 0.03, { dur: 0.25, type: 'sine', f0: f, f1: f * 1.3, vol: 0.09 * v }));
        this._noise(t, { dur: 0.2, f0: 2500, f1: 6000, q: 1.5, vol: 0.12 * v });
        break;
      case 'charged':  // the charged attack is ready: a quick bright double ping
        this._tone(t, { dur: 0.16, type: 'sine', f0: 880, f1: 900, vol: 0.16 * v });
        this._tone(t + 0.07, { dur: 0.3, type: 'sine', f0: 1320, f1: 1340, vol: 0.14 * v });
        break;
      case 'heavy':  // a heavy blow let loose (charged / dash): a deep, broad whoosh with a low thump
        this._noise(t, { dur: 0.3, f0: 320, f1: 1600, q: 0.8, vol: 0.5 * v, attack: 0.03 });
        this._tone(t, { dur: 0.25, type: 'triangle', f0: 140, f1: 60, vol: 0.35 * v });
        break;
      case 'dive':  // the plunge: a short falling whistle
        this._tone(t, { dur: 0.22, type: 'triangle', f0: 950, f1: 320, vol: 0.14 * v });
        this._noise(t, { dur: 0.22, f0: 1800, f1: 600, q: 1.2, vol: 0.2 * v });
        break;
      case 'growl':  // a monster gathering itself (kind: which; a chief: the same throat, larger)
        if (kind.startsWith('golem')) {  // stone grinding on stone, a furnace drawing breath
          this._noise(t, { dur: 0.75, type: 'lowpass', f0: 240, f1: 620, vol: 0.5 * v, attack: 0.18 });
          if (kind !== 'golem') this._tone(t, { dur: 0.95, type: 'sawtooth', f0: 36, f1: 98, vol: 0.3 * v, attack: 0.2, lp: 520 });
          this._tone(t, { dur: 0.7, type: 'sawtooth', f0: 48, f1: 74, vol: 0.22 * v, attack: 0.15, lp: 420 });
        } else if (kind.startsWith('reaper')) {  // cold air along a long blade
          if (kind !== 'reaper') [196, 233].forEach((f) => this._tone(t, { dur: 0.95, type: 'triangle', f0: f, f1: f * 0.94, vol: 0.16 * v, attack: 0.25 }));
          this._noise(t, { dur: 0.7, f0: 900, f1: 3400, q: 3, vol: 0.28 * v, attack: 0.3 });
          this._tone(t, { dur: 0.6, type: 'sine', f0: 1180, f1: 1560, vol: 0.05 * v, attack: 0.25 });
        } else if (kind === 'dragon') {  // a rumble deep in a long throat
          this._tone(t, { dur: 0.7, type: 'sawtooth', f0: 62, f1: 44, vol: 0.34 * v, attack: 0.12, lp: 360 });
          this._tone(t, { dur: 0.7, type: 'sawtooth', f0: 67, f1: 46, vol: 0.26 * v, attack: 0.12, lp: 300 });
          this._noise(t, { dur: 0.7, type: 'lowpass', f0: 300, f1: 180, vol: 0.4 * v, attack: 0.15 });
        } else if (kind === 'kraken') {  // water shut up in something very large
          [0, 0.13, 0.24, 0.38].forEach((d, i) => this._tone(t + d, { dur: 0.17, type: 'sine', f0: 92 + 26 * (i % 2), f1: 178 + 40 * (i % 3), vol: 0.34 * v, attack: 0.03 }));
          this._tone(t, { dur: 0.75, type: 'sawtooth', f0: 41, f1: 58, vol: 0.30 * v, attack: 0.2, lp: 240 });
          this._noise(t + 0.1, { dur: 0.6, f0: 380, f1: 900, q: 4, vol: 0.20 * v, attack: 0.2 });
        } else if (kind.startsWith('crab')) {  // claws clapping, quicker and quicker (the king: with a shell for a horn behind it)
          [0, 0.15, 0.27, 0.36, 0.43, 0.49].forEach((d, i) => {
            this._tone(t + d, { dur: 0.05, type: 'triangle', f0: 720 + 90 * (i % 2), f1: 380, vol: 0.34 * v, attack: 0.002 });
            this._noise(t + d, { dur: 0.035, f0: 2600, f1: 1500, q: 1.4, vol: 0.38 * v });
          });
          if (kind !== 'crab') [147, 220].forEach((f, i) => this._tone(t, { dur: 0.95, type: 'sawtooth', f0: f * 0.97, f1: f, vol: (0.13 - 0.04 * i) * v, attack: 0.22, lp: 700 }));
        } else if (kind === 'stag') {  // a snort, and ice creaking
          [0, 0.22].forEach((d) => this._noise(t + d, { dur: 0.2, f0: 520, f1: 260, q: 0.9, vol: 0.85 * v, attack: 0.02 }));
          this._tone(t + 0.1, { dur: 0.45, type: 'triangle', f0: 1650, f1: 1240, vol: 0.05 * v, attack: 0.1 });
        } else if (kind === 'imp_elite') {  // the slag king: a snarl, wet with slag
          for (let i = 0; i < 4; i++) this._tone(t + i * 0.09, { dur: 0.17, type: 'sawtooth', f0: 150 - i * 16, f1: 88 - i * 6, vol: 0.32 * v, attack: 0.015, lp: 900 });
          this._noise(t, { dur: 0.55, f0: 900, f1: 380, q: 1.1, vol: 0.45 * v, attack: 0.06 });
        } else {  // the fox: two soft falling bells (its lady: a third below, and lower)
          (kind === 'fox_elite' ? [988, 740, 587] : [1319, 988]).forEach((f, i) => this._tone(t + i * 0.14, { dur: 0.6, type: 'sine', f0: f, f1: f * 0.985, vol: 0.09 * v, attack: 0.01 }));
          this._noise(t, { dur: 0.6, f0: 700, f1: 1900, q: 1.4, vol: 0.1 * v, attack: 0.3 });
        }
        break;
      case 'roar':  // the dragon: several throats at once, up and then a long way down, with the air tearing
        [[92, 178, 58], [97, 190, 61], [139, 262, 84]].forEach(([a, b, c], i) => {
          this._tone(t, { dur: 0.34, type: 'sawtooth', f0: a, f1: b, vol: (i === 2 ? 0.16 : 0.3) * v, attack: 0.08, lp: 1500 });
          this._tone(t + 0.27, { dur: 1.35, type: 'sawtooth', f0: b, f1: c, vol: (i === 2 ? 0.2 : 0.36) * v, attack: 0.05, lp: 1300 });
        });
        this._noise(t, { dur: 1.6, f0: 700, f1: 260, q: 0.7, vol: 0.55 * v, attack: 0.2 });
        this._noise(t + 0.2, { dur: 1.1, f0: 1900, f1: 900, q: 1.6, vol: 0.2 * v, attack: 0.1 });
        break;
      case 'cry':  // the nine-tailed fox: a thin high bark drawn out into a wail, a bell under it
        [[520, 1180, 760], [523, 1196, 748]].forEach(([a, b, c], i) => {
          this._tone(t, { dur: 0.22, type: 'triangle', f0: a, f1: b, vol: 0.2 * v, attack: 0.03, lp: 3200 });
          this._tone(t + 0.18, { dur: 1.15, type: i ? 'sine' : 'triangle', f0: b, f1: c, vol: 0.24 * v, attack: 0.03, lp: 2800 });
        });
        this._noise(t, { dur: 1.2, f0: 1500, f1: 900, q: 2.2, vol: 0.14 * v, attack: 0.12 });
        [440, 659].forEach((f, i) => this._tone(t + 0.1 + i * 0.09, { dur: 1.6, type: 'sine', f0: f, f1: f * 0.992, vol: 0.1 * v, attack: 0.01 }));
        break;
      case 'bugle':  // the great stag calling: from the chest up over the break into a long whistle, and down; bells of ice behind it
        [[118, 236, 1], [176, 352, 0.6]].forEach(([a, b, k]) => this._tone(t, { dur: 0.5, type: 'sawtooth', f0: a, f1: b, vol: 0.26 * k * v, attack: 0.1, lp: 1100 }));
        [[354, 940, 690], [357, 952, 684]].forEach(([a, b, c], i) => {
          this._tone(t + 0.36, { dur: 0.36, type: 'triangle', f0: a, f1: b, vol: 0.24 * v, attack: 0.04, lp: 2600 });
          this._tone(t + 0.66, { dur: 1.3, type: i ? 'sine' : 'triangle', f0: b, f1: c, vol: 0.28 * v, attack: 0.05, lp: 2400 });
        });
        this._noise(t + 0.3, { dur: 1.4, f0: 1000, f1: 760, q: 2.4, vol: 0.14 * v, attack: 0.2 });
        [1175, 1568, 1760].forEach((f, i) => this._tone(t + 0.7 + i * 0.13, { dur: 1.3, type: 'sine', f0: f, vol: 0.05 * v, attack: 0.01 }));
        break;
      case 'aurora':  // walls of light on their way: a slow shimmering chord
        [392, 494, 587, 740].forEach((f, i) => this._tone(t + i * 0.12, { dur: 2.2, type: 'sine', f0: f, f1: f * 1.012, vol: 0.09 * v, attack: 0.5 }));
        this._noise(t, { dur: 2.2, f0: 2600, f1: 3900, q: 3, vol: 0.07 * v, attack: 0.9 });
        break;
      case 'bellow':  // the furnace colossus: a horn as big as a house, bricks rattling in it, and steam let go at the end
        [[55, 73, 49], [55.6, 74.2, 49.4], [82, 110, 73], [110, 147, 98]].forEach(([a, b, c], i) => {
          this._tone(t, { dur: 0.42, type: 'sawtooth', f0: a, f1: b, vol: (i > 1 ? 0.2 : 0.34) * v, attack: 0.14, lp: 700 });
          this._tone(t + 0.34, { dur: 1.35, type: 'sawtooth', f0: b, f1: c, vol: (i > 1 ? 0.22 : 0.36) * v, attack: 0.06, lp: 900 });
        });
        this._noise(t, { dur: 1.7, type: 'lowpass', f0: 420, f1: 240, vol: 0.5 * v, attack: 0.25 });
        this._noise(t + 1.2, { dur: 0.8, f0: 2400, f1: 5200, q: 0.8, vol: 0.12 * v, attack: 0.1 });
        break;
      case 'ward':  // a blow on a shield of shell (kind 'broken': it gives)
        this._tone(t, { dur: 0.10, type: 'triangle', f0: 940, f1: 610, vol: 0.30 * v, attack: 0.002 });
        this._tone(t, { dur: 0.16, type: 'triangle', f0: 392, f1: 300, vol: 0.34 * v, attack: 0.002 });
        this._noise(t, { dur: 0.05, f0: 3000, f1: 1700, q: 1.2, vol: 0.40 * v });
        if (kind === 'broken') {
          [0.03, 0.08, 0.15].forEach((d, i) => this._noise(t + d, { dur: 0.09, f0: 2300 - 500 * i, f1: 700, q: 0.9, vol: 0.55 * v }));
          this._tone(t + 0.02, { dur: 0.42, type: 'sine', f0: 190, f1: 64, vol: 0.65 * v });
        }
        break;
      case 'bubble':  // a bubble leaving the mouth
        this._tone(t, { dur: 0.13, type: 'sine', f0: 330 + 160 * Math.random(), f1: 880, vol: 0.22 * v, attack: 0.02 });
        break;
      case 'spin': {  // a great shell going round on a stone floor (kind: how long)
        const T = Number(kind) || 3, n = Math.floor(T / 0.158);
        for (let i = 0; i < n; i++) this._noise(t + i * 0.158, { dur: 0.17, f0: 420, f1: 980, q: 1.6, vol: 0.34 * v * Math.min(1, (i + 2) / 5, (n - i) / 4), attack: 0.07 });
        this._tone(t, { dur: T, type: 'sawtooth', f0: 78, f1: 66, vol: 0.13 * v, attack: 0.4, lp: 300 });
        break;
      }
      case 'deep':  // the kraken calling: whale song from the bottom of a well, and the water shaking with it
        [[46, 88, 39], [46.5, 89, 39.3], [69, 131, 58]].forEach(([a, b, c], i) => {
          this._tone(t, { dur: 0.55, type: 'sawtooth', f0: a, f1: b, vol: (i > 1 ? 0.2 : 0.34) * v, attack: 0.18, lp: 460 });
          this._tone(t + 0.45, { dur: 1.35, type: 'sawtooth', f0: b, f1: c, vol: (i > 1 ? 0.22 : 0.36) * v, attack: 0.08, lp: 620 });
        });
        [[210, 392, 262], [213, 398, 259]].forEach(([a, b, c]) => { this._tone(t + 0.1, { dur: 0.6, type: 'sine', f0: a, f1: b, vol: 0.15 * v, attack: 0.15 }); this._tone(t + 0.62, { dur: 1.3, type: 'sine', f0: b, f1: c, vol: 0.15 * v, attack: 0.08 }); });
        this._noise(t, { dur: 1.8, type: 'lowpass', f0: 300, f1: 180, vol: 0.45 * v, attack: 0.3 });
        break;
      case 'anchor':  // a ship's anchor on stone
        this._tone(t, { dur: 0.42, f0: 105, f1: 30, vol: 0.7 * v });
        this._noise(t, { dur: 0.3, type: 'lowpass', f0: 1700, f1: 160, vol: 0.5 * v });
        [147, 391, 613, 1048, 1571].forEach((f, i) => this._tone(t, { dur: 1.1 - i * 0.17, type: 'triangle', f0: f, f1: f * 0.995, vol: (0.20 - i * 0.032) * v }));
        [0.07, 0.13, 0.17, 0.24].forEach((d, i) => this._tone(t + d, { dur: 0.09, type: 'square', f0: 900 + 260 * (i % 3), f1: 700, vol: 0.035 * v, lp: 3200 }));   // (its chain)
        break;
      case 'slap':  // an arm, wet, whole length
        this._noise(t, { dur: 0.13, type: 'lowpass', f0: 2300, f1: 380, vol: 0.62 * v });
        this._tone(t, { dur: 0.32, f0: 130, f1: 38, vol: 0.6 * v });
        this._noise(t + 0.08, { dur: 0.35, f0: 700, f1: 240, q: 1.2, vol: 0.25 * v, attack: 0.03 });
        break;
      case 'clasp':  // all of them together, and the water that was in between
        this._noise(t, { dur: 0.16, type: 'lowpass', f0: 1500, f1: 260, vol: 0.7 * v });
        this._tone(t, { dur: 0.5, f0: 120, f1: 26, vol: 0.8 * v });
        this._noise(t + 0.1, { dur: 0.8, f0: 600, f1: 1900, q: 1.1, vol: 0.28 * v, attack: 0.05 });
        break;
      case 'erupt':  // the floor breaks and something comes out of it
        [0, 0.05, 0.11].forEach((d, i) => this._noise(t + d, { dur: 0.12, f0: 1000 - i * 200, f1: 260, q: 1, vol: 0.42 * v }));
        this._tone(t, { dur: 0.34, f0: 62, f1: 150, vol: 0.6 * v, attack: 0.02 });
        this._noise(t + 0.08, { dur: 0.4, f0: 420, f1: 1500, q: 1.4, vol: 0.26 * v, attack: 0.05 });
        break;
      case 'ink':  // let go into the water
        this._noise(t, { dur: 1.1, type: 'lowpass', f0: 900, f1: 140, vol: 0.6 * v, attack: 0.05 });
        [0, 0.08, 0.15, 0.25, 0.34, 0.47].forEach((d, i) => this._tone(t + d, { dur: 0.12, type: 'sine', f0: 130 + 50 * (i % 3), f1: 280 + 70 * (i % 2), vol: 0.2 * v, attack: 0.02 }));
        break;
      case 'surge':  // it shoots through the water
        this._noise(t, { dur: 0.65, f0: 240, f1: 1300, q: 0.9, vol: 0.55 * v, attack: 0.06 });
        this._tone(t, { dur: 0.45, f0: 48, f1: 105, vol: 0.45 * v, attack: 0.05 });
        break;
      case 'maelstrom': {  // the sea going round (kind: how long, s), quicker and quicker
        const T = +kind || 3.6;
        this._noise(t, { dur: T, type: 'lowpass', f0: 240, f1: 900, vol: 0.62 * v, attack: T * 0.4 });
        this._noise(t, { dur: T, f0: 320, f1: 1900, q: 2.6, vol: 0.24 * v, attack: T * 0.7 });
        this._tone(t, { dur: T, type: 'sawtooth', f0: 34, f1: 72, vol: 0.24 * v, attack: T * 0.5, lp: 260 });
        for (let k = 0, d = 0; d < T - 0.3; k++) { this._noise(t + d, { dur: 0.42, f0: 380, f1: 760, q: 1.6, vol: 0.18 * v, attack: 0.16 }); d += 0.62 - 0.4 * (d / T); }
        break;
      }
      case 'gate':  // iron doors thrown open (or falling to): a groan of hinges, two leaves striking home
        this._tone(t, { dur: 0.3, type: 'sawtooth', f0: 210, f1: 330, vol: 0.07 * v, attack: 0.08, lp: 1400 });
        [0.22, 0.27].forEach((d) => {
          this._noise(t + d, { dur: 0.12, type: 'highpass', f0: 1500, vol: 0.28 * v });
          [173, 409, 631, 977].forEach((f, i) => this._tone(t + d, { dur: 0.7 - i * 0.12, type: 'triangle', f0: f * (d > 0.25 ? 1.06 : 1), vol: (0.24 - i * 0.05) * v }));
        });
        this._tone(t + 0.22, { dur: 0.35, f0: 96, f1: 44, vol: 0.5 * v });
        break;
      case 'cough':  // slag out of a chimney: a hollow thump and the rush after it
        this._tone(t, { dur: 0.26, f0: 170, f1: 58, vol: 0.6 * v });
        this._noise(t, { dur: 0.32, type: 'lowpass', f0: 1300, f1: 260, vol: 0.5 * v, attack: 0.01 });
        break;
      case 'crack':  // a column's mortar giving way: two dry snaps, grit running down
        [0, 0.07].forEach((d) => this._noise(t + d, { dur: 0.05, type: 'highpass', f0: 1500, vol: 0.4 * v, attack: 0.001 }));
        this._tone(t, { dur: 0.16, f0: 190, f1: 90, vol: 0.4 * v });
        this._noise(t + 0.1, { dur: 0.45, f0: 1400, f1: 700, q: 0.8, vol: 0.12 * v, attack: 0.06 });
        break;
      case 'groan':  // ...and the whole shaft going over: a long grinding that deepens
        this._noise(t, { dur: 1.1, type: 'lowpass', f0: 320, f1: 900, vol: 0.4 * v, attack: 0.25 });
        this._tone(t, { dur: 1.1, type: 'sawtooth', f0: 74, f1: 46, vol: 0.2 * v, attack: 0.2, lp: 420 });
        break;
      case 'crush':  // tons of stone on stone: a boom, then the drums knocking against each other
        this._tone(t, { dur: 1.0, f0: 62, f1: 20, vol: 1.0 * v });
        this._noise(t, { dur: 0.9, type: 'lowpass', f0: 2200, f1: 80, vol: 0.7 * v, attack: 0.004 });
        [0.16, 0.29, 0.44, 0.52].forEach((d, i) => { this._noise(t + d, { dur: 0.12, type: 'lowpass', f0: 1100 - i * 150, f1: 160, vol: (0.36 - 0.06 * i) * v }); this._tone(t + d, { dur: 0.1, f0: 130 - i * 12, f1: 60, vol: 0.24 * v }); });
        break;
      case 'crumble':  // a few stones coming away
        [0, 0.09, 0.15, 0.27, 0.33].forEach((d, i) => this._noise(t + d, { dur: 0.09, f0: 900 - i * 110, f1: 300, q: 1.2, vol: (0.4 - 0.05 * i) * v }));
        break;
      case 'lash':  // nine tails cracking down
        for (let i = 0; i < 5; i++) this._noise(t + i * 0.028, { dur: 0.16, f0: 2600 - i * 260, f1: 500, q: 1.1, vol: 0.3 * v, attack: 0.004 });
        this._tone(t, { dur: 0.3, type: 'triangle', f0: 150, f1: 52, vol: 0.4 * v, attack: 0.005 });
        break;
      case 'gale':  // a wind let loose, near three seconds of it
        this._noise(t, { dur: 2.8, f0: 420, f1: 700, q: 0.7, vol: 0.42 * v, attack: 0.4 });
        this._noise(t + 0.1, { dur: 2.5, f0: 1300, f1: 1750, q: 3, vol: 0.12 * v, attack: 0.6 });
        break;
      case 'inhale':  // the breath drawn before the fire
        this._noise(t, { dur: 1.0, f0: 260, f1: 1500, q: 1.3, vol: 0.34 * v, attack: 0.85 });
        this._tone(t, { dur: 1.0, type: 'sawtooth', f0: 40, f1: 78, vol: 0.2 * v, attack: 0.8, lp: 300 });
        break;
      case 'breath':  // ...and the fire (kind: how long it burns, s): a roaring furnace
        this._noise(t, { dur: +kind || 1.4, type: 'lowpass', f0: 1500, f1: 700, vol: 0.7 * v, attack: 0.06 });
        this._noise(t, { dur: +kind || 1.4, f0: 420, f1: 300, q: 0.6, vol: 0.5 * v, attack: 0.05 });
        this._tone(t, { dur: +kind || 1.4, type: 'sawtooth', f0: 58, f1: 46, vol: 0.2 * v, attack: 0.05, lp: 260 });
        break;
      case 'flap':  // great wings, one beat
        this._noise(t, { dur: 0.34, type: 'lowpass', f0: 240, f1: 760, vol: 0.55 * v, attack: 0.12 });
        this._noise(t + 0.16, { dur: 0.3, type: 'lowpass', f0: 620, f1: 130, vol: 0.4 * v, attack: 0.03 });
        break;
      case 'sweep':  // a heavy tail through the air
        this._noise(t, { dur: 0.4, f0: 220, f1: 900, q: 0.8, vol: 0.6 * v, attack: 0.08 });
        this._tone(t + 0.05, { dur: 0.3, f0: 110, f1: 44, vol: 0.4 * v });
        break;
      case 'stomp':  // a stone fist into the ground
        this._tone(t, { dur: 0.4, f0: 95, f1: 30, vol: 0.7 * v });
        this._noise(t, { dur: 0.35, type: 'lowpass', f0: 1500, f1: 140, vol: 0.5 * v });
        break;
      case 'toll': {  // a great bronze bell: the log's thud, then a voice of uneven partials, each a beating pair, the low ones the longest
        const f = this.tonic * 0.75, big = kind === 'big' ? 1.2 : 1;
        this._tone(t, { dur: 0.14, f0: 210, f1: 90, vol: 0.5 * v });
        this._noise(t, { dur: 0.05, f0: 1300, f1: 500, q: 0.8, vol: 0.30 * v, attack: 0.001 });
        [[1, 4.6, 0.36], [2.01, 3.6, 0.26], [2.42, 2.4, 0.13], [3.03, 2.0, 0.12], [4.16, 1.3, 0.09], [5.43, 0.8, 0.07], [6.80, 0.45, 0.05]].forEach(([r, dur, vol], i) => {
          for (const q of i < 3 ? [0, 1.3] : [0]) this._tone(t, { dur: dur * big, f0: f * r + q, vol: vol * v * big * (i < 3 ? 0.62 : 1), attack: 0.004 });
        });
        break;
      }
      case 'reveal':  // a boss's name comes up: two great drums, and low horns opening on the fifth
        for (const [at, k] of [[0, 0.7], [0.16, 1]]) {
          this._tone(t + at, { dur: 0.9, f0: 96, f1: 38, vol: 0.55 * v * k });
          this._noise(t + at, { dur: 0.09, f0: 900, f1: 260, q: 0.7, vol: 0.3 * v * k, attack: 0.001 });
        }
        [0.5, 0.75, 1, 1.5].forEach((r, i) => { for (const q of [0, 1.1]) this._tone(t + 0.18, { dur: 2.1, type: 'sawtooth', f0: this.tonic * r + q, vol: 0.05 * v * (i ? 1 : 1.5), attack: 0.22 }); });
        break;
      case 'felled':  // the last blow on a boss: the air goes out of the world, a deep drop, a long high ring
        this._noise(t, { dur: 0.3, f0: 2600, f1: 180, q: 0.6, vol: 0.5 * v, attack: 0.002 });
        this._tone(t, { dur: 1.7, f0: 120, f1: 27, vol: 0.7 * v, attack: 0.004 });
        [3, 4.5, 6.02].forEach((r, i) => this._tone(t + 0.03, { dur: 1.9 - 0.3 * i, f0: this.tonic * r, vol: 0.05 * v, attack: 0.02 }));
        break;
      case 'clank':  // ...struck again before it has swung out
        [1, 2.7, 4.3].forEach((r, i) => this._tone(t, { dur: 0.28 - 0.07 * i, type: 'triangle', f0: this.tonic * 1.5 * r, vol: 0.16 * v, attack: 0.002 }));
        this._noise(t, { dur: 0.05, f0: 1700, f1: 800, q: 1, vol: 0.22 * v, attack: 0.001 });
        break;
      case 'icecrack':  // a frozen pond gives: a sharp report, and the cracks running away over it
        this._noise(t, { dur: 0.05, type: 'highpass', f0: 2100, vol: 0.55 * v, attack: 0.001 });
        this._tone(t, { dur: 0.16, f0: 420, f1: 95, vol: 0.5 * v, attack: 0.001 });
        [0.05, 0.09, 0.15, 0.19, 0.27, 0.36].forEach((d, i) => { this._noise(t + d, { dur: 0.03, type: 'highpass', f0: 2600 + 300 * i, vol: (0.28 - 0.03 * i) * v, attack: 0.001 }); this._tone(t + d, { dur: 0.07, type: 'triangle', f0: 1500 - 130 * i, f1: 700, vol: 0.09 * v, attack: 0.001 }); });
        break;
      case 'icebreak':  // ...and breaks: plates knocking together, the water coming up through them
        this._tone(t, { dur: 0.4, f0: 170, f1: 44, vol: 0.7 * v });
        this._noise(t, { dur: 0.22, type: 'highpass', f0: 1700, f1: 3400, vol: 0.42 * v, attack: 0.002 });
        for (let k = 0; k < 7; k++) this._tone(t + 0.03 + 0.05 * k, { dur: 0.12, type: 'triangle', f0: 620 + 210 * ((k * 5) % 7), f1: 420 + 120 * ((k * 5) % 7), vol: 0.10 * v, attack: 0.001 });
        this._noise(t + 0.08, { dur: 0.7, type: 'lowpass', f0: 1900, f1: 320, vol: 0.44 * v, attack: 0.06 });
        break;
      case 'frozen':  // somebody freezing stiff: a rising creak of crystals
        for (let k = 0; k < 8; k++) this._tone(t + 0.045 * k, { dur: 0.16, type: 'triangle', f0: 900 * 1.13 ** k, f1: 1000 * 1.13 ** k, vol: 0.075 * v, attack: 0.004 });
        this._noise(t, { dur: 0.42, type: 'highpass', f0: 3200, f1: 6400, vol: 0.20 * v, attack: 0.12 });
        break;
      case 'splash':  // into the water of it, to the knee
        this._noise(t, { dur: 0.32, f0: 1100, f1: 420, q: 0.8, vol: 0.40 * v, attack: 0.012 });
        this._tone(t + 0.02, { dur: 0.12, f0: 230, f1: 120, vol: 0.22 * v });
        break;
      case 'shatter':  // ice going to pieces
        this._noise(t, { dur: 0.3, type: 'highpass', f0: 2600, f1: 5200, vol: 0.34 * v });
        for (let k = 0; k < 6; k++) this._tone(t + 0.02 + k * 0.045 * (0.6 + Math.random() * 0.8), { dur: 0.22, type: 'triangle', f0: 1500 + Math.random() * 2400, vol: 0.07 * v });
        this._tone(t, { dur: 0.2, f0: 150, f1: 60, vol: 0.3 * v });
        break;
      case 'spit':  // a gob of slag on its way: a wet cough
        this._noise(t, { dur: 0.16, f0: 900, f1: 300, q: 1.4, vol: 0.4 * v });
        this._tone(t, { dur: 0.16, type: 'square', f0: 240, f1: 90, vol: 0.12 * v, lp: 900 });
        break;
      case 'splat':  // ...and where it lands: a slap, then a hiss
        this._noise(t, { dur: 0.12, type: 'lowpass', f0: 1800, f1: 300, vol: 0.45 * v });
        this._noise(t + 0.06, { dur: 0.6, type: 'highpass', f0: 3600, f1: 2200, vol: 0.12 * v, attack: 0.04 });
        break;
      case 'bloom':  // a flower of fox-fire opening
        this._noise(t, { dur: 0.38, f0: 420, f1: 2300, q: 0.8, vol: 0.32 * v, attack: 0.03 });
        this._tone(t, { dur: 0.4, type: 'sine', f0: 660, f1: 990, vol: 0.09 * v, attack: 0.02 });
        break;
      case 'click':
        this._tone(t, { dur: 0.05, type: 'square', f0: 900, f1: 700, vol: 0.08 * v, lp: 2500 });
        break;
      default:
    }
  }
}
