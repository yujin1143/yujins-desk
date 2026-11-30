/* ==========================================================================
   Mingming — Cozy Game Sound Design (Web Audio API)
   Zero external audio files needed — warm tactile Nintendo/Stardew-inspired
   chirps, clicks, chimes, cat purr, plus procedural rain/brown-noise/lo-fi!
   ========================================================================== */

class CozySoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.55;
    this.ambienceMode = 'off';
    this.ambienceNodes = [];
    this.lofiTimer = null;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  configure({ enabled, volume }) {
    if (typeof enabled === 'boolean') this.enabled = enabled;
    if (typeof volume === 'number') this.volume = Math.max(0, Math.min(1, volume));
  }

  _tone(freq, { type = 'triangle', start = 0, duration = 0.08, gain = 0.22, slideTo = null } = {}) {
    if (!this.enabled) return;
    const ctx = this.init();
    if (!ctx) return;

    const now = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    const peak = Math.max(0.001, gain * this.volume);
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(peak, now + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  // Soft wooden button tap with subtle pitch variation
  click() {
    const jitter = 0.96 + Math.random() * 0.08;
    this._tone(440 * jitter, { type: 'triangle', duration: 0.045, gain: 0.16, slideTo: 310 * jitter });
  }

  // Gentle notebook tab flip
  tab() {
    this._tone(392, { type: 'sine', duration: 0.055, gain: 0.14 });
    this._tone(523.25, { type: 'triangle', start: 0.035, duration: 0.065, gain: 0.12 });
  }

  // Checkbox / coin pop
  check() {
    this._tone(523.25, { type: 'triangle', duration: 0.07, gain: 0.22 });
    this._tone(783.99, { type: 'triangle', start: 0.055, duration: 0.12, gain: 0.20 });
  }

  // Uncheck soft wooden drop
  uncheck() {
    this._tone(370, { type: 'triangle', duration: 0.06, gain: 0.14, slideTo: 260 });
  }

  // Cozy quest complete arpeggio
  complete() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this._tone(n, { type: 'triangle', start: idx * 0.065, duration: 0.18, gain: 0.2 });
    });
  }

  // Warm retro level-up jingle
  levelUp() {
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this._tone(n, { type: 'triangle', start: idx * 0.075, duration: 0.24, gain: 0.22 });
      this._tone(n * 0.5, { type: 'sine', start: idx * 0.075, duration: 0.22, gain: 0.12 });
    });
  }

  // Cute pixel cat chirp + purr flutter
  pet() {
    this._tone(540, { type: 'sine', duration: 0.09, gain: 0.16, slideTo: 790 });
    this._tone(760, { type: 'sine', start: 0.085, duration: 0.1, gain: 0.13, slideTo: 620 });
    // Tiny warm purr ticks
    for (let i = 0; i < 4; i++) {
      this._tone(110 + (i % 2) * 14, { type: 'triangle', start: 0.16 + i * 0.055, duration: 0.045, gain: 0.09 });
    }
  }

  // Water cup glug pop
  water() {
    this._tone(340, { type: 'sine', duration: 0.07, gain: 0.18, slideTo: 640 });
    this._tone(680, { type: 'sine', start: 0.065, duration: 0.09, gain: 0.14, slideTo: 920 });
  }

  // Flashcard flip tick
  flip() {
    this._tone(310, { type: 'triangle', duration: 0.04, gain: 0.14, slideTo: 480 });
  }

  // Brain-dump burn/crumple release
  toss() {
    this._tone(240, { type: 'triangle', duration: 0.12, gain: 0.18, slideTo: 95 });
    this._tone(420, { type: 'sine', start: 0.09, duration: 0.14, gain: 0.12, slideTo: 580 });
  }

  // Cozy study bell when timer ends
  timerDone() {
    const bell = [659.25, 783.99, 1046.5, 783.99, 1046.5];
    bell.forEach((n, i) => {
      this._tone(n, { type: 'sine', start: i * 0.14, duration: 0.35, gain: 0.22 });
    });
  }

  // Soft low thud (never jarring)
  error() {
    this._tone(180, { duration: 0.11, gain: 0.18, slideTo: 130 });
  }

  // Subtle soft pawstep tick while roaming
  paw() {
    const jitter = 0.92 + Math.random() * 0.16;
    this._tone(210 * jitter, { type: 'sine', duration: 0.025, gain: 0.045, slideTo: 140 });
  }

  // Friendly curious chirp when the cat AI pops up with an idea
  meow() {
    this._tone(480, { type: 'sine', duration: 0.08, gain: 0.14, slideTo: 690 });
    this._tone(660, { type: 'triangle', start: 0.075, duration: 0.09, gain: 0.11, slideTo: 580 });
  }

  // Cozy sparkle arpeggio when generating flashcards / syncing
  sparkle() {
    [587.33, 739.99, 880, 1174.66].forEach((n, i) => {
      this._tone(n, { type: 'sine', start: i * 0.05, duration: 0.16, gain: 0.16 });
    });
  }

  // Soft landing boop after dragging the cat
  boop() {
    this._tone(310, { type: 'sine', duration: 0.07, gain: 0.15, slideTo: 460 });
  }

  // Procedural Cozy Study Ambience (Rain, Brown Noise, Lo-Fi, Cafe Jazz, Rainy Jazz, Fireplace)
  stopAmbience() {
    this.ambienceMode = 'off';
    if (this.lofiTimer) {
      clearInterval(this.lofiTimer);
      this.lofiTimer = null;
    }
    if (this.auxTimer) {
      clearInterval(this.auxTimer);
      this.auxTimer = null;
    }
    this.ambienceNodes.forEach((node) => {
      try {
        if (node.stop) node.stop();
        if (node.disconnect) node.disconnect();
      } catch {}
    });
    this.ambienceNodes = [];
  }

  _startNoiseLayer(ctx, { type = 'rain', gainLevel = 0.09, freq = 950, filterType = 'bandpass', q = 0.6 } = {}) {
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      if (type === 'brown') {
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.5;
      } else {
        data[i] = (lastOut + 0.08 * white) / 1.08;
        lastOut = data[i];
        data[i] *= 1.3;
      }
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.value = gainLevel * Math.max(0.25, this.volume);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
    this.ambienceNodes.push(source, filter, gain);
  }

  _playJazzBrush(ctx, when, level = 0.028) {
    const len = Math.floor(ctx.sampleRate * 0.055);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(level * Math.max(0.25, this.volume), when);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + 0.055);
    src.connect(hp);
    hp.connect(amp);
    amp.connect(ctx.destination);
    src.start(when);
  }

  _startJazzLoop(ctx, targetMode) {
    // Warm Cafe Jazz ii-V-I-vi progression: Dm9 -> G13 -> Cmaj9 -> A7b13
    const bars = [
      { bass: [73.42, 87.31, 98.00, 103.83], chord: [261.63, 329.63, 349.23, 440.00] },
      { bass: [98.00, 110.00, 123.47, 130.81], chord: [246.94, 329.63, 349.23, 440.00] },
      { bass: [65.41, 82.41, 98.00, 110.00], chord: [246.94, 293.66, 329.63, 392.00] },
      { bass: [110.00, 98.00, 87.31, 82.41], chord: [207.65, 261.63, 311.13, 392.00] },
    ];
    let barIdx = 0;
    const beat = 0.62; // ~96 BPM cozy jazz swing

    const playBar = () => {
      if (this.ambienceMode !== targetMode) return;
      const bar = bars[barIdx % bars.length];
      barIdx += 1;
      const t0 = ctx.currentTime + 0.03;

      // Walking upright bass (4 quarter notes)
      bar.bass.forEach((f, b) => {
        const start = t0 + b * beat;
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const amp = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, start);
        lp.type = 'lowpass';
        lp.frequency.value = 340;
        const pk = 0.11 * Math.max(0.25, this.volume);
        amp.gain.setValueAtTime(0.0001, start);
        amp.gain.linearRampToValueAtTime(pk, start + 0.02);
        amp.gain.exponentialRampToValueAtTime(0.0001, start + beat * 0.88);
        osc.connect(lp);
        lp.connect(amp);
        amp.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + beat * 0.92);
      });

      // Soft Rhodes jazz comping (beat 1 + swung "and" of 2)
      [0, beat * 1.66].forEach((offset, hit) => {
        bar.chord.forEach((freq, idx) => {
          const start = t0 + offset + idx * 0.028;
          const osc = ctx.createOscillator();
          const lp = ctx.createBiquadFilter();
          const amp = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);
          lp.type = 'lowpass';
          lp.frequency.value = 1200;
          const dur = hit === 0 ? beat * 1.45 : beat * 2.1;
          const pk = (hit === 0 ? 0.042 : 0.032) * Math.max(0.28, this.volume);
          amp.gain.setValueAtTime(0.0001, start);
          amp.gain.linearRampToValueAtTime(pk, start + 0.035);
          amp.gain.exponentialRampToValueAtTime(0.0001, start + dur);
          osc.connect(lp);
          lp.connect(amp);
          amp.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + dur + 0.05);
        });
      });

      // Subtle brushed ride swing pattern (1, 2, &-of-2, 3, 4, &-of-4)
      [0, beat, beat * 1.66, beat * 2, beat * 3, beat * 3.66].forEach((off, i) => {
        this._playJazzBrush(ctx, t0 + off, i % 3 === 2 ? 0.018 : 0.026);
      });
    };

    playBar();
    this.lofiTimer = setInterval(playBar, Math.round(beat * 4 * 1000));
  }

  setAmbience(mode) {
    this.stopAmbience();
    if (!mode || mode === 'off') return;
    const ctx = this.init();
    if (!ctx) return;
    this.ambienceMode = mode;

    if (mode === 'rain') {
      this._startNoiseLayer(ctx, { type: 'rain', gainLevel: 0.09, freq: 950, filterType: 'bandpass', q: 0.6 });
    } else if (mode === 'brown') {
      this._startNoiseLayer(ctx, { type: 'brown', gainLevel: 0.12, freq: 320, filterType: 'lowpass', q: 0.7 });
    } else if (mode === 'lofi') {
      // Gentle warm music-box / Rhodes chord loop (Fmaj7 -> Em7 -> Dm7 -> Cmaj7)
      const chords = [
        [174.61, 220.0, 261.63, 329.63],
        [164.81, 196.0, 246.94, 293.66],
        [146.83, 174.61, 220.0, 261.63],
        [130.81, 164.81, 196.0, 246.94],
      ];
      let step = 0;
      const playChord = () => {
        if (this.ambienceMode !== 'lofi') return;
        const chord = chords[step % chords.length];
        step += 1;
        chord.forEach((freq, idx) => {
          const now = ctx.currentTime + idx * 0.09;
          const osc = ctx.createOscillator();
          const amp = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          const peak = 0.045 * Math.max(0.3, this.volume);
          amp.gain.setValueAtTime(0.0001, now);
          amp.gain.linearRampToValueAtTime(peak, now + 0.08);
          amp.gain.exponentialRampToValueAtTime(0.0001, now + 2.3);
          osc.connect(amp);
          amp.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 2.35);
        });
      };
      playChord();
      this.lofiTimer = setInterval(playChord, 2600);
    } else if (mode === 'jazz') {
      this._startJazzLoop(ctx, 'jazz');
    } else if (mode === 'rainjazz') {
      this._startNoiseLayer(ctx, { type: 'rain', gainLevel: 0.055, freq: 880, filterType: 'bandpass', q: 0.55 });
      this._startJazzLoop(ctx, 'rainjazz');
    } else if (mode === 'fireplace') {
      this._startNoiseLayer(ctx, { type: 'brown', gainLevel: 0.10, freq: 185, filterType: 'lowpass', q: 0.9 });
      this.auxTimer = setInterval(() => {
        if (this.ambienceMode !== 'fireplace') return;
        if (Math.random() < 0.65) {
          const f = 1400 + Math.random() * 2600;
          this._tone(f, { type: 'triangle', duration: 0.018, gain: 0.035 + Math.random() * 0.03, slideTo: f * 0.45 });
        }
      }, 240);
    }
  }
}

export const sound = new CozySoundEngine();
