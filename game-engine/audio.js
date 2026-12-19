/* Procedural Web Audio synthesizer: one shared context, master limiter and BGM crossfade. */
(() => { "use strict";
  class ModernAudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.masterFilter = null;
      this.underwater = false;
      this.bgmGain = null;
      this.muted = false;
      this.currentTrack = null;
      this.timerId = null;
      this.step = 0;
      this.tracks = {
        bgm_garut: {
          tempo: 132, wave: "triangle", bassWave: "sine",
          lead: [392, 440, 523.25, 587.33, 659.25, 587.33, 523.25, 440, 392, 523.25, 659.25, 783.99, 659.25, 587.33, 523.25, 440],
          bass: [130.81, 130.81, 196.0, 196.0, 164.81, 164.81, 196.0, 146.83],
        },
        bgm_boss_aan: {
          tempo: 158, wave: "sawtooth", bassWave: "square",
          lead: [220, 261.63, 293.66, 329.63, 293.66, 261.63, 220, 196, 220, 329.63, 392, 329.63, 293.66, 261.63, 220, 164.81],
          bass: [110.0, 110.0, 82.41, 82.41, 98.0, 98.0, 82.41, 110.0],
        },
        bgm_sky_fikrul: {
          tempo: 165, wave: "triangle", bassWave: "sawtooth",
          lead: [329.63, 493.88, 659.25, 587.33, 493.88, 440.0, 493.88, 587.33, 659.25, 783.99, 659.25, 587.33, 493.88, 440.0, 392.0, 493.88],
          bass: [164.81, 164.81, 130.81, 130.81, 146.83, 146.83, 196.0, 146.83],
        },
        bgm_karate_duel: {
          tempo: 178, wave: "square", bassWave: "triangle",
          lead: [392.0, 523.25, 659.25, 784.0, 659.25, 523.25, 587.33, 698.46, 880.0, 1046.5, 880.0, 698.46, 659.25, 784.0, 987.77, 1174.66],
          bass: [98.0, 146.83, 110.0, 164.81, 130.81, 196.0, 146.83, 220.0],
        },
        bgm_ciburial_explore: {
          tempo: 118, wave: "sine", bassWave: "triangle",
          lead: [523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 659.25, 523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 523.25],
          bass: [130.81, 164.81, 196.0, 164.81, 146.83, 174.61, 196.0, 146.83],
        },
        bgm_revi_duel: {
          tempo: 190, wave: "sawtooth", bassWave: "triangle",
          lead: [659.25, 783.99, 987.77, 1174.66, 987.77, 783.99, 880.0, 1046.5, 1318.5, 1174.66, 987.77, 880.0, 783.99, 987.77, 1174.66, 1567.98],
          bass: [110.0, 146.83, 164.81, 196.0, 130.81, 164.81, 196.0, 220.0],
        },
        bgm_cimindi_runner: {
          tempo: 158, wave: "triangle", bassWave: "sine",
          lead: [293.66, 349.23, 392.0, 440.0, 392.0, 349.23, 261.63, 293.66, 349.23, 523.25, 440.0, 392.0, 329.63, 261.63, 293.66, 349.23],
          bass: [110.0, 130.81, 98.0, 146.83, 110.0, 164.81, 98.0, 130.81],
        },
        bgm_aan_ascent: {
          tempo: 154, wave: "triangle", bassWave: "sine",
          lead: [523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 659.25, 783.99, 987.77, 880.0, 783.99, 659.25, 783.99, 880.0, 1046.5],
          bass: [130.81, 164.81, 196.0, 164.81, 146.83, 174.61, 220.0, 196.0],
        },
        bgm_cimahi: {
          tempo: 146, wave: "triangle", bassWave: "sine",
          lead: [293.66, 329.63, 349.23, 440.0, 415.3, 349.23, 329.63, 293.66, 293.66, 440.0, 523.25, 493.88, 440.0, 349.23, 329.63, 261.63],
          bass: [146.83, 110.0, 146.83, 110.0, 130.81, 98.0, 146.83, 110.0],
        },
        bgm_boss_maglev: {
          tempo: 178, wave: "square", bassWave: "sawtooth",
          lead: [196.0, 392.0, 233.08, 466.16, 261.63, 523.25, 246.94, 493.88, 196.0, 392.0, 293.66, 587.33, 261.63, 233.08, 196.0, 174.61],
          bass: [98.0, 98.0, 116.54, 116.54, 130.81, 130.81, 98.0, 87.31],
        },
        bgm_china_alif: {
          tempo: 156, wave: "sine", bassWave: "triangle",
          lead: [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25, 659.25, 587.33, 440.0, 392.0, 440.0, 523.25, 587.33],
          bass: [130.81, 196.0, 130.81, 196.0, 110.0, 164.81, 130.81, 196.0],
        },
      };
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.value = 0.78;
          this.compressor = this.ctx.createDynamicsCompressor();
          this.compressor.threshold.value = -7;
          this.compressor.knee.value = 10;
          this.compressor.ratio.value = 10;
          this.compressor.attack.value = 0.003;
          this.compressor.release.value = 0.18;
          if (this.ctx.createBiquadFilter) {
            this.masterFilter = this.ctx.createBiquadFilter();
            this.masterFilter.type = "lowpass";
            this.masterFilter.frequency.value = this.underwater ? 520 : 18000;
            this.masterFilter.Q.value = 0.7;
            this.masterGain.connect(this.masterFilter);
            this.masterFilter.connect(this.compressor);
          } else {
            this.masterGain.connect(this.compressor);
          }
          this.compressor.connect(this.ctx.destination);
          this.bgmGain = this.ctx.createGain();
          this.bgmGain.gain.value = 0.0001;
          this.bgmGain.connect(this.masterGain);
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.masterGain && this.ctx) this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.78, this.ctx.currentTime, 0.025);
      return this.muted;
    }

    setUnderwater(enabled, fadeSeconds = 0.32) {
      this.underwater = !!enabled;
      if (this.masterFilter && this.ctx) {
        const frequency = this.underwater ? 520 : 18000;
        this.masterFilter.frequency.cancelScheduledValues(this.ctx.currentTime);
        this.masterFilter.frequency.setTargetAtTime(frequency, this.ctx.currentTime, Math.max(0.02, fadeSeconds / 4));
      }
      return this.underwater;
    }

    playTone(freq, dur, type = "sine", vol = 0.14, delay = 0, endFreq = null, bus = this.masterGain) {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain);
      gain.connect(bus || this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    playNoise(dur, vol = 0.14, delay = 0, filterFreq = 900, bus = this.masterGain) {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime + delay;
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * dur);
      const buffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(filterFreq, now);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(bus || this.ctx.destination);
      src.start(now);
    }

    playMaluVoice() {
      if (this.muted) return;
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const carrier = this.ctx.createOscillator();
      const f1 = this.ctx.createBiquadFilter();
      const f2 = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      carrier.type = "sawtooth";
      carrier.frequency.setValueAtTime(155, now);
      carrier.frequency.linearRampToValueAtTime(192, now + 0.14);
      carrier.frequency.setValueAtTime(185, now + 0.20);
      carrier.frequency.linearRampToValueAtTime(132, now + 0.42);

      f1.type = "bandpass"; f1.Q.value = 4.5;
      f1.frequency.setValueAtTime(360, now);
      f1.frequency.linearRampToValueAtTime(760, now + 0.16);
      f1.frequency.linearRampToValueAtTime(320, now + 0.38);

      f2.type = "bandpass"; f2.Q.value = 5.0;
      f2.frequency.setValueAtTime(950, now);
      f2.frequency.linearRampToValueAtTime(1280, now + 0.16);
      f2.frequency.linearRampToValueAtTime(820, now + 0.38);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.04);
      gain.gain.setValueAtTime(0.22, now + 0.30);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.43);

      carrier.connect(f1);
      carrier.connect(f2);
      f1.connect(gain);
      f2.connect(gain);
      gain.connect(this.masterGain || this.ctx.destination);
      carrier.start(now);
      carrier.stop(now + 0.45);
    }

    playSFX(name) {
      switch (name) {
        case "ui":
          this.playTone(620, 0.05, "sine", 0.12, 0);
          this.playTone(880, 0.08, "sine", 0.12, 0.04);
          break;
        case "jump":
          this.playTone(290, 0.08, "triangle", 0.15, 0, 520);
          break;
        case "lane":
          this.playTone(360, 0.045, "sine", 0.10, 0);
          break;
        case "collect":
          this.playTone(587.33, 0.06, "sine", 0.14, 0);
          this.playTone(880, 0.13, "triangle", 0.15, 0.05);
          break;
        case "fist_hit":
          this.playNoise(0.075, 0.22, 0, 980);
          this.playTone(180, 0.12, "square", 0.13, 0, 72);
          this.playTone(620, 0.07, "triangle", 0.08, 0.015, 240);
          break;
        case "punch_whoosh":
          this.playNoise(0.09, 0.13, 0, 1900);
          this.playTone(340, 0.08, "triangle", 0.09, 0, 120);
          break;
        case "guard":
          this.playTone(520, 0.09, "triangle", 0.14, 0, 820);
          this.playNoise(0.05, 0.12, 0.02, 2600);
          break;
        case "revi_parry":
          this.playTone(880, 0.18, "sine", 0.16, 0, 1400);
          this.playTone(587.33, 0.24, "triangle", 0.15, 0.05, 1046.5);
          this.playNoise(0.12, 0.16, 0, 3400);
          break;
        case "revi_dodge":
          this.playNoise(0.1, 0.11, 0, 2300);
          this.playTone(440, 0.09, "sine", 0.08, 0, 180);
          break;
        case "sword_telegraph":
          this.playTone(740, 0.22, "sawtooth", 0.09, 0, 1280);
          this.playTone(1480, 0.09, "sine", 0.07, 0.11);
          break;
        case "revi_slash":
          this.playNoise(0.22, 0.24, 0, 2200);
          this.playTone(220, 0.18, "sawtooth", 0.15, 0, 62);
          this.playTone(1174.66, 0.09, "triangle", 0.1, 0.02, 440);
          break;
        case "revi_entrance":
          this.playTone(523.25, 0.18, "triangle", 0.13, 0, 783.99);
          this.playTone(783.99, 0.25, "sine", 0.11, 0.12, 1174.66);
          this.playNoise(0.2, 0.08, 0.08, 2400);
          break;
        case "sword_break":
          this.playNoise(0.28, 0.2, 0, 3200);
          this.playTone(880, 0.34, "sawtooth", 0.14, 0, 110);
          this.playTone(1567.98, 0.16, "sine", 0.13, 0.04, 440);
          break;
        case "anime_flash":
          this.playTone(1760, 0.26, "sine", 0.16, 0, 280);
          this.playNoise(0.22, 0.12, 0.03, 4200);
          break;
        case "petal_burst":
          this.playNoise(0.42, 0.08, 0, 1800);
          this.playTone(1046.5, 0.24, "sine", 0.12, 0, 1567.98);
          break;
        case "glass_crack":
          this.playNoise(0.42, 0.2, 0, 3600);
          this.playTone(880, 0.2, "square", 0.1, 0, 190);
          this.playTone(1760, 0.12, "sine", 0.08, 0.08, 660);
          break;
        case "gate_blast":
          this.playNoise(0.72, 0.2, 0, 440);
          this.playTone(130.81, 0.74, "sawtooth", 0.16, 0, 38);
          this.playTone(659.25, 0.5, "triangle", 0.11, 0.12, 1318.5);
          break;
        case "portal_pull":
          this.playTone(110, 0.9, "sine", 0.13, 0, 42);
          this.playTone(659.25, 0.7, "triangle", 0.1, 0.08, 196.0);
          this.playNoise(0.7, 0.08, 0.12, 880);
          break;
        case "water_splash":
          this.playNoise(0.22, 0.22, 0, 780);
          this.playTone(210, 0.24, "sine", 0.11, 0, 75);
          this.playNoise(0.12, 0.10, 0.07, 1500);
          break;
        case "wood_hit":
          this.playNoise(0.11, 0.2, 0, 520);
          this.playTone(115, 0.14, "triangle", 0.16, 0, 52);
          break;
        case "nazwa_shot":
          this.playTone(680, 0.12, "sawtooth", 0.13, 0, 220);
          this.playNoise(0.16, 0.13, 0.04, 1250);
          break;
        case "tsunami":
          this.playNoise(1.05, 0.22, 0, 155);
          this.playTone(62, 0.95, "sawtooth", 0.2, 0, 28);
          this.playTone(130, 0.65, "sine", 0.12, 0.22, 48);
          break;
        case "underwater_pulse":
          this.playTone(96, 0.75, "sine", 0.11, 0, 42);
          this.playNoise(0.55, 0.08, 0.04, 260);
          break;
        case "whoosh":
          this.playNoise(0.12, 0.1, 0, 1800);
          this.playTone(390, 0.1, "triangle", 0.08, 0, 120);
          break;
        case "sheep":
          this.playTone(330, 0.07, "triangle", 0.15, 0);
          this.playTone(415, 0.07, "triangle", 0.15, 0.07);
          this.playTone(523.25, 0.16, "triangle", 0.16, 0.14);
          break;
        case "bite":
          this.playNoise(0.09, 0.22, 0, 650);
          this.playTone(190, 0.08, "square", 0.15, 0.04);
          this.playTone(580, 0.15, "sawtooth", 0.15, 0.11);
          break;
        case "hit":
          this.playNoise(0.14, 0.22, 0, 320);
          this.playTone(130, 0.18, "sawtooth", 0.18, 0, 65);
          break;
        case "shield":
          this.playTone(520, 0.07, "sine", 0.15, 0);
          this.playTone(820, 0.14, "triangle", 0.15, 0.06);
          break;
        case "dark":
          this.playTone(146.83, 0.18, "sawtooth", 0.16, 0);
          this.playTone(110.0, 0.22, "sawtooth", 0.16, 0.16);
          this.playTone(73.42, 0.34, "sawtooth", 0.18, 0.36);
          break;
        case "keris":
          this.playTone(840, 0.15, "sine", 0.12, 0, 310);
          break;
        case "erupt":
          this.playNoise(0.55, 0.24, 0, 180);
          this.playTone(130, 0.60, "sawtooth", 0.18, 0, 42);
          break;
        case "ascend":
          this.playTone(260, 0.65, "triangle", 0.15, 0, 880);
          this.playTone(1046.5, 0.35, "sine", 0.14, 0.62);
          break;
        case "karate":
          this.playNoise(0.07, 0.18, 0, 1100);
          this.playTone(240, 0.08, "square", 0.13, 0, 120);
          break;
        case "judan":
          this.playTone(660, 0.18, "triangle", 0.13, 0, 280);
          break;
        case "jab":
          this.playNoise(0.045, 0.15, 0, 1500);
          this.playTone(260, 0.075, "square", 0.12, 0, 105);
          break;
        case "block":
          this.playTone(410, 0.09, "triangle", 0.14, 0, 620);
          this.playNoise(0.045, 0.10, 0.015, 2200);
          break;
        case "kick":
          this.playNoise(0.10, 0.18, 0, 720);
          this.playTone(180, 0.12, "sawtooth", 0.15, 0, 72);
          this.playTone(540, 0.06, "triangle", 0.09, 0.025, 240);
          break;
        case "special":
          this.playTone(110, 0.42, "sawtooth", 0.13, 0, 920);
          this.playTone(659.25, 0.28, "triangle", 0.12, 0.12, 1318.5);
          this.playNoise(0.26, 0.13, 0.08, 1800);
          break;
        case "shockwave":
          this.playNoise(0.46, 0.22, 0, 260);
          this.playTone(82.41, 0.55, "sawtooth", 0.16, 0, 35);
          break;
        case "lightning":
          this.playNoise(0.16, 0.20, 0, 3600);
          this.playTone(990, 0.16, "square", 0.11, 0, 130);
          break;
        case "collapse":
          this.playNoise(0.60, 0.24, 0, 240);
          this.playTone(220, 0.50, "sawtooth", 0.16, 0, 55);
          break;
        case "fusion":
          this.playTone(180, 0.50, "sawtooth", 0.15, 0, 740);
          this.playTone(523.25, 0.28, "triangle", 0.15, 0.48);
          break;
        case "magnet":
          this.playTone(160, 0.28, "square", 0.12, 0, 420);
          break;
        case "hand":
          this.playTone(95, 0.55, "sawtooth", 0.16, 0, 340);
          this.playTone(523.25, 0.35, "sine", 0.14, 0.52);
          break;
        case "camera":
          this.playNoise(0.06, 0.18, 0, 2400);
          this.playTone(1400, 0.05, "square", 0.12, 0.04);
          this.playTone(1046.5, 0.16, "sine", 0.14, 0.09);
          break;
        case "entrance":
          this.playTone(392.0, 0.11, "triangle", 0.16, 0);
          this.playTone(523.25, 0.11, "triangle", 0.16, 0.08);
          this.playTone(659.25, 0.13, "triangle", 0.17, 0.16);
          this.playTone(1046.5, 0.34, "sine", 0.18, 0.25);
          this.playNoise(0.18, 0.12, 0.05, 1800);
          break;
        case "win":
          this.playTone(523.25, 0.10, "triangle", 0.16, 0);
          this.playTone(659.25, 0.10, "triangle", 0.16, 0.10);
          this.playTone(783.99, 0.10, "triangle", 0.16, 0.20);
          this.playTone(1046.5, 0.32, "triangle", 0.18, 0.30);
          break;
        case "malu":
          this.playMaluVoice();
          break;
      }
    }

    stopTrack(fadeSeconds = 0.18) {
      if (this.timerId) { clearInterval(this.timerId); this.timerId = null; }
      this.currentTrack = null;
      if (this.ctx && this.bgmGain) {
        const bus = this.bgmGain;
        bus.gain.cancelScheduledValues(this.ctx.currentTime);
        bus.gain.setTargetAtTime(0.0001, this.ctx.currentTime, Math.max(0.015, fadeSeconds / 4));
        setTimeout(() => { try { bus.disconnect(); } catch (_) {} }, Math.max(80, fadeSeconds * 1000 + 80));
        if (this.bgmGain === bus) this.bgmGain = null;
      }
    }

    playTrack(trackName) {
      if (this.currentTrack === trackName) return;
      this.unlock();
      this.currentTrack = trackName;
      if (this.timerId) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
      const tr = this.tracks[trackName];
      if (!tr) return;
      if (this.ctx && this.masterGain) {
        const previousBus = this.bgmGain;
        const nextBus = this.ctx.createGain();
        nextBus.gain.setValueAtTime(0.0001, this.ctx.currentTime);
        nextBus.connect(this.masterGain);
        nextBus.gain.exponentialRampToValueAtTime(0.58, this.ctx.currentTime + 0.42);
        if (previousBus && previousBus !== nextBus) {
          previousBus.gain.cancelScheduledValues(this.ctx.currentTime);
          previousBus.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.09);
          setTimeout(() => { try { previousBus.disconnect(); } catch (_) {} }, 700);
        }
        this.bgmGain = nextBus;
      }
      this.step = 0;
      const beatMs = (60 / tr.tempo) * 500;
      this.timerId = setInterval(() => {
        if (this.muted || !this.ctx || this.ctx.state !== "running") return;
        const idx = this.step % tr.lead.length;
        const fLead = tr.lead[idx];
        const fBass = tr.bass[idx % tr.bass.length];
        const dur = (beatMs / 1000) * 0.85;
        if (fLead > 0) this.playTone(fLead, dur, tr.wave, 0.048, 0, null, this.bgmGain);
        if (fBass > 0 && idx % 2 === 0) this.playTone(fBass, dur * 1.4, tr.bassWave, 0.055, 0, null, this.bgmGain);
        if (idx % 4 === 2) this.playNoise(0.035, 0.025, 0, 3200, this.bgmGain);
        this.step++;
      }, beatMs);
    }
  }
window.ArsyadAudio = new ModernAudioEngine();
})();