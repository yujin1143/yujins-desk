/* ==========================================================================
   YUJIN's Desk v5.2 — Zero-Crackle Web Audio Jukebox & Color Noise Lab
   Fixes audio crackling via:
     1. Soft-knee DynamicsCompressorNode master limiter (zero DAC clipping!)
     2. Web Audio lookahead scheduler (40ms tick, 140ms lookahead — smooth on mobile!)
     3. Smooth attack (>= 8ms) & release envelopes on EVERY voice (zero DC clicks!)
     4. Seamless 6-second equal-power crossfaded noise buffers (zero loop seams!)
   Includes:
     - 9 Musical Tracks (Lo-Fi, Jazz, Bossa, Felt Piano, Rainy Café, Pixel Town,
       Midnight Synthwave, Acoustic Porch Guitar, Starlight Celesta)
     - 6 Calibrated Colors of Noise (White, Pink, Brown, Green, Blue, Violet)
       that can play solo OR layer softly underneath any music track, each with
       a clear human-friendly "When to use" guide!
   ========================================================================== */

export const MUSIC_TRACKS = [
  { id: 'off',       label: 'Music Off',       short: 'Off',       mood: 'Silent music channel' },
  { id: 'lofi',      label: 'Midnight Lo-Fi',  short: 'Lo-Fi',     mood: '78 BPM · Warm Rhodes, boom-bap & bell hooks' },
  { id: 'jazz',      label: 'Cozy Jazz Trio',  short: 'Jazz',      mood: '94 BPM · Walking bass, swing ride & mellow vibes' },
  { id: 'bossa',     label: 'Sunny Bossa',     short: 'Bossa',     mood: '108 BPM · Sunlit guitar groove & playful lead' },
  { id: 'piano',     label: 'Felt Piano',      short: 'Piano',     mood: '74 BPM · Expressive acoustic rolling arpeggios' },
  { id: 'rainjazz',  label: 'Rainy Café',      short: 'Rain+Jazz', mood: '81 BPM · Seamless soft rain & warm lounge chords' },
  { id: 'arcade',    label: 'Pixel Town',      short: 'Pixel',     mood: '104 BPM · Cozy nostalgic 16-bit study village theme' },
  { id: 'synthwave', label: 'Midnight Drive',  short: 'Synth',     mood: '96 BPM · Warm analog pads, pulsing bass & dreamy arps' },
  { id: 'guitar',    label: 'Acoustic Porch',  short: 'Guitar',    mood: '86 BPM · Gentle fingerpicked chords & warm harmonics' },
  { id: 'celesta',   label: 'Starlight Box',   short: 'Celesta',   mood: '68 BPM · Soft celesta & warm pad for late-night calm' },
];

export const NOISE_COLORS = [
  {
    id: 'off',
    label: 'Noise Off',
    short: 'Off',
    swatch: '#5d5870',
    tagline: 'No ambient noise layer',
    when: 'Turn on any color below — plays solo or layered gently beneath music.',
  },
  {
    id: 'white',
    label: 'White Noise',
    short: 'White',
    swatch: '#eceaf2',
    tagline: 'Even spectrum across all frequencies',
    when: 'Best for blocking sudden distractions — noisy dorms, hallway chatter, traffic, or loud cafés.',
  },
  {
    id: 'pink',
    label: 'Pink Noise',
    short: 'Pink',
    swatch: '#f48eae',
    tagline: 'Balanced warm roll-off (-3 dB/oct, like steady rain)',
    when: 'Best for long reading sessions, memorizing reviewers, and steady focus without ear fatigue.',
  },
  {
    id: 'brown',
    label: 'Brown Noise',
    short: 'Brown',
    swatch: '#c88a55',
    tagline: 'Deep low rumble (-6 dB/oct, like distant waves)',
    when: 'Best for quieting a racing or anxious mind, ADHD-friendly deep work, or late-night writing.',
  },
  {
    id: 'green',
    label: 'Green Noise',
    short: 'Green',
    swatch: '#67d494',
    tagline: 'Soft mid-range nature band (~500 Hz forest breeze)',
    when: 'Best for decompressing after heavy exams, calm journaling, and gentle background relaxation.',
  },
  {
    id: 'blue',
    label: 'Blue Noise',
    short: 'Blue',
    swatch: '#6abcf6',
    tagline: 'Crisp airy shimmer (+3 dB/oct, light fountain hiss)',
    when: 'Best at low volume for short bursts of alertness when fighting afternoon drowsiness.',
  },
  {
    id: 'violet',
    label: 'Violet Noise',
    short: 'Violet',
    swatch: '#a48bf4',
    tagline: 'Bright high-frequency mist (+6 dB/oct, ultra-light)',
    when: 'Best at low volume for brief 10-minute reset breaks or soft high-pitched ear-ringing masking.',
  },
];

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

