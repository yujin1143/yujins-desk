/* ==========================================================================
   YUJIN's Desk v5 — Cozy Tactile Pixel Sound Kit & Desk Ambience
   Zero external audio files — 100% Web Audio API synthesis:
     - Crisp mechanical keycap tick, soft tab glide, rubber stamp thunk,
       coin clink, brass desk lamp switch, personal-best chord!
     - Optional warm ambient desk soundscape (Jazz, Rain+Jazz, Lo-fi, Rain, Brown).
   ========================================================================== */

class DeskSoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.5;
    this.ambienceMode = 'off';
    this.ambienceNodes = [];
    this.ambienceTimers = [];
  }

  configure({ enabled, volume, ambience }) {
    if (typeof enabled === 'boolean') this.enabled = enabled;
    if (typeof volume === 'number') this.volume = Math.max(0, Math.min(1, volume));
    if (typeof ambience === 'string' && ambience !== this.ambienceMode) {
      this.setAmbience(ambience);
    }
  }

  ensureCtx() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  tone({ freq = 520, endFreq = null, type = 'triangle', dur = 0.08, gain = 0.16, delay = 0 }) {
    if (!this.enabled || this.volume <= 0.01) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    const peak = gain * this.volume;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  // Crisp tactile mechanical click
  click() {
    this.tone({ freq: 620, endFreq: 420, type: 'triangle', dur: 0.045, gain: 0.12 });
  }

  // Smooth tab glide blip
  tab() {
    this.tone({ freq: 440, endFreq: 587, type: 'sine', dur: 0.06, gain: 0.10 });
  }

  // Desk lamp brass toggle switch
  lamp() {
    this.tone({ freq: 320, endFreq: 740, type: 'square', dur: 0.035, gain: 0.07 });
    this.tone({ freq: 780, endFreq: 660, type: 'triangle', dur: 0.06, gain: 0.10, delay: 0.03 });
  }

  // Satisfying rubber DONE stamp thunk + landing chime!
  stamp() {
    this.tone({ freq: 185, endFreq: 72, type: 'triangle', dur: 0.09, gain: 0.22 });
    this.tone({ freq: 523.25, type: 'sine', dur: 0.12, gain: 0.12, delay: 0.05 });
    this.tone({ freq: 659.25, type: 'sine', dur: 0.16, gain: 0.13, delay: 0.10 });
  }

  // Coin clink for finance entries & jar clicks
  coin() {
    this.tone({ freq: 1046.5, type: 'sine', dur: 0.07, gain: 0.12 });
    this.tone({ freq: 1318.5, type: 'sine', dur: 0.15, gain: 0.14, delay: 0.055 });
  }

  // Personal Best / Milestone fanfare chord
  celebrate() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone({ freq: f, type: 'triangle', dur: 0.22, gain: 0.14, delay: i * 0.065 });
    });
  }

  // Soft notification bell chime
  bell() {
    this.tone({ freq: 880, type: 'sine', dur: 0.22, gain: 0.15 });
    this.tone({ freq: 1320, type: 'sine', dur: 0.28, gain: 0.10, delay: 0.09 });
  }

  stopAmbience() {
    this.ambienceTimers.forEach((id) => clearInterval(id));
    this.ambienceTimers = [];
    this.ambienceNodes.forEach((n) => {
      try { n.stop?.(); } catch (_) {}
      try { n.disconnect?.(); } catch (_) {}
    });
    this.ambienceNodes = [];
  }

  setAmbience(mode) {
    this.stopAmbience();
    this.ambienceMode = mode || 'off';
    if (this.ambienceMode === 'off') return;
    const ctx = this.ensureCtx();
    if (!ctx) return;

    const addNoiseBed = (cutoffHz, q, level) => {
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.03 * w) / 1.03;
        data[i] = last * 3.0;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = cutoffHz;
      flt.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = level * this.volume;
      src.connect(flt);
      flt.connect(g);
      g.connect(ctx.destination);
      src.start();
      this.ambienceNodes.push(src, flt, g);
    };

    const addJazzChords = (tempoMs) => {
      const chords = [
        [220.0, 261.63, 329.63, 392.0],   // Am7
        [196.0, 246.94, 293.66, 369.99],  // Gmaj7
        [174.61, 220.0, 261.63, 329.63],  // Fmaj7
        [164.81, 207.65, 246.94, 311.13], // E7
      ];
      let step = 0;
      const playChord = () => {
        if (this.ambienceMode === 'off') return;
        const notes = chords[step % chords.length];
        step += 1;
        const now = ctx.currentTime;
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const flt = ctx.createBiquadFilter();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + idx * 0.04);
          flt.type = 'lowpass';
          flt.frequency.value = 680;
          const peak = 0.032 * this.volume;
          g.gain.setValueAtTime(0.0001, now + idx * 0.04);
          g.gain.linearRampToValueAtTime(peak, now + idx * 0.04 + 0.25);
          g.gain.exponentialRampToValueAtTime(0.0001, now + (tempoMs / 1000) * 0.92);
          osc.connect(flt);
          flt.connect(g);
          g.connect(ctx.destination);
          osc.start(now + idx * 0.04);
          osc.stop(now + tempoMs / 1000);
        });
      };
      playChord();
      this.ambienceTimers.push(setInterval(playChord, tempoMs));
    };

    if (this.ambienceMode === 'rain') {
      addNoiseBed(920, 0.7, 0.14);
    } else if (this.ambienceMode === 'brown') {
      addNoiseBed(360, 0.5, 0.18);
    } else if (this.ambienceMode === 'jazz') {
      addNoiseBed(420, 0.4, 0.03);
      addJazzChords(3200);
    } else if (this.ambienceMode === 'rainjazz') {
      addNoiseBed(860, 0.7, 0.11);
      addJazzChords(3400);
    } else if (this.ambienceMode === 'lofi') {
      addNoiseBed(560, 0.6, 0.06);
      addJazzChords(2600);
    }
  }
}

export const sound = new DeskSoundEngine();
