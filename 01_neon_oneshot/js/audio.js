(function () {
  "use strict";

  // Midi note number to Hz
  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // Upbeat quirky factory-pop 8-bar loop (128 sixteenth-note steps) in F major.
  // Designed to loop seamlessly with rising intensity layers as the player survives.
  const BASS_PATTERN = [
    // Bar 1 (F)
    41, 0, 53, 0, 41, 0, 48, 53, 41, 0, 53, 0, 45, 0, 48, 0,
    // Bar 2 (C)
    48, 0, 60, 0, 48, 0, 55, 0, 48, 0, 55, 53, 52, 0, 48, 0,
    // Bar 3 (Dm)
    50, 0, 62, 0, 50, 0, 57, 62, 50, 0, 57, 0, 53, 0, 50, 0,
    // Bar 4 (Bb -> C turnaround)
    46, 0, 58, 0, 46, 0, 53, 0, 48, 0, 60, 0, 55, 53, 52, 50,
    // Bar 5 (F - energetic bounce)
    41, 41, 53, 0, 45, 0, 48, 53, 41, 0, 53, 55, 57, 0, 53, 0,
    // Bar 6 (Gm7)
    43, 0, 55, 0, 43, 0, 50, 55, 43, 0, 55, 0, 53, 0, 50, 0,
    // Bar 7 (Bb)
    46, 0, 58, 0, 46, 46, 53, 58, 46, 0, 58, 0, 57, 0, 55, 0,
    // Bar 8 (C7 push back to F)
    48, 0, 60, 0, 55, 0, 52, 0, 48, 50, 52, 53, 55, 0, 57, 0,
  ];

  const LEAD_PATTERN = [
    // Bar 1
    69, 0, 72, 0, 77, 0, 76, 0, 74, 0, 72, 69, 72, 0, 0, 0,
    // Bar 2
    76, 0, 79, 0, 76, 0, 72, 0, 74, 76, 72, 0, 67, 0, 0, 0,
    // Bar 3
    74, 0, 77, 0, 81, 0, 79, 0, 77, 0, 74, 72, 74, 0, 0, 0,
    // Bar 4
    70, 0, 74, 0, 77, 0, 74, 0, 72, 0, 76, 0, 79, 0, 76, 0,
    // Bar 5
    77, 0, 81, 0, 84, 0, 81, 0, 79, 0, 77, 74, 77, 0, 72, 0,
    // Bar 6
    74, 0, 77, 0, 79, 0, 77, 0, 74, 72, 70, 0, 67, 0, 70, 0,
    // Bar 7
    74, 0, 77, 74, 82, 0, 81, 0, 79, 0, 77, 0, 74, 0, 77, 0,
    // Bar 8
    76, 0, 79, 0, 84, 0, 81, 79, 76, 79, 81, 0, 84, 0, 0, 0,
  ];

  // Sparkly frantic arpeggio chord tones per bar (F, C, Dm, Bb/C, F, Gm, Bb, C)
  const ARP_CHORDS = [
    [65, 69, 72, 77],
    [64, 67, 72, 76],
    [62, 65, 69, 74],
    [62, 65, 70, 76],
    [65, 69, 72, 81],
    [67, 70, 74, 79],
    [65, 70, 74, 82],
    [64, 67, 70, 76],
  ];

  // Pentatonic scale in F major for rising interaction chimes
  const PENTA_F = [65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.noiseBuffer = null;

      this.muted = false;
      this.musicEnabled = true;
      this.musicRunning = false;

      this.bpm = 126;
      this.intensity = 0; // 0..1 based on loop length and score
      this.danger = 0; // 0..1 when egg nears [ X ]
      this.pitchShiftSemitones = 0;

      this.stepIndex = 0;
      this.nextNoteTime = 0;
      this.schedulerTimer = null;
      this.beatPulse = 0; // Visual beat pulse readable by renderer
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();

        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.14;

        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.65;

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.36;

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.72;

        this.musicGain.connect(comp);
        this.sfxGain.connect(comp);
        comp.connect(this.master);
        this.master.connect(this.ctx.destination);

        this._buildNoiseBuffer();
      }

      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume();
      }
    }

    _buildNoiseBuffer() {
      const length = this.ctx.sampleRate * 0.6;
      const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(muted ? 0 : 0.65, this.ctx.currentTime, 0.02);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    setMusicParams({ bpm, intensity, danger, pitchShift }) {
      if (bpm !== undefined) this.bpm = Math.max(115, Math.min(176, bpm));
      if (intensity !== undefined) this.intensity = Math.max(0, Math.min(1, intensity));
      if (danger !== undefined) this.danger = Math.max(0, Math.min(1, danger));
      if (pitchShift !== undefined) this.pitchShiftSemitones = pitchShift;
    }

    startMusic() {
      this.unlock();
      if (!this.ctx || this.musicRunning) return;
      this.musicRunning = true;
      this.stepIndex = 0;
      this.nextNoteTime = this.ctx.currentTime + 0.05;
      this.schedulerTimer = window.setInterval(() => this._scheduleLoop(), 25);
    }

    stopMusic() {
      this.musicRunning = false;
      if (this.schedulerTimer !== null) {
        clearInterval(this.schedulerTimer);
        this.schedulerTimer = null;
      }
    }

    _scheduleLoop() {
      if (!this.ctx || !this.musicRunning) return;
      const lookahead = 0.12;
      while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
        this._triggerMusicStep(this.stepIndex, this.nextNoteTime);
        const secondsPerSixteenth = 60 / this.bpm / 4;
        this.nextNoteTime += secondsPerSixteenth;
        this.stepIndex = (this.stepIndex + 1) % 128;
      }
    }

    _triggerMusicStep(step, time) {
      const shift = this.pitchShiftSemitones;
      const bar = Math.floor(step / 16);
      const beatStep = step % 16;

      if (beatStep % 4 === 0) {
        this.beatPulse = 1;
      }

      // Kick on 0, 8, and syncopated 10 when intense
      if (beatStep === 0 || beatStep === 8 || (this.intensity > 0.35 && beatStep === 10 && bar % 2 === 1)) {
        this._kick(time, 0.42);
      }

      // Snare on 4 and 12
      if (beatStep === 4 || beatStep === 12) {
        this._snare(time, 0.24);
      }

      // Crisp offbeat hats (tighter 16ths when danger is high)
      if (beatStep % 2 === 0 || this.danger > 0.45) {
        const accent = beatStep % 4 === 2 ? 0.12 : 0.055;
        this._hat(time, accent, beatStep % 4 === 2 ? 0.045 : 0.025);
      }

      // Danger urgency woodblock tick
      if (this.danger > 0.5 && beatStep % 2 === 0) {
        this._woodblock(time, 880 + this.danger * 260, 0.12 * this.danger);
      }

      // Funky bouncy bass
      const bassNote = BASS_PATTERN[step];
      if (bassNote > 0) {
        this._musicNote(time, midiToFreq(bassNote + shift), 0.13, "triangle", 0.34, 900);
      }

      // Playful marimba/square lead
      const leadNote = LEAD_PATTERN[step];
      if (leadNote > 0) {
        const dur = step % 2 === 0 ? 0.11 : 0.08;
        this._musicNote(time, midiToFreq(leadNote + shift), dur, "square", 0.14, 1900);
      }

      // Frantic chiptune arp layer once loop gets spicy
      if (this.intensity > 0.25) {
        const chord = ARP_CHORDS[bar % ARP_CHORDS.length];
        const arpMidi = chord[step % chord.length] + 12 + shift;
        const vol = 0.03 + 0.065 * Math.min(1, (this.intensity - 0.25) / 0.75);
        this._musicNote(time, midiToFreq(arpMidi), 0.065, "triangle", vol, 3200);
      }
    }

    _musicNote(time, freq, duration, type, volume, cutoff) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, time);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(cutoff, time);
      filter.frequency.exponentialRampToValueAtTime(Math.max(300, cutoff * 0.4), time + duration);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(volume, time + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.02);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      osc.start(time);
      osc.stop(time + duration + 0.03);
    }

    _kick(time, volume) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.085);

      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);

      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.13);
    }

    _snare(time, volume) {
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1800, time);
      filter.Q.value = 0.8;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      src.start(time);
      src.stop(time + 0.1);

      const body = this.ctx.createOscillator();
      const bodyGain = this.ctx.createGain();
      body.type = "triangle";
      body.frequency.setValueAtTime(210, time);
      body.frequency.exponentialRampToValueAtTime(110, time + 0.05);
      bodyGain.gain.setValueAtTime(volume * 0.55, time);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
      body.connect(bodyGain);
      bodyGain.connect(this.musicGain);
      body.start(time);
      body.stop(time + 0.07);
    }

    _hat(time, volume, dur) {
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.setValueAtTime(6500, time);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      src.start(time);
      src.stop(time + dur + 0.01);
    }

    _woodblock(time, freq, volume) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, time);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.72, time + 0.035);
      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.05);
    }

    // ---- Interactive SFX ----

    _sfxTone(startOffset, freqStart, freqEnd, dur, type, volume) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime + startOffset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, t);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t + dur);
      }
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(volume, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    playEggClick(stepNum, isSmall, isRed) {
      this.unlock();
      if (!this.ctx) return;
      const idx = Math.min(PENTA_F.length - 1, Math.max(0, stepNum));
      const baseMidi = PENTA_F[idx] + (isSmall ? 7 : 0);
      const f = midiToFreq(baseMidi);
      this._sfxTone(0, f * 0.82, f * 1.18, 0.085, "triangle", 0.42);
      if (isRed) {
        this._sfxTone(0.02, f * 1.5, f * 1.55, 0.07, "sine", 0.22);
      }
    }

    playKeyPress(stepNum) {
      this.unlock();
      if (!this.ctx) return;
      const idx = Math.min(PENTA_F.length - 1, Math.max(0, stepNum));
      const f = midiToFreq(PENTA_F[idx]);
      this._sfxTone(0, f, f * 1.03, 0.075, "triangle", 0.34);
      // Mechanical keycap click transient
      this._sfxTone(0, 1400, 420, 0.02, "square", 0.1);
    }

    playTextClick() {
      this.unlock();
      if (!this.ctx) return;
      this._sfxTone(0, 620, 960, 0.06, "square", 0.18);
      this._sfxTone(0.04, 1040, 1320, 0.09, "triangle", 0.3);
    }

    playBasketClick() {
      this.unlock();
      if (!this.ctx) return;
      this._sfxTone(0, 320, 460, 0.07, "triangle", 0.32);
      this._sfxTone(0.045, 480, 640, 0.09, "triangle", 0.28);
    }

    playLineDone(lineIndex) {
      this.unlock();
      if (!this.ctx) return;
      const base = PENTA_F[Math.min(PENTA_F.length - 3, lineIndex + 2)];
      this._sfxTone(0, midiToFreq(base), midiToFreq(base), 0.07, "sine", 0.22);
      this._sfxTone(0.045, midiToFreq(base + 5), midiToFreq(base + 5), 0.1, "triangle", 0.24);
    }

    playAutoSkip() {
      this.unlock();
      if (!this.ctx) return;
      this._sfxTone(0, 740, 1180, 0.08, "sine", 0.22);
      this._sfxTone(0.06, 1180, 1480, 0.09, "sine", 0.18);
    }

    playEggSuccess(combo) {
      this.unlock();
      if (!this.ctx) return;
      const bonusShift = Math.min(7, Math.floor(combo / 3));
      const notes = [65, 69, 72, 77];
      notes.forEach((n, i) => {
        this._sfxTone(i * 0.042, midiToFreq(n + bonusShift), midiToFreq(n + bonusShift), 0.14, "triangle", 0.3);
      });
      // Upward cartoon lift whoosh
      this._sfxTone(0.02, 340, 1020, 0.16, "sine", 0.16);
    }

    playNewLine() {
      this.unlock();
      if (!this.ctx) return;
      // Dramatic typewriter ding + 4-note fanfare
      const notes = [69, 72, 76, 81];
      notes.forEach((n, i) => {
        this._sfxTone(i * 0.065, midiToFreq(n), midiToFreq(n), 0.16, "square", 0.15);
      });
      this._sfxTone(0.26, 1760, 1760, 0.35, "sine", 0.26);
    }

    playExtraLife() {
      this.unlock();
      if (!this.ctx) return;
      const notes = [65, 72, 77, 81, 89];
      notes.forEach((n, i) => {
        this._sfxTone(i * 0.055, midiToFreq(n), midiToFreq(n), 0.18, "triangle", 0.3);
      });
    }

    playMistake() {
      this.unlock();
      if (!this.ctx) return;
      this._sfxTone(0, 195, 130, 0.13, "sawtooth", 0.24);
      this._sfxTone(0.055, 145, 98, 0.13, "square", 0.16);
    }

    playEggSplat() {
      this.unlock();
      if (!this.ctx) return;
      // Falling whistle
      this._sfxTone(0, 620, 140, 0.18, "sine", 0.26);
      // Wet splat noise
      if (this.noiseBuffer) {
        const t = this.ctx.currentTime + 0.11;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(1400, t);
        filter.frequency.exponentialRampToValueAtTime(180, t + 0.26);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.48, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.sfxGain);
        src.start(t);
        src.stop(t + 0.3);
      }
      this._sfxTone(0.12, 170, 58, 0.22, "sawtooth", 0.24);
    }

    playGameOver() {
      this.unlock();
      if (!this.ctx) return;
      const notes = [
        [69, 0.0, 0.2],
        [68, 0.2, 0.2],
        [67, 0.4, 0.2],
        [65, 0.6, 0.55],
      ];
      notes.forEach(([midi, off, dur]) => {
        this._sfxTone(off, midiToFreq(midi), midiToFreq(midi - 0.35), dur, "sawtooth", 0.2);
        this._sfxTone(off, midiToFreq(midi - 12), midiToFreq(midi - 12.35), dur, "triangle", 0.24);
      });
    }

    playEggDropFromBasket() {
      if (!this.ctx || this.muted) return;
      this._sfxTone(0, 290, 410, 0.055, "sine", 0.08);
    }
  }

  window.SoundEngine = SoundEngine;
})();