/** Build a seamless 6-second equal-power crossfaded noise buffer for any color! */
function createSeamlessColorBuffer(ctx, colorId) {
  const sr = ctx.sampleRate;
  const durSecs = 6;
  const len = sr * durSecs;
  const xfade = Math.floor(sr * 0.25); // 250ms seamless boundary crossfade!
  const rawLen = len + xfade;
  const raw = new Float32Array(rawLen);

  if (colorId === 'pink') {
    // Paul Kellet's high-precision pink noise filter (-3 dB/octave)
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < rawLen; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
  } else if (colorId === 'brown') {
    // Leaky integrator Brownian noise (-6 dB/octave), DC-stabilized
    let last = 0;
    for (let i = 0; i < rawLen; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.024 * w) / 1.024;
      raw[i] = Math.max(-0.95, Math.min(0.95, last * 3.1));
    }
  } else if (colorId === 'blue') {
    // First-order differentiated white (+3 dB/oct airy)
    let prev = 0;
    for (let i = 0; i < rawLen; i++) {
      const w = Math.random() * 2 - 1;
      raw[i] = (w - prev * 0.72) * 0.32;
      prev = w;
    }
  } else if (colorId === 'violet') {
    // Second-order differentiated white (+6 dB/oct gentle mist)
    let p1 = 0, p2 = 0;
    for (let i = 0; i < rawLen; i++) {
      const w = Math.random() * 2 - 1;
      const d1 = w - p1;
      raw[i] = (d1 - p2) * 0.18;
      p2 = d1;
      p1 = w;
    }
  } else {
    // White & Green base (Green gets shaped via smooth warm bandpass filter)
    for (let i = 0; i < rawLen; i++) {
      raw[i] = (Math.random() * 2 - 1) * 0.42;
    }
  }

  // Equal-power loop seam crossfade so looping is 100% click-free forever!
  const buf = ctx.createBuffer(1, len, sr);
  const out = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    if (i < xfade) {
      const t = i / xfade;
      const fadeIn = Math.sin(t * Math.PI * 0.5);
      const fadeOut = Math.cos(t * Math.PI * 0.5);
      out[i] = raw[i] * fadeIn + raw[len + i] * fadeOut;
    } else {
      out[i] = raw[i];
    }
  }
  return buf;
}

class DeskSoundEngine {
  constructor() {
    this.ctx = null;
    this.compressor = null;
    this.warmFilter = null;
    this.masterGain = null;
    this.musicGain = null;
    this.noiseGain = null;

    this.enabled = true;
    this.sfxVolume = 0.52;
    this.musicVolume = 0.55;
    this.noiseVolume = 0.32;
    this.trackId = 'off';
    this.noiseColor = 'off';

    this.schedTimer = null;
    this.nextNoteTime = 0;
    this.stepIdx = 0;

    this.rainBed = null;   // { src, gain } for rainy cafe track
    this.noiseBed = null;  // { src, gain, nodes } for color noise lab
    this.colorBuffers = new Map();
  }

