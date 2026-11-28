import type { LightingMode } from "../canvas/pixelOfficeBg";

export interface LocalAudioTrack {
  name: string;
  url: string;
}

const DAY_CHORDS: number[][] = [
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [164.81, 196.0, 246.94, 293.66], // Em7
  [146.83, 174.61, 220.0, 261.63], // Dm7
  [130.81, 164.81, 196.0, 246.94]  // Cmaj7
];

const NIGHT_CHORDS: number[][] = [
  [110.0, 164.81, 196.0, 246.94, 261.63], // Am9
  [174.61, 220.0, 261.63, 329.63],        // Fmaj7
  [146.83, 174.61, 220.0, 261.63, 329.63],// Dm9
  [164.81, 220.0, 246.94, 293.66]         // E7sus4
];

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0];

/**
 * Pure Web Audio API Cozy Lo-Fi Synth + Soft Night Rain + Micro SFX + Custom Local MP3 hybrid engine.
 * Zero external dependencies, zero copyright issues, mute by default.
 */
class OfficeSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private rainNode: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private loopTimer: number | null = null;
  private stepIdx = 0;

  private musicPlaying = false;
  private sfxEnabled = true;
  private volume = 0.28;
  private mode: LightingMode = "day";
  private sourceUrl: string = "synth"; // "synth" or "/assets/audio/<file>"
  private htmlAudio: HTMLAudioElement | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = Math.min(0.45, this.volume * 1.2);
      this.sfxGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(Math.min(0.5, this.volume * 1.25), this.ctx.currentTime, 0.05);
    }
    if (this.htmlAudio) {
      this.htmlAudio.volume = this.volume;
    }
  }

  public setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled;
  }

  public setMode(mode: LightingMode) {
    this.mode = mode;
    if (this.musicPlaying && this.sourceUrl === "synth") {
      this.updateRainLayer();
    }
  }

  public setSource(sourceUrl: string) {
    if (this.sourceUrl === sourceUrl) return;
    const wasPlaying = this.musicPlaying;
    this.stopMusic();
    this.sourceUrl = sourceUrl;
    if (wasPlaying) {
      this.startMusic();
    }
  }

  public startMusic() {
    if (this.musicPlaying) return;
    this.musicPlaying = true;

    if (this.sourceUrl !== "synth") {
      this.htmlAudio = new Audio(this.sourceUrl);
      this.htmlAudio.loop = true;
      this.htmlAudio.volume = this.volume;
      this.htmlAudio.play().catch(() => {});
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stepIdx = 0;
    this.playNextBar();
    this.updateRainLayer();
  }

  public stopMusic() {
    this.musicPlaying = false;
    if (this.loopTimer !== null) {
      window.clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
    this.stopRainLayer();
    if (this.htmlAudio) {
      this.htmlAudio.pause();
      this.htmlAudio = null;
    }
  }

  private playNextBar() {
    if (!this.musicPlaying || this.sourceUrl !== "synth") return;
    const ctx = this.ctx;
    const dest = this.masterGain;
    if (!ctx || !dest) return;

    const isNight = this.mode === "night";
    const chords = isNight ? NIGHT_CHORDS : DAY_CHORDS;
    const chord = chords[this.stepIdx % chords.length];
    const barDuration = isNight ? 3.6 : 2.8;
    const now = ctx.currentTime;

    // Warm low-pass filter for cozy lo-fi electric piano tone
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = isNight ? 780 : 1250;
    filter.connect(dest);

    for (const freq of chord) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = isNight ? "sine" : "triangle";
      osc.frequency.value = freq;
      osc.detune.value = (Math.random() - 0.5) * 6;

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + barDuration * 0.95);

      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + barDuration);
    }

    // Occasional gentle pentatonic bell note
    if (Math.random() < 0.65) {
      const noteFreq = PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)];
      const delay = barDuration * (0.3 + Math.random() * 0.35);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = isNight ? noteFreq * 0.5 : noteFreq;
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(0.05, now + delay + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0008, now + delay + 0.85);
      osc.connect(g);
      g.connect(filter);
      osc.start(now + delay);
      osc.stop(now + delay + 0.9);
    }

    this.stepIdx += 1;
    this.loopTimer = window.setTimeout(() => this.playNextBar(), barDuration * 1000);
  }

  private updateRainLayer() {
    if (this.mode !== "night" || !this.musicPlaying) {
      this.stopRainLayer();
      return;
    }
    if (this.rainNode || !this.ctx || !this.masterGain) return;

    const ctx = this.ctx;
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 0.8;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1100;
    bp.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0.08;

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    noise.start();

    this.rainNode = noise;
    this.rainGain = gain;
  }

  private stopRainLayer() {
    if (this.rainNode) {
      try {
        this.rainNode.stop();
        this.rainNode.disconnect();
      } catch {
        // Ignore already stopped
      }
      this.rainNode = null;
    }
    if (this.rainGain) {
      this.rainGain.disconnect();
      this.rainGain = null;
    }
  }

  // --- Micro SFX (gentle, non-intrusive) ---
  public playHandoff() {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.08);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.12, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playDone() {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [523.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;
      const t0 = now + i * 0.09;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.14, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.3);
    });
  }

  public playError() {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [240, 190].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.value = freq;
      const t0 = now + i * 0.11;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.08, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t0);
      osc.stop(t0 + 0.13);
    });
  }
}

export const soundEngine = new OfficeSoundEngine();
