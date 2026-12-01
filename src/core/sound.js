/* ==========================================================================
   YUJIN's Desk v5.1 — Lively Multi-Track Synthesized Desk Jukebox & SFX
   6 rich, musical, lively procedural tracks (100% offline Web Audio):
     1. lofi     — Midnight Lo-Fi Beats (78 BPM Rhodes + kick/snare/hat + melody)
     2. jazz     — Cozy Jazz Trio (94 BPM walking bass + comping + ride + vibes)
     3. bossa    — Sunny Study Bossa (108 BPM clave guitar chords + shaker + lead)
     4. piano    — Morning Felt Piano (74 BPM rolling expressive arpeggios)
     5. rainjazz — Rainy Café Window (textured rain + cozy muffled jazz)
     6. arcade   — Cozy Pixel Town (104 BPM warm nostalgic 16-bit town theme)
   ========================================================================== */

export const MUSIC_TRACKS = [
  { id: 'off',      label: 'Music Off',     short: 'Off',       mood: 'Silent desk' },
  { id: 'lofi',     label: 'Midnight Lo-Fi', short: 'Lo-Fi',    mood: '78 BPM · Rhodes, beats & bell hooks' },
  { id: 'jazz',     label: 'Cozy Jazz Trio', short: 'Jazz',     mood: '94 BPM · Walking bass, swing ride & vibes' },
  { id: 'bossa',    label: 'Sunny Bossa',    short: 'Bossa',    mood: '108 BPM · Warm bossa groove & sunlit lead' },
  { id: 'piano',    label: 'Felt Piano',     short: 'Piano',    mood: '74 BPM · Expressive acoustic arpeggios' },
  { id: 'rainjazz', label: 'Rainy Café',     short: 'Rain+Jazz',mood: 'Soft window rain & warm lounge chords' },
  { id: 'arcade',   label: 'Pixel Town',     short: 'Pixel',    mood: '104 BPM · Cozy retro game desk theme' },
];

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

class DeskSoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.enabled = true;
    this.sfxVolume = 0.52;
    this.musicVolume = 0.55;
    this.trackId = 'off';
    this.stepTimer = null;
    this.stepIdx = 0;
    this.noiseNodes = [];
    this.noiseBuf = null;
  }

  configure({ enabled, volume, musicVolume, ambience }) {
    if (typeof enabled === 'boolean') this.enabled = enabled;
    if (typeof volume === 'number') this.sfxVolume = Math.max(0, Math.min(1, volume));
    if (typeof musicVolume === 'number') {
      this.musicVolume = Math.max(0, Math.min(1, musicVolume));
      if (this.musicGain && this.ctx) {
        this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.05);
      }
    }
    if (typeof ambience === 'string' && ambience !== this.trackId) {
      this.setAmbience(ambience);
    }
  }

  getTrack() {
    return MUSIC_TRACKS.find((t) => t.id === this.trackId) || MUSIC_TRACKS[0];
  }

  isPlaying() {
    return this.trackId !== 'off';
  }

  ensureCtx() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVolume;
      this.musicGain.connect(this.masterGain);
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

  getNoiseBuffer(ctx) {
    if (this.noiseBuf) return this.noiseBuf;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  // ---- Crisp Tactile Game-Like SFX ----
  tone({ freq = 520, endFreq = null, type = 'triangle', dur = 0.08, gain = 0.16, delay = 0 }) {
    if (!this.enabled || this.sfxVolume <= 0.01) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    const peak = gain * this.sfxVolume;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  click()     { this.tone({ freq: 640, endFreq: 440, type: 'triangle', dur: 0.042, gain: 0.13 }); }
  tab()       { this.tone({ freq: 440, endFreq: 620, type: 'sine', dur: 0.058, gain: 0.11 }); }
  lamp()      { this.tone({ freq: 330, endFreq: 760, type: 'square', dur: 0.032, gain: 0.07 }); this.tone({ freq: 780, endFreq: 660, type: 'triangle', dur: 0.06, gain: 0.10, delay: 0.03 }); }
  stamp()     { this.tone({ freq: 185, endFreq: 68, type: 'triangle', dur: 0.085, gain: 0.22 }); this.tone({ freq: 523.25, type: 'sine', dur: 0.11, gain: 0.12, delay: 0.05 }); this.tone({ freq: 659.25, type: 'sine', dur: 0.15, gain: 0.13, delay: 0.10 }); }
  coin()      { this.tone({ freq: 1046.5, type: 'sine', dur: 0.07, gain: 0.13 }); this.tone({ freq: 1396.9, type: 'sine', dur: 0.16, gain: 0.14, delay: 0.055 }); }
  celebrate() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.22, gain: 0.14, delay: i * 0.06 })); }
  bell()      { this.tone({ freq: 880, type: 'sine', dur: 0.22, gain: 0.15 }); this.tone({ freq: 1320, type: 'sine', dur: 0.28, gain: 0.10, delay: 0.09 }); }

  // ---- Synthesized Musical Voices for Desk Jukebox ----
  playNote(ctx, midi, when, dur, { wave = 'triangle', cutoff = 1400, gain = 0.09, attack = 0.015, detune = 0 } = {}) {
    const osc = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(midiToHz(midi), when);
    if (detune) osc.detune.setValueAtTime(detune, when);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(cutoff, when);
    flt.frequency.exponentialRampToValueAtTime(Math.max(220, cutoff * 0.45), when + dur);

    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gain, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    osc.connect(flt);
    flt.connect(g);
    g.connect(this.musicGain);
    osc.start(when);
    osc.stop(when + dur + 0.04);
  }

  playKick(ctx, when, level = 0.22) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(128, when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.12);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(level, when + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.18);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(when);
    osc.stop(when + 0.2);
  }

  playHat(ctx, when, level = 0.04, dur = 0.045, hp = 6800) {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const flt = ctx.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.value = hp;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(level, when + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.musicGain);
    src.start(when);
    src.stop(when + dur + 0.02);
  }

  playSnare(ctx, when, level = 0.075) {
    this.playHat(ctx, when, level, 0.11, 1800);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, when);
    osc.frequency.exponentialRampToValueAtTime(115, when + 0.06);
    g.gain.setValueAtTime(level * 0.7, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.08);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(when);
    osc.stop(when + 0.09);
  }

  startRainBed(ctx, level = 0.09) {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 260;
    const g = ctx.createGain();
    g.gain.value = level;
    src.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(this.musicGain);
    src.start();
    this.noiseNodes.push(src, hp, lp, g);
  }

  stopAmbience() {
    if (this.stepTimer) {
      clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    for (const n of this.noiseNodes) {
      try { n.stop?.(); } catch (_) {}
      try { n.disconnect?.(); } catch (_) {}
    }
    this.noiseNodes = [];
  }

  setAmbience(mode) {
    this.stopAmbience();
    // Migrate legacy 'rain'/'brown' values cleanly to our lively tracks
    if (mode === 'rain' || mode === 'brown') mode = 'rainjazz';
    const valid = MUSIC_TRACKS.some((t) => t.id === mode);
    this.trackId = valid ? mode : 'off';
    if (this.trackId === 'off') return;

    const ctx = this.ensureCtx();
    if (!ctx) return;
    this.stepIdx = 0;

    if (this.trackId === 'rainjazz') {
      this.startRainBed(ctx, 0.095);
    }

    // Per-track tempo (16th-note / 8th-note step duration in ms)
    const stepMsMap = {
      lofi: 192,     // 78 BPM 16th/8th hybrid
      jazz: 160,     // 94 BPM swung 8ths
      bossa: 138,    // 108 BPM lively bossa 16ths
      piano: 205,    // 73 BPM rolling arpeggio
      rainjazz: 185, // 81 BPM lounge jazz in rain
      arcade: 144,   // 104 BPM cozy pixel town
    };
    const stepMs = stepMsMap[this.trackId] || 180;

    const runStep = () => {
      if (this.trackId === 'off' || !this.ctx) return;
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
        return;
      }
      const now = this.ctx.currentTime + 0.02;
      const step = this.stepIdx++;
      const bar = Math.floor(step / 16) % 4;
      const pos = step % 16;
      const phrase = Math.floor(step / 64) % 2; // A / B section variation!

      if (this.trackId === 'lofi') {
        // Warm Fmaj7 -> Em7 -> Dm7 -> Cmaj9 lo-fi beats
        const chords = phrase === 0
          ? [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59, 62]]
          : [[53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 64], [57, 60, 64, 67]];
        const bass = phrase === 0 ? [41, 40, 38, 36] : [41, 43, 40, 45];
        const ch = chords[bar];
        if (pos === 0 || pos === 10) {
          ch.forEach((n, i) => this.playNote(ctx, n, now + i * 0.018, 1.35, { wave: 'triangle', cutoff: 980, gain: 0.055 }));
        }
        if (pos === 0 || pos === 6 || pos === 10) {
          this.playNote(ctx, bass[bar], now, 0.55, { wave: 'sine', cutoff: 340, gain: 0.14 });
        }
        // Soft lo-fi boom-bap groove
        if (pos === 0 || pos === 7 || pos === 10) this.playKick(ctx, now, 0.17);
        if (pos === 4 || pos === 12) this.playSnare(ctx, now, 0.062);
        if (pos % 2 === 0) this.playHat(ctx, now + (pos % 4 === 2 ? 0.022 : 0), 0.028, 0.04, 7200);
        // Playful warm bell hook variations
        const hooks = phrase === 0
          ? { 2: 76, 6: 72, 9: 74, 14: 72 }
          : { 0: 79, 4: 76, 8: 74, 12: 72, 14: 76 };
        if (hooks[pos] !== undefined) {
          this.playNote(ctx, hooks[pos], now, 0.45, { wave: 'sine', cutoff: 1800, gain: 0.055 });
        }
      } else if (this.trackId === 'jazz' || this.trackId === 'rainjazz') {
        // Dm9 -> G13 -> Cmaj9 -> A7alt walking bass + Rhodes comping + vibes!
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
          this.playNote(ctx, walk[bar][pos / 4], now, 0.48, { wave: 'triangle', cutoff: 420, gain: 0.14 });
        }
        if (pos === 0 || pos === 6 || pos === 12) {
          const swing = pos === 6 ? 0.024 : 0;
          chords[bar].forEach((n, i) =>
            this.playNote(ctx, n, now + swing + i * 0.014, 0.85, {
              wave: 'triangle',
              cutoff: this.trackId === 'rainjazz' ? 850 : 1250,
              gain: 0.048,
            }),
          );
        }
        // Brushed jazz ride cymbal swing
        if (pos % 4 === 0 || pos === 6 || pos === 14) {
          this.playHat(ctx, now + (pos === 6 || pos === 14 ? 0.02 : 0), 0.026, 0.075, 5400);
        }
        // Mellow vibraphone melody phrases
        const vibes = phrase === 0
          ? { 2: 72, 6: 74, 8: 76, 12: 79 }
          : { 0: 76, 4: 74, 10: 72, 14: 69 };
        if (vibes[pos] !== undefined) {
          this.playNote(ctx, vibes[pos] + (bar === 1 ? 2 : 0), now, 0.52, { wave: 'sine', cutoff: 2100, gain: 0.055 });
        }
      } else if (this.trackId === 'bossa') {
        // Bright sunny Cmaj7 -> A7 -> Dm7 -> G13 bossa nova!
        const chords = [
          [52, 55, 59, 62],
          [52, 55, 61, 64],
          [53, 57, 60, 64],
          [53, 59, 64, 67],
        ];
        const roots = [48, 45, 50, 43];
        // Classic bossa syncopation hits
        if (pos === 0 || pos === 3 || pos === 6 || pos === 10 || pos === 12) {
          chords[bar].forEach((n, i) =>
            this.playNote(ctx, n, now + i * 0.01, 0.34, { wave: 'triangle', cutoff: 1700, gain: 0.052 }),
          );
        }
        if (pos === 0 || pos === 6 || pos === 8 || pos === 14) {
          const bNote = pos === 8 || pos === 14 ? roots[bar] - 5 : roots[bar];
          this.playNote(ctx, bNote, now, 0.35, { wave: 'sine', cutoff: 420, gain: 0.14 });
        }
        // Light bossa shaker + soft rim tick
        this.playHat(ctx, now, pos % 2 === 0 ? 0.025 : 0.012, 0.032, 7800);
        if (pos === 0 || pos === 8) this.playKick(ctx, now, 0.12);
        const lead = phrase === 0
          ? { 0: 76, 3: 79, 6: 76, 10: 74, 13: 72 }
          : { 2: 79, 5: 81, 8: 79, 12: 76, 14: 74 };
        if (lead[pos] !== undefined) {
          this.playNote(ctx, lead[pos], now, 0.32, { wave: 'sine', cutoff: 2400, gain: 0.062 });
        }
      } else if (this.trackId === 'piano') {
        // Rolling expressive felt piano arpeggios (Gmaj9 -> Em9 -> Cmaj9 -> D6)
        const arps = [
          [43, 50, 55, 59, 62, 66, 62, 59],
          [40, 47, 52, 55, 59, 62, 59, 55],
          [48, 55, 59, 60, 64, 67, 64, 60],
          [50, 57, 62, 66, 69, 66, 62, 57],
        ];
        if (pos % 2 === 0) {
          const note = arps[bar][(pos / 2) % 8];
          const vel = pos === 0 ? 0.09 : 0.065;
          this.playNote(ctx, note, now, 1.05, { wave: 'triangle', cutoff: 1450, gain: vel, attack: 0.018 });
        }
        if (pos === 0 || (phrase === 1 && pos === 8)) {
          this.playNote(ctx, arps[bar][5] + 12, now, 1.3, { wave: 'sine', cutoff: 1800, gain: 0.045, attack: 0.04 });
        }
      } else if (this.trackId === 'arcade') {
        // Warm nostalgic cozy 16-bit Pixel Town theme (lively & gentle!)
        const melodyA = [72, 0, 76, 79, 0, 76, 74, 72, 74, 0, 76, 72, 69, 0, 72, 0];
        const melodyB = [79, 0, 81, 79, 76, 0, 74, 72, 74, 76, 79, 0, 76, 0, 72, 0];
        const bassProg = [48, 45, 41, 43]; // C -> Am -> F -> G
        const mSeq = phrase === 0 ? melodyA : melodyB;
        const mNote = mSeq[pos];
        if (mNote > 0) {
          const trans = bar === 2 ? -2 : (bar === 3 ? 2 : 0);
          this.playNote(ctx, mNote + trans, now, 0.24, { wave: 'square', cutoff: 1350, gain: 0.042, attack: 0.008 });
        }
        if (pos % 4 === 0) {
          const bRoot = bassProg[bar] + (pos === 8 ? 7 : 0);
          this.playNote(ctx, bRoot, now, 0.34, { wave: 'triangle', cutoff: 650, gain: 0.12 });
        }
        if (pos === 0 || pos === 8) this.playKick(ctx, now, 0.11);
        if (pos === 4 || pos === 12) this.playHat(ctx, now, 0.025, 0.035, 6500);
      }
    };

    runStep();
    this.stepTimer = setInterval(runStep, stepMs);
  }
}

export const sound = new DeskSoundEngine();