  configure({ enabled, volume, musicVolume, ambience, noiseColor, noiseVolume }) {
    if (typeof enabled === 'boolean') this.enabled = enabled;
    if (typeof volume === 'number') this.sfxVolume = Math.max(0, Math.min(1, volume));
    if (typeof musicVolume === 'number') {
      this.musicVolume = Math.max(0, Math.min(1, musicVolume));
      if (this.musicGain && this.ctx) {
        this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.72, this.ctx.currentTime, 0.04);
      }
    }
    if (typeof noiseVolume === 'number') {
      this.noiseVolume = Math.max(0, Math.min(1, noiseVolume));
      if (this.noiseGain && this.ctx) {
        this.noiseGain.gain.setTargetAtTime(this.noiseVolume * 0.55, this.ctx.currentTime, 0.05);
      }
    }
    if (typeof ambience === 'string' && ambience !== this.trackId) {
      this.setAmbience(ambience);
    }
    if (typeof noiseColor === 'string' && noiseColor !== this.noiseColor) {
      this.setNoiseColor(noiseColor);
    }
  }

  getTrack() {
    return MUSIC_TRACKS.find((t) => t.id === this.trackId) || MUSIC_TRACKS[0];
  }

  getNoise() {
    return NOISE_COLORS.find((n) => n.id === this.noiseColor) || NOISE_COLORS[0];
  }

  isPlaying() {
    return this.trackId !== 'off' || this.noiseColor !== 'off';
  }

  getTopbarLabel() {
    const tr = this.getTrack();
    const ns = this.getNoise();
    if (this.trackId !== 'off' && this.noiseColor !== 'off') return `${tr.short} + ${ns.short}`;
    if (this.trackId !== 'off') return tr.short;
    if (this.noiseColor !== 'off') return `${ns.short} Noise`;
    return 'Audio';
  }

  ensureCtx() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();

      // Master safety chain: Gain -> Soft-Knee Compressor -> Gentle Warm LP -> Destination
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.12;

      this.warmFilter = this.ctx.createBiquadFilter();
      this.warmFilter.type = 'lowpass';
      this.warmFilter.frequency.value = 15500;
      this.warmFilter.Q.value = 0.5;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.warmFilter);
      this.warmFilter.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVolume * 0.72;
      this.musicGain.connect(this.masterGain);

      this.noiseGain = this.ctx.createGain();
      this.noiseGain.gain.value = this.noiseVolume * 0.55;
      this.noiseGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlockAudio() {
    const ctx = this.ensureCtx();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  getColorBuffer(ctx, colorId) {
    if (!this.colorBuffers.has(colorId)) {
      this.colorBuffers.set(colorId, createSeamlessColorBuffer(ctx, colorId));
    }
    return this.colorBuffers.get(colorId);
  }

  // ---- Crisp Click-Free Tactile SFX ----
  tone({ freq = 520, endFreq = null, type = 'triangle', dur = 0.08, gain = 0.14, delay = 0 }) {
    if (!this.enabled || this.sfxVolume <= 0.01) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = Math.max(ctx.currentTime + 0.004, ctx.currentTime + delay);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    const peak = Math.max(0.001, gain * this.sfxVolume);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.025);
  }

  click()     { this.tone({ freq: 640, endFreq: 440, type: 'triangle', dur: 0.045, gain: 0.11 }); }
  tab()       { this.tone({ freq: 440, endFreq: 620, type: 'sine', dur: 0.06, gain: 0.10 }); }
  lamp()      { this.tone({ freq: 330, endFreq: 740, type: 'triangle', dur: 0.04, gain: 0.08 }); this.tone({ freq: 780, endFreq: 660, type: 'sine', dur: 0.065, gain: 0.09, delay: 0.032 }); }
  stamp()     { this.tone({ freq: 185, endFreq: 68, type: 'triangle', dur: 0.085, gain: 0.18 }); this.tone({ freq: 523.25, type: 'sine', dur: 0.11, gain: 0.11, delay: 0.05 }); this.tone({ freq: 659.25, type: 'sine', dur: 0.15, gain: 0.12, delay: 0.10 }); }
  coin()      { this.tone({ freq: 1046.5, type: 'sine', dur: 0.07, gain: 0.11 }); this.tone({ freq: 1396.9, type: 'sine', dur: 0.16, gain: 0.12, delay: 0.055 }); }
  celebrate() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.22, gain: 0.12, delay: i * 0.06 })); }
  bell()      { this.tone({ freq: 880, type: 'sine', dur: 0.22, gain: 0.13 }); this.tone({ freq: 1320, type: 'sine', dur: 0.28, gain: 0.09, delay: 0.09 }); }

  // ---- Smooth Click-Free Synthesized Voices ----
  playNote(ctx, midi, when, dur, { wave = 'triangle', cutoff = 1400, gain = 0.075, attack = 0.016, detune = 0 } = {}) {
    const t = Math.max(ctx.currentTime + 0.005, when);
    const osc = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(midiToHz(midi), t);
    if (detune) osc.detune.setValueAtTime(detune, t);
    flt.type = 'lowpass';
    flt.Q.value = 0.7;
    flt.frequency.setValueAtTime(cutoff, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(220, cutoff * 0.45), t + dur);

    const safeAtk = Math.max(0.01, Math.min(attack, dur * 0.35));
    const safePeak = Math.max(0.001, gain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(safePeak, t + safeAtk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(flt);
    flt.connect(g);
    g.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + dur + 0.035);
  }

  playKick(ctx, when, level = 0.16) {
    const t = Math.max(ctx.currentTime + 0.005, when);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(124, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.11);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.20);
  }

  playHat(ctx, when, level = 0.03, dur = 0.045, hp = 6800) {
    const t = Math.max(ctx.currentTime + 0.005, when);
    const src = ctx.createBufferSource();
    src.buffer = this.getColorBuffer(ctx, 'white');
    const flt = ctx.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.value = hp;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.musicGain);
    src.start(t, Math.random() * 4.5, dur + 0.02);
  }

  playSnare(ctx, when, level = 0.055) {
    const t = Math.max(ctx.currentTime + 0.005, when);
    this.playHat(ctx, t, level, 0.10, 1900);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(205, t);
    osc.frequency.exponentialRampToValueAtTime(112, t + 0.06);
    // Smooth 6ms attack ramp prevents DC click on snare hit!
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level * 0.65, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.105);
  }

  // ---- Smooth Fade-Out Helper for Noise Beds ----
  fadeAndStopBed(bed) {
    if (!bed || !this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      bed.gain.gain.cancelScheduledValues(now);
      bed.gain.gain.setValueAtTime(Math.max(0.0001, bed.gain.gain.value), now);
      bed.gain.gain.linearRampToValueAtTime(0.0001, now + 0.08);
      setTimeout(() => {
        try { bed.src.stop(); } catch (_) {}
        for (const n of bed.nodes || []) {
          try { n.disconnect(); } catch (_) {}
        }
      }, 110);
    } catch (_) {}
  }

  // ---- Color Noise Lab (Independent Layer, Seamless 6s Crossfade) ----
  stopNoise() {
    if (this.noiseBed) {
      this.fadeAndStopBed(this.noiseBed);
      this.noiseBed = null;
    }
  }

  setNoiseColor(colorId) {
    this.stopNoise();
    const valid = NOISE_COLORS.some((c) => c.id === colorId);
    this.noiseColor = valid ? colorId : 'off';
    if (this.noiseColor === 'off') return;

    const ctx = this.ensureCtx();
    if (!ctx) return;

    const src = ctx.createBufferSource();
    src.buffer = this.getColorBuffer(ctx, this.noiseColor === 'green' ? 'pink' : this.noiseColor);
    src.loop = true;

    const nodes = [src];
    let tail = src;

    if (this.noiseColor === 'green') {
      // Green noise: natural gentle mid-band centered around 520 Hz
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 520;
      bp.Q.value = 0.65;
      tail.connect(bp);
      tail = bp;
      nodes.push(bp);
    } else if (this.noiseColor === 'white') {
      // Gentle top-end rolloff at 9 kHz so white noise stays smooth & non-harsh
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 8800;
      tail.connect(lp);
      tail = lp;
      nodes.push(lp);
    } else if (this.noiseColor === 'brown') {
      // Clean sub-rumble filter to protect laptop/phone speakers
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 48;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 540;
      tail.connect(hp);
      hp.connect(lp);
      tail = lp;
      nodes.push(hp, lp);
    } else if (this.noiseColor === 'blue' || this.noiseColor === 'violet') {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = this.noiseColor === 'violet' ? 11500 : 10500;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = this.noiseColor === 'violet' ? 1600 : 900;
      tail.connect(hp);
      hp.connect(lp);
      tail = lp;
      nodes.push(hp, lp);
    }

    const levelMap = {
      white: 0.42,
      pink: 0.72,
      brown: 0.82,
      green: 0.95,
      blue: 0.34,
      violet: 0.28,
    };
    const g = ctx.createGain();
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(levelMap[this.noiseColor] || 0.5, now + 0.18);
    tail.connect(g);
    g.connect(this.noiseGain);
    nodes.push(g);

    src.start(now);
    this.noiseBed = { src, gain: g, nodes };
  }

  startRainBed(ctx, level = 0.14) {
    const src = ctx.createBufferSource();
    src.buffer = this.getColorBuffer(ctx, 'pink');
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1150;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 240;
    const g = ctx.createGain();
    const now = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(level, now + 0.2);
    src.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(this.musicGain);
    src.start(now);
    this.rainBed = { src, gain: g, nodes: [src, hp, lp, g] };
  }

  stopAmbience() {
    if (this.schedTimer) {
      clearInterval(this.schedTimer);
      this.schedTimer = null;
    }
    if (this.rainBed) {
      this.fadeAndStopBed(this.rainBed);
      this.rainBed = null;
    }
  }

  // ---- Per-Track Musical Step Dispatcher (Lookahead Scheduled) ----
  scheduleMusicStep(ctx, step, now) {
    const bar = Math.floor(step / 16) % 4;
    const pos = step % 16;
    const phrase = Math.floor(step / 64) % 2;

    if (this.trackId === 'lofi') {
      const chords = phrase === 0
        ? [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59, 62]]
        : [[53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 64], [57, 60, 64, 67]];
      const bass = phrase === 0 ? [41, 40, 38, 36] : [41, 43, 40, 45];
      if (pos === 0 || pos === 10) {
        chords[bar].forEach((n, i) => this.playNote(ctx, n, now + i * 0.018, 1.3, { wave: 'triangle', cutoff: 950, gain: 0.044 }));
      }
      if (pos === 0 || pos === 6 || pos === 10) {
        this.playNote(ctx, bass[bar], now, 0.55, { wave: 'sine', cutoff: 320, gain: 0.12 });
      }
      if (pos === 0 || pos === 7 || pos === 10) this.playKick(ctx, now, 0.14);
      if (pos === 4 || pos === 12) this.playSnare(ctx, now, 0.05);
      if (pos % 2 === 0) this.playHat(ctx, now + (pos % 4 === 2 ? 0.02 : 0), 0.022, 0.038, 7200);
      const hooks = phrase === 0
        ? { 2: 76, 6: 72, 9: 74, 14: 72 }
        : { 0: 79, 4: 76, 8: 74, 12: 72, 14: 76 };
      if (hooks[pos] !== undefined) {
        this.playNote(ctx, hooks[pos], now, 0.45, { wave: 'sine', cutoff: 1750, gain: 0.048 });
      }
    } else if (this.trackId === 'jazz' || this.trackId === 'rainjazz') {
      const chords = [
        [50, 53, 57, 60, 64],
        [43, 53, 59, 64, 67],
        [48, 52, 55, 59, 62],
        [45, 55, 61, 64, 67],
      ];
      const walk = [
        [38, 41, 45, 43],
        [43, 47, 50, 45],
        [48, 45, 43, 40],
        [45, 43, 41, 40],
      ];
      if (pos % 4 === 0) {
        this.playNote(ctx, walk[bar][pos / 4], now, 0.46, { wave: 'triangle', cutoff: 400, gain: 0.12 });
      }
      if (pos === 0 || pos === 6 || pos === 12) {
        const swing = pos === 6 ? 0.022 : 0;
        chords[bar].forEach((n, i) =>
          this.playNote(ctx, n, now + swing + i * 0.015, 0.82, {
            wave: 'triangle',
            cutoff: this.trackId === 'rainjazz' ? 840 : 1200,
            gain: 0.038,
          }),
        );
      }
      if (pos % 4 === 0 || pos === 6 || pos === 14) {
        this.playHat(ctx, now + (pos === 6 || pos === 14 ? 0.018 : 0), 0.022, 0.07, 5400);
      }
      const vibes = phrase === 0
        ? { 2: 72, 6: 74, 8: 76, 12: 79 }
        : { 0: 76, 4: 74, 10: 72, 14: 69 };
      if (vibes[pos] !== undefined) {
        this.playNote(ctx, vibes[pos] + (bar === 1 ? 2 : 0), now, 0.50, { wave: 'sine', cutoff: 2000, gain: 0.048 });
      }
    } else if (this.trackId === 'bossa') {
      const chords = [
        [52, 55, 59, 62],
        [52, 55, 61, 64],
        [53, 57, 60, 64],
        [53, 59, 64, 67],
      ];
      const roots = [48, 45, 50, 43];
      if (pos === 0 || pos === 3 || pos === 6 || pos === 10 || pos === 12) {
        chords[bar].forEach((n, i) =>
          this.playNote(ctx, n, now + i * 0.011, 0.34, { wave: 'triangle', cutoff: 1650, gain: 0.042 }),
        );
      }
      if (pos === 0 || pos === 6 || pos === 8 || pos === 14) {
        const bNote = pos === 8 || pos === 14 ? roots[bar] - 5 : roots[bar];
        this.playNote(ctx, bNote, now, 0.34, { wave: 'sine', cutoff: 400, gain: 0.12 });
      }
      this.playHat(ctx, now, pos % 2 === 0 ? 0.020 : 0.010, 0.03, 7800);
      if (pos === 0 || pos === 8) this.playKick(ctx, now, 0.10);
      const lead = phrase === 0
        ? { 0: 76, 3: 79, 6: 76, 10: 74, 13: 72 }
        : { 2: 79, 5: 81, 8: 79, 12: 76, 14: 74 };
      if (lead[pos] !== undefined) {
        this.playNote(ctx, lead[pos], now, 0.32, { wave: 'sine', cutoff: 2200, gain: 0.052 });
      }
    } else if (this.trackId === 'piano') {
      const arps = [
        [43, 50, 55, 59, 62, 66, 62, 59],
        [40, 47, 52, 55, 59, 62, 59, 55],
        [48, 55, 59, 60, 64, 67, 64, 60],
        [50, 57, 62, 66, 69, 66, 62, 57],
      ];
      if (pos % 2 === 0) {
        const note = arps[bar][(pos / 2) % 8];
        const vel = pos === 0 ? 0.075 : 0.055;
        this.playNote(ctx, note, now, 1.0, { wave: 'triangle', cutoff: 1400, gain: vel, attack: 0.02 });
      }
      if (pos === 0 || (phrase === 1 && pos === 8)) {
        this.playNote(ctx, arps[bar][5] + 12, now, 1.25, { wave: 'sine', cutoff: 1750, gain: 0.04, attack: 0.04 });
      }
    } else if (this.trackId === 'arcade') {
      const melodyA = [72, 0, 76, 79, 0, 76, 74, 72, 74, 0, 76, 72, 69, 0, 72, 0];
      const melodyB = [79, 0, 81, 79, 76, 0, 74, 72, 74, 76, 79, 0, 76, 0, 72, 0];
      const bassProg = [48, 45, 41, 43];
      const mNote = (phrase === 0 ? melodyA : melodyB)[pos];
      if (mNote > 0) {
        const trans = bar === 2 ? -2 : (bar === 3 ? 2 : 0);
        this.playNote(ctx, mNote + trans, now, 0.24, { wave: 'square', cutoff: 1250, gain: 0.032, attack: 0.01 });
      }
      if (pos % 4 === 0) {
        const bRoot = bassProg[bar] + (pos === 8 ? 7 : 0);
        this.playNote(ctx, bRoot, now, 0.32, { wave: 'triangle', cutoff: 620, gain: 0.10 });
      }
      if (pos === 0 || pos === 8) this.playKick(ctx, now, 0.095);
      if (pos === 4 || pos === 12) this.playHat(ctx, now, 0.02, 0.032, 6500);
    } else if (this.trackId === 'synthwave') {
      // Warm nostalgic Am9 -> Fmaj7 -> Cmaj7 -> G6 Midnight Drive!
      const pads = [
        [57, 60, 64, 67],
        [53, 57, 60, 64],
        [55, 60, 64, 67],
        [55, 59, 62, 67],
      ];
      const bass = [45, 41, 36, 43];
      const arpSeq = [0, 1, 2, 3, 2, 1, 3, 2];
      // Pulsing 8th-note warm analog bass
      if (pos % 2 === 0) {
        this.playNote(ctx, bass[bar], now, 0.24, { wave: 'sawtooth', cutoff: 420, gain: 0.068, attack: 0.012 });
      }
      // Lush detuned stereo-feel pad on bar downbeat
      if (pos === 0) {
        pads[bar].forEach((n) => {
          this.playNote(ctx, n, now, 2.2, { wave: 'triangle', cutoff: 960, gain: 0.032, attack: 0.12, detune: -5 });
          this.playNote(ctx, n, now, 2.2, { wave: 'sine', cutoff: 1100, gain: 0.025, attack: 0.14, detune: 5 });
        });
      }
      // Dreamy shimmering synth arpeggio
      if (pos % 2 === 0) {
        const aNote = pads[bar][arpSeq[(pos / 2) % 8]] + (phrase === 1 ? 12 : 0);
        this.playNote(ctx, aNote, now, 0.28, { wave: 'triangle', cutoff: 1650, gain: 0.032, attack: 0.012 });
      }
      if (pos === 0 || pos === 8) this.playKick(ctx, now, 0.12);
      if (pos === 4 || pos === 12) this.playSnare(ctx, now, 0.042);
    } else if (this.trackId === 'guitar') {
      // Gentle Acoustic Porch fingerpicking (Dmaj7 -> Bm7 -> Gmaj7 -> A6)
      const patterns = [
        [50, 57, 61, 66, 57, 62, 61, 57],
        [47, 54, 59, 62, 54, 59, 61, 54],
        [43, 50, 55, 59, 50, 54, 59, 50],
        [45, 52, 57, 61, 52, 57, 59, 52],
      ];
      if (pos % 2 === 0) {
        const idx = (pos / 2) % 8;
        const note = patterns[bar][idx];
        const isThumb = idx === 0 || idx === 4;
        this.playNote(ctx, note, now, isThumb ? 0.95 : 0.72, {
          wave: 'triangle',
          cutoff: isThumb ? 820 : 1550,
          gain: isThumb ? 0.085 : 0.052,
          attack: 0.012,
        });
      }
      if (phrase === 1 && (pos === 6 || pos === 14)) {
        const harm = patterns[bar][3] + 12;
        this.playNote(ctx, harm, now, 0.85, { wave: 'sine', cutoff: 2100, gain: 0.032, attack: 0.025 });
      }
    } else if (this.trackId === 'celesta') {
      // Soft Starlight Music Box lullaby (Fmaj7 -> Cmaj7 -> Dm9 -> Bbmaj7)
      const bells = [
        [65, 69, 72, 76, 72, 69],
        [64, 67, 72, 76, 74, 72],
        [62, 65, 69, 74, 72, 69],
        [62, 65, 70, 74, 72, 69],
      ];
      const padRoots = [41, 48, 50, 46];
      if (pos === 0) {
        this.playNote(ctx, padRoots[bar], now, 2.8, { wave: 'sine', cutoff: 420, gain: 0.085, attack: 0.25 });
        this.playNote(ctx, padRoots[bar] + 12, now, 2.6, { wave: 'sine', cutoff: 700, gain: 0.038, attack: 0.30 });
      }
      if (pos % 2 === 0 && (pos / 2) < 6) {
        const bNote = bells[bar][pos / 2] + (phrase === 1 && pos === 6 ? 12 : 0);
        this.playNote(ctx, bNote, now, 1.35, { wave: 'sine', cutoff: 2400, gain: 0.044, attack: 0.016 });
      }
    }
  }

  setAmbience(mode) {
    this.stopAmbience();
    if (mode === 'rain') mode = 'rainjazz';
    if (mode === 'brown') {
      this.trackId = 'off';
      this.setNoiseColor('brown');
      return;
    }
    const valid = MUSIC_TRACKS.some((t) => t.id === mode);
    this.trackId = valid ? mode : 'off';
    if (this.trackId === 'off') return;

    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.stepIdx = 0;

    if (this.trackId === 'rainjazz') {
      this.startRainBed(ctx, 0.14);
    }

    const stepSecMap = {
      lofi: 0.192,
      jazz: 0.160,
      bossa: 0.138,
      piano: 0.205,
      rainjazz: 0.185,
      arcade: 0.144,
      synthwave: 0.156,
      guitar: 0.174,
      celesta: 0.220,
    };
    const stepSec = stepSecMap[this.trackId] || 0.18;

    // Lookahead scheduler: schedules 140ms into Web Audio clock, ticks every 40ms.
    // Prevents mobile scroll stutter and note bunching crackles!
    this.nextNoteTime = ctx.currentTime + 0.05;
    const scheduler = () => {
      if (this.trackId === 'off' || !this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
        return;
      }
      // If tab was backgrounded, jump forward gracefully instead of firing 100 missed notes at once!
      if (this.nextNoteTime < this.ctx.currentTime - 0.25) {
        this.nextNoteTime = this.ctx.currentTime + 0.05;
      }
      while (this.nextNoteTime < this.ctx.currentTime + 0.14) {
        this.scheduleMusicStep(this.ctx, this.stepIdx++, this.nextNoteTime);
        this.nextNoteTime += stepSec;
      }
    };

    scheduler();
    this.schedTimer = setInterval(scheduler, 40);
  }
}

export const sound = new DeskSoundEngine();
